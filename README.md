# 📦 @goodandready/dsh-github-ops

<div align="center">

<h3>Advanced GitHub Operations, Releases, CI Runs, Secrets & Sanitized Mirrors for DeepSeek Harness</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/@goodandready/dsh-github-ops"><img src="https://img.shields.io/npm/v/@goodandready/dsh-github-ops.svg?style=for-the-badge&color=6366f1&labelColor=1e1b4b" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/GooDAnDReaDY/dsh-github-ops.svg?style=for-the-badge&color=10b981&labelColor=064e3b" alt="license"></a>
  <a href="https://github.com/topics/dsh-plugin"><img src="https://img.shields.io/badge/DSH-Plugin-8b5cf6.svg?style=for-the-badge&labelColor=2e1065" alt="DSH Plugin"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node-20%2B-f59e0b.svg?style=for-the-badge&labelColor=451a03" alt="Node version"></a>
</p>

<p align="center">
  <a href="https://goodandready.app/"><img src="https://img.shields.io/badge/All_Author_Projects-goodandready.app-ff4500.svg?style=for-the-badge&logo=rocket&logoColor=white&labelColor=1a1a2e" alt="All Author Projects"></a>
</p>

<p align="center">
  <a href="README.md"><b>🇬🇧 English</b></a> •
  <a href="README.zh.md"><b>🇨🇳 中文说明</b></a> •
  <a href="README.ru.md"><b>🇷🇺 Русский</b></a>
</p>

<table align="center">
  <tr>
    <td align="center">
      ⭐ <strong>If you like this plugin, please star it on GitHub</strong> — it shows me that the plugin is useful to you and motivates me to keep developing it.
      <br><br>
      🐛 <strong>If you find a bug or would like to request a feature</strong>, open a GitHub issue in any language — I will review your proposal and implement useful suggestions in a future plugin version.
    </td>
  </tr>
</table>

</div>

---

GitHub operations for [DeepSeek Harness](https://github.com/topics/dsh-plugin): releases,
tags, a guarded generic API pass-through, workflow runs, secrets and sanitized mirror
publication.

The plugin exists because the release pipeline needs operations the existing GitHub
plugin does not provide — releases and tags first, then a way to publish a GitHub mirror
that carries the **product** and not the whole development tree.

> **Published.** Releases are published to npm and the GitHub mirror; see `CHANGELOG.md`
> for the version history.

## Install

```bash
dsh plugin --profile web add @goodandready/dsh-github-ops
```

Requires a GitHub token in the DSH credential service. Store the token under a name
(default `GITHUB_TOKEN`) and put only that **name** in the plugin settings.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `tokenEnv` | `GITHUB_TOKEN` | Name looked up in the DSH credentials, then the environment, then the `gh` CLI. The value is never stored in settings. |
| `tokenSource` | `auto` | Where access comes from: `auto` tries the DSH credential, then the environment variable, then the `gh` CLI session; pin it to `credentials`, `env` or `gh`. |
| `defaultRepository` | *(empty)* | `owner/repo` used by tools that omit `repository`. |
| `baseUrl` | `https://api.github.com` | API base; change it for GitHub Enterprise. |
| `profilesJson` | *(empty)* | Optional JSON array/object of connection profiles: `name`, `host`, `baseUrl`, `tokenEnv`, `tokenSource`, `defaultRepository`. Only credential names, never tokens. |
| `activeProfile` | *(empty)* | Explicit profile name from `profilesJson`; empty means host match by origin remote, then base settings. |
| `timeoutMs` | `30000` | Per-request timeout. |
| `maxRetries` | `2` | Retries for a failed read (never for a write). |
| `reviewRulesJson` | *(empty)* | Review-rule overrides as JSON: `sensitivePaths`, `sensitiveSeverity`, `attentionPaths`, `migrationPaths`, `testsRequired`, `sourcePatterns`, `testPatterns`, `largeDiffLines`. |
| `reviewPreset` | `default` | Review profile preset: `default`, `dsh-plugin`, `security-strict` or `frontend-ui`. Repository `.github/dsh-review.json` overrides it. |
| `reviewJobTimeoutMs` | `120000` | How long a background review job may run. |
| `prSummaryLocale` | `en` | Default language for generated PR summaries and triage drafts: `en`, `zh` or `ru`. |
| `cacheTtlMs` | `60000` | How long a read is served from the in-memory cache. Writes always go to the network and clear it. Set `0` to switch the cache off. |
| `interceptLinks` | `false` | Let a `github.com` link clicked in the conversation record which repository the Source Control tab and the panel should follow. The link always opens in the browser either way. |
| `showWorktreeButton` | `true` | Show the Open in Worktree button and inline confirmation form in the PR Review Workspace. |
| `showProjectsTab` | `true` | Show the Projects v2 tab and scope diagnostics in the sidebar GitHub panel. |
| `showActionsHealth` | `true` | Show the Health & Caches toggle and CI metrics in the Actions tab. |
| `showSecurityFixButton` | `true` | Show the Fix with Agent button and remediation summary in the Security tab. |
| `showHygieneMode` | `true` | Show the Status / Hygiene mode switch and Only with issues filter in the Matrix tab. |
| `showAutoMergeBadge` | `true` | Show Auto-merge and In Queue badges in the PR review workspace. |
| `showReviewChecklist` | `true` | Show the collapsible Review Checklist and active profile in the PR review workspace. |
| `showShareGistButton` | `true` | Show Share as Gist buttons in CI diagnostics and Changelog preview. |
| `showRunArtifacts` | `true` | Show the artifacts list with sizes and expiry inside CI run cards in the Actions tab. |
| `showPrStack` | `true` | Show the stack navigation strip with parent and child PR links in the PR review workspace. |
| `showProfileSelector` | `true` | Show the active connection profile and selector in the sidebar GitHub panel header. |
| `showCodeowners` | `true` | Show required CODEOWNERS owners for changed files in the PR review workspace. |
| `showInboxActions` | `true` | Show the Actionable only filter and Mark read buttons in the Inbox tab. |
| `prePushGuardrails` | `true` | Audit outgoing commits for secrets, large files and conflict markers before pushing from Source Control. Blocking findings require explicit confirmation. |
| `guidance` | `true` | Add a short paragraph about this plugin to the system prompt. |
| `guidanceText` | *(empty)* | Replace that paragraph with your own text. |
| `oauthClientId` | the public `gh` CLI application | OAuth application used by `gh_auth_login`. |
| `oauthScope` | `repo workflow gist read:org` | Scope requested by `gh_auth_login`. |
| `oauthClientSecretRef` | *(empty)* | Optional credential name holding the OAuth client secret. |
| `accessFile` | `$DSH_HOME/github-ops-auth.json` | Where `gh_auth_login` stores the sign-in (written `0600`). |

## Tools

### Releases

| Tool | What it does |
|---|---|
| `gh_release_list` | List releases, newest first (read-only). |
| `gh_release_view` | Read one release by tag: flags, notes, assets (read-only). |
| `gh_release_create` | Create a release for a tag, optionally on a specific commit. |
| `gh_release_edit` | Edit title, notes, draft/prerelease, and **which release is latest**. |
| `gh_release_delete` | Delete a release (requires `confirm: true`). |
| `gh_release_asset_list` | List release assets with sizes and download counts (read-only). |
| `gh_release_asset_upload` | Upload a file asset (.tgz, binary) to a release (requires `confirm: true`). |
| `gh_release_asset_delete` | Delete a release asset by ID (requires `confirm: true`). |
| `gh_release_checksums` | Compute streaming SHA-256 checksums for local files and upload canonical `SHA256SUMS.txt` to a release (requires `confirm: true`). |
| `gh_release_notes_generate` | Generate release notes for a tag from merged PRs and commits (read-only). |
| `gh_release_rollback` | Plan or execute a non-destructive rollback: idempotent warning on the bad release, optional prerelease, mark fallback latest, optional hotfix branch; dryRun by default, execution needs `dryRun: false` and `confirm: true`. |

`gh_release_edit` with `makeLatest: true` is the step that keeps the repository badge on
the current version: creating older releases afterwards otherwise moves “Latest” back.

### Tags

| Tool | What it does |
|---|---|
| `gh_tag_list` | List tags with their commit SHAs (read-only). |
| `gh_tag_get` | Read one tag ref by name with its commit SHA and object type (read-only). |
| `gh_tag_create` | Create a tag — lightweight, or annotated when `message` is given. |
| `gh_tag_delete` | Delete a tag (requires `confirm: true`). |

### Generic API

`gh_api` reaches anything the typed tools do not cover (refs, rulesets, organizations,
gists). Reads are free. `POST`/`PATCH`/`PUT`/`DELETE` require `confirm: true`. Deleting a
repository, transferring a repository or deleting an organization is refused outright —
a single confirmation cannot make those safe.

### Issues and pull requests

| Tool | What it does |
|---|---|
| `gh_issue` | List or read issues (`action: list\|get\|comments`); pull requests come back as `kind: "pr"`. |
| `issue_open`, `issue_comment`, `issue_close` | Create an issue, comment on an issue or PR, close it (optionally with a state reason). |
| `gh_search` | Search issues and PRs with GitHub search syntax (separate quota). |
| `pr_create`, `pr_update` | Open a pull request from a head branch; edit title, body, state or base. |
| `pr_merge` | Merge a PR (merge/squash/rebase), optionally deleting the head branch. |
| `gh_pr_auto_merge` | Enable, disable or enqueue auto-merge for a PR through GraphQL (`action`: `enable`, `disable`, `enqueue`; `mergeMethod`: `MERGE`, `SQUASH`, `REBASE`; requires `confirm: true`). Returns structured errors when Auto-Merge or Merge Queue is disabled. |
| `gh_review` | One review pack: metadata, areas, capped diff, comments, CI rollup, deterministic findings (secrets, migrations, CI config, source without tests, large diff) and a structured `checklist` computed from the active review profile and `.github/dsh-review.json`. |
| `review_post` | Publish a review as one summary comment, or as line-anchored inline comments. |
| `gh_checks` | Check runs, legacy statuses and one rollup verdict for a commit. |
| `ci_run` | One-shot review of a PR with a rule-based verdict, active profile metadata and a structured checklist. |
| `pr_review_threads` | List review discussion threads with comments and resolution status (read-only). |
| `pr_thread_reply` | Reply to a review discussion thread by threadId or commentId (requires `confirm: true`). |
| `pr_thread_resolve` | Mark a review discussion thread resolved or unresolved (requires `confirm: true`). |
| `gh_pr_worktree_checkout` | Fetch a PR head (including forks via `refs/pull/<n>/head`) into an isolated git worktree (requires `confirm: true`). |
| `gh_pr_stacks` | Detect stacked PR chains, branching stacks, cycles and orphaned PRs from open PR base/head branches (read-only). |
| `gh_pr_stack_sync` | Preview or update stack navigation blocks between `<!-- dsh-stack:start/end -->` markers; dryRun defaults to true, writing needs `dryRun: false` and `confirm: true`. |
| `gh_pr_retarget` | Retarget a stacked PR to a new base branch (requires `confirm: true`). |
| `gh_codeowners_check` | Match changed PR files against CODEOWNERS and suggest reviewers from recent history, excluding the PR author and bots (read-only). |
| `gh_triage_external_issues` | Scan external GitHub issues and draft (or create with `sync: true` and `confirm: true`) canonical Gitea issues. Gitea access resolves from the DSH credential or `GITEA_TOKEN`, never a host path. |
| `gh_issue_mirror_sync` | Bi-directional comment/state mirror between a GitHub issue and a Gitea issue (preview by default; mutations need `confirm: true`). |
| `gh_milestone_list` | List milestones with open/closed counts, progressPct, due date and overdue flag (read-only). |
| `gh_milestone_create` | Create a milestone with ISO 8601 due date (requires `confirm: true`). |
| `gh_milestone_update` | Update title, description, state or due date of a milestone (requires `confirm: true`). |
| `gh_milestone_notes` | Generate a label-grouped Markdown release-notes draft from closed milestone issues and PRs (read-only). |

### Mirror publication

| Tool | What it does |
|---|---|
| `gh_mirror_check` | Read-only plan: which product files would reach the mirror, how many stay behind, and why a publication must be refused. |
| `gh_mirror_publish` | Publish the sanitized tree: one commit on top of the mirror branch, fast-forward, **never a force**. `dryRun: true` previews; writing needs `confirm: true`. |

The allowlist is the package manifest's own `files` plus `.gitignore`, `LICENSE`,
README trio, `CHANGELOG.md` and `cordis.patch.yml`. `docs/**` and agent instructions are
forbidden even when a manifest lists them; only allowlisted product files are published.

### Workflow runs

| Tool | What it does |
|---|---|
| `gh_run_list`, `gh_run_view` | List runs (branch, workflow, status filters) and read one run. |
| `gh_run_jobs` | Jobs with their steps, and the steps that failed — usually enough to diagnose a failure. |
| `gh_run_rerun`, `gh_run_cancel` | Re-run all or only failed jobs; cancel an in-progress run (needs `confirm: true`). |
| `gh_run_logs` | Returns the logs archive URL: GitHub answers with a redirect to a zip, which is not pulled into the conversation. |
| `gh_run_dispatch` | Trigger a workflow_dispatch event with inputs (requires `confirm: true`). |
| `gh_run_log_summary` | Compact failed step log summary with stripped ANSI codes and masked secrets (read-only). |
| `gh_actions_health` | CI health analytics: success rate, flaky commits/branches, P50/P95 duration trend, top failing workflows/jobs (read-only). |
| `gh_actions_caches` | List Actions caches with usage summary (MB / 10 GB limit) (read-only). |
| `gh_actions_cache_delete` | Delete an Actions cache by id or key (requires `confirm: true`). |
| `gh_workflow_secrets_audit` | Compare `secrets.*`/`vars.*` references in `.github/workflows` with repository, organization and environment names; reports missing/unused names and degrades on 403 (read-only). |
| `gh_workflow_supply_chain_audit` | Audit workflow actions for mutable branch/tag refs, broad or missing permissions and outdated runtime majors; optional `resolveShas: true` resolves tag commits with deduplication (read-only). |

### Repository settings

| Tool | What it does |
|---|---|
| `gh_variable_list/set/delete` | Actions variables, repository-wide or per environment. |
| `gh_secret_list/set/delete` | Actions secrets. Setting one uses sealed-box encryption through the optional `tweetnacl` package; without it the tool says what to install instead of writing a broken value. |
| `gh_ruleset_list/view/apply/delete` | Repository rulesets: read, create, update, delete. |
| `gh_branch_protection_get/set/delete` | Classic branch protection: required reviews, status checks, admin enforcement, force-push and deletion flags. |

### Reports

| Tool | What it does |
|---|---|
| `gh_repo_report` | Everything about a repository in one call: overview, latest release, open issues, recent commits, top contributors. A failing part degrades that part instead of failing the report. |
| `gh_weekly_digest` | What happened inside a window: releases, new issues, merged or closed pull requests, commits. Pull requests are reported separately, not as “new issues”. |
| `gh_notifications` | The attention queue for the account — mentions, review requests, assignments — grouped by reason. |
| `gh_repo_health` | A transparent maintenance score: five weighted dimensions, each with its evidence, plus the risks found and concrete next actions. A heuristic over public signals, not a security audit. |
| `gh_compare` | Two repositories side by side with numeric deltas for stars, forks and open issues. |
| `gh_contributors` | Top contributors of a repository by commit count. |
| `gh_user_repos` | A user's or organization's repositories sorted by stars. |
| `gh_trending` | Recently created repositories by stars, optionally filtered by language (uses the search quota). |
| `gh_commits` | Recent commits, optionally since a timestamp and on a specific branch. |
| `gh_pr_velocity` | Cycle time median/p90/avg, time to first non-author review, PR size distribution and top reviewers (read-only, capped). |
| `gh_code_hotspots` | Top changed files with change frequency and churn over recent commits (read-only). |
| `gh_help` | Every tool of this plugin, grouped by area, built from the registrations so it cannot go stale. |

### GitHub Packages and GHCR

| Tool | What it does |
|---|---|
| `gh_package_list` | List packages for an organization or user (container default; orgs → users fallback on 404). |
| `gh_package_versions` | List package versions with container tags, created date and untagged flag. |
| `gh_package_version_delete` | Delete one package version by id (requires `confirm: true`; token needs `delete:packages`). |
| `gh_package_prune_untagged` | Dry-run by default; delete untagged container versions older than N days only with `dryRun: false` and `confirm: true`; tagged versions are never touched. |

### Notifications Inbox

| Tool | What it does |
|---|---|
| `gh_notifications_list` | List notifications prioritized as high/normal/low with repository, type, number and unread state; supports reason and repository filters (read-only). |
| `gh_notification_read` | Mark a notification thread as read (requires `confirm: true`). |
| `gh_notification_mute` | Mute a notification thread (requires `confirm: true`). |

### Actions Artifacts, SBOM and Attestations

| Tool | What it does |
|---|---|
| `gh_artifact_list` | List workflow run artifacts with id, name, size, expiry and archive URL (read-only). |
| `gh_artifact_download` | Download an artifact zip into an absolute local directory with `maxBytes` guard and no `Authorization` header on redirect hosts (requires `confirm: true`). |
| `gh_artifact_delete` | Delete a workflow artifact by id (requires `confirm: true`). |
| `gh_repo_sbom` | Summarize the SPDX SBOM from Dependency Graph (packages, licenses, ecosystems), optionally save full JSON; 404 degrades gracefully (read-only). |
| `gh_attestations_list` | List artifact attestations for a strict `sha256:<64 hex>` subject digest with predicate type, bundle metadata and verification status; 404 returns an empty list (read-only). |

### GitHub Gists

| Tool | What it does |
|---|---|
| `gh_gist_list` | List Gists of the authenticated user with id, description, visibility, files and URLs. |
| `gh_gist_get` | Read a Gist with content capped at 100 KB (`truncated: true` when larger). |
| `gh_gist_create` | Create a secret Gist by default (public only with explicit `isPublic: true`); secrets are redacted from every file before upload; requires `confirm: true`. |
| `gh_gist_update` | Update a Gist description or files with the same secret redaction; requires `confirm: true`. |

The panel's **Share as Gist** button in CI diagnostics and Changelog preview creates a secret Gist
through `POST /dsh-github-ops/gist` (trusted write only), redacts tokens and private keys, copies the
link to the clipboard and shows a toast notification.

### Environments, deployments and matrix

| Tool | What it does |
|---|---|
| `gh_environment_list` | Deployment environments with protection rules and wait timers (read-only). |
| `gh_deployment_list` | Deployments filtered by environment, ref, sha or task (read-only). |
| `gh_deployment_status_list` | Statuses of one deployment (read-only). |
| `gh_deployment_create` | Create a deployment for a ref. |
| `gh_deployment_status_create` | Add a status to a deployment. |
| `gh_pages_status` | Inspect GitHub Pages: enabled, URL, CNAME, HTTPS enforcement, build type, source and latest build; 404/403 degrade to `enabled: false` (read-only). |
| `gh_pr_previews` | List preview deployments for a commit SHA with latest state and safe `http:`/`https:` environment URLs; unsafe schemes are dropped (read-only). |
| `gh_matrix_status` | Organization repository matrix: release, npm version, CI and issues. `refresh: true` drops the cache before querying. |
| `gh_hygiene_audit` | Cross-repository hygiene audit: branch protection/rulesets, community files, stale branches, old draft releases, security features; read-only with unknown degradation. |

### Additional tools

| Tool | What it does |
|---|---|
| `gh_repo`, `gh_file`, `gh_repo_search`, `gh_repo_create`, `gh_repo_edit` | Repository metadata, file contents, search, creation and edits. |
| `gh_issue_search`, `gh_explore`, `gh_find_repos` | Global issue and repository search, plus multi-axis topic exploration. |
| `pr_apply_suggestion`, `gh_pull_commit_signatures`, `gh_commit_signatures`, `gh_generate_pr_summary` | Apply a reviewer suggestion, audit PR or branch commit signatures with grouped reasons, generate the PR summary. |
| `gh_discussion_list`, `gh_discussion_view`, `gh_discussion_create`, `gh_discussion_comment` | GitHub Discussions via GraphQL; creating and commenting need `confirm: true`. |
| `gh_changelog_generate`, `gh_community_scaffold`, `gh_release_preflight` | Conventional changelog, community health files scaffold, release preflight audit. |
| `gh_security_alerts`, `gh_dependabot_alert_view`, `gh_token_audit` | Dependabot/CodeQL/secret-scanning alerts and token scope diagnostics. |
| `gh_security_remediation_plan` | Structured remediation plan and agent prompt for a Dependabot, Code scanning or Secret scanning alert; finds existing Dependabot PRs and always redacts secrets and headers (read-only). |
| `gh_webhook_simulate` | Canonical webhook payload simulator; delivering to a `targetUrl` needs `confirm: true`. |
| `gh_run_diagnose`, `gh_run_failure_inspector` | Structured CI failure diagnosis from failed step logs. |
| `gh_mirror_status`, `gh_mirror_sync` | Mirror sync status and sanitized mirror synchronization. |

### GitHub Projects v2

| Tool | What it does |
|---|---|
| `gh_project_list` | List Projects v2 for an organization or repository (read-only). |
| `gh_project_items` | List project items with parsed fields (Issue/PR/DraftIssue), optional status filter; paginated (read-only). |
| `gh_project_item_add` | Add an issue or PR to a project (requires `confirm: true`). |
| `gh_project_item_update` | Update a project field (status, text, number, date, iteration); resolves field schema and options (requires `confirm: true`). |

### Files and branches

These publish content without a local checkout: the client builds a commit the way git does.

| Tool | What it does |
|---|---|
| `gh_repo_tree` | The file tree at a ref, recursively by default, with the truncation flag — far cheaper than walking directories. |
| `gh_push_files` | Commit files to a branch: blobs, a tree on top of the branch tree, a commit, then the ref moves. Creates the branch when it does not exist. `force` is never implied and needs `confirm: true`. |
| `gh_upload_project` | Create a repository, publish files into it and optionally open a pull request — one call. An existing repository is used as is instead of failing. |
| `gh_delete_file` | Delete one file (the blob sha is resolved first). Requires `confirm: true`. |
| `gh_delete_branch` | Delete a branch. Requires `confirm: true`. |
| `gh_repo_bootstrap` | Create a repository from a GitHub template in one call: validates `is_template`, supports `dryRun: true`, requires `confirm: true`, waits for the default branch, then applies topics, non-secret Actions variables and branch protection with a per-step report. |
| `gh_commit_prs` | List pull requests associated with a commit SHA, including author, state and description (read-only). |
| `gh_bisect` | Drive a local git bisect step by step: `status`, `start` (requires a clean working tree), `good`, `bad`, `skip` or `reset`. Never runs arbitrary commands. |
| `gh_scm_push_check` | Audit outgoing local commits offline for secrets (masked), large files, conflict markers and Conventional Commit warnings (read-only). |

### Account and sign-in

| Tool | What it does |
|---|---|
| `gh_auth_login` | Start a GitHub device-flow sign-in: returns a short code and a URL for the human. |
| `gh_auth_finish` | Collect a started sign-in. The granted value is written to this plugin's own file with mode `0600` and is never returned in a result. |
| `gh_auth_status` | Where the access comes from (credential, environment, this plugin's sign-in, `gh` CLI), the account, the reported scopes and the remaining rate limit. |
| `gh_auth_logout` | Forget the sign-in stored by this plugin; other sources are untouched. Requires `confirm: true`. |

## Background reviews and commands

`gh_review_job` starts a review and returns a job id immediately; `gh_review_job_status`
reports it. With a host job registry the work is visible and cancellable in the UI; without
one it runs inside the plugin.

Slash commands are the fast path for a human:

| Command | What it does |
|---|---|
| `/pr create [title]` | Reads the current branch and origin, then instructs the model to call `pr_create`. |
| `/review [number]` | Reviews a pull request (or the one for the current branch). |
| `/issue new <title>` \| `/issue list` \| `/issue show <number>` | Opens, lists or reads issues. |
| `/gh [group\|tool]` | Points at the tools for releases, tags, mirror, runs, secrets, variables, rulesets or branch protection. |

A command never writes to GitHub itself: it hands the model an instruction, so the write
still passes through the approval gate.

## Reliability

- Reads are cached for `cacheTtlMs`, so a composed report or a repeated listing does not
  spend the rate limit twice. Writes always reach the network and clear the cache.
- A cancelled turn cancels the request in flight, and the failure says so instead of
  pretending to be a timeout.
- Reads retry on a network failure, a timeout or a server error. Writes never retry: a
  repeated write is a decision, not an accident.
- Every list is also cut locally, because the API sometimes ignores the requested page size.
- A failure says what to do next: a missing credential, a missing scope, an object that is
  invisible (a draft release is only reachable by id), a conflict to re-read, a payload to
  fix, a timeout to retry — and a broken `/etc/hosts` entry when the network is unreachable.

## User interface

The plugin contributes several small surfaces; reads do not change state, while writes use
explicit confirmation or host approval:

- **One-click update in the plugin card.** Installed and available versions, an update badge, an explicit update button and a restart notice.
- **Access status in the plugin card.** Source, account, scopes, remaining rate limit and
  cache state. It is loaded from a local-only host route, so the access value never enters
  the conversation. States: loading, not configured (with guidance), ok, error.
- **Source Control tab** in the session view ring: repository path and branch with
  ahead/behind, change groups (conflicts, staged, changes, untracked), a diff pane for the
  selected file, an in-progress merge/rebase banner, branches, tags and stashes, plus the
  commit bar and branch/stash actions. Destructive actions ask for confirmation first.
- **GitHub panel** in the sidebar — it registers in better-sidebar and in the built-in right
  sidebar. Repository switcher with public search, a Code tree with a file preview, and
  Issues, Pull requests, Actions, Projects, Security, Changelog, Inbox and Matrix tabs. The
  Actions tab includes a Health & Caches toggle (success rate, P95 duration, cache usage,
  flaky workflows, largest caches); Projects lists Projects v2 boards grouped by Status.
  PR Review Workspace has Open in Worktree with an inline path confirmation and a toast to
  switch the Source Control cwd. The Security tab has Fix with Agent for remediation plans
  (secrets redacted), and Matrix switches between Status and Hygiene (scores, issue badges,
  Only with issues filter).
- **Pull request bar** above the composer. It appears when the branch has commits the
  upstream does not, and its buttons put an instruction on the clipboard instead of writing:
  the call still goes through the normal approval contour.

A short paragraph about the plugin is added to the system prompt (`guidance`), and a
`github.com` link clicked in the conversation can record which repository to follow
(`interceptLinks`, off by default).

## Safety

- The token lives in the DSH credential service; settings hold only its name.
- Read operations never change state. Destructive or irreversible actions (deleting files,
  branches, tags, releases, assets, variables, secrets, rulesets or branch protection,
  forcing a ref, publishing or syncing the mirror, dispatching or cancelling a run, applying
  a suggestion, delivering a webhook) require an explicit `confirm: true`; ordinary writes
  rely on the host approval contour — the plugin does not run a gate of its own. Deleting a
  repository, transferring one or deleting an organization is refused outright.
- The client never logs the token, and every failure is reported as a value
  (`ok: false` with `status`, `code`, `rateLimit`) instead of an exception.
- Findings from `gh_review` are deterministic rules: they point at what needs attention
  and are never presented as a verdict on correctness.

## Releases

Releases are checked in a worktree, validated on an isolated test server and published to
npm and the GitHub mirror; release notes live in `CHANGELOG.md`.

## Development

```bash
npm test        # node --test, no harness and no network: fetch is injected
```

Tests live next to the code they cover and never touch the network: the transport is a
parameter, so failure modes (404, rate limit, timeout, non-JSON body, short pages) are
exercised directly.

## Visual verification

Rendered by this release candidate (0.6.36) on an isolated DSH test server and captured from
the real interface in the light theme:

![GitHub ops 0.6.36 UI acceptance: PR workspace Unsigned commits badge and safe preview chips](media/visual-verification.png)

What the picture shows: the settings card with installed version 0.6.36; and the PR Review Workspace
header for PR #42 with the **UNSIGNED COMMITS: 2** warning badge and clickable preview chips
**Preview: success ↗** (`https://preview.example.com/pr/42`) and **Preview: in_progress ↗**
(`http://preview.local/pr/42`). A third deployment with a `javascript:` URL is present in the demo
payload and is dropped by the URL protocol validation, so only the two safe chips render. PR workspace
data comes from demo repository state on the test contour; all frames come from the exact candidate.

## License

MIT — see [LICENSE](LICENSE).

## Requirements

- DeepSeek Harness (`dsh`), `engines.dsh`: `>=0.2.1-rc.2 <0.4.0-0 || >=0.3.0-alpha.1 <0.4.0-0 || >=0.4.0-rc.1 <0.5.0-0`.
