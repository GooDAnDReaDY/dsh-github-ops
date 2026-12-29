// GitHub Security Alerts: Dependabot, Secret Scanning, and CodeQL (Code Scanning).
//
// These endpoints return 404 or 403 if the repository does not have the feature enabled
// or if the token lacks the security_events / repo scope. The tools degrade gracefully
// with { enabled: false, reason: "..." } instead of failing the caller.
import { lstat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import { validateCwd } from '../scm-write.js'

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function summarizeSbom(sbom) {
  const packages = Array.isArray(sbom && sbom.packages) ? sbom.packages : []
  const licenses = {}
  const ecosystems = {}
  for (const pkg of packages) {
    const concluded = pkg && pkg.licenseConcluded && pkg.licenseConcluded !== 'NOASSERTION' ? pkg.licenseConcluded : null
    const declared = pkg && pkg.licenseDeclared && pkg.licenseDeclared !== 'NOASSERTION' ? pkg.licenseDeclared : null
    const simple = pkg && pkg.license && typeof pkg.license === 'string' ? pkg.license : null
    const license = concluded || declared || simple || 'UNKNOWN'
    licenses[license] = (licenses[license] || 0) + 1
    let ecosystem = 'unknown'
    const refs = Array.isArray(pkg && pkg.externalRefs) ? pkg.externalRefs : []
    for (const ref of refs) {
      const locator = String((ref && ref.referenceLocator) || '')
      const match = locator.match(/^pkg:([^/]+)\//)
      if (match) {
        ecosystem = match[1]
        break
      }
    }
    ecosystems[ecosystem] = (ecosystems[ecosystem] || 0) + 1
  }
  const version = (sbom && (sbom.spdxVersion || sbom.specVersion)) || null
  return {
    format: version ? `SPDX ${version}` : ((sbom && sbom.bomFormat) || 'SPDX'),
    spdxVersion: version,
    name: (sbom && sbom.name) || null,
    packageCount: packages.length,
    licenses,
    ecosystems,
  }
}

/** SBOM from GitHub Dependency Graph, with graceful fallback when it is disabled. */
export async function getRepoSbom(client, { owner, repo, saveTo } = {}) {
  ensureRepo({ owner, repo })
  let data
  try {
    const response = await client.get(`/repos/${owner}/${repo}/dependency-graph/sbom`)
    data = response && response.data
  } catch (err) {
    const status = err && err.status
    if (status === 404 || status === 403) {
      return {
        available: false,
        reason: `Dependency Graph SBOM is not available (HTTP ${status}); enable Dependency Graph and grant the token dependency-graph read access.`,
        format: null,
        spdxVersion: null,
        packageCount: 0,
        licenses: {},
        ecosystems: {},
      }
    }
    throw err
  }
  const sbom = data && data.sbom ? data.sbom : data
  const summary = summarizeSbom(sbom)
  let savedTo = null
  if (saveTo !== undefined && saveTo !== null && String(saveTo).trim()) {
    const target = String(saveTo).trim()
    if (/[\x00-\x1f]/.test(target)) throw new Error('saveTo may not contain control characters')
    if (!isAbsolute(target)) throw new Error('saveTo must be an absolute file path')
    const resolvedTarget = resolve(target)
    validateCwd(dirname(resolvedTarget))
    try {
      const existing = await lstat(resolvedTarget)
      if (existing.isSymbolicLink()) throw new Error('saveTo must not point to a symbolic link')
      if (existing.isDirectory()) throw new Error('saveTo must be a file path, not a directory')
    } catch (err) {
      if (!err || err.code !== 'ENOENT') throw err
    }
    await writeFile(resolvedTarget, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8')
    savedTo = resolvedTarget
  }
  return { available: true, ...summary, ...(savedTo ? { savedTo } : {}) }
}

function parseDsseStatement(envelope) {
  try {
    const payload = envelope && envelope.payload
    if (!payload || typeof payload !== 'string') return null
    const parsed = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function normalizeAttestation(attestation, subjectDigest) {
  const bundle = (attestation && attestation.bundle) || {}
  const envelope = bundle.dsseEnvelope || {}
  const statement = parseDsseStatement(envelope)
  const subjects = statement && Array.isArray(statement.subject) ? statement.subject : []
  const subjectMatches = subjects.some((subject) => {
    const sha = subject && subject.digest && subject.digest.sha256
    return sha && `sha256:${String(sha).toLowerCase()}` === subjectDigest.toLowerCase()
  })
  const verified = Boolean(attestation && attestation.verified === true) || Boolean(
    statement && subjectMatches && bundle.verificationMaterial,
  )
  return {
    predicateType: (statement && statement.predicateType) || (attestation && attestation.predicateType) || null,
    verified,
    bundle: {
      mediaType: bundle.mediaType || null,
      bundleUrl: (attestation && (attestation.bundle_url || attestation.bundleUrl)) || null,
      initiator: (attestation && attestation.initiator) || null,
      hasDsseEnvelope: Boolean(envelope && (envelope.payload || envelope.payloadType || envelope.signatures)),
      hasVerificationMaterial: Boolean(bundle.verificationMaterial),
      signatureCount: Array.isArray(envelope.signatures) ? envelope.signatures.length : 0,
    },
  }
}

/** Artifact attestations for a sha256 subject digest; 404 degrades to an empty list. */
export async function listArtifactAttestations(client, { owner, repo, subjectDigest }) {
  ensureRepo({ owner, repo })
  const digest = String(subjectDigest || '').trim()
  if (!/^sha256:[0-9a-f]{64}$/i.test(digest)) {
    throw new Error('subjectDigest must match sha256:<64 hex characters>')
  }
  let data
  try {
    const response = await client.get(`/repos/${owner}/${repo}/attestations/${digest}`)
    data = response && response.data
  } catch (err) {
    const status = err && err.status
    if (status === 404) {
      return {
        available: false,
        subjectDigest: digest,
        count: 0,
        attestations: [],
        reason: `No attestations found for ${digest}`,
      }
    }
    throw err
  }
  const raw = (data && Array.isArray(data.attestations)) ? data.attestations : []
  const attestations = raw.map((item) => normalizeAttestation(item, digest))
  return {
    available: true,
    subjectDigest: digest,
    count: attestations.length,
    attestations,
  }
}

export function redactSecrets(text) {
  if (typeof text !== 'string') return text
  return text
    .replace(/(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(?:Authorization|Cookie|x-api-key|X-Auth-Token)\s*[:=]\s*[^\s,;]+/gi, '[REDACTED_HEADER]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
}

async function safeAlertCall(client, path, query, featureName) {
  try {
    const { data } = await client.get(path, { query })
    return { enabled: true, data: Array.isArray(data) ? data : [] }
  } catch (err) {
    const status = err && err.status
    if (status === 404 || status === 403) {
      return {
        enabled: false,
        reason: `${featureName} is not enabled or token lacks required security scope (HTTP ${status})`,
        data: [],
      }
    }
    throw err
  }
}

export function normalizeDependabotAlert(item) {
  if (!item || typeof item !== 'object') return item
  const adv = item.security_advisory || {}
  const dep = item.dependency || {}
  const pkg = dep.package || {}
  const vuln = item.security_vulnerability || {}
  return {
    number: item.number,
    state: item.state,
    dependency: {
      packageName: pkg.name || '',
      ecosystem: pkg.ecosystem || '',
      manifestPath: dep.manifest_path || '',
      scope: dep.scope || '',
    },
    advisory: {
      ghsaId: adv.ghsa_id || '',
      cveId: adv.cve_id || '',
      summary: redactSecrets(adv.summary || ''),
      severity: adv.severity || '',
      cvssScore: (adv.cvss && adv.cvss.score) ?? null,
    },
    fixedIn: (vuln.first_patched_version && vuln.first_patched_version.identifier) || null,
    url: item.html_url || '',
    createdAt: item.created_at || '',
  }
}

export function normalizeSecretAlert(item) {
  if (!item || typeof item !== 'object') return item
  return {
    number: item.number,
    secretType: item.secret_type || '',
    secretTypeDisplayName: item.secret_type_display_name || item.secret_type || '',
    state: item.state || '',
    resolution: item.resolution || null,
    url: item.html_url || '',
    createdAt: item.created_at || '',
  }
}

export function normalizeCodeScanningAlert(item) {
  if (!item || typeof item !== 'object') return item
  const rule = item.rule || {}
  const inst = item.most_recent_instance || {}
  const loc = inst.location || {}
  return {
    number: item.number,
    ruleId: rule.id || '',
    ruleSeverity: rule.security_severity_level || rule.severity || '',
    ruleDescription: rule.description || '',
    state: item.state || '',
    message: redactSecrets((inst.message && inst.message.text) || ''),
    path: loc.path || '',
    startLine: loc.start_line ?? null,
    url: item.html_url || '',
    createdAt: item.created_at || '',
  }
}

/**
 * List security alerts across Dependabot, Secret Scanning, and CodeQL.
 * Gracefully degrades if any feature is disabled or permissions are missing.
 */
export async function listSecurityAlerts(client, { owner, repo, state = 'open', severity, limit = 30 } = {}) {
  ensureRepo({ owner, repo })
  const perPage = Math.max(1, Math.min(Number(limit) || 30, 100))

  const depQuery = { per_page: perPage }
  if (state && state !== 'all') depQuery.state = state
  if (severity) depQuery.severity = severity

  const secQuery = { per_page: perPage }
  if (state && state !== 'all') secQuery.state = state === 'fixed' || state === 'dismissed' ? 'resolved' : state

  const codeQuery = { per_page: perPage }
  if (state && state !== 'all') codeQuery.state = state
  if (severity) codeQuery.severity = severity

  const [depRes, secRes, codeRes] = await Promise.all([
    safeAlertCall(client, `/repos/${owner}/${repo}/dependabot/alerts`, depQuery, 'Dependabot'),
    safeAlertCall(client, `/repos/${owner}/${repo}/secret-scanning/alerts`, secQuery, 'Secret Scanning'),
    safeAlertCall(client, `/repos/${owner}/${repo}/code-scanning/alerts`, codeQuery, 'Code Scanning'),
  ])

  const dependabotAlerts = depRes.data.map(normalizeDependabotAlert)
  const secretAlerts = secRes.data.map(normalizeSecretAlert)
  const codeAlerts = codeRes.data.map(normalizeCodeScanningAlert)

  let criticalCount = 0
  let highCount = 0
  let mediumCount = 0
  let lowCount = 0

  for (const a of dependabotAlerts) {
    const s = String(a.advisory?.severity || '').toLowerCase()
    if (s === 'critical') criticalCount++
    else if (s === 'high') highCount++
    else if (s === 'medium') mediumCount++
    else if (s === 'low') lowCount++
  }

  for (const a of codeAlerts) {
    const s = String(a.ruleSeverity || '').toLowerCase()
    if (s === 'critical') criticalCount++
    else if (s === 'high' || s === 'error') highCount++
    else if (s === 'medium' || s === 'warning') mediumCount++
    else if (s === 'low' || s === 'note') lowCount++
  }

  for (const a of secretAlerts) {
    if (a.state === 'open') criticalCount++
  }

  const totalCount = dependabotAlerts.length + secretAlerts.length + codeAlerts.length

  return {
    owner,
    repo,
    totalCount,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    dependabot: {
      enabled: depRes.enabled,
      reason: depRes.reason,
      count: dependabotAlerts.length,
      alerts: dependabotAlerts,
    },
    secretScanning: {
      enabled: secRes.enabled,
      reason: secRes.reason,
      count: secretAlerts.length,
      alerts: secretAlerts,
    },
    codeScanning: {
      enabled: codeRes.enabled,
      reason: codeRes.reason,
      count: codeAlerts.length,
      alerts: codeAlerts,
    },
  }
}

/**
 * Get details for a single Dependabot alert.
 */
export async function getDependabotAlert(client, { owner, repo, alertNumber }) {
  ensureRepo({ owner, repo })
  if (!alertNumber) throw new Error('alertNumber is required')
  const num = Number(alertNumber)
  const { data } = await client.get(`/repos/${owner}/${repo}/dependabot/alerts/${num}`)
  const norm = normalizeDependabotAlert(data)
  const adv = (data && data.security_advisory) || {}
  const vuln = (data && data.security_vulnerability) || {}
  return {
    ...norm,
    vulnerableVersionRange: vuln.vulnerable_version_range || '',
    advisory: {
      ...norm.advisory,
      description: redactSecrets(adv.description || ''),
      references: (adv.references || []).map((r) => r.url || r),
    },
    updatedAt: data.updated_at || '',
    dismissedAt: data.dismissed_at || '',
    dismissReason: data.dismiss_reason || '',
    fixedAt: data.fixed_at || '',
  }
}
const REMEDIATION_ALERT_TYPES = ['dependabot', 'code_scanning', 'secret_scanning']

function unavailablePlan(alertType, alertNumber, reason) {
  return {
    alertType, alertNumber, available: false, reason,
    alert: {}, severity: '', summary: reason, existingPr: null,
    recommendedSteps: [], agentPrompt: '',
  }
}

async function findDependabotPr(client, { owner, repo, packageName }) {
  try {
    const { data } = await client.get(`/repos/${owner}/${repo}/pulls`, { query: { state: 'open', per_page: 100 } })
    const list = Array.isArray(data) ? data : []
    const needle = String(packageName || '').toLowerCase()
    if (!needle) return null
    const pr = list.find((p) => {
      const login = String((p.user && p.user.login) || '').toLowerCase()
      if (login !== 'dependabot[bot]' && login !== 'dependabot') return false
      return String(p.title || '').toLowerCase().includes(needle) || String(p.body || '').toLowerCase().includes(needle)
    })
    return pr ? { number: pr.number, title: pr.title || '', url: pr.html_url || '', state: pr.state || 'open' } : null
  } catch (err) { void err; return null }
}

async function dependabotPlan(client, { owner, repo, alertNumber }) {
  let data
  try {
    const res = await client.get(`/repos/${owner}/${repo}/dependabot/alerts/${Number(alertNumber)}`)
    data = res.data
  } catch (err) {
    const status = err && err.status
    if (status === 403 || status === 404) return unavailablePlan('dependabot', alertNumber, `Dependabot alert is not available (HTTP ${status}) or token lacks security scope`)
    throw err
  }
  const norm = normalizeDependabotAlert(data)
  const adv = (data && data.security_advisory) || {}
  const vuln = (data && data.security_vulnerability) || {}
  const dep = norm.dependency || {}
  const pkg = dep.packageName || ''
  const fixedIn = norm.fixedIn || null
  const vulnerableRange = vuln.vulnerable_version_range || ''
  const alert = {
    number: Number(alertNumber), state: norm.state || '',
    package: pkg, ecosystem: dep.ecosystem || '', manifestPath: dep.manifestPath || '',
    vulnerableVersionRange: vulnerableRange, firstPatchedVersion: fixedIn,
    cvss: norm.advisory ? norm.advisory.cvssScore : null,
    ghsaId: norm.advisory ? norm.advisory.ghsaId : '', cveId: norm.advisory ? norm.advisory.cveId : '',
    summary: redactSecrets((norm.advisory && norm.advisory.summary) || ''), url: norm.url || '',
  }
  const severity = String((norm.advisory && norm.advisory.severity) || '').toLowerCase()
  const existingPr = await findDependabotPr(client, { owner, repo, packageName: pkg })
  const steps = []
  if (existingPr) steps.push(`Review and merge existing Dependabot PR #${existingPr.number}: ${existingPr.title}`)
  steps.push(`Update ${pkg || 'the dependency'}${dep.ecosystem ? ` (${dep.ecosystem})` : ''} from ${vulnerableRange || 'the vulnerable range'} to ${fixedIn ? `at least ${fixedIn}` : 'a safe version or remove it'} in ${dep.manifestPath || 'the manifest'}, regenerate the lockfile, and run tests.`)
  if (!fixedIn) steps.push('No patched version is available: add a mitigation or pin a safe alternative and monitor the GHSA/CVE.')
  steps.push(`Re-check Dependabot alert #${alertNumber} and confirm it is resolved.`)
  const summary = `${severity || 'unknown'} Dependabot alert #${alertNumber}: ${pkg || 'package'} (${dep.ecosystem || 'unknown ecosystem'}) ${vulnerableRange || ''} → ${fixedIn || 'no patched version'}${dep.manifestPath ? ` in ${dep.manifestPath}` : ''}${existingPr ? `; existing PR #${existingPr.number}` : ''}`
  const agentPrompt = redactSecrets([
    `Security remediation plan for ${owner}/${repo} Dependabot alert #${alertNumber}.`,
    `Severity: ${severity || 'unknown'}. Package: ${pkg} (${dep.ecosystem || 'unknown ecosystem'}), manifest: ${dep.manifestPath || 'unknown'}, vulnerable range: ${vulnerableRange || 'unknown'}, first patched version: ${fixedIn || 'none'}.`,
    `Advisory: ${alert.ghsaId || 'unknown GHSA'}${alert.cveId ? ` / ${alert.cveId}` : ''}; CVSS: ${alert.cvss ?? 'unknown'}. Summary: ${alert.summary}`,
    existingPr ? `Existing open Dependabot PR: #${existingPr.number} ${existingPr.url}` : 'Existing open Dependabot PR: none found.',
    'Recommended steps:', ...steps.map((s) => `- ${s}`),
    'Do not create commits, branches or pull requests without explicit approval from the operator.',
  ].join('\n'))
  return { alertType: 'dependabot', alertNumber: Number(alertNumber), available: true, alert, severity, summary, existingPr, recommendedSteps: steps, agentPrompt }
}

async function codeScanningPlan(client, { owner, repo, alertNumber }) {
  let data
  try {
    const res = await client.get(`/repos/${owner}/${repo}/code-scanning/alerts/${Number(alertNumber)}`)
    data = res.data
  } catch (err) {
    const status = err && err.status
    if (status === 403 || status === 404) return unavailablePlan('code_scanning', alertNumber, `Code scanning alert is not available (HTTP ${status}) or token lacks security scope`)
    throw err
  }
  const rule = (data && data.rule) || {}
  const inst = (data && data.most_recent_instance) || {}
  const loc = inst.location || {}
  const tags = Array.isArray(rule.tags) ? rule.tags.map(String) : []
  const cwe = [...new Set(tags.map((tag) => {
    const m = tag.match(/cwe[-_]?(\d+)/i)
    return m ? `CWE-${m[1]}` : ''
  }).filter(Boolean))]
  const severity = String(rule.security_severity_level || rule.severity || '').toLowerCase()
  const alert = {
    number: Number(alertNumber), state: (data && data.state) || '',
    ruleId: rule.id || '', ruleDescription: redactSecrets(rule.description || ''),
    severity, message: redactSecrets((inst.message && inst.message.text) || ''),
    path: loc.path || '', startLine: loc.start_line ?? null, endLine: loc.end_line ?? null,
    cwe, url: (data && data.html_url) || '', createdAt: (data && data.created_at) || '',
  }
  const steps = [
    `Open ${alert.path || 'the reported file'}${alert.startLine != null ? ` at line ${alert.startLine}` : ''} and fix rule ${alert.ruleId || 'unknown'}${cwe.length ? ` (${cwe.join(', ')})` : ''}.`,
    `Reproduce the issue locally, run the relevant tests and CodeQL/security scan, and confirm rule ${alert.ruleId || 'unknown'} no longer triggers.`,
    `Re-check Code scanning alert #${alertNumber} and confirm it is resolved.`,
  ]
  const summary = `${severity || 'unknown'} Code scanning alert #${alertNumber}: ${alert.ruleId || 'rule'} in ${alert.path || 'unknown file'}${alert.startLine != null ? `:${alert.startLine}` : ''}${cwe.length ? ` (${cwe.join(', ')})` : ''}`
  const agentPrompt = redactSecrets([
    `Security remediation plan for ${owner}/${repo} Code scanning alert #${alertNumber}.`,
    `Rule: ${alert.ruleId || 'unknown'} — ${alert.ruleDescription || 'no description'}. Severity: ${severity || 'unknown'}. CWE: ${cwe.join(', ') || 'unknown'}.`,
    `Location: ${alert.path || 'unknown file'}${alert.startLine != null ? ` line ${alert.startLine}${alert.endLine != null ? `-${alert.endLine}` : ''}` : ''}. Message: ${alert.message || 'none'}.`,
    'Recommended steps:', ...steps.map((s) => `- ${s}`),
    'Do not create commits, branches or pull requests without explicit approval from the operator.',
  ].join('\n'))
  return { alertType: 'code_scanning', alertNumber: Number(alertNumber), available: true, alert, severity, summary, existingPr: null, recommendedSteps: steps, agentPrompt }
}

async function secretScanningPlan(client, { owner, repo, alertNumber }) {
  let data
  try {
    const res = await client.get(`/repos/${owner}/${repo}/secret-scanning/alerts/${Number(alertNumber)}`)
    data = res.data
  } catch (err) {
    const status = err && err.status
    if (status === 403 || status === 404) return unavailablePlan('secret_scanning', alertNumber, `Secret scanning alert is not available (HTTP ${status}) or token lacks security scope`)
    throw err
  }
  const rawLocations = Array.isArray(data && data.locations) ? data.locations : []
  const locations = rawLocations.map((loc) => {
    const d = (loc && loc.details) || {}
    return {
      type: redactSecrets(String((loc && loc.type) || '')),
      path: redactSecrets(String(d.path || '')),
      startLine: d.start_line ?? null,
      endLine: d.end_line ?? null,
      commitSha: redactSecrets(String(d.commit_sha || '')),
      url: redactSecrets(String((loc && loc.html_url) || '')),
    }
  })
  const secretType = redactSecrets(String((data && data.secret_type) || ''))
  const secretTypeDisplayName = redactSecrets(String((data && (data.secret_type_display_name || data.secret_type)) || 'Secret'))
  const state = String((data && data.state) || '')
  const severity = state === 'open' ? 'critical' : 'medium'
  const alert = {
    number: Number(alertNumber), secretType, secretTypeDisplayName, state,
    resolution: (data && data.resolution) || null, locations,
    url: String((data && data.html_url) || ''), createdAt: String((data && data.created_at) || ''),
  }
  const steps = [
    `Revoke and rotate the exposed ${secretTypeDisplayName} credential immediately.`,
    ...locations.map((l, i) => `Remove the leaked ${secretTypeDisplayName} value from ${l.path || `location ${i + 1}`}${l.startLine != null ? ` line ${l.startLine}` : ''}${l.commitSha ? ` (commit ${l.commitSha.slice(0, 12)})` : ''}; if it was committed, purge it from history.`),
    'Store the replacement credential in the credential store or environment secret and update configuration.',
    `Re-check Secret scanning alert #${alertNumber} and confirm it is resolved.`,
  ]
  const summary = `${severity} Secret scanning alert #${alertNumber}: ${secretTypeDisplayName} (${state || 'open'}), ${locations.length} location(s); secret value redacted`
  const agentPrompt = redactSecrets([
    `Security remediation plan for ${owner}/${repo} Secret scanning alert #${alertNumber}.`,
    `Secret type: ${secretTypeDisplayName} (${secretType || 'unknown'}). State: ${state || 'unknown'}. Locations: ${locations.length}.`,
    ...locations.map((l, i) => `- Location ${i + 1}: ${l.type || 'location'} at ${l.path || 'unknown path'}${l.startLine != null ? ` line ${l.startLine}${l.endLine != null ? `-${l.endLine}` : ''}` : ''}${l.commitSha ? ` commit ${l.commitSha}` : ''}.`),
    'The secret value and request headers are redacted and must never be printed, logged or placed in the prompt.',
    'Recommended steps:', ...steps.map((s) => `- ${s}`),
    'Do not create commits, branches or pull requests without explicit approval from the operator.',
  ].join('\n'))
  return { alertType: 'secret_scanning', alertNumber: Number(alertNumber), available: true, alert, severity, summary, existingPr: null, recommendedSteps: steps, agentPrompt }
}

export async function buildRemediationPlan(client, { owner, repo, alertType, alertNumber } = {}) {
  ensureRepo({ owner, repo })
  const type = String(alertType || '').trim()
  if (!REMEDIATION_ALERT_TYPES.includes(type)) {
    throw new Error(`alertType must be one of: ${REMEDIATION_ALERT_TYPES.join(', ')}`)
  }
  const num = Number(alertNumber)
  if (!Number.isInteger(num) || num <= 0) throw new Error('alertNumber must be a positive integer')
  if (type === 'dependabot') return dependabotPlan(client, { owner, repo, alertNumber: num })
  if (type === 'code_scanning') return codeScanningPlan(client, { owner, repo, alertNumber: num })
  return secretScanningPlan(client, { owner, repo, alertNumber: num })
}
