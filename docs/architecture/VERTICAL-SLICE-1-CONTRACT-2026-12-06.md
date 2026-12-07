# 垂直切片 1 契约（Slice-1，2026-12-06，Proposed）

> **状态：Proposed 垂直切片契约设计；本文件本身不是 ADR、不是 AIRR、不是 Owner/ARB
> 签字、不是实现授权、不是 Gate 证据、不是发布结论。**
> 日期：2026-12-06
> 输入（只读）：`ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md`、
> `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`、`SHARED-RUNTIME-BOUNDARY-2026-12-06.md`、
> `TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06.md`、
> `ADR-MAP-01/02/03/04/05/06/08/09`、`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、
> `INTERFACE-FREEZE-MATRIX.md`、`ADR-0026`、`AG1-EXECUTION-PLAN-2026-12-06.md`。
> 范围：**只使用公开/脱敏信息**；不写代码、不改既有规范/ADR/CLAUDE/product 代码、
> 不 commit、不派生子代理、不启动 live 栈。
> **Owner 决策（2026-12-06）**：D-01..D-12 已按推荐解签署——D-01 A、D-02 A、
> D-03/D-05 A、D-04 A、D-06 A、D-07 A、D-08 B、D-09 A、D-10 A、D-11 A。
> **D-12 签署时点仅按登记立场，不批准 ADR-MAP-15 与四份 AG1 AIRR；同日后续
> Owner 已通过 OD-01..OD-05 另行批准它们**（见
> `AG1-OWNER-DECISION-PACKET-2026-12-06.md`），Phase B 仍按
> `AG1-IMPLEMENTATION-KICKOFF` 逐域执行，不一次性全开。签署只产生决策记录，
> 不产生实现、发布或 Gate 通过。
> **现行状态不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release。**
> **本文所有实现/测试均为 `not-run` 的设计目标，不是通过声明。**

---

## 0. 一句话与边界

**用一个真实 Part Studio 链——矩形草图（参数/约束）→ extrude → split/boolean → fillet
（持久面/边引用）→ 修改参数 → 中间插入/rollback（范围允许时）→ 一次 undo → push →
冷重开 → 只读版本钉住——去证明目标契约的身份、历史、undo、零写、stale-base 与版本
边界能同时成立。任何一环不能在不静默改指、不半写、不伪造成功的前提下通过，就缩减
切片或改路线，而不是继续铺功能。**

本文定义的是**契约与验收设计**，不是完整 Part Studio/Assembly/Drawing，也不证明
Onshape 全量能力。它只覆盖这一个切片所需的最小契约面，并按 Owner 2026-12-06 已签的
D-01..D-12 采用推荐解（D-12 签署时点仅登记立场；同日后续 OD-01..OD-05 另行批准
ADR-MAP-15 与四份 AIRR）；未采纳分支只作为失败/回退条件保留，不作为默认实现依据。

---

## 1. 当前事实、进入前提与责任

### 1.1 当前公开基线（事实与证据等级）

| # | 事实 | 等级/来源 |
|---|---|---|
| 1 | Gate 状态：G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release | `docs` 当前状态 |
| 2 | `LubanFeatureRpcInterface` 源码 **1.87.0**；`LubanRpcInterface` **1.1.0**；`LubanIpcInterface` **1.1.0**（`downloadVersionBriefcase` additive）；`@luban-cad/shared` 包 semver **1.0.0** | `INTERFACE-FREEZE-MATRIX.md` |
| 3 | 源码 RPC 1.87.0、本地产物 1.86.0、已发布产物 1.85.0 存在版本列车差；契约 bundle 已记录但 artifact 对拍会报 drift | 生存性审计 §0.4、冻结矩阵 §4.2 |
| 4 | `applyFeatureOps` / `FeatureOpGroupResult` 是 1.86 的 operation group RPC 切片；**未接普通产品命令、草图、直接编辑，不能据此宣称统一 undo** | ADR-MAP-09 §1、冻结矩阵 |
| 5 | 只读版本打开是 `LubanIpcInterface` 1.1.0 的 additive 契约；`VersionOpenRequest` 精确 selector、`briefcaseId:0`、`readonly:true`、无写租约/head 变更；**ADR-0026 仍是 Proposed，X-25 真栈证据未执行** | `ADR-0026`、冻结矩阵 |
| 6 | `shared/src/modeling` 已有 31 模块/1,363 shared 单测（43 test files；modeling 1,018 tests；T1-Y 新增 workspace.ts，T1-AB 硬化到 `map-typed-workspace-selection/2`；T1-AB/T1-AD 记录时点为 29/41/1,303、modeling 958）与 23 suites/311 cases 的参考模型；**未接 RPC/backend、未做 StandaloneDb/真栈，不是产品证据**；T1-V/T1-AD 复核无 P0/P1，P2 债务见 AG1-PHASE-B-STATUS | 生存性审计 §1、§5、AG1-PHASE-B-STATUS |
| 7 | 选择仍是 `CanvasSelection{ownerBodyKey,topologyId,...}`；`modeling-selection-adapter` 有 35 个定向测试但**未接生产**；无 occurrence path、无 typed selection store | 类型化工作区/选择契约 §1.3 |
| 8 | 生产身份仍是 `bodyKey=ECInstanceId`、`LubanTopologyId{nodeId,entityId}`；无 NamingService/PersistentRef 生产接线；split 后多个子面/子边共享同一内核 ID | 生存性审计 §3.4、§5 P0-1/2（审计记录） |
| 9 | 生产历史是追加式单链 + 显示游标；insert 只追加尾、删除只允许尾、rollback 只切树不切几何；sketch 无持久 historyPosition | 生存性审计 §3.2、§5 P0-3（审计记录） |
| 10 | 生产草图把 solved 坐标合并进 `Sketch.params`；设计值与求解结果未分离；旧文档整体只能标 `legacySolvedSnapshot` | 生存性审计 §3.2、§5 P0-7（审计记录） |
| 11 | 生产几何求值仍在 MS 进程内，直接 `db.createBRepGeometry` 写回；**没有 GS**、没有 EvalRequest/ArtifactManifest/CAS/sourceToken 的生产路径 | 生存性审计 §3.2、§5 P0-9（审计记录） |
| 12 | 内核 FaceId 是 `(nodeId,entityId)`，split 后多面共享；vertex 由三面派生；Loft 不赋 nodeId；BRep 落盘无 format/kernel 标签；PSBRep 无运行时版本握手 | 生存性审计 §3.4、§5 P1-22（审计记录） |
| 13 | push/checkpoint 有真实 worker/账本资产，但审计记录 push 无持久 outbox、Named Version 未绑定真实 checkpoint、默认 ACL/OBO/归因仍有缺口 | 生存性审计 §3.3、§5 P1-19/20（审计记录） |
| 14 | `AG1-BIS-SCHEMA-BACKEND-DESIGN` 是 **Design only；AIRR Owner approved 2026-12-06**；类名、版本、索引、拓扑身份载体均未冻结，仍受私有 schema/migration ADR | 该文件文首与 §8 |
| 15 | Owner 2026-12-06 已按推荐解签署 D-01..D-12；D-12 签署时点仅登记立场，**当时不批准 ADR-MAP-15/四份 AIRR**；同日后续 **OD-01..OD-05 已另行批准**；签署不产生实现/发布/Gate | Owner 决策（2026-12-06）+ decision packet |

**等级说明**：`[公开]` 表示公开契约/文档可核对；`[审计]` 表示生存性审计对私有源码的
只读结论（公开文档只保留脱敏裁决）；`[设计]` 表示 BIS 设计包或本文提案，不是实现。
本文不复制任何私有路径、源码、密钥或 native 构建证据。

### 1.2 切片进入前提（P0–P8）

以下任一未满足，切片只能停留在设计/受控 spike，不能进入产品写路径：

| # | 前提 | 未满足时 |
|---|---|---|
| P0 | D-12 签署时点仅按登记立场；**ADR-MAP-15 + 四份 AG1 AIRR 已于同日后续由 OD-01..OD-05 另行批准**；实现级 schema ADR、迁移/回滚评审与逐域开工门仍未完成 | 不实现；本文只作设计；不得把 D-12 当 AIRR/ADR 批准；也不得把批准当实现门 |
| P1 | 契约版本列车统一：shared/RPC/IPC/schema/native/backend 产物可由同一 contract bundle 对拍 | 真栈测试在握手期失败；不宣称通过 |
| P2 | 使用**新建的 v2 fixture 文档**；旧文档迁移不在本切片，旧文档只做只读回归 | 改用 fresh fixture；不得在切片中批量迁移 |
| P3 | 服务端能返回 `documentToken` 与稳定 `workspaceId`/`kind`；web 不从 `iModelId` 派生身份 | 选择无法持久化，V4/V5/V10 阻塞 |
| P4 | 选择可经 MS 解析为 `PersistentRef`；`CanvasSelection` 只作输入，legacy `bodyKey/topologyId` 不进入 params | 无身份选择只能 display-only；禁止 legacy 回退 |
| P5 | Native/T2 能提供每个 output revision 的 topology id-map 候选，且 split/merge/fillet 的 lineage 可区分 | `S-1` 失败；缩减切片/改路线 |
| P6 | 求值路径已选定：先 in-MS 同接口模块（迁移第一步），GS 进程池是生产路径目标；不允许两套语义并存 | 仅语义预研；不得宣称生产路径 |
| P7 | push 幂等/回执与版本打开目标解析可实现；Named Version/checkpoint 未 ready 时 fail-closed | 只做 changeset 钉住分支，或阻塞版本步骤 |
| P8 | `ThickenSheet`/`DeleteFaces` 等 blocked 能力在所有入口 fail-closed；NODS/研究内核不在构建链 | 停止；不得以“切片没调用”代替门禁（S-11） |

### 1.3 责任缩写

| 缩写 | 范围 | 本文中的职责 |
|---|---|---|
| **T1** | 公开仓（`tiangong-kaiwu`）：shared 契约、web/editor/viewer、harness/corpus、freeze/bundle | 契约类型、UI/选择适配、预览/undo 入口、命令注册、测试 corpus、公开证据编排；不实现后端/native；D-06 A：shared 不承载生产运行时，reference 只作 oracle/测试输入 |
| **MS** | 私有 modeling backend（含会话/租约/BIS/写回/GS 编排） | 唯一 BIS 写权威、ID 分配、ordered history、参数/草图/查询权威、journal/undo、push/version open 会话 |
| **N2** | imodel-native（任务 2） | 内核几何 op、split/boolean/fillet 拓扑 lineage、每 output revision id-map 候选、BRep 格式/内核标签、运行时握手、SEH/崩溃边界 |
| **HUB** | 私有 Hub/数据面与作业面 | changeset/checkpoint/Named Version/ACL 元数据、push 目标解析、checkpoint worker/readback；不属于 T1/N2，但切片 push/version 步骤需要 |

> Hub 不在“T1/N2”二分内，本文单列以免把平台数据面职责误记到公开仓或 native。

### 1.4 术语

- **零写**：不产生设计事实、几何、身份、输出、ledger、journal head、undo group 或
  domain event；允许写**安全审计/拒绝回执**，但不得推进 journal head。若审计本身推进
  了 journal head，则不算零写。
- **设计事实 vs 派生**：params/身份/lineage/refs/顺序/状态是设计事实；solved 坐标、
  `SketchOutput`、compiled refs、topology id-map、artifact、预览是派生。
- **sourceToken / baseRevision**：`{changesetId, journalSeq, sessionId, branchId}`；
  会话层 pin 是 base changeset + journalSeq，不是新的 changeset。
- **operation group**：一次已提交用户动作对应一个 group、一张聚合 receipt、一个用户
  undo 项；D-07 A 已签：group 可含多个物理事务，但一次用户动作仍一个 undo 项。
- **current**：`active` 且 `valid` 的输出；`pending/faulted/suppressed/rollback-clipped`
  一律不得作为下游 current 输出。
- **id-map**：每个 output revision 的 face/edge/vertex persistentId 候选快照；MS 在写回
  事务内绑定，GS/N2 不分配平台持久 ID。

---

## 2. 切片场景

### 2.1 几何与参数场景（fresh v2 fixture）

- **单位**：长度 mm，角度 rad；无 GD&T/Tolerance 语义（公差不在本切片）。
- **草图**：XY 基准平面；4 条线段构成闭合矩形，共享端点用 coincident，一个顶点与
  草图原点 coincident（或等价 fix）以锚定，边用 horizontal/vertical，宽/高各一个
  driving dimension：`w=40 mm`、`h=20 mm`，使 DOF=0。
  **这是“矩形”的语义，不依赖 13 类实体中的 rectangle 变体**；若现有约束集合缺少
  必需 kind，V1 直接阻塞，不做假等价。
- **Extrude**：blind 10 mm，`newBody`，单个 output（`main`）。
- **Split**：用世界平面 `x=20 mm` 把 extrude body 分成左右两个 body，保留两侧，
  形成两个 output/port（`splitLeft`、`splitRight`）；split 产生的面/边是本切片
  持久引用的关键来源。`boolean`（subtract/intersect 产生新边）是同契约的可选变体，
  不作为主路径。
- **Fillet**：在 `splitLeft` 上选择**由 split 产生的边**，半径 2 mm；持久化
  `EdgeRef`（含 `RefScope`、BodyId、persistentId）与 literal QuerySpec。
- **参数修改**：`w` 40→50 mm（上游草图尺寸），验证 sketch→extrude→split→fillet
  全链重算；可选子例：fillet 半径 2→3 mm（下游参数）。
- **中间插入**（Slice-1B）：在 split 与 fillet 之间插入一个**不与 fillet 边相交**的
  小 hole（置于 `splitRight`），验证 fillet 引用不因 historyPosition 变化而改指。
- **Rollback**（Slice-1B）：cursor 移到 fillet 之前，验证下游不可消费；再返回。
- **Undo**：对 `w` 修改或插入动作按一次 Undo，验证一个 group 全逆、无内部 rebuild
  ghost 项。
- **Push**：在 cursor 位于历史末端、无 pending/faulted 时 push，得到不可变 changeset。
- **冷重开**：新 session/新 briefcase 打开该 changeset 的 head，验证 ID/引用/几何一致。
- **版本钉住**：按 push 的 exact changeset 只读打开；Named Version/checkpoint 只在
  ready 且解析成功时作为第二分支。

### 2.2 Slice-1A 与 Slice-1B

| 范围 | 步骤 | 说明 |
|---|---|---|
| **Slice-1A（核心）** | V0 打开 → V1 草图 → V2 extrude → V3 split → V4 fillet → V5 参数修改 → V8 一次 undo → V9 push → V10 冷重开 → V11 版本钉住 | 不依赖中间插入/rollback；是切片的最小可判定核心 |
| **Slice-1B（历史编辑）** | V6 中间插入、V7 rollback | D-03/D-05 A 已签，1B 纳入设计范围；实现仍以 S-4 早期通过、history RPC ADR 与 schema/ADR 实施门为条件（AIRR 已于 2026-12-06 由 OD-01..OD-05 另行批准；D-12 本身不构成放行）；否则显式 `not-run`，不能把 1A 称为完整 Slice-1 |

**总判定**：Slice-1 = Slice-1A + Slice-1B。若 1B 因 S-4 失败或 Phase B 前置未满足未执行，
只能宣称“Slice-1A 通过、1B not-run”，不能宣称完整有序历史/rollback 能力。

### 2.3 端到端数据流（设计）

```text
Web/editor/viewer
  -> FeatureOp / 版本化 history command（唯一写入口；无第二建模 API）
  -> MS：认证/ACL/写租约 -> 幂等 -> 版本门 -> base/lease/fencing 校验
  -> Naming/Query anchor 解析（文档锚点）
  -> OrderedHistory plan（historyPosition 逐行；DAG 只校验/失效）
  -> 求值（in-MS 同接口模块；目标 GS 进程池）
  -> N2 kernel op（split/fillet）返回 geometry + provenance + id-map 候选
  -> MS 写回事务：分配/绑定 ID、写 BIS/params/ports/receipts/journal
  -> 标准事件 onCommitted/onModelGeometryChanged -> viewer 投影
```

---

## 3. 逐步契约

### 3.0 通用不变量（C-01–C-12）

1. **C-01 单一写管道**：参数化写只走 `LubanFeatureRpcInterface` FeatureOp；
   history 操作（insert/delete/reorder/rollback）如新增，必须是版本化 RPC + ADR，不得
   旁路第二套建模 API。
2. **C-02 失败零写**：preflight/validate/plan/commit 的失败不得产生设计事实、几何、
   ID、输出或 journal head；post-commit 罕见 fault 只允许持久化 `faulted` + last-healthy
   显示，不得留下无标记部分几何或 `ok:true`。
3. **C-03 ID-first**：新写只持久 `PersistentRef`/`OutputRef`/稳定 ID；禁止
   ECInstanceId、`bodyKey`、`{nodeId,entityId}`、局部 int、area/index/centroid/nearest、
   屏幕坐标、树行号进入 params/QuerySpec。
4. **C-04 一动作一组**：一次用户 accept = 一个 operation group、一张 receipt、一个
   undo 项；preview/cancel/no-op 不进入用户 undo 栈；D-07 A 已签：group 可含多个
   物理事务，但仍一个 undo 项。
5. **C-05 stale-base**：命令、求值回执和写回都携带 base token/config/query digest/
   lease/fencing；写回事务内重查，不一致即拒绝、零写。
6. **C-06 审计可归因**：每个 accepted/committed/rejected/failed group 都有
   `opId/groupId/journalSeq/actorId/baseRevision/resultRevision/affected IDs/diagnostics`；
   不写私有路径/密钥/native 证据/客户数据。
7. **C-07 身份稳定**：rebuild、参数修改、historyPosition 变化、undo、冷重开、
   只读版本打开不得改变已分配的逻辑身份；split/merge/copy 只按显式 lineage 规则。
8. **C-08 current validity**：faulted/pending/suppressed/rollback-clipped 输出不得被
   下游、BOM、导出、装配或 AI 当作 valid；last-healthy 只显示、不消费。
9. **C-09 选择 fail-closed**：0/1/>1 必须显式；ambiguous/stale/unsupported 不得取
   first、不得几何回退；只有显式 QuerySpec 或用户重选。
10. **C-10 版本门**：schema/params/definition/contract 未知高版本 fail-closed；旧文档
    只读；本切片不迁移旧文档。
11. **C-11 读纯度**：读/树/选择/测量/版本打开不分配 ID、不迁移、不 rebuild 写、
    不写 ledger/journal；派生重算不得写成设计事实。
12. **C-12 能力/许可边界**：不使用 TrueForm/SlengMo/STEP/healing/Thicken/DeleteFaces
    等未授权/blocked 能力；NODS/研究内核不得进入构建链。

### 3.1 步骤总表（V0–V11）

> 表中“零写失败”指 preflight/commit 失败；post-commit 罕见 fault 按 C-02 单独处理，
> 且本切片不得把它记为成功。`preview` 一律零写。

| 步骤 | 输入 | 设计输出（事实） | 零写失败 | 身份/引用 | 预览/提交/undo/审计 | 责任 |
|---|---|---|---|---|---|---|
| **V0 打开/解析工作区** | `WorkspaceRoute`（locator + modelId/tab）；已认证 session；写意图 | `DocumentRef{documentToken}`；`WorkspaceRef{workspaceId,kind:partStudio,base VersionRef}`；`sessionId`；写租约；base `sourceToken`；ACL 决策；schema/version 门结果 | 无 token、damaged tab、无 ACL/租约、未知高版本、shared 布局不支持 → 不开写会话；零模型写 | documentToken/workspaceId 服务端分配；客户端不得从 iModelId 派生；legacy modelId 只是路由 | 无 undo；记录 session/lease/version 审计（非模型 journal） | T1 路由/UI；MS 会话/租约；HUB ACL/版本 |
| **V1 矩形草图** | 基准平面；4 线段+共享端点+原点锚定+H/V+宽高驱动尺寸 40/20 mm；FeatureOp envelope | `Sketch` + `SketchDesign` v2（只含设计事实）；sketchId/revision/designHash；实体/顶点/约束/RegionId；solved DOF=0 的 solve envelope；`SketchOutput` 一个 region | solver failed/over、单位/量纲错误、自交/开放 profile、region 不唯一、缺 ID → 零写；under 是合法设计但 `outputEligible=false`，切片要求 DOF=0 | sketchId、SketchEntityId、SketchVertexId、SketchConstraintId、RegionId、designHash；solved 坐标不写 params | preview solve 零写；commit 一组；naming/solve receipt + journal | T1 UI/契约；MS 草图权威；solver worker（MS/native） |
| **V2 Extrude** | sketchRef + RegionRef；blind 10 mm；newBody；FeatureOp envelope | `Feature` + `ParamsEnvelope`；`FeaturePort:main`；BodyId/PartId；`OutputRevision`；topology id-map；artifact locator；sketchRevision pin | Region stale/ambiguous、非平面/不支持 profile、距离/单位非法、kernel 失败、id-map 缺失 → 零写；无 body/feature | featureInstanceId、OutputRef、BodyId/PartId、face/edge persistentId 候选；禁止 bodyKey | preview 零写；commit 一组；eval receipt + journal + provenance(created) | T1 UI/契约；MS plan/writeback；N2 kernel/id-map |
| **V3 Split（双输出）** | `main` output；世界平面 x=20 mm；保留两侧；FeatureOp envelope | 两个 outputs（`splitLeft`/`splitRight`）；两个新 BodyId；`splitOf` lineage；每 output revision 的 id-map；两个 body 几何 | 平面不相交、非流形、同 ID 多命中、id-map 缺失/重复、下游 port 歧义 → 零写；不得返回“一个成功一个失败” | 新 BodyId + lineage；OutputRef 两个；split 后继拓扑 ID 必须可区分；不得复用被消费 ID | preview 零写；commit 一组；eval receipt + journal + provenance(created/consumed/split) | T1 UI；MS；N2 split/lineage |
| **V4 Fillet（持久边引用）** | `splitLeft` 上由 split 产生的边；半径 2 mm；SelectionSpec literal；已解析 `EdgeRef`；FeatureOp envelope | `Fillet` feature 行；持久 QuerySpec literal + resolved `EdgeRef{scope,bodyId,persistentId}`；body modified；新 output revision/id-map；receipt | 0/1/>1 命中、stale/ambiguous/unsupported、边不属于 body、半径非法、kernel fillet 失败、lineage 缺失 → 零写；旧 body 保持 current，不生成新 valid output | edge persistentId 由 id-map 绑定；Fillet featureInstanceId；禁止 bodyKey/nodeId/entityId 持久化 | preview 零写；commit 一组；queryResolutionDigest + receipt + journal + provenance(modified) | T1 选择/对话框；MS resolver/writeback；N2 fillet/id-map |
| **V5 参数修改** | 更新 `w` 40→50 mm（或 fillet 半径 2→3 mm）；base token；preview | 新 `SketchDesign` revision/designHash；extrude/split/fillet 全链在同一 group 重算成功；新 output revisions；fillet 引用唯一解析；BodyId 保持 | stale base、under/over、引用 stale/ambiguous、kernel 失败、id-map 不完整、任一上游失败 → 整组零写，旧状态保持 current | 逻辑 ID 不变；outputRevision 仅在成功时递增；不得重新分配 | preview 零写；commit 原子一组；一次 undo 项；group receipt affected IDs/diagnostics | T1 对话框；MS；N2 |
| **V6 中间插入（1B）** | 在 split 与 fillet 之间插入小 hole（置于 `splitRight`，不与 fillet 边相交）；base token/cursor | 新 history 行（新 rowId/featureInstanceId）；historyPosition 重排；fillet 的 position 变化但 ID/ref 不变；重建成功 | forward/self/cycle、cursor 非法、preflight 引用断裂、与 fillet 边相交导致 fillet 失稳 → 零写；不得插入半行 | 新 rowId/featureInstanceId；既有身份不变；historyPosition 不是身份 | preview 零写；commit 一组；一处 undo；history receipt + journal | T1 history UI；MS；N2 |
| **V7 Rollback（1B）** | cursor 移到 fillet 之前；检查/插入；再返回 | 后续行 `rollback-clipped`；其输出非 current；不删除行/不改 params；cursor 状态 | 消费 clipped 输出、cursor 非法、cursor 不在末端时 push → 拒绝/零写 | 身份不变；不得 tombstone 被裁剪行 | rollback 是视图/状态操作，不是 undo 项；cursor 持久化与否见 O-09 | T1 UI；MS |
| **V8 一次 Undo** | 对 V5 或 V6 的已提交 group 执行 Undo；当前 session | 恰好一个 group 逆序补偿；全部物理事务/间接写入/下游脏端口恢复；无 ghost group | 无本 session group、不可逆组、补偿失败 → 诚实失败/ fatal；不得半组 | 恢复原 ID；被撤销的新 ID 标 `retiredUndo`；high-water 不回退/不复用 | 新 journal 事件、更大 seq；不重用 receipt/seq；无跨 push native undo | MS；T1 UI |
| **V9 Push** | cursor 在末端、无 pending/faulted、全部 committed；写租约 | 不可变 changesetId；push receipt；按开关生成/排队 checkpoint；native undo 已清除 | rollback 未收起、pending/faulted、push 未确认/重复、无持久 outbox 导致不可判 → 不宣称成功；head 不得半更新；重试必须幂等 | changesetId/checkpointId（如有）；逻辑 ID 不变 | push 不是 undo 项；push 后 Undo 诚实不可用；push receipt + 审计 | MS + HUB；T1 UI |
| **V10 冷重开** | 新 session；head changeset；fresh briefcase；无会话缓存 | 同一 documentToken/workspace/IDs/refs/params/history；fillet 引用唯一解析；几何一致；零迁移/零 ID 分配 | 缺 ledger/id-map、版本门失败、读路径写、引用 ambiguous/stale → fail-closed；不得自动修复/迁移 | 全部逻辑身份稳定；检查 allocator high-water；solved/output 可重算 | 读审计可写；零模型写；无 undo 继承 | MS；N2 artifact/id-map 读；T1 显示 |
| **V11 只读版本钉住** | `VersionOpenRequest`：exact `changesetId`（或 ready 的 `namedVersionId`）；`briefcaseId:0`/readonly | 只读 briefcase；`target==requested`；exact changeset/checkpoint 身份；无写租约/head 变更；同 IDs/geometry；写命令 403 | 不可解析目标、NV checkpoint 未 ready(409)、shared 布局、target mismatch、写尝试 → 结构化失败；不得 head/latest fallback、不得假快照 | 身份不变；不分配新 ID；不迁移 | 读审计可写；零模型写；UI 只读徽标/禁用写 | T1 IPC/UI；MS；HUB |

### 3.2 关键步骤的额外规则

#### 3.2.1 V1：矩形草图必须是“设计事实”

- `SketchDesign.definitionJson` 只含 13 类实体所需的**名义参数/exprParams、顶点/约束/
  外部引用/平面**；不得含 `solved/solve/__solved/solvedPosition/solvedParams`、局部 int、
  `regionIndex`、面积排序。
- `SketchSolveResult`/`SketchOutput` 是派生：`sketchRevision`、`designHash`、solve
  envelope、region 提取结果。无有效 solve 不得被下游消费；under 默认
  `outputEligible=false`（CH-S3-03），本切片要求 DOF=0。
- 矩形用 4 条线段 + 约束实现，不要求 13 类实体中的 `rectangle` 变体；但 RegionId 必须
  由命名服务分配并持久，签名只做 matcher。若现有 profile/region 提取无法给出唯一
  RegionId，V1 阻塞，不得退回 area index。

#### 3.2.2 V2/V3：extrude 与 split 的输出身份

- extrude 的 output 是 `FeaturePort:main` 的逻辑输出；`OutputRef{featureId,portId,
  outputRevision,...}` 是身份，content hash/artifact locator 只是完整性/缓存。
- split 必须产生**两个可区分 output**；每个 output revision 有独立 topology id-map。
  若内核在 split 后让多个子面/子边共享同一 ID（审计记录的风险），MS 不得“集合消费”
  或任选一个，必须 `ambiguous` fail-closed。
- `splitOf` lineage 必须记录被消费 body 与两个后继 body；不得复用 ID。下游 fillet 只能
  指向 `splitLeft` 的 `OutputRef` + 具体 edge persistentId，不能只指向旧 body 的
  `bodyKey`。

#### 3.2.3 V4：fillet 的持久边引用

- UI 选择的是 viewport 中的一条边；进入命令前必须由 MS 解析为 `SelectionRef`/
  `PersistentRef`。web 只提交 `localKey`/seed 与 selection spec；**不得**把
  `CanvasSelection.ownerBodyKey`/`topologyId` 直接写入 params。
- 持久设计意图是 `QuerySpec{kind:"literal", refs:[EdgeRef...]}`；`EdgeRef` 至少含
  `RefScope`（document/workspace/version/config）与 `bodyId`/persistentId。compiled
  refs 是可丢弃缓存，提交前必须在当前 base token 上重解析。
- **D-08 B 已签**：fillet 目标同时需要 `OutputRef{scope,featureId,portId,
  outputRevision,...}`（指向 `splitLeft` 输出）与 `PersistentRef(EdgeRef)`（指向边）；
  使用显式 `ReferenceTarget` 包装持久化，二者不可互相替代，也不得双写同一语义。
- 解析规则：恰好 1 个 → resolved；0 → stale（missing/deleted）；>1 → ambiguous；
  未支持 → unsupported。任何非 resolved 都零写；不得 nearest/area/index/centroid
  回退，不得取 first。
- D-04 A 已签：只允许 ID-first 四态 fail-closed；B（显式诊断回退）未采纳。任何
  `nearest/area/index/centroid` 或 `resolved-by-geometry` 自动回退都不在本契约内；
  若实现出现 fallback，V4/V5 直接 fail。

#### 3.2.4 V5：参数修改必须原子

- 参数修改是上游设计事实变化；extrude/split/fillet 是同一 operation group 内的下游
  重算。**不得**先写 param 再把下游标 faulted 当作成功；preflight 必须解析所有下游引用、
  验证 split 仍相交、fillet 边仍 unique。
- 若 fillet 边因参数变化被破坏：整个命令零写，旧 params/旧几何保持 current；UI 可显示
  结构化诊断与 last-healthy 预览，但不得把旧几何当新成功结果。
- 若 kernel 在 commit 后意外崩溃：只允许持久化 faulted/last-healthy，阻断下游，并记
  fatal；本切片验收不得把它算作成功（见 C-02）。

#### 3.2.5 V6/V7：中间插入与 rollback

- 新行默认插在 cursor 边界；insert 先校验全部输入边（forward/self/cycle 拒绝），再
  分配 rowId/featureInstanceId，再重算 dirty closure。historyPosition 重排不得改变
  既有 FeatureInstanceId/OutputRef/BodyId。
- 被裁剪行标 `rollback-clipped`，不删除、不改 params；其输出不是 current；下游若仍
  引用被裁剪输出，必须 fail-closed。cursor 不是身份；cold open 是否恢复 cursor 见
  O-09（本切片要求 push 前 cursor 在末端，避免歧义）。
- D-03/D-05 A 已签：V6/V7 在设计与实现范围内；但实现仍以 S-4 早期通过、history
  RPC ADR 与 Phase B 前置为条件。若 S-4 或前置失败，Slice-1B 记 `not-run`，不得以
  显示游标伪装真实 rollback。

#### 3.2.6 V8：一个用户动作一个 undo

- Undo 只撤销当前 `{workspace,userId,sessionId,briefcaseId}` 自己提交的 group；不得
  撤另一 session；push 后不得借用 native undo 假装跨 push。
- group 可含多个物理事务/间接写（D-07 A 已签）；失败按 N-1…1 逆序补偿，补偿失败即 fatal，
  不得半组成功。undo/redo 本身以新 journal 事件追加，不重用 seq/receipt。
- 本切片要求：参数修改/插入只产生一个用户可见 undo 项；内部 rebuild/warm/preview/
  cancel 不产生项。

#### 3.2.7 V9：push 与 checkpoint

- push 前置：cursor 在末端、无 pending/faulted、全部 committed；否则拒绝并零写。
- push 必须得到可核验的 changesetId/回执；同一 session/base 的重试必须幂等（同
  changeset 或明确 no-op），不得重复 changeset。持久 outbox 是否已实现是当前审计缺口，
  未补齐则本切片不能宣称 push 通过（见 O-05）。
- push 后 native undo 清空；UI 必须诚实提示；跨 push 的“撤销”只能是新版本/forward
  revert，不是本切片。
- checkpoint：若开关/worker 可用，push 触发真实 checkpoint，`complete` 携带 readback；
  Named Version 只有绑定真实 checkpoint 且解析到 changeset 时才可用于 V11。否则 V11
  只走 changeset 分支，NV 409/fail-closed，不得伪造。

#### 3.2.8 V10/V11：冷重开与版本钉住

- 冷重开是新 session/fresh briefcase 读 head；读路径不得分配 ID、迁移、rebuild 写或
  写 ledger/journal。fillet 的 QuerySpec 必须在当前 head 的 id-map 上唯一解析；否则
  fail-closed，不得改为另一条边。
- 版本钉住是 exact target 只读打开：`target==requested`，`briefcaseId:0`，
  `readonly:true`，无 `acquireNewBriefcaseId`/`reserveDocument`/save/push；写操作 403。
  Named Version 必须 checkpoint ready；409 `CheckpointNotReady` 原样失败，不伪造。
- **当前 ADR-0026 仍 Proposed，X-25 真栈版本几何/树/head 证据未执行**；isolated/strict
  UI canary 不等于 D5 完成。V11 在 X-25 关闭前只能记 `blocked-not-run`，不能算通过。

---

## 4. 分层契约

### 4.1 Web / editor / viewer（T1）

**输入/输出**

- 输入：URL `WorkspaceRoute`、用户选择（CanvasSelection）、命令参数、预览请求。
- 输出：FeatureOp/history command envelope、preview 请求、Undo/Redo 入口、只读版本
  打开 IPC；不输出持久 ID、不解析 signature、不写 BIS。

**规则**

1. **命令入口**：草图/Extrude/Split/Fillet/参数修改复用既有 toolId/对话框；命令 ID
   稳定，可映射到未来 `CommandRegistry`；本切片不新建第二套工具注册表。Write path 只能
   是 `featureOp`；history 命令（V6/V7）如有，必须是版本化 RPC。
2. **选择**：viewport pick 产生 `CanvasSelection`；`modeling-selection-adapter` 需要
   MS resolved identity 才能转 `SelectionRef`/`PersistentRef`。无 resolved identity →
   display-only + 结构化诊断，不得持久化、不得进入 FeatureOp params。
3. **投影边界**：`connection.selectionSet` 只做 body 级单向投影；子实体永不写入。
4. **domain/host**：feature 树/body 缓存/选择/对话框/相机/undo 的 key 必须含
   `{documentToken,workspaceId,sessionId,viewportId}`；切 tab 时旧 host 停用，旧树/旧
   body/旧对话框不得参与新 domain 提交。`usePartStudioStore` 迁移期只作兼容 facade。
5. **对话框**：打开时捕获 `SelectionDomain` + base token；提交前重验；不一致 →
   `command/domain-stale` 或 stale-base，零写；不得静默重试到新 base。
6. **preview**：草图/Extrude/Split/Fillet/参数修改 preview 必须与 commit 共用
   validate→plan；preview 零 BIS/journal/OpLog/native undo/tile cache 写入；cancel
   丢弃输入，不生成 ghost undo 项。
7. **undo UI**：只显示当前 session 可逆组；push 后 native undo 不可用要明示；不得显示
   “可撤销”而实际 no-op。
8. **只读版本**：V11 UI 显示只读徽标/禁用写命令；不得提供“在此版本上编辑”的假入口。
9. **错误**：结构化 code + 本地化；`stale/ambiguous/unsupported` 不得折叠为通用异常，
   不得假成功。

### 4.2 Shared RPC / IPC（T1 契约，MS 实现）

1. **唯一写入口**：`LubanFeatureRpcInterface` FeatureOp 负责 V1–V5；`applyFeatureOps`
   可作为一次用户动作的 group 切片（但不宣称统一 undo）。V6/V7 如需要中间插入/
   rollback，必须有版本化 history command + ADR；不得复用私有 REST。
2. **命令信封**：目标契约使用 ADR-MAP-09 的
   `{opId,baseRevision,idempotencyKey,actor,sessionId,groupId,config,payloadHash,receipt}`。
   当前 1.87 的 FeatureOp 没有完整信封（审计记录），因此本切片有两个**非 D-xx 的
   实现方案**（见 O-14）：
   - **R-1（推荐）**：additive 扩展 RPC，bump `interfaceVersion`，shared→backend→web
     配对发布，更新 `contract-freeze.json`/contract bundle；
   - **R-2（legacy adapter）**：服务端为旧客户端分配关联 opId/groupId，但不得伪称
     客户端幂等/snapshot 保证；enforce 前旧客户端受限。
3. **选择解析**：优先不新增公共 RPC：web 提交 localKey/seed，MS 在 FeatureOp preflight
   中解析为 PersistentRef 并返回诊断/编译结果；若必须新增 `resolveSelection` RPC，按
   P0-04 先立 ADR，且不得成为第二建模 API。
4. **预览**：复用现有 FeaturePreview/TileRpc 通道/DTO；新增预览 RPC 需 ADR；预览不得
   写 BIS/journal/OpLog。
5. **版本打开**：`LubanIpcInterface` 1.1.0 的 `downloadVersionBriefcase`；不修改
   `downloadBriefcase` latest-head 语义；IPC 契约不在 `contract-freeze.json` 覆盖范围，
   必须以 `LUBAN_IPC_INTERFACE_VERSION` + 冻结矩阵登记，不得用 `--update` 伪装冻结。
6. **契约冻结/版本列车**：任何 shared/RPC/IPC/schema 变更必须 bump 版本、同 PR 更新
   freeze/bundle、shared→backend→web 同批；本地 artifact 1.86.0 与源码 1.87.0 的 drift
   未修复前，真栈测试不得宣称通过。
7. **D-08 B 已签**：`PersistentRef` 保持实体/特征引用联合；`OutputRef`（带
   `RefScope`）、`FeatureInstancePath`、`RowId` 提升为独立 canonical 类型；需要同时
   引用实体与输出的 API 使用显式 `ReferenceTarget = PersistentRef | OutputRef`
   （或等价包装）。禁止同一语义双持久；`outputRevision` 只作校验 pin，`rowId` 不参与
   几何解析。V4–V6 按此冻结；A（扩展单联合）未采纳。
8. **D-06 A 边界**：`shared` 目标只放契约/类型/校验/纯代数；参考运行时（含
   NamingService/QueryEngine/FeatureExecutor 等）只能作为 `modeling-reference`
   oracle/测试输入，**不得被产品 import**；迁移完成前，现有模块必须标记 reference-only
   且不得成为生产依赖，迁移本身按 D-06 A 另轨；MS 生产实现私有且不得复制第二套语义；
   S-6 用同一 corpus 经真实 RPC/backend 对拍。T1-C 的生产
   `@luban-cad/modeling-engine` 包 B 未采纳。

### 4.3 MS 会话 / 租约 / 事务（MS）

**准入顺序（每个写命令）**

```text
1. 认证/授权/ACL + actor 派生（客户端 actor 只作关联）
2. 幂等记录查询（同键同载荷 → 原 receipt；异载荷 → 拒绝）
3. 版本门（文档/行/contract/schema）
4. baseRevision + 写租约 + fencing 校验
5. 受理并分配 opId/groupId/journalSeq
6. preflight：身份/引用/参数/查询/历史依赖
7. 求值/写回（可跨多个物理事务）
8. 写回事务内重查 token/lease/fencing/config/query digest；不一致 → 零写
9. 提交 journal/receipt + 标准事件；失败按组补偿
```

**规则**

1. **单写者/租约**：同一文档同一时刻只有唯一可写 MS 会话；只读/版本打开不持写租约。
   租约交接是 journaled command；旧 session fencing 后写/undo 均拒绝。
2. **stale-base**：base 在求值前拒绝；慢 GS/慢 kernel 的响应在写回事务内重查；任何
   一项不一致即拒绝整个响应、零写。
3. **preflight 零写**：身份/引用/QuerySpec/cardinality/参数/版本/依赖在写事务前完成；
   preview/commit 同 plan；planDigest/base 变化则拒绝。
4. **group/undo**：一个用户动作一个 group；group 可含多个物理事务；补偿逆序；不得
   半组；preview/cancel/no-op/内部 init/rebuild 不进用户栈（D-07 A 已签）。
5. **BIS 写回**：只写脏端口；不 undeclared port；未 recheck 不写；GS/N2 不分配平台 ID；
   outputRevision 由 MS 权威分配；topology id-map 缺失/重复/未知 body → 零写。
6. **读纯度**：读 API 不分配 ID/不迁移/不 rebuild 写/不写 ledger/journal；懒初始化
   必须与用户写事务分离并审计。
7. **审计**：journal/receipt 记录 actor/opId/groupId/journalSeq/base/result/affected
   IDs/status/diagnostics/payloadHash/idempotencyKey；命名写回执；不写敏感信息。
8. **崩溃边界**：kernel/GS 崩溃只杀 worker；MS 存活；op fault + last-healthy 仅显示。
   in-MS 求值阶段只是迁移第一步，不构成崩溃隔离证据。
9. **push/版本**：push 只在 committed/full-history 状态；版本打开只读、无租约；见 §4.6/4.7。
10. **EDE 边界（D-02 A）**：EDE 只可作可选存储/通知适配器；不执行 kernel、不决定
    dirty closure/cursor/undo；求值权威是单一 ordered evaluator。

### 4.4 BIS / params（MS 持久化；schema 设计未冻结）

**本切片最小记录面**（逻辑名来自 AG1-BIS 设计包；最终类名/版本/索引待 OPEN-BIS-1，
**不是已冻结 schema**）：

| 逻辑记录 | 用途 | 出现步骤 |
|---|---|---|
| `DocumentIdentity` / `DocumentVersionEnvelope` | documentToken、contract/reader/writer 版本门 | V0、V10、V11 |
| `NamingLedger` / `NamedRecord` / `NameLineageEdge` / `NamingOperationReceipt` / `NamingAllocatorState` | sketch/实体/顶点/region/body/part/featureInstance/output 身份与 lineage、high-water | V1–V6 |
| `Sketch` + `SketchDesign` | v2 设计事实（不含 solved） | V1、V5、V10 |
| `SketchSolveReceipt` / `SketchOutputRecord`（cache） | solve envelope、region/output 派生 | V1、V5、V10（可重算） |
| `Feature` + `ParamsEnvelope` + `FeaturePort` | 参数化 feature、v2 params、输出端口 | V2–V6 |
| `BodySolid` / `Part` / `BodySet` | body/part/输出 bodySet 身份 | V2、V3、V5 |
| `OutputRevision` / `TopologyIdMapRecord` / `ArtifactRecord` | 每 output revision 的逻辑 revision、id-map、CAS locator | V2–V4、V10 |
| `EvalReceipt` | 求值/写回回执、queryResolutionDigest/manifestDigest | V2–V5 |
| `CommandJournalEntry` / `IdempotencyRecord` | 命令 journal、幂等、undo 组 | V1–V9 |

**硬规则**

1. **v2-only 写**：本切片用 fresh v2 fixture；不写旧 `Sketch.params`/v1 变量表；旧文档
   只读回归。首次 v2 写才触发 lazy migration 的规则不适用于本切片（避免迁移变量）。
2. **设计/派生分离**：`SketchDesign` 不含 solved；solved/sketchOutput 只入 cache；
   `ParamsEnvelope` 只存设计值与 QuerySpec；compiled refs 是可丢弃缓存。
3. **身份**：新写只用 opaque ID + `RefScope`；`ECInstanceId`/`bodyKey`/`{nodeId,entityId}`
   只可作 MS 内部存储句柄/legacy 输入，不得回写为设计引用。拓扑默认不建 per-face
   `NamedRecord`，用每 output revision 的 `TopologyIdMapRecord`（OPEN-BIS-2 待定）。
4. **版本门**：未知高 schema/params/definition/contract fail-closed；`ParamsEnvelope`
   未知键 passthrough，QuerySpec/SelectionSpec strict；`strict:false` 不可作兼容依据。
5. **写集原子**：V1/V2/V3/V4/V5 的设计记录、身份记录、journal/receipt 在同一
   operation group 内提交；失败整组回滚；不得留 half-allocated ID。
6. **读纯度/冷开**：V10 只读 head 时不得分配/迁移/写 ledger；artifact/id-map 缺失时
   fail-closed，不得用当前几何“补”身份。
7. **状态**：feature 行 `active/pending/faulted/suppressed/rollbackClipped`；显示优先级
   `rollbackClipped > suppressed > faulted > pending > active`；pending/faulted 不等于 valid。
8. **不变式**：`PartRef ≠ BodyRef`；composite part 独立 PartId；content hash 不是身份；
   outputRevision 不改变逻辑身份。

### 4.5 GS / native（MS 编排；N2 内核）

**角色**

- **MS**：唯一持久 ID 权威、文档锚点 QuerySpec 解析、写回重查、journal/undo。
- **GS**：纯函数求值进程池（目标），输入参数/已解析锚点/artifact/id-map，输出
  ArtifactManifest/provenance/OpResult；不持 briefcase、不回调、不分配持久 ID。
- **N2**：kernel op（extrude/split/boolean/fillet）、拓扑 lineage、每 output revision
  的 id-map 候选、BRep 格式/内核标签、PSBRep 运行时握手、SEH/崩溃边界。
- **Solver worker**：草图求解专用（不在本切片几何 GS 内）。

**交接契约**

```text
EvalRequest {
  opPlan, materializedParams,
  sourceToken, command {opId,baseRevision,groupId,actor},
  config, queryResolutionDigest,
  resolvedAnchorBindings[],
  inputArtifactLocators, topologyIdMaps,
  evalEnvelope {kernelId/version, solverId/version, tolerances, seeds, paramsVersion,
                definitionVersion}
}
→ GS/N2 在 GeometryContext 内逐 op savepoint 执行
ArtifactManifest {
  sourceToken, command, config, queryResolutionDigest,
  outputArtifacts[], topologyIdMaps[], entityProvenance[],
  opResult {status, created[], modified[], consumed[], producedPorts[],
            receipts[], diagnostics[]}
}
→ MS 在写回事务内重查 token/lease/digest，分配/绑定 ID，只写脏端口
```

**规则**

1. **两层解析**：MS 只解析文档/会话锚点（body/草图/平面/RegionRef/MateConnectorRef/
   已物化 OutputRef/Query Variable）；`createdBy/modifiedBy/splitBy` 和同计划内
   `pattern/trackThroughMerge/adjacent/tangent` 由 GS 在 GeometryContext/id-map 求值。
   混合查询树必须有 `nodeId` + `resolvedAnchorBindings`；缺失/重复/hash 不匹配 →
   fail-closed。
2. **split lineage**：N2 必须给每个 side 可区分的后继 face/edge/vertex；MS 绑定为
   persistentId；同 ID 多命中 → `ambiguous`，不得集合消费。vertex 若不能稳定，必须
   `unsupported`，不得假装。
3. **fillet**：op preflight 必须验证目标边在 body/output revision 上唯一存在；缺失/
   多命中/不支持在几何修改前失败；不得生成部分 fillet 或“旧几何 no-op 成功”。fillet
   产生的新边同样进入 id-map。
4. **ID 权威**：GS/N2 只返回 provenance/id-map 候选；MS 在写回事务内分配 BodyId/
   PartId/FeatureInstanceId/OutputRef/outputRevision。content hash/artifact locator 不是
   身份。
5. **partial**：OpResult.partial 默认只诊断、非持久；只有显式 savepoint commit 并标记
   partial/faulted 才可保留，且必须阻断下游。本切片不接受 partial 作为成功。
6. **进程/崩溃**：in-MS 同接口模块是迁移第一步；生产路径目标是 GS 进程池。若 kernel
   SEH 能杀死 MS，则 S-13 失败，禁止 create-class op 进入生产写路径，直到 GS 落地。
7. **版本握手**：PSBRep/native/TS 必须有运行时 interfaceVersion 握手；旧 native/新 TS
   或新 native/旧 TS 在启动/首次调用 fail-closed；禁止静默错型/半成功（S-14）。
8. **BRep 格式/标签**：落盘必须可判定 format/kernel/writer/minReader；旧 Parasolid/
   未知/损坏 tag 读写前拒绝；TrueForm 不得写入。D-01 A / D-11 A 已签：ACIS SAB 是
   受控生产基线，TrueForm 是长期第二后端；当前仍不写 TrueForm，Legal 仍 blocked。
9. **许可边界**：ACIS 仅 Modeler+Polyhedra；Thicken/DeleteFaces 等 blocked 能力在
   native/PSBRep/editor IPC/Tool/core-common 全部 fail-closed（S-11）；NODS/研究内核/
   reverse-engineered 资产不得进入构建链；STEP/HEALING/InterOp 不接线。
10. **证据边界**：N2 的源码/ctest/provenance 证据留在私有受控区；公开仓只记录
    类别级结果，不写 native 构建证据/路径。

### 4.6 Push / checkpoint（MS + HUB）

1. **push 前置**：cursor 在末端；无 pending/faulted；所有 group committed；写租约有效。
2. **changeset 不可变**：push 成功后 changeset 不得被改写；同一 session/base 的重试必须
   幂等，返回同一 changeset 或明确 no-op；不得重复 append。
3. **持久回执**：push receipt 记录 changesetId、base、result、actor、时间、checkpointId
   （如有）；客户端必须拿到可核验 changesetId，不能只靠 UI 假成功。
4. **checkpoint**：若启用，push 触发 checkpoint 作业；`complete` 必须携带 worker
   readback；checkpoint 必须能被 readback 校验。checkpoint 未 ready 时 Named Version
   409，不伪造。
5. **Named Version**：只有 NV 解析到 changeset 且 checkpoint ready 时，才可作为 V11
   的 pin；否则只走 changeset 分支。NV 不绑真实 checkpoint 的现状是审计缺口，不能
   用于通过判定。
6. **native undo**：push/startCreateChangeset 清 native undo；UI 明示；跨 push 只能
   forward-revert/new version，不伪造 native undo。
7. **失败**：push 未确认/重复/outbox 丢失时，不得标记成功；head 不得半更新；按结构化
   错误处理；重试必须幂等；若当前无 durable outbox（审计记录），本切片 push 门失败，
   先修数据面。

### 4.7 只读版本钉住（T1 IPC/UI；MS + HUB）

1. **请求**：`VersionOpenRequest{iTwinId,iModelId, changesetId|changesetIndex|namedVersionId}`
   恰一 selector；不得空对象/多 selector。
2. **目标解析**：changeset 必须存在且 `fileUploaded`；取 current-or-preceding successful
   checkpoint；target 与 requested 必须一致；baseline 空 changesetId 归一化规则按
   ADR-0026；不一致 → `VersionOpenMismatch`。
3. **只读**：`briefcaseId:0`、`readonly:true`、不 `acquireNewBriefcaseId`、不
   `reserveDocument`、不 save/push/pull/abandon；写入口 403 `SessionOwnership`；
   `openBriefcase` 可写打开被拒。
4. **无 head 变更**：版本打开不得推进 head、不得创建写租约、不得改变会话 head；只读
   版本记录与 latest-head 缓存键隔离（per-session 布局）。
5. **Named Version**：解析 NV + NV checkpoint；409 `CheckpointNotReady` 原样上抛，
   带 state/Retry-After；不回退 head、不伪造 snapshot。
6. **证据**：ADR-0026 仍 Proposed；X-25 真栈版本几何/树/head 证据未执行；strict UI
   canary 不等于 D5。V11 在 X-25 关闭前记 `blocked-not-run`。
7. **安全**：当前版本打开是“有会话 + 服务身份”的读，不是 per-user ACL 的读（ADR-0026
   负面边界）；不得宣称按用户 ACL 的版本安全。

---

## 5. 通过 / 失败判据

### 5.1 Slice-1A（核心）通过条件

必须**同时**满足：

1. V0–V5、V8–V11 在真实 MS + iModel/Hub/Postgres/Azurite + 独立 web 客户端跑通；
   禁止 jsdom-only、service-only 或 harness 合成 PASS 代替。
2. 草图设计/派生分离：`SketchDesign` 无 solved、无局部 int；`SketchSolveResult`
   可重算；矩形 DOF=0；RegionId 稳定；参数 40→50 后 region 引用仍唯一。
3. split 两 output 可区分；fillet 边 persistentId 跨 rebuild 唯一解析；0 silent
   retarget；所有 0/1/>1 显式 fail-closed。
4. 参数修改原子：preflight 失败整组零写；commit 后无 partial valid output；旧状态
   保持 current；faulted 只显示 last-healthy。
5. 一次 Undo 恰好撤销一个 group（含全部物理事务/下游脏端口）；内部 rebuild/preview/
   cancel 无 ghost undo；push 后 Undo 诚实不可用。
6. push 恰好产生一个 changeset；重试幂等；冷重开 ID/refs/params/geometry 一致；
   读路径零 ID 分配/零迁移/零设计写。
7. V11 exact changeset 只读打开：`target==requested`、`briefcaseId:0`、无写租约/head
   变更；写尝试 403；IDs/geometry 一致。NV/checkpoint 仅在 ready 且可解析时作为第二
   分支；未 ready 409 fail-closed。
8. 每个 accepted/rejected group 有可归因 audit；stale-base 在准入与写回双重拒绝；
   所有失败零写（preflight）或无标记 partial（post-commit fault，且不算成功）。
9. contract bundle 版本一致；没有用旧 artifact 冒充新契约；没有第二套 DTO/API。
10. 未使用 blocked 能力；许可/研究内核边界不变。
11. D-02 A：EDE 只做可选存储/通知；不存在 EDE 执行/dirtiness/undo 权威；只有一个
    ordered evaluator，preview/commit/undo 语义一致。
12. D-06 A：生产依赖图不 import `shared` 中的运行时/状态协调器；参考模块只作
    `modeling-reference` oracle/测试输入（迁移完成前标记 reference-only，不得成为
    生产依赖）；同一 corpus 经真实 RPC/backend 对拍（S-6）无差异；不引入 T1-C 的
    生产 `@luban-cad/modeling-engine` 包（B 未采纳）。
13. D-08 B：canonical `OutputRef`/`FeatureInstancePath`/`RowId` + 显式 `ReferenceTarget`；
    无同一语义双持久；fillet 持久引用使用 canonical EdgeRef/OutputRef 组合，`rowId`
    不参与几何解析。
14. D-10 A：BIS 承载文档/版本/ACL 与设计记录持久化，但 ordered history/undo 权威在
    MS 应用层；不得把 changeset/EDE 当 CAD 历史执行器。
15. D-01 A / D-11 A：只走 ACIS SAB 受控路径；无 TrueForm 写入/切换；中立 BRep/
    STEP/healing 不接线；Legal blocked 状态不变。

### 5.2 Slice-1B（历史编辑）通过条件

在 5.1 全部通过，且 D-03/D-05 A 已签、S-4 早期通过、AIRR 已批准（2026-12-06）
与 schema/history RPC ADR 前置满足的前提下：

1. V6 中间插入成功：新 rowId/featureInstanceId；historyPosition 重排；既有 fillet
   ID/refs 不变；fillet 边仍唯一解析；forward/self/cycle 全部拒绝且零写。
2. V7 rollback：cursor 前/后状态正确；clipped 行不删除、不改 params；clipped 输出
   不可消费；insert 后返回 fillet 仍正确；push 前 cursor 在末端。
3. 插入与 rollback 均不产生半行/半组；undo 粒度仍是一个用户动作一个组；内部裁剪/
   重算不进入用户 undo 栈。
4. 若以上任一失败：Slice-1B fail；只能保留 1A，不得宣称有序历史/rollback。

### 5.3 全局失败条件（任一即不得宣称 Slice-1 通过）

- **身份**：任何 split/param change/cold open 后 fillet 边或输出被静默改指；或 0/1/>1
  未结构化处理；或把 `bodyKey`/`{nodeId,entityId}`/局部 int 持久化。
- **写完整性**：任何失败留下部分设计/几何/ID/输出；或 group 半成功；或 stale-base
  被写回；或重复 push 产生两个 changeset。
- **历史**：把 preview/cancel/内部 rebuild 计入 undo；或 push 后跨 push native undo
  假成功；或 rollback 删除行/改 params。
- **版本**：V11 打开 head/latest、写版本、target mismatch 不拒绝、NV 未 ready 返回假
  快照。
- **读纯度**：冷开/版本打开分配 ID、迁移、rebuild 写或写 ledger/journal。
- **过程**：kernel 崩溃杀死 MS（若宣称生产路径）；GS 回调 briefcase；native/TS 版本
  不握手；blocked 能力 fail-open。
- **契约边界**：`shared` 仍承载/被生产 import 运行时代码；`modeling-reference` 进入
  生产依赖；出现第二套引擎/语义；或引入 T1-C 的生产 engine 包（D-06 B 未采纳）。
- **证据**：只用单测/harness/jsdom/UI canary 宣称通过；或 contract bundle 不一致；
  或把 `not-run` 写成 PASS。

### 5.4 失败即改路线（slice-specific）

| # | 触发 | 立即动作 | 不得做的事 |
|---|---|---|---|
| F-01 | S-1 拓扑 lineage：split/param change/cold open 后 fillet 边非唯一或 silent retarget | 移除持久 fillet/复杂上游编辑；限制到稳定边；评估其他内核/路线 C；按审计 S-1 失败处理 | 不得用 nearest/area/index/集合消费兜底 |
| F-02 | S-3 GS 纯求值：in-MS/GS 无法在无 briefcase 下保持 plan/writeback/undo/stale-base 语义 | 保留 in-MS 同接口模块；撤回 GS 服务化；简化协议；不得把两套语义并存 | 不得用进程池掩盖语义分叉 |
| F-03 | S-4 有序历史：中间插入/rollback 不能零写/五态/引用一致 | 移除 Slice-1B；只保留 1A；产品边界不得宣称 ordered history/rollback | 不得用显示游标伪装 rollback |
| F-04 | S-6 单一实现：shared/reference 与 backend 生产语义分叉 | 停止功能扩展；统一实现/对拍；S-6 gate 未过不铺 122 接口 | 不得把 harness PASS 当产品证据 |
| F-05 | push/版本：push 不幂等、无 durable ack、V11 非 exact/read-only、X-25 未过 | 去掉 V11；只做 head 冷开；不宣称版本钉住；先修数据面 | 不得把 UI canary/NV 假快照当 D5 |
| F-06 | S-13 崩溃：kernel SEH 杀 MS | 禁止 create-class op 进入生产写路径，直到 GS/进程隔离 | 不得以“切片正常路径没崩”放行 |
| F-07 | S-12 序列化：BRep 无 format/kernel tag、旧流不可判 | 冻结第二后端/TrueForm cutover；只读当前 ACIS 路径；补 tag/迁移/回滚 | 不得让 TrueForm/未知 tag 写入 |
| F-08 | 契约版本列车不一致 | 停止真栈测试；重建/配对发布；contract bundle 对齐 | 不得“尽力兼容”/静默降级 |
| F-09 | S-11 blocked capability fail-open | 停止；native/PSBRep/editor IPC/Tool 全链 fail-closed 或 Legal 例外 | 不得靠 UI gated/“没有调用者” |
| F-10 | documentToken/selection 无法解析 | V4/V5/V10 阻塞；选择 display-only；先补 workspace/identity 契约 | 不得回退 bodyKey/topologyId 持久化 |
| F-11 | 性能/取消未测 | 不宣称交互/生产预算；只记 `not-run`；Owner 批准预算后再测 | 不得用合成/harness 数字冒充 |
| F-12 | 若未来把产品边界改为 Onshape 全量（D-09 B，未采纳） | 明确本切片只是子切片；需要路线 C/范围缩减；不能以此证明全量边界 | 不得把 1A 当全量能力 |

> 审计 §8 的硬规则仍然有效：**S-1/S-2/S-3/S-4/S-6 任一失败，先改路线或缩减边界，
> 不得继续铺 122 接口。**

---

## 6. 最小测试矩阵

> 以下全部 **`not-run`**，是设计与验收计划，不是通过声明。执行后必须回填真实证据
> （命令、commit、contract bundle、case 结果）；私有证据只回填类别级结果/受控指针。

### 6.1 Unit / 契约测试（T1 + 可公开部分）

| ID | 场景 | 期望 | 关联 |
|---|---|---|---|
| VS-U-01 | `PersistentRef` 四态、scope、cardinality 0/1/>1 | 0=stale、1=resolved、>1=ambiguous、不支持=unsupported；失败不带 target；无 nearest/area | S-1、AT-01/02 |
| VS-U-02 | 矩形草图 design/solve 分离 | designHash 稳定；solved 不进入 design；DOF=0 才能 downstream | AT-15 |
| VS-U-03 | RegionId 跨 `w` 40→50 | RegionId 不变；签名只 matcher；无 area index | AT-02 |
| VS-U-04 | fillet literal QuerySpec / EdgeRef | 持久 literal 与 compiled refs 分离；compiled 失效可重算；无 legacy 字段 | AT-17 |
| VS-U-05 | split 两 output/lineage | 两个 OutputRef/BodyId；split 后继可区分；ID 不复用 | AT-04/10 |
| VS-U-06 | 历史 insert/rollback/reorder 语义 | historyPosition 有序；forward/self/cycle 拒绝；clipped 不删行/不改 params | AT-05 |
| VS-U-07 | CommandEnvelope 幂等/stale-base | 同键同载荷原 receipt；异载荷拒绝；stale 零写 | AT-07/24 |
| VS-U-08 | 一动作一组/多物理事务补偿 | 一个 undo 项；逆序补偿；无半组 | AT-07 |
| VS-U-09 | Output/Body 身份跨 rebuild | ID 稳定；outputRevision 递增；content hash 不是身份 | AT-01/04 |
| VS-U-10 | push/version 请求校验 | exact selector；NV 未 ready 失败；无 head fallback | AT-24、ADR-0026 |
| VS-U-11 | schema/params/definition 版本门 | 未知高版本 fail-closed；unknown key policy 正确 | AT-03、CC-1 |
| VS-U-12 | preview/commit 同 plan | preview 零写标志；commit planDigest 与 preview 一致 | AT-06 |
| VS-U-13 | 审计/错误码 | 结构化 code、actor/opId/group/diagnostics；无敏感信息 | AT-14/22 |

### 6.2 StandaloneDb（MS schema/持久化）

| ID | 场景 | 期望 | 关联 |
|---|---|---|---|
| VS-S-01 | 最小记录 round-trip | DocumentIdentity/ledger/sketch/feature/port/output/journal 可读写、冷开 | AT-01/03 |
| VS-S-02 | SketchDesign v2 无 solved | 拒收 solved/局部 int/area index；旧 v1 只读 | AT-15 |
| VS-S-03 | ParamsEnvelope/FeaturePort | v2 params、ports、查询 literal 完整往返；v1 只读 | AT-16 |
| VS-S-04 | split 两输出 + lineage + id-map | 两 OutputRef/BodyId；id-map 可回读；无同 ID 多命中 | AT-04/10 |
| VS-S-05 | fillet EdgeRef round-trip/cold open | QuerySpec + EdgeRef 唯一解析；失败结构化 | AT-10/17 |
| VS-S-06 | history 行五态 + insert/rollback | 状态/位置/可见性一致；clipped 输出不可消费 | AT-05 |
| VS-S-07 | journal/idempotency/undo group | 崩溃恢复；seq 不回退；一组一项 | AT-07/22/24 |
| VS-S-08 | push/version 快照 fixture | changesetId 可钉；只读 metadata；head 不变 | AT-24、ADR-0026 |
| VS-S-09 | 读纯度 | 冷开/版本读零 ID 分配/零迁移/零设计写 | AT-14 |
| VS-S-10 | mixed-version writer gate | 旧 writer 不 strip v2；未知高版本拒绝；旧文档只读 | AT-03、CC-1 |
| VS-S-11 | 失败注入零写 | 预检/提交失败零记录；半分配不可见 | AT-06/11 |
| VS-S-12 | artifact/id-map readback | 缺失/损坏/重复 → fail-closed；不自动修复 | AT-10/24 |

### 6.3 真栈 e2e（真实 MS + iModel/Hub/Postgres/Azurite + 独立客户端）

| ID | 场景 | 期望 | 关联 |
|---|---|---|---|
| VS-E-01 | V0–V5 + V8–V11 happy path | 全链成功；一次 undo；push/冷开/版本钉住一致 | S-1/S-3/S-4/S-6 |
| VS-E-02 | preview/cancel | preview 零 BIS/journal/native undo/tile cache；cancel 无 ghost | AT-06/07 |
| VS-E-03 | stale-base | 对话框打开后外部推进/undo/push；提交零写、结构化拒绝 | AT-07/24 |
| VS-E-04 | 参数变化破坏 fillet 边 | 整组零写；旧状态 current；不生成新 valid output | S-1、AT-01/05 |
| VS-E-05 | split 同 ID/多命中/歧义 | 零写；不集合消费/不取 first；可诊断 | S-1、AT-01/10 |
| VS-E-06 | V6/V7 中间插入/rollback（1B） | 引用保持；clipped 不可消费；无半行 | S-4、AT-05 |
| VS-E-07 | undo/push 边界 | 一组一撤；push 清 native undo；跨 push 不假成功 | AT-07 |
| VS-E-08 | 冷重开 | 同 IDs/refs/params/history/geometry；零迁移/零分配 | AT-01/03/10 |
| VS-E-09 | V11 只读版本 | target 匹配、无租约/head 变更、写 403、同 IDs/geometry | ADR-0026、AT-24 |
| VS-E-10 | checkpoint/NV 分支 | ready 时 readback 通过；未 ready 409；不伪造 | ADR-0026、X-17 |
| VS-E-11 | kernel/GS crash 注入 | FP 只失败当前 op；非 FP 只杀 worker；MS 存活；无半写 | S-13 |
| VS-E-12 | 0 silent retarget 矩阵 | split/param/reorder/undo/cold open/version 全链 0 静默改指 | S-1、AT-01/02 |
| VS-E-13 | contract bundle 配对 | shared/RPC/IPC/schema/native/backend 同一版本；drift 即失败 | AT-03/19 |
| VS-E-14 | 审计完整性 | 每个 accepted/rejected group 有 actor/opId/group/seq/affected/diagnostics | AT-14/22 |

**负例/故障必须至少覆盖**：stale base、ambiguous/stale/unsupported 引用、split 同 ID、
fillet 边消失、preview 写、读路径写、push 重复/未确认、版本 target mismatch、NV 409、
kernel 非 FP SEH、GS 回调 briefcase、blocked capability 调用、未知高 schema/params。

### 6.4 证据规则

- 触碰 iModel/RPC/schema/事务/native 的改动必须有 **Unit + StandaloneDb + 真栈 e2e**；
  jsdom-only 不得宣称完成。
- `map-harness`/shared 参考模型 PASS 只作设计输入，不是产品证据。
- 每个 case 记录 `status`、diagnostic codes、plan/resolution digest、receipt status、
  affected IDs、error class；几何数值只在有明确 oracle 时比较。
- 私有 N2/MS 证据只回填类别级结果与受控证据指针；公开仓不写私有路径/native 证据。

---

## 7. Owner 已签决策（D-01..D-12，2026-12-06）与开放项

> Owner 2026-12-06 已按推荐解签署 D-01..D-12（D-12 签署时点仅登记立场）。本切片采用：
> **D-01 A、D-02 A、D-03/D-05 A、D-04 A、D-06 A、D-07 A、D-08 B、D-09 A、
> D-10 A、D-11 A**。**签署只产生决策记录，不产生实现、发布或 Gate；D-12 签署时点
> 未批准 ADR-MAP-15/四份 AIRR；同日后续 OD-01..OD-05 已另行批准，Phase B 仍按
> kickoff 逐域执行。**
> 说明：本任务只新增本文件，未修改 `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`；
> 决策登记已按 Owner 2026-12-06 签署回写；若本文件或后续文本与登记不一致，以
> `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` 的签署记录为准。
> 原先的“未签 D-xx 两分支”表已被 2026-12-06 签署收敛；未采纳列仍保留为失败/回退
> 条件，避免以“推荐已签”为由扩展范围。

### 7.1 D-01..D-12 的已签选择与切片采用

| 决策 | 切片依赖点 | Owner 已签（2026-12-06） | 切片采用 | 未采纳分支（仅失败/回退条件） |
|---|---|---|---|---|
| **D-01 / C-1** TrueForm vs ACIS 基线 | V2–V4 几何、V9/V10 持久 BRep | **A**：ACIS Modeler+Polyhedra 受控生产基线；TrueForm 长期第二后端 | 切片只使用 ACIS SAB；TrueForm 不写入、不切换；Legal 仍 blocked | B（TrueForm 唯一 + ACIS P0 例外）未采纳；若未来切换须另立 P0 例外/ADR/迁移 |
| **D-02 / C-2** EDE 执行器 vs 存储/通知 | V1–V5 求值、undo、dirty | **A**：EDE 仅可选存储/通知；单一 ordered evaluator | 切片只允许一个 evaluator；preview/commit/undo 不得由 EDE 决定 | B（EDE 执行器 + P0 例外、双 dirtiness/undo）未采纳；若实现走双路径，切片 fail |
| **D-03 / C-3** DAG 拓扑执行 vs history-ordered | V6/V7（1B）、V5 重算顺序 | **A**：history-ordered；DAG 只做依赖/失效 | 1B 纳入设计范围；实现仍以 S-4 通过为条件 | B（DAG 拓扑执行）未采纳；若采用则无 insert/rollback 语义 |
| **D-04 / C-4** 几何回退 vs fail-closed | V4/V5/V10 fillet 边解析 | **A**：ID-first 四态 fail-closed；仅显式 QuerySpec/用户重选 | 0/1/>1 全部显式；无 nearest/area/index/centroid fallback | B（显式诊断回退）未采纳；任何自动 fallback 即 slice fail |
| **D-05 / C-5** orderKey vs historyPosition | V6/V7 行顺序、display | **A**：historyPosition 是语义执行序；orderKey 只显示/兼容 | historyPosition 唯一；insert/rollback 以它为准 | B（orderKey 语义）未采纳；若采用则 1B 不可实现 |
| **D-06 / C-6** shared 契约 vs 运行时引擎 | 引擎归属、S-6 对拍路径 | **A**：shared 只契约；运行引擎 reference-only oracle + 真实 RPC/backend conformance gate | **T1-C 的生产引擎包 B 未采纳**；不创建 `@luban-cad/modeling-engine` 作为生产包；MS 实现私有且不得复制语义；S-6 真实栈 corpus 对拍 | B（独立生产 engine、MS/harness 共用）未采纳；若未来改选 B，须拆 contracts/engine 并配对发布 |
| **D-07 / C-7** direct-edit group 基数 | V8 一次 undo（多物理事务） | **A**：一个 group 可含多物理事务/多 OpLog/native txn；一次用户动作一个 undo | 参数修改+下游重算可一组多事务；一个 undo 项 | B（一组一行一事务）未采纳；若采用则多事务重算需拆 undo，违反切片判据 |
| **D-08 / C-8** OutputRef/InstancePath/rowId 缺口 | V2–V6 输出/实例/行身份 | **B**：独立 canonical `OutputRef`（带 `RefScope`）/`FeatureInstancePath`/`RowId`；显式 `ReferenceTarget` 包装 | `PersistentRef` 保持实体/特征联合；输出/实例/行身份独立；禁止同一语义双持久；`outputRevision` 只作校验 pin | A（扩展 `PersistentRef` 单联合）未采纳；若双持久或 rowId 参与几何解析即 fail |
| **D-09** 产品边界 | 切片范围/宣称 | **A**：单写者 Part Studio + 基本装配；不承诺全量 Onshape branch/merge/实时协同 | 切片在此边界内；只证明该子链，不证明全量 | B（Onshape 全量）未采纳；若未来改选 B，需路线 C/范围缩减，切片只是子切片 |
| **D-10** BIS 角色 | history/journal/version 权威 | **A**：BIS 是文档/版本/ACL 基座；设计历史在应用层 op journal/ordered history | journal/ordered history 由 MS 应用层协调；BIS 持久化但不做 CAD 历史执行权威 | B（BIS 作为 CAD 历史/协同权威）未采纳；若采用则本切片的 journal/version 模型需重做 |
| **D-11** 几何数据与许可 | V9/V10 持久格式、V11 版本可读 | **A**：ACIS SAB 受控基线 + TrueForm 阶梯；中立 BRep 仅 Legal/ADR 后评估 | 切片使用 ACIS SAB；不接中立格式/TrueForm；Legal 仍 blocked | B（TrueForm-first/中立格式-first）未采纳；若采用则切片被格式/许可前置阻塞 |
| **D-12** ADR-MAP-15 + 四份 AIRR | Phase B 实现前置 | **签署时点仅登记立场：不批准 ADR-MAP-15/四份 AIRR；同日后续 OD-01..OD-05 已另行批准** | 本文只作设计；不实现、不跑 live 栈、不宣称 Phase B 一次性开工 | 不适用 A/B；实现仍须逐域 schema/迁移/私有仓/许可门 |

### 7.2 非 D 编号开放项（切片级）

> 以下不是 D-xx，不因 2026-12-06 的 D-01..D-12 签署自动解决；仍是实现前置/开放项。

| ID | 开放项 | 对切片的影响 | 未决时分支 |
|---|---|---|---|
| O-01 | web 是否能获得 `documentToken`；未 push 编辑的 `versionRef` 是否等价于 base changeset+journalSeq | V4 持久引用、V5/V10 身份 | A：服务端 token + session pin；B：选择只能 session-only，V4 阻塞；不得 legacy 回退 |
| O-02 | BIS 放置/版本：`LubanCAD 1.0.4` additive vs 独立 identity schema（OPEN-BIS-1） | schema/reader/writer 门 | 用 fresh fixture + 逻辑记录；不冻结最终类名/版本；实现前 schema ADR |
| O-03 | 拓扑身份载体：per-face NamedRecord vs 每 output revision id-map（OPEN-BIS-2） | V3/V4/V10 fillet 引用/规模 | 默认 id-map + 按需 topologyBinding；未确认前不建 per-face 记录 |
| O-04 | GS 放置：in-MS 同接口 vs 进程池（OPEN-BIS-11） | 崩溃隔离/生产路径 | in-MS 只作语义里程碑；生产 pass 需 GS 进程/隔离；否则 F-02/F-06 |
| O-05 | push 幂等/durable outbox/ack | V9 | 无 outbox 则不宣称 push 通过；重试不得重复 changeset |
| O-06 | checkpoint/Named Version readiness（X-17/X-25） | V9/V11 | 只走 changeset 分支；NV 409 fail-closed；无假快照 |
| O-07 | 版本打开的 per-user ACL/归因（B2/B3） | V11 安全宣称 | 只宣称 session+service 读；不宣称用户 ACL 安全 |
| O-08 | 历史命令 RPC（insert/delete/reorder/rollback） | V6/V7 | 未立 ADR/版本化前 1B `not-run`；不得用私有 RPC 旁路 |
| O-09 | rollback cursor 是否持久化 | V7/V10 | 本切片要求 push 前 cursor 在末端；持久 cursor 语义另立 |
| O-10 | 包 semver vs interfaceVersion（shared 1.0.0 vs RPC 1.87.0） | 契约 bundle/发布 | 按 bundle 同时记录，不强制相等；发布前 Owner 决定 |
| O-11 | 4-line 子集 vs 13 类实体 rectangle | V1 范围 | 本切片用 4-line 子集；不宣称 13 类草图完成；缺约束 kind 则阻塞 |
| O-12 | 性能/取消预算（TBD-OWNER） | 交互/生产宣称 | 不测不宣称；只记 `not-run`；不阻塞语义 case，但阻塞发布级声明 |
| O-13 | ADR-MAP-15 + 四份 AG1 AIRR 的批准（已于 2026-12-06 由 OD-01..OD-05 完成）；实现级 schema ADR/迁移/回滚 | Phase B 实现开工 | **AIRR/ADR 已批准；实现仍受 schema/迁移/私有仓/许可门**；本文只作设计 |
| O-14 | FeatureOp 命令信封扩展（R-1）vs legacy adapter（R-2） | 幂等/stale-base/组 receipt | R-1 优先；R-2 仅兼容旧客户端且不得伪称幂等；未定前不宣称统一命令语义 |

### 7.3 签署后的边界与仍开放项

1. **签署不是实现/Gate**：D-01..D-12 的 Owner 签字只产生决策记录；G0 NO-GO、
   G1 formal 0/15、Stage 1 未启动、无 release 全部不变。
2. **D-12 不构成 Phase B 开工**：ADR-MAP-15 + 四份 AG1 AIRR 已于同日后续 OD-01..OD-05
   获 Owner 批准；实现级 schema ADR、迁移/回滚、配对发布与逐域开工门未完成前，
   仍不得实现（O-13）。批准本身不等于 Phase B 一次性全开。
3. **D-06 A 已签**：shared 只契约 + `modeling-reference` oracle + S-6 真实 RPC/backend
   conformance；**T1-C 的生产引擎包 B 未采纳**，不创建生产 `@luban-cad/modeling-engine`；
   MS 生产实现仍私有，且不得复制第二套语义。
4. **D-08 B 已签**：canonical `OutputRef`/`FeatureInstancePath`/`RowId` + 显式
   `ReferenceTarget`；禁止双持久。O-01/02/03 未决仍阻塞 V4–V6 的持久化实现。
5. **D-03/D-05 A 已签**：1B 在范围内；但 S-4 失败仍按 F-03 移除 1B；签字不替代真栈
   证据。
6. **O-01..O-14 仍是实现前置**：未决项只能设计/`not-run`；不得在产品代码中
   “先做出来再说”，也不得用推荐/签字替代证据。
7. **若未来变更已签决策**：按 `CANONICAL-CONFLICT-DECISIONS` 的规则由后续 PR 修改
   规范、登记 `superseded`/P0 例外/期限/退出计划；本文件不自行修改任何既有规范。

---

## 8. 不宣称

- 不宣称本切片已实现、已通过、已冻结；**所有测试/实现状态均为 `not-run`**。
- 不宣称完整 Part Studio：只覆盖 4-line 矩形草图、一次 extrude、一次 split、一次
  fillet、一次参数修改、一次插入/rollback、一次 undo、一次 push/冷开/版本打开；不含
  其他特征、pattern/mirror、variables/query variables、config、direct edit、import、
  sheet metal、weldment、drawing、PMI、assembly、BOM、rendering。
- 不宣称 Assembly/Drawing/Variable Studio/Imported/Derived 可用；不宣称 typed tab/
  `TabDirectory`/`CommandRegistry`/`WorkspaceSessionHost` 已实现或已接生产。
- 不宣称 Onshape parity、122 接口覆盖、53 op/13 实体/16 约束全量；不宣称 311
  harness/shared 单测（2026-12-07 DOCS-CLEAN3 当前 47 files/1,620 tests；
  DOCS-FINAL 46/1,574、INT 时点 1,363、T1-AB/T1-AD 时点 1,303 为历史）是产品/真栈/Gate
  证据。
- 不宣称 G0/G1/Stage 1/G2/G3 关闭，或生产/发布/多用户/HA/DR/商业就绪。
- 不宣称 TrueForm/绳墨/STEP/healing/InterOp/OCCT/GPL 可用；不改变 ACIS/TrueForm/
  Slvs 的 Legal blocked 状态；不把 NODS/研究内核接入产品。
- 不宣称 checkpoint/Named Version 已绑定真实 checkpoint，或 X-25 版本打开真栈证据已过；
  UI canary 不等于 D5。
- 不宣称统一 undo、单一 evaluator、单一实现、有序历史/rollback 已完成；即使
  D-02/D-03/D-05/D-06/D-07 已于 2026-12-06 签署，也仍是**决策**而非实现；未跑真栈前
  不得这样宣称。
- 不宣称 D-01..D-12 的签署关闭了任何 Gate 或放行 Phase B；ADR-MAP-15/四份 AIRR
  已于 2026-12-06 由 OD-01..OD-05 另行批准，但实现仍未开工，且不等于 Gate/Phase B。
- 不宣称 `documentToken` 已由服务端返回、per-user ACL 版本读已具备、push outbox 已
  持久化；这些是开放项/审计缺口。
- 本文件不是 Owner 签字文件，也不替代 ADR/AIRR；D-01..D-12 的签署记录以 Owner
  2026-12-06 决策记录为准（`CANONICAL-CONFLICT-DECISIONS` 的 `待签` 文字待后续 PR
  回写）；本文件只提出切片契约与验收设计。

---

## 9. 参考（公开）

- `docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
- `docs/architecture/SHARED-RUNTIME-BOUNDARY-2026-12-06.md`
- `docs/architecture/TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06.md`
- `docs/architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md`
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/adr/0026-version-open-readonly-contract.md`
- `docs/architecture/AG1-EXECUTION-PLAN-2026-12-06.md`
- `luban-cad/packages/shared/src/modeling/*`（公开契约/参考层）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/LubanIpcInterface.ts`
- `docs/contracts/contract-bundle.json`、`docs/architecture/contract-freeze.json`
