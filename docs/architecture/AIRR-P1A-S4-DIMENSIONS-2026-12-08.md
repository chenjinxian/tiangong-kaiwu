# AIRR — P1-A S4 草图尺寸子域（10 子族 / 驱动从动 / 单位公差负值 / 放置）

- 标题：P1-A S4 草图尺寸（Linear/Angle/Radius/Diameter/Arc length/Spline
  point/Sketch-to-plane/Centerline/H-V-min/D-T-N 的 1:1）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-D01..D10`（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（尺寸子族/绑定/驱动从动策略、单位/公差/表达式、放置、
  RPC/schema）**。ADR-MAP-03（参数/单位/公差）、ADR-MAP-05（草图域/求解器
  中立）已冻结方向；本 AIRR 只评审 **S4 尺寸子域实现就绪性**；新增子族/字段
  必须另有 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 10 行验收必须包含 W0-A `SK-D01..D10`
> Onshape live 证据；FreeCAD 尺寸/表达式/驱动从动仅实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。
> **Owner 2026-12-08（Batch 1）**：新尺寸过定义采用 **Onshape 自动 driven +
> 提示/回执**；既有尺寸不静默翻转。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **部分适用** | Slot 宽度/链尺寸与生成实例的尺寸绑定消费 relation schema（S4-EDIT）；本 AIRR 的 10 子族不新增 conic 子族；绑定到 relation 生成实体时必须用稳定实例 ID，不能用面积/顺序下标。S4D-A1/A8 与 relation ADR 对齐。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | Text 内部表达式/字形归 S4-ENTITIES（C20）与 S4-DIAGNOSTICS（G09）；本 AIRR 尺寸表达式只沿用既有表达式规则。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **部分适用** | seed 尺寸 ID 在 relation 重建时保持不变；生成实例的尺寸复制/保留规则由 S4-EDIT relation ADR 与 live 定案；skip 实例不得产生孤立尺寸或重排下游绑定。 |
| D-R4 auto-driven + 提示/回执 | **核心适用** | 新建尺寸导致过定义时按 Onshape 自动转 driven，必须带 UI 提示/回执与审计；既有尺寸不静默翻转；driven→driving 显式且可能红。S4D-06/A8 更新；失败码沿用 `sketch/over-constrained`/`sketch/conflicting-constraints`，driven 转换不是求解器隐式副作用；准确边界仍待 `SK-D10` live。 |
| D-R11 Intersection/Quadrant 新 kind | **不适用** | Intersection/Quadrant 是约束 kind，不属于 10 尺寸子族；其绑定只消费 S1 身份。 |
| D-R12 G1 现在 / G2-G3 能力门 | **不适用** | G 级别是约束连续性，不改变尺寸子族/驱动策略。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 迁移/snapshot 归 S4-MIGRATION。 |

**证据状态（2026-12-08）**：本 AIRR 的 SK-D01..D10 全部 `not-collected`
（reviewed=0 / not-collected=10）；全局 145 行为 `reviewed=5` /
`not-collected=140` / `accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：K error/undo、C13 invalid/high rho、C20 expression/exact font。
D10 的 auto-driven 准确边界仍未采集，未 accepted 不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

尺寸是草图参数化/特征输入的关键；当前产品面：

- shared `DIMENSION_SUBFAMILIES` 已有 **10 子族**：horizontal、vertical、
  minimumDistance、angle、diameter、radius、arcLength、splinePoint、
  sketchToPlane、centerline；`Tolerance` 适用性（arcLength 不适用）已编码；
- UI 约 5 类可用；Arc length/Spline point/Sketch-to-plane/Centerline 缺失；
- Linear/Distance 与 H/V/min-distance 变体只部分；
- 驱动/从动默认与切换、过定义自动从动、负值规则、单位/公差/表达式/放置不完整；
- D10 的 tolerance/units/negative rules 部分；
- 尺寸事实/求解映射/冷开/表达式持久化未闭合；
- 能力账本 10 行 U/P/M；无 full。

**目标**：把 10 行推进为 P1-A 可验收尺寸能力：

1. **Linear/Distance**：单线距离（长度/高度）、两线距离（隐含平行）、对角线、
   Direct/Linear、H/V/min-distance 变体；
2. **Angle**：两线、拖入/外象限、branch（acute/obtuse/directed）、负值翻向；
3. **Radius/Diameter**：圆/弧；不允许负值；
4. **Arc length**：弧两端点+弧；tolerance 不适用；
5. **Spline point**：两点（样条点/任意草图点）、Direct 变体；
6. **Sketch-to-plane**：草图点+平面；改值草图形状移动、平面不动；
7. **Centerline**：圆/点/非构造线 vs 构造线；distance↔centerline 切换；
8. **D/T/N**：默认 driving；显式切换 driven；新建过定义自动 driven（带 UI
   提示/回执）；driven 浅灰不可编辑；driven→driving 显式且可能红；单位/公差/
   负值/表达式/放置/注释。
9. **证据**：W0-A D01..D10、真栈、DOF/几何 oracle、5k 性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4D-A1 | Linear/Distance：单线/两线/对角/Direct/Linear/H-V-min；选择顺序/放置/值；1:1 | E0/E1/E2/E3/E5 |
| S4D-A2 | Angle：两线/象限/branch/负值翻向；1:1 | E0/E1/E2/E3/E5 |
| S4D-A3 | Radius/Diameter：圆/弧/向内-外拖/不允许负值；1:1 | E0/E1/E2/E3/E5 |
| S4D-A4 | Arc length：弧端点+弧/放置/tolerance 不适用；1:1 | E0/E1/E2/E3/E5 |
| S4D-A5 | Spline point：两点/任意草图点/Direct 变体；1:1 | E0/E1/E2/E3/E5 |
| S4D-A6 | Sketch-to-plane：草图点+平面/改值形状移动/外部引用；1:1 | E0/E1/E2/E3/E5 |
| S4D-A7 | Centerline：圆/点/非构造线 vs 构造线/distance↔centerline；1:1 | E0/E1/E2/E3/E5 |
| S4D-A8 | Driving/Driven：默认/显式切换/新建过定义自动 driven/灰色/不静默翻转；1:1 | E0/E1/E2/E3/E5 |
| S4D-A9 | 单位/公差/负值/表达式/注释/Show dimensions；1:1 | E0/E1/E2/E3/E5 |
| S4D-A10 | 求解映射/DOF/绑定/持久化/undo/redo/冷开/迁移；失败零写 | E0/E1/E2/E5 |
| S4D-A11 | UI 1:1：快捷键 d/context dialog/放置/拖拽/右键/删除 | E2/E3 |
| S4D-A12 | Onshape live：W0-A SK-D01..D10 字段/默认/禁用/选择/失败 | E3 |
| S4D-A13 | 几何/DOF oracle：值/符号/单位/坐标/status；容差按 STATUS-DEFINITIONS | E4 |
| S4D-A14 | 5k 约束/1k 实体尺寸更新/诊断 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 尺寸边界**：本 AIRR 覆盖尺寸子族/绑定/驱动从动/单位公差/放置；**约束**
归 S4-constraints；**诊断面板**归 S4-diagnostics；**外部引用**归 S4-external
（Sketch-to-plane 消费其外部平面引用）；**编辑**归 S4-edit；**Region 输出**归
S4-output。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-D01..D10` 必须 `accepted` 或 `blocked-evidence`：

| 尺寸组 | 需要采集的 live 行为 |
|---|---|
| 线性 | 单线/两线隐平行/对角/Direct/Linear/H/V/min；选择顺序/拖放/负值/半移动 |
| 角度/圆弧 | 两线/象限/branch/负值；直径/半径/不允许负值/拖向 |
| 曲线 | Arc length 两端点+弧/tolerance；Spline point 两点/Direct；Centerline 切换 |
| 平面 | Sketch-to-plane 点+平面/形状移动/平面不动/外部引用 |
| D/T/N | 默认 driving/driven 切换/过定义自动 driven/灰色/驱动化红/单位/公差/表达式/注释 |

> FreeCAD Sketcher/Expressions 仅实现参考；其驱动/从动/单位/公差/UI 不作规范；
> Onshape 的字段/默认/失败以 live 为准。

### 1.4 非目标

- 不实现约束/编辑/诊断/外部引用/Region 输出/迁移（各自子 AIRR）。
- 不实现 3D 尺寸/装配尺寸/工程图尺寸。
- 不把显示值当事实源；不静默翻转现有驱动/从动。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 10 子族/绑定/Tolerance | `DIMENSION_SUBFAMILIES`/specs/validators | `packages/shared/src/modeling/sketch-ir.ts` | 复用 |
| 私有 modeling-server | 尺寸求解/持久化 | 约 5 类 UI/求解；v2 默认 off | 仓外私有 | 扩展全子族 |
| 私有 modeling-server | 表达式/单位 | 算术/单位 partial | 仓外私有 | 扩展 |
| luban-cad/apps/web | 尺寸 UI/放置/编辑 | 统一尺寸工具 partial | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展/补齐 |
| luban-cad/packages/viewer | 尺寸标签/选择 | 装饰件 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| FreeCAD Sketcher | 尺寸参考 | 尺寸/表达式 | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A SK-D01..D10 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 10 子族/specs/Tolerance | shared 已有 | 高 | **复用** | parser/specs 已编码 | MIT/自研 |
| Linear/Distance 变体 | horizontal/vertical/minimumDistance | 中 | **扩展 UI/求解** | 单线/两线/对角/Direct | 自研 |
| Angle/Radius/Diameter | 已有 | 中-高 | **扩展** | branch/拖向/负值 | 自研 |
| Arc length/Spline point | 已有子族 | 中 | **扩展 UI/求解** | 选择/放置/tolerance | 自研 |
| Sketch-to-plane | 已有子族 | 中 | **消费外部引用** | 平面引用 | 自研/S4-external |
| Centerline | 已有子族 | 中 | **扩展 UI** | 构造线/切换 | 自研 |
| Driving/Driven | 字段已有 | 中 | **策略/UI** | 默认/显式/过定义 | 自研 |
| 单位/公差/表达式 | 部分 | 中 | **扩展/加固** | 单位/精度/表达式 | 自研 |
| 参考实现 | FreeCAD | 中 | **仅参考** | 无 1:1 UI/策略 | LGPL/需 Legal |

### 3.2 尺寸矩阵（Onshape 1:1 采集/实现清单）

| # | Onshape | shared 子族/变体 | 绑定/规则 | 负值 |
|---|---|---|---|---|
| D01 | Linear/distance | horizontal/vertical/minimumDistance + 单线/两线/对角/Direct | 点/线/两层几何 | 允许（Distance/Line length） |
| D02 | Angle | angle | 两线/branch/象限 | 允许 |
| D03 | Radius | radius | 圆/弧 | 不允许 |
| D04 | Diameter | diameter | 圆/弧 | 不允许 |
| D05 | Arc length | arcLength | 弧端点+弧 | 不允许 |
| D06 | Spline point | splinePoint | 两样条点/任意草图点 | 允许 |
| D07 | Sketch-to-plane | sketchToPlane | 草图点+外部平面 | 允许 |
| D08 | Centerline | centerline | 圆/点/非构造线 vs 构造线 | 允许 |
| D09 | H/V/min variants | horizontal/vertical/minimumDistance | 点/线/最小距离 | 允许 |
| D10 | D/T/N | 字段：driving/driven、tolerance、unitSystem、expression | 默认/切换/过定义 | 按类型 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4D-01 | Linear/H-V-min 变体/选择/放置 | S1/S3/S7 | S4D-A1/A9 |
| S4D-02 | Angle/Radius/Diameter branch/负值 | S1/S3/S7 | S4D-A2/A3 |
| S4D-03 | Arc length/Spline point | S1/S3/S7 | S4D-A4/A5 |
| S4D-04 | Sketch-to-plane（消费外部平面） | S1/S3/S4-external | S4D-A6 |
| S4D-05 | Centerline distance↔centerline | S1/S3/S7 | S4D-A7 |
| S4D-06 | Driving/Driven/过定义策略/回执 | S1/S2/S7 | S4D-A8 |
| S4D-07 | 单位/公差/表达式/注释/Show | S1/S5/S7 | S4D-A9 |
| S4D-08 | 求解映射/持久化/undo/冷开 | S1/S3 | S4D-A10 |
| S4D-09 | W0-A/真栈/几何/DOF oracle/5k | S8 | S4D-A12/A13/A14 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 尺寸子族/绑定/Tolerance/RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 尺寸 UI/context dialog/放置/编辑/注释 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 标签/选择/高亮 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 尺寸求解/表达式/单位/持久化 | SketchDefinitionV2 schema；ADR | 无 native（S3 worker） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；新增子族/字段旧客户端 fail-closed；旧 fixture；不批量
  改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/表达式安全。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 尺寸（subfamily/bindings/value/expression/
  driving/tolerance/branch/placement）是事实；显示值是投影；DOF/status 是派生。
- **驱动/从动策略（Owner 2026-12-08 已定）**：默认 driving；显式切换；**新建
  导致过定义时按 Onshape 自动 driven，必须有 UI 提示/回执**；求解器不得静默
  翻转既有尺寸；driven→driving 必须显式并可能红；与 shared `driven` 字段/
  accept-as-driven 对齐。
- **schema/迁移**：单位/公差/表达式/放置字段；paramsVersion；旧 v1 只读；旧
  fixture；unknown 拒绝；不批量改写。
- **事务边界**：`applySketchEdit` 一批一 EditTxn；solver 事务外；失败零写；
  preview 零写；undo/组 S2-06。
- **身份**：S1 持久尺寸/实体/顶点/外部平面引用；不回到局部 int/面积下标。
- **表达式/安全**：表达式解析无任意代码执行；单位换算/负值/精度；不静默截断
  公差；日志不含私有路径。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 5k 约束/1k 实体尺寸更新/DOF；p50/p95/内存/取消；数值待 Owner。
- 标签放置/拖拽/象限/选择；无视觉基线前先采 Onshape live。
- 标签/拾取 O(1)/O(log n)；不阻塞事件循环；大草图可取消。

---

## 7. 测试证据

- **单元/契约**：10 子族/绑定/负值/tolerance/单位/表达式/过定义自动 driven；
  旧 v1 dual-read。
- **StandaloneDb**：10 子族 create/edit/delete/solve/persist/undo/冷开；失败
  零写；旧 fixture。
- **真栈 e2e**：每子族至少一条；H/V/min/对角/Direct；Arc length/Spline point/
  Sketch-to-plane/Centerline；W0-A 证据绑定；push/冷开。
- **Onshape live 1:1**：SK-D01..D10 字段/默认/禁用/选择/失败；E3。
- **几何/DOF oracle**：值/符号/单位/坐标/status；容差按 STATUS-DEFINITIONS。
- **失败注入**：非法绑定/负值不允/单位/公差/表达式/过定义/求解失败；零写/
  fail-closed。
- **known-red/残余**：UI 约 5 类；Arc length/Spline point/Sketch-to-plane/
  Centerline 缺失；D/T/N 不完整；v2 默认 off。

---

## 8. 回滚与发布

- **回滚方式**：尺寸子族 flags/v1 只读路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；尺寸/表达式版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/表达式安全。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-D01..D10 全部 not-collected（reviewed=0 / not-collected=10）；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font；SK-D10 边界待采）
- P0 例外：**无新增**
- ADR：**需要**（尺寸子族/绑定/驱动从动策略/单位公差表达式/RPC/schema）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. 单线/两线/对角/Direct/Linear/H-V/min 与 shared 子族的精确映射。
2. 已定新建过定义自动 driven + 提示/回执；Onshape live 的准确边界/回执/审计
   仍待 `SK-D10` 证据。
3. 单位/公差/表达式持久化/精度/负值/半移动语义；Arc length tolerance 不适用。
4. Sketch-to-plane 外部平面引用/缺失/更新；Centerline 构造线规则。
5. 标签放置/象限/branch/拖拽/注释/Show dimensions 的 1:1。
6. 5k 性能；W0-A 不可采集时 blocked-evidence；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 10 尺寸子族完成；UI 约 5 类，Arc length/Spline point/Sketch-to-plane/
  Centerline 缺失。
- 不宣称 FreeCAD Sketcher/Expressions 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
