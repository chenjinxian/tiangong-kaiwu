# 草图/约束/特征建模与完整特征树 — 技术路线评估（2026-12）

> 状态：**Assessment / Proposed；只读研究，不是 Gate、不是冻结、不是实现授权。**
> **状态更新（2026-12-08）：assessment/input only；不是当前 P1-A 求解器实施路线。
> 当前路线为 solver-neutral worker（[`AIRR-P1A-SOLVER-WORKER-2026-12-08.md`](./AIRR-P1A-SOLVER-WORKER-2026-12-08.md)；
> libslvs 仅纯 SaaS worker）；迁入 imodel-native 需另立 ADR。本文保留为评估输入。**
> 范围：草图、约束、参数化特征建模、完整特征树的实现原理、数据模型、执行器、
> 身份/依赖、undo/rebuild，以及“技术路线是否合理、是否达到 Onshape 级专业方案”。
> 本文**不以功能数量评价成熟度**；FeatureType/工具入口数量只作规模参考。
> 证据：公共仓代码/测试/文档 + 私有后端只读审计（只描述类别/行为，不写私有路径、
> 密钥、原始日志或 native 证据）。未运行新栈/e2e。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
> 术语：本文的“失败零变更”仅指**命令校验/预览事务**不得留下半写；已保存特征的
> **rebuild 失败必须持久 fault/诊断/release blocker**，不能用“零变更”掩盖 fault；
> EDE propagation 异常按 session-fatal 处理。

## 0. 结论摘要

### 0.1 一句话判断

**底座与接缝方向正确，但当前是“可扩展的 Part Studio 原型”，不是 Onshape 级
专业建模平台。** iModel/BIS + EDE、单一 `FeatureOp` 写管道、`params` 事实源、
solver-neutral 边界、fail-closed 外部引用、事务/lease，都是真实资产；但
**身份、特征执行器/特征树、契约版本化、undo/cache** 四个结构层没有闭环。
继续“加 FeatureType/加 UI”会系统性返工。

### 0.2 分领域判定

| 领域 | 判定 | 依据（详见后文） |
|---|---|---|
| iTwin/iModel/BIS + EDE 底座 | **方向正确，保留** | 文档/事务/briefcase/changeset/关系图是真实底座；EDE 存储层可表达 DAG |
| `FeatureOp` 单一写管道 + `params` 事实源 | **方向正确，保留** | 单一写路径、事务、失败保留旧几何、lease/scope 已存在 |
| 草图/约束 | **部分（solver-backed 子集，身份不稳）** | 5 实体/19 约束；局部整数 ID、面积排序 region；同步 libslvs；过约束整体拒绝；undo 不闭环 |
| 特征建模 | **部分（线性单输出执行器）** | 21 类型真实 evaluator，但单输出、单 body 单源、`orderKey` 线性执行；无端口 |
| 完整特征树/历史 | **缺失/严重部分** | 扁平 `FeatureTreeEntry`；append-only insert、tail-only delete；无 rollback/paused regeneration；reorder 实际不可用 |
| 契约/身份/版本化 | **违反（Critical）** | 无 manifest 执行、无 `paramsVersion`、无端口、拓扑/region/草图身份未闭环 |
| Undo/cache/预览 | **部分（D20 修复了部分缓存；C3/C7 仍开放）** | native tx 与 OpLog 两套；push 清 undo；草图 op 不可逆；C7 未接入产品命令 |
| 数据管理（configs/tabs/refs） | **缺失（特征树依赖它）** | 无 typed tabs/version graph/configs/Where Used；特征树/装配不能建在错误身份上 |

### 0.3 路线是否合理？

**条件性合理（conditional yes）。**

- **合理的是底座和接缝**：iTwin/BIS/EDE、FeatureOp + params、solver-neutral、
  fail-closed 外部引用、事务/lease、manifest-first 方向。这些不需要换底座。
- **不合理的是把当前应用层执行器/树契约当成“可无限加特征”的基础**：当前
  L2 执行器是“单输出、单 body 源、线性 `orderKey`、tail-only 删除”，L1 树契约
  没有 ports/history position；这不是加几个 FeatureType 能补齐的。
- **可达到专业级，但有条件**：先完成身份/契约（D17/D19）、端口与执行器/树
  （D11）、undo/cache（D20）、数据最小集（D15/D18）、求解器契约（D21），再恢复
  功能广度。否则，局部整数 ID/面积索引/单输出会被更多数据固化，变成事实上的
  单行道。

### 0.4 直接回答“有没有达到 Onshape 级专业级方案”

**没有。** 不是“功能少所以没达到”，而是：
- 身份在正确性层面不成立（W4 真实复现 11 类静默改指）；
- 特征树不是可编辑历史（无 rollback/中间插入/删除/重排/多输出端口）；
- 契约没有版本化/单一来源（无 `paramsVersion`、无 manifest 执行、树 DTO 无 ports）；
- undo/cache/preview 不是单一语义（草图 op 不可逆、push 清 undo、C7 未接产品）；
- 数据管理最小集（typed tabs/config/version refs）缺失，Phase 2 装配会被反推。

如果完成本文第 6 节的架构阶段，路线可以达到专业级；如果继续按功能广度推进，
则不具备专业级基础。

---

## 1. “Onshape 级专业”的判定口径

专业级不是工具数量，而是模型在以下压力下仍正确、可编辑、可重建：

1. 身份变化：删除、重编号、split/merge、复制/镜像、几何类型变化；
2. 历史变化：rollback、suppress、insert/delete/reorder、re-apply；
3. 配置变化：参数/抑制/可见性按 configuration 变化；
4. 外部引用变化：面/边/平面/草图/派生文档/版本/配置；
5. undo/redo/autosave/pull，包括 Agent 批量操作；
6. 冷重开、迁移、确定性重建；
7. multi-body / multi-output；
8. 多用户/session 所有权与审计。

**Feature breadth** 是工具/分支数量；**route correctness** 是身份、依赖、事务、
版本、契约层能否吸收这些广度而不改变语义。本文只评价后者。

### 1.1 专业级不变量检查表

> 状态：**Met** = 当前主链满足；**Partial** = 部分路径满足；**Violated** = 存在
> 静默错误/关键路径未闭环；**Absent** = 数据模型不存在。Hard = 违反即模型可能
> 静默错误或不可编辑；QA = 可以分阶段达成的质量属性。

| ID | 不变量 | 类型 | 状态 | 关键证据 |
|---|---|---|---|---|
| S1 | 草图 definition（entities/constraints/dimensions/plane/refs）是唯一事实源；已解坐标/region/projection 是派生 | Hard | **Partial** | params 是事实源，但已解坐标与定义同存 params；特征求值用最后持久化解，读面另做诊断重解 |
| S2 | 草图实体/约束有跨编辑、删除、复制、undo、冷开稳定的 ID；下游不得用局部整数/位置解析 | Hard | **Violated** | 前端 `max(id)+1` 分配局部整数；W4 孔点 ID 复用案例 |
| S3 | 约束系统有通用 DOF/under/over/redundant/conflict 语义与驱动/从动尺寸 | Hard | **Partial** | 有 `status/dof/failedConstraintIds`；过约束整体拒绝，`conflictingRank` 未真正排序；无 Constraint manager/Profile inspector |
| S4 | 尺寸/表达式/单位是统一模型；驱动/从动、9 类尺寸族、负值/放置语义一致 | Hard | **Partial** | 尺寸是 constraint kind；数值/表达式两条写路径；无 units/tolerance；表达式仅算术 |
| S5 | region 有稳定身份/签名；下游引用 region identity，不用面积排序下标 | Hard | **Violated** | `SketchRegionDto` 无 regionId；`regions[]` 下标=面积降序；W4 area flip/split/merge 案例 |
| S6 | 草图平面/面关联是依赖：跟踪源、重建或显式 detached；不得静默快照 | Hard | **Partial/Violated** | `SketchPlaneDto` 是快照；仅 cPlane 记录 `sourceFeatureId`；模型面草图无 face/body source |
| S7 | 外部引用是持久、作用域化、fail-closed 的依赖 | Hard | **Met（好）** | `externalRefs[]`、14 个错误码、快照/修订/守卫；这是全栈做得最专业的部分 |
| F1 | Feature `params` 是事实源；几何/缓存/显示是派生；给定 params+kernel+config 确定 | Hard | **Met*** | 主链正确；但缓存无 paramsVersion/config/revision，失败时可保留旧几何 |
| F2 | 每个特征声明 inputs/outputs/portId/structural keys；下游引用 `{featureId, portId}`；每端口单生产者 | Hard | **Absent** | `FeatureTreeEntry` 只有 id/type/orderKey/suppressed/status/params/name；无 ports |
| F3 | 执行是依赖 DAG；不得读取未声明边的源缓存；cycle/缺失/scope fail-closed | Hard | **Partial** | EDE 存储可表达 DAG，但 planner 按 `orderKey` 线性；pattern/mirror 直接读源缓存且无源边 |
| F4 | Boolean/merge/multi-body 语义显式：New/Add/Remove/Intersect、merge scope、keep tools、消费状态 | Hard | **Partial** | body 级多 body 与 consumed 标记存在；单 body 单源/写回是硬约束 |
| F5 | 多输出是独立端口：split 双侧、mirror new-body、pattern 实例、composite；下游可分别消费 | Hard | **Absent** | split 单侧、mirror 无 new-body 端口、pattern 并成一个 body；多目标缓存是特例 |
| F6 | 结构键不可静默 update；结构编辑走 delete/rebuild 或专用 op | Hard | **Partial/Violated** | 手工结构守卫；pattern/mirror 源列表无通用守卫，可经原始 RPC 改 |
| F7 | preview/commit 共享 validate→plan；preview 零副作用；失败零变更；结果含 outputs/receipts/warnings | Hard | **Partial** | 冷 preview fail-closed（D20）；热 preview shadow；但 preview 复制校验、commit 可 `ok` 且 `status=1` |
| F8 | params 版本化/严格 schema/迁移/旧 fixture/回滚 | Hard | **Absent** | 无 `paramsVersion`；feature/sketch 均无迁移协议 |
| T1 | 特征列表是持久、类型化、有序的树；显示顺序与依赖顺序分离；Parts/Curves/Surfaces 是投影 | Hard | **Partial** | 持久行有 id/type/orderKey；但 DTO 扁平、无 graph/ports；显示顺序=执行顺序 |
| T2 | Rollback bar 是执行游标：按位置重建；编辑回到创建状态；Final 预览完整结果 | Hard | **Absent** | UI 只有禁用的“回滚”与空装饰条；无执行游标 |
| T3 | Suppression 是一等状态：级联/显式失败；config 抑制 | Hard | **Partial** | 普通特征传上游缓存；NEW-body/boolean 抑制冻结旧几何，不重算下游 |
| T4 | 任意中间 insert/delete/reorder，受依赖守卫；tail-only 不专业 | Hard | **Violated/Absent** | insert 永远 append；delete tail-only；reorder 契约存在但 UI 无入口、纯链非恒等排列非法 |
| T5 | 树包含所有建模对象（sketch/feature/variable/composite/derived/MC/folders），表是投影 | Hard | **Partial** | 树有 feature/sketch；variables 是独立表；无 typed rows/folders |
| T6 | Configurations 是求值上下文：参数/抑制/可见性/属性变化；cache key 含 config | Hard（若在 Phase 1） | **Absent** | 按钮占位；仅保留 `configId`；无 config set/evaluator/cache key |
| T7 | In-context/derived 用 snapshot+manual update、版本 pin、stale marker、无环 | Hard | **Absent** | 草图仅同文档；version-ref flag OFF 且无消费者 |
| E1 | 同 params+kernel/format+config → 同结果；冷开确定、版本目标 | Hard | **Partial** | 小 fixture 有冷重建测试；无 kernel/format tag、无 paramsVersion、无 200/1000 基线 |
| E2 | 依赖驱动缓存失效：edit/pull/native undo/external change 后不返回陈旧几何 | Hard | **Partial** | D20 已修 native undo/redo/pull 的显式失效与冷 preview；cache key 仍仅 `db.key` |
| E3 | **history-ordered DAG**/cycle 检测/失败隔离/状态；`historyPosition` 是执行序，`treeIndex` 不得重排 | Hard | **Partial** | dirty BFS 存在；当前按 orderKey 执行；缺 ports/history/rollback；async kernel 串行 |
| U1 | 一个用户可见操作=一个 undo 单元；push/autosave 不静默破坏 undo | Hard | **Violated/Partial** | native tx 与 OpLog 两套；push 清 native undo（C3 只提示边界，X-15 open）；草图 op 不可逆 |
| U2 | 原子组/失败零变更/取消零变更；undo 覆盖草图+依赖特征 | Hard | **Partial** | C7 `applyOpGroup` 服务/RPC 存在；普通产品命令/草图未用；取消编辑不回滚已提交子工具 |
| U3 | undo 所有权 per user/session/tab；多用户隔离 | Hard | **Partial** | 单写者；OpLog 作者过滤；无多用户 undo |
| U4 | opId/base version/idempotency/receipt/audit；重试不重复 | Hard（AI/Agent） | **Absent** | FeatureOp 无 opId/baseChangeset/user；重试可重复插入 |
| X1 | 单一 manifest 生成 schema/form/ports/AI/MCP/i18n/tests；hash/version 握手 | Hard（扩展性） | **Absent** | manifest v0 Proposed；21 类型手工注册；FeatureDialog 6,761 行手写；无运行时握手 |
| DT1 | typed tabs + version graph + configs + references/Where Used | Hard（专业数据） | **Absent** | 无 `LubanTab`/tabDir/version graph/configs/reference consumer |
| DT2 | units/frames/plane transforms 版本化一致 | Hard | **Partial** | 世界系米制、草图局部 2D；无单位模型 |

> S1/F1 标 `Met*` 是因为“params 是事实源”成立，但已解坐标/失败旧几何/无版本
> 使事实边界仍有 caveat；不是完全干净。

---

## 2. 当前架构地图

### 2.1 草图主链

```text
平面选择（基准/cPlane/模型面快照）
  → insertSketch {entities:[], constraints:[], plane?}
  → 后端预校验/预求解（事务前）
  → LubanSketch 元素 params={entities,constraints,plane?,externalRefs?}
  → 前端草图模式；每个绘图/约束工具提交 updateSketch（整表覆写）
  → 后端表达式物化/外部引用规划/归一化/严格校验/同步 native 求解
  → 成功：EditTxn 写 params+solved 坐标 + OpLog + save（可能 push）
  → EDE：sketch → 消费特征 FeatureDrives → 特征求值 → body 几何
  → getSketch/getFeatureTree/getBodies 读面
```

**关键事实**：草图定义和**最后一次已解坐标**同在 params；特征求值直接使用
persisted 坐标，不重新求解（PIERCE/外部引用等例外）。`getSketch` 读面会重新
求解以报告 status。这意味着**诊断状态与下游实际消费的几何可能不一致**：读面可
报 `conflicting`，而下游仍用旧解构建。不是理论问题，而是当前数据模型的直接结果。

### 2.2 特征主链

```text
UI（FeatureDialog/树/画布）
  → useFeatureSystem.applyOp/applyOps/previewOp
  → LubanFeatureRpcInterface（lease/scope/session）
  → FeatureRpcImpl（authz）
  → FeatureService：validate/plan（zod/表达式/结构守卫/目标 body/链）
  → EditTxn start
  → preEvaluateDirty：FeatureDrives 脏闭包，按 orderKey 串行求值
  → EDE saveChanges：onFeatureNode/onBodyNode → writeBodyFromCache
  → 持久化 BodySolid 几何
  → autosave 20s → pushChanges → Hub changeset
  → getFeatureTree/getBodies/getSketch/getMassProperties
```

**事实/派生**：Feature 行 + params 是设计事实；`FeatureDrives` 是未类型化依赖边；
body 几何是派生但持久化；`FeatureOutputCache` 是进程内派生；region 是派生；
`FeatureTreeEntry` 是投影。事实模型方向正确，但边界是多孔的：失败时保留旧 body
几何、缓存/几何无 revision/checksum。

### 2.3 当前特征树

- 公共 DTO：`FeatureTreeEntry {id, featureType, orderKey, suppressed, status,
  params, name?}`（`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1199-1209`）。
- UI 按 `orderKey` 排序；无依赖边/ports/inputs/outputs；`params: unknown`。
- “显示依赖项”“回滚到此处”是禁用项；rollback bar 是空装饰（`FeatureTree.tsx`
  相关行）。
- 变量是独立表，不是树行；sketch 行的位置由后端从 OpLog 插入计数推导
  （`featureCount + 0.5`），不是持久树位置。
- 结构上是**扁平列表 + 隐藏图**，不是 Onshape 的可编辑历史树。

### 2.4 真实资产（不要推倒重来）

- iModel/BIS 文档、事务、briefcase、changeset、EDE 关系图；
- 单一 FeatureOp 写管道、write lease、scope、fail-closed 校验；
- 真实 kernel evaluator 与 body 多 body/消费标记；
- solver-neutral 接口（虽然契约仍是 solver-shaped）；
- 外部引用 `externalRefs[]` 的持久化/fail-closed 模式；
- D20 的 native undo/pull 缓存失效、C7 的 operation group 服务/RPC；
- checkpoint/Named Version/只读版本打开的窄闭环。

---

## 3. 草图/约束深评

### 3.1 数据模型

- **实体 5 类**：point/line/circle/arc/三次 spline；无 ellipse/elliptical arc/
  conic/text/N 点样条/多边形实体等。
- **约束 19 kind**：coincident/horizontal/vertical/parallel/perpendicular/equal/
  distance/radius/diameter/concentric/angle/length/midpoint/tangent/offset/fixed/
  mirror/symmetric/slotWidth；与 Onshape 15 手动约束不是 1:1（normal/curvature/
  flow 缺失；offset/mirror/slotWidth 是工具派生）。
- **尺寸**：是 constraint kind，不是独立对象；只有 distance/radius/diameter/
  length/angle/offset/slotWidth 可带 value；driven 支持；无弧长/草图到平面/
  中心线/样条尺寸/公差/单位。
- **表达式**：约束上的 `expression`，写入时物化为 value；求值器仅算术，无单位/
  函数/幂；变量每 Part Studio，不是文档/配置级。
- **region**：`{area, outerEntityIds, holeEntityIds?, outerBoundary?, holeBoundaries?}`；
  无 regionId/signature/revision/loop role/direction；下标即身份。
- **平面**：世界系 origin/normal/xDir 快照；仅 cPlane 记录 `sourceFeatureId`；
  模型面草图无 face/body/source 跟踪。
- **外部引用**：持久 `externalRefs[]` + 14 个 fail-closed 错误码；这是专业级
  身份做得最好的部分。

### 3.2 求解器

- **同步、in-process 的 libslvs**：`SketchSolver.solve()` 单个窄接口，消费者不
  直接 import libslvs；但执行模型是同步 native 调用，阻塞 Node 事件循环，不能
  放 worker（libslvs 进程全局状态）。
- **契约是 solver-shaped，不是通用 IR**：约束翻译会做组合展开（offset/mirror/
  slotWidth/arc 等），并冻结 libslvs 的 4 态、DOF、failed-handle、初始值/拖拽、
  首点锚定等语义；换绳墨需要语义级 conformance，不是换 adapter。
- **约束子元素绑定依赖当前坐标**：arc 端点/切线侧/offset 侧等由最近点选择，
  未持久化；重解后可能改绑到另一子元素。这是“身份”问题的一部分，不只是 ID 问题。
- **DOF/冲突**：有 status/dof/failedConstraintIds；`conflictingRank` 未真正排序；
  redundant 只标记、UI 不消费；过约束整体拒绝，Onshape 可接受为 driven/红色
  诊断状态（当前写模型无法表达“接受并诊断冲突”）。
- **大草图**：无 p50/p95、无 1k 实体/5k 约束证据；每次读 re-solve、每次编辑全量
  re-solve、每次求值重算 region；2^14 约束句柄上限是唯一已知上限。
- **交互语义**：端点自动焊接 1.0 mm 容差；约束拾取默认无限距离，远点击可能
  绑定最近实体。这两者是专业草图体验/正确性的风险，不只是 UI 细节。

### 3.3 身份与静默改指（最高风险）

W4 已在真实 StandaloneDb + solver + FeatureOp/EDE + native 路径复现 11 类
静默改指，代表性场景：

| 场景 | 结果 |
|---|---|
| 面积顺序翻转，`regions:[0]` | 环 25.717 → 盘 20.357 mm³，status 0 |
| 冷重开 | 同错误目标，status 0 |
| 删除被选 loop | 25.717 → 6.283，status 0 |
| split/merge region | 32 → 16 / 16 → 32，status 0 |
| boolean/revolve region 翻转 | 体积改变，status 0 |
| 孔 `pointIds` + ID 复用 | 孔位置移动，体积不变、质心变，status 0 |
| 跨草图 `endVertexRef` | 删除顶点草图后仍 status 0 旧几何；冷开 status 1 但旧几何仍可读 |
| 实体集签名 | 圆+弦两 region 同 outer set、同面积、同方向 → ambiguous；对称圆+三次 spline 仍 ambiguous |

结论：**局部整数 ID + 面积排序 region 不能作为下游特征的事实引用**。实体集签名
不够；完整覆盖需要 extractor fragment/方向签名 + 精确 resolver/fail-closed。
Kernel FaceId 不是 sketch region ID（split 继承、boolean multi-hit、merge/reuse）；
若要求对称/多交叉 spline 唯一，另立 M5 持久 loop/face/region 或由 ARB 签字把该类
排除出 “full”。不要现在冻结一个已知不完整的签名，也不要用 kernel FaceId 兜底。

### 3.4 平面/面关联、撤销、版本

- 模型面草图是**平面快照**；面移动/删除不会传播，也不会自动 detached/状态。
- cPlane 被引用时禁止编辑/删除，而不是参数化传播。
- **无 `paramsVersion`**；未知可选键可能被旧 reader strip；无旧库 fixture/迁移。
- 草图工具提交是逐个工具的事务；草图会话结束不分组；取消编辑不会回滚已提交的
  子工具（取消新建会删除壳）。
- 原生 undo 文档级；草图 op 不可逆；20s autosave push 清 native undo；C7 操作组
  存在但未接入草图工具；无 revision/ETag，整表覆写可 last-writer-wins。

### 3.5 草图判定

**路线可修复，不是换底座。** 需要的是：
1. identity v2（stableId + extractor region signature/regionId + 依赖索引；
   持久 loop/face 仅 M5 后选项、需 ARB）；
2. 语义化 solver 契约（通用 IR + conformance + DOF/冲突策略 + 性能/async 决策）；
3. 统一尺寸/表达式/单位/版本化；
4. 平面/面关联与外部引用同等级别的持久依赖；
5. 会话级 undo/取消/预览/ETag。

**单行道/高风险**：region 完整身份（extractor 签名 + fail-closed；若要求
对称/多交叉 spline 唯一，需 M5/内核 loop/face）；solver 同步 in-process 执行模型；
legacy 参数迁移越晚越不可逆。

---

## 4. 特征建模与特征树深评

### 4.1 树与图

- 持久模型有 `FeatureDrives` 边（feature→feature、sketch→feature、feature→
  sketch、feature→body），可表达 DAG；但公共树 DTO 是扁平列表，不带边/ports。
- **插入永远 append**（`nextOrder = last+1`）；无 insert-at-position。
- **删除 tail-only**（单 body 链尾；多 body 各自 body 尾）；中间删除不可用。
- **reorder** 契约存在，但 UI 无入口；纯链非恒等排列被依赖守卫拒绝；sketch 行
  不随 feature reorder 移动（其位置来自 OpLog 计数）。
- **rollback** 无实现：UI 禁用项/空装饰；无 paused regeneration。
- **suppression**：普通特征传上游缓存；NEW-body/boolean 抑制冻结旧几何，不按
  Onshape 语义重算下游。
- **variables** 是独立表，不是特征树行；树的完整模型对象集不成立。

### 4.2 输出/端口/多输出

- **无 ports**：`FeatureTreeEntry` 无 inputs/outputs/portId；下游引用混合使用
  `sketchId`、`bodyKey`、裸 topology id、`sourceFeatureId`、隐式“唯一 body 源”。
- **单输出写回**：单目标缓存是 `featureId → entries[]`；`writeBodyFromCache`
  要求恰好 1 个 incoming feature + 1 个 BRep entry。多目标特征用另一张
  `featureId → bodyId → entries` 缓存，是特例，不是端口模型。
- split 只支持单侧；mirror 无 new-body 输出；pattern 把实例并成一个 body；
  boolean keep-tools 不是可消费端口；composite 多 body 输出不是通用能力。
- 因此“split 双侧、mirror new body、pattern 下游消费、composite 下游消费”
  **不能靠加 UI 补齐**，需要端口/多输出执行器。

### 4.3 隐藏依赖

- `featurePattern`/`featureMirror` 通过 `sourceFeatureId(s)` 直接读源缓存；
  插入时不建对应 `FeatureDrives` 源边，也无 Part Studio scope 校验；源列表在
  UI 只读，但服务层 `updateParams` 可经原始 RPC 修改。
- 后果：dirty 闭包/删除/重排守卫看不到这条依赖；跨 Part Studio 源在缓存热时
  理论上可被原始 RPC 指向（未执行验证，但代码审计无 scope guard）。
- 这直接违反目标架构“禁止隐藏 cache 引用”。

### 4.4 重建/缓存/预览/失败

- **增量**：warm edit 用 FeatureDrives BFS 脏闭包 + `orderKey` 串行求值。
- **冷重建**：cache 缺失时 `rebuildAll` 全链求值并重写 body，创建 `cold rebuild`
  事务。
- **变量更新**：全 Part Studio `rebuildAll`；变量提交后重建失败可 `ok:false`
  但变量已保存（部分成功语义）。
- **D20 后的缓存**：native undo/redo/pull 成功会显式失效 cache；冷 preview
  fail-closed；warm preview shadow-only。残留：cache key 仅 `db.key`，无
  paramsVersion/config/revision；同 key 外变更未测；无 per-key eviction。
- **preview/commit**：共享 evaluator/kernel，但 preview 复制校验逻辑而非共享
  validate/plan；commit 可在插入后求值失败时返回 `ok:true` 且 feature status=1、
  保留旧 body；无 output/body receipt、warnings 数组、结构化诊断。
- **性能**：无 200/1000 特征冷开 p50/p95；dirty 闭包 O(edges+features)；async
  kernel 串行；无 per-feature regenerate time/paused regenerate。

### 4.5 特征树判定

**底座存储不是死路；应用层是。** EDE 存储可表达 DAG，FeatureOp 门面可保留；
但当前 L2 planner/evaluator/cache/writeback 与 L1 tree/history 契约需要
**有界但真实的替换**：
- ports/多输出/history-ordered 执行（`historyPosition`；DAG 只做依赖校验/失效，D-03 A）；
- 任意 insert/delete/reorder/rollback/suppression；
- 共享 preview/commit plan、失败 receipt；
- tree DTO 带 inputs/outputs/history position/诊断。

这不是“再加 20 个 FeatureType”能解决的；继续加会扩大隐藏依赖和迁移债务。

---

## 5. 路线判定、资产与单行道

### 5.1 应保留的决策

1. iTwin/iModel/BIS 作为模型/文档底座；
2. `FeatureOp` 单一写管道 + `params` 事实源；
3. 几何派生、失败零变更、lease/scope；
4. solver-neutral 边界（但契约要升级为语义 IR）；
5. fail-closed 外部引用；
6. EDE 关系图存储（但 planner 要升级为端口/DAG）；
7. manifest-first、typed tabs、TopologyRef、checkpoint/NV 的方向；
8. D20 缓存失效与 C7 操作组切片（还需接入产品命令/草图）。

### 5.2 结构性阻塞

| 阻塞 | 性质 | 影响 |
|---|---|---|
| 局部整数 ID + 面积排序 region | **数据完整性 Critical** | 下游特征静默改指；继续加特征会扩大错误面 |
| 单输出、单 body 源、`orderKey` 线性、tail-only | **执行器结构 Critical** | split 双侧/mirror new-body/pattern 实例/任意历史编辑无法增量补齐 |
| 扁平树 DTO（无 ports/history/diagnostics） | **契约 Critical** | UI/Agent/MCP 无法表达真实特征树 |
| 无 manifest/paramsVersion/单一契约源 | **契约 Critical** | schema 漂移/旧数据风险/多注册点 |
| 隐藏 pattern/mirror cache 依赖 | **正确性 High** | 重排/删除/scope 守卫失效 |
| 两套 undo + push 清 undo + 草图不可逆 | **语义 High** | 用户/Agent 历史不可信；P0-10 风险 |
| 无 typed tabs/configs/version refs | **数据层 Critical** | 特征树配置/装配/PDM 无地基 |

### 5.3 加法式 vs 单行道

**加法式但面宽**：
- stableId/RegionRef/paramsVersion/依赖索引/平面源跟踪；
- 实体/约束/尺寸族扩展、诊断 UI；
- server sketch preview/ETag/operation group；
- manifest 生成/端口信封（在现有 FeatureOp 门面后）。

**近似单行道/需早期决定**：
- **完整 region 身份**：extractor fragment+方向签名可覆盖多数；对称/多交叉
  spline 需 M5 持久 loop/face/region 服务（或 ARB 签字 fail-closed），
  **不是** kernel FaceId；不要把已知不完整签名冻结成最终契约。
- **solver 执行模型**：同步 in-process libslvs；改 worker/async 会改服务调用图。
- **solver 替换（绳墨）**：窄接口降低重写，但 4 态/DOF/锚定/初始值/内部展开
  都是语义；必须 conformance suite。
- **legacy 参数迁移**：越晚引用越多，不可恢复集越大。
- **undo/session 所有权**：推迟到 Agent/MCP 批量操作后会形成第二个变更面。

**结论**：底座可保留，L2 执行器/L1 树契约需要“有界替换”，不是全平台推倒；
但如果在身份/契约前继续堆特征，局部 ID/面积索引/单输出会被数据固化，变成
事实上的单行道。

---

## 6. 架构优先的开发路线

> 这是路线建议，不是排期承诺；不替代 AIRR/ADR/Gate。当前用户已暂停新功能实现，
> 本路线只用于决定“先修什么”。

### 6.1 阶段

| 阶段 | 时间量级 | 内容 | 退出条件 |
|---|---:|---|---|
| **Stage 0a 决策/核心语义** | 1–2 周 | 冻结功能广度；D17/D19/D11/D20/D15/D18/D21/D23；S1–S4/N1/N3/N5；ADR/AIRR；登记 owner | 决策有失败判据/回滚；无新功能代码；S3 产品 pre-EDE L2 集成（real geometry 已测）、S4 真实 hub push 未关 |
| **Stage 0b 完整证据/冻结门禁** | 2–4 周 | S5–S9/K1/N2/N4/N6/N7/N8/N9/N10/N11；GPL artifact/legal/SBOM；真实 Hub；S6 产品 gate（inventory 已完成）；S3/S7/S8 real-geometry harness（product pre-EDE seams BLOCKED） | N4 枚举契约（59/417 + 47/152，failed IDs 全一致）已过；N9/N10 产品集成、N8 生产、S6 产品 gate、S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle（real geometry 已测，seams BLOCKED）须 0b 关闭（严格指令不得延后）；K1 schema/BIS/freeze、N7/GPL（N6 转未来 backend）、真实 Hub、schema/owner/ARB 未关则 **Stage 1 NO-GO** |
| **Stage 1A 身份/契约 + solver 子集双跑** | 4–8 周 | stableId、RegionRef（extractor fragment+方向+regionId；kernel loop/face 仅 M5 后选项）、依赖索引、平面/面源、paramsVersion、manifest、native solver 代表子集双跑、split 两 ports 垂直切片 | W4 11 类 R1 + 签名碰撞唯一或 fail-closed；0 silent retarget；manifest 21/21+sketch；代表子集双跑；无 GPL 进入 imodeljs.node |
| **Stage 1B（历史口径，已被 2026-12-01 严格指令覆盖）** | 另 4–8 周，需 owner 重估 | N8 生产 worker、N9/N10 产品集成、规模/故障矩阵 | 须先在 0b 关闭；不得延后到 1B，也不得塞进 1A 承诺；N4 枚举契约已关闭 |
| **Stage 2 端口/执行器/历史 + 草图/特征语义** | 8–12 周 | inputs/outputs/ports、legacy `main`、history-ordered DAG（非拓扑重排）、多输出、任意中间 insert/delete/reorder、rollback cursor、suppression 级联、共享 preview/commit、cache/undo 统一；21 实体 × 15 约束/尺寸/单位/诊断/1A/1B 矩阵 | 双端口 split/mirror 下游消费；中间编辑/回滚/抑制 e2e；一组=一次 undo；push/pull 边界；无 stale cache；每家族七维证据；冷开可复现 |
| **Stage 3 1C 子系统** | 按独立 ADR | 曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格；各自 kernel/license/data/acceptance | 不阻塞 1A/1B；不混入主执行器；独立证据 |
| **Stage 4 数据/config/装配/PDM** | 并行后置 | typed tabs、version refs、config 求值/cache、occurrence/part identity、MCP manifest、Drawing/PDM/Release、HA/DR | 一个真实版本 pin、一个 config override；装配 schema 预留；按 G1/G2/G3 |

### 6.2 退出不变量（可测试）

1. **0 silent retarget**：删除/重编号/area flip/split/merge/镜像/冷开/undo 后，
   下游引用要么解析到同一几何，要么 fail-closed；不得“最近/面积/位置”回退。
2. **manifest/paramsVersion 单一来源**：21 类型 + sketch 全覆盖；unknown version
   拒绝；旧 fixture 可读；hash 可复现。
3. **端口/多输出**：至少 split 双侧与 mirror new-body 两个输出可被真实下游消费；
   每端口单生产者；无隐藏 cache 读。
4. **历史/树**：中间 insert/delete/reorder、rollback、suppression、pause/Final
   有真实执行语义；树 DTO 带 inputs/outputs/history/diagnostics。
5. **undo/事务**：一个用户动作=一个 undo；失败零变更；push/autosave 边界显式；
   preview 零副作用；`opId/idempotency` 进入 Agent 路径。
6. **缓存/冷开**：pull/native undo/edit 后无陈旧几何；冷开确定；有 200/1000
   特征规模基线后才宣称性能。
7. **证据**：七维 + 真实栈；不以 FeatureType 数量/入口 gated 当成熟度。

### 6.3 明确的非目标

- 不在 Stage 1/2 前新增特征族、MCP 工具、1C 子系统或 Assembly/Drawing UI。
- 不把“21 个 FeatureType”“5 个草图实体”当 Onshape 级证据。
- 不把 gated 入口当 planned/full；不把 checkpoint 当 save ack。
- 不在 typed tabs/version refs/config 前做 config-aware PDM/BOM/Release。
- 不用近似签名冻结 region 身份；歧义必须 fail-closed。
- 不宣称 Onshape 全量/实时协同/生产 HA。

---

## 7. 风险与未知

| ID | 风险 | 严重度 | 控制 |
|---|---|---|---|
| R1 | 草图/region 身份不稳，继续加特征扩大静默错误 | Critical | Stage 1 stableId/RegionRef/依赖预检；0 silent retarget 证据 |
| R2 | 特征执行器单输出/线性/tail-only，无法表达专业树 | Critical | Stage 2 端口/DAG/历史；双端口垂直切片先证明 |
| R3 | 契约无版本/单一来源，schema 漂移 | Critical | Stage 1 manifest/paramsVersion/hash；旧 fixture |
| R4 | undo/cache/push 两套语义，用户/Agent 历史不可信 | High | Stage 2 统一操作组/revision/opId；C3/C7 接入 |
| R5 | 隐藏 pattern/mirror 依赖/跨 scope 源 | High | 显式边/scope 守卫/结构键不可变 |
| R6 | 同步 solver/大草图性能/绳墨替换 | High | D21 语义 IR/conformance/worker 决策/基准 |
| R7 | region 完整身份可能需要内核 loop/face ID | High | 先做 fragment+方向切片并 fail-closed；不冻结不完整签名 |
| R8 | 数据管理缺失反推特征树/装配 | Critical | Stage 4 typed tabs/version/config 最小集 |
| R9 | 1C/曲面/钣金/MBD 内核/许可未决 | High | 独立 ADR/许可；不阻塞 1A/1B |
| R10 | 范围再次以功能广度优先 | High | Stage 0a/0b 硬门；owner/ARB 决策；账本诚实 |

**Unknown / Not run**
- 大草图/200–1000 特征冷开 p50/p95、内存/事件循环；
- 真实浏览器 UI 身份/cache/pull 路径；
- EDE 作为多输出 DAG 执行器在规模下的行为（**Rejected alternative / 历史评估**：
  D-02 A 规定 EDE 仅存储/通知，D-03 A 规定执行按 history-ordered；不再是待验证目标）；
- region 对称 spline/镜像类的完整身份；
- 绳墨/第二 solver adapter 的语义一致性；
- configurations/in-context/derived 端到端；
- 1C 曲面/钣金/MBD 的内核/许可；
- 多用户/HA/PDM。

---

## 8. 证据、边界与不宣称

### 8.1 主要公开依据

| 依据 | 用途 |
|---|---|
| `docs/architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md` | 既有总评估（身份/执行器/数据管理） |
| `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md:116-201,231-247` | 目标契约/端口/DAG/不变量 |
| `docs/architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md` | C1–C4/params/TopologyRef/typed tabs |
| `docs/architecture/FEATURE-MANIFEST-V0.md` | 21 类型封闭 manifest；未执行 |
| `docs/architecture/ADR-G2-02-output-topology-selection.md` | 单输出/无 ports 的已记录状态 |
| `docs/architecture/ADR-G2-04-session-command-undo-ownership.md` | undo 所有权/operation group 缺口 |
| `docs/architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md` | stableId/region 签名提案 |
| `docs/architecture/W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md` | 11 类静默改指/签名碰撞 |
| `docs/architecture/W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md` | C3/C7/D20 缓存/undo 证据 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1148-1209,1283-1456` | FeatureOp/树 DTO/草图 DTO/region/plane |
| `luban-cad/apps/web/src/modules/part-studio/hooks/{useFeatureTree,useUndoRedo,useAutoPush}.ts` | 扁平树/native undo/autosave push |
| `.../tree/FeatureTree.tsx` | 禁用 rollback/reorder/依赖 UI |
| `.../tools/sketch/*`、`internal/sketch-*`、`dialogs/SketchDialog.tsx` | 草图工具/整表提交/取消语义 |
| `docs/research/onshape-help-analysis/sections/{ps-sketch,ps-core,foundations}.md` | Onshape 草图/特征树/配置/历史语义 |
| `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md` | Part Studio 特征列表/回滚/pattern 概览 |

私有后端只读审计的结论仅以行为/函数类别呈现；不写私有路径、密钥、原始日志或
native 证据。

### 8.2 不宣称

- 不宣称当前是 Onshape 级专业平台、全量草图/约束/特征完成、完整特征树/历史、
  配置/装配/PDM/实时协同。
- 不宣称 G0/G1/G2/G3 通过；当前 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始。
- 不把本报告当 ADR/冻结/实现授权；任何实现仍须 AIRR/ADR/owner/ARB 与证据 gate。
- 工业级目标架构（特征图/树 + 原生约束求解器）见
  `INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`。
- 不把 FeatureType/工具数量、gated 入口、单测/局部 canary 当作专业级完成证据。
