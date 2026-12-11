# AF-1 WP-03 — FeaturePort / OutputRevision 契约提案

> **状态：Proposed / Pending。本文件不是 ADR 批准、不是接口冻结、不是
> RPC/schema 变更、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-03 的具体
> 提案；所有名字/字段均为建议，最终由 ARB/CCB 决定。
>
> 日期：2026-12-11
> 修订：2026-12-11 审计响应修订（AUD-02/07/08/09/11/14）；2026-12-11
> Round-1 复核修订（R-01 补充形状/包装清单；R-05 统一 `outputRevision`
> 非递减措辞）。状态仍为 Proposed/Pending，未批准、未冻结。
> 依据：
> - `AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`（FZ-03 方向）
> - `AF-1-CONSISTENCY-AUDIT-2026-12-11.md`（AUD-02/07/08/09/11/14）
> - `AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`（R-01/R-05）
> - `S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`
> - `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`（Draft/Pending）
> - `OWNER-DECISION-QUEUE-2026-12-10.md` DQ-01/DQ-14/DQ-26
> - `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
>   （`FEATURE_OUTPUT_KINDS`/`FeatureManifestOutputV1`）
> - `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
>   （S5-03 `FeatureDefinitionPortV1`/role 推导/错误码）
> - `luban-cad/packages/shared/src/modeling/feature.ts`
>   （`FeatureOutputPort`/`OutputRevisionRule`/`ProducedPort`）
> - `luban-cad/packages/shared/src/modeling/feature-executor.ts`
>   （`EvaluatedOutputRef`/`SyntheticProducedPort` 字符串 revision/三种策略）
> - `luban-cad/packages/shared/src/modeling/history-contract.ts`
>   （`OutputRef`/`HistoryRowOutputRef`/`expectedOutputRevision?`）
> - `luban-cad/packages/shared/src/modeling/history-schema.ts`
>   （`HistoryPortV1`/role/cardinality）
> - `luban-cad/packages/shared/src/modeling/history-ports.ts`
>   （`HistoryMultiOutputPortSpecV1`）
> - `luban-cad/packages/shared/src/modeling/reference-target.ts`
>   （`ReferenceTarget`/`OutputRefTarget`/canonical adapters）
> - `luban-cad/packages/shared/src/modeling/gs-protocol.ts`（`GsOutputRef`）
> - `luban-cad/packages/shared/src/modeling/interop.ts`（`InteropOutputRef`）
> - `luban-cad/packages/shared/src/modeling/recipe.ts`
>   （`RecipeStepOutputRef`）
> - `luban-cad/packages/shared/src/modeling/query.ts`
>   （query `FeaturePersistentRef` 字符串 revision）
> - `luban-cad/packages/shared/src/modeling/output-revision.ts`
> - `EXCEPTIONS.md` X-33
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

修正“只存在三个层次”的旧表述：shared 中实际存在的端口/输出/引用形状与包装
远多于三种；“定义层 `FeatureOutputPort` / 运行时层 `OutputRef` / 读投影层
`HistoryPortV1`”不是完整现状。§1.1 与 §1.1.1 共同构成完整盘点（含
`ReferenceTarget`/`OutputRefTarget`、GS/Interop/query/recipe 适配器、
`ProducedPort`/`SyntheticProducedPort`、`HistoryRowOutputRef`）。本提案的目标是：

1. 为三种 **canonical 角色**各指定唯一形状：definition（定义）、runtime
   （运行时）、read（读投影）；
2. 把现有其余形状显式归类为 **authoring input**、**reference-only
   wrapper**、**legacy/reference adapter** 或 **out-of-scope**（由其他契约
   拥有），并给出逐字段适配规则；
3. 冻结 `outputRevision` 的语义/身份边界；
4. 冻结单输出 `main` 与多输出零/一 `main`；
5. 记录 Split 双侧 / Mirror new-body 的端口形状（文档级）；
6. 定义 X-33 interim 的迁移窗口。

### 0.2 建议结论（未批准）

1. **现状远不止三种形状，也不是一个“三层”**。§1.1 与 §1.1.1 盘点全部
   端口/输出/引用形状与包装；canonical 只有 definition/runtime/read 三种
   角色，其余是输入、consumer-side wrapper、适配器或 out-of-scope。
   `ReferenceTarget`/`OutputRefTarget` 不构成第二套 canonical
   （`OutputRefTarget.ref` 就是 canonical `OutputRef`），
   `HistoryRowOutputRef` 只是行级有效性包装。“不新增第四套”只表示不新增
   第四种 canonical 角色，不表示现状只有三层。
2. **role 权威只在 definition 层**。本提案建议二选一：在
   `FeatureOutputPort`（或版本化后继）增加显式 `role`，由 S5-03 投影消费；
   或沿用 S5-03 `FeatureDefinitionPortV1` 的 role 推导作为权威。若沿用 S5-03，
   必须把 `FeatureDefinitionPortV1` 及传递类型列入导出/冻结集，或定义只读投影
   （见 §3.4）。不得在 manifest/运行时/读面各自推导第二套 role。
3. `OutputRef`（`history-contract.ts`）是 canonical 运行时输出引用；
   `mate.ts` 的旧 `OutputRef` 是待收敛的 legacy 形状（D-08 B），不得成为
   第二套跨仓身份。
4. `outputRevision` 是**每个逻辑输出的正整数 revision**，不是身份/内容哈希/
   历史位置。按定义层策略推进：`increment-per-evaluation` 每次成功求值
   递增；`stable-per-version`/`content-addressed` 允许同一版本/同一内容返回
   同一 revision，因此同一逻辑输出**跨求值非递减**（不是严格递增）。
   “每次求值严格递增并废弃 stable/content-addressed 复用”是待 CCB 的备选，
   本提案不默认采用；若选该备选，必须同步 `output-revision.ts` 的注释/契约
   版本（§2.3、§5）。
5. revision pin 只在**跨行（非同序求值）/跨版本/外部消费**时强制；同序求值
   允许省略 pin（与 `history-contract.ts` 的 `expectedOutputRevision?` 一致）。
6. 单输出必须恰有一个 `main`；多输出显式声明端口，允许零或一个 `main`；
   零 `main` 不等于“默认输出”。
7. Split 双侧建议两个显式 body 端口、默认零 `main`；Mirror new-body 建议
   源保留 + 新 body 一个 additional 端口；最终由 D-R5/CCB 决定。
8. X-33：先批准 FeaturePort/OutputRevision schema ADR 与迁移窗口，再迁移
   `DocumentIdentity.jsonProperties.luban.outputRevision` interim；迁移前不宣称
   严格 FeaturePort，多输出前不宣称严格 FeaturePort。

---

## 1. 现状（只读事实）

### 1.1 现有形状完整清单（AUD-02/R-01）

分类词：**authoring input**（声明输入）/ **definition**（定义层）/
**runtime**（运行时层）/ **read**（读投影层）/ **reference-only**（仅引用/
包装，不铸造身份）/ **legacy/reference adapter**（旧版/参考适配器）/
**out-of-scope**（由其他契约拥有）；`runtime canonical` 与 `read projection`
是本提案的 target 形状，adapter/wrapper 类形状不是 target。§1.1 与 §1.1.1
共同构成完整盘点；只列 canonical 角色而不列包装/适配器不算完整。

| # | 形状 | 位置/导出面 | 角色分类 | 只读字段事实 |
|---|---|---|---|---|
| 1 | `FeatureManifestOutputV1` | `feature-manifest-runtime.ts`；checked-in manifest 由 S5-01 运行时校验 | **authoring input**（声明输入） | `portId`；`kind: "body" \| "sheet" \| "curve" \| "plane"`；`cardinality: "one" \| "many"`；**无 role、无 revision** |
| 2 | `FeatureDefinitionPortV1`（S5-03） | `feature-definition-v1.ts`；**未从 `modeling/index.ts` 导出** | **definition**（当前唯一 role 来源） | `portId`；`kind`（manifest 逻辑词表）；`cardinality: "one" \| "many"`；`role: "main" \| "additional"`；无 revision |
| 3 | `FeatureOutputPort`（`PortSpec` 是其别名） | `feature.ts`；经 `modeling/index.ts` **public** | **definition**（公开定义契约；与 S5-03 的权威收口待 CCB） | `portId`；`kind: BodyKind`；`bodySet {min:number, max:number \| null}`；`revision: OutputRevisionRule`；**无 role** |
| 4 | `OutputRef` | `history-contract.ts`；经 `modeling/index.ts` **public** | **runtime canonical（target）** | `scope`；`featureId: FeatureInstanceId`；`portId`；`outputRevision: OutputRevision`（正整数）；`kind: BodyKind`；`bodySetId?`；`instancePath?` |
| 5 | `EvaluatedOutputRef` | `feature-executor.ts`；经 `modeling/index.ts` **public** | **runtime reference-only adapter**（参考执行器，不是 canonical） | `featureId: string`；`rowId: string`；`portId`；`outputRevision: string`；`kind: BodyKind`；`bodySetId?`；`bodySetCount?`；`contentHash`；`content?` |
| 6 | `HistoryPortV1` | `history-schema.ts`；**未从 `modeling/index.ts` 导出**（`parseHistoryPortV1` 同模块） | **read projection（target）** | `featureId: string`；`featureIdKind: "featureInstanceId" \| "legacyStableId"`；`portId`；`revision: OutputRevision`；`kind: BodyKind`；`cardinality {min:number, max:number \| null}`；`role: "main" \| "additional"` |
| 7 | `OutputRef`（mate；含 `MateConnectorOutputRef` 子类型） | `mate.ts`；经 `modeling/index.ts` 以 `mateContract` 命名空间 **public** | **legacy runtime adapter** | `kind:"output"`；`outputKind: OutputKind`；`featureInstanceId`；`portId`；`outputRevision: number`（未品牌化）；`bodySetId?` |
| — | `HistoryMultiOutputPortSpecV1`（S2-02 输入） | `history-ports.ts`；internal | **read projection input** | `portId`；`role`；`cardinality? {min,max \| null}`（省略 = `{1,1}`）；**无 revision/kind/owner** |

只读导出面事实：

- `modeling/index.ts` 导出 `feature-executor` 与 `history-contract`（均为
  `export *`）；**不导出** `history-schema`/`history-ports`/
  `feature-definition-v1`。
- `FeatureOutputPort`/`OutputRevisionRule`/`BodySetSpec`/`BodyKind`/
  `ProducedPort` 经 `feature.ts` 导出块 public；`OutputRevision`/
  `parseOutputRevision`/`parseOutputRevisionWire`/`OUTPUT_REVISION_MAX` 经
  `history-contract.ts` public。
- `reference-target.ts` 经 `modeling/index.ts` 显式 **public**：类型
  `ReferenceTarget`/`OutputRefTarget`，以及
  `referenceTargetFromOutputRef`、`canonicalOutputRefFromMateOutputRef`、
  `canonicalOutputRefFromGsOutputRef`、
  `canonicalOutputRefFromInteropOutputRef`、
  `canonicalOutputRefFromQueryFeatureRef` 及反向投影。
- `SyntheticProducedPort` 随 `export * from feature-executor.js` public；
  `HistoryRowOutputRef` 随 `export * from history-contract.js` public；
  `InteropOutputRef`/`RecipeStepOutputRef` 随 `export *` 各自模块 public；
  `GsOutputRef` 经 `export * as gsContract` public。
- 审计抽查：`src/generated/feature-manifest.json` 的 21/21 输出为
  `{portId:"main", kind:"body", cardinality:"one"}`，全清单无 role。

> 因此，“三个层次”不是完整现状：manifest 与 S5-03（声明/定义投影）、
> 参考执行器 `EvaluatedOutputRef`（public 字符串 revision）、mate legacy
> `OutputRef` 都真实存在。任何冻结结论必须先把这些形状逐项分类。

#### 1.1.1 补充形状、包装与显式排除清单（R-01）

以下形状在 shared 中真实存在，但**不是**第四种 canonical 角色。逐项裁定如下；
任何未列入 §1.1/§1.1.1 的端口/输出/引用形状都必须先补充本清单，不得直接进入
冻结集。§1.1 #7 的 mate legacy `OutputRef`（含 `MateConnectorOutputRef`）已在
主清单，其边界适配器见 S2，不重复列出。

| # | 形状 | 位置/导出面 | 角色分类 | 进入 FeaturePort target? | 映射/转换入口与裁定 |
|---|---|---|---|---|---|
| S1 | `ReferenceTarget` / `PersistentRefTarget` / `OutputRefTarget` | `reference-target.ts`；`modeling/index.ts` public（类型 + parser/guard） | **consumer-side wrapper（reference-only）** | 否 | `{targetKind:"persistentRef", ref:PersistentRef}` 或 `{targetKind:"outputRef", ref:OutputRef}`；`OutputRefTarget.ref` 就是 canonical `OutputRef`，包装不复制/不铸造输出身份；它只是 API 边界包装，不得作为持久化输出形状 |
| S2 | `referenceTargetFromOutputRef`、`canonicalOutputRefFromMateOutputRef`、`canonicalOutputRefFromGsOutputRef`、`canonicalOutputRefFromInteropOutputRef`、`canonicalOutputRefFromQueryFeatureRef` 及反向投影 | `reference-target.ts`；public | **boundary adapter（reference-only）** | 否；既有 canonical adapter，不是第二套 canonical | 全部收敛到 `parseOutputRef`（query scope 经 `refScopeFromQueryScope`）与 strict scope 校验；字符串 revision 经 `DEFAULT_OUTPUT_REVISION_WIRE_CODEC`（`parseOutputRevisionWire`）校验；scope/kind 等不可由源形状携带的字段必须显式提供；`bodySetId`/`instancePath` 不可表示时 fail-closed（`reference-target/unrepresentable-field`），不静默丢弃，不新增第二套 parser |
| S3 | `ProducedPort` | `feature.ts`；经 `modeling/index.ts` public | **runtime op-result / producer-side record（reference-only）** | 否；它是 `OpResult` 的生产记录，不是输出身份 | `{portId, outputRevision:string, bodySetId?}`；参考执行器把 raw port 归一化为该形状（缺省 `"pending"`）并在 finalized op result 中回填其字符串 revision；该字符串不是 canonical `OutputRevision`，不得直接喂给 `OutputRef`（§1.3.5） |
| S4 | `SyntheticProducedPort` | `feature-executor.ts`；public（`export *`） | **reference-executor authoring input** | 否；仅合成/参考执行器输入 | `{portId, bodySetId?, kind?, outputRevision?, bodySetCount?}`；`outputRevision` 字段被执行器**忽略**并由执行器分配 revision（参考实现为字符串；canonical 目标由 S2 evaluator 铸造整数）；`kind` 必须匹配定义端口；`bodySetCount` 只用于校验声明 `bodySet {min,max}` |
| S5 | `GsOutputRef`（及 `GsOutputArtifact.outputRef`） | `gs-protocol.ts`；经 `gsContract` 命名空间 public | **protocol wire adapter（GS）** | 否；GS wire 形状不是 target | `{featureId, portId, outputRevision:string}`；`canonicalOutputRefFromGsOutputRef` 补充 scope/kind 并解码 canonical decimal wire；`gsOutputRefFromCanonicalOutputRef` 反向投影；scope/kind 显式省略，`bodySetId`/`instancePath` fail-closed；`GsOutputArtifact` 只是 artifact 包装，不改变 `GsOutputRef` 角色 |
| S6 | `InteropOutputRef` | `interop.ts`；public（`export *`） | **interop wire adapter** | 否 | `{scope, featureId, portId, outputRevision:string, outputKind?}`；`canonicalOutputRefFromInteropOutputRef` 要求 fully pinned scope 和显式 `outputKind`（`body → solid`），`interopOutputRefFromCanonicalOutputRef` 反向；`bodySetId`/`instancePath` fail-closed |
| S7 | query `FeaturePersistentRef`（`outputRevision?: OutputRevisionId` 字符串） | `query.ts`；public | **query wire adapter** | 否 | `kind:"feature"` + 可选 `portId`/`outputRevision`；`canonicalOutputRefFromQueryFeatureRef` 要求显式 portId/revision 并由调用方补 kind；`queryFeatureRefFromCanonicalOutputRef` 反向；kind 显式省略 |
| S8 | `RecipeStepOutputRef` | `recipe.ts`；public（`export *`） | **recipe authoring reference（out-of-scope）** | 否；由 recipe 契约（ADR-MAP-07）拥有 | `{kind:"stepOutput", stepId, portId}`，无 revision/scope/kind；只在同一 recipe 的 `needs` 内引用前序 step 端口，不是持久输出身份；不得持久化为 `OutputRef`，不得当作“第四套 canonical” |
| S9 | `HistoryRowOutputRef` | `history-contract.ts`；public（`export *`） | **runtime validity wrapper（read 层包装）** | 否；读面 target 仍是 `HistoryPortV1` | `{portId, output: OutputRef, validity, lastHealthyOutputRevision?}`；`output` 即 canonical `OutputRef`；`validity`/`lastHealthyOutputRevision` 是行状态/display，last-healthy 不得冒充 current；由 WP-02 的读 DTO 决定暴露方式 |

结论：

- `ReferenceTarget`/`OutputRefTarget` **只是 consumer-side wrapper**：
  `OutputRefTarget.ref` 直接是 canonical `OutputRef`，包装不铸造第二个输出
  身份；`referenceTargetFromOutputRef` 只是“校验后包装”。
- `HistoryRowOutputRef` **只是 runtime validity wrapper**：其 `output` 字段是
  canonical `OutputRef`，`validity`/`lastHealthyOutputRevision` 是该行的
  有效性/展示状态；它不是输出引用类型本身，也不是第二套 canonical。
- `RecipeStepOutputRef` 是 recipe 内部依赖引用，不属于 FeaturePort/
  OutputRevision 冻结面，由 recipe 契约（ADR-MAP-07）拥有；不得把它当
  canonical `OutputRef` 或“第四套”。
- GS/Interop/query 是既有 wire/legacy 适配器；`ProducedPort`/
  `SyntheticProducedPort` 是参考执行器的产出/输入记录。它们可以携带
  `outputRevision: string`，但 canonical 数值只能由 ordered-history
  evaluator 铸造（§1.3.5）。
- `GsDirtyPort`/`GsNormalizedDirtyPort` 是 GS dirty-port 的 content payload
  （`{portId, content, contentHash?}`），不是输出引用或端口声明；不进入
  FeaturePort 冻结面，也不构成 canonical port。`PortSpec` 是
  `FeatureOutputPort` 的别名，已随 definition 层覆盖。
- 因此 shared 中**只有一种 canonical 运行时输出引用** `OutputRef`，没有
  第二套 canonical；上述形状必须经 §1.3.5 的显式适配/校验后收敛。

### 1.2 角色与权威裁定

| 角色 | 唯一 canonical 形状（建议） | 允许的输入/适配器 | 禁止 |
|---|---|---|---|
| **definition** | `FeatureOutputPort`（版本化后继，建议增加 role）**或** S5-03 `FeatureDefinitionPortV1`；CCB 二选一 | manifest `FeatureManifestOutputV1`（authoring input）；`RecipeStepOutputRef` 只在 recipe 内部（out-of-scope） | 两处各自定义 role/kind/cardinality；manifest 直接决定 role；把 `RecipeStepOutputRef` 当 definition/输出身份 |
| **runtime** | `OutputRef`（`history-contract.ts`） | `EvaluatedOutputRef`（reference-only）、`ReferenceTarget`/`OutputRefTarget`（consumer-side wrapper）、GS/Interop/query wire refs、mate `OutputRef`（legacy）、`ProducedPort`/`SyntheticProducedPort`（参考执行器记录） | 把任一适配器/包装/字符串 revision 当 canonical，或新增第二套 canonical output ref |
| **read** | `HistoryPortV1`（`history-schema.ts`） | `HistoryRowOutputRef`（行级 validity wrapper，内含 canonical `OutputRef`）、S2-02 `HistoryMultiOutputPortSpecV1`（显式 spec 输入） | 读面自行发明 role/kind/cardinality；把 legacy 合成 `main` 当持久事实；把 `HistoryRowOutputRef.validity` 当输出身份 |
| **authoring input** | manifest `FeatureManifestOutputV1`（非 canonical） | `SyntheticProducedPort`（仅参考执行器输入） | 把 manifest 或合成端口记录当运行时/读面权威 |

`ReferenceTarget` 不是 role 来源，也不复制身份；它只表达“实体引用或输出引用”的
either-or，`OutputRefTarget.ref` 必须仍是 canonical `OutputRef`。`RecipeStepOutputRef`
是 recipe 契约（ADR-MAP-07）内部的 step→step 依赖引用，out-of-scope，不属于本表
四类权威。

role 权威的候选只有两个：

1. **S5-03 `FeatureDefinitionPortV1`**：当前唯一有 `role` 的形状；role 由
   “单输出或 `portId === "main"` → `main`，否则 `additional`”推导；
   同一定义内多个 `main` 端口以 `feature-definition/multiple-main-ports`
   拒绝，重复 `portId` 以 `feature-definition/duplicate-port` 拒绝。
2. **`FeatureOutputPort` 的版本化后继新增 `role` 字段**：由定义契约直接声明；
   S5-03 退化为投影。此路径需要 definition schema 版本化与迁移（当前
   `FeatureOutputPort` 无 role）。

若选择 (1) 且读面/跨仓消费者需要 role，则必须把
`FeatureDefinitionPortV1`、`FeatureDefinitionPortRole`、
`FeatureDefinitionOutputKind`（及必要的 role 常量）列入导出/冻结集，或在
shared 内定义**只读投影**把 role 展平进 `HistoryPortV1`（§3.4）。若定义
不可用，读面必须显式失败/不可用，**不得默认猜 `main`**。legacy 行是唯一
例外：`synthesizeLegacyMainPort` 可合成 `main`，但必须由
`LegacyHistoryRowV1.legacyMainSynthesized` 标记，且 revision 为
`LEGACY_MAIN_OUTPUT_REVISION = 1` 的读时占位，不是持久 revision。

### 1.3 逐字段映射（portId / kind / cardinality / role / revision）

#### 1.3.1 portId

| 来源 | 取值/转换 | 规则 |
|---|---|---|
| manifest `FeatureManifestOutputV1.portId` | 原样字符串 | S5-01 校验；非空 |
| S5-03 `FeatureDefinitionPortV1.portId` | 从 manifest 复制（校验后） | 同一定义内唯一；`main` 仅作 legacy 兼容名 |
| `FeatureOutputPort.portId` | 从 definition 复制 | 与 manifest/S5-03 必须逐字一致；不一致 fail-closed |
| `OutputRef.portId` / `HistoryPortV1.portId` | 复制定义端口 id | 不得由数组位置/序号派生 |
| `EvaluatedOutputRef.portId` | 复制定义端口 id | 参考执行器输出，不作为 canonical |
| mate `OutputRef.portId` | legacy 字符串 | 迁移窗口内只读 |
| `ReferenceTarget`/`OutputRefTarget`/`HistoryRowOutputRef` 包装 | 包装内为 canonical `OutputRef.portId` | 包装不得重定义/重命名 portId |
| GS/Interop/query wire refs | 原样字符串；非空 | 经 reference-target adapter 校验后进入 canonical；不得由 step 顺序/数组位置派生 |
| `ProducedPort`/`SyntheticProducedPort` | 参考执行器记录字符串 | 必须匹配定义端口；不是定义权威 |
| `RecipeStepOutputRef` | recipe 内声明端口 | 只在同一 recipe 的 `needs` 内有效；out-of-scope，不得持久化为 `OutputRef.portId` |

- portId 是稳定字符串身份，不是数组下标、revision、rowId 或 ECInstanceId。
- S2-02 的语法约束适用：非空、≤64 字符、无空白/C0/C1 控制字符、不是
  `__proto__`/`constructor`/`prototype`、不是裸数字索引
  （`history-schema/invalid-port-id`）。
- 缺失/重复/未知端口引用必须 fail-closed；不得回退到“唯一输出”或“第一个”。

#### 1.3.2 kind（逻辑词表 → `BodyKind`）

manifest/S5-03 使用逻辑端口词表 `"body" | "sheet" | "curve" | "plane"`；
`BodyKind` 使用 `"solid" | "sheet" | "wire" | "curve" | "point" | "plane" |
"mateConnector" | "composite"`。本提案建议的显式映射：

| 逻辑 kind（manifest/S5-03） | 允许的 canonical `BodyKind` | 说明 |
|---|---|---|
| `body` | `solid` | 主实体；`body` 端口产出非 `solid` 视为 `history-schema/port-kind-mismatch` fail-closed |
| `sheet` | `sheet` | 片体 |
| `curve` | `wire` 或 `curve` | `wire` = 拓扑线体；`curve` = 非体曲线；实际值必须是二者之一 |
| `plane` | `plane` | 基准面 |
| 其他/未知 | — | manifest/S5-03 解析即 fail-closed（`feature-definition/invalid-field`） |

补充规则：

- `FeatureOutputPort.kind` 已经是 `BodyKind`，不经过逻辑词表；运行时产出必须
  属于该定义端口的允许集合。
- `point`/`mateConnector`/`composite` 当前**不能**由 manifest 逻辑词表表达。
  若某定义端口产出这些 kind，必须 fail-closed，直到 manifest 词表按版本化
  变更扩展并由 CCB 批准；不得静默映射。
- mate 旧 `OutputKind` 与 `BodyKind` 只差 `body` vs `solid`；legacy 适配器
  在边界上把 `body` 映射为 `solid`，其余同名项保持，适配器之外不得再出现
  第二套 `OutputKind`。
- 一个 `HistoryPortV1.kind` 是单一 `BodyKind`；同一 `many` 端口若混合多个
  kind，当前不可表达，必须拆分为多个端口或走版本化扩展，fail-closed 不猜。
- GS wire 无 kind（由调用方显式提供）；Interop `outputKind?: string` 使用
  `body` 词表，adapter 映射 `body → solid`、其余同名；query wire 无 kind
  （由调用方显式提供）；`ProducedPort`/`SyntheticProducedPort`/
  `RecipeStepOutputRef` 不拥有 kind 权威，必须匹配定义端口/step 声明。

#### 1.3.3 cardinality

| 表示 | 编码 | 等价/迁移规则 |
|---|---|---|
| manifest/S5-03 `one` | 恰好一个 | `{min:1, max:1}`（`SINGLE_PORT_CARDINALITY`） |
| manifest/S5-03 `many` | 至少一个、无上界 | `{min:1, max:null}`（`MULTI_PORT_CARDINALITY`） |
| `FeatureOutputPort.bodySet` | `{min:number, max:number \| null}` | 目标显式形式；必须能映射到上述等价集之一 |
| `HistoryPortV1.cardinality` | `{min:number, max:number \| null}` | 读面显式形式；必须等于定义映射或 S2-02 显式 spec |
| `HistoryMultiOutputPortSpecV1.cardinality?` | 省略时为 `{1,1}` | S2-02 显式 spec 输入 |

- `one ↔ {1,1}`、`many ↔ {1,null}` 是唯一的双向等价；适配器不得把
  `{0,...}`、`{2,...}` 等形状静默 clamp 成 `one|many`。这些形状当前不能
  经 manifest/S5-03 表达；如需支持，必须走版本化 definition + manifest
  词表扩展 + CCB，不在本提案内。
- `min > max`、负数、非整数、未知键均 fail-closed
  （`history-schema/invalid-cardinality`）。
- `many` 的 `min = 1` 表示空的 `many` 输出是无效/失败，不是合法空集。
- GS/Interop/query/`ProducedPort`/`SyntheticProducedPort` 不声明端口
  cardinality；`SyntheticProducedPort.bodySetCount` 只用于对已声明
  `bodySet {min,max}` 做校验，不是第二套 cardinality 编码；
  `RecipeStepOutputRef` 无 cardinality 字段。

#### 1.3.4 role

| 形状 | role 字段 | 来源 |
|---|---|---|
| manifest `FeatureManifestOutputV1` | 无 | 不声明 role |
| S5-03 `FeatureDefinitionPortV1` | `main \| additional` | 单输出或 `portId === "main"` → `main`；否则 `additional` |
| `FeatureOutputPort` | 无 | 待 definition 权威决定（建议新增字段） |
| `OutputRef` | 无 | role 不进入运行时身份 |
| `EvaluatedOutputRef` | 无 | 参考执行器不拥有 role |
| `HistoryPortV1` | `main \| additional` | 必须来自 definition（或 legacy 合成，带标记） |
| mate `OutputRef` | 无 | legacy 不声明 role |
| `ReferenceTarget`/`OutputRefTarget` | 无 | consumer-side wrapper；不拥有 role |
| `HistoryRowOutputRef` | 无 | 行级 validity wrapper；role 由 `HistoryPortV1`/定义提供 |
| GS/Interop/query wire refs、`ProducedPort`/`SyntheticProducedPort` | 无 | 适配器/参考执行器记录；不得推导 role |
| `RecipeStepOutputRef` | 无 | recipe 内部引用；out-of-scope |

规则：

- 单输出必须恰有一个 `main`；读面校验失败码
  `history-schema/single-output-requires-main`；定义投影失败码
  `feature-definition/multiple-main-ports`（同一 `main` 端口 id 重复）。
- 多输出允许零或一个 `main`；多于一个 `main` 在读面以
  `history-schema/multiple-main-ports` 拒绝；S5-03 定义投影以
  `feature-definition/multiple-main-ports` 拒绝。
- `portId:"main"` 只允许 `role:"main"`；违反以
  `history-schema/port-role-conflict` 拒绝（单向限制）。
- role 不是身份，不进入 `OutputRef`；同一端口 role 变化若不改变业务语义，
  不应改变 revision；若改变输出语义，必须走 definition 版本化。
- 读面生成 role 时必须能解析定义；定义不可用就显式失败/不可用，不得
  自行推导或回退“唯一输出=main”。legacy 合成例外见 §1.2。
- 多输出的额外 role（超出 `main`/`additional`）仍归 S2-02/后续 schema 所有；
  本提案不发明新 role 词表。

#### 1.3.5 revision

| 形状/字段 | 类型/域 | 语义 | 角色 |
|---|---|---|---|
| `FeatureOutputPort.revision` | `OutputRevisionRule` 枚举：`increment-per-evaluation` / `content-addressed` / `stable-per-version` | 生成**策略**，不是数值 | definition policy |
| `OutputRef.outputRevision` | `OutputRevision` 正整数 `1..2_147_483_647` | canonical 运行时 pin | runtime target |
| `HistoryPortV1.revision` | `OutputRevision` 正整数 | 读投影的具体值 | read target |
| `EvaluatedOutputRef.outputRevision` | 字符串：`<featureId>:<portId>:revN`、`...:ca:<hash>`、`...:v<def>.p<params>` | 参考执行器值 | reference-only adapter |
| GS `GsOutputRef.outputRevision` | 字符串；必须通过 `parseOutputRevisionWire` 的 canonical decimal（`^[1-9][0-9]*$`） | wire 值 | protocol adapter |
| Interop `InteropOutputRef.outputRevision` | 字符串；必须通过同一 wire parser | wire 值 | interop adapter |
| query `FeaturePersistentRef.outputRevision` | 可选字符串；必须通过同一 wire parser | wire 值 | query adapter |
| `ProducedPort.outputRevision` | 字符串（参考执行器 `featureId:portId:revN` / `ca:<hash>` / `v<def>.p<params>`） | 参考执行器值；不是 canonical 数值 | op-result reference-only |
| `SyntheticProducedPort.outputRevision` | 可选字符串；执行器忽略 | 无 canonical 语义 | reference-executor input |
| `HistoryRowOutputRef.output`/`lastHealthyOutputRevision` | `OutputRef`（canonical）/可选 `OutputRevision` | validity wrapper + display-only last healthy | read wrapper；last healthy 不得当 current |
| `RecipeStepOutputRef` | 无 revision 字段 | 不适用 | out-of-scope recipe reference |
| mate `OutputRef.outputRevision` | `number`（未品牌化） | legacy 数值 | legacy adapter |
| X-33 interim `TopologyBinding.outputRevision` | 文档级单调 sequence + 每 Feature 最近成功求值 revision | 临时存储 | interim（非最终形状） |

字符串 → canonical 正整数 revision 的结论：

- `output-revision.ts` 的 `OutputRevision` 是品牌化正整数，canonical JSON 为
  number；`parseOutputRevisionWire` 只接受 `^[1-9][0-9]*$` 的十进制字符串。
  参考执行器的 `featureId:portId:revN` / `ca:<hash>` / `v<def>.p<params>`
  **不能**通过该 wire parser，也不能被截断/取模/hash 成整数。
- 因此本提案把 `EvaluatedOutputRef`（及其字符串 revision）声明为
  **legacy/reference-only adapter**：它不生产 canonical `OutputRevision`，
  不得直接喂给 `OutputRef`/`HistoryPortV1`。canonical 正整数 revision 必须
  由 ordered-history evaluator（S2）铸造。
- 若未来需要桥接参考执行器，只允许显式、有状态、经 CCB 的适配器：
  `increment-per-evaluation` 的 `revN` 可通过每 `(featureId, portId)` 计数器
  映射；`ca:<hash>`/`v<def>.p<params>` 只能作为“内容/版本是否变化”的检测器，
  在变化时从文档级单调计数器分配新整数、未变化时复用旧整数。该适配器不是
  canonical 来源，且不得把 hash 写成 revision。
- mate legacy 的 `number` 必须在边界经 `parseOutputRevision`；0、负数、
  小数、非安全整数、溢出均以 `output/invalid-revision` 拒绝。
- 读面 `HistoryPortV1.revision` 必须等于对应 `row.outputs[]` 的
  `OutputRef.outputRevision`；不一致以 `history-schema/port-revision-mismatch`
  拒绝。
- legacy 合成 `main` 的 revision = 1 只是读时占位
  （`LEGACY_MAIN_OUTPUT_REVISION`），不是持久 revision，也不得作为当前 pin
  消费。

推进语义（R-05）：

- canonical 整数 revision 的推进由定义层策略决定：
  `increment-per-evaluation` 每次成功求值递增；`stable-per-version` 与
  `content-addressed` 允许同一版本/同一内容返回同一 revision。因此同一逻辑
  输出的 canonical 整数序列在跨求值时是**非递减（non-decreasing）**，不是
  每次严格递增。
- `output-revision.ts` 当前注释写 “Positive, monotonically increasing
  logical output revision”。若 CCB 采用非递减语义，必须在
  FeaturePort/OutputRevision schema ADR 中把 “monotonic” 明确解释为
  non-decreasing，并同步该注释/契约版本；若要求严格递增，则必须废弃
  stable/content-addressed 的复用语义并另立 CCB 决定。该同步是契约决定，
  不能只靠改文档。
- 参考执行器的字符串 revision 不参与数值比较；“非递减”只适用于 evaluator
  铸造的 canonical 正整数。

---

## 2. 建议契约

### 2.0 canonical 三角色与适配器边界（“无第四套”的收口）

| 角色 | canonical | 允许的适配器/输入 | 不得成为 |
|---|---|---|---|
| definition | `FeatureOutputPort`（版本化后继，建议含 role）或 S5-03 `FeatureDefinitionPortV1`（CCB 二选一） | manifest `FeatureManifestOutputV1`；`RecipeStepOutputRef` 仅 recipe 内部（out-of-scope） | 第二套 definition 权威 |
| runtime | `OutputRef`（`history-contract.ts`） | `EvaluatedOutputRef`（reference-only）、`ReferenceTarget`/`OutputRefTarget`（consumer-side wrapper）、GS/Interop/query wire refs、mate `OutputRef`（legacy）、`ProducedPort`/`SyntheticProducedPort`（参考执行器记录） | canonical 运行时引用/第二套 canonical output ref |
| read | `HistoryPortV1`（`history-schema.ts`） | `HistoryRowOutputRef`（validity wrapper，内含 canonical `OutputRef`）、S2-02 `HistoryMultiOutputPortSpecV1` | 第二套读面语义 |

“不新增第四套”的准确含义是：**不新增第四种 canonical 角色，也不新增未分类的
端口/输出/引用形状**。§1.1 与 §1.1.1 列出的全部形状都归入上表或显式标注为
out-of-scope；`EvaluatedOutputRef`、GS/Interop/query wire refs、
`ReferenceTarget`/`OutputRefTarget` 与 mate `OutputRef` 是适配器/包装，
manifest 是输入，S5-03/`FeatureOutputPort` 是 definition 层的两个候选
（必须收口为一个权威）。任何新形状（例如 `FeaturePortReadV1`）只能是 read
层的别名/镜像，必须 1:1 映射到 `HistoryPortV1` 并列入冻结集，否则不得引入。

显式裁定：

- `ReferenceTarget`/`OutputRefTarget` 是 **consumer-side wrapper**，不是输出
  形状本身；`OutputRefTarget.ref` 直接是 canonical `OutputRef`，包装不铸造
  身份、仅作 API 边界包装、不新增 parser。
- `HistoryRowOutputRef` 是 **runtime validity wrapper**：`output` 字段是
  canonical `OutputRef`，`validity`/`lastHealthyOutputRevision` 是行状态/
  display；它不是第二套 canonical OutputRef，读面 target 仍是
  `HistoryPortV1`（WP-02）。
- `RecipeStepOutputRef` 是 **out-of-scope**：由 recipe 契约（ADR-MAP-07）
  拥有，只在同一 recipe 的 `needs` 内引用前序 step 端口；不得持久化为
  `OutputRef`，不得当作“第四套 canonical”。
- GS/Interop/query 是既有 wire/legacy adapter，`ProducedPort`/
  `SyntheticProducedPort` 是参考执行器的产出/输入记录；它们可以携带
  `outputRevision: string`，但 canonical 数值只能由 ordered-history
  evaluator 铸造（§1.3.5）。reference-target 的 `reference-target/*` 错误码
  是该边界既有词汇，不是 FeaturePort 新增错误码，也不构成第二套 validator。

### 2.1 唯一运行时输出引用

**建议**：继续使用 `history-contract.ts` 的 `OutputRef` 作为 canonical
运行时输出引用：

```ts
interface OutputRef {
  scope: RefScope;
  featureId: FeatureInstanceId;     // canonical; 不是 FeatureTreeEntry.id/stableId
  portId: string;                   // 稳定 port 身份，不是数组下标
  outputRevision: OutputRevision;   // 正整数 revision pin，不参与身份比较
  kind: BodyKind;
  bodySetId?: string;               // body set 身份（语义待 ADR）
  instancePath?: FeatureInstancePath;
}
```

- `scope` 必须是 same-document 或 fully-pinned，部分 scope fail-closed；
- `featureId` 不得回退 `id`/`stableId`/`bodyKey`/ECInstanceId；
- `portId` 不得由数组位置/序号派生；
- `outputRevision` 只用于“这份输出是否仍是同一代”的 pin；身份由
  `(scope, featureId, portId, instancePath?)` 决定；
- `bodySetId` 的 canonical 语义（body set vs body vs part）由 FeaturePort
  schema ADR 决定；不得用 `bodyKey` 代替；
- role 不进入 `OutputRef`；需要 role 的消费者从 definition/read 面解析。

### 2.2 `mate.ts` 旧 `OutputRef` 的收敛

- `mate.ts` 的 `OutputRef` 是既有局部形状（`outputKind/featureInstanceId/
  outputRevision/bodySetId`），无 `RefScope`；`outputKind` 与 `BodyKind` 只差
  `body` vs `solid`；
- 按 D-08 B，应提升为 canonical 身份类型 + 显式包装，**不得双持久化**；
- `reference-target.ts` 已提供 `canonicalOutputRefFromMateOutputRef`/
  `mateOutputRefFromCanonicalOutputRef` 作为显式边界适配器；mate 形状不因
  此成为 canonical，反向投影对 `instancePath` fail-closed；
- 本提案建议：在 FeaturePort/OutputRevision ADR 中定义迁移/别名窗口，
  mate/assembly 逐步改用 canonical `OutputRef`；迁移前保留 legacy 读取；
- 旧 `outputRevision: number` 必须经 canonical parser 校验，不得直接与
  品牌化 `OutputRevision` 混用；
- 不要求本次修改代码；不新增第二套 canonical。

### 2.3 `outputRevision` 语义（AUD-09）

- 正整数字段，`1..OUTPUT_REVISION_MAX`（`2_147_483_647`），canonical JSON
  number；不换行/不截断；
- **推进语义（按策略）**：`increment-per-evaluation` 每次成功求值递增；
  `stable-per-version` 与 `content-addressed` 允许同一版本/同一内容复用同一
  revision。因此同一逻辑输出（`scope+featureId+portId+instancePath`）的
  canonical 整数序列在跨求值时是**非递减（non-decreasing）**，不是每次严格
  递增；
- **与既有注释对齐（R-05）**：`output-revision.ts` 当前注释写
  “Positive, monotonically increasing logical output revision”。若采用本提案
  的非递减语义，必须在 FeaturePort/OutputRevision schema ADR 中把
  “monotonic” 明确解释为 non-decreasing，并同步该注释/契约版本；若要求
  “每次求值严格递增”，则必须废弃 stable/content-addressed 的复用语义并
  另立 CCB 决定。该同步是契约决定，不能只靠改文档；
- 不是内容哈希、changeset、historyPosition、rowId、ECInstanceId；
- 不是身份：同端口 revision 变化不改变 feature/port 身份；
- 策略到数值的推进（建议）：

  | 策略 | 何时推进数值 | 何时复用 |
  |---|---|---|
  | `increment-per-evaluation` | 每次成功求值 +1 | 不适用 |
  | `content-addressed` | 仅当内容 hash 变化时分配新整数 | 内容相同则复用上一整数 |
  | `stable-per-version` | 仅当 definition/params 版本 pin 变化时分配新整数 | 同版本重复求值复用 |

  上述数值由 ordered-history evaluator 从文档级单调计数器分配；参考执行器的
  字符串只是检测器（见 §1.3.5），不是数值来源。
- **pin 规则**：
  - **同序求值**（producer 与 consumer 在同一次 ordered evaluation 中）允许
    省略 pin；`HistoryRowInputRef.expectedOutputRevision` 可选，省略即
    “same ordered evaluation”，由校验器按该次求值解析；
  - **跨行且非同序求值**（回放、preview 引用已提交输出、迁移、重新打开）、
    **跨版本/跨 checkpoint**、**跨文档/外部消费**（assembly/mate/Derived/
    外部绑定）必须显式 pin；缺失或不匹配 fail-closed
    （`history/output-revision-mismatch` / `output/invalid-revision`）；
  - 不得“取最新”、“last-healthy 冒充 current”；只读树读取不触发求值；
  - 读面返回的 revision 是快照值，不因读取而推进。

### 2.4 `main` 与多输出（AUD-07 错误码）

| 场景 | 建议 |
|---|---|
| 单输出 feature | 必须恰有一个 `role:"main"` 端口；读面校验 `history-schema/single-output-requires-main`；定义投影按 `feature-definition/multiple-main-ports` 拒绝重复 `main` |
| 多输出 feature | 每个 output 显式声明 port；允许零或一个 `main`；其余 `additional` |
| 多输出零 `main` | 合法；表示没有默认输出；下游必须显式绑定 portId |
| 多输出一个 `main` | 合法；表示有一个默认/主输出；不得隐式替代显式绑定 |
| 多输出多个 `main` | 拒绝：读面 `history-schema/multiple-main-ports`；S5-03 定义投影 `feature-definition/multiple-main-ports` |
| `portId:"main"` | 只允许 `role:"main"`；否则 `history-schema/port-role-conflict` |
| 多输出缺显式 spec | 拒绝：`history-schema/multi-output-requires-explicit-ports` |
| legacy 单输出 | 读时合成 `main`（`synthesizeLegacyMainPort`），不批量改写；标记 `legacyMainSynthesized`；新写入必须显式 port |

- 裸写 `multiple-main-ports` 不是 canonical 名称；必须带
  `history-schema/` 或 `feature-definition/` 命名空间。
- 多端口顺序以 `row.outputs` 为准；S2-02 校验
  `history-schema/port-order-mismatch`；单生产者冲突以
  `history-schema/duplicate-port-producer` 拒绝。

### 2.5 Split 双侧（建议，D-R5/CCB 定）

- **建议**：两个显式 body 端口（例如 `split.sideA`/`split.sideB`，名字 TBD），
  默认**零 `main`**，因为双侧没有天然主侧；下游必须显式选择；
- 每个端口单生产者；输出 body/part 身份稳定；不得用 body 数组下标；
- 端口 role 由 definition 权威声明（§1.2），不得由读面按“唯一/第一个”猜；
- 失败/半输出零写；undo/冷开后端口/目标不变；
- 若 CCB 要求一个 `main`，则必须指定哪一侧为主，且不得隐藏另一侧。

### 2.6 Mirror new-body（建议，D-R5/CCB 定）

- **建议**：源体保留其现有端口（单输出时为 `main`），新 body 为
  `additional` 端口；新 body 必须有稳定 `BodyId`；
- 不得把源+新体隐式合并为一个 body；不得让下游只靠“唯一 body 源”读取；
- merge scope/keep original 的语义按 Onshape live；本提案不实现。

### 2.7 X-33 迁移窗口（AUD-09）

当前 interim 事实（`EXCEPTIONS.md` X-33）：

- `TopologyBinding.outputRevision` 寄存在
  `DocumentIdentity.jsonProperties.luban.outputRevision`；
- 只有**文档级单调 sequence + 每 Feature 最近成功求值 revision**，只有隐式
  `main` 端口；没有 `FeaturePort` 元素；
- 只在该 FeatureOp 的 `EditTxn` 内写；undo/redo 历史回放不 stamp；
- authority 与 binding 同事务；缺失/损坏/前向版本 fail-closed。

目标：每个**逻辑输出**（`scope+featureId+portId+instancePath`）一个 revision，
per-port 记录。迁移规则（建议）：

1. 先批准 FeaturePort/OutputRevision schema ADR 与迁移窗口；不得先迁移后批。
2. 定义 canonical 持久形状与 **id-map**：
   - 仅当旧记录的 Feature 在迁移时**恰好只有一个隐式 `main` 输出**时，允许
     `{featureId, R} → {featureId, "main", R}` 的 identity 映射，保留原数值 R；
   - 任何多输出/无端口/端口无法唯一确定的旧 binding **不得猜测**映射到某个
     portId；必须 fail-closed，等待显式重新求值/绑定；
   - id-map 必须持久、可审计、可回读。
3. 迁移必须包含**回读校验**：新 canonical 记录的
   `(scope, featureId, portId, revision)` 与 id-map 逐项比对；缺失/不匹配
   fail-closed，不写“半迁移”状态。
4. 旧/新双读 + 回滚 fixture：interim 在迁移窗口内只读；迁移后不得双写；
   interim 的移除按 ADR 时间表。
5. 单输出迁移不改变已有 output 身份/revision 数值语义；多输出是新能力，
   不能用旧 per-Feature revision 重新解释，也不能在迁移前宣称多输出可用。
6. 迁移前不宣称严格 FeaturePort；多输出 port 语义落地前不宣称严格
   FeaturePort/多输出；失败零写、可回滚。

---

## 3. 版本与兼容（AUD-08/AUD-14）

### 3.1 版本事实

- `LubanFeatureRpcInterface.interfaceVersion` 工作树为 **1.90.0**；按
  `INTERFACE-FREEZE-MATRIX.md`，1.90.0 为工作树、**CCB 未签字、未发布、
  未启用**；DQ-01 仍待 CCB。
- “1.90 只减不增”在 DQ-01 签收前只是建议规则，不是已生效冻结。准确表述：
  **若 DQ-01 按推荐签收，则 1.90 只减不增；本提案不依赖该签收，所有新增
  字段/方法均按 1.91 提案。**
- 本提案不做实现、不新增 RPC 方法、不启用任何能力；v1 仍是产品默认写路径。

### 3.2 握手兼容矩阵

`isVersionCompatible(backend, frontend)` 语义：同 major 且 backend minor ≥
frontend minor。据此：

| backend | web/client | 握手 | 行为 |
|---|---|---|---|
| 1.90 | 1.90 | 兼容 | 现状 |
| **1.91** | **1.90** | **兼容**（backend minor ≥ frontend minor） | 旧方法/字段逐字兼容；旧客户端忽略新增字段；旧客户端不会调用其不认识的新方法 |
| **1.91** | **1.91** | **兼容** | 新字段/读 DTO 按 §3.3 三态；由 capability/flag 决定是否可用 |
| **1.90** | **1.91** | **不兼容** | `isVersionCompatible` 为 false；客户端必须显式提示升级；**不存在“新方法不存在→回退旧方法”的场景** |

- “旧 backend + 新客户端”在 minor 新前端下是握手失败，不是方法缺失回退；
  可回退/显式不可用只发生在 **1.91 backend + 1.91 web 但能力被 flag 关闭**
  的同版本场景。
- 1.91 backend + 1.90 web 时，若新字段被下发，旧客户端必须忽略；backend
  不得对 v2/新字段静默 strip（沿用 R2 门方向，未实现、不宣称已保护）。

### 3.3 1.91 + 1.91 的三态

| 状态 | 行为 |
|---|---|
| `default-off` | 新读 DTO/新字段默认不返回；读面仍是旧形状；不得用旧形状冒充新语义 |
| `explicitly-unavailable` | 方法/能力存在但 flag 关闭、base/precondition 不满足或后端未实现：返回稳定错误/显式 capability 不可用；不得猜测、不得回退到“唯一输出/最新 revision” |
| `enabled` | 返回完整新字段；消费者按 §1.3/§2.3 校验；不匹配 fail-closed |

### 3.4 导出/冻结集（AUD-11）

本提案不导出任何新符号；以下只是**若** CCB 选择导出 `HistoryPortV1` 或新的
read DTO 时必须一并冻结的最小集合。

方案 A：从 `modeling/index.ts` 导出 `HistoryPortV1`（read 类型 + 常量）：

| 类别 | 名称 | 现状 | 说明 |
|---|---|---|---|
| type | `HistoryPortV1` | `history-schema.ts` internal | 读面端口 DTO |
| type | `HistoryPortRole` | internal | `main \| additional` |
| const | `HISTORY_PORT_ROLES` | internal | role 词表 |
| type | `HistoryPortCardinalityV1` | internal | `{min,max:number\|null}` |
| type | `HistoryPortFeatureIdKind` | internal | `featureInstanceId \| legacyStableId` |
| const | `HISTORY_PORT_FEATURE_ID_KINDS` | internal | featureIdKind 词表 |
| const | `LEGACY_MAIN_PORT_ID` | internal | legacy `main` 端口名 |
| const | `LEGACY_MAIN_OUTPUT_REVISION` | internal | 读时占位 revision = 1 |
| const | `SINGLE_PORT_CARDINALITY` / `MULTI_PORT_CARDINALITY` | internal | `{1,1}` / `{1,null}` |
| 已 public | `BodyKind`、`OutputRevision`、`OUTPUT_REVISION_MAX`、`parseOutputRevisionWire` | public | 传递类型/边界 parser，无需重复导出 |
| 可选 | `parseHistoryPortV1`（纯 parser） | internal | 若导出，需同时决定 `HistorySchemaError`/`HistorySchemaErrorCode` 是否进入 public 面；建议首切片只导出类型+常量，parser 后置 |

方案 B：新 `FeaturePortReadV1` public DTO：

- 字段必须与 `HistoryPortV1` 1:1（`featureId/featureIdKind/portId/revision/
  kind/cardinality/role`），不得重定义语义；
- 仍需要上表的 role/cardinality/featureIdKind 传递类型（可以同名复用或显式
  别名）；
- 禁止第二个 parser/validator；只能复用同一校验实现，或明确“只做类型镜像、
  不校验”。

`ReferenceTarget`/`OutputRefTarget` 与 reference-target adapter 已由
`modeling/index.ts` public；本提案不新增、不改名这些符号。若 CCB 选择把它们
纳入冻结面，只需登记现状，不得将它们升级为 canonical，也不得为它们新增第二个
parser/validator。

若 CCB 选择 S5-03 为 role 权威且跨仓消费者需要 definition 类型，则需在冻结集
二选一：

- 导出 `FeatureDefinitionPortV1` + `FeatureDefinitionPortRole` +
  `FeatureDefinitionOutputKind`（及 role 常量）；或
- 定义只读投影，把 role/cardinality 展平进 `HistoryPortV1`/`FeaturePortReadV1`，
  definition 内部实现不导出。

冻结/发布条目（若导出）：

- `docs/architecture/modeling-contract-freeze.json` 与
  `docs/contracts/contract-bundle.json` 同 PR 更新；
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 对应行更新；
- shared 包版本 bump + 双端同发布；
- 若未新增/修改 RPC 方法，则不改 `LubanFeatureRpcInterface.interfaceVersion`；
  若未来把读 DTO 挂到 RPC，则按 1.91 列车统一处理；
- 不删除 `mate.ts` legacy `OutputRef` 读取，直到迁移完成；
- 若同一读 RPC 还返回 `HistoryTreeRowV1`/`LegacyHistoryRowV1`，其传递类型
  （`S2HistoryRow`、`LegacyHistoryFeatureOwner` 等）由 WP-02 的冻结集单列；
  本文件只负责端口 DTO 的传递类型。

---

## 4. 错误码词表（AUD-07）

本提案**不新增**错误码；以下全部复用现有精确名称。裸写
`multiple-main-ports` 不是 canonical。

| 场景 | 精确错误码 | 来源 |
|---|---|---|
| 定义重复 portId | `feature-definition/duplicate-port` | S5-03 |
| 定义重复 `main` 端口 id | `feature-definition/multiple-main-ports` | S5-03 |
| 读面多 `main` | `history-schema/multiple-main-ports` | S2-01/S2-02 |
| 单输出未投影为 `main` | `history-schema/single-output-requires-main` | S2-01 |
| `portId:"main"` 但 role 非 main | `history-schema/port-role-conflict` | S2-02 |
| 多输出缺显式 spec | `history-schema/multi-output-requires-explicit-ports` | S2-02 |
| 重复 portId（读面） | `history-schema/duplicate-port` | S2-01 |
| 单生产者冲突 | `history-schema/duplicate-port-producer` | S2-01 |
| 端口 kind 不匹配 | `history-schema/port-kind-mismatch` | S2-01 |
| 端口 revision 不匹配 | `history-schema/port-revision-mismatch` | S2-01 |
| 消费者 pin 不匹配 | `history/output-revision-mismatch` | F-01/history-contract |
| 端口 owner 不匹配 | `history-schema/port-owner-mismatch` | S2-01 |
| 端口顺序不匹配 | `history-schema/port-order-mismatch` | S2-01/S2-02 |
| 非法 portId | `history-schema/invalid-port-id` | S2-02 |
| 非法 cardinality | `history-schema/invalid-cardinality` | S2-01 |
| revision 域非法 | `output/invalid-revision` | F-01 |
| 部分 scope/未 pin scope | `output/unpinned-scope` | history-contract |
| 非法 kind | `output/invalid-kind` | history-contract |
| legacy 身份字段混用 | `output/legacy-identity-field` | history-contract |

- 命名空间是强制前缀：`history/`、`output/`、`history-schema/`、
  `feature-definition/` 不得省略或互换。
- reference-target adapter 使用既有 `reference-target/*` 错误码（如
  `reference-target/unrepresentable-field`、`reference-target/invalid-revision-wire`）；
  它们是边界适配器的既有词汇，不是 FeaturePort 新增码，也不进入
  `history-schema/`/`feature-definition/` 词表。
- 若未来确需新码（例如迁移期的“多输出旧 binding 不可判定”），必须由 CCB
  在既有命名空间内出具单一词表并列入“新增 vs 复用”表；不得新增近似重复码
  （如 `history/duplicate-row` 式）。

---

## 5. 待 ARB/CCB 决定的问题

1. definition 权威：`FeatureOutputPort` 版本化后继新增 `role`，还是沿用
   S5-03 `FeatureDefinitionPortV1`；若沿用 S5-03，导出/冻结还是只读投影。
2. 逻辑 kind 映射确认：`body → solid`、`sheet → sheet`、`curve → wire|curve`、
   `plane → plane`；`point`/`mateConnector`/`composite` 的版本化词表扩展。
3. cardinality：是否只允许 `{1,1}`/`{1,null}` 作为 `one|many` 等价；是否
   需要 `{0,...}`/`{n,...}`（需版本化 definition/manifest 变更）。
4. `outputRevision` 推进：本提案选择“按策略推进；increment-per-evaluation
   每次成功求值递增，stable-per-version/content-addressed 允许同一版本/
   同一内容返回同一 revision，因此跨求值非递减”。是否改为“每次求值严格
   递增并废弃 stable/content-addressed 复用”；若维持非递减，如何同步
   `output-revision.ts` 的 “monotonically increasing” 注释/契约版本（R-05）。
5. 参考执行器字符串 revision：确认 reference-only，不进入 canonical；是否
   需要经 CCB 的有状态桥接器。
6. pin 范围：确认“同序求值可省略、跨行/跨版本/外部消费必须 pin”；与
   `expectedOutputRevision?` 的省略语义逐字一致。
7. X-33 迁移：单输出 identity id-map、回读/回滚 fixture、多输出旧 binding
   fail-closed 的稳定码与时间表。
8. 导出面：`HistoryPortV1` 直接导出还是新 `FeaturePortReadV1` 镜像；传递
   类型与冻结集（§3.4）；`ReferenceTarget`/reference-target adapter 维持
   现状 public 是否需要在冻结集中登记（登记现状，不升级为 canonical）。
9. Split 双侧是否零 `main`；Mirror new-body 的源/新体 role。
10. DQ-01/1.90 条件签收与 1.91 列车边界；1.91 三态的 capability 名称。

---

## 6. 验收（AF-1 文档级）

- DQ-01/DQ-14/DQ-26 作出决定；S2-02 AIRR 获 Owner 批准；
- FeaturePort/OutputRevision schema ADR 草案评审通过（或明确后置条件）；
- definition 权威、§1.1/§1.1.1 全部形状分类与逐字段映射（portId/kind/
  cardinality/role/revision）、导出/冻结集、X-33 迁移写入契约文档；
- R-05：`outputRevision` 非递减 vs 严格递增的 CCB 决定，以及
  `output-revision.ts` 注释/契约版本的同步记录；
- 1.91 兼容矩阵与三态写入契约文档；
- 仍无实现；AF-2 另立开工授权。

---

## 7. 不宣称

- 本文件不是 ADR 批准、不是接口冻结、不是 RPC/schema 实现、不是实现授权或
  证据。
- 不宣称 FeaturePort/OutputRevision 获得批准、完成迁移或已实现；不宣称严格
  FeaturePort 或多输出可用。
- 不宣称 §1.1/§1.1.1 所列形状的映射/role 权威已决定；它们仍是待
  CCB/ARB 的提案。不宣称 R-01/R-05 已关闭。
- 不宣称 Split 双侧/Mirror new-body/多输出可用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

---

## 8. 审计响应（2026-12-11）

本小节逐条记录对 `AF-1-CONSISTENCY-AUDIT-2026-12-11.md` 及
`AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`（R-01/R-05）中与 WP-03
相关审计意见的文本处理状态。所有条目仍为 **Proposed/Pending**；没有批准、
没有冻结、没有实现授权。

| 审计项 | 处理状态（本次文本） | 仍需 CCB/ARB |
|---|---|---|
| **AUD-02**（blocking） | 已把 §0.1/§1.1 的“三个层次”改为 §1.1 + §1.1.1 的完整盘点，并标注 authoring input / definition / runtime / read / reference-only / legacy-reference adapter / out-of-scope；新增 §1.3 逐字段映射（portId/kind/cardinality/role/revision）、§2.0 canonical 三角色收口、§1.2 role 权威候选、§1.3.2 kind 词表映射、§1.3.3 cardinality 等价/迁移、§1.3.5 字符串 revision 适配结论（`EvaluatedOutputRef` 定为 reference-only，整数由 S2 evaluator 铸造） | definition 权威二选一；kind/cardinality 映射确认；导出/读投影选择；§5 第 1–3、8 项 |
| **AUD-07**（important） | §2.4 与 §4 全部改用精确命名空间码（`history-schema/multiple-main-ports`、`feature-definition/multiple-main-ports`、`history-schema/single-output-requires-main`、`history-schema/port-role-conflict`、`history-schema/duplicate-port-producer` 等）；明确裸 `multiple-main-ports` 不是 canonical；本提案不新增码 | CCB 出具单一错误码词表；§5 第 10 项 |
| **AUD-08**（important） | §3 已按 `isVersionCompatible` 重写矩阵：1.91 backend + 1.90 web 兼容、1.91 + 1.91 三态、1.90 backend + 1.91 web 握手不兼容且无方法回退；把“1.90 只减不增”改为 DQ-01 条件句，本提案不依赖该签收 | DQ-01（CCB）；1.91 三态 capability 命名；§5 第 10 项 |
| **AUD-09**（important） | §2.3 改为“按策略推进；stable/content-addressed 复用同一版本/同一内容时返回同一 revision，因此同一逻辑输出跨求值非递减”，并列出三种策略的推进/复用；严格递增备选记录为待 CCB；pin 限定为跨行（非同序）/跨版本/外部消费，保留同序求值省略；§2.7 增加 X-33 per-Feature→per-port 的 id-map/回读/fail-closed 与“多输出前不宣称严格 FeaturePort” | 推进策略二选一；X-33 迁移时间表与稳定码；§5 第 4–7 项 |
| **AUD-11**（important） | §3.4 列出若导出 `HistoryPortV1`/新 read DTO 所需的传递类型（`HistoryPortRole`、`HistoryPortCardinalityV1`、`HistoryPortFeatureIdKind`、常量与 parser 取舍）以及冻结/发布条目；S5-03 角色权威的导出或只读投影二选一已写入 | CCB/ARB 选定导出路径、parser 是否 public；§5 第 8 项 |
| **AUD-14**（minor，WP-03 范围） | 修正 §3 的 1.90 事实与“新客户端对旧 backend 回退”措辞，改为握手失败/同版本三态；1.90 只减不增改为条件句。AUD-14 的其余条目属于 WP-01/02/06，不在本文件范围 | DQ-01；文档级复核；§5 第 10 项 |

### 8.1 Round-1 复核项处理状态（R-01/R-05）

| 审计项 | 处理状态（本次文本） | 仍需 CCB/ARB/复核 |
|---|---|---|
| **R-01**（blocking，AUD-02 残留） | 新增 §1.1.1：逐项列出 `ReferenceTarget`/`OutputRefTarget`、reference-target 转换函数、`ProducedPort`、`SyntheticProducedPort`、`GsOutputRef`、`InteropOutputRef`、query `FeaturePersistentRef`、`RecipeStepOutputRef`、`HistoryRowOutputRef`，并标注角色/是否进入 target/映射入口；§1.2/§1.3/§2.0 同步；明确 `ReferenceTarget`/`OutputRefTarget` 是 consumer-side wrapper、`HistoryRowOutputRef` 是 runtime validity wrapper、`RecipeStepOutputRef` out-of-scope，shared 只有一种 canonical `OutputRef` | 审计复核该分类是否接受；CCB 是否接受该分类/是否需要把某适配器登记入冻结集 |
| **R-05**（important，AUD-09 残留） | §0.2 #4、§1.3.5、§2.3、§5 已统一为“按策略推进；stable/content-addressed 复用同一版本/同一内容时返回同一 revision，因此跨求值非递减”；明确 `output-revision.ts` 的 “monotonically increasing” 注释必须在 FeaturePort/OutputRevision ADR 中按 non-decreasing 解释或同步修改（含契约版本）；严格递增备选要求废弃复用并另立 CCB 决定 | CCB/ARB 对非递减 vs 严格递增、契约注释/版本同步作出记录 |

> 本节不构成审计通过或冻结建议；AUD-02/R-01 的文本修订仍待复核，
> AUD-09/R-05 的语义选择仍待 CCB/ARB 记录；本文件仍为 Proposed/Pending。
