# AIRR — P1-A S4 草图约束子域（15 手动约束 / 自动推断 / Intersection / 诊断）

- 标题：P1-A S4 草图约束（15 手动约束、Quadrant/Use/Intersection 自动生成、
  自动推断、glyph/选择、DOF/冲突、accept-as-driven 的 1:1）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-K01..K18`（15 手动 + Auto inference + Intersection + Quadrant）；
  `SK-G01..G07`（DOF/Constraint manager/冲突/推断/拖拽/accept-as-driven）作为
  诊断/状态接口；`SK-E10` Use 作为外部投影
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（Intersection/Quadrant 约束 kind、Normal/Curvature/Flow
  求解映射、自动推断 provenance、RPC/schema）**。ADR-MAP-05（草图域/求解器中立）
  已冻结约束语义方向；本 AIRR 只评审 **S4 约束子域实现就绪性**；新增 kind/
  求解能力必须另有 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 18 行验收必须包含 W0-A `SK-K01..K18`
> Onshape live 证据；FreeCAD planegcs 的约束公式/QR 诊断可参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（求解器/ShengMo 等）保持 blocked，除非独立 Legal/ADR。
> **Owner 2026-12-08（Batch 1）**：Intersection/Quadrant 均为**新 kind**；
> **G1 现在，G2/G3 按 S3 能力门**（未通过保持 gated）。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`；实现级 schema 见
> `ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md`（Draft）。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | Conic 作为 Normal/Curvature/Flow 及曲线约束的输入，选择/绑定/求解须接受新 kind；Slot 生成实体按 S4-EDIT relation 拥有，不在约束层建 primitive。S4K-02/S4K-03 与 conic ADR 对齐；不支持/退化 conic 约束选择 fail-closed。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | Text 不参与约束（glyph 是 profile 派生）；provider 归 S4-ENTITIES/S4-OUTPUT。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **部分适用** | 约束/尺寸随 relation 重建时只作用于生成实例的稳定 ID；skip 实例的约束不参与求解；复制/保留哪些约束以 live 为准并由 S4-EDIT relation ADR 定案。S4K-A8/A11 与实例 ID 对齐。 |
| D-R4 auto-driven + 提示/回执 | **部分适用** | S4K-A7 强化：新增约束导致过定义时不得静默翻转既有尺寸 driving/driven；auto-driven 仅由尺寸层显式执行并留回执；solver 只返回 over/conflict 诊断。 |
| D-R11 Intersection/Quadrant 新 kind | **核心适用** | Intersection/Quadrant 均为**新约束 kind**（§3.1 已回填）；S4K-03/S4K-05 覆盖开放 Pierce / 闭合 Intersection 语义、Quadrant 轴点绑定与自动生成 provenance；不支持/歧义选择 fail-closed。schema 未落地前保持 `sketch/unknown-constraint-kind`。 |
| D-R12 G1 现在 / G2-G3 能力门 | **核心适用** | G1（tangent/normal）现在交付；G2（curvature）/G3（flow）仅在 S3 能力/spike/conformance 通过后启用，未通过保持 gated 并给出能力拒绝诊断，不以假约束/假连续替代；S4K-02 与 `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`（Draft）对齐。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 迁移/snapshot 归 S4-MIGRATION。 |

**证据状态（2026-12-08）**：本 AIRR 的 SK-K01..K18 中 `reviewed=3`（SK-K10
Normal、SK-K14 Curvature、SK-K15 Flow，Owner 确认、无第二人复核）、
`not-collected=15`；全局 145 行为 `reviewed=5` / `not-collected=140` /
`accepted=0`，`acceptanceStatus` 仍 `not-started`。Known gaps 仍开放：
**K error/undo**、C13 invalid/high rho、C20 expression/exact font。未 accepted
不得标 `F`，也不得据此宣称 G2/G3 能力。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

约束决定草图的 DOF/可解性/诊断；当前产品面：

- 15 个手动约束中 12 个可用；**Normal/Curvature/Flow gated**；shared
  `MANUAL_CONSTRAINT_KINDS` 已有 15 kind，但求解映射/诊断不完整；
- Pierce 仅 line/arc；spline/ellipse fail-closed；
- **Intersection gated**（SK-K17），无 shared kind；
- 自动推断仅 1.0mm 端点焊接；无 horizontal/vertical/midpoint/parallel/
  coincident wake-up、虚线提示、Shift 抑制、图标；
- 自动生成 Quadrant/Use/Intersection 不完整（Use 归外部投影）；
- 约束 glyph/可见性/颜色/拖动/删除/Show constraints 部分；
- DOF/冲突/冗余/部分冗余/accept-as-driven 在诊断子域未闭合；
- 能力账本 17 行 U/M/P；无 full。

**目标**：把 18 行推进为 P1-A 可验收约束能力：

1. **15 手动约束**：Coincident/Concentric/Parallel/Tangent/Horizontal/Vertical/
   Perpendicular/Equal/Midpoint/Normal/Pierce/Symmetric/Fix/Curvature/Flow；
   选择输入/快捷键/语义/G1/G2/G3；
2. **Intersection**：曲面/面与草图平面交线；开放曲线端点用 Pierce、闭合曲线
   用 Intersection；随几何更新；fail-closed 边界；
3. **自动推断**：horizontal/vertical/midpoint/parallel/coincident wake-up、
   虚线提示、实体橙色高亮、约束图标、Shift 抑制、provenance；
4. **自动生成**：Quadrant、Use、Intersection；Use 消费 S4-external；
5. **Glyph/选择**：仅草图打开可见；悬停实体约束；Shift 全显；跨草图蓝色；
   选中黄色；拖动/删除/Show constraints；冲突白符号红底；
6. **状态/诊断接口**：DOF/冲突/冗余/部分冗余/accept-as-driven 消费 S4-
   diagnostics/S3；不静默翻转驱动/从动；
7. **证据**：W0-A K01..K18、真栈、DOF/几何 oracle、5k 约束性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4K-A1 | 12 普通手动约束（Coincident/Concentric/Parallel/Tangent/H/V/Perpendicular/Equal/Midpoint/Symmetric/Fix）选择/语义/快捷键；1:1 | E0/E1/E2/E3/E5 |
| S4K-A2 | Normal/Curvature/Flow：G1/G2/G3、选择输入/求解/失败；1:1 | E0/E1/E2/E3/E5 |
| S4K-A3 | Pierce/Intersection：外部边穿平面、开放/闭合、更新/fail-closed；1:1 | E0/E1/E2/E3/E5 |
| S4K-A4 | 自动推断：wake-up/虚线/橙色高亮/图标/Shift 抑制/provenance；1:1 | E0/E1/E2/E3 |
| S4K-A5 | 自动生成：Quadrant/Use/Intersection；Use 外部投影；1:1 | E0/E1/E2/E3 |
| S4K-A6 | Glyph/可见性/颜色/拖动/删除/Show constraints/冲突红底；1:1 | E2/E3 |
| S4K-A7 | DOF/冲突/冗余/部分冗余/accept-as-driven；驱动/从动不静默翻转；1:1 | E0/E1/E2/E3/E5 |
| S4K-A8 | 求解映射：15+Intersection/Quadrant 的 SolverNeutral IR；确定性/失败零写；消费 S3 | E0/E1/E2/E5 |
| S4K-A9 | UI 1:1：快捷键/toggle on/先选后选/错误文案/菜单 | E2/E3 |
| S4K-A10 | Onshape live：W0-A SK-K01..K18 字段/默认/禁用/选择/诊断/失败 | E3 |
| S4K-A11 | 持久化/undo/redo/冷开/迁移：约束/绑定/推断 provenance | E0/E1/E2/E5 |
| S4K-A12 | DOF/几何 oracle：status/冲突/冗余/坐标/闭合；容差按 STATUS-DEFINITIONS | E4 |
| S4K-A13 | 5k 约束、1k 实体求解/诊断 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 约束边界**：本 AIRR 覆盖约束语义/选择/glyph/推断/求解映射；**尺寸**归
S4-dimensions；**编辑**归 S4-edit；**诊断面板/Constraint manager/Profile
inspector/DOF 面板/拖拽**归 S4-diagnostics（本 AIRR 只消费其状态/接口）；
**外部引用**归 S4-external；**Region 输出**归 S4-output。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-K01..K18` 必须 `accepted` 或 `blocked-evidence`：

| 约束组 | 需要采集的 live 行为 |
|---|---|
| 基础 | Coincident/Concentric/Parallel/Tangent/Horizontal/Vertical/Perpendicular/Equal 的选择输入/快捷键/toggle/已有尺寸采用/平面相切 |
| 点/对称/固定 | Midpoint（两点+中点三点模式）、Symmetric（底层曲线/端点不含）、Fix |
| 高级 | Normal（线+曲线/曲线+平面）、Curvature G2、Flow G3（控制点足够/偏移样条不可用） |
| 外部 | Pierce（边穿平面）、Intersection（开放 Pierce/闭合 Intersection）、Use/Quadrant |
| 推断/诊断 | 自动推断 wake-up/虚线/图标/Shift；约束可见性/颜色/冲突；DOF/冲突/冗余/accept-as-driven |

> FreeCAD planegcs 的约束公式/QR/删除-重解可作**实现参考**；其 GeoId/内部对齐/
> 同步全量求解/Qt 交互不作规范；Onshape 的字段/默认/诊断/失败以 live 为准。

### 1.4 非目标

- 不实现尺寸/编辑/诊断面板/外部引用/Region 输出/迁移（各自子 AIRR）。
- 不把推断做成隐藏约束；推断必须落盘为显式约束+provenance。
- 不静默把驱动改从动；accept-as-driven 必须显式。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 约束 kind/绑定/provenance | 15 kind；inference 字段；driven 标志 | `packages/shared/src/modeling/sketch-ir.ts` | 复用；Intersection/Quadrant 需 ADR |
| 私有 modeling-server | 求解映射/诊断 | 12 可用；Normal/Curvature/Flow/Intersection gated | 仓外私有 | 扩展 |
| 私有 modeling-server | 求解器 | S3 worker；libslvs/ShengMo 边界 | 仓外私有 | 消费 S3；能力 ADR |
| luban-cad/apps/web | 约束工具/glyph/推断 | 12 约束入口；1.0mm 焊接 | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展 |
| luban-cad/packages/viewer | glyph/高亮/选择 | 装饰件/选择 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| FreeCAD planegcs | 约束公式/诊断参考 | 35 类/QR/SubSystem | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A SK-K01..K18 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 15 手动 kind | shared `MANUAL_CONSTRAINT_KINDS` | 高 | **复用** | 已有 parser/catalog | MIT/自研 |
| Normal/Curvature/Flow | kind 已有/求解 gated | 中 | **G1 现在；G2/G3 能力门（已定）** | G1/G2/G3 能力；未通过保持 gated | 自研 |
| Pierce | kind 已有；line/arc | 中 | **扩展曲线支持** | spline/ellipse fail-closed | 自研 |
| Intersection | 无 kind | 低 | **新 kind（已定）/ADR** | 开放/闭合语义 | 自研 |
| Quadrant | 无 kind | 低 | **新 kind（已定）/推断/ADR** | 自动生成 | 自研 |
| Auto inference | 1.0mm 焊接 | 低 | **新建规则/provenance** | wake-up/Shift/图标 | 自研 |
| Glyph/UI | 现有装饰件 | 中 | **扩展** | 1:1 颜色/拖动/删除 | MIT |
| 诊断/DOF | S4-diagnostics/S3 | 中 | **消费** | 不重复面板 | 自研 |
| 参考实现 | FreeCAD planegcs | 中-高 | **仅参考** | 公式/QR；不复制 | LGPL/需 Legal |

### 3.2 约束矩阵（Onshape 1:1 采集/实现清单）

| 约束 | 快捷 | 选择输入 | 语义/限制 |
|---|---|---|---|
| Coincident | i | 2+ 实体（含草图/平面） | 无限底层几何重合 |
| Concentric | Shift+o | 2 圆/弧（点可） | 共享圆心 |
| Parallel | b | 2+ 线 | 平行 |
| Tangent | t | 2+ 曲线/曲线+平面 | 相切 |
| Horizontal | h | 1+ 线/点集 | 水平 |
| Vertical | v | 1+ 线/点集 | 垂直 |
| Perpendicular | Shift+l | 2 线 | 直角 |
| Equal | e | 2+ 曲线 | 等长/等半径；已有尺寸采用 |
| Midpoint | Shift+m | 线+点/弧+点/三点 | 中点/等距 |
| Normal | Shift+k | 线+曲线/曲线+平面 | 法向垂直 |
| Pierce | Shift+g | 草图点/曲线+外部边 | 边穿平面交点 |
| Symmetric | Shift+q | 线/边+两同类几何 | 底层曲线对称 |
| Fix | Shift+j | 1 实体 | 固定 |
| Curvature | Shift+u | 样条/圆锥+周边 | G2 |
| Flow | 无 | 两曲线/草图+外部边 | G3；控制点足够 |
| Auto inference | — | 绘制/拖动 | wake-up/Shift 抑制/图标 |
| Intersection | — | 面/曲面+草图平面 | 开放 Pierce/闭合 Intersection |
| Quadrant | — | 椭圆点/轴 | 自动生成 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4K-01 | 12 普通约束语义/选择/快捷/glyph | S1/S3/S7 | S4K-A1/A6 |
| S4K-02 | G1 现在；G2/G3 按 S3 能力门；失败/诊断 | S3/ADR | S4K-A2 |
| S4K-03 | Pierce/Intersection 新 kind/外部交点 | S1/S3/S4-external/ADR | S4K-A3 |
| S4K-04 | Auto inference 规则/wake-up/Shift/provenance | S3/S7 | S4K-A4 |
| S4K-05 | Quadrant 新 kind/Use/Intersection 自动生成 | S4-external/ADR | S4K-A5 |
| S4K-06 | Glyph/颜色/拖动/删除/Show/冲突 | S7 | S4K-A6 |
| S4K-07 | DOF/冲突/冗余/accept-as-driven 接口 | S3/S4-diagnostics | S4K-A7 |
| S4K-08 | 求解映射/持久化/undo/冷开 | S1/S3 | S4K-A8/A11 |
| S4K-09 | W0-A/真栈/DOF oracle/5k 性能 | S8 | S4K-A10/A12/A13 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | Intersection/Quadrant kind、推断 provenance、RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 约束工具/glyph/推断提示/颜色/删除 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | glyph/高亮/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 约束求解映射/诊断/Intersection/推断校验 | SketchDefinitionV2 schema；ADR | 无 native（S3 worker） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；新增 kind/推断旧客户端 fail-closed；旧 fixture；不批量
  改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/求解器 ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 约束/绑定是事实；solved coords/DOF/
  diagnostics 是派生；推断必须落盘为显式约束+`inference` provenance，不是隐藏
  状态；accept-as-driven 显式写 driven 标志。
- **schema/迁移**：Intersection/Quadrant kind/推断规则；paramsVersion；旧 v1
  只读；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：`applySketchEdit` 一批一 EditTxn；solver 事务外；失败零写；
  preview 零写；推断客户端预览，提交时持久化；undo/组 S2-06。
- **身份**：S1 持久约束/实体/顶点/外部引用；不回到局部 int/面积下标。
- **许可/安全**：求解器/许可边界按 S3/ADR；不得假成功/静默 fallback；日志不含
  私有路径/求解器内部证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 5k 约束/1k 实体求解/诊断/推断；p50/p95/内存/取消；数值待 Owner。
- 预览：推断虚线/橙色高亮/图标/约束颜色；无视觉基线前先采 Onshape live。
- glyph 显示/选择 O(1)/O(log n)；不阻塞事件循环；大草图可取消。

---

## 7. 测试证据

- **单元/契约**：15 约束选择/语义/失败；Intersection/Quadrant；推断规则/
  provenance；旧 v1 dual-read。
- **StandaloneDb**：15+约束 add/delete/solve/DOF/persist/undo/冷开；失败零写；
  旧 fixture。
- **真栈 e2e**：每约束至少一条；自动推断/Shift；冲突/冗余/accept-as-driven；
  W0-A 证据绑定；push/冷开。
- **Onshape live 1:1**：SK-K01..K18 字段/默认/禁用/选择/诊断/失败；E3。
- **DOF/几何 oracle**：status/冲突/冗余/坐标/闭合；容差按 STATUS-DEFINITIONS。
- **失败注入**：不兼容选择/欠约束/过约束/冗余/求解失败/外部边不穿平面；
  零写/fail-closed。
- **known-red/残余**：Normal/Curvature/Flow gated；Intersection 缺失；推断仅
  焊接；DOF/冲突未闭合。

---

## 8. 回滚与发布

- **回滚方式**：约束 flags/v1 只读路径；新增 kind gated；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；推断/约束版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/求解器 ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-K01..K18：reviewed=3（SK-K10/K14/K15）/ not-collected=15；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font）
- P0 例外：**无新增**
- ADR：**需要**（Intersection/Quadrant kind、Normal/Curvature/Flow 求解、
  推断 provenance、RPC/schema）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. Intersection/Quadrant 已定新 kind；实现级 schema/开放-闭合语义仍需 ADR。
2. G1 现在交付；G2/G3 的 solver 能力/spike 结果与失败边界仍待 S3 验证。
3. Pierce 对 spline/ellipse 的支持；外部边穿平面的校验/更新。
4. 自动推断 wake-up 规则/置信度/Shift 抑制/provenance/客户端 vs 服务端。
5. Glyph 颜色/拖动/删除/Show constraints/冲突红底的 1:1。
6. DOF/冲突/冗余/部分冗余/accept-as-driven 与 S4-diagnostics 的接口。
7. 20+ 约束的组合/性能；W0-A 不可采集时 blocked-evidence；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 15+约束/推断/Intersection 完成；Normal/Curvature/Flow/Intersection
  仍 gated，推断仅焊接。
- 不宣称 FreeCAD planegcs 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
