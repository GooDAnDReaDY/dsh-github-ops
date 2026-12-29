// CODEOWNERS parsing, matching and reviewer suggestions. Patterns are compiled to safe
// glob regular expressions (no arbitrary RegExp from the file), and history lookups are
// capped to keep the API cost predictable.
import { encodeRepoPath } from '../github.js'

const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS']
const MAX_PATTERN_LENGTH = 200
const MAX_PATTERN_WILDCARDS = 24
const MAX_RULES = 500
const MAX_HISTORY_FILES = 10

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function escapeLiteral(ch) {
  return ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
}

function isValidPattern(pattern) {
  if (typeof pattern !== 'string') return false
  const text = pattern.trim()
  if (!text || text.length > MAX_PATTERN_LENGTH) return false
  if (/[\u0000-\u001f\u007f]/.test(text)) return false
  let wildcards = 0
  for (const ch of text) {
    if (ch === '*' || ch === '?') wildcards += 1
    if (wildcards > MAX_PATTERN_WILDCARDS) return false
  }
  return true
}

/** Translate a CODEOWNERS glob to a safe RegExp. Last-match-wins is handled by the caller. */
export function codeownersGlobToRegExp(pattern) {
  let text = String(pattern || '').trim()
  const anchored = text.startsWith('/') || text.includes('/')
  if (text.startsWith('/')) text = text.slice(1)
  if (text.endsWith('/')) text += '**'
  const prefix = anchored ? '^' : '^(?:.*/)?'
  let source = prefix
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index]
    if (ch === '*') {
      if (text[index + 1] === '*') {
        if (text[index + 2] === '/') {
          source += '(?:.*/)?'
          index += 2
          continue
        }
        source += '.*'
        index += 1
        continue
      }
      source += '[^/]*'
      continue
    }
    if (ch === '?') {
      source += '[^/]'
      continue
    }
    source += escapeLiteral(ch)
  }
  return new RegExp(`${source}$`)
}

function parseOwnerTokens(tokens) {
  const owners = []
  for (const token of tokens) {
    const owner = String(token || '').trim()
    if (!owner) continue
    if (owner.startsWith('@')) {
      owners.push(owner)
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner)) {
      owners.push(owner)
    }
  }
  return owners
}

/** Parse GitHub CODEOWNERS content into ordered rules. Comments and blank lines are ignored. */
export function parseCodeowners(content) {
  if (typeof content !== 'string') return []
  const rules = []
  for (const rawLine of content.split(/\r?\n/)) {
    if (rules.length >= MAX_RULES) break
    const hash = rawLine.indexOf('#')
    const line = (hash >= 0 ? rawLine.slice(0, hash) : rawLine).trim()
    if (!line) continue
    if (line.startsWith('[') && line.endsWith(']')) continue
    const parts = line.split(/\s+/)
    const pattern = parts[0]
    if (!pattern || !isValidPattern(pattern)) continue
    const owners = parseOwnerTokens(parts.slice(1))
    rules.push({ pattern, owners, regex: codeownersGlobToRegExp(pattern) })
  }
  return rules
}

/** Match changed files against CODEOWNERS rules; the last matching rule wins. */
export function matchCodeowners(rules, filePaths = []) {
  const list = Array.isArray(rules) ? rules : []
  const byFile = {}
  const byOwner = {}
  const unownedFiles = []
  for (const file of Array.isArray(filePaths) ? filePaths : []) {
    const path = String(file || '').replace(/^\/+/, '')
    let owners = []
    for (const rule of list) {
      const regex = rule.regex || codeownersGlobToRegExp(rule.pattern)
      if (regex.test(path)) owners = Array.isArray(rule.owners) ? rule.owners : []
    }
    if (!owners.length) {
      unownedFiles.push(path)
      continue
    }
    byFile[path] = owners
    for (const owner of owners) {
      if (!byOwner[owner]) byOwner[owner] = []
      byOwner[owner].push(path)
    }
  }
  return { byFile, byOwner, unownedFiles }
}

/** Read the first CODEOWNERS file present in the repository. */
export async function loadCodeowners(client, { owner, repo }) {
  ensureRepo({ owner, repo })
  for (const path of CODEOWNERS_PATHS) {
    try {
      const { data } = await client.get(`/repos/${owner}/${repo}/contents/${encodeRepoPath(path)}`)
      const encoded = String((data && data.content) || '').replace(/\n/g, '')
      const content = encoded ? Buffer.from(encoded, 'base64').toString('utf8') : ''
      return { sourcePath: path, rules: parseCodeowners(content) }
    } catch (err) {
      const status = err && err.status
      if (status === 404 || status === 403) continue
      throw err
    }
  }
  return { sourcePath: null, rules: [] }
}

function isBotLogin(login) {
  return !login || /\[bot\]$/i.test(login)
}

/**
 * Suggest reviewers from CODEOWNERS plus recent commit history of the changed files.
 * The PR author and bots are excluded; at most 10 files are queried.
 */
export async function suggestReviewers(client, {
  owner, repo, number, files, includeHistory = true,
} = {}) {
  ensureRepo({ owner, repo })
  let changedFiles = Array.isArray(files) ? files.map((f) => String(f || '').trim()).filter(Boolean) : null
  let author = ''
  if (number) {
    try {
      const { data: pull } = await client.get(`/repos/${owner}/${repo}/pulls/${number}`)
      author = (pull && pull.user && pull.user.login) || ''
    } catch (err) { void err; author = '' }
  }
  if (!changedFiles) {
    if (!number) throw new Error('number or files is required to suggest reviewers')
    const { data } = await client.get(`/repos/${owner}/${repo}/pulls/${number}/files`, { query: { per_page: 100 } })
    changedFiles = (Array.isArray(data) ? data : []).map((f) => f.filename).filter(Boolean)
  }

  const loaded = await loadCodeowners(client, { owner, repo })
  const matched = matchCodeowners(loaded.rules, changedFiles)
  const requiredOwners = [...new Set(Object.values(matched.byFile).flat())].sort()

  const scores = new Map()
  const touched = new Map()
  if (includeHistory) {
    for (const file of changedFiles.slice(0, MAX_HISTORY_FILES)) {
      try {
        const { data } = await client.get(`/repos/${owner}/${repo}/commits`, {
          query: { path: file, per_page: 10 },
        })
        for (const commit of Array.isArray(data) ? data : []) {
          const login = (commit && commit.author && commit.author.login) ||
            (commit && commit.commit && commit.commit.author && commit.commit.author.name) || ''
          if (!login || login === author || isBotLogin(login)) continue
          scores.set(login, (scores.get(login) || 0) + 1)
          if (!touched.has(login)) touched.set(login, new Set())
          touched.get(login).add(file)
        }
      } catch (err) {
        const status = err && err.status
        if (status === 404 || status === 403) continue
        throw err
      }
    }
  }
  const suggestedReviewers = [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([login]) => login)

  return {
    available: Boolean(loaded.sourcePath),
    sourcePath: loaded.sourcePath,
    files: changedFiles,
    requiredOwners,
    suggestedReviewers,
    unownedFiles: matched.unownedFiles,
    byFile: matched.byFile,
  }
}
