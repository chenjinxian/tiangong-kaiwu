# AF-1 附录 — S7 Form Model / Command Descriptor 类型定义（AUD2-01 类型未定义部分）

> **状态：Proposed / Pending。本文件不是 S7 ADR 批准、不是 shared 类型冻结、
> 不是接口冻结、不是 RPC/schema 变更、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。** 所有类型名/字段/槽位均为**建议**，最终由
> ARB/CCB 决定；正式 shared 类型/导出/版本必须经 S7 ADR 与 CCB（S7-CCB-01/
> 02/06 等）。
>
> 日期：2026-12-11
>
> 目的：为
> `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
> **AUD2-01** blocking 中“`FeatureFormInputV1`/`FeatureFormOutputV1` 类型未定义、
> form/command 类型只有名字”的部分提供**规范形状提案**，使 WP-05 form artifact
> 的 `inputs`/`outputs` 槽位与 S7 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`
> 可被逐字段评审。仍不批准 S7、不写代码、不把任何类型写入 shared。
>
> 依据：
> - `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
>   §4.1（`FeatureCommandDescriptorV2`）、§5.1（`FeatureFormModelV2`/
>   `UiFieldSpecV1`）；Draft/Pending，S7-CCB 未签
> - `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
>   §2.2.1（artifact/entry/槽位绑定/摘要层级）、§2.5（命令单一投影）、
>   §3.2（冻结导出集）
> - `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
>   §1.2/§1.3/§2.0/§5 Q1（definition 权威二选一、kind/cardinality 映射、
>   `HistoryPortV1`）
> - `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
>   （`FeatureDefinitionInputV1`/`FeatureDefinitionPortV1`/
>   `FeatureDefinitionStructuralKeyV1`；internal）
> - `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
>   （`FEATURE_INPUT_SOURCES`/`FEATURE_INPUT_ROLES`/`FEATURE_INPUT_TYPES`/
>   `FEATURE_OUTPUT_KINDS`/`FEATURE_STRUCTURAL_KINDS`/`FEATURE_RISK_VALUES`/
>   `FEATURE_HITL_VALUES`/`FEATURE_PREVIEW_VALUES`）
> - `luban-cad/packages/shared/src/modeling/history-schema.ts`
>   （`HistoryPortV1`；internal）
> - `luban-cad/packages/shared/src/modeling/params.ts`
>   （`FieldSpec`/`FieldCondition`/`FieldToleranceSpec`）
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
>   （legacy `FeatureFormModel`/`FeatureFormField`；窄 DTO，非 v2 源）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 范围与不宣称

### 0.1 本附录回答什么

1. `FeatureCommandDescriptorV2` 的完整字段/槽位（与 S7 ADR §4.1 逐字段一致）；
2. `FeatureFormModelV2` 的完整字段/槽位（与 S7 ADR §5.1 逐字段一致），并明确
   `definitionVersion` 为 `number`；
3. `FeatureFormInputV1` 的唯一规范形状：绑定 S5-03 `FeatureDefinitionInputV1`，
   不是第二套输入 DTO；
4. `FeatureFormOutputV1` 的唯一规范形状：绑定 WP-03 definition 端口四字段投影
   （或 `HistoryPortV1` 读投影的逐字段关系），不新增第二套端口；
5. `UiFieldSpecV1`：只引用/补全 S7 ADR §5.1，不复制第二套；
6. form entry 的包装不变量：只包装
   `{readiness, formModel, command, formModelDigest}`，不重复 command 字段；
7. 摘要层级：`manifestHash → contractHash → formModelDigest → formModelHash`；
8. shared 现状（尚未定义）与提升边界；
9. 仍待 ARB/CCB 的问题清单（含 S7-CCB-01..09 登记关系）。

### 0.2 本附录不回答什么

- 不是 S7 ADR 的批准、修订或替代；S7 ADR 仍 Draft/Pending，S7-CCB 未签。
- 不是 shared 类型冻结：本附录不新增/修改 `luban-cad/packages/shared/src`
  任何文件，不导出任何符号，不 bump 包版本，不改 `interfaceVersion`。
- 不是实现授权：不实现 form model/artifact/RPC/schema，不生成产品默认值/
  禁用态，不删除任何 legacy 对话框。
- 不重新定义 WP-05 的 artifact 包装（`FeatureFormModelArtifactV1`/
  `FeatureFormModelAnchorV1`）与 WP-03 的 canonical 端口形状；artifact/entry
  形状仍以 WP-05 §2.2.1 为准，端口权威仍以 WP-03 §5 Q1 的二选一为准。
- 不把 `FeatureFormInputV1`/`FeatureFormOutputV1` 提升为独立 DTO；二者只是
  S7 `FeatureFormModelV2` 的**槽名**，其规范形状分别来自 S5-03 与 WP-03。
- 不宣称任何类型已在 shared 定义、已冻结、已实现或已进入 wire；不宣称
  `paramVersion>0`、manifest-driven 表单可用、任何 UI 行 accepted。
- 不改变 Gate/Stage/release/能力账本/冻结矩阵；不宣称审计通过
  （AUD2-01 仍未关闭，见 §14）。

---

## 1. 权威层级与“单一形状”规则

| 层 | 文档/来源 | 本附录的角色 |
|---|---|---|
| 类型本体 | S7 ADR §4.1/§5.1 | **唯一**定义 `FeatureCommandDescriptorV2`/`FeatureFormModelV2`/`UiFieldSpecV1` 的字段名与字段清单；本附录逐字段引用，不改名 |
| 输入槽位 | S5-03 `FeatureDefinitionInputV1`（`feature-definition-v1.ts`，internal） | `FeatureFormInputV1` 只是槽名/别名；不是第二套输入 DTO |
| 输出槽位 | WP-03 §1.2/§2.0/§5 Q1 的 definition 权威（二选一） | `FeatureFormOutputV1` 是四字段投影；不是第三套端口形状 |
| 结构键槽位 | S5-03 `FeatureDefinitionStructuralKeyV1`（internal） | 原样复用；不来自 `FeatureOutputPort` |
| 校验权威 | `params.ts` `FieldSpec` + `feature-params-schema` + `validateFeatureParamsAgainstSchema` | `UiFieldSpecV1` 只是展示包装；本附录不复制校验器 |
| artifact 包装 | WP-05 §2.2.1 | entry 四字段包装与摘要层级；本附录只确认不变量，不重定义 |
| legacy | `LubanFeatureRpcInterface.ts` `FeatureFormField`/`FeatureFormModel` | 冻结、零新增消费方；**不是** v2 表单源 |

**单一形状规则**：

1. 同一类型只有一个定义处（S7 ADR）；WP-05、本附录、任何 web 代码都不得
   平行定义或扁平化第二套。
2. 同一语义只有一个 canonical 来源 + 一个执行点 + 一个读面；form
   `inputs`/`outputs`/`structuralKeys` 分别绑定 S5-03/WP-03/S5-03，不在
   UI/WP-05 重铸身份。
3. 任何名字/字段变化只能经 S7 ADR 修订 + CCB；本附录不是变更通道。
4. 未知字段/未知枚举/未知版本一律 fail-closed；不得静默丢弃或猜测。

---

## 2. `FeatureCommandDescriptorV2`（建议；与 S7 ADR §4.1 逐字段一致）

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

### 2.1 槽位说明与不变量

| 槽位 | 类型/值域 | 来源/规则 |
|---|---|---|
| `commandId` | `string`（非空） | manifest `toolSpec.commandId`；ribbon/palette/快捷键/Agent 共用 |
| `toolId` | `string?` | 既有 iTwin toolId；有则复用，不新建第二套工具身份 |
| `labelKey`/`tooltipKey` | `string` i18n key | 不得放自由文案；en/zh-CN 对称 |
| `iconKey` | `string?` | 自研/MIT 资产；不复制 Onshape 资产 |
| `ribbonGroup` | S7 §4.1 十一个分组词表 | 与 interface registry 行一致；未知值 fail-closed |
| `order` | `number?` | 显示顺序；不是身份 |
| `shortcut` | `string?` | 仅登记有 live 证据的快捷键；无证据不猜 |
| `capabilityKey` | `string`（非空） | 必须等于 `commandId`（S5-01 runtime 已校验 `capability.key == toolSpec.commandId`） |
| `capabilityState` | `full`/`gated`/`blocked-license`/`blocked-kernel`/`unavailable` | **能力账本/证据门的只读投影**，不是 authoring 输入（§2.3） |
| `gatedReasonKey` | `string?` i18n key | 诚实原因；`blocked-*` 不提供假入口 |
| `featureType` | `string?` | 参数化特征入口；若与 form model 同场，必须等于 `formModel.featureType` |
| `risk`/`hitl` | `safe`/`destructive`；`none`/`preview+confirm` | 来自 manifest；`destructive` 必须 `preview+confirm`（S5-03 已校验）；与 `formModel.risk`/`hitl` 一致 |
| `contractHash` | `string` | 静态身份摘要；覆盖范围见 §9 |

### 2.2 `contractHash` 覆盖范围（WP-05 §2.2.1）

覆盖命令 descriptor 的**静态身份**：`commandId`/`toolId?`/`labelKey`/
`tooltipKey?`/`iconKey?`/`ribbonGroup`/`order?`/`shortcut?`/`capabilityKey`/
`featureType?`/`risk?`/`hitl?`。

**不覆盖** `capabilityState`/`gatedReasonKey`：二者是能力账本的只读投影，
账本变化不得导致 check-in 生成物或摘要 churn。

### 2.3 `capabilityState`/`gatedReasonKey` 的运行时覆盖

- 生成器**不读取**能力账本、不把 `capabilityState`/`gatedReasonKey` 写入
  authoring 输入。
- artifact 内使用固定占位 `capabilityState: 'unavailable'`（不写
  `gatedReasonKey`）；运行时以账本为准覆盖显示态。
- 若 CCB 要求字段 optional 或 read-time overlay，必须在 S7 批准时调整
  （WP-05 §4 Q3）；本附录不预判。
- 能力状态只读投影自能力账本/证据门；UI 不得自造 `full`。

---

## 3. `FeatureFormModelV2`（建议；与 S7 ADR §5.1 逐字段一致）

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
```

### 3.1 字段表与绑定

| 字段 | 类型 | 来源/规则 |
|---|---|---|
| `featureType` | `string`（非空） | entry 身份；`entries` 按它升序且唯一（§8） |
| `paramsVersion` | `number`（整数） | manifest `paramVersion`；当前 21/21 为占位 `0`。**不是** RPC `ParamsEnvelope.paramsVersion`（v1/v2 写声明），二者不得混用（WP-05 §2.4.2） |
| `definitionVersion` | `number?`（整数） | **明确为 `number`**。每 featureType 的 definition 整数 revision；取值规则由 CCB 定（建议从 0/1 起，WP-05 §4 Q13）。**禁止**写入 S5-03 的 `FEATURE_DEFINITION_V1_SCHEMA_VERSION = 'feature-definition/1'` 字符串；该字符串只作内部 schema-slice 版本/`contractHash` 输入，不进入 wire |
| `labelKey`/`descriptionKey` | `string`/`string?` i18n key | 不自由文本；en/zh-CN 对称 |
| `risk` | `'safe' \| 'destructive'` | `FEATURE_RISK_VALUES` |
| `hitl` | `'none' \| 'preview+confirm'` | `FEATURE_HITL_VALUES`；`destructive` ⇒ `preview+confirm` |
| `preview` | `'none' \| 'shadow'` | `FEATURE_PREVIEW_VALUES` |
| `fields` | `UiFieldSpecV1[]` | S7 §5.1 唯一形状（§4）；顺序=数组序 |
| `inputs` | `FeatureFormInputV1[]` | 绑定 S5-03（§5） |
| `outputs` | `FeatureFormOutputV1[]` | 绑定 WP-03 四字段投影（§6） |
| `structuralKeys` | `FeatureDefinitionStructuralKeyV1[]` | S5-03 形状原样复用（§7） |
| `contractHash` | `string` | form model 语义内容摘要（§9） |
| `manifestHash` | `string?` | 引用 S5-01 manifest artifact 的同一 `manifestHash`（§9） |

### 3.2 不变量

1. **创建/编辑同构**：同一 `FeatureFormModelV2` + 同一字段渲染器；
   `mode: 'create'|'edit'` 只影响初始值回显、结构键只读与 Final/回滚预览。
2. **校验唯一**：硬校验只走 shared `FieldSpec` + params schema +
   `validateFeatureParamsAgainstSchema`；`UiFieldSpecV1` 的 disabled/visible
   只是 UX，隐藏但 required 的字段仍返回稳定错误。
3. **默认值证据**：`default` 只能来自 `defaultsEvidence`；无证据不得显示
   自造默认值，不得用 0/枚举首项猜测。
4. **结构键只读**：`readOnlyOnEdit=true` 不得经 `updateParams` 翻转；
   C+ 修复只允许契约允许的 ref 槽位（WP-05 §2.7 / AUD2-16）。
5. **单一 state**：表单不持有第二套 plan/undo/预览/校验状态；提交载荷由
   单点 `buildFeatureOpParams` 构造。
6. **fail-closed**：未知 `featureType`/`paramsVersion`/`definitionVersion`/
   字段/条件 → 不可用，不回退手写字段。

---

## 4. `UiFieldSpecV1`（引用 S7 ADR §5.1；本附录不复制第二套）

`UiFieldSpecV1` 由 **S7 ADR §5.1 唯一定义**，本附录不重复其 TS 声明，只做
槽位清单/绑定补全：

| 槽位 | S7 §5.1 类型/值域 | 绑定/补全说明 |
|---|---|---|
| `name` | `string` | params path；必须与 params schema 一致（S5-03 校验 paramKey ∈ schema properties） |
| `labelKey` | `string` | i18n key |
| `descriptionKey` | `string?` | i18n key |
| `group` | `string?` | 分组；不在组件内硬编码 |
| `order` | `number?` | 顺序；显示覆盖数组序 |
| `inputKind` | `'selection' \| 'keyboard' \| 'toggle' \| 'list' \| 'readonlyText'` | 渲染器选择；与 `FieldSpec.inputKind` 的词表映射由 S7-CCB-02 定 |
| `valueKind` | `'length' \| 'angle' \| 'number' \| 'boolean' \| 'enum' \| 'string' \| 'reference' \| 'query' \| 'array' \| 'tolerance' \| 'json'` | 量纲/值域；与 `FieldSpec.valueKind`/`ValueKind` 的映射由 S7-CCB-02 定；未知 fail-closed |
| `unit` | `string?` | canonical（mm/deg/…）；显示单位可 per-field；换算走 shared |
| `default` | `unknown?` | 仅 `defaultsEvidence` 支持时；`paramVersion:0` 不得生成产品默认值/禁用态 |
| `min`/`max` | `unknown?` | Quantity/枚举边界；生成物当前无 `max` 证据（AUD2-11），不得写成既有事实 |
| `ordered` | `boolean?` | 选择顺序是否有意义 |
| `conditional` | `FieldCondition[]?` | **复用 `params.ts` `FieldCondition`**：`{field, op:'eq'\|'ne'\|'in'\|'truthy', value?, effect:'required'\|'visible'\|'enabled', messageCode?}`；registry 字符串到结构化条件的规范化由 S7-CCB-02 定 |
| `mutex` | `string[][]?` | 互斥组；组内字段不得同时生效 |
| `selection` | `{filter?: string[]; min?: number; max?: number\|null; ordered?: boolean}?` | 选择约束；过滤/最小/最大/排序来自定义输入与证据；唯一选择权威仍是 `store.canvas.selection` |
| `readOnlyOnEdit` | `boolean?` | 与 S5-03 结构键 `readOnlyOnEdit` 同义；编辑态只读 |
| `tolerance` | `FieldToleranceSpec?` | **复用 `params.ts` `FieldToleranceSpec`**：`{applicable: boolean, dimensionKind?: ToleranceDimensionKind}` |

规则：

1. **展示包装 ≠ 校验权威**：`UiFieldSpecV1` 是 `FieldSpec` 的展示包装，
   只增加 labelKey/group/order/selection/readOnly 等表现字段；最终裁决仍是
   `FieldSpec` + `validateFeatureParamsAgainstSchema`，二者由同一 registry
   行生成并交叉校验。
2. **不复制**：本附录不引入第二个 `UiFieldSpecV1` 声明，也不引入平行
   `UiFieldSpecV2`/web-local 字段 DTO；任何字段扩展必须回 S7 ADR + S7-CCB-02。
3. **条件/互斥/单位/公差词表**：以 S7-CCB-02 的冻结结果为准；未知关键字
   fail-closed。

---

## 5. `FeatureFormInputV1`（绑定 S5-03；不是第二套输入 DTO）

**规范形状 = S5-03 `FeatureDefinitionInputV1`**（`feature-definition-v1.ts`，
internal）。`FeatureFormInputV1` 是 S7 §5.1 的槽名/别名，不新增字段：

```ts
/** 槽名/别名；唯一规范形状 = S5-03 FeatureDefinitionInputV1。 */
type FeatureFormInputV1 = FeatureDefinitionInputV1;

interface FeatureDefinitionInputV1 {   // 引用 S5-03（internal，未导出）
  readonly paramKey: string;
  readonly bindingKind: 'feature' | 'sketch' | 'body' | 'port' | 'ref' | 'param' | 'none';
  readonly required: boolean;
  readonly role: 'target' | 'tool' | 'profile' | 'path' | 'source' |
                 'plane' | 'sketch' | 'body' | 'port' | 'ref';
  readonly type: 'body' | 'sheet' | 'curve' | 'plane' | 'point' |
                 'edge' | 'face' | 'profile' | 'feature' | 'sketch';
  readonly multiplicity: 'one' | 'many';
}
```

| 槽位 | 值域来源 | 规则 |
|---|---|---|
| `paramKey` | `string` | 必须是 `paramsSchema.properties` 的键；否则 `feature-definition/params-reference-missing` fail-closed |
| `bindingKind` | `FEATURE_INPUT_SOURCES` | `feature`/`sketch`/`body`/`port`/`ref`/`param`/`none`；是“如何绑定”，不是被引用值 `type` |
| `required` | `boolean` | 条件必填不在本字段表达；form 层由 `UiFieldSpecV1.conditional` 补充 UX，硬校验仍以 schema 为准 |
| `role` | `FEATURE_INPUT_ROLES` | `target`/`tool`/`profile`/`path`/`source`/`plane`/`sketch`/`body`/`port`/`ref` |
| `type` | `FEATURE_INPUT_TYPES` | `body`/`sheet`/`curve`/`plane`/`point`/`edge`/`face`/`profile`/`feature`/`sketch` |
| `multiplicity` | `'one' \| 'many'` | 与端口 cardinality 词表同形；语义各自独立 |

规则：

1. **单一来源**：inputs 只由 manifest 经 S5-03 投影；UI/WP-05/本附录不得
   手写第二份输入表。
2. **不导出即不冻结**：S5-03 `FeatureDefinitionInputV1` 当前 internal、未从
   `modeling/index.ts` 导出；若 CCB 选择导出或只读投影，按 WP-03 §3.4 的
   二选一登记（导出类型 + 常量，或只读投影），不得两套并存。
3. **若 S7 批准独立命名**：如果 S7 ADR 最终定义了一个字段集合不同的
   `FeatureFormInputV1`（例如为表单增补 display-only 字段），以 S7 为准，
   并必须列入同一冻结集；S5-03 仍是执行/定义侧的唯一来源，二者逐字段
   映射、不得双写。
4. **选择约束归属**：`selection` 过滤/min/max/ordered 属于
   `UiFieldSpecV1`（表现/拾取约束）；`required`/`multiplicity` 属于定义
   输入；不得在两边各自维护第二套并互相解释。

---

## 6. `FeatureFormOutputV1`（绑定 WP-03 四字段投影；不新增第二套端口）

**规范形状（四字段）**：

```ts
interface FeatureFormOutputV1 {
  readonly portId: string;
  readonly kind: 'body' | 'sheet' | 'curve' | 'plane';
  readonly cardinality: 'one' | 'many';
  readonly role: 'main' | 'additional';
}
```

### 6.1 definition 权威（WP-03 §5 Q1 二选一；本附录不另定第三套）

**分支 A：S5-03 `FeatureDefinitionPortV1` 为权威**（`feature-definition-v1.ts`）：

| form 字段 | S5-03 字段 | 映射 |
|---|---|---|
| `portId` | `portId` | 逐字相等 |
| `kind` | `kind` | 逻辑词表原样（`body`/`sheet`/`curve`/`plane`，`FEATURE_OUTPUT_KINDS`） |
| `cardinality` | `cardinality` | 原样 `'one' \| 'many'` |
| `role` | `role` | 原样 `'main' \| 'additional'` |

`FeatureOutputPort`（`feature.ts`）保留为执行/求值定义，不进入 form；校验时
按 WP-03 §1.3.2/§1.3.3 投影后一致（portId 逐字、`kind` 经 `BodyKind ↔ 逻辑
词表` 映射相等、`bodySet` 映射为 `'one'|'many'` 相等）；任一不一致
fail-closed。

**分支 B：`FeatureOutputPort`（版本化后继，新增 `role`）为权威**：

| form 字段 | `FeatureOutputPort` 字段 | 映射 |
|---|---|---|
| `portId` | `portId` | 原样 |
| `kind` | `kind: BodyKind` | 反投影：`solid→body`、`sheet→sheet`、`wire\|curve→curve`、`plane→plane`；`point`/`mateConnector`/`composite` 或未知 → fail-closed |
| `cardinality` | `bodySet {min, max: number\|null}` | `{1,1}→'one'`、`{1,null}→'many'`；其他形状（`{0,…}`/`{2,…}` 等）fail-closed，不 clamp |
| `role` | 新增 `role` 字段 | 原样 `'main' \| 'additional'` |

两分支的 **wire 形状相同**（同一四字段）；生成器必须按 CCB 选定的权威
逐字段投影，另一侧只作交叉校验。**与 WP-03 读层 `HistoryPortV1` 的逐字段
关系**：

| form 字段 | `HistoryPortV1` 字段（`history-schema.ts`） | 关系 | 进入 form artifact？ |
|---|---|---|---|
| `portId` | `portId` | 同名对应，逐字相等 | 是（definition 投影） |
| `kind` | `kind: BodyKind` | 逻辑词表 ↔ `BodyKind` 按 WP-03 §1.3.2 映射 | 是（definition 投影） |
| `cardinality` | `cardinality {min, max: number\|null}` | `'one'|'many'` ↔ `{min,max}` 按 WP-03 §1.3.3 等价 | 是（definition 投影） |
| `role` | `role: 'main'\|'additional'` | 同名对应 | 是（definition 投影） |
| （无） | `featureId`/`featureIdKind`/`revision` | 运行时/修订字段 | **否**；只来自 WP-02/WP-03 读面 |

规则：

1. **不嵌入运行值**：编辑态若要显示当前 row 的端口运行值，UI 从 WP-02/
   WP-03 的读面只读消费 `HistoryPortV1`，不得把 `featureId`/`revision`
   等嵌进 form artifact。
2. **不新增第三套**：`FeatureFormOutputV1` 不是 `FeaturePortReadV1` 的第二
   实现；不得在 form 层引入 `HistoryRowOutputRef`/`ReferenceTarget`/
   `ProducedPort`/`EvaluatedOutputRef`/GS/Interop/query wire refs 作为输出
   形状。
3. **role/cardinality 词表**：`main|additional`、`one|many` 直接复用 S2/S5-03
   既有词表；单输出必须恰有一个 `main`；多输出允许零或一个 `main`；
   `portId:"main"` 只允许 `role:"main"`。违反时按 WP-03 §4 既有错误码
   （`history-schema/*`、`feature-definition/multiple-main-ports`）fail-closed。
4. **未决即不可冻结**：WP-03 §5 Q1 决定前，本槽位只能作提案形状；CCB 决定
   后另一分支只作交叉校验，不一致 fail-closed。

---

## 7. `FeatureDefinitionStructuralKeyV1`（structuralKeys 槽位；S5-03 形状复用）

```ts
interface FeatureDefinitionStructuralKeyV1 {   // 引用 S5-03（internal）
  readonly key: string;
  readonly kind: 'body' | 'feature' | 'sketch' | 'topology' | 'plane' |
                 'booleanTarget' | 'booleanTool' | 'profile' | 'path';
  readonly readOnlyOnEdit: boolean;
}
```

规则：

1. `kind` 词表 = `FEATURE_STRUCTURAL_KINDS`；与 manifest 结构键同源。
2. `readOnlyOnEdit=true` 的结构键（源特征/轴/面/草图成员/loft 截面集合/
   sweep 路径/boolean target/scope 等）编辑时只读，不得经 `updateParams`
   翻转。
3. envelope 键 `targetBodyId`/`targetBodyIds` 不得混入结构键
   （`feature-definition/envelope-key-in-structural`）。
4. 结构键不是表单字段：不生成 `UiFieldSpecV1`；二者不得互相替代。
5. C+ 修复例外只允许修改契约允许的 ref 槽位，结构键本身不变
   （WP-05 §2.7 (a)–(d)）。

---

## 8. Form entry 包装与身份（确认 WP-05 §2.2.1；不重定义 artifact）

```ts
/** entry 恰四字段；form/command 本体复用 S7 形状，不平铺任何命令/表单键。 */
interface FeatureFormModelEntryV1 {
  readiness: 'shadow' | 'product';      // artifact-only 元数据
  formModel: FeatureFormModelV2;        // S7 ADR §5.1 原样
  command: FeatureCommandDescriptorV2;  // S7 ADR §4.1 原样（能力态见 §2.3）
  formModelDigest: string;              // digest({readiness, formModel, commandStatic})
}
```

不变量：

1. **entry 身份** = `formModel.featureType`；`entries` 按它升序且唯一。
2. entry **不另设** `featureType`/`paramsVersion`/`definitionVersion`/
   `labelKey`/`commandId`/`toolId`/`capabilityKey` 顶层字段——前四者在
   `formModel` 中，后三者在 `command` 中各出现一次；`paramsSchemaId` 留在
   manifest（`paramsSchema.$id`，可由 `featureType + paramsVersion` 派生为
   `urn:lubancad:feature:<type>:params:v<N>`）。
3. **命令只出现一次**：命令元数据只存在于 `entry.command`；entry/formModel
   顶层不重复命令字段。
4. **关系校验**（生成器 fail-closed）：
   `command.featureType === formModel.featureType`（若 S7 保留该字段）；
   `command.capabilityKey === command.commandId`（S5-01 已校验）；
   `command.risk/hitl === formModel.risk/hitl`。
5. **`readiness` 归属**：artifact 元数据，不属于 `FeatureFormModelV2`；
   `shadow` 只允许 test/dev harness 消费，`product` 必须满足 WP-05 §2.4.1
   全部门槛；web 产品路径只挂载 `product`；`shadow` 不得生成产品默认值/
   禁用态。
6. `FeatureFormModelArtifactV1`/`FeatureFormModelAnchorV1` 的包装形状仍以
   WP-05 §2.2.1 为准（`formModelSchemaVersion`/`anchor`/`entries`/
   `formModelHash`）；本附录不重复定义。

---

## 9. 摘要/哈希层级（WP-05 §2.2.1）

| 摘要 | 作用域 | 产生者 | 覆盖/排除 |
|---|---|---|---|
| `manifestHash` | S5-01 manifest set artifact | S5-01 生成器/校验器 | 既有 `feature-manifest.json` 的 `manifestHash`（`sha256:<64hex>`）；`FeatureFormModelV2.manifestHash?` 引用同一值 |
| `FeatureFormModelV2.contractHash` | 单个 form model 的语义内容 | S7 生成器 | 不含自身；含 `featureType/paramsVersion/definitionVersion/manifestHash/fields/inputs/outputs/structuralKeys/risk/hitl/preview` |
| `FeatureCommandDescriptorV2.contractHash` | 单个命令 descriptor 的静态身份 | S7 生成器 | **不含** `capabilityState`/`gatedReasonKey`；含 `commandId/toolId?/labelKey/tooltipKey?/iconKey?/ribbonGroup/order?/shortcut?/capabilityKey/featureType?/risk?/hitl?` |
| `FeatureFormModelEntryV1.formModelDigest` | `{readiness, formModel, commandStatic}` 的 canonical JSON | WP-05 artifact 生成器 | `commandStatic` = command descriptor 去除 `capabilityState`/`gatedReasonKey`；覆盖两个 `contractHash` 与 `manifestHash`；`readiness` 变化必换 digest；账本变化不换 |
| `FeatureFormModelArtifactV1.formModelHash` | `{formModelSchemaVersion, anchor, entries}`（不含自身） | WP-05 artifact 生成器 | artifact/check-in 级摘要；anchor read 返回它 |

规则：

1. **单一层级**：
   `manifestHash`（manifest set）→ `FeatureFormModelV2.contractHash` /
   `FeatureCommandDescriptorV2.contractHash`（单模型/单命令）→
   `formModelDigest`（entry：readiness+formModel+commandStatic）→
   `formModelHash`（artifact）。
2. **禁止互替/同名异义**：`formModelDigest` 不是 `contractHash` 的别名；
   `manifestHash` 不替代任何 per-model digest；entry 不再有第二个
   digest/hash 字段。
3. **规范化**：默认共用 `feature-manifest-canonical-json/v2`；若 CCB 选择
   新规范（如 `feature-form-model-canonical-json/v1`），在 S7 批准时单独
   记录（WP-05 §4 Q3）。
4. 摘要不是证据，也不代表已登记冻结矩阵/freeze/bundle。

---

## 10. shared 类型现状与提升边界（2026-12-11 工作树）

1. **尚未定义**：在 `luban-cad/packages/shared/src` 检索
   `FeatureFormModelV2`/`FeatureCommandDescriptorV2`/`FeatureFormInputV1`/
   `FeatureFormOutputV1`/`UiFieldSpecV1` **无任何命中**。它们目前只是
   S7 ADR 的提案名字，本附录给出的是 AF-1 设计冻结评审用的**规范形状**，
   不是 shared 类型。
2. **legacy 窄 DTO**：`LubanFeatureRpcInterface.ts` 中
   `FeatureFormField`（`{name: string; label: string; kind:
   'number'|'json'|'boolean'|'edgeRefs'|'faceRefs'|'readonlyText';
   readOnly?: boolean}`）、`FeatureFormModelEntry`（`{fields:
   FeatureFormField[]}`）、`FeatureFormModel`（`Record<string,
   FeatureFormModelEntry>`）存在；`getFeatureFormModel` 在 1.90.0 工作树
   存在、前端零消费。该 DTO 无 default/条件/单位/顺序/结构键/多语言键，
   **冻结、零新增消费方、不作为 v2 表单源**；删除只在 C5 且全类型迁移后。
3. **S5-03 内部类型**：`FeatureDefinitionInputV1`/`FeatureDefinitionPortV1`/
   `FeatureDefinitionStructuralKeyV1` 实现在 `feature-definition-v1.ts`，
   但**未**从 `modeling/index.ts` 导出（工作树检索无 `feature-definition-v1`
   re-export）；`HistoryPortV1` 在 `history-schema.ts` internal。提升为
   shared 导出或只读投影属于 S7-CCB-01 与 WP-03 §3.4 的 CCB 决定，本附录
   不代替。
4. **UiFieldSpecV1 的依赖**：S7 §5.1 引用的 `FieldCondition`/
   `FieldToleranceSpec` 已在 `params.ts`（modeling freeze 表面内）存在；
   但 `UiFieldSpecV1` 自身未在 shared 定义，`formSchema-v2` 词表未冻结
   （S7-CCB-02）。
5. **提升门**：正式 shared 类型/导出/包版本/`interfaceVersion` 必须经
   S7 ADR 批准 + CCB 签收 + 冻结矩阵/freeze/bundle 登记 + shared→backend→web
   配对发布；本附录不新增 RPC 方法、不 bump 1.90.0（工作树、CCB 未签字、
   未发布）、不实现任何代码。

---

## 11. 待 ARB/CCB 决定的问题

1. **`FeatureFormInputV1` 最终命名/归属**：仅作 S5-03
   `FeatureDefinitionInputV1` 的别名，还是 S7 定义独立字段集（如增加
   display-only 提示）？若独立，与 S5-03 的逐字段映射与唯一执行源如何
   登记（WP-05 §2.2.1 末句、WP-03 §3.4）？
2. **`FeatureFormOutputV1` 最终命名 + definition 权威**：WP-03 §5 Q1
   二选一（S5-03 `FeatureDefinitionPortV1` 或 `FeatureOutputPort`+role）；
   编辑态是否显示当前 row 的 `HistoryPortV1` 运行值（只读、不进入 artifact，
   WP-05 §4 Q14）？
3. **`definitionVersion` 数值规则**：每类型 definition 整数 revision 从
   0 还是 1 起、与 `feature-definition/1` schema-slice 字符串及
   `paramsVersion` 的关系（WP-05 §4 Q13）；缺失时（optional）是 legacy/
   unversioned 还是 product entry fail-closed？
4. **artifact 模块/导出路径**：`luban-cad/packages/shared/src/modeling/
   feature-form-model.ts`（WP-05 §3.2 建议，TBD）；artifact 放
   `src/generated/` 还是独立生成包；parser/verifier 是否导出；`--check`
   diff=0 与 freeze/bundle 哈希是否同一门；谁批准 artifact 变更？
5. **摘要规范/白名单**：复用 `feature-manifest-canonical-json/v2` 还是新增
   `feature-form-model-canonical-json/v1`；`contractHash` 是否包含 i18n
   key/`readiness`；`capabilityState`/`gatedReasonKey` 排除规则
   （WP-05 §4 Q3）；如何避免无关变更导致全量 digest churn？
6. **`capabilityState`/`gatedReasonKey` 形状**：必填 + 固定占位
   `'unavailable'`，还是 optional/read-time overlay（WP-05 §4 Q3）？
7. **`UiFieldSpecV1`/formSchema-v2 词表**：`inputKind`/`valueKind`/
   `conditional` 结构化语法/`mutex` 组/`unit` 冻结/`tolerance` 适用性与
   `FieldSpec`/`validateFeatureParamsAgainstSchema` 的唯一裁决关系
   （S7-CCB-02）。
8. **CCB 登记（S7-CCB-01..09）**：S7-CCB-01/02/06 直接决定本附录形状；
   03/04/05 属树/诊断/typed tabs，07/08 影响校验错误面与 live 门槛，09 不
   涉及类型形状；逐项与 S7-CCB-01..09 对齐登记如下（S7-CCB-10/11 属退役/
   许可边界，不在本附录范围）：

   | ID | 决策 | 与本附录关系 | 状态 |
   |---|---|---|---|
   | S7-CCB-01 | S2/S5 internal 模块提升为 shared 导出或 additive read RPC；版本列车/freeze/bundle | 决定 `FeatureDefinitionInputV1`/`FeatureDefinitionPortV1`/`FeatureDefinitionStructuralKeyV1` 如何被引用（导出 vs 只读投影） | Pending |
   | S7-CCB-02 | `formSchema` 扩展与 `UiFieldSpecV1`/`FieldSpec` 词表映射 | 决定 §4 槽位的最终词表/条件语法 | Pending |
   | S7-CCB-03 | 树读面（`getHistoryTree` 等） | 不直接涉及；`HistoryPortV1` 运行值只读消费的读面依赖它 | Pending |
   | S7-CCB-04 | v2 solve/diagnostic read 面 | 不涉及 | Pending |
   | S7-CCB-05 | typed tabs `listTabs` | 不涉及 | Pending |
   | S7-CCB-06 | 命令/能力投影来源与运行时（manifest/registry/账本） | 决定 §2 `capabilityState` 投影与 `commandId` 单一列表 | Pending |
   | S7-CCB-07 | 错误信封/诊断码/本地化键契约 | `UiDiagnosticV1`（S7 §5.5）不在本附录定义，但错误 path 绑定 `fields`/`inputs` 路径 | Pending |
   | S7-CCB-08 | Onshape live 验收（UI 行） | 决定 `paramVersion>0`/默认/条件证据与 `readiness:'product'` 门 | Pending |
   | S7-CCB-09 | 性能预算/视觉基线/a11y | 不涉及本附录类型形状 | Pending |

9. **artifact 内 `shadow` entry 是否随 check-in 生成**：`readiness` 词表
   `shadow|product` 已是 WP-05 建议；是否把 shadow entry 一并 check-in、
   web 如何只挂载 product，需 CCB 明确。
10. **S7 ADR §5.1 是否保留 `definitionVersion?` 可选**：若保留，product
    entry 缺失该字段时的行为（fail-closed vs 视为 0）必须由 CCB 记录。

---

## 12. 不宣称

- 本文件不是 ADR/AIRR 批准、不是接口冻结、不是 shared 类型、不是 RPC/
  schema 实现、不是实现授权或证据。
- 不宣称 S7 ADR 已批准；S7 仍 Draft/Pending，S7-CCB 未签。
- 不宣称 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`/
  `FeatureFormInputV1`/`FeatureFormOutputV1`/`UiFieldSpecV1` 已在 shared
  定义、已导出、已冻结或已进入 wire；它们仍是提案规范形状。
- 不宣称 WP-05 form artifact 可冻结：`paramVersion` 21/21 仍占位 0，
  formSchema 无条件/互斥/选择约束，无 live 默认/条件证据；只能
  shadow/test-only。
- 不宣称 WP-03 definition 权威（§5 Q1）已决定；本附录两分支都是提案。
- 不宣称 manifest-driven 表单可用、任何 UI 框架已实现、`getFeatureFormModel`
  已退役、v1 已退役；v1 仍是产品默认写路径。
- 不宣称任何摘要（`manifestHash`/`contractHash`/`formModelDigest`/
  `formModelHash`）已登记冻结矩阵/freeze/bundle 或可作为证据。
- 不宣称 AUD2-01 已关闭/审计通过；其类型未定义部分只是得到文本形状，
  CCB/ARB 决定与 S7 批准前仍为 blocking。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；本文件只使用公开、
  脱敏事实，不含私有绝对路径、私有源码、密钥或 native 构建证据。

---

## 13. 参考（仓库相对路径）

- S7 UI 框架 ADR（Draft/Pending）：
  `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
  （§4.1、§5.1、§11 S7-CCB-01..11、§13 开放问题）。
- WP-05 提案（Proposed/Pending）：
  `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
  （§2.2.1、§2.5、§3.2、§4）。
- WP-03 提案（Proposed/Pending）：
  `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
  （§1.2、§1.3、§2.0、§3.4、§5 Q1）。
- 第二轮一致性审计：
  `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
  （AUD2-01/07/10）。
- 共享契约源码：
  `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`、
  `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`、
  `luban-cad/packages/shared/src/modeling/feature-params-schema.ts`、
  `luban-cad/packages/shared/src/modeling/history-schema.ts`、
  `luban-cad/packages/shared/src/modeling/params.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
  `luban-cad/packages/shared/src/generated/feature-manifest.json`。
- 冻结/例外：
  `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`、
  `docs/architecture/modeling-contract-freeze.json`、
  `docs/contracts/contract-bundle.json`。

---

## 14. AUD2-01 文本处理状态（不是审计通过，不是关闭）

| AUD2-01 子项 | 本次文本处理 | 仍需 CCB/ARB |
|---|---|---|
| `FeatureFormInputV1` 未定义 | §5 定义为 S5-03 `FeatureDefinitionInputV1` 的槽名/别名，字段完整、值域来自 `feature-manifest-runtime.ts` 词表；不新增第二套输入 DTO | 是否接受“别名”而非独立类型；S5-03 导出 vs 只读投影（S7-CCB-01/WP-03 §3.4） |
| `FeatureFormOutputV1` 未定义 | §6 定义为 WP-03 definition 四字段投影（A/B 两分支逐字段映射），并给出与 `HistoryPortV1` 的逐字段关系；不新增第三套端口 | WP-03 §5 Q1 definition 权威；编辑态是否显示 `HistoryPortV1` 运行值 |
| `definitionVersion` 类型冲突 | §3 明确为 `number?`（整数），禁止写入 `'feature-definition/1'` 字符串；与 manifest `paramsVersion` 及 RPC `ParamsEnvelope.paramsVersion`（v1/v2 写声明）区分 | 数值规则与缺失行为（WP-05 §4 Q13） |
| form/command 平行扁平形状 | §8 确认 entry 恰四字段 `{readiness, formModel, command, formModelDigest}`，命令字段只在 `command` 中出现一次；form/command 本体只在 S7 §5.1/§4.1 定义一次 | CCB/ARB 确认包装与摘要输入；S7 ADR 批准 §4.1/§5.1 类型 |
| 摘要层级 | §9 记录 `manifestHash → contractHash → formModelDigest → formModelHash`，作用域/排除项完整 | 规范化/白名单/账本排除规则（WP-05 §4 Q3） |

> 本附录只消除 AUD2-01 的“类型未定义/形状不可评审”文本部分；
> AUD2-01 **仍为 blocking、不算关闭**，直到 CCB/ARB 对 S7 §4.1/§5.1 类型、
> WP-03 definition 权威与 WP-05 §3.2 冻结导出集作出记录，并完成 S7 ADR 批准。

---

*Proposed / Pending；2026-12-11；只读设计附录；未修改产品代码/契约/默认值，
未登记任何 shared 类型，未 commit/push，未发布；Gate 不变。*
