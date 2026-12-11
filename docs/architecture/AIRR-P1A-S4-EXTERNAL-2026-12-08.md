# AIRR — P1-A S4 草图外部引用于投影子域（Use / Intersection / Pierce / externalRefs）

- 标题：P1-A S4 外部引用与投影（同文档边/轮廓边/面/曲面 → 草图；Use/
  Intersection/Pierce；sourceRevision pin；缺失/翻转/更新 fail-closed）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-G10` External refs/projection、`SK-K11` Pierce、`SK-K17`
  Intersection、`SK-E10` Use/Project（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（externalRefs/update/reselect、silhouette 投影、Intersection/
  Pierce 约束、linked/version 以后、RPC/schema）**。ADR-MAP-15（MAP15-D11/
  CH-S3-05）已冻结 externalRefs 方向；本 AIRR 只评审 **S4 外部引用子域实现
  就绪性**；linked/version 明确后续，不在本 AIRR。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的验收必须包含 W0-A `SK-E10/K11/K17/G10`
> Onshape live 证据；FreeCAD ExternalGeometry 仅实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **不适用** | Conic/Slot 是本草图实体/关系，不是外部引用；可被 Use 的几何仍按 externalRefs 规则处理。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | Text 不参与外部引用/投影；provider 归 S4-ENTITIES。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **不适用** | relation-owned 实例归 S4-EDIT；外部引用不生成 relation 实例。 |
| D-R4 auto-driven + 提示/回执 | **不适用** | 尺寸驱动策略归 S4-DIMENSIONS。 |
| D-R11 Intersection/Quadrant 新 kind | **适用（Intersection 部分）** | Intersection 既是外部交线派生又是新约束 kind：S4X-02/S4X-A3/A7 明确开放曲线 Pierce、闭合曲线 Intersection、随几何更新、无交/退化 fail-closed；Quadrant 不属外部引用。schema 见 `ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md`（Draft）。 |
| D-R12 G1 现在 / G2-G3 能力门 | **部分适用** | 若 Curvature/Flow 选择外部边参与连续性约束，G2/G3 仍受 S3 能力门限制，未通过保持 gated；本 AIRR 不单独启用。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 迁移/snapshot 归 S4-MIGRATION。 |

**证据状态（2026-12-08）**：本 AIRR 相关 SK-E10/K11/K17/G10 全部
`not-collected`（reviewed=0）；全局 145 行为 `reviewed=5` /
`not-collected=140` / `accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：K error/undo、C13 invalid/high rho、C20 expression/exact font。
未 accepted 不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

外部引用让草图跟随模型几何；当前产品面：

- Use/Project 有 `SketchUseOverlay`/projection partial；同文档边/轮廓边；
- Intersection gated（SK-K17）；Pierce 仅 line/arc；spline/ellipse fail-closed；
- `SketchExternalRef` 已有 derivation（project/intersect/use/import）、source
  （PersistentRef/QuerySpec）、sourceRevision pin、resolutionState（resolved/
  stale/ambiguous/unsupported）、entityToSource；14 fail-closed 码部分；
- 缺失/方向翻转/更新/重选/ambiguous/unsupported 行为不完整；
- 跨草图引用蓝色背景、Constraint manager Mode External/In context、Hide
  external references 部分；
- linked/version 未实现（显式后续）；
- 能力账本 4 行 U/M/P；无 full。

**目标**：把外部引用推进为 P1-A 可验收能力：

1. **Use**：同文档零件/草图边、边集、轮廓边（silhouette）投影；悬停预览；
   silhouette 无预选、悬停面；仅可追踪轮廓边；圆柱/圆锥/圆环/球/拉伸曲面/
   单轮廓边曲面；自交 fail-closed；不约束轮廓边端点；不自动抽边/缝合；几何
   类型改变 fail-closed；
2. **Intersection**：面/曲面与草图平面交线；开放曲线端点 Pierce、闭合曲线
   Intersection；随几何更新；
3. **Pierce**：草图点/曲线 + 外部边穿平面交点；边必须穿过；line/arc 支持；
   spline/ellipse fail-closed；
4. **externalRefs**：derivation/source/sourceRevision/config/resolutionState/
   entityToSource；PersistentRefV2 绑定；缺源/缺口/翻转/stale/ambiguous/
   unsupported fail-closed；更新/重选/隐藏；
5. **UI/诊断**：Use 下拉/Intersection/Pierce、快捷键、蓝色背景、External/
   In context 筛选、Hide external references；
6. **边界**：linked/version 显式后续；DXF/DWG/Image 导入不在本 AIRR；
7. **证据**：W0-A 四行、真栈、几何/Region oracle、5k 性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4X-A1 | Use 边/边集/轮廓边、悬停预览、选面全轮廓、单边选择；1:1 | E0/E1/E2/E3/E5 |
| S4X-A2 | Use 限制：可追踪 silhouette、圆柱/圆锥/圆环/球/拉伸/单轮廓；自交/类型变化/端点 fail-closed；1:1 | E0/E1/E2/E3/E5 |
| S4X-A3 | Intersection：面/曲面 ∩ 草图平面；开放 Pierce/闭合 Intersection；更新；1:1 | E0/E1/E2/E3/E5 |
| S4X-A4 | Pierce：边穿平面、line/arc、spline/ellipse fail-closed、Shift+g；1:1 | E0/E1/E2/E3/E5 |
| S4X-A5 | externalRefs：PersistentRef/sourceRevision/config/resolutionState；缺源/翻转/stale/ambiguous/unsupported；无 head fallback | E0/E1/E2/E5 |
| S4X-A6 | 诊断：蓝色背景、Constraint manager External/In context、Hide external references；1:1 | E2/E3 |
| S4X-A7 | 自动 Use/Intersection/Pierce 约束/provenance；不隐藏引用 | E0/E1/E2/E3 |
| S4X-A8 | UI 1:1：入口/下拉/快捷键/悬停/失败文案 | E2/E3 |
| S4X-A9 | 失败/零写/undo/redo/冷开/迁移；更新/重选/删除 | E0/E2/E5 |
| S4X-A10 | Onshape live：W0-A SK-E10/K11/K17/G10 字段/默认/禁用/失败 | E3 |
| S4X-A11 | 几何/Region oracle：投影曲线/交线/交点/闭合/区域；容差按 STATUS-DEFINITIONS | E4 |
| S4X-A12 | 5k 约束/1k 实体投影/更新 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 外部边界**：本 AIRR 覆盖同文档边/轮廓边/面/曲面与 externalRefs；
**linked document/version/config 外部引用显式后续**（D6 只同文档）；**DXF/DWG/
Image 导入**不在本 AIRR；**约束规则**归 S4-constraints；**诊断面板**归
S4-diagnostics；**Region 输出**归 S4-output；**迁移**归 S4-migration。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-E10/K11/K17/G10` 必须 `accepted` 或 `blocked-evidence`：

| 工具/行 | 需要采集的 live 行为 |
|---|---|
| Use | 入口/快捷键/边/边集/轮廓边/悬停预览/选面/silhouette 预选/自交/类型变化/端点 |
| Intersection | Use 下拉/平面相交/面曲面/更新/开放 Pierce/闭合 Intersection |
| Pierce | 选择/边穿平面/line-arc-spline-ellipse/失败文案/Shift+g |
| External refs | 蓝色背景/External-In context/Hide/缺失/翻转/stale/ambiguous/unsupported/更新/重选；linked/version 仅记录后续 |

> FreeCAD ExternalGeometry 仅实现参考；其 projection/失败语义不作规范；Onshape
> 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- 不实现 linked document/version/config 外部引用（显式后续）。
- 不实现 DXF/DWG/Image 导入；不实现约束/诊断/Region 输出/迁移子域。
- 不静默重绑/删除失败引用；不把 head/latest 当变体。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | externalRefs/派生/状态 | `SketchExternalRef`/14 码/derivation/state | `packages/shared/src/modeling/sketch-ir.ts` | 复用/扩展 |
| 私有 modeling-server | 投影/交点/解析/更新 | use/projection partial；intersection gated | 仓外私有 | 扩展 |
| luban-cad/apps/web | Use/Intersection/Pierce UI | Use partial；Intersection gated | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展 |
| luban-cad/packages/viewer | 高亮/预览/蓝色背景 | 装饰件/选择 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D 投影） |
| FreeCAD Sketcher | 外部几何参考 | ExternalGeometry | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A 四行 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Use/Project | 现有 projection | 中 | **扩展** | silhouette/边集/选面/限制 | MIT/自研 |
| Intersection | 无/gated | 低 | **新建/ADR** | 面/曲面 ∩ 平面 | 自研 |
| Pierce | 现有 line/arc | 中 | **扩展/fail-closed** | spline/ellipse | 自研 |
| externalRefs | shared 已有 | 高 | **复用** | PersistentRef/pin/state | MIT/自研 |
| 更新/重选/翻转 | 部分 | 中 | **扩展** | stale/ambiguous/unsupported | 自研 |
| 诊断/蓝色背景 | 部分 | 中 | **扩展** | External/In context/Hide | MIT |
| linked/version | 无 | 无 | **后续** | 不在本 AIRR | 不适用 |
| 参考实现 | FreeCAD | 中 | **仅参考** | 无 1:1 UI/状态 | LGPL/需 Legal |

### 3.2 外部/投影矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Use | 边/边集/轮廓边/悬停预览/选面全轮廓 | 同文档零件/草图边/面 | silhouette/自交/类型变化/端点 |
| Intersection | 面/曲面 ∩ 草图平面 | 面/曲面 | 不相交/退化/失败 |
| Pierce | 点/曲线 + 外部边穿平面 | 草图实体/外部边 | 不穿平面/spline-ellipse fail |
| externalRefs | derivation/source/pin/config/state/entityToSource | PersistentRef/QuerySpec | 缺源/翻转/stale/ambiguous/unsupported |
| 诊断 | 蓝色背景/External/In context/Hide | 约束/引用 | 缺失/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4X-01 | Use 边/轮廓边/悬停/选面 | S1/S3/S7 | S4X-A1/A2 |
| S4X-02 | Intersection/Pierce 约束/更新 | S1/S3/ADR | S4X-A3/A4 |
| S4X-03 | externalRefs 持久化/状态/更新/重选 | S1/S2 | S4X-A5/A9 |
| S4X-04 | 诊断/蓝色背景/External/Hide | S7 | S4X-A6 |
| S4X-05 | 自动 Use/Intersection/Pierce provenance | S1/S3 | S4X-A7 |
| S4X-06 | UI/失败/undo/冷开 | S2/S7 | S4X-A8/A9 |
| S4X-07 | W0-A/真栈/oracle/5k | S8 | S4X-A10/A11/A12 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | externalRefs/derivation/state/绑定；RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Use/Intersection/Pierce UI/蓝色背景/错误 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 投影预览/高亮/背景 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 投影/交点/解析/更新/状态 | externalRefs schema；ADR | 无 native（S3 worker） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；externalRefs 旧字段只读；linked/version 后续；不批量
  改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` externalRefs/投影实体/约束是事实；
  投影曲线/交点/Region 是派生；sourceRevision 必须 pin；无 head/latest fallback。
- **externalRefs**：derivation（project/intersect/use/import）、source
  （PersistentRef/QuerySpec）、sourceRevision、sourceConfigId、resolutionState
  （resolved/stale/ambiguous/unsupported）、entityToSource；缺失/翻转/更新
  fail-closed；禁止静默重绑；v2 新写入必须 PersistentRefV2，legacy
  externalRefId 只读。
- **schema/迁移**：externalRefs/derivation/state/Intersection/Pierce；旧 v1
  只读；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：`applySketchEdit` 一批一 EditTxn；source 更新/重选/删除；失败
  零写；preview 零写；undo/组 S2-06。
- **身份**：S1 PersistentRef/外部引用/实体；方向翻转/歧义不得命中错误拓扑。
- **许可/安全**：无新增内核/许可；不得假成功/静默 fallback；日志不含私有路径/
  拓扑证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 5k 约束/1k 实体投影/更新；p50/p95/内存/取消；数值待 Owner。
- 预览：悬停投影线/高亮/蓝色背景/外部引用；无视觉基线前先采 Onshape live。
- 投影/解析 O(1)/O(log n)；不阻塞事件循环；大投影可取消。

---

## 7. 测试证据

- **单元/契约**：externalRefs 四 derivation/四 state/14 码；PersistentRef 绑定；
  旧 v1 dual-read。
- **StandaloneDb**：Use/Intersection/Pierce create/update/delete/冷开；缺失/翻转/
  stale/ambiguous/unsupported；失败零写；旧 fixture。
- **真栈 e2e**：Use silhouette/选面/限制；Intersection 开放闭合；Pierce line/arc/
  spline/ellipse；W0-A 证据绑定；push/冷开。
- **Onshape live 1:1**：SK-E10/K11/K17/G10 字段/默认/禁用/失败；E3。
- **几何/Region oracle**：投影曲线/交线/交点/闭合/区域；容差按 STATUS-
  DEFINITIONS。
- **失败注入**：无源/不穿平面/自交/类型变化/歧义/unsupported/求解失败；零写/
  fail-closed。
- **known-red/残余**：Use partial；Intersection gated；Pierce line/arc only；
  linked/version 未实现。

---

## 8. 回滚与发布

- **回滚方式**：外部引用 flags/v1 只读路径；Intersection gated；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；externalRefs 版本化；不批量
  改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-E10/K11/K17/G10 全部 not-collected（reviewed=0）；全局 reviewed=5 / not-collected=140 / accepted=0**（Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font；未 accepted 不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（externalRefs/update/reselect、silhouette、Intersection/Pierce、
  linked/version 后续、RPC/schema）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. silhouette 可追踪性/自交/选面全轮廓/类型变化 fail-closed 的 live 语义。
2. Intersection 面/曲面、开放 Pierce/闭合 Intersection 约束映射/更新。
3. Pierce 对 spline/ellipse 的支持/不穿平面失败文案。
4. externalRefs 的 pin/config/update/重选/stale/ambiguous/unsupported 行为。
5. linked/version 后续的时间线与 D6 边界；DXF/DWG/Image 不在本 AIRR。
6. 蓝色背景/External-In context/Hide 的 1:1；5k 性能；W0-A 不可采集时
   blocked-evidence；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 Use/Intersection/Pierce/externalRefs 完成；Intersection gated、
  Pierce line/arc only、linked/version 未实现。
- 不宣称 FreeCAD ExternalGeometry 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
