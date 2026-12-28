// GitHub Gists: list, read, create and update snippets. Secrets are redacted before
// content leaves the process, and gists are secret by default unless explicitly public.
import { redactSecrets } from './security.js'

const GIST_ID_PATTERN = /^[A-Za-z0-9_-]{3,100}$/
const MAX_LIST_LIMIT = 100
const MAX_GIST_FILES = 20
const MAX_FILENAME_LENGTH = 255
const MAX_OUTPUT_CHARS = 100 * 1024

function validateGistId(gistId) {
  const id = String(gistId || '').trim()
  if (!id || !GIST_ID_PATTERN.test(id)) {
    throw new Error('gistId is required and must be a valid Gist id')
  }
  return id
}

function normalizeFilesInput(files) {
  if (!files || typeof files !== 'object' || Array.isArray(files)) {
    throw new Error('files is required: pass an object mapping filename to text content')
  }
  const entries = Object.entries(files)
  if (!entries.length) throw new Error('files must contain at least one file')
  if (entries.length > MAX_GIST_FILES) {
    throw new Error(`too many files: maximum is ${MAX_GIST_FILES}`)
  }
  const out = {}
  for (const [rawName, value] of entries) {
    const name = String(rawName || '').trim()
    if (!name || name.length > MAX_FILENAME_LENGTH || /[\u0000-\u001f\u007f]/.test(name) || name.includes('..')) {
      throw new Error('file names must be non-empty, at most 255 characters and must not contain control characters or ".."')
    }
    const content = typeof value === 'string'
      ? value
      : (value && typeof value === 'object' && typeof value.content === 'string' ? value.content : null)
    if (content === null) {
      throw new Error(`file "${name}" must be a string or an object with a string content field`)
    }
    out[name] = { content }
  }
  return out
}

/** Redact secrets from every file before anything is sent to GitHub. */
export function sanitizeGistFiles(files) {
  const normalized = normalizeFilesInput(files)
  let redacted = false
  const safeFiles = {}
  for (const [name, file] of Object.entries(normalized)) {
    const safe = redactSecrets(file.content)
    if (safe !== file.content) redacted = true
    safeFiles[name] = { content: safe }
  }
  return { files: safeFiles, redacted }
}

function normalizeGist(data, { includeFiles = false } = {}) {
  const rawFiles = data && data.files && typeof data.files === 'object' ? data.files : {}
  const base = {
    id: data && data.id,
    description: (data && data.description) || '',
    public: Boolean(data && data.public),
    htmlUrl: (data && data.html_url) || '',
    url: (data && data.html_url) || '',
    owner: (data && data.owner && data.owner.login) || null,
    createdAt: (data && data.created_at) || null,
    updatedAt: (data && data.updated_at) || null,
    files: Object.keys(rawFiles),
  }
  if (includeFiles) {
    base.files = Object.fromEntries(Object.entries(rawFiles).map(([name, file]) => [name, {
      size: typeof file.content === 'string' ? file.content.length : 0,
      language: file.language || null,
      truncated: false,
    }]))
  }
  return base
}

export async function listGists(client, { limit = 20 } = {}) {
  const count = Math.min(Math.max(Number(limit) || 20, 1), MAX_LIST_LIMIT)
  const { data } = await client.get('/gists', { query: { per_page: count } })
  const list = Array.isArray(data) ? data : []
  return {
    count: list.length,
    gists: list.slice(0, count).map((gist) => normalizeGist(gist)),
  }
}

export async function getGist(client, { gistId }) {
  const id = validateGistId(gistId)
  const { data } = await client.get(`/gists/${id}`)
  const rawFiles = data && data.files && typeof data.files === 'object' ? data.files : {}
  const files = {}
  let remaining = MAX_OUTPUT_CHARS
  let totalChars = 0
  let truncated = false
  for (const [name, file] of Object.entries(rawFiles)) {
    const content = typeof file.content === 'string' ? file.content : ''
    totalChars += content.length
    let out = content
    let fileTruncated = false
    if (remaining <= 0) {
      out = ''
      fileTruncated = true
    } else if (content.length > remaining) {
      out = content.slice(0, remaining)
      fileTruncated = true
    }
    remaining -= out.length
    if (fileTruncated) truncated = true
    files[name] = {
      content: out,
      size: content.length,
      language: file.language || null,
      truncated: fileTruncated,
    }
  }
  if (totalChars > MAX_OUTPUT_CHARS) truncated = true
  return {
    ...normalizeGist(data),
    files,
    totalChars,
    truncated,
  }
}

export async function createGist(client, { description, files, isPublic = false, confirm = false }) {
  if (confirm !== true) throw new Error('refusing to create a Gist without confirm: true')
  const { files: safeFiles, redacted } = sanitizeGistFiles(files)
  const payload = {
    description: typeof description === 'string' ? description : '',
    public: isPublic === true,
    files: safeFiles,
  }
  const { data } = await client.post('/gists', payload)
  return {
    ok: true,
    ...normalizeGist(data),
    files: Object.keys(safeFiles),
    sanitized: redacted,
  }
}

export async function updateGist(client, { gistId, description, files, confirm = false }) {
  if (confirm !== true) throw new Error('refusing to update a Gist without confirm: true')
  const id = validateGistId(gistId)
  const payload = {}
  if (description !== undefined) {
    if (typeof description !== 'string') throw new Error('description must be a string')
    payload.description = description
  }
  let redacted = false
  let fileNames = null
  if (files !== undefined) {
    const sanitized = sanitizeGistFiles(files)
    payload.files = sanitized.files
    redacted = sanitized.redacted
    fileNames = Object.keys(sanitized.files)
  }
  if (!Object.keys(payload).length) throw new Error('nothing to update: pass description or files')
  const { data } = await client.patch(`/gists/${id}`, payload)
  return {
    ok: true,
    ...normalizeGist(data),
    ...(fileNames ? { files: fileNames } : {}),
    sanitized: redacted,
  }
}
