// GitHub Packages / GHCR: packages, versions, guarded deletion and untagged pruning.

const PACKAGE_TYPES = ['container', 'docker', 'npm', 'rubygems', 'maven', 'nuget']

function ensureOwner(owner) {
  if (!owner) throw new Error('owner is required (organization or user name)')
}

function ensurePackageName(packageName) {
  if (!packageName) throw new Error('packageName is required')
}

function normalizeOwnerType(ownerType) {
  const value = String(ownerType || 'auto').toLowerCase()
  if (!['auto', 'org', 'user'].includes(value)) throw new Error(`ownerType must be auto, org or user: ${value}`)
  return value
}

function packageBase(owner, ownerType) {
  return ownerType === 'org' ? `/orgs/${owner}/packages` : `/users/${owner}/packages`
}

function scopeError(action, err) {
  const status = err && err.status
  const message = String((err && err.message) || '')
  if (status === 403 || /scope|permission|not accessible|insufficient/i.test(message)) {
    const hinted = new Error(`GitHub Packages ${action} failed${status ? ` (HTTP ${status})` : ''}: ${message}. Token needs read:packages for listing and delete:packages for deleting package versions.`)
    hinted.status = status
    hinted.code = 'package_scope_error'
    return hinted
  }
  return err
}

async function withOwner(client, { owner, ownerType, run }) {
  const type = normalizeOwnerType(ownerType)
  if (type === 'org' || type === 'user') return run(type)
  try {
    return await run('org')
  } catch (err) {
    if (err && err.status === 404) return run('user')
    throw err
  }
}

function clampLimit(value, fallback, max) {
  const n = Number(value)
  return Math.max(1, Math.min(Number.isFinite(n) ? Math.floor(n) : fallback, max))
}

export async function listPackages(client, { owner, ownerType = 'auto', packageType = 'container', limit = 30 } = {}) {
  ensureOwner(owner)
  const type = String(packageType || 'container').trim()
  if (!PACKAGE_TYPES.includes(type)) throw new Error(`unsupported packageType: ${type}`)
  const capped = clampLimit(limit, 30, 100)
  try {
    return await withOwner(client, {
      owner, ownerType,
      run: async (resolvedType) => {
        const { data } = await client.get(packageBase(owner, resolvedType), { query: { package_type: type, per_page: capped } })
        const list = Array.isArray(data) ? data : []
        const packages = list.slice(0, capped).map((p) => ({
          id: p.id, name: p.name || '', packageType: p.package_type || type,
          visibility: p.visibility || '', versionCount: Number(p.version_count) || 0,
          updatedAt: p.updated_at || '', url: p.html_url || '',
        }))
        return { owner, ownerType: resolvedType, packageType: type, count: packages.length, packages }
      },
    })
  } catch (err) {
    throw scopeError('list packages', err)
  }
}

function normalizeVersion(item, packageType) {
  const metadata = (item && item.metadata) || {}
  const rawTags = metadata.container && Array.isArray(metadata.container.tags) ? metadata.container.tags : []
  const tags = rawTags.map((t) => String(t))
  return {
    id: item.id, name: item.name || '', tags,
    untagged: packageType === 'container' && tags.length === 0,
    createdAt: item.created_at || '', updatedAt: item.updated_at || '', url: item.html_url || '',
  }
}

async function fetchVersionsPage(client, { owner, resolvedType, packageType, packageName, page, perPage }) {
  const path = `${packageBase(owner, resolvedType)}/${encodeURIComponent(packageType)}/${encodeURIComponent(packageName)}/versions`
  const { data } = await client.get(path, { query: { per_page: perPage, page } })
  return Array.isArray(data) ? data : []
}

export async function listPackageVersions(client, { owner, ownerType = 'auto', packageType = 'container', packageName, limit = 50 } = {}) {
  ensureOwner(owner)
  ensurePackageName(packageName)
  const type = String(packageType || 'container').trim()
  if (!PACKAGE_TYPES.includes(type)) throw new Error(`unsupported packageType: ${type}`)
  const capped = clampLimit(limit, 50, 100)
  try {
    return await withOwner(client, {
      owner, ownerType,
      run: async (resolvedType) => {
        const raw = await fetchVersionsPage(client, { owner, resolvedType, packageType: type, packageName, page: 1, perPage: capped })
        const versions = raw.slice(0, capped).map((v) => normalizeVersion(v, type))
        return { owner, ownerType: resolvedType, packageType: type, packageName, count: versions.length, versions }
      },
    })
  } catch (err) {
    throw scopeError('list package versions', err)
  }
}

export async function deletePackageVersion(client, { owner, ownerType = 'auto', packageType = 'container', packageName, versionId, confirm = false } = {}) {
  ensureOwner(owner)
  ensurePackageName(packageName)
  const id = Number(versionId)
  if (!Number.isInteger(id) || id <= 0) throw new Error(`invalid versionId: ${versionId}`)
  if (confirm !== true) throw new Error('deleting a package version requires confirm: true')
  const type = String(packageType || 'container').trim()
  if (!PACKAGE_TYPES.includes(type)) throw new Error(`unsupported packageType: ${type}`)
  try {
    return await withOwner(client, {
      owner, ownerType,
      run: async (resolvedType) => {
        const path = `${packageBase(owner, resolvedType)}/${encodeURIComponent(type)}/${encodeURIComponent(packageName)}/versions/${id}`
        await client.del(path)
        return { deleted: true, owner, ownerType: resolvedType, packageType: type, packageName, versionId: id }
      },
    })
  } catch (err) {
    throw scopeError('delete package version', err)
  }
}

export async function pruneUntaggedVersions(client, { owner, ownerType = 'auto', packageType = 'container', packageName, olderThanDays = 30, dryRun = true, confirm = false, now = Date.now() } = {}) {
  ensureOwner(owner)
  ensurePackageName(packageName)
  const type = String(packageType || 'container').trim()
  if (!PACKAGE_TYPES.includes(type)) throw new Error(`unsupported packageType: ${type}`)
  const days = Number(olderThanDays)
  if (!Number.isFinite(days) || days < 0) throw new Error(`invalid olderThanDays: ${olderThanDays}`)
  const isDryRun = dryRun !== false
  if (!isDryRun && confirm !== true) throw new Error('pruning package versions requires confirm: true when dryRun is false')

  let resolvedType = normalizeOwnerType(ownerType)
  const all = []
  try {
    const fetched = await withOwner(client, {
      owner, ownerType,
      run: async (resolved) => {
        resolvedType = resolved
        const collected = []
        for (let page = 1; page <= 10 && collected.length < 1000; page += 1) {
          const raw = await fetchVersionsPage(client, { owner, resolvedType: resolved, packageType: type, packageName, page, perPage: 100 })
          for (const item of raw) collected.push(normalizeVersion(item, type))
          if (raw.length < 100) break
        }
        return collected
      },
    })
    all.push(...fetched)
  } catch (err) {
    throw scopeError('prune package versions', err)
  }
  const cutoff = now - days * 86400000
  const candidates = all.filter((v) => v.untagged && v.tags.length === 0
    && Number.isFinite(Date.parse(v.createdAt)) && Date.parse(v.createdAt) < cutoff)
  const base = {
    owner, ownerType: resolvedType, packageType: type, packageName,
    olderThanDays: days, totalVersions: all.length,
    skippedTagged: all.filter((v) => v.tags.length > 0).length,
    candidates: candidates.map((v) => ({ id: v.id, versionId: v.id, createdAt: v.createdAt, url: v.url })),
    count: candidates.length,
  }
  if (isDryRun) return { ...base, dryRun: true, deleted: [], failed: [] }
  const deleted = []
  const failed = []
  for (const v of candidates) {
    try {
      const path = `${packageBase(owner, resolvedType)}/${encodeURIComponent(type)}/${encodeURIComponent(packageName)}/versions/${v.id}`
      await client.del(path)
      deleted.push(v.id)
    } catch (err) {
      failed.push({ id: v.id, error: String((err && err.message) || err) })
    }
  }
  return { ...base, dryRun: false, deleted, failed }
}
