# 📦 @goodandready/dsh-github-ops

<div align="center">

<h3>面向 DeepSeek Harness 的高级 GitHub 操作、发布、CI 运行、密钥与净化镜像套件</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/@goodandready/dsh-github-ops"><img src="https://img.shields.io/npm/v/@goodandready/dsh-github-ops.svg?style=for-the-badge&color=6366f1&labelColor=1e1b4b" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/GooDAnDReaDY/dsh-github-ops.svg?style=for-the-badge&color=10b981&labelColor=064e3b" alt="license"></a>
  <a href="https://github.com/topics/dsh-plugin"><img src="https://img.shields.io/badge/DSH-Plugin-8b5cf6.svg?style=for-the-badge&labelColor=2e1065" alt="DSH Plugin"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node-20%2B-f59e0b.svg?style=for-the-badge&labelColor=451a03" alt="Node version"></a>
</p>

<p align="center">
  <a href="https://goodandready.app/"><img src="https://img.shields.io/badge/作者全部项目-goodandready.app-ff4500.svg?style=for-the-badge&logo=rocket&logoColor=white&labelColor=1a1a2e" alt="作者全部项目"></a>
</p>

<p align="center">
  <a href="README.md"><b>🇬🇧 English</b></a> •
  <a href="README.zh.md"><b>🇨🇳 中文说明</b></a> •
  <a href="README.ru.md"><b>🇷🇺 Русский</b></a>
</p>

<table align="center">
  <tr>
    <td align="center">
      ⭐ <strong>如果您喜欢这个插件，请在 GitHub 上为它点亮 Star</strong> — 这能让我知道插件对您有用，并鼓励我继续开发和维护它。
      <br><br>
      🐛 <strong>如果您发现 Bug 或希望增加功能</strong>，请使用任意语言在 GitHub 上提交 Issue — 我会评估您的建议，并在后续版本中实现有价值的改进。
    </td>
  </tr>
</table>

</div>

---

面向 [DeepSeek Harness](https://github.com/topics/dsh-plugin) 的 GitHub 操作插件：发布（release）、
标签（tag）、受保护的通用 API 直通、工作流运行、密钥，以及经过净化的镜像发布。

插件的存在理由：发布流水线需要现有 GitHub 插件没有提供的能力——首先是 release 和 tag，
其次是只发布**产品**、而不是整个开发树的 GitHub 镜像。

> **已发布。** 版本会发布到 npm 与 GitHub 镜像；版本历史见 `CHANGELOG.md`。

## 安装

```bash
dsh plugin --profile web add @goodandready/dsh-github-ops
```

需要在 DSH 凭据服务中保存 GitHub token。默认凭据名为 `GITHUB_TOKEN`，插件设置里只保存
这个**名称**。

## 设置

| 设置 | 默认值 | 含义 |
|---|---|---|
| `tokenEnv` | `GITHUB_TOKEN` | 依次在 DSH 凭据、环境变量与 `gh` CLI 中查找该名称；取值本身不写入设置。 |
| `tokenSource` | `auto` | 访问来源：`auto` 依次尝试 DSH 凭据、环境变量与 `gh` CLI 会话；可固定为 `credentials`、`env` 或 `gh`。 |
| `defaultRepository` | 空 | 未传 `repository` 时使用的 `owner/repo`。 |
| `baseUrl` | `https://api.github.com` | API 地址，GitHub Enterprise 时修改。 |
| `profilesJson` | *(空)* | 可选的 JSON 数组/对象连接配置：`name`、`host`、`baseUrl`、`tokenEnv`、`tokenSource`、`defaultRepository`。只保存凭据名称，绝不保存令牌。 |
| `activeProfile` | *(空)* | profilesJson 中的显式配置名称；留空则按 origin remote 主机匹配，再回退到基础设置。 |
| `timeoutMs` | `30000` | 单次请求超时。 |
| `maxRetries` | `2` | 读取失败时的重试次数（写入不重试）。 |
| `reviewRulesJson` | 空 | 以 JSON 覆盖评审规则：`sensitivePaths`、`sensitiveSeverity`、`attentionPaths`、`migrationPaths`、`testsRequired`、`sourcePatterns`、`testPatterns`、`largeDiffLines`。 |
| `reviewPreset` | `default` | 评审规则预设：`default`、`dsh-plugin`、`security-strict` 或 `frontend-ui`。仓库的 `.github/dsh-review.json` 会覆盖它。 |
| `reviewJobTimeoutMs` | `120000` | 后台评审任务的最长运行时间。 |
| `prSummaryLocale` | `en` | 生成 PR 摘要与外部 issue 草稿的默认语言：`en`、`zh` 或 `ru`。 |
| `cacheTtlMs` | `60000` | 读取结果在内存缓存中的存活时间。写入始终访问网络并清空缓存；设为 `0` 关闭缓存。 |
| `interceptLinks` | `false` | 允许会话中点击的 `github.com` 链接记录仓库，供 Source Control 标签页与侧边栏面板跟随。无论如何链接都会在浏览器中打开。 |
| `showWorktreeButton` | `true` | 在 PR 审查工作区显示 Open in Worktree 按钮和内联确认表单。 |
| `showProjectsTab` | `true` | 在侧边栏 GitHub 面板显示 Projects v2 标签页与权限诊断。 |
| `showActionsHealth` | `true` | 在 Actions 标签页显示 Health & Caches 开关与 CI 指标。 |
| `showSecurityFixButton` | `true` | 在安全标签页显示 Fix with Agent 按钮与修复摘要。 |
| `showHygieneMode` | `true` | 在矩阵标签页显示 Status / Hygiene 模式切换和 Only with issues 过滤器。 |
| `showAutoMergeBadge` | `true` | 在 PR 审查工作区显示 Auto-merge 和 In Queue 标记。 |
| `showReviewChecklist` | `true` | 在 PR 审查工作区显示可折叠的 Review Checklist 与当前配置。 |
| `showShareGistButton` | `true` | 在 CI 诊断和更新日志预览中显示 Share as Gist 按钮。 |
| `showRunArtifacts` | `true` | 在 Actions 标签页的 CI 运行卡片中显示包含大小和过期时间的产物列表。 |
| `showPrStack` | `true` | 在 PR 审查工作区显示包含父/子 PR 链接的栈导航条。 |
| `showProfileSelector` | `true` | 在侧边栏 GitHub 面板头部显示当前连接配置和选择器。 |
| `showCodeowners` | `true` | 在 PR 审查工作区显示变更文件所需的 CODEOWNERS 所有者。 |
| `showInboxActions` | `true` | 在收件箱标签页显示 Actionable only 过滤器和 Mark read 按钮。 |
| `guidance` | `true` | 在系统提示中加入一段关于本插件的简短说明。 |
| `guidanceText` | *(空)* | 用自定义文本替换该说明。 |
| `oauthClientId` | 公开的 `gh` CLI 应用 | `gh_auth_login` 使用的 OAuth 应用。 |
| `oauthScope` | `repo workflow gist read:org` | `gh_auth_login` 请求的权限范围。 |
| `oauthClientSecretRef` | *(空)* | 可选的、保存 OAuth 客户端密钥的凭据名称。 |
| `accessFile` | `$DSH_HOME/github-ops-auth.json` | `gh_auth_login` 保存登录信息的位置（权限 `0600`）。 |

## 工具

### Release

| 工具 | 作用 |
|---|---|
| `gh_release_list` | 按时间倒序列出 release（只读）。 |
| `gh_release_view` | 按 tag 读取单个 release：标记、说明、附件（只读）。 |
| `gh_release_create` | 为 tag 创建 release，可指定 commit。 |
| `gh_release_edit` | 修改标题、说明、draft/prerelease，以及**哪个 release 是 latest**。 |
| `gh_release_delete` | 删除 release（需要 `confirm: true`）。 |
| `gh_release_asset_list` | 列出 release 关联的资源附件（大小与下载量）（只读）。 |
| `gh_release_asset_upload` | 上传文件附件（.tgz、二进制等）至已有 release（需要 `confirm: true`）。 |
| `gh_release_asset_delete` | 按资源 ID 删除 release 附件（需要 `confirm: true`）。 |
| `gh_release_checksums` | 以流式方式计算本地文件的 SHA-256 并上传规范的 `SHA256SUMS.txt` 到 release（需要 `confirm: true`）。 |
| `gh_release_notes_generate` | 根据 PR 与提交自动生成 release notes（只读）。 |

`gh_release_edit` 配合 `makeLatest: true` 是保持仓库徽章指向当前版本的关键一步：之后再创建
旧版本的 release 会把 “Latest” 移回旧版本。

### Tag

| 工具 | 作用 |
|---|---|
| `gh_tag_list` | 列出 tag 及其 commit SHA（只读）。 |
| `gh_tag_get` | 按名称读取单个 tag：commit SHA 与对象类型（只读）。 |
| `gh_tag_create` | 创建 tag；带 `message` 时创建附带注释的 tag。 |
| `gh_tag_delete` | 删除 tag（需要 `confirm: true`）。 |

### 通用 API

`gh_api` 用于覆盖类型化工具未涉及的接口（refs、rulesets、organization、gist）。读取无需确认；
`POST`/`PATCH`/`PUT`/`DELETE` 需要 `confirm: true`。删除仓库、转移仓库、删除组织会被直接拒绝——
这类操作无法靠一次确认变得安全。

### Issue 与 Pull Request

| 工具 | 作用 |
|---|---|
| `gh_issue` | 列出或读取 issue（`action: list/get/comments`）；PR 以 `kind: "pr"` 返回。 |
| `issue_open`、`issue_comment`、`issue_close` | 创建 issue、评论、关闭（可带原因）。 |
| `gh_search` | 使用 GitHub 搜索语法检索 issue 与 PR（独立配额）。 |
| `pr_create`、`pr_update` | 从 head 分支创建 PR；修改标题、正文、状态或目标分支。 |
| `pr_merge` | 合并 PR（merge/squash/rebase），可选择删除 head 分支。 |
| `review_post` | 发布评审：一条汇总评论，或按行内联评论。 |
| `gh_pr_auto_merge` | 通过 GraphQL 启用、禁用或将 PR 加入自动合并队列（`action`: `enable`、`disable`、`enqueue`；`mergeMethod`: `MERGE`、`SQUASH`、`REBASE`；需要 `confirm: true`）。若仓库未启用 Auto-Merge 或 Merge Queue，返回结构化错误。 |
| `gh_review` | PR 审查包：元数据、区域、截断 diff、评论、CI 以及基于当前配置和 `.github/dsh-review.json` 的确定性发现与 `checklist`。 |
| `gh_checks` | 某个提交的 check runs、旧式状态与统一结论。 |
| `ci_run` | 对 PR 做一次性评审，返回基于规则的结论、当前配置信息与结构化 checklist。 |
| `pr_review_threads` | 列出代码审查讨论主题及其评论与解决状态（只读）。 |
| `pr_thread_reply` | 按 threadId 或 commentId 回复审查主题评论（需要 `confirm: true`）。 |
| `pr_thread_resolve` | 标记代码审查主题为已解决或重新打开（需要 `confirm: true`）。 |
| `gh_pr_worktree_checkout` | 将 PR head（含 fork 的 `refs/pull/<n>/head`）拉取到隔离 git worktree（需要 `confirm: true`）。 |
| `gh_pr_stacks` | 根据开放 PR 的 base/head 分支检测 PR 栈（线性与分支）、环和孤立 PR（只读）。 |
| `gh_pr_stack_sync` | 预览或更新 `<!-- dsh-stack:start/end -->` 标记之间的栈导航块；默认 `dryRun: true`，写入需 `dryRun: false` 与 `confirm: true`。 |
| `gh_pr_retarget` | 将栈中的 PR 重新指向新的 base 分支（需要 `confirm: true`）。 |
| `gh_codeowners_check` | 将变更文件与 CODEOWNERS 匹配，并按近期历史推荐审查者，排除 PR 作者和机器人（只读）。 |
| `gh_triage_external_issues` | 扫描外部 GitHub issue，并生成（`sync: true` 且 `confirm: true` 时创建）规范的 Gitea issue。Gitea 访问来源于 DSH 凭据或 `GITEA_TOKEN`，绝不读取主机路径。 |
| `gh_issue_mirror_sync` | 在 GitHub issue 与 Gitea issue 之间双向同步评论与状态（默认仅预览；变更需要 `confirm: true`）。 |

### 镜像发布

| 工具 | 作用 |
|---|---|
| `gh_mirror_check` | 只读计划：哪些产品文件会进入镜像、多少文件会留在原地、以及为何必须拒绝发布。 |
| `gh_mirror_publish` | 发布净化后的树：在镜像分支之上一个提交，fast-forward，**绝不 force**。`dryRun: true` 仅预览；写入需要 `confirm: true`。 |

白名单取自包清单自身的 `files`，加上 `.gitignore`、`LICENSE`、README 三件套、
`CHANGELOG.md` 和 `cordis.patch.yml`。即使清单里列了 `docs/**` 与代理说明文件也会被禁止；
只发布会进入 allowlist 的产品文件。

### 工作流运行

| 工具 | 作用 |
|---|---|
| `gh_run_list`、`gh_run_view` | 列出运行（可按分支、工作流、状态过滤）与读取单个运行。 |
| `gh_run_jobs` | 作业及其步骤，并单独列出失败的步骤——通常足以定位失败原因。 |
| `gh_run_rerun`、`gh_run_cancel` | 重跑全部或仅失败作业；取消进行中的运行（需要 `confirm: true`）。 |
| `gh_run_logs` | 返回日志压缩包地址：GitHub 以 302 指向 zip，不会把二进制拉进对话。 |
| `gh_run_dispatch` | 触发附带输入参数的 workflow_dispatch 工作流（需要 `confirm: true`）。 |
| `gh_run_log_summary` | 提取失败步骤的精简日志摘要（去除 ANSI 代码并脱敏令牌）（只读）。 |
| `gh_actions_health` | CI 健康分析：成功率、不稳定提交/分支、P50/P95 时长趋势、失败最多的 workflow/jobs（只读）。 |
| `gh_actions_caches` | 列出 Actions 缓存及使用摘要（MB / 10 GB 上限）（只读）。 |
| `gh_actions_cache_delete` | 按 id 或 key 删除 Actions 缓存（需要 `confirm: true`）。 |

### 仓库设置

| 工具 | 作用 |
|---|---|
| `gh_variable_list/set/delete` | Actions 变量，仓库级或按环境。 |
| `gh_secret_list/set/delete` | Actions 密钥。写入使用 sealed-box 加密，需要可选的 `tweetnacl`；缺失时会明确说明需要安装什么，而不是写入无效值。 |
| `gh_ruleset_list/view/apply/delete` | 仓库 ruleset：读取、创建、更新、删除。 |
| `gh_branch_protection_get/set/delete` | 经典分支保护：必需评审、状态检查、管理员强制、force push 与删除开关。 |

### 插件设置卡片

设置在插件自己的页面上（插件列表座位 `plugins.item`，并保留行座位与旧版
`settings.plugin.item`）：凭据名称、默认仓库、API 地址、请求超时。卡片会检查设置快照的
**状态**，在设置服务不可用时明确说明，而不是画出一个看似可用的表单。

### 报告

| 工具 | 作用 |
|---|---|
| `gh_repo_report` | 一次调用给出仓库全貌：概览、最新 Release、打开的 Issue、近期提交、主要贡献者。某一部分失败只影响该部分，不会让整份报告失败。 |
| `gh_weekly_digest` | 时间窗口内发生了什么：Release、新 Issue、已合并或关闭的 PR、提交。PR 单独统计，不会被当作“新 Issue”。 |
| `gh_notifications` | 账号的关注队列——提及、评审请求、指派——按原因分组。 |
| `gh_repo_health` | 透明的维护评分：五个加权维度，每项都带证据，另有风险与具体下一步。它是基于公开信号的启发式判断，不是安全审计。 |
| `gh_compare` | 两个仓库并排比较，给出星标、Fork、打开 Issue 的数值差异。 |
| `gh_contributors` | 按提交数排列的主要贡献者。 |
| `gh_user_repos` | 用户或组织的仓库，按星标排序。 |
| `gh_trending` | 近期创建的热门仓库，可按语言筛选（消耗搜索配额）。 |
| `gh_commits` | 近期提交，可按时间与分支过滤。 |
| `gh_help` | 本插件的全部工具，按领域分组，由注册表生成，不会过期。 |

### GitHub Packages 与 GHCR

| 工具 | 作用 |
|---|---|
| `gh_package_list` | 列出组织或用户的包（默认 container；404 时 orgs → users 回退）。 |
| `gh_package_versions` | 列出包版本，包含容器标签、创建时间与 untagged 标记。 |
| `gh_package_version_delete` | 按 id 删除包版本（需要 `confirm: true`；令牌需要 `delete:packages`）。 |
| `gh_package_prune_untagged` | 默认 dry-run；仅在 `dryRun: false` 且 `confirm: true` 时删除超过 N 天的 untagged 容器版本；绝不删除带标签的版本。 |

### 通知收件箱

| 工具 | 作用 |
|---|---|
| `gh_notifications_list` | 列出按 high/normal/low 优先级排序的通知，包含仓库、类型、编号与未读状态；支持按原因和仓库过滤（只读）。 |
| `gh_notification_read` | 将通知线程标为已读（需要 `confirm: true`）。 |
| `gh_notification_mute` | 静音通知线程（需要 `confirm: true`）。 |

### Actions 产物、SBOM 与 Attestations

| 工具 | 作用 |
|---|---|
| `gh_artifact_list` | 列出工作流运行的产物：id、名称、大小、过期时间与归档链接（只读）。 |
| `gh_artifact_download` | 将产物 zip 下载到绝对本地目录，带 `maxBytes` 限制，且重定向主机不发送 `Authorization` 头（需要 `confirm: true`）。 |
| `gh_artifact_delete` | 按 id 删除工作流产物（需要 `confirm: true`）。 |
| `gh_repo_sbom` | 汇总 Dependency Graph 的 SPDX SBOM（包、许可证、生态），可选保存完整 JSON；404 优雅降级（只读）。 |
| `gh_attestations_list` | 针对严格的 `sha256:<64 hex>` 摘要列出 attestations：predicateType、bundle 元数据与验证状态；404 返回空列表（只读）。 |

### GitHub Gists

| 工具 | 作用 |
|---|---|
| `gh_gist_list` | 列出当前用户的 Gist：id、描述、可见性、文件与链接。 |
| `gh_gist_get` | 读取 Gist，输出上限 100 KB（超出时 `truncated: true`）。 |
| `gh_gist_create` | 默认创建 secret Gist（仅显式 `isPublic: true` 时为公开）；上传前从每个文件清除密钥；需要 `confirm: true`。 |
| `gh_gist_update` | 更新 Gist 描述或文件，同样清除密钥；需要 `confirm: true`。 |

面板中 CI 诊断与更新日志预览的 **Share as Gist** 按钮通过 `POST /dsh-github-ops/gist`（仅可信写入）
创建 secret Gist，清除令牌与私钥，复制链接到剪贴板并显示 toast 通知。

### 环境、部署与矩阵

| 工具 | 作用 |
|---|---|
| `gh_environment_list` | 部署环境及其保护规则和等待计时（只读）。 |
| `gh_deployment_list` | 按环境、ref、sha 或任务筛选部署（只读）。 |
| `gh_deployment_status_list` | 单个部署的状态列表（只读）。 |
| `gh_deployment_create` | 为 ref 创建部署。 |
| `gh_deployment_status_create` | 为部署添加状态。 |
| `gh_matrix_status` | 组织仓库矩阵：release、npm 版本、CI 与 issue。`refresh: true` 会先清空缓存。 |
| `gh_hygiene_audit` | 跨仓库卫生审计：分支保护/ruleset、社区文件、陈旧分支、旧 draft release、安全功能；只读，权限不足标记 unknown。 |

### 更多工具

| 工具 | 作用 |
|---|---|
| `gh_repo`, `gh_file`, `gh_repo_search`, `gh_repo_create`, `gh_repo_edit` | 仓库元数据、文件内容、搜索、创建与编辑。 |
| `gh_issue_search`, `gh_explore`, `gh_find_repos` | 全局 issue/仓库搜索与多轴主题探索。 |
| `pr_apply_suggestion`, `gh_pull_commit_signatures`, `gh_generate_pr_summary` | 应用评审建议、审计提交签名、生成 PR 摘要。 |
| `gh_discussion_list`, `gh_discussion_view`, `gh_discussion_create`, `gh_discussion_comment` | 通过 GraphQL 访问 GitHub Discussions；创建与评论需要 `confirm: true`。 |
| `gh_changelog_generate`, `gh_community_scaffold`, `gh_release_preflight` | Conventional changelog、社区健康文件脚手架、发布前审计。 |
| `gh_security_alerts`, `gh_dependabot_alert_view`, `gh_token_audit` | Dependabot/CodeQL/secret scanning 警报与 token 权限诊断。 |
| `gh_security_remediation_plan` | 为 Dependabot、Code scanning 或 Secret scanning 警报生成结构化修复计划与 Agent 提示；发现已有 Dependabot PR，并始终脱敏密钥与请求头（只读）。 |
| `gh_webhook_simulate` | 规范 webhook 负载模拟；向 `targetUrl` 投递需要 `confirm: true`。 |
| `gh_run_diagnose`, `gh_run_failure_inspector` | 基于失败步骤日志的结构化 CI 故障诊断。 |
| `gh_mirror_status`, `gh_mirror_sync` | 镜像状态与净化镜像同步。 |

### GitHub Projects v2

| 工具 | 作用 |
|---|---|
| `gh_project_list` | 列出组织或仓库的 Projects v2（只读）。 |
| `gh_project_items` | 列出项目条目及解析后的字段（Issue/PR/DraftIssue），可按状态过滤并分页（只读）。 |
| `gh_project_item_add` | 将 Issue/PR 添加到项目（需要 `confirm: true`）。 |
| `gh_project_item_update` | 更新项目字段（状态、文本、数字、日期、迭代），自动解析字段结构与选项（需要 `confirm: true`）。 |

### 文件与分支

无需本地检出即可发布内容：提交按 git 的方式组装。

| 工具 | 作用 |
|---|---|
| `gh_repo_tree` | 指定 ref 的文件树，默认递归，并给出截断标志——比逐层遍历目录便宜得多。 |
| `gh_push_files` | 向分支提交文件：blob → 基于分支树的 tree → commit → 移动 ref。分支不存在会创建。`force` 绝不隐含，且需要 `confirm: true`。 |
| `gh_upload_project` | 创建仓库、发布文件并可选地打开 PR——一次调用。仓库已存在时直接使用，而不是失败。 |
| `gh_delete_file` | 删除单个文件（先解析 blob sha）。需要 `confirm: true`。 |
| `gh_delete_branch` | 删除分支。需要 `confirm: true`。 |

### 账号与登录

| 工具 | 作用 |
|---|---|
| `gh_auth_login` | 启动 GitHub device flow 登录：返回短码与供人工确认的网址。 |
| `gh_auth_finish` | 收取已启动的登录。授权值写入本插件自己的文件（权限 `0600`），绝不会出现在工具结果里。 |
| `gh_auth_status` | 访问来源（凭据、环境变量、本插件登录、`gh` CLI）、账号、已授权范围与剩余速率限制。 |
| `gh_auth_logout` | 忘记本插件保存的登录；其他来源不受影响。需要 `confirm: true`。 |

## 后台评审与斜杠命令

`gh_review_job` 立即返回任务 id，`gh_review_job_status` 读取结果。宿主提供任务注册表时，
任务可在界面中查看与取消；否则在插件内部运行。

斜杠命令是人类的快捷入口：`/pr create [title]`、`/review [number]`、
`/issue new <title> | list | show <number>`、`/gh [分组|工具]`。命令本身**不会**写入 GitHub，
只是把指令交给模型，因此写入仍然经过审批关卡。

## 可靠性

- 读取结果按 `cacheTtlMs` 缓存，因此组合报告或重复列表不会重复消耗速率限制。写入始终访问网络并清空缓存。
- 被取消的回合会取消在途请求，错误会如实说明，而不是伪装成超时。
- 读取会在网络失败、超时或服务端错误时重试；写入从不重试——重复写入是决策，不是意外。
- 每个列表同时会在本地截断，因为 API 有时会忽略请求的分页大小。
- 失败会说明下一步该做什么：缺少凭据、权限范围不足、对象不可见（草稿 Release 只能按 id 访问）、需要重新读取的冲突、需要修正的载荷、可以重试的超时；网络不可达时还会指出 `/etc/hosts` 被写坏。

## 界面

插件提供若干小界面；读取不改变状态，写入通过显式确认或宿主审批：

- **插件卡片中的更新。** 显示已安装与可用版本、更新徽标、明确更新按钮与重启提示。
- **插件卡片中的访问状态。** 来源、账号、权限范围、剩余速率限制与缓存状态。数据来自仅本机可访问的宿主路由，访问值不会进入对话。状态：加载中、未配置（附指引）、正常、错误。
- **Source Control 标签页**（会话视图环）：仓库路径与分支的 ahead/behind、变更分组（冲突、已暂存、已修改、未跟踪）、所选文件的差异面板、进行中的 merge/rebase 提示，以及分支、标签与 stash，并提供提交栏与分支/stash 操作（危险操作会先确认）。
- **侧边栏 GitHub 面板**——同时注册到 better-sidebar 与内置右侧栏。带公开搜索的仓库切换器、带文件预览的 Code 树，以及 Issues、Pull requests、Actions、Projects、Security、Changelog、Inbox、Matrix 标签。Actions 标签包含 Health & Caches 开关（成功率、P95 时长、缓存占用、不稳定工作流、最大缓存）；Projects 按 Status 分组展示 Projects v2 看板；PR 审查工作区提供 Open in Worktree 内联确认表单与切换 Source Control cwd 的提示。 安全标签页提供 Fix with Agent 修复计划（密钥已脱敏）；Matrix 可在 Status 与 Hygiene 之间切换（评分、问题徽章、Only with issues 过滤器）。
- **输入框上方的 Pull Request 条**。当分支存在上游没有的提交时出现；其按钮把指令复制到剪贴板而不是直接写入——调用仍走正常的审批链路。

系统提示中会加入一段关于本插件的简短说明（`guidance`）；会话中点击的 `github.com` 链接可以记录要跟随的仓库（`interceptLinks`，默认关闭）。

## 安全边界

- token 只存在于 DSH 凭据服务，设置中只有名称；
- 读取操作不改变状态；破坏性/不可逆操作（删除文件、分支、标签、release、资产、变量、密钥、ruleset、分支保护，force-push，发布/同步镜像，dispatch/cancel 运行，应用 suggestion，投递 webhook）需要显式 `confirm: true`；普通写入依赖宿主审批机制——本插件不自行运行审批关卡。删除/转移仓库与删除组织会被直接拒绝；
- 客户端不会输出 token，失败以返回值形式报告（`ok: false` 及 `status`、`code`、`rateLimit`），
  不会中断整个回合；
- `gh_review` 的发现是确定性规则：指出需要关注的地方，绝不冒充正确性结论。

## 发布

发布在 worktree 中检查，在隔离测试服务器验证后发布到 npm 与 GitHub 镜像；发布说明见
`CHANGELOG.md`。

## 开发

```bash
npm test        # node --test，不需要 harness，也不访问网络：fetch 是注入的
```

## 许可证

MIT —— 见 [LICENSE](LICENSE)。
