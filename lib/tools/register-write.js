import { auditTokenScopes } from '../token-audit.js'
// Content and account tools: writing files without a checkout, and signing in without a
// terminal.
//
// Nothing here stores a value in a tool result: the sign-in writes its file and reports only
// the account and the scope. Destructive calls (deleting a file or a branch, signing out,
// forcing a ref) need `confirm: true`.

import {
  repoTree,
  pushFiles,
  uploadProject,
  deleteFile,
  deleteBranch,
} from './write-files.js'
import { scaffoldCommunityFiles } from './community.js'
import { createRepoFromTemplate } from './repos.js'
import { auditOutgoingCommits } from '../scm-guardrails.js'
import { validateCwd } from '../scm-write.js'
import {
  startDeviceFlow,
  pollDeviceFlow,
  writeAccessFile,
  readAccessFile,
  clearAccessFile,
  accessFilePath,
  DEFAULT_CLIENT_ID,
  DEFAULT_SCOPE,
} from '../auth-device.js'

const REPOSITORY = {
  repository: { type: 'string', description: 'Repository as "owner/repo". Omit to use the default from settings or the checkout.' },
  profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
}

const FILES_PARAM = {
  type: 'array',
  description: 'Files to publish: [{ path, content, base64? }]. `path` is relative to the repository root.',
  items: { type: 'object', additionalProperties: true },
}

export function registerWriteTools({ tool, asRepo, client, liveConfig, auth, git, defaultCwd }) {
  const repoParams = (extra = {}) => ({ ...REPOSITORY, ...extra })
  const authConfig = () => auth.config()

  tool(
    'gh_repo_tree',
    'List the file tree of a repository at a ref, recursively by default. Read-only, and much cheaper than walking directories one by one.',
    repoParams({
      ref: { type: 'string', description: 'Branch, tag or commit; defaults to HEAD.' },
      path: { type: 'string', description: 'Only the subtree under this path.' },
      recursive: { type: 'boolean', description: 'Walk the whole tree (default true).' },
      limit: { type: 'number', description: 'How many entries (default 500).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return repoTree(await client(), {
        owner, repo, ref: args.ref, path: args.path, recursive: args.recursive !== false, limit: args.limit,
      })
    },
  )

  tool(
    'gh_push_files',
    'Commit one or more files to a branch without a local checkout: blobs, a tree on top of the branch tree, a commit, then the ref moves. Creates the branch when it does not exist. Read the branch first if you need to preserve its current content.',
    repoParams({
      branch: { type: 'string', description: 'Branch to write to.' },
      message: { type: 'string', description: 'Commit message.' },
      files: FILES_PARAM,
      base: { type: 'string', description: 'Branch to start from when the target branch does not exist.' },
      force: { type: 'boolean', description: 'Move the ref backwards. Requires confirm: true and is never implied.' },
      confirm: { type: 'boolean', description: 'Required when force is true.' },
    }),
    async (args) => {
      if (args.force === true && args.confirm !== true) {
        throw new Error('refusing to force a ref without confirm: true')
      }
      const { owner, repo } = await asRepo(args, liveConfig())
      return pushFiles(await client(), {
        owner, repo, branch: args.branch, message: args.message, files: args.files, base: args.base, force: args.force === true,
      })
    },
  )

  tool(
    'gh_upload_project',
    'Create a repository, publish files into it and optionally open a pull request — the whole "upload this project" flow in one call. An existing repository is used as is instead of failing.',
    {
      repository: { type: 'string', description: 'Target repository as "owner/repo"; the owner is used for the default account.' },
      org: { type: 'string', description: 'Organization to create the repository in.' },
      description: { type: 'string', description: 'Repository description.' },
      private: { type: 'boolean', description: 'Private repository (default true).' },
      files: FILES_PARAM,
      branch: { type: 'string', description: 'Branch to publish into; defaults to the default branch.' },
      base: { type: 'string', description: 'Base branch for the pull request.' },
      title: { type: 'string', description: 'Commit message and pull request title.' },
      body: { type: 'string', description: 'Pull request body.' },
      createPullRequest: { type: 'boolean', description: 'Open a pull request after publishing.' },
      includeCommunityFiles: { type: 'boolean', description: 'Automatically include standardized GoodAndReady community files (issue templates, PR template, SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md).' },
    },
    async (args) => {
      const cfg = liveConfig()
      let owner = args.org || ''
      let repo = args.repository || ''
      if (repo.includes('/')) {
        const [ownerPart, repoPart] = repo.split('/')
        owner = args.org || ownerPart
        repo = repoPart
      } else if (!owner) {
        const resolved = await asRepo({ repository: cfg.defaultRepository }, cfg).catch(() => null)
        owner = resolved ? resolved.owner : ''
      }
      return uploadProject(await client(), {
        owner,
        repo,
        org: args.org,
        description: args.description,
        private: args.private !== false,
        files: args.files,
        branch: args.branch,
        base: args.base,
        title: args.title,
        body: args.body,
        createPullRequest: args.createPullRequest === true,
        includeCommunityFiles: args.includeCommunityFiles === true,
      })
    },
  )

  tool(
    'gh_delete_file',
    'Delete one file from a branch. Requires confirm: true.',
    repoParams({
      path: { type: 'string', description: 'File path inside the repository.' },
      message: { type: 'string', description: 'Commit message.' },
      branch: { type: 'string', description: 'Branch; defaults to the default branch.' },
      confirm: { type: 'boolean', description: 'Must be true to delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a file without confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteFile(await client(), { owner, repo, path: args.path, message: args.message, branch: args.branch })
    },
  )

  tool(
    'gh_delete_branch',
    'Delete a branch. Requires confirm: true.',
    repoParams({
      branch: { type: 'string', description: 'Branch to delete.' },
      confirm: { type: 'boolean', description: 'Must be true to delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a branch without confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteBranch(await client(), { owner, repo, branch: args.branch })
    },
  )


  // ------------------------------------------------------------------------ community scaffold (#126)

  tool(
    'gh_community_scaffold',
    'Scaffold standardized GoodAndReady community health files (issue templates, PR template, SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md). Writes files or previews with dryRun.',
    repoParams({
      branch: { type: 'string', description: 'Target branch to commit files to (defaults to repository default branch).' },
      templates: {
        type: 'array',
        items: { type: 'string' },
        description: 'Templates to generate: ["all"] or subset of ["bug_report", "feature_request", "security_advisory", "pull_request", "security", "contributing", "code_of_conduct"]. Default "all".',
      },
      projectName: { type: 'string', description: 'Human-readable project name.' },
      contactEmail: { type: 'string', description: 'Security and contact email address.' },
      dryRun: { type: 'boolean', description: 'If true, returns file contents without creating a commit. Default false.' },
      message: { type: 'string', description: 'Commit message for scaffolding commit.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return scaffoldCommunityFiles(await client(), {
        owner,
        repo,
        branch: args.branch,
        templates: args.templates || 'all',
        options: {
          projectName: args.projectName,
          contactEmail: args.contactEmail,
        },
        dryRun: Boolean(args.dryRun),
        message: args.message,
      })
    },
  )

  // ------------------------------------------------------------------ repo bootstrap (#181)

  tool(
    'gh_repo_bootstrap',
    'Create a repository from a GitHub template and apply starter configuration (topics, Actions variables, branch protection) in one call. Use dryRun: true to verify the template and preview the plan; creating requires confirm: true.',
    {
      template: { type: 'string', description: 'Template repository as "owner/repo".' },
      templateOwner: { type: 'string', description: 'Template owner (alternative to template).' },
      templateRepo: { type: 'string', description: 'Template repository name (alternative to template).' },
      owner: { type: 'string', description: 'Owner of the new repository (defaults to the authenticated user).' },
      name: { type: 'string', description: 'Name of the new repository.' },
      description: { type: 'string', description: 'Repository description.' },
      isPrivate: { type: 'boolean', description: 'Create a private repository (default true).' },
      private: { type: 'boolean', description: 'Alias for isPrivate.' },
      includeAllBranches: { type: 'boolean', description: 'Include all branches from the template (default false).' },
      topics: { type: 'array', items: { type: 'string' }, description: 'Topics to apply after creation.' },
      variables: { type: 'object', additionalProperties: true, description: 'Non-secret Actions variables as name: value pairs.' },
      branchProtection: { type: 'object', additionalProperties: true, description: 'Optional branch protection settings (branch, approvals, strict, contexts, ...).' },
      dryRun: { type: 'boolean', description: 'Verify the template and return the plan without creating anything.' },
      confirm: { type: 'boolean', description: 'Must be true to create the repository.' },
      repository: { type: 'string', description: 'Optional target "owner/repo" alias for owner and name.' },
      profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
    },
    async (args) => {
      let owner = String(args.owner || '').trim()
      let name = String(args.name || '').trim()
      if ((!owner || !name) && typeof args.repository === 'string' && args.repository.includes('/')) {
        const [ownerPart, namePart] = args.repository.split('/')
        owner = owner || ownerPart
        name = name || namePart
      }
      let templateOwner = String(args.templateOwner || '').trim()
      let templateRepo = String(args.templateRepo || '').trim()
      if ((!templateOwner || !templateRepo) && typeof args.template === 'string' && args.template.includes('/')) {
        const [ownerPart, repoPart] = args.template.split('/')
        templateOwner = templateOwner || ownerPart
        templateRepo = templateRepo || repoPart
      }
      const http = await client()
      if (!owner) {
        const { data } = await http.get('/user')
        owner = data && data.login
      }
      const privateFlag = args.isPrivate === undefined ? (args.private === undefined ? true : args.private !== false) : args.isPrivate !== false
      return createRepoFromTemplate(http, {
        templateOwner,
        templateRepo,
        owner,
        name,
        description: args.description,
        isPrivate: privateFlag,
        includeAllBranches: args.includeAllBranches === true,
        topics: args.topics,
        variables: args.variables,
        branchProtection: args.branchProtection,
        dryRun: args.dryRun === true,
        confirm: args.confirm === true,
      })
    },
  )

  // ------------------------------------------------------------------ pre-push guardrails (#180)

  tool(
    'gh_scm_push_check',
    'Audit outgoing local commits before a push: possible secrets (masked), large files, conflict markers and Conventional Commit warnings. Read-only, fully offline.',
    {
      cwd: { type: 'string', description: 'Repository checkout directory (defaults to session cwd).' },
      maxFileBytes: { type: 'number', description: 'Large-file threshold in bytes (default 5 MiB).' },
    },
    async (args) => {
      const raw = args.cwd ? validateCwd(args.cwd) : (typeof defaultCwd === 'function' ? defaultCwd() : process.cwd())
      const cwd = raw || process.cwd()
      if (liveConfig().prePushGuardrails === false) {
        return { preflight: 'push', ok: true, disabled: true, blockingCount: 0, warningCount: 0, findings: [], range: { mode: 'disabled', base: '', commitCount: 0 } }
      }
      return { preflight: 'push', ...(await auditOutgoingCommits({ git, cwd, maxFileBytes: args.maxFileBytes })) }
    },
  )

  // ------------------------------------------------------------------ account

  tool(
    'gh_auth_login',
    'Start a GitHub sign-in without a terminal: returns a short code and a URL for the human. Approve it in the browser, then call gh_auth_finish to collect the access. Stored in this plugin\'s own file with mode 0600; the value is never returned.',
    {
      scope: { type: 'string', description: `OAuth scope to request (default "${DEFAULT_SCOPE}").` },
      clientId: { type: 'string', description: `OAuth app id (default: the public gh CLI application ${DEFAULT_CLIENT_ID}).` },
    },
    async (args) => {
      const cfg = authConfig()
      const flow = await startDeviceFlow({
        clientId: args.clientId || cfg.clientId || DEFAULT_CLIENT_ID,
        scope: args.scope || cfg.scope || DEFAULT_SCOPE,
        fetchImpl: globalThis.fetch,
      })
      auth.remember(flow)
      return {
        userCode: flow.userCode,
        verificationUri: flow.verificationUri,
        expiresInSeconds: flow.expiresInSeconds,
        pollIntervalSeconds: flow.intervalSeconds,
        next: 'ask the human to approve, then call gh_auth_finish',
      }
    },
  )

  tool(
    'gh_auth_finish',
    'Collect a started sign-in. Polls while the human is approving, then stores the access in this plugin\'s file and reports the sign-in name only.',
    {
      maxWaitMs: { type: 'number', description: 'How long to keep polling (default 120000).' },
    },
    async (args) => {
      const pending = auth.pending()
      if (!pending) throw new Error('no sign-in is in progress: call gh_auth_login first')
      const cfg = authConfig()
      const outcome = await pollDeviceFlow({
        clientId: cfg.clientId || DEFAULT_CLIENT_ID,
        clientSecret: await auth.secret(),
        deviceCode: pending.deviceCode,
        intervalSeconds: pending.intervalSeconds,
        maxWaitMs: args.maxWaitMs,
        fetchImpl: globalThis.fetch,
      })
      if (outcome.status !== 'authorized') return { status: outcome.status, message: outcome.message }
      const saved = await writeAccessFile(auth.path(), {
        token: outcome.token,
        scope: outcome.scope || pending.scope,
        source: 'device-flow',
      })
      auth.forget()
      return { status: 'authorized', stored: saved.path, login: saved.login || '', scope: saved.scope }
    },
  )

  tool(
    'gh_auth_status',
    'Report where the current access comes from and whether it works: the source (credential, environment, this plugin\'s sign-in, gh CLI), the account, and the remaining API rate limit. The value itself is never shown. Read-only.',
    {},
    async () => {
      const access = await auth.resolve()
      if (!access.value) return { configured: false, guidance: access.guidance }
      const github = await client()
      const { data, rateLimit } = await github.get('/user')
      return {
        configured: true,
        source: access.source,
        login: data && data.login,
        name: data && data.name,
        scopes: github.lastScopes ? github.lastScopes() : undefined,
        rateLimit: rateLimit || undefined,
        accessFile: auth.path(),
      }
    },
  )

  tool(
    'gh_token_audit',
    'Audit OAuth token scopes and report granted vs missing capabilities (repo, workflow, packages, org) with diagnostic warnings. Read-only.',
    {},
    async () => {
      const access = await auth.resolve()
      if (!access.value) return { configured: false, guidance: access.guidance }
      const github = await client()
      const { data, rateLimit } = await github.get('/user')
      const rawScopes = github.lastScopes ? github.lastScopes() : ''
      const audit = auditTokenScopes(rawScopes)
      return {
        configured: true,
        source: access.source,
        login: data && data.login,
        name: data && data.name,
        rateLimit: rateLimit || undefined,
        ...audit,
      }
    },
  )

  tool(
    'gh_auth_logout',
    'Forget the sign-in stored by this plugin (gh_auth_login). Other sources (a DSH credential, the environment, the gh CLI) are untouched. Requires confirm: true.',
    { confirm: { type: 'boolean', description: 'Must be true to sign out.' } },
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to sign out without confirm: true')
      const file = auth.path()
      const stored = await readAccessFile(file)
      const result = await clearAccessFile(file)
      return { ...result, had: Boolean(stored), note: result.removed ? 'the stored sign-in is gone' : 'nothing was stored' }
    },
  )

}
