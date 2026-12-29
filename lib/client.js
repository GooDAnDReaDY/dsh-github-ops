// dsh-github-ops — browser half: the plugin settings card.
//
// The card lives on the plugin's own page (the plugin-list seat `plugins.item`), the
// seat the current core renders, with the legacy `settings.plugin.item` card kept for
// older cores. The page view renders bare: the host draws the title, the icon, the
// crumb and the padding, so the form must not add a second frame.
//
// Source language is English; Simplified Chinese ships as the second locale. Russian is
// provided by dsh-russian-lang at runtime and is never hardcoded here.

window.__ModuleLoader__.load({
  id: '@goodandready/dsh-github-ops',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    const React = require('react')

    const NS = 'dsh-github-ops'
    const STATUS_PATH = '/dsh-github-ops/status'
    const UPDATE_PATH = '/api/dsh-github-ops/update'
    const SCM_PATH = '/dsh-github-ops/scm'
    const MIRROR_PATH = '/dsh-github-ops/mirror'
    const PANEL_PATH = '/dsh-github-ops/panel'
    const PR_REVIEW_PATH = '/dsh-github-ops/pr-review'
    const GIST_PATH = '/dsh-github-ops/gist'
    const NOTIFICATIONS_PATH = '/dsh-github-ops/notifications'

    const fetchWithTimeout = (url, options = {}, timeoutMs = 15000) => {
      const signal = (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function')
        ? AbortSignal.timeout(timeoutMs)
        : undefined
      return fetch(url, signal ? { signal, ...options } : options)
    }

    // The repository a github.com link in the conversation pointed at, so the tab and the
    // panel can follow the human instead of asking again.
    const linkState = { repo: '', enabled: false }
    const ROW_ID = 'dsh-github-ops'
    const PKG = '@goodandready/dsh-github-ops'
    const ROW_CONFIG_KEY = PKG + '#' + ROW_ID

    const en = {
      title: 'GitHub ops',
      sub: 'Releases, tags, a guarded API pass-through, mirror publication and repository settings.',
      cardHint: 'Token from DSH credentials; settings keep only its name.',
      tokenEnv: 'Access name',
      tokenSource: 'Access source',
      tokenSourceHint: '"auto" tries the DSH credential, then the environment variable, then the gh CLI session. Pin it to use one source only.',
      tokenEnvHint: 'Name looked up in the DSH credentials, then the environment, then the gh CLI. The value is never stored here.',
      defaultRepository: 'Default repository',
      defaultRepositoryHint: 'owner/repo used when a tool call omits the repository. Leave empty to always pass it explicitly.',
      baseUrl: 'API base URL',
      baseUrlHint: 'Change it for GitHub Enterprise; the default is the public API.',
      profilesJson: 'Connection profiles (JSON)',
      profilesJsonHint: 'Optional JSON array/object of profiles: { name, host, baseUrl, tokenEnv, tokenSource, defaultRepository }. Only credential names, never tokens.',
      activeProfile: 'Active profile',
      activeProfileHint: 'Explicit profile name from profilesJson; empty uses host match by origin remote, then base settings.',
      timeoutMs: 'Request timeout, ms',
      maxRetries: 'Retries for a failed read',
      maxRetriesHint: 'A read (GET/HEAD) is retried on a network failure, a timeout or a 5xx. Writes are never retried automatically.',
      reviewRules: 'Review rule overrides (JSON)',
      reviewRulesHint: 'Optional. sensitivePaths, sensitiveSeverity, attentionPaths, migrationPaths, testsRequired, sourcePatterns, testPatterns, largeDiffLines. Example: {"largeDiffLines": 400, "sensitivePaths": [".env", "private/**"]}',
      reviewPreset: 'Review profile preset',
      reviewPresetHint: 'Built-in review profile: default, dsh-plugin, security-strict or frontend-ui. A repository .github/dsh-review.json overrides it.',
      showPrBar: 'Show pull request bar',
      showPrBarHint: 'Show pull request status and quick actions above the conversation input composer.',
      showWorktreeButton: 'Show Open in Worktree',
      showWorktreeButtonHint: 'Show the Open in Worktree button and inline form in the PR review workspace.',
      showProjectsTab: 'Show Projects tab',
      showProjectsTabHint: 'Show the GitHub Projects v2 tab and scope diagnostics in the sidebar panel.',
      showActionsHealth: 'Show CI health and caches',
      showActionsHealthHint: 'Show the Health & Caches toggle and metrics in the Actions tab.',
      showSecurityFixButton: 'Show Fix with Agent',
      showSecurityFixButtonHint: 'Show the Fix with Agent button and remediation summary in the Security tab.',
      showHygieneMode: 'Show Hygiene mode',
      showHygieneModeHint: 'Show the Status / Hygiene mode switch and Only with issues filter in the Matrix tab.',
      showAutoMergeBadge: 'Show auto-merge badges',
      showAutoMergeBadgeHint: 'Show Auto-merge and In Queue badges in the PR review workspace.',
      showReviewChecklist: 'Show Review Checklist',
      showReviewChecklistHint: 'Show the collapsible Review Checklist and active profile in the PR review workspace.',
      showShareGistButton: 'Show Share as Gist',
      showShareGistButtonHint: 'Show Share as Gist buttons in CI diagnostics and Changelog preview.',
      showRunArtifacts: 'Show run artifacts',
      showRunArtifactsHint: 'Show the artifacts list with sizes and expiry inside CI run cards in the Actions tab.',
      showPrStack: 'Show PR stack strip',
      showPrStackHint: 'Show the stack navigation strip with parent and child PR links in the PR review workspace.',
      showProfileSelector: 'Show profile selector',
      showProfileSelectorHint: 'Show the active connection profile and selector in the sidebar GitHub panel header.',
      showCodeowners: 'Show code owners',
      showCodeownersHint: 'Show required CODEOWNERS owners for changed files in the PR review workspace.',
      showInboxActions: 'Show Inbox controls',
      showInboxActionsHint: 'Show the Actionable only filter and Mark read buttons in the Inbox tab.',
      prePushGuardrails: 'Pre-push guardrails',
      prePushGuardrailsHint: 'Audit outgoing commits for secrets, large files and conflict markers before pushing from Source Control. Blocking findings require explicit confirmation.',
      interceptLinks: 'Track GitHub links from chat',
      interceptLinksHint: 'When enabled, a github.com link clicked in the conversation remembers that repository for the GitHub panel. The link still opens in the browser.',
      timeoutMsHint: 'How long one GitHub request may take before it is aborted.',
      statusLoading: 'Reading settings…',
      statusUnavailable: 'Settings service is not available in this build: values cannot be edited here.',
      statusReadOnly: 'Settings are read-only for this session.',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      savedPartial: 'Saved, except: ',
      noChanges: 'Nothing to change.',
      invalidNumber: 'Enter a positive number.',
      statusTitle: 'Access',
      statusLoading: 'Checking access…',
      statusNotConfigured: 'No access yet',
      statusError: 'Access check failed',
      statusSource: 'Source',
      statusAccount: 'Account',
      statusScopes: 'Scopes',
      statusRate: 'Rate limit',
      statusCache: 'Read cache',
      statusRefresh: 'Check again',
      updateTitle: 'Extension version',
      updateCurrent: 'Installed',
      updateLatest: 'Available',
      updateNew: 'Update available',
      updateCurrentIsLatest: 'Up to date',
      updateCheckFailed: 'Could not check for updates',
      updateButton: 'Update extension',
      updateRunning: 'Updating…',
      updateRestart: 'Updated. Restart DSH to use the new version.',
      updateFailed: 'Update failed',
      updateUnavailable: 'Automatic update is not available in this runtime.',
      scmTitle: 'Source control',
      scmRefresh: 'Refresh',
      scmLoading: 'Reading the working copy…',
      scmNotRepo: 'This workspace is not a git repository, so there is nothing to show here.',
      scmError: 'Could not read the working copy',
      scmStaged: 'Staged',
      scmChanges: 'Changes',
      scmUntracked: 'Untracked',
      scmConflicts: 'Conflicts',
      scmNothing: 'Nothing to commit: the working copy is clean.',
      scmDiffEmpty: 'No diff for this file (it may be binary or untracked).',
      scmBranches: 'Branches',
      scmTags: 'Tags',
      scmStashes: 'Stashes',
      scmInProgress: 'In progress',
      scmNoUpstream: 'no upstream',
      scmCommit: 'Commit',
      scmCommitPush: 'Commit & push',
      scmSync: 'Sync',
      scmAmend: 'amend',
      scmMessage: 'Commit message',
      scmStage: 'Stage',
      scmUnstage: 'Unstage',
      scmDiscard: 'Discard',
      scmConfirm: 'Confirm?',
      scmNewBranch: 'New branch',
      scmCreate: 'Create',
      scmDelete: 'Delete',
      scmSwitch: 'Switch',
      scmStashSave: 'Save stash',
      scmStashView: 'Diff',
      scmStashApply: 'Apply',
      scmStashPop: 'Pop',
      scmStashDrop: 'Drop',
      scmContinue: 'Continue',
      scmAbort: 'Abort',
      scmWorking: 'Working…',
      scmActionFailed: 'git refused',
      scmNoChanges: 'Nothing staged or changed',
      scmBehindHint: 'Behind the upstream: sync pulls with rebase, then pushes',
      scmPushBranch: 'Push branch',
      scmWorktrees: 'Worktrees',
      scmRepoPath: 'Repository path (optional)',
      scmRepoPathHint: 'Absolute path; empty means the session workspace',
      prBarBranch: 'to',
      prBarCommits: 'commit(s) ahead',
      panelTitle: 'GitHub',
      panelRepo: 'Repository',
      panelSearch: 'Search public repositories…',
      panelChoose: 'Choose a repository to browse.',
      panelBack: 'Up',
      panelIssues: 'Issues',
      panelPulls: 'Pull requests',
      panelRuns: 'Actions',
      panelInbox: 'Inbox',
      panelSecurity: 'Security',
      panelSecurityEmpty: 'No security alerts found.',
      panelSecurityDisabled: 'Security features are disabled or token lacks security scope.',
      panelSecurityFix: 'Fix with Agent',
      panelSecurityPlanSummary: 'Remediation plan',
      panelSecurityExistingPr: 'Existing PR',
      panelSecurityPatchedVersion: 'Fixed in',
      panelSecurityFile: 'File',
      panelSecurityCopyPrompt: 'Copy agent prompt',
      panelSecurityCopied: 'Prompt copied to clipboard',
      panelSecurityClipboardFailed: 'Could not copy prompt to clipboard',
      panelSecurityPlanUnavailable: 'Remediation plan unavailable',
      panelSecuritySteps: 'Recommended steps',
      panelChangelog: 'Changelog',
      panelChangelogEmpty: 'No conventional changelog entries found.',
      panelProjects: 'Projects',
      panelProjectsEmpty: 'No Projects v2 boards found for this repository or organization.',
      panelProjectsScopeHint: 'Projects v2 needs the project or read:project scope, or Projects permission on a fine-grained token.',
      panelProjectItemsEmpty: 'No items in this project.',
      panelProjectNoStatus: 'No status',
      panelMilestones: 'Milestones',
      panelMilestoneOverdue: 'Overdue',
      panelActionsHealth: 'Health & Caches',
      panelActionsHide: 'Hide health',
      panelOkRate: 'Success rate',
      panelP95: 'P95 duration',
      panelCacheUsage: 'Cache usage',
      panelCacheLimit: '10 GB limit',
      panelNoRuns: 'No completed runs to analyze yet.',
      panelFlaky: 'Flaky workflows',
      panelTopCaches: 'Largest caches',
      panelCachesEmpty: 'No Actions caches found.',
      panelMatrix: 'Matrix',
      panelMatrixEmpty: 'No repositories in the matrix yet.',
      panelMatrixRepo: 'Repository',
      panelMatrixStatus: 'Status',
      panelMatrixRelease: 'Release',
      panelMatrixNpm: 'npm',
      panelMatrixCi: 'CI',
      panelMatrixIssues: 'Issues',
      panelMatrixSelect: 'Select repository',
      panelMatrixStatusMode: 'Status',
      panelMatrixHygieneMode: 'Hygiene',
      panelMatrixOnlyIssues: 'Only with issues',
      panelMatrixScore: 'Hygiene score',
      panelMatrixHygieneIssues: 'Issues',
      panelMatrixHygieneEmpty: 'No repositories with hygiene issues found.',
      panelMatrixHygieneError: 'Hygiene audit failed',
      panelProjectsSelect: 'Select a project',
      scmAcceptBoth: 'Accept both',
      scmAcceptCurrent: 'Accept current',
      scmAcceptIncoming: 'Accept incoming',
      scmConflictDetected: 'Conflict markers detected',
      scmBisectActive: 'Bisect in progress',
      scmBisectStep: 'step',
      scmBisectLeft: 'left',
      scmBisectGood: 'Good',
      scmBisectBad: 'Bad',
      scmBisectSkip: 'Skip',
      scmBisectReset: 'Reset',
      scmPushGuardTitle: 'Push blocked by pre-push guardrails',
      scmPushGuardConfirm: 'Push anyway',
      scmPushGuardCancel: 'Cancel push',
      scmReflogToggle: 'Reflog Recovery',
      scmReflogTitle: 'Reflog Recovery',
      scmReflogLoading: 'Reading reflog…',
      scmReflogEmpty: 'No reflog entries',
      scmReflogError: 'Could not read reflog',
      scmRecoverToBranch: 'Recover to branch',
      scmRecoveryBranch: 'Recovery branch name',
      scmRecoveryCreate: 'Create branch',
      panelPrReviewBtn: 'Review',
      panelUnsignedCommits: 'Unsigned commits',
      panelPreview: 'Preview',
      panelPrBack: '← Pull requests',
      panelPrFilesChanged: 'Files changed',
      panelPrAddComment: 'Add comment',
      panelPrInsertSuggestion: 'Insert suggestion',
      panelPrSubmitReview: 'Submit review',
      panelPrApprove: 'Approve',
      panelPrComment: 'Comment',
      panelPrRequestChanges: 'Request changes',
      panelPrReviewBody: 'Review summary…',
      panelPrReply: 'Reply',
      panelPrReplyPlaceholder: 'Write a reply…',
      panelPrCommentPlaceholder: 'Leave a comment…',
      panelPrResolve: 'Resolve conversation',
      panelPrUnresolve: 'Unresolve conversation',
      panelPrResolved: 'Resolved',
      panelPrUnresolved: 'Unresolved',
      panelPrApplySuggestion: 'Apply suggestion',
      panelPrEmptyDiff: 'No diff hunks available for this file.',
      panelPrRefresh: 'Refresh',
      panelPrOpenWorktree: 'Open in Worktree',
      panelPrWorktreeTitle: 'Create an isolated worktree for this PR',
      panelPrWorktreePath: 'Worktree path',
      panelPrWorktreeConfirm: 'Create worktree',
      panelPrWorktreeCreated: 'Worktree created',
      panelPrWorktreeUse: 'Use in Source Control',
      panelPrWorktreeFailed: 'Could not create the worktree',
      panelCopyMarkdown: 'Copy Markdown',
      panelDiagnose: 'Diagnose',
      panelDiagnosing: 'Diagnosing…',
      panelDiagnoseAsk: 'Ask Agent to Diagnose & Fix',
      panelDiagnoseCopied: 'Prompt copied to clipboard!',
      panelPrAutoMerge: 'Auto-merge',
      panelPrInQueue: 'In Queue',
      panelReviewChecklist: 'Review Checklist',
      panelReviewChecklistProfile: 'Active profile',
      panelChecklistPass: 'Pass',
      panelChecklistWarn: 'Warn',
      panelChecklistFail: 'Fail',
      panelShareGist: 'Share as Gist',
      panelShareGistBusy: 'Sharing…',
      panelShareGistReady: 'Secret Gist created; link copied',
      panelShareGistCreated: 'Secret Gist created',
      panelShareGistLink: 'Open Gist',
      panelShareGistCopyFailed: 'Link created, but copying to clipboard failed',
      panelShareGistError: 'Share as Gist failed',
      panelRunArtifacts: 'Artifacts',
      panelRunArtifactsEmpty: 'No artifacts for this run.',
      panelRunArtifactExpired: 'expired',
      panelRunArtifactExpires: 'expires',
      panelRunArtifactsError: 'Artifacts unavailable',
      panelPrStack: 'Stack',
      panelPrStackParent: 'Parent',
      panelPrStackChild: 'Child',
      panelProfile: 'Profile',
      panelCodeowners: 'Code owners',
      panelInboxActionable: 'Actionable only',
      panelInboxMarkRead: 'Mark read',
      panelInboxNoActionable: 'No high-priority notifications.',
      panelInboxPriorityHigh: 'High',
      panelInboxPriorityNormal: 'Normal',
      panelInboxPriorityLow: 'Low',
      panelInboxRefresh: 'Refresh',
      panelSteps: 'Steps',
      panelFailedStep: 'Failed Step',
      panelOpen: 'Open in browser',
      panelEmpty: 'Nothing here yet.',
      panelLoading: 'Loading…',
      panelNoAccess: 'No GitHub access yet: configure a credential, sign in, or use the gh CLI.',
      prBarCreate: 'Create PR',
      prBarReview: 'Review',
      prBarMerge: 'Merge',
      prBarCopied: 'Instruction copied: paste it into the composer and send.',
      scmStageHunk: 'Stage Hunk',
      scmUnstageHunk: 'Unstage Hunk',
      scmHunk: 'Hunk',
      scmCherryPick: 'Cherry-pick',
      scmRevert: 'Revert',
      scmSubmodules: 'Submodules',
      scmSubmoduleUpdate: 'Update',
      scmSubmoduleUpdateAll: 'Update All Submodules',
      scmGraphTitle: 'Git Graph',
      scmGraphRefresh: 'Refresh Graph',
      scmGraphEmpty: 'No commit history available.',
      scmEventsConnected: 'Live updates active',
      scmCiRunSuccess: 'CI run succeeded',
      scmCiRunFailed: 'CI run failed',
      scmPrUpdated: 'PR updated',
      prBarCopyFailed: 'Could not copy; the instruction is in the title.',
    }

    const zh = {
      title: 'GitHub 操作',
      sub: '发布、标签、受保护的 API 直通、镜像发布与仓库设置。',
      cardHint: '令牌来自 DSH 凭据服务；设置里只保存凭据名称。',
      tokenEnv: '访问名称',
      tokenSource: '访问来源',
      tokenSourceHint: '"auto" 依次尝试 DSH 凭据、环境变量与 gh CLI 会话；固定为某一项则只使用该来源。',
      tokenEnvHint: '依次在 DSH 凭据、环境变量与 gh CLI 中查找该名称；取值本身不会保存在这里。',
      defaultRepository: '默认仓库',
      defaultRepositoryHint: '调用未指定仓库时使用的 owner/repo；留空表示每次都必须显式传入。',
      baseUrl: 'API 地址',
      baseUrlHint: 'GitHub Enterprise 时修改；默认使用公共 API。',
      profilesJson: '连接配置（JSON）',
      profilesJsonHint: '可选的 JSON 数组/对象配置：{ name, host, baseUrl, tokenEnv, tokenSource, defaultRepository }。只保存凭据名称，绝不保存令牌。',
      activeProfile: '当前配置',
      activeProfileHint: 'profilesJson 中的显式配置名称；留空则按 origin remote 主机匹配，再回退到基础设置。',
      timeoutMs: '请求超时（毫秒）',
      maxRetries: '读取失败重试次数',
      maxRetriesHint: '读取（GET/HEAD）在网络故障、超时或 5xx 时重试；写入不会自动重试。',
      reviewRules: '评审规则覆盖（JSON）',
      reviewRulesHint: '可选。sensitivePaths、sensitiveSeverity、attentionPaths、migrationPaths、testsRequired、sourcePatterns、testPatterns、largeDiffLines。',
      reviewPreset: '评审配置预设',
      reviewPresetHint: '内置评审规则配置：default、dsh-plugin、security-strict 或 frontend-ui。仓库的 .github/dsh-review.json 会覆盖它。',
      showPrBar: '显示 Pull Request 栏',
      showPrBarHint: '在对话输入框上方显示 Pull Request 状态和快捷操作。',
      showWorktreeButton: '显示 Open in Worktree',
      showWorktreeButtonHint: '在 PR 审查工作区显示 Open in Worktree 按钮和内联表单。',
      showProjectsTab: '显示 Projects 标签页',
      showProjectsTabHint: '在侧边栏显示 GitHub Projects v2 标签页和权限诊断。',
      showActionsHealth: '显示 CI 健康与缓存',
      showActionsHealthHint: '在 Actions 标签页显示 Health & Caches 开关和指标。',
      showSecurityFixButton: '显示 Fix with Agent',
      showSecurityFixButtonHint: '在安全标签页显示 Fix with Agent 按钮和修复摘要。',
      showHygieneMode: '显示 Hygiene 模式',
      showHygieneModeHint: '在矩阵标签页显示 Status / Hygiene 模式切换和 Only with issues 过滤器。',
      showAutoMergeBadge: '显示自动合并标记',
      showAutoMergeBadgeHint: '在 PR 评审工作区显示 Auto-merge 和 In Queue 标记。',
      showReviewChecklist: '显示评审清单',
      showReviewChecklistHint: '在 PR 评审工作区显示可折叠的评审清单和当前配置。',
      showShareGistButton: '显示 Share as Gist',
      showShareGistButtonHint: '在 CI 诊断和更新日志预览中显示 Share as Gist 按钮。',
      showRunArtifacts: '显示运行产物',
      showRunArtifactsHint: '在 Actions 标签页的 CI 运行卡片中显示包含大小和过期时间的产物列表。',
      showPrStack: '显示 PR 栈条',
      showPrStackHint: '在 PR 审查工作区显示包含父/子 PR 链接的栈导航条。',
      showProfileSelector: '显示配置选择器',
      showProfileSelectorHint: '在侧边栏 GitHub 面板头部显示当前连接配置和选择器。',
      showCodeowners: '显示 CODEOWNERS',
      showCodeownersHint: '在 PR 审查工作区显示变更文件所需的 CODEOWNERS 所有者。',
      showInboxActions: '显示收件箱控件',
      showInboxActionsHint: '在收件箱标签页显示 Actionable only 过滤器和 Mark read 按钮。',
      prePushGuardrails: '推送前保护检查',
      prePushGuardrailsHint: '从源代码管理推送前审计未推送提交中的密钥、大文件和冲突标记。阻断项需要显式确认。',
      interceptLinks: '跟踪对话中的 GitHub 链接',
      interceptLinksHint: '启用后，点击对话中的 github.com 链接会记住该仓库，供 GitHub 面板使用。链接仍会在浏览器中打开。',
      timeoutMsHint: '单个 GitHub 请求在被中断前允许的时长。',
      statusLoading: '正在读取设置…',
      statusUnavailable: '当前构建没有设置服务：这里无法编辑取值。',
      statusReadOnly: '本次会话中设置为只读。',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      savedPartial: '已保存，除了：',
      noChanges: '没有需要修改的内容。',
      invalidNumber: '请输入正数。',
      statusTitle: '访问状态',
      statusLoading: '正在检查访问…',
      statusNotConfigured: '尚未配置访问',
      statusError: '访问检查失败',
      statusSource: '来源',
      statusAccount: '账号',
      statusScopes: '权限范围',
      statusRate: '速率限制',
      statusCache: '读取缓存',
      statusRefresh: '重新检查',
      updateTitle: '插件版本',
      updateCurrent: '已安装',
      updateLatest: '可用',
      updateNew: '有可用更新',
      updateCurrentIsLatest: '已是最新',
      updateCheckFailed: '无法检查更新',
      updateButton: '更新插件',
      updateRunning: '更新中…',
      updateRestart: '已更新。请重启 DSH 以使用新版本。',
      updateFailed: '更新失败',
      updateUnavailable: '此运行环境不支持自动更新。',
      scmTitle: '源代码管理',
      scmRefresh: '刷新',
      scmLoading: '正在读取工作副本…',
      scmNotRepo: '当前工作区不是 git 仓库，这里没有可显示的内容。',
      scmError: '无法读取工作副本',
      scmStaged: '已暂存',
      scmChanges: '更改',
      scmUntracked: '未跟踪',
      scmConflicts: '冲突',
      scmNothing: '没有待提交内容：工作副本是干净的。',
      scmDiffEmpty: '该文件没有差异（可能是二进制或未跟踪）。',
      scmBranches: '分支',
      scmTags: '标签',
      scmStashes: '暂存',
      scmInProgress: '进行中',
      scmNoUpstream: '无上游',
      scmCommit: '提交',
      scmCommitPush: '提交并推送',
      scmSync: '同步',
      scmAmend: '修补',
      scmMessage: '提交信息',
      scmStage: '暂存',
      scmUnstage: '取消暂存',
      scmDiscard: '放弃更改',
      scmConfirm: '确认？',
      scmNewBranch: '新分支',
      scmCreate: '创建',
      scmDelete: '删除',
      scmSwitch: '切换',
      scmStashSave: '保存 stash',
      scmStashView: '差异',
      scmStashApply: '应用',
      scmStashPop: '弹出',
      scmStashDrop: '删除',
      scmContinue: '继续',
      scmAbort: '中止',
      scmWorking: '执行中…',
      scmActionFailed: 'git 拒绝',
      scmNoChanges: '没有已暂存或已修改的内容',
      scmBehindHint: '落后于上游：同步会先 rebase 拉取，再推送',
      scmPushBranch: '推送分支',
      scmWorktrees: '工作树',
      scmRepoPath: '仓库路径（可选）',
      scmRepoPathHint: '绝对路径；留空则使用会话工作区',
      prBarBranch: '→',
      prBarCommits: '个提交领先',
      panelTitle: 'GitHub',
      panelRepo: '仓库',
      panelSearch: '搜索公开仓库…',
      panelChoose: '请选择要浏览的仓库。',
      panelBack: '上一级',
      panelIssues: 'Issue',
      panelPulls: 'Pull request',
      panelRuns: 'Actions',
      panelInbox: '收件箱',
      panelSecurity: '安全',
      panelSecurityEmpty: '未发现安全警报。',
      panelSecurityDisabled: '安全功能已禁用或令牌缺少安全权限。',
      panelSecurityFix: '用 Agent 修复',
      panelSecurityPlanSummary: '修复计划',
      panelSecurityExistingPr: '现有 PR',
      panelSecurityPatchedVersion: '修复版本',
      panelSecurityFile: '文件',
      panelSecurityCopyPrompt: '复制 Agent 提示',
      panelSecurityCopied: '提示已复制到剪贴板',
      panelSecurityClipboardFailed: '无法复制提示到剪贴板',
      panelSecurityPlanUnavailable: '修复计划不可用',
      panelSecuritySteps: '推荐步骤',
      panelChangelog: '更新日志',
      panelChangelogEmpty: '未找到常规提交更新日志记录。',
      panelProjects: '项目',
      panelProjectsEmpty: '此仓库或组织未找到 Projects v2 看板。',
      panelProjectsScopeHint: 'Projects v2 需要 project 或 read:project 权限，细粒度令牌需要 Projects 权限。',
      panelProjectItemsEmpty: '此项目没有条目。',
      panelProjectNoStatus: '无状态',
      panelMilestones: '里程碑',
      panelMilestoneOverdue: '已逾期',
      panelActionsHealth: '健康与缓存',
      panelActionsHide: '隐藏健康',
      panelOkRate: '成功率',
      panelP95: 'P95 时长',
      panelCacheUsage: '缓存占用',
      panelCacheLimit: '10 GB 上限',
      panelNoRuns: '暂无可分析的已完成运行。',
      panelFlaky: '不稳定工作流',
      panelTopCaches: '最大缓存',
      panelCachesEmpty: '未找到 Actions 缓存。',
      panelMatrix: '矩阵',
      panelMatrixEmpty: '矩阵中暂无仓库。',
      panelMatrixRepo: '仓库',
      panelMatrixStatus: '状态',
      panelMatrixRelease: '发布',
      panelMatrixNpm: 'npm',
      panelMatrixCi: 'CI',
      panelMatrixIssues: 'Issue',
      panelMatrixSelect: '选择仓库',
      panelMatrixStatusMode: '状态',
      panelMatrixHygieneMode: '卫生',
      panelMatrixOnlyIssues: '仅有问题的',
      panelMatrixScore: '卫生评分',
      panelMatrixHygieneIssues: '问题',
      panelMatrixHygieneEmpty: '未发现卫生问题仓库。',
      panelMatrixHygieneError: '卫生审计失败',
      panelProjectsSelect: '选择项目',
      scmAcceptBoth: '同时接受',
      scmAcceptCurrent: '采用当前',
      scmAcceptIncoming: '采用传入',
      scmConflictDetected: '检测到冲突标记',
      scmBisectActive: '二分查找进行中',
      scmBisectStep: '步骤',
      scmBisectLeft: '剩余',
      scmBisectGood: 'Good',
      scmBisectBad: 'Bad',
      scmBisectSkip: 'Skip',
      scmBisectReset: 'Reset',
      scmPushGuardTitle: '推送前保护检查阻止了推送',
      scmPushGuardConfirm: '仍然推送',
      scmPushGuardCancel: '取消推送',
      scmReflogToggle: 'Reflog 恢复',
      scmReflogTitle: 'Reflog 恢复',
      scmReflogLoading: '正在读取 reflog…',
      scmReflogEmpty: '没有 reflog 记录',
      scmReflogError: '无法读取 reflog',
      scmRecoverToBranch: '恢复到分支',
      scmRecoveryBranch: '恢复分支名称',
      scmRecoveryCreate: '创建分支',
      panelPrReviewBtn: '评审',
      panelUnsignedCommits: '未签名提交',
      panelPreview: '预览',
      panelPrBack: '← 返回 PR 列表',
      panelPrFilesChanged: '变更文件',
      panelPrAddComment: '添加行评论',
      panelPrInsertSuggestion: '插入修改建议',
      panelPrSubmitReview: '提交评审',
      panelPrApprove: '批准',
      panelPrComment: '评论',
      panelPrRequestChanges: '请求修改',
      panelPrReviewBody: '评审总结…',
      panelPrReply: '回复',
      panelPrReplyPlaceholder: '填写回复…',
      panelPrCommentPlaceholder: '填写评论…',
      panelPrResolve: '解决讨论',
      panelPrUnresolve: '重新打开讨论',
      panelPrResolved: '已解决',
      panelPrUnresolved: '未解决',
      panelPrApplySuggestion: '应用建议',
      panelPrEmptyDiff: '该文件无可显示的差异代码块。',
      panelPrRefresh: '刷新',
      panelPrOpenWorktree: '在 Worktree 中打开',
      panelPrWorktreeTitle: '为此 PR 创建隔离的 worktree',
      panelPrWorktreePath: 'Worktree 路径',
      panelPrWorktreeConfirm: '创建 worktree',
      panelPrWorktreeCreated: '已创建 worktree',
      panelPrWorktreeUse: '在源代码管理中使用',
      panelPrWorktreeFailed: '无法创建 worktree',
      panelCopyMarkdown: '复制 Markdown',
      panelDiagnose: '诊断',
      panelDiagnosing: '诊断中…',
      panelDiagnoseAsk: '请智能体诊断并修复',
      panelDiagnoseCopied: '提示词已复制到剪贴板！',
      panelPrAutoMerge: '自动合并',
      panelPrInQueue: '排队中',
      panelReviewChecklist: '评审清单',
      panelReviewChecklistProfile: '当前配置',
      panelChecklistPass: '通过',
      panelChecklistWarn: '警告',
      panelChecklistFail: '失败',
      panelShareGist: '分享为 Gist',
      panelShareGistBusy: '分享中…',
      panelShareGistReady: '已创建私密 Gist 并复制链接',
      panelShareGistCreated: '已创建私密 Gist',
      panelShareGistLink: '打开 Gist',
      panelShareGistCopyFailed: '链接已创建，但复制到剪贴板失败',
      panelShareGistError: '分享为 Gist 失败',
      panelRunArtifacts: '产物',
      panelRunArtifactsEmpty: '该次运行没有产物。',
      panelRunArtifactExpired: '已过期',
      panelRunArtifactExpires: '到期',
      panelRunArtifactsError: '无法获取产物',
      panelPrStack: '栈',
      panelPrStackParent: '父 PR',
      panelPrStackChild: '子 PR',
      panelProfile: '配置',
      panelCodeowners: '代码所有者',
      panelInboxActionable: '仅可操作',
      panelInboxMarkRead: '标为已读',
      panelInboxNoActionable: '没有高优先级通知。',
      panelInboxPriorityHigh: '高',
      panelInboxPriorityNormal: '中',
      panelInboxPriorityLow: '低',
      panelInboxRefresh: '刷新',
      panelSteps: '步骤',
      panelFailedStep: '失败步骤',
      panelOpen: '在浏览器中打开',
      panelEmpty: '这里还没有内容。',
      panelLoading: '加载中…',
      panelNoAccess: '尚未配置 GitHub 访问：请设置凭据、登录或使用 gh CLI。',
      prBarCreate: '创建 PR',
      prBarReview: '评审',
      prBarMerge: '合并',
      prBarCopied: '指令已复制：粘贴到输入框并发送。',
      scmStageHunk: '暂存代码块',
      scmUnstageHunk: '取消暂存块',
      scmHunk: '代码块',
      scmCherryPick: '择优拣选',
      scmRevert: '还原提交',
      scmSubmodules: '子模块',
      scmSubmoduleUpdate: '更新',
      scmSubmoduleUpdateAll: '更新所有子模块',
      scmGraphTitle: 'Git 提交图',
      scmGraphRefresh: '刷新提交图',
      scmGraphEmpty: '暂无可用的提交历史。',
      scmEventsConnected: '实时更新已连接',
      scmCiRunSuccess: 'CI 运行成功',
      scmCiRunFailed: 'CI 运行失败',
      scmPrUpdated: 'PR 已更新',
      prBarCopyFailed: '复制失败；指令在提示中。',
    }

    let ChevronIcon = null
    try {
      const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
      ChevronIcon = primitives && (primitives.IconChevronDownOutline14 || primitives.IconChevronDownOutline)
    } catch {
      ChevronIcon = null
    }

    const FALLBACK_CHEVRON = React.createElement(
      'svg',
      { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': 'true' },
      React.createElement('path', { d: 'M3.5 5.25L7 8.75L10.5 5.25' }),
    )


    /**
     * Source Control tab: what the working copy looks like right now.
     *
     * Reads only. Data comes from the host route on the session workspace; nothing here writes
     * to the repository, so a change always starts with an explicit human action.
     */
    function SourceControlView(props) {
      ensureCss()
      const t = props.t || ((key) => key)
      const [state, setState] = React.useState({ phase: 'loading' })
      const [selected, setSelected] = React.useState(null)
      const [diff, setDiff] = React.useState({ phase: 'idle', text: '' })
      const [busy, setBusy] = React.useState('')
      const [actionError, setActionError] = React.useState('')
      const [message, setMessage] = React.useState('')
      const [amend, setAmend] = React.useState(false)
      const [confirming, setConfirming] = React.useState('')
      const [pushGuard, setPushGuard] = React.useState(null)
      const [reflogState, setReflogState] = React.useState({ phase: 'idle', entries: [], open: false, error: '' })
      const [recoverEntry, setRecoverEntry] = React.useState(null)
      const [branchName, setBranchName] = React.useState('')
      const [stashMessage, setStashMessage] = React.useState('')
      const [mirrorStatus, setMirrorStatus] = React.useState(null)
      const [showGraph, setShowGraph] = React.useState(false)
      const [graphData, setGraphData] = React.useState({ phase: 'idle', entries: [] })
      const [toasts, setToasts] = React.useState([])
      const [prNote, setPrNote] = React.useState('')
      const [repoPath, setRepoPath] = React.useState(() => {
        try { return localStorage.getItem('gho-scm-cwd') || '' } catch { return '' }
      })

      // The tab reads the session workspace by default; an explicit path lets it look at any
      // repository the local user names.
      const cwdQuery = repoPath ? `cwd=${encodeURIComponent(repoPath)}` : ''
      const rememberPath = (value) => {
        setRepoPath(value)
        try { value ? localStorage.setItem('gho-scm-cwd', value) : localStorage.removeItem('gho-scm-cwd') } catch (err) { void err; /* private mode */ }
      }

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const onCwd = (event) => {
          const value = event && event.detail ? String(event.detail) : ''
          if (value) setRepoPath(value)
        }
        window.addEventListener('dsh-github-ops:scm-cwd', onCwd)
        return () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('dsh-github-ops:scm-cwd', onCwd)
          }
        }
      }, [])

      const load = React.useCallback(() => {
        setState({ phase: 'loading' })
        if (typeof fetch !== 'function') {
          setState({ phase: 'error', message: 'fetch is unavailable in this client' })
          return
        }
        fetchWithTimeout(cwdQuery ? `${SCM_PATH}?${cwdQuery}` : SCM_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setState({ phase: 'ready', payload }))
          .catch((err) => setState({ phase: 'error', message: String((err && err.message) || err) }))
        fetchWithTimeout(cwdQuery ? `${MIRROR_PATH}?${cwdQuery}` : MIRROR_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : null))
          .then((data) => setMirrorStatus(data))
          .catch(() => setMirrorStatus(null))
      }, [repoPath])

      React.useEffect(() => { load() }, [load])
      const loadReflog = React.useCallback(() => {
        setReflogState((prev) => ({ ...prev, phase: 'loading', open: true, error: '' }))
        const url = `${SCM_PATH}?what=reflog&limit=40${cwdQuery ? `&${cwdQuery}` : ''}`
        fetchWithTimeout(url, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setReflogState({ phase: 'ready', entries: Array.isArray(payload.entries) ? payload.entries : [], open: true, error: '' }))
          .catch((err) => setReflogState({ phase: 'error', entries: [], open: true, error: String((err && err.message) || err) }))
      }, [cwdQuery])
      const toggleReflog = () => {
        const next = !reflogState.open
        setRecoverEntry(null)
        setReflogState((prev) => ({ ...prev, open: next }))
        if (next) loadReflog()
      }
      const loadGraph = React.useCallback(() => {
        setGraphData((prev) => ({ ...prev, phase: 'loading' }))
        fetchWithTimeout(`/dsh-github-ops/graph?limit=15${cwdQuery ? `&${cwdQuery}` : ''}`, { headers: { accept: 'application/json' } })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((data) => setGraphData({ phase: 'ready', entries: data.entries || [] }))
          .catch((err) => setGraphData({ phase: 'error', entries: [], error: String((err && err.message) || err) }))
      }, [cwdQuery])

      React.useEffect(() => {
        if (typeof EventSource === 'undefined') return
        let es = null
        try {
          es = new EventSource('/dsh-github-ops/events')
          es.addEventListener('ci_status', (e) => {
            try {
              const data = JSON.parse(e.data)
              const title = data.conclusion === 'success' ? t('scmCiRunSuccess') : t('scmCiRunFailed')
              const msg = `${data.name || 'CI'} #${data.id} (${data.conclusion || data.status})`
              const tid = Date.now() + Math.random()
              setToasts((prev) => [...prev, { id: tid, type: data.conclusion === 'success' ? 'success' : 'warn', title, message: msg }])
              setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== tid)), 5000)
              load()
            } catch (err) { void err; /* ignore malformed run_status event */ }
          })
          es.addEventListener('pr_status', (e) => {
            try {
              const data = JSON.parse(e.data)
              const title = t('scmPrUpdated')
              const msg = `PR #${data.number}: ${data.title || ''}`
              const tid = Date.now() + Math.random()
              setToasts((prev) => [...prev, { id: tid, type: 'info', title, message: msg }])
              setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== tid)), 5000)
              load()
            } catch (err) { void err; /* ignore malformed pr_status event */ }
          })
        } catch (err) { void err; /* EventSource unavailable or unsupported */ }
        return () => { if (es) es.close() }
      }, [load, t])


      const copyPrInstruction = (kind) => {
        const p = state.payload || {}
        const repo = p.cwd ? ` (workspace ${p.cwd})` : ''
        let text = ''
        if (kind === 'create') {
          text = `Create a GitHub pull request from ${p.branch}${p.upstream ? ` into ${p.upstream.replace(/^[^/]+\//, '')}` : ''}: call pr_create with head=${p.branch}${repo}.`
        } else if (kind === 'review') {
          text = `Review the open pull request of ${p.branch}: call gh_review and then ci_run, and summarise the findings.`
        } else {
          text = `Merge the pull request of ${p.branch} after the review: call pr_merge.`
        }
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
            setPrNote(t('prBarCopied'))
            setTimeout(() => setPrNote(''), 4000)
            return
          }
          throw new Error('clipboard unavailable')
        } catch {
          setPrNote(`${t('prBarCopyFailed')} ${text}`)
          setTimeout(() => setPrNote(''), 6000)
        }
      }

      // Every write is one named action; the host validates it and runs argv, never a shell.
      const runAction = (action, args) => {
        if (typeof fetch !== 'function') return
        setBusy(action)
        setActionError('')
        fetchWithTimeout(SCM_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(repoPath ? { action, args: args || {}, cwd: repoPath } : { action, args: args || {} }),
        }, 120000)
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => {
            setBusy('')
            setConfirming('')
            if (!payload || payload.ok !== true) setActionError((payload && payload.error) || t('scmActionFailed'))
            load()
            if (selected && selected.path && !selected.isStash) {
              openDiff(selected, selected.staged)
            }
          })
          .catch((err) => { setBusy(''); setActionError(String((err && err.message) || err)) })
      }

      // Destructive actions ask twice: the first click arms the button, the second runs it.
      const armed = (key, action, args) => {
        if (confirming !== key) { setConfirming(key); return }
        setConfirming('')
        runAction(action, args)
      }

      const guardedPush = (action, args) => {
        if (typeof fetch !== 'function') return
        setActionError('')
        setBusy('preflight')
        const url = cwdQuery ? `${SCM_PATH}?preflight=push&${cwdQuery}` : `${SCM_PATH}?preflight=push`
        fetchWithTimeout(url, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((report) => {
            setBusy('')
            if (report && report.blockingCount > 0) {
              setPushGuard({ action, args: args || {}, report })
              return
            }
            runAction(action, args)
          })
          .catch(() => { setBusy(''); runAction(action, args) })
      }

      
      const runMirrorSync = () => {
        if (typeof fetch !== 'function') return
        setBusy('mirrorSync')
        setActionError('')
        fetchWithTimeout(MIRROR_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(repoPath ? { confirm: true, cwd: repoPath } : { confirm: true }),
        }, 120000)
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then(() => { setBusy(''); setConfirming(''); load() })
          .catch((err) => { setBusy(''); setActionError(String((err && err.message) || err)) })
      }

      const openDiff = (file, staged) => {
        setSelected({ path: file.path, staged })
        setDiff({ phase: 'loading', text: '', hunks: [], hasConflicts: false, conflicts: [], staged })
        const query = `?file=${encodeURIComponent(file.path)}${staged ? '&staged=1' : ''}${cwdQuery ? `&${cwdQuery}` : ''}`
        fetchWithTimeout(SCM_PATH + query, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setDiff({
            phase: 'ready',
            text: payload.diff || '',
            hunks: payload.hunks || [],
            staged,
            hasConflicts: Boolean(payload.hasConflicts || (file.status === 'U') || (payload.diff && payload.diff.includes('<<<<<<<'))),
            conflicts: payload.conflicts || [],
          }))
          .catch((err) => setDiff({ phase: 'error', text: String((err && err.message) || err), hunks: [], hasConflicts: false, staged }))
      }

      const resolveConflict = (choice, blockIndex) => {
        if (!selected || !selected.path) return
        const args = { path: selected.path, choice }
        if (blockIndex !== undefined && blockIndex !== null) args.blockIndex = blockIndex
        runAction('resolveConflict', args)
      }

      const openStashDiff = (stashRef) => {
        setSelected({ path: stashRef, isStash: true })
        setDiff({ phase: 'loading', text: '' })
        const query = `?stash=${encodeURIComponent(stashRef)}${cwdQuery ? `&${cwdQuery}` : ''}`
        fetchWithTimeout(SCM_PATH + query, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setDiff({ phase: 'ready', text: payload.diff || '' }))
          .catch((err) => setDiff({ phase: 'error', text: String((err && err.message) || err) }))
      }

      const button = (label, onClick, options) => React.createElement('button', {
        type: 'button',
        className: `gho-scm-btn${options && options.warn ? ' gho-scm-btn-warn' : ''}`,
        disabled: Boolean(busy) || Boolean(options && options.disabled),
        onClick,
      }, label)

      const fileRow = (file, staged) => {
        const discardKey = `discard:${file.path}`
        return React.createElement('div', {
          key: `${staged ? 's' : 'w'}-${file.path}`,
          className: 'gho-scm-file',
          role: 'button',
          tabIndex: 0,
          'aria-selected': selected && selected.path === file.path && selected.staged === staged,
          onClick: () => openDiff(file, staged),
          onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') openDiff(file, staged) },
        },
          React.createElement('span', { className: 'gho-scm-badge' }, file.status),
          React.createElement('span', { className: 'gho-scm-path' }, file.renamedFrom ? `${file.renamedFrom} → ${file.path}` : file.path),
          React.createElement('span', { className: 'gho-scm-actions' },
            staged
              ? button(t('scmUnstage'), () => runAction('unstage', { path: file.path }))
              : button(t('scmStage'), () => runAction('stage', { path: file.path })),
            button(confirming === discardKey ? t('scmConfirm') : t('scmDiscard'), () => armed(discardKey, 'discard', { path: file.path, confirm: true }), { warn: true }),
          ),
        )
      }

      const group = (title, files, staged) => (files && files.length
        ? React.createElement('div', { className: 'gho-scm-group', key: title },
          React.createElement('div', { className: 'gho-scm-group-head' }, `${title} (${files.length})`),
          files.map((file) => fileRow(file, staged)),
        )
        : null)

      if (state.phase === 'loading') return React.createElement('div', { className: 'gho-scm' }, t('scmLoading'))
      if (state.phase === 'error') {
        return React.createElement('div', { className: 'gho-scm' },
          React.createElement('div', { className: 'gho-scm-group-head' }, t('scmError')),
          React.createElement('div', { className: 'gho-scm-meta' }, state.message),
          button(t('scmRefresh'), load),
        )
      }
      const payload = state.payload || {}
      if (!payload.isRepository) {
        return React.createElement('div', { className: 'gho-scm' },
          React.createElement('div', { className: 'gho-scm-group-head' }, t('scmNotRepo')),
          payload.error ? React.createElement('div', { className: 'gho-scm-meta' }, payload.error) : null,
          button(t('scmRefresh'), load),
        )
      }
      const files = payload.files || { staged: [], changes: [], untracked: [], unmerged: [], total: 0 }
      const clean = !files.total
      const canCommit = files.staged.length > 0 && message.trim().length > 0 && !busy
      const ahead = payload.ahead || 0
      const behind = payload.behind || 0

      const commitBar = React.createElement('div', { className: 'gho-scm-bar' },
        React.createElement('input', {
          type: 'text',
          value: message,
          placeholder: t('scmMessage'),
          onChange: (event) => setMessage(event.target.value),
          onKeyDown: (event) => { if (event.key === 'Enter' && canCommit) runAction('commit', { message, amend }) },
        }),
        React.createElement('label', { className: 'gho-scm-check' },
          React.createElement('input', { type: 'checkbox', checked: amend, onChange: (event) => setAmend(event.target.checked) }),
          t('scmAmend'),
        ),
        button(t('scmCommit'), () => runAction('commit', { message, amend }), { disabled: !canCommit }),
        button(t('scmCommitPush'), () => guardedPush('commit', { message, amend, push: true }), { disabled: !canCommit }),
        button(behind > 0 ? t('scmSync') : t('scmPushBranch'), () => guardedPush(behind > 0 ? 'sync' : 'push', {}), { disabled: Boolean(busy) || (ahead === 0 && behind === 0) }),
      )

      const prBar = (payload.isRepository && payload.upstream)
        ? React.createElement('div', { className: 'gho-scm-bar' },
            React.createElement('span', { className: 'gho-scm-counts' },
              `PR: ${payload.branch}${payload.upstream ? ` → ${payload.upstream.replace(/^[^/]+\//, '')}` : ''}${ahead > 0 ? ` (↑${ahead})` : ''}`
            ),
            button(t('prBarCreate'), () => copyPrInstruction('create')),
            button(t('prBarReview'), () => copyPrInstruction('review')),
            button(t('prBarMerge'), () => copyPrInstruction('merge')),
            prNote ? React.createElement('span', { className: 'gho-prbar-note' }, prNote) : null,
          )
        : null

      const mergeBar = payload.mergeState && payload.mergeState.inProgress
        ? React.createElement('div', { className: 'gho-scm-bar' },
          React.createElement('span', null, `${t('scmInProgress')}: ${payload.mergeState.kind}`),
          button(t('scmContinue'), () => runAction('continue', { verb: payload.mergeState.kind })),
          button(confirming === 'abort' ? t('scmConfirm') : t('scmAbort'), () => armed('abort', 'abort', { verb: payload.mergeState.kind, confirm: true }), { warn: true }),
        )
        : null

      const reflogSection = reflogState.open
        ? React.createElement('div', { className: 'gho-reflog' },
          React.createElement('div', { className: 'gho-scm-group-head' }, `${t('scmReflogTitle')} (${reflogState.phase === 'ready' ? reflogState.entries.length : 0})`),
          reflogState.phase === 'loading' ? React.createElement('div', { className: 'gho-scm-meta' }, t('scmReflogLoading')) : null,
          reflogState.phase === 'error' ? React.createElement('div', { className: 'gho-scm-meta gho-scm-error' }, `${t('scmReflogError')}: ${reflogState.error}`) : null,
          reflogState.phase === 'ready' && reflogState.entries.length === 0 ? React.createElement('div', { className: 'gho-scm-meta' }, t('scmReflogEmpty')) : null,
          reflogState.entries.map((entry) => React.createElement('div', { key: `${entry.selector}|${entry.sha}`, className: 'gho-reflog-row' },
            React.createElement('span', { className: 'gho-reflog-sha' }, entry.shortSha),
            React.createElement('span', { className: 'gho-reflog-sel' }, entry.selector),
            React.createElement('span', { className: 'gho-reflog-action' }, entry.action),
            React.createElement('span', { className: 'gho-reflog-time' }, entry.relativeTime),
            button(t('scmRecoverToBranch'), () => {
              if (recoverEntry && recoverEntry.sha === entry.sha) setRecoverEntry(null)
              else setRecoverEntry({ sha: entry.sha, shortSha: entry.shortSha, branch: `recovery/${entry.shortSha}` })
            }, { disabled: Boolean(busy) }),
            recoverEntry && recoverEntry.sha === entry.sha
              ? React.createElement('span', { className: 'gho-reflog-recover' },
                  React.createElement('input', {
                    type: 'text',
                    value: recoverEntry.branch,
                    placeholder: t('scmRecoveryBranch'),
                    onChange: (event) => setRecoverEntry({ ...recoverEntry, branch: event.target.value }),
                  }),
                  button(t('scmRecoveryCreate'), () => {
                    const target = recoverEntry
                    setRecoverEntry(null)
                    runAction('recoverBranch', { branch: target.branch, sha: target.sha })
                  }, { disabled: Boolean(busy) }),
                )
              : null,
          )),
        )
        : null

      const bisectState = payload.bisect && payload.bisect.active ? payload.bisect : null
      const bisectBar = bisectState
        ? React.createElement('div', { className: 'gho-scm-bar' },
          React.createElement('span', null, `${t('scmBisectActive')}: ${t('scmBisectStep')} ${bisectState.currentStep || 1}${bisectState.estimatedRemaining !== null && bisectState.estimatedRemaining !== undefined ? ` · ~${bisectState.estimatedRemaining} ${t('scmBisectLeft')}` : ''}`),
          button(t('scmBisectGood'), () => runAction('bisectGood', {}), { disabled: Boolean(busy) }),
          button(t('scmBisectBad'), () => runAction('bisectBad', {}), { disabled: Boolean(busy) }),
          button(t('scmBisectSkip'), () => runAction('bisectSkip', {}), { disabled: Boolean(busy) }),
          button(t('scmBisectReset'), () => runAction('bisectReset', {}), { disabled: Boolean(busy), warn: true }),
        )
        : null

      const pushGuardCard = pushGuard
        ? React.createElement('div', { className: 'gho-scm-push-guard' },
          React.createElement('div', { className: 'gho-conflict-title' }, t('scmPushGuardTitle')),
          React.createElement('div', { className: 'gho-scm-meta' }, `${(pushGuard.report.findings || []).length} finding(s) · ${pushGuard.report.blockingCount} blocking`),
          React.createElement('ul', { className: 'gho-scm-push-findings' },
            (pushGuard.report.findings || []).slice(0, 20).map((finding, index) => React.createElement('li', { key: index },
              `${finding.severity} · ${finding.rule}${finding.file ? ` · ${finding.file}${finding.line ? `:${finding.line}` : ''}` : ''}${finding.commit ? ` · ${finding.commit}` : ''} — ${finding.detail}`,
            )),
          ),
          React.createElement('div', { className: 'gho-conflict-actions' },
            button(t('scmPushGuardConfirm'), () => { const pending = pushGuard; setPushGuard(null); if (pending) runAction(pending.action, pending.args) }, { warn: true }),
            button(t('scmPushGuardCancel'), () => setPushGuard(null)),
          ),
        )
        : null

      const branchBar = React.createElement('div', { className: 'gho-scm-bar' },
        React.createElement('input', {
          type: 'text',
          value: branchName,
          placeholder: t('scmNewBranch'),
          onChange: (event) => setBranchName(event.target.value),
        }),
        button(t('scmCreate'), () => runAction('branchCreate', { branch: branchName }), { disabled: !branchName.trim() || Boolean(busy) }),
        (payload.branches || []).filter((b) => !b.current).slice(0, 6).map((b) => button(
          confirming === `branch:${b.name}` ? `${b.name}: ${t('scmConfirm')}` : `${t('scmSwitch')} ${b.name}`,
          () => armed(`branch:${b.name}`, 'branchCheckout', { branch: b.name }),
        )),
        (payload.branches || []).filter((b) => !b.current).slice(0, 6).map((b) => button(
          confirming === `del:${b.name}` ? `${t('scmDelete')}?` : `${t('scmDelete')} ${b.name}`,
          () => armed(`del:${b.name}`, 'branchDelete', { branch: b.name, confirm: true }),
          { warn: true },
        )),
      )

      
      const mirrorBar = mirrorStatus ? React.createElement('div', { className: 'gho-scm-bar' },
        React.createElement('span', { className: 'gho-scm-counts' },
          mirrorStatus.inSync
            ? `Mirror: in sync (${mirrorStatus.sourceHead ? mirrorStatus.sourceHead.slice(0, 7) : 'clean'})`
            : `Mirror: ↑${mirrorStatus.ahead || 0} (${mirrorStatus.unpushedTags && mirrorStatus.unpushedTags.length ? `${mirrorStatus.unpushedTags.length} unpushed tags` : 'ahead'})`
        ),
        button(
          confirming === 'mirrorSync' ? t('scmConfirm') : 'Sync Mirror',
          () => {
            if (confirming !== 'mirrorSync') { setConfirming('mirrorSync'); return }
            runMirrorSync()
          },
          { disabled: Boolean(busy) || (mirrorStatus.inSync && (!mirrorStatus.unpushedTags || mirrorStatus.unpushedTags.length === 0)) }
        ),
      ) : null

      const graphBar = React.createElement('div', { className: 'gho-scm-bar' },
        button(
          showGraph ? `${t('scmGraphTitle')} ▾` : `${t('scmGraphTitle')} ▸`,
          () => {
            const next = !showGraph
            setShowGraph(next)
            if (next && graphData.phase === 'idle') loadGraph()
          },
        ),
        showGraph ? button(t('scmGraphRefresh'), loadGraph, { disabled: graphData.phase === 'loading' }) : null,
      )

      const graphView = showGraph
        ? React.createElement('div', { className: 'gho-git-graph' },
            graphData.phase === 'loading'
              ? React.createElement('div', { className: 'gho-scm-meta' }, t('scmLoading'))
              : (graphData.entries && graphData.entries.length > 0
                  ? graphData.entries.map((entry, idx) => {
                      const sha = entry.hash || entry.sha
                      const subject = entry.subject || entry.message
                      return React.createElement('div', { key: sha || idx, className: 'gho-graph-row' },
                        entry.graph ? React.createElement('span', { className: 'gho-graph-conn' }, entry.graph) : null,
                        sha ? React.createElement('span', { className: 'gho-graph-sha' }, sha.slice(0, 7)) : null,
                        entry.refs && entry.refs.length ? React.createElement('span', { className: 'gho-graph-refs' }, entry.refs.map((r, rIdx) => React.createElement('span', { key: rIdx, className: 'gho-graph-ref' }, r))) : null,
                        subject ? React.createElement('span', { className: 'gho-graph-msg' }, subject) : null,
                        sha ? React.createElement('span', { className: 'gho-scm-actions' },
                          button(
                            confirming === `cp:${sha}` ? t('scmConfirm') : t('scmCherryPick'),
                            () => armed(`cp:${sha}`, 'cherry_pick', { commit: sha, confirm: true }),
                          ),
                          button(
                            confirming === `rev:${sha}` ? t('scmConfirm') : t('scmRevert'),
                            () => armed(`rev:${sha}`, 'revert', { commit: sha, confirm: true }),
                            { warn: true },
                          ),
                        ) : null,
                        entry.date ? React.createElement('span', { className: 'gho-graph-meta' }, entry.date) : null,
                      )
                    })
                  : React.createElement('div', { className: 'gho-scm-meta' }, t('scmGraphEmpty'))
                )
          )
        : null

      const submoduleBar = (payload.submodules && payload.submodules.length > 0)
        ? React.createElement('div', { className: 'gho-scm-bar' },
            React.createElement('span', { className: 'gho-scm-counts' }, t('scmSubmodules')),
            button(t('scmSubmoduleUpdateAll'), () => runAction('submodule_update', {})),
            payload.submodules.map((sm, smIdx) => React.createElement('span', { key: sm.path || smIdx, style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
              React.createElement('span', { className: 'gho-scm-path' }, `${sm.path} (${sm.shortCommit || ''})`),
              React.createElement('span', { className: `gho-badge gho-badge-${sm.status === 'in-sync' ? 'healthy' : (sm.status === 'conflict' ? 'failing' : 'building')}` }, sm.status),
              button(t('scmSubmoduleUpdate'), () => runAction('submodule_update', { path: sm.path })),
            )),
          )
        : null

      const worktreeBar = (payload.worktrees && payload.worktrees.length > 0)
        ? React.createElement('div', { className: 'gho-scm-bar' },
          React.createElement('span', { className: 'gho-scm-counts' }, t('scmWorktrees')),
          payload.worktrees.map((wt) => {
            const label = wt.branch ? `${wt.branch} (${wt.path.split('/').pop()})` : (wt.path.split('/').pop() || wt.path)
            const isCurrent = wt.path === payload.cwd
            return button(
              isCurrent ? `● ${label}` : label,
              () => { if (!isCurrent) rememberPath(wt.path) },
              { disabled: isCurrent || Boolean(busy) },
            )
          }),
        )
        : null

      const stashBar = React.createElement('div', { className: 'gho-scm-bar' },
        React.createElement('input', {
          type: 'text',
          value: stashMessage,
          placeholder: t('scmStashSave'),
          onChange: (event) => setStashMessage(event.target.value),
        }),
        button(t('scmStashSave'), () => runAction('stashPush', { message: stashMessage }), { disabled: Boolean(busy) }),
        (payload.stashes || []).slice(0, 4).map((entry) => button(`${t('scmStashView')} ${entry.ref}`, () => openStashDiff(entry.ref))),
        (payload.stashes || []).slice(0, 4).map((entry) => button(`${t('scmStashApply')} ${entry.ref}`, () => runAction('stashApply', { ref: entry.ref }))),
        (payload.stashes || []).slice(0, 4).map((entry) => button(`${t('scmStashPop')} ${entry.ref}`, () => runAction('stashPop', { ref: entry.ref }))),
        (payload.stashes || []).slice(0, 4).map((entry) => button(
          confirming === `stash:${entry.ref}` ? `${entry.ref}: ${t('scmConfirm')}` : `${t('scmStashDrop')} ${entry.ref}`,
          () => armed(`stash:${entry.ref}`, 'stashDrop', { ref: entry.ref, confirm: true }),
          { warn: true },
        )),
      )

      return React.createElement('div', { className: 'gho-scm' },
        React.createElement('div', { className: 'gho-scm-head' },
          React.createElement('span', { className: 'gho-scm-repo' }, payload.cwd || ''),
          React.createElement('span', { className: 'gho-scm-branch' }, payload.branch),
          payload.upstream
            ? React.createElement('span', { className: 'gho-scm-counts' }, `↑${ahead} ↓${behind}`)
            : React.createElement('span', { className: 'gho-scm-counts' }, t('scmNoUpstream')),
          button(t('scmReflogToggle'), toggleReflog, { disabled: Boolean(busy) }),
          button(busy ? t('scmWorking') : t('scmRefresh'), load, { disabled: Boolean(busy) }),
        ),
        React.createElement('div', { className: 'gho-scm-bar' },
          React.createElement('input', {
            type: 'text',
            value: repoPath,
            placeholder: t('scmRepoPath'),
            title: t('scmRepoPathHint'),
            onChange: (event) => rememberPath(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter') load() },
          }),
        ),
        actionError ? React.createElement('div', { className: 'gho-scm-meta gho-scm-error' }, `${t('scmActionFailed')}: ${actionError}`) : null,
        behind > 0 ? React.createElement('div', { className: 'gho-scm-meta' }, t('scmBehindHint')) : null,
        mergeBar,
        bisectBar,
        reflogSection,
        pushGuardCard,
        commitBar,
        prBar,
        clean ? React.createElement('div', { className: 'gho-scm-meta' }, t('scmNothing')) : null,
        group(t('scmConflicts'), files.unmerged, false),
        group(t('scmStaged'), files.staged, true),
        group(t('scmChanges'), files.changes, false),
        group(t('scmUntracked'), files.untracked, false),
        selected && diff.hasConflicts
          ? React.createElement('div', { className: 'gho-conflict-bar' },
              React.createElement('span', { className: 'gho-conflict-title' }, t('scmConflictDetected')),
              React.createElement('div', { className: 'gho-conflict-actions' },
                button(t('scmAcceptCurrent'), () => resolveConflict('ours')),
                button(t('scmAcceptIncoming'), () => resolveConflict('theirs')),
                button(t('scmAcceptBoth'), () => resolveConflict('both')),
              ),
            )
          : null,
        selected
          ? (diff.phase === 'loading'
              ? React.createElement('pre', { className: 'gho-scm-diff' }, t('scmLoading'))
              : (diff.hunks && diff.hunks.length > 0
                  ? React.createElement('div', { className: 'gho-diff-container' },
                      diff.hunks.map((hunk, hIdx) => React.createElement('div', { key: hIdx, className: 'gho-diff-hunk' },
                        React.createElement('div', { className: 'gho-diff-hunk-head' },
                          React.createElement('span', { className: 'gho-diff-hunk-title' }, hunk.header),
                          button(
                            selected.staged ? t('scmUnstageHunk') : t('scmStageHunk'),
                            () => runAction(selected.staged ? 'unstage_patch' : 'stage_patch', { patch: hunk.patch }),
                          ),
                        ),
                        React.createElement('div', { className: 'gho-diff-hunk-body' },
                          hunk.lines.map((line, lIdx) => React.createElement('div', {
                            key: lIdx,
                            className: `gho-diff-line gho-diff-${line.type}`,
                          },
                            React.createElement('span', { className: 'gho-diff-char' }, line.type === 'add' ? '+' : (line.type === 'del' ? '-' : ' ')),
                            React.createElement('span', { className: 'gho-diff-text' }, line.type === 'add' || line.type === 'del' ? line.text.slice(1) : line.text),
                          )),
                        ),
                      )),
                    )
                  : React.createElement('pre', { className: 'gho-scm-diff' }, diff.text || t('scmDiffEmpty'))
                )
            )
          : null,
        graphBar,
        graphView,
        branchBar,
        stashBar,
        submoduleBar,
        worktreeBar,
        mirrorBar,
        React.createElement('div', { className: 'gho-scm-meta' },
          React.createElement('span', null, `${t('scmTags')}: ${(payload.tags || []).join(', ') || '—'}`),
        ),
        toasts.length > 0
          ? React.createElement('div', { className: 'gho-toasts' },
              toasts.map((toast) => React.createElement('div', {
                key: toast.id,
                className: `gho-toast gho-toast-${toast.type}`,
              },
                React.createElement('strong', null, toast.title),
                toast.message ? React.createElement('div', null, toast.message) : null,
              ))
            )
          : null,
      )
    }

    /**
     * The pull request bar above the composer.
     *
     * It appears when the branch has commits the upstream does not, and it never writes: the
     * buttons put an instruction on the clipboard for the human to send, so the call still goes
     * through the normal approval contour.
     */
    function PullRequestBar(props) {
      ensureCss()
      const t = props.t || ((key) => key)
      const ctx = props.ctx
      const [state, setState] = React.useState({ phase: 'idle' })
      const [note, setNote] = React.useState('')
      const [configSnapshot, setConfigSnapshot] = React.useState(null)

      let scope = null
      try {
        scope = ctx && ctx.configForms && ctx.configForms.get(NS)
      } catch {
        scope = null
      }

      React.useEffect(() => {
        if (!scope || typeof scope.subscribe !== 'function') return undefined
        const read = () => {
          try {
            setConfigSnapshot(scope.getSnapshot())
          } catch (err) { void err;
            /* ignore snapshot read error */
          }
        }
        read()
        return scope.subscribe(read)
      }, [scope])

      const load = React.useCallback(() => {
        if (typeof fetch !== 'function') return
        fetchWithTimeout(SCM_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setState({ phase: 'ready', payload }))
          .catch(() => setState({ phase: 'idle' }))
      }, [])

      React.useEffect(() => { load() }, [load])

      const isEnabled = configSnapshot && configSnapshot.value && typeof configSnapshot.value.showPrBar !== 'undefined'
        ? configSnapshot.value.showPrBar !== false
        : (state.payload && typeof state.payload.showPrBar !== 'undefined'
          ? state.payload.showPrBar !== false
          : true)

      if (!isEnabled) return null

      const payload = state.payload
      const ahead = payload && payload.isRepository && payload.upstream ? (payload.ahead || 0) : 0
      if (!payload || !payload.isRepository || ahead <= 0) return null

      const instruction = (kind) => {
        const repo = payload.cwd ? ` (workspace ${payload.cwd})` : ''
        if (kind === 'create') return `Create a GitHub pull request from ${payload.branch}${payload.upstream ? ` into ${payload.upstream.replace(/^[^/]+\//, '')}` : ''}: call pr_create with head=${payload.branch}${repo}.`
        if (kind === 'review') return `Review the open pull request of ${payload.branch}: call gh_review and then ci_run, and summarise the findings.`
        return `Merge the pull request of ${payload.branch} after the review: call pr_merge.`
      }

      const copy = (kind) => {
        const text = instruction(kind)
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
            setNote(t('prBarCopied'))
            return
          }
          throw new Error('clipboard unavailable')
        } catch {
          setNote(`${t('prBarCopyFailed')} ${text}`)
        }
      }

      const base = payload.upstream ? payload.upstream.replace(/^[^/]+\//, '') : ''
      return React.createElement('div', { className: 'gho-prbar' },
        React.createElement('span', { className: 'gho-prbar-branch' }, `${payload.branch} ${base ? `→ ${base}` : ''}`.trim()),
        React.createElement('span', null, `↑${ahead} ${t('prBarCommits')}`),
        note ? React.createElement('span', { className: 'gho-prbar-note' }, note) : null,
        React.createElement('span', { className: 'gho-prbar-actions' },
          React.createElement('button', { type: 'button', className: 'gho-prbar-btn', onClick: () => copy('create') }, t('prBarCreate')),
          React.createElement('button', { type: 'button', className: 'gho-prbar-btn', onClick: () => copy('review') }, t('prBarReview')),
          React.createElement('button', { type: 'button', className: 'gho-prbar-btn', onClick: () => copy('merge') }, t('prBarMerge')),
        ),
      )
    }


    /** Remember which repository a github.com link pointed at, when the user opted in. */
    function installLinkWatcher() {
      if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return () => {}
      const onClick = (event) => {
        if (!linkState.enabled) return
        const anchor = event && event.target && event.target.closest ? event.target.closest('a[href]') : null
        if (!anchor) return
        const match = String(anchor.getAttribute('href') || '').match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+)/)
        if (!match) return
        linkState.repo = `${match[1]}/${match[2].replace(/\.git$/, '')}`
        try {
          if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('dsh-github-ops:link', { detail: linkState.repo }))
          }
        } catch (err) { void err; /* event delivery is best-effort */ }
      }
      document.addEventListener('click', onClick, true)
      return () => {
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
          document.removeEventListener('click', onClick, true)
        }
      }
    }

    /**
     * The GitHub panel: browse a repository, its issues, pull requests, runs and the attention
     * inbox from the sidebar.
     *
     * Reads only, and through the host route: the panel never holds a token and never writes.
     */
    function GitHubPanel(props) {
      ensureCss()
      const t = props.t || ((key) => key)
      const [repo, setRepo] = React.useState('')
      const [repos, setRepos] = React.useState([])
      const [selectedProfile, setSelectedProfile] = React.useState(() => {
        try { return localStorage.getItem('gho-active-profile') || '' } catch { return '' }
      })
      const [profilesInfo, setProfilesInfo] = React.useState({ profiles: [], activeProfile: 'default' })
      const [inboxActionableOnly, setInboxActionableOnly] = React.useState(false)
      const [inboxBusy, setInboxBusy] = React.useState('')
      const [search, setSearch] = React.useState('')
      const [tab, setTab] = React.useState('tree')
      const [tree, setTree] = React.useState({ phase: 'idle', path: '', entries: [] })
      const [file, setFile] = React.useState(null)
      const [items, setItems] = React.useState({ phase: 'idle', list: [] })
      const [milestones, setMilestones] = React.useState({ phase: 'idle', list: [] })
      const [selectedPr, setSelectedPr] = React.useState(null)
      const [error, setError] = React.useState('')
      const [loading, setLoading] = React.useState(false)
      const [securityData, setSecurityData] = React.useState({ phase: 'idle', data: null })
      const [changelogData, setChangelogData] = React.useState({ phase: 'idle', data: null })
      const [diagnostics, setDiagnostics] = React.useState(null)
      const [diagnoseLoadingId, setDiagnoseLoadingId] = React.useState(null)
      const [expandedSteps, setExpandedSteps] = React.useState({})
      const [copiedPrompt, setCopiedPrompt] = React.useState(false)
      const [gistState, setGistState] = React.useState({ phase: 'idle', key: '', url: '', error: '' })
      const [gistToast, setGistToast] = React.useState('')
      const [runArtifacts, setRunArtifacts] = React.useState({ phase: 'idle', runId: null, list: [], error: '' })
      const [matrix, setMatrix] = React.useState({ phase: 'idle', list: [] })
      const [switchMode, setSwitchMode] = React.useState('repos')
      const [projects, setProjects] = React.useState({ phase: 'idle', list: [], error: '', scopeHint: '' })
      const [selectedProject, setSelectedProject] = React.useState('')
      const [projectItems, setProjectItems] = React.useState({ phase: 'idle', items: [], error: '', scopeHint: '' })
      const [actionsHealth, setActionsHealth] = React.useState({ phase: 'idle', data: null, error: '' })
      const [actionsCaches, setActionsCaches] = React.useState({ phase: 'idle', data: null, error: '' })
      const [showActionsHealth, setShowActionsHealth] = React.useState(false)
      const [uiFlags, setUiFlags] = React.useState({ showWorktreeButton: true, showProjectsTab: true, showActionsHealth: true, showSecurityFixButton: true, showHygieneMode: true, showAutoMergeBadge: true, showReviewChecklist: true, showShareGistButton: true, showRunArtifacts: true, showPrStack: true, showProfileSelector: true, showCodeowners: true, showInboxActions: true, prePushGuardrails: true })
      const [remediation, setRemediation] = React.useState({ phase: 'idle', key: '', plan: null, error: '', copied: false, clipboardError: '' })
      const [hygiene, setHygiene] = React.useState({ phase: 'idle', data: null, error: '' })
      const [matrixMode, setMatrixMode] = React.useState('status')
      const [hygieneOnlyIssues, setHygieneOnlyIssues] = React.useState(false)

      const call = React.useCallback((params) => {
        if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable in this client'))
        const queryParams = selectedProfile ? { ...params, profile: selectedProfile } : params
        const query = new URLSearchParams(queryParams).toString()
        return fetchWithTimeout(`${PANEL_PATH}?${query}`, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      }, [selectedProfile])

      const loadRepos = React.useCallback((q) => {
        setLoading(true)
        setError('')
        call(q ? { what: 'repos', q } : { what: 'repos' })
          .then((payload) => {
            if (payload.configured === false) { setError(payload.guidance || t('panelNoAccess')); setRepos([]); return }
            setRepos(payload.repos || [])
          })
          .catch((err) => setError(String((err && err.message) || err)))
          .finally(() => setLoading(false))
      }, [call, t])

      React.useEffect(() => { loadRepos('') }, [loadRepos])

      React.useEffect(() => {
        if (!gistToast) return undefined
        const timer = setTimeout(() => setGistToast(''), 5000)
        return () => clearTimeout(timer)
      }, [gistToast])

      React.useEffect(() => {
        if (typeof fetch !== 'function') return
        fetchWithTimeout(STATUS_PATH, { headers: { accept: 'application/json' } })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((payload) => {
            setUiFlags({
              showWorktreeButton: payload.showWorktreeButton !== false,
              showProjectsTab: payload.showProjectsTab !== false,
              showActionsHealth: payload.showActionsHealth !== false,
              showSecurityFixButton: payload.showSecurityFixButton !== false,
              showHygieneMode: payload.showHygieneMode !== false,
              showAutoMergeBadge: payload.showAutoMergeBadge !== false,
              showReviewChecklist: payload.showReviewChecklist !== false,
              showShareGistButton: payload.showShareGistButton !== false,
              showRunArtifacts: payload.showRunArtifacts !== false,
              showPrStack: payload.showPrStack !== false,
              showProfileSelector: payload.showProfileSelector !== false,
              showCodeowners: payload.showCodeowners !== false,
              showInboxActions: payload.showInboxActions !== false,
              prePushGuardrails: payload.prePushGuardrails !== false,
            })
            setProfilesInfo({
              profiles: Array.isArray(payload.profiles) ? payload.profiles : [],
              activeProfile: payload.activeProfile || 'default',
            })
          })
          .catch((err) => { void err; /* keep defaults when status is unavailable */ })
      }, [])

      const shareAsGist = React.useCallback((key, filename, content) => {
        if (!content || typeof content !== 'string' || typeof fetch !== 'function') return
        setGistState({ phase: 'loading', key, url: '', error: '' })
        setGistToast('')
        fetchWithTimeout(GIST_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ description: `${repo || 'repository'} — ${filename}`, files: { [filename]: content } }),
        }, 120000)
          .then((res) => (res.ok ? res.json() : res.json().then((body) => Promise.reject(new Error((body && body.error) || `HTTP ${res.status}`)))))
          .then((payload) => {
            if (!payload || payload.ok !== true) throw new Error((payload && (payload.error || payload.guidance)) || 'Gist creation failed')
            const url = payload.htmlUrl || payload.url || ''
            setGistState({ phase: 'ready', key, url, error: '' })
            if (url && typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              navigator.clipboard.writeText(url).then(() => {
                setGistToast(t('panelShareGistReady'))
              }, (err) => {
                void err
                setGistState({ phase: 'ready', key, url, error: t('panelShareGistCopyFailed') })
                setGistToast(t('panelShareGistCopyFailed'))
              })
            } else {
              setGistToast(t('panelShareGistCreated'))
            }
          })
          .catch((err) => {
            const message = String((err && err.message) || err)
            setGistState({ phase: 'error', key, url: '', error: message })
            setGistToast(`${t('panelShareGistError')}: ${message}`)
          })
      }, [repo, t])

      const shareGistButton = (key, filename, content) => {
        if (!uiFlags.showShareGistButton || !content) return null
        const active = gistState.key === key
        return React.createElement('span', { style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
          React.createElement('button', {
            type: 'button',
            className: 'gho-diagnose-btn',
            disabled: active && gistState.phase === 'loading',
            onClick: (event) => { if (event && event.stopPropagation) event.stopPropagation(); shareAsGist(key, filename, content) },
          }, active && gistState.phase === 'loading' ? t('panelShareGistBusy') : t('panelShareGist')),
          active && gistState.phase === 'ready' && gistState.url ? React.createElement('a', { className: 'gho-link', href: gistState.url, target: '_blank', rel: 'noreferrer' }, t('panelShareGistLink')) : null,
          active && gistState.phase === 'ready' && gistState.error ? React.createElement('span', { className: 'gho-scm-error', style: { fontSize: '11px' } }, gistState.error) : null,
          active && gistState.phase === 'error' ? React.createElement('span', { className: 'gho-scm-error', style: { fontSize: '11px' } }, `${t('panelShareGistError')}: ${gistState.error}`) : null,
        )
      }

      const diagnosticsMarkdown = (diag) => [
        `# CI diagnosis${diag.summary ? `: ${diag.summary}` : ''}`,
        `run: ${diag.runId || ''}`,
        ...(diag.steps || []).map((step) => `## ${step.name}${step.hasError ? ' (failed)' : ''}\n${(step.lines || []).join('\n')}`),
      ].join('\n\n')

      const loadTree = React.useCallback((path) => {
        if (!repo) return
        setFile(null)
        setTree({ phase: 'loading', path, entries: [] })
        call({ what: 'tree', repo, path })
          .then((payload) => setTree({ phase: 'ready', path: payload.path || path, entries: payload.entries || [], truncated: payload.truncated }))
          .catch((err) => { setTree({ phase: 'error', path, entries: [] }); setError(String((err && err.message) || err)) })
      }, [call, repo])

      const loadList = React.useCallback((which) => {
        if (!repo) return
        setItems({ phase: 'loading', list: [] })
        call({ what: which, repo })
          .then((payload) => setItems({ phase: 'ready', list: payload.items || [] }))
          .catch((err) => { setItems({ phase: 'error', list: [] }); setError(String((err && err.message) || err)) })
      }, [call, repo])

      const loadMilestones = React.useCallback(() => {
        if (!repo) return
        setMilestones({ phase: 'loading', list: [] })
        call({ what: 'milestones', repo })
          .then((payload) => setMilestones({ phase: 'ready', list: payload.milestones || [] }))
          .catch(() => setMilestones({ phase: 'error', list: [] }))
      }, [call, repo])

      const loadSecurity = React.useCallback(() => {
        if (!repo) return
        setSecurityData({ phase: 'loading', data: null })
        call({ what: 'security', repo })
          .then((payload) => setSecurityData({ phase: 'ready', data: payload }))
          .catch((err) => { setSecurityData({ phase: 'error', data: null }); setError(String((err && err.message) || err)) })
      }, [call, repo])

      const loadChangelog = React.useCallback(() => {
        if (!repo) return
        setChangelogData({ phase: 'loading', data: null })
        call({ what: 'changelog', repo })
          .then((payload) => setChangelogData({ phase: 'ready', data: payload }))
          .catch((err) => { setChangelogData({ phase: 'error', data: null }); setError(String((err && err.message) || err)) })
      }, [call, repo])

      const loadRunArtifacts = (runId) => {
        if (!repo || !runId) return
        setRunArtifacts({ phase: 'loading', runId, list: [], error: '' })
        call({ what: 'run_artifacts', repo, runId })
          .then((payload) => setRunArtifacts((prev) => (prev.runId !== runId ? prev : {
            phase: 'ready',
            runId,
            list: payload.artifacts || [],
            error: payload.error || '',
          })))
          .catch((err) => setRunArtifacts((prev) => (prev.runId !== runId ? prev : {
            phase: 'error',
            runId,
            list: [],
            error: String((err && err.message) || err),
          })))
      }

      const loadDiagnostics = (runId) => {
        if (!repo || !runId) return
        setDiagnoseLoadingId(runId)
        if (uiFlags.showRunArtifacts) loadRunArtifacts(runId)
        call({ what: 'diagnose_run', repo, runId })
          .then((res) => {
            setDiagnostics(res)
            if (res.failedStep) setExpandedSteps({ [res.failedStep.name]: true })
          })
          .catch((err) => setError(String((err && err.message) || err)))
          .finally(() => setDiagnoseLoadingId(null))
      }

      const askAgent = (diag) => {
        const text = `Please diagnose and fix CI failure for repository ${repo} run #${diag.runId} (${diag.jobName || 'job'}):\nFailed Step: ${diag.failedStep ? diag.failedStep.name : 'Unknown'}\n\nTop Errors:\n` +
          ((diag.failedStep && diag.failedStep.errorHighlights) || []).map((e) => ' - ' + e).join('\n') +
          (diag.failedStep && diag.failedStep.lines ? `\n\nStep Log excerpt:\n` + diag.failedStep.lines.slice(-30).join('\n') : '')
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch((err) => { void err; /* ignore clipboard permission rejection */ })
        }
        setCopiedPrompt(true)
        setTimeout(() => setCopiedPrompt(false), 4000)
      }

      const loadInbox = React.useCallback(() => {
        setItems({ phase: 'loading', list: [] })
        call({ what: 'notifications' })
          .then((payload) => setItems({ phase: 'ready', list: payload.notifications || [] }))
          .catch((err) => { setItems({ phase: 'error', list: [] }); setError(String((err && err.message) || err)) })
      }, [call])

      const markNotificationRead = (threadId) => {
        if (!threadId || typeof fetch !== 'function') return
        setInboxBusy(threadId)
        const endpoint = selectedProfile
          ? `${NOTIFICATIONS_PATH}?profile=${encodeURIComponent(selectedProfile)}`
          : NOTIFICATIONS_PATH
        fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ action: 'mark_read', threadId }),
        })
          .then((res) => (res.ok ? res.json() : res.json().then((body) => Promise.reject(new Error((body && body.error) || `HTTP ${res.status}`)))))
          .then((payload) => {
            if (!payload || payload.ok !== true) throw new Error((payload && payload.error) || 'mark read failed')
            loadInbox()
          })
          .catch((err) => setError(String((err && err.message) || err)))
          .finally(() => setInboxBusy(''))
      }

      const loadMatrix = React.useCallback(() => {
        setMatrix((prev) => ({ ...prev, phase: 'loading' }))
        call({ what: 'matrix' })
          .then((payload) => setMatrix({ phase: 'ready', list: payload.matrix || [] }))
          .catch((err) => { setMatrix({ phase: 'error', list: [] }); setError(String((err && err.message) || err)) })
      }, [call])

      const loadHygiene = React.useCallback(() => {
        setHygiene((prev) => ({ ...prev, phase: 'loading', error: '' }))
        call({ what: 'hygiene' })
          .then((payload) => {
            if (payload.configured === false) { setHygiene({ phase: 'error', data: null, error: payload.guidance || t('panelNoAccess') }); return }
            if (payload.error) { setHygiene({ phase: 'error', data: null, error: payload.error }); return }
            setHygiene({ phase: 'ready', data: payload, error: '' })
          })
          .catch((err) => setHygiene({ phase: 'error', data: null, error: String((err && err.message) || err) }))
      }, [call, t])

      const loadRemediation = React.useCallback((alertType, alertNumber) => {
        const key = `${alertType}:${alertNumber}`
        setRemediation({ phase: 'loading', key, plan: null, error: '', copied: false, clipboardError: '' })
        call({ what: 'security_remediate', repo, alertType, alertNumber })
          .then((payload) => {
            if (payload.error) { setRemediation({ phase: 'error', key, plan: null, error: payload.error, copied: false, clipboardError: '' }); return }
            if (payload.available === false) { setRemediation({ phase: 'error', key, plan: payload, error: payload.reason || t('panelSecurityPlanUnavailable'), copied: false, clipboardError: '' }); return }
            setRemediation({ phase: 'ready', key, plan: payload, error: '', copied: false, clipboardError: '' })
          })
          .catch((err) => setRemediation({ phase: 'error', key, plan: null, error: String((err && err.message) || err), copied: false, clipboardError: '' }))
      }, [call, repo, t])
      const copyRemediationPrompt = React.useCallback((key, prompt) => {
        if (!prompt) {
          setRemediation((prev) => (prev.key === key ? { ...prev, copied: false, clipboardError: t('panelSecurityClipboardFailed') } : prev))
          return
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(prompt)
            .then(() => setRemediation((prev) => (prev.key === key ? { ...prev, copied: true, clipboardError: '' } : prev)))
            .catch((err) => setRemediation((prev) => (prev.key === key ? { ...prev, copied: false, clipboardError: String((err && err.message) || t('panelSecurityClipboardFailed')) } : prev)))
        } else {
          setRemediation((prev) => (prev.key === key ? { ...prev, copied: false, clipboardError: t('panelSecurityClipboardFailed') } : prev))
        }
      }, [t])

      const loadProjects = React.useCallback(() => {
        if (!repo) return
        setProjects({ phase: 'loading', list: [], error: '', scopeHint: '' })
        call({ what: 'projects', repo })
          .then((payload) => {
            if (payload.error) { setProjects({ phase: 'error', list: [], error: payload.error, scopeHint: payload.scopeHint || '' }); return }
            setProjects({ phase: 'ready', list: payload.projects || [], error: '', scopeHint: '' })
          })
          .catch((err) => setProjects({ phase: 'error', list: [], error: String((err && err.message) || err), scopeHint: '' }))
      }, [call, repo])

      const loadProjectItems = React.useCallback((projectId) => {
        if (!projectId) return
        setProjectItems({ phase: 'loading', items: [], error: '', scopeHint: '' })
        call({ what: 'project_items', projectId, limit: 100 })
          .then((payload) => {
            if (payload.error) { setProjectItems({ phase: 'error', items: [], error: payload.error, scopeHint: payload.scopeHint || '' }); return }
            setProjectItems({ phase: 'ready', items: payload.items || [], error: '', scopeHint: '' })
          })
          .catch((err) => setProjectItems({ phase: 'error', items: [], error: String((err && err.message) || err), scopeHint: '' }))
      }, [call])

      const loadActionsHealth = React.useCallback(() => {
        if (!repo) return
        setActionsHealth({ phase: 'loading', data: null, error: '' })
        call({ what: 'actions_health', repo })
          .then((payload) => setActionsHealth({ phase: 'ready', data: payload, error: payload.error || '' }))
          .catch((err) => setActionsHealth({ phase: 'error', data: null, error: String((err && err.message) || err) }))
      }, [call, repo])

      const loadActionsCaches = React.useCallback(() => {
        if (!repo) return
        setActionsCaches({ phase: 'loading', data: null, error: '' })
        call({ what: 'actions_caches', repo })
          .then((payload) => setActionsCaches({ phase: 'ready', data: payload, error: payload.error || '' }))
          .catch((err) => setActionsCaches({ phase: 'error', data: null, error: String((err && err.message) || err) }))
      }, [call, repo])

      React.useEffect(() => {
        if (!repo) return
        if (tab === 'tree') loadTree('')
        else if (tab === 'inbox') loadInbox()
        else if (tab === 'matrix') loadMatrix()
        else if (tab === 'security') loadSecurity()
        else if (tab === 'changelog') loadChangelog()
        else if (tab === 'projects') loadProjects()
        else if (tab === 'issues') { loadList(tab); loadMilestones() }
        else loadList(tab)
      }, [repo, tab, loadTree, loadList, loadMilestones, loadInbox, loadMatrix, loadSecurity, loadChangelog, loadProjects])

      React.useEffect(() => { setSelectedProject(''); setProjectItems({ phase: 'idle', items: [], error: '', scopeHint: '' }) }, [repo])
      React.useEffect(() => {
        setHygiene({ phase: 'idle', data: null, error: '' })
        setRemediation({ phase: 'idle', key: '', plan: null, error: '', copied: false, clipboardError: '' })
      }, [repo])
      React.useEffect(() => { if (tab === 'projects' && !uiFlags.showProjectsTab) setTab('tree') }, [tab, uiFlags.showProjectsTab])
      React.useEffect(() => {
        if (tab === 'projects' && selectedProject && uiFlags.showProjectsTab) loadProjectItems(selectedProject)
      }, [tab, selectedProject, uiFlags.showProjectsTab, loadProjectItems])

      React.useEffect(() => {
        if (tab === 'runs' && showActionsHealth && uiFlags.showActionsHealth) { loadActionsHealth(); loadActionsCaches() }
      }, [tab, showActionsHealth, uiFlags.showActionsHealth, loadActionsHealth, loadActionsCaches])

      React.useEffect(() => {
        if (tab === 'matrix' && switchMode === 'matrix' && matrixMode === 'hygiene' && uiFlags.showHygieneMode && hygiene.phase === 'idle') loadHygiene()
      }, [tab, switchMode, matrixMode, uiFlags.showHygieneMode, hygiene.phase, loadHygiene])
      React.useEffect(() => { if (!uiFlags.showHygieneMode && matrixMode === 'hygiene') setMatrixMode('status') }, [uiFlags.showHygieneMode, matrixMode])

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const follow = (event) => {
          if (!linkState.enabled) return
          const target = event && event.detail ? String(event.detail) : linkState.repo
          if (target) setRepo(target)
        }
        if (linkState.enabled && linkState.repo) setRepo(linkState.repo)
        window.addEventListener('dsh-github-ops:link', follow)
        return () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('dsh-github-ops:link', follow)
          }
        }
      }, [])

      const openFile = (entry) => {
        if (entry.type === 'tree') { loadTree(entry.path); return }
        call({ what: 'blob', repo, path: entry.path })
          .then((payload) => setFile(payload))
          .catch((err) => setError(String((err && err.message) || err)))
      }

      const tabButton = (id, label) => React.createElement('button', {
        key: id, type: 'button', className: 'gho-panel-tab', 'aria-pressed': tab === id, onClick: () => setTab(id),
      }, label)

      const header = React.createElement('div', { className: 'gho-panel-row' },
        React.createElement('span', { className: 'gho-panel-muted' }, t('panelRepo')),
        React.createElement('span', null, repo || '—'),
        repo ? React.createElement('a', { className: 'gho-link', href: `https://github.com/${repo}`, target: '_blank', rel: 'noreferrer' }, t('panelOpen')) : null,
        uiFlags.showProfileSelector ? React.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
          React.createElement('span', { className: 'gho-panel-muted' }, t('panelProfile')),
          profilesInfo.profiles.length > 0
            ? React.createElement('select', {
              className: 'gho-panel-input',
              style: { width: 'auto', fontSize: '11px', padding: '1px 4px' },
              value: selectedProfile || profilesInfo.activeProfile,
              onChange: (event) => {
                const next = event.target.value
                setSelectedProfile(next)
                try { localStorage.setItem('gho-active-profile', next) } catch (err) { void err; /* storage unavailable */ }
              },
            }, profilesInfo.profiles.map((profile) => React.createElement('option', {
              key: profile.name,
              value: profile.name,
            }, `${profile.name}${profile.configured ? '' : ' (not configured)'}`)))
            : React.createElement('span', null, profilesInfo.activeProfile || 'default'),
        ) : null,
      )

      const hygieneView = (() => {
        if (hygiene.phase === 'loading' || hygiene.phase === 'idle') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        if (hygiene.phase === 'error') return React.createElement('div', { className: 'gho-panel-muted gho-scm-error' }, `${t('panelMatrixHygieneError')}: ${hygiene.error}`)
        const data = hygiene.data
        if (!data || !Array.isArray(data.repos)) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelMatrixEmpty'))
        const rows = data.repos.filter((r) => !hygieneOnlyIssues || (r.issues && r.issues.length > 0))
        if (!rows.length) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelMatrixHygieneEmpty'))
        const scoreClass = (score) => (score >= 80 ? 'healthy' : (score >= 50 ? 'building' : 'failing'))
        return React.createElement('div', null,
          React.createElement('div', { className: 'gho-panel-row' },
            React.createElement('span', { className: 'gho-badge gho-badge-active' }, `${t('panelMatrixScore')}: ${data.score}%`),
            React.createElement('span', { className: 'gho-panel-muted' }, `${data.checkedCount} repos`),
          ),
          React.createElement('table', { className: 'gho-matrix-table' },
            React.createElement('thead', null, React.createElement('tr', null,
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixRepo')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixScore')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixHygieneIssues')),
            )),
            React.createElement('tbody', null, rows.map((row) => React.createElement('tr', { key: row.fullName },
              React.createElement('td', { className: 'gho-matrix-td' }, React.createElement('button', { type: 'button', className: 'gho-link', style: { margin: 0, fontWeight: 600, textAlign: 'left' }, onClick: () => { setRepo(row.fullName); setTab('tree'); setFile(null) } }, row.fullName)),
              React.createElement('td', { className: 'gho-matrix-td' }, React.createElement('span', { className: `gho-badge gho-badge-${scoreClass(row.score)}` }, `${row.score}%`)),
              React.createElement('td', { className: 'gho-matrix-td' }, (row.issues || []).length
                ? (row.issues || []).map((issue, i) => React.createElement('span', { key: i, title: issue.detail, className: `gho-badge gho-badge-${issue.severity === 'unknown' ? 'active' : (['medium', 'high', 'critical'].includes(issue.severity) ? 'failing' : 'building')}`, style: { marginRight: '4px' } }, `${issue.code}:${issue.severity}`))
                : '—'),
            ))),
          ),
        )
      })()

      const matrixView = (() => {
const toolbar = uiFlags.showHygieneMode ? React.createElement('div', { className: 'gho-panel-row' },
          React.createElement('button', { type: 'button', className: `gho-diagnose-btn${matrixMode === 'status' ? ' gho-badge-active' : ''}`, onClick: () => setMatrixMode('status') }, t('panelMatrixStatusMode')),
          React.createElement('button', { type: 'button', className: `gho-diagnose-btn${matrixMode === 'hygiene' ? ' gho-badge-active' : ''}`, onClick: () => { setMatrixMode('hygiene'); if (hygiene.phase === 'idle') loadHygiene() } }, t('panelMatrixHygieneMode')),
          matrixMode === 'hygiene' ? React.createElement('label', { className: 'gho-check-label' },
            React.createElement('input', { type: 'checkbox', checked: hygieneOnlyIssues, onChange: (e) => setHygieneOnlyIssues(e.target.checked) }),
            t('panelMatrixOnlyIssues'),
          ) : null,
        ) : null
        if (matrixMode === 'hygiene' && uiFlags.showHygieneMode) return React.createElement('div', null, toolbar, hygieneView)
        const statusView = (() => {

        if (matrix.phase === 'loading') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        if (!matrix.list.length) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelMatrixEmpty'))
        return React.createElement('table', { className: 'gho-matrix-table' },
          React.createElement('thead', null,
            React.createElement('tr', null,
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixRepo')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixStatus')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixRelease')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixNpm')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixCi')),
              React.createElement('th', { className: 'gho-matrix-th' }, t('panelMatrixIssues')),
              React.createElement('th', { className: 'gho-matrix-th' }, ''),
            ),
          ),
          React.createElement('tbody', null,
            matrix.list.map((row) => React.createElement('tr', { key: row.fullName || row.name },
              React.createElement('td', { className: 'gho-matrix-td' },
                React.createElement('button', {
                  type: 'button',
                  className: 'gho-link',
                  style: { margin: 0, fontWeight: 600, textAlign: 'left' },
                  title: t('panelMatrixSelect'),
                  onClick: () => { setRepo(row.fullName || row.name); setTab('tree'); setFile(null) },
                }, row.name || row.fullName),
              ),
              React.createElement('td', { className: 'gho-matrix-td' },
                React.createElement('span', { className: `gho-badge gho-badge-${row.status || 'active'}` }, row.status || 'active'),
              ),
              React.createElement('td', { className: 'gho-matrix-td' }, (row.release && row.release.tag) || '—'),
              React.createElement('td', { className: 'gho-matrix-td' }, (row.npm && row.npm.version) || '—'),
              React.createElement('td', { className: 'gho-matrix-td' }, (row.ci && (row.ci.conclusion || row.ci.status)) || '—'),
              React.createElement('td', { className: 'gho-matrix-td' }, String(row.openIssuesCount || 0)),
              React.createElement('td', { className: 'gho-matrix-td' },
                row.htmlUrl ? React.createElement('a', { className: 'gho-link', href: row.htmlUrl, target: '_blank', rel: 'noreferrer' }, '↗') : null,
              ),
            )),
          ),
        )
        })()
        return React.createElement('div', null, toolbar, statusView)
      })()

      const switcher = React.createElement('div', { className: 'gho-panel' },
        React.createElement('div', { className: 'gho-panel-tabs' },
          React.createElement('button', { type: 'button', className: 'gho-panel-tab', 'aria-pressed': switchMode === 'repos', onClick: () => setSwitchMode('repos') }, t('panelRepo')),
          React.createElement('button', { type: 'button', className: 'gho-panel-tab', 'aria-pressed': switchMode === 'matrix', onClick: () => { setSwitchMode('matrix'); if (matrix.phase === 'idle') loadMatrix() } }, t('panelMatrix')),
        ),
        switchMode === 'matrix' ? matrixView : React.createElement('div', { className: 'gho-panel-row' },
          React.createElement('input', {
            className: 'gho-panel-input',
            placeholder: t('panelSearch'),
            value: search,
            onChange: (event) => setSearch(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter') loadRepos(search) },
          }),
        ),
        repos.length === 0
          ? React.createElement('div', { className: 'gho-panel-muted' }, loading ? t('panelLoading') : t('panelChoose'))
          : repos.slice(0, 30).map((entry) => React.createElement('div', {
            key: entry.fullName, className: 'gho-panel-item', role: 'button', tabIndex: 0,
            onClick: () => setRepo(entry.fullName),
            onKeyDown: (event) => { if (event.key === 'Enter') setRepo(entry.fullName) },
          },
            React.createElement('span', { className: 'gho-panel-file' }, entry.fullName),
            React.createElement('span', { className: 'gho-panel-muted' }, entry.private ? 'private' : 'public'),
            entry.description ? React.createElement('span', { className: 'gho-panel-muted' }, entry.description.slice(0, 40)) : null,
          )),
      )

      if (!repo) return React.createElement('div', null, header, switcher)

      const list = (() => {
        if (items.phase === 'loading') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        if (!items.list.length) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelEmpty'))
        return items.list.slice(0, 40).map((item, index) => React.createElement('div', { key: `${item.number || item.id || index}` },
          React.createElement('div', { className: 'gho-panel-item' },
            React.createElement('span', { className: 'gho-panel-file' }, item.number ? `#${item.number}` : (item.name || '')),
            React.createElement('span', null, item.title || item.displayTitle || item.reason || item.name || ''),
            tab === 'runs' ? React.createElement('button', {
              type: 'button',
              className: 'gho-diagnose-btn',
              style: { marginLeft: '8px' },
              onClick: (e) => { e.stopPropagation(); loadDiagnostics(item.id) },
            }, diagnoseLoadingId === item.id ? t('panelDiagnosing') : t('panelDiagnose')) : null,
            tab === 'pulls' ? React.createElement('button', {
              type: 'button',
              className: 'gho-diagnose-btn',
              style: { marginLeft: '8px' },
              onClick: (e) => { e.stopPropagation(); setSelectedPr(item.number) },
            }, t('panelPrReviewBtn')) : null,
            item.url || item.html_url ? React.createElement('a', { className: 'gho-link', href: item.url || item.html_url, target: '_blank', rel: 'noreferrer' }, '↗') : null,
          ),
          diagnostics && diagnostics.runId === item.id ? React.createElement('div', { style: { padding: '8px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '6px', margin: '4px 0 8px', background: 'var(--dsw-alias-bg-layer-2)' } },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' } },
              React.createElement('span', { style: { fontWeight: 600, fontSize: '12px' } }, diagnostics.summary || t('panelSteps')),
              React.createElement('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                shareGistButton(`diag-${item.id}`, `ci-diagnosis-${item.id}.md`, diagnosticsMarkdown(diagnostics)),
                React.createElement('button', {
                  type: 'button',
                  className: 'gho-diagnose-btn',
                  style: { background: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))', color: 'var(--dsw-alias-label-white, var(--dsw-alias-bg-layer-1))', border: 0 },
                  onClick: () => askAgent(diagnostics),
                }, copiedPrompt ? t('panelDiagnoseCopied') : t('panelDiagnoseAsk')),
              ),
            ),
            (diagnostics.steps || []).map((step, sIdx) => {
              const isExp = expandedSteps[step.name] ?? step.hasError
              return React.createElement('div', { key: sIdx, className: `gho-step-folded ${step.hasError ? 'gho-step-err' : ''}`, style: { margin: '4px 0' } },
                React.createElement('div', {
                  style: { display: 'flex', justifyContent: 'space-between', cursor: 'pointer', padding: '4px 6px' },
                  onClick: () => setExpandedSteps((prev) => ({ ...prev, [step.name]: !isExp })),
                },
                  React.createElement('span', { style: { fontSize: '12px', fontWeight: step.hasError ? 600 : 400 } }, `${isExp ? '▾' : '▸'} ${step.name} (${step.lineCount} lines)`),
                  step.hasError ? React.createElement('span', { className: 'gho-badge gho-badge-failing' }, t('panelFailedStep')) : React.createElement('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, '✓'),
                ),
                isExp && step.lines && step.lines.length ? React.createElement('pre', { className: 'gho-panel-pre gho-step-lines' }, step.lines.join('\n')) : null,
              )
            }),
            uiFlags.showRunArtifacts ? React.createElement('div', { style: { marginTop: '6px', borderTop: '1px solid var(--dsw-alias-border-l2)', paddingTop: '6px' } },
              React.createElement('div', { style: { fontWeight: 600, fontSize: '12px', marginBottom: '4px' } }, t('panelRunArtifacts')),
              runArtifacts.runId !== item.id || runArtifacts.phase === 'loading'
                ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
                : runArtifacts.phase === 'error' || runArtifacts.error
                  ? React.createElement('div', { className: 'gho-scm-error' }, `${t('panelRunArtifactsError')}: ${runArtifacts.error}`)
                  : !runArtifacts.list.length
                    ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelRunArtifactsEmpty'))
                    : runArtifacts.list.map((artifact) => React.createElement('div', { key: artifact.id, className: 'gho-panel-item', style: { fontSize: '11px' } },
                      React.createElement('span', { className: 'gho-panel-file' }, artifact.name),
                      React.createElement('span', { className: 'gho-badge' }, `${Math.round((artifact.sizeInBytes / 1024) * 10) / 10} KB`),
                      artifact.expired
                        ? React.createElement('span', { className: 'gho-badge gho-badge-failing' }, t('panelRunArtifactExpired'))
                        : artifact.expiresAt ? React.createElement('span', { className: 'gho-panel-muted' }, `${t('panelRunArtifactExpires')}: ${String(artifact.expiresAt).slice(0, 10)}`) : null,
                    )),
            ) : null,
          ) : null,
        ))
      })()

      const inboxView = React.createElement('div', null,
        React.createElement('div', { className: 'gho-panel-row' },
          uiFlags.showInboxActions ? React.createElement('label', { className: 'gho-check-label' },
            React.createElement('input', {
              type: 'checkbox',
              checked: inboxActionableOnly,
              onChange: (event) => setInboxActionableOnly(event.target.checked),
            }),
            t('panelInboxActionable'),
          ) : null,
          React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => loadInbox() }, t('panelInboxRefresh')),
        ),
        items.phase === 'loading' ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
          : (() => {
            const list = (items.list || []).filter((n) => !inboxActionableOnly || n.priority === 'high')
            if (!list.length) return React.createElement('div', { className: 'gho-panel-muted' }, inboxActionableOnly ? t('panelInboxNoActionable') : t('panelEmpty'))
            return list.map((n, idx) => {
              const repoFull = n.repo || n.repository || ''
              const canOpenPr = n.type === 'PullRequest' && n.number && repoFull.includes('/')
              const priorityLabel = n.priority === 'high' ? t('panelInboxPriorityHigh') : (n.priority === 'normal' ? t('panelInboxPriorityNormal') : t('panelInboxPriorityLow'))
              const priorityClass = n.priority === 'high' ? 'failing' : (n.priority === 'normal' ? 'building' : 'active')
              return React.createElement('div', { key: n.threadId || n.id || idx, className: 'gho-panel-item', style: { gap: '6px', alignItems: 'center' } },
                React.createElement('span', { className: `gho-badge gho-badge-${priorityClass}` }, priorityLabel),
                canOpenPr ? React.createElement('button', {
                  type: 'button',
                  className: 'gho-link',
                  style: { margin: 0, fontSize: '11px' },
                  onClick: () => { setRepo(repoFull); setTab('pulls'); setSelectedPr(n.number) },
                }, `${repoFull} #${n.number}`) : React.createElement('span', { className: 'gho-panel-muted' }, repoFull),
                React.createElement('span', { style: { flex: 1, fontSize: '12px' } }, n.title || n.reason),
                n.unread ? React.createElement('span', { className: 'gho-badge gho-badge-active' }, n.reason) : null,
                uiFlags.showInboxActions && n.unread ? React.createElement('button', {
                  type: 'button',
                  className: 'gho-diagnose-btn',
                  disabled: inboxBusy === n.threadId,
                  onClick: (event) => { if (event && event.stopPropagation) event.stopPropagation(); markNotificationRead(n.threadId) },
                }, t('panelInboxMarkRead')) : null,
              )
            })
          })(),
      )

      const treeView = React.createElement('div', null,
        tree.path ? React.createElement('button', { type: 'button', className: 'gho-link', onClick: () => loadTree(tree.path.split('/').slice(0, -1).join('/')) }, t('panelBack')) : null,
        tree.phase === 'loading' ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading')) : null,
        tree.phase === 'ready' && tree.entries.length === 0 ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelEmpty')) : null,
        (tree.entries || []).map((entry) => React.createElement('div', {
          key: entry.path, className: 'gho-panel-item', role: 'button', tabIndex: 0,
          onClick: () => openFile(entry),
          onKeyDown: (event) => { if (event.key === 'Enter') openFile(entry) },
        },
          React.createElement('span', { className: 'gho-panel-file' }, entry.type === 'tree' ? '▸' : '·'),
          React.createElement('span', { className: 'gho-panel-file' }, entry.name),
          entry.type === 'blob' && entry.size !== undefined ? React.createElement('span', { className: 'gho-panel-muted' }, `${entry.size} B`) : null,
        )),
        file ? React.createElement('pre', { className: 'gho-panel-pre' }, file.truncated ? `${file.text}\n…` : (file.text || t('panelEmpty'))) : null,
      )


      const securityView = (() => {
        if (securityData.phase === 'loading') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        const data = securityData.data
        if (!data) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelEmpty'))

        const allDisabled = !data.dependabot?.enabled && !data.secretScanning?.enabled && !data.codeScanning?.enabled
        if (allDisabled) {
          return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '8px 0' } },
            t('panelSecurityDisabled'),
            data.dependabot?.reason ? React.createElement('div', { style: { fontSize: '11px', marginTop: '4px' } }, data.dependabot.reason) : null,
          )
        }

        const alerts = [
          ...(data.dependabot?.alerts || []).map((a) => ({ ...a, kind: 'dependabot' })),
          ...(data.secretScanning?.alerts || []).map((a) => ({ ...a, kind: 'secret' })),
          ...(data.codeScanning?.alerts || []).map((a) => ({ ...a, kind: 'code' })),
        ]

        if (!alerts.length) {
          return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '8px 0' } }, t('panelSecurityEmpty'))
        }

        return React.createElement('div', null,
          React.createElement('div', { style: { display: 'flex', gap: '8px', margin: '4px 0 8px' } },
            React.createElement('span', { className: 'gho-badge gho-badge-active' }, `${data.totalCount || 0} Total`),
            data.criticalCount ? React.createElement('span', { className: 'gho-badge gho-badge-failing' }, `${data.criticalCount} Critical`) : null,
            data.highCount ? React.createElement('span', { className: 'gho-badge gho-badge-building' }, `${data.highCount} High`) : null,
          ),
alerts.map((alert, idx) => {
            const alertType = alert.kind === 'dependabot' ? 'dependabot' : (alert.kind === 'secret' ? 'secret_scanning' : 'code_scanning')
            const key = `${alertType}:${alert.number}`
            const active = remediation.key === key
            return React.createElement('div', { key: `${alert.kind}:${alert.number ?? idx}` },
              React.createElement('div', { className: 'gho-panel-item' },
                React.createElement('span', { className: 'gho-panel-file' }, alert.kind === 'dependabot' ? (alert.dependency?.packageName || 'pkg') : (alert.kind === 'secret' ? (alert.secretTypeDisplayName || 'Secret') : (alert.ruleId || 'CodeQL'))),
                React.createElement('span', { style: { flex: 1, fontSize: '12px' } }, alert.advisory?.summary || alert.message || alert.secretType || ''),
                React.createElement('span', { className: `gho-badge gho-badge-${(alert.advisory?.severity || alert.ruleSeverity || 'active').toLowerCase() === 'critical' ? 'failing' : 'building'}` }, alert.advisory?.severity || alert.ruleSeverity || alert.state),
                uiFlags.showSecurityFixButton ? React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', disabled: active && remediation.phase === 'loading', onClick: () => loadRemediation(alertType, alert.number) }, t('panelSecurityFix')) : null,
                alert.url ? React.createElement('a', { className: 'gho-link', href: alert.url, target: '_blank', rel: 'noreferrer' }, '↗') : null,
              ),
              active ? React.createElement('div', { className: 'gho-pr-inline-box', style: { margin: '4px 0 8px' } },
                remediation.phase === 'loading' ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
                : remediation.phase === 'error' ? React.createElement('div', { className: 'gho-panel-muted gho-scm-error' }, remediation.error)
                : (() => {
                    const plan = remediation.plan || {}
                    const a = plan.alert || {}
                    const fileLine = alertType === 'dependabot' ? a.manifestPath : (alertType === 'code_scanning' ? `${a.path || ''}${a.startLine != null ? ':' + a.startLine : ''}` : (a.locations && a.locations[0] ? a.locations[0].path : ''))
                    return React.createElement('div', null,
                      React.createElement('div', { style: { fontWeight: 600, fontSize: '12px', marginBottom: '4px' } }, `${t('panelSecurityPlanSummary')}: ${plan.summary || ''}`),
                      React.createElement('div', { className: 'gho-panel-muted', style: { fontSize: '11px' } },
                        a.firstPatchedVersion ? React.createElement('span', null, `${t('panelSecurityPatchedVersion')}: ${a.firstPatchedVersion}`) : null,
                        a.firstPatchedVersion && fileLine ? ' · ' : '',
                        fileLine ? React.createElement('span', null, `${t('panelSecurityFile')}: ${fileLine}`) : null,
                      ),
                      plan.existingPr ? React.createElement('a', { className: 'gho-link', href: plan.existingPr.url, target: '_blank', rel: 'noreferrer' }, `${t('panelSecurityExistingPr')} #${plan.existingPr.number}: ${plan.existingPr.title || ''}`) : null,
                      (plan.recommendedSteps || []).length ? React.createElement('ul', { style: { margin: '4px 0', paddingLeft: '18px', fontSize: '12px' } }, (plan.recommendedSteps || []).slice(0, 4).map((s, i) => React.createElement('li', { key: i }, s))) : null,
                      React.createElement('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px' } },
                        React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', disabled: !plan.agentPrompt, onClick: () => copyRemediationPrompt(key, plan.agentPrompt || '') }, remediation.copied ? t('panelSecurityCopied') : t('panelSecurityCopyPrompt')),
                        remediation.clipboardError ? React.createElement('span', { className: 'gho-panel-muted gho-scm-error', style: { fontSize: '11px' } }, `${t('panelSecurityClipboardFailed')}: ${remediation.clipboardError}`) : null,
                      ),
                    )
                  })()
              ) : null,
            )
          }),
        )
      })()

      const changelogView = (() => {
        if (changelogData.phase === 'loading') return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '8px 0' } }, t('panelLoading'))
        const data = changelogData.data
        if (!data || !data.markdown) return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '8px 0' } }, t('panelChangelogEmpty'))

        return React.createElement('div', { style: { padding: '4px 0' } },
          React.createElement('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '4px 0 8px' } },
            React.createElement('span', { className: 'gho-badge gho-badge-active' }, `Bump: ${data.recommendedBump || 'none'}`),
            React.createElement('span', { style: { fontWeight: 600, fontSize: '13px' } }, data.version || ''),
            React.createElement('div', { style: { marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'center' } },
              shareGistButton('changelog', 'changelog.md', data.markdown),
              React.createElement('button', {
                type: 'button',
                className: 'gho-diagnose-btn',
                onClick: () => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(data.markdown || '').catch((err) => { void err; /* ignore clipboard permission rejection */ })
                  }
                  setCopiedPrompt(true)
                  setTimeout(() => setCopiedPrompt(false), 3000)
                },
              }, copiedPrompt ? t('panelDiagnoseCopied') : t('panelCopyMarkdown')),
            ),
          ),
          React.createElement('pre', {
            style: {
              whiteSpace: 'pre-wrap',
              fontFamily: 'monospace',
              fontSize: '11px',
              lineHeight: '1.4',
              background: 'var(--dsw-alias-bg-layer-2)',
              border: '1px solid var(--dsw-alias-border-l2)',
              borderRadius: '6px',
              padding: '8px',
              maxHeight: '360px',
              overflow: 'auto',
            },
          }, data.markdown),
        )
      })()

      const projectsView = (() => {
        if (projects.phase === 'loading' || projects.phase === 'idle') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        if (projects.phase === 'error') return React.createElement('div', null,
          React.createElement('div', { className: 'gho-panel-muted gho-scm-error' }, projects.error),
          projects.scopeHint ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelProjectsScopeHint')) : null)
        if (!projects.list.length) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelProjectsEmpty'))
        const groups = new Map()
        for (const item of projectItems.items) {
          const key = item.status || t('panelProjectNoStatus')
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key).push(item)
        }
        return React.createElement('div', null,
          React.createElement('div', { className: 'gho-panel-row' },
            React.createElement('span', { className: 'gho-panel-muted' }, t('panelProjects')),
            React.createElement('select', { className: 'gho-panel-input', value: selectedProject, onChange: (e) => setSelectedProject(e.target.value) },
              React.createElement('option', { value: '' }, t('panelProjectsSelect')),
              projects.list.map((p) => React.createElement('option', { key: p.id, value: p.id }, `${p.number} · ${p.title}`)),
            ),
          ),
          selectedProject ? (projectItems.phase === 'loading' ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
            : projectItems.phase === 'error' ? React.createElement('div', null, React.createElement('div', { className: 'gho-panel-muted gho-scm-error' }, projectItems.error), projectItems.scopeHint ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelProjectsScopeHint')) : null)
            : !projectItems.items.length ? React.createElement('div', { className: 'gho-panel-muted' }, t('panelProjectItemsEmpty'))
            : Array.from(groups.entries()).map(([statusName, items]) => React.createElement('div', { key: statusName, style: { margin: '6px 0' } },
              React.createElement('span', { className: 'gho-badge' }, statusName),
              items.map((item) => React.createElement('div', { key: item.id, className: 'gho-panel-item' },
                React.createElement('span', null, `${item.type}${item.number ? ' #' + item.number : ''} ${item.title}`),
                item.url ? React.createElement('a', { className: 'gho-link', href: item.url, target: '_blank', rel: 'noreferrer' }, '↗') : null,
              )),
            ))) : null,
        )
      })()

      const healthView = (() => {
        if (actionsHealth.phase === 'loading' || actionsHealth.phase === 'idle') return React.createElement('div', { className: 'gho-panel-muted' }, t('panelLoading'))
        if (actionsHealth.phase === 'error') return React.createElement('div', { className: 'gho-panel-muted' }, actionsHealth.error)
        const data = actionsHealth.data
        if (!data || data.error) return React.createElement('div', { className: 'gho-panel-muted' }, (data && data.error) || t('panelNoRuns'))
        if (!data.runsAnalyzed) return React.createElement('div', { className: 'gho-panel-muted' }, t('panelNoRuns'))
        const caches = (actionsCaches.data && actionsCaches.data.caches) || []
        const topCaches = [...caches].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 5)
        const usage = actionsCaches.data && actionsCaches.data.usage
        return React.createElement('div', null,
          React.createElement('div', { className: 'gho-panel-row', style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
            React.createElement('span', { className: 'gho-badge' }, `${t('panelOkRate')}: ${data.successRate}%`),
            React.createElement('span', { className: 'gho-badge' }, `${t('panelP95')}: ${data.durationStats.p95Ms} ms`),
            React.createElement('span', { className: 'gho-badge' }, `${t('panelCacheUsage')}: ${usage && usage.usageSizeMB != null ? usage.usageSizeMB : '—'} MB / ${t('panelCacheLimit')}`),
          ),
          (data.flakyBranches.length || data.flakyCommits.length) ? React.createElement('div', null,
            React.createElement('div', { className: 'gho-panel-muted' }, t('panelFlaky')),
            data.flakyBranches.map((f) => React.createElement('div', { key: 'b-' + f.branch, className: 'gho-panel-item' }, `${f.branch}: ${f.switches} switches`)),
            data.flakyCommits.map((f) => React.createElement('div', { key: 'c-' + f.sha, className: 'gho-panel-item' }, `${String(f.sha).slice(0, 7)}: ${f.conclusions.join('/')}`)),
          ) : null,
          React.createElement('div', { className: 'gho-panel-muted' }, t('panelTopCaches')),
          topCaches.length ? topCaches.map((c) => React.createElement('div', { key: c.id, className: 'gho-panel-item' }, `${c.key} — ${Math.round(c.sizeBytes / 1048576 * 10) / 10} MB`))
            : React.createElement('div', { className: 'gho-panel-muted' }, t('panelCachesEmpty')),
        )
      })()

      const milestonesView = milestones.phase === 'ready' && milestones.list.length
        ? React.createElement('div', { className: 'gho-milestones' },
          React.createElement('div', { className: 'gho-panel-muted' }, t('panelMilestones')),
          milestones.list.slice(0, 5).map((m) => React.createElement('div', { key: m.number, className: 'gho-milestone-row' },
            React.createElement('span', { className: 'gho-milestone-title' }, `#${m.number} ${m.title}`),
            React.createElement('span', { className: `gho-badge ${m.overdue ? 'gho-badge-failing' : 'gho-badge-active'}` }, m.overdue ? t('panelMilestoneOverdue') : `${m.progressPct}%`),
            React.createElement('span', { className: 'gho-milestone-bar', role: 'progressbar', 'aria-valuenow': m.progressPct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
              React.createElement('span', { className: 'gho-milestone-fill', style: { width: `${m.progressPct}%` } }),
            ),
            React.createElement('span', { className: 'gho-panel-muted' }, `${m.closedIssues}/${m.openIssues + m.closedIssues}`),
            m.dueOn ? React.createElement('span', { className: 'gho-panel-muted' }, String(m.dueOn).slice(0, 10)) : null,
          )),
        )
        : null

      const runsView = tab === 'runs' ? React.createElement('div', null,
        uiFlags.showActionsHealth ? React.createElement('div', { className: 'gho-panel-row' },
          React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => setShowActionsHealth((v) => !v) }, showActionsHealth ? t('panelActionsHide') : t('panelActionsHealth')),
        ) : null,
        uiFlags.showActionsHealth && showActionsHealth ? healthView : list,
      ) : (tab === 'issues' ? React.createElement('div', null, milestonesView, list) : list)

      const gistToastEl = gistToast ? React.createElement('div', {
        role: 'status',
        style: { position: 'fixed', right: '16px', bottom: '16px', zIndex: 9999, padding: '8px 12px', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-3)', border: '1px solid var(--dsw-alias-border-l2)', color: 'var(--dsw-alias-label-primary)', fontSize: '12px', boxShadow: '0 4px 16px var(--dsw-alias-shadow-l2)' },
      }, gistToast) : null

      if (tab === 'pulls' && selectedPr) {
        return React.createElement('div', { className: 'gho-panel' },
          header,
          React.createElement('div', { className: 'gho-panel-tabs' },
            tabButton('tree', 'Code'),
            tabButton('issues', t('panelIssues')),
            tabButton('pulls', t('panelPulls')),
            tabButton('runs', t('panelRuns')),
            tabButton('security', t('panelSecurity')),
            tabButton('changelog', t('panelChangelog')),
            tabButton('inbox', t('panelInbox')),
            tabButton('matrix', t('panelMatrix')), uiFlags.showProjectsTab ? tabButton('projects', t('panelProjects')) : null,
            React.createElement('button', { type: 'button', className: 'gho-panel-tab', onClick: () => { setRepo(''); setFile(null); setSelectedPr(null) } }, t('panelRepo')),
          ),
          React.createElement(PRReviewWorkspace, {
            repo,
            number: selectedPr,
            t,
            onBack: () => setSelectedPr(null),
            showWorktreeButton: uiFlags.showWorktreeButton,
            showAutoMergeBadge: uiFlags.showAutoMergeBadge,
            showReviewChecklist: uiFlags.showReviewChecklist,
            showPrStack: uiFlags.showPrStack,
            showCodeowners: uiFlags.showCodeowners,
            onSelectPr: (next) => { if (next) setSelectedPr(next) },
          }),
          gistToastEl,
        )
      }

      return React.createElement('div', { className: 'gho-panel' },
        header,
        React.createElement('div', { className: 'gho-panel-tabs' },
          tabButton('tree', 'Code'),
          tabButton('issues', t('panelIssues')),
          tabButton('pulls', t('panelPulls')),
          tabButton('runs', t('panelRuns')),
          tabButton('security', t('panelSecurity')),
          tabButton('changelog', t('panelChangelog')),
          tabButton('inbox', t('panelInbox')),
          tabButton('matrix', t('panelMatrix')), uiFlags.showProjectsTab ? tabButton('projects', t('panelProjects')) : null,
          React.createElement('button', { type: 'button', className: 'gho-panel-tab', onClick: () => { setRepo(''); setFile(null) } }, t('panelRepo')),
        ),
        error ? React.createElement('div', { className: 'gho-panel-muted' }, error) : null,
        tab === 'tree' ? treeView : (tab === 'inbox' ? inboxView : (tab === 'matrix' ? matrixView : (tab === 'projects' ? (uiFlags.showProjectsTab ? projectsView : treeView) : (tab === 'security' ? securityView : (tab === 'changelog' ? changelogView : runsView))))),
        gistToastEl,
      )
    }

    // This file is the whole client half on purpose: DSH loads it as a single bundle through
    // window.__ModuleLoader__, so splitting the card, the tab, the panel and the pull request
    // bar into several files would need a build step the plugin deliberately does not have.
    let cssInstalled = false
    function ensureCss() {
      if (cssInstalled || typeof document === 'undefined') return
      cssInstalled = true
      if (document.querySelector('style[data-dsh-plugin="dsh-github-ops"]')) return
      const style = document.createElement('style')
      style.dataset.dshPlugin = 'dsh-github-ops'
      style.textContent = [
        '.gho-card{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);border-radius:12px;list-style:none}',
        '.gho-head{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;display:flex;align-items:center;gap:12px;padding:14px 16px}',
        '.gho-title{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}',
        '.gho-sub{color:var(--dsw-alias-label-secondary);font-size:13px}',
        '.gho-body{border-top:1px solid var(--dsw-alias-border-l2);margin:0 16px;padding-bottom:8px}',
        '.gho-field{display:flex;flex-direction:column;gap:6px;padding:12px 0}',
        '.gho-label{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
        '.gho-check-label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary);cursor:pointer}',
        '.gho-hint{font-size:12px;color:var(--dsw-alias-label-secondary)}',
        '.gho-status{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:10px 12px;margin:12px 0 0;display:flex;flex-direction:column;gap:6px}',
        '.gho-status-row{display:flex;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
        '.gho-status-key{min-width:88px;color:var(--dsw-alias-label-tertiary)}',
        '.gho-status-value{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
        '.gho-status-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
        '.gho-status-bad{color:var(--dsw-alias-label-error)}',
        '.gho-badge{display:inline-block;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;text-transform:uppercase}',
        '.gho-badge-healthy{background:var(--dsw-alias-color-success-bg,color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,transparent));color:var(--dsw-alias-state-success-primary)}',
        '.gho-badge-failing{background:var(--dsw-alias-color-danger-bg,color-mix(in srgb,var(--dsw-alias-state-error-primary) 15%,transparent));color:var(--dsw-alias-state-error-primary)}',
        '.gho-badge-building{background:var(--dsw-alias-color-warning-bg,color-mix(in srgb,var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary)) 15%,transparent));color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary))}',
        '.gho-badge-released{background:var(--dsw-alias-color-info-bg,color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,transparent));color:var(--dsw-alias-brand-primary)}',
        '.gho-badge-active{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary)}',
        '.gho-step-folded{border-radius:6px;background:var(--dsw-alias-bg-layer-2);margin-bottom:4px}',
        '.gho-step-err{border-left:3px solid var(--dsw-alias-state-error-primary);background:var(--dsw-alias-color-danger-bg,color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent))}',
        '.gho-step-lines{max-height:220px;overflow-y:auto;font-size:11px;padding:6px;margin:2px 0 6px}',
        '.gho-diagnose-btn{font-size:11px;padding:2px 6px;border-radius:4px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:transparent}',
        '.gho-matrix-table{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px}',
        '.gho-matrix-th{text-align:left;padding:4px 6px;border-bottom:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
        '.gho-matrix-td{padding:5px 6px;border-bottom:1px solid var(--dsw-alias-border-l2);vertical-align:middle}',
        '.gho-conflict-bar{display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--dsw-alias-color-warning-bg,color-mix(in srgb,var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary)) 15%,transparent));border:1px solid var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary));border-radius:8px;margin-bottom:6px}',
        '.gho-conflict-title{font-weight:600;font-size:12px;color:var(--dsw-alias-label-primary)}',
        '.gho-conflict-actions{display:flex;gap:6px;margin-left:auto}',
        '.gho-link{appearance:none;border:0;background:0 0;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary);text-decoration:underline;cursor:pointer;padding:0;margin-left:auto}',
        '.gho-scm{display:flex;flex-direction:column;gap:12px;padding:4px 2px;font-size:13px;color:var(--dsw-alias-label-primary)}',
        '.gho-scm-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
        '.gho-scm-repo{font-weight:600}',
        '.gho-scm-branch{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary)}',
        '.gho-scm-counts{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
        '.gho-scm-group{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;overflow:hidden}',
        '.gho-scm-group-head{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--dsw-alias-bg-layer-3);font-size:12px;font-weight:600}',
        '.gho-scm-file{display:flex;align-items:center;gap:8px;padding:6px 12px;cursor:pointer;border-top:1px solid var(--dsw-alias-border-l2)}',
        '.gho-scm-file[aria-selected="true"]{background:var(--dsw-alias-bg-layer-3)}',
        '.gho-scm-badge{min-width:18px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary)}',
        '.gho-scm-path{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.gho-scm-diff{margin:0;padding:10px 12px;max-height:420px;overflow:auto;background:var(--dsw-alias-bg-layer-3);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;white-space:pre}',
        '.gho-scm-meta{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-secondary)}',
        '.gho-scm-chip{border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:2px 8px}',
        '.gho-prbar{display:flex;align-items:center;gap:10px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;font-size:12px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-3)}',
        '.gho-prbar-branch{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-primary)}',
        '.gho-prbar-actions{display:flex;gap:6px;margin-left:auto}',
        '.gho-prbar-btn{appearance:none;font:inherit;font-size:12px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-primary);border-radius:8px;padding:3px 8px}',
        '.gho-prbar-note{color:var(--dsw-alias-label-tertiary)}',
        '.gho-panel{display:flex;flex-direction:column;gap:10px;font-size:12px;color:var(--dsw-alias-label-primary);padding:4px 2px}',
        '.gho-panel-row{display:flex;align-items:center;gap:6px}',
        '.gho-panel-input{flex:1;height:28px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit}',
        '.gho-panel-tabs{display:flex;gap:4px;flex-wrap:wrap}',
        '.gho-panel-tab{appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:2px 10px}',
        '.gho-panel-tab[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}',
        '.gho-panel-item{display:flex;gap:8px;align-items:baseline;padding:5px 2px;border-top:1px solid var(--dsw-alias-border-l2);cursor:pointer}',
        '.gho-panel-item:hover{background:var(--dsw-alias-bg-layer-3)}',
        '.gho-panel-muted{color:var(--dsw-alias-label-tertiary)}',
        '.gho-panel-file{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
        '.gho-panel-pre{margin:0;max-height:340px;overflow:auto;background:var(--dsw-alias-bg-layer-3);border-radius:8px;padding:8px;white-space:pre;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
        '.gho-scm-bar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:8px 10px}',
        '.gho-scm-bar input[type="text"]{flex:1;min-width:160px;height:28px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit}',
        '.gho-scm-btn{appearance:none;font:inherit;font-size:12px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-primary);border-radius:8px;padding:3px 8px}',
        '.gho-scm-btn[disabled]{opacity:.5;cursor:default}',
        '.gho-scm-btn-warn{border-color:var(--dsw-alias-label-error);color:var(--dsw-alias-label-error)}',
        '.gho-scm-actions{display:flex;gap:4px;margin-left:auto}',
        '.gho-scm-push-guard{border:1px solid var(--dsw-alias-label-error);border-radius:6px;padding:8px;margin:6px 0;display:flex;flex-direction:column;gap:6px}',
        '.gho-scm-push-findings{margin:0;padding-left:18px;max-height:150px;overflow:auto;font-size:12px}',
        '.gho-reflog{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px;margin:6px 0;display:flex;flex-direction:column;gap:4px}',
        '.gho-reflog-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px}',
        '.gho-reflog-sha{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
        '.gho-reflog-time{color:var(--dsw-alias-label-secondary)}',
        '.gho-reflog-recover{display:inline-flex;align-items:center;gap:4px}',
        '.gho-reflog-recover input{border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-primary);border-radius:6px;padding:2px 6px;font:inherit;font-size:12px}',
        '.gho-milestones{display:flex;flex-direction:column;gap:4px;padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l2);margin-bottom:4px}',
        '.gho-milestone-row{display:flex;align-items:center;gap:6px;font-size:11px}',
        '.gho-milestone-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}',
        '.gho-milestone-bar{width:64px;height:6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);overflow:hidden}',
        '.gho-milestone-fill{display:block;height:100%;background:var(--dsw-alias-brand-primary)}',
        '.gho-scm-check{display:flex;align-items:center;gap:4px;color:var(--dsw-alias-label-secondary)}',
        '.gho-scm-error{color:var(--dsw-alias-label-error)}',
        '.gho-input-area{height:auto;min-height:64px;padding:8px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;resize:vertical}',
        '.gho-input{height:34px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);border-radius:8px;padding:0 12px;font-size:13px}',
        '.gho-foot{border-top:1px solid var(--dsw-alias-border-l2);display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px}',
        '.gho-save{appearance:none;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:5px 14px;font-size:13px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}',
        '.gho-save[disabled]{opacity:.6;cursor:default}',
        '.gho-note{font-size:12px;color:var(--dsw-alias-label-secondary);margin-right:auto}',
        '.gho-chev{margin-left:auto;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s}',
        '.gho-chev-open{transform:rotate(180deg)}',
        '.gho-diff-container{display:flex;flex-direction:column;gap:8px;max-height:450px;overflow:auto}',
        '.gho-diff-hunk{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-3)}',
        '.gho-diff-hunk-head{display:flex;align-items:center;justify-content:space-between;padding:4px 8px;background:var(--dsw-alias-bg-layer-2);border-bottom:1px solid var(--dsw-alias-border-l2);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px}',
        '.gho-diff-hunk-title{color:var(--dsw-alias-label-secondary);font-weight:600}',
        '.gho-diff-hunk-body{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.45}',
        '.gho-diff-line{display:flex;white-space:pre}',
        '.gho-diff-char{width:20px;user-select:none;text-align:center;flex-shrink:0}',
        '.gho-diff-text{flex:1;overflow-x:auto}',
        '.gho-diff-add{background:var(--dsw-alias-color-success-bg,color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent));color:var(--dsw-alias-label-primary)}',
        '.gho-diff-add .gho-diff-char{color:var(--dsw-alias-state-success-primary)}',
        '.gho-diff-del{background:var(--dsw-alias-color-danger-bg,color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent));color:var(--dsw-alias-label-primary)}',
        '.gho-diff-del .gho-diff-char{color:var(--dsw-alias-state-error-primary)}',
        '.gho-diff-hunk_header{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);padding:2px 8px}',
        '.gho-diff-meta{color:var(--dsw-alias-label-tertiary)}',
        '.gho-git-graph{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;max-height:220px;overflow:auto;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);display:flex;flex-direction:column;gap:3px}',
        '.gho-graph-row{display:flex;align-items:center;gap:6px;white-space:nowrap}',
        '.gho-graph-conn{color:var(--dsw-alias-label-tertiary)}',
        '.gho-graph-glyph{font-weight:700;color:var(--dsw-alias-brand-primary);white-space:pre}',
        '.gho-graph-sha{color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary));font-weight:600}',
        '.gho-graph-refs{display:inline-flex;gap:4px}',
        '.gho-graph-ref{background:var(--dsw-alias-brand-bg,color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,transparent));color:var(--dsw-alias-brand-primary);border-radius:4px;padding:1px 5px;font-size:10px}',
        '.gho-graph-msg{color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis}',
        '.gho-graph-meta{color:var(--dsw-alias-label-tertiary);margin-left:auto;padding-left:8px;font-size:10px}',
        '.gho-toasts{position:fixed;bottom:16px;right:16px;z-index:99999;display:flex;flex-direction:column;gap:8px;pointer-events:none}',
        '.gho-toast{pointer-events:auto;min-width:240px;max-width:360px;padding:8px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);box-shadow:0 4px 12px var(--dsw-alias-shadow-color,color-mix(in srgb,var(--dsw-alias-label-primary) 15%,transparent));font-size:12px;display:flex;flex-direction:column;gap:2px}',
        '.gho-toast-success{border-left:4px solid var(--dsw-alias-state-success-primary)}',
        '.gho-toast-warn{border-left:4px solid var(--dsw-alias-state-error-primary)}',
        '.gho-toast-info{border-left:4px solid var(--dsw-alias-brand-primary)}',
        '.gho-pr-workspace{display:flex;flex-direction:column;gap:10px;padding:8px 0}',
        '.gho-pr-header{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}',
        '.gho-pr-file{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;margin-bottom:12px;overflow:hidden}',
        '.gho-pr-file-head{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:var(--dsw-alias-bg-layer-2);border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;font-weight:600}',
        '.gho-pr-line-wrap{display:flex;flex-direction:column}',
        '.gho-pr-gutter{width:60px;flex-shrink:0;display:flex;justify-content:space-between;padding:0 6px;user-select:none;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-2);border-right:1px solid var(--dsw-alias-border-l2);cursor:pointer}',
        '.gho-pr-gutter:hover{background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,transparent));color:var(--dsw-alias-brand-primary)}',
        '.gho-pr-thread{margin:6px 12px;padding:8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);font-size:12px}',
        '.gho-pr-thread-head{display:flex;justify-content:space-between;margin-bottom:6px;font-weight:600}',
        '.gho-pr-comment{margin:4px 0;padding:4px 0;border-bottom:1px solid var(--dsw-alias-border-l2)}',
        '.gho-pr-comment:last-child{border-bottom:0}',
        '.gho-pr-inline-box{margin:6px 12px;padding:8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);display:flex;flex-direction:column;gap:6px}',
        '.gho-badge-unsigned{background:color-mix(in srgb,var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary)) 15%,transparent);color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary))}',
        '.gho-preview-strip{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;font-size:11px}',
        '.gho-preview-chip{border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:1px 8px;text-decoration:none;color:var(--dsw-alias-label-primary)}',
        '.gho-preview-success{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}',
        '.gho-preview-failure{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
        '.gho-preview-in_progress{border-color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary));color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-warn-primary))}',
      ].join('\n')
      document.head.appendChild(style)
    }

    function safePreviewHref(raw) {
      try {
        const parsed = new URL(String(raw || ''))
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
      } catch (err) { void err; /* unsafe or malformed URL */ }
      return ''
    }

    function PRReviewWorkspace(props) {
      const repo = props.repo
      const number = props.number
      const t = props.t || ((key) => key)
      const onBack = props.onBack
      const canWorktree = props.showWorktreeButton !== false
      const canMergeBadge = props.showAutoMergeBadge !== false
      const canChecklist = props.showReviewChecklist !== false
      const canStack = props.showPrStack !== false
      const canCodeowners = props.showCodeowners !== false
      const onSelectPr = props.onSelectPr

      const [reviewData, setReviewData] = React.useState({ phase: 'loading', data: null, error: '' })
      const [activeComment, setActiveComment] = React.useState(null)
      const [replyState, setReplyState] = React.useState({ threadId: null, commentId: null, body: '' })
      const [reviewSubmit, setReviewSubmit] = React.useState({ open: false, body: '', event: 'COMMENT' })
      const [busy, setBusy] = React.useState('')
      const [actionError, setActionError] = React.useState('')
      const [worktreeForm, setWorktreeForm] = React.useState({ open: false, path: `.worktrees/pr-${number}`, created: '', error: '' })
      const [worktreeBusy, setWorktreeBusy] = React.useState(false)
      const [checklistOpen, setChecklistOpen] = React.useState(false)

      const loadData = React.useCallback(() => {
        setReviewData((prev) => ({ ...prev, phase: 'loading', error: '' }))
        fetchWithTimeout(`${PR_REVIEW_PATH}?repo=${encodeURIComponent(repo)}&number=${number}`, { headers: { accept: 'application/json' } })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((payload) => {
            if (payload.configured === false) {
              setReviewData({ phase: 'error', data: null, error: payload.guidance || t('panelNoAccess') })
              return
            }
            setReviewData({ phase: 'ready', data: payload, error: '' })
          })
          .catch((err) => setReviewData({ phase: 'error', data: null, error: String((err && err.message) || err) }))
      }, [repo, number, t])

      React.useEffect(() => {
        loadData()
      }, [loadData])

      const sendAction = (action, extra) => {
        setBusy(action)
        setActionError('')
        return fetchWithTimeout(PR_REVIEW_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ action, repo, number, ...(extra || {}) }),
        })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((payload) => {
            setBusy('')
            if (!payload.ok) throw new Error(payload.error || 'Action failed')
            loadData()
            return payload
          })
          .catch((err) => {
            setBusy('')
            setActionError(String((err && err.message) || err))
          })
      }

      const createWorktree = () => {
        setWorktreeBusy(true)
        setWorktreeForm((s) => ({ ...s, error: '' }))
        fetchWithTimeout(SCM_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ action: 'prWorktreeCheckout', args: { prNumber: number, path: worktreeForm.path, confirm: true } }),
        }, 120000)
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((payload) => {
            setWorktreeBusy(false)
            if (!payload || payload.ok !== true) throw new Error((payload && payload.error) || 'worktree failed')
            const created = payload.worktreePath || worktreeForm.path
            setWorktreeForm({ open: false, path: worktreeForm.path, created, error: '' })
          })
          .catch((err) => {
            setWorktreeBusy(false)
            setWorktreeForm((s) => ({ ...s, error: String((err && err.message) || err) }))
          })
      }

      const useWorktree = (targetPath) => {
        try { localStorage.setItem('gho-scm-cwd', targetPath) } catch (err) { void err; /* storage unavailable */ }
        try {
          if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('dsh-github-ops:scm-cwd', { detail: targetPath }))
          }
        } catch (err) { void err; /* event delivery is best-effort */ }
      }

      if (reviewData.phase === 'loading') {
        return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '16px' } }, t('panelLoading'))
      }
      if (reviewData.phase === 'error' || !reviewData.data) {
        return React.createElement('div', { className: 'gho-panel-muted', style: { padding: '16px' } },
          React.createElement('button', { type: 'button', className: 'gho-link', onClick: onBack }, t('panelPrBack')),
          React.createElement('div', { className: 'gho-scm-error', style: { marginTop: '8px' } }, reviewData.error || t('panelEmpty')),
        )
      }

      const pull = reviewData.data.pull || {}
      const files = reviewData.data.files || []
      const threads = reviewData.data.threads || []
      const reviewChecklist = reviewData.data.reviewChecklist || []
      const reviewProfile = reviewData.data.reviewProfile || null
      const reviewWarnings = reviewData.data.reviewWarnings || []
      const prStack = reviewData.data.stack || null
      const codeowners = reviewData.data.codeowners || null
      const commitSignatures = reviewData.data.commitSignatures || null
      const previewsData = reviewData.data.previews || null
      const previewStrip = previewsData && Array.isArray(previewsData.previews)
        ? (() => {
            const links = previewsData.previews
              .map((preview) => ({ ...preview, href: safePreviewHref(preview && preview.environmentUrl) }))
              .filter((preview) => preview.href)
            if (!links.length) return null
            return React.createElement('div', { className: 'gho-preview-strip' },
              links.map((preview) => React.createElement('a', {
                key: `preview-${preview.deploymentId}`,
                className: `gho-preview-chip gho-preview-${preview.state || 'unknown'}`,
                href: preview.href,
                target: '_blank',
                rel: 'noopener noreferrer',
                title: preview.environment || '',
              }, `${t('panelPreview')}: ${preview.state || 'unknown'} ↗`)),
            )
          })()
        : null
      const codeownersStrip = canCodeowners && codeowners && (codeowners.requiredOwners || []).length ? React.createElement('div', {
        style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', margin: '6px 0', fontSize: '11px' },
      },
        React.createElement('span', { className: 'gho-panel-muted' }, `${t('panelCodeowners')}: ${codeowners.requiredOwners.join(', ')}`),
        codeowners.sourcePath ? React.createElement('span', { className: 'gho-panel-muted' }, `(${codeowners.sourcePath})`) : null,
      ) : null
      const stackStrip = canStack && prStack && Array.isArray(prStack.prs) && prStack.prs.length > 1 ? React.createElement('div', {
        style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', margin: '6px 0', fontSize: '11px' },
      },
        React.createElement('span', { className: 'gho-panel-muted' }, `${t('panelPrStack')}: ${(prStack.numbers || []).map((n) => `#${n}`).join(' → ')}`),
        prStack.parent && onSelectPr ? React.createElement('button', {
          type: 'button', className: 'gho-diagnose-btn', onClick: () => onSelectPr(prStack.parent.number),
        }, `← ${t('panelPrStackParent')} #${prStack.parent.number}`) : null,
        (prStack.children || []).map((child) => React.createElement('button', {
          key: child.number,
          type: 'button',
          className: 'gho-diagnose-btn',
          onClick: () => { if (onSelectPr) onSelectPr(child.number) },
        }, `${t('panelPrStackChild')} #${child.number} →`)),
      ) : null
      const checklistToggle = canChecklist && (reviewChecklist.length || reviewProfile) ? React.createElement('div', { style: { margin: '6px 0' } },
        React.createElement('button', {
          type: 'button',
          className: 'gho-diagnose-btn',
          onClick: () => setChecklistOpen((open) => !open),
        }, `${checklistOpen ? '▾' : '▸'} ${t('panelReviewChecklist')} (${reviewChecklist.length})`),
        checklistOpen ? React.createElement('div', { className: 'gho-pr-inline-box', style: { marginTop: '6px' } },
          reviewProfile ? React.createElement('div', { className: 'gho-panel-muted', style: { fontSize: '11px', marginBottom: '4px' } },
            `${t('panelReviewChecklistProfile')}: ${reviewProfile.preset} · ${reviewProfile.source}`,
          ) : null,
          reviewChecklist.map((item) => React.createElement('div', {
            key: item.id,
            style: { display: 'flex', gap: '8px', alignItems: 'baseline', padding: '3px 0', fontSize: '12px' },
          },
            React.createElement('span', { className: `gho-badge gho-badge-${item.status === 'fail' ? 'failing' : (item.status === 'warn' ? 'building' : 'healthy')}` },
              t(item.status === 'fail' ? 'panelChecklistFail' : (item.status === 'warn' ? 'panelChecklistWarn' : 'panelChecklistPass'))),
            React.createElement('span', { style: { fontWeight: 600 } }, item.label),
            React.createElement('span', { className: 'gho-panel-muted', style: { flex: 1 } }, item.detail),
          )),
          reviewWarnings.length ? React.createElement('div', { className: 'gho-scm-error', style: { fontSize: '11px', marginTop: '4px' } }, reviewWarnings.join('; ')) : null,
        ) : null,
      ) : null

      const header = React.createElement('div', { className: 'gho-pr-header' },
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          React.createElement('button', { type: 'button', className: 'gho-link', style: { margin: 0 }, onClick: onBack }, t('panelPrBack')),
          React.createElement('div', { style: { display: 'flex', gap: '6px' } },
            canWorktree ? React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', disabled: Boolean(busy) || worktreeBusy, onClick: () => setWorktreeForm((s) => ({ ...s, open: true, error: '' })) }, t('panelPrOpenWorktree')) : null,
            React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', disabled: Boolean(busy), onClick: loadData }, t('panelPrRefresh')),
            React.createElement('button', {
              type: 'button',
              className: 'gho-diagnose-btn',
              style: { background: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))', color: 'var(--dsw-alias-label-white, var(--dsw-alias-bg-layer-1))', border: 0 },
              onClick: () => setReviewSubmit((s) => ({ ...s, open: !s.open })),
            }, t('panelPrSubmitReview')),
          ),
        ),
        React.createElement('div', { style: { display: 'flex', gap: '8px', alignItems: 'baseline' } },
          React.createElement('strong', { style: { fontSize: '14px' } }, `#${pull.number} ${pull.title}`),
          React.createElement('span', { className: `gho-badge gho-badge-${pull.state === 'open' ? 'active' : (pull.merged ? 'healthy' : 'failing')}` }, pull.state),
          canMergeBadge && pull.autoMergeRequest ? React.createElement('span', { className: 'gho-badge gho-badge-active' }, t('panelPrAutoMerge')) : null,
          canMergeBadge && pull.mergeQueueEntry ? React.createElement('span', { className: 'gho-badge gho-badge-building' }, t('panelPrInQueue')) : null,
          commitSignatures && commitSignatures.unverifiedCount > 0 ? React.createElement('span', { className: 'gho-badge gho-badge-unsigned' }, `${t('panelUnsignedCommits')}: ${commitSignatures.unverifiedCount}`) : null,
        ),
        React.createElement('div', { className: 'gho-panel-muted', style: { fontSize: '11px', display: 'flex', gap: '10px' } },
          React.createElement('span', null, `${pull.base || 'main'} ← ${pull.head || ''}`),
          React.createElement('span', null, `@${pull.author || 'unknown'}`),
          pull.changedFiles ? React.createElement('span', null, `${pull.changedFiles} files (+${pull.additions || 0} -${pull.deletions || 0})`) : null,
        ),
        actionError ? React.createElement('div', { className: 'gho-scm-meta gho-scm-error' }, actionError) : null,
      )

      const reviewSubmitBox = reviewSubmit.open ? React.createElement('div', { className: 'gho-pr-inline-box', style: { margin: '8px 0' } },
        React.createElement('div', { style: { display: 'flex', gap: '8px', marginBottom: '4px' } },
          React.createElement('button', {
            type: 'button',
            className: `gho-diagnose-btn${reviewSubmit.event === 'COMMENT' ? ' gho-badge-active' : ''}`,
            onClick: () => setReviewSubmit((s) => ({ ...s, event: 'COMMENT' })),
          }, t('panelPrComment')),
          React.createElement('button', {
            type: 'button',
            className: `gho-diagnose-btn${reviewSubmit.event === 'APPROVE' ? ' gho-badge-healthy' : ''}`,
            onClick: () => setReviewSubmit((s) => ({ ...s, event: 'APPROVE' })),
          }, t('panelPrApprove')),
          React.createElement('button', {
            type: 'button',
            className: `gho-diagnose-btn${reviewSubmit.event === 'REQUEST_CHANGES' ? ' gho-badge-failing' : ''}`,
            onClick: () => setReviewSubmit((s) => ({ ...s, event: 'REQUEST_CHANGES' })),
          }, t('panelPrRequestChanges')),
        ),
        React.createElement('textarea', {
          className: 'gho-panel-input',
          style: { minHeight: '60px', resize: 'vertical' },
          placeholder: t('panelPrReviewBody'),
          value: reviewSubmit.body,
          onChange: (e) => setReviewSubmit((s) => ({ ...s, body: e.target.value })),
        }),
        React.createElement('div', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
          React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => setReviewSubmit({ open: false, body: '', event: 'COMMENT' }) }, t('scmAbort')),
          React.createElement('button', {
            type: 'button',
            className: 'gho-diagnose-btn',
            style: { background: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))', color: 'var(--dsw-alias-label-white, var(--dsw-alias-bg-layer-1))', border: 0 },
            disabled: Boolean(busy),
            onClick: () => sendAction('submit_review', { body: reviewSubmit.body, event: reviewSubmit.event }).then(() => setReviewSubmit({ open: false, body: '', event: 'COMMENT' })),
          }, t('panelPrSubmitReview')),
        ),
      ) : null

      const filesList = React.createElement('div', null,
        React.createElement('div', { style: { fontWeight: 600, fontSize: '13px', margin: '10px 0 6px' } }, `${t('panelPrFilesChanged')} (${files.length})`),
        files.map((file, fIdx) => React.createElement('div', { key: file.filename || fIdx, className: 'gho-pr-file' },
          React.createElement('div', { className: 'gho-pr-file-head' },
            React.createElement('span', null, file.filename),
            React.createElement('span', { className: 'gho-panel-muted' }, `+${file.additions} -${file.deletions} · ${file.status}`),
          ),
          (!file.hunks || file.hunks.length === 0)
            ? React.createElement('div', { className: 'gho-panel-muted', style: { padding: '8px 12px' } }, t('panelPrEmptyDiff'))
            : file.hunks.map((hunk, hIdx) => React.createElement('div', { key: hIdx, className: 'gho-diff-hunk' },
                React.createElement('div', { className: 'gho-diff-hunk-head' },
                  React.createElement('span', { className: 'gho-diff-hunk-title' }, hunk.header),
                ),
                React.createElement('div', { className: 'gho-diff-hunk-body' },
                  hunk.lines.map((line, lIdx) => {
                    const isHeader = line.type === 'hunk_header'
                    if (isHeader) return null
                    const targetLine = line.newLine || line.oldLine
                    const isCommenting = activeComment && activeComment.path === file.filename && activeComment.line === targetLine
                    const matchingThreads = threads.filter((th) => th.path === file.filename && (th.line === line.newLine || (!line.newLine && th.line === line.oldLine)))

                    return React.createElement('div', { key: lIdx, className: 'gho-pr-line-wrap' },
                      React.createElement('div', { className: `gho-diff-line gho-diff-${line.type}` },
                        React.createElement('div', {
                          className: 'gho-pr-gutter',
                          title: t('panelPrAddComment'),
                          onClick: () => setActiveComment({ path: file.filename, line: targetLine, side: line.newLine ? 'RIGHT' : 'LEFT', body: '' }),
                        },
                          React.createElement('span', null, line.oldLine || ' '),
                          React.createElement('span', null, line.newLine || ' '),
                        ),
                        React.createElement('span', { className: 'gho-diff-char' }, line.type === 'add' ? '+' : (line.type === 'del' ? '-' : ' ')),
                        React.createElement('span', { className: 'gho-diff-text' }, line.type === 'add' || line.type === 'del' ? line.text.slice(1) : line.text),
                      ),
                      isCommenting ? React.createElement('div', { className: 'gho-pr-inline-box' },
                        React.createElement('textarea', {
                          className: 'gho-panel-input',
                          style: { minHeight: '50px' },
                          placeholder: t('panelPrCommentPlaceholder'),
                          value: activeComment.body,
                          onChange: (e) => setActiveComment((prev) => ({ ...prev, body: e.target.value })),
                        }),
                        React.createElement('div', { style: { display: 'flex', gap: '6px', justifyContent: 'space-between' } },
                          React.createElement('button', {
                            type: 'button',
                            className: 'gho-diagnose-btn',
                            onClick: () => {
                              const snippet = line.type === 'add' || line.type === 'del' ? line.text.slice(1) : line.text
                              setActiveComment((prev) => ({ ...prev, body: (prev.body ? prev.body + '\n' : '') + '```suggestion\n' + snippet + '\n```' }))
                            },
                          }, t('panelPrInsertSuggestion')),
                          React.createElement('div', { style: { display: 'flex', gap: '6px' } },
                            React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => setActiveComment(null) }, t('scmAbort')),
                            React.createElement('button', {
                              type: 'button',
                              className: 'gho-diagnose-btn',
                              style: { background: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))', color: 'var(--dsw-alias-label-white, var(--dsw-alias-bg-layer-1))', border: 0 },
                              disabled: Boolean(busy) || !activeComment.body.trim(),
                              onClick: () => sendAction('comment', { path: activeComment.path, line: activeComment.line, side: activeComment.side, body: activeComment.body }).then(() => setActiveComment(null)),
                            }, t('panelPrAddComment')),
                          ),
                        ),
                      ) : null,
                      matchingThreads.map((th, thIdx) => React.createElement('div', { key: th.id || thIdx, className: 'gho-pr-thread' },
                        React.createElement('div', { className: 'gho-pr-thread-head' },
                          React.createElement('span', null, `Thread #${String(th.id).slice(-6)}`),
                          React.createElement('span', { className: `gho-badge gho-badge-${th.isResolved ? 'healthy' : 'building'}` }, th.isResolved ? t('panelPrResolved') : t('panelPrUnresolved')),
                        ),
                        (th.comments || []).map((c, cIdx) => React.createElement('div', { key: c.id || cIdx, className: 'gho-pr-comment' },
                          React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', color: 'var(--dsw-alias-label-secondary)' } },
                            React.createElement('strong', null, `@${c.author}`),
                            React.createElement('span', null, c.createdAt ? new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''),
                          ),
                          React.createElement('div', { style: { whiteSpace: 'pre-wrap', margin: '4px 0' } }, c.body),
                          c.body && c.body.includes('```suggestion') ? React.createElement('button', {
                            type: 'button',
                            className: 'gho-diagnose-btn',
                            style: { background: 'var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent))', color: 'var(--dsw-alias-brand-primary)', border: 0, margin: '4px 0' },
                            disabled: Boolean(busy),
                            onClick: () => sendAction('apply_suggestion', { commentId: c.databaseId || c.id, message: 'Apply suggestion' }),
                          }, t('panelPrApplySuggestion')) : null,
                        )),
                        React.createElement('div', { style: { display: 'flex', gap: '6px', marginTop: '6px', justifyContent: 'flex-end' } },
                          replyState.threadId === th.id ? React.createElement('div', { style: { width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' } },
                            React.createElement('input', {
                              className: 'gho-panel-input',
                              placeholder: t('panelPrReplyPlaceholder'),
                              value: replyState.body,
                              onChange: (e) => setReplyState((s) => ({ ...s, body: e.target.value })),
                            }),
                            React.createElement('div', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                              React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => setReplyState({ threadId: null, commentId: null, body: '' }) }, t('scmAbort')),
                              React.createElement('button', {
                                type: 'button',
                                className: 'gho-diagnose-btn',
                                style: { background: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))', color: 'var(--dsw-alias-label-white, var(--dsw-alias-bg-layer-1))', border: 0 },
                                disabled: Boolean(busy) || !replyState.body.trim(),
                                onClick: () => sendAction('reply_thread', { threadId: th.id, commentId: th.comments?.[0]?.databaseId, body: replyState.body }).then(() => setReplyState({ threadId: null, commentId: null, body: '' })),
                              }, t('panelPrReply')),
                            ),
                          ) : React.createElement('div', { style: { display: 'flex', gap: '6px' } },
                            React.createElement('button', {
                              type: 'button',
                              className: 'gho-diagnose-btn',
                              onClick: () => setReplyState({ threadId: th.id, commentId: th.comments?.[0]?.databaseId, body: '' }),
                            }, t('panelPrReply')),
                            React.createElement('button', {
                              type: 'button',
                              className: 'gho-diagnose-btn',
                              disabled: Boolean(busy),
                              onClick: () => sendAction('resolve_thread', { threadId: th.id, resolve: !th.isResolved }),
                            }, th.isResolved ? t('panelPrUnresolve') : t('panelPrResolve')),
                          ),
                        ),
                      )),
                    )
                  }),
                ),
              )),
        )),
      )

      const worktreeBox = canWorktree && worktreeForm.open ? React.createElement('div', { className: 'gho-pr-inline-box', style: { margin: '8px 0' } },
        React.createElement('div', { style: { fontWeight: 600, fontSize: '12px', marginBottom: '4px' } }, t('panelPrWorktreeTitle')),
        React.createElement('label', { className: 'gho-label' }, t('panelPrWorktreePath')),
        React.createElement('input', { className: 'gho-panel-input', value: worktreeForm.path, onChange: (e) => setWorktreeForm((s) => ({ ...s, path: e.target.value })) }),
        worktreeForm.error ? React.createElement('div', { className: 'gho-scm-error' }, `${t('panelPrWorktreeFailed')}: ${worktreeForm.error}`) : null,
        React.createElement('div', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '6px' } },
          React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => setWorktreeForm((s) => ({ ...s, open: false, error: '' })) }, t('scmAbort')),
          React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', disabled: worktreeBusy, onClick: createWorktree }, worktreeBusy ? t('panelLoading') : t('panelPrWorktreeConfirm')),
        ),
      ) : null
      const worktreeToast = canWorktree && worktreeForm.created ? React.createElement('div', { className: 'gho-scm-meta', style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '6px 0' } },
        React.createElement('span', null, `${t('panelPrWorktreeCreated')}: ${worktreeForm.created}`),
        React.createElement('button', { type: 'button', className: 'gho-diagnose-btn', onClick: () => useWorktree(worktreeForm.created) }, t('panelPrWorktreeUse')),
      ) : null

      return React.createElement('div', { className: 'gho-pr-workspace' },
        header,
        previewStrip,
        stackStrip,
        codeownersStrip,
        checklistToggle,
        worktreeToast,
        worktreeBox,
        reviewSubmitBox,
        filesList,
      )
    }


    function makeTranslator(locale) {
      const dict = String(locale || '').startsWith('zh') ? zh : en
      const fallback = en
      return (key) => dict[key] || fallback[key] || key
    }

    /**
     * Settings form. It checks the snapshot STATUS, not the value: while the host has
     * not answered, or does not know the namespace, the fields must not look editable.
     */
    function GitHubOpsCard(props) {
      ensureCss()
      const ctx = props.ctx
      const page = !!(props && props.view === 'page')
      const t = props.t || makeTranslator(props.locale)
      const [open, setOpen] = React.useState(!!page)
      const [snapshot, setSnapshot] = React.useState({ status: 'loading', value: {} })
      const [draft, setDraft] = React.useState(null)
      const [saving, setSaving] = React.useState(false)
      const [message, setMessage] = React.useState('')
      const [accessStatus, setAccessStatus] = React.useState(null)
      const [statusError, setStatusError] = React.useState('')
      const [updateInfo, setUpdateInfo] = React.useState(null)
      const [updateMessage, setUpdateMessage] = React.useState('')
      const [updating, setUpdating] = React.useState(false)

      const loadStatus = React.useCallback(() => {
        setAccessStatus('loading')
        setStatusError('')
        if (typeof fetch !== 'function') {
          setAccessStatus(null)
          setStatusError('fetch is unavailable in this client')
          return
        }
        fetchWithTimeout(STATUS_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => { setAccessStatus(payload); linkState.enabled = payload && payload.interceptLinks === true })
          .catch((err) => { setAccessStatus(null); setStatusError(String((err && err.message) || err)) })
      }, [])

      const loadUpdateStatus = React.useCallback(() => {
        if (typeof fetch !== 'function') {
          setUpdateInfo({ error: 'fetch is unavailable in this client' })
          return
        }
        fetchWithTimeout(UPDATE_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then((payload) => setUpdateInfo(payload))
          .catch((err) => setUpdateInfo({ error: String((err && err.message) || err) }))
      }, [])

      const runUpdate = React.useCallback(() => {
        if (typeof fetch !== 'function' || updating) return
        setUpdating(true)
        setUpdateMessage('')
        fetchWithTimeout(UPDATE_PATH, {
          method: 'POST',
          headers: { accept: 'application/json', 'x-dsh-plugin-update': '1' },
        }, 120000)
          .then((response) => (response.ok
            ? response.json()
            : response.json().then((body) => Promise.reject(new Error((body && body.error) || `HTTP ${response.status}`)))))
          .then((payload) => {
            setUpdating(false)
            setUpdateInfo(payload)
            setUpdateMessage(payload && payload.restartRequired ? t('updateRestart') : '')
          })
          .catch((err) => {
            setUpdating(false)
            setUpdateMessage(`${t('updateFailed')}: ${String((err && err.message) || err)}`)
          })
      }, [updating, t])

      React.useEffect(() => {
        if (open && accessStatus === null && !statusError) loadStatus()
      }, [open, accessStatus, statusError, loadStatus])

      React.useEffect(() => {
        if (open && updateInfo === null) loadUpdateStatus()
      }, [open, updateInfo, loadUpdateStatus])

      let scope = null
      try {
        scope = ctx && ctx.configForms && ctx.configForms.get(NS)
      } catch {
        scope = null
      }

      React.useEffect(() => {
        if (!scope || typeof scope.subscribe !== 'function') {
          setSnapshot({ status: 'unavailable', value: {} })
          return undefined
        }
        const read = () => {
          const next = scope.getSnapshot()
          setSnapshot(next || { status: 'unavailable', value: {} })
          setDraft((current) => current || { ...(next && next.value ? next.value : {}) })
        }
        read()
        return scope.subscribe(read)
      }, [scope])

      if (props && props.view === 'summary') {
        return React.createElement('div', { className: 'gho-sub' }, t('sub'))
      }

      const status = snapshot.status
      const value = snapshot.value || {}
      const ready = status === 'ready'
      const writable = ready && snapshot.writable !== false
      const current = draft || { ...value }

      const change = (key, next) => {
        setMessage('')
        setDraft({ ...current, [key]: next })
      }

      const save = async () => {
        if (!scope || typeof scope.set !== 'function') return
        setSaving(true)
        const failed = []
        const keys = ['tokenEnv', 'tokenSource', 'defaultRepository', 'baseUrl', 'profilesJson', 'activeProfile', 'timeoutMs', 'maxRetries', 'reviewRulesJson', 'reviewPreset', 'showPrBar', 'showWorktreeButton', 'showProjectsTab', 'showActionsHealth', 'showSecurityFixButton', 'showHygieneMode', 'showAutoMergeBadge', 'showReviewChecklist', 'showShareGistButton', 'showRunArtifacts', 'showPrStack', 'showProfileSelector', 'showCodeowners', 'showInboxActions', 'prePushGuardrails', 'interceptLinks']
        for (const key of keys) {
          if (current[key] === value[key]) continue
          let next = current[key]
          if (key === 'timeoutMs' || key === 'maxRetries') {
            const numeric = Number(next)
            if (!Number.isFinite(numeric) || numeric <= 0) {
              failed.push(`${t(key)}: ${t('invalidNumber')}`)
              continue
            }
            next = numeric
          } else if (key === 'showPrBar' || key === 'showWorktreeButton' || key === 'showProjectsTab' || key === 'showActionsHealth' || key === 'showSecurityFixButton' || key === 'showHygieneMode' || key === 'showAutoMergeBadge' || key === 'showReviewChecklist' || key === 'showShareGistButton' || key === 'showRunArtifacts' || key === 'showPrStack' || key === 'showProfileSelector' || key === 'showCodeowners' || key === 'showInboxActions' || key === 'prePushGuardrails') {
            next = next !== false
          } else if (key === 'interceptLinks') {
            next = next === true
          }
          try {
            await scope.set(key, next)
          } catch (err) {
            failed.push(`${key}: ${(err && err.message) || err}`)
          }
        }
        setSaving(false)
        setMessage(failed.length ? t('savedPartial') + failed.join('; ') : t('saved'))
        setDraft({ ...current })
      }

      const field = (key, labelKey, hintKey, kind) => React.createElement('div', { className: 'gho-field' },
        kind === 'boolean'
          ? React.createElement('label', { className: 'gho-check-label', htmlFor: `${NS}-${key}` },
            React.createElement('input', {
              id: `${NS}-${key}`,
              type: 'checkbox',
              checked: key === 'interceptLinks' ? current[key] === true : current[key] !== false,
              disabled: !writable,
              onChange: (event) => change(key, event.target.checked),
            }),
            t(labelKey),
          )
          : React.createElement('label', { className: 'gho-label', htmlFor: `${NS}-${key}` }, t(labelKey)),
        React.createElement('div', { className: 'gho-hint' }, t(hintKey)),
        kind === 'boolean'
          ? null
          : (kind === 'json'
            ? React.createElement('textarea', {
              id: `${NS}-${key}`,
              className: 'gho-input gho-input-area',
              rows: 3,
              spellCheck: false,
              value: current[key] === undefined || current[key] === null ? '' : String(current[key]),
              disabled: !writable,
              onChange: (event) => change(key, event.target.value),
            })
            : React.createElement('input', {
              id: `${NS}-${key}`,
              className: 'gho-input',
              type: kind === 'number' ? 'number' : 'text',
              value: current[key] === undefined || current[key] === null ? '' : String(current[key]),
              disabled: !writable,
              onChange: (event) => change(key, event.target.value),
            })),
      )

      const body = React.createElement('div', { className: 'gho-body' },
        status === 'loading' ? React.createElement('div', { className: 'gho-hint' }, t('statusLoading')) : null,
        status === 'unavailable' ? React.createElement('div', { className: 'gho-hint' }, t('statusUnavailable')) : null,
        ready && snapshot.writable === false ? React.createElement('div', { className: 'gho-hint' }, t('statusReadOnly')) : null,
        field('tokenEnv', 'tokenEnv', 'tokenEnvHint'),
        field('tokenSource', 'tokenSource', 'tokenSourceHint'),
        field('defaultRepository', 'defaultRepository', 'defaultRepositoryHint'),
        field('baseUrl', 'baseUrl', 'baseUrlHint'),
        field('profilesJson', 'profilesJson', 'profilesJsonHint', 'json'),
        field('activeProfile', 'activeProfile', 'activeProfileHint'),
        field('timeoutMs', 'timeoutMs', 'timeoutMsHint', 'number'),
        field('maxRetries', 'maxRetries', 'maxRetriesHint', 'number'),
        field('reviewRulesJson', 'reviewRules', 'reviewRulesHint', 'json'),
        field('reviewPreset', 'reviewPreset', 'reviewPresetHint'),
        field('showPrBar', 'showPrBar', 'showPrBarHint', 'boolean'),
        field('showWorktreeButton', 'showWorktreeButton', 'showWorktreeButtonHint', 'boolean'),
        field('showProjectsTab', 'showProjectsTab', 'showProjectsTabHint', 'boolean'),
        field('showActionsHealth', 'showActionsHealth', 'showActionsHealthHint', 'boolean'),
        field('showSecurityFixButton', 'showSecurityFixButton', 'showSecurityFixButtonHint', 'boolean'),
        field('showHygieneMode', 'showHygieneMode', 'showHygieneModeHint', 'boolean'),
        field('showAutoMergeBadge', 'showAutoMergeBadge', 'showAutoMergeBadgeHint', 'boolean'),
        field('showReviewChecklist', 'showReviewChecklist', 'showReviewChecklistHint', 'boolean'),
        field('showShareGistButton', 'showShareGistButton', 'showShareGistButtonHint', 'boolean'),
        field('showRunArtifacts', 'showRunArtifacts', 'showRunArtifactsHint', 'boolean'),
        field('showPrStack', 'showPrStack', 'showPrStackHint', 'boolean'),
        field('showProfileSelector', 'showProfileSelector', 'showProfileSelectorHint', 'boolean'),
        field('showCodeowners', 'showCodeowners', 'showCodeownersHint', 'boolean'),
        field('showInboxActions', 'showInboxActions', 'showInboxActionsHint', 'boolean'),
        field('prePushGuardrails', 'prePushGuardrails', 'prePushGuardrailsHint', 'boolean'),
        field('interceptLinks', 'interceptLinks', 'interceptLinksHint', 'boolean'),
        React.createElement('div', { className: 'gho-status' },
          React.createElement('div', { className: 'gho-status-head' },
            t('statusTitle'),
            React.createElement('button', { type: 'button', className: 'gho-link', onClick: loadStatus }, t('statusRefresh')),
          ),
          accessStatus === 'loading' ? React.createElement('div', { className: 'gho-status-row' }, t('statusLoading')) : null,
          statusError ? React.createElement('div', { className: 'gho-status-row gho-status-bad' }, `${t('statusError')}: ${statusError}`) : null,
          accessStatus && accessStatus !== 'loading' && !accessStatus.configured
            ? React.createElement('div', { className: 'gho-status-row' }, t('statusNotConfigured'))
            : null,
          accessStatus && accessStatus !== 'loading' && accessStatus.guidance
            ? React.createElement('div', { className: 'gho-status-row' }, accessStatus.guidance)
            : null,
          accessStatus && accessStatus !== 'loading' && accessStatus.configured
            ? React.createElement('div', null,
              React.createElement('div', { className: 'gho-status-row' },
                React.createElement('span', { className: 'gho-status-key' }, t('statusSource')),
                React.createElement('span', { className: 'gho-status-value' }, accessStatus.source || '—'),
              ),
              React.createElement('div', { className: 'gho-status-row' },
                React.createElement('span', { className: 'gho-status-key' }, t('statusAccount')),
                React.createElement('span', { className: 'gho-status-value' }, accessStatus.login || '—'),
              ),
              accessStatus.scopes ? React.createElement('div', { className: 'gho-status-row' },
                React.createElement('span', { className: 'gho-status-key' }, t('statusScopes')),
                React.createElement('span', { className: 'gho-status-value' }, accessStatus.scopes),
              ) : null,
              accessStatus.rateLimit ? React.createElement('div', { className: 'gho-status-row' },
                React.createElement('span', { className: 'gho-status-key' }, t('statusRate')),
                React.createElement('span', { className: 'gho-status-value' }, `${accessStatus.rateLimit.remaining ?? '?'}/${accessStatus.rateLimit.limit ?? '?'}${accessStatus.rateLimit.resetAt ? ` · ${accessStatus.rateLimit.resetAt}` : ''}`),
              ) : null,
              accessStatus.cache ? React.createElement('div', { className: 'gho-status-row' },
                React.createElement('span', { className: 'gho-status-key' }, t('statusCache')),
                React.createElement('span', { className: 'gho-status-value' }, `${accessStatus.cache.size} · ${accessStatus.cache.ttlMs} ms`),
              ) : null,
            )
            : null,
        ),
        React.createElement('div', { className: 'gho-status' },
          React.createElement('div', { className: 'gho-status-head' },
            t('updateTitle'),
            React.createElement('button', { type: 'button', className: 'gho-link', onClick: loadUpdateStatus }, t('statusRefresh')),
          ),
          updateInfo && updateInfo.error ? React.createElement('div', { className: 'gho-status-row gho-status-bad' }, `${t('updateCheckFailed')}: ${updateInfo.error}`) : null,
          updateInfo && !updateInfo.error ? React.createElement('div', null,
            React.createElement('div', { className: 'gho-status-row' },
              React.createElement('span', { className: 'gho-status-key' }, t('updateCurrent')),
              React.createElement('span', { className: 'gho-status-value' }, updateInfo.currentVersion || '—')),
            updateInfo.latestVersion ? React.createElement('div', { className: 'gho-status-row' },
              React.createElement('span', { className: 'gho-status-key' }, t('updateLatest')),
              React.createElement('span', { className: 'gho-status-value' }, updateInfo.latestVersion)) : null,
            updateInfo.updateAvailable ? React.createElement('span', { className: 'gho-badge gho-badge-active' }, t('updateNew')) : React.createElement('span', { className: 'gho-badge' }, t('updateCurrentIsLatest')),
            !updateInfo.canAutoUpdate ? React.createElement('div', { className: 'gho-status-row' }, t('updateUnavailable')) : null,
            React.createElement('button', { type: 'button', className: 'gho-save',
              disabled: updating || !updateInfo.updateAvailable || !updateInfo.canAutoUpdate, onClick: runUpdate },
              updating ? t('updateRunning') : t('updateButton')),
          ) : null,
          updateMessage ? React.createElement('div', { className: 'gho-status-row' }, updateMessage) : null,
        ),
        React.createElement('div', { className: 'gho-foot' },
          React.createElement('span', { className: 'gho-note' }, message),
          React.createElement('button', {
            type: 'button',
            className: 'gho-save',
            disabled: !writable || saving,
            onClick: save,
          }, saving ? t('saving') : t('save')),
        ),
      )

      return React.createElement(page ? 'div' : 'li', { className: page ? 'gho-page' : 'gho-card' },
        React.createElement('button', {
          type: 'button',
          className: 'gho-head',
          style: page ? { display: 'none' } : undefined,
          'aria-expanded': page ? true : open,
          onClick: () => setOpen((v) => !v),
        },
          React.createElement('span', { className: 'gho-head-text' },
            React.createElement('span', { className: 'gho-title' }, t('title')),
            React.createElement('span', { className: 'gho-sub' }, t('cardHint')),
          ),
          React.createElement('span', { className: 'gho-chev' + (open ? ' gho-chev-open' : '') }, ChevronIcon ? React.createElement(ChevronIcon) : FALLBACK_CHEVRON),
        ),
        (page || open) ? body : null,
      )
    }

    function apply(ctx) {
      const registerLocale = () => (ctx.locale && typeof ctx.locale.register === 'function' ? ctx.locale.register(NS, { en, zh }) : undefined)
      try {
        if (typeof ctx.effect === 'function') ctx.effect(registerLocale, 'dsh-github-ops: locale')
        else registerLocale()
      } catch (err) { void err;
        /* dictionary already registered */
      }
      const seats = [
        { name: 'plugins.item', key: null, id: ROW_ID, order: 60, label: () => 'GitHub ops' },
        { name: 'plugins.row.config', key: ROW_CONFIG_KEY },
        { name: 'settings.plugin.item', key: NS },
      ]
      for (const seat of seats) {
        try {
          ctx.slots.inject(seat.name, () => {
            const entry = { name: seat.name, locale: NS, inject: () => ({ ctx }) }
            if (seat.key) entry.key = seat.key
            if (seat.id) entry.id = seat.id
            if (seat.order) entry.order = seat.order
            if (seat.label) entry.label = seat.label
            return ctx.slots.register(entry, GitHubOpsCard)
          })
        } catch (err) { void err;
          /* a core without this seat: the remaining seats still carry the card */
        }
      }

      // The panel goes into the sidebar: better-sidebar first (its contract is explicit), and
      // the built-in right sidebar through its tab registry. Both are feature-detected, so a
      // composition without either still loads the plugin.
      try {
        ctx.inject(['betterSidebar'], (sctx) => {
          try {
            sctx.effect(() => sctx.betterSidebar.registerTab({
              id: 'github-ops:panel',
              title: 'GitHub',
              component: (viewProps) => React.createElement(GitHubPanel, { t: ctx.locale.bind(NS), scope: viewProps && viewProps.scope }),
            }), 'dsh-github-ops: better-sidebar panel')
          } catch (err) { void err;
            /* an older better-sidebar without registerTab */
          }
        })
      } catch (err) { void err;
        /* no better-sidebar in this composition */
      }
      try {
        ctx.inject(['sidebarRightTabs'], (sctx) => {
          try {
            sctx.effect(() => sctx.sidebarRightTabs.register({
              id: 'github-ops:panel',
              kind: 'github',
              patterns: ['dsh-resource://github/**'],
              priority: 'builtin',
              canOpen: (address) => String(address || '').startsWith('dsh-resource://github/'),
              title: () => 'GitHub',
            }), 'dsh-github-ops: sidebar tab')
          } catch (err) { void err;
            /* a core without the right-sidebar tab registry */
          }
        })
      } catch (err) { void err;
        /* no built-in right sidebar in this composition */
      }
      try {
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: 'github-ops:panel',
          locale: NS,
          inject: () => ({ t: ctx.locale.bind(NS) }),
        }, GitHubPanel))
      } catch (err) { void err;
        /* a core without the sidebar-right pane slot: better-sidebar still renders the panel */
      }
      // The pull request bar above the composer: a suggestion, never a write.
      try {
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
          {
            name: 'conversation.input.dock',
            id: '@goodandready/dsh-github-ops#pr-bar',
            order: 100,
            locale: NS,
            inject: () => ({ t: ctx.locale.bind(NS), ctx }),
          },
          PullRequestBar,
        ))
      } catch (err) { void err;
        /* a core without the composer input dock: the rest of the plugin still works */
      }
      try {
        if (typeof ctx.effect === 'function') ctx.effect(() => installLinkWatcher(), 'dsh-github-ops: link watcher')
        else installLinkWatcher()
      } catch (err) { void err;
        /* a core without document events: link tracking stays off */
      }
      if (typeof fetch === 'function') {
        fetchWithTimeout(STATUS_PATH, { headers: { accept: 'application/json' } })
          .then((response) => (response.ok ? response.json() : null))
          .then((payload) => { if (payload) linkState.enabled = payload.interceptLinks === true })
          .catch((err) => { void err; /* status unavailable: link tracking stays off */ })
      }
      // The Source Control tab lives in the session view ring, the same seat the Memory tab
      // of dsh-memory-meter uses: a session-scoped view, not a navigation of our own.
      try {
        ctx.slots.inject('conversation.view', () => ctx.slots.register(
          {
            name: 'conversation.view',
            id: 'github-scm',
            order: 40,
            label: () => 'Source control',
            locale: NS,
            inject: () => ({ t: ctx.locale.bind(NS) }),
          },
          SourceControlView,
        ))
      } catch (err) { void err;
        /* a core without the session view ring: the rest of the plugin still works */
      }
    }

    exports.inject = ['slots', 'locale', 'configForms']
    exports.apply = apply
    exports.GitHubOpsCard = GitHubOpsCard
    exports.SourceControlView = SourceControlView
    exports.SCM_ACTIONS = [
      'stage', 'unstage', 'discard', 'commit', 'push', 'sync',
      'branchCreate', 'branchCheckout', 'branchDelete',
      'stashPush', 'stashApply', 'stashPop', 'stashDrop', 'stashShow', 'continue', 'abort',
    ]
    exports.PullRequestBar = PullRequestBar
    exports.GitHubPanel = GitHubPanel
    return module.exports
  },
})
