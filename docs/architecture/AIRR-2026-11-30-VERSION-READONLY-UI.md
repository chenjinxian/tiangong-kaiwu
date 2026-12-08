# AIRR — Named Version 只读打开 UI（已批准实现；strict UI canary PASS）

- 标题：Named Version 只读打开 UI（浏览器入口/只读语义）
- 日期：2026-11-30
- Owner：P1 Architecture/Platform + Web/Viewer（**owner 决策批准最小会话内实现**）
- 关联需求：G-H3 “浏览器 UI 只读打开 Named Version”；D5 version-open；ADR-0026
- 预计影响仓：`tiangong-kaiwu`（web/viewer；shared/MS 预计零改动）
- 是否需要 ADR：**视方案**——仅会话内“打开版本”动作不新增 URL/typed tab，
  可先不触发新 ADR；若增加持久版本 URL/typed workspace tab，需 ADR（G2/ADR-0026
  范围）。
- 当前状态：**Approved（owner 2026-11-30）；web/viewer 实现已提交到公开
  审查分支 `p1-phase28-nv-ui-20261130`（未 merge）；严格隔离 Playwright UI
  canary 已 PASS（run `p28-ui-20261130T024523Z`，A/B/C 3/3）。** 本 AIRR
  仍不勾 G1/Gate，不宣称版本 URL/typed tab/ACL/规模或发布完成。

## 1. 目标与验收

- **目标**：在现有 Part Studio 历史面板中，让用户选择一个 Named Version 并以
  **只读**方式打开其真实 checkpoint/changeset；明确显示版本身份与只读语义；
  写操作被 UI 禁用且服务端兜底拒绝。
- **现状缺口**（已实测/代码核对）：
  - Named Version 列表行是纯展示 `<li>`，无打开动作/入口；
  - `use-briefcase-connection` 只下载 latest head，不消费
    `downloadVersionBriefcase`/`openCheckpoint`；
  - 无版本 URL/`WorkspaceRef` 版本字段；
  - 现有 `readonlyBlocked`/相位漂移横幅会把“有意版本只读”误报成“刷新以可写
    重开”；
  - 无 Playwright 版本打开 spec。
- **可观察验收**：
  - 历史面板出现可操作的版本入口（菜单/按钮），点击后打开只读版本；
  - 版本身份显示（NV 名称/id、changeset index、checkpoint ready）；
  - 连接为 `readonly=true`、`briefcaseId=0`、changeset/checkpoint index 精确
    匹配；
  - 写工具/保存/推送/undo 在版本模式禁用；服务端写仍 403/RPC 拒绝；
  - checkpoint 未 ready 显示 409/`Retry-After` 可重试状态，绝不回退 head；
  - head changeset 集合不变、无新写请求；
  - Playwright trace/DOM/网络/IPC 证据齐全。
- **非目标**：可编辑版本 checkout、版本 URL/路由（首切片）、逐用户 ACL
  （X-25）、restore 新 head、新 RPC/schema、Hub/MS 改动、webhook/事件。

## 2. 关联项目能力清单

| 项目/仓 | 现有能力 | 结论 |
|---|---|---|
| web | 历史面板/NV 创建/列表（`PartStudioDock.tsx`、`useNamedVersionActions.ts`、`ImodelsClient`） | **复用/扩展**：增加打开动作与版本状态 |
| viewer | `use-briefcase-connection` latest-head 下载/只读连接 | **扩展**：接受 version target 或经 IPC 打开版本 |
| shared | `LubanIpcInterface.downloadVersionBriefcase` 1.1.0；`openCheckpoint` 类型 | **复用，不改契约** |
| MS | `VersionOpenService`/`downloadVersionBriefcase`/`openCheckpoint` 已实现；P26 已证 | **复用，零改动** |
| Hub | NV/changeset/checkpoint 只读端点、409 语义 | **复用，零改动** |
| worker | checkpoint 生成 | 复用；UI 只消费 ready checkpoint |

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 |
|---|---|---|---|---|
| 版本入口 | 历史面板 NV 行 | 列表已有、动作缺失 | **扩展现有行/菜单** | 不新建版本中心页面 |
| 版本数据流 | `downloadVersionBriefcase` + `openBriefcase`/`openCheckpoint` | 完整（P26 已证） | **复用** | 后端/契约不改 |
| 版本连接 | `use-briefcase-connection` | latest-head only | **扩展** | 增加 version target/readonly 模式 |
| 版本身份 | NV/checkpoint DTO 已有 | 完整 | **复用** | 不加新 Hub 端点 |
| 版本 URL | 无 | 不存在 | **首切片不做** | 避免 typed workspace/ADR 扩大；后续另立 |
| 只读状态 | 现有权限/相位横幅 | 语义不匹配 | **新增 versionReadonly 状态** | 禁止误报“刷新可写” |

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 无跨仓 | 无 | 无 | Playwright strict UI | web 发布 |
| viewer | 内部 option/type 扩展 | 无 | 复用 IPC | viewer 单测 + e2e | 随 web/viewer |
| shared | 不 bump（1.1.0 已冻结） | 无 | 已存在 | shared 单测不变 | 无 |
| MS/Hub | 无 | 无 | 无 | 复用 P26 栈 | 无 |

- 配对 PR：web/viewer 同批；shared/MS 无需配对。
- 若后续增加版本 URL/typed tab：需要 ADR（G2 typed workspace）与接口矩阵
  更新；本 AIRR 首切片不涉及。

## 5. 数据/事务/安全

- 数据事实源：NV → checkpoint 解析由 Hub/MS 现有服务完成；UI 不读 DB。
- 版本只读：服务端 `briefcaseId=0` + readonly 记录 + 写拒绝（P26 已证），
  UI 只做体验层禁用。
- 写租约：版本不取写租约；head 不变。
- 权限：复用现有 session/权限；不宣称逐用户 Hub ACL（X-25）。
- 日志/安全：不记录 token/SAS/宿主路径；版本 id 可显示，不可当权限凭据。
- 失败：409 `CheckpointNotReady` 原样展示并允许重试；404/不支持版本 fail-closed，
  不回退 latest head。

## 6. 性能与渲染

- 只读下载一个版本 briefcase（P26 4 MiB checkpoint 级），不改变 head 连接；
- 不新增渲染管线；“版本只读”横幅/徽标为普通 DOM；
- 大模型/多版本并行未证，作为后续性能项；不宣称规模/SLO。

## 7. 测试证据

- viewer 单测：version target 解析、readonly、写拒绝、head 不变；无版本时行为
  不变。
- web 单测：版本菜单启用条件、versionReadonly 与权限/A-viewOnly/相位漂移
  区分、409 状态。
- 真栈 Playwright（严格 UI）：
  - 隔离 P26 型栈（B-marked iTwin、真实 baseline/MS push/worker checkpoint/NV）；
  - 登录 → Part Studio → 打开历史面板 → 点击 NV → 断言 readonly/briefcaseId 0/
    changeset 1/checkpoint 1/版本横幅/写工具禁用/服务端写拒绝/head 不变；
  - 409 未 ready 场景显示可重试错误，不回退 head；
  - 证据含 trace/DOM/网络/IPC/Hub 前后。
- 失败注入/负路径：missing NV、NV 未 ready、过期 checkpoint、写尝试。
- 不在 AIRR 批准前写实现或伪造 UI 入口。

## 8. 回滚与发布

- 回滚：移除版本菜单/动作与 versionReadonly 分支；latest-head 路径零改动；
  无 schema/数据迁移。
- 发布门：AIRR 批准 + web/viewer 测试 + 隔离 strict UI canary；不改变 Hub/MS
  默认值/契约。
- 兼容：shared 1.1.0 不变；旧客户端不调用新 UI 即无影响。

## 9. 评审结论

- 复用矩阵完成：**是**
- 跨仓影响明确：**是**（web/viewer；shared/MS/Hub 零契约变更）
- P0 例外：不适用（不新增第二套建模/编辑 API）
- ADR：首切片会话内打开**不触发**；持久版本 URL/typed tab 需要 ADR
- Owner 决策：**批准最小会话内实现（2026-11-30 owner session）；不批准版本
  URL/typed tab，不宣称 ACL/规模/生产发布。**
- 结论：**批准实现**；web/viewer only，shared/MS/Hub 零契约变更。

## 10. 实现与本地证据（2026-11-30，公开审查分支）

- 入口：Part Studio 历史面板 NV 行新增「打开此版本」按钮；活动版本显示
  「查看中」徽标；版本横幅显示 NV 名、changeset index、checkpoint ready、
  只读徽标；无版本路由/URL，刷新回 latest-head。
- 连接：viewer `useBriefcaseConnection` 新增内部 `versionTarget`，调用
  `downloadVersionBriefcase`，强制 `openFile(readonly:true)`，fail-closed
  校验 `readonly===true` 且 `briefcaseId===0`；版本身份仅在 openFile 成功后
  发布；409 `CheckpointNotReady` 保留 `code/statusCode`，同目标重试绝不回退
  head；404/未支持仅允许显式退出。latest-head 调用形状不变。
- 写门：版本模式（包括下载中）`writableSession/canEdit` 收口；保存/推送/
  undo/redo/特征提交/自动推送关闭；服务端只读拒绝仍是兜底（P26 已证）。
- 安全前置：切换版本会关闭 head 连接，故打开前先 flush 自动保存；若推送
  在途/失败、`hasPendingTxns` 仍为 true 或查询失败，则拒绝切换并显示错误，
  不静默丢编辑、不回退 head。无法覆盖的边界（自动保存显式关闭、旧上传失败
  且 pending=false、无 head 连接、崩溃/关页）已在实现报告中登记。
- 单元/类型/构建：viewer **18 files / 175 tests**；web **177 files / 2835
  tests**；web `tsc --noEmit`、ESLint、`vite build` 通过（仅既有 >500 kB
  chunk warning）；`git diff --check` 无空白错误。
- **严格隔离 Playwright UI canary：PASS（A/B/C 3/3，run
  `p28-ui-20261130T024523Z`）**。真实 B 标记 iTwin、真实 WA baseline、真实
  MS/native push（index 1→2）、真实 checkpoint-worker（index1 与 index2）、
  NV1/NV2、真实浏览器 web 15300 代理：
  - A：NV1 打开 `data-version-state=ready`，banner NV 名/changeset 1/
    checkpoint 1/只读徽标；连接 `isReadonly=true`、`briefcaseId=0`、
    changeset 1；IPC `downloadVersionBriefcase` target NV1、返回值
    `checkpoint 1`/`readonly=true`，`openBriefcase readonly=true`；服务端
    FeatureOp 返回 `{ok:false}` 只读 RPC 错误（无 HTTP 403）；head
    changesets/NV 不变、tree 不变；退出回写 head（briefcaseId>0，
    changeset 2）。
  - B：NV2 未 ready 时真实 Hub 409（`state=scheduled`、Retry-After 30，
    Hub envelope code 仍为通用 `Conflict`，已记录 B7 gap）；UI 显示
    retryable banner、同 target、无 head fallback/通用连接错误；在 banner
    可见时真实 worker2 完成（4,194,304 B，contentSha256/readback），retry
    到 checkpoint 2 ready；head changesets 不变。
  - C：在 checkpoint 2 成功后创建并删除 NV3（真实 Hub 204/GET 404），
    点击 stale row 得到真实 404 `NamedVersionNotFound`；UI fail-closed，
    无 retry 按钮、仅退出，无 head fallback；head changesets/NV 集合不变。
  - 清理：compose down -v、canary 资源 0、端口释放、隔离栈与 live
    container/volume/network 稳定哈希前后一致、public/private 源不变、
    evidence sanitizer 0 leftovers；浏览器无 pageerror、无 live-port 命中。
- **仍未证/不宣称**：逐用户 ACL、版本 URL/typed tab、规模/HA、release/DR、
  Gate 关闭；Hub 409 公开 envelope 仍是 generic `Conflict`（B7 gap）。
  通过 UI canary **不等于** G-H3 全关闭或 D5/Gate 通过。

> 关联：P1-STATUS §43；ADR-0026（Proposed）；AIRR D5（当前非目标）；
> `AIRR-2026-11-30-CHECKPOINT-READY-OBSERVABILITY.md`（ready 状态）；
> 浏览器评估发现：版本行无打开动作、无版本路由、无 `downloadVersionBriefcase`
> web consumer。
