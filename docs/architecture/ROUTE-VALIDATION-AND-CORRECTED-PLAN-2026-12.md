# 技术路线验证与修正后的完整开发计划（2026-12）

> 状态：**Route Validation + Corrected Plan；只读/验证结论，不是 Gate、不是 ADR 冻结、不是实现授权。**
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
N10/N11。**0b 的 N4 = 代表子集、N9 = temp envelope、N10 = benchtop 队列、
N8 = prototype；全 5×19、产品读写、生产 worker、per-tenant 是 Stage 1 出口。**
凡 Phase 1 必需能力（多输出/rollback/suppression/一次 undo）不得以 “fail-closed”
代替通过；只有歧义/旧数据类可合法 fail-closed。所有 spike 需预先定义
p95/内存阈值、命名 owner 和可复现证据；否则不得冻结 schema/port/ABI。

### 3.3 EDE/BIS Stage 0 证据结果（2026-12，临时 StandaloneDb）

| Spike | 结果 | 关键证据/修正 |
|---|---|---|
| S1 | **PASS（caveat）** | 回调拓扑/一次/优先级确定；并行同对同边被 unique index 拒绝；`status=1` 不阻断，`0x80` 才阻断；fatal/nonfatal 的 reportError 都会 abort save；回调抛异常被吞；cycle 失败后 session 被 poison 直到重开；200/1000 线性基线 |
| S2 | **PASS（decision）/p95 open** | feature-level EDE + JSON metadata 无法任意并行/逐边通知；**port elements（owned by feature）**可精确重建、逐边删除/通知；无 owner 生命周期会产生 orphan；推荐 port/edge elements + L2 权威，EDE 只做 coarse store/notify。成本：200 feature/1,000 逻辑边 ~125ms（feature metadata）vs ~1,149ms（owned ports，985 EDE）；更大规模只做了早期 benchtop 观察，未入 manifest；p95/规模预算未测，不能标性能 PASS |
| S3 | **PASS（temp in-memory gate 5/5）/product open** | temp `L2WriteGate`：cursor 3 callback 中 allow=1/denyCursor=2，C/D 值与 op 不变；callback 异常 fault=callback-exception、无半写、后续写入被拒；cycle save 失败、事务内 allow 被 abandon，afterCycle=0；suppressed/hidden allow=0、下游 fail-closed；inactive config 写 active 被拒 2 次、cache key 隔离。仍是 **val/op 代理，不是真实几何**；suppression 下游 fail-closed 而非 L2 recompute；cycle 只在 save 检测、未预检；产品级未集成 |
| S4 | **PASS（本地 + HubMock + real local Hub push/attribution；Hub REST lock PASS）/client lock UNKNOWN** | multi-txn 一组一次 undo/redo，含 EDE indirect writes；空组 no-op；fatal 组失败后第一成员仍一组；`startCreateChangeset` 立即清 undo；HubMock 下 push/changeset 可观察。真实本机 Hub：briefcase 6/8 push cs1/cs2/cs3、changeset `creatorId`/link 与 briefcase `ownerId`/link 可解析；**Hub REST lock**：A exclusive=200、B=409 conflict、release=200，shared 两 briefcase 可共存；但 `BriefcaseDb.locks` 在测试 iModel 为 NoLocking，**client lock/lease/跨 push UNKNOWN**；`userCreated` 缺失，human vs service 未建立。 |
| S5 | **PASS（local rebase + HubMock + real local Hub core/EDE indirect pull/push）/client-lock UNKNOWN** | 保护序列 `pullMergeReverseLocalChanges(false)` → `applyChangeset(next,fastForward=false)` → `rebaser.resume()`：干净 pull 图/值精确一致、无 EDE 回调；重复 id 跳过；冲突 rebase 后 L2 必须重算 derived state。**真实本机 iModelHub**：briefcase 6/7/8/9；cs1 index1、cs2 index2、cs3 index3；B real pull 逐次得到 A=10→20→30，2 edges，cache 0→31/32；**EDE indirect write over Hub PASS**（A=30, B=31, C=32；2 callbacks/2 writes；B pull 后缓存 0→31/32）；重复 pull no-op。**Lock**：Hub REST exclusive A=200、B=409 conflict、release 200，shared 可共存；但测试 iModel `BriefcaseDb.locks` 为 NoLocking，client lock/lease 语义仍 UNKNOWN。**Attribution**：changeset `creatorId`/link、briefcase `ownerId`/link 可解析 HTTP 200；`userCreated`/actor 字段缺失，service account vs human 未建立。测试 iModel 未删除（HITL）。 |
| S6 | **PASS（read-only + temp 7 入口 gate 6/6）/product gate absent；inventory complete** | read-only 门 + temp `checkWrite/gated` 覆盖 7 个 element/relationship/import 入口；params=999/1.0.2/legacy/downgrade 在 native 前拒绝且零变更；合法 1.0.1/2 允许。**产品 inventory（只读，34 顶层入口）已完成**：产品 schema/FeatureProps/FeatureOp 目前**无持久 `paramsVersion/schemaVersion`**；FeatureRpc `ensureInitialized`/preview 在版本判断前 import/init/push；direct edit 绕过 FeatureService；pull/push/importTo/cache/model API 均无产品版本门。详见 [`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`](./S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md)；**不能声称产品入口已封** |
| S7 | **PASS（prototype + temp cursor gate）/product open** | 持久 historyPos/端口/实例/Part/Body/Config/fault 原型可读；insert-at-cursor/delete/reorder/rollback/Final 可应用层实现；app validator 拒绝 forward/self edge；temp cursor gate 已阻断 cursor 外 EDE 写；产品化/真实几何/cycle 预检仍 open |
| S8 | **PASS（prototype + temp config gate）/product open** | 单树 + `LubanConfigOverlay/Value` 持久化：2 config/4 value 下树/端口/实例/边不变；config-aware cache key；temp gate 拒 inactive config 写 active、cache 不串；删除 ConfigB 级联 value；删除 feature 会留 overlay 引用，cleanup policy 未定；未产品化 |
| S9 | **PASS（S10 持久化原型）/Owner approved plan A/ARB pending** | `LubanStage0` 1.0.0 临时 schema（S10 是标签，不是新增 Gate）：Feature/owned Port/PortDrivesPort EDE/Part/Body/FeatureInstance/ConfigOverlay/fault；4 feature/10 port/5 EDE 精确重建；重复 port edge 拒绝；PAT#0/skipped/mirror 与 seed 顺序；删除 pattern 级联实例/端口；Part/Body 级联；fault/repair/release-blocked 与 undo/redo；旧 fixture 只读。**Owner 2026-12-01 批准方案 A**：语义对象/所有权/级联，config cleanup A1（级联+audit），Part 字段按 U3 收窄；最终 BIS 基类/几何映射留 schema ADR/Stage 1A；temp schema 不冻结/不提升；**ARB 仍 pending** |
| K1 | **CONDITIONAL PASS（design）/Owner approved plan A（fail-closed/out-of-full）/ARB pending** | W4 12/12；10 额外形状/26 regions → 25 unique + 1 主签名碰撞（wave-f 对称 spline）；extractor fragment+方向签名跨冷开/undo/redo 稳定；当前 DTO 无 regionId/signature、entity/constraint 无 stableId、`requireSketchRegions` 只查 index 边界；kernel FaceId 持久但 split 继承/boolean multi-hit/相邻 region 合并/同一 ID 可换面，无 loop-ID；wave-f lobe 0 挤出 op8 status 65542；cubic BSpline `closestPoint` attribution 漏匹配（sampling 为 0）。Owner 2026-11-30 批准方案 A：FC-A..G fail-closed，对称/多交叉 spline/cubic/wave-f out-of-full，M5 后置；**ARB 签字仍 pending**，full 范围不得宣称 |

**结论**：EDE/BIS 的 remediation 已把 S5（本地 rebase+幂等 + HubMock outer pull）、
S6（read-only + temp 写/import 门）、S7/S8/S9（历史/config/fault 持久化原型）、
S3（temp L2 门控）推进到可复现证据；S2 端口模型确认 port/edge elements + L2 权威。
但这仍是 **temp-only prototype**：真实本机 Hub core pull/push+changeset 归因已测，
但 lock/lease/生产 OAuth/网络仍 UNKNOWN；L2 gate 是
in-memory val/op 代理、未接真实几何/产品，suppression 下游 fail-closed 而非显式
recompute，cycle 未预检；S6 inventory 已完成但产品无持久 paramsVersion/产品 gate；
冲突 rebase 后 L2 必须
重算；S9 schema 未获 ARB/owner 复核；config 删除 cleanup policy 未定，**schema/
port/ABI 均不得冻结**。加上 K1（对称/多交叉 spline 需 ARB 决定 fail-closed 或 M5）、
N6/N7/GPL stop-ship、N4 全契约/N8 生产/N9 产品集成归属 Stage 1，Stage 0 仍非全绿，
Stage 1 不得启动。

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

**证据清单（temp-only）**：`%TEMP%\p1-stage0-ede\run\STAGE0B-EVIDENCE-MANIFEST.txt`
SHA-256 `b8dde77fe83347e36f232ec4c726d7d2e4b4c23b7c02efc40b773ea91fc17013`
（sidecar `.sha256` 一致）；Node v24.20.0、core-backend 5.14.0-dev.17、native
5.14.16；`s5b.js`/`s6b.js`/`s10_persistence.js`/`s2_decision.js` 均 exit 0。
该清单是临时工作区审计副本，不是产品 schema/发布证据；若要作为 Stage 0 退出证据，
需由 owner 指定受控证据存储后复制并复核，不能仅依赖 `%TEMP%` 留存。
S5 HubMock addendum：`%TEMP%\p1-stage0-ede\run\STAGE0B-EVIDENCE-MANIFEST-V2.txt`
SHA-256 `726444ebadc3e25026803083de745f859176a17278390278ca6415d1e3304adb`；
旧 4 结果与旧 manifest SHA 未变。**HubMock 不是生产 iModelHub**：真实网络/OAuth/
token/lock 服务、`userCreated` 归因、schema-over-hub 仍未测。
S3/S6 addendum V3：`%TEMP%\p1-stage0-ede\run\STAGE0B-EVIDENCE-MANIFEST-V3.txt`
SHA-256 `87640f6b92105cbf3863284720b7e19af594ff60bfa6c4dc998934ee074db5c6`
（sidecar 一致）；temp `s3g_l2gate.js` 5/5 + `s6w_writegate.js` 6/6 PASS；
V1/V2 manifest、旧四份结果未改写。

**K1 证据清单（temp-only）**：`%TEMP%\p1-w4-id\K1-EVIDENCE-MANIFEST.json`
SHA-256 `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
20 个 artifact 哈希全部复核一致，0 mismatch；ARB 未签字，无产品/私有仓改动。
清单仅记录 temp harness/JSON/log，不包含可发布 source 或私有仓路径。

**Native 证据清单（temp-only）**：`%TEMP%\p1-stage0-native\stage0b\STAGE0B-EVIDENCE-MANIFEST.json`
v2 SHA-256 `7e2f26d2a6606b69cc79fc05a2a4c8ce1ed0f81c4b5c100325b55498657c1689`
（sidecar `aacfb38ff58e849038816d756c96c5addc37bb2097b629b301c71a40ed7e52a2`；
v1 `d1426ba9...` 保留审计对照）。记录 40 个 workspace 文件 + 11 个只读外部输入、
命令/退出码/工具链（CMake 4.1.2、MSVC 19.44、clang-cl 19.1.5、Node 20/22/24、
SolveSpace 3.2 `2879a02d`），`productReposModified=false`。v2 已对账：N10
limit-4 = 4 accepted/8 rejected，limit-2 反压再拒 1，累计 9；max depth 最终 4
（早期 3）；N8 hang 检测最终 176ms（早期 193ms）；N4 为 7 个 TS named kind +
coincident 两种 encoding = 8 mappings。

**N7 artifact/SBOM 证据（temp-only）**：`%TEMP%\p1-stage0-native\stage0b\n7\STAGE0B-N7-EVIDENCE-MANIFEST.json`
SHA-256 `e300d08f8dfbfabf9613d4dbcaeace5fa11964a41a02d7ed4b1cdcebc4d1b1f3`
（sidecar `b1743237...709b2`）；35 个 temp 文件 + 11 个只读输入。当前归档
`backend-20261129b` SHA-256 `80659839...` 含 `slvs.node`；无 slvs COPYING/
NOTICE/source offer/SBOM/signature/attestation；SBOM 为 6 组件 CycloneDX 原型；
10/10 gate 期望满足，真实 artifact default/on-prem/SaaS 3/3 FAIL；synthetic
isolated SaaS PASS 仅为策略用例。**不是合规/可发布证据**。

**Real local Hub 证据（temp-only）**：`%TEMP%\p1-stage0-ede\realhub\REALHUB-S5-MANIFEST.txt`
SHA-256 `7DD5A9EEDBDFF47FE3EEC87B7BE085117814967D9DBE290A36F3985570AF0953`；
真实 Hub/BackendIModelsAccess + Azurite SAS host/key，无 HubMock；测试 iTwin
`d7af59ae-...`/iModel `b1d45918-...`，briefcase 6/7，cs1 index1/cs2 index2；
download/open/push/pull/duplicate PASS；用户归因仅 briefcaseId，`userCreated`
缺失；lock/conflict、EDE indirect write over Hub、schema upgrade over Hub UNKNOWN。
测试 iModel 未删除（HITL）。

Real-Hub S5C addendum：`%TEMP%\p1-stage0-ede\realhub\REALHUB-S5C-MANIFEST.txt`
SHA-256 `6FF447D254D4A3B23C90DC36DFBEBD4FF242BE3A9B201EE8B1AC0B34AFCB1B9C`；
EDE indirect over Hub、Hub REST exclusive/shared lock、attribution ID/link 证据；
client `BriefcaseDb.locks` NoLocking UNKNOWN。

**受控证据存储（2026-12-01）**：EDE v1/v2/v3、native v2、K1、N7、real-Hub
（S5 + S5C）共 8 份 manifest 已复制到 repo 外 local controlled store
`stage0-20261201`，SHA-256 与 temp 原件一致；长期外部存储/owner 策略仍 open。

### 3.4 原生求解器 Stage 0 证据结果（2026-12，临时 native harness）

| Spike | 结果 | 关键证据/修正 |
|---|---|---|
| N1 | **PASS** | C ABI core DLL + 动态/静态链接 NAPI + 插件加载；Node 20/22/24 共 30/30；同进程两份 core 会各自起 owner thread，必须 canonical 单份；N-API cleanup 钩子 join 线程会崩，需进程级 atexit/显式 shutdown |
| N2 | **FAIL（in-process）** | 33 个 fuzz/abort 探针 22 个 abort（0xC0000409），17/19 constraint-kind 错引用 abort，无 hang；`Platform::FatalError`→abort、global `SK`、无 cancel/deadline；合法输入 p95 17.6µs（1 点）/3.11ms（500 点）/5.78ms（1000 点）/9.60ms（2000 点）；**进程隔离 N8 为 Slvs 必需** |
| N3 | **PASS（prototype）** | async owner thread/NAPI Promise 非阻塞；但当前 `ensureSketchSolved` 在 EditTxn 内、getSketch/EDE 同步；必须两阶段 solve-before-txn + EDE 只消费预计算 solved cache；回归 24/24 |
| N4 | **PASS（代表子集）/BLOCKED（全契约）** | native libslvs runner vs 公开 TS oracle：12 fixtures/43 checks，status/DOF/failed/redundant/geometry 全一致，max abs 0（tol 1e-6），跨重复运行确定；覆盖 point/line/circle/arc + 7 个 TS 命名约束 kind（coincident 的 point-point/point-circle 计为 2 个 mapping，共 8 mappings）+ tangent/arc 合成；两者同用 libslvs，证明映射/DOF/失败归因，不是独立求解器多样性。未证：全 5 实体/19 约束、spline、point-line/arc coincident、arc/spline tangent、完整 normalization、packaged `SlvsBackend` C/plugin 边界 |
| N5 | **PASS** | 公开 C ABI MSVC/clang-cl 98/98（回归）；struct 尺寸固定；版本/未知 kind/内存/错误/取消 fail-closed；插件 C ABI 独立 |
| N6 | **UNKNOWN** | ShengMo 无公开 API/线程/确定性/覆盖/许可/构建证据；不得宣称 on-prem/default |
| N7 | **工程 prototype PASS / real artifact FAIL（stop-ship）/legal open** | temp inventory + CycloneDX SBOM 原型 + profile gate：10/10 期望满足；**当前真实 artifact default/on-prem/SaaS 3/3 FAIL**（含 `slvs.node`、无 slvs COPYING/NOTICE/source offer/SBOM/signature/attestation；backend license NOASSERTION；422 package.json 中 101 个缺 license；2 个 GPL 文本命中需 Legal）；synthetic isolated SaaS PASS 仅为策略用例。无签名/attestation/真实 CI/官方 schema 验证；X-09/X-12 未关；插件不能进 Delivery root |
| N8 | **PASS（prototype）/生产 UNKNOWN** | Node-worker 隔离：spawn 43ms、IPC p95 1ms、abort/hang 可恢复；heartbeat watchdog hang 检测 **176ms**（早期 run 193ms）、115ms crash、restart backoff 50/100/200ms；生产 heartbeat 必须来自 native control thread（JS 循环会被同步 solve 饿死），并需 Job Object/typed IPC/重启限流/断路 |
| N9 | **PASS（temp envelope）/BLOCKED（产品集成）** | envelope key：`paramsHash/paramsVersion/solverId/solverVersion/schemaVersion/tolerance/seed/revision`；41/41：命中不调用 solver、冷载命中、solver 切换 miss、legacy 强制重解、未知高版本 fail-close、冲突不暴露 current geometry、stale diag 拒绝；产品仍把 solved 坐标存于 sketch `params`，无版本/hash，`getSketch` 可能 fresh diag + persisted geometry → 必须迁移 |
| N10 | **PASS（benchtop，有界）** | 22/22 JS + 98/98 C：limit 4 时 **4 accepted / 8 `queue-full` rejected**；后续 limit 2 反压再拒 1，累计 rejected 9；最终 run max depth **4**（早期 run 3）；queued 40ms deadline ~46ms 触发且无 partial，长请求继续；~10.8 req/s（80ms solve）不变；进程级全局限制、无 in-flight hard timeout；per-tenant/fairness/queue-age/product 未证 |
| N11 | **PASS** | 公开 C ABI 与 backend plugin C ABI 已分离；插件 create/info/solve/cancel/free/destroy；未知 ABI 2 拒绝；internal C++ 不能作为独立 DLL ABI（已修正）；回归 22/22 |

**结论**：原生方向进一步成立：N4 代表子集、N9 temp envelope、N10 有界队列均 PASS，
N1/N3/N5/N11 回归通过；但 **Stage 0 仍未通过**。N2 要求进程隔离，N6/N7 仍未证，
N9 未集成产品读/写路径，N10 仍是进程级全局限制；Stage 1 不得启动。

**Stage 0/Stage 1 口径**：按 §3.1 的 spike 定义，N4 代表子集、N9 temp envelope、
N10 benchtop 队列、N8 隔离 prototype 足以关闭 Stage 0 对应验证项；**全 5 实体/19
约束、packaged `SlvsBackend`、N9 产品读写迁移、N10 per-tenant/fairness、N8 生产
worker 是 Stage 1 出口，不是 Stage 0 的通过条件**。但 Stage 0 也不得用“子集已过”
宣称全契约 parity；N6/N7/GPL、K1 ARB、S6 产品 gate 实现（inventory 已完成）、
L2 gate 产品/真实几何集成、S9 schema/ARB 未关，Stage 1 仍 NO-GO；real Hub
lock/lease/生产 OAuth 是 G1 residual，不得宣称生产锁/多用户语义。

### 3.5 Stage 0 未通过项与 remediation backlog

| 项 | 当前状态 | 关闭条件/下一步 |
|---|---|---|
| S5 pull/apply | **PASS（local rebase+HubMock+real local Hub core pull/push）/lock-lease UNKNOWN** | 真实测试 iModel `b1d45918-...` initialized；briefcase 6/7 download+open（readonly=false）；cs1 index1 push、B pull（A=10/2 edges/cacheAfter=10）、重复 pull no-op；cs2 index2 push/pull（A=20/cachePrime=10）；Hub changeset 归因 briefcase6。RH.3 跨 briefcase lock conflict NO-CONFLICT（同用户/测试限制），lease 语义 UNKNOWN；测试 iModel 未删除。冲突 rebase 后必须 L2 全量重算 derived state；产品层必须 reverse local、`rebaser.resume()`、id/index/parent guard；raw `applyChangeset` 不得暴露为可重试产品路径 |
| S6 版本门 | **PASS（temp 7 入口）/product gate absent；inventory complete** | read-only + temp 7 入口 gate 已过；产品 34 顶层入口 inventory 完成，但**产品 schema/FeatureOp 无持久 paramsVersion、FeatureRpc ensureInitialized/preview 先写、direct edit 绕过 FeatureService、pull/push/importTo/cache/model 无版本门**；schema freeze blocked；Stage 1 见 S6 inventory 文档 |
| S9 instance/Part/fault | **PASS（temp BIS prototype）；owner/ARB open** | `LubanStage0` 1.0.0 原型覆盖 Feature/owned Port/PortDrivesPort/Part/Body/FeatureInstance/ConfigOverlay/fault；删除级联、实例 skip/mirror、fault/repair/release-blocked、undo/redo 均过；最终基类/几何映射/Part metadata 与 D1 冲突、config 删除 cleanup 仍需 owner/ARB/ADR |
| K1 region identity | **CONDITIONAL PASS（design）/Owner approved plan A/ARB pending** | Owner 2026-11-30 批准 extractor `regionId` + fragment/方向签名 + 精确 resolver + FC-A..G；对称/多交叉 spline、cubic/wave-f out-of-full，M5 后置；25/26 唯一；kernel ID 仅 B-rep 且有 0/>1 guard；**ARB 签字仍未取得**，full spline 不得宣称 |
| S1 caveat | **PASS with fault caveat** | EDE callback exception swallowed/cycle poison：L2 必须把 propagation failure 视为 session-fatal；fault/repair 状态在 EDE 之上持久化 |
| S2 port model | **PASS（决定）** | port/edge elements + feature ownership；feature-level metadata 不作 canonical；schema freeze 前做 S2 follow-up |
| S3/S4 | **S3 temp gate PASS（5/5）/product open；S4 本地+HubMock+real local Hub push/attribution PASS（lease UNKNOWN）** | S3 的 cursor/suppression/config/fault 负向测试已过，但为 in-memory val/op 代理、未接真实几何/产品；suppression 下游 fail-closed 而非显式 recompute；cycle 未预检。S4 真实 Hub push/changeset/归因已观察；RH.3 lock conflict NO-CONFLICT（同用户/测试限制），lease/跨 push UNKNOWN；产品必须 forward-revert/new-version |
| S7/S8 | **PASS prototype + temp gate；product open** | 持久 history/port/instance/config/fault schema、config-aware cache、cursor/config gate 已有 temp 证据；仍需 owner/ARB 复核最终类映射、config 删除 cleanup policy（feature 删除会留 overlay 引用）、产品化 migration/fixture/真实几何 |
| N2/N8 | **N2 FAIL / N8 PASS prototype，生产 UNKNOWN** | Slvs 必须进程隔离；生产 native worker/watchdog/Job Object/typed IPC/heartbeat native control thread/restart limits/circuit breaker；in-process hard timeout 不承诺 |
| N4 parity | **子集 PASS / 全契约 BLOCKED** | 代表 12 fixtures/43 checks 已过（同 libslvs，不是独立验证）；需全 5 实体×19 约束、spline、point-line/arc coincident、arc/spline tangent、完整 normalization、packaged `SlvsBackend` C/plugin 边界；差异登记；不得用 stub 冒充 |
| N6 ShengMo | **UNKNOWN** | 私有仓 API/线程/确定性/覆盖/许可/构建/conformance；未证前不宣称 on-prem/default |
| N7 build/provenance | **prototype PASS / real artifact FAIL（stop-ship）/legal open** | canonical checkout、Windows native CI、SBOM/license scanner、artifact scan、PartFile 多模块、GPL plugin 不进 Delivery root；X-09/X-12；当前 archive 含 `slvs.node`、无 slvs notice/source offer/SBOM/signature/attestation，profile gate 3/3 FAIL；需 Legal/Release 处置 |
| N9 solved cache | **temp envelope PASS / 产品 BLOCKED** | key=`paramsHash/paramsVersion/solverId/version/schema/tolerance/seed/revision`；旧文档 fail-closed/重解；diagnostics 与 consumed geometry 同代；产品仍把 solved 坐标存 params，读/写路径迁移未做 |
| N10 queue | **benchtop PASS / 产品 UNKNOWN** | 有界 admission/backpressure/queued deadline 已有原型；仍进程级全局限制、无 in-flight hard timeout；需 per-tenant/fairness/queue-age/product 集成 |
| N11 plugin ABI | **PASS** | C plugin ABI 已证；ShengMo static 只共享语义 conformance；GPL/legal/artifact 仍待 |

**Stage 0a**：S1–S4/N1/N3/N5 有证据，但有 S1 fault caveat、S3 temp gate PASS
但产品/真实几何/cycle 预检 open、S4 real local Hub push/attribution PASS
（cross-briefcase lock/lease 为 G1 residual）；
**Stage 0b**：S5 local rebase + HubMock + real local Hub core/EDE indirect pull/push
PASS（briefcase 6/7/8/9, cs1/cs2/cs3, duplicate；Hub REST lock PASS；client
lock/lease/attribution 为 G1 residual）、
S6 read-only + temp 7 入口写/import PASS（inventory 已完成，但产品无持久版本字段/
产品 gate 未实现）、S3/S7/S8 temp gate PASS（产品/真实几何/显式 recompute open）、
S8/S9 temp
prototype PASS；native N4 代表子集/N9 temp envelope/N10 benchtop 队列/N8
prototype 已过。Stage 0b 仍未关闭的是 **K1（Owner 已批准方案 A，ARB 签字仍
pending）、N6/N7/GPL、S6 产品 gate（inventory 已完成）、L2 gate 产品集成、
S9（Owner 已批准方案 A，ARB 签字仍 pending）**；real Hub lock/lease/生产 OAuth
是 **G1 residual**，不阻塞 Stage 0b core 但不得宣称生产锁语义；
N4 全 5×19、N8 生产 worker、N9/N10 产品集成属于 **Stage 1 出口**，不得误当成
Stage 0 已过或 Stage 1 可跳过。结论仍是 **Stage 1 NO-GO**；不得据此冻结
schema/port/ABI。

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
- **N6 ShengMo：UNKNOWN**。无公开/可审 API、ABI、线程、确定性、覆盖、许可、
  构建、conformance 证据；不得宣称 on-prem/default。需要 solver owner 提供
  evidence pack（ABI/线程/确定性/19 约束覆盖/许可/构建/parity）后才能评估。
- **N7：工程 prototype PASS / real artifact FAIL（stop-ship）/legal open**。
  temp artifact inventory + CycloneDX SBOM 原型 + profile gate 10/10 期望满足；
  当前真实 artifact default/on-prem/SaaS **3/3 FAIL**：含 `slvs.node`、无 slvs
  COPYING/NOTICE/source offer/SBOM/signature/attestation；backend license
  NOASSERTION；422 package.json 中 101 个缺 license；2 个 GPL 文本命中（ICU/
  OpenOffice）需 Legal。synthetic isolated SaaS PASS 只是策略用例，不是产物合规。
  仍缺 canonical manifest、Windows native CI（X-09）、多 checkout 清理（X-12）、
  签名/attestation/官方 SBOM schema 验证、多模块 PartFile/package。
- **工程已做**：artifact inventory、逐文件 SHA、SBOM/gate 负例、canonical manifest
  草案、N7 CMake/CI 设计方向；**不能**自行关闭 U12/D23/X-08/X-09/X-12 或发布。
- **当前应对**：公开/on-prem 产物必须移除或隔离 GPL；在 compliant backend/
  legal opinion 前，`slvs.node` 不能作为工业发布证据；已发布 artifact 需 Legal/
  Release 追溯处置。

**结论**：Stage 0b 的 N6/N7/GPL 不是工程 spike，而是 owner/legal/release gate；
在这些关闭前，Stage 0 不能通过，不能发布，不能宣称 on-prem/工业级。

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
| High | 证据治理不可审计 | EDE/native/K1 三份 manifest 有 path/SHA；S2 p95 标 open；temp-only 需转受控存储 |
| High | S3/S7/S8 PASS 假设 L2 gate 已存在 | 已补 temp L2 gate 5/5；产品/真实几何/cycle 预检仍 open |
| Medium | Stage 0b/N4/N9/N10 边界歧义 | 明确 Stage 0b 用 N4 子集/N9 temp/N10 benchtop；全契约/产品集成归 Stage 1 |
| Medium | pull undo 边界只在证据中 | 写入 D20/ADR-G2-08/DoD：pull 后 after incoming；本地 pending reverse/reinstate |
| Medium | S6 只证 read-only gate | 已补 temp 7 入口写/import gate 6/6；产品入口 inventory 仍 open |
| 第二轮 Critical | FEATURE 仍残留“拓扑 DAG 调度/treeIndex 只显示” | 改为 historyPosition/history-ordered 执行；依赖边只做校验/cycle/dirty |
| 第二轮 High | FEATURE RegionRef 仍写 fragment/loop/face 混合 | 改为 extractor regionId+方向签名；kernel loop/face 仅 M5 后选项 |
| 第二轮 High | TARGET/FEATURE/SKETCH 旧 Stage 0–5 阶段图与 0a/0b 不一致 | 统一为 0a/0b/1/2/3/4；0b 明确 N4 子集/N9 temp/N10 benchtop/N8 proto；GPL/legal 入 0b 出口 |
| 第二轮 High | FEATURE/TARGET 仍写绳墨 per-context/N-worker | 标为 N6 待证 proposal；未证前按 serialized |

**最终复核（2026-11-30）**：第二轮修正后无遗留 Critical/High；4 项 Medium 已
处置（STAGE 通过证据措辞、FeatureNode 补 warning、SKETCH 持久 loop/face 标为
M5、Stage 1 拆为 1A/1B 并重估 1B）。**S6 产品 inventory 追加**：34 顶层入口
已完成（见 S6 文档）；产品 schema/FeatureOp 无持久版本字段、产品 gate 未实现，
不能把 temp 7 入口 gate 当作产品已封。**N7 追加**：artifact inventory + CycloneDX
SBOM + profile gate 原型 10/10 期望满足，但真实 artifact default/on-prem/SaaS
3/3 FAIL（GPL `slvs.node`、无 notice/source offer/SBOM/signature/attestation）；
Legal/Release 仍未关。**未关闭**：真实 Hub lock/lease/生产环境（local core
pull/push 已过）、S6 产品 gate 实现（inventory 已完成）、S3/S7/S8 真实几何/
显式 recompute/cycle 预检、K1 ARB/M5、N6/N7/GPL、
S9 schema/ARB、证据受控存储、owner/ARB/法务签字。任何一项都不能用“已修文档”
代替证据或签字。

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

> **入口（2026-12-01 已批准）**：Owner+ARB 批准 development-only Stage 1A；
> K1/S9 方案 A；N6 延后到 on-prem/Stage 2；N7/GPL 仅隔离开发/no release/
> on-prem；real Hub core PASS；S6/L2 为 1A 工作项；证据 store
> `stage0-20261201`。**Release/on-prem 仍 NO-GO。**
>
> **拆分**：4–8 周只承诺 **Stage 1A**（身份/契约、只读图/端口切片、solver 双跑
> 代表子集、一次 undo、负例 harness）。**Stage 1B**（全 N4 5×19、N8 生产 worker、
> N9/N10 产品集成、规模/故障矩阵）另计 4–8 周，需 owner/native owner 重估；
> 不得把 1B 的工作量塞进 1A 的 4–8 周承诺。

- S1-01 stableId/RegionRef/TopologyRef/dependency index（真实 extractor；
  **Owner 2026-11-30 批准方案 A**：FC-A..G fail-closed，对称/多交叉 spline/
  cubic/wave-f out-of-full，M5 后置；ARB 签字仍 pending；W4 0 silent retarget）。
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
- **1B 出口**：全 N4 5×19、N8 生产 worker、N9/N10 产品集成、规模/故障矩阵；
  需 owner 重估排期。
- **Stage 2 启动**：1A+1B 证据 + owner/ARB 批准；不得以 1A 替代 1B。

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
   显式 FC-A..G；kernel TopologyRef 0/>1 guard；对称/多交叉 spline 由 ARB 决定
   fail-closed 或 M5。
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
| R4 | region 对称/多交叉 spline、cubic attribution、wave-f 挤出 | K1 分层 + FC-A..G；ARB 签字排除或 M5 持久 loop/face/region；修 extractor/kernel |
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

**Unknown/Not run**：真实本机 iModelHub lock/conflict/lease、`userCreated` 归因、
EDE indirect over Hub、schema upgrade（core pull/push 已过；HubMock 已过）；
S6 产品 gate 实现（inventory 已完成；aspect/bulk/model 行为 UNKNOWN）；
S3/S7/S8 真实几何/显式 recompute/cycle 预检；
冲突 rebase 后 L2 重算；K1 kernel
loop/face；N4 全 5 实体/19 约束与 packaged backend；N6 ShengMo；N7 real artifact/
license/CI/signature/attestation；N8 生产 worker/watchdog；N9 产品读写路径迁移；N10 per-tenant/
fairness/产品集成；GPL artifact legal；S9 最终 schema/ARB；config 删除 cleanup policy。

## 7. 不宣称

- 不宣称路线已验证完成/当前工业级/Onshape 全链/多用户实时/PDM；
- 不宣称 EDE 可作执行器/拓扑顺序可替代历史顺序；
- 不宣称 native solver 已可发布/ShengMo 可用/GPL 已合规；
- 不宣称 HubMock/本地 rebase 等于生产 iModelHub；不宣称 S6 temp 7 入口 gate
  等于所有产品写/import/RPC 入口已封；
- 不宣称 S3/S7/S8 产品级 L2 写门控/真实几何已实现（仅 temp in-memory 门）；
  不宣称 K1 已过 ARB 或全 spline 有身份；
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
