# AIRR — P1-A F-3 Blend / Draft 特征族（Fillet/Face Blend/Chamfer/Draft/Body Draft）

- 标题：P1-A Blend / Draft 特征族（圆角/面混合/倒角/拔模/整体拔模的完整模式与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-3；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-3-01` Fillet、`F-3-02` Face Blend、`F-3-03` Chamfer、`F-3-04`
  Draft、`F-3-05` Body Draft；以及 `F-13-01`/`F-14-01`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除非内核能力暴露）
- 是否需要 ADR：**是（Face Blend/Body Draft 新类型、内核能力、许可、失败语义）**。
  ADR-MAP-10（kernel capability matrix，五类高风险 spike）、ADR-MAP-01/07/08、
  ADR-MAP-19/20 已冻结方向；本 AIRR 只评审 **F-3 实现就绪性**。Face Blend/
  Body Draft 新 FeatureType、内核能力或许可例外必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 5 工具验收必须包含 Onshape live（W0-B
> F-3-01..05）与几何 oracle；FreeCAD Fillet/Chamfer/Draft 仅算法参考（无 Face
> Blend/Body Draft）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/曲面/blend 等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-3 是特征建模的高风险区；当前产品面：

- Fillet/Chamfer/Draft 有 FeatureType/UI/evaluator，但全部 `partial`；
- Fillet UI 的全圆角/不对称/部分圆角/可变圆角/允许边溢出/平滑圆角全部 disabled；
- Face Blend gated；Body Draft 无 FeatureType/实现；
- Chamfer 模式/逐边/面边混合不完整；Draft 中性面/分型线/tangent propagation 不完整；
- 能力账本 5 行 `partial`；无 full；
- FreeCAD Fillet/Chamfer/Draft 可作算法参考；无 Face Blend/Body Draft；不可作规范；
- ADR-MAP-10 已登记 blend 溢出/变半径/全圆角、分模线/整体拔模/等倾线等高风险
  spike；本 AIRR 必须先完成这些 spike/ADR。

**目标**：把 F-3 五工具推进为 P1-A 可验收能力：

1. **Fillet**：radius/width、Conic Rho、Curvature Magnitude、Variable/Partial/
   Full round、asymmetric、edge overflow、keep edges、smooth corners、exclude
   corners、face/edge selection；
2. **Face Blend**：Rolling ball/Swept profile、hold lines、cliff edges、caps、
   limits；新 FeatureType/内核能力 ADR；
3. **Chamfer**：equal distance/two distances/distance-angle、face/edge mix、
   per-edge、partner coedge、失败；
4. **Draft**：neutral face/parting line、direction、angle、tangent propagation、
   add step；
5. **Body Draft**：整体拔模、neutral face/isocline；新 FeatureType/内核 ADR；
6. **1:1**：UI 字段/默认/禁用/选择/预览/失败/树；
7. **证据**：W0-B live、几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| C1 | Fillet 全矩阵：radius/width、Conic Rho、Curvature Magnitude、Variable/Partial/Full round、asymmetric、overflow、keep edges、smooth/exclude corners；1:1 | E0/E1/E2/E3/E4/E5 |
| C2 | Face Blend：Rolling ball/Swept profile、hold lines、cliff edges、caps、limits；新类型/内核 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| C3 | Chamfer：equal/two distances/distance-angle、face/edge mix、per-edge、partner coedge；1:1 | E0/E1/E2/E3/E4/E5 |
| C4 | Draft：neutral face/parting line、direction、angle、tangent propagation、add step；1:1 | E0/E1/E2/E3/E4/E5 |
| C5 | Body Draft：整体拔模、neutral face/isocline；新类型/内核 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| C6 | 边/面引用：稳定选择、范围/链、失败/缺失 fail-closed；与 S1/S2 一致 | E0/E1/E2 |
| C7 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| C8 | 几何 oracle：volume/centroid/bbox/实体数/面边数；容差按 STATUS-DEFINITIONS | E4 |
| C9 | Onshape live：W0-B F-3-01..05 字段/默认/禁用/预览/失败/树 | E3 |
| C10 | 200/1000 特征、复杂边链/大模型性能；不阻塞事件循环 | E6（数值待批） |

**F-3 边界**：本 AIRR 覆盖 5 工具的参数/几何/UI/失败/树/引用；**直接编辑**
（Delete/Replace/Modify Face/Fillet）归 F-7；**曲面/曲线**归 F-10；**Pattern/Boolean**
归 F-5；**Body Draft 与 Face Blend 的新 FeatureType**需 S5/ADR。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-3-01..05` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Fillet | 半径/宽度、Conic Rho、Curvature Magnitude、Variable/Partial/Full round、asymmetric、overflow、smooth/exclude corners、面/边选择、失败 |
| Face Blend | Rolling ball/Swept profile、hold lines、cliff edges、caps、limits、选择、失败 |
| Chamfer | 等距/双距离/距离-角度、面/边混合、逐边、partner coedge、失败 |
| Draft | 中性面/分型线、方向、角度、tangent propagation、add step、失败 |
| Body Draft | 整体拔模、中性面/isocline、选择、失败 |

> FreeCAD Fillet/Chamfer/Draft 的 OCCT 算法/失败模式只作**实现参考**；其无 Face
> Blend/Body Draft、无 Onshape 的 variable/partial/full round/overflow 语义；
> 不得把 FreeCAD 的禁用/默认/错误当规范。Onshape 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- 不实现 F-2/F-4/F-5/F-7/F-10；不实现曲面/钣金/MBD/配置。
- 不把 Face Blend/Body Draft 在 kernel/license 未批准前实现或 gated→full。
- 不实现完整多输出/ports（S2-02/S2-07）；只按接口消费。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-3 参数/契约 | Fillet/Chamfer/Draft params；无 Face Blend/Body Draft FeatureType | `packages/shared/src/rpc/` | 复用/扩展（新类型 S5/ADR） |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI（fillet/chamfer/draft 字段/outputs） | `packages/shared/src/modeling/gs-feature-spi.ts` | 复用契约；新类型另立 |
| 私有 modeling-server | F-3 evaluator | Fillet/Chamfer/Draft partial；Face Blend/Body Draft 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 内核/SolidKernel | ACIS Modeler+Polyhedra；blend/draft 能力 | 仓外私有 | 复用；Face Blend/Body Draft 待 ADR |
| luban-cad/apps/web | F-3 UI | Fillet/Chamfer/Draft 对话框；大量 disabled；Face Blend gated；Body Draft 无 | `apps/web/src/modules/part-studio/dialogs/` | 扩展：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 预览/边面选择 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（除非 Face Blend/Body Draft 暴露） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD PartDesign | 算法参考 | Fillet/Chamfer/Draft | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-3-01..05 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Fillet | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 有基础圆角；补 variable/partial/full round/conic/overflow/smooth | MIT/自研 |
| Face Blend | 无/gated | 低 | **内核/许可 ADR 后新建** | 需要 rolling ball/swept profile/hold lines/caps/limits | ACIS/许可 |
| Chamfer | 现有 | 中 | **扩展** | 补双距离/距离-角度/面边混合/逐边/partner | MIT/自研 |
| Draft | 现有 | 中 | **扩展** | 补中性面/分型线/tangent propagation/add step | MIT/自研 |
| Body Draft | 无 | 无 | **内核/许可 ADR 后新建** | 整体拔模/isocline；FreeCAD 无 | ACIS/许可 |
| 边/面引用 | S1 TopologyRef/S2 ports | 中 | **消费 S1/S2** | 稳定选择/链/失败关闭 | 自研 |
| 参考实现 | FreeCAD Fillet/Chamfer/Draft | 中-高（算法） | **仅参考** | 借算法/失败模式；不借无 Face Blend/Body Draft | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Fillet | radius/width、Conic Rho、Curvature Magnitude、Variable/Partial/Full round、asymmetric、overflow、keep edges、smooth/exclude corners | 边/面/链/切向连续 | 非 G1 边、过大半径、相交/溢出、面边混合 |
| Face Blend | Rolling ball/Swept profile、hold lines、cliff edges、caps、limits | 两侧面/边/hold lines | 不连续/失败/限制 |
| Chamfer | equal distance/two distances/distance-angle、face/edge mix、per-edge | 边/面/链 | partner coedge/过大/相交 |
| Draft | neutral face/parting line、direction、angle、tangent propagation、add step | 拔模面/中性面/分型线 | 过陡/零角/相交/失败 |
| Body Draft | 整体拔模、neutral face/isocline | 面/中性面/方向 | 不可拔模/相交/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F3-01 | Fillet 全矩阵（参数/UI/几何/选择/失败） | S1/S2/S5/S7；kernel spike | C1/C9 |
| F3-02 | Face Blend：内核/许可 ADR；如批准实现 | Legal/ADR/kernel | C2/C9 |
| F3-03 | Chamfer 全矩阵 | S1/S2/S5/S7 | C3/C9 |
| F3-04 | Draft 全矩阵 | S1/S2/S5/S7 | C4/C9 |
| F3-05 | Body Draft：内核/许可 ADR；如批准实现 | Legal/ADR/kernel | C5/C9 |
| F3-06 | 边/面引用/链/失败关闭 | S1/S2 | C6 |
| F3-07 | 失败/undo/冷开/性能 | S2/S8 | C7/C10 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-3 参数/端口；Face Blend/Body Draft 新类型（若批准）；RPC bump（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Fillet/Chamfer/Draft UI 全矩阵；Face Blend/Body Draft gated | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览/边面选择/显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Face Blend/Body Draft 内核能力（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-3 evaluator/参数/端口/writeback | feature params v2；schema ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 Fillet/Chamfer/Draft 参数兼容；Face Blend/Body Draft gated/blocked；
  不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-3 params 是设计事实；几何是派生；
  边/面引用按 S1/S2。
- **schema/迁移**：F-3 params v1/v2；Face Blend/Body Draft 新类型（若批准）需
  manifest/schema/ADR；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组按 S2-06。
- **许可/安全**：Face Blend/Body Draft 内核/许可待 ADR；不得假成功/静默 fallback；
  日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-3 preview/commit/rebuild、复杂边链/大模型/200/1000；p50/p95/内存/取消；
  数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；iTwin 显示；无视觉基线变更前
  先采 Onshape live。
- 边/面选择/链/高亮性能；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：F-3 params/模式/选择/失败；Face Blend/Body Draft gated；旧参数
  兼容。
- **StandaloneDb**：5 工具模式矩阵；失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每模式至少一条；W0-B 证据绑定；push/冷开；worker/native；
  几何 oracle。
- **Onshape live 1:1**：F-3-01..05 字段/默认/禁用/选择/预览/失败/树；E3。
- **几何 oracle**：volume/centroid/bbox/面边数；容差按 STATUS-DEFINITIONS。
- **失败注入**：非 G1/过大半径/overflow/相交/draft 不可拔模/许可/内核失败；零写/
  fail-closed。
- **known-red/残余**：F-3 全 partial；Face Blend/Body Draft 缺失；UI 大量 disabled。

---

## 8. 回滚与发布

- **回滚方式**：F-3 flags/旧参数路径；Face Blend/Body Draft gated/blocked；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；不批量改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-3-01..05 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Face Blend/Body Draft 新类型/内核/许可；F-3 参数/端口）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Face Blend 内核能力/许可；Rolling ball/Swept profile/hold lines/caps/limits 的
   Onshape live 语义。
2. Body Draft 内核/许可；neutral face/isocline 的 live 语义。
3. Fillet variable/partial/full round/conic/overflow/smooth 的 live/几何 oracle。
4. Chamfer 面边混合/逐边/partner coedge 的 live 语义。
5. Draft 分型线/tangent propagation/add step 的 live 语义。
6. 边/面引用/链/失败关闭与 S1/S2 的接口。
7. 200/1000 性能/复杂边链；W0-B 证据不可采集时 blocked-evidence。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-3 五工具/全矩阵完成；Face Blend/Body Draft 未实现。
- 不宣称 FreeCAD Fillet/Chamfer/Draft 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
