// Token scopes audit and capability diagnostics.
// Compares GitHub x-oauth-scopes against features of dsh-github-ops.

export const PACKAGE_READ_HINT = 'Listing GitHub Packages needs the read:packages (or write:packages) scope on classic tokens, or Packages read permission on a fine-grained token.'
export const PACKAGE_DELETE_HINT = 'Deleting package versions needs the delete:packages scope on classic tokens, or Packages write permission on a fine-grained token.'
export const PROJECTS_SCOPE_HINT = 'Projects v2 needs the classic "project" or "read:project" scope, or a Projects read/write permission on a GitHub token.'

export const CAPABILITY_REQUIREMENTS = [
  {
    capability: 'Repositories & Code (Private)',
    requiredAny: ['repo'],
    impact: 'Access to private repositories, code pushes, branches, releases, issues and PRs',
  },
  {
    capability: 'Repositories & Code (Public)',
    requiredAny: ['repo', 'public_repo'],
    impact: 'Access to public repository code, issues, releases and PRs',
  },
  {
    capability: 'Workflows & CI Runs',
    requiredAny: ['workflow'],
    impact: 'Triggering workflow runs, cancelling runs and updating .github/workflows',
  },
  {
    capability: 'GitHub Packages',
    requiredAny: ['write:packages', 'read:packages'],
    impact: 'Listing, publishing and downloading package bundles from ghcr.io / npm.pkg.github.com',
  },
  {
    capability: 'GitHub Packages Cleanup',
    requiredAny: ['delete:packages'],
    impact: 'Deleting package versions and pruning untagged container versions',
  },
  {
    capability: 'Organization & Teams',
    requiredAny: ['read:org', 'admin:org'],
    impact: 'Listing organization repositories, teams and membership',
  },
  {
    capability: 'GitHub Projects v2',
    requiredAny: ['project', 'read:project'],
    impact: 'Reading and updating Projects v2 boards, fields and items',
  },
  {
    capability: 'GitHub Gists',
    requiredAny: ['gist'],
    impact: 'Listing, reading, creating and updating GitHub Gists',
  },
  {
    capability: 'GitHub Notifications',
    requiredAny: ['notifications'],
    impact: 'Reading notifications, marking threads read and muting threads',
  },
]

export function auditTokenScopes(rawScopes) {
  const scopesStr = typeof rawScopes === 'string' ? rawScopes.trim() : ''
  if (!scopesStr) {
    return {
      scopes: [],
      raw: '',
      isFineGrained: true,
      capabilities: [],
      missing: [],
      warnings: ['Token does not report OAuth scopes (typical for fine-grained Personal Access Tokens or GitHub Apps). Permissions are scoped per-repository.'],
      hasFullRepoAccess: false,
      hasWorkflowAccess: false,
    }
  }

  const scopeList = scopesStr.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  const scopeSet = new Set(scopeList)

  const capabilities = []
  const missing = []
  const warnings = []

  for (const item of CAPABILITY_REQUIREMENTS) {
    const granted = item.requiredAny.some((s) => scopeSet.has(s))
    capabilities.push({
      capability: item.capability,
      granted,
      requiredAny: item.requiredAny,
    })
    if (!granted) {
      missing.push({
        capability: item.capability,
        requiredAny: item.requiredAny,
        impact: item.impact,
      })
      warnings.push(`Missing scope [${item.requiredAny.join(' or ')}] for ${item.capability}: ${item.impact}`)
    }
  }

  const hasFullRepoAccess = scopeSet.has('repo')
  const hasWorkflowAccess = scopeSet.has('workflow')

  return {
    scopes: scopeList,
    raw: scopesStr,
    isFineGrained: false,
    capabilities,
    missing,
    warnings,
    hasFullRepoAccess,
    hasWorkflowAccess,
  }
}
