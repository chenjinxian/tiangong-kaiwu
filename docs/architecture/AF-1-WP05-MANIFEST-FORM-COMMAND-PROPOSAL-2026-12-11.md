# AF-1 WP-05 — Feature Manifest / 参数 Schema / Form Model / 命令投影契约提案

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC/schema 变更、
> 不是 AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-05 的首份
> 具体提案；所有名字/字段/版本均为**建议**，最终由 ARB/CCB 决定。
>
> 日期：2026-12-11
>
> 修订：2026-12-11 审计响应修订（AUD2-01/02/03/07/10/11/16）；状态仍为
> **Proposed/Pending**，未批准、未冻结、未实现、未登记。
>
> 依据：
> - `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`：Owner 已
>   记录 **FZ-05 架构方向**（推荐解 A）的批准。**该记录只批准方向，不是
>   S7 ADR、S5-04、DQ-18/DQ-19 或任何 AIRR/ADR 的正式批准，也不是实现
>   授权；本文件不把方向批准写成正式签收。**
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
>   （FZ-05）
> - `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
>   （Draft/Pending；S7-CCB 未签）
> - `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`
>   （S5；Draft/Pending）
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-18/DQ-19；
>   Pending）
> - `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/EXCEPTIONS.md`
> - `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
> - `luban-cad/packages/shared/src/modeling/feature-params-schema.ts`
> - `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
>   （`getFeatureFormModel`/`FeatureFormField`；`interfaceVersion` 1.90.0）
> - `luban-cad/packages/shared/src/generated/feature-manifest.json`
> - `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
>   （AUD2-01/02/03/07/10/11/16）
> - `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
>   （端口/definition 权威二选一；§1.2/§2.0/§5 Q1）
> - `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
>   （preview/plan 与 1.91 兼容矩阵）
> - `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
>   （C+ §3.2.2 同一 FeatureDialog 窄修复模式）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-05 的架构方向转成可评审的 AF-1 契约提案，只回答：

1. 表单字段/默认/条件/互斥/单位/校验/命令/能力的**唯一来源**是什么；
2. form model 以什么形态生成、传输、校验、握手，UI 如何只读消费；
3. S5-04 的单一范围：本提案推荐 **anchor-only**（manifest/form contract
   anchor + form artifact digest）；树/端口/历史读面明确归 WP-02/WP-03；
4. 21 类型 `paramVersion > 0` 与 live 证据的分批门槛；
5. 命令/能力/Agent 如何共用 `commandId`/`toolId`；
6. 结构键、创建/编辑同构、preview=commit 在表单层的约束；
7. legacy `getFeatureFormModel` 与现有手写对话框如何冻结。

本文件**不实现**任何表单/RPC/schema，不生成产品默认值/禁用态，不删除任何
legacy 对话框，不改变 1.90.0 签收状态。

### 0.2 建议结论（未批准）

1. **单一元数据链**：`PartStudioInterfaceRegistry`（authoring）→ versioned
   Feature Manifest → `FeatureDefinitionV1`/`OpDefinitionV1` + `FieldSpec`
   → 只读 `FeatureUiDescriptorV2`/`FeatureFormModelV2` → 通用表单/命令/树
   metadata。UI 只读；**不手写第二套字段/默认/条件/校验**。
2. **Form model = build-time 生成 + shared 可校验 artifact**（DQ-19 推荐 A）：
   由同一 registry/manifest 生成、check-in、CI diff=0；shared 只导出经
   CCB 批准的只读类型/校验器/reader；web 不在运行时自造或手改 artifact。
3. **legacy `getFeatureFormModel` 冻结**：保留旧客户端读兼容，**不再新增
   消费方**，不扩展为 v2 表单源；删除只在 C5 且全类型迁移后。
4. **S5-04 收敛为 anchor-only（1.91）**：只用于 manifest/form contract
   anchor 与 form artifact digest 的只读握手；**不新增第二套 form/command
   DTO**。`paramsVersion`/`paramsDigest`/ports/history 的 additive 字段或
   读 DTO 明确归 WP-02/WP-03；若 CCB 最终选择该范围，本提案需另立修订
   版本，不在 WP-05 内重复定义。
5. **每类型 `paramVersion > 0` + formSchema-v2 + 默认/条件/单位/选择约束
   证据 + live 证据 + CCB** 才允许生成产品表单；此前只允许 shadow/test-only。
   **不得用 `paramVersion:0` 占位 schema 生成产品默认值/禁用态。**
6. **命令/能力/Agent 共用 manifest `commandId`/`toolId`**：
   `capability.key == commandId`（S5-01 运行时已校验）；ribbon/palette/
   快捷键/Agent 读同一 descriptor 列表；能力状态从能力账本只读投影，
   gated 诚实，不出现第二套能力表。
7. **结构键编辑只读**（`readOnlyOnEdit`）；创建/编辑同构；preview/commit
   共享 `validate→plan` 与 `planDigest`（WP-06）；表单不持有第二套
   plan/undo 状态。
8. **手写对话框冻结不扩展**：现有 `FeatureDialog` 与 8 个专用对话框只修
   bug，不新增字段/默认/条件/校验；新增内容只能进 registry/manifest 并
   按类型迁移。

---

## 1. 现状（只读事实）

### 1.1 事实表

| 事实 | 位置 | 对提案的含义 |
|---|---|---|
| Manifest 21/21 条存在，但 **21/21 `paramVersion:0`（占位）**；`paramsSchema.$id` 为 `urn:lubancad:feature:<type>:params:v0`；`manifestVersion` 0.1.0、`manifestSchemaVersion` 0；`migrations` 0 条；`sketchManifest.status=not-frozen`；artifact `manifestHash=sha256:4c9415d0…` | `luban-cad/packages/shared/src/generated/feature-manifest.json` | 结构上“单一 manifest”已存在，**内容未达产品表单门**；占位 0 不是可发布版本 |
| `formSchema` 仅基础字段：202 个字段（66 string/68 boolean/68 number）；**当前生成物实际出现的键为 `name/kind/labelKey/group/unit/default/min`**（59/202 带 `unit`、4/202 带 `default`），202 个字段中**没有 `max`/`maximum`**；类型 `FeatureManifestFormFieldV1` 保留 optional `max`，S5-02 validator 支持 `maximum`，但生成器当前未产出；**不能表达条件可见/条件必填/互斥组/选择约束/公差** | 同上；S5-01 evidence；AUD2-11 | 不能靠现有 formSchema 生成产品默认值/禁用态；需要 formSchema-v2 |
| S5-01 runtime：strict parser、canonical JSON/hash v2、`off/shadow/enforce` 握手；**internal，不导出、无 RPC、默认 off**；`capability.key` 必须等于 `toolSpec.commandId`，`aiSpec.toolName`/`commandId` 唯一性已校验 | `feature-manifest-runtime.ts` | 可作为 artifact 生成/握手基础；当前不是产品接口 |
| S5-02 strict params schema：仅支持 `$id/additionalProperties/const/default/items/maxItems/maximum/minItems/minimum/properties/required/type`；**不支持 `enum/oneOf/anyOf/if-then/pattern/$ref`**；internal、未接线 | `feature-params-schema.ts` | 无法表达条件/互斥/选择约束；扩展需 schema 版本 + CCB |
| S5-03 `FeatureDefinitionV1`/`OpDefinitionV1` 21/21：inputs/outputs/ports/structuralKeys（含 `readOnlyOnEdit`）/risk/hitl/toolSpec/capability；`legacyMainPort` 单输出默认；internal、未接 RPC/UI | `feature-definition-v1.ts` | 可作为 descriptor 的输入投影，但不能直接给 UI 消费 |
| S5-04（DQ-18 标题为 ports/history additive RPC）**未批准、未冻结**；DQ-18 Pending | `OWNER-DECISION-QUEUE-2026-12-10.md`、`AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` | 本提案推荐 anchor-only；ports/history 读面归 WP-02/WP-03，不能宣称已冻结 |
| S7 v2-only UI 框架 ADR 仍是 **Draft/Pending**；S7-CCB 未签；S5-08 manifest-driven 表单未实现 | `ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md` | form model/命令投影方向只能作为提案，不能作为已批准契约 |
| `getFeatureFormModel` RPC 在 1.90.0 存在，但 **前端零消费**；`FeatureFormField` 仅 `number/json/boolean/edgeRefs/faceRefs/readonlyText`；`label` 自由文本，无 default/条件/单位/顺序 | `LubanFeatureRpcInterface.ts`；工作树检索 | legacy 窄 DTO，**不能作为 v2 表单源** |
| `FeatureDialog.tsx` 约 8.5k 行（S7 ADR 审计口径；2026-12-11 工作树实测 9,231 行）；通用 `updateParams` 仅覆盖 8 类；Hole/CPlane/Shell/MoveFace/Draft/Transform/SplitPart/FeaturePattern 各自手写专用对话框 | `luban-cad/apps/web/src/modules/part-studio/dialogs/` | 当前 UI 是第二套字段/默认/校验事实源；必须冻结并逐类型迁移 |
| `FeatureDialog`/专用对话框之外，ribbon 工具表、命令搜索、能力注册表、Agent 工具名分别手写；manifest `toolSpec`/`aiSpec` 21/21 存在但 UI/Agent 未消费 | `ribbon/ribbon-registry.ts`、`ribbon/CommandPalette.tsx`、`internal/capabilities.ts`；manifest artifact | 能力/命令多处手写，存在漂移风险；需单一 commandId/toolId 投影 |
| 能力账本 126 行；Gate 口径 **full=0**；21 个特征类型仍为 partial（AIRR 2026-12-08 记录） | `docs/parity/capability-ledger.json`、`docs/parity/phase1-parity-matrix.json` | 能力状态以账本为准；UI/descriptor 只能只读投影，不得自造 full |
| 1.90.0 为工作树 `interfaceVersion`，**CCB 未签字、未发布**；DQ-01 建议 A 在签收同时宣布 1.90 内容冻结、后续 additive 一律 1.91；DQ-02 配对发布仍 Pending | `INTERFACE-FREEZE-MATRIX.md`、DQ-01/DQ-02 | 本提案不向 1.90 增加任何内容；新字段/方法按 1.91 准备 |

> 表中行号/行数/哈希只作 2026-12-11 工作树锚点，不是门槛、不是测试基线、
> 不是冻结证据。`manifestHash`/`contractAnchor` 等引用自生成的 artifact，
> 不代表冻结或发布。

### 1.2 关键含义（诚实边界）

1. **“manifest 已存在” ≠ “manifest-driven 表单可用”**：21/21 仍是
   `paramVersion:0` 占位，formSchema 无条件/互斥/选择约束，无 live 默认/
   条件证据。
2. **“internal schema 已实现” ≠ “共享契约/产品接口”**：S5-01/02/03 均
   internal、不导出、无 RPC；不能把内部模块直接当 UI 契约。
3. **“Owner 已批准 FZ-05 方向” ≠ “S7 ADR/S5-04/DQ-18/19 已批准”**：
   AF-0.3 记录只是架构方向选择；S7 ADR 仍 Draft，S5-04 未冻结，DQ-18/19
   仍 Pending，S7-CCB 未签。
4. **“legacy form RPC 存在” ≠ “可作 v2 表单源”**：`getFeatureFormModel`
   窄 DTO、无默认/条件/单位/多语言、前端零消费。
5. **“manifest toolSpec 存在” ≠ “命令已单一投影”**：UI/Agent 仍手写，
   manifest 的 commandId/toolId/aiSpec 尚未被消费。

---

## 2. 建议契约

### 2.1 单一元数据链与所有权

**建议**：所有特征 UI/命令/能力元数据只来自一条链：

```text
PartStudioInterfaceRegistry（authoring；versioned；contractHash）
   │  generate + verify（CI diff=0；未知/不可映射 fail-closed）
   ▼
FeatureManifestSet（paramsSchema / formSchema / inputs / outputs /
                   structuralKeys / risk / hitl / toolSpec / aiSpec /
                   capability / i18n / tests；manifestHash）
   │  project（S5-03，不二次授权）
   ▼
FeatureDefinitionV1 / OpDefinitionV1 + FieldSpec / params schema
   │  project（S7，只读）
   ▼
FeatureUiDescriptorV2 = { form model | command descriptor | tree metadata }
   ├─► 通用表单壳 + 字段渲染器
   ├─► ribbon / 命令搜索 / 快捷键 / Agent
   └─► 树行 label/icon/type（仅显示）
```

`FeatureUiDescriptorV2` 是 S7 ADR 的伞形名，不是新 god manifest；form model/
command descriptor/tree metadata 的形状见 S7 ADR §4/§5，本提案只约束其
来源与冻结边界，不新增第二套 DTO。

**所有权表（建议）**：

| 数据 | 唯一 owner/来源 | UI 允许做什么 | UI 禁止做什么 |
|---|---|---|---|
| 字段身份/顺序/默认证据/验收/迁移 | `part-studio-interface-registry.json`（authoring，版本化） | 只读/消费生成物 | 手写字段/默认/条件；修改 registry |
| 可执行 manifest（params/form/inputs/outputs/structural/risk/hitl/tool/ai/capability） | Feature Manifest Set（S5-01） | 只读/校验 hash | 手写第二份 manifest/字段表 |
| 定义投影 | `FeatureDefinitionV1`/`OpDefinitionV1`（S5-03） | 只读 | 在 UI 复制 ports/structural 逻辑 |
| 参数校验/单位/条件/互斥/公差 | `params.ts` `FieldSpec` + `feature-params-schema` + `validateFeatureParamsAgainstSchema` | 调用共享校验 | 自写数值/单位/条件校验作为最终裁决 |
| form model/命令描述符 | 由 manifest/definition 生成的 artifact（本提案 §2.2） | 只读渲染/发命令 | 运行时改字段/默认/禁用；本地覆盖 digest |
| 能力状态（full/gated/blocked） | 能力账本/registry + 证据门（只读投影） | 显示诚实状态 | 自造 full/gated；第二套能力表 |
| 历史/端口 | S2 + WP-02/WP-03 | 只读投影/显示 | 本地改历史/ports；用 orderKey 当身份 |
| undo/plan | WP-06 / 标准事务 | 订阅状态/发标准命令 | 表单自管 plan/undo/预览状态 |

**不变量**：

1. **一个语义只有一个 canonical 来源 + 一个执行点 + 一个读面**；出现
   “不同模块各自解释同一字段”即架构违规。
2. UI 不写模型事实：任何写都经 `LubanFeatureRpcInterface` FeatureOp 或
   `EditTools.startCommand` + 标准 IPC；UI state 不是事实源。
3. descriptor 带 digest；运行时 mismatch → fail-closed/只读/显式不可用，
   不回退手写字段。
4. 条件隐藏不跳过校验：隐藏但 required 的字段仍返回稳定错误。
5. 禁止第二套 manifest/form/command/capability/tree。
6. `paramVersion:0` 是占位，不是产品版本；不得生成产品默认值/禁用态。

### 2.2 Form model artifact（build-time 生成 + shared 可校验）

**建议**：form model 采用 **build-time 生成 + check-in artifact + shared
只读校验**，与现有 `feature-manifest.json` 同一种工程模式；不在 web
运行时手写或拼接第二份字段表（DQ-19 推荐 A）。

#### 2.2.1 建议形状（未批准；AUD2-01/AUD2-07）

**单一形状原则**：artifact 只做“包装 + 版本/摘要”，form model 与命令
descriptor 本体**只在 S7 ADR §5.1/§4.1 各定义一次**。本提案不定义与
`FeatureFormModelV2` 平行或扁平化的第二套 form/command 形状，也不把
`commandId`/`toolId`/`capabilityKey` 提升到 entry 顶层。

> 类型槽位：`FeatureFormInputV1`/`FeatureFormOutputV1` 等 S7 槽位的完整规范
> 形状见
> `docs/architecture/AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`；该
> 附录与本文同为 Proposed/Pending，不是批准/冻结。

```ts
/** Artifact：唯一 form/command 包装；不含第二套字段/命令语义。 */
interface FeatureFormModelArtifactV1 {
  formModelSchemaVersion: 'feature-form-model/1';
  anchor: FeatureFormModelAnchorV1;
  /** 按 formModel.featureType 升序且唯一。 */
  entries: readonly FeatureFormModelEntryV1[];
  formModelHash: string;   // artifact 级 digest（不含自身）
}

/** 生成输入锚点：取 S5-01 FeatureManifestContractAnchorV1 的四个字段，
 *  再加 manifest artifact 的版本/哈希；不新增 anchor 语义。 */
interface FeatureFormModelAnchorV1 {
  interfaceVersion: string;       // = manifest.contractAnchor.interfaceVersion
  sharedPackageVersion: string;   // = manifest.contractAnchor.sharedPackageVersion
  registryVersion: string;        // = manifest.contractAnchor.registryVersion
  registryRootHash: string;       // = manifest.contractAnchor.registryRootHash
  manifestVersion: string;        // = manifest artifact manifestVersion
  manifestHash: string;           // = S5-01 manifestHash（sha256:<64hex>）
}

/** entry 恰四字段；form/command 本体复用 S7 形状，不平铺任何命令/表单键。 */
interface FeatureFormModelEntryV1 {
  readiness: 'shadow' | 'product';      // artifact-only 元数据
  formModel: FeatureFormModelV2;        // S7 ADR §5.1 原样
  command: FeatureCommandDescriptorV2;  // S7 ADR §4.1 原样（能力态见下）
  formModelDigest: string;              // digest({readiness, formModel, commandStatic})
}
```

- **entry 身份**：`formModel.featureType`；`entries` 按它升序且唯一。
  entry 不另设 `featureType`/`paramsVersion`/`definitionVersion`/
  `labelKey`/`commandId`/`toolId`/`capabilityKey` 顶层字段——前四者在
  `formModel` 中，后三者在 `command` 中各出现一次。`paramsSchemaId`
  不进入 artifact：它留在 manifest（`paramsSchema.$id`，可由
  `featureType + paramsVersion` 派生为
  `urn:lubancad:feature:<type>:params:v<N>`）。
- **S7 类型复用**：`FeatureFormModelV2`/`FeatureCommandDescriptorV2` 按
  S7 ADR §5.1/§4.1 逐字段使用；本提案不重定义。二者目前只是 S7 ADR
  提案类型，尚非 shared 既有类型；S7 批准前本 artifact 不可冻结（§3.2）。
- **`definitionVersion` 对齐 S7**：采用 S7 §5.1 的 `definitionVersion?:
  number`（整数），不采用本提案早期草案的 `string`。数值来源由 CCB 定
  （建议：每 featureType 的 definition 整数 revision，首版 0/1）。S5-03
  的 `FEATURE_DEFINITION_V1_SCHEMA_VERSION = 'feature-definition/1'` 是
  内部 schema-slice 字符串，**不得**写入 `definitionVersion`；它只作为
  `contractHash` 的输入/内部版本，不进入 wire。
- **`readiness` 归属**：`readiness` 是 artifact 元数据，不属于 S7
  `FeatureFormModelV2`；`shadow` 只允许 test/dev harness 消费，
  `product` 必须满足 §2.4 全部门槛。web 产品路径只挂载 `product`；
  `shadow` 不得生成产品默认值/禁用态。
- **能力态不进入 artifact authoring**：`command.capabilityState`/
  `gatedReasonKey` 是能力账本/证据门的只读投影，生成器不读取账本、不把
  它们写入 authoring 输入。若 S7 形状要求字段存在，artifact 使用固定
  占位（`'unavailable'`，不写 `gatedReasonKey`），运行时以账本为准覆盖。
  因此账本变化既不改变 check-in 生成物，也不改变 `formModelDigest`/
  `formModelHash`（`commandStatic` 排除这两个字段）。若 CCB 要求字段
  optional/read-time overlay，可在 S7 批准时调整（§4 Q3）。
- **生成源**：只能是 registry + manifest；artifact 必须 check-in，生成器
  `--check` 要求 diff=0；禁止手改。

**S7 槽位绑定（AUD2-01/AUD2-07）**：`FeatureFormModelV2` 的
`fields`/`inputs`/`outputs`/`structuralKeys` 槽位按下表绑定，不新增
第二套形状；`FeatureFormInputV1`/`FeatureFormOutputV1` 只是 S7 槽名，
不是独立 DTO。

| S7 槽位 | 绑定到 | 完整字段 | 说明 |
|---|---|---|---|
| `fields` | S7 `UiFieldSpecV1` | S7 §5.1 已定义（`name/labelKey/descriptionKey?/group?/order?/inputKind/valueKind/unit?/default?/min?/max?/ordered?/conditional?/mutex?/selection?/readOnlyOnEdit?/tolerance?`） | 本提案不重复定义 |
| `inputs` | S5-03 `FeatureDefinitionInputV1` | `paramKey/bindingKind/required/role/type/multiplicity` | 完整字段；若 S7 批准另有 `FeatureFormInputV1` 定义，以 S7 为准并列入同一冻结集 |
| `outputs` | WP-03 definition 权威的四字段投影 | `portId/kind(逻辑词表)/cardinality('one'\|'many')/role('main'\|'additional')` | 与 S5-03 `FeatureDefinitionPortV1` 逐字段相同；见下方分支映射 |
| `structuralKeys` | S5-03 `FeatureDefinitionStructuralKeyV1` | `key/kind/readOnlyOnEdit` | 不来自 `FeatureOutputPort`；manifest/definition 同源 |

**`outputs` 的 definition 权威（AUD2-07）**：按 WP-03 §1.2/§2.0/§5 Q1
的二选一执行，本提案不另定第三套：

- **分支 A：S5-03 `FeatureDefinitionPortV1` 为权威**。form outputs 直接
  使用其四字段；`FeatureOutputPort` 保留为执行/求值定义，不进入 form，
  但校验时必须按 WP-03 §1.3.2/§1.3.3 投影后一致：`portId` 逐字相等、
  `kind` 经 `BodyKind↔逻辑词表` 映射相等、`bodySet` 映射为
  `'one'|'many'` 相等；`role` 只取 S5-03。任一不一致 → fail-closed。
- **分支 B：`FeatureOutputPort`（版本化后继，新增 `role`）为权威**。
  form outputs 是对它的四字段投影：`portId` 原样；`kind` 按 WP-03
  §1.3.2 把 `BodyKind` 反投影为逻辑词表（`solid→body`、`sheet→sheet`、
  `wire|curve→curve`、`plane→plane`，其他 `BodyKind` fail-closed）；
  `cardinality` 按 WP-03 §1.3.3 把 `bodySet` 映射为
  `{1,1}→'one'`、`{1,null}→'many'`（其他形状 fail-closed）；`role`
  取新增字段。
- 两分支的 wire 形状相同（同一四字段）。**与 WP-03 读层
  `HistoryPortV1` 的逐字段关系**：`portId/kind/cardinality/role` 同名
  对应（`kind` 逻辑词表与 `BodyKind` 按 WP-03 §1.3.2 映射，
  `cardinality` `'one'|'many'` 与 `{min,max}` 按 §1.3.3 等价）；
  `featureId/featureIdKind/revision` 是运行时/revision 字段，**不进入
  form artifact**；编辑态若要显示当前 row 的端口运行值，UI 从
  WP-02/WP-03 的读面只读消费 `HistoryPortV1`，不得把它嵌进 artifact。

**摘要层级（AUD2-01）**：只有以下摘要，各有不同作用域，禁止互相替代或
另立同名异义字段：

| 摘要 | 作用域 | 产生者 | 说明 |
|---|---|---|---|
| `manifestHash` | S5-01 manifest set artifact | S5-01 生成器/校验器 | 既有 `feature-manifest.json` 的 `manifestHash`；S7 `FeatureFormModelV2.manifestHash?` 引用同一值 |
| `FeatureFormModelV2.contractHash` | 单个 form model 的语义内容（不含自身；含 `featureType/paramsVersion/definitionVersion/manifestHash/fields/inputs/outputs/structuralKeys/risk/hitl/preview`） | S7 生成器 | 字段名沿用 S7 §5.1；本提案不另命名、不另算 |
| `FeatureCommandDescriptorV2.contractHash` | 单个命令 descriptor 的静态身份（不含 `capabilityState`/`gatedReasonKey`；含 `commandId/toolId?/labelKey/tooltipKey?/iconKey?/ribbonGroup/order?/shortcut?/capabilityKey/featureType?/risk?/hitl?`） | S7 生成器 | `capabilityState` 是能力账本只读投影，进入 digest 会造成账本变化导致全量 churn |
| `FeatureFormModelEntryV1.formModelDigest` | `{readiness, formModel, commandStatic}` 的 canonical JSON；`commandStatic` = S7 command descriptor 去除 `capabilityState`/`gatedReasonKey`（账本投影） | 本 artifact 生成器 | 覆盖两个 `contractHash` 与 `manifestHash`；任何 authoring 输入变化必须换 digest；账本变化不换 |
| `FeatureFormModelArtifactV1.formModelHash` | `{formModelSchemaVersion, anchor, entries}`（不含自身；随 entry digest 排除能力态） | 本 artifact 生成器 | artifact/check-in 级摘要；anchor read 返回它 |

- `formModelDigest` 不是 `contractHash` 的别名，也不替代 S7
  `contractHash`/S5-01 `manifestHash`；层级为
  `manifestHash → formModel/command contractHash → entry formModelDigest
  → artifact formModelHash`。entry 不再有第二个 digest/hash 字段。
- `formModelDigest` 覆盖 `readiness`，因此 shadow→product 必须换 digest。
- 所有摘要默认共用 `feature-manifest-canonical-json/v2` 规范化；若 CCB
  选择新规范，按 §4 Q3 单独记录。

#### 2.2.2 握手与失败封闭

- 本地 artifact 的 `anchor`（`interfaceVersion`/`sharedPackageVersion`/
  `registryVersion`/`registryRootHash`/`manifestVersion`/`manifestHash`）
  与 artifact 级 `formModelSchemaVersion`/`formModelHash`，必须与 system
  侧 `FeatureContractAnchorV1`（§2.3，anchor-only）逐项一致；任一不匹配
  → 该类型表单**显式不可用**，返回稳定诊断；已迁移类型不得回退到手写
  字段。
- system 侧未返回 `formModelHash`（backend 未托管同一 artifact）时，本地
  `product` entry 不得据此启用；按“显式不可用”处理（同版本三态的
  explicitly-unavailable，见 §2.3）。
- 未迁移类型继续走 legacy 对话框（保留旧路径）；这与“已迁移类型
  fail-closed”不矛盾。
- 未知 `featureType`/`paramsVersion`/`formModelSchemaVersion`/未知字段/
  未知条件 → fail-closed，不猜、不忽略。
- 1.90 backend + 1.91 web 是握手失败（显式升级提示），不是“anchor
  缺失→回退”的场景；握手矩阵见 §2.3。
- 单位/格式/校验走 shared；UI 不维护第二套换算/校验表。

#### 2.2.3 传输方案与推荐

| 方案 | 内容 | 结论 |
|---|---|---|
| **A（推荐）** | build-time shared 生成 artifact；check-in；CI diff=0；可选 additive anchor read 做握手 | 单一生成物、可校验、无第二运行时源 |
| B | web-local generated artifact（同一 authoring，CI diff=0） | 会产生两份构建产物；只有在强 diff 门与同源证明下可接受，不是长期首选 |
| C | 运行时 RPC 返回 manifest/descriptor/form model | 服务端权威；仅当返回同一 artifact/digest、且不新增第二套 DTO 时可接受 |
| D | 继续用 `getFeatureFormModel`/手写表单 | 第二事实源、窄 DTO、无默认/条件/多语言；**拒绝作为 v2 源** |

> A/B/C 任一落地前，只能做 **shadow/test-only** form model；产品表单保持
> legacy，不得用 `paramVersion:0` 生成产品默认值/禁用态。

### 2.3 新读面（S5-04 边界：anchor-only）

**建议（AUD2-02 推荐）**：S5-04 在本提案中收敛为 **anchor-only**：只提供
manifest/form contract anchor 与 form artifact digest 的只读握手，**不**
提供 params/ports/history 的 additive 字段或读 DTO。

```ts
getFeatureContractAnchor(iModelKey: string): Promise<FeatureContractAnchorV1>

interface FeatureContractAnchorV1 {
  interfaceVersion: string;         // = 本地 manifest/form artifact anchor
  sharedPackageVersion: string;
  registryVersion: string;
  registryRootHash: string;
  manifestVersion: string;
  manifestHash: string;
  formModelSchemaVersion?: 'feature-form-model/1';
  formModelHash?: string;           // 仅 backend 已生成/托管同一 form artifact 时出现
}
```

- `FeatureContractAnchorV1` 是 `FeatureFormModelAnchorV1`（§2.2.1）的 wire
  投影 + 可选 form artifact digest；类型上等价于
  `FeatureFormModelAnchorV1 & { formModelSchemaVersion?; formModelHash? }`，
  字段逐项同名同义，不构成第二套 anchor。方法名/签名，以及采用“新方法”
  还是“既有 Feature RPC 上的 additive anchor 字段”，由 CCB 决定；
  **scope 始终是 anchor-only**。
- **端口/历史读面明确归 WP-02/WP-03**：本提案不定义
  `HistoryTreeRowV1`/`HistoryPortV1`/`OutputRef`/`HistoryRow` 的新字段、
  新方法或 additive 读 DTO；form model 只在 `outputs` 槽位引用 WP-03 的
  definition 投影（§2.2.1）。
- **DQ-18 范围单一化**：本提案推荐 anchor-only。若 CCB/ARB 最终选择
  DQ-18 选项 A 的既有 Feature RPC additive fields（`paramsVersion`/
  `paramsDigest`/ports/history）或新增 ports/history 读 DTO，则由
  WP-02/WP-03 承接字段定义与冻结，**本提案需另立修订版本**，不得在
  WP-05 内重复定义。
- 读路径零写：不分配 ID、不写 params/BIS/cache/journal/undo/push、不触发
  rebuild/几何求值；只读 system 侧已有的契约锚点与摘要（无则不返回）。
- 若 CCB 选择运行时交付 descriptor/form model（§2.2.3 方案 C），返回的
  必须是同一 artifact/同一 `formModelHash`，不能形成第二套 authoring 源。
- `paramsVersion`/`paramsDigest` 已在 1.88 additive 字段中存在；本提案不
  重复定义，也不把它们放进 anchor。

**版本与握手（AUD2-03）**：版本列车为 **1.91**。握手按 iTwin
`RpcInterface.isVersionCompatible(backend, frontend)`（同 major 且 backend
minor ≥ frontend minor）：

| backend | web | 握手 | 行为 |
|---|---|---|---|
| 1.90 | 1.90 | 通过 | 现状；无 v2 form/anchor |
| **1.91** | **1.90** | **通过** | 旧方法/字段逐字兼容；1.90 web 不识别也不调用新方法；backend 不得对 v2/新字段静默 strip（R2 应用层门方向，未实现、不宣称已保护） |
| **1.91** | **1.91** | **通过** | 按 capability/flag 三态：default-off（新方法/字段不返回）→ explicitly-unavailable（稳定错误/显式不可用）→ enabled（返回 anchor + digest，客户端校验） |
| **1.90** | **1.91** | **失败**（1.90 < 1.91） | 客户端必须显式提示升级；**不存在“新方法不存在→回退旧方法”**；不得静默降级 |

- “旧 backend + 新 web”在 minor 不足时是**握手失败**，不是“anchor
  缺失→回退 legacy”；可回退/显式不可用只发生在 **1.91 backend + 1.91
  web 但 capability/flag 关闭**的同版本三态。
- **1.90 措辞（DQ-01 条件句）**：若 DQ-01 按推荐签收，则 1.90.0 内容
  冻结后进入“只减不增”；当前 1.90.0 仍是工作树、CCB 未签字、未发布、
  未启用。本提案不依赖该签收，所有新增字段/方法一律按 **1.91** 提案；
  不得把“1.90 只减不增”写成已生效冻结。

### 2.4 参数 Schema / formSchema 内容门槛与 21 类型分批

#### 2.4.1 产品表单门槛（全部满足才允许 `readiness:'product'`）

1. `paramVersion > 0`；`paramsSchema.$id` 为 `params:v<N>`；strict schema；
   unknown/unsupported fail-closed。
2. formSchema-v2 内容：`inputKind`/`valueKind`/`group`/`order`/canonical
   `unit`/条件 `required`/`visible`/`enabled`/`mutex` 组/`selection` 约束/
   `tolerance`/`readOnlyOnEdit`；`default` 只能来自 `defaultsEvidence`。
3. structural keys 完整、与 `FeatureDefinition` 一致；envelope 键
   （`targetBodyId`/`targetBodyIds`）不得混入 params/structural keys
   （S5-01 已校验）。
4. 该类型 **live 默认/条件/单位/顺序/禁用证据**：W0-B/live 行 accepted，
   或 Owner 批准的 blocked-evidence；Help/FreeCAD 不能替代 live。
5. 契约提升（definition/params schema 版本）+ CCB 签收 + 每类型 flag。
6. 命令/能力/ports 与 manifest 同源一致；能力账本状态诚实。
7. 版本 bump 有 migration/fixture/回滚；旧数据只读 fail-closed，不批量改写。

**禁止**：

- 用 `paramVersion:0` 占位 schema 生成产品默认值/禁用态；
- 从 0/枚举首项/UI 常量猜测默认值；
- 隐藏 required 字段跳过校验；
- UI 自写最终校验/单位换算；
- 在未迁移类型上新增手写字段/默认/禁用逻辑。

#### 2.4.2 占位 `paramVersion:0` 与首个真实版本（需 CCB 明确）

- manifest `paramVersion` 与 RPC `ParamsEnvelope` 的 `paramsVersion`
  （v1/v2 写声明）**不是同一个版本概念**，不得混用。
- 当前 manifest runtime 的 `migrations` 只接受 `from >= 1`，而 artifact
  现有 `migrations=0`；因此 **0→1 不能作为普通 migration 表达**。首个
  真实版本（建议从 1 开始）如何定义“占位 0”的读兼容/旧数据策略，必须由
  CCB/ADR 明确；本提案不擅自把 0 当可迁移版本。
- 在 CCB 明确前，任何 `paramVersion:0` entry 都只能 shadow，不得产品化。

#### 2.4.3 21 类型分批表（提议，不是排期/证据）

| 批次 | 类型 | 提议理由 | 进入条件 |
|---|---|---|---|
| **P0 pilot** | `extrude` | AF-2 切片 A 的主链特征；现有通用 `updateParams` 已覆盖，最适合先证明 form model/预览/提交/undo 同构 | 该类型 live 默认/条件证据 + `paramVersion>0` + formSchema-v2 + CCB；默认 off |
| **P1** | `revolve`、`fillet`、`chamfer`、`mirror`、`pattern`、`booleanAdd`、`booleanSubtract` | 现通用 `FeatureDialog` 8 类 `updateParams` 中除 pilot 外的 7 类 | 逐类型满足 §2.4.1；默认 off |
| **P2** | `hole`、`cPlane`、`shell`、`moveFace`、`draft`、`transform`、`splitPart`、`featurePattern` | 现 8 个专用对话框类型；需“通用表单壳 + 字段渲染器”收敛专用布局 | 逐类型满足 §2.4.1；专用布局迁移证据 |
| **P3** | `loft`、`sweep`、`faceExtrude`、`booleanBodies`、`featureMirror` | 多输入/多目标/特殊语义；依赖 FZ-04/FZ-07 的修复/编辑正路径与端口语义 | 逐类型满足 §2.4.1 + 对应契约先行 |

> 分批只是架构评审建议，不是承诺、不是日期、不是证据；每个类型独立过
> 证据 + CCB，CCB 可调整顺序或拆分。P3 不得在 FZ-04/FZ-07 契约退出前
> 先开工。

### 2.5 命令 / 能力 / Agent 单一投影

**建议**：命令/能力/Agent 只消费同一 `FeatureCommandDescriptorV2` 列表
（形状复用 S7 ADR §4.1，不新增第二套命令 DTO）：

- **artifact 内只出现一次**：form artifact 的命令元数据只存在于
  `FeatureFormModelEntryV1.command`；entry/formModel 顶层不再重复
  `commandId`/`toolId`/`capabilityKey`。关系不变量：
  `command.featureType === formModel.featureType`（若 S7 保留该字段）、
  `command.capabilityKey === command.commandId`（S5-01 已校验）、
  `command.risk/hitl === formModel.risk/hitl`；不一致 → 生成器 fail-closed。
  `command.contractHash` 只覆盖静态身份字段，`capabilityState` 是账本
  只读投影，不进入 digest（§2.2.1）。
- **身份链**：registry interface 行（commandId/icon/分组/顺序）→ manifest
  `toolSpec.commandId`/`toolId?` + `aiSpec.toolName` + `capability.key`
  （必须等于 commandId，S5-01 已校验）→ `FeatureCommandDescriptorV2` →
  ribbon/palette/快捷键/Agent。
- **单一列表**：ribbon、命令搜索、快捷键表、Agent 工具白名单共用同一
  descriptor 列表；不允许 ribbon 一份、palette 一份、Agent 一份。
- **能力状态**：`capabilityState` 只读投影自能力账本/证据门（full/gated/
  blocked-license/blocked-kernel/unavailable）；`gated` 可见、可点、诚实
  解释；`blocked-*` 显示稳定原因，不提供假入口；UI 不得自造 full。
- **Agent**：复用同一 `commandId`/`toolId` 与同一 FeatureOp；禁止第二套
  建模 API；HITL 按 manifest `risk/hitl`；破坏性操作预览→确认→提交。
- **快捷键**：只登记有 live 证据的快捷键；无证据不猜；OS/浏览器差异显式。
- **迁移期**：手写 `ribbon-registry` 只作为 shadow 对照；S7-07 逐项 diff
  后退役，不作为长期第二来源。

### 2.6 结构键、创建/编辑同构、preview=commit

- **结构键只读**：结构键形状固定为 S5-03
  `FeatureDefinitionStructuralKeyV1`（`key/kind/readOnlyOnEdit`）；
  `readOnlyOnEdit=true` 的源特征/轴/面/草图成员/loft 截面集合/sweep
  路径/boolean target/scope 等，编辑时只读；
  不得经 `updateParams` 翻转。修复入口按 FZ-04 C+：只允许显式修改契约
  允许的 ref 槽位，一次 `updateParams`、一次 undo、失败零写；结构键本身
  不在修复中改变（除非 CCB 另有明确契约）。
- **创建/编辑同构**：同一 `FeatureFormModelV2` + 同一字段渲染器；`mode:
  'create'|'edit'` 只影响初始值回显、结构键只读、Final/回滚预览；不建
  第二套 dialog state。
- **单一载荷构造**：`buildFeatureOpParams`（纯函数）从 form state 生成；
  创建走 `insertFeature`、编辑走 `updateParams`；`paramsVersion`/
  `paramsDigest` 由 `featureOpParamsDeclaration` 单点构造。
- **preview=commit**：表单预览/提交共享同一 `validate→plan` 与
  `planDigest`（WP-06）；preview 零写；commit 携带 expected digest，stale
  在执行前拒绝、零写；失败返回结构化 code/path，禁止 `ok:true + status=1`
  假成功；一次 accept = 一个 operation group/一次 undo。
- **HITL**：manifest `risk:destructive` 且 `hitl:'preview+confirm'` 的
  操作走预览→确认→提交+审计；可撤销删除按 live 证据，但不可逆动作永远
  HITL。
- **对话框唯一**：同一 tab/scope 只允许一个活动特征对话框；切换 tab 关闭
  或重挂；不新建第二套 dialog store。

### 2.7 Legacy 冻结清单

1. **`getFeatureFormModel`**：保留旧客户端读兼容；**不再新增消费方**；
   不扩展为 v2 表单源；删除只在 C5 且全类型迁移、无消费方后；本提案不
   删除/不修改该方法。
2. **`FeatureDialog` + 8 个专用对话框**（Hole/CPlane/Shell/MoveFace/Draft/
   Transform/SplitPart/FeaturePattern）：只修 bug，不新增字段/默认/条件/
   禁用/校验/载荷逻辑；新增内容必须进 registry/manifest 并走类型迁移。
   **C+ 窄修复例外（唯一；AUD2-16）**：若 CCB 选择 C+ AIRR §3.2.2 的
   “同一 `FeatureDialog` 的 `repair` 变体”，它是本冻结清单**唯一**允许
   的 `FeatureDialog` 例外，且必须同时满足：
   (a) 只允许修改契约允许的 ref 槽位（`regionRefs`/`sectionRefs`/
   `profileRegionRefs` 等），结构键与其余 params 只读；
   (b) 不新增字段/默认/条件/禁用/校验/载荷逻辑；
   (c) 一次 `updateParams`、一次 undo，失败/取消零写；
   (d) 诊断/stored refs 表/替代选择只存在于 UI 会话态，不写持久面。
   任一条件不满足、或 CCB 未选择 C+ 窄模式 → C+ 必须使用独立修复
   对话框，不得扩展 `FeatureDialog`；不得与 C+ AIRR 的“结构只读/一次
   `updateParams`”冲突。
3. **SketchDialog** 属于草图域（S4），不并入特征表单；但其创建/编辑/
   取消/错误/键盘语义应复用本框架的共同部分，不得成为第二套特征表单。
4. **机械检查建议**：`getFeatureFormModel` 消费方导入扫描；手写字段表/
   字段名扫描测试；registry→manifest→form model golden diff；代码审查
   清单。任何新增手写字段表都按红处理。
5. **迁移期旧路径保留**：未迁移类型继续走旧对话框；已迁移类型若
   descriptor 缺失/失效则 fail-closed，不回退手写字段；旧对话框代码
   直到 C5 才删除，不提前删。

---

## 3. 跨契约影响与冻结导出集

### 3.1 跨契约影响

| 契约 | 影响 | 本提案的约束 |
|---|---|---|
| **FZ-02 / WP-02** 历史树读 DTO | 树行 label/icon/type 等显示 metadata 应来自 manifest/descriptor，而不是 UI 手写；`HistoryTreeDisplayV1` 需有单一来源 | 树不手写 label/type；descriptor 只提供显示元数据，不替代 `HistoryRow` 身份/执行序 |
| **FZ-03 / WP-03** 端口/输出 | form model 的 `outputs` 绑定 WP-03 §1.2/§2.0 的 definition 权威二选一（S5-03 `FeatureDefinitionPortV1` 或 `FeatureOutputPort`+role），按 §2.2.1 投影为同一四字段；`HistoryPortV1` 的运行时字段不进入 artifact | 不新增第三套 definition/端口形状；`OutputRef`/`outputRevision` 语义以 WP-03 为准；S5-04 不含 ports 读面 |
| **FZ-04** RegionRef/修复 | ref/query 字段与 `readOnlyOnEdit` 由同一 form model 约束；C+ 修复入口只改允许的 ref 槽位 | 不允许表单绕过 resolver/pin 规则；修复一次 `updateParams`=一次 undo；stale/歧义 fail-closed |
| **FZ-06 / WP-06** preview=commit | 表单提交/预览共享 `validate→plan`/`planDigest`；错误 code/path 统一；一次 accept=一组 undo | 表单不持有 plan/undo 权威；不复制校验；不伪造预览 |
| **FZ-07** 编辑/fault 生命周期 | 编辑模式读取面/结构键只读/fault 显示依赖同一 form model | v2 edit 正路径未批准前，表单仍是 shadow；不提前开放产品编辑 |
| **S5-04** anchor-only 读面 | 本提案推荐 S5-04 仅含 manifest/form contract anchor 与 form artifact digest；params/ports/history additive 字段/读 DTO 归 WP-02/WP-03，若 CCB 选择则本提案另立修订 | 1.91；不扩 1.90；不新增第二套 DTO；旧/新客户端矩阵见 §2.3；DQ-18 单一范围 |
| **S5-08 / S7** UI 框架 | form model 传输、formSchema-v2、命令投影、树 metadata 全部依赖 S7 ADR 批准与 S7-CCB-01/02/06 | S7 ADR 未批准前只做 shadow/test-only；不注册产品入口 |
| **能力账本 / 冻结矩阵** | descriptor 的 capabilityState 只读投影自账本；manifest/definition/form artifact 的冻结需更新矩阵/freeze/bundle | 不伪造 full；不把 UI 计数当 accepted；矩阵/freeze/bundle 同 PR |
| **1.91 版本列车** | 所有新字段/方法（anchor/form artifact）进入 1.91；若 DQ-01 按推荐签收，则 1.90.0 内容冻结后只减不增（条件句，当前未生效） | 不改变 1.90 签收状态；shared→backend→web 配对；默认 off；握手矩阵见 §2.3 |

### 3.2 冻结导出集（建议；AUD2-10）

本提案本身不导出任何符号；以下为**若本 artifact 进入 shared 冻结面**时
必须一并登记的清单（参照 WP-03 §3.4、WP-06 §3.3 的格式）。在 S7 ADR
批准 §4.1/§5.1 类型与 WP-03 §5 Q1 definition 权威决定前，本冻结集
**不可执行**。

| 类别 | 名称/路径（建议） | 现状 | 冻结说明 |
|---|---|---|---|
| 模块 | `luban-cad/packages/shared/src/modeling/feature-form-model.ts` | 不存在 | artifact/anchor/entry 类型 + 常量 + parser/verifier；路径/名字 TBD |
| type | `FeatureFormModelArtifactV1` | 本提案 | artifact 包装（§2.2.1） |
| type | `FeatureFormModelEntryV1` | 本提案 | entry 四字段包装 |
| type | `FeatureFormModelAnchorV1` | 本提案 | 生成输入锚点 |
| type | `FeatureContractAnchorV1` | 本提案 | §2.3 wire anchor；放 `modeling/` 或 `rpc/` 由 CCB 定，禁止两处同名 |
| const | `FEATURE_FORM_MODEL_SCHEMA_VERSION = 'feature-form-model/1'` | 本提案 | artifact schema 版本载体 |
| const | `FEATURE_FORM_MODEL_READINESS = ['shadow','product']` | 本提案 | readiness 词表 |
| parser/reader | `parseFeatureFormModelArtifact` / `verifyFeatureFormModelArtifact`（hash 重算 vs check-in） | 本提案 | 建议首切片只导出类型+常量，parser/verifier 后置；若导出需同时决定错误码是否 public |
| 复用（S7-owned） | `FeatureFormModelV2`/`UiFieldSpecV1`/`FeatureCommandDescriptorV2` | S7 ADR 提案，shared 未定义 | 必须由 S7 批准后在同一冻结集登记；WP-05 不重复定义 |
| 复用（S5-03，internal） | `FeatureDefinitionInputV1`/`FeatureDefinitionPortV1`/`FeatureDefinitionStructuralKeyV1` | internal，未导出 | 若直接引用，按 WP-03 §3.4 二选一：导出或只读投影；不得同时保留两套 |
| 版本载体 | `formModelSchemaVersion`/`anchor.interfaceVersion`/`manifestHash`/`contractHash`/`formModelDigest`/`formModelHash` | 见 §2.2.1 | 1.91 列车；shared 包版本 bump + 双端同发布 |
| RPC 登记 | `getFeatureContractAnchor`（或既有 Feature RPC 的 additive anchor 字段） | 本提案 | 若新增方法：`INTERFACE-FREEZE-MATRIX.md` + `rpc-validator-freeze.json` + `contract-bundle.json`；若 additive 字段：同批登记，不二次 bump |
| 契约登记 | `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/modeling-contract-freeze.json`、`docs/contracts/contract-bundle.json` | 待更新 | 本提案不修改这些文件；由冻结 PR 同批更新 |
| 发布配对 | shared → backend → web | — | 1.91；默认 off；旧/新矩阵见 §2.3 |

**不在本冻结集（明确排除）**：

- S5-01 internal manifest runtime/types（`FeatureManifestEntryV1` 等）与
  S5-03 internal definition 实现；只有 CCB 选择导出时才按 WP-03 §3.4
  另行登记。
- `part-studio-interface-registry.json` 与生成器/overlay 内部结构；
  artifact 只冻结输入 anchor 与摘要，不冻结 registry 本身。
- S7 伞形 `FeatureUiDescriptorV2`、树元数据/view model、`UiDiagnosticV1`
  等 UI 投影；由 S7 ADR 的冻结集单列。
- formSchema-v2 词表与 `UiFieldSpecV1` 内部字段（S7-CCB-02 决定）。
- web 组件/渲染器/对话框、legacy `getFeatureFormModel`/`FeatureFormField`
  （保持 1.90 原样，不扩展）、能力账本、`ribbon-registry`。
- 任何私有 backend 实现、native/几何求值、测试或证据文件。

---

## 4. 待 ARB/CCB 决定的问题

1. **form model 传输**：A（build-time shared artifact + anchor read）是否
   采纳？B（web-local）需要多强的同源/diff 门才可接受？C（运行时 RPC）
   是否只在返回同一 artifact/digest 时允许？（建议 A；DQ-19）
2. **artifact 归属与 CI**：artifact 放 shared `src/generated/` 还是独立
   生成包？生成器/overlay 谁维护？`--check` diff=0 与 freeze/bundle 哈希
   是否同一门？谁有权批准 artifact 变更？
3. **摘要规范**：复用 `feature-manifest-canonical-json/v2`，还是新增
   `feature-form-model-canonical-json/v1`？`FeatureFormModelV2.contractHash`
   与 `FeatureCommandDescriptorV2.contractHash` 的输入白名单（是否含
   i18n key/`readiness`；本提案建议 `capabilityState` 不入 digest）？
   `formModelDigest` 覆盖 `{readiness, formModel, commandStatic}`（剔除
   `capabilityState`/`gatedReasonKey` 账本投影）、artifact `formModelHash`
   覆盖 `{schemaVersion, anchor, entries}` 是否认可？如何避免无关变更
   导致全量 digest churn？
4. **S5-04 单一范围**：本提案推荐 **anchor-only**（manifest/form contract
   anchor + form artifact digest）；方法名/签名/采用新方法或既有 Feature
   RPC 的 additive anchor 字段由 CCB 定。若选择 DQ-18 选项 A 的
   ports/history additive fields 或新增读 DTO，由 WP-02/WP-03 承接字段并
   另立本提案修订版本；旧/新客户端矩阵按 §2.3 由 CCB 签。
5. **formSchema-v2 词表**：条件语法用结构化对象还是字符串解析？`required`/
   `visible`/`enabled`/`mutex`/`selection`/`tolerance`/单位词表如何冻结？
   与 `FieldSpec`/`validateFeatureParamsAgainstSchema` 的唯一裁决关系？
   未知关键字是否一律 fail-closed？schema 版本号如何定？
6. **`paramVersion` 提升证据**：每个类型谁采 live 默认/条件/单位/禁用？
   W0-B accepted 与 Owner 批准 blocked-evidence 的接受标准是什么？无默认
   值时显示“待采集/必填”还是该类型保持 gated？谁签每类型？
7. **占位 0 的迁移语义**：manifest `paramVersion:0` 与 RPC `ParamsEnvelope`
   `paramsVersion`（v1/v2）的关系？首个真实版本从 1 起是否需要 0→1
   迁移记录（当前 migrations 只接受 `from>=1`）？旧数据/fixture/回滚如何
   定义？
8. **21 类型分批**：P0 pilot 选 `extrude` 是否正确？P1..P3 顺序是否认可？
   与 FZ-04/FZ-07 的依赖是否前置？CCB 是否逐类型签、还是一次签批次？
9. **命令/能力权威**：manifest `toolSpec`、interface registry、能力账本、
   手写 `ribbon-registry` 在迁移期谁优先？冲突如何裁决？`toolId` 缺省时
   如何映射 iTwin 工具？快捷键 live 证据标准？Agent `toolName` 与
   `commandId` 的关系？
10. **能力状态投影**：descriptor 的 `capabilityState` 如何从账本只读
    派生？`gated`/`blocked-license`/`blocked-kernel`/`unavailable` 的显示
    与点击行为？如何防止 UI 自造 full？drift 测试由谁负责？
11. **结构键/修复边界**：哪些 structuralKeys 永远只读？哪些 ref 槽位允许
    C+ 修复改变？创建/编辑差异？与 `updateParams` 的 fail-closed code？
    是否需要 base pin（与 WP-06/WP-07 协同）？
12. **legacy 冻结的机械检查**：如何证明 `getFeatureFormModel` 零新消费方？
    手写字段表/import 扫描/代码审查如何落地？删除时点是否只在 C5？失效/
    缺失 descriptor 时，对已迁移类型是否允许回退 legacy？
13. **`definitionVersion` 数值来源**：S7 `FeatureFormModelV2.definitionVersion:
    number` 的取值规则（每类型 definition 整数 revision 从 0/1 起？与
    S5-03 `feature-definition/1` 字符串的关系）；本提案禁止把 schema-slice
    字符串写入该字段。
14. **form outputs 的 definition 权威**：按 WP-03 §5 Q1 二选一（S5-03
    `FeatureDefinitionPortV1` 或 `FeatureOutputPort`+role）；本提案 §2.2.1
    已给出两分支的四字段投影，不另定第三套。form 是否需要在编辑态显示
    当前 row 的 `HistoryPortV1` 运行值（只读、不进 artifact）也需 CCB
    明确。

---

## 5. AF-1 文档级验收（不是实现）

| 验收项 | 文档级通过判据 | 不宣称 |
|---|---|---|
| **DQ-18** | ARB/CCB 对 S5-04 的**单一范围**作出正式决定并落独立记录；本提案推荐 anchor-only（manifest/form contract anchor + form artifact digest）。若选择 additive fields/ports/history 读 DTO，由 WP-02/WP-03 承接，WP-05 不重复 | 不是本提案代签；不宣称已冻结 |
| **DQ-19** | Owner/ARB/CCB 对 S5-08/S7 UI 框架与 form/tree/diagnostics 读面传输作出正式决定；S7-CCB 逐条答复 | 不宣称 S7 ADR 已批准 |
| **S7 ADR** | Owner/ARB 批准 S7 ADR（Draft → 批准）；S7-CCB-01/02/06 等与本提案相关的 CCB 点有记录；§4.1/§5.1 类型成为 shared 类型 | 不宣称 UI 框架已实现/1:1 |
| **S5-04 anchor-only 契约** | 契约冻结：anchor 方法/字段/版本（1.91）/旧新客户端矩阵/错误码写入冻结矩阵与 freeze/bundle 计划；**ports/history 不在本行** | 不宣称 RPC 已实现/已发布 |
| **form artifact 冻结集** | §3.2 清单（模块/类型/常量/parser/版本载体/矩阵/freeze/bundle/发布配对）经 CCB 批准并登记；S7 §4.1/§5.1 与 WP-03 Q1 先行决定；AUD2-01 的单一 form/command 包装成文 | 不宣称 artifact 已冻结/已实现 |
| **21 类型 `paramVersion` 分批表** | 本提案 §2.4.3 经 CCB 批准（可调整）；每类型门槛与证据标准成文 | 不宣称任何类型已 `paramVersion>0` |
| **form model golden** | 定义 golden 向量：registry→manifest→form model 生成 diff=0；hash/digest 稳定；未知字段/版本/条件 fail-closed；结构键只读；默认值仅来自 `defaultsEvidence`；无 `paramVersion:0` 产品输出 | 不宣称 golden 已通过/已实现 |
| **命令 descriptor golden** | ribbon/palette/快捷键/Agent 共用同一 commandId/toolId；`capability.key == commandId`；能力状态只读投影；gated 诚实；drift 测试方案 | 不宣称命令已单一投影/已迁移 |
| **legacy 冻结清单** | `getFeatureFormModel` 零消费方声明；8 个专用对话框清单；不新增字段的扫描方案；C+ 窄修复（若 CCB 选择）是唯一 `FeatureDialog` 例外且满足 §2.7 的 (a)–(d)；C5 删除前置 | 不宣称 legacy 已删除/已退役 |
| **跨文档一致性** | 与 WP-02/03/06、FZ-02/03/04/06、能力账本、冻结矩阵无矛盾；所有引用明确“Proposed/未批准” | 不宣称任何一个 FZ/WP 已完成 |

> 以上全部是**文档级**验收；不实现表单/RPC/schema，不生成产品默认值，
> 不删除 legacy。AF-2 需另立开工授权与真栈证据计划。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 实现、不是 AIRR/ADR 批准、不是
  实现授权或证据。
- 不宣称 FZ-05 已实现/已冻结/已产品化/已 1:1/full；不宣称任何 WP-05
  交付物已完成或已批准。
- 不宣称 S7 ADR、S5-04、S5-08、DQ-18/DQ-19 已批准；AF-0.3 只是 Owner
  对 FZ-05 **方向**的记录，不是正式 AIRR/ADR/CCB 签收。
- 不宣称 `FeatureFormModelV2`/`UiFieldSpecV1`/`FeatureCommandDescriptorV2`
  已在 shared 定义或已冻结；它们是 S7 ADR 提案类型，S7 批准前本 artifact
  不可冻结。
- 不宣称 S5-04 anchor-only 已被批准；DQ-18 仍 Pending。若 CCB 选择
  ports/history additive fields 或读 DTO，本提案需另立修订版本，由
  WP-02/WP-03 承接。
- 不宣称 form model artifact 或任何摘要（`manifestHash`/`contractHash`/
  `formModelDigest`/`formModelHash`）已登记到冻结矩阵/freeze/bundle。
- 不宣称 manifest-driven 表单可用：21/21 仍是 `paramVersion:0` 占位，
  formSchema 无条件/互斥/选择约束，无 live 默认/条件证据；只能
  shadow/test-only。
- 不宣称 `getFeatureFormModel` 已删除/已退役；v1 仍是产品默认写路径。
- 不宣称任何第二套表单/命令/能力事实源被批准；本提案明确禁止第二套。
- 不宣称 `paramVersion:0` 可生成产品默认值/禁用态；本提案明确禁止。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 7. 依据与锚点

- 开发规则：`docs/DEVELOPMENT-RULES.md`；根 `CLAUDE.md`；
  `luban-cad/CLAUDE.md`。
- 冻结包/准备清单：`docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`、
  `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`。
- 第二轮一致性审计：
  `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
  （AUD2-01/02/03/07/10/11/16）。
- 端口/definition 权威：`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
  （§1.2/§2.0/§5 Q1）。
- preview/plan 与 1.91 矩阵：`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`。
- C+ 修复模式：`docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
  （§3.2.2/§3.2.3）。
- Owner 方向记录：`docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
  （仅 FZ-05 方向）。
- 决策队列：`docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`
  （DQ-01/DQ-02/DQ-18/DQ-19）。
- S7 UI 框架：`docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
  （Draft/Pending）。
- S5 AIRR：`docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`
  （Draft/Pending）。
- S5 证据：
  `docs/architecture/S5-01-FEATURE-MANIFEST-RUNTIME-EVIDENCE-2026-12-09.md`、
  `docs/architecture/S5-02-FEATURE-PARAMS-SCHEMA-EVIDENCE-2026-12-09.md`、
  `docs/architecture/S5-03-FEATURE-DEFINITION-EVIDENCE-2026-12-09.md`。
- 共享契约源码：
  `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`、
  `luban-cad/packages/shared/src/modeling/feature-params-schema.ts`、
  `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`、
  `luban-cad/packages/shared/src/modeling/feature.ts`、
  `luban-cad/packages/shared/src/modeling/params.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
  `luban-cad/packages/shared/src/generated/feature-manifest.json`。
- WP-02/03/06 提案：
  `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`。
- UI/registry 事实：
  `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`、
  `luban-cad/apps/web/src/modules/part-studio/dialogs/`（专用对话框）、
  `luban-cad/apps/web/src/modules/part-studio/ribbon/ribbon-registry.ts`、
  `luban-cad/apps/web/src/modules/part-studio/ribbon/CommandPalette.tsx`、
  `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`。
- 能力/矩阵：`docs/parity/capability-ledger.json`、
  `docs/parity/phase1-parity-matrix.json`、
  `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`。
- 证据口径：`docs/architecture/PHASE-1A-TEST-AND-EVIDENCE-MATRIX-2026-12-08.md`、
  `docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md`。

---

## 8. 审计响应（2026-12-11）

本节逐条记录本提案对
`docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
中与 WP-05 相关审计意见的**文本处理状态**。所有条目仍为
**Proposed/Pending**；没有批准、没有冻结、没有实现授权、没有审计通过。

| 审计项 | 严重度 | 本提案内处理（本次文本） | 仍需 CCB/ARB |
|---|---|---|---|
| **AUD2-01** 平行扁平 form/command 形状、未定义 `FeatureFormInputV1`/`FeatureFormOutputV1`、`definitionVersion` 类型冲突、命令字段重复 | blocking | §2.2.1 重写为 artifact 包装：entry 恰 `{readiness, formModel: FeatureFormModelV2, command: FeatureCommandDescriptorV2, formModelDigest}`；删除扁平 entry 与 entry 顶层 `commandId`/`toolId`/`capabilityKey`；form/command 只在 S7 §5.1/§4.1 定义一次；`FeatureFormInputV1` 绑定 S5-03 `FeatureDefinitionInputV1`（完整字段）、`FeatureFormOutputV1` 绑定 WP-03 四字段 definition 投影（完整字段与两分支映射）；`definitionVersion` 改为 S7 `number`；摘要层级写入 §2.2.1（`manifestHash → contractHash → formModelDigest → formModelHash`） | CCB/ARB 确认 entry 包装与摘要输入；S7 ADR 批准 §4.1/§5.1 类型；在记录前 AUD2-01 **仍为 blocking、不算关闭** |
| **AUD2-02** S5-04 范围自相矛盾 | important | §0.1/§0.2 #4、§2.3、§3.1、§4 Q4、§5 统一为 **anchor-only**；ports/history 明确归 WP-02/WP-03；DQ-18 若选择 additive fields/ports/history，由 WP-02/03 承接并另立本提案修订。`AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 的 WP-05 交付物需由文档 owner 在独立变更中同步为 anchor-only（本提案不修改该文件） | CCB 记录 DQ-18 单一范围；文档 owner 同步 freeze prep |
| **AUD2-03** 握手矩阵与 1.90 措辞 | important | §2.3 按 `isVersionCompatible` 重写为四行矩阵（1.91+1.90 兼容 / 1.91+1.91 三态 / 1.90+1.91 握手失败 / 1.90+1.90 现状）；“1.90 只减不增”改为 DQ-01 条件句 | DQ-01 签收；1.91 capability/flag 命名 |
| **AUD2-07** definition 权威二选一未引用 | important | §2.2.1 绑定 WP-03 §1.2/§2.0/§5 Q1：分支 A（S5-03 `FeatureDefinitionPortV1`）与分支 B（`FeatureOutputPort`+role）均投影为同一四字段；与 `HistoryPortV1` 逐字段关系写明；structural keys 固定为 S5-03 形状；不另定第三套 | WP-03 §5 Q1 决定 |
| **AUD2-10** 缺精确冻结导出集 | important | 新增 §3.2：模块路径/type/const/parser/reader/版本载体/`INTERFACE-FREEZE-MATRIX.md`/`modeling-contract-freeze.json`/`contract-bundle.json`/发布配对，以及“不在本冻结集”清单 | CCB 登记；S7 与 WP-03 先行 |
| **AUD2-11** formSchema 事实表写成有 `max` | minor | §1.1 改为实际键 `name/kind/labelKey/group/unit/default/min`，当前 202 字段无 `max`/`maximum`；类型保留 optional `max`、validator 支持 `maximum` 但不写成既有生成事实 | 文档复核 |
| **AUD2-16** FeatureDialog C+ 例外缺失 | minor | §2.7 明确 C+ 窄修复（若 CCB 选择）是**唯一** `FeatureDialog` 例外，限定只改 ref 槽位、结构键只读、不新增字段/默认/条件/校验/载荷、一次 `updateParams`/一次 undo/失败零写；否则 C+ 使用独立对话框 | CCB 决定 C+ 对话框路径 |

> 本节不构成审计通过或冻结建议；AUD2-01 仍为 blocking，直到 CCB/ARB 对
> 单一 form/command 投影、S7 §4.1/§5.1 类型与 WP-03 definition 权威作出
> 记录并登记本提案 §3.2 冻结集。

---

*Proposed / Pending；2026-12-11（2026-12-11 审计响应修订：AUD2-01/02/03/
07/10/11/16）；未修改产品代码/契约/默认值，未 commit/push，未发布；Gate
不变。*
