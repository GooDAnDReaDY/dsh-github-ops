const GROUP_RULES = [
  [/^gh_release_/, 'releases'],
  [/^gh_project_/, 'projects'],
  [/^gh_actions_|^gh_artifact_|^gh_workflow_/, 'actions'],
  [/^gh_tag_/, 'tags'],
  [/^gh_run_/, 'runs'],
  [/^gh_secret_/, 'secrets'],
  [/^gh_variable_/, 'variables'],
  [/^gh_ruleset_/, 'rulesets'],
  [/^gh_branch_protection_/, 'branch-protection'],
  [/^gh_mirror_/, 'mirror'],
  [/^gh_discussion_/, 'discussions'],
  [/^gh_environment_|^gh_deployment_|^gh_matrix_|^gh_pages_/, 'environments'],
  [/^gh_changelog_/, 'changelog'],
  [/^gh_community_/, 'community'],
  [/^gh_explore$|^gh_find_repos$|^gh_issue_search$|^gh_trending$/, 'search'],
  [/^gh_triage_external_issues$|^gh_issue_mirror_sync$/, 'triage'],
  [/^gh_security_alerts$|^gh_dependabot_alert_view$|^gh_security_remediation_plan$|^gh_token_audit$|^gh_attestations_/, 'security'],
  [/^gh_notification_/, 'insights'],
  [/^gh_codeowners_|^gh_commit_prs$|^gh_commit_signatures$/, 'pull-requests'],
  [/^gh_package_/, 'packages'],
  [/^gh_webhook_simulate$/, 'webhook'],
  [/^gh_review_job|^gh_review$|^review_post$|^ci_run$|^gh_checks$|^pr_|^gh_pull_commit_signatures$|^gh_generate_pr_summary$|^gh_pr_/, 'pull-requests'],
  [/^gh_gist_/, 'gists'],
  [/^issue_|^gh_issue$|^gh_search$/, 'issues'],
  [/^gh_repo_report|^gh_weekly_digest|^gh_notifications|^gh_repo_health|^gh_compare|^gh_contributors|^gh_user_repos|^gh_commits|^gh_hygiene_audit|^gh_code_hotspots$/, 'insights'],
  [/^gh_repo|^gh_file|^gh_bisect$|^gh_scm_push_check$/, 'repositories'],
  [/^gh_milestone_/, 'issues'],
  [/^gh_push_|^gh_upload_|^gh_delete_/, 'write-files'],
  [/^gh_auth_/, 'auth'],
  [/^gh_api$/, 'api'],
  [/^gh_help$/, 'meta'],
]
export const GROUPS = [...new Set(GROUP_RULES.map(([, group]) => group))]
export function groupOf(toolName) {
  const name = String(toolName || '')
  for (const [pattern, group] of GROUP_RULES) if (pattern.test(name)) return group
  return 'other'
}
