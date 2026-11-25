# Feature Manifest v0 字段级契约（Proposed）

> 状态：**Proposed（2026-11-26）；未 ARB 签字；未冻结；无实现。**
> 关系：本文是 [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md) 的
> **附录 / 实现级字段契约**，不是替代 ADR，不是新 ADR，也不是冻结记录。ADR-G2-01 仍是
> 决策权威；本文只把 ADR 的 manifest 字段、版本锚点、迁移与握手落成可评审的
> 字段级契约。冲突时以 ADR-G2-01 与
> [`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md)
> 的 Gate 条件为准，本文必须修订而不是覆盖它们。
> 证据边界：只用公开、脱敏事实；不含私有源码、密钥、native 构建证据或客户数据。
> **G1 Gate 仍未通过（0/15）；G2 未冻结；本文件不构成实现、Spike 通过或发布证据。**
>
> 关联：`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md` C1/§4.1/§5 阶段 1、
> `G2-SPIKES-2026-11-24.md` S-G2-01、`ADR-G2-01-feature-manifest.md`、
> `ADR-G2-02-output-topology-selection.md`、`INTERFACE-FREEZE-MATRIX.md`、
> `CONTRACT-CHANGE-BOARD.md`、`TEAM-EXECUTION-PLAN-2026-11-25.md` §1/§6、
> `../../scripts/check-contract-freeze.mjs`、`contract-freeze.json`、
> `../operations/RELEASE-MANIFEST.md`。

---

## 0. 结论

1. **v0 是字段契约，不是实现。** 本文定义一份机器可读 manifest 的字段、类型、
   不变量、版本锚点、生成/校验边界、`paramsVersion` 迁移语义、运行时握手、失败语义、
   采用顺序与回滚；不写生成器、不改后端/前端、不迁移数据。
2. **单一事实源。** 每个 FeatureType 的 manifest 条目是参数 schema、表单、端口声明、
   结构键、能力/命令/AI 元数据与测试清单的唯一来源；其余产物只能**生成**或**由
   manifest 校验**，不得手写第二份事实。
3. **`paramsVersion` 有明确位置与语义。** 本文提议放在 `params.paramsVersion`
   （顶层整数）；缺失 = legacy 1；未知高版本 fail-closed；迁移按
   `(type, from → to)` 登记，默认不做批量改写。
4. **运行时握手。** 客户端与服务端必须交换 `interfaceVersion` 与 `manifestHash`；
   在 `enforce` 模式下不匹配时写路径 fail-closed，读路径只能在显式只读降级模式下继续，
   且必须可见；`shadow` 仅记录告警（兼容窗口）。不得静默继续或伪造版本。
5. **采用顺序固定**：manifest-first → 21/21 覆盖与门禁 → generator shadow →
   单特征 pilot → 新特征门禁。**enforce/冻结不在本文范围**；G1 未通过前不得
   enforce，也不得据此铺新特征。
6. **本文不改变 `@luban-cad/shared`。** 不新增 FeatureType、不改 RPC/`interfaceVersion`/
   包版本、不改 `opDsl` 行为、不改任何 schema 或产品代码。未来任何 shared 变更必须走
   [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)。
7. **状态诚实。** v0 的所有证据项为 **Not run**；S-G2-01 未运行；ARB 未签字。
   “Proposed”不等于“已批准”，更不等于“已冻结”或“可开工”。

---

## 1. 与 ADR-G2-01 的关系、取代与保留

### 1.1 关系

| 项 | 说明 |
|---|---|
| 文档类型 | ADR-G2-01 是**决策**（为什么用单一 Manifest、为什么有 `paramsVersion`）；本文是**附录/字段契约**（字段叫什么、什么类型、什么不变量、怎么生成/校验/失败）。 |
| 权威顺序 | ADR-G2-01 > 本文；`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md` 的冻结条件 > 本文。 |
| 评审用途 | 与 ADR-G2-01 一同提交 ARB；ARB 可接受、条件接受或退回。本文不单独生效。 |
| 冻结用途 | 本文不能作为 Frozen 证据；冻结需要 ARB 签字 + S-G2-01 证据 + G1 前置。 |
| 范围 | 只覆盖 21 个 FeatureType 的 **feature params** manifest。sketch params 的版本化在 v0 之外（见 §7.7）。 |

### 1.2 对 2026-11-24 设计陈述的取代（仅事实层，不改决策）

以下条目在 ADR-G2-01 或 G2 计划写作时是事实，但已被 2026-11-25 的 D2 工作改变。
本文以当前源码为准，并显式登记取代关系；这**不是**改变 ADR 的决策或冻结条件。

| # | 2026-11-24 陈述 | 当前事实（2026-11-26） | 证据 | 关系 |
|---|---|---|---|---|
| S1 | `LubanFeatureType` 21 类型，`opDsl.FEATURE_TYPES` 只有 20 项，缺 `draft` | `opDsl.FEATURE_TYPES` 已为 **21/21**（含 `draft`）；`opDsl.test.ts` 编译期穷举覆盖 | `luban-cad/packages/shared/src/opDsl.ts`；[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §2 | **取代事实**：ADR-G2-01 §1.1/B1、G2 计划 §3 B1 的“缺 draft”不再是当前缺口；`draft` 覆盖仍是 G2 出口条件。 |
| S2 | `opDsl.test.ts` 不在默认 typecheck include | `packages/shared/tsconfig.test.json` 已 include `src/opDsl.test.ts`；`shared test` 先 `tsc -p tsconfig.test.json` | 同上 | **取代事实**：ADR-G2-01 §1.3/§6 与 G2 计划 B2 中“opDsl.test 不在 typecheck”已关闭；shared 仍 `strict:false`。 |
| S3 | `paramsVersion` 字段位置“由实现决定”（ADR-G2-01 §2.3） | 本文提议固定为 `params.paramsVersion`（顶层整数） | 本文 §7 | **解决未决点（待 ARB）**：不是与 ADR 冲突；若 ARB 选择其它位置，本文该节需修订。 |
| S4 | formSchema 字段集合未决（ADR-G2-01 §8） | 本文给出 v0 最小字段集与 `kind` 枚举 | 本文 §5.4 | **解决未决点（待 ARB）**：v0 子集不是最终 FormRuntime API。 |
| S5 | manifest 存储形态未决（shared JSON vs 后端生成）（ADR-G2-01 §8） | 本文不裁决位置，只约束属性（单一来源、构建期可读、离线可校验、hash 可复现） | 本文 §4.1/§15 | **保留未决**。 |

### 1.3 继续有效的 ADR 决策（本文不弱化）

- 21 类型逐一有 manifest；新增类型必须先有条目。
- `paramVersion` 必填；`paramsSchema` 必须是该版本的 schema。
- 生成物不得手改；不得 manifest 与手写文件双写。
- 旧 params 缺版本按 legacy 1；未知高版本 fail-closed；不批量改写。
- 契约文件 strict；全等门；生成漂移门；运行时握手；双端同发布。
- 不实现 DAG/执行器；不实现 FormRuntime；不重写 evaluator；不新增 FeatureType。
- 未冻结前不得新增 FeatureType；已有类型不得继续增加手写注册点。

---

## 2. 当前事实基线（2026-11-26）

> 本节是**审计事实**，不是完成状态。修复任何一项必须同 PR 更新本节或对应证据文档。

| # | 事实 | 公开证据/位置 | 对 v0 的含义 |
|---|---|---|---|
| F1 | `LubanFeatureType` 共 21 项：`extrude/booleanAdd/booleanSubtract/fillet/chamfer/shell/revolve/loft/sweep/mirror/pattern/featurePattern/featureMirror/booleanBodies/hole/cPlane/faceExtrude/transform/splitPart/moveFace/draft` | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | manifest 必须 21/21；`type` 闭集。 |
| F2 | `opDsl.FEATURE_TYPES` 当前 21/21（含 `draft`） | `luban-cad/packages/shared/src/opDsl.ts`；P1-STATUS §2 | 相等门当前可过；仍不得手写新增。 |
| F3 | `LubanFeatureRpcInterface.interfaceVersion = "1.85.0"` | 同 F1 源文件 | 运行时握手的版本锚点之一。 |
| F4 | `@luban-cad/shared` 包版本仍为 `1.0.0` | `luban-cad/packages/shared/package.json` | 包版本与 interfaceVersion 未对齐；握手/发布前必须解决（§8.4）。 |
| F5 | `shared` 仍 `strict:false` | `luban-cad/packages/shared/tsconfig.json` | v0 的 strict 门未通过。 |
| F6 | `FeatureTreeEntry.params` 仍为 `unknown`；无 `paramsVersion` | `LubanFeatureRpcInterface.ts`；G2 计划 B4 | v0 需新增版本字段语义；读取面必须先兼容 legacy。 |
| F7 | `FeatureFormFieldKind` 仅 `number/json/boolean/edgeRefs/faceRefs/readonlyText`；`getFeatureFormModel` 在前端无消费 | `LubanFeatureRpcInterface.ts`；公开树检索 | formSchema v0 是目标契约，不是现状；pilot 前不得宣称表单已统一。 |
| F8 | 无机器可读 Feature Manifest / 生成器 / manifest hash | 公开树无对应文件 | v0 是设计稿；S-G2-01 Not run。 |
| F9 | 无运行时 manifest 握手；`contract-freeze.json` 只冻结 RPC 接口源文件 token 流 | `scripts/check-contract-freeze.mjs`、`contract-freeze.json` | 握手与 manifest hash 需独立实现；不能把现有冻结门当 manifest 门。 |
| F10 | 每 FeatureType 仍跨 9+ 手写注册点（shared union/params、后端 zod/registry、form、opDsl、ribbon、capabilities、Dialog、i18n/树/测试） | `G2-CONTRACT-FREEZE-PLAN-2026-11-24.md` B3；`08-ARCHITECTURE-EXTENSIBILITY.md` §4.3 | manifest 的目标是消除多事实源；v0 只定义边界。 |
| F11 | 单输出/线性 `orderKey`；无显式 inputs/outputs/DAG | G2 计划 B5；ADR-G2-02 | v0 只声明端口信封，不实现执行器。 |
| F12 | G1 Gate 0/15；G2 未冻结；ARB 未签字 | `G0-GATE-REPORT-2026-11-24.md`、`P1-STATUS-2026-11-25.md` | v0 不得 enforce/冻结/铺特征。 |

---

## 3. 术语与范围

| 术语 | 含义 |
|---|---|
| Manifest Set | 一组 manifest 条目 + 迁移表 + 版本锚点的机器可读集合。 |
| Manifest Entry | 单个 FeatureType 的字段声明（§5）。 |
| 生成物（Generated） | 由 manifest 确定性生成的文件/数据；带“禁止手改”头；构建可复现。 |
| 校验物（Validated） | 暂由手写维护、但必须与 manifest 全等的面；CI 比对；只能作为过渡。 |
| `manifestHash` | 对 canonical manifest 内容的 SHA-256；不是手填版本号。 |
| `paramVersion` | 单个 FeatureType 的 params schema 版本（整数）。 |
| legacy 1 | 历史上没有版本字段的 params 的缺省解释版本；不表示已迁移。 |
| 端口（port） | 特征输出的命名声明；v0 只声明，不执行 DAG。 |
| 结构键（structural key） | 编辑时不应被隐式改写的 params 键（目标 body、源特征、草图、面/边引用、boolean targets/tools 等）。 |

**v0 在范围**：21 个 FeatureType 的 feature params manifest 字段、版本、迁移、
生成/校验边界、握手、失败语义、采用顺序、回滚与证据计划。

**v0 不在范围**：生成器/后端/前端实现；DAG/执行器；FormRuntime；拓扑/选择契约；
typed tab；session/undo；sketch params 版本化；新 FeatureType；数据迁移；冻结签字。

---

## 4. Manifest Set 外形与版本锚点

### 4.1 集合外形（规范形态）

以下为**规范示意**，不是已提交文件、不是最终存储位置。最终位置由 ARB 决定（见 §15
D-M0-1），但无论位置如何必须满足：单一来源、构建期可读、离线可校验、hash 可复现。

```text
FeatureManifestSet {
  manifestSchemaVersion: "0",            // 本文契约 schema 的版本；字段级破坏性变更才 bump
  manifestVersion: string,               // 本集合内容的 SemVer，例如 "0.1.0"
  contractAnchor: {
    interfaceVersion: string,            // 必须等于 LubanFeatureRpcInterface.static interfaceVersion
    sharedPackageVersion: string,        // 必须等于 @luban-cad/shared package.json version（或显式映射，见 §8.4）
    paramsRegistryVersion?: string       // 可选：后端 params registry 的版本标签
  },
  entries: FeatureManifestEntry[21],     // 21 项，type 唯一，闭集
  migrations: FeatureParamMigration[]    // 可为空；每条 (type, from→to) 唯一
}
```

构建期另生成**构建信息**（可直接写入构建元数据/release manifest，不手写在 manifest 内）：

```text
FeatureManifestBuildInfo {
  manifestHash: "sha256:<64 lowercase hex>",
  hashNormalization: "feature-manifest-canonical-json/v1",
  generatedFrom: { package: "@luban-cad/shared", version: string, interfaceVersion: string }
}
```

### 4.2 Hash 规则

1. 输入为 `{ manifestSchemaVersion, manifestVersion, contractAnchor, entries, migrations }`。
2. 对 `entries` 按 `type` 升序、对 `migrations` 按 `(type, from, to)` 升序排序。
3. 对象键按字典序递归排序；无空白；UTF-8；数字使用 JSON 规范形式。
4. 不含时间戳、构建路径、主机名、作者、生成器版本等非契约内容。
5. `sha256:` 前缀 + 小写十六进制；同一输入必须同字节同 hash。
6. `manifestHash` 由生成器/构建计算并写入构建信息；**禁止手写或手改**。
7. 现有 `contract-freeze.json` 不冻结 manifest hash；扩展该工具或把 hash 写入 release
   manifest 是后续独立 PR（ADR-G2-01 §2.4 已说明），不在本任务。

### 4.3 版本层级（互不替代）

| 版本 | 作用 | 谁 bump | 与其它版本的关系 |
|---|---|---|---|
| `manifestSchemaVersion` | 本文契约的字段结构版本 | 字段级 breaking 变更 | 与 feature 版本无关 |
| `manifestVersion` | 一组 manifest 内容的 SemVer | 内容变更 | 进入构建信息/release manifest |
| `paramVersion` | 单类型 params schema 版本 | 该类型 params 结构/语义变更 | 每类型独立，见 §7 |
| `interfaceVersion` | Feature RPC 契约版本 | shared 契约变更 | 握手和双端发布锚点 |
| `sharedPackageVersion` | 包版本 | 发布 | 必须与 interfaceVersion 机制对齐（§8.4） |
| `schemaVersion`（iModel schema） | 持久 schema | schema 迁移 | 与 params 版本分域（ADR-G0-15） |

---

## 5. Manifest Entry 字段（v0 必填/可选）

> 所有字段名与 ADR-G2-01 §2.1 一致；本文只细化类型、必填性与不变量，不删除任何 ADR 字段。
> `required` 指该条目必须存在；嵌套对象内部的必填性在各小节给出。

| # | 字段 | 类型 | 必填 | 不变量（生成/校验必须拦截） |
|---|---|---|---|---|
| 1 | `type` | `LubanFeatureType` 字符串字面量 | 是 | 集合内唯一；恰好 21 项；不得出现联合类型外的值；新增类型必须先有条目。 |
| 2 | `paramVersion` | 整数 `>= 1` | 是 | 当前版本；`paramsSchema` 必须是该版本；每次 schema 变更必须 bump（§7.4）。 |
| 3 | `paramsSchema` | JSON Schema 2020-12 子集对象 | 是 | 顶层 `type:"object"`；`$id` 固定；离线可校验；新写闭合；`paramsVersion` 在 schema 中声明（§7.1）。 |
| 4 | `formSchema` | 对象 `{fields: FormField[]}` | 是 | `fields` 非空；每个字段映射到 `paramsSchema` 属性；结构键默认只读（§5.4）。 |
| 5 | `inputs` | `InputDecl[]` | 是 | 角色/来源/类型/必填/多重性固定；`source=param` 时必须有 `paramKey` 且存在于 schema；允许空数组但必须能解释“无上游”。 |
| 6 | `outputs` | `OutputDecl[]` | 是 | 至少 1 项；`portId` 唯一；单输出 legacy 特征必须声明 `main`；端口缺失/重复 fail-closed。 |
| 7 | `structuralKeys` | `StructuralKeyDecl[]` | 是 | 每个 `key` 必须解析到 params 属性；默认 `readOnlyOnEdit:true`；evaluator 不得读取未声明结构键。 |
| 8 | `evaluatorKey` | 字符串 | 是 | 稳定键（非路径/URL/命令）；后端 registry 必须存在；重命名属破坏性契约变更。 |
| 9 | `preview` | `"none" \| "shadow"` | 是 | `shadow` 表示预览与提交共享同一 `validateFeatureOp → plan` 路径；不得仅因 UI 有预览按钮就填 `shadow`。 |
| 10 | `risk` | `"safe" \| "destructive"` | 是 | `destructive` 必须配 HITL；不得用 `safe` 绕过预览→确认。 |
| 11 | `hitl` | `"none" \| "preview+confirm"` | 是 | `risk=destructive ⇒ hitl="preview+confirm"`；AI 路径同权。 |
| 12 | `toolSpec` | 对象 | 是 | `commandId` 唯一且稳定；`toolId` 如存在必须指向已注册工具，禁止第二套建模 API；ribbon/capability 由其生成。 |
| 13 | `aiSpec` | 对象 | 是 | `toolName` 唯一；params schema 复用 `paramsSchema`，不得另写 AI 专用 schema；`dslEligible` 必须由 DSL 往返测试证明。 |
| 14 | `capability` | 对象 `{key, featureFlag?}` | 是 | `key` 必须存在于能力注册表/账本；**manifest 不携带 full/partial/gated 状态**；状态仍以账本为准。 |
| 15 | `i18nKey` | 对象 `{label, description?}` | 是 | 键名遵守 `feature.<type>.*`；翻译文本不入 manifest；缺键必须失败而不是显示原始 key 冒充完成。 |
| 16 | `tests` | `TestDecl[]` | 是 | 非空；`id` 全局唯一；每个条目至少 1 个 L1 DSL 往返 + 1 个负例；**不存 pass/fail 状态**。 |

### 5.1 `paramsSchema` 子契约

1. 使用 JSON Schema 2020-12 的**离线子集**：`type`、`properties`、`required`、
   `additionalProperties`、`items`、`enum`、`const`、`minimum`/`maximum`、
   `minItems`/`maxItems`、`oneOf`/`anyOf`（有限深度）、`$ref`（仅本地 `#/...`）。
   **禁止**远程 `$ref`、自定义可执行 format、脚本或外部文件引用。
2. `$id` 必须为 `urn:lubancad:feature:<type>:params:v<paramVersion>`。
3. 顶层 `type:"object"`；`properties` 必须包含 `paramsVersion`（整数，见 §7.1）。
4. 新写入按 `additionalProperties:false` 校验；读取旧数据时允许“声明字段外的历史键”
   仅在**读取规范化**阶段剥离并记录诊断 `legacy-extra-keys`；不得静默改库、不得把
   剥离后的结果写回（除非用户显式编辑并经新 schema 校验）。
5. `required` 只列真正必填的参数；可选参数必须在 schema 中声明，不得靠 evaluator
   隐式默认（默认值应由 `formSchema.default` 或后端显式默认表达，并生成到 schema）。
6. 参数中的结构键（body 引用、源特征、草图、面/边、boolean targets/tools）必须用
   可判别的对象/数组形态表达，不得用 `unknown`/裸 JSON 字符串；本 v0 只要求可声明、
   可校验，不重定义 `TopologyRef`（见 ADR-G2-02）。
7. `targetBodyId`/`targetBodyIds` 属于 **FeatureOp 信封**，不是 manifest 条目的 params
   字段；manifest 用 `inputs` 的 `role:"target"` 表达其语义（§9）。

### 5.2 `InputDecl`

```text
InputDecl {
  role: "target" | "tool" | "profile" | "path" | "source" | "plane" | "sketch" | "body" | "port" | "ref";
  type: "body" | "sheet" | "curve" | "plane" | "point" | "edge" | "face" | "profile" | "feature" | "sketch";
  source: "feature" | "sketch" | "body" | "port" | "ref" | "param" | "none";
  paramKey?: string;          // source=param 时必填；点分路径，解析到 paramsSchema
  required: boolean;
  multiplicity: "one" | "many";
}
```

不变量：

- `source=param` ⇔ `paramKey` 存在且解析为 params 属性；`source!=param` 时不得携带
  `paramKey`（避免双源）。
- `role:"target"` 至少一个且 `type:"body"`；`role:"tool"`（含 boolean tool 语义）的
  具体约束由 `structuralKeys` 补充。
- `multiplicity:"many"` 必须对应 schema 的数组/集合，不得用单值冒充多值。
- `required:true` 的输入缺失必须在求值前 fail-closed，不得静默选中“唯一源”。

### 5.3 `OutputDecl`

```text
OutputDecl {
  portId: string;             // ^[a-z][A-Za-z0-9]{0,31}$
  kind: "body" | "sheet" | "curve" | "plane";
  cardinality: "one" | "many";
}
```

不变量：

- `portId` 在条目内唯一；`main` 保留给 legacy 单输出。
- 单输出 body 特征必须显式声明 `{portId:"main", kind:"body", cardinality:"one"}`；
  非 body 单输出（如 cPlane 的平面）按实际 `kind` 声明 `main`。目的是让旧行合成与
  manifest 声明一致；未声明 `main` 的新特征不得依赖“唯一输出”隐式寻址。
- 旧行没有 outputs 时，读取按 ADR-G2-02 §2.1 合成 `main`；**不重写旧行**。
- v0 只声明，不实现多输出执行器；split/mirror/pattern 的多端口能力受后续 ADR/Spike 约束。

### 5.4 `formSchema`（v0 子集）

```text
FormField {
  name: string;               // 必须是 paramsSchema.properties 的键
  kind: "number" | "integer" | "boolean" | "string" | "select" | "edgeRefs" | "faceRefs" | "readonlyText";
  labelKey: string;           // i18n key
  unit?: string;              // 仅 number/integer；例如 "mm" / "deg"
  default?: unknown;          // 必须通过 paramsSchema 校验
  enum?: Array<string | number>;
  min?: number;
  max?: number;
  group?: string;             // 表单分组（生成 UI 的唯一来源）
  visibleWhen?: { field: string; equals?: unknown; in?: unknown[] };
  readOnly?: boolean;         // 结构键在编辑时必须 true；创建时可为 false
  helpKey?: string;
}
formSchema = { fields: FormField[] }
```

不变量：

- `kind` 与 `paramsSchema` 类型必须相容（生成器校验；例如 `select` ⇔ `enum`）。
- `unit` 只允许登记过的单位；不得用字符串后缀冒充单位换算。
- `default` 必须通过该 `paramVersion` 的 schema；不得用 UI 猜测值。
- `visibleWhen` 只引用同条目字段；不得引用运行时全局状态。
- 条件字段的隐藏不等于参数删除；隐藏字段仍按 schema 校验（或显式声明
  `optionalWhenHidden`，该关键字 v0 不启用）。
- v0 不定义完整 widget/布局/校验消息；这些属于 FormRuntime 后续 ADR。

### 5.5 `StructuralKeyDecl`

```text
StructuralKeyDecl {
  key: string;                // params 内的点分路径，例如 "sketchId" / "edges" / "targetBodyIds"
  kind: "body" | "feature" | "sketch" | "topology" | "plane" | "booleanTarget" | "booleanTool" | "profile" | "path";
  readOnlyOnEdit: boolean;    // 默认 true
}
```

不变量：

- `key` 必须解析到 `paramsSchema` 的属性；不得声明不存在/不可达的键。
- `readOnlyOnEdit:false` 只允许在该特征有显式契约支持时出现（AIRR/ADR 登记）；否则
  编辑时 UI 必须只读，服务端必须拒绝结构键被静默改写。
- evaluator 不得读取未声明的结构键作为隐式输入；需要上游数据的特征必须在 `inputs`
  或 `structuralKeys` 中声明。
- 结构键的持久身份/拓扑语义不在 v0 重定义；引用 ADR-G2-02。

### 5.6 `toolSpec`

```text
ToolSpec {
  commandId: string;          // ^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$；全局唯一
  toolId?: string;            // 已注册工具 id；无独立工具时省略
  ribbonGroup: string;        // 现有 ribbon 分组键；不得新造分组
  iconKey?: string;
}
```

不变量：

- `commandId` 是命令/能力/AI/键位的单一注册键；ribbon、 palette、keymap、
  capability、AI 目录都必须从它派生，不得各自手写。
- `toolId` 如存在必须指向 `packages/viewer`/`apps/web` 已注册工具；**禁止新建第二套
  建模 API**。AI agent 复用同一 `toolId`。
- `ribbonGroup` 必须来自现有分组词表；新增分组需要 UI 契约变更，不在 v0。

### 5.7 `aiSpec`

```text
AiSpec {
  toolName: string;           // 稳定 MCP/agent 工具名；全局唯一
  descriptionKey: string;     // i18n/描述 key
  dslEligible: boolean;       // 仅当 opDsl 往返 + 参数校验通过时为 true
  exampleOps?: string[];      // 可解析的 DSL 文本；必须通过 manifest validator
}
```

不变量：

- AI 工具参数 schema **就是** `paramsSchema`；不得另维护 AI 专用 schema/字段表。
- `dslEligible:false` 的特性不得出现在 AI 的 DSL 生成目录中（只能作为 UI/人工操作）。
- `risk`/`hitl` 自动派生到 AI 工具元数据；`destructive` 必须 HITL，AI 不得绕过。
- `exampleOps` 是契约测试输入，不是产品数据；必须可离线解析、校验、往返。

### 5.8 `capability`

```text
CapabilityDecl {
  key: string;                // 能力注册表键，例如 "feature.extrude"
  featureFlag?: string;       // 可选运行时开关；缺省=无独立开关
}
```

不变量：

- `key` 必须存在于能力注册表/账本；manifest **不写** `full/partial/gated/blocked-*`，
  状态由能力账本/registry 维护。不得用 manifest 声称能力已 full。
- `featureFlag` 只表示“该特征是否暴露”的运行时开关；不替代许可/安全门。

### 5.9 `i18nKey`

```text
I18nKeyDecl {
  label: string;              // feature.<type>.label
  description?: string;       // feature.<type>.description
}
```

不变量：

- 键名稳定；翻译资源可以是 zh/en 等外部文件，但键集合由 manifest 生成/校验。
- 缺失翻译必须显式失败/回退到明确标识，不得用英文原文冒充已完成本地化。
- 图标/分组元数据由 `toolSpec` 派生；如需额外键，必须作为新字段走 ARB，不得塞进
  i18n 文本。

### 5.10 `tests`

```text
TestDecl {
  id: string;                 // 全局唯一，例如 "feature.extrude.dsl-roundtrip"
  level: "L1" | "L2" | "L3" | "L4";
  kind: "unit" | "contract" | "dsl" | "standaloneDb" | "e2e" | "negative";
  required: boolean;
}
```

不变量：

- 每个条目至少 1 个 `kind:"dsl"` 的 L1 往返测试和 1 个 `kind:"negative"` 测试。
- `id`/`level`/`kind` 是契约；**不存 pass/fail/日期/commit**。证据状态记录在状态文档/
  能力账本/CI 报告，避免把“计划测试”写成“已通过”。
- 删除/跳过测试以换取 manifest 全绿，属于 P1-09 状态造假。

### 5.11 `FeatureParamMigration`（集合级，非条目字段）

```text
FeatureParamMigration {
  type: LubanFeatureType;
  from: integer;              // >= 1
  to: integer;                // v0 要求 to = from + 1
  key: string;                // 迁移函数/钩子的稳定键；不是文件路径或命令
  reversible: boolean;
  fixtureId: string;          // 旧数据 fixture 标识（公开仓只记录脱敏 ID/hash）
}
```

不变量：

- 对每个 `paramVersion > 1` 的类型，从 1 到当前版本的迁移链必须连续、无缺口；
  identity 迁移也显式登记（禁止“没改就不用登记”的隐式路径）。
- `key` 在运行时解析到已注册迁移实现；缺失实现 = 该版本不可迁移，写路径 fail-closed。
- `reversible:false` 的迁移不得用于自动写回；只允许只读解释并要求显式人工/作业迁移。
- 迁移不得改写历史 changeset、不得删除旧字段/旧行；不批量改写是默认。

---

## 6. 单一来源：生成/校验边界

### 6.1 边界矩阵

| 契约面 | 当前事实源 | manifest v0 角色 | 生成 / 校验 | 过渡门 | 禁止 |
|---|---|---|---|---|---|
| Manifest Set | 无 | **唯一事实源** | 人工评审的版本化输入 | schema 校验 + hash 可复现 | 生成器回写/静默格式化 manifest |
| `LubanFeatureType` / `FeatureParams` 联合 | shared 手写 | 由 `type` + `paramsSchema` 生成 TS 类型 | 后续生成；v0 先校验全等 | 编译期穷举 + 21/21 | 生成后手改；manifest 与 union 双写 |
| 后端 zod / `FeatureTypeRegistry` | 私有后端手写 | 由 `paramsSchema` 生成/校验 | 后续生成或构建期校验 | 契约测试 + 21/21 | 第二份手写 schema；未知键静默放行 |
| `opDsl.FEATURE_TYPES` | shared 手写（当前 21/21） | 由 `type` 集合生成 | 后续生成；v0 校验全等 | `Record<LubanFeatureType,true>` + 往返 21/21 | 手写新增/漏项 |
| `OP_KINDS` | shared 手写 12 分支 | **不在 manifest**（不是 feature 维度） | 保持显式 | 契约冻结门 | 用 manifest 生成 op 种类（v0 不做） |
| `FeatureFormModel` / 表单 | shared + UI 手写 | `formSchema` 生成 | 后续生成；v0 校验一致 | pilot 前只做一个特征 | 手写字段表与 formSchema 双源 |
| ribbon / capability / command / keymap | web 手写 | `toolSpec` + `capability` 生成 | 后续生成 | 集合全等 | 一处注册多处手写 |
| AI tool spec / MCP 目录 | 手写/暂无 | `aiSpec` + `paramsSchema` 生成 | pilot 时生成；不得另写 | pilot 对拍 | 第二套 AI schema/工具 API |
| i18n 键 | web 手写 | `i18nKey` 生成键集合 | 键生成；翻译人工 | 缺键/多余键检测 | 用原文冒充已翻译 |
| 测试清单/ID | 手写/分散 | `tests` 生成 ID/骨架 | ID 生成；断言人工 | 覆盖率检查 | 删测/跳过换绿 |
| `contract-freeze.json` | 手工维护（工具校验） | **不合并**；manifest hash 独立 | 保持 | `check-contract-freeze.mjs` | 用 `--update` 掩盖未配对变更 |
| release manifest | 发布脚本 | 记录 `interfaceVersion` + `manifestHash` | 发布门校验 | `check-release-hygiene`/发布门 | 把模板/占位值当发布证据 |

### 6.2 规则

1. **一个语义只有一个来源。** 同一字段/枚举/键/测试 ID 不得既在 manifest 又手写在产品
   文件；过渡期允许“校验物”，但必须登记退出条件，不能让 CI 比对成为长期第二事实源。
2. **生成物禁止手改。** 生成文件必须带机器可读头（如
   `/* GENERATED from feature-manifest — DO NOT EDIT */`）；修复只能改 manifest/生成器。
3. **生成确定性。** 生成器不得访问网络、不得读时钟/环境路径；同输入同字节同 hash。
4. **生成漂移门。** CI 重新生成到临时目录并 diff；非零 diff 阻断合并。`--update` 式的
   人工刷新只允许用于有意变更，且必须在同 PR 记录版本 bump/评审。
5. **全等门。** 在生成器落地前，CI 必须校验 `type` 集合 = `LubanFeatureType` =
   `opDsl.FEATURE_TYPES` = form/capability/AI 目录的键集合（按各面可达范围）。
6. **覆盖门。** manifest 少于 21 条、重复 `type`、空 schema、占位 schema、缺失 `inputs/
   outputs/structuralKeys/tests` 任何一项，生成直接失败；不得“先跑起来再补”。
7. **手写注册点冻结。** v0 批准后，已有类型不得新增手写注册点；新增点必须由 manifest
   生成。发现新增点即阻断（G2 出口条件）。
8. **能力状态不入 manifest。** 能力账本/registry 是状态事实源；manifest 只声明键和开关。

---

## 7. `paramsVersion` 语义与迁移

### 7.1 位置与持久化（本文提议）

- **命名区分**：manifest 条目字段名是 `paramVersion`（ADR-G2-01 §2.1）；持久化 params
  内的字段名是 `paramsVersion`（ADR-G2-01 §2.3 与任务口径）。两者描述同一语义
  （该 FeatureType 当前 params 版本），不是两个独立版本；本文不把两者互相替代。
- **位置**：`params.paramsVersion`，顶层整数字段。理由：与 params 同体持久化、旧代码
  可忽略、无需改 `FeatureTreeEntry` 形状、DSL payload 可透传（结构层）。
- **新写**：`insertFeature` 与 `updateParams` 把当前类型的 `paramVersion` 值写入
  `params.paramsVersion`。
- **旧数据**：缺失视为 **legacy 1**；读取路径报告 `legacy/absent`，不得假装已迁移。
- **必须经受解析/持久化往返**：后端若使用非严格对象/`passthrough`/显式 schema 字段，
  必须保证 `paramsVersion` 不被剥离；契约测试读取→校验→写回→再读必须保留。
- **不进 `FeatureOp` 顶层**：`FeatureOp` 的 12 个 kind 形状不变；版本在 params 内。
- **不进 `FeatureTreeEntry` 顶层**：`FeatureTreeEntry.params` 继续保持 `unknown` 的
  TypeScript 形态；读取值内含版本字段。

### 7.2 读取语义

| 输入 | 结果 | 诊断/错误 |
|---|---|---|
| 无 `paramsVersion` | 按 legacy 1 解释，使用 v1 schema | `legacy/absent`（可读，不写回） |
| `paramsVersion = N`，`N <= current` | 按 N schema 校验；如需展示/编辑，内存迁移到当前版本 | `legacy/vN`（可读） |
| `paramsVersion = current` | 按当前 schema 校验 | 正常 |
| `paramsVersion > current` | **拒绝** | `params-version-unsupported`（稳定错误，不猜测） |
| `0`、负数、非整数、字符串、`null` | **拒绝** | `params-version-invalid` |
| 旧字段超出 schema | 读取规范化阶段剥离并诊断；不写回 | `legacy-extra-keys` |

### 7.3 写入语义

1. `insertFeature`：必须写当前版本；params 必须通过当前 schema。
2. `updateParams`：payload 必须携带当前版本，或携带**已知旧版本 + 完整迁移链**；
   服务端在内存迁移、校验成功后**持久化当前版本**；无迁移链则拒绝。不得把旧版本
   原样写入新行。
3. `deleteFeature`/`setFeatureSuppressed`/`reorderFeature` 不重写 params，不改变版本。
4. `targetBodyId`/`targetBodyIds` 是 op 信封，不进入 params 版本语义。
5. 任何“读旧写新”只能发生在显式用户/Agent 编辑路径；禁止后台批量回填、启动迁移、
   定时重写。迁移 CLI 默认 dry-run，不在 v0 实现。

### 7.4 版本 bump 规则

以下任一变化必须 bump `paramVersion`，并登记 `(type, from→to)` 迁移：

- 新增/删除字段（含可选字段）；
- 改名、改类型、改单位、改默认值、改枚举集合、改条件语义；
- 改字段含义/求值语义（即使 JSON 形状不变）；
- 改结构键集合/只读性。

**不 bump**：仅 manifest 文档/描述/i18n 文本/测试 ID 变化（这些 bump
`manifestVersion`，不改 `paramVersion`）。任何“为了不 bump 而在旧版本上偷偷改 schema”
均属契约违规。

### 7.5 迁移协议（dry-run / verify / rollback）

| 阶段 | 行为 | 证据 |
|---|---|---|
| dry-run | 只读扫描：统计旧版本行、可迁移/不可迁移、未知版本；不写库、不建行、不改 changeset | 计数报告 + 旧 fixture hash |
| verify | 对旧 fixture 执行内存迁移→当前 schema 校验；对代表样本重新求值（L2/L3）；新写样本双读 | L1 单测 + L2 StandaloneDb/旧库；失败即停止 |
| commit（未来作业） | 默认关闭；显式人工/运维触发；事务/副本；保留原始字节 | 迁移日志、回滚点、审计（未来） |
| rollback | 不提交/丢弃副本；或切回只读解释；不得删除历史、不得“反向迁移”覆盖旧行 | 回滚演练记录；旧库仍可读 |

- 旧 fixture 至少覆盖：无版本（legacy 1）、当前版本、未知高版本（负例）、
  旧字段被剥离的诊断（若适用）。G2 计划的 `F-LEGACY-PARAMS` 是基线。
- 迁移实现的所有权（shared 纯函数 vs 私有后端）是 §15 D-M0-7 的未决项；manifest
  只引用稳定 `key`，不泄露私有路径。

### 7.6 与其它版本的关系

- `paramVersion` 按类型独立；不要求 21 个类型同版本。
- 一个类型的 `paramsSchema` 只能对应一个 `paramVersion`；同一版本不得有两份 schema。
- 迁移不替代 iModel schema 迁移/native 迁移（ADR-G0-15 三域分开）。
- 运行时不因 manifest 版本变化自动改 params；版本/握手不匹配时按 §8/§10 处理。

### 7.7 sketch params（v0 明确不做）

ADR-G2-01 §2.3 的目标包含“特征/草图 params”。v0 只覆盖 21 个 FeatureType 的 feature
params；草图参数版本化需要单独的 sketch manifest/契约条目与迁移设计，**不在 v0 内**。
不得用本文件宣称草图 params 已版本化。

---

## 8. 运行时握手

### 8.1 三个锚点

1. `interfaceVersion`：`LubanFeatureRpcInterface.static interfaceVersion`（当前 `1.85.0`）。
2. `manifestHash`：§4.2 的 canonical manifest hash。
3. `sharedPackageVersion`：`@luban-cad/shared` 包版本（当前 `1.0.0`，与
   `interfaceVersion` 尚未对齐）。

三者必须一起进入构建信息/发布清单；任何一项缺失都不能宣称配对发布。

### 8.2 握手协议（设计）

1. **构建期**：shared → backend → web 同批构建；web 与 MS 的构建信息记录同一
   `interfaceVersion` + `manifestHash`；生成器输出可复现。
2. **连接/元数据**：客户端在连接/RPC metadata 中携带
   `{interfaceVersion, manifestHash}`；服务端返回自己的值。
3. **匹配**：正常继续。
4. **不匹配**：
   - `enforce`：写路径（FeatureOp、save、push）**fail-closed**，返回稳定错误
     `contract-handshake-mismatch`；读路径只能在显式只读模式（`FEATURE_CONTRACT_HANDSHAKE_MODE=enforce`
     下的运维只读窗口）继续，并在 UI/日志显示版本不匹配横幅；不得静默重试/降级为旧 schema。
   - `shadow`：记录不匹配并告警，不阻断读写（兼容窗口）；不得自动迁移/自动改写
     params 来“修复”不匹配；运维可主动切只读窗口。
   - `off`：不执行握手校验；只能用于旧路径回滚，不得作为长期运行模式。
5. **旧客户端无 hash**：在 `off/shadow` 模式下记录 `legacy-client/no-manifest-hash`；
   在 `enforce` 模式下按“不匹配”处理（写拒绝/只读），除非发布列车证明两端同源。
   配对发布是默认路径，不承诺长期混合版本兼容。
6. **服务端不可用/超时**：写路径 fail-closed；读路径按既有只读策略；不得缓存“通过”
   来绕过下一次校验。

### 8.3 失败的可观测性

- 日志/错误包含：`interfaceVersion`、期望/实际 `manifestHash` 前缀、组件（web/MS）、
  请求 id；**不含 token/密钥/PII**。
- 指标：握手成功/不匹配计数、只读降级计数；不记录完整 params。
- 告警：发布后握手不匹配为 stop-ship；不得用“本地可过”替代配对验证。

### 8.4 包版本对齐（当前缺口）

当前 `@luban-cad/shared` 包版本 `1.0.0` 与 `interfaceVersion 1.85.0` 不一致。v0 要求
在 enforce 前建立**机器可检查**的对齐机制，例如：

- 方案 A：包版本与 interfaceVersion 同步 SemVer（发布时 bump）；
- 方案 B：`package.json` 增加显式 `lubancadContractVersion` 字段，由生成器写入并校验；
- 方案 C：由构建信息/release manifest 记录映射，CI 校验二者来自同一源码提交。

方案选择是 §15 D-M0-3；在解决前，握手只能用 `interfaceVersion + manifestHash`，
**不得宣称包版本已对齐**。

### 8.5 与 release manifest 的关系

- release manifest 必须记录：`contractVersion`（= interfaceVersion）、`manifestHash`、
  `sharedPackageVersion`、源码 commit、产物 digest。
- 现有 [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md) 是可扩展模板；
  在字段/校验脚本落地前，不得把模板当发布证据。
- `check-contract-freeze.mjs` 继续冻结 RPC 源文件 hash；manifest hash 是**另一个**
  产物，不能混用或互替。

---

## 9. 与现有 FeatureOp / params / opDsl 的映射

### 9.1 保持不变（v0 不改）

| 元素 | 现状 | v0 立场 |
|---|---|---|
| `FeatureOp` 12 个 kind | shared 判别联合 | 形状不变；不新增 op；不把 params 版本塞进 op 顶层。 |
| `insertFeature`/`updateParams` 的 params | `FeatureParams` 联合/对象 | 仍由 op 承载；manifest 只声明 `(kind, featureType)` 对应的 schema。 |
| `targetBodyId`/`targetBodyIds` | op 信封 | 不进入 manifest params；由 `inputs.role:"target"` 表达语义。 |
| `FeatureTreeEntry` | `{id,featureType,orderKey,suppressed,status,params:unknown,name?}` | 形状不变；`params` 内新增 `paramsVersion`；不新增顶层版本字段。 |
| `FeaturePreviewGeometryDto`/`PreviewResult` | 已有预览 DTO | 形状不变；manifest `preview` 只声明能力，不替代预览管道。 |
| `FeatureFormModel`/`getFeatureFormModel` | 旧表单面 | 保留；formSchema 是目标；pilot 前不改前端消费。 |
| `opDsl` 语法（`op <kind> ...`） | v1 行格式 | 不变；不新增语法；21/21 由相等门保障。 |
| 后端 evaluator/registry | 私有实现 | 不重写；manifest 只提供元数据/schema；evaluatorKey 映射既有注册键。 |
| 现有 toolId/命令 | viewer/web 注册 | 复用；禁止第二套建模 API；manifest 生成目录是后续步骤。 |

### 9.2 后续生成/校验（v0 只定义，不实现）

| 元素 | 目标 | 过渡 |
|---|---|---|
| `LubanFeatureType`/`FeatureParams` TS | 由 manifest 生成 | 先全等校验；生成后手写 union 删除（单独 PR） |
| 后端 zod/registry | 由 manifest 生成或构建期校验 | 先契约测试；未知键/未知版本 fail-closed |
| `opDsl.FEATURE_TYPES` | 由 manifest 生成 | 当前 21/21 + 编译期穷举；生成后删除手写数组 |
| formSchema → `FeatureFormField[]` | 生成适配器 | pilot 只接一个特征；旧 UI 回退 |
| ribbon/capability/command/keymap | 由 `toolSpec` 生成 | 先集合全等；再替换手写面 |
| AI tool spec/MCP 目录 | 由 `aiSpec` 生成 | P2 原型用现有 FeatureOp；manifest 落地后替换手写目录 |
| i18n keys/tests IDs | 生成键/骨架 | 先校验缺/多键；不伪造翻译/测试 |

### 9.3 与 opDsl 的边界

- `opDsl` 结构层（kind/featureType 白名单、payload 形态、未知键剥离）**不**做 params
  深层校验；manifest 生成的 validator 作为注入校验器接到 `dslToOps({validate})`。
- 21/21 是当前事实（F2），不是 v0 的完成证据；v0 要求新增类型时 manifest 先生成
  `FEATURE_TYPES`，CI 禁止手写新增。
- DSL 文本不新增 `paramsVersion` 语法：版本在 params JSON 内自然往返；旧 20 类型文本
  逐字稳定；`draft` 已可解析。
- 深度校验错误码/行号保持现有 `OpDslParseError` 语义；manifest 校验器返回稳定错误，
  不得把未知参数静默删除后“成功”。

### 9.4 本任务对 shared 的立场

**不改** `@luban-cad/shared` 的任何源码/版本/导出面。本文是设计输入；任何 shared
变更（包括为 `paramsVersion` 加类型、生成 union、改 strict）必须：

1. 先经 [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) 的 P1 评审；
2. bump `interfaceVersion`（必要时 major/minor）；
3. 更新 `contract-freeze.json` 与 `INTERFACE-FREEZE-MATRIX.md`；
4. shared → backend → web 同批发布；
5. 附旧 fixture/回滚证据。

---

## 10. 失败语义

稳定错误码（实现时可映射为 RPC 错误/构建错误，但语义不得变）：

| 错误码 | 触发 | 面 | 行为 | 禁止 |
|---|---|---|---|---|
| `manifest-missing` | 构建/启动找不到 manifest | 构建/MS/web | 构建失败或启动 fail-closed | 用空 manifest/旧手写面假装通过 |
| `manifest-invalid` | schema 校验失败、未知字段、重复 type | 构建 | 失败并指出字段 | 忽略未知字段 |
| `manifest-incomplete` | 少于 21 项/缺必填字段/空 schema/占位 schema | 构建 | 失败；manifest 功能不可启用 | “先覆盖部分类型” |
| `manifest-hash-mismatch` | 两端 hash 不同 | 握手 | 写 fail-closed；读只读+可见告警 | 静默继续/自动迁移 |
| `interface-version-mismatch` | RPC 版本不同 | 握手 | 同上 | 重试伪装 |
| `package-version-mismatch` | 包版本机制未对齐 | 构建/发布 | 发布门失败（机制落地后） | 只写文档不看版本 |
| `params-version-unsupported` | 版本 > 当前支持 | 读取/写入 | 拒绝该行/该写；row-level 可诊断 | 按当前 schema 猜测 |
| `params-version-invalid` | 0/负/非整数/非数字 | 读取/写入 | 拒绝 | 默认成 1 |
| `feature-type-unregistered` | 行内类型无 manifest/未知 | 读取/写入 | 读取为 opaque unsupported 行（只读）；写入拒绝 | 丢弃行/静默跳过 |
| `migration-missing` | 旧版本无迁移链 | 写入/作业 | 拒绝写/迁移；保留旧行 | 原样写入新版本 |
| `migration-verify-failed` | 迁移后 schema/对拍失败 | 作业 | 停止/回滚副本 | 部分提交 |
| `generated-drift` | 生成物与 manifest 不一致 | CI | 阻断合并 | `--update` 掩盖 |
| `capability-key-unknown` | capability key 不在注册表 | 构建 | 失败 | 生成假能力项 |
| `i18n-key-missing` | 键集合不一致 | 构建/UI | 失败或显式缺失态 | 显示 key 冒充完成 |
| `test-coverage-missing` | 缺必需测试 | CI | 阻断 | 删除/skip 测试 |
| `dsl-ineligible` | `dslEligible:true` 但往返失败 | CI | 阻断/降级为 false | AI 生成未验证类型 |
| `hitl-required` | destructive 但未配 HITL | 构建/运行 | 构建失败；运行拒绝写 | 自动确认 |

共性：

- 不静默回退、不假成功、不 no-op、不批量改写、不删除历史。
- 错误包含最小上下文（type/featureId/paramVersion/端口/键），不含 token/密钥/PII。
- 任何“读取时把未知版本当 legacy 1”都是禁止的；legacy 1 只用于**缺字段**，不用于
  未知高版本。

---

## 11. 采用顺序（manifest-first，不铺功能）

> 顺序来自 ADR-G2-01 §2.5 与 G2 计划阶段 1；本文补充分阶段退出条件。
> **本任务只完成阶段 0；以下阶段均未开始。**

| 阶段 | 内容 | 退出条件 | 回滚 |
|---|---|---|---|
| 0（本次） | 字段契约 + 变更板 + 状态记录 | 文档可评审；无 shared/产品代码变更；链接/门禁绿 | 删除文档即可；无运行时影响 |
| 1 Manifest v0 | 21 条 manifest 语义 + schema 校验 + dry-run | 21/21 schema 有效；hash 可复现；无行为变化 | `FEATURE_MANIFEST_MODE=off` |
| 2 覆盖与门禁 | `type`/`opDsl`/form/capability/AI 集合全等；strict 编译；`draft` 可解析 | S-G2-01 通过；生成 diff 0 | 保留手写面；关闭生成门 |
| 3 Generator shadow | 生成到临时目录并与手写面 diff；不消费 | diff 可解释；旧类型零回归 | 删除生成物/off |
| 4 单特征 pilot | 一个特征（候选 `extrude` blind，备选 `hole`）由 manifest 驱动 form/DSL/AI spec，对拍旧 UI | 旧 UI 零回归；真栈/冷重开通过；HITL/预览一致 | 切换回手写表单/目录 |
| 5 新特征门禁 | 新类型必须先有条目 + evaluator（+可选 UI）；≤3 注册点 | 新增一个假类型只改 manifest+evaluator；CI 阻断手写点 | 关闭门禁；不新增类型 |
| 6 Enforce/冻结 | 生成物成为唯一来源；握手 enforce；ARB 签字 | G1 前置 + S-G2-01 + ARB；G2 冻结记录 | 各开关回 shadow/off；不删旧源 |

前置关系：任何阶段都不得绕过 G1；G1 未通过时只能 shadow/off，不能 enforce；阶段 5
的门禁只在 manifest 获批准后生效，**不是现在新增 FeatureType 的许可**。

---

## 12. 回滚

### 12.1 开关（建议名；实施时登记到配置清单）

| 开关 | 取值 | 默认（v0 设计） | 作用 |
|---|---|---|---|
| `FEATURE_MANIFEST_MODE` | `off/shadow/enforce` | `off` | off=旧手写面；shadow=生成但不消费；enforce=生成物为源 |
| `FEATURE_PARAMS_VERSION_MODE` | `off/shadow/enforce` | `off` | off=按旧行为读无版本；enforce=拒绝未知版本 |
| `FEATURE_CONTRACT_HANDSHAKE_MODE` | `off/shadow/enforce` | `off` | off=不校验；shadow=记录不匹配；enforce=写 fail-closed |
| `FEATURE_MANIFEST_GENERATION` | `off/shadow/enforce` | `off` | 生成器输出/消费模式（可与 MANIFEST_MODE 合并，实施时定） |

开关名称是设计建议；实现必须按配置登记流程落盘，不得用隐式环境变量绕过审计。

### 12.2 回滚步骤

1. 把相关开关切到 `off` 或 `shadow`；停止消费生成物/握手强制。
2. **保留** manifest、生成物、`paramsVersion` 字段和旧手写面；不删除、不批量回填。
3. 旧代码必须忽略自己不认识但合法的 `paramsVersion` 字段（JSON 非严格），但**不得**把
   未知高版本按 legacy 1 解释；回滚后未知高版本行必须保持明确的 `params-version-unsupported`
   只读/错误状态，直到兼容代码恢复。不得静默改写成低版本。
4. 按 shared → backend → web 重建对应产物；旧库 fixture 双读通过后关闭事件。
5. 记录回滚原因/影响/后续动作到状态文档；不修改已提交 changeset。

### 12.3 触发条件

- 21/21 覆盖失败、manifest schema 无效、hash 不可复现；
- 生成物漂移/手改后无法再生成；
- strict 编译失败或 `opDsl.test.ts` 退出 typecheck；
- 旧 params/旧 DSL/旧文档 fixture 任一回归；
- 未知版本/未知类型被静默接受；
- 握手误报导致配对发布无法工作，或旧客户端被静默放行；
- destructive 特征缺 HITL；AI spec 与 risk/hitl 不一致；
- 为通过门禁删除/跳过测试或伪造 manifest 条目。

任一触发：停止推进、切回上一 shadow/off、登记缺口；不得宣称冻结/通过。

---

## 13. 验收证据计划（L1/L2/L3）

> 当前全部为 **Not run**。不得用设计文档、临时 harness、私有 canary 或“本地可过”
> 替代；通过后才可改状态。映射到 G2 计划的 E-G2-01/02/09/10/11。

| ID | 证据 | 等级 | 当前 | 映射 |
|---|---|---|---|---|
| M0-E1 | manifest schema 校验 21/21；无重复/占位；hash 可复现 | L1 | **Not run** | E-G2-01 |
| M0-E2 | `LubanFeatureType` = manifest = `opDsl.FEATURE_TYPES` = form/capability/AI 键集合；strict 编译；`draft` 往返 | L1 | **Not run** | E-G2-01/E-G2-09 |
| M0-E3 | 生成器 dry-run diff 0；新增假类型只改 manifest + evaluator（≤3 点）；改回无残留 | L1 | **Not run** | E-G2-01/E-G2-02 |
| M0-E4 | `paramsVersion`：缺失=legacy 1；未知高版本拒绝；迁移 dry-run/verify；旧 fixture 双读 | L1 | **Not run** | E-G2-11 |
| M0-E5 | StandaloneDb：旧 params fixture 读取；新写带版本；冷重开；未知版本 fail-closed | L2 | **Not run** | E-G2-10/E-G2-11 |
| M0-E6 | 真栈单特征 pilot：创建/编辑/undo/push/冷重开；预览/HITL 与旧 UI 一致 | L3 | **Not run** | E-G2-02 |
| M0-E7 | 握手：同源配对正常；hash/version 不匹配写拒绝；只读降级可见且不静默 | L3 | **Not run** | E-G2-09/E-G2-10 |
| M0-E8 | 负例：manifest 缺失/无效/不完整、未知类型/版本、drift、HITL 缺失 | L1–L4 | **Not run** | E-G2-11 |
| M0-E9 | 回滚：开关回 off/shadow；旧数据仍可读；无批量改写/无历史删除 | L2+L3 | **Not run** | E-G2-10 |
| M0-E10 | release manifest 记录 interfaceVersion/manifestHash/包版本；发布门校验 | L1 | **Not run** | E-G2-09 |

### 13.1 v0 评审就绪判据（不是冻结判据）

- [ ] 16 个条目字段、集合外形、迁移表、握手与失败语义可逐项评审。
- [ ] 与 ADR-G2-01 的取代/保留关系已列明（§1）。
- [ ] 所有未决点有显式 ARB 决策项（§15），不藏在正文。
- [ ] 回滚/失败/证据计划可执行；没有“已通过/已冻结”表述。
- [ ] 不声称 shared 已改、FeatureType 已加、G1/G2 已过。

### 13.2 冻结判据（本文不满足，仅引用）

冻结仍按 G2 计划 §1.1/§8.1：单一来源、版本锚点、兼容语义、双读、失败语义、证据、
回滚、Owner/ARB；至少 L1 + L2 或 L3；S-G2-01 PASS；G1 前置；ARB 签字。**本文不提供
其中任何一项的通过证据。**

---

## 14. 非目标（明确不做）

1. 不写生成器、不生成任何产品文件、不改 shared/后端/前端。
2. 不实现 DAG/图执行器、多输出执行、FeatureRow 持久布局。
3. 不实现 FormRuntime/widget/表单 UI 替换。
4. 不实现拓扑/选择契约（ADR-G2-02）、typed tab、session/undo。
5. 不新增 FeatureType、草图工具或 UI 功能波次。
6. 不做 sketch params 版本化。
7. 不做 params 批量迁移/回填；不删除旧字段/旧行。
8. 不实现运行时握手的代码；不扩展 `contract-freeze.json`；不发布。
9. 不冻结 G2、不签字、不通过 Gate、不宣称生产可用/Onshape 全量。
10. 不用 manifest 的“声明”冒充执行器/端口/表单/能力已完成。

---

## 15. 待 ARB 决策

| ID | 决策 | 选项 | 本文建议 | 失败判据 |
|---|---|---|---|---|
| D-M0-1 | manifest 存储位置 | shared JSON / 后端生成产物 / 构建期合并 | 机器可读 JSON + 生成器；位置由实现评审定，但必须满足 §4.1 属性 | 出现第二事实源；离线不能校验 |
| D-M0-2 | `paramsVersion` 位置 | params 顶层 / FeatureTreeEntry 顶层 / 文档级注册表 | **params 顶层整数**（本文 §7） | 解析/持久化丢字段；旧行不可读 |
| D-M0-3 | 包版本与 interfaceVersion 对齐 | 同步 SemVer / 显式契约版本字段 / release 映射校验 | 显式机器可检查机制（§8.4） | 只靠文档/人工记忆 |
| D-M0-4 | formSchema v0 字段集 | 最小子集 / 完整 FormRuntime / 沿用旧 6 kind | 本文 §5.4 最小子集 | 为表单先造完整 UI 框架 |
| D-M0-5 | sketch params 版本化 | v0 一起 / 延后 / 独立 ADR | **延后**（§7.7） | 用 v0 宣称草图已版本化 |
| D-M0-6 | 握手严格度/旧客户端 | 立即 enforce / 发布窗口 shadow / 永久兼容 | 发布配对 + 先 shadow 后 enforce；enforce 前必须证明配对 | 旧客户端被静默放行或误杀无回滚 |
| D-M0-7 | 迁移实现所有权 | shared 纯函数 / 私有后端 / 双端各一份 | 单一实现 + manifest 引用 `key`；不双写 | 双端迁移行为不一致 |
| D-M0-8 | manifest hash 的冻结位置 | `contract-freeze.json` / release manifest / 独立文件 | release manifest + 独立构建信息；`contract-freeze.json` 扩展另 PR | 用现有冻结门冒充 manifest 门 |

---

## 16. 状态与不宣称

- 状态：**Proposed（2026-11-26）**；ADR-G2-01 仍 Proposed；未 ARB 签字；未冻结。
- **G1 Gate 0/15；G2 Gate 未通过；S-G2-01 Not run；所有证据项 Not run。**
- 本文件不改变 `@luban-cad/shared` 源码/版本/接口，不新增 FeatureType，不实现
  manifest/生成器/zod/表单/握手/迁移。
- 不得引用本文件宣称：Manifest 已冻结、已覆盖 21 类型、已生成、G2 通过、可以铺新特征、
  生产可用或 Onshape 全量。
- 变更流程：任何后续字段级修改走 [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)；
  任何 shared 变更必须 bump + 双端发布 + 更新冻结矩阵。
- 相关：`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md` C1/阶段 1、`G2-SPIKES-2026-11-24.md`
  S-G2-01、`ADR-G2-01-feature-manifest.md`、`ADR-G2-02-output-topology-selection.md`、
  `INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、
  `../operations/RELEASE-MANIFEST.md`、`TEAM-EXECUTION-PLAN-2026-11-25.md` §1/§6。
