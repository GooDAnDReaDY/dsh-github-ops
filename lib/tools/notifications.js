// GitHub Notifications: priority-filtered inbox, mark read and mute thread.

const HIGH_REASONS = new Set(['review_requested', 'mention', 'author', 'assign', 'security_alert'])
const NORMAL_REASONS = new Set(['comment', 'state_change', 'team_mention'])
const LOW_REASONS = new Set(['subscribed', 'ci_activity', 'manual'])
const THREAD_ID_RE = /^[A-Za-z0-9_-]{1,100}$/

function validateThreadId(threadId) {
  const id = String(threadId || '').trim()
  if (!id || !THREAD_ID_RE.test(id)) throw new Error('threadId is required and must be a valid notification thread id')
  return id
}

export function classifyNotificationPriority(reason) {
  const value = String(reason || '').toLowerCase()
  if (HIGH_REASONS.has(value)) return 'high'
  if (NORMAL_REASONS.has(value)) return 'normal'
  if (LOW_REASONS.has(value)) return 'low'
  return 'low'
}

export function extractNotificationNumber(subject) {
  const url = subject && subject.url ? String(subject.url) : ''
  if (!url) return null
  const known = url.match(/\/(?:issues|pulls|discussions)\/(\d+)(?:$|[?#/])/)
  if (known) return Number(known[1])
  const tail = url.match(/\/(\d+)(?:$|[?#])/)
  return tail ? Number(tail[1]) : null
}

export function normalizeNotification(item) {
  const subject = (item && item.subject) || {}
  const repoFullName = (item && item.repository && item.repository.full_name) || ''
  const reason = item && item.reason ? String(item.reason) : ''
  return {
    id: item && item.id,
    threadId: item && item.id,
    repo: repoFullName,
    repository: repoFullName,
    type: subject.type || '',
    number: extractNotificationNumber(subject),
    title: subject.title || '',
    reason,
    priority: classifyNotificationPriority(reason),
    unread: Boolean(item && item.unread),
    updatedAt: (item && item.updated_at) || null,
    url: subject.url || '',
  }
}

export async function listNotifications(client, {
  all = false, participating = false, reasons, repo, limit = 50,
} = {}) {
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100))
  let apiPath = '/notifications'
  if (repo && typeof repo === 'string' && repo.trim()) {
    const [owner, name] = repo.trim().split('/')
    if (!owner || !name) throw new Error('repo must be "owner/repo"')
    apiPath = `/repos/${owner}/${name}/notifications`
  }
  const query = { per_page: capped }
  if (all) query.all = 'true'
  if (participating) query.participating = 'true'
  const { data } = await client.get(apiPath, { query })
  const reasonList = Array.isArray(reasons)
    ? reasons.map((r) => String(r || '').trim().toLowerCase()).filter(Boolean)
    : (typeof reasons === 'string' && reasons.trim()
      ? reasons.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean)
      : [])
  const reasonSet = reasonList.length ? new Set(reasonList) : null
  const notifications = (Array.isArray(data) ? data : [])
    .map(normalizeNotification)
    .filter((item) => !reasonSet || reasonSet.has(item.reason.toLowerCase()))
    .slice(0, capped)
  const byPriority = { high: 0, normal: 0, low: 0 }
  const byReason = {}
  for (const item of notifications) {
    byPriority[item.priority] += 1
    byReason[item.reason] = (byReason[item.reason] || 0) + 1
  }
  return { count: notifications.length, byPriority, byReason, notifications }
}

export async function markNotificationRead(client, { threadId, confirm = false }) {
  const id = validateThreadId(threadId)
  if (confirm !== true) throw new Error('refusing to mark a notification read without confirm: true')
  await client.patch(`/notifications/threads/${encodeURIComponent(id)}`, {})
  return { ok: true, threadId: id, read: true }
}

export async function muteNotificationThread(client, { threadId, confirm = false }) {
  const id = validateThreadId(threadId)
  if (confirm !== true) throw new Error('refusing to mute a notification thread without confirm: true')
  await client.put(`/notifications/threads/${encodeURIComponent(id)}/subscription`, { ignored: true })
  return { ok: true, threadId: id, muted: true }
}
