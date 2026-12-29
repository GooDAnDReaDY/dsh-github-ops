// Release operations. Pure functions over a GitHub client: no harness imports here,
// so they are testable with a fake fetch and reusable from the tool layer.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { basename, resolve, sep } from 'node:path'

function hashFileSha256(filePath) {
  return new Promise((resolveHash, rejectHash) => {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    stream.on('error', rejectHash)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolveHash(hash.digest('hex')))
  })
}

/** SHA-256 checksums for local release files and canonical SHA256SUMS.txt content. */
export async function computeAssetChecksums({ files, cwd } = {}) {
  if (!Array.isArray(files) || files.length === 0) throw new Error('files must be a non-empty array of file paths')
  const baseDir = cwd ? resolve(cwd) : null
  const realBaseDir = baseDir ? await realpath(baseDir) : null
  const entries = []
  for (const file of files) {
    if (typeof file !== 'string' || !file.trim()) throw new Error('each file must be a non-empty path string')
    if (/[\x00-\x1f]/.test(file)) throw new Error('file paths may not contain control characters')
    const resolvedPath = baseDir ? resolve(baseDir, file) : resolve(file)
    if (baseDir && resolvedPath !== baseDir && !resolvedPath.startsWith(baseDir + sep)) {
      throw new Error(`file must reside within the workspace directory: ${file}`)
    }
    const realTarget = await realpath(resolvedPath)
    if (realBaseDir && realTarget !== realBaseDir && !realTarget.startsWith(realBaseDir + sep)) {
      throw new Error(`file must reside within the workspace directory: ${file}`)
    }
    const info = await stat(realTarget)
    if (!info.isFile()) throw new Error(`"${file}" is not a file`)
    const sha256 = await hashFileSha256(realTarget)
    entries.push({ path: realTarget, name: basename(resolvedPath), sha256, size: info.size })
  }
  entries.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path))
  const content = `${entries.map((entry) => `${entry.sha256}  ${entry.name}`).join('\n')}\n`
  return { entries, content, count: entries.length, checksumFile: 'SHA256SUMS.txt' }
}

export async function uploadReleaseChecksums(client, {
  owner, repo, releaseId, files, confirm = false, cwd,
}) {
  ensureRepo({ owner, repo })
  if (!releaseId) throw new Error('releaseId is required')
  if (confirm !== true) throw new Error('refusing to upload release checksums without confirm: true')
  const checksums = await computeAssetChecksums({ files, cwd })
  const buffer = Buffer.from(checksums.content, 'utf8')
  const baseUrl = client.baseUrl || 'https://api.github.com'
  const uploadsBase = baseUrl.includes('api.github.com') ? 'https://uploads.github.com' : baseUrl
  const targetUrl = `${uploadsBase}/repos/${owner}/${repo}/releases/${releaseId}/assets`
  const { data } = await client.call({
    method: 'POST',
    url: targetUrl,
    query: { name: 'SHA256SUMS.txt' },
    body: buffer,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'content-length': String(buffer.length),
    },
  })
  const asset = normalizeAsset(data)
  return {
    ok: true,
    ...asset,
    checksumFile: 'SHA256SUMS.txt',
    count: checksums.count,
    entries: checksums.entries,
    content: checksums.content,
  }
}

// Release operations. Pure functions over a GitHub client: no harness imports here,
// so they are testable with a fake fetch and reusable from the tool layer.

const RELEASE_LIST_LIMIT = 30

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function normalizeRelease(data) {
  if (!data || typeof data !== 'object') return data
  return {
    id: data.id,
    tag: data.tag_name,
    name: data.name || data.tag_name,
    draft: Boolean(data.draft),
    prerelease: Boolean(data.prerelease),
    createdAt: data.created_at,
    publishedAt: data.published_at,
    author: data.author && data.author.login,
    url: data.html_url,
    tarball: data.tarball_url,
    zipball: data.zipball_url,
    assets: Array.isArray(data.assets)
      ? data.assets.map((a) => ({ name: a.name, size: a.size, downloads: a.download_count, url: a.browser_download_url }))
      : [],
    body: typeof data.body === 'string' ? data.body : '',
  }
}

export async function listReleases(client, { owner, repo, limit = RELEASE_LIST_LIMIT } = {}) {
  ensureRepo({ owner, repo })
  const capped = Math.max(1, Math.min(Number(limit) || RELEASE_LIST_LIMIT, 100))
  const { data, rateLimit } = await client.get(`/repos/${owner}/${repo}/releases`, {
    query: { per_page: capped },
  })
  // GitHub honours per_page for this endpoint, but a proxy or a cached page may not:
  // the caller asked for `capped` items, so the list is cut here as well.
  const releases = (Array.isArray(data) ? data.map(normalizeRelease) : []).slice(0, capped)
  return { releases, count: releases.length, rateLimit }
}

export async function getRelease(client, { owner, repo, tag }) {
  ensureRepo({ owner, repo })
  if (!tag) throw new Error('tag is required')
  const { data } = await client.get(`/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`)
  return normalizeRelease(data)
}

export async function createRelease(client, { owner, repo, tag, name, body, draft = false, prerelease = false, target, generateNotes = false }) {
  ensureRepo({ owner, repo })
  if (!tag) throw new Error('tag is required')
  const payload = {
    tag_name: tag,
    name: name || tag,
    draft: Boolean(draft),
    prerelease: Boolean(prerelease),
    generate_release_notes: Boolean(generateNotes),
  }
  if (body !== undefined) payload.body = body
  if (target) payload.target_commitish = target
  const { data } = await client.post(`/repos/${owner}/${repo}/releases`, payload)
  return normalizeRelease(data)
}

/**
 * Resolve a release id from a tag.
 *
 * The by-tag endpoint does not see draft releases — GitHub answers 404 for a draft even
 * to the token that created it — so a miss falls back to scanning the list, which does
 * include drafts for an authenticated caller.
 */
export async function resolveReleaseId(client, { owner, repo, tag, releaseId }) {
  ensureRepo({ owner, repo })
  if (releaseId) return releaseId
  if (!tag) throw new Error('tag or releaseId is required')
  try {
    const existing = await getRelease(client, { owner, repo, tag })
    if (existing && existing.id) return existing.id
  } catch (err) {
    if (!err || err.status !== 404) throw err
  }
  const { releases } = await listReleases(client, { owner, repo, limit: 100 })
  const found = releases.find((r) => r.tag === tag)
  if (found && found.id) return found.id
  throw new Error(
    `release not found for tag ${tag}. A draft release is invisible to the by-tag endpoint `
    + '(GitHub answers 404 even to its creator) and may also be missing from the list: '
    + 'pass releaseId — gh_release_create returns it — to edit or delete a draft',
  )
}

export async function editRelease(client, { owner, repo, tag, releaseId, name, body, draft, prerelease, makeLatest }) {
  ensureRepo({ owner, repo })
  const id = await resolveReleaseId(client, { owner, repo, tag, releaseId })
  const payload = {}
  if (name !== undefined) payload.name = name
  if (body !== undefined) payload.body = body
  if (draft !== undefined) payload.draft = Boolean(draft)
  if (prerelease !== undefined) payload.prerelease = Boolean(prerelease)
  if (makeLatest !== undefined) payload.make_latest = makeLatest ? 'true' : 'false'
  const { data } = await client.patch(`/repos/${owner}/${repo}/releases/${id}`, payload)
  return normalizeRelease(data)
}

export async function deleteRelease(client, { owner, repo, tag, releaseId }) {
  ensureRepo({ owner, repo })
  const id = await resolveReleaseId(client, { owner, repo, tag, releaseId })
  await client.del(`/repos/${owner}/${repo}/releases/${id}`)
  return { deleted: true, id, tag: tag || '' }
}

export function normalizeAsset(data) {
  if (!data || typeof data !== 'object') return data
  return {
    id: data.id,
    name: data.name,
    label: data.label || '',
    state: data.state || 'uploaded',
    size: Number(data.size) || 0,
    downloads: Number(data.download_count) || 0,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    browserDownloadUrl: data.browser_download_url || data.url || '',
    contentType: data.content_type || 'application/octet-stream',
  }
}

export async function listReleaseAssets(client, { owner, repo, tag, releaseId, limit = 50 } = {}) {
  ensureRepo({ owner, repo })
  const id = await resolveReleaseId(client, { owner, repo, tag, releaseId })
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100))
  const { data, rateLimit } = await client.get(`/repos/${owner}/${repo}/releases/${id}/assets`, {
    query: { per_page: capped },
  })
  const assets = (Array.isArray(data) ? data.map(normalizeAsset) : []).slice(0, capped)
  return { assets, count: assets.length, releaseId: id, rateLimit }
}

const DISALLOWED_ROOTS = ['/etc', '/proc', '/sys', '/dev', '/root', '/bin', '/sbin', '/usr', '/boot', '/var/run']

function checkDisallowedRoots(resolvedPath, sep) {
  for (const root of DISALLOWED_ROOTS) {
    if (resolvedPath === root || resolvedPath.startsWith(root + sep) || resolvedPath.startsWith(root + '/')) {
      throw new Error(`access to system directory "${root}" is not allowed`)
    }
  }
}

export async function uploadReleaseAsset(client, { owner, repo, tag, releaseId, filePath, name, label, contentType, cwd }) {
  ensureRepo({ owner, repo })
  if (!filePath || typeof filePath !== 'string') throw new Error('filePath is required')
  if (/[\x00-\x1f]/.test(filePath)) throw new Error('filePath may not contain control characters')

  const fs = await import('node:fs/promises')
  const path = await import('node:path')

  const baseDir = cwd ? path.resolve(cwd) : null
  const resolvedPath = baseDir ? path.resolve(baseDir, filePath) : path.resolve(filePath)

  if (baseDir) {
    if (resolvedPath !== baseDir && !resolvedPath.startsWith(baseDir + path.sep)) {
      throw new Error(`filePath must reside within the workspace directory: ${filePath}`)
    }
  }

  checkDisallowedRoots(resolvedPath, path.sep)

  let realTarget = resolvedPath
  try {
    realTarget = await fs.realpath(resolvedPath)
  } catch (err) {
    throw new Error(`cannot access file "${filePath}": ${err && err.message}`)
  }

  checkDisallowedRoots(realTarget, path.sep)

  if (baseDir) {
    const realBase = await fs.realpath(baseDir).catch(() => baseDir)
    if (realTarget !== realBase && !realTarget.startsWith(realBase + path.sep)) {
      throw new Error(`filePath must reside within the workspace directory: ${filePath}`)
    }
  }

  let stats
  try {
    stats = await fs.stat(realTarget)
  } catch (err) {
    throw new Error(`cannot access file "${filePath}": ${err && err.message}`)
  }
  if (!stats.isFile()) throw new Error(`"${filePath}" is not a file`)

  const id = await resolveReleaseId(client, { owner, repo, tag, releaseId })
  const fileBuffer = await fs.readFile(realTarget)
  const assetName = name || path.basename(filePath)
  const mimeType = contentType || 'application/octet-stream'

  const baseUrl = client.baseUrl || 'https://api.github.com'
  const uploadsBase = baseUrl.includes('api.github.com') ? 'https://uploads.github.com' : baseUrl
  const targetUrl = `${uploadsBase}/repos/${owner}/${repo}/releases/${id}/assets`

  const { data } = await client.call({
    method: 'POST',
    url: targetUrl,
    query: { name: assetName, ...(label ? { label } : {}) },
    body: fileBuffer,
    headers: {
      'content-type': mimeType,
      'content-length': String(fileBuffer.length),
    },
  })
  return normalizeAsset(data)
}

export async function deleteReleaseAsset(client, { owner, repo, assetId }) {
  ensureRepo({ owner, repo })
  if (!assetId) throw new Error('assetId is required')
  await client.del(`/repos/${owner}/${repo}/releases/assets/${assetId}`)
  return { deleted: true, assetId: Number(assetId) }
}

const HOTFIX_BRANCH_RE = /^(?!-)(?!.*\.\.)[A-Za-z0-9._/-]{1,120}$/

function rollbackWarning(reason, fallbackTag) {
  const detail = String(reason || 'critical regression').trim().slice(0, 500)
  return `> [!WARNING]\n> Rolled back: ${detail}${fallbackTag ? ` (fallback: ${fallbackTag})` : ''}`
}

function hasRollbackWarning(body) {
  return /^> \[!WARNING\]\n> Rolled back/m.test(String(body || ''))
}

export async function planOrExecuteRollback(client, {
  owner, repo, badTag, fallbackTag, reason = '', markPrerelease = true,
  createHotfixBranch = false, hotfixBranchName, dryRun = true, confirm = false,
} = {}) {
  ensureRepo({ owner, repo })
  if (!badTag) throw new Error('badTag is required')
  const { releases } = await listReleases(client, { owner, repo, limit: 100 })
  const bad = releases.find((release) => release.tag === badTag)
  if (!bad) throw new Error(`release not found for tag ${badTag}`)
  let fallback = null
  if (fallbackTag) {
    fallback = releases.find((release) => release.tag === fallbackTag)
    if (!fallback) throw new Error(`fallback release not found for tag ${fallbackTag}`)
  } else {
    const badTime = Date.parse(bad.createdAt || '') || 0
    const stable = releases.filter((release) => release.tag !== badTag && !release.draft && !release.prerelease)
    const older = stable
      .filter((release) => !badTime || !release.createdAt || Date.parse(release.createdAt) < badTime)
      .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
    fallback = older[0] || stable[0] || null
    if (!fallback) throw new Error(`no previous stable release found for fallback of ${badTag}`)
  }
  const alreadyWarned = hasRollbackWarning(bad.body)
  const warning = rollbackWarning(reason, fallback.tag)
  const newBody = alreadyWarned ? bad.body : `${warning}\n\n${bad.body || ''}`.trimEnd()
  let branch = ''
  if (createHotfixBranch) {
    branch = String(hotfixBranchName || `hotfix/${badTag}`).trim()
    if (!HOTFIX_BRANCH_RE.test(branch)) throw new Error(`refusing an unsafe hotfix branch name: "${branch.slice(0, 60)}"`)
  }
  const steps = [
    {
      step: 'updateBadRelease',
      ok: true,
      tag: bad.tag,
      releaseId: bad.id,
      bodyChanged: !alreadyWarned,
      prerelease: markPrerelease ? true : Boolean(bad.prerelease),
      description: alreadyWarned ? 'warning already present; body kept' : 'prepend rollback warning',
    },
    {
      step: 'markFallbackLatest',
      ok: true,
      tag: fallback.tag,
      releaseId: fallback.id,
      makeLatest: true,
      description: 'mark fallback release as latest',
    },
  ]
  if (createHotfixBranch) {
    steps.push({
      step: 'createHotfixBranch',
      ok: true,
      branch,
      sourceTag: bad.tag,
      description: `create branch ${branch} from tag ${bad.tag}`,
    })
  }
  if (dryRun !== false) {
    return {
      dryRun: true,
      executed: false,
      badTag: bad.tag,
      fallbackTag: fallback.tag,
      alreadyWarned,
      markPrerelease: Boolean(markPrerelease),
      warning,
      newBody,
      hotfixBranch: branch,
      steps,
    }
  }
  if (confirm !== true) {
    throw new Error('refusing to execute release rollback without dryRun: false and confirm: true')
  }
  const executed = []
  await editRelease(client, {
    owner,
    repo,
    tag: bad.tag,
    releaseId: bad.id,
    ...(alreadyWarned ? {} : { body: newBody }),
    ...(markPrerelease ? { prerelease: true } : {}),
  })
  executed.push({ ...steps[0], ok: true })
  await editRelease(client, { owner, repo, tag: fallback.tag, releaseId: fallback.id, makeLatest: true })
  executed.push({ ...steps[1], ok: true })
  let hotfixSha = ''
  if (createHotfixBranch) {
    const { data: commitData } = await client.get(`/repos/${owner}/${repo}/commits/${encodeURIComponent(bad.tag)}`)
    hotfixSha = String((commitData && commitData.sha) || '')
    if (!/^[0-9a-fA-F]{40}$/.test(hotfixSha)) throw new Error(`cannot resolve commit SHA for tag ${bad.tag}`)
    await client.post(`/repos/${owner}/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: hotfixSha })
    executed.push({ ...steps[2], sha: hotfixSha, ok: true })
  }
  return {
    dryRun: false,
    executed: true,
    badTag: bad.tag,
    fallbackTag: fallback.tag,
    alreadyWarned,
    markPrerelease: Boolean(markPrerelease),
    hotfixBranch: branch,
    hotfixSha,
    steps: executed,
  }
}

export async function generateReleaseNotes(client, { owner, repo, tag, target, previousTag, configFile }) {
  ensureRepo({ owner, repo })
  if (!tag) throw new Error('tag is required')
  const payload = { tag_name: tag }
  if (target) payload.target_commitish = target
  if (previousTag) payload.previous_tag_name = previousTag
  if (configFile) payload.configuration_file_path = configFile
  const { data } = await client.post(`/repos/${owner}/${repo}/releases/generate-notes`, payload)
  return {
    name: data && data.name ? data.name : tag,
    body: typeof data?.body === 'string' ? data.body : '',
    tag,
    previousTag: previousTag || '',
  }
}
