// HTTP routes the plugin's own user surfaces read.
//
// Three read-only endpoints, each behind the same rules: GET only, a local or same-origin
// caller only, and no access value anywhere in the payload. They live here so the host half
// stays a composition: the card, the Source Control tab and the sidebar panel each need one
// endpoint, and none of them needs a tool.

import { existsSync, statSync, readFileSync } from 'node:fs'
import { join as joinPath } from 'node:path'

import { statusPayload, isTrustedRequest, isTrustedWriteRequest, getRejectionStatus, getWriteRejectionStatus, sendJson } from './status.js'
import { PROJECTS_SCOPE_HINT } from './token-audit.js'
import { listProjects, getProjectItems } from './tools/projects.js'
import { buildAction, validateCwd, validateStashRef, resolveConflictFile } from './scm-write.js'
import { parseStatus, parseBranches, parseStashes, parseWorktrees, parseSubmodules, parseCount, scmPayload, mergeStateFrom, hasConflicts, parseConflictBlocks, parseDiffHunks, parseGitGraph, parseBisectLog, parseReflog } from './scm.js'
import { auditOutgoingCommits } from './scm-guardrails.js'
import { SseEventManager } from './events.js'
import { encodeRepoPath } from './github.js'
import { listIssues } from './tools/issues.js'
import { listMilestones } from './tools/milestones.js'
import { listRuns, diagnoseRun, analyzeWorkflowHealth, listActionCaches } from './tools/actions.js'
import { listRunArtifacts } from './tools/artifacts.js'
import { detectPrStacks } from './tools/stacks.js'
import { suggestReviewers } from './tools/codeowners.js'
import { listNotifications as listInboxNotifications, markNotificationRead, muteNotificationThread } from './tools/notifications.js'
import { listSecurityAlerts, buildRemediationPlan } from './tools/security.js'
import { generateChangelog } from './tools/changelog.js'
import { listNotifications, repoTreeView } from './tools/panel-data.js'
import { mirrorStatus, syncMirror } from './tools/mirror.js'
import { matrixStatus } from './tools/matrix.js'
import { auditOrgHygiene } from './tools/hygiene.js'
import { listReviewThreads, replyReviewThread, resolveReviewThread, applySuggestion, auditCommitSignatures } from './tools/pulls.js'
import { getPrPreviewUrls } from './tools/deployments.js'
import { createGist } from './tools/gists.js'
import { analyzePull, buildChecklist, loadRepoReviewRules } from './review-rules.js'

/** Where the settings card reads the access status from. */
export const STATUS_PATH = '/dsh-github-ops/status'

/** Where the Source Control tab reads the working copy from. */
export const SCM_PATH = '/dsh-github-ops/scm'

/** Where the sidebar panel reads its data from (read-only). */
export const PANEL_PATH = '/dsh-github-ops/panel'

/** Where mirror inspection and sync are handled. */
export const MIRROR_PATH = '/dsh-github-ops/mirror'

/** Where organization matrix status is read. */
export const MATRIX_PATH = '/dsh-github-ops/matrix'

/** Where Git commit graph is read. */
export const GRAPH_PATH = '/dsh-github-ops/graph'

/** Where real-time CI and PR events are streamed via SSE. */
export const EVENTS_PATH = '/dsh-github-ops/events'

/** Where inline PR review workspace reads diff and posts line reviews. */
export const PR_REVIEW_PATH = '/dsh-github-ops/pr-review'

/** Where the panel creates secret Gists for Share as Gist. */
export const GIST_PATH = '/dsh-github-ops/gist'

/** Where the Inbox marks notification threads read or mutes them. */
export const NOTIFICATIONS_PATH = '/dsh-github-ops/notifications'

/**
 * Register the three routes.
 *
 * @param ctx - the cordis context
 * @param deps - resolveToken, client, liveConfig, describeError, makeGitRunner and cacheStats,
 *               injected so this module stays free of the host's own composition.
 */
function safeCwd(ctx) {
  try {
    return (typeof ctx?.cwd === 'string' && ctx.cwd) || process.cwd()
  } catch {
    return process.cwd()
  }
}

export function registerRoutes(ctx, deps = {}) {
  const {
    resolveToken = async () => ({ value: '', source: '', guidance: '' }),
    client = async () => null,
    liveConfig = () => ({}),
    describeError = (e) => String((e && e.message) || e),
    makeGitRunner = () => () => ({ code: 1, stdout: '', stderr: 'git not available' }),
    cacheStats = () => null,
    reviewRules = () => undefined,
    profileStatuses = async () => null,
    resolveProfileToken = null,
  } = deps

  const resolveConnection = deps.resolveConnection || (() => {
    try {
      if (ctx && typeof ctx.get === 'function') {
        const c = ctx.get('connection')
        if (c) return c
      }
    } catch (err) { void err; /* ignore */ }
    try {
      if (ctx && ctx.connection) return ctx.connection
    } catch (err) { void err; /* ignore */ }
    try {
      const c = Reflect.get(ctx, 'connection')
      if (c) return c
    } catch (err) { void err; /* ignore */ }
    return undefined
  })
  const routeOptions = () => ({ get connection() { return resolveConnection() } })

  // The card reads the access status from here instead of from a tool result: the model has
  // no business holding the access value, and the payload describes this machine's account,
  // so only a local or same-origin caller is answered.
  ctx.inject(['webServer'], (wctx) => {
    try {
      const register = () => wctx.webServer.register({
        kind: 'exact',
        path: STATUS_PATH,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          if (!isTrustedRequest(req, routeOptions())) {
            const status = getRejectionStatus(req, routeOptions()) || 403
            return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
          }
          let profileInfo = null
          try {
            profileInfo = typeof profileStatuses === 'function' ? await profileStatuses() : null
          } catch (err) { void err; profileInfo = null }
          const activeProfile = (profileInfo && profileInfo.activeProfile) || 'default'
          const access = typeof resolveProfileToken === 'function'
            ? await resolveProfileToken(activeProfile)
            : await resolveToken()
          let identity = null
          let rateLimit = null
          let scopes = ''
          let error = ''
          if (access.value) {
            try {
              const github = await client(activeProfile)
              const answer = await github.get('/user')
              identity = answer.data
              rateLimit = answer.rateLimit
              scopes = typeof github.lastScopes === 'function' ? github.lastScopes() : ''
            } catch (err) {
              error = describeError(err)
            }
          }
          sendJson(res, 200, statusPayload({
            access,
            identity,
            rateLimit,
            scopes,
            cache: typeof cacheStats === 'function' ? cacheStats() : null,
            profiles: profileInfo && profileInfo.profiles,
            activeProfile,
            interceptLinks: liveConfig().interceptLinks === true,
            showPrBar: liveConfig().showPrBar !== false,
            showWorktreeButton: liveConfig().showWorktreeButton !== false,
            showProjectsTab: liveConfig().showProjectsTab !== false,
            showActionsHealth: liveConfig().showActionsHealth !== false,
            showSecurityFixButton: liveConfig().showSecurityFixButton !== false,
            showHygieneMode: liveConfig().showHygieneMode !== false,
            showAutoMergeBadge: liveConfig().showAutoMergeBadge !== false,
            showReviewChecklist: liveConfig().showReviewChecklist !== false,
            showShareGistButton: liveConfig().showShareGistButton !== false,
            showRunArtifacts: liveConfig().showRunArtifacts !== false,
            showPrStack: liveConfig().showPrStack !== false,
            showProfileSelector: liveConfig().showProfileSelector !== false,
            showCodeowners: liveConfig().showCodeowners !== false,
            showInboxActions: liveConfig().showInboxActions !== false,
            prePushGuardrails: liveConfig().prePushGuardrails !== false,
            error,
          }))
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(register, 'dsh-github-ops: status route')
      else register()
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] status route not registered:', err && err.message)
    }
  })

  // The Source Control tab reads the working copy through here: git is called on the session
  // workspace, and only a local caller is answered. Nothing in this route writes.
  ctx.inject(['webServer'], (wctx) => {
    try {
      const register = () => wctx.webServer.register({
        kind: 'exact',
        path: SCM_PATH,
        handler: async (req, res) => {
          try {
          if (req.method !== 'GET' && req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
          if (req.method === 'POST') {
            if (!isTrustedWriteRequest(req, routeOptions())) {
              const status = getWriteRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
          } else {
            if (!isTrustedRequest(req, routeOptions())) {
              const status = getRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
          }
          const git = makeGitRunner()
          const url = new URL(req.url || '/', 'http://localhost')
          const file = url.searchParams.get('file') || ''
          const staged = url.searchParams.get('staged') === '1'

          // The tab may look at another directory than the session workspace; the value is
          // validated, must exist and must be a directory.
          const requested = validateCwd(url.searchParams.get('cwd') || '')
          let cwd = safeCwd(ctx)
          if (requested) {
            if (!existsSync(requested) || !statSync(requested).isDirectory()) {
              return sendJson(res, 400, { error: `not a directory: ${requested}` })
            }
            cwd = requested
          }

          const preflight = url.searchParams.get('preflight') || ''
          if (req.method === 'GET' && preflight) {
            if (preflight !== 'push') return sendJson(res, 400, { error: `unknown preflight: ${preflight.slice(0, 40)}` })
            if (liveConfig().prePushGuardrails === false) {
              return sendJson(res, 200, {
                preflight: 'push',
                ok: true,
                disabled: true,
                blockingCount: 0,
                warningCount: 0,
                findings: [],
                range: { mode: 'disabled', base: '', commitCount: 0 },
              })
            }
            try {
              const report = await auditOutgoingCommits({ git, cwd })
              return sendJson(res, 200, { preflight: 'push', ...report })
            } catch (err) {
              return sendJson(res, 500, { preflight: 'push', ok: false, error: String((err && err.message) || err).slice(0, 300), blockingCount: 0, warningCount: 0, findings: [] })
            }
          }

          if (req.method === 'POST') {
            // A write always comes from a click in the panel. The body names one action; the
            // argv it becomes is built and validated in lib/scm-write.js, and every step is
            // run on its own — never through a shell.
            let body = {}
            try {
              body = await readJsonBody(req)
            } catch (err) {
              return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
            }
            if (body.cwd) {
              try {
                const wanted = validateCwd(body.cwd)
                if (wanted) {
                  if (!existsSync(wanted) || !statSync(wanted).isDirectory()) {
                    return sendJson(res, 400, { ok: false, error: `not a directory: ${wanted}` })
                  }
                  cwd = wanted
                }
              } catch (err) {
                return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
              }
            }
            let built
            try {
              built = buildAction(body.action, body.args || body)
            } catch (err) {
              return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
            }
            if (built.action === 'bisectStart') {
              const cleanAnswer = await git(['status', '--porcelain'], { cwd })
              if (cleanAnswer.code !== 0 || String(cleanAnswer.stdout || '').trim()) {
                return sendJson(res, 200, {
                  ok: false,
                  action: built.action,
                  summary: built.summary,
                  error: 'working tree must be clean before starting git bisect',
                })
              }
            }
            if (built.action === 'resolveConflict') {
              try {
                const actionArgs = body.args || body
                resolveConflictFile({
                  cwd,
                  path: actionArgs.path,
                  choice: actionArgs.choice,
                  blockIndex: actionArgs.blockIndex,
                })
              } catch (err) {
                return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
              }
            }
            let worktreePath = ''
            if (built.action === 'prWorktreeCheckout') {
              const rawPath = String((body.args || body).path || '').trim()
              if (rawPath) {
                const absolute = rawPath.startsWith('/') || /^[A-Za-z]:[\\/]/.test(rawPath)
                worktreePath = absolute ? rawPath : joinPath(cwd, rawPath)
              }
            }
            const steps = []
            for (const argv of built.steps) {
              const answer = await git(argv, { cwd, timeoutMs: 120000, input: built.input })
              steps.push({
                argv,
                code: answer.code,
                stdout: String(answer.stdout || '').slice(0, 4000),
                stderr: String(answer.stderr || '').slice(0, 4000),
              })
              if (answer.code !== 0) {
                const gitDirAnswer = await git(['rev-parse', '--absolute-git-dir'], { cwd })
                const gitDir = gitDirAnswer.code === 0 ? gitDirAnswer.stdout.trim() : joinPath(cwd, '.git')
                const merge = mergeStateFrom({
                  mergeHead: existsSync(joinPath(gitDir, 'MERGE_HEAD')),
                  rebaseDir: existsSync(joinPath(gitDir, 'rebase-merge')) || existsSync(joinPath(gitDir, 'rebase-apply')),
                  cherryPickHead: existsSync(joinPath(gitDir, 'CHERRY_PICK_HEAD')),
                  revertHead: existsSync(joinPath(gitDir, 'REVERT_HEAD')),
                })
                if (merge.inProgress) {
                  return sendJson(res, 200, {
                    ok: false,
                    action: built.action,
                    summary: built.summary,
                    steps,
                    mergeState: merge,
                    hasConflicts: true,
                    error: `${built.action} encountered merge conflicts`,
                  })
                }
                return sendJson(res, 200, { ok: false, action: built.action, summary: built.summary, steps, error: 'git refused the step' })
              }
            }
            return sendJson(res, 200, { ok: true, action: built.action, summary: built.summary, steps, ...(worktreePath ? { worktreePath } : {}) })
          }

          if (file) {
            // a single diff, capped: the tab shows a file at a time
            const args = staged ? ['diff', '--cached', '--', file] : ['diff', '--', file]
            const diff = await git(args, { cwd })
            const text = diff.code === 0 ? diff.stdout : diff.stderr
            let hasConflictsFlag = false
            let conflicts = []
            try {
              const fullFilePath = joinPath(cwd, file)
              if (existsSync(fullFilePath)) {
                const content = readFileSync(fullFilePath, 'utf8')
                if (hasConflicts(content)) {
                  hasConflictsFlag = true
                  conflicts = parseConflictBlocks(content)
                }
              }
            } catch (err) { void err;
              // ignore
            }
            const hunks = diff.code === 0 ? parseDiffHunks(text) : []
            return sendJson(res, 200, {
              file,
              staged,
              diff: String(text || '').slice(0, 200000),
              hunks,
              hasConflicts: hasConflictsFlag,
              conflicts,
            })
          }

          const stash = url.searchParams.get('stash') || ''
          if (stash) {
            let stashRef
            try {
              stashRef = validateStashRef(stash)
            } catch (err) {
              return sendJson(res, 400, { error: String((err && err.message) || err) })
            }
            const diff = await git(['stash', 'show', '-p', stashRef], { cwd })
            const text = diff.code === 0 ? diff.stdout : diff.stderr
            return sendJson(res, 200, { stash: stashRef, diff: String(text || '').slice(0, 200000) })
          }

          const what = url.searchParams.get('what') || ''
          if (what === 'reflog') {
            const rawLimit = Number.parseInt(url.searchParams.get('limit') || '40', 10)
            const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(rawLimit, 100)) : 40
            const answer = await git(['reflog', '--format=%H%x1f%h%x1f%gd%x1f%gs%x1f%cr', '-n', String(limit)], { cwd, timeoutMs: 30000 })
            if (answer.code !== 0) return sendJson(res, 400, { what: 'reflog', cwd, entries: [], limit, error: String(answer.stderr || 'git reflog failed').slice(0, 300) })
            const entries = parseReflog(answer.stdout, limit)
            return sendJson(res, 200, { what: 'reflog', cwd, limit, count: entries.length, entries })
          }

          const branchAnswer = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd })
          if (branchAnswer.code !== 0) {
            return sendJson(res, 200, scmPayload({ cwd, showPrBar: liveConfig().showPrBar !== false, error: 'not a git repository (or no commits yet)' }))
          }
          const branch = branchAnswer.stdout.trim()
          const upstreamAnswer = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { cwd })
          const upstream = upstreamAnswer.code === 0 ? upstreamAnswer.stdout.trim() : ''
          let ahead = null
          let behind = null
          if (upstream) {
            const aheadAnswer = await git(['rev-list', '--count', `${upstream}..HEAD`], { cwd })
            const behindAnswer = await git(['rev-list', '--count', `HEAD..${upstream}`], { cwd })
            ahead = aheadAnswer.code === 0 ? parseCount(aheadAnswer.stdout) : null
            behind = behindAnswer.code === 0 ? parseCount(behindAnswer.stdout) : null
          }
          const [statusAnswer, branchesAnswer, tagsAnswer, stashesAnswer, worktreesAnswer, submodulesAnswer] = await Promise.all([
            git(['status', '--porcelain=v1'], { cwd }),
            git(['branch', '--format=%(refname:short)\t%(HEAD)'], { cwd }),
            git(['tag', '--list'], { cwd }),
            git(['stash', 'list', '--format=%gd\t%gs'], { cwd }),
            git(['worktree', 'list', '--porcelain'], { cwd }),
            git(['submodule', 'status'], { cwd }),
          ])
          const gitDirAnswer = await git(['rev-parse', '--absolute-git-dir'], { cwd })
          const gitDir = gitDirAnswer.code === 0 ? gitDirAnswer.stdout.trim() : joinPath(cwd, '.git')
          const merge = mergeStateFrom({
            mergeHead: existsSync(joinPath(gitDir, 'MERGE_HEAD')),
            rebaseDir: existsSync(joinPath(gitDir, 'rebase-merge')) || existsSync(joinPath(gitDir, 'rebase-apply')),
            cherryPickHead: existsSync(joinPath(gitDir, 'CHERRY_PICK_HEAD')),
            revertHead: existsSync(joinPath(gitDir, 'REVERT_HEAD')),
          })
          let bisect = parseBisectLog('')
          const bisectLogPath = joinPath(gitDir, 'BISECT_LOG')
          if (existsSync(bisectLogPath)) {
            try {
              const bisectLog = readFileSync(bisectLogPath, 'utf8')
              const startPath = joinPath(gitDir, 'BISECT_START')
              const startBranch = existsSync(startPath) ? String(readFileSync(startPath, 'utf8')).split(/\r?\n/)[0].trim() : ''
              const anchors = parseBisectLog(bisectLog, { startBranch })
              let range = null
              if (anchors.good && anchors.bad) {
                const countAnswer = await git(['rev-list', '--count', `${anchors.good}..${anchors.bad}`], { cwd })
                if (countAnswer.code === 0) range = parseCount(countAnswer.stdout)
              }
              bisect = parseBisectLog(bisectLog, { startBranch, range })
            } catch (err) { void err; /* an unreadable bisect log leaves the state inactive */ }
          }
          sendJson(res, 200, scmPayload({
            cwd,
            branch,
            upstream,
            ahead,
            behind,
            status: parseStatus(statusAnswer.code === 0 ? statusAnswer.stdout : ''),
            branches: parseBranches(branchesAnswer.code === 0 ? branchesAnswer.stdout : ''),
            tags: tagsAnswer.code === 0 ? tagsAnswer.stdout.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 50) : [],
            stashes: parseStashes(stashesAnswer.code === 0 ? stashesAnswer.stdout : ''),
            worktrees: parseWorktrees(worktreesAnswer.code === 0 ? worktreesAnswer.stdout : ''),
            submodules: parseSubmodules(submodulesAnswer.code === 0 ? submodulesAnswer.stdout : ''),
            merge,
            bisect,
            showPrBar: liveConfig().showPrBar !== false,
          }))
          } catch (err) {
            return sendJson(res, 500, { ok: false, error: String((err && err.message) || err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(register, 'dsh-github-ops: scm route')
      else register()
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] scm route not registered:', err && err.message)
    }
  })

  // The sidebar panel reads through here: one read-only endpoint with a `what` switch, so the
  // panel needs a single contract instead of one route per screen. Only a local caller is
  // answered, and nothing here writes.
  ctx.inject(['webServer'], (wctx) => {
    try {
      const register = () => wctx.webServer.register({
        kind: 'exact',
        path: PANEL_PATH,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          if (!isTrustedRequest(req, routeOptions())) {
            const status = getRejectionStatus(req, routeOptions()) || 403
            return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
          }
          const url = new URL(req.url || '/', 'http://localhost')
          const profileName = url.searchParams.get('profile') || ''
          const access = profileName && typeof resolveProfileToken === 'function'
            ? await resolveProfileToken(profileName)
            : await resolveToken()
          if (!access.value) return sendJson(res, 200, { configured: false, guidance: access.guidance })
          const what = url.searchParams.get('what') || 'repos'
          const repoSpec = url.searchParams.get('repo') || ''
          const [repoOwner, repoName] = repoSpec.split('/')
          const ref = url.searchParams.get('ref') || ''
          const path = url.searchParams.get('path') || ''
          const state = url.searchParams.get('state') || 'open'
          const query = url.searchParams.get('q') || ''
          try {
            const github = await client(profileName || undefined)
            if (what === 'repos') {
              if (query) {
                const { data } = await github.get('/search/repositories', { query: { q: query, per_page: 20, sort: 'stars' } })
                return sendJson(res, 200, { configured: true, repos: (data.items || []).map((r) => ({ fullName: r.full_name, private: r.private, pushedAt: r.pushed_at, description: r.description || '', stars: r.stargazers_count })) })
              }
              const { data } = await github.get('/user/repos', { query: { per_page: 50, sort: 'pushed', affiliation: 'owner,collaborator,organization_member' } })
              return sendJson(res, 200, { configured: true, repos: (data || []).filter((r) => !r.archived).map((r) => ({ fullName: r.full_name, private: r.private, pushedAt: r.pushed_at, description: r.description || '', stars: r.stargazers_count })) })
            }
            if (what === 'matrix') {
              const org = url.searchParams.get('org') || repoOwner || liveConfig().owner || ''
              const limit = Number(url.searchParams.get('limit')) || 30
              const result = await matrixStatus(github, { org, limit })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'hygiene') {
              const org = url.searchParams.get('org') || repoOwner || liveConfig().owner || ''
              const limit = Number(url.searchParams.get('limit')) || 30
              const staleBranchDays = Number(url.searchParams.get('staleBranchDays')) || 30
              const checksRaw = url.searchParams.get('checks') || ''
              const checks = checksRaw ? checksRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined
              const ttl = typeof liveConfig().cacheTtlMs === 'number' ? liveConfig().cacheTtlMs : 60000
              const result = await auditOrgHygiene(github, { org, limit, staleBranchDays, checks, cacheTtlMs: ttl })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'projects') {
              const org = url.searchParams.get('org') || ''
              if (!org && (!repoOwner || !repoName)) return sendJson(res, 200, { configured: true, error: 'org or repository is required for projects' })
              try {
                const result = await listProjects(github, { org, owner: repoOwner, repo: repoName, limit: Number(url.searchParams.get('limit')) || 20 })
                return sendJson(res, 200, { configured: true, ...result })
              } catch (err) {
                const message = describeError(err)
                const scopeHint = /scope|permission|not accessible|insufficient/i.test(message) ? PROJECTS_SCOPE_HINT : ''
                return sendJson(res, 200, { configured: true, error: message, ...(scopeHint ? { scopeHint } : {}) })
              }
            }
            if (what === 'project_items') {
              const projectId = url.searchParams.get('projectId') || ''
              const projectNumber = url.searchParams.get('projectNumber') || ''
              const org = url.searchParams.get('org') || ''
              if (!projectId && !projectNumber) return sendJson(res, 200, { configured: true, error: 'projectId or projectNumber is required' })
              if (!projectId && !org && (!repoOwner || !repoName)) return sendJson(res, 200, { configured: true, error: 'owner or org is required for projectNumber' })
              try {
                const result = await getProjectItems(github, {
                  projectId, owner: repoOwner, repo: repoName, org,
                  projectNumber: projectNumber ? Number(projectNumber) : undefined,
                  limit: Number(url.searchParams.get('limit')) || 50,
                  status: url.searchParams.get('status') || undefined,
                })
                return sendJson(res, 200, { configured: true, ...result })
              } catch (err) {
                const message = /scope|permission|not accessible|insufficient/i.test(describeError(err)) ? PROJECTS_SCOPE_HINT : ''
                return sendJson(res, 200, { configured: true, error: describeError(err), ...(message ? { scopeHint: message } : {}) })
              }
            }
            if (what === 'notifications') {
              const reasonsRaw = url.searchParams.get('reasons') || ''
              const result = await listInboxNotifications(github, {
                all: url.searchParams.get('all') === '1' || url.searchParams.get('all') === 'true',
                participating: url.searchParams.get('participating') === '1' || url.searchParams.get('participating') === 'true',
                reasons: reasonsRaw ? reasonsRaw.split(',').map((r) => r.trim()).filter(Boolean) : undefined,
                repo: url.searchParams.get('repoFilter') || undefined,
                limit: Number(url.searchParams.get('limit')) || 50,
              })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (!repoOwner || !repoName) return sendJson(res, 200, { configured: true, error: 'a repository is required for this view' })
            const repo = { owner: repoOwner, repo: repoName }
            if (what === 'tree') {
              const view = await repoTreeView(github, { ...repo, ref, path })
              return sendJson(res, 200, { configured: true, ...view })
            }
            if (what === 'blob') {
              let encodedPath = ''
              try {
                encodedPath = encodeRepoPath(path)
              } catch (err) {
                return sendJson(res, 400, { configured: true, error: (err && err.message) || String(err) })
              }
              const { data } = await github.get(`/repos/${repoOwner}/${repoName}/contents/${encodedPath}`, { query: ref ? { ref } : undefined })
              if (Array.isArray(data)) return sendJson(res, 200, { configured: true, entries: data.map((e) => ({ name: e.name, type: e.type, size: e.size, path: e.path })) })
              const encoded = String((data && data.content) || '').replace(/\n/g, '')
              const text = encoded ? Buffer.from(encoded, 'base64').toString('utf8') : ''
              return sendJson(res, 200, { configured: true, path: data.path, size: data.size, text: text.slice(0, 200000), truncated: text.length > 200000 })
            }
            if (what === 'issues' || what === 'pulls') {
              const result = await listIssues(github, { ...repo, state, limit: 30, kind: what === 'pulls' ? 'pr' : 'issue' })
              return sendJson(res, 200, { configured: true, items: result.issues })
            }
            if (what === 'milestones') {
              const result = await listMilestones(github, { ...repo, state, limit: Number(url.searchParams.get('limit')) || 10 })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'runs') {
              const result = await listRuns(github, { ...repo, limit: 20 })
              return sendJson(res, 200, { configured: true, items: result.runs })
            }
            if (what === 'actions_health') {
              const result = await analyzeWorkflowHealth(github, {
                ...repo,
                workflow: url.searchParams.get('workflow') || undefined,
                branch: url.searchParams.get('branch') || undefined,
                windowRuns: Number(url.searchParams.get('windowRuns')) || 30,
              })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'actions_caches') {
              const result = await listActionCaches(github, {
                ...repo,
                key: url.searchParams.get('key') || undefined,
                ref: url.searchParams.get('ref') || undefined,
                limit: Number(url.searchParams.get('limit')) || 50,
              })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'changelog') {
              const base = url.searchParams.get('base') || undefined
              const head = url.searchParams.get('head') || 'HEAD'
              const result = await generateChangelog(github, { ...repo, base, head })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'security') {
              const severity = url.searchParams.get('severity') || undefined
              const result = await listSecurityAlerts(github, { ...repo, state, severity, limit: 50 })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'security_remediate') {
              const alertType = url.searchParams.get('alertType') || ''
              const alertNumber = Number(url.searchParams.get('alertNumber'))
              if (!alertType || !alertNumber) return sendJson(res, 200, { configured: true, error: 'alertType and alertNumber are required' })
              const result = await buildRemediationPlan(github, { ...repo, alertType, alertNumber })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'diagnose_run') {
              const runId = Number(url.searchParams.get('runId'))
              const jobId = url.searchParams.get('jobId') ? Number(url.searchParams.get('jobId')) : undefined
              const result = await diagnoseRun(github, { ...repo, runId, jobId })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'run_artifacts') {
              const runId = Number(url.searchParams.get('runId'))
              if (!runId) return sendJson(res, 200, { configured: true, error: 'runId is required' })
              const result = await listRunArtifacts(github, {
                ...repo,
                runId,
                limit: Number(url.searchParams.get('limit')) || 30,
              })
              return sendJson(res, 200, { configured: true, ...result })
            }
            if (what === 'inbox') {
              const result = await listNotifications(github, { limit: 30 })
              return sendJson(res, 200, { configured: true, ...result })
            }
            return sendJson(res, 200, { configured: true, error: `unknown view "${what}"` })
          } catch (err) {
            return sendJson(res, 200, { configured: true, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(register, 'dsh-github-ops: panel route')
      else register()

      const registerMirror = () => wctx.webServer.register({
        kind: 'exact',
        path: MIRROR_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'GET' && req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
            if (req.method === 'POST') {
              if (!isTrustedWriteRequest(req, routeOptions())) {
                const status = getWriteRejectionStatus(req, routeOptions()) || 403
                return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
              }
            } else {
              if (!isTrustedRequest(req, routeOptions())) {
                const status = getRejectionStatus(req, routeOptions()) || 403
                return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
              }
            }
            const git = makeGitRunner()
            const url = new URL(req.url || '/', 'http://localhost')
            const requested = validateCwd(url.searchParams.get('cwd') || '')
            let cwd = safeCwd(ctx)
            if (requested) {
              if (!existsSync(requested) || !statSync(requested).isDirectory()) {
                return sendJson(res, 400, { error: `not a directory: ${requested}` })
              }
              cwd = requested
            }
            const ref = url.searchParams.get('ref') || 'origin/main'
            const mirror = url.searchParams.get('mirror') || 'github'
            const branch = url.searchParams.get('branch') || 'main'

            if (req.method === 'GET') {
              const status = await mirrorStatus({ git, cwd, ref, mirror, branch })
              return sendJson(res, 200, status)
            }
            if (req.method === 'POST') {
              let body = {}
              try {
                body = await readJsonBody(req)
              } catch (err) {
                return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
              }
              if (body.confirm !== true) {
                return sendJson(res, 400, { ok: false, error: 'confirm: true is required' })
              }
              if (body.cwd) {
                try {
                  const wanted = validateCwd(body.cwd)
                  if (wanted) {
                    if (!existsSync(wanted) || !statSync(wanted).isDirectory()) {
                      return sendJson(res, 400, { ok: false, error: `not a directory: ${wanted}` })
                    }
                    cwd = wanted
                  }
                } catch (err) {
                  return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
                }
              }
              const result = await syncMirror({
                git,
                cwd,
                ref: body.ref || ref,
                mirror: body.mirror || mirror,
                branch: body.branch || branch,
                syncTags: body.syncTags !== false,
                message: body.message,
              })
              return sendJson(res, 200, { ok: true, result })
            }
          } catch (err) {
            return sendJson(res, 500, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerMirror, 'dsh-github-ops: mirror route')
      else registerMirror()

      const registerMatrix = () => wctx.webServer.register({
        kind: 'exact',
        path: MATRIX_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
            if (!isTrustedRequest(req, routeOptions())) {
              const status = getRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
            const access = await resolveToken()
            if (!access.value) return sendJson(res, 200, { configured: false, guidance: access.guidance })
            const url = new URL(req.url || '/', 'http://localhost')
            const org = url.searchParams.get('org') || liveConfig().owner || ''
            const limit = Number(url.searchParams.get('limit')) || 30
            const github = await client()
            const result = await matrixStatus(github, { org, limit })
            return sendJson(res, 200, { ok: true, ...result })
          } catch (err) {
            return sendJson(res, 500, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerMatrix, 'dsh-github-ops: matrix route')
      else registerMatrix()

      const registerGraph = () => wctx.webServer.register({
        kind: 'exact',
        path: GRAPH_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
            if (!isTrustedRequest(req, routeOptions())) {
              const status = getRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
            const git = makeGitRunner()
            const url = new URL(req.url || '/', 'http://localhost')
            const requested = validateCwd(url.searchParams.get('cwd') || '')
            let cwd = safeCwd(ctx)
            if (requested) {
              if (!existsSync(requested) || !statSync(requested).isDirectory()) {
                return sendJson(res, 400, { error: `not a directory: ${requested}` })
              }
              cwd = requested
            }
            const limitParam = parseInt(url.searchParams.get('limit') || '15', 10)
            const limit = Math.max(1, Math.min(Number.isFinite(limitParam) ? limitParam : 15, 50))
            const answer = await git(['log', `-n`, String(limit), '--graph', '--date=short', '--format=format:%h|%d|%s|%an|%cd'], { cwd })
            if (answer.code !== 0) {
              return sendJson(res, 200, { ok: false, error: answer.stderr || 'git log failed', entries: [] })
            }
            const entries = parseGitGraph(answer.stdout)
            return sendJson(res, 200, { ok: true, limit, entries, raw: answer.stdout })
          } catch (err) {
            return sendJson(res, 500, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerGraph, 'dsh-github-ops: graph route')
      else registerGraph()

      const eventManager = new SseEventManager({
        client,
        liveConfig,
        describeError,
      })
      if (typeof wctx.effect === 'function') {
        wctx.effect(() => () => eventManager.destroy(), 'dsh-github-ops: events teardown')
      }

      const registerEvents = () => wctx.webServer.register({
        kind: 'exact',
        path: EVENTS_PATH,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          if (!isTrustedRequest(req, routeOptions())) {
            const status = getRejectionStatus(req, routeOptions()) || 403
            return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
          }
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no',
          })
          if (typeof res.flushHeaders === 'function') res.flushHeaders()
          eventManager.addClient(res, req)
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerEvents, 'dsh-github-ops: events route')
      else registerEvents()

      const registerPrReview = () => wctx.webServer.register({
        kind: 'exact',
        path: PR_REVIEW_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'GET' && req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
            if (req.method === 'POST') {
              if (!isTrustedWriteRequest(req, routeOptions())) {
                const status = getWriteRejectionStatus(req, routeOptions()) || 403
                return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
              }
            } else {
              if (!isTrustedRequest(req, routeOptions())) {
                const status = getRejectionStatus(req, routeOptions()) || 403
                return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
              }
            }
            const url = new URL(req.url || '/', 'http://localhost')
            const profileName = url.searchParams.get('profile') || ''
            const access = profileName && typeof resolveProfileToken === 'function'
              ? await resolveProfileToken(profileName)
              : await resolveToken()
            if (!access.value) return sendJson(res, 200, { configured: false, guidance: access.guidance })
            const github = await client(profileName || undefined)

            if (req.method === 'GET') {
              const repoSpec = url.searchParams.get('repo') || ''
              const number = Number(url.searchParams.get('number'))
              const [repoOwner, repoName] = repoSpec.split('/')
              if (!repoOwner || !repoName || !number) {
                return sendJson(res, 400, { configured: true, error: 'repo and number are required' })
              }

              const [pullRes, filesRes] = await Promise.all([
                github.get(`/repos/${repoOwner}/${repoName}/pulls/${number}`),
                github.get(`/repos/${repoOwner}/${repoName}/pulls/${number}/files`, { query: { per_page: 100 } }),
              ])

              const pull = pullRes.data
              const rawFiles = Array.isArray(filesRes.data) ? filesRes.data : []
              const files = rawFiles.map((f) => {
                const patch = typeof f.patch === 'string' ? f.patch : ''
                return {
                  filename: f.filename,
                  status: f.status,
                  additions: f.additions,
                  deletions: f.deletions,
                  patch,
                  hunks: parseDiffHunks(patch),
                }
              })

              let threads = []
              try {
                const thData = await listReviewThreads(github, { owner: repoOwner, repo: repoName, number })
                threads = thData.threads || []
              } catch {
                try {
                  const { data: rawComments } = await github.get(`/repos/${repoOwner}/${repoName}/pulls/${number}/comments`, { query: { per_page: 100 } })
                  if (Array.isArray(rawComments)) {
                    const threadMap = new Map()
                    for (const c of rawComments) {
                      const rootId = c.in_reply_to_id || c.id
                      if (!threadMap.has(rootId)) {
                        threadMap.set(rootId, {
                          id: String(rootId),
                          path: c.path,
                          line: c.line || c.original_line || null,
                          diffSide: c.side || 'RIGHT',
                          isResolved: false,
                          comments: [],
                        })
                      }
                      threadMap.get(rootId).comments.push({
                        id: String(c.id),
                        databaseId: c.id,
                        author: (c.user && c.user.login) || 'unknown',
                        body: c.body || '',
                        createdAt: c.created_at,
                        url: c.html_url,
                      })
                    }
                    threads = Array.from(threadMap.values())
                  }
                } catch (err) { void err; /* ignore review comments fetch error */ }
              }

              let autoMergeRequest = pull.auto_merge
                ? {
                  enabledAt: pull.auto_merge.enabled_at || null,
                  mergeMethod: pull.auto_merge.merge_method || null,
                  commitHeadline: pull.auto_merge.commit_title || null,
                  commitBody: pull.auto_merge.commit_message || null,
                  author: (pull.auto_merge.enabled_by && pull.auto_merge.enabled_by.login) || null,
                }
                : null
              let mergeQueueEntry = pull.merge_queue_entry || null
              try {
                const stateQuery = `query($owner: String!, $repo: String!, $number: Int!) {
                  repository(owner: $owner, name: $repo) {
                    pullRequest(number: $number) {
                      autoMergeRequest { enabledAt mergeMethod commitHeadline commitBody author { login } }
                      mergeQueueEntry { id position state enqueuedAt estimatedTimeToMerge }
                    }
                  }
                }`
                const stateData = await github.graphql(stateQuery, { owner: repoOwner, repo: repoName, number: Number(number) })
                const statePull = stateData && stateData.repository && stateData.repository.pullRequest
                if (statePull) {
                  if (statePull.autoMergeRequest) autoMergeRequest = statePull.autoMergeRequest
                  if (statePull.mergeQueueEntry) mergeQueueEntry = statePull.mergeQueueEntry
                }
              } catch (err) { void err; /* GraphQL is optional for the panel */ }

              let prStack = null
              try {
                const detected = await detectPrStacks(github, { owner: repoOwner, repo: repoName })
                const stack = detected.stacks.find((item) => item.numbers.includes(Number(number)))
                if (stack && stack.numbers.length > 1) {
                  const current = stack.prs.find((item) => item.number === Number(number))
                  const parentPr = current ? stack.prs.find((item) => item.head === current.base) : null
                  const childPrs = current ? stack.prs.filter((item) => item.base === current.head) : []
                  prStack = {
                    root: stack.root,
                    numbers: stack.numbers,
                    prs: stack.prs.map(({ number: prNumber, title, head, base }) => ({ number: prNumber, title, head, base })),
                    parent: parentPr ? { number: parentPr.number, title: parentPr.title } : null,
                    children: childPrs.map((item) => ({ number: item.number, title: item.title })),
                  }
                }
              } catch (err) { void err; /* stack data is optional for the workspace */ }

              let codeowners = null
              try {
                const co = await suggestReviewers(github, {
                  owner: repoOwner,
                  repo: repoName,
                  files: files.map((file) => file.filename),
                  includeHistory: false,
                })
                codeowners = {
                  available: co.available,
                  sourcePath: co.sourcePath,
                  requiredOwners: co.requiredOwners,
                  unownedFiles: co.unownedFiles,
                }
              } catch (err) { void err; /* CODEOWNERS is optional for the workspace */ }

              let reviewProfile = null
              let reviewChecklist = []
              let reviewWarnings = []
              try {
                const loaded = await loadRepoReviewRules(github, {
                  owner: repoOwner,
                  repo: repoName,
                  globalRulesJson: typeof reviewRules === 'function' ? reviewRules() : undefined,
                  preset: liveConfig().reviewPreset || 'default',
                })
                const findings = analyzePull({ files, rules: loaded.rules })
                reviewProfile = { preset: loaded.preset, source: loaded.source, repoConfig: loaded.repoConfig }
                reviewChecklist = buildChecklist({ findings, rules: loaded.rules })
                reviewWarnings = loaded.warnings
              } catch (err) {
                reviewWarnings = [`review rules unavailable: ${describeError(err)}`]
              }

              let commitSignatures = null
              try {
                commitSignatures = await auditCommitSignatures(github, { owner: repoOwner, repo: repoName, number })
              } catch (err) { void err; /* signature audit is optional for the workspace */ }

              let previews = null
              try {
                const headSha = pull.head && pull.head.sha
                if (headSha) previews = await getPrPreviewUrls(github, { owner: repoOwner, repo: repoName, sha: headSha })
              } catch (err) { void err; /* preview deployments are optional for the workspace */ }

              return sendJson(res, 200, {
                configured: true,
                pull: {
                  number: pull.number,
                  title: pull.title,
                  body: pull.body || '',
                  state: pull.state,
                  author: (pull.user && pull.user.login) || 'unknown',
                  base: pull.base && pull.base.ref,
                  head: pull.head && pull.head.ref,
                  headSha: pull.head && pull.head.sha,
                  htmlUrl: pull.html_url,
                  additions: pull.additions,
                  deletions: pull.deletions,
                  changedFiles: pull.changed_files,
                  merged: Boolean(pull.merged),
                  mergeable: pull.mergeable,
                  autoMergeRequest,
                  mergeQueueEntry,
                },
                files,
                threads,
                reviewProfile,
                reviewChecklist,
                reviewWarnings,
                stack: prStack,
                codeowners,
                commitSignatures,
                previews,
              })
            }

            if (req.method === 'POST') {
              let body = {}
              try {
                body = await readJsonBody(req)
              } catch (err) {
                return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
              }
              const { action, repo: repoSpec, number } = body
              const [repoOwner, repoName] = (repoSpec || '').split('/')
              if (!repoOwner || !repoName) {
                return sendJson(res, 400, { ok: false, error: 'repo (owner/repo) is required' })
              }

              if (action === 'comment') {
                const { path, line, body: commentBody, commit_id, side } = body
                if (!commentBody || !path || !line) {
                  return sendJson(res, 400, { ok: false, error: 'path, line, and body are required' })
                }
                let commitSha = commit_id
                if (!commitSha) {
                  const { data: pr } = await github.get(`/repos/${repoOwner}/${repoName}/pulls/${number}`)
                  commitSha = pr.head && pr.head.sha
                }
                const { data: comment } = await github.post(`/repos/${repoOwner}/${repoName}/pulls/${number}/comments`, {
                  body: commentBody,
                  commit_id: commitSha,
                  path,
                  line: Number(line),
                  side: side || 'RIGHT',
                })
                return sendJson(res, 200, { ok: true, comment })
              }

              if (action === 'reply_thread') {
                const { threadId, commentId, body: replyBody } = body
                const resData = await replyReviewThread(github, {
                  owner: repoOwner,
                  repo: repoName,
                  number: Number(number),
                  threadId,
                  commentId,
                  body: replyBody,
                })
                return sendJson(res, 200, { ok: true, ...resData })
              }

              if (action === 'resolve_thread') {
                const { threadId, resolve } = body
                const resData = await resolveReviewThread(github, {
                  owner: repoOwner,
                  repo: repoName,
                  threadId,
                  resolve: resolve !== false,
                })
                return sendJson(res, 200, { ok: true, ...resData })
              }

              if (action === 'apply_suggestion') {
                const { commentId, commentIds, message } = body
                const resData = await applySuggestion(github, {
                  owner: repoOwner,
                  repo: repoName,
                  pullNumber: Number(number),
                  commentId,
                  commentIds,
                  confirm: true,
                  message,
                })
                return sendJson(res, 200, { ok: true, ...resData })
              }

              if (action === 'submit_review') {
                const { body: reviewBody, event } = body
                const { data: review } = await github.post(`/repos/${repoOwner}/${repoName}/pulls/${number}/reviews`, {
                  body: reviewBody || '',
                  event: event || 'COMMENT',
                })
                return sendJson(res, 200, { ok: true, review })
              }

              return sendJson(res, 400, { ok: false, error: `unknown action: ${action}` })
            }
          } catch (err) {
            return sendJson(res, 500, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerPrReview, 'dsh-github-ops: pr-review route')
      else registerPrReview()

      const registerNotifications = () => wctx.webServer.register({
        kind: 'exact',
        path: NOTIFICATIONS_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
            if (!isTrustedWriteRequest(req, routeOptions())) {
              const status = getWriteRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
            const url = new URL(req.url || '/', 'http://localhost')
            const profileName = url.searchParams.get('profile') || ''
            const access = profileName && typeof resolveProfileToken === 'function'
              ? await resolveProfileToken(profileName)
              : await resolveToken()
            if (!access.value) return sendJson(res, 200, { configured: false, guidance: access.guidance })
            let body = {}
            try {
              body = await readJsonBody(req)
            } catch (err) {
              return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
            }
            const github = await client(profileName || undefined)
            if (body.action === 'mark_read') {
              const result = await markNotificationRead(github, { threadId: body.threadId, confirm: true })
              return sendJson(res, 200, { ...result })
            }
            if (body.action === 'mute') {
              const result = await muteNotificationThread(github, { threadId: body.threadId, confirm: true })
              return sendJson(res, 200, { ...result })
            }
            return sendJson(res, 400, { ok: false, error: `unknown action: ${body.action}` })
          } catch (err) {
            return sendJson(res, 400, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerNotifications, 'dsh-github-ops: notifications route')
      else registerNotifications()

      const registerGist = () => wctx.webServer.register({
        kind: 'exact',
        path: GIST_PATH,
        handler: async (req, res) => {
          try {
            if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
            if (!isTrustedWriteRequest(req, routeOptions())) {
              const status = getWriteRejectionStatus(req, routeOptions()) || 403
              return sendJson(res, status, { error: status === 401 ? 'unauthorized' : 'forbidden' })
            }
            const access = await resolveToken()
            if (!access.value) return sendJson(res, 200, { configured: false, guidance: access.guidance })
            let body = {}
            try {
              body = await readJsonBody(req)
            } catch (err) {
              return sendJson(res, 400, { ok: false, error: String((err && err.message) || err) })
            }
            if (body.isPublic === true) {
              return sendJson(res, 400, { ok: false, error: 'only secret gists can be shared from the panel' })
            }
            const github = await client()
            const created = await createGist(github, {
              description: body.description,
              files: body.files,
              isPublic: false,
              confirm: true,
            })
            return sendJson(res, 200, { ok: true, ...created })
          } catch (err) {
            return sendJson(res, 400, { ok: false, error: describeError(err) })
          }
        },
      })
      if (typeof wctx.effect === 'function') wctx.effect(registerGist, 'dsh-github-ops: gist route')
      else registerGist()

    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] panel route not registered:', err && err.message)
    }
  })

}

/**
 * Read a small JSON body, bounded, so a POST that names an action cannot exhaust memory.
 * The panel sends a few hundred bytes; anything larger is refused rather than buffered.
 */
function readJsonBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('the request body is too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) return resolve({})
      try {
        const parsed = JSON.parse(text)
        if (!parsed || typeof parsed !== 'object') return reject(new Error('the request body must be a JSON object'))
        resolve(parsed)
      } catch {
        reject(new Error('the request body is not valid JSON'))
      }
    })
    req.on('error', (err) => reject(err))
  })
}
