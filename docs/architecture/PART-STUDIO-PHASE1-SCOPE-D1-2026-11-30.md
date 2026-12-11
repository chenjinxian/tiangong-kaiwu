# D1 — Part Studio Phase 1 范围决策（2026-11-30）

> 状态：**Owner-approved 2026-11-30（D1-1..D1-5；1C 纳入 Phase 1）；不是 ARB
> 签字、不是 Gate、不是冻结、不是实现授权。**
> 依据：[建模架构与数据管理评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md)、
> [能力与成熟度矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)、
> [P1 下一阶段目标](./P1-NEXT-GOALS-2026-12.md)、Onshape Help 527 主题语料。
> 目标：回答“Phase 1 的‘Part Studio 全部草图/约束/特征’到底包含什么、按什么
> 波次交付、哪些明确排除”，为 Phase 0.5 与 MCP 接口规格提供唯一范围基线。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 需要 owner 裁决

| ID | 决策 | 推荐 |
|---|---|---|
| **D1-1** | Phase 1 是否定义为 **Full Part Studio（建模工具全集，分 1A/1B/1C）** | **Owner 批准：Full Part Studio** |
| **D1-2** | 是否接受本文的明确排除/后置清单（FeatureScript、CAM/PCB、Assembly、PDM、实时协同、许可导入） | **Owner 批准：接受排除/后置清单**；FeatureScript 若必须纳入，另立 1D 语言平台轨道 |
| **D1-3** | 1C（曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格）是否在 Phase 1 内 | **Owner 批准纳入 Phase 1，作为独立子轨道**；不排除 |
| **D1-4** | Phase 1 数据管理最小集与协同模型 | **Owner 批准：**typed tabs/版本/checkpoint/NV/只读、配置/变量、单写者+多只读；branch/merge/PDM 后置但契约预留 |
| **D1-5** | MCP 接口规格是否采用 Manifest-first 生成 | **Owner 批准：**强制 Manifest-first；禁止第三套手写契约；排除项也必须在规格中显式列明 |

> **Owner 批准记录（2026-11-30）**：D1-1 Full Part Studio；D1-2 排除清单接受；
> **D1-3 1C 纳入 Phase 1（独立子轨道）**；D1-4 Phase 1 数据最小集/单写者+多只读；
> D1-5 MCP manifest-first。批准为范围决策，不是 ARB/Gate/实现证据；技术负责人/
> 总架构师的具体人员仍待任命。
>
> 未签字前，Phase 1 只能用“候选范围”表述；不得对外称“全部 Part Studio 已完成”。

### 0.1 标签交叉表（2026-12-08）

> 2026-12-08 `D-P1-01` 选项 A 把 Phase 1 定义为两环（P1-A 核心 / P1-B 全量）；
> 本文仍用 owner-approved 的 1A/1B/1C 标签。两套标签不冲突，对应关系如下：

| D1 标签（本文） | 本文内容 | 2026-12-08 两环（`D-P1-01` A） |
|---|---|---|
| 1A | 草图/约束地基（21 创建实体、15 手动约束、10 尺寸行（9 类 + SK-D10）、编辑/诊断、Region 身份） | **P1-A**（含 v2 身份/求解器/UI/数据最小集结构层） |
| 1B | 核心实体/特征与数据复用 | 核心实体特征（F-1..F-5、F-7、F-8、F-13..F-15）与特征树/UI/数据最小集归 **P1-A**；Derived/Variable/Query Variable/Composite/Tag、Configurations、Wrap/Emboss/Decal、External Thread 归 **P1-B** |
| 1C | 曲面/曲线、钣金/框架/Flex PCB、MBD/PMI/材料/表格 | **P1-B**（两环均属 Phase 1；P1-A 通过前 P1-B 不得产品化） |

> 标签映射不改变本文 Owner-approved 范围；行级矩阵与执行计划见
> [`PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`](./PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md)
> 与 [`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md) §2。

---

## 1. Owner 指令与解释

Owner 2026-11-30：

1. **Phase 1**：实现 Part Studio 需要的全部草图、约束、特征功能，严格对齐 Onshape；
   然后编写全部接口规格设计文档，用于后续 MCP 服务。
2. **Phase 2**：增加装配功能。

本文的解释：

- “全部 Part Studio”按 **Onshape Part Studio 工作区可见的建模工具/诊断/数据复用
  工具**理解，不等于 Onshape 全产品（Assembly/Drawing/PDM/Render/CAM/PCB 不在
  Phase 1 建模范围）。
- “严格对齐”按 Onshape Help 的工具/选项/生命周期/数据语义 + 七维能力门 +
  本文 AML 评估，不以 UI 入口或 demo 为准。
- “全部接口规格”指 **Phase 1 纳入范围内的全部工具/数据语义**；排除项必须明确
  写出，不能假装覆盖。
- Phase 1 可以先写规格再全部实现，但**规格必须由 Manifest/身份/端口契约生成或
  校验**；否则规格会与实现漂移。

---

## 2. 基准规模（必须先承认）

| 维度 | Onshape 基准 | 当前 | 备注 |
|---|---:|---|---|
| 草图主题 | 58（55 工具/诊断页） | 5 求解实体 / 19 约束 | 21 创建工具、10 编辑工具、15 手动约束、9 类尺寸 |
| 核心特征主题 | 40（38 工具） | 21 FeatureType | 17 个核心工具有映射；18 个仅 gated；3 个无入口 |
| Feature Tools | 81 主题 | 21 FeatureType | 含曲面/曲线、钣金/框架、MBD/材料/表格等 |
| 数据管理 | 68 主题 / 12 家族 | 0/12 完整 | Phase 1 只取 Part Studio 所需最小集 |
| 能力账本 | 126 行 | `full=0` | partial 73 / gated 51 / blocked 2（2026-11-30 快照；当前分布见 `MODELING-CAPABILITY-MATRIX-2026-11-30.md` §0.3）；证据 11/126 |

**结论**：即使只做核心实体特征，当前也只有约 21 个“可执行骨架”；“全部 Part Studio”
是一个多波次、跨内核/许可/子系统的工程，不是一个季度的功能清单。

---

## 3. 推荐范围：Full Part Studio，分波交付

### 3.1 Phase 1A — 草图/约束地基（必须先完成）

**纳入**

- 草图容器/平面/选项：平面、面、Mate Connector 源；Disable imprinting/Show
  constraints/Show expressions 等生命周期语义。
- 21 创建实体：line/midpoint line、3 rectangle、2 circle、ellipse、3 arc、
  elliptical arc、conic、2 polygon、spline/Bezier/control point、point、text、slot。
- 15 手动约束 + 自动推断/自动约束语义；pierce/normal/curvature/flow 等按 Onshape。
- Dimension 9 类尺寸族、驱动/从动、公差、表达式、负值/放置规则。
- 变量/表达式/Variable Studio（文档级 scope 进入 Phase 1 数据最小集）。
- Profile/Region：闭环/嵌套/孔/imprint/Profile inspector；**持久 region 身份**。
- 外部引用：同文档 bodyEdge/bodyFace/PIERCE/INTERSECTED/SILHOUETTED；跨文档
  引用归入 1C/Phase 2 引用模型。
- 10 个草图编辑工具、诊断（Constraint manager/Profile inspector/DOF/冲突/
  redundant）、sketch lifecycle/undo/transaction。
- 全局选择/数值/对话框/推断抑制/undo 粒度契约。

**退出条件（架构/数据）**

- 实体/约束/region 稳定 ID + feature→entity 依赖索引；删除/重编号/area flip
  **0 silent retarget**。
- 草图平面/面关联、表达式/单位、undo/cache 语义有 AIRR/ADR 与测试。
- 21 实体 × 15 约束 × solver 组合矩阵有状态/证据。

### 3.2 Phase 1B — 核心实体/特征与数据复用

**纳入（按 Onshape Part Studio 工具族）**

- 基础实体/曲面/薄壁：Extrude、Revolve、Sweep、Loft、Thicken、Enclose。
- Blend/Draft：Fillet、Face Blend、Chamfer、Draft、Body Draft。
- 壁/孔/螺纹：Rib、Shell、Hole（含钻表/start plane/Mate 轴）、External Thread。
- Pattern/Mirror/Boolean/Split/Transform：linear/circular/curve pattern、mirror、
  boolean、split、transform 的全部分支（skip/centered/second direction/
  keep tools/multi-output）。
- 直接编辑：Delete Part、Modify Fillet、Delete Face、Move Face、Replace Face。
- 构造/参考：Plane、Helix、Mate Connector。
- Wrap/Emboss、Decal。
- 数据复用：Derived、Variable、Query Variable、Composite Part、Tag。
- Feature configurations（Part Studio 特征配置；数据管理完整 PDM 仍在后）。
- 草图外但 Part Studio 必要的 Variable Studio/表格（Variable/Hole/Custom/
  Routing 表按范围逐步纳入）。

**前置**

- Manifest/paramsVersion/inputs-outputs/ports/DAG 的 Phase 0.5 决策与切片；
  多输出/拓扑引用/feature history 契约。
- 曲面/曲线内核暴露、许可（如需要）与 ADR；不得先做 UI 再定内核。

### 3.3 Phase 1C — 独立子系统（是否纳入由 D1-3 决定）

| 子轨道 | Onshape 基准 | 现状 | 建议 |
|---|---|---|---|
| 曲面/曲线 | 18 工具（7 曲面 + 11 曲线） | 0 FeatureType；gated | **纳入 Phase 1C**（若 Full Part Studio）；独立 ADR/内核暴露 |
| 钣金/框架/Flex PCB | 24 文档（22 工具 + 2 数据库：15 钣金工具含 Finish、5 框架工具、2 Flex；Forms/Frame Profiles 库为数据） | gated；明确排除过 | **纳入 1C 或书面排除**；独立子系统/折弯表/展开图 |
| MBD/PMI/材料/外观/表格 | 1C-B 核心 8 主题（5 MBD/PMI/公差 + 2 材料 + 1 外观）+ 3 表格主题拆分（Variable/Hole→1B，Custom 排除，Routing→1C-S） | 仅 gated/无 | **纳入 1C 或书面排除**；依赖稳定面引用/尺寸/配置 |

> **计数勘误（Owner-approved 2026-11-30）**
> - **1C-M**：Help `ps-sheet-frame` 自报 23 主题（15/6/2），其中 2 个是数据库页；
>   `Finish Sheet Metal Model` 在 `ps-advanced-mbd` 是独立主题，未计入 23。1C-M 按
>   **24 文档 = 22 工具 + 2 数据库** 计；不改变 1C 纳入结论。
> - **1C-B**：Help 组 4/14 的 32 主题混合 1C-S 18 + 1C-M 1 + 共享列表/工具 2 +
>   1C-B 相关 11；1C-B 自有 **8 核心主题**；Variable/Hole 表归 1B，Custom 表排除，
>   Routing 表属 1C-S。原 “32 主题” 是组级计数，不是 1C-B 净范围。
| Custom Features / FeatureScript | 1 工具 + Studio | gated；排除 | **推荐排除 Phase 1**；如必须纳入，另立 1D 语言/解释器平台 |

**结论（owner 已批准）**：Phase 1 = **1A + 1B + 1C**，且 1C 是三个独立子项目
（曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格），不是加几个 FeatureType。
1C 需要独立 ADR、内核/许可评估、owner/团队与验收；Phase 0.5 只做 1C 的
范围/ADR/许可/内核差距计划，不实现 1C。

---

## 4. 明确排除 / 后置（推荐）

| 项 | 原因 | 何时 |
|---|---|---|
| Assembly、Mate、BOM、Assembly BOM | Owner 定为 Phase 2 | Phase 2 |
| Drawing / MBD 发布 / 图纸 | 独立产品域 | Phase 2+ |
| Release / PDM / Approval / Revision / Part Number / PLM/Arena | 完整数据管理产品层，不是 Part Studio 建模 | 后续阶段；契约预留 |
| 实时协同、presence、评论、任务、Follow、真同时编辑 | 需独立协作/操作流；当前单写者+多只读 | 独立轨道；Phase 1 不宣称 |
| FeatureScript 解释器 / Custom Features | 语言/运行时平台，非核心 Part Studio/MCP | 1D（仅 owner 明确要求） |
| CAM Studio / PCB Studio / Render Studio / Simulation | 非 Part Studio 建模；独立产品 | 后续 |
| STEP/IGES/Parasolid/DWG/DWT/InterOp/Healing | 许可/内核边界；当前只有 DXF 草图/GLTF | 许可/ADR 后 |
| 移动端专属限制/账户/计费/企业治理 | 非建模架构；另立产品/平台轨道 | 后续 |

**注意**：排除不等于永远不做；本表只定义 Phase 1 范围。任何排除都必须在能力
账本/MCP 规格中显式写“excluded”，不得留白。

---

## 5. Phase 1 数据管理最小集（必须与建模同批设计）

Phase 1 不是完整 PDM，但以下不能缺，否则 Part Studio 不可用/不可测试：

1. **typed tabs**：Part Studio + Variable Studio；document/tab 身份；legacy
   `listPartStudios` 双读，不迁移旧文档。
2. **身份**：document/tab/feature/sketch entity/constraint/region/topology/
   part（Part Studio 内 body）稳定引用；config/reference 身份预留。
3. **paramsVersion/配置**：sketch/feature params 版本化；feature configurations；
   文档级变量/表达式；未知版本 fail-closed。
4. **版本/checkpoint**：changeset 封账、Named Version 精确绑定、checkpoint 生成/
   保留/规模、只读版本打开；不回退 head。
5. **协同最小集**：per-session briefcase、单写者 + 多只读、真实用户归因、
   每入口 ACL（至少单租户）；明确不宣称实时协同。
6. **持久化语义**：push/ack/失败/重试/未推送窗口可见；服务端 outbox 或明确的
   契约限制；FeatureOp 本地成功 ≠ 云端持久化。
7. **Phase 2 预留**：occurrence/part 身份、typed Assembly tab、版本/配置引用、
   ports/DAG、拓扑稳定；不在 Phase 1 实现装配，但契约不能堵死。

branch/merge/restore/config-aware release/PDM/BOM 可在 Phase 1 后，但数据模型
必须预留版本图/配置/引用槽位；否则 Phase 2 装配/PDM 返工。

---

## 6. MCP 接口规格范围

**必须覆盖 Phase 1 纳入的全部工具与数据语义**：

- 工具：每个纳入的草图实体/约束/尺寸/编辑工具/FeatureType/数据复用工具/配置；
  每个工具的参数 schema、默认值、互斥/条件、单位、错误码。
- 选择/引用：SelectionDomain、TopologyRef、草图 entity/region、body/face/edge、
  version/config/reference；歧义必须 fail-closed。
- 生命周期：preview/commit/cancel/undo/redo、事务组、失败零变更、push/ack。
- 数据：paramsVersion、manifestHash、interfaceVersion、配置上下文、版本目标。
- Agent/MCP：工具描述、输入/输出、幂等键、重试语义、HITL 破坏性操作、权限/
  审计；禁止绕过 FeatureOp/直改标准管道。
- 排除项：在规格中显式列出，不生成 MCP 工具。

**生成方式**：Feature Manifest 是唯一来源；规格/工具 schema 由 manifest 生成或
校验，manifest hash 与 package/interface 对齐；手写文档只能作为补充，不得成为
第二事实源。

---

## 7. 接受标准与签字

D1 通过需同时满足：

- [ ] D1-1/2/3/4/5 有明确选择（不是“以后再说”）。
- [ ] 1A/1B 纳入清单逐族有 owner/依赖/验收；1C 纳入或书面排除。
- [ ] 排除清单逐项写入能力账本/MCP 规格，标注 `excluded` 与理由。
- [ ] Phase 1 数据管理最小集与协同模型有决策；Phase 2 预留项列出。
- [ ] MCP 规格采用 manifest-first；排除项不生成工具。
- [ ] 技术负责人/总架构师/产品 owner 签字；Gate 不变声明。

| 角色 | 签字 | 日期 |
|---|---|---|
| 产品 owner | **批准（session）** | 2026-11-30 |
| 项目技术负责人 | 待任命/签字 | |
| 总架构师 | 待任命/签字 | |

---

## 8. 不宣称

- 本文件是范围决策，不是实现、冻结、Gate 或发布证据。
- 未签字前，不得对外称“Phase 1 全部 Part Studio 已完成/已冻结”。
- “Full Part Studio”不等于 Onshape 全产品；Assembly/Drawing/PDM/实时协同/
  FeatureScript 等按第 4 节排除或后置。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
