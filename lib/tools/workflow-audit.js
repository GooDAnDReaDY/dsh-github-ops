import { getFile } from './repos.js'
import { listSecrets, listVariables } from './repo-settings.js'

// Static audits of .github/workflows files: which secrets and variables the YAML
// references, and which actions are pinned to immutable commits.

const WORKFLOW_DIR = '.github/workflows'
const MAX_WORKFLOW_FILES = 80
const BUILTIN_SECRETS = new Set(['GITHUB_TOKEN'])
const BRANCH_REFS = new Set(['main', 'master', 'develop', 'dev', 'trunk', 'head', 'latest', 'canary', 'next'])
const DEPRECATED_MAJORS = {
  'actions/checkout': ['v1', 'v2'],
  'actions/setup-node': ['v1', 'v2'],
  'actions/setup-python': ['v1', 'v2', 'v3'],
  'actions/cache': ['v1', 'v2'],
  'actions/upload-artifact': ['v1', 'v2', 'v3'],
  'actions/download-artifact': ['v1', 'v2', 'v3'],
}

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function lineNumberAt(text, index) {
  let line = 1
  for (let i = 0; i < index && i < text.length; i += 1) if (text[i] === '\n') line += 1
  return line
}

function stripQuotes(value) {
  return String(value || '').trim().replace(/^['"]|['"]$/g, '')
}

function parseEnvironmentNames(content) {
  const lines = String(content || '').split(/\r?\n/)
  const names = []
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^(\s*)environment:\s*(.*)$/.exec(lines[i])
    if (!match) continue
    const indent = match[1].length
    const inline = match[2].replace(/\s+#.*$/, '').trim()
    let name = ''
    if (inline) {
      if (inline.startsWith('{')) {
        const named = /name:\s*([^,}]+)/.exec(inline)
        name = named ? stripQuotes(named[1]) : ''
      } else {
        name = stripQuotes(inline)
      }
    } else {
      for (let j = i + 1; j < lines.length; j += 1) {
        const next = lines[j]
        if (!next.trim()) continue
        const nextIndent = next.search(/\S/)
        if (nextIndent <= indent) break
        const named = /^\s*name:\s*(.+?)\s*$/.exec(next)
        if (named) {
          name = stripQuotes(named[1])
          break
        }
      }
    }
    if (name && !name.includes('${{') && !names.includes(name)) names.push(name)
  }
  return names
}

function parseReferences(content) {
  const text = String(content || '')
    .split(/\r?\n/)
    .map((line) => (/^\s*#/.test(line) ? '' : line))
    .join('\n')
  const secrets = new Set()
  const variables = new Set()
  const secretExpr = /\bsecrets\.([A-Za-z_][A-Za-z0-9_]*)/g
  const varsExpr = /\bvars\.([A-Za-z_][A-Za-z0-9_]*)/g
  let match
  while ((match = secretExpr.exec(text))) {
    if (!BUILTIN_SECRETS.has(match[1])) secrets.add(match[1])
  }
  while ((match = varsExpr.exec(text))) variables.add(match[1])
  return { secrets: [...secrets].sort(), variables: [...variables].sort(), environments: parseEnvironmentNames(text) }
}

export function parseWorkflowContent(content) {
  return parseReferences(content)
}

async function loadWorkflowFiles(client, { owner, repo, ref }) {
  ensureRepo({ owner, repo })
  let listing
  try {
    const response = await client.get(`/repos/${owner}/${repo}/contents/${WORKFLOW_DIR}`, {
      query: ref ? { ref } : undefined,
    })
    listing = response.data
  } catch (err) {
    if (err && (err.status === 404 || err.status === 403)) return { files: [], warning: err.status === 403 ? 'workflow directory could not be read (403)' : '' }
    throw err
  }
  const entries = (Array.isArray(listing) ? listing : [])
    .filter((entry) => entry && entry.type === 'file' && /\.(ya?ml)$/i.test(String(entry.name || entry.path || '')))
    .slice(0, MAX_WORKFLOW_FILES)
  const files = []
  for (const entry of entries) {
    const path = String(entry.path || `${WORKFLOW_DIR}/${entry.name}`)
    const file = await getFile(client, { owner, repo, path, ref })
    files.push({ path, content: file.truncated ? '' : String(file.content || '') })
  }
  return { files, warning: entries.length >= MAX_WORKFLOW_FILES ? `only the first ${MAX_WORKFLOW_FILES} workflow files were read` : '' }
}

async function readNames(fn, client, params, warnings, label, flags) {
  try {
    const result = await fn(client, params)
    return label === 'secrets'
      ? ((result && result.secrets) || []).map((item) => item.name).filter(Boolean)
      : ((result && result.variables) || []).map((item) => item.name).filter(Boolean)
  } catch (err) {
    if (err && err.status === 403) {
      warnings.push(`${label} list not readable for ${params.environment || `${params.owner}/${params.repo}`} (403): token lacks permission`)
      if (!params.environment) flags.permissionDenied = true
      return []
    }
    if (err && err.status === 404) return []
    throw err
  }
}

async function readOrgNames(client, owner, warnings, flags) {
  const secrets = new Set()
  const variables = new Set()
  try {
    const response = await client.get(`/orgs/${owner}/actions/secrets`, { query: { per_page: 100 } })
    for (const item of ((response && response.data && response.data.secrets) || [])) if (item && item.name) secrets.add(item.name)
  } catch (err) {
    if (err && err.status === 403) {
      flags.organizationSecretsChecked = false
      warnings.push('organization-level secrets were not checked: token lacks permission (403)')
    } else if (!(err && err.status === 404)) throw err
  }
  try {
    const response = await client.get(`/orgs/${owner}/actions/variables`, { query: { per_page: 100 } })
    for (const item of ((response && response.data && response.data.variables) || [])) if (item && item.name) variables.add(item.name)
  } catch (err) {
    if (err && err.status === 403) {
      flags.organizationVariablesChecked = false
      warnings.push('organization-level variables were not checked: token lacks permission (403)')
    } else if (!(err && err.status === 404)) throw err
  }
  return { secrets, variables }
}

function normalizeEnvironments(values) {
  if (!Array.isArray(values)) return []
  const out = []
  for (const raw of values) {
    const name = String(raw || '').trim()
    if (!name || name.length > 100 || /[\u0000-\u001f]/.test(name)) continue
    if (!out.includes(name)) out.push(name)
  }
  return out
}

export async function auditWorkflowSecretsDrift(client, { owner, repo, ref, environments } = {}) {
  ensureRepo({ owner, repo })
  const warnings = []
  const flags = { permissionDenied: false, organizationSecretsChecked: true, organizationVariablesChecked: true }
  const loaded = await loadWorkflowFiles(client, { owner, repo, ref })
  if (loaded.warning) warnings.push(loaded.warning)

  const parsedFiles = loaded.files.map((file) => ({ file: file.path, ...parseReferences(file.content) }))
  const referencedSecrets = new Set()
  const referencedVariables = new Set()
  const envSet = new Set()
  for (const item of parsedFiles) {
    item.secrets.forEach((name) => referencedSecrets.add(name))
    item.variables.forEach((name) => referencedVariables.add(name))
    item.environments.forEach((name) => envSet.add(name))
  }
  for (const name of normalizeEnvironments(environments)) envSet.add(name)
  const environmentNames = [...envSet].sort()

  const repoSecrets = new Set(await readNames(listSecrets, client, { owner, repo }, warnings, 'secrets', flags))
  const repoVariables = new Set(await readNames(listVariables, client, { owner, repo }, warnings, 'variables', flags))
  const orgNames = await readOrgNames(client, owner, warnings, flags)

  const environmentMap = {}
  for (const environment of environmentNames) {
    const envSecrets = await readNames(listSecrets, client, { owner, repo, environment }, warnings, 'secrets', flags)
    const envVariables = await readNames(listVariables, client, { owner, repo, environment }, warnings, 'variables', flags)
    environmentMap[environment] = {
      secrets: envSecrets.sort(),
      variables: envVariables.sort(),
    }
  }

  const repoSecretAvailable = (name) => repoSecrets.has(name) || orgNames.secrets.has(name)
  const repoVariableAvailable = (name) => repoVariables.has(name) || orgNames.variables.has(name)

  const missingSecretsSet = new Set()
  const missingVariablesSet = new Set()
  for (const item of parsedFiles) {
    const targets = item.environments.length ? item.environments : ['']
    for (const name of item.secrets) {
      if (repoSecretAvailable(name)) continue
      const missing = targets.some((environment) => !environment || !environmentMap[environment] || !environmentMap[environment].secrets.includes(name))
      if (missing) missingSecretsSet.add(name)
    }
    for (const name of item.variables) {
      if (repoVariableAvailable(name)) continue
      const missing = targets.some((environment) => !environment || !environmentMap[environment] || !environmentMap[environment].variables.includes(name))
      if (missing) missingVariablesSet.add(name)
    }
  }

  const unusedSecrets = [...repoSecrets].filter((name) => !referencedSecrets.has(name)).sort()
  const unusedVariables = [...repoVariables].filter((name) => !referencedVariables.has(name)).sort()

  return {
    owner,
    repo,
    ref: ref || 'HEAD',
    files: parsedFiles,
    fileCount: parsedFiles.length,
    referencedSecrets: [...referencedSecrets].sort(),
    referencedVariables: [...referencedVariables].sort(),
    configured: {
      repoSecrets: [...repoSecrets].sort(),
      repoVariables: [...repoVariables].sort(),
      orgSecrets: [...orgNames.secrets].sort(),
      orgVariables: [...orgNames.variables].sort(),
      environments: environmentMap,
    },
    missingSecrets: [...missingSecretsSet].sort(),
    missingVariables: [...missingVariablesSet].sort(),
    unusedSecrets,
    unusedVariables,
    organizationSecretsChecked: flags.organizationSecretsChecked,
    organizationVariablesChecked: flags.organizationVariablesChecked,
    warnings,
  }
}

function parseUses(content) {
  const occurrences = []
  const lines = String(content || '').split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^\s*(?:-\s*)?uses:\s*['"]?([^'"#\s]+)['"]?\s*(?:#.*)?$/.exec(lines[i])
    if (!match) continue
    const value = match[1].trim()
    if (!value || value.startsWith('./') || value.startsWith('../') || value.startsWith('docker://') || value.startsWith('docker:')) continue
    if (!value.includes('@')) continue
    const at = value.lastIndexOf('@')
    const action = value.slice(0, at)
    const actionRef = value.slice(at + 1)
    if (!action.includes('/') || !actionRef) continue
    if (/^[0-9a-fA-F]{40}$/.test(actionRef)) continue
    occurrences.push({ line: i + 1, raw: value, action, ref: actionRef })
  }
  return occurrences
}

function actionRepository(action) {
  const parts = String(action || '').split('/')
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : action
}

function isBranchRef(value) {
  const text = String(value || '').toLowerCase()
  if (BRANCH_REFS.has(text)) return true
  return !/^v?\d+(?:\.\d+)*(?:[-+].+)?$/.test(text)
}

function majorOf(value) {
  const match = /^v?(\d+)/i.exec(String(value || ''))
  return match ? `v${match[1]}` : ''
}

export async function auditWorkflowSupplyChain(client, { owner, repo, ref, resolveShas = false } = {}) {
  ensureRepo({ owner, repo })
  const warnings = []
  const loaded = await loadWorkflowFiles(client, { owner, repo, ref })
  if (loaded.warning) warnings.push(loaded.warning)

  const findings = []
  const files = []
  const resolveCache = new Map()
  const replacements = []

  for (const file of loaded.files) {
    const content = file.content
    const uses = parseUses(content)
    files.push({ file: file.path, actions: uses.length })

    for (const use of uses) {
      const base = { file: file.path, line: use.line, action: use.action, ref: use.ref, uses: use.raw }
      if (isBranchRef(use.ref)) {
        findings.push({ ...base, severity: 'high', rule: 'unpinned_branch', detail: `${use.action} is pinned to branch "${use.ref}" rather than a commit SHA` })
      } else {
        findings.push({ ...base, severity: 'medium', rule: 'unpinned_tag', detail: `${use.action} is pinned to tag "${use.ref}" rather than a 40-character commit SHA` })
      }
      const deprecated = DEPRECATED_MAJORS[actionRepository(use.action)]
      if (deprecated && deprecated.includes(majorOf(use.ref))) {
        findings.push({ ...base, severity: 'low', rule: 'deprecated_runtime', detail: `${use.action}@${use.ref} is an outdated major version` })
      }
    }

    const topPermissions = /^permissions:\s*(.*)$/m.exec(content)
    const writeAll = /^\s*permissions:\s*write-all\s*(?:#.*)?$/m.exec(content)
    if (writeAll) {
      findings.push({ severity: 'medium', rule: 'broad_permissions', file: file.path, line: lineNumberAt(content, writeAll.index), action: '', ref: '', uses: '', detail: 'workflow grants permissions: write-all' })
    } else if (!topPermissions) {
      findings.push({ severity: 'medium', rule: 'broad_permissions', file: file.path, line: 1, action: '', ref: '', uses: '', detail: 'workflow has no explicit top-level permissions block' })
    }
  }

  if (resolveShas === true) {
    for (const finding of findings) {
      if (finding.rule !== 'unpinned_tag') continue
      const key = `${finding.action}@${finding.ref}`
      if (!resolveCache.has(key)) {
        const task = (async () => {
          try {
            const response = await client.get(`/repos/${actionRepository(finding.action)}/commits/${encodeURIComponent(finding.ref)}`)
            const sha = String((response && response.data && response.data.sha) || '')
            if (!/^[0-9a-fA-F]{40}$/.test(sha)) return { sha: '', error: 'GitHub returned no commit SHA' }
            return { sha, error: '' }
          } catch (err) {
            return { sha: '', error: String((err && err.message) || err).slice(0, 200) }
          }
        })()
        resolveCache.set(key, task)
      }
      const resolved = await resolveCache.get(key)
      if (resolved.sha) {
        const replacement = `${finding.action}@${resolved.sha} # ${finding.ref}`
        finding.resolvedSha = resolved.sha
        finding.replacement = replacement
        replacements.push({ file: finding.file, line: finding.line, from: finding.uses, to: replacement })
      } else {
        finding.resolveError = resolved.error || 'resolve failed'
        warnings.push(`could not resolve ${key}: ${finding.resolveError}`)
      }
    }
  }

  const counts = { high: 0, medium: 0, low: 0 }
  for (const finding of findings) counts[finding.severity] = (counts[finding.severity] || 0) + 1

  return {
    owner,
    repo,
    ref: ref || 'HEAD',
    fileCount: loaded.files.length,
    files,
    findings,
    counts,
    replacements,
    resolvedShaCount: resolveCache.size,
    warnings,
  }
}
