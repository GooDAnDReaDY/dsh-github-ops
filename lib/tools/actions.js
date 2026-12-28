// GitHub Actions: workflow runs, their jobs and steps, rerun/cancel, and the logs
// archive URL (a redirect to a zip — the tool returns the URL instead of downloading
// a binary into the conversation).

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

export function normalizeRun(data) {
  if (!data || typeof data !== 'object') return data
  return {
    id: data.id,
    name: data.name,
    displayTitle: data.display_title,
    workflow: data.workflow_id,
    event: data.event,
    status: data.status,
    conclusion: data.conclusion,
    branch: data.head_branch,
    sha: data.head_sha,
    attempt: data.run_attempt,
    createdAt: data.created_at,
    startedAt: data.run_started_at,
    updatedAt: data.updated_at,
    url: data.html_url,
    actor: data.actor && data.actor.login,
  }
}

export async function listRuns(client, { owner, repo, branch, workflow, status, limit = 20 }) {
  ensureRepo({ owner, repo })
  const capped = Math.max(1, Math.min(Number(limit) || 20, 100))
  const route = workflow
    ? `/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow)}/runs`
    : `/repos/${owner}/${repo}/actions/runs`
  const query = { per_page: capped }
  if (branch) query.branch = branch
  if (status) query.status = status
  const { data } = await client.get(route, { query })
  const runs = ((data && data.workflow_runs) || []).map(normalizeRun).slice(0, capped)
  return { runs, count: runs.length, total: (data && data.total_count) || runs.length }
}

export async function getRun(client, { owner, repo, runId }) {
  ensureRepo({ owner, repo })
  if (!runId) throw new Error('runId is required')
  const { data } = await client.get(`/repos/${owner}/${repo}/actions/runs/${runId}`)
  return normalizeRun(data)
}

/** Jobs with their steps: what actually failed, without parsing a log archive. */
export async function listRunJobs(client, { owner, repo, runId }) {
  ensureRepo({ owner, repo })
  if (!runId) throw new Error('runId is required')
  const { data } = await client.get(`/repos/${owner}/${repo}/actions/runs/${runId}/jobs`, {
    query: { per_page: 100 },
  })
  const jobs = ((data && data.jobs) || []).map((job) => ({
    id: job.id,
    name: job.name,
    status: job.status,
    conclusion: job.conclusion,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    url: job.html_url,
    failedSteps: (job.steps || [])
      .filter((s) => s.conclusion && !['success', 'skipped', 'neutral'].includes(s.conclusion))
      .map((s) => ({ number: s.number, name: s.name, conclusion: s.conclusion })),
  }))
  return { jobs, count: jobs.length }
}

export async function rerunRun(client, { owner, repo, runId, failedOnly = false }) {
  ensureRepo({ owner, repo })
  if (!runId) throw new Error('runId is required')
  const path = failedOnly
    ? `/repos/${owner}/${repo}/actions/runs/${runId}/rerun-failed-jobs`
    : `/repos/${owner}/${repo}/actions/runs/${runId}/rerun`
  await client.post(path, {})
  return { rerun: true, runId, failedOnly: Boolean(failedOnly) }
}

export async function cancelRun(client, { owner, repo, runId }) {
  ensureRepo({ owner, repo })
  if (!runId) throw new Error('runId is required')
  await client.post(`/repos/${owner}/${repo}/actions/runs/${runId}/cancel`, {})
  return { cancelled: true, runId }
}

/**
 * Where the run logs live. GitHub answers the logs endpoint with a redirect to a zip,
 * so the tool returns the URL (short-lived, needs the token to download) instead of
 * pulling a binary into the conversation.
 */
export async function getRunLogsUrl(client, { owner, repo, runId }) {
  ensureRepo({ owner, repo })
  if (!runId) throw new Error('runId is required')
  const { location, status } = await client.getRedirect(`/repos/${owner}/${repo}/actions/runs/${runId}/logs`)
  return {
    runId,
    downloadUrl: location || '',
    note: location
      ? 'The archive is a zip and needs the same token to download; open it outside the conversation.'
      : `GitHub answered HTTP ${status} without a download location — the logs may have expired.`,
  }
}

export async function dispatchWorkflow(client, { owner, repo, workflow, ref, inputs }) {
  ensureRepo({ owner, repo })
  if (!workflow) throw new Error('workflow is required (file name like "release.yml" or numeric id)')
  if (!ref) throw new Error('ref is required (branch or tag name like "main")')
  const payload = { ref: String(ref) }
  if (inputs && typeof inputs === 'object') {
    const formatted = {}
    for (const [k, v] of Object.entries(inputs)) {
      if (v !== undefined && v !== null) {
        formatted[k] = typeof v === 'string' ? v : String(v)
      }
    }
    payload.inputs = formatted
  }
  const route = `/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`
  await client.post(route, payload)
  return {
    dispatched: true,
    workflow: String(workflow),
    ref: String(ref),
    inputs: payload.inputs || {},
  }
}

export function cleanLogContent(rawText, maxLines = 100) {
  if (!rawText || typeof rawText !== 'string') return []
  const stripped = rawText.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '').replace(/\r/g, '')
  const lines = stripped.split('\n')
  const masked = lines.map((line) => {
    return line
      .replace(/(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g, '[REDACTED_TOKEN]')
      .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]')
  })
  const cap = Math.max(1, Math.min(Number(maxLines) || 100, 250))
  return masked.slice(-cap)
}

export async function getJobLogSummary(client, { owner, repo, runId, jobId, maxLines = 100 }) {
  ensureRepo({ owner, repo })
  let targetJobId = jobId
  let targetJobName = ''
  let failedStep = null

  if (!targetJobId) {
    if (!runId) throw new Error('either runId or jobId is required')
    const { jobs } = await listRunJobs(client, { owner, repo, runId })
    const failedJob = jobs.find((j) => j.conclusion === 'failure') || jobs[0]
    if (!failedJob) {
      return { note: `No jobs found for run ${runId}`, lines: [] }
    }
    targetJobId = failedJob.id
    targetJobName = failedJob.name
    failedStep = (failedJob.failedSteps && failedJob.failedSteps[0]) || null
  }

  let logText = ''
  try {
    const res = await client.getRaw(`/repos/${owner}/${repo}/actions/jobs/${targetJobId}/logs`)
    logText = typeof res === 'string' ? res : (res && res.data ? res.data : String(res || ''))
  } catch (err) {
    return {
      jobId: targetJobId,
      jobName: targetJobName,
      error: `Could not retrieve logs: ${err && err.message}`,
      lines: [],
    }
  }

  const lines = cleanLogContent(logText, maxLines)
  const errorHighlights = lines.filter((l) => /\b(error|failed|failure|fatal)\b|##\[error\]|npm err!/i.test(l)).slice(-10)
  return {
    jobId: targetJobId,
    jobName: targetJobName,
    failedStep,
    lineCount: lines.length,
    lines,
    errorHighlights,
  }
}

export function parseFoldedLog(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { steps: [], failedStep: null }
  }
  const stripped = rawText.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '').replace(/\r/g, '')
  const masked = stripped
    .replace(/(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]')

  const lines = masked.split('\n')
  const steps = []
  let currentStep = {
    name: 'Setup',
    lines: [],
    hasError: false,
    errorHighlights: [],
  }

  const pushCurrent = () => {
    if (currentStep.lines.length > 0 || currentStep.name !== 'Setup') {
      currentStep.errorHighlights = currentStep.lines
        .filter((l) => /\b(error|failed|failure|fatal)\b|##\[error\]|npm err!/i.test(l))
        .slice(-10)
      steps.push(currentStep)
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\s?/, '')
    const groupMatch = line.match(/^##\[group\](.*)$/)
    if (groupMatch) {
      pushCurrent()
      currentStep = {
        name: groupMatch[1].trim() || 'Step',
        lines: [],
        hasError: false,
        errorHighlights: [],
      }
      continue
    }

    if (line.startsWith('##[endgroup]')) {
      pushCurrent()
      currentStep = {
        name: 'Step',
        lines: [],
        hasError: false,
        errorHighlights: [],
      }
      continue
    }

    if (/\b(error|failed|failure|fatal)\b|##\[error\]|npm err!/i.test(line)) {
      currentStep.hasError = true
    }
    currentStep.lines.push(line)
  }

  pushCurrent()

  const validSteps = steps.filter((s) => s.lines.length > 0)
  const failed = validSteps.slice().reverse().find((s) => s.hasError) || null

  return {
    steps: validSteps.map((s) => ({
      name: s.name,
      lineCount: s.lines.length,
      hasError: s.hasError,
      errorHighlights: s.errorHighlights,
      lines: s.lines,
    })),
    failedStep: failed ? {
      name: failed.name,
      lineCount: failed.lines.length,
      hasError: true,
      lines: failed.lines,
      errorHighlights: failed.errorHighlights,
    } : null,
  }
}

export async function diagnoseRun(client, { owner, repo, runId, jobId, maxLines = 150 } = {}) {
  ensureRepo({ owner, repo })
  let targetJobId = jobId
  let targetJobName = ''

  if (!targetJobId) {
    if (!runId) throw new Error('either runId or jobId is required')
    const { jobs } = await listRunJobs(client, { owner, repo, runId })
    const failedJob = jobs.find((j) => j.conclusion === 'failure') || jobs[0]
    if (!failedJob) {
      return { note: `No jobs found for run ${runId}`, steps: [], failedStep: null, summary: 'No jobs found.' }
    }
    targetJobId = failedJob.id
    targetJobName = failedJob.name
  }

  let logText = ''
  try {
    const res = await client.getRaw(`/repos/${owner}/${repo}/actions/jobs/${targetJobId}/logs`)
    logText = typeof res === 'string' ? res : (res && res.data ? res.data : String(res || ''))
  } catch (err) {
    return {
      runId,
      jobId: targetJobId,
      jobName: targetJobName,
      error: `Could not retrieve logs: ${err && err.message}`,
      steps: [],
      failedStep: null,
      summary: `Failed to fetch logs: ${err && err.message}`,
    }
  }

  const parsed = parseFoldedLog(logText)
  const cap = Math.max(1, Math.min(Number(maxLines) || 150, 500))

  let failedStep = parsed.failedStep
  if (failedStep && failedStep.lines.length > cap) {
    failedStep = {
      ...failedStep,
      lines: failedStep.lines.slice(-cap),
      lineCount: failedStep.lines.length,
    }
  }

  const summary = failedStep
    ? `Failed in job "${targetJobName || targetJobId}" at step "${failedStep.name}". Error lines:\n` +
      failedStep.errorHighlights.map((e) => `• ${e}`).join('\n')
    : `No failing step detected in job "${targetJobName || targetJobId}".`

  return {
    runId,
    jobId: targetJobId,
    jobName: targetJobName,
    steps: parsed.steps.map((s) => ({
      name: s.name,
      lineCount: s.lineCount,
      hasError: s.hasError,
      errorHighlights: s.errorHighlights,
    })),
    failedStep,
    summary,
  }
}
function clampRuns(value) {
  const n = Number(value)
  return Math.max(1, Math.min(Number.isFinite(n) ? Math.floor(n) : 30, 100))
}

function percentile(sorted, p) {
  if (!sorted.length) return 0
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1))
  return sorted[idx]
}

function average(values) {
  if (!values.length) return 0
  return Math.round(values.reduce((s, v) => s + v, 0) / values.length)
}

export async function analyzeWorkflowHealth(client, { owner, repo, workflow, branch, windowRuns = 30 } = {}) {
  ensureRepo({ owner, repo })
  const limit = clampRuns(windowRuns)
  const { runs } = await listRuns(client, { owner, repo, workflow, branch, status: 'completed', limit })
  const done = runs.filter((r) => r.status === 'completed' && r.conclusion)
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || (a.id || 0) - (b.id || 0))
    .slice(-limit)
  const successCount = done.filter((r) => r.conclusion === 'success').length
  const failureCount = done.filter((r) => r.conclusion === 'failure').length
  const cancelledCount = done.filter((r) => r.conclusion === 'cancelled').length
  const successRate = done.length ? Math.round((successCount / done.length) * 100) : 0
  const shaMap = new Map()
  for (const r of done) {
    if (!r.sha) continue
    const set = shaMap.get(r.sha) || new Set()
    set.add(r.conclusion); shaMap.set(r.sha, set)
  }
  const flakyCommits = [...shaMap.entries()].filter(([, s]) => s.has('failure') && s.has('success')).map(([sha, s]) => ({ sha, conclusions: [...s] }))
  const flakyBranch = new Map()
  for (const r of done) {
    const b = r.branch || ''
    if (!b) continue
    if (!flakyBranch.has(b)) flakyBranch.set(b, [])
    flakyBranch.get(b).push(r.conclusion)
  }
  const flakyBranches = []
  for (const [b, list] of flakyBranch) {
    let switches = 0, prev = ''
    for (const c of list) {
      if ((c === 'failure' || c === 'success') && prev && c !== prev) switches += 1
      if (c === 'failure' || c === 'success') prev = c
    }
    if (switches >= 2) flakyBranches.push({ branch: b, switches, successes: list.filter((c) => c === 'success').length, failures: list.filter((c) => c === 'failure').length })
  }
  const shaSet = new Set(flakyCommits.map((f) => f.sha))
  const branchSet = new Set(flakyBranches.map((f) => f.branch))
  const flakyRunIds = new Set(done.filter((r) => shaSet.has(r.sha) || branchSet.has(r.branch || '')).map((r) => r.id))
  const flakyScore = done.length ? Math.round((flakyRunIds.size / done.length) * 100) : 0
  const durations = []
  for (const r of done) {
    const s = Date.parse(r.startedAt || r.createdAt)
    const e = Date.parse(r.updatedAt)
    if (Number.isFinite(s) && Number.isFinite(e) && e >= s) durations.push(e - s)
  }
  const sorted = [...durations].sort((a, b) => a - b)
  const half = Math.floor(durations.length / 2)
  const firstHalf = durations.slice(0, half)
  const secondHalf = durations.slice(half)
  const firstAvg = average(firstHalf)
  const secondAvg = average(secondHalf)
  const deltaMs = secondAvg - firstAvg
  let trend = 'unknown'
  if (durations.length >= 2) {
    const ratio = firstAvg > 0 ? deltaMs / firstAvg : 0
    trend = ratio > 0.1 ? 'degrading' : ratio < -0.1 ? 'improving' : 'stable'
  }
  const wfCounts = new Map()
  for (const r of done) {
    if (r.conclusion !== 'failure') continue
    const name = r.name || String(r.workflow || 'workflow')
    wfCounts.set(name, (wfCounts.get(name) || 0) + 1)
  }
  const topFailingWorkflows = [...wfCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }))
  const jobCounts = new Map()
  const failedRuns = done.filter((r) => r.conclusion === 'failure').slice(-5)
  for (const r of failedRuns) {
    try {
      const { jobs } = await listRunJobs(client, { owner, repo, runId: r.id })
      for (const j of jobs) {
        if (j.conclusion === 'failure' || (j.failedSteps && j.failedSteps.length)) {
          jobCounts.set(j.name, (jobCounts.get(j.name) || 0) + 1)
        }
      }
    } catch (err) { void err; /* job details are optional for analytics */ }
  }
  const topFailingJobs = [...jobCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }))
  return {
    owner, repo, workflow: workflow || '', branch: branch || '',
    runsAnalyzed: done.length, successRate, successCount, failureCount, cancelledCount,
    flakyScore, flakyRuns: flakyRunIds.size, flakyCommits, flakyBranches,
    durationStats: { avgMs: average(durations), p50Ms: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95), minMs: sorted[0] || 0, maxMs: sorted[sorted.length - 1] || 0, trend, firstHalfAvgMs: firstAvg, secondHalfAvgMs: secondAvg, deltaMs },
    topFailingWorkflows, topFailingJobs,
  }
}

export async function listActionCaches(client, { owner, repo, key, ref, sort = 'last_accessed_at', limit = 50 } = {}) {
  ensureRepo({ owner, repo })
  const perPage = Math.max(1, Math.min(Number(limit) || 50, 100))
  const sortValue = String(sort || 'last_accessed_at').trim()
  if (!/^(last_accessed_at|created_at|size_in_bytes)$/.test(sortValue)) throw new Error(`invalid cache sort: ${sortValue}`)
  const query = { per_page: perPage, sort: sortValue }
  if (key) query.key = String(key)
  if (ref) query.ref = String(ref)
  const response = await client.get(`/repos/${owner}/${repo}/actions/caches`, { query })
  const data = response.data || {}
  const caches = (Array.isArray(data.actions_caches) ? data.actions_caches : []).slice(0, perPage).map((c) => ({
    id: c.id,
    key: c.key || '',
    ref: c.ref || '',
    version: c.version || '',
    createdAt: c.created_at || '',
    lastAccessedAt: c.last_accessed_at || '',
    sizeBytes: Number(c.size_in_bytes) || 0,
  }))
  let usage = { activeCachesSizeBytes: null, activeCachesCount: Number(data.total_count) || caches.length, usageSizeMB: null }
  try {
    const usageRes = await client.get(`/repos/${owner}/${repo}/actions/cache/usage`)
    const u = usageRes.data || {}
    const bytes = Number(u.active_caches_size_in_bytes)
    if (Number.isFinite(bytes)) usage = { activeCachesSizeBytes: bytes, activeCachesCount: Number(u.active_caches_count) || 0, usageSizeMB: Math.round((bytes / 1048576) * 10) / 10 }
  } catch (err) { void err; /* cache usage endpoint may be unavailable */ }
  return { caches, count: caches.length, totalCount: Number(data.total_count) || caches.length, usage, limitBytes: 10 * 1024 * 1024 * 1024 }
}

export async function deleteActionCache(client, { owner, repo, cacheId, key, ref, confirm = false } = {}) {
  ensureRepo({ owner, repo })
  if (confirm !== true) throw new Error('deleting an Actions cache requires confirm: true')
  if (cacheId !== undefined && cacheId !== null && cacheId !== '') {
    const id = Number(cacheId)
    if (!Number.isInteger(id) || id <= 0) throw new Error(`invalid cacheId: ${cacheId}`)
    await client.del(`/repos/${owner}/${repo}/actions/caches/${id}`)
    return { deleted: true, cacheId: id }
  }
  const k = String(key == null ? '' : key).trim()
  if (!k) throw new Error('cacheId or key is required')
  if (/[\x00-\x1f]/.test(k)) throw new Error('cache key contains control characters')
  const query = { key: k }
  if (ref) query.ref = String(ref)
  await client.del(`/repos/${owner}/${repo}/actions/caches`, { query })
  return { deleted: true, key: k, ref: ref || '' }
}
