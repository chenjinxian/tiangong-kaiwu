# ADR-MAP-20：Feature Manifest（MF-A：registry authoring + generated 21-type set）

> 状态：**Owner-acting ARB sign-off 2026-12-08; default-off implementation authorized; not frozen/not released.**
> （Owner 兼任 ARB 签核（非独立 ARB）；manifest freeze/enforce、配对发布仍为独立门。）
> （中文：提议供 ARB 评审；Owner 已于 2026-12-07 批准方向；未冻结、未实现。）
> **Owner rulings recorded 2026-12-07; updated design below; coding still requires ARB review and the listed tests.**
> （Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-12/RT-13；
> 红队 findings 的逐项处置见 §15。本文仍不是 ARB 批准、不是 manifest 冻结、不是实现授权。）
> 日期：2026-12-07
> 决策来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §2（D-2026-12-07-02）
> Manifest source（MF-A）、Manifest hash/握手、NR/sketch manifest。
> 关联：ADR-G2-01（Proposed 2026-11-24）、`FEATURE-MANIFEST-V0.md`（Proposed）、
> ADR-MAP-07（122 接口 registry，Owner approved 2026-12-05）、
> `DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md` §4、
> `PART-STUDIO-INTERFACE-RECONCILIATION-CLOSURE-2026-12-06.md`、
> `docs/parity/part-studio-interface-registry.json`、
> `docs/parity/part-studio-interface-needs-review.json`、
> `docs/parity/part-studio-interface-registry.schema.json`、`docs/parity/validate-registry.mjs`、
> `INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、`EXCEPTIONS.md` X-11。
> 影响面：`@luban-cad/shared` generated manifest/类型/opDsl/表单/能力/AI 目录；backend zod/
> registry；web form/ribbon/capability；CI 漂移门；registry schema/版本；release manifest。
> **本 ADR 只使用公开、脱敏事实；不含私有仓路径、源码、密钥或 native 构建证据。**

> 现行状态不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release；
> Legal 保持 blocked。** 本 ADR 不生成 manifest、不改 registry、不冻结 21/122、不裁决 NR。

---

## 1. 决策摘要

| 项 | 决定 |
|---|---|
| Source | **MF-A**：122 接口 registry 是 authoring source；`FeatureManifestSet` 是 21 个可执行 FeatureType 的**生成投影** + 受评审的可执行 overlay。拒绝 MF-B（manifest-first 生成 registry）与 god manifest。 |
| 生成物 | shared TS 类型、`opDsl.FEATURE_TYPES`、backend zod/registry、UI form 元数据、ribbon/capability、AI/MCP 目录、i18n key/tests skeleton；全部带 GENERATED 头，禁止手改；CI diff=0。 |
| 存储 | MF-L1：registry 继续以公开版本化 JSON 存放；生成的 `FeatureManifestSet` 以 checked-in generated artifact 放入 shared 包（路径暂定，待实现评审）；backend/web 消费同一产物。非 remote-only。 |
| registry 版本 | 新增 **`registryVersion`**（semantic-only；evidence-only 变更不 bump）；每个 manifest entry 的 `source` 纳入其 `interfaceIds` + per-row `contractHash`；`manifestHash` 覆盖 `registryVersion` + 所有 entry 的 `contractHash` + **`registryRootHash`（122 行）**。 |
| Manifest hash | `manifestHash = sha256(canonical manifest)`；canonical 输入**必须包含 `sketchManifest`（存在时）与 `contractAnchor.registryRootHash`**；`registryRootHash` 覆盖全部 122 非 X registry 行（X 行见 §5.3）；`hashNormalization` 升级为 **`feature-manifest-canonical-json/v2`**；v1 golden vector 不再适用；**两个 v2 golden vectors：shadow（S0 固定）与 enforce（21/21 frozen 后固定）**；frozen-entry filter 见 §5.1。 |
| registryRootHash | `sha256` over canonical 122-row registry projection；进入 `contractAnchor` 并由 `manifestHash` 覆盖；非 21 行语义变化也必须导致 handshake mismatch（RT-13）。 |
| sketchManifest | 独立 section 保留；**只要出现在 manifest set 中就必须进入 canonical hash**；缺省 = 省略，但增加/修改 section 必然改变 manifestHash；不得把 sketch 排除在 hash 外（RT-12）。 |
| overlay | 执行 overlay 是 registry 之外的受评审 authoring 层：文件/owner/version/freeze/CI diff 规则见 §3.1；禁止手改生成物；overlay 变化进入 manifestVersion/diff 证据（RT-14）。 |
| 握手 | `{interfaceVersion, manifestHash, sharedPackageVersion}`；`off/shadow/enforce`；默认 off；**enforce 不得早于 G1 + S-G2-01 + ARB/Owner**；无 hash = 不匹配；shadow 只告警；不得自动迁移。 |
| 冻结位置 | `contract-freeze.json` 顶层 `manifest` 段（`hashNormalization` + value）；release manifest 记录同一值；拒绝第二冻结位置。 |
| NR-001..010 | 逐项 live UI 证据或 Owner 产品裁决；裁决前 `paramsVersion=0`、字段 blocked、不冻结、不记 full；NR-007 先于 extrude freeze；NR-004/005/006/008/009/010 + conic 先于 sketch freeze；NR-001..003 先于 sheet metal registry freeze。 |
| Sketch | 保留独立 sketch manifest section/集合；**不得默认接受未批准的缩减**（拒绝 S6 作为默认）；草图字段在 NR/sketch schema freeze 前不冻结。 |
| 采用顺序 | S0 schema freeze → S1 shadow diff → S2 single-feature pilot → S3 shadow consumption → S4 enforce/freeze（仅 G1 后）。 |
| ADR-G2-01 | 需正式修订其“manifest 是 FeatureType 唯一事实源/单一来源”的措辞为 MF-A 分层；修订文本见 §8；ADR-G2-01 仍是 Proposed，不因本 ADR 变成批准。 |
| 状态 | 本文不是 ARB 批准、不是 Frozen manifest、不是 registry 对账完成、不是实现/发布/Gate 证据。 |

---

## 2. 背景与当前事实（source-verified 2026-12-07）

1. **ADR-G2-01**：Proposed under owner directive 2026-11-24；not ARB-signed；§2.1 称
   “单一机器可读 Manifest 是 FeatureType 的唯一事实源”；§2.2 生成/校验；§2.4 运行时握手
   `interfaceVersion + manifestHash`；§6 证据状态：单一 manifest 未实现、`paramsVersion`
   未实现、shared `strict:false`、S-G2-01 Not run。
2. **FEATURE-MANIFEST-V0**：Proposed；定义 `FeatureManifestSet` 外形（`manifestSchemaVersion`/
   `manifestVersion`/`contractAnchor`/`entries`/`migrations`）、16 个 entry 字段、JCS hash 规则、
   golden vector、handshake、失败语义、S0–S4 采用顺序；S6（v0 只做 21 特征、草图延后）是
   **未批准的缩减提议**（需 ARB），不是 ADR-G2-01 已完整实现。
3. **ADR-MAP-07**（Owner approved 2026-12-05）：
   - `PartStudioInterfaceRegistry` 是接口身份/字段/版本/证据/验收/迁移的唯一 authoring 来源；
     `registryVersion`/`contractHash` 是目标字段；FeatureDefinition 是执行 SDK 形态；
     OpRegistry 独立；**不是 god manifest**。
   - `contractHash` 用于握手及 generated-diff 检查；运行结果/证据状态/`realStackRef` 不冒充
     语义 hash。
4. **registry 现状**（`docs/parity/part-studio-interface-registry.json`）：
   - 顶层 `schemaVersion: 1`、`source`、`reconciliation`、`interfaces`；
   - **126 行 = 122 非 X + 4 X**；**没有 `registryVersion`**；
   - `reconciliation=unreconciled`；全部 `paramsVersion=0`；`contractHash` 尚未在每行落地；
   - `validate-registry.mjs`/`registry.schema.json` 校验结构与 reconciliation；
   - 158/150/28 与 153 页对账仍未闭合；`--expect 122` 后置。
5. **needs-review 现状**（`docs/parity/part-studio-interface-needs-review.json`）：
   - `schemaVersion:1`；`items[]` 含 NR-001..010；`status:"needs-review"`；
     `blockedFields`/`resolutionRequired`/`owner:TBD`；未裁决。
6. **21 FeatureType / opDsl**：`LubanFeatureType` 21 项；`opDsl.FEATURE_TYPES` 21/21；
   shared 仍 `strict:false`；21 个类型跨 9+ 手写注册点；无机器可读 manifest/generator/
   manifestHash/运行时握手。
7. **Owner 2026-12-07**：批准 MF-A、per-row contractHash/registryVersion 纳入 manifestHash
   （或正式修订 ADR-MAP-07）、握手三字段与 off/shadow/enforce、enforce 在 G1 后、
   保留独立 sketch manifest section、NR-007 在 extrude freeze 前、sketch NRs 在 sketch
   schema freeze 前解决；拒绝 MF-B。

---

## 3. MF-A：分层单一来源

### 3.1 三层职责

| 层 | 内容 | 不承担 |
|---|---|---|
| **Registry（122 行）** | interfaceId/family/variant/availability/targetDto/fieldMetadata/defaultsEvidence/acceptance/migration/contractHash/evidenceStatus/blockedFields；接口身份/字段/版本/证据/验收的 authoring 来源 | 不内嵌 evaluator/kernel 实现；不是 god manifest；不生成 op 种类 |
| **FeatureManifestSet（21 个 FeatureType）** | 可执行投影：`paramsSchema/formSchema/inputs/outputs/structuralKeys/evaluatorKey/preview/risk/hitl/toolSpec/aiSpec/capability/i18nKey/tests`；与 registry 重叠的字段必须由 registry 生成 | 不复制 `fieldMetadata`/默认值/验收；不手写与 registry 重叠的字段；不是 122 接口的第二来源 |
| **可执行 overlay（按 FeatureType）** | registry 未覆盖的可执行字段（evaluatorKey/risk/HITL/tests 等）；逐类型受评审；文件 checked-in、有 owner/version/freeze；CI diff 进入 manifestVersion 证据 | 不复制 registry 语义；不改变 fieldMetadata/默认值/验收；禁止手改生成物 |

**Overlay 合同（RT-14）**：overlay 必须是 checked-in、可 diff 的公开 authoring 文件（路径暂定，
由 S0 评审定）；每类有明确 owner（feature platform + registry owner）；`manifestVersion` 随
overlay 语义变化 bump；S0/S4 冻结时 overlay 同版本冻结；CI 对 generated artifact 做 diff，
overlay 变化必须出现在 diff/评审记录中；生成物禁止手改；overlay 禁止与 registry 重叠字段
双写。未满足前不得进入 enforce。

- **不生成**：kernel 实现、evaluator 行为、动态几何、运行时 capability 状态（状态仍以能力账本
  为准；manifest 不携带 full/partial/gated）。
- **OpRegistry 独立**：op 的唯一注册来源；manifest 不生成 op 种类（FEATURE-MANIFEST-V0 §6.1）。
- **Sketch**：独立 sketch manifest section/集合（或同一 source 的 sketch 分片）；**不得**把
  “21 条覆盖”写成“ADR-G2-01 已完整实现”；S6 不是已批准缩减。

### 3.2 生成物与存储（MF-L1）

**Registry**：继续以公开、版本化 JSON 存放（`docs/parity/part-studio-interface-registry.json`）；
新增 `registryVersion`；每行语义 `contractHash`；证据/needs-review 状态单独报告。

**FeatureManifestSet**：checked-in generated artifact 放入 shared 包，建议路径
`luban-cad/packages/shared/src/generated/feature-manifest.json`（**暂定；最终位置由实现评审/
ARB 定；本 ADR 不创建该文件**）。要求：

1. 构建期/离线可读；旧客户端/无网络构建可校验；hash 可复现；CI 可 diff。
2. 带 `GENERATED` 头；禁止手改；修复只改 registry/overlay/generator。
3. 生成器不访问网络/时钟/环境路径；同输入同字节同 hash。
4. 生成漂移门：CI 重新生成到临时目录并 diff；非零阻断；`--update` 仅用于有意变更且同 PR
   记录版本 bump/评审。
5. 不得 remote-only；后端可作消费/校验方，但不是唯一源。

---

## 4. `FeatureManifestSet` 形状与 16 个 entry 字段

> 以下为**规范提案**；16 个 entry 字段来自 FEATURE-MANIFEST-V0 §5，字段名与 ADR-G2-01 §2.1
> 一致。`source` 是本 ADR 为 registryVersion/contractHash 新增的嵌套字段（**待 ARB 定稿**）。

```text
FeatureManifestSet {
  manifestSchemaVersion: "0";             // 契约 schema 版本；字段级破坏性变更才 bump
  manifestVersion: string;                // 本集合 SemVer
  contractAnchor: {
    interfaceVersion: string;             // 必须等于 LubanFeatureRpcInterface.interfaceVersion
    sharedPackageVersion: string;         // @luban-cad/shared package.json version 或显式映射
    registryVersion: string;              // 新增：122 registry 的语义版本
    registryRootHash: string;             // 新增：122 行 registry 根 hash（§5.3）
    familyXRootHash?: string;             // 可选：仅当 X 行被 manifest 引用/参与握手
    paramsRegistryVersion?: string;       // 可选；缺省省略，不写 null
  };
  entries: FeatureManifestEntry[21];      // 21 项；type 唯一；闭集
  migrations: FeatureParamMigration[];    // (type, from→to) 唯一；可为空
  sketchManifest?: SketchManifestSection; // 保留；未冻结/未 enforce 前可省略
}

FeatureManifestEntry {
  type: LubanFeatureType;                 // 21 个之一
  source: {                               // 新增：registry 投影溯源（待 ARB 定稿）
    interfaceIds: string[];               // 排序；每个必须在 registry 存在
    contractHash: Record<string, string>; // interfaceId -> contractHash；canonical 排序
    registryVersion: string;              // 必须等于 contractAnchor.registryVersion
  };
  paramVersion: number;                   // 整数 >=1；frozen entry 才可进入 enforce
  paramsSchema;                           // JSON Schema 2020-12 离线子集；$id 固定
  formSchema;                             // {fields: FormField[]}；非空
  inputs;                                 // InputDecl[]；角色/类型/必填/多重性/条件
  outputs;                                // OutputDecl[]；portId 唯一；至少 1
  structuralKeys;                         // 只列 params 内键；不列 FeatureOp 信封键
  evaluatorKey;                           // 稳定键；后端 registry 必须存在
  preview: "none" | "shadow";             // shadow 必须共享 validate→plan
  risk: "safe" | "destructive";           // destructive => HITL
  hitl: "none" | "preview+confirm";       // destructive 必须 preview+confirm
  toolSpec;                               // commandId 唯一；toolId 必须已注册
  aiSpec;                                 // toolName 唯一；复用 paramsSchema；dslEligible 需往返
  capability: { key: string; featureFlag?: string }; // key === toolSpec.commandId；不携带状态
  i18nKey: { label: string; description?: string };
  tests: TestDecl[];                      // 非空；至少 L1 DSL 往返 + 负例；不存 pass/fail
}
```

**硬不变量**：

1. `type` 集合 = `LubanFeatureType` = `opDsl.FEATURE_TYPES` = form/capability/AI 目录键集合
   （按可达范围）；**21/21**；缺/多/重复/占位/空 schema 阻断。
2. `paramVersion >= 1` 才可 frozen；`paramsSchema` 必须声明 `paramsVersion`；每次 schema 变更
   bump。
3. `outputs` 至少 1；legacy 单输出特征声明 `main`；端口缺失/重复 fail-closed。
4. `structuralKeys` 只列 params 内键；不得列 `targetBodyId(s)` 等 FeatureOp 信封键。
5. `preview:"shadow"` 必须有共享 validate→plan 证据；不得仅因 UI 有预览按钮填写。
6. `risk="destructive"` => `hitl="preview+confirm"`；AI 路径同权。
7. `capability` 不携带 full/partial/gated；状态以能力账本为准。
8. `tests` 不存 pass/fail；测试状态在证据/账本。
9. `source.interfaceIds` 必须存在于 registry；`source.contractHash[interfaceId]` 必须等于该行
   重算的 `contractHash`；`source.registryVersion` 必须等于 `contractAnchor.registryVersion`。
10. 任何手写覆盖与 registry 重叠字段 = 双写；生成失败，不得静默放过。

> **待实现评审**：`source` 的精确嵌套形状（`interfaceIds[]` + `contractHash{}` vs 每 entry
> 一个 primary `interfaceId` + `contractHash`）由 ARB 在 S0 前定稿；本文只固定“必须可追溯到
> registry interfaceId + per-row contractHash + registryVersion”这一语义，不冻结具体键名。

---

## 5. Hash 规则 v2（registryVersion/contractHash 纳入）

### 5.1 决定

1. **输入**：`{ manifestSchemaVersion, manifestVersion, contractAnchor, entries, migrations,
   sketchManifest? }`；`contractAnchor` 含 `interfaceVersion/sharedPackageVersion/
   registryVersion/registryRootHash`；每个 entry 含 `source.interfaceIds`/
   `source.contractHash`/`source.registryVersion`。**不存在“hash 排除 sketchManifest”的
   模式**：present 即进入 canonical input；absent 以 canonical omission 表示；增删/修改
   section 必然改变 hash。
2. **canonicalization**：RFC 8785（JCS）；`entries` 按 `type` 升序；`migrations` 按
   `(type, from, to)` 升序；`source.interfaceIds` 按字符串升序；`source.contractHash` 的键按
   JCS 排序；数组除声明处外保序。
3. **optional**：缺省 = 省略，不写 `null`（schema 明确 nullable 的字段除外）；
   `paramsRegistryVersion`/`sketchManifest` 缺省省略；写 `null`/空串无效。
4. **数字**：有限 JSON 数字；JCS/ECMAScript `Number::toString`；整数无小数点；`-0` -> `0`；
   拒绝 NaN/Infinity。
5. **字符串**：Unicode NFC；合法 UTF-8；无孤立代理项；键按 RFC 8785 UTF-16 code unit 排序；
   转义按 RFC 8785。
6. **排除**：时间戳、构建路径、主机名、作者、生成器版本、证据状态、测试计数、`realStackRef`、
   needs-review 状态。
7. **格式**：`sha256:<64 lowercase hex>`；`hashNormalization` 版本化。
8. **冻结位置**：`contract-freeze.json` 顶层 `manifest` 段（`hashNormalization` + value）；
   release manifest 记录同一值；**拒绝第二冻结位置**。加入 `manifest` 段必须 bump
   `contract-freeze.schemaVersion`（提议 2）并同 PR 更新 `check-contract-freeze`；旧 reader
   必须显式拒绝未知 schemaVersion 或按 S0 定义的 compat 规则只读；不得只改 JSON 不改工具。
9. **frozen-entry filter（精确）**：`frozen(entry) := paramVersion>=1 && 关联 registry 行
   blockedFields 为空 && 无未裁决 NR && paramsSchema/formSchema/inputs/outputs/
   structuralKeys/tests 非空 && overlay 已评审冻结`。过滤只决定哪些 entry 出现在 artifact
   中；**不把已出现的 entry 字段排除出 hash**。shadow artifact 必须包含全部 21 entries
   （frozen 状态另存报告，不作为 entry 语义字段；语义字段全部进入 hash）；enforce artifact
   只包含 frozen entries 且必须 21/21。非 21 registry 行不在 entries 中，但由
   `registryRootHash` 覆盖（§5.3）。
10. **enforce artifact 必须 21/21 frozen**；未全部 frozen 时只能 shadow，不得生成 enforce
    artifact，不得把“20/21 + 跳过”伪装成覆盖。

### 5.2 `hashNormalization` 版本

- 现有 FEATURE-MANIFEST-V0 §4.2 的 `feature-manifest-canonical-json/v1` **不包含**
  registryVersion/contractHash；Owner 决策要求把它们纳入 hash。因此本 ADR 提出：
  **`hashNormalization: "feature-manifest-canonical-json/v2"`（暂定）**。
- v1 golden vector（`sha256:261dddf…`）**不再适用**；不得拿 v1 vector 宣称 v2 通过。
- **两个 v2 golden vectors**：
  - `v2-shadow`：包含全部 21 entries + `sketchManifest`（present）+ 当前
    registryVersion/registryRootHash；S0 固定 canonical input + expected hash + 重算命令。
  - `v2-enforce`：包含 21/21 frozen entries + `sketchManifest`（按范围 present）；在 21/21
    frozen 后（最迟 S4）固定；若 S0 时已 21/21 frozen，则同 S0 固定。
- **本文不伪造 vector**（manifest 条目尚未生成，无法在合法前提下计算）；S0/S4 必须记录
  canonical 输入 + 期望值 + 重算命令；不得只凭生成器实现宣称。
- 每次改动 canonicalization/排序/省略/null/字段集合，必须 bump `hashNormalization` 版本并更新
  vector；不得只改实现。

### 5.3 `registryVersion` 与 `contractHash`

- **`registryVersion`**：122 registry 的语义版本；非空、单调；任何接口身份/字段/版本/
  `contractHash` 变化必须 bump；**evidence-only 变化不 bump**（否则 NR 裁决/证据更新会导致
  所有客户端握手失败）。最终格式（SemVer/日期型）由 ARB/实现评审定；本文只要求非空、
  canonical、可比较/可记录。
- **per-row `contractHash`**：对规范化语义契约、版本、迁移目标和依赖版本计算；用于接口
  conformance、generated-diff、manifest hash；运行结果/证据状态/`realStackRef` 不进入。
- **`registryRootHash`**（RT-13）：对全部 **122 非 X** registry 行计算
  `sha256("luban-registry-root/v1" + canonicalJson({ schemaVersion, registryVersion,
  rows:[{interfaceId, family, paramsVersion, availability, targetDto, contractHash,
  blockedFields?, migrationTargets?}] }))`；rows 按 `interfaceId` 升序；**排除** evidence/
  test/realStackRef/reconciliation 状态等非语义字段。4 个 X 行默认不进入 21 类型
  enforce；若被 manifest 引用或参与握手，必须进入独立 `familyXRootHash` 并在
  contractAnchor 记录。任何 122 行语义变化必须使 registryVersion bump 且
  registryRootHash 变化；evidence-only 变化不 bump。
- **registry schema**：现有 `schemaVersion:1`；新增 `registryVersion` + per-row `contractHash`
  需要 registry schema 版本 bump（提议 `schemaVersion:2`，**待实现评审**）；validator 必须
  同步；不得只改 JSON 不改 schema/validator。
- **对账状态**：`reconciliation=unreconciled` 不因加字段而改变；158/150/28 未证明；
  `--expect 122` 仍后置。manifest authoring 只使用已确认的 122 非 X 行 + 4 X 行（X 行不进入
  21 类型 enforce，除非 Owner 明确）。
- **ADR-MAP-07 兼容**：per-row `contractHash` 原本用于握手/generated-diff；本 ADR 把它纳入
  manifest hash，是对 ADR-MAP-07 §2.1 的**扩展**而非替代；若 ARB 认为需要正式修订
  ADR-MAP-07，应按修订流程记录。不得把 manifestHash 当作接口 contractHash 的替代。

---

## 6. 运行时握手

### 6.1 协议

1. 客户端/服务端交换 `{interfaceVersion, manifestHash, sharedPackageVersion}`；服务端返回自己
   的值。`contractAnchor.registryVersion/registryRootHash` 由 `manifestHash` 覆盖；服务端可
   额外回显二者作为诊断组件，但**不新增独立 enforce 键**（Owner 三字段握手不变）。
2. `interfaceVersion` 必须等于 `LubanFeatureRpcInterface.interfaceVersion`；
   `sharedPackageVersion` 必须等于 `@luban-cad/shared` 包版本或显式映射；
   `manifestHash` 必须是 §5 的 canonical hash，且必须覆盖 `sketchManifest`（存在时）与
   `registryRootHash`。
3. 模式：
   - **off**：不校验；只用于回滚/旧路径；不得作为长期运行模式。
   - **shadow**：记录 mismatch/告警，不阻断读写；不得自动迁移/自动改写 params；不得用该
     开关开只读窗口。
   - **enforce**：不匹配 => 写 fail-closed；读仅审计只读窗口（`FEATURE_CONTRACT_READONLY_MODE=on`，
     必须审计）；无 hash = 不匹配；不得静默继续/自动迁移。
4. **enforce 不得早于 G1 + S-G2-01 + ARB/Owner**；G1 未通过只能 shadow/off。
5. **package version 对齐**：当前 shared 包 semver 1.0.0 与 `interfaceVersion` 1.88.0
   （Q-7 后可能 1.89.0）未对齐；在 enforce 前必须建立机器可检查机制（同步 semver /
   `lubancadContractVersion` / release 映射）。未解决前 `package-version-mismatch` 只作诊断/
   发布门，不作为单独运行时 fail-closed 依据；`interfaceVersion`/`manifestHash` 才是 enforce
   键。
6. **RPC v2 能力门**：manifest 握手不能替代 ADR-MAP-16 R2 的应用层版本能力门；v2 字段下发
   仍须客户端能力 pin。
7. **错误码**：`manifest-hash-mismatch`、`interface-version-mismatch`、
   `contract-handshake-mismatch`、`contract-readonly-window`、`package-version-mismatch`
   （诊断）；日志只记 hash 前缀/组件，不含 token/密钥/PII。
8. **发布**：配对发布是默认路径；release manifest 记录 `interfaceVersion` + `manifestHash` +
   `sharedPackageVersion` + source commit + artifact digest；握手不匹配为 stop-ship；不得用
   “本地可过”替代配对验证。

### 6.2 开关清单（建议名；实施时登记配置清单）

| 开关 | 值 | 默认 | 语义 |
|---|---|---|---|
| `FEATURE_MANIFEST_MODE` | `off/shadow/enforce` | `off` | off=旧手写面；shadow=生成但不消费；enforce=生成物为源 |
| `FEATURE_PARAMS_VERSION_MODE` | `off/shadow/enforce` | `off` | off=按旧行为读无版本；enforce=拒绝未知版本 |
| `FEATURE_CONTRACT_HANDSHAKE_MODE` | `off/shadow/enforce` | `off` | off=不校验；shadow=记录不匹配；enforce=写 fail-closed |
| `FEATURE_CONTRACT_READONLY_MODE` | `off/on` | `off` | 仅握手 enforce 下有意义；on=读允许/写拒绝，必须审计 |
| `FEATURE_MANIFEST_GENERATION` | `off/shadow/enforce` | `off` | 生成器输出/消费模式（可与 MANIFEST_MODE 合并，实施时定） |

---

## 7. NR-001..010 裁决路径

| NR | 领域 | 影响字段 | 裁决时点/归属 | 对 manifest 的影响 |
|---|---|---|---|---|
| NR-001 | Sheet Metal Model + Bend：Symmetric 端型 | `symmetric/endBound` | AG2/AG6（sheet metal 不在 21 类型）；Owner/规格 | 不进入 21 FeatureManifest；registry 行 `paramsVersion=0` |
| NR-002 | Sheet Metal Bend Relief：depth scale 上限 | `depthScale` | AG2/AG6 | 同上 |
| NR-003 | Sheet Metal Joint：K Factor 单位/范围 | `kFactor` | AG2/AG6 | 同上 |
| NR-004 | Sketch slot：尺寸是否链接 | `slotWidth/linkedDimensions` | Sketch/AG2；B1 门 | 草图 manifest/registry 对应行不冻结 |
| NR-005 | Sketch insert image：支持格式 | `imageFormats` | Sketch/AG2 | 同上 |
| NR-006 | Sketch coincident：多选配对规则 | `pairs` | Sketch/AG2；显式 pairs | 同上 |
| NR-007 | Extrude：Surface/Thin × Result 组合 | `creationType/operation` | **21 类型内，必须在 extrude `paramVersion` 冻结前裁决**；live UI/产品 | 阻塞 extrude 行 frozen；其余 20 个 FeatureType 可在 shadow 中推进（仍受各自 schema/证据门约束） |
| NR-008 | skConstraint 绑定 | `constraintType/bindings` | B1 实施门（AIRR-SKETCH B-15-05） | 约束 schema 不冻结 |
| NR-009 | ConstraintType 全集 | `constraintType` | B1 实施门 | 同上 |
| NR-010 | skImage 返回值 | `imageId/cornerIds` | B1 实施门；影响 SketchVertex 身份 | 同上 |

**统一裁决协议**：

1. **证据优先**：Onshape live UI 实测（URL/日期/截图或 DOM/哈希）或 Owner 产品裁决；文档冲突
   本身不是证据；不得用“文档未反对”当实测。
2. **逐项记录**：在 needs-review 增加 `resolution/status/resolvedBy/resolvedAt/evidenceRefs`；
   同步 registry 行 `evidenceStatus/blockedFields/paramsVersion`；重算 `contractHash`；不得只改
   正文。**证据格式**：live UI URL/日期/截图或 DOM/哈希，或 Owner 产品裁决记录（含裁决人/
   日期/范围）；文档冲突本身不是证据。**blockedFields 演进**：只能 additive 增加字段/状态，
   不得删除未裁决字段；validator 同步。**paramsVersion 升级**：只能从 0 升到该行声明的首个
   可执行版本（>=1），且必须有 schema/迁移/验收证据；不得只改状态。
3. **裁决前**：对应字段不得冻结、不得记 full、不得填 `realStackRef`；`paramsVersion` 保持 0；
   不得生成 enforce manifest 行；shadow 可在报告中显示 `needs-review`。
4. **裁决后**：只有证据 + 规格 owner/Owner 签字才可把 `paramsVersion` 从 0 升到该行声明的
   首个可执行版本（>=1）；升版需要 schema/迁移/验收；不得只改状态。
5. **优先级**：NR-007 先于 extrude manifest freeze；NR-004/005/006/008/009/010 先于 sketch
   manifest/schema freeze；NR-001..003 先于 sheet metal registry freeze。
6. **无法裁决**：保持 blocked；不得用默认值/猜测冻结；产品不得宣传该接口 full。
7. **conic §3.6.4** 是独立 B1 实施门；不属于 NR-001..010，但同样在草图 schema freeze 前
   必须裁决；不得合并/静默关闭。

---

## 8. ADR-G2-01 修订记录（本 ADR 的配套修订）

本 ADR 不改变 ADR-G2-01 的 Proposed/未签状态；它提出以下文字修订，由 ARB/Owner 在修订流程
中确认。修订后 ADR-G2-01 的“manifests 是唯一事实源”必须按 MF-A 分层解释，不得被读成
“registry 由 manifest 生成”或 god manifest。

| ADR-G2-01 位置 | 现行文字 | 修订为 |
|---|---|---|
| §2.1 标题/首条 | “单一机器可读 Manifest 是 FeatureType 的唯一事实源” | “122 registry 是接口 authoring 来源；`FeatureManifestSet` 是 21 个可执行 FeatureType 的**生成投影** + 可执行 overlay；manifest 是 21 类型的可执行契约，不是 122 registry 的 authoring 来源。” |
| §2.2 生成/校验 | 生成 TypeScript/zod/opDsl/form/ribbon/capability/AI/i18n/tests | 保持；补充 **GENERATED 头、CI diff=0、禁止手改、存储 MF-L1、per-entry source(contractHash/registryVersion)**。 |
| §2.4 运行时握手 | `interfaceVersion + manifestHash` | 增加 **`sharedPackageVersion`**；`manifestHash` 覆盖 `registryVersion` + per-row `contractHash` + `registryRootHash` + `sketchManifest`（present）；off/shadow/enforce；enforce 不早于 G1；冻结在 `contract-freeze.json` 顶层 `manifest`。 |
| §2.5 采用顺序 | Manifest v0 → draft/strict/opDsl → shadow → pilot → 新特征门禁 | 对齐 **S0–S4**：S0 schema/vector freeze；S1 shadow diff；S2 single-feature pilot；S3 shadow consumption；S4 enforce/freeze（G1 后）。 |
| §2.6 不做 | 不实现 DAG/FormRuntime/重写 evaluator/全量迁移/新类型 | 保持；补充 **不做 god manifest、不做 remote-only、不做第二个 122 来源、不做 sketch 静默缩减**。 |
| §6 证据 | 单一 manifest 未实现；S-G2-01 Not run | 保持；补充 **registryVersion/contractHash/hash v2/握手/S0–S4 均 Not run；本文不宣称冻结**。 |

**ADR-MAP-07 附录（建议）**：registry→manifest 投影、per-row contractHash 纳入 manifestHash、
evidenceStatus 不进入语义 hash；不改变 registry authoring 与“不是 god manifest”。

> ADR-G2-01 修订与 ADR-MAP-07 附录、FEATURE-MANIFEST-V0 的 S6 裁决是不同文档；不得合并成
> 一次默认批准。

---

## 9. Shadow generator S0–S4

| 阶段 | 行为 | 门/证据 | 回退 |
|---|---|---|---|
| **S0** Manifest schema v0 | 冻结 manifest schema/字段/不变量；确定 `source` 形状；`registryVersion`/per-row `contractHash`/`registryRootHash`；`hashNormalization v2` + `v2-shadow` vector + `v2-enforce` canonical input/命令；`sketchManifest` 纳入 hash；overlay file/owner/freeze 规则；人工评审 21 条 | 本文/ADR-G2-01/FEATURE-MANIFEST-V0；ARB | 不生成产品文件 |
| **S1** Shadow generation | 生成到临时目录；与手写面 diff；不消费；GENERATED 头；确定性（无网络/时钟/环境） | 生成 diff 可解释；旧类型零回归；CI 漂移门 | 删除生成物；`FEATURE_MANIFEST_MODE=off` |
| **S2** Single-feature pilot | 选一个简单特征（如 extrude blind 或 hole）由 manifest 驱动表单/DSL/AI spec；对拍旧 UI | pilot 无回归；DSL 往返；form 元数据一致 | 切回旧 UI/手写面 |
| **S3** Shadow consumption | 开关选择生成物/手写物；shadow 记录差异；不阻断 | 差异可解释；无第二事实源 | 回 off |
| **S4** Enforce/freeze | 生成物成为唯一来源；握手 enforce；ARB 签字 | **G1 + S-G2-01 + ARB/Owner**；G2 冻结记录 | 各开关回 shadow/off；不删旧源 |

**硬规则**：

1. 生成器不访问网络/时钟/环境路径；同输入同字节同 hash。
2. 生成物禁止手改；修复只改 registry/overlay/generator。
3. 生成漂移门：CI 重新生成到临时目录并 diff；非零阻断；`--update` 仅用于有意变更且同 PR
   记录版本 bump/评审。
4. 全等门：`type` 集合 = `LubanFeatureType` = `opDsl.FEATURE_TYPES` = form/capability/AI
   目录键集合（按可达范围）；21/21；不得占位/空 schema。
5. 覆盖门：少于 21 条、重复 type、空/占位 schema、缺 inputs/outputs/structuralKeys/tests ->
   生成失败；不得“先跑起来再补”。
6. 手写注册点冻结：v0 批准后已有类型不得新增手写注册点；新增点必须由 manifest 生成。
7. 能力状态不入 manifest；能力账本/registry 是状态事实源。
8. **enforce 不得早于 G1**；G1 未通过只能 shadow/off。
9. **S6 不是默认**：v0 只做 21 特征 + 独立 sketch section 的保留是**未批准缩减提议**；
   未 ARB 接受前，不得宣称 ADR-G2-01 §2.3 已完整实现，也不得宣称草图 params 已版本化。

---

## 10. 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `docs/parity/part-studio-interface-registry.json` | 新增 `registryVersion` + per-row `contractHash`；`registryRootHash` 由 validator/generator 计算；`schemaVersion` 可能 bump；NR/evidence/paramsVersion 更新 |
| `docs/parity/part-studio-interface-registry.schema.json` | registry schema/required/registryVersion/contractHash |
| `docs/parity/part-studio-interface-needs-review.json` | NR 裁决记录；阻塞字段；证据引用 |
| `docs/parity/validate-registry.mjs` | 结构/对账/evidence 校验；registryVersion/contractHash/NR 状态扩展 |
| `docs/architecture/ADR-G2-01-feature-manifest.md` | Proposed；§8 修订；仍非 ARB 批准 |
| `docs/architecture/FEATURE-MANIFEST-V0.md` | Proposed；16 字段/hash v2/握手/S0–S4；S6 未批准 |
| `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md` | Owner approved；registry authoring 边界；per-row contractHash 纳入 manifestHash 的附录 |
| `luban-cad/packages/shared/src/generated/feature-manifest.json`（暂定路径） | checked-in generated artifact；**本 ADR 不创建** |
| `luban-cad/packages/shared/src/opDsl.ts` | `FEATURE_TYPES` 21/21；生成/校验目标 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 类型/字段生成目标；interfaceVersion 与 manifest anchor 对齐 |
| `luban-cad/apps/web` 表单/ribbon/capability/AI 目录 | 后续生成的消费方；pilot 前不改 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、contract bundle | manifest hash/registry hash 冻结位置（未来）；本 ADR 不生成 |
| `scripts/check-contract-freeze.mjs` | manifest 段扩展 + `contract-freeze.schemaVersion` bump/compat reader 必须与 manifest 段落地**同 PR**；不得第二冻结位置 |
| 私有 backend zod/registry | 生成物/校验消费方；不手写第二份 schema |

---

## 11. 所需 AIRR/ADR 与评审

1. **ADR-G2-01 修订/ARB**：§8；明确 MF-A 分层；解决“manifest 唯一事实源”措辞冲突。
2. **FEATURE-MANIFEST-V0 ARB**：16 字段/hash v2/握手/迁移/回退；当前 Proposed。
3. **Manifest storage/implementation ADR**：MF-L1 路径；generator 语言/所有权；生成的
   contractAnchor/package 版本对齐（D-M0-1/D-M0-3）。
4. **ADR-MAP-07 附录**：registry→manifest 投影/contractHash/evidence 不进入语义 hash。
5. **AIRR-MANIFEST / AG2**：generator 实现、pilot、CI 漂移门、旧 fixture、真栈计划。
6. **NR 裁决记录**：Owner/规格 owner 逐项签字；不是 ADR，但必须是可复核证据。
7. **CCB**：shared 契约/版本/配对发布；contract-freeze/bundle。
8. **ARB**：`source` 精确形状、registry `schemaVersion` bump、`hashNormalization v2` 字符串、
   v2 golden vector（S0）。

---

## 12. 测试与证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| MF-T01 | v2 golden hash vector 重算 | 与 S0 固定 vector 一致；JCS 稳定；**不得用 v1 vector 代替** |
| MF-T02 | 21/21 type 集合 = LubanFeatureType = opDsl = form/capability/AI 键 | 全等；缺/多/重复阻断 |
| MF-T03 | generator 临时目录 diff | 非零阻断；同输入同字节/hash |
| MF-T04 | 旧 params/旧 DSL/旧 fixture | legacy 1 可读；未知高版本 fail-closed；不批量改写 |
| MF-T05 | 握手矩阵：同源/旧客户端/无 hash/hash 不匹配/只读窗口 | enforce 写拒绝；shadow 仅告警；审计 |
| MF-T06 | NR 行 `paramsVersion=0`/blockedFields | 不冻结、不记 full、不生成 enforce manifest |
| MF-T07 | NR 裁决后升版 | 证据/签字/迁移/验收齐备才允许；contractHash 重算 |
| MF-T08 | 生成物手改 | CI 漂移门阻断；修复只改 source |
| MF-T09 | 单特征 pilot（extrude blind/hole） | 表单/DSL/AI spec 对拍；旧 UI 零回归 |
| MF-T10 | registry reconciliation / 158/150/28 | 仍 `unreconciled` 时不得 `--expect 122`；owner 选择后才闭合 |
| MF-T11 | manifestHash 与 contract-freeze/release manifest | 同值；无第二冻结位置 |
| MF-T12 | package version 对齐机制 | enforce 前机器可检查；未对齐不得宣称 |
| MF-T13 | registryVersion evidence-only 变化 | 不 bump；manifestHash 不变；NR 裁决不误杀握手 |
| MF-T14 | per-row contractHash 变化 | registryVersion bump；manifestHash 变化；generated diff 可解释 |
| MF-T15 | sketch section 保留 | 21 特征 set 不声称覆盖 sketch；NR/sketch freeze 前不冻结 |
| MF-T16 | `sketchManifest` 存在于 set | 进入 canonical input；修改/删除 section 改变 manifestHash；不存在 v1 排除模式 |
| MF-T17 | 非 21 registry 行语义变化 | registryRootHash/manifestHash 变化；evidence-only 不 bump；handshake mismatch |
| MF-T18 | v2-shadow / v2-enforce golden vectors | 各自 canonical input + expected hash + 重算命令一致；不得互相替代 |
| MF-T19 | contract-freeze manifest 段 + schemaVersion bump | 同 PR 工具通过；旧 reader 行为定义；无第二冻结位置 |
| MF-T20 | 手改 overlay/generated | CI diff 阻断；overlay owner/version/review 可追溯 |

**证据阶梯**：shared 单测/契约 → registry validator → generator diff → pilot → 真栈/握手 →
ARB/Owner。未执行 case 不写 PASS；jsdom/CI-only 不算真栈。

---

## 13. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| god manifest/双 source | 漂移/返工 | MF-A 分层；registry authoring；生成物不手改；CI diff |
| evidenceStatus 进入 hash | NR 裁决导致握手误杀 | hash 只覆盖 frozen entries/语义字段；证据面单独报告；registryVersion semantic-only |
| registryVersion 误 bump | 无意义握手失败 | evidence-only 不 bump；发布门校验 |
| hash v1/v2 混用 | 错误冻结 | v2 独立 vector；v1 仅历史；CI 校验 normalization 版本 |
| NR 长期不裁决 | 21/122 冻结推迟 | Owner 明确优先级；NR-007 先于 extrude；sketch NR 门 |
| 生成器不确定 | hash 漂移/不可复现 | 无网络/时钟；JCS；golden vector；CI |
| 握手先于 G1 | 发布误杀/旧客户端 | enforce 只在 G1 后；shadow 过渡；只读窗口审计 |
| 包版本/接口版本不一致 | 握手误判 | 机器可检查对齐；发布门；不单独依赖包版本 |
| registry 122 未对账 | 假 122/假 full | 保持 unreconciled；owner 选择 158/150/28；`--expect 122` 后置 |
| sketch 静默缩减 | 假覆盖 | 独立 section；NR/conic 门；S6 未批准 |
| sketchManifest 未入 hash | 握手假匹配 | sketch section present 即入 canonical input；MF-T16 |
| 非 21 registry 行漂移 | 21 manifest 与 122 registry 脱节 | registryRootHash 覆盖 122 行；MF-T17 |
| overlay 双写/漂移 | 第二 source | overlay owner/version/freeze/CI diff；MF-T20 |
| 手写注册点继续增长 | manifest 无法单源 | v0 后冻结新增手写点；阻断合并 |

---

## 14. 不宣称

- 不宣称 Feature Manifest/生成器/manifest hash/运行时握手已实现/已冻结/已批准；
- 不宣称 ADR-G2-01 / FEATURE-MANIFEST-V0 已 ARB 签字；ADR-G2-01 仍是 Proposed；
- 不宣称 122 registry 已 reconciled 或 158/150/28 已证明；
- 不宣称 `registryVersion`/per-row `contractHash` 已落地；
- 不宣称 `hashNormalization v2`/v2 golden vector 已冻结（S0 才生成）；
- 不宣称 NR-001..010 已裁决，或对应字段可冻结；
- 不宣称 21 类型已由 manifest 生成/表单/DSL/AI spec 已统一；
- 不宣称 sketch manifest 已覆盖或 S6 已批准；
- 不宣称 manifest 会关闭任何 Gate/Stage/release。

---

## 15. 红队 finding 处置（Owner 2026-12-07 裁决后更新）

> Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06。下表只记录设计处置；
> 不是 ARB 批准，不是 manifest 冻结，不是实现完成。

| Finding | 处置 |
|---|---|
| RT-12 (High) | **Resolved by design**：§5.1 `sketchManifest` present 即进入 canonical input；§5.2 `v2-shadow`/`v2-enforce` 两 vectors；MF-T16/T18。 |
| RT-13 (High) | **Resolved by design**：§5.3 `registryRootHash` 覆盖全部 122 非 X 行；X 行按需 `familyXRootHash`；进入 contractAnchor 并由 manifestHash 覆盖；MF-T17。 |
| RT-14 (High) | **Design fixed / S0 path deferred**：§3.1 overlay 合同（owner/version/freeze/CI diff）；具体路径由 S0 定；MF-T20。 |
| RT-29 (Medium) | **Resolved by design**：§5.1(8) `contract-freeze.schemaVersion` bump + 同 PR 工具/compat reader；MF-T19。 |
| RT-30 (Medium) | **Explicitly deferred to plan**：S0 不冻结 1.88 anchor；Q-01 interfaceVersion 定稿后再固定 manifest anchor；见实施计划排序。 |
| RT-37 (Medium) | **Explicitly deferred**：NR 每项需 live UI 证据或 Owner 产品裁决 + `paramsVersion`/`blockedFields` 变更记录；未裁决不得冻结。 |
| RT-40 (Low) | **Resolved by design**：v1 vector 不再适用；S0/S4 固定两个 v2 vectors，不伪造。 |

---

## 16. 签字块（Proposed；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向） | chenjinxian | 2026-12-07 | **Approved direction only（MF-A/registryVersion+contractHash/handshake/NR/sketch；非 ARB/非冻结）** |
| ARB | TBD | — | **未签（Proposed）** |
| Registry/规格 owner | TBD | — | 未签（NR 裁决） |
| Security（如适用） | TBD | — | 未签 |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |
