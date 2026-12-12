# AIRR 卷 — F1-B 实体特征（11 项）：Rib / Face Blend / External Thread / Pattern / Mirror / Boolean / Split / Transform / Decal / Delete Part / Modify Fillet

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed。不是批准、不是实现、不是证据、不是接口冻结、不是发布。**
> 本卷是 11 项 F1 特征的 **完整 AIRR（紧凑模板）草案卷**；每项开工前仍必须按
> `docs/architecture/AIRR-TEMPLATE.md` 完成正式 AIRR 评审/批准（P0-04），
> 本卷不替代该正式批准。
> 本卷不替代逐项 AIRR/ADR/CCB/ARB 批准，也不构成实现授权、测试证据、能力
> `supported`/`full` 或产品启用声明。

> **文件头计数（2026-12-12）**
> - 条目：**11/11**（全部逐项出现；interfaceId 逐字取自 registry，无遗漏、无第二 ID）
> - AIRR 状态：**catalog-only 11**；detailed 0；approved 0；implemented 0；tested 0
> - blocked-license：**1**（`PartStudio/external_thread`，B-149 / N-136）
> - NO-FINE-TASK：**8/11 条目**至少一个维度无专属细任务（维度标记 9：kernel 3、backend 2、UI 4）
> - 许可分布：**USE 8 / blocked-license 1 / 无 ACIS 2**（合计 11）
> - 证据：E2/E3 证据 **0**；`supported`/`full` **0**；能力账本 `full=0` 不变
> - 发布：**无 release**
> - Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
>   能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；
>   shared `LubanFeatureRpcInterface` 工作树 1.92.0 仍为 Proposed（CCB-20261211-003 未签）。

---

## 0. 计数、索引与统一口径

### 0.1 11 项索引

| # | interfaceId | 名称 | 范围/阶段 | contract | kernel | backend | UI | 许可 | AIRR | NO-FINE-TASK |
|---:|---|---|---|---|---|---|---|---|---|---|
| 1 | `PartStudio/rib` | 加强筋（Rib） | 后续 P2，非首切片 | C-C1 + C-C1a | N-C3；N-128（依赖 N-105/N-102） | B-C3；B-115 | C-C4；C-043 | USE | catalog-only | 无 |
| 2 | `PartStudio/face_blend` | 面过渡（Face Blend） | 后续 P2，非首切片 | C-C1 + C-C1a | N-C3；N-112（依赖 N-110） | B-C3；B-117 | C-C4；无专属 C-04x | USE | catalog-only | UI |
| 3 | `PartStudio/external_thread` | 外螺纹（External Thread） | 后续 P2，许可门；非首切片 | C-C1 + C-C1a | N-C3；N-136（blocked） | B-C3；B-149（blocked） | C-C4；无专属 C-04x | **blocked-license** | catalog-only | UI |
| 4 | `PartStudio/pattern` | 阵列（Pattern） | 后续 P2，非首切片 | C-C1 + C-C1a | C0：N-105；无专属 Pattern N | B-C2；B-108（依赖 N-105） | C-C4；C-042 | USE/平台 | catalog-only | kernel |
| 5 | `PartStudio/mirror` | 镜像（Mirror） | 后续 P2，非首切片 | C-C1 + C-C1a | C0：无 kernel；无 N 依赖 | B-C2；B-109 | C-C4；C-042 | USE/平台 | catalog-only | kernel |
| 6 | `PartStudio/boolean` | 布尔（Boolean） | 后续 P2，非首切片 | C-C1 + C-C1a | N-C2；N-102 | B-C2；B-105 | C-C4；C-041 | USE | catalog-only | 无 |
| 7 | `PartStudio/split` | 分割（Split） | 后续 P2，非首切片 | C-C1 + C-C1a | N-C2；N-126（依赖 N-102/N-103） | B-C2；B-106 | C-C4；C-041 | USE | catalog-only | 无 |
| 8 | `PartStudio/transform` | 变换（Transform） | 后续 P2，非首切片 | C-C1 + C-C1a | C0：无 kernel；无 N 依赖 | B-C2；B-110 | C-C4；C-042 | USE/平台 | catalog-only | kernel |
| 9 | `PartStudio/decal` | 贴图（Decal） | 后续 P3，非首切片 | C-C1 + C-C1a | 无（无 ACIS） | B-C9；无专属 B-1xx | C-C7；C-029 | 无 ACIS | catalog-only | backend + UI |
| 10 | `PartStudio/delete_part` | 删除零件（Delete Part） | 后续 P2，非首切片 | C-C1 + C-C1a | 无（无 ACIS） | B-C8；B-018；无专属 B-1xx | C-C6；C-028 | 无 ACIS | catalog-only | backend |
| 11 | `PartStudio/modify_fillet` | 修改圆角（Modify Fillet） | 后续 P2，非首切片 | C-C1 + C-C1a | N-C3；N-110 | B-C3；B-121 | C-C4；无专属 C-04x | USE | catalog-only | UI |

**合计 11 项。** 全部为 registry `family=F1` 行；全部 `scope=covered`（C-C0 计划覆盖），
但 **`covered` 只是规划覆盖，不是实现/验收/能力 `full` 证据**。C-C0 的 `fine` 列对
11 项全为空；本卷的 B/N/C 细任务来自 WBS/P-15，不是 C-C0 已分配。

### 0.2 为什么是这 11 项

本卷是 F1-B 子集：从 `AIRR-CATALOG-FEATURES-2026-12-12.md` 的 F1 33 项中，
选取 **Rib、Face Blend、External Thread、Pattern、Mirror、Boolean、Split、
Transform、Decal、Delete Part、Modify Fillet** 共 11 项，逐项展开为完整字段。
其余 F1 项（Extrude/Revolve/Sweep/Loft/Thicken/Enclose/Fillet/Hole/Chamfer/
Shell/Draft/Body Draft/Delete Face/Move Face/Move Boundary/Replace Face/Plane/
Helix/Mate Connector/Derived/Composite Part/Add Custom Features）不在本卷；
本卷不改变它们在目录/registry 中的任何状态。

### 0.3 字段口径

| 字段 | 本卷含义 |
|---|---|
| 状态/范围 | catalog-only、非首切片、后续阶段；未实现、未测试、未启用、default off |
| 参考/验收 | registry 的 Onshape 语义与 normal/boundary/failure 规划验收；未执行 |
| 参数/DTO | registry `targetDto`/`paramsVersion`/`definitionVersion`/字段元数据；`targetDto` 是**目标名**，不是 shared 运行时 DTO |
| 契约 | C-C0 槽位 C-C1；C-C1a 为历史/端口/投影跨切面依赖；shared 1.92 仍 Proposed |
| kernel | C0 的 N-C2/N-C3 槽位 + WBS/P-02 的 N-101..N-136 具体任务；无则明确写“无” |
| backend | C0 的 B-C2/B-C3（个别 B-C8/B-C9）+ WBS 附录 B 的 B-101..B-121/B-145..B-149；无专属 B-1xx 时明确写 NO-FINE-TASK，不硬塞 |
| UI | C0 的 C-C4（个别 C-C6/C-C7）+ WBS/P-15 的 C-0xx；无专属子任务时写 NO-FINE-TASK |
| solver | 特征本身是否调用求解器；C0 solver 槽位为 `[]` 的不虚构求解器依赖 |
| 身份/历史/ports | FeatureInstanceId、rowId、historyPosition、HistoryRow 9 类/5 态、OutputRef/OutputRevision、持久 TopologyRef；多输出 evaluator 未实现 |
| 事务/undo | FeatureOp / DirectEdit 标准管道；BriefcaseTxns + EditTxn/CommandJournal；失败零写；一次用户动作一个 undo 组 |
| 权限/审计 | 写租约、ACL、租户、服务端派生 actor、审计；不信任客户端伪造身份 |
| 测试证据 | P-12 E0–E4 目标与当前状态；E1 StandaloneDb 不等于 E2/E3；当前无 E2/E3 |
| AI/HITL | MCP/Harness 复用同一 toolId/FeatureOp/事务；破坏性操作 HITL；manifest/MCP schema 未冻结 |
| 许可/Disposition | USE / LICENSE-CHECK / LICENSE-GAP（blocked-license）/ 无 ACIS；USE 不等于 Legal 已确认 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；v1 默认；v2/typed rows default off；R2 未实现 |
| 回滚 | 关闭工具/feature flag，保留 v1 路径；无 v0 迁移；未来 schema 变更需版本化迁移+fixture+回滚 |
| 开放决策 | 该 interface 开工前仍需裁决的事项；不新造决策 ID，不新造任务 ID |

### 0.4 NO-FINE-TASK 定义与计数

**定义**：`NO-FINE-TASK` 指该 interface 在某个维度（kernel/backend/UI）**没有专属
细任务 ID**，只能借用相邻/包级任务。此时必须在“开放决策”中登记归位问题，开工前
由 WBS/P-15/C-C0 Owner 补齐或书面确认；**不得虚构 ID，也不得把包级槽位当作专属
任务完成证据**。

| 维度 | NO-FINE-TASK interface | 说明 |
|---|---|---|
| kernel | pattern、mirror、transform | pattern 的 C0 最新槽位为 N-105（Extrude 内核支撑），无专属 Pattern N；mirror/transform C0 kernel 为 `[]`，P-15 无 N 依赖；不得以“平台功能”跳过内核门 |
| backend | decal、delete_part | decal 归 B-C9，无专属 B-1xx（B-019 是材质/外观相邻任务）；delete_part 归 B-C8/B-018，无专属 Delete Part B-1xx |
| UI | face_blend、external_thread、decal、modify_fillet | face_blend/external_thread/modify_fillet 在 C-040..C-048 无专属 C-04x；decal 归 C-C7/C-029，无专属 Decal 子任务 |
| **合计** | **8 个条目** | 另 3 个条目（rib、boolean、split）在 kernel/backend/UI 均有专属或明确覆盖的细任务 |

> 说明：11/11 条目都有至少一个 B 层任务 ID（external_thread 为 B-149，decal 为
> B-C9/B-019 相邻，delete_part 为 B-C8/B-018）；NO-FINE-TASK 是**维度级**判断，
> 不是“整个 interface 无任务”。

### 0.5 许可与证据口径

| 值 | 本卷含义 | 禁止 |
|---|---|---|
| **USE** | P-02 工程处置：在既有 3D ACIS Modeler + Polyhedra 授权记录范围内，并按 N-001 Register 逐 API 登记 | 不得扩张到新模块/新符号；不得写成 Legal 已确认或 `supported` |
| **LICENSE-CHECK** | 部分授权/分类冲突；只做查核、负例、已登记基线内工作 | 书面结论/Register 关闭前不计入 conformance 退出标准 |
| **LICENSE-GAP / blocked-license** | 未授权/未确认；只允许 fail-closed/负例 | 不得开工产品接线；不得进入 conformance/baseline；不得以应用层近似实现替代 |
| **无 ACIS** | 无内核 op（Decal/Delete Part 等） | 不得借此绕开其他许可门 |

- 本卷 **blocked-license 整行仅 1 项**：`PartStudio/external_thread`（B-149/N-136）。
- `decal`、`delete_part` 为**无 ACIS**，不得误配为 B-C2/B-C3 内核特征。
- 证据级：E0 单元/契约；E1 契约/组件/StandaloneDb；E2 真栈隔离；E3 真实 UI/Agent；
  E4 工业/发布。**E1 不是真栈，jsdom/mock 不是 E2/E3**；当前 11 项均无 E2/E3。
- registry 的 `evidenceStatus`（`doc-explicit`/`doc-implied`）是**语义证据置信度**，
  不是 P-12 的 E0–E4，二者不得互相代理。

### 0.6 全局不变量（适用于全部 11 项）

1. **单一写管道**：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走
   `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；AI 复用同一
   `toolId`/事务/审计，禁止第二套建模 API。
2. **params 事实源**：特征 `params` 是设计事实源；几何/显示是求值产物；不同时写
   params 与 native geometry stream；不建第二模型库。
3. **唯一执行序**：`historyPosition` 是唯一执行序；DAG 只做依赖/cycle/dirty/失效；
   不做第二套求值。`FeatureInstanceId`/`rowId`/`historyPosition` 不得由位置派生。
4. **历史/端口**：C-C1a 的 HistoryRow 9 类/5 态、ports/definition ports、
   `OutputRef`/`OutputRevision` 是跨切面依赖；当前**产品多输出 evaluator 未实现**
   （B-012），多数 F1 的 keep tools/multi-body/pattern/mirror 端口语义未定。
5. **读面**：`getFeatureTree` 是唯一产品树；`getHistoryTree` 为 1.92 additive、
   **default off**；读面不触发 rebuild/写事务/ID 分配。
6. **事务/undo**：一次用户动作在所选 `BriefcaseTxns` 层恰一个用户可见 undo 项；
   preview 零写；失败零写；无假成功 no-op；服务端 `insertFeature` undo 尚不完整，
   缺口归 B-014/B-018，不是 B-017。
7. **权限/审计**：写租约 + ACL/租户 + 服务端派生 actor；真实用户归因进入
   receipt/审计；禁止服务账号直通用户路径；公开仓不写私有路径/native 证据/密钥。
8. **AI/HITL**：MCP/Harness 只调用现有 FeatureOp/工具；破坏性操作必须
   preview→确认→commit；manifest 21 entries、frozen 0/21，MCP schema 未冻结。
9. **版本/default off**：`paramsVersion=0`/`definitionVersion=0`；v1 仍是产品默认
   写路径；v2 信封 internal/test-only；typed rows/R2/default off；shared 1.92 为
   Proposed/unsigned；registry 126 行 `unreconciled`；不得宣称已冻结。
10. **回滚**：先关闭 feature flag/UI 工具入口，保留 v1 写路径；v0 不迁移/不回填；
    若未来 bump params/definition version，必须版本化迁移 + 旧 fixture + 回滚计划；
    native op append-only。

---

## 1. `PartStudio/rib` — 加强筋（Rib）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/rib`；family=F1；C-C0 行 `PartStudio/rib`（generatedAt `2026-12-11T16:19:23.126Z`）；registry `contractHash=sha256:4f503b1d17e813af89478e334df1bafa7b38ff926f50115ddf8baeebfe8a9308` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off；Gate 基线不变 |
| 参考 | registry `onshapeSemantics`：沿草图中心线生成薄壁加强筋；可法向/平行于草图平面，带拔模与延伸；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：法向筋；平行筋；Merge ribs；Draft；Extend profiles。边界：厚度 >0；数值上限未给出，需 live verification。失败：筋不在零件边界内；草图无效；厚度非法。 |
| 参数/DTO | targetDto=`RibTarget`（目标名，**不是** shared 运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、registry `ports:[]`；字段：`sketchCurves`(selection[],min1)、`parts`(selection[],min1)、`mergeRibs`、`direction`、`flip`、`thickness`(length)、`draft.angle`(angle)、`draft.opposite`、`extendProfiles`；无默认值冻结，live 采集前不得推进 paramsVersion |
| 契约 | C-C1（C-C0 槽位）+ C-C1a（历史/端口/投影）；shared 1.92 为 Proposed（CCB-20261211-003 未签）；manifest 未 freeze/enforce；`RibTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | N-C3；**N-128**（Rib，依赖 N-105/N-102）；N-105（Extrude 支撑）与 N-102（Boolean 支撑）为依赖；License/Disposition=`USE`（Modeler 工程处置，按 N-001 登记；不是 Legal 确认） |
| backend | B-C3；**B-115**；依赖 B-011/B-012/N-128；B-011 ordered evaluator、B-012 多输出（未实现）、B-014 undo/receipt、B-016 错误/失败零写 |
| UI | C-C4；**C-043**（Fillet/chamfer/shell/draft/rib 对话框）；复用既有工具生命周期/toolId；未实现；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；输入草图/Region 由 N-C6 2D SolverCore 产出，Rib 求值不回调 solver；草图未解算/Region 不可用时 fail-closed，不静默近似 |
| 身份/历史/ports | feature 行分配并持久 `FeatureInstanceId`、不透明 `rowId`、写入时一次分配 `historyPosition`；`parts`/`sketchCurves` 使用持久引用（TopologyRef/RegionRef）；输出 body 端口形状未定（registry `ports:[]`；单/多 body、merge ribs 与多 parts 的端口语义未决）；`OutputRef`/`OutputRevision` 仅在端口定义后适用；不得由位置/索引派生身份 |
| 事务/undo | FeatureOp（insertFeature，featureType=rib）走标准事务；设计 params、history/journal 在同一 `EditTxn`；一次用户动作在所选 `BriefcaseTxns` 层恰一个 undo 项；preview 零写；失败零写；无假成功；服务端 insertFeature undo 缺口归 B-014/B-018 |
| 权限/审计 | 沿用写租约/ACL/租户/rate limit；服务端派生 actor/groupId；真实用户归因进入 receipt/审计；不接受客户端伪造 actor；公开仓只写类别级事实 |
| 测试证据 | 目标：E0+E1 契约；N-128 E1 ctest/op conformance + E2 真实 addon 握手；B-115 E2；C-043 E3（若 UI 启用）；当前 **无证据**、未运行测试/构建/StandaloneDb/真栈；E1 StandaloneDb 不能替代 E2/E3；不得宣称 supported/full |
| AI/HITL | AI/MCP 复用 `commandId:"rib"`/FeatureOp/EditTxn，禁止第二套建模 API；Rib 为加料操作但仍修改既有 body，建议 preview→确认→commit；risk/HITL 未冻结；manifest/MCP schema 未冻结（0/21）；当前无 AI 入口 |
| 许可/Disposition | `USE`（N-128/N-105/N-102；3D ACIS Modeler 工程处置，按 N-001 逐 API 登记）；无 blocked-license；不得因模块存在/ctest 通过推断为已授权或 supported |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；产品入口 default off；v1 仍为默认写路径；v2/typed rows default off；shared 1.92 Proposed；不得冻结参数组合矩阵 |
| 回滚 | 关闭 Rib 工具/feature flag，保留 v1 路径；v0 不新增字段/不迁移/不回填；若未来 bump params/definition version，按 ADR-MAP-16 additive + 严格 parser + CCB，并补旧数据 fixture 与回滚；native op append-only；无 release |
| NO-FINE-TASK | 无（N-128/B-115/C-043 均为明确覆盖的细任务） |
| 开放决策 | 法向/平行筋的中心线语义；Merge ribs 的 body 合并身份；Draft/Extend profiles 参数组合；厚度上限（live）；N-128 与 N-105/N-102 的依赖边界；多 parts/多 body 输出与端口；DS oracle/容差；risk/HITL 级别 |

---

## 2. `PartStudio/face_blend` — 面过渡（Face Blend）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/face_blend`；family=F1；C-C0 行 `PartStudio/face_blend`；registry `contractHash=sha256:78801d45a063705e917580e36995658f0a0a7a226f787cc9477b743a65e19136` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：在相连或不相连的内/外侧面之间做过渡；可创建、分离、裁剪过渡面，控制截面/对称/约束/限制；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：Rolling ball；Swept profile + Spine；Conic/Curvature/Chamfer；Walls/Short/Long/No trim。边界：Asymmetric；Detached；Show isocurves；Caps/Limits/Help point。失败：Side 1/2 无效；Spine 无效；测量值非法。 |
| 参数/DTO | targetDto=`FaceBlendTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段含 `side1`/`side2`(selection[],min1)、`flipSide1/2`、`propagation.kind/maxAngle`、`crossSection.kind/spine`、`measurement.kind/value`、`asymmetric.secondValue/flip`、`control.kind/rho/magnitude`、`trim`、`showIsocurves.count`、`detached`、`tangentHoldLines`/`inverseTangentEdges`/`conicHoldLines`/`inverseConicEdges`/`cliffEdges`、`caps`、`limits.planes/faces/edges`、`helpPoint`；无权威默认值，live 采集前不得推进 paramsVersion |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`FaceBlendTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | N-C3；**N-112**（Face blend，依赖 N-110）；License/Disposition=`USE`（`SPAblend`/Modeler 工程处置；不是 Legal 结论） |
| backend | B-C3；**B-117**；依赖 B-011/B-012/N-112 |
| UI | C-C4；**无专属 C-04x**（C-043 是 Fillet/chamfer/shell/draft/rib，不覆盖 Face Blend）→ **NO-FINE-TASK（UI）**；不得虚构 C 任务；产品入口 default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；不依赖草图求解器；面/边选择用持久 TopologyRef，不由 solver 产出 |
| 身份/历史/ports | 过渡通常修改既有 body；Side 1/2、Spine、Hold lines、Caps/Limits 使用持久引用；`Detached`/`Trim` 变体可能产生分离/裁剪结果，输出 body/面身份与端口未定；feature 行身份/rowId/historyPosition 同上；多输出 evaluator 未实现；不得由位置派生身份 |
| 事务/undo | FeatureOp；设计 params 与 history/journal 同一 `EditTxn`；一次用户动作一个 undo 组；preview 零写；失败零写；Trim/Detached 等修改既有几何的路径必须可撤销，不得部分持久化 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；不信任客户端身份；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；N-112 E1 ctest/op conformance + E2 真实 addon；B-117 E2；C-C4 UI E3（需先补专属 C 任务）；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI 复用同一 Face Blend toolId/FeatureOp；面过渡可能裁剪/修改既有面，建议 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具/schema |
| 许可/Disposition | `USE`（N-112/N-110；`SPAblend`/Modeler 工程处置）；无 blocked-license；变半径/面圆角逐 API 后续核查 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结参数组合矩阵 |
| 回滚 | 关闭 Face Blend 工具/feature flag；无 v0 迁移；未来 schema 变更版本化迁移 + fixture + 回滚；native op append-only；无 release |
| NO-FINE-TASK | **UI 专属细任务缺失** |
| 开放决策 | Rolling ball vs swept profile 的内核路径；Conic/Curvature/Chamfer 截面；Walls/Short/Long/No trim 的拓扑语义；N-112 与 N-110 共享；Detached/Trim 的输出 body/面身份与端口；无专属 C-04x 的归位（WBS/P-15 补齐或书面确认）；live 默认值/验收 |

---

## 3. `PartStudio/external_thread` — 外螺纹（External Thread）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/external_thread`；family=F1；C-C0 行 `PartStudio/external_thread`；registry `contractHash=sha256:09a0fc1893ee445421855d76190b01b1a9476740ef616026790f62c24778b99a` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；**blocked-license 许可关闭期**：只允许 fail-closed/负例，不得产品接线、不得暴露入口、不得进入排期 |
| 参考 | registry `onshapeSemantics`：在凸圆柱面上放置装饰螺纹；**不影响几何**，图纸以虚线表示；支持 ANSI/ISO、终止、倒角、退刀与分割面；`evidenceStatus=doc-explicit`；live 默认：ANSI、size 1/4、20 tpi、blind（仍为 registry 记录，不是执行证据） |
| 验收（规划，未执行） | 正常：ANSI/ISO；Blind/Up to next；Chamfer；Undercut。边界：同尺寸可多边；Split face；Undercut 与 Split face 互斥。失败：非凸圆柱边；不同尺寸混选；Undercut+Split face 同用。**blocked-license 期间只验证 fail-closed/负例，不进入 conformance/baseline。** |
| 参数/DTO | targetDto=`ExternalThreadTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`edges`(selection[],min1)、`standard`、`size`、`threadsPerInch`（ANSI 条件）、`pitch`（ISO 条件）、`endBound`、`length`（blind 条件）、`chamfer.length/angle`、`undercut.diameter/length`、`splitFace`（与 `undercut.diameter` 互斥）；不得据 targetDto 新造 DTO |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；**装饰螺纹语义与实体螺纹内核支撑存在冲突，开工前必须裁决**；不得为绕过许可另造契约 |
| kernel | N-C3；**N-136（blocked-license）**（External Thread 内核支撑：helix/sweep/boolean；依赖 N-101/N-102/N-105）；License/Disposition=**LICENSE-GAP / blocked-license**：只允许 fail-closed/负例，不进 N-C3 conformance 退出标准或 baseline v1；不得以应用层近似实现替代 |
| backend | B-C3（C0 槽位）；**B-149（blocked-license）**；依赖 B-101/B-105/N-136；Legal 结论前只允许 fail-closed/负例，不得产品接线 |
| UI | C-C4；**无专属 C-04x** → **NO-FINE-TASK（UI）**；Legal 前不得暴露产品入口；不得以工具原型绕过许可门 |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；不依赖草图/装配求解器；若未来实现实体螺纹，helix/sweep 由内核路径决定，仍不得接线未授权 op |
| 身份/历史/ports | registry 语义为**装饰螺纹、不影响几何**：若按装饰实现，不产生 body 输出，身份是注释/外观级（面和边引用需持久 TopologyRef），端口语义未定；N-136/B-149 是**实体螺纹**（helix/sweep/boolean）——两者身份/端口模型不同，**必须裁决后才能定义**；feature 行身份/rowId/historyPosition 只在实体螺纹/历史行方案确定后适用；当前无产品端口 |
| 事务/undo | 许可关闭期无产品写路径；若未来 Legal 开放，必须走 FeatureOp/标准事务/undo，失败零写、preview 零写、一次动作一个 undo 组；当前只验证稳定 fail-closed（`blocked-license`）与零 native op/零写，不得有半成功 |
| 权限/审计 | 许可门必须在 native/服务入口 fail-closed；写租约/ACL/租户照常；服务端派生 actor；审计记录许可拒绝；公开仓不写私有 native/许可证据 |
| 测试证据 | 当前**仅允许 fail-closed/负例**（稳定 `blocked-license`、零 native op/零写）；若 Legal 开放：E0+E1 契约、E1+E2 native（N-136）、E2 backend、E3 UI；当前**无产品证据**、未运行；不得宣称 supported/full |
| AI/HITL | Legal 前**不提供 AI/MCP 工具**；不得把 blocked 能力注册为可调用工具；若未来开放，复用同一 toolId/FeatureOp，破坏性/几何修改需 HITL；当前无入口 |
| 许可/Disposition | **blocked-license**（N-136/B-149）：外部螺纹属未授权子系统；`KERNEL-BOUNDARIES.md` §3 列为独立 ADR/能力；不得因原生可运行/编译通过而产品化；不得以近似实现替代 |
| 版本/default off | 无产品启用版本；default off；`paramsVersion=0`/`definitionVersion=0`；不得冻结参数组合；不得进入 baseline v1 |
| 回滚 | 保持 fail-closed 即为回滚姿态；不新增/迁移数据；若未来 Legal 开放，需新 AIRR/ADR + feature flag + 分阶段发布；当前无 release |
| NO-FINE-TASK | **UI 专属细任务缺失**（且许可关闭期不得归位为产品任务） |
| 开放决策 | **装饰螺纹（registry：不影响几何）vs 实体螺纹（N-136：helix/sweep/boolean）必须裁决**；ANSI/ISO 标准数据来源；Undercut/Split face 互斥；Legal 是否/何时开放；B-149 是否只保留负例；UI C 任务是否在 Legal 后新增；fail-closed 错误码/错误面 |

---

## 4. `PartStudio/pattern` — 阵列（Pattern）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/pattern`；family=F1；C-C0 行 `PartStudio/pattern`；registry `contractHash=sha256:98cde4255b1d9312361ebf16d02d615cadab69cac51e2d22eef5b22f2a44c42a` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：对 Part/Feature/Face 做线性或圆周阵列；支持第二方向、居中、跳过实例、重新应用特征；Part pattern 支持 New/Add/Remove/Intersect；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：线性单方向；线性第二方向；居中；圆周 360°；圆周部分角 + Equal spacing；Opposite direction；Part/Feature/Face 三种 scope；Skip instances；Reapply features。边界：instanceCount ≥1；第二方向须有距离；圆周须有角度。失败：Direction/Axis 无效；Instance count <1；第二方向缺距离；圆周缺角度。 |
| 参数/DTO | targetDto=`PatternTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`scope`、`operation`（part 条件）、`entities`(ordered selection[],min1)、`kind`、`linear.direction/distance/instanceCount/oppositeDirection/centered`、`linear.secondDirection.direction/distance/instanceCount`、`circular.axis/angle/instanceCount/equalSpacing/oppositeDirection/centered`、`skipInstances`、`reapplyFeatures`、`mergeScope`；默认值需 live 采集 |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`PatternTarget` 与 wire DTO 对齐未完成；实例/端口契约依赖 ADR-MAP-03/08；不得新造 DTO |
| kernel | C0 最新槽位 **N-105**（非 N-C4；C0 16:19 JSON 为 N-105）；WBS/P-15 **B-108 依赖 N-105**（Extrude 内核支撑）；**无专属 Pattern N 任务** → **NO-FINE-TASK（kernel）**；不得以“平台功能”跳过内核门；License/Disposition=`USE/平台`（N-105 的 Modeler 工程处置范围内） |
| backend | B-C2；**B-108**（线性/环形）；依赖 B-011/B-012/N-105；B-108 的 kernel 依赖最终归属需在 P-02/P-15 对齐 |
| UI | C-C4；**C-042**（Pattern/mirror/transform 对话框）；复用既有工具生命周期；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；不依赖草图/装配求解器；方向/轴引用用持久 TopologyRef/PlaneRef，不由 solver 产出 |
| 身份/历史/ports | 每个实例必须有持久 `FeatureInstanceId`；`instanceIndex` 仅作非身份元数据（ADR-MAP-03 §2.2/§2.3；ADR-MAP-08 §2.5）；skip 不是删除并复用 ID；Feature pattern 的 Reapply 需按子图顺序重放并保持实例身份；Part/Feature/Face scope 的输出 body/面端口、multi-body、mergeScope 语义未定；registry `ports:[]`；多输出 evaluator 未实现 |
| 事务/undo | FeatureOp；设计 params/history/journal 同一 `EditTxn`；一次用户动作一个 undo 组；preview 零写；失败零写；Reapply 子图重放失败必须整体回滚，不得留下部分实例；服务端 insertFeature undo 缺口归 B-014/B-018 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；AI/自动化不得绕过；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；N-105 E1 ctest/op conformance + E2 真实 addon（按实际 pattern 路径确认）；B-108 E2；C-042 E3；当前 **无证据**、未运行；不得宣称 supported/full |
| AI/HITL | AI 复用同一 Pattern toolId/FeatureOp；Part pattern 的 Remove/Intersect 及大量实例创建属于可能破坏/放大操作，建议 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具/schema |
| 许可/Disposition | `USE/平台`（无独立 Pattern 许可项；N-105 在 Modeler 工程处置范围内）；无 blocked-license；不等于 Legal 已确认 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结实例/端口组合 |
| 回滚 | 关闭 Pattern 工具/feature flag；删除实例不得复用原 ID；无 v0 迁移；未来 schema/实例身份变更需版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **kernel 专属细任务缺失**（C0 最新 N-105 不等于 Pattern 专属 N；无 N-C4 细任务对应） |
| 开放决策 | C0 最新 N-105 与 catalog 旧口径 N-C4 的差异登记（以 C0 最新 + B-108→N-105 为准，但需 P-02/P-15 统一）；是否新增/明确 Pattern 内核任务；Feature/Face pattern 的求值与重放；Skip/Reapply；多 body/端口/mergeScope；实例身份与 cold-open/undo/配置；DS oracle |

---

## 5. `PartStudio/mirror` — 镜像（Mirror）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/mirror`；family=F1；C-C0 行 `PartStudio/mirror`；registry `contractHash=sha256:b4b3172c26f067abdcfec60d4aa2bb51963d4095c97aafc605770322ce0c32a2` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：沿镜像平面复制 Part/Feature/Face，并按 New/Add/Remove/Intersect 合并；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：Part 镜像 + Add；Feature 镜像 + Reapply；Face 镜像；Mate connector 平面。边界：New/Remove/Intersect；Merge with all。失败：无镜像平面；Feature 类型选到钣金；实体无效。 |
| 参数/DTO | targetDto=`MirrorTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`scope`、`operation`、`entities`(selection[],min1)、`mirrorPlane`、`reapplyFeatures`（feature 条件）、`mergeScope`；默认值需 live 采集 |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`MirrorTarget` 与 wire DTO 对齐未完成；Feature mirror 重放依赖 ADR-MAP-08 §2.5；不得新造 DTO |
| kernel | C0 最新 kernel=`[]`；P-15 的 B-109 **无 N 依赖**；可能由 transform/boolean 组合或专用路径实现，待确认；**无专属 N 任务** → **NO-FINE-TASK（kernel）**；不得因无 N 槽位跳过内核许可/能力门；License/Disposition=`USE/平台`（按实际实现路径逐 API 核查） |
| backend | B-C2；**B-109**；依赖 B-011/B-012；无 N 依赖（P-15） |
| UI | C-C4；**C-042**（Pattern/mirror/transform 对话框）；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；镜像平面/轴引用用持久 PlaneRef/TopologyRef；不依赖草图/装配求解器 |
| 身份/历史/ports | 镜像实例必须有持久 `FeatureInstanceId`；`instanceIndex` 仅非身份元数据；Feature mirror 的 Reapply 需按子图重放并保持实例身份；Part/Face mirror 的 New/Add/Remove/Intersect 与 Merge with all 产生/消费 body，输出 body 端口/mergeScope/多 body 语义未定；镜像平面身份需持久；registry `ports:[]`；多输出 evaluator 未实现 |
| 事务/undo | FeatureOp；一次用户动作一个 undo 组；preview 零写；失败零写；Remove/Intersect 等破坏性路径必须 HITL 且可撤销；不得部分合并/部分持久化 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；native 路径确认后 E1+E2；B-109 E2；C-042 E3；当前 **无证据**、未运行；无 native 路径/许可证据；不得宣称 supported |
| AI/HITL | AI 复用同一 Mirror toolId/FeatureOp；Remove/Intersect/Part 合并为破坏性，建议/要求 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | `USE/平台`（无独立 Mirror 许可项；若走 transform/boolean 则按对应 N 路径登记）；无 blocked-license；不得把“无 N 依赖”当作无许可要求 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结镜像/合并组合 |
| 回滚 | 关闭 Mirror 工具/feature flag；不迁移 v0；Feature mirror 实例身份变更需版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **kernel 专属细任务缺失**（C0 kernel=`[]`，P-15 无 N 依赖） |
| 开放决策 | 镜像的 native 路径（transform/boolean/专用 op）；Feature mirror 的 Reapply 重放语义；New/Remove/Intersect 与 multi-body/Merge with all；镜像平面身份；实例身份与 cold-open/undo；是否补 N 任务（须先改 WBS/P-02，不在本卷新造）；C0 `[]` 与 catalog 旧 N-C4 口径的登记差异 |

---

## 6. `PartStudio/boolean` — 布尔（Boolean）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/boolean`；family=F1；C-C0 行 `PartStudio/boolean`；registry `contractHash=sha256:52e5a555c756e7f2ef49f1d791909547749dfe47e2ae73b3cfa06e912204c774` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：对 Part/Surface 做 Union/Subtract/Intersect；布尔要求几何相交，两个完全分离的零件不生效；`evidenceStatus=doc-explicit`；live 默认：union/subtract/intersect；keep tools off by default（registry 记录，不是执行证据） |
| 验收（规划，未执行） | 正常：Union；Subtract + Target；Intersect；Keep tools。边界：Subtract + Offset/Offset all + Faces to offset；Opposite direction；Reapply fillet。失败：无相交几何；Subtract 无 Target；工具/目标无效。 |
| 参数/DTO | targetDto=`BooleanTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`operation`、`tools`(selection[],min1)、`keepTools`、`targets`（subtract 条件）、`offset.all`、`offset.faces`、`offset.distance`、`offset.oppositeDirection`、`reapplyFillet`；默认值需 live 确认 |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`BooleanTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | N-C2；**N-102**（Boolean unite/subtract/intersect）；License/Disposition=`USE`（Modeler 布尔工程处置；共面/相切用例待证） |
| backend | B-C2；**B-105**；依赖 B-011/B-012/N-102 |
| UI | C-C4；**C-041**（Boolean/split/hole 对话框）；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；不依赖草图/装配求解器；body/tool 引用用持久 BodyId/TopologyRef |
| 身份/历史/ports | target/tool body 使用持久 `BodyId`；Union 合并、Subtract 消费/删除 tool body、Intersect 产生交集 body；Keep tools 保留 tool body；输出 body 身份、consumed body 生命周期、mergeScope/多 body 端口未定；registry `ports:[]`；多输出 evaluator 未实现；不得由位置派生 body 身份 |
| 事务/undo | FeatureOp；一次用户动作一个 undo 组；preview 零写；失败零写；Subtract/Intersect 为破坏性，必须 HITL；失败不得留下半合并/半删除 body；服务端 insertFeature undo 缺口归 B-014/B-018 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；破坏性确认记录；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；N-102 E1 ctest/op conformance + E2 真实 addon；B-105 E2；C-041 E3；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI 复用同一 Boolean toolId/FeatureOp；Subtract/Intersect 为破坏性，**必须** preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | `USE`（N-102；Modeler 布尔工程处置）；无 blocked-license；Subtract Offset 路径涉及 N-115，需 LICENSE-CHECK |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结操作/Keep tools 组合 |
| 回滚 | 关闭 Boolean 工具/feature flag；失败/撤销恢复原 body 身份；无 v0 迁移；未来 schema 变更版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | 无（N-102/B-105/C-041） |
| 开放决策 | 共面/相切/空交用例；Keep tools/多 body；Subtract Offset/Offset all 的 N-115 许可核查；与 Extrude Add/Remove/Intersect 的共享布尔依赖；body 身份/消费/恢复规则；HITL 级别 |

---

## 7. `PartStudio/split` — 分割（Split）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/split`；family=F1；C-C0 行 `PartStudio/split`；registry `contractHash=sha256:f5f236c317c52beb42483694608e0e10ad12345c9f0c3e98a9f58d5a047c9a98` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：用平面、Mate connector、曲面、面或曲线把 Part/Face 分割成多个 Part/Face；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：Part + 平面；Part + 曲面；Face + 平面；Face + 曲线。边界：Keep tools；Trim to face boundaries；Keep both sides/Opposite；Split Face 三种方向。失败：工具无效；多工具；面工具与 Trim 组合不合法。 |
| 参数/DTO | targetDto=`SplitTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`type`、`entities`(selection[],min1)、`tool`、`keepTools`、`trimToFaceBoundaries`（face+face 条件）、`keepBothSides`、`direction.kind`（face 条件）、`direction.ref`（edge 条件）；默认值需 live 采集 |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`SplitTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | N-C2；**N-126**（Split/split face，依赖 N-102/N-103）；License/Disposition=`USE`（split/boolean 工程处置；`DeleteFaces` face 路径另属 blocked-kernel，不得混淆） |
| backend | B-C2；**B-106**；依赖 B-011/B-012/N-126 |
| UI | C-C4；**C-041**（Boolean/split/hole 对话框）；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；工具平面/曲面/面/曲线引用用持久引用；不依赖草图/装配求解器 |
| 身份/历史/ports | Split 创建新 body/face，必须分配持久 `BodyId`/TopologyRef；Keep both sides/Opposite 决定保留侧；tool body 生命周期（Keep tools）；下游引用在 split 后需可解析；输出 body 数量/端口/多输出语义未定；registry `ports:[]`；多输出 evaluator 未实现；不得由位置派生身份 |
| 事务/undo | FeatureOp；一次用户动作一个 undo 组；preview 零写；失败零写；分割为可能破坏性操作，需 HITL/确认；undo 必须恢复原 body/身份；不得部分分割/部分持久化 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；N-126 E1 ctest/op conformance + E2 真实 addon；B-106 E2；C-041 E3；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI 复用同一 Split toolId/FeatureOp；Split/Keep sides 为破坏性，必须 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | `USE`（N-126/N-102/N-103；工程处置）；无整行 blocked-license；`DeleteFaces` face 的 blocked-kernel 不属于 Split，不得借用 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结工具类型/方向组合 |
| 回滚 | 关闭 Split 工具/feature flag；undo 恢复原 body/身份；无 v0 迁移；未来身份/端口变更需版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | 无（N-126/B-106/C-041） |
| 开放决策 | Split Face 与 DeleteFaces blocked-kernel 的边界；工具类型/多工具；Keep both sides/Opposite；Trim to face boundaries；N-126 与 N-102/N-103 分工；分割后 body/face 身份与下游引用；HITL 级别 |

---

## 8. `PartStudio/transform` — 变换（Transform）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/transform`；family=F1；C-C0 行 `PartStudio/transform`；registry `contractHash=sha256:1efae971e7b7e427551551e3c5e2e9786ec378e3f272eafb0c7153e1b50d3c87` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：平移/旋转/缩放 Part，或按 Mate connector 重定向；可复制原件；`evidenceStatus=doc-explicit`；live 证据未采集 |
| 验收（规划，未执行） | 正常：Translate by line/distance/XYZ；Transform by Mate connectors；Rotate；Copy in place；Scale uniform/non-uniform。边界：Copy part；绕 Mate connector/轴缩放。失败：无变换目标；距离/角度非法；Mate connector 无效。 |
| 参数/DTO | targetDto=`TransformTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`entities`(selection[],min1)、`method.kind`、`method.line/from/to/direction/distance/x/y/z/axis/angle/uniform/factors.x/y/z/about`、`copy`；默认值需 live 采集 |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`TransformTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | C0 最新 kernel=`[]`；P-15 的 B-110 **无 N 依赖**；`KERNEL-BOUNDARIES.md` 记录 `TransformSubEntity` 原生/编辑器已通、产品待接线（类别级事实，不是接口冻结）；**无专属 N 任务** → **NO-FINE-TASK（kernel）**；不得以“平台功能”跳过内核许可/能力门；License/Disposition=`USE/平台`（按实际路径逐 API 核查） |
| backend | B-C2；**B-110**；依赖 B-011/B-012；无 N 依赖（P-15） |
| UI | C-C4；**C-042**（Pattern/mirror/transform 对话框）；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；Mate connector/轴/点引用用持久引用；不依赖草图/装配求解器 |
| 身份/历史/ports | in-place transform 应保留 `BodyId`；`copy`/Copy in place 创建新 `BodyId` 并分配持久身份；非均匀缩放/旋转中心的身份与 body lineage 未定；输出 body 端口/多 body 语义未定；registry `ports:[]`；多输出 evaluator 未实现；不得由位置派生身份 |
| 事务/undo | FeatureOp 或直改路径需先裁决；标准 `EditTxn`/`BriefcaseTxns`；一次用户动作一个 undo 组；preview 零写；失败零写；copy/move 不得产生幽灵 body；服务端 insertFeature undo 缺口归 B-014/B-018 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；native 路径确认后 E1+E2；B-110 E2；C-042 E3；当前 **无证据**、未运行；`TransformSubEntity` 的既有能力不等于产品接口证据；不得宣称 supported |
| AI/HITL | AI 复用同一 Transform toolId/FeatureOp；move/copy/scale 可能修改/复制 body，建议 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | `USE/平台`（无独立 Transform 许可项；若复用 `TransformSubEntity`/boolean/transform 路径则按对应 N 路径登记）；无 blocked-license；不得把“无 N 依赖”当作无许可要求 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结 method/copy 组合 |
| 回滚 | 关闭 Transform 工具/feature flag；undo 恢复 body/身份；copy 产生的新 body 身份需可清理；无 v0 迁移；未来 schema/身份变更版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **kernel 专属细任务缺失**（C0 kernel=`[]`，P-15 无 N 依赖） |
| 开放决策 | 复用 `TransformSubEntity` 还是新 op；C0 `[]` 与 catalog 旧 N-C4 口径的差异；非均匀缩放/旋转中心的身份；copy in place 的 body 身份/端口；与 Pattern/Mirror 的共享实现；直改 vs FeatureOp 管道；是否补 N 任务（须先改 WBS/P-02） |

---

## 9. `PartStudio/decal` — 贴图（Decal）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/decal`；family=F1；C-C0 行 `PartStudio/decal`；registry `contractHash=sha256:a8e7367847a6f75dd34620a3683f5d2e0b8c061f06ebc0f0c38f703c3e2b4288` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P3（非首切片；材质/外观域）；未实现、未测试、未启用；产品入口 default off |
| 参考 | registry `onshapeSemantics`：把图片贴到面（§3.10 表，无独立详细条款）；`evidenceStatus=doc-implied`；字段级默认/范围需 live UI 证据；live 未采集 |
| 验收（规划，未执行） | 正常：在有效平面上放置图片贴图并可见。边界：规格未给目标面/投影限制/数值上限，需 live verification。失败：图片缺失或面无效时必须 fail-closed。 |
| 参数/DTO | targetDto=`DecalTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`image`(reference)、`face`(reference)、`transform`(reference)；无字段级默认/范围；不得据 targetDto 新造 DTO |
| 契约 | C-C1 + C-C1a（若进入历史树）；shared 1.92 Proposed/unsigned；manifest 未冻结；材质/外观契约与 B-C9 相邻，但 Decal 无专属 B-1xx；不得新造 DTO/第二套材质契约 |
| kernel | **无**（不在几何内核；iTwin WebGL 显示；D12）；无 ACIS；不得把材质/贴图塞入内核或第二渲染管线 |
| backend | C0 槽位 **B-C9**（材质/外观）；**无专属 B-1xx ID** → **NO-FINE-TASK（backend）**；B-019 是材质/外观相邻任务，不是 Decal 实现；不得误配 B-C2/B-C3 |
| UI | C0 槽位 **C-C7**（材质/外观/渲染 UI）；**C-029**（材质/外观/渲染 UI/viewer）；无专属 Decal 子任务 → **NO-FINE-TASK（UI，专属）**；渲染只走 iTwin WebGL（D12），不做离线/DanQing |
| solver | 无求解器调用（C-C0 solver=`[]`）；材质/贴图不进入几何求值 |
| 身份/历史/ports | 无 body 输出；`face` 使用持久 TopologyRef；图片资产需独立 identity/URI/版本；appearance/decal 赋值若进入历史树，需 feature/row 身份（rowId/historyPosition）；输出端口语义未定（可能是 appearance 输出而非 body）；不得写第二份几何；不得由位置派生身份 |
| 事务/undo | 材质/外观赋值走 B-C9/B-019 标准事务；一次用户动作一个 undo 组；preview 零写；失败零写；读面不写；资产缺失/面无效 fail-closed |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；图片资产许可/归属登记；审计赋值/清除；公开仓不写私有资产路径 |
| 测试证据 | 目标：E0+E1 契约；E2 backend（B-C9/B-019 材质/外观）；E3 UI（C-029）；无 native 内核证据；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI/MCP 复用材质/外观工具；Decal 非破坏性但涉及资产/覆盖，删除/替换/清除需确认；risk/HITL 未冻结；当前无 AI 工具/schema |
| 许可/Disposition | **无 ACIS**；项目自有材质/纹理路径；iTwin WebGL（D12）；无 blocked-license；材料/图片资产许可需登记，不引入未授权资产 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结贴图/投影组合 |
| 回滚 | 关闭 Decal/材质入口；移除 appearance/decal 赋值不影响几何；无 v0 迁移；若资产存储/材质 schema 变更，版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **backend 无专属 B-1xx；UI 无专属 Decal 子任务** |
| 开放决策 | 图片资产存储/格式/UV；贴图投影/目标面限制；材质/外观数据模型与 B-C9/C-C7 的归位；是否作为独立 feature 还是材质属性；无专属 B/C 任务的补齐；图片资产许可；live 默认/边界 |

---

## 10. `PartStudio/delete_part` — 删除零件（Delete Part）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/delete_part`；family=F1；C-C0 行 `PartStudio/delete_part`；registry `contractHash=sha256:f34c6ec310ff1f12e7d4a518203159fffc3a7ae1021a2c21615ec8306f06ac49` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片；建模编辑域）；未实现、未测试、未启用；产品入口 default off |
| 参考 | registry `onshapeSemantics`：删除体（§3.10 表，无独立详细条款）；`evidenceStatus=doc-implied`；字段级默认/范围需 live UI 证据；live 未采集 |
| 验收（规划，未执行） | 正常：删除选定的一个或多个实体。边界：至少 1 个实体；数量上限未给出，需 live verification。失败：实体无效/不存在；删除被引用的实体必须 fail-closed。 |
| 参数/DTO | targetDto=`DeletePartTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`bodies`(selection[],min1)；无字段级默认；不得据 targetDto 新造 DTO |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`DeletePartTarget` 与 wire DTO 对齐未完成；不得新造 DTO |
| kernel | **无**（body 生命周期/编辑，不是几何 op）；无 ACIS；不得为删除 body 新造内核 op |
| backend | C0 槽位 **B-C8**（建模编辑后端）；**B-018**（edit feature/redefine/delete/copy/move body/selection/query/measure/hide/show/isolate/section）；**无专属 Delete Part B-1xx** → **NO-FINE-TASK（backend）**；不得误配 B-C2/B-C3 |
| UI | C0 槽位 **C-C6**（建模编辑 UI）；**C-028**（建模编辑 UI：edit feature/delete/copy/move body/hide/show/isolate/section/selection/query/measure）；default off |
| solver | 无求解器调用（C-C0 solver=`[]`）；不进入几何求值 |
| 身份/历史/ports | 删除 `BodyId`/`PartId`；被引用 body 删除必须 fail-closed 或按批准的依赖修复；undo 必须恢复原 ID（ADR-MAP-03）；作为编辑操作需记录 row/journal（若进入历史）；无 body 输出端口；typed tab/scope 语义需与 B-C8 对齐；不得由位置派生身份 |
| 事务/undo | 建模编辑标准命令/EditTools 或 FeatureOp 需先裁决；写事务/undo 与 B-011/B-014/B-018 共享；一次用户动作一个 undo 组；失败零写；删除为破坏性操作，必须 HITL；服务端 delete undo 不完整，不得宣称无条件可撤销 |
| 权限/审计 | 写租约/ACL/租户；服务端派生 actor；破坏性操作审计/确认；不得静默删除；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；E2 backend（B-018）；E3 UI（C-028）；无 native 内核证据；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI/MCP 复用同一 Delete Part/建模编辑工具；**破坏性，必须** preview→确认→commit；不得静默删除；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | **无 ACIS**；无 blocked-license；不得借“无内核”绕开写租约/权限/审计 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结删除/依赖修复组合 |
| 回滚 | 关闭 Delete Part 入口；undo 恢复原 body/ID；若已 push/提交，native undo 不可依赖，需版本/账本级恢复；无 v0 迁移；未来 schema 变更版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **backend 无专属 B-1xx**（B-018 是建模编辑包级任务） |
| 开放决策 | 被引用 body 的删除策略/依赖修复；删除的 undo/失败零写；typed tab/scope 语义；B-018 中 body 操作边界；是否与 Feature 删除区分；直改 vs FeatureOp 管道；是否需要专属 B 任务（须先改 WBS） |

---

## 11. `PartStudio/modify_fillet` — 修改圆角（Modify Fillet）

| 字段 | 值 |
|---|---|
| 身份/来源 | `interfaceId=PartStudio/modify_fillet`；family=F1；C-C0 行 `PartStudio/modify_fillet`；registry `contractHash=sha256:1e99331a9bb14294c382a4f623a3830c0769091cb4ec0dcd1fc89cbd3aed3ca1` |
| 状态/范围 | **catalog-only / Draft-Proposed**；后续 P2（非首切片）；未实现、未测试、未启用；产品工具 default off |
| 参考 | registry `onshapeSemantics`：编辑已有圆角（§3.10 表，无独立详细条款）；`evidenceStatus=doc-implied`；字段级默认/范围需 live UI 证据；live 未采集 |
| 验收（规划，未执行） | 正常：选择已有圆角特征并修改其参数。边界：可修改参数集合未在规格中给出，需 live verification。失败：目标不是圆角特征或引用失效时必须 fail-closed。 |
| 参数/DTO | targetDto=`ModifyFilletTarget`（目标名，非运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports:[]`；字段：`fillet`(reference)、`changes`(list/array)；无字段级默认；不得据 targetDto 新造 DTO |
| 契约 | C-C1 + C-C1a；shared 1.92 Proposed/unsigned；manifest 未冻结；`ModifyFilletTarget` 与 wire DTO 对齐未完成；与 Feature 编辑/重定义（B-018）的契约边界需裁决；不得新造 DTO |
| kernel | N-C3；**N-110**（Fillet 恒定半径；P-15 B-121 依赖 N-110）；License/Disposition=`USE`（N-110/`SPAblend` 工程处置；不是 Legal 确认） |
| backend | **C0 最新（16:19）槽位=B-C3**，与 WBS/P-15 的 **B-121→B-C3** 一致；AIRR-CATALOG-FEATURES（15:33 口径）曾记 C-C0 B-C2 vs B-C3“待对齐”——**以最新 C0 + WBS 为 B-C3，但旧口径回流必须由 WBS/C-C0 Owner 统一登记**；依赖 B-011/B-012/N-110 |
| UI | C-C4；**无专属 C-04x** → **NO-FINE-TASK（UI）**；不得虚构 C 任务；default off |
| solver | 无直接求解器调用（C-C0 solver=`[]`）；圆角特征/边引用用持久 FeatureInstanceId/TopologyRef；不依赖草图/装配求解器 |
| 身份/历史/ports | 修改已有圆角特征：应保留该 fillet 的 `FeatureInstanceId` 与 `historyPosition`（若就地编辑），不得合成新 ID；`fillet` 引用与相关边/面用持久 TopologyRef；不产生新 body；修改是否产生新 `OutputRevision`/row 变更需按历史契约裁决；registry `ports:[]`；多输出 evaluator 未实现 |
| 事务/undo | 作为 feature edit/redefine 走 FeatureOp/标准编辑事务；一次修改一个 undo 组；preview 零写；失败零写；修改既有特征可能影响下游，建议/要求 preview→确认→commit；服务端 edit undo 缺口归 B-014/B-018 |
| 权限/审计 | 标准写租约/ACL/租户；服务端派生 actor；审计/receipt；公开仓不写私有细节 |
| 测试证据 | 目标：E0+E1 契约；N-110 E1 ctest/op conformance + E2 真实 addon；B-121 E2；C-C4 UI E3（需先补专属 C 任务）；当前 **无证据**、未运行；不得宣称 supported |
| AI/HITL | AI 复用同一 Modify Fillet / Feature edit 工具；修改已有特征可能影响下游，建议 preview→确认→commit；risk/HITL 未冻结；当前无 AI 工具 |
| 许可/Disposition | `USE`（N-110/`SPAblend` 工程处置）；无 blocked-license；不得因 B-121/C0 槽位差异绕开许可/能力门 |
| 版本/default off | `paramsVersion=0`/`definitionVersion=0`；default off；v1 默认；v2/typed rows default off；不冻结可修改参数集合 |
| 回滚 | 关闭 Modify Fillet 入口；撤销恢复原参数/身份；无 v0 迁移；若未来作为独立 feature type，需版本化迁移 + fixture + 回滚；无 release |
| NO-FINE-TASK | **UI 专属细任务缺失** |
| 开放决策 | **C0 最新 B-C3 与 catalog 旧口径 B-C2/B-C3 的登记统一**（开工前由 WBS/C-C0 Owner 签收，不得两边各自实现）；与 Feature 编辑/重定义（B-018）的边界；历史 fillet 的持久身份；可修改参数集合（live）；是否独立 feature type 还是编辑操作；C UI 细分任务归位 |

---

## 12. 许可 / blocked-license 汇总

### 12.1 计数

| 类别 | 行数 | interface |
|---|---:|---|
| USE（工程处置，Modeler/Polyhedra 范围内，按 N-001 逐 API 登记） | 8 | rib、face_blend、pattern、mirror、boolean、split、transform、modify_fillet |
| **blocked-license（整行）** | **1** | **external_thread（B-149/N-136）** |
| 无 ACIS（无内核 op/材质/编辑） | 2 | decal、delete_part |
| **合计** | **11** | — |

> 计数校验：8 + 1 + 2 = 11。`USE` 不等于 Legal 已确认，也不等于 `supported`；
> `blocked-license` 只允许 fail-closed/负例；无 ACIS 不代表无权限/审计要求。

### 12.2 特别说明

1. **external_thread**：`KERNEL-BOUNDARIES.md` §3 将外部螺纹列为独立 ADR/能力；
   P-02 的 N-136 为 LICENSE-GAP，WBS 的 B-149 为 `blocked-license`。Legal 前只允许
   fail-closed/负例，不得产品接线，不得进入 conformance/baseline v1，不得以应用层
   近似实现替代。
2. **decal**：归 B-C9/C-C7（材质/外观；D12 iTwin WebGL），**不得**误配为 B-C2/B-C3
   或内核特征；无专属 B-1xx，B-019 只是相邻任务。
3. **delete_part**：归 B-C8/C-C6（建模编辑；B-018/C-028），**不得**误配为 B-C2/B-C3；
   无内核 op、无 ACIS。
4. **modify_fillet**：C0 最新（16:19）与 WBS/P-15 均为 B-C3/B-121；catalog 旧口径
   曾记 B-C2/B-C3“待对齐”；开工前必须统一登记，禁止两边各自实现。
5. **pattern/mirror/transform**：无专属内核细任务；C0 最新 pattern=N-105、
   mirror/transform=`[]`；不得以“平台功能/无 N 依赖”跳过内核许可/能力门。
6. **face_blend/external_thread/modify_fillet/decal**：无专属 C-04x/Decal 子任务；
   必须在 WBS/P-15 归位或书面确认后再开工。

---

## 13. NO-FINE-TASK 与开放决策汇总

### 13.1 NO-FINE-TASK 明细

| interface | 维度 | 缺失的专属任务 | 现有相邻/包级任务 | 必须登记的开放决策 |
|---|---|---|---|---|
| face_blend | UI | 无 C-04x | C-C4 包级；C-043 不覆盖 Face Blend | 补 C 任务或书面确认包级归属 |
| external_thread | UI | 无 C-04x | C-C4 包级；许可关闭期不得归位为产品任务 | Legal 后是否补 C 任务；装饰 vs 实体螺纹 |
| pattern | kernel | 无专属 Pattern N | C0=N-105（Extrude 支撑）；P-15 B-108→N-105 | 是否新增/明确 Pattern 内核任务；N-C4 旧口径登记 |
| mirror | kernel | 无 N 依赖/专属 N | B-109；C0 kernel=`[]` | 是否新增 N；native 路径（transform/boolean/专用） |
| transform | kernel | 无 N 依赖/专属 N | B-110；C0 kernel=`[]` | 是否复用 TransformSubEntity/新增 N |
| decal | backend | 无专属 B-1xx | B-C9；B-019 相邻 | 是否作为 B-C9 子任务或独立 feature |
| decal | UI | 无专属 Decal 子任务 | C-C7；C-029 | 是否补 Decal UI 子任务；材质/贴图模型 |
| delete_part | backend | 无专属 B-1xx | B-C8；B-018 | B-018 中 body 操作边界；是否补专属 B 任务 |
| modify_fillet | UI | 无 C-04x | C-C4 包级 | 补 C 任务或书面确认包级归属 |

**条目计数：8**（face_blend、external_thread、pattern、mirror、transform、decal、
delete_part、modify_fillet）；**维度标记：9**。

### 13.2 跨条目开放决策

1. **registry/C0 未和解**：126 行 `unreconciled`；11 个 interfaceId 只对当前
   registry 版本有效；任何 ID/行变更走 C-001/X-010b。
2. **targetDto 不是运行时 DTO**：`RibTarget`/`FaceBlendTarget`/… 是目标名；
   shared 当前没有对应运行时 DTO；manifest/paramsSchema 对齐/冻结均未完成；
   不得凭 targetDto 新造 DTO。
3. **多输出/端口未实现**：B-012 产品多输出 evaluator 未实现；Pattern/Mirror/
   Boolean/Split/Transform 的 keep tools、multi-body、mergeScope、实例端口语义
   未定；首切片仅 Extrude 单 `main` body，本卷 11 项均无产品端口。
4. **历史/身份**：`FeatureInstanceId`/`rowId`/`historyPosition`/`OutputRef`/
   `OutputRevision` 必须持久；pattern/mirror 实例身份、boolean/split body 身份、
   transform copy 身份、delete_part 恢复身份均需在开工前按 ADR-MAP-03/08/09 落定。
5. **许可**：external_thread blocked-license；其余 USE 不是 Legal 确认；
   Subtract Offset/face blend 变半径/面圆角等路径需逐 API 核查。
6. **证据**：11 项均无 E2/E3；`doc-explicit`/`doc-implied` 不是执行证据；
   E1 StandaloneDb 不能替代真栈；能力账本 `full=0` 不变。
7. **默认 off/发布**：v1 仍是产品默认写路径；v2/typed rows/R2 default off；
   shared 1.92 Proposed；registry/manifest/MCP schema 未冻结；无 release。

---

## 14. 不宣称

- 不宣称本卷是完整 AIRR、已评审、已批准、已冻结或可作为 P0-04 开工依据；
  每项仍须独立完整 AIRR（AIRR-TEMPLATE）+ 评审/批准。
- 不宣称 11 项中任何一项已实现、已测试、已接真栈、已产品启用、`supported`
  或 `full`；全部为 catalog-only / Draft-Proposed。
- 不宣称 C-C0 `covered`、registry `doc-explicit`/`doc-implied`、P-02 `USE`、
  目标证据级 E2/E3 是能力/许可/实现/验收证据；`covered` 只是规划覆盖。
- 不宣称 `RibTarget`/`FaceBlendTarget`/`ExternalThreadTarget`/`PatternTarget`/
  `MirrorTarget`/`BooleanTarget`/`SplitTarget`/`TransformTarget`/`DecalTarget`/
  `DeletePartTarget`/`ModifyFilletTarget` 是 shared 运行时 DTO，或 manifest
  已 freeze/enforce。
- 不宣称 external_thread 已可用；它 blocked-license（B-149/N-136），只允许
  fail-closed/负例，不得产品接线、不得进入 conformance/baseline、不得以近似实现替代。
- 不宣称 decal 归 B-C2/B-C3；decal 归 B-C9/C-C7（材质/外观；D12 iTwin WebGL）。
- 不宣称 delete_part 归 B-C2/B-C3；delete_part 归 B-C8/C-C6（建模编辑；B-018/C-028）。
- 不宣称 pattern/mirror/transform 因“无专属 N/平台功能”而不受内核许可/能力门约束。
- 不宣称 modify_fillet 的 C0/WBS 槽位分歧已解决；最新 C0 与 WBS 为 B-C3，但旧
  catalog 口径的 B-C2/B-C3 登记仍需统一签收。
- 不宣称 11 项有任何 E2/E3 证据，或任何 UI/Agent/MCP 流程已可用。
- 不宣称 Gate/Stage/Release 有任何变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 /
  accepted=0；v1 仍为产品默认写路径；shared 1.92 仍为 Proposed/unsigned。
- 本卷未运行测试/构建/StandaloneDb/Playwright/真栈/发布命令；未修改产品代码、
  契约、schema、native、测试或冻结记录；除本文件外未新增/修改其他文件；
  未 commit/push。

---

## 15. 来源清单（只读）

| 文档 | 本卷使用点 |
|---|---|
| `docs/architecture/AIRR-TEMPLATE.md` | 完整 AIRR 开工门禁与字段口径 |
| `docs/architecture/AIRR-CATALOG-FEATURES-2026-12-12.md` | F1 33 项目录、11 项范围/验收/许可/开放决策摘要 |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | C-C0 行、scope、contract/kernel/backend/ui/solver 槽位、acceptance；最新 generatedAt `2026-12-11T16:19:23.126Z` |
| `docs/parity/part-studio-interface-registry.json` | interfaceId/name/targetDto/paramsVersion/definitionVersion/ports/evidenceStatus/migration/acceptance/fieldMetadata/contractHash；registryVersion 0.1.0、schemaVersion 1、126 行 `unreconciled` |
| `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md` | X-001/X-002/X-010 版本域、1.92 Proposed、配对/兼容方向、R2 未实现 |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C2/N-C3/N-C4、N-101..N-136、License/Disposition、blocked-license 任务 |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、B-010..B-018、evaluator/事务/undo/失败零写 |
| `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md` | B-C8/B-018 建模编辑、B-C10/B-020 配置/在上下文 |
| `docs/superpowers/specs/2026-12-11-p08-b-material-plan.md` | B-C9/B-019 材质/外观、C-029、iTwin WebGL（D12） |
| `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md` | C-C4/C-041/C-042/C-043/C-028/C-029/C-C6/C-C7、E3 真栈要求 |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4、E2/E3 门、`full=0`、证据记录 schema |
| `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md` | 逐特征 AIRR/Tool Spec 必填与流程 |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C 细任务归属、E2/E3 证据级、B-145..149 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3/B-C8/B-C9、B-101..B-121、B-145..149、C-028/C-029/C-041/C-042/C-043 |
| `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md` | FeatureInstanceId/OutputRef/BodyId/PartId/pattern/mirror 实例身份、持久引用 |
| `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md` | 有序历史、FeatureInstanceId、Reapply、direct edit、故障/undo |
| `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md` | journal/session undo/changeset 分离、undo/redo、幂等 |
| `docs/parity/KERNEL-BOUNDARIES.md` | Modeler+Polyhedra 边界、Thicken blocked-license、外部螺纹独立能力、DeleteFaces blocked-kernel |
| `docs/parity/CAPABILITY-LEDGER.md` | `full=0` 与能力状态口径（经 P-12 引用） |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 版本/冻结口径（经 P-01/P-02/P-12 引用） |
| `docs/architecture/EXCEPTIONS.md` | 例外登记口径（本卷未新增例外） |

**文档结束。**
