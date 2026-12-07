# AG1 B0 — PARAMS 实施级 Schema 与 ADR-0020 边界修订（OWNER APPROVED 2026-12-06 仅限 P-1=A 与 ADR-0020 边界修订；原 DRAFT / PENDING OWNER）

> **状态：OWNER APPROVED 2026-12-06（仅限 P-1=A 与 ADR-0020 边界修订）；P-2..P-8
> 仍为 B1 实施门，未批准。本文原为 DRAFT / PENDING OWNER；批准不等于 schema 冻结、
> 格式冻结、实现授权、release/Gate/AT 证据。**
> 日期：2026-12-06
> **B1 实施记录（2026-12-06/07）**：P-1=A 已在 `@luban-cad/shared` 实现 shared-only
> 切片（见 §14）；私有 backend 已实现 P-1=A 数值门 + additive 1.0.4
> ParamsEnvelope/VariableTable/VariableRow 持久化切片（见 §16），并接入 M2
> legacy `Feature.params` → `ParamsEnvelope` v2 维护迁移（见 §16.4；P-3/P-4
> 仍 open）。P-2..P-8 仍为 B1 实施门。实现不改 RPC/产品 UI/native，不等于
> 格式冻结、配对发布、AT 证据或 Gate。
> 任务：B0-PARAMS（完成 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` §3.2 的实施级设计）。
> 输入（只读）：`AIRR-AG1-PARAMS-2026-12-06.md`（Owner approved 2026-12-06，OD-03）、
> `AG1-OWNER-DECISION-PACKET-2026-12-06.md`（OD-03 记录）、
> `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`、
> `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、`AG1-CONTRACT-HARDENING-2026-12-06.md`
> （P-1/P-2/S-3）、`ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`（Owner
> approved 2026-12-05）、`docs/adr/0020-sketch-expressions-and-variables.md`（历史 v1）。
>
> **授权边界**：本文只写 docs/方案，不写产品代码、不改 shared 行为、不改 package.json/
> lockfile、不启动 live 栈、不 commit/push、不派生子代理。
> **AIRR 已批准不等于 P-1 已选择，也不等于 schema/契约已批准或冻结。**
> P-1 `Any` 未由 Owner 书面选择 A/B 前，实现按 fail-closed 停在未定义值模型；
> P-2..P-8 的具体 schema/接口仍需实现级评审、接口冻结与配对发布门。
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
> **（2026-12-06 更新：P-1 已由 Owner 选择 A；ADR-0020 边界修订已批准；P-2..P-8
> 仍未批准，继续是 B1 实施门。）**

> **Owner 批准记录（2026-12-06，chenjinxian）**
>
> - **P-1 `Any`：选择 A** —— legacy `type:"any"` 只读透传；新写拒绝 authored Any；
>   v2 数值上下文拒绝 Any；含 Any 文档可升级 v2，但 Any 行保持
>   `VariableRow.tombstoneState="active"`、读取/求值投影为 `legacyReadOnly`
>   （不是持久 tombstoneState 枚举）；`legacyUnresolved` 保留给旧引用无法唯一映射。
> - **ADR-0020 边界修订：批准** —— §1.3 取代/收窄表、§1.4 职责边界、§1.5 建议采纳
>   文本的语义生效；ADR-0020 原文保留为 v1 legacy 行为规格/历史证据；正式勘误/附件
>   登记由 B1 文档修订落地。
> - **P-2..P-8 的其他开放项未批准**，继续是 B1 实施门（含 P-2-O1..O4、P-3-O1、
>   P-4-O1..O3、P-5-O1/O2、P-6、P-8-O1..O3，以及字段级 schema/迁移评审）。
>
> **批准边界**：owner-acting；不替代独立 ARB/Security/Legal、不是格式冻结/实现完成/
> release/Gate；许可项仍 blocked；本地 commit 未授权；contract bundle 仍 dirty
> （`--mode release` 仍被拒）。**2026-12-07 DOCS-CLEAN 更新（历史时点）**：clean
> commit `728ae63aab` 已创建（未 push/未 release）；bundle 已在该 commit 上重生成
> `a59829b6…`（clean，ci/release PASS）；当前 clean bundle 见
> `AG1-PHASE-B-STATUS`（source `0e04e95d…`、bundle `15c234d9…`；2026-12-07
> DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；
> 上方 2026-12-06 时点 dirty 表述为历史；Gate 不变。
> P-1 的实现（ADR-MAP-04 修订登记、v1/v2 类型门、
> 错误码、fixture）仍是 B1 工作，不是本批准已交付。

---

## 0. 范围、标记与证据边界

### 0.1 本文回答什么

| 任务要求 | 本文章节 |
|---|---|
| ADR-0020 边界修订建议（quantity/units/expression/tolerance 职责边界） | §1 |
| P-1 `Any` A/B 两案（语义、兼容、迁移、测试、风险、推荐；不标批准） | §2 |
| P-2 持久表达式形态；旧纯算术 reader 兼容 | §3、§9.5 |
| P-3 变量 history 位置与旧整表迁移唯一规则 | §4 |
| P-4 双层 `paramsVersion` | §5 |
| P-5 Tolerance 矩阵与 `precision:"workspace"` 持久位置 | §6 |
| P-6 `@itwin/core-quantity` 依赖位置 | §7 |
| P-8 `propagation` 字段元数据 | §8 |
| 字段级 schema / 缓存 key / eval 快照分离 | §9 |
| 迁移 / dual-read / 回滚 / 测试计划 | §10、§11 |
| 待 Owner 决策、实施门、只读检查 | §12、§13 |

### 0.2 本文不回答什么

- 不把 P-1 任一方案标为已批准；不代替 Owner 选择；不代替 ADR-MAP-04 勘误/附录签字。
- 不冻结 `shared` 类型、RPC/DTO、BIS/EC schema、`params` 形态、manifest 或
  `contract-freeze.json`；不写 schema 类名/字段名终稿。
- 不宣称 PARAMS 已实现、已接 RPC/backend、已迁移、AT 已运行或通过。
- 不替代私有 backend 的 schema/迁移/字段级评审；公开仓不出现私有路径、源码、密钥、
  native 证据或客户数据。
- 不改变 G0/G1/G2/G3/Stage 1，不构成 release 或正式性能/安全结论。

### 0.3 标记

- **[ADR-MAP-04]**：已批准契约方向，不能偏离；偏离需修订 ADR-MAP-04。
- **[OD-03]**：Owner 2026-12-06 批准记录中已明确写入的项（仅限写入范围）。
- **[DESIGN]**：本文提出的实施级选择，需 Owner 对本 ADR 批准后才生效。
- **[PENDING]**：需 Owner/CCB/私有评审的待决项；未决时 fail-closed。
- **[PRIVATE]**：只能在私有 backend 仓实现的字段级/进程级细节。

> **2026-12-06 批准范围**：本文只有 **P-1=A** 与 **ADR-0020 边界修订** 获 Owner 批准。
> 文中 **P-2..P-8**（含各 O 子项）仍为 **B1 实施门**，未批准/未冻结；标记
> `[PENDING]`/`[DESIGN]` 的其余条款继续按 fail-closed 处理。

### 0.4 当前公开基线事实（只读审计；2026-12-06）

| 领域 | 当前事实 | 对本设计的含义 |
|---|---|---|
| RPC | `LubanFeatureRpcInterface` **1.87.0**；`VariableType` 仍含 `"any"`；`VariableDto` 仍为整表；`updateVariables` 仍为整表覆写；`FeatureFormField` 仍为 name/label/kind/readOnly | v2 只能 additive + 版本门；旧字段只 dual-read |
| shared 求值器 | `luban-cad/packages/shared/src/expressions/expression-evaluator.ts` 为 v1 纯算术（`+ - * /`、括号、一元、`#var`；固定 mm/度） | v1 reader 必须逐字保留；不得被 v2 静默重解释 |
| shared modeling 契约骨架 | `src/modeling/params.ts` 已有 `ParamValue`/`Quantity`/`Dimension`/`PersistedExpression`/`EvalResult`/`Tolerance`/`FieldSpec`；`params-envelope.ts` 已有 v2 envelope；`param-eval.ts` 已有 `buildParamEvalCacheKey`；`version-gate.ts` 已有文档/行级版本信封；`query.ts` 已有 `SelectionSpec.propagation: PropagationRule[]` | 本设计复用这些纯契约/校验的语义；它们未接 RPC/backend，不是产品证据 |
| Any 现状 | shared modeling 已把 legacy `"any"` 规范化为内部 `any-readonly`，数值求值显式 `unsupportedType`；但 RPC `VariableType` 与 web `feature-expression-field.ts` 的 v1 数值类型门仍把 `"any"` 当可接受类型 | P-1 正是要消除该分裂；未选前不得让任何数值路径接受 Any |
| 公差 | `params.ts` 已定义 11 类型判别 union、条件矩阵、适用性枚举、`modelingToleranceDigest` 与三个 convergence tolerance 分离 | P-5 只冻结矩阵/持久位置，不新建第二套 Tolerance |
| 单位 | shared 自带封闭单位表（unitless/mm/cm/m/um/km/in/ft/yd/deg/rad，别名 degree/radian）；`apps/web` link `@itwin/core-quantity`，但当前 `src` 未 import；shared 不依赖 core-quantity | P-6 需决定适配器位置；B0 不改依赖 |
| 变量 | `VariableDto` 整表；无插入顺序证据；shared modeling 的 `HistoryRow` 已有 `variable`/`queryVariable` 行类型与唯一 `historyPosition` 校验；harness 采用 `position <= cutoff` 可见性 | P-3 需定义位置模型与旧表唯一迁移规则 |
| schema/params | `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 规定 `LubanCAD schema/params` 变化必须 ADR + 迁移 + 旧数据 fixture；私有 schema 版本/类名未冻结 | 本文只给类别级持久形态；私有 schema ADR 仍必需 |
| 契约冻结 | `docs/architecture/contract-freeze.json`、`modeling-contract-freeze.json`、`docs/contracts/contract-bundle.json` 为现有冻结面 | 本文件不修改任何冻结清单；实现 PR 才按配对门更新 |

### 0.5 证据边界

- `scripts/map-harness/corpus/params/units.json` 22 案与 shared `src/modeling` 测试是
  **契约/参考模型自检**，不是产品、StandaloneDb、真栈或 Onshape parity 证据。
- 本文所有测试均为**计划**；AT-16、AT-08、AT-03/11/25 当前仍是 **Not run**。
- ADR-0020 S1–S12 的旧证据只覆盖 v1 纯算术/整表变量；不覆盖单位/函数/公差/变量 history 行。

---

## 1. ADR-0020 边界修订建议

### 1.1 为什么需要修订

ADR-0020（Accepted，v1 S1–S12 已实现）是当前产品纯算术表达式与整表变量的历史设计依据；
ADR-MAP-04（Owner 2026-12-05 批准）已把契约方向改为统一 `ParamValue` 代数、单位/量纲、
函数/幂/`%`、变量 history 行、唯一 `Tolerance` 与分离的 tolerance cache 分量。两者在
**变量存储、变量可见性、表达式语义、Any、公差、缓存键**上直接冲突。

**修订建议不是重写历史**：ADR-0020 保留为 v1 实现记录与 legacy reader 行为规格；新增
Owner 批准的边界附录（或 ADR-MAP-04 勘误）明确哪些条款已被取代、哪些仍是 v1 兼容规格。
本文件是该附录的草案内容之一，**未批准**。

### 1.2 继续有效的 ADR-0020 决定（legacy 兼容规格）

1. v1 表达式文本是持久设计意图；求值结果不落库为事实（只可作派生快照）。
2. 求值器禁 `eval`/`new Function`；纯函数、无 I/O；长度 ≤1024、深度 ≤64。
3. v1 错误模型（`empty/syntax/unknownVariable/cycle/duplicateName/nonFinite`）与
   S5 结构化 detail/归因/引用链继续作为 legacy reader 行为。
4. `SketchConstraintDto.expression?` + 物化 `value` 的旧字段对、字段级 typed
   `*Expression?` 键、旧变量表 `LubanCAD.PartStudioVariables` 元素继续只读/legacy 适配。
5. `updateVariables` 的可逆性、oplog before/after 快照、原生多事务 undo 分组等 v1 行为，
   在 legacy 适配路径继续成立。
6. 后端写边界权威求值（不是前端）继续成立；前端只做本地预览/预校验。

### 1.3 被 ADR-MAP-04 取代或收窄的决定

| ADR-0020 条款 | v1 表述 | 修订后边界 | 依据 |
|---|---|---|---|
| §2.1.1 变量存储 | 每个 Part Studio 一个 `PartStudioVariables` 元素，`params` 整表 JSON | 新模型为 `VariableRow` **history 行**（`VariableTable` 容器仅作 scope/行容器）；旧整表元素降为 **legacy 只读/适配**，`updateVariables` 仅 legacy 适配 | ADR-MAP-04 §2.4；[DESIGN] §4 |
| §2.1.2 表达式字段 | `expression` + 物化 `value` 同源；无单位 | v2 使用 `ParamValue{kind:"expression", expr, result}`；`expr` 是意图，`result` 是派生；旧字段对 dual-read | ADR-MAP-04 §2.1/§2.3；[OD-03] P-2 方向 |
| §2.2.3 语义 | 固定 mm/度；无单位后缀/换算/函数/幂/`%` | v1 reader 保持固定语义；v2 reader 支持单位/函数/幂/`%`/三角以度；v1 文本不得被 v2 重新解释 | ADR-MAP-04 §2.2/§2.3；[OD-03] P-2 |
| §2.3.1 `updateVariables` | 整表覆写 | v2 新写为行级 `updateVariableTable`（显式 rowId/position/tombstone/baseRevision）；整表 API 只作 legacy；行级 RPC 形态由 WP-08/WP-10 定 | ADR-MAP-04 §2.4；[DESIGN] §4 |
| §3 备选 C | “变量不是 `LubanFeature` 行，不进特征树/顺序语义” | **变量仍不是 Feature 元素**；但变量行进入**统一 ordered history**，有 `historyPosition`，参与可见性/依赖/dirty closure。C 的“避免污染 feature 扫描/EDE 闭包”目标保留 | ADR-MAP-04 §2.4；ADR-MAP-08；[DESIGN] §4 |
| §2.5 D5 变量类型门 | length/angle 字段接受 `any` 变量 | 任何数值上下文都**不得**把 `any` 当数值；P-1 未选前按 fail-closed | ADR-MAP-04 §2.4；CH-P1-01..02 |
| §2.9 非目标 | 无公差模型 | 新增唯一共享 `Tolerance` DTO（建模/标注元数据）；与 solver/kernel 收敛容差分离 | ADR-MAP-04 §2.5；[DESIGN] §6 |
| §2.3.1 变量重算 | 保守全量 rebuildAll | 改为 ordered-history evaluator 的依赖闭包 dirty 计算；DAG 只做依赖校验/cycle/dirty/失效，不做拓扑执行（D-03 A）；EDE 不决定执行（D-02 A） | `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` D-02/D-03 |
| §2.1.3/§5 schema 版本 | schema 01.00.01/01.00.02/01.00.03 additive | v2 schema additive（占位 1.0.4；最终由私有 schema ADR/CCB 定）；不得重建第二套参数库 | ADR-MAP-04；AG1-BIS 设计 §2/§4 |

### 1.4 职责边界（quantity / units / expression / variables / tolerance / Any）

| 能力 | 唯一权威/落点 | 负责 | 明确禁止 |
|---|---|---|---|
| `Quantity`/`Dimension` 代数 | shared 纯契约（封闭单位表 + 纯校验） | 加减同量纲、乘除幂次、结果无量纲或一次单位、有限性 | 各 feature 自造数值/单位类型；静默 unitless；把 `Quantity` class 跨 RPC |
| 单位身份/换算/显示 | shared 纯单位表为语义底；web 显示适配器可用 `@itwin/core-quantity`；backend 用同一封闭集 | 单位身份、换算因子、规范符号、显示格式 | 两端各写一套会漂移的单位表；把 `@itwin/core-quantity` 的 `Parser` 当表达式 parser |
| 表达式解析/求值 | shared 单一实现（v1 reader + v2 evaluator） | 文本→AST→`EvalResult`；字段边界默认单位；结构化错误 | backend/web 各写 parser；`eval`/`Function`；持久 AST 作为事实 |
| 表达式权威执行 | 私有 MS 写/预览/重算边界 | 提交/预览/冷重建时权威求值；失败零写 | 前端结果作为提交事实；读 API 隐式 rebuild |
| 变量/查询变量 | BIS `VariableRow` history 行；MS 唯一分配/写权威 | 位置、可见性、命名空间、查询变量绑定、迁移 | 独立整表作为 v2 事实；前端生成行 ID/位置；future 搜索 |
| `Tolerance` | shared 唯一 DTO；MS 持久化 | 11 类型条件矩阵、适用性、建模/标注元数据 | 并入 solver/kernel 容差；各域自造枚举；缺字段默认 0 |
| Any | legacy 只读值（P-1 待定） | 可读/可显示/可原样往返；永不数值 | 新 authored Any；当 number/string/query/reference；回退 0 |

### 1.5 修订形式与生效条件 [OWNER APPROVED 2026-12-06；原 PENDING]

建议采用下列之一，由 Owner 在批准本 ADR 时记录：

1. **ADR-0020 边界附录**：新增一节“Superseded by ADR-MAP-04 / AG1-B0-PARAMS”，列 §1.3
   表；ADR-0020 原文不改写（保留历史证据）。
2. **ADR-MAP-04 勘误附录**：在 ADR-MAP-04 增加“ADR-0020 legacy 边界”小节，明确
   v1 reader/旧字段/整表变量的只读兼容范围。
3. 可同时使用 1+2；但不得只改 CLAUDE.md/摘要而不登记正式文档。

#### 建议采纳文本（示意；Owner 可改写/拒绝）

> ADR-MAP-04（2026-12-05 批准）在参数/单位/表达式/变量/公差契约上取代 ADR-0020 中
> 与之冲突的条款。ADR-0020 继续作为 **v1 纯算术表达式与整表变量**的 legacy 行为规格：
> v1 reader/旧字段/旧 `PartStudioVariables` 元素保持只读兼容；`updateVariables` 整表
> API 只作 legacy 适配。新写入使用 ADR-MAP-04 的 `ParamValue`/`Quantity`/`Dimension`/
> `PersistedExpression`/`EvalResult`/`Tolerance`，变量为 history 行，`paramsVersion`
> 采用双层信封。`type:"any"` 永不数值；其 legacy 只读/迁移方案由 Owner 另择 A/B 并
> 书面记录。ADR-0020 的 S1–S12 证据保留为历史记录，不作为 v2 实现或 Gate 证据。

**生效条件**：Owner 对本 ADR 批准 + `INTERFACE-FREEZE-MATRIX.md` 登记 + 实现级 schema/
迁移评审 + 私有仓评审。本文不代替上述任何一项。

> **2026-12-06 Owner 批准记录**：Owner 已批准 ADR-0020 边界修订（语义按 §1.3/§1.4/
> §1.5）。具体采用 ADR-0020 边界附录、ADR-MAP-04 勘误或两者，由 B1 文档修订登记。
> `INTERFACE-FREEZE-MATRIX.md` 登记、实现级
> schema/迁移评审与私有仓评审仍是 B1 实施门；本批准不等于这些门已通过，也不等于
> ADR-0020 原文被改写（原文保留为 v1 历史证据）。

---

## 2. P-1 `Any` A/B（硬实施门；Owner 2026-12-06 选择 A；原 PENDING OWNER）

### 2.1 现状与冲突

- ADR-MAP-04 §2.4：`type:"any"` 暂标 `unsupported/needs-review` 并 fail-closed
  （拒收或只读透传，不求值），除非另行定义其类型化值模型。
- RPC `VariableType = "length" | "angle" | "number" | "any"` 仍存在；web v1
  `LENGTH_FIELD_VARIABLE_TYPES`/`ANGLE_FIELD_VARIABLE_TYPES` 含 `"any"`，即 v1 通道
  把 Any 当可接受数值类型门。
- shared modeling `params.ts` 已把 legacy `"any"` 规范化为内部 `any-readonly`，
  `validateNumericVariableType` 显式 `unsupportedType`；web v2 路径
  （`evaluateFeatureNumberFieldV2`）已拒绝 Any。**当前分裂在 v1 legacy 通道与 RPC 类型**。
- OD-03 明确：Owner 必须在 **A（修订 ADR-MAP-04 允许只读透传）** 或
  **B（收紧实现并迁移旧 Any）** 之间书面选择；未选择前实现按 fail-closed 停在未定义值模型。

### 2.2 两案共同 fail-closed 核心（Owner 未选前即应成立）

以下不是 A/B 之一，而是任何选择都必须满足的安全底座；实现不得以“等 Owner 选”为由
继续让 Any 参与数值：

1. **永不数值**：任何表达式引用、数值字段绑定、solver/kernel 输入遇到 Any →
   `ok:false`，`code:"unsupportedType"`，detail 标识 Any（建议 canonical
   `kind:"anyNotNumeric"`，并保留现有 `reason:"AnyIsNotNumeric"` 作 legacy 兼容），
   零写、无 value、绝不回退 0。
2. **新写拒绝**：v2 新 authored `type:"any"` 拒绝；不得静默转 string/number/query/reference。
3. **UI 类型门收紧**：v1/v2 的 length/angle 数值类型门都移除 `"any"`；UI 显示
   “只读/不支持”提示，而不是接受后物化。
4. **旧数据可打开**：含 Any 的旧文档可打开、可显示、可原样往返；不得整库拒绝；
   只有依赖 Any 的求值/写路径 fail-closed。
5. **不删除、不自动改类型**：Any 行保留；迁移/修复必须显式用户动作；无自动猜测。
6. **不宣称类型化 Any**：未来 FeatureScript 非数值值模型必须另立 ADR；A/B 都不定义它。

失败于以上任一项即 stop-the-line。

### 2.3 方案 A：修订 ADR-MAP-04，允许 legacy Any 只读透传（Owner 2026-12-06 已选择）

**语义 [DESIGN]**

- legacy `type:"any"` 是**不透明、非数值的 legacy 值**；内部规范化为 `any-readonly`，
  但**持久 token 仍保持 `"any"`**（避免旧 reader 不识别新 token）。
- 允许：读、显示、原样往返、保留在 legacy 变量表/旧 params；不参与数值表达式、尺寸/
  特征数值字段、solver 输入、查询/引用绑定。
- 新写：v2 数值上下文拒绝 authored Any；不新增“新 Any 写路径”。
- 含 Any 的文档**可以升级到 v2**：Any 行在 BIS 中保持
  `VariableRow.tombstoneState="active"`（行存在且不删除），其读取/求值投影为
  `legacyReadOnly`（不是第四个持久 tombstoneState）；依赖它的字段 fail-closed，
  其余字段正常；变量表迁移报告列出 `unsupported/any-readonly`。
  `legacyUnresolved` 保留给“旧引用无法唯一映射”，不得把 Any 行改写成
  `legacyUnresolved` 或新增 `legacyReadOnly` 枚举值（对齐 BIS-DESIGN
  `VariableRow.tombstoneState = active/tombstoned/legacyUnresolved`）。
- ADR-MAP-04 需要明确：这不等于定义 typed Any 值模型；只是把“拒收或只读透传”中的
  **只读透传**确认为 Phase B 行为，并给稳定错误码/展示规则。

**兼容性**

- 最高：旧 DTO/旧整表变量/旧表达式字段无需强制迁移；旧文档 keep legacy 可读。
- v2 文档可包含 active Any 行（读取/求值投影 `legacyReadOnly`）；v2 reader 显示
  “不支持求值”，不删除；不把 `legacyReadOnly` 写进 BIS `tombstoneState`。
- 旧 backend 仍可写 v1 文档；但 v2 文档写者门阻止旧 writer；不影响 A 的选择。
- 需要 new backend + new web 同批识别 `any-readonly` 错误/展示；旧 web 仍把 Any
  当 legacy 类型显示。

**迁移**

- 无强制迁移；迁移报告逐行标记 Any 为 `unsupported/any-readonly`。
- 用户可将 Any 显式改为 length/angle/number（新写 v2 行）或删除（tombstone）；
  必须显式确认，不做自动类型推断。
- 旧 `updateVariables` 整表写若保留 Any 行：legacy 路径允许保留；v2 路径按上述规则。

**测试**

- Any 在数值表达式/尺寸/特征字段/solver 输入 → `unsupportedType`，无 value。
- Any 行只读往返、显示不崩、不被序列化成 number；旧文档含 Any + 正常变量：正常变量
  仍可用，Any 依赖失败。
- v2 文档保留 Any 行可读；新 authored Any 拒绝；web v1/v2 类型门均不接受 Any。
- 迁移报告列出 Any；无自动类型猜测。

**风险**

- 需要 ADR-MAP-04 修订/附录，否则仍是“未定义值模型”。
- 存在 `"any"`/`any-readonly` 双词汇；必须固定持久 token 与内部规范化的边界。
- 旧 v1 通道当前把 Any 当数值；收紧后可能使既有测试/fixture 变红，需要按新语义更新
  期望（不得改断言放水，必须改 fixture 语义）。
- “只读透传”可能被误用为 typed escape hatch；必须由字段校验/错误码阻断。

**工作量**：较小（无 schema 迁移、无批量数据改写；主要是 ADR 附录 + 类型门 + 错误码 +
测试/fixture + UI 提示）。

**推荐（tentative）：是。** 与现有 shared `any-readonly` 骨架一致、无强制数据迁移。
**本推荐不是批准；Owner 未书面选择前 A 不生效。**

### 2.4 方案 B：收紧实现并迁移旧 Any（Owner 2026-12-06 未采用）

**语义 [DESIGN]**

- v2 拒绝 Any 作为合法变量类型；新契约的变量类型集合不再包含 Any（legacy DTO 可保留
  `"any"` 仅用于 v1 读取/迁移识别）。
- 含 Any 的 scope 在**迁移完成前不得升级到 v2**；任何 v2 写请求（即使只改其他字段）
  返回 `legacy-unresolved`/`unsupportedType`，要求先解析 Any。
- 迁移必须把每行 Any 显式变为 length/angle/number，或 tombstone；不存在 v2 Any 行。
- 旧文档仍可 v1 只读；旧 writer 在 v1 文档上的行为不变。

**兼容性**

- 中低：旧文档可读，但含 Any 的 scope 编辑/升级被阻断；旧客户端写 Any 需先迁移；
  mixed-version 组合更多。
- 一旦 v2 文档生成，旧 reader 可能无法解释被迁移后的行类型（取决于映射），需要
  N-1 只读窗口与版本门。
- 对“旧文档只读”友好，对“旧文档继续编辑”不友好。

**迁移**

1. dry-run：扫描 Any 行，报告 `{rowId, name, expression, candidateType?}`；
   候选类型只能来自显式用户输入/规格规则，不得自动推断。
2. 用户逐行选择：转 length/angle/number（若表达式在字段单位/量纲下可求值且用户确认）、
   或 tombstone；未决行保持 legacy。
3. apply：同一维护事务写迁移映射/报告；迁移记录带 `migrationId`；重复执行幂等。
4. 全部 Any 已解析后，scope 才允许 v2 写；DocumentVersionEnvelope 升级同事务。
5. 失败零写；旧表只读；不自动删除；回滚保留旧表/旧 reader。

**测试**

- 含 Any 的 v1 文档：可读；v2 写被拒；迁移 dry-run/apply；逐行转换/tombstone；
  迁移后 v2 写成功；回滚后旧文档可读。
- 迁移歧义/表达式不可求值/用户取消 → 零写、`legacy-unresolved`、审计。
- 旧 `updateVariables` 若携带 Any：新 backend 拒绝（v2 路径）或仅 legacy 路径保留；
  mixed-version writer gate 验证旧 writer 不 strip。

**风险**

- 用户摩擦大；含 Any 的旧文档可能长期无法编辑。
- 迁移可能误删/误转用户数据；必须 HITL（预览→确认→提交）与审计，不能自动猜。
- 迁移/undo/回滚面更大；变量表迁移不能声称无损退回整表。
- 对“产品只有一个封闭值模型”的目标更干净，但代价是 Phase B 的可用性与迁移成本。

**工作量**：较大（迁移 UI/命令、报告、审计、mixed-version fixture、回滚演练）。

**推荐（tentative）：否（Phase B 不首选 B）。** 仅当 Owner 明确要求“v2 不保留任何
legacy Any”并接受迁移成本/用户摩擦时采用。**本推荐不是批准。**

### 2.5 A/B 对比与推荐

| 维度 | A 只读透传 | B 收紧 + 迁移 |
|---|---|---|
| Any 是否可持久于 v2 | 可以：行 `tombstoneState="active"`，读取/求值投影为 `legacyReadOnly`（非 tombstoneState 枚举） | 不可以（迁移后才能 v2） |
| 旧文档可读 | 是 | 是（v1） |
| 旧文档可继续编辑/升级 | 可以（Any 依赖 fail-closed；其余正常） | 迁移完成前不行 |
| 强制数据迁移 | 无 | 有（逐行显式） |
| 数据丢失风险 | 低 | 中（误转/tombstone） |
| 实现/迁移/审计面 | 小 | 大 |
| ADR 动作 | ADR-MAP-04 明确“只读透传” | ADR-MAP-04 明确“移除 + 迁移” |
| 与现有 shared `any-readonly` 骨架 | 一致 | 需新增迁移层 |

**推荐（tentative，PENDING OWNER）：A。** **（2026-12-06 Owner 已书面选择 A；B 未采用。）** 理由：现有 shared modeling 已实现
`any-readonly` 规范化和数值拒绝；A 不要求 schema/数据迁移，保留旧文档可读/可编辑，
风险与工作量最小，且与 ADR-MAP-04 “拒收或只读透传”的原文相容。B 只有在 Owner 明确
要求“v2 不保留任何 Any”时才采用。

**本推荐不是批准。** P-1 未由 Owner 在 AIRR 批准记录/ADR 附录中书面选择前，实现只做
§2.2 共同 fail-closed 核心；不得按 A 或 B 的独有行为写产品代码。

### 2.6 Owner 记录要求与关闭条件

- Owner 在 `AIRR-AG1-PARAMS` 批准记录或 ADR-MAP-04 勘误/附录中书面记录 A/B。
- 选择后，本文相应方案转为实现附件；另一方案标记“未采用”，不得两套并存。
- 关闭条件：ADR 记录 + shared/web/backend 类型门与错误码同批 + 旧 Any fixture/负例通过。
- **AIRR 批准（OD-03）不关闭 P-1；它只把 P-1 转为实施待决项。**

> **2026-12-06 更新**：Owner 已书面选择 **A**；P-1 的选择关闭，但实现关闭条件
> （ADR-MAP-04 修订/登记、shared/web/backend 类型门与错误码同批、旧 Any fixture/
> 负例通过）仍未完成，继续是 B1 实施门。P-2..P-8 未批准。

---

## 3. P-2 持久表达式形态与 v1/v2 reader

### 3.1 持久形态 [DESIGN；OD-03 已记录方向]

```ts
interface PersistedExpression {          // 语义名 ExprWithUnits；P-2-O2 PENDING；B1 前不得双写
  /** 设计意图原文；持久事实；不可静默改写 */
  text: string;
  /** 1 = legacy 纯算术；2 = v2 单位/函数/幂/%/单位后缀/三角以度 */
  parserVersion: 1 | 2;
  /** sha256(UTF8(text))；检测文本变化；必须由 writer 计算 */
  sourceHash: string;
  /** 字段期望量纲；v2 新写必填；结果必须匹配 */
  expectedDimension?: Dimension;
  /** 字段默认单位；仅字段边界解释；不强制每个字面量 */
  defaultUnit?: Unit;
}
```

- **AST 不持久化**。持久 `ast`/`astJson` 一律拒绝（当前 shared `validatePersistedExpression`
  已如此）；AST 可由 `text + parserVersion` 重算，或作为派生缓存。
- `ParamValue{kind:"expression"}` 持久 `expr` 与 `result`（`EvalResult` 派生快照）；
  `result.ok:false` 是合法持久状态，不得回退 0。
- v2 新写：`parserVersion:2`、`sourceHash` 必填、`expectedDimension` 必填（无量纲字段
  用 `{}`）、`defaultUnit` 在非无量纲字段必填（length=mm、angle=deg 可作默认）。
- v1 旧字段：可缺 `parserVersion`/`sourceHash`/`expectedDimension`/`defaultUnit`；
  reader 按字段 legacy 默认补齐（length=mm、angle=deg、number=unitless），但不改写持久文本。

### 3.2 canonical digest

```text
sourceHash  = "sha256:" + hex(SHA256(UTF8(text)))
exprDigest  = "sha256:" + hex(SHA256(canonicalJson({
                text, parserVersion, expectedDimension, defaultUnit
              })))                       // 键排序；undefined 省略；数组保序；数字有限
astDigest   = "sha256:" + hex(SHA256(canonicalJson(ast)))   // 仅缓存校验，不是事实
EvalResult.revision = sha256(canonicalJson(evalKeyComponents)) // 不含 AST
```

- `expressionDigest`（= `exprDigest`）进入 `EvalKey.expressionDigest`；
  `variableResolutionDigest`、`queryResolutionDigest` 必须分字段，不合并、不互相替代。
- AST 存在但与 text/parserVersion 重算不一致 → 丢弃 AST，按 text 重算；无法重算 →
  `invalidSnapshot`/`explicitRevisionRequired`，fail-closed。
- `EvalResult.revision` 与 key 的 revision 不一致 → `validity:"stale"`，显式重算，
  不得复用旧快照。
- canonical 规则：对象键排序、`undefined` 省略、数组保序、数字有限、无 locale/
  平台格式化、无 Map/Set/class/Date。

### 3.3 v1/v2 reader 判别

| 输入 | reader | 行为 |
|---|---|---|
| 缺 `parserVersion` | v1 | 旧纯算术；固定字段默认单位（length=mm、angle=deg） |
| `parserVersion:1` | v1 | 仅 `+ - * /`、括号、一元、`#var`；`%`/函数/单位后缀/`^` 是语法错误；不得被 v2 重新解释 |
| `parserVersion:2` | v2 | 单位/函数/幂/`%`/单位后缀/三角以度；字段边界默认单位 |
| `parserVersion>2` | 拒绝 | `PARAMS_VERSION_UNSUPPORTED`；零写 |

- v1 reader 保留 `ExpressionFailure` 逐字兼容（S5 detail/归因/引用链）；v2 错误通过适配器
  映射 code/detail，不改变 v1 文本/错误。
- v1 文本中的 `3mm` 在 v1 reader 下是语法错误（无单位后缀），不得被 v2 解释；反之，
  v2 文本不得被 v1 reader 阅读。
- 显式 v1→v2 迁移条件：字段默认单位/量纲已知、v2 可解析、结果与 v1 在容差内一致；
  否则保持 v1 只读并登记 migration warning。不得自动批量改写。

### 3.4 字段边界默认单位 [DESIGN；一个待决子项]

- 表达式内部：裸数字字面量是**无量纲**；`+/-` 要求同量纲；`width * 2` 合法。
- 整个表达式结果若为无量纲、而字段 `expectedDimension` 是 length/angle，则在**字段边界**
  按 `defaultUnit` 解释（`3 + 2` → 5mm）。
- 结果量纲与字段不符 → `dimensionMismatch`；不回退 0/默认值。
- **P-2-O1 [PENDING]**：`3mm + 2` 这类“带单位字面量 + 无量纲字面量”的写法是否
  接受、是否等价于 `3mm + 2mm`，仍需 Onshape live 证据/Owner 冻结。**未决前按
  fail-closed 拒绝**（量纲不匹配），不得让 backend/web 各自默认。

### 3.5 AST/快照分离

- 事实层：`text + parserVersion + expectedDimension + defaultUnit`（+ `sourceHash` 完整性）。
- 派生层：AST、`EvalResult` 快照、`EvalKey`、`dependsOn` 闭包。
- 快照可持久化以便冷开显示/冷重建输入，但必须带 `revision` 与 `dependsOn`；读取时
  校验 revision/依赖 digest；不匹配即 stale 重算，不得把旧快照当 current。
- 快照失败（`ok:false`）可持久化；下游消费必须检查 `ok` 与 `validity`；失败不得携带 value。

### 3.6 迁移与测试

- 旧 `*Expression?` 字符串 + 物化数值：包成 `PersistedExpression{text, parserVersion:1}`
  + `EvalResult` 快照（只读/双读）；若字段已知默认单位/量纲，登记 v2 迁移候选。
- 测试：文本/version/sourceHash/dimension/defaultUnit 往返；AST 缺失/篡改；v1 语法
  `%` 失败；v2 `sin(30)=0.5`/单位/幂/`%`；未知 parserVersion；digest golden vectors；
  `3mm+2` 负例；失败无 value、无 0 回退。

### 3.7 P-2 待决子项

| ID | 项 | 未决时行为 |
|---|---|---|
| P-2-O1 | `3mm+2` 字段边界规则 | 拒绝（`dimensionMismatch`），不自动补单位 |
| P-2-O2 | 契约名 `ExprWithUnits` vs 现有 `PersistedExpression` | 本文 `PersistedExpression` 是当前 shared 名，`ExprWithUnits` 仅为语义别名；实现 PR 选一个 canonical 名（推荐 `PersistedExpression`，避免与现有 shared 冲突）；B1 前不得双写/双类型；别名/迁移策略同 PR；本文不冻结 |
| P-2-O3 | `sourceHash`/`expectedDimension`/`defaultUnit` 是否在 v2 新写强制必填 | 本文建议必填；冻结前按校验器默认 fail-closed |
| P-2-O4 | v1→v2 迁移容差数值 | 未批准前只做逐字段显式迁移，不做批量自动迁移 |

> OD-03 §4.6 已记录“采用持久文本 + parserVersion/sourceHash/defaultUnit/
> expectedDimension，AST 派生”的方向；这是方向记录，不是本文 schema 已批准或冻结。

---

## 4. P-3 变量 history 位置与旧整表迁移

### 4.1 目标语义

- 变量与查询变量是 ordered history 中的行（`HistoryRow.rowKind ∈ {variable, queryVariable}`），
  不是 `Feature` 元素；行身份是 `rowId`，不是位置/数组下标/显示行号。
- `historyPosition` 是**语义位置**：决定可见性、依赖闭包、dirty 计算与 cache key。
- 旧 `LubanCAD.PartStudioVariables` 整表元素降为 legacy 容器/只读适配；v2 用
  `VariableTable` 容器 + `VariableRow` 行（BIS 设计 §2.5）。

### 4.2 推荐模型 P-3-A：统一、唯一、正整数位置 [DESIGN]

- 每个 workspace 一个单调 `historyPosition` 分配器；每个历史行（feature/variable/
  queryVariable/plane/sketch/...）位置唯一、≥1、永不复用（tombstone 保留位置）。
- 可见性：`row.historyPosition <= owner.historyPosition`；引用绝不搜索 future。
  （`<=` 使变量可被同一位置或之后的消费者看到；具体同位置语义见 §4.3。）
- 重排：改变位置、不改 `rowId`/`FeatureInstanceId`；一次事务内重写受影响位置；
  依赖该变量的下游表达式在 preflight 重新解析；若某下游变为不可见 → 零写拒绝，
  不静默失效。
- 删除：行 tombstone 保留位置/rowId；后续分配继续递增，不复用位置。
- 位置分配只在 MS；web 只提交 `localKey`/显式位置意图，不生成真实位置。

**为什么推荐**：与 shared `history-contract` 现有“unique positive historyPosition”校验一致；
实现/缓存/undo 语义最简单；不需要“位置组”新概念。

### 4.3 备选 P-3-B：同位置组（harness 语义）

- 允许多行共享同一 `positionGroup`，组内行互相可见；组内 cycle 用确定性顺序检测。
- 需扩展 `HistoryRow`/`historyPosition` 校验（当前 shared `parseHistoryRows` 拒绝重复
  position），并新增组分配/重排/迁移规则；cache key 需包含 group id/序。
- 适合精确复现 harness 的“同位置互相可见”；代价是契约/迁移/undo 复杂度更高。
- **P-3-O1 [PENDING]**：Owner/WP-06B 必须在 P-3-A 与 P-3-B 中选择“同位置可见性”语义；
  未冻结前禁止两套语义并存。本文推荐 P-3-A（唯一位置）；若要求 harness 同位置语义，
  采用 P-3-B 并同批修订 shared 契约与 freeze 清单。

### 4.4 旧整表迁移唯一规则与失败流程 [DESIGN]

**证据优先级**

1. OpLog/命令历史中的行创建/重排事件（可验证 provenance + 无破坏性编辑）→ 可唯一推定
   每行位置。
2. 旧 `VariableDto` 表顺序仅在**同一批创建且无重排证据**时可作为组内顺序；**不能**
   单独证明其与 feature 的交错位置。
3. 无 OpLog/无重排证据 → **`legacy-unresolved`**，不得用“当前表顺序 + 放在最前/最后”
   猜测。

**迁移流程**

```text
dryRun:
  scan legacy variables
  for each row: evidence = oplogOrder | tableOrderOnly | none
  if all rows uniquely positioned -> report pass + proposed positions
  else -> report fail per row, no apply

apply (only if dry-run pass):
  preflight: validate names, expressions, cycles, visibility, dependent features
  begin maintenance txn (not user undo):
    allocate/verify history positions; write VariableRow rows
    write LegacyNameMapping/migration receipt (migrationId, evidenceHash)
    mark legacy table read-only / retain as legacy snapshot
    set scope/row paramsVersion=2 and document envelope (same txn)
  recheck; commit
  on any failure -> zero write; legacy table remains read-only
```

- 部分迁移不允许：要么整表唯一映射成功，要么保持 legacy 只读。
- 迁移报告逐行给 NAMING 规范枚举 `unique/ambiguous/missing/unsupported` 与原因
  （UI 可显示 mapped/unresolved 文案）；不删除旧表，不自动改表达式。
- 迁移幂等：同一 `migrationId` 重复执行复用映射，不重复分配位置。
- 旧表若无 OpLog 且 Owner 未批准“整体 pin”规则：**只能只读**，等待用户显式重锚
  （人工确认每个变量的位置/组）。不得静默假设“所有变量都在最前”。

**回滚**：迁移一旦写 v2 行，回滚只能停止新写并保留只读；不得声称无损退回整表。
需要冻结前备份/checkpoint 与测试过的 down-migration（若有）。

### 4.5 测试

- 唯一位置/不复用/tombstone 保留；reorder 改位置不改 rowId；可见性 `<= cutoff`；
  同位置语义按 Owner 选择；变量循环/重复名/未知引用确定性报错。
- 旧表：有 OpLog 唯一映射成功；无 OpLog → `legacy-unresolved` 且零写；部分歧义 →
  整表不迁移；迁移报告/幂等/回滚。
- 重排导致下游不可见 → preflight 零写；删除被引用变量 → 依赖 fail-closed。
- 缓存 key 对位置敏感：同一表达式在不同位置解析到不同行 → 不同 key。

---

## 5. P-4 双层 `paramsVersion`

### 5.1 两层定义 [DESIGN；OD-03 记录采用双层信封]

| 层 | 名称 | 落点 | 值域 | 作用 |
|---|---|---|---|---|
| L1 文档级 | `documentParamsVersion`（与 `DocumentVersionEnvelope.contractVersion`/`minWriterContractVersion` 同事务维护） | 文档 identity/version envelope | 1/2；未知高 fail-closed | 写者/读者门；决定文档是否已含 v2 对象；防旧 writer strip |
| L2 对象级 | `objectParamsVersion` | `Feature`/`Sketch`/`VariableRow`/`ParamsEnvelope`/`SketchDesign` 行 | 1/2；未知高 fail-closed | 选择该对象的 reader/writer；允许文档内 v1/v2 对象共存 |

- **不得把两层合并成一个字段**：L1 是文档契约代际，L2 是对象形态；PARAMS 与 SKETCH
  共用同一信封（CH-CC1-01），不得各造一套。
- `VariableTable.schemaVersion` **不是** L1/L2：它只是变量表容器的布局版本（值 1），
  不选择参数 reader/writer、不决定文档是否含 v2 对象；schema review 建议改名
  `tableSchemaVersion`，不得形成第三套 `schemaVersion` 语义。
- 现有 shared `VersionEnvelope`（contractVersion/minWriter/minReader）与
  `ObjectVersionEnvelope`（objectKind/objectId/paramsVersion/definitionVersion）是
  落地基础；`ObjectVersionEnvelope.objectKind` 当前仅 feature/sketch，P-4 实现需
  additive 覆盖 `variableRow`（P-4-O1）。
- `ParamsEnvelope.paramsVersion` 固定为 2，仅 v2 feature 有 envelope；v1 feature
  仍读 legacy inline params，没有 envelope。

### 5.2 写者门/读者门

```text
write:
  authorize -> idempotency -> planWrite(document, workspace, targets, writerCaps)
  planWrite returns required max(contract/params/definition) + nextDocument/nextWorkspace
  begin txn
    write objects (v1 or v2 per target)
    write envelope versions (same txn)
    recheck token/planDigest/lease
  commit

read:
  checkCanRead(document, workspace, targets, readerCaps)
  for each object: L2 version selects v1/v2 reader
  unknown high L1/L2 -> structured unsupported; do not guess/downgrade
```

- 首次 v2 写：同一事务把 L1 升到 2、`minWriterContractVersion` 升到 2；只增不减。
- 旧 backend 无写者门：不得服务 v2 文档（部署/回滚检查）；旧 client + 新 backend：
  v2 写拒绝、读只读/拒绝；新 client + 旧 backend：握手失败，不打开写会话。
- 未知键：参数信封 top-level `passthrough`；QuerySpec/SelectionSpec/字段语义子树
  `reject`；`shared strict:false` 与 zod strip 不得作为兼容依据（X-11 必须关闭或书面续期）。

### 5.3 cache/eval key 组成（分离、无冗余）

```ts
interface EvalKey {
  revision: { changesetId: string; journalSeq?: number; sessionId?: string; branchId?: string };
  documentParamsVersion: 1 | 2;       // L1
  objectParamsVersion: 1 | 2;         // L2（feature/sketch/variable row）
  definitionVersion: number;
  historyPosition: number;            // 变量可见性作用域
  configDigest: string;
  expressionDigest: string;
  variableResolutionDigest: string;
  queryResolutionDigest: string;
  featureInstanceId?: string;
  outputPort?: string;
  modelingToleranceDigest?: string;
  solverLengthTolerance?: ConvergenceTolerance;
  solverAngleTolerance?: ConvergenceTolerance;
  kernelTolerance?: ConvergenceTolerance;
  kernel: { id: string; version: string; seed?: string };
  solver: { id: string; version: string; seed?: string };
}
```

- L1 与 L2 都进 key；只有 L1 不足以区分同文档内 v1/v2 对象。
- 无未限定 `tolerance`、无单一大 `paramsHash` 替代上述分字段 digest。
- canonical JSON + SHA-256；不含全量变量表，只含依赖闭包/digest。
- 任一组件变化 → 新 key；不得跨 config/revision/version 复用。

### 5.4 迁移与混合版本

- 旧文档无 envelope → 视为 L1=1、L2=1；读路径不初始化/不写。
- 首次 v2 写显式升级（lazy），只迁移被触碰对象及依赖闭包；不批量改写整个旧文档。
- restore：跨 schema/version 拒绝或生成 current head；不得产生 legacy head；pin 精确。
- 回滚：关闭 v2 写；旧 reader 保留；v2 对象只读；不删除 schema/记录；不 downgrade。

### 5.5 测试

- 六种 old/new client×backend 组合（CH-CC1-04）：允许时 v2 字段完整；拒绝时零写。
- 未知高 L1/L2、L1<max(L2)、L2>L1 等损坏组合 → fail-closed。
- `VariableTable.schemaVersion` 仅表容器布局：不得进入 L1/L2 写者门或 cache key 的
  `paramsVersion` 字段；误用为文档/对象版本即 fail-closed。
- 首次 v2 写信封/对象同事务原子；失败零写；旧 writer 不 strip。
- cache key：L1/L2/definition/expression/variable/query/tolerance 变化各自换 key。

### 5.6 P-4 待决子项

| ID | 项 | 未决时行为 |
|---|---|---|
| P-4-O1 | `ObjectVersionEnvelope.objectKind` 增加 `variableRow`/其他对象 | 未扩展前变量行按行内校验 + L1 门；不得把变量行塞进 feature/sketch kind |
| P-4-O2 | 文档级字段名/位置：`documentParamsVersion` vs `contractVersion` | 以 shared `VersionEnvelope` 为准；不新增第三套字段 |
| P-4-O3 | 信封初始化时点（文档创建/首次 v2 写） | 读路径不得初始化；首次写显式升级 |

### 5.7 BIS/EC 字段关系与索引（引用 BIS-DESIGN §2.5/§4.6 为唯一 schema 源）

> **B0-FIX P1-5**：本节不另造第二套 schema；`AG1-BIS-SCHEMA-BACKEND-DESIGN`
> §2.5/§4.6 是 PARAMS 持久字段/关系/版本门的唯一 schema 级来源。下表把本文
> P-2/P-3/P-4/P-5 的设计映射到该来源，作为 schema review 检查清单；冲突时以
> BIS-DESIGN 及 Owner 批准的 schema ADR 为准。

| BIS 记录/关系 | 关键字段 | 关系/基数 | 唯一性/索引 | 与本文的映射 |
|---|---|---|---|---|
| `VariableTable` | `workspaceId`, `schemaVersion`(int；仅表容器布局版本，建议改名 `tableSchemaVersion`), `createdAt`, `updatedAt` | 现有 workspace DefinitionModel 容器；由 `VariableTableOwnsRows`（`ElementOwnsChildElements`）拥有行 | 1/workspace（逻辑；最终 CodeSpec/scope 由私有 schema ADR 定） | P-3 行容器；不是旧整表事实；不是 P-4 L1 `documentParamsVersion` 或行级 `paramsVersion` |
| `VariableRow` | `rowId`, `name`, `variableKind`(`variable/queryVariable`), `type`, `historyPosition`(int), `paramsVersion`(int), `expressionJson?`, `queryJson?`, `provenanceJson?`, `tombstoneState` | `VariableTable` → `VariableRow` 1→0..* | CodeSpec `LubanCAD.VariableRow` scope=`ParentElement(VariableTable)` value=`rowId` ⇒ **`(table,rowId)` 唯一**；`(workspaceId,historyPosition)` 逻辑唯一（跨所有 history 行，含 feature/variable/queryVariable/plane/sketch），应用层保证，位置不复用 | P-3/P-4；`historyPosition` 是可见性/依赖/缓存键，不是身份 |
| `ParamsEnvelope` | `paramsVersion`(2), `paramsJson`, `paramsDigest`, `unknownKeyPolicy`, `updatedAt`, `updatedBy?`, `lastOperationId?` | `Feature` 的 `ElementUniqueAspect`；1 feature → 至多 1 envelope | **`(feature, paramsVersion)` 唯一性 = 每 feature 至多一个 v2 envelope**；`paramsVersion=2` 固定；v1 inline params 与 envelope 不得同时作为事实 | P-2/P-4；`paramsJson` 内含 `ParamValue`/`Tolerance` |
| `SketchDesign` | `paramsVersion`(2), `sketchRevision`, `designHash`, `definitionJson`, `unitSystemJson`, `planeJson` | `Sketch` 的 `ElementUniqueAspect`；1 sketch → 至多 1 design | 每 sketch 一个 v2 design aspect；`(sketchId,sketchRevision)` 由 `designHash` 校验 | P-2/P-5；草图 Tolerance 随 `definitionJson` |
| `Tolerance` | 无独立 EC 类；作为 shared 唯一 DTO 嵌入 `ParamsEnvelope.paramsJson` / `SketchDesign.definitionJson` | 无独立元素/关系 | 不建独立索引；`modelingToleranceDigest` 是派生 cache/audit 键，不是第二事实；`precision` 为 `0..6` 或 `"workspace"` | P-5；不进入 solver/kernel 容差 |
| 版本门 `DocumentVersionEnvelope` | `contractVersion`, `minWriterContractVersion`, `minReaderContractVersion` | `DocumentIdentity` 的 `ElementUniqueAspect`；1/文档 | L1 文档级；首次 v2 写同事务提升 `minWriterContractVersion`，只增不减 | P-4；不得在 VariableRow/ParamsEnvelope 另设文档级版本 |

**硬规则**

- `(table,rowId)`、`(feature,paramsVersion)` 的唯一性必须在 schema/CodeSpec 或写事务
  内显式保证；不得只靠前端/数组下标。`historyPosition` 的唯一性是 workspace 级
  语义约束（含 tombstone 保留位置），不是 ECDb 单表唯一索引。
- `VariableRow` 是 history 行，不是 `Feature` 子类；不得把变量行塞进 feature 扫描/
  FeatureInstanceId 身份。查询变量 `queryJson` 存 `QuerySpecV2`，不展开静态集合。
- `ParamsEnvelope`/`SketchDesign` 是 `ElementUniqueAspect`；写入必须用对应
  `ElementOwnsUniqueAspect` 关系（schema review 确认关系名），不得用 multi-aspect
  承载 v2 事实。
- `Tolerance` 不建第二套 EC 表；若未来需要按 Tolerance 查询/审计，只允许从
  canonical JSON 投影派生索引，且必须可重建、不得成为事实源。
- 旧整表 `PartStudioVariables` 降为 legacy 只读容器；其行不得与 `VariableRow`
  双写；迁移报告 resolution 统一引用 NAMING `unique/ambiguous/missing/unsupported`。

---

## 6. P-5 Tolerance 矩阵与 `precision:"workspace"`

### 6.1 11 类型条件矩阵（沿用 shared `validateTolerance` 严格解释）

| type | 必填 | 禁止 | 其他 |
|---|---|---|---|
| `default`/`none`/`basic`/`min`/`max` | `precision` | 数值/class 字段 | 无默认数值 |
| `symmetrical` | `precision` + `deviation: Quantity` | `upper`/`lower` | deviation 可显式 0 |
| `deviation` | `precision` + `upper` + `lower` (Quantity) | `deviation` | 不强制排序 |
| `limits` | `precision` + `upper` + `lower` (Quantity) | `deviation` | `lower <= upper` |
| `fit` | `precision` + `standard`(ANSI/ISO) + `fitType` | `deviation`/`upper`/`lower` | `userDefined` 需 hole 或 shaft；其他 fitType 需 hole+shaft |
| `fitWithTolerance` | 上述 + 数值（`deviation` 或 `upper`+`lower`） | — | class 条件同 fit |
| `fitToleranceOnly` | 上述 + 数值（`deviation` 或 `upper`+`lower`） | `holeClass`/`shaftClass` | 只带公差，不带 class |

- `deviation/upper/lower` 必须是 length/angle `Quantity`，不是裸 number；缺字段不得默认 0。
- `precision` 只允许整数 0..6 或 `"workspace"`；其他值 `invalidTolerance`。
- 未知 `type`/字段 → 拒绝；不得“全可选 + 运行时猜”。

### 6.2 10 个尺寸子族的适用性（CH-S3-04；下含 minimumDistance 的单线退化行）

| 尺寸子族 | 量纲类 | Tolerance 适用 | 规则 |
|---|---|---|---|
| horizontal | length | 是 | 线性公差 |
| vertical | length | 是 | 线性公差 |
| minimumDistance（两实体） | length | 是 | 线性公差 |
| minimumDistance 的“单线距离”退化 | length | **否** | `toleranceNotApplicable` |
| angle | angle | 是 | 角度公差 |
| diameter | length | 是 | 线性公差 |
| radius | length | 是 | 线性公差 |
| arcLength | length | **否** | `toleranceNotApplicable` |
| splinePoint | length | 是 | 点距线性公差 |
| sketchToPlane | length | 是 | 线性公差 |
| centerline | length | 是 | 线性公差 |

- 线性子族只接受 length `Quantity`；角度子族只接受 angle；量纲不符 →
  `toleranceSemanticsMismatch`/`invalidTolerance`。
- 未知 dimensionKind → `unsupportedDimensionKind`；不适用项拒收，不得“接受但不使用”。
- **P-5-O1 [PENDING]**：“单线距离”的精确定义（单实体/无第二对象 vs Onshape 规格）
  仍需 Owner/规格冻结；本文按 CH-S3-04 的“单实体/无第二对象”操作性定义实现 fail-closed。
- drawing/PMI 只共享 DTO，不在 AG1 实现适用性扩展；后续子族由 ADR/规格另定。

### 6.3 `precision:"workspace"` 持久位置 [DESIGN]

- 作为该尺寸 `Tolerance.precision` 的**字面值**持久（`"workspace"`），不展开为数值。
- 显示时由 workspace 设置解析（precision 0..6）；AG1 不建立全局 side table，不把
  workspace precision 写入 Tolerance 之外的旁路缓存。
- 不进入 solver/kernel/cache 的数值容差分量；`modelingToleranceDigest` 只来自合法
  `Tolerance`（含 `"workspace"` 字面值），与 `solverLengthTolerance`/`solverAngleTolerance`/
  `kernelTolerance` 分字段、互相拒绝。
- **P-5-O2 [PENDING]**：workspace precision 的设置来源/契约（文档级设置、workspace
  设置元素、默认值）由 Owner/CCB 冻结；未决前只持久字面值并按默认 0..6 显示规则处理，
  不新增设置写路径。

### 6.4 与 solver/kernel 容差分离（硬规则）

- `Tolerance` 是建模/标注元数据；不得作为 solver/kernel 输入。
- `modelingToleranceDigest`、`solverLengthTolerance`、`solverAngleTolerance`、
  `kernelTolerance` 分字段；`modelingToleranceInSolver`/`solverToleranceInModeling` 拒绝互喂。
- fit/deviation/limits 不得被当几何求解输入；cache key 不得出现未限定 `tolerance`。

### 6.5 迁移/测试

- 旧无公差 = `type:"default"` 或 absent（由字段规范定）；不伪造 fit/deviation。
- 测试：11 类型往返；缺 discriminator/字段；裸 number；量纲不符；limits 排序；
  fit class 条件；单线距离/弧长拒收；`precision:"workspace"` 持久/显示；
  Tolerance 喂 solver/kernel 拒绝；cache 分量分离。

---

## 7. P-6 `@itwin/core-quantity` 依赖位置

### 7.1 现状

- `luban-cad/apps/web/package.json` link `@itwin/core-quantity`（当前 `src` 未 import）。
- `luban-cad/packages/shared` 依赖只有 `@itwin/core-common`（link）；无 core-quantity。
- shared `params.ts` 自带封闭单位表（unitless/mm/cm/m/um/km/in/ft/yd/deg/rad，别名
  degree/radian），纯函数换算；无 `UnitRegistry`/`Formatter` 接口。
- backend（私有）通过 link 消费 shared；加 shared 依赖会传导到 backend 的依赖解析。

### 7.2 选项

| 选项 | 做法 | 优点 | 缺点/风险 |
|---|---|---|---|
| **Q-A shared 直接依赖** | shared link `@itwin/core-quantity`，包装 `BasicUnitsProvider`/`Quantity`/`Formatter` | 单一 BIS Units 来源；显示/解析标签复用 | shared 不再是纯契约，需要 provider 初始化/async；build 顺序 shared→editor→viewer→web；backend link 图变化；lockfile link 计数变化；测试环境需 quantity |
| **Q-B 两端各自适配** | web 用 core-quantity；backend 用 shared 封闭表；无 shared 依赖 | 零 shared 依赖；不改构建顺序 | 两套单位标签/格式化；语义漂移风险；需 conformance corpus |
| **Q-C 中性适配器接口（推荐）** | shared 保持纯封闭单位表 + 新增 display/parse 适配器接口；web 注入 core-quantity 适配器；backend 用 shared 默认；conformance 语料校验封闭集 | shared 纯契约；无 lockfile/link 变更；显示仍可用 BIS Units；漂移可测 | 需要新增接口/适配器（additive contract）；新增单位需双端更新 + conformance；`FormatterSpec` 行为需测试 |

### 7.3 推荐（tentative，PENDING OWNER/CCB）：Q-C

- shared 只承诺**语义单位表 + 换算因子**（当前封闭集）；显示格式/解析标签由 host 适配器
  注入；web 用 `@itwin/core-quantity`（已有 link），backend 用 shared 默认适配器。
- 新增/扩展单位必须同时更新 shared 表与 host 适配器，并跑 conformance golden corpus
  （同一单位/换算因子/显示标签在两端一致；未知单位两端都 fail-closed）。
- 不在 B0 修改任何 package.json/lockfile；若 Owner 选 Q-A，实现 PR 必须显式登记依赖、
  运行 `corepack pnpm@10 install --no-frozen-lockfile`、核对 `link:` 计数、按
  shared → editor → viewer → web 重建，并同 PR 更新冻结矩阵/构建说明。

### 7.4 测试

- 单位换算/别名/规范符号/显示精度与 core-quantity 对拍（封闭集）。
- 未知单位、空单位、量纲不符 → fail-closed（两端一致）。
- 构建顺序/产物：shared `dist` 被 editor/viewer/web/backend 正确消费；无陈旧 dist。
- 若 Q-A：lockfile `link:` 计数不变（除新增 core-quantity）；peer 版本满足；MIT 许可登记。

---

## 8. P-8 `propagation` 字段元数据

### 8.1 现状与缺口

- ADR-MAP-04 §2.1 的字段元数据清单包含 `propagation`；但 shared `FieldSpec` 当前没有
  `propagation` 字段（只有 name/label/inputKind/valueKind/unit/dimension/defaultUnit/
  min/max/ordered/conditional/mutex/tolerance）。
- `query.ts` 的 `SelectionSpec` 已有 `propagation?: PropagationRule[]`（10 种 operator：
  protrusion/pocket/hole/fillet/bounded/tangent/loop/equal/parallel/pattern），是查询/选择
  执行语义的单一来源。
- P-8 不是“新增第二套传播代数”，而是把字段元数据与同一 Query 契约对齐。

### 8.2 推荐形状/位置 [DESIGN]

```ts
// 方案 F-A（推荐）：FieldSpec additive
interface FieldSpec {
  // ...现有字段...
  /**
   * 仅 selection/query/array-of-selection 字段：声明允许/要求的传播规则。
   * 与 SelectionSpec.propagation 使用同一 PropagationRule 代数；字段层不执行、不展开。
   * 必须显式（可为 []），不得用 undefined 表示“运行时猜”。
   */
  propagation?: readonly PropagationRule[];
}
```

- **位置**：`PropagationRule` 应放在中性模块（如 `modeling/selection-propagation.ts`），
  由 `query.ts` 与 `params.ts` 共同 import，避免 params→query 的单向/循环依赖；
  这会改变 modeling freeze 的 re-export 图，属于实现 PR 的契约变更。
- **方案 F-B（不推荐）**：在 FieldSpec 复制一个 `none|tangent|feature|pattern` 简化枚举；
  与 QuerySpec 规则漂移，且无法表达 loop/equal/parallel 等。
- **必填性**：v2 manifest 生成 FieldSpec 时，selection/query 字段必须显式给出
  `propagation`（空数组表示不传播）；非选择字段禁止出现。legacy v1 表单可缺省，按 `[]`
  只读解释（不得写回 manifest）。
- **语义**：propagation 是**选择/查询执行规则**，不是字段默认值/几何事实；UI 可显示
  但不展开；实际执行由 QueryEngine/AG3 按 QuerySpec 完成；持久选择只存 seed + rule，
  不存展开后的静态集合。
- **digest**：propagation 进入 `SelectionSpec`/`queryHash`；不单独进入 `paramsDigest`
  作为设计事实；字段元数据变化（允许规则）进入 definition digest/cache key。

### 8.3 校验/测试

- FieldSpec：未知 operator/rule/字段 → 拒绝；`propagation` 出现在非选择字段 → 拒绝；
  selection/query 字段缺省 → 按 manifest 规则拒绝（legacy 例外）。
- 不展开：持久 params 中不得出现由 propagation 展开的 refs 数组；展开结果只可作
  派生缓存并带 queryHash/digest。
- 查询/选择：propagation 改变 → queryHash 变、binding 重算；未知/不支持 → fail-closed。
- 与 ADR-MAP-06/Q-2 的 nodeId/digest 规则一致；AG1 只做契约，不实现 QueryEngine。

### 8.4 待决

| ID | 项 | 未决时行为 |
|---|---|---|
| P-8-O1 | `PropagationRule` 中性模块位置/命名 | 未定前不新增 FieldSpec 字段；字段元数据保持现状 |
| P-8-O2 | selection/query 字段是否强制显式 `propagation` | 本文建议强制；冻结前 legacy 按 `[]` 只读 |
| P-8-O3 | `propagation` 是否进入 definition digest/字段 schema 版本 | 未定前只进 queryHash；不宣称已冻结 |

---

## 9. 字段级 schema / 缓存 key / eval 快照分离

### 9.1 字段级 schema

| 层 | 形态 | 事实/派生 | 说明 |
|---|---|---|---|
| FeatureDefinition | `paramsSchemaId`/`paramsSchemaVersion`/`inputSpecsJson`/`definitionDigest` | 事实（注册表） | 单一 manifest 来源；v2 字段 spec 由它生成 |
| FieldSpec | name/inputKind/valueKind/unit/dimension/defaultUnit/min/max/ordered/conditional/mutex/tolerance/propagation | 事实（元数据） | 校验顺序见下；v2 数值字段必须有单位/量纲 |
| FormModel | `fields`/`formVersion`/`paramsVersion`/`defaultsEvidence` | 事实（UI 契约） | v1 `FeatureFormField` 保留 |
| ParamsEnvelope v2 | `paramsVersion:2` + `params` (field→ParamValue) + `paramsDigest` + `unknownKeyPolicy` | 事实 | `params` canonical JSON；top-level unknown passthrough；semantic-strict 子树拒绝 |
| ParamValue | number/expression/quantity/boolean/enum/string/reference/query/array/tolerance | 事实（意图） | Any 不是 kind；legacy Any 单独处理 |
| EvalResult | ok/value 或 ok:false/error + validity/dependsOn/revision | 派生（快照） | 失败可持久化；无 value/无 0 |

**字段校验顺序（任一步失败 → 零写）**：unknown key → discriminator → conditional/mutex →
type/unit/dimension → expression → field-boundary unit → domain (>0/min/max/ordered) →
materialized recheck → tolerance applicability → version gate。

**unknown key/strip**：v2 `params` top-level passthrough；QuerySpec/SelectionSpec/字段
语义子树 strict；不得依赖 `shared strict:false` 或 zod strip；X-11 未关闭/续期前，
raw params 在 zod 前做 unknown-key 断言。

**结构键**：v2 结构键（targetBody/port/sketch/axis/face refs）不可通过 `updateParams`
翻转（沿用现有语义）；参数写入不改变结构输出身份。

### 9.2 缓存 key（分字段，无合并）

- key 组成见 §5.3；另加：
  - `expressionDigest`（文本+parserVersion+dimension+defaultUnit）；
  - `variableResolutionDigest`（可见行/依赖闭包/名称解析，不含全表）；
  - `queryResolutionDigest`（queryHash + bindings/diagnostics canonical）；
  - `modelingToleranceDigest` 与三个 convergence tolerance 分字段；
  - `definitionVersion`、`documentParamsVersion`、`objectParamsVersion`、`historyPosition`、
    `configDigest`、kernel/solver id/version/seed。
- canonical JSON + SHA-256；不含 AST/ECInstanceId/时间/随机数；跨 JS 引擎稳定。
- 任一组件变化 → 新 key；per-key eviction/GC 沿用现有缓存；不得跨 config/revision/version 复用。
- `EvalResult.revision` 必须与 key 的 revision 一致；否则 `stale`，显式重算。

### 9.3 eval 快照生命周期

| 状态 | 含义 | 可持久化 | 下游消费 |
|---|---|---|---|
| `valid` | 与当前 revision/依赖 digest 一致 | 是（派生） | 可，但仍需看 `ok` |
| `invalid` | 求值失败（语法/量纲/未知变量等） | 是（合法持久状态） | 禁止；无 value |
| `stale` | revision/依赖/变量解析已变 | 是（仅诊断/显示） | 禁止；必须重算 |

- 快照不是设计事实；不得覆盖 `text`/`parserVersion`/`expectedDimension`。
- 读取时校验 `revision`/`dependsOn`/`sourceHash`；不匹配 → stale 重算或 fail-closed。
- `ok:false` 不得携带 value；`numericValueOrNull` 返回 null，绝不 0。
- last-healthy 只可作显示投影；不得作为 current 输出、BOM/导出/特征/AI 输入。
- 禁止静默重写快照（`snapshotRewrite`）；需要显式 revision/迁移。

### 9.4 旧纯算术 reader 兼容（硬规则）

1. 缺 `parserVersion` → v1 reader；v1 只支持 `+ - * /`、括号、一元、`#var`、固定 mm/度。
2. v1 reader 与现有 `expression-evaluator.ts` 逐字兼容（错误 code/message/detail；
   不得改断言放水）。
3. v1 文本不得交给 v2 parser；v1 的 `%` 是语法错误，不是取模。
4. 旧 `*Expression?` + 物化数值只读/双读；不自动改写；显式迁移才写 v2。
5. v2 reader 只读 `parserVersion:2`；未知高版本 fail-closed。
6. 旧变量表/旧 Any 不因 v2 reader 出现而改变只读语义。

---

## 10. 迁移 / dual-read / 回滚

### 10.1 数据类别与旧 fixture

| 类别 | 旧形态 | dual-read | 迁移 | 失败 |
|---|---|---|---|---|
| 裸 number 字段 | number（length/angle） | 按字段默认单位只读解释 | 首次 v2 写时包成 `Quantity`/`ParamValue` | 单位/量纲不明 → `legacyUnresolved` |
| 纯算术表达式 | `*Expression?` + 物化 number | v1 reader 原样求值 | 显式 v1→v2，条件见 §3.3 | 不可解析/结果不一致 → 保持 v1 只读 |
| 整表变量 | `PartStudioVariables` JSON | 只读表 | 唯一位置映射（§4.4） | 无证据/歧义 → `legacy-unresolved` |
| Any | `type:"any"` | 只读/透传（A）或迁移（B）；A 下 BIS `tombstoneState="active"`、投影 `legacyReadOnly` | P-1 选择后定 | 未选前永不数值 |
| 无公差尺寸 | 无 `Tolerance` | 视为 `default` 或 absent | 不伪造 fit | 字段规范不明 → 拒绝写入 |
| v2 envelope | `paramsVersion:2` | v2 reader | 不回写 v1 | 未知高版本 → fail-closed |
| 旧 feature/params | feature 无 instance/row | legacy 适配 | 显式迁移/映射 | 无唯一映射 → unresolved |
| 损坏/未知高版本 | 缺字段/高版本 | 只读/拒绝 | 不猜/不降级 | 结构化 fail-closed |

### 10.2 dual-read 状态机

```text
legacyReadOnly（读取/求值投影，不是 BIS tombstoneState）
   │ 显式 migration / 首次 v2 写入该 scope
   ▼
migrating ──resolution=unique──► current(v2)
   │
   ├──ambiguous/missing──► legacyUnresolved（只读；要求人工重锚/重选）
   └──unsupported/未知高版本──► unsupported（fail-closed）
```

- 上图的 `legacyReadOnly`/`legacyUnresolved` 是 dual-read 运行时/读取状态；BIS
  `VariableRow.tombstoneState` 只有 `active/tombstoned/legacyUnresolved`。
  Any 行按 A 方案保持 `active` 并以读取投影 `legacyReadOnly` 表达；迁移 resolution
  只使用 `unique/ambiguous/missing/unsupported`（NAMING §2.3.1）。

- 读路径永不自动迁移、不分配 ID/位置、不 rebuild、不写 ledger/envelope。
- 写路径首次 v2 写 lazy 迁移**被触碰对象及其依赖闭包**；不批量改写整个旧文档。
- 迁移 `resolution` 统一引用 NAMING `LegacyNameMapping.resolution`
  （`unique/ambiguous/missing/unsupported`）；只有 `unique` 迁移。`legacyReadOnly`
  是 Any 行/旧值的读取投影，不是迁移 resolution 或 `tombstoneState` 枚举。
- 唯一映射才迁移；否则 `legacy-unresolved` + 人工重锚；不得 area/index/表顺序猜测。
- 迁移写 `LegacyNameMapping`/migration report（源快照 hash/revision/extractorVersion/
  resolution/evidenceHash/migrationId）；同 `migrationId` 幂等。
- 旧文档可长期只读；不因打开/读取触发迁移。

### 10.3 回滚

| 动作 | 语义 |
|---|---|
| 关闭 v2 写 | flag `paramsV2`/`variablesV2`/`toleranceV2` 默认 off；服务端 + 文档版本双重校验；不得仅靠前端 flag |
| 旧 reader | v1 reader 保留；旧整表/旧表达式/旧字段可读 |
| 已写 v2 | 只读；不删除 schema/记录；不 downgrade |
| 迁移回滚 | 停止新写；保留只读；变量表迁移不得声称无损退回整表；需要备份/checkpoint 与测试过的 down-migration（若有） |
| 部署回滚 | 旧 build 不得服务 v2 文档；发布/回滚检查必须验证写者门；restore 跨版本拒绝或生成 current head |
| 表达式/单位迁移 | 保留原文与物化值；关闭 v2 后停止新写；不回退 schema |

### 10.4 mixed-version writer gate

| 写者 \ 文档 | v1 文档 | v2 文档 |
|---|---|---|
| 旧 backend（无门） | 读/写 v1（现状） | 不支持；不得部署/回滚服务 |
| 旧 backend（backport 门） | 读/写 v1；不自动升级 | 只读/拒绝；`writer-too-old` |
| 新 backend + 旧 client | 读/写 v1；旧 client 不能创建 v2 | 旧 client 写拒绝；读只读/拒绝；不得 strip |
| 新 backend + 新 client | 读；首次 v2 写显式升级并设 `minWriterContractVersion` | 读/写 v2；unknown key passthrough |
| 新 client + 旧 backend | 读/写 v1；握手禁止 v2 写 | 握手失败；不打开写会话 |

- 旧 writer 不得通过 zod strip 成功保存但丢字段；服务端下限排除无写者门的旧 build。
- X-11 `strict:false` 必须关闭或书面续期；不得作为兼容依据。

### 10.5 失败原子性

- preview/commit 共用 validate→plan；preview 零写；commit 同 `planDigest`/base；stale 拒绝。
- 任一字段/表达式/单位/公差/版本校验失败 → 整批零变更；不得半写。
- 迁移失败零写；旧表保持只读；报告可回放。
- 组失败逆序补偿；补偿失败进入 fault/恢复，不得声称“失败且无变更”。
- 读 API 不得隐式初始化/迁移/rebuild/写；懒初始化必须与用户写事务分离并审计。

---

## 11. 测试计划（全部 Not run；本文不宣称通过）

### 11.1 证据等级

- **U** 单元/契约；**S** StandaloneDb 集成；**E** 真栈 e2e；**F** 负例/故障注入。
- 触碰 iModel/RPC/schema/事务的改动必须有 **S+E**；禁止 jsdom-only 宣称完成。
- harness/共享参考运行时 PASS 不是产品证据；fixture 不得篡改 expectedOutcome 放水。

### 11.2 Unit

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| PAR-B0-U-01 | Any 共同核心：数值表达式/字段/solver 引用 | `unsupportedType`/`anyNotNumeric`；无 value；无 0 | P-1；AT-16 |
| PAR-B0-U-02 | Any 只读往返/显示/不被序列化成 number | 稳定；不崩 | P-1 |
| PAR-B0-U-03 | A：v2 文档保留 Any 行；B：v2 写阻断/迁移 | 按 Owner 选择；未选前只测共同核心 | P-1 |
| PAR-B0-U-04 | 持久表达式形态/sourceHash/exprDigest 往返 | 稳定；AST 不持久 | P-2；AT-16 |
| PAR-B0-U-05 | v1 reader 逐字兼容（含 `%` 语法错误、角度） | exact-string/行为不变 | P-2/§9.4 |
| PAR-B0-U-06 | v2 单位/函数/幂/`%/`三角以度；`3mm+2deg`/`3mm*3mm` | 结构化拒绝；`sin(30)=0.5` | P-2；AT-16 |
| PAR-B0-U-07 | 字段边界默认单位；`width*2`；`3mm+2` | 前者合法；后者未决前拒绝 | P-2-O1 |
| PAR-B0-U-08 | 变量位置/可见性/循环/重复/未知/非法名 | 无 future search；确定性链 | P-3；AT-16 |
| PAR-B0-U-09 | 旧表唯一迁移/歧义失败 | 唯一才迁移；否则 unresolved | P-3；AT-03/11 |
| PAR-B0-U-10 | 双层 paramsVersion/未知高/损坏组合 | fail-closed；不降级 | P-4；AT-03 |
| PAR-B0-U-11 | Tolerance 11 类型/条件/fit class/适用性/precision workspace | 往返/拒绝符合 §6 | P-5；AT-16/25 |
| PAR-B0-U-12 | FieldSpec propagation/条件/互斥/unknown key | 形状/规则正确；不展开 | P-8；AT-16 |
| PAR-B0-U-13 | cache key 分字段/tolerance 分离/digest 稳定 | 无未限定 tolerance；变化换 key | P-8；AT-08 |

### 11.3 StandaloneDb

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| PAR-B0-S-01 | 旧裸 number/旧表达式/旧变量表/旧无公差 fixture dual-read | 可读；无自动迁移 | P-2/P-3/P-5；AT-03/11 |
| PAR-B0-S-02 | ParamsEnvelope v2 往返/unknown key passthrough/semantic strict | 不丢字段；QuerySpec strict | §9.1；AT-16 |
| PAR-B0-S-03 | 首次 v2 写 lazy 迁移/依赖闭包/零批量 | 只触碰对象；失败零写 | §10；AT-03/11 |
| PAR-B0-S-04 | 变量整表唯一迁移/无 OpLog 失败/幂等/回滚 | 唯一或 unresolved；无半迁移 | P-3；AT-03/11 |
| PAR-B0-S-05 | 双层信封同事务/旧 writer 门/混合版本 | 信封原子；拒绝时零写 | P-4；AT-03 |
| PAR-B0-S-06 | cache key 失效/冷开/undo/redo | 结果可复现；无串 key | §9；AT-08 |
| PAR-B0-S-07 | Tolerance 持久化（草图为元数据） | 往返；不进 solver/kernel | P-5；AT-25 |
| PAR-B0-S-08 | preview 零写/commit 同 plan/stale plan | 零写；拒绝 | §10.5；AT-06/11 |
| PAR-B0-S-09 | BIS 关系/索引：`VariableTableOwnsRows`、`(table,rowId)` CodeSpec、`historyPosition` 唯一、`(feature,paramsVersion)` 单 envelope、Tolerance 嵌入 JSON | round-trip；重复 rowId/位置/双 envelope 拒绝；Tolerance 无独立 EC 表 | §5.7；AT-03/11/16 |
| PAR-B0-S-10 | Any 行 `tombstoneState="active"` + 读取投影 legacyReadOnly；非第四枚举 | 不写非法枚举；迁移 resolution 仅 unique/ambiguous/missing/unsupported | §2.3/§10.2；P-1 |

### 11.4 真栈 e2e

| ID | 场景 | 期望 | 映射 |
|---|---|---|---|
| PAR-B0-E-01 | 带单位表达式（长度/角度）→ 草图/特征 → 几何 | 结果可复现；失败零写 | P-1/P-2；AT-16 |
| PAR-B0-E-02 | 改变量 → 重算 → undo → 冷重开 | 一致；一次 undo | P-2/P-3；AT-16 |
| PAR-B0-E-03 | 公差往返（草图元数据；drawing/PMI 仅 DTO） | 11 类型/条件；不进 solver/kernel | P-5；AT-25 |
| PAR-B0-E-04 | 旧库只读/旧表达式/旧变量表 | 可打开；无自动改写 | §10；AT-03/11 |
| PAR-B0-E-05 | 错误表达式/Any/未知高版本 | 零变更；结构化错误 | P-1/P-2；AT-16 |

### 11.5 负例/故障

| ID | 场景 | 期望 |
|---|---|---|
| PAR-B0-F-01 | 量纲不符/二阶单位/单位幂次>1 | 拒绝；无 value |
| PAR-B0-F-02 | 未知变量/循环/重复名/非法名/非有限 | 拒绝；引用链 |
| PAR-B0-F-03 | 失败回退 0 / 旧快照静默复用 | 拒绝；`snapshotRewrite`/stale |
| PAR-B0-F-04 | Any 数值化/新写 Any（未选前） | `unsupportedType`；零写 |
| PAR-B0-F-05 | Tolerance 缺 discriminator/裸 number/不适用/喂 solver | 全部拒绝；零写 |
| PAR-B0-F-06 | 未知高 paramsVersion/schema/parserVersion | fail-closed；不降级 |
| PAR-B0-F-07 | 旧 writer strip v2/unknown key | fixture 捕获；拒绝写 |
| PAR-B0-F-08 | 变量表无 OpLog/部分歧义 | 不迁移；只读；报告 |
| PAR-B0-F-09 | 迁移失败/回滚 | 零写；可恢复 |
| PAR-B0-F-10 | 读路径写/preview 写/无权限写 | 零写；403/结构化 |
| PAR-B0-F-11 | propagation 展开被持久化/未知 operator | 拒绝；只派生 |
| PAR-B0-F-12 | precision workspace 进入 solver/kernel | `modelingToleranceInSolver`/拒绝 |

### 11.6 fixture 清单（产品级，待建）

- 旧裸 number（length/angle）、旧纯算术表达式（含 `#var`、角度度/弧度）、旧整表变量
  （含循环/重复/Any）、旧无公差尺寸、旧 FeatureTreeEntry/params。
- v2 混合单位/函数/幂/`%`/科学计数；Tolerance 11 类型/fit class/不适用；
  同位置变量（P-3 选型）、Any（P-1 选型）、未知高版本。
- 每个 fixture 记录 SHA-256/生成规则/预期结果；公开仓只放可公开 fixture；
  私有证据以受控指针回填类别级结果。
- 三态：只读、迁移、回滚；每个迁移 fixture 必须有“唯一成功”和“歧义失败”两种。

### 11.7 AT 映射

| 本文域 | AT | 状态 |
|---|---|---|
| 参数/单位/表达式 | AT-16 | Not run |
| 变量/位置 | AT-16/17 | Not run |
| Tolerance | AT-16/25 | Not run |
| cache/eval key | AT-08/16 | Not run |
| 迁移/dual-read | AT-03/11 | Not run |
| 证据/verification | AT-13 | Not run |

---

## 12. 待 Owner 决策与实施门

### 12.1 硬实施门

| ID | 待决项 | 未决时行为 |
|---|---|---|
| **P-1** | Owner 书面选择 A（修订 ADR-MAP-04 允许只读透传）或 B（收紧并迁移旧 Any） | 仅执行 §2.2 共同 fail-closed 核心；不写任一独有行为；不宣称实现。**2026-12-06 Owner 已选择 A；实现关闭条件仍是 B1 门。** |
| **P-2-O1** | `3mm+2` 字段边界规则 | 拒绝（`dimensionMismatch`），不自动补单位 |
| **P-3-O1** | 唯一位置（P-3-A）vs 同位置组（P-3-B）；同位置可见性 | 先按唯一位置实现契约草案；不得两套并存；旧表无证据只读 |
| **P-4-O1** | `ObjectVersionEnvelope` 覆盖 variableRow 等对象 | 变量行按行内校验 + L1 门；不塞入 feature/sketch kind |
| **P-5-O1** | “单线距离”精确规格、10 子族最终矩阵 | 按 CH-S3-04 操作性定义 fail-closed；不静默接受 |
| **P-5-O2** | `precision:"workspace"` 设置来源/持久位置 | 只持久字面值；不新增设置写路径；显示默认规则 |
| **P-6** | Q-A/Q-B/Q-C 依赖位置 | 不修改 shared 依赖；按现状封闭单位表 + host 适配器 |
| **P-8-O1..O3** | propagation 模块位置/强制必填/digest | 不新增 FieldSpec 字段；现状只读 |

### 12.2 文档/契约/发布门

- Owner 批准本 ADR（含 ADR-0020 边界附录）+ ADR-MAP-04 必要勘误。
- 实现级 BIS/EC schema/迁移评审（私有仓）与受控证据指针。
- `LubanFeatureRpcInterface` bump、`contract-freeze.json`/`modeling-contract-freeze.json`/
  `contract-bundle.json` 同 PR 更新；shared → backend → web 配对；禁止单独 `--update`。
- 旧 fixture 三态、StandaloneDb + 真栈 e2e、失败注入、回滚演练。
- X-11 关闭或书面续期；X-05/X-15 边界声明；许可项保持 blocked。
- 本文不 release、不宣称 G0/G1/G2/G3/Stage 1 变化、不宣称 AT 通过。

### 12.3 明确的不宣称

- 不宣称 P-1 已选择/批准；不宣称 A 或 B 已生效。**（2026-12-06 更新：P-1 已选择 A；
  A 的契约语义已获 Owner 批准，但实现/类型门/fixture 尚未交付。）**
- 不宣称 ADR-0020 边界修订已生效；不宣称 ADR-MAP-04 已勘误。**（2026-12-06 更新：
  ADR-0020 边界修订已获 Owner 批准；正式勘误/登记与实现仍待 B1；ADR-MAP-04 原文未改。）**
- 不宣称 shared/RPC/BIS schema/params 已冻结或已实现。
- 不宣称变量 history 行/公差/单位/查询变量服务已实现。
- 不宣称任何测试/AT/真栈/StandaloneDb 结果；全部为计划。
- 不宣称 release 或 Gate 状态变化。

### 12.4 本域不新增 native/GPL/许可面

- 本文只做参数/单位/表达式/变量/公差契约与 BIS 映射的 docs 设计；不新增 native
  接口、不编译/分发 native 库、不改 kernel/solver 二进制。
- 不新增 GPL/libslvs 交付面；X-08 仍 blocked；`@itwin/core-quantity` 只是可选
  host 适配器（P-6），不引入受限制代码。
- 不接线 ACIS/TrueForm/STEP/healing/OCCT 等受限能力；许可项保持 blocked
  （P0-09）；本文不构成许可结论或 SBOM 变更。

---

## 13. 只读检查记录（2026-12-06）

### 13.1 命令与结果

在仓库根 `D:\Github\tiangong-kaiwu`（commit `d7066073620edd6bf2d7eec0d96ff71325115d2a`，
工作树包含任务开始前的既有未提交改动）执行：

```text
node scripts/check-contract-freeze.mjs
  -> contract freeze OK: LubanFeatureRpcInterface 1.87.0
     (sha256:b655608df671...), LubanRpcInterface 1.1.0 (sha256:f0992a0c79ed...)
  -> exit 0

node scripts/check-modeling-freeze.mjs
  -> modeling freeze OK: modeling-contract/1
     luban-cad/packages/shared/src/modeling/index.ts + 31 module(s)
     (sha256:5d96a8ce5d16...)
  -> exit 0

node scripts/check-contract-bundle.mjs --mode ci
  -> WARN source.dirty=true（既有工作树脏；release mode 会拒绝；本检查不是 release 证据）
  -> contract bundle OK: LubanFeatureRpcInterface 1.87.0, LubanRpcInterface 1.1.0,
     IPC 1.1.0, modeling-contract/1 (sha256:5d96a8ce5d16...)
  -> source d7066073620edd6bf2d7eec0d96ff71325115d2a (dirty); shared package 1.0.0
  -> exit 0
```

说明：`contract-bundle` 的 dirty 警告是**任务开始前已存在**的工作树状态（含本任务之外的
未提交改动）；`--mode ci` 只做一致性校验，不是 release 门。不得把该输出写成 release/Gate
证据。

### 13.2 docs 不改哈希

本文件为**新增 docs**；以下核对仅指 B0 写入时点（2026-12-06 后续
B1-PARAMS-SHARED 已按 §14 更新冻结清单/contract bundle，不改变本节历史事实）。写入前后核对：

| 文件 | 写入前 SHA-256 | 写入后 SHA-256 | 结论 |
|---|---|---|---|
| `docs/architecture/contract-freeze.json` | `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1` | `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1` | 未改动 |
| `docs/architecture/modeling-contract-freeze.json` | `22f173cde2cca455a37a07ca4c67193c3d1031eaaef072112784777d24d7c623` | `22f173cde2cca455a37a07ca4c67193c3d1031eaaef072112784777d24d7c623` | 未改动 |
| `docs/contracts/contract-bundle.json` | `11b3cb594854d33fc6cb889d3a3346ee93c25d518884de48c1647a2ca5dd0438` | `11b3cb594854d33fc6cb889d3a3346ee93c25d518884de48c1647a2ca5dd0438` | 未改动 |

写入后重跑相同三条只读检查，结果与写入前一致（contract freeze exit 0、modeling freeze
exit 0、contract bundle ci exit 0；`source.dirty=true` 警告仍为既有工作树状态）。

### 13.3 工作树边界

- 本任务只新增本文件；未修改 `luban-cad/**`、`scripts/**`、`docs/architecture/*.json`、
  `docs/contracts/**` 或根配置。
- 未 commit/push/publish；未启动 live 栈；未运行产品测试。
- 未派生子代理。

---

## 14. B1-PARAMS-SHARED 实施记录（shared-only；2026-12-06）

> **范围**：仅 `luban-cad/packages/shared` 内的契约/纯校验/求值投影与测试，以及
> 冻结清单/contract bundle/docs。**不改** `LubanFeatureRpcInterface`/interfaceVersion、
> 不改私有 backend、不改 web/editor/viewer/native、不启动 live 栈、不 commit。
> 未实现 P-2..P-8 的任何独有行为。

### 14.1 P-1=A 已实现（shared 切片；非实现关闭）

| 要求 | 实现（`src/modeling/params.ts` / `param-eval.ts`） |
|---|---|
| legacy `type:"any"` 只读透传 | `validateVariableRow` 继续作为 legacy 读取入口，把 `"any"` 规范化为内部 `any-readonly`；数值求值从不消费它 |
| `legacyReadOnly` 投影（active 行） | `projectLegacyAnyRowForRead` 返回 `{projection:"legacyReadOnly", persistedType:"any", tombstoneState:"active", numeric:false}`；`evaluateParamVariables` 的 Any 行同样带 `projection:"legacyReadOnly"`/`persistedType:"any"` |
| 新 authored Any 拒绝 | `validateVariableRowForWrite` 对 `"any"` 与 `"any-readonly"` 返回 `unsupportedType`/`detail.kind:"anyNotNumeric"`；`paramsVersion:1` 返回 `invalidField`/`legacyWritePath`；`validateParamValue({kind:"any"|"any-readonly"})` 同样拒绝 |
| v2 文档保留 Any 行 | `paramsVersion:2` + `type:"any"` 行可读；Any 行进入 `any` 只读投影，其他数值变量正常；依赖 Any 的表达式/字段 fail-closed |
| 数值上下文拒绝、无 0 回退 | 表达式/变量解析/字段边界统一 `anyNotNumericError()`（`code:"unsupportedType"`、`detail.kind:"anyNotNumeric"`、legacy `detail.reason:"AnyIsNotNumeric"`）；失败结果无 `value`，`numericValueOrNull` 返回 `null` |
| 类型门/错误码/序列化稳定 | `toPersistedVariableType` 把内部 `any-readonly` 回写为 legacy `"any"`；内部投影 token 不允许作为持久拼写（`anyReadonlyNotPersisted`） |
| 不引入 BIS 第四 tombstone | `VARIABLE_ROW_TOMBSTONE_STATES = active/tombstoned/legacyUnresolved`；`validateVariableRowTombstoneState("legacyReadOnly")` 显式拒绝（`legacyReadOnlyIsProjection`） |

**ADR-0020 边界（文档/类型校验）**：建模 `Tolerance` 与 solver/kernel 收敛容差继续分字段
互拒（`modelingToleranceInSolver`/`solverToleranceInModeling`）；表达式失败不回退 0；
量纲/单位错误拒绝；Any 永不数值。shared 未新增 `@itwin/core-quantity` 依赖。

### 14.2 P-2..P-8 仍未批准（fail-closed 证据）

新增负例测试（`params.test.ts`、`param-eval.test.ts`、`version-gate.test.ts`）覆盖：

- **P-2**：持久表达式未知键（`ast`/`astJson`/`exprWithUnits` 等）拒绝；
  `parserVersion:3` → `PARAMS_VERSION_UNSUPPORTED`；
- **P-3/P-4**：变量行未知字段（`variableKind`/`positionGroup`/`tombstoneState`/
  `documentParamsVersion`/`objectParamsVersion`）拒绝；行 `paramsVersion:3` fail-closed；
  `ObjectVersionEnvelope.objectKind:"variableRow"` 拒绝（P-4-O1）；
- **P-5**：Tolerance 未知字段/未知 type 拒绝；建模 Tolerance 喂 solver 拒绝；
- **P-6**：shared 封闭单位表继续对未知单位 fail-closed，未引入 core-quantity；
- **P-8**：`FieldSpec.propagation` 仍为未知字段拒绝（未新增字段）。

### 14.3 验证与冻结产物（2026-12-06 时点；历史，非当前最终值）

> 本节为 B1-PARAMS-SHARED 时点记录。2026-12-07 DOCS-CLEAN3 最终值为 shared
> 47 test files/1620 tests（modeling 34 files/1236）、freeze 33 modules
> `35b19c43…`（manifest `24875080…`）、bundle `15c234d9…`（source `0e04e95d…`
> clean，ci/release PASS；clean commit 未 push/未 release）；DOCS-CLEAN/DOCS-FINAL
> 的 46/1578、`c62d1a58…`、`a59829b6…` 与旧工作树 `773fa42f…`/dirty 为历史；
> FIX3 的 46/1574 为历史时点；PARAMS 历史计数
> 1432/1431 混用已在 `AG1-PHASE-B-STATUS` 统一为 1431（时点值）。

```text
shared: pnpm test  -> 44 test files / 1431 tests PASS (modeling 32 files / 1086)
        pnpm lint  -> 0 errors / 0 warnings
        pnpm build -> PASS
modeling freeze (--update + check):
  modeling-contract/1, 32 module(s),
  sha256:3d68f65127cf0f426dabe2a26d2e2e7ea8db2291ff7c72f465443363476c7c86
contract bundle (generated; --mode ci):
  sha256:a59977188a7d4b29d4823762265185d819a9052ab9df2fc3871b8aafed689bd9
  source d7066073620edd6bf2d7eec0d96ff71325115d2a (dirty; release 仍被拒)
contract freeze (RPC): LubanFeatureRpcInterface 1.87.0 / LubanRpcInterface 1.1.0
  未变（manifest sha256:67b6690d0e6f...）
dist runtime exports: root 672 / modeling 650（记录时点；非冻结基线）
```

**不宣称**：本切片不是 P-1 的实现关闭——web/backend 类型门与错误码同批、旧 Any
fixture/StandaloneDb/真栈证据、ADR-MAP-04 正式勘误登记仍未完成；P-2..P-8 未批准；
RPC/backend/schema/格式未冻结；无 release、无 Gate 变化、无 AT 通过。

## 15. 参考（公开）

- `docs/architecture/AIRR-AG1-PARAMS-2026-12-06.md`
- `docs/architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md`（OD-03）
- `docs/architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`（§3.2）
- `docs/architecture/AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`（§4/§7/§8/§9）
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`（§2.5/§3.1/§3.8/§4）
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`（§5 P-1/§6 P-2/§9.4 S-3）
- `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/AG1-EXECUTION-PLAN-2026-12-06.md`
- `docs/adr/0020-sketch-expressions-and-variables.md`（历史 v1）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、
  `EXCEPTIONS.md`、`docs/DEVELOPMENT-RULES.md`
- `luban-cad/packages/shared/src/expressions/expression-evaluator.ts`
- `luban-cad/packages/shared/src/modeling/{params,params-envelope,param-eval,expression-v2,version-gate,query,history-contract}.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/feature-expression-field.ts`
- `scripts/map-harness/corpus/params/units.json`（参考语料，非产品证据）

---

## 16. B1-PARAMS-BACKEND 实施记录（私有 backend 切片；2026-12-07）

> **范围**：仅私有 backend 的 P-1=A 数值门与 additive `LubanCAD 1.0.4`
> ParamsEnvelope/VariableTable/VariableRow 最小持久化映射 + StandaloneDb 测试。
> **不改** RPC/`LubanFeatureRpcInterface`、不改产品 UI/web、不接 live 栈、
> 不执行迁移、不 commit/push。P-2..P-8 未批准字段/高版本一律 fail-closed。

### 16.1 P-1=A backend 数值门

| 要求 | backend 实现（类别级） |
|---|---|
| legacy `type:"any"` 只读/透传 | 变量表读面继续下发 `"any"`；`updateVariables` 仅允许与旧文档现有行**逐字一致**的 Any 行透传（id/name/expression/description 全等），Any 行不进入数值求值 |
| 新 authored Any 拒绝 | 新 Any 行/改写的 Any 行 → 结构化错误、零写；`ParamsEnvelope`/`VariableRow` authored 写同样拒绝（shared 校验器 + backend 映射） |
| 数值上下文拒绝、无 0 回退 | 草图尺寸/特征字段/变量表求值统一：Any 引用 → `unsupportedType` 语义的 Any 错误，无 value、无 0；数值类型门移除 `"any"`（length 门=length/number；angle 门=angle/number） |
| 不自动改类型/删除 | 旧 Any 行保留；仅显式整表写可改变（转为数值类型不是 authored Any 路径），无自动推断 |
| 无第四 tombstone | backend 持久行仍用 `active/tombstoned/legacyUnresolved`；Any 读取投影 `legacyReadOnly` 不落库 |

### 16.2 ParamsEnvelope / VariableRow / Tolerance 持久化（additive 1.0.4）

- `LubanCAD 1.0.4` 只新增 `ParamsEnvelope`（Feature 唯一 aspect）、`VariableTable`
  （变量行容器）、`VariableRow`（history 行子元素）及两条 owning 关系；
  **既有 1.0.3 类/属性逐字不变**（additive 一致性测试钉住）。
- `ParamsEnvelope` 读/写/校验复用 shared contract：`paramsVersion:2`、canonical
  `paramsDigest`、`unknownKeyPolicy:"passthrough"`、authored Any 拒绝、
  `ParamValue`（含 11 类型 Tolerance）校验；未知高版本/篡改 digest/未知 envelope
  字段 fail-closed，已有损坏/高版本 envelope 不被覆盖。
- `VariableRow` 最小映射：`rowId/name/variableKind/type/historyPosition/
  paramsVersion/expressionJson/queryJson/tombstoneState`；`(table,rowId)` 由
  parent-scoped CodeSpec + 写前重查保证唯一；`schemaVersion` 仅表容器布局版本，
  不进入文档/对象 paramsVersion 语义。Tolerance 仍嵌入 `paramsJson`，不建独立
  EC 表。
- **启用门**：默认 1.0.3 路径不改写、不静默升级；params v2 读/写仅在
  `NAMING_V2_ENABLED` 或显式 `paramsV2:true` 且 1.0.4 类存在时可用。1.0.3
  文档继续走 `Feature.params` 读写。
- **未做（仍是 B1 门）**：RPC/DTO 版本 bump 与接线、FeatureService 产品路径
  切换到 v2 envelope、变量整表 → `VariableRow` 迁移（P-3）、双层 paramsVersion
  （P-4）、P-2/P-5/P-6/P-8 的其余决策、私有 schema/迁移正式评审、StandaloneDb
  之外的配对发布与真栈 e2e。

### 16.3 验证（backend 定向；非产品/发布证据）

```text
backend tsc build                         -> PASS
backend eslint (changed files)            -> 0 errors
targeted vitest (params/persistence/Any)  -> 7 files / 125 tests PASS
feature expression flow                   -> 81 tests PASS
sketch expression flow                    -> 23 tests PASS
version-gate targeted                     -> 6 files / 117 tests PASS
StandaloneDb coverage                     -> 1.0.3 default / 1.0.4 opt-in /
                                             cold open / zero-write failure paths
```

- 未修改 `pnpm-lock.yaml`/`package.json`；未 commit/push；未启动 live 栈；
  未接 RPC/产品 UI；未运行全量/真栈。
- **不宣称**：P-1 实现关闭、P-2..P-8 已实现、格式冻结、配对发布、AT 通过、
  release 或 Gate 变化。许可项仍 blocked；G0 NO-GO、G1 formal 0/15、Stage 1
  未启动不变。

### 16.4 M2 Feature.params 迁移接线（私有 backend；2026-12-07）

> **范围**：只把 legacy `Feature.params`（v1 inline JSON）经 shared
> `buildParamsEnvelope`/`computeParamsDigest` 包成 v2 `ParamsEnvelope`；同一事务写
> envelope + `Feature.paramsVersion=2` + 清空 legacy params。仅 P-1=A；
> P-2..P-8 未批准。不改 RPC/UI、不接 live 栈、不跑真栈、不 commit、不发布。

**迁移规则**

- **1.0.3 默认不迁移**；1.0.4 维护迁移 CLI/服务显式 `paramsV2:true` 才启用；
  未知更高 schema/版本 fail-closed。
- preflight 逐 feature 分类：`ready` / `already-v2` / `empty`（`params=""`，无
  params 事实）/ `unmapped`。`"{}"` 是空对象事实，lossless 迁移为空 envelope。
- **unmapped（保持 legacy 原文、零写、不 strip）**：损坏 JSON、非对象、authored
  Any（P-1=A legacy Any 只读）、payload 内未知高 `parserVersion`、envelope 形态
  的 legacy JSON、无效 ParamValue。
- **authority-unsupported（apply 写前拒绝、零写）**：`Feature.paramsVersion`/
  `ParamsEnvelope.paramsVersion` 未知高版本、marker/envelope 双权威或损坏；
  与 `readFeatureParams` 的单权威矩阵一致。
- apply 在**单个事务**内对全部 `ready` 项写 envelope/marker/清空 legacy params；
  任一项失败 → abandon，该批零写；已 v2 项跳过（幂等/重试）。CLI 仍在 staging
  copy 上 apply，失败保留原文件；回滚是文件级备份恢复（不做 schema downgrade）。
- **P-2..P-8 不实现**：P-3 变量整表 → `VariableTable`/`VariableRow`、P-4 文档级
  双层 paramsVersion、P-2 持久表达式新形态、P-5 Tolerance 持久化、P-8
  propagation 均保持 open/未批准；legacy 变量表/表达式/Tolerance 原样只读。
  报告 `openItems=["P-3","P-4"]` 与 notes 明确这些项未迁移。
- `--dry-run` 只读报告 `paramsMigration` 计划（counts/unmapped groups/digest/
  openItems）；`--verify` 在显式 1.0.4 + paramsV2 下要求 pending=0、无
  authority 冲突、unmapped 保留 legacy 原文；`--apply` 报告迁移计数/摘要；
  `--rollback` 恢复迁移前备份（legacy params 原样）。

**验证（StandaloneDb-only；非产品/真栈/Gate 证据）**

- 新增定向测试覆盖：普通 params、`{}`、`""`、损坏 JSON、非对象、authored Any、
  payload 高 `parserVersion`、`Feature.paramsVersion` 高版本、dry-run 零写、
  apply/verify/幂等/重试、marker/envelope 单权威、unmapped 不 strip、失败零写
  （authority 批次拒绝）、1.0.3 默认不迁移、1.0.4 显式 `paramsV2` 才迁移；
  CLI `--dry-run/--apply/--verify/--rollback` 接线与混合 unmapped 文档。
- backend `tsc` build PASS；changed-files eslint 0；定向 vitest **4 files /
  77 tests PASS**（含 M2 新增 11 tests 与 CLI 19 tests）；lockfile/package 未变；
  未接 RPC/UI、未跑全量/真栈。
- **不宣称**：产品迁移完成、P-3/P-4 已实现、格式冻结、配对发布、AT 通过、
  release 或 Gate 变化；G0 NO-GO、G1 formal 0/15、Stage 1 未启动不变。

---

*本文原为 DRAFT 实施级设计；2026-12-06 Owner 已批准 **P-1=A** 与 **ADR-0020 边界
修订**。**P-2..P-8 未批准/未冻结**；schema/契约/迁移仍未评审，配对发布与真栈
证据未发生。本批准不等于独立 ARB/Security/Legal、格式冻结、实现完成、release
或 Gate；不改变 G0/G1/Stage 1，许可项仍 blocked。*
