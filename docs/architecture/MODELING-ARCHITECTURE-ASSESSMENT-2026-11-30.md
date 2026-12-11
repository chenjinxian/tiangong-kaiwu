# 建模架构与数据管理评估（2026-11-30）

> 状态：**Assessment / Proposed；不是 Gate、不是冻结、不是完成证据。**
> **2026-11-30 评估快照**：当前矩阵/计划见
> [`PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`](./PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md)
> 与 [`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)；
> 本文保留为评估输入，不是当前缺口表。
> 范围：Onshape 对标下的草图、约束、参数化特征建模，以及文档/版本/分支/配置/
> 引用/发布/PLM 的完整数据管理流程。
> 关联：[草图/约束/特征树路线深度评估](./SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md)、
> [能力与成熟度矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)、
> [P1 角色与下一阶段目标](./P1-NEXT-GOALS-2026-12.md)、
> `docs/research/lubancad-architecture-assessment/{03,04,06,09,10}.md`、
> `docs/parity/STATUS-DEFINITIONS.md`、ADR-G2-01..04、`FEATURE-MANIFEST-V0.md`。
> 证据截止：2026-11-30。私有 Hub/后端只做类别级审计；公共文档不复制私有源码、
> 密钥、原始 canary 或客户数据。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 结论摘要

### 0.1 一句话判断

**底层方向正确，但当前是“可扩展的 Part Studio 原型”，不是 Onshape 级云 CAD
建模平台。** 单一 `FeatureOp` 写管道、params 作为事实源、solver-neutral 边界、
fail-closed 外部引用、封账 changeset/checkpoint/只读版本打开，是真实资产；但
**身份、特征执行器、数据管理平台**三个结构性层没有闭环，继续按“加特征/加 UI”
推进会系统性返工。

### 0.2 三个结构性限制

1. **身份不完整**：草图实体/约束是 per-sketch 局部整数，region 是面积排序索引，
   下游特征没有“实体/区域依赖图”；删除、重编号、面积顺序变化会**静默改指**。
   面/边有内核持久 ID，但缺 body/workspace/vertex/validity 封装；文档/tab/
   workspace/version/config/part 身份未成为一等对象。
2. **特征执行器不是图**：当前是每 body 单源线性链、每特征单输出、tail-only 删除、
   `orderKey` 执行；`FeatureDrives` 有边但没有 DAG 调度/输出端口；`featurePattern`/
   `featureMirror` 还有绕过图的隐藏 cache 引用。Onshape 的多输出、split 双侧、
   mirror new-body、任意插入/删除/rollback 在当前执行器上无法增量补齐。
3. **数据管理层缺失**：能力账本对数据管理 **0 行**；12 个家族 **0 个完整**。已有
   changeset/checkpoint/NV/只读版本打开的窄闭环，但没有 typed tabs/workspace、
   版本图/分支/合并/可执行 restore/content diff、configurations、引用/Where Used、
   release/PDM/BOM。数据管理不是“后补 UI”，而是 Assembly/Drawing/BOM/Release/
   PLM 的地基。

### 0.3 数据处理是否合理？

**对“单用户、小到中等文档、受支持几何、已测失败模式”基本合理；对 Onshape 级
产品不合理。** 单一事实源、事务、封账基础较好；但以下不变量未闭环：

- 稳定身份（草图实体/约束/region/topology/part）——**不满足**；
- pull/native undo 后的缓存失效——**不满足**，可能返回陈旧几何；
- 版本化 schema/params 迁移——**不满足**，未知字段可能被 strip 或原样持久；
- 引用/配置/版本图解析——**不满足/缺失**；
- pending push/outbox/用户归因/checkpoint GC——**部分/缺失**；
- 单一 undo 语义——**不满足**（原生 tx、OpLog、push、Hub history 四套语义）。

### 0.4 不能继续做什么

在以下决策完成前，**不应继续铺新特征族、装配/工程图 UI、PDM UI 或“全量
Onshape”宣称**：

- 特征图/多输出执行器（D11）；
- 草图/region 稳定身份与平面/面关联（新 D17）；
- Manifest/paramsVersion/单一契约源（C1/C2）；
- 数据管理目标模型：typed tabs/version graph/config/reference/PDM（新 D18）；
- undo/cache/pending 事务语义（D9/D20）；
- 端到端信任边界/lease/归因（G1 前置，D12/D16）。

---

## 1. 范围、方法与证据

### 1.1 评估对象

- Onshape Help 全量语料：**527 主题 / 861,649 词**；Part Studio 153；草图 58 /
  55 工具与诊断页；核心特征 40 / 38 工具；Feature Tools 合计 81；数据管理
  68 主题 / 12 家族（58 核心 + 7 configurations + 2 linked references + 1 PDM）。
- 当前能力账本（2026-11-30 快照）：**126 行，`full=0`**（partial 73、gated 51、blocked 2）；
  2026-12-06 当前分布见 `MODELING-CAPABILITY-MATRIX-2026-11-30.md` §0.3（gated 49、
  blocked-kernel 2、blocked-license 1、blocked-design 1）；
  证据覆盖 **11/126**；生成于 2026-11-19。
- 公开契约/前端代码、私有 Hub/后端类别级审计、现有隔离 canary 记录。
- 既有架构评估 03（Part Studio）、04（数据/协同）、06（决策/路线）、09/10
  （工业目标与硬化计划）。

### 1.2 证据等级

| 等级 | 含义 |
|---|---|
| E1 | 代码/契约可验证（本次审计读到实现） |
| E2 | 测试/隔离 canary 记录（未在本次重跑） |
| E3 | 仅文档/ADR 提案 |
| E4 | 未验证/未知 |

本评估中“已实现”= E1；"可运行"不等于“数据闭环”。AML 等级见矩阵 §0.2。

### 1.3 主要限制

- 能力账本比当前代码旧（缺 2026-11-23..30 的 checkpoint/NV/UI/数据管理变更），
  本评估用代码审计补充，但仍按证据等级标注。
- Onshape 主题数是文档数，不是实现数；一个主题可含多个模式/选项。
- 本次不运行新 canary；所有“可运行”结论来自代码/既有记录，不是新证据。
- 私有实现只做类别级描述；公共文档不复制私有路径/原始证据。

---

## 2. 目标对标与当前定位

### 2.1 Onshape 的数据管理模型

```text
Document（版本化容器）
  ├─ Tabs（Part Studio / Assembly / Drawing / Variable Studio / Imported / Derived）
  ├─ Workspace（可变，分支末端）
  ├─ Version（不可变，可从任意 Workspace 创建）
  ├─ Branch（从 Version 分出，末端最多一个 Workspace）
  ├─ Merge / Restore / Compare / Protections
  ├─ Configurations（输入、configured features/properties、可见性）
  ├─ References（跨文档版本/配置 pin；Reference Manager；Where Used）
  ├─ Sharing（View/Edit/Copy/Link/Export/Share/Comment/Delete、teams/folders/guest）
  └─ Release / PDM（Candidate→Approval→Revision/PN→Released→Obsolete→PLM/BOM）
```

### 2.2 当前定位

| 层 | 当前 | 判定 |
|---|---|---|
| Document | iModel 文档 + Part Studio scope（UserLabel/partition 发现） | 部分；无 typed tabs |
| Workspace | 无对象；head changeset 即可变状态；顶栏 `main` 是静态占位 | 缺失 |
| Version | changeset + Named Version + 可选 checkpoint；只读版本打开可用 | AML-3 窄切片；无版本图 |
| Branch/Merge | 无 | 缺失 |
| Configurations | 无；按钮占位；仅保留 `configId` | 缺失 |
| References | 草图仅同文档；version-ref flag OFF 且无消费者 | 缺失（PDM 级） |
| Sharing/ACL | Hub 解析器增强；MS B3 默认 OFF；共享 key 旁路 | 部分/未默认强制 |
| Release/PDM | 无；部署 release 与 PDM release 术语混淆 | 缺失 |
| Multi-user/HA | 单写者 + per-session briefcase/只读；无外部 lease/HA | 部分；Onshape 级缺失 |

### 2.3 能力规模对比

| 领域 | Onshape 基准 | 当前 | 结论 |
|---|---|---|---|
| 草图创建实体 | 21 工具 | 5 求解实体 | 约 1/4 |
| 草图约束 | 15 手动 + 自动推断 | 19 kind（非 1:1） | 子集 + 内部补充 |
| 尺寸 | 9 类尺寸族 | 0 账本行 | 未成家族 |
| 核心特征 | 38 工具 | 21 FeatureType；17 映射 | 约 45%；全 partial |
| 全部 Feature Tools | 81 主题 | 21 FeatureType | 曲面/钣金/框架/曲线/MBD 大块缺失 |
| 数据管理 | 68 主题 / 12 家族 | 0 账本行；0/12 完整 | 最大缺口 |

### 2.4 对 owner Phase 1 / Phase 2 目标的适配判断

> owner 2026-11-30 澄清：**Phase 1 = Part Studio 全部草图/约束/特征 + 供后续
> MCP 使用的全部接口规格文档；Phase 2 = 装配。** 以下是对“当前路线能否直接
> 支撑该目标”的判断。

| 目标 | 判断 | 必须先修正 |
|---|---|---|
| **Part Studio 草图/约束全量** | 🟡 方向正确，条件性可行 | 实体/约束/region 稳定身份；21×15 实体×约束矩阵；平面/面关联；表达式/单位；undo/cache |
| **Part Studio 特征全量** | 🔴 当前执行器不能直接支撑全量 | Manifest/paramsVersion；inputs/outputs/ports；DAG/多输出；TopologyRef/SelectionRef；feature history/rollback；曲面/钣金/框架/MBD 等子系统 |
| **前端架构** | 🟡 单一管道正确，但不可按当前方式铺全量 | 6,761 行手写 FeatureDialog、form model 无消费者；需 manifest 驱动表单/命令、统一 selection/undo |
| **后端架构** | 🟡 FeatureOp/EDE/事务/lease 正确，执行器与契约层不完整 | 单源线性/单输出/tail-only；preview/commit 验证分裂；cache/pull/native undo 失效；无端口/拓扑信封 |
| **数据管理** | 🔴 按“严格 Onshape Part Studio + Phase 2 装配”当前不够 | Phase 1 最小集：typed tabs、paramsVersion、稳定身份、checkpoint/NV/只读、事务/undo/push；Phase 2 预留 occurrence/part/version refs；branch/config/PDM 可后置但不能阻塞契约 |
| **数据协同** | 🟡 单写者 + 多只读可作 Phase 1 的显式选择；Onshape 级实时协同不可宣称 | 明确 D2；per-session briefcase/undo 所有权；评论/presence/Follow/真同时编辑不在当前能力内 |
| **MCP 接口规格** | 🔴 不能基于当前手写契约直接写“权威规格” | Manifest-first 单一来源、paramsVersion、ports、稳定 refs、错误/幂等/undo/预 schema；否则规格会继续漂移 |
| **Phase 2 装配** | 🔴 当前 Part Studio 身份/输出模型会阻塞 | occurrence/part 身份、typed Assembly tab、版本/配置引用、ports/DAG、拓扑稳定；现在就要在契约中预留 |

**关键口径风险**：Onshape “全部 Part Studio 特征”不是 38 个核心工具，而是
81 个 Feature Tools 主题，含曲面/曲线/钣金/框架/MBD/Thread/Wrap/Decal/Derived/
Variable Studio 等；其中多项是独立子系统/内核暴露/许可问题，不是“再加一个
FeatureType”。**owner 需明确“全部”是否包含这些子系统；若不包含，必须写成
明确的 Phase 1 范围排除清单。**

**总判断**：当前路线**不能直接进入“全量 Part Studio 特征 + 全量 MCP 规格”
的全力开发**；应先完成 Phase 0.5 架构硬化（身份、Manifest/端口/DAG、数据管理
最小集、trust/undo/cache），再按草图→特征→数据/接口的波次推进。

---

## 3. 端到端数据流

### 3.1 当前主链

```text
草图/特征 UI
  → FeatureOp（insert/update/delete/suppress/reorder/sketch/variables/undo）
  → 读写门 + session/briefcase + write lease
  → 后端校验/规划（zod/表达式/scope/上游/结构键）
  → EditTxn（Feature/Sketch/FeatureDrives/OpLog）
  → EDE / kernel evaluator（ACIS）
  → persisting BodySolid geometry（派生）
  → getFeatureTree/getBodies/getSketch → 显示
  → 20s autosave → pushChanges → Hub changeset（waitingForFile→complete）
  → checkpoint（可选/默认 OFF）→ Named Version 绑定
  → 只读版本打开（briefcaseId 0，不回退 head）
  → 分享/ACL（Hub 解析；MS PEP 默认 OFF）
```

### 3.2 事实源与派生数据

| 数据 | 角色 | 当前问题 |
|---|---|---|
| BIS 元素 + `params` | 模型事实源 | 正确方向；sketch/feature params 无版本 |
| 草图 solved 坐标 | 与定义混存 | 下一次初始猜测与“已解”不可区分；revision/ETag 缺失 |
| regions/profiles | 派生 | 面积排序索引，无持久 ID；可静默改指 |
| 特征输出/几何 | 派生 | 进程内 cache，无 revision；pull/native undo 不失效 |
| changeset | 历史事实 | 新行封账较强；legacy 允许 null hash；无 GC |
| checkpoint/NV | 派生快照/指针 | NV 精确绑定；生成 OFF、无 GC/规模基线；NV 计数/事件疑似未维护 |
| variables | 每 PS 事实 | 文档级/配置级变量缺失；表达式写入物化 |
| tabs/configs/references | 数据管理事实 | 未成为一等对象 |

**关键语义**：`FeatureOp`/本地 save 成功 = **本地已保存**，不等于云端已持久化；
只有封账 changeset 才是云端事实。checkpoint 不是 save ack。

---

## 4. 草图 / 约束 / 参数化特征深评

### 4.1 草图 / 约束

**优势**

- 单一写管道；sketch `params` 是事实源，native geometry stream 清空；
- solver-neutral 边界；19 约束/5 实体端到端；
- external refs fail-closed（bodyEdge/PIERCE/bodyFace 外环）；
- region 提取确定性（闭环、包含树、孔、精确面积）；
- 变量/表达式有类型门与多事务 undo 分组。

**关键短板**

1. **实体/约束/region 身份不稳定（Critical）**：见 §6 I2。删除/重编号/面积顺序
   变化可让下游特征消费到另一个实体/区域；无 feature→entity 依赖索引。
2. **草图画/面关联是快照（High）**：sketch plane 存快照；模型面草图的源面未跟踪；
   cPlane 被引用时禁止编辑而非传播。
3. **求解器契约是 solver-shaped 子集（High）**：新增 ellipse/conic/text/N 点样条
   需要 DTO、normalizer、solver、region、UI、测试全链改动；libslvs 是同步 native，
   大草图阻塞事件循环；换绳墨是语义重实现。
4. **表达式/变量模型偏弱（Medium/High）**：计算器语法、无 units/functions/
   cross-scope；写入物化，读取/重建不重算；每 PS 变量，无文档级/config 叠加。
5. **尺寸两条写路径（Medium/High）**：数值走 `updateSketchConstraint`，表达式走
   整表 `updateSketch`；无公差/单位模型。
6. **自动推断/诊断不成熟（Medium/High）**：仅端点自动焊接；无水平/垂直/平行
   实时推断、Constraint manager/Profile inspector 完整契约、DOF/冲突数值视图。
7. **撤销/重算/缓存分裂（High）**：原生 tx undo 与 OpLog undo 两套；sketch op 在
   OpLog 中非全可逆；20s push 清空原生 undo；cache 失效未与 native undo/pull 绑定。
8. **无版本化契约（High）**：sketch/feature params 无 `paramsVersion`；旧 reader
   可能 strip 未知字段；无旧库 fixture/迁移矩阵。

### 4.2 特征平台

**优势**

- 21 个 FeatureType、真实 backend evaluator/内核路径、事务与失败保留旧几何；
- `FeatureDrives` 有 fan-in/fan-out 边与脏闭包；
- scope、tombstone、读写门、write lease、作者字段是实质基础；
- PartStudioMigration 是真实 studio 复制/重放路径（但不是 params schema 迁移）。

**关键短板**

1. **无 Manifest 单一事实源（Critical）**：ADR-G2-01/v0 仅 Proposed；21 类型靠
   手写注册点；无 manifest hash/运行时握手；shared package 1.0.0 vs interface 1.85.0（2026-11-30 快照；2026-12-07 当前 1.88.0；1.87.0 为 2026-12-06 时点）；
   FeatureDialog 6,761 行，form model 无前端消费者。
2. **无输出端口/图执行（Critical）**：每特征单输出、每 body 单源、`orderKey` 执行；
   split 单侧、mirror 不产生 new-body port、pattern/boolean 单结果；多目标输出是
   终端特例；下游引用 featureId 而非 portId。
3. **隐藏依赖（High）**：`featurePattern`/`featureMirror` 直接读源 feature cache，
   不建 FeatureDrives 边、不做 scope 校验；reorder/delete 守卫覆盖不到。
4. **Topology/Selection 身份不完整（Critical）**：内核面/边 ID 在测试的 split/rebuild
   稳定；但 face refs 缺 body/workspace、无 vertex 持久 ID、无 revision/validity、
   无 occurrence path；选择只有 ownerBodyKey+topologyId。
5. **状态/历史缺失（High）**：tail-only 删除、结构键不可改、无 rollback bar/
   pause rebuild/feature history 执行器；抑制 NEW-body 是冻结旧几何。
6. **Undo/cache/pending 不闭环（Critical）**：cache 按 dbKey、无 pull/native undo
   失效；20s push 清空 native undo；无服务端 push outbox；OpLog 只覆盖部分 op；
   无 opId/baseChangeset/idempotency/output receipt。
7. **预览/验证分裂（High）**：preview 与 commit 镜像验证，不是同一 validate/plan；
   冷缓存 preview 可 `ensureWarm` 写几何；warning filter 无生产者。
8. **特征家族广度不足（High）**：17/38 核心工具映射；18 个仅 gated；3 个无入口；
   曲面/曲线/钣金/框架/MBD/Thread/Wrap/Decal/Derived/Variable Studio 等未成
   FeatureType/子系统。

### 4.3 数据管理

**优势（相对 2026-11-22 评估的实质进步）**

- changeset 账本：append-only 触发器、单根/链头校验、服务端 SHA-256/大小校验、
  引用感知删除、悬挂 TTL 恢复；
- checkpoint 控制面/worker/readback 真实；NV 精确绑定；只读版本打开；
- per-session briefcase 默认 enforce；会话文件/Editor/undo 作者过滤；
- Hub ACL 单一解析器判 groups/shares/deny/expiry；
- 服务端读初始化 no-write；版本打开不回退 head。

**仍缺的层（High/Critical）**

1. **Typed tabs/workspace**：无 `LubanTab`/`listTabs`/`TabDirectory`/
   `WorkspaceModule`；Part Studio 靠 label/partition 发现；WorkspaceRef 无 kind/tabId。
2. **版本图/分支/合并/恢复/比较**：只有线性 changeset + NV + checkpoint；无 branch
   对象、无 merge Keep/Merge/Replace、restore 仅 dry-run、compare 仅 ledger 范围；
   无 content diff/冲突 UX。
3. **Configurations/文档级变量/paramsVersion**：按钮占位；`configId` 仅保留；变量
   每 PS；无 config set/override/可见性/缓存键；params 无版本字段。
4. **References/Derive/Where Used**：version-ref flag OFF 且无消费者；草图仅同文档；
   无 Reference Manager/引用索引/Where Used/跨文档版本 pin。
5. **Release/PDM/BOM**：无 Candidate/Approval/Revision/PartNumber/Obsolete/BOM/
   Where Used/Arena；部署 release 与 PDM release 必须分开。
6. **权限/归因/审计默认**：MS B3 读/写默认 OFF；`AUTHZ_ENFORCE` off；共享 key
   可绕 RBAC；归因默认 off；B7 非 WORM、覆盖有洞。
7. **持久化 pending/outbox**：20s autosave + 客户端内存重试；reload 可丢未推送窗口；
   无服务端 outbox/ack/幂等/对账。
8. **Checkpoint 生命周期/规模**：生成默认 OFF、无 GC/scrubber、无 200/1000 冷开
   p50/p95；`namedVersionCount`/事件疑似未维护；pull 后特征缓存不失效。
9. **多实例/HA**：单 MS、外部 lease 设计-only、C7 默认 OFF、无双实例不双写证据。
10. **Import/export**：只有 GLTF/DXF 草图；STEP/IGES/Parasolid/DWG/DWT 缺失或
    受许可限制。

---

## 5. 数据处理不变量审计

> 这是“数据处理是否合理”的判定表。Met = 当前主链满足；Partial = 部分路径满足；
> Violated = 存在静默错误或关键路径未闭环；Absent = 数据模型不存在。

| ID | 不变量 | 判定 | 证据/后果 |
|---|---|---|---|
| I1 | **单一事实源**：BIS+params 是事实，checkpoint/几何/region 是派生 | **Met（有 caveat）** | 主链正确；变量每 PS；NV 计数/事件未维护；派生 cache 可陈旧 |
| I2 | **稳定身份**：文档/tab/feature/草图实体/约束/region/topology/part/config/ref | **Violated（Critical）** | sketch 实体/约束局部整数；region 面积索引；无依赖索引 → 静默改指；face refs 缺 body/workspace/vertex/validity |
| I3 | **事务与失败语义**：预览零副作用、失败零变更、本地 save ≠ 云端 ack | **Partial** | 写事务 fail-closed；preview 冷缓存可写；20s push/本地 save 语义未产品化 |
| I4 | **不可变历史/账本**：append-only、父链/hash、无洞、引用保护 | **Met（新行）/Partial（legacy）** | 新行触发器/SHA/引用删除；legacy null hash；无 GC；orphan blob |
| I5 | **确定性重建/冷开**：同 params+kernel 版本 → 同结果；版本打开不回退 head | **Partial** | body 几何持久化；cold reopen 窄切片；cache 无 revision；无 200/1000/字节级确定性 |
| I6 | **依赖驱动重算/缓存失效**：pull/native undo/编辑后不返回陈旧几何 | **Violated** | pull 后 FeatureOutputCache 无失效；native undo 无显式失效；变量全量 rebuild |
| I7 | **Undo/历史所有权**：单一用户可见 undo；push/autosave 不静默破坏 | **Partial/Violated** | 原生 tx、OpLog、Hub history 多套；20s push 清空；作者过滤存在但未全覆盖 |
| I8 | **版本化契约/迁移**：paramsVersion、严格 schema、旧库 fixture、回滚 | **Violated** | sketch/feature 无版本；未知字段可 strip/持久；package/interface 未对齐；无 fixture 矩阵 |
| I9 | **引用/配置解析**：source doc+version+tab+config；fail-closed；Where Used | **Absent/Violated** | 仅同文档草图 refs；version-ref flag off；无 configurations/Reference Manager/Where Used |
| I10 | **持久 pending/归因/审计/生命周期**：outbox、真实用户、GC、规模 | **Partial/Violated** | 无服务端 push outbox；归因默认 off；B7 非 WORM；checkpoint 无 GC；无规模基线 |

---

## 6. 返工风险登记

| ID | 风险 | 严重度 | 证据 | 若忽略 |
|---|---|---|---|---|
| R1 | 草图实体/region 身份不稳定 | **Critical** | 局部 int ID、面积排序 region、无依赖图 | 下游特征静默改指；更多特征只会扩大错误面 |
| R2 | 特征执行器单源线性/单输出/tail-only | **Critical** | 单输出、每 body 单源、orderKey、无端口 | split/mirror/pattern/多输出/历史编辑无法增量补齐；需执行器重写 |
| R3 | 数据管理平台缺失（tabs/version graph/config/ref/PDM） | **Critical** | 0/12 家族完整；0 账本行 | Assembly/Drawing/BOM/Release/PLM 建在错误身份上 |
| R4 | 信任边界/lease/归因默认不强制 | **Critical** | MS B3 OFF、共享 key、归因 off、无 C5 | 不能宣称多用户/企业/PDM；安全返工 |
| R5 | Undo/cache/autosave/pending 不一致 | **High** | 无 pull/native undo 失效、20s push 清空、无 outbox | 陈旧几何、丢未推送编辑、undo 语义不可信 |
| R6 | Manifest/paramsVersion/手写注册点 | **High** | 21 类型多注册点；无 manifest/hash；package 1.0.0 | schema 漂移、旧数据损坏、跨仓发布不可信 |
| R7 | 草图平面/面关联快照化 | **High** | plane snapshot；cPlane 引用禁改 | 参数化面关联/重建失败；用户被迫删除重建 |
| R8 | Solver 契约/实体/性能 | **High** | 5 实体、19 kind、同步 native、无 units | 实体扩展多线改动；大草图阻塞；绳墨替换变重实现 |
| R9 | Checkpoint 生命周期/规模/pull 缓存 | **High** | 生成 OFF、无 GC、无 200/1000、pull 不失效 | 冷开线性劣化、版本/规模证据缺失 |
| R10 | 缺失特征族/子系统 | **High** | 曲面/钣金/框架/曲线/MBD 等 0/1 | 不能做 Onshape 主要功能；需独立 ADR/内核/许可 |
| R11 | 预览/验证/警告/审计幂等 | **Medium/High** | preview 镜像验证可写；warning 无生产者；无 opId | UI/Agent 预览与提交分歧；重试重复特征；审计不可复现 |
| R12 | Import/export/PDM release 术语与许可 | **Medium/High** | 只有 GLTF/DXF；部署/PDM release 混用 | 产品承诺错误；发布状态机建错对象 |

---

## 7. 目标架构原则

1. **身份先于广度**：文档/tab/workspace/version/feature/实体/约束/region/
   topology/part/config/reference 都必须有稳定、可迁移、可 fail-closed 的身份。
2. **Manifest-first 单一事实源**：schema、表单、DSL、capability、AI spec、校验、
   迁移从同一 manifest 生成或校验；手写注册点只允许短期影子。
3. **显式图/端口/多输出**：特征 inputs/outputs 是契约；执行按 history-ordered
   evaluator（`historyPosition`；DAG 只做依赖校验/cycle/dirty/失效，不作执行顺序权威；
   D-03 A，2026-12-06）；下游引用 `{featureId, portId}`；一个输出端口一个生产者；
   禁止隐藏 cache 引用。
4. **参数版本化**：`paramsVersion` + 严格 schema + 未知版本 fail-closed +
   旧库 fixture + 迁移/回滚；package/interface/manifest hash 对齐。
5. **确定性重算与 revisioned cache**：pull/native undo/编辑后缓存失效；
   预览零副作用；读路径不隐式写；冷开可复现。
6. **单一 undo/历史语义**：用户可见操作组、per-user/session、push 不清空或显式
   说明；OpLog/原生 tx/Hub history 的关系成契约。
7. **数据管理是平台层**：typed tabs、workspace/version graph、branch/merge/
   restore/compare、configurations、references/Where Used、release/PDM 按依赖建设。
8. **信任边界默认强制**：每个数据入口是 PEP；真实用户归因；共享 key 退役；
   审计不可变/可保留。
9. **失败封闭/不静默**：未知 schema/版本/引用/配置必须显式错误；不得近似/回退/
   静默 no-op。
10. **证据与账本**：七维能力 + AML 架构等级 + Onshape corpus 映射；没有证据不得
    标 full/AML-4；gated 不等于 planned。

### 7.1 目标分层

| 层 | 目标 | 当前 AML |
|---|---|---|
| 数据/文档层 | typed tabs + workspace/version graph + NV/checkpoint + configs + references + ACL/audit + release/PDM | 0-3 |
| 契约层 | Feature Manifest + paramsVersion + inputs/outputs + TopologyRef/SelectionRef + command/undo | 0-2 |
| 执行层 | DAG/多输出执行器 + 确定性 kernel + revisioned cache + preview 零副作用 | 1-2 |
| 草图/约束层 | 实体×约束×solver 矩阵 + 稳定 ID/region + 平面/面关联 + expressions/units | 1-2 |
| 验证层 | 七维账本 + AML 矩阵 + corpus→spec + oracle + 冷开/迁移/负例 | 1-2 |

---

## 8. 决策清单与 G2 映射

| ID | 必须裁决 | Owner | 阻塞 |
|---|---|---|---|
| D1 | 产品范围：Part Studio 子集 vs Onshape 级（装配/工程图/PDM 是否纳入阶段目标） | 技术负责人 | 所有排期/范围 |
| D2 | 协同模型：单写者+多只读 / 异步多 briefcase / 真同时编辑 | 技术负责人+架构师 | 多用户/评论/presence/undo |
| D11 | 特征图/多输出执行器 vs 有限线性链 | 总架构师 | 特征家族/历史编辑/输出身份 |
| D12 | 授权/租户边界与默认 enforce | 安全/平台 | 分享/PDM/企业 |
| D15 | 账本冻结/checkpoint/历史压缩/恢复 | 总架构师+数据 | 版本图/冷开/规模/PDM |
| D16 | 用户归因与审计身份 | 安全/平台 | 审计/发布/BOM/配额 |
| **D17** | 草图/region 持久身份 + 平面/面关联 + feature→entity 依赖 | 总架构师+草图 owner | 所有下游特征数据完整性 |
| **D18** | 数据管理目标模型：typed tabs/version graph/branch/config/reference/PDM | 技术负责人+架构师 | Assembly/Drawing/BOM/Release/PLM |
| **D19** | Manifest/paramsVersion/package-interface 对齐与冻结路径 | 总架构师+契约 owner | G2 C1/C2/C3；所有新特征 |
| **D20** | Undo/cache/pending/outbox/autosave 语义 | 架构师+平台 | 用户历史/Agent/协同 |
| **D21** | Solver 实体/约束扩展与性能目标 | 架构师+求解器 owner | 草图家族/大文档/绳墨 |
| **D22** | PDM Release 与部署 release 的边界/命名/对象 | 技术负责人+PDM owner | Release/BOM/PLM |

### 8.1 与 G2 C1–C8 的映射

| G2 契约 | 本评估对应 |
|---|---|
| C1 Feature Manifest + paramsVersion + 握手 | R6、D19；WP2-1 |
| C2 inputs/outputs 端口信封 | R2、D11；WP2-2 |
| C3 TopologyRef/SelectionRef | R1/R2；WP2-2 |
| C4 typed tab/workspace | R3、D18；WP3-3 |
| C5/C6 session/command/undo | R5、D20；WP2-3 |
| C7/C8 批量读取/格式标签 | R9/内核边界；后续 |

**G2 冻结前置仍包括 G1 的真实归因、全入口 ACL、不可变账本/悬挂恢复、NV 只读
打开、会话隔离、CI 门、读路径无写。当前 G1 0/15；G2 不能冻结。**

---

## 9. 排序与不做什么

### 9.1 推荐顺序

1. **真值与决定（2 周）**：批准本评估；完成 D1/D11/D15/D17/D18/D19/D20 的裁决；
   建立家族级账本/矩阵；分配 owner；明确 G1→G2 依赖；不写新特征。
2. **身份与契约（4 周）**：草图/region 身份 AIRR；feature→entity 依赖；paramsVersion/
   manifest 草案；TopologyRef/SelectionRef 信封；undo/cache 现状测试；typed tab/
   version-ref 兼容 Spike；checkpoint 规模基线。
3. **数据管理核心（8–12 周）**：typed tabs、version graph/branch/restore 设计；
   configurations/reference 契约；trust boundary/lease 前置；checkpoint GC/规模；
   pull 缓存失效；不先做 branch/merge UI。
4. **执行器与家族（其后）**：DAG/多输出原型；split/mirror 两端口；曲面/钣金/
   框架/MBD 等独立 ADR；PDM/BOM/PLM 状态机。

### 9.2 不做什么（硬门）

- 不在 R1/R2/R6 解决前新增特征族或 AI 工具；不把 gated 当 planned。
- 不在 typed tabs/version graph 前做 Assembly/Drawing/BOM/Release UI。
- 不在 ledger freeze/checkpoint 前做 branch/merge/restore。
- 不在 configurations/paramsVersion 前做 config-aware release/BOM。
- 不在 G1 信任边界/lease 前宣称多用户/HA/企业级。
- 不把部署 release 与 PDM release 混用；不把 checkpoint 当 save ack。
- 不以运行时 25 个 `full` key 宣称能力完成；账本 `full=0`。

### 9.3 完成定义

任何“架构目标完成”必须同时有：决策/ADR/AIRR、契约版本、代码（如批准）、
单元+契约+真栈证据、旧库/迁移/回滚、数据不变量测试、文档/账本更新。
“默认 off”“入口可开”“单测绿”都不等于完成。

---

## 10. 不宣称

- 不宣称 Onshape 全量建模能力、全部草图/约束/特征完成、完整数据管理流程、
  PDM/Release/BOM、多人实时协同、HA/规模/生产就绪。
- 不宣称 G0/G1/G2/G3 通过；当前 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
- 本评估是架构判断与计划输入，不是 Gate 证据、不是冻结记录、不是实现授权。
