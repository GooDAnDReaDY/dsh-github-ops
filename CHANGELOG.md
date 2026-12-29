## 0.6.36 (2026-12-29)

### Added
- **Commit Signature Verification Audit (#188)**: `auditCommitSignatures` in `lib/tools/pulls.js` audits PR commits (`number`) or branch commits (`ref`, `limit`) using GitHub `commit.verification`: total/verified/unverified counts, `allVerified`, `byReason` grouping (`unsigned`, `expired_key`, `unknown_key`, `bad_email`, ...), unverified commit list with first message line; tool `gh_commit_signatures` with presentation hook; `Unsigned commits: N` warning badge in the `PRReviewWorkspace` header (data included by the PR review route).
- **GitHub Pages & Preview Deployments Inspector (#189)**: `getPagesStatus` (Pages settings + latest build, 404/403 degrade to `enabled: false`) and `getPrPreviewUrls` (deployments by `head.sha`, latest status per deployment, only safe `http:`/`https:` URLs, unsafe schemes dropped); tools `gh_pages_status` and `gh_pr_previews` with presentation hooks; clickable preview chips in the `PRReviewWorkspace` header with `rel="noopener noreferrer"` and URL protocol validation.
- **DSH 0.4 compatibility verification (#190)**: confirmed `engines.dsh` and all DSH peer ranges accept `0.4.0-rc.1` with existing regression tests (`test/dsh-040-compat.test.mjs`), verified install/load/routes/UI on production DSH `0.4.0-rc.1` and MiniPC test contour.

## 0.6.35 (2026-12-29)

### Added
- **Release Rollback & Hotfix Assistant (#185)**: `planOrExecuteRollback` in `lib/tools/releases.js` finds the bad release and explicit or nearest previous stable fallback, returns a detailed dry-run plan by default with no writes, and after `dryRun: false` + `confirm: true` prepends an idempotent `> [!WARNING] Rolled back…` block, optionally marks the bad release prerelease, marks the fallback as `make_latest: 'true'`, and optionally creates a `hotfix/<tag>` branch from the bad tag SHA; tags and releases are never deleted; tool `gh_release_rollback` with presentation hook.
- **Milestones & Release Progress Tracker (#186)**: `lib/tools/milestones.js` (`listMilestones`, `createMilestone`, `updateMilestone`, `milestoneReleaseNotes`) with progressPct (0/0 safe), overdue flag, ISO 8601 dueOn validation, confirm guards, label-grouped Markdown release notes; tools `gh_milestone_list`, `gh_milestone_create`, `gh_milestone_update`, `gh_milestone_notes` with presentation hooks; panel `what=milestones` and compact active milestone progress bars in the Issues tab.
- **PR Velocity & Code Hotspots Analytics (#187)**: `analyzePrVelocity` (cycle time median/p90/avg, time to first non-author review, size distribution and large PR percentage, top reviewers; hard cap 50 PRs / 20 review lookups) and `analyzeCodeHotspots` (file change frequency and churn over recent commits, capped detail lookups); lossless zero-safe metrics on empty repositories; tools `gh_pr_velocity` and `gh_code_hotspots` with presentation hooks.

## 0.6.34 (2026-12-29)

### Added
- **Workflow Secrets & Variables Drift Checker (#182)**: `lib/tools/workflow-audit.js` (`auditWorkflowSecretsDrift`) scans `.github/workflows/*.yml|*.yaml` for `secrets.*` and `vars.*` (including multiline expressions and `if:` conditions, ignoring `GITHUB_TOKEN`), detects job `environment:` names, compares against repository/organization/environment names only (never values), reports `missingSecrets`, `missingVariables`, `unusedSecrets`, `unusedVariables` and degrades gracefully with a warning on 403 for organization-level names; tool `gh_workflow_secrets_audit` with presentation hook.
- **GitHub Actions Supply-Chain & SHA Pinning Auditor (#183)**: `auditWorkflowSupplyChain` detects `unpinned_branch`, `unpinned_tag`, `broad_permissions` and `deprecated_runtime`, skips local and docker actions, resolves tag SHAs with per-action deduplication when `resolveShas: true` and returns `owner/action@<40-hex> # <tag>` replacements; tool `gh_workflow_supply_chain_audit` with presentation hook.
- **Interactive Git Reflog & Recovery Drawer (#184)**: `parseReflog` and `GET /dsh-github-ops/scm?what=reflog&limit=40`; safe non-destructive `recoverBranch` action (`git branch <name> <sha>`) with SHA/branch validation; collapsible **Reflog Recovery** drawer in `SourceControlView` with short SHA, selector, action, relative time, inline recovery branch field and create button.

## 0.6.33 (2026-12-29)

### Added
- **Interactive Git Bisect Helper (#179)**: `parseBisectLog` and `scmPayload.bisect` report an active session, current step and estimated remaining steps from `.git/BISECT_LOG`/`BISECT_START`; safe step-wise actions `bisectStart`, `bisectGood`, `bisectBad`, `bisectSkip`, `bisectReset` with strict SHA/branch validation and clean-working-tree guard before start; `findCommitPullRequests` and read-only tool `gh_commit_prs`; `gh_bisect` tool; compact bisect bar with Good / Bad / Skip / Reset in Source Control.
- **Pre-Push Local Guardrails (#180)**: `lib/scm-guardrails.js` (`auditOutgoingCommits`) audits outgoing commits offline for masked secret patterns, files over `maxFileBytes`, conflict markers and Conventional Commit warnings; `GET /dsh-github-ops/scm?preflight=push`; tool `gh_scm_push_check`; `prePushGuardrails` setting (volatile, default true); Source Control shows a blocking findings card before push and requires explicit “Push anyway” or cancel.
- **Repository Template & Bootstrap Wizard (#181)**: `createRepoFromTemplate` validates template and target, checks `is_template`, supports `dryRun`, requires `confirm: true`, generates from template, retries default branch readiness, applies topics, non-secret Actions variables and branch protection with per-step partial-failure reporting; tool `gh_repo_bootstrap` and presentation hook; secret-like variable names and secret values are rejected.

## 0.6.32 (2026-12-29)

### Added
- **Multi-Account / GHE Profiles (#176)**: `profilesJson` and `activeProfile` settings; `parseProfilesJson` validates names, hosts, HTTP(S) base URLs, token sources and default repositories, rejects secret fields and never stores tokens; `resolveProfile` selects explicit profile → remote host match (SSH/HTTPS) → base settings; client pool keyed by profile + token fingerprint with isolated caches; per-call `profile` parameter; status payload exposes configured profiles and active profile without secrets; profile selector in settings and sidebar panel header, gated by `showProfileSelector`.
- **CODEOWNERS Inspector and Reviewer Suggester (#177)**: `lib/tools/codeowners.js` (`parseCodeowners`, `matchCodeowners` with last-match-wins and ReDoS-safe globs, `suggestReviewers` with max 10 history lookups, PR author/bot exclusion and graceful missing-file fallback); tool `gh_codeowners_check`; required owners strip in `PRReviewWorkspace`, gated by `showCodeowners`.
- **Smart GitHub Notifications Inbox (#178)**: `lib/tools/notifications.js` (`listNotifications` with high/normal/low priority, repo/type/number extraction and reason filters; `markNotificationRead` and `muteNotificationThread` with strict confirm guards); tools `gh_notifications_list`, `gh_notification_read`, `gh_notification_mute`; panel `what=notifications`; trusted write route `POST /dsh-github-ops/notifications`; Inbox tab with Actionable only filter, Mark read button and PR notification click opening `PRReviewWorkspace`, gated by `showInboxActions`; `notifications` token-audit scope.

### Fixed (audit release 6)
- Inbox Mark read includes the selected profile query so it acts with the profile the panel is showing (#247).
- Profile status resolves the active profile against the origin remote host when `activeProfile` is empty (#248).

## 0.6.31 (2026-12-28)

### Added
- **GitHub Actions Artifacts Explorer (#173)**: `lib/tools/artifacts.js` (`listRunArtifacts`, `downloadArtifact`, `deleteArtifact`) with validated absolute `destDir`, pre-download `maxBytes` guard, expired-artifact refusal, streaming-free safe download to disk and a redirect target fetch that never receives the GitHub `Authorization` header; tools `gh_artifact_list`, `gh_artifact_download`, `gh_artifact_delete`; panel `what=run_artifacts`; artifact list with size, expiry and expired badge inside CI run cards in the Actions tab, gated by `showRunArtifacts`.
- **Release checksums, SBOM and attestations (#174)**: streaming `computeAssetChecksums` and canonical `SHA256SUMS.txt`; `uploadReleaseChecksums` (confirm guard) and tool `gh_release_checksums`; `getRepoSbom` with SPDX package/license/ecosystem summary, optional absolute JSON save and graceful 404 degradation (`gh_repo_sbom`); `listArtifactAttestations` with strict `sha256:<64 hex>` digest validation, DSSE predicate parsing, bundle metadata/verification status and 404 empty fallback (`gh_attestations_list`); presentation hooks.
- **Stacked PRs Manager (#175)**: `lib/tools/stacks.js` (`detectPrStacks` with linear/branching stacks, cycles and orphans; `syncStackDescriptions` with idempotent `<!-- dsh-stack:start/end -->` blocks, dryRun default, diff preview and confirm guard; `retargetStackChild` with confirm guard); tools `gh_pr_stacks`, `gh_pr_stack_sync`, `gh_pr_retarget`; compact stack navigation strip with parent/child switching in `PRReviewWorkspace`, gated by `showPrStack`.

### Fixed (audit release 5)
- `computeAssetChecksums` resolves real paths and enforces workspace containment after symlinks; `getRepoSbom` rejects symlink `saveTo` targets (#242).
- Run artifact loading guards stale responses by `runId` so switching runs cannot overwrite the active card (#243).

## 0.6.30 (2026-12-28)

### Added
- **Auto-Merge and Merge Queue (#170)**: `enablePrAutoMerge`, `disablePrAutoMerge`, `enqueuePr` through GitHub GraphQL with `confirm: true` guards, merge-method validation and structured errors when Auto-Merge or Merge Queue is disabled in the repository; `getPull`/`listPulls` and PR details expose `autoMergeRequest` and `mergeQueueEntry`; tool `gh_pr_auto_merge` (`enable | disable | enqueue`); Auto-merge / In Queue badges in the PR review workspace, gated by `showAutoMergeBadge`.
- **Repository review profiles and checklist (#171)**: built-in presets `default`, `dsh-plugin`, `security-strict`, `frontend-ui`; `loadRepoReviewRules` layers preset, global `reviewRulesJson` and `.github/dsh-review.json` with caching, safe validation (pattern length/count limits, ReDoS-safe globs), silent 404 fallback and warnings for broken or unsafe config; `reviewPreset` setting; `reviewPull` / `ci_run` return structured `checklist`; collapsible Review Checklist with active profile in the PR review workspace, gated by `showReviewChecklist`.
- **GitHub Gists and Share as Gist (#172)**: `lib/tools/gists.js` (`listGists`, `getGist`, `createGist`, `updateGist`) with secret-by-default creation, strict `confirm: true`, 100 KB output cap with `truncated`, and secret/token/private-key redaction before upload; tools `gh_gist_list`, `gh_gist_get`, `gh_gist_create`, `gh_gist_update` with presentation hooks; write route `POST /dsh-github-ops/gist` behind `getWriteRejectionStatus`, secret-only; **Share as Gist** buttons with clipboard copy and toast in CI diagnostics and Changelog preview, gated by `showShareGistButton`; `gist` scope diagnostics in token audit.

### Fixed (audit release 4)
- Auto-merge and merge queue state fetch errors now return structured `ok: false` responses; queue-disabled detection no longer depends on `mergeQueueEnabled`, closed PRs are refused and mutation errors map to `merge-queue-disabled` / `merge-queue-failed` (#236).
- `.github/dsh-review.json` cache is bounded (200 entries) and expires after 5 minutes (#237).
- Share as Gist toast auto-dismisses after 5 seconds with timer cleanup, and success is shown only after the clipboard write resolves; added "created" toast fallback when clipboard is unavailable (#238).

## 0.6.29 (2026-12-28)

### Added
- **Security Remediation (#167)**: `buildRemediationPlan` for Dependabot, Code scanning and Secret scanning alerts with existing Dependabot PR discovery, structured steps, agent prompt and strict secret/header redaction; tool `gh_security_remediation_plan`; panel `security_remediate`; **Fix with Agent** button and inline summary in the Security tab, with clipboard error handling and `showSecurityFixButton` setting.
- **Repo Hygiene & Drift Audit in Matrix (#168)**: `auditOrgHygiene` checks branch protection/rulesets, community files, stale branches, old draft releases and security features with concurrency 4, rate-limit precheck, TTL cache and unknown degradation; tool `gh_hygiene_audit`; panel `hygiene`; Status / Hygiene switch, 0–100% score, issue badges and Only with issues filter in Matrix, gated by `showHygieneMode`.
- **GitHub Packages & GHCR management (#169)**: `listPackages`, `listPackageVersions`, `deletePackageVersion`, `pruneUntaggedVersions` (dry-run default, strict confirm for deletion, never deletes tagged versions); tools `gh_package_list`, `gh_package_versions`, `gh_package_version_delete`, `gh_package_prune_untagged`; `read:packages` / `delete:packages` token-audit diagnostics and scope error hints.

### Fixed (audit release 3)
- Package tools resolve owner from `repository` / default repository and expose optional `repository` param (#229).
- Hygiene branch protection uses default-branch rules endpoint, accurate unknown details, and skips rate-limit check for zero repos (#230).
- Security/Matrix UI state resets on repository change; alert keys include kind to avoid collisions (#231).
- Added package/hygiene tool registration tests (#232).

## 0.6.28 (2026-12-28)

### Added
- **PR worktree checkout (#164)**: `prWorktreeCheckout` SCM action fetches `pull/<n>/head` (fork PRs supported) and creates an isolated git worktree; tool `gh_pr_worktree_checkout`; Open in Worktree inline form and toast in PR Review Workspace can switch Source Control cwd.
- **GitHub Projects v2 (#165)**: `lib/tools/projects.js` (list projects, paginated items with parsed field values, field schema, add item, update field); GraphQL tools `gh_project_list`, `gh_project_items`, `gh_project_item_add`, `gh_project_item_update`; Projects tab in the sidebar; `project`/`read:project` scope diagnostics.
- **Actions health & caches (#166)**: `analyzeWorkflowHealth` metrics (success rate, flaky commits/branches, P50/P95 duration trend, top failing workflows/jobs), cache listing with usage summary and guarded cache deletion; tools `gh_actions_health`, `gh_actions_caches`, `gh_actions_cache_delete`; health & caches block in the Actions tab.

### Fixed
- **deploy.sh (#212)**: replaced `head -1` with `awk` in the bundle URL pipeline to avoid SIGPIPE exit 141 under pipefail; install prints a restart hint for host-side changes.

### Fixed (audit)
- Projects v2 field schema query selects `dataType` on concrete field types (#214).
- Project items status filter applies while paginating, not after the limit (#215).
- New UI elements (Open in Worktree, Projects tab, Health & Caches toggle) can be disabled with `showWorktreeButton`, `showProjectsTab`, `showActionsHealth` (#216).
- Projects scope hint triggers only for permission/scope errors; Projects tab shows item error hints and resets selection on repository change (#217).
- PR worktree checkout uses platform path helpers for absolute path detection (#218).
- README EN/RU/ZH and DESIGN updated with release-2 UI and settings (#219); added panel route, status flag and project tool tests (#220); cleaned `gh_project_list` presentation (#221).

- Built-in right sidebar GitHub panel registers its body in `sidebar.right.pane.tab` (`github-ops:panel`), fixing the empty "Nothing here can view this kind of content yet" tab (#223).

- Added missing EN/ZH translations for Matrix panel, Projects project selector and SCM conflict actions; added a dictionary completeness test (#225).

## 0.6.27 (2026-12-28)

### Fixed
- **Updater CLI symlink resolution (#210, hotfix)**: `findDshCliEntry` resolves the real path of a global `dsh` binary (npm/nvm symlink) before looking for the `@deepseek-ai/dsh` manifest, so `canAutoUpdate` is true when the CLI is installed via symlink.

## 0.6.26 (2026-12-28)

### Fixed
- **Private host credentials removed from triage (#150)**: `lib/tools/triage.js` no longer reads a host credential file or another account's token; Gitea token resolution goes through `resolveAccess` (DSH credential, then `GITEA_TOKEN`/pinned source) and a guard test rejects absolute host paths or agent-token lookups in `lib/`.
- **Collaboration tool registration (#192)**: `lib/tools/register-collab.js` defines its own `withRepo` helper; eight tools (`pr_apply_suggestion`, `gh_pull_commit_signatures`, `gh_triage_external_issues`, `gh_discussion_*`, `gh_issue_mirror_sync`) no longer throw `ReferenceError` on invocation.
- **Updater DSH home and profile resolution (#160)**: `lib/updater.js` uses the shared `lib/kit/dsh-home.js` resolver, honors `DSH_HOME`, trims empty values and blocks automatic updates when the `--profile` name conflicts with `DSH_PROFILE_DIR`.

### Verified
- **Dead exports (#151)**: `listDeploymentStatuses`, `clearMatrixCache` and `getTag` have production consumers since 0.6.21 (#153); preflight no longer reports them.

### Changed (audit follow-up)
- **Audit fixes (#194-#208)**: GitHubPanel matrix state and render crash fixed; `gh_community_scaffold` import restored; `gh_explore` report path restricted to the temporary directory; webhook fixtures anonymised and `targetUrl` delivery requires `confirm: true` with URL validation; Gitea triage/mirror tools require explicit owner/base URL; `interceptLinks` wired through status payload, card and panel; one-click updater UI added with canonical `/api/dsh-github-ops/update` endpoint and `DSH_PROFILE` handling; client lifecycle cleanup via `ctx.effect`; cache invalidation and `gh_help` groups extended; docs refreshed.

## 0.6.25 (2026-12-27)

### Compatibility
- DSH `0.4.0-rc.1`: `engines.dsh` and DSH `@deepseek-ai/dsh-*` peer ranges extended with `>=0.4.0-rc.1 <0.5.0-0` while preserving 0.2/0.3 support (#190).
- Verified DSH 0.4 runtime/UI contracts and added semver regression coverage.

## 0.6.24 (2026-12-24)

### Added
- Vendored internal dsh-plugin-kit 0.2.1 into lib/kit/ (no runtime package dependency).
- Standard files and scripts/dsh-plugin-check.mjs; npm run check:self.

## 0.6.22 (2026-12-14)

- Fix: peer-????????? dsh-tools, dsh-settings, dsh-credentials ???????? ????? 0.3-arm; ?? DSH 0.3.0-rc.2 ????? ?????? ?? ????????????.

# Changelog
## 0.6.23 (2026-12-19)

- DSH 0.3 Desktop (#158): one-click updater honors the admitted owner Peer passed by the DSH 0.3 WebServer, accepting shell-forwarded requests without Origin/Referer/Sec-Fetch-Site; legacy origin/Host checks remain for DSH 0.2.
- Tests: added Desktop peer cases.

## 0.6.22 (2026-12-14)

- Fix: peer-????????? dsh-tools, dsh-settings, dsh-credentials ???????? ????? 0.3-arm; ?? DSH 0.3.0-rc.2 ????? ?????? ?? ????????????.

# Changelog
## 0.6.21 (2026-12-14)

- Fix: три реализованные функции стали инструментами: `gh_tag_get`, `gh_deployment_status_list`, а `gh_matrix_status` получил `refresh: true` (сбрасывает кэш через `clearMatrixCache`) (#153).
- Docs: README (en/ru/zh) перечисляет новые инструменты и добавляет раздел окружений/деплойментов/матрицы.
- Docs: DESIGN фиксирует host-имя без scope и его связку с scoped-пакетом и NS клиента; добавлен `test/identity.test.mjs` (#154).

## 0.6.20 (2026-12-12)

- Fix:  теперь покрывает предрелизы 0.3 явно (`>=0.2.1-rc.2 <0.4.0-0 || >=0.3.0-alpha.1 <0.4.0-0`). Прежний диапазон не включал `0.3.0-rc.1` по правилам semver для prerelease, из-за чего загрузчик dsh 0.3.0-rc.1 отсекал бандл.

## 0.6.19

### Bug Fixes
- **Pure CSS Theme Variables in Web UI (#146)**: Eliminated all 42 hardcoded color literals (`#hex` and `rgba()`) in `lib/client.js`, transitioning entirely to native `--dsw-alias-*` tokens and `color-mix(in srgb, ...)`. Ensured full theme compatibility in both dark and light modes, verified by automated regex assertion and preflight scan (0 color literals).
- **Runtime Integration of Exported Constants & Helpers (#147)**: Connected 6 previously test-only exports (`isLossless`, `ACTIONS`, `PRESENTED_TOOLS`, `describeRecord`, `OPERATION_VERBS`, `TEMPLATE_KEYS`) into production runtime logic across `buildAction`, `sendJson`, `presentationFor`, `createRecords().list()`, and `scaffoldCommunityFiles`. Added runtime input validation and JSON lossless serialization verification; documented locked architectural decisions in `docs/design/DESIGN.md`.
- **Deployment Script & Explicit Error Handling (#148)**: Added canonical `deploy.sh` script providing standardized `check`, `install`, and `verify` modes with file size gate (<= 256 KiB) and post-deployment validation. Replaced silent `.catch(() => {})` blocks in `lib/auth-device.js`, `lib/tools/mirror.js`, `lib/jobs.js`, and `lib/client.js` with documented best-effort error handlers and logging. Added automated test verifying zero empty catch blocks across `lib/`.

## 0.6.18

### Features
- **Multilingual PR Summaries & Triage Drafts (#141)**: Added multilingual support (`en` default, `zh`, `ru`) to `gh_generate_pr_summary` (`generatePrSummary`) and `gh_triage_external_issues` (`formatGiteaDraft`), with configurable `prSummaryLocale` in plugin settings and `locale` parameter in tool invocations.

### Bug Fixes
- **Package Lockfile Synchronization (#142)**: Updated `package-lock.json` to satisfy current `devDependencies` ranges; verified clean reproducible `npm ci` installs.
- **Release Asset Test Path Isolation (#143)**: Replaced static `/tmp/dsh-test-asset.txt` in `test/releases.test.mjs` with per-test isolated temporary directories via `mkdtemp`, preventing file access race conditions during parallel test runs.
- **Semantic Theme Variables for UI Colors (#144)**: Wrapped all 37 hardcoded hex and rgba color literals in `lib/client.js` with semantic DSH theme variables (`--dsw-alias-state-*`, `--dsw-alias-brand-primary`, `--dsw-alias-color-*`) as fallbacks, ensuring proper contrast and responsiveness in light theme.

## 0.6.17

### Features
- **Pull Request Bar Visibility Setting & SCM Panel Actions (#139)**: Added `showPrBar` configuration setting (volatile boolean, default `true`) allowing users to show or hide the pull request suggestion bar above the composer dock without restarting. Added alternative canonical PR actions (`Create PR`, `Review PR`, `Merge PR`) directly within the Source Control view (`SourceControlView`) with one-click clipboard copying, ensuring full feature parity and zero workflow disruption when the dock bar is disabled.

## 0.6.16

### Features
- **Multi-Axis Topic Exploration (`gh_explore`) (#137)**: Added `gh_explore` tool to investigate domains across 2 to 5 semantic axes with parallel search, logarithmic star/fork relevance scoring, cross-axis boost multipliers, automatic awesome-list penalties, full JSON report disk persistence, and context-saving summary (<= 3 KB).
- **Smart Repository Search (`gh_find_repos`) (#137)**: Added `gh_find_repos` tool with default exclusions of forks and archived repositories, minimum star thresholds, optional readme scope, language/topic filters, and deduplication.
- **Advanced Global Issue & PR Search (`gh_issue_search`) (#137)**: Added `gh_issue_search` tool enabling rich search across GitHub or targeted repos/orgs with state (`open`/`closed`), type (`issue`/`pr`), label, author, and assignee filters.
- **Enhanced Trending Repositories (`gh_trending`) (#137)**: Added `window` (`daily`, `weekly`, `monthly`), `topic` filters, and configurable `minStars` threshold.

## 0.6.15

### Features
- **Inline PR Review Workspace in Web UI (#116)**: Added interactive side-by-side / hunk diff viewer in the Web UI repository panel (`tab === 'pulls'`) with line number tracking (`oldLine` / `newLine`), click-to-comment inline review form, one-click ```suggestion``` snippet generator, live review thread discussion viewer with reply inputs, conversation resolution toggling (`resolve_thread`), and full pull request review submissions (Approve, Comment, Request Changes) backed by dedicated `/dsh-github-ops/pr-review` endpoint.

## 0.6.13

### Features
- **GitHub Discussions GraphQL Tools (#118)**: Added `gh_discussion_list`, `gh_discussion_view`, `gh_discussion_create`, and `gh_discussion_comment` tools using GitHub GraphQL API with `confirm: true` protection for creating discussions and posting threaded replies.
- **Bi-directional Issue Mirroring & Sync GitHub ↔ Gitea (#120)**: Added `gh_issue_mirror_sync` tool with anti-loop synchronization markers (`<!-- synced-from: ... -->`), propagation of comments across GitHub and Gitea in both directions, and automatic synchronized closure of linked issues upon release.

## 0.6.11

### Features
- **GitHub Environments & Deployments Management (#122)**: Added `gh_environment_list` tool to inspect deployment environments, wait timers, and protection rules. Added `gh_deployment_list`, `gh_deployment_create`, and `gh_deployment_status_create` tools for full deployment lifecycle auditing and status updates.
- **Webhook Simulator & Event Emitter (#125)**: Added `gh_webhook_simulate` tool supporting canonical mock payloads for `issues`, `pull_request`, `workflow_run`, `release`, `deployment`, `deployment_status`, and `push` events, with live broadcast into local `SseEventManager` and optional HTTP delivery to webhook receivers.

## 0.6.9

### Features
- **Conventional Changelog Generator (#123)**: Added `gh_changelog_generate` tool parsing commit and PR history according to Conventional Commits standard (`feat:`, `fix:`, `perf:`, `refactor:`, `chore:`, etc.), detecting Breaking Changes (`!` and `BREAKING CHANGE:`), recommending SemVer bump (`major`, `minor`, `patch`), and outputting structured JSON and GitHub/CHANGELOG markdown. Added Changelog tab in repository panel UI.
- **GoodAndReady Community Scaffold (#126)**: Added `gh_community_scaffold` tool generating standardized community health files (`.github/ISSUE_TEMPLATE` bug report, feature request, security advisory; 5-section `.github/PULL_REQUEST_TEMPLATE.md`; `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`). Integrated `includeCommunityFiles` option into `gh_upload_project` and `uploadProject`.

## 0.5.0

### Features
- **Organization Repositories Status Matrix** (#48): Added `gh_matrix_status` tool and dedicated `/dsh-github-ops/matrix` route (plus `what=matrix` in sidebar panel) collecting releases/tags, npm published versions, CI workflow run status, and open issue counts with in-memory TTL caching and graceful degradation. Added interactive Organization Matrix mode and table with status badges in the sidebar panel.
- **External GitHub Issues Triage to Gitea Registry** (#66): Added `gh_triage_external_issues` tool scanning public GitHub repositories for open issues, cross-referencing against Gitea issue tracker via issue URLs and markers, generating canonical 5-section draft issues with priority and type labels, and providing optional automated creation via `sync: true` and `confirm: true`.
- **Visual Merge Conflict Resolution in Source Control** (#49): Added merge conflict hunk parsing (`parseConflictBlocks`, `hasConflicts`, `resolveConflictContent`) supporting both 2-way and diff3 markers. Added `resolveConflict` action with auto-staging (`git add`), conflict detection in SCM route, and interactive diff banner in the Web UI with one-click actions: "Accept Current (Ours)", "Accept Incoming (Theirs)", and "Accept Both".

## 0.4.1

### Fixed
- **Mirror Route Registration Lifecycle** (#64): Fixed `MIRROR_PATH` webServer registration by wrapping it in an independent `wctx.effect(registerMirror, ...)` lifecycle hook, ensuring the mirror inspection route is properly registered in Cordis runtime.

## 0.4.0

### Features
- **Integrated GitHub Mirror Status Inspector & Sync** (#64): Added `gh_mirror_status` and `gh_mirror_sync` tools, dedicated HTTP route `GET|POST /dsh-github-ops/mirror`, and an interactive Mirror inspection block in the Source Control Web UI for real-time tracking of ahead/behind commits, unpushed release tags, and automated sanitization leak checks.
- **Canonical AGENTS.md PR Summary Generator** (#68): Added `gh_generate_pr_summary` tool analyzing commits and git diffs against base branch to generate complete 5-section PR descriptions (Context & Problem, Root Cause, What Was Done, Impact & Limitations, Verification, Refs) strictly conforming to repository standards.
- **Automated Pull Request Code Suggestions Application** (#46): Added `pr_apply_suggestion` tool for parsing ````suggestion```` markdown blocks from review comments, validating against outdated context, applying hunk line replacements, and committing directly to the PR branch citing the reviewer with `confirm: true` safety.
- **Cryptographic Commit Signature Verification** (#73): Added `gh_pull_commit_signatures` tool auditing GPG/SSH commit signatures across PR commits. Integrated signature verification into `reviewPull` (attention finding) and added `requireSigned: true` enforcement in `gh_pull_merge`.

## 0.3.1

### Fixed
- **Cordis Context CWD Guard & SCM Route Exception Shield** (#70, #76): Added `safeCwd(ctx)` helper across routes and tools to prevent `Error: cannot get property "cwd" without inject` when accessing undeclared context properties in Cordis 8+ / DSH 0.2 runtimes. Wrapped SCM HTTP route handler in top-level error handling.

## 0.3.0

### Features
- **Token Capability Diagnostics & Scopes Audit** (#72): Introduced `gh_token_audit` tool (`auditTokenScopes`) providing automated token permission checks (classic vs fine-grained) and early capability warnings for missing repository, workflow, packages, or org administration scopes. Added `scopeWarnings` in `/status` payload.
- **Selective CI Failure Log Inspector** (#67): Added `gh_run_failure_inspector` tool with regex-based failure step isolation, automatic ANSI sequence stripping, secret token masking, and highlighted failure summaries without needing to download full workflow artifact archives.
- **Interactive Stash Management & Diff Preview** (#70): Added stash diff preview endpoint (`GET /scm?stash=stash@{N}`) and full lifecycle actions (`stashShow`, `stashApply`, `stashPop`, `stashDrop` with confirmation safety). Updated Source Control UI with quick diff viewer and stash operation buttons.

## 0.2.12

### Security
- **Release Preflight Test Confirmation & CWD Containment** (#80): Required `confirm: true` to execute `npm test` during `gh_release_preflight` audit, and routed audit directory through `validateCwd` to prevent arbitrary directory test execution.
- **SCM Symlink Traversal Protection** (#96): Enhanced `validateCwd` with `realpathSync` resolution to prevent directory traversal and symlink escape into protected system directories (`/etc`, `/proc`, `/sys`, etc.).
- **Socket Remote Address Verification & IPv6 Support** (#97): Enforced socket `remoteAddress` validation in `isTrustedRequest` and `isTrustedWriteRequest` to block untrusted external clients from spoofing matching `Host` and `Origin` headers. Fixed unbracketed IPv6 address parsing in `isTrustedHost`.

### Refactored
- **Mirror Git Index Directory Isolation** (#91): Created mirror temporary git-index inside an isolated `fs.mkdtemp` (0700) directory with guaranteed cleanup in `finally`.
- **Dead Parameter Aliases Removed** (#92): Removed undeclared schema fallback aliases (`tagName`, `targetCommitish`, `previousTagName`, `configurationFilePath`, `pullNumber`) from tool registrations.
- **Unused Parameters & Re-exports Cleanup** (#95): Removed unused `repoHint` in slash commands, dead `liveConfig()` call in `gh_auth_status`, and unused re-export of `runReleasePreflight`.

## 0.2.11

### Security
- **Strict CSRF & Origin Verification on SCM Writes** (#98, #81, #99): Added `isTrustedWriteRequest` guarding `POST /scm`. Discarded client-supplied `X-Forwarded-Host` in favor of validated `Host` header. Enforced strict fail-closed policy on cross-site requests (`Sec-Fetch-Site: cross-site`) across loopback and local networks.
- **Path Segment Encoding & Traversal Defense** (#87): Added `encodeRepoPath` to prevent directory traversal (`..`) and URI-encode path segments in GitHub Contents API endpoints (`getFile`, `deleteFile`, and blob viewer route).
- **Mirror Publication Isolation & Option Injection Defense** (#83, #91): Added strict validation on mirror destination URLs and branch names (`validateRemote`, `validateBranchName`) to reject leading hyphen flags and CLI option injection into git arguments. Replaced predictable temp index paths with `crypto.randomUUID()`-backed paths in `tmpdir()`.
- **Release Asset Upload Workspace Containment** (#82): Restricted release asset file uploads to files within the workspace root or allowlisted local files, rejecting system directories (`/etc`, `/proc`, `/sys`, etc.), traversal paths, and control characters.

## 0.2.10

### Fixed
- **Settings Surface & Volatile Fields on DSH 0.2** (#76, #85): Config fields declare `.volatile()` wrappers and live settings reads are unwrapped via `plainConfig()` to comply with the DSH 0.2 live-value contract and prevent settings from being marked unavailable.
- **Dead settingsScope.replace Removed** (#100, #86): Removed unused dead `settingsScope.replace` method that swallowed errors.
- **Client Fetch AbortSignal Timeout** (#101): Attached 15s/120s `AbortSignal` timeouts to all `fetch` calls in `lib/client.js` to prevent the UI from hanging indefinitely on stalled requests.
- **Git Runner Timeout** (#90): SCM route passes `timeoutMs` (120000ms) to `execFileAsync` git runner options, properly enforcing timeouts on write operations.
- **Presenter Interpolation Format** (#94): Fixed entity number interpolation in `issue_comment` (`#${number}`) and `pr_merge` (`Merged pull request #${number}`) cards.
- **GraphQL Thread Mutation Validation** (#88): `resolveReviewThread` validates return thread existence and throws on empty/null responses instead of reporting false success.
- **Merged PRs Filter** (#89): `mergedPulls` in insights now verifies `mergedAt` presence instead of counting closed-unmerged pull requests.
- **Auth Device Secret Await** (#84): Fixed missing `await auth.secret()` in `register-write.js` that was passing a Promise instance as OAuth `client_secret`.

## 0.2.9

### Fixed
- **Audit Findings & Stability**: Pre-release audit bundle addressing review thread mutations, auth credentials and input validation.


## 0.2.8

### Fixed
- **Peer gate on DSH 0.2.0-rc.1** (#58): DSH skips a profile bundle whose `peerDependencies` exclude the running version, so this plugin was absent from the profile with no error in the UI. Every `@deepseek-ai/dsh-*` peer now names both the 0.1.7-rc.2 and 0.2.0-rc.1 lines, because semver does not admit a prerelease of the next minor into a range that does not name it.

Notable changes to `@goodandready/dsh-github-ops`.

## 0.2.7

### Added
- **Git Worktrees Support** (#47): porcelain worktrees inventory parsing (`parseWorktrees`), `worktreeAdd` and `worktreeRemove` actions with confirm protection, and UI worktree switching bar in Source Control tab.
- **Automated Release Preflight** (#65): `gh_release_preflight` tool validating package version, cordis.patch.yml alignment, changelog release sections, 3-language READMEs (EN, RU, ZH), package bundle size limits (<=256 KiB), and git index hygiene.

## 0.2.6

### Fixed
- Fixed fatal slot collision in `conversation.composer.bar`: re-targeted `PullRequestBar` to the canonical list slot `conversation.input.dock` with id `@goodandready/dsh-github-ops#pr-bar`, preventing priority 0 registration collision with DSH core's resident composer body (#63).

## 0.2.5

### Fixed
- Fixed injected dependencies in `registerRoutes` throwing errors when accessing status and SCM endpoints (#53).
- Fixed `url` ReferenceError before initialization in SCM route query parameter parsing (#54).
- Hardened SCM route with fail-closed origin check and restricted allowed repository paths (#55).
- Fixed UI surface registrations (sidebar, PR bar, Source Control tab) getting cut off by misplaced apply closing bracket in client loader (#56).
- Fixed cache invalidation on mutating write tools and restored `cacheStats` via `clientHolder` (#57).
- Removed unused dead export `identityMeta` from `lib/present.js` (#58).
- Eliminated hardcoded color fallbacks in client styling (#61).
- Ignored internal planning and agent artifacts in git index (#60).

### Added
- One-click plugin updater in settings via standard `registerPluginUpdater` endpoint (#59).

## 0.2.4

### Fixed
- Fixed GitHub client cache holding onto stale credentials when rotated with a token of the exact same length: cache key now incorporates a non-reversible sha256 token fingerprint (#38).

## 0.2.3

### Added
- Release assets management: `gh_release_asset_list`, `gh_release_asset_upload`, `gh_release_asset_delete` (#41).
- Workflow dispatch: `gh_run_dispatch` triggering Actions workflow_dispatch events with inputs and confirm gate (#42).
- CI log summary: `gh_run_log_summary` extracting compact failure context, stripping ANSI and redacting secrets (#43).
- Release notes generation: `gh_release_notes_generate` generating changelogs from PRs and commits (#44).
- PR review discussion threads: `pr_review_threads`, `pr_thread_reply`, `pr_thread_resolve` (#45).

## 0.2.2

### Fixed
- Settings no longer wait on the removed settingsScope service. The client uses configForms (#39).

## 0.2.1

Two things: the Source Control tab learned to write, and a class of defect that silently killed
tool results is closed for good.

### The tab can write now

- a commit bar: message, `amend`, Commit, Commit & push, and a button that pushes when the branch
  is ahead and syncs (rebase pull with autostash, then push) when it is behind;
- per-file stage and unstage, and discard behind a two-second-click confirmation;
- branches: create from the current one, switch, delete and push; stashes: save with a message,
  apply, pop and drop — the destructive ones behind the same confirmation;
- an unfinished merge, rebase, cherry-pick or revert shows its own bar with continue and abort;
- every write is a named action: the host builds validated argv (`lib/scm-write.js`) and never a
  shell string, refuses the destructive ones without an explicit confirmation, and reports which
  step failed and what git said.

### Every tool result survives JSON without loss

- a live call to `gh_repo_tree` failed with "value is not lossless JSON" because a directory entry
  in a git tree has no `size`, and the result carried `size: undefined`; the harness refuses the
  whole call for one value it cannot serialise;
- `lib/lossless.js` now decides what a result may contain (dropping `undefined`, replacing `NaN`
  and the infinities with `null`, converting `Date`, `Map`, `Set`, typed arrays, `Buffer` and
  `BigInt`, naming a cycle instead of following it, dropping functions and symbols), and the tool
  wrapper applies it to every result, success and failure alike, so no single tool has to remember
  the rule;
- `gh_repo_tree` no longer invents the field at all: a directory carries no `size` key;
- the contract is written into `docs/design/DESIGN.md`, section 5.


## 0.2.0

The development wave: reliability, reports, writing without a checkout, and the user surfaces.

### Reliability and reach
- a short TTL read cache (`cacheTtlMs`) so a composed report does not spend the rate limit
  twice; writes always go to the network and clear the cache;
- the turn's cancellation reaches the request in flight, and a cancelled call says so instead
  of pretending to be a timeout; reads retry on a network failure, a timeout or a 5xx, and a
  429 is honoured through `Retry-After` or the rate-limit reset;
- every list is cut locally as well, because GitHub sometimes ignores the page size;
- failures say what to do next (401, 403, 404, 409, 422, timeouts, a broken `/etc/hosts`);
- `gh_help` lists every tool, grouped by area, built from the registrations;
- a short paragraph in the system prompt explains how to use them (`guidance`, `guidanceText`).

### Reports
- `gh_repo_report`, `gh_weekly_digest`, `gh_notifications`, `gh_repo_health`, `gh_compare`,
  `gh_trending`, `gh_contributors`, `gh_user_repos`, `gh_commits`.

### Writing without a checkout, and signing in
- `gh_repo_tree`, `gh_push_files` (blobs, tree, commit, ref — `force` never implied),
  `gh_upload_project`, `gh_delete_file`, `gh_delete_branch`;
- `gh_auth_login` / `gh_auth_finish` / `gh_auth_status` / `gh_auth_logout`: GitHub device flow,
  stored in the plugin's own file with mode 0600 and never returned in a result. The access
  chain is now credentials → environment → this plugin's sign-in → `gh` CLI.

### User surfaces
- the access status in the plugin card (source, account, scopes, rate limit, cache) from a
  local-only host route;
- a **Source Control** tab in the session view ring: repository header, change groups, diff
  viewer, merge/rebase state, branches, tags and stashes — read-only for now;
- a **GitHub panel** in the sidebar (better-sidebar and the built-in right sidebar): repository
  switcher, Code tree with file preview, Issues, Pull requests, Actions and an inbox;
- a pull request bar above the composer that hands an instruction to the composer instead of
  writing by itself, and opt-in remembering of the repository behind a github.com link;
- `docs/design/DESIGN.md` describes all of it, with the states and the locked decisions.

## 0.1.2

- Removed the write-approval contour the plugin never should have had: no `tools/pre-execute`
  listener, no `allowedActions`, `autoApprove` or `approvalMode`, no action map. Approvals are
  the host's business (the permission policy and dsh-approval-gate); a GitHub tool plugin that
  registers its own gate duplicates the contour and, in a session where prompts are disabled,
  turns every agreed write into a rejection — which is exactly what happened on 20.09.2026.
  The `confirm` flags and the outright refusals (deleting or transferring a repository,
  deleting an organization) stay: those are this plugin's own contract.

## 0.1.1 — released

- `approvalMode` with "auto" as the default: an agreed, non-destructive write goes through
  without a prompt, so a session whose host has approval prompts disabled is not blocked by a
  question it cannot answer. Deleting a release, a tag, a secret, a variable, a ruleset,
  cancelling a run or removing branch protection still asks, and where prompts are
  unavailable that means it is refused — never automatic. "ask" prompts on every write;
  "off" leaves the decision entirely to the host approval contour.
- `allowedActions` is the fence in every mode: an action outside it is denied outright.
- The setting is editable in the card (a three-option select) and documented in all three
  READMEs.

## 0.1.0 — first release

The plugin is **not released yet**: it must first carry the full tool set — parity with
the reference GitHub plugin plus the operations our release pipeline needs.

### Added
- GitHub API client (`lib/github.js`): REST v3 and GraphQL v4 behind one transport that
  is injected (`fetchImpl`), so every caller and every test runs without a network.
  Failures are normalized into one shape — `status`, `code` (`http_error`,
  `rate_limited`, `timeout`, `network`, `graphql_error`), `rateLimit` with the reset
  time — so a tool never throws a turn away because GitHub answered 404 or 403.
- Release tools: `gh_release_list`, `gh_release_view`, `gh_release_create`,
  `gh_release_edit` (including `makeLatest`), `gh_release_delete`.
- Tag tools: `gh_tag_list`, `gh_tag_create` (lightweight or annotated), `gh_tag_delete`.
- `gh_api`: guarded generic pass-through — reads are free, `POST`/`PATCH`/`PUT`/`DELETE`
  require `confirm: true`, and deleting a repository, transferring one or deleting an
  organization is refused outright.
- Tests without a harness and without a network: 51 cases covering URL building, error
  mapping, rate limits, timeouts, pagination, GraphQL, tag object ordering, base64 file
  decoding, issue normalization, diff truncation, the CI rollup and the `gh_api` safety
  boundary.
- Repository tools: `gh_repo`, `gh_file` (file content at a ref, or a directory
  listing), `gh_repo_search`, `gh_repo_create`, `gh_repo_edit`.
- Issue tools: `gh_issue`, `issue_open`, `issue_comment`, `issue_close`, `gh_search`.
- Pull request tools: `pr_create`, `pr_update`, `pr_merge` (merge/squash/rebase,
  optional head-branch delete), `gh_review` (metadata, areas, capped diff, comments,
  CI rollup and deterministic findings), `review_post` (summary or inline),
  `gh_checks`, `ci_run` (one-shot review with a rule-based verdict).

- Mirror tools: `gh_mirror_check` (read-only plan: what would be published, what stays
  behind, and why a publication must be refused) and `gh_mirror_publish` (one commit on
  top of the mirror branch, fast-forward, never a force; `dryRun`, `confirm: true`).
  The allowlist is the package manifest's own `files` plus README/LICENSE/CHANGELOG/
  `cordis.patch.yml`; `docs/**` and agent instructions are forbidden even when a manifest
  lists them, while shipped tooling such as `scripts/**` is published because it is part
  of the package.
- Workflow-run tools: `gh_run_list`, `gh_run_view`, `gh_run_jobs` (failed steps named),
  `gh_run_rerun` (all or failed-only), `gh_run_cancel`, `gh_run_logs` (returns the zip
  URL instead of pulling a binary into the conversation).
- Repository settings tools: `gh_variable_list/set/delete`, `gh_secret_list/set/delete`,
  `gh_ruleset_list/view/apply/delete`, `gh_branch_protection_get/set/delete`.
  Setting a secret uses GitHub sealed-box encryption through the optional `tweetnacl`
  package; without it the tool explains what to install rather than writing a broken
  value.
- Browser half: a settings card on the plugin's own page (the plugin-list seat
  `plugins.item`, plus the row seat and the legacy `settings.plugin.item` card) with
  locales `en`/`zh`, a snapshot-status check so an unavailable settings service is stated
  instead of hidden, all-changed-fields saving with per-field failure reporting, and a
  style element tagged `data-dsh-plugin="dsh-github-ops"`.

### Planned (release blockers)
- Release notes for `dsh-russian-lang` (the card adds no new user-facing strings beyond
  the four settings, but the translation issue must be filed before publishing).
- Verification on the isolated DSH test server, then acceptance on production, then the
  public release (npm + GitHub) after an explicit go-ahead.
## 0.6.21 (2026-12-14)

- Fix: три реализованные функции стали инструментами: `gh_tag_get`, `gh_deployment_status_list`, а `gh_matrix_status` получил `refresh: true` (сбрасывает кэш через `clearMatrixCache`) (#153).
- Docs: README (en/ru/zh) перечисляет новые инструменты и добавляет раздел окружений/деплойментов/матрицы.
- Docs: DESIGN фиксирует host-имя без scope и его связку с scoped-пакетом и NS клиента; добавлен `test/identity.test.mjs` (#154).

## 0.6.20 (2026-12-12)

- Fix:  теперь покрывает предрелизы 0.3 явно (`>=0.2.1-rc.2 <0.4.0-0 || >=0.3.0-alpha.1 <0.4.0-0`). Прежний диапазон не включал `0.3.0-rc.1` по правилам semver для prerelease, из-за чего загрузчик dsh 0.3.0-rc.1 отсекал бандл.

## 0.6.19

### Bug Fixes
- **Pure CSS Theme Variables in Web UI (#146)**: Eliminated all 42 hardcoded color literals (`#hex` and `rgba()`) in `lib/client.js`, transitioning entirely to native `--dsw-alias-*` tokens and `color-mix(in srgb, ...)`. Ensured full theme compatibility in both dark and light modes, verified by automated regex assertion and preflight scan (0 color literals).
- **Runtime Integration of Exported Constants & Helpers (#147)**: Connected 6 previously test-only exports (`isLossless`, `ACTIONS`, `PRESENTED_TOOLS`, `describeRecord`, `OPERATION_VERBS`, `TEMPLATE_KEYS`) into production runtime logic across `buildAction`, `sendJson`, `presentationFor`, `createRecords().list()`, and `scaffoldCommunityFiles`. Added runtime input validation and JSON lossless serialization verification; documented locked architectural decisions in `docs/design/DESIGN.md`.
- **Deployment Script & Explicit Error Handling (#148)**: Added canonical `deploy.sh` script providing standardized `check`, `install`, and `verify` modes with file size gate (<= 256 KiB) and post-deployment validation. Replaced silent `.catch(() => {})` blocks in `lib/auth-device.js`, `lib/tools/mirror.js`, `lib/jobs.js`, and `lib/client.js` with documented best-effort error handlers and logging. Added automated test verifying zero empty catch blocks across `lib/`.

## 0.6.18

### Features
- **Multilingual PR Summaries & Triage Drafts (#141)**: Added multilingual support (`en` default, `zh`, `ru`) to `gh_generate_pr_summary` (`generatePrSummary`) and `gh_triage_external_issues` (`formatGiteaDraft`), with configurable `prSummaryLocale` in plugin settings and `locale` parameter in tool invocations.

### Bug Fixes
- **Package Lockfile Synchronization (#142)**: Updated `package-lock.json` to satisfy current `devDependencies` ranges; verified clean reproducible `npm ci` installs.
- **Release Asset Test Path Isolation (#143)**: Replaced static `/tmp/dsh-test-asset.txt` in `test/releases.test.mjs` with per-test isolated temporary directories via `mkdtemp`, preventing file access race conditions during parallel test runs.
- **Semantic Theme Variables for UI Colors (#144)**: Wrapped all 37 hardcoded hex and rgba color literals in `lib/client.js` with semantic DSH theme variables (`--dsw-alias-state-*`, `--dsw-alias-brand-primary`, `--dsw-alias-color-*`) as fallbacks, ensuring proper contrast and responsiveness in light theme.

## 0.6.17

### Features
- **Pull Request Bar Visibility Setting & SCM Panel Actions (#139)**: Added `showPrBar` configuration setting (volatile boolean, default `true`) allowing users to show or hide the pull request suggestion bar above the composer dock without restarting. Added alternative canonical PR actions (`Create PR`, `Review PR`, `Merge PR`) directly within the Source Control view (`SourceControlView`) with one-click clipboard copying, ensuring full feature parity and zero workflow disruption when the dock bar is disabled.

## 0.6.16

### Features
- **Multi-Axis Topic Exploration (`gh_explore`) (#137)**: Added `gh_explore` tool to investigate domains across 2 to 5 semantic axes with parallel search, logarithmic star/fork relevance scoring, cross-axis boost multipliers, automatic awesome-list penalties, full JSON report disk persistence, and context-saving summary (<= 3 KB).
- **Smart Repository Search (`gh_find_repos`) (#137)**: Added `gh_find_repos` tool with default exclusions of forks and archived repositories, minimum star thresholds, optional readme scope, language/topic filters, and deduplication.
- **Advanced Global Issue & PR Search (`gh_issue_search`) (#137)**: Added `gh_issue_search` tool enabling rich search across GitHub or targeted repos/orgs with state (`open`/`closed`), type (`issue`/`pr`), label, author, and assignee filters.
- **Enhanced Trending Repositories (`gh_trending`) (#137)**: Added `window` (`daily`, `weekly`, `monthly`), `topic` filters, and configurable `minStars` threshold.

## 0.6.15

### Features
- **Inline PR Review Workspace in Web UI (#116)**: Added interactive side-by-side / hunk diff viewer in the Web UI repository panel (`tab === 'pulls'`) with line number tracking (`oldLine` / `newLine`), click-to-comment inline review form, one-click ```suggestion``` snippet generator, live review thread discussion viewer with reply inputs, conversation resolution toggling (`resolve_thread`), and full pull request review submissions (Approve, Comment, Request Changes) backed by dedicated `/dsh-github-ops/pr-review` endpoint.

## 0.6.13

### Features
- **GitHub Discussions GraphQL Tools (#118)**: Added `gh_discussion_list`, `gh_discussion_view`, `gh_discussion_create`, and `gh_discussion_comment` tools using GitHub GraphQL API with `confirm: true` protection for creating discussions and posting threaded replies.
- **Bi-directional Issue Mirroring & Sync GitHub ↔ Gitea (#120)**: Added `gh_issue_mirror_sync` tool with anti-loop synchronization markers (`<!-- synced-from: ... -->`), propagation of comments across GitHub and Gitea in both directions, and automatic synchronized closure of linked issues upon release.

## 0.6.11

### Features
- **GitHub Environments & Deployments Management (#122)**: Added `gh_environment_list` tool to inspect deployment environments, wait timers, and protection rules. Added `gh_deployment_list`, `gh_deployment_create`, and `gh_deployment_status_create` tools for full deployment lifecycle auditing and status updates.
- **Webhook Simulator & Event Emitter (#125)**: Added `gh_webhook_simulate` tool supporting canonical mock payloads for `issues`, `pull_request`, `workflow_run`, `release`, `deployment`, `deployment_status`, and `push` events, with live broadcast into local `SseEventManager` and optional HTTP delivery to webhook receivers.

## 0.6.9

### Features
- **Conventional Changelog Generator (#123)**: Added `gh_changelog_generate` tool parsing commit and PR history according to Conventional Commits standard (`feat:`, `fix:`, `perf:`, `refactor:`, `chore:`, etc.), detecting Breaking Changes (`!` and `BREAKING CHANGE:`), recommending SemVer bump (`major`, `minor`, `patch`), and outputting structured JSON and GitHub/CHANGELOG markdown. Added Changelog tab in repository panel UI.
- **GoodAndReady Community Scaffold (#126)**: Added `gh_community_scaffold` tool generating standardized community health files (`.github/ISSUE_TEMPLATE` bug report, feature request, security advisory; 5-section `.github/PULL_REQUEST_TEMPLATE.md`; `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`). Integrated `includeCommunityFiles` option into `gh_upload_project` and `uploadProject`.

## 0.5.0

### Features
- **Organization Repositories Status Matrix** (#48): Added `gh_matrix_status` tool and dedicated `/dsh-github-ops/matrix` route (plus `what=matrix` in sidebar panel) collecting releases/tags, npm published versions, CI workflow run status, and open issue counts with in-memory TTL caching and graceful degradation. Added interactive Organization Matrix mode and table with status badges in the sidebar panel.
- **External GitHub Issues Triage to Gitea Registry** (#66): Added `gh_triage_external_issues` tool scanning public GitHub repositories for open issues, cross-referencing against Gitea issue tracker via issue URLs and markers, generating canonical 5-section draft issues with priority and type labels, and providing optional automated creation via `sync: true` and `confirm: true`.
- **Visual Merge Conflict Resolution in Source Control** (#49): Added merge conflict hunk parsing (`parseConflictBlocks`, `hasConflicts`, `resolveConflictContent`) supporting both 2-way and diff3 markers. Added `resolveConflict` action with auto-staging (`git add`), conflict detection in SCM route, and interactive diff banner in the Web UI with one-click actions: "Accept Current (Ours)", "Accept Incoming (Theirs)", and "Accept Both".

## 0.4.1

### Fixed
- **Mirror Route Registration Lifecycle** (#64): Fixed `MIRROR_PATH` webServer registration by wrapping it in an independent `wctx.effect(registerMirror, ...)` lifecycle hook, ensuring the mirror inspection route is properly registered in Cordis runtime.

## 0.4.0

### Features
- **Integrated GitHub Mirror Status Inspector & Sync** (#64): Added `gh_mirror_status` and `gh_mirror_sync` tools, dedicated HTTP route `GET|POST /dsh-github-ops/mirror`, and an interactive Mirror inspection block in the Source Control Web UI for real-time tracking of ahead/behind commits, unpushed release tags, and automated sanitization leak checks.
- **Canonical AGENTS.md PR Summary Generator** (#68): Added `gh_generate_pr_summary` tool analyzing commits and git diffs against base branch to generate complete 5-section PR descriptions (Context & Problem, Root Cause, What Was Done, Impact & Limitations, Verification, Refs) strictly conforming to repository standards.
- **Automated Pull Request Code Suggestions Application** (#46): Added `pr_apply_suggestion` tool for parsing ````suggestion```` markdown blocks from review comments, validating against outdated context, applying hunk line replacements, and committing directly to the PR branch citing the reviewer with `confirm: true` safety.
- **Cryptographic Commit Signature Verification** (#73): Added `gh_pull_commit_signatures` tool auditing GPG/SSH commit signatures across PR commits. Integrated signature verification into `reviewPull` (attention finding) and added `requireSigned: true` enforcement in `gh_pull_merge`.

## 0.3.1

### Fixed
- **Cordis Context CWD Guard & SCM Route Exception Shield** (#70, #76): Added `safeCwd(ctx)` helper across routes and tools to prevent `Error: cannot get property "cwd" without inject` when accessing undeclared context properties in Cordis 8+ / DSH 0.2 runtimes. Wrapped SCM HTTP route handler in top-level error handling.

## 0.3.0

### Features
- **Token Capability Diagnostics & Scopes Audit** (#72): Introduced `gh_token_audit` tool (`auditTokenScopes`) providing automated token permission checks (classic vs fine-grained) and early capability warnings for missing repository, workflow, packages, or org administration scopes. Added `scopeWarnings` in `/status` payload.
- **Selective CI Failure Log Inspector** (#67): Added `gh_run_failure_inspector` tool with regex-based failure step isolation, automatic ANSI sequence stripping, secret token masking, and highlighted failure summaries without needing to download full workflow artifact archives.
- **Interactive Stash Management & Diff Preview** (#70): Added stash diff preview endpoint (`GET /scm?stash=stash@{N}`) and full lifecycle actions (`stashShow`, `stashApply`, `stashPop`, `stashDrop` with confirmation safety). Updated Source Control UI with quick diff viewer and stash operation buttons.

## 0.2.12

### Security
- **Release Preflight Test Confirmation & CWD Containment** (#80): Required `confirm: true` to execute `npm test` during `gh_release_preflight` audit, and routed audit directory through `validateCwd` to prevent arbitrary directory test execution.
- **SCM Symlink Traversal Protection** (#96): Enhanced `validateCwd` with `realpathSync` resolution to prevent directory traversal and symlink escape into protected system directories (`/etc`, `/proc`, `/sys`, etc.).
- **Socket Remote Address Verification & IPv6 Support** (#97): Enforced socket `remoteAddress` validation in `isTrustedRequest` and `isTrustedWriteRequest` to block untrusted external clients from spoofing matching `Host` and `Origin` headers. Fixed unbracketed IPv6 address parsing in `isTrustedHost`.

### Refactored
- **Mirror Git Index Directory Isolation** (#91): Created mirror temporary git-index inside an isolated `fs.mkdtemp` (0700) directory with guaranteed cleanup in `finally`.
- **Dead Parameter Aliases Removed** (#92): Removed undeclared schema fallback aliases (`tagName`, `targetCommitish`, `previousTagName`, `configurationFilePath`, `pullNumber`) from tool registrations.
- **Unused Parameters & Re-exports Cleanup** (#95): Removed unused `repoHint` in slash commands, dead `liveConfig()` call in `gh_auth_status`, and unused re-export of `runReleasePreflight`.

## 0.2.11

### Security
- **Strict CSRF & Origin Verification on SCM Writes** (#98, #81, #99): Added `isTrustedWriteRequest` guarding `POST /scm`. Discarded client-supplied `X-Forwarded-Host` in favor of validated `Host` header. Enforced strict fail-closed policy on cross-site requests (`Sec-Fetch-Site: cross-site`) across loopback and local networks.
- **Path Segment Encoding & Traversal Defense** (#87): Added `encodeRepoPath` to prevent directory traversal (`..`) and URI-encode path segments in GitHub Contents API endpoints (`getFile`, `deleteFile`, and blob viewer route).
- **Mirror Publication Isolation & Option Injection Defense** (#83, #91): Added strict validation on mirror destination URLs and branch names (`validateRemote`, `validateBranchName`) to reject leading hyphen flags and CLI option injection into git arguments. Replaced predictable temp index paths with `crypto.randomUUID()`-backed paths in `tmpdir()`.
- **Release Asset Upload Workspace Containment** (#82): Restricted release asset file uploads to files within the workspace root or allowlisted local files, rejecting system directories (`/etc`, `/proc`, `/sys`, etc.), traversal paths, and control characters.

## 0.2.10

### Fixed
- **Settings Surface & Volatile Fields on DSH 0.2** (#76, #85): Config fields declare `.volatile()` wrappers and live settings reads are unwrapped via `plainConfig()` to comply with the DSH 0.2 live-value contract and prevent settings from being marked unavailable.
- **Dead settingsScope.replace Removed** (#100, #86): Removed unused dead `settingsScope.replace` method that swallowed errors.
- **Client Fetch AbortSignal Timeout** (#101): Attached 15s/120s `AbortSignal` timeouts to all `fetch` calls in `lib/client.js` to prevent the UI from hanging indefinitely on stalled requests.
- **Git Runner Timeout** (#90): SCM route passes `timeoutMs` (120000ms) to `execFileAsync` git runner options, properly enforcing timeouts on write operations.
- **Presenter Interpolation Format** (#94): Fixed entity number interpolation in `issue_comment` (`#${number}`) and `pr_merge` (`Merged pull request #${number}`) cards.
- **GraphQL Thread Mutation Validation** (#88): `resolveReviewThread` validates return thread existence and throws on empty/null responses instead of reporting false success.
- **Merged PRs Filter** (#89): `mergedPulls` in insights now verifies `mergedAt` presence instead of counting closed-unmerged pull requests.
- **Auth Device Secret Await** (#84): Fixed missing `await auth.secret()` in `register-write.js` that was passing a Promise instance as OAuth `client_secret`.

## 0.2.9

### Fixed
- **Audit Findings & Stability**: Pre-release audit bundle addressing review thread mutations, auth credentials and input validation.


## 0.2.8

### Fixed
- **Peer gate on DSH 0.2.0-rc.1** (#58): DSH skips a profile bundle whose `peerDependencies` exclude the running version, so this plugin was absent from the profile with no error in the UI. Every `@deepseek-ai/dsh-*` peer now names both the 0.1.7-rc.2 and 0.2.0-rc.1 lines, because semver does not admit a prerelease of the next minor into a range that does not name it.

Notable changes to `@goodandready/dsh-github-ops`.

## 0.2.7

### Added
- **Git Worktrees Support** (#47): porcelain worktrees inventory parsing (`parseWorktrees`), `worktreeAdd` and `worktreeRemove` actions with confirm protection, and UI worktree switching bar in Source Control tab.
- **Automated Release Preflight** (#65): `gh_release_preflight` tool validating package version, cordis.patch.yml alignment, changelog release sections, 3-language READMEs (EN, RU, ZH), package bundle size limits (<=256 KiB), and git index hygiene.

## 0.2.6

### Fixed
- Fixed fatal slot collision in `conversation.composer.bar`: re-targeted `PullRequestBar` to the canonical list slot `conversation.input.dock` with id `@goodandready/dsh-github-ops#pr-bar`, preventing priority 0 registration collision with DSH core's resident composer body (#63).

## 0.2.5

### Fixed
- Fixed injected dependencies in `registerRoutes` throwing errors when accessing status and SCM endpoints (#53).
- Fixed `url` ReferenceError before initialization in SCM route query parameter parsing (#54).
- Hardened SCM route with fail-closed origin check and restricted allowed repository paths (#55).
- Fixed UI surface registrations (sidebar, PR bar, Source Control tab) getting cut off by misplaced apply closing bracket in client loader (#56).
- Fixed cache invalidation on mutating write tools and restored `cacheStats` via `clientHolder` (#57).
- Removed unused dead export `identityMeta` from `lib/present.js` (#58).
- Eliminated hardcoded color fallbacks in client styling (#61).
- Ignored internal planning and agent artifacts in git index (#60).

### Added
- One-click plugin updater in settings via standard `registerPluginUpdater` endpoint (#59).

## 0.2.4

### Fixed
- Fixed GitHub client cache holding onto stale credentials when rotated with a token of the exact same length: cache key now incorporates a non-reversible sha256 token fingerprint (#38).

## 0.2.3

### Added
- Release assets management: `gh_release_asset_list`, `gh_release_asset_upload`, `gh_release_asset_delete` (#41).
- Workflow dispatch: `gh_run_dispatch` triggering Actions workflow_dispatch events with inputs and confirm gate (#42).
- CI log summary: `gh_run_log_summary` extracting compact failure context, stripping ANSI and redacting secrets (#43).
- Release notes generation: `gh_release_notes_generate` generating changelogs from PRs and commits (#44).
- PR review discussion threads: `pr_review_threads`, `pr_thread_reply`, `pr_thread_resolve` (#45).

## 0.2.2

### Fixed
- Settings no longer wait on the removed settingsScope service. The client uses configForms (#39).

## 0.2.1

Two things: the Source Control tab learned to write, and a class of defect that silently killed
tool results is closed for good.

### The tab can write now

- a commit bar: message, `amend`, Commit, Commit & push, and a button that pushes when the branch
  is ahead and syncs (rebase pull with autostash, then push) when it is behind;
- per-file stage and unstage, and discard behind a two-second-click confirmation;
- branches: create from the current one, switch, delete and push; stashes: save with a message,
  apply, pop and drop — the destructive ones behind the same confirmation;
- an unfinished merge, rebase, cherry-pick or revert shows its own bar with continue and abort;
- every write is a named action: the host builds validated argv (`lib/scm-write.js`) and never a
  shell string, refuses the destructive ones without an explicit confirmation, and reports which
  step failed and what git said.

### Every tool result survives JSON without loss

- a live call to `gh_repo_tree` failed with "value is not lossless JSON" because a directory entry
  in a git tree has no `size`, and the result carried `size: undefined`; the harness refuses the
  whole call for one value it cannot serialise;
- `lib/lossless.js` now decides what a result may contain (dropping `undefined`, replacing `NaN`
  and the infinities with `null`, converting `Date`, `Map`, `Set`, typed arrays, `Buffer` and
  `BigInt`, naming a cycle instead of following it, dropping functions and symbols), and the tool
  wrapper applies it to every result, success and failure alike, so no single tool has to remember
  the rule;
- `gh_repo_tree` no longer invents the field at all: a directory carries no `size` key;
- the contract is written into `docs/design/DESIGN.md`, section 5.


## 0.2.0

The development wave: reliability, reports, writing without a checkout, and the user surfaces.

### Reliability and reach
- a short TTL read cache (`cacheTtlMs`) so a composed report does not spend the rate limit
  twice; writes always go to the network and clear the cache;
- the turn's cancellation reaches the request in flight, and a cancelled call says so instead
  of pretending to be a timeout; reads retry on a network failure, a timeout or a 5xx, and a
  429 is honoured through `Retry-After` or the rate-limit reset;
- every list is cut locally as well, because GitHub sometimes ignores the page size;
- failures say what to do next (401, 403, 404, 409, 422, timeouts, a broken `/etc/hosts`);
- `gh_help` lists every tool, grouped by area, built from the registrations;
- a short paragraph in the system prompt explains how to use them (`guidance`, `guidanceText`).

### Reports
- `gh_repo_report`, `gh_weekly_digest`, `gh_notifications`, `gh_repo_health`, `gh_compare`,
  `gh_trending`, `gh_contributors`, `gh_user_repos`, `gh_commits`.

### Writing without a checkout, and signing in
- `gh_repo_tree`, `gh_push_files` (blobs, tree, commit, ref — `force` never implied),
  `gh_upload_project`, `gh_delete_file`, `gh_delete_branch`;
- `gh_auth_login` / `gh_auth_finish` / `gh_auth_status` / `gh_auth_logout`: GitHub device flow,
  stored in the plugin's own file with mode 0600 and never returned in a result. The access
  chain is now credentials → environment → this plugin's sign-in → `gh` CLI.

### User surfaces
- the access status in the plugin card (source, account, scopes, rate limit, cache) from a
  local-only host route;
- a **Source Control** tab in the session view ring: repository header, change groups, diff
  viewer, merge/rebase state, branches, tags and stashes — read-only for now;
- a **GitHub panel** in the sidebar (better-sidebar and the built-in right sidebar): repository
  switcher, Code tree with file preview, Issues, Pull requests, Actions and an inbox;
- a pull request bar above the composer that hands an instruction to the composer instead of
  writing by itself, and opt-in remembering of the repository behind a github.com link;
- `docs/design/DESIGN.md` describes all of it, with the states and the locked decisions.

## 0.1.2

- Removed the write-approval contour the plugin never should have had: no `tools/pre-execute`
  listener, no `allowedActions`, `autoApprove` or `approvalMode`, no action map. Approvals are
  the host's business (the permission policy and dsh-approval-gate); a GitHub tool plugin that
  registers its own gate duplicates the contour and, in a session where prompts are disabled,
  turns every agreed write into a rejection — which is exactly what happened on 20.09.2026.
  The `confirm` flags and the outright refusals (deleting or transferring a repository,
  deleting an organization) stay: those are this plugin's own contract.

## 0.1.1 — released

- `approvalMode` with "auto" as the default: an agreed, non-destructive write goes through
  without a prompt, so a session whose host has approval prompts disabled is not blocked by a
  question it cannot answer. Deleting a release, a tag, a secret, a variable, a ruleset,
  cancelling a run or removing branch protection still asks, and where prompts are
  unavailable that means it is refused — never automatic. "ask" prompts on every write;
  "off" leaves the decision entirely to the host approval contour.
- `allowedActions` is the fence in every mode: an action outside it is denied outright.
- The setting is editable in the card (a three-option select) and documented in all three
  READMEs.

## 0.1.0 — first release

The plugin is **not released yet**: it must first carry the full tool set — parity with
the reference GitHub plugin plus the operations our release pipeline needs.

### Added
- GitHub API client (`lib/github.js`): REST v3 and GraphQL v4 behind one transport that
  is injected (`fetchImpl`), so every caller and every test runs without a network.
  Failures are normalized into one shape — `status`, `code` (`http_error`,
  `rate_limited`, `timeout`, `network`, `graphql_error`), `rateLimit` with the reset
  time — so a tool never throws a turn away because GitHub answered 404 or 403.
- Release tools: `gh_release_list`, `gh_release_view`, `gh_release_create`,
  `gh_release_edit` (including `makeLatest`), `gh_release_delete`.
- Tag tools: `gh_tag_list`, `gh_tag_create` (lightweight or annotated), `gh_tag_delete`.
- `gh_api`: guarded generic pass-through — reads are free, `POST`/`PATCH`/`PUT`/`DELETE`
  require `confirm: true`, and deleting a repository, transferring one or deleting an
  organization is refused outright.
- Tests without a harness and without a network: 51 cases covering URL building, error
  mapping, rate limits, timeouts, pagination, GraphQL, tag object ordering, base64 file
  decoding, issue normalization, diff truncation, the CI rollup and the `gh_api` safety
  boundary.
- Repository tools: `gh_repo`, `gh_file` (file content at a ref, or a directory
  listing), `gh_repo_search`, `gh_repo_create`, `gh_repo_edit`.
- Issue tools: `gh_issue`, `issue_open`, `issue_comment`, `issue_close`, `gh_search`.
- Pull request tools: `pr_create`, `pr_update`, `pr_merge` (merge/squash/rebase,
  optional head-branch delete), `gh_review` (metadata, areas, capped diff, comments,
  CI rollup and deterministic findings), `review_post` (summary or inline),
  `gh_checks`, `ci_run` (one-shot review with a rule-based verdict).

- Mirror tools: `gh_mirror_check` (read-only plan: what would be published, what stays
  behind, and why a publication must be refused) and `gh_mirror_publish` (one commit on
  top of the mirror branch, fast-forward, never a force; `dryRun`, `confirm: true`).
  The allowlist is the package manifest's own `files` plus README/LICENSE/CHANGELOG/
  `cordis.patch.yml`; `docs/**` and agent instructions are forbidden even when a manifest
  lists them, while shipped tooling such as `scripts/**` is published because it is part
  of the package.
- Workflow-run tools: `gh_run_list`, `gh_run_view`, `gh_run_jobs` (failed steps named),
  `gh_run_rerun` (all or failed-only), `gh_run_cancel`, `gh_run_logs` (returns the zip
  URL instead of pulling a binary into the conversation).
- Repository settings tools: `gh_variable_list/set/delete`, `gh_secret_list/set/delete`,
  `gh_ruleset_list/view/apply/delete`, `gh_branch_protection_get/set/delete`.
  Setting a secret uses GitHub sealed-box encryption through the optional `tweetnacl`
  package; without it the tool explains what to install rather than writing a broken
  value.
- Browser half: a settings card on the plugin's own page (the plugin-list seat
  `plugins.item`, plus the row seat and the legacy `settings.plugin.item` card) with
  locales `en`/`zh`, a snapshot-status check so an unavailable settings service is stated
  instead of hidden, all-changed-fields saving with per-field failure reporting, and a
  style element tagged `data-dsh-plugin="dsh-github-ops"`.

### Planned (release blockers)
- Release notes for `dsh-russian-lang` (the card adds no new user-facing strings beyond
  the four settings, but the translation issue must be filed before publishing).
- Verification on the isolated DSH test server, then acceptance on production, then the
  public release (npm + GitHub) after an explicit go-ahead.