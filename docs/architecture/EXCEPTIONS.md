# 规则例外与债务登记

> 规则依据：`docs/DEVELOPMENT-RULES.md` §5。  
> **P0 例外不是永久豁免**：必须有 owner、理由、失效日期、退出计划。到期未修复必须升级为正式架构决策或停止相关功能。
> 本表只列公开可说明的例外；后端/原生源码级证据在私有仓。
> **确认日期：2026-11-04（owner 确认）**；X-01/X-02/X-03 为第一轮清理项，目标 2026-12-31。

| ID | 规则 | 例外/债务 | 当前影响 | Owner | 失效日期 | 退出计划 |
|---|---|---|---|---|---|---|
| X-01 | P0-05 | 旧 `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand` 与标准编辑管道并存 | 存在第二套建模 API；新工具可能误用 | 平台/编辑器 | 2026-12-31（已确认） | **已关闭（2026-11-04）**：MirrorElements 改 `EditTools`+`basicManipulationIpc`；删除死工具 CreateHole/DraftFaces；shared 1.1.0/后端删除三方法；`hole` 翻 gated；产品代码 0 调用。发布前置：MS 产物重建（非代码债） |
| X-02 | P0-05/P1-01 | 两套草图创建工具族（editor 工具 + app `SketchCreateTool`） | 同一能力双实现，行为/数据路径分叉 | 编辑器/草图 | 2026-12-31（已确认） | **已关闭（2026-11-04）**：`EditTools.initialize({registerSketchTools:false})` + viewer 注册表删除原生草图六件；产品唯一族=`Sketch.*`；真栈 Tutorial2 草图阶段 18 实体/48 约束/9 尺寸通过 |
| X-03 | P1-01 | `store.canvas.selection` 与 `connection.selectionSet` 双选择权威 | 手工同步、undo/redo 快照恢复复杂 | 编辑器/选择 | 2026-12-31（已确认） | **已关闭（2026-11-04）**：store 唯一权威；`internal/selection-authority.ts` 唯一投影写点；删除反向桥与分散直写；真栈 `newbody` 选择/删除/undo/redo 通过 |
| X-04 | P1-02 | 自建 `useFeatureDisplaySync` 失效克隆、自定义事件总线 | 依赖 core 内部实现，升级易碎 | 前端/平台 | 2027-03-31（已确认） | 接标准 `ModelChangeMonitor`/`BriefcaseTxns` 事件 |
| X-05 | P0-10 | 草图 `insertSketch`/`updateSketch` 等整体覆写 op 非 invertible | Undo 不完整；与“可撤销硬约束”冲突 | 后端/草图 | 2026-12-31（已确认） | 补可逆 op 或正式 HITL + 审计；更新能力声明 |
| X-06 | P0-05/P1-11 | `WriteLease` 为单进程 30s 内存租约 | 多 MS 实例/重启后不一致 | 后端/平台 | 多实例立项前 | 单实例假设写入 ADR；多实例前换持久租约 |
| X-07 | P0-08/P0-09 | **例外仍 open；Native PSBRep 运行时握手退出项已实现（2026-12-06）**：addon 暴露 `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`（只读 `BRepInterface` getter，不改 BRepCore ABI）；`NativeLibrary.ts` 同步声明；core `IModelDb.createBRepGeometry`/`elementGeometryCacheOperation` 与 editor `SolidModelingCommand.onStart`+首个 native dispatch 在 native 前校验 loaded binary；API 缺失/非数字/异常/版本或 opCount 不匹配 → `blocked-unknown-capability`、零 native op；checked-in 2/38 baseline 保留为纵深防御；2026-12-06 N7-FIX 将该握手前置到 public core 非 op BRep 入口 `IModelDb.getMassProperties`/`elementGeometryRequest`（请求先一次性 plain-data 快照；仅快照中的 own enumerable data property `skipBReps=true` 可走非 BRep 路径，accessor/Proxy/未知 key 在 native 前拒绝；guard 与 native 只消费同一快照）/`updateElementGeometryCache`/`generateElementGraphics`；2026-12-07 N7-FIX3 继续前置到 `IModelDb.requestSnap`、`getGeometryContainment`、`exportGraphics`/`exportGraphicsAsync`、`exportPartGraphics`/`exportPartGraphicsAsync`、`simplifyElementGeometry`、`tiles.requestTileContent`、RPC-only `IModelReadRpcImpl.generateElementMeshes` 与导出的 `ElementGraphics.ts` helper（单一 native choke point）；失败稳定 `blocked-unknown-capability` 且零 native；上述入口包含 2D 在内整体 fail-closed（`simplifyElementGeometry` 即使 `convertBReps:false` 也 fail-closed）；2026-12-07 X-07 public write/restore 切片继续把同一握手前置到 `EditTxn.insertElement`/`updateElement`（`verifyWriteable` 之后、cache/native dispatch 与 catch 之外，保持稳定错误）与 `GeometricElement3d`/`GeometricElement2d`/`GeometryPart` 的 `serialize`/`deserialize` native convert 边界；own-data/descriptor-aware 扫描仅在 `geom` entry 含 `brep`、builder `entryArray` entry `opcode=25` 或 BRep-bearing 数组时要求握手，accessor/Proxy/继承成员/歧义形状 fail closed，binary `geometryStream` 按设计跳过；非 BRep 写入在 pre-handshake addon 上不受影响。 | **残余（N7-FIX3 + write/restore 切片后，2026-12-07）**：workspace 与 `dist-backend/modeling-server` 已于 2026-12-06 19:28 由 sanctioned 脚本替换为 rebuilt addon（SHA-256 `5E8E58…D80B16`，handshake 2/38；lockfile 未变；`dist-backend` 为 dev-build overlay，**不是发布产物**）；N9C 隔离栈完成 N3B narrow 真栈 PASS；G3（2026-12-07）在同一类隔离栈完成 N3C 握手正向（rebuilt 2/38）与缺失（pre-handshake addon，全部 native BRep 计数 0）及 N3E editor IPC 门（unknown/thicken/face-delete/malformed）真栈 PASS；仍未做：N3C 未知数值 op、N3D 请求快照负例、getMassProperties/updateElementGeometryCache/generateElementGraphics 三个非 op 入口真栈、发布产物携带/记录新 addon、托管 native CI；官方 Linux addon 无该 API（使用新 core 时上列非 op 入口整体 fail-closed（含 2D），仅显式 own enumerable data `skipBReps=true` 快照路径除外）；进程内 `_nativeDb`/`IModelNative.platform` 旁路（internal symbol）无法由 public API 关闭；`tiles.getTileContent` 与 `requestTileTreeProps` 为纯读取/元数据，不进入 BRep，不设门；public Element/GeometryPart BRep write/restore 的标准 public 路径（EditTxn insert/update + serialize/deserialize convert 边界）已前置握手；2026-12-07 后续切片把 `EditTxn.insertElement`/`updateElement` 的 binary `geometryStream`（ArrayBuffer/ArrayBufferView/DataView，无法在 JS 侧证明不含 BRep）按写入歧义 fail-closed，并对 `IModelDb.inlineGeometryParts`（`inlineGeometryPartReferences` 重写 geometry stream）前置无条件握手；deserialize/恢复读取仍按设计跳过 binary stream（native 原样拷贝）。fork 内不存在 `ElementHandler` 类；`Element.insert/update`、`IModelDb.elements.insertElement/updateElement`、回调 `getIndirectTxn()` 均汇入已门控的 EditTxn。仍未关闭：guard 不做 props 快照——其他 key 的 getter 仍可在 guard 之后、native 读取之前改写同一 `geom`/builder（handler mutation/TOCTOU）；`IModelElementCloneContext.cloneElement`（native ImportContext）未门控；进程内 `_nativeDb`/`IModelNative.platform`、raw SQL/ECSQL 与 changeset apply/revert（数据层恢复）旁路；自定义 aspect 的 opaque binary 载荷无法分类；`BRepData` tag 仍可经 public TS round-trip 降级。 | Native/架构 | 2027-03-31（季度复核） | 真栈 e2e（MS/editor/core 首调用握手、mismatch 零 op、合法 op 通过）；发布 manifest 记录 addon 握手导出与 provenance；托管 native CI；进程内 `_nativeDb` 旁路登记为受控残余并以进程边界约束；完成前不得宣称运行时冻结 / S-11 关闭 |
| X-08 | P0-09 | libslvs 为 GPL-3.0-only，当前仅纯云 SaaS 姿态 | on-prem/客户端交付红线 | 后端/合规 | 玄机约束求解器平替或合规方案落地前 | 禁止打包进客户侧产物；SBOM/许可门；玄机约束求解器替换 |
| X-09 | P1-07 | backend feature/native/editor-backend 未进托管 CI | 发布门依赖本地人工；回归风险 | 平台/CI | 2026-12-31（已确认） | 建 Windows runner/native ctest/feature 测试 job；至少 nightly |
| X-10 | P1-05 | DanQing 独立渲染引擎未接入 LubanCAD | 存在“第二渲染平台”误解 | 架构/DanQing | 接入 ADR 前 | 保持独立；接入需 ADR + 接口/许可/性能评审 |
| X-11 | P0-07 | `shared` `strict:false`；`interfaceVersion` 无运行时协商 | 契约漂移无法在运行时发现 | 平台/后端 | 2026-12-31（已确认） | 开启 strict；加 runtime handshake；生成类型/白名单 |
| X-12 | P0-08 | 存在多份 `imodel-native` checkout/zip（2.2.1/2.2.5 等） | 版本/provenance 不确定 | Native/发布 | 2026-12-31（已确认） | 建 canonical manifest；归档/删除非 canonical 副本 |
| X-13 | P1-09 | 发布清单/测试基线/架构文档存在过期数字 | 误导评审与发布 | 文档/平台 | 2026-12-31（已确认） | 改为脚本生成基线；PR 同步文档索引/台账 |
| X-14 | P1-06/P1-09 | `tutorial2` 真栈 e2e 在拉伸 2 面域 4 失败：`data-region-points` 给出画布外坐标（页 y=-5），点击无命中 | 基线非全绿；可能被误判为产品回归或误当绿 | Web/编辑器 | **已关闭（2026-11-04）** | **已关闭（2026-11-04）**：根因=严格模式未做特征视口取景，拱肩翼面域投影到画布上方；`profilePickPoints` 又返回画布外兜底点（首个尝试“showcaseScene 全模式取景”反而把弧点推进 ViewCube 命中区，已回退）。修复=`frameScene(SCENES.partIso)` 仅在拉伸/旋转对话框取景；`profilePickPoints` 只返回安全点（17×17 采样、无兜底）；e2e 增加画布外坐标硬失败护栏。证据=`luban-cad/apps/web/test-results/t2-strict-after.log`：2 passed（setup+strict，3.8 min），六特征 status 0，无圆角 358.161 cm³、终 357.739 cm³、去材 0.422 cm³。禁止放宽断言 |
| X-15 | P0-10 | 自动保存（Onshape 式静默 `pushChanges`）会开启新 changeset 会话，已推送事务不再保证可 Undo | 自动保存后的 undo 深度小于 Onshape 宣称值 | 编辑器/平台 | 2027-03-31（ADR-0017 Stage F 登记） | 在 ADR-0017 §5/§7 声明真实 undo 边界；评估 undo 与 push 会话解耦；UI 不宣称与 Onshape 相同 undo 深度 |
| X-16 | P0-07（Hub REST 契约） | G1 期间 clone/fork 保持 fail-closed 切片：`fork preserveHistory=true` 返回 501 `ForkPreserveHistoryUnsupported`；非 head checkpoint 的 clone/fork 返回 409 `CheckpointAtHeadRequired`；`fork preserveHistory=false`（Duplicate/squash）不实现。官方“复制历史 / 内容副本”语义暂不满足 | 用户不能通过 clone/fork 复制当前内容或任意历史点；官方 SDK 调用会收到 501/409 | 平台/账本（Hub） | 2027-03-31（季度复核） | D3：完成 `(iModelId,id)` changeset 身份迁移 + history copy + 异步 Create operation；squash 在原生 transformer spike 通过后实现；验收=clone 当前内容/任意点/基线、fork history、跨 iTwin 422 真栈 e2e。ADR-G0-04（Proposed） |
| X-17 | P0-07（Hub REST 契约） | G1 D4 真实 checkpoint worker 仅有 D4b 骨架（native 生成/readback 未执行；storage-token/claim 字段缺口见 X-23/X-24；D6 NV↔checkpoint 多对多绑定已实现，Hub 178/1606，但 worker/flag 仍 OFF，迁移仅 SQL-shape 单测），`CHECKPOINT_GENERATION_ENABLED` 默认 OFF：Named Version checkpoint `PUT` 返回 409 `CheckpointGenerationDisabled` 且不产生行；`GET` 返回 409 `CheckpointNotReady`；latest checkpoint 只返回真实 `successful` 行（当前仅 baseline） | Named Version 不能获得 mid-history checkpoint；版本打开/Clone 加速不可用；官方 SDK 的 updateNamedVersionCheckpoint 在 flag 关闭时收到 409 | 平台/账本（Hub） | 2027-03-31（季度复核） | 实现真实 checkpoint worker（生成/readback/manifest/GC）→ 打开 flag → D6/D5 联调；验收=NV 真实 checkpoint successful、200/1000 冷开基线、无幽灵 scheduled。ADR-G0-04（Proposed） |
| X-18 | G1 Gate（token 不进 URL）/ P0-07 | `SESSION_TOKEN_VIA_QUERY=allow` 兼容回滚开关：显式开启后 modeling-server 与 BFF 重新接受 `?token=`（默认 `deny`，不生效） | 开启期间 token 可进入浏览器历史、反向代理/访问日志；削弱 B5a 的 URL/token 结论 | 平台/安全 | 2026-12-31（owner 指令 2026-11-23；仅回滚窗口） | 默认 deny，发布配置与 `verify-stack` 不得设置 allow；任何开启须变更单+事件记录并限期恢复；到期前删除 allow 分支与开关。退出证据=代码扫描无查询串 token 读取路径 + 真栈 WS/HTTP 负例（401 且日志无 token） |
| X-19 | G1 Gate（有状态 RPC 只经 `/ipc`）/ P0-07 | `HTTP_STATEFUL_RPC_MODE=allow` 兼容回滚开关：显式开启后 modeling-server 重新允许 briefcase/Feature/undo 类有状态操作经 HTTP RPC 触达（默认 `deny`，不生效） | 开启期间 HTTP 无连接会话仍可触达文档/会话绑定操作，绕过 `/ipc` 所有权与写租约边界；削弱 C6 的 HTTP 收敛结论 | 平台/安全 | 2026-12-31（仅回滚窗口，随 C6 交付登记） | 默认 deny，发布配置与 `verify-stack` 不得设置 allow；任何开启须变更单+事件记录并限期恢复；到期前删除 allow 分支与开关。退出证据=代码扫描 HTTP 路由均挂 `httpStatefulRpcGuard` + 单测（deny 403 且不查 Hub）+ 真栈 HTTP 负例（403 且无 briefcase 操作） |
| X-20 | G1 Gate（撤销下一请求生效）/ P0-07 | **2026-11-28 已收窄（未关闭）**：既有 `/ipc`/`/ws` 连接新增每消息新鲜度门——`lastAuthValidatedAt` 超过 `WS_AUTH_PER_MESSAGE_MAX_AGE_MS`（默认 5000ms；0=显式回滚）时，消息先经一次 Hub session-status 复验再派发；revoked 关闭 4401 且不派发（含 close 已发起、close 事件未到时的晚到消息）；队列有界 64 条/4 MiB，溢出 4408 并清队列；unavailable 保持并按序派发。空闲 socket 仍只在 `WS_AUTH_REVALIDATE_INTERVAL_MS`（默认 30s）周期复验；尚无 Hub→MS 主动关闭推送。新 WS 升级、HTTP RPC、BFF `/api` 在 `AUTH_TOKEN_CACHE_TTL_MS=0` 默认下均每次回源。 | **活跃消息路径已不满足“next request”但满足 ≤5s 门**：在最近一次成功复验 ≤5s 后，logout/撤权/停用后的下一条消息会先复验；revoked 时不派发并 4401（含晚到消息），其他会话不受影响，429/5xx/网络不误断（真栈 19/19；A 在 auth age≈6024ms 时 logout 后 10ms 关闭 `/ipc`；归档未独立记录 `/ws` 时间戳）。**剩余 gap**：空闲 socket 不发消息时仍只由周期探针关闭（本 run 5.5s 时仍打开；产品默认约 30s + 探针 ≤5s），即“logout 后 ≤5s 关闭**所有** socket”未满足；超龄首条消息需等待探针（≤5s 超时）。HTTP/BFF/新连接不受此窗口影响。 | 平台/会话（B1.2b） | 2027-03-31（季度复核） | 已实现每消息复验（默认 5000ms）并真栈验证活跃路径；**X-20 保持 open**。退出剩余条件=空闲 socket 也在 logout 后 ≤5s 关闭（≤5s 周期/主动关闭/推送）；该改动会显著增加空闲连接探针负载，属 load/owner 决策，本次未静默改默认周期。完成后删除本例外并收紧周期探针；证据见 `AIRR-2026-11-23-B1.2b-WS-REVALIDATION.md` §8 与 P1-STATUS §19。 |
| X-23 | P0-07 / 最小权限（checkpoint worker 凭据） | **状态 2026-11-23：Hub 契约已实现 + worker 已切换（code exit）**：worker 默认且仅支持 `hub` 模式，read `rl`/write `racwdl` 短 TTL SAS 均来自 `POST .../storage-token`；`local-account-key` bridge、账户 key signer 与 `CHECKPOINT_WORKER_STORAGE_ACCOUNT*`/`SAS_TTL`/`HUB_STORAGE_TOKEN_AVAILABLE` 配置已删除，旧模式启动即拒绝；写 SAS 剩余 TTL ≤60s 显式续签，SAS 仅内存。**例外仍 open 至 native canary/部署实机验证**。 | 代码面凭据面已收敛为容器级短 TTL SAS；真实 native 上传/回读与部署形态未验证，不得宣称租户化就绪或真实 checkpoint 成功。 | 平台/账本（作业面） | 2027-03-31（季度复核） | Hub 侧已完成（D4 AIRR §7.5）+ worker code exit（D4B AIRR §7.4）→ **剩余**：native canary 证明写/回读 SAS 均来自 Hub、长上传续签、日志无 SAS、worker env 无存储 key；真实成功前不得关闭 |
| X-24 | P0-07（内部 agent 契约） | **状态 2026-11-23：Hub 契约已实现 + worker 已切换（code exit）**：claim `iTwinId`/无凭据 container 强制校验并用于下载/回读（`ITWIN_MISMATCH`）；worker 拉取只读链证据 `GET /internal/imodels/:id/changesets/:changesetIdOrIndex/chain`（public changeset DTO 不变），以 canonical 公式独立重算 chainRoot 并与 claim `expectedChainRoot` 逐字比对；legacy/baseline 显式处理。**例外仍 open 至 native canary/部署实机验证**。 | 代码面 iTwin/链根双算已落地；真实账本与数据面组合未验证，不得宣称 G1 Gate 通过或真实 checkpoint 成功。 | 平台/账本（Hub+作业面） | 2027-03-31（季度复核） | Hub 侧已完成（D4 AIRR §7.5）+ worker code exit（D4B AIRR §7.4）→ **剩余**：native canary 下篡改 iTwin/chainRoot 两处负例均终态拒绝；真实成功前不得关闭 |
| X-21 | G1 Gate（身份/权限分离）/ P0-07 | **状态 2026-11-24（B6 P0 Hub + P1 worker + P2 MS 内部调用 + P3 Hub 数据面 + P4a 客户端数据面，例外仍 open）**：Hub 已新增 additive `service_clients`（scrypt 哈希、JSON scope allowlist、enabled/secretVersion）、`POST /auth/token/service`（默认 404；300–900s HS256 service JWT，无 refresh/session）与 `ServiceAuthGuard` 双模守卫；audit/authz/delegation/checkpoint agent/changeset agent 已接入，服务名以签名 `sub` 为权威，`X-Service-Name` 仅在 legacy 分支使用。**B6 P2**：`session-status` 已接入同一双模守卫并使用独立 scope `session.status`（additive 迁移 `20261124000003`）；MS 的 session-status 探针与 OBO shadow 内部调用（delegation handle/OBO exchange/authz decision/revoke）已 code-only 改用 `X-Service-Token`（进程内缓存至 exp-skew、并发合并、401/403 清除、无 legacy 回落、有界重试；`IMODELHUB_AUTH_MODE` 未设置=legacy 但启动告警，service-token 为显式 opt-in），MS 数据面（官方 IModelsClient + 服务账号 JWT + `X-API-Key`、baseline requeue、version open）未改。**B6 P3（Hub 数据面，隔离 relational e2e 6/6；未跑部署 canary）**：新增 closed data-plane scope（`data.changesets.read/write`、`data.briefcases.read/write`、`data.checkpoints.read/write`、`data.locks.read`、`data.namedversions.read`、`data.baseline.read/write`，additive `20261124000004`）与 `DataPlaneAuthGuard`；选定的官方 changesets/briefcases/checkpoints/locks/namedversions/baseline 路由按逐端点 scope + pinned service（`AUTH_OBO_SERVICE_NAME`/`CHECKPOINT_WORKER_SERVICE_NAME`/`WEBHOOK_AGENT_SERVICE_NAME`）接受 `X-Service-Token`，无 token 时仍走用户/服务账号 JWT；`request.user` 永不由服务主体填充。owner 依赖路由（briefcase create/acquire/release、全部锁写、extended-data/groups 写、named-version 写）与 baseline failed/requeue、`/imodels/admin/*`、iModel list/detail 明确 legacy-only。`SystemAgentOrResourceGuard` 新增服务主体分支，legacy X-API-Key 仅在 off（默认）或 shadow+`allow` 时授予旁路；shadow+`deny` 时共享 key 不再提供 system-actor 旁路。服务 push 的 changeset 记 `creatorName=service:<name>`、`creatorId=NULL`。**B6 P4a（客户端数据面，三进程 code-only；未跑部署 canary）**：MS/worker/WA 各增独立数据面模式（MS `IMODELHUB_DATA_PLANE_AUTH_MODE`、WA `WEBHOOK_AGENT_DATA_PLANE_AUTH_MODE`、worker `CHECKPOINT_WORKER_HUB_DATA_PLANE_AUTH_MODE`，默认 `legacy`）；service-token 为显式 opt-in，缺 client id/secret 启动失败，运行期 token 失败关闭且无共享 key/JWT 回落。MS 官方 IModelsClient 经公开 `restClient` 接缝装饰官方 `AxiosRestClient`，按 Hub P3 `(method,URL)` 分类仅对 changesets/briefcases/checkpoints/locks/namedversions 的 P3 路由注入（baseline 仅 WA pinned，MS 不注入）；MS version resolver 的 P3 read 同步注入。worker 官方 client（briefcaseId=0 下载）与 `changesets/index/:index` 只读路由注入 3 个 read scope。WA 仅 baselinefile GET/POST 注入 baseline read/write；`failed`/`requeue`/admin 永不注入。provider 复用 P1/P2 实现（WA 新增同协议最小实现）：缓存至 exp-skew、并发合并、401/403 清缓存不重试、网络/5xx/429 有界重试、日志无 token/secret。owner 依赖路由（briefcase create/acquire/release、锁写、extended-data/groups、named-version 写）未接，留 P4b。证据=三进程单元/fake-Hub（MS 158 files/1622 passed+1 expected fail+8 skipped、worker 17/240、WA 15/98；typecheck/build 绿；worker 全量 lint 0，MS/WA 仅存量基线；评审后收紧 MS 为 8 个非 baseline scope、注入前校验 Hub origin、token URL 日志脱敏；隔离 Hub + MS provider 跨仓 canary 通过（token_attached、P3 read 404、baseline wrong-service 401、invalid legacy 401、Hub 日志 secret/token hits=0））。**未做**：部署形态真实 Hub canary、native 下载、TLS/KMS/token 撤销、共享 key/admin 退役、B10。
**仍接受 legacy**：`AUTH_SERVICE_CLIENTS_ENABLED=off`（默认）完全保持旧路径；`shadow` 下 `X-API-Key` 仅当显式 `AUTH_SERVICE_LEGACY_API_KEY=allow` 时接受。人类 admin 服务账号与共享 key 仍可访问未接入 P3 的 Hub 用户/owner 路由；P3 选定路由已拒绝无显式 data scope 的服务主体；P4a 已让 MS/worker/WA 在显式 opt-in 下对 P3 路由注入 service token（默认 legacy；code-only，未跑真栈 canary），但 owner 依赖写（briefcase create/acquire/release、锁写、extended-data/groups、named-version 写）、baseline failed/requeue/admin、iModel list/detail 仍 legacy；checkpoint-worker 的 claim/heartbeat/complete/failed/storage-token/chain 已于 2026-11-24 code-only 切换为 `X-Service-Token`（未跑真栈 canary）；三进程在 legacy 路由仍用共享 key + 服务账号 JWT。B6 未完成。 | 共享 key 泄露仍可触达用户数据面；legacy 仍可换取/绕过既有数据面 RBAC（但 shadow 下已可显式 deny）；service token 只覆盖选定内部控制面，禁用/轮换/过期是撤销手段，无全局撤销列表；worker 与 MS 内部调用面仅 code-only（fake Hub + 单测，未跑真栈 canary），MS/WA/worker 数据面仍用共享 key；MS 缺省仍是 legacy（启动告警）；不得宣称共享 key 不再是旁路、用户数据面已拒绝服务主体、MS/worker 已完成真实验证、或 B6/X-21 已关闭。 | 平台/安全 | 2027-03-31（季度复核；P2/P3 强制前必须关闭） | **B6 P0（Hub）已完成；P1 worker / P2 MS 内部调用 code-only**：`service_clients` 迁移、scrypt 哈希、CLI provisioning、client-credentials JWT、双模守卫、audit/authz/delegation/checkpoint/session-status 接入、单元 + 隔离 relational e2e。**剩余退出步骤（按序）**：1) 用 CLI 在目标环境注册 MS/WA/checkpoint-worker/运维客户端（secret 来自密钥库/stdin，不落日志；MS scopes 至少 `session.status`，shadow OBO 再加 `auth.delegation,auth.obo,authz.decide`；P4a 数据面：MS 加 8 个非 baseline data scope，worker 加 3 个只读，WA 加 `data.baseline.read/write`）；2) MS 内部调用已 code-only 改用 `X-Service-Token`（session-status + OBO shadow）；MS/worker/WA 数据面已在显式 opt-in 下 code-only 按 P3 矩阵注入（P4a），但**未跑部署 canary**、owner 写仍 legacy；剩余对应真栈 canary、owner/service actor（P4b）、数据面/共享 key 依赖移除与 admin 邮箱/密码移除；3) 设 `AUTH_SERVICE_CLIENTS_ENABLED=shadow`、`AUTH_SERVICE_LEGACY_API_KEY=deny`，真栈跑无 token/坏 token/错 profile/错 scope/禁用/轮换负例（含 worker claim/complete、MS session-status/OBO），并断言数据面无 `X-Service-Token`；4) P3 已在选定官方路由拒绝无 scope 服务主体并在 shadow+deny 下取消 API-key 旁路（隔离 relational e2e 6/6；未跑部署 canary）；剩余 owner/user 路由拒绝 service/API-key 主体、实现 service actor 归属并删除 `SystemAgentOrResourceGuard` API-key 绕过；5) 删除人类 admin 服务登录，轮换并退役 `AGENT_API_KEY`，删除内部路由 legacy 挂载与 `AUTH_SERVICE_LEGACY_API_KEY` 分支；6) 补 baseline failed/requeue/admin、extended-data/groups、named-version 写等剩余系统路由（session-status 与 P3 选定数据面路由已完成）、service actor 归属、token 撤销/审计覆盖；验收=仅 API-key 用户数据面 401/403、共享 key 不能单独换 OBO/service token、service token 不能访问用户数据、内部路由负例 401/403 且日志无 token/secret；完成后才可关闭。 |
| X-22 | G1 Gate（多租户）/ P0-07 | `tenantId` 缺失：B2/B3 P0 的 handle/OBO/audit schema 只有 nullable `tenantId` 占位且恒为 `NULL`，决策只做 iTwin 边界。 | 无法做或宣称跨租户强制；跨租户负例按 B10 **blocked**，不得写成 passed；不得把 `iTwinId` 冒充 `tenantId` 或用于授权。 | 安全/数据 | 多租户立项或 2027-03-31（先到者） | B10 建立 tenant 映射/RLS/每个入口的 PEP；补跨租户负例与审计；完成前不得宣称多租户，也不得用 `tenantId` 做授权判断。 |
| X-25 | P1-06 / P0-04（真栈证据） | **状态 2026-11-23**：隔离 D5 canary 已通过 NamedVersion/index/id 只读打开、几何/树、head 不变、写拒绝；发现两个真实缺陷并已修复+单测：baseline checkpoint `changesetId=""` 解析失败（现 index 0 归一化 null，非 baseline 仍 40-hex）、IPC open/close key 日志泄漏绝对缓存路径（新增 `safeKeyForLog`，key/fileName 日志只输出 `path:<basename>`）。**2026-11-24 隔离 canary 重跑通过**：baseline index 0、NV/index/id、几何/树、head 不变、写/保存/push/pull/abandon/可写重开 403、key 日志仅 `path:<basename>`；残余为 native loader dev-build 绝对路径与 `err.stack` 路径输出，以及 B3 per-doc ACL/200–1000 性能；例外保持 open，不宣称 D5 完成。 | 不得宣称 D5 完成或 G1 Gate 通过；不得宣称版本打开已按用户 ACL 授权（B3 未完成）；key 日志已脱敏不等于所有 native/三方路径日志已清除。 | 平台/账本（MS+shared） | 2027-03-31（季度复核） | 重跑 `AIRR-2026-11-23-D5-VERSION-OPEN.md` §7.3 步骤 0–5（baseline index 0 成功且 checkpoint.changesetId=null、NV/index/id 几何/树、head 前后一致、save/push/pull/abandon 与可写重开 403、key 日志仅 `path:<basename>`）→ 证据回填 AIRR 后由 owner 关闭。 |
| X-27 | G1 Gate（身份/权限分离）/ P0-07 | **B3.1d MS 写强制（2026-11-24，d1–d5 已实现，默认 off，已本地提交）**：`AIRR-2026-11-24-B3.1d-MS-WRITE-ENFORCE.md` 新增 `AUTH_B3_WRITE_MODE=off/enforce`（默认 off；enforce 要求 `AUTH_OBO_MODE=shadow`+`AUTH_OBO_SERVICE_NAME`+`DIRECT_EDIT_GUARD_MODE=enforce`，非法组合启动失败；回滚=off，无迁移）。写入口动作映射：FeatureOp 写/预览/PartStudio create-rename-delete/renameFeature/renameBody/acquireWriteLease/直改/save/pull=`doc.write`；push=`doc.write`+`changeset.push`；abandon=`briefcase.write`；release lease 不强制。决策先于 `getFeatureService`/`ensureInitialized`/EditTxn/db save-push-pull-abandon/lease 获取/直改方法体，deny/unavailable fail closed（`AuthorizationDenied` 403 / `AuthorizationUnavailable` 503），无共享 key/JWT/legacy 回退；写决策缓存强制 ≤5s（读仍 ≤30s）；`pepCoverage` v4 将 8 个写入口列为 `covered-enforce`（off 时 inert）。证据=MS 全量 168 files/1724 passed +1 expected fail +8 skipped、tsc/build/新文件 eslint 绿；**隔离 Hub+MS 写 gate/OBO canary 通过**（admin feature/push allow，View/outsider/ secured fresh deny，真实 saveChanges 拒绝，直改 hook 拒绝；Hub 日志无 key/admin password/x-service-token 命中）；**native 写 canary 通过**（真实 Hub CloudSqlite baseline → native briefcase 下载/打开；FeatureOp 10×10×5 体积 500 并 push changeset 2；native mirror 体积 1000 并 push changeset 3；第二次 briefcase 在 changeset 3 打开；outsider feature/save/direct 均 `AuthorizationDenied`；Hub changesets 1/2/3 `fileUploaded`，日志无 key/token）；**未证明**读强制+native 组合、p95、撤销窗口、直改保存点二次授权与 push 用户归因。B4 Write 仍 Manage-only（显式 Edit/Write grant 预期 deny）、handle 15m/16 uses 预算未改、push 仍服务账号（X-21）、直改命令 start/`endEdits` 保存边界未二次授权、读路径 init 写未处理，均为上线前待决/阻塞。**B3.1c MS 读强制（2026-11-24，已本地提交，默认 off）**：MS 新增 `AUTH_B3_READ_MODE=off/enforce`（enforce 要求 `AUTH_OBO_MODE=shadow` + `AUTH_OBO_SERVICE_NAME`，非法组合启动失败；回滚=off，无迁移），复用既有 OBO handle/单 iModel OBO/Hub `POST /internal/v1/authz/decisions`：`downloadBriefcase`/`openBriefcase` 按 readonly=`doc.read`、rw=`doc.read`+`briefcase.write`，version-open/FeatureOp 读 `doc.read`；决策先于 briefcase reserve/download、db close/open、Hub resolver 与 `ensureInitialized`；deny/unavailable fail closed（`AuthorizationDenied` 403 / `AuthorizationUnavailable` 503），不回退共享 key/JWT/legacy；OBO 按 iModel+scope 集合缓存（read→rw 重新 exchange）、决策按动作集合缓存（Hub TTL ≤30s）、首个读等待在途 handle provisioning。`pepCoverage` v3 将 5 个读入口列为 `covered-enforce`；`getFeatureFormModel`/未实现 open 单独分类；写/直改/save/push/pull 已由后续 B3.1d 实现（默认 off）；export/tile/progress/retry 仍未强制。证据=MS 全量 unit 163 files/1671 passed+1 expected fail+8 skipped、tsc/build/新文件 eslint 绿；**隔离 Hub+MS gate/OBO canary 通过**（真实 admin/View-share/outsider、rw/read-only、secured fresh-session、真实 OBO/decision、真实 handler 拒绝；Hub 日志无 agent key/admin password/x-service-token）；**读强制+native 组合未验证**（B3.1d native canary 在 `AUTH_B3_READ_MODE=off` 下已证明 native 下载/打开与 FeatureOp 读回）；未部署、未碰 live DB，不得宣称完整读链路真栈通过；同 session 在 isSecured 后受 30s 读决策缓存影响（fresh session 立即 deny）；handle 15m 到期后 enforce 读为 503（WS ticket 属 P2 前置）。**B3.1b Hub resolver 对等（2026-11-24，已本地提交）**：`AuthorizationService` 现为唯一权威——iTwin 成员/角色并集**本地组 `roleIds` 继承**（`imsGroups` 非空组 fail closed + `unsupported_group_source` 警告）、iTwin shares 执行（View/Edit/Manage→Read/Write/Manage；email/domain 按 dot 边界后缀；**denyList 优先于 owner/manage/显式 grant**；过期不活跃；secured 不授予；不进入 iTwin 级权限）、文档动作 `doc.read/doc.write/briefcase.write/changeset.push`（四维度 AND；写=Manage 兼容）；`/imodels/:id/permissions` 改为同一 resolver projection（Delete 与 DELETE 路由一致：iTwin manage，share deny 抑制）。additive 迁移 `20261124000005`（group roleIds）/`20261124000006`（OBO 四动作 scope）。证据：Hub 全量 unit 172/1560、tsc/eslint 绿、隔离 relational e2e 6/6（fresh Postgres，用后 `down -v`）。**仍未强制**：路由 guard/controller 行为未改，B3.1e 已对已标注内容路由提供 `AUTHZ_ENFORCE`（默认 off）；B3.1f 已关闭 access-control 子资源 IDOR、iTwin image delete、favorites/recents 写 ACL，当前 **42 条例外**（2026-11-28 P4 路由审计：Hub 反射目录 42；此前公开文档 43 为误写）；storage/tile 等仍未强制；MS 本地 FeatureOp 读已可在 `AUTH_B3_READ_MODE=enforce` 下强制（默认 off，未跑真栈），FeatureOp 写/直改/save/push/pull 已由 B3.1d 在 `AUTH_B3_WRITE_MODE=enforce` 下接 per-document ACL（默认 off）；B3.1f-a 已为 export/progress/retry 加默认 off 的 gate（export=`doc.read`，progress/retry enforce 下 fail-closed）；storage/tile 仍无 per-document ACL；Hub 列表可见性/favorites/recents/exports/repositories/files/baseline failed/requeue/`/imodels/admin/*` 等 B3.1f 后 **42** 条路由（2026-11-28 P4 审计更正）仅有 handler/legacy guard 或服务 key；BFF `/api/*` 仅终止 JWT 后透传；WA baseline/storage/tile 仍 legacy；share deny 未作用于 iTwin 级管理路由（明确边界）。**B3.1g/B4（2026-11-24，工作树实现/设计）**：B3.1g 负例矩阵 69 cells（61 pass/0 fail/8 unproven）；`AUTHZ_WRITE_SEMANTICS=manage_compat|write` 默认 manage_compat，write 仅影响 action resolver/OBO/decision/projection，公共 REST 路由仍 `@RequirePermission(IMODELS_MANAGE)`，不可生产开启；share Edit 映射 `imodels_write`。**B3.1e Hub 内容路由强制（2026-11-24，实现完成，默认 off，工作树未提交）**：`AUTHZ_ENFORCE=off|read|write`（`full` 启动失败）；`read` 对带 `@RequirePermission` 的 GET/HEAD 路由、`write` 对全部方法，将有效 `X-API-Key` 从授权旁路降为传输因子——有用户 JWT 则回落既有 RBAC，仅 key 无用户 401；签名 service principal 仍按 data-plane scope；原 46 条未标注例外中 4 条 favorites/recents 写已由 B3.1f 关闭，当前 **42** 条保持 legacy（2026-11-28 P4 审计更正；B3.1e 时点公开口径误写 43）；B3.1a 路由门禁升级为“元数据 + ACL guard 存在”。证据=全量 172 suites/1570 tests、tsc/eslint 绿；隔离 Hub canary（off/read/write）通过（off outsider+key GET=200；read 同请求 403、admin=200、POST legacy；write POST=403、admin 422；日志无 key/token）；全量 suite 见 AIRR。**未做**：B3.1f 后 **42** 条例外（2026-11-28 P4 审计更正；此前 43；含 favorites/recents 列表分页残余）、files、baseline/admin、storage/tile、BFF/MS/WA；服务 scope 未绑定单 iModel；不得宣称 Hub 数据面 PEP 完整。此前 B3.1a：MS `pepCoverage` v2、Hub 路由元数据门禁与 BFF manifest 已把审计入口显式分类。 | 覆盖清单不是 ACL 结论；不得因清单存在宣称 B3 完成或入口已受 ACL 保护；新增内容路由必须有 `@RequirePermission`/`@RequireServiceAuth` 或登记例外，否则测试失败。 | 平台/安全 | 2027-03-31（B3.1b–g 强制前必须收敛） | 退出=B3.1b–g 将每个入口改为 `covered-enforce`/`fail-closed` 或正式独立例外；Hub `PEP_ROUTE_EXCEPTIONS` 缩至零/仅公开路由；MS manifest 无 `p0-not-covered`；BFF/WA/storage 入口接入 PEP 或关闭。 |
| X-26 | G1 Gate（B7 审计）/ P0-07 / P1-11 | G1 B7 v1 只覆盖 authz shadow decision 的 `audit_events`（DB 触发器 append-only + v1 哈希链 + service-only 查询/校验，见 `AIRR-2026-11-23-B7-AUDIT-V1.md`）。**未覆盖**登录/登出/撤权、权限/成员/角色变更、iModel/changeset/briefcase 写、FeatureOp/直改、导出、checkpoint 调度/claim、storage SAS、webhook 管理等高风险操作；**未实现**“审计失败即阻断”。WORM 仅本地 PostgreSQL 触发器：表 owner/超级用户可显式禁用/删除，无异地不可变副本/对象锁/保留期/legal hold；链无法检测删除最新行；有权限者禁用触发器后可重算整链，本地表无法自证被重写；`createdAt` 哈希为毫秒精度；查询/校验仍用共享 `AGENT_API_KEY`（B6），`tenantId=NULL`（B10）。 | 不得宣称 B7/WORM/合规审计完成或高风险操作已被审计/阻断；尾删、整链重写与亚毫秒时间篡改在无外部锚定时不可检测；有 DB owner 权限者可禁用触发器。B7 v1 证据仅限单元 + 隔离 relational e2e。 | 平台/安全 | 2027-03-31（季度复核；B7 enforcement/G1 Gate 前必须收敛） | 建立高风险操作清单并接同一 append，定义 HITL/阻断与覆盖断言；异地不可变保留 + 周期链头锚定（`lastSeq+entryHash`）使尾删/整链重写可检测；补保留期/DSR；B6 服务身份、B10 租户后关闭；验收=篡改/尾删/整链重写/跨租户负例与高风险操作 fail-closed 真栈证据。 |
| X-28 | P0-07（公开仓私有路径卫生） | **2026-12-02 路径清理后的有界残余**：历史 ADR/AIRR/计划/设计文档中的宿主绝对路径与私有源码文件路径已替换为组件/符号名或仓外受控证据库引用（`stage0-20261201`/`refresh-20261202`）。剩余仅限：(a) GitHub Actions runner 工作区 `D:\a\tiangong-kaiwu`（`docs/RELEASE-CHECKLIST.md`）；(b) 公开产物路径 `dist-backend/modeling-server/...`（构建产物，非私有源码）；(c) 运行期容器卷路径 `/build/luban-backend/webhook-agent/data`（备份/恢复与 compose）；(d) 运行期 `$env:TEMP` 日志/下载路径（部署/上手指南、根 `README.md`、`luban-cad/CLAUDE.md`）；(e) 私有 parity 证据仓 `onshape-parity-data` 的受控证据文件名（无宿主路径）；(f) 必须匹配运行期路径的功能脚本/编排（`scripts/stop-ms-host.ps1`、`scripts/replace-imodeljs-native.ps1`、`scripts/backup-stack.ps1`、`scripts/restore-stack.ps1`、`scripts/parity/run-batch.mjs`、`luban-cad/docker-closure.cjs`、`docker-compose*.yml`、`.dockerignore`、e2e fixtures 与已跟踪 `.superpowers/sdd` 探针）；(g) GPL/libslvs 与 `slvs.node` 许可讨论（无宿主/私有源码路径）。 | 上述字符串不暴露私有源码内容或密钥；替换会破坏运行期路径匹配、产物定位或证据可追溯性。 | 文档/平台 | 2027-03-31（季度复核） | 逐项复核：产物路径随发布布局更新；容器/脚本路径由对应 owner 在运行布局变更时同步；parity 证据文件名只在私有证据仓索引内保留；新增例外须在本表登记，功能脚本不得静默重写。 |

| X-29 | P0-02/P0-08（生成 API report 门） | **已关闭（2026-12-06，N8）**：`BriefcaseManager.IncomingChangesetGate` 补 `@internal` 文档标签，与 `IncomingChangesetGateInfo` 一致；官方 `npm run extract-api` 干净重生成 `common/api/core-backend.api.md` 与 summary CSV（未手改），`CI=true npm run extract-api` 严格比对 exit 0。report 同时带入既有 N3C/C0.4 的 `@internal` PSBRep 握手符号（`PSBRepRuntimeHandshakeNativeApi`/`PSBRepRuntimeHandshakeResult`/`tryGetNativePlatform`/`validatePSBRepRuntimeHandshake`），无 public 漂移。 | 无剩余阻塞；残余仅：公开仓根 CI 仍不运行 core-backend extract-api（宽口径由 X-09 跟踪）；本次改动未 commit/push，report 基线待随 N8 合入。 | Native/架构（itwinjs-core） | 2027-03-31（季度复核） | **已完成（2026-12-06）**：`rush build --to @itwin/core-backend` 通过；`npm run extract-api` 与 `CI=true npm run extract-api` 均 exit 0；`BriefcaseManager` hubaccess 定向 7/7；私有 modeling-server 按名导入两类型 `tsc --noEmit` 通过（`stripInternal:false`，标签仅文档级）。后续 core 公共签名变更须重跑同一校验，不得手改 report。 |
| X-30 | P0-06/P0-07（schema 兼容/发布）/ AG1 M3 | **DECIDED（recreate-only，2026-12-07 Owner directive）**：pre-M3 1.0.4 文档（在 M3 sketch 类折入 1.0.4 之前创建）继续以稳定码 `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place repair migration**。Owner 2026-12-07 指令：架构/技术路线定稿前，demo 数据无需保留（可重建）。本决定**不是**“兼容已修复”：旧 1.0.4 文档需重新创建；不关闭 Gate/release。 | 旧 1.0.4 文档无法就地打开（已接受）；无数据迁移/保留承诺 | M3/后端/数据 | Owner 决定 2026-12-07；2027-03-31（季度复核） | **已选定 recreate-only**：保持 fail-closed 稳定码与测试；发布说明明确 pre-M3 1.0.4 文档需重建；若未来真实用户数据需要迁移，另行 ADR + 迁移/回滚/旧 fixture 评审。不得据此宣称兼容/已修复/已关闭 Gate 或 release。 |
| X-31 | P0-07/P1-02（契约冻结覆盖）/ R1 | **已关闭（2026-12-07，DOCS-X31）**：新增独立 `scripts/check-rpc-validator-freeze.mjs` + `docs/architecture/rpc-validator-freeze.json` + `scripts/check-rpc-validator-freeze.test.mjs`，冻结 `src/rpc/v2-fields.ts` 的**完整模块 token 流**（导出声明+内部函数体；注释/空白忽略），内部 helper 的语义回归（如放宽 `paramsVersion`）会 drift；CI `unit` job 运行专用步骤，`--update` 不在 CI。未改 `contract-freeze.json`/contract bundle/schema 语义，Feature RPC 1.88.0 不变。 | 无当前冻结盲点阻塞；残余：该 gate 只覆盖 validator 模块本身，其委托的 `identity-v2`/`params-envelope` 等依赖仍只有 modeling 导出面冻结与单测覆盖 | shared/契约 | 2027-03-31（季度复核） | **已完成（2026-12-07）**：gate/manifest/test 本地 PASS；`check-contract-freeze`、`check-modeling-freeze`、`check-contract-bundle --mode ci|release` 复跑 PASS（新 gate 与既有冻结/bundle 独立）。后续 validator 语义变更须同 PR 更新 manifest 并评审；不得把本 gate 当 release/Gate 证据。 |
| X-32 | P0-06（schema 迁移）/ AG1 M3 | **ACCEPTED RESIDUAL（2026-12-07 Owner directive）**：`applyLubanCad104Migration` 直接服务调用按 schema/version/naming/params/sketch 顺序执行，**不是跨阶段 all-or-nothing**；失败可能留下已提交的前序阶段。**支持路径仅为维护 CLI/staged**（`migrate-lubancad --apply --backup`：本地备份 + manifest + staging 同目录 copy + 成功原子替换；失败目标零写/备份保留）；直接调用服务 API 不在支持范围。 | 直接服务调用者可能观察到部分阶段提交；无跨阶段回滚保证 | M3/后端/数据 | 2027-03-31（季度复核；随 M3/产品迁移 UX 复核） | **已接受为残余，不做代码改动**：文档/发布说明明确只支持 CLI/staged 路径；保留阶段内单事务与失败零写；若未来直接服务 API 成为产品路径，另行 ADR 设计跨阶段事务/补偿与故障注入证据。不得宣称跨阶段全有或全无。 |
| X-33 | P0-04/P0-06（schema）/ OD-IP-2 | **INTERIM（2026-12-07，owner-approved scoped）**：拓扑 `TopologyBinding` 的 `outputRevision` 最小权威存储在既有 `DocumentIdentity` 元素 `jsonProperties.luban.outputRevision`（版本化严格标记：文档级单调 sequence + 每 Feature 最近成功求值 revision；只在该 FeatureOp `EditTxn` 内写，undo/redo 历史回放不 stamp），而不是 AG1-BIS-SCHEMA-BACKEND-DESIGN 中的 `FeaturePort` element + `OutputRevision` aspect。原因：owner D-2026-12-07-04 要求先实现/批准权威再分配 binding，而 FeaturePort schema 形状仍属设计（ADR-G2-05 Proposed / OPEN-BIS-5，schema ADR 未批）。当前影响：只有隐式 `main` 输出 port、无 FeaturePort 元素；authority 与 binding 同事务、缺失/损坏/前向版本 fail closed；revision-scoped binding 语义（同 kernel id 不同 output revision = 不同 binding）已按 BIS B0 模型实现。 | 架构/后端 | schema ADR 批准后下一迁移窗口（不晚于 FeaturePort 落地） | 按批准的 schema ADR 迁移到 `FeaturePort`/`OutputRevision`（或正式修订该设计并登记），迁移写 id-map/回读校验/回滚 fixture；迁移前不得宣称 FeaturePort 完成或多 output port。 |
| X-34 | P0-04/P0-06（journal/ledger）/ ADR-MAP-09 | **INTERIM（2026-12-08，owner-approved scoped）**：ADR-MAP-09 `CommandJournal` 的 durable **non-undoable high-water** 暂存在服务端 ledger（不是可被 native undo 删除的 BIS 行），保证 `journalSeq` 跨重启、native undo、失败多事务组回滚均不复用；journal 事件仍以 `OpLogEntry opType=commandJournal` 持久化，ledger 只存高水位/epoch 校验，不复制事件、不存几何/身份。落地前 Q-7/token 获取保持 disabled。 | 架构/后端 | 正式 journal/ledger schema ADR 批准后的迁移窗口 | 迁移到批准的 BIS/ledger schema；验证重启/undo/失败组 no-reuse、跨文档隔离与回滚 fixture；迁移前不得宣称 Q-7/严格 no-reuse 完成。 |
| X-35 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-11，Owner 指令）**：`CCB-20261211-001`（1.91.0 additive 只读 `getHistoryTree`）的 CCB Approver 与 ARB 均由 Owner `chenjinxian` 签署；requester 亦为 P1 Architecture/Platform。原因：项目无独立 CCB/ARB 评审者。类型：治理/流程例外（非技术 P0 豁免，不豁免安全/许可/数据迁移红线）。 | 该条目由同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他条目先例；1.91 未发布、未产品启用、未 Shipped。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 一旦存在独立评审者，后续 contract change 必须由非 requester 独立签署；本例外仅覆盖 `CCB-20261211-001`；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-36 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-11，Owner 指令）**：B-lite 私有 iModel schema **1.0.6 additive**（`HistoryRowProjection`/`HistoryProjectionState`）与持久 revision 语义的 ARB/CCB 均由 Owner `chenjinxian` 签署；对应 `CCB-20261211-002`；无公共 shared/RPC/wire DTO 变化。原因：项目无独立 CCB/ARB 评审者。类型：治理/流程例外（非技术 P0 豁免，不豁免安全/许可/数据迁移红线）。 | 同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他条目先例；1.0.6 未发布、未产品启用、未回填/迁移。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 仅覆盖 B-lite 1.0.6/revision；一旦存在独立评审者，后续 contract change 必须由非 requester 独立签署；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-37 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-11，Owner 指令延续）**：shared **1.92.0** sketch owner/ports/input additive 与私有 **1.0.7** sketch row projection schema 的 ARB/CCB 均由 Owner `chenjinxian` 签署；对应 `CCB-20261211-003`；类型：治理/流程例外（非技术 P0 豁免）。 | 同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他条目先例；1.92/1.0.7 未发布、未产品启用、未回填/迁移；真栈 42 checks 仅 default-off。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 仅覆盖 CCB-20261211-003（1.92/1.0.7）；有独立评审者后后续 contract change 必须独立签署；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-38 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-11，Owner 指令延续）**：R2 精确版本门（私有 backend 读侧版本投影）的 ARB/CCB 由 Owner `chenjinxian` 签署；对应 `CCB-20261211-004`；无公共 RPC/DTO 变更；default off。 | 同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他条目先例；R2 未产品启用/发布；shadow 真栈未证明。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 仅覆盖 CCB-20261211-004；有独立评审者后后续 change 必须独立签署；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-39 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-12，Owner 指令/条件批准）**：`CCB-20261212-001`（ADR-FREEZE-PACK，FT-01..07）的 CCB Approver 与 ARB 均由 Owner `chenjinxian` 签署；条件：FT-04 只冻结框架+第一闭环 Extrude、FT-03 第一闭环行投影 ports、FT-06 VS-BIS Go 为 VS-PS 门、FT-07 只先冻结边界（native v3/SolverCore 另立 ADR、Legal 许可结论待补）、FT-05 V2 RPC 另立 CCB、FT-02 NamingLedger schema/迁移另立 CCB。类型：治理/流程例外（非技术 P0 豁免，不豁免安全/许可/数据迁移红线）。 | 同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他项目先例；ADR 冻结不等于 wire/schema 冻结、实现授权、产品启用或 release。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 仅覆盖 `CCB-20261212-001` 与 FT-01..07 架构冻结；实现前仍需各 schema/RPC/版本 CCB；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-40 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；P0-04 流程） | **单人项目治理例外（2026-12-12，Owner 指令）**：`CCB-20261212-002`（单轨收敛：SketchDesign v2-only 产品路线 + RPC 1.92 下限）的 CCB Approver 与 ARB 均由 Owner `chenjinxian` 签署；类型：治理/流程例外（非技术 P0 豁免）。 | 同一人担任 requester/approver/owner；独立复核不可得；不得据此宣称多人治理或作为其他条目先例；本决策不是 wire/schema 冻结、不是实现完成、不是证据/发布；V1 wire 删除仍须 paired backend + breaking/major。 | Owner（chenjinxian） | 一旦存在独立评审者立即失效；否则 2027-03-31（季度复核） | 仅覆盖 `CCB-20261212-002`；有独立评审者后后续 change 必须独立签署；不得作为多人项目自批先例；记录角色+日期；复核本表。 |
| X-41 | P0-06（schema/params 迁移） | **ACCEPTED（2026-12-12，Owner 指令）**：v2-only 产品路线下旧 v1 草图文档**只读可打开、不可编辑**；不迁移/不回填（P-18 A 保持）；v1 写入口 fail-closed（稳定码），无 v1 写兼容承诺；legacy read adapter 仅用于旧数据读取，**保留至旧文档退役/迁移 ADR；S5 不删除读路径**。 | 旧 v1 文档无法编辑；无迁移/回滚 fixture；P0-06 的“迁移+旧库 fixture+回滚”未满足。 | 平台/草图/数据 | 2027-03-31（季度复核；v2 迁移/回填立项时关闭） | 完成 v2 工具/实体/求解/输出/undo 补齐（S4）并另立迁移 ADR（含回滚/旧 fixture）后关闭；legacy read adapter 在旧文档退役/迁移 ADR 批准前不得删除；若未来真实用户数据需要迁移，必须走完整迁移门；完成前不得宣称兼容已修复、已迁移或 P0-06 合规。 |
| X-42 | P1-06/CI gate（lint 既有债务） | **REGISTERED（2026-12-14，R1-1a 复核登记）**：`@luban-cad/shared` lint 在 main 上存在 8 个 pre-existing 错误（`opDsl.test.ts:411`、`sketch-v2-delete.test.ts:16/28`、`LubanFeatureRpcInterface.test.ts:804`、`LubanFeatureRpcInterface.ts:1072`、`v2-fields.ts:4375/4406`、`sketch-v2.test.ts:560`）；R1-1a 引入的 4 个 `sort-imports` 已修复，未新增。 | shared CI lint job 仍红；不得把“lint green”写成事实；这是 P1 债务登记，不是 P0 技术豁免。 | SP1/共享契约 owner | 2026-02-28（或 lint 清理切片合并时关闭） | 独立清理这 8 个错误（或逐项登记为有意例外）；关闭前合并门按“无新增 lint 错误”判定，并在 PR 写明既有债务。 |
| X-43 | CCB/ARB 非 requester 独立签署（CONTRACT-CHANGE-BOARD §4；当前 train 1.93–1.95） | **单人项目治理例外（2026-12-14，Owner 指令）**：`CCB-20261213-001`（1.93 `outputState`）、`CCB-20261213-002`（1.94 `entityClass`）与 `CCB-20261214-001`（1.95 R1-1a）的 CCB Approver/ARB 由 Owner `chenjinxian` 签署；范围仅这三条；QA/Legal/独立 runner 不在内。 | 同一人担任 requester/approver/owner；不得据此宣称多人治理或作为后续先例；三条均未发布/未启用；R1-1a 已本地合并但未 push。 | Owner（chenjinxian） | 独立评审者出现即失效；否则 2027-03-31（季度复核） | 仅覆盖三条；QA/Legal 证据仍须独立取得；记录角色+日期；复核本表。 |

> 2026-12-11（单人项目治理例外）：新增 **X-35**——`CCB-20261211-001` 的
> 2026-12-12（条件批准）：新增 **X-39**——`CCB-20261212-001` 的 Owner/ARB/CCB 条件签署；条件与范围见上；不改变 Gate/Release。
> CCB Approver 与 ARB 均由 Owner `chenjinxian` 签署（项目无独立 CCB/ARB
> 评审者）；仅覆盖该条目；一旦存在独立评审者，后续 contract change 必须由
> 非 requester 独立签署；不得作为多人项目自批先例。该例外是治理/流程例外，
> 不豁免安全/许可/数据迁移红线；1.91 未发布、未产品启用、未 Shipped；
> Gate/Stage 不变。
>
> 2026-12-11（单人项目治理例外，续）：新增 **X-36**——B-lite 私有 iModel
> schema 1.0.6 additive 与持久 revision 语义的 ARB/CCB 均由 Owner
> `chenjinxian` 签署（对应 `CCB-20261211-002`）；仅覆盖该项；条件同 X-35；
> 1.0.6 未发布、未产品启用、未回填/迁移；Gate/Stage 不变。
>
> 2026-12-11（单人项目治理例外，续）：新增 **X-37**（CCB-20261211-003；
> shared 1.92 + 私有 1.0.7）与 **X-38**（CCB-20261211-004；R2），ARB/CCB
> 均由 Owner `chenjinxian` 签署；仅覆盖各自条目；条件同前；均 default off、
> 未发布/未启用/未迁移；Gate/Stage 不变。
>
> 2026-12-06（N8，X-29 关闭）：`BriefcaseManager.IncomingChangesetGate` 补齐文档并统一为
> `@internal`；官方 `npm run extract-api` 重生成 core-backend API report + summary，
> `CI=true npm run extract-api` 严格比对 exit 0；`rush build --to @itwin/core-backend`
> 通过；`BriefcaseManager` hubaccess 定向 7/7；私有 modeling-server 按名导入两类型
> `tsc --noEmit` 通过（`stripInternal:false`，标签仅文档级）。残余=公开仓根 CI 仍不跑
> core-backend extract-api（宽口径由 X-09 跟踪）。本次未 commit/push，Gate/Stage 不变。
>
> 2026-12-06：X-07 按 N3C 事实改写为 PSBRep checked-in baseline / 无 native 运行时握手（同日后续已实现运行时握手，见文末 X-07 记录）；新增 X-29（core-backend extract-api 既有 known-red；编号复用说明：X-08 已由 libslvs GPL 占用，故用 X-29）。
>
> 2026-12-02：新增 X-28；本次 P0-07 路径清理只替换宿主/私有文件路径，未改证据哈希、计数与技术结论。
>
> 2026-12-05（G1 #2 产品入口切片，X-27 保持 open）：MS 官方 IModels 客户端在
> `IMODELHUB_DATA_PLANE_AUTH_MODE=service-token` + `IMODELHUB_ATTRIBUTION_MODE=enforce`
> 下对 changesets/briefcases/checkpoints/locks/namedversions 读与 changeset/briefcase/lock
> 写发送 `X-Service-Token` + 当前会话 `X-OBO-Token`，并移除服务账号 JWT/共享
> `X-API-Key`；version resolver 读同源绑定；WA P3 baseline GET/POST 在 service-token
> 模式不再发送 JWT/X-API-Key；BFF 对 `/api` 与 HUB 前缀剥离浏览器提供的
> `X-API-Key`/`X-Service-Token`/`X-OBO-Token`/`X-Service-Name`。**仍 open**：Hub
> 默认仍为 `AUTH_SERVICE_CLIENTS_ENABLED=off`/key 未退役，Stage 1 部署需
> `shadow` + OBO/attribution enforce + `AUTHZ_ENFORCE=write`（产品路由降级共享 key；
> 模板见 `.env.example`）；全局 `AUTH_SERVICE_LEGACY_API_KEY=deny` 仍受未迁移 system
> 路由阻塞：`baselinefile/failed|requeue`、`/imodels/admin/*`、MS retry requeue、
> WA 内部触发/调试仍为共享 key system 路由；checkpoint-worker 数据面仍随请求发送
> 共享 key；BFF 仍无逐路由 PEP；未跑真实栈 canary。不得据此宣称 X-27/X-21 关闭
> 或共享 key 已退役。

---

## 例外申请格式

```
ID:
规则:
例外内容:
理由（为什么现在不能遵守）:
影响面（安全/数据/发布/许可）:
Owner:
失效日期:
退出计划（可验证）:
审批（P0 需架构 owner 签字）:
```

## 审计

- 每季度复核全部例外；到期项必须关闭或升级为 ADR。
- 新增 P0 例外必须在本表登记，否则视为违规。
- 例外不得用于绕过安全/许可/数据迁移红线。

> 2026-12-12（单轨收敛）：新增 **X-40**（CCB-20261212-002 单人签署）与 **X-41**
> （P0-06 旧 v1 草图文档只读/不迁移，Owner 接受）。X-41 是登记例外，不是兼容已修复；
> 真栈在 paired backend 前未执行；Gate/Release/能力账本不变。

*最后更新：2026-11-28（P1 Phase 4 收口：X-27 路由例外计数对齐为 **42**——2026-11-28 P4 审计，此前公开文档 43 为误写；历史 AIRR 快照保留原文并加注；B1.2b/X-20 收窄：每消息 freshness gate 默认 5000ms、FIFO 上限 64 条/4 MiB、溢出 4408、真实隔离栈 19/19；X-20 **仍 open**（空闲 socket 周期关闭 gap），未 push/未勾 Gate）；此前：2026-11-24（G1 第三波：B3.1g 69/61/8、B4 write resolver-only、200 cold-open baseline、MS build reproducibility、G0 隔离复测；均未提交/未勾 Gate；此前同日：G1 第二波：B3.1f-a export/progress/retry 默认 off gate、W3 读纯化+undo 隔离、D6 NV↔checkpoint 绑定、DR Phase A harness、release profile、G2 预冻结与 B2.2/B6 P4b/B4 设计包；均为工作树/隔离证据，未部署未勾 Gate；此前同日：G1 B3.1f Hub 跨 iTwin 授权收口：access-control 子资源绑定路径 iTwin、iTwin image delete 归属、favorites/recents 写 ACL + 读 resolver 过滤；跨 iTwin 404；Hub 全量 175 suites/1589 tests、tsc/eslint 绿；行为变化（missing delete 404、favorites 写需 iTwin webview）待产品裁决，未部署/未提交；此前同日：G1 B3.1e Hub 内容路由强制（默认 off，工作树未提交）：`AUTHZ_ENFORCE=off|read|write`，已标注内容路由的共享 key 去授权（read=GET/HEAD、write=全部方法），有用户回落 RBAC、仅 key 401，签名 service principal 仍 scope-only，46 条例外保持 legacy；路由门禁升级为元数据+ACL guard 存在；全量 172 suites/1570 tests、tsc/eslint 绿，隔离 Hub off/read/write canary 通过（off outsider+key GET=200；read=403、admin=200、POST legacy；write POST=403），日志无 key/token；此前同日：G1 B3.1d native 写 canary 通过（真实 Hub CloudSqlite baseline→native briefcase 下载/打开、FeatureOp 体积 500→changeset 2、native mirror 体积 1000→changeset 3、二次 briefcase 打开 changeset 3、outsider feature/save/direct deny；读强制+native 组合/p95/撤销窗口/push 归因未证）；此前同日：G1 B3.1d MS 写强制 d1–d5 实现（默认 off，已本地提交）：`AUTH_B3_WRITE_MODE=off/enforce`（enforce 要求 OBO shadow + service name + direct-edit guard enforce）、8 个写入口 gate、直改 ACL hook、写决策 ≤5s、`pepCoverage` v4；MS 全量 168 files/1724 passed+1 expected fail+8 skipped、tsc/build/新文件 eslint 绿；隔离 Hub+MS 写 gate/OBO canary 通过；native 写 canary 见前（真实下载/打开、FeatureOp、push、直改 mirror、outsider deny；读强制+native 组合未证），B4 Manage-only/handle 预算/push 服务账号/直改保存边界为残余，B3/X-21 open；此前同日：G1 B3.1c MS 读强制：`AUTH_B3_READ_MODE=off|enforce`（默认 off；enforce 要求 OBO shadow + service name），download/open rw=doc.read+briefcase.write、readonly/version/FeatureOp 读=doc.read，决策先于 reserve/download/db open/resolver/ensureInitialized，deny/unavailable 分别 403/503 且无 legacy 回退；OBO 按 iModel+scope、决策按动作集合缓存，首个读等待在途 provisioning；pepCoverage v3 5 个读入口 covered-enforce；MS 全量 163 files/1671 passed+1 expected fail+8 skipped、tsc/build/新文件 eslint 绿；隔离 Hub+MS gate/OBO canary 通过；native 下载/打开由 B3.1d native canary 在 read off 下证明（读强制+native 未验证），未部署/未碰 live DB，B3.1d 写强制已在后续切片实现（见前），路由级强制仍 future，B3/X-21 open，已本地提交；此前同日：G1 B3.1b Hub resolver 对等：groups/本地组 roleIds、iTwin shares（email/domain/deny/expiry，secured 不授予）、`doc.read/doc.write/briefcase.write/changeset.push` 四动作与四维度 AND、`/permissions` 与决策端点同一 resolver；additive 迁移 `20261124000005`/`20261124000006`；Hub 全量 unit 172/1560、tsc/eslint 绿、隔离 relational e2e 6/6（fresh Postgres，用后 down -v）；路由级强制仍 B3.1c–g，B3/X-21 open，已本地提交；此前同日：G1 B3.1a PEP 覆盖分类：MS manifest v2 30 入口、Hub 46 条路由例外门禁、BFF manifest；仅分类未强制、未跑真栈，B3/X-21 open；此前：G1 B6 P4a：MS/worker/WA 客户端数据面显式 opt-in（默认 legacy）、官方 `restClient` 接缝按 P3 矩阵路由注入、三进程 provider 复用/新增、单元/fake-Hub 绿；未跑部署 canary、owner 写仍 legacy，B6/X-21 保持 open；此前同日：G1 B6 P3：Hub 官方数据面选定路由接入 `DataPlaneAuthGuard` + closed `data.*` scope 矩阵（additive 迁移 `20261124000004`）、逐端点服务 pin、owner 依赖路由 legacy-only、service 行为归因；单元/tsc/eslint 绿，隔离 relational e2e 6/6（fresh Postgres 真实应用迁移；评审中修复 P2/P3 迁移 CHECK JSON 字面量缺陷）；客户端未迁移、未跑部署 canary，B6/X-21 保持 open；此前同日：G1 B6 P2 Hub `session-status` 接入 `ServiceAuthGuard` + 新 scope `session.status`，MS session-status/OBO shadow 内部调用 code-only 改用 `X-Service-Token`；G1 B6 P0 Hub `service_clients` + scrypt 哈希 + `/auth/token/service` + `ServiceAuthGuard` 双模接入 audit/authz/delegation/checkpoint；checkpoint-worker 内部控制面 code-only 改用 `X-Service-Token`（无真栈 canary）；2026-11-23：G1 账本硬化 X-16/X-17、B5a X-18、C6 X-19、B1.2c X-20、B2/B3 X-21/X-22、D4b X-23/X-24、D5 X-25、B7 v1 X-26）*

> 2026-12-06：X-07 改写为 Native PSBRep interfaceVersion 2/38 checked-in baseline、
> 公开 addon 无版本/op 数查询、无 native 运行时握手；新增 X-29（core-backend
> extract-api 既有 release-tag known-red，编号说明见上）。本次仅文档变更，未
> commit/push/发布，未关闭任何例外，Gate/Stage 不变。
>
> 2026-12-06（N7-FIX）：`IModelDb.getMassProperties`、`elementGeometryRequest`、
> `updateElementGeometryCache`、`generateElementGraphics` 在 native 前调用同一
> PSBRep 运行时握手；缺失/partial/非数字/异常/version 3/opCount 37 →
> `blocked-unknown-capability` 且零 native op；新 addon 2/38 合法路径通过。
> `elementGeometryRequest` 先一次性 plain-data 快照，仅快照中的 own enumerable
> data property `skipBReps=true` 放行（native 在该路径跳过 ParasolidBRep），
> accessor/Proxy/未知 key 在 native 前拒绝（N7-FIX2，2026-12-06：guard 与 native
> 只消费同一快照；真实 mutation 窗口是 `elementId`/`onGeometry` accessor，其无法
> 在 native 读取期间翻转 `skipBReps`；`onGeometry` 回调改写用例仅证明快照隔离）；
> 其余纯 2D 请求无法在 native 前区分，pre-handshake addon 上会 fail-closed，
> 属刻意兼容性限制。残余见 X-07：
> 真栈 e2e、发布产物、Linux addon、托管 CI、其余非 op BRep 路径未全覆盖。
> 未 commit/push/发布；X-07 保持 open，Gate/Stage 不变。
>
> 2026-12-06（X-07 退出项实现）：imodel-native 重建 addon 并在 module exports 增
> `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`（仅
> `BENTLEYCONFIG_PARASOLID` 构建存在，缺失即消费方 fail-closed）；`NativeLibrary.ts`
> 声明同步；core `internal/NativePlatform.ts` 提供共享校验并在
> `IModelDb.createBRepGeometry`/`elementGeometryCacheOperation` 前调用；editor
> `NativeInterfaceContract` 在 `SolidModelingCommand.onStart` 与首个 native dispatch
> 前调用，失败抛 `blocked-unknown-capability` 且零 native op。实测：addon smoke
> 对 manifest 2/38 + exact-match + 非法入参 PASS；ctest NativeInterfaceFreeze/
> Manifest/BRepCore/PSBRepGeometry PASS；core guards 71 passing；editor 4 files/65
> tests、build/lint PASS；真实 addon 对 core/editor 编译产物校验 PASS。**X-07 保持
> open**：当时 workspace 二进制替换被运行中进程锁定（仅 typings overlay 成功）；
> 同日 19:28 占用进程退出后，sanctioned 脚本已把 rebuilt addon（`5E8E58…`，2/38）
> 替换进 workspace 与 `dist-backend`（`dist-backend` 为 dev-build overlay，非发布
> 产物）。真栈 e2e/发布产物/托管 native CI/其余非 op BRep 路径未完成；
> 未 commit/push/发布，Gate/Stage 不变。


> 2026-12-07（N7-FIX3，X-07 残余收敛）：`assertNativePSBRepRuntimeHandshake()` 与
> checked-in 2/38 baseline 移入 `core/backend/src/internal/PSBRepRuntime.ts`，并前置到
> 剩余 public core 非 op BRep 入口：`IModelDb.requestSnap`/`getGeometryContainment`/
> `exportGraphics`(+Async)/`exportPartGraphics`(+Async)/`simplifyElementGeometry`/
> `tiles.requestTileContent`、RPC-only `IModelReadRpcImpl.generateElementMeshes` 与
> 导出的 `ElementGraphics.ts` helper（单一 native choke point）。失败稳定
> `blocked-unknown-capability` 且零 native；上列入口含 2D 整体 fail-closed
> （`simplifyElementGeometry` 即使 `convertBReps:false` 也 fail-closed）；
> `tiles.getTileContent`/`requestTileTreeProps` 为纯读取/元数据，不设门。实测：
> core guards 194 passing；真实 addon standalone 6 passing；core-common/core-backend
> build、editor 4 files/65 tests、freeze/bundle ci PASS（DOCS-CLEAN `728ae63aab`
> 后 `a59829b6…`；R1-FIX 工作树 `37a9504c…` 与 DOCS-CLEAN2/R1 clean
> `36df28a2…`/`745410db…` 为历史；当前 2026-12-07 DOCS-CLEAN3 clean commit
> `0e04e95d…` 上重生成 `15c234d9…`，ci/release PASS；2026-12-07 DOCS-FINAL2
> 复核：已 push（HEAD=origin=06cb818307）、未 release；
> Gate/Stage 不变）。
> **X-07 仍 open**：进程内
> `_nativeDb`/`IModelNative.platform` 旁路、N3C 未知数值 op、N3D 请求快照负例、
> 三个非 op 入口真栈、发布产物、托管 native CI 未完成；G3 已完成 N3C 握手
> 正向/缺失与 N3E editor IPC 门真栈 PASS；未 commit/push/发布，Gate/Stage 不变。
>
> 2026-12-07（DOCS-FINAL3）：新增 **X-30**（pre-M3 1.0.4 文档兼容
> `SCHEMA_PRE_M3_104_UNSUPPORTED`；OPEN Owner/ADR，recreate-only vs future
> repair migration；无 in-place repair）与 **X-31**（`src/rpc/v2-fields.ts` 语义
> 不在 RPC interface freeze 覆盖内的显式残余）。**X-07 追加最终复核残余（仍
> open，未关闭）**：public Element/GeometryPart BRep write/restore（convert/write
> 边界）尚未前置握手，真栈负例未跑；native build wiring 以 3 个可提交 hunk
> 存在于 `iTwinBRepCore.cmake`/`BRepCore.mke` + root node interface checks，但
> **未提交**；`BRepData` tag 可经 public TS round-trip 降级；存在预存 native
> static-gate drift。上述均不是 release/真栈/Gate 证据；Gate/Stage 不变。
>
> 2026-12-07（DOCS-X31 决策收口）：**X-30 定为 recreate-only**（Owner 2026-12-07
> 指令：架构/技术路线定稿前 demo 数据无需保留；不构建 in-place repair；稳定码
> `SCHEMA_PRE_M3_104_UNSUPPORTED` 保持 fail-closed）；**X-31 关闭**（独立 gate
> `scripts/check-rpc-validator-freeze.mjs` + `docs/architecture/rpc-validator-freeze.json`
> + `node:test`，冻结 `v2-fields.ts` 完整模块 token 流；不改既有
> `contract-freeze.json`/bundle/schema，RPC 1.88.0 不变）；新增 **X-32**（接受
> `applyLubanCad104Migration` 直接服务顺序执行残余，仅支持 CLI/staged 迁移路径）。
> X-07/X-29 未改、X-30 代码行为未改；未 commit/push/release；Gate/Stage 不变。
>
> 2026-12-07（X-07 write/restore 最小切片）：把同一原生 PSBRep 运行时握手前置到
> 标准 public BRep 写入/恢复路径——`EditTxn.insertElement`/`updateElement`
> （`verifyWriteable` 之后、cache/native dispatch 与 catch 之外）与
> `GeometricElement3d`/`GeometricElement2d`/`GeometryPart` 的
> serialize/deserialize native convert 边界。新增 own-data/descriptor-aware 的
> 保守 BRep 形状检测（`geom` entry 的 `brep`、builder `entryArray` entry
> `opcode=25`、BRep-bearing 数组）；accessor/Proxy/继承/歧义形状 fail closed，
> binary `geometryStream` 按设计跳过；非 BRep 写入在 pre-handshake addon 上不受
> 影响。未改 native/BRepInterface/CapabilityGate，无 ABI/wire/API 契约变化；
> 定向 **76 passing**（组合 core X-07 guards **270 passing**）、extract-api exit 0
> 无 report diff。**X-07 仍 open**：handler mutation/TOCTOU（guard 不做 props
> 快照）、binary stream、`BRepData` tag 降级、`_nativeDb` 旁路、native build
> wiring 未提交、发布/Linux/CI/真栈残余未完成；未 commit/push/release，
> Gate/Stage 不变。
>
> 2026-12-07（X-07 write/restore 残余收敛：binary write + inline rewrite）：
> `EditTxn.insertElement`/`updateElement` 对 binary `geometryStream`
> （ArrayBuffer/ArrayBufferView/DataView；JS 侧无法证明不含 BRep）在**写入边界**按
> BRep 歧义处理——pre-handshake addon 上稳定 `blocked-unknown-capability` 且零
> native insert/update，loaded addon 2/38 时 no-op；`GeometricElement3d`/`2d`/
> `GeometryPart` 的 deserialize/恢复读取仍按设计跳过 binary（native 原样拷贝）。
> `IModelDb.inlineGeometryParts`（native `inlineGeometryPartReferences` 重写
> geometry stream 并删除 part）在 native 前无条件握手；pre-handshake fail-closed
> 且零 native，2/38 no-op。审计补充：本 fork **不存在** `ElementHandler` 类；
> `Element.insert/update`、`IModelDb.elements.insertElement/updateElement` 与回调
> `getIndirectTxn()` 均汇入已门控 EditTxn；`geom` entry 的 `brep` 成员与 builder
> `entryArray` `opcode=25` 仍是 BRep tag 载体；core 未发现标准 BRep-bearing
> aspect。实测 `ElementGeometryWriteHandshake` **93 passing**（新增 binary write /
> inline guard 用例；deserialize binary 保持放行）、既有 core X-07 guards
> **194 passing**（组合 **287 passing**）。**X-07 仍 open**：handler
> mutation/TOCTOU（guard 不做 props 快照）、binary deserialize 恢复读取、
> `IModelElementCloneContext.cloneElement` 的 native ImportContext 路径、进程内
> `_nativeDb`/`IModelNative.platform`、raw SQL/ECSQL 与 changeset apply/revert
> 数据层旁路、自定义 aspect opaque binary 载荷、`BRepData` tag 仍可经 public TS
> round-trip 降级、Linux/CI/发布产物/真栈负例未完成。未 commit/push/release；
> Gate/Stage 不变。
>
> 2026-12-14（R1-1a 复核）：新增 **X-42**——`@luban-cad/shared` lint 的 8 个 main
> 既有错误登记；R1-1a 引入的 4 个 `sort-imports` 已修复、无新增。该登记是 P1
> 债务，不是 P0 技术豁免，不改变 Gate/Release；合并门按“无新增 lint 错误”判定，
> 并在 PR 写明既有债务。
>
> 2026-12-14（Owner 签字授权）：新增 **X-43**——`CCB-20261213-001`（1.93）、
> `CCB-20261213-002`（1.94）与 `CCB-20261214-001`（1.95 R1-1a）的 CCB/ARB 由
> Owner `chenjinxian` 签署（单人项目；QA/Legal 不在内）；R1-1a 已本地合并、未 push；
> 不改变 Gate/Release。
