# v2 草图尺寸表达式与驱动/从动尺寸设计（Draft ADR / 设计提案）

- 日期：2026-12-10
- 状态：**Draft；未批准、未实现、未冻结、未提交。不是实现授权、不是证据、不是
  Gate/Stage/release 变化，也不是 Onshape 1:1 声明。**
- 范围：v2 `SketchDefinitionV2` 尺寸的表达式、driven/reference 尺寸、过定义
  自动 driven（Owner D-R4）、求解器中立 IR 表达、UI 交互、契约门、测试与分片
  实施/回滚。
- 依据（相对路径）：
  - `docs/architecture/AIRR-P1A-S4-DIMENSIONS-2026-12-08.md`（S4 尺寸 AIRR，
    Approved (conditional)，条件 C1–C6；D-R4 回填）
  - `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R4 决策记录）
  - `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
  - `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
  - `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
  - `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
  - `docs/architecture/C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md`
  - `docs/architecture/C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`
  - `docs/architecture/C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`
  - `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
  - `docs/research/onshape-help-analysis/sections/ps-sketch.md`
  - `docs/research/onshape-help-analysis/sections/ps-core.md`
  - `docs/research/onshape-help-analysis/sections/foundations.md`
- 私有仓只读参考：`luban-backend` 的 modeling-server（仓外；本文只引用模块
  职责/行为，不写私有绝对路径、不写 native 证据）。

> **能力事实（当前工作树，只读核对）**：C2 已落地 v2 尺寸的显示投影、创建写路径
> （horizontal / vertical / minimumDistance / angle / diameter / radius / conicRho）
> 与内联数值编辑；**v2 契约没有 dimension expression 字段，v2 值弹层对表达式做
> 本地稳定拒绝；driven 尺寸双击为 no-op；driven↔driving 切换、过定义自动 driven、
> 变量表变更对 v2 尺寸的传播均未实现**。v2 写路径默认 off；v2 solver 默认 off
> （`SKETCH_V2_SOLVER_MODE`），无生产 v2 solver 时写路径 fail-closed。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release。AIRR-P1A-S4-DIMENSIONS 仅为条件批准；W0-A `SK-D01..D10`
> live 证据仍为 `not-collected`，未 accepted。本文不替代 AIRR/ADR/CCB/真栈证据。

---

## 0. 摘要（建议，不是裁决）

1. **值表示**：v2 尺寸继续以 `nominal: Quantity`（求值快照，canonical mm/rad/
   unitless）为求解输入；新增 **optional `expression: PersistedExpression`**
   （纯文本 + `parserVersion` + `expectedDimension` + `defaultUnit` + 可选
   `sourceHash`）作为设计意图。不持久化 AST/求值结果对象，不引入第二套尺寸
   值 DTO，不建旁路表达式表。
2. **求值所有权**：后端权威求值（shared 单一实现），web 只做 UI 预校验；
   求值发生在 v2 设计写路径的「物化候选 → 求值 → 严格 parse → hash → solve →
   写事务」中的 parse 之前。未知变量、循环、类型不符、非有限、域越界、长度
   超限全部 **fail-closed 零写**。
3. **driven/reference**：driven 尺寸不入约束集（求解器不消费），显示求得值/
   名义测量值；`updateConstraintDimension.driving` 已存在，复用做显式
   driving↔driven 切换；求解器永不自行翻转 driving。
4. **过定义自动 driven（D-R4）**：检测归 **solver-neutral 诊断**
   （`SketchSolveResult.status/conflictRank/failedConstraintIds`）；转换由
   authoring/design 层执行，且必须是**显式请求策略**（建议 `createConstraint`
   新增 `overConstrainedPolicy: "reject" | "acceptAsDriven"`，默认 reject），
   不是 solver 副作用。成功必须有回执（`adjustments`）与审计；既有尺寸不得
   静默翻转。
5. **契约**：建议 additive 扩展现有 `applySketchEdit` v2 op/DTO（不新增 RPC
   方法）；`LubanFeatureRpcInterface` 版本列车关系只给建议（优先并入未发布的
   1.90.0 列车，由 CCB 裁决；否则下一列车）。默认 off；CCB/AIRR 门；旧
   backend 对未知 key 稳定拒收。
6. **分片**：A 数值兼容 + expression 字段/求值/显示 → B driven toggle →
   C auto-driven 诊断/回执 → D 变量变更对 v2 尺寸的传播。每片可独立回滚。

---

## 1. 背景、目标与非目标

### 1.1 用户问题

v2 草图已经能创建/显示/内联改数值尺寸，但：

- 尺寸值不能是表达式，不能引用 Part Studio 变量；与 v1 已具备的
  `SketchConstraintDto.expression` + variable table 能力不对等。
- 不能显式把尺寸转为 driven（reference）看当前求解值；不能解释过定义时
  Onshape「新尺寸自动转 driven + 提示」的行为（D-R4）。
- v2 写入是 all-or-nothing 且求解在事务外；过定义失败时客户端只拿到通用
  `sketch/edit-batch-invalid`，拿不到「哪一维度过定义」的稳定归因，无法
  安全实现自动 driven。
- v2 设计读面没有 expression 投影，也没有 driven 的灰色/不可编辑标记。

### 1.2 目标

1. v2 尺寸值支持「纯数值」与「表达式 + 求值快照 + 变量引用」两种形态；
   单位/类型门、上限、确定性求值、失败零写明确。
2. driven/reference 尺寸语义完整：默认 driving；显式切换；driven 不参与约束；
   显示求解值/名义值；driving↔driven 切换可 undo。
3. 新尺寸导致过定义时按 D-R4 自动转 driven，但**必须有提示/回执/审计**，
   且不是求解器隐式副作用；既有尺寸不静默翻转。
4. 求解器中立 IR 不泄漏过渡后端、不把表达式塞进 solver；driven 明确跳过。
5. UI：内联表达式输入、`#` 变量补全、表达式标记/气泡、driven 灰显、右键
   切换、失败提示、一次操作组、预览策略。
6. 契约/门/测试/分片/回滚可执行；不宣称批准/完成/1:1。

### 1.3 非目标

- 不实现 `arcLength` / `splinePoint` / `sketchToPlane` / `centerline` 的创建
  工具（它们仍后置）；本设计只定义**契约层**对 11 个 subfamily 的通用表达式
  规则，UI 只覆盖当前可创建/可编辑的 7 个子族。
- 不实现负值/翻向（Onshape Distance/Angle/Line length/Spline point 允许负值；
  当前 v2 值域仍为正/单位正域；见 AIRR D01–D09 表）。
- 不实现 v2 变量 history 行（`VariableRow`/`updateVariableTable`）；第一阶段
  复用 v1 整表 `VariableDto`/`getVariables`/`updateVariables`。
- 不实现 3D/装配/工程图尺寸；不实现尺寸公差 UI/精度策略。
- 不新增第二套求解器/几何求值；不把 solver 私有类型/backend handle 写入
  shared；不把私有路径/native 证据写入公开仓。
- 不把「表达式求值成功」等同于「求解成功」；不以显示值冒充 solved。

---

## 2. 现有实现调研（只读）

### 2.1 shared v2 尺寸/编辑 op/solver IR

| 事实 | 证据（相对路径） | 结论 |
|---|---|---|
| v2 尺寸约束形状 = `SketchDimensionConstraint { subfamily, driving, branch?, minimumDistanceForm?, nominal: Quantity, tolerance? }`；`nominal` 必填且按子族校验量纲 | `luban-cad/packages/shared/src/modeling/sketch-ir.ts`（`SKETCH_DIMENSION_KEYS`、`validateDimensionConstraint`） | 需要 additive `expression?`；`nominal` 继续作为求值快照 |
| `SketchConstraint` 有 `acceptedAsDriven?` / `acceptedConflictIds?`，注释明确「只由显式 accept-as-driven 命令设置，绝不由 solver 设置」 | 同上 | 自动 driven 必须改由显式策略/命令写入，不能由 solver 写 |
| v2 编辑 op：`createConstraint`（dimension 嵌套）与 `updateConstraintDimension { constraintId, nominal?, driving? }`；update 不接受 expression | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（v1.89 section）、`luban-cad/packages/shared/src/rpc/v2-fields.ts`（`SKETCH_EDIT_OP_KEYS`、`parseSketchEditOp`） | expression/toggle 走 additive 字段，不新增 op；update 需 `expression?: PersistedExpression \| null`（建议） |
| `SketchEditSuccessV2 { ok, sketchId, sketchRevision, designHash, journalSeq, idMap }`；不含 solve 摘要/调整回执 | `LubanFeatureRpcInterface.ts` | auto-driven 回执需 additive `adjustments?`（建议） |
| `SketchEditFailureV2 { ok:false, error, code, opIndex?, opId?, path?, diagnostics? }`；v2 过定义在 backend 映射为 `sketch/edit-batch-invalid`，`conflictRank` 只在内部 `detail`，没有进入公开 DTO | `SketchV2Rpc.ts`（私有仓）行为 + `LubanFeatureRpcInterface.ts` DTO | 自动 driven 之前必须把 conflict 归因放进 `diagnostics`（details）或新增可选 details；否则 UI 无法安全判断「新尺寸导致」 |
| `SolverNeutralSketchDimension { subfamily, nominal: Quantity, driving: boolean, branch? }`；IR 明确「nominal 已求值；expression 只是 audit link」；实体有可选 `exprDependencies`（audit only），尺寸没有 | `sketch-ir.ts`（SolverNeutral section） | 表达式必须在 IR 之前求值；IR 形状本设计不改 |
| `SketchSolveResult { status: solved/underConstrained/overConstrained/failed, failedConstraintIds, redundantConstraintIds, conflictRank, acceptedAsDrivenIds, ... }` | `sketch-ir.ts`（Solve result section） | solver-neutral 诊断足够承载「哪一维度过定义」；驱动状态字段已有 |
| 私有 solver worker dispatcher：`if (!dimension.driving) return []`；不消费 driven；不自动翻转；`overConstrained` 映射为 `status` + conflictRank | 私有 modeling-server `sketch/SketchSolveWorkerDispatcher.ts`（只读行为） | 复用；无需 solver 侧改动 |
| v2 设计写路径：物化候选（draft/placeholder ID）→ shared strict parse → 事务外 solve → 事务内重新分配 ID/写入；`overConstrained`/`failed` **零写** | `SketchDesignPersistence.ts`（私有仓行为；ADR-MAP-21 D-21.5） | 表达式求值应插在 parse 之前；自动 driven 需要一次显式重新物化/重解（仍在写事务之外） |
| v2 设计写的是**候选设计名义几何**，不是 solved 几何；solve 只产生 status/output 资格 | 同上 | 「driving 尺寸标签显示值」与「driven 求解值」存在显示来源缺口（见 §3.4/§3.6） |
| v2 solver 默认 off（`SKETCH_V2_SOLVER_MODE=off` → 写路径 `sketch/solver-unavailable`）；legacy worker 经 solver-neutral 映射 | 私有 modeling-server `solver/SketchSolveWorkerPort.ts`（行为） | 表达式/自动 driven 的真栈证据必须在 solver on 下采集；默认 off 时只能证明 fail-closed |
| RPC 版本列车当前工作树 1.90.0（未发布、CCB 未签字）；握手 1.89 backend 不能服务 1.90 web，1.90 backend 可服务 1.89 web；R2 应用层精确门未实现 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 新字段必须同批 shared→backend→web；不能依赖握手拦截旧 backend |

### 2.2 v1 表达式与变量（可复用语义）

| 能力 | 现有实现 | 语义/限制 |
|---|---|---|
| 纯算术求值器 | `packages/shared/src/expressions/expression-evaluator.ts` | `+ - * /`、括号、一元、`#name`；无单位/函数/幂/`%`；`MAX_EXPRESSION_LENGTH=1024`；深度 64；错误 `empty/syntax/unknownVariable/cycle/duplicateName/nonFinite`；无 `eval`/`Function` |
| 变量表求值 | 同上 `evaluateVariableTable` | 按依赖递归；访问栈检测循环；输入顺序确定性；重复名拒绝 |
| 变量 DTO | `LubanFeatureRpcInterface.ts` `VariableDto { id, name, expression, type?, description? }`；`VariableType = length \| angle \| number \| any`；缺省 length | `any` 是 legacy 只读透传，永不数值化（P-1=A）；变量名 `[A-Za-z_][A-Za-z0-9_]*`、大小写敏感、scope 内唯一 |
| v1 草图尺寸表达式 | `FeatureService.ts`（私有仓）`evaluateConstraintExpressions` | 仅 length/distance/radius/diameter/angle/slotWidth；角度按**度**书写、落库换算弧度且 `0<rad<π`；长度类 `>0`；expression 原样保留落库；数值改值**显式删除 expression**；写/预览错误零变更 |
| v1 特征字段表达式（可复用模式） | 私有 `FeatureExpressionResolution.ts`（field-spec；`counterboreDiameterExpression`/`depthExpression` 等） | 表达式键 additive；目标数值字段保持**必填物化快照**；写/预览/变量变更统一求值物化；不适用显式拒收；先求值后类型门；`MAX_EXPRESSION_LENGTH` 共用 |
| 变量类型门 | 同上 `checkConstraintVariableTypes` | 长度尺寸接受 length/number，角度尺寸接受 angle/number；`any` 拒绝；未定义引用交给求值器报 unknownVariable（不改写错误类别） |
| 变量变更传播 | 同上 `precomputeVariablesWrite` | 对含 expression 的 v1 草图用新变量值重算 → solve → 写回 params；任一失败整 op 拒收；变量删除/改名/类型变更被引用 → 整 op 拒绝 |
| web 表达式输入预校验 | `apps/web/.../internal/sketch-dimension-expression.ts` | 纯数字 vs 表达式判别；shared 求值器 + 变量表；角度度→弧度；Any 依赖拒绝；结构化错误本地化 |
| web `#` 补全/新建变量 | `components/SketchDimensionDialog.tsx`、`internal/variables.ts` | caret 前 `#name` 查询、方向键/Enter、`New variable` 内联创建；变量表由 Session 单点持有 |
| 表达式标签/气泡 | `internal/sketch-annotations.ts`、viewer `sketch-dimensions-decoration.ts` | driving + expression + `Show expressions` → `ƒ ` 前缀 + 求值格式；气泡 `(expr) mm/deg`；driven 不显示 `ƒ` |

**可复用结论**：v1 已冻结「表达式是设计意图、求值覆盖数值、角度度→弧度、
类型门、数值编辑清表达式、变量变更整 op 失败零写」的语义。v2 不应发明第二套。

### 2.3 v2 表达式/参数契约（已存在但未接 v2 草图）

| 事实 | 证据 | 结论 |
|---|---|---|
| v2 unit-aware 求值器 `expression-v2.ts`：`parserVersion 1 \| 2`、单位/函数/幂/`%`、`expectedDimension`/`defaultUnit`、`dependsOn`、`sourceHash`/`digest`、结构化错误；`parserVersion` 缺失按 v1 读、绝不静默升级 | `packages/shared/src/modeling/expression-v2.ts` | 未来 parserVersion 2 可直接复用；本设计第一阶段可只用 v1 reader |
| `PersistedExpression { text, parserVersion, sourceHash?, expectedDimension?, defaultUnit? }`；`validatePersistedExpression` 拒绝 AST/astJson、未知高版本、空/超长文本、defaultUnit/expectedDimension 不一致 | `packages/shared/src/modeling/params.ts` | 直接作为 v2 尺寸 expression 的持久形态 |
| `evaluatePersistedExpressionV2(expr, variables?, options)` 通过版本化 reader 求值，v1 文本不会被 v2 重解释；返回 `EvalResult`（失败可表示、无 0 回退） | `packages/shared/src/modeling/adapters.ts` | **单入口复用**：v2 尺寸求值 helper 应基于该函数，而不是另写解析器 |
| `ParamValue` 已有 `{ kind:"expression", expr, result }` 代数；`EvalResult.validity: valid/invalid/stale` | `params.ts`、`AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md` §4 | v2 尺寸不需要复制 ParamValue：`nominal` 就是快照，`expression` 是意图 |
| v2 变量 history 行/`updateVariableTable` 设计已存在但未接线；当前仍是 v1 整表 | 同上 §4.5 | 第一阶段复用 v1 整表；名称引用在迁移后保持不变 |

### 2.4 web v2 尺寸现状

- 显示：`internal/sketch-v2-dimensions.ts` 按 design nominal 测量生成
  `SketchDimensionAnnotation`；**不读存储 `dimension.nominal`**；driving/driven
  都显示测量值；无 `ƒ`/表达式气泡。`hooks/useSketchV2Dimensions.ts` 只做显示
  生命周期。
- 创建：`tools/sketch/sketch-dimension-v2-logic.ts` 一次 `applyV2Edit` 单
  `createConstraint`，只发数值 `nominal`；表达式在值弹层本地稳定拒绝。
- 内联编辑：`internal/sketch-v2-dimension-edit.ts` 一次
  `updateConstraintDimension`（nominal + 原 driving）；driven 双击 no-op；
  不改 driving/expression。
- 选择/命中：`SketchV2DimensionEditor.tsx` 复用 annotations 与 canonical
  `lbid_` constraintId；与 C2-W05 Delete 同一选择条目。
- 变量表：`PartStudioCanvas.tsx` 已持有 `partStudioVariables`（v1
  `VariableDto[]`），v1 尺寸编辑器/值弹层已接变量补全；v2 候选没有把
  variables 传给 `SketchValuePopup` 的表达式分支（当前直接拒绝）。

### 2.5 Onshape Help 语料（文档明确 vs 未采集）

`[文档明确]`（`docs/research/onshape-help-analysis`）：

- 尺寸默认 driving（黑、可编辑、改几何）；driven/reference 为浅灰、不可编辑、
  只反映当前值；新尺寸导致草图过定义时**自动变为 driven**；driven 可加在任何
  driving 可加处；driven→driving 会改几何，若导致过约束则出现红色指示。
- 尺寸放置弹 context dialog；右键菜单含 Change to driving/driven dimension。
- 表达式：`#var` 引用变量；草图尺寸左侧图标区分「无变量表达式/有变量表达式」；
  `Show expressions` 在尺寸上方显示表达式（表达式文本最多显示 70 字符；
  对话框关闭再开会复位为未勾选）。
- 变量：Length/Angle/Number/Any；输入 `#`（或下划线/字母）打开变量列表，
  继续输入过滤、方向键/Enter、灰色计算值不可插入；`#` 后列表含
  `New variable`；改名可勾 `Update all references`；变量值变化自动更新使用处。
- 数值字段表达式按 FeatureScript 求值；结果须无量纲或单位一次方；三角按度；
  非法单位组合红框；部分字段无单位（Rho、阵列实例数）。
- 状态颜色：欠约束蓝、全定义黑、过定义红、driven 浅灰、driving 黑。

`[未采集/live 待采]`（本设计不得据此宣称 1:1）：

- 新尺寸过定义自动 driven 的**准确边界**：哪些冲突会触发、是否只转新尺寸、
  是否清空其表达式、回执文案/位置、undo 分组、既有尺寸是否可能被转。
- driven 的精确颜色 token/线型；driving↔driven 右键菜单精确交互与禁用态。
- 「有变量/无变量表达式」双图标与 70 字符截断的精确 UI；
- `#` 补全的上下文可见性（Feature list 下游变量不显示）、新建变量默认类型；
- 表达式与负值/单位规则在尺寸各子族上的完整组合；
- 表达式尺寸在过定义自动 driven 后是否保留表达式意图。

> 结论：本设计的 Onshape 对齐只到 `[文档明确]` 层；W0-A `SK-D10` live 仍是
> auto-driven/单位/公差/负值/表达式验收门。未 accepted 前不得标 `F`/1:1。

### 2.6 复用矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 |
|---|---|---|---|---|
| 表达式持久形态 | `PersistedExpression` + `validatePersistedExpression` | 高 | **复用** | 已有版本/单位/sourceHash/AST 禁止规则 |
| 表达式求值 | `evaluatePersistedExpressionV2`（版本化 reader） | 高 | **复用** | v1/v2 共存、失败结构、dependsOn/digest；不写第二套 parser |
| 变量表/变量类型/Any | v1 `VariableDto` + `evaluateVariableTable` + 类型门逻辑 | 高 | **复用/下移共享 helper** | 语义已冻结；避免 web/backend 漂移 |
| 角度度→弧度/长度正域/rho 域 | v1 `evaluateConstraintExpressions` + web `evaluateDimensionInput` | 高 | **复用为 shared helper** | 单一裁决；错误类别顺序（先求值后类型门）保持 |
| v2 尺寸契约 | `SketchDimensionConstraint` | 中 | **additive 扩展** | 嵌套 expression；nominal 仍是快照 |
| v2 编辑 op | `createConstraint` / `updateConstraintDimension` | 中 | **additive 扩展** | 不新增 RPC 方法/不建第二写 API |
| driven 字段 | `dimension.driving` + IR `driving` + dispatcher skip | 高 | **复用** | 求解器已正确跳过 driven |
| accept-as-driven 审计 | `SketchConstraint.acceptedAsDriven/acceptedConflictIds`、`SketchSolveResult.acceptedAsDrivenIds` | 中 | **复用 + 语义澄清** | 仅显式策略/命令可写；solver 永不写 |
| 过定义诊断 | `SketchSolveResult.status/conflictRank/failedConstraintIds` | 高 | **复用** | 只需把归因稳定投影到失败 DTO 的 diagnostics |
| 表达式 UI 预校验 | web `evaluateDimensionInput` + `SketchDimensionDialog` `#` 补全 | 高 | **复用/扩 v2** | 不建第二输入状态机 |
| 表达式标签/气泡 | `dimensionLabelText`/`dimensionExpressionText` + viewer `expressionText` | 高 | **复用/扩 v2** | viewer 已支持气泡 |
| driven 灰显 | viewer `SketchDimensionAnnotation` | 低 | **additive 扩展** | 当前无 driven/style 字段，需要显示样式位 |
| v1 变量变更传播 | `precomputeVariablesWrite` | 中 | **参考/后续切片** | v2 设计写面不同；先 fail-closed 守卫，再切片 D |
| Onshape 行为 | Help 语料 | 中 | **仅文档规范，live 待采** | 不把 FreeCAD/联想当规范 |

---

## 3. 设计

### 3.1 值表示与持久化

#### 3.1.1 建议形态（Draft 示意）

```ts
// shared: modeling/sketch-ir.ts（additive；不改变 nominal 的必填性）
export interface SketchDimensionConstraint {
  readonly subfamily: DimensionSubfamily;
  /** 显式 driving/driven；solver 永不翻转。 */
  readonly driving: boolean;
  readonly branch?: SketchDimensionAngleBranch;
  readonly minimumDistanceForm?: "two-entities" | "single-line-distance";
  /** 求值快照（canonical mm/rad/unitless）；有 expression 时由后端权威求值覆盖。 */
  readonly nominal: Quantity;
  /** 设计意图（纯文本；不持久化 AST/求值对象）；仅 driving 尺寸允许。 */
  readonly expression?: PersistedExpression;
  readonly tolerance?: Tolerance;
}
```

建议的持久语义：

| 规则 | 要求 |
|---|---|
| 单一事实 | `expression` 是意图；`nominal` 是求值快照；**不允许**用户/客户端在有 expression 时独立改写 `nominal` 作为第二设计事实 |
| 只有 driving 可带 expression | `driving=false` 时 expression 必须缺省/清除；strict parser 与写路径都拒绝组合 |
| 不持久化 AST | 复用 `validatePersistedExpression` 的 ast/astJson 拒绝 |
| parserVersion 显式 | 新写必须显式 `parserVersion`（本设计第一阶段建议 `1`；未来允许 `2`）；旧文本永不被静默重解释 |
| 元数据显式 | 新写建议必须带 `expectedDimension` 与 `defaultUnit`：length `{length:1}`/`mm`；angle `{angle:1}`/`deg`；ratio `{}`/`unitless` |
| sourceHash | 新写建议总是写 `sha256:` + 文本 SHA-256；求值前校验；不匹配 fail-closed |
| conicRho 单一事实 | 有 expression 的 conicRho 求值结果必须同步写入 `dimension.nominal` 与 `conic.geometry.rho`；shared parser 继续强制两者相等 |
| `designHash` | canonical design JSON 自动覆盖 expression 文本/版本/元数据与 nominal 快照；文本变化即使求值相同也改变 designHash/revision（意图变了） |
| 不建旁路表 | 不建 `constraintId -> expression` 第二表；expression 必须在 design 文档内，随 undo/冷开/迁移原子恢复 |

#### 3.1.2 为什么不选其他形态

| 方案 | 结论 | 原因 |
|---|---|---|
| 裸 `expression?: string` | 拒绝 | 丢 parserVersion/单位/expectedDimension/sourceHash；未来 unit-aware 求值会静默重解释旧文本 |
| `ParamValue { kind:"expression", expr, result }` 替换 nominal | 拒绝（本设计） | 与现有 `nominal` 双份结果、改变 IR/solve 输入形状；`nominal` 已承担快照角色 |
| 旁路表达式表 | 拒绝 | 违反单一设计文档/单一事实源；undo/冷开/迁移/哈希复杂化 |
| 新 RPC 方法 `setDimensionExpression` | 不优先 | 现有 `applySketchEdit` 批次语义已能承载；新增方法需 CCB 且会制造第二写入口 |
| 新 op `setDimensionDriving` | 不需要 | `updateConstraintDimension.driving` 已是批准 op；只需 UI/规则 |

#### 3.1.3 update op 的 set/clear 语义（建议）

`updateConstraintDimension` 新增：

```ts
readonly expression?: PersistedExpression | null;
// undefined = 保持现有 expression
// null      = 显式清除（数值编辑；driven 切换）
// object    = 设置新表达式（同一 op 必须携带 nominal 求值快照）
```

这沿用 v1 特征字段表达式的成熟模式：`counterboreDiameterExpression` 等
additive 表达式键只承载意图，目标数值字段保持必填物化快照，写/预览/变量变更
统一求值覆盖；v2 尺寸把这套模式落到 `dimension.expression` + `dimension.nominal`。

理由：`nominal`/`driving` 都是 optional；若用「缺 expression = 清除」会在
「只切 driving」「只改 branch」等场景静默丢表达式。显式 `null` 让每个删除
意图可见。v1 的「数值改值清 expression」由 web 显式发 `expression:null` 实现，
而不是后端隐式删除。

约束：

- 设置 expression 的 op 必须 `driving !== false`；
- 切到 driven 的 op 必须同时 `expression:null`（或原 design 无 expression）；
- createConstraint 的 expression 由 dimension 嵌套携带；driving 必须 true；
- `expression:null` 本身是有效操作（清除意图、保留现有 nominal 快照）；只有
  `expression` 缺省且 nominal/driving/branch 全部缺省时才是空 op → 稳定拒收。

### 3.2 求值语义：单位、类型门、上限、确定性与 fail-closed

#### 3.2.1 单一求值入口（建议新增 shared 纯模块）

建议新增：

`luban-cad/packages/shared/src/modeling/sketch-dimension-expression.ts`

职责：把 `PersistedExpression` + `VariableDto[]` + `DimensionQuantityKind` 求值为
`Quantity`（canonical）或结构化失败；web 预校验与 backend 权威求值共用。
内部复用：

- `evaluatePersistedExpressionV2`（版本化 reader，v1/v2 都不重解释）；
- v1 变量表展开（`evaluateVariableTable`，第一阶段）或未来 v2 变量行；
- `collectVariableReferences`（类型门扫描）；
- `convertQuantity`（目标单位 mm/rad；ratio 要求 unitless）。

**不新增表达式语法/parser**；不 `eval`/`Function`；不读网络/时间/随机。

#### 3.2.2 量纲/单位/变量类型门（冻结建议）

| `DimensionQuantityKind` | subfamily（全部 11 个） | `expectedDimension` | `defaultUnit` | 允许变量类型 | 求值后域（canonical） | 存储 |
|---|---|---|---|---|---|---|
| `length` | horizontal, vertical, minimumDistance, diameter, radius, arcLength, splinePoint, sketchToPlane, centerline | `{ length: 1 }` | `mm` | `length`, `number` | 有限且 `> 0`（mm） | `nominal.unit='mm'` |
| `angle` | angle | `{ angle: 1 }` | `deg`（作者按度书写） | `angle`, `number` | 有限且 `0 < rad < π` | `nominal.unit='rad'` |
| `ratio` | conicRho | `{}`（无量纲） | `unitless` | 仅 `number` | 严格 `0 < rho < 1` | `nominal.unit='unitless'` + geometry.rho |

规则：

- `any` 永不数值化（legacy 只读透传）；引用即稳定类型错误。
- 类型门只检查变量表内**已定义**名称；未定义名称仍由求值器的
  `unknownVariable` 报错，类型门不得把「缺变量」改写成类型错误。
- **先求值后类型门**：语法/未知变量/长度/除零/非有限等规范错误优先呈报
  （与 v1 S3 同口径）。
- 表达式内部裸数字无量纲；`expectedDimension`/`defaultUnit` 只在字段边界
  解释（与 ADR-MAP-04/AG1 设计一致）。parserVersion 2 文本可出现单位；结果
  必须与 expectedDimension 一致并转 canonical；ratio 出现任何长度/角度单位
  即拒绝（`dimensionMismatch`/`invalidUnit`）。
- 角度变量在 v1 表中是「度」；角度尺寸的表达式按度求值，helper 统一换算
  rad；变量类型为 angle 时不会跨到长度尺寸（类型门）。
- 表达式可引用 Part Studio 变量，**不可引用其他尺寸/特征/几何测量**；这样
  不存在尺寸间 DAG/循环，循环只可能出现在变量表内并由求值器归因。
- 单位切换/显示单位属于 UI；持久 `defaultUnit` 明确，不随会话设置漂移。

#### 3.2.3 上限与失败

| 限制/错误 | 规则 | 失败面 |
|---|---|---|
| 表达式长度 | ≤ `MAX_EXPRESSION_LENGTH`（1024 UTF-16；v1/v2 同值），超限 `syntax/lengthLimit` | 零写 |
| 解析深度 | ≤ 64（括号/一元/调用嵌套） | 零写 |
| 变量名 | `[A-Za-z_][A-Za-z0-9_]*`、大小写敏感、scope 内唯一 | 零写 |
| 未知变量 | `unknownVariable`（带变量名/引用链） | 零写 |
| 循环 | `cycle`（确定性链） | 零写 |
| 重复变量名 | `duplicateName` | 零写（变量表读取即失败） |
| 类型不符 | 稳定 `variableTypeMismatch`（变量名/类型/期望） | 零写 |
| 非有限/除零/溢出 | `nonFinite` / `divisionByZero` / `literalOutOfRange` | 零写 |
| 值域 | length >0；angle 0<rad<π；rho 0<rho<1 | 零写 |
| sourceHash | 与文本不符 → `sourceHashMismatch` | 零写 |
| 表达式 + driven | strict parser 拒绝 | 零写 |
| 变量表损坏 | 需要表达式时读取/求值失败；不得跳过或当作无表达式 | 零写 |
| 批次规模 | 复用 `SKETCH_EDIT_MAX_OPS_V2=1000` / `SKETCH_EDIT_MAX_BINDINGS_V2=256`；不新增无界 payload | 超限拒收 |

**不静默**：不把失败表达式当 0/旧值/测量值继续写；不裁剪超长文本；不把
unitless 静默回退为字段单位（`defaultUnit` 是显式元数据）。

#### 3.2.4 确定性求值顺序

1. 若候选设计中存在任一 dimension expression：读取变量表一次；无表达式则
   **不读变量表**（与 v1「无表达式不读变量表」同口径）。
2. 变量表按存储顺序/依赖递归求值（`evaluateVariableTable` 的确定性规则）；
   重复名/循环在表级失败。
3. 对候选设计中的 dimension expression 按 **canonical constraintId 码元升序**
   求值；新建约束在候选设计中使用确定性 placeholder `lbid_`（由 draftKey +
   batch seed 生成），因此顺序可复现。错误按此顺序取**第一个**失败，附
   `constraintId`/opIndex/opId/draftKey 归因。
4. 求值同输入 → 同输出（IEEE 754 double；无随机/时间/IO）；`designHash` 可复现。
5. 批量写入仍 all-or-nothing；首个失败即整批零写。

#### 3.2.5 写入时的不变式（重要）

对候选设计中的每条 dimension expression：

- **本批次新设/修改的 expression**：后端权威求值，覆盖客户端的 `nominal`
  快照（客户端值为 UI 预填，不信任）；conicRho 同步写 geometry.rho。
- **未在本批次改变的 expression**：后端也重新求值并与已存 `nominal` 比较；
  若不一致（变量表被外部改写/旧写入器/损坏）→ 稳定失败（顶层仍
  `sketch/edit-batch-invalid`，诊断 `details.kind:"expressionStale"`），
  **不得静默改写其他尺寸**。若一致，保持原 snapshot。
- **无 expression**：不读变量表、不改 nominal。

这样：表达式求值错误、变量漂移、快照不一致都不可能被静默吞掉。

### 3.3 变量表生命周期与设计修订

#### 3.3.1 第一阶段：复用 v1 整表（`getVariables` / `updateVariables`）

- 变量仍是 Part Studio 级 v1 `VariableDto[]`；v2 尺寸表达式按名称引用。
- `updateVariables` 写前必须扫描 v2 草图设计行：
  - 对每条 dimension expression 用**新变量表**求值；
  - 若失败，或求值结果与已存 nominal 不一致 → **整 op 拒收零变更**
    （错误面是 v1 FeatureOp 的 `FeatureOpResult.error`；私有实现应在错误文本/
    诊断中携带稳定 reason `expressionStale`/`variableTableInvalid`，不得伪造
    成功或静默跳过；如后续把 `updateVariables` 迁到 v2 诊断 DTO，再统一结构）；
  - 若结果一致（含数值未变的幂等写）→ 允许变量表写入；
  - 无 expression 的 v2 草图不受影响。
- 原因：当前没有 v2 变量传播实现；若允许变量变化而快照不变，表达式意图与
  设计数据库会静默漂移。先 fail-closed，禁止「假成功」。

#### 3.3.2 后续切片 D：变量变更传播到 v2 设计

目标（参考 v1 `precomputeVariablesWrite` 的整 op 零写模型）：

1. 用新变量表求值所有 v2 dimension expression；
2. 对每个受影响的 v2 草图：改写 dimension nominal 快照（conicRho 同步 rho），
   事务外 solve，写一个新 design revision；
3. 任一失败 → 整 op 零变更；
4. 与变量表写入同一用户操作/undo 组；
5. 是否同时把 solved 几何写回设计名义几何，单独裁决（见 §4 开放点）。

#### 3.3.3 冷开/读面

- 读面**不求值**：只做 strict shape parse + designHash/行一致性；表达式文本
  与 nominal 快照原样投影。
- 冷开显示值按 §3.6 的显示来源规则（driving 用快照；driven 用测量/求解）。
- 表达式语义错误不是读面错误；它在下一次写/变量变更时 fail-closed。
- undo/redo 通过设计行/CommandJournal 恢复 expression 文本、nominal、
  driving、acceptedAsDriven 等，原子一致。

#### 3.3.4 修订语义

| 操作 | 修订/哈希 | undo |
|---|---|---|
| 新建设置 expression | +1 sketchRevision；designHash 变 | 1 组（一次批次） |
| 修改 expression 文本（求值相同） | +1；designHash 变（意图变化） | 1 组 |
| 数值编辑清除 expression | +1；designHash 变 | 1 组 |
| driven↔driving 切换 | +1；designHash 变 | 1 组 |
| auto-driven 新建 | 只写一次成功设计 → +1；失败尝试不产生修订 | 1 组 |
| 表达式求值失败/过定义拒绝 | 无修订、无 journal 提交 | 无 undo 条目 |
| 变量传播（切片 D） | 每个受影响设计一个新 revision，整 op 一组 | 1 组 |
| 读/冷开 | 无修订 | 无 |

### 3.4 driven / reference 尺寸

#### 3.4.1 语义

- 默认 `driving=true`；driven 尺寸**不参与约束集**（不产生方程/DOF），只显示
  当前值。求解器永不自行翻转 `driving`。
- driven 可添加在任何 driving 可添加的位置（同一 subfamily/binding 规则）。
- driven 不可编辑值；双击 no-op（保持当前行为），右键提供
  `Change to driving dimension`；driving 右键提供 `Change to driven dimension`。
- driven→driving 是显式 op；若导致 overConstrained/failed → 稳定失败、零写、
  UI 红标提示；**不得自动转回 driven**（既有尺寸不静默翻转）。
- driving→driven 是显式 op；清除 expression（若存在）；nominal 保留为快照
  （driven 显示不依赖它，但契约要求 nominal 必填）。
- driven 不产生 `ƒ`/表达式气泡；显示为浅灰（需 viewer additive 样式位）。

#### 3.4.2 显示来源（诚实口径）

| 尺寸状态 | 首选显示 | 回退 | 说明 |
|---|---|---|---|
| driving + expression | **存储的求值快照 nominal**（`ƒ ` 前缀 + 格式化值）+ 表达式气泡 | 无（快照缺失/非法 → 不画该尺寸并给诊断，不猜值） | 表达式意图的权威可见值；不按几何测量猜测 |
| driving 无数值表达式 | 建议显示**存储 nominal 快照** | 现有 design-nominal 测量（C2-W07 行为） | 需裁决：见 §4 开放点；C2-W07 当前为避免「过期快照」而测量几何，但数值编辑后几何不随写回，会显示旧值；本设计建议改为快照优先 |
| driven | 若存在与当前 `designHash/sketchRevision` 匹配的**已验证 solve receipt/output** → 显示 solved 值 | 无 receipt → 显示 design-nominal 测量值（不宣称 solved） | v2 设计读面当前没有 solved 状态；C3 `getSketchV2Output` 读面可作为后续来源。禁止用过期/不匹配 receipt |

> Onshape 的 driven 显示求解值；v2 当前 API 没有随设计读面下发 solved 几何。
> 第一阶段必须显式「未求解显示」；第二阶段消费 C3 输出/求解回执后才可宣称
> driven 显示 solved。不得用存储 nominal 冒充 solved。

#### 3.4.3 求解器消费

- `SolverNeutralSketchDimension.driving=false` 由 dispatcher 跳过（零方程）；
- IR 仍保留该尺寸行（审计/回显），但不得计入 DOF/冲突；
- `SketchSolveResult.acceptedAsDrivenIds` 可携带显式接受的 driven id（后续）。

### 3.5 过定义自动 driven（D-R4）

#### 3.5.1 原则

1. **检测归 solver-neutral 结果**：`status=overConstrained` +
   `conflictRank/failedConstraintIds`；求解器只报告，永不修改 driving。
   `redundantConstraintIds`/`redundant` 只作警告/提示，不触发自动转换。
2. **转换是显式 authoring 策略**：转换必须由请求携带的显式策略触发，并在
   设计路径中执行一次显式「以 driven 重新物化/求解」；不是 solver 副作用，
   也不是「求解时自动转 driven」的实现。
3. **只可能影响本批次新建的尺寸**；既有尺寸永不自动翻转。
4. **必须有提示/回执/审计**：成功 DTO 返回 `adjustments`，journal/OpLog 记录；
   UI 显示 toast/标记。禁止静默降级。
5. **归因必须明确**：只有当候选冲突可稳定归因到本批次新尺寸时才自动转；
   归因不清（预存冲突、多个新尺寸、solver 未给出 rank）→ 拒绝并保留原失败。

#### 3.5.2 建议的契约（Draft 示意）

```ts
// createConstraint op（仅 dimension 有意义；默认 reject）
readonly overConstrainedPolicy?: "reject" | "acceptAsDriven";
// 仅当 constraintKind="dimension"、dimension.driving=true、
// 本批次只有一个新 dimension、且 new dimension 无 expression 时允许。

// 成功回执（additive optional）
readonly adjustments?: readonly SketchEditAdjustmentV2[];
interface SketchEditAdjustmentV2 {
  readonly kind: "auto-driven-new-dimension";
  readonly draftKey: string;           // 批次内关联名，不是持久身份
  readonly constraintId: SketchConstraintId; // 本次分配后的稳定 ID
  readonly reason: "overConstrained";
}
```

失败诊断（复用现有 `SketchDiagnostic.code`，不扩展错误码 union）：

```ts
{
  code: "sketch/over-constrained",     // 既有 stable diagnostic code
  path: "ops[i].dimension",
  details: {
    reason: "new-dimension-overconstrained" | "pre-existing-conflict" | "attribution-unclear",
    newOpIndex: 0,
    newDraftKey: "…",                  // 仅当前请求；不持久
    conflictRank: [ { constraintId?, draftKey?, rank, reason } ],
    failedConstraintIds?: [...]
  }
}
```

约束：

- `sketch/over-constrained` 诊断在 `status=overConstrained` 时**始终**下发
  （当前私有实现只在 conflictRank 为空时才补该诊断，需修正）；
- `constraintId` 只放稳定 ID；新尺寸使用 `draftKey`，不把 placeholder
  `lbid_` 当持久身份；
- 顶层失败码可继续用 `sketch/edit-batch-invalid`（不改 union）；UI 通过
  `details.reason` 决定自动 driven，而不是从文本/通用码猜测。

#### 3.5.3 执行算法（建议，service-side 显式策略）

前置：policy=`acceptAsDriven`，且批次满足单一新 dimension、无 expression、
base head 的最近一次 journal `solveStatus` 不是 over/failed（`solveStatus`
缺失/不可读按不可用处理，不做自动转换）。

1. 按现有路径物化候选（新尺寸 driving=true）+ parse + 求值 + solve。
2. `status=solved/underConstrained` → 正常写入（无调整）。
3. `status=failed` → 零写失败（自动 driven 不适用于求解失败）。
4. `status=overConstrained`：
   - 若 policy≠accept → 零写失败 + 诊断。
   - 若 conflict rank/failed ids 不包含新尺寸 → 归因不清，零写失败 +
     `attribution-unclear`。
   - 否则用**同一候选**把该新尺寸改为 `driving=false`（policy 前置已禁止
     expression，因此此处无需清表达式），重新物化/parse/solve。
   - 重试 `solved/underConstrained` → 写入重试设计；写
     `acceptedAsDriven:true`（策略显式，非 solver）；成功 DTO 带
     `adjustments`；journal/OpLog 记录 `adjustments` 与 conflict 诊断。
   - 重试仍 over/failed → 零写失败 + 完整诊断（不允许半成功）。
5. 事务：首个 solve/重试 solve 都在写事务之外；只有最终成功设计进入一个
   EditTxn/一个 undo 组；失败尝试不产生 revision/journal。

备选：**client 两跳**（后端只回诊断，web 收到可归因的 over 后重新提交
driving=false + 显式 `acceptedAsDriven` 标记）。优点是后端改动小；缺点是
TOCTOU/审计由客户端声明、第二次提交的 base 可能变化、回执可信度低。建议
service-side；client 两跳作为降级方案（见 §4）。

#### 3.5.4 与表达式的关系

- 第一阶段：**带 expression 的新尺寸不自动 driven**。因为 driven 尺寸不能
  有目标表达式，自动转会丢失设计意图。返回 `attribution-unclear` 或
  `details.kind:"expressionAutoDrivenUnsupported"` 并要求用户显式
  「转为 driven 并移除表达式」HITL。
- Onshape 对「表达式尺寸过定义自动 driven」是否保留/清除表达式属
  `[未采集]`；在 live 证据前不得静默清表达式。

#### 3.5.5 既有尺寸/切换

- `updateConstraintDimension` 永不携带 auto policy；只允许显式 driving 切换。
- driven→driving 过定义 → 失败红标；不得自动回 driven。
- driving→driven 显式成功；expression 同步清除；UI 立即灰显。

### 3.6 求解器中立 IR

- **不变**：`SolverNeutralSketchDimension` 仍是 `{ subfamily, nominal, driving,
  branch? }`；expression 在 IR 之前求值，IR 只带 nominal。
- driven 行可保留在 IR 中供审计，但 dispatcher/任何 solver-neutral 消费者
  必须跳过（零方程/零 DOF）；测试覆盖。
- 诊断：`status/conflictRank/failedConstraintIds` 是自动 driven 的唯一检测
  输入；`redundantConstraintIds`/`redundant` 只作警告/提示，不触发转换；不允许
  solver 私有状态/后端枚举泄漏到 public DTO；solver-neutral parser 继续保持
  unknown-key reject。
- 可选未来：给 IR dimension 加 `exprDependencies?: readonly string[]`（audit
  only），但本设计**不做**，避免 IR 版本/parser 变更；表达式依赖审计由设计/
  journal 回执承载。
- 求解器只经 solver-neutral 契约（绳墨目标）；本设计不假设 libslvs/ACIS/
  TrueForm 任何实现细节，不把过渡后端写入业务层。

### 3.7 UI / 交互

#### 3.7.1 输入与表达式

- 复用 `SketchDimensionDialog` / `SketchValuePopup`：
  - 纯数字文本 → 数值提交（不写 expression）；
  - 非纯数字文本 → shared 求值器本地预校验；有效 → 提交
    `{ nominal: 求值快照, expression }`；无效 → 红下划线/错误文案，保持弹层；
  - `#` 补全与 `New variable` 复用现有变量表；v2 编辑器需下传
    `variables` 并允许表达式分支（删除当前 `expressionUnsupported` 稳定拒绝，
    改成表达式的正常通道；v1 分支不变）。
  - v2 候选的 `SketchDimensionCandidate.v2.commit` 需从
    `commit(value: number)` 扩为可携带 `expression` 的提交形状（例如
    `commit(value, expression?)` 或等价对象）；v1 候选的 commit 形状逐字不变。
- 打开既有 expression 尺寸：预填表达式文本（与 v1 同口径），不预填求值数值
  覆盖原表达式；失焦归一化不提交。
- `Show expressions` 开关（store `sketch.showExpressions`，默认 true）：
  - v2 driving expression → `ƒ ` 前缀 + 求值格式，expression 气泡
    `(text) mm/deg`（ratio 无单位）；
  - 关闭 → 仅求值格式；
  - driven 永不显示 `ƒ`；
  - 70 字符截断为 `[文档明确]` 目标，v1 当前未截断；本设计先保持现状并登记
    差异（不伪造 Onshape 1:1）。
- 错误文案：复用 v1 `expressionFailureMessage` 的结构化本地化；后端诊断
  携带 `expressionCode`/position/attributedVariable/referenceChain；UI 不直出
  中文 shared message。

#### 3.7.2 driven 标记/切换

- viewer `SketchDimensionAnnotation` additive 可选 `style?: "driving" | "driven"`
  （或 `driven?: boolean`，仅显示）；decoration 对 driven 使用浅灰文本/线；
  driving 使用现有颜色。
- 右键菜单（v2 标签）：
  - driving → `Change to driven dimension`：一次 `updateConstraintDimension
    { driving:false, expression:null }`；成功后灰显；
  - driven → `Change to driving dimension`：一次 `{ driving:true }`；若服务端
    过定义 → 红标/toast，设计不变（仍 driven）。
- 双击 driven 保持 no-op；不做第二编辑器。

#### 3.7.3 自动 driven 提示/回执

- 新建尺寸提交默认携带 `overConstrainedPolicy:"acceptAsDriven"`（仅当无
  expression；feature flag 下）。
- `SketchEditSuccessV2.adjustments` 非空 → toast：
  「尺寸已自动转为从动（过定义）」+ 尺寸标签/ID；标签灰显；选择/高亮该尺寸。
- 失败诊断 `details.reason="new-dimension-overconstrained"` 且 policy 不可用
  （如带 expression）→ 提示用户显式转换/移除表达式；不得静默。
- 一次用户操作 = 一个 undo 组；undo 后恢复为未创建状态（不是「先 driving 再
  driven」两条历史）。

#### 3.7.4 预览

- 值弹层本地求值（纯函数）即数值预览；不发 RPC、不写模型。
- 几何预览/尺寸线预览：v2 当前无公开 preview RPC；本设计**不新增**预览写
  路径。若后续需要，必须复用同一求值/策略并在事务外/零写 shadow 中执行，
  且预览与提交共享 plan；不能先写后撤。
- 求解/几何正确性不能靠 UI 预览宣称；真栈 oracle 为准。

#### 3.7.5 undo / 事务

- 创建/编辑/切换/自动 driven 各一次 `applySketchEdit` 批次 = 一个写事务 =
  一个用户可见 undo 组；失败/预览/求值探针零写。
- 不新增第二 undo 状态机；监听既有 `BriefcaseTxns`/`onCommitted`。
- 冷开/undo/redo 后 expression/驱动状态/快照一致；不得重新求值/重新猜测。

### 3.8 契约与门（建议，不裁决）

#### 3.8.1 additive vs 新 op

建议 **additive 扩展现有 v2 op/DTO**：

| 位置 | 变更 | 兼容性 |
|---|---|---|
| `SketchDimensionConstraint` | `expression?: PersistedExpression` | 旧 backend strict parser 未知 key → 稳定拒收（零写）；旧设计无该 key 不变 |
| `createConstraint` op | dimension 嵌套 expression；可选 `overConstrainedPolicy` | 旧 backend 拒收未知 key；默认 reject 保旧行为 |
| `updateConstraintDimension` op | `expression?: PersistedExpression \| null` | 同上；默认缺省=保持 |
| `SketchEditSuccessV2` | `adjustments?: SketchEditAdjustmentV2[]` | additive optional；旧 web 忽略 |
| 失败 diagnostics | `sketch/over-constrained` 稳定 details | `diagnostics` 已是数组；不扩错误码 union |
| solver-neutral IR | **不变** | 无版本变更 |
| 新 RPC 方法 | **不新增** | 避免第二写入口/CCB 扩大方法面 |

#### 3.8.2 版本列车（只建议）

- 当前工作树 `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`，为
  2026-12-09 SK-C13 + C4 migration + C3 output 的**未发布**列车，CCB 未签字。
- 建议：若 CCB 同意扩大 scope，上述 additive 字段并入同一 **1.90.0** 未发布
  列车（不二次 bump）；否则开下一列车（如 1.91.0）。**本文不决定版本号。**
- 握手语义不变：旧 backend 不能服务新 web；新 backend 可服务旧 web；R2 应用层
  精确门仍未实现，因此不能声称握手能拦截新载荷。shared→backend→web 必须
  同批发布；旧 backend 对 expression key 必须稳定拒收零写，不得静默 strip
  （CC-1）。
- 契约冻结/validator freeze/contract bundle 需随实现同 PR 更新
  （`docs/architecture/contract-freeze.json`、`rpc-validator-freeze.json`、
  `contract-bundle.json` 由主会话/发布 owner 处理；本文不编辑总表）。

#### 3.8.3 默认 off 与功能门

建议新增独立构建门（默认 off），不改变既有 v2 读写门：

- web：`VITE_SKETCH_V2_DIMENSION_EXPRESSION`（off/shadow/enforce 或 on/off，
  与既有 `VITE_SKETCH_V2_EDITOR` 组合；表达式只有在 editor=enforce 才可写）；
  `VITE_SKETCH_V2_DIMENSION_DRIVEN`（driven 切换/自动 driven）；
- backend：`SKETCH_V2_DIMENSION_EXPRESSION`、`SKETCH_V2_AUTO_DRIVEN`（默认
  off；非法值 fail-closed 到 off）；仍受 `RPC_SKETCH_V2_MODE` 与
  `SKETCH_V2_SOLVER_MODE` 门控；
- shadow 模式：允许构建/严格校验/求值诊断，但零写；用于真栈前验证。
- 能力账本/文档索引/UI 能力表由主会话在证据后更新；本文不修改
  `docs/README.md`。

#### 3.8.4 AIRR/CCB 门

- AIRR-P1A-S4-DIMENSIONS 为 Approved (conditional)，C1–C6 未满足前不是实现
  授权；本文是 Draft ADR/设计，不替代 AIRR。
- D-R4 的准确边界需 W0-A `SK-D10` live；未采集前 auto-driven 行为不得宣称
  1:1。
- 新契约字段/策略/成功回执须 CCB 签收；版本列车/发布由 release owner 执行。
- P0 例外：不新增；若真栈发现 solver/事务缺口，按既有 X-05/X-11/X-15 登记。

### 3.9 测试与 oracle

#### 3.9.1 shared 契约（纯函数，无栈）

- `parseSketchDefinitionV2`：
  - 接受 `expression`（text/parserVersion/sourceHash/expectedDimension/
    defaultUnit）；
  - 拒绝未知 key、AST、空/超长文本、未知 parserVersion、expectedDimension
    与 subfamily 不符、defaultUnit 与 expectedDimension 不符；
  - 拒绝 `driving=false` + expression；拒绝 conicRho 的
    `expectedDimension` 非无量纲（求值结果带长度/角度单位由 helper 测试拒绝）；
  - 旧设计（无 expression）字节级解析结果不变。
- `parseSketchEditRequestV2`：
  - createConstraint dimension expression；
  - update expression 对象/`null`/缺省三态；
  - expression 无 nominal（设置时）/空 op/未知 key 拒收；
  - `overConstrainedPolicy` 仅对单一新 dimension+driving+无 expression 合法；
  - 旧载荷逐字不变。
- 新 shared helper：
  - v1 算术表达式 + 变量表；unknown/cycle/duplicate/nonFinite；
  - 类型门 length/angle/ratio；Any 拒绝；未定义引用保持 unknownVariable；
  - 角度度→弧度、长度 mm、rho 域；确定性重复调用；
  - 无 eval/Function；长度/深度上限。
- solver-neutral IR：
  - 设计 expression 不出现在 IR；nominal 是求值后 Quantity；
  - driven 行保留但 `driving=false`；IR parser 对未知 key 仍拒绝。
- 设计哈希：expression 文本变化（求值相同）改变 designHash；nominal 变化
  改变 designHash；无 expression 的旧设计哈希不变（由 backend/私有测试验证）。

#### 3.9.2 web jsdom

- 表达式输入：纯数字→数值通道；`5*2`/`#width*2`→expression 载荷；无效→不写、
  保留弹层；`#` 补全/新建变量；打开既有表达式预填文本。
- 显示：`ƒ` 前缀 + 求值格式；表达式气泡；`Show expressions` 开关；driven
  不显示 `ƒ` 且灰显；标签值来源按 §3.4.2。
- driven：双击 no-op；右键切换载荷；driven→driving 失败红标；切换成功灰显。
- auto-driven：mock 成功 `adjustments` → toast/高亮；mock 归因不清 → 无
  自动重试/明确错误；带 expression → 不自动转。
- v1 回归：v1 尺寸编辑器/值弹层/标注逐字不变；v2 active 时 v1 不挂载。
- 不得用 jsdom 宣称 undo/求解/几何正确。

#### 3.9.3 私有真栈 e2e（仓外；只列验收，不写路径/证据）

- solver `SKETCH_V2_SOLVER_MODE=worker` + v2 editor enforce：
  1. 创建表达式尺寸（含 `#var`）→ solve → `getSketchDesign` 返回
     expression + 求值 nominal；几何/output oracle 满足（支持的子族）。
  2. 编辑表达式/改数值清除表达式 → 新 revision/designHash；冷开一致。
  3. driven 切换：driven 不进入方程/DOF（显示值随几何/其他尺寸变化但不驱动
     几何）；driven→driving 过定义 → 零写红标；driving→driven 成功灰显。
  4. auto-driven：新尺寸过定义 → 成功写 driven + `adjustments` + journal 审计；
     既有尺寸不变；undo 一次回到创建前；redo/冷开保持 driven。
  5. 失败零写：未知变量/循环/类型不符/非有限/超长/表达式+driven/归因不清/
     变量表损坏 → 设计/修订/journal 不变。
  6. `updateVariables`：引用变量变化 → 第一阶段整 op 拒收；切片 D 后整 op
     一组传播并 solve；失败零写。
  7. 表达式尺寸的真实几何 oracle：radius/diameter/point-to-point distance 等
     支持子族；不支持子族 fail-closed，不伪造。
- 无 native/solver 私有证据写入公开仓；证据由私有仓/发布流程持有。

#### 3.9.4 测试矩阵汇总

| 层 | 必测 |
|---|---|
| shared 单测 | 形状/三态 update/类型门/单位/域/上限/IR/哈希 |
| web jsdom | 输入/补全/显示/开关/driven/回执/v1 回归 |
| 私有 StandaloneDb | 写路径求值/覆盖/未变表达式比较/变量守卫/auto 重试/零写 |
| 私有真栈 e2e | create/edit/toggle/auto/undo/redo/冷开/oracle/失败注入 |
| 契约门 | freeze/bundle/validator/接口版本/旧载荷兼容 |
| 性能（可选，待批） | 大草图表达式求值/solve 不阻塞；数值预算未批 |

### 3.10 分片实施计划（建议）

> 每片都需要独立 AIRR/ADR 评审与 CCB（若涉及契约）；以下只是施工顺序，
> 不构成实现授权。默认 off；每片结束都保留可回滚开关。

#### 切片 A：数值兼容 + expression 字段 + 求值/显示（最先）

范围：

- shared：`SketchDimensionConstraint.expression?`；strict parser/keys；
  `updateConstraintDimension.expression?: PersistedExpression | null`；
  新 shared 求值 helper（v1 reader + 类型门 + 域 + 错误 detail）。
- 私有 backend：写路径候选求值/覆盖/未变表达式比较；conicRho rho 同步；
  `updateVariables` v2 守卫；失败诊断（`sketch/invalid-dimension` +
  `details.kind`）；默认 off env。
- web：v2 值弹层表达式正常通道；v2 编辑器 variables/补全；显示 `ƒ`/气泡；
  `Show expressions`；标签值来源按 §3.4.2（driving 快照优先的建议先由
  Owner 裁决；若未裁决，先保持测量并登记）。
- 测试：shared/web/私有单测 + 真栈 create/edit/冷开/失败零写。

退出条件：表达式尺寸可创建/编辑/读取/失效零写；无 driven/auto-driven。

#### 切片 B：driven 显式切换

范围：

- 复用 `updateConstraintDimension.driving`；strict parser 拒绝
  driven+expression；写路径清除 expression；
- web 右键切换/双击 no-op/灰显；viewer style additive；
- 真栈：driven 不参与 solve/DOF，driving→driven→driving，undo/redo/冷开。

退出条件：driven/reference 语义闭合；auto-driven 仍无。

#### 切片 C：auto-driven 诊断 + 回执（D-R4）

范围：

- shared：`overConstrainedPolicy`、成功 `adjustments`、失败 diagnostics
  归因 details；
- 私有 backend：base status 前置、单一新尺寸、无 expression、归因检查、
  重试物化/solve、journal/OpLog 回执；
- web：默认策略、toast/高亮、带 expression 的 HITL 分支；
- 真栈：over→driven 一次写、undo、既有尺寸不变、归因不清拒绝、失败零写。

退出条件：D-R4 证据 + `SK-D10` live 对齐（或 blocked-evidence）；否则
auto 保持 off/不接受 1:1。

#### 切片 D：变量变更传播到 v2 设计

范围：

- 私有 backend：`updateVariables` 对 v2 设计求值/改写 nominal/同步 rho/
  solve/写 revision，整 op 一组；与 v1 变量传播同语义；
- `updateVariableTable` v2（history 行）作为后续，不并入本切片；
- web 变量对话框无需新状态机（复用）；显示快照随之更新；
- 真栈：改变量→尺寸值/几何/output/undo/redo/冷开；失败零写。

退出条件：表达式变量链路真实可传播；在此之前切片 A 的守卫必须保持。

#### 主要触点（建议，不作为实现授权）

| 层 | 文件（相对路径） | 变更 |
|---|---|---|
| shared | `luban-cad/packages/shared/src/modeling/sketch-ir.ts` | `SketchDimensionConstraint.expression?`；`SKETCH_DIMENSION_KEYS`；dimension 校验（driving/量纲/expectedDimension） |
| shared | `luban-cad/packages/shared/src/rpc/v2-fields.ts` | `updateConstraintDimension.expression` 三态 parse；`createConstraint` policy key；未知 key 拒收 |
| shared | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | op 类型、`SketchEditSuccessV2.adjustments?`、接口版本注释 |
| shared | `luban-cad/packages/shared/src/modeling/sketch-dimension-expression.ts`（新） | 求值 helper（版本化 reader + 变量类型门 + canonical 域） |
| shared | `luban-cad/packages/shared/src/modeling/index.ts` | 导出新 helper/类型（包根导出面变化需 freeze/CCB） |
| backend（私有） | `feature/SketchDesignEditBatch.ts` | 内部 op keys/物化复制 expression/policy；driven+expression 拒绝 |
| backend（私有） | `feature/SketchDesignPersistence.ts` | 候选求值/覆盖/未变比较/conicRho 同步；auto-driven 重试；diagnostics/回执/journal |
| backend（私有） | `feature/SketchV2Rpc.ts` | 失败诊断/details 映射；不泄漏 placeholder 为持久身份 |
| backend（私有） | `feature/FeatureService.ts` | `updateVariables` 扫描 v2 设计（A 守卫；D 传播） |
| web | `apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`、`hooks/useSketchV2Dimensions.ts` | `ƒ`/气泡/driven 样式/显示来源；`showExpressions` 选项 |
| web | `internal/sketch-v2-dimension-edit.ts`、`tools/sketch/sketch-dimension-v2-logic.ts` | expression 描述/提交/三态/auto policy；一次批次 |
| web | `components/{SketchV2DimensionEditor,SketchValuePopup,PartStudioCanvas}.tsx`、`internal/sketch-dimension-expression.ts` | 输入/补全/变量下传/右键切换/回执 toast |
| viewer | `packages/viewer/src/viewport/decorations/sketch-dimensions-decoration.ts` | driven 显示样式（additive annotation 字段 + 颜色） |
| 构建 | shared → editor → viewer → web | viewer 样式/包导出变化后按序重建；不得手改 dist/lib |

#### 回滚

- 每片独立 flag（off 即回到上一片行为）；schema 只增不删；不 downgrade。
- 旧 backend 不能读带 expression 的设计（strict parser 拒收），因此**在
  CCB/配对发布前不得写入生产 v2 行**；测试/真栈行用临时库。
- 若需撤回：关闭 flag/隐藏 UI；新 backend 保留只读能力；不删除字段、不批量
  改写旧行；备份/manifest 由发布流程负责。
- auto-driven 关闭后，已写 driven 尺寸仍按 driven 读取；不自动改回 driving。

---

## 4. 开放裁决点（需 Owner/CCB/AIRR 决定）

| # | 问题 | 选项 | 本文建议 |
|---|---|---|---|
| 1 | expression 持久形态 | `PersistedExpression` / 裸字符串 / ParamValue | `PersistedExpression` + 必填 nominal 快照 |
| 2 | 第一阶段 parserVersion | 1（v1 整表变量）/ 2（unit-aware+未来变量行） | 1；envelope 预留 2，旧文本永不被重解释 |
| 3 | update 清除语义 | 缺省 expression=清除（v1 相似）/ 显式 `null` | 显式 `null`；web 数值编辑显式发 null；避免静默丢意图 |
| 4 | 自动 driven 执行层 | service 显式策略 / client 两跳 / solver 侧 | service 策略；client 两跳为降级；solver 永不 |
| 5 | 带 expression 的新尺寸 over 时 | 自动 driven 并清表达式 / 拒绝并 HITL / 保留表达式 driven | 先拒绝并 HITL；`SK-D10` live 后再定 |
| 6 | driving 尺寸标签值来源 | 存储 nominal 快照 / design-nominal 测量 | 建议 driving 快照优先（修数值编辑显示）；driven 测量/求解；需 Owner/证据签字 |
| 7 | driven 显示 solved 值 | 复用 C3 output / 新 solve receipt DTO / 仅设计名义 | 先设计名义（明确未求解）；有匹配 receipt 后用 solved；不伪造 |
| 8 | v2 变量传播时机 | 切片 A 只守卫 / 尽早切片 D / 完全不做 | A 守卫 + D 传播；不做「假成功」 |
| 9 | 变量模型 | v1 整表 / v2 history 行 | 第一阶段 v1；名称引用稳定，后续 `updateVariableTable` |
| 10 | 错误面 | 现有 `sketch/edit-batch-invalid` + diagnostic details / 新错误码 | 前者；避免扩 union；UI 按 details 映射 |
| 11 | 版本列车 | 并入未发布 1.90.0 / 下一列车 | 只建议；CCB 裁决；不依赖握手拦截 |
| 12 | Onshape 未采集边界 | 先文档行为，后 live / 等 live 再实现 | auto-driven 关键边界等 `SK-D10`；其余可先实现但默认 off |
| 13 | 是否把 solved 几何写回设计名义 | 是 / 否（设计名义+solve 派生） | 单独 ADR；本设计不改现有设计名义语义 |
| 14 | 表达式/尺寸负值规则 | 本设计不支持 / 另片 | 另片；不得静默放宽/收紧 |
| 15 | 70 字符表达式气泡截断 | 立即实现 / 记录差异 | 先记录差异，避免伪造 1:1 |
| 16 | 尺寸几何预览 | 无预览（仅弹层求值）/ 新增 preview RPC / client shadow | 本设计不新增；若 1:1 需要，另 AIRR/ADR 定义零写 preview |

---

## 5. 不宣称

- 不宣称本设计已批准、已实现、已冻结、已发布、已启用或 1:1 对齐 Onshape。
- 不宣称 v2 尺寸表达式已完成；C2 当前仍是数值创建/显示/内联编辑。
- 不宣称 driven/reference/auto-driven 已完成；D-R4 仍待实现与 live 证据。
- 不宣称 v2 solver 生产能力；`SKETCH_V2_SOLVER_MODE` 默认 off，无生产
  v2 solver 时写路径 fail-closed。
- 不宣称 `SK-D01..D10` accepted；W0-A 仍 `not-collected`。
- 不宣称 Gate/Stage/Phase 1/尺寸能力账本变化：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
- 不宣称 Onshape Help 文档语料等于 live 行为；未采集项已显式标注。
- 不宣称表达式求值等于求解正确；几何/DOF oracle 以真栈为准。
- 不宣称 v1 退役；v1 表达式/变量路径保持逐字兼容，v2 是 additive/default off。
