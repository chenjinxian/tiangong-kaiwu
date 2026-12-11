# AIRR — P1-A F-5 阵列 / 镜像 / 布尔 / 分割 / 变换特征族

- 标题：P1-A F-5 特征族（Linear/Circular/Curve Pattern、Mirror、Boolean、Split、
  Transform 的完整模式、实例、端口与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-5；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-5-01` Linear Pattern、`F-5-02` Circular Pattern、`F-5-03`
  Curve Pattern、`F-5-04` Mirror、`F-5-05` Boolean、`F-5-06` Split、`F-5-07`
  Transform；以及 `F-14-01` 输出/ports（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除 Curve Pattern/Split
  内核能力暴露）
- 是否需要 ADR：**是（Curve Pattern 内核、Split 端口/双侧、pattern 实例身份、
  Boolean consumed/keep tools、Transform 7 模式、RPC/schema）**。ADR-MAP-10
  （kernel capability matrix）、ADR-MAP-01/07/08、ADR-MAP-19/20 已冻结方向；
  本 AIRR 只评审 **F-5 实现就绪性**；新端口/实例身份/schema 必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 验收必须包含 Onshape live（W0-B F-5-01..07）与
> 几何 oracle；FreeCAD PartDesign/Part/Draft 仅实现参考（无 Part/Face result 模式、
> 无 Curve Pattern、无 skip、无 7 模式 Transform、无 ports/1:1 UI）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/曲面等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-5 是 Part Studio 的组合/复用主力；当前产品面：

- Linear/Circular Pattern、Mirror、Boolean、Split、Transform 有 FeatureType/UI/
  evaluator，但全部 `partial`；
- Curve Pattern gated（内核能力未批准）；FreeCAD 无等价；
- 当前单输出/单 body、feature tree 扁平 append，无 per-port/实例身份；
- Pattern 无 Part/Feature/Face 全模式、无 New/Add/Remove/Intersect、
  skip instances、second direction、Centered、Reapply features、merge scope；
- Mirror 无 Part/Feature/Face、new-body/merge 语义；
- Boolean 无 keep tools、Subtract targets/Offset/Offset all/Faces to offset/
  opposite/Reapply fillet；
- Split 无 Part/Face/Surface、keep tools、Trim to face boundaries、Keep both sides、
  Split Face 投影方向；
- Transform 无 7 模式/copy/scale；
- 能力账本 7 行 `partial`/gated；无 full；
- ADR-MAP-10 已登记 curve pattern/split/kernel 风险；S2-02 已冻结 Split 双侧/
  Mirror new-body 两个垂直切片。

**目标**：把 F-5 七工具推进为 P1-A 可验收能力：

1. **Pattern（Linear/Circular/Curve）**：Part/Feature/Face × New/Add/Remove/
   Intersect；方向/轴/路径；Distance/Angle/Count；Equal spacing/Centered/
   Second direction；Skip instances（Mirror 除外）；Reapply features；Merge scope；
2. **Mirror**：Part/Feature/Face；Mirror plane/MC；Reapply features；Merge；
   无 skip；
3. **Boolean**：Union/Subtract/Intersect；Tools/Targets；Keep tools；Subtract
   Offset/Offset all/Faces to offset/Opposite direction/Reapply fillet；
4. **Split**：Part/Surface/Face；工具=平面/圆柱/MC/曲面/面；Keep tools；
   Trim to face boundaries；Keep both sides；Split Face 投影方向/Normal to target；
5. **Transform**：7 模式（Translate by line/distance/XYZ、Transform by MC、
   Rotate、Copy in place、Scale）；Copy part；Uniform/XYZ scale；
6. **1:1**：UI 字段/默认/禁用/选择/实例点/skip/预览/失败/树/body/ports；
7. **证据**：W0-B live、几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| Q1 | Linear Pattern：Part/Feature/Face × Result；Direction/Distance/Count/Centered/Second direction/Skip/Reapply/Merge；1:1 | E0/E1/E2/E3/E4/E5 |
| Q2 | Circular Pattern：轴/Angle/Count/Equal spacing/Centered/Reverse/Skip/Reapply；1:1 | E0/E1/E2/E3/E4/E5 |
| Q3 | Curve Pattern：路径/Equal spacing-Distance/Tangent-Normal-Locked/失败；内核/许可 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| Q4 | Mirror：Part/Feature/Face × plane/MC/Reapply/Merge/无 skip；1:1 | E0/E1/E2/E3/E4/E5 |
| Q5 | Boolean：Union/Subtract/Intersect × Tools/Targets/Keep tools/Offset/Offset all/Faces/Opposite/Reapply fillet；1:1 | E0/E1/E2/E3/E4/E5 |
| Q6 | Split：Part/Surface/Face × 工具 × Keep tools/Trim boundary/Keep both sides/投影方向；ports；1:1 | E0/E1/E2/E3/E4/E5 |
| Q7 | Transform：7 模式 × Copy part × Uniform/XYZ scale；1:1 | E0/E1/E2/E3/E4/E5 |
| Q8 | UI 1:1：字段/默认/单位/禁用/条件/选择/实例点/Skip/预览/失败/树/body/ports | E2/E3 |
| Q9 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| Q10 | 几何 oracle：实例数/体数/volume/centroid/bbox/consumed/ports；容差按 STATUS-DEFINITIONS | E4 |
| Q11 | Onshape live：W0-B F-5-01..07 字段/默认/禁用/选择/预览/失败/树 | E3 |
| Q12 | 200/1000 特征、大 pattern/Split 端口性能；不阻塞事件循环 | E6（数值待批） |

**F-5 边界**：本 AIRR 覆盖 7 工具的 params/几何/UI/失败/树/端口消费；**基础
造体**归 F-2；**Blend/Draft**归 F-3；**壁/孔/螺纹**归 F-4；**直接编辑**归 F-7；
**曲面/曲线工具**归 F-10；**配置**归 F-16。Pattern/Mirror 的 Feature 作用域消费
S2 历史/端口，不重定义历史语义。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-5-01..07` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Linear Pattern | Part/Feature/Face × Result；Direction/Distance/Count/Centered/Second direction/Skip 编号/Reapply/Merge scope/实例点 |
| Circular Pattern | 轴（边/面/草图圆/MC）/Angle/Count/Equal spacing/Centered/Reverse/Skip/Reapply |
| Curve Pattern | 路径（草图/边/wire）/Equal spacing-Distance/Orientation Tangent-Normal-Locked/Lock faces/失败 |
| Mirror | Part/Feature/Face；plane/标准平面/Plane 特征/MC；Reapply；Merge；无 skip |
| Boolean | Union/Subtract/Intersect；Tools/Targets；Keep tools；Subtract Offset/Offset all/Faces/Opposite/Reapply fillet；相交约束 |
| Split | Part/Surface/Face；平面/圆柱/MC/曲面/面工具；Keep tools；Trim to face boundaries；Keep both sides；Split Face 投影方向 |
| Transform | 7 模式；轴/基点/MC；Copy part；Uniform/XYZ scale；失败 |

> FreeCAD PartDesign LinearPattern/PolarPattern/Mirrored/MultiTransform 只有
> feature 级阵列/镜像，无 Part/Face 模式、无 skip、无 Curve Pattern、无 7 模式
> Transform；FreeCAD Part Boolean/Part Slice/Draft Transform 只作算法/失败参考。
> 不得把 FreeCAD 的默认/禁用/错误当规范；Onshape 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- 不实现 F-2/F-3/F-4/F-7/F-10；不实现曲面/曲线/钣金/MBD/配置。
- Curve Pattern 在 kernel/license 未批准前不实现、不 gated→full。
- 不实现完整 ports/多输出框架（S2-02/S2-07）；本 AIRR 只按 S2-02 契约消费
  Split 双侧/Mirror new-body/Pattern 实例输出。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-5 参数/契约 | Pattern/Mirror/Boolean/Split/Transform params；FeatureType | `packages/shared/src/rpc/` | 复用/扩展 |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI；Split/Mirror outputs | `packages/shared/src/modeling/gs-feature-spi.ts` | 复用契约；S2-02 端口 |
| 私有 modeling-server | F-5 evaluator | 7 工具 partial；Curve Pattern 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 内核 | ACIS Modeler+Polyhedra；curve path/boolean/split | 仓外私有 | 复用；Curve Pattern 待 ADR |
| luban-cad/apps/web | F-5 UI | Pattern/Mirror/Boolean/Split/Transform 对话框 partial | `apps/web/src/modules/part-studio/dialogs/` | 扩展：全矩阵/1:1/实例点 |
| luban-cad/packages/viewer | 显示/选择 | 预览/实例点/面选择 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（除非 Curve Pattern/Split 暴露） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD PartDesign/Part/Draft | 算法参考 | Pattern/Mirror/Boolean/Slice/Transform | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-5-01..07 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Linear/Circular Pattern | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补 Part/Feature/Face × Result/Skip/Centered/Second/Reapply | MIT/自研 |
| Curve Pattern | 无/gated | 低 | **内核/许可 ADR 后新建** | 路径/方向/间距；FreeCAD 无 | ACIS/许可 |
| Mirror | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补 Part/Feature/Face/Reapply/new-body | MIT/自研 |
| Boolean | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补 Keep tools/Offset/Offset all/Faces/Reapply fillet | MIT/自研 |
| Split | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵 + ports** | 补 Part/Surface/Face/Keep tools/Trim/Both sides/投影 | MIT/自研 |
| Transform | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补 7 模式/Copy/Scale | MIT/自研 |
| 实例/端口身份 | S1/S2-02 | 中 | **消费** | 实例/双侧/new-body 需稳定身份/端口 | MIT |
| 参考实现 | FreeCAD | 中（算法） | **仅参考** | 无 Part/Face/Curve/skip/7 模式/ports | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Linear Pattern | Part/Feature/Face；New/Add/Remove/Intersect；Direction/Distance/Count/Centered/Second/Skip/Reapply/Merge | 方向面/边/草图线/曲线；seed/特征/面 | 方向无效/Count<1/seed 缺失/失败 |
| Circular Pattern | 同上；轴/Angle/Count/Equal spacing/Centered/Reverse | 圆边/圆柱面/草图圆/MC | 轴无效/角度非法/失败 |
| Curve Pattern | 路径/Equal spacing-Distance/Orientation Tangent-Normal-Locked/Lock faces/Count | 草图曲线/边/wire | 曲线不足/不相接/失败 |
| Mirror | Part/Feature/Face；plane/MC；Reapply；Merge；无 skip | 平面/标准平面/Plane/MC | 平面无效/失败 |
| Boolean | Union/Subtract/Intersect；Tools/Targets/Keep tools；Subtract Offset/Offset all/Faces/Opposite/Reapply fillet | 零件/曲面/面 | 不相交/空结果/失败 |
| Split | Part/Surface/Face；Keep tools/Trim boundary/Keep both sides；Split Face 投影 | 零件/曲面/曲线/平面/圆柱/MC/面 | 工具无效/单实体限制/失败 |
| Transform | Translate line/distance/XYZ；MC；Rotate；Copy in place；Scale uniform/XYZ | 零件/MC/轴/点/线 | 轴/点无效/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F5-01 | Linear Pattern 全矩阵（Result/第二方向/Centered/Skip/Reapply/Merge） | S1/S2/S5/S7 | Q1/Q11 |
| F5-02 | Circular Pattern 全矩阵（Equal spacing/Centered/Reverse/Skip） | S1/S2/S5/S7 | Q2/Q11 |
| F5-03 | Curve Pattern：内核/许可 ADR；如批准实现 | Legal/ADR/kernel | Q3/Q11 |
| F5-04 | Mirror 全矩阵（Part/Feature/Face/Reapply/new-body ports） | S1/S2/S2-02/S5/S7 | Q4/Q11 |
| F5-05 | Boolean 全矩阵（Keep tools/Offset/Offset all/Faces/Reapply fillet） | S1/S2/S5/S7 | Q5/Q11 |
| F5-06 | Split 全矩阵（Part/Surface/Face/Both sides/ports） | S1/S2/S2-02/S5/S7 | Q6/Q11 |
| F5-07 | Transform 7 模式/复制/缩放 | S1/S2/S5/S7 | Q7/Q11 |
| F5-08 | UI 1:1/实例点/Skip/预览/失败/树/body/ports | S7 | Q8 |
| F5-09 | 失败/undo/冷开/性能 | S2/S8 | Q9/Q12 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-5 参数/实例/端口；Split 双侧/Mirror new-body outputs；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 7 工具 UI 全矩阵/实例点/skip/预览/失败/树/body | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览/实例点/面选择/body 显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Curve Pattern/Split 内核能力（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-5 evaluator/参数/实例/端口/writeback | feature params v2；实例/端口 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 F-5 参数兼容；Curve Pattern gated/blocked；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-5 params 是设计事实；实例/双侧/
  new-body/consumed 是派生对象，必须可重建；seed/skip 列表/实例位置/端口
  identity 稳定持久（S1/S2-02）。
- **schema/迁移**：F-5 params v1/v2；实例/端口 schema/ADR；Curve Pattern
  gated；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；一次 pattern/mirror/split/boolean/transform
  = 一次逻辑操作/一次 undo（S2-06）；失败零变更；preview 零写。
- **许可/安全**：Curve Pattern 内核/许可待 ADR；Split/Bool 内核能力按 ADR-MAP-10；
  不得假成功/静默 fallback；日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-5 preview/commit/rebuild、大 pattern/Split 端口/200/1000；p50/p95/内存/
  取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；实例点/skip 灰色点/浅蓝高亮；
  iTwin 显示；无视觉基线变更前先采 Onshape live。
- 实例/端口/consumed 查询 O(1)/O(log n)；不阻塞事件循环；大 pattern 可取消。

---

## 7. 测试证据

- **单元/契约**：F-5 params/模式/Result/实例/skip/equal spacing/centered/
  second direction/reapply/keep tools/offset/scale/ports；旧参数兼容。
- **StandaloneDb**：7 工具模式矩阵；实例数/体数/consumed/ports；失败零写；
  undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每主要模式至少一条；W0-B 证据绑定；push/冷开；worker/
  native；几何 oracle（实例位置/体积/bbox/body/port）。
- **Onshape live 1:1**：F-5-01..07 字段/默认/禁用/选择/实例点/skip/预览/失败/
  树；E3。
- **几何 oracle**：volume/centroid/bbox/实例数/体数/port/consumed；容差按
  STATUS-DEFINITIONS。
- **失败注入**：曲线不足/不相交/工具无效/空结果/seed 缺失/许可/内核失败；
  零写/fail-closed。
- **known-red/残余**：F-5 全 partial；Curve Pattern 缺失；无 full ports/实例
  身份；seed/skip/reapply 不全。

---

## 8. 回滚与发布

- **回滚方式**：F-5 flags/旧参数路径；Curve Pattern gated/blocked；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；实例/端口版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-5-01..07 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Curve Pattern 内核/许可；实例/端口身份；Split 双侧/new-body；
  Boolean consumed/keep tools；Transform 7 模式；RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Pattern Result（New/Add/Remove/Intersect）的实例/body 身份与端口语义；
   New 多实例是否独立 Part/BOM。
2. Feature pattern 的 Reapply features 依赖/端条件/外部引用/草图原点约束的
   live 语义；seed+pattern 选择规则。
3. Skip instances 编号（含第二方向）、持久化、恢复/清空、实例点 UI。
4. Curve Pattern 路径相接/方向/Equal spacing-Distance/Locked/Lock faces；
   内核/许可。
5. Split Part/Surface/Face 的 keep tools/trim boundary/keep both sides/投影/
   Normal to target；双侧端口/保留策略。
6. Boolean Subtract Offset/Offset all/Faces/Opposite/Reapply fillet；keep tools/
   consumed 身份；不相交/空结果失败。
7. Transform 7 模式的轴/基点/MC 语义；Copy in place 与 Pattern 0 距离；
   Scale 点/MC 坐标系；是否与装配 transform 冲突。
8. UI 1:1/实例点/树/body/ports；200/1000 性能；W0-B 不可采集时 blocked-evidence。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-5 七工具/全模式完成；Curve Pattern 未实现。
- 不宣称 FreeCAD PartDesign/Part/Draft 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
