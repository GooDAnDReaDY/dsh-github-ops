// Tool presentation: what the human sees instead of a JSON blob.
//
// `presentCall` renders the pending card before a tool runs, `presentResult` the completed
// one. Both are pure: they take the arguments and the tool result and return a card, which
// keeps them testable and cheap. A missing presentation simply falls back to the default
// renderer, so an unlisted tool is never broken.

const text = (title, body) => ({
  card: 'generic',
  title,
  content: [{ type: 'text', text: body }],
})

const pending = (title, rawInput) => ({ card: 'generic', title, rawInput })

/** Reduce an arbitrary argument set to the fields a pending card should show. */
function pick(args, keys) {
  const out = {}
  for (const key of keys) if (args && args[key] !== undefined) out[key] = args[key]
  return out
}

function failure(title, result) {
  if (!result || result.ok !== false) return null
  return text(title, String(result.error || 'unknown error'))
}

function repoOf(args) {
  return args && args.repository ? String(args.repository) : 'the default repository'
}

const PRESENTATIONS = {
  gh_repo: {
    call: (args) => pending(`Read repository ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Repository not read', r)
      || text(r.data.fullName, `${r.data.description || '(no description)'}\n${r.data.private ? 'private' : 'public'} · ${r.data.defaultBranch} · ★${r.data.stars} · topics: ${r.data.topics.join(', ') || 'none'}`),
  },
  gh_file: {
    call: (args) => pending(`Read ${args.path || 'a file'}`, pick(args, ['repository', 'path', 'ref'])),
    result: (_args, r) => failure('File not read', r)
      || text(r.data.path, r.data.kind === 'directory'
        ? `${r.data.entries.length} entries: ${r.data.entries.slice(0, 12).map((e) => e.name).join(', ')}`
        : `${r.data.size} bytes · sha ${String(r.data.sha || '').slice(0, 7)}${r.data.truncated ? ' · truncated' : ''}`),
  },
  gh_repo_search: {
    call: (args) => pending(`Search repositories: ${args.query}`, pick(args, ['query'])),
    result: (_args, r) => failure('Search failed', r)
      || text(`${r.data.total} repositories`, r.data.repos.slice(0, 10).map((x) => `${x.fullName} ★${x.stars} — ${x.description || ''}`).join('\n')),
  },
  gh_release_list: {
    call: (args) => pending(`List releases of ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Releases not listed', r)
      || text(`${r.data.count} releases`, r.data.releases.map((x) => `${x.tag}${x.draft ? ' (draft)' : ''}${x.prerelease ? ' (pre)' : ''} — ${x.name}`).join('\n')),
  },
  gh_release_view: {
    call: (args) => pending(`Read release ${args.tag}`, pick(args, ['repository', 'tag'])),
    result: (_args, r) => failure('Release not read', r)
      || text(`Release ${r.data.tag}`, `${r.data.name}\n${r.data.draft ? 'draft · ' : ''}${r.data.assets.length} assets\n${r.data.url}`),
  },
  gh_release_create: {
    call: (args) => pending(`Create release ${args.tag}`, pick(args, ['repository', 'tag', 'name', 'draft', 'prerelease', 'target'])),
    result: (_args, r) => failure('Release not created', r)
      || text(`Created release ${r.data.tag}`, `${r.data.url}${r.data.draft ? '\n(draft)' : ''}`),
  },
  gh_release_edit: {
    call: (args) => pending(`Edit release ${args.tag || args.releaseId}`, pick(args, ['repository', 'tag', 'releaseId', 'name', 'makeLatest'])),
    result: (_args, r) => failure('Release not edited', r)
      || text(`Updated release ${r.data.tag}`, `name: ${r.data.name}\nlatest: ${r.data.draft ? 'no (draft)' : 'see the repository page'}\n${r.data.url}`),
  },
  gh_release_delete: {
    call: (args) => pending(`Delete release ${args.tag || args.releaseId}`, pick(args, ['repository', 'tag', 'releaseId'])),
    result: (_args, r) => failure('Release not deleted', r) || text(`Deleted release ${r.data.id}`, `tag ${r.data.tag || '(by id)'} — the git tag itself was not touched`),
  },
  gh_tag_list: {
    call: (args) => pending(`List tags of ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Tags not listed', r)
      || text(`${r.data.count} tags`, r.data.tags.map((t) => `${t.name} ${String(t.sha).slice(0, 7)}`).join('\n')),
  },
  gh_tag_create: {
    call: (args) => pending(`Create tag ${args.tag}`, pick(args, ['repository', 'tag', 'sha', 'message'])),
    result: (_args, r) => failure('Tag not created', r)
      || text(`Created tag ${r.data.name}`, `${r.data.annotated ? 'annotated' : 'lightweight'} → ${String(r.data.target).slice(0, 7)}`),
  },
  gh_tag_delete: {
    call: (args) => pending(`Delete tag ${args.tag}`, pick(args, ['repository', 'tag'])),
    result: (_args, r) => failure('Tag not deleted', r) || text(`Deleted tag ${r.data.tag}`, 'the tag is gone from the remote'),
  },
  gh_issue: {
    call: (args) => pending(`${args.action === 'get' || args.action === 'comments' ? 'Read' : 'List'} issues of ${repoOf(args)}`, pick(args, ['repository', 'action', 'number', 'state', 'kind'])),
    result: (_args, r) => {
      const bad = failure('Issues not read', r)
      if (bad) return bad
      const data = r.data
      if (data.comments) return text(`Issue #${data.number}: ${data.comments.length} comments`, data.comments.map((c) => `${c.author}: ${String(c.body).slice(0, 120)}`).join('\n'))
      if (data.number) return text(`Issue #${data.number} (${data.state})`, `${data.title}\n${data.url}`)
      return text(`${data.count} items`, (data.issues || []).map((i) => `#${i.number} [${i.kind}] ${i.title}`).join('\n'))
    },
  },
  issue_open: {
    call: (args) => pending(`Open issue: ${args.title}`, pick(args, ['repository', 'title', 'labels'])),
    result: (_args, r) => failure('Issue not opened', r) || text(`Opened issue #${r.data.number}`, `${r.data.title}\n${r.data.url}`),
  },
  issue_comment: {
    call: (args) => pending(`Comment on #${args.number}`, pick(args, ['repository', 'number'])),
    result: (_args, r) => failure('Comment not posted', r) || text(`Commented on #${_args?.number || (r.data && r.data.id) || ''}`, `comment id ${r.data.id}`),
  },
  issue_close: {
    call: (args) => pending(`Close #${args.number}`, pick(args, ['repository', 'number', 'stateReason'])),
    result: (_args, r) => failure('Issue not closed', r) || text(`Closed #${r.data.number}`, `state ${r.data.state}${r.data.stateReason ? ` (${r.data.stateReason})` : ''}`),
  },
  gh_search: {
    call: (args) => pending(`Search issues: ${args.query}`, pick(args, ['query'])),
    result: (_args, r) => failure('Search failed', r)
      || text(`${r.data.total} results`, r.data.issues.slice(0, 10).map((i) => `${i.repository ? i.repository + ' ' : ''}#${i.number} ${i.title}`).join('\n')),
  },
  pr_create: {
    call: (args) => pending(`Create pull request: ${args.title}`, pick(args, ['repository', 'title', 'head', 'base', 'draft'])),
    result: (_args, r) => failure('Pull request not created', r)
      || text(`Created pull request #${r.data.number}`, `${r.data.url}\n${r.data.base} ← ${r.data.head}${r.data.draft ? ' (draft)' : ''}`),
  },
  gh_artifact_list: {
    call: (args) => pending(`Artifacts of run #${args.runId}`, pick(args, ['repository', 'runId', 'limit'])),
    result: (_args, r) => failure('Artifacts not listed', r)
      || text(`${r.data.count} artifacts`, (r.data.artifacts || []).slice(0, 15).map((a) => `#${a.id} ${a.name} — ${a.sizeInBytes} B${a.expired ? ' · expired' : ''}`).join('\n') || 'no artifacts'),
  },
  gh_artifact_download: {
    call: (args) => pending(`Download artifact #${args.artifactId}`, pick(args, ['repository', 'artifactId', 'destDir', 'maxBytes'])),
    result: (_args, r) => failure('Artifact not downloaded', r)
      || text(`Artifact #${r.data.artifactId} downloaded`, `${r.data.path}\n${r.data.sizeInBytes} bytes`),
  },
  gh_artifact_delete: {
    call: (args) => pending(`Delete artifact #${args.artifactId}`, pick(args, ['repository', 'artifactId'])),
    result: (_args, r) => failure('Artifact not deleted', r)
      || text(`Deleted artifact #${r.data.artifactId}`, r.data.deleted ? 'artifact removed' : ''),
  },
  gh_release_checksums: {
    call: (args) => pending(`Upload SHA256SUMS.txt to release #${args.releaseId}`, pick(args, ['repository', 'releaseId', 'files'])),
    result: (_args, r) => failure('Checksums not uploaded', r)
      || text(`Uploaded ${r.data.checksumFile || 'SHA256SUMS.txt'}`, `${r.data.count} file(s)${r.data.url ? `\n${r.data.url}` : ''}`),
  },
  gh_repo_sbom: {
    call: (args) => pending(`SBOM of ${repoOf(args)}`, pick(args, ['repository', 'saveTo'])),
    result: (_args, r) => failure('SBOM not read', r)
      || (r.data.available === false
        ? text('SBOM unavailable', String(r.data.reason || 'Dependency Graph is disabled'))
        : text(`${r.data.format || 'SPDX'} SBOM`, `${r.data.packageCount} packages\nlicenses: ${Object.keys(r.data.licenses || {}).length}${r.data.savedTo ? `\nsaved: ${r.data.savedTo}` : ''}`)),
  },
  gh_attestations_list: {
    call: (args) => pending(`Attestations for ${args.subjectDigest}`, pick(args, ['repository', 'subjectDigest'])),
    result: (_args, r) => failure('Attestations not listed', r)
      || (r.data.available === false
        ? text('No attestations', String(r.data.reason || ''))
        : text(`${r.data.count} attestations`, (r.data.attestations || []).slice(0, 10).map((a) => `${a.predicateType || 'unknown'} · ${a.verified ? 'verified' : 'unverified'}`).join('\n'))),
  },
  gh_codeowners_check: {
    call: (args) => pending(`CODEOWNERS check for ${repoOf(args)}`, pick(args, ['repository', 'number', 'files'])),
    result: (_args, r) => failure('CODEOWNERS check failed', r)
      || text(r.data.available ? `CODEOWNERS: ${r.data.sourcePath}` : 'CODEOWNERS not found', [
        `required owners: ${(r.data.requiredOwners || []).join(', ') || 'none'}`,
        `suggested reviewers: ${(r.data.suggestedReviewers || []).slice(0, 8).join(', ') || 'none'}`,
        `unowned files: ${(r.data.unownedFiles || []).length}`,
      ].join('\n')),
  },
  gh_notifications_list: {
    call: (args) => pending(`List notifications${args.repo ? ` for ${args.repo}` : ''}`, pick(args, ['repo', 'all', 'participating', 'reasons', 'limit'])),
    result: (_args, r) => failure('Notifications not listed', r)
      || text(`${r.data.count} notifications`, `high: ${r.data.byPriority?.high || 0} · normal: ${r.data.byPriority?.normal || 0} · low: ${r.data.byPriority?.low || 0}\n${(r.data.notifications || []).slice(0, 10).map((n) => `[${n.priority}] ${n.repo} ${n.type} #${n.number ?? ''} ${n.title}`).join('\n')}`),
  },
  gh_notification_read: {
    call: (args) => pending(`Mark notification ${args.threadId} read`, pick(args, ['threadId'])),
    result: (_args, r) => failure('Notification not marked read', r) || text(`Notification ${r.data.threadId} marked read`, 'ok'),
  },
  gh_notification_mute: {
    call: (args) => pending(`Mute notification ${args.threadId}`, pick(args, ['threadId'])),
    result: (_args, r) => failure('Notification not muted', r) || text(`Notification ${r.data.threadId} muted`, 'ok'),
  },
  gh_pr_stacks: {
    call: (args) => pending(`Detect PR stacks in ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Stacks not detected', r)
      || text(`${r.data.count} stacks`, `${r.data.stacks.map((s) => `#${s.root}: ${s.numbers.map((n) => `#${n}`).join(' → ')}`).join('\n') || 'no stacks'}${r.data.orphans.length ? `\norphans: ${r.data.orphans.map((o) => `#${o.number}`).join(', ')}` : ''}${r.data.cycles.length ? `\ncycles: ${r.data.cycles.length}` : ''}`),
  },
  gh_pr_stack_sync: {
    call: (args) => pending(`Stack sync from #${args.stackRootNumber}${args.dryRun === false ? '' : ' (dry run)'}`, pick(args, ['repository', 'stackRootNumber', 'dryRun'])),
    result: (_args, r) => failure('Stack sync failed', r)
      || text(r.data.dryRun ? `Dry run: ${r.data.changedCount} PR(s) need updates` : `Updated ${r.data.updated.length} PR(s)`, r.data.updates.filter((u) => u.changed).slice(0, 5).map((u) => u.diff).join('\n') || 'already in sync'),
  },
  gh_pr_retarget: {
    call: (args) => pending(`Retarget #${args.number} to ${args.newBase}`, pick(args, ['repository', 'number', 'newBase'])),
    result: (_args, r) => failure('Retarget failed', r)
      || text(`Retargeted #${r.data.number}`, `base: ${r.data.base}`),
  },
  gh_pr_auto_merge: {
    call: (args) => pending(`Auto-merge ${args.action || ''} for pull request #${args.number}`, pick(args, ['repository', 'number', 'action', 'mergeMethod', 'expectedHeadOid'])),
    result: (_args, r) => {
      const data = r && r.data ? r.data : r
      if (data && data.ok === false) return text('Auto-merge action not applied', `${data.error || 'unknown error'}${data.code ? `\n${data.code}` : ''}${data.hint ? `\n${data.hint}` : ''}`)
      return text(`Auto-merge ${data && data.enqueued ? 'enqueued' : (data && data.enabled ? 'enabled' : 'updated')} for #${(data && data.number) || (_args && _args.number) || ''}`,
        data && data.mergeQueueEntry ? `queue position: ${data.mergeQueueEntry.position ?? 'unknown'} · state: ${data.mergeQueueEntry.state || 'unknown'}` : `method: ${(data && data.mergeMethod) || 'unknown'}`)
    },
  },
  gh_gist_list: {
    call: (args) => pending('List GitHub gists', pick(args, ['limit'])),
    result: (_args, r) => failure('Gists not listed', r)
      || text(`${r.data.count} gists`, r.data.gists.slice(0, 15).map((g) => `${g.id} ${g.public ? 'public' : 'secret'} — ${g.description || '(no description)'}`).join('\n') || 'no gists'),
  },
  gh_gist_get: {
    call: (args) => pending(`Read gist ${args.gistId}`, pick(args, ['gistId'])),
    result: (_args, r) => failure('Gist not read', r)
      || text(`Gist ${r.data.id}`, `${r.data.public ? 'public' : 'secret'} · ${Object.keys(r.data.files || {}).length} file(s)${r.data.truncated ? ' · truncated' : ''}`),
  },
  gh_gist_create: {
    call: (args) => pending(`Create ${args.isPublic ? 'public' : 'secret'} gist`, pick(args, ['description', 'isPublic'])),
    result: (_args, r) => failure('Gist not created', r)
      || text(`Created ${r.data.public ? 'public' : 'secret'} gist`, `${r.data.htmlUrl}\nfiles: ${(r.data.files || []).join(', ')}${r.data.sanitized ? '\nsecrets redacted' : ''}`),
  },
  gh_gist_update: {
    call: (args) => pending(`Update gist ${args.gistId}`, pick(args, ['gistId', 'description'])),
    result: (_args, r) => failure('Gist not updated', r)
      || text(`Updated gist ${r.data.id}`, `${r.data.htmlUrl}${r.data.sanitized ? '\nsecrets redacted' : ''}`),
  },
  pr_update: {
    call: (args) => pending(`Update pull request #${args.number}`, pick(args, ['repository', 'number', 'title', 'state', 'base'])),
    result: (_args, r) => failure('Pull request not updated', r)
      || text(`Updated pull request #${r.data.number}`, `${r.data.title}\nstate ${r.data.state}\n${r.data.url}`),
  },
  pr_merge: {
    call: (args) => pending(`Merge pull request #${args.number}`, pick(args, ['repository', 'number', 'method', 'deleteBranch'])),
    result: (_args, r) => failure('Pull request not merged', r)
      || text(r.data.merged ? `Merged pull request #${_args?.number || (r.data && r.data.number) || ''}` : 'Merge not performed', `${r.data.message || ''}${r.data.sha ? `\n${String(r.data.sha).slice(0, 7)}` : ''}${r.data.branchDeleted ? `\nhead branch ${r.data.branchDeleted} deleted` : ''}`),
  },
  gh_review: {
    call: (args) => pending(`Review pull request #${args.number}`, pick(args, ['repository', 'number', 'maxDiffChars'])),
    result: (_args, r) => failure('Review failed', r)
      || text(`Pull request #${r.data.pull.number}: ${r.data.pull.title}`, [
        `areas: ${r.data.areas.join(', ') || 'none'}`,
        `files: ${r.data.files.length} · checks: ${r.data.checks ? r.data.checks.rollup : 'unknown'}`,
        r.data.findings.length ? r.data.findings.map((f) => `[${f.level}] ${f.detail}`).join('\n') : 'no findings',
      ].join('\n')),
  },
  review_post: {
    call: (args) => pending(`Post review on #${args.number} (${args.mode || 'summary'})`, pick(args, ['repository', 'number', 'mode'])),
    result: (_args, r) => failure('Review not posted', r) || text(`Review posted (${r.data.mode})`, String(r.data.url || `id ${r.data.id}`)),
  },
  gh_checks: {
    call: (args) => pending(`Read checks of ${args.ref}`, pick(args, ['repository', 'ref'])),
    result: (_args, r) => failure('Checks not read', r)
      || text(`Checks: ${r.data.rollup}`, r.data.checkRuns.map((c) => `${c.name}: ${c.conclusion || c.status}`).join('\n') || 'no check runs'),
  },
  ci_run: {
    call: (args) => pending(`CI review of pull request #${args.number}`, pick(args, ['repository', 'number'])),
    result: (_args, r) => failure('CI review failed', r)
      || text(`CI verdict for #${r.data.number}: ${r.data.verdict}`, r.data.summary),
  },
  gh_mirror_check: {
    call: (args) => pending(`Mirror plan for ${args.ref || 'origin/main'}`, pick(args, ['cwd', 'ref', 'mirror', 'branch'])),
    result: (_args, r) => failure('Mirror plan failed', r)
      || text(`Mirror: ${r.data.willPublishCount} files would be published`, `${r.data.willDropCount} stay behind${r.data.refused ? `\nREFUSED: ${r.data.refused}` : ''}`),
  },
  gh_mirror_publish: {
    call: (args) => pending(`Publish mirror ${args.ref || 'origin/main'}${args.dryRun ? ' (dry run)' : ''}`, pick(args, ['cwd', 'ref', 'mirror', 'branch', 'dryRun'])),
    result: (_args, r) => failure('Mirror not published', r)
      || text(r.data.pushed ? `Mirror published: ${String(r.data.commit).slice(0, 8)}` : 'Mirror dry run', `${r.data.willPublishCount} files, ${r.data.willDropCount} left behind\n${r.data.mirror}`),
  },
  gh_run_list: {
    call: (args) => pending(`List workflow runs of ${repoOf(args)}`, pick(args, ['repository', 'branch', 'workflow', 'status'])),
    result: (_args, r) => failure('Runs not listed', r)
      || text(`${r.data.count} runs`, r.data.runs.map((x) => `#${x.id} ${x.name} ${x.conclusion || x.status} ${x.branch}`).join('\n')),
  },
  gh_run_jobs: {
    call: (args) => pending(`Jobs of run ${args.runId}`, pick(args, ['repository', 'runId'])),
    result: (_args, r) => failure('Jobs not read', r)
      || text(`${r.data.count} jobs`, r.data.jobs.map((j) => `${j.name}: ${j.conclusion || j.status}${j.failedSteps.length ? ` — failed: ${j.failedSteps.map((s) => s.name).join(', ')}` : ''}`).join('\n')),
  },
  gh_variable_list: {
    call: (args) => pending(`List variables of ${repoOf(args)}`, pick(args, ['repository', 'environment'])),
    result: (_args, r) => failure('Variables not listed', r) || text(`${r.data.variables.length} variables`, r.data.variables.map((v) => `${v.name}=${v.value}`).join('\n')),
  },
  gh_secret_list: {
    call: (args) => pending(`List secrets of ${repoOf(args)}`, pick(args, ['repository', 'environment'])),
    result: (_args, r) => failure('Secrets not listed', r) || text(`${r.data.secrets.length} secrets`, r.data.secrets.map((s) => s.name).join('\n')),
  },
  gh_ruleset_list: {
    call: (args) => pending(`List rulesets of ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Rulesets not listed', r) || text(`${r.data.rulesets.length} rulesets`, r.data.rulesets.map((x) => `${x.name} (${x.target}, ${x.enforcement})`).join('\n')),
  },
  gh_branch_protection_get: {
    call: (args) => pending(`Read branch protection of ${args.branch}`, pick(args, ['repository', 'branch'])),
    result: (_args, r) => {
      const bad = failure('Branch protection not read', r)
      if (bad) return bad
      const p = r.data
      return text(`Branch protection: ${p.branch}`, `reviews: ${p.requiredReviews ? p.requiredReviews.approvals : 0}\nchecks: ${p.requiredStatusChecks ? p.requiredStatusChecks.contexts.join(', ') || 'none' : 'none'}\nforce pushes: ${p.allowForcePushes} · deletions: ${p.allowDeletions} · admins: ${p.enforceAdmins}`)
    },
  },
  gh_project_list: {
    call: (args) => pending(`List projects of ${args.org || repoOf(args)}`, pick(args, ['repository', 'org'])),
    result: (_args, r) => failure('Projects not listed', r) || text(`${r.data.projects.length} projects`, r.data.projects.map((p) => `#${p.number} ${p.title} (${p.items || p.itemCount || 0} items)`).join('\n')),
  },
  gh_project_items: {
    call: (args) => pending('Read project items', pick(args, ['projectId', 'projectNumber', 'status'])),
    result: (_args, r) => failure('Project items not read', r) || text(`Project items (${r.data.count})`, r.data.items.map((i) => `${i.title} [${i.status || '-'}]`).join('\n')),
  },
  gh_project_item_add: {
    call: (args) => pending('Add item to project', pick(args, ['projectId', 'contentId'])),
    result: (_args, r) => failure('Item not added', r) || text('Project item added', `item ${r.data.itemId}`),
  },
  gh_project_item_update: {
    call: (args) => pending('Update project field', pick(args, ['projectId', 'itemId', 'fieldId', 'value'])),
    result: (_args, r) => failure('Project field not updated', r) || text('Project field updated', `${r.data.fieldName}: ${r.data.value}`),
  },
  gh_actions_health: {
    call: (args) => pending(`Analyze CI health of ${repoOf(args)}`, pick(args, ['repository', 'workflow', 'branch', 'windowRuns'])),
    result: (_args, r) => failure('CI health not analyzed', r) || text(`CI health: ${r.data.successRate}% success over ${r.data.runsAnalyzed} runs`, `flaky: ${r.data.flakyScore}% | p95: ${r.data.durationStats.p95Ms} ms | trend: ${r.data.durationStats.trend}`),
  },
  gh_actions_caches: {
    call: (args) => pending(`List Actions caches of ${repoOf(args)}`, pick(args, ['repository', 'key', 'ref'])),
    result: (_args, r) => failure('Caches not listed', r) || text(`${r.data.count} caches`, `usage ${r.data.usage.usageSizeMB ?? '?'} MB / ${r.data.limitBytes} B`),
  },
  gh_actions_cache_delete: {
    call: (args) => pending(`Delete Actions cache ${args.cacheId || args.key}`, pick(args, ['repository', 'cacheId', 'key', 'ref'])),
    result: (_args, r) => failure('Cache not deleted', r) || text('Actions cache deleted', r.data.cacheId ? `id ${r.data.cacheId}` : `key ${r.data.key}`),
  },
  gh_security_remediation_plan: {
    call: (args) => pending(`Build remediation plan for ${args.alertType} #${args.alertNumber}`, pick(args, ['repository', 'alertType', 'alertNumber'])),
    result: (_args, r) => {
      const bad = failure('Remediation plan failed', r)
      if (bad) return bad
      const d = r.data
      if (!d || !d.available) return text('Remediation plan unavailable', (d && d.reason) || 'unknown error')
      return text(`${d.severity || 'alert'} remediation plan`, `${d.summary}${d.existingPr ? `\nexisting PR #${d.existingPr.number}: ${d.existingPr.url}` : ''}`)
    },
  },
  gh_hygiene_audit: {
    call: (args) => pending(`Audit hygiene of ${args.org || repoOf(args)}`, pick(args, ['org', 'repository', 'limit', 'staleBranchDays'])),
    result: (_args, r) => failure('Hygiene audit failed', r)
      || text(`Hygiene score: ${r.data.score}% over ${r.data.checkedCount} repositories`, r.data.repos.slice(0, 10).map((x) => `${x.fullName}: ${x.score}% — ${x.issues.map((i) => `${i.code}(${i.severity})`).join(', ') || 'clean'}`).join('\n')),
  },
  gh_package_list: {
    call: (args) => pending(`List packages of ${args.owner || repoOf(args)}`, pick(args, ['owner', 'ownerType', 'packageType'])),
    result: (_args, r) => failure('Packages not listed', r)
      || text(`${r.data.count} packages`, r.data.packages.map((p) => `${p.name} (${p.packageType}, ${p.versionCount} versions)`).join('\n')),
  },
  gh_package_versions: {
    call: (args) => pending(`List versions of ${args.packageName}`, pick(args, ['owner', 'ownerType', 'packageType', 'packageName'])),
    result: (_args, r) => failure('Package versions not listed', r)
      || text(`${r.data.count} versions of ${r.data.packageName}`, r.data.versions.slice(0, 15).map((v) => `#${v.id} ${v.tags.length ? v.tags.join(', ') : 'untagged'} (${v.createdAt})`).join('\n')),
  },
  gh_package_version_delete: {
    call: (args) => pending(`Delete package version #${args.versionId}`, pick(args, ['owner', 'packageType', 'packageName', 'versionId'])),
    result: (_args, r) => failure('Package version not deleted', r) || text(`Deleted package version #${r.data.versionId}`, `${r.data.packageName}`),
  },
  gh_package_prune_untagged: {
    call: (args) => pending(`Prune untagged versions of ${args.packageName}${args.dryRun === false ? '' : ' (dry run)'}`, pick(args, ['owner', 'packageType', 'packageName', 'olderThanDays', 'dryRun'])),
    result: (_args, r) => failure('Prune failed', r)
      || text(r.data.dryRun ? `Dry run: ${r.data.count} candidates` : `Deleted ${r.data.deleted.length} untagged versions`, `${r.data.packageName} · older than ${r.data.olderThanDays}d · skipped tagged: ${r.data.skippedTagged}`),
  },
  gh_api: {
    call: (args) => pending(`GitHub API: ${args.method || 'GET'} ${args.path || 'graphql'}`, pick(args, ['method', 'path', 'query'])),
    result: (_args, r) => failure('API call failed', r)
      || text(`${r.data.method} ${r.data.status || ''}`.trim(), r.data.mutating ? 'state-changing call' : 'read-only call'),
  },
  gh_repo_bootstrap: {
    call: (args) => pending(`${args.dryRun === true ? 'Preview template bootstrap' : 'Bootstrap repository from template'}: ${args.template || `${args.templateOwner || '?'}/${args.templateRepo || '?'}`} → ${args.name || args.repository || '?'}`, pick(args, ['template', 'owner', 'name', 'isPrivate', 'dryRun', 'confirm'])),
    result: (_args, r) => failure('Repository bootstrap failed', r)
      || text(r.data.created ? `Repository ${r.data.fullName} created` : `Bootstrap preview: ${r.data.fullName}`,
        (r.data.steps || []).map((s) => `${s.ok ? 'ok' : 'failed'} ${s.step}${s.error ? ` — ${s.error}` : ''}`).join('\n') || r.data.url),
  },
  gh_scm_push_check: {
    call: (args) => pending('Audit outgoing commits before push', pick(args, ['cwd', 'maxFileBytes'])),
    result: (_args, r) => failure('Push check failed', r)
      || text(r.data.ok ? `Pre-push audit clean (${r.data.range ? r.data.range.commitCount : 0} commits)` : `Pre-push audit found ${r.data.blockingCount} blocking issue(s)`,
        (r.data.findings || []).map((f) => `${f.severity} ${f.rule}${f.file ? ` ${f.file}${f.line ? `:${f.line}` : ''}` : ''} — ${f.detail}`).join('\n')),
  },
  gh_release_rollback: {
    call: (args) => pending(`${args.dryRun === false ? 'Execute' : 'Plan'} release rollback ${args.badTag || '?'} → ${args.fallbackTag || 'auto'}`, pick(args, ['repository', 'badTag', 'fallbackTag', 'dryRun', 'confirm'])),
    result: (_args, r) => failure('Release rollback failed', r)
      || text(r.data.executed ? `Rolled back ${r.data.badTag} to ${r.data.fallbackTag}` : `Rollback plan: ${r.data.badTag} → ${r.data.fallbackTag}`,
        (r.data.steps || []).map((s) => `${s.ok ? 'ok' : 'failed'} ${s.step}${s.description ? ` — ${s.description}` : ''}`).join('\n')),
  },
  gh_milestone_list: {
    call: (args) => pending(`List milestones of ${repoOf(args)}`, pick(args, ['repository', 'state', 'sort', 'limit'])),
    result: (_args, r) => failure('Milestones not listed', r)
      || text(`${r.data.count} milestone(s)`, (r.data.milestones || []).map((m) => `#${m.number} ${m.title} — ${m.progressPct}%${m.overdue ? ' overdue' : ''}`).join('\n')),
  },
  gh_milestone_create: {
    call: (args) => pending(`Create milestone ${args.title || '?'}`, pick(args, ['repository', 'title', 'dueOn', 'confirm'])),
    result: (_args, r) => failure('Milestone not created', r) || text(`Milestone #${r.data.number} created`, r.data.title),
  },
  gh_milestone_update: {
    call: (args) => pending(`Update milestone #${args.number || '?'}`, pick(args, ['repository', 'number', 'state', 'dueOn', 'confirm'])),
    result: (_args, r) => failure('Milestone not updated', r) || text(`Milestone #${r.data.number} updated`, `${r.data.title} (${r.data.state})`),
  },
  gh_milestone_notes: {
    call: (args) => pending(`Generate release notes for milestone #${args.number || '?'}`, pick(args, ['repository', 'number'])),
    result: (_args, r) => failure('Milestone notes failed', r) || text(`Milestone #${r.data.number}: ${r.data.itemCount} item(s)`, (r.data.markdown || '').slice(0, 800)),
  },
  gh_pr_velocity: {
    call: (args) => pending(`Analyze PR velocity of ${repoOf(args)}`, pick(args, ['repository', 'windowPrs', 'largePrLines'])),
    result: (_args, r) => failure('PR velocity analysis failed', r)
      || text(`Cycle median ${r.data.cycleTimeHours.median}h, p90 ${r.data.cycleTimeHours.p90}h`, `TTFR median ${r.data.timeToFirstReviewHours.median}h · large PRs ${r.data.sizeDistribution.largePct}% · reviewers ${r.data.topReviewers.slice(0, 3).map((x) => `${x.login}(${x.count})`).join(', ')}`),
  },
  gh_code_hotspots: {
    call: (args) => pending(`Analyze code hotspots of ${repoOf(args)}`, pick(args, ['repository', 'sinceDays', 'limit'])),
    result: (_args, r) => failure('Code hotspots analysis failed', r)
      || text(`${r.data.count} hotspot file(s) over ${r.data.sinceDays}d`, (r.data.files || []).slice(0, 10).map((f) => `${f.path}: ${f.changes} changes, churn ${f.churn}`).join('\n')),
  },
  gh_workflow_secrets_audit: {
    call: (args) => pending(`Audit workflow secrets/variables drift in ${repoOf(args)}`, pick(args, ['repository', 'ref', 'environments'])),
    result: (_args, r) => failure('Workflow secrets audit failed', r)
      || text(`Missing secrets: ${r.data.missingSecrets.length}, missing variables: ${r.data.missingVariables.length}`,
        [...r.data.missingSecrets.map((n) => `secret ${n}`), ...r.data.missingVariables.map((n) => `var ${n}`),
          ...(r.data.unusedSecrets || []).map((n) => `unused secret ${n}`), ...(r.data.unusedVariables || []).map((n) => `unused var ${n}`),
          ...(r.data.warnings || [])].join('\n') || `checked ${r.data.fileCount} workflow file(s)`),
  },
  gh_workflow_supply_chain_audit: {
    call: (args) => pending(`Audit workflow supply chain in ${repoOf(args)}`, pick(args, ['repository', 'ref', 'resolveShas'])),
    result: (_args, r) => failure('Workflow supply-chain audit failed', r)
      || text(`Findings: ${r.data.counts.high} high, ${r.data.counts.medium} medium, ${r.data.counts.low} low`,
        (r.data.findings || []).slice(0, 25).map((f) => `${f.severity} ${f.rule} ${f.file}${f.line ? `:${f.line}` : ''}${f.action ? ` ${f.action}@${f.ref}` : ''} — ${f.detail}`).join('\n')),
  },
  gh_commit_signatures: {
    call: (args) => pending(`Audit commit signatures for ${args.number ? `PR #${args.number}` : (args.ref || 'default branch')}`, pick(args, ['repository', 'number', 'ref', 'limit'])),
    result: (_args, r) => failure('Commit signature audit failed', r)
      || text(`${r.data.verifiedCount}/${r.data.total} commits verified`, (r.data.unverifiedCommits || []).map((c) => `${c.shortSha} ${c.reason}${c.message ? ` — ${c.message}` : ''}`).join('\n') || 'all commits verified'),
  },
  gh_pages_status: {
    call: (args) => pending(`Inspect GitHub Pages of ${repoOf(args)}`, pick(args, ['repository'])),
    result: (_args, r) => failure('Pages status failed', r)
      || text(r.data.enabled ? `GitHub Pages enabled: ${r.data.url}` : 'GitHub Pages is not enabled',
        r.data.enabled ? `${r.data.httpsEnforced ? 'HTTPS enforced' : 'HTTPS optional'} · ${r.data.sourceBranch || ''}${r.data.sourcePath ? ` ${r.data.sourcePath}` : ''}${r.data.latestBuild ? ` · build ${r.data.latestBuild.status}` : ''}` : (r.data.error || '')),
  },
  gh_pr_previews: {
    call: (args) => pending(`List preview deployments for ${String(args.sha || '').slice(0, 8)}`, pick(args, ['repository', 'sha', 'limit'])),
    result: (_args, r) => failure('Preview lookup failed', r)
      || text(`${r.data.count} preview(s)`, (r.data.previews || []).map((p) => `${p.environment}: ${p.state} — ${p.environmentUrl}`).join('\n') || 'no preview deployments'),
  },
  gh_commit_prs: {
    call: (args) => pending(`Pull requests for commit ${args.sha || args.commit || '?'}`, pick(args, ['repository', 'sha', 'commit'])),
    result: (_args, r) => failure('Commit pull requests not read', r)
      || text(`${r.data.count} pull request(s) for ${String(r.data.sha || '').slice(0, 8)}`, (r.data.pulls || []).map((p) => `#${p.number} ${p.title} (${p.state}) — ${p.author || '?'}`).join('\n')),
  },
}

export const PRESENTED_TOOLS = Object.freeze(Object.keys(PRESENTATIONS))

/** Presentation hooks for one tool, or an empty object when it has none. */
export function presentationFor(toolName) {
  if (!PRESENTED_TOOLS.includes(toolName)) return {}
  const entry = PRESENTATIONS[toolName]
  if (!entry) return {}
  return {
    presentCall: entry.call,
    presentResult: entry.result,
  }
}
