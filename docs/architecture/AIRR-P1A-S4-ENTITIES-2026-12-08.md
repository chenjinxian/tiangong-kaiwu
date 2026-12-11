# AIRR — P1-A S4 草图实体子域（21 创建工具 / SketchDefinitionV2 实体）

- 标题：P1-A S4 草图实体（21 创建实体工具的 kind 映射、几何、UI、持久化、
  Region eligibility、失败与 1:1）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-C01..C21`（21 创建实体）；`SK-K17` Intersection 归约束/
  外部；`SK-G10` 外部投影；`SK-D06` 样条点间距归尺寸；图像插入归外部资产
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（conic kind、slot kind/构造、样条控制点编辑、文本字形轮廓、
  schema/RPC）**。ADR-MAP-05（草图域/求解器中立）、ADR-MAP-15（实现/迁移）、
  ADR-MAP-21/22（v2 持久化/输出）已冻结方向；本 AIRR 只评审 **S4 实体子域
  实现就绪性**。新增 conic/slot kind 或控制点操作必须另有 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 21 工具验收必须包含 W0-A `SK-C01..C21`
> Onshape live 证据；FreeCAD Sketcher 的 GeoId/PointPos/Qt 交互不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（字体/字形/图像资产等）保持 blocked，除非独立 Legal/ADR。
> **Owner 2026-12-08（Batch 1）**：Conic 新 kind；Slot 参数化 relation；
> **Text 在 Phase 1 in-scope，底座必须提供 glyph/font provider**；provider
> ADR/字体许可仍是实现前置，不以“无引擎”作为 gated 理由。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`、
> `ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md` 与
> `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **核心适用** | C13 Conic = **新 kind**；C21 Slot = **参数化 relation（非 primitive）**。§3.1/§3.2 映射已回填；S4E-01/S4E-02 覆盖 conic 几何/rho/退化与 slot relation 生成/宽度/多链；非法 rho、退化 conic、slot 宽度/链无效必须 fail-closed（具体码名由 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md` 冻结）；shared `SKETCH_B1_IMPLEMENTATION_GATES.conic` 在 ADR/schema 前保持 `pending`。 |
| D-R2 Text in-scope + glyph/font provider | **核心适用** | C20 Text in-scope；S4E-05 从“待定”改为**必做**，覆盖 provider 解析/轮廓/资产/许可/缓存/失败；S4E-A3/A6 增加 250/70、字形缺失/非法；失败码沿用 `sketch/text-glyph-missing`/`sketch/text-glyph-invalid`。仍 **gate 于 provider ADR + 字体许可**；未 provider 时 fail-closed，不以“无引擎”作为 gated 理由。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **部分适用** | C21 Slot relation 由 S4-EDIT relation schema 拥有；本 AIRR 只定义 relation 生成实体的 kind/几何/eligibility，不铸造独立 primitive 或副本。S4E-A2/A4/A6 与实例 ID/Region 稳定对齐。 |
| D-R4 auto-driven + 提示/回执 | **不适用** | 尺寸驱动/从动策略归 S4-DIMENSIONS；本 AIRR 不新增尺寸规则。 |
| D-R11 Intersection/Quadrant 新 kind | **不适用** | Intersection/Quadrant 是约束 kind，归 S4-CONSTRAINTS/S4-EXTERNAL；21 实体不含它们。 |
| D-R12 G1 现在 / G2-G3 能力门 | **部分适用（间接）** | Conic 是 Normal/Curvature/Flow 的输入曲线；G2/G3 能力门归 S3/S4-CONSTRAINTS，但 conic 求解映射/退化不得绕过 gated 或假连续。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | v1→v2 迁移归 S4-MIGRATION；本 AIRR 不做迁移。 |

**证据状态（2026-12-08）**：本 AIRR 的 SK-C01..C21 中 `reviewed=2`（SK-C13
Conic、SK-C20 Text）、`not-collected=19`；全局 145 行为 `reviewed=5` /
`not-collected=140` / `accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：K error/undo、**C13 invalid/high rho**、**C20 expression/exact font**。未 accepted 不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

21 创建实体是草图/约束/特征的上游；当前产品面：

- shared `SketchDefinitionV2` 已有 **13 entity kinds**：point/line/circle/arc/
  ellipse/ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/
  polyline；但 UI/evaluator 仅 5 类首切片可用；
- UI 有约 16 个创建入口；Ellipse/Elliptical Arc/Conic/Spline control point/
  Text 等 gated（Owner 2026-12-08 已定 Text in-scope，底座提供 glyph/font
  provider；见 Batch 1 决策）；
- **Conic 无 shared kind；Slot 无 shared kind**（Owner 2026-12-08 已定：Conic
  新 kind；Slot 参数化 relation，非 primitive）；
- 样条 v1 仅 4 控制点；Bezier 已有 kind；控制点“加点”是编辑操作而非新实体；
- Text 已有 kind/250 字符校验，但字体/字形轮廓引擎未接；
- Image 已有 kind，但插入/资产归外部引用，不在 21 工具；
- Intersection 归约束/外部（SK-K17/SK-G10），不在 21 实体；
- 21 工具的默认/快捷键/ALT/Shift/吸附/即时输入未 1:1；
- 能力账本 21 行 U/M/gated；无 full。

**目标**：把 21 创建工具推进为 P1-A 可验收实体能力：

1. **映射**：21 工具 → 13 现有 kind + 2 待定（Conic/Slot）+ 1 控制点操作；
   逐项记录 kind/参数/closed/profile eligibility；
2. **几何/持久化**：SketchDefinitionV2 实体 ID/顶点/控制点；conic/slot 决策；
   text glyph provider；spline/Bezier 次数/控制点；ellipse/elliptical arc；
3. **UI 1:1**：工具入口/快捷键/ALT/Shift/即时输入/拖拽/预览/吸附/构造切换/
   失败文案；
4. **求解/Region**：消费 S3 求解；profile eligibility/closure；Region 输出；
5. **失败/生命周期**：退化/开放/超限/字体缺失 fail-closed；undo/redo/冷开；
6. **证据**：W0-A 21 行 accepted、真栈、几何 oracle、1k 实体性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4E-A1 | 21 工具入口/快捷键/选择序列/预览/默认/ALT/Shift/即时输入与 Onshape 1:1 | E0/E1/E2/E3 |
| S4E-A2 | 映射：Line/Midline→line；3 矩形→rectangle；2 圆→circle；3 弧→arc；Ellipse→ellipse；Elliptical Arc→ellipticalArc；Conic→**新 kind（已定）**；2 多边形→regularPolygon；Spline→fitSpline；Bezier→bezier；控制点→编辑操作；Point→point；Text→text + **平台 glyph/font provider（已定）**；Slot→**参数化 relation（已定）** | E0/E1/E2 |
| S4E-A3 | 几何/校验：ellipse 轴/旋转；elliptical arc 起终点；conic rho 阈值；polygon 3–50；spline 闭合/控制点；Bezier 最大 15；text 250/表达式 70；slot 宽度/多链；退化/开放 fail-closed | E0/E1/E2/E4 |
| S4E-A4 | 持久化：SketchDefinitionV2 实体/顶点/控制点 ID；v1 只读；旧 fixture；冷开/迁移 | E0/E1/E2 |
| S4E-A5 | 求解：所有 kind 映射 SolverNeutralSketchIR；DOF/status；消费 S3 worker；失败零写 | E0/E1/E2/E5 |
| S4E-A6 | Region/profile：closure/profileEligible/text glyph/image 排除；RegionId/输出；下游消费门 | E0/E1/E2/E4 |
| S4E-A7 | UI 1:1：工具提示/字段/默认/禁用/菜单/构造/吸附/错误文案 | E2/E3 |
| S4E-A8 | 失败/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| S4E-A9 | 几何 oracle：坐标/bbox/闭合/区域面积/嵌套；容差按 STATUS-DEFINITIONS | E4 |
| S4E-A10 | Onshape live：W0-A SK-C01..C21 字段/默认/禁用/预览/失败/诊断 | E3 |
| S4E-A11 | 1k 实体创建/编辑/求解/诊断 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 实体边界**：本 AIRR 只做 21 创建实体与持久化/UI/Region eligibility；
**约束**归 S4-constraints（含 Intersection/Pierce）；**尺寸**归 S4-dimensions；
**编辑**归 S4-edit（trim/extend/split/offset/fillet/chamfer/mirror/pattern/
transform/use）；**诊断**归 S4-diagnostics；**外部引用/图像资产**归 S4-external；
**输出/Region**归 S4-output；**v1→v2 迁移**归 S4-migration。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-C01..C21` 必须 `accepted` 或 `blocked-evidence`：

| 工具组 | 需要采集的 live 行为 |
|---|---|
| 线/矩形 | Line/Midline/Corner/Center/Aligned 的选择/即时输入/ALT/Shift/拖拽/构造 |
| 圆/弧 | Center/3-point Circle；3-point/Center/Tangent Arc；半圆推断/相切切换/直径/半径输入 |
| 椭圆/锥线 | Ellipse 轴顺序/直径；Elliptical Arc 构造椭圆/起终点/吸附；Conic rho/控制点 |
| 多边形 | Inscribed/Circumscribed 构造圆/边数 3–50/直径/内外语义 |
| 样条/Bezier/控制点 | 控制点/切线手柄/闭合/双击结束/右键 Confirm/Bezier 15 次/加点 |
| 点/文本/槽 | Point；Text 250/字体/粗斜/翻转/表达式 70；Slot 多模式/宽度尺寸/多链 |

> FreeCAD Sketcher 的几何/约束语义可作实现参考；其 GeoId/PointPos/同步求解/
> Qt UI 不作规范；Onshape 的字段/默认/预览/失败以 live 为准。语料中 Inscribed
> Polygon “outside”与 Slot 尺寸联动存在原文不一致，必须 live 定案。

### 1.4 非目标

- 不实现约束/尺寸/编辑/诊断/外部引用/Region 输出/迁移（各自子 AIRR）。
- 不实现 3D 草图；不实现 Intersection/Image（归外部/约束）。
- 不把 v1 草图作为新事实源；v1 只读兼容。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 实体 kind/几何/校验 | 13 kinds；text 250；bezier 2–16 点；ellipse/ellipticalArc | `packages/shared/src/modeling/sketch-ir.ts` | 复用；新增 conic/slot 需 ADR |
| 私有 modeling-server | 求解/持久化/Region | v2 handler/worker；首切片 5 类 | 仓外私有 | 扩展全 kind |
| luban-cad/apps/web | 21 工具 UI | 约 16 入口；gated | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展/补齐 |
| luban-cad/packages/viewer | 显示/选择 | 草图曲线/装饰件 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| 字体/字形引擎 | Text | 无 | **平台基底必须提供（Owner 2026-12-08）** | provider ADR/字体许可 |
| FreeCAD Sketcher | 几何参考 | ellipse/conic/spline | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A SK-C01..C21 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 13 现有 kind | SketchDefinitionV2 | 高 | **复用** | 已有 parser/validators | MIT/自研 |
| Conic | 无 kind | 低 | **新 kind（已定）/ADR** | rho/控制点/圆锥分类 | 自研 |
| Slot | 无 kind | 低 | **参数化 relation（已定）/ADR** | 宽度/多链/轮廓；非 primitive | 自研 |
| 样条控制点 | fitSpline/bezier | 中 | **编辑操作** | 加点不改 kind | 自研 |
| Text | text kind + **平台 glyph/font provider** | 中 | **必做（已定）** | 250 字符/轮廓/70 表达式 | provider ADR/字体许可 |
| Ellipse/Elliptical Arc | 已有 kind | 中-高 | **扩展 UI/求解** | 已有几何 | MIT/自研 |
| Polygon | regularPolygon | 高 | **复用** | 3–50 边 | MIT |
| 参考实现 | FreeCAD | 中 | **仅参考** | 无 1:1 UI/ID | LGPL/需 Legal（不复制） |

### 3.2 21 工具映射矩阵

| # | Onshape | shared kind/操作 | 关键参数/规则 | 待定 |
|---|---|---|---|---|
| C01 | Line | line | 连续段/长度/Shift 切线弧切换 | — |
| C02 | Midpoint line | line | 中点对称/移动端只读 | — |
| C03 | Corner rectangle | rectangle | 对角/ALT 正方形 | — |
| C04 | Center rectangle | rectangle | 中心+角/ALT | — |
| C05 | Aligned rectangle | rectangle | 基线+垂直/ALT | — |
| C06 | Center circle | circle | 圆心+半径/直径输入 | — |
| C07 | 3-point circle | circle | 三点/第三点定径 | — |
| C08 | Ellipse | ellipse | 主轴+次轴/直径 | — |
| C09 | Elliptical arc | ellipticalArc | 构造椭圆/起终点/吸附 | — |
| C10 | 3-point arc | arc | 起点/第二点/半径/半圆推断 | — |
| C11 | Center arc | arc | 圆心/起/终 | — |
| C12 | Tangent arc | arc | 线端相切/与 Line 切换 | — |
| C13 | Conic | **conic（新 kind，已定）** | rho >0.5/=/<0.5 分类 | 实现级 ADR/schema（Draft） |
| C14 | Inscribed polygon | regularPolygon | 3–50/构造圆/直径 | live 语义 |
| C15 | Circumscribed polygon | regularPolygon | 3–50/构造圆 | live 语义 |
| C16 | Spline | fitSpline | 多点/双结束/闭合/手柄 | 控制点 |
| C17 | Bezier | bezier | 最大 15 次/不可闭合 | — |
| C18 | Spline control point | 编辑操作 | 加点/属于定义 | — |
| C19 | Point | point | 约束载体 | — |
| C20 | Text | text + 平台 glyph/font provider | 250/字体/翻转/表达式 70 | provider ADR（已定必做） |
| C21 | Slot | **参数化 relation（已定；非 primitive）** | 宽度/多链/直径尺寸 | relation ADR/schema（Draft） |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4E-01 | 21 映射/conic/slot/控制点 ADR | ADR/S1/S3 | S4E-A2 |
| S4E-02 | 13 kind 全几何/校验/持久化；conic/slot 实现 | S1/S3 | S4E-A3/A4 |
| S4E-03 | 求解映射/DOF/status（消费 S3） | S3 | S4E-A5 |
| S4E-04 | 21 工具 UI/快捷键/ALT/Shift/即时输入/吸附 | S7 | S4E-A1/A7 |
| S4E-05 | Text 平台 glyph/font provider（必做）：解析/轮廓/资产/许可/缓存/失败 | provider ADR/字体许可 | S4E-A3/A6 |
| S4E-06 | Region/profile eligibility/输出门 | S1/S2 | S4E-A6 |
| S4E-07 | 失败/undo/冷开/迁移 | S1/S2 | S4E-A8 |
| S4E-08 | W0-A/真栈/几何 oracle/1k 性能 | S8 | S4E-A9/A10/A11 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 新 conic/slot kind、控制点操作、text glyph；RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 21 工具 UI/字形显示/错误 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 曲线/控制点/字形/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 全 kind 求解映射/持久化/glyph provider/Region | SketchDefinitionV2 schema；ADR | 无 native | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；新增 kind 旧客户端 fail-closed；旧 fixture；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/字体许可。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 实体/顶点/控制点是事实；solved coords/
  Region/output 是派生；v1 `Sketch.params` 只读兼容。
- **schema/迁移**：新增 conic/slot kind/控制点操作/text glyph 字段；paramsVersion；
  旧 v1 只读；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：`applySketchEdit` 一批一 EditTxn；solver 事务外；失败零写；
  preview 零写；output 第二内部事务；undo/组 S2-06。
- **身份**：S1 持久实体/顶点/控制点/Region；不回到局部 int/面积下标。
- **许可/安全**：字体/字形/图像资产许可；不得假成功/静默 fallback；日志不含
  私有路径/字体内容。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 1k 实体创建/编辑/求解/诊断；p50/p95/内存/取消；数值待 Owner。
- 预览：工具拖拽/即时输入/吸附/构造；无视觉基线前先采 Onshape live。
- 字形/曲线显示/选择；iTwin 唯一渲染；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：21 工具映射/几何/校验；conic rho；polygon 3–50；spline/Bezier
  次数/控制点；text 250/70；slot 多链；旧 v1 dual-read。
- **StandaloneDb**：21 工具 create/update/delete/solve/region/persist/undo/冷开；
  失败零写；旧 fixture。
- **真栈 e2e**：每工具至少一条；W0-A 证据绑定；push/冷开；几何 oracle。
- **Onshape live 1:1**：SK-C01..C21 字段/默认/禁用/预览/失败；E3。
- **几何 oracle**：坐标/bbox/闭合/区域面积/嵌套；容差按 STATUS-DEFINITIONS。
- **失败注入**：退化/开放/超限/字体缺失/不支持 kind/求解失败；零写/fail-closed。
- **known-red/残余**：UI 仅约 16 入口；conic/slot 无 kind；text glyph 未接；
  spline 控制点有限；v2 默认 off。

---

## 8. 回滚与发布

- **回滚方式**：全家族 flags/v1 只读路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；output 可丢弃；无 schema
  downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/字体许可。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-C01..C21：reviewed=2（SK-C13/SK-C20）/ not-collected=19；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：C13 invalid/high rho、C20 expression/exact font，另 K error/undo）
- P0 例外：**无新增**
- ADR：**需要**（conic/slot kind、控制点操作、text glyph、schema/RPC）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. Conic 已定为新 kind（D-R1）；rho/控制点/分类/求解映射与失败码由实现级
   ADR/schema 冻结（Draft 待批）。
2. Slot 已定为参数化 relation（D-R1），不是 primitive kind；宽度尺寸/多链/
   轮廓/下游引用由 relation ADR 定案。
3. 样条控制点“加点”操作 vs 实体；fitSpline/Bezier 次数/控制点上限。
4. Text 平台 glyph/font provider 的解析器选型/字体资产/许可/轮廓 token/
   缓存/失败；已定必做，不再是“是否支持”问题。
5. Inscribed Polygon 内外语义、Slot 尺寸联动等语料不一致的 live 定案。
6. 21 工具默认/快捷键/ALT/Shift/吸附/失败文案的 1:1。
7. Region eligibility（text/image/point）与输出；1k 性能；W0-A 不可采集时
   blocked-evidence；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 21 实体完成；UI 约 16 入口、conic/slot 无 kind、text glyph 未接。
- 不宣称 FreeCAD Sketcher 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
