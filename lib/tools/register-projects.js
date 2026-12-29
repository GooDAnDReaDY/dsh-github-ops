import { listProjects, getProjectItems, addProjectItem, updateProjectItemField } from './projects.js'

const REPOSITORY = {
  repository: { type: 'string', description: 'Repository as "owner/repo". Omit to use the default from settings.' },
  profile: { type: 'string', description: 'Connection profile name from profilesJson.' },
}

export function registerProjectsTools({ tool, asRepo, client, liveConfig }) {
  const repoParams = (extra = {}) => ({ ...REPOSITORY, ...extra })

  tool(
    'gh_project_list',
    'List GitHub Projects v2 for an organization (org) or a repository (owner/repo): id, number, title, short description, url, item count. Read-only.',
    repoParams({
      org: { type: 'string', description: 'Organization login for organization-level projects.' },
      limit: { type: 'number', description: 'Max projects (default 20, max 50).' },
    }),
    async (args) => {
      if (args.org) return listProjects(await client(), { org: args.org, limit: args.limit })
      const { owner, repo } = await asRepo(args, liveConfig())
      return listProjects(await client(), { owner, repo, limit: args.limit })
    },
  )

  tool(
    'gh_project_items',
    'List GitHub Projects v2 items (Issue, PR, DraftIssue) with parsed field values; optional status filter. Read-only.',
    repoParams({
      projectId: { type: 'string', description: 'Project node ID.' },
      projectNumber: { type: 'number', description: 'Project number (with owner/org when projectId is omitted).' },
      org: { type: 'string', description: 'Organization login for organization-level projects.' },
      status: { type: 'string', description: 'Filter items by Status value.' },
      limit: { type: 'number', description: 'Max items (default 50, max 100).' },
    }),
    async (args) => {
      let owner = ''
      let repo = ''
      if (!args.projectId && !(args.org && args.projectNumber)) {
        const resolved = await asRepo(args, liveConfig())
        owner = resolved.owner
        repo = resolved.repo
      }
      return getProjectItems(await client(), {
        projectId: args.projectId, owner, repo, org: args.org,
        projectNumber: args.projectNumber, limit: args.limit, status: args.status,
      })
    },
  )

  tool(
    'gh_project_item_add',
    'Add an Issue or Pull Request to a GitHub Projects v2 board by node IDs. Requires confirm: true.',
    repoParams({
      projectId: { type: 'string', description: 'Project node ID.' },
      contentId: { type: 'string', description: 'Issue or Pull Request node ID.' },
      confirm: { type: 'boolean', description: 'Must be true to add the item.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('adding a project item requires confirm: true')
      return addProjectItem(await client(), { projectId: args.projectId, contentId: args.contentId, confirm: true })
    },
  )

  tool(
    'gh_project_item_update',
    'Update a field value of a GitHub Projects v2 item (status move, text, number, date, iteration). Resolves the field schema and single-select option names. Requires confirm: true.',
    repoParams({
      projectId: { type: 'string', description: 'Project node ID.' },
      itemId: { type: 'string', description: 'Project item node ID.' },
      fieldId: { type: 'string', description: 'Field node ID (from project fields).' },
      value: { type: 'string', description: 'New value: option name/id, text, number as string, YYYY-MM-DD date or iteration title/id.' },
      confirm: { type: 'boolean', description: 'Must be true to update the field.' },
    }),
    async (args) => {
      if (args.confirm !== true) throw new Error('updating a project item field requires confirm: true')
      return updateProjectItemField(await client(), {
        projectId: args.projectId, itemId: args.itemId, fieldId: args.fieldId, value: args.value, confirm: true,
      })
    },
  )
}
