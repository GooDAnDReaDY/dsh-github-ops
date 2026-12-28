// GitHub Projects v2 GraphQL tools.
function clampLimit(value, fallback, max) {
  const n = Number(value)
  return Math.max(1, Math.min(Number.isFinite(n) ? Math.floor(n) : fallback, max))
}

async function resolveProjectId(client, { projectId, projectNumber, owner, repo, org } = {}) {
  if (projectId) return String(projectId)
  if (projectNumber === undefined || projectNumber === null || projectNumber === '') {
    throw new Error('projectId or projectNumber is required')
  }
  const number = Number(projectNumber)
  if (!Number.isInteger(number) || number <= 0) throw new Error(`invalid projectNumber: ${projectNumber}`)
  const query = org
    ? 'query ResolveOrgProject($login: String!, $number: Int!) { organization(login: $login) { projectV2(number: $number) { id } } }'
    : repo
      ? 'query ResolveRepoProject($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { projectV2(number: $number) { id } } }'
      : 'query ResolveUserProject($login: String!, $number: Int!) { user(login: $login) { projectV2(number: $number) { id } } }'
  const variables = org ? { login: org, number } : repo ? { owner, repo, number } : { login: owner, number }
  const data = await client.graphql(query, variables)
  const project = org ? data?.organization?.projectV2 : repo ? data?.repository?.projectV2 : data?.user?.projectV2
  if (!project?.id) throw new Error(`Project #${number} not found`)
  return project.id
}

export async function listProjects(client, { owner, repo, org, limit = 20 } = {}) {
  const first = clampLimit(limit, 20, 50)
  const f = 'totalCount nodes { id number title closed shortDescription url items { totalCount } }'
  let query, variables, container
  if (org) {
    query = `query OrgProjects($login: String!, $first: Int!) { organization(login: $login) { projectsV2(first: $first) { ${f} } } }`
    variables = { login: org, first }; container = 'organization'
  } else if (owner && repo) {
    query = `query RepoProjects($owner: String!, $repo: String!, $first: Int!) { repository(owner: $owner, name: $repo) { projectsV2(first: $first) { ${f} } } }`
    variables = { owner, repo, first }; container = 'repository'
  } else if (owner) {
    query = `query UserProjects($login: String!, $first: Int!) { user(login: $login) { projectsV2(first: $first) { ${f} } } }`
    variables = { login: owner, first }; container = 'user'
  } else throw new Error('org, or owner/repo, is required')
  const data = await client.graphql(query, variables)
  const conn = data?.[container]?.projectsV2
  const nodes = Array.isArray(conn?.nodes) ? conn.nodes : []
  return {
    target: org || (repo ? `${owner}/${repo}` : owner),
    totalCount: typeof conn?.totalCount === 'number' ? conn.totalCount : nodes.length,
    projects: nodes.map((p) => ({ id: p.id, number: p.number, title: p.title || '', closed: Boolean(p.closed), shortDescription: p.shortDescription || '', url: p.url || '', itemCount: p.items?.totalCount || 0 })),
  }
}

export async function getProjectFields(client, { projectId, owner, repo, org, projectNumber } = {}) {
  const id = await resolveProjectId(client, { projectId, projectNumber, owner, repo, org })
  const query = `query ProjectFields($id: ID!) { node(id: $id) { ... on ProjectV2 { id number title fields(first: 50) { nodes { ... on ProjectV2FieldCommon { id name } ... on ProjectV2Field { dataType } ... on ProjectV2SingleSelectField { dataType options { id name } } ... on ProjectV2IterationField { dataType configuration { iterations { id title startDate duration } } } } } } } }`
  const data = await client.graphql(query, { id })
  const project = data?.node
  if (!project) throw new Error(`project ${id} not found`)
  const nodes = Array.isArray(project.fields?.nodes) ? project.fields.nodes : []
  const fields = nodes.filter(Boolean).map((f) => {
    const out = { id: f.id, name: f.name || '', dataType: f.dataType || '' }
    if (Array.isArray(f.options)) out.options = f.options.map((o) => ({ id: o.id, name: o.name || '' }))
    if (Array.isArray(f.configuration?.iterations)) out.iterations = f.configuration.iterations.map((it) => ({ id: it.id, title: it.title || '', startDate: it.startDate || '', duration: it.duration || 0 }))
    return out
  })
  return { projectId: project.id || id, number: project.number, title: project.title || '', fields }
}

const ITEMS_QUERY = `query ProjectItems($id: ID!, $first: Int!, $after: String) {
  node(id: $id) {
    ... on ProjectV2 {
      items(first: $first, after: $after) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          id contentType
          content {
            __typename
            ... on Issue { number title url state repository { nameWithOwner } }
            ... on PullRequest { number title url state repository { nameWithOwner } }
            ... on DraftIssue { title body }
          }
          fieldValues(first: 50) {
            nodes {
              ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2FieldCommon { id name } } }
              ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2FieldCommon { id name } } }
              ... on ProjectV2ItemFieldDateValue { date field { ... on ProjectV2FieldCommon { id name } } }
              ... on ProjectV2ItemFieldSingleSelectValue { name optionId field { ... on ProjectV2SingleSelectField { id name } } }
              ... on ProjectV2ItemFieldIterationValue { title iterationId field { ... on ProjectV2IterationField { id name } } }
            }
          }
        }
      }
    }
  }
}`

function normalizeProjectItem(node) {
  const content = node.content || {}
  const type = node.contentType || (content.__typename ? String(content.__typename).toUpperCase() : 'DRAFT_ISSUE')
  const fields = {}
  let status = ''
  const values = node.fieldValues?.nodes || []
  for (const v of values) {
    if (!v) continue
    const name = v.field?.name || ''
    if (!name) continue
    let val = null
    if (typeof v.text === 'string') val = v.text
    else if (typeof v.number === 'number') val = v.number
    else if (typeof v.date === 'string') val = v.date
    else if (typeof v.name === 'string') val = v.name
    else if (typeof v.title === 'string') val = v.title
    if (val !== null) {
      fields[name] = val
      if (name.toLowerCase() === 'status') status = String(val)
    }
  }
  return {
    id: node.id,
    type,
    number: content.number || null,
    title: content.title || String(content.body || '').split('\n')[0].slice(0, 120),
    url: content.url || '',
    state: content.state || '',
    repository: content.repository?.nameWithOwner || '',
    fields,
    status,
  }
}

export async function getProjectItems(client, { projectId, owner, repo, org, projectNumber, limit = 50, status } = {}) {
  const id = await resolveProjectId(client, { projectId, projectNumber, owner, repo, org })
  const perPage = clampLimit(limit, 50, 100)
  const wanted = status ? String(status).toLowerCase() : ''
  const items = []
  let after = null
  let totalCount = 0
  for (let page = 0; page < 20 && items.length < perPage; page += 1) {
    const first = wanted ? 50 : Math.min(50, perPage - items.length)
    const data = await client.graphql(ITEMS_QUERY, { id, first, after })
    const conn = data?.node?.items
    if (!conn) {
      if (page === 0) throw new Error(`project ${id} not found`)
      break
    }
    if (typeof conn.totalCount === 'number') totalCount = conn.totalCount
    const nodes = Array.isArray(conn.nodes) ? conn.nodes : []
    for (const node of nodes) {
      if (items.length >= perPage) break
      const item = normalizeProjectItem(node)
      if (wanted && String(item.status || '').toLowerCase() !== wanted) continue
      items.push(item)
    }
    const pageInfo = conn.pageInfo
    if (!pageInfo?.hasNextPage || !pageInfo.endCursor || nodes.length === 0) break
    after = pageInfo.endCursor
  }
  return { projectId: id, totalCount, count: items.length, items }
}

export async function addProjectItem(client, { projectId, contentId, confirm = false } = {}) {
  if (!projectId) throw new Error('projectId is required')
  if (!contentId) throw new Error('contentId is required')
  if (confirm !== true) throw new Error('adding a project item requires confirm: true')
  const mutation = 'mutation AddProjectItem($projectId: ID!, $contentId: ID!) { addProjectV2ItemById(input: {projectId: $projectId, contentId: $contentId}) { item { id } } }'
  const data = await client.graphql(mutation, { projectId, contentId })
  const itemId = data?.addProjectV2ItemById?.item?.id
  if (!itemId) throw new Error('item was not added to the project')
  return { success: true, projectId, contentId, itemId }
}

function buildFieldValueInput(field, rawValue) {
  const type = String(field.dataType || '').toUpperCase()
  if (type === 'SINGLE_SELECT') {
    const options = Array.isArray(field.options) ? field.options : []
    const wanted = String(rawValue).toLowerCase()
    const option = options.find((o) => String(o.id) === String(rawValue) || String(o.name).toLowerCase() === wanted)
    if (!option) throw new Error(`single select option not found for field "${field.name}": ${rawValue}`)
    return { singleSelectOptionId: option.id }
  }
  if (type === 'NUMBER') {
    const n = Number(rawValue)
    if (!Number.isFinite(n)) throw new Error(`invalid number for field "${field.name}": ${rawValue}`)
    return { number: n }
  }
  if (type === 'DATE') {
    const value = String(rawValue || '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`invalid date for field "${field.name}": ${value}`)
    return { date: value }
  }
  if (type === 'ITERATION') {
    const iterations = Array.isArray(field.iterations) ? field.iterations : []
    const it = iterations.find((i) => String(i.id) === String(rawValue) || String(i.title).toLowerCase() === String(rawValue).toLowerCase())
    if (!it) throw new Error(`iteration not found for field "${field.name}": ${rawValue}`)
    return { iterationId: it.id }
  }
  return { text: String(rawValue ?? '') }
}

export async function updateProjectItemField(client, { projectId, itemId, fieldId, value, confirm = false } = {}) {
  if (!projectId) throw new Error('projectId is required')
  if (!itemId) throw new Error('itemId is required')
  if (!fieldId) throw new Error('fieldId is required')
  if (value === undefined || value === null || value === '') throw new Error('value is required')
  if (confirm !== true) throw new Error('updating a project field requires confirm: true')
  const { fields } = await getProjectFields(client, { projectId })
  const field = fields.find((f) => String(f.id) === String(fieldId))
  if (!field) throw new Error(`field ${fieldId} not found on project ${projectId}`)
  const valueInput = buildFieldValueInput(field, value)
  const key = Object.keys(valueInput)[0]
  const varType = key === 'number' ? 'Float' : key === 'date' ? 'Date' : 'String'
  const mutation = `mutation UpdateProjectField($projectId: ID!, $itemId: ID!, $fieldId: ID!, $value: ${varType}!) { updateProjectV2ItemFieldValue(input: {projectId: $projectId, itemId: $itemId, fieldId: $fieldId, value: {${key}: $value}}) { projectV2Item { id } } }`
  const data = await client.graphql(mutation, { projectId, itemId, fieldId, value: valueInput[key] })
  return {
    success: true,
    projectId,
    itemId: data?.updateProjectV2ItemFieldValue?.projectV2Item?.id || itemId,
    fieldId,
    fieldName: field.name,
    value: valueInput[key],
  }
}
