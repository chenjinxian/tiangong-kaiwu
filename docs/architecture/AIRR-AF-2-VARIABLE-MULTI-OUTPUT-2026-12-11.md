# AIRR — AF-2 Variable Canonical Rows / Multi-Output Features（variable canonical 行与多输出特征）

> **状态：Proposed / Owner-directed implementation（2026-12-11；default off /
> test-only；未签、未启用、未迁移）。本文件不是 AIRR/ADR 正式批准、不是接口
> 冻结、不是 CCB/ARB 签字、不是证据、不是实现完成、不是产品启用、不是
> Gate/Stage/release 变化。**
>
> Owner 2026-12-11 “全部批准，继续完成全部任务”指令已由
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
> 解释并记录；其中第 2 项即本切片：**variable canonical 行与多输出先 AIRR/
> 设计；实现仅 default-off/test-only；多输出求值器不在本波硬塞进现有单输出
> 链**。本文件是该切片的 AIRR 与后续 CCB/ARB 受理输入；**variable canonical
> 行与多输出特征均未实现、未启用**；本文件不代签、不登记 CCB、不冻结任何
> 类型/RPC/schema/错误码/导出面。
>
> 本文件**不迁移/不回填、不产品启用、不改变 v1 默认、不改变
> `getHistoryTree`/`HISTORY_TREE_READ_MODE=off` 默认、不改变当前单输出产品
> 求值链**。任何 public 契约变更（shared 类型/导出面/RPC/schema 常量/错误码/
> freeze/bundle）必须另立 CCB/ARB 并按流程签署；本文件不新增错误码。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。**
>
> 日期：2026-12-11
>
> 依据：
> - [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)（Owner 指令；default-off/test-only）
> - [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)（D-TR-1..10；IT-1/IT-2/IT-3；feature-only 首切片）
> - [`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)（sketch owner/ports/input 边另立；不并入本文件）
> - [`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)（D-BLITE-1..4；feature-only canonical；既有行零分配/不回填）
> - [`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)（1.0.6 feature-only canonical；variable 不写 canonical row）
> - [`AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`](./AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md)（端口/输出/revision 形状；definition 权威候选；X-33 迁移窗口）
> - [`AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`](./AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md)（单一执行权威；DAG 只做 dirty/失效；EDE 仅存储/通知）
> - [`AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`](./AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md)（DB-02/DB-03/DB-08；DB-03/D2 definition 权威分支 A）
> - [`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)（R2 精确版本门另立；未实现）
> - 只读源码锚点（不是证据/冻结清单）：
>   `luban-cad/packages/shared/src/modeling/history-contract.ts`、
>   `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
>   `history-storage-mapping.ts`、`params.ts`、`param-eval.ts`、
>   `feature.ts`、`feature-definition-v1.ts`、
>   `feature-manifest-runtime.ts`、`feature-executor.ts`、
>   `feature-port-read.ts`、`output-revision.ts`、`identity.ts`、
>   `identity-v2.ts`、
>   `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`；
>   web 只读事实锚点：`luban-cad/apps/web/src/modules/part-studio/internal/variables.ts`、
>   `internal/modeling-field-contract.ts`、
>   `hooks/usePartStudioVariables.ts`

---

## 0. 结论摘要（未批准）

1. **Variable canonical 行是新设计切片，不是现有 JSON 表的读时投影。** 产品
   变量写面仍是 `updateVariables` 整表覆写、读面 `getVariables`；`VariableDto.id`
   是客户端派生的 `vN`，`VariableDto[]` 没有树内 `orderKey`/`historyPosition`。
   shared 另有 `ParamVariableRow`（optional `id`、必填 `historyPosition`）与
   `param-eval.ts` 的可见性/依赖/循环语义，但它不是产品变量存储路径。设计上
   推荐：**稳定 `variableId` + 与 feature 共享的持久 `historyPosition` +
   owner-less 行（无 feature owner、无输出端口）**；expression 依赖先由参数域
   按可见历史求值，不硬塞进现有 `HistoryRowInputRef`。
2. **多输出是端口模型与执行模型的分别决策，不能在现有单输出产品链里“顺手”
   打开。** 定义/读面已有 `FeatureDefinitionPortV1`（role 权威候选）、
   `FeatureManifestOutputV1`（kind/cardinality，无 role/revision）、
   `FeatureOutputPort`（无 role）、`HistoryPortV1` 与 S2-02 显式端口规则；
   参考执行器 `feature-executor.ts` 能校验多个声明端口，但只是 reference-only，
   字符串 revision 不是 canonical。设计上推荐：**definition 层单一 role
   权威（S5-03）、显式端口/单生产者、行级原子多端口求值、per-port
   `OutputRef`/revision**；多输出求值器的正式实现另立切片，不在本波改
   产品单输出链。
3. 两条线都保持 **default off / test-only、无迁移/无回填、无 v1 默认变化、
   无产品入口、无第二执行器/undo/树**。CCB 本文件不登记，待 V-1..V-3、
   O-1..O-5 设计决策明确后再按流程受理；任何 public 契约变更另立 CCB/ARB。

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 variable canonical 行与多输出特征的 AIRR 草案（Proposed）**：为
  variable 行的身份、顺序、owner/ref 与依赖语义，以及多输出特征的端口
  role/cardinality/输出 ref/evaluator 边界给出可逐项决策的设计、推荐与
  验收前置。
- **Owner-directed 的 default-off/test-only 设计边界**：Owner 指令只允许
  “先 AIRR/设计；实现仅 default-off/test-only”；本文件不实现、不导出、
  不接 RPC、不改 backend/web、不改任何 flag 默认。
- **CCB/ARB 的后续受理输入**：本文件给出决策点、复用矩阵、跨仓影响、
  兼容/回滚/许可与测试计划；**未登记 CCB**，不构成受理或签署。
- **诚实边界记录**：明确“现有 JSON 变量表没有稳定 variableId/
  historyPosition”“`VariableDto.id` 不是 canonical 身份”“variable 行没有
  输出端口，不能用 `HistoryRowInputRef` 伪造依赖边”“多输出不能在单输出
  evaluator 里静默半开”“per-feature revision 不是 per-port revision”
  等红线。

### 1.2 本文件不是什么

- **不是批准/冻结**：不批准 V-1..V-3、O-1..O-5，不冻结任何 shared 类型/
  RPC/导出面/schema 常量/错误码/`interfaceVersion`，不更新 freeze/bundle/
  `INTERFACE-FREEZE-MATRIX.md`。
- **不是实现**：本文件不含 variable canonical 行、多输出端口、evaluator、
  validator、parser、flag、RPC 或测试代码；未运行任何测试/构建/真栈/发布
  命令。
- **不是证据**：不包含测试计数、真栈结果、覆盖率或发布产物；B-lite 与
  C shadow 的结果只作为类别级输入。
- **不是迁移/回填**：不授权旧变量 JSON 表回填、不迁移旧文档、不做
  `VariableDto.id → variableId` 映射、不改写任何历史数据。
- **不是产品启用**：不改变 v1 默认、不启用 v2/typed rows、不接产品树/
  FeatureTree/store、无用户可见入口、不发布。
- **不是新契约**：本文件不新增错误码、不新增 RPC 方法、不 bump
  `interfaceVersion`、不改变 `getFeatureTree`/`getVariables` 语义。
- **不是 CCB/ARB 签字**：未登记 CCB 条目；Owner 指令不是 CCB/ARB 签署。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2/typed rows/多输出能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；CCB/ARB 2026-12-11 已签、未发布、未启用） |
| `getHistoryTree` | 1.91 声明；backend default-off；typed rows 仅 B-lite feature-only default-off；未产品可用 |
| B-lite | 1.0.6 私有 schema feature-only canonical；mixed = canonical feature + 显式 legacy sketch；**variable 不写 canonical row**；未发布/未回填 |
| sketch owner 1.92 | 另立 AIRR（Proposed）；本文件不依赖其实现状态，也不改变其语义 |
| variable canonical 行 | **未实现、未启用、未迁移**；产品仍是 JSON 表 `getVariables`/`updateVariables` |
| 多输出特征 | **未实现、未启用**；产品求值仍是单输出/隐式 `main`；定义/读面 schema 切片不等于产品能力 |
| FeaturePort/OutputRevision | WP-03 仍属 **Proposed/Pending**；X-33 interim 未迁移 |
| 发布 | 无 release；1.91/1.92 均未发布、未配对 |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / Owner-directed implementation** | 设计提案 + Owner 指令允许 default-off/test-only 准备与实现；本文件只做设计 | AIRR 正式批准、CCB/ARB 签收、接口冻结 |
| **default off / test-only** | 新能力由 flag 关闭；只在测试/隔离真栈使用 | 产品启用、已实现证据 |
| **canonical variable row** | 未来版本化、持久身份/顺序/依赖语义的变量历史行 | 当前 JSON 表读时投影、现有 `ParamVariableRow` 直接升格 |
| **multi-output** | 一个 feature 行声明并产出多个具名端口 | 多端口 schema 校验、参考执行器、多个 FeatureOp |
| **per-port revision** | 每个逻辑输出 `(scope, featureId, portId, instancePath?)` 的正整数 revision | 历史 revision、`journalSeq`、`rowsHash`、字符串参考 revision |
| **fail-closed** | 缺身份/顺序/端口/revision/授权时显式不可用，不猜、不补、不降级 | 空结果成功、部分端口成功、静默回退 |

---

## 2. 背景与问题

### 2.1 Variable 现状

1. **产品写面是整表覆写、读面是 JSON 表**：`FeatureOp.updateVariables`
   接收 `VariableDto[]`，`getVariables` 返回 `VariableDto[]`；`VariableDto`
   是 `{id, name, expression, type?, description?}`，没有 `historyPosition`/
   `orderKey`/依赖边。整表覆写意味着行的“顺序”就是数组顺序；没有树内
   持久位置。
2. **`VariableDto.id` 不是稳定 design 身份**：web `variables.ts` 的
   `nextVariableId` 生成 `v1`、`v2`…；这是客户端整表编辑的行键，不是命名
   服务分配、跨会话/跨复制稳定的 `variableId`。删除后空洞可能被复用，不能
   作为跨行引用或 undo/redo 后的持久身份。
3. **shared 已有参数域 variable-row 契约，但不是产品存储路径**：
   `params.ts` 的 `ParamVariableRow` 有 optional `id?: string`、必填
   `name`/`type`/`expression`/`historyPosition`（非负整数）/`paramsVersion`；
   `param-eval.ts` 把变量当作历史行：可见性 `historyPosition <= cutoff`、
   按 `historyPosition` 排序、重名 fail-closed、未知/未来引用不搜索、循环
   带引用链；`QueryVariableRow` 保持不透明。但这些契约没有接到
   `getVariables`/`updateVariables` 的 JSON 表，也没有被 B-lite 写成
   canonical row。
4. **canonical history 的 variable 行没有 owner/输出**：`HistoryRow` 允许
   `rowKind='variable'` 且 `featureInstanceId` 可缺省；`outputs.length > 0`
   才要求 `featureInstanceId`。S2-01 把 variable 纳入读投影 kind，但
   variable 行没有 feature owner、没有输出端口。`HistoryRowInputRef` 要求
   `sourceRowId` + `portId` 且必须命中源行输出端口，因此**现有 canonical
   输入边无法表达 variable→variable 的表达式依赖**（`#name`）。
5. **存储映射已有 `VariableRow` 锚点**：`history-storage-mapping.ts` 把
   logical `variable`/`queryVariable` 映射到独立的 `VariableRow` 锚点
   （`variableKind`），不是 Feature 行；这为未来 canonical variable 行提供
   了存储判别式，但当前 B-lite 不写 variable canonical row。

### 2.2 多输出特征现状

1. **定义层已有两套候选形状**：
   - `feature-manifest-runtime.ts` 的 `FeatureManifestOutputV1`：
     `{portId, kind: body|sheet|curve|plane, cardinality: one|many}`，无
     role、无 revision；当前 checked-in manifest 的 **21/21** 输出都是
     `{portId:"main", kind:"body", cardinality:"one"}`。
   - `feature.ts` 的 `FeatureOutputPort`：`{portId, kind: BodyKind,
     bodySet{min,max}, revision: OutputRevisionRule}`，无 role。
   - `feature-definition-v1.ts` 的 `FeatureDefinitionPortV1`（S5-03）：
     `{portId, kind: logical, cardinality: one|many, role: main|additional}`，
     role 由“单输出或 `portId==="main"`”推导；同一定义多 `main` 以
     `feature-definition/multiple-main-ports` 拒绝。
2. **读面已有端口投影**：`history-schema.ts` 的 `HistoryPortV1`
   `{featureId, featureIdKind, portId, revision, kind, cardinality, role}`；
   canonical 行端口 owner 只能是 `featureInstanceId`（`port-owner-mismatch`）；
   单输出必须恰一个 `main`（`single-output-requires-main`）；多输出最多
   一个 `main`（`multiple-main-ports`）。`history-ports.ts`（S2-02）要求
   多输出显式端口 spec、`row.outputs` 顺序、portId 语法、`main` 保留字与
   单生产者；多输出允许零 `main`（D-R5 未决，不强制）。
3. **参考执行器不是产品多输出能力**：`feature-executor.ts` 可按
   `outputSpecs` 校验多个 `producedPorts` 并生成多个 `EvaluatedOutputRef`，
   但它是 reference executor：`outputRevision` 是字符串
   （`featureId:portId:revN`/`ca:<hash>`/`v<def>.p<params>`），不是 canonical
   正整数 revision；`FeatureOpResult` 只有 `featureId?`/`sketch?`，没有
   类型化 outputs/ports；产品 ordered evaluator 仍是单输出/隐式 `main`。
4. **Split/Mirror 仍未决**：D-R5（Split 双侧 / Mirror new-body 端口语义）
   未批准；S2-02 只给通用 schema 规则，不定义具体角色。
5. **sketch 输出端口另立**：sketch region/curve/wire/point 端口与
   feature→sketch 输入边属于 shared 1.92 sketch owner AIRR；本文件只处理
   feature 多输出，不把 sketch 端口混入。

### 2.3 目标

1. **Variable canonical 行**：定义稳定身份（variableId）、顺序
   （historyPosition 与显示序）、owner/ref（无 feature owner）与表达式
   依赖语义；明确与现有 JSON 表、`ParamVariableRow`、`param-eval.ts` 的
   复用边界。
2. **多输出特征**：定义唯一端口模型（definition/read/ref）、role/
   cardinality/主输出规则、per-port revision 与 evaluator 执行/事务/undo/
   fault 边界；明确不在现有单输出链硬塞。
3. **保持当前产品路径零变化**：`getVariables`/`updateVariables`/
   `getFeatureTree`/`FeatureOpResult`/v1 写路径不变；不迁移、不回填、
   不启用。
4. **为后续 CCB/ARB 提供逐项决策**：V-1..V-3、O-1..O-5 每条给推荐/
   理由/待批准；本文件不代签。

### 2.4 验收标准（本文件与后续切片）

- **本文件（文档级）**：范围/非目标、只读事实、V-1..V-3/O-1..O-5、复用
  矩阵、跨仓影响、兼容/回滚/许可、测试计划、开放问题与不宣称完整；不改
  任何代码/测试/配置/freeze/bundle/CCB。
- **后续 shared 实现（若批准；default off/test-only）**：additive 类型/
  validator 只在新 schema 版本下接受 variable canonical 行/多输出端口；
  旧类型/旧 validator 语义不被静默改写；旧 fixture 逐字兼容；负例
  fail-closed；不接产品树、不改 RPC 默认、不改 `getFeatureTree`/
  `getVariables`。
- **后续私有映射（若批准；另立私有 ADR/记录）**：只在新的、可判定的
  持久身份/顺序/端口/revision 存在时投影；无回填；读零写；同 `EditTxn`；
  隔离真栈证据按 E2/E3 记录。

---

## 3. 范围与非目标

### 3.1 范围

| 面 | 内容 | 状态 |
|---|---|---|
| **V-1 variable identity** | 是否引入稳定 `variableId`；与 `VariableDto.id`（客户端 `vN`）/`ParamVariableRow.id?` 的关系；分配权威；跨 rename/reorder/undo 稳定性 | Proposed |
| **V-2 variable order** | canonical 顺序（创建序/依赖序/共享 `historyPosition`）；显示序 vs 执行序；可见性 cutoff；insert/reorder 语义；legacy 数组序边界 | Proposed |
| **V-3 variable owner/ref** | variable 行无 feature owner；`outputs: []`/`ports: []`；expression deps 如何表达（不伪造输出端口）；rename/未知/循环语义；`queryVariable` 延后 | Proposed |
| **O-1 multi-output port model** | role 权威、portId/cardinality/kind、主输出规则、单生产者、`OutputRef` 身份；Split/Mirror 建议（D-R5 未决） | Proposed |
| **O-2 OutputRevision per-port vs per-feature** | per-port canonical revision；X-33 interim/迁移窗口；单输出 identity map；多输出旧 binding fail-closed | Proposed |
| **O-3 evaluator 边界** | 单输出→多输出的执行/事务/undo/fault 语义；单一 ordered evaluator；行级原子；不硬塞现有链 | Proposed |
| **O-4 兼容/fail-closed** | 旧文档/旧客户端/旧 fixture；feature-only 边界；mixed；R2 精确版本门协作 | Proposed |
| **O-5 测试/证据/回滚** | shared/私有/真栈/负例/旧 fixture；E0–E4；flag off/删除模块/additive forward-fix | Proposed |

### 3.2 非目标（本文件明确不做）

- **产品启用**：不改变任何 flag 默认、不接 `FeatureTree`/`store`/UI、
  不形成第二棵产品树、无用户可见入口。
- **实现**：不写 variable canonical 行、不写多输出 evaluator、不改
  `FeatureOpResult`、不新增 RPC、不新增 shared 导出。
- **回填/迁移**：不迁移旧变量 JSON 表、不把 `VariableDto.id`/`ParamVariableRow.id`
  映射为 canonical `variableId`、不重写旧文档、不执行 schema 迁移。
- **v1 默认改变**：`getVariables`/`updateVariables`/`FeatureOp`/单输出
  求值/`getHistoryTree` default off/`HISTORY_TREE_READ_MODE=off` 均不变。
- **第二执行器/第二 undo/第二树**：不新增多输出执行器、per-port
  FeatureOp、异步投影、第二套 dirty、第二套 undo 或第二棵历史树。
- **把实例/BOM/图纸塞进内核**：多输出仍属于 feature 端口/行求值边界；
  实例、Mate、BOM、工程图投影、文件转换不在内核或本切片。
- **不在现有单输出链硬塞**：多输出不靠“多跑几次单输出 FeatureOp”或
  “读时合成端口”实现；正式实现必须另立切片。
- **新契约**：不新增错误码、不冻结版本、不改 freeze/bundle/矩阵、不登记
  CCB、不发布。

---

## 4. 只读事实与源码锚点

> 以下为只读事实（公共仓可核对）；代码锚点是事实来源，不是证据、冻结
> 清单或实现声明。

### 4.1 canonical history / row / port

- `history-contract.ts`：
  - 9 类 row kind（`feature/sketch/plane/variable/queryVariable/
    compositePart/derived/mateConnector/directEdit`）、5 态
    （`active/pending/faulted/suppressed/rollback-clipped`）。
  - `HistoryRow` 的 `featureInstanceId` 可选；`feature`/`directEdit`/
    `mateConnector`/`compositePart` 四类强制；`outputs.length > 0` 也必须
    有 `featureInstanceId`（`history/missing-feature-instance-id`）；
    output owner 必须等于行 owner（`history/output-owner-mismatch`）。
  - `HistoryRowInputRef` 要求 `inputId`/`sourceRowId`/`portId`；
    `expectedOutputRevision` 可选（省略=同序求值）；跨行校验要求源行存在、
    源端口存在、源行在历史序前、源输出有效（`unknown-source-row`/
    `unknown-source-port`/`forward-reference`/`source-output-invalid` 等）。
  - `historyPosition` 是唯一正整数执行序；`validateHistoryRows` 拒绝重复
    position（`history/duplicate-position`）；reorder 只改 position。
  - `OutputRef = {scope, featureId: FeatureInstanceId, portId,
    outputRevision: OutputRevision, kind: BodyKind, bodySetId?,
    instancePath?}`；`outputRevision` 是正整数（`1..2_147_483_647`），不是
    身份/内容哈希/历史位置。
- `history-schema.ts`：
  - S2-01 读投影只含 `feature/sketch/plane/variable`，其余 5 类显式
    deferred；`HistoryTreeRowV1` = canonical row + display-only
    `treeIndex` + `ports`；`treeIndex` 可重复且不改执行序。
  - `HistoryPortV1` 的 canonical owner 只能是 `featureInstanceId`
    （`history-schema/port-owner-mismatch`）；`legacyStableId` 只用于显式
    legacy 投影。
  - 单输出行投影必须一个 `main`（`history-schema/single-output-requires-main`）；
    多 `main` 拒绝（`history-schema/multiple-main-ports`）。
- `history-ports.ts`（S2-02）：
  - 多输出必须显式声明每个端口（`multi-output-requires-explicit-ports`）；
  - canonical 端口顺序 = `row.outputs` 顺序（`port-order-mismatch`）；
  - `portId` 语法：非空、≤64、无空白/控制字符、非 `Object.prototype`
    键、非裸数字索引（`invalid-port-id`）；
  - `portId:"main"` 只允许 `role:"main"`（`port-role-conflict`）；
  - 多输出允许零或一个 `main`；零 `main` 是 D-R5 未决下的显式选择。
- `history-tree-read.ts`：
  - `HistoryTreeReadResultV1` 分离 canonical rows/deferredRows/legacyRows；
  - legacy sketch/plane/variable 行没有合成体端口；legacy feature 行合成
    legacy `main`（revision=1，仅读时占位）。

### 4.2 变量域

- `params.ts`：
  - `ParamVariableRow`：`{kind:"variable", id?: string, name, type:
    length|angle|number|any-readonly, expression: PersistedExpression,
    historyPosition: number(>=0), paramsVersion: number(读取支持 1|2),
    description?}`；
    `id` 可选、非空字符串，但**不是品牌化稳定 ID**；
  - `PersistedParamVariableRow`：wire 只接受 legacy `"any"`；
  - `QueryVariableRow`：name + opaque `query` + `historyPosition` +
    `paramsVersion`；
  - `parsePersistedVariableRow`/`validateVariableRowForWrite` 等是共享参数
    契约的严格解析入口，已从 `modeling/index.ts` 公开导出。
- `param-eval.ts`：
  - 变量是历史行：可见性 `historyPosition <= cutoff`；按
    `historyPosition` 排序后用表内 index 稳定 tie-break；
  - 数值/查询变量共享名称空间；可见重名 fail-closed（`duplicateName`）；
  - `#name` 引用按可见历史解析；未知/未来引用不搜索；循环带引用链
    （`cycle`）；`any-readonly` 不参与数值；查询变量在数值表达式中拒绝；
  - `paramsVersion > 2` fail-closed；行 `paramsVersion` 高于文档声明
    fail-closed；L2<=L1 共存可读；
  - rowId fallback 为 `variable:${index}`/`queryVariable:${index}`（读时
    确定性诊断身份，不是持久身份）。
- `history-storage-mapping.ts`：
  - logical `variable`/`queryVariable` → BIS `VariableRow` 锚点，
    `variableKind` 分别为 `variable`/`queryVariable`；不是 Feature 行。
- 产品写/读面：
  - `LubanFeatureRpcInterface.ts`：`VariableDto{id: string, name,
    expression, type?, description?}`；`FeatureOp.updateVariables` 整表
    覆写；`getVariables` 只读；没有 `historyPosition`/树内 orderKey；
  - web `variables.ts`：`nextVariableId` 生成 `v1`/`v2`…（客户端行键）；
  - web `modeling-field-contract.ts`：`VariableDto[]` 没有
    `historyPosition`，legacy 适配用数组下标作为确定性位置/可见性截断；
  - web `usePartStudioVariables.ts`：以 `getVariables` 回包为读面，禁止
    旧 scope 表覆盖新 scope。
- B-lite 证据（类别级）：feature-only canonical；sketch 仅显式 legacy 行；
  **variable 不写 canonical row**。

### 4.3 多输出域

- `feature.ts`：
  - `FeatureOutputPort{portId: PortId(string), kind: BodyKind,
    bodySet{min,max}, revision: OutputRevisionRule}`；无 role；
  - `OutputRevisionRule = increment-per-evaluation | content-addressed |
    stable-per-version`（策略，不是数值）；
  - `ProducedPort{portId, outputRevision: string, bodySetId?}` 是 op-result
    记录，字符串 revision 不是 canonical 正整数。
- `feature-definition-v1.ts`：
  - `FeatureDefinitionPortV1{portId, kind: body|sheet|curve|plane,
    cardinality: one|many, role: main|additional}`；role 由“单输出或
    `portId==="main"`”推导；多 `main` 拒绝；重复 `portId` 拒绝；
  - `FEATURE_DEFINITION_V1_SCHEMA_VERSION='feature-definition/1'`，
    internal schema 版本，不是 RPC 版本。
- `feature-manifest-runtime.ts`：
  - `FEATURE_OUTPUT_KINDS = body|sheet|curve|plane`；
  - `FeatureManifestOutputV1{portId, kind, cardinality}` 无 role/revision；
  - checked-in manifest 21/21 为 `main/body/one`。
- `feature-executor.ts`（reference executor；非产品权威）：
  - 可按 `outputSpecs` 校验多个 `producedPorts`、拒绝未声明/缺端口/重复
    生产者/kind/cardinality 不符；
  - 产出 `EvaluatedOutputRef`（字符串 revision）；`reference-target.ts`
    才能在边界显式转换为 canonical `OutputRef`；
  - 不能据此宣称产品多输出可用。
- `feature-port-read.ts`（内部 test-only）：
  - `FeaturePortReadV1` 是 `HistoryPortV1` 的 type alias；
    `FeaturePortOutputReadV1` 是 `HistoryRowOutputRef` 的 alias；
  - 明确 definition 权威是 S5-03 `FeatureDefinitionPortV1`；manifest 只贡献
    kind/cardinality，不贡献 role/owner/revision。
- `output-revision.ts`：`OutputRevision` 是品牌化正整数（1..2_147_483_647）；
  当前注释为 monotonically increasing；WP-03 R-05 提出按策略非递减，
  待 CCB/ARB。
- `gs-feature-spi.ts`：GSP-P0 21 个 feature 输出的 `portId` 当前都是
  `"main"`，是 feature-local 镜像；多输出语义变更不得静默扩散到 GS wire。
- `LubanFeatureRpcInterface.ts`：`FeatureOpResult = {ok:true;
  featureId?; sketch?} | {ok:false; error}`，没有类型化 outputs/ports；
  `interfaceVersion` 工作树 1.91.0。
- WP-03：definition/runtime/read 三角色；`OutputRef` 唯一 canonical
  运行时引用；`HistoryPortV1` read target；X-33 interim 是 per-Feature
  最近成功 revision + 文档级单调 sequence，只有隐式 `main`；迁移窗口未
  批准。
- D-R5：Split 双侧 / Mirror new-body 端口 role/cardinality 未决；S2-02
  零 `main` 是显式保留，不是 Split/Mirror 语义批准。

### 4.4 当前产品边界（必须如实保留）

- 变量仍是 JSON 表整表覆写；无 persistent variableId/orderKey/
  historyPosition/依赖边。
- 产品 ordered evaluator 单输出；多输出只在 shared schema/参考执行器
  层面有形状与校验，不是产品能力。
- B-lite feature-only canonical；sketch 1.92 另立；variable 不写 canonical
  row；旧文档不回填。
- `getHistoryTree` default off；typed rows 未产品启用。
- R2 精确版本门未实现；新 DTO/字段到达旧客户端的保护未建立。

---

## 5. 选项与推荐总览

| ID | 决策点 | 推荐（未批准） | 待批准 |
|---|---|---|---|
| **V-1** | variable identity | 引入稳定 `variableId`（命名服务分配；仅新写；旧表不回填）；不复用客户端 `vN`/`ParamVariableRow.id?` 作为 canonical 身份 | Owner/CCB/ARB（品牌、分配权威、是否 rowId 足够） |
| **V-2** | variable order | 与 feature 行共享持久 `historyPosition`（唯一正整数；reorder 同事务重编号）；`treeIndex` 仅显示；依赖序只由 DAG/evaluator 计算 | Owner/CCB/ARB（共享/独立序列、作用域、insert/reorder） |
| **V-3** | variable owner/ref | variable 行 owner-less、无 outputs/ports；expression deps 先由参数域按可见历史求值，不塞 `HistoryRowInputRef`；若未来需要 canonical 依赖边，另立 additive `VariableDependencyRefV1` | CCB/ARB（依赖边是否必需、pin、rename 语义） |
| **O-1** | 多输出端口模型 | S5-03 `FeatureDefinitionPortV1` 为唯一 role 权威；manifest 只贡献 kind/cardinality；`HistoryPortV1` 为 read；显式端口、单生产者、`row.outputs` 顺序、单/多 main 规则 | CCB/ARB（definition 权威最终收口、D-R5、Split/Mirror、kind/cardinality 扩展） |
| **O-2** | OutputRevision 域 | per-port canonical revision（每个逻辑输出）；per-Feature 仅 legacy/interim；迁移窗口仅单输出 identity map；多输出旧 binding fail-closed | CCB/ARB（推进策略、分配器、X-33 迁移、窗口） |
| **O-3** | evaluator 边界 | 单一 ordered evaluator；行级原子多端口求值；一个 FeatureOp/操作组；全有或全无；undo 同路径；DAG 唯一 dirty；不在单输出链硬塞 | ARB/CCB + 私有 backend（事务、fault、undo、性能） |
| **O-4** | 兼容/fail-closed | 旧文档/旧 fixture 逐字兼容；新行仅新写；未知字段/版本 fail-closed；feature-only 仍是当前 canonical 边界；R2 精确版本门另立 | CCB（schema/read 版本、旧客户端行为、边界） |
| **O-5** | 测试/证据/回滚 | shared 单测/契约/负例/旧 fixture + 私有 StandaloneDb/隔离真栈 default-off；E0–E4 分级；flag off/删除模块/additive forward-fix | Owner/CCB（证据分级、真栈前置、回滚演练） |

---

## 6. 决策点

> 每条给出推荐、理由、待批准点。**推荐不是决定**；未获批准前不得实现任何
> variable canonical 行或多输出产品语义。本文件不新增错误码；下文的失败
> 语义只引用既有码或描述为“既有/内部诊断”，新词表由 CCB 另行裁定。

### 6.1 V-1 variable identity

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 引入稳定 `variableId`（品牌化/不透明，命名服务分配；跨 rename/reorder/undo 稳定；仅新写，旧表不回填） | 跨行依赖、外部引用、rename 不丢身份；与 `FeatureInstanceId` 同一分配纪律 | 新品牌/新分配面；`VariableDto`/`ParamVariableRow` 现有 id 不是它，需显式边界 | **推荐**（未来 additive 版本；本文件不实现） |
| B | 只用 canonical `rowId` 作为变量身份 | 不新增品牌；`HistoryRow` 已有 rowId | rowId 是行/读名，不是 design 身份；外部引用/rename 需要额外解析；跨行依赖表达弱 | 可接受备选（若 CCB 认定 rowId 足够） |
| C | 用变量 `name` 作为身份 | 与表达式 `#name` 直观一致 | 重命名是已有操作；历史上重名/未来重名；name 不是持久身份 | **拒绝** |
| D | 用客户端 `vN`/数组下标作为身份 | 无需新分配 | 客户端派生、可复用空洞、非持久；不是命名服务身份 | **拒绝** |

#### 推荐

- **引入稳定 `variableId`**：命名服务分配、持久、不可由数组位置/名称
  派生；跨 rename、reorder、undo/redo、复制/重开稳定。
- 现有 `VariableDto.id`（客户端 `vN`）与 `ParamVariableRow.id?`（可选
  字符串）**不是** canonical `variableId`，不得静默升格；若未来 CCB 选择
  复用 `ParamVariableRow.id`，必须先把它品牌化、明确分配/持久/迁移语义，
  并作为新 schema 版本变更处理。
- canonical variable 行同时保留 `rowId`（行/读身份）与 `variableId`
  （design 身份）；引用/依赖使用 `variableId`；`rowId` 不用于跨文档语义。
- **无回填**：旧 JSON 表行保持 legacy，不分配 `variableId`；只有新写且
  启用 canonical 路径时才分配。

#### 理由

- 变量名可重命名、可删除/重建；客户端 `vN` 只是整表编辑行键；数组位置
  不稳定。稳定 `variableId` 是表达式依赖、外部引用、rename 后不丢身份
  的最小前提。
- `rowId` 是 document-scoped 行名，不是 design 身份；只靠 rowId 会把
  存储/读身份与设计身份混在一起。若未来不需要跨行/外部引用，B 可作为
  CCB 的简化选项，但必须显式记录。
- 命名服务分配与 B-lite 的 `FeatureInstanceId` 策略一致（D-BLITE-1：
  新行经 Naming 分配，既有行零分配/不回填）。

#### 待批准点

- `variableId` 的品牌/字段名/分配权威（Naming vs 参数域）与持久化承载
  （私有 BIS schema 另立 ADR）。
- 是否接受 `rowId` 作为唯一身份（B），从而不引入第二品牌。
- 是否/如何与 `VariableDto.id`、`ParamVariableRow.id` 对齐（推荐不对齐，
  仅显式边界转换；任何 DTO 变更另立 CCB）。
- 跨文档/外部引用是否需要 `variableId`；删除/重建/复制语义。

### 6.2 V-2 variable order

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 与 feature 行共享持久 `historyPosition`（唯一正整数；variables 是历史行）；`treeIndex` 仅显示；依赖序由 DAG/evaluator 计算，不持久化 | 单一执行序；与 `param-eval.ts` 的 visibility cutoff 一致；支持变量与 feature 交错；reorder 语义统一 | 变量插入会重编号全局 position；需要同事务/reorder 规则 | **推荐** |
| B | 创建序（append-only）作为 canonical 顺序 | 简单、稳定 | 无法表达插入/交错；删除后位置语义弱；与历史树单一执行序不一致 | 拒绝作为 canonical |
| C | 依赖（拓扑）序作为 canonical 顺序 | 求值直观 | 依赖变化会改变“顺序”；独立依赖歧义；DAG 不是排序权威；undo/rename 不稳定 | **拒绝** |
| D | 独立变量顺序命名空间 | 不动 feature position | 两套执行序/两套树，跨类型依赖与显示歧义 | **拒绝** |

#### 推荐

- canonical 顺序 = **持久 `historyPosition`**，与 feature 行在同一文档/
  工作区有序历史中唯一；正整数、唯一；reorder 在同一 `EditTxn` 内重编号；
  `treeIndex` 只显示，不决定执行。
- **创建序不是 canonical order**；依赖序（表达式 DAG）由 DAG 计算 dirty/
  失效并由 evaluator 按 historyPosition 消费，**不**持久化成第二顺序。
- 表达式可见性沿用参数域语义：`historyPosition <= 求值 cutoff`；引用
  未来/不存在变量 fail-closed；循环 fail-closed（带引用链）。
- 变量与 feature 的显示可由 UI 分组，但显示分组不改变 `historyPosition`；
  若产品需要变量与 feature 交错显示，使用 `treeIndex`/display metadata，
  不得派生第二执行序。
- **legacy 边界**：旧 JSON `VariableDto[]` 的数组顺序只作为 legacy 读
  适配的确定性位置/可见性截断（web `modeling-field-contract.ts` 的现有
  约定），不升格为 canonical `historyPosition`，不重编号、不回填。

#### 理由

- `param-eval.ts` 已把变量定义为历史行并依赖 `historyPosition` 可见性；
  `HistoryRow` 的唯一执行序是 `historyPosition`；两套顺序会造成“显示/
  依赖/执行”三义。
- 依赖序由表达式内容决定，rename/编辑会改变；把它作为 canonical 顺序会
  使树顺序随表达式编辑抖动，违反“顺序稳定、内容可变”的历史模型。
- 独立变量序列会与 feature 行产生跨类型顺序问题（变量影响下游 feature
  参数），不符合单一 ordered history 目标。

#### 待批准点

- 变量与 feature 是否共享一个连续 `1..N` 序列，还是允许分组/分段但同一
  唯一 position 域；作用域（document/workspace）。
- 插入/删除/reorder 的重编号规则、是否要求连续、与 undo 的关系。
- 显示序（treeIndex）与执行序（historyPosition）的 UI 语义。
- 旧 JSON 表数组序的 legacy 读截断是否保留到 canonical 启用之后。

### 6.3 V-3 variable canonical row 的 owner/ref

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | variable 行 owner-less（无 `featureInstanceId`/`sketchId`）、无 outputs/ports；expression deps 由参数域按可见历史求值，不进入 canonical `inputs` | 忠实表达“变量不是 feature/端口”；不伪造输出；复用 `param-eval.ts` 语义 | canonical 树不显式携带变量依赖边；DAG/dirty 不能直接消费 | **推荐首切片** |
| B | 给 variable 行一个合成“value”输出端口 | 可复用 input/output 边 | `OutputRef` 要求 `FeatureInstanceId` + `BodyKind`；伪造身份/kind；污染 canonical | **拒绝** |
| C | 强行把 expression dep 塞进现有 `HistoryRowInputRef` | 复用现有边 | 该边要求源输出端口；variable 行无端口；会破坏校验/语义 | **拒绝（本波）** |
| D | 新增 additive `VariableDependencyRefV1`（名称仅为占位；sourceRowId + variableId + optional pin） | 显式依赖、可审计/失效传播 | 新 schema 版本/新校验；需要 CCB/ARB；循环/rename 语义需定义 | 条件备选（若依赖边必须 canonical） |

#### 推荐

- **variable canonical 行无 feature owner**：不得出现 `featureInstanceId`/
  `sketchId`；不得要求 `HistoryRow` 的 feature-owned 端口规则；`outputs:
  []`、`ports: []`；`rowKind='variable'`；身份 = `rowId` + `variableId`
  （V-1）。
- **不伪造输出端口**：变量不是 body/端口；不得用 `OutputRef` 的
  `kind:'point'`/`curve`/自定义 kind 冒充“变量值”；不得给 variable 行
  合成 `main` 端口。
- **expression deps 首切片不作为 canonical input 边**：`inputs: []`；
  依赖由参数域（`param-eval.ts` 的可见历史/引用/循环语义）在求值时解析并
  产生诊断；canonical 树不把 `#name` 依赖伪装成 `sourceRowId`/`portId`。
- 若后续 CCB/ARB 要求 canonical 依赖边（用于 DAG/dirty/失效展示），另立
  **additive schema 版本**的 `VariableDependencyRefV1`（名称仅为占位，最终由
  CCB/ARB 决定）：`sourceRowId`（源 variable 行）+ `variableId`（可选，
  若已分配）+ 可选 pin；不得复用
  `HistoryRowInputRef` 的端口字段；循环/未知/未来引用 fail-closed；rename
  后表达式中的旧名必须显式诊断，不静默改指。
- `queryVariable` 保持 deferred：不在本切片写 canonical row；其
  `VariableRow.variableKind` 映射已在 `history-storage-mapping.ts` 登记，
  但读/写路径不启用。

#### 理由

- `HistoryRowInputRef` 的语义是“源行输出端口 → 本行输入”；变量没有端口，
  硬塞会制造假端口/假身份，违反单一身份与 fail-closed。
- `param-eval.ts` 已有可复用的可见性/重名/循环/未知引用语义；首切片让参数
  域继续做变量求值，canonical row 只承载身份/顺序/状态，不复制第二执行
  语义。
- 依赖边如果成为 canonical 事实，必须可引用 `variableId` 而不是名称；
  否则 rename 会破坏边或产生静默重定向。

#### 待批准点

- 变量依赖边是否必须进入 canonical 行（A vs D）；若必须，新 schema 版本/
  错误词表/rename 语义由 CCB 决定。
- 变量行是否需要 `paramsVersion`/expression digest/revision pin；是否
  允许 `status` 扩展（如 expression 求值失败 = row faulted）。
- 变量重命名/删除对下游 feature 参数与表达式的影响与诊断；是否允许
  tombstone/rollback 语义。
- `queryVariable` 是否也走同一 owner-less 方案（当前 deferred）。

### 6.4 O-1 多输出 port 模型

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | definition 权威 = S5-03 `FeatureDefinitionPortV1`；manifest 只贡献 logical kind/cardinality；`HistoryPortV1` 为 read；`FeatureOutputPort` 不新增 role | 单一 role 来源；复用现有 definition/read 校验；manifest 不越权 | 需要冻结/导出 S5-03 类型或只读投影；D-R5 仍未决 | **推荐** |
| B | manifest 声明 role | 作者面直观 | 现有 manifest 无 role；会让 manifest 成为第二定义权威 | **拒绝** |
| C | 读面按“唯一输出/第一个”推导 role | 无定义依赖 | 猜测；与「定义不可用则显式失败」冲突 | **拒绝** |
| D | `FeatureOutputPort` 版本化后继新增 role，S5-03 退化为投影 | 公开定义契约直接声明 | 需 definition schema 版本化/迁移；与 A 二选一，不能双权威 | CCB 可选（与 A 互斥） |

#### 推荐

- **唯一 role 权威在 definition 层**：采用 AF-1 R1 DB-03/D2 默认分支 A
  （S5-03 `FeatureDefinitionPortV1`）；manifest `FeatureManifestOutputV1`
  只贡献 logical `kind`/`cardinality`，不贡献 role/owner/revision；
  `FeatureOutputPort` 保持无 role（除非 CCB 改判 D，且只能保留一个权威）。
- **端口身份**：`portId` 是 definition 声明的稳定字符串（≤64、非空、无
  空白/控制、非裸数字、非保留键）；不得由数组下标/序号派生。
- **端口集合/顺序**：一个行一个 `row.outputs` 顺序；每个 declared port
  恰一个 producer（`duplicate-port-producer` 拒绝）；多输出必须显式 spec
  （`multi-output-requires-explicit-ports`）；缺失/多余/顺序不符 fail-closed。
- **role/主输出**：
  - 单输出：恰一个 `main`（`single-output-requires-main`）；
  - 多输出：零或一个 `main`；多 `main` 拒绝；
  - `portId:"main"` 只允许 `role:"main"`（`port-role-conflict`）；
  - 零 `main` 合法，表示没有默认输出；下游必须显式绑定 portId；不得把
    “唯一输出”自动当 main。
- **kind/cardinality**：definition logical kind `body|sheet|curve|plane`
  按 WP-03 映射（`body→solid`、`sheet→sheet`、`curve→wire|curve`、
  `plane→plane`）；`point`/`mateConnector`/`composite` 暂不可由 manifest
  表达（fail-closed，版本化扩展另立）；`one→{1,1}`、`many→{1,null}`；
  `{0,...}`/`{n,...}` 需版本化 definition/manifest 扩展，不在本切片。
- **输出 ref**：canonical runtime 仍用 `history-contract.ts` 的
  `OutputRef`；身份 `(scope, featureId, portId, instancePath?)`；revision
  是 per-port（O-2）；read 用 `HistoryPortV1`；`FeaturePortReadV1` 只是
  内部 alias，不引入第二 port DTO。
- **Split/Mirror（D-R5 未决）**：建议 Split 两个显式 body 端口、零 `main`
  （双侧无天然主侧）；Mirror 源保留其现有端口、新 body 为 `additional`；
  最终由 D-R5/CCB 决定；本文件不实现、不命名最终 portId。

#### 理由

- 现有 manifest 21/21 无 role；`FeatureDefinitionPortV1` 是唯一已有 role
  的 definition 形状；读面 `HistoryPortV1` 已要求 role 来自定义（legacy
  例外带标记）。把 role 权威放在 definition 才能避免“manifest/运行时/读面
  各推导一套”。
- S2-02 已把显式端口、单生产者、顺序、portId 语法、main 规则做成 schema
  切片；多输出产品语义应复用它，而不是新增第二套端口规则。
- 零 `main` 与 Split/Mirror 未决必须显式保留；强制 main 会偷偷引入未批准
  的输出语义。

#### 待批准点

- definition 权威最终收口（A vs D）；若选 A，`FeatureDefinitionPortV1`
  及传递类型的导出/冻结或只读投影方式（WP-03 §3.4）。
- logical kind 映射确认；`point`/`mateConnector`/`composite` 的版本化
  词表扩展。
- cardinality 是否只允许 `{1,1}`/`{1,null}`；`{0,...}`/`{n,...}` 的版本化
  方案。
- D-R5：Split 双侧 role、Mirror 新体 role/命名、下游显式绑定规则。
- portId 保留字/命名空间（`main` 之外是否保留前缀）。

### 6.5 O-2 OutputRevision per-port vs per-feature

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | canonical revision 按逻辑输出 `(scope, featureId, portId, instancePath?)` 分配；per-port | 与 `OutputRef` 身份一致；多输出可独立失效/重算；read 可 pin | 需要文档级分配器与迁移窗口；旧 X-33 只有 per-feature | **推荐** |
| B | 保持 per-feature revision（所有端口共享） | 与 X-33 interim 一致 | 多输出下无法表达“某端口未变/某端口变”；read pin 粒度错误 | 仅 legacy/interim |
| C | per-feature `main` + per-additional revision | 兼容单输出习惯 | 混合语义/两套规则；main 不是所有定义的必然存在 | 拒绝 |

#### 推荐

- **per-port canonical revision**：每个逻辑输出
  `(scope, featureId, portId, instancePath?)` 一个正整数 revision；推进
  策略按 definition `OutputRevisionRule`：`increment-per-evaluation` 每次
  成功求值递增；`stable-per-version`/`content-addressed` 允许同版本/同内容
  复用同一 revision，因此跨求值**非递减**（不是每次严格递增）。严格递增
  备选由 CCB 决定（WP-03 R-05）。
- **per-feature revision 只作为 legacy/interim**：X-33 的文档级单调
  sequence + 每 Feature 最近成功 revision，只覆盖隐式 `main`；不是多输出
  canonical revision。
- **迁移窗口**：仅当旧 Feature 在迁移时恰好只有一个隐式 `main` 输出时，
  允许 `{featureId, R} → {featureId, "main", R}` 的 identity 映射并保留
  数值；任何多输出/端口无法唯一确定的旧 binding **不得猜测**，fail-closed，
  等待显式重新求值/绑定；id-map 必须持久、可审计、可回读；迁移后不得
  双写；interim 在窗口内只读，移除按 ADR 时间表。
- **域分离**：`OutputRevision` 不是 ordered-history `revision`、
  `journalSeq`、`rowsHash`、changeset index/row count；禁止互相代理/
  伪造 `revision:0`/空 hash。
- **本文件不改 `output-revision.ts`/不选严格 vs 非递减**；仅记录推荐与
  待批准点。

#### 理由

- 多输出的失效/重算/预览/pin 都是 per-port 的；per-feature revision 会把
  “一个端口变化”误报成“所有端口变化”，或反之。
- WP-03 已把 `OutputRef` 定义为 revision-pinned logical output，身份含
  portId；per-port revision 是该身份的自然粒度。
- X-33 interim 是已知的临时形状；单输出 identity 映射是唯一可判定的
  迁移路径，多输出旧 binding 没有可判定的端口，必须 fail-closed。

#### 待批准点

- 推进策略（非递减 vs 每次严格递增）与 `output-revision.ts` 注释/契约
  版本同步（WP-03 R-05）。
- 分配器归属（ordered evaluator vs 文档级 authority）与持久化承载。
- X-33 迁移窗口、id-map、回读/回滚 fixture、多输出旧 binding 的稳定失败
  表达（CCB 词表）。
- per-port revision 与 history revision/base 的关系（不代理、不混用）。

### 6.6 O-3 evaluator 单输出→多输出的执行/事务/undo/fault 语义

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 单一 ordered evaluator 在一次行求值中原子产出全部声明端口；per-port output/validity/revision；行级 fault | 单一执行权威；事务/undo 边界清晰；无半成功 | 需要 evaluator 正式改造/切片；性能/失败粒度需设计 | **推荐（后续切片；不在本波）** |
| B | 每个端口拆成独立 FeatureOp | 复用现有单输出路径 | 多个用户操作/undo 单元；部分成功；身份/事务边界破裂 | **拒绝** |
| C | 新增第二多输出执行器 | 不动现有链 | 第二执行器/dirty/undo；违反单一权威 | **拒绝** |
| D | 读时异步逐端口投影（eventual consistency） | 表面简单 | 设计/树不一致；未持久化权威；违反同事务 | **拒绝** |

#### 推荐

- **单一 ordered evaluator 仍是唯一执行权威**（AF-1 WP-01 D-03 A）；多输出
  是同一 evaluator 的一次行求值：读取行 `outputSpecs`，在一次逻辑求值中
  产出全部声明端口。
- **行级原子**：所有声明端口都产出才 `active`；任一端口缺失/失败 →
  整行 faulted（或既有状态语义），不得“部分端口 valid + ok”。非 active
  行不得暴露 valid output；last-healthy 只显示、不消费。
- **per-port 结果**：每个端口一个 canonical `OutputRef`（revision/kind/
  bodySet/instancePath）与 validity；read 投影 `HistoryPortV1`；端口顺序 =
  `row.outputs`。
- **事务/undo**：一个 FeatureOp/用户操作 = 一个逻辑 operation group/原子
  边界；投影/revision/journal 与设计 params 同事务；undo/redo 同 journaled
  路径；失败/取消零写；native `BriefcaseTxns` 可含多个物理 txn，但不得
  产生多个用户可见 undo 项。
- **dirty/失效**：DAG 是唯一 dirty/affected 计算权威；evaluator 只按
  `historyPosition` 消费，不自行推导第二 dirty、不重排执行。
- **不在现有单输出链硬塞**：本波不把多输出塞进现有产品 evaluator；正式
  实现另立切片，带 plan/digest/事务/undo/fault/证据；preview 与 commit
  共享同一 plan，preview 影子求值零写。
- **EDE 边界**：EDE 仅可选存储/通知，不执行、不决定 dirty/undo/cache/
  revision（D-02 A）。

#### 理由

- 多输出的用户语义是“一个特征产生多个结果”，拆成多个 FeatureOp 会产生
  多个 undo 项、部分成功和身份/事务边界问题；第二执行器会违反单一执行
  权威。
- 行级原子与现有 `HistoryRow` 的“非 active 行不得暴露 valid output”
  一致；per-port validity 允许显式表达单端口设备/失效，但不允许假成功。
- WP-01 已确定 DAG 只做依赖校验/失效，evaluator 按 historyPosition 消费；
  多输出不能改变该边界。

#### 待批准点

- 多输出 evaluator 的实现切片/计划/验收（另立 AIRR/ADR；不在本文件）。
- fault 粒度（整行 vs 单端口诊断）、partial 结果策略、repair/retry、
  last-healthy 语义。
- 事务边界（native tx vs journal）、undo 后 revision 语义、redo 幂等、
  失败零写验收。
- 性能/缓存/几何写回；与 preview/commit/receipt 的字段边界（WP-06）。

### 6.7 O-4 兼容 / 旧文档 / fail-closed / feature-only 边界

#### 选项

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 新 schema/read 版本；旧 `history-tree-read/1` 语义冻结；旧文档/fixture 逐字兼容；未知字段/版本 fail-closed；旧客户端由 R2 精确版本门保护 | 诚实、可回滚、不破坏旧客户端 | 需要 CCB/版本列车与 R2 实现；旧数据长期不可 canonical | **推荐** |
| B | 在 `/1` 内静默扩展新字段/端口 | 看似省版本 | 旧 parser unknown-key 失败或静默丢弃；假树/假成功 | **拒绝** |
| C | 回填/重写旧文档 | 一次到位 | 破坏性迁移、回滚/HITL 成本高；超出切片 | **拒绝（另立 HITL）** |

#### 推荐

- **旧文档/旧 fixture 逐字兼容**：旧 feature-only canonical（B-lite 1.0.6）
  与 legacy-only 文档保持现有语义；variable JSON 表、single-output
  feature、explicit legacy sketch 不因新版本而升级/重写。
- **新行仅新写**：variable canonical 行与多输出端口只在启用且可判定时
  产生；旧文档保持 legacy/variable JSON 表，canonical 读面 fail-closed
  或显式 legacy（沿用既有 `canonical-history-base-unavailable`/
  `legacy-unresolved` 方向，不新增词表）。
- **feature-only 边界**：当前 canonical history 的 active 边界仍是
  feature-only（plane 作为 feature 类型）；sketch owner 1.92 另立；variable
  canonical 是对该边界的扩展，必须先经 V-1..V-3 批准；multi-output 只涉及
  feature 端口，不改变 sketch 边界。
- **mixed 文档**：canonical + legacy 不静默丢弃 legacy；同一身份不得同时
  canonical/legacy；显式 supersede/诊断；`legacyStableId` 不做推测性匹配。
- **旧客户端**：不向旧客户端下发新 DTO/字段/variant；R2 精确版本门
  （另立 Proposed；未实现）是前提；未知版本 fail-closed；不存在“新方法
  缺失→静默回退旧方法”。
- **无回填/迁移**：本文件不授权任何回填/迁移；旧数据长期不可 canonical
  是接受的代价；回填另立 HITL 方案/工具设计。
- **v1 RPC 不变**：`getVariables`/`updateVariables`/`FeatureOpResult`/
  `getFeatureTree` 语义与默认不变；新字段/端口若未来挂 RPC，需另立
  `interfaceVersion` 列车与 CCB。

#### 理由

- 1.91/1.92 的读 DTO/parser 已被现有 web/backend 消费；静默扩展会让旧
  客户端在“合法数据”上失败且无法区分未知版本/损坏数据。
- 旧文档没有 variable `variableId`/historyPosition、没有 per-port
  revision；读时合成或回填都会制造第二权威。
- R2 精确版本门尚未实现；任何新 DTO 下发前必须先解决旧客户端保护。

#### 待批准点

- 新 schema/read 版本号与 CCB 受理顺序（先 V/O 决策还是先版本提案）。
- 旧客户端对未知字段/版本的行为（typed error vs 握手失败）与 R2 协作。
- feature-only 边界是否在 variable canonical 启用后改变；mixed 的
  base/`rowsHash` 范围。
- 旧 JSON 表长期保留策略；是否/何时允许 HITL 回填（另立）。

### 6.8 O-5 测试 / 证据 / 回滚

#### 推荐测试矩阵（后续实现；本文件不运行）

| 测试类 | 关键断言 |
|---|---|
| **shared 单元/契约** | V-1：`variableId` 解析/唯一/跨 rename 稳定；`rowId` 与 `variableId` 不混用；旧 `VariableDto.id`/`ParamVariableRow.id?` 不被升格。V-2：`historyPosition` 唯一/正/共享序列；可见性 cutoff；insert/reorder 只改 position；`treeIndex` 只显示。V-3：variable 行无 owner/outputs/ports；expression dep 不伪造 input 边；循环/未知/未来引用 fail-closed；rename 显式诊断。O-1：role 来自 definition；manifest 不贡献 role；单输出恰一 main；多输出零/一 main；显式端口/顺序/单生产者/portId 语法；kind/cardinality 映射。O-2：per-port revision 域/非递减策略；per-feature 仅 interim；不代理 history revision。O-4：旧 fixture 逐字兼容；未知字段/版本 fail-closed。 |
| **shared 严格 validator 负例** | duplicate `variableId`；missing `variableId`；variable 行带 `featureInstanceId`/`sketchId`/outputs/ports；duplicate `historyPosition`；forward/cycle/unknown variable ref；multi-output 缺显式 spec；多 `main`；`portId:"main"` 非 main；undeclared port；missing declared port；duplicate producer；port order mismatch；owner/kind/revision mismatch；旧客户端 unknown-key。 |
| **私有 StandaloneDb / 隔离真栈（未来、default off）** | variable canonical 行（若实现）与设计 params/journal 同 `EditTxn`；多输出行级原子求值；undo/redo/冷开；mixed 文档；legacy-only fail-closed；读路径零写/零 rebuild；旧 1.91 client 兼容。 |
| **fixture** | 旧 JSON 变量表（数组序/`vN`/无 historyPosition）；`ParamVariableRow` 行（有/无 id、historyPosition、paramsVersion 1/2）；single-output feature-only canonical；多输出 Split/Mirror 形状（仅 schema fixture，不是产品语义）；旧 legacy-only/mixed 文档；undo/redo 后文档。 |
| **负例/边界** | 授权失败；未知 schema/版本；缺定义/端口/revision pin；跨文档/跨 workspace（未来）；回填缺失（不得猜）；旧客户端收到新字段（R2 门）。 |
| **证据分级** | E0 静态核对、E1 workspace 单测/契约、E2 私有定向、E3 隔离真栈、E4 产品/发布；不得用 E1/E2 冒充 E3/E4；本文件未运行任何测试。 |

#### 推荐回滚

- **flag off**：任何 variable canonical/多输出实现必须有独立 flag，默认
  off；回滚 = flag off。
- **删除模块**：若为 internal/test-only 切片，回滚可删除模块/入口；无
  schema/迁移/契约变化时对产品零影响。
- **additive schema forward-fix**：若未来写入持久行/端口，回滚 = flag
  off + additive schema 的 forward-fix；不删除/不改写已写数据；不手改
  hash；版本/导出/代码同批。
- **无迁移/无回填**：本切片不包含任何回填；回填/迁移另立 HITL。

#### 理由

- 契约/持久化变更必须有单元 + 契约 + 真栈；读面/私有映射跨仓，jsdom-only
  不构成完成。
- 无迁移使回滚成本可控；flag off 是产品默认不变的最小保证。

#### 待批准点

- flag 命名/缺省、真栈 fixture 是否允许合成、E2/E3 归属、回滚演练要求。
- variable canonical 行若写入持久 BIS，私有 schema ADR/CCB 记录。

---

## 7. 复用矩阵

| 需求 | 复用资产（仓库相对路径） | 覆盖度 | 决策 | 说明 |
|---|---|---|---|---|
| canonical row/状态/身份/输入输出基础 | `luban-cad/packages/shared/src/modeling/history-contract.ts` | 高 | 复用（新版本扩展） | 9 类行/5 态；`rowId`/`historyPosition`/`OutputRef`/input/output；不复制第二套 |
| S2-01 行/端口/legacy 投影 | `history-schema.ts` | 高 | 复用（新版本扩展） | `HistoryPortV1`、单输出 main、`legacy-unresolved`；variable 已在 S2-01 kind 集 |
| 多输出显式端口/顺序/portId | `history-ports.ts` | 高 | 复用 | 显式 spec、零/一 main、单生产者、portId 语法、order |
| 读 DTO/严格解析/builder | `history-tree-read.ts` | 高 | 复用（additive 版本） | `/1` 语义冻结；新 DTO 需版本化/CCB |
| variable 行契约/解析 | `params.ts`（`ParamVariableRow`/`QueryVariableRow`/`parsePersistedVariableRow`） | 中 | 复用（语义参考） | 有 optional `id`、必填 `historyPosition`；不是产品 JSON 表路径；不直接升格 |
| variable 可见性/依赖/循环 | `param-eval.ts` | 高 | 复用 | `historyPosition <= cutoff`、重名/未知/循环、查询变量 opaque；不新增第二求值语义 |
| 表达式求值 | `expression-v2.ts` / `expressions/expression-evaluator.ts` | 高 | 复用 | 变量引用解析/单位/量纲；本切片不改 |
| 身份品牌/解析 | `identity.ts`、`identity-v2.ts` | 高 | 复用/扩展 | 新 `variableId` 品牌（未来）；`SketchId`/`FeatureInstanceId` 不混用 |
| variable 存储判别式 | `history-storage-mapping.ts` | 中 | 复用 | logical variable → `VariableRow` 锚点；私有 BIS schema 另立 ADR |
| definition 端口/role | `feature.ts`（`FeatureOutputPort`）、`feature-definition-v1.ts`（S5-03）、`feature-manifest-runtime.ts` | 高 | 复用，单一权威 | 推荐 S5-03 role；manifest 只 kind/cardinality；不双权威 |
| 多输出读投影/端口 DTO | `history-schema.ts`、`feature-port-read.ts` | 高 | 复用 | `HistoryPortV1` 为 read；`FeaturePortReadV1` 仅 alias；无第二 parser |
| canonical 运行时输出引用 | `history-contract.ts` 的 `OutputRef`；`output-revision.ts` | 高 | 复用 | 唯一 canonical runtime output ref；per-port 正整数 revision；字符串参考 revision 只做边界适配 |
| 参考执行器多端口校验 | `feature-executor.ts` | 中 | 仅参考/测试 | 可校验多 `producedPorts`，但字符串 revision/reference-only；不能据此宣称产品多输出 |
| 执行边界/dirty/undo | `AF-1-WP01`、ADR-MAP-08/09（方向） | 高 | 复用 | 单一 ordered evaluator；DAG 只 dirty/失效；EDE 仅存储/通知；一组一 undo |
| 产品变量读写面 | `LubanFeatureRpcInterface.ts`（`getVariables`/`updateVariables`/`VariableDto`） | 高 | 不改 | v1 语义/整表覆写不变；不做 canonical 身份 |
| web 变量 UI/读适配 | `apps/web/.../internal/variables.ts`、`modeling-field-contract.ts`、`usePartStudioVariables.ts` | 中 | 不改 | 客户端 `vN`/数组序仅 legacy；不接 canonical variable 行 |
| B-lite 投影/顺序/revision | 私有 1.0.6 `HistoryRowProjection` 等 | 中 | 复用（扩展） | feature-only canonical；variable 不写；同 `EditTxn`；无回填 |

**禁止**：第二套 variable 身份/顺序/依赖 DTO；第二套端口/revision DTO；
第二棵历史树/执行器/undo；读时合成 variableId/historyPosition/端口；
把 `VariableDto.id`/`ParamVariableRow.id?` 升格 canonical；把变量伪装成
feature/端口；把 region 伪装成 `BodyKind`；把 per-feature revision 当
per-port；把多输出硬塞进单输出 FeatureOp。

---

## 8. 跨仓影响

| 仓/层 | 本文件（设计/受理） | 后续实现（default off） |
|---|---|---|
| **public `luban-cad/packages/shared`** | 新增本 AIRR；不改代码/导出/版本/freeze/bundle | 未来 additive 类型/validator/新 schema 常量（variable canonical 行/多输出端口）；按 CCB 记录更新 freeze/bundle/矩阵；shared→backend→web 同批 |
| **public `luban-cad/apps/web`** | 无变更；`VariableDto`/变量 UI/读适配不变 | 无强制变更；未来读面接线另立 AIRR；不接产品树/FeatureTree/store |
| **public `luban-cad/packages/editor/viewer`** | 无变更 | 无变更 |
| **public `docs/`** | 新增本 AIRR + README 索引；不登记 CCB | CCB/ARB 记录、冻结矩阵/能力账本同步（按流程） |
| **私有 backend（仓外）** | 无代码变更；variable JSON 表/单输出 evaluator 不变 | variable canonical 投影/多输出 evaluator 另立私有 ADR/记录；同 `EditTxn`；无回填；读零写；按私有仓流程 |
| **itwinjs-core / native** | 无变更 | 无变更；不涉及 ACIS/玄机几何内核/玄机约束求解器/libslvs/native ABI |
| **hub/storage/ACL** | 无变更 | 无变更（读路径沿用既有授权） |
| **GS/Interop/query/recipe 适配器** | 无变更；不把多输出语义静默扩散到 GS wire | 未来若需多端口，按既有 adapter 边界显式映射；不新增第二 canonical |

**版本**：1.91 已承载 `getHistoryTree`；1.92 sketch owner 另立；本文件的
任何 variable/多输出契约变更必须作为**新版本（1.93+ 或 CCB 决定）**
提案，不得在 1.91/1.92 或 `history-tree-read/1` 内静默扩展。

---

## 9. 兼容 / 版本矩阵（提案）

| backend | web/client | 数据 | 行为 |
|---|---|---|---|
| 1.91 | 1.91 | 旧 JSON 变量表 / feature-only canonical / legacy / mixed | 现状；variable 仍 JSON 表；多输出未启用 |
| 新版本（1.93+，未定） | 1.91 | 旧数据 | 旧方法/旧形状逐字兼容；旧客户端不调用新面 |
| 新版本 | 1.91 | 含 variable canonical/多输出新行（flag on） | 旧 parser unknown-key/invalid-port **稳定拒收**；R2 门负责不下发；不静默丢弃/不部分树 |
| 新版本 | 新版本 | 旧数据 | 按旧语义读取；不因新版本升级 legacy |
| 新版本 | 新版本 | variable canonical/多输出 | 新 parser 接受；未知 owner/kind/版本 fail-closed |
| 1.91 | 新版本 | 任意 | 新面握手不兼容即显式失败；无“静默回退旧方法” |

- `getVariables`/`updateVariables`/`FeatureOp`/`getFeatureTree`/
  `getHistoryTree` default off 均不变。
- R2 精确版本门未实现；本文件不宣称已保护旧客户端。
- 旧 1.91 `history-tree-read/1` 语义冻结；新读 DTO 版本另立 CCB。

---

## 10. 回滚 / 安全 / 许可

### 10.1 回滚

- **本文件**：仅新增文档；回滚=删除本文件/索引行；无代码/契约/数据影响。
- **后续 shared 切片**：flag off；回退新类型/validator/版本 bump/
  freeze-bundle 同批；无迁移/无数据改写；旧文档仍按旧语义读取。
- **后续私有投影**：flag off + additive schema forward-fix；不删除/不改写
  已写数据；不手改 hash；版本/导出/代码同批。
- **回填/迁移**：不在本切片；另立 HITL（盘点/备份/回滚/旧库 fixture）。

### 10.2 安全

- 读路径零写：无 rebuild/几何求值/ID 分配/params/BIS/cache/journal/undo/
  push/ACL 写；不获取写租约。
- 授权沿用既有读规则（`feature.read` 方向）；未授权拒绝；不新增权限面。
- 失败诚实：缺身份/顺序/端口/revision/pin 时显式不可用，不伪造行/端口/
  原因；mixed 不静默丢弃。
- 公私边界：公共仓不出现私有源码/路径/native 证据/客户数据；私有映射
  结论只以类别级引用。

### 10.3 许可

- 无 ACIS/玄机几何内核/玄机约束求解器/libslvs 变更；无 native/ABI 变更；无新第三方
  依赖；不涉及 blocked-license 能力接线。
- 多输出不改变内核/求解器边界；变量求值不引入新许可面。

---

## 11. 开放问题

| # | 开放问题 | 当前状态/建议（未批准） | 需要的动作 |
|---|---|---|---|
| 1 | variableId 品牌/分配权威 | 推荐稳定 `variableId`（Naming 分配）；B（rowId-only）为备选 | V-1；Owner/CCB/ARB |
| 2 | 变量与 feature 共享 historyPosition | 推荐共享唯一序列；独立序列/creation order 拒绝 | V-2；Owner/CCB/ARB |
| 3 | expression 依赖边 | 首切片不入 canonical inputs；若必须，另立 additive `VariableDependencyRefV1` | V-3；CCB/ARB |
| 4 | 变量 rename/删除语义 | 依赖应引用 variableId；rename 后旧名显式诊断；不静默改指 | V-1/V-3；CCB |
| 5 | queryVariable | 保持 deferred；不进本切片 | V-3；CCB |
| 6 | definition role 权威 | 推荐 S5-03 `FeatureDefinitionPortV1`；`FeatureOutputPort` v2 为备选（二选一） | O-1；CCB/ARB |
| 7 | kind/cardinality 扩展 | 仅 logical `body`/`sheet`/`curve`/`plane` 与 `one`/`many`；`{0,...}`/point 等需版本化 | O-1；CCB/ARB |
| 8 | D-R5 Split/Mirror role | 建议 Split 两 additional 零 main；Mirror 源保留+新体 additional；未定 | O-1；D-R5/CCB |
| 9 | per-port revision 推进 | 推荐按策略非递减；严格递增为备选；`output-revision.ts` 注释需同步 | O-2；CCB/ARB |
| 10 | X-33 迁移窗口 | 仅单输出 identity map；多输出旧 binding fail-closed；id-map/回读 | O-2；ARB/CCB + 私有 ADR |
| 11 | 多输出事务/fault/undo | 行级原子、一组一 undo、失败零写；细节待定 | O-3；ARB/CCB + backend |
| 12 | schema/read 版本与 CCB 顺序 | 新版本（1.93+）/新读 DTO；先设计决策后受理 | O-4；CCB/ARB |
| 13 | 旧客户端保护 | R2 精确版本门另立；未实现 | O-4；CCB（CCB-20261211-004） |
| 14 | 回填/迁移 | 不在本切片；另立 HITL | O-4/O-5；Owner |
| 15 | 证据分级/真栈前置 | E0–E4；不得用 E1/E2 冒充 E3/E4 | O-5；Owner/CCB |

---

## 12. 授权边界与下一步

### 12.1 授权边界

- 本文件在 Owner 2026-12-11 指令下作为 **variable canonical 行与多输出的
  设计/AIRR 输入**；Owner 指令允许后续实现仅以 **default-off/test-only**
  方式推进；本文件本身不实现、不导出、不接 RPC、不改产品默认。
- **CCB 未登记**：本文件不登记 CCB 条目；待 V-1..V-3、O-1..O-5 决策明确
  后，再按流程受理；任何 public 契约变更（类型/RPC/schema/错误码/freeze/
  bundle）另立 CCB/ARB 并签署。
- **不授权**产品启用、迁移/回填、产品树接线、发布；这些另立 HITL/Gate/
  Release 条件。
- 私有 backend 的变量存储/多输出 evaluator 变更须按私有仓 AIRR/ADR/
  测试/证据流程；公共仓只引用类别级结论。

### 12.2 建议下一步

1. **Owner/CCB/ARB 逐项记录 V-1..V-3、O-1..O-5 的推荐/否决**；优先
   V-1（variableId）与 O-1（definition role 权威）。
2. **若批准**：先立 additive schema 版本提案（variable canonical 行/
   多输出端口），shared 只做 internal/default-off 类型/validator/测试；
   不导出、不接 RPC、不改 1.91/1.92 语义。
3. **R2 精确版本门**（另立 AIRR，CCB-20261211-004 已受理）在向前端/旧
   客户端下发任何新 DTO 前完成设计/实现/证据。
4. **私有 backend 映射/多输出 evaluator** 另立私有 ADR/切片；无回填；
   同 `EditTxn`；真栈证据 E2/E3。
5. **任何产品启用/发布/回填** 另立 HITL/Gate/Release；本波不做。
6. **不得**改变 `getFeatureTree` 产品树、`getVariables`/`updateVariables`、
   `getHistoryTree` default-off、v1 默认、Gate/Stage/能力账本。

---

## 13. 不宣称

- 不宣称本文件是 AIRR/ADR 正式批准、接口冻结、CCB/ARB 签收、证据或
  实现完成。
- 不宣称 variable canonical 行/`variableId`/共享 `historyPosition`/
  expression 依赖边/多输出端口/per-port revision 已实现/已启用/已迁移。
- 不宣称现有 `VariableDto.id`/`ParamVariableRow.id?` 是稳定 canonical
  variableId；不宣称 JSON 变量表已有 orderKey/historyPosition。
- 不宣称多输出特征已产品可用、`FeatureOpResult` 已暴露 outputs、参考
  执行器的多端口校验等于产品多输出。
- 不宣称 `FeaturePort`/`OutputRevision` 已批准/冻结；WP-03 仍
  Proposed/Pending；X-33 未迁移。
- 不宣称 S5-03 definition 权威、D-R5、kind/cardinality 扩展、per-port
  revision 策略已决定。
- 不宣称本文件登记 CCB 或新增错误码/契约；不宣称旧客户端已受 R2 保护。
- 不宣称回填/迁移、产品启用、release、能力 full 或 v1 默认变化。
- 不宣称 1.92 sketch owner 的实现状态；sketch 端口另立 AIRR。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
  产品默认写路径。**

---

## 14. 依据与锚点

- Owner 指令：[`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
- Typed rows AIRR：[`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
- Sketch owner 1.92 AIRR：[`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)
- B-lite Owner 决策：[`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)
- B-lite 证据：[`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)
- WP-03：[`AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`](./AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md)
- WP-01：[`AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`](./AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md)
- 基线 R1（DB-02/DB-03/DB-08）：[`AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`](./AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md)
- R2 版本门：[`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)
- CCB 记录：[`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)；
  契约变更板：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)（本文件未登记新条目）
- 只读源码锚点（不是证据/冻结清单）：
  `luban-cad/packages/shared/src/modeling/history-contract.ts`、
  `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
  `history-storage-mapping.ts`、`params.ts`、`param-eval.ts`、
  `feature.ts`、`feature-definition-v1.ts`、
  `feature-manifest-runtime.ts`、`feature-executor.ts`、
  `feature-port-read.ts`、`output-revision.ts`、`identity.ts`、
  `identity-v2.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`；
  web 只读事实锚点：
  `luban-cad/apps/web/src/modules/part-studio/internal/variables.ts`、
  `internal/modeling-field-contract.ts`、
  `hooks/usePartStudioVariables.ts`

---

*AIRR — AF-2 Variable Canonical Rows / Multi-Output Features（Proposed /
Owner-directed implementation，2026-12-11）；default off/test-only；不迁移/
不回填、不产品启用、不改变 v1/1.91 默认；未登记 CCB、未新增错误码/契约冻结；
variable canonical 行与多输出均未实现/未启用；本文件不构成 AIRR/ADR 正式
批准、接口冻结、CCB/ARB 签字或证据；未修改任何代码/测试/配置/冻结记录；
未 commit/push/publish；Gate 不变。*
