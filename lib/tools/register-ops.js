import { matrixStatus, clearMatrixCache } from './matrix.js'
import { auditOrgHygiene } from './hygiene.js'
import { listPackages, listPackageVersions, deletePackageVersion, pruneUntaggedVersions } from './packages.js'
import { listEnvironments, listDeployments, listDeploymentStatuses, createDeployment, createDeploymentStatus, getPagesStatus, getPrPreviewUrls } from './deployments.js'
import { simulateWebhook } from './webhook-sim.js'
// Workflow-run and repository-settings tool registrations.
//
// Reads are free; writes follow the plugin's model — an explicit confirm flag for the
// destructive ones, and a clear refusal where one confirmation cannot make the call safe.

import {
  listRuns,
  getRun,
  listRunJobs,
  rerunRun,
  cancelRun,
  getRunLogsUrl,
  dispatchWorkflow,
  getJobLogSummary,
  diagnoseRun,
  analyzeWorkflowHealth,
  listActionCaches,
  deleteActionCache,
} from './actions.js'
import { listRunArtifacts, downloadArtifact, deleteArtifact } from './artifacts.js'
import { auditWorkflowSecretsDrift, auditWorkflowSupplyChain } from './workflow-audit.js'
import {
  listVariables,
  setVariable,
  deleteVariable,
  listSecrets,
  setSecret,
  deleteSecret,
  listRulesets,
  getRuleset,
  applyRuleset,
  deleteRuleset,
  getBranchProtection,
  setBranchProtection,
  deleteBranchProtection,
} from './repo-settings.js'

const REPOSITORY = {
  repository: { type: 'string', description: 'Repository as "owner/repo". Omit to use the default from settings.' },
  profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
}

export function registerOpsTools({ tool, asRepo, client, liveConfig }) {
  const repoParams = (extra = {}) => ({ ...REPOSITORY, ...extra })
  const withRepo = async (args, run) => {
    const { owner, repo } = await asRepo(args, liveConfig())
    return run({ owner, repo })
  }

  const packageOwner = async (args) => {
    if (args.owner) return String(args.owner)
    const cfg = liveConfig()
    if (args.repository || cfg.defaultRepository) {
      try {
        const resolved = await asRepo({ repository: args.repository }, cfg)
        if (resolved && resolved.owner) return String(resolved.owner)
      } catch (err) { void err; /* fall back to configured owner parts */ }
    }
    if (cfg.owner) return String(cfg.owner)
    return String(cfg.defaultRepository || '').split('/')[0] || ''
  }

  // ------------------------------------------------------------- workflow audits (#182, #183)

  tool(
    'gh_workflow_secrets_audit',
    'Compare secrets.* and vars.* references in .github/workflows files with configured repository, organization and environment names. Reports missing and unused names only; never reads secret values. Read-only.',
    repoParams({
      ref: { type: 'string', description: 'Branch, tag or commit to inspect; defaults to HEAD.' },
      environments: { type: 'array', items: { type: 'string' }, description: 'Additional environments to check besides those found in workflow jobs.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => auditWorkflowSecretsDrift(await client(), {
      owner,
      repo,
      ref: args.ref,
      environments: args.environments,
    })),
  )

  tool(
    'gh_workflow_supply_chain_audit',
    'Audit .github/workflows actions for mutable branch/tag references, redundant permissions: write-all or missing top-level permissions, and outdated runtime majors. With resolveShas: true resolves tag commits with deduplication. Read-only.',
    repoParams({
      ref: { type: 'string', description: 'Branch, tag or commit to inspect; defaults to HEAD.' },
      resolveShas: { type: 'boolean', description: 'Resolve current commit SHAs for tag-pinned actions and return replacement snippets.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => auditWorkflowSupplyChain(await client(), {
      owner,
      repo,
      ref: args.ref,
      resolveShas: args.resolveShas === true,
    })),
  )

  // ------------------------------------------------------------- workflow runs

  tool(
    'gh_run_list',
    'List GitHub Actions workflow runs of a repository, newest first, optionally filtered by branch, workflow file or status. Read-only.',
    repoParams({
      branch: { type: 'string', description: 'Filter by head branch.' },
      workflow: { type: 'string', description: 'Workflow file name or id, e.g. "ci.yml".' },
      status: { type: 'string', description: 'Filter by status or conclusion, e.g. completed, failure, in_progress.' },
      limit: { type: 'number', description: 'How many runs to return (max 100, default 20).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => listRuns(await client(), {
      owner, repo, branch: args.branch, workflow: args.workflow, status: args.status, limit: args.limit,
    })),
  )

  tool(
    'gh_run_view',
    'Read one GitHub Actions run: workflow, event, branch, status, conclusion and URL. Read-only.',
    repoParams({ runId: { type: 'number', description: 'Run id from gh_run_list.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => getRun(await client(), { owner, repo, runId: args.runId })),
  )

  tool(
    'gh_run_jobs',
    'List the jobs of a run with their steps and the steps that failed. Read-only, and usually enough to understand a failure without downloading logs.',
    repoParams({ runId: { type: 'number', description: 'Run id.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => listRunJobs(await client(), { owner, repo, runId: args.runId })),
  )

  tool(
    'gh_run_rerun',
    'Re-run a workflow run, or only its failed jobs (failedOnly: true).',
    repoParams({
      runId: { type: 'number', description: 'Run id.' },
      failedOnly: { type: 'boolean', description: 'Re-run only the failed jobs.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => rerunRun(await client(), {
      owner, repo, runId: args.runId, failedOnly: args.failedOnly,
    })),
  )

  tool(
    'gh_run_cancel',
    'Cancel an in-progress workflow run. Requires confirm: true.',
    repoParams({
      runId: { type: 'number', description: 'Run id.' },
      confirm: { type: 'boolean', description: 'Must be true to actually cancel.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to cancel a run without confirm: true')
      return withRepo(args, async ({ owner, repo }) => cancelRun(await client(), { owner, repo, runId: args.runId }))
    },
  )

  tool(
    'gh_run_logs',
    'Return the download URL of a run logs archive. GitHub answers with a redirect to a zip, so the archive is not pulled into the conversation: the URL needs the same token and is short-lived.',
    repoParams({ runId: { type: 'number', description: 'Run id.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => getRunLogsUrl(await client(), { owner, repo, runId: args.runId })),
  )

  tool(
    'gh_run_failure_inspector',
    'Inspect failed jobs and steps in a GitHub Actions workflow run, downloading only the relevant job log text, stripping ANSI escapes, redacting tokens, and returning the diagnostic error lines without downloading full zip archives. Read-only.',
    repoParams({
      runId: { type: 'number', description: 'Workflow run id (e.g. from gh_run_list).' },
      jobId: { type: 'number', description: 'Specific job id to inspect (optional, defaults to first failed job).' },
      maxLines: { type: 'number', description: 'Maximum log lines to return (default 100, max 250).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => getJobLogSummary(await client(), {
      owner, repo, runId: args.runId, jobId: args.jobId, maxLines: args.maxLines,
    })),
  )

  tool(
    'gh_run_dispatch',
    'Trigger a workflow_dispatch event for a GitHub Actions workflow with inputs. Requires confirm: true.',
    repoParams({
      workflow: { type: 'string', description: 'Workflow file name (e.g. "ci.yml") or numeric ID.' },
      ref: { type: 'string', description: 'Branch or tag ref (e.g. "main").' },
      inputs: { type: 'object', additionalProperties: true, description: 'Input values configured in the workflow.' },
      confirm: { type: 'boolean', description: 'Must be true to dispatch.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('dispatching a workflow run requires confirm: true')
      return withRepo(args, async ({ owner, repo }) => dispatchWorkflow(await client(), {
        owner, repo, workflow: args.workflow, ref: args.ref, inputs: args.inputs,
      }))
    },
  )

  tool(
    'gh_run_log_summary',
    'Get a compact summary of failed step logs for a run or job (cleans ANSI codes, strips tokens, returns last lines). Read-only.',
    repoParams({
      runId: { type: 'number', description: 'Run ID (if jobId omitted, inspects failed jobs in the run).' },
      jobId: { type: 'number', description: 'Direct Job ID.' },
      maxLines: { type: 'number', description: 'Maximum log lines to return (default 100, max 250).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => getJobLogSummary(await client(), {
      owner, repo, runId: args.runId, jobId: args.jobId, maxLines: args.maxLines,
    })),
  )

  tool(
    'gh_run_diagnose',
    'Diagnose a GitHub Actions workflow run failure: parses the job log into folded steps, identifies the failing step, strips ANSI codes, and extracts error highlights and root causes. Read-only.',
    repoParams({
      runId: { type: 'number', description: 'Workflow run id (e.g. from gh_run_list).' },
      jobId: { type: 'number', description: 'Specific job id to inspect (optional, defaults to first failed job).' },
      maxLines: { type: 'number', description: 'Maximum log lines to return for the failed step (default 150, max 500).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => diagnoseRun(await client(), {
      owner, repo, runId: args.runId, jobId: args.jobId, maxLines: args.maxLines,
    })),
  )

  tool(
    'gh_actions_health',
    'Analyze GitHub Actions workflow health: success rate, flaky commits/branches, duration percentiles and trend, top failing workflows/jobs. Read-only.',
    repoParams({
      workflow: { type: 'string', description: 'Workflow file name or id.' },
      branch: { type: 'string', description: 'Filter by branch.' },
      windowRuns: { type: 'number', description: 'Recent completed runs to analyze (default 30, max 100).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => analyzeWorkflowHealth(await client(), {
      owner, repo, workflow: args.workflow, branch: args.branch, windowRuns: args.windowRuns,
    })),
  )

  tool(
    'gh_actions_caches',
    'List GitHub Actions caches with usage summary (total size and active count). Read-only.',
    repoParams({
      key: { type: 'string', description: 'Filter by cache key.' },
      ref: { type: 'string', description: 'Filter by git ref.' },
      sort: { type: 'string', description: 'Sort: last_accessed_at (default), created_at, size_in_bytes.' },
      limit: { type: 'number', description: 'Max caches (default 50, max 100).' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => listActionCaches(await client(), {
      owner, repo, key: args.key, ref: args.ref, sort: args.sort, limit: args.limit,
    })),
  )

  tool(
    'gh_actions_cache_delete',
    'Delete GitHub Actions cache by cacheId or key (with optional ref). Requires confirm: true.',
    repoParams({
      cacheId: { type: 'number', description: 'Cache id from gh_actions_caches.' },
      key: { type: 'string', description: 'Cache key when cacheId is omitted.' },
      ref: { type: 'string', description: 'Ref filter for key deletion.' },
      confirm: { type: 'boolean', description: 'Must be true to delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('deleting an Actions cache requires confirm: true')
      return withRepo(args, async ({ owner, repo }) => deleteActionCache(await client(), {
        owner, repo, cacheId: args.cacheId, key: args.key, ref: args.ref, confirm: true,
      }))
    },
  )

  tool(
    'gh_package_list',
    'List GitHub Packages for an owner (organization or user), e.g. container images in GHCR. Auto-falls back from orgs to users on 404. Read-only.',
    {
      owner: { type: 'string', description: 'Organization or user name. Defaults to the default repository owner.' },
      repository: { type: 'string', description: 'Optional repository to derive owner when owner is omitted.' },
      ownerType: { type: 'string', description: 'auto (default), org or user.' },
      packageType: { type: 'string', description: 'container (default), docker, npm, rubygems, maven, nuget.' },
      limit: { type: 'number', description: 'Max packages (default 30, max 100).' },
    },
    async (args) => listPackages(await client(), {
      owner: await packageOwner(args), ownerType: args.ownerType, packageType: args.packageType, limit: args.limit,
    }),
  )

  tool(
    'gh_package_versions',
    'List versions of a GitHub Package: container tags, created date and untagged flag. Read-only.',
    {
      owner: { type: 'string', description: 'Organization or user name.' },
      repository: { type: 'string', description: 'Optional repository to derive owner when owner is omitted.' },
      ownerType: { type: 'string', description: 'auto (default), org or user.' },
      packageType: { type: 'string', description: 'container (default), docker, npm, rubygems, maven, nuget.' },
      packageName: { type: 'string', description: 'Package name.' },
      limit: { type: 'number', description: 'Max versions (default 50, max 100).' },
    },
    async (args) => listPackageVersions(await client(), {
      owner: await packageOwner(args), ownerType: args.ownerType,
      packageType: args.packageType, packageName: args.packageName, limit: args.limit,
    }),
  )

  tool(
    'gh_package_version_delete',
    'Delete a GitHub Package version by id. Requires confirm: true; token needs delete:packages.',
    {
      owner: { type: 'string', description: 'Organization or user name.' },
      repository: { type: 'string', description: 'Optional repository to derive owner when owner is omitted.' },
      ownerType: { type: 'string', description: 'auto (default), org or user.' },
      packageType: { type: 'string', description: 'container (default), docker, npm, rubygems, maven, nuget.' },
      packageName: { type: 'string', description: 'Package name.' },
      versionId: { type: 'number', description: 'Version id from gh_package_versions.' },
      confirm: { type: 'boolean', description: 'Must be true to delete.' },
    },
    async (args) => {
      if (args.confirm !== true) throw new Error('deleting a package version requires confirm: true')
      return deletePackageVersion(await client(), {
        owner: await packageOwner(args), ownerType: args.ownerType,
        packageType: args.packageType, packageName: args.packageName,
        versionId: args.versionId, confirm: true,
      })
    },
  )

  tool(
    'gh_package_prune_untagged',
    'Dry-run (default) or delete untagged container versions older than N days. dryRun defaults to true; deletion requires dryRun: false and confirm: true. Tagged versions are never deleted.',
    {
      owner: { type: 'string', description: 'Organization or user name.' },
      repository: { type: 'string', description: 'Optional repository to derive owner when owner is omitted.' },
      ownerType: { type: 'string', description: 'auto (default), org or user.' },
      packageType: { type: 'string', description: 'container (default), docker, npm, rubygems, maven, nuget.' },
      packageName: { type: 'string', description: 'Package name.' },
      olderThanDays: { type: 'number', description: 'Age threshold in days (default 30).' },
      dryRun: { type: 'boolean', description: 'Default true: only return candidates without deleting.' },
      confirm: { type: 'boolean', description: 'Must be true when dryRun is false to actually delete.' },
    },
    async (args) => pruneUntaggedVersions(await client(), {
      owner: await packageOwner(args), ownerType: args.ownerType,
      packageType: args.packageType, packageName: args.packageName,
      olderThanDays: args.olderThanDays, dryRun: args.dryRun !== false, confirm: args.confirm === true,
    }),
  )

  tool(
    'gh_hygiene_audit',
    'Cross-repository hygiene and drift audit: branch protection/rulesets, community files, stale branches, old draft releases and security features. Gracefully marks unavailable checks as unknown. Read-only.',
    {
      org: { type: 'string', description: 'Organization or user login.' },
      repository: { type: 'string', description: 'Optional repository to derive the owner when org is omitted.' },
      limit: { type: 'number', description: 'Max repositories (default 30, max 100).' },
      staleBranchDays: { type: 'number', description: 'Stale branch threshold in days (default 30).' },
      checks: { type: 'string', description: 'Optional comma-separated checks: branchProtection,communityFiles,staleBranches,draftReleases,securityFeatures.' },
    },
    async (args) => {
      let org = args.org
      if (!org) {
        const resolved = await asRepo({ repository: args.repository }, liveConfig())
        org = resolved.owner || liveConfig().owner
      }
      const checks = args.checks ? String(args.checks).split(',').map((s) => s.trim()).filter(Boolean) : undefined
      return auditOrgHygiene(await client(), {
        org, limit: args.limit, staleBranchDays: args.staleBranchDays, checks,
      })
    },
  )

  // ---------------------------------------------------------------- variables

  tool(
    'gh_variable_list',
    'List Actions variables of a repository (or of one environment). Values are shown; they are not secret material.',
    repoParams({ environment: { type: 'string', description: 'Environment name, when the variable lives there.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => listVariables(await client(), {
      owner, repo, environment: args.environment,
    })),
  )

  tool(
    'gh_variable_set',
    'Create or update an Actions variable (the tool decides between create and update).',
    repoParams({
      name: { type: 'string', description: 'Variable name.' },
      value: { type: 'string', description: 'Variable value (not secret).' },
      environment: { type: 'string', description: 'Environment name, when the variable lives there.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => setVariable(await client(), {
      owner, repo, name: args.name, value: args.value, environment: args.environment,
    })),
  )

  tool(
    'gh_variable_delete',
    'Delete an Actions variable. Requires confirm: true.',
    repoParams({
      name: { type: 'string', description: 'Variable name.' },
      environment: { type: 'string', description: 'Environment name, when the variable lives there.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a variable without confirm: true')
      return withRepo(args, async ({ owner, repo }) => deleteVariable(await client(), {
        owner, repo, name: args.name, environment: args.environment,
      }))
    },
  )

  // ------------------------------------------------------------------ secrets

  tool(
    'gh_secret_list',
    'List Actions secrets of a repository (or of one environment): names and update times. GitHub never returns the values.',
    repoParams({ environment: { type: 'string', description: 'Environment name, when the secret lives there.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => listSecrets(await client(), {
      owner, repo, environment: args.environment,
    })),
  )

  tool(
    'gh_secret_set',
    'Create or update an Actions secret. The value is encrypted with GitHub sealed-box encryption, which needs the optional "tweetnacl" package; without it the tool explains what to install instead of writing a broken value.',
    repoParams({
      name: { type: 'string', description: 'Secret name.' },
      value: { type: 'string', description: 'Secret value; it is never echoed back.' },
      environment: { type: 'string', description: 'Environment name, when the secret lives there.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => setSecret(await client(), {
      owner, repo, name: args.name, value: args.value, environment: args.environment,
    })),
  )

  tool(
    'gh_secret_delete',
    'Delete an Actions secret. Requires confirm: true.',
    repoParams({
      name: { type: 'string', description: 'Secret name.' },
      environment: { type: 'string', description: 'Environment name, when the secret lives there.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a secret without confirm: true')
      return withRepo(args, async ({ owner, repo }) => deleteSecret(await client(), {
        owner, repo, name: args.name, environment: args.environment,
      }))
    },
  )

  // ------------------------------------------------------------------ rulesets

  tool(
    'gh_ruleset_list',
    'List repository rulesets with their target and enforcement level. Read-only.',
    repoParams(),
    async (args) => withRepo(args, async ({ owner, repo }) => listRulesets(await client(), { owner, repo })),
  )

  tool(
    'gh_ruleset_view',
    'Read one ruleset in full: conditions, rules and enforcement. Read-only.',
    repoParams({ rulesetId: { type: 'number', description: 'Ruleset id from gh_ruleset_list.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => getRuleset(await client(), { owner, repo, rulesetId: args.rulesetId })),
  )

  tool(
    'gh_ruleset_apply',
    'Create a ruleset, or update it when rulesetId is given. Defaults target the default branch with active enforcement.',
    repoParams({
      rulesetId: { type: 'number', description: 'Update this ruleset instead of creating one.' },
      name: { type: 'string', description: 'Ruleset name (required when creating).' },
      target: { type: 'string', description: 'branch (default) or tag.' },
      enforcement: { type: 'string', description: 'active (default), evaluate or disabled.' },
      conditions: { type: 'object', additionalProperties: true, description: 'Ruleset conditions, e.g. { ref_name: { include: ["refs/heads/main"], exclude: [] } }.' },
      rules: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'Ruleset rules, e.g. [{ type: "deletion" }].' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => applyRuleset(await client(), {
      owner, repo,
      rulesetId: args.rulesetId,
      name: args.name,
      target: args.target,
      enforcement: args.enforcement,
      conditions: args.conditions,
      rules: args.rules,
    })),
  )

  tool(
    'gh_ruleset_delete',
    'Delete a ruleset. Requires confirm: true.',
    repoParams({
      rulesetId: { type: 'number', description: 'Ruleset id.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a ruleset without confirm: true')
      return withRepo(args, async ({ owner, repo }) => deleteRuleset(await client(), { owner, repo, rulesetId: args.rulesetId }))
    },
  )

  // -------------------------------------------------------- branch protection

  tool(
    'gh_branch_protection_get',
    'Read classic branch protection of a branch: required reviews, status checks, admin enforcement and force-push/deletion flags. Read-only.',
    repoParams({ branch: { type: 'string', description: 'Branch name, e.g. main.' } }),
    async (args) => withRepo(args, async ({ owner, repo }) => getBranchProtection(await client(), {
      owner, repo, branch: args.branch,
    })),
  )

  tool(
    'gh_branch_protection_set',
    'Apply classic branch protection: required approving reviews, strict status checks with contexts, admin enforcement, force-push and deletion flags. This replaces the whole protection object for the branch.',
    repoParams({
      branch: { type: 'string', description: 'Branch name.' },
      approvals: { type: 'number', description: 'Required approving reviews (0 disables the review requirement).' },
      dismissStale: { type: 'boolean', description: 'Dismiss stale approvals on new commits (default true).' },
      strict: { type: 'boolean', description: 'Require branches to be up to date (default true).' },
      contexts: { type: 'array', items: { type: 'string' }, description: 'Required status check contexts.' },
      enforceAdmins: { type: 'boolean', description: 'Apply the rules to admins too.' },
      allowForcePushes: { type: 'boolean', description: 'Allow force pushes.' },
      allowDeletions: { type: 'boolean', description: 'Allow branch deletion.' },
    }),
    async (args) => withRepo(args, async ({ owner, repo }) => setBranchProtection(await client(), {
      owner, repo,
      branch: args.branch,
      approvals: args.approvals,
      dismissStale: args.dismissStale,
      strict: args.strict,
      contexts: args.contexts,
      enforceAdmins: args.enforceAdmins,
      allowForcePushes: args.allowForcePushes,
      allowDeletions: args.allowDeletions,
    })),
  )

  tool(
    'gh_branch_protection_delete',
    'Remove classic branch protection from a branch. Requires confirm: true.',
    repoParams({
      branch: { type: 'string', description: 'Branch name.' },
      confirm: { type: 'boolean', description: 'Must be true to actually remove protection.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to remove branch protection without confirm: true')
      return withRepo(args, async ({ owner, repo }) => deleteBranchProtection(await client(), { owner, repo, branch: args.branch }))
    },
  )

  // -------------------------------------------------------- matrix status

  tool(
    'gh_matrix_status',
    'Get organization repositories status matrix: latest release/tag, npm version, CI status and open issues. Read-only.',
    {
      org: { type: 'string', description: 'Organization or user name. Omit to infer from settings or current account.' },
      limit: { type: 'number', description: 'Max repositories to inspect (default 30, max 100).' },
      includeNpm: { type: 'boolean', description: 'Query npm registry for published version (default true).' },
      includeCi: { type: 'boolean', description: 'Query GitHub Actions for latest workflow run status (default true).' },
      includeReleases: { type: 'boolean', description: 'Query latest release or tag (default true).' },
      cacheTtlMs: { type: 'number', description: 'Cache TTL in milliseconds (default 60000).' },
      refresh: { type: 'boolean', description: 'Drop the cached matrix before querying (default false).' },
    },
    async (args) => {
      const cfg = typeof liveConfig === 'function' ? liveConfig() : {}
      const targetOrg = args.org || cfg.owner || ''
      if (args.refresh === true) clearMatrixCache()
      return matrixStatus(await client(), {
        org: targetOrg,
        limit: args.limit,
        includeNpm: args.includeNpm !== false,
        includeCi: args.includeCi !== false,
        includeReleases: args.includeReleases !== false,
        cacheTtlMs: args.cacheTtlMs,
      })
    },
  )

  // ------------------------------------------------------------------------ environments & deployments (#122)

  tool(
    'gh_environment_list',
    'List deployment environments configured for a repository, including protection rules and wait timers. Read-only.',
    repoParams({
      limit: { type: 'number', description: 'Maximum environments to return (default 30, max 100).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listEnvironments(await client(), { owner, repo, limit: args.limit })
    },
  )

  tool(
    'gh_deployment_list',
    'List deployments for a repository with optional filtering by environment, ref, sha or task. Read-only.',
    repoParams({
      environment: { type: 'string', description: 'Filter by environment name (e.g. "production", "staging").' },
      ref: { type: 'string', description: 'Filter by git ref or branch name.' },
      sha: { type: 'string', description: 'Filter by commit SHA.' },
      task: { type: 'string', description: 'Filter by task name (e.g. "deploy").' },
      limit: { type: 'number', description: 'Maximum deployments to return (default 30, max 100).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listDeployments(await client(), {
        owner,
        repo,
        environment: args.environment,
        ref: args.ref,
        sha: args.sha,
        task: args.task,
        limit: args.limit,
      })
    },
  )

  tool(
    'gh_deployment_status_list',
    'List statuses of one deployment (queued, in_progress, success, failure, ...). Read-only.',
    repoParams({
      deploymentId: { type: 'number', description: 'The numeric deployment ID.' },
      limit: { type: 'number', description: 'Maximum statuses to return (default 30, max 100).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listDeploymentStatuses(await client(), { owner, repo, deploymentId: args.deploymentId, limit: args.limit })
    },
  )

  tool(
    'gh_deployment_create',
    'Create a new deployment for a ref (branch, tag or commit SHA).',
    repoParams({
      ref: { type: 'string', description: 'Git ref to deploy (branch name, tag, or commit SHA). Required.' },
      environment: { type: 'string', description: 'Target environment name (default "production").' },
      task: { type: 'string', description: 'Deployment task (default "deploy").' },
      description: { type: 'string', description: 'Optional human-readable description.' },
      autoMerge: { type: 'boolean', description: 'Whether to auto-merge default branch into ref (default false).' },
      requiredContexts: {
        type: 'array',
        items: { type: 'string' },
        description: 'Status check contexts required to pass before deploying (default empty []).'
      },
      productionEnvironment: { type: 'boolean', description: 'Whether this environment is a production environment.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createDeployment(await client(), {
        owner,
        repo,
        ref: args.ref,
        environment: args.environment || 'production',
        task: args.task || 'deploy',
        description: args.description,
        autoMerge: Boolean(args.autoMerge),
        requiredContexts: args.requiredContexts || [],
        productionEnvironment: args.productionEnvironment,
      })
    },
  )

  tool(
    'gh_deployment_status_create',
    'Create a status for an existing deployment (e.g. "in_progress", "success", "failure", "error").',
    repoParams({
      deploymentId: { type: 'number', description: 'The numeric ID of the deployment. Required.' },
      state: {
        type: 'string',
        description: 'State of the deployment: "error", "failure", "in_progress", "queued", "pending", "success". Required.'
      },
      description: { type: 'string', description: 'Short description of the status.' },
      logUrl: { type: 'string', description: 'URL of the deployment logs.' },
      environmentUrl: { type: 'string', description: 'URL for accessing the deployed environment.' },
      autoInactive: { type: 'boolean', description: 'Add inactive state to previous non-transient, non-production deployments (default true).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createDeploymentStatus(await client(), {
        owner,
        repo,
        deploymentId: args.deploymentId,
        state: args.state,
        description: args.description,
        logUrl: args.logUrl,
        environmentUrl: args.environmentUrl,
        autoInactive: args.autoInactive !== false,
      })
    },
  )

  tool(
    'gh_pages_status',
    'Inspect GitHub Pages status: enabled flag, URL, custom domain, HTTPS enforcement, build type, source branch/path and latest build. 404/403 degrade to enabled: false. Read-only.',
    repoParams(),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getPagesStatus(await client(), { owner, repo })
    },
  )

  tool(
    'gh_pr_previews',
    'List preview deployments for a commit SHA with their latest state and safe http/https environment URLs (unsafe schemes are dropped). Read-only.',
    repoParams({
      sha: { type: 'string', description: 'Commit SHA (head.sha of a pull request).' },
      limit: { type: 'number', description: 'How many deployments to inspect (1-30, default 10).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getPrPreviewUrls(await client(), { owner, repo, sha: args.sha, limit: args.limit })
    },
  )

  // ------------------------------------------------------------------------ webhook simulator (#125)

  tool(
    'gh_webhook_simulate',
    'Simulate a canonical GitHub webhook event (issues, pull_request, workflow_run, release, deployment, push). Emits to local SSE bus and optionally delivers to an http(s) targetUrl (requires confirm: true).',
    repoParams({
      event: {
        type: 'string',
        description: 'Event name: "issues", "pull_request", "workflow_run", "release", "deployment", "deployment_status", "push". Default "issues".'
      },
      action: { type: 'string', description: 'Action for event (e.g. "opened", "closed", "completed", "published"). Default "opened".' },
      data: { type: 'object', additionalProperties: true, description: 'Optional custom payload properties to merge into canonical payload.' },
      broadcast: { type: 'boolean', description: 'Whether to broadcast to local SSE event manager (default true).' },
      targetUrl: { type: 'string', description: 'Optional webhook receiver endpoint URL (http/https, no credentials) to deliver payload via HTTP POST.' },
      confirm: { type: 'boolean', description: 'Must be true when targetUrl is set.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return simulateWebhook({
        owner,
        repo,
        event: args.event || 'issues',
        action: args.action || 'opened',
        data: args.data || {},
        broadcast: args.broadcast !== false,
        confirm: args.confirm === true,
        targetUrl: args.targetUrl,
      })
    },
  )

  // ------------------------------------------------------------------------ run artifacts (#173)

  tool(
    'gh_artifact_list',
    'List artifacts of a workflow run with size, expiry and archive URL. Read-only.',
    repoParams({
      runId: { type: 'number', description: 'Workflow run ID.' },
      limit: { type: 'number', description: 'Maximum artifacts to return (1-100, default 30).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listRunArtifacts(await client(), { owner, repo, runId: args.runId, limit: args.limit })
    },
  )

  tool(
    'gh_artifact_download',
    'Download a workflow artifact zip into an absolute local directory. Enforces maxBytes before download and never sends the GitHub token to redirect hosts. Requires confirm: true.',
    repoParams({
      artifactId: { type: 'number', description: 'Artifact ID.' },
      destDir: { type: 'string', description: 'Absolute destination directory.' },
      maxBytes: { type: 'number', description: 'Maximum allowed artifact size in bytes (default 50 MB).' },
      confirm: { type: 'boolean', description: 'Must be true to download.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('downloading an artifact requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return downloadArtifact(await client(), {
        owner, repo,
        artifactId: args.artifactId,
        destDir: args.destDir,
        maxBytes: args.maxBytes,
        confirm: true,
      })
    },
  )

  tool(
    'gh_artifact_delete',
    'Delete a workflow artifact by ID. Requires confirm: true.',
    repoParams({
      artifactId: { type: 'number', description: 'Artifact ID.' },
      confirm: { type: 'boolean', description: 'Must be true to delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('deleting an artifact requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteArtifact(await client(), { owner, repo, artifactId: args.artifactId, confirm: true })
    },
  )
}
