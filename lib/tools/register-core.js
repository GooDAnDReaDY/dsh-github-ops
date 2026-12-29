import { validateCwd } from '../scm-write.js'
import { runReleasePreflight } from './release-preflight.js'
// Core tool registrations: repository and file reads, releases, tags, the guarded
// generic API pass-through, and repository creation/edits.
//
// Everything here takes its dependencies as arguments, so the host half stays thin
// and the definitions are reusable in tests.

import { listReleases, getRelease, createRelease, editRelease, deleteRelease, listReleaseAssets, uploadReleaseAsset, deleteReleaseAsset, generateReleaseNotes, uploadReleaseChecksums, planOrExecuteRollback } from './releases.js'
import { getRepoSbom, listArtifactAttestations } from './security.js'
import { generateChangelog } from './changelog.js'
import { listTags, getTag, createTag, deleteTag } from './tags.js'
import { callApi } from './api.js'
import { getRepo, getFile, searchRepos, createRepo, editRepo } from './repos.js'
import { listGists, getGist, createGist, updateGist } from './gists.js'

const REPOSITORY = {
  repository: { type: 'string', description: 'Repository as "owner/repo". Omit to use the default from settings.' },
  profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
}

export function registerCoreTools({ tool, asRepo, client, liveConfig, defaultCwd }) {
  const repoParams = (extra = {}) => ({ ...REPOSITORY, ...extra })

  // ------------------------------------------------------------------ repository

  tool(
    'gh_repo',
    'Read GitHub repository metadata: description, default branch, stars, topics, license, open issue count. Read-only.',
    repoParams(),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getRepo(await client(), { owner, repo })
    },
  )

  tool(
    'gh_file',
    'Read one file from a GitHub repository at a branch, tag or commit (content is decoded for you). A directory path returns its entries. Read-only.',
    repoParams({
      path: { type: 'string', description: 'File path inside the repository, e.g. "lib/index.js" or "lib".' },
      ref: { type: 'string', description: 'Branch, tag or commit; defaults to the default branch.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getFile(await client(), { owner, repo, path: args.path, ref: args.ref })
    },
  )

  tool(
    'gh_repo_search',
    'Search GitHub repositories by name, description or README (GitHub search syntax, e.g. "dsh-plugin in:name,description"). Uses the separate search quota. Read-only.',
    {
      query: { type: 'string', description: 'Search query in GitHub search syntax.' },
      limit: { type: 'number', description: 'How many repositories to return (max 100, default 20).' },
    },
    async (args) => searchRepos(await client(), { query: args.query, limit: args.limit }),
  )

  tool(
    'gh_repo_create',
    'Create a GitHub repository for the authenticated user, or inside an organization when org is given. Defaults to private.',
    {
      name: { type: 'string', description: 'Repository name.' },
      org: { type: 'string', description: 'Organization to create it in; omit for the authenticated user.' },
      description: { type: 'string', description: 'Repository description.' },
      private: { type: 'boolean', description: 'Private repository (default true).' },
      autoInit: { type: 'boolean', description: 'Initialize with a README (default false).' },
    },
    async (args) => createRepo(await client(), {
      name: args.name,
      org: args.org,
      description: args.description,
      private: args.private,
      autoInit: args.autoInit,
    }),
  )

  tool(
    'gh_repo_edit',
    'Edit repository settings: description, homepage, visibility, archived flag and topics (topics replace the whole list).',
    repoParams({
      description: { type: 'string', description: 'New description.' },
      homepage: { type: 'string', description: 'New homepage URL.' },
      private: { type: 'boolean', description: 'Change visibility.' },
      archived: { type: 'boolean', description: 'Archive or unarchive.' },
      topics: { type: 'array', items: { type: 'string' }, description: 'Full replacement list of topics.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return editRepo(await client(), {
        owner, repo,
        description: args.description,
        homepage: args.homepage,
        private: args.private,
        archived: args.archived,
        topics: args.topics,
      })
    },
  )

  // -------------------------------------------------------------------- releases

  tool(
    'gh_release_list',
    'List GitHub releases of a repository, newest first. Read-only. Use it to check whether a version was already released and which release is marked latest.',
    repoParams({ limit: { type: 'number', description: 'How many releases to return (1-100, default 30).' } }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      const result = await listReleases(await client(), { owner, repo, limit: args.limit })
      return { releases: result.releases, count: result.count }
    },
  )

  tool(
    'gh_release_rollback',
    'Plan or execute a non-destructive release rollback: prepend an idempotent warning to the bad release, optionally mark it prerelease, mark the previous stable release as latest, and optionally create a hotfix branch from the bad tag. dryRun defaults to true; execution requires dryRun: false and confirm: true. Tags and releases are never deleted.',
    repoParams({
      badTag: { type: 'string', description: 'Release tag to roll back.' },
      fallbackTag: { type: 'string', description: 'Previous stable tag; omitted picks the nearest earlier stable release.' },
      reason: { type: 'string', description: 'Reason shown in the rollback warning.' },
      markPrerelease: { type: 'boolean', description: 'Mark the bad release as prerelease (default true).' },
      createHotfixBranch: { type: 'boolean', description: 'Create a hotfix branch from the bad tag.' },
      hotfixBranchName: { type: 'string', description: 'Hotfix branch name (default hotfix/<badTag>).' },
      dryRun: { type: 'boolean', description: 'Return the plan without mutations (default true).' },
      confirm: { type: 'boolean', description: 'Must be true with dryRun: false to execute.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return planOrExecuteRollback(await client(), {
        owner,
        repo,
        badTag: args.badTag,
        fallbackTag: args.fallbackTag,
        reason: args.reason,
        markPrerelease: args.markPrerelease !== false,
        createHotfixBranch: args.createHotfixBranch === true,
        hotfixBranchName: args.hotfixBranchName,
        dryRun: args.dryRun !== false,
        confirm: args.confirm === true,
      })
    },
  )

  tool(
    'gh_release_view',
    'Read one GitHub release by tag: name, draft/prerelease flags, notes, assets and URLs. Read-only.',
    repoParams({ tag: { type: 'string', description: 'Release tag, e.g. "v1.2.3".' } }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getRelease(await client(), { owner, repo, tag: args.tag })
    },
  )

  tool(
    'gh_release_create',
    'Create a GitHub release for a tag (the tag may already exist; pass target to place it on a commit). This is a public-channel write: use it only for an approved release.',
    repoParams({
      tag: { type: 'string', description: 'Tag to release, e.g. "v1.2.3".' },
      name: { type: 'string', description: 'Release title; defaults to the tag.' },
      body: { type: 'string', description: 'Release notes in markdown.' },
      target: { type: 'string', description: 'Commit SHA or branch to place the tag on.' },
      draft: { type: 'boolean', description: 'Create as a draft (default false).' },
      prerelease: { type: 'boolean', description: 'Mark as a pre-release (default false).' },
      generateNotes: { type: 'boolean', description: 'Let GitHub generate notes from commits.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createRelease(await client(), {
        owner, repo,
        tag: args.tag,
        name: args.name,
        body: args.body,
        draft: args.draft,
        prerelease: args.prerelease,
        target: args.target,
        generateNotes: args.generateNotes,
      })
    },
  )

  tool(
    'gh_release_edit',
    'Edit a GitHub release: title, notes, draft/prerelease flags, and which release is marked latest (makeLatest). Use makeLatest: true after publishing a new version so the repository badge does not stay on an older release. For a DRAFT release pass releaseId (returned by gh_release_create): GitHub hides drafts from the by-tag lookup.',
    repoParams({
      tag: { type: 'string', description: 'Release tag to edit.' },
      releaseId: { type: 'number', description: 'Release id from gh_release_create or gh_release_list; required for a draft.' },
      name: { type: 'string', description: 'New title.' },
      body: { type: 'string', description: 'New notes.' },
      draft: { type: 'boolean', description: 'Draft flag.' },
      prerelease: { type: 'boolean', description: 'Pre-release flag.' },
      makeLatest: { type: 'boolean', description: 'true marks this release as latest; false unmarks it.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return editRelease(await client(), {
        owner, repo,
        tag: args.tag,
        releaseId: args.releaseId,
        name: args.name,
        body: args.body,
        draft: args.draft,
        prerelease: args.prerelease,
        makeLatest: args.makeLatest,
      })
    },
  )

  tool(
    'gh_release_delete',
    'Delete a GitHub release. Requires confirm: true. The git tag itself is not removed — use gh_tag_delete for that. For a DRAFT release pass releaseId: GitHub hides drafts from the by-tag lookup.',
    repoParams({
      tag: { type: 'string', description: 'Release tag to delete.' },
      releaseId: { type: 'number', description: 'Release id, when the tag is unknown.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a release without confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteRelease(await client(), { owner, repo, tag: args.tag, releaseId: args.releaseId })
    },
  )

  tool(
    'gh_release_asset_list',
    'List uploaded assets of a GitHub release (by tag or releaseId). Read-only.',
    repoParams({
      tag: { type: 'string', description: 'Release tag.' },
      releaseId: { type: 'number', description: 'Release ID.' },
      limit: { type: 'number', description: 'Max assets to return (default 50).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listReleaseAssets(await client(), { owner, repo, tag: args.tag, releaseId: args.releaseId, limit: args.limit })
    },
  )

  tool(
    'gh_release_asset_upload',
    'Upload a file asset to an existing GitHub release (by tag or releaseId). Requires confirm: true.',
    repoParams({
      tag: { type: 'string', description: 'Release tag.' },
      releaseId: { type: 'number', description: 'Release ID.' },
      filePath: { type: 'string', description: 'Local path to the file to upload.' },
      name: { type: 'string', description: 'File name as it will appear in the release (defaults to file basename).' },
      label: { type: 'string', description: 'Optional user-facing label description for the asset.' },
      contentType: { type: 'string', description: 'MIME type of the asset (defaults to application/octet-stream).' },
      confirm: { type: 'boolean', description: 'Must be true to upload.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('uploading a release asset requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return uploadReleaseAsset(await client(), {
        owner, repo,
        tag: args.tag,
        releaseId: args.releaseId,
        filePath: args.filePath,
        name: args.name,
        label: args.label,
        contentType: args.contentType,
        cwd: typeof defaultCwd === 'function' ? defaultCwd() : undefined,
      })
    },
  )

  tool(
    'gh_release_checksums',
    'Compute streaming SHA-256 checksums for local files and upload SHA256SUMS.txt to a release. Requires confirm: true.',
    repoParams({
      releaseId: { type: 'number', description: 'Release ID that receives SHA256SUMS.txt.' },
      files: { type: 'array', items: { type: 'string' }, description: 'Local file paths to include in SHA256SUMS.txt.' },
      confirm: { type: 'boolean', description: 'Must be true to upload SHA256SUMS.txt.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('uploading release checksums requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return uploadReleaseChecksums(await client(), {
        owner, repo,
        releaseId: args.releaseId,
        files: args.files,
        confirm: true,
        cwd: typeof defaultCwd === 'function' ? defaultCwd() : undefined,
      })
    },
  )

  tool(
    'gh_repo_sbom',
    'Read the repository SPDX SBOM from GitHub Dependency Graph: package count, licenses and ecosystems, optionally saving the full JSON. Gracefully degrades when unavailable. Read-only.',
    repoParams({
      saveTo: { type: 'string', description: 'Optional absolute path to save the full SBOM JSON.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getRepoSbom(await client(), { owner, repo, saveTo: args.saveTo })
    },
  )

  tool(
    'gh_attestations_list',
    'List GitHub artifact attestations for a sha256 subject digest: predicate type, bundle metadata and verification status. 404 returns an empty list. Read-only.',
    repoParams({
      subjectDigest: { type: 'string', description: 'Subject digest as sha256:<64 hex characters>.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return listArtifactAttestations(await client(), { owner, repo, subjectDigest: args.subjectDigest })
    },
  )

  tool(
    'gh_release_asset_delete',
    'Delete an asset from a release by assetId. Requires confirm: true.',
    repoParams({
      assetId: { type: 'number', description: 'ID of the asset to delete.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('deleting a release asset requires confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteReleaseAsset(await client(), { owner, repo, assetId: args.assetId })
    },
  )

  tool(
    'gh_release_notes_generate',
    'Generate release notes for a release tag from merged pull requests and commits. Read-only.',
    repoParams({
      tag: { type: 'string', description: 'Tag name for the release (e.g. "v1.2.0").' },
      target: { type: 'string', description: 'Target branch or commit if tag does not exist yet.' },
      previousTag: { type: 'string', description: 'Previous tag to compare against.' },
      configFile: { type: 'string', description: 'Path to configuration file in repo (e.g. ".github/release.yml").' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return generateReleaseNotes(await client(), {
        owner, repo,
        tag: args.tag,
        target: args.target,
        previousTag: args.previousTag,
        configFile: args.configFile,
      })
    },
  )


  // ------------------------------------------------------------------------ conventional changelog (#123)

  tool(
    'gh_changelog_generate',
    'Generate structured Conventional Commits changelog, group by category, extract breaking changes, and recommend SemVer bump (major/minor/patch). Read-only.',
    repoParams({
      base: { type: 'string', description: 'Base tag, branch or commit SHA to compare from. If omitted, uses the latest tag or initial commit.' },
      head: { type: 'string', description: 'Head tag, branch or commit SHA to compare to (default "HEAD").' },
      version: { type: 'string', description: 'Version label for the changelog entry (optional, defaults to calculated next version).' },
      date: { type: 'string', description: 'Date for the changelog header (defaults to current YYYY-MM-DD).' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return generateChangelog(await client(), {
        owner,
        repo,
        base: args.base,
        head: args.head,
        version: args.version,
        date: args.date,
      })
    },
  )

  // ------------------------------------------------------------------------ tags

  tool(
    'gh_tag_list',
    'List git tags of a repository with their commit SHAs. Read-only. Use it to check whether the tag for a release already exists.',
    repoParams({ limit: { type: 'number', description: 'How many tags to return (default 100).' } }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      const result = await listTags(await client(), { owner, repo, limit: args.limit })
      return { tags: result.tags, count: result.count }
    },
  )

  tool(
    'gh_tag_get',
    'Read one git tag ref by name: the commit SHA and object type. Read-only.',
    repoParams({ tag: { type: 'string', description: 'Tag name, e.g. "v1.2.3".' } }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return getTag(await client(), { owner, repo, tag: args.tag })
    },
  )

  tool(
    'gh_tag_create',
    'Create a git tag. Without message it is lightweight; with message GitHub creates an annotated tag object first. Pass sha to tag a specific commit, otherwise HEAD is tagged.',
    repoParams({
      tag: { type: 'string', description: 'Tag name, e.g. "v1.2.3".' },
      sha: { type: 'string', description: 'Commit SHA to tag; defaults to HEAD.' },
      message: { type: 'string', description: 'Annotation message; presence makes the tag annotated.' },
    }),
    async (args) => {
      const { owner, repo } = await asRepo(args, liveConfig())
      return createTag(await client(), { owner, repo, tag: args.tag, sha: args.sha, message: args.message })
    },
  )

  tool(
    'gh_tag_delete',
    'Delete a git tag. Requires confirm: true.',
    repoParams({
      tag: { type: 'string', description: 'Tag to delete.' },
      confirm: { type: 'boolean', description: 'Must be true to actually delete.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('refusing to delete a tag without confirm: true')
      const { owner, repo } = await asRepo(args, liveConfig())
      return deleteTag(await client(), { owner, repo, tag: args.tag })
    },
  )

  // ------------------------------------------------------------------------- api

  tool(
    'gh_api',
    'Call the GitHub API directly for anything the other tools do not cover (refs, rulesets, orgs, gists). Reads are free; POST/PATCH/PUT/DELETE require confirm: true, and deleting a repository, transferring one, or deleting an organization is refused outright. Pass graphql to run a GraphQL query instead of a REST path.',
    {
      method: { type: 'string', description: 'HTTP method: GET (default), POST, PATCH, PUT, DELETE.' },
      path: { type: 'string', description: 'REST path relative to the API base, e.g. "/repos/owner/repo/git/refs".' },
      query: { type: 'object', additionalProperties: true, description: 'Query string parameters.' },
      body: { type: 'object', additionalProperties: true, description: 'JSON body for POST/PATCH/PUT, or GraphQL variables.' },
      graphql: { type: 'string', description: 'GraphQL query; when set, path/method are ignored.' },
      confirm: { type: 'boolean', description: 'Required for state-changing calls.' },
    },
    async (args) => {
      const result = await callApi(await client(), {
        method: args.method,
        path: args.path,
        query: args.query,
        body: args.body,
        confirm: args.confirm,
        graphql: args.graphql,
      })
      return {
        method: result.method || 'GRAPHQL',
        mutating: Boolean(result.mutating),
        status: result.status,
        data: result.data,
      }
    },
  )

  tool(
    'gh_release_preflight',
    'Run automated pre-release audit on the plugin package: checks package.json version, cordis.patch.yml, CHANGELOG.md release notes, three READMEs (EN/RU/ZH), npm pack file sizes (<256 KiB), and git index hygiene. Running test suite requires confirm: true.',
    {
      cwd: { type: 'string', description: 'Directory to audit (defaults to workspace or process.cwd()).' },
      runTests: { type: 'boolean', description: 'Whether to run npm test as part of the audit (requires confirm: true).' },
      maxFileSize: { type: 'number', description: 'Max allowed size in bytes per packaged file (default 262144).' },
      confirm: { type: 'boolean', description: 'Must be true to execute npm test when runTests is true.' },
    },
    async (args) => {
      if (args.runTests === true && args.confirm !== true) {
        throw new Error('running test suite during preflight audit requires confirm: true')
      }
      const rawCwd = args.cwd || (typeof defaultCwd === 'function' ? defaultCwd() : process.cwd())
      const validatedCwd = validateCwd(rawCwd)
      return runReleasePreflight({
        cwd: validatedCwd,
        runTests: args.runTests,
        confirm: args.confirm,
        maxFileSize: args.maxFileSize,
      })
    },
  )

  // ------------------------------------------------------------------------ gists

  tool(
    'gh_gist_list',
    'List GitHub Gists of the authenticated user with id, description, visibility, files and URLs. Read-only.',
    {
      limit: { type: 'number', description: 'Maximum number of gists to return (1-100, default 20).' },
    },
    async (args) => listGists(await client(), { limit: args.limit }),
  )

  tool(
    'gh_gist_get',
    'Read a GitHub Gist including file content. Output is capped at 100 KB with truncated: true. Read-only.',
    {
      gistId: { type: 'string', description: 'Gist id.' },
    },
    async (args) => getGist(await client(), { gistId: args.gistId }),
  )

  tool(
    'gh_gist_create',
    'Create a GitHub Gist. Secret by default; secrets are redacted from every file before upload. Requires confirm: true.',
    {
      description: { type: 'string', description: 'Gist description.' },
      files: { type: 'object', additionalProperties: true, description: 'Files as an object mapping filename to content string or { content }.' },
      isPublic: { type: 'boolean', description: 'Create a public gist (default false, secret gist).' },
      confirm: { type: 'boolean', description: 'Must be true to create the Gist.' },
    },
    async (args) => createGist(await client(), {
      description: args.description,
      files: args.files,
      isPublic: args.isPublic === true,
      confirm: args.confirm === true,
    }),
  )

  tool(
    'gh_gist_update',
    'Update an existing GitHub Gist description or files. Secrets are redacted before upload. Requires confirm: true.',
    {
      gistId: { type: 'string', description: 'Gist id.' },
      description: { type: 'string', description: 'New description.' },
      files: { type: 'object', additionalProperties: true, description: 'Files as an object mapping filename to content string or { content }.' },
      confirm: { type: 'boolean', description: 'Must be true to update the Gist.' },
    },
    async (args) => updateGist(await client(), {
      gistId: args.gistId,
      description: args.description,
      files: args.files,
      confirm: args.confirm === true,
    }),
  )
}
