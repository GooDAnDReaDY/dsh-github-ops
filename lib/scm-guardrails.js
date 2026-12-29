const SECRET_PATTERNS = [
  { rule: 'secret-github-token', re: /ghp_[A-Za-z0-9]{20,}/g },
  { rule: 'secret-github-pat', re: /github_pat_[A-Za-z0-9_]{20,}/g },
  { rule: 'secret-aws-key', re: /AKIA[0-9A-Z]{16}/g },
  { rule: 'secret-private-key', re: /-----BEGIN (?:RSA|OPENSSH|EC) PRIVATE KEY-----/g },
  { rule: 'secret-openai-key', re: /sk-[a-zA-Z0-9]{20,}/g },
  { rule: 'secret-npm-token', re: /npm_[a-zA-Z0-9]{36}/g },
]

const CONFLICT_RE = /^(<{7}|={7}|>{7})(?:\s|$)/
const CONVENTIONAL_RE = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: .+/
const MAX_FINDINGS = 200
const RECENT_COMMITS = 20

function maskSecret(value) {
  const text = String(value || '')
  if (text.startsWith('-----BEGIN')) return `${text.slice(0, 16)}… [masked]`
  if (text.length <= 8) return '[masked]'
  return `${text.slice(0, 4)}…[masked]`
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

async function run(git, argv, cwd) {
  const answer = await git(argv, { cwd })
  return {
    ok: answer && answer.code === 0,
    stdout: answer && typeof answer.stdout === 'string' ? answer.stdout : '',
    stderr: answer && typeof answer.stderr === 'string' ? answer.stderr : '',
  }
}

function parseAddedLines(diffText) {
  const files = []
  let current = null
  let file = ''
  let lineNumber = 0

  for (const raw of String(diffText || '').split(/\r?\n/)) {
    if (raw.startsWith('+++ ')) {
      const target = raw.slice(4).trim()
      file = target === '/dev/null' ? '' : target.replace(/^b\//, '')
      if (file) {
        current = { file, lines: [] }
        files.push(current)
      } else {
        current = null
      }
      lineNumber = 0
      continue
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw)
    if (hunk) {
      lineNumber = Number(hunk[1])
      continue
    }
    if (!current) continue
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      current.lines.push({ line: lineNumber, text: raw.slice(1) })
      lineNumber += 1
    } else if (raw.startsWith(' ')) {
      lineNumber += 1
    }
  }
  return files
}

export async function auditOutgoingCommits({ git, cwd, maxFileBytes = 5 * 1024 * 1024 } = {}) {
  if (typeof git !== 'function') throw new Error('git runner is required')
  if (!cwd) throw new Error('cwd is required')
  const limitBytes = Number(maxFileBytes) > 0 ? Number(maxFileBytes) : 5 * 1024 * 1024
  const findings = []

  const upstreamAnswer = await run(git, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], cwd)
  let shas = []
  let mode = 'recent'
  let base = ''
  if (upstreamAnswer.ok && upstreamAnswer.stdout.trim()) {
    mode = 'upstream'
    base = upstreamAnswer.stdout.trim()
    const list = await run(git, ['rev-list', `${base}..HEAD`], cwd)
    shas = list.ok ? list.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : []
  } else {
    const list = await run(git, ['rev-list', `--max-count=${RECENT_COMMITS}`, 'HEAD'], cwd)
    shas = list.ok ? list.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : []
  }

  for (const sha of shas) {
    if (findings.length >= MAX_FINDINGS) break
    const meta = await run(git, ['show', '-s', '--format=%H%x00%s', sha], cwd)
    const parts = meta.stdout.split('\u0000')
    const fullSha = (parts[0] || sha).trim()
    const shortSha = fullSha.slice(0, 8)
    const subject = (parts[1] || '').trim()

    if (subject && !CONVENTIONAL_RE.test(subject)) {
      findings.push({
        severity: 'warn',
        rule: 'conventional-commit',
        file: '',
        line: null,
        commit: shortSha,
        detail: `commit message does not follow Conventional Commits: "${subject.slice(0, 80)}"`,
      })
    }

    const diff = await run(git, ['show', '--format=', '--unified=0', '--no-ext-diff', '--no-color', '--diff-filter=ACMR', fullSha], cwd)
    const files = parseAddedLines(diff.stdout)
    const tree = await run(git, ['ls-tree', '-r', '-l', fullSha], cwd)
    const sizes = new Map()
    for (const row of tree.stdout.split(/\r?\n/)) {
      const match = /^\d+ blob\s+([0-9a-f]+)\s+(\d+)\t(.+)$/.exec(row)
      if (match) sizes.set(match[3], Number(match[2]))
    }

    for (const file of files) {
      const size = sizes.get(file.file)
      if (typeof size === 'number' && size > limitBytes) {
        findings.push({
          severity: 'block',
          rule: 'large-file',
          file: file.file,
          line: null,
          commit: shortSha,
          detail: `${formatMiB(size)} exceeds limit ${formatMiB(limitBytes)}`,
        })
      }

      let conflictReported = false
      for (const entry of file.lines) {
        if (!conflictReported && CONFLICT_RE.test(entry.text)) {
          conflictReported = true
          findings.push({
            severity: 'block',
            rule: 'conflict-marker',
            file: file.file,
            line: entry.line,
            commit: shortSha,
            detail: 'merge conflict marker in added line',
          })
        }
        for (const pattern of SECRET_PATTERNS) {
          pattern.re.lastIndex = 0
          const match = pattern.re.exec(entry.text)
          if (!match) continue
          findings.push({
            severity: 'block',
            rule: pattern.rule,
            file: file.file,
            line: entry.line,
            commit: shortSha,
            detail: `possible secret: ${maskSecret(match[0])}`,
          })
          break
        }
        if (findings.length >= MAX_FINDINGS) break
      }
      if (findings.length >= MAX_FINDINGS) break
    }
  }

  const blockingCount = findings.filter((f) => f.severity === 'block').length
  const warningCount = findings.filter((f) => f.severity === 'warn').length
  return {
    ok: blockingCount === 0,
    blockingCount,
    warningCount,
    findings,
    range: { mode, base, commitCount: shas.length },
  }
}

export { SECRET_PATTERNS, CONFLICT_RE, maskSecret }
