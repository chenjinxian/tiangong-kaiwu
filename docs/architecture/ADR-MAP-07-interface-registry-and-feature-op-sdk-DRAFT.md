# ADR-MAP-07：122 接口 Registry、Feature/Op SDK 与 Recipe（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05
> 契约形态：**Contract draft**；验收状态：**status=not-run**。
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（WP-06A/06F，MAP-D8/D16，
> MAP-I7/I25，AT-03/AT-19/AT-20）、ADR-MAP-01、ADR-MAP-04、
> ADR-MAP-06（QuerySpec/SelectionSpec，按名称引用）、ADR-G2-01、
> `PART-STUDIO-INTERFACE-REGISTRY-RECONCILIATION-2026-12.md`。
> 影响面：shared 契约、Manifest/生成器、FeatureDefinition/Instance、
> OpDefinition/OpRegistry、UI/MCP 投影、迁移与 recipe provenance。
> 本 ADR 只使用公开、脱敏事实；不包含私有路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. **当前 21 个 FeatureType 在多处手工注册**，shared union、op DSL、后端 registry、
   UI/表单各自维护；静态 manifest 原型不是运行时单一来源。缺少 per-feature
   `paramsVersion`、严格 unknown-key 策略和完整的 per-type migration。
2. **21 个 FeatureType 只是迁移子集**，不能代表 56 个草图工具页、81 个特征工具页
   及其去重后的目标接口。既有草图契约同样进入迁移子集，但都不是最终 catalog。
3. Part Studio 规格给出 **158 页面 / 150 语义接口 / 122 非 concept 接口**，另有
   **56+81+16=153** 的未对账分域口径。变体合并、concept 抽取和页面映射完成前，
   不得把“122”写成已冻结、已生成或已覆盖的接口数。
4. AG0 已有 registry JSON schema、对账计划和 needs-review/live-required 机器清单；
   完整 registry 行属于 AG2/WP-06A。`needs-review` 与 `live-required` 不得靠文档
   猜测补全，不得冻结、进入 T3 或记为 `full`。
5. 规格的 §2 目标条款要求来源、输入选择、参数/默认值/互斥、行为规则和正常/边界/
   失败验收。Extrude、Fillet、Hole、Pattern、Transform、Plane 进一步证明：
   “全字段可选 + 运行时猜”无法表达条件必填和判别 union。
6. `ParamValue`、`Tolerance`、单位/表达式以 ADR-MAP-04 为准；`QuerySpec`/
   `SelectionSpec` 的代数以 ADR-MAP-06 为准。本 ADR 只规定它们如何被 registry
   和 SDK 组合，不另建参数或查询类型。
7. **P0-05 保持不变**：外部参数化写仍只走 `LubanFeatureRpcInterface` FeatureOp；
   直接编辑仍走 `EditTools.startCommand` + 标准 IPC。GeometryOp SPI、OpRegistry
   和 recipe 都是该公共管线内部的 definition/plan 机制，不是第二套公共建模 API。

## 2. 决策

### 2.1 PartStudioInterfaceRegistry：版本化、Manifest-first 的接口单一来源

逻辑模型如下；它是目标契约，不是对 AG0 JSON 已生成事实的声明：

```ts
interface PartStudioInterfaceRegistry {
  schemaVersion: number;
  registryVersion: string;
  source: { spec: string; specVersion: string; pageCount: number;
    semanticCount: number; nonConceptCount: number };
  reconciliation: { subdomainSum: number; status: string; dedupRules: string[] };
  interfaces: InterfaceDefinition[];
}

interface InterfaceDefinition {
  interfaceId: string;                 // Onshape 页面路径，如 PartStudio/extrude
  family: "S1" | "S2" | "F1" | "F2" | "F3" | "X";
  variant?: string;                    // 同语义工具的模式/变体
  availability: Array<"Sketch" | "PartStudio" | "Assembly" | "Drawing">;
  targetDto: string;
  paramsVersion: number;               // 0 = 占位、未冻结
  definitionVersion: number;
  ports: PortSpec[];
  fieldMetadata: FieldMetadata[];
  evidenceStatus: "doc-explicit" | "doc-implied" | "live-required" | "needs-review";
  defaultsEvidence: { status: "doc-explicit" | "doc-implied" | "live-required" |
    "needs-review"; sourceRefs: string[]; blockedFields: string[] };
  acceptance: { normal: string[]; boundary: string[]; failure: string[];
    realStackRef?: string };
  migration: { fromLegacy: string; notes?: string };
  contractHash: string;
}

interface FieldMetadata {
  name: string;
  inputKind: "selection" | "keyboard" | "toggle" | "list";
  valueKind: "number" | "expression" | "quantity" | "boolean" | "enum" |
    "string" | "reference" | "query" | "array" | "tolerance";
  unit?: string;
  filter?: string[];
  min?: number;
  max?: number | null;
  ordered?: boolean;
  propagation?: string[];
  default?: unknown;
  conditional?: string;
  mutex?: string[];
  tolerance?: boolean;
}
```

- **单一来源的边界**：registry 是接口身份、字段、版本、证据、验收和迁移的唯一
   authoring 来源；FeatureDefinition 是其可执行 SDK 形态，OpRegistry 是 op 的
  独立单一来源。shared DTO、strict validator、UI 表单描述、MCP schema 和计划校验器
  必须从同一版本化输入生成或投影，禁止另手维护平行枚举/默认值。
- **不是 god manifest**：S1/S2/F1/F2/F3/X 以 family contract + definition/op
  extension 组合；registry 不内嵌内核实现、evaluator 代码或所有域的巨型 schema。
- `contractHash` 对规范化语义契约、版本、迁移目标和依赖版本计算，用于握手及
  generated-diff 检查；运行结果、证据状态和 `realStackRef` 不冒充语义 hash。
- AG0 JSON 的 `selectionFilter` 对应逻辑字段 `filter`；正式冻结前必须选定一个
  序列化名并版本化迁移，禁止双写。`defaultsEvidence` 的对象化同样只能经
  schemaVersion 迁移，不能静默改变现行 JSON 含义。
- 任一行含 `needs-review`/`live-required` 时，`paramsVersion` 保持 0，列出
  `blockedFields`，该行不得记 `full`、不得填 `realStackRef`；doc-implied 也只能
  在条款复核后冻结，不能把“文档未反对”当实测证据。

### 2.2 条件必填与判别 union 是 schema，不是 UI 提示

`paramsSchema` 默认 strict、拒绝 unknown key；条件可见性不能替代提交校验。代表性
归一化规则如下，具体字段以各 registry 行及证据为准：

- **Extrude**：`endBound=blind` 要求 depth；up-to-face/part/vertex 要求对应 endRef；
  `creationType=thin` 要求 thin 参数；secondEnd 递归使用同一端型 union。
  Surface/Thin 与 Result 的未决组合仍属 live-required，不得先行冻结。
- **Fillet**：control 以 distance/conic/curvature 判别；conic 要 rho，curvature 要
  magnitude；partial.start 以 position/entity/offset 判别并要求各自字段。
- **Hole**：`endBound=blind` 要 depth，upToEntity 要 endRef；`startPlane=selected`
  要 startPlaneRef；`holeType=tapped` 要 tapped 子对象，其余分支不得偷填该对象。
- **Pattern**：`kind=linear|circular` 是互斥判别分支；方向、距离、数量各随分支
  必填；scope=part/feature/face 约束实体过滤与可选项，seed/路径保持顺序。
- **Transform**：method 以 line/points/distance/xyz/mateConnectors/rotate/
  copyInPlace/scale 判别；points 要 from/to，rotate 要 axis+angle，scale 要 factors。
- **Plane**：八种 type 各自声明参考输入；threePoint 恰好三点，midPlane 恰好两平面；
  tangent 的 point/plane 按条款条件必填并互斥，几何合法性另由 acceptance 验证。

### 2.3 FeatureDefinition 与 FeatureInstance

```ts
interface FeatureDefinition {
  interfaceId: string;
  version: { paramsVersion: number; definitionVersion: number };
  paramsSchema: VersionedStrictSchema;  // 条件必填 + 判别 union + ParamValue/Tolerance
  // 定义只持有“选择约束/可接受的查询能力”，不持有具体 QuerySpec（具体查询是实例的设计意图）
  inputSpecs: Array<{ inputId: string;
    acceptedQuery: QueryCapabilitySpec;      // 允许的 entity kinds/provenance/propagation
    selection: SelectionConstraintSpec;      // filter/min/max/ordered/允许的传播
    multiplicity: { min: number; max: number | null };
    ordered: boolean }>;
  outputSpecs: Array<{ portId: string; bodySet: BodySetSpec;
    kind: BodyKind; revision: OutputRevisionRule }>;
  uiSchema: UiSchemaProjection;         // 由 fieldMetadata 投影，不另造默认值
  evaluator: FeatureEvaluatorSpi;       // 只生成/调用 OpPlan，不直接调 kernel
  migrations: FeatureMigration[];
  conformance: ConformanceRef;
  provenance: DefinitionProvenance;
}

interface FeatureInstance {
  featureId: FeatureId;
  interfaceId: string;
  version: { paramsVersion: number; definitionVersion: number };
  params: Record<string, ParamValue>;
  // 实例持有查询+作用域意图（每个 inputId 一份 SelectionInput），
  // 结构对齐 ADR-MAP-06 的 SelectionInput（QuerySpec + RefScope + 可选 compiled refs）
  queries: Record<string, SelectionInput>;
  suppressed: boolean;
  name: string;
  historyPosition: HistoryPosition;
  // 注意：不在 FeatureInstance 上持久化 active ConfigContext；
  // ConfigContext 由 command/eval/RefScope 承载（ADR-MAP-13），切换选择不改写实例。
}
```

- Definition 与 Instance 分离：定义持有行为/校验/迁移，实例只持有设计意图和版本
  pin，不复制 evaluator 行为。`historyPosition` 是历史位置，不是 featureId。
- **定义不含具体 `query: QuerySpec`**：定义只声明可接受的查询能力/选择约束；
  **实例的 `queries` 才是每个 inputId 的 `SelectionInput`**（查询意图 + RefScope +
  可选 compiled refs），避免“定义里有具体查询、实例可无查询”的矛盾，也避免把
  选择约束复制到定义和实例两处。
- **不在实例上持久化 active `ConfigContext`**：ConfigContext 是一次 preview/
  commit/eval/read 的选择，由 command/eval/RefScope 承载（ADR-MAP-13）；切换配置
  不改写任何 FeatureInstance。配置规则单独版本化保存。
- 输入保存查询意图及顺序/多重性；不得只存解析后的裸 FaceRef 数组。输出声明
  port、body-set、kind 和 revision 规则，实际消费绑定具体 `OutputRef`。
- evaluator 只能在验证后的参数、已解析查询和 GeometryContext 上构造 OpPlan；
  preview/commit 共用 validate→plan，失败、歧义和未知高版本均 fail-closed。

### 2.4 OpDefinition 与 OpRegistry

```ts
interface OpDefinition {
  opType: string;
  opVersion: number;
  definition: ConditionalInputUnion;   // Context/Id/Query/ValueWithUnits/
                                       // Transform/Plane/Line + 条件必填
  outputKinds: BodyKind[];
  failure: { failed: FailureModel; partial: PartialCommitPolicy };
  kernelCapability: VersionedCapabilityRequirement;
  conformance: ConformanceRef;
}
```

- **OpRegistry 是 op 的唯一注册来源**，键为 `(opType, opVersion)`；feature 组合
  **1..N** 个已注册 op，同一 op 可被多个 family 复用。未知 op/version、缺失能力
  或不满足条件字段必须 fail-closed，禁止静默换 op 或降级语义。
- `Context` 是求值上下文；op 内 `Id` 只服务计划内关联/provenance，不得成为持久
  Feature/Topology 身份。Onshape op 名称和局部数字 ID 不复制成后端 RPC。
- `OpResult` 沿用 ADR-MAP-01：done/partial/failed + created/modified/consumed/
  producedPorts/receipts/diagnostics。partial 默认仅诊断且非持久；只有显式
  savepoint commit、标记 partial/faulted 并阻断下游时才允许保留。
- kernel capability 只描述版本化能力要求与 conformance，不向 feature/recipe 泄漏
  kernel 类型或句柄；未授权/未支持能力保持 fail-closed。

### 2.5 Recipe 与 AI Agent（MAP-D16）

```ts
interface DefinitionProvenance {
  origin: "builtin" | "recipe" | "agent" | "external";
  authorRef: ActorRef;
  signature?: SignatureRef;
  trustLevel: "builtin" | "verified" | "untrusted" | "revoked";
  recipeHash?: string;
}

interface RecipeDefinition {
  recipeId: string;
  recipeVersion: number;
  interfaceId: string;
  paramsSchema: VersionedStrictSchema;
  inputs: FeatureDefinition["inputSpecs"];
  declaredPorts: FeatureDefinition["outputSpecs"];
  steps: Array<{ stepId: string; opType: string; opVersion: number;
    needs: string[]; args: Record<string, RecipeValue> }>;
  registryPins: Record<string, string>; // op/definition version + contractHash
  provenance: DefinitionProvenance;     // origin=recipe|agent|external
}

// Recipe 的实参必须是类型化的 RecipeValue，能表达 op 输入代数：
// 数值/单位/表达式、QuerySpec、Transform/Plane/Line/CoordSystem、
// 以及对前序 step 输出的引用（StepOutputRef），不能只是 ParamValue|QuerySpec。
type RecipeValue =
  | ParamValue
  | { kind: "query"; value: QuerySpec }
  | { kind: "transform"; value: TransformSpec }
  | { kind: "plane"; value: PlaneSpec }
  | { kind: "line"; value: LineSpec }
  | { kind: "coordSystem"; value: CoordSystemSpec }
  | { kind: "stepOutput"; stepId: string; portId: string }; // 引用前序 step 的产出端口
```

- 每个 `args` 必须按 pin 的 `OpDefinition` 做**逐字段类型校验**（Transform/
  Plane/Line/StepOutputRef 的类型、单位、条件必填、来源 step 是否存在）；未通过
  即 fail-closed，不得用未类型化数组/字符串约定凑数。

- **Recipe 只是声明式组合**：已注册 op + params/表达式 + QuerySpec + 显式依赖与
  声明 ports；不包含任意代码、动态 import、`eval` 或自造表达式运行时。表达式仍受
  ADR-MAP-04 的纯 AST、单位和作用域约束；cycle、多生产者、未知字段一律拒绝。
- **结构式沙箱**：recipe 数据作用域内不存在 kernel、DB、network、briefcase 或
  文件句柄，也没有获取它们的 API。编译器只把 steps 编成普通 OpPlan，经与内建
  feature 相同的 GeometryService、savepoint、preview/commit、undo 和 receipt 路径。
- **AI agent 是一等作者**：agent plan JSON 与可复用 recipe 是同一种版本化制品，
  不经过自由文本到私有脚本的二次转录。二者使用同一 registry/schema/capability
  校验；agent-authored recipe 的安装、更新和写提交必须走标准 FeatureOp envelope、
  actor/audit 与 **HITL**，不得静默执行或假成功。
- provenance 随 definition 与实例 pin 保存；`recipeHash` 用于完整性/缓存/审计，
  不替代 FeatureId、OutputRef 或输出 revision。签名与 trustLevel 决定准入，
  revoked/untrusted/未授权 recipe fail-closed；外部分享 ACL 不在本 ADR 实现范围内。
- **版本 pin + 显式 update**：源 recipe 或 op 发布新版本不改变既有实例。update
  是独立文档动作，先校验迁移、展示定义/端口差异与 preview，再由用户明确提交；
  不得在打开文档或 rebuild 时自动升级。
- **范围说明**：recipe 产品化需要单独的 D1-2 范围修订。该方向已获 Owner 批准，
  但正式范围修订仍须另案记录；本 ADR 只批准内部契约设计，**不宣称 Custom
  Features/recipe 产品化已实现或已获实施授权**。FeatureScript 级 parser/VM/IDE
  语言平台继续后置，不属于 recipe SDK。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 继续维护 21 类型的多注册点 | 拒绝 | DTO/UI/MCP/后端漂移；无逐行证据、版本与迁移 |
| 单一 god manifest 包含所有实现 | 拒绝 | family 无法独立演进；把执行器、内核与契约重新耦合 |
| 照搬 Onshape DTO/op 函数为公共 RPC | 拒绝 | 固化局部 ID/authoring 语义，且违反 P0-05 单一公共管线 |
| 直接开放任意脚本/FeatureScript 平台 | 拒绝 | 沙箱、版本、信任和迁移成本过大；不是 recipe 的必要条件 |
| **版本化 registry + Feature/OpDefinition + 声明式 recipe** | **采用** | 接口与 op 各自单源、可生成/迁移；内建与 agent 共用执行/HITL/conformance |

## 4. 后果

### 正面

- 每个接口的字段、默认值来源、条件规则、端口和验收可机器检查；新增 family 只需
  definition/op/extension，不再修改所有注册点。
- FeatureInstance 可重放、可迁移；OpRegistry 让 feature→N op、op 复用和能力门禁
  有一致契约，同时保留现有 P0-05 公共写管线。
- 内建、recipe 与 agent 使用同一计划/求值/undo/receipt；recipe 可复用、可审计、
  可版本 pin，结构式沙箱避免把安全寄托在提示词或 VM 禁令上。

### 负面/风险

- 需要 registry 对账、生成器、canonical hash、严格 schema、迁移 fixture 和 UI/MCP
  投影同步建设；任何“生成后手改”都会重新制造多事实源。
- 判别 union 和条件规则会暴露旧数据/旧客户端不合法；dual-read 与迁移工作量显著。
- recipe 的端口兼容、op 版本升级、信任撤销与依赖更新会形成供应链治理成本；
  结构式沙箱不替代 ACL、配额、审计、HITL 或真实栈安全测试。

## 5. 迁移与回滚

1. **AG0→AG2**：保留现有 schema/对账/needs-review 清单为输入；先完成 158/150/
   122 与 153 去重，再生成完整 registry。21 FeatureTypes + 既有草图逐行登记
   `migration.fromLegacy`，不把子集数量写成目标覆盖。
2. **旧 params**：按 family additive dual-read；唯一映射才升级，未知字段、未知高
   版本、条件冲突或不能唯一映射的引用 fail-closed。禁止批量重写旧文档，除非另有
   Owner 批准、备份、dry-run/verify/rollback。
3. **旧 evaluator**：先包成 FeatureDefinition + op adapter；单输出暂合成 main port，
   新写逐步只发 registry 版本。旧 manifest/解析器转只读兼容层，不得长期成为第二
   authoring 来源或第二执行语义。
4. **recipe**：默认关闭产品入口；仅契约/内部原型阶段允许构造 fixture。未知 op、
   hash/pin 不符、签名/trust 不满足或 HITL 缺失时不得生成写事务。
5. **回滚**：新生成器和 recipe 准入可独立默认 off；回滚恢复上一稳定 reader/
   evaluator，但不得降级已写 schema 或篡改 contractHash。迁移后旧 reader 只能显式
   只读/受限，restore 不得产生 legacy-schema head。

## 6. 验收映射（全部 status=not-run）

| 验收 | 本 ADR 的可执行通过条件 |
|---|---|
| **AT-03 Contract** | registry/OpRegistry 单源且 generated diff=0；21+sketch 迁移子集逐行可追踪；完整目标 registry 先对账再生成；strict unknown-key、unknown high-version fail-closed；旧 fixture、N-1、migration dry-run/rollback、manifest/contractHash 握手通过 |
| **AT-19 122 interface conformance** | 每行有 interfaceId/family/evidence/defaults/acceptance/migration/hash；10–15 个代表接口按 WP-20 完成 T0–T3，含 Extrude/Fillet/Hole/Pattern/Transform/Plane 的条件与互斥负例；全部 needs-review/live-required 不冻结、不记 full、无伪造 realStackRef；新增 dissimilar family 不改执行架构 |
| **AT-20 Recipe/custom feature** | ≥3 op 的 recipe 与内建 feature 的 preview/commit/undo/receipt 一致；未知 op、未授权/revoked recipe、句柄逃逸和 cycle 均 fail-closed；版本 pin 在源更新后不变，显式 update 才迁移；agent plan 与 recipe 同制品、同 registry 校验、同 HITL/audit |

- T3/realStackRef 只能引用真实 iModel/RPC/schema/transaction 栈证据，不得以
  jsdom-only、静态 schema 通过或 mock OpPlan 代替。
- AT-16/17/18 分别验证参数、Query 与 Feature/Op runtime；本表不借用它们的未来
  结果提前宣称 AT-03/19/20 通过。所有证据产生后仍需独立复核。

## 7. 不宣称

- 不宣称完整 122 行已生成、已冻结、已实现或已覆盖；不宣称任何 needs-review/
  live-required 已裁决，不宣称 21 类型等同目标全集。
- 不宣称 Manifest 生成器、Feature/Op SDK、OpRegistry runtime、迁移或 recipe
  沙箱已经实现；不宣称 agent/custom feature 产品能力已经开放。
- 不宣称 AT-03/AT-19/AT-20 已运行或通过；当前统一为 **not-run**。
- 不宣称本 ADR 构成 D1-2 正式范围修订、独立 ARB/Legal 意见、商业发布或许可结论；
  不改变 G0/G1/Stage 1 状态，也不授权新产品写路径。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（Contract draft；非实现授权）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| D1-2 范围修订 | 另案记录 | — | 方向已获 Owner 批准；产品化仍须单独范围修订 |
| Legal（如涉及许可/分发/签名信任） | 待独立结论 | — | 未签；相关项保持 blocked |
