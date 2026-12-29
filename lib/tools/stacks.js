// Stacked pull requests: detect dependency chains, keep stack navigation in
// descriptions inside HTML markers, and retarget children after a parent merges.

const MARKER_RE = /<!-- dsh-stack:start -->[\s\S]*?<!-- dsh-stack:end -->/
const ROOT_BASES = new Set(['main', 'master'])

function ensureRepo({ owner, repo }) {
  if (!owner || !repo) {
    throw new Error('owner and repo are required (pass "repository": "owner/repo" or set defaults in settings)')
  }
}

function positiveInt(value, label) {
  const number = Number(value)
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer`)
  return number
}

function normalizeStackPr(data) {
  return {
    number: Number(data.number),
    title: data.title || '',
    state: String(data.state || 'open').toLowerCase(),
    draft: Boolean(data.draft),
    head: (data.head && data.head.ref) || data.headRefName || '',
    base: (data.base && data.base.ref) || data.baseRefName || '',
    url: data.html_url || data.url || '',
  }
}

async function fetchOpenPulls(client, { owner, repo }) {
  const prs = []
  for (let page = 1; page <= 10; page += 1) {
    const { data } = await client.get(`/repos/${owner}/${repo}/pulls`, {
      query: { state: 'open', per_page: 100, page },
    })
    if (!Array.isArray(data) || data.length === 0) break
    prs.push(...data.map(normalizeStackPr))
    if (data.length < 100) break
  }
  return prs
}

function publicPr(pr) {
  return {
    number: pr.number,
    title: pr.title,
    state: pr.state,
    draft: pr.draft,
    head: pr.head,
    base: pr.base,
    url: pr.url,
  }
}

export async function detectPrStacks(client, { owner, repo }) {
  ensureRepo({ owner, repo })
  const prs = await fetchOpenPulls(client, { owner, repo })
  const byHead = new Map()
  for (const pr of prs) {
    if (pr.head && !byHead.has(pr.head)) byHead.set(pr.head, pr)
  }
  const children = new Map(prs.map((pr) => [pr.number, []]))
  const parentOf = new Map()
  for (const pr of prs) {
    const upstream = byHead.get(pr.base)
    if (upstream) {
      parentOf.set(pr.number, upstream)
      children.get(upstream.number).push(pr)
    } else if (ROOT_BASES.has(pr.base)) {
      parentOf.set(pr.number, null)
    } else {
      parentOf.set(pr.number, undefined)
    }
  }

  const cycleNumbers = new Set()
  const cycles = []
  const seenCycles = new Set()
  for (const pr of prs) {
    let current = pr
    const path = []
    const index = new Map()
    while (current && parentOf.get(current.number) && !cycleNumbers.has(current.number)) {
      if (index.has(current.number)) {
        const cycle = path.slice(index.get(current.number))
        const key = cycle.map((item) => item.number).sort((a, b) => a - b).join(',')
        if (!seenCycles.has(key)) {
          seenCycles.add(key)
          cycles.push({
            numbers: cycle.map((item) => item.number),
            branches: cycle.map((item) => item.head),
          })
          for (const item of cycle) cycleNumbers.add(item.number)
        }
        break
      }
      index.set(current.number, path.length)
      path.push(current)
      current = parentOf.get(current.number)
    }
  }

  const roots = prs
    .filter((pr) => parentOf.get(pr.number) === null && !cycleNumbers.has(pr.number))
    .sort((a, b) => a.number - b.number)
  const visited = new Set()
  const stacks = []
  for (const root of roots) {
    if (visited.has(root.number)) continue
    const ordered = []
    const chains = []
    const walk = (pr, path) => {
      if (!pr || visited.has(pr.number) || cycleNumbers.has(pr.number)) return
      visited.add(pr.number)
      ordered.push(pr)
      const next = (children.get(pr.number) || [])
        .filter((child) => !cycleNumbers.has(child.number))
        .sort((a, b) => a.number - b.number)
      if (!next.length) {
        chains.push([...path, pr].map((item) => item.number))
        return
      }
      for (const child of next) walk(child, [...path, pr])
    }
    walk(root, [])
    stacks.push({
      root: root.number,
      rootBranch: root.head,
      base: root.base,
      numbers: ordered.map((pr) => pr.number),
      chains,
      prs: ordered.map(publicPr),
    })
  }

  const orphans = prs
    .filter((pr) => !cycleNumbers.has(pr.number) && !visited.has(pr.number))
    .sort((a, b) => a.number - b.number)
    .map((pr) => {
      const parent = parentOf.get(pr.number)
      return {
        ...publicPr(pr),
        reason: parent === undefined
          ? `base branch "${pr.base}" has no open parent PR`
          : `parent PR #${parent.number} is not reachable from a root PR`,
      }
    })

  return {
    count: stacks.length,
    stacks,
    cycles,
    orphans,
    pullCount: prs.length,
  }
}

function buildStackBlock(stack, currentNumber) {
  const lines = ['<!-- dsh-stack:start -->', '### Stack', '']
  for (const item of stack.prs) {
    const status = item.draft ? 'draft' : (item.state || 'open')
    const mark = item.number === currentNumber ? ' 👈' : ''
    lines.push(`- #${item.number} [${status}] ${item.title} (${item.head} → ${item.base})${mark}`)
  }
  lines.push('<!-- dsh-stack:end -->')
  return lines.join('\n')
}

function replaceStackBlock(body, block) {
  const text = typeof body === 'string' ? body : ''
  if (MARKER_RE.test(text)) return text.replace(MARKER_RE, () => block)
  const trimmed = text.replace(/\s+$/, '')
  return trimmed ? `${trimmed}\n\n${block}` : block
}

function lineDiff(number, before, after) {
  if (before === after) return ''
  const a = before.split('\n')
  const b = after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1
    endB -= 1
  }
  return [
    `--- PR #${number}`,
    ...a.slice(start, endA).map((line) => `- ${line}`),
    ...b.slice(start, endB).map((line) => `+ ${line}`),
  ].join('\n')
}

export async function syncStackDescriptions(client, {
  owner, repo, stackRootNumber, dryRun = true, confirm = false,
}) {
  ensureRepo({ owner, repo })
  const rootNumber = positiveInt(stackRootNumber, 'stackRootNumber')
  const preview = dryRun !== false
  if (!preview && confirm !== true) {
    throw new Error('refusing to sync stack descriptions without confirm: true')
  }
  const detected = await detectPrStacks(client, { owner, repo })
  const stack = detected.stacks.find((item) => item.root === rootNumber)
  if (!stack) throw new Error(`stack root PR #${rootNumber} was not found among open stack roots`)

  const updates = []
  for (const item of stack.prs) {
    const { data } = await client.get(`/repos/${owner}/${repo}/pulls/${item.number}`)
    const before = (data && typeof data.body === 'string') ? data.body : ''
    const block = buildStackBlock(stack, item.number)
    const after = replaceStackBlock(before, block)
    updates.push({
      number: item.number,
      title: item.title,
      changed: after !== before,
      before,
      after,
      diff: lineDiff(item.number, before, after),
    })
  }

  const toUpdate = updates.filter((item) => item.changed)
  const updated = []
  if (!preview) {
    for (const item of toUpdate) {
      await client.patch(`/repos/${owner}/${repo}/pulls/${item.number}`, { body: item.after })
      updated.push(item.number)
    }
  }
  return {
    dryRun: preview,
    rootNumber,
    numbers: stack.numbers,
    changedCount: toUpdate.length,
    updated,
    updates,
  }
}

export async function retargetStackChild(client, { owner, repo, number, newBase, confirm = false }) {
  ensureRepo({ owner, repo })
  const prNumber = positiveInt(number, 'number')
  const base = String(newBase || '').trim()
  if (!base || /[\x00-\x1f\s]/.test(base) || base.startsWith('-') || base.includes('..')) {
    throw new Error('newBase must be a non-empty branch name without whitespace or ".."')
  }
  if (confirm !== true) throw new Error('refusing to retarget a pull request without confirm: true')
  const { data } = await client.patch(`/repos/${owner}/${repo}/pulls/${prNumber}`, { base })
  return {
    ok: true,
    retargeted: true,
    number: prNumber,
    base: (data && data.base && data.base.ref) || base,
  }
}
