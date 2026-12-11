# AIRR — P1-B F-10 曲面 / 曲线工具族（Surface 7 + Curve 11）

- 标题：P1-B F-10 曲面与曲线（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual
  Trim/Constrained；Projected/3D Fit/Bridging/Composite/Intersection/Trim/
  Isocline/Offset/Isoparametric/Edit/Routing 的连续性、偏差与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：**P1-B** / F-10；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-10-01` Surface 7 tools、`F-10-02` Curve 11 tools；矩阵
  phase 均为 **P1B**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除曲面/曲线内核能力暴露）
- 是否需要 ADR：**是（7+11 工具 FeatureType、曲面/曲线内核、连续性/偏差、
  Curves/Surfaces list、RPC/schema）**。ADR-MAP-10 已把曲面连续性/自阴影/等倾线
  与 offset 鲁棒性列为高风险 spike；本 AIRR 只评审 **F-10 实现就绪性**；内核/
  许可能力必须另有 ADR/spike。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-10 在矩阵中为 **P1-B**，本 AIRR 只做规划/ADR 就绪性，
> 不进入 P1-A 实现波次。本 AIRR 验收必须包含 Onshape live（W0-B F-10-01/02）与
> 几何/连续性/偏差 oracle；FreeCAD Surface/Curves WB 仅实现参考。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/曲面内核等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-10 是高级造面/曲线的基础；当前产品面：

- Surface 7 工具、Curve 11 工具全部 gated；无 FeatureType/UI/evaluator；
- 无连续性 G0/G1/G2/G3 的完整边界条件/偏差显示；
- 无 Curves/Surfaces list、无 Approximate 参数组、无 Routing Curve 表；
- 无 Constrained Surface 点/网格拟合/偏差；无 Mutual Trim；
- 曲线工具不能为 Loft/Boundary/Sweep 提供完整 profile/guide/path；
- ADR-MAP-10 已登记曲面连续性与 offset 鲁棒性高风险；
- 能力账本 2 行 gated；无 partial/full；
- 矩阵将 F-10 全部定为 P1-B。

**目标**：把 F-10 两族推进为 P1-B 可验收能力：

1. **Surface 7**：Offset Surface；Boundary Surface（U/V 多 profile + 7 边界条件）；
   Fill（闭合边界 + 每边 Position/Tangency/Curvature + Guides Sampled/Precise）；
   Move Boundary（Blind/Up to face/part/surface/vertex + Maintain curvature）；
   Ruled Surface（Normal/Tangent/Aligned/Angled + vertex overrides + corner types）；
   Mutual Trim（两组/Keep opposite/Merge）；Constrained Surface（points/mesh/
   tolerance/optimize/deviation）；
2. **Curve 11**：Projected（Two sketches/Curve to face）；3D Fit Spline；Bridging
   （G0/G1/G2/G3 + magnitude/bias）；Composite；Intersection；Trim/Extend；
   Isocline；Offset Curve（Geodesic/Euclidean + scope）；Isoparametric；
   Edit Curve（Approximate/Elevate/Planarize/Control points）；Routing Curve；
3. **1:1**：UI 字段/默认/单位/禁用/选择/预览/失败/Curves-Surfaces list；
4. **证据**：W0-B live、几何/连续性/偏差 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| Z1 | Offset Surface：faces/surfaces/regions、distance/反向/0 复制/多面一张/记忆；1:1 | E0/E1/E2/E3/E4/E5 |
| Z2 | Boundary Surface：New/Add、U/V 多 profile、7 边界条件/Magnitude/Faces、isocurves/Merge；1:1 | E0/E1/E2/E3/E4/E5 |
| Z3 | Fill：闭合边界、每边 Position/Tangency/Curvature、Guides Sampled/Precise、Add 成体；1:1 | E0/E1/E2/E3/E4/E5 |
| Z4 | Move Boundary：Tangent propagation、Blind/UpTo face-part-surface-vertex、负距离/Offset/Reverse/Maintain curvature；1:1 | E0/E1/E2/E3/E4/E5 |
| Z5 | Ruled Surface：4 类型/Angle/Distance/Reference faces/Vertex overrides/cubic/Ruled lines/Corner types；1:1 | E0/E1/E2/E3/E4/E5 |
| Z6 | Mutual Trim：两组/Keep opposite/Merge/Surfaces list；1:1 | E0/E1/E2/E3/E4/E5 |
| Z7 | Constrained Surface：points/mesh/Normal-MC-Flip/Tolerance/Optimize/Deviation；1:1 | E0/E1/E2/E3/E4/E5 |
| Z8 | Curve 创建：Projected/3D Fit/Bridging/Composite/Intersection/Isocline；1:1 | E0/E1/E2/E3/E4/E5 |
| Z9 | Curve 编辑：Trim-Extend/Offset-Curve/Isoparametric/Edit-Curve/Routing-Curve；1:1 | E0/E1/E2/E3/E4/E5 |
| Z10 | UI 1:1：字段/默认/单位/禁用/选择/预览/失败/Curves-Surfaces list/表格 | E2/E3 |
| Z11 | 失败/零写/undo/redo/push/冷开；连续性/偏差 oracle | E0/E2/E5/E4 |
| Z12 | Onshape live：W0-B F-10-01/02 字段/默认/禁用/选择/预览/失败/list | E3 |
| Z13 | 200/1000 特征、大曲面/曲线/拟合性能；不阻塞事件循环 | E6（数值待批） |

**F-10 边界**：本 AIRR 覆盖 7 曲面 + 11 曲线工具；**基础造体**归 F-2；
**Blend/Draft**归 F-3；**Pattern/Mirror/Boolean/Split**归 F-5；**Wrap/Emboss/
Decal**归 F-6；**钣金/框架**归 F-11；**MBD**归 F-12。F-10 为 P1-B，不在 P1-A
实现波次。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-10-01/02` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Surface 7 | Offset/Boundary（7 边界条件）/Fill（每边连续性/Guides）/Move Boundary（End/Offset/Maintain）/Ruled（4 类型/corner/overrides）/Mutual Trim（Keep opposite/Merge）/Constrained（points-mesh/Tolerance/Optimize/Deviation） |
| Curve 11 | Projected（Two sketches/Curve to face）/3D Fit（vertices-edges/Closed/direction）/Bridging（G0-G3/magnitude-bias）/Composite/Intersection/Trim-Extend/Isocline/Offset（Geodesic-Euclidean/Scope）/Isoparametric/Edit（Approximate-Elevate-Planarize-Control）/Routing（points/CSV/bend/target length/table） |

> FreeCAD Surface/Curves WB 仅提供部分造面/曲线算法，且无 Onshape 的完整边界
> 条件、G3 Bridging、Constrained Surface、Routing Curve、Curves/Surfaces list；
> 不得把 FreeCAD 的默认/禁用/错误当规范。Onshape 的字段/默认/预览/失败以 live
> 为准。

### 1.4 非目标

- F-10 不进入 P1-A 实现波次；不实现 F-11/F-12/F-16。
- 不在内核/许可未批准前实现曲面/曲线工具或 gated→full。
- 不把 FreeCAD Surface/Curves WB 当规范；不复制 LGPL 代码。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/P1-B/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-10 参数/契约 | 无/ gated | `packages/shared/src/rpc/` | 新建（S5/ADR） |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI（无 F-10） | `packages/shared/src/modeling/gs-feature-spi.ts` | 新类型/输出另立 |
| 私有 modeling-server | F-10 evaluator | 无/gated | 仓外私有 | 新建 |
| 私有 modeling-server | 曲面/曲线内核 | ACIS Modeler+Polyhedra；offset/continuity/fit | 仓外私有 | 复用；高风险 spike/ADR |
| luban-cad/apps/web | F-10 UI | 无/gated | `apps/web/src/modules/part-studio/` | 新建 |
| luban-cad/packages/viewer | 显示/选择 | 曲面/曲线显示/选择/等参线 | `packages/viewer/` | 复用/扩展 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/显示 | `BriefcaseTxns`、iTwin WebGL | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 可能 native API；另立 ADR |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD Surface/Curves WB | 算法参考 | 部分造面/曲线 | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-10-01/02 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Offset/Boundary/Fill | 无/gated | 低 | **内核/许可 ADR 后新建** | 连续性/边界条件/guide | ACIS/许可 |
| Move Boundary/Ruled | 无/gated | 低 | **内核/许可 ADR 后新建** | End/Offset/corner/overrides | ACIS/许可 |
| Mutual Trim/Constrained | 无/gated | 低 | **内核/许可 ADR 后新建** | 两组修剪/拟合/偏差 | ACIS/许可 |
| 11 曲线工具 | 无/gated | 低 | **内核/许可 ADR 后新建** | 投影/拟合/桥接/等参/编辑 | ACIS/许可 |
| Approximate/偏差 | 无/部分 | 低 | **新建** | degree/控制点/tolerance/deviation | 自研 |
| Curves/Surfaces list | 无 | 低 | **新建** | eye/右键/表格；非特征显隐 | 自研 |
| 参考实现 | FreeCAD | 中（算法） | **仅参考** | 无完整 1:1 语义 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Offset Surface | distance/反向/0 复制/多面一张/记忆 | faces/surfaces/regions | 退化/offset 失败 |
| Boundary Surface | New/Add；U/V 多 profile；7 条件；Magnitude/Faces；isocurves/Merge | 边/曲线/profile | 不相连/条件不符/失败 |
| Fill | 闭合边界；每边 Position/Tangency/Curvature；Guides Sampled/Precise；Add 成体 | 边/曲线/相邻面/guide | 开口/guide 相交/失败 |
| Move Boundary | Tangent propagation；Blind/UpTo；负距离/Offset/Reverse/Maintain curvature | 曲面/边界边 | 不可延伸/失败 |
| Ruled Surface | Normal/Tangent/Aligned/Angled；Angle/Distance；Reference faces；Vertex overrides；Corner types | 边/草图/曲线/方向/点/MC | 方向无效/互穿/失败 |
| Mutual Trim | 两组/Keep opposite/Merge | 两组曲面 | 不相交/失败 |
| Constrained Surface | points/mesh/Normal-MC-Flip/Tolerance/Optimize/Deviation | 顶点/网格/面 | 拟合失败/偏差超限 |
| Projected | Two sketches/Curve to face；Normal/Direction | 草图/边/目标面 | 不相交/失败 |
| 3D Fit Spline | Vertices/Edges；Closed/direction/magnitude/curvature；Reorder | 顶点/边/线/MC | 不相切/退化/失败 |
| Bridging | Start/End/faces/MC；G0-G3；control points/magnitude/bias | 点/顶点/面/MC | 连续性不可达/失败 |
| Composite | 相接边/草图/曲线；多条 | 边/曲线 | 不相接/重叠/失败 |
| Intersection | Group1/2；曲线；工具限制 | 曲面/面/平面/零件 | 不相交/失败 |
| Trim/Extend | UpTo entity/MC；Help point；Opposite；Curvature/Tangent | 曲线/面/边/平面/MC | 不相交/草图未复合/失败 |
| Isocline | 面/方向/角度；Split | 面/方向 | 无等斜线/失败 |
| Offset Curve | Geodesic/Euclidean；Gap Linear/Round；Scope Offset/Extend/Extend+Split；Targets | 边/面 | 分支/退化/失败 |
| Isoparametric | U/V；Equal spacing/Count；Location/点/MC；滚轮步进 | 面/曲面/点/MC | 越界/失败 |
| Edit Curve | Approximate/Elevate/Planarize/Control points；固定层级 | 草图/曲线/平面/MC | 不连续/失败 |
| Routing Curve | Interpolated/Polyline；Bend/Target length；Vertex/Curve/CSV；Segments/Orthogonal；Table | 点/边/CSV/MC | 重叠点/长度不可达/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F10-01 | Offset/Boundary/Fill | 内核/许可 ADR/spike | Z1/Z2/Z3 |
| F10-02 | Move Boundary/Ruled | 内核/许可 ADR/spike | Z4/Z5 |
| F10-03 | Mutual Trim/Constrained | 内核/许可 ADR/spike | Z6/Z7 |
| F10-04 | Curve 创建 6 工具 | 内核/许可 ADR/spike | Z8 |
| F10-05 | Curve 编辑 5 工具 | 内核/许可 ADR/spike | Z9 |
| F10-06 | Curves/Surfaces list/Approximate/偏差/UI | S7 | Z10 |
| F10-07 | 失败/undo/冷开/性能/连续性 oracle | S2/S8 | Z11/Z13 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-10 参数/类型/输出；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 18 工具 UI/Curves-Surfaces list/表格/偏差显示 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 曲面/曲线/等参线/偏差显示/选择 | 无 | 无 | 视觉/几何回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 曲面/曲线内核（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-10 evaluator/参数/曲线表/偏差 | params v2；类型/输出 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：F-10 新类型 gated；旧文档只读；不批量改写。
- **发布**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/内核 spike。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-10 params 是设计事实；曲面/曲线是
  派生实体（body/curve）；Approximate 生成新曲线需保留源/新参数；Curves/
  Surfaces list 是视图，不是第二事实源。
- **schema/迁移**：F-10 新类型/字段需 manifest/schema/ADR；Boundary 7 条件/
  Bridging G3/Routing 表/Constrained 偏差；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组 S2-06；
  Approximate/Trim/Offset 的源/结果身份稳定。
- **许可/安全**：曲面/曲线内核/许可待 ADR；不得假成功/静默 fallback；日志不含
  私有路径/native 证据；点云/网格/CSV 数据按资产权限处理。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-10 preview/commit/rebuild、大曲面/曲线/拟合/偏差/200/1000；p50/p95/内存/
  取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；连续性/偏差/等参线显示；
  Surface/Curves list 显隐；无视觉基线前先采 Onshape live。
- 大点云/网格/CSV/拟合可取消；偏差显示 LOD/阈值；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：F-10 参数/模式/连续性/偏差/Approximate/失败；旧参数兼容。
- **StandaloneDb**：18 工具模式矩阵；连续性/边界条件/Guides/Corner/Trim/Offset/
  Routing；失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每主要模式至少一条；W0-B 证据绑定；push/冷开；worker/
  native；几何/连续性/偏差 oracle。
- **Onshape live 1:1**：F-10-01/02 字段/默认/禁用/选择/预览/失败/list；E3。
- **几何 oracle**：bbox/体积（若成体）/曲线数/端点/连续性 gap/G0-G3/偏差值；
  容差按 STATUS-DEFINITIONS。
- **失败注入**：开口/guide 相交/方向无效/互穿/拟合失败/偏差超限/内核失败；
  零写/fail-closed。
- **known-red/残余**：F-10 全 gated；无 Curves/Surfaces list；无连续性/偏差；
  内核未 spike；无 full。

---

## 8. 回滚与发布

- **回滚方式**：F-10 flags/gated 类型；旧参数路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；类型/输出版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native/点云证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/内核 spike。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-10-01/02 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（7+11 工具类型/内核/连续性/偏差/Curves-Surfaces list/RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Surface 7 的连续性/边界条件/Merge/Corner/Constrained 偏差 live 语义；内核
   spike 结论。
2. Curve 11 的 G3/Approximate/Planarize/Routing 表/CSV/总长变量语义；曲线
   身份/源保留。
3. Curves/Surfaces list 与 Feature list 的显隐/选择/下游消费；ports/输出。
4. 曲面/曲线作为 profile/guide/path 与 F-2/F-5/F-6 的接口。
5. 内核/许可、点云/网格/CSV 资产权限；200/1000 性能。
6. UI 1:1/Final/错误/偏差显示；W0-B 不可采集时 blocked-evidence。
7. RPC bump/新类型/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-10 18 工具完成；全部 gated，无 evaluator/UI/内核。
- 不宣称 FreeCAD Surface/Curves WB 是 Onshape 规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
