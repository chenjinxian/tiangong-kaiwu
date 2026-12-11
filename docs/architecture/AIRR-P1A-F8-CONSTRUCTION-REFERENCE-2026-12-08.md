# AIRR — P1-A F-8 构造 / 参考几何特征族（Plane / Helix / Mate Connector）

- 标题：P1-A F-8 构造/参考几何（Plane 8 类型、Helix 3 类型、Mate Connector
  的参考系、消费、显示与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-8；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-8-01` Plane、`F-8-02` Helix、`F-8-03` Mate Connector；矩阵
  phase 均为 **P1A**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除 Helix 曲线能力暴露）
- 是否需要 ADR：**是（Plane/Helix/MC 的 FeatureType/引用实体、持久身份、
  Helix 曲线内核、MC owner/attachment、RPC/schema）**。ADR-MAP-01/07/08 已冻结
  身份/参数方向；本 AIRR 只评审 **F-8 实现就绪性**；新类型/schema 必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 验收必须包含 Onshape live（W0-B F-8-01..03）与
> 几何/参考系 oracle；FreeCAD Datum plane/Part Helix 仅实现参考（无 MC、无
> Onshape 8 类型 Plane/3 类型 Helix 的 1:1 语义）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm 等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-8 是所有草图/特征/装配的参考基础；当前产品面：

- Plane 仅 cPlane 基准面/偏移 partial；无 Plane point/Line angle/Point normal/
  Three point/Mid plane/Curve point/Tangent/Flip normal；
- Helix 无完整实现（M）；无 Cylinder/Cone/Axis/Circle、Turns/Pitch/Turns and
  pitch、Height/End point、Computed revolutions/Rounding、Start/End radius；
- Mate Connector gated；无 On entity/Between entities、推理点、Realign、
  Move/Rotate、Flip/Reorient、Owner/Attachment、可见性、复用；
- 参考几何的持久身份/消费（草图/特征/pattern/derived）未闭合（S1）；
- 能力账本 3 行 partial/M/gated；无 full；
- FreeCAD Datum plane/Part Helix 只覆盖部分参考几何；无 Mate Connector。

**目标**：把 F-8 三工具推进为 P1-A 可验收能力：

1. **Plane**：Offset、Plane point、Line angle、Point normal、Three point、
   Mid plane、Curve point、Tangent；基础实体 Plane/Point/Line；Flip normal；
   类型记忆；右键 Size to Part Studio/Section view；隐藏/显示；
2. **Helix**：Cylinder/Cone、Axis、Circle；Input type Turns/Pitch/Turns and
   pitch；方向；Start angle/Start point；Show start/end profiles；Height/End
   point；Computed revolutions/向下取整/Flip rounding；Target revolutions/pitch；
   Clockwise/Counterclockwise；Start/End radius；不消耗创建零件；
3. **Mate Connector**：On entity/Between entities；推理点（质心/中点/角点/锥面
   虚交点/孔槽质心/圆柱轴/曲线端/切点/顶点法向）；Primary/Secondary axis；
   Realign；Move X/Y/Z + Rotate；Flip primary/Reorient secondary；Owner/
   Attachment；显隐/快捷键；Part Studio 复用；
4. **1:1**：UI 字段/默认/禁用/选择/预览/失败/树/显隐；
5. **证据**：W0-B live、参考系/几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| U1 | Plane：Offset/Plane point/Line angle/Point normal；基础实体 Plane/Point/Line；Flip normal；1:1 | E0/E1/E2/E3/E4/E5 |
| U2 | Plane：Three point/Mid plane/Curve point/Tangent；类型记忆；Size/Section/显隐；1:1 | E0/E1/E2/E3/E4/E5 |
| U3 | Helix：Cylinder/Cone/Axis/Circle × Turns/Pitch/Turns and pitch × Start/End/Computed/Rounding/Clockwise/Radii；不消耗；1:1 | E0/E1/E2/E3/E4/E5 |
| U4 | Mate Connector：On/Between、推理点、Realign、Move/Rotate、Flip/Reorient、Owner/Attachment、显隐/复用；1:1 | E0/E1/E2/E3/E4/E5 |
| U5 | UI 1:1：字段/默认/单位/禁用/选择/操纵器/失败/树/显隐/快捷键 | E2/E3 |
| U6 | 消费：草图/特征/pattern/derived 引用 Plane/MC；持久身份/冷开/迁移 | E0/E1/E2/E5 |
| U7 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| U8 | 参考系/几何 oracle：plane origin/normal；helix 曲线/端点/bbox/圈数；MC frame；容差按 STATUS-DEFINITIONS | E4 |
| U9 | Onshape live：W0-B F-8-01..03 字段/默认/禁用/选择/预览/失败/树 | E3 |
| U10 | 200/1000 特征、大参考几何/消费性能；不阻塞事件循环 | E6（数值待批） |

**F-8 边界**：本 AIRR 覆盖 Part Studio 的 Plane/Helix/Mate Connector 定义与
Part Studio 内消费；Assembly 内 MC 插入/配合（mate）归装配域，不在此实现；
Derived 的 MC 带入归 F-9-01；Pattern 的 MC 复用归 F-5；Plane/Helix/MC 是参考/
曲线对象，不产生实体 BRep（Helix 为曲线；MC 非几何）。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-8-01..03` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Plane | 8 类型入口/字段/默认/基础实体/Flip normal/类型记忆/操纵器/Size to Part Studio/Section view/显隐/失败 |
| Helix | 3 类型/Input type/方向/Start angle/point/Show profiles/Height/End point/Computed revolutions/Rounding/Target/CW-CCW/Start-End radius/不消耗/失败 |
| Mate Connector | On/Between/推理点/Shift 锁定/Primary-Secondary axis/Realign/Move/Rotate/Flip/Reorient/Owner/Attachment/显隐/快捷键/复用/失败 |

> FreeCAD Datum plane（attachment modes）与 Part Helix（primitive）只作算法/
> 交互参考；FreeCAD 无 Mate Connector、无 Onshape 8 类型 Plane/3 类型 Helix
> 语义；不得把 FreeCAD 的默认/禁用/错误当规范。

### 1.4 非目标

- 不实现 F-2/F-3/F-4/F-5/F-7/F-9/F-10；不实现装配 mate/配合。
- 不把 MC 做成几何实体或第二个坐标系权威；不绕过 S1 身份。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-8 参数/契约 | Plane partial；Helix/MC 无/partial | `packages/shared/src/rpc/` | 复用/扩展（新类型 ADR） |
| luban-cad/packages/shared | 身份/引用 | TopologyRef/IDs（S1） | `packages/shared/src/` | 依赖 S1；不另立 |
| 私有 modeling-server | F-8 evaluator | Plane partial；Helix 无；MC 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 曲线/数学 | Helix 曲线/坐标变换 | 仓外私有 | 复用/新增；Helix 内核另立 |
| luban-cad/apps/web | F-8 UI | Plane partial；Helix/MC gated | `apps/web/src/modules/part-studio/` | 扩展：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 平面/曲线/坐标 triad/操纵器 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/显示 | `BriefcaseTxns`、iTwin WebGL | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（Helix 曲线可能） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD PartDesign/Part | 算法参考 | Datum plane/Part Helix | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-8-01..03 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Plane | 现有 cPlane/offset partial | 中 | **扩展 8 类型** | 补 Plane point/Line angle/Point normal/Three point/Mid/Curve/Tangent/Flip | MIT/自研 |
| Helix | 无/M | 低 | **新建（曲线内核/ADR）** | 3 类型/Input/End/Rounding/Radii；FreeCAD 仅参考 | MIT/自研 |
| Mate Connector | 无/gated | 低 | **新建（身份/owner/ADR）** | On/Between/推理/Realign/Move/Owner | MIT/自研 |
| 参考系显示 | viewer/iTwin | 高 | **复用** | triad/平面/曲线显示；不新建渲染器 | MIT |
| 身份/消费 | S1 | 中 | **消费** | 持久引用/迁移 | MIT |
| 参考实现 | FreeCAD | 中（算法） | **仅参考** | Datum/Helix primitive；无 MC | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Plane | 8 类型：Offset/Plane point/Line angle/Point normal/Three point/Mid plane/Curve point/Tangent；Flip normal/类型记忆 | 平面/面/MC/点/线/轴/曲线/圆柱面 | 参考缺失/退化/平行面/失败 |
| Helix | Cylinder-Cone/Axis/Circle；Turns/Pitch/Turns and pitch；Start angle/point；Height/End point；Computed rounding；Target；CW/CCW；Start/End radius | 圆柱/锥面/轴/边/MC/圆/弧 | 零高度/参考无效/失败；不消耗 |
| Mate Connector | On entity/Between entities；推理点；Primary/Secondary；Realign；Move X-Y-Z/Rotate；Flip/Reorient；Owner/Attachment；显隐 | 面/边/点/曲线/MC/Origin | 无推理点/owner 无效/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F8-01 | Plane 前 4 类型 + 基础实体/Flip/类型记忆 | S1/S5/S7 | U1/U9 |
| F8-02 | Plane 后 4 类型 + Size/Section/显隐 | S1/S5/S7 | U2/U9 |
| F8-03 | Helix：3 类型/Input/End/Rounding/Radii/不消耗 | S1/S5/S7/曲线内核 | U3/U9 |
| F8-04 | Mate Connector：On/Between/推理/Realign/Move/Owner/显隐 | S1/S5/S7 | U4/U9 |
| F8-05 | UI 1:1/操纵器/快捷键/树/显隐 | S7 | U5 |
| F8-06 | 消费/身份/冷开/迁移 | S1/S2 | U6 |
| F8-07 | 失败/undo/性能 | S2/S8 | U7/U10 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-8 参数/类型/引用；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Plane/Helix/MC UI/操纵器/显隐/树 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 平面/曲线/triad/操纵器/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Helix 曲线（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-8 evaluator/参数/引用/writeback | params v2；类型/引用 schema；ADR | 无 native（除曲线） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 Plane 参数兼容；Helix/MC 新类型 gated；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；Plane/Helix/MC 参数是事实；显示是派生；
  MC 是参考坐标系（非几何实体）；引用必须持久（S1）。
- **schema/迁移**：F-8 新类型（若批准）需 manifest/schema/ADR；plane 8 类型/
  helix 3 类型/MC owner-attachment 字段；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组按 S2-06；
  MC 的 owner/attachment 变更不得静默破坏下游引用。
- **许可/安全**：Helix 曲线内核/许可待 ADR（若用 native）；不得假成功/静默
  fallback；日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-8 preview/commit/rebuild、大参考几何/消费/200/1000；p50/p95/内存/取消；
  数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；平面法向/尺寸/显隐；Helix
  start/end profiles；MC triad；无视觉基线变更前先采 Onshape live。
- 参考几何显示/选择 O(1)/O(log n)；不阻塞事件循环；Section view 不写数据。

---

## 7. 测试证据

- **单元/契约**：F-8 参数/8 Plane/3 Helix/MC 推理/owner/引用/失败；旧参数兼容。
- **StandaloneDb**：Plane 8 类型；Helix 3 类型/Input/End/Rounding/Radii；MC On/
  Between/Realign/Owner；消费/冷开；失败零写；undo/redo；旧 fixture。
- **真栈 e2e**：每类型至少一条；W0-B 证据绑定；push/冷开；worker/native；
  参考系/几何 oracle（plane origin/normal、helix 端点/bbox、MC frame）。
- **Onshape live 1:1**：F-8-01..03 字段/默认/禁用/选择/操纵器/失败/显隐/树；E3。
- **失败注入**：参考缺失/退化/平行面/零高度/无推理点/owner 无效/内核失败；
  零写/fail-closed。
- **known-red/残余**：F-8 Plane 仅 offset；Helix 缺失；MC gated；消费身份未
  闭合；无 full。

---

## 8. 回滚与发布

- **回滚方式**：F-8 flags/旧参数路径；Helix/MC gated；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；引用/类型版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-8-01..03 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Plane/Helix/MC 新类型/引用、Helix 曲线内核、MC owner/attachment、
  RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Plane 8 类型的 live 默认/记忆/Flip normal/基础实体组合；Offset 的 MC XY/
   圆边等边界。
2. Helix Computed revolutions 的向下取整/Flip rounding、End point 同平面零高度、
   Start/End radius、不消耗语义。
3. MC 推理点算法/Shift 锁定；Primary/Secondary axis；Realign/Move/Rotate；
   Owner/Attachment；Part Studio 与 Assembly 显隐独立；Part pattern 带入。
4. 参考几何的 FeatureType/引用实体选择；S1 持久引用/迁移/冷开；Derived 带入 MC
   的边界（F-9-01）。
5. Plane/Helix 显示/选择/Section view 的 UI 1:1；200/1000 性能。
6. RPC bump/新类型/配对发布；W0-B 不可采集时 blocked-evidence。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-8 三工具完成；Helix/MC 未实现，Plane 仅 offset。
- 不宣称 FreeCAD Datum plane/Part Helix 是 Onshape 规范或有 MC。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
