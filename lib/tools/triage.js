// Triage external GitHub issues into the local Gitea project registry.
//
// Reads public GitHub issues, identifies whether they have already been triaged
// into Gitea, drafts canonical issues conforming to the project standard, and optionally
// creates missing issues when sync: true and confirm: true are supplied.

import { resolveAccess } from '../auth.js'

export async function resolveGiteaToken(explicitToken, { credentials, tokenEnv = 'GITEA_TOKEN', tokenSource = 'auto', env = process.env, runGh, runFile } = {}) {
  if (explicitToken) return String(explicitToken)
  const access = await resolveAccess({ credentials, tokenEnv, tokenSource, env, runGh, runFile })
  return access.value || ''
}

const TRIAGE_STRINGS = {
  en: {
    sec1: '### 1. Source and Context',
    incoming: (owner, repo, num, url) => `Incoming external issue: [${owner}/${repo}#${num}](${url})`,
    author: (login) => `Author: @${login}`,
    created: (date) => `Created: ${date}`,
    sec2: '### 2. Problem Description',
    noDesc: 'No description provided.',
    sec3: '### 3. What Needs to Be Done',
    step1: '- Analyze incoming signal from external GitHub repository.',
    step2: '- Determine applicability in local Gitea project.',
    step3: '- Implement solution or prepare justified response.',
    sec4: '### 4. Acceptance Criteria',
    crit1: '- Solution tested upon integration.',
    crit2: '- Original source referenced and closed upon release.',
  },
  zh: {
    sec1: '### 1. 来源与上下文',
    incoming: (owner, repo, num, url) => `外部引入 issue: [${owner}/${repo}#${num}](${url})`,
    author: (login) => `作者: @${login}`,
    created: (date) => `创建于: ${date}`,
    sec2: '### 2. 问题描述',
    noDesc: '未提供描述。',
    sec3: '### 3. 需要完成的工作',
    step1: '- 分析外部 GitHub 仓库传入的信号。',
    step2: '- 评估在本地 Gitea 项目中的适用性。',
    step3: '- 实现解决方案或提供合理解释。',
    sec4: '### 4. 验收标准',
    crit1: '- 方案在集成时经过充分测试。',
    crit2: '- 发布后关联并关闭原始外部 issue。',
  },
  ru: {
    sec1: '### 1. Источник и контекст',
    incoming: (owner, repo, num, url) => `Входящая внешняя issue: [${owner}/${repo}#${num}](${url})`,
    author: (login) => `Автор: @${login}`,
    created: (date) => `Создана: ${date}`,
    sec2: '### 2. Описание проблемы',
    noDesc: 'Описание отсутствует.',
    sec3: '### 3. Что должно быть сделано',
    step1: '- Проанализировать входящий сигнал из внешнего GitHub-репозитория.',
    step2: '- Определить применимость в локальном проекте Gitea.',
    step3: '- Реализовать решение или сформировать обоснованный ответ.',
    sec4: '### 4. Критерии приёмки',
    crit1: '- Решение протестировано при внедрении.',
    crit2: '- Первоисточник связан и закрыт после релиза.',
  },
}

export function normalizeTriageLocale(loc) {
  const s = String(loc || '').toLowerCase().trim()
  if (s.startsWith('ru')) return 'ru'
  if (s.startsWith('zh')) return 'zh'
  return 'en'
}

export function formatGiteaDraft({ owner, repo, issue, locale = 'en' }) {
  const t = TRIAGE_STRINGS[normalizeTriageLocale(locale)]
  const isBug = (issue.labels || []).some((l) => {
    const name = (typeof l === 'string' ? l : l.name || '').toLowerCase()
    return name.includes('bug') || name.includes('fix') || name.includes('error')
  })
  const isHigh = (issue.labels || []).some((l) => {
    const name = (typeof l === 'string' ? l : l.name || '').toLowerCase()
    return name.includes('critical') || name.includes('urgent') || name.includes('security')
  })

  const priorityPrefix = isHigh ? 'H:' : 'M:'
  const priorityLabel = isHigh ? 'priority/high' : 'priority/medium'
  const typeLabel = isBug ? 'type/bug' : 'type/feature'
  const typeStr = isBug ? 'fix' : 'feat'

  const title = `${priorityPrefix} ${typeStr}(ext): ${issue.title} (GH#${issue.number})`

  const body = [
    t.sec1,
    t.incoming(owner, repo, issue.number, issue.html_url),
    t.author((issue.user && issue.user.login) || 'unknown'),
    t.created(issue.created_at || 'unknown'),
    '',
    t.sec2,
    issue.body ? issue.body.trim() : t.noDesc,
    '',
    t.sec3,
    t.step1,
    t.step2,
    t.step3,
    '',
    t.sec4,
    t.crit1,
    t.crit2,
  ].join('\n')

  return {
    title,
    body,
    labels: [priorityLabel, typeLabel, 'status/confirmed'],
  }
}

export function isAlreadyTriaged(ghIssue, giteaIssues, { owner, repo }) {
  const ghNumber = Number(ghIssue.number)
  const ghUrl = `github.com/${owner}/${repo}/issues/${ghNumber}`
  const ghMarker = `GH#${ghNumber}`
  const ghTag = `[GH-${ghNumber}]`
  const ghAlt = `(GH#${ghNumber})`

  for (const gi of giteaIssues) {
    const title = gi.title || ''
    const body = gi.body || ''
    if (
      body.includes(ghUrl) ||
      title.includes(ghMarker) ||
      title.includes(ghTag) ||
      title.includes(ghAlt) ||
      body.includes(ghMarker) ||
      body.includes(ghTag)
    ) {
      return { triaged: true, giteaIssueNumber: gi.number, giteaIssueUrl: gi.html_url }
    }
  }
  return { triaged: false, giteaIssueNumber: null, giteaIssueUrl: null }
}

export async function triageExternalIssues(client, options = {}, deps = {}) {
  const {
    repository = '',
    giteaOwner = '',
    giteaRepo = '',
    state = 'open',
    limit = 20,
    sync = false,
    confirm = false,
    giteaBaseUrl = '',
    giteaToken = '',
  } = options
  const { fetchFn = globalThis.fetch, giteaClient = null } = deps

  if (!repository || !repository.includes('/')) {
    throw new Error('repository must be in "owner/repo" format')
  }
  const [owner, repo] = repository.split('/')
  const targetGiteaRepo = giteaRepo || repo

  if (sync && confirm !== true) {
    throw new Error('confirm: true is required when sync is true to create issues in Gitea')
  }
if (!giteaOwner || !giteaBaseUrl) throw new Error('giteaOwner and giteaBaseUrl are required')

  const cappedLimit = Math.max(1, Math.min(Number(limit) || 20, 50))

  // 1. Fetch GitHub issues
  const { data: rawIssues } = await client.get(`/repos/${owner}/${repo}/issues`, {
    query: { state, per_page: cappedLimit, sort: 'created', direction: 'desc' },
  })
  const ghIssues = (Array.isArray(rawIssues) ? rawIssues : [])
    .filter((i) => !i.pull_request)
    .slice(0, cappedLimit)

  // 2. Fetch Gitea issues
  let giteaIssues = []
  const token = giteaToken
    ? String(giteaToken)
    : await resolveGiteaToken('', {
      credentials: deps.credentials,
      tokenEnv: options.giteaTokenEnv,
      tokenSource: options.giteaTokenSource,
      env: deps.env,
      runGh: deps.runGh,
    })

  if (giteaClient && typeof giteaClient.getIssues === 'function') {
    giteaIssues = await giteaClient.getIssues({ owner: giteaOwner, repo: targetGiteaRepo })
  } else if (typeof fetchFn === 'function') {
    try {
      const giteaUrl = `${giteaBaseUrl.replace(/\/$/, '')}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues?state=all&limit=100`
      const headers = { accept: 'application/json' }
      if (token) headers.authorization = `token ${token}`
      const res = await fetchFn(giteaUrl, { headers })
      if (res.ok) {
        giteaIssues = await res.json()
      }
    } catch {
      giteaIssues = []
    }
  }

  // 3. Process each issue
  const items = []
  for (const ghIssue of ghIssues) {
    const match = isAlreadyTriaged(ghIssue, giteaIssues, { owner, repo })
    const draft = formatGiteaDraft({ owner, repo, issue: ghIssue, locale: options.locale })

    let synced = false
    let createdIssue = null

    if (!match.triaged && sync && confirm) {
      if (giteaClient && typeof giteaClient.createIssue === 'function') {
        createdIssue = await giteaClient.createIssue({
          owner: giteaOwner,
          repo: targetGiteaRepo,
          draft,
        })
        synced = true
      } else if (typeof fetchFn === 'function') {
        try {
          const postUrl = `${giteaBaseUrl.replace(/\/$/, '')}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues`
          const headers = {
            'content-type': 'application/json',
            accept: 'application/json',
          }
          if (token) headers.authorization = `token ${token}`
          const postRes = await fetchFn(postUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              title: draft.title,
              body: draft.body,
            }),
          })
          if (postRes.ok) {
            createdIssue = await postRes.json()
            synced = true
          }
        } catch (err) {
          createdIssue = { error: String((err && err.message) || err) }
        }
      }
    }

    items.push({
      githubIssueNumber: ghIssue.number,
      title: ghIssue.title,
      htmlUrl: ghIssue.html_url,
      state: ghIssue.state,
      alreadyTriaged: match.triaged,
      giteaIssueNumber: match.giteaIssueNumber || (createdIssue && createdIssue.number) || null,
      giteaIssueUrl: match.giteaIssueUrl || (createdIssue && createdIssue.html_url) || null,
      draft,
      synced,
      createdIssue,
    })
  }

  return {
    repository: `${owner}/${repo}`,
    giteaRepository: `${giteaOwner}/${targetGiteaRepo}`,
    totalExternalIssues: items.length,
    triagedCount: items.filter((i) => i.alreadyTriaged).length,
    pendingCount: items.filter((i) => !i.alreadyTriaged).length,
    syncedCount: items.filter((i) => i.synced).length,
    items,
  }
}


export async function syncIssueMirror(client, options = {}, deps = {}) {
  const {
    repository = '',
    githubIssueNumber,
    giteaOwner = '',
    giteaRepo = '',
    giteaIssueNumber,
    direction = 'both',
    syncState = true,
    confirm = false,
    giteaBaseUrl = '',
    giteaToken = '',
  } = options
  const { fetchFn = globalThis.fetch } = deps

  if (!repository || !repository.includes('/')) {
    throw new Error('repository must be in "owner/repo" format')
  }
  const [owner, repo] = repository.split('/')
  const targetGiteaRepo = giteaRepo || repo

  if (!githubIssueNumber) throw new Error('githubIssueNumber is required')
  if (!giteaIssueNumber) throw new Error('giteaIssueNumber is required')
  if (!giteaOwner || !giteaBaseUrl) throw new Error('giteaOwner and giteaBaseUrl are required')

  const token = giteaToken
    ? String(giteaToken)
    : await resolveGiteaToken('', {
      credentials: deps.credentials,
      tokenEnv: options.giteaTokenEnv,
      tokenSource: options.giteaTokenSource,
      env: deps.env,
      runGh: deps.runGh,
    })

  // 1. Fetch GitHub issue and comments
  const { data: ghIssue } = await client.get(`/repos/${owner}/${repo}/issues/${githubIssueNumber}`)
  const { data: ghCommentsRaw } = await client.get(`/repos/${owner}/${repo}/issues/${githubIssueNumber}/comments`)
  const ghComments = Array.isArray(ghCommentsRaw) ? ghCommentsRaw : []

  // 2. Fetch Gitea issue and comments
  const giteaHeaders = { accept: 'application/json' }
  if (token) giteaHeaders.authorization = `token ${token}`
  const baseGitea = giteaBaseUrl.replace(/\/$/, '')

  const giteaIssueRes = await fetchFn(`${baseGitea}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues/${giteaIssueNumber}`, { headers: giteaHeaders })
  if (!giteaIssueRes.ok) throw new Error(`Failed to fetch Gitea issue #${giteaIssueNumber}: status ${giteaIssueRes.status}`)
  const giteaIssue = await giteaIssueRes.json()

  const giteaCommentsRes = await fetchFn(`${baseGitea}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues/${giteaIssueNumber}/comments`, { headers: giteaHeaders })
  const giteaComments = giteaCommentsRes.ok ? (await giteaCommentsRes.json()) : []

  // 3. Determine state sync action
  let stateAction = null
  if (syncState) {
    if (ghIssue.state === 'closed' && giteaIssue.state === 'open') {
      stateAction = 'close_gitea'
    } else if (giteaIssue.state === 'closed' && ghIssue.state === 'open') {
      stateAction = 'close_github'
    }
  }

  // 4. Find comments to sync (prevent cycles using markers)
  const pendingGiteaToGithub = []
  if (direction === 'both' || direction === 'gitea_to_github') {
    for (const gc of giteaComments) {
      if (!gc.body || gc.body.includes('synced-from: github#')) continue
      const marker = `synced-from: gitea#${gc.id}`
      const alreadyOnGh = ghComments.some((ghc) => ghc.body && ghc.body.includes(marker))
      if (!alreadyOnGh) {
        pendingGiteaToGithub.push({
          id: gc.id,
          author: gc.user?.login || 'user',
          body: gc.body,
        })
      }
    }
  }

  const pendingGithubToGitea = []
  if (direction === 'both' || direction === 'github_to_gitea') {
    for (const ghc of ghComments) {
      if (!ghc.body || ghc.body.includes('synced-from: gitea#')) continue
      const marker = `synced-from: github#${ghc.id}`
      const alreadyOnGitea = giteaComments.some((gc) => gc.body && gc.body.includes(marker))
      if (!alreadyOnGitea) {
        pendingGithubToGitea.push({
          id: ghc.id,
          author: ghc.user?.login || 'user',
          body: ghc.body,
        })
      }
    }
  }

  // If dryRun (confirm !== true)
  if (confirm !== true) {
    return {
      dryRun: true,
      refused: 'confirm: true is required to execute issue synchronization',
      repository: `${owner}/${repo}#${githubIssueNumber}`,
      giteaRepository: `${giteaOwner}/${targetGiteaRepo}#${giteaIssueNumber}`,
      githubState: ghIssue.state,
      giteaState: giteaIssue.state,
      stateAction,
      pendingGiteaToGithubCount: pendingGiteaToGithub.length,
      pendingGithubToGiteaCount: pendingGithubToGitea.length,
      pendingGiteaToGithub,
      pendingGithubToGitea,
    }
  }

  // 5. Execute sync
  let syncedGiteaToGithub = 0
  for (const gc of pendingGiteaToGithub) {
    const body = `${gc.body}\n\n<!-- synced-from: gitea#${gc.id} by @${gc.author} -->`
    await client.post(`/repos/${owner}/${repo}/issues/${githubIssueNumber}/comments`, { body })
    syncedGiteaToGithub += 1
  }

  let syncedGithubToGitea = 0
  for (const ghc of pendingGithubToGitea) {
    const body = `${ghc.body}\n\n<!-- synced-from: github#${ghc.id} by @${ghc.author} -->`
    await fetchFn(`${baseGitea}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues/${giteaIssueNumber}/comments`, {
      method: 'POST',
      headers: { ...giteaHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ body }),
    })
    syncedGithubToGitea += 1
  }

  let stateSynced = false
  if (stateAction === 'close_github') {
    await client.patch(`/repos/${owner}/${repo}/issues/${githubIssueNumber}`, { state: 'closed' })
    stateSynced = true
  } else if (stateAction === 'close_gitea') {
    await fetchFn(`${baseGitea}/api/v1/repos/${giteaOwner}/${targetGiteaRepo}/issues/${giteaIssueNumber}`, {
      method: 'PATCH',
      headers: { ...giteaHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ state: 'closed' }),
    })
    stateSynced = true
  }

  return {
    success: true,
    repository: `${owner}/${repo}#${githubIssueNumber}`,
    giteaRepository: `${giteaOwner}/${targetGiteaRepo}#${giteaIssueNumber}`,
    syncedGiteaToGithub,
    syncedGithubToGitea,
    stateAction,
    stateSynced,
  }
}
