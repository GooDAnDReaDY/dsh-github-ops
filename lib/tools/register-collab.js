import { triageExternalIssues, syncIssueMirror } from './triage.js'
import { buildAction, validateCwd, validatePath } from '../scm-write.js'
import { join as joinPath, posix, win32 } from 'node:path'
import { searchIssuesAdvanced } from './explore.js'
import {
  listDiscussions,
  getDiscussion,
  createDiscussion,
  commentDiscussion,
} from './discussions.js'
// Collaboration tool registrations: issues, pull requests, reviews and checks.
//
// Reads are free; every write goes through the caller's confirmation contour in the
// description, and destructive variants demand an explicit flag.

import {
  listIssues,
  getIssue,
  createIssue,
  commentIssue,
  closeIssue,
  searchIssues,
} from './issues.js'
import { generatePrSummary } from './pr-summary.js'
import {
  createPull,
  updatePull,
  mergePull,
  reviewPull,
  postReview,
  getChecks,
  ciRun,
  listReviewThreads,
  replyReviewThread,
  resolveReviewThread,
  applySuggestion,
  getPullCommitSignatures,
  auditCommitSignatures,
  enablePrAutoMerge,
  disablePrAutoMerge,
  enqueuePr,
  findCommitPullRequests,
} from './pulls.js'
import { parseBisectLog } from '../scm.js'
import { loadRepoReviewRules } from '../review-rules.js'
import { detectPrStacks, syncStackDescriptions, retargetStackChild } from './stacks.js'
import { suggestReviewers } from './codeowners.js'
import { listMilestones, createMilestone, updateMilestone, milestoneReleaseNotes } from './milestones.js'

const REPOSITORY = {
  repository: { type: 'string', description: 'Repository as "owner/repo". Omit to use the default from settings.' },
  profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
}

export function registerCollabTools({ tool, asRepo, client, liveConfig, reviewRules, git, defaultCwd, resolveGiteaToken }) {
  const repoParams = (extra = {}) => ({ ...REPOSITORY, ...extra })
  const rules = () => (typeof reviewRules === 'function' ? reviewRules() : undefined)
  const reviewRuleset = async (owner, repo, args = {}) => loadRepoReviewRules(await client(), {
    owner,
    repo,
    ref: args.ref,
    globalRulesJson: rules(),
    preset: args.preset || liveConfig().reviewPreset || 'default',
  })
  const withRepo = async (args, run) => {
    const { owner, repo } = await asRepo(args, liveConfig())
    return run({ owner, repo })
  }
  const giteaToken = async () => (typeof resolveGiteaToken === 'function' ? resolveGiteaToken() : '')

  // ------------------------------------------------------------------- milestones (#186)

  tool(
    'gh_milestone_list',
    'List repository milestones with open/closed counts, progress percentage, due date and overdue flag. Read-only.',
    repoParams({
      state: { type: 'string', description: 'open (default), closed or all.' },
      sort: { type: 'string', description: 'due_on (default) or completeness.' },
      limit: { type: 'number', description: 'How many milestones (1-100, default 30).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => listMilestones(await client(), {
      owner, repo, state: args.state, sort: args.sort, limit: args.limit,
    })),
  )

  tool(
    'gh_milestone_create',
    'Create a repository milestone. dueOn must be ISO 8601. Requires confirm: true.',
    repoParams({
      title: { type: 'string', description: 'Milestone title.' },
      description: { type: 'string', description: 'Milestone description.' },
      dueOn: { type: 'string', description: 'Due date in ISO 8601 format, e.g. 2027-01-31.' },
      confirm: { type: 'boolean', description: 'Must be true to create.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => createMilestone(await client(), {
      owner, repo, title: args.title, description: args.description, dueOn: args.dueOn, confirm: args.confirm === true,
    })),
  )

  tool(
    'gh_milestone_update',
    'Update or close/reopen a milestone: title, description, state (open/closed) or ISO 8601 dueOn. Requires confirm: true.',
    repoParams({
      number: { type: 'number', description: 'Milestone number.' },
      title: { type: 'string', description: 'New title.' },
      description: { type: 'string', description: 'New description.' },
      state: { type: 'string', description: 'open or closed.' },
      dueOn: { type: 'string', description: 'New due date in ISO 8601 format.' },
      confirm: { type: 'boolean', description: 'Must be true to update.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => updateMilestone(await client(), {
      owner, repo, number: args.number, title: args.title, description: args.description, state: args.state, dueOn: args.dueOn, confirm: args.confirm === true,
    })),
  )

  tool(
    'gh_milestone_notes',
    'Generate a Markdown release-notes draft from closed issues and pull requests in a milestone, grouped by labels (features, fixes, security, docs, other). Read-only.',
    repoParams({
      number: { type: 'number', description: 'Milestone number.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => milestoneReleaseNotes(await client(), {
      owner, repo, number: args.number,
    })),
  )

  // ---------------------------------------------------------------------- issues

  tool(
    'gh_issue',
    'List or read GitHub issues. Pull requests are returned with kind: "pr". Use action "list" (default), "get" for one issue, or "comments" for one issue\'s comments. Read-only.',
    repoParams({
      action: { type: 'string', description: 'list (default), get, or comments.' },
      number: { type: 'number', description: 'Issue number; required for get and comments.' },
      state: { type: 'string', description: 'open (default), closed or all.' },
      labels: { type: 'array', items: { type: 'string' }, description: 'Filter by labels.' },
      kind: { type: 'string', description: 'all (default), issue or pr.' },
      limit: { type: 'number', description: 'How many issues to list (max 100, default 30).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      const action = args.action || 'list'
      if (action === 'get' || action === 'comments') {
        const issue = await getIssue(await client(), {
          owner, repo, number: args.number, includeComments: action === 'comments',
        })
        return action === 'comments' ? { number: issue.number, comments: issue.commentList || [] } : issue
      }
      const result = await listIssues(await client(), {
        owner, repo, state: args.state, labels: args.labels, limit: args.limit, kind: args.kind,
      })
      return { issues: result.issues, count: result.count }
    },
  )

  tool(
    'issue_open',
    'Create a GitHub issue with a title, body, labels and assignees.',
    repoParams({
      title: { type: 'string', description: 'Issue title.' },
      body: { type: 'string', description: 'Issue body in markdown.' },
      labels: { type: 'array', items: { type: 'string' }, description: 'Labels to apply.' },
      assignees: { type: 'array', items: { type: 'string' }, description: 'Logins to assign.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createIssue(await client(), {
        owner, repo, title: args.title, body: args.body, labels: args.labels, assignees: args.assignees,
      })
    },
  )

  tool(
    'issue_comment',
    'Comment on a GitHub issue or pull request.',
    repoParams({
      number: { type: 'number', description: 'Issue or pull request number.' },
      body: { type: 'string', description: 'Comment body in markdown.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return commentIssue(await client(), { owner, repo, number: args.number, body: args.body })
    },
  )

  tool(
    'issue_close',
    'Close a GitHub issue, optionally recording a state reason (completed or not_planned).',
    repoParams({
      number: { type: 'number', description: 'Issue number.' },
      stateReason: { type: 'string', description: 'completed or not_planned.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return closeIssue(await client(), { owner, repo, number: args.number, stateReason: args.stateReason })
    },
  )

  tool(
    'gh_search',
    'Search GitHub issues and pull requests with GitHub search syntax (e.g. "repo:owner/name is:open label:bug"). Uses the separate search quota. Read-only.',
    {
      query: { type: 'string', description: 'Search query in GitHub search syntax.' },
      limit: { type: 'number', description: 'How many results to return (max 100, default 20).' },
    },
    async (args) => searchIssues(await client(), { query: args.query, limit: args.limit }),
  )

  tool(
    'gh_issue_search',
    'Search GitHub issues and pull requests across all repositories or within an organization/repository with state, type, label, and author filters. Read-only.',
    {
      query: { type: 'string', description: 'Search terms or text.' },
      repo: { type: 'string', description: 'Filter by specific repository "owner/repo".' },
      org: { type: 'string', description: 'Filter by GitHub organization.' },
      state: { type: 'string', description: 'Filter by state: "open", "closed", or "all" (default "open").' },
      type: { type: 'string', description: 'Filter by kind: "issue", "pr", or "all" (default "all").' },
      author: { type: 'string', description: 'Filter by issue or PR author login.' },
      assignee: { type: 'string', description: 'Filter by assigned user login.' },
      labels: { type: 'string', description: 'Filter by labels (comma-separated or single label).' },
      sort: { type: 'string', description: 'Sort by "created", "updated", "comments" (default "updated").' },
      order: { type: 'string', description: 'Sort order: "desc" or "asc" (default "desc").' },
      limit: { type: 'number', description: 'Max results to return (default 25, max 100).' },
    },
    async (args) => searchIssuesAdvanced(await client(), {
      query: args.query,
      repo: args.repo,
      org: args.org,
      state: args.state,
      type: args.type,
      author: args.author,
      assignee: args.assignee,
      labels: args.labels,
      sort: args.sort,
      order: args.order,
      limit: args.limit,
    }),
  )

  // ----------------------------------------------------------------- pull requests

  tool(
    'pr_create',
    'Create a GitHub pull request from a head branch into a base branch.',
    repoParams({
      title: { type: 'string', description: 'Pull request title.' },
      head: { type: 'string', description: 'Source branch.' },
      base: { type: 'string', description: 'Target branch (default main).' },
      body: { type: 'string', description: 'Description in markdown.' },
      draft: { type: 'boolean', description: 'Create as a draft.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createPull(await client(), {
        owner, repo, title: args.title, head: args.head, base: args.base, body: args.body, draft: args.draft,
      })
    },
  )

  tool(
    'pr_update',
    'Update a GitHub pull request: title, body, state (open/closed) or base branch.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      title: { type: 'string', description: 'New title.' },
      body: { type: 'string', description: 'New body.' },
      state: { type: 'string', description: 'open or closed.' },
      base: { type: 'string', description: 'New target branch.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return updatePull(await client(), {
        owner, repo, number: args.number, title: args.title, body: args.body, state: args.state, base: args.base,
      })
    },
  )

  tool(
    'pr_merge',
    'Merge a GitHub pull request. method is merge (default), squash or rebase; deleteBranch removes the head branch afterwards. This is the irreversible step of a review cycle — confirm the review finished first.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      method: { type: 'string', description: 'merge (default), squash or rebase.' },
      commitTitle: { type: 'string', description: 'Merge/squash commit title.' },
      commitMessage: { type: 'string', description: 'Merge/squash commit message.' },
      deleteBranch: { type: 'boolean', description: 'Delete the head branch after merging.' },
      requireSigned: { type: 'boolean', description: 'Refuse merge if any commit lacks a valid cryptographic signature.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return mergePull(await client(), {
        owner, repo,
        number: args.number,
        method: args.method,
        commitTitle: args.commitTitle,
        commitMessage: args.commitMessage,
        deleteBranch: args.deleteBranch,
        requireSigned: args.requireSigned,
      })
    },
  )

  tool(
    'gh_codeowners_check',
    'Match changed PR files against CODEOWNERS (last matching rule wins) and suggest reviewers from recent file history, excluding the PR author and bots. Read-only.',
    repoParams({
      number: { type: 'number', description: 'Pull request number (used for files, author and PR details).' },
      files: { type: 'array', items: { type: 'string' }, description: 'Optional explicit list of changed file paths.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return suggestReviewers(await client(), {
        owner, repo, number: args.number, files: args.files,
      })
    },
  )

  tool(
    'gh_pr_stacks',
    'Detect stacked pull request chains from open PR head/base branches. Returns ordered stacks, branching chains, cycles and orphaned PRs. Read-only.',
    repoParams(),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return detectPrStacks(await client(), { owner, repo })
    },
  )

  tool(
    'gh_pr_stack_sync',
    'Preview or update the stack navigation block in every PR body of a stack, strictly between <!-- dsh-stack:start --> and <!-- dsh-stack:end --> markers. dryRun defaults to true; writing needs dryRun: false and confirm: true.',
    repoParams({
      stackRootNumber: { type: 'number', description: 'PR number of the stack root.' },
      dryRun: { type: 'boolean', description: 'Preview only (default true). Set false with confirm: true to write.' },
      confirm: { type: 'boolean', description: 'Must be true when dryRun is false.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return syncStackDescriptions(await client(), {
        owner, repo,
        stackRootNumber: args.stackRootNumber,
        dryRun: args.dryRun !== false,
        confirm: args.confirm === true,
      })
    },
  )

  tool(
    'gh_pr_retarget',
    'Retarget a stacked pull request to a new base branch via PATCH. Requires confirm: true.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      newBase: { type: 'string', description: 'New base branch name.' },
      confirm: { type: 'boolean', description: 'Must be true to retarget.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return retargetStackChild(await client(), {
        owner, repo,
        number: args.number,
        newBase: args.newBase,
        confirm: args.confirm === true,
      })
    },
  )

  tool(
    'gh_pr_auto_merge',
    'Enable, disable or enqueue auto-merge for a pull request through GitHub GraphQL. action is enable, disable or enqueue; mergeMethod is MERGE, SQUASH or REBASE. Requires confirm: true.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      action: { type: 'string', description: 'enable, disable or enqueue.' },
      mergeMethod: { type: 'string', description: 'MERGE, SQUASH or REBASE (default SQUASH).' },
      commitHeadline: { type: 'string', description: 'Optional commit headline for auto-merge.' },
      commitBody: { type: 'string', description: 'Optional commit body for auto-merge.' },
      expectedHeadOid: { type: 'string', description: 'Expected head commit SHA when enqueueing.' },
      confirm: { type: 'boolean', description: 'Must be true to change auto-merge or merge queue state.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      if (args.confirm !== true) throw new Error('refusing to change auto-merge state without confirm: true')
      if (args.action === 'enable') {
        return enablePrAutoMerge(await client(), {
          owner, repo, number: args.number,
          mergeMethod: args.mergeMethod,
          commitHeadline: args.commitHeadline,
          commitBody: args.commitBody,
          confirm: true,
        })
      }
      if (args.action === 'disable') {
        return disablePrAutoMerge(await client(), { owner, repo, number: args.number, confirm: true })
      }
      if (args.action === 'enqueue') {
        return enqueuePr(await client(), {
          owner, repo, number: args.number,
          expectedHeadOid: args.expectedHeadOid,
          confirm: true,
        })
      }
      throw new Error('action must be one of: enable, disable, enqueue')
    },
  )

  tool(
    'gh_review',
    'Read a pull request as one review pack: metadata, changed files with areas, a capped unified diff, comments, the CI rollup and deterministic findings (secrets, migrations, CI config, missing tests, large diff). Uses repository review profile and .github/dsh-review.json. Read-only.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      maxDiffChars: { type: 'number', description: 'Cap for the returned diff text (default 60000).' },
      preset: { type: 'string', description: 'Review preset: default, dsh-plugin, security-strict or frontend-ui.' },
      ref: { type: 'string', description: 'Git ref for reading .github/dsh-review.json.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      const loaded = await reviewRuleset(owner, repo, args)
      const result = await reviewPull(await client(), {
        owner, repo, number: args.number, maxDiffChars: args.maxDiffChars, rules: loaded.rules,
      })
      return {
        ...result,
        reviewProfile: { preset: loaded.preset, source: loaded.source, repoConfig: loaded.repoConfig },
        warnings: loaded.warnings,
      }
    },
  )

  tool(
    'review_post',
    'Publish a review on a pull request: mode "summary" posts one issue-level comment (default), mode "inline" posts a review with line-anchored comments.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      body: { type: 'string', description: 'Review body in markdown.' },
      mode: { type: 'string', description: 'summary (default) or inline.' },
      inline: {
        type: 'array',
        description: 'Inline comments for mode inline: [{ path, line, body }].',
        items: { type: 'object', additionalProperties: true },
      },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return postReview(await client(), {
        owner, repo, number: args.number, body: args.body, mode: args.mode, inline: args.inline,
      })
    },
  )

  tool(
    'gh_checks',
    'Read the CI state of a commit: check runs, legacy commit statuses and one rollup verdict (success, failure, pending or unknown). Read-only.',
    repoParams({
      ref: { type: 'string', description: 'Commit SHA, branch or tag.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getChecks(await client(), { owner, repo, ref: args.ref })
    },
  )

  tool(
    'ci_run',
    'Run a one-shot CI review of a pull request: the review pack plus a deterministic verdict (success or needs-changes) and a structured checklist. Uses repository review profile and .github/dsh-review.json. success means no rule found something needing attention — it is not a statement that the change is correct.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      maxDiffChars: { type: 'number', description: 'Cap for the diff text (default 60000).' },
      preset: { type: 'string', description: 'Review preset: default, dsh-plugin, security-strict or frontend-ui.' },
      ref: { type: 'string', description: 'Git ref for reading .github/dsh-review.json.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      const loaded = await reviewRuleset(owner, repo, args)
      const result = await ciRun(await client(), {
        owner, repo, number: args.number, maxDiffChars: args.maxDiffChars, rules: loaded.rules,
      })
      return {
        ...result,
        reviewProfile: { preset: loaded.preset, source: loaded.source, repoConfig: loaded.repoConfig },
        warnings: loaded.warnings,
      }
    },
  )

  tool(
    'pr_review_threads',
    'List review discussion threads of a pull request with their comments and resolved status. Read-only.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      unresolvedOnly: { type: 'boolean', description: 'If true, returns only unresolved threads (default false).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listReviewThreads(await client(), {
        owner, repo,
        number: args.number,
        unresolvedOnly: Boolean(args.unresolvedOnly),
      })
    },
  )

  tool(
    'pr_thread_reply',
    'Reply to a review discussion thread in a pull request (by threadId or commentId). Requires confirm: true.',
    repoParams({
      number: { type: 'number', description: 'Pull request number (required when replying by commentId).' },
      threadId: { type: 'string', description: 'GraphQL ID of the review thread (from pr_review_threads).' },
      commentId: { type: 'number', description: 'Database ID of the comment being replied to.' },
      body: { type: 'string', description: 'Reply comment body.' },
      confirm: { type: 'boolean', description: 'Must be true to post reply.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('replying to a review thread requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return replyReviewThread(await client(), {
        owner, repo,
        number: args.number,
        threadId: args.threadId,
        commentId: args.commentId,
        body: args.body,
      })
    },
  )

  tool(
    'pr_thread_resolve',
    'Resolve or unresolve a review discussion thread in a pull request. Requires confirm: true.',
    repoParams({
      threadId: { type: 'string', description: 'GraphQL ID of the review thread (from pr_review_threads).' },
      resolve: { type: 'boolean', description: 'true to resolve (default), false to unresolve.' },
      confirm: { type: 'boolean', description: 'Must be true to resolve thread.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('resolving a review thread requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return resolveReviewThread(await client(), {
        owner, repo,
        threadId: args.threadId,
        resolve: args.resolve !== false,
      })
    },
  )

  // -------------------------------------------------------- pr summary generator

  tool(
    'gh_generate_pr_summary',
    'Generate canonical AGENTS.md pull request description markdown by analyzing git commits and diff stat between head and base branch. Read-only.',
    {
      branch: { type: 'string', description: 'Head branch or ref to inspect (defaults to current HEAD).' },
      base: { type: 'string', description: 'Base branch or ref to compare against (defaults to "origin/main").' },
      issueId: { type: 'string', description: 'Issue or task number to reference (e.g. "68" or "#68").' },
      title: { type: 'string', description: 'Optional PR title.' },
      locale: { type: 'string', description: 'Language for generated PR summary sections: "en" (default), "zh", or "ru".' },
      cwd: { type: 'string', description: 'Local checkout path (defaults to session cwd).' },
    },
    async (args) => {
      const runner = git
      if (!runner) throw new Error('git runner is not available')
      const targetCwd = args.cwd || (typeof defaultCwd === 'function' ? defaultCwd() : process.cwd())
      return generatePrSummary({
        git: runner,
        cwd: targetCwd,
        branch: args.branch,
        base: args.base,
        issueId: args.issueId,
        title: args.title,
        locale: args.locale || (typeof liveConfig === 'function' ? liveConfig().prSummaryLocale : 'en') || 'en',
      })
    },
  )

  tool(
    'pr_apply_suggestion',
    'Automatically apply a reviewer code suggestion (```suggestion``` block) from a pull request review comment. Updates the pull request head branch and creates a commit citing the reviewer. Requires confirm: true.',
    repoParams({
      pullNumber: { type: 'number', description: 'Pull request number.' },
      commentId: { type: 'number', description: 'Review comment id to apply.' },
      commentIds: { type: 'array', items: { type: 'number' }, description: 'Multiple review comment ids to apply.' },
      message: { type: 'string', description: 'Optional custom commit message.' },
      confirm: { type: 'boolean', description: 'Must be true to apply the suggestion and push the commit.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => applySuggestion(await client(), {
      owner,
      repo,
      pullNumber: args.pullNumber,
      commentId: args.commentId,
      commentIds: args.commentIds,
      message: args.message,
      confirm: args.confirm,
    })),
  )

  tool(
    'gh_pull_commit_signatures',
    'Verify cryptographic signatures (GPG/SSH) of all commits in a pull request. Returns verification status and flags unverified commits. Read-only.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => getPullCommitSignatures(await client(), {
      owner, repo, number: args.number,
    })),
  )

  tool(
    'gh_commit_signatures',
    'Audit GPG/SSH commit signatures for a pull request (number) or a branch/ref: verified count, unverified commits and reasons grouped (unsigned, expired_key, unknown_key, bad_email, ...). Read-only.',
    repoParams({
      number: { type: 'number', description: 'Pull request number; omit to inspect branch commits.' },
      ref: { type: 'string', description: 'Branch, tag or commit for branch mode; defaults to the default branch.' },
      limit: { type: 'number', description: 'How many commits to inspect (1-100, default 50).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => auditCommitSignatures(await client(), {
      owner, repo, number: args.number, ref: args.ref, limit: args.limit,
    })),
  )

  // ------------------------------------------------------------- triage

  tool(
    'gh_triage_external_issues',
    'Triage external GitHub issues into the Gitea issue tracker. Compares GitHub issues against existing Gitea tasks and prepares canonical issue drafts. Set sync: true with confirm: true to create missing tasks in Gitea.',
    repoParams({
      giteaOwner: { type: 'string', description: 'Target Gitea repository owner (required).' },
      giteaRepo: { type: 'string', description: 'Target Gitea repository name (defaults to repository name).' },
      state: { type: 'string', description: 'GitHub issue state: open (default), closed, or all.' },
      limit: { type: 'number', description: 'Max issues to triage (default 20, max 50).' },
      locale: { type: 'string', description: 'Language for triaged issue templates: "en" (default), "zh", or "ru".' },
      sync: { type: 'boolean', description: 'Create missing issues in Gitea tracker (default false).' },
      confirm: { type: 'boolean', description: 'Required when sync is true.' },
      giteaBaseUrl: { type: 'string', description: 'Gitea API base URL, e.g. https://gitea.example (required).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => triageExternalIssues(await client(), {
      repository: `${owner}/${repo}`,
      giteaOwner: args.giteaOwner,
      giteaRepo: args.giteaRepo,
      state: args.state,
      limit: args.limit,
      locale: args.locale || (typeof liveConfig === 'function' ? liveConfig().prSummaryLocale : 'en') || 'en',
      sync: args.sync === true,
      confirm: args.confirm === true,
      giteaBaseUrl: args.giteaBaseUrl,
      giteaToken: await giteaToken(),
    })),
  )

  // ------------------------------------------------------------------------ discussions (#118)

  tool(
    'gh_discussion_list',
    'List repository discussions via GraphQL, including category, upvotes, author, and comment counts. Read-only.',
    repoParams({
      categoryId: { type: 'string', description: 'Filter by discussion category ID.' },
      limit: { type: 'number', description: 'Max discussions to return (default 20, max 50).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => listDiscussions(await client(), {
      owner,
      repo,
      categoryId: args.categoryId,
      limit: args.limit,
    })),
  )

  tool(
    'gh_discussion_view',
    'View a discussion and its threaded replies by discussion number. Read-only.',
    repoParams({
      number: { type: 'number', description: 'Discussion number. Required.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => getDiscussion(await client(), {
      owner,
      repo,
      number: args.number,
    })),
  )

  tool(
    'gh_discussion_create',
    'Start a new GitHub discussion. Requires confirm: true.',
    repoParams({
      title: { type: 'string', description: 'Discussion title. Required.' },
      body: { type: 'string', description: 'Discussion body text (markdown). Required.' },
      categoryId: { type: 'string', description: 'Category ID (defaults to the first available category).' },
      confirm: { type: 'boolean', description: 'Must be true to publish the discussion.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => createDiscussion(await client(), {
      owner,
      repo,
      title: args.title,
      body: args.body,
      categoryId: args.categoryId,
      confirm: args.confirm === true,
    })),
  )

  tool(
    'gh_discussion_comment',
    'Post a reply or comment to an existing GitHub discussion. Requires confirm: true.',
    repoParams({
      discussionId: { type: 'string', description: 'Discussion GraphQL node ID.' },
      number: { type: 'number', description: 'Discussion number (used to resolve ID if omitted).' },
      body: { type: 'string', description: 'Comment body (markdown). Required.' },
      confirm: { type: 'boolean', description: 'Must be true to post the comment.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => commentDiscussion(await client(), {
      owner,
      repo,
      discussionId: args.discussionId,
      number: args.number,
      body: args.body,
      confirm: args.confirm === true,
    })),
  )

  // ------------------------------------------------------------------------ bi-directional mirror sync (#120)

  tool(
    'gh_issue_mirror_sync',
    'Bi-directional synchronization of comments and issue states between GitHub and Gitea. Requires confirm: true for mutations.',
    repoParams({
      githubIssueNumber: { type: 'number', description: 'GitHub issue number. Required.' },
      giteaIssueNumber: { type: 'number', description: 'Gitea issue number. Required.' },
      giteaOwner: { type: 'string', description: 'Gitea owner (required).' },
      giteaRepo: { type: 'string', description: 'Gitea repository name (defaults to GitHub repo name).' },
      direction: { type: 'string', description: 'Sync direction: "both" (default), "gitea_to_github", "github_to_gitea".' },
      syncState: { type: 'boolean', description: 'Whether to synchronize closed/open issue state (default true).' },
      confirm: { type: 'boolean', description: 'Must be true to post comments and update states.' },
      giteaBaseUrl: { type: 'string', description: 'Gitea API base URL, e.g. https://gitea.example (required).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => syncIssueMirror(await client(), {
      repository: `${owner}/${repo}`,
      githubIssueNumber: args.githubIssueNumber,
      giteaIssueNumber: args.giteaIssueNumber,
      giteaOwner: args.giteaOwner,
      giteaRepo: args.giteaRepo,
      direction: args.direction || 'both',
      syncState: args.syncState !== false,
      confirm: args.confirm === true,
      giteaBaseUrl: args.giteaBaseUrl,
      giteaToken: await giteaToken(),
    })),
  )

  tool(
    'gh_pr_worktree_checkout',
    'Fetch a pull request head (including fork PRs via refs/pull/<number>/head) into an isolated git worktree. Requires confirm: true.',
    repoParams({
      number: { type: 'number', description: 'Pull request number.' },
      path: { type: 'string', description: 'Worktree path relative to cwd or absolute (default .worktrees/pr-<number>).' },
      cwd: { type: 'string', description: 'Repository checkout directory (defaults to session cwd).' },
      remote: { type: 'string', description: 'Git remote name (default origin).' },
      branchName: { type: 'string', description: 'Local branch name (default pr-<number>).' },
      detached: { type: 'boolean', description: 'Create a detached HEAD worktree.' },
      confirm: { type: 'boolean', description: 'Must be true to fetch and create the worktree.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('creating a PR worktree requires confirm: true')
      const prNumber = Number(args.number)
      const cwdRaw = args.cwd ? validateCwd(args.cwd) : (typeof defaultCwd === 'function' ? defaultCwd() : process.cwd())
      const cwd = cwdRaw || process.cwd()
      const requested = args.path ? String(args.path).trim() : `.worktrees/pr-${prNumber}`
      const absolute = posix.isAbsolute(requested) || win32.isAbsolute(requested)
      const targetPath = absolute ? validateCwd(requested) : validatePath(requested)
      const built = buildAction('prWorktreeCheckout', { prNumber, path: targetPath, remote: args.remote, branchName: args.branchName, detached: args.detached === true, confirm: true })
      for (const argv of built.steps) {
        const answer = await git(argv, { cwd, timeoutMs: 120000 })
        if (answer.code !== 0) throw new Error(String(answer.stderr || 'git refused the worktree step').trim())
      }
      return { ok: true, path: absolute ? targetPath : joinPath(cwd, targetPath), branch: args.detached === true ? 'HEAD' : (args.branchName || `pr-${prNumber}`), prNumber }
    },
  )

  tool(
    'gh_commit_prs',
    'List the pull requests associated with a commit, including author, state and description. Use it after finding a regression commit with bisect. Read-only.',
    repoParams({
      sha: { type: 'string', description: 'Commit SHA (7-40 hex characters).' },
      commit: { type: 'string', description: 'Alias for sha.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => findCommitPullRequests(await client(), {
      owner,
      repo,
      sha: args.sha || args.commit,
    })),
  )

  tool(
    'gh_bisect',
    'Drive a safe local git bisect session step by step: status, start (requires a clean working tree), good, bad, skip or reset. Never runs arbitrary commands.',
    {
      action: { type: 'string', description: 'status (default), start, good, bad, skip or reset.' },
      bad: { type: 'string', description: 'Bad commit/branch for start (required).' },
      good: { type: 'string', description: 'Good commit/branch for start (optional).' },
      cwd: { type: 'string', description: 'Repository checkout directory (defaults to session cwd).' },
    },
    async (args) => {
      const action = String(args.action || 'status').trim()
      const cwdRaw = args.cwd ? validateCwd(args.cwd) : (typeof defaultCwd === 'function' ? defaultCwd() : process.cwd())
      const cwd = cwdRaw || process.cwd()
      const readState = async () => {
        const log = await git(['bisect', 'log'], { cwd, timeoutMs: 30000 })
        if (log.code !== 0) return parseBisectLog('')
        const base = parseBisectLog(log.stdout)
        let range = null
        if (base.good && base.bad) {
          const count = await git(['rev-list', '--count', `${base.good}..${base.bad}`], { cwd, timeoutMs: 30000 })
          if (count.code === 0) {
            const parsed = Number.parseInt(String(count.stdout || '').trim(), 10)
            if (Number.isFinite(parsed) && parsed >= 0) range = parsed
          }
        }
        return parseBisectLog(log.stdout, { range })
      }
      if (action === 'status') return { ok: true, cwd, bisect: await readState() }
      const map = { start: 'bisectStart', good: 'bisectGood', bad: 'bisectBad', skip: 'bisectSkip', reset: 'bisectReset' }
      if (!map[action]) throw new Error('action must be one of status, start, good, bad, skip, reset')
      const built = buildAction(map[action], { bad: args.bad || args.badSha, good: args.good || args.goodSha })
      if (built.action === 'bisectStart') {
        const clean = await git(['status', '--porcelain'], { cwd, timeoutMs: 30000 })
        if (clean.code !== 0 || String(clean.stdout || '').trim()) {
          throw new Error('working tree must be clean before starting git bisect')
        }
      }
      const steps = []
      for (const argv of built.steps) {
        const answer = await git(argv, { cwd, timeoutMs: 120000 })
        steps.push({
          argv,
          code: answer.code,
          stdout: String(answer.stdout || '').slice(0, 4000),
          stderr: String(answer.stderr || '').slice(0, 4000),
        })
        if (answer.code !== 0) {
          return {
            ok: false,
            action: built.action,
            steps,
            error: String(answer.stderr || 'git refused the step').trim().slice(0, 500),
            bisect: await readState(),
          }
        }
      }
      return { ok: true, action: built.action, summary: built.summary, steps, bisect: await readState() }
    },
  )

}
