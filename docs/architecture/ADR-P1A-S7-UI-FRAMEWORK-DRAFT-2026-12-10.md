# ADR（Draft）— P1-A S7 v2-only UI 框架（命令/表单/树/诊断/选择/预览/HITL）

- 标题：v2-only UI 框架：单一 UI 元数据源（manifest/FeatureDefinition → form model）、
  命令/能力投影、特征树与 S2 历史投影、manifest-driven 表单、草图诊断/DOF/约束管理器、
  选择/预览/HITL、错误/i18n/可访问性/性能与分批迁移
- 日期：2026-12-10
- 状态：**Draft / Pending Owner/ARB。不是批准、不是实现授权、不是证据、不是
  Onshape 1:1、不是实现完成；不改变 Gate/Stage/release；所有新 UI 默认 off。**
- 关联：
  - `docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md`（S7 父 AIRR；
    Draft/Pending，未签字；本 ADR 不替代其评审）
  - `docs/architecture/AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md`（S4 诊断；条件批准
    C1–C6，不是实现授权）
  - `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`、
    `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`（S2-05/S2-06；
    Draft/Pending）
  - `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`（S5；Draft/Pending；
    S5-01..03 internal 切片已实现/default off（非 AIRR 批准），S5-04..08 未完成）
  - `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`、
    `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`（S2-01/S2-03；
    Draft/Pending）
  - `docs/architecture/AIRR-P1A-DATA-MINIMUM-2026-12-08.md`（S6 typed tabs；Draft/Pending）
  - `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`
    （Owner approved 2026-12-05；契约 draft / not-run）
  - `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`、
    `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
    （Owner approved 2026-12-05；契约 draft / not-run）
  - `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`、
    `docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md`、
    `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
    （Owner-acting ARB sign-off 2026-12-08；default-off implementation authorized；
    未冻结/未发布）
  - `docs/architecture/ADR-G2-01-feature-manifest.md`、
    `ADR-G2-02-output-topology-selection.md`、`ADR-G2-03-typed-workspace-tabs.md`、
    `ADR-G2-04-session-command-undo-ownership.md`、
    `ADR-G2-05-history-ordered-feature-graph.md`（Proposed；非 ARB 签字）
  - `docs/architecture/S2-01-HISTORY-SCHEMA-EVIDENCE-2026-12-09.md`、
    `docs/architecture/S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`
  - `docs/architecture/S5-01-FEATURE-MANIFEST-RUNTIME-EVIDENCE-2026-12-09.md`、
    `docs/architecture/S5-02-FEATURE-PARAMS-SCHEMA-EVIDENCE-2026-12-09.md`、
    `docs/architecture/S5-03-FEATURE-DEFINITION-EVIDENCE-2026-12-09.md`
  - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`、
    `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`、
    `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
  - `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`
  - `docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、
    `docs/architecture/PHASE-1A-TEST-AND-EVIDENCE-MATRIX-2026-12-08.md`
  - `docs/parity/phase1-parity-matrix.json`（UI-01..UI-10、FT-01..FT-12 等）、
    `docs/parity/part-studio-interface-registry.json`、
    `docs/parity/part-studio-interface-registry.schema.json`、
    `docs/parity/ONSHAPE-1TO1-W0C-TREE-UI-SESSION-PLAN-2026-12-08.md`
  - `docs/research/onshape-help-analysis/sections/ps-core.md`（§4.1/§5.1/§7.1/§7.5）、
    `docs/research/onshape-help-analysis/sections/ps-sketch.md`（§4.7/§4.8/§5.5）
  - `docs/architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`
  - `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/DEVELOPMENT-RULES.md`
- 影响仓：`luban-cad/apps/web`（主）、`luban-cad/packages/shared`（contract/
  projection）、`luban-cad/packages/viewer`（显示/装饰/拾取）、
  `luban-cad/packages/editor`（标准工具/事务回归）、私有
  `luban-backend/modeling-server`（仓外；read RPC/form/diagnostics 实现）。
  `itwinjs-core` / `imodel-native` 预期不改；本 ADR 不新增内核/native 面。
- 公共仓边界：本文件只使用公开、脱敏事实；不包含私有源码、私有绝对路径、native
  构建证据、密钥或客户数据。

> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。**
>
> 本 ADR 不宣称 S7/AIRR 已批准、UI 框架已实现、任何 UI 行已 1:1/已 accepted、
> v1 已退役或 v2 已全量。`UI-01..UI-10`、`FT-01..FT-12` 与 W0-C 22 行仍
> `not-collected`；Help 语料只是 secondary，不是 live 证据。
>
> 本文件是对**工作树**（分支 `stage0b-gate-only-20261202`；工作树含未提交改动）
> 的只读审计与新文档；不是合并基线、不是发布事实。行号/计数只作当前工作树锚点，
> 不作门槛或测试基线。

---

## 0. 摘要与决定索引

### 0.1 决策问题

在 Owner 2026-12-08/09 的 v2-only 方向下，为 P1-A S7 定义：

1. **单一 UI 元数据源**：`PartStudioInterfaceRegistry`（authoring）→ Feature Manifest
   （版本化生成物）→ `FeatureDefinition`/`OpDefinition` + `FieldSpec`（执行/校验投影）
   → UI form model/命令描述符/树行描述符。如何禁止手写第二套字段/默认/禁用/校验？
2. **树**：如何消费 S2 有序历史/ports 投影，保持 `historyPosition` 与显示
   `treeIndex`/分组/过滤分离；typed tabs/status/抑制/fault/rollback 的展示边界？
3. **对话框**：创建/编辑同构、预览/确认/取消共享 `validate→plan`、稳定
   code/path 错误面、v2 写声明；专用对话框如何收敛而不形成第二套表单？
4. **诊断**：DOF/Constraint manager/Profile inspector/特征状态如何只消费单一
   solve 结果，不建立第二套诊断权威；与 S3/S4 的边界？
5. **命令/选择/预览/HITL**：如何从 manifest/capability/证据生成，且保持唯一选择
   权威、唯一预览管道、诚实 gated 与 HITL？
6. **质量**：错误/i18n/可访问性/性能/测试（jsdom + 真栈 UI + 视觉基线）如何验收？
7. **迁移**：如何分片（S7-01..）先只读/树/诊断，再 manifest-driven 表单逐类型替换，
   最后退役 v1 手写表单；每片默认保留 v1 路径直至证据 + CCB？
8. **裁决/风险/回滚/许可**：哪些事项必须 CCB/ARB/Owner 决定；如何回滚；如何证明
   不新增内核/许可面？

### 0.2 摘要（提案；非批准）

1. **单一事实源链**：UI 只消费由**版本化 registry/manifest**生成或校验的
   `FeatureUiDescriptor`（form fields、selection inputs、outputs、structural keys、
   risk/hitl、tool/capability、i18n keys）。UI **不得**手写第二套字段名、默认值、
   禁用条件、单位换算或校验规则；`getFeatureFormModel` 是 legacy 读面，**不再新增
   消费方**，其窄 DTO（无默认/条件/单位/多语言键）不得作为新表单源。
2. **树是投影**：特征树消费 S2 `HistoryTreeRowV1`（canonical `HistoryRow` +
   display-only `treeIndex` + ports）及其读面；显示顺序/分组/过滤/展开与
   `historyPosition` 分离；身份只用 `rowId`/`featureInstanceId`/`stableId`，
   绝不用数组下标/`FeatureTreeEntry.id`/`orderKey`。typed tabs 使用
   `LubanTab`/`TabDirectory` 契约（已导出），但 `listTabs` RPC/UI 尚未实现。
3. **对话框同构**：创建/编辑使用同一 form model 与同一字段渲染器；编辑模式只读
   结构键（`readOnlyOnEdit`）并从读面回显；预览与提交共享 `validate→plan`（S2-05），
   预览零写；错误用稳定 `code` + `path`；v2 写声明由单点构造
   （`paramsVersion`/`paramsDigest`），off/shadow/enforce/blocked 均有诚实提示。
4. **诊断单一来源**：`SketchSolveResult`（status/dof/冲突/冗余/failed/
   acceptedAsDriven/diagnostics）是唯一求解诊断事实；UI 只做分组/筛选/排序/定位/
   命令；不计算第二套冲突，不把启发式当最小冲突集。Profile inspector 消费
   `SketchOutput`/validity/diagnostics；数据不可用时就显示“不可用”，不伪造。
5. **命令/能力/选择/预览**：命令描述符由 manifest `toolSpec` + capability/证据门
   投影；ribbon/命令搜索/Agent 共用同一 commandId/toolId；gated 可见并诚实解释；
   选择唯一权威仍是 `store.canvas.selection`；装饰件只做显示；预览/提交共享 plan；
   HITL 按 manifest risk/hitl 与 P0-10。
6. **质量**：错误/i18n/a11y/性能/测试作为框架验收的一部分；不硬编码过期基线；
   绝对性能阈值仍 Pending（D-I B0 不变量已批准）；视觉基线必须按 Onshape live
   重建，旧 `visual.spec` 钉版不等于 Phase 1 1:1。
7. **分批**：S7-01..S7-10 分三组——A 只读/树/诊断 → B manifest-driven 表单逐类型 →
   C v2-only 启用与 v1 手写表单退役。每片默认 off、默认保留 v1 路径、逐片证据 +
   CCB 才可进入下一片；不按日期硬切。
8. **无新内核/许可面**：本框架只消费既有 RPC/契约，不新增 ACIS/TrueForm/STEP/
   healing/libslvs 面；不复制 Onshape 资产/FreeCAD 代码；text/font provider 仍归
   S4 独立门。

### 0.3 本 ADR 内部决定索引（草案；不是 Owner/ARB 决策）

| 编号 | 主题 | 建议 |
|---|---|---|
| D-S7-01 | 单一 UI 元数据源 | registry→manifest→descriptor/form model；UI 只读；禁止手写第二套 |
| D-S7-02 | 命令/能力投影 | manifest toolSpec/capability + 证据门生成；gated 诚实；Agent 同 commandId |
| D-S7-03 | 表单/对话框 | 创建/编辑同构；共享 validate→plan；稳定 code/path；v2 写声明 |
| D-S7-04 | 树/typed tabs | S2 history 投影；显示与语义分离；稳定身份；不本地改写 |
| D-S7-05 | 诊断/DOF | 单一 solve 结果；UI 仅呈现/筛选/命令；不伪造/不第二权威 |
| D-S7-06 | 选择/预览/HITL | 唯一选择权威；装饰件显示；plan 同源；HITL 按 risk |
| D-S7-07 | 错误/i18n/a11y/性能/测试 | 稳定码 + 本地化；键盘/ARIA；B0 + 待批阈值；E0–E6 |
| D-S7-08 | 默认 off/逐类型门 | 每类型证据 + 契约 + 真栈 + CCB；旧表单冻结不扩展 |
| D-S7-09 | 分批计划 | S7-01..S7-10；A 只读→B 表单→C 退役 |
| D-S7-10 | 回滚/许可/公共边界 | flags off 回 v1；无数据迁移；无新内核面；公共仓脱敏 |
| D-S7-11 | v1 表单退役 | 仅 C5 + 全类型迁移 + 备份/HITL；本 ADR 不删代码 |

---

## 1. 背景与只读现状

### 1.1 证据边界与标注

> 标注：`[W]` = 本仓工作树只读事实；`[H]` = Onshape Help 文档语料（secondary，
> **不是 live**）；`[L]` = 未采集/待 live（not-collected）。所有 Onshape 行为在
> 获得 E3 证据前都不是验收结论。FreeCAD 仅作实现参考；其 Qt/Coin/Task 面板/
> 颜色/文案/默认不作规范，不复制代码。

- 当前产品面仍是 **v1 写路径**：v2 UI 默认 off，v2 行 legacy 写被
  fail-closed；`VITE_SKETCH_V2_MODE`、`VITE_SKETCH_V2_EDITOR`、
  `VITE_SKETCH_V2_OUTPUT_UI`、`VITE_RPC_V2_WRITE_MODE` 等为显式 opt-in。
- `UI-01..UI-10` 与 `FT-01..FT-12` 全部 `not-collected`；W0-C 22 行为
  Proposed 采集计划，不是证据；`accepted=0`。
- 本 ADR 不把 `ps-core.md` / `ps-sketch.md` 的文档描述当作 live；只用于定义
  必须采集的行为面。

### 1.2 当前 UI 框架事实（工作树只读）

| 区域 | 当前事实 | 证据（工作树） |
|---|---|---|
| 五区壳 | 顶栏/左栏/画布/右停靠/底部页签+状态栏；Part Studio 单工作区为主 | `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx`、`components/PartStudio{TopBar,Sidebar,Dock,Tabs}.tsx` |
| Ribbon/命令 | `ribbon-registry` 手写 27 工具 + 飞菜单 + 命令搜索；能力注册表 76 项（25 full / 51 gated）；gated 点击走能力引导 | `ribbon/ribbon-registry.ts`、`ribbon/Ribbon.tsx`、`ribbon/CommandPalette.tsx`、`internal/capabilities.ts` |
| 通用特征对话框 | `FeatureDialog.tsx` 约 8.5k 行；按 `featureType` 分支；通用 `updateParams` 仅覆盖 8 类（extrude/revolve/fillet/chamfer/mirror/pattern/booleanAdd/booleanSubtract），其余类型只读提示 | `dialogs/FeatureDialog.tsx`；测试约 9.5k 行 |
| 专用对话框 | Hole/CPlane/Shell/MoveFace/Draft/Transform/SplitPart/FeaturePattern 各自手写；提交/预览/参数声明各自接线 | `dialogs/*.tsx`、`components/PartStudioCanvas.tsx` 对话框路由 |
| 特征树 | `FeatureTree.tsx` 约 2.2k 行；`useFeatureTree` 映射 v1 `FeatureTreeEntry[]`（`orderKey` 排序、`status!==0` 红显、`suppressed` 斜体）；无 typed rows/ports/rollback cursor/Final/pending/fault 展示；段头插入/暂停/历史三钮 gated | `tree/FeatureTree.tsx`、`hooks/useFeatureTree.ts`、`tree/TreeRow.tsx`、`tree/TreeFilter.tsx` |
| 树写交互 | 重命名/编辑/抑制/删除；删除可 Ctrl+Z；插入永远 append、删除 tail-only、reorder RPC 存在但 UI 无入口；回滚条是 `aria-hidden` 装饰 | `FeatureTree.tsx`、`docs/parity/phase1-parity-matrix.json`（FT-01..FT-12） |
| 表单读面 | `getFeatureFormModel` 在 RPC 1.90 存在，**前端零消费**；`FeatureFormField` 仅 `number/json/boolean/edgeRefs/faceRefs/readonlyText`，`label` 是自由文本而非 i18n key，无 default/条件/互斥/单位/顺序 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`；工作树检索 |
| 表达式/单位适配 | `modeling-field-contract` 把既有字段适配到 shared `FieldSpec`/`ParamValue`；纯函数、加法式；不是表单元数据源 | `internal/modeling-field-contract.ts`、`components/ExpressionNumberField.tsx` |
| v2 写门 | `off/shadow/enforce`；安全创建类型/拓扑创建类型白名单；`V2WriteDeclarationHint` 9 个对话框共用；`featureOpParamsDeclaration` 单点构造 `paramsVersion`/`paramsDigest` | `internal/rpc-v2-write-gate.ts`、`dialogs/V2WriteDeclarationHint.tsx`、`internal/params-write-declaration.ts` |
| 选择 | 唯一权威 `store.canvas.selection`；`connection.selectionSet` 只做 part 选择单向投影；子实体不写入 selectionSet | `internal/selection-authority.ts`、`stores/use-part-studio-store.ts` |
| 装饰/预览 | 草图曲线/约束 glyph/尺寸/预览均为显示装饰；extrude/revolve 预览是客户端近似；fillet 有 `previewFeatureOp` 影子预览；尚无统一 `validate→plan`/planDigest | `internal/feature-preview.ts`、`canvas/FeaturePreviewOverlay.tsx`、`hooks/useFeatureSystem.ts` |
| 草图诊断 | v1 仅有 DOF 颜色/status 与约束 glyph；v2 glyph 默认 off；无 Constraint manager/Profile inspector/DOF 面板；`SketchStatusReadout` 只显示长度/光标坐标 | `hooks/useSketchCurveDecorations.ts`、`internal/sketch-v2-constraint-glyphs.ts`、`components/SketchStatusReadout.tsx` |
| v2 分析/输出读 | `SketchSolveResult`（v2）有 status/dof/冲突/冗余/failed/acceptedAsDriven/diagnostics，但**无 UI 读 RPC**；`getSketchV2Output` 只读已持久化 output/validity | `luban-cad/packages/shared/src/modeling/sketch-ir.ts`、`LubanFeatureRpcInterface.ts` |
| typed tabs | `LubanTab`/`TabDirectory`/`WorkspaceModule` 契约已在 shared 导出；无 `listTabs` RPC；当前页签仍走 `usePartStudios` registry + URL | `luban-cad/packages/shared/src/modeling/workspace.ts`、`components/PartStudioTabs.tsx` |
| i18n | en/zh-CN 两套词表（当前工作树约 2.4k 键；不作门槛）；已有键对称/CJK/本地化测试 | `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}`、`src/common/i18n/test/i18n.test.ts` |
| 视觉/证据 | `visual.spec` 6 张旧钉版（画布 mask）；旧基线不等于 Phase 1 Onshape 1:1；W0-C 树/UI 22 行 not-collected | `luban-cad/apps/web/e2e/visual.spec.ts`、`docs/parity/ONSHAPE-1TO1-W0C-TREE-UI-SESSION-PLAN-2026-12-08.md` |

### 1.3 S2/S5 内部切片事实（不是产品接口）

| 切片 | 已完成（工作树证据） | 未完成/边界 |
|---|---|---|
| S2-01 | `history-schema.ts`：`HistoryTreeRowV1` 包装 canonical `HistoryRow`（9 kinds/5 states/inputs/outputs/rollback/fault/pending），增加显示 `treeIndex` 与 `ports`；row-kind 首切片仅 feature/sketch/plane/variable，其余 5 类显式 deferred；legacy `FeatureTreeEntry` 投影只在 `orderKey` 唯一全序时映射；身份只取 `featureInstanceId`/v1.87+ `stableId` | 模块 internal、不导出、无 RPC、无 web 消费；BIS 持久化/真栈/CCB 未做 |
| S2-02 | `history-ports.ts`：多输出 ports schema；portId 语法/保留字/确定性顺序/单生产者；单输出必须 `main`；多输出允许零个 `main`（D-R5 未决，刻意不预判 Split/Mirror） | 多输出执行/求值/缓存/写回未做；D-R5 未决 |
| S5-01 | `feature-manifest-runtime.ts`：strict parser/canonical hash v2/handshake；21/21 entries；`formSchema` 仅 number/boolean/string + labelKey/unit/default/min/max/group | internal、不导出、无 RPC、无 enforce；当前 generated artifact **21/21 `paramVersion:0`**（占位，未冻结），绝大多数字段无 default/条件/互斥/选择约束 |
| S5-02 | `feature-params-schema.ts`：strict JSON Schema 子集（`$id/additionalProperties/const/default/items/maxItems/maximum/minItems/minimum/properties/required/type`），unknown keyword fail-closed | 不支持 `if/then/oneOf/anyOf`；不能表达条件可见/条件必填/单位/选择约束 |
| S5-03 | `feature-definition-v1.ts`：`FeatureDefinitionV1`/`OpDefinitionV1` 21/21；inputs/outputs/ports/structuralKeys（含 `readOnlyOnEdit`）/risk/hitl/toolSpec/capability | internal、不导出、未接 RPC/UI；`legacyMainPort` 仍是单输出默认 |

> **关键结论（诚实）**：结构上的“单一 manifest/definition”已经存在，但**内容尚未
> 达到可驱动产品表单的程度**：21/21 `paramVersion:0`、`formSchema` 不含条件/
> 互斥/选择约束/完整单位/默认证据；`inputs.required` 也未表达条件必填。任何
> “manifest-driven 产品表单”必须等待逐类型 `paramVersion>0` + live 默认/条件证据 +
> 契约提升/CCB；当前只能做 **shadow/test-only** form model 或只读对照，不得以
> 占位 schema 生成产品默认值/禁用态。

### 1.4 关键缺口（S7 必须解决的现状问题）

1. **表单第二事实源**：`FeatureDialog` 与 8 个专用对话框各自手写字段、默认、禁用、
   校验与载荷；`getFeatureFormModel` 有 RPC 无消费；manifest/definition 有结构无
   产品内容。
2. **创建/编辑不同构**：通用对话框仅 8 类支持 `updateParams`；其余只有只读提示或
   专用对话框；编辑回滚到创建边界/Final 未实现。
3. **树身份/状态不足**：只有 v1 `FeatureTreeEntry`/`orderKey`/`status`/`suppressed`；
   无 `historyPosition`/`treeIndex`/ports/rollback/Final/pending/fault/last-healthy；
   回滚条是装饰。
4. **诊断碎片化**：DOF 仅颜色；无 Constraint manager/Profile inspector；v2 solve
   结果无读面；冲突/冗余/部分冗余不可定位；接受 driven/拖拽未接。
5. **能力/命令手写**：ribbon/capability/palette 三处手写，manifest `toolSpec` 未消费；
   gated 口径与能力账本可能漂移。
6. **预览不共享 plan**：客户端近似 + 个别 `previewFeatureOp`；无 planDigest/stale
   拒绝；失败可能 `ok:true + status=1`（S2-05 目标修复）。
7. **v2 UI 未产品化**：v2 显示/拾取/工具/尺寸/输出切片默认 off；无 v2 树/诊断/表单。
8. **typed tabs 未接**：`LubanTab` 契约存在但无 `listTabs`/UI；状态键仍以 Part
   Studio registry/URL 为主。
9. **证据/视觉基线缺失**：UI-01..UI-10/FT-01..FT-12 not-collected；旧视觉钉版不是
   Phase 1 1:1；无已批准的 UI 性能数值。
10. **v1 表单退役无路径**：没有“冻结—迁移—退役”的分片计划；直接删除会失去当前
    产品能力。

---

## 2. 目标、非目标与原则

### 2.1 目标

1. 建立 **v2-only UI 框架**：所有新 UI 只消费 v2 目标契约（manifest/definition/
   history/ports/solve/output/typed tabs），不新增 v1 能力，不建立第二套 v1 UI。
2. **单一 UI 元数据源**：字段/顺序/默认/单位/条件/互斥/选择约束/结构键/风险/
   HITL/命令/能力由同一版本化输入生成或校验；UI 不手写第二套。
3. **创建/编辑同构对话框**：manifest-driven 表单、统一字段渲染器、共享
   `validate→plan`、稳定 code/path 错误、预览/确认/取消/undo/HITL。
4. **树/历史投影**：消费 S2 `HistoryTreeRowV1`；typed rows/tabs/status/ports/
   rollback/Final/suppress/fault 的显示边界；显示顺序不成为第二事实。
5. **诊断 UX**：DOF/Constraint manager/Profile inspector/冲突/冗余/接受 driven/
   拖拽，全部消费单一 solve 结果与 output 诊断；不伪造、不第二权威。
6. **命令/选择/预览**：manifest+证据门生成命令/能力；唯一选择权威；唯一预览
   管道；HITL；gated 诚实。
7. **质量与证据**：错误/i18n/a11y/性能/测试策略；E0–E6；真栈与 Onshape live 门。
8. **可回滚迁移**：S7-01..S7-10 分片、默认 off、v1 路径保留直至证据 + CCB；
   最后才退役 v1 手写表单。

### 2.2 非目标

- 不实现单个特征/草图家族的完整字段/分支语义（归家族 AIRR/子 AIRR；S7 只定义
  来源与呈现方式）。
- 不实现 Assembly/Drawing/Variable Studio/Configurations UI（P1-B/P2）；只按
  typed tabs/能力 gated 预留。
- 不新增第二选择/undo/预览/表单/事务/诊断权威；不改标准工具生命周期。
- 不新增内核/native 能力；不接 ACIS STEP/healing/TrueForm/libslvs 新面。
- 不复制 Onshape 资产/截图/DOM 到公共仓；不复制 FreeCAD 代码/文案/默认。
- 不宣称 P1-A/S7/Gate/Stage/release 完成；不宣称 1:1。
- 不删除 v1 代码/文档/证据；退役是 C5 的独立 HITL 动作。

### 2.3 原则

| 原则 | 含义 |
|---|---|
| **单一来源** | registry ≠ runtime；runtime 只读生成物。UI 字段/默认/禁用/校验不得手写；legacy 表单冻结、不扩展 |
| **投影而非事实** | 树/诊断/预览/装饰是投影；model facts 只在 params/BIS/历史契约；UI 不持有模型事实 |
| **身份分离** | 显示顺序/数组下标/行号不是身份；身份只用稳定 ID；`treeIndex` 与 `historyPosition` 分离 |
| **失败封闭** | 未知版本/未知字段/非法身份/缺失 solve/output → 不可用/稳定诊断/零写，不猜、不假绿 |
| **默认 off/逐类型** | 新 UI 默认 off；每类型独立证据 + CCB；v1 路径保留直至迁移完成 |
| **单一权威** | 选择=`store.canvas.selection`；undo=`BriefcaseTxns`+标准事务；预览/提交共享 plan；诊断=solve 结果 |
| **证据优先** | 无 live 不标 full/1:1；Help/FreeCAD 不作 oracle；不硬编码过期基线 |
| **公共边界** | 公共仓只写公开、脱敏事实；私有实现/证据只类别级引用 |

### 2.4 五区壳职责（布局不是事实源）

| 区 | 职责 | 不承担 |
|---|---|---|
| 顶栏 | 文档/分支/分享/用户/保存版本入口 | 表单/树/诊断事实 |
| 左栏 | 特征/零件树投影、筛选、树命令入口 | 第二历史/ports 事实 |
| 画布 | viewport、选择、预览装饰、**特征对话框宿主**（非模态内联） | 第二选择/预览/undo 状态 |
| 右停靠 | 工具设置/版本历史/显示设置页签 | 第二对话框宿主/第二表单源 |
| 底部 | 页签条（typed tabs 目标）+ 状态栏 | 第二 scope 识别/隐藏写目标 |

- 对话框固定在画布内联宿主（对齐 Onshape 非模态特征面板），不把同一表单同时
  挂到 dock；dock 的 `toolSettings` 只放工具设置，不是第二表单。
- 五区壳的可见状态（宽度/展开/页签）是会话 UI state，不写模型/BIS；切 scope/tab
  时按 document+tab 键清空/重挂。

---

## 3. 目标数据流（v2-only 单一事实源）

### 3.1 单一来源链

```text
[PartStudioInterfaceRegistry  (authoring; versioned; contractHash)]
   │  generate + verify (CI diff=0; fail-closed unknown)
   ▼
[FeatureManifestSet (paramsSchema/formSchema/inputs/outputs/structuralKeys/
 │          risk/hitl/toolSpec/capability/i18n/tests; manifestHash)]
   │  project (S5-03; no second authoring)
   ▼
[FeatureDefinitionV1 / OpDefinitionV1]      [FieldSpec / params schema]
   │        (ports/inputs/structural/risk/hitl)      (validation/units/conditions)
   ▼
[FeatureUiDescriptorV2  (UI projection; digest; read-only)]
   ├─► form model ──► 通用对话框/专用字段渲染器
   ├─► command/capability descriptor ──► ribbon/palette/Agent
   └─► tree row metadata (label/icon/type only)
```

`FeatureUiDescriptorV2` 是本 ADR 的**伞形名**：由 form model（§5.1）、command
descriptor（§4.1）、structural/ports/tree metadata 组成；具体形状见 §4/§5/§6，
不是新的 god manifest，也不复制 registry 字段。

**写路径**（唯一）：

```text
form input ──► shared validate (schema/FieldSpec) ──► validate→plan (S2-05)
   ├─ preview: plan + shadow/display; zero write
   └─ commit: FeatureOp / applySketchEdit (standard txn; one undo group)
```

**读路径**（唯一）：

```text
S2 HistoryRow/ports ──► tree view model
S3 SketchSolveResult ──► diagnostics view model
C3 SketchOutput/validity ──► profile/Region/DOF display
getBodies/getSketchDesign/... ──► selection/render data
```

### 3.2 所有权表

| 数据 | 唯一 owner/来源 | UI 允许做什么 | UI 禁止做什么 |
|---|---|---|---|
| 接口身份/字段/默认证据/验收/迁移 | `part-studio-interface-registry.json`（authoring，版本化） | 只读/消费生成物 | 手写字段/默认/条件；修改 registry |
| 可执行 manifest（params/form/inputs/outputs/structural/risk/hitl/tool） | Feature Manifest Set（S5-01） | 只读/校验 hash | 手写第二份 manifest/字段表 |
| 定义投影 | `FeatureDefinitionV1`/`OpDefinitionV1`（S5-03） | 只读 | 在 UI 复制 ports/structural 逻辑 |
| 参数校验/单位/条件/互斥/公差 | `params.ts` `FieldSpec` + `feature-params-schema` + `validateFeatureParamsAgainstSchema` | 调用共享校验 | 自写数值/单位/条件校验作为最终裁决 |
| 历史/端口 | S2 `HistoryRow`/`HistoryPortV1` | 只读投影/显示 | 本地改历史/ports；用 orderKey 当身份 |
| 草图求解诊断 | `SketchSolveResult`（S3） | 呈现/筛选/定位/发命令 | 本地推导冲突/冗余/DOF |
| 草图输出/Region | `SketchOutput`/`OutputRecord`（C3） | 只读呈现/选择 | 本地造 Region/area/index 当身份 |
| 选择 | `store.canvas.selection`（X-03） | 唯一读写入口 | 第二选择 store/selectionSet 双向桥 |
| undo/事务 | `BriefcaseTxns` + 标准工具/CommandJournal | 订阅状态/发标准命令 | 自管 undo 或半成功 |
| 预览 | `validate→plan` + viewer 装饰 | 显示/取消 | 写事务/伪造几何/第二预览状态 |

### 3.3 运行时不变量

1. **UI 不写模型事实**：任何写都经 `LubanFeatureRpcInterface` FeatureOp 或
   `EditTools.startCommand` + 标准 IPC；UI state 不是事实源。
2. **descriptor digest**：form/command descriptor 带
   `(featureType, paramsVersion, definitionVersion, contractHash, manifestHash)`；
   运行时 mismatch → fail-closed/只读/隐藏，不回退手写字段。
3. **单位/格式唯一**：数值解析/单位换算/格式化走 shared；UI 不维护第二套换算表。
4. **身份唯一**：树/端口/选择/Region/约束身份只用稳定 ID；显示序号只做显示。
5. **v1/v2 不混写**：v2 行只能走 v2 写门；v1 行只能走 v1 路径；UI 必须从读面
   代际判定，不得“v2 UI + v1 载荷”或反之。
6. **legacy 冻结**：未迁移类型的旧对话框/旧树映射只修 bug，不新增字段/默认/
   禁用逻辑；新增内容必须进入 registry/manifest 并走本 ADR 的迁移门。

### 3.4 契约提升路径（当前阻塞）

当前 `feature-manifest-runtime.ts`、`feature-definition-v1.ts`、
`feature-params-schema.ts`、`history-schema.ts`、`history-ports.ts` 均为
**internal、不导出、无 RPC**；`params.ts`/`params-envelope.ts`/`history-contract.ts`/
`workspace.ts` 已在 modeling freeze 表面。UI 不能直接 import internal 模块。

可选提升路径（CCB 决定，见 §11）：

| 选项 | 内容 | 优点 | 风险 |
|---|---|---|---|
| **A（建议）** | 把 descriptor/form 读面作为 shared 导出或 additive read RPC；单一生成物；hash/握手 | 单一来源、可校验 | 需 interfaceVersion bump/CCB/freeze/bundle |
| B | 生成器额外产出 web-local generated artifact（同一 authoring，CI diff=0） | 不阻塞 CCB | 两份构建产物，需强 diff 门；仍不得手写 |
| C | 运行时 RPC 返回 manifest/descriptor | 服务端权威 | 新增 RPC/延迟/缓存/握手复杂 |
| D | 继续用 `getFeatureFormModel`/手写表单 | 无契约变更 | 第二事实源、窄 DTO、无默认/条件/多语言；**拒绝** |

> 在 A/B/C 任一落地前，S7-05 只能做 **test-only/shadow form model**；产品表单
> 保持 legacy，不得用 `paramVersion:0` 的占位字段生成产品默认值/禁用态。

---

## 4. D-S7-01：命令/能力框架

### 4.1 命令描述符（提案）

```ts
FeatureCommandDescriptorV2 {
  commandId: string;              // manifest.toolSpec.commandId；Agent 同键
  toolId?: string;                // 既有 IModelApp toolId（有则复用）
  labelKey: string;               // i18n key，不是文案
  tooltipKey?: string;
  iconKey?: string;               // 自研图标键；不复制 Onshape 资产
  ribbonGroup: 'selection'|'sketch'|'create'|'shape'|'pattern'|'combine'|
               'directEdit'|'reference'|'frames'|'sheetMetal'|'custom';
  order?: number;
  shortcut?: string;              // 以 live 证据为准；OS/浏览器差异显式
  capabilityKey: string;          // 能力账本/注册表键
  capabilityState: 'full'|'gated'|'blocked-license'|'blocked-kernel'|'unavailable';
  gatedReasonKey?: string;        // 诚实原因（本地化）
  featureType?: string;           // 参数化特征入口
  risk?: 'safe'|'destructive';
  hitl?: 'none'|'preview+confirm';
  contractHash: string;           // descriptor digest
}
```

### 4.2 单一命令注册表

- ribbon、命令搜索、快捷键表、Agent 工具白名单**共用**同一
  `FeatureCommandDescriptorV2` 列表；不允许 ribbon 一份、palette 一份、Agent 一份。
- 生成源：manifest `toolSpec`/`capability`/`i18nKey` + interface registry
  （命令/图标/分组/顺序）+ 能力账本/证据状态（**只读投影，不是第二账本**）。
- `gated` 项保持“可见、可点、诚实解释”，不灰化/不删减（与当前 spec §5 一致）；
  `blocked-license`/`blocked-kernel` 显示稳定原因，不提供假入口。
- 未注册/未接线命令不得以 `tools.run` 假成功；失败必须可见（toast/引导/诊断）。
- 快捷键只在有 live 证据时登记；无证据不猜；OS/浏览器差异记录在描述符/测试。
- Agent 复用同一 `commandId`/`toolId` 与同一 FeatureOp；禁止第二套建模 API。
- 命令激活与对话框 active 态仍按既有 `dialog-active-tool` 路由；不新建第二状态机。
- P1B `UI-08`（配置 UI）不在本 ADR 实现；入口保持 gated/off 并显示诚实原因，
  不做占位表单/假控件；F-16 的配置界面另立 AIRR/ADR。

### 4.3 选项与取舍

| 选项 | 内容 | 结论 |
|---|---|---|
| A（建议） | manifest/registry 生成命令描述符；手写 registry 仅作 shadow 对照后退役 | 单一来源、可测 drift |
| B | 保留手写 ribbon-registry 为唯一源 | 与 manifest/capability 漂移；拒绝长期 |
| C | 运行时从后端拉命令表 | 增加 RPC/启动依赖；只在 A 的读面需要时使用 |
| D | 每工具 UI 自行判断能力 | 第二能力权威；拒绝 |

---

## 5. D-S7-02：表单/对话框框架

### 5.1 表单模型（提案；非冻结契约）

```ts
FeatureFormModelV2 {
  featureType: string;
  paramsVersion: number;
  definitionVersion?: number;
  labelKey: string;               // 标题
  descriptionKey?: string;
  risk: 'safe'|'destructive';
  hitl: 'none'|'preview+confirm';
  preview: 'none'|'shadow';
  fields: UiFieldSpecV1[];        // 顺序=数组序；group/order 可覆盖
  inputs: FeatureFormInputV1[];   // selection/reference/query 约束
  outputs: FeatureFormOutputV1[]; // ports（显示/多输出）
  structuralKeys: FeatureDefinitionStructuralKeyV1[]; // readOnlyOnEdit（复用 S5-03 形状）
  contractHash: string;
  manifestHash?: string;
}

UiFieldSpecV1 {
  name: string;                   // params path；与 schema 一致
  labelKey: string;
  descriptionKey?: string;
  group?: string;
  order?: number;
  inputKind: 'selection'|'keyboard'|'toggle'|'list'|'readonlyText';
  valueKind: 'length'|'angle'|'number'|'boolean'|'enum'|'string'|
             'reference'|'query'|'array'|'tolerance'|'json';
  unit?: string;                  // canonical（mm/deg/...）
  default?: unknown;              // 仅 defaultsEvidence 支持时
  min?: unknown; max?: unknown;   // Quantity/枚举边界
  ordered?: boolean;
  conditional?: FieldCondition[]; // 复用 params.ts（required/visible/enabled）
  mutex?: string[][];
  selection?: { filter?: string[]; min?: number; max?: number|null; ordered?: boolean };
  readOnlyOnEdit?: boolean;
  tolerance?: FieldToleranceSpec;
}
```

> 类型别名/槽位定义：AF-1 freeze review 对 `FeatureFormModelV2`、
> `UiFieldSpecV1`、`FeatureCommandDescriptorV2` 以及
> `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位的规范形状见
> `docs/architecture/AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`；S7 仍
> Draft/Pending，附录不构成批准/冻结。

`UiFieldSpecV1` 是 `FieldSpec` 的**展示包装**：校验仍以 `FieldSpec` +
`validateFeatureParamsAgainstSchema` 为唯一裁决；展示包装只增加 labelKey/group/
order/selection/readOnly 等表现字段。两者由同一 registry 行生成并交叉校验。

### 5.2 单一表单源与生成门

1. **authoring**：`part-studio-interface-registry.json` 的 `fieldMetadata` 是字段
   身份/顺序/证据来源；`defaultsEvidence` 是默认值证据声明。
2. **规范化**：registry 的 `inputKind/valueKind/conditional(string)/mutex(string[])/
   tolerance(boolean)/unit(string)` 必须映射到 `UiFieldSpecV1`/`FieldSpec` 的固定
   词表；未知/不可映射 → fail-closed（生成器诊断），不得猜。
3. **生成**：Feature Manifest `formSchema`（需扩展为新 schema 版本；暂称
   formSchema-v2）由 registry 生成；`FeatureDefinition` 的 inputs/outputs/
   structural keys 与 manifest 一致；UI descriptor 再由 manifest+definition 投影。
   CI 要求 generated diff=0。
4. **校验**：所有硬校验走 shared（schema + FieldSpec）；UI 的 disabled/visible
   只是 UX，条件字段不得因为隐藏而跳过 schema 校验；隐藏但 required → 显式错误。
5. **默认值**：只能来自 `defaultsEvidence` 支持的 `default`；无证据则不得显示
   自造默认值（可显示空/必填/“默认待采集”），不得静默用 0/1/枚举首项。
6. **单位**：canonical mm/deg；显示单位可 per-field；换算/格式化走 shared；
   UI 不维护第二套换算表。
7. **顺序/分组**：只来自 `order`/`group`/数组序；不得在组件内硬编码顺序。
8. **漂移门（建议）**：
   - 生成物 golden/hash 测试；手写 manifest/字段表出现即红；
   - 每个字段被 dialog 渲染必须能在 descriptor 找到；每个 descriptor 字段必须有
     renderer 或显式 unsupported（fail-closed，不静默丢失）；
   - 默认值/条件/互斥 golden 对照 registry 证据；不允许 UI 常量覆盖；
   - 迁移期旧对话框若仍手写字段，必须列在 legacy 清单，禁止新增字段（代码审查 +
     字段名扫描测试）。

### 5.3 字段渲染器

| `inputKind`/`valueKind` | 渲染器 | 选择/校验 |
|---|---|---|
| keyboard + length/angle/number | 数值/表达式字段（复用 `ExpressionNumberField`/`modeling-field-contract`） | 单位/量纲/min/max/表达式错误；单位显示与 canonical 分离 |
| toggle + boolean | 复选框/开关 | 无默认不勾选；空格键切换（live 对齐） |
| list + enum | 下拉（方向键/Enter；live 对齐） | 枚举值来自 schema；不自由输入 |
| selection + reference/query/array | 拾取字段（chips/多选/顺序） | 过滤/最小/最大/排序来自 `inputs`/`selection`；唯一选择权威 |
| readonlyText | 只读文本/摘要 | 不提交；结构键回显 |
| tolerance | 共享 Tolerance 组件 | 适用性来自 FieldSpec；不适用 fail-closed |

专用交互（剖面选择器、边拾取、面拾取、轴候选等）是**字段渲染器**，不是独立表单：
它们消费同一 field/input 约束、同一校验、同一错误面；不得各自保存/提交 params。

### 5.4 创建/编辑同构

1. **同一 `FeatureFormModelV2` + 同一组件**；`mode: 'create'|'edit'` 只影响：
   - edit 用读面 `initialParams` + `paramsVersion`/`paramsDigest` 回显；
   - `structuralKeys.readOnlyOnEdit=true` 的字段只读（源特征/轴/面/body 等），
     不允许经 `updateParams` 翻转；
   - edit 显示“编辑回滚到创建边界”的只读预览与 `Final`（若 live 语义确认；
     Help 记录 `[H]`，live 未采 `[L]`）。
2. **初始值**：只来自读面 params 与 descriptor 默认；不合并第二套 state；
   旧库缺字段按 schema 缺省/迁移规则处理，不猜。
3. **提交载荷**：单一 `buildFeatureOpParams`（纯函数）从 form state 生成；创建走
   `insertFeature`，编辑走 `updateParams`；`paramsVersion`/`paramsDigest` 由
   `featureOpParamsDeclaration` 单点构造。
4. **v2 写声明**：行 `paramsVersion:2` 或 v2-only 类型时显示声明；`off` 只允许
   v1 行；`shadow` 仅校验/预览、提交零写（稳定拒绝）；`enforce` 才携带 v2 声明；
   `blocked` 显示 code/path。绝不“v2 UI + v1 写”或静默回退。
5. **只读/租约**：`canEdit=false` 时提交禁用 + 诚实提示；租约未持时提示“提交将
   等待租约”（不谎报只读）；双击/切 tab 的写目标绑定在打开时捕获，提交时校验
   workspace/tab 未变（ADR-G2-03 §2.3）。
6. **一对话框**：同一 tab 只允许一个活动特征对话框；切换 tab/scope 关闭或重挂；
   不开第二套 dialog store。

### 5.5 校验与错误面

- **单一校验**：`validateFeatureParamsAgainstSchema` / `validateFieldSpecs`
  （`requireFreshResult` 在 plan/commit 使用）+ FeatureOp 后端复核；UI 不把
  自写 rule 当最终裁决。
- **错误信封**（提案，复用既有诊断形状）：
  ```ts
  UiDiagnosticV1 {
    code: string;        // 稳定、locale-neutral；来自 shared/backend
    path: string;        // params/field 路径（dot/JSON pointer 约定需统一）
    messageKey?: string; // 本地化键；缺省用 code 兜底
    severity: 'error'|'warning'|'info';
    details?: Record<string, unknown>;
    retryable?: boolean;
  }
  ```
- 字段错误按 `path` 命中字段；无法命中的错误进表单级 `role=alert`；标题红/黑状态
  按 live 证据实现（`[H]` 记录标题红黑；live 未采 `[L]`）。
- 禁止解析后端字符串决定 UI 状态；禁止 `ok:true + status=1` 假成功；失败零变更 +
  结构化错误 + 重试/恢复路径。
- 表达式错误消费 shared 结构化 detail（`ExpressionErrorDetail`），本地化 key 与
  变量链展示；不把错误映射成 0。

### 5.6 预览/确认/取消/HITL

- `preview`/`OK`/`Cancel` 状态机：`idle → editing → validating → previewing →
  submitting → committed/cancelled/failed`；提交中禁重入；失败保留输入并显示
  code/path；取消丢弃本次输入（零写）。
- **共享 plan**：预览与提交调用同一 `validate→plan`，返回同一 `planDigest`；
  提交携带 expected digest；stale/不同 plan 在执行前拒绝、零写（S2-05；当前
  尚未产品化）。
- **预览零写**：不写 params/BIS/cache/ID/OpLog/undo/push；不隐式 warm；
  冷缓存 preview fail-closed（不写几何）。
- **预览显示**：新体积=半透明灰；选中面域/边=橙色；`Show final/previous` 按 live
  证据（`[L]`）；无预览能力时诚实“无预览”，不用客户端近似冒充内核结果。
- **HITL**：manifest `risk:destructive` 且 `hitl:preview+confirm` 的操作走
  预览→确认→提交+审计；可撤销的删除可按 live 直接执行（代码头注记录的 live
  2026-11-13：删除特征无确认，`[W]` 引用；本 ADR 未重新采集 `[L]`），但不可逆
  动作永远 HITL；不得静默。
- **undo**：一次 accept=一个操作组/一次 undo（S2-06）；preview/cancel/no-op 不进
  用户栈；对话框不自行制造 undo 项。

### 5.7 专用对话框收敛

- Hole/CPlane/Shell/MoveFace/Draft/Transform/SplitPart/FeaturePattern 最终收敛为
  “通用表单壳 + 注册字段渲染器 + 专用布局/帮助”；不得各自维护字段表/默认/校验/
  载荷构造。
- 迁移前专用对话框冻结：只修 bug，不新增字段；其字段必须能映射到 registry 行；
  迁移后旧组件删除或变成纯布局包装。
- 草图对话框（SketchDialog）属于草图域（S4），不并入特征表单；但其创建/编辑/
  取消/确认/错误/键盘语义应复用本框架的共同部分。

### 5.8 选项与取舍

| 选项 | 内容 | 结论 |
|---|---|---|
| A（建议） | manifest/definition → `FeatureFormModelV2`；一个通用对话框壳 + 字段渲染器 | 单一来源、创建/编辑同构、可测试 |
| B | 扩展 `getFeatureFormModel` 作为表单 RPC | DTO 太窄（无默认/条件/单位/多语言/结构键）；拒绝为新源 |
| C | 保留每类型手写对话框，只做样式统一 | 继续第二事实源；拒绝 |
| D | 运行时从 registry 直接渲染（不经 manifest） | registry 未运行时可用/未冻结；只可作为生成源，不作为运行时依赖 |

---

## 6. D-S7-03：树、typed tabs 与 S2 历史投影

### 6.1 唯一树读模型

**canonical**：S2 `HistoryTreeRowV1`（`HistoryRow` + display `treeIndex` + ports）。
**view model**（UI 自建、纯投影）：

```ts
TreeRowViewV1 {
  rowKey: RowId;                  // canonical rowId；不是数组下标/entry.id
  featureInstanceId?: FeatureInstanceId;
  stableId?: string;              // v1.87 legacy fallback only; 不是 canonical 身份
  displayIndex: number;           // = treeIndex；仅显示
  historyPosition: number;        // 语义位置；reorder 才变
  rowKind: 'feature'|'sketch'|'plane'|'variable'|...; // 未支持 kind 显式 unsupported
  name: string;                   // 用户命名或 i18n 类型+序号（序号仅显示）
  typeLabelKey?: string;
  status: 'active'|'pending'|'faulted'|'suppressed'|'rollback-clipped';
  suppressed?: { cause; causedByRowId? };
  fault?: { code; severity; diagnostics; lastHealthyOutputRevision? };
  rollback?: { clipped; cursorRevision? };
  pending?: { sinceRevision; dirtyRowIds? };
  ports: readonly HistoryPortV1[];
  outputs: readonly HistoryRowOutputRef[]; // validity/current
}
```

- **不变量**：`displayIndex`/分组/过滤/展开/缩进是 projection；纯显示排序不得改变
  求值；用户“历史重排”必须走显式命令并改变 `historyPosition`（ADR-MAP-08 §2.4）。
- **身份**：只用 `rowId`/`featureInstanceId`；`stableId` 仅 legacy 投影回退；
  `FeatureTreeEntry.id`/`orderKey`/数组下标/显示行号永不作为身份。
- **状态**：直接使用 canonical `status`（优先级
  `rollback-clipped > suppressed > faulted > pending > active`）；内层状态保留；
  非 active 行不得显示 valid output；last-healthy 只显示、不可消费。
- **名称**：优先用户命名；否则 i18n 类型 + 同类型序号；序号是显示派生，不是身份；
  重排/删除后序号可变不转移身份。

### 6.2 读面选项

| 选项 | 内容 | 优点 | 风险/结论 |
|---|---|---|---|
| **A（建议）** | 新增 additive read RPC（如 `getHistoryTree`）返回 canonical rows/ports/treeIndex；default off | 干净、可版本化、支持 UI | 需 CCB/interfaceVersion bump；私有 backend 实现 |
| B | 在 `getFeatureTree` additively 加 `historyPosition/treeIndex/rowKind/ports/...` | 少一个新方法 | v1 `FeatureTreeEntry` 身份/语义混杂；易被当第二事实；只可作过渡 |
| C | web 侧用 internal `projectLegacyFeatureTree` 从 v1 entries 合成 | 无需 RPC | 仅 legacy 投影、无 ports/rollback；internal 未导出；只可 shadow 对照 |
| D | 继续用 v1 `orderKey` 树 | 零变更 | 无法支持 typed rows/ports/rollback；不满足 S7 |

> 在 A 未落地前，树保持 v1 读面；B/C 只能 shadow/只读对照，不得让显示投影成为
> 第二事实源。

### 6.3 树状态/抑制/fault/rollback/Final 的展示边界

| 状态 | 数据源 | UI 行为 | 禁止 |
|---|---|---|---|
| `active` | canonical status | 正常行、可编辑（受权限/lease） | 无 fault 时假装红/绿 |
| `suppressed` | suppression{cause, causedByRowId} | 斜体/灰显；级联原因可展开；下游状态诚实 | 把抑制当删除；隐藏下游故障 |
| `faulted` | fault{code,diagnostics,lastHealthy} | 红显 + 诊断 code/path + 重试/修复入口；不显示 valid output | 用旧几何冒充当前；假绿 |
| `rollback-clipped` | rollback{clipped,cursorRevision} | 回滚光标之后的行灰显；`Final` 只读预览全链；cursor 是命令结果 | 本地只改 UI 光标；Final 写库 |
| `pending` | pending{sinceRevision,dirtyRowIds} | 暂停/等待重算标识；不显示新输出 | 把 pending 当 active |
| ports/multi-output | `row.outputs` + `HistoryPortV1` | 显示 port role/kind/cardinality/validity；多输出行显式标注；无 main 合法 | 隐式合成 port/输出；用输出顺序当身份 |
| body 段 | `getBodies` 投影 | active authored / consumed / orphan 显示边界；consumed 视口隐藏 | 从 other model/副本猜 body |

- **写入**：insert/delete/reorder/rollback/Final/suppress 只有在对应 S2 命令/事务
  可用时开放；否则入口 gated/hidden + 稳定原因。UI 不做乐观本地改写；成功后经
  `onCommitted`/refresh 更新；失败零变更 + 诊断。
- **删除**：代码头注记录的 Onshape live 2026-11-13 为直接删除（可撤销、无确认）
  `[W]`；本 ADR 未重新采集 `[L]`，产品化前需复核 E3；即使按此实现也必须确保
  事务可撤销；不把“无确认”扩展到不可逆动作。
- **树筛选**：过滤只影响显示，不影响命令解析（沿用 `allFeatureRows` 语义）；
  过滤态计数显示“匹配/总数”；过滤不改变身份/顺序/求值。
- **隐藏**：`isHidden` 是会话显示态（store.canvas.hiddenIds/neverDrawn），不是
  模型事实；不得写 params/BIS。
- **变量行**：`variable`（S2-01 支持）具有历史位置（可见性受位置约束）；UI 只
  显示/跳转/编辑（若对应命令可用）；`queryVariable` 在 S2-01 为 deferred（见下条），
  不得按显示行号猜顺序；不把变量全局提升来掩盖顺序错误。
- **未支持 kind**：deferred 5 类（queryVariable/compositePart/derived/
  mateConnector/directEdit）显式 unsupported/后续，不静默丢弃/误映射。

### 6.4 typed tabs

- 契约：`LubanTab`（`tabId/tabType/name/order/workspaceRef/modelSet/sourceRef/
  capabilities/health/metadata`）与 `TabDirectory`（`listTabs/getTab/
  resolveWorkspace`）已在 `workspace.ts` 导出；`order` 是显示顺序，不是身份；
  `tabId` 是 tab 身份；`health.state='damaged'` 可见但不可当可打开 scope。
- 当前 UI：`PartStudioTabs` 用 `usePartStudios` registry + URL，不是 `listTabs`；
  S6 `listTabs` RPC/后端未实现。S7 不自行实现 tab 数据源；在 S6 读面可用前保持
  当前页签，只按 `documentRef + workspaceRef/tabId` 设计状态键与对话框绑定。
- 目标：页签/树/对话框/选择/undo 状态键至少含 document+tab；切 tab 关闭或重挂
  对话框；旧 URL/legacy 合成只读；`UserLabel` 前缀不再作为新 tab 发现机制。
- 版本引用：`versionRef` 只在只读版本语义可用时写入；不能用名字冒充可解析版本。

### 6.5 性能与虚拟化

- 树读 O(rows+ports)，不触发 rebuild/写；显示虚拟化（只渲染可见行）；端口按需
  展开；200/1000 基线待 Owner 批准数值（D-I）。
- 过滤/排序/分组在内存 O(n log n) 上限；不做每行 RPC；不每帧重算。
- 大模型/多输出/深依赖下仍保持 UI 可交互；取消/超时可见。

---

## 7. D-S7-04：草图诊断/DOF/Constraint manager/Profile inspector

### 7.1 单一诊断来源

- **唯一事实**：`SketchSolveResult`（v2）：
  `status`（solved/underConstrained/overConstrained/failed）、`ok`、`dof`、
  `residualMax`、`diagnostics`、`failedConstraintIds`、`redundantConstraintIds`、
  `conflictRank`、`acceptedAsDrivenIds`、`solvedHash`、`validity`。
- **唯一输出**：`SketchOutput`/`SketchOutputValidity`（`solveStatus`、`valid`,
  `outputEligible`, `solvedHash`, `sketchRevision`）与 `diagnostics`/`wires`/
  `regions`。
- UI 只做：分组、筛选、排序、定位/高亮、选择、发命令；**不**计算冲突/冗余/
  部分冗余/DOF，不把启发式当最小冲突集，不从几何/颜色反推状态。
- 当前缺口：v2 solve 结果**没有 UI 读 RPC**；v1 `SketchDto.solve` 只有
  `status/dof/failedConstraintIds/conflictingRank/redundant?`。因此 v2 诊断面板
  在 read contract 落地前保持 gated/不可用（见 §11 CCB-04）。

### 7.2 读面选项

| 选项 | 内容 | 优点 | 结论/风险 |
|---|---|---|---|
| **A（建议）** | additive read RPC（如 `getSketchV2SolveResult`/`getSketchDiagnostics`）返回既有 `SketchSolveResult` 或其严格子集；default off | 单一来源、支持面板 | 需 CCB |
| B | 在 `getSketchDesign`/`getSketchV2Output` 响应中附加 solve summary | 少一个方法 | 可能与 design/output revision 语义耦合；需严格 pin |
| C | 仅用 v1 `getSketch` solve 驱动 v2 面板 | 无新 RPC | v1 DTO 不覆盖 v2 身份/冲突/冗余/acceptedAsDriven；拒绝 |
| D | 客户端本地求解/推断 | 无 RPC | 第二求解权威；拒绝 |

### 7.3 DOF/状态色与选择优先级

- 映射（消费 `status`/`validity`）：
  - `solved`（`dof===0`）→ 全约束（黑/正常）；`underConstrained`（`dof>0`）→
    欠约束（蓝）；`overConstrained`/`failed` → 问题（红）；`unavailable` → 灰/
    “诊断不可用”（诚实）。
  - 颜色仅草图打开时显示；约束 glyph 黑底灰=well-defined，白字红底=problem
    （`[H]` ps-sketch §4.7；live 未采）。
  - 选择优先级：问题实体/约束优先于重叠的正常实体（`[H]`；live 未采）。
- `failedConstraintIds`/`redundantConstraintIds`/`conflictRank` 直接驱动 glyph/
  行状态；不得根据“红色/位置”反推。
- 不把 `underConstrained` 当失败：设计可保存但 `outputEligible=false`（CH-S3-03）；
  下游特征必须 fail-closed；UI 显示“欠约束/不可用于下游”，不显示“已完全约束”。

### 7.4 Constraint manager（目标；默认 off）

- 入口：草图对话框 `Show sketch diagnostic tools` → Constraint manager（`[H]`
  ps-sketch §4.8；live 未采）。
- 数据：设计约束（stable constraint IDs）+ `SketchSolveResult` 状态 + 外部引用
  （仅在 v2 externalRefs 可用时）；不建第二约束列表。
- 功能（按 live 证据逐项验收）：
  - Type / Mode（Internal/External/In context）/ Status（Driven/Solved/Errors）
    筛选；可组合；Automatically select constraints 默认开；
  - Sort by constraint / Sort by entity；
  - 列表悬停高亮；选中约束在草图加黄框；实体选中浅黄；
  - Delete constraint / Remove selection；右键 Delete constraint/entity、
    Zoom to selection、Hide external references、Clear all；
  - `Show constraints`/`Show errors` 与 Sketch 对话框联动；
  - Sheet metal flat pattern 场景延后（P1-B）。
- 写入：删除约束/实体必须走 `applySketchEdit`/标准事务；一次操作一次 undo；
  UI 不本地改设计。
- 不可用：v2 external refs 未就绪时，External/In context 筛选显示不可用原因，
  不伪造空列表。

### 7.5 Profile inspector（目标；默认 off）

- 数据：`SketchOutput` 的 `regions/wires/diagnostics` + `validity`（开环/缺口/
  near-miss 诊断码由 S3/C3 提供）；不客户端猜轮廓。
- 显示：未闭合/缺口列表；点击高亮；Previous/Next；修复后消失（`[H]` ps-sketch
  §4.8/§5.5；live 未采）。
- 若 output 未生成/`output-unavailable`：显示“无法生成输出/原因”，不画假 inspector。

### 7.6 accept-as-driven / 拖拽

- accept-as-driven：过定义时显示提示/回执；用户显式接受后写 `driving=false`
  （或 `acceptedAsDrivenIds`）并保持浅灰不可编辑；不得自动翻转；undo 恢复；
  审计/回执字段由 S4-DIMENSIONS + S2-06 定义。
- 拖拽：预览帧零写、节流、可取消；松开一次 `applySketchEdit`/一组 undo；
  求解失败/取消零变更；中间帧不进 undo；v2 solver 未就绪时 v2 拖拽 gated，
  v1 拖拽保持现状。
- 约束推断：规则归 S4-constraints；UI 只显示提示/虚线/橙色/Shift 抑制/
  provenance；不伪造自动约束。

### 7.7 与 S3/S4 的边界

| 层 | 职责 | 不承担 |
|---|---|---|
| S3 worker/solver | 求解、DOF、冲突/冗余/部分冗余/畸形诊断、拖拽帧、accept 执行语义 | UI 展示/筛选/文案 |
| S4 constraints/dimensions | 约束/尺寸规则、推断、交点/象限、表达式语义 | 诊断权威/面板 |
| S7 UI | 呈现、筛选、排序、定位、命令、错误本地化、面板布局 | 求解/诊断算法/第二状态 |
| 私有 backend | 求解/诊断数据、持久化、事务 | UI 决策/第二套 solve |

> S4 诊断 AIRR 为条件批准（C1–C6），S3 AIRR Draft；未批准/未实现前，面板保持
> gated/默认 off，不宣称完成。

---

## 8. D-S7-05：选择/预览/HITL

### 8.1 选择唯一权威

- `store.canvas.selection` 是唯一选择事实源；`connection.selectionSet` 只做 part
  选择单向投影（`internal/selection-authority.ts`）；子实体（face/edge/vertex/
  sketch v2 entity/vertex/constraint）不写 selectionSet。
- 树选择→画布、画布拾取→树/chips、对话框 chips 都读写同一 store；不新增第二
  selection store/事件总线。
- 选择约束来自 `FeatureFormInputV1`/`FeatureDefinition.inputSpecs`：filter/
  min/max/ordered/multiplicity；字段渲染器执行并报告稳定错误；不做“先选后猜”。
- v2 实体/顶点选择只带 canonical stable ID；v1 定位句柄只作 legacy；非法 v2
  身份不进入选择/写目标（fail-closed）。

### 8.2 预览唯一管道

- `preview` 与 `commit` 共享 `validate→plan`；预览返回 plan/planDigest + display
  几何；提交携带 expected digest；stale/不一致在执行前拒绝。
- 预览显示：viewer 装饰/WorldDecoration（半透明灰新体、橙色选中面域/边）；
  不写事务/不进 OpLog/不占 undo/不发协同事件。
- 无预览能力或预览失败：显示“无预览/预览失败”+ code/path；不用客户端近似冒充
  内核结果；不阻塞提交（除非 schema/plan 失败）。
- 预览透明度滑杆只影响显示 alpha，不改变几何/参数（`[H]` ps-core §4.1；live
  未采）。

### 8.3 HITL

- `risk/hitl` 来自 manifest/descriptor；破坏性且不可逆 → 预览→确认→提交+审计。
- 可撤销的删除/抑制按 live 证据执行（代码头注记录 Onshape 删除特征直接执行、
  可 undo，`[W]`；本 ADR 未重新采集 `[L]`）；不得把“可撤销”误解为“无需确认”
  对不可逆动作。
- HITL 对话框必须显示操作对象/影响/取消路径；取消零变更；确认后一次事务/一次
  undo；失败零变更 + 诊断。
- Agent 与人工同权：同一 commandId/事务/HITL；禁止服务账号直通用户路径。

---

## 9. D-S7-06：错误/诊断 UX、i18n、可访问性、性能与测试

### 9.1 错误/诊断 UX

- 统一 `UiDiagnosticV1`（code/path/severity/details/messageKey/retryable）：
  - 字段错误 inline + `aria-describedby`；
  - 表单级错误 `role=alert`；
  - 异步预览/校验 `aria-live=polite`（不打断输入）；
  - 稳定 code 始终可见（详情/测试锚），文案可本地化。
- 不解析后端字符串；不把所有错误映射为通用文案；不隐藏红/警告。
- 失败路径：错误 → 保留输入 → 可重试/恢复 → 零写；提交失败不关闭对话框；
  toast/树/状态栏使用同一错误对象。
- 诊断在树/草图/对话框的一致呈现：同一 code 同一文案/同一路径；树 fault
  可跳转定位；不复制报文。

### 9.2 i18n

- 所有用户可见文本走 i18n key；descriptor 使用 `labelKey`/`descriptionKey`，
  不使用自由文本 label。
- en/zh-CN 对称；禁止 en 带 CJK；键缺失 CI 红；不得硬编码中文/英文文案。
- 类型名/字段名/单位/错误/提示/快捷键/ARIA 标签均本地化；复数/变量插值用 i18n。
- 数字/单位解析与量纲走 shared；显示格式化复用现有 `decimal-format`（web）；locale
  小数/千分位一致。
- 错误 code locale-neutral；本地化文案与 code 可同时显示（详情）。
- 新增命名空间/键同 PR 更新两套 locale 与测试。

### 9.3 可访问性

- 特征对话框非模态（`role=dialog`, `aria-modal=false`，对齐 Onshape 内联面板）；
  画布仍可拾取/旋转（既有 os-31 live 注记，`[W]` 引用；本 ADR 未重新采集 `[L]`）。
- 键盘：Tab 顺序、方向键下拉、Space 勾选、Enter 提交、Escape 取消（`[H]` ps-core
  §4.1）；焦点进入首个字段、取消后返回触发元素；不劫持画布快捷键。
- 树：行/段头 `aria-expanded`/`aria-selected`/`aria-disabled`；右键菜单键盘可达；
  过滤输入可访问标签。
- 图标按钮必须有 `aria-label`/tooltip；错误/状态用 live region；颜色不作为唯一
  语义（同时给文本/图标）。
- 视觉：对比度/焦点可见/缩放；视觉基线含 a11y 断言（适用时）。

### 9.4 性能

- **B0 硬不变量**（D-I Owner 2026-12-06 部分批准）：flags-off 零额外
  RPC/IPC/WS/tile/写/draw/listener；pick/hover 零服务端调用；取消 ≤100ms 且零
  半写；冷开 target/head 不变。
- 绝对阈值（200/1000 特征、1k 实体/5k 约束、p50/p95）仍 **Pending**；本 ADR
  不写数字、不判 PASS。
- 设计措施：form model 按 `(type,version,hash)` memo；字段本地 state；校验/预览
  去抖；预览取消/代际守卫；树/诊断虚拟化；读路径不 rebuild/不写；大模型不阻塞
  事件循环。
- 测量必须在批准 fixture/机器/生产构建后；不以 3 个样本宣称 p95。

### 9.5 测试策略（E0–E6）

| 层 | 内容 | 证据等级 |
|---|---|---|
| 契约/golden | registry→manifest→descriptor/form model 生成/hash/未知字段/未知版本/条件/默认/单位/漂移门 | E0 |
| 单元/jsdom | 纯投影/状态优先级/错误 path/selection 约束/命令描述符/字段渲染/键盘/ARIA；不触 RPC | E0/E1 |
| StandaloneDb | 树/表单/诊断读面的 schema/持久化/失败零写（私有 backend 配对） | E1 |
| 真栈 UI e2e | 打开/创建/编辑/取消/失败零写/undo/redo/冷开/切 tab/stale plan/gated/HITL/诊断面板/预览零写 | E2/E5 |
| Onshape live | UI-01..UI-10、FT-01..FT-12、各家族 UI 行；字段顺序/默认/禁用/菜单/选择/预览/错误/快捷键 | E3（第二人复核后 accepted） |
| 几何/DOF oracle | body volume/centroid/bbox/实体数；DOF/status/冲突/Region | E4 |
| 性能 | 200/1000 特征、1k/5k 草图；p50/p95（数值待批） | E6 |
| 视觉 | Onshape live 基线；旧 `visual.spec` 重建；画布 mask | E3/E6 |

- **纪律**：jsdom-only 不得宣称完成；E1 的 StandaloneDb 部分必须真实数据库/事务；
  E2 不得用纯函数 Playwright 冒充；E3 不得用 `examples/live` 重放冒充；FreeCAD
  不能替代 E3/E4。
- 每个迁移类型至少：创建/编辑/取消/失败零写/undo/冷开 + 对应 live 行；缺一不
  进入下一阶段。
- 测试锚：稳定 `data-testid` + 可访问名；不以文案/像素作为唯一锚。

---

## 10. 分批迁移计划 S7-01..S7-10

> 说明：这里是**交付切片**编号，不是 AIRR §3.2 的 S7-01..S7-09 工作包编号；
> 对应关系见 §10.1。每片默认 off；未过证据 + CCB 前，v1 路径保持默认。
> “默认 off”指新 UI 不注册/flag off；不是删除旧 UI。

### 10.1 与 AIRR 工作包对应

| 本 ADR 切片 | 主要 AIRR WP | 内容 |
|---|---|---|
| S7-01 | S7-02/S7-05（契约前置） | 契约提升/read model/descriptor/form model 定义与 golden |
| S7-02 | S7-05 | 树只读投影（shadow） |
| S7-03 | S7-05 | 树交互（rollback/Final/suppress/insert/delete/reorder） |
| S7-04 | S7-06/S7-07 | 诊断只读面板（DOF/Constraint manager/Profile inspector） |
| S7-05 | S7-02 | form model runtime + 通用对话框 + 单类型 pilot |
| S7-06 | S7-02/S7-05 | manifest-driven 表单逐类型替换 |
| S7-07 | S7-01 | 命令/能力/ribbon/palette 投影 |
| S7-08 | S7-07/S7-08/S7-09 | 错误/i18n/a11y/性能/视觉/回归硬化 |
| S7-09 | S7-09 | v2-only 启用（迁移后文档/类型/CCB） |
| S7-10 | （C5 前置） | v1 手写表单退役准备/删除 |

### 10.2 阶段 A：只读/树/诊断（S7-01..S7-04）

> 阶段 A 以**只读**为默认：S7-02/S7-04 只读；S7-03 树交互在 S7-02 只读证据 +
> S2 命令/事务可用后**逐命令**开放，仍默认 off；没有对应命令时入口 gated，不做
> 本地乐观改写。

| ID | 内容 | 前置 | 默认/开关 | 退出证据 | 回滚 | v1 路径 |
|---|---|---|---|---|---|---|
| **S7-01** | 契约提升与只读模型：定义 `FeatureUiDescriptorV2`/`FeatureFormModelV2`/`TreeRowViewV1`/`UiDiagnosticV1`；生成/hash/golden；read RPC 或 generated artifact；不改变产品行为 | CCB 同意导出/RPC；S2-01/S2-02、S5-01..03 内部切片；ADR-MAP-20 版本列车 | 代码可合入；flag off/export shadow | E0：生成/hash/未知字段/版本失配/漂移门；契约 freeze/bundle | 撤销导出/RPC；无数据动作 | 是（不变） |
| **S7-02** | 树只读投影：消费 S2 rows/ports，渲染 typed rows/status/ports/diagnostics；与 v1 树 shadow 对照；只读 | S7-01；S2 read 面；E3 tree live 开始采集（不要求先 accepted） | flag `treeV2Read` off | E0/E1 + E2 只读（打开/读取零写）；shadow diff 逐行 | flag off → v1 树；无数据写 | 是 |
| **S7-03** | 树交互：insert/delete/reorder/rollback/Final/suppress（仅当 S2-03..06 命令/事务可用）；一次操作一次 undo；失败零写 | S7-02；S2-03..06 实现/证据；E3 live；CCB | 逐命令 flag off | E2/E5：真栈 insert/delete/reorder/rollback/Final/undo/冷开/失败零写；E3 | 关 flag → v1 树/append/tail；不删数据 | 是 |
| **S7-04** | 诊断只读：DOF/状态色/Constraint manager/Profile inspector 的呈现/筛选/排序/定位；数据来自 S3 solve read + C3 output；视图命令只读 | S7-01；S3 solve read 面；C3 output 读；S4 诊断条件；E3 | flag `diagnosticsV2` off | E1/E2：面板/筛选/定位/修复消失/失败不可用；E3 SK-G01..G09 逐行 | flag off → 现状色/status；无写 | 是 |

### 10.3 阶段 B：manifest-driven 表单逐类型（S7-05..S7-08）

| ID | 内容 | 前置 | 默认/开关 | 退出证据 | 回滚 | v1 路径 |
|---|---|---|---|---|---|---|
| **S7-05** | form model runtime + 通用对话框壳 + 字段渲染器 + 单类型 pilot（创建/编辑同构、共享 validate→plan、错误面、v2 写声明） | S7-01；pilot 类型 W0-B live accepted（或 Owner 批准的 blocked-evidence）；`paramVersion>0` + defaults/conditions 证据；S2-05 plan；S5-04/07；CCB | `formV2.<type>.enabled=false` | E0/E1/E2/E3：字段/默认/禁用/条件/顺序；创建/编辑/取消/失败零写/undo/冷开；pilot 与旧 UI 对拍 | 关该类型 flag → 旧对话框；不删旧代码 | 是 |
| **S7-06** | 逐类型替换：每个特征类型完成 registry/field/conditions/defaults + manifest/definition + form model + 专用字段渲染器；专用对话框收敛；能力账本同 PR | 每类型独立满足 S7-05 前置；E3 逐行；真栈 e2e；CCB | 每类型 flag off | 每类型 E0–E5（几何行 E4）；E3；无漂移；无第二字段表 | 关该类型 flag → 旧对话框；旧字段冻结不扩展 | 是 |
| **S7-07** | 命令/能力投影：ribbon/palette/Agent 由 descriptor 生成；gated/blocked 诚实；快捷键 live；影子 diff 手工 registry | manifest toolSpec/capability/ledger；E3 UI-01/UI-10；CCB | `commandV2=false` | E0 生成/diff；E2 入口/disabled/gated/引导；E3 入口/顺序/快捷键 | 恢复手写 registry；无数据动作 | 是 |
| **S7-08** | 质量硬化：错误/i18n/a11y/性能/视觉/回归；覆盖已迁移类型；B0 不变量；视觉基线按 live 重建 | S7-06/07 已迁移类型；D-I 预算；E3 基线 | 随迁移 flag | E0/E1 键/a11y/性能；E2/E3 视觉；E6（数值待批） | 回退基线/flag；不删旧 UI | 是 |

### 10.4 阶段 C：v2-only 启用与 v1 表单退役（S7-09..S7-10）

| ID | 内容 | 前置 | 默认/开关 | 退出证据 | 回滚 | v1 路径 |
|---|---|---|---|---|---|---|
| **S7-09** | v2-only 启用：对已迁移/已重建的 v2 文档/类型/页签启用新 UI；v1 文档仍走 v1 UI；不混写；cutover flags 按 cutover 图 §6 | C2/C3 对等；C4 迁移/重建；每行 accepted 或 Owner blocked-evidence；CCB/release owner | 逐类型/逐文档 flag off→on（CCB） | E2/E3/E5：迁移文档创建/编辑/取消/失败/undo/冷开；无 v1 混写；`sketch/output-unavailable` 等硬门 | 关 flag → v1 UI；v2 行只读；不降级 | 是（unmigrated） |
| **S7-10** | v1 手写表单退役准备：冻结字段表、清单、删除清单、备份/HITL；实际删除归 C5 | S7-09 全类型完成；C4 完成；C5 门；Owner/CCB | 不启用；准备文档/脚本 | 引用扫描；删除清单；备份；完整测试/真栈；Owner 签署（C5） | VCS/备份恢复；release 回滚；数据不降级 | 直到 C5 |

### 10.5 每类型迁移门（S7-05/06 共用）

一个类型只有同时满足以下条件才可从 legacy 对话框切到新表单（默认仍 off）：

1. **live 证据**：该类型 W0-B/家族 UI 行 `accepted`（或 Owner 批准的
   blocked-evidence）；字段顺序/默认/单位/禁用/条件/错误/快捷键/预览/HITL 有
   E3 记录。
2. **内容就绪**：registry `fieldMetadata` 完整；`paramVersion>0`；
   defaults/conditions/mutex/selection 约束有证据；manifest regenerated；
   `FeatureDefinition`/`OpDefinition` 一致；contractHash/manifestHash 可校验。
3. **校验就绪**：`FieldSpec` + params schema 能表达该类型；未知字段/条件/单位
   fail-closed；无 UI 自写最终校验。
4. **写/事务就绪**：该类型 v2 写路径或 v1 行路径明确；v2 写门声明正确；一次
   accept=一次 undo；失败零写；HITL 正确。
5. **预览就绪**：有共享 plan/planDigest 或明确“无预览”且诚实；预览零写；
   stale 拒绝。
6. **真栈证据**：创建/编辑/取消/失败/undo/redo/冷开/切 tab；该类型所有分支。
7. **CCB**：能力/命令/契约/配对发布；能力账本状态诚实；文档同 PR。
8. **旧路径**：旧对话框保留且可回退；旧字段冻结；不新增 v1 能力。

### 10.6 退役 v1 手写表单的条件（S7-10 / C5）

1. 所有 21 类型均有新 form model + 已接受 UI 证据；专用对话框均收敛/无第二字段/
   校验/默认。
2. C4 迁移/重建完成；无 v1 文档需要 v1 编辑；`getFeatureFormModel` 无消费方。
3. C5 主版本/配对发布/旧客户端 fail-closed 方案批准；备份/HITL；Owner 签署。
4. 引用扫描通过；删除清单/恢复来源；完整测试/真栈/回滚演练。
5. 文档归档：v1 ADR/AIRR/证据保留；活跃索引指向单一架构；不删除证据。

---

## 11. CCB/ARB 裁决点

| ID | 决策 | 建议 | 决策者 | 阻塞 |
|---|---|---|---|---|
| **S7-CCB-01** | S2/S5 internal 模块（history-schema/ports、manifest runtime、definition、params schema）提升为 shared 导出或 additive read RPC；interfaceVersion 版本列车/freeze/bundle | 先做只读、default-off；单一生成物；不复制 DTO | CCB/ARB | S7-02..05 |
| **S7-CCB-02** | `formSchema` 扩展（inputKind/valueKind/条件/互斥/顺序/单位/默认/选择约束/tolerance）与 schema 版本；`UiFieldSpecV1`/`FieldSpec` 词表映射 | schema v2 additive；未知 fail-closed；生成器 golden；不重解释 v1 | CCB/ARB | S7-05/06 |
| **S7-CCB-03** | 树读面：新 read RPC vs `getFeatureTree` additive；ports/treeIndex/historyPosition 字段 | 新 read RPC + default off；legacy 投影只 shadow | CCB | S7-02/03 |
| **S7-CCB-04** | v2 solve/diagnostic read 面（DOF/冲突/冗余/acceptedAsDriven）与 Profile inspector 数据源 | additive read RPC/严格子集；单一 `SketchSolveResult`；无第二求解 | CCB/ARB | S7-04 |
| **S7-CCB-05** | typed tabs `listTabs`/`TabDirectory` RPC/UI 与状态键 | 依赖 S6；S7 不另造；按 `documentRef+tabId` | CCB（S6） | S6/S7-09 |
| **S7-CCB-06** | 命令/能力投影来源与运行时：manifest toolSpec + registry + 能力账本；build-time vs RPC | build-time 生成 + 握手；账本只读投影；gated 诚实 | ARB/CCB | S7-07 |
| **S7-CCB-07** | 错误信封/诊断码/本地化键契约；receipt 字段 | 复用 `{code,path,severity,details}`；新增 messageKey 只在 UI 投影 | CCB | S7-01/08 |
| **S7-CCB-08** | Onshape live 验收：UI-01..UI-10/FT-01..FT-12/各家族 UI 行；W0-C owner/复核/隐私通道 | 每行 E3 + 第二人；blocked-evidence 可接受但显式 | Owner/ARB | S7-02..09 |
| **S7-CCB-09** | 性能预算/视觉基线/a11y 验收：D-I 数值、fixture、参考机器；视觉重建 | B0 先行；数值待批；视觉按 live 重建 | Owner/ARB | S7-08/09 |
| **S7-CCB-10** | v1 表单退役/删除：C5 时点、备份/HITL、主版本/配对发布 | 仅 C5；全类型迁移 + 迁移/重建完成；不提前删 | Owner/CCB | S7-10 |
| **S7-CCB-11** | 许可/资产边界：不复制 Onshape/FreeCAD 资产/代码；icon/文案自研；text/font 归 S4 | 无新内核/许可面；Legal 只在 font/text 独立门 | Owner/Legal（仅边界确认） | 全程 |

---

## 12. 风险、回滚与许可

### 12.1 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | 表单第二事实源（手写字段/默认/校验） | 漂移/1:1 失败/回归 | 生成门/漂移测试/legacy 冻结/代码审查 |
| R2 | manifest 内容不足（paramVersion 0/无条件/无默认） | 假表单/错误默认 | 逐类型证据门；无证据不启用；shadow/test-only |
| R3 | 树显示顺序被当执行顺序 | 错身份/错写目标 | `treeIndex`/`historyPosition` 分离；身份稳定；golden |
| R4 | v2 UI 用在 v1 文档/行 | 数据/写入损坏 | 代际探测 + fail-closed + 逐类型 flag；不混写 |
| R5 | 诊断第二权威/假绿 | 用户误判可修性 | 单一 solve；不可用诚实；不本地推断 |
| R6 | 预览与提交不一致 | 假成功/几何不符 | 共享 plan/digest；stale 拒绝；预览零写 |
| R7 | undo/rollback 不一致 | 半成功/数据丢失 | S2-06；一次操作一次 undo；失败零写 |
| R8 | 性能/可访问性回归 | 大模型卡顿/不可用 | B0 不变量；虚拟化；预算待批；a11y 测试 |
| R9 | live 证据不可采集 | 无法 1:1 | blocked-evidence 显式；不伪造；Help 不作 oracle |
| R10 | 私有泄漏 | 违反公共边界 | 类别级引用；无路径/源码/native/用户数据 |
| R11 | 范围失控 | 长期不交付 | 切片；每片证据/回滚；不追求一次性全量 |
| R12 | 旧对话框迁移 churn | 功能回退 | 逐类型 flag；旧路径保留；对拍回归 |

### 12.2 回滚

- **UI**：关闭对应 `treeV2Read`/`diagnosticsV2`/`formV2.<type>`/`commandV2` →
  v1 路径；无数据动作；旧对话框/旧树保留。
- **契约**：read RPC/导出 default off；版本列车回滚；不删除旧方法/DTO；冻结/
  bundle 按配对发布回滚。
- **数据**：本框架无 schema 迁移；不写模型事实；v2 设计/输出只读；不做 schema
  downgrade；不批量改写。
- **视觉**：恢复旧基线或关闭新视觉；记录差异。
- **退役**：S7-10 删除只在 C5 备份/HITL 后；恢复来源/清单；不删证据。

### 12.3 许可与内核边界

- 本 ADR **不新增内核/native 面**：不接 ACIS STEP/IGES/healing/Modeler 新能力、
  不接 TrueForm、不在客户端打包 libslvs、不新增 native 证据入公共仓。
- 不复制 Onshape 资产/截图/DOM/文案/图标；不复制 FreeCAD 代码/文案/默认值；
  FreeCAD 只作实现参考（LGPL 边界不传染到本框架）。
- 图标/文案自研或使用 MIT 资产；text/font provider 仍归 S4 独立门（字体许可
  不因本 ADR 改变）。
- 公共仓不写私有路径/密钥/native 证据/客户数据；私有实现只类别级引用。

---

## 13. 开放问题

1. **form model 传输**：build-time 生成物（shared 导出/web-local）vs runtime RPC？
   握手/缓存/离线如何？推荐 A（§3.4），需 CCB。
2. **`formSchema` v2 形状**：`UiFieldSpecV1` 是否直接复用 `FieldSpec` + 展示包装？
   registry `conditional` 字符串如何规范化为结构化条件（语法/解析器/未知 fail-
   closed）？`mutex` 如何从“字段列表”变成组？`unit` 自由字符串如何冻结？
3. **默认值证据**：21 类型 `paramVersion:0`；逐类型 defaultsEvidence 谁采/谁复核？
   无默认时 UI 显示空/“待采集”是否可接受，还是该类型保持 gated？
4. **树 read RPC 形态**：新 `getHistoryTree` vs `getFeatureTree` additive？是否同时
   返回 `treeIndex`/ports/legacy projection 诊断？分页/大模型？
5. **typed tabs 依赖**：S6 `listTabs` 未实现；S7 是等 S6，还是先按现有 Part Studio
   registry 做只读 tab 绑定？切 tab 状态键/对话框关闭/undo 归属？
6. **诊断 read 面**：`SketchSolveResult` 哪些字段可暴露？是否包含 `solved`
   （solved geometry）？`partial redundant` 分类是否 S3 提供？Profile inspector
   的 open-loop/near-miss 码由 C3 还是 S3 提供？
7. **Constraint manager 范围**：External/In context/Sheet metal flat pattern 在
   v2 external refs 未就绪时如何呈现？Delete entity 与设计/下游的级联边界？
8. **命令生成**：manifest `toolSpec` 与 registry/能力账本/旧 `ribbon-registry`
   的字段映射；快捷键 live/OS 差异；Agent toolName 与 commandId 关系。
9. **编辑回滚/Final**：与 S2-03 rollback cursor、preview plan、undo 组如何组合？
   “编辑到创建边界”是否总是零写预览？最后一个特征无 Final 的 live 语义？
10. **专用对话框去留**：Hole/CPlane/Shell/MoveFace/Draft/Transform/SplitPart/
    FeaturePattern 是全部收敛为通用壳，还是保留专用布局 + 共享 form model？
    草图对话框是否共享同一壳？
11. **可访问性**：非模态对话框的焦点/屏幕阅读器模型；画布拾取与表单键盘冲突；
    树/诊断面板的 ARIA 模式；颜色以外语义。
12. **i18n**：动态类型名/字段名/错误 detail/变量链如何键化；复数/插值；en/zh
    快捷键/文案差异；新键的 CI 门。
13. **视觉基线**：Onshape live 采集的截图/DOM 如何脱敏与复核；画布 mask 范围；
    可接受差异；旧 `visual.spec` 何时废弃。
14. **性能**：D-I 数值/fixture/参考机器；树虚拟化阈值；表单/诊断 p50/p95；
    flags-off B0 如何自动测量。
15. **证据治理**：UI-01..UI-10/FT-01..FT-12 的 owner/第二复核/隐私通道；单人行
    风险；blocked-evidence 的接受标准。
16. **退役**：`getFeatureFormModel` 删除时点（C5 主版本）；旧对话框代码归档；
    v1 字段表的“冻结”如何机械检查；FeatureDialog 拆分/所有权。

---

## 14. 不宣称

- 本文件不是 AIRR/ADR 批准、不是实现授权、不是证据、不是完成、不是 1:1、不是
  Gate/Stage/release 证据。
- 不宣称 v2 UI 已实现/已产品化/已全量；新 UI 默认 off；v1 仍是当前产品写路径。
- 不宣称 `UI-01..UI-10`、`FT-01..FT-12`、W0-C 22 行或任何家族 UI 行已
  reviewed/accepted；全部 `not-collected`，`accepted=0`。
- 不宣称 manifest-driven 表单可用：manifest 21/21 `paramVersion:0`，formSchema
  缺条件/默认/单位/选择约束；只能 shadow/test-only，直到逐类型证据 + CCB。
- 不宣称 S2 history/ports、S5 manifest/definition、typed tabs `listTabs` 已产品
  可用；它们仍是 internal/未接 RPC/未接 UI。
- 不宣称 Constraint manager/Profile inspector/DOF 面板已实现；当前仅 v1 颜色/
  status 与默认 off 的 v2 glyph。
- 不宣称 FreeCAD/Onshape Help 是 live oracle；Help 只作 secondary，FreeCAD 只作
  实现参考。
- 不宣称任何内核/许可变化；无 ACIS/TrueForm/STEP/healing/libslvs 新面。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无
  release；不改变 W0 reviewed=5/accepted=0、能力账本、冻结矩阵或任何 Gate 结论。

---

## 15. 参考（相对路径）

- AIRR/ADR：
  `docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-DATA-MINIMUM-2026-12-08.md`、
  `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`、
  `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`、
  `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`、
  `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`、
  `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`、
  `docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md`、
  `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`、
  `docs/architecture/ADR-G2-01-feature-manifest.md`、
  `docs/architecture/ADR-G2-02-output-topology-selection.md`、
  `docs/architecture/ADR-G2-03-typed-workspace-tabs.md`、
  `docs/architecture/ADR-G2-04-session-command-undo-ownership.md`、
  `docs/architecture/ADR-G2-05-history-ordered-feature-graph.md`
- 计划/证据：
  `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`、
  `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`、
  `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`、
  `docs/architecture/S2-01-HISTORY-SCHEMA-EVIDENCE-2026-12-09.md`、
  `docs/architecture/S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`、
  `docs/architecture/S5-01-FEATURE-MANIFEST-RUNTIME-EVIDENCE-2026-12-09.md`、
  `docs/architecture/S5-02-FEATURE-PARAMS-SCHEMA-EVIDENCE-2026-12-09.md`、
  `docs/architecture/S5-03-FEATURE-DEFINITION-EVIDENCE-2026-12-09.md`、
  `docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`、
  `docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、
  `docs/architecture/PHASE-1A-TEST-AND-EVIDENCE-MATRIX-2026-12-08.md`、
  `docs/architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`、
  `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`
- 矩阵/注册表/证据计划：
  `docs/parity/phase1-parity-matrix.json`、
  `docs/parity/part-studio-interface-registry.json`、
  `docs/parity/part-studio-interface-registry.schema.json`、
  `docs/parity/part-studio-interface-needs-review.json`、
  `docs/parity/ONSHAPE-1TO1-W0C-TREE-UI-SESSION-PLAN-2026-12-08.md`、
  `docs/parity/CAPABILITY-LEDGER.md`
- Onshape Help 语料（secondary；非 live）：
  `docs/research/onshape-help-analysis/sections/ps-core.md`、
  `docs/research/onshape-help-analysis/sections/ps-sketch.md`
- 共享契约（源码）：
  `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`、
  `.../feature-definition-v1.ts`、`.../feature-params-schema.ts`、
  `.../history-schema.ts`、`.../history-ports.ts`、`.../history-contract.ts`、
  `.../params.ts`、`.../params-envelope.ts`、`.../workspace.ts`、
  `.../sketch-ir.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
  `luban-cad/packages/shared/src/rpc/v2-fields.ts`、
  `luban-cad/packages/shared/src/generated/feature-manifest.json`
- Web 现状（只读审计）：
  `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx`、
  `.../dialogs/FeatureDialog.tsx`、`.../tree/FeatureTree.tsx`、
  `.../hooks/useFeatureTree.ts`、`.../ribbon/ribbon-registry.ts`、
  `.../internal/capabilities.ts`、`.../internal/selection-authority.ts`、
  `.../internal/rpc-v2-write-gate.ts`、`.../internal/modeling-field-contract.ts`、
  `.../internal/sketch-v2-constraint-glyphs.ts`、`.../components/SketchStatusReadout.tsx`
- 视觉/e2e：
  `luban-cad/apps/web/e2e/visual.spec.ts`、
  `luban-cad/apps/web/e2e/tree-interactions.spec.ts`、
  `luban-cad/apps/web/e2e/sketch-v2-display.spec.ts` 等
- i18n：
  `luban-cad/apps/web/src/common/i18n/locales/en`、
  `luban-cad/apps/web/src/common/i18n/locales/zh-CN`、
  `luban-cad/apps/web/src/common/i18n/test/i18n.test.ts`

---

*Draft ADR；2026-12-10；只读审计 + 新文档；未修改产品代码/契约/默认值，未
commit/push，未发布。*
