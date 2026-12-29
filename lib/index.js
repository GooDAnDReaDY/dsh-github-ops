import { registerPluginUpdater } from './updater.js'
// dsh-github-ops — host half.
//
// Gives the agent the GitHub operations the release pipeline needs and the plugin
// ecosystem lacks: releases, tags, a guarded generic API pass-through, repository and
// file reads, issues, pull requests with a review pack, CI checks, workflow runs,
// secrets/variables, rulesets and sanitized mirror publication.
//
// Security model: the token lives in the DSH credential service (settings hold only
// the credential NAME), reads are free, and every state-changing call must carry
// `confirm: true`. A small deny list refuses the calls a single confirmation cannot
// undo (deleting a repository, transferring ownership, deleting an organization).

import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { credentialRef } from '@deepseek-ai/dsh-credentials'

import { createGitHubClient, parseRepoSpec, describeError, GitHubError } from './github.js'
import { resolveAccess, NO_ACCESS_GUIDANCE, createClientHolder } from './auth.js'
import { resolveRepoContext, parseProfilesJson, resolveProfile, defaultProfileFromConfig } from './repo-context.js'
import { presentationFor } from './present.js'
import { groupOf } from './tool-groups.js'
export { groupOf }
import { createRecords, startReviewJob } from './jobs.js'
import { registerCommands } from './commands.js'
import { registerJobTools } from './tools/register-jobs.js'
import { registerCoreTools } from './tools/register-core.js'
import { registerCollabTools } from './tools/register-collab.js'
import { registerProjectsTools } from './tools/register-projects.js'
import { registerMirrorTools } from './tools/register-mirror.js'
import { registerOpsTools } from './tools/register-ops.js'
import { registerInsightTools } from './tools/register-insights.js'
import { registerWriteTools } from './tools/register-write.js'
import { accessFilePath, readAccessFile } from './auth-device.js'
import { DEFAULT_CLIENT_ID, DEFAULT_SCOPE } from './auth-device.js'
import { GUIDANCE_SECTION, GUIDANCE_ORDER, guidanceText } from './guidance.js'
import { registerRoutes, STATUS_PATH, SCM_PATH, PANEL_PATH } from './routes.js'
import { lossless } from './lossless.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

// Carries the current tool call's cancellation signal to the shared client.
const callContext = new AsyncLocalStorage()

/** git runner: never throws, always answers with a code and both streams. */
function makeGitRunner() {
  return async (args, { cwd, env, timeoutMs, timeout, input } = {}) => {
    return new Promise((resolve) => {
      const child = execFile(
        'git',
        args,
        {
          cwd: cwd || process.cwd(),
          env: { ...process.env, ...(env || {}) },
          timeout: typeof timeoutMs === 'number' ? timeoutMs : (typeof timeout === 'number' ? timeout : undefined),
          maxBuffer: 8 * 1024 * 1024,
        },
        (err, stdout, stderr) => {
          if (err) {
            resolve({
              code: typeof err.code === 'number' ? err.code : 1,
              stdout: stdout || (err && err.stdout) || '',
              stderr: stderr || (err && err.stderr) || String((err && err.message) || err),
            })
          } else {
            resolve({
              code: 0,
              stdout: stdout || '',
              stderr: stderr || '',
            })
          }
        }
      )
      if (input !== undefined && input !== null && child.stdin) {
        child.stdin.on('error', () => {})
        child.stdin.end(input)
      }
    })
  }
}

export function safeCwd(ctx) {
  try {
    return (typeof ctx?.cwd === 'string' && ctx.cwd) || process.cwd()
  } catch {
    return process.cwd()
  }
}

export const name = 'dsh-github-ops'
export const inject = ['tools', 'credentials', 'settings']

/** Output contract shared by every tool: a value or a described failure. */
export const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    error: { type: 'string' },
    data: { type: 'json' },
  },
}

const MAX_RENDER_CHARS = 20000

/** Render a tool result for the model: readable text, bounded so one call cannot flood the turn. */
export function renderToolResult(toolName, value) {
  if (!value || value.ok !== true) {
    const error = (value && value.error) || 'unknown error'
    return [{ type: 'text', text: `${toolName} failed: ${error}` }]
  }
  const data = value.data
  let text
  if (typeof data === 'string') text = data
  else if (data === undefined || data === null) text = `${toolName}: done`
  else {
    try {
      text = JSON.stringify(data, null, 2)
    } catch {
      text = String(data)
    }
  }
  if (text.length > MAX_RENDER_CHARS) {
    text = `${text.slice(0, MAX_RENDER_CHARS)}\n… output truncated (${text.length} characters total)`
  }
  return [{ type: 'text', text }]
}

// Unwrap Volatile boxes before any caller reads a value. A volatile field holds a box
// rather than its value, and the Loader mutates those boxes in place.
export function plainConfig(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(plainConfig)
  if (typeof value.get === 'function') return plainConfig(value.get())
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plainConfig(v)]))
}

export const Config = Schema.object({
  tokenEnv: Schema.string().volatile().role('credential-ref').default('GITHUB_TOKEN')
    .description('Name used to look up access: the DSH credential, then the environment variable, then the gh CLI. The value itself is never stored in settings.'),
  tokenSource: Schema.string().volatile().default('auto')
    .description('Where access comes from: "auto" tries the DSH credential, then the environment variable, then the gh CLI; pin it to "credentials", "env" or "gh" to use one source only.'),
  defaultRepository: Schema.string().volatile().default('')
    .description('Default repository as "owner/repo"; used when a tool call omits the repository.'),
  baseUrl: Schema.string().volatile().default('https://api.github.com')
    .description('GitHub API base URL; change it for GitHub Enterprise.'),
  profilesJson: Schema.string().volatile().default('')
    .description('Optional JSON array/object of connection profiles: { name, host, baseUrl, tokenEnv, tokenSource, defaultRepository }. Only credential names, never tokens.'),
  activeProfile: Schema.string().volatile().default('')
    .description('Explicit profile name from profilesJson; empty means host match by origin remote, then base settings.'),
  timeoutMs: Schema.number().volatile().default(30000)
    .description('Per-request timeout in milliseconds.'),
  maxRetries: Schema.number().volatile().default(2)
    .description('Retries for a read (GET/HEAD) on a network failure, a timeout or a 5xx. Writes are never retried automatically.'),
  reviewRulesJson: Schema.string().volatile().default('')
    .description('Optional review-rule overrides as JSON: sensitivePaths, sensitiveSeverity, attentionPaths, migrationPaths, testsRequired, sourcePatterns, testPatterns, largeDiffLines.'),
  reviewPreset: Schema.string().volatile().default('default')
    .description('Named review preset: default, dsh-plugin, security-strict or frontend-ui. Repository .github/dsh-review.json overrides it.'),
  oauthClientId: Schema.string().volatile().default(DEFAULT_CLIENT_ID)
    .description('OAuth application id used by gh_auth_login. The default is the public GitHub CLI application.'),
  oauthScope: Schema.string().volatile().default(DEFAULT_SCOPE)
    .description('OAuth scope requested by gh_auth_login.'),
  oauthClientSecretRef: Schema.string().volatile().role('credential-ref').default('')
    .description('Optional credential holding the OAuth client secret, for apps that require one.'),
  accessFile: Schema.string().volatile().default('')
    .description('Where gh_auth_login stores its sign-in (default: $DSH_HOME/github-ops-auth.json, mode 0600).'),
  interceptLinks: Schema.boolean().volatile().default(false)
    .description('Let a github.com link clicked in the conversation also select that repository for the Source control tab and the sidebar panel. Off by default: the link always opens in the browser either way.'),
  showPrBar: Schema.boolean().volatile().default(true)
    .description('Show pull request status and quick actions bar above the conversation composer dock.'),
  showWorktreeButton: Schema.boolean().volatile().default(true)
    .description('Show the Open in Worktree button and inline form in the PR review workspace.'),
  showProjectsTab: Schema.boolean().volatile().default(true)
    .description('Show the Projects v2 tab and scope diagnostics in the sidebar GitHub panel.'),
  showActionsHealth: Schema.boolean().volatile().default(true)
    .description('Show the Health & Caches toggle and metrics in the Actions tab of the sidebar panel.'),
  showSecurityFixButton: Schema.boolean().volatile().default(true)
    .description('Show the Fix with Agent button and remediation summary in the Security tab.'),
  showHygieneMode: Schema.boolean().volatile().default(true)
    .description('Show the Status / Hygiene mode switch and filter in the Matrix tab.'),
  showAutoMergeBadge: Schema.boolean().volatile().default(true)
    .description('Show Auto-merge and In Queue badges in the PR review workspace.'),
  showReviewChecklist: Schema.boolean().volatile().default(true)
    .description('Show the collapsible Review Checklist and active review profile in the PR review workspace.'),
  showShareGistButton: Schema.boolean().volatile().default(true)
    .description('Show Share as Gist buttons in CI diagnostics and Changelog preview.'),
  showRunArtifacts: Schema.boolean().volatile().default(true)
    .description('Show the run artifacts list inside CI run cards in the Actions tab.'),
  showPrStack: Schema.boolean().volatile().default(true)
    .description('Show the stack navigation strip in the PR review workspace.'),
  showProfileSelector: Schema.boolean().volatile().default(true)
    .description('Show the active connection profile and selector in the sidebar GitHub panel header.'),
  showCodeowners: Schema.boolean().volatile().default(true)
    .description('Show required CODEOWNERS owners for changed files in the PR review workspace.'),
  showInboxActions: Schema.boolean().volatile().default(true)
    .description('Show the Actionable only filter and Mark read buttons in the Inbox tab.'),
  prePushGuardrails: Schema.boolean().volatile().default(true)
    .description('Audit outgoing commits for secrets, large files and conflict markers before pushing from Source Control.'),
  prSummaryLocale: Schema.string().volatile().default('en')
    .description('Default language for generated PR summaries and triage issues ("en", "zh", or "ru"). Defaults to "en".'),
  guidance: Schema.boolean().volatile().default(true)
    .description('Add a short paragraph about this plugin to the system prompt: which tool for which question, when the repository argument can be omitted, and that approvals belong to the host.'),
  guidanceText: Schema.string().volatile().default('')
    .description('Replace the default guidance paragraph with your own text.'),
  cacheTtlMs: Schema.number().volatile().default(60000)
    .description('How long a read stays cached, in milliseconds. A composed report then costs one request set instead of many; writes always go to the network.'),
  reviewJobTimeoutMs: Schema.number().volatile().default(120000)
    .description('How long a background review job may run before it is cancelled.'),
})

export function apply(ctx, rawConfig) {
  const config = plainConfig({ ...Config(), ...(rawConfig || {}) })
  let settingsScope = null

  ctx.inject(['settings'], (sctx) => {
    try {
      settingsScope = {
        get: () => {
          try {
            const row = sctx.settings?.describe?.().find((r) => r && (r.ns === name || r.ns === '@goodandready/dsh-github-ops'))
            return plainConfig(row?.value ?? config ?? {})
          } catch {
            return plainConfig(config ?? {})
          }
        },
      }
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] settings namespace unavailable:', err && err.message)
    }
  })

  /** Review-rule overrides from settings; a broken value is reported, never silently ignored. */
  function reviewRules() {
    const raw = liveConfig().reviewRulesJson
    if (!raw || typeof raw !== 'string' || !raw.trim()) return undefined
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : undefined
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] reviewRulesJson is not valid JSON and was ignored:', err && err.message)
      return undefined
    }
  }

  function liveConfig() {
    try {
      const fromScope = settingsScope && settingsScope.get && settingsScope.get()
      return plainConfig({ ...config, ...(fromScope || {}) })
    } catch {
      return plainConfig(config)
    }
  }

  const loggedProfileWarnings = new Set()
  function parsedProfiles() {
    const cfg = liveConfig()
    const parsed = parseProfilesJson(cfg.profilesJson, cfg)
    for (const warning of parsed.warnings) {
      if (loggedProfileWarnings.has(warning)) continue
      loggedProfileWarnings.add(warning)
      ctx.logger?.warn?.('[dsh-github-ops] profilesJson:', warning)
    }
    return parsed
  }

  async function originRemoteUrl(cwd) {
    try {
      const git = makeGitRunner()
      const origin = await git(['remote', 'get-url', 'origin'], { cwd: cwd || safeCwd(ctx) })
      return origin && origin.code === 0 ? String(origin.stdout || '').trim() : ''
    } catch {
      return ''
    }
  }

  async function resolveAccessForProfile(profile) {
    const cfg = liveConfig()
    const effective = profile || defaultProfileFromConfig(cfg)
    return resolveAccess({
      runFile: async () => {
        const stored = await readAccessFile(accessPath())
        return stored && stored.token ? stored.token : ''
      },
      credentials: {
        resolve: async (name) => {
          try {
            return await ctx.credentials.resolve(credentialRef(name))
          } catch {
            return null
          }
        },
      },
      tokenEnv: effective.tokenEnv || cfg.tokenEnv,
      tokenSource: effective.tokenSource || cfg.tokenSource || 'auto',
      env: process.env,
      runGh: ghCliAccess,
    })
  }

  async function resolveProfileForCall({ explicitProfile, remoteUrl, cwd } = {}) {
    const cfg = liveConfig()
    const parsed = parsedProfiles()
    const explicit = String(explicitProfile || cfg.activeProfile || '').trim()
    let remote = remoteUrl || ''
    if (!explicit && parsed.profiles.length && !remote) remote = await originRemoteUrl(cwd)
    const profile = resolveProfile({
      explicitProfile: explicit,
      remoteUrl: remote,
      profiles: parsed.profiles,
      defaultConfig: cfg,
    })
    return { profile, warnings: parsed.warnings }
  }

  async function profileStatuses() {
    const cfg = liveConfig()
    const parsed = parsedProfiles()
    const base = defaultProfileFromConfig(cfg)
    const profiles = parsed.profiles.length
      ? [base, ...parsed.profiles.filter((profile) => profile.name !== base.name)]
      : [base]
    const explicitActive = String(cfg.activeProfile || '').trim()
    const remoteUrl = !explicitActive && parsed.profiles.length ? await originRemoteUrl(safeCwd(ctx)) : ''
    const active = resolveProfile({
      explicitProfile: explicitActive,
      remoteUrl,
      profiles: parsed.profiles,
      defaultConfig: cfg,
    })
    const statuses = []
    for (const profile of profiles) {
      const access = await resolveAccessForProfile(profile)
      let login = ''
      if (access.value) {
        try {
          const github = clientHolder.get(access, {
            ...cfg,
            baseUrl: profile.baseUrl || cfg.baseUrl,
            profileName: profile.name,
          })
          const answer = await github.get('/user')
          login = (answer && answer.data && answer.data.login) || ''
        } catch {
          login = ''
        }
      }
      statuses.push({
        name: profile.name,
        host: profile.host,
        baseUrl: profile.baseUrl || cfg.baseUrl || '',
        configured: Boolean(access.value),
        login,
        active: profile.name === active.name,
      })
    }
    return { profiles: statuses, activeProfile: active.name, warnings: parsed.warnings }
  }

  /** Where the plugin's own sign-in lives. */
  function accessPath() {
    const configured = liveConfig().accessFile
    return configured && String(configured).trim() ? String(configured).trim() : accessFilePath()
  }

  /** Gitea token for triage/mirror tools: same resolver order, never host paths. */
  async function resolveGiteaToken() {
    const cfg = liveConfig()
    const access = await resolveAccess({
      credentials: {
        resolve: async (name) => {
          try {
            return await ctx.credentials.resolve(credentialRef(name))
          } catch {
            return null
          }
        },
      },
      tokenEnv: 'GITEA_TOKEN',
      tokenSource: cfg.tokenSource || 'auto',
      env: process.env,
    })
    return access.value || ''
  }

  /** The gh CLI session, when the machine already has `gh auth login` done. */
  async function ghCliAccess() {
    const { stdout } = await execFileAsync('gh', ['auth', 'token'], { timeout: 10000, maxBuffer: 1024 * 1024 })
    return stdout
  }

  /** Resolve access for one operation; nothing is cached, so a rotation lands immediately. */
  async function resolveToken(profileCfg) {
    return resolveAccessForProfile(profileCfg)
  }

  // One client per configuration: the read cache lives in it, and the signal for the
  // current tool call arrives through the async context. Token rotation immediately recreates
  // the client even when the new token has the exact same length.
  const clientHolder = createClientHolder({
    createClient: createGitHubClient,
    signalProvider: () => {
      const store = callContext.getStore()
      return store && store.signal ? store.signal : undefined
    },
  })

  async function client(profileName) {
    const cfg = liveConfig()
    const store = callContext.getStore()
    let profileCfg = null
    if (profileName && typeof profileName === 'string') {
      const resolved = await resolveProfileForCall({ explicitProfile: profileName })
      profileCfg = resolved.profile
    } else if (store && store.profileConfig) {
      profileCfg = store.profileConfig
    } else {
      const resolved = await resolveProfileForCall({
        explicitProfile: store && store.explicitProfile ? store.explicitProfile : '',
        remoteUrl: store && store.remoteUrl ? store.remoteUrl : '',
        cwd: safeCwd(ctx),
      })
      profileCfg = resolved.profile
      if (store) store.profileConfig = profileCfg
    }
    const access = await resolveAccessForProfile(profileCfg)
    return clientHolder.get(access, {
      ...cfg,
      baseUrl: profileCfg.baseUrl || cfg.baseUrl,
      defaultRepository: profileCfg.defaultRepository || cfg.defaultRepository,
      profileName: profileCfg.name,
    })
  }

  /**
   * Which repository a call is about: the one it names, the configured default, or — inside
   * a checkout — the one the origin remote already identifies. A bare "#12" keeps talking to
   * the repository the previous call used.
   */
  async function asRepo(args, cfg) {
    const explicit = args && args.repository ? String(args.repository) : ''
    const store = callContext.getStore()
    const parsed = parsedProfiles()
    const explicitProfile = (args && args.profile) || (store && store.explicitProfile) || cfg.activeProfile || ''
    let remoteUrl = ''
    if (!explicitProfile && (parsed.profiles.length || !(explicit && explicit.includes('/')))) {
      remoteUrl = await originRemoteUrl(safeCwd(ctx))
    }
    let profileCfg = store && store.profileConfig ? store.profileConfig : null
    if (!profileCfg) {
      profileCfg = resolveProfile({
        explicitProfile,
        remoteUrl,
        profiles: parsed.profiles,
        defaultConfig: cfg,
      })
      if (store) {
        store.remoteUrl = remoteUrl
        store.profileConfig = profileCfg
      }
    }
    const fallback = profileCfg.defaultRepository || cfg.defaultRepository || ''
    const resolved = resolveRepoContext({ explicit, fallback, remoteUrl })
    if (!resolved) {
      throw new Error('repository is required: pass "owner/repo", set a default repository in the plugin settings, or run inside a checkout with an origin remote')
    }
    return resolved
  }

  /**
   * Register one tool whose failures become values: a GitHub error never breaks a turn.
   * The tool contract requires an output schema plus a renderer, so both are supplied
   * here once instead of in every definition.
   *
   * A tool name already claimed in this scope is a hard error in the core, and an error
   * thrown from apply() takes the whole plugin tree — and therefore the harness — down.
   * Another GitHub plugin may legitimately own the same name (the reference plugin
   * exposes several of them), so a taken name is skipped and reported instead: this
   * plugin must never be the reason a deployment cannot start.
   */
  const skippedTools = []
  /** Every registered tool, so gh_help never drifts from reality. */
  const catalog = []
  const WRITE_PREFIXES = ['pr_', 'issue_', 'review_post', 'gh_api', 'gh_run_rerun', 'gh_run_cancel', 'gh_run_dispatch', 'gh_mirror_publish', 'gh_release_', 'gh_tag_', 'gh_repo_create', 'gh_repo_edit', 'gh_repo_bootstrap', 'gh_secret_', 'gh_variable_', 'gh_ruleset_', 'gh_branch_protection_set', 'gh_branch_protection_delete', 'gh_push_', 'gh_delete_', 'gh_upload_', 'gh_community_scaffold', 'gh_discussion_', 'gh_issue_mirror_sync', 'gh_webhook_simulate', 'gh_actions_cache_delete', 'gh_project_item_add', 'gh_project_item_update', 'gh_package_version_delete', 'gh_package_prune_untagged']

  function tool(toolName, description, parameters, run) {
    const definition = defineTool({
      name: toolName,
      description,
      parameters,
      output: {
        schema: OUTPUT_SCHEMA,
        render: (_args, value) => renderToolResult(toolName, value),
      },
      ...presentationFor(toolName),
      execute: async (args, exec) => {
        try {
          const explicitProfile = args && typeof args.profile === 'string' ? args.profile : ''
          const value = await callContext.run({ signal: exec && exec.signal, explicitProfile }, () => run(args || {}))
          // A write may invalidate what a cached read returned.
          if (WRITE_PREFIXES.some((prefix) => toolName === prefix || toolName.startsWith(prefix))) {
            try {
              clientHolder.currentClient()?.cacheClear?.()
            } catch (err) { void err;
              // a cache reset must never fail a successful call
            }
          }
          // One place decides what a result may contain: the harness refuses a value that
          // cannot be serialised losslessly, and it refuses the whole call for one undefined.
          return { ok: true, data: lossless(value) }
        } catch (err) {
          const out = { ok: false, error: describeError(err) }
          if (err instanceof GitHubError) {
            if (err.status) out.status = err.status
            if (err.code) out.code = err.code
            if (err.rateLimit) out.rateLimit = err.rateLimit
          }
          return lossless(out)
        }
      },
    })
    try {
      ctx.tools.register(definition)
      catalog.push({ name: toolName, description, group: groupOf(toolName) })
    } catch (err) {
      if (!/is already registered/.test(String((err && err.message) || err))) throw err
      skippedTools.push(toolName)
      ctx.logger?.warn?.(`[dsh-github-ops] tool "${toolName}" is already provided by another plugin; skipping it`)
    }
  }

  const pendingFlow = { current: null }
  const authSeam = {
    config: () => {
      const cfg = liveConfig()
      return { clientId: cfg.oauthClientId || DEFAULT_CLIENT_ID, scope: cfg.oauthScope || DEFAULT_SCOPE, secretRef: cfg.oauthClientSecretRef || '' }
    },
    path: accessPath,
    remember: (flow) => { pendingFlow.current = flow },
    pending: () => pendingFlow.current,
    forget: () => { pendingFlow.current = null },
    resolve: resolveToken,
    secret: async () => {
      const ref = liveConfig().oauthClientSecretRef
      if (!ref) return ''
      try {
        const resolved = await ctx.credentials.resolve(credentialRef(ref))
        return (resolved && resolved.value) || ''
      } catch {
        return ''
      }
    },
  }

  const deps = { tool, asRepo, client, liveConfig, reviewRules, auth: authSeam, resolveGiteaToken, defaultCwd: () => safeCwd(ctx), git: makeGitRunner() }
  registerCoreTools(deps)
  registerCollabTools(deps)
  registerProjectsTools(deps)
  registerOpsTools(deps)
  registerInsightTools(deps)
  registerWriteTools(deps)
  registerMirrorTools({
    tool,
    git: makeGitRunner(),
    defaultCwd: () => safeCwd(ctx),
  })

  // Background reviews: the host registry when the composition has one, our own records
  // otherwise, so the tool works in both worlds.
  const records = createRecords()
  let hostJobs = null
  try {
    hostJobs = ctx.get ? ctx.get('jobs') : undefined
  } catch {
    hostJobs = null
  }
  registerJobTools({
    tool,
    asRepo,
    client,
    liveConfig,
    reviewRules,
    jobs: {
      start: (spec) => startReviewJob({ registry: hostJobs, records, ...spec }),
      get: (id) => records.get(id),
      list: () => records.list(),
    },
  })


  ctx.inject(['webServer'], (wctx) => {
    try {
      const mount = () => registerPluginUpdater(wctx, {
        endpoint: '/api/dsh-github-ops/update',
        packageName: '@goodandready/dsh-github-ops',
        manifestUrl: new URL('../package.json', import.meta.url),
      })
      if (typeof wctx.effect === 'function') wctx.effect(mount, 'dsh-github-ops: updater')
      else mount()
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] updater route not registered:', err && err.message)
    }
  })

  registerRoutes(ctx, {
    resolveToken,
    client,
    liveConfig,
    describeError,
    makeGitRunner,
    cacheStats: () => clientHolder.currentClient()?.cacheStats?.() || null,
    reviewRules,
    profileStatuses,
    resolveProfileToken: async (profileName) => {
      const resolved = await resolveProfileForCall({ explicitProfile: profileName || '' })
      return resolveAccessForProfile(resolved.profile)
    },
  })

  // One short paragraph in the system prompt: 50+ tools otherwise leave the model guessing.
  ctx.inject(['systemPrompt'], (sctx) => {
    try {
      const cfg = liveConfig()
      if (cfg.guidance === false) return
      sctx.systemPrompt.section({
        name: GUIDANCE_SECTION,
        order: GUIDANCE_ORDER,
        text: guidanceText(cfg.guidanceText),
      })
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] system prompt guidance not registered:', err && err.message)
    }
  })

  // Slash commands are a fast path for a human: they only hand the model an instruction, so
  // the write still passes through the host approval contour.
  ctx.inject(['commands'], (cctx) => {
    try {
      const git = makeGitRunner()
      const readGitState = async () => {
        const cwd = safeCwd(ctx)
        const branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd })
        const remote = await git(['remote', 'get-url', 'origin'], { cwd })
        const resolved = remote.code === 0
          ? resolveRepoContext({ remoteUrl: remote.stdout.trim() })
          : null
        return {
          branch: branch.code === 0 ? branch.stdout.trim() : undefined,
          repo: resolved ? `${resolved.owner}/${resolved.repo}` : undefined,
          remoteUrl: remote.code === 0 ? remote.stdout.trim() : undefined,
        }
      }
      registerCommands(cctx.commands, { readGitState })
    } catch (err) {
      ctx.logger?.warn?.('[dsh-github-ops] slash commands not registered:', err && err.message)
    }
  })


  // The catalog is built from the registrations above, so it cannot go stale.
  tool(
    'gh_help',
    'Catalog of every tool this plugin provides, grouped by area, with one line each. Call it when unsure which tool fits — it lists what exists instead of guessing. Categories: repositories, releases, tags, issues, pull-requests, discussions, runs, secrets, variables, rulesets, branch-protection, mirror, environments, changelog, community, search, triage, security, packages, webhook, write-files, auth, api, insights, jobs, meta.',
    { group: { type: 'string', description: 'Optional: only this group (repositories, releases, tags, issues, pull-requests, runs, secrets, variables, rulesets, branch-protection, mirror, packages, jobs, api, meta).' } },
    async (args) => {
      const groups = {}
      for (const entry of catalog) {
        if (entry.name === 'gh_help') continue
        groups[entry.group] = groups[entry.group] || []
        groups[entry.group].push({ name: entry.name, description: entry.description })
      }
      if (args.group) {
        const only = groups[args.group]
        if (!only) return { error: `unknown group "${args.group}"`, groups: Object.keys(groups).sort() }
        return { group: args.group, count: only.length, tools: only }
      }
      return {
        count: Object.values(groups).reduce((sum, list) => sum + list.length, 0),
        groups: Object.keys(groups).sort().map((name) => ({ name, count: groups[name].length })),
        tools: groups,
      }
    },
  )

  if (skippedTools.length) {
    ctx.logger?.warn?.(
      `[dsh-github-ops] ${skippedTools.length} tool(s) left to the plugin that already provides them: `
      + skippedTools.join(', '),
    )
  }
}
