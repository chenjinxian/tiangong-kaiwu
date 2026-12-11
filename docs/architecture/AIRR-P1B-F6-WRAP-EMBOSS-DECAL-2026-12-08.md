# AIRR — P1-B F-6 Wrap / Emboss / Decal 特征族

- 标题：P1-B F-6 表面包裹 / 浮雕 / 贴花（Wrap、Emboss、Decal 的模式、目标限制、
  视觉语义与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：**P1-B** / F-6；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-6-01` Wrap、`F-6-02` Emboss、`F-6-03` Decal；矩阵 phase 均为
  **P1B**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外，
  Wrap/Emboss evaluator）；`editor` / `itwinjs-core` / `imodel-native` 预期不改
  （除 Wrap/Emboss 内核能力暴露）
- 是否需要 ADR：**是（Wrap/Emboss 新 FeatureType 与内核、Decal 显示/纹理管线、
  图片资产存储/许可、RPC/schema）**。Decal 属视觉能力，必须服从 iTwin WebGL 唯一
  渲染底座；PBR/DanQing/离线渲染/材质管线须独立 ADR，不得先做贴花 UI 再定管线。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-6 三行在矩阵中均为 **P1-B**，本 AIRR 只做规划/ADR
> 就绪性，不进入 P1-A 实现波次。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/纹理/图片资产等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-6 是表面装饰/包裹类能力；当前产品面：

- Wrap、Emboss、Decal 全部 gated/未实现；无 FeatureType/evaluator/UI 全矩阵；
- Wrap 仅支持 Onshape 的圆柱/圆锥目标；当前无目标映射/厚度/trim/anchor；
- Emboss 在仓内 Onshape Help 语料中**没有独立页面**（只有钣金 Form 的
  Circle/Slot emboss，不是同一工具）；语义必须由 Onshape live 采集，不能推断；
- Decal 仅平面/圆柱面、图片格式/尺寸/放置/对齐/透明/错误均有明确 live 语义；
- Decal 非几何，只影响显示/工程图 shaded view/Render Studio；不得改变几何；
- 能力账本 3 行 gated；无 partial/full；
- 矩阵将 F-6 全部定为 P1-B（不在 P1-A 核心环）。

**目标**：把 F-6 三工具推进为 P1-B 可验收能力：

1. **Wrap**：Tools=面/草图区域；Target=圆柱/圆锥零件/曲面；Angle/U shift/
   V shift；Solid 模式 New/Add/Remove/Intersect + 厚度/Trim to target/
   Specify anchor points/Merge scope；Surface 模式 Trim/anchor；Split 模式
   split 目标面；
2. **Emboss**：先采集 Onshape live（入口/文本/轮廓/深度/结果/失败/树），
   再定 FeatureType/内核/UI；无 live 证据不实现；
3. **Decal**：图片 Current document/Other documents/Libraries/Import；PNG/
   JPG/GIF/BMP；最大 4096×4096；仅平面/圆柱面；Angle/Angle opposite/U/V；
   Placement origin/9 参考点/Horizontal reference；Maintain aspect ratio/
   Width/Height；U/V/角度/尺寸操纵器；透明；非平面/圆柱面报错；
4. **1:1**：UI 字段/默认/禁用/选择/预览/失败/树/显示；
5. **证据**：W0-B F-6-01..03 live、几何/视觉 oracle、失败/undo/冷开。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| R1 | Wrap Solid：面/草图区域 × 圆柱/圆锥 × New/Add/Remove/Intersect × 厚度/trim/anchor/merge；1:1 | E0/E1/E2/E3/E4/E5 |
| R2 | Wrap Surface/Split：trim/anchor；Split 目标面；1:1 | E0/E1/E2/E3/E4/E5 |
| R3 | Wrap 目标限制/失败：非圆柱/圆锥、工具越界、空结果、失败零写 | E0/E2/E5 |
| R4 | Emboss：Onshape live 语义采集完成（入口/字段/结果/失败/树）；新类型/内核 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| R5 | Decal 资产：来源/格式/4096 限制/透明；图片资产 ID/权限/冷开 | E0/E2/E5 |
| R6 | Decal 放置：平面/圆柱面、Angle/Angle opposite/U/V、Placement origin/9 点/Horizontal reference、aspect/Width/Height、操纵器；1:1 | E2/E3/E4 |
| R7 | Decal 非几何/错误：不改几何；面变为非平面/圆柱报错；Drawings shaded/Render Studio 可见 | E3/E4 |
| R8 | UI 1:1：字段/默认/单位/禁用/选择/预览/失败/树/显示 | E2/E3 |
| R9 | 失败/零写/undo/redo/push/冷开；视觉基线/几何 oracle | E0/E2/E5/E4 |
| R10 | Onshape live：W0-B F-6-01..03 字段/默认/禁用/预览/失败/树 | E3 |
| R11 | 200/1000 特征、图片资产/大模型性能；不阻塞事件循环 | E6（数值待批） |

**F-6 边界**：本 AIRR 覆盖 Wrap/Emboss/Decal；**曲面/曲线工具**归 F-10；
**钣金 Form**归 F-11；**材质/外观**归 F-12；**渲染管线/PBR/DanQing**另立 ADR。
Wrap/Emboss 的实体结果消费 F-2 的 Result 语义；Decal 不改几何、不进入 BOM/质量。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-6-01..03` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Wrap | 入口（Sketch/Part Studio Feature Tools）；Tools 面/草图区域；Target 圆柱/圆锥零件/曲面；Angle/U/V；Solid New/Add/Remove/Intersect + 厚度/Trim to target/Specify anchor points/Merge；Surface trim/anchor；Split 目标面；失败 |
| Emboss | 入口/字段（文本/轮廓/深度/方向/结果）/预览/失败/树；仓内 Help 无页面，必须以 live 为准 |
| Decal | 图片来源/格式/4096；平面/圆柱面；Angle/Angle opposite/U/V；Placement origin/9 参考点/Horizontal reference；Maintain aspect ratio/Width/Height；操纵器；透明；非平面/圆柱报错；Drawings/Render Studio |

> FreeCAD 无 Wrap/Emboss/Decal 等价（FreeCAD 的贴图/视觉能力不是同一语义），
> 不得用 FreeCAD 补洞。Onshape 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- F-6 不在 P1-A 实现波次；不实现 F-10/F-11/F-12。
- Emboss 在 live 语义/内核/许可未批准前不实现、不 gated→full。
- Decal 不引入第二套渲染/纹理管线；不改变几何；不进入质量/BOM。
- 不实现 PBR/DanQing/离线渲染；不先做贴花/材质 UI 再定管线。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/P1-B/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-6 参数/契约 | 无 Wrap/Emboss/Decal FeatureType | `packages/shared/src/rpc/` | 新建（S5/ADR） |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI（无 F-6） | `packages/shared/src/modeling/gs-feature-spi.ts` | 新类型/输出另立 |
| 私有 modeling-server | F-6 evaluator | Wrap/Emboss 无；Decal 非几何 | 仓外私有 | 新建（Wrap/Emboss） |
| 私有 modeling-server | 内核 | ACIS Modeler+Polyhedra；包裹/浮雕能力 | 仓外私有 | 待 kernel ADR |
| luban-cad/apps/web | F-6 UI | Wrap/Emboss/Decal gated/无 | `apps/web/src/modules/part-studio/` | 新建：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 面选择/预览；纹理/贴花显示 | `packages/viewer/` | 复用/扩展；不新建渲染器 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/显示 | `BriefcaseTxns`、iTwin WebGL | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（除 Wrap/Emboss 暴露） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 参考 | 无等价 | `D:\Github\FreeCAD` | **不适用** |
| Onshape live | 1:1 规范 | W0-B F-6-01..03 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Wrap | 无/gated | 低 | **内核/许可 ADR 后新建** | 圆柱/圆锥映射/厚度/trim/anchor；FreeCAD 无 | ACIS/许可 |
| Emboss | 无/gated | 低 | **Live 语义 + 内核/许可 ADR 后新建** | Help 无页面；文本/轮廓/深度语义待采集 | ACIS/许可 |
| Decal | 无/gated | 低 | **显示管线 ADR 后新建** | 图片资产/纹理/9 点对齐/非几何 | 图片/纹理许可 |
| 图片资产 | 对象存储 | 中 | **新建/复用存储** | 来源/格式/4096/权限/冷开 | 自研 |
| 显示 | iTwin WebGL | 高 | **复用** | 唯一交互渲染底座；不新建渲染器 | MIT |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Wrap | Solid：New/Add/Remove/Intersect + 厚度/Trim to target/anchor/Merge；Surface：trim/anchor；Split：split 目标面；Angle/U/V | 面/草图区域；圆柱/圆锥零件/曲面 | 非圆柱/圆锥、越界、空结果、失败 |
| Emboss | live 待采集：入口/文本/轮廓/深度/方向/结果/预览/树 | live 待采集 | live 待采集；无证据不实现 |
| Decal | 图片 Current/Other/Libraries/Import；PNG/JPG/GIF/BMP/4096；Angle/Angle opposite/U/V；Placement origin/9 点/Horizontal reference；aspect/Width/Height；操纵器；透明 | 平面/圆柱面；显式/隐式 MC | 非平面/圆柱面报错；资产缺失/权限/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F6-01 | Wrap：内核/许可 ADR；Solid/Surface/Split 全矩阵 | Legal/ADR/kernel | R1/R2/R3 |
| F6-02 | Emboss：live 语义先采集；内核/许可 ADR；如批准实现 | Live/ADR/kernel | R4/R10 |
| F6-03 | Decal：显示管线 ADR；资产/放置/操纵器/透明/错误 | ADR/存储/渲染 | R5/R6/R7 |
| F6-04 | UI 1:1/显示/树/失败 | S7/显示管线 | R8 |
| F6-05 | 失败/undo/冷开/性能/视觉基线 | S2/S8 | R9/R11 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-6 新参数/类型/输出；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Wrap/Emboss/Decal UI/资产/放置/操纵器/失败 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 纹理/贴花显示/面选择/预览 | 无 | 无 | 视觉基线 + 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Wrap/Emboss 内核（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | Wrap/Emboss evaluator；Decal 参数/资产引用 | params v2；类型/资产 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：F-6 新类型 gated；旧文档只读；不批量改写。
- **发布**：本 AIRR 不发布；P1-B 启用需 CCB/release owner + W0-B/真栈/oracle/
  Legal/显示管线 ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-6 params 是设计事实；Wrap/Emboss
  几何是派生；Decal 图片资产与放置参数是持久数据，显示是派生；图片资产走对象
  存储/权限，公共仓不放原始图片。
- **schema/迁移**：F-6 新类型（若批准）需 manifest/schema/ADR；Decal 资产
  schema/引用/权限；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：Wrap/Emboss FeatureOp 写路径；Decal 参数写入同一事务；失败零
  变更；preview 零写；undo/组按 S2-06。
- **许可/安全**：Wrap/Emboss 内核/许可待 ADR；图片/纹理资产许可；不得假成功/
  静默 fallback；日志不含私有路径/native 证据；Decal 图片不得进公共仓。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记；Decal 不得绕过 iTwin
  WebGL 唯一渲染底座。

---

## 6. 性能与渲染

- F-6 preview/commit/rebuild、图片资产/4096/大模型/200/1000；p50/p95/内存/
  取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；Wrap 目标/越界提示；Decal
  9 点/操纵器/透明；视觉基线须先采 Onshape live。
- 图片资产加载/解码/上传不阻塞事件循环；纹理缓存可失效/冷开可重建；不新建
  第二套渲染/纹理权威。

---

## 7. 测试证据

- **单元/契约**：F-6 参数/模式/Wrap 目标限制/Decal 资产/放置/透明/失败；
  Emboss gated；旧参数兼容。
- **StandaloneDb**：Wrap Solid/Surface/Split；Decal 参数/资产引用；失败零写；
  undo/redo；冷开；旧 fixture。
- **真栈 e2e**：Wrap 每模式至少一条；Decal 平面/圆柱/对齐/透明/错误；Emboss
  在 live 语义采集后另立；W0-B 证据绑定；push/冷开；几何/视觉 oracle。
- **Onshape live 1:1**：F-6-01..03 字段/默认/禁用/选择/预览/失败/树；E3。
- **几何 oracle**：Wrap volume/centroid/bbox/实体数；Decal 不改几何（体积不变）；
  视觉基线/像素对比按 STATUS-DEFINITIONS。
- **失败注入**：非圆柱/圆锥、工具越界、空结果、资产缺失、权限、非平面/圆柱
  Decal、内核失败；零写/fail-closed。
- **known-red/残余**：F-6 全 gated；Emboss 无 Help 页面；Wrap 目标限制；Decal
  无显示管线；无 full。

---

## 8. 回滚与发布

- **回滚方式**：F-6 flags/gated 类型；旧参数路径；不删数据/资产。
- **数据迁移回滚**：backup/manifest；旧参数只读；资产版本化；不批量改写；无
  schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native/图片证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/显示管线 ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-6-01..03 待采集/复核**（Emboss 无 Help 页面；
  未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Wrap/Emboss 新类型/内核/许可；Decal 显示/纹理管线/资产存储）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Emboss 在 Onshape live 的入口/字段/结果/失败/树；仓内 Help 无页面，是否
   存在版本差异；无证据时 blocked-evidence。
2. Wrap 目标仅圆柱/圆锥的边界；曲面/零件/多目标；Solid/Surface/Split 的
   Result/厚度/trim/anchor/Merge 精确语义。
3. Decal 图片来源/格式/4096/透明；Placement origin/9 点/Horizontal reference；
   Width/Height/aspect；操纵器；错误。
4. Decal 资产存储/权限/许可/冷开；iTwin WebGL 纹理管线、Drawings shaded、
   Render Studio 的边界；是否需要独立 ADR。
5. F-6 在 P1-B 的排期/依赖；200/1000 性能；W0-B 不可采集时 blocked-evidence。
6. 新 FeatureType/输出/端口/RPC bump 与配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-6 三工具完成；Emboss 语义未采集，Wrap/Decal 未实现。
- 不宣称 FreeCAD 有 Wrap/Emboss/Decal 等价或可作规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
