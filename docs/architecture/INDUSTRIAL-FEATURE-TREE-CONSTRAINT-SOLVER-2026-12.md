# 工业级特征树建模与约束求解器原生集成 — 技术方案与路线（2026-12）

> 状态：**Assessment / Proposed Architecture；只读研究，不是 Gate、不是冻结、不是实现授权。**
> **状态更新（2026-12-08）：assessment/input only；不是当前 P1-A 求解器实施路线。
> 当前路线为 solver-neutral worker（[`AIRR-P1A-SOLVER-WORKER-2026-12-08.md`](./AIRR-P1A-SOLVER-WORKER-2026-12-08.md)；
> libslvs 仅纯 SaaS worker）；迁入 imodel-native 需另立 ADR。本文保留为评估输入。**
> 范围：从草图/约束到特征图、特征树、重建、undo、数据契约的完整建模流程；以及
> 约束求解器从“私有后端 node-gyp addon”迁移为 **imodel-native 原生子系统** 的目标
> 架构、ABI、线程模型、许可与迁移路线。
> 证据：公共仓代码/文档 + imodel-native（PSBRepGeometry/BRepCore）与私有后端只读
> 审计；只描述类别/行为，不写私有路径、密钥、原始日志或 native 证据。未运行新栈/
> e2e/ctest。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
> 术语：本文的“失败零变更”仅指命令校验/预览事务不得半写；已保存特征的 rebuild
> 失败必须持久 fault/诊断/release blocker，不能用“零变更”掩盖 fault；Slvs 的
> cancel 仅 queued/soft，无 in-process hard timeout。

## 0. 结论摘要

### 0.1 总判定

**当前整体不是工业级建模架构，但底座可以保留；需要一次“有界替换 + 原生求解器
重建”，不是全平台推倒重来。**

两个必须同时解决的硬问题：

1. **特征树/执行器不是工业级**：当前是“单输出、单 body 源、`orderKey` 线性、
   append-only insert、tail-only delete、无 ports、无 rollback/真实历史”的应用层
   执行器；树 DTO 是扁平列表。iModel/BIS/EDE + `FeatureOp` 门面是正确底座，但
   L2 planner/evaluator/cache/writeback 与 L1 tree/history 契约需要替换。
2. **约束求解器集成方式不是工业级**：当前把 GPL libslvs 编译成私有后端的
   node-gyp addon，JSON 字符串、同步调用、进程全局状态、TS 侧承担 SLVS 语义映射、
   无 ABI/版本/能力握手、无 native ctest/CI/provenance。这是合理的原型捷径，不是
   商业级边界；切绳墨/改求解器会触及上层语义与测试。

**正确方向**：把求解器做成 imodel-native 的**独立原生子系统**，参考
PSBRepGeometry/BRepCore 的 session/线程/fail-closed/ctest/provenance 纪律，但
**不放进 BRepCore、也不放进 PSBRepGeometry**；上层只依赖版本化语义契约与
`SketchSolveClient`，求解器与几何内核可独立替换。

### 0.2 为什么“搬进 imodel-native”不等于“塞进 BRepCore/PSBRepGeometry”

| 方案 | 评价 |
|---|---|
| 放进 `BRepCore` | **错误**：BRepCore 是 ACIS/真形几何内核；求解器是独立 2D 约束数学。耦合会让几何内核与求解器版本/许可/线程模型互相绑架 |
| 放进 `PSBRepGeometry` | **不推荐**：它是绑定 DgnDb/DgnPlatform 的 `BRepGeometryAdmin`，求解器不需要 DgnDb；会把纯 solver 拖进 iModel host 生命周期 |
| 作为 imodel-native 的**同级原生子系统** | **推荐**：独立 DLL/`.node`、版本化 C ABI、独立 ctest/许可/线程；仍使用 imodel-native 的 canonical 构建、交付与 provenance |
| 继续留在 modeling-server node-gyp addon | **不可接受为工业级**：构建/ABI/许可/线程/测试都在私有 Node 项目内，切求解器会改上层 |

关键点：**要复制的是 BRepCore/PSBRepGeometry 的工程纪律，不是它们的模块位置。**
几何内核和约束求解器必须保持独立可替换；否则“切真形/切绳墨不改上层”无法成立。

### 0.3 工业级的判据

不是 FeatureType/工具数量，而是模型在以下压力下仍正确、可编辑、可重建、可审计：

身份变化、历史编辑、配置变化、外部引用、undo/缓存、冷开/迁移、多输出、
多用户/归因；再加求解器侧的确定性、线程安全、取消/超时、失败封闭、ABI 版本、
许可与 provenance。

### 0.4 当前资产（保留）

- iTwin/iModel/BIS 文档、事务、briefcase、changeset、EDE 关系图；
- 单一 `FeatureOp` 写管道、`params` 事实源、write lease/scope、失败零变更；
- 真实 kernel evaluator 与 body 级多 body/消费标记；
- solver-neutral 的**意图**（TS `SketchSolver` 接口）与严格输入校验；
- 外部引用 `externalRefs[]` 的持久化/fail-closed 模式；
- D20 的 native undo/pull 缓存失效、C7 operation group 切片；
- checkpoint/Named Version/只读版本打开的窄闭环。

### 0.5 不能继续做什么

在身份/契约、特征图/树、原生求解器边界、undo/cache、数据最小集通过门禁前：

- 不再新增 FeatureType、草图实体/约束家族、MCP 工具或 1C 子系统实现；
- 不把“21 个 FeatureType”“5 个草图实体”“gated 入口”当工业级证据；
- 不用 node-gyp addon/JSON wire 继续扩展求解器；
- 不在没有 ports/DAG/history 的执行器上做“特征树 UI”；
- 不在 `BRepCore`/`PSBRepGeometry` 里塞求解器；
- 不宣称 Onshape 级/生产级/多用户/HA/PDM。

---

## 1. 工业级不变量检查表

> 状态：Met = 主链满足；Partial = 部分路径；Violated = 静默错误/关键路径未闭环；
> Absent = 数据模型不存在。Hard = 违反即可能静默错误或不可编辑。

| 领域 | 不变量 | 类型 | 现状 | 证据/说明 |
|---|---|---|---|---|
| 身份 | 草图实体/约束/region/面/边/顶点/body/feature/port/part 有稳定 ID；删除/重排/分裂/面积翻转不静默改指 | Hard | **Violated**（草图/region） | 局部整数 ID + 面积排序 region；W4 11 类真实复现 |
| 事实源 | `params` 是设计事实；solved 坐标/region/几何/cache 是派生，可重建 | Hard | **Partial** | 已解坐标与定义同存 params；失败保留旧几何；cache 无 revision |
| 特征图 | 每个特征声明 inputs/outputs/ports/structural keys；下游引用 `{featureId, portId}`；每端口单生产者 | Hard | **Absent** | `FeatureTreeEntry` 无 ports；下游混合 sketchId/bodyKey/拓扑 ID/隐式唯一 body 源 |
| 执行 | 依赖 history-ordered 执行（DAG 只做依赖校验/cycle/dirty/失效；D-03 A，2026-12-06）；禁止未声明 cache 读；cycle/缺失/scope fail-closed | Hard | **Partial** | EDE 存储可 DAG；planner 按 `orderKey` 线性；pattern/mirror 直接读源 cache |
| 多输出 | split 双侧/mirror new-body/pattern 实例/composite 是独立可消费端口 | Hard | **Absent** | split 单侧、mirror 无 new-body、pattern 并体；多目标缓存是特例 |
| 历史/树 | 持久有序树 + 依赖图；rollback cursor；任意 insert/delete/reorder；suppress 级联 | Hard | **Absent/Partial** | append-only、tail-only、无 rollback；UI 禁项/空装饰；suppress 冻结旧几何 |
| 契约 | manifest/paramsVersion/严格 schema/旧 fixture/迁移/握手 | Hard | **Absent** | 21 类型手写注册；无 paramsVersion；无运行时 manifest hash |
| 事务/undo | 一个用户动作=一个 undo；preview 零副作用；失败零变更；push 边界显式 | Hard | **Partial/Violated** | native tx 与 OpLog 两套；草图 op 不可逆；20s push 清 undo；C7 未接产品 |
| 数据 | typed tabs/version graph/config/reference/Where Used；版本/配置 pin | Hard（专业数据） | **Absent** | 特征树配置/装配/PDM 无地基 |
| 求解器边界 | 上层不出现 SLVS 语义；语义请求/结果；版本化 ABI；后端可替换 | Hard | **Violated** | TS `SlvsSolver.ts` 承担 SLVS 常量/句柄/工作平面/五态映射；node-gyp JSON wire |
| 求解器确定性 | 同请求+同 solver 版本+同 tolerance → 同结果；solver/version 可审计 | Hard | **Partial/Unknown** | 无 solver 版本/能力字段；无 conformance/golden；大草图无基准 |
| 求解器线程 | 不阻塞 Node 事件循环；无跨线程全局状态；可取消/超时 | Hard | **Violated** | 同步 in-process libslvs；进程全局状态；无 worker/cancel/timeout |
| 失败封闭 | 非法输入不 abort 进程；无异常跨 ABI；无部分结果/静默回退 | Hard | **Partial** | libslvs 非法输入 abort；TS 前置校验；native 无 SEH/ABI 边界 |
| 许可/交付 | GPL 不进客户端/on-prem；SBOM/许可门；canonical native/provenance | Hard | **Violated/Partial** | libslvs GPL 仅纯 SaaS；node-gyp 产物不在 canonical native；X-08/X-12 |
| 观测/资源 | solver/version/耗时/状态可观测；大小/迭代/内存/时间上限；无敏感数据日志 | Hard（生产） | **Absent** | JSON 无版本；无配额/取消/结构化诊断 |

---

## 2. 当前端到端流程与根因

### 2.1 主链（当前）

```text
草图/特征 UI
  → FeatureOp（insert/update/delete/suppress/reorder/sketch/variables/undo）
  → FeatureService 校验/规划（zod/表达式/结构守卫/目标 body/链）
  → 草图路径：TS 归一化 → validateSketchRequest → node-gyp libslvs（同步 JSON）
                → 已解坐标回写 params → EditTxn + OpLog + save/push
  → 特征路径：preEvaluateDirty（FeatureDrives BFS，orderKey 串行）
                → EDE onFeatureNode/onBodyNode → writeBodyFromCache → BodySolid
  → getFeatureTree/getBodies/getSketch → 前端显示
  → 20s autosave → pushChanges → Hub changeset
```

关键数据事实：

- `params` 是事实源，但**已解坐标与定义同存**；特征求值消费最后持久化解，读面
  另做诊断重解，二者可能不一致。
- 特征树是**扁平投影**：`FeatureTreeEntry {id, featureType, orderKey, suppressed,
  status, params, name?}`，无 inputs/outputs/ports/history/diagnostics
  （`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1199-1209`）。
- `FeatureDrives` 是未类型化关系边，可存 DAG；但执行器按 `orderKey` 线性，
  pattern/mirror 直接读源 cache 且不建源边。
- 草图实体/约束是局部整数 ID；region 是面积降序下标；W4 已复现 11 类静默改指。
- 草图 op 不可逆；native tx 与 OpLog 两套 undo；push 清 native undo；C7 操作组
  存在但正常产品命令/草图未使用。

### 2.2 求解器集成的工业缺口

| 维度 | 当前 | 工业要求 | 后果 |
|---|---|---|---|
| 位置 | 私有后端 `native/slvs` node-gyp addon | imodel-native 的独立原生子系统 | 构建/ABI/许可/测试不在 canonical native；切求解器改上层 |
| 语义归属 | TS `SlvsSolver.ts` 持有 SLVS 常量/句柄/工作平面/五态映射 | native backend 内部完成；上层只有语义 IR | 绳墨需重写 TS + 测试；SLVS 语义泄漏到契约 |
| Wire | JSON 字符串（每请求 parse/format） | 版本化 typed/binary ABI；Napi 只做边缘 | 性能/类型/版本/大草图风险 |
| 调用 | 同步 in-process；阻塞事件循环 | 原生 owner thread/queue + async Promise | 大草图卡服务；无法取消/超时 |
| 线程 | libslvs 进程全局状态，不能 worker | 后端声明线程模型；libslvs 单线程串行，绳墨可并行 | 并发/隔离/扩展受限 |
| 许可 | GPL-3.0-only addon；纯 SaaS 姿态 | 独立 backend/artifact；SBOM/构建门；客户端/on-prem 不含 GPL | 分发/法务风险 |
| 版本 | 无 ABI/schema/solver version/capability | `GetInfo` + 版本握手；能力/上限；solver id/version | 无法证明确定性/兼容/可替换 |
| 失败 | libslvs 非法输入 abort；TS 前置校验 | native 严格校验 + SEH/异常边界 + 状态码；**libslvs 必须进程隔离**（N2 22/33 abort；N8 恢复） | 一个坏输入可杀 MS 进程 |
| 测试 | TS 单测 + addon 构建；无 native ctest/CI | conformance/golden/parity/fuzz/perf/cancel；CI | 无第二后端/回归证据 |
| 交付 | node-gyp 产物 | canonical native build/provenance/签名/摘要 | X-12 多 checkout；发布不可复现 |

**结论**：当前实现是“能跑的原型”，不是“可长期演进、可替换、可审计”的工业边界。

### 2.3 特征树/执行器的工业缺口

| 维度 | 当前 | 工业要求 |
|---|---|---|
| 树 | 扁平列表；sketch 行位置由 OpLog 计数推导 | 持久 typed tree + graph；**历史序=执行序**；依赖边用于合法性/cycle/dirty，不重排执行 |
| 历史 | append-only insert；tail-only delete；无 rollback | 任意位置 insert/delete/reorder；rollback cursor；paused regeneration |
| 抑制 | 普通特征传 cache；NEW-body/boolean 冻结旧几何 | 级联/显式失败；下游重算；config 抑制 |
| 输出 | 单输出/单 BRep 写回；多目标是特例 | ports/多输出；下游按端口消费 |
| 依赖 | pattern/mirror 隐藏 cache 读；无 scope guard | 显式边/端口；scope/cycle/结构键守卫 |
| 重算 | dirty BFS + orderKey；变量全量 rebuild | **history-ordered DAG 执行**（非任意拓扑重排）；增量子树；修订 cache |
| 预览 | 复制校验；warm shadow；cold fail-closed | 同一 validate/plan；零副作用；失败 receipt |
| 契约 | 手写注册/表单；无 paramsVersion/manifest | manifest 单一来源；版本化/迁移/握手 |
| undo | native tx + OpLog 两套；草图不可逆 | 单一操作组；push 边界；per-user/session |

这些是**结构性**问题；继续加特征只会扩大持久化局部 ID、单输出和隐藏依赖的面。

---

## 3. 目标架构 A：工业级特征图/特征树

### 3.1 分层

```text
L4 UI / MCP / Agent
  └─ 只依赖 shared 语义契约（FeatureOp、FeatureTree、SketchSolve、选择/拓扑）
L3 应用服务（modeling-server）
  ├─ FeatureService：命令/校验/规划/事务/预览/回执
  ├─ SketchSolveClient：语义请求 → native solver → 语义结果
  └─ TreeService：树/历史/rollback/suppression 投影
L2 执行层
  ├─ FeatureGraph：nodes/ports/edges + history-ordered 执行（非任意拓扑重排）
  ├─ Cache：per-port + paramsVersion/config/revision/kernel/solver
  └─ Undo/operation groups：用户可见历史
L1 契约层
  ├─ FeatureManifest / paramsVersion / ports / structural keys
  ├─ SketchSolve ABI/语义 DTO / capability/version
  └─ TopologyRef / RegionRef / stable IDs
L0 数据层
  ├─ iModel/BIS + params（设计事实）
  ├─ changeset/checkpoint/version refs/typed tabs/config
  └─ native geometry/solver artifacts（canonical/provenance）
```

### 3.2 特征图/树数据模型

- `FeatureNode`：稳定 `featureId`、类型、`paramsVersion`、params、状态
  （active/suppressed/failed/warning/missing-ref/rollback-only）、`historyPosition`（执行序）、
  `treeIndex`（同一历史序的 UI 投影，不得重排）、`configId`。
- `FeaturePort`：`portId`、`featureId`、`kind`（body/sheet/curve/plane/…）、
  `cardinality`（one/many）、`role`；每端口一个生产者。
- `FeatureEdge`：`sourcePort → targetFeature.inputRole`；类型化、可审计；
  禁止裸 `sourceFeatureId`/隐式唯一 body 源。
- `FeatureHistory`：有序节点 + rollback cursor；`Final` 预览；抑制/重排/删除是
  命令而非静默状态。
- `FeatureGroup`：一次用户命令/Agent plan 的操作组，带 `opId/baseVersion/actor`；
  一个组=一次 undo/审计单位。
- 树/零件/曲面/曲线列表是投影；变量/复合件/派生/连接器是 typed rows（或明确
  的文档资产），不是侧信道。

### 3.3 执行/重建/缓存

- 用 EDE 关系图作为依赖存储；L2 按 **historyPosition/history-ordered DAG** 执行；
  依赖边只做合法性/cycle/dirty closure；`treeIndex` 跟随历史序、不得重排。
- 每端口输出独立缓存；cache key 至少：
  `dbKey + featureId + portId + paramsHash + paramsVersion + configId +
   kernelId/version + solverId/version + revision/epoch`。
- dirty 闭包只重算受影响子树；变量/配置变化按依赖范围失效，禁止无差别全量
  rebuild（除非冷开/迁移）。
- preview 与 commit 共享同一 `validate → plan`；preview 零写；命令校验失败零写，
  rebuild 失败保留 feature + fault/诊断（不伪造零变更）；
  返回 outputs/body receipts/affected features/warnings/结构化错误。
- 读路径不隐式写/rebuild；冷开按 checkpoint/version 目标确定性重建。

### 3.4 树/历史语义

- 任意位置 insert/delete/reorder 受依赖/端口守卫；不再有 tail-only/append-only。
- rollback cursor 是执行游标；编辑某特征回到其创建状态；`Final` 预览完整结果。
- suppression 级联：下游按依赖重算或显式失败；config 抑制是一等状态。
- 多输出：split 双侧、mirror new-body、pattern 实例、composite 均可被下游按
  port 消费；旧数据合成 legacy `main` 端口。
- 结构键（源特征/草图/面/边/boolean target/tool）编辑时只读；结构变更走
  delete/rebuild 或专用 op。

### 3.5 身份/契约/数据

- `paramsVersion` + manifest 单一来源（schema/form/ports/AI/MCP/测试）；
  运行时 `interfaceVersion + manifestHash + solver/geometry version` 握手。
- `TopologyRef` 带 document/workspace/version/body/kind/validity + 0/>1
  cardinality fail-closed；vertex 要么 persistent ID，要么显式 unsupported；
  **region 只用 extractor 的 regionId + fragment/方向签名**，kernel FaceId 不得
  当 sketch region ID；loop/face 持久身份是 M5 后选项（需 ARB）。
- Sketch definition 是事实；solved 坐标作为派生缓存，带
  `paramsHash + solverId/version + tolerance/seed`；冷开可验证/重解，不得把旧解
  当事实静默使用。
- Phase 1 数据最小集：typed tabs、version refs、checkpoint/NV/只读、config 身份、
  Where Used 预留；branch/merge/PDM 后置但不阻塞契约。

### 3.6 迁移

- 旧 `FeatureTreeEntry`/单输出/orderKey 数据：读时合成 `main` 端口、保留旧几何；
  不批量改写；旧 fixture + 可逆迁移。
- 新协议/旧协议双读；写路径在新 manifest/ports 就绪后切换；失败 fail-closed。
- UI 最后接：先有执行器/树契约，再做可视化 rollback/reorder；禁止“UI 先行”。

---

## 4. 目标架构 B：原生约束求解器（imodel-native 子系统）

### 4.1 放置与构建

推荐：

```text
imodel-native/
  iModelCore/ConstraintSolve/                 ← 新原生子系统（peer to BRepCore）
    PublicAPI/ConstraintSolve/ConstraintSolve.h  ← 版本化 C ABI
    ConstraintSolveHost.cpp                    ← session/owner thread/dispatch
    Backends/StubBackend.cpp                   ← CI/conformance
    Backends/ShengMoBackend.cpp                ← 绳墨 static（后续，N6 后）
    Backends/ISketchSolveBackend.h             ← 仅 core 内部 C++ 接口
    Tests/NonPublished/ConstraintSolve_Tests.cpp
    CMakeLists.txt                             ← core（SHARED，不含 GPL）
  ConstraintSolveSlvsPlugin/                   ← **独立 GPL C-ABI 插件**
    SlvsPlugin.cpp                             ← 不链接进 core/imodeljs.node
  iModelJsNodeAddon/JsConstraintSolve.cpp      ← 薄 Napi 边缘（或独立 addon）
```

- **不放进 `iModelCore/BRepCore`**：几何内核与求解器独立版本/许可/线程；
- **不放进 `iModelCore/PSBRepGeometry`**：那是 DgnDb/BRepGeometryAdmin，求解器
  不需要 DgnDb；
- **不把 GPL backend 链进 `imodeljs.node` 或 `iTwinConstraintSolve` core**：
  否则 GPL 污染整个核心原生插件；Slvs 必须是独立 C-ABI 插件（`ConstraintSolveSlvsPlugin`），
  由 core 动态加载，**不是** core 内的 `SlvsBackend.cpp`；core 只保留 stub/绳墨 static；
- 仍在 imodel-native 的 canonical 构建、Delivery、ctest、provenance 内；
  modeling-server 只加载版本化 artifact，不再编译 node-gyp addon。

若未来求解器需要 host 生命周期/DgnDb 事务，可加一层 `ConstraintSolveAdmin`
（类比 `BRepGeometryAdmin`）作为**薄适配**；核心 solver 仍保持独立 C ABI。

### 4.2 API/ABI

原则：**语义请求/结果、版本化、opaque session、C ABI；SLVS/绳墨类型不出 backend。**

```c
#define SKETCH_SOLVE_ABI_VERSION 1

typedef struct SketchSolveSession SketchSolveSession;

typedef struct {
    uint32_t abiVersion;      /* SKETCH_SOLVE_ABI_VERSION */
    uint32_t structSize;
    uint32_t schemaVersion;
    const SketchEntityV1* entities;
    uint32_t entityCount;
    const SketchConstraintV1* constraints;
    uint32_t constraintCount;
    const double* initialParams;  /* optional seed */
    const uint32_t* draggedParams;/* optional */
    double tolerance;
    uint32_t maxIterations;
    uint64_t deadlineMs;          /* queued/soft deadline; 0 = backend default */
} SketchSolveRequestV1;

typedef struct {
    uint32_t abiVersion;
    uint32_t structSize;
    int32_t  status;              /* ok/under/conflicting/failed/... */
    int32_t  dof;
    double*  solved;              /* caller-provided buffer */
    uint32_t solvedCount;
    uint32_t* failedConstraintIds;
    uint32_t* redundantConstraintIds;
    uint32_t solverBackendId;
    uint32_t solverBackendVersion;
    uint64_t elapsedMicros;
} SketchSolveResultV1;
```

- `SketchSolve_GetInfo` 返回 ABI/schema/backend/capability（实体/约束种类、线程模型、
  上限）；上层启动握手，不匹配 fail-closed。
- 输入按语义 kind/refs/value/driven/group；backend 内部映射 SLVS/绳墨；上层不再
  出现 `SLVS_*` 常量、句柄、工作平面或五态映射。
- 内存所有权明确：caller 提供输出数组或 result handle + `SketchSolve_FreeResult`；
  不允许 allocator 跨 ABI 混用；禁止异常跨 ABI。
- Napi 边缘只做 DTO→ABI 和 Promise；core 不用 JSON；大草图用 typed array/
  binary；JSON 最多作为调试/兼容边缘，不能是核心契约。
- 兼容：ABI 主版本不兼容即拒绝；schema 加法；未知 kind → `unsupported`，不得近似。

### 4.3 后端抽象与双求解器

```text
SketchSolveHost
  ├─ StubBackend            (CI/conformance)
  ├─ ShengMoBackend         (static; 自研; N6 证据后才是 on-prem 候选)
  └─ Slvs C-ABI plugin      (独立 GPL artifact; pure SaaS; 进程隔离)
       └─ 不链接进 core/imodeljs.node，内部 C++ ABI 不跨 DLL
```

- Backend 自己负责：实体/约束合成、初始值、DOF/冲突/冗余、解回写、失败归因；
- 上层只看到语义 status/DOF/solved/failed/redundant + solver info；
- **conformance suite 独立于 libslvs**：golden 语义案例（欠定/过定/冗余/相切/弧/
  样条/槽/镜像/对称/offset），第二 backend/stub 必须通过同一套；
- SLVS 与绳墨的差异必须显式：若语义不等价，先改契约/测试，不得让上层猜；
- 切换 backend 只改 build/config，不改 shared/FeatureService/UI。

### 4.4 线程/生命周期/取消

- 独立 `SolverOwner` 线程/队列（类比 BRepCore/AcisKernelManager 的 owner 线程），
  Napi 调用返回 Promise；**不在 libuv 线程池调用 libslvs**；
- libslvs 进程全局状态 → 同一进程同一时刻只允许一个 libslvs 调用；后端声明
  `threadModel = serialized`；绳墨的 per-context/N-worker 只是 **N6 待证
  proposal**，未证前按 serialized 设计；
- request 带 queued `deadlineMs`/cancel token；只承诺 **queued cancel + soft
  deadline**；超时/取消返回结构化 `cancelled/timeout`，不写任何部分结果；
  **不承诺 in-process hard timeout 或 in-flight cancel**（libslvs 无该 API）。
- session init/shutdown 幂等；停止时拒绝新请求、排空在途、fail-closed；
- **libslvs 进程隔离是强制**（N2 22/33 abort；N8 prototype 可恢复）：SaaS 的
  Slvs solver 在专用 worker 进程，Job Object/typed IPC/native control-thread
  heartbeat，watchdog 到期杀进程树；不得放在 modeling-server 进程内。ShengMo
  可 static in-process（N6 证明后），但仍需有界队列/错误边界。

### 4.5 失败/安全/资源

- 入口严格校验（类型/上限/refs/数值有限性）；libslvs 非法句柄会 abort，不能把
   raw wire 直接交给它；
- SEH/浮点异常/C++ 异常在 native 边界捕获；跨 ABI 只返回状态码/结构化错误；
- no partial writes：求解是纯函数；失败不改变 params/几何；
- 资源上限：实体/约束/迭代/时间/内存；超限显式失败，不静默降级；
- 日志：requestId、backend/version、耗时、status、错误码；不记录几何/用户数据；
- 观测：p50/p95、失败率、超时、取消、队列深度；指标不泄露模型内容。

### 4.6 许可/构建/provenance

- libslvs **GPL-3.0-only**：只允许纯 SaaS server artifact；不得进入客户端/on-prem
  包；SBOM/许可门；构建选项 `CONSTRAINTSOLVE_BACKEND=slvs|shengmo|stub`；
- 绳墨 backend 是 **N6 证据后的 on-prem 候选**；在 ABI/线程/确定性/19 约束/
  许可/构建/conformance 通过前不得宣称默认/可用；Slvs 必须是独立 C-ABI 插件
  artifact（不是“最好”），不链入 `iTwinConstraintSolve`/`imodeljs.node`；
- canonical imodel-native checkout；CMake 选项/编译器/backend 版本/产物 SHA 进
  release manifest；no 多 checkout（X-12）；
- ctest：单元、conformance、golden、双 backend parity、fuzz、SEH/abort 注入、
  cancel/timeout、大草图基准；进 CI（X-09）；
- `SolverInfo` 返回 backend id/version/ABI/schema；上层/日志可审计。

### 4.7 上层契约

- shared 增加 **语义** `SketchSolveRequest/Result` + `paramsVersion`（或复用现有
  `SketchSolveRequest` 但去掉 SLVS 形状）；`SolverInfo`/capability。
- modeling-server 新增 `SketchSolveClient`：加载 native artifact，做 ABI/schema
  握手、超时/取消、错误映射；`SketchSolve.ts`/`FeatureService` 只调用它。
- 删除 `SlvsSolver.ts` 的 SLVS 语义映射（移入独立 Slvs C-ABI plugin 的语义层，不进 core）；上层不再
  import 任何 SLVS 常量/句柄。
- 求解结果作为**派生缓存**：solved state + `paramsHash + solverId/version +
  tolerance/seed`；冷开可校验/重解；diagnostics 与下游消费几何必须一致。
- 上层失败语义：conflicting/failed → 结构化错误/诊断；不写 params、不写几何；
  读取路径不静默用旧解。

### 4.8 从 PSBRepGeometry/BRepCore 借鉴什么

| 借鉴 | 原因 |
|---|---|
| session/owner thread/生命周期 | 内核全局状态不能跨线程；求解器同理 |
| fail-closed、无异常跨 ABI、失败值 | native 崩溃/部分结果不可接受 |
| 版本/能力/导出面管理 | 上层可握手；避免 X-07 式静态 ABI 债 |
| native ctest/golden/provenance | 原生边界必须可回归、可复现 |
| 独立 DLL/模块边界 | 许可/版本/替换独立 |

**不照抄**：
- 不把 solver 放进 BRepCore/PSBRepGeometry；
- 不复制静态 C++ ABI（X-07）；solver 用版本化 C ABI；
- 不把 Napi/JSON 作为 core 契约；
- 不让 GPL backend 污染 `imodeljs.node`；
- 不把 DgnDb 生命周期强加给纯 solver。

---

## 5. 双替换独立性：真形 + 绳墨

目标：以后切换 **几何内核（真形）** 或 **约束求解器（绳墨）**，上层 FeatureGraph/
FeatureService/UI/MCP **不改**。

- 几何：`SolidKernel`/BRepCore 后端 ID/version 进入 cache key 与 feature result；
  真形 backend 通过同一 `SolidKernel` 契约接入（当前 X-07 需先修 ABI/后端选择）。
- 求解器：`SketchSolve` ABI/backend 独立；`SolverInfo` 进入 solved cache key；
  Slvs/绳墨 通过同一语义 conformance。
- 特征结果/cache key 同时包含 `kernelId/version + solverId/version + paramsVersion +
  configId + portId + revision`；任一替换只失效相应缓存，不改变上层结构。
- 失败语义统一：unsupported/blocked/failed 由 backend 返回结构化码；上层不猜。

---

## 6. 迁移路线（架构优先，禁止大爆炸）

> 当前用户已暂停新功能实现；本路线只决定“先修什么”。任何实现仍需 AIRR/ADR/
> owner/ARB 与证据门禁。

### Stage 0a — 决策与核心语义（1–2 周，无产品代码）

- 裁决/登记：D17 身份、D19 manifest/params、D11 特征图/端口/历史、D20 undo/cache/
  pending、D21 solver 契约、D15 账本、D18 数据最小集；新增 **D23 原生求解器 ABI/
  backend/许可**。Draft：ADR-G2-05/06/07/08（Proposed，未 ARB）。
- Spike：S1–S4、N1/N3/N5；端口模型 decision；功能广度冻结；owner/法务/内核
  owner 指定；建立 invariant harness。
- 出口：决策有失败判据/回滚；无新功能代码；S3 产品 pre-EDE L2 集成（real
  geometry 已测）与 S4 真实 hub push 未关。

### Stage 0b — 完整证据与冻结门禁（无产品代码）

- Spike：S5–S9、K1、N2/N4/N6/N7/N8/N9/N10/N11；GPL artifact inventory/legal、
  SBOM/CI/canonical native；真实 Hub pull/push；S6 产品 gate（inventory 已完成）；
  S3/S7/S8 real-geometry harness（真 sketch/extrude/native BRep/EDE；product
  pre-EDE L2/config/cursor/cycle seams BLOCKED）。
- **0b 通过口径（严格指令 2026-12-01）**：N4 枚举契约（59/417 matrix + 47/152
  conflict/redundant，failed IDs 全一致）已过；N9/N10 产品集成、N8 生产 worker、
  per-tenant 仍为 0b 未关项，不得延后到 Stage 1；arbitrary geometry/独立 solver
  不宣称。
- **0b 出口**：K1 plan A ARB 已批准（2026-12-01；schema/BIS mapping/freeze 仍 open）；N6 转未来 backend（当前 SolveSpace）；N7/GPL legal/release 结论、
  真实 Hub 证据、S6 产品 gate 实现、L2 产品 pre-EDE/cycle op seam（real
  geometry 已测）、schema/port/ABI 冻结、owner/ARB/法务签字。
  未关前 **Stage 1 NO-GO**。

### Stage 1A — 身份/契约 + solver 代表子集双跑（4–8 周，仅 0b 后）
### Stage 1B（历史口径）— N8 production / N9-N10 产品集成（另 4–8 周，需 owner 重估）

- stableId（sketch 实体/约束）、RegionRef（extractor fragment/方向签名 +
  regionId；kernel 持久 loop/face 仅作 M5 后选项，需 ARB）、依赖索引、平面/面源、
  paramsVersion、manifest 覆盖 sketch+feature、旧 fixture。
- 在 imodel-native 建 `iTwinConstraintSolve` C ABI + stub backend + ShengMo
  static 接口；Slvs 作为独立 C-ABI 插件（不链接 core）；ctest
  conformance/golden/parity/queued-cancel/soft-deadline/SEH。
- 图/端口垂直切片：split 两 ports/两下游/一次 undo；legacy `main`。
- **1A 出口**：0 silent retarget；manifest 21/21+sketch；ABI/版本握手；代表子集
  双跑一致；无事件循环阻塞；无 GPL 进入 `imodeljs.node`；artifact provenance。
- **1B 历史口径（2026-12-01 严格指令覆盖）**：N8 生产 worker、N9/N10 产品
  集成、规模/故障矩阵不得留到 1B；须先在 0b 关闭。N4 枚举契约已关闭；
  arbitrary geometry/独立 solver/产品集成不宣称。

### Stage 2 — Part Studio 1A/1B 全链 / 切换求解器（8–12 周）

- 完整 history-ordered DAG/多输出、任意 insert/delete/reorder、rollback/suppress、
  共享 preview/commit、revision cache、operation group/opId、单一 undo。
- 产品写路径切 `SketchSolveClient`；删除 node-gyp addon/SLVS TS 映射；失败
  fail-closed；保留回滚开关；绳墨 backend 按 conformance 接入（N6 后）。
- 出口：双端口 split/mirror 下游消费；中间编辑/回滚/抑制 e2e；一组=一次 undo；
  push/pull 边界；冷开确定；无 second solver；无 node-gyp/SLVS TS。

### Stage 3 — 1C 子系统（按独立 ADR）

- 曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格；各自 kernel/license/Data/
  acceptance；不阻塞 1A/1B；不混入主执行器；不因求解器/native 就绪而跳过。

### Stage 4 — 数据/配置/装配；恢复广度

- typed tabs/version refs/config/Where Used 最小集；occurrence/part identity 预留；
  然后才恢复草图/特征家族、1C 子系统、装配/PDM。
- 按 G1/G2/G3；1C 仍按独立 ADR/许可/内核。

### 依赖顺序

- Stage 1 身份/契约与 solver 双跑可并行；但 Stage 2 完整特征图必须等身份/
  paramsVersion（否则端口/结构键仍引用局部 ID）。
- 功能广度（新 FeatureType/草图实体/1C/装配 UI）只能在 Stage 1/2 通过后恢复。

---

## 7. 工业级验收与 DoD

### 7.1 原生求解器门禁

- ABI/schema/backend 版本握手；能力查询；未知 kind/版本 fail-closed；
- 语义 conformance（under/over/redundant/tangent/arc/spline/slot/mirror/offset）；
- 双 backend parity（状态/DOF/解在容差内）或显式差异登记；
- 同步调用不阻塞事件循环；**queued cancel + soft deadline** 有效且无部分结果；
  **不承诺** in-process hard timeout/in-flight cancel；
- Slvs 非法输入/超大请求/fuzz/SEH 只杀隔离 worker，不杀 MS；worker 可重启；
  N8 是强制，不是可选；
- p50/p95 大草图基准；队列/内存上限；
- 许可/SBOM/构建选项/artifact SHA/provenance；CI ctest；
- 上层无 SLVS 常量；删除 node-gyp addon；solved cache 带 solver version。

### 7.2 特征树门禁

- 0 silent retarget；stable IDs/region/topology；
- ports/多输出/DAG；任意历史编辑/rollback/suppress；
- preview=commit plan；命令校验失败零写；rebuild 失败持久 fault/诊断/release
  blocker；outputs/receipts；
- 一组=一次 undo；push 边界；per-user/session；
- manifest/paramsVersion/旧 fixture/迁移；
- 冷开确定；cache revision；typed tabs/version refs/config 最小集；
- 真实栈 + StandaloneDb + native ctest + oracle；无假 full。

### 7.3 证据纪律

- `full` 只在七维证据齐全；gated ≠ planned；单测/局部 canary ≠ 完成。
- 公共仓只放脱敏结论；私有 native 证据不复制。
- 每次契约/schema/native backend 变更都重跑受影响证据与旧 fixture。

---

## 8. 风险与待决

| ID | 风险 | 严重度 | 控制 |
|---|---|---|---|
| R1 | GPL libslvs 链接/分发被判 derivative work；on-prem/客户端污染 | Critical | 独立 C-ABI 插件 artifact；纯 SaaS 限定；法务书面；SBOM/许可门；绳墨仅在 N6 后候选 |
| R2 | libslvs 进程全局/abort 风险；线程/崩溃隔离 | Critical | 单 owner 线程；严格校验；SEH/异常边界；**libslvs 强制进程隔离** |
| R3 | solver 语义/DOF/冲突与 Onshape 不等价 | High | 语义 IR + conformance + live oracle；差异显式登记 |
| R4 | 大草图性能/内存/取消 | High | 基准、配额、deadline、队列、worker；不允许阻塞事件循环 |
| R5 | 特征执行器/树迁移破坏旧数据 | Critical | legacy `main` 端口、旧 fixture、可逆迁移、双读 |
| R6 | 草图/region 身份不完整 | Critical | D17；extractor 签名 + fail-closed；kernel loop/face 仅 M5 后选项 |
| R7 | EDE 多输出 DAG 在规模下未证 | High | 双端口垂直切片；基准；回退开关 |
| R8 | 契约/ABI 漂移/多 native checkout | High | canonical、hash/握手、版本矩阵、CI |
| R9 | 数据管理/config 后置反推特征树 | Critical | Stage 4 前不做装配/PDM；最小集契约 |
| R10 | 1C/真形/绳墨许可与内核事实未决 | High | 独立 ADR/探针/法务；不阻塞 1A/1B |
| R11 | 功能广度再次优先 | High | Stage 0a/0b 硬门；owner/ARB；账本诚实 |

**待决/New**
- **D23 原生求解器 ABI/backend/许可**：C ABI vs C++；slvs/绳墨构建策略；
  Slvs 进程隔离已定为强制；独立 C-ABI 插件 artifact；ShengMo on-prem 需 N6；
  剩余 open 是 worker/Job Object/IPC/心跳的生产实现与 legal opinion。
- D17/D19/D11/D20/D21/D15/D18：既有身份/契约/图/undo/数据决策。
- 法务：GPL 链接/分发、SBOM、on-prem 排除。
- 内核 owner：PSBRepGeometry 对接边界、solid kernel 版本、真形 ABI。
- 产品 owner：是否接受“先修架构、功能广度冻结”的节奏。

**Unknown/Not run**
- EDE 全量多输出/DAG 在 200–1000 特征规模的表现；
- libslvs 在单 owner 线程下的 p95/内存/取消行为；
- 绳墨与 libslvs 的语义/性能一致性；
- 进程隔离对性能/部署的影响；
- 真形几何后端与 SolidKernel 的 ABI/双后端一致性；
- 1C 曲面/钣金/MBD 内核/许可；
- 多用户/HA/PDM。

---

## 9. 不宣称与参考

### 9.1 不宣称

- 不宣称当前达到 Onshape 级/商业级/生产级；
- 不宣称求解器已迁移/特征树已工业级/多输出/历史编辑可用；
- 不宣称 GPL/许可已获法务批准；不宣称真形/绳墨已可切换；
- 不勾 G0/G1/G2/G3；G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始。

### 9.2 主要参考

- `docs/architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md`
  （路线/身份/执行器/树评估）；
- `docs/architecture/INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md`
  （M0–M14 模块实施计划/阶段/WBS）；
- `docs/architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md`；
- `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md:116-201,231-247`；
- `docs/architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md`；
- `docs/architecture/FEATURE-MANIFEST-V0.md`；
- `docs/architecture/ADR-G2-02-output-topology-selection.md`；
- `docs/architecture/ADR-G2-04-session-command-undo-ownership.md`；
- `docs/architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md`；
- `docs/architecture/W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md`；
- `docs/architecture/W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md`；
- `docs/parity/KERNEL-BOUNDARIES.md`；
- `docs/architecture/EXCEPTIONS.md`（X-07/X-08/X-09/X-12）；
- imodel-native 只读审计：`PSBRepGeometry` 的 `BRepGeometryAdmin`/session/thread
  marks/Napi op 边界；`BRepCore` 的 owner thread/affinity/fail-closed 门面；
  `iModelJsNodeAddon` 的 Napi/平台 host 模式（不复制路径/证据）；
- Onshape Help：草图/特征列表/历史/配置语义（`ps-sketch`/`ps-core`/`foundations`）。
