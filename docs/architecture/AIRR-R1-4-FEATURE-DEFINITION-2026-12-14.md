# AIRR — R1-4 FeatureDefinition 单一可执行源与生成链（17 canonical definitions / 22 legacy FeatureType 映射）

> **状态：Proposed（未批准）。本文件是 AIRR 草案，不是 ADR、不是接口冻结、不是实现、
> 不是证据、不是 QA/CCB/ARB/Legal 签字、不是发布。未经 Owner 明确授权不得写实现代码。**
>
> **独立评审（2026-12-14）**：未参与起草的独立子代理完成多轮技术复核，当前稿无 BLOCK；
> 仍为 Proposed/未批准，不替代 Owner/CCB/ARB/QA 签字。
>
> - 日期：2026-12-14。
> - Owner：待签（Owner/ARB/CCB）；本文件不代替签字。
> - 用户问题/业务目标：22 个 legacy 特征名与 17 个 canonical 家族、params/form/DSL/GS/AI/
>   registry 多源并存，导致生成链/校验/别名漂移；目标是单一可执行定义源与可复现生成链。
> - Onshape/live 证据：**未执行**；17/22 映射来自现有代码/registry/overlay 的只读对照，
>   不声称已用 Onshape live 验证字段/默认值。缺证据项列为 CCB 待裁决（§10）。
> - 关联需求：[R0 allowlist 与 R1 切片计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md)
>   §4 **R1-4 行**（FeatureDefinition 单一源：17 canonical definitions + 22 legacy 映射；
>   生成 manifest/TS/zod/forms/DSL/GS/AI/registry；22/22 legacy 映射验证）。
> - 关联决策：[ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)
>   **DR-1、DR-4、DR-5** 与 §3.5 的 amend/supersede 条目；
>   [特征树深挖](FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md)
>   §2 “FeatureDefinition 三源”、§3 R1-4 行；
>   [功能审计与派工](FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md) §1 A 项、§4 WP-FA-0；
>   [AIRR-R1-2 History/Command/Read](AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)
>   的 `InputEdge`/`OutputPort`/`FeatureVersionPin` 协调；[AIRR-R1-1a](AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md)
>   的 identity 基线（仅引用，不重述其批准/发布状态）。
> - 预计影响仓：`luban-cad/packages/shared`（主）；私有 backend（`link:` 配对编译，类别级）；
>   `luban-cad/apps/web`（只读定位，R3 才切换表单）；`docs/parity`、`scripts/`、`docs`（冻结/索引同批）。
> - 是否需要 ADR：**是**。本切片以 definition-first 可执行定义源取代 ADR-MAP-20 MF-A
>   的“registry/overlay 为 authoring source”与 ADR-FT-04 的 manifest 主导措辞；需 ARB/CCB
>   amend/supersede 记录（见 §10）。AIRR 本身不是 ADR 批准。
>
> **模板对照**：`AIRR-TEMPLATE.md` 的 §2“关联项目能力清单”并入本文 §2/§3；§6“性能与渲染”
> 见 §6.5（本切片为构建期生成，无运行时渲染路径）；§9“评审结论”并入 §10。
>
> **Gate 快照（引用，不重算，不改变）**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无工业 release（1.95 为 Pre-release 候选，非生产）；能力账本 full=0；
> v1 feature 方法仍是产品编辑面；`getFeatureTree` 仍是唯一产品树读。R1 后续切片不发布。
>
> **本轮工作方式**：只读检索 + 文档起草；只创建本文件；未改产品代码、未运行产品构建/vitest/
> 真栈、未 commit/push/publish。§2.4 的脚本输出是 **2026-12-14 当前树的只读观察**，
> 不是 R1-4 的验收证据，也不构成 PASS/冻结/发布声明。
>
> **公共仓边界**：只写仓库相对路径与类别级私有 backend 事实；不含私有源码、私有路径、密钥、
> native 构建证据或客户数据。

---

## 1. 目标与验收

### 1.1 目标

在**不改 wire 字段值、不改文档 `params` 形状、不做数据迁移、不切产品运行时**的前提下：

1. 建立**唯一可执行 `FeatureDefinition` 定义源**：类型、参数 schema、默认值、校验、
   输入/输出端口、结构键、evaluator 引用与版本、form、AI spec、capability、tool/DSL 元数据、
   migrations、availability/conformance 全部来自同一份受评审源；生成物只是投影。
2. 把 **17 个 canonical definitions**（含受控 variants）与 **22 个 legacy `FeatureType`**
   的映射固化为生成表：22/22 每个 legacy 名称恰有一个目标 `(interfaceId, variantId)`
   与选择器；17/17 每个 definition 至少有一个 variant 且被 legacy 名称引用；合并语义
   （boolean 三合一、pattern/mirror 各二合一、faceExtrude 并入 extrude、
   cPlane→plane rowKind、twistExtrude 独立）与 R0 §3 一致。
3. 建立**确定性生成链**：定义源 → TS 类型/联合 → 参数 schema/校验器 → form schema →
   opDsl 白名单 → GS SPI 表/引脚 → AI spec → 可执行 registry/manifest；
   `--check` 在 CI 阻断漂移，失败 fail-closed；`--update` 仅人工评审。
4. **删除 shadow 源**：`feature-definition-v1.ts` 的未接线 projection、手写
   `FEATURE_TYPES`、手写 GS 字段表、手写 manifest overlay/registry 作为运行时定义源的地位，
   全部被单一源 + 生成物替代；不保留第二手写定义源、不建 shim、不做双读/双写。
5. 明确并落地**版本词汇**：`definitionVersion`、`paramsSchemaVersion`、`paramsSchemaId`、
   `paramsFormatVersion` 与 wire `paramsVersion`、`paramsDigest` 各司其职，禁止再重载
   `paramsVersion`。

### 1.2 可观察验收标准（实现 PR 判据）

| # | 验收项 | 判据 |
|---|---|---|
| A1 | 单一源 | 只有一份受评审的定义源（JSON）持有 17 个 definitions + 21 个 variants + 22 个 aliases 的**定义/执行/映射**语义；其他定义/表单/AI/port/alias 表均为生成物或纯 parser/validator。**wire `FeatureParams` 仍是冻结的手写外部投影**（R1-4 不从 source 生成 RPC 类型）；source 必须通过 parity 测试与 wire 对齐，backend zod 在 R2 才删除。新增第二份手写定义/表单/AI/port/alias 表即失败 |
| A2 | 17/17 | definition registry 恰有 17 个 canonical definitions（含 21 个 variants）；`interfaceId` 唯一、variantId 在 definition 内唯一；**每个 implemented variant** 有 `paramsSchemaVersion >= 1`、params schema、evaluator 引用+版本、inputs/outputs/structuralKeys、form/AI/tool/capability；planned variant（`twistExtrude`）允许 `evaluator: null` 且**不得伪造 evaluator/version**，不进入 executable registry/GS/AI；每个 definition 有 `definitionVersion >= 1` 与至少 1 个 variant。**definition registry ≠ executable registry**：前者 17/21/22，后者仅 implemented（20 variants/21 aliases）。 |
| A3 | 22/22 | 生成 alias 表恰有 22 个 legacy `FeatureType`；每个恰映射一个 `(interfaceId, variantId)` + 选择器；每个 variant 至少被 1 个 alias 引用；无 orphan/重复/未知；`LubanFeatureType` 联合、`opDsl` 白名单、测试期望集与 alias 表逐项相等 |
| A4 | 生成物一致 | 同输入生成两次逐字节一致；`--check` 在干净树通过、漂移时退出码 1、配置错误退出码 2；golden hash 记录在 golden 文件与冻结矩阵；生成文件带 GENERATED 头/source hash，禁止手改 |
| A5 | 去 shadow | `feature-definition-v1.ts` 及其测试被删除/替代；`opDsl.FEATURE_TYPES`、GS SPI 21 表、manifest params/form/AI 数据均由生成物提供；**executable registry/GS/AI 只含 implemented**（twistExtrude 不进入）；无 `-v2` 新文件、无新增 V1/V2/V3 代际标识符；naming baseline 净减少 |
| A6 | wire/params 不变 | `LubanFeatureType` 的 22 个字符串值、`FeatureParams` 21 个联合成员、`FeatureOp` 方法/envelope、`FeatureTreeEntry`/`ParamsEnvelope` 的 `paramsVersion` 语义与 JSON 形状不变；无 BIS schema、无迁移、无 `paramsVersion` bump |
| A7 | 消费方 | `opDsl`/GS SPI/manifest runtime/params validator 从生成物读取；私有 backend 配对分支编译/契约测试（类别级）；web 在 R1-4 不切换表单；`FeatureFormModel` 无新增消费者 |
| A8 | 测试/负例 | 17/17、22/22、生成物 `--check`、确定性/golden、重复/缺失/未知/别名歧义/paramsSchemaVersion-schemaId 元数据不一致/planned 定义被标 executable 等负例全绿；known-red 逐项修复或登记 |
| A9 | 冻结/版本 | `modeling-contract-freeze`、`contract-freeze`、`contract-bundle --mode ci`、`check-v1-freeze`、`check-rpc-validator-freeze`、`check-naming-allowlist --check` 全绿；`INTERFACE-FREEZE-MATRIX`/`CONTRACT-CHANGE-BOARD` 记录 definition 源、golden hash、版本 train；`interfaceVersion` 按 §5.2 口径处理 |
| A10 | 回滚 | 实现为可整体 revert 的生成链提交；重新生成即可回滚；无数据迁移/回滚；旧文档只读路径不受影响 |

### 1.3 非目标（明确不做）

- 不在 R1-4 实现产品 evaluator、BIS 持久化、命令/undo/cursor（R2）；不实现 web
  manifest-driven 表单/替换 FeatureDialog（R3）。
- 不实现 `twistExtrude` 的 evaluator/native/UI；R1-4 只为它补 **planned definition**
  与 22/22 映射，能力仍按账本保持 `planned`，不得写 `supported/full`。
- 不实现多输出 evaluator/bodySet/instancePath；可声明目标 ports，但未通过 conformance
  的 ports 不得进入可执行 registry/GS（见 §4.2）。
- 不改变产品 wire：`FeatureOp` 方法、`LubanFeatureType` 22 个字符串、`FeatureParams`
  成员、`paramsVersion`（envelope/草图格式）、`paramsDigest` 正则、错误码字符串不变；
  不做 2.0 paired rename（`kind:"v2"`、`rpc-v2/*` 等属 R1-5/R5）。
- 不迁移旧文档、不删除旧写路径、不删除迁移 RPC/UI、不删除 `getFeatureTree`。
- 不新增第二套模型库/渲染/选择/undo；不引入 zod 到 `@luban-cad/shared`（见 §4.5）；
  不新建 V1/V2/V3 代际命名或兼容 shim。
- 不发布、不 push、不打 tag；不宣称 1.92 回滚对或 2.0 paired release 已建立。

---

## 2. 现状与只读证据（2026-12-14）

### 2.1 现状模块与角色（只读）

| 模块/产物 | 体量/位置 | 角色 | 生产消费者 | 说明 |
|---|---|---|---|---|
| `rpc/LubanFeatureRpcInterface.ts` | 约 3.2k 行 | wire 契约：`LubanFeatureType` 22、`FeatureParams` 21、`FeatureOp`、`FeatureTreeEntry`、`FeatureFormModel` | web/backend（经 link/产物） | 22 个 legacy 名称的唯一 wire 联合（`:475`）；`paramsVersion` 是 envelope/行格式（`:1762`） |
| `modeling/feature.ts` | 1,624 行 | schema-only `FeatureDefinition`/`FeatureInstance`/`OpDefinition` 契约与纯 parser | `feature-executor.ts`、`direct-edit.ts`（类型/参考） | `FeatureDefinition` 有 schema 引用、inputs/outputs、evaluator 引用、migrations、conformance **与 `provenance`（trust/recipe/签名/撤销，`:98-117,216-227`）**；无具体 params schema/form/AI/DSL |
| `src/generated/feature-manifest.json` | 21 entries / 80,043 canonical bytes | 生成 shadow manifest（当前唯一 checked-in 生成物） | 仅 shared 测试/运行时 parser | 21 条，`mode:"shadow"`、`frozen 0/21`、`manifestHash:92a22c…`（`:5,7,10,12`）；全部 `paramVersion:0` |
| `modeling/feature-manifest-runtime.ts` | 2,813 行 | manifest 严格 parser/校验/canonical hash/握手 | 内部 `feature-definition-v1.ts`/`feature-port-read.ts` 导入 + 测试（无产品路径） | 文件头自述“registry 仍是 authoring source”与“不是第二 authoring source”（`:33-44`）；内部未从 barrel 导出（`:38-39`） |
| `modeling/feature-definition-v1.ts` | 1,081 行 | manifest → `FeatureDefinitionV1`/`OpDefinitionV1` 的未接线 projection | **0 产品路径消费者**；仅 `feature-port-read.ts` 导入类型（内部 test-only） | 文件头 “internal, not wired”（`:1-12`）；`FeatureDefinitionV1` 在 `:221-237`；projection 在 `:868/881/974` |
| `modeling/feature-params-schema.ts` | 1,259 行 | 对 manifest `entry.paramsSchema` 的 JSON Schema 子集校验 | 仅测试 | 文件头称 schema authority 是生成 manifest（`:5-12`）；`validateFeatureParamsAgainstEntry` `:1164` |
| `opDsl.ts` | 约 400 行 | FeatureOp 文本 DSL 双向序列化 | 包根导出 | `FEATURE_TYPES` 手写 22 项（`:62-70`）；注释承认“长期目标：由单一 schema 生成”（`:59-61`） |
| `modeling/gs-feature-spi.ts` | 1,325 行 | GS 21 特征 SPI 字段表/引脚/严格解析 | `gsFeatureSpi` 命名空间导出，无运行时 | 文件头称字段表“derived 1:1 from generated manifest”（`:13-21`），实际 21 张表手写；`paramsVersion:0`（`:78,681`）；21 类型（`:529-551`） |
| `modeling/gs-protocol.ts` | 4,121 行 | `GsFeatureOpV2`（`feature` op） | shared 契约，无 runtime | `GsFeatureOpV2` `:1668-1679`，携带 `featureType`/`paramsVersion`/`paramsSchemaId`/materialized params |
| `modeling/feature-executor.ts` | 3,074 行 | ordered-history reference evaluator | 经 `modeling/index.ts:958` 的 `export *` 暴露；`direct-edit.ts` 导入类型 | 文件头自述“No production write path may depend on this module”（`:6-15`）；evaluator id `:93`；planDigest `:1952` |
| `modeling/history-contract.ts` | 2,203 行 | canonical history row/definition pin | 多个 shared 模块 | `HistoryRowDefinitionRef.interfaceId + FeatureVersionPin`（`:302-305`）；`HistoryRow.inputs/outputs`（`:369-383`） |
| `modeling/history-schema.ts` | 1,161 行 | port 角色/legacy main/legacy 行投影 | 多个 shared 模块 | `HISTORY_PORT_ROLES`（`:108`）、`LEGACY_MAIN_PORT_ID`（`:126`）；手写 legacy plane 映射 `cPlane/plane/datumPlane → rowKind plane`（`:931-943`） |
| `modeling/feature-port-read.ts` | 1,135 行 | 内部 port 读投影（test-only） | 0（未导出） | 明确“Definition authority stays S5-03 `FeatureDefinitionPortV1`”（`:20-32`），即 port 定义权威仍在未接线 projection |
| `apps/web/.../FeatureDialog.tsx` | 9,245 行 | 手写特征编辑表单 | 产品 UI | 按 `featureType` 手写分支（`:988,1243,1303-1339` 等）；无 `feature-manifest` import；`getFeatureFormModel` 无消费者（§2.4） |

### 2.2 事实：当前不是“一个定义源”，而是四层并存

| 层 | 文件/产物 | 持有的定义数据 | 缺什么 | 是否产品权威 |
|---|---|---|---|---|
| A 契约型 | `modeling/feature.ts:216-227` | `interfaceId`、`FeatureVersionPin`、params schema 引用、inputSpecs（query capability/selection）、outputSpecs（port/kind/bodySet/revision）、evaluator id+version、migrations、conformance | 具体 params JSON Schema、默认值、form、AI spec、tool/capability、legacy 别名、DSL 元数据 | 否（reference/contract only） |
| B 生成 shadow | `src/generated/feature-manifest.json` + `feature-manifest-runtime.ts` | 21 个 legacy entry 的 params schema/form/inputs/outputs/structuralKeys/evaluatorKey/risk/HITL/toolSpec/aiSpec/capability/tests | `definitionVersion`、evaluator version、canonical interfaceId、mutations/conformance 语义；`paramVersion:0`；全部单 `main`/risk safe/HITL none | 否（shadow；无运行时消费者） |
| C 未接线 projection | `feature-definition-v1.ts` | 从 B 投影出的 `FeatureDefinitionV1`/`OpDefinitionV1`（featureType/paramsVersion/paramsSchemaId/evaluatorKey/ports/structuralKeys/toolSpec） | form/AI/migrations/evaluator version/canonical 别名；无 barrel 导出、无产品路径消费者（仅 `feature-port-read.ts` 类型导入） | 否（internal, not wired） |
| D 手写表 | `LubanFeatureType` 22（RPC `:475`）、`opDsl.FEATURE_TYPES` 22（`:62-70`）、GS SPI 21 表（`:529-551,693`）、overlay 21（`docs/parity/feature-manifest-overlay.json`）、web 表单、`history-schema` plane 映射（`:931-943`） | 名称联合/字段表/表单分支/rowKind 映射 | 无统一版本、无一致性证明、彼此计数不同 | 部分（wire/UI 实际使用） |

**结论（事实）**：当前所谓 “FeatureDefinition” 是**四层并存**，其中 B/C 是 shadow/未接线，
D 是产品实际消费的 wire/UI 手写表；没有任何一层同时具备“可执行、可生成、被产品消费”。
这正是 DR-1 要消除的三源/多源状态。

### 2.3 计数事实：21 / 22 / 17 并存

| 面 | 计数 | 证据 |
|---|---:|---|
| wire `LubanFeatureType` | **22** | `LubanFeatureRpcInterface.ts:475`（含 `twistExtrude`） |
| `opDsl.FEATURE_TYPES` | **22** | `opDsl.ts:62-70`（与 RPC 联合全量对齐，含 `twistExtrude`） |
| manifest entries | **21** | `generated/feature-manifest.json:10`（缺 `twistExtrude`） |
| GS SPI feature types / 字段表 | **21** | `gs-feature-spi.ts:529-551,693`（无 `twistExtrude`） |
| overlay types | **21** | `docs/parity/feature-manifest-overlay.json`（`reviewStatus:"shadow-draft"`，`frozen:0/21`，无 `twistExtrude`） |
| registry F1 行 | **33** | `docs/parity/part-studio-interface-registry.json`（126 行 = 122 非 X + 4 X；F1=33；全部 `paramsVersion:0`、`definitionVersion:0`、`ports:[]`） |
| capability ledger 可执行特征 | **21 partial + 1 planned** | §2.4 的 `verify-feature-platform-consistency` 输出（`twistExtrude` 为 `planned`） |
| R0 目标 canonical definitions | **17** | R0 §3：16 个 F1 映射定义 + `twistExtrude`；5 个重复名称并入 4 个定义 |
| R0 目标 legacy 映射 | **22** | 同上 |

**事实**：21（manifest/GS）与 22（wire/opDsl）的差集是 `twistExtrude`；17 是目标 canonical
计数，当前**不存在**于任何代码/生成物。

### 2.4 只读运行观察（2026-12-14，当前树；不是 R1-4 证据）

以下命令只读运行、未写入仓库；结果仅用于描述当前基线，不能当作 R1-4 的 PASS 或完成声明。

| 观察 | 结果 |
|---|---|
| `node scripts/generate-feature-manifest.mjs --check --json` | `status:"in-sync"`；`manifestHash:sha256:92a22c1764cb9b7db4e599d0b06e915a2d2e408079febd1c48d1f647dc1d0f17`；artifactErrorCount 0 |
| `node scripts/generate-feature-manifest.mjs --vector v2-shadow` | manifestHash `92a22c…`；canonicalInputSha256 同值；canonicalByteLength 80,043；entryCount 21；frozenCount 0 |
| `node scripts/shadow-feature-manifest.mjs` | `Handwritten LubanFeatureType: DRIFT (22)`；`Handwritten opDsl.FEATURE_TYPES: DRIFT (22)`；`extra=[twistExtrude]`；commandId casing 警告（booleanAdd/booleanBodies/booleanSubtract/cPlane/faceExtrude/featureMirror/featurePattern/moveFace/splitPart）；`Result: IN SYNC`（shadow 非阻断） |
| `node --test scripts/feature-manifest/feature-manifest.test.mjs` | **39 tests / 33 pass / 6 fail**：`21/21 FeatureType set matches the handwritten union and opDsl list`、`anchor uses the frozen interfaceVersion and shared package version`、`golden vector v2-shadow…`、`golden vector v2-enforce…`、`CLI vector commands reproduce the golden records`、`shadow diff reports in-sync…` |
| `node scripts/verify-feature-platform-consistency.mjs` | `PASS`（0 errors / 2 warnings / 7 info）；warning：`CAPABILITY-LEDGER.md` 与 JSON 不同步、`PartStudio/extrude` 的 `evidenceStatus:"live-required"`；info 明确 `FeatureFormModel/getFeatureFormModel has no consumer outside its RPC declaration/tests; manifest-driven form consumption remains open (S5-08)` |
| naming baseline | `feature-definition-v1.ts` V1=49；`feature-manifest-runtime.ts` V1=106/V2=5；`generated/feature-manifest.json` V2=1（`hashNormalization` 字符串）；`feature.test.ts` V1=2/V2=2；`opDsl.test.ts` V1=7/V2=3 |
| 未执行 | shared build/typecheck/vitest；web build；私有 backend 配对；真栈 E2/E3；release 门。不得写 PASS |

### 2.5 关键事实（file:line）

1. **wire 联合 22**：`rpc/LubanFeatureRpcInterface.ts:475`。
   22 个值：`extrude`、`booleanAdd`、`booleanSubtract`、`fillet`、`chamfer`、`shell`、
   `revolve`、`loft`、`sweep`、`mirror`、`pattern`、`featurePattern`、`featureMirror`、
   `booleanBodies`、`hole`、`cPlane`、`faceExtrude`、`transform`、`splitPart`、`moveFace`、
   `draft`、`twistExtrude`。
2. **FeatureParams 21 联合**：`rpc/LubanFeatureRpcInterface.ts:1652`（21 个 params 接口）。
   `FeatureOp` 的 `insertFeature.paramsVersion?: 1|2`（`:1689`）与 `updateParams`
   （`:1697`）是 **params 行格式**，不是定义版本；`FeatureTreeEntry.paramsVersion?: 1|2`
   注释明确“行级 params 代际；缺省旧内联 v1，2=ParamsEnvelope v2”（`:1762`）。
   `modeling/params.ts:1867-1873` 的变量行 reader 同样只接受 1/2，进一步证明
   `paramsVersion` 是格式/行版本，不是 definition/params schema 版本。
3. **FeatureFormModel 是第二套 form 形状**：`FeatureFormFieldKind` 为
   `number/json/boolean/edgeRefs/faceRefs/readonlyText`（`:1832`），`FeatureFormModel`
   `Record<string, {fields: FeatureFormField[]}>`（`:1836`），RPC 方法
   `getFeatureFormModel`（`:3192`）；**无 web 消费者**（§2.4）。manifest form 只有
   `number/boolean/string`（`feature-manifest-runtime.ts:291`），且 21 条全部 `preview:"none"`。
4. **manifest entry 缺 definitionVersion/evaluator version**：
   `FeatureManifestEntryV1` 只有 `type/source/paramVersion/paramsSchema/formSchema/inputs/
   outputs/structuralKeys/evaluatorKey/preview/risk/hitl/toolSpec/aiSpec/capability/i18nKey/tests`
   （`feature-manifest-runtime.ts:364-382`）；`evaluatorKey` 是字符串，无版本。
5. **manifest 当前全部单输出/低风险**：21 条 outputs 均为 `{portId:"main", kind:"body",
   cardinality:"one"}`（`cPlane` 为 `main:plane:one`）；`risk` 全 `safe`、`hitl` 全 `none`、
   `preview` 全 `none`；inputs 的 `source` 全为 `param`；form 字段 kind 仅
   `number/boolean/string`；migrations 空；sketchManifest `not-frozen`/51 interfaces
   （`generated/feature-manifest.json` 观察）。
6. **manifest 是 shadow 且 hash 未进冻结矩阵**：artifact `_generated.mode:"shadow"`（`:5`）、
   `manifestHash`（`:7`）、`entryCount:21`（`:10`）、`frozen.count:0`（`:12`）；
   `contract-freeze.json` **无** `manifest` 段，`INTERFACE-FREEZE-MATRIX.md` 无 golden hash 行；
   ADR-MAP-20 要求的冻结位置尚未落地（见 §2.6 C-5）。
7. **golden vectors 与 artifact 漂移**：`scripts/feature-manifest/golden-vectors.json:4-13`
   的 `v2-shadow.manifestHash` 仍是 `sha256:b62887…`，而当前 artifact/生成器输出是
   `sha256:92a22c…`；`feature-manifest.test.mjs` 的 anchor 测试仍硬编码 `1.91.0`
   （`:244-251`），当前 `interfaceVersion` 是 1.95.0（`LubanFeatureRpcInterface.ts:3084`）。
8. **`feature-definition-v1.ts` 未接线**：文件头 “internal, not wired”（`:1-12`）；
   `FEATURE_DEFINITION_V1_SCHEMA_VERSION='feature-definition/1'`（`:86`）；
   `FeatureDefinitionV1` 只含 `featureType/paramsVersion/paramsSchemaId/evaluatorKey/
   risk/hitl/opIdShape/inputs/outputs/structuralKeys/legacyMainPort/capability/toolSpec`
   （`:221-237`）；测试明确它“not re-exported from the modeling barrel or the package root”
   （`feature-definition-v1.test.ts:818`）；无产品路径消费者，仅 `feature-port-read.ts`
   导入两个类型（内部 test-only）。
9. **manifest runtime 是生成物 parser，不是定义源**：文件头称 registry 仍是 authoring source、
   本模块不是第二 authoring source（`:33-44`）；entry 白名单/严格解析从 `:364` 起；
   `validateFeatureManifestArtifact` `:2461`；`parseFeatureManifestArtifact` `:2549`。
10. **手写白名单/表仍在生产路径**：`opDsl.ts:62-70` 手写 22；
    `gs-feature-spi.ts:529-551` 手写 21 类型、`:693` 手写 21 entries；
    `feature-manifest/core.mjs:54-76` 手写 `SUPPORTED_FEATURE_TYPES` 21；
    overlay 手写 21 类型。`feature-manifest/core.mjs:887` 强制 overlay 恰 21 类型。
11. **`feature.ts` 的 `FeatureDefinition` 不是可执行单一源**：`FeatureVersionPin`
    只有 `paramsVersion/definitionVersion`（`:75-78`），没有 `paramsSchemaVersion/Id`/
    format 区分；`FeatureDefinition` 无具体 params schema/form/AI/DSL（`:216-227`）；
    被 `feature-executor.ts`/`direct-edit.ts` 作为参考类型使用，但生产 evaluator 不在 shared。
12. **reference executor 被 production barrel 导出**：`modeling/index.ts:958`
    `export * from "./feature-executor.js"`；文件头又声明不得被生产写路径依赖（`:6-15`）。
    R1-4 不改变这一边界（R1-2 负责移出）。
13. **legacy 读名比 22 更宽**：`history-schema.ts:931-943` 手写
    `["cPlane","plane","datumPlane"] → rowKind 'plane'`；`datumPlane` **不在** 22 个
    `LubanFeatureType` 中，说明旧文档读面还需要额外的只读别名（§4.4）。
14. **产品表单仍手写**：`FeatureDialog.tsx` 9,245 行，按 `featureType` 分支
    （`:988,1243,1303-1339` 等），无 manifest 驱动；`getFeatureFormModel` 无消费者
    （§2.4）。R1-4 只生成 form schema，不替换 UI（R3）。

### 2.6 与既有文档的冲突/缺口（只读登记，本切片不裁决）

| # | 冲突/缺口 | 位置 | 本文件处置 |
|---|---|---|---|
| C-1 | ADR-MAP-20 MF-A 规定“registry 是 authoring source；manifest 是 21 类型生成投影；overlay 是受评审 authoring 层”；R1-4/DR-1 要求 definition-first 单一可执行源 | `ADR-MAP-20-feature-manifest-2026-12-07.md:44-66`；`ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md:82,113` | 本 AIRR 按 definition-first 起草；ADR-MAP-20/ADR-FT-04 需正式 amend/supersede（§10 D-R14-1） |
| C-2 | Owner 2026-12-14 记录“接受 definition-first”；同一周派工文档仍把“FeatureDefinition 来源”列为需要 Owner 决策；ADR §5 也列为未决 | `OWNER-AUTHORIZATION-2026-12-13.md:95-99`；`TEAM-DISPATCH-SKETCH-CONSTRAINTS-FEATURES-2026-12-14.md:101`；`ADR-SINGLE-TRACK...md:140-143` | 本文件把 definition-first 作为**推荐方向**，不当作已签决策；D-R14-1 仍请求 Owner/ARB 正式确认 |
| C-3 | `INTERFACE-FREEZE-MATRIX` 的 1.95.0 行同时出现“已 push/发布公开预览候选”与“未发布/未启用”两类叙述；AIRR-R1-1a 头部称已批准实现（起草时快照） | `INTERFACE-FREEZE-MATRIX.md:31`；`AIRR-R1-1A...md:1-23` | **A0 已于 2026-12-14 更正**为：1.95 已 push 并发布 Pre-release 候选（非生产）、CCB/ARB signed X-43；本文件只引用代码事实 `interfaceVersion 1.95.0` |
| C-4 | manifest 生成测试仍锚定 1.91.0，artifact/golden vector 已漂移到 1.95.0/92a22c | `scripts/feature-manifest/feature-manifest.test.mjs:244-251,562-583`；`golden-vectors.json:4-13` | 登记为 known-red（§7.9）；R1-4 实现必须改为从 contract-freeze 动态取 anchor，并有意更新 golden |
| C-5 | ADR-MAP-20 要求 manifest 冻结在 `contract-freeze.json` 顶层 `manifest` 段；实际无该段，矩阵无 golden hash | `ADR-MAP-20...md` §1“冻结位置”；`contract-freeze.json` 仅有 `contracts[]` | R1-4 在 §5.3 要求补冻结入口；不在本文件伪造 hash |
| C-6 | R0 说 `cPlane → plane` 是 rowKind/命名映射“不是第二定义”，但 17 = 16 F1 + twistExtrude 的计数只有把 `plane` 计入 16 个 F1 定义才成立 | `R0-ALLOWLIST...md:66-73`；`FEATURE-AUDIT...md:21-24`；`history-schema.ts:931-943` | 本文件按“`plane` 是一个 canonical definition（rowKind=plane），`cPlane` 是 legacy wire 名”计数；D-R14-4 请求 ARB 确认 |
| C-7 | `feature-manifest-runtime.ts` 称 registry 仍 authoring source；`feature-definition-v1.ts` 称 generated manifest 是唯一 projection input；`gs-feature-spi.ts` 称字段表 derived 1:1 from manifest，但实际手写 | 三个文件头 `:33-44`、`:1-12`、`:13-21` | 本文件把它们统一为“单一 authored source + 生成物 + parser”；以 §4.5 的生成链消除自相矛盾 |
| C-8 | **manifest `paramsSchema` 是 shadow，字段名与真实 `FeatureParams` 不符**（`creationType/profiles/endOffset` vs `profile/distance/sketchId`），且生成器注入 required `paramsVersion` | `feature-manifest.json:1273-1300`；`LubanFeatureRpcInterface.ts:624-642`；`core.mjs:1297-1315` | **已知重大缺口**：禁止逐字迁移；source 从真实 params/backend zod 重新 authoring，paramsSchemaVersion 只作元数据；D-R14-7 + §7.1 parity 测试 |

---

## 3. 复用决策矩阵

### 3.1 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | 无 FeatureDefinition/manifest 同类 API | 无 | — | 不适用；不回写 iTwin 内建 |
| luban-cad/packages/editor | 无定义/表单/DSL 元数据 | 无 | — | 不适用 |
| luban-cad/packages/viewer | 无定义消费者 | 无 | — | 不适用 |
| luban-cad/packages/shared | FeatureDefinition/manifest/opDsl/GS/params schema | 本文 §2 所列模块 | `src/modeling/*`、`src/generated/*` | **复用并收敛**（不是新建第二套） |
| 私有 backend / modeling-server | Feature registry/zod/evaluator/FeatureOp handler | `link:` 消费 shared；源码不在公共仓 | 类别级 | R1-4 只生成契约；backend 配对消费，R2 接 evaluator |
| 私有 backend / webhook-agent | 无 | — | — | 不适用 |
| imodel-native | 无 | — | — | 不适用 |
| imodelhub-services | 无 | — | — | 不适用 |
| 官方 clients/BisSchemas | 无 | — | — | 不适用 |
| Onshape Help/live | 特征语义/变体/默认值参考 | 只作规格/证据 | `docs/research/onshape-help-analysis/` | 参考，不复制实现 |
| docs/parity registry/overlay | 接口身份/证据/验收/执行元数据 | 126 行 registry + 21 类型 overlay | `docs/parity/*` | **可复用为 traceability crosswalk，不作为运行时定义源**（D-R14-1） |

### 3.2 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 可执行定义类型 | `feature.ts` 的 `FeatureDefinition` | 中（缺具体 schema/form/AI/别名） | **扩展为唯一 canonical `FeatureDefinition`**，`feature.ts` 重导出；不新建同名第二类型 | 已有 interface/version/input/output/evaluator/migration/conformance 骨架 | 本仓 MIT |
| 具体 params schema/form/AI/tool/capability | 真实 `FeatureParams`/backend zod + overlay 的 tool/capability 元数据 | 中（manifest schema 为 shadow，不可作 wire） | **从真实 `FeatureParams`/backend zod 重新 authoring**；overlay 只迁 execution 元数据；**不得把现 manifest 的 `paramsSchema` 逐字迁移为可执行 wire schema** | 现 manifest 参数名与 wire 不符（`creationType/profiles` vs `profile/distance`），逐字迁移会拒绝真实 params | 本仓 MIT |
| manifest 生成/hash/握手 | `scripts/feature-manifest/core.mjs`、`feature-manifest-runtime.ts` | 完整 | **复用 canonical JSON/hash/严格 parser/握手；生成器改为读定义源** | 现有 hash 算法、golden、失败码已测试；避免第二 hash 实现 | 本仓 MIT |
| 参数 schema 校验 | `feature-params-schema.ts` | 完整（JSON Schema 子集） | **复用为生成 schema 的唯一运行时校验器**；不生成第二 validator 语义 | 已支持严格 subset/unknown-key/const/min/max/items | 本仓 MIT |
| 未接线 projection | `feature-definition-v1.ts` | 仅测试 + `feature-port-read.ts` 类型导入 | **不保留为第二源；由 canonical `feature-definition.ts` 替代并删除** | 它只是 manifest 的再投影，且缺 form/AI/migrations/evaluator version | 本仓 MIT |
| DSL 白名单 | `opDsl.ts` 的 parser/round-trip | 完整 | **复用 parser；`FEATURE_TYPES` 改为生成 alias 白名单** | 保留 DSL 语法/wire；只消除手写表 | 本仓 MIT |
| GS SPI 字段表 | `gs-feature-spi.ts` 的 closed set/字段 kind/严格解析 | 完整 | **复用 schema/parser；21 张表与 pins 改为生成物** | 表语义已定义（SPI v1）；只改变数据来源 | 本仓 MIT |
| 表单字段形状 | RPC `FeatureFormField`（number/json/boolean/edgeRefs/faceRefs/readonlyText）+ manifest form 标量字段 | 中 | **合并为一个 form schema 词表**；生成物供 R3 使用，R1-4 不接 UI | 避免 manifest form 与 `FeatureFormModel` 两套字段词汇 | 本仓 MIT |
| 版本 pin | `FeatureVersionPin`（`paramsVersion`+`definitionVersion`） | 低（语义混用） | **按 §4.7 拆成语义字段**；与 R1-2 `HistoryRowDefinitionRef` 协调 | 消除 DR-4 的 `paramsVersion` 多义 | 本仓 MIT |
| registry/overlay | `docs/parity` 126 行 + 21 类型 overlay | 文档/证据层 | **降为 traceability crosswalk；不再作运行时源**（D-R14-1） | registry 无具体 params schema/evaluator/form/AI，且全 `paramsVersion:0`、0 ports | 本仓 MIT |
| iTwin/editor 既有 API | — | 无同类 | **不适用/不复用** | 定义/表单/DSL 是产品契约 | — |
| 私有 backend registry/zod | 私有仓 | 类别级 | **R1-4 生成共享产物；backend 配对消费/生成 zod** | 公共仓不新建 handler、不写私有路径 | 私有 |
| Onshape 参考 | Help/live | 语义参考 | **只作规格**，不复制实现 | 参考实现是规格，不是素材 | — |

**规则**：本切片不新建第二套定义/表单/DSL/GS 模型；所有“新形状”都是把现有重复形状
合并为单一 canonical 名称，并把数据搬入唯一 authored source。

---

## 4. 目标设计

> 以下为**建议目标（Target）**，不是已批准接口；§10 决策通过后才可作为实现依据。
> 所有新名称均为 canonical，不带 V1/V2/V3 代际后缀；`legacy` 仅表示 wire/旧文档读面。

### 4.1 单一源与模块划分（目标态）

| 模块/产物 | 角色 | 内容 |
|---|---|---|
| `src/modeling/feature-definition/source.json`（唯一 authored source） | **唯一手写定义数据** | 17 个 canonical definitions（含 21 个 variants）+ 22 个 legacy aliases；每项含下列 §4.2 字段；source schema 自描述 |
| `src/modeling/feature-definition/source.schema.json` | source 的自校验 schema | 只允许已知字段；未知/重复/缺失 fail-closed |
| `modeling/feature-definition.ts` | **唯一 canonical 运行时类型/parser** | `FeatureDefinition`、`FeatureDefinitionAlias`、`FeatureType`（canonical 17）、`LegacyFeatureType`（22）、`FeatureVersionPin`、严格 parser/validator；`feature.ts` 从这里重导出定义类型 |
| `src/generated/feature-definition-registry.generated.ts` | 生成物 | `FEATURE_DEFINITIONS`（17）、`FEATURE_VARIANTS`（21）、`FEATURE_DEFINITION_ALIASES`（22）、`FEATURE_TYPES`（22 legacy wire）、`CANONICAL_FEATURE_TYPES`（17），全部 `as const` + source hash |
| `src/generated/feature-params-schemas.generated.ts` | 生成物 | 21 个严格 params JSON Schema + 每 variant 的 `paramsSchemaId`/版本；供 `feature-params-schema.ts` 校验 |
| `src/generated/feature-forms.generated.ts` | 生成物 | 21 个 variant form schema；字段 kind 复用统一词表（§3.2） |
| `src/generated/feature-ai.generated.ts` | 生成物（**executable AI registry**） | 仅 implemented 20 variants/21 aliases 的 AI/MCP tool spec（`toolName`/`descriptionKey`/`dslEligible`/`exampleOps`/risk/HITL）；planned `twistExtrude` **不进入该文件**；其定义侧 AI 元数据留在 definition registry，且不得 `dslEligible:true` |
| `src/generated/feature-opdsl.generated.ts` | 生成物 | alias 白名单（22）；`opDsl.ts` 只 import，不再手写 |
| `src/generated/feature-gs-spi.generated.ts` | 生成物 | 21 个 implemented alias 的 GS 字段表/pins/输出映射；planned `twistExtrude` 不进入 GS |
| `src/generated/feature-manifest.json` | 生成物（兼容/追溯投影） | 由同一 source 生成的 **21 implemented entries**（runtime 严格期望 21）；22 个 legacy alias 只存在于 canonical alias registry/opDsl；planned twist 不进入 manifest；只用于 traceability/现有测试，不是第二源 |
| `modeling/feature-manifest-runtime.ts` | 生成物 parser | 保留现有严格 parser/canonical hash/握手；输入来自生成 artifact；不持有定义数据 |
| `modeling/feature-params-schema.ts` | 生成 schema 校验器 | 复用现有严格子集；输入来自生成 schema |
| `modeling/gs-feature-spi.ts` | 生成表消费者 | closed set/字段 kind/严格解析保留；表数据来自生成物 |
| `modeling/feature-port-read.ts` | port 读投影 | 改为引用 canonical `FeatureDefinition` 的 ports；不再是 `FeatureDefinitionPortV1` 的别名 |
| `modeling/feature-definition-v1.ts` | **删除** | 被 `feature-definition.ts` + 生成 registry 取代；测试同步删除/重写 |
| `modeling/history-schema.ts` 的 legacy plane 映射 | 只读适配 | 改为从生成 alias 表的 `rowKind` 投影读取；`datumPlane` 进入只读 legacy alias 表 |

依赖方向（单向，无循环）：

```
source.json
  ├─ generator (scripts/feature-definition/*)
  │    ├─ generated TS/JSON (params/forms/AI/DSL/GS/registry/manifest)
  │    └─ source hash / golden hash
  ├─ feature-definition.ts (运行时 parser；不 import generated)
  └─ generated registry (import 运行时类型；不反向 import source)

opDsl.ts / gs-feature-spi.ts / feature-manifest-runtime.ts / feature-params-schema.ts
  └─ 只 import generated 数据 + 运行时 parser，不 import source.json
```

**生成器不得 import `@luban-cad/shared` 运行时，也不得 import 生成物**；它只读
source.json + source schema +（只读）contract-freeze anchor。生成物可以 import 运行时
类型；运行时 parser 不 import 生成物，避免“生成物 → 运行时 → 生成物”循环。

**既有 V1 类型名的处置**：`feature-manifest-runtime.ts`/`feature-params-schema.ts` 仍保留
现存的 `FeatureManifest*V1`/`FeatureParamsSchema*V1` 类型名；它们是 R0 allowlist 的现存
债务，不是 R1-4 新增，R1-5 统一去代际。R1-4 **不得新增任何 V1/V2/V3 标识符/文件**；
删除 `feature-definition-v1.ts` 的 49 个 V1 token 是净减少项。

### 4.2 `FeatureDefinition` 目标 schema（建议）

```ts
// canonical 定义身份：稳定 interfaceId（与 registry 的 PartStudio/* 对齐）
interface FeatureDefinition {
  readonly interfaceId: string;                 // e.g. "PartStudio/extrude"
  readonly definitionVersion: number;           // >= 1；家族可执行语义变化才 bump
  readonly rowKind: "feature" | "plane";        // cPlane -> "plane"
  readonly titleKey: string;                    // i18n，不放用户可见文案
  readonly descriptionKey: string;
  readonly provenance: FeatureDefinitionProvenance; // 保留 feature.ts 现有 trust/recipe/签名/撤销语义
  readonly variants: readonly FeatureDefinitionVariant[]; // 1..N；见下方说明
}

// 可执行单元：一个 definition 的某个参数/求值变体；legacy alias 落到 variant
interface FeatureDefinitionVariant {
  readonly variantId: string;                   // "default" | "face" | "profile" | "bodies" | ...
  readonly paramsSchemaVersion: number;         // >= 1；该变体参数形状变化才 bump
  readonly paramsSchemaId: string;              // 生成 URN，含数值版本，无 V1/V2 后缀
  readonly paramsSchema: FeatureParamsSchema;   // §4.2.1；允许受控 union 表示互斥 payload
  readonly defaults: Record<string, JsonValue>; // 仅声明默认；运行时不重复写
  readonly form: FeatureFormSchema;             // §4.2.2
  readonly ai: FeatureAiSpec;                   // §4.2.3

  readonly inputs: readonly FeatureInputDefinition[];   // §4.2.4
  readonly outputs: readonly FeatureOutputDefinition[]; // §4.2.5
  readonly structuralKeys: readonly FeatureStructuralKey[];

  readonly evaluator: { readonly evaluatorId: string; readonly evaluatorVersion: string } | null;
  // null 仅允许 availability:"planned"；implemented 必须非 null，不得伪造。
  readonly migrations: readonly FeatureMigrationRef[];
  readonly conformance: { readonly status: "not-run" | "partial" | "pass" | "fail"; readonly evidenceRef?: string };
  readonly availability: "implemented" | "planned" | "blocked"; // 能力门，不冒充 full

  readonly risk: "safe" | "destructive";
  readonly hitl: "none" | "preview+confirm";
  readonly preview: "none" | "shadow";
  readonly capability: { readonly key: string; readonly featureFlag?: string };
  readonly toolSpec: {
    readonly commandId: string;
    readonly toolId?: string;
    readonly ribbonGroup: string;
    readonly iconKey?: string;
  };
  readonly i18nKey: { readonly label: string; readonly description?: string };
  readonly tests: readonly FeatureTestRef[];
}

// 参数 schema 产物：普通严格对象，或受控 union（用于 SweepParamsBySketch |
// SweepParamsByPath 这类互斥 payload）。union 不是任意 oneOf/anyOf；validator 必须
// 扩展为“恰好一个 alternative 匹配”，零/多匹配都 fail-closed。
type FeatureParamsSchema =
  | StrictJsonSchema
  | { readonly kind: 'union'; readonly alternatives: readonly StrictJsonSchema[]; readonly match: 'exactly-one' };

interface FeatureDefinitionAlias {
  readonly featureType: LegacyFeatureType;      // 22 wire 字符串之一
  readonly interfaceId: string;                 // 必须指向上述 17 个之一
  readonly variantId: string;                   // 必须指向该 interfaceId 的 variants 之一
  readonly selector?: {
    readonly operation?: "unite" | "subtract" | "intersect";
    readonly scope?: "profile" | "bodies" | "body" | "feature";
    readonly profileSource?: "sketch" | "face";
    readonly rowKind?: "plane";
  };
  readonly deprecatedForAuthoring: true;         // 新代码/AI 用 canonical interfaceId
  readonly wireAccepted: true;                  // FeatureOp 直到 2.0 paired rename 仍接受
  readonly noteKey?: string;                    // 旧文档/迁移说明（i18n key）
  // 受控 per-legacy 执行覆盖：不改变 variant 的 params schema，但保留
  // booleanAdd/booleanSubtract 等不同 evaluator/tool/capability/AI 元数据。
  readonly executionOverrides?: {
    readonly evaluator?: { readonly evaluatorId: string; readonly evaluatorVersion: string };
    readonly toolSpec?: Partial<FeatureDefinitionVariant["toolSpec"]>;
    readonly capabilityKey?: string;
    readonly aiToolName?: string;
    readonly aiDescriptionKey?: string;
    readonly i18nKey?: FeatureDefinitionVariant["i18nKey"];
    readonly tests?: FeatureDefinitionVariant["tests"];
    readonly risk?: FeatureDefinitionVariant["risk"];
    readonly hitl?: FeatureDefinitionVariant["hitl"];
    readonly preview?: FeatureDefinitionVariant["preview"];
  };
}
```

**alias 执行覆盖规则**：variant 持有默认执行元数据；alias 的 `executionOverrides` 逐字段
替换，生成物必须输出每个 alias 的 **effective** evaluator/toolSpec/capability/AI
（含 descriptionKey）/i18n/tests/risk/HITL/preview 元数据并逐项校验。`booleanAdd` 与
`booleanSubtract` 共享 `profile` variant，但必须有不同的 evaluator/tool/capability/AI
描述/i18n/tests（以 overlay/manifest 现状为准）；缺失/冲突/两个 alias 静默变成相同执行
元数据 → fail-closed。不得为了 21 variants 丢掉 22 个 legacy 的执行差异，也不得把
override 写成第二份手写表。

**只读 legacy 别名（不计入 22）**：`datumPlane` 等旧文档读名使用单独的
`READONLY_FEATURE_ALIASES: readonly ReadOnlyFeatureAlias[]`（字段
`readName/interfaceId/variantId/rowKind`），不进入 `LegacyFeatureType` wire 联合、
不进入 22/22 authoring 计数、不接受新写；parser 只读解码。

**为什么必须显式 variants**：合并的 legacy 名称在 wire 上仍是不同 params 形状：
`ExtrudeParams` 与 `FaceExtrudeParams`、`BooleanParams` 与 `BooleanBodiesParams`、
`PatternParams` 与 `FeaturePatternParams`、`MirrorParams` 与 `FeatureMirrorParams`
（`LubanFeatureRpcInterface.ts:624,1437,859,838,1138,1251,1107,1300`）。
`feature-params-schema.ts`
的严格子集**不支持 `oneOf`/`anyOf`**（`feature-params-schema.ts:21-27`），所以一个
无变体的 schema 要么拒绝合法 params，要么被迫放宽 unknown-key（禁止）。因此：
**definition 是 17 个 canonical 家族身份；variant 是该家族的受控参数/求值变体；
22 个 legacy alias 选择 `(interfaceId, variantId)`。** 17/17 指 definition 家族数；
variant 数不强行等于 22，但每个 variant 必须被至少一个 alias 引用，每个 alias 必须
解析到一个 variant（§7.1/§7.2）。

> **`provenance` 不得删除**：现有 `FeatureDefinition` 的 `provenance`（`feature.ts:98-117,216-227`）
> 承载 recipe/agent/external 定义的 trust/signature/revocation 语义；canonical schema 必须保留
> 并从 source 生成/校验。若未来迁移到别的受评审契约，必须先列出消费者/测试并另立 ADR；
> 本切片不得以“扩展”为名静默删除安全契约。
>
> §4.2.1–§4.2.5 的字段均作用于 `FeatureDefinitionVariant`；`FeatureDefinition` 持有
> `interfaceId/definitionVersion/rowKind/titleKey/descriptionKey/provenance/variants`。生成物中
> 每个 variant 是一个可校验的可执行条目；alias 通过 `(interfaceId, variantId)` 选择它。

#### 4.2.1 params schema / defaults / 校验

- 沿用 `feature-params-schema.ts` 既有受支持的 JSON Schema 子集：
  `$id/additionalProperties/const/default/items/maxItems/maximum/minItems/minimum/properties/required/type`
  （`feature-params-schema.ts:74-103`）；新增关键字必须改该白名单 + 测试，不得静默忽略。
- 根 schema 必须 `type:"object"`、`additionalProperties:false`，并**直接校验真实
  `FeatureParams` 形状**；`paramsSchemaVersion` 是 schema 元数据（`$id`/注解/生成物字段），
  **不是 params 内必填字段**。不得为了通过校验给 params 注入 `paramsVersion`；现有
  `FeatureParams` 21 个接口均无该属性，行/信封级 `paramsVersion` 仍保持现有语义。
- 现 manifest 的 `paramsSchema` 是 shadow（`creationType/profiles/endOffset.*` 等与 wire
  不符），**不得逐字迁移**；source 必须从真实 wire params/backend zod 重新 authoring。
  生成器必须产出“接受真实 FeatureParams、拒绝未知键”的 parity 测试；parity 失败即
  fail-closed，不得放宽 `additionalProperties`。
- **必须同批修改的现有校验器**：`feature-params-schema.ts:781-836` 与
  `feature-manifest-runtime.ts:1322-1382` 目前强制 schema 内 `properties.paramsVersion`、
  `required` 与 const；新 source 不注入该字段，必须同步删除这些强制项及其测试
  （`feature-params-schema.test.ts:568-576`），改为 `paramsSchemaVersion`/`paramsSchemaId`
  元数据校验。否则 parity/`--check` 必然失败。
- **manifest runtime 的 union/ID 解析**：`feature-manifest-runtime.ts` 当前只接受
  `type:"object"` schema（`:1320-1397`）和旧 `paramsSchemaId` URN
  `urn:lubancad:feature:<type>:params:v<N>`（`:185,1001-1002,1253-1275`）；新 manifest
  含 sweep `FeatureParamsSchema.kind:"union"` 与新 `<slug>:<variant>:params:<n>` URN。
  必须同批更新 runtime 的 schema 解析（union + exactly-one）与 URN regex/校验、以及
  对应测试；或明确 manifest 不是 canonical schema 投影，禁止声称“同一 source 生成”。
  推荐前者：manifest 使用 canonical schema，runtime 升级为同一 parser。
- **互斥 payload（sweep）**：`SweepParams` 是 `SweepParamsBySketch | SweepParamsByPath`，
  现有 JSON Schema 子集不支持 `oneOf/anyOf`。source 用受控 `FeatureParamsSchema.kind:"union"`
  + `match:"exactly-one"` 表达；`feature-params-schema.ts` 必须扩展为“恰好一个 alternative
  匹配”，零/多匹配 fail-closed。该 validator 扩展是显式契约变更（D-R14-10），必须有
  两种 sweep payload 的 parity/负例；不得退化为放宽 unknown-key 或静默取第一个 schema。
- `defaults` 必须与 schema 的 `default` 一致；生成物不一致即 fail-closed。
- 单位/量纲沿用 params 契约（mm/deg 等），不在此处新造单位系统。
- 条件/互斥（如 sketchId/profile、regions/regionIndex）必须由 source 的显式
  `constraints` 表达，生成器展开为 schema 约束或生成的运行时校验；禁止只写在表单/前端。

#### 4.2.2 form schema

- 统一字段词表：复用 RPC `FeatureFormFieldKind`
  （`number/json/boolean/edgeRefs/faceRefs/readonlyText`，`LubanFeatureRpcInterface.ts:1832`）
  并补 `labelKey/unit/default/min/max/group/readOnlyOnEdit`；不再保留 manifest 的
  `number/boolean/string` 第二套词表。
- 引用类字段（edge/face/region）由 `inputs` 生成，不从 params schema 猜；表单渲染仍归 R3。
- `FeatureFormModel`（RPC 后端计算）标记为 **deprecated read-only**：R1-4 不新增消费者，
  R3 用生成 form schema 替换；删除属 2.0 paired（需 CCB）。

#### 4.2.3 AI spec

- 从 variant 生成 `toolName/descriptionKey/dslEligible/exampleOps`；`dslEligible` 仅当
  `availability:"implemented"` 且 `conformance.status:"pass"` 时为 true（当前 manifest
  21 条全为 false，§2.5）。
- `risk:"destructive"` 必须 `hitl:"preview+confirm"`；生成器拒绝不一致。
- AI/MCP 的工具 schema 与运行时 validator 必须来自同一 params schema；R2 接线前测试
  比较 JSON 结构，不允许手写第二份。

#### 4.2.4 inputs（与 R1-2 `InputEdge` 对齐）

```ts
interface FeatureInputDefinition {
  readonly inputId: string;
  readonly paramKey?: string;                  // 绑定 paramsSchema.properties；可无（纯 query 输入）
  readonly bindingKind: "param" | "feature" | "sketch" | "body" | "port" | "ref" | "none";
  readonly role: string;                       // R1-2 既有 input role 词表
  readonly type: string;                       // 引用的值类型/实体类型
  readonly required: boolean;
  readonly multiplicity: { readonly min: number; readonly max: number | null };
  readonly ordered: boolean;
  readonly onMissingInput: "fail" | "suppress-consumer" | "ignore-optional"; // R1-2 D-R12-2
  readonly queryCapability?: QueryCapabilitySpec;   // 复用 feature.ts 类型
  readonly selectionConstraint?: SelectionConstraintSpec;
  readonly availability: "implemented" | "planned" | "blocked";
}
```

- 没有 `onMissingInput` 隐含默认；canonical parser 必填（与 R1-2 一致）。
- 当前 manifest inputs 全部 `source:"param"`（§2.5 观察）；目标允许 ref/port，但
  `availability != implemented` 的输入不得进入可执行 registry。
- `required:false` 才允许 `ignore-optional`；否则 fail-closed。

#### 4.2.5 outputs（与 R1-2 `OutputPort` 对齐）

```ts
interface FeatureOutputDefinition {
  readonly portId: string;                     // 稳定名；"main" 只作 legacy 兼容端口
  readonly kind: "body" | "sheet" | "curve" | "plane" | "region";
  readonly cardinality: { readonly min: number; readonly max: number | null };
  readonly role: "main" | "additional";        // 复用 HISTORY_PORT_ROLES
  readonly bodySet?: { readonly min: number; readonly max: number | null };
  readonly revisionRule: "increment-per-evaluation" | "content-addressed" | "stable-per-version";
  readonly availability: "implemented" | "planned" | "blocked";
}
```

- 单输出定义必须有恰一个 `role:"main"`；多输出必须显式 port 列表，禁止隐式“唯一/第一个”
  （R1-2 §4.3 规则）。
- `availability != implemented` 的 port 不进入可执行 registry/GS；定义可以声明目标
  （如 `splitPart` 的双输出），但不得据此宣称多输出已支持（能力账本仍 `partial`）。
- `bodySet`/`instancePath` 的持久化归 R1-2/R2；R1-4 只声明定义侧形状。

### 4.3 17 个 canonical definitions（建议）

计数口径：16 个 F1 映射定义 + `twistExtrude`；5 个重复 legacy 名称并入 4 个定义。
`implemented` 指当前能力账本 `partial`（有实现但非 full），不是 R1-4 的完成声明。

| # | canonical interfaceId | 定义类型 | variants（variantId → 参数/语义） | 合并的 legacy 名称 | availability |
|---:|---|---|---|---|---|
| D1 | `PartStudio/extrude` | extrude | `sketch`（ExtrudeParams，profileSource sketch）、`face`（FaceExtrudeParams，profileSource face） | `extrude`, `faceExtrude` | implemented（partial） |
| D2 | `PartStudio/revolve` | revolve | `default`（RevolveParams） | `revolve` | implemented（partial） |
| D3 | `PartStudio/sweep` | sweep | `default`（SweepParams by sketch/path） | `sweep` | implemented（partial） |
| D4 | `PartStudio/loft` | loft | `default`（LoftParams） | `loft` | implemented（partial） |
| D5 | `PartStudio/boolean` | boolean | `profile`（BooleanParams，operation unite/subtract）、`bodies`（BooleanBodiesParams，operation unite/subtract/intersect） | `booleanAdd`, `booleanSubtract`, `booleanBodies` | implemented（partial） |
| D6 | `PartStudio/split` | splitPart | `default`（SplitPartParams；多输出目标为 planned ports） | `splitPart` | implemented（partial） |
| D7 | `PartStudio/hole` | hole | `default`（HoleParams） | `hole` | implemented（partial） |
| D8 | `PartStudio/pattern` | pattern | `body`（PatternParams）、`feature`（FeaturePatternParams） | `pattern`, `featurePattern` | implemented（partial） |
| D9 | `PartStudio/mirror` | mirror | `body`（MirrorParams）、`feature`（FeatureMirrorParams） | `mirror`, `featureMirror` | implemented（partial） |
| D10 | `PartStudio/transform` | transform | `default`（TransformParams） | `transform` | implemented（partial） |
| D11 | `PartStudio/fillet` | fillet | `default`（FilletParams） | `fillet` | implemented（partial） |
| D12 | `PartStudio/chamfer` | chamfer | `default`（ChamferParams） | `chamfer` | implemented（partial） |
| D13 | `PartStudio/shell` | shell | `default`（ShellParams） | `shell` | implemented（partial） |
| D14 | `PartStudio/draft` | draft | `default`（DraftParams） | `draft` | implemented（partial） |
| D15 | `PartStudio/move_face` | moveFace | `default`（MoveFaceParams） | `moveFace` | implemented（partial） |
| D16 | `PartStudio/plane` | plane | `plane`（CPlaneParams；`rowKind: plane`） | `cPlane` | implemented（partial） |
| D17 | `PartStudio/twist_extrude`（建议新增 registry F1 行） | twistExtrude | `default`（TwistExtrudeParams） | `twistExtrude` | **planned** |

**variant 计数**：D1=2、D5=2、D8=2、D9=2，其余 13 个 definition 各 1，共 **21 个
variants**；22 个 alias 中 `booleanAdd`/`booleanSubtract` 共享 `profile` variant，
其余 alias 与 variant 1:1（1 个 alias 可共享 variant，但 variantId 仍必须显式）。
17/17 的“一致”指 17 个 definition 均有 variants 且被 alias 引用；22/22 指 22 个 alias
均有唯一 `(interfaceId, variantId)` 解析。实现 PR 必须输出逐项 mapping golden。

> 注意：目标 **21 variants** 与当前 manifest 21 entries / GS 21 types **不是同一集合**，
> 不能互相当作证据；manifest/GS 的 21 是 legacy 名称面，variants 是 canonical 定义面。

> **C-6 口径**：R0 的 17 = 16 个 F1 映射定义 + `twistExtrude`；D1–D16 即 16 个，D16 的
> `plane` 是其中之一（否则 17 不成立）。`cPlane` 不新增第二定义，只提供
> `rowKind:"plane"` 的 alias。若 ARB 认定 `plane` 仅是 rowKind 而非 definition，
> 则 canonical definitions 变为 16，R1-4 的 17/17 目标、GS 21、registry 计数必须重算
> （D-R14-4）。

### 4.4 22 个 legacy FeatureType → canonical 映射（建议）

| # | legacy `FeatureType`（wire） | canonical `interfaceId` | `variantId` | selector（覆盖 params 公共字段） | 状态/说明 |
|---:|---|---|---|---|---|
| 1 | `extrude` | `PartStudio/extrude` | `sketch` | `profileSource:"sketch"`（默认） | implemented；新代码用 canonical |
| 2 | `faceExtrude` | `PartStudio/extrude` | `face` | `profileSource:"face"` | implemented；旧名废弃（authoring） |
| 3 | `revolve` | `PartStudio/revolve` | `default` | — | implemented |
| 4 | `sweep` | `PartStudio/sweep` | `default` | — | implemented |
| 5 | `loft` | `PartStudio/loft` | `default` | — | implemented |
| 6 | `booleanAdd` | `PartStudio/boolean` | `profile` | `operation:"unite"` | implemented；类型名不再承载 operation |
| 7 | `booleanSubtract` | `PartStudio/boolean` | `profile` | `operation:"subtract"` | implemented |
| 8 | `booleanBodies` | `PartStudio/boolean` | `bodies` | `operation` 见 params（unite/subtract/intersect） | implemented |
| 9 | `splitPart` | `PartStudio/split` | `default` | — | implemented（partial；多输出为 planned ports） |
| 10 | `hole` | `PartStudio/hole` | `default` | — | implemented |
| 11 | `pattern` | `PartStudio/pattern` | `body` | `scope:"body"` | implemented |
| 12 | `featurePattern` | `PartStudio/pattern` | `feature` | `scope:"feature"` | implemented；旧名废弃（authoring） |
| 13 | `mirror` | `PartStudio/mirror` | `body` | `scope:"body"` | implemented |
| 14 | `featureMirror` | `PartStudio/mirror` | `feature` | `scope:"feature"` | implemented；旧名废弃（authoring） |
| 15 | `transform` | `PartStudio/transform` | `default` | — | implemented |
| 16 | `fillet` | `PartStudio/fillet` | `default` | — | implemented |
| 17 | `chamfer` | `PartStudio/chamfer` | `default` | — | implemented |
| 18 | `shell` | `PartStudio/shell` | `default` | — | implemented |
| 19 | `draft` | `PartStudio/draft` | `default` | — | implemented |
| 20 | `moveFace` | `PartStudio/move_face` | `default` | — | implemented |
| 21 | `cPlane` | `PartStudio/plane` | `plane` | `rowKind:"plane"` | implemented；不是第二 definition |
| 22 | `twistExtrude` | `PartStudio/twist_extrude` | `default` | — | **planned**；仅 definition/alias，无 evaluator/UI/native |

> 表中 `selector` 的 `scope`/`profileSource`/`rowKind` 是**映射描述**（解释为何该 legacy
> 名落到该 variant），不是真实 params 字段校验；只有 `operation` 存在于 `BooleanParams`。
> 不得为让 selector 通过而给 `PatternParams`/`ExtrudeParams` 新增字段。

**只读额外别名（不属于 22，但旧文档需要）**：

| legacy 读名 | 目标 | 说明 |
|---|---|---|
| `datumPlane` | `PartStudio/plane`（`rowKind:"plane"`） | 现 `history-schema.ts:931-943` 手写；R1-4 把 `datumPlane` 放进 **只读 legacy alias 表**（`readOnly:true`），不进入 wire `LubanFeatureType`、不作 authoring 名 |

**映射结构规则**：

1. 22 个 alias 是一等生成的 `FeatureDefinitionAlias[]`；`featureType` 唯一；
   `(interfaceId, variantId)` 必须解析到 17 个 definitions 中某个存在的 variant；
   每个 variant 至少 1 个 alias；每个 definition 至少 1 个 variant。
2. 合并语义的唯一承载是 `(variantId, selector)`；禁止在 schema/evaluator 里再按
   legacy 类型名分支；`booleanAdd`/`booleanSubtract` 可共享 `profile` variant，
   但其 selector 的 operation 必须不同。
3. `deprecatedForAuthoring:true` 对所有 22 个 legacy 名称生效：新 shared 代码、AI spec、
   toolSpec、内部 API 使用 canonical `interfaceId` (+`variantId`)；wire
   `FeatureOp.featureType` 在兼容窗口仍接受 22 个字符串（见 §4.6）。
4. `readOnly` alias（`datumPlane`）只用于旧文档解码，不得被新写命令接受。
5. `selector` 是 **alias→variant 的选择描述**，不是要求 params 新增字段：
   legacy `featureType` 直接决定 `(interfaceId, variantId)`；只有真实存在于 params 的
   字段才校验（当前仅 boolean 的 `operation`，如 `booleanAdd` 必须 `operation:"unite"`）。
   `scope`/`profileSource`/`rowKind` 不存在于 `PatternParams`/`ExtrudeParams`/params 中，
   只能作为映射描述/生成物注解，**不得按它们校验 params，也不得为它们新增 params 字段**；
   不一致零写拒绝，不做静默覆盖。
6. 生成的 `LegacyFeatureType` 联合必须是 **22**；生成的 `FeatureType`（canonical）是
   **17**；生成的 variants 为 21（definition registry）；**executable registry 只含
   implemented 的 20 variants/21 aliases**（twistExtrude 为 planned，不进入）。
   这些计数不能互相替代，也不能用 manifest 21 掩盖 alias 22。

**如何用生成物证明 22/22 与 17/17 一致**：

- 生成 registry 同时含 `FEATURE_DEFINITIONS`（17）与 `FEATURE_DEFINITION_ALIASES`（22），
  共享同一个 source hash；`--check` 逐字节比较。
- 编译期：`Record<LegacyFeatureType, FeatureDefinitionAlias>` 穷举；`LegacyFeatureType`
  从 alias 表生成；`opDsl` 与 RPC `LubanFeatureType` 从同一表生成（或校验相等），
  因此 22/22 不可能漏。
- 测试：`aliases.length===22`、`definitions.length===17`、variants 恰 21（按 §4.3）、
  每个 alias 解析到存在的 `(interfaceId, variantId)`、每个 variant 至少被 1 个 alias
  引用、无 orphan/重复、selector 合法、`new Set(aliases.map(a=>a.interfaceId)).size===17`、
  `new Set(aliases.map(a=>a.interfaceId+"#"+a.variantId)).size===21`。
- 负例：删除一个 alias、增加重复 alias、alias 指向未知 definition/variant、definition
  无 variant、variant 无 alias、`selector` 与 params 不一致、`twistExtrude` 被标
  `implemented`/进入 GS 均失败。

### 4.5 生成链（顺序、确定性、`--check`、fail-closed）

**生成顺序（建议）**：

1. 读取 `source.json`，用 `source.schema.json` 做结构校验（未知字段/重复/缺失即退出 2）。
2. 解析并校验 17 definitions + 21 variants + 22 aliases：唯一性、引用完整性、
   variant 合法性、alias→variant 完整性、paramsSchemaVersion/paramsSchemaId/const 一致、
   risk/HITL 一致、ports 唯一 main。
3. 生成 canonical TS 类型/联合：
   `FeatureType`（17）、`LegacyFeatureType`（22）、`FeatureDefinitionVariant`、
   `FeatureDefinitionAlias`、`FEATURE_DEFINITIONS`（`as const`）、
   `FEATURE_DEFINITION_ALIASES`、`FEATURE_VARIANTS`。
4. 生成 params JSON Schemas（21 variants）与默认值；**shared 不生成 zod**：
   `@luban-cad/shared` 当前无 zod 依赖（`package.json` dependencies 仅
   `@itwin/core-common`），引入 zod 需要依赖评审；shared 复用零依赖
   `feature-params-schema.ts` 校验生成 schema。私有 backend 从同一 generated schema
   artifact 生成 zod validator（配对消费），不得手写第二份。
5. 生成 form schema（21 variants，定义侧）与 **executable AI registry（仅 implemented
   20 variants/21 aliases）**；planned `twistExtrude` 的 AI 元数据只留在 definition
   registry，不注册、不 `dslEligible:true`、不进入 executable AI 表。
6. 生成 opDsl 白名单（22 wire legacy 名称；DSL 语法不变）。
7. 生成 GS SPI 表/pins（仅 `availability:"implemented"` 的 21 个 legacy alias；
   `twistExtrude` 不进入，直到 R2 实现）。
8. 分别生成 **definition registry**（全部 17 definitions + 21 variants + 22 aliases，
   planned 条目带 `availability:"planned"`、`evaluator:null`）与 **executable registry**
   （仅 implemented 的 20 variants / 21 aliases；`twistExtrude` 不进入）；manifest 保持
   **21 implemented entries**（runtime 当前严格期望 21，`feature-manifest-runtime.ts:16`），
   22 个 legacy alias 只存在于 canonical alias registry/opDsl；计算
   `manifestHash`/definition registry hash。不得把 planned 条目写成可执行条目，也不得
   为满足计数伪造 evaluator。
9. 生成 golden/source hash 记录（`scripts/feature-manifest/golden-vectors.json`、
   `INTERFACE-FREEZE-MATRIX` 行）；CI `--check`。

**确定性规则**：

- 排序：definitions 按 `interfaceId` 码点序；aliases 按 `featureType` 码点序；
  schema 键/数组按现有 canonical JSON 规则；不依赖对象插入顺序。
- 无时钟、无随机数、无网络、无环境路径、无平台换行差异；字符串 NFC；只接受
  JSON 安全值（无 NaN/Infinity/undefined/稀疏数组/原型键）。
- 生成文件头：`GENERATED by scripts/feature-definition/generate.mjs from
  src/modeling/feature-definition/source.json; DO NOT EDIT; sourceHash:sha256:...`；
  头不参与语义 hash 或按现有规则显式处理。
- 失败语义：schema/配置/引用错误退出 2（fail-closed，不写任何文件）；advisory
  drift 退出 1；`--update` 仅在人工评审时写，原子 temp+rename，绝不部分写入。
- CI 只运行 `--check`，不运行 `--update`；`--update` 不得掩盖未评审变更。

**删除 shadow 源的顺序（建议）**：

0. **先建立可执行的绿色基线**：修复 `feature-manifest.test.mjs` 的 1.91 anchor、
   `golden-vectors.json` 的 b62887 与当前 manifest 92a22c 漂移、21/22+twist 断言；
   或明确把仍红的脚本测试列入只读 known-red 白名单并禁止在该状态合并。不得以
   “构建绿”掩盖脚本测试红。
1. 冻结现状：记录修复后的 manifest hash、21/22 差异、known-red 与白名单；
   不修改产品 artifact。
2. 落地 `source.json` + `source.schema.json` + generator + 生成物（新文件/新目录）；
   现有 `opDsl`/GS/manifest 仍读旧数据，**build/typecheck + 全量脚本测试绿**
   （known-red 白名单除外）才允许进入下一步。
3. 切换消费方：`opDsl.ts` import generated whitelist；`gs-feature-spi.ts` import generated
   tables；`feature-manifest-runtime.ts` 读取 generated artifact；`feature-params-schema.ts`
   读取 generated schemas；`feature-definition.ts` 成为唯一运行时定义类型。
4. 删除 `feature-definition-v1.ts` + `feature-definition-v1.test.ts`（无产品路径消费者；
   `feature-port-read.ts` 的两个类型导入先改到 canonical `feature-definition.ts`）；
   删除手写 `FEATURE_TYPES`、GS 字段表、overlay 的 authoring 地位；把 overlay/registry
   降为 crosswalk（或生成只读 crosswalk）。
5. 更新 freeze/bundle/naming/OpenAPI/docs/ledger；`--check`/build/test 全绿。
6. R2 再让私有 backend 删除自己的手写 registry/zod 表并消费生成物；R1-4 只做配对编译。

**失败封闭清单（生成器/parser 必须拒绝）**：

- source 未知字段/重复 definition/重复 variant/重复 alias/缺失 id；alias 指向未知
  definition 或未知 variant；definition 无 variant；variant 无 alias；`selector` 与
  params schema 不一致；`paramsSchemaVersion`/`paramsSchemaId` 的 schema 元数据与生成物
  不一致；
  `paramsSchemaId` 与 interfaceId/variantId/版本不一致。
- 两个 `main`、`portId:"main"` 非 main role、单输出无 main、多输出无显式 ports、
  重复 portId；input paramKey 不在 schema properties；structuralKey 不在 properties。
- `risk:"destructive"` 无 `preview+confirm`；`availability:"planned"` 被标
  `dslEligible:true`/进入 GS/进入可执行 registry；`planned` 带非 null evaluator 或
  `implemented` 带 null evaluator；`conformance:"pass"` 无 evidenceRef。
- 生成文件被手改（source hash/header 不匹配）；golden hash 不匹配；生成器读取
  clock/random/network/环境路径；生成物包含未评审的 V1/V2/V3 代际标识符。

### 4.6 定义源选项（Owner 未决；本文件不代替签字）

| 选项 | 内容 | 优点 | 缺点/风险 | 迁移/回滚 |
|---|---|---|---|---|
| **A. definition-first（推荐）** | 新增唯一 `source.json`（17 definitions + 21 variants + 22 aliases）；registry/overlay 降为 traceability crosswalk；生成定义/表单/执行/别名投影；**wire `FeatureParams` 仍为冻结外部手写投影，由 parity 校验** | 单一 authored 定义/执行源；params schema/form/AI/evaluator/别名由 source 生成；可严格校验；符合 DR-1/P0-11（定义面） | 需 amend ADR-MAP-20 MF-A；需把 overlay 字段搬入 source；需要 generator + golden 变更；R1-4 不生成 RPC 类型 | 迁移：搬字段 + 生成 + 切换消费者；回滚：revert source/generator/generated/consumer，恢复 overlay/旧表 |
| **B. registry-as-executable** | 扩展 `docs/parity/part-studio-interface-registry.json` 为可执行源，把 params schema/form/AI/evaluator/ports 放进 registry 行 | 复用现有 registry/版本/contractHash/evidence；少一个文件；符合 ADR-MAP-20 MF-A 现状 | registry 有 126 行/33 F1、全部 `paramsVersion:0`、`definitionVersion:0`、`ports:[]`；无 params schema/evaluator/form/AI；evidence/acceptance 与运行时契约混居；扩展 schema 与迁移 122 行风险高 | 迁移：扩 registry schema + 迁移行 + 生成；回滚：registry 版本回退 + 生成物 revert |
| C. 双源 | 保留 manifest/overlay 为 source，同时新增 definition source | 表面低风险 | 直接违反 P0-11/DR-1；必然漂移；禁止 | 不采用 |

**推荐 A**，且建议把 overlay 的执行字段（evaluatorKey/risk/HITL/preview/tests/capability/
toolSpec/aiSpec）搬入 source，overlay 只保留为生成/评审 crosswalk；registry 继续作为
接口身份/证据/验收的 traceability 源，由一致性校验器交叉检查，而不是运行时定义源。
R0 §1 与 Owner 2026-12-14 记录已把 definition-first 作为方向，但 ADR §5/派工文档仍列为
未决；本 AIRR 不把该方向当作签字（D-R14-1）。

### 4.7 版本词汇与 `paramsVersion` 关系（建议）

| 字段 | 归属 | 语义 | 是否 wire/持久 | 目标规则 |
|---|---|---|---|---|
| `definitionVersion` | 每个 canonical definition（家族） | 可执行定义家族（含 variants 集合/共享语义）版本 | 新 history 行可 pin；旧文档无 | 从 1 开始；家族语义变化才 bump；不因 i18n/evidence 变化 bump |
| `variantId` | 每个 definition 内的 variant | 受控参数/求值变体名；alias 用它选择具体 schema/evaluator | history 定义 ref 的一部分；旧文档无 | 稳定字符串（`sketch/face/profile/bodies/body/feature/plane/default`）；不作为用户文案 |
| `paramsSchemaVersion` | 每个 variant | 该变体参数 schema 形状版本 | 定义 pin/生成物；不改变现有文档 params | 从 1 开始；现有 manifest `paramVersion:0` 是 shadow 占位，**不是** canonical 版本 |
| `paramsSchemaId` | 每个 variant | schema 身份 URN，含数值版本 | 生成物/GS pin | 建议 `urn:lubancad:feature:<slug>:<variant>:params:<n>`（无 `v` 前缀，避免代际 token）；由生成器唯一生成 |
| `paramsFormatVersion` | 全局 envelope | 参数信封格式（当前 2 = ParamsEnvelope v2） | `FeatureTreeEntry.paramsVersion`/`FeatureOp.insertFeature.paramsVersion` 现有语义 | **保持现有 wire 语义与值不变**；不得重载为 definition/params schema 版本 |
| `paramsDigest` | 内容 | canonical params 的 sha256 | wire（`paramsVersion:2` 时） | 复用 `computeParamsDigest`；不变 |
| `outputRevision` | 输出端口 | 每 port 的单调 revision | history/端口 | 归 R1-2；不由 definitionVersion 冒充 |
| `historyRevision`/`journalSeq` | 历史 | 有序历史/日志序号 | 读模型 | 归 R1-2/R2 |
| `interfaceVersion` | RPC | 前后端握手版本 | RPC | 与 definitionVersion 无关；见 §5.2 |
| definition registry hash | 生成物 | canonical definitions+aliases 内容 hash | 生成物/golden | 每次有意变更更新并评审；不是 wire |

**关键规则**：

1. 现有 wire `paramsVersion?: 1|2` 继续表示“行级 params 格式/信封”，
   （`LubanFeatureRpcInterface.ts:1762`）；**绝不**把它重解释为 `paramsSchemaVersion`。
2. `FeatureVersionPin` 目标改为 `{ definitionVersion, variantId, paramsSchemaVersion }`
   （**variantId 必须在 pin 内**，否则 boolean/pattern/mirror 等多 variant 家族无法在
   持久化/undo/replay 时选对 schema/evaluator）；`FeatureDefinitionRef` 目标为
   `{ interfaceId, version: FeatureVersionPin }`，**variantId 只在 pin 内出现一次**，
   不设顶层重复字段。当前
   `{ paramsVersion, definitionVersion }`（`feature.ts:75-78`）作为现状证据；
   `HistoryRowDefinitionRef`（`history-contract.ts:302-305`）当前是
   `{ interfaceId, version }`，R1-2 目标同样为 `{ interfaceId, version: FeatureVersionPin }`
   （variantId 只在 pin 内，见 R1-2 AIRR）；**新写入必须显式 variantId**，缺省只允许
   legacy/未迁移行。无生产持久数据依赖旧字段。
   variantId 进入 pin 是 definition 契约变更，必须与 R1-2 同批/同 train 落地，不得
   让 R1-4 单独改 pin 而 R1-2 仍无字段（D-R14-3）。
3. 当前 manifest `paramVersion:0`（`generated/feature-manifest.json:37` 等）与
   `paramsSchemaId:...:params:v0` 是 shadow artifact 的占位，不是产品数据版本；
   R1-4 把 canonical `paramsSchemaVersion` 设为 1 并生成新 `paramsSchemaId`。
   这是**生成物契约变更**，不是文档 params 迁移；不改变 `FeatureParams` 的 JSON。
4. `FeatureDefinitionV1` 的 `paramsVersion`（`feature-definition-v1.ts:224`）作为被
   删除的现状；不保留同名语义。

### 4.8 消费方与兼容窗口

| 消费方 | R1-4 行为 |
|---|---|
| `opDsl.ts` | 语法/往返不变；`FEATURE_TYPES` 改为生成 alias 白名单（22）；未知类型错误码不变 |
| `gs-feature-spi.ts` | 字段 kind/closed set/严格解析不变；21 表与 pins 改为生成；`twistExtrude` 不进入 GS（planned） |
| `feature-manifest-runtime.ts` | 继续严格解析生成的 manifest/registry artifact；hash/握手算法不变；不持有定义数据 |
| `feature-params-schema.ts` | 继续对生成的 `paramsSchema` 做严格校验；不生成第二 validator 语义 |
| `feature.ts` | `FeatureDefinition` 改为从 `feature-definition.ts` 重导出/扩展；`FeatureInstance`/`OpDefinition` 保持 |
| shared 新代码 | 使用 canonical `interfaceId`/`FeatureDefinition`；不新增 legacy 名称 authoring |
| wire `FeatureOp` | 兼容窗口内仍接受 22 个 `featureType` 字符串；backend 用生成 alias 表映射到 `(interfaceId, variantId)`；2.0 paired rename 才可改字符串 |
| web | R1-4 不切换；`FeatureDialog` 仍手写；`FeatureFormModel` 无新消费者；R3 用生成 form schema |
| AI/MCP | 只消费 executable AI registry（implemented 20 variants/21 aliases）；planned `twistExtrude` 不进入该 registry、不得注册；R2 接 ToolGateway |

---

## 5. 跨仓影响与冻结/生成物

### 5.1 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 新增 canonical `FeatureDefinition`/aliases/generated registry；删除 `feature-definition-v1.ts`；`opDsl`/GS/manifest 数据来源变为生成物；`LubanFeatureType` 值不变 | 无 BIS schema、无文档 params 迁移；manifest artifact 形状/hash 有意变化 | 无新 RPC 方法；`interfaceVersion` 按 §5.2 | build/typecheck/lint/unit + freeze/bundle/naming + 生成 `--check` | 同批（shared 先行） |
| 私有 backend | `link:` 消费；配对分支编译；registry/zod 不得继续手写（R2 完成） | 无（R1-4 只契约） | RPC 类型声明不变 | 类别级 build/契约测试；不写私有路径/SHA | shared 之后、web 之前；本轮不发布 |
| web | R1-4 无运行时改动；不 import 生成 registry/form | 无 | 无 | web build/typecheck（若 shared 导出变化影响编译） | shared 之后；R3 切换表单 |
| viewer/editor/itwinjs-core/imodel-native/hub/DanQing | 无 | 无 | 无 | 无 | — |

**配对顺序**：shared 生成链合并 → 私有 backend 配对编译/契约测试 → web 编译（不切产品）。
R1-4 不得 shared-only 合并到产品路径；backend 配对是合并前置。

### 5.2 版本与 bump 口径

- **不建议 R1-4 单独 bump `LubanFeatureRpcInterface.interfaceVersion`**：
  R1-4 不新增/删除 RPC 方法、不改变 `FeatureOp`/`FeatureParams`/`FeatureTreeEntry`/
  `ParamsEnvelope` 的 wire 形状；`LubanFeatureType` 的 22 个字符串不变。生成物/内部
  projection 改名不是 RPC 导出声明变化。**`LubanFeatureRpcInterface.ts` 的
  `LubanFeatureType` 保持手写 22 名 + 生成 alias 表的逐项 equality 测试**，不在 R1-4
  改为生成，避免改 RPC 源 hash/冻结与版本口径矛盾。
- 推荐序列：R1-2 = `1.96.0`；R1-4 依赖 R1-2，**不二次 bump**：若 R1-4 先合入，随
  1.96.0 train；若 R1-3 已先合入并 bump `1.97.0`，R1-4 随 1.97.0 train。R1-3 依赖
  R1-2，使用 `1.97.0`。若 Owner 不采纳 R1-2 的 bump，则 R1-2/R1-4 均不得宣称契约冻结，
  而不是回退 `1.95.0` 假装未变；CCB 记录“生成链工作树变更、未冻结/未发布”。
- 若 ARB 认为删除 `feature-definition-v1.ts`/改变 shared 导出面必须 bump，则按 CCB
  记录 bump；不得把工作树 bump 当冻结/发布。1.93–1.95 已按 X-43 签署，1.95 已发布
  公开预览候选 `backend-20261214-r1a`（Pre-release，非生产）。
- `@luban-cad/shared` package semver 仍 1.0.0（link: workspace）；跨仓版本权威是
  `interfaceVersion` + freeze/bundle。
- artifact 版本：`manifestVersion` 建议从 `0.1.0` bump 到 `0.2.0`（shadow 演进，
  不是 1.0/frozen）；`manifestSchemaVersion` 若形状变化可数值 bump（如 `"1"`），
  不使用代际名；golden hash 是新的，不沿用 92a22c。

### 5.3 冻结/生成物（实现 PR 同批）

| 产物 | 变化 | 操作 | CI |
|---|---|---|---|
| `docs/architecture/modeling-contract-freeze.json` | 模块集去掉 `feature-definition-v1.ts`；新增 `feature-definition.ts`/generated 模块（按 barrel 重导出图实际发现） | A0 评审后 `node scripts/check-modeling-freeze.mjs --update` | `--check` |
| `docs/architecture/contract-freeze.json` | 若 `LubanFeatureRpcInterface.ts` 的导出声明/源 hash 未变则 RPC 部分不动；**新增顶层 `manifest` 段（definition registry/golden hash）**，按 ADR-MAP-20 要求 **bump `schemaVersion`** 并更新 `check-contract-freeze.mjs` 的 key 白名单/reader、bundle 生成器与测试；若 RPC 声明变化则先 bump interfaceVersion | `check-contract-freeze.mjs --update` + 人工评审 schemaVersion/reader | `--check` + checker 单测 |
| `docs/architecture/rpc-validator-freeze.json` | 预期不动（`v2-fields.ts` 不在本切片）；只核对 | 仅核对 | `--check` |
| `docs/architecture/v1-freeze.json` | 方法集不变 | 仅核对 | `--check` |
| `docs/architecture/contract-bundle.json` | 上述 hash/版本 | clean 树 `generate-contract-bundle.mjs` 后 `check-contract-bundle --mode ci` | `--check` |
| `docs/api-specs/luban-rpc.json` | 预期无 RPC 类型变化；若有则 `scripts/generate-openapi.ts` 重生成 | 人工核对 | 无 CI drift 门 |
| `scripts/feature-manifest/golden-vectors.json` | **新 shadow/enforce/definition-registry golden**；旧 `b62887…` 明确作废 | 生成器 `--vector`/`--update` 人工评审；同步 anchor 1.95/新版本 | `--check`（脚本） |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 新增 FeatureDefinition/manifest golden hash 行（当前缺失）；记录 17 definitions/21 variants/22 aliases、生成链、版本 train、未冻结/未发布 | 人工更新，与 CCB 记录一致 | 文档索引检查 |
| `docs/architecture/CONTRACT-CHANGE-BOARD.md` | 新增 CCB 条目：definition source、17/22、golden hash、配对/回滚、证据/状态（Approved≠已实现/已发布） | 人工登记 | 文档检查 |
| `scripts/naming-allowlist-baseline.json` | `feature-definition-v1.ts` V1=49 删除；新文件不得含 V1/V2/V3；`generated/feature-manifest.json` 现有 V2=1（hashNormalization 字符串）保持不动；**新生成文件不得复制该 `.../v2` 字符串**（否则新增 V2 token） | `check-naming-allowlist --update`（无 `--allow-increase`；若仅 wire 字符串增加须列 reason） | `--check` |
| `docs/parity/part-studio-interface-registry.json` / overlay | registry 保持 traceability；overlay 降为 crosswalk/退役；如新增 `PartStudio/twist_extrude` F1 行（D-R14-4）需同批 | 人工评审 + `--update-registry`（仅 contractHash） | `verify-feature-platform-consistency` |
| `docs/parity/capability-ledger.json` / `CAPABILITY-LEDGER.md` | 无状态升级；`twistExtrude` 仍 planned；修复 markdown 陈旧 warning | 不伪造 full；同批重生成 | `verify-feature-platform-consistency` |
| `docs/README.md` | AIRR 索引 | 人工同批 | 文档检查 |

> **contract-freeze manifest 段**：仅“补一个键”不够；`contract-freeze.json` 当前只有
> `schemaVersion/contracts`，`check-contract-freeze.mjs` 的 key 白名单不含 `manifest`。
> 实现必须先设计 `manifest` 段 schema、bump `contract-freeze.schemaVersion`、更新
> checker/reader/bundle 生成器与对应测试，再写 golden；不得只加段不更新 reader。
>
> **GS pins**：当前 GS SPI 固定 `paramsVersion:0`/`paramsSchemaId:...params:v0`
> （`gs-feature-spi.ts:45-78,681`）；生成表若改用 canonical `paramsSchemaVersion=1` 与新
> schemaId，必须把 GS SPI pin 变化登记为契约/冻结变更（含 GS 版本/兼容矩阵），不得只换数据。
>
> **golden hash 现状**：当前 artifact `manifestHash=sha256:92a22c…`；`golden-vectors.json`
> 仍记录 `sha256:b62887…`（§2.5/§2.6 C-4）；`INTERFACE-FREEZE-MATRIX`/`contract-freeze`
> 无 manifest golden 行。R1-4 实现必须一次性修正 anchor（从 `contract-freeze` 动态取，
> 不硬编码 1.91.0）、更新 golden、补冻结入口；新 hash 由实现 PR 记录，本文件不预写。

### 5.4 消费方迁移基线（实现 PR 以 TS import/引用扫描为准）

| 面 | 文件/规则 |
|---|---|
| shared 定义/生成 | `feature-definition-v1.ts`（删除）、`feature-manifest-runtime.ts`、`feature-params-schema.ts`、`opDsl.ts`、`gs-feature-spi.ts`、`feature.ts`、`feature-port-read.ts`、`params-envelope.ts`（`FeatureVersionPin`/`FeatureDefinition` 消费）、`feature-executor.ts`（版本 pin 消费）、`history-contract.ts`（`HistoryRowDefinitionRef` 消费）、`history-schema.ts`（legacy plane 映射）、`modeling/index.ts`（导出块） |
| shared 测试 | `feature-definition-v1.test.ts`（删除/重写）、`feature-manifest-runtime.test.ts`、`feature-params-schema.test.ts`、`feature.test.ts`、`opDsl.test.ts`、`gs-feature-spi.test.ts` |
| scripts | `generate-feature-manifest.mjs`、`scripts/feature-manifest/*`、`shadow-feature-manifest.mjs`、`verify-feature-platform-consistency.mjs`、新增 `scripts/feature-definition/*` |
| web | **R1-4 不改**；`FeatureDialog.tsx`/`FeatureFormModel` 不接生成物；R3 再改 |
| 私有 backend | 类别级配对；不写私有路径/源码到公共仓 |

> **基线方法**：用 TS parser/import 说明符扫描 + `tsc --noEmit` 清零；禁止单行 grep 命中数
> 代替 import 面；禁止 skip/grepInvert/disable 测试。

---

## 6. 数据、事务与安全

### 6.1 数据事实源

- **定义事实源**：唯一 authored `source.json`（17 definitions + 21 variants + 22 aliases）；
  生成物是可复现投影；生成物不得被手改。
- **模型事实源不变**：文档/特征仍然是 `iModel/BIS + params`；`FeatureDefinition` 是
  契约/执行元数据，不是第二份几何或参数事实；不写 BIS、不写 native stream。
- **不迁移**：无 BIS schema 变更、无文档 params 重写、无新持久字段、无 `paramsVersion`
  bump；旧文档的 legacy `featureType` 只经 alias 表/只读适配解码。生成 manifest/registry
  的形状与 hash 变化属于**构建期生成物契约变化**，不是文档 schema 迁移；若未来把
  manifest/定义 pin 持久化进文档/BIS，必须另立 ADR + 迁移 + 旧数据 fixture。

### 6.2 版本、旧数据与回滚边界

- 定义 registry 以 `definitionVersion`/`paramsSchemaVersion` 定位；**已发布的定义版本
  不可原地改写**：新增语义 = 新版本条目（append-only），旧行按 pin 解析；删除版本前必须有
  “无文档引用”证据（R2 持久化后生效）。R1-4 尚无产品持久化，故不引入迁移。
- 旧文档：X-41 只读；22 个 legacy 名称 + `datumPlane` 只读别名只用于解码/显示，不写、
  不迁移、不重新解释；旧写入口继续 fail-closed（2.0 才允许 paired 删除）。
- 旧 fixture：R1-4 需要 **params 级 fixture**（22 个 legacy 名称 + `datumPlane` 的
  params/JSON 解析/别名映射）与负例；不要求 checked-in `.bim`。真栈旧文档 `.bim` fixture
  缺口仍归 R1-3/R1-5（登记，不宣称完整回归）。
- 回滚：重新生成（revert source/generator/generated/consumer）即可；无数据回滚。

### 6.3 事务 / undo / 写租约 / 审计

- R1-4 是**构建期生成 + 纯契约**：无运行时写路径、无 `BriefcaseTxns`/`saveChanges`、
  无 undo/redo/HITL 执行、无写租约/权限/限流变化。
- 生成器只写仓库文件（`--update` 人工），不写产品数据；CI 只 `--check`。
- HITL：定义中的 `risk/hitl` 是元数据；destructive 必须声明 `preview+confirm`；
  AI/MCP 的 HITL 执行归 R2/R3，不在本切片。

### 6.4 安全

- 生成器不访问网络/时钟/随机数/环境路径；无外部依赖；输入只读仓库文件。
- 严格 parser：own enumerable data property、拒绝未知/原型键、拒绝非有限数/稀疏数组。
- 生成物带 source hash/header；`--check` 防手改；golden 评审。
- 公开仓不出现私有源码/路径/密钥/native 证据/客户数据；AI spec 不写私有工具路径。

### 6.5 性能与渲染（模板 §6）

- 无运行时渲染/几何/绘制路径；生成是离线构建期操作，目标 < 数秒/数千行。
- 生成物大小有界（当前 21 entry canonical 80,043 bytes；17 definitions + 21 variants +
  22 aliases 不应显著膨胀）；不进入 hover/pick/tile/重建/IPC 热路径。
- 无视觉基线；无 draw call/大模型规模测试需求。

---

## 7. 测试与证据计划

> 以下均为**计划**；当前未执行（除 §2.4 的只读观察），不得写 PASS/计数。

### 7.1 17/17 definition 一致

- source 恰 17 definitions（家族）与 21 variants（按 §4.3）；interfaceId 唯一、
  variantId 在 definition 内唯一；每个通过 source schema + 严格 parser。
- 每个 definition 有 `definitionVersion>=1`；每个 **implemented** variant 有
  `paramsSchemaVersion>=1`、`paramsSchemaId` 与 interfaceId/variantId/版本一致、
  evaluator id+version、inputs/outputs/structuralKeys、form/AI/tool/capability、
  risk/HITL 组合合法、conformance/availability 合法；planned variant 允许
  `evaluator:null` 且不得伪造。
- **params parity**：生成的 params schema 必须接受真实 `FeatureParams`（21 个联合成员
  的代表性 payload）并拒绝未知键；不得要求 params 内出现 `paramsVersion`；parity 失败
  fail-closed。
- **sweep union**：`SweepParamsBySketch` 与 `SweepParamsByPath` 各自通过，二者都不匹配
  或同时匹配 → fail-closed；union validator 不得静默取第一个 alternative。
- **manifest runtime**：生成的 21 entries（含 sweep union、新 `paramsSchemaId` URN）可被
  `feature-manifest-runtime.ts` 严格解析；旧 URN/旧 object schema 的 manifest 明确为
  legacy artifact，不混读；runtime 的 URN regex/union parser 有正反例。
- 每个 definition 至少 1 个 variant；每个 variant 至少 1 个 alias；D1–D17 与 R0 §3 表
  逐项一致；5 个重复名称的 variant/selector 可区分（boolean operation/scope、
  pattern/mirror scope、extrude profileSource、cPlane rowKind）。
- `twistExtrude` 为 `planned`，不得 `implemented`/`dslEligible:true`/进入 GS/executable registry。
- 生成 definition registry 与 source 逐项相等（深比较 + 字节比较）；executable registry
  恰 20 variants/21 aliases（仅 implemented）。

### 7.2 22/22 legacy 映射

- alias 恰 22；`featureType` 唯一；每个解析到 17 个 definition 中存在的
  `(interfaceId, variantId)`；无 orphan/缺失/重复；每个 variant 至少被 1 个 alias 引用。
- 22 个名称与当前 wire `LubanFeatureType` 逐项相等（生成联合/编译期 exhaustive）。
- **alias 执行元数据**：每个 alias 的 effective evaluator/toolSpec/capability/AI 由
  variant 默认 + override 生成；booleanAdd/booleanSubtract 等共享 variant 的 alias
  必须保留各自不同的 evaluator/tool/capability/AI；两个 alias 静默变成相同执行元数据
  → fail-closed。
- `opDsl.FEATURE_TYPES` 与 alias 表逐项相等；DSL 对 22 个类型仍可 parse/round-trip。
- GS SPI 恰 21（implemented alias），`twistExtrude` 被显式拒绝/不在集合；
  `paramsSchemaId`/`paramsVersion` pin 与所选 variant 一致。
- `datumPlane` 只在只读 alias 表；不得进入 wire 联合/新写接受集。
- 旧文档 params 级 fixture：22 + datumPlane 映射正例（逐项断言 interfaceId/variantId/
  selector）；未知名称 fail-closed（只读路径分类为 unsupported/legacy，不静默成 feature）。

### 7.3 生成物 `--check` / 确定性 / golden

- 同输入生成两次逐字节相等；shuffle source 顺序/键顺序不改变 canonical bytes。
- `--check` 干净树退出 0；删/改一行生成物退出 1；坏 source/未知字段退出 2；
  不写文件；`--update` 原子写。
- 生成文件头 source hash 正确；golden hash 记录并与生成物一致；旧 `b62887…` 作废。
- 生成器无时钟/随机/网络/环境路径（静态检查/测试 mock）。

### 7.4 负例

- source 重复/缺失/未知字段；definition 无 variant；variant 无 alias；alias 重复/
  未知 definition/未知 variant；alias selector 与 variant 不一致；paramsSchemaVersion/
  paramsSchemaId 元数据不一致；两个 main/无 main/多输出无 ports；input
  paramKey/structuralKey 不在 schema；destructive 无 HITL；planned 被标 executable；
  GS/executable registry/AI 包含 planned；opDsl 22 含 twist **仅 wire 兼容**，不算失败；
  生成物手改/source hash 不符；naming 新增 V1/V2/V3。
- 每个负例断言稳定错误码/路径，且零生成/零写入。

### 7.5 无第二手写源静态检查

- 扫描声明级模式：`export type LubanFeatureType = "..." | ...` 字面联合、
  `const FEATURE_TYPES = [...]`、GS 21 表/entries、overlay/registry 作为运行时源、
  web 手写 params/form 表；只允许 generated 文件/历史测试中的 golden 期望。
- 禁止新增 `*-v1.ts`/`*-v2.ts`/V1/V2/V3 标识符；naming baseline 净减少。
- `feature-definition-v1.ts` 删除后，grep 仅允许历史文档/allowlist 证据中出现。

### 7.6 构建 / 冻结 / naming

- shared build/typecheck/lint（lint 无新增；既有 8 个 main 错误登记）。
- 六个 freeze check + `contract-bundle --mode ci`；`check-v1-freeze` 方法集不变；
  `check-rpc-validator-freeze` 预期不变；naming `--check`。
- `verify-feature-platform-consistency`：0 errors；ledger markdown 修复；
  `form-model-unconsumed` 在 R1-4 后仍可能为 warning（R3 才消费），登记。

### 7.7 真栈范围与 known-red

- **R1-4 默认只做 shared/生成物，不要求全量真栈 E2/E3**；但它会改 shared 导出面、
  GS SPI 表/pins 与 manifest artifact。若实现 PR 触碰 RPC 导出声明、GS pins 或
  `history-schema`/`params-envelope` 消费面，**必须做最小真栈 smoke**（打开文档 +
  `getFeatureTree` 不变 + `applyFeatureOp` 一条 extrude create/update + GS 表解析）
  或显式写“未执行”并由 ARB 记录风险接受；不得以“只改生成物”为由完全跳过。
- **定义驱动创建/更新特征**（R2/R3 验收）：backend 从生成 registry 取 definition，
  `FeatureOp.insertFeature/updateParams` 用 alias→definition 映射；真栈验证创建/更新
  行为与当前逐字一致、零 wire 差异、零旧数据迁移。R1-4 不宣称已执行。
- known-red（2026-12-14 观察，必须修复或登记）：

| 项 | 状态/处置 |
|---|---|
| `scripts/feature-manifest/feature-manifest.test.mjs` 6/39 fail（§2.4） | R1-4 必须修正 anchor 硬编码、golden 漂移、21 vs 22 手写表；修复前不得宣称 `--check` 绿 |
| **manifest `paramsSchema` 是 shadow，字段名与真实 `FeatureParams` 不符**（`creationType/profiles/endOffset` vs `profile/distance/sketchId`） | **新登记的重大 known-red**：禁止逐字迁移为可执行 wire schema；source 必须从真实 params/backend zod 重新 authoring，并加 parity 测试（D-R14-7） |
| `golden-vectors.json` `b62887…` vs artifact `92a22c…` | 有意更新 golden 并评审；记录旧值作废 |
| `verify-feature-platform-consistency` 2 warnings | `CAPABILITY-LEDGER.md` 重生成；`PartStudio/extrude` live-required 保留事实，不伪造证据 |
| `FeatureFormModel` 无消费者 | R3 消费生成 form schema；R1-4 不新增消费者，保留 info |
| `feature-executor.ts` 仍从 barrel 导出 | R1-2 处理；R1-4 不改变，登记 |
| shared lint 8 个既有错误 | 既有债务；R1-4 不得新增 |
| 旧文档 `.bim` fixture 缺口 | R1-3/R1-5；R1-4 只用 params 级 fixture，不宣称完整回归 |
| 1.96 工作树 train 未冻结；1.93–1.95 已签 X-43、1.95 已发预览候选 | CCB 记录；不得把预览候选当工业冻结/生产发布 |

### 7.8 独立评审

- 未参与实现的评审子代理 + 人类包/模块 owner；跨仓/shared/契约变更需 A0/ARB；
- 子代理评审不替代人类签字；QA/证据由独立 runner/agent 执行；
- 未执行的测试/真栈写“未执行”。

---

## 8. 回滚与发布

### 8.1 回滚方式

- 实现为**一个可整体 revert 的生成链提交**（source + generator + generated + 消费方
  切换 + freeze/bundle/naming/docs 同批）。`git revert` 即可回到旧 manifest/opDsl/GS/
  projection 状态。
- **重生成回滚**：修 source → 重新生成 → `--check`；若生成物错误，回退 source/生成器
  并重新生成；不手改生成物。
- **定义版本回滚**：定义版本是 append-only；回滚到旧版本 = 恢复旧 generated registry
  + source 版本；旧行按 pin 解析；不迁移文档。
- 私有 backend 配对分支成对回滚；web 在 R1-4 无运行时改动，无需 web 回滚。
- 无数据迁移、无 schema 变更、无持久写入，故无数据回滚。

### 8.2 兼容窗口

- wire `FeatureOp` 22 个 `featureType` 字符串保持；canonical interfaceId 是内部新名；
  2.0 paired rename（R1-5/R5）才改 wire。
- 旧文档只读：22 + `datumPlane` 只读 alias；不写、不迁移、不提升。
- TS API 层破坏（`feature-definition-v1` 删除、`FeatureVersionPin` 字段变化）由
  shared→backend→web 同批配对处理；不允许 consumer 先合并到未发布 shared 契约。
- `interfaceVersion` 按 §5.2：不单独 bump 或搭 R1-2 train；未发布前不承诺跨版本握手。

### 8.3 发布

- **不发布、不 push、不打 tag**；1.92 回滚对与 2.0 paired release 仍“未建立”；
  本 AIRR 不改变该结论；R5 发布门另行取得。
- 产物 provenance/签名/SBOM/artifact-mode 冒烟不在本切片。

---

## 9. 风险与阻断

| 风险/阻断 | 影响 | 处置 |
|---|---|---|
| Owner/ARB 未批准 definition-first 与 ADR amend | 不能按本设计开工 | 本 AIRR 是申请；D-R14-1 通过后才实现；不把 R0 方向记录当签字 |
| ADR-MAP-20 MF-A 仍有效（registry authoring） | 实现与现行 ADR 冲突 | 先完成 amend/supersede CCB 记录；否则不得合并 |
| 生成链循环依赖 | 构建/确定性失败 | 单向依赖（§4.1）；生成器不 import shared/generated；`--check` |
| 参数 schema/validator 漂移 | 写路径拒绝/接受错误 | generated schema 单一源 + `feature-params-schema` 唯一校验器 + 负例 |
| form/DSL 漂移 | UI/DSL 与执行不一致 | 同源生成 + 生成物 `--check` + web 仍手写过渡（R3） |
| AI spec 与 validator 不一致 | Agent 发出非法 params | AI spec 与 schema 同源；生成一致性测试；planned 不 dslEligible |
| legacy 映射遗漏/`datumPlane` 等额外读名 | 旧文档读失败或静默错映射 | 22/22 + 只读 alias 表 + 穷举测试 + 负例；不静默成 feature |
| 17 vs 21 vs 22 计数混淆；variant 拆分/合并错误 | 目标/验收自相矛盾、params 形状丢失 | §4.3/§4.4 固化 17 definitions/21 variants/22 aliases 口径；selector 一致性测试；twist/plane D-R14-4 |
| naming allowlist 增量 | CI 红/违反 P0-11 | 删除 `feature-definition-v1` 净减少；新文件无 V1/V2/V3；现有 V2 字符串不动 |
| golden hash/anchor 漂移 | 生成测试红/证书不一致 | 动态读 contract-freeze anchor；有意更新 golden + CCB 记录 |
| 直接切 canonical wire 名 | 破坏 backend/web 兼容 | 兼容窗口保留 22 wire；2.0 paired 才改（D-R14-2） |
| `plane` 是否 definition 的歧义 | 17/17 计数不成立 | D-R14-4；先确认再实现 |
| `twistExtrude` 无 registry F1 行 | 17/17 无法生成 | 新增 `PartStudio/twist_extrude` F1 行或 ARB 例外（D-R14-4）；能力仍 planned |
| 私有 backend 手写 registry/zod | 第二源/漂移 | R1-4 生成 + backend 配对消费；R2 删除手写表；未配对不合并 |
| 无真栈/QA | 完工证据不足 | 明确“未执行”；触碰 RPC 声明时最小 smoke；E2/E3 归 R2/R3 |
| 冻结矩阵 1.95 行冲突/缺 manifest 段 | 状态/版本误读 | A0/CCB 更正；R1-4 补 golden 入口；不把工作树当签署 |

---

## 10. 决策请求（Owner/ARB/CCB，逐条编号）

| ID | 决策 | 推荐 | 备选/后果 |
|---|---|---|---|
| **D-R14-1** | 定义源采用 **definition-first**：新增唯一 `source.json`（17 definitions + 21 variants + 22 aliases），registry/overlay 降为 traceability crosswalk；正式 amend/supersede ADR-MAP-20 MF-A / ADR-FT-04 的 registry-authoring 措辞 | **批准** | 不批准则仅能走 registry-as-executable（需扩 126 行 schema、移 overlay、paramsVersion 0 迁移），风险更高；双源被 P0-11 禁止 |
| **D-R14-2** | canonical 身份与 wire 兼容：17 个 canonical `interfaceId`（`PartStudio/*`）+ 21 个受控 variants + 22 个 legacy `FeatureType` alias（alias 选择 `(interfaceId, variantId)`）；`FeatureOp.featureType` 在兼容窗口仍接受 22 个字符串，新 shared/AI/内部 API 使用 canonical；2.0 paired 才改 wire；不新增 V1/V2/V3 命名 | **批准** | 立即切 17 canonical wire = breaking，需 2.0 paired/CCB；保持 22 双名但不建第二定义；无 variants 会丢失合并名称的不同 params 形状 |
| **D-R14-3** | 版本词汇：`definitionVersion`/`variantId`/`paramsSchemaVersion`/`paramsSchemaId`/`paramsFormatVersion` 分离；wire `paramsVersion` 继续表示 envelope/行格式，不重载；manifest `paramVersion:0` 视为 shadow 占位，canonical 从 1 起；`FeatureVersionPin` 改为 `{definitionVersion, variantId, paramsSchemaVersion}`，`FeatureDefinitionRef` 为 `{interfaceId, version}`（variantId 只在 pin 内一次），与 R1-2 `HistoryRowDefinitionRef`（`{interfaceId, version}`，新写入 pin 必填）同批协调 | **批准** | 不批准则 DR-4 的 `paramsVersion` 多义延续，定义 pin/变体无法可靠持久化；缺 variantId 会在多 variant 家族选错 schema/evaluator |
| **D-R14-4** | `plane`/`cPlane` 与 `twistExtrude`：`plane` 作为 17 个 canonical definitions 之一（`rowKind:"plane"`），`cPlane` 是 alias，不新增第二定义；`twistExtrude` 为第 17 个 planned definition，并新增 `PartStudio/twist_extrude` F1 registry 行（或 ARB 明确例外）；GS 仍 21（仅 implemented） | **批准** | 若 plane 不算 definition，则 17→16，需重定目标/计数；若 twist 无 registry 行，17/17 与一致性校验无法成立 |
| **D-R14-5** | shadow 删除与消费方范围：删除 `feature-definition-v1.ts` 及其测试；`opDsl`/GS SPI/manifest runtime/params validator 改读生成物；`FeatureFormModel` 标 deprecated read-only（R3 替换）；`feature-executor` 边界归 R1-2；web 在 R1-4 不切换表单 | **批准** | 不删除则仍有第二 projection；不标 deprecated 则两套 form 词表继续漂移 |
| **D-R14-6** | 版本/冻结/发布口径：R1-4 不单独 bump `interfaceVersion`（或搭 R1-2 的 1.96.0 train）；freeze/bundle/golden/`INTERFACE-FREEZE-MATRIX`/naming baseline 同批更新；新 golden hash 有意变更并由 CCB 记录；不发布/不 push/不打 tag | **批准** | 单独 bump 造成版本债叠加；不更新 freeze/golden 则 CI/契约不一致；不得把工作树 bump 当冻结/发布 |
| **D-R14-7** | source 语义来源：**以真实 `FeatureParams`/backend zod 重新 authoring**，现 manifest `paramsSchema`（shadow，字段名与 wire 不符）不得逐字迁移；`paramsSchemaVersion` 是 schema 元数据，不是 params 内必填字段；生成器必须产出“接受真实 params、拒绝未知键”的 parity 测试 | **批准** | 逐字迁移 shadow schema 会拒绝全部真实 FeatureParams；给 params 注入 `paramsVersion` 会改 wire，违反 A6 |
| **D-R14-8** | 22 alias 执行元数据：alias 可带受控 `executionOverrides`（evaluator/toolSpec/capability/aiToolName/aiDescriptionKey/i18nKey/tests/risk/hitl/preview），effective 元数据由 variant 默认 + alias override 生成；booleanAdd/Subtract 等共享 variant 但执行元数据（含 AI 描述/i18n/tests）必须可区分；不得丢失 22 个 legacy 差异 | **批准** | 无 override 则 21 variants 无法保留 22 alias 的执行/文案/测试差异；拆成 22 variants 也可，但需重算计数/验收 |
| **D-R14-9** | `provenance` 保留：canonical `FeatureDefinition` 必须保留现有 trust/recipe/signature/revocation 语义并从 source 生成/校验；不得以“扩展”为名删除；若迁移须另立 ADR 并列出消费者/测试 | **批准** | 删除会丢失 recipe/agent/external 定义的安全契约 |
| **D-R14-10** | 互斥 payload 的 union validator：source 可声明 `FeatureParamsSchema.kind:"union"`（`match:"exactly-one"`），`feature-params-schema.ts` 扩展为恰好一个 alternative 匹配；用于 `SweepParamsBySketch | SweepParamsByPath`；零/多匹配 fail-closed | **批准** | 不扩展则 sweep 单 schema 无法表达互斥形态，会误拒或放宽 unknown-key |

**Owner 签字**：未签。
**ARB/CCB**：未签。
**结论**：草案；修改/批准前不得实现。本 AIRR 不代替 Owner/ARB/CCB/QA/Legal 签字。

**评审结论（模板 §9）**

- 复用矩阵完成：是（§3）。
- 跨仓影响明确：是（§5）；私有 backend 配对为合并前置。
- P0 例外已登记：否；本切片不申请例外。若实现选择保留 manifest shadow 兼容读面，
  必须另立例外/退出条件，不得默认双读。
- ADR：需要（ADR-MAP-20 MF-A / ADR-FT-04 / ADR-SINGLE-TRACK DR-1/DR-5 的 amend/supersede）。
- Owner/ARB/CCB 签字：未签。
- 结论：**Proposed / 未批准**；不得据此开工产品代码。

---

## 11. 不宣称

- 不宣称本 AIRR 已批准、已开工、已实现、已冻结、已发布。
- 不宣称 17/17 canonical definitions、22/22 legacy 映射、生成链、`--check`、golden hash
  或 `feature-definition-v1.ts` 删除已经落地；本文件无 PASS、无测试计数、无生成物。
- 不宣称 `twistExtrude` 已实现、`plane` 已定义、`FeatureDefinition` 已被产品消费、
  `FeatureFormModel` 已废弃或 web 表单已切换。
- 不宣称任何能力 `supported/full`；`partial`/`planned`/`blocked` 不写成 `full`。
- 不宣称旧文档迁移已批准、1.92 回滚对存在、2.0 paired release 已发生。
- 不宣称冻结矩阵 1.95.0 行 C-1/C-2/C-3 冲突已裁决；该冲突由 A0/CCB 处理。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
