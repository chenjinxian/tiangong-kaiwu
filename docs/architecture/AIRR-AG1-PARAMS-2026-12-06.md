# AIRR — AG1 参数/单位/表达式/公差服务（Owner approved 2026-12-06）

- 标题：AG1 参数代数与单位/表达式/变量/查询变量/公差服务（ParamValue、Dimension、EvalResult、Tolerance）
- 日期：2026-12-06
- Owner：chenjinxian（审批状态：**Approved 2026-12-06（owner-acting，非独立 ARB/Security/Legal）**）
- 关联 Issue/需求：AG1 / WP-06B / WP-06E 契约期（实现/服务化在 AG2）；MAP-I17 / MAP-I27；
  Onshape Part Studio 规格 §2.5.1/§2.5.5/§2.5.6、§3.13.1/§3.13.2/§3.13.4（经 ADR-MAP-04 引用）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、私有
  `luban-backend/modeling-server`（仓外，类别级）；`editor` / `viewer` / `itwinjs-core` /
  `imodel-native` 预期不改
- 是否需要 ADR：**是**。ADR-MAP-04（Owner 2026-12-05 批准）已冻结参数/单位/表达式/公差契约方向；
  ADR-0020 仍是 v1 表达式/变量的实现史。实现涉及 shared 新代数、backend schema/迁移、变量
  历史行与缓存键，仍需实现级 ADR（含 ADR-0020 边界修订）与私有仓评审。

> 状态：**Owner approved 2026-12-06**（签字人 chenjinxian；scope 为本 AIRR §1/§9
> 范围；非附条件批准，见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-03）。
> 实现授权在 scope 内有效，但仍受实现级 ADR/ADR-0020 边界修订、schema/迁移评审、
> 私有仓评审、P-1/P-2 等实施待决项与 paired release 等门约束。
> **不等于独立 ARB/Security/Legal 意见；不等于格式冻结；不等于实现完成；
> 不等于 release；不改变 G0 NO-GO、G1 formal 0/15、Stage 1 未启动。**
> §9.1 开放问题与红队条件保留，转**实施待解项**，不因批准关闭；其中 P-1 `Any`
> 必须在实现前由 Owner 选择 A/B，否则按 fail-closed 停在未定义值模型。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

当前 shared 表达式求值器只支持纯算术（`+ - * /`、括号、一元、`#var`），无单位、函数、幂、
`%`、单位后缀；变量是独立整表元素（`VariableDto` + `updateVariables`），不是 history 行；
`FeatureOp` 无通用 `ValueWithUnits`/`Query`/Tolerance；数值字段要求物化数值目标并可选携带
表达式；`FeatureFormField` 只有 `name/label/kind/readOnly`；无任何尺寸公差模型。规格的 122 个
接口共享同一套数值/选择/引用/公差词汇，若不为它们建统一代数，会各自解析、默认、校验和失效，
并迫使后续二次迁移（ADR-MAP-04 §1、§3）。

目标：实现 `ParamValue`/`Quantity`/`Dimension`/`ExprWithUnits`/`EvalResult` 统一代数；单位、
量纲、函数、变量/查询变量、全平台唯一 `Tolerance`、字段元数据校验与 eval/cache key；旧纯
数字/纯算术字段 dual-read 迁移，失败一律 fail-closed，不回退 0。

### 1.2 可观察验收

| # | 验收 |
|---|---|
| P1 | 长度/角度/无量纲换算；`+ -` 同量纲；`* / ^ %` 跟踪量纲幂；结果必须无量纲或一次单位；`3mm+2deg`、`3mm*3mm` 结构化拒绝 |
| P2 | 函数集 `ceil/floor/round/exp/sqrt/abs/max/min/log/log10`、三角/双曲、`pi`、`^`、`%`；三角以度为单位（`sin(30)=0.5`） |
| P3 | 表达式文本（设计意图）与 `EvalResult`（派生）分离；失败 `ok:false` 带结构化错误/依赖/revision，**不回退 0** |
| P4 | 变量是 history 行，按 `historyPosition` 解析可见性；循环/重复名/未知引用/非法名/nonFinite 结构化报错并带引用链；measured/CSV/Variable Studio 插入版本 pin |
| P5 | 查询变量是命名的 `QuerySpec`（ADR-MAP-06）；union/subtract/intersect；下游绑定变量名，不展开为静态集合 |
| P6 | 唯一 `Tolerance` 判别 union；11 类型往返；fit 的 ANSI/ISO、fitType、hole/shaft class 条件必填；草图不适用项拒收；drawing/PMI 共用同一 DTO |
| P7 | 数值字段声明 `unit/dimension/inputKind/valueKind/selectionFilter/min/max/ordered/default/conditional/mutex/tolerance`；判别 union + 条件必填，不允许“全可选 + 运行时猜” |
| P8 | cache/eval key 含 paramsVersion/definitionVersion/config/revision/kernel/solver/query-resolution/表达式与变量解析；`modelingToleranceDigest` 与 `solverLengthTolerance`/`solverAngleTolerance`/`kernelTolerance` 分字段 |
| P9 | 旧 `number`/纯算术字段按字段默认单位 dual-read；未知高版本/混合量纲/单位幂次>1 fail-closed；旧变量表迁移 history 行必须唯一或显式失败 |

**当前证据边界**：ADR-0020 S1–S4 已把纯算术表达式/变量表落地（`docs/superpowers/specs/
2026-11-17-expressions-variables-airr.md` §9）；ADR-MAP-04 引用规格 §2.5.1/§2.5.6。当前
`scripts/map-harness/corpus/params/units.json` 22 案为 **skeleton**，仓内尚无 `run-params.mjs`；
本 AIRR 未运行产品实现；AT-16 仍为 **Not run**。

### 1.3 非目标（明确不做）

- 不做 drawing/PMI 实现；只冻结共享 `Tolerance` 契约（MAP-D19）。
- 不覆盖 122 接口；只做通用代数、字段元数据和代表接口。
- 不做 Configurations/Variable Studio UI 全量；不实现查询变量引擎（ADR-MAP-06）。
- 不修改求解器/内核数值容差；不把建模公差喂给 solver/kernel（见 §5）。
- 不实现 `type:"any"` 的非数值 FeatureScript 值模型；按 ADR-MAP-04 暂 `unsupported`。
- 不冻结 manifest/schema/ports；本任务不写产品代码、不提交、不启动 live 栈、不宣称 Gate。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | 单位/量纲/解析/格式化 | `BasicUnitsProvider`（sync/async、BIS Units schema）、`Quantity`、`Parser`、`Formatter`、`FormatterSpec` | `itwinjs-core/core/quantity/src/`；MIT；`apps/web/package.json` 已 link `@itwin/core-quantity`（当前 src 未 import） | 复用单位/换算/格式化；不当作表达式/量纲代数 |
| luban-cad/packages/shared | 表达式求值、变量 DTO、Feature RPC、字段模型 | `expressions/expression-evaluator.ts`（纯算术）；`VariableDto`/`updateVariables`/`getVariables`（1.71–1.72）；`FeatureFormField`（number/json/boolean/edgeRefs/faceRefs/readonlyText）；per-field `*Expression?`（1.73–1.80） | `luban-cad/packages/shared/src/`；`LubanFeatureRpcInterface` 1.87.0 | 扩展（新增 ParamValue/单位/函数/公差/字段元数据；保留 v1 兼容） |
| luban-cad/packages/editor | 标准工具/对话框基类 | 无数值字段服务；工具生命周期 | `luban-cad/packages/editor/{common,frontend,backend}` | 不适用（不改工具生命周期） |
| luban-cad/packages/viewer | 草图尺寸/标注投影 | `SketchDimensionsDecoration` 等显示投影 | `luban-cad/packages/viewer/src/viewport/decorations/sketch-dimensions-decoration.ts` | 复用显示投影；不持值/单位事实 |
| luban-cad/apps/web | 数值输入 UI/变量表/表单 | `ExpressionNumberField.tsx`、`internal/feature-expression-field.ts`、`SketchDimensionEditor.tsx`、`VariablesDialog`、各 FeatureDialog | `luban-cad/apps/web/src/modules/part-studio/` | 扩展（v2 求值/单位显示/公差字段；不建第二套输入状态机） |
| 私有 backend/modeling-server | 权威求值/物化/变量表/schema/缓存/重建 | 类别级：`FeatureExpressionResolution`、`updateVariables` 权威重算、字段类型门、物化数值、D20 缓存 | 仓外私有；公开仓只引用契约与类别 | 扩展（单位/量纲/函数/history 行/公差/缓存键） |
| 私有 backend/webhook-agent | baseline/发布 | baseline 生成 | 仓外私有 | 不适用 |
| imodel-native | 几何/求解数值容差 | `SolidKernel.h`；solver-neutral | 仓外私有 | 不适用；建模公差与内核/求解容差分离 |
| imodelhub-services | params/version 存储 | changeset/NV/checkpoint；params 仍 opaque JSON | GHCR 镜像 | 不适用（无 Hub schema 变化） |
| 官方 clients/BisSchemas | BIS Units、EC schema、quantity | `@itwin/core-quantity` + Units schema | `itwinjs-core/core/quantity` | 复用 |
| DanQing/参考项目 | — | — | 未接入 | 不适用 |
| scripts/map-harness | 参数 conformance 参考语料 | `corpus/params/units.json` 22 案（skeleton） | `scripts/map-harness/` | 复用为验收规格；当前无 runner，不作产品证据 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 表达式词法/求值 | `shared/src/expressions/expression-evaluator.ts` v1（纯算术） | 中 | **扩展为 v2（shared 单一实现）** | 前后端同源、禁 eval、可测；v1 保留 legacy 读/兼容；v2 增加函数/幂/`%`/单位 | MIT/自研 |
| 单位注册表/换算/格式化/解析 label | `@itwin/core-quantity` `BasicUnitsProvider`/`Quantity`/`Parser`/`Formatter`/`FormatterSpec` | 高（单位层） | **复用** | BIS Units 是规范来源；MIT；避免自造单位表/换算表；`BasicUnitsProvider` 有 sync provider 可用 | MIT |
| 量纲代数/单位感知 AST | 无现成 iTwin API（quantity 不做表达式代数） | 0 | **新建（shared）** | 规格要求 `+ - * / ^ %`、函数、三角以度、结果一次单位；必须单一实现 | MIT/自研 |
| 数值/选择/引用统一 `ParamValue` | 当前各 feature 原始数值 + `*Expression?` + 局部 `SketchRef` | 低 | **新建 shared 判别 union + 扩展消费端** | 122 接口共用代数；禁止各 feature 自造解析/默认/校验 | MIT/自研 |
| 变量存储与管理 | `VariableDto`、`updateVariables`/`getVariables`（后端整表覆写） | 中 | **扩展契约 + backend 迁移为 history 行** | 复用现有元素/事务/权威求值；history 行是 ADR-MAP-04 新语义，不能继续独立表 | MIT/自研 |
| 查询变量 | `QuerySpec`（ADR-MAP-06） | 中（契约草案） | **复用** | 查询变量是命名的 QuerySpec；不建第二套查询代数 | MIT |
| 公差模型 | 无现有实现；规格 §2.5.6 | 0 | **新建唯一共享 `Tolerance` DTO** | 草图/drawing/PMI 三域共用；各域自造枚举不可合并 | MIT/自研 |
| 字段元数据/对话框契约 | `FeatureFormField`、`ExpressionNumberField`、`useExpressionField` | 中 | **扩展** | 复用现有表单/输入状态机；增加 inputKind/valueKind/unit/conditional/mutex；不建第二套 UI schema | MIT |
| 后端表达式解析/物化 | 私有 `FeatureExpressionResolution`、`updateVariables` 重算 | 中 | **扩展** | 保留“数值物化目标必填 + 表达式可选”的旧载荷；新增单位/量纲/公差/history 行 | 私有 |
| 缓存/求值键 | 现有 solved-cache/D20/cache epoch | 中 | **扩展** | 在现有 key 上增加 paramsVersion/definitionVersion/config/query-resolution/表达式解析/分离容差；不建第二套缓存 | MIT/私有 |
| 显示/格式 | `Formatter` + `ExpressionNumberField` 现有格式化 | 中 | **复用** | 保持现有 4 位/去尾零/角度度显示口径；单位显示用 core-quantity `FormatterSpec` | MIT |
| 迁移/paramsVersion | 现有 DocumentVersionGate（文档级）、旧 params fixture | 低-中 | **扩展** | 需要 per-feature/sketch paramsVersion 与 migration registry；不批量改写 | MIT |

**关键取舍**

- **core-quantity 的定位**：复用它做“单位身份 + 换算 + 展示格式 + quantity 字符串解析标签”；
  **不复用**它的 `Parser` 作为表达式解析器（它不做 `+ - * / ^ %` 与函数），也不把
  `Quantity` 类直接跨 RPC 传输。shared 定义可序列化的 `Quantity{value,unit,dimension}` 和
  `Dimension`，在 web/backend 边界经同一适配器调用 `BasicUnitsProvider`；避免两端各写单位表。
- **表达式 v2 只有一份**：shared 新增 `ExprWithUnits` AST/求值；web 本地预览与 backend 权威
  求值调用同一模块。禁止在 backend 再写一套 parser，或在 UI 用 `eval`/`Function`。
- **Tolerance 不并入求解/内核容差**：`Tolerance` 是建模/标注元数据；eval envelope 必须使用
  分离字段 `modelingToleranceDigest`、`solverLengthTolerance`、`solverAngleTolerance`、
  `kernelTolerance`（ADR-MAP-04 §2.6；program §6.2.4）。不得用一个未限定 `tolerance` 同时
  承担两种语义。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | `ExpressionNumberField`/`feature-expression-field` v2；单位显示；变量表/内联创建；公差字段（后续） | 无 | 无 | 单测 + 真栈 e2e | shared → backend → web 同批 |
| shared | `ParamValue`、`Quantity`、`Dimension`、`ExprWithUnits`、`EvalResult`、`Tolerance`、字段元数据、`VariableDto` 扩展；`interfaceVersion` bump（建议 1.88.0，最终 CCB） | 无（类型层） | 无；若引入 `@itwin/core-quantity` 依赖需登记 link/build 顺序 | shared tsc/vitest + contract-freeze | 先发 |
| viewer | 尺寸装饰显示值/单位（消费 DTO 投影） | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动；标准工具/事务不变 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动；复用 `core/quantity` | 无 | 无 | core-quantity 既有测试 | 不涉及 |
| imodel-native | 预期无改动；建模公差不得进入 solver/kernel 容差 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | 权威单位/表达式求值、变量 history 行、公差持久化、字段校验、cache key、迁移 | additive params/schema + 迁移 | 无 native | StandaloneDb + 契约 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动（params 仍 opaque JSON） | 无 | 无 | 回归 | 不涉及 |

- **版本兼容矩阵**：旧 `number` + 可选 `expression` + 可选 `VariableDto.type` 载荷保持合法；
  新字段 additive；旧后端忽略新字段；新后端写 v2；未知高版本 fail-closed；`shared`
  `strict:false`（X-11）削弱类型约束，且 backend zod 存在 16/21 strip 未知键
  （program §0.3），必须显式校验/避免依赖被 strip 的字段。
- **配对 PR**：shared + 私有 backend + web 同批；`contract-freeze.json`/接口冻结矩阵同 PR。
- **发布顺序**：shared → backend → web；本 AIRR 不发布。无新增宿主端口（`docs/PORTS.md`）。

---

## 5. 数据/事务/安全

- **数据事实源**：`params` 中的表达式文本是设计意图，物化数值是当前求值快照；`EvalResult`
  是派生，带 `validity/dependsOn/revision`；变量是 history 行；`Tolerance` 是尺寸元数据。
  不建第二套参数库/变量库。
- **schema/params 变化与迁移**：additive `ParamValue`/unit/dimension/tolerance/字段元数据；
  旧 `number` 按字段默认单位补 `unit`（只读解释）；旧纯算术表达式在字段默认单位下求值；
  旧变量表映射 history 行必须按 OpLog/规则唯一推定位置，否则显式失败/待人工复核，不静默
  假设；旧无公差 = `type:"default"` 或 absent；未知高版本/混合量纲/单位幂次>1 fail-closed。
- **旧数据 fixture**：旧数字字段、旧表达式字段（含角度度/弧度）、旧变量表、旧无公差尺寸、
  旧 `FeatureTreeEntry`；只读/迁移/回滚三态。
- **事务边界**：preview/commit 共用 `validate→plan`；表达式/单位/公差/条件字段校验在 plan
  阶段；preview 零写；`updateVariables`/`updateSketch` 走 `BriefcaseTxns`/`saveChanges`；
  任一错误整批零变更。
- **Undo/redo**：`updateVariables` 设计为可逆；草图整体覆写 op 受 X-05 限制；变量 history
  行的插入/删除/重排需与 WP-08/WP-10 对齐，不得进入内部 rebuild 的 undo 单元。
- **写租约/权限/限流**：沿用现有；无新增旁路；读 API 不触发 rebuild/写。
- **密钥/日志/审计**：求值器禁 `eval`/`Function`；长度 1024/深度 64 上限；错误结构化且不含
  路径/密钥/几何细节；变量/公差变更进入 OpLog/audit。公开仓不出现私有路径/native 证据。
- **Tolerance 与 solver/kernel 分离**：`Tolerance` 只作建模/标注；`solverLengthTolerance`、
  `solverAngleTolerance`、`kernelTolerance` 是数值收敛容差；`modelingToleranceDigest` 单独
  参与 cache key。禁止 fit/deviation/limits 作为 solver 输入。
- **P0 例外**：本 AIRR 不申请新 P0 例外。既有 X-05（草图覆写不可逆）、X-11（`strict:false`）、
  X-15（autosave push 清 undo）在实现计划中登记；若变量 history 行迁移写旧文档，须另行登记
  时限例外或 Owner 批准。

**公私边界**：shared 只放公开可序列化契约与纯求值模块；私有 backend 的字段级实现、schema
与 native 证据留私有仓。公开仓不出现私有 UI/DOM/客户数据。

---

## 6. 性能与渲染

- 求值本地优先：UI 输入/失焦本地求值，不逐键调用后端；变量表/单位换算结果缓存；backend
  权威求值只在提交/预览/重算时执行。
- cache/eval key 计算不得引入全量变量表序列化；按依赖闭包/解析 digest；per-key eviction/GC
  沿用现有缓存。
- 规模：1k feature/5k 约束下表达式与变量解析、冷开、rebuild；p50/p95 阈值/机器/fixture/seed
  由 Owner 按 AT-12 先批准，本 AIRR 不写数字。
- 渲染不变：只改字段文本/尺寸标注显示；无 shader/装饰件权威；无视觉基线。

---

## 7. 测试证据

- **单元**：单位换算/量纲矩阵（`3mm+2deg`、`3mm*3mm`、`sin(30)`、`%`、`^`）；全函数集；
  表达式/快照分离；失败不回退 0；循环/重复/未知/非法名/nonFinite；`Any` unsupported；
  11 种 Tolerance 判别 union/条件必填/fit class/草图不适用拒收；字段条件必填/互斥。
- **StandaloneDb 集成**：旧数字/旧表达式/旧变量表 fixture dual-read；`updateVariables` 重算；
  undo/redo；冷重开；preview/commit 同 plan/零写；cache key 失效；迁移唯一或失败。
- **真栈 e2e**：带单位表达式（如长度/角度）→ 草图/特征 → 几何结果；改变量 → 重算 → undo；
  push+冷重开；公差往返（元数据）；旧库打开/只读；错误表达式零变更。
- **失败注入/负路径**：维度不匹配、二阶单位、未知变量、循环、重复名、非法名、非有限、
  zero fallback、Tolerance 缺 discriminator、Tolerance 喂给 solver、历史快照静默重写、
  未知高 paramsVersion。
- **当前状态**：`scripts/map-harness/corpus/params/units.json` 22 案 status=`skeleton`；仓内
  无 runner，**未执行**。ADR-0020 S1–S4 的旧证据不覆盖单位/函数/公差/变量 history 行。
- **known-red**：`Any` 当前在 shared `VariableType` 与 `feature-expression-field.ts` 被接受为
  数值/类型门的一部分，与 ADR-MAP-04 “unsupported/fail-closed”冲突；变量 history 行与公差
  drawing/PMI 消费未实现。

---

## 8. 回滚与发布

- **回滚方式**：v2 求值/写入默认 off；旧求值器保留只读兼容；旧 `number`/`expression` 字段
  继续可读；关闭 v2 后停止新写，不删除新字段；不做 schema downgrade。
- **迁移回滚**：表达式/单位迁移保留原文与物化值；变量 history 行迁移若已写行，回滚只能
  停止新写并保留只读模型（或经测试 down-migration）；不得声称可无损退回独立变量表。
- **数据兼容窗口**：至少 N-1 旧文档/旧客户端；未知高版本拒绝；跨版本 restore 拒绝或生成
  current head；旧公差 absent 视为 default。
- **产物/镜像 provenance**：shared/backend/web 同批；backend 产物 commit/digest 可查；无 native。
- **发布门**：AIRR Owner approved 2026-12-06 + 实现级 ADR/schema 评审 + 私有仓
  StandaloneDb/真栈证据 + contract-freeze 更新；本 AIRR 不发布、不宣称 Gate。

---

## 9. 评审结论

- 复用矩阵完成：**是**（shared v1 求值器、web 数值字段、`@itwin/core-quantity`、私有 backend
  权威求值/物化、QuerySpec、map-harness params 语料）
- 跨仓影响明确：**是**（shared/web/backend；editor/viewer 预期无改；native 不改）
- P0 例外已登记：**否**（不申请新例外；X-05/X-11/X-15 为实现既有债务）
- ADR：**需要**（ADR-MAP-04 已批准契约；仍需实现级 ADR + ADR-0020 边界修订/迁移评审）
- Owner 签字：**chenjinxian / Approved 2026-12-06（owner-acting；非附条件批准）**
- 结论：**Approved 2026-12-06**（实现就绪基线；不等于实现完成/release/Gate）
- ARB/Security/Legal：未独立签字；许可项保持 blocked。

### 9.1 待决/开放问题（批准后保持 open，转实施待解项；不得用实现绕过）

1. **`Any` 类型冲突**：当前 `VariableType = "length"|"angle"|"number"|"any"` 且 web
   `feature-expression-field.ts` 的 length/angle 类型门接受 `"any"`；ADR-MAP-04 §2.4 要求
   Any 暂 `unsupported/needs-review` 并 fail-closed。需 Owner/ARB 选择“修订 ADR-MAP-04 允许
   只读透传”或“收紧实现并迁移旧 Any 变量”，不得静默二选一。
2. **变量 history 行 vs 当前整表元素**：ADR-0020/现有实现是 `updateVariables` 整表覆写；
   ADR-MAP-04 要求 history 行且位置影响下游。该迁移涉及 backend schema、undo、dirty closure
   与 WP-08，不是 additive 字段；需单独实现计划与旧数据唯一映射规则。
3. **ADR-MAP-04 vs ADR-0020 表达式语义**：v1 是纯算术、固定 mm/度；v2 增加函数/幂/`%`/单位/
   三角以度。旧表达式不得被静默重新解释；必须版本化 reader/writer 与迁移报告。
4. **paramsVersion/manifest 冻结顺序**：当前无 per-feature/sketch paramsVersion；在 ParamValue
   与字段元数据稳定前，**不得冻结 manifest/schema/ports**（program §5 单行道）。
5. **core-quantity 依赖位置**：`apps/web` 已 link `@itwin/core-quantity`，但 shared 尚未依赖；
   若把单位换算适配器放 shared，需登记 link/构建顺序（shared → editor → viewer → web）并核对
   lockfile；若放两端各自适配，存在语义漂移风险，需 conformance 测试。
6. **私有 backend 访问限制**：本 AIRR 只做类别级评审；字段 schema、变量 history 行、缓存键
   与迁移必须在私有仓评审并回填受控证据指针（公开仓不写私有路径/native 证据）。
7. **Tolerance 消费域后置**：drawing/PMI 只共享 DTO，不在本 AIRR 实现；草图适用性规则与
   `precision:"workspace"` 的持久位置需 Owner/CCB 明确，避免三域各造默认。
