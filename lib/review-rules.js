// Deterministic review rules.
//
// These are rules, not a model: they point a reader at what needs human attention and are
// never presented as a verdict on correctness. Every threshold and path pattern is
// configurable, because what deserves attention differs per repository — a `.gitea/**`
// directory matters here and nowhere else.
//
// Patterns are globs: one without a `/` matches a basename at any depth (`.env` matches
// `config/.env`), one with a `/` matches the whole repository path (`lib/**/*.js`).

export const DEFAULT_RULES = {
  /** Paths that must not change without a human reading the diff. */
  sensitivePaths: [
    '.env', '.env.*', '**/*.pem', '**/*.key', '**/*.p12', '**/*.pfx',
    '.npmrc', '.credentials.yaml', '.credentials.yml',
    'id_rsa', 'id_ed25519', 'id_ecdsa',
    '**/secrets/**', 'AGENTS.md',
  ],
  sensitiveSeverity: 'critical',
  /** Paths that need attention: infrastructure and internal documents. */
  attentionPaths: [
    '.github/workflows/*', '.gitea/workflows/*', 'docs/**', 'index.md', 'deploy.sh',
  ],
  /** Database migrations. */
  migrationPaths: ['migrations/**', '**/migrations/**', '**/migration/**'],
  /** A source change with no test change is worth a look. */
  testsRequired: true,
  sourcePatterns: ['**/*.js', '**/*.mjs', '**/*.cjs', '**/*.ts', '**/*.tsx', '**/*.py', '**/*.go', '**/*.rs', '**/*.java'],
  testPatterns: ['test/**', 'tests/**', '**/*.test.*', '**/*_test.*', '**/test_*'],
  /** A diff larger than this gets a note. */
  largeDiffLines: 800,
}

const MAX_PATTERN_COUNT = 100
const MAX_PATTERN_LENGTH = 120
const MAX_PATTERN_WILDCARDS = 24
const MAX_REPO_CONFIG_BYTES = 64 * 1024
const REVIEW_RULES_CACHE_TTL_MS = 5 * 60 * 1000
const REVIEW_RULES_CACHE_MAX = 200
const REVIEW_RULES_CACHE = new Map()

const BASE_SENSITIVE = DEFAULT_RULES.sensitivePaths
const BASE_ATTENTION = DEFAULT_RULES.attentionPaths
const BASE_SOURCE = DEFAULT_RULES.sourcePatterns

export const REVIEW_PRESETS = {
  default: {},
  'dsh-plugin': {
    sensitivePaths: [...BASE_SENSITIVE, 'package.json', 'cordis.patch.yml', 'lib/client.js'],
    attentionPaths: [...BASE_ATTENTION, 'lib/**', 'README.md'],
    testPatterns: ['test/**', '**/*.test.*'],
    testsRequired: true,
  },
  'security-strict': {
    sensitivePaths: [
      ...BASE_SENSITIVE,
      '**/auth/**', '**/*auth*.*', '**/*crypto*.*', '**/*secret*.*',
      '**/routes*.*', '**/permissions*.*', '**/guard*.*',
      '.github/workflows/**', '.gitea/workflows/**',
    ],
    sensitiveSeverity: 'critical',
    attentionPaths: [
      ...BASE_ATTENTION,
      '**/route*.*', '**/permission*.*', '**/session*.*', '**/token*.*',
    ],
    testsRequired: true,
    largeDiffLines: 500,
  },
  'frontend-ui': {
    sensitivePaths: [...BASE_SENSITIVE, '**/client.*', '**/*.css', '**/locales/**'],
    attentionPaths: [
      ...BASE_ATTENTION,
      '**/*.css', '**/*.scss', '**/locales/**', '**/i18n/**',
    ],
    sourcePatterns: [...BASE_SOURCE, '**/*.jsx', '**/*.css', '**/*.scss'],
    testPatterns: ['test/**', 'tests/**', '**/*.test.*', '**/*.spec.*'],
    testsRequired: true,
  },
}

function isValidGlobPattern(pattern) {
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

const ARRAY_RULE_KEYS = ['sensitivePaths', 'attentionPaths', 'migrationPaths', 'sourcePatterns', 'testPatterns']

function validateRuleOverrides(raw, sourceLabel, warnings) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push(`${sourceLabel} must be a JSON object and was ignored`)
    return {}
  }
  const out = {}
  for (const key of ARRAY_RULE_KEYS) {
    if (raw[key] === undefined) continue
    if (!Array.isArray(raw[key])) {
      warnings.push(`${sourceLabel}: ${key} must be an array of glob strings and was ignored`)
      continue
    }
    if (raw[key].length > MAX_PATTERN_COUNT) {
      warnings.push(`${sourceLabel}: ${key} has too many patterns (max ${MAX_PATTERN_COUNT}) and was ignored`)
      continue
    }
    if (!raw[key].every(isValidGlobPattern)) {
      warnings.push(`${sourceLabel}: ${key} contains an unsafe or invalid pattern and was ignored`)
      continue
    }
    out[key] = raw[key].map((p) => p.trim())
  }
  if (raw.sensitiveSeverity !== undefined) {
    if (['critical', 'attention', 'info'].includes(raw.sensitiveSeverity)) {
      out.sensitiveSeverity = raw.sensitiveSeverity
    } else {
      warnings.push(`${sourceLabel}: sensitiveSeverity must be critical, attention or info and was ignored`)
    }
  }
  if (raw.testsRequired !== undefined) {
    if (typeof raw.testsRequired === 'boolean') out.testsRequired = raw.testsRequired
    else warnings.push(`${sourceLabel}: testsRequired must be a boolean and was ignored`)
  }
  if (raw.largeDiffLines !== undefined) {
    const value = raw.largeDiffLines
    if (Number.isFinite(value) && value > 0 && value <= 100000) out.largeDiffLines = Math.floor(value)
    else warnings.push(`${sourceLabel}: largeDiffLines must be a positive number up to 100000 and was ignored`)
  }
  return out
}

function parseGlobalOverrides(globalRulesJson, warnings) {
  if (globalRulesJson === undefined || globalRulesJson === null) return {}
  if (typeof globalRulesJson === 'string') {
    const text = globalRulesJson.trim()
    if (!text) return {}
    try {
      const parsed = JSON.parse(text)
      return validateRuleOverrides(parsed, 'global review rules', warnings)
    } catch {
      warnings.push('global review rules JSON is invalid and was ignored')
      return {}
    }
  }
  if (typeof globalRulesJson === 'object' && !Array.isArray(globalRulesJson)) {
    return validateRuleOverrides(globalRulesJson, 'global review rules', warnings)
  }
  warnings.push('global review rules must be a JSON object and were ignored')
  return {}
}

export function clearReviewRulesCache() {
  REVIEW_RULES_CACHE.clear()
}

function cacheRepoReviewConfig(cacheKey, entry) {
  const now = Date.now()
  if (REVIEW_RULES_CACHE.size >= REVIEW_RULES_CACHE_MAX && !REVIEW_RULES_CACHE.has(cacheKey)) {
    for (const [key, value] of REVIEW_RULES_CACHE.entries()) {
      if (value.expiresAt <= now) REVIEW_RULES_CACHE.delete(key)
    }
    while (REVIEW_RULES_CACHE.size >= REVIEW_RULES_CACHE_MAX) {
      const oldest = REVIEW_RULES_CACHE.keys().next().value
      if (oldest === undefined) break
      REVIEW_RULES_CACHE.delete(oldest)
    }
  }
  REVIEW_RULES_CACHE.set(cacheKey, { ...entry, expiresAt: now + REVIEW_RULES_CACHE_TTL_MS })
}

async function fetchRepoReviewConfig(client, { owner, repo, ref, warnings }) {
  if (!client || typeof client.get !== 'function' || !owner || !repo) return null
  const cacheKey = `${owner}/${repo}@${ref || 'HEAD'}`
  if (REVIEW_RULES_CACHE.has(cacheKey)) {
    const cached = REVIEW_RULES_CACHE.get(cacheKey)
    if (cached.expiresAt > Date.now()) {
      for (const warning of cached.warnings) warnings.push(warning)
      return cached.data
    }
    REVIEW_RULES_CACHE.delete(cacheKey)
  }
  const localWarnings = []
  let data = null
  try {
    const path = `/repos/${owner}/${repo}/contents/.github/dsh-review.json`
    const res = await client.get(path, ref ? { query: { ref } } : undefined)
    const file = res && res.data
    const content = file && typeof file.content === 'string'
      ? (file.encoding === 'base64' ? Buffer.from(file.content, 'base64').toString('utf8') : file.content)
      : ''
    if (content.length > MAX_REPO_CONFIG_BYTES) {
      localWarnings.push('.github/dsh-review.json is too large (max 64 KB) and was ignored')
    } else if (content.trim()) {
      try {
        const parsed = JSON.parse(content)
        data = validateRuleOverrides(parsed, '.github/dsh-review.json', localWarnings)
      } catch (err) {
        localWarnings.push(`.github/dsh-review.json could not be parsed (${err && err.message ? err.message : 'invalid JSON'}) and was ignored`)
      }
    }
  } catch (err) {
    const status = err && err.status
    if (status !== 404) {
      localWarnings.push(`.github/dsh-review.json could not be read (${err && err.message ? err.message : 'request failed'}) and was ignored`)
    }
  }
  cacheRepoReviewConfig(cacheKey, { data, warnings: localWarnings })
  for (const warning of localWarnings) warnings.push(warning)
  return data
}

/**
 * Build review rules from three layers, lowest priority first: built-in preset,
 * global JSON overrides, then `.github/dsh-review.json` of the target repository.
 */
export async function loadRepoReviewRules(client, { owner, repo, ref, globalRulesJson, preset = 'default' } = {}) {
  const warnings = []
  let presetName = typeof preset === 'string' && preset.trim() ? preset.trim() : 'default'
  if (!REVIEW_PRESETS[presetName]) {
    warnings.push(`unknown review preset "${presetName}"; using default`)
    presetName = 'default'
  }
  const presetRules = REVIEW_PRESETS[presetName]
  const base = normalizeRules(presetRules)
  const globalOverrides = parseGlobalOverrides(globalRulesJson, warnings)
  const repoOverrides = await fetchRepoReviewConfig(client, { owner, repo, ref, warnings })
  const repoConfig = Boolean(repoOverrides && Object.keys(repoOverrides).length)
  const merged = normalizeRules({
    ...base,
    ...globalOverrides,
    ...(repoOverrides || {}),
  })
  const source = repoConfig
    ? 'repo'
    : Object.keys(globalOverrides).length
      ? 'global'
      : presetName !== 'default'
        ? 'preset'
        : 'default'
  return {
    rules: merged,
    preset: presetName,
    source,
    repoConfig,
    warnings,
  }
}

/**
 * Deterministic checklist for the review result. Each rule maps to pass/warn/fail and
 * the detail from the finding, so the UI can render progress without guessing.
 */
export function buildChecklist({ findings = [], rules } = {}) {
  const r = normalizeRules(rules)
  const byArea = new Map()
  for (const finding of findings) {
    if (finding && finding.area && !byArea.has(finding.area)) byArea.set(finding.area, finding)
  }
  const fromArea = (id, label, area, passDetail) => {
    const finding = byArea.get(area)
    if (!finding) return { id, label, status: 'pass', detail: passDetail }
    const status = finding.level === 'critical' ? 'fail' : finding.level === 'attention' ? 'warn' : 'pass'
    return { id, label, status, detail: finding.detail || '' }
  }
  const checklist = [
    fromArea('sensitive-paths', 'Sensitive paths', 'sensitive-paths', 'No sensitive paths changed'),
    fromArea('attention-paths', 'Infrastructure and internal documents', 'attention-paths', 'No infrastructure or internal documents changed'),
    fromArea('migrations', 'Database migrations', 'migration', 'No database migrations changed'),
    r.testsRequired
      ? fromArea('tests', 'Tests accompany source changes', 'tests', 'Source changes are covered by tests or no source changed')
      : { id: 'tests', label: 'Tests accompany source changes', status: 'pass', detail: 'Tests rule is disabled for this profile' },
    fromArea('size', 'Diff size', 'size', `Within the ${r.largeDiffLines} changed-line threshold`),
  ]
  return checklist
}

function escapeLiteral(ch) {
  return ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
}

/** Translate one glob into a regular expression. `**` crosses directories, `*` does not. */
export function globToRegExp(pattern) {
  const text = String(pattern || '').trim()
  const anchored = text.includes('/')
  const prefix = anchored ? '^' : '^(?:.*/)?'
  let source = prefix
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index]
    if (ch === '*') {
      if (text[index + 1] === '*') {
        // `**/` matches any depth including none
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

/** Whether a repository path matches any of the globs. */
export function matchesAnyGlob(path, patterns = []) {
  const value = String(path || '')
  return patterns.some((pattern) => globToRegExp(pattern).test(value))
}

/** Normalize a caller-supplied rule set over the defaults. */
export function normalizeRules(rules) {
  const merged = { ...DEFAULT_RULES, ...(rules && typeof rules === 'object' ? rules : {}) }
  for (const key of ['sensitivePaths', 'attentionPaths', 'migrationPaths', 'sourcePatterns', 'testPatterns']) {
    if (!Array.isArray(merged[key])) merged[key] = DEFAULT_RULES[key]
  }
  if (!['critical', 'attention', 'info'].includes(merged.sensitiveSeverity)) {
    merged.sensitiveSeverity = DEFAULT_RULES.sensitiveSeverity
  }
  if (!Number.isFinite(merged.largeDiffLines) || merged.largeDiffLines <= 0) {
    merged.largeDiffLines = DEFAULT_RULES.largeDiffLines
  }
  return merged
}

/** Top-level areas touched by a diff, used for a one-line summary. */
export function areasFor(files = []) {
  const areas = new Set()
  for (const file of files) {
    const parts = String(file.filename || file.path || '').split('/')
    areas.add(parts.length > 1 ? parts[0] : (parts[0] || '').replace(/\.[^.]+$/, ''))
  }
  return [...areas].filter(Boolean).sort()
}

/**
 * Findings for one pull request, deterministic and ordered: critical first, then
 * attention, then info, and within a severity by area.
 */
export function analyzePull({ files = [], rules } = {}) {
  const r = normalizeRules(rules)
  const findings = []
  const paths = files.map((f) => f.filename || f.path || '')

  const sensitive = paths.filter((p) => matchesAnyGlob(p, r.sensitivePaths))
  if (sensitive.length) {
    findings.push({ level: r.sensitiveSeverity, area: 'sensitive-paths', detail: `paths that need a human eye: ${sensitive.join(', ')}` })
  }

  const attention = paths.filter((p) => matchesAnyGlob(p, r.attentionPaths))
  if (attention.length) {
    findings.push({ level: 'attention', area: 'attention-paths', detail: `infrastructure or internal documents changed: ${attention.join(', ')}` })
  }

  const migrations = paths.filter((p) => matchesAnyGlob(p, r.migrationPaths))
  if (migrations.length) {
    findings.push({ level: 'attention', area: 'migration', detail: `database migrations touched: ${migrations.join(', ')}` })
  }

  if (r.testsRequired) {
    const sources = paths.filter((p) => matchesAnyGlob(p, r.sourcePatterns))
    const tests = paths.filter((p) => matchesAnyGlob(p, r.testPatterns))
    if (sources.length && !tests.length) {
      findings.push({ level: 'attention', area: 'tests', detail: `${sources.length} source file(s) changed with no test change` })
    }
  }

  const changed = files.reduce((sum, f) => sum + (Number(f.additions) || 0) + (Number(f.deletions) || 0), 0)
  if (changed > r.largeDiffLines) {
    findings.push({ level: 'attention', area: 'size', detail: `large diff: ${changed} changed lines` })
  }
  if (!files.length) findings.push({ level: 'info', area: 'empty', detail: 'no files in the diff' })

  const rank = { critical: 0, attention: 1, info: 2 }
  return findings.sort((a, b) => (rank[a.level] - rank[b.level]) || a.area.localeCompare(b.area))
}

/** Whether the findings and the CI rollup must block a merge. */
export function verdictFor({ findings = [], checkRollup = 'unknown' } = {}) {
  const blocking = findings.filter((f) => f.level === 'critical')
  return blocking.length || checkRollup === 'failure' ? 'needs-changes' : 'success'
}
