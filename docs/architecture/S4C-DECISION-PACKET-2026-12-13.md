# S4c 决策包 — shared additive 微批与实体能力（Proposed）

> **状态：Proposed 决策包。不是批准、不是实现授权、不是接口冻结、不是 CCB 决议、不是证据。**
> 本文件只把 S4c 的选项、建议、影响和待签角色摊开；任何一项在 Owner/CCB/ARB 签字前
> 都保持 **BLOCKED**，不得据此写 shared/backend/web 代码。
>
> 依据：`../evidence/S4-S5-GATE-MATRIX-2026-12-12.md` S4c 行（**BLOCKED**）；
> `AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §1.2/§3/§6；
> `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（M-05、R-11、ARB-5）；
> `ADR-P1A-SKETCH-CURVE-BREADTH-DRAFT-2026-12-10.md`（SK-C02/C08/C09/C17）；
> `ADR-P1A-SKETCH-OFFSET-FILLET-CHAMFER-DRAFT-2026-12-10.md`（SK-E04）；
> `AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md`（D-S4A-01）；
> `CONTRACT-CHANGE-BOARD.md`、`INTERFACE-FREEZE-MATRIX.md`。
>
> 分支：`docs/s4b-s4c-s4d-s5-prep`。日期：2026-12-13。
> **证据等级：无新证据。** SK-C08/C09/C17/SK-C21/SK-E04 live 均 `not-collected`；
> E2/E3 未执行；本文件不宣称任何能力 `supported/full`。

---

## 1. 目的与范围

S4c 是三组不同性质的缺口，**不能作为一个大切片一次开工**：

1. **`updateEntity.entityClass` 微批**（构造切换）：纯 shared additive + 配对 backend。
2. **实体 kind 扩展**（ellipse/ellipticalArc/bezier/polyline）：shared 白名单/parser +
   backend solver/output/region + 渲染 + 工具 + live 证据。
3. **关系/尺寸承载**（链式 Offset、Slot width）：shared relation 语义 +
   backend 求解/regeneration + live 证据。

本决策包只覆盖“要不要做、按什么语义、卡在哪个门”；每项仍须独立 AIRR；
shared 变更仍须 CCB/版本 bump/配对 backend。

---

## 2. 当前契约事实（写决策前必须承认）

| 事实 | 证据 |
|---|---|
| `updateEntity` 只有 `entityId + geometry`，**无 `entityClass`** | `v2-fields.ts:1565-1589,2787-2799`；`LubanFeatureRpcInterface.ts:2288-2293` |
| `createEntity` 接受 `normal/construction/annotation`；`reference` 是保留字面量但持久化禁用 | `v2-fields.ts:2670-2680`；`sketch-ir.ts:383-390,2548-2563` |
| 实体 origin = `user/constructor/projected/imported/relation`；external 由 `externalRefId` 表达，不是 class | `sketch-ir.ts:398-406,751-764` |
| 可写 kind 仅 point/line/circle/arc/fitSpline/conic（conic default-off） | `v2-fields.ts:1543-1554` |
| 14 个实体 kind 含 ellipse/ellipticalArc/bezier/polyline/rectangle/regularPolygon；均非当前可写 | `sketch-ir.ts:364-379`；profile 规则 `:813-828,5325-5361` |
| 16 个 manual constraint kind **不含 offset/slotWidth** | `sketch-ir.ts:926-943` |
| 11 个 dimension subfamily **不含 slotWidth** | `sketch-ir.ts:1013-1025` |
| relation 参数 parser 只实现 mirror/linearPattern/circularPattern；`slot` 保留但稳定拒收 | `v2-fields.ts:1591-1599,2498-2530` |
| 当前 shared `interfaceVersion = "1.92.0"` | `LubanFeatureRpcInterface.ts:2990` |
| S4a 单直线 Slot 只接受 construction 源线；normal 源线依赖 `entityClass` | `AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md` §3.2 D-S4A-01 |
| Slot width：首批以 relation 参数 `width` 为唯一宽度事实；dimension 子族另决 | relations ADR M-05（`:57`）、R-11（`:77`）、ARB-5（`:851`） |
| 现有 v2 后端 11 gates（S3 §8）不含任何 entityClass/kind/external gate | `AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md` §8 |

---

## 3. 决策项

### D-S4C-01 `updateEntity.entityClass` 的 op 形状与允许转换

**问题**：如何在既有实体上切换 normal↔construction，而不 delete+recreate
（后者会破坏身份/顶点/约束）。

**选项**

| 选项 | 形状 | 评价 |
|---|---|---|
| A（建议） | 在既有 `updateEntity` 上加可选 `entityClass`；`geometry` 仍必填 | 最小 additive；仍是同一 op/同一批次；旧客户端不受影响 |
| B | 新增 `updateEntityClass` op | 多一个 op kind/parser/dispatcher；无额外收益 |
| C | delete + create 重建 | 身份/约束/顶点 lineage 断裂；拒绝 |

**建议**：A。`geometry` 保持必填；仅切 class 时客户端回传当前 nominal geometry，
服务端校验“几何未变”并按 class 变更处理。**不**把 geometry 改成可选（会引入
更多 parser 状态，另开契约）。

**允许转换矩阵（建议）**

| 源 | 目标 | 允许 | 条件 |
|---|---|---|---|
| normal | construction | 是 | `origin ∈ {user, constructor}`；无 `externalRefId`；非 relation-owned；kind 在可写白名单 |
| construction | normal | 是 | 同上 |
| any | annotation | **否**（S4c） | annotation 属 text/image 域（S4e）；无当前用例 |
| annotation | normal/construction | **否**（S4c） | 同上 |
| projected/imported/relation origin 或有 externalRefId | any | **否** | class 不是 ownership 机制；外部/关系实体走各自契约 |
| any | `reference` | **否** | `reference` 不是持久 class（parser 明确拒绝） |

- 子问题：point 实体是否允许 class 切换？v1 构造模式不作用于 point
  （`SketchCreateTool.ts:163-170`）。建议：契约层用统一规则允许，但产品/规划器只
  对曲线暴露；若 CCB 偏好更严格，可在 parser 拒绝 point 转换。**需 CCB 明示**。
- 同一批次对同一实体最多一条 `updateEntity`；class 变更后不得在同批再改该实体。
- 不产生 `idMap` 条目；entity/vertex/constraint ID 与 lineage 保留。

**影响**：shared parser/DTO、backend dispatcher/设计写入、web 构造切换规划器、
contract freeze hash。**状态：BLOCKED**（CCB + 配对 backend + 切片 AIRR）。

---

### D-S4C-02 profile/output 重算与可观察语义

**问题**：class 切换会改变 profile eligibility（construction 被排除；
external unresolved 被排除；annotation/image 规则不同），下游 region/output/
feature-consume 必须知道结果。

**选项**

| 选项 | 语义 | 评价 |
|---|---|---|
| A（建议，保守） | class 切换只在 backend 能于同一次逻辑操作内重算 profile/output 且回执带 `outputState` 时开放；output 无法重算 → 整批失败零写；output gates 未 enforce 时该 feature gate 保持 off | 不产生“设计成功但区域静默失效”；代价是 S4c 早期依赖 S4f paired output |
| B | 允许 design-only 切换；output 以 pending/stale reason 暴露；feature-consume fail-closed | 可更早产品化，但多出一种部分状态；必须严格 fail-closed 且账本保持 partial |
| C | design-only，不重算，等 S4f | 拒绝：下游可能消费旧 region |

**建议**：A 作为契约/产品默认；若 Owner/CCB 选 B，必须同时满足：

- receipt 明确 `outputState`/stale reason，不得静默；
- `SKETCH_V2_FEATURE_CONSUME` 对 stale/unavailable 输出 fail-closed；
- 能力账本只标 `partial`，不得写 `full`；
- E2 覆盖“切换后旧 output/region 失效、undo 恢复”。

**batch 语义**：profile/output 重算发生在同一次 `applySketchEdit` 的 op 序列之后；
设计 + 输出仍是一个用户可见命令；真正的 design+output 单 undo 需要
`SKETCH_V2_OUTPUT_UNDO_GROUP=on`（当前 off，S4f）。**状态：BLOCKED**
（S4f paired output/undo + CCB）。

---

### D-S4C-03 批次语义与事务边界

**建议（冻结为 S4c 切片约束）**：

1. 一次用户确认 = 一次 `applySketchEdit` = 一个 `EditTxn` = 一次 undo。
2. 三个 base pins（revision/designHash/journalSeq）全部必填；任一不匹配 →
   `sketch/base-stale`，零写。
3. 批内 op 有序、全有或全无；首错返回 `opIndex`/`opId`，不得部分成功。
4. class 切换与同批几何/约束 op 共享同一序列；profile/output 重算在序列之后。
5. 不得新增第二写 RPC；不得回落 v1 `insertSketch/updateSketch`；不得用多批拼出
   一次用户命令。
6. 失败零写、无 revision/idMap 前进；旧 v2-only 文档回滚仍按 ADR-FT-08。

**状态：BLOCKED**（随 D-S4C-01/02 同批）。

---

### D-S4C-04 gate、default 与版本

**建议**：

- shared 字段 **optional 且默认缺省**；缺省 = 不改变 class。
- backend gate 建议名 `SKETCH_V2_ENTITY_CLASS=off`（**名称/值待 CCB 定**，
  不是已存在 gate）；off/非法 → fail-closed、解析前拒收、零写。
- web flag 建议名 `VITE_SKETCH_V2_ENTITY_CLASS`，默认 off；不接产品入口。
- 版本：当前 `1.92.0`；下一 train 编号由 CCB 决定，**本文不预分配**。
  需要：版本 bump、contract freeze bundle、`INTERFACE-FREEZE-MATRIX` 登记、
  producer（shared）→ backend → web 同批发布。
- 旧 backend 对未知字段应按既有严格 parser 拒收；因此**没有配对 backend
  不得先合 consumer**。
- 回滚：gate off + web fail-closed；已写文档保持只读；无迁移/回填。

**状态：BLOCKED**（CCB + 版本 train + 配对 backend）。

---

### D-S4C-05 实体 kind 扩展（ellipse/ellipticalArc/bezier/polyline）

**问题**：是否把 4 个 profile-eligible 但不可写的 kind 加入 v2 可写白名单。

**事实**：14 kinds 中 6 个可写；ellipse/ellipticalArc/bezier/polyline 不可写；
live 证据 SK-C08（ellipse）、SK-C09（ellipticalArc）、SK-C17（bezier）均
`not-collected`；polyline 在现有文档中没有独立 SK 编号（open question）。
ellipse/ellipticalArc/bezier 工具在 `capabilities.ts` 为 `gated`
（`sketchEllipse`/`sketchEllipseArc`/`sketchBezier`，`:76-77,93`）；polyline
**没有独立 capability/tool**（无 `sketchPolyline`），只作为 kind/读/渲染面存在。

**选项**

| 选项 | 内容 | 评价 |
|---|---|---|
| A（建议） | 每个 kind 一个完整切片：shared 白名单/严格 parser + backend 求解/output/region + 渲染/显示 + 工具 UX + live 证据 + E2/E3 | 唯一能诚实升级能力的路径 |
| B | 先做 shared 白名单/parser，backend 后补 | 拒绝：旧 backend 稳定拒收或产生不可求解/无输出实体，形成“契约已开、能力不可用”的假象 |
| C | 四 kind 一次全开 | 拒绝：证据/求解/区域/渲染面不同，无法逐项验收 |

**建议**：A，逐 kind 排序：ellipse → ellipticalArc（同族）→ bezier → polyline。
polyline 先做领域决策（一等领域 kind vs 多 line 构造器）；未决前不得写白名单。
rectangle/regularPolygon 不在此项（见 D-S4C-06）。

**影响**：shared `SKETCH_EDIT_WRITABLE_ENTITY_KINDS`、严格 geometry parser、
backend solver/DOF/区域/output、渲染装饰件、工具、版本 train、证据。
**状态：BLOCKED**（live + paired backend + 独立 AIRR；每 kind 分开）。

---

### D-S4C-06 rectangle/regularPolygon 冻结（读 kind、写 lines）

**事实**：两个 kind 已存在且 profile eligible/closed；web 矩形工具写 4 条 line
（`sketch-primitive-v2-logic.ts`），多边形工具写 N 条 line
（`sketch-arc-polygon-v2-logic.ts`）；程序 AIRR §3 推荐“保留构造器分解”。

**选项**

| 选项 | 内容 | 评价 |
|---|---|---|
| A（建议） | 冻结：kind 只用于读/导入/显示/profile；写路径继续展开为 lines/points，不写同名 kind | 与现状一致；无 schema 变更；避免两套语义 |
| B | 写一等领域 kind | 需要 solver/output/区域/编辑语义；收益低；另立 ADR |
| C | 既写 kind 又写 lines | 拒绝：双事实、selection/profile 冲突 |

**建议**：A。把“read kind / write lines”写成契约/测试约束：读面必须能解析
kind；写面遇到 `createEntity(kind=rectangle/regularPolygon)` 稳定拒收；
不新增 dual 写入。**状态：可在本轮作为冻结建议**（无代码变更；需 CCB/ARB
在纪要中确认；不是能力升级）。

---

### D-S4C-07 链式 Offset 的承载

**事实**：v1 的链式 offset 使用 4-ref `offset` 关系；v2
`MANUAL_CONSTRAINT_KINDS` 无 `offset`；单成员 offset 已有 S4a 规划器
（line 用 parallel + line-line minimumDistance，arc/circle 用 concentric +
radius）；SK-E04 live `not-collected`。

**选项**

| 选项 | 内容 | 评价 |
|---|---|---|
| A（建议，条件） | 新增 v2 relation kind `offset`（source chain/distance/side/cap + 实例账本/regeneration） | 只在 SK-E04 证明 Onshape 是持久可编辑关系后；远大于单成员 |
| B | 每段独立偏移，无链联动 | 可作为诚实降级，但不得叫“链式 offset”或 1:1 |
| C | 用既有 dimension/binding 拼 | 拒绝：v2 约束目录无法表达链关系，会造第二套语义 |

**建议**：A 仅在 SK-E04 accepted（或 Owner 显式 blocked-evidence）后立项；
在那之前 S4c 保持 BLOCKED；若 Owner 要提前交付，只能按 B 明示“非链式、
非关系”，且不作为 Onshape 对齐。**状态：BLOCKED**（SK-E04 + shared relation
additive + backend 求解/regeneration + AIRR/ADR）。

---

### D-S4C-08 Slot width 承载（relation 参数 vs dimension 子族）

**事实**：M-05/ARB-5 已定“首批 relation 参数 `width` 为唯一宽度事实”；
是否新增 dimension binding 由 SK-C21 + 独立 CCB 决定；当前 relation parser
只实现 mirror/linear/circular，slot 保留但拒收；`slotWidth` 不在
dimension subfamily；S4a 单直线 Slot 用 diameter 尺寸，并未使用 `slotWidth`。

**选项**

| 选项 | 内容 | 评价 |
|---|---|---|
| A（建议） | relation 参数 `width` 为唯一宽度事实；标签是 relation 编辑入口 | 与 M-05/ARB-5 一致；但需先实现 slot relation |
| B | 新增 `slotWidth` dimension subfamily | 触碰 catalog/solver/glyph/约束管理器；需 SK-C21 + 独立 CCB |
| C | 两者同时 | 拒绝：双事实源 |

**建议**：A。B 只在 SK-C21 证明 Onshape 以尺寸约束承载宽度且 CCB 单独批准后；
无论 A/B，都不得出现 relation width 与 dimension 同时驱动。**状态：BLOCKED**
（SK-C21 + slot relation 实现 + backend 求解/输出 + CCB）。

---

### D-S4C-09 CCB/版本/冻结/配对 backend（横切要求）

任何 S4c 落地必须同时满足：

| 要求 | 内容 |
|---|---|
| CCB 提单 | 每个 shared 字段/op/kind/relation 参数一条；additive 也要提单（`CONTRACT-CHANGE-BOARD.md` §2） |
| 版本 | 从 `1.92.0` bump；train 编号 CCB 决定；不预设 |
| 冻结 | `INTERFACE-FREEZE-MATRIX` 登记、contract freeze/bundle 脚本通过、导出面 hash 更新 |
| 配对 | shared（producer）→ backend（dispatcher/parser/solver/output/region）→ web（consumer）；consumer 不得先合未发布契约 |
| Backend X 项 | 私有仓 dispatcher/parser、solver、output/profile/region、cold rebuild、ACL/租约/undo；公开仓只登记 X 编号与脱敏结论 |
| 证据 | E1 shared parser 正/负；E2 隔离真栈；E3 产品 e2e；独立 runner/QA；未执行写“未执行” |
| 旧数据 | 旧 v1 文档只读；v2 文档只读兼容；不自动迁移/回填 |
| 回滚 | additive default-off；gate off + web fail-closed；已写数据只读；配对 backend 回滚 |
| 禁止 | 公开仓出现私有源码/路径/密钥/native 证据；先合 consumer；以“可选字段”为由跳过 CCB |

**状态：BLOCKED**（作为所有 S4c 项的共同门）。

---

## 4. 依赖与建议顺序

1. **D-S4C-06 freeze**（无代码，可先确认）。
2. **D-S4C-01/02/03/04** 作为同一个 `entityClass` 微批：shared additive +
   paired backend + gate + E2。S4a 的 normal 源线 Slot 依赖此批。
3. **D-S4C-05** 每 kind 独立切片，先 live 后契约。
4. **D-S4C-07/08** 先 live（SK-E04/SK-C21），再 relation 契约与 backend 求解。

任何一步的结论都不改变 S4c 当前 **BLOCKED**；也不替代各切片 AIRR。

---

## 5. 待签表（全部 pending）

| 决策 | Owner | CCB | ARB/架构 | shared owner | backend owner | web owner | QA/证据 | 当前状态 |
|---|---|---|---|---|---|---|---|---|
| D-S4C-01 entityClass 形状/转换 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked |
| D-S4C-02 profile/output 重算 | 待签 | 待签 | 待签 | — | 待签 | 待签 | 待签 | Pending/Blocked |
| D-S4C-03 批次/事务 | 待签 | 待签 | 待签 | — | 待签 | 待签 | 待签 | Pending/Blocked |
| D-S4C-04 gate/default/版本 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked |
| D-S4C-05 kind 扩展 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked（live 未采） |
| D-S4C-06 rectangle/polygon freeze | 待签 | 待签 | 待签 | 待签 | — | 待签 | — | Pending（可先冻结） |
| D-S4C-07 链式 Offset | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked（SK-E04） |
| D-S4C-08 Slot width | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked（SK-C21） |
| D-S4C-09 CCB/版本/配对 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | 待签 | Pending/Blocked |

---

## 6. 不宣称

- 本文件不批准 S4c，不授权实现，不冻结接口/schema/版本。
- 不宣称 `entityClass` 已可写、ellipse/ellipticalArc/bezier/polyline 可写、
  链式 Offset/Slot width 已定案、rectangle/polygon 已冻结。
- 不宣称 E2/E3、能力 `supported/full`、Onshape 1:1 或 Gate 变化。
- 不包含私有源码、私有路径、native 证据或密钥；未执行项一律写“未执行”。

---

## 7. 参考

- [S4/S5 剩余门禁状态矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)
- [AIRR S4 v2 补齐计划](AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md)
- [ADR-P1A 草图关系草案](ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md)（M-05/R-11/ARB-5）
- [ADR-P1A 草图曲线广度草案](ADR-P1A-SKETCH-CURVE-BREADTH-DRAFT-2026-12-10.md)
- [ADR-P1A Offset/Fillet/Chamfer 草案](ADR-P1A-SKETCH-OFFSET-FILLET-CHAMFER-DRAFT-2026-12-10.md)（SK-E04）
- [AIRR FT-08 / S4a Web 规划器](AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)（D-S4A-01）
- [AIRR FT-08 / S3 v2-only 产品路线](AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md) §8（现有 11 gates）
- [契约变更板](CONTRACT-CHANGE-BOARD.md)、[接口冻结矩阵](INTERFACE-FREEZE-MATRIX.md)
- 代码：`luban-cad/packages/shared/src/rpc/v2-fields.ts`、
  `src/rpc/LubanFeatureRpcInterface.ts`、`src/modeling/sketch-ir.ts`；
  `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-primitive-v2-logic.ts`、
  `sketch-elementary-constraint-v2-logic.ts`
