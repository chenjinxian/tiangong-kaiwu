# iTwin.js Core 修改记录（真实台账）

> **命名口径（2026-10-29）**：本台账按时间追加，历史条目中的旧目录名（`web-next`、
> `viewer-next`、`viewer-core`、`web-viewer` 等）只描述当时状态；当前结构为
> `luban-cad/apps/web` + `luban-cad/packages/{shared,viewer,editor}`，见
> `docs/MIGRATION-2026-10-29.md`。

**最后更新**: 2026-12-05
**基准**: upstream master 8bdef3e3cd（5.15.0-dev.2；2026-10-03 同步后基线）
**汇总**: 20 个文件，+10,963 行 / -58 行（2026-09-22 基线快照；5.15 同步后未重算，以逐文件明细为准；不含 `luban-cad/` 与 lockfile）

**统计口径**: `git diff master...dev/luban-cad --stat -- ':!luban-cad' ':!common/config/rush/pnpm-lock.yaml'`（2026-09-22 实测；旧分支名属历史口径）。汇总的 +10,963/-58 为插入/删除行；逐文件括号数字为 `--stat` 变更行数（增+删），两者关系：各文件变更行合计 11,021 = 10,963 + 58。

---

## 0. 2026-11-22：IPC 按连接路由响应（C1 会话隔离）

**动机**：`LocalTransport.send` 向所有 WebSocket 广播；两个页面的 `requestId` 都从 1 开始，A 的响应可能被 B 当成本方结果 resolve，造成跨用户数据泄露/错误写入。

**改动（3 文件）**：

| 文件 | 改动 |
|---|---|
| `core/common/src/ipc/IpcWebSocket.ts` | 新增不可序列化 `ipcConnection` symbol；后端 Response 携带来源 connection；`IpcWebSocketBackend` 处理队列改为 per-connection，慢请求不阻塞其他连接 |
| `core/common/src/ipc/IpcWebSocketTransport.ts` | `InSentOrder.deliver` 在消息上附加来源 connection（symbol 不被 JSON 序列化）；分片重组状态 `_assemblies` 改为 per-connection，关闭连接时清理 |
| `core/backend/src/LocalhostIpcHost.ts` | `LocalTransport.send` 若消息带来源 connection 则只发该连接；无来源的 push 仍广播 |

**边界**：本轮修 Invoke/Response 串线、分片重组与后端处理队列的跨连接共享；进度/Push 的订阅路由仍属 C1.3，未在此改动。

**验证**：`rush build --to @itwin/core-backend` 通过（core-common/core-backend 重建）；双客户端真栈 e2e 仍待 G1 执行。

**回滚**：回退上述三文件即可；无 schema/持久化变化。

---

## 0.1 2026-12-01：pull/merge 入站 changeset 异步门（Stage 0b S6）

**动机**：`BriefcaseDb.pushChanges` 内部 `pullMergePush` 会先下载并 apply 远端 changeset 再上传；产品侧在 push 前做的入站文档版本探测与 core 内部重新解析 latest 之间存在 TOCTOU，远端在探测后推进的 changeset 可能未经版本门就被 apply。

**改动（1 文件）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/BriefcaseManager.ts` | 新增 `@internal` `IncomingChangesetGate`/`IncomingChangesetGateInfo` 与可选 `beforeApplyChangesets` 参数（`PushChangesArgs`、`PullChangesArgs`）；`pullAndApplyChangesets` 在 changeset **下载完成后、任何本地事务反转/native apply 之前**调用该异步门，携带 core 已固定的 target changeset（含 reverse 方向）；抛错即中止，`isPullMerge` 时补 `notifyPullMergeEnd` |

**边界**：门只在下载后、apply 前执行；拒绝会留下已下载的 changeset 文件（briefcase 数据零写）。未改变默认行为（未传参数时逐字旧路径）。

**验证**：`rush build --to @itwin/core-backend` 通过；modeling-server 真 HubMock 用例证明：即使预探测被注入为放行，core 钩子仍对固定 legacy target 拒绝，B 的 changeset/版本记录不变（`DocumentVersionPullProbe.hubmock.test.ts` 8/8）。

**回滚**：回退 `BriefcaseManager.ts` 即可；无 schema/持久化变化。

---

## 0.2 2026-12-05：N9 R4/R15 core commit/read hooks（Stage 0b）

**动机**：editor/direct-edit 守卫只覆盖产品管道；进程内任意代码仍可绕过它们直接调用 raw `EditTxn.saveChanges`、可写库 close（core save-on-close）、`performCheckpoint`，或经中心 ECSql/SQL/元素读取观察外部 changeset apply 的半程状态。本切片在 core 提交/读漏斗上增加**默认 inert**的进程内注册点，由宿主安装策略；未注册时行为逐字不变。

**改动（6 源码文件 + 2 测试 + API report）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/internal/IModelGuardHooks.ts`（新增） | `IModelCommitOperation`（editTxn.saveChanges/onClose、imodelDb.closeIModel、standalone/snapshot.beforeClose、imodelDb.performCheckpoint、internal.schemaSync）、`IModelCommitGuard.beforeCommit`（同步）、`IModelReadOperation`/`IModelReadBarrier.runRead`、set/get、`assertIModelCommitAllowed`、`withInternalIModelCommit`（同步作用域，thenable 泄漏即抛错）、保留返回类型的 `runIModelRead` 重载。未安装时 inert；不捕获/包装宿主错误 |
| `core/backend/src/internal/cross-package.ts` | `export * from "./IModelGuardHooks"`（内部 API 面） |
| `core/backend/src/EditTxn.ts` | `saveChanges` 在 writeable/readonly/indirect 检查之后、native save 之前调用提交守卫；`onClose` 用 WeakSet 标志包住多态 `saveChanges`（editor override 再到 core 时仍报 `editTxn.onClose`） |
| `core/backend/src/IModelDb.ts` | `closeIModel` 兼容 shim、`performCheckpoint`、`StandaloneDb.beforeClose`、`SnapshotDb.beforeClose` 在任何 native save/class-view 写/cache clear 之前调用守卫；`withPreparedStatement`/`withStatement`/`withQueryReader`/`withPreparedSqliteStatement`/`withSqliteStatement` 与 `createQueryReader` 执行批次、`Elements.tryGetElementProps`/`queryElementIdByCode`、`Models.tryGetModelProps` 包读屏障（后三者屏障在既有 try/catch 之外，拒绝不会被吞成 undefined） |
| `core/backend/src/SchemaSync.ts` | `updateDbSchema` 与 `initializeAfterPreflight` 的维护保存用 `withInternalIModelCommit` 标为 `internal.schemaSync` |
| `core/backend/src/rpc-impl/IModelReadRpcImpl.ts` | `queryRows`/`queryBlob` 执行前经 `runIModelRead` |
| `core/backend/src/test/{internal,standalone}/IModelGuardHooks.test.ts`（新增） | 单元：commit/read 语境、internal 作用域、thenable 泄漏、错误不被吞/包装、RPC 两入口；真 StandaloneDb：explicit/implicit/onClose/close/checkpoint/snapshot/internal 标记、全部读面、拒绝与返回值直通 |
| `common/api/core-backend.api.md` | `npm run extract-api` 生成（新增符号均 `@internal`；未手改） |

**边界（显式残差，不作为 R15 完成声明）**：

- 未包装 `prepareStatement` 与单次 `step()`：调用方若只持有 prepared statement 绕开 callback API，仍不在本切片屏障内；后续需 new-API/显式 statement 租约。
- `createQueryReader` 按执行批次入屏障：产品读入口的异步租约会把整个读取（含后续批次）包成可重入，因此产品路径仍受保护；裸 core reader 跨窗口继续迭代时，窗口后的新批次会被拒（不是快照一致性保证）。
- 未覆盖 geometry/tile/font/native 读、未被上述 callback API 触发的直接 native 读写、跨进程/多机写者；这些仍属后续 API 边界。
- `IModelDb.saveChanges` 不另设 hook：它委托 implicit `EditTxn.saveChanges`，避免双计。
- 宿主可在 `internal.schemaSync` 与"无 unsaved changes 的 close 维护"上放行；核心自身不提供外部 apply 的环境级旁路，显式 owner scope 由宿主策略维护。

**验证**：`rush build --to @itwin/core-backend` 通过；`IModelGuardHooks` 定向 24/24（单元 13 + 真库 11）；受影响 core 套件（EditTxn/SnapshotDb/StandaloneDb/IModelElements/IModelModels/QueryReaders/IModelECSql）118/118；core 全套 3078 passing / 129 pending / 15 failing（15 项均为既有 native ACIS/geometry/tile/geolocation 环境失败，与 inert hook 无关）。`extract-api` 仍报告一条**既有** release-tag 错误（`BriefcaseManager.IncomingChangesetGate` 缺 tag，源自 2026-12-01 S6 门）；本次 hook 符号均为 `@internal`，API report 同时补齐该 S6 变更的 `beforeApplyChangesets` 签名。

**回滚**：宿主移除 `setIModelCommitGuard(undefined)`/`setIModelReadBarrier(undefined)`（不安装即 inert）或回退上列文件；无 schema/持久化/ABI 变化。

---

## 1. 修改性质分类

文件数 5 + 1 + 14 = 20；变更行 7,631 + 583 + 2,807 = 11,021（与汇总对账 ✓）。

### 1.1 复活上游已删除的工具（5 文件，7,631 行）

上游 PR #6495（`4aefc17641` "Remove internal test tools from editor package"）删除了内部测试工具；
本 fork 在 `c76e2ab36d` "Integrate old editor modeling tools into v5.9.0-dev.4" 将其复活并持续修补。

文件（`editor/frontend/src/`）：

| 文件 | 变更行 |
|------|--------|
| SketchTools.ts | +2,163 |
| SolidModelingTools.ts | +1,807 |
| SolidPrimitiveTools.ts | +1,784 |
| ModifyCurveTools.ts | +969 |
| ElementGeometryTool.ts | +908 |
| **小计** | **7,631** |

> 口径说明：已知事实库曾记本类 "~9,400 行"，系含同 commit 配套文件（TransformElementsTool、EditBuiltInCommand、Editor.json、verify-config.sh 等）的宽口径；上表 5 文件 `--stat` 实测合计为 7,631，本台账按逐文件实测计。

### 1.2 共享接口扩展（高风险，同步易碎）（1 文件，583 行）

- `editor/common/src/EditorBuiltInIpc.ts`（+583）—— 扩展编辑器前后端 IPC 接口。上游同文件改动即冲突；且任何上游对接口实现方（如 `IpcAppFunctions`）加方法都会波及本 fork 的实现类，见 §2。

### 1.3 上游文件修补（14 文件，2,807 行）

对上游存续文件的修补与 fork 新增配套（同一修改面内的其余 14 个文件）：

**a) editor 前端/后端源码修补（6 文件，1,317 行）**

| 文件 | 变更行 | 说明 |
|------|--------|------|
| `editor/frontend/src/TransformElementsTool.ts` | +511 | 含 import 修复（补齐 Id64Array/Code/ColorDef 等缺失导入） |
| 私有 `modeling-server` 的编辑命令配套（仓外） | +736 | 与 1.1 同 commit（`c76e2ab36d`）的后端配套 |
| `editor/frontend/src/DeleteElementsTool.ts` | +42 | |
| `editor/frontend/src/EditTool.ts` | +16 | |
| `editor/frontend/src/EditToolIpc.ts` | +6 | |
| `editor/frontend/src/editor-frontend.ts` | +6 | 工具导出入口 |
| **小计** | **1,317** | |

**b) editor 配置 / 文档 / 脚本（3 文件，1,239 行）**

| 文件 | 变更行 | 说明 |
|------|--------|------|
| `editor/frontend/src/public/locales/en/Editor.json` | +411 | 复活工具的 locale 串 |
| `editor/EDITOR_MODULE_ANALYSIS.md` | +717 | fork 新增分析文档（`c76e2ab36d`） |
| `editor/verify-config.sh` | +111 | fork 新增校验脚本（`c76e2ab36d`） |
| **小计** | **1,239** | |

**c) rush / monorepo 配置（4 文件，247 行）**

| 文件 | 变更行 | 说明 |
|------|--------|------|
| `common/config/rush/browser-approved-packages.json` | +192 | rush 依赖准入清单（rush update 产物） |
| `rush.json` | +51 | luban-cad 项目注册 + reviewCategory（`224b47a213`） |
| `common/config/rush/common-versions.json` | +2 | `@types/react` 17→18 preferred version |
| `common/config/rush/repo-state.json` | +2 | rush update 产物 |
| **小计** | **247** | |

**d) 私有 `modeling-server` 小修（1 文件，4 行，仓外）**

| 文件 | 变更行 | 说明 |
|------|--------|------|
| 私有 `modeling-server` 的 checkpoint 实现（仓外） | +4 | V2 Checkpoint 认证/自愈修复（`91b94097e1`） |
| **小计** | **4** | |

1.3 合计：6 + 3 + 4 + 1 = **14 文件**；1,317 + 1,239 + 247 + 4 = **2,807 行**。

---

## 2. 同步维护成本

每次 upstream 同步的已知坑清单见 `luban-cad/docs/UPSTREAM_SYNC.md` §「冲突处理经验（2026-09 同步 5.9→5.14 时踩过的坑）」，共 6 条：

1. **lockfile 冲突**：`pnpm-lock.yaml` 不手工合并，取 master 版后 `rush update` 重新生成；
2. **`ensureConsistentVersions` 版本不一致**：occ 各包依赖版本对齐上游；
3. **dev 版包 peerDep 找不到**：workspace 内显式声明 `workspace:*`；
4. **接口新增方法**：上游给 `IpcAppFunctions` 等接口加方法时，本仓实现类须补实现——**这正是 §1.2 接口扩展的风险变现路径**；
5. **依赖小版本升级的类型收紧**：vitest/react-query/@types/react/iTwinUI 局部小修；
6. **git 邮箱策略**：本地操作 `--bypass-policy` 跳过。

**本周实例（坑 #4 的实况预演）**：上游合并后 `IpcAppFunctions` 新增 `cancelPushChangesRequest`（`core/common/src/IpcAppProps.ts:219`），导致本仓 `AppFunctionIpcHandler`（实现该接口）编译失败，由 `8feafd5efc` "Fix luban-cad compile errors and update lockfile after master merge" 补 no-op 实现（私有 `modeling-server` 的 IPC 处理器，仓外）。此类破损与 §1.2 的共享接口扩展同属一个风险类：**只要 fork 持有上游共享接口的扩展或实现，上游每次接口演进都是一次强制跟进**。

---

## 3. 战略建议

将 §1.1 类（复活的 editor 工具，7,631 行）连同 §1.2 的接口扩展逐步**迁出上游 `editor/` 目录，收编至 luban-cad 独立包**，使上游 editor 包回归零修改面，把同步税从"每轮合并持续冲突"降为"独立包自行演进"。

本文件只记事实台账，一事一源，不重复战略推理。

> **2026-10-22 落地**：editor 模块整体收编 luban-cad（用户裁决——上游不会再更新建模功能），
> §1.1/§1.2/§1.3a/b 全部 editor 面随 `itwinjs-core/editor/*` 迁入 `luban-cad/packages/editor/`
> 成为第一方包（包名暂保 `@itwin/editor-*`），**editor 模块自此不再是 fork 修改而是
> luban-cad 自有实现，fork 内不再维护**；后续 subtree pull 带回上游 editor/ 的删除流程
> 见 `docs/UPSTREAM_SYNC.md`「editor/ 收编检查单」。详见 §5 台账末行。

---

## 4. 自动生成文件

以下文件由 rush/pnpm 自动生成，不属于手写代码修改：

| 文件 | 说明 |
|------|------|
| `common/config/rush/pnpm-lock.yaml` | rush update 自动生成（**已从本台账 20 文件统计中排除**） |
| `common/config/rush/repo-state.json` | rush update 自动生成（其变更计入上表 1.3c，非手写） |
| `common/config/rush/browser-approved-packages.json` | rush 自动维护（其变更计入上表 1.3c，非手写） |
| `pnpm-lock.yaml`（根目录） | rush update 自动生成；上游已删根 lockfile，本 fork 跟随删除 |

---

## 5. 台账快照（2026-09-22）后追加修改（按时间序）

§1 的分类与统计为 2026-09-22 快照口径；此后新增的对上游存续文件的修改逐条记于此，不回填 §1 统计。

| 日期 | commit | 文件 | 性质 | 说明 |
|------|--------|------|------|------|
| 2026-09-30 | `22a38fd2d9` | `editor/backend/src/EditBuiltInCommand.ts`（+139/-1） | 上游文件修补·纯追加 | WS1 T1.1/T1.3：OperationType 枚举扩 31-35 + 请求/响应 props 接口 + SolidModelingCommand 五个查询方法（topologyIdFromSubEntity/facesFromId/edgesFromId/allTopologyIds/validateBody），仿查询族形态（params.onResult 回调出线），wire 逐字消费自产原生 ABI。导出 `TopologyIdProps` 供 M3 消费。同步风险与 §1.3 同类：上游若重排 OperationType 枚举尾部/改 `elementGeometryCacheOperation` 签名即冲突，但枚举追加在尾部、方法追加在类尾，冲突面最小 |
| 2026-10-11 | 0219efe4d0 | `rush.json`（尾部追加 `eventHooks`，+10 行） | fork 本地接线·纯追加 | rush postInstall 自动接线：`eventHooks.postRushInstall` 挂本地守卫包装脚本（非 Windows 跳过），消灭 rush update 重装后回退官方包的手工纪律。具体私有依赖处理细节不在公开文档展开。同步风险：**rush.json 按仓规与上游逐字节一致，subtree 同步冲突时取上游版本后须重新追加本块**（块内注释已自标记）；守卫脚本在 subtree 之外（仓库根 scripts/），不受同步影响 |
| 2026-10-15 | `6a3ff3d3ef` | `editor/backend/src/EditBuiltInCommand.ts`（+45/-3 行） | 上游文件修补·侵入式小改 | RW2-T4 D7 直改守卫挂钩：模块级 `bindDirectEditGuard(hooks)` DI 出口（形态仿 LubanCadSchema.bindFeatureEngine，导出 `DirectEditOp`/`DirectEditGuardHooks`）+ `applyDirectEditGuard` 统一调用入口（无挂钩 no-op、挂钩异常吞掉——隔离带故障不得阻断直改工具可用性）；BasicManipulationCommand 四写点接入：deleteElements（循环首行，无 props 形态）/transformPlacement/rotatePlacement（`element.toJSON()` 就地取 props、守卫改写后 updateElement）/updateGeometricElement（收口全部几何改写，SolidModelingCommand writeChanges 分支经此自动覆盖）。侵入面：两个 placement 循环体各 +2 行、deleteElements 循环 +1 行、updateGeometricElement +1 行——同步冲突面与 §1.3 同类：上游若改这几个方法的循环体/写点上下文即需手工重放本块（块首注释已自标记，冲突时按 bindDirectEditGuard 符号检索即可定位） |
| 2026-10-22 | 本提交 | `editor/`（frontend/backend/common 全目录）+ `rush.json` 三条目 + `full-stack-tests/core`、`test-apps/display-test-app` 的 editor 依赖 | **归属变更·整体迁出** | editor 模块收编 luban-cad（用户裁决）：§1 全部 editor 面（复活工具 + 接口扩展 + 修补，约 1.3 万行——editor 三包 src 13,306 行 + luban 随迁工具/测试 2,141 行）随 `itwinjs-core/editor/*` 原样迁入 `luban-cad/packages/editor/{frontend,backend,common}`（包名暂保 `@itwin/editor-*`，最小化私有仓 modeling-server 的 link: 搅动），成为 **luban-cad 第一方建模基座**——fork 内不再维护；web-next M4-T3 移植的四建模工具连同测试自 viewer-next 迁入其 `src/luban/`。fork 侧同步删除：rush.json 三条 editor 项目、两个 rush 测试应用的 `@itwin/editor-*` workspace 依赖（其后 fork 内这两应用不再可编译，属上游本地测试壳，已知搁置）。后续 subtree pull 会带回上游 editor/——删除流程见 `docs/UPSTREAM_SYNC.md`「editor/ 收编检查单」。§3 战略建议自此落地 |
