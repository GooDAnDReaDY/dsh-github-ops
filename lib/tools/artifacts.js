// GitHub Actions artifacts: list, download to a validated local directory, delete.
import { mkdir } from 'node:fs/promises'
import { join as joinPath } from 'node:path'
import { validateCwd } from '../scm-write.js'

const DEFAULT_MAX_BYTES = 50 * 1024 * 1024
const MAX_LIST_LIMIT = 100

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function requirePositiveInt(value, label) {
  const number = Number(value)
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer`)
  return number
}

export function normalizeArtifact(data) {
  if (!data || typeof data !== 'object') return data
  return {
    id: data.id,
    name: data.name || '',
    sizeInBytes: Number.isFinite(Number(data.size_in_bytes)) ? Number(data.size_in_bytes) : 0,
    expired: Boolean(data.expired),
    createdAt: data.created_at || null,
    expiresAt: data.expires_at || null,
    archiveDownloadUrl: data.archive_download_url || '',
  }
}

export async function listRunArtifacts(client, { owner, repo, runId, limit = 30 }) {
  ensureRepo({ owner, repo })
  const run = requirePositiveInt(runId, 'runId')
  const capped = Math.max(1, Math.min(Number(limit) || 30, MAX_LIST_LIMIT))
  const { data } = await client.get(`/repos/${owner}/${repo}/actions/runs/${run}/artifacts`, {
    query: { per_page: capped },
  })
  const artifacts = ((data && data.artifacts) || []).map(normalizeArtifact).slice(0, capped)
  return {
    runId: run,
    count: artifacts.length,
    total: Number.isFinite(Number(data && data.total_count)) ? Number(data.total_count) : artifacts.length,
    artifacts,
  }
}

function safeArchiveFilename(artifact, artifactId) {
  const raw = String((artifact && artifact.name) || `artifact-${artifactId}`).trim()
  const cleaned = raw.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[.]+/, '').slice(0, 120)
  const base = cleaned || `artifact-${artifactId}`
  return base.toLowerCase().endsWith('.zip') ? base : `${base}.zip`
}

export async function downloadArtifact(client, {
  owner, repo, artifactId, destDir, maxBytes = DEFAULT_MAX_BYTES, confirm = false,
}) {
  ensureRepo({ owner, repo })
  const id = requirePositiveInt(artifactId, 'artifactId')
  if (confirm !== true) throw new Error('refusing to download an artifact without confirm: true')
  const validatedDir = validateCwd(destDir)
  if (!validatedDir) throw new Error('destDir is required and must be an absolute directory path')
  const limit = Number(maxBytes)
  if (!Number.isFinite(limit) || limit <= 0) throw new Error('maxBytes must be a positive number')

  const { data: artifact } = await client.get(`/repos/${owner}/${repo}/actions/artifacts/${id}`)
  const sizeInBytes = Number(artifact && artifact.size_in_bytes) || 0
  if (sizeInBytes > limit) {
    throw new Error(`artifact #${id} is ${sizeInBytes} bytes, which exceeds maxBytes ${limit}`)
  }
  if (artifact && artifact.expired === true) {
    throw new Error(`artifact #${id} has expired and can no longer be downloaded`)
  }

  const filename = safeArchiveFilename(artifact, id)
  const targetPath = joinPath(validatedDir, filename)
  await mkdir(validatedDir, { recursive: true })

  const redirect = await client.getRedirect(`/repos/${owner}/${repo}/actions/artifacts/${id}/zip`)
  const location = redirect && redirect.location
  if (!location) {
    throw new Error(`artifact #${id} download did not return a redirect URL`)
  }
  const downloaded = await client.downloadToFile(location, targetPath, { maxBytes: limit })
  return {
    ok: true,
    artifactId: id,
    name: (artifact && artifact.name) || filename,
    path: targetPath,
    sizeInBytes: downloaded && Number.isFinite(Number(downloaded.bytes)) ? Number(downloaded.bytes) : sizeInBytes,
  }
}

export async function deleteArtifact(client, { owner, repo, artifactId, confirm = false }) {
  ensureRepo({ owner, repo })
  const id = requirePositiveInt(artifactId, 'artifactId')
  if (confirm !== true) throw new Error('refusing to delete an artifact without confirm: true')
  await client.del(`/repos/${owner}/${repo}/actions/artifacts/${id}`)
  return { ok: true, deleted: true, artifactId: id }
}
