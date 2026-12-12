# iTwin.js Core 修改记录（真实台账）

> **命名口径（2026-10-29）**：本台账按时间追加，历史条目中的旧目录名（`web-next`、
> `viewer-next`、`viewer-core`、`web-viewer` 等）只描述当时状态；当前结构为
> `luban-cad/apps/web` + `luban-cad/packages/{shared,viewer,editor}`，见
> `docs/MIGRATION-2026-10-29.md`。

**最后更新**: 2026-12-08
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

**验证**：`rush build --to @itwin/core-backend` 通过；`IModelGuardHooks` 定向 24/24（单元 13 + 真库 11）；受影响 core 套件（EditTxn/SnapshotDb/StandaloneDb/IModelElements/IModelModels/QueryReaders/IModelECSql）118/118；core 全套 3078 passing / 129 pending / 15 failing（15 项均为既有 native ACIS/geometry/tile/geolocation 环境失败，与 inert hook 无关）。`extract-api` 仍报告一条**既有** release-tag 错误（`BriefcaseManager.IncomingChangesetGate` 缺 tag，源自 2026-12-01 S6 门）；本次 hook 符号均为 `@internal`，API report 同时补齐该 S6 变更的 `beforeApplyChangesets` 签名。（该 known-red 已于 2026-12-06 由 §0.5/N8 修复，X-29 关闭。）

**回滚**：宿主移除 `setIModelCommitGuard(undefined)`/`setIModelReadBarrier(undefined)`（不安装即 inert）或回退上列文件；无 schema/持久化/ABI 变化。

---

## 0.3 2026-12-06：N3C/N3D/N3E 公共 blocked-capability 门（Thicken/DeleteFaces/unknown op）

**动机**：ADR-MAP-10 将 ThickenSheet 列为 `blocked-license`、通用 face 删除列为
`blocked-kernel`，但公开 core API（`createBRepGeometry` 的 Thicken op 6、
`elementGeometryCacheOperation` 的 op 16/22）仍可触达 native；UI/editor 隐藏不算
关闭。N3C/N3D/N3E 在 **public core 边界**加 fail-closed 能力门，并把请求先快照为
一次性 plain data，避免 guard 与 native 读到不同值（TOCTOU）。

**改动（2 源码文件 + 1 既有测试 + 2 新增测试 + API report + rush change）**：

| 文件 | 改动 |
|---|---|
| `core/common/src/geometry/ElementGeometry.ts` | 移除 `BRepGeometryOperation.Thicken = 6` 与 `BRepThickenProps`；新增 `BRepGeometryCapability`（`allowed`/`blocked-license`/`blocked-kernel`）与 exhaustive `BREP_GEOMETRY_OPERATION_POLICY`；`BRepGeometryCreate.parameters` 联合移除 Thicken props。新增 enum 成员会编译期要求分类。 |
| `core/backend/src/IModelDb.ts` | `createBRepGeometry`：native 前拒绝 op 6（`blocked-license`）、未分类/未知 op（`blocked-unknown-capability`），allowed op 继续；`elementGeometryCacheOperation`：op 16 ThickenSheets → `blocked-license`，op 22 DeleteSubEntity → edge-only 严格白名单（face → `blocked-kernel`，畸形/未知 → `blocked-unknown-capability`），checked-in PSBRep baseline（interfaceVersion 2 / 38 ops）之外 → `blocked-unknown-capability`。两个公共方法都先做 one-shot 深快照：null-prototype plain object、只读 own enumerable data descriptor、拒绝 accessor/Proxy/cycle/超深（64）/稀疏或自定义属性数组/未知 request key/不可复制 typed array；回调按引用保留；guard 与 native 只消费该快照。 |
| `core/backend/src/test/BRepGeometryGuard.test.ts`（新增） | createBRepGeometry 能力门：op 6、未分类 op、accessor/Proxy/继承属性、cycle/超深、detached Buffer、snapshot 后调用方突变、native-once、callbacks 保留等。 |
| `core/backend/src/test/ElementGeometryCacheOperationGuard.test.ts`（新增） | elementGeometryCacheOperation 能力门：op 16、op 22 的 edge/face/畸形/继承属性/Proxy、baseline 边界、未知 key、cycle/超深、detached Buffer、snapshot 语义、native-once。 |
| `core/backend/src/test/standalone/GeometryStream.test.ts` | 更新/新增 `thicken surfaces test (blocked-license before native)`：numeric 6 在 native 前被拒。 |
| `common/api/core-common.api.md` / `common/api/summary/core-common.exports.csv` | 由 core-common 官方 API report 重新生成；新增 policy/type、移除 Thicken 成员与 props；未手改。报告同时带入既有 IPC `ipcConnection` 符号（C1，非 N3）。 |
| `common/changes/@itwin/core-common/luban-n3c-native-gate_2026-12-06.json`、`common/changes/@itwin/core-backend/luban-n3c-native-gate_2026-12-06.json` | rush change（`type: none`，描述能力门；不 bump 包版本）。 |

**验证（2026-12-06 INT 实测）**：

- core-common `npm run -s build` PASS；`npx vitest run src/test/BRepGeometryOperation.test.ts`
  **1 file / 3 tests PASS**，exit 0。
- core-backend `npm run -s build` PASS（tsc 增量缓存未重写产物）；
  `npx mocha --no-config ... ElementGeometryCacheOperationGuard.test.js
  BRepGeometryGuard.test.js` **60 passing**，exit 0；
  `... GeometryStream.test.js --grep "thicken surfaces"` **1 passing**，exit 0。
- `core-backend` 的 `npm run -s extract-api` 仍报告**既有** release-tag 错误
  （`BriefcaseManager.IncomingChangesetGate`：`ae-incompatible-release-tags` +
  `ae-missing-release-tag`），未干净生成 API report；登记为 **X-29**（已于 2026-12-06
  由 §0.5 关闭）。
- 未运行全量 core；未跑 native ctest / 真栈 e2e。

**边界（显式残差，不作为 S-11 关闭声明）**：

- 公开 addon 未暴露 `GetPSBRepInterfaceVersion`/`GetPSBRepOperationCount`，**没有
  native 运行时握手**（X-07）；门只能对 checked-in baseline 2/38 fail-closed。
- 本切片只覆盖 public TS/JS 调用边界；进程内绕过公共 API 的 native 调用不在门内。
- `blocked-kernel` face 删除无已证明 cap/repair 内核路径；`blocked-license` Thicken
  仍受 ACIS/Legal 约束。
- 真栈零写/错误码/undo 行为未验证；Gate/Stage 不变。

**回滚**：回退上列源码/测试/API report/rush change 即可；无 schema、持久化或
native ABI 变化。不得用手改 `core-backend.api.md` 掩盖 extract-api 错误。

---

## 0.4 2026-12-06：X-07 PSBRep native 运行时版本握手

**动机**：§0.3 的能力门只能对 checked-in 2/38 baseline fail-closed；加载的 native
二进制若与 baseline 漂移，运行时不可检测（X-07）。本切片在 addon 暴露 loaded
binary 的 PSBRep 接口身份，并在 core public 门与 editor 首个 native dispatch 前
校验，缺失/漂移即 fail-closed、零 native op。

**fork 改动（4 源码 + 2 测试）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/internal/NativePlatform.ts` | 新增 `PSBRepRuntimeHandshakeNativeApi`/`PSBRepRuntimeHandshakeResult`、`validatePSBRepRuntimeHandshake`（纯函数：API 缺失/partial/非数字/抛错/版本或 opCount 不匹配均 `ok:false`，不抛异常）、`tryGetNativePlatform` 与测试 override。 |
| `core/backend/src/internal/cross-package.ts` | 向 editor-backend 转发 `tryGetNativePlatform`、`validatePSBRepRuntimeHandshake` 与两类型（`@internal`）。 |
| `core/backend/src/IModelDb.ts` | `createBRepGeometry` 与 `elementGeometryCacheOperation` 在静态能力门之后、native 之前调用 `assertNativePSBRepRuntimeHandshake()`；失败抛 `blocked-unknown-capability`（零 native op）。N7-FIX 后同一握手也前置到非 op BRep 入口 `getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics`（`elementGeometryRequest` 先一次性 plain-data 快照，仅快照中的 own enumerable data `skipBReps=true` 非 BRep 路径除外；N7-FIX2 见 §0.7）。 |
| `core/backend/src/test/BRepGeometryGuard.test.ts` / `ElementGeometryCacheOperationGuard.test.ts` | 匹配/版本漂移/opCount 漂移/`IsCompatible=false`/缺失 API/partial/非数字/抛错/≤0 native 用例；测试用内部 override 安装 fake platform。 |

**跨仓配套（imodel-native，不在本 fork 台账）**：`IModelJsNodeAddon/IModelJsNative.cpp`
在 `BENTLEYCONFIG_PARASOLID` 下导出 `getPSBRepInterfaceVersion`/
`getPSBRepOperationCount`/`isPSBRepCompatible`（底层只读
`BRepInterface::GetInterfaceVersion/GetPSBRepOperationCount/IsCompatible`，不改 ABI）；
`api_package/ts/src/NativeLibrary.ts` 同步声明；`tools/smoke-psbrep-handshake.js`
直载 addon 校验 manifest 2/38、exact-match 与非法入参。editor-backend 在
`NativeInterfaceContract.ts`/`EditBuiltInCommand.ts` 消费同一校验（onStart + 首
dispatch；每命令实例一次）。

**验证（2026-12-06 INT 实测）**：native smoke HANDSHAKE SMOKE PASS；
ctest NativeInterfaceFreezeCheck/NativeInterfaceManifestCheck/BRepCoreTest 3/3 +
PSBRepGeometryTest 1/1 PASS；core-backend 定向 guards **71 passing**；editor-backend
**4 files / 65 tests** + build/lint PASS；编译后的 core/editor 校验对真实 addon
返回 `{ok:true,2,38}`，对缺失/版本 3/opCount 37 均抛 `blocked-unknown-capability`。
core-backend 定向 lint 仅剩 HEAD 既有的 `IModelDb.ts:1534`
`promise-function-async`；`extract-api` 仍受 X-29 阻塞（该阻塞已于 2026-12-06 由 §0.5 解除）。

**残余/回滚**：2026-12-06 19:28，原占用进程（PID 11424，core-backend
`BriefcaseManager.test.js`）自行退出后（未杀进程），sanctioned
`scripts/replace-imodeljs-native.ps1` 已把 rebuilt addon 链接进 workspace：
`imodeljs.node` SHA-256 `5E8E583F…D80B16`（与 Delivery 同哈希），itwinjs-core
`.pnpm` 与 `dist-backend/modeling-server` 2 现场，devbuild 生效，lockfile 未变。
实测 getter = 2/38、`isCompatible(2)=true`/`(3)=false`；
`tools/smoke-psbrep-handshake.js` PASS；core guards 71 passing、editor-backend
4 files/65 tests、core-common 3 tests PASS；standalone `BRepGeometry` 真实 native
13 passing / 3 failing（separateDisjoint、sew、emboss），同 3 项在 11/29 旧 addon
上逐条同错，属既有 native 基线残差，不是 X-07 回归。仍 open：真栈 e2e、发布产物、
Linux/托管 native CI 未做；`dist-backend` 现场随 sanctioned 脚本一并更新，但它是
**dev-build overlay，不是发布产物**（非 workspace/release 证据）；其余非 op BRep
路径（snap、containment、export/part graphics、generateElementMeshes、
simplifyElementGeometry、native tile content、`ElementGraphics.ts` internal helper
进程内绕过）尚未前置握手。X-07 保持 open。回滚：删除 core 两个
helper 调用与 `NativePlatform.ts`/`cross-package.ts` 新增导出即可；无
schema/持久化/ABI 变化。
native 侧回滚为移除三个 module export（消费方随即 fail-closed）。

---

## 0.5 2026-12-06：N8 core-backend extract-api 门修复（X-29 关闭）

**动机**：2026-12-01 S6 新增的 `IncomingChangesetGate` 类型别名缺释放标签，API Extractor
将其视为 `@public (undocumented)` 且签名引用 `@internal` 的 `IncomingChangesetGateInfo`
（`ae-incompatible-release-tags` + `ae-missing-release-tag`）。local 模式退出码为 0 但
report 不干净，CI 严格模式失败；core-backend 公共面无法用 extract-api 证明未漂移（X-29）。

**改动（1 源码 + 官方重生成 report/summary + rush change）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/BriefcaseManager.ts` | `IncomingChangesetGate` 补文档与 `@internal` 标签，与 `IncomingChangesetGateInfo` 及两处 `beforeApplyChangesets`（`PushChangesArgs`/`PullChangesArgs`）的 internal 语义一致；无签名/运行时变化 |
| `common/api/core-backend.api.md` / `common/api/summary/core-backend.exports.csv` | `npm run extract-api` 官方命令重生成（未手改）：`IncomingChangesetGate` 由 `@public (undocumented)` 改为 `@internal`；同时收入既有 C0.4/N3C 的 `@internal` PSBRep 握手符号（`PSBRepRuntimeHandshakeNativeApi`/`PSBRepRuntimeHandshakeResult`/`tryGetNativePlatform`/`validatePSBRepRuntimeHandshake`），无 public 漂移 |
| `common/changes/@itwin/core-backend/luban-n8-extract-api-gate_2026-12-06.json` | rush change（`type: none`；不 bump 包版本） |

**验证（2026-12-06 INT 实测）**：

- `CI=true node common/scripts/install-run-rush.js build --to @itwin/core-backend` exit 0。
- `npm run extract-api` exit 0；`CI=true npm run extract-api`（严格比对、不写 report）
  exit 0，无警告/错误。
- report diff 仅上述标签与 4 个既有 internal 符号；summary CSV 同步；未手改。
- `BriefcaseManager` hubaccess 定向 **7/7**（`--no-config --file lib/cjs/test/TestUtils.js`
  加载 root `before`，避免 root `.mocharc.jsonc` 的全量 glob）。
- 消费方确认：公开仓无其它引用；私有 modeling-server（按名导入
  `IncomingChangesetGate`/`IncomingChangesetGateInfo`）`npx tsc --noEmit` exit 0
  （`stripInternal:false`，标签仅文档级，不影响导入/类型）。

**残余/回滚**：公开仓根 CI 仍不运行 core-backend extract-api（宽口径由 X-09 跟踪）；
本次未 commit/push。回滚=恢复标签并用官方命令重生成 report；无 schema/持久化/运行时变化。
不得手改 report/summary 掩盖 extract-api 错误。

---

## 0.6 2026-12-06：N7-FIX public core 非 op BRep 入口运行时握手

**动机**：N7-REVIEW P1-1 发现 public core 的
`IModelDb.getMassProperties`、`elementGeometryRequest`、`updateElementGeometryCache`、
`generateElementGraphics` 直接进入 native 且可能触达 BRep/PSBRep admin/kernel，但
未执行已有的 `assertNativePSBRepRuntimeHandshake()`，与 op 入口的 fail-closed 语义
不一致。

**改动（1 源码文件 + 2 新增测试文件；无 public 签名/ABI/schema 变化）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/IModelDb.ts` | 四个入口在 native 前调用 `assertNativePSBRepRuntimeHandshake()`；失败仍为稳定 `blocked-unknown-capability`、零 native op。`elementGeometryRequest` 仅当请求带 own enumerable data property `skipBReps=true` 时放行（native `ProcessGeometryStream` 在该路径跳过 ParasolidBRep）；accessor/继承值不得豁免（N7-FIX2 后改为 guard 前一次性 plain-data 快照，guard 与 native 只消费快照，见 §0.7）。更新基线/门注释中过期的“无 native 运行时握手”表述。 |
| `core/backend/src/test/NonOpBRepEntryHandshake.test.ts`（新增） | 真实 public 方法 + fake old/partial/non-number/throwing/version 3/opCount 37/new 2/38 addon：全部失败零 native、匹配路径 native once；另覆盖 real loaded addon 2/38 与 `skipBReps` accessor 不豁免。 |
| `core/backend/src/test/standalone/NonOpBRepEntryHandshake.test.ts`（新增） | 真实 addon + SnapshotDb：四个入口合法路径到 native；pre-handshake platform 下四入口 fail-closed。 |

**验证（2026-12-06 实测）**：core-backend `build:cjs` exit 0；定向 mocha
`BRepGeometryGuard` + `ElementGeometryCacheOperationGuard` + `NonOpBRepEntryHandshake`
**105 passing**；standalone `NonOpBRepEntryHandshake` **2 passing**；真实 addon
2/38；既有 standalone Mass Properties/thicken **3 passing**。

**残余**：snap、geometry containment、export/part graphics、generateElementMeshes、
simplifyElementGeometry、native tile content、`ElementGraphics.ts` internal helper
进程内绕过等非 op BRep 路径尚未前置握手；真栈 e2e、发布产物、Linux addon、托管
native CI 仍未完成。X-07 保持 open；本次未 commit/push/发布，Gate/Stage 不变。

---

## 0.7 2026-12-06：N7-FIX2 elementGeometryRequest 请求快照（TOCTOU）

**动机**：N7-REVIEW P1-1 指出 `IModelDb.elementGeometryRequest` 的 `skipBReps`
豁免存在 TOCTOU：guard 读取调用方对象的 own data `skipBReps=true` 后把**原对象**
交给 native；native 先读 `elementId`/`onGeometry`，**真实 mutation 窗口是
`elementId`/`onGeometry` accessor**——accessor 可在 native 读取 `skipBReps` 之前
把其改为 false，使 native 进入 BRep 路径（实测 status 0、native 1 次）。
`onGeometry` 回调改写原对象的情形只作为快照隔离的补充回归，不声称它是真实
mutation 窗口。N7-FIX2 在 guard 前做一次性 plain-data 快照；guard 与 native 只
消费快照。

**改动（1 源码文件 + 1 测试文件；无 public 签名/ABI/schema 变化）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/IModelDb.ts` | 新增 `ELEMENT_GEOMETRY_REQUEST_KEYS`（elementId/onGeometry/skipBReps/replaceBReps/chordTol/angleTol/maxEdgeLength/minBRepFeatureSize）；`elementGeometryRequest` 先调用 `snapshotNativeGeometryRequest`（null-prototype，拒绝 accessor/Proxy/cycle/超深/稀疏数组/未知 key/不可复制 typed array，回调按引用保留），再以快照执行 `isExplicitSkipBReps`（own enumerable data + true）与 native 调用；`isExplicitSkipBReps` 同步补 enumerable 检查。 |
| `core/backend/src/test/NonOpBRepEntryHandshake.test.ts` | 新增 8 个 N7-FIX2 用例：**真实窗口** `elementId`/`onGeometry` accessor 在 native 读取期间把原请求 `skipBReps` 改为 false → native 只看到快照 true、BRep 路径 0；`onGeometry` 回调改写原对象用例仅证明快照隔离（不声称回调是真实窗口）；elementId/onGeometry/replaceBReps accessor 不调用、零 native；skipBReps accessor/Proxy/enumerable=false/未知 key 拒绝；own data false 仍要求握手。 |

**验证（2026-12-06 实测）**：core-backend `build:cjs` exit 0；定向 mocha
`BRepGeometryGuard` + `ElementGeometryCacheOperationGuard` + `NonOpBRepEntryHandshake`
**113 passing**；加 standalone `NonOpBRepEntryHandshake` 共 **115 passing**；
editor-backend **4 files/65 tests PASS**。修复前同组新增用例 **7 failing**（含
native 收到原对象、non-enumerable/unknown key 未被拒绝）。

**残余（X-07 保持 open）**：snap、geometry containment、export/part graphics、
generateElementMeshes、simplifyElementGeometry、native tile content、
`ElementGraphics.ts` internal helper 进程内绕过等非 op BRep 路径尚未前置握手；
真栈 e2e、发布产物、Linux addon、托管 native CI 仍未完成。本次未 commit/push/
发布；不宣称 X-07 关闭、S-11 关闭或 Gate/Stage 通过。

---

## 0.8 2026-12-07：N7-FIX3 剩余 public core 非 op BRep 入口运行时握手

**动机**：N7-FIX/N7-FIX2 只覆盖 `getMassProperties`/`elementGeometryRequest`/
`updateElementGeometryCache`/`generateElementGraphics` 四个非 op 入口；public core
仍有 snap、geometry containment、export/part graphics、element meshes（RPC-only）、
simplifyElementGeometry、native tile generation 与导出的 `ElementGraphics.ts`
internal helper 直接进入 native 且可能触达 BRep/PSBRep admin/kernel，与 op 入口的
fail-closed 语义不一致（X-07 残余）。

**改动（4 源码 + 2 测试；无 public 签名/ABI/schema 变化）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/internal/PSBRepRuntime.ts`（新增） | 把 checked-in baseline（interfaceVersion 2/38 ops）与 `assertNativePSBRepRuntimeHandshake()` 从 `IModelDb.ts` 移入独立 internal 模块，作为 core-backend 的单一 native choke point；失败仍为稳定 `blocked-unknown-capability`、零 native dispatch。 |
| `core/backend/src/IModelDb.ts` | `requestSnap`、`getGeometryContainment`、`exportGraphics`/`exportGraphicsAsync`、`exportPartGraphics`/`exportPartGraphicsAsync`、`simplifyElementGeometry`、`tiles.requestTileContent` 在 native 前调用同一握手。`tiles.getTileContent`（读取已生成 blob）与 `tiles.requestTileTreeProps`（元数据）不启动 native 几何生成，不设门。 |
| `core/backend/src/ElementGraphics.ts` | 导出的 `generateElementGraphics` internal helper 在 native 调用前握手；它是 `IModelDb.generateElementGraphics`、`IModelTileRpcImpl.requestElementGraphics` 与直接 import 的 in-process 调用的共同 choke point。 |
| `core/backend/src/rpc-impl/IModelReadRpcImpl.ts` | `generateElementMeshes` 是 RPC-only 入口（无 public `IModelDb` wrapper），在 `db[_nativeDb].generateElementMeshes` 前握手。 |
| `core/backend/src/test/NonOpBRepEntryHandshake.test.ts` | 新增 9 个入口 harness（containment、exportGraphics、exportGraphicsAsync、exportPartGraphics、exportPartGraphicsAsync、simplifyElementGeometry、tiles.requestTileContent、RPC generateElementMeshes、ElementGraphics helper）与 requestSnap 专组：old/partial/非数字 version/非数字 opCount/抛错/version 3/opCount 37 → `blocked-unknown-capability` 且零 native；匹配 2/38 → native once；requestSnap 用 `IModelNative.platform` stub 计数，RPC 用 `RpcBriefcaseUtility.findOpenIModel` stub，real addon 2/38 全入口通过。 |
| `core/backend/src/test/standalone/NonOpBRepResidualHandshake.test.ts`（新增） | 真实 addon + SnapshotDb：snap/containment/export/part/simplify/generateElementMeshes/helper/tile generation 合法路径到 native；pre-handshake platform 下全入口 fail-closed。 |

**边界与分类（不伪造覆盖）**：上列入口无法在 native 前可靠区分 BRep/非 BRep
（snap/containment/export/mesh 请求不含几何类型；tile 生成只含 tree/content id），
pre-handshake addon 上整体 fail-closed（含 2D）是刻意兼容性限制；
`simplifyElementGeometry` 即使 `convertBReps:false` 也 fail-closed，因为 native
未承诺该路径跳过 BRep。进程内 `_nativeDb` / `IModelNative.platform` 旁路依赖
internal symbol，无法由 public API 关闭，登记为 X-07 残余；`tiles.getTileContent`
与 `requestTileTreeProps` 不进入 BRep admin，列为非门读取路径。

**验证（2026-12-07 实测）**：`core/common` + `core/backend` `npm run build` PASS；
定向 core guards（BRepGeometryGuard + ElementGeometryCacheOperationGuard +
NonOpBRepEntryHandshake）**194 passing**；真实 addon standalone（N7-FIX +
N7-FIX3）**6 passing**；editor-backend build + **4 files/65 tests** PASS；
`check-contract-freeze` / `check-contract-bundle --mode ci` PASS（bundle 当时
WARN `source.dirty=true`；DOCS-CLEAN `728ae63aab` 上为 `a59829b6…`；R1-FIX
工作树 `37a9504c…` 与 DOCS-CLEAN2/R1 clean `36df28a2…`/`745410db…` 为历史；
2026-12-07 DOCS-CLEAN3 clean commit `0e04e95d…` 上重生成 `15c234d9…`，
ci/release PASS、2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release、Gate 不变）；回归定向 TileCache **3 passing**、snapping
**1 passing**。`ExportGraphics.test.js` **30 passing / 3 failing**（BRep face
symbology ×2、minBRepFeatureSize；`ElementMesh.test.js` 另 7 passing）与
`GeometryStream.test.js` **55 passing / 6 failing**（BRep data/transform/disjoint/sew/emboss）为既有 native BRep 数值
基线失败：握手已通过（非 `blocked-unknown-capability`），与新增 guard 无因果，
未在本切片归因，不作为 X-07 证据。

**残余（X-07 保持 open）**：进程内 `_nativeDb`/`IModelNative.platform` 旁路；
N9C 完成 N3B narrow 真栈 PASS；G3（2026-12-07）完成 N3C 握手正向/缺失与 N3E
editor IPC 门真栈 PASS（证据 `docs/architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`）；
N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口、
发布产物携带/记录新 addon、Linux addon、托管 native CI 仍未完成。
**2026-12-07 DOCS-FINAL3 最终复核追加**：public Element/GeometryPart BRep
write/restore（convert/write 边界）尚未前置握手、真栈负例未跑；native build
wiring 以 3 个可提交 hunk 存在于 `iTwinBRepCore.cmake`/`BRepCore.mke` + root
node interface checks，但**未提交**；`BRepData` tag 可经 public TS round-trip
降级；存在预存 native static-gate drift。本次未 commit/push/发布；不宣称
X-07 关闭、S-11 关闭或 Gate/Stage 通过。

---

## 0.9 2026-12-07：X-07 public BRep write/restore 前置握手（最小切片）

**动机**：DOCS-FINAL3 复核登记 X-07 残余——public Element/GeometryPart BRep
write/restore 在 convert/write 边界尚未前置运行时握手。`EditTxn.insertElement`/
`updateElement` 可直接把含 `brep` 的 `geom` 或 `opcode=25` 的
`elementGeometryBuilderParams.entryArray` 交给 native；`GeometricElement3d`/
`GeometricElement2d`/`GeometryPart` 的 `serialize`/`deserialize` 在
`convertOrUpdateGeometrySource`/`convertOrUpdateGeometryPart` 前也未校验 loaded
addon。pre-handshake/漂移 addon 上这些路径可进入 native BRep 处理后才失败或产生
非稳定错误，与 X-07 其他 public 入口的 fail-closed 语义不一致。

**改动（3 源码 + 1 测试；无 public 签名/wire/ABI/schema/native 变化）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/internal/PSBRepRuntime.ts` | 新增保守 BRep 形状检测 `geometryPropsMayContainBRep` 与入口 `assertNativePSBRepRuntimeHandshakeIfGeometryMayContainBRep(props)`：识别 `geom` 中带 `brep` 成员的 entry、`elementGeometryBuilderParams.entryArray` 中 `opcode === ElementGeometryOpcode.BRep (25)` 的 entry，以及 BRep-bearing 数组；`geometryStream` 为 binary（ArrayBuffer/ArrayBufferView/DataView）时跳过（native 原样拷贝，登记残余）。扫描只读 own data descriptor，不调用 accessor；accessor/Proxy/继承成员/稀疏数组/非数组几何值等歧义形状 fail closed（返回 true → 要求握手）。仅当可能含 BRep 时才调用既有 `assertNativePSBRepRuntimeHandshake()`，非 BRep 写入在 pre-handshake addon 上不受影响。 |
| `core/backend/src/EditTxn.ts` | `insertElement`/`updateElement` 在 `verifyWriteable()` 之后、cache 变更与 native dispatch 的 `try/catch` **之外**调用上述 guard，避免 catch 重写错误消息；失败保持稳定 `blocked-unknown-capability: native PSBRep runtime handshake failed: ...` 且零 native insert/update。 |
| `core/backend/src/Element.ts` | `GeometricElement3d.serialize/deserialize`、`GeometricElement2d.serialize/deserialize`、`GeometryPart.serialize/deserialize` 在 `convertOrUpdateGeometrySource`/`convertOrUpdateGeometryPart` 调用边界前置同一 guard（deserialize 传入 `props.row`，binary `geometryStream` 跳过）。不改 `IModelDb.saveChanges`、不门控所有 element 写入、不改 core-common builders。 |
| `core/backend/src/test/ElementGeometryWriteHandshake.test.ts`（新增） | fake platform/DgnDb 覆盖：missing/old/partial/version 3/opCount 37 → `blocked-unknown-capability` 且零 native insert/update/convert；匹配 2/38 → native once；EditTxn insert/update 的 BRep `geom`、BRep builder entry、GeometryPart props；非 BRep `geom`/builder 与 binary `geometryStream` 在 old addon 上仍到 native；accessor/Proxy/继承 geom/稀疏数组/非数组值 fail closed（accessor 不被调用）；Element/GeometryPart serialize/deserialize 的直接 BRep JSON 被阻断、binary `geometryStream` 不阻断。 |

**未改 native**：未触碰 `JsInteropDgnDb.cpp`/`ElementGeometry.cpp`/BRepInterface/
CapabilityGate，无 ABI/manifest/baseline 变化；未改 `IModelDb.saveChanges`、
未新增第二套建模 API、未改 wire/RPC 契约。

**验证（2026-12-07 实测）**：`CI=true node common/scripts/install-run-rush.js build
--to @itwin/core-backend` exit 0；新测试文件 **76 passing**；新增 + 既有 X-07 core
guards（`ElementGeometryWriteHandshake` + `NonOpBRepEntryHandshake` +
`BRepGeometryGuard` + `ElementGeometryCacheOperationGuard`）**270 passing**；4 个
改动文件 `eslint` clean；`CI=true npm run extract-api` exit 0 且
`common/api`/summary 无 diff（internal 模块导出不进 public report）。定向 standalone
`EditTxn.test.js` + `GeometryStream.test.js` + `InlineGeometryPartReferences.test.js`
**76 passing / 6 failing**；将 3 个源码文件临时恢复 HEAD、重建后同组仍为
**76 passing / 6 failing**（同一 BRep data/transform/disjoint/sew/emboss 既有
native 基线簇），确认不是本切片回归；未跑真栈。

**残余（X-07 保持 open）**：本 guard 不做 props 快照——Element handler/其他 key
的 getter 仍可能在 guard 之后、native 读取之前改写同一 `geom`/builder 对象
（handler mutation / TOCTOU）；进程内 `_nativeDb`/`IModelNative.platform` 旁路
仍无法由 public API 关闭；binary `geometryStream` 按设计跳过、不检测其中 BRep；
`BRepData` tag 仍可经 public TS round-trip 降级；发布产物携带/记录新 addon、
Linux addon、托管 native CI 与真栈负例仍未完成。本次未 commit/push/发布；不宣称
X-07 关闭、S-11 关闭或 Gate/Stage 通过。回滚：删除 3 个源码文件的 guard 调用与
`PSBRepRuntime.ts` 检测函数、删除新增测试即可；无 schema/持久化/ABI 变化。

---

## 0.10 2026-12-10：PSBRep 操作基线追加 op 38 `MeasureFaceMassProperties`

**动机**：native 侧落地面向运行时的逐面面积/质心测量（ADR-2026-12-10-face-mass-properties；
`BRepUtil::FaceMassProperties` 公开契约 + PSBRep op 38 `MeasureFaceMassProperties`；操作数
38→39，interfaceVersion 保持 2——精确握手同时钉版本与操作数，旧 2/38 addon 被
`blocked-unknown-capability` 拒绝）。public core 的 checked-in baseline 不追加该 op 时，
`elementGeometryCacheOperation` 会在 native 前把 op 38 判为未知 op。

**改动（1 源码 + 5 测试；无 public 签名/wire/ABI/schema 变化）**：

| 文件 | 改动 |
|---|---|
| `core/backend/src/internal/PSBRepRuntime.ts` | `PSBREP_BASELINE_OPERATION_NAMES` 追加 `"MeasureFaceMassProperties"`（index 38）；版本保持 2，注释记录“末尾追加 op 只抬操作数、改/删既有 op 才 bump 版本”的规则。 |
| `core/backend/src/test/BRepGeometryGuard.test.ts` / `NonOpBRepEntryHandshake.test.ts` / `ElementGeometryCacheOperationGuard.test.ts` / `ElementGeometryWriteHandshake.test.ts` | fake matching platform 改 2/39；“上一基线”负例改 opCount 38（旧 addon 必须拒绝）；baseline end + 1 改为 39；相关用例标题同步 2/39。 |
| `core/backend/src/test/standalone/NonOpBRepResidualHandshake.test.ts` | `addonMatchesBaseline()` 的真实 addon 操作数 38→39（旧 addon 上整组 skip，与既有残余策略一致）。 |

**未改 public API/契约**：仅 checked-in 防御基线与其测试；不改 `IModelDb` 方法签名、RPC、
schema、native ABI。native 侧变更（op/冻结清单/manifest/ADR/`NativeLibrary.ts`）在
`imodel-native` 同一 feature 系列，Task 5 下游回归与 addon 重建后验证。

**验证状态**：native ctest（`PSBRepGeometryTest`/`BRepCoreTest`）与 freeze/manifest/
static-gate 在 native worktree 全绿；本公开 worktree 未安装 rush/node_modules，核心
baseline 测试未在本机执行；Task 5 的 addon 重建 + 下游回归覆盖（真实 addon 需为 2/39）。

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
| `editor/verify-config.sh` | +111 | fork 新增校验脚本（`c76e2ab36d`；**已于 2026-12-12 随旧代码清理删除**） |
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
| 2026-12-06 | 本提交（P1 任务 2） | `itwinjs-core/core/common/src/geometry/ElementGeometry.ts`（+`BRepGeometrySweepHelixParameters`/`BRepSweepProps`，`BRepGeometryCreate.parameters` 追加联合成员）、`core/common/src/test/ElementGeometry.test.ts`（新增）、`common/api/core-common.api.md` 与 `common/api/summary/core-common.exports.csv`（`extract-api` 重生成） | 上游文件修补·纯追加 | P1 exact-helix 公共传输：`BRepGeometryCreate.parameters` 追加 sweep 专用联合成员 `BRepSweepProps { sweepHelix?: BRepGeometrySweepHelixParameters }`（`@alpha`；origin/axis/radius/pitch/turns/handedness/startDirection，product metres），不把 `sweepHelix` 分散到既有 Cut/Thicken/Hollow/Round/Offset 变体；无运行时行为改动，无版本 bump/RPC/`@luban-cad/shared` 变更。配对私有变更（后续任务）：后端 `BRepGeometryCreate.parameters` transport（`AsyncFeatureEval`/`kernelOp` exact-then-fallback）与 native op 8 `parameters.sweepHelix` 严格解析（内部 `AcisCreate` 导出；AIRR `docs/architecture/2026-12-06-exact-helix*` 已批准）。私有 native 的 `iModelJsNodeAddon/api_package/ts/src/NativeLibrary.ts` 从 core-common 导入 `BRepGeometryCreate`，本公共契约变更后须按既有 `scripts/replace-imodeljs-native.ps1`/`copy-native.ps1` 流程重建并替换 typings（任务 5；公共仓无 `NativeLibrary.ts`，无公共运行时改动）。同步风险：上游若改 `BRepGeometryCreate.parameters` 联合或 `BRepGeometryOperation` 尾部，需按符号 `BRepSweepProps` 定位并手工重放本次追加 |
| 2026-12-08 | 本提交（P2 任务 4） | `itwinjs-core/core/common/src/geometry/ElementGeometry.ts`（+`BRepGeometrySweepFrameParameters`，`BRepSweepProps.sweepFrame?:`）、`core/common/src/test/ElementGeometry.test.ts`（追加 frame 用例）、`common/api/core-common.api.md` 与 `common/api/summary/core-common.exports.csv`（`extract-api` 重生成） | 上游文件修补·纯追加 | P2/Frenet frame 公共传输（P2/Frenet frame AIRR 已批准）：`BRepSweepProps` 追加可选 `sweepFrame?: BRepGeometrySweepFrameParameters { mode: "frenet"; helix: BRepGeometrySweepHelixParameters; chordBound: number }`（`@alpha`；product metres）。`sweepFrame` 与 `sweepHelix` 是独立可选成员，mutual exclusion 由 native op-8 严格解析器执行（两者同现=参数错误）；无运行时行为改动，无版本 bump/RPC/`@luban-cad/shared` 变更。配对私有变更：native op 8 `parameters.sweepFrame` 严格解析 + 内部 frame helper/actual-output gate（P2 任务 3，native P2/Frenet frame-mode commit；私有符号不在公共仓登记）、后端 frame 资格/门降级/`sweep.frameRouteUsed` route 值（P2 任务 4）；私有 `NativeLibrary.ts` 从 core-common 导入 `BRepGeometryCreate`，经既有 `scripts/replace-imodeljs-native.ps1`/`copy-native.ps1` 自产 typings 同步。同步风险：上游若改 `BRepSweepProps`/`BRepGeometryCreate.parameters` 联合或 `BRepGeometryOperation` 尾部，需按符号 `BRepSweepProps` 定位并手工重放本次追加 |
