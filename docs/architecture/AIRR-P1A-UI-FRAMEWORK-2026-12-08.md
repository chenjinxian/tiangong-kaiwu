# AIRR — P1-A UI 框架：Onshape 1:1 命令/对话框/树/诊断/选择/预览/HITL

- 标题：P1-A UI 框架（ribbon/命令、对话框与表单、特征树、草图诊断、选择/预览/
  HITL、错误/本地化/性能）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S7；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`UI-01..UI-10`，以及 `SK-E/K/D/G`、`F-*`、`FT-*` 的所有 UI 验收
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/apps/web`（主）、`luban-cad/packages/viewer`、
  `luban-cad/packages/shared`、`luban-cad/packages/editor`；私有
  `luban-backend/modeling-server`（form model/诊断）仓外；`itwinjs-core` /
  `imodel-native` 预期不改
- 是否需要 ADR：**是（UI 契约/form model/诊断/RPC）**。ADR-MAP-01/07/08/09、
  ADR-G2-02/04/05、ADR-MAP-15/19/20 已冻结数据/命令/端口/表单方向；本 AIRR 只评审
  **P1-A UI 框架实现就绪性**。新增 form model/诊断 RPC 或选择/预览契约需实现级
  ADR（或扩展既有 ADR）。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的每个 UI 行必须 Onshape live 证据（E3）；FreeCAD
> 的 Qt/Coin Task 面板、Tip/Suppressed 显示、FeatureDialog 交互只作实现参考。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的功能广度需要 **Onshape 1:1 的 UI 框架**，而不是继续在单体对话框上堆控件；
当前产品面：

- Part Studio 五区壳、Ribbon（27 特征工具 + 飞菜单）、草图工具条（20 + 34 飞项）、
  `FeatureDialog` 7,277 行、专用对话框、`FeatureTree` 2,143 行；
- 能力注册表 76 项：25 full / 51 gated；gated 诚实引导；
- 大量选项是 disabled 占位；无 DOF/Constraint manager/Profile inspector 诊断面板；
- v2 sketch UI 默认 off；`SketchEditBatchBuilder` 仅接 hook、无 React 调用；
- `getFeatureFormModel` 后端存在但前端无消费；表单仍是手写；
- 选择/预览/HITL/错误/本地化/快捷键散落在各组件，没有跨工具框架；
- Onshape 1:1 要求入口/标签/字段顺序/默认/禁用/菜单/选择/预览/失败/undo 全部对齐。

**目标**：建立 P1-A UI 框架（消费 S2/S4/S5/S6）：

1. **命令/能力框架**：统一 command/action、capability gating、快捷键、菜单、
   disabled/hidden 与 Onshape 一致；
2. **对话框/表单框架**：manifest-driven form model（S5）、字段顺序/默认/单位/
   禁用/条件显示/校验；preview/OK/Cancel/abort（S2-05）；
3. **选择/拾取框架**：唯一选择权威、过滤、预选、多选、HITL、跨工具一致；
4. **预览/HITL 框架**：灰/透明/橙色、Show final/previous、确认/取消、零写；
5. **特征树框架**：typed rows/ports/status/rollback/suppress/filter/context menu；
6. **草图 UI 框架**：工具状态机、创建/编辑/约束/尺寸、诊断三面板、拖拽/推断；
7. **错误/诊断 UX**：结构化错误/warning/receipt、本地化、恢复/重试；
8. **i18n/可用性/性能**：en/zh、快捷键、可访问性、虚拟化/大模型；
9. **1:1 证据**：每个 UI 行 Onshape live/DOM/行为；无“FreeCAD 式”替代。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| U1 | 命令/能力：入口/图标/标签/位置/顺序/快捷键/disabled/hidden/菜单与 Onshape 1:1 | E2/E3 |
| U2 | 对话框/表单：manifest-driven 字段顺序/默认/单位/禁用/条件/校验；preview/OK/Cancel/abort | E0/E1/E2/E3 |
| U3 | 选择/拾取：唯一权威、过滤、预选、多选、HITL、跨工具一致 | E2/E3/E5 |
| U4 | 预览/HITL：灰/透明/橙色、Show final/previous、确认/取消、零写 | E2/E3/E5 |
| U5 | 特征树：typed rows/ports/status/rollback/suppress/filter/context menu 1:1 | E2/E3/E5 |
| U6 | 草图 UI：工具状态机、创建/编辑/约束/尺寸、诊断三面板、拖拽/推断 1:1 | E2/E3/E5 |
| U7 | 错误/警告/receipt：结构化、本地化、恢复/重试、无假成功 | E2/E3/E5 |
| U8 | i18n/可访问性/快捷键/虚拟化/大模型性能 | E3/E6 |
| U9 | 每个 UI 行 Onshape live 证据（或 blocked-evidence） | E3 |
| U10 | 无第二选择/undo/预览/表单事实源；标准 FeatureOp/EditTools/事务 | E0/E2 |

**S7 边界**：本 AIRR 覆盖 **UI 框架/交互契约**；每个特征/草图的完整字段/分支
实现由对应家族 AIRR/子 AIRR 负责；本 AIRR 不宣称“全部 UI”完成。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，UI 相关矩阵行（`UI-01..UI-10` + 各家族 UI 行）必须有 `accepted`
证据或 `blocked-evidence`：

| 主题 | 需要采集的 live 行为 |
|---|---|
| Ribbon/命令 | 工具栏/菜单/搜索/快捷键/图标/顺序/disabled/hidden/飞菜单 |
| 对话框 | 字段顺序/标签/单位/默认/禁用/条件显示/单选复选/下拉/校验/错误 |
| 树 | 行类型/顺序/图标/名称/status/rollback/suppress/filter/context menu/拖拽 |
| 选择/拾取 | 过滤器/预选/多选/子元素/Shift/Ctrl/HITL/歧义提示 |
| 预览 | 灰/透明/橙色/Show final/previous/失败/取消/性能 |
| 草图 | 工具状态机/连续绘制/约束/尺寸/拖拽/推断/诊断三面板 |
| 错误/本地化 | 文案/位置/恢复/重试/语言/单位/快捷键 |
| 持久化 | UI 状态是否持久、undo/重开/共享/权限 |

> FreeCAD 的 Qt/Coin、TaskSketcherMessages/Constraints/Elements、TaskDlg、
> Tip/Suppressed 显示只作**实现参考**；其字段/默认/错误文案/交互不得当 Onshape
> 规范。Onshape live/DOM 是唯一 oracle。

### 1.4 非目标

- 不实现单个特征/草图家族的完整字段/分支（家族 AIRR/子 AIRR）。
- 不实现 config/assembly/drawing/PDM UI（P1-B/P2）；只预留入口/gated。
- 不新增第二选择/undo/预览/表单/事务权威。
- 不追求像素级复刻内部实现；用户可见功能/默认/交互/失败语义必须 1:1。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/apps/web | Part Studio 壳/组件 | Ribbon、Sketch 工具条、FeatureDialog 7,277 行、专用对话框、FeatureTree 2,143 行、VariablesDialog、Dock/Tabs | `apps/web/src/modules/part-studio/` | 扩展/重构为框架 |
| luban-cad/apps/web | hooks/状态 | `useFeatureSystem`、`useSketchSystem`、`useFeatureTree`、`useUndoRedo`、`useAutoPush` | 同上 | 复用；不新增状态权威 |
| luban-cad/packages/viewer | iTwin 工具/选择/显示 | `EditTools`、selection、decorations、preview | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 标准工具基类/编辑 | `EditTools`、`basicManipulationIpc`/`solidModelingIpc` | `packages/editor/` | 复用 |
| luban-cad/packages/shared | UI 契约/form/诊断 | `FeatureTreeEntry`、`FeatureOp`、`PreviewResult`、`getFeatureFormModel` 无消费 | `packages/shared/src/` | 扩展：form model/诊断/ports |
| 私有 modeling-server | form model/diagnostics | `getFeatureFormModel`、preview/diagnostics | 仓外私有 | 扩展：manifest-driven form/诊断 |
| itwinjs-core | AppUI/工具/事务 | UI 框架、`BriefcaseTxns`、标准工具 | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| FreeCAD | 草图 Task 面板/预览/树交互参考 | `TaskSketcherMessages/Constraints/Elements`、`TaskDlg*`、Tip/Suppressed | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 命令/能力 gating | 现有 Ribbon/capabilities.ts（76 项） | 高（旧） | **扩展为 1:1** | 已有 gated 诚实禁用；需 Onshape 入口/标签/顺序/快捷键 | MIT |
| 对话框/表单 | FeatureDialog + `getFeatureFormModel` | 中 | **重构为 manifest-driven** | 手写 7,277 行；manifest/fields 已存在 | MIT/自研 |
| 特征树 | FeatureTree/useFeatureTree/TreeRow | 高（旧） | **扩展** | typed rows/ports/status/rollback/suppress/filter/context menu | MIT |
| 草图 UI | `Sketch.*` 工具/对话框/诊断片段 | 中-高（旧） | **扩展/重构** | 工具状态机/诊断三面板/拖拽/推断 | MIT |
| 选择/拾取 | iTwin selection/`store.canvas.selection` | 高 | **复用** | 唯一权威；不新增 | MIT |
| 预览/HITL | previewOp/FeatureDialog/专用对话框 | 中-高 | **扩展** | 灰/透明/橙色、Show final/previous、零写 | MIT/自研 |
| 错误/诊断 | FeatureDialog error、v2 readout、树诊断 | 中 | **扩展** | 结构化/本地化/恢复/receipt | MIT/自研 |
| form model | `getFeatureFormModel`（无消费）+ manifest fields | 中 | **复用/扩展** | 单一表单源；不手写第二套 | MIT/自研 |
| i18n | en/zh 1,784 keys | 高 | **复用** | 键集完整；补新 UI 文案 | MIT |
| 参考实现 | FreeCAD Task 三面板/TaskDlg/Tip | 中 | **仅参考** | 借交互模式；不借 Qt/字段/文案 | LGPL/需 Legal（不复制） |

### 3.2 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S7-01 | 命令/能力框架：入口/标签/顺序/快捷键/disabled/hidden/菜单 1:1 | W0 UI 证据 | U1；E2/E3 |
| S7-02 | 对话框/表单框架：manifest-driven 字段/默认/单位/禁用/条件/校验 | S5 | U2；E0/E1/E2/E3 |
| S7-03 | 选择/拾取框架：唯一权威/过滤/预选/多选/HITL/歧义 | S2/S4 | U3；E2/E3/E5 |
| S7-04 | 预览/HITL：灰/透明/橙色、Show final/previous、确认/取消、零写 | S2-05 | U4；E2/E3/E5 |
| S7-05 | 特征树框架：typed rows/ports/status/rollback/suppress/filter/context menu | S2-01..04 | U5；E2/E3/E5 |
| S7-06 | 草图 UI 框架：工具状态机/创建/编辑/约束/尺寸/诊断三面板/拖拽/推断 | S3/S4 | U6；E2/E3/E5 |
| S7-07 | 错误/诊断 UX：结构化/本地化/恢复/重试/receipt | S2-04/05 | U7；E2/E3/E5 |
| S7-08 | i18n/可访问性/快捷键/虚拟化/性能 | 全部 | U8；E3/E6 |
| S7-09 | 1:1 证据/视觉基线/回归 | W0 | U9；E3 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | form model/诊断/ports/UI DTO additive；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发（若变） |
| web | 命令/表单/树/草图/诊断/预览/HITL 框架；不新增选择/undo 权威 | 无 | 无 | 组件 + 真栈 + live | 同批 |
| viewer | 选择/显示/预览渲染；不持有业务事实 | 无 | 无 | 回归 | 同批 |
| editor | 标准工具/事务；不改生命周期 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | form model/诊断/receipt 数据 | 如需 RPC/schema；实现级 ADR | 无 native | 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared（若变）→ backend → web；RPC bump/契约冻结/接口矩阵同 PR；
  未配对不得更新冻结清单。
- **兼容**：旧 UI 路径/旧 gated 保留；新 UI 逐步替换；不静默删入口。
- **发布**：本 AIRR 不发布；UI 框架启用需 CCB/release owner + W0/真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：UI 不持有模型事实；所有写走 FeatureOp/EditTools/事务；
  form/tree/preview 是投影；选择唯一权威。
- **schema/迁移**：UI 状态/布局持久化不写模型 BIS；form model/诊断 additive；
  旧 UI 状态兼容；不批量改写。
- **事务边界**：对话框 OK=一次事务/组（S2-06）；Cancel=abort；preview 零写；
  失败零变更/结构化错误；HITL 不可逆操作。
- **权限/租约/审计**：只读/写租约/ACL；UI 不绕过；错误/审计不含敏感数据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- UI 渲染/虚拟化/表单生成/树读取 p50/p95；大模型/1000 特征；不阻塞事件循环。
- 预览渲染：iTwin 显示；透明/颜色/HITL；无视觉基线变更前先采 Onshape live。
- 可访问性/键盘导航/焦点管理；i18n 文案；无第二渲染平台。

---

## 7. 测试证据

- **组件/单元**：命令/能力 gating、form model 字段/默认/禁用/条件、树 typed rows/
  ports/status、选择/过滤、预览状态、错误/本地化。
- **真栈 e2e**：Ribbon/对话框/树/草图/诊断/预览/HITL；OK/Cancel/abort；失败零写；
  push/冷开；大模型。
- **Onshape live 1:1**：每个 UI 行 DOM/截图/行为；字段/默认/禁用/菜单/选择/预览/
  错误/快捷键；E3。
- **视觉/可访问性**：截图基线（Onshape live）、键盘/焦点/对比度（适用时）。
- **性能**：表单/树/大模型/预览；E6。
- **known-red/残余**：大量 disabled 占位、无诊断面板、v2 UI 默认 off、form model
  无消费、手写 FeatureDialog。

---

## 8. 回滚与发布

- **回滚方式**：UI 框架/新表单/树/诊断 flags 恢复 off；旧 UI 路径保留；不删数据。
- **数据迁移回滚**：无模型 schema 变更；UI 状态可丢弃；不批量改写。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧 UI 只读；新 UI 逐步替换；配对发布。
- **发布门**：本 AIRR 不发布；UI 启用需 CCB/release owner + W0/真栈/live。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（UI 行未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（form model/诊断/RPC；既有 ADR 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. form model 的单一来源：manifest fields vs `getFeatureFormModel`；字段/默认/单位/
   条件/校验的 schema。
2. FeatureDialog 重构范围/迁移路径；专用对话框是否保留。
3. 特征树虚拟化/大模型/过滤/typed rows/ports 的 UI 表达。
4. 草图工具状态机/诊断三面板/拖拽/推断的框架边界。
5. 选择/预览/HITL 的唯一权威与跨工具契约。
6. 错误/本地化/恢复/receipt 的 UI 契约。
7. 可访问性/i18n/快捷键/视觉基线。
8. Onshape live 证据不可采集时的 `blocked-evidence`；RPC bump 与配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称“全部 UI”已完成；只请求框架/交互契约。
- 不宣称 FreeCAD 的 Qt/Coin Task 面板/Tip/Suppressed 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
