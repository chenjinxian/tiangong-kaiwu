# 技术路线验证与修正后的完整开发计划（2026-12）

> 状态：**Route Validation + Corrected Plan；只读/验证结论，不是 Gate、不是 ADR 冻结、不是实现授权。**
> **状态更新（2026-12-08）：route-validation/历史输入；执行计划已被 MAP v2.1
> （[MODELING-ARCHITECTURE-PROGRAM-2026-12.md](./MODELING-ARCHITECTURE-PROGRAM-2026-12.md)）
> 与 Phase 1 总计划（[PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代。本文保留为路线验证证据，不是当前执行计划。**
> 依据：四份独立只读审计（代码迁移可行性、Onshape 全链条需求、EDE/BIS 底座能力、
> 原生求解器集成）+ 现有架构/评估/W4 证据。未运行新栈/e2e/ctest。
> 目标：在 iModel/BIS/EDE 上构建 Onshape 级工业云 CAD；先证明路线，再按计划实现。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

## 0. 结论

### 0.1 路线判定

**没有发现“底座级死路”，但原方案不能原样开工；必须先做五处架构修正。**
iModel/BIS/EDE 能作为文档/关系/事务/变更传播底座；特征图、历史、配置、undo、
求解器必须是应用层/原生子系统。修正后路线**结构性成立，但尚未被动态证据证明**；
Stage 0 的验证 Spike 通过前不得冻结 schema/写产品代码。

### 0.2 必须修正的五点

1. **历史有序 DAG，不是任意拓扑 DAG。**
   Onshape 特征列表顺序是语义：pattern 按列表顺序应用、编辑回到创建位置、
   insert 相对 rollback cursor、rollback 是前缀。L2 必须持久历史顺序并按历史
   顺序执行；依赖边用于合法性/cycle/脏闭包，不用于任意重排执行。
2. **EDE 只做存储/变更通知，不做特征执行器。**
   EDE 原生调度是元素级、同步、save-time、无 ports/cache/config/cursor/
   suppression；且无 unique/FK、并行边/悬挂边/失败隔离未证。L2 planner 必须
   拥有异步求值、激活前缀、缓存、配置、抑制；EDE 回调不得作为主执行器。
3. **身份/实例/Part/生命周期/配置/故障必须进 Phase 1。**
   除 sketch entity/constraint/region 外，还要有 pattern/mirror 实例、skip、
   feature-set 输入、boolean consumed/keep、composite、part 属性、body 生命周期；
   configurations 必须是“单棵树 + overlay”，不是 per-config 节点；fault/repair/
   missing-ref/release-block 是树状态机的一部分；Derived/Variable Studio/
   part metadata 不能后置到 D1 Phase 1 之外。
4. **Region 身份最终需要内核持久 loop/face ID，或明确 fail-closed 能力限制。**
   对称圆+样条类无法仅靠应用层签名区分；M5 必须提供持久 loop/face，或声明该
   类模型 fail-closed 并从“full”范围排除。
5. **求解器是 imodel-native 一等原生子系统，但不是把 GPL addon 搬进核心。**
   采用独立 C ABI core + 薄 NAPI + Slvs GPL C-ABI plugin（SaaS，**强制进程
   隔离**）/ShengMo static（N6 证据后的 on-prem 候选）；owner thread；C ABI；
   semantic parity；async 与 EditTxn/EDE 同步路径必须专项决定；libslvs abort/
   无取消只能 queued cancel+soft deadline，硬超时由 worker kill。

### 0.3 现在能不能开工？

**不能直接写产品代码。** 需要先完成 Stage 0a/0b（以 §0.6 为准）：
- ADR/AIRR：D17/D19/D11/D20/D21/D23；D15/D18 数据最小集；
- EDE/BIS Spike **S1–S9**（含 S5 pull、S6 版本门、S7 历史、S8 config、S9 instance/part/fault）；
- 原生求解器 Spike **N1–N11**（含 N8 隔离、N9 solved cache、N10 队列、N11 plugin ABI）+ K1；
- Onshape 需求缺口/实例/config/fault/undo 的验收矩阵；
- owner/ARB/法务签字（含 GPL artifact 处置）；
- 证据通过后才冻结 schema/port 模型/求解器 ABI，进入 Stage 1。

### 0.4 两个直接问题的回答

**Q1：基于 iModel/BIS/EDE 能不能做出 Onshape 一样的工业级云 CAD？**
可以，但不是“开箱即用”。iModel/BIS 适合做文档/关系/事务/changeset/版本/变更传播
底座；EDE 适合做边存储/通知，不是特征执行器。Onshape 级所需的**历史有序特征图、
端口/多输出、身份/RegionRef、实例/Part/Config/fault、on-demand 求值/cache、undo/
pull/协作**必须由 L2 planner + native kernel/solver + shared 契约实现。路线结构性
成立，但当前只是可扩展的 Part Studio 原型，不是工业级成品。

**Q2：当前底座能支持参数化特征树的任意编辑吗？编辑后是全部重建还是按需重建？**
当前**不能**支持任意特征树编辑：
- `FeatureTreeEntry` 扁平、无 ports/outputs/historyPosition/instance/part/config；
  `orderKey` 只能尾部追加；插入/中间删除/重排/rollback cursor 没有产品语义；
- 单输出/线性链；pattern/mirror/boolean 的隐藏依赖没有持久图；没有 per-port
  cache；split 两侧/多下游无法可靠表达；
- 因此现在只能做“追加/尾端编辑”的原型，不能宣称 Onshape 级任意编辑。

重建现状：热编辑有 dirty BFS/闭包，但执行仍沿线性 `orderKey`；变量变更、冷开、
部分 undo/pull 会触发宽范围/全量 rebuild，且 cache key 只有 `db.key`，没有
params/config/kernel/solver/revision 锚点。目标 L2 采用**历史有序 DAG + active
prefix + per-port revisioned cache**：只重算 dirty 闭包/受影响 ports；rollback
只执行 prefix；Final 全链；冷开/迁移/pull 等必要时才全量。该目标尚未实现，
Stage 1 垂直切片（split 两 ports/两下游/一次 undo）是验证入口。

**结论**：路线可行，但“任意树编辑/按需重建”是**目标能力**，不是当前已有能力；
必须按 Stage 0→1→2 门禁实现，不得用现状原型冒充。

### 0.6 独立评审修正（本节优先于前文/旧文档）

独立评审结论：**五处修正是必要的但不充分；Stage 1 按原文 NO-GO。** 必须补充：

1. **新增 Spike**：S7 历史有序语义（insert/delete/reorder/rollback/Final/pattern
   feature-set 顺序）、S8 configuration overlay、S9 instance/Part/fault、K1
   sketch-loop/kernel 身份、N10 solver 并发/队列、N11 backend plugin ABI。
2. **Stage 0 拆分为 0a/0b**：0a=决策+EDE 核心（S1–S4/N1/N3/N5）；0b=S5–S9/K1+
   N2/N4/N6/N7/N8/N9/N10/N11。Stage 1 只能在 0b 通过后启动。
3. **文档权威**：旧文档中“topological schedule / treeIndex only display”的表述
   一律以本文件 **history-ordered DAG** 为准；旧 Stage 0–5 编号以本文件
   0a/0b/1/2/3/4 为准。
4. **Backend ABI 修正**：公开 C ABI（core↔NAPI/上层）与 backend plugin ABI
   （core↔动态 Slvs DLL）是两个契约；**内部 C++ `ISketchSolveBackend` 不能作为
   独立 DLL 的 ABI**。Slvs 用 C plugin ABI；ShengMo 可 static（内部 C++）但只共享
   语义 conformance，不共享二进制 ABI；若要求运行时换 backend，ShengMo 也需
   DLL。
5. **Cancel/timeout 修正**：libslvs 无取消/deadline，不得承诺 in-process hard
   timeout；只允许 queued cancel + soft deadline。N2 失败则 N8（进程隔离）为
   Stage 0/1 必备；否则接受显式 soft-deadline 限制。
6. **Part metadata 与 D1 冲突**：D1 把 Part Number/Revision 排除 Phase 1；本文件
   的 part number/revision/state 要么从 Phase 1 移除（只保留 name/material/
   appearance/body identity），要么由 owner 修订 D1。不得默认包含。
7. **Schema 补充**：在冻结前补 `LubanPart`、`LubanFeatureInstance`、
   `LubanConfigOverlay/Value`、fault/repair 状态/记录、feature-set 输入；
   pattern/mirror skip 必须有持久实例身份；否则只是把问题推迟到第二次迁移。
8. **Sketch definition vs solved snapshot**：solved 坐标必须是派生缓存
   （`paramsHash + solverId/version + tolerance/seed`），不得与 definition 混为
   同一无版本事实；N9 必须验证旧文档/求解变更/冷开。
9. **Region 身份分层**：明确 sketch loop/fragment 身份由 extractor 负责、B-rep
   face 身份由 kernel 负责；K1 必须给出 extractor persistent loop/fragment 或
   kernel persistent face 决策；cubic spline extractor attribution 缺陷必须修复
   或显式 fail-closed。
10. **证据治理**：Stage 0 需单一 decision register、单一 stage map、命名
    owner/ARB/法务、数值阈值、GPL artifact inventory（当前 `slvs.node` 的处置）、
    SBOM/CI/canonical native；否则不得冻结 schema/port/ABI。

## 1. 四份审计的合并结论

| 审计 | 结论 | 对方案的修正 |
|---|---|---|
| 代码迁移可行性 | **有界替换可行**：保留 iModel/EDE/FeatureOp/params/kernel/externalRefs；替换 L2 planner/cache/writeback、L1 tree、身份、solver 边界 | 第一垂直切片：split 双侧→两 ports→两下游→C7 一次 undo；rollback 不在切片内 |
| Onshape 全链条需求 | **对单写 Part Studio 条件可行，但不是已证明的 Onshape 级全链** | 历史有序 DAG、实例/part 身份、config/derived/part metadata/fault repair、per-user/tab undo、region kernel ID |
| EDE/BIS 底座 | **可作事实/边/事务/通知底座，不能作执行器** | EDE 存储 + 应用 planner；端口模型需 bake-off；无 unique/FK，应用层强制；回调不能 await kernel |
| 原生求解器 | **架构目标可行，当前不可发布** | 方案 b：core DLL + NAPI + GPL plugin；ShengMo static；libslvs abort/无取消需隔离；async/EditTxn 是应用重构；语义 parity 是大工程 |

### 1.1 关键证据

- EDE 关系为 `ElementDrivesElement`，多对多；`TablePerHierarchy`；无 unique/FK；
  支持 changed-subgraph、拓扑回调、cycle fatal、status/priority；但同步、无 ports/
  cache/config/cursor/suppression；多输入未变更边验证为 TBD；性能 7,380 边测试
  skipped。
- Onshape 语义：特征列表顺序是参数历史；pattern 按 Feature list order；编辑特征
  回到创建状态；Final 预览；fault/repair/healthy moment；configurations 单树
  overlay；pattern skip/instance identity；parts list 属性；undo per user/tab/
  session；push 不应像当前实现那样清 undo。
- 当前代码：草图 solved 坐标与定义同存 params；entity/constraint 局部 int；
  region 面积排序；FeatureTreeEntry 扁平无 ports/history；append/tail-only；
  pattern/mirror 隐藏 cache 读；FeatureService god object；FeatureDialog 6,761 行
  手写；C7 未接产品；node-gyp solver。
- 求解器：libslvs 全局 `SK/SYS`、同步、abort；无 cancel/deadline；TS adapter
  1.7k 行 SLVS 语义；当前 MS artifact 已带 `slvs.node`，GPL 姿态需立即处理。

## 2. 修正后的目标架构（权威）

### 2.1 执行模型：历史有序 DAG + L2 planner

```text
持久 FeatureHistory（treeIndex/historyPosition）
  + FeatureNode/Port/Edge/Group/Config
  + 依赖边（合法性/cycle/scope/脏闭包）
        ↓
L2 Planner（应用层，权威）
  - 校验端口/生产者/角色/cycle/scope
  - 按历史顺序计算激活前缀（rollback cursor）
  - 异步求值（kernel/solver 在 txn 外）
  - 每端口 cache（params/config/kernel/solver/revision）
  - suppression/config/fault 状态机
  - preview/commit 同一 plan；失败 receipt
        ↓
EDE 关系（存储/变更通知；不是主执行器）
        ↓
BIS/事务/changeset + native kernel/solver
```

规则：
- `historyPosition/treeIndex` 是语义，不是显示装饰；不得用 EDE 回调顺序/ECInstanceId
  作为执行顺序。
- EDE 回调必须可被 L2 旁路/门控；rollback/suppression/config 下不得自动写下游。
- 异步 kernel/solver 求值必须在 EditTxn 之外完成；事务只写 params/图/结果。
- 失败：命令校验失败=零写；已保存特征的 rebuild 失败=持久 fault、诊断、repair/
  healthy moment、release blocker；不能一律“失败零变更”掩盖 fault 状态。

### 2.2 端口/实例/Part/生命周期

- `FeaturePort`：body/sheet/curve/plane；one/many；role；state；producer。
- `FeatureInstance`：pattern/mirror 实例稳定 ID、skip 列表、实例级属性/配置；
  feature pattern/mirror 的输入是 feature-set（按历史顺序），不是 body 数据端口。
- body 生命周期：active/consumed/kept/composite member；boolean consumed/keep tools；
  composite closed/open；split keep both sides；mirror new-body。
- `Part` 身份/属性 Phase 1 **只保留 name/material/appearance/body identity**；
  Part Number/Revision/state 与 D1 冲突（§0.6/U3），**在 owner 修订 D1 或移除前
  不得默认进入 Phase 1 schema**，也不得作为 S9 通过条件。
- 每个输出端口一个 producer；删除/重排/抑制有依赖守卫；不得“最近 body”回退。

### 2.3 Configurations / Derived / Variables（Phase 1）

- 一棵共享 FeatureTree + `ConfigurationOverlay`（inputs/params/suppression/
  visibility/properties）；不是每 config 一棵树。
- config 身份/evaluator/cache/reference/release identity；pattern/mirror 共享 seed
  config；config 驱动的 suppression/visibility AND 语义。
- Derived/Variable Studio/Query Variable/Composite/Tag 属 D1 1B；reference pin/
  version/config/no-cycle/相同 Part Studio/config 只一次；Where Used/Reference
  Manager UI 可后置，但身份/契约现在就要。
- Part 属性 Phase 1 = name/material/appearance/body identity；part number/revision/
  state 暂不定义（U3/D1）；PDM/Release/BOM 后续。

### 2.4 Fault/Repair/Release

- 状态：`active | suppressed | failed | warning | missing-ref | rollback-only`。
- 命令失败=不写；rebuild 失败=特征保留+status/diagnostic，下游按 fault 语义；
  旧几何仅作为“最后健康几何”显式显示，不得冒充 current。
- `Repair`/healthy moment/1:1 Replace reference/传播；missing refs 可清空；
  `Ignore faulty part warning` 作为显式状态。
- Part Studio 在 rollback/fault 状态时阻止 release candidate；M10 记录 blocker。

### 2.5 Undo/历史/树

- 应用层 operation group 是权威：per user/tab/session；一个用户动作=一个组；
  草图会话/直改/特征命令都入组；native multi-txn/OpLog 是其实现细节。
- push/autosave 不得静默毁掉用户 undo；跨 push 只能定义 forward revert/新版
  语义，不得冒充 native undo。
- 树：typed rows（feature/sketch/variable/composite/derived/MC/folder）；
  rollback cursor/insert at cursor/delete/reorder/suppress/dynamic suppress/
  folder suppress；Feature list 与 Parts/Curves/Surfaces/Mesh list 分离投影。
- 搜索/依赖视图/regeneration time/paused regeneration 进 M7/M8 验收。

### 2.6 身份/内核

- **分层（K1 结论）**：extractor 拥有 sketch loop/region 身份；kernel 拥有 B-rep
  face/edge 身份。kernel FaceId/EdgeId **不得**当 sketch region ID：split 会继承、
  boolean 可 multi-hit、相邻 planar region 可合并、编辑后同一 ID 可指不同面，且
  无 loop-ID API。
- sketch entity/constraint 加 additive `stableId`；`SketchRegionDto` 加 `regionId`、
  主 `signature`（outer + per-hole 的 source stableId + 方向）、`identityState`；
  `RegionRef{sketchId, signature, regionId?, paramsVersion}` 取代裸 `regions:number[]`/
  `regionIndex`。精确 resolver：1 命中 OK，0 missing，>1 ambiguous，全部 fail-closed；
  **禁止 area/centroid/index/anchor fallback**。
- kernel `TopologyRef` 必须带 document/workspace/version/body/kind/validity 与
  cardinality guard：`FacesFromId` 返回 0 或 >1 时 fail-closed，不得任选一面。
- K1 fail-closed 类：signature collision（对称 spline）、missing、attribution
  ambiguous（cubic BSpline 当前 `closestPoint` 漏匹配）、legacy index-only、
  kernel 0/>1 face、region 无法挤出（wave-f lobe 0，op8 status 65542）、编辑后
  signature 变化。全部结构化报告，不静默重选。
- M5 是否提供持久 loop/face ID 由 owner/ARB 决定；若要求 Phase 1A 稳定支持
  对称/多交叉 spline，则 K1 为 FAIL，需 M5 持久 region 服务或 kernel loop API，
  并修 spline 挤出与 cubic attribution；否则显式列为 out-of-full。
- plane/face/Mate Connector/imprinting：面草图源跟踪/detached；imprint 作为
  建模依赖；MC 作为草图平面/帧；外部引用是图边，不只是 params。

### 2.7 原生求解器（修正版）

采用 **方案 b**：

```text
iModelCore/ConstraintSolve/
  PublicAPI/ConstraintSolve/ConstraintSolve.h   C ABI (structSize/version)
  ConstraintSolveCore.cpp                       validation/dispatch/error
  ConstraintSolveOwner.cpp                      owner thread/queue/lifecycle
  Backends/ISketchSolveBackend                  internal C++ interface
  Backends/StubBackend                          CI/conformance
  Backends/ShengMo (static; N6 后 on-prem 候选) native C++ (future)
  ConstraintSolveSlvsPlugin (separate GPL C ABI) SaaS-only
iModelJsNodeAddon/ConstraintSolve/
  ConstraintSolveNapi.cpp                       thin NAPI edge
```

- 独立 `iTwinConstraintSolve.dll` + `iTwinConstraintSolve.node` + Slvs plugin；
  ShengMo static 到 core（N6 后 on-prem 候选）；Stub backend for CI；v1 不新增
  PlatformLib admin。
- C ABI：POD、structSize/ABI/schema/backend/capability/thread model/limits；
  semantic request/result；no JSON core；no exceptions across ABI；caller-owned
  input / result handle + free；unknown kind/version fail-closed。
- Owner thread + queue；NAPI Promise；不使用 libuv 求解；libslvs 单 owner/单在途；
  ShengMo per-context 未来；cancel/deadline：libslvs 无取消/无 deadline，只能
  queued cancel + soft deadline；**Slvs 强制进程隔离**，硬超时由 worker kill；
  不得宣称 in-process hard timeout/in-flight cancel。
- GPL：Slvs plugin 独立 C-ABI artifact，默认 OFF，SaaS profile；不得进入
  `imodeljs.node`/客户端/on-prem；实际 artifact 扫描/SBOM/legal 书面；ShengMo 是
  N6 证据后的 on-prem 候选，不得未证宣称默认。
- async/sync：当前 `ensureSketchSolved` 在 EditTxn 内、`getSketch`/
  `requireExternalRefEntities` 同步；必须专项决定：sync 兼容入口、txn 外
  solve-before-txn/async 重构、或 actor/process 模型；不能只换 native 就宣称
  不阻塞事件循环。
- semantics：过约束接受/诊断、欠定解选择/拖动/锚定/fix、约束子元素绑定、
  offset/mirror/slot/arc 复合约束、DOF/redundant/conflict；全部进 conformance。
- 切换：stub→Slvs backend→dual-run→产品切换；TS Slvs 语义不留在上层；solved
  cache 带 solver ID/version/tolerance；旧文档 fail-closed。

### 2.8 EDE/BIS schema/端口

- S2 已决定 **port/edge elements + feature ownership**；feature-level edges +
  metadata 不作 canonical；ARB 签字前不冻结 schema（成本约 metadata 2–9×）。
- FeatureNode 用稳定应用 ID（非裸 ECInstanceId）；FeatureEdge 带 EdgeId/
  sourcePort/targetInputRole；不要用 EDE Status/Priority 承载 feature state。
- 无 unique/FK：应用层强制并行边/单 producer/scope/角色；删除/级联显式；
  不留悬挂边。
- 应用层 schema 版本/paramsVersion 校验；未知高版本 fail-closed，不依赖 native
  reader 的静默忽略。
- EDE 用作边存储/变更通知；主执行由 L2 planner；EDE 回调对 cursor/suppression/
  config 必须旁路/门控；pull/apply 缓存失效需 spike。

### 2.9 数据管理/协同/Phase 1 口径

- Phase 1 必须：typed tabs/Workspace 对象、version refs/NV/checkpoint/只读、
  config overlay、Derived/Variable Studio 身份、part metadata、fault/repair、
  per-session briefcase/lease/ACL/归因。
- 正确后置：branch/merge/restore/compare 的 UI/实现（契约现在预留）、Release/
  PDM/BOM、装配、实时协同。
- 不能把 Phase 1 称为“工业级数据管理”；单写者+多只读是明确口径；实时协同/
  presence/comments 是未来 OT/CRDT/操作流 ADR，不是 briefcase/changeset 的
  同义词。
- 若宣称 Onshape 级，必须另立 Phase 2+ 数据/协同计划；当前不宣称。

## 3. Stage 0 验证 Spike（必须通过或显式 fail-closed）

> 所有 Spike 只在临时 StandaloneDb/临时 native harness/临时构建目录进行；不改
> 产品源码/测试/配置；不启动真栈；不 commit。输出：证据/结论/失败项。

### 3.1 EDE/BIS（S1–S6）

| ID | 目标 | 关键用例 | 通过判据 |
|---|---|---|---|
| S1 | EDE 语义/规模 | 200/1,000 nodes、fan-in/out、并行边、Priority、status=1/0x80、fatal/nonfatal、edge property、pull/apply | 回调顺序稳定、最多一次、cycle 原子失败、并行边明确、失败语义符合契约、p95/内存达标 |
| S2 | 端口模型 bake-off | feature-level edge+metadata vs port elements；2 输出/2 消费者、多输入、删除/重排、200/1000 | 图可精确重建、端口不混淆、单 producer、无孤儿；模型 decision 可判 PASS，p95/规模预算在 Stage 1 阈值中验证（当前仅 baseline） |
| S3 | rollback/suppression 门控 | A→B→C→D cursor、编辑 A；suppress B；undo/redo | cursor 外不评估/不写；无 stale geometry；抑制级联确定 |
| S4 | operation group/undo/push | multi-txn + EDE indirect writes；失败/空组；push/跨 push | 一组=一次 undo/redo；无半成功；push 边界诚实；跨 push 明确定义 |
| S5 | pull/apply changeset | 两 briefcase/standalone；本地改动；handler 缺失 | 图/几何确定；无重复/悬挂边；缓存失效；pending 显式 |
| S6 | schema/删除/完整性 | v1→v2 additive、未知版本、删除有依赖节点、parent/child、SQL 直改 | 旧 fixture 可读；未知版本 fail-closed；删除无悬挂；无意外级联 |
| S7 | 历史有序语义 | `historyPosition`；insert at cursor/delete/reorder/rollback/Final；pattern 按 feature-list order；forward-edge 拒绝 | 历史序是依赖边的拓扑序；insert/delete/reorder/rollback/Final 通过；pattern 顺序正确 |
| S8 | configuration overlay | 单树+overlay；per-config params/suppression/visibility；cache key；EDE 门控；reference identity | 无 per-config 树；override 生效；缓存键含 config；EDE 不写 config 外节点 |
| S9 | instance/Part/fault | pattern/mirror 实例/skip feature-set；Part name/material/appearance/body identity（PN/revision/state 受 U3 约束不测）；body 生命周期；fault/repair/missing-ref/release blocker | 实例身份稳定；skip 正确；Part 允许字段持久化；fault 状态/修复/释放阻断可测 |

### 3.2 原生求解器（N1–N9）

| ID | 目标 | 关键用例 | 通过判据 |
|---|---|---|---|
| N1 | 第二 addon/DLL 加载 | core DLL+NAPI+sibling/plugin，Node版本/路径/退出 | 可加载/卸载；无路径污染；进程退出干净 |
| N2 | libslvs containment | 19 kind fuzz、abort 注入、大草图 | 非法输入不杀进程或进程隔离恢复；无 partial；p95 |
| N3 | sync/async 与 txn/EDE | ensureSketchSolved in txn、getSketch、requireExternalRefs | 明确选择 sync/txn 外 async/actor；无未定义半事务 |
| N4 | semantic parity | 代表实体/约束双跑当前 TS vs native | 状态/DOF/解在容差；差异显式登记 |
| N5 | C ABI/plugin ABI | C11 consumer、struct offset、版本、内存、错误 | 跨编译器/版本正确；未知版本拒绝；无内存错 |
| N6 | ShengMo readiness | API/线程/确定性/coverage | 同 conformance；否则不宣称 on-prem |
| N7 | 构建/provenance | Delivery/package/SBOM/CTest/labels/license profile | 可复现；GPL 不进 imodeljs.node/on-prem；artifact 扫描 |
| N8 | 进程隔离 | worker 进程/监控/重启/性能 | 硬超时/崩溃可恢复；不杀 MS；传输稳定 |
| N9 | solved cache/旧文档 | solver version/cache key/旧文档/求解变更 | 旧文档可读/fail-closed；无 stale 解冒充 current |
| K1 | sketch-loop/kernel 身份 | extractor loop/fragment vs kernel persistent face；symmetric spline/boolean/revolve/split/merge；cubic spline attribution | 跨重建/冷开/undo 唯一或显式 fail-closed；无 area/centroid fallback |
| N10 | solver 并发/队列 | N 并发请求、队列深度、p95、单 owner 串行 | 有明确吞吐/队列预算；无超时雪崩/内存失控 |
| N11 | backend plugin ABI | 独立编译 Slvs DLL；版本/内存/错误/cancel；与公开 C ABI 区分 | 插件可加载；未知 ABI 拒绝；无 C++ ABI 泄漏；ShengMo static 语义一致 |

**Gate S0a**：S1–S4 + N1/N3/N5；**Gate S0b**：S5–S9、K1、N2/N4/N6/N7/N8/N9/
N10/N11。**0b 的 N4 = 枚举契约（59/417 matrix + 47/152 attribution）；N9 =
temp envelope + 产品读写；N10 = benchtop + per-tenant/fairness；
N8 = prototype + 生产 worker。严格指令 2026-12-01：这些均须在 0b 关闭，不得延后
为 Stage 1 出口。**
凡 Phase 1 必需能力（多输出/rollback/suppression/一次 undo）不得以 “fail-closed”
代替通过；只有歧义/旧数据类可合法 fail-closed。所有 spike 需预先定义
p95/内存阈值、命名 owner 和可复现证据；否则不得冻结 schema/port/ABI。

### 3.3 EDE/BIS Stage 0 证据结果（2026-12，临时 StandaloneDb）

| Spike | 结果 | 关键证据/修正 |
|---|---|---|
| S1 | **PASS（caveat）** | 回调拓扑/一次/优先级确定；并行同对同边被 unique index 拒绝；`status=1` 不阻断，`0x80` 才阻断；fatal/nonfatal 的 reportError 都会 abort save；回调抛异常被吞；cycle 失败后 session 被 poison 直到重开；200/1000 线性基线 |
| S2 | **PASS（decision）/p95 open** | feature-level EDE + JSON metadata 无法任意并行/逐边通知；**port elements（owned by feature）**可精确重建、逐边删除/通知；无 owner 生命周期会产生 orphan；推荐 port/edge elements + L2 权威，EDE 只做 coarse store/notify。成本：200 feature/1,000 逻辑边 ~125ms（feature metadata）vs ~1,149ms（owned ports，985 EDE）；更大规模只做了早期 benchtop 观察，未入 manifest；p95/规模预算未测，不能标性能 PASS |
| S3 | **real-geometry PARTIAL-PASS / product BLOCKED** | temp `L2WriteGate` 5/5（cursor/suppression/config/fault）；**real-geometry addendum（2026-12-01）**：product FeatureService/StandaloneDb 真 sketch+3 extrudes、native BRep volume 5000、6 real FeatureDrives；temp gate 挂 actual product EDE statics：cursor F2/F3 deny → volume 6000 vs normal 7000，raw save 仍 ok 但 stale geometry；suppression 7000→8400→7000，gate-denied suppression ok 但 volume 不变；hidden F3 deny volume 7000 vs 7500；callback throw aborts save；config overlay/cache 在 real params 上工作但 EDE 无论 overlay 都触发 F2/F3。**产品无 pre-EDE L2 planner / fault channel / cursor-suppression policy；deny 不能表达 fail-closed vs explicit recompute；S3 product gate BLOCKED，需 Stage 1 产品代码** |
| S4 | **PASS（本地 + HubMock + real local Hub push；Hub REST lock PASS）；client lock semantics PASS；new-source product default lock path PASS / lease+attribution open** | multi-txn 一组一次 undo/redo，含 EDE indirect writes；空组 no-op；fatal 组失败后第一成员仍一组；`startCreateChangeset` 立即清 undo；HubMock 下 push/changeset 可观察。真实本机 Hub：briefcase 6/8 push cs1/cs2/cs3、changeset `creatorId`/link 与 briefcase `ownerId`/link 可解析；**Hub REST lock**：A exclusive=200、B=409 conflict、release=200，shared 两 briefcase 可共存。**client lock harness（2026-12-01）**：删除新下载 briefcase 的 `NoLocking` 局部值（值 `false` 仍无效）→ `BriefcaseDb.locks.isServerBased=true`；LE.0–LE.8 PASS（exclusive 获取、第二 briefcase 409/`LockOwnedByAnotherBriefcase`、release、shared 共存/升级冲突、`checkExclusiveLock` 门、最终 Hub 空）。**new-source real-stack e2e（2026-12-01）**：默认 baseline 不再写 NoLocking；下载 briefcase 无该行、`ServerBasedLocks`；exclusive/第二 briefcase conflict/release、Hub `GET /locks` 全 PASS；old-path decoy 复现缺陷；`productDefaultPathPass=true`。**lease/TTL 不在 Hub API；`userCreated`/human-vs-service 未建立**。 |
| S5 | **PASS（local rebase + HubMock + real local Hub core/EDE indirect pull/push）；client-lock semantics PASS；new-source product default lock path PASS / lease+attribution open** | 保护序列 `pullMergeReverseLocalChanges(false)` → `applyChangeset(next,fastForward=false)` → `rebaser.resume()`：干净 pull 图/值精确一致、无 EDE 回调；重复 id 跳过；冲突 rebase 后 L2 必须重算 derived state。**真实本机 iModelHub**：briefcase 6/7/8/9；cs1 index1、cs2 index2、cs3 index3；B real pull 逐次得到 A=10→20→30，2 edges，cache 0→31/32；**EDE indirect write over Hub PASS**（A=30, B=31, C=32；2 callbacks/2 writes；B pull 后缓存 0→31/32）；重复 pull no-op。**Lock**：Hub REST exclusive A=200、B=409 conflict、release 200，shared 可共存；新下载 briefcase 均带 `NoLocking=true`；删除该局部值后 `ServerBasedLocks`，LE.0–LE.8 PASS；**new-source e2e（2026-12-01）product default lock path PASS**；lease/TTL 不在 Hub API；`userCreated`/演员字段缺失。测试 iModel 未删除（HITL）。 |
| S6 | **PASS（read-only + temp 7 入口 gate 6/6）/product gate absent；inventory complete** | read-only 门 + temp `checkWrite/gated` 覆盖 7 个 element/relationship/import 入口；params=999/1.0.2/legacy/downgrade 在 native 前拒绝且零变更；合法 1.0.1/2 允许。**产品 inventory（只读，34 顶层入口）已完成**：产品 schema/FeatureProps/FeatureOp 目前**无持久 `paramsVersion/schemaVersion`**；FeatureRpc `ensureInitialized`/preview 在版本判断前 import/init/push；direct edit 绕过 FeatureService；pull/push/importTo/cache/model API 均无产品版本门。详见 [`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`](./S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md)；**不能声称产品入口已封** |
| S7 | **real-geometry PASS / product BLOCKED** | 持久 historyPos/端口/实例/Part/Body/Config/fault 原型可读；insert-at-cursor/delete/reorder/rollback/Final 可应用层实现；**real-geometry addendum**：真实 orderKey + FeatureDrives；EDE input callback order `[F2,X,F3]` vs history `[X,F2,F3]`（divergence=true）；native EDE 接受 forward-but-acyclic edge，self/true cycle 在 save 以 propagation failure 拒绝；app precheck 从真实图检测全部违规；temp planner prefix cursor1=`[S1,F1]` vs all。**产品无 op-boundary cycle/forward precheck、无 cursor/Final、EDE 不消费 orderKey；S7 product gate BLOCKED，需 Stage 1 产品代码** |
| S8 | **real-geometry PARTIAL-PASS / product BLOCKED** | 单树 + `LubanConfigOverlay/Value` 持久化原型；**real-geometry addendum**：config A/B from real params（14/28）、cache key 分离/hit、inactive-config write denied、active write allowed；但 real EDE 对单参数编辑仍触发 F2/F3，**schema/params/FeatureDrives 无 config container/config id**；overlay 仅 temp sidecar。**S8 product gate BLOCKED，需 Stage 1 产品代码**；删除 feature 的 overlay cleanup policy 仍 open |
| S9 | **PASS（S10 持久化原型）/Owner+ARB approved plan A 2026-12-01** | `LubanStage0` 1.0.0 临时 schema（S10 是标签，不是新增 Gate）：Feature/owned Port/PortDrivesPort EDE/Part/Body/FeatureInstance/ConfigOverlay/fault；4 feature/10 port/5 EDE 精确重建；重复 port edge 拒绝；PAT#0/skipped/mirror 与 seed 顺序；删除 pattern 级联实例/端口；Part/Body 级联；fault/repair/release-blocked 与 undo/redo；旧 fixture 只读。**Owner 2026-12-01 以 ARB 身份批准方案 A**：语义对象/所有权/级联，config cleanup A1（级联+audit），Part 字段按 U3 收窄；最终 BIS 基类/几何映射留 schema ADR/Stage 1A；temp schema 不冻结/不提升；**BIS 映射/schema freeze 仍 open** |
| K1 | **CONDITIONAL PASS（design）/Owner+ARB approved plan A（fail-closed/out-of-full）** | W4 12/12；10 额外形状/26 regions → 25 unique + 1 主签名碰撞（wave-f 对称 spline）；extractor fragment+方向签名跨冷开/undo/redo 稳定；当前 DTO 无 regionId/signature、entity/constraint 无 stableId、`requireSketchRegions` 只查 index 边界；kernel FaceId 持久但 split 继承/boolean multi-hit/相邻 region 合并/同一 ID 可换面，无 loop-ID；wave-f lobe 0 挤出 op8 status 65542；cubic BSpline `closestPoint` attribution 漏匹配（sampling 为 0）。Owner 2026-11-30 批准方案 A，2026-12-01 以 ARB 身份批准：FC-A..G fail-closed，对称/多交叉 spline/cubic/wave-f out-of-full，M5 后置；**full 范围不得宣称** |

**结论**：EDE/BIS 的 remediation 已把 S5（本地 rebase+幂等 + HubMock outer pull）、
S6（read-only + temp 写/import 门）、S7/S8/S9（历史/config/fault 持久化原型）、
S3（temp L2 门控）推进到可复现证据；S2 端口模型确认 port/edge elements + L2 权威。
但这仍是 **temp-only prototype**：真实本机 Hub core pull/push+changeset 归因已测，
client lock semantics 已在 lock-enabled copy 通过（LE.0–LE.8），但产品默认
NoLocking/lease API/生产 OAuth/网络仍 UNKNOWN；L2 gate 已在真实 product
FeatureService/native BRep 上验证部分语义（cursor/suppression/config/cycle），
但产品无 pre-EDE planner seam，deny 可导致 ok+stale geometry；cycle 仅 app
precheck，产品 op boundary 未接；S6 inventory 已完成但产品无持久 paramsVersion/
产品 gate；
冲突 rebase 后 L2 必须
重算；S9 语义方向已获 Owner+ARB 批准，但最终 BIS 映射/schema 未冻结；config
删除 cleanup policy 未定，**schema/port/ABI 均不得冻结**。加上 K1（ARB 已批准
fail-closed/out-of-full，M5 后置）、
N7/GPL stop-ship（N6 已转未来 backend）、N8 生产/N9 产品集成均为 0b 未关项（严格指令不得延后），
Stage 0 仍非全绿，Stage 1 不得启动；N4 枚举契约已关闭。

**K1 细化结论（temp-only）**：
- 常见类可工作：持久化 `regionId` + 主 fragment/方向签名，在冷开/undo/redo 及面积
  翻转、尺寸/弦移动、hole 拓扑不变时稳定；W4 12/12 重放命中；10 额外形状 26
  regions 中 25 唯一。
- 不可工作类：wave-f 对称 spline 两个 lobe 主签名同为
  `O{circle21|+, spline31|-}`，无仅依赖 source/direction 的规范函数可区分；小扰动
  还会翻转 secondary/tertiary，必须 fail-closed；wave-f lobe 0 在当前 kernel op8
  Sweep 返回 65542，根本没有 face identity。
- 当前契约缺口：`SketchRegionDto` 无 regionId/signature，entity/constraint 无
  stableId，`requireSketchRegions` 仅 index 边界；cubic BSpline 的 `closestPoint`
  attribution 会漏掉 spline（sampling 命中距离 0，closestPoint 4.24/4.27）。
- 分层决策：extractor 拥有 sketch loop/region 身份，kernel 拥有 B-rep face/edge；
  kernel ID 不是 sketch region ID；`TopologyRef` 需 0/>1 cardinality fail-closed。
- 若 owner/ARB 要求 Phase 1A 稳定选择对称/多交叉 spline，K1 判 **FAIL/NO-GO**，
  必须另立 M5 持久 loop/face/region 服务；否则 ARB 签字把该类排除出 “full”，K1
  才能 CONDITIONAL PASS。当前无 ARB 签字，Gate 状态不变。

**证据清单（仓外受控证据库 `stage0-20261201`）**：`STAGE0B-EVIDENCE-MANIFEST.txt`
SHA-256 `b8dde77fe83347e36f232ec4c726d7d2e4b4c23b7c02efc40b773ea91fc17013`
（sidecar `.sha256` 一致）；Node v24.20.0、core-backend 5.14.0-dev.17、native
5.14.16；`s5b.js`/`s6b.js`/`s10_persistence.js`/`s2_decision.js` 均 exit 0。
该清单原件生成于临时工作区，已复制到仓外受控证据库并复核 SHA-256；它不是产品
schema/发布证据，Stage 0 退出证据仍须 owner/ARB 确认。
S5 HubMock addendum：`STAGE0B-EVIDENCE-MANIFEST-V2.txt`（同受控库）
SHA-256 `726444ebadc3e25026803083de745f859176a17278390278ca6415d1e3304adb`；
旧 4 结果与旧 manifest SHA 未变。**HubMock 不是生产 iModelHub**：真实网络/OAuth/
token/lock 服务、`userCreated` 归因、schema-over-hub 仍未测。
S3/S6 addendum V3：`STAGE0B-EVIDENCE-MANIFEST-V3.txt`（同受控库）
SHA-256 `87640f6b92105cbf3863284720b7e19af594ff60bfa6c4dc998934ee074db5c6`
（sidecar 一致）；temp `s3g_l2gate.js` 5/5 + `s6w_writegate.js` 6/6 PASS；
V1/V2 manifest、旧四份结果未改写。

**K1 证据清单（仓外受控证据库 `stage0-20261201`）**：`K1-EVIDENCE-MANIFEST.json`
SHA-256 `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
20 个 artifact 哈希全部复核一致，0 mismatch；K1/S9 决策已由 owner 以 ARB 身份
批准（2026-12-01），但证据未冻结，无产品/私有仓改动。
清单仅记录 harness/JSON/log，不包含可发布 source 或私有仓路径。

**Native 证据清单（仓外受控证据库 `stage0-20261201`，native 批次）**：
`STAGE0B-EVIDENCE-MANIFEST.json`
v2 SHA-256 `7e2f26d2a6606b69cc79fc05a2a4c8ce1ed0f81c4b5c100325b55498657c1689`
（sidecar `aacfb38ff58e849038816d756c96c5addc37bb2097b629b301c71a40ed7e52a2`；
v1 `d1426ba9...` 保留审计对照）。记录 40 个 workspace 文件 + 11 个只读外部输入、
命令/退出码/工具链（CMake 4.1.2、MSVC 19.44、clang-cl 19.1.5、Node 20/22/24、
SolveSpace 3.2 `2879a02d`），`productReposModified=false`。v2 已对账：N10
limit-4 = 4 accepted/8 rejected，limit-2 反压再拒 1，累计 9；max depth 最终 4
（早期 3）；N8 hang 检测最终 176ms（早期 193ms）；N4 为 7 个 TS named kind +
coincident 两种 encoding = 8 mappings。

**N7 artifact/SBOM 证据（仓外受控证据库 `stage0-20261201`）**：`STAGE0B-N7-EVIDENCE-MANIFEST.json`
SHA-256 `e300d08f8dfbfabf9613d4dbcaeace5fa11964a41a02d7ed4b1cdcebc4d1b1f3`
（sidecar `b1743237...709b2`）；35 个 temp 文件 + 11 个只读输入。当前归档
`backend-20261129b` SHA-256 `80659839...` 含 `slvs.node`；无 slvs COPYING/
NOTICE/source offer/SBOM/signature/attestation；SBOM 为 6 组件 CycloneDX 原型；
10/10 gate 期望满足，真实 artifact default/on-prem/SaaS 3/3 FAIL；synthetic
isolated SaaS PASS 仅为策略用例。**不是合规/可发布证据**。

**Real local Hub 证据（仓外受控证据库 `stage0-20261201`）**：`REALHUB-S5-MANIFEST.txt`
SHA-256 `7DD5A9EEDBDFF47FE3EEC87B7BE085117814967D9DBE290A36F3985570AF0953`；
真实 Hub/BackendIModelsAccess + Azurite SAS host/key，无 HubMock；测试 iTwin
`d7af59ae-...`/iModel `b1d45918-...`，briefcase 6/7，cs1 index1/cs2 index2；
download/open/push/pull/duplicate PASS；用户归因仅 briefcaseId，`userCreated`
缺失；lock/conflict、EDE indirect write over Hub、schema upgrade over Hub UNKNOWN。
测试 iModel 未删除（HITL）。

Real-Hub S5C addendum：`REALHUB-S5C-MANIFEST.txt`（同受控库）
SHA-256 `6FF447D254D4A3B23C90DC36DFBEBD4FF242BE3A9B201EE8B1AC0B34AFCB1B9C`；
EDE indirect over Hub、Hub REST exclusive/shared lock、attribution ID/link 证据；
当时 client `BriefcaseDb.locks` 为 NoLocking。

Real-Hub lock-enable addendum（仓外受控证据库 `stage0-20261201`；具体 manifest
与宿主路径不写入公开仓）：删除 disposable briefcase 的 `NoLocking` 局部值（`false` 仍无效）后
`ServerBasedLocks`；LE.0–LE.8 PASS（exclusive/跨 briefcase conflict/shared/
升级/release/`checkExclusiveLock`；Hub GET /locks 同步）；当时产品默认
baseline/checkpoint 仍写 `NoLocking=true`（productDefaultPathPass=false）；该结论
已被后续 **lockmode-e2e `4a66492f...`（productDefaultPathPass=true）**取代，
checkpoint 路径未同等级 e2e。Hub 无 lease/TTL；attribution 因 429 未重查，
prior `userCreated=false`。

**受控证据存储（2026-12-01）**：EDE v1/v2/v3、native v2、K1、N7（initial +
remediation）、real-Hub（S5 + S5C + lockgate + lockenable）、N4 full、N4
attribution、S3/S7/S8 realgeom、lockmode-e2e 共 15 份 manifest 已复制到 repo 外
local controlled store `stage0-20261201`，SHA-256 与 temp 原件一致；N4 full SHA-256
`1f7841fedb30f9a712cbdc4debf3a344abafd46409df7100c3967707e733f48a`
（matrix-only，fullPass=false）；N4 attribution SHA-256
`e950e4546e026aae2729f684e9faa408d5c19dd48842a61fd97e78a49644b9bf`
（fullSemanticEquivalence=true，scope: enumerated）；real-Hub lock-enable
SHA-256 `01143a52e273007e48b9a21e7a6a11cb8b137e52e83cbe6b02e6e4b2759edd2b`
（clientLockPass=true，scope: disposable copy；当时 productDefaultPathPass=false，现由 lockmode-e2e 取代）；
S3/S7/S8 realgeom SHA-256
`984a0607e2c0c014b25134f75058458d6f55f6583fff11bf4a02e7122ce2afbe`
（real-geometry PARTIAL/PASS；strict product gates S3/S7/S8 BLOCKED）；
lockmode-e2e SHA-256
`4a66492f0413aa3de0a59a1f36e67539dba2e0f5476ca5a8aa7e61f08aeb1166`
（productDefaultPathPass=true；new-source baseline→download→ServerBasedLocks→
exclusive/conflict/release 全 PASS；old-path decoy 复现缺陷）；
store 内 `INDEX.json` 记录 15 项 SHA-256 与 temp 源逐项一致；长期外部存储/
owner 策略仍 open。

### 3.4 原生求解器 Stage 0 证据结果（2026-12，临时 native harness）

| Spike | 结果 | 关键证据/修正 |
|---|---|---|
| N1 | **PASS** | C ABI core DLL + 动态/静态链接 NAPI + 插件加载；Node 20/22/24 共 30/30；同进程两份 core 会各自起 owner thread，必须 canonical 单份；N-API cleanup 钩子 join 线程会崩，需进程级 atexit/显式 shutdown |
| N2 | **FAIL（in-process）** | 33 个 fuzz/abort 探针 22 个 abort（0xC0000409），17/19 constraint-kind 错引用 abort，无 hang；`Platform::FatalError`→abort、global `SK`、无 cancel/deadline；合法输入 p95 17.6µs（1 点）/3.11ms（500 点）/5.78ms（1000 点）/9.60ms（2000 点）；**进程隔离 N8 为 Slvs 必需** |
| N3 | **PASS（prototype）** | async owner thread/NAPI Promise 非阻塞；但当前 `ensureSketchSolved` 在 EditTxn 内、getSketch/EDE 同步；必须两阶段 solve-before-txn + EDE 只消费预计算 solved cache；回归 24/24 |
| N4 | **PASS（枚举契约：solve matrix + failure attribution）** | **59 fixtures/417 checks（5/5 entity kinds、19/19 constraint kinds，max abs 3.33e-16）+ 47 conflict/redundant cases/152 checks（28 conflict/18 redundant/1 control，19/19 kinds covered；16/19 有非空自身 failed ID，fixed 无方程、offset/slotWidth 为内部方程且 TS/native 同为空，max abs 3.93e-16）**；status/DOF/failed IDs/redundant/defined geometry 全一致；N4 attribution manifest `fullSemanticEquivalence=true`（scope: enumerated suite）。**根因**：libslvs 以 `(handle << 16)` 打包 constraint handle，`hEquation::isFromConstraint()` 过滤 bit30/31，**handle ≥ 0x4000 不可见**；旧 native runner 用 100000/950000/800000，故 `failed[]` 为空。改为 TS 等价 user 1..n、aux 8192、internal n+1 后修复；duplicate failed handle 按 TS 保留。TS oracle 经 packaged `slvs.node`，native runner 直接 libslvs；修复后一致，证明映射/传输语义等价，不是独立 solver 多样性。未证：arbitrary geometry/numeric fuzz、tangent arc-line conflict、产品集成；无 live Onshape oracle |
| N5 | **PASS** | 公开 C ABI MSVC/clang-cl 98/98（回归）；struct 尺寸固定；版本/未知 kind/内存/错误/取消 fail-closed；插件 C ABI 独立 |
| N6 | **FUTURE / NOT STARTED（owner 2026-12-01）** | ShengMo 尚未开始研发；当前产品直接使用 SolveSpace 源码，未来自研替换。无 API/ABI/线程/确定性/5×19/许可/构建/conformance/on-prem 证据；当前姿态只能是 **SolveSpace SaaS-only**，on-prem/default 禁止。N6 不再是当前 Stage 1 入口的证据包，转为未来 backend milestone；N7/GPL/legal 仍为当前 release 门禁 |
| N7 | **工程 prototype PASS / real artifact FAIL（stop-ship）/legal open** | N7 remediation pack：synthetic gate **17/17**（profiles/isolation/notices/source offer/SBOM/license scan/artifact scan/signature/attestation/provenance），**当前真实 artifact default/on-prem/SaaS 3/3 FAIL**（13 failed checks/profile）：`slvs.node` embedded with NAPI marker、no slvs COPYING/NOTICE/source offer/SBOM/signature/attestation；backend license null、101 missing package licenses、ACIS NOASSERTION、2 GPL text hits (ICU/OpenOffice); provenance lacks sourceCommit/buildId/profile binding。Legal/Release L1–L8 decisions still open. synthetic PASS is gate mechanics only |
| N8 | **PASS（prototype）/生产 UNKNOWN** | Node-worker 隔离：spawn 43ms、IPC p95 1ms、abort/hang 可恢复；heartbeat watchdog hang 检测 **176ms**（早期 run 193ms）、115ms crash、restart backoff 50/100/200ms；生产 heartbeat 必须来自 native control thread（JS 循环会被同步 solve 饿死），并需 Job Object/typed IPC/重启限流/断路 |
| N9 | **PASS（temp envelope）/BLOCKED（产品集成）** | envelope key：`paramsHash/paramsVersion/solverId/solverVersion/schemaVersion/tolerance/seed/revision`；41/41：命中不调用 solver、冷载命中、solver 切换 miss、legacy 强制重解、未知高版本 fail-close、冲突不暴露 current geometry、stale diag 拒绝；产品仍把 solved 坐标存于 sketch `params`，无版本/hash，`getSketch` 可能 fresh diag + persisted geometry → 必须迁移 |
| N10 | **PASS（benchtop，有界）** | 22/22 JS + 98/98 C：limit 4 时 **4 accepted / 8 `queue-full` rejected**；后续 limit 2 反压再拒 1，累计 rejected 9；最终 run max depth **4**（早期 run 3）；queued 40ms deadline ~46ms 触发且无 partial，长请求继续；~10.8 req/s（80ms solve）不变；进程级全局限制、无 in-flight hard timeout；per-tenant/fairness/queue-age/product 未证 |
| N11 | **PASS** | 公开 C ABI 与 backend plugin C ABI 已分离；插件 create/info/solve/cancel/free/destroy；未知 ABI 2 拒绝；internal C++ 不能作为独立 DLL ABI（已修正）；回归 22/22 |

**结论**：原生方向进一步成立：**N4 的枚举契约 PASS（59-fixture/417-check solve
matrix + 47-case/152-check conflict/redundant attribution，含 failed IDs）**，
N9 temp envelope、N10 有界队列均 PASS，N1/N3/N5/N11 回归通过；但 **Stage 0 仍未
通过**：N2 要求进程隔离，N7 仍未证（N6 已转未来 backend；当前 SolveSpace），
N9 未集成产品读/写路径，N10 仍是进程级全局限制；Stage 1 不得启动。

**Stage 0/Stage 1 口径（严格指令 2026-12-01）**：N4 的枚举契约（59+47）已关闭，
但 **arbitrary geometry/numeric fuzz、independent-solver parity、产品集成不在
N4 契约内，不得宣称**；N9 产品读写迁移、N10 per-tenant/fairness、N8 生产
worker 仍属 0b 未关项，不得延后为 Stage 1 出口。N7/GPL（N6 已转未来 backend）、
K1/S9 已批准的 schema/BIS mapping/freeze、S6 产品 gate（已实现并经真栈 E2E
scoped；提交/签字未关）、L2 gate 产品/真实几何集成未关，Stage 1 仍 NO-GO；真实 Hub 产品默认 lock 路径/lease 语义/生产
OAuth 不得以 G1 residual 延后，也不得宣称生产锁/多用户语义（client lock
semantics 已在 disposable copy 通过）。

### 3.5 Stage 0 未通过项与 remediation backlog

| 项 | 当前状态 | 关闭条件/下一步 |
|---|---|---|
| S5 pull/apply | **PASS（local rebase+HubMock+real local Hub core pull/push）；new-source product default lock path PASS；lease+attribution open** | 真实测试 iModel `b1d45918-...` initialized；briefcase 6/7 download+open（readonly=false）；cs1 index1 push、B pull（A=10/2 edges/cacheAfter=10）、重复 pull no-op；cs2 index2 push/pull（A=20/cachePrime=10）；Hub changeset 归因 briefcase6。**LE.0–LE.8**：删除 `NoLocking` 局部值后 `ServerBasedLocks`，exclusive/conflict/shared/升级/release/`checkExclusiveLock` PASS；**new-source e2e（2026-12-01）product default lock path PASS**；lease API 不存在、`userCreated`/human-vs-service 未建立；测试 iModel 未删除。冲突 rebase 后必须 L2 全量重算 derived state；产品层必须 reverse local、`rebaser.resume()`、id/index/parent guard；raw `applyChangeset` 不得暴露为可重试产品路径 |
| S6 版本门 | **PASS（temp 7 入口 + 产品 gate + 真实栈 E2E v1/v2 scoped）** | read-only + temp 7 入口 gate 已过；产品 schema 1.0.2 + 34 入口 gate + TOCTOU core 钩子已接线；真实栈 v1 47/47 拒绝且零写 + 前端 2/2，v2 93/93（真实 changeset inbound/positive push/hostile 状态/ACL enforce）；local-sink + `finalizeSession` abandon-before-close；**OPEN：`DOC_VERSION_MISMATCH` inbound 已由 R13 本地版本预检可达（unit/HubMock；真实栈 fixture 未跑）、测试/harness 提交、ARB/schema freeze**；Stage 1 见 S6 inventory 文档 |
| S9 instance/Part/fault | **PASS（temp BIS prototype）；Owner+ARB approved semantics；BIS mapping/freeze open** | `LubanStage0` 1.0.0 原型覆盖 Feature/owned Port/PortDrivesPort/Part/Body/FeatureInstance/ConfigOverlay/fault；删除级联、实例 skip/mirror、fault/repair/release-blocked、undo/redo 均过；语义对象/所有权/cleanup A1 已批准；最终 BIS 基类/几何映射/Part metadata 与 D1、config 删除 cleanup 仍需 schema ADR/ARB |
| K1 region identity | **CONDITIONAL PASS（design）/Owner+ARB approved plan A** | Owner 2026-11-30 批准、2026-12-01 以 ARB 身份批准 extractor `regionId` + fragment/方向签名 + 精确 resolver + FC-A..G；对称/多交叉 spline、cubic/wave-f out-of-full，M5 后置；25/26 唯一；kernel ID 仅 B-rep 且有 0/>1 guard；**full spline 不得宣称；schema/port freeze 仍 open** |
| S1 caveat | **PASS with fault caveat** | EDE callback exception swallowed/cycle poison：L2 必须把 propagation failure 视为 session-fatal；fault/repair 状态在 EDE 之上持久化 |
| S2 port model | **PASS（决定）** | port/edge elements + feature ownership；feature-level metadata 不作 canonical；schema freeze 前做 S2 follow-up |
| S3/S4 | **S3 real-geometry PARTIAL-PASS/product BLOCKED；S4 本地+HubMock+real local Hub push PASS；new-source product default lock path PASS；lease+attribution open** | S3 temp gate 5/5 + **real geometry**（真 sketch/extrude、native BRep volume 5000、6 FeatureDrives）：cursor deny F2/F3 → volume 6000 vs normal 7000、save ok 但 stale；suppression 7000→8400→7000，gate-denied ok 但 volume 不变；hidden deny volume 7000 vs 7500；callback throw aborts save；config overlay 在 real params 上工作但 EDE 无 config 状态。**产品无 pre-EDE L2 planner/fault channel；deny 可致 ok+stale；S3 product gate BLOCKED**。S4 真实 Hub push/changeset/归因已观察；**LE.0–LE.8**：删除 `NoLocking` 局部值后 `ServerBasedLocks`，exclusive/conflict/shared/升级/release/`checkExclusiveLock` 全部 PASS；**new-source e2e（2026-12-01）product default lock path PASS**（baseline→download→ServerBasedLocks→exclusive/conflict/release；old-path decoy 复现缺陷）；**Hub 无 lease/TTL，`userCreated`/human-vs-service 未建立；checkpoint 路径未同等级 e2e**；产品必须 forward-revert/new-version |
| S7/S8 | **real-geometry PARTIAL/PASS；product BLOCKED** | 持久 history/port/instance/config/fault schema、config-aware cache、cursor/config gate 已有 temp 证据；**real geometry**：真实 orderKey/FeatureDrives；EDE input order `[F2,X,F3]` vs history `[X,F2,F3]`；native 接受 forward-acyclic edge，self/cycle 在 save 失败；app precheck 从真实图检测；config overlay 在 real params 上工作但 EDE 无 config 状态；**FeatureGraphPrecheck 已接线 FeatureService（current/projected before warm/txn；deny 零写；22 files/314 tests）**，但 **cursor/Final/config container/EDE plan-aware/body writeback 未做**。仍需 owner/ARB 复核最终类映射、config 删除 cleanup policy、产品化 migration/fixture；S7/S8 product gates BLOCKED |
| N2/N8 | **N2 FAIL / N8 PASS prototype，生产 UNKNOWN** | Slvs 必须进程隔离；生产 native worker/watchdog/Job Object/typed IPC/heartbeat native control thread/restart limits/circuit breaker；in-process hard timeout 不承诺 |
| N4 parity | **PASS（枚举契约：matrix + attribution）** | 59 fixtures/417 checks（5/5、19/19，max 3.33e-16）+ 47 conflict/redundant cases/152 checks（19/19 kinds covered；16/19 非空自身 failed ID；fixed/offset/slotWidth 非适用/内部方程，TS 同空；max 3.93e-16）；status/DOF/failed IDs/redundant/defined geometry 全一致；**handle ≥0x4000 被 libslvs equation 编码过滤是旧 runner 的根因，已按 TS handle 布局修复**；manifest `e950e454...` `fullSemanticEquivalence=true`（scope: enumerated）。未证 arbitrary geometry/numeric fuzz、tangent arc-line conflict、独立 solver、产品集成；差异登记；不得用 stub 冒充 |
| N6 ShengMo | **FUTURE / NOT STARTED（owner 2026-12-01）** | ShengMo 尚未研发；当前 SolveSpace 源码；未来自研替换。无 API/ABI/线程/确定性/5×19/许可/构建/conformance/on-prem 证据；当前仅 SolveSpace SaaS-only，on-prem/default 禁止；N6 不再是当前 Stage 1 入口，转未来 backend milestone；N7/GPL/legal 仍为 release 门禁 |
| N7 build/provenance | **prototype PASS / real artifact FAIL（stop-ship）/legal open** | canonical checkout、Windows native CI、SBOM/license scanner、artifact scan、PartFile 多模块、GPL plugin 不进 Delivery root；X-09/X-12；当前 archive 含 `slvs.node`、无 slvs notice/source offer/SBOM/signature/attestation，profile gate 3/3 FAIL；需 Legal/Release 处置 |
| N9 solved cache | **temp envelope PASS / 产品 BLOCKED** | key=`paramsHash/paramsVersion/solverId/version/schema/tolerance/seed/revision`；旧文档 fail-closed/重解；diagnostics 与 consumed geometry 同代；产品仍把 solved 坐标存 params，读/写路径迁移未做 |
| N10 queue | **benchtop PASS / 产品 UNKNOWN** | 有界 admission/backpressure/queued deadline 已有原型；仍进程级全局限制、无 in-flight hard timeout；需 per-tenant/fairness/queue-age/product 集成 |
| N11 plugin ABI | **PASS** | C plugin ABI 已证；ShengMo static 只共享语义 conformance；GPL/legal/artifact 仍待 |

**Stage 0a**：S1–S4/N1/N3/N5 有证据，但有 S1 fault caveat、S3 real-geometry
PARTIAL-PASS 而产品 pre-EDE planner/cycle op precheck BLOCKED、S4 real local Hub
push PASS（**new-source product default lock path PASS；lease/TTL 不存在，
attribution 未建立；必须关闭**）。
**Stage 0b**：S5 local rebase + HubMock + real local Hub core/EDE indirect pull/push
PASS（briefcase 6/7/8/9, cs1/cs2/cs3, duplicate；Hub REST lock PASS；new-source
product default lock path PASS；lease/attribution open）、
S6 read-only + temp 7 入口写/import PASS（inventory 已完成，但产品无持久版本字段/
产品 gate 未实现）、S3/S7/S8 real-geometry PARTIAL/PASS（**FeatureGraphPrecheck
已接线，deny 零写**；cursor/config container/Final/EDE plan-aware/body writeback
BLOCKED）、S8/S9 temp
prototype PASS；native N4 枚举契约（59+47，failed-ID 根因已修）/N9 temp
envelope/N10 benchtop 队列/N8 prototype 已过；N4 arbitrary geometry/independent
solver/产品集成仍不宣称。

**Owner strict directive 2026-12-01：不允许跳过/延后/开发-only/G1 residual 例外。**
Stage 0b 必须关闭：K1/S9 已批准后的 schema/BIS 映射/schema freeze；N7/GPL
全部（N6 已转未来 backend；当前 SolveSpace SaaS-only）；S6 产品 gate；L2 产品
集成；真实 Hub lease 语义、`userCreated` 归因、生产 OAuth；S3/S7/S8 产品
pre-EDE L2/config/cursor/cycle
集成（real geometry 已测，product seams BLOCKED）；N8 生产、
N9-N10 产品不得以
“Stage 1 出口”为由跳过 0b Gate。
**Stage 1 NO-GO；不得冻结 schema/port/ABI。**

**Owner D26（2026-12-02）环境范围**：Stage 1 目标环境为**本地 + 局域网**；
生产云/公网、registry/K8s 集群/多架构、生产 OAuth/OIDC、远程 CI、签名 SBOM/
attestation、生产 cgroup/seccomp 证明 **不作为 Stage 1 入口证据**，转未来发布
里程碑（不冻结、不宣称）。本地/LAN 仍须关闭：本地 Hub/MS/web 全栈、会话隔离、
ACL、单写租约、人工/服务审计归因、checkpoint 回读、备份/恢复；N7/GPL 是否
构成 distribution 由 Legal 判定。该范围不放宽 schema/BIS/config/cursor/N9/N10
等架构门禁。**本地/LAN 隔离栈证据（2026-12-02）**：55 PASS/0 FAIL/3 UNKNOWN
（LAN IP/容器视角、双用户 ACL/PEP、per-session 隔离、单写租约冲突与交接、
checkpoint 回读、在线备份 + 隔离恢复 PASS；第二物理机、checkpoint REST
download、deny audit 为 UNKNOWN）。

**结构性冲突与 owner 裁决（2026-12-01）**：S3/S7/S8 产品 pre-EDE L2/
config/cursor/cycle 集成（real geometry 已测，product seams 未接）、S6 product
gate、N8 production、N9/N10 product、baseline/checkpoint NoLocking fix 均需
产品代码；而同一条严格指令禁止 Stage 1 前写产品代码。**Owner 已裁决执行方案 A：
授权 0b 内 gate-only 产品实现（AIRR/ADR/回滚/失败判据），不做功能广度、不发布、
不云部署、不 on-prem/default；Stage 1 仍须其余门禁关闭。**

**N6/ShengMo owner 澄清（2026-12-01）**：ShengMo 尚未开始研发；当前产品直接使用
SolveSpace 源码，ShengMo 为未来自研替换。当前姿态只能是 **SolveSpace SaaS-only**，
on-prem/default 继续禁止；N6 不再是当前 Stage 1 入口的证据包，转为未来 backend
milestone（切换前须 API/ABI/线程/确定性/5×19/许可/构建/conformance 证据）。
N7/GPL/legal 仍是当前 release 门禁，不能因 N6 后置而豁免。

**Gate-only implementation 启动（2026-12-01）**：首片 **NoLocking 修复**已在
私有 backend 落地（baseline 默认 `server`：删除 NoLocking 行；checkpoint 默认
`preserve`，不再强制写 true；`none` 仅显式测试模式）。webhook-agent 129/129、
checkpoint-worker 243/243 通过，typecheck 通过；**native temp check**：server
mode 生成的 baseline 无 NoLocking 行，none mode 写 `NoLocking=true`
（`stage0-20261201/lockmode-native-check.json`；script SHA `2E6ED102...`）；
**real-stack e2e（2026-12-01）PASS**：new-source baseline→download→无
NoLocking→`ServerBasedLocks`→exclusive/conflict/release→Hub locks 空；
old-path decoy 复现缺陷；`productDefaultPathPass=true`（manifest `4a66492f...`）。
checkpoint 路径尚未做同等级 e2e，lease/attribution 仍 open；**未提交**。
S6 `DocumentVersionGate` 纯策略核（19/19）；**schema 1.0.2 + document version
store + 显式迁移 + 写入口接线**已实现。当前新文档写 init 生成版本记录；
1.0.0/1.0.1 旧库写 init fail-closed，只读打开不升级；迁移需显式
`migrateDocumentVersion`。版本门接线 FeatureRpc apply/preview、FeatureService
apply/group/preview/rename/reparameterize、PartStudioRegistry、
DirectEditWriteGate、push。**pull pre-apply 只读探测已实现**：目标 changeset
只读副本 → `probeDocumentVersion` → 纯 gate；HubMock legacy/missing/higher/
unknown/invalid 拒绝，本地 B 索引/版本记录/挂起事务不变；no-op pull 不下发。
**push merge-pull 入站预探测已实现**（IPC + auto-push sink，稳定码日志）。
**TOCTOU 已关闭**：vendored itwinjs-core `pullAndApplyChangesets` 新增
`beforeApplyChangesets` 异步门（下载完成、任何本地事务反转/native apply 之前），
core 传入已固定的 target；产品钩子只把该 target 与预探测放行的 target 比对，
不等即 fail-closed（无二次下载、不破坏 changeset 缓存）。变更登记
`docs/ITWINJS_CORE_MODIFICATIONS.md` §0.1，`rush build --to @itwin/core-backend`
重建；真 HubMock 用例证明预探测被绕过/过期时 core 钩子仍拒绝且 B 零 apply。
S6 负例矩阵覆盖 7 产品入口 × 5 状态，并补齐 **#13 createAssembly、#7
saveChanges 汇聚点、#25 SolidModeling 逐方法、#22 读路径零写、#5 rename
负例**；createAssembly 已加强制单写租约 + **`doc.write` ACL/PEP**
（`luban-ipc.createAssembly`，enforce 下 deny/unavailable/缺失身份 fail-closed
且零写；默认 off 不变）；**后续闭合**：#4/#5/#17/#18/#19 all-state 真实 DB；#25 18/18
方法；#10 undo/redo 七入口；#11 legacy rw open 不升级；#20 auto-push
稳定码；#21 migration 目标/源门；#23 cache changeset guard+epoch；前端五类
DOC_VERSION 拒绝可见/零变更，auto-push 终态不重试。**真实栈 E2E（2026-12-02，
隔离 compose `s6-doc-version-canary`）PASS（scoped）**：legacy 1.0.1 后端
**47/47**（FeatureOp apply/preview/group、PartStudio create/rename/delete、
direct-edit transform/boolean、saveChanges、pushChanges、createAssembly、
undo/redo 均稳定 `DOC_VERSION_LEGACY_WRITE_BLOCKED`；briefcase 文件 SHA、Hub
head、txn、只读 DB 快照零变更）；current 1.0.2 控制组 apply/preview/save/tree
正向；前端 Playwright **2/2**（稳定码可见、树/列表不变、autosave idle、Hub
head 不变、无 console error）；live release 栈 before/after 容器快照一致。
**v2（2026-12-02）93/93**：harness 用 product export/upload 路径在隔离 Hub
生成真实 changeset；benign inbound 应用（index 1→2）、positive push
（index 3→4、parentId 正确）、legacy inbound 拒绝、missing/higher/unknown/
invalid 精确状态拒绝（`DOC_VERSION_MISSING`/`UNSUPPORTED`/`INVALID`），25 项
零写断言通过；createAssembly ACL enforce 真栈：admin 允许、非成员 403
`AuthorizationDenied` 零写、Editor 撤权后拒绝、default-off 不变。
local-sink 策略已单源化到 `closeIModel`/重开前关闭/`finalizeSession`
（abandon-before-close，6/6 真实 StandaloneDb 测试；Hub push 为结构性未测）。
**`DOC_VERSION_MISMATCH` inbound 已由服务端本地版本预检可达（R13；
unit/unit/HubMock + 真实栈 88/88 PASS）；ARB/schema freeze 未签**。D27 已
授权 gate-only 提交；第一批已提交（public `a72bb2e…` / private `2d740b5…`），
第二批 config/N10/N9-01/02 已提交（public `339d7824` / private `f9a097e`），
第三批已提交（public `aab9b2bba1` / private `154a777`），第四批已提交（public `1affe65267` / private `448092c`）。
证据：controlled store `refresh-20261202/stage0b-realstack-e2e-v2-20261202.json`
与 `config-realhub-20261202.json`（v1 保留；INDEX 72/72，SHA-256
`7A383414…CF09`）。
全 suite **288 files/3337 passed/1 expected fail/24 skipped**（含 10 个
Windows 上跳过的 Linux-only containment tests 及其余环境条件 skip）、tsc 0 错。
L2 **FeatureGraphPrecheck** 已接线；**plan-scoped 执行首切片已落地**：
`FeaturePlan` 纯核 17/17、`executeFeaturePlan` + EDE plan guard 10/10、接入
`updateParams`/`setFeatureSuppressed`/`updateSketchConstraint` 7/7；计划节点按
history 排序、计划↔执行集合/顺序校验、体在 `txn.end` 前从计划终端写回、预期
EDE 回调跳过、意外回调记录违规（不做 post-commit session-fatal）。
**insert/delete/reorder 投影门已前移**到 `ensureWarm` 之前；冷缓存 deny 测试
证明 `ensureWarm`/`rebuildAll` 零调用（修复前 insert 拒绝会触发重建写）。
**cursor/Final 会话级首切片已落地**（内部 API：feature-id cursor/Final 哨兵、
显示树前缀、cursor 期间全部写/preview/group/rename/reparam 拒绝且零写/零
txn/零 warm/零缓存；视图仅影响树，物理几何保持 Final）。**OPEN：config
container、其余 op 迁移、edit/preview-at-cursor、RPC/持久化、config-scoped
cache、EDE 意外回调 session-fatal 策略**。
N9 solved-cache 已接入产品：独立 `LubanSolvedCache` schema 1.0.0、sync store、
read overlay + certification、`getSketchAsync`、sync 读路径不再求解、PIERCE
事务内求解已移除；`ensureSketchSolved` 不再 txn 内求解。**Owner D25 改为全
路径预认证、不接受 params 回退**（ADR-G2-10）；认证核心/闭包收集/seed 与
全写/preview/rebuild/group 预检已实现；**strict readers 已翻转**：同步读
overlay+envelope miss 抛 `SKETCH_SOLVE_NOT_CERTIFIED`（missing/in-txn），
params/投影回退与 fallback trace 已删除，源码扫描门禁通过。**post-op
body/projection 预测已实现**：事务前 shadow 求值 dirty 源链 → predicted body
entries + effective sketch params → `bodyEntriesOverride` 认证 externalRefs/
PIERCE 草图；updateParams/updateSketchConstraint/updateSketch/updateVariables
的 PIERCE/边/面投影消费按新几何成功（无 in-txn solve）。**仍 fail-closed**：
直接源 suppress、delete/reorder order-flip/undo-redo 改体、被编辑草图本身即
引用草图、多源 body/多目标/booleanBodies、无预测 1-BRep、冷缓存上游缺失。
**EDE guard 已覆盖所有写 op 的 save**（save 前全量预求值、体终端显式写回、
预期回调跳过、意外回调记录且绝不求值）。**rebuild 两阶段已实现**：Phase A
事务外认证+shadow 求值收集状态/体终端，Phase B 单事务写状态/体、guard 下零
特征求值（PIERCE 冷重建 solver 调用均在无事务期，几何与一阶段一致）。**group 累积预检、pull/import neutral EDE guard、stale-certification
TOCTOU 已实现**（group 累积 shadow 认证；pull/import apply 零求值并失效；
preflight 前后 txn/changeset 校验失败即零写）。**预测/实算一致性 guard 已实现**（提交前对每个 predicted body 比对
source/terminal/规范化 entries 哈希，偏差即 `SKETCH_SOLVE_PRECERT_PREDICTION_
MISMATCH` 零写）。**group 成员提交逐个预测/实算比对、缓存原子发布、跨 scope ready real-cache
终端、group 回滚误撤修复已实现**。**后续闭合**：group `updateVariables`/
suppress-with-body 显式永久限制（`GROUP_UNSUPPORTED`，任何成员预计算前拒绝，
零 solver/零写；无草图 `updateVariables` 不再死锁）；group 预检微窗口加强
（epoch + 成员提交前 changeset/txn 连续性，外部 txn 注入即 `PRECERT_STALE`
零写）；pull/push/import neutral guard 对 FeatureService、direct-edit、IPC
`saveChanges` 与 editor lifecycle 写入口闭合（external window 内 FeatureService
写/预览/rename/reparam/write-init 拒绝，warm 冷重建 defer；`DirectEditWriteGate`
在命令体前以 `PRECERT_STALE` 拒绝 transform/boolean/subentity；
`AppFunctionIpcHandler.saveChanges` 在版本门/保存前拒绝；`N9EditorAppHandler`
拒绝活动命令 txn 的 `saveChanges`/`endEdits`）；undo/redo 七个 IPC 入口
（含 UndoTool/RedoTool/UndoAll async 变体）稳定拒绝零写；`closeIModel` 保持
可关闭但窗口内 abandon-before-close（绝不保存 pending 编辑）；cross-scope 源
无 ready cache 改为显式 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail-closed
（重建前零 solver/零写，不再静默跳过）；第二条写管道
`LubanIpcHandler.createAssembly` 与 editor `startCommand` 的 `requestFinish`
override 已纳入窗口守卫（未知 override fail-closed；基类 abandon-only 放行）；
跨 briefcase memo 审计无泄漏。**OPEN：group 单成员 apply 内 txn 交错仅部分可检、
其他 native/in-process finish 路径、读路径瞬态独占（owner/ARB 政策）、
cross-scope 多源 body 仍 warn-and-skip、read-miss 持久化（owner 未决）**。
N8 worker 栈 **18 文件/334 tests（src/sketch + src/solver）**：typed protocol、
tenant queue、真实 `slvs.node` child adapter、worker slvs 模式、ready 超时、
心跳 watchdog、pool、重启/backoff、租户配置、disconnect/SIGTERM 自停、ready
identity 握手、pool failed 后 backoff 重建、白名单诊断；产品 SolverClient/
Runtime/读路径 overlay 已接，生产默认 worker、无 in-process 回退。**N8 原生
（Windows）**：`job_object.node` create/assign/close + `KILL_ON_JOB_CLOSE`，
父进程 fork 后立即 assign，handle 关闭→子进程退出（真 child 12/12；win32 生产
`required` fail-closed；非 Windows 稳定 unsupported）；`solveWithSlvsAsync`
把 solve 放到 libuv 线程，JS 循环在求解期间存活，solve-phase 心跳携带
jobId/dispatchToken/elapsed，host 有界 liveness watchdog（
`SOLVER_WORKER_SOLVE_HEARTBEAT_TIMEOUT`，无首 tick 不误杀）；取消为抢占式
（host 终止 worker/Job Object/进程组并 fail-closed；协作式仅保留 direct protocol
兼容）；admitted-job dispatch token 防跨租户/旧 worker 响应误投。**N8 原生
（Linux，Docker 实测）**：
`job_object.node` 进程组 create/assign/close（`getpgid` leader 校验，close
SIGKILL 组）、child `PR_SET_PDEATHSIG(SIGKILL)` + parent-PID 校验、required
fail-closed；Linux-only 真实测试 10/10（含 parent-crash/grandchild/hard-timeout），
缺 addon 的 CI 硬断言失败；Windows sketch+solver 360 pass/10 skip。**N8 安全/发布后续闭合**：cgroup v2 opt-in 配额 + cgroup.kill 子树 + required fail-closed（普通 Docker delegation UNKNOWN；production systemd/K8s 未配）；pidfd 固定 leader + start-time fallback；binding file-content SHA-256 attestation；securityCapabilities probe；Linux 完整 slvs/job_object 构建、Windows 产物 provenance、Linux 原生镜像、完整 TS 运行时镜像（health + 真实 solve/containment）、compose profile + isolated smoke、K8s manifests/Kustomize syntax、runtime-image CI、SOURCE_DATE_EPOCH 两 addon 可复现、SBOM/sign scaffolding（无 keys）。**后续闭合**：pidfd leader/start-time 必需 + pidfd-less fallback 不杀未验证/复用 PGID；**WSL2 Linux Docker 真路径 containment 实跑 PASS**（changed/unknown starttime close-skip、pidfd:false group kill、PDEATHSIG、hard timeout、cgroup required fail-closed、seccomp 拒绝 pidfd 时 fallback/required 行为；15/1、14/2、15/1 tests）；binding file-content SHA-256 attestation（worker hash + host expected hash，opt-in）。**OPEN：cgroup delegation/生产配置（systemd/K8s）、parent-crash 无 cgroup 时孙进程、生产 seccomp/LSM policy proof、memory/runtime attestation、remote CI/registry/signing keys/SBOM actual、cluster apply、multi-arch、container geometry parity、native 线程内挂起仅 hard timeout 兜底、WSL2 非生产 host、tenant fail-closed**。。
createAssembly 已加单写租约 + `doc.write` ACL/PEP（enforce 下 fail-closed，
默认 off）；真实 Hub ACL enforce e2e PASS（v2：admin 允许、非成员 403 零写、
Editor 撤权后拒绝）。
**Owner 决策 D25（2026-12-01）**：S3 cursor/Final 采用**会话级、内部 API 先行**
（不落库、不冻结 RPC）；N9 同步求值采用**全路径预认证**（不接受未认证 miss 的
params 回退，接受大重构）；N10 solver 租户键**要求 Hub tenantId，缺失
fail-closed**（不 fallback）；N8 **现在投入原生实现**（Windows Job
Object/kill-on-job-close、native 求解中实时心跳/取消，须如实报告可行性）。
不宣称 S4/S5/S6/S3/S7/S8/N8/N9/N10 已关闭。

### 3.6 N6/N7 供应链/许可审计（stop-ship）

- **当前公开取用的 MS 产物包含 `slvs.node`（GPL-3.0-only）**，且产物内没有
  GPL COPYING/VENDOR/source offer/第三方 notices；公开 provenance 也记录该文件。
  这与“libslvs 仅纯 SaaS、on-prem/客户端红线”的政策不一致。工程不能自行判断
  法律结论；这是 **Release/Legal stop-ship**，不是“以后 SBOM 再说”。
- `check-release-hygiene --mode ci` 当前仍失败：shipped artifact 1.85.0 vs 公开源
  1.86.0；该产物不能作为发布证据。
- 无文件型 SBOM；release manifest 只 hash 文件，不解析 SPDX/CycloneDX，不做
  license allow/deny；`provenance.public.json` 只有 `slvs` 路径/hash，无 backend/
  ABI/profile/GPL 标记。
- **N6 ShengMo：FUTURE / NOT STARTED（owner 2026-12-01）**。尚未研发；当前
  直接使用 SolveSpace 源码，未来自研替换。无 API/ABI/线程/确定性/覆盖/许可/
  构建/conformance 证据；当前仅 **SolveSpace SaaS-only**，on-prem/default
  禁止；N6 不再是当前 Stage 1 入口，转未来 backend milestone（切换前须完整
  evidence pack）。
- **N7：工程 prototype PASS / real artifact FAIL（stop-ship）/legal open**。
  remediation pack：synthetic gate **17/17**（profiles/isolation/notices/source
  offer/SBOM/license scan/artifact scan/signature/attestation/provenance）；
  当前真实 artifact default/on-prem/SaaS **3/3 FAIL**（13 failed checks/profile）：
  `slvs.node` embedded with NAPI marker、无 slvs COPYING/NOTICE/source offer/
  SBOM/signature/attestation；backend license null、101 missing package licenses、
  ACIS NOASSERTION、2 GPL text hits（ICU/OpenOffice）；provenance 缺 sourceCommit/
  buildId/profile binding。**Legal/Release L1–L8 未签**：GPL source offer、SPDX
  policy、101 licenses、ICU/OpenOffice、on-prem exclusion、signing/attestation、
  existing-artifact disposition、final release approval。synthetic PASS 只证 gate
  机制，不是产物合规。Pack manifest SHA `36b0ab93...2ac31a`；temp-only。
  仍缺 canonical manifest、Windows native CI（X-09）、多 checkout 清理（X-12）、
  官方 SBOM schema 验证、多模块 PartFile/package。
- **工程已做**：artifact inventory、逐文件 SHA、SBOM/gate 负例、canonical manifest
  草案、N7 CMake/CI 设计方向；**不能**自行关闭 U12/D23/X-08/X-09/X-12 或发布。
- **当前应对**：公开/on-prem 产物必须移除或隔离 GPL；在 compliant backend/
  legal opinion 前，`slvs.node` 不能作为工业发布证据；已发布 artifact 需 Legal/
  Release 追溯处置。

**结论**：Stage 0b 的 N7/GPL 是当前 owner/legal/release gate；N6 已按 owner
澄清转为未来 backend milestone，当前仅 SolveSpace SaaS-only。N7/GPL/legal
关闭前，Stage 0 不能通过，不能发布，不能宣称 on-prem/工业级。

### 3.7 独立红队复核与处置（2026-11-30）

独立只读复核发现并已处置：

| 级别 | 问题 | 处置 |
|---|---|---|
| Critical | Part Number/Revision/state 违反 D1 冲突规则 | ROUTE §2.2/§2.3/S9 移除 PN/revision/state；只保留 name/material/appearance/body identity；U3 未关前不测 |
| Critical | TARGET/FEATURE 仍写“可选进程隔离/硬 cancel·timeout” | 改为 **Slvs 强制进程隔离**；仅 queued cancel + soft deadline；硬超时由 worker kill；N8 生产 worker 仍 open |
| Critical | Slvs 仍在 core 内以 C++ backend 链接 | Slvs 改为独立 GPL C-ABI plugin；core 只保留 stub/ShengMo static；C ABI/plugin ABI 分离 |
| Critical | “拓扑调度/treeIndex 只显示”残留 | TARGET/FEATURE/SKETCH 统一为 history-ordered 执行；依赖边只做校验/cycle/dirty |
| High | TARGET RegionRef 混淆 sketch 与 kernel 身份 | TARGET 改为 extractor 拥有 region、kernel 拥有 B-rep；TopologyRef 0/>1 guard；FC-A..G |
| High | TARGET schema 缺 Part/Instance/Config/fault | 7.1 增补 LubanPart/FeatureInstance/ConfigOverlay/Value/fault/feature-set；config cleanup policy |
| High | “失败零变更”掩盖 fault | 区分命令校验零写 vs rebuild 持久 fault/diagnostic/release blocker；SKETCH 加术语注 |
| High | ShengMo 被写成默认/on-prem | 改为 N6 证据后的 on-prem 候选；未证前不宣称 |
| High | 证据治理不可审计 | EDE/native/K1 三份 manifest 有 path/SHA；证据已转受控存储 `stage0-20261201`；长期存储/owner 策略与 S2 p95 仍 open |
| High | S3/S7/S8 PASS 假设 L2 gate 已存在 | 已补 temp L2 gate 5/5 + real-geometry harness（真 sketch/extrude/native BRep）；产品 pre-EDE L2 seam/cycle op precheck 仍 BLOCKED |
| Medium | Stage 0b/N4/N9/N10 边界歧义 | 当时明确 Stage 0b 用 N4 子集/N9 temp/N10 benchtop；**2026-12-01 更新：N4 枚举契约（59/417 + 47/152）已过；N9/N10 产品集成与 N8 生产仍须 0b 关闭，不得延后** |
| Medium | pull undo 边界只在证据中 | 写入 D20/ADR-G2-08/DoD：pull 后 after incoming；本地 pending reverse/reinstate |
| Medium | S6 只证 read-only gate | 已补 temp 7 入口写/import gate 6/6；产品入口 inventory 仍 open |
| 第二轮 Critical | FEATURE 仍残留“拓扑 DAG 调度/treeIndex 只显示” | 改为 historyPosition/history-ordered 执行；依赖边只做校验/cycle/dirty |
| 第二轮 High | FEATURE RegionRef 仍写 fragment/loop/face 混合 | 改为 extractor regionId+方向签名；kernel loop/face 仅 M5 后选项 |
| 第二轮 High | TARGET/FEATURE/SKETCH 旧 Stage 0–5 阶段图与 0a/0b 不一致 | 统一为 0a/0b/1/2/3/4；0b 明确 N4 solve matrix/N9 temp/N10 benchtop/N8 proto；GPL/legal 入 0b 出口；N4 conflict attribution 后续已关闭 |
| 第二轮 High | FEATURE/TARGET 仍写绳墨 per-context/N-worker | 标为 N6 待证 proposal；未证前按 serialized |

**最终复核（2026-11-30）**：第二轮修正后无遗留 Critical/High；4 项 Medium 已
处置（STAGE 通过证据措辞、FeatureNode 补 warning、SKETCH 持久 loop/face 标为
M5、Stage 1 拆为 1A/1B 并重估 1B）。**S6 产品 inventory 追加**：34 顶层入口
已完成（见 S6 文档）；当时产品 schema/FeatureOp 无持久版本字段、产品 gate 未实现，
不能把 temp 7 入口 gate 当作产品已封（**后续 2026-12-01/02 已实现 schema 1.0.2 +
34 入口 gate + 真实栈 E2E scoped PASS；见 §3.5**）。**N7 追加**：artifact inventory + CycloneDX
SBOM + profile gate 原型 10/10 期望满足，但真实 artifact default/on-prem/SaaS
3/3 FAIL（GPL `slvs.node`、无 notice/source offer/SBOM/signature/attestation）；
Legal/Release 仍未关。**N4 追加（2026-12-01）**：59 fixtures/417 checks + 47
cases/152 checks，5/5、19/19，failed IDs 全一致；根因是 libslvs handle ≥0x4000
被 equation 编码过滤，已修复；manifest `e950e454...` `fullSemanticEquivalence=
true`（scope: enumerated）。arbitrary geometry/independent solver/产品集成不宣称。
**Real-Hub lock 追加（2026-12-01）**：删除 disposable briefcase 的 `NoLocking`
行后 `ServerBasedLocks`，LE.0–LE.8 PASS（exclusive/conflict/shared/升级/release/
`checkExclusiveLock`）；**new-source e2e（2026-12-01）product default path
PASS**：baseline→download→无 NoLocking→ServerBasedLocks→exclusive/conflict/
release；old-path decoy 复现缺陷。checkpoint 路径未同等级 e2e；Hub 无 lease/TTL，
`userCreated`/human-vs-service 未建立；manifests `01143a52...` + `4a66492f...`。
**S3/S7/S8 real-geometry 追加（2026-12-01）**：真实 sketch+3 extrudes、native
BRep volume 5000、6 FeatureDrives；temp gate 挂 actual product EDE statics，
cursor/suppression/hidden/config/cycle 均实测；EDE order ≠ history、native
接受 forward-acyclic、cycle/self 只在 save 失败；产品无 pre-EDE L2/config
container/cursor/Final/op-boundary cycle seam；S3/S7/S8 product gates BLOCKED；
manifest `984a0607...`。**未关闭**：真实 Hub 产品默认 lock 路径/lease 语义/生产环境（client lock
semantics 在 copy 已过；local core pull/push 已过）、S6 产品 gate 实现
（inventory 已完成）、S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle 集成
（real geometry 已测，product seams BLOCKED）、N7/GPL（N6 已转未来 backend）、
S9 最终 schema/BIS mapping、证据受控存储的长期策略、owner/ARB/法务签字。
任何一项都不能用“已修文档”代替证据或签字。

## 4. 修正后的完整开发计划

### 4.1a Stage 0a — 决策与核心语义（当前，无产品代码）

- S0a-01 ADR/AIRR：D17/D19/D11/D20/D21/D23；D15/D18 数据最小集。
  已建 draft：[`ADR-G2-05`](./ADR-G2-05-history-ordered-feature-graph.md)、
  [`ADR-G2-06`](./ADR-G2-06-native-constraint-solver.md)、
  [`ADR-G2-07`](./ADR-G2-07-sketch-region-identity.md)、
  [`ADR-G2-08`](./ADR-G2-08-undo-pull-cache-boundary.md)；均 Proposed，未 ARB 签字。
- S0a-02 Onshape 缺口/验收矩阵：history order、instance/part/body、config、
  derived/variable、fault/repair、undo per tab/user、parts list、region。
- S0a-03 EDE/BIS S1–S4（核心语义/端口 bake-off/rollback 门控/undo/push）。
- S0a-04 原生 solver N1/N3/N5（加载/C ABI/sync-async 选择）。
- S0a-05 端口模型方向决策（bake-off 初判；不得冻结）。
- S0a-06 单一 decision register、单一 stage map、命名 owner/ARB/法务。
- **出口**：S1–S4/N1/N3/N5 有证据或明确 BLOCKED；无产品代码。

### 4.1b Stage 0b — 完整证据与冻结门禁（0a 后，无产品代码）

- S0b-01 EDE/BIS S5–S9：pull/apply、schema/删除、历史有序、config overlay、
  instance/Part/fault。
- S0b-02 K1 sketch-loop/kernel 身份（extractor vs kernel；spline/symmetric/
  boolean/revolve/split/merge；cubic attribution）。
- S0b-03 原生 solver N2/N4/N6/N7/N8/N9/N10/N11（containment/parity/ShengMo/
  build/SBOM/隔离/旧文档/并发/plugin ABI）。
- S0b-04 GPL artifact inventory（当前 `slvs.node` 处置）、legal opinion、
  SBOM/CI/canonical native/X-09/X-12。
- S0b-05 冻结/否决 schema/port/ABI；更新架构/例外/风险；Stage 0 证据评审。
- **出口**：Phase 1 必需能力全部 PASS（歧义/旧数据类可 fail-closed）；命名
  owner/ARB/法务签字；Stage 1 go/no-go。

### 4.2 Stage 1 — 身份/契约 + 图/端口垂直切片 + solver 双跑（仅 0b 后）

> **入口（2026-12-01 owner strict directive）**：**Stage 1A 未启动**。所有
> 0b Gate 项——S1–S9/K1/N1–N11、N7/GPL（N6 已转未来 backend）、真实 Hub 产品默认 lock 路径/lease
> 语义/生产 OAuth/用户归因、schema/port/ABI 冻结、owner/ARB/legal 签字——必须先
> 严格通过；
> **不允许开发-only、延后、跳过或 G1 residual 例外**。K1/S9 的 owner+ARB 方向
> 有效，但不构成入口。
>
> **拆分（历史口径，已被 2026-12-01 严格指令覆盖）**：Stage 1B 中的 N8 生产
> worker、N9/N10 产品集成、规模/故障矩阵须先在 0b 关闭，不得以“Stage 1B
> 另计”延后；N4 枚举契约已关闭。

- S1-01 stableId/RegionRef/TopologyRef/dependency index（真实 extractor；
  **Owner 2026-11-30 批准方案 A**：FC-A..G fail-closed，对称/多交叉 spline/
  cubic/wave-f out-of-full，M5 后置；ARB 2026-12-01 以 owner 身份批准方案 A；
  W4 0 silent retarget）。
- S1-02 manifest 21/21+sketch、paramsVersion、hash/握手、旧 fixture。
- S1-02b S6 产品写入口 inventory + gate：RPC/service/import/push/model/aspect/
  bulk/direct-edit（`EditTools.startCommand` + `DirectEditWriteGate`）逐入口在
  native 写前校验；temp 7 入口 gate 复用；未覆盖入口显式列表。
- S1-03 历史有序 FeatureGraphView（只读）+ 端口模型（S2 决策）。
- S1-04 split 双侧/两 ports/两下游/单 producer；旧单侧不变。
- S1-05 port cache/writeback + legacy `main` + 隐藏 pattern/mirror 边。
- S1-06 C7 接入：split + 两下游=一次 undo；push 边界。
- S1-07 native solver core/stub/Slvs backend/dual-run；SketchSolveClient；
  sync/async 决策；GPL/SBOM/ctest。
- S1-08 旧文档/冷开/失败/负例 harness；200/1000 基线。
- S1-09 Feature instance/part/body lifecycle 契约（至少 split/pattern/mirror/
  boolean/composite 的字段与测试）。
- **1A 出口**：身份/契约、只读图/端口切片、solver 双跑代表子集、一次 undo、
  负例/冷开证据；无 feature breadth。
- **1B 历史口径（严格指令覆盖）**：N8 生产 worker、N9/N10 产品集成、规模/
  故障矩阵须在 0b 关闭；不得以 1A/1B 排期替代；N4 枚举契约已关闭。
- **Stage 2 启动**：0b 全部关闭 + owner/ARB 批准；不得以 1A 替代。

### 4.3 Stage 2 — Part Studio 1A/1B 全链（8–12 周）

- 历史有序图/rollback/insert/delete/reorder/suppress/dynamic/folder。
- 草图矩阵/尺寸/单位/表达式/外部引用/plane/MC/imprint/region。
- 特征 1A/1B 分支；config overlay/derived/variable/part metadata；fault/repair。
- per user/tab undo、sketch session、直改、push；前端树/表单/预览。
- 数据最小集 typed tabs/Workspace/version refs/checkpoint/ACL。
- **出口**：Part Studio 1A/1B 全链编辑/undo/冷开/配置/故障/规模；solver 切换；
  无第二 solver；无假 full。

### 4.4 Stage 3 — 1C 子系统（独立 ADR）

- 曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格；各自 kernel/license/data/
  acceptance；不阻塞 1A/1B；不被“已 native solver”当作实现证据。

### 4.5 Stage 4 — 装配/协同/数据平台

- Assembly occurrence/part/mate/BOM；实时协同/OT/CRDT ADR；branch/merge/
  restore/compare；Release/PDM；HA/DR/多租户。按 G1/G2/G3。

### 4.6 当前执行范围（子代理）

**本轮执行 Stage 0a/0b 的验证任务，不执行 Stage 1 产品代码。**
- 子代理组 A：EDE/BIS S1–S9（临时 harness；S7–S9 新增）。
- 子代理组 B：原生 solver N1–N11（临时 native；N2/N8/N10/N11 不可省略）。
- 子代理组 C：Onshape 缺口矩阵 + D17/D19/D11/D20/D21/D23 ADR/AIRR +
  decision register + Stage 0a/0b stage map。
- 子代理组 D：端口 bake-off/instance/part/config/fault/K1 身份验收用例。
- 所有输出证据包；0a 后进入 0b，0b 通过后由 owner/ARB 评审，再进入 Stage 1。
- **“所有计划任务”在本轮定义为 Stage 0a/0b 全部任务**；Stage 1–4 是后续门禁
  阶段，不能在本轮越权实现。GPL legal、artifact inventory、SBOM/CI/canonical
  native 属于 0b 门禁，不是“以后再说”。

## 5. 验收/DoD

1. 路线：S1–S9/K1/N1–N11 证据；无“EDE=执行器/拓扑=历史”的错误假设。
2. 身份：extractor 拥有 sketch region、kernel 拥有 B-rep；0 silent retarget 或
   显式 FC-A..G；kernel TopologyRef 0/>1 guard；对称/多交叉 spline 已由 ARB
   批准 fail-closed/out-of-full（M5 后置）。
3. 历史：ordered DAG；insert/delete/reorder/rollback/suppress；feature pattern
   按列表顺序；fault/repair。
4. 端口/实例/part：split 两 ports/下游/pattern skip/boolean/composite；Part
   Phase 1 = name/material/appearance/body identity（PN/revision/state 受 U3）。
5. 配置/派生/变量：Phase 1 overlay/身份/pin；旧文档；part metadata 不越 D1。
6. undo：per user/tab/session；operation group；push 边界；pull undo=after incoming；C3/C7。
7. solver：C ABI/core/addon/plugin；owner thread；queued cancel/soft deadline；
   Slvs 强制隔离；GPL/SBOM；parity/conformance；solver version cache。
8. 数据：typed tabs/Workspace/version refs/checkpoint/ACL；Phase 1 不称工业数据。
9. 证据：真栈/StandaloneDb/native ctest/规模；无假 full。

## 6. 风险/待决

| ID | 风险 | 控制 |
|---|---|---|
| R1 | 历史顺序 vs 拓扑实现走偏 | ADR 明确 ordered DAG；S1/S3 |
| R2 | EDE 自动传播写 cursor 外 | L2 planner 权威；EDE 旁路/门控 |
| R3 | 端口模型 schema 单行道 | S2 已选 port/edge elements + ownership；ARB 签字后冻结 |
| R4 | region 对称/多交叉 spline、cubic attribution、wave-f 挤出 | K1 分层 + FC-A..G；ARB 已批准 plan A 排除/out-of-full，M5 后置；修 extractor/kernel |
| R5 | config/instance/part/fault 二次迁移 | Phase 1 数据模型 |
| R6 | undo/push/Agent 语义 | 应用层 group；push 边界 |
| R7 | libslvs abort/无取消 | **Slvs 强制进程隔离 + watchdog**；queued cancel/soft deadline；N2/N8 |
| R8 | GPL 进入产物 | plugin/profile/artifact scan/SBOM/legal |
| R9 | async solver vs EditTxn/EDE | N3 决策；sync 兼容或重构 |
| R10 | semantic parity/ShengMo | N4/N6；不宣称 on-prem |
| R11 | 构建/CI/provenance | X-09/X-12/SBOM；N7 |
| R12 | 功能广度再次优先 | Stage 0a/0b 硬门；owner/ARB |

**待决**：D17/D19/D11/D20/D21/D23/D15/D18；GPL/ACIS 法务；Slvs worker/Job
Object/IPC/心跳生产实现（隔离已定）；真形/绳墨时间线；Phase 1 “工业”口径；
实时协同方案。

**Unknown/Not run**：真实本机 iModelHub 产品默认 lock/lease、`userCreated`
归因、EDE indirect over Hub、schema upgrade（core pull/push 已过；client lock
semantics 在 copy 已过；HubMock 已过）；S6 产品 gate 实现（inventory 已完成；
aspect/bulk/model 行为 UNKNOWN）；S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle
seams（real geometry 已测）；
冲突 rebase 后 L2 重算；K1 kernel
loop/face；N4 arbitrary geometry/independent solver/产品集成（枚举契约与
failed-ID 已过，不宣称其余）；N6 ShengMo future（当前 SolveSpace）；N7 real artifact/
license/CI/signature/attestation；N8 生产 worker/watchdog；N9 产品读写路径迁移；N10 per-tenant/
fairness/产品集成；GPL artifact legal；S9 最终 schema/BIS mapping/freeze；config 删除 cleanup policy。

## 7. 不宣称

- 不宣称路线已验证完成/当前工业级/Onshape 全链/多用户实时/PDM；
- 不宣称 EDE 可作执行器/拓扑顺序可替代历史顺序；
- 不宣称 native solver 已可发布/ShengMo 可用/GPL 已合规；
- 不宣称 HubMock/本地 rebase 等于生产 iModelHub；不宣称 S6 temp 7 入口 gate
  等于所有产品写/import/RPC 入口已封；
- 不宣称 S3/S7/S8 产品级 L2 写门控已实现（real-geometry harness 已测，但仅
  temp instrumentation；product seams BLOCKED）；不宣称 K1 full 范围或全 spline
  有身份（ARB 已批准 plan A）；
- 不勾 G0/G1/G2/G3；当前 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；
- 本文不是 ADR 冻结/实现授权；Stage 0 之后仍需 owner/ARB 评审。

## 8. 参考

- 四份审计（本会话）：代码迁移、Onshape 需求、EDE/BIS、原生 solver；
- `docs/architecture/INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md`
- `docs/architecture/INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`
- `docs/architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md`
- `docs/architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md`
- [`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`](./S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md)
- [`STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md`](./STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md)
- [`STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md`](./STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md)
- [`STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md`](./STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md)
- `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md`
- `ADR-G2-02`/`ADR-G2-04`、[`ADR-G2-05`](./ADR-G2-05-history-ordered-feature-graph.md)、
  [`ADR-G2-06`](./ADR-G2-06-native-constraint-solver.md)、
  [`ADR-G2-07`](./ADR-G2-07-sketch-region-identity.md)、
  [`ADR-G2-08`](./ADR-G2-08-undo-pull-cache-boundary.md)、C1–C4、D1、W4 findings
- imodel-native 只读审计（PSBRepGeometry/BRepCore/JsInterop/CMake；不复制私有证据）
