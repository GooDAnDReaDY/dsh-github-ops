// GitHub Environments and Deployments tools.
// Pure functions over a GitHub client.

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

/** List environments for a repository. */
export async function listEnvironments(client, { owner, repo, limit = 30 } = {}) {
  ensureRepo({ owner, repo })
  const perPage = Math.max(1, Math.min(Number(limit) || 30, 100))
  const { data } = await client.get(`/repos/${owner}/${repo}/environments`, {
    query: { per_page: perPage },
  })
  const envs = data && Array.isArray(data.environments) ? data.environments : []
  return {
    totalCount: data && typeof data.total_count === 'number' ? data.total_count : envs.length,
    environments: envs.map((env) => ({
      id: env.id,
      name: env.name,
      url: env.html_url || '',
      createdAt: env.created_at,
      updatedAt: env.updated_at,
      protectionRulesCount: Array.isArray(env.protection_rules) ? env.protection_rules.length : 0,
      protectionRules: (env.protection_rules || []).map((r) => ({
        id: r.id,
        type: r.type,
        waitTimer: r.wait_timer,
      })),
    })),
  }
}

/** List deployments for a repository. */
export async function listDeployments(client, { owner, repo, environment, ref, sha, task, limit = 30 } = {}) {
  ensureRepo({ owner, repo })
  const perPage = Math.max(1, Math.min(Number(limit) || 30, 100))
  const query = { per_page: perPage }
  if (environment) query.environment = environment
  if (ref) query.ref = ref
  if (sha) query.sha = sha
  if (task) query.task = task

  const { data } = await client.get(`/repos/${owner}/${repo}/deployments`, { query })
  const deployments = Array.isArray(data) ? data : []
  return {
    deployments: deployments.map((d) => ({
      id: d.id,
      sha: d.sha,
      ref: d.ref,
      task: d.task,
      environment: d.environment,
      description: d.description || '',
      creator: d.creator && d.creator.login,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
      url: d.url,
      statusesUrl: d.statuses_url,
    })),
  }
}

/** Create a new deployment for a ref. */
export async function createDeployment(client, {
  owner, repo, ref, environment = 'production', description, task = 'deploy',
  autoMerge = false, requiredContexts = [], transientEnvironment = false,
  productionEnvironment,
} = {}) {
  ensureRepo({ owner, repo })
  if (!ref) throw new Error('ref is required (branch name, tag or commit SHA)')

  const payload = {
    ref,
    environment,
    task,
    auto_merge: Boolean(autoMerge),
    required_contexts: Array.isArray(requiredContexts) ? requiredContexts : [],
    transient_environment: Boolean(transientEnvironment),
  }
  if (typeof productionEnvironment === 'boolean') {
    payload.production_environment = productionEnvironment
  }
  if (description) payload.description = String(description)

  const { data } = await client.post(`/repos/${owner}/${repo}/deployments`, payload)
  return {
    id: data && data.id,
    sha: data && data.sha,
    ref: data && data.ref,
    task: data && data.task,
    environment: data && data.environment,
    description: (data && data.description) || '',
    creator: data && data.creator && data.creator.login,
    createdAt: data && data.created_at,
    url: data && data.url,
    statusesUrl: data && data.statuses_url,
  }
}

/** List deployment statuses. */
export async function listDeploymentStatuses(client, { owner, repo, deploymentId, limit = 30 } = {}) {
  ensureRepo({ owner, repo })
  if (!deploymentId) throw new Error('deploymentId is required')
  const perPage = Math.max(1, Math.min(Number(limit) || 30, 100))
  const { data } = await client.get(`/repos/${owner}/${repo}/deployments/${deploymentId}/statuses`, {
    query: { per_page: perPage },
  })
  const statuses = Array.isArray(data) ? data : []
  return {
    deploymentId,
    statuses: statuses.map((s) => ({
      id: s.id,
      state: s.state,
      description: s.description || '',
      environmentUrl: s.environment_url || '',
      logUrl: s.log_url || '',
      creator: s.creator && s.creator.login,
      createdAt: s.created_at,
    })),
  }
}

function safeHttpUrl(value) {
  if (!value) return ''
  try {
    const parsed = new URL(String(value))
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
  } catch (err) { void err; /* an invalid URL is treated as unsafe */ }
  return ''
}

export async function getPagesStatus(client, { owner, repo } = {}) {
  ensureRepo({ owner, repo })
  let pages
  try {
    const response = await client.get(`/repos/${owner}/${repo}/pages`)
    pages = response.data
  } catch (err) {
    if (err && (err.status === 404 || err.status === 403)) {
      return { enabled: false, ...(err.status === 403 ? { error: 'GitHub Pages status is not readable (403)' } : {}) }
    }
    throw err
  }
  let latestBuild = null
  try {
    const response = await client.get(`/repos/${owner}/${repo}/pages/builds/latest`)
    const build = response.data
    if (build && typeof build === 'object') {
      latestBuild = {
        status: build.status || '',
        error: build.error && typeof build.error === 'object' ? String(build.error.message || '') : String(build.error || ''),
        updatedAt: build.updated_at || build.created_at || null,
        durationMs: typeof build.duration === 'number' && Number.isFinite(build.duration) ? build.duration : null,
      }
    }
  } catch (err) {
    if (!(err && (err.status === 404 || err.status === 403))) throw err
  }
  return {
    enabled: true,
    url: (pages && (pages.html_url || pages.url)) || '',
    cname: (pages && pages.cname) || '',
    httpsEnforced: Boolean(pages && pages.https_enforced),
    buildType: (pages && pages.build_type) || '',
    sourceBranch: (pages && pages.source && pages.source.branch) || '',
    sourcePath: (pages && pages.source && pages.source.path) || '',
    latestBuild,
  }
}

export async function getPrPreviewUrls(client, { owner, repo, sha, limit = 10 } = {}) {
  ensureRepo({ owner, repo })
  const targetSha = String(sha || '').trim()
  if (!targetSha) throw new Error('sha is required')
  const capped = Math.max(1, Math.min(Number(limit) || 10, 30))
  let deployments = []
  try {
    const { data } = await client.get(`/repos/${owner}/${repo}/deployments`, { query: { sha: targetSha, per_page: capped } })
    deployments = Array.isArray(data) ? data.slice(0, capped) : []
  } catch (err) {
    if (err && (err.status === 404 || err.status === 403)) return { sha: targetSha, previews: [], count: 0 }
    throw err
  }
  const previews = []
  for (const deployment of deployments) {
    let statuses = []
    try {
      const response = await client.get(`/repos/${owner}/${repo}/deployments/${deployment.id}/statuses`, { query: { per_page: 10 } })
      statuses = Array.isArray(response.data) ? response.data : []
    } catch (err) {
      if (err && (err.status === 404 || err.status === 403)) continue
      throw err
    }
    const latest = statuses
      .filter((status) => status && typeof status === 'object')
      .sort((a, b) => (Date.parse(b.updated_at || b.created_at || '') || 0) - (Date.parse(a.updated_at || a.created_at || '') || 0))[0]
    if (!latest) continue
    const environmentUrl = safeHttpUrl(latest.environment_url || '')
    const logUrl = safeHttpUrl(latest.log_url || '')
    if (!environmentUrl) continue
    previews.push({
      deploymentId: deployment.id,
      environment: deployment.environment || '',
      state: latest.state || '',
      environmentUrl,
      logUrl,
      ref: deployment.ref || '',
      sha: deployment.sha || targetSha,
      updatedAt: latest.updated_at || latest.created_at || null,
    })
  }
  return { sha: targetSha, previews, count: previews.length }
}

/** Create a status for an existing deployment. */
export async function createDeploymentStatus(client, {
  owner, repo, deploymentId, state, logUrl, description, environmentUrl, autoInactive = true,
} = {}) {
  ensureRepo({ owner, repo })
  if (!deploymentId) throw new Error('deploymentId is required')
  const validStates = ['error', 'failure', 'in_progress', 'queued', 'pending', 'success']
  if (!state || !validStates.includes(state)) {
    throw new Error(`state must be one of: ${validStates.join(', ')}`)
  }

  const payload = {
    state,
    auto_inactive: Boolean(autoInactive),
  }
  if (logUrl) payload.log_url = String(logUrl)
  if (description) payload.description = String(description)
  if (environmentUrl) payload.environment_url = String(environmentUrl)

  const { data } = await client.post(`/repos/${owner}/${repo}/deployments/${deploymentId}/statuses`, payload)
  return {
    id: data && data.id,
    deploymentId,
    state: data && data.state,
    description: (data && data.description) || '',
    environmentUrl: (data && data.environment_url) || '',
    logUrl: (data && data.log_url) || '',
    createdAt: data && data.created_at,
  }
}
