# 工业级云 CAD 目标架构与模块实施计划（iModel/BIS/EDE 底座，2026-12）

> 状态：**Proposed Architecture / Implementation Plan；不是 Gate、不是冻结、不是实现授权。
> 已由 `ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` 修正**（历史有序 DAG、
> EDE 非执行器、实例/part/config/fault、原生 solver 边界），以修正版为准。
> **状态更新（2026-12-08）：route-validation/历史输入；执行计划已被 MAP v2.1
> （[MODELING-ARCHITECTURE-PROGRAM-2026-12.md](./MODELING-ARCHITECTURE-PROGRAM-2026-12.md)）
> 与 Phase 1 总计划（[PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代。本文保留为目标架构评估输入。**
> 目标：在 iModel/BIS/EDE 上构建 Onshape 级工业云 CAD；本文给出完整技术架构、
> 模块边界与每个模块的实现方案、数据/契约/原生 ABI、实施顺序和验收门禁。
> 约束求解器按“与 BRepCore/真形同等的一等原生子系统”设计：核心在
> **imodel-native**，绳墨未来也在 imodel-native 原生实现；上层只依赖语义契约。
> 证据：现有公共架构/评估文档 + imodel-native（PSBRepGeometry/BRepCore）与私有
> 后端只读审计；不写私有路径/密钥/原始 native 证据。未运行栈/e2e/ctest。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

## 0. 执行摘要

### 0.1 总体判断

**可以用 iModel/BIS/EDE 做工业级云 CAD 应用，但不能把 BIS/EDE 当 CAD 引擎。**
可行的方式是：

```text
iModel/BIS/EDE（文档/关系/事务/变更传播）
  + CAD 应用层（身份/契约/草图/特征图/历史/undo/数据）
  + 原生子系统（约束求解 + 几何内核，均进入 imodel-native）
```

当前实现是“可扩展 Part Studio 原型”：`FeatureOp`/`params`/事务/EDE 是正确资产；
但 L2 执行器/L1 树契约、身份、undo/cache、数据最小集、求解器 native 边界未闭环。
**如果按本文模块实施，路线可达到工业级；如果继续铺功能，会固化返工。**

### 0.2 三个不可妥协的架构决定

1. **iModel/BIS 是事实与文档底座，不是特征树引擎。** 特征图/端口/历史/rollback/
   suppression 由应用层实现；EDE 只做依赖存储与变更传播。
2. **特征树必须是 DAG + ports/多输出 + history cursor，不是 `orderKey` 线性链。**
   任意插入/删除/重排/回滚/抑制/多输出是 Phase 1 的架构要求，不是后续 UI 增强。
3. **约束求解器必须是 imodel-native 的一等原生子系统，和 BRepCore 同构。**
   不允许 node-gyp/JSON/同步 addon 作为长期边界；语义在 native backend，
   上层只调用 `SketchSolveClient`；libslvs 与绳墨都作为 native backend 替换。

### 0.3 模块地图

| ID | 模块 | 核心产出 | 阶段 |
|---|---|---|---|
| M0 | 文档/平台/版本 | BIS schema、typed tabs、version/checkpoint、事务/ACL | 0.5/1 |
| M1 | 身份与 schema | stable IDs、TopologyRef/RegionRef、body/part、迁移 | 0.5/1 |
| M2 | 契约/Manifest | manifest 单一来源、paramsVersion、shared DTO、握手 | 0.5/1 |
| M3 | 草图/约束 | 语义草图模型、工具、尺寸/表达式、region、诊断 | 1 |
| M4 | 原生求解器 | `iTwinConstraintSolve`、C ABI、Slvs/绳墨 backend、线程/许可 | 0.5/1 |
| M5 | 几何内核边界 | SolidKernel/BRepCore/PSBRep/真形、拓扑 ID、序列化 | 0.5/1 |
| M6 | 特征图 | FeatureNode/Port/Edge、DAG、多输出、缓存 | 0.5/1 |
| M7 | 历史/undo/树 | rollback/suppress/reorder、操作组、undo/push | 1 |
| M8 | 前端/Part Studio | viewer、工具生命周期、manifest 表单、树/预览 | 1 |
| M9 | 协同/会话 | per-session briefcase/Editor/undo、lease/ACL/归因 | 1/后续 |
| M10 | 数据管理 | version graph/config/reference/Where Used/PDM 边界 | 1/后续 |
| M11 | 装配 | Assembly tab、occurrence/part、mate solver、BOM | 2 |
| M12 | 验证/证据 | 账本、Onshape corpus、oracle、真栈/规模 | 全程 |
| M13 | 构建/发布/运维 | canonical native、ctest/CI、SBOM/provenance、DR/HA | 全程 |
| M14 | AI/MCP | manifest 生成工具、FeatureOp、HITL、幂等 | 1/后续 |

### 0.4 阶段总览

- **Stage 0a**：路线锁定/ADR/AIRR + S1–S4/N1/N3/N5（无功能代码）。
- **Stage 0b**：S5–S9/K1/N2/N4/N6/N7/N8/N9/N10/N11 + GPL/legal/真实 Hub/
  S6 产品 gate（inventory 已完成）/L2 产品/真实几何；N4 枚举契约（59/417 +
  47/152，failed IDs 全一致）已过，但 N9/N10 产品集成、N8 生产仍为 0b 未关项
  （严格指令 2026-12-01 不得延后）；未关则 Stage 1 NO-GO。
- **Stage 1A/1B**：1A 身份/契约 + 图/端口垂直切片（4–8 周）；1B 历史口径中的
  N8 production/N9-N10 产品集成已被严格指令前移到 0b 关闭；N4 枚举契约已过。
- **Stage 2**：Part Studio 1A/1B 全链编辑（草图/特征/树/undo/数据最小集）。
- **Stage 3**：1C 子系统（曲面/钣金/MBD）按独立 ADR。
- **Stage 4**：装配（Phase 2）、协同增强、Drawing/PDM/Release。
- **全程**：验证/证据、构建/发布/安全；功能广度不先于架构门禁。

---

## 1. 范围、目标与非目标

### 1.1 目标

- **Phase 1**：Full Part Studio（1A 草图/约束/基础特征；1B 数据复用/配置；
  1C 曲面/钣金/MBD 按 D1 owner 批准的范围），MCP 接口规格。
- **Phase 2**：装配（occurrence/part 身份、Mate、BOM）。
- **后续**：Drawing、Release/PDM、导入导出（许可允许时）、协作增强。
- **工业级**：任意特征树编辑、稳定身份、确定性重建、事务/undo、版本/配置、
  ACL/归因、可替换内核/求解器、可审计/可发布。

### 1.2 非目标（当前阶段）

- 不在架构门禁前铺 FeatureType/草图实体/1C/装配 UI；
- 不宣称 Onshape 全量功能/实时协同/生产 HA；
- 不做 FeatureScript、STEP/IGES/InterOp/healing（许可排除）；
- 不把 BIS/EDE 当特征树，不把 node-gyp 求解器当长期边界；
- 不把 1C 子系统当“几个 FeatureType”。

### 1.3 “Onshape 一样”的口径

**同一架构级别 = 可以；功能/体验完全一样 = 需要长期产品工程与验证。**
本文保证架构可承载；功能广度由后续 1A/1B/1C/2 波次逐步实现，不以功能数量
替代架构正确性。

---

## 2. 架构原则与不变量

1. **单一事实源**：BIS + `params` 是设计事实；几何/region/solved/cache 是派生。
2. **身份先于广度**：feature/port/sketch entity/constraint/region/body/face/edge/
   vertex/part/config/reference 都必须稳定、可迁移、fail-closed。
3. **端口的图**：每特征声明 inputs/outputs/ports/structural keys；下游引用
   `{featureId, portId}`；每端口单生产者；依赖 DAG。
4. **单一写管道**：FeatureOp/标准工具生命周期/事务；禁止第二套建模 API。
5. **版本化契约**：manifest 单一来源、paramsVersion、运行时 hash/版本握手、
   旧 fixture/迁移/回滚。
6. **原生可替换**：几何经 SolidKernel/BRepCore（未来真形）；求解器经
   `iTwinConstraintSolve`（libslvs/绳墨 backend）；上层不感知后端。
7. **失败封闭**：未知 schema/版本/引用/配置/求解状态显式错误；无静默回退。
8. **单一 undo/历史**：一个用户动作=一个操作组；push/autosave 边界显式；
   per-user/session 所有权。
9. **数据管理是平台层**：typed tabs/version graph/config/reference/PDM 按依赖建设。
10. **证据**：七维能力账本 + AML + Onshape corpus + 真栈/规模；无证据不标 full。

---

## 3. 系统上下文与分层

```text
Browser / Web (React + iTwin viewer)
  │  HTTPS / WS / IPC
BFF / nginx（同源、鉴权、限流）
  │
modeling-server（Node/TS）
  ├─ Document/Session/Lease/ACL（PEP）
  ├─ FeatureService / FeatureGraphService / TreeService
  ├─ SketchService / SketchSolveClient
  ├─ UndoCoordinator / OpLog / Push
  └─ Native bridge
        │
imodel-native（canonical native delivery）
  ├─ iTwinConstraintSolve（原生求解器核心 + backend）
  ├─ iTwinBRepCore / PSBRepGeometry（几何内核/平台 admin）
  ├─ iModelPlatform/ECDb/BeSQLite（文档/事务/几何缓存）
  └─ Napi/host bindings（薄边缘）
        │
iModelHub / storage / Postgres / Redis / object storage
  └─ changeset/checkpoint/NV/ACL/audit/DR
```

**边界纪律**：
- Web 不直接触碰 native 几何/求解器；只经 shared RPC。
- modeling-server 不实现几何/求解算法；只做语义编排/事务/权限。
- imodel-native 不依赖 Web/Node 业务状态；只提供版本化原生 API。
- Hub/storage 是数据/版本/权限事实；modeling-server 是会话/编辑执行面。

---

## 4. 模块实施总表

| 模块 | 关键接口/数据 | 当前 | 实施阶段 | 验收 |
|---|---|---|---|---|
| M0 文档/平台 | BIS schema、typed tabs、version/checkpoint | 部分 | 0.5/1 | 版本/ACL/事务/冷开 |
| M1 身份 | stableId、RegionRef、TopologyRef、body/part | 违反 | 0.5/1 | 0 silent retarget |
| M2 契约 | manifest、paramsVersion、shared DTO、握手 | 缺失 | 0.5/1 | hash/旧 fixture |
| M3 草图 | 语义实体/约束/尺寸/region/诊断 | 子集 | 1 | 21×15 矩阵 |
| M4 原生求解器 | `iTwinConstraintSolve`、C ABI、backend | 原型 addon | 0.5/1 | conformance/parity |
| M5 几何 | SolidKernel/BRepCore/PSBRep/真形 | 部分 | 0.5/1 | kernel ID/拓扑/双后端 |
| M6 特征图 | node/port/edge、DAG、多输出 | 线性 | 0.5/1 | 端口/多输出 |
| M7 历史/undo | rollback/suppress/reorder、op group | 缺失 | 1 | 全链编辑/undo |
| M8 前端 | 工具/表单/选择/树/预览 | 手写 | 1 | 真栈/性能 |
| M9 协同 | per-session、lease/ACL/归因 | 部分 | 1/后续 | 单写+多读 |
| M10 数据 | version graph/config/ref/PDM | 缺失 | 1/后续 | 最小集 |
| M11 装配 | occurrence/part/mate/BOM | 无 | 2 | 装配链 |
| M12 验证 | 账本/oracle/真栈/规模 | 部分 | 全程 | 七维证据 |
| M13 构建/发布 | canonical native/CI/SBOM/DR | 部分 | 全程 | 可复现发布 |
| M14 AI/MCP | manifest 工具/FeatureOp/HITL | 骨架 | 1/后续 | 生成/审计 |

---

## 5. 模块实现方案

### 5.1 M0 文档/平台/版本

**目标**：BIS 文档/关系/事务承载 CAD 数据；typed tabs、版本/checkpoint、ACL/归因。

**接口/数据**
- `LubanTab`（Part Studio/Variable Studio/Assembly/Drawing）、document/tab 身份；
- changeset/checkpoint/Named Version/version-ref；`LubanFeature`/`FeaturePort`/
  `FeatureEdge`/`FeatureGroup`/`Sketch`/`Variable` 等 BIS 元素/关系；
- ACL/lease/actor/audit 在每个数据入口（PEP）。

**实现步骤**
1. 冻结 BIS schema v1：tab/feature/port/edge/sketch/variable/ref/config；additive。
2. legacy `UserLabel`/partition 合成 typed tabs；不批量迁移。
3. 版本目标打开/checkpoint/NV 绑定；branch/merge/restore 后置但契约预留。
4. 每个 MS/Hub/worker/storage 入口接 ACL/lease/actor；默认 fail-closed。
5. 冷开/旧库/迁移 fixture；checkpoint GC/规模基线。

**验收**：版本目标几何/树一致；旧文档可读；ACL/归因负例；checkpoint readback；
无 typed tab 的 legacy 双读。

### 5.2 M1 身份与 schema

**目标**：0 silent retarget；所有下游引用稳定、可迁移、fail-closed。

**接口/数据**
- sketch entity/constraint 的 additive `stableId`（legacy local id 映射）；
- `RegionRef`：**extractor 拥有** sketch loop/region 身份——`regionId` + 主
  fragment/方向签名；歧义 `ambiguous`；不含 area/centroid/index fallback；
- `TopologyRef`：**kernel 拥有** B-rep face/edge 身份——document/workspace/version/
  body/kind/nodeId/entityId/validity + **0/>1 cardinality fail-closed**；kernel
  FaceId 不得当 sketch region ID；
- FC-A..G（collision/missing/attribution/legacy/kernel multi-hit/extrude fail/
  deformation）全部结构化 fail-closed；
- feature/port/body/part/config/reference ID；body kind（solid/sheet/curve）。

**实现步骤**
1. 登记 D17 AIRR：stableId 形状、region 签名/持久 loop/face 决策、依赖索引。
2. 前端/后端所有引用点清单；新增 stableId 并 legacy 映射；禁止再分配局部裸 ID。
3. region 提取器输出 identity/signature；失败/歧义 fail-closed；旧行 `legacy-unresolved`。
4. plane/face source tracking 或显式 `detached`；cPlane 引用传播。
5. feature→entity/region 依赖索引；destructive edit 预检。
6. paramsVersion/迁移/旧 fixture/回滚；W4 11 类 R1 + 签名碰撞回归。

**验收**：删除/重编号/area flip/split/merge/镜像/冷开/undo 下 0 silent retarget；
旧文档可读；歧义显式失败。

### 5.3 M2 契约/Manifest

**目标**：schema/form/ports/AI/MCP/测试单一来源；版本握手；无手写漂移。

**接口/数据**
- `FeatureManifest {type, version, paramsSchema, paramsVersion, inputs, outputs,
  structuralKeys, selectionDomains, capability/AI metadata, migrations, fixtures}`；
- shared 生成类型/opDsl/UI form/registry；运行时 `interfaceVersion + manifestHash +
  solver/geometry version` 握手；
- `paramsVersion` 顶层；未知版本 fail-closed；迁移 `(type, from→to)`。

**实现步骤**
1. manifest v1 覆盖 21 类型 + sketch + 1C 新类型（按范围）；hash 可复现。
2. 生成/校验 shared 类型、opDsl、backend registry、UI form model、MCP schema。
3. 运行时握手；不匹配写路径 fail-closed，读路径显式只读降级。
4. 旧 fixture/迁移矩阵；未知字段拒绝/显式保留策略。
5. CI 检查 manifest/package/interface 对齐；删除第二手写注册点。

**验收**：21/21+sketch manifest；hash/握手；旧 fixture；无第二注册点；MCP 生成。

### 5.4 M3 草图/约束

**目标**：语义草图定义是事实；求解/region/诊断/身份/undo 全链工业级。

**接口/数据**
- 语义 `SketchEntity/Constraint/Dimension/Variable`；驱动/从动、表达式/单位；
- `SketchSolveRequest/Result`（语义，版本化）经 `SketchSolveClient`；
- `RegionRef`/`SketchExternalRef`/plane source；solved state 作为派生缓存。

**实现步骤**
1. 冻结 1A 实体×约束矩阵（21 创建实体 × 15 手动约束；分批）；
2. 工具/对话框走 manifest/标准工具生命周期；统一选择/预览/undo；
3. 尺寸/表达式/单位统一；移除数值/表达式双写路径；
4. 接入原生求解器（M4）；PIERCE/外部引用保持 fail-closed；
5. region 身份/plane/face 关联（M1）；诊断（DOF/冲突/冗余/Constraint manager）；
6. 性能/大草图/取消；真栈 e2e + 旧库 fixture。

**验收**：矩阵逐项七维证据；0 silent retarget；冲突/冗余/DOF 语义；冷开/undo；
大草图 p50/p95 有基线。

### 5.5 M4 原生约束求解器（imodel-native 一等模块）

**目标**：求解器像 BRepCore 一样是 imodel-native 原生子系统；语义/ABI/线程/
许可/provenance 工业级；libslvs→绳墨只换 native backend，不改上层。

**放置**
```text
imodel-native/iModelCore/ConstraintSolve/
  PublicAPI/ConstraintSolve/ConstraintSolve.h  ← 版本化 C ABI
  ConstraintSolveHost.cpp                     ← session/owner thread/dispatch
  Backends/StubBackend.cpp                    ← CI/conformance
  Backends/ShengMoBackend.cpp                 ← 绳墨 static（N6 后 on-prem 候选）
  Backends/ISketchSolveBackend.h              ← core 内部 C++ 接口
  Tests/...                                   ← conformance/golden/parity
imodel-native/ConstraintSolveSlvsPlugin/      ← 独立 GPL C-ABI 插件（SaaS）
```

- **不放进 BRepCore/PSBRepGeometry**：几何/求解器独立版本/许可/线程；
- 与 BRepCore 同构：public header、native module、ctest、canonical build、
  Delivery/provenance；Napi/Node 只是薄边缘；
- **Slvs 不链接进 core/imodeljs.node**：必须是独立 C-ABI plugin artifact，
  纯 SaaS，不污染核心/客户端/on-prem；ShengMo 可 static，但只在 N6 证据
  （API/线程/确定性/19 约束/许可/构建/conformance）通过后才可称 on-prem 候选；
  backend plugin ABI 与公开 C ABI 分离，内部 C++ 接口不跨 DLL。

**ABI/语义**
- `SketchSolve_GetInfo`：ABI/schema/backend/version/capability/thread model/limits；
- 语义 request/result（entity/constraint/refs/value/driven/group/initial/
  **queued/soft deadline**；无 in-flight cancel）；
- status（ok/under/conflicting/failed/cancelled/timeout/invalid/unsupported）+
  DOF/failed/redundant/solved；C ABI，无异常/无 JSON 核心；Napi 用 typed/binary。
- 未知 kind/版本 fail-closed；不允许近似/静默回退。

**线程/失败/资源**
- `SolverOwner` 线程/队列；Napi Promise；libslvs 串行；绳墨 per-context 并行仅
  N6 待证 proposal，未证前按 serialized；
- 严格校验 + SEH/异常边界；**libslvs 强制进程隔离**（N2 22/33 abort；N8）；
  worker Job Object/typed IPC/native control-thread heartbeat/watchdog；
- **queued cancel + soft deadline**；不承诺 in-process hard timeout/in-flight
  cancel；大小/迭代/内存上限；结构化错误/观测；无敏感日志。

**实现步骤**
1. ADR/D23：ABI、backend、许可、隔离、artifact 形态。
2. 建 native core + stub backend + conformance；Slvs 以独立 C-ABI plugin 对拍。
3. 上层 `SketchSolveClient`；双跑当前 TS addon vs native，不切产品。
4. 切换、删除 node-gyp/TS SLVS 映射；SBOM/许可门/ctest/CI/provenance。
5. 绳墨 native backend：同一 conformance/parity；N6 证据后才是 on-prem 候选。
6. 性能/queued cancel/崩溃注入/大草图；真栈验证。

**验收**：ABI/版本握手；conformance/parity；无事件循环阻塞；queued cancel/
soft deadline；**Slvs 非法输入只杀隔离 worker，不杀 MS**；硬超时由 worker kill
实现；GPL 不进 `imodeljs.node`/客户端/on-prem；上层零 SLVS；solved cache 带
solver version；ctest/CI。

### 5.6 M5 几何内核边界

**目标**：几何内核可替换；特征执行器只经 SolidKernel；TrueForm 平滑接入。

**接口/数据**
- `SolidKernel.h`/BRepCore/PSBRepGeometry；`KernelInfo`（id/version/format）；
- TopologyRef/BodySolid/几何流/质量属性/facet；kernel/format tag 入 cache。

**实现步骤**
1. 冻结 kernel ABI/后端选择（当前 X-07 静态 ABI 需修）；TrueForm backend 同契约。
2. PSBRepGeometry 保持 admin/op 边界；新增 op 走 ADR-0021。
3. BRep 序列化/format tag/旧 SAB fixture；双后端一致性套件。
4. 拓扑 ID/持久化/replay；失败 fail-closed；interop/healing 不接线。
5. 质量/facet/tile/性能基准；发布产物 native provenance。

**验收**：双后端同用例一致性/容差；旧文档可读；拓扑稳定；无 InterOp/STEP；
kernel version 入 feature result/cache。

### 5.7 M6 特征图/执行器

**目标**：DAG + ports + 多输出 + 增量重算；支持任意历史编辑的数据基础。

**接口/数据**
- `FeatureNode`（id/type/paramsVersion/params/state/treeIndex/historyPosition/config）；
- `FeaturePort`（id/kind/cardinality/role）；`FeatureEdge`（sourcePort→targetInput）；
- `FeatureGroup`（opId/baseVersion/actor）；feature cache per port。

**实现步骤**
1. BIS schema：feature/port/edge/group；legacy FeatureDrives → ports/edges 合成。
2. L2 planner：validate → graph → **按 historyPosition 执行** → evaluate → cache
   → write outputs；依赖边只用于合法性/cycle/dirty closure；**不得拓扑重排执行**，
   treeIndex 不是“只显示”的装饰而是历史顺序的一部分；禁止隐藏 cache 读。
3. 多输出：split 双侧、mirror new-body、pattern 实例、composite；下游按 port。
4. 增量：dirty 子树；cache key（params/version/config/kernel/solver/revision）。
5. preview/commit 同一 plan；命令校验失败零写；rebuild 失败保留 feature +
   fault/diagnostic/release blocker，不得用“零副作用”掩盖 fault。
6. 结构键不可变；pattern/mirror 显式源边/scope；多 body 生产者。
7. 性能/规模/queued cancel；旧单输出 `main` 端口兼容。

**验收**：双端口下游消费；多输出/多 body；增量/冷开；无隐藏依赖；命令校验失败
零写、rebuild 失败持久 fault/诊断、无半成功。

### 5.8 M7 历史/树/undo

**目标**：专业特征树编辑；rollback/suppress/reorder/insert/delete；单一 undo。

**接口/数据**
- `FeatureHistory`（ordered nodes/rollback cursor/Final）；`FeatureState`
  （active/suppressed/failed/warning/missing-ref/rollback-only）；
  `UndoCoordinator`/`OpLog`/application operation group；
- push/autosave 边界；per-user/session 所有权；pull 后 undo 边界=after incoming。

**实现步骤**
1. 树投影从 graph 生成；**显示序=history 执行序**；folders/typed rows。
2. rollback cursor：按位置重建；编辑回到创建状态；Final 预览。
3. 任意中间 insert/delete/reorder，依赖/端口守卫；suppress 级联/显式失败。
4. 操作组：一个用户动作=应用层 operation group（可含多 txn/EDE indirect
   writes）；C7 接入产品/草图；不得逐 txn undo。
5. push/autosave 不静默破坏 undo（或明确边界+UI）；per-user/session；
   跨 push 只定义 forward revert/new version。
6. cold open/undo/redo/pull 缓存失效；pull/rebase 后强制 L2 重算派生；
   失败路径/回归。

**验收**：中间编辑/回滚/抑制 e2e；一组=一次 undo；push 边界；无 stale cache；
树 UI 由真实执行器驱动（不是空装饰）。

### 5.9 M8 前端/Part Studio

**目标**：工业级交互；manifest 驱动；单一选择/undo/预览；真栈性能。

**接口/数据**
- iTwin viewer 唯一渲染底座；标准工具基类/生命周期；`SelectionDomain`/
  `TopologyRef`；manifest form model；FeatureTree/树状态；预览/撤销/通知。

**实现步骤**
1. 选择唯一权威 `store.canvas.selection`；`connection.selectionSet` 单向投影。
2. 工具/对话框由 manifest 生成（或校验），移除 6k 行手写单例；结构键只读。
3. 预览走同一 backend plan；半透明/橙色等 Onshape 证据规则；失败显式。
4. 特征树：treeIndex、rollback/suppress/reorder、状态/诊断；虚拟化/大文档。
5. undo/redo 统一；push 边界提示；性能/可访问性/错误 UX。
6. Playwright 真栈 e2e（非 jsdom-only）；浏览器性能基线。

**验收**：工具/树/预览/undo 真栈；无第二状态；大文档/长树性能；Onshape 对齐证据。

### 5.10 M9 协同/会话

**目标**：Phase 1 明确“单写者+多只读/多 session”边界；未来可扩展。

**接口/数据**
- per-session briefcase/IPC/Editor/undo；lease/ACL/actor/audit；shared/唯一读模型；
- presence/comments/real-time 后置；版本/配置 pin。

**实现步骤**
1. 单写租约持久化/多实例语义；每 session briefcase/Editor/undo 隔离。
2. 写入口 PEP/actor 归因；读路径不写；共享 key/服务账号退役。
3. 多只读/多 session 验证；冲突/撤销/刷新语义；不宣称实时协同。
4. 未来异步/实时协同 ADR（OT/CRDT/操作流），不以当前 briefcase 冒充。

**验收**：单写+多只读真栈；无跨 session undo/写；ACL/归因；明确非实时。

### 5.11 M10 数据管理

**目标**：Phase 1 最小数据管理；Phase 2 装配/PDM 可建。

**接口/数据**
- typed tabs、version graph/branch/merge/restore/compare（后置）、configs、
  references/Where Used、release/PDM 边界；version/config pin；ACL/audit。

**实现步骤**
1. Phase 1：tab目录、version refs、NV/checkpoint/read-only、config 身份/
   cache key、Where Used 预留；branch/merge/restore 设计。
2. Configurations：inputs/overrides/visibility/properties；evaluator/cache 接 M6。
3. References：跨文档版本/配置 pin；fail-closed；Reference Manager/Where Used。
4. Release/PDM：Candidate/Approval/Revision/PN/BOM 后续；与部署 release 分离。
5. 迁移/legacy/规模；200/1000 冷开基线。

**验收**：一个真实版本 pin、一个 config override、Where Used 查询；旧库可读；
无 config 时 fail-closed。

### 5.12 M11 装配（Phase 2）

**目标**：Onshape 级装配链，建立在 Part Studio 身份/版本/配置之上。

**接口/数据**
- Assembly tab、occurrence/part 身份、mate/constraint、BOM、version/config refs；
- 独立 mate solver/native 边界；不使用 Part Studio 内部状态。

**实现步骤**
1. typed Assembly tab + occurrence/part/instance identity；版本/config pin。
2. Mate/约束模型与 native solver（与草图 solver 分离，独立 ABI）。
3. 3D 求解/自由度/冲突/BOM/干涉；大装配/轻量化。
4. release/PDM/BOM 边界；与 Drawing 集成。
5. 真栈/规模/兼容；不把装配塞进几何内核/Part Studio 特征链。

**验收**：Part Studio 到装配的版本/配置/身份闭环；mate/DOF/BOM；大装配基线。

### 5.13 M12 验证/证据

- 能力账本（七维）+ AML；Onshape corpus 527→spec；strict/approx/blocked/excluded；
- 独立 oracle（体积/质心/bbox、约束 DOF/DXF、求解语义、树/undo）；
- 真栈 e2e（单元/契约/StandaloneDb/浏览器/native ctest）；冷开/迁移/失败/负例；
- 性能/规模/安全/许可；公共仓只放脱敏指针；无假 full。

### 5.14 M13 构建/发布/运维

- imodel-native canonical checkout；ctest/CI（X-09）；artifact/SBOM/license/
  provenance；shared→backend→web 同批；镜像/摘要/签名；
- 后端 native solver/geometry backend 版本入 release manifest；
- HA/DR/RPO/RTO/可观测/配额/安全；GPL 构建门；无多 checkout（X-12）；
- 发布由 release owner；未达标不发布。

### 5.15 M14 AI/MCP

- manifest 生成 tool schema/catalog；调用 FeatureOp/标准工具；HITL/幂等/
  baseVersion/receipt/audit；不新建第二建模 API；Agent 与人工同权同事务；
- 1C/装配工具同样由 manifest/capability 决定，不自由发挥。

---

## 6. 端到端流程（目标）

### 6.1 草图编辑
```
UI 草图工具 → SketchService 语义定义 → SketchSolveClient → iTwinConstraintSolve
→ solved derived state → region identity → FeatureGraph dirty → 特征重算
→ 事务/操作组 → 树/几何投影 → push/version
```
- 求解失败：结构化诊断、零写；不进下游。
- 冷开：definition + solver/version/tolerance 重解或验证 cache。

### 6.2 特征插入/编辑
```
FeatureOp → FeatureGraphService validate/plan → ports/edges → **history-ordered
execution** → 受影响 ports 重算 → outputs/body → 事务/OpLog/group → tree projection
```
- 结构键不可变；隐藏依赖禁止；多输出按 port。
- preview 与 commit 同一 plan；命令校验失败零写；rebuild 失败持久 fault/
  diagnostic/release blocker，不得一律“失败零变更”。

### 6.3 树回滚/重排/抑制
```
rollback cursor = N → graph 评估 0..N；Final=全图
suppress → 状态 + 依赖重算/显式失败
reorder/insert/delete → 端口/依赖守卫 → 事务/undo group
```
- 树 UI 只是投影；不能先做 UI。

### 6.4 undo/push/冷开
```
一个用户动作 = 一个 application operation group（可含多 txn + EDE indirect writes）
push/autosave 边界显式；跨 push 只能 forward revert/new version
pull/rebase 后撤销边界=after incoming；本地 pending reverse/reinstate；L2 强制重算
冷开按 version/checkpoint 重建；kernel/solver/paramsVersion 入 cache key
```

### 6.5 装配（Phase 2）
```
Assembly tab/occurrence/part/version/config → mate solver → BOM
不依赖 Part Studio 内部执行器；只消费 Part Studio 输出/版本
```

---

## 7. 契约、数据与 ABI 清单

### 7.1 BIS/schema（additive）

`LubanTab`、`LubanFeature`、`LubanFeaturePort`、`LubanFeatureEdge`、
`LubanFeatureGroup`、`LubanFeatureInstance`、`LubanPart`、`LubanBody`/`BodyKind`、
`LubanSketch`、`LubanSketchExternalRef`、`LubanVariable`、`LubanConfig`/
`LubanConfigOverlay`/`LubanConfigValue`、`LubanReference`、fault/repair/
missing-ref/release-blocker 状态与 feature-set 输入；旧 `FeatureDrives`/
UserLabel 双读；迁移/回滚。config value 不 feature-owned，删除 feature 必须有
显式 cleanup/cascade policy；Part Number/Revision/state 受 U3/D1 约束，未决前
不进入 schema。

### 7.2 Shared RPC

FeatureManifest、FeatureOp、FeatureGraph、FeatureHistory、SketchSolve、
TopologyRef/RegionRef、SelectionDomain、Undo/OperationGroup、ErrorModel；
`interfaceVersion + manifestHash + paramsVersion + solver/kernel version` 握手。

### 7.3 Native ABI

- `ConstraintSolve.h`：C ABI/opaque session/语义请求结果/version/capability/
  **queued cancel/soft deadline**；ShengMo static、Slvs 独立 C-ABI plugin；
  无 JSON core；不承诺 in-process hard timeout。
- `SolidKernel.h`/BRepCore：几何后端；kernel id/version；TrueForm 同契约。
- Napi/host binding 只做边缘；不在 core 暴露 Node/DgnDb 类型。

### 7.4 Cache key（统一）

`dbKey + featureId + portId + paramsHash + paramsVersion + configId + treeRevision
+ kernelId/version + solverId/version + tolerance/seed`；替换内核/求解器只失效
相应缓存。

### 7.5 错误模型

`invalid/unsupported/conflicting/overconstrained/failed/cancelled/timeout/stale/
ambiguous/missing/blocked-license/blocked-kernel`；结构化 detail；无最近匹配/
静默回退；UI/Agent 可判定可恢复性。

---

## 8. 实施路线、WBS 与 RACI

### 8.1 Stage 0a（决策与核心语义；无产品代码）

- ADR/AIRR：D17 身份、D19 manifest/params、D11 图/端口/历史、D20 undo/cache、
  D21 solver 语义、D15 账本、D18 数据、D23 原生 solver ABI/backend/许可。
  Draft 已建：ADR-G2-05/06/07/08（Proposed，未 ARB 签字）；D19 复用 ADR-G2-01，
  D15/D18/需求矩阵需补齐。
- Spike：S1–S4、N1/N3/N5；端口模型 decision；冻结功能广度；建立 invariant harness。
- 出口：核心决策、失败判据、回滚、owner/ARB 复核；无功能代码。

### 8.2 Stage 0b（完整证据与冻结门禁；无产品代码）

- Spike：S5–S9、K1、N2/N4/N6/N7/N8/N9/N10/N11；GPL artifact inventory/legal、
  SBOM/CI/canonical native；真实 Hub pull/push；S6 产品 gate（inventory 已完成）；
  S3/S7/S8 real-geometry harness（真 sketch/extrude/native BRep/EDE；product
  pre-EDE L2/config/cursor/cycle seams BLOCKED）。
- **0b 通过口径（严格指令 2026-12-01）**：N4 枚举契约（59/417 matrix + 47/152
  conflict/redundant，failed IDs 全一致）已过；N9/N10 产品集成、N8 生产 worker、
  per-tenant 仍为 0b 未关项，不得延后到 Stage 1；arbitrary geometry/独立 solver
  不宣称。
- **0b 出口**：K1 plan A ARB 已批准（schema/BIS mapping/freeze 仍 open）、
  N6 未来 backend（当前 SolveSpace）、N7/GPL legal/release 结论、真实 Hub 证据、S6 产品 gate 实现、L2 产品
  pre-EDE/cycle op seam（real geometry 已测）、schema/port/ABI 冻结、
  owner/ARB/法务签字。
  上述未关前 **Stage 1 NO-GO**。

### 8.3 Stage 1A（4–8 周）+ Stage 1B（另 4–8 周，仅 0b 后）

- 1A：M1 身份；M2 manifest；M6 图/端口垂直切片（双端口 split/mirror）；
  M4 solver core/stub/Slvs plugin/代表子集双跑；M5 kernel 选择/版本。
- 1A 出口：native solver 代表子集双跑；0 silent retarget；manifest
  21/21+sketch；双端口下游消费；artifact provenance。
- 1B 历史口径（2026-12-01 严格指令覆盖）：N8 生产 worker、N9/N10 产品集成、
  规模/故障矩阵不得留到 1B，须先在 0b 关闭；N4 枚举契约已关闭，arbitrary
  geometry/独立 solver/产品集成不宣称；不得塞进 1A 的 4–8 周承诺。

### 8.4 Stage 2（Part Studio 1A/1B 全链；8–12 周）

- M6/M7 完整历史有序 DAG/多输出/history/rollback/suppress/reorder；M3 草图矩阵；
  M8 前端树/表单/预览；M9 单写/多读；M10 数据最小集。
- 出口：Part Studio 1A/1B 全链编辑；一组=一次 undo；冷开/真栈/规模；切换
  求解器完成；无 node-gyp/SLVS TS。

### 8.5 Stage 3（1C，按独立 ADR）

- 曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格；各自 kernel/license/Data/
  acceptance；不阻塞 1A/1B；不混入主执行器。

### 8.6 Stage 4（Phase 2）

- M11 装配；协同增强；Drawing/PDM/Release；HA/DR/规模/多租户；按 G1/G2/G3。

### 8.7 RACI

- 技术负责人：scope/exit/资源；总架构师：ADR/契约/图/树；WS1：草图/身份；
  WS2：manifest/图/undo/端口；WS3：数据/版本/配置；WS4：验证/账本；
  WS5：安全/ACL/lease；native owner：solver/geometry；法务：GPL/ACIS/参考数据；
  ARB：契约/冻结；P2/P3：消费方。

---

## 9. 验收/DoD（工业级）

1. **身份**：0 silent retarget；全部引用 stable/fail-closed。
2. **图/树**：端口/history-ordered DAG/多输出；任意 insert/delete/reorder/
   rollback/suppress；preview=commit plan；命令校验失败零写、rebuild 失败持久
   fault/诊断，不伪造“零变更”。
3. **原生求解器**：ABI/版本/plugin 握手；conformance/parity；owner thread/
   **queued cancel/soft deadline**；Slvs 强制进程隔离；失败封闭；GPL 隔离；
   ctest/provenance；上层零 SLVS。
4. **几何**：SolidKernel 后端可替换；双后端一致性；拓扑/format/序列化；无
   InterOp/healing。
5. **undo/cache**：一个用户动作=一次 undo；push 边界；pull/native undo 无 stale；
   冷开确定。
6. **契约**：manifest/paramsVersion/旧 fixture/迁移/握手。
7. **数据**：typed tabs/version refs/config 最小集；ACL/归因；无第二事实源。
8. **证据**：七维+AML+oracle+真栈+规模+安全；无假 full。
9. **发布**：canonical native/SBOM/license/provenance；shared→backend→web 同批。

---

## 10. 风险与待决

| ID | 风险 | 控制 |
|---|---|---|
| R1 | BIS/EDE 被误当特征树/历史引擎 | 明确 L1/L2 应用层；EDE 只存储/传播 |
| R2 | 局部 ID/area region 迁移债务 | D17 先做；0 silent retarget |
| R3 | 单输出/线性执行器无法全链编辑 | D11 ports/DAG/history；垂直切片 |
| R4 | 原生求解器 ABI/线程/许可 | D23；C ABI；owner thread；GPL plugin；ctest |
| R5 | libslvs abort/全局状态 | 校验/SEH/边界；**Slvs 强制进程隔离 + worker watchdog** |
| R6 | 绳墨/真形语义/性能不一致 | conformance/双后端；独立 backend |
| R7 | EDE 多输出/规模未证 | 双端口/spike/基准；失败回退 |
| R8 | undo/push/Agent 双语义 | D20；operation group；opId/幂等 |
| R9 | 数据管理缺失反推装配/PDM | D15/D18 最小集；先契约 |
| R10 | 1C kernel/license | 独立 ADR/探针/法务；不阻塞 1A/1B |
| R11 | 功能广度优先 | Stage 0 硬门；owner/ARB；账本诚实 |
| R12 | 多 native checkout/不可复现 | canonical/CI/SBOM/provenance |

**待决**：D17/D19/D11/D20/D21/D15/D18 + 新 D23；GPL/ACIS/参考数据法务；
Slvs worker/Job Object/IPC/心跳生产实现（隔离本身已定）；真形 ABI/双后端；
绳墨 N6/时间线；多用户/实时协同产品口径。

**Unknown/Not run**：EDE 200–1000 特征多输出规模；libslvs/绳墨 p95；进程隔离
成本；真形/ACES 双后端；实时协同方案；1C 内核/许可；多租户/HA。

---

## 11. 不宣称

- 不宣称当前已工业级/Onshape 全量/生产/多用户实时协同；
- 不宣称求解器/真形已迁移、GPL/许可已获法务批准、1C/装配已实现；
- 不勾 G0/G1/G2/G3；当前 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始；
- 本文是架构/实施输入，不是 ADR 冻结或编码授权；开工仍须 AIRR/ADR/owner/ARB。

## 12. 参考

- `docs/architecture/INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`
- `docs/architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md`
- `docs/architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md`
- `docs/architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md`
- `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md`
- `docs/architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md`
- `docs/architecture/FEATURE-MANIFEST-V0.md`
- `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`
- `docs/parity/KERNEL-BOUNDARIES.md`、`docs/architecture/EXCEPTIONS.md`
- imodel-native 只读审计：PSBRepGeometry/BRepCore/SolidKernel 的 native 边界与
  session/thread/fail-closed/ctest/provenance 模式（不复制私有证据）
