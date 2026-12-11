# AIRR — P1-A S4 草图编辑子域（10 工具 / 参数化阵列·镜像·变换关系）

- 标题：P1-A S4 草图编辑（Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/
  Linear-Circular Pattern/Transform/Use 的 1:1 与参数化关系）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-E01..E10`（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（参数化阵列/镜像/变换关系 schema、实例身份/skip、
  约束/尺寸复制、RPC）**。ADR-MAP-05（草图域/求解器中立）、ADR-MAP-15
  （实现/迁移）已冻结方向；本 AIRR 只评审 **S4 编辑子域实现就绪性**；
  关系 schema/实例身份必须另有 ADR。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 10 工具验收必须包含 W0-A `SK-E01..E10`
> Onshape live 证据；FreeCAD Sketcher 编辑/移动仅实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。
> **Owner 2026-12-08（Batch 1）**：阵列/镜像/变换采用 **relation-owned +
> 稳定实例 ID + skip**；禁止独立几何副本。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`；实现级 schema 见
> `ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`（Draft）。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | Slot 作为新的**参数化 relation 类型**纳入本 AIRR 的关系 schema（与 mirror/linearPattern/circularPattern/transform 并列），不是 primitive、不是独立副本；宽度/多链/skip/实例 ID 由 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（Draft）定案。S4E-03 扩展。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | Text provider 归 S4-ENTITIES；Text 是否可阵列/镜像仍待 SK-C20 live 补齐，本 AIRR 不预设。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **核心适用** | 阵列/镜像/变换（及 slot relation）均为 relation-owned；生成实例 ID 稳定、删除记 skip 且不复用；改 count/参数可重建但不改变未变实例 ID；禁止独立几何副本；下游引用/Region 稳定。S4E-03..06/A6..A11 更新；关系再生失败零写。 |
| D-R4 auto-driven + 提示/回执 | **不适用** | 驱动/从动归 S4-DIMENSIONS；Transform 的 90/270 H/V 互换是约束转换，不是 driven 策略。 |
| D-R11 Intersection/Quadrant 新 kind | **不适用** | 约束 kind 归 S4-CONSTRAINTS；本 AIRR 仅消费 relation 内约束/尺寸复制规则。 |
| D-R12 G1 现在 / G2-G3 能力门 | **不适用** | 连续性能力门归 S3/S4-CONSTRAINTS；编辑工具不改变 G 级别。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 迁移/snapshot 归 S4-MIGRATION；v1 无 relation，旧独立副本保持只读，不自动升级为 relation。 |

**证据状态（2026-12-08）**：本 AIRR 的 SK-E01..E10 全部 `not-collected`
（reviewed=0 / not-collected=10）；全局 145 行为 `reviewed=5` /
`not-collected=140` / `accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：K error/undo、C13 invalid/high rho、C20 expression/exact font。
未 accepted 不得标 `F`；关系 schema/实例 ID/复制规则仍需 ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

草图编辑决定草图可修改性与参数化关系；当前产品面：

- 10 个编辑工具都有入口（U），但**阵列/镜像/变换是独立几何副本，不是参数化
  关系**（SK-E08 明确）；
- Trim/Extend/Split/Offset/Fillet/Chamfer 语义部分；Bezier 修剪/分割保留
  次数/控制点未闭合；
- Mirror 的镜像线类型/预选-后选/后续编辑关系不完整；
- Linear/Circular Pattern 的 count/spacing/angle/open/delete instance/Edit
  pattern/10 实例预览未闭合；
- Transform 的 move/rotate/scale/操纵器/吸附/约束转换（90/270 H/V）/有向尺寸/
  构造几何未闭合；
- Use/Project 外部投影/自动 Use 约束同文档部分；
- shared `SketchDefinitionV2` **无 pattern/mirror/transform relation kind**；
- 能力账本 10 行 U；无 full。

**目标**：把 10 工具推进为 P1-A 可验收编辑能力：

1. **Trim/Extend/Split/Offset**：边界/无边界/拖过多个/Bezier 保留/开放闭合/
   负距离/链选环；
2. **Fillet/Chamfer**：点/两曲线/两距离/默认 45°/虚拟尖点/多选同步/红-黄
   警告/操纵器；
3. **Mirror**：预选/后选、镜像线=草图线/平面/零件面/边、参数化关系、编辑；
4. **Linear/Circular Pattern**：count/spacing/angle/open、删除实例留空、改
   count 不恢复、>10 预览、Edit pattern、参数化关系；
5. **Transform**：move/rotate/scale、三轴/球点吸附、预选/后选/Esc、
   0/180 内部约束不变、90/270 H/V 互换、有向尺寸/构造几何；
6. **Use/Project**：同文档边/轮廓投影、自动 Use 约束、linked/version 后续、
   缺失/方向翻转 fail-closed；
7. **关系模型**：阵列/镜像/变换作为 relation（源/种子/参数/实例/skip），
   不是独立副本；实例 ID/下游引用稳定；
8. **证据**：W0-A E01..E10、真栈、几何/关系 oracle、1k/5k 性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4E-A1 | Trim/Extend：首个交点/边界/无边界删除或止于释放点/拖过多个/Bezier 保留；1:1 | E0/E1/E2/E3/E5 |
| S4E-A2 | Split：开放 ≥1 点/闭合 ≥2 点/Bezier 次数控制点不变/分割点重合；1:1 | E0/E1/E2/E3/E5 |
| S4E-A3 | Offset：方向/距离/负值/链选环/连续偏移；1:1 | E0/E1/E2/E3/E5 |
| S4E-A4 | Fillet：点/两曲线/半径/样条中点/虚拟尖点/多选同步/红-黄/操纵器；1:1 | E0/E1/E2/E3/E5 |
| S4E-A5 | Chamfer：顶点/两边/两距离/默认 45°/多选同步/红-黄/操纵器；1:1 | E0/E1/E2/E3/E5 |
| S4E-A6 | Mirror：预选-后选/线-平面-面-边/参数化关系/编辑/失败；1:1 | E0/E1/E2/E3/E5 |
| S4E-A7 | Linear Pattern：count/spacing/angle/open/删除实例留空/改 count/10 预览/Edit pattern/关系；1:1 | E0/E1/E2/E3/E5 |
| S4E-A8 | Circular Pattern：360 默认/开放角/中心原点不约束/移动缩放/删除/count/Edit；1:1 | E0/E1/E2/E3/E5 |
| S4E-A9 | Transform：move/rotate/scale/操纵器/球点吸附/预选后选/Esc/0-180/90-270 H-V/有向尺寸/构造几何；1:1 | E0/E1/E2/E3/E5 |
| S4E-A10 | Use/Project：同文档边/轮廓/自动 Use 约束/缺失翻转 fail-closed；1:1 | E0/E1/E2/E3/E5 |
| S4E-A11 | 关系持久化：relation/实例 ID/skip/下游引用/regeneration/undo/redo/冷开；失败零写 | E0/E1/E2/E5 |
| S4E-A12 | UI 1:1：入口/字段/操纵器/Edit pattern/预览/错误文案 | E2/E3 |
| S4E-A13 | Onshape live：W0-A SK-E01..E10 字段/默认/禁用/预览/失败 | E3 |
| S4E-A14 | 几何/关系 oracle：坐标/bbox/实体数/实例数/skip/约束转换；容差按 STATUS-DEFINITIONS | E4 |
| S4E-A15 | 1k 实体/5k 约束、阵列/变换/预览 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 编辑边界**：本 AIRR 覆盖 10 编辑工具与关系模型；**实体创建**归 S4-
entities；**约束**归 S4-constraints；**尺寸**归 S4-dimensions；**诊断**归
S4-diagnostics；**外部引用**归 S4-external；**Region 输出**归 S4-output。
Use/Project 消费 S4-external；Sketch-to-plane 不在本 AIRR。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-E01..E10` 必须 `accepted` 或 `blocked-evidence`：

| 工具组 | 需要采集的 live 行为 |
|---|---|
| 修剪/延伸/分割 | 交点/边界/无边界/拖过多个/Bezier 保留/开放闭合/分割点 |
| 偏移/圆角/倒角 | 方向/负距离/链环；点/两曲线/半径/虚拟尖点/多选同步/红-黄；两距离/45°/同步 |
| 镜像/阵列 | 预选-后选/镜像线类型；Linear count/spacing/angle/open/删除/count/10 预览/Edit；Circular 360/开放/中心/删除 |
| 变换/投影 | move/rotate/scale/操纵器/吸附/Esc/0-180/90-270/H-V/有向尺寸/构造几何；Use 边/轮廓/自动约束 |

> FreeCAD Sketcher 的 move/rotate/trim/fillet 仅实现参考；FreeCAD 无 Onshape
> 的 Sketch Pattern/Mirror/Transform 参数化关系/Edit pattern/10 预览语义；
> 不得把 FreeCAD 的独立副本/默认当规范。

### 1.4 非目标

- 不实现实体/约束/尺寸/诊断/外部引用/Region 输出/迁移（各自子 AIRR）。
- 不实现 3D 草图编辑；不实现特征级 Pattern/Mirror（F-5）。
- 不把独立几何副本冒充参数化关系；不静默丢失下游引用。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 编辑/关系 schema | 无 pattern/mirror/transform relation kind | `packages/shared/src/modeling/sketch-ir.ts` | 新建关系 schema/ADR |
| 私有 modeling-server | 编辑 evaluator | 现有编辑工具；阵列/变换独立副本 | 仓外私有 | 改造为关系/regeneration |
| luban-cad/apps/web | 编辑 UI/操纵器 | 10 入口 partial | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展/1:1 |
| luban-cad/packages/viewer | 预览/操纵器/选择 | 装饰件/选择 | `packages/viewer/` | 复用/扩展 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| FreeCAD Sketcher | 编辑参考 | trim/move/rotate | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A SK-E01..E10 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Trim/Extend/Split | 现有工具 | 中 | **扩展** | 边界/Bezier/分割 | MIT/自研 |
| Offset | 现有工具 | 中 | **扩展** | 负值/链环/连续 | MIT/自研 |
| Fillet/Chamfer | 现有工具 | 中 | **扩展** | 虚拟尖点/多选/警告/操纵器 | MIT/自研 |
| Mirror | 现有独立副本 | 低 | **relation-owned + 稳定实例 ID + skip（已定）** | 编辑/关系/下游 | 自研 |
| Linear/Circular Pattern | 现有独立副本 | 低 | **relation-owned + 稳定实例 ID + skip（已定）** | count/skip/Edit/10 预览 | 自研 |
| Transform | 现有独立副本 | 低 | **relation-owned + 稳定实例 ID + skip（已定）** | 约束转换/有向尺寸/构造 | 自研 |
| Use/Project | 现有投影 | 中 | **消费 S4-external** | 外部边/轮廓 | MIT/自研 |
| 参考实现 | FreeCAD | 中 | **仅参考** | 无关系模型 | LGPL/需 Legal |

### 3.2 工具矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Trim | 首个交点/边界/拖过多个/点 | 曲线/边界 | 无边界删除/失败 |
| Extend | 新端点/边界/释放点/双击弧 | 线/弧/边界 | 无边界止于释放点 |
| Split | 开放 ≥1/闭合 ≥2；Bezier 保留 | 曲线/点 | 退化/失败 |
| Offset | 方向/距离/负值/链环/连续 | 曲线 | 自交/链断/失败 |
| Fillet | 点/两曲线/半径/虚拟尖点/多选 | 点/曲线/样条 | 过大红/黄警告 |
| Chamfer | 顶点/两边/两距离/45°/多选 | 顶点/边 | 过大红/黄警告 |
| Mirror | 预选/后选；线/平面/面/边 | 实体/镜像线 | 无镜像线/失败 |
| Linear Pattern | count/spacing/angle/open/skip/10 预览 | 实体/方向 | 实例/关系/失败 |
| Circular Pattern | 360/开放角/中心/移动缩放/skip | 实体/中心 | 中心/实例/失败 |
| Transform | move/rotate/scale/操纵器/吸附 | 实体/轴/点 | 约束转换/失败 |
| Use/Project | 边/轮廓/自动 Use | 外部边/轮廓 | 缺失/翻转/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4E-01 | Trim/Extend/Split/Offset 语义/边界 | S1/S3/S7 | S4E-A1..A3 |
| S4E-02 | Fillet/Chamfer 虚拟尖点/多选/警告 | S1/S3/S7 | S4E-A4/A5 |
| S4E-03 | 关系 schema（mirror/pattern/transform）/ADR | S1/ADR | S4E-A11 |
| S4E-04 | Mirror 参数化关系/编辑 | S1/S3/S7 | S4E-A6 |
| S4E-05 | Linear/Circular Pattern 关系/count/skip/Edit/10 预览 | S1/S3/S7 | S4E-A7/A8 |
| S4E-06 | Transform 关系/约束转换/有向尺寸/构造 | S1/S3/S7 | S4E-A9 |
| S4E-07 | Use/Project 消费外部引用 | S4-external | S4E-A10 |
| S4E-08 | UI/操纵器/失败/undo/冷开 | S2/S7 | S4E-A12/A11 |
| S4E-09 | W0-A/真栈/oracle/性能 | S8 | S4E-A13..A15 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 编辑关系/实例/skip 类型；RPC bump（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 编辑 UI/操纵器/Edit pattern/预览 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览/操纵器/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 编辑 evaluator/关系 regeneration/持久化 | SketchDefinitionV2 schema；关系 ADR | 无 native（S3 worker） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；关系 schema 旧客户端 fail-closed；旧 fixture；不批量
  改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/关系 ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 实体/约束/尺寸 + **编辑关系**是事实；
  生成实例是派生/关系所有权；禁止仅保留“独立副本”作为唯一事实。
- **关系模型（Owner 2026-12-08 已定）**：relation-owned + 稳定实例 ID + skip；
  relation kind（mirror/linearPattern/circularPattern/transform）、source/seed、
  参数、实例索引、skip/删除、变换矩阵/镜像线、生成实体 ID 策略；下游引用/
  Region 必须稳定；改参数/改 count/删实例/undo/冷开可重建；复制哪些约束/尺寸
  以 live 为准。实现级 schema 仍需 ADR。
- **schema/迁移**：新增 relation/instance/skip 字段；paramsVersion；旧 v1
  只读；旧独立副本迁移/保留；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：`applySketchEdit` 一批一 EditTxn；关系 regeneration 在事务内
  但 solver 外；失败零写；preview 零写；undo/组 S2-06。
- **身份**：S1 持久实体/实例/关系/外部引用；删除实例不得复用 ID；不得静默
  重排下游引用。
- **许可/安全**：无新增内核/许可；不得假成功/静默 fallback；日志不含私有路径。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 1k 实体/5k 约束、阵列/变换/预览/Edit pattern；p50/p95/内存/取消；数值待
  Owner。
- 预览：操纵器/实例点/删除点/10 实例限制/错误红-黄；无视觉基线前先采
  Onshape live。
- 关系/实例查询 O(1)/O(log n)；不阻塞事件循环；大阵列可取消。

---

## 7. 测试证据

- **单元/契约**：10 工具语义/边界/警告；关系 params/实例/skip；旧 v1 dual-read。
- **StandaloneDb**：10 工具 create/edit/delete/solve/persist/undo/冷开；关系
  count/参数/删实例/下游引用；失败零写；旧 fixture。
- **真栈 e2e**：每工具至少一条；Mirror/Pattern/Transform 关系编辑；Use 外部；
  W0-A 证据绑定；push/冷开。
- **Onshape live 1:1**：SK-E01..E10 字段/默认/禁用/预览/失败；E3。
- **几何/关系 oracle**：坐标/bbox/实体数/实例数/skip/约束转换；容差按
  STATUS-DEFINITIONS。
- **失败注入**：无边界/过大/自交/无镜像线/关系失败/外部缺失；零写/fail-closed。
- **known-red/残余**：10 工具 U；阵列/镜像/变换独立副本；关系 schema 缺失；
  Use 外部部分；v2 默认 off。

---

## 8. 回滚与发布

- **回滚方式**：编辑工具/关系 flags/v1 只读路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；关系/实例版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/关系 ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-E01..E10 全部 not-collected（reviewed=0 / not-collected=10）；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font）
- P0 例外：**无新增**
- ADR：**需要**（编辑关系 schema/实例/skip/约束尺寸复制/RPC）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. 已定 relation-owned + 稳定实例 ID + skip；实现细节（ID 分配/schema/约束尺寸
   复制/下游引用/Region）仍需 ADR。
2. Mirror 镜像线=草图线/平面/零件面/边的引用/方向/后续编辑。
3. Pattern count/spacing/angle/open/删实例留空/改 count 不恢复/10 预览/Edit。
4. Transform 0/180、90/270 H/V 互换、有向尺寸删除、构造几何、吸附跨草图。
5. 复制哪些约束/尺寸/图片/文本/DWG/DXF；失败/警告文案。
6. Use/Project 同文档/linked/version 边界；缺失/翻转 fail-closed。
7. UI 操纵器/快捷键/预览；1k/5k 性能；W0-A 不可采集时 blocked-evidence；
   RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 10 编辑工具完成；阵列/镜像/变换仍为独立副本，无关系 schema。
- 不宣称 FreeCAD Sketcher 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
