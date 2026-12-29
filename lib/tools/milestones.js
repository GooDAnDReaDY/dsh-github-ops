function ensureRepo({ owner, repo }) {
  if (!owner || !repo) throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
}

function validateMilestoneNumber(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number <= 0) throw new Error(`invalid milestone number: "${String(value).slice(0, 20)}"`)
  return number
}

function normalizeDueOn(value) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const text = String(value).trim()
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(text)) {
    throw new Error(`dueOn must be an ISO 8601 date: "${text.slice(0, 40)}"`)
  }
  const [year, month, day] = text.slice(0, 10).split('-').map(Number)
  const calendar = new Date(Date.UTC(year, month - 1, day))
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) {
    throw new Error(`dueOn must be a valid ISO 8601 date: "${text.slice(0, 40)}"`)
  }
  const parsed = Date.parse(text.includes('T') || text.includes(' ') ? text : `${text}T00:00:00Z`)
  if (!Number.isFinite(parsed)) throw new Error(`dueOn must be a valid ISO 8601 date: "${text.slice(0, 40)}"`)
  return new Date(parsed).toISOString()
}

export function normalizeMilestone(data) {
  if (!data || typeof data !== 'object') return data
  const openIssues = Number(data.open_issues || 0)
  const closedIssues = Number(data.closed_issues || 0)
  const total = openIssues + closedIssues
  const progressPct = total > 0 ? Math.round((closedIssues / total) * 100) : 0
  const dueOn = data.due_on || null
  const overdue = Boolean(dueOn && data.state === 'open' && Number.isFinite(Date.parse(dueOn)) && Date.parse(dueOn) < Date.now())
  return {
    number: data.number,
    title: data.title || '',
    description: data.description || '',
    state: data.state || 'open',
    openIssues,
    closedIssues,
    progressPct,
    dueOn,
    overdue,
    url: data.html_url || '',
  }
}

export async function listMilestones(client, { owner, repo, state = 'open', sort = 'due_on', limit = 30 } = {}) {
  ensureRepo({ owner, repo })
  const stateValue = ['open', 'closed', 'all'].includes(String(state)) ? String(state) : 'open'
  const sortValue = ['due_on', 'completeness'].includes(String(sort)) ? String(sort) : 'due_on'
  const capped = Math.max(1, Math.min(Number(limit) || 30, 100))
  const { data } = await client.get(`/repos/${owner}/${repo}/milestones`, {
    query: { state: stateValue, sort: sortValue, direction: 'asc', per_page: capped },
  })
  const milestones = (Array.isArray(data) ? data : []).slice(0, capped).map(normalizeMilestone)
  return { milestones, count: milestones.length, state: stateValue, sort: sortValue }
}

export async function createMilestone(client, { owner, repo, title, description = '', dueOn, confirm = false } = {}) {
  ensureRepo({ owner, repo })
  if (confirm !== true) throw new Error('refusing to create a milestone without confirm: true')
  const cleanTitle = String(title || '').trim()
  if (!cleanTitle) throw new Error('title is required')
  if (cleanTitle.length > 200) throw new Error('title is longer than 200 characters')
  const payload = { title: cleanTitle, description: String(description || '') }
  const due = normalizeDueOn(dueOn)
  if (due) payload.due_on = due
  const { data } = await client.post(`/repos/${owner}/${repo}/milestones`, payload)
  return normalizeMilestone(data)
}

export async function updateMilestone(client, { owner, repo, number, title, description, state, dueOn, confirm = false } = {}) {
  ensureRepo({ owner, repo })
  if (confirm !== true) throw new Error('refusing to update a milestone without confirm: true')
  const num = validateMilestoneNumber(number)
  const payload = {}
  if (title !== undefined) {
    const cleanTitle = String(title || '').trim()
    if (!cleanTitle) throw new Error('title cannot be empty')
    if (cleanTitle.length > 200) throw new Error('title is longer than 200 characters')
    payload.title = cleanTitle
  }
  if (description !== undefined) payload.description = String(description || '')
  if (state !== undefined) {
    const next = String(state)
    if (!['open', 'closed'].includes(next)) throw new Error('state must be "open" or "closed"')
    payload.state = next
  }
  const due = normalizeDueOn(dueOn)
  if (due !== undefined) payload.due_on = due
  if (Object.keys(payload).length === 0) throw new Error('nothing to update')
  const { data } = await client.patch(`/repos/${owner}/${repo}/milestones/${num}`, payload)
  return normalizeMilestone(data)
}

function categoryFor(labels) {
  const names = (Array.isArray(labels) ? labels : []).map((label) => String(typeof label === 'string' ? label : (label && label.name) || '').toLowerCase())
  if (names.some((n) => n.includes('security'))) return 'security'
  if (names.some((n) => n === 'feat' || n === 'feature' || n.includes('enhancement'))) return 'features'
  if (names.some((n) => n === 'bug' || n === 'fix' || n === 'bugfix' || n === 'regression')) return 'fixes'
  if (names.some((n) => n === 'docs' || n === 'documentation')) return 'docs'
  return 'other'
}

export async function milestoneReleaseNotes(client, { owner, repo, number } = {}) {
  ensureRepo({ owner, repo })
  const num = validateMilestoneNumber(number)
  const { data: milestoneData } = await client.get(`/repos/${owner}/${repo}/milestones/${num}`)
  const milestone = normalizeMilestone(milestoneData)
  const { data } = await client.get(`/repos/${owner}/${repo}/issues`, {
    query: { milestone: String(num), state: 'closed', per_page: 100 },
  })
  const items = (Array.isArray(data) ? data : []).slice(0, 100)
  const groups = { features: [], fixes: [], security: [], docs: [], other: [] }
  for (const item of items) {
    const kind = item && item.pull_request ? 'pr' : 'issue'
    const entry = {
      number: item.number,
      title: item.title || '',
      kind,
      labels: (Array.isArray(item.labels) ? item.labels : []).map((l) => (typeof l === 'string' ? l : l && l.name)).filter(Boolean),
      url: item.html_url || '',
    }
    groups[categoryFor(entry.labels)].push(entry)
  }
  const sections = [
    ['features', 'Features'],
    ['fixes', 'Fixes'],
    ['security', 'Security'],
    ['docs', 'Documentation'],
    ['other', 'Other'],
  ]
  const lines = [`## ${milestone.title || `Milestone #${num}`}`]
  if (milestone.description) lines.push('', milestone.description)
  for (const [key, heading] of sections) {
    if (!groups[key].length) continue
    lines.push('', `### ${heading}`)
    for (const entry of groups[key].sort((a, b) => a.number - b.number)) {
      lines.push(`- ${entry.title} (#${entry.number})${entry.kind === 'pr' ? ' [PR]' : ''}`)
    }
  }
  return {
    milestone,
    number: num,
    itemCount: items.length,
    groups,
    counts: Object.fromEntries(Object.entries(groups).map(([key, list]) => [key, list.length])),
    markdown: `${lines.join('\n')}\n`,
  }
}
