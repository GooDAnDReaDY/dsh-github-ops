// Which repository a call is about.
//
// A tool call may name a repository, fall back to the configured default, or — inside a
// checkout — simply mean "the repository I am in": the origin remote already says which
// one it is, so demanding it again on every call is noise. Pure functions here; the caller
// supplies the remote URL, which keeps this testable without a working copy.

/** Parse `owner/repo`, `owner/repo#123`, `#123` or `123`. */
export function parseRef(input) {
  if (typeof input !== 'string') return null
  const text = input.trim()
  if (!text) return null

  const bare = text.match(/^#?(\d+)$/)
  if (bare) return { owner: '', repo: '', number: Number(bare[1]) }

  const match = text.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:#(\d+))?$/)
  if (!match) return null
  return { owner: match[1], repo: match[2], number: match[3] ? Number(match[3]) : null }
}

/**
 * Extract `owner/repo` from any git remote URL a GitHub checkout uses:
 * `git@github.com:owner/repo.git`, `ssh://git@github.com/owner/repo.git`,
 * `https://github.com/owner/repo.git`, `https://user@host/owner/repo`.
 * The host is not checked: a mirror remote pointing elsewhere still names a repository.
 */
export function parseRemoteUrl(url) {
  if (typeof url !== 'string') return null
  const text = url.trim()
  if (!text) return null

  const scp = text.match(/^[A-Za-z0-9_.-]+@[^:]+:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/)
  if (scp) return { owner: scp[1], repo: scp[2], number: null, host: text.split(':')[0].split('@')[1] || '' }

  try {
    const parsed = new URL(text)
    const parts = parsed.pathname.replace(/^\/+/, '').replace(/\.git$/, '').split('/')
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { owner: parts[0], repo: parts[1], number: null, host: parsed.hostname }
    }
  } catch (err) { void err;
    // not a URL and not an scp-style remote
  }
  return null
}

const PROFILE_TOKEN_SOURCES = new Set(['auto', 'credentials', 'env', 'file', 'gh'])
const PROFILE_SECRET_KEYS = ['token', 'tokenValue', 'secret', 'password', 'authorization', 'oauthToken', 'accessToken']

function defaultBaseUrlForHost(host) {
  return host === 'github.com' ? 'https://api.github.com' : `https://${host}/api/v3`
}

function validHttpUrl(value) {
  try {
    const parsed = new URL(value)
    if (!['http:', 'https:'].includes(parsed.protocol)) return null
    if (parsed.username || parsed.password) return null
    return parsed
  } catch {
    return null
  }
}

function normalizeProfileEntry(raw, fallbackName, defaultConfig, warnings) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push('profile entry must be an object and was ignored')
    return null
  }
  const name = String(raw.name || fallbackName || '').trim()
  if (!name) {
    warnings.push('profile entry has no name and was ignored')
    return null
  }
  for (const secretKey of PROFILE_SECRET_KEYS) {
    if (Object.prototype.hasOwnProperty.call(raw, secretKey)) {
      warnings.push(`profile "${name}" contains a secret field "${secretKey}"; tokens must only be credential names in tokenEnv`)
      return null
    }
  }
  let baseUrl = ''
  if (raw.baseUrl !== undefined && raw.baseUrl !== null && String(raw.baseUrl).trim()) {
    const parsed = validHttpUrl(String(raw.baseUrl).trim())
    if (!parsed) {
      warnings.push(`profile "${name}" has an invalid baseUrl and was ignored`)
      return null
    }
    baseUrl = String(raw.baseUrl).trim().replace(/\/+$/, '')
  }
  let host = raw.host !== undefined && raw.host !== null ? String(raw.host).trim().toLowerCase() : ''
  if (host && (/[\s/]/.test(host) || host.length > 255)) {
    warnings.push(`profile "${name}" has an invalid host and was ignored`)
    return null
  }
  if (!host && baseUrl) host = new URL(baseUrl).hostname.toLowerCase()
  if (!host) {
    warnings.push(`profile "${name}" needs a host or baseUrl and was ignored`)
    return null
  }
  if (!baseUrl) baseUrl = defaultBaseUrlForHost(host)
  const tokenEnv = raw.tokenEnv !== undefined && raw.tokenEnv !== null
    ? String(raw.tokenEnv).trim()
    : String((defaultConfig && defaultConfig.tokenEnv) || 'GITHUB_TOKEN')
  if (!tokenEnv || /[\x00-\x1f\s]/.test(tokenEnv)) {
    warnings.push(`profile "${name}" has an invalid tokenEnv and was ignored`)
    return null
  }
  let tokenSource = raw.tokenSource !== undefined && raw.tokenSource !== null
    ? String(raw.tokenSource).trim().toLowerCase()
    : String((defaultConfig && defaultConfig.tokenSource) || 'auto').toLowerCase()
  if (!PROFILE_TOKEN_SOURCES.has(tokenSource)) {
    warnings.push(`profile "${name}" has an invalid tokenSource and was ignored`)
    return null
  }
  let defaultRepository = raw.defaultRepository !== undefined && raw.defaultRepository !== null
    ? String(raw.defaultRepository).trim()
    : ''
  if (defaultRepository) {
    const ref = parseRef(defaultRepository)
    if (!ref || !ref.owner || !ref.repo) {
      warnings.push(`profile "${name}" has an invalid defaultRepository and was ignored`)
      return null
    }
    defaultRepository = `${ref.owner}/${ref.repo}`
  }
  return { name, host, baseUrl, tokenEnv, tokenSource, defaultRepository }
}

/** Parse and validate profilesJson without ever accepting raw tokens. */
export function parseProfilesJson(raw, defaultConfig = {}) {
  const warnings = []
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) {
    return { profiles: [], warnings }
  }
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { profiles: [], warnings: ['profilesJson is not valid JSON and was ignored'] }
    }
  }
  let entries = []
  if (Array.isArray(parsed)) {
    entries = parsed.map((item) => [null, item])
  } else if (parsed && typeof parsed === 'object') {
    entries = Object.entries(parsed).map(([name, item]) => [name, item])
  } else {
    return { profiles: [], warnings: ['profilesJson must be an array or object and was ignored'] }
  }
  const profiles = []
  const names = new Set()
  for (const [fallbackName, item] of entries) {
    const profile = normalizeProfileEntry(item, fallbackName, defaultConfig, warnings)
    if (!profile) continue
    if (names.has(profile.name)) {
      warnings.push(`duplicate profile name "${profile.name}" was ignored`)
      continue
    }
    names.add(profile.name)
    profiles.push(profile)
  }
  return { profiles, warnings }
}

/** The implicit profile built from the plugin's base settings. */
export function defaultProfileFromConfig(config = {}) {
  const baseUrl = String(config.baseUrl || 'https://api.github.com').trim().replace(/\/+$/, '') || 'https://api.github.com'
  let host = 'github.com'
  try {
    host = new URL(baseUrl).hostname.toLowerCase()
  } catch {
    host = 'github.com'
  }
  return {
    name: 'default',
    host,
    baseUrl,
    tokenEnv: String(config.tokenEnv || 'GITHUB_TOKEN'),
    tokenSource: String(config.tokenSource || 'auto'),
    defaultRepository: String(config.defaultRepository || ''),
    source: 'default',
  }
}

/**
 * Pick a connection profile: explicit profile name, then a host match against the
 * origin remote (SSH or HTTPS), then the base settings.
 */
export function resolveProfile({ explicitProfile, remoteUrl, profiles = [], defaultConfig = {} } = {}) {
  const list = Array.isArray(profiles) ? profiles : []
  const explicit = typeof explicitProfile === 'string' ? explicitProfile.trim() : ''
  if (explicit) {
    const found = list.find((profile) => profile && profile.name === explicit)
    if (found) return { ...found, source: 'explicit' }
    if (explicit === 'default') return defaultProfileFromConfig(defaultConfig)
    throw new Error(`profile "${explicit}" is not configured in profilesJson`)
  }
  const remote = parseRemoteUrl(remoteUrl)
  if (remote && remote.host) {
    const host = String(remote.host).toLowerCase()
    const matched = list.find((profile) => profile && String(profile.host || '').toLowerCase() === host)
    if (matched) return { ...matched, source: 'host' }
  }
  return defaultProfileFromConfig(defaultConfig)
}

/**
 * Decide the repository for one call.
 *
 * Order: an explicit reference, then the configured default, then the origin remote of the
 * working copy. `number` (a pull request or issue) is carried through so a caller can pass
 * "123" and keep the repository it was already talking to.
 */
export function resolveRepoContext({ explicit, fallback, remoteUrl, remotes = {} } = {}) {
  const fromExplicit = parseRef(explicit)
  if (fromExplicit && fromExplicit.owner && fromExplicit.repo) return { ...fromExplicit, source: 'explicit' }

  const fromFallback = parseRef(fallback)
  if (fromFallback && fromFallback.owner && fromFallback.repo) {
    return { ...fromFallback, number: fromExplicit && fromExplicit.number ? fromExplicit.number : null, source: 'settings' }
  }

  const fromRemote = parseRemoteUrl(remoteUrl) || parseRemoteUrl(remotes.origin) || parseRemoteUrl(remotes.github)
  if (fromRemote) {
    return { ...fromRemote, number: fromExplicit && fromExplicit.number ? fromExplicit.number : null, source: 'remote' }
  }
  if (fromExplicit && fromExplicit.number) {
    throw new Error('a pull request or issue number needs a repository: pass "owner/repo#N", set a default repository in the plugin settings, or run inside a checkout with an origin remote')
  }
  return null
}
