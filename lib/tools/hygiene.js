// Cross-repository hygiene and drift audit for an organization or user.

const HYGIENE_CACHE = new Map()

export function clearHygieneCache() {
  HYGIENE_CACHE.clear()
}

const ALL_CHECKS = ['branchProtection', 'communityFiles', 'staleBranches', 'draftReleases', 'securityFeatures']
const SEVERITY_PENALTY = { critical: 30, high: 25, medium: 15, low: 10, unknown: 0 }

function normalizeChecks(input) {
  if (!input) return ALL_CHECKS.slice()
  const list = Array.isArray(input) ? input : String(input).split(',')
  const normalized = list.map((x) => String(x).trim()).filter(Boolean).map((x) => {
    const match = ALL_CHECKS.find((c) => c.toLowerCase() === x.toLowerCase())
    if (!match) throw new Error(`unknown hygiene check: ${x}`)
    return match
  })
  return normalized.length ? [...new Set(normalized)] : ALL_CHECKS.slice()
}

function scoreFromIssues(issues) {
  let score = 100
  for (const issue of issues) score -= SEVERITY_PENALTY[issue.severity] ?? 5
  return Math.max(0, score)
}

async function safeGet(client, path, opts) {
  try {
    const res = await client.get(path, opts)
    return { ok: true, data: res.data }
  } catch (err) {
    return { ok: false, status: err && err.status, error: err }
  }
}

export async function auditOrgHygiene(client, { org = '', repos: repoInput, staleBranchDays = 30, checks, limit = 30, cacheTtlMs = 60000, now = Date.now() } = {}) {
  const checkList = normalizeChecks(checks)
  const cappedLimit = Math.max(1, Math.min(Number(limit) || 30, 100))
  const staleDays = Math.max(1, Number(staleBranchDays) || 30)
  let targetOrg = String(org || '').trim()
  if (!targetOrg) {
    const user = await safeGet(client, '/user')
    targetOrg = (user.ok && user.data && user.data.login) || ''
  }
  if (!targetOrg) throw new Error('an organization or user name is required')
  const explicit = Array.isArray(repoInput) ? repoInput : null
  const explicitKey = explicit ? ':' + explicit.map((x) => (typeof x === 'string' ? x : x.full_name || x.name || '')).join(',') : ''
  const cacheKey = `${targetOrg}:${cappedLimit}:${staleDays}:${checkList.join(',')}${explicitKey}`
  const cached = HYGIENE_CACHE.get(cacheKey)
  if (cached && cacheTtlMs > 0 && (now - cached.timestamp < cacheTtlMs)) return { ...cached.data, cached: true }

  let rawRepos = []
  if (explicit) {
    rawRepos = explicit
  } else {
    const orgRes = await safeGet(client, `/orgs/${targetOrg}/repos`, { query: { per_page: cappedLimit, sort: 'pushed', direction: 'desc' } })
    if (orgRes.ok && Array.isArray(orgRes.data)) rawRepos = orgRes.data
    else {
      const userRes = await safeGet(client, `/users/${targetOrg}/repos`, { query: { per_page: cappedLimit, sort: 'pushed', direction: 'desc' } })
      rawRepos = userRes.ok && Array.isArray(userRes.data) ? userRes.data : []
    }
  }
  const reposList = rawRepos.map((entry) => {
    if (typeof entry === 'string') {
      const full = entry.includes('/') ? entry : `${targetOrg}/${entry}`
      const [ownerName, repoName] = full.split('/')
      return { full_name: full, name: repoName || '', owner: { login: ownerName || targetOrg }, default_branch: 'main' }
    }
    const full = entry.full_name || `${(entry.owner && entry.owner.login) || targetOrg}/${entry.name || ''}`
    return { ...entry, full_name: full }
  }).filter((r) => !r.archived).slice(0, cappedLimit)

  let rateLimitRemaining = null
  if (reposList.length > 0) {
    try {
      const rl = await client.get('/rate_limit')
      const rem = (rl.data && rl.data.resources && rl.data.resources.core && rl.data.resources.core.remaining) ?? (rl.data && rl.data.rate && rl.data.rate.remaining)
      if (typeof rem === 'number') {
        rateLimitRemaining = rem
        const needed = Math.max(20, reposList.length * 6)
        if (rem < needed) {
          const err = new Error(`GitHub rate limit too low for hygiene audit: ${rem} remaining, ${needed} required`)
          err.code = 'rate_limit_low'
          throw err
        }
      }
    } catch (err) {
      if (err && err.code === 'rate_limit_low') throw err
    }
  }

  const results = []
  for (let i = 0; i < reposList.length; i += 4) {
    const chunk = reposList.slice(i, i + 4)
    const chunkResults = await Promise.all(chunk.map((repo) => auditRepo(client, repo, { checkList, staleDays, now })))
    results.push(...chunkResults)
  }
  const overall = results.length ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length) : 100
  const result = {
    org: targetOrg, checkedCount: results.length, score: overall,
    staleBranchDays: staleDays, checks: checkList,
    rateLimit: { remaining: rateLimitRemaining },
    repos: results, cached: false, timestamp: new Date(now).toISOString(),
  }
  if (cacheTtlMs > 0) HYGIENE_CACHE.set(cacheKey, { timestamp: now, data: result })
  return result
}

async function auditRepo(client, repo, { checkList, staleDays, now } = {}) {
  const fullName = repo.full_name || ''
  const [ownerName, repoName] = fullName.split('/')
  const defaultBranch = repo.default_branch || 'main'
  const issues = []
  const add = (code, severity, detail) => issues.push({ code, severity, detail })

  if (checkList.includes('branchProtection')) {
    let protectedBranch = null
    let denied = false
    let bpStatus = null
    const bp = await safeGet(client, `/repos/${ownerName}/${repoName}/branches/${encodeURIComponent(defaultBranch)}/protection`)
    if (bp.ok) protectedBranch = true
    else {
      bpStatus = bp.status
      if (bp.status === 404) protectedBranch = false
      else denied = true
    }
    let rsStatus = null
    if (protectedBranch !== true) {
      const rs = await safeGet(client, `/repos/${ownerName}/${repoName}/rules/branches/${encodeURIComponent(defaultBranch)}`)
      if (rs.ok) {
        const rules = Array.isArray(rs.data) ? rs.data : []
        if (rules.length > 0) protectedBranch = true
        else if (protectedBranch === null) denied = true
      } else {
        rsStatus = rs.status
        if (rs.status === 403 || (rs.status === 404 && protectedBranch === null)) denied = true
      }
    }
    if (protectedBranch !== true) {
      if (denied) add('branchProtection', 'unknown', `branch protection/rulesets could not be verified (HTTP ${bpStatus || rsStatus || 'permission'})`)
      else add('branchProtection', 'medium', `default branch "${defaultBranch}" is not protected`)
    }
  }

  if (checkList.includes('communityFiles')) {
    const root = await safeGet(client, `/repos/${ownerName}/${repoName}/contents/`, { query: { ref: defaultBranch } })
    if (root.ok && Array.isArray(root.data)) {
      const names = root.data.map((e) => String((e && (e.name || e.path)) || '').toLowerCase())
      const missing = []
      if (!names.some((n) => ['readme.md', 'readme', 'readme.rst'].includes(n))) missing.push('README.md')
      if (!names.some((n) => ['license', 'license.md', 'license.txt'].includes(n))) missing.push('LICENSE')
      if (!names.includes('security.md')) missing.push('SECURITY.md')
      if (!names.includes('contributing.md')) missing.push('CONTRIBUTING.md')
      if (missing.length) add('communityFiles', missing.length >= 2 ? 'medium' : 'low', `missing community files: ${missing.join(', ')}`)
    } else {
      add('communityFiles', 'unknown', `repository contents could not be read (HTTP ${root.status || 'network'})`)
    }
  }

  if (checkList.includes('staleBranches')) {
    const br = await safeGet(client, `/repos/${ownerName}/${repoName}/branches`, { query: { per_page: 100 } })
    if (!br.ok || !Array.isArray(br.data)) {
      add('staleBranches', 'unknown', `branches could not be read (HTTP ${br.status || 'invalid response'})`)
    } else {
      const branches = br.data.filter((b) => b && b.name && b.name !== defaultBranch).slice(0, 50)
      const cutoff = now - staleDays * 86400000
      let stale = 0
      let unknown = 0
      for (let i = 0; i < branches.length; i += 4) {
        const chunk = branches.slice(i, i + 4)
        const counted = await Promise.all(chunk.map(async (branch) => {
          const commit = await safeGet(client, `/repos/${ownerName}/${repoName}/commits`, { query: { sha: branch.name, per_page: 1 } })
          if (!commit.ok || !Array.isArray(commit.data) || !commit.data[0]) return { stale: false, unknown: true }
          const top = commit.data[0]
          const dateStr = (top.commit && top.commit.committer && top.commit.committer.date)
            || (top.commit && top.commit.author && top.commit.author.date) || ''
          const t = Date.parse(dateStr)
          if (!Number.isFinite(t)) return { stale: false, unknown: true }
          return { stale: t < cutoff, unknown: false }
        }))
        for (const entry of counted) {
          if (entry.stale) stale += 1
          else if (entry.unknown) unknown += 1
        }
      }
      if (stale > 0) add('staleBranches', stale >= 10 ? 'medium' : 'low', `${stale} branches older than ${staleDays} days (excluding default)`)
      if (unknown > 0) add('staleBranches', 'unknown', `${unknown} branch ages could not be verified`)
    }
  }

  if (checkList.includes('draftReleases')) {
    const rel = await safeGet(client, `/repos/${ownerName}/${repoName}/releases`, { query: { per_page: 100 } })
    if (!rel.ok || !Array.isArray(rel.data)) {
      add('draftReleases', 'unknown', `releases could not be read (HTTP ${rel.status || 'invalid response'})`)
    } else {
      const cutoff = now - 14 * 86400000
      const drafts = rel.data.filter((r) => r && r.draft && Number.isFinite(Date.parse(r.created_at || '')) && Date.parse(r.created_at) < cutoff)
      if (drafts.length) add('draftReleases', 'low', `${drafts.length} draft releases older than 14 days`)
    }
  }

  if (checkList.includes('securityFeatures')) {
    let depEnabled = null
    let depUnknown = false
    let secretEnabled = null
    let secretUnknown = false
    const va = await safeGet(client, `/repos/${ownerName}/${repoName}/vulnerability-alerts`)
    if (va.ok) depEnabled = true
    else if (va.status === 404) depEnabled = false
    else depUnknown = true
    let sa = repo.security_and_analysis
    if (!sa) {
      const detail = await safeGet(client, `/repos/${ownerName}/${repoName}`)
      if (detail.ok) sa = detail.data && detail.data.security_and_analysis
      else secretUnknown = true
    }
    const sv = sa && sa.secret_scanning && sa.secret_scanning.status
    if (sv) secretEnabled = String(sv).toLowerCase() === 'enabled'
    else secretUnknown = true
    const disabled = []
    const unknown = []
    if (depEnabled === false) disabled.push('Dependabot alerts')
    if (depUnknown) unknown.push('Dependabot alerts')
    if (secretEnabled === false) disabled.push('Secret scanning')
    if (secretUnknown) unknown.push('Secret scanning')
    if (disabled.length) add('securityFeatures', 'medium', `disabled: ${disabled.join(', ')}`)
    if (unknown.length) add('securityFeatures', 'unknown', `could not verify: ${unknown.join(', ')}`)
  }

  return { fullName, score: scoreFromIssues(issues), issues }
}
