# ADR（Draft）— P1-A v2 草图关系：Slot / Mirror / Linear Pattern / Circular Pattern / Transform

- 标题：P1-A v2 草图关系（relation-owned 生成实体、稳定实例账本、skip、
  求解器中立语义、分批实现与证据计划）
- 日期：2026-12-10
- 状态：**Draft / Pending Owner/ARB；不是批准、不是实现授权、不是证据，也不是
  产品启用或 Onshape 1:1 结论。**
- Owner 方向（已记录，不是本 ADR 批准）：`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
  D-R1（Conic 新 kind + Slot 参数化 relation）、D-R3（relation-owned + 稳定实例
  ID + skip；禁止独立几何副本）、D-R12（G2/G3 按能力门）、D-R13（legacy
  snapshot 保留 + 上限 + GC）。
- 关联：
  - 前版草案：`ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`（本 ADR 是
    修订与扩展；两份在获批前都是 Draft，冲突不得被选择性引用）
  - Conic/Slot：`ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（条件批准；
    Slot 仍 blocked）、`ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
    （Edit relations 不在该次批准内，仍 Draft）
  - AIRR：`AIRR-P1A-S4-EDIT-2026-12-08.md`（条件批准 C1–C6，本 ADR 是其 C5
    所需的实现级 ADR 之一）、`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`
  - 草图域/持久化/输出：`ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`、
    `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`、
    `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`、
    `ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`、
    `SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
  - 现状/迁移：`SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（W-08/09/10、C2/C4/C5）、
    `V2-PROGRESS-CHECKPOINT-2026-12-09.md`、
    `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`、`EXCEPTIONS.md`（X-30）
  - 证据/能力：`docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
    （SK-E07/E08/E09、SK-C21）、`docs/parity/CAPABILITY-LEDGER.md`、
    `docs/research/onshape-help-analysis/sections/ps-sketch.md`
- 影响仓：`luban-cad/packages/shared`（schema/types/validators/RPC DTO）、
  私有 `modeling-server`（设计写批次/持久化/求解前端/输出；类别级只读参考）、
  `luban-cad/apps/web`（工具/对话框/gizmo/选择/装饰件）、`packages/viewer`
  （选择/显示回归）。`packages/editor`、`itwinjs-core`、`imodel-native` 预期不改。

> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0-A `reviewed=5`、`accepted=0`。许可项（ACIS/TrueForm/STEP/
> healing/libslvs 等）保持 blocked，除非独立 Legal/ADR。
>
> **不宣称**：本 ADR 不宣称 Onshape 1:1、不宣称任何 relation 已实现或已产品
> 启用、不宣称 Slot/Mirror/Pattern/Transform 完成、不宣称任何 schema 已冻结。
> 公共仓不记录私有绝对路径、私有源码、token 或 native 构建证据。

---

## 0. 相对 2026-12-08 Draft 的修订摘要（供评审先读）

> 本节不是“前一版错误”的指控，而是 2026-12-09/10 源码与证据状态变化后的收敛。
> 在 Owner/ARB 明确采纳前，两份文档都不得被当作实现依据。

| # | 2026-12-08 Draft 的假设 | 2026-12-10 事实/证据 | 本 ADR 的处理 |
|---|---|---|---|
| M-01 | 在实体上持久化 `ownerRelationId`/`instanceKey`/`seedEntityId` | 实体键白名单严格；关系账本本身已能唯一定位生成实体；双份 provenance 会引入双事实 | **Phase 1 账本唯一权威**：实体只加 `origin:"relation"`；`ownerRelationId`/`instanceKey` 只存在于 relation 实例账本。是否给实体加投影键列为开放项 |
| M-02 | `instances` + `skip` 两个列表 | “count 缩小/恢复”需要“账本记录保留、活跃性由 count 派生”；单独的 inactive/skip 列表无法表达 ID 预留 | 用**实例账本**（`index/instanceKey/state`）表达；pattern 的活跃性= `state:"active"` 且 `index < count`；用户删除=`skipped`；结构变化=`tombstoned` |
| M-03 | `transform` 是 relation kind | Onshape Help 摘要只描述 Transform Sketch 为一次移动/旋转/缩放工具与约束转换，没有文档化 “Edit transform” 关系入口；v1 实现也是一次性变换 | **Phase 1 把 Transform 降级为一次性 `transformEntities` op**（无 relation、无独立副本）。只有 SK-E09 live 证明存在可编辑持久关系时，才另开 `transform` relation kind |
| M-04 | RPC 1.89.0；`idMap.kind` 仅 entity/vertex/constraint | 当前 `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`（未发布列车；CCB 未签字）；v2 conic/C13/C4/C3 已进同一列车 | 关系 RPC 作为**同一未发布列车或 1.91.0** 的 additive 扩展；由 CCB 选择列车，不在本 ADR 预设版本号 |
| M-05 | Slot width 直接新增 dimension subfamily | v2 当前 11 个尺寸子族已含 `conicRho`；新增 `slotWidth` 会触碰 catalog、solver、glyph、约束管理器 | Slot 首批**以 relation 参数 `width` 为唯一宽度事实**，宽度标签是 relation 编辑入口；是否为约束管理器新增 dimension binding 由 SK-C21 live + 独立 CCB 决定 |
| M-06 | 修改 seed/count 时“重建实例” | v2 `updateEntity` 只允许名义几何，kind/顶点结构不可变；删除被引用实体会被 `sketch/entity-in-use` 拒绝 | Phase 1 **seed 集合与 kind 不可变**；改 seed = 删除 relation 后重建；seed 名义编辑触发同事务 regeneration；结构变化才 tombstone |
| M-07 | 可能有 relation 专属服务级 preview | v2 预览是影子求值，且 `applySketchEdit` 是唯一写入口；不应新增第二写/预览 RPC | **shared 纯函数 expansion** 同时服务 web 预览与 backend materializer；预览零写，服务端仍是权威 |

---

## 1. 结论摘要（提案，不是批准）

| ID | 提议 | 关键理由 |
|---|---|---|
| **R-01 数据形态** | relation 存在 `SketchDefinitionV2.editRelations[]`；生成实体/顶点/约束**物化**进现有 `entities/vertices/constraints`，并受账本唯一约束 | 设计事实在草图域；读面零写/零分配；输出/Region/下游只认稳定 ID；与 v2 持久化/designHash 一致 |
| **R-02 kind 集合** | Phase 1 relation kinds = `linearPattern` / `circularPattern` / `mirror` / `slot`；`transform` 先不进 relation union | Slot 是新的 **relation kind**（不是 entity kind，Owner D-R1）；Transform 证据不足，先一次性 op |
| **R-03 所有权** | 生成实体 `origin:"relation"`；生成关系由实例账本 `instances[]` 唯一拥有；实体不重复携带 owner 键 | 单一事实；可校验每个生成 ID 恰好属于一个实例；防止“relation + 独立副本”双事实 |
| **R-04 身份** | `relationId` 是 canonical `lbid_` StableId；`instanceKey = relationId + ":" + index` 是持久、稳定、永不复用的逻辑键（**不是** `PersistentRefV2`，不是命名服务铸造的实体身份）；生成 entity/vertex/constraint ID 是 S1 稳定身份，由服务端分配、tombstone/retiredUndo、永不复用 | 下游/Region 只引用 entity/vertex/constraint ID；实例键服务于 UI/账本/审计；避免为每个实例引入新的跨域 PersistentRef 类型 |
| **R-05 实例账本** | `index` 一次分配、不重排；`state: active/skipped/tombstoned`；pattern 活跃性由 `index < count` + state 派生；count 缩小不删记录/ID，恢复同 index 即同 ID；用户删除=skip，永不复活；结构变化=tombstone + 新 ID | 满足 D-R3；删除留空；改 count 不恢复已删；下游失效可诊断 |
| **R-06 regeneration** | relation 展开是**设计期确定性函数**，在同一 `applySketchEdit` EditTxn 内执行；求解器中立 IR 不新增 relation 记录；求解器只看到活跃生成实体/约束 | 不改 solver-neutral 契约；不把关系语义泄漏到 libslvs/绳墨；失败零写 |
| **R-07 复制规则** | 复制仅限 seed 内部约束/尺寸（refs 全在 seed 集）；不复制 external/origin/projected/relation-owned 约束；construction 随 seed；Text/Image/external 引用不复制 | v1 pattern 的 `collectSketchCopySet` 已是“仅内部约束”口径；外部语义 live 未证 |
| **R-08 源/目标引用** | relation 只接受**稳定 ID**（`SketchEntityId`），Phase 1 不接受同批 `draftEntity`；Mirror 镜像线 Phase 1 仅草图 line；外部 plane/face/edge Phase 2（受 external refs 写支持门控） | 避免 idMap/批次解析复杂化；外部引用写面当前只读/空 |
| **R-09 参数** | 种类参数有限、正、有界；无时间戳、无 solved 坐标、无 undefined；参数进入 canonical designHash | 可重建、可审计、可对比 |
| **R-10 Transform** | 一次性 `transformEntities` op（仿射矩阵 + 受控约束转换）；无生成实体、无 relation；若 SK-E09 证明持久关系，再另立 ADR 扩 kind | 证据驱动；避免为一次性编辑引入无收益的关系/账本 |
| **R-11 Slot** | 新 relation kind：`centerlineGroups/width/widthMode/cap`；生成边界实体 relation-owned；width 是唯一宽度事实；首批不做 `slotWidth` dimension subfamily | 与 D-R1、D-R3 一致；Slot 仍受 SK-C21、conic/rho 类能力与求解/Region 支持门控 |
| **R-12 失败** | 非法 seed/axis/center/参数/嵌套/自交/退化/超限/资源取消 → 稳定码 + 零写；不得静默空 relation、不得退回独立副本 | P0-10、S4E-A11/A14 |
| **R-13 RPC** | 在 `applySketchEdit` 上 additive 增加 relation op 与 `idMap.kind:"relation"`；不新增第二草图写方法；版本列车/CCB 决定 | 单一写管道；旧客户端严格拒绝 unknown op/字段 |
| **R-14 UI/事务** | 复用现有 toolId/gizmo/选择权威/装饰件；v2 模式写 relation；预览用 shared expansion；一次 relation 编辑=一个批次=一次 undo | 不新增第二选择/预览/undo；C2 工具面一致 |
| **R-15 输出/Region** | 只有活跃生成实体参与 profile/Region；skipped/越界/tombstoned 排除；RegionId ID-first、无 area/index fallback；下游引用失效 fail-closed | ADR-MAP-22/Sketch Output Region 设计 |
| **R-16 迁移** | v1 独立副本/Slot/Mirror 只读，不自动转 relation；C4 按 X-30 recreate-only；Pattern/Transform 若仅实体级可映射，报告必须标注“relation 语义从未持久化” | 不伪造迁移成功；不产生双事实 |
| **R-17 回滚** | 关闭 relation flag；relation 行保留只读；不回写独立副本、不 schema downgrade；旧读者 fail-closed；保留/恢复新读者或备份 | 可回滚；不静默降级 |
| **R-18 上限/性能** | count/实例/生成实体/批次数有硬上限；>10 实例只预览前 10；p50/p95/取消待 Owner；无 O(n²) | 防止无界载荷；与 v1 2..100/1000 上限对齐 |

---

## 2. 只读调研：v1 实现、v2 现状与可复用面

> 调研基准：public 工作树（2026-12-09/10，branch `stage0b-gate-only-20261202`）
> 与私有 modeling-server 的类别级只读观察。私有源码/路径/证据不得进入公共仓。

### 2.1 shared 契约与 v1/v2 validator

| 事实 | 位置（相对路径） | 对 relation 的含义 |
|---|---|---|
| `SketchDefinitionV2` 固定字段：`sketchId/paramsVersion/plane/unitSystem/entities/vertices/constraints/externalRefs/origin/migration`；`SKETCH_DEFINITION_KEYS` 是 unknown-key 拒绝白名单 | `luban-cad/packages/shared/src/modeling/sketch-ir.ts` | 必须 additive 增 `editRelations`，否则 unknown-key 拒绝；`paramsVersion` 保持 2，不新增 v3 |
| `SKETCH_ENTITY_ORIGINS = user/constructor/projected/imported` | 同上 | 生成实体需新增 `"relation"`；否则 `sketch/invalid-envelope` |
| `SKETCH_ENTITY_KINDS` 14 项（含 v2-only `conic`）、`SKETCH_ENTITY_CLASSES = normal/construction/annotation` | 同上 | relation seed 只接 v2 可写/可求解/可输出 kind；生成实体 class 随 seed |
| `SKETCH_CONSTRAINT_ORIGINS = user/constructor/projected/imported`；`MANUAL_CONSTRAINT_KINDS` 16 项含 `dimension`；`DIMENSION_SUBFAMILIES` 11 项含 `conicRho` | 同上 | 生成/复制约束可用既有 `origin:"constructor"`；账本列 ID 即拥有关系；无需新增 constraint origin。Slot width 是否新增子族另决 |
| `SolverNeutralSketchIR` 只含 `entities/constraints/draggedSet/...`，不含 relation；`parseSolverNeutralSketchIR` 严格 | 同上 | Phase 1 relation 不进入 IR；IR builder 只收活跃生成实体/约束 |
| 稳定身份：`StableId`、`SketchEntityId/SketchVertexId/SketchConstraintId`；tombstone/`retiredUndo`、lineage | `luban-cad/packages/shared/src/modeling/identity.ts`、`identity-v2.ts`、`identity-lifecycle.ts`、`naming-service.ts` | relation/entity/vertex/constraint ID 永不复用；undo 后旧 ID 不复活；实例键不是 StableId |
| v1 草图的 `SketchConstraintDto.kind` 19 项含 `mirror`、`slotWidth`（含 `slotMode`）；v1 pattern 没有持久 relation kind | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | v1 `mirror`/`slotWidth` 是 **v1-only** 约束，不得作为 v2 relation 的求解表示；v1 DTO 不扩 relation |
| v2 编辑批次：`SketchEditOpV2` 六类 op + SK-C13 `vertexAttachments/mergeVertices/transferVertexLineage`；`SketchEditBindingRefV2` 仅 entity/vertex/origin/draftEntity/draftVertex；`idMap.kind` 仅 entity/vertex/constraint；`interfaceVersion=1.90.0`（未发布；CCB 未签） | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`rpc/v2-fields.ts` | relation 必须新增 op 与 `idMap.kind:"relation"`；不得复用 constraint binding 表达 seed；版本列车由 CCB 决定 |

### 2.2 私有 modeling-server（类别级只读参考）

| 现状（类别级） | 对 relation 的结论 |
|---|---|
| v1 草图写是 wholesale `updateSketch/updateSketchConstraint`；v1 求解器把 `mirror` 与 `symmetric` 映射为 `SYMMETRIC_LINE` 方程，`slotWidth` 有专门的 circle/arc 半宽方程 | **v1 solver 不能承载 v2 relation**：pattern/transform 没有关系方程；v2 若直接复用会把 v1 约束语义带进来。仅作几何/行为参考 |
| v1 的 feature 级 pattern/mirror 是 body 级特征（显式 feature 节点），与草图域分离 | 不得把草图 relation 实现成 feature 节点；见 `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md` |
| v2 草图写批次：ordered all-or-nothing ops、服务端 ID 分配/idMap、设计 JSON + designHash、CommandJournal 投影、solver port、output producer | relation 的 op/账本/展开必须进这一条 v2 批次与持久化管线；不新增第二写路径 |
| v2 materializer 重建设计时只回写固定键，并把新实体 origin 置为 `user` | 增加 `editRelations` 时必须同步 materializer、空设计 skeleton、designHash 与 parser，否则关系被丢弃或与实体不一致 |
| v2 求解/输出默认 off；C13 conic 开放 wire、closed/Region 仍按门；1.0.5 output 默认 off | relation 的“可求解/可输出/可 Region”必须逐 kind 列出能力门，不能因为 schema 存在就宣称可用 |

### 2.3 v1 web 工具/对话框/选择/装饰件

| 资产 | 位置（相对路径） | 现状 | 复用结论 |
|---|---|---|---|
| 草图阵列/变换纯逻辑 | `luban-cad/apps/web/src/modules/part-studio/internal/sketch-pattern.ts` | 线性/圆周/变换均为独立几何副本；线性 count 2..100、双方向总实例 ≤1000；圆周整周 step=angle/count、开放 step=angle/(count-1)；变换先缩放再旋转再平移，并缩放内部尺寸 | **复用数学/边界/测试意图**；不复用 v1 DTO/数字 ID/整体覆写；把确定性的平移/旋转/反射/端帽几何抽为 shared 纯函数 |
| 阵列 gizmo | `.../components/SketchPatternGizmo.tsx`、`.../internal/sketch-pattern-session.ts` | canvas gizmo；预览蓝色实例；Enter/空白提交，Esc 取消；提交调用 `applyUpdate`（v1） | 复用交互/手柄/预览上限；v2 分支改调 `applyV2Edit`；预览函数换 shared expansion |
| 镜像工具 | `.../tools/sketch/SketchMirrorTool.ts`、`.../tools/sketch/sketch-mirror-logic.ts` | 两相 axis→entities；镜像线仅草图直线；line/point/circle/arc/spline 反射；生成 `mirror` 约束（circle 另加 equal） | 复用反射/退化/类型矩阵；**不复用 v1 `mirror` 约束**；v2 Mirror 以账本 + 可选 `symmetric`（若 live 需要）表达 |
| 槽工具/逻辑 | `.../tools/sketch/SketchSlotTool.ts`、`.../tools/sketch/sketch-slot-*.ts` | line/arc/混合链/整圆/闭合环/多线/单毂分支等切片；生成独立边界实体 + coincident/tangent/equal/diameter 约束，整圆/环走 `slotWidth`；默认 Ø20；工具内诚实拒收未支持模式 | 复用偏移/端帽/切点/相等/宽度构造算法与 fixture；v2 重写为 relation expansion + 稳定 ID；`slotWidth` 不进 v2 relation 语义 |
| 选择权威 | `.../internal/selection-authority.ts`、`.../internal/sketch-v2-selection.ts` | `store.canvas.selection` 唯一权威；v2 选择只带 canonical `lbid_`；`selectionSet` 仅 part 投影 | 复用；relation 实例不新增第二选择状态；若需整实例选择，先扩 v2 selection kind 并走同一权威 |
| v2 显示/拾取 | `.../internal/sketch-v2-display.ts`、`.../internal/sketch-v2-pick.ts` | 只显示 design nominal；line/circle/arc/conic/fitSpline；不显示假几何 | 复用；生成实体按普通实体显示；relation 手柄/预览是装饰件，不参与命中/持久化 |
| v2 写门/批次 | `.../internal/sketch-v2-editor.ts`、`.../tools/sketch/sketch-v2-write-logic.ts`、`.../hooks/useSketchSystem.ts` | off/shadow/enforce；三 base pins；一次 `applyV2Edit` = 一个批次；默认 off | 复用；relation op 走同一门/同一批次；不新增第二 undo/预览状态机 |
| 能力口径 | `.../internal/capabilities.ts`、`docs/parity/CAPABILITY-LEDGER.md` | `sketchSlot: 'full'` 是伪 full（仍独立副本）；`constraint.mirror` 为 partial；feature 级 mirror/pattern 另有条目 | 不得因本 ADR 宣称任何 sketch relation `full`；Slot 能力需在实现/证据后校正或保持 gated |

### 2.4 Onshape Help 语料：文档行为 vs 未采集

> 来源：`docs/research/onshape-help-analysis/sections/ps-sketch.md`（对 Help 的
> 二次整理；**不是 live 证据**）。W0-A 行状态见
> `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`。

| 工具 | Help 二次整理中明确写到的行为 | 未采集/不得臆造 |
|---|---|---|
| Slot | 围绕选中草图曲线（线/弧/样条/链/闭合轮廓）生成槽；直径尺寸控制槽宽；预选/后选；多链→一个槽，逐条选→分别成槽；可双击尺寸编辑；文档对“同一尺寸/所有槽联动”存在自相矛盾表述 | 默认宽度、cap 模式枚举、线性 vs 直径的精确使用、多槽是否共享尺寸、branch/tree、conic 中线、失败文案、undo |
| Sketch Mirror | 先选实体后点工具或反之；镜像线可为草图线、平面、零件面或边；Esc 退出 | 是否持久可编辑 relation、是否复制约束/尺寸、外部 plane/face/edge 的精确投影/方向、失败/undo、与 solver 的联动 |
| Linear Pattern | 一/两方向；双击改数量/间距/角度；悬停实例右键图案图标 `Edit pattern`；可删除任一实例且不破坏阵列；改实例数不恢复已删实例（位置留空）；>10 实例只预览前 10 | seed 拖动是否传播、count 缩小后恢复的精确语义、复制的约束/尺寸、第二方向/centered/反向、错误文案、性能阈值 |
| Circular Pattern | 默认 360° 闭合并可拖箭头张开；初始绕原点但**不约束**于原点；中心图标可移动/缩放；删除/计数规则同线性；`Edit pattern` | 中心缩放是否改变实例大小、step 公式（angle/count 还是 angle/(count-1)）、反向、复制规则、失败 |
| Transform Sketch | 三轴操纵器平移/旋转/缩放；预选/后选；Enter/空白提交，Esc 取消；0°/180° 内部约束不变；90°/270° 水平/垂直约束互换；有向尺寸删除并可能以构造几何+最小尺寸替代；支持图片/文本/DWG/DXF | 是否存在持久可编辑 Transform relation、基点/吸附跨草图、缩放对尺寸/约束的精确规则、失败/undo |

**证据状态**：`SK-E07`（Mirror）、`SK-E08`（Linear/Circular Pattern）、`SK-E09`
（Transform）、`SK-C21`（Slot）均为 `not-collected`；`SK-C13`（Conic）为
`reviewed`、非 accepted。**没有 accepted 或显式 blocked-evidence，不得标 `F`，
也不得把本 ADR 当 1:1 结论。**

### 2.5 复用矩阵（结论）

| 能力 | 可复用 | v2-only 新契约 | 禁止第二套 |
|---|---|---|---|
| 设计事实/身份 | `SketchDefinitionV2`、稳定 ID、tombstone/lineage、CommandJournal、designHash | `editRelations`、`origin:"relation"`、实例账本、relation op | 第二套草图设计 DTO、第二套 ID 分配、第二套 undo |
| 几何算法 | v1 pattern 平移/旋转/反射/步长；v1 mirror 类型矩阵；v1 slot 偏移/端帽/切点构造 | shared relation expansion 纯函数（确定性、无 ID） | 前端与后端各写一套生成算法 |
| 求解 | v2 solver port、solver-neutral IR、`symmetric` 等既有 v2 约束 | IR builder 的活跃集过滤；必要时 Mirror 生成 relation-owned `symmetric` 约束 | v2 引入 `mirror`/`slotWidth` 这类 v1-only 求解 kind；relation 直接进入 IR |
| 写管道 | `applySketchEdit` ordered batch、`applyV2Edit`、三 base pins、一次 EditTxn | relation op、`idMap.kind:"relation"` | 第二草图写 API、服务级预览写、直接写 BIS/params |
| UI/选择/预览 | toolId 族、gizmo、选择权威、v2 显示/拾取、装饰件 | relation 编辑绑定/实例 hover 路由、shared preview | 第二选择权威、第二预览/undo 状态机、把装饰件当事实 |
| 输出/Region | `SketchOutput`/`RegionId`/signature/`RegionRefV2` | 活跃集过滤、skip/tombstone 失效诊断 | area/index/最近曲线回退 |
| 迁移 | C4 分类器、X-30 recreate-only、旧 fixture | relation 报告/重建指引 | 自动把旧独立副本转 relation、schema downgrade |
| 特征级 pattern/mirror | F-5 独立能力 | — | 把 body 级特征当草图 relation（或反向） |

---

## 3. 数据形态与语义（提案）

### 3.1 选项对比（证据驱动）

| 方案 | 描述 | 优点 | 致命问题 | 结论 |
|---|---|---|---|---|
| **A. design 内 relation + 物化生成实体**（本提案） | `editRelations[]` 是设计事实；生成 entity/vertex/constraint 物化进既有数组，账本唯一拥有 | 读面零写；输出/Region/下游只认稳定 ID；与 v2 persistence/designHash/undo 一致；求解器无需懂 relation | 需要 parser/materializer/IR builder 的严格一致性校验 | **提议** |
| B. 只存 relation，读时派生实体/ID | 设计只存参数，`getSketchDesign` 时展开 | schema 小 | 读路径需要分配/返回稳定 ID，违反读零写/零分配；designHash/Region/缓存不稳定；无法保留 skip/tombstone 身份 | 拒绝 |
| C. relation 放 FeatureOp/feature params | 作为 feature 节点或特征参数 | 复用 FeatureOp | 草图域外求值；与草图 solver/output/Region 脱节；产生第二写路径；Onshape 的 Edit pattern 在草图实例上，不是特征行 | 拒绝 |
| D. 独立几何副本 | 维持 v1 现状（v1 Mirror 另带 `mirror` 求解约束；Pattern/Transform 是纯副本/一次编辑） | 实现简单 | Owner D-R3 明确禁止；无 relation/实例账本/编辑/下游语义；改 count/删除/下游引用不可管理 | 拒绝 |
| E. 只存 output cache | 关系只在派生缓存 | 不碰设计 | cache 可丢；ID/Region 失稳；不是设计事实 | 拒绝 |

### 3.2 `SketchDefinitionV2` 草案（非冻结）

```ts
// 草案：本 ADR 批准前不得作为已实现类型引用。
type SketchRelationId = StableId & { readonly __kind: "SketchRelationId" };

type SketchRelationKind =
  | "linearPattern"
  | "circularPattern"
  | "mirror"
  | "slot";
// "transform" 仅保留名称讨论；Phase 1 不是合法 relation kind（R-10）。

type SketchRelationInstanceState = "active" | "skipped" | "tombstoned";

interface SketchRelationInstanceRecord {
  /** 按 kind 定义；一次分配、不重排、不复用。 */
  readonly index: number;
  /** relationId + ":" + index；持久逻辑键；不是 StableId/PersistentRef。 */
  readonly instanceKey: string;
  readonly state: SketchRelationInstanceState;
  /** 本实例覆盖的 seed（pattern 通常=全部 seed；slot 仅对应组）。 */
  readonly seedEntityIds: readonly SketchEntityId[];
  readonly entityIds: readonly SketchEntityId[];
  readonly vertexIds: readonly SketchVertexId[];
  /** 生成/复制约束；dimension 也是 SketchConstraint，共用 SketchConstraintId。 */
  readonly constraintIds: readonly SketchConstraintId[];
}

interface SketchEditRelationBase {
  readonly id: SketchRelationId;
  readonly kind: SketchRelationKind;
  /** 不可变 seed 集；不得含 relation-owned 实体（nested 禁止）。 */
  readonly seedEntityIds: readonly SketchEntityId[];
  /** 生成实例账本；不存在的时间戳/解算坐标。 */
  readonly instances: readonly SketchRelationInstanceRecord[];
  /**
   * relation 级、跨实例共享的生成物（例如多槽共享的宽度尺寸/约束）。
   * 与 instances[].entityIds/constraintIds 互斥；Phase 1 可为空。
   */
  readonly sharedEntityIds?: readonly SketchEntityId[];
  readonly sharedConstraintIds?: readonly SketchConstraintId[];
  readonly name?: string;
}

interface SketchLinearPatternRelation extends SketchEditRelationBase {
  readonly kind: "linearPattern";
  readonly direction:
    | { readonly kind: "line"; readonly entityId: SketchEntityId }
    | { readonly kind: "angle"; readonly angleRad: number };
  readonly distance: number;
  readonly count: number; // 含 seed；Phase 1 建议 2..上限
  readonly centered?: boolean;
  readonly second?: {
    readonly direction:
      | { readonly kind: "line"; readonly entityId: SketchEntityId }
      | { readonly kind: "angle"; readonly angleRad: number };
    readonly distance: number;
    readonly count: number;
  };
}

interface SketchCircularPatternRelation extends SketchEditRelationBase {
  readonly kind: "circularPattern";
  readonly center:
    | { readonly kind: "entity"; readonly entityId: SketchEntityId }
    | { readonly kind: "nominal"; readonly point: SketchPoint2 };
  readonly angle: number; // 0 < angle <= 2π；live 决定默认/开放
  readonly count: number; // 含 seed
  readonly equalSpacing: boolean;
  readonly reverse?: boolean;
}

interface SketchMirrorRelation extends SketchEditRelationBase {
  readonly kind: "mirror";
  readonly mirrorLine:
    | { readonly kind: "sketchLine"; readonly entityId: SketchEntityId }
    /** Phase 2：受 external refs 写支持与 SK-E07 live 门控。 */
    | { readonly kind: "external"; readonly ref: PersistentRefV2 };
}

interface SketchSlotRelation extends SketchEditRelationBase {
  readonly kind: "slot";
  /** 每组生成一个槽；组内有序、同草图、首尾按顶点身份连通。 */
  readonly centerlineGroups: readonly {
    readonly entityIds: readonly SketchEntityId[];
    readonly closed: boolean;
  }[];
  readonly width: number;      // >0，canonical mm
  readonly widthMode: "linear" | "diameter";
  readonly cap: "round" | "flat" | "miter" | "none";
}

// SketchDefinitionV2 仅 additive 增：
// readonly editRelations?: readonly SketchEditRelation[];
// SKETCH_ENTITY_ORIGINS 仅 additive 增 "relation"。
```

> 对 slot：base 的 `seedEntityIds` 必须等于所有 `centerlineGroups[].entityIds`
> 的并集（顺序/去重按 canonical 规则），parser 校验一致；这避免“组内引用”
> 与“relation seed”两套事实。pattern/mirror 的 seed 是复制/反射源，direction/
> axis/center 才是参数引用。

**明确不写入设计**：`createdAt`/`updatedAt`/用户 id/解算坐标/Region/DOF/
临时 draftKey/前端选中状态。审计时间与 actor 在 CommandJournal/OpLog，不在
designHash。

**空值规范化**：`editRelations` 缺省与空数组语义等价；canonical 写入/哈希
在为空时省略该键（避免无关系的 v2 文档因加字段产生无意义 hash 漂移）；
parser 两者都接受，但持久化/designHash 只认 canonical 省略形式。

### 3.3 实例账本规则（核心语义）

1. **index 一次分配、永不重排**：pattern 的生成实例 index 从 1 开始（0 保留给
   seed，seed 不在账本中，也不是 relation-owned）；mirror 从 0 开始（每个镜像
   副本集一条）；slot 从 0 开始（每个 centerline group 一条）。`instanceKey`
   随之稳定。
2. **活跃性派生**：pattern 的实例活跃当且仅当 `state === "active"` 且
   `index < count`。count 缩小只让越界实例“不活跃”，**不删记录、不丢 ID**；
   count 恢复到同一 index 时重新活跃同一实体 ID。无需持久化 `inactive` 状态；
   UI/诊断可派生。
3. **用户删除实例 = `skipped`**：记录与 ID 保留，但永不再活跃；改 count、
   改参数、重开、undo 之后都不得静默复活。skip 不适用于 seed index 0；也不
   适用于 mirror/slot（首批无“删除单个实例”语义，live 另行决定）。
4. **结构变化 = `tombstoned`**：Phase 1 seed 的 kind/顶点结构不可变（v2
   `updateEntity` 限制），因此结构变化主要发生在“删除 relation 后重建”或未来
   允许改 seed 集时；旧记录/ID 在同一事务内 tombstone，新实例分配新 ID，旧
   下游引用 fail-closed。不得“同 index 换 ID 而不留 tombstone”。
5. **relation 删除**：整条 relation 删除；其所有实例/生成实体/顶点/约束 ID
   在同一事务内 tombstone，永不复用。
6. **唯一性/互斥**：每个生成 entity/vertex/constraint ID 必须恰好出现在一个
   relation 实例记录**或**该 relation 的 `sharedEntityIds/sharedConstraintIds`
   中；不得同时被用户实体/约束或其他 relation 引用。parser 必须拒绝重复/
   孤儿/跨 relation 复用。跨实例共享物（如多槽共享宽度尺寸）只能进
   relation-level 列表，不得在多条实例记录中重复出现。
7. **seed 保护**：删除被 relation 引用的 seed/axis/center 实体必须
   `sketch/entity-in-use` 拒绝（或要求先删 relation）；不得静默断开。
8. **nested/cycle 禁止**：seed 不得是 `origin:"relation"` 实体；relation 不得
   指向另一个 relation；Phase 1 显式拒绝，未来若要 pattern-of-pattern 另立 ADR。
9. **复制约束/尺寸的归属**：生成/复制的 `SketchConstraint` 用
   `origin:"constructor"`，可带 `groupId = instanceKey` 作调试线索；权威归属
   仍是账本 `constraintIds`。用户不得直接用 `deleteConstraint/
   updateConstraintDimension` 改 relation-owned 约束；必须经 relation 编辑。
10. **顺序/规范化**：`editRelations` 按创建顺序；实例按 index 升序；生成实体/
    顶点/约束在各自数组中的顺序确定；canonical JSON 参与 designHash；修改
    顺序即设计变更。

**实例身份备选 I2（本 ADR 不选，留给 Owner/ARB）**：若要求实例本身成为
跨域可引用的 S1 身份，则必须新增 `SketchRelationInstanceId`（Naming ledger
kind、可选 `PersistentRefV2` 分支、`idMap.kind:"relationInstance"`、迁移/
lineage/undo 规则）。其收益是“按实例引用/查询/下游选择”；代价是公共契约与
私有 ledger 同时扩展、旧客户端失效面更大。**I1（instanceKey 逻辑键 +
entity/vertex/constraint StableId）是 Phase 1 推荐**；I2 只在出现明确的跨域
实例引用需求时另立 ADR。

> I1 下实例 lineage 由 `relationId + index + state 历史`（账本）表达，不铸造
> identity-lifecycle 记录；生成实体/顶点/约束的 ID lineage 仍完全走 S1
> `identity-lifecycle`/Naming。I2 才把实例本身纳入 Naming/lineage。

### 3.4 源/目标引用与参数规则

- **seed 只接受稳定 `SketchEntityId`**；Phase 1 不接受同批 draft 引用（先创建
  几何，再用 relation 批次）。这样 `createRelation` 的 seed 解析是纯 ID 查询，
  不会产生新的 draft/idMap 复杂度。
- **seed kind 白名单**按 v2 可写/可求解/可输出交集：point/line/circle/arc；
  conic 在 C13 求解/输出门满足后可加入；fitSpline 待 K10/输出门；ellipse/
  ellipticalArc/bezier/regularPolygon/rectangle/text/image/polyline 在 v2
  写/solver/output 未就绪前稳定拒收。
- **class/construction 随 seed**；annotation 不参与 profile/solver，Phase 1 不
  作为 seed。
- **参数有限性**：所有数值 `Number.isFinite`；count 整数；distance/spacing/
  width/scale >0；angle 在 (0, 2π]；center 有限；方向线非退化；镜像线非退化
  且不得与 seed 重合到无法反射。Transform 首批只接受**相似变换**（平移 +
  旋转 + 均匀缩放；矩阵可逆、两轴等长且正交）；非均匀/剪切变换稳定拒绝，
  除非 SK-E09 证明 Onshape 支持并另立契约。
- **上限草案**：pattern 每方向 count 2..100、两方向总实例 ≤1000（沿用 v1
  `SKETCH_PATTERN_MAX_COUNT/MAX_TOTAL` 的产品上限）；每 relation 生成实体/约束
  总数、每批次总生成数、idMap 条目数均有硬上限（CCB/Owner 定值）。超限
  fail-closed，不截断。
- **单位**：使用设计 `unitSystem` 的 canonical 值（与 v2 现有 quantity 口径
  一致）；预览与提交使用同一单位转换函数。

### 3.5 求解器中立表示与求解语义（关键决策）

**提案：relation 不进入 `SolverNeutralSketchIR`。** 关系在写事务内被
“展开”为活跃的普通实体/约束；求解器只知道实体/约束。

| kind | relation | 物化生成实体 | solver 关系约束（Phase 1） | skip | 编辑入口 |
|---|---|---|---|---|---|
| Mirror | 是 | 镜像副本 + 复制内部约束 | 可选 relation-owned `symmetric`（仅 live 证明需要时） | 无 | relation 编辑（轴/参数；seed 集不变） |
| Linear Pattern | 是 | 每实例副本 + 复制内部约束/尺寸 | 无（展开） | 有 | `Edit pattern`（count/spacing/direction/second/centered） |
| Circular Pattern | 是 | 每实例副本 + 复制内部约束/尺寸 | 无（展开） | 有 | `Edit pattern`（count/angle/center/equalSpacing） |
| Slot | 是 | 边界实体 + 生成约束（tangent/coincident/equal 等） | 无（展开） | 无 | width/cap 编辑；centerline 集变更=删除重建 |
| Transform | 否（一次 op） | 无 | 无 | 无 | 一次性 transform（无持久关系） |

> Mirror/Pattern 的复制内部约束/尺寸是否显示为用户约束、是否可单独编辑，
> 仍待 SK-E07/E08 live；Phase 1 先按“relation-owned、不可直接改”实现并
> fail-closed。

- **展开位置**：私有 modeling-server 的 v2 草图写批次内、solver port 之前；
  与 `applySketchEdit` 的其余 op 同一个 EditTxn。批次先按有序 op 更新设计
  草稿，最后统一展开所有受影响 relation（使用更新后的 seed/参数，而不是 op
  中间态）；展开失败 = 整批零写。
- **确定性**：展开是纯函数（seed 名义几何 + relation 参数 + 实例 index →
  生成实体名义几何 + 复制约束模板），不读时间/随机/solved 坐标。建议放
  shared 纯函数模块（与 conic sampler/fitSpline 求值同类的“确定性几何辅助”），
  web 预览与 backend materializer 共用，避免双实现。
- **seed 编辑**：任何改变 seed 名义几何/约束或 relation 参数的 op，都在同一
  批次内重新展开受影响 relation；受影响关系是 seed 引用图的反向闭包（Phase 1
  nested 禁止，因此关系之间无依赖，展开可独立）。
- **越界实例也要展开**：`state:"active"` 但因 `index >= count` 暂时越界的实例
  仍随 seed/参数 regeneration（只是不进入 solver/output）；这样 count 恢复时
  实例几何/约束就是当前 seed 的，而不是旧快照。`skipped`/`tombstoned` 不再
  regeneration，仅保留记录/ID 供诊断与失效判定，永不输出。
- **solver 看到什么**：只看到活跃生成实体（`state:"active"` 且在 count 范围
  内）及其活跃生成/复制约束；越界/skip/tombstone 不进入 IR。IR builder 需按
  账本过滤；IR schema 本身不变。
- **求解器的关系语义**：Phase 1 **不需要** solver 理解 pattern/mirror/transform。
  Mirror 若 live 证明必须由求解器维持对称，可把 relation-owned `symmetric`
  约束（v2 已有，solver 支持 point/line/arc/spline 对 + axis）作为生成约束；
  Pattern/Slot 没有对应 solver kind，必须依赖展开 + 初始名义值。若 live 证明
  seed 被求解器拖动后实例必须跟随，只有两条路：
  - (a) 求解后再次展开（post-solve projection，生成实例不进求解变量）；或
  - (b) 新增 solver 级 relation 约束能力（需 S3 capability/ADR，当前不批）。
  Phase 1 不做，列为 SK-E08 后的裁决点；不得假装已支持。
- **用户对生成实体的编辑**：Phase 1 禁止直接 `updateEntity`/`deleteEntity`
  生成实体，禁止直接增删改 relation-owned 约束（`sketch/relation-owned-edit`）。
  生成实体的唯一编辑入口是 relation 编辑；这保证“relation 是权威”，也避免
  求解器把实例改成与 seed 不一致。是否允许给实例加用户约束由 live 决定；
  未决议前 fail-closed。
- **solver 失败/under/over**：沿用现有 v2 状态；relation 展开失败与 solver
  失败分开诊断；solver 失败不得产生半套实例。

### 3.6 Output / Region / 下游

- **活跃集**：只有活跃实例的生成实体参与 profile/Region；skipped/越界/
  tombstoned 显式排除。生成实体 `class:"construction"` 不进入 profile（与现有
  规则一致）。
- **Region 身份**：`RegionId` 仍由 NamingService 分配/匹配，ID-first；
  signature 只做一致性；禁止 area/index/最近曲线 fallback。skip/tombstone 后
  下游 `RegionRefV2` 得到 `sketch/region-missing` 或关系专用失效码，不自动
  改指。
- **designHash 与下游 pin**：relation 参数/count/skip 改变会改变
  `designHash`；`RegionRefV2` 现有 pin 语义会拒绝旧引用。下游特征必须显式
  重解析/重选或 fail-closed；不得静默 retarget。重 pin 流程列为开放问题
  （C3 下游消费/关系波次协调）。
- **输出记录**：不改 1.0.5 schema；output 只含派生几何/Region；relations 仍
  只在 design read 中。若未来需要在 output 暴露实例映射，另立 schema ADR。

---

## 4. RPC / 契约与版本

### 4.1 新增 `SketchEditOpV2`（additive；Draft）

```ts
// 草案：op 名/字段需 CCB 通过。
type SketchEditRelationOpV2 =
  | {
      readonly kind: "createRelation";
      readonly opId: string;
      readonly draftKey: string;          // 仅批次内关联；不是身份
      readonly relationKind: "mirror" | "linearPattern" | "circularPattern" | "slot";
      readonly seedEntityIds: readonly SketchEntityId[];
      readonly parameters: SketchRelationParameters; // 按 kind 判别
    }
  | {
      readonly kind: "updateRelation";
      readonly opId: string;
      readonly relationId: SketchRelationId;
      /** 全量参数替换；kind/seed 集不可变（Phase 1）。 */
      readonly parameters: SketchRelationParameters;
    }
  | {
      readonly kind: "deleteRelation";
      readonly opId: string;
      readonly relationId: SketchRelationId;
    }
  | {
      readonly kind: "skipRelationInstance";
      readonly opId: string;
      readonly relationId: SketchRelationId;
      readonly instanceIndex: number;     // 必须是既有生成实例；seed 不可 skip
    }
  | {
      readonly kind: "transformEntities";
      readonly opId: string;
      readonly entityIds: readonly SketchEntityId[]; // 非 relation-owned
      readonly matrix: SketchAffine2;     // a,b,c,d,tx,ty；相似变换、可逆/有限
      /** 尺寸/约束转换策略按 SK-E09 live；不合法 fail-closed。 */
    };
```

> `SketchRelationParameters`/`SketchAffine2` 是占位名；具体形状以 3.2 的
> kind 判别联合 + 实现级 schema 附录为准，当前未冻结。`parameters` 按
> `relationKind` 严格判别，未知 kind/错配字段一律拒收。

- **`createRelation` 一次 op 生成整组实例**：服务端在事务内分配 relationId、
  生成实体/顶点/约束 ID；`idMap` 只返回 relation 的 `draftKey→relationId`
  （见 4.2），其余稳定 ID 由提交后的 `getSketchDesign` 读取。
- **`updateRelation`**：参数全量替换；count 增加时服务端为新增实例分配新 ID；
  count 缩小只派生“不活跃”；skip 保留；kind/seed 不可变。新增 ID 不进 idMap，
  客户端刷新设计读面。
- **`deleteRelation`**：级联删除/tombstone 生成实体、顶点、约束；seed 不动。
- **`skipRelationInstance`**：仅 pattern；重复 skip 幂等（no-op 仍然成功？建议
  显式成功但无新 revision？为诚实，重复 skip 返回 `sketch/invalid-value`
  `alreadySkipped` 或幂等成功——由 CCB 定；不得假成功）。Phase 1 建议
  “同状态幂等成功、不同状态非法”。
- **`transformEntities`**：一次性；不由客户端逐点改；服务端校验矩阵/约束转换；
  失败零写；不改 relation。

### 4.2 idMap / 上限

- `SketchEditIdMapEntryV2.kind` additive 增 `"relation"`；Phase 1 不增
  `"relationInstance"`（实例键不是 StableId）。若 Owner 选 I2（3.3 备选），
  再增 `"relationInstance"` 与对应 Naming kind。
- 现有 idMap 上限由 `SKETCH_EDIT_MAX_OPS_V2=1000` 约束；relation 只返回
  1 条 relation 映射，不会因为实例多而爆 idMap。生成实体/约束 ID 通过设计
  读面暴露，避免把 1000 个生成 ID 塞进 idMap。
- 新增 relation 级上限（草案）：
  - `SKETCH_RELATION_MAX_INSTANCES`（每 relation，建议 ≤1000）；
  - `SKETCH_RELATION_MAX_GENERATED_ENTITIES`（每 relation/每批次，建议 ≤1000）；
  - `SKETCH_RELATION_MAX_REFERENCED_SEEDS`（建议 ≤256）；
  - `SKETCH_RELATION_MAX_NAME_LENGTH`（若保留 name）。
  具体数值由 CCB/Owner 定；超限稳定拒绝，不截断。

### 4.3 严格 parser / validator / 失败码

- `SKETCH_DEFINITION_KEYS` 增加 `editRelations`；`SKETCH_ENTITY_ORIGINS` 增加
  `"relation"`；`SketchDefinitionV2.editRelations?` 可空/缺省=空。
- 新 op 必须进入 `SKETCH_EDIT_OP_KEYS`、`SKETCH_EDIT_REQUEST_KEYS` 校验与
  `v2-fields.ts` 严格 parser；unknown key/非法 ID/NaN/重复/超限一律
  `rpc-v2/*` 零写拒收。
- **账本不变量**（parser 必查）：
  - 每个 relation 的 `instances[].index` 唯一、升序、非负；
  - `instanceKey` 等于 canonical 派生；
  - 每个生成 entity/vertex/constraint ID 全局唯一，且恰好属于一条实例记录
    或该 relation 的 `sharedEntityIds/sharedConstraintIds`；
  - 生成物列表（`instances[].entityIds`/`sharedEntityIds`）只能引用
    `origin:"relation"` 实体；`seedEntityIds` 只能引用非生成实体（seed 本身
    不得是 relation-owned；否则 nested）；
  - seed 不得自引用/成环；`constraintIds/sharedConstraintIds` 中的约束必须
    存在且 `origin:"constructor"`（或明确的 relation-generated origin，若未来
    新增），不得引用用户约束；
  - `seedEntityIds`/`centerlineGroups` 非空；`instances` 非空；空 relation
    显式拒绝（pattern 的 count=1 是否合法按 live；Phase 1 建议 count>=2）。
- **复用既有失败码优先**：`sketch/base-stale`、`sketch/edit-batch-invalid`、
  `sketch/entity-kind-unsupported`、`sketch/entity-in-use`、`sketch/missing-binding`、
  `sketch/stale-binding`、`sketch/unsupported-binding`、`sketch/solver-unavailable`、
  `sketch/output-unavailable`、`sketch/lease-required`、`sketch/not-authorized`、
  profile/region 码。
- **草案新码**（需 CCB 批准 + 契约测试 + 文案；当前不存在）：
  `sketch/relation-seed-missing`、`sketch/relation-seed-unsupported`、
  `sketch/relation-cycle`、`sketch/relation-limit`、`sketch/relation-invalid`、
  `sketch/relation-regeneration-failed`、`sketch/relation-owned-edit`、
  `sketch/relation-skipped-reference`、`sketch/relation-disabled`。
- 失败分支不得携带 revision/idMap；错误必须定位 `opIndex/opId/path`。

### 4.4 版本列车 / CCB / freeze

- `SketchDefinitionV2.paramsVersion` 保持 2；`SketchEditRequestV2.requestVersion`
  保持 2；relation 是 v2 内 additive 能力，旧客户端因 unknown key/origin/op
  fail-closed。
- `LubanFeatureRpcInterface.interfaceVersion` 当前 `1.90.0`（**未发布列车**，
  CCB 未签收）。relation RPC 有两种选择，由 CCB 决定：
  - **T-1**：继续并入未发布的 1.90.0 列车（与 C13/C4/C3 同法），CCB 在同一
    sitting 签收扩大 scope；
  - **T-2**：若 1.90.0 在实现前发布，则 bump 1.91.0。
  本 ADR 不预设版本号；不得以“additive”为由跳过 CCB/配对发布。
- 同 PR 必须更新（主会话索引除外）：`INTERFACE-FREEZE-MATRIX.md`、
  `contract-freeze.json`、`rpc-validator-freeze.json`、
  `docs/contracts/contract-bundle.json`、`modeling-contract-freeze.json`，
  并跑 `check-rpc-validator-freeze`；shared → backend → web 同批配对发布。
- 私有 Naming kind（`sketchRelation`；若 I2 另加 `sketchRelationInstance`）
  属于私有 schema/ledger 变更，需私有仓迁移/回滚测试；公共仓只记录类别级。

---

## 5. 工具 / UI / 事务接线（C2 波次）

### 5.1 toolId 与入口

- 保留现有 toolId 族：`Sketch.Mirror`、`Sketch.Slot`、`sketchLinearPattern`/
  `sketchCircularPattern`（gizmo 入口）、`sketchTransform`。v2 文档且 relation
  flag 开启时，同一入口分派到 v2 relation/一次性 op；否则走 v1 路径（逐字不变）。
- 一次功能只有一个入口/一个对话框/gizmo 状态机；创建与编辑共用参数表单；
  不新增第二套 pattern/mirror 工具。
- `Edit pattern`：hover 生成实体 → 通过 `editRelations` 找到 relationId →
  右键菜单 `Edit pattern` → 打开同一 gizmo/对话框，绑定 relationId；提交
  `updateRelation`。Mirror/Slot/Transform 的编辑入口按 live 决定；未采集前不
  伪造菜单。
- 删除实例：UI Delete 命中生成实体时，**pattern 路由为 `skipRelationInstance`**，
  不得走 `deleteEntity` 级联；mirror/slot 的删除语义按 live，未决前拒绝并提示
  “删除关系”。
- 删除 relation：通过关系编辑 UI 或树/上下文显式删除；后端级联 tombstone；
  seed 保留。

### 5.2 选择权威 / 装饰件

- 选择仍只有 `store.canvas.selection`；v2 选择条目带 canonical `lbid_`；
  `selectionSet` 仅 part 投影。生成实体按普通 `sketchV2Entity` 选择；relation
  实例整选（若需要）必须先扩 `SKETCH_V2_SELECTION_KINDS`，不得另建选择状态。
- 装饰件只显示：生成实体曲线/顶点；relation 手柄/预览为 overlay，不参与命中
  或持久化；不得把 UI 选中/预览写回设计。
- 尺寸/约束 glyph：relation-owned 约束按既有 v2 glyph 规则显示；是否显示
  slot width 的“尺寸标签”由 Slot 宽度表达决策（§3.2/§10.3 的开放项）决定。

### 5.3 预览与 >10

- 预览使用 shared relation expansion 纯函数（与提交同一算法/同一参数），
  生成临时展示几何；不分配稳定 ID、不写 store/BIS、不发写 RPC。
- pattern 实例 >10 时预览只渲染前 10（Onshape Help 文档行为），UI 明示
  “预览前 10/共 N”；提交仍生成全部；不得把“只预览 10”说成“只创建 10”。
- `shadow` 模式：构建/严格校验批次，返回 preview，不派发；relation 预览仍
  本地纯函数。
- 取消：Esc/空白取消零写；资源上限取消零写；不得留下半个 relation。

### 5.4 一次操作组 / undo

- 一个 relation 创建/编辑/删除/skip 批次 = 一个 `applySketchEdit` = 一个
  EditTxn = 一个用户可见 undo 组；relation、生成实体、顶点、约束（含复制
  尺寸）全部或零。
- undo 标准 `BriefcaseTxns`；redo 可能因 `retiredUndo` 分配新 ID，下游旧引用
  fail-closed；不得假装 ID 不变。
- push/autosave 边界沿用 C3：跨 push undo 仍不承诺（X-15）；relation 不新增
  第二 undo 状态机。
- 预览/失败不得产生 revision/journal/idMap；测试必须断言 head 不变。

---

## 6. 失败、退化与越界（fail-closed）

| 场景 | 行为 | 稳定码（优先复用/草案） |
|---|---|---|
| seed 不存在/tombstoned/错草图 | 整批拒绝，零写 | `sketch/relation-seed-missing` / `sketch/missing-binding` |
| seed kind 不支持（ellipse/bezier/text/image/…） | 拒绝，不猜几何 | `sketch/relation-seed-unsupported` / `sketch/entity-kind-unsupported` |
| nested relation / relation cycle | Phase 1 显式拒绝 | `sketch/relation-cycle` / `sketch/relation-seed-unsupported` |
| 空 seed/重复 seed/seed 与 axis 冲突 | 拒绝 | `sketch/relation-invalid` |
| 镜像线退化/非 line（Phase 1）/共线 | 拒绝 | `sketch/relation-invalid` / `sketch/unsupported-binding` |
| 外部 plane/face/edge 未接线 | 稳定拒收，不静默投影 | `sketch/entity-kind-unsupported` 或草案 external unsupported |
| count/spacing/angle/width/scale 非法或超限 | 拒绝，不截断 | `sketch/relation-invalid` / `sketch/relation-limit` |
| 生成几何退化/自交/零面积 cap/宽度容不下 | relation 失败，整批回退 | 既有 profile 码 / `sketch/relation-regeneration-failed` |
| 展开/复制约束失败 | 整 relation 回退，不留半套 | `sketch/relation-regeneration-failed` |
| 直接编辑/删除 relation-owned 实体/约束 | 拒绝；引导编辑 relation | `sketch/relation-owned-edit` |
| 删除被 relation 引用的 seed/axis/center | 拒绝；要求先删 relation | `sketch/entity-in-use` |
| skipped/越界实例被下游引用 | 引用失效，不自动改指 | `sketch/relation-skipped-reference` / region 码 |
| solver/output 不可用 | 不产生半成品 | `sketch/solver-unavailable` / `sketch/output-unavailable` |
| 资源超限/取消 | 零写、可重试 | `sketch/relation-limit` / 取消码（待定） |
| relation flag off | 稳定拒绝，零写 | `sketch/relation-disabled` |

> 失败分支不得携带 revision/idMap；必须带 `opIndex/opId/path`；不得用空
> relation、静默独立副本或“假成功”掩盖。

---

## 7. 迁移 / 兼容 / 回滚（X-30 边界）

### 7.1 v1 只读

- `paramsVersion` 缺省/1 的 v1 草图继续走 `legacySolvedSnapshot` 只读；v1
  Slot/Mirror/Pattern/Transform 的独立几何副本原样保留，**不自动转 relation**。
- 当前 C4 分类：Slot（含 `slotWidth/slotMode`）、Mirror 为 **recreate-only**；
  Pattern/Transform 若实体/约束可映射，只迁移几何，报告必须明确“relation
  语义从未持久化，迁移后不可参数化编辑”；若 Owner 要求关系可编辑才算迁移，
  则同样 recreate-only。见 `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`。
- X-30（recreate-only）不变；本 ADR 不重开、不做 in-place repair。

### 7.2 新写

- 只有新写 v2 且 relation flag 开启时，才允许 `createRelation`/`editRelations`/
  `origin:"relation"`；旧文档未迁移时不得偷偷补 relation。
- 同一草图不得同时存在“v2 relation”和“v1 独立副本 + v1 `mirror`/
  `slotWidth`”作为同一语义的双事实；v1 副本只读，新写入只走 relation。
- 旧客户端读到 `editRelations`/`origin:"relation"`/新 op 必须 fail-closed；
  不允许忽略未知字段后继续编辑（会产生孤儿/漂移）。

### 7.3 回滚

- **关闭 flag**：relation 入口/op 稳定拒绝（`sketch/relation-disabled`），
  relation 行保留只读；不把生成实体降级为普通用户实体（会造成双事实），不
  展开为独立副本，不删除旧 v1 副本，不做 schema downgrade。
- **旧 backend 不能读新数据**：`editRelations`/`origin:"relation"` 会被严格
  parser 拒绝；回滚到旧 backend 前必须保留新读者或从备份恢复；不得用“strip
  字段”让旧 backend 继续写（会丢关系/产生漂移）。
- **演练**：关闭开关 → 冷开 → 只读/稳定诊断 → 再开启 → regeneration 一致；
  保留 manifest/designHash/journal 证据；失败不得假成功。

### 7.4 审计/权限

- relation op 复用 `applySketchEdit` 的写租约/ACL/PEP；CommandJournal 记录
  actor/时间/op payload；日志不含私有路径/密钥；用户归因进入 changeset/
  journal。

---

## 8. 分批切片与实现计划（提案；未批准不得开工）

> 顺序遵循“可复用/风险低 → 新 kind/能力门 → 迁移/启用准备”。每片默认 off；
> 未满足证据/CCB 不进入下一片；不得以“schema 已存在”宣称产品可用。

| 片 | 内容 | 依赖 | 退出条件（Draft） |
|---|---|---|---|
| **S0 契约骨架** | shared `editRelations`/`origin:"relation"`/parser/账本不变量/designHash；RPC op 草案；solver IR 活跃集过滤；shared expansion 纯函数与 golden；backend materializer/persistence（默认 off） | C2 v2 写/读；ADR 批准；CCB 立案；C1 证据门（accepted/blocked-evidence） | 契约测试、旧 fixture 拒绝、designHash/canonical、零写；无产品入口 |
| **S1 Mirror** | 草图线 axis；line/point/circle/arc（conic 按 C13 门）；反射/退化/复制内部约束；账本；编辑/删除；预览/undo；UI v2 分支 | S0；SK-E07 accepted/blocked-evidence；C2 工具/选择/装饰件 | E0–E5；真栈 create/edit/delete/undo/redo/cold；坐标/面积 oracle；failing zero-write |
| **S2 Linear/Circular Pattern** | 方向/间距/count/second/centered/open/angle/reverse；skip；count 缩小/恢复；>10 预览；`Edit pattern`；复制内部约束/尺寸 | S0；S1 经验；SK-E08 accepted/blocked-evidence；solver/输出门 | E0–E6；skip/count 账本；>10 预览；volume/area oracle；一 undo；冷开 |
| **S3 Slot** | `kind:"slot"`；centerlineGroups/width/widthMode/cap/ring；生成边界实体/约束；width 编辑；多链/多槽 | S2；SK-C21 accepted/blocked-evidence；conic/rho 类几何能力（任务文本 “R20” 按 rho 类解释）；v2 solver/output/Region 对生成边界支持；width 维度绑定决策 | E0–E6；宽度/端帽/链/环 oracle；Region/下游；失败零写；能力账本校正 |
| **S4 Transform（条件后置）** | 一次性 `transformEntities`；平移/旋转/缩放/基点；0/180、90/270 H/V、有向尺寸/构造几何按 SK-E09；无 relation | S0/S2；SK-E09 accepted/blocked-evidence；约束转换规则定案 | E0–E5；位置/面积 oracle；约束转换；失败零写；若 live 证明持久关系则另立 ADR |
| **S5 迁移/回滚/启用准备（非本 ADR 授权）** | C4 报告/重建指引；X-30；flag/能力/配对发布准备；回滚演练；旧客户端 fixture | S1–S4 按获批范围；CCB/Release；C4 | 迁移报告分类正确；回滚演练；verify-stack；无 double truth；不改变 Gate |

**跨片原则**：

- S0 的“契约/纯函数/测试”也必须先满足本 ADR 批准与 C1 证据门
  （accepted/blocked-evidence）；不得以“只是 schema/纯函数”绕过 AIRR C1/C5。
  在 Owner 明确授权且不进入 shared 合约/产品路径的前提下，可做非产品原型/
  研究；原型不得被当作实现授权或证据。
- 任何 relation kind 的产品入口必须等对应 W0-A 行 accepted 或显式
  blocked-evidence。
- S1/S2 可复用 v1 数学与 fixture，但必须用 v2 类型/ID/批次重写；不得把 v1
  `sketch-pattern.ts` 直接接到 v2（数字 ID/内联点/wholesale write 不兼容）。
- S3 依赖 conic/rho 类能力：任务文本中的 “R20” 在仓内文档没有对应编号；
  本 ADR 按 “rho/conic 类几何能力（含 conic kind/rho 尺寸/开放 wire）” 理解。
  若它指其他能力/编号，批准前请 Owner/ARB 更正。Slot 仍是 **relation kind**，
  不是 entity kind（Owner D-R1）。
- S4 的 `transform` relation kind 只有在 SK-E09 live 证明 Onshape 有持久可编辑
  关系后才进入 union；否则保持一次性 op，避免无证据的关系化。

---

## 9. 测试与证据计划（E0–E6）

### 9.1 shared 契约（E0）

- parser：`editRelations` unknown-key/缺省/空数组；`origin:"relation"`；重复
  relationId/instanceKey/entity/vertex/constraint ID；账本互斥/孤儿/跨 relation；
  seed 为 relation-owned；nested/cycle；NaN/Inf/负数/超限；canonical JSON 与
  designHash 稳定；旧 v2 parser 风格对新字段 fail-closed（夹具）。
- RPC：新 op 的 `opId`/`draftKey` 唯一性；seed 只接受稳定 ID；`idMap.kind`
  扩展；失败分支不带 revision/idMap；未知 op/字段零写。
- expansion golden：平移/旋转/反射/端帽/步长/反向/第二方向/极角；同输入
  byte-identical（确定性）；web 与 backend 用同一 shared 函数（跨运行时
  golden 对比）。

### 9.2 私有 backend（E1，类别级）

- StandaloneDb/设计持久化：createRelation → design JSON/designHash/revision/
  journal 投影；update 参数/count/skip；delete tombstone；冷开重读；ID 稳定；
  count 缩小/恢复同 ID；skip 不复活；结构变化 tombstone。
- materializer：生成实体/顶点/约束的 ID/账本/parser 一致性；seed 保护；
  `entity-in-use`；`relation-owned-edit`；超限；失败零写（head/revision/
  idMap 不变）。
- solver IR：活跃集过滤；越界/skip 不进 IR；solver 结果与输出合并；under/
  over/failed 语义；不新增 solver kind。
- output/Region：活跃实例参与 profile；skip/越界排除；RegionId/signature；
  下游 RegionRef 失效；1.0.5 output 门。
- undo/redo：一 batch 一 undo；redo 后 ID 语义（retiredUndo）；push 边界不假
  承诺；journal 投影一致性。
- 私有全量回归按私有仓流程；公共仓不记录私有测试计数/路径。

### 9.3 web / 真栈（E2、E5）

- 单元/组件：toolId 分派；v2 relation 批次构建；gizmo 手柄/预览/取消；
  `Edit pattern` 路由；Delete→skip；选择权威；装饰件零写；错误码/文案。
- 隔离真栈 e2e（workers=1，真实栈）：
  - seed 创建 → Mirror → 校验实体/实例/坐标/面积；改 seed → regeneration；
    undo/redo → 冷开；
  - Pattern count 3/4/10/11、spacing/angle/open/second/centered；skip；
    count 缩小/恢复；>10 预览；`Edit pattern`；
  - Slot（S3）线/弧/链/环/多槽；width 编辑；Region/下游；
  - Transform（S4）移动/旋转/缩放；0/180、90/270；有向尺寸/构造；
  - 失败注入：缺 seed/axis/非法 count/退化/嵌套/超限/断网/服务拒绝 → 零写、
    head 不变、无 idMap、可恢复。
- 一次 undo 断言：relation + 生成实体 + 约束/尺寸一起退；redo 一起回（ID 允许
  按 retiredUndo 变化并 fail-closed）。冷开不依赖 solved cache。
- 真栈 e2e 不得以 jsdom-only 替代；测试期间不改 `src/**`（Vite HMR）。

### 9.4 Onshape live（E3）

- `SK-E07/E08/E09/SK-C21` 按 W0-A OS-UI/OS-BEH/OS-ERR/OS-GEO 采集；
  第二人复核 `accepted` 或 Owner 显式 `blocked-evidence`；C1 豁免不覆盖
  SK-E07/E08/E09/SK-C21。
- 重点采集：关系是否持久/可编辑（Mirror/Transform）、seed 拖动/约束联动、
  删除实例/改 count 恢复规则、复制约束/尺寸、外部 plane/face/edge、cap/宽度
  /多链/环、>10 预览、错误文案/undo。未采项在能力账本保持 `not-collected`。
- 不把 Help 摘要/FreeCAD/v1 实现当规范；不宣称 1:1。

### 9.5 几何/位置/体积 oracle（E4）

- 2D 面积/bbox：Mirror 圆（中心 (10,0), r=5 → (-10,0)；bbox/面积）；linear
  3×10×10 间距 20 → 面积 300；circular 4×r=5 → 100π；slot 线长 40/宽 10 →
  400+25π（round cap；flat/miter 按 live）；transform 10×10 旋转 90° 面积不变、
  scale 2 → 400。
- 3D 体积：闭轮廓 extrude → N × 单体体积（与 `V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE`
  的 π·10²·5 mm³ 同类精确 oracle）；skip/count 后按活跃数变化。
- 容差按 `docs/parity/STATUS-DEFINITIONS.md`；不得用渲染公差；输出须给出
  数值/公式/容差/运行环境。
- Region oracle：Region 数/洞/面积/signature；skip 后 region missing；
  relation 参数变化后 designHash/pin 行为。

### 9.6 失败/undo/冷开/回滚（E5）

- 失败零写：revision/designHash/journalSeq/idMap 全不变；无半套实体/约束；
  seed 保护；错误定位。
- undo/redo：一次操作组；redo ID 语义；push 边界（X-15）不假承诺。
- 冷开：持久化 JSON/parser/账本/输出重建一致；不依赖内存 draft/idMap。
- 回滚：flag off → 拒绝写、数据只读、冷开稳定；再开启 → regeneration 一致；
  不把 relation 展开为副本；无 schema downgrade。
- 跨 scope/权限：越权/错草图/错 document → 拒绝，不跨 scope 生成。

### 9.7 性能（E6）

- 1k 实体/5k 约束；pattern count 100、双方向 10×10（≤1000）；slot 多链；
  transform 大选区；预览 >10 截断；p50/p95/内存/取消；数值待 Owner。
- 展开/账本/输出查找 O(1)/O(log n) 级别；不得因 relation 扫描引入 O(n²)；
  大数组取消应可恢复、零写。

### 9.8 证据门矩阵

| 门 | 内容 | 当前状态 |
|---|---|---|
| `SK-E07` Mirror | OS-UI/OS-BEH/OS-ERR/OS-GEO：预选/后选、镜像线类型、编辑、失败、undo | `not-collected` |
| `SK-E08` Linear/Circular | count/spacing/angle/open/second、删除留空、改 count、>10、Edit pattern、复制规则、undo | `not-collected` |
| `SK-E09` Transform | move/rotate/scale、基点/轴、0/180、90/270、有向尺寸/构造、undo | `not-collected` |
| `SK-C21` Slot | 多模式/选择序列/默认宽度/尺寸/端帽/多链/逐条/退化/编辑 | `not-collected` |
| E0 | 严格 parser/unknown-key/origin/旧 fixture/双读/ID 不复用/账本 | 无实现 |
| E1 | 单元/StandaloneDb：参数/实例/skip/regeneration/复制 | 无 |
| E2 | 真栈 e2e：create/edit/delete/count/skip/Edit/冷开 | 无 |
| E3 | Onshape live 逐项 1:1 | 未 accepted |
| E4 | 几何/关系 oracle：坐标/bbox/面积/体积/Region | 无 |
| E5 | 失败零写、一 undo、redo、cold、跨 scope、回滚 | 无 |
| E6 | 1k/5k、pattern 100/1000、p50/p95 | 待 Owner |

> **没有 accepted/blocked-evidence 不得标 `F`；ADR 批准不等于证据通过。**

---

## 10. CCB / ARB / AIRR 门与裁决点

### 10.1 AIRR 条件（C1–C6）

`AIRR-P1A-S4-EDIT-2026-12-08` 为 **Approved (conditional) / Pending conditions**
（Owner 2026-12-08），本 ADR 不改变它：

- **C1 W0 证据**：`SK-E07/E08/E09` 必须 accepted（第二人复核）或显式
  blocked-evidence；C1 豁免仅覆盖 SK-C13/C20/K10/K14/K15，**不覆盖本 ADR**。
- **C2 字体/字形许可**：对 relation 不适用（Text seed 不接）；若未来 Text seed，
  先过 Text provider ADR/Legal。
- **C3 G2/G3 能力门**：relation 不改变 S3；Curvature/Flow 等不得随 relation
  偷跑；G2/G3 仍 gated。
- **C4 内核/许可**：Slot/Pattern/Mirror 的 2D 几何不引入新内核能力；若偏移/
  布尔被委托给 native/kernel，保持 blocked-license 门。
- **C5 实现级 ADR**：本 ADR 是其所需 ADR 之一；**批准前不得写产品代码**；
  Slot width binding/Transform 若另立 schema 仍需 ADR。
- **C6 启用/发布**：默认 off；产品启用需 CCB/release owner + 配对
  shared → backend → web；当前不发布、不改 Gate/Stage/能力账本。

### 10.2 CCB 需裁决（提案）

| # | 裁决点 | 选项 | 建议 |
|---|---|---|---|
| CCB-1 | 版本列车 | 并入未发布 1.90.0 / bump 1.91.0 | 若 1.90.0 未发布则并入；否则 bump |
| CCB-2 | `editRelations`/`origin:"relation"`/账本不变量 | 批准/修改 | 批准 schema 方向，具体键名/上限可再修 |
| CCB-3 | relation op 集 + `idMap.kind` + 上限 | 批准/缩小 | 批准 create/update/delete/skip + relation idMap；`transformEntities` 单列 |
| CCB-4 | Naming kind `sketchRelation`（私有 schema） | 新增 / 复用 | 新增；实例键不铸造 |
| CCB-5 | 新失败码/文案 | 批准集 | 只批准可测试、可本地化、无歧义码 |
| CCB-6 | freeze/bundle/配对发布 | 同 PR / 分批 | 同 PR 更新；shared→backend→web 同批 |
| CCB-7 | RegionRef 旧 pin 在 relation 参数变化后的重解析 | 自动/显式/失败 | 显式重选或 fail-closed；禁止静默 retarget |
| CCB-8 | relation flag 名称/默认值 | `SKETCH_V2_RELATIONS` + web flag | 默认 off；非法值 fail-closed |

### 10.3 ARB 需裁决（提案）

| # | 裁决点 | 建议 |
|---|---|---|
| ARB-1 | 数据形态：design relation + 物化生成实体 | 同意（否则需另开数据形态 ADR） |
| ARB-2 | 身份：relationId StableId + instanceKey 逻辑键（I1）；或一等领域实例 ID（I2） | I1；I2 仅在跨域实例引用出现时 |
| ARB-3 | 求解语义：展开而非 solver 关系；seed 拖动传播是否 post-solve/新 solver kind | 先展开；SK-E08 后裁决 |
| ARB-4 | Transform：一次性 op vs relation | 一次性；SK-E09 证明持久关系再扩 |
| ARB-5 | Slot width：relation 参数 vs dimension subfamily | 首批 relation 参数；SK-C21 后决定是否加 binding |
| ARB-6 | 复制规则：约束/尺寸/构造/外部引用 | 仅 seed 内部约束/尺寸；外部/文本/图像不复制 |
| ARB-7 | 迁移/回滚：Slot/Mirror recreate-only；Pattern/Transform 几何级标注 | 同意；不自动转换、不 downgrade |
| ARB-8 | 限制/性能/预览 >10 | 先用 v1 2..100/1000 上限与 10 预览；数值待 Owner |

### 10.4 本 ADR 批准条件（未满足前保持 Draft）

1. Owner/ARB 明确采纳本 ADR 或其修订；与 2026-12-08 Draft 的替代关系有书面
   记录。
2. `SK-E07/E08/E09` 与 `SK-C21` 达到 accepted 或显式 blocked-evidence；
   未 accepted 不得标 `F`。
3. 数据形态/身份/账本/skip/count 语义定案（含 I1/I2、tombstone、redo ID）。
4. 求解语义定案（展开/IR 过滤/是否 Mirror symmetric/seed 传播）；
   solver-neutral 不破约。
5. 复制规则与 Slot width 表达定案；Text/Image/外部引用不偷跑。
6. RPC/CCB 版本列车/上限/失败码/freeze/bundle/旧客户端夹具。
7. 迁移/回滚/flag/冷开/失败零写测试计划与演练。
8. 许可/内核影响确认为 2D、无新 blocked 能力。

---

## 11. 许可 / 内核 / 安全影响

- **内核**：Mirror/Pattern/Transform 是 2D 线性代数/反射/刚体变换；Slot 是
  2D 曲线偏移/端帽/切点构造。Phase 1 不调用 ACIS/TrueForm/STEP/healing/
  imodel-native；若未来某构造需要内核能力，必须按 P0-09 走能力门与
  fail-closed，不得先接后补。
- **求解器**：不新增 libslvs/绳墨 constraint kind；relation 展开在 solver
  之外；solver-neutral 契约不变。libslvs 仍仅纯 SaaS 姿态；不得 on-prem
  打包。Mirror 的 `symmetric` 是 v2 既有约束，不是新 solver 能力。
- **许可**：无新第三方依赖/资产/字体；Onshape 帮助文本只做行为整理，不复制
  资产；不引入 GPL/未授权代码。
- **安全/隐私**：写路径复用租约/ACL/PEP/审计；日志不含私有路径/密钥/客户
  数据；公共仓不写私有绝对路径/native 证据；relation 参数不得注入脚本/
  表达式（Phase 1 无表达式）。
- **权限**：relation 创建/编辑/删除与草图写同权；无新服务账号直通。

---

## 12. 风险与备选

| 风险 | 影响 | 缓解 |
|---|---|---|
| relation 与物化实体双事实漂移 | 输出/下游错误 | 账本唯一权威、parser 互斥/孤儿校验、直接编辑 fail-closed、同一事务展开 |
| solver 移动 seed 不传播 | 观感与 Onshape 不一致 | SK-E08 live 裁决；post-solve projection 或新 solver 能力另 ADR |
| RegionRef designHash pin 使下游频繁 stale | 用户体验/下游失败 | 显式重解析流程/CCB-7；不静默 retarget |
| redo 分配新 ID | 下游引用失效 | 诚实诊断；`retiredUndo` 语义；不假 ID 稳定 |
| count/skip 语义与 Onshape 不同 | 1:1 失败 | SK-E08 live accepted 前不标 F；可配置/修订 |
| Slot 依赖 conic/rho/多链未就绪 | 切片延迟/假 full | 分片门控；SK-C21；能力账本保持 gated |
| Transform 关系化过度设计 | 复杂度/无收益 | 一次性 op；SK-E09 证据再扩 |
| 旧 backend 回滚不可读新数据 | 运维风险 | 保留新读者/备份；不 strip/downgrade；演练 |
| 性能/大阵列 | 卡顿/超时 | 上限、预览 10、取消、p50/p95、O(n log n) |
| 两份 Draft 冲突 | 实现歧义 | 明确修订关系；批准时合并/废止旧文；不得选择性引用 |

**备选**：

- relation-only/读时派生（拒绝：读路径分配/Region 不稳定）。
- feature params（拒绝：第二写路径/草图域外）。
- 独立副本（拒绝：Owner D-R3）。
- 只用 solver 约束表达 pattern（拒绝：无 solver kind/不可行）。
- Transform 强制 relation（拒绝：无 live 证据）。

---

## 13. 开放问题

1. **实例身份 I1 vs I2**：`instanceKey` 逻辑键是否满足 Owner “稳定实例 ID”；
   是否需要 `SketchRelationInstanceId`（Naming/PersistentRef 扩展）？
2. **seed 拖动/求解传播**：Onshape 是否让实例跟随被求解器拖动的 seed；是否
   允许对实例加约束/尺寸；需要 SK-E08 live。
3. **count 缩小/恢复**：恢复是否复用 ID（本提案是）；Onshape 是否同样。
4. **skip/删除实例**：镜像/槽是否也有“删除单个实例”；重复 skip 的幂等语义。
5. **复制规则**：哪些约束/尺寸/构造/文本/图像/外部引用被复制；驱动/从动尺寸
   如何处理。
6. **Mirror 外部 plane/face/edge**：投影/方向/失败；external refs 写支持
   （B-15-11）时点。
7. **Transform 是否持久关系**：SK-E09；若否，一次性 op 的约束转换精确规则。
8. **Slot width 表达**：relation 参数 vs 新 dimension subfamily/role binding；
   约束管理器是否显示；多槽是否共享尺寸。
9. **Slot 依赖**：任务文本 “R20” 的准确含义；conic 中线/闭合环/分支/树/
   cap 模式的 live 语义。
10. **nested relation**：pattern of pattern/mirror 是否支持；何时开。
11. **RegionRef 重解析**：relation 参数变化后下游特征如何重 pin；设计哈希
    pin 的 UX。
12. **idMap/上限**：生成实体 ID 是否需要在 idMap；批次/关系上限数值。
13. **性能**：1k/5k、100/1000 阵列的 p50/p95/内存/取消阈值。
14. **旧客户端/回滚**：旧 backend 读到 relation 数据的只读/恢复策略；
    release notes/X-30 文案。
15. **能力账本**：`sketchSlot` 伪 full 的校正时点；relation 能力行如何登记
    （不得用一行概括）。

---

## 14. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称 Onshape 1:1；Help 摘要不是 live 证据，`SK-E07/E08/E09/SK-C21`
  仍 `not-collected`，`accepted=0`。
- 不宣称 Mirror/Pattern/Slot/Transform 完成；当前 v1 仍是独立几何副本/一次
  性变换，v2 `SketchDefinitionV2` 无 `editRelations`、`SKETCH_ENTITY_ORIGINS`
  无 `"relation"`、RPC 无 relation op。
- 不宣称 Slot full；`sketchSlot: 'full'` 是既有伪口径，需校正/证据。
- 不宣称 solver/输出/Region 已支持 relation；不宣称 G2/G3、ACIS/TrueForm/
  STEP/healing/libslvs 有任何变化。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。

---

## 15. 参考（相对路径）

**架构/规则**

- `CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`
- `docs/architecture/AIRR-TEMPLATE.md`、`INTERFACE-FREEZE-MATRIX.md`、
  `CANONICAL-SOURCES.md`、`EXCEPTIONS.md`（X-30）、`CONTRACT-CHANGE-BOARD.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`（前版）
- `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md`
- `docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`
- `docs/architecture/V2-PROGRESS-CHECKPOINT-2026-12-09.md`
- `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
- `docs/architecture/V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE-2026-12-09.md`（体积 oracle 先例）
- `docs/architecture/C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md`（删除/级联）
- `docs/architecture/W16-V2-SKETCH-EDIT-ENTRY-EVIDENCE-2026-12-09.md`（v2 编辑入口）
- `docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md`
  （feature 级，非草图 relation）
- `docs/architecture/C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`（CCB 实践参考）

**证据/能力**

- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
- `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`
- `docs/parity/STATUS-DEFINITIONS.md`
- `docs/parity/CAPABILITY-LEDGER.md`
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`
- `docs/research/onshape-help-analysis/data/topics.json`

**代码（公共仓）**

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/identity.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
- `luban-cad/packages/shared/src/modeling/naming-service.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-pattern.ts`
- `luban-cad/apps/web/src/modules/part-studio/components/SketchPatternGizmo.tsx`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-pattern-session.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchMirrorTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-mirror-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchSlotTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-slot-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-write-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-readsurface.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-display.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-pick.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-selection.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/selection-authority.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`

**私有（公共仓只作类别级引用）**

- 私有 modeling-server 的 v2 草图 ordered 编辑批次/materializer、设计持久化、
  solver port、output producer、v1 草图求解器（`mirror`/`slotWidth` 方程）与
  v1 feature 级 pattern/mirror（只读参考；不得复制源码/路径/证据到公共仓）。
