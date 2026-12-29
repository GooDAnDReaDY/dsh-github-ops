import { encodeRepoPath } from '../github.js'
import { repoDefaultBranch } from './write-files.js'
import { setVariable, setBranchProtection } from './repo-settings.js'
import { SECRET_PATTERNS } from '../scm-guardrails.js'
// Repository and file operations: metadata, file content at a ref, repository
// search (its own quota), plus repository creation and edits.

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

export function normalizeRepo(data) {
  if (!data || typeof data !== 'object') return data
  return {
    fullName: data.full_name,
    description: data.description || '',
    private: Boolean(data.private),
    archived: Boolean(data.archived),
    defaultBranch: data.default_branch,
    language: data.language,
    stars: data.stargazers_count,
    forks: data.forks_count,
    openIssues: data.open_issues_count,
    topics: Array.isArray(data.topics) ? data.topics : [],
    license: data.license && (data.license.spdx_id || data.license.name),
    homepage: data.homepage || '',
    pushedAt: data.pushed_at,
    updatedAt: data.updated_at,
    url: data.html_url,
  }
}

export async function getRepo(client, { owner, repo }) {
  ensureRepo({ owner, repo })
  const { data } = await client.get(`/repos/${owner}/${repo}`)
  return normalizeRepo(data)
}

export async function getFile(client, { owner, repo, path, ref }) {
  ensureRepo({ owner, repo })
  const encodedPath = encodeRepoPath(path)
  const { data } = await client.get(`/repos/${owner}/${repo}/contents/${encodedPath}`, {
    query: ref ? { ref } : undefined,
  })
  if (Array.isArray(data)) {
    return {
      kind: 'directory',
      path,
      entries: data.map((e) => ({ name: e.name, type: e.type, size: e.size, path: e.path })),
    }
  }
  const encoded = String((data && data.content) || '').replace(/\n/g, '')
  const decoded = encoded && String(data.encoding || 'base64') === 'base64'
    ? Buffer.from(encoded, 'base64').toString('utf8')
    : String((data && data.content) || '')
  return {
    kind: 'file',
    path: data && data.path ? data.path : path,
    sha: data && data.sha,
    size: data && data.size,
    truncated: Boolean(data && data.truncated),
    content: decoded,
  }
}

export async function searchRepos(client, { query, limit = 20 }) {
  if (!query) throw new Error('query is required')
  const capped = Math.max(1, Math.min(Number(limit) || 20, 100))
  const { data } = await client.get('/search/repositories', {
    query: { q: query, per_page: capped },
  })
  const items = ((data && data.items) || []).slice(0, capped)
  return {
    total: (data && data.total_count) || items.length,
    repos: items.map(normalizeRepo),
  }
}

export async function createRepo(client, { name, org, description, private: isPrivate = true, autoInit = false }) {
  if (!name) throw new Error('name is required')
  const payload = {
    name,
    description: description || '',
    private: Boolean(isPrivate),
    auto_init: Boolean(autoInit),
  }
  const path = org ? `/orgs/${org}/repos` : '/user/repos'
  const { data } = await client.post(path, payload)
  return normalizeRepo(data)
}

const REPO_PART_RE = /^(?!-)(?!.*--)[A-Za-z0-9._-]{1,100}$/
const TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,49}$/
const VARIABLE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/
const SECRET_NAME_RE = /SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|CREDENTIAL|API_KEY/i

function validateRepoPart(value, label) {
  const text = String(value || '').trim()
  if (!REPO_PART_RE.test(text) || text === '.' || text === '..') {
    throw new Error(`refusing an invalid ${label}: "${text.slice(0, 100)}"`)
  }
  return text
}

function validateTopics(topics) {
  if (topics === undefined || topics === null) return []
  if (!Array.isArray(topics)) throw new Error('topics must be an array of strings')
  const out = []
  for (const raw of topics) {
    const topic = String(raw || '').trim().toLowerCase()
    if (!TOPIC_RE.test(topic)) throw new Error(`refusing an invalid topic: "${topic.slice(0, 50)}"`)
    if (!out.includes(topic)) out.push(topic)
  }
  return out.slice(0, 20)
}

function validateVariables(variables) {
  if (variables === undefined || variables === null) return []
  if (typeof variables !== 'object' || Array.isArray(variables)) throw new Error('variables must be an object of name: value pairs')
  const entries = Object.entries(variables)
  if (entries.length > 50) throw new Error('refusing more than 50 variables in one bootstrap')
  for (const [name, rawValue] of entries) {
    if (!VARIABLE_NAME_RE.test(name)) throw new Error(`refusing an invalid variable name: "${String(name).slice(0, 60)}"`)
    if (SECRET_NAME_RE.test(name)) throw new Error(`refusing a secret-like variable name: "${name}" — use GitHub secrets, not variables`)
    const value = String(rawValue ?? '')
    if (value.length > 10000) throw new Error(`variable ${name} is too long`)
    for (const pattern of SECRET_PATTERNS) {
      pattern.re.lastIndex = 0
      if (pattern.re.test(value)) throw new Error(`refusing a secret value in variable ${name}`)
    }
  }
  return entries
}

function validateProtection(branchProtection) {
  if (branchProtection === undefined || branchProtection === null) return null
  if (typeof branchProtection !== 'object' || Array.isArray(branchProtection)) {
    throw new Error('branchProtection must be an object')
  }
  const branch = branchProtection.branch ? String(branchProtection.branch).trim() : ''
  if (branch && !/^(?!-)(?!.*\.\.)[A-Za-z0-9._/-]{1,120}$/.test(branch)) {
    throw new Error(`refusing an invalid protection branch: "${branch.slice(0, 60)}"`)
  }
  const approvals = Number(branchProtection.approvals || 0)
  if (!Number.isInteger(approvals) || approvals < 0 || approvals > 10) {
    throw new Error('branchProtection.approvals must be an integer from 0 to 10')
  }
  const contexts = Array.isArray(branchProtection.contexts) ? branchProtection.contexts.map((c) => String(c)) : []
  return {
    branch,
    approvals,
    strict: branchProtection.strict !== false,
    dismissStale: branchProtection.dismissStale !== false,
    contexts,
    enforceAdmins: branchProtection.enforceAdmins === true,
    allowForcePushes: branchProtection.allowForcePushes === true,
    allowDeletions: branchProtection.allowDeletions === true,
  }
}

export async function createRepoFromTemplate(client, {
  templateOwner, templateRepo, owner, name, description = '', isPrivate = true,
  includeAllBranches = false, topics = [], branchProtection, variables = {},
  dryRun = false, confirm = false, attempts = 8, sleep,
} = {}) {
  const tOwner = validateRepoPart(templateOwner, 'template owner')
  const tRepo = validateRepoPart(templateRepo, 'template repository')
  const targetOwner = validateRepoPart(owner, 'repository owner')
  const targetName = validateRepoPart(name, 'repository name')
  const cleanTopics = validateTopics(topics)
  const variableEntries = validateVariables(variables)
  const protection = validateProtection(branchProtection)

  const { data: template } = await client.get(`/repos/${tOwner}/${tRepo}`)
  if (!template || template.is_template !== true) {
    throw new Error(`${tOwner}/${tRepo} is not a template repository`)
  }

  const steps = []
  const fullName = `${targetOwner}/${targetName}`
  if (dryRun === true) {
    const plan = [
      { step: 'verifyTemplate', ok: true },
      { step: 'generateRepository', ok: true, planned: true },
      { step: 'waitDefaultBranch', ok: true, planned: true },
    ]
    if (cleanTopics.length) plan.push({ step: 'topics', ok: true, planned: true })
    for (const [varName] of variableEntries) plan.push({ step: `variable:${varName}`, ok: true, planned: true })
    if (protection) plan.push({ step: 'branchProtection', ok: true, planned: true })
    return {
      created: false,
      dryRun: true,
      template: `${tOwner}/${tRepo}`,
      fullName,
      description,
      private: isPrivate !== false,
      includeAllBranches: Boolean(includeAllBranches),
      topics: cleanTopics,
      steps: plan,
    }
  }

  if (confirm !== true) {
    throw new Error('refusing to create a repository from a template without confirm: true')
  }

  const { data: created } = await client.post(`/repos/${tOwner}/${tRepo}/generate`, {
    owner: targetOwner,
    name: targetName,
    description: description || '',
    private: isPrivate !== false,
    include_all_branches: Boolean(includeAllBranches),
  })
  steps.push({ step: 'generateRepository', ok: true })
  const resultOwner = String((created && created.owner && created.owner.login) || targetOwner)
  const resultName = String((created && created.name) || targetName)
  const resultFullName = (created && created.full_name) || `${resultOwner}/${resultName}`
  const url = (created && created.html_url) || `https://github.com/${resultFullName}`
  const base = { created: true, template: `${tOwner}/${tRepo}`, fullName: resultFullName, url }

  let defaultBranch = ''
  try {
    defaultBranch = await repoDefaultBranch(client, { owner: resultOwner, repo: resultName, attempts, sleep })
    steps.push({ step: 'waitDefaultBranch', ok: true })
  } catch (err) {
    steps.push({ step: 'waitDefaultBranch', ok: false, error: String((err && err.message) || err).slice(0, 300) })
    defaultBranch = ''
  }

  if (cleanTopics.length) {
    if (!defaultBranch) {
      steps.push({ step: 'topics', ok: false, error: 'default branch is not ready; topics not applied' })
    } else {
      try {
        await client.put(`/repos/${resultOwner}/${resultName}/topics`, { names: cleanTopics })
        steps.push({ step: 'topics', ok: true })
      } catch (err) {
        steps.push({ step: 'topics', ok: false, error: String((err && err.message) || err).slice(0, 300) })
      }
    }
  }

  for (const [varName, rawValue] of variableEntries) {
    if (!defaultBranch) {
      steps.push({ step: `variable:${varName}`, ok: false, error: 'default branch is not ready; variable not applied' })
      continue
    }
    try {
      await setVariable(client, { owner: resultOwner, repo: resultName, name: varName, value: rawValue })
      steps.push({ step: `variable:${varName}`, ok: true })
    } catch (err) {
      steps.push({ step: `variable:${varName}`, ok: false, error: String((err && err.message) || err).slice(0, 300) })
    }
  }

  if (protection) {
    const branch = protection.branch || defaultBranch
    if (!branch) {
      steps.push({ step: 'branchProtection', ok: false, error: 'default branch is not ready; protection not applied' })
    } else {
      try {
        await setBranchProtection(client, {
          owner: resultOwner,
          repo: resultName,
          branch,
          approvals: protection.approvals,
          strict: protection.strict,
          dismissStale: protection.dismissStale,
          contexts: protection.contexts,
          enforceAdmins: protection.enforceAdmins,
          allowForcePushes: protection.allowForcePushes,
          allowDeletions: protection.allowDeletions,
        })
        steps.push({ step: 'branchProtection', ok: true })
      } catch (err) {
        steps.push({ step: 'branchProtection', ok: false, error: String((err && err.message) || err).slice(0, 300) })
      }
    }
  }

  return { ...base, defaultBranch, steps }
}

export async function editRepo(client, { owner, repo, description, homepage, private: isPrivate, archived, topics }) {
  ensureRepo({ owner, repo })
  const payload = {}
  if (description !== undefined) payload.description = description
  if (homepage !== undefined) payload.homepage = homepage
  if (isPrivate !== undefined) payload.private = Boolean(isPrivate)
  if (archived !== undefined) payload.archived = Boolean(archived)
  const { data } = Object.keys(payload).length
    ? await client.patch(`/repos/${owner}/${repo}`, payload)
    : { data: null }
  const result = data ? normalizeRepo(data) : await getRepo(client, { owner, repo })
  if (Array.isArray(topics)) {
    // The topics endpoint is separate and its response is the only place the applied
    // list is reported: a PATCH response may still carry the previous topics.
    const { data: topicData } = await client.put(`/repos/${owner}/${repo}/topics`, { names: topics })
    if (topicData && Array.isArray(topicData.names)) result.topics = topicData.names
  }
  return result
}
