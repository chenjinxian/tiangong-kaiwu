# v2 草图尺寸表达式 Phase A 实现证据（工作树）

- 日期：2026-12-10
- 状态：**Phase A 工作树实现 + 本地测试证据；未 commit、未 push、未发布、未启用。**
- 依据：`docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
  （Draft）§3.1/§3.2/§3.3/§3.8/§3.10 切片 A。
- 范围：shared 契约 + 私有 modeling-server 权威求值/守卫 + StandaloneDb 与真实
  worker（test-only）证据。**不含** auto-driven/`acceptAsDriven`（Phase C）、
  driven solved 显示、变量传播（Phase D）、Web 表达式输入/显示/开关。
- 不宣称：本证据不是 AIRR 批准、不是 CCB 签收、不是能力启用、不是 release、
  不是 Onshape 1:1、不是 Gate/Stage 变化。G0 NO-GO、G1 formal 0/15、
  Stage 1 未启动、无 release 均不变。

---

## 1. 契约变更（shared，additive）

### 1.1 `SketchDimensionConstraint.expression?`

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  - `SketchDimensionConstraint` 新增 optional `expression?: PersistedExpression`
    （`text` + `parserVersion` + 可选 `sourceHash` + 必填
    `expectedDimension`/`defaultUnit` 的 v2 尺寸语义；AST 不持久化）。
  - `nominal: Quantity` 仍是必填求值快照；有 expression 时由后端权威求值覆盖。
  - strict parser 新增 `"expression"` 允许键、shape/元数据/sourceHash/driving 校验。
  - 新增 `SKETCH_DIMENSION_EXPRESSION_SPECS`（11 子族）：
    - length 子族（horizontal/vertical/minimumDistance/diameter/radius/arcLength/
      splinePoint/sketchToPlane/centerline）：`expectedDimension={length:1}`、
      `defaultUnit="mm"`、变量类型 length/number、域 `finite>0`；
    - angle：`{angle:1}`/`deg`、angle/number、域 `0<rad<π`；
    - conicRho（ratio）：`{}`/`unitless`、仅 number、域 `0<rho<1`。
  - 设计事实进入 canonical JSON，因此 `expression` 文本/版本/元数据变化会改变
    designHash（文本变化即使求值相同也改变；shared 以 canonical digest 测试，
    私有以 `designHashOf(sketchCanonicalJson(design))` 路径覆盖）。
  - solver-neutral IR **不变**：`buildSolverNeutralIr` 只带
    `{subfamily, nominal, driving, branch}`；expression 在 IR 之前求值。

### 1.2 strict parser 稳定诊断

顶层诊断码固定为既有 `sketch/invalid-dimension`，`details.reason` 为稳定判别：

| reason | 触发 |
|---|---|
| `expressionRequiresDriving` | `driving=false` + expression |
| `expressionShapeInvalid` | 非对象/未知键/AST（`ast`/`astJson`）/非法字段（`details.expressionCode` 保留底层 ParamError code） |
| `expressionEmpty` | 空文本 |
| `expressionLengthLimit` | 文本 > `MAX_EXPRESSION_LENGTH=1024`（UTF-16） |
| `expressionParserVersionUnsupported` | parserVersion 非 1/2 |
| `expressionMetadataRequired` | 缺 `expectedDimension` 或 `defaultUnit` |
| `expressionExpectedDimensionMismatch` | 元数据与子族不符 |
| `expressionDefaultUnitMismatch` | defaultUnit 与子族不符（canonical） |
| `expressionSourceHashMismatch` | `sourceHash` 与文本 SHA-256 不符 |

旧设计（无 expression）解析结果逐字不变；旧 backend 的旧 parser 对未知
`expression` key 保持未知键稳定拒收、零写。

### 1.3 v2 编辑 op

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  - `updateConstraintDimension.expression?: PersistedExpression | null`
    三态：缺省=保持；`null`=显式清除；对象=设置（同一 op 必须带 `nominal`）。
  - `createConstraint.dimension.expression` 走同一 `SketchDimensionConstraint`。
  - 不新增 RPC 方法；`interfaceVersion` 保持 **1.90.0**（未发布列车扩 scope）。
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  - update op 允许键新增 `expression`；严格解析三态、设置时必须 `driving!==false`、
    必须同批 `nominal`、空 op（三者全缺）稳定拒收。
  - createConstraint 仍由 shared `validateSketchConstraint` 统一校验。

### 1.4 单一求值 helper（shared，纯函数）

- 新增 `luban-cad/packages/shared/src/modeling/sketch-dimension-expression.ts`，
  经 `modeling/index.ts` 导出。
- `evaluateSketchDimensionExpressionVariables(variables)`：变量表展开一次；
  Any 行永不数值化；重复名/循环/语法/非有限 → 表级稳定失败。
- `evaluateSketchDimensionExpression({subfamily, expression, variables|variableTable})`：
  - 复用 `evaluatePersistedExpressionV2`（parserVersion 1 走 v1 reader，绝不静默
    重解释为 v2）；无第二套 parser、无 `eval`/`Function`；
  - 直接引用类型门：length 子族 length/number，angle angle/number，rho 仅 number，
    Any 显式拒绝；未定义名称仍由求值器报 `unknownVariable`（类型门不改写）；
  - 单位：length→mm、angle deg→rad、ratio unitless（`convertQuantity` canonical）；
  - 域：length `finite>0`、angle `0<rad<π`、rho `0<rho<1`；
  - 稳定错误码：`expression/empty|lengthLimit|syntax|unknownVariable|cycle|
    duplicateName|invalidName|nonFinite|divisionByZero|invalidUnit|
    dimensionMismatch|unsupportedType|sourceHashMismatch|variableTypeMismatch|
    valueOutOfRange|invalidMetadata|unsupportedSubfamily`。
- `sameSketchDimensionQuantity`：canonical unit/dimension/value 严格比较（快照漂移检测）。
- 实现选择（严于 Draft 的「建议」）：v2 尺寸 expression **必须**显式
  `expectedDimension`+`defaultUnit`，避免 unitless 静默回退字段单位。

---

## 2. 私有权威求值/写入（modeling-server）

### 2.1 写入路径（`SketchDesignPersistence`）

- `applySketchEdit` 与 `previewSketchEdit` 在
  「物化候选 → **求值/守卫** → 严格 parse → designHash → solve → 写事务」的
  求值位置插入 `resolveSketchEditDimensionExpressions`：
  - 新设/修改的 expression：用后端求值结果覆盖客户端 `nominal`；客户端值不被信任；
  - conicRho：求值结果同时进入 `dimension.nominal` 与 `geometry.rho`（materialize
    之前完成，strict parser 继续强制两者相等）；
  - 无 expression：不读/不求值变量表；
  - 未在本批次改变的 expression：重新求值并与已存 `nominal` 比较；失败或不一致
    → `expressionStale`（零写，不静默改写其它尺寸）；
  - 数值编辑但未显式清除表达式 → `expressionNominalRequiresClear`；
  - 切 driven 但未 `expression:null` → `expressionClearRequiredForDriven`；
  - 设置表达式缺 nominal → `expressionNominalSnapshotRequired`；
  - driven + expression → `expressionRequiresDriving`。
- 失败面：顶层仍 `sketch/edit-batch-invalid`（不扩公共错误码 union），
  diagnostics `code="sketch/invalid-dimension"`、`details.kind` 为稳定 reason；
  `opIndex/path/constraintId` 有则携带。任何失败都在事务/solve 之前，零写。
- `ApplySketchEditInput` 新增可选 `variables`（v1 `VariableDto[]` 结构兼容）；
  RPC enforce 路径在**请求或已存设计**含 expression 时从唯一变量表读取一次并传入
  （无 expression 的批次不读表）；变量表损坏 → `variableTableInvalid` 零写，
  绝不当作空表。

### 2.2 默认 off 门（`SKETCH_V2_DIMENSION_EXPRESSION`）

- `SketchV2Rpc.ts`：`off|shadow|enforce`，缺省/空/非法值一律 **off**。
- `FeatureRpcImpl.applySketchEdit`：
  - expression-bearing 批次 + `off` → 稳定失败（`sketch/edit-batch-invalid`，
    error 前缀 `SKETCH_V2_DIMENSION_EXPRESSION=off`），零解析后 DB 写；
  - `shadow` → 复用既有 `previewSketchEdit`（求值/严格校验/求解诊断）后返回
    shadow 零写失败；
  - `enforce` → 正常写入。仍受 `RPC_SKETCH_V2_MODE` 与 `SKETCH_V2_SOLVER_MODE`
    既有门控；本次不改变 solver 默认 off。
- 默认能力未启用；Web 未改；无 UI 入口。

### 2.3 `updateVariables` Phase A 漂移守卫

- `FeatureService.precomputeVariablesWrite`（apply 与 preview 共用）在变量表
  shape/求值校验后、任何写事务前调用
  `guardV2DimensionExpressionsForVariables`：
  - 扫描当前 scope 的 v2 设计行（`paramsVersion=2`，读唯一 SketchDesign aspect +
    strict parse）；无 v2 尺寸 expression → **不读/不求值表**，v1 行为逐字不变；
  - 有 expression：用**新变量表**求值所有已存快照并与已存 nominal 比较；
  - 任一失败/漂移 → 整个变量 op 拒收（稳定 reason `expressionStale` /
    `variableTableInvalid` / `v2DesignUnreadable`），零变更、无假成功；
  - 结果一致（含幂等写、未引用变量变更）→ 允许变量表写入。**不传播**。
- v2 设计行不可读时 fail-closed（不能证明无 expression），不跳过。

### 2.4 求解器消费

- 私有 dispatcher 既有 `if (!dimension.driving) return []` 不变；expression
  永远不进 IR。driven/auto-driven 语义未改。

---

## 3. 测试与结果

### 3.1 shared（公共仓）

- `corepack pnpm@10 --filter @luban-cad/shared run build`：**PASS**。
- `corepack pnpm@10 --filter @luban-cad/shared run test`
  （`tsc -p tsconfig.test.json && vitest run`）：**64 files / 2241 tests PASS**。
- `eslint "src/**/*.ts"`：本切片新增文件无 lint 错误；仓内仍有 **5 个既有**
  lint 错误（来自其它未提交改动：`sketch-v2.test.ts` 的 shadow、
  `sketch-v2-delete.test.ts` 未使用符号、`v2-fields.ts` 的 `Math.hypot`），
  不在本切片修复范围。
- 新增/扩展：
  - `modeling/sketch-dimension-expression.test.ts`：变量表展开、类型门、单位/域、
    未知/循环/重复/非有限/超长/sourceHash/确定性/无代码执行；11 子族 spec。
  - `modeling/sketch-v2.test.ts`：expression design 往返、canonical digest 变化、
    driven 拒绝、AST/未知键/空/超长/parserVersion/元数据/sourceHash 拒绝、
    IR 不含 expression。
  - `rpc/sketch-v2-rpc.test.ts`：create/update expression 三态、缺 nominal/
    driven+expression/未知字段/超长/parserVersion 拒绝、旧载荷不含 expression。

### 3.2 私有（私有仓，StandaloneDb `--no-file-parallelism`）

| 套件 | 文件数 | 测试 |
|---|---|---|
| Phase A expression（deterministic double） | 1 | 8 PASS |
| Phase A real-worker conformance（test-only） | 1 | 1 PASS |
| `FeatureRpcImpl.sketchV2` | 1 | 44 PASS |
| Persistence/solverPort/conicRho/sharedVertex/VariablesFlow | 5 | 111 PASS |
| SketchExpressionFlow/FeatureExpressionFlow/v2Params/N9/v2Write | 5 | 159 PASS |
| VariablesAnyPolicy/PartStudioMigration.v2Reject/SketchDesignService/createWithElement/FeatureRpcImpl | 5 | 71 PASS |
| **合计（定向 + 相关回归）** | **18** | **394 PASS** |

- 私有 `corepack pnpm@10 run build`（tsc）：**PASS**。
- Phase A StandaloneDb 覆盖：
  - `#len=10` 的 h/v 尺寸 → 设计 nominal=10 mm（客户端 999 被覆盖）、IR 只有
    10 mm、无 expression；表达式更新→20、显式清除→12；conicRho expression
    →`nominal.rho=geometry.rho=0.25`。
  - 零写失败：unknown/cycle/type mismatch/negative/non-finite table/sourceHash/
    超长/driven+expression/numeric-without-clear/stale drift；revision/designHash/
    constraints 不变。
  - `updateVariables`：引用变量 10→20 → 整 op 拒收（error 含 `expressionStale`），
    表保持 10；新增未引用变量、幂等重写 → 允许。
- 真实 worker 一致性（test-only，私有仓；不记录私有路径/native 证据）：
  生产 solver port + 真实 dispatcher + StandaloneDb，`#len=10` 驱动 10×10 矩形
  → solve 非 failed/over，输出生产者重解最终设计并提取**1 个 Region、area≈100**；
  IR 尺寸 nominal=[10,10] 且无 expression。该测试是进程内隔离路径，**不占用**
  Hub/MS/Azurite 真栈端口（未按 `docs/PORTS.md` 起隔离栈）。
- 未运行：完整私有仓全量（时间/真栈限制）；未跑隔离 Hub/MS/Azurite 真栈 e2e。

### 3.3 冻结/契约门（公共仓）

- `node scripts/check-modeling-freeze.mjs --update`：
  `sourceHash=sha256:1107c3542b1a46c7874aab7070caa55a3815e40c90d73420dfb31893ae611ba6`，
  36 modules（新增 `sketch-dimension-expression.ts`）。
- `node scripts/check-contract-freeze.mjs --update`：
  `LubanFeatureRpcInterface` 1.90.0
  `sourceHash=sha256:7ac34ebd98544976b4e07d33ae339ade9e55bd9cc9de034c5fa19ec75e4033a4`。
- `node scripts/check-rpc-validator-freeze.mjs --update`：
  `v2-fields` `sourceHash=sha256:999a686d38bea2cb7299ae1eddae706ff61e9b75efa788f219fdb139c6c65ce8`。
- `node scripts/generate-contract-bundle.mjs`：bundle 写出；
  `node scripts/check-contract-bundle.mjs --mode ci`：**OK**（RPC 1.90.0、
  modeling-contract/1 36 modules；工作树 dirty，release 前须从 clean commit 重生成）。
- `interfaceVersion` **保持 1.90.0**（未发布列车扩 scope；CCB 未签收）。
- 本证据未修改 `docs/README.md`、checkpoint/plan/cutover/CCB/freeze 矩阵（主会话集成）。

---

## 4. 仍开放 / 风险

1. **Phase C 未实现**：auto-driven/`overConstrainedPolicy`/`acceptAsDriven`/成功
   `adjustments` 回执均未做（D-R4、`SK-D10` live 待采集）。
2. **driven 未做**：driven 显式切换 UI、灰显、driven solved 显示/回执、双击 no-op
   保持现状；`updateConstraintDimension.driving` 已有契约但本切片未新增 UI。
3. **Phase D 未实现**：变量变更传播到 v2 设计；当前任何影响的变量写整 op 拒收。
   `updateVariables` 的 v2 设计不可读也会 fail-closed（不能证明无 expression）。
4. **Web 未改**：无表达式输入、`#` 补全、`ƒ`/气泡、`Show expressions`、driven
   右键/toast；v2 值弹层仍按现状本地拒绝表达式（默认 off，无入口）。
5. **真栈 e2e 未跑**：本证据只有 StandaloneDb + 真实 worker（隔离进程）路径；
   未跑 Hub/MS/Azurite 隔离真栈，也未证明 artifact/部署形态。
6. **版本列车/CCB**：additive 字段并入未发布 1.90.0；旧 backend 仍按未知键拒收
   （零写），但 1.90.0 未发布/未签收，不能依赖握手拦截新载荷；shared→backend→web
   必须同批发布。
7. **表达式的 70 字符显示截断、负值/翻向、单位显示策略**未实现（按设计后置）。
8. **严格元数据**：本实现要求 v2 尺寸 expression 显式
   `expectedDimension`+`defaultUnit`（Draft 为「建议」）；如 Owner 要求可选元数据，
   需回到设计裁决，不能静默放宽。
9. **未 commit/push/publish**；两仓工作树均包含其它既有改动，集成时须只挑选本切片
   文件与证据。

---

## 5. 本切片触及文件（相对路径）

公共仓：

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/sketch-dimension-expression.ts`（新）
- `luban-cad/packages/shared/src/modeling/sketch-dimension-expression.test.ts`（新）
- `luban-cad/packages/shared/src/modeling/index.ts`
- `luban-cad/packages/shared/src/modeling/sketch-v2.test.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/sketch-v2-rpc.test.ts`
- `docs/architecture/modeling-contract-freeze.json`
- `docs/architecture/contract-freeze.json`
- `docs/architecture/rpc-validator-freeze.json`
- `docs/contracts/contract-bundle.json`

私有仓（仓外，仅列模块职责，不写绝对路径/源码）：

- `modeling-server/src/feature/SketchDimensionExpressionResolution.ts`（新）
- `modeling-server/src/feature/SketchV2ExpressionGuard.ts`（新）
- `modeling-server/src/feature/SketchDimensionExpression.phaseA.test.ts`（新）
- `modeling-server/src/feature/SketchDimensionExpression.worker.test.ts`（新）
- `modeling-server/src/feature/SketchDesignEditBatch.ts`
- `modeling-server/src/feature/SketchDesignPersistence.ts`
- `modeling-server/src/feature/SketchV2Rpc.ts`
- `modeling-server/src/feature/FeatureService.ts`
- `modeling-server/src/feature/FeatureRpcImpl.ts`
- `modeling-server/src/feature/FeatureRpcImpl.sketchV2.test.ts`
