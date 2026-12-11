# Phase 1A 契约/CCB 版本包：shared Conic / Normal 目标策略 / backend extractor v2（2026-12-08）

> **状态：CCB packet / Proposed。**
> 本文**不是批准、不是实现授权、不是冻结闭合、不是发布、不是能力 full、不是
> Gate/Stage/release 证据**。任何“可发布/可启用”的结论必须由 CCB（非 requester
> P1 契约 owner，必要时 ARB）与 Owner 另行签字。
>
> 任务：Phase 1 v2-only 执行计划 **V2-B04**（契约版本/CCB 包：shared conic/normal、
> backend extractor v2、freeze/bundle/interfaceVersion）。
>
> 编制基线：public `HEAD=9cef2fd90b0c000935871a318e8ad5d185f07cec`（branch
> `stage0b-gate-only-20261202`，2026-12-08）。shared 与私有 backend 的相关改动均在
> **工作树**，未 commit/push；本包未改变这一状态。
>
> 依据：
> - `INTERFACE-FREEZE-MATRIX.md`
> - `docs/architecture/{contract-freeze.json,modeling-contract-freeze.json,rpc-validator-freeze.json}`
> - `docs/contracts/contract-bundle.json`
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（1.89.0）
> - `PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`（V2-B04）
> - `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
> - `OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
> - `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
> - `ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
> - `AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`
> - `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`、`ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
> - `CONTRACT-CHANGE-BOARD.md`
>
> 边界：本文件只新增文档；未改任何 JSON、版本常量或产品代码；未 commit/push；
> 未发布；不写私有仓路径、私有源码或 native 构建证据。
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> **2026-12-09 状态更新（不改变本包 Proposed/CCB 结论）**：V2-B01 显示/拾取
> S0/S1/S2 与 C13-W1 `Sketch.Conic` 工具壳已实现，均默认 off；B01 隔离真栈
> **2/2 PASS ×3**；W1 **未注册**；W1 隔离真栈 UI e2e **2/2 PASS（test-only
> 注册，含写目标切换/右键退出零写；硬化后复验 PASS）**。C13-W1 one-undo 分组
> 已实现（默认 off；隔离真栈 on 195/off 194 + W1 UI flag-on undo/redo PASS），
> 但产品启用/CCB、注册、K10、
> 闭环 Region、conic sampler freeze、bundle clean、配对发布仍未完成。下文凡
> “无 v2 显示/拾取、无 C13 W1 工具”均按 2026-12-08 基线阅读，以本状态更新为准。
>
> **2026-12-09 契约版本列车更新（仍为 Proposed / CCB-pending；不是发布）**：工作树已按
> Owner 2026-12-09 最优路线把 `LubanFeatureRpcInterface.interfaceVersion` 1.89.0→
> **1.90.0**，加入 SK-C13 `createEntity.vertexAttachments`/`mergeVertices` 与 v2
> `conic` 可写白名单（**不新增 RPC 方法**；legacy 方法/`LubanRpcInterface` 1.1.0/
> IPC 1.1.0/package 1.0.0 不变）。`contract-freeze.json`、
> `rpc-validator-freeze.json`、capability ledger、contract bundle 与 feature manifest
> 已通过各自生成器重生成：`check-contract-freeze` / `check-modeling-freeze` /
> `check-rpc-validator-freeze` / `check-contract-bundle --mode ci` **PASS**；
> `--mode release` 仍 **FAIL（`source.dirty`）**。CCB/ARB 未签字、未 commit/push、
> 未发布、未启用。D2（conic/fitSpline 包根导出 freeze）仍开放；D7（R2 应用层版本门）
> 仍未实现。下文 1.89.0 数值按 2026-12-08/09 早时点阅读。

---

## 0. 结论摘要（供 CCB 先读）

| 问题 | 结论 |
|---|---|
| 本包是否批准任何事？ | **否。** Status=Proposed；需 CCB/Owner 决策，不由本文推导。 |
| 哪些变更触达 wire？ | **conic：是**（既有 `applySketchEdit`/`getSketchDesign` 的 v2 DTO 可携带 conic；v2 严格 parser 接受 conic）。**Normal：否**（DTO 形状不变，仅 v2 设计解析行为收紧）。**extractor v2：否**（私有派生缓存版本）。 |
| 是否已 bump `interfaceVersion`？ | **工作树已 bump 1.89.0→1.90.0**（2026-12-09，Owner 最优路线；SK-C13 additive、不新增 RPC 方法）；**CCB/ARB 未签字、未 commit/push、未发布、未启用**。本包原建议 1.90.0 的判定不变。 |
| freeze/bundle 当前状态？ | 四个 manifest/bundle 已按生成器重生成：Feature 1.90.0/`454c7d58…`、v2-fields `441cd48d…`、modeling 35 modules `fff94cc3…`（未变）、capability ledger `374d28da…`、bundle `d14e5975…`（dirty）。`check-contract-freeze`/`check-modeling-freeze`/`check-rpc-validator-freeze`/`check-contract-bundle --mode ci` **PASS**；`--mode release` **FAIL（`source.dirty`）**。D2 根导出 freeze 仍缺。 |
| 能否发布？ | **不能。** C13-W1 未产品注册/启用、无 CCB 签字、无 clean bundle/provenance；one-undo flag 待 CCB；K10/闭环 Region 未完成；当前无 release。 |
| 主要缺口 | C13-W1 真栈 UI/注册/W1 硬化；K10 fitSpline/Normal solver；conic 闭环 Region；conic sampler 无独立 freeze；bundle EOL/clean 重生成；混合栈应用层版本门（R2）；one-undo 默认 off 的启用决策。 |

**需 CCB 决策的最小集**：D1（版本列车）、D2（sampler/根导出 freeze）、
D3（批次范围）、D7（R2 应用层门）、D8（bundle EOL/可复现）；其余见 §7。

---

## 1. 变更清单

### 1.1 public `@luban-cad/shared`

| 变更 | 公开落点（符号） | 语义 | 当前状态 |
|---|---|---|---|
| 新增 `conic` entity kind | `modeling/sketch-ir.ts`：`SKETCH_ENTITY_KINDS` 13→14、`SketchEntityGeometryMap`、`SKETCH_ENTITY_GEOMETRY_KEYS`、`KIND_INFO_LIST` | v2 内 additive kind；`profileEligibleByKind=true`、`profileReason="normalCurve"`、`closedByKind=false` | 工作树；默认 off（B1 gate `conic` 仍 `pending`） |
| `ConicEntityGeometry` | `modeling/sketch-ir.ts` | `start/end/control: SketchPoint2` + `rho`；`0<rho<1`；`start≠end`；不按 kind 断言闭合 | 工作树 |
| v1/v2 代际门 | `modeling/sketch-ir.ts` | `paramsVersion:1` 携带 conic → `sketch/unsupported-legacy-kind`；v2 接受 | 工作树 |
| conic sampler | `src/sketch/conic.ts`；经 `src/index.ts` 导出 | rational quadratic Bézier；`w=rho/(1-rho)`；64 段/65 点确定性采样；rho 分类（椭圆/抛物线/双曲线）；退化标记（control 与端点重合、共线）；纯函数，不求解/不建 Region | 工作树；**未被任何 freeze manifest 覆盖** |
| Normal 目标策略 | `modeling/sketch-ir.ts`：`validateSketchDefinitionV2`/`parseSketchDefinitionV2` | 仅 v2 设计 parser：normal 恰 2 个 **entity** binding，且为 `line + fitSpline`（顺序不限）；拒绝 vertex/origin/external、line+line、非有限几何；不写 `continuity`；**不校验共享端点/coincidence** | 工作树；无独立 flag；v1 `SketchConstraintDto` 未改 |
| v2 可写白名单 | `rpc/v2-fields.ts` | `SKETCH_EDIT_WRITABLE_ENTITY_KINDS` 加 `conic`；严格几何 parser 接受 conic；错误文案同步 | 工作树；`rpc-validator-freeze` 已更新 |
| 共享输出类型 | `modeling/sketch-ir.ts`：`SketchOutputEntity`（随 `SketchEntityKind`）等 | 输出 union 可携带 conic；`SketchOutputCurve.role` 仍是 `string`，无封闭枚举变化 | 工作树（modeling freeze 已更新） |

**2026-12-08 基线时未改**：`LubanFeatureRpcInterface.interfaceVersion`（1.89.0）；
RPC 方法/字段；`LubanRpcInterface` 1.1.0；`LUBAN_IPC_INTERFACE_VERSION` 1.1.0；
`@luban-cad/shared` package semver（1.0.0）；v1 `SketchConstraintDto.kind`（未加
`normal`）；Slot/Text/Relations/G2/G3。

**2026-12-09 版本列车更新（工作树；CCB-pending）**：`interfaceVersion` 已 bump
**1.90.0**；`SketchEditOpV2.createEntity.vertexAttachments` 与 `mergeVertices` 已加入
v2 edit DTO/严格 parser；`v2-fields.ts` 可写白名单加 `conic`；caps 32/256。
**仍未改**：RPC 方法签名/方法集（无新增方法）；`LubanRpcInterface` 1.1.0；
`LUBAN_IPC_INTERFACE_VERSION` 1.1.0；package semver 1.0.0；v1 codec；
Slot/Text/Relations/G2/G3。K10 fitSpline A1 仅为 shared 包根导出（纯函数，默认
off/gated），不是 RPC 方法/字段。

### 1.2 私有 backend（仓外；脱敏，仅契约/能力类别）

| 变更 | 类别 | 语义 | 当前状态 |
|---|---|---|---|
| C13 设计接线 | v2 设计编辑批次/设计持久化/RPC 顶点推导 | 可写白名单加 conic；conic 恰 3 顶点 `start`/`end`/`{controlPoint:0}`；`rho` 是几何标量，不是顶点/求解变量；删除保护沿用约束引用门 | 工作树；默认 off |
| C13 solver 映射 | v2 solver worker dispatcher | conic 无内部 DOF：三个持久顶点映射为 point；不创建 legacy 曲线实体；solved conic 由解后三点 + 持久 `rho` 重建；绑定 conic **实体**的约束明确拒收（仅顶点约束可解） | 工作树；默认 off；未改 native/worker 协议 |
| C13 profile/output | profile extractor + output producer | 单 conic = 开放 wire，不产 Region；按共享 sampler 采样（65 边界点）；solved `rho` 必须回显设计；退化 conic 整体 fail-closed（`sketch/profile-degenerate`）；含 conic 的闭链 Region 在本切片**不支持**（`sketch/output-unsupported-entity`） | 工作树；默认 off |
| extractor 版本 | profile extractor | `extractorVersion` v1→**`sketch-region-extractor-v2`**；采样策略 v1→**`bounded-polyline-v2:64-per-circle:64-per-conic`**；`outputHash` 语义随之变化；旧 v1 output record 变为 `unsupported-version`，必须重建 | 工作树 |
| output record | `SketchOutputRecord` 读取门 | EC `LubanCAD 1.0.5`、payload `sketch-output-record-v1`、producer `sketch-output-producer-v1` **均不变**；仅 `extractorVersion` 支持值变化；旧 record 不得被当作新 output 消费 | 工作树 |

**私有实现边界**：未改 native/worker 协议、`SolidKernel.h`、ACIS/TrueForm/STEP/
healing、libslvs 许可姿态；K10 fitSpline/Normal 仍无 solver 能力（Normal 只有 shared
目标策略）。私有工作树改动未 commit；本文不把私有测试计数当作公共证据。

### 1.3 证据口径

- shared：2026-12-09 版本列车后复跑 `@luban-cad/shared` **54 files / 1877 tests
  PASS**（含 `tsc -p tsconfig.test.json`）、`build` PASS、`lint` PASS（2026-12-08
  时点为 53/1843）。
- freeze：`check-contract-freeze`（1.90.0 / `454c7d58…`）、`check-modeling-freeze`
  （35 modules / `fff94cc3…`）、`check-rpc-validator-freeze`（v2-fields / `441cd48d…`）
  **均 PASS**（2026-12-09 工作树）。
- bundle：capabilityLedger 已按 `build-capability-ledger.mjs` 重新生成并 verify PASS；
  **2026-12-09** `check-contract-bundle --mode ci` **PASS（dirty 警告）**；
  `--mode release` 仍 **FAIL**（`source.dirty`，exit 1）。dirty bundle 不是发布证据。
- 私有 backend：实现计划/私有记录（脱敏）为 **12 files / 317 tests PASS +
  native worker smoke（rho=0.5）PASS**；当前私有工作树有未提交改动，本包**未复跑**、
  不作为已合并/发布证据。
- **2026-12-09 追加**：B01 显示/拾取隔离真栈 **2/2 PASS ×3**；C13-W1 工具默认
  off/不注册，目标 74/74 tests、web 216/3641 PASS；W1 隔离真栈 UI e2e **2/2 PASS**
  （test-only 注册），仍未产品注册。
- **2026-12-09 one-undo**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认 off；隔离真栈
  on 195 checks（undoCount=1）/ off 194 checks（undoCount=2）；产品启用待 CCB。
- **没有**：C13-W1 注册/真栈 UI、K10 solver、闭环 conic Region、
  前/后端配对发布。

---

## 2. Wire DTO 与 `interfaceVersion` 影响

### 2.1 conic 是 wire-visible 的 additive 值变化

`SketchEditOpV2.createEntity/updateEntity.geometry` 的类型是 shared
`SketchEntityGeometry`（从 `modeling/sketch-ir.ts` import，不在 RPC 文件内声明）。
`SketchEntityKind` 加 `conic` 后：

- 既有 `applySketchEdit` 的 v2 写 DTO 可以携带 conic；
- `v2-fields.ts` 严格 parser 接受 conic（白名单 + 几何 parser）；
- `getSketchDesign` 返回的 `SketchDefinitionV2` 可以包含 conic；
- 旧 shared parser / 旧 backend 对 conic 必须 fail-closed（见 §5.3）。

**关键点**：`contract-freeze.json` 的
`typescript-exported-declarations-token-stream/v1` 只冻结
`LubanFeatureRpcInterface.ts` 文件内的顶层 export 声明。conic 类型来自被 import 的
modeling 模块，因此**即使 wire 接受面变化，RPC sourceHash 仍不变**
（当前 `sha256:641034601791…`）。这不是“没有契约变化”，而是冻结工具的覆盖盲区。

### 2.2 Normal 没有 wire 形状变化，但有行为收紧

`ManualConstraintKind` 在 1.89.0 已包含 `normal`，`createConstraint` 的 shape parser
也已接受该 kind。本切片新增的是 `parseSketchDefinitionV2` 的**目标类型策略**：

- 输入面：v2 设计 parser 现在拒绝非 `line + fitSpline` 的 normal targets；
- 输出面：无 DTO 字段/方法变化；
- 兼容性：这是 **behavioral narrowing**。若历史/测试 v2 行存在其他 normal targets，
  解析会从“结构接受”变为“明确失败”。发布前必须有 fixture/存量扫描与兼容说明；不得
  把“shared 单测绿”当作存量零影响。

### 2.3 extractor v2 不是公共 wire 变化

- 不新增/修改 RPC 方法、DTO、IPC channel、EC schema。
- 只改变私有 output record 的 `extractorVersion` 支持值和 `outputHash` 语义。
- **影响是全局的**：extractor v1→v2 使所有旧 v1 output record（包括纯 line/arc
  设计）被新 reader 判为 `unsupported-version`，需要重建；不是只影响 conic 设计。
- 仍需与 shared conic 同批配对发布，因为 extractor v2 消费 shared conic sampler，
  且 conic 设计只有在支持 conic 的 shared/backend 组合中可读。

### 2.4 `interfaceVersion` 影响判断

| 项 | 是否影响 `LubanFeatureRpcInterface.interfaceVersion` |
|---|---|
| conic kind/geometry/validator 进入 v2 写/读 DTO | **是（语义上）**：旧 backend 不能处理新值；即使无方法/字段新增，也属于 additive wire 接受面变化 |
| v2 可写白名单加 conic | **是（同一件事）**：validator 放行新 kind |
| Normal 目标策略 | **否（单独）**：无 DTO 形状变化；但属 behavioral narrowing，需兼容表 |
| extractor v2/output record | **否**：私有派生缓存版本，不是公共 RPC |
| conic sampler 纯函数 | **否 RPC**：shared 语义/跨仓消费面；需 freeze 覆盖，不需要 RPC 版本 |

---

## 3. 版本建议（逐项；本文不替 CCB 决定）

### 3.1 逐项建议

| 变更 | 分类 | 建议 |
|---|---|---|
| shared conic kind/schema/validator/sampler | additive（wire-visible） | **进 1.90.0 RPC 版本列车**（推荐）；同时更新 modeling/rpc-validator freeze 与 bundle |
| `v2-fields` 可写白名单加 conic | additive + validator widening | 与 conic 同列车；`rpc-validator-freeze` 已更新 |
| Normal 目标策略 | behavioral narrowing（shared 设计语义） | 无独立 RPC bump；若 conic 进 1.90.0，则同列车记录；否则需单独 CCB 条目 + fixture/存量兼容证据 |
| private extractor v2 + output record pin | behavioral（私有派生缓存） | 不 bump RPC；随 paired release 发布；旧 record 重建策略见 §4.3 |
| conic sampler 纯函数 | shared-only 语义/跨仓消费 | 不 bump RPC；**需独立 freeze 或版本化**（当前无覆盖） |
| package semver 1.0.0 | 版本语义未决 | 本包不建议改；与 `interfaceVersion` 是否对齐仍属 Owner 决策 |

### 3.2 选项 A（推荐）：`1.89.0 → 1.90.0` additive bump

理由：

1. 既有 `applySketchEdit`/`getSketchDesign` 的 v2 DTO 已能携带 conic，旧 backend
   不能处理；这是 additive wire 接受面变化，按 CCB §5.1 至少 minor bump。
2. iTwin 握手按 `isVersionCompatible(backend, frontend)`（同 major、backend minor ≥
   frontend minor）：1.90 web 不能被 1.89 backend 服务；1.90 backend 可服务 1.89 web。
   这正是“新 web 可能发送 conic、旧 backend 不支持”的正确隔离方向。
3. `contract-freeze.json` 只认 `interfaceVersion` + RPC 文件导出面；不 bump 时它仍写
   1.89.0，无法表达 conic 接受面，发布/审计会留下“版本未变但 wire 变了”的歧义。
4. 1.90.0 **不启用任何能力**：产品仍默认 off、工具不注册、backend flags off、
   B1 gate 仍 pending。bump 只是契约代际标记。

若选 A，实施时需要（不在本包执行）：

- `LubanFeatureRpcInterface.ts`：`interfaceVersion = "1.90.0"`；版本历史注记 conic
  v2 wire 接受面；`SketchEditOpV2.createEntity` 注释从“仅 point/line/circle/arc/
  fitSpline”改为含 conic；`SketchDefinitionV2` 读面注记 conic 可由旧客户端 fail-closed。
- `LubanFeatureRpcInterface.test.ts`：所有 1.89.0 断言与兼容性用例改为 1.90.0
  （1.89 backend 不能服务 1.90 web；1.90 backend 可服务 1.89 web）。
- `contract-freeze.json`：bump 后 `node scripts/check-contract-freeze.mjs --update`
  重算 sourceHash；与双端 PR 同批提交。
- `INTERFACE-FREEZE-MATRIX.md`：新增/修正 1.90.0 行与 conic/normal/extractor 状态。
- clean commit 上重新生成 `contract-bundle.json`；release 模式 PASS 后才能发布。
- 不得用 `--update` 掩盖未配对变更；不得只改 bundle 不改源码/版本。

### 3.3 选项 B：不分 bump（保持 1.89.0）

只在以下条件全部成立时可考虑：

1. CCB 明确把本切片登记为 **shared modeling/validator semantics**，而不是 RPC
   列车变化；并记录“wire 接受面已变、版本未变”的例外与失效日期。
2. conic 在产品/Agent 路径保持**不可达**：web 工具不注册、capability gated、backend
   v2 solver/output 默认 off、无真栈启用；任何 C13 W1/agent 入口上线前必须先补
   1.90.0。
3. 接受混合栈风险：新 web 1.89 + 旧 backend 1.89 握手通过；conic 写入由旧 backend
   稳定拒收（零写），读取由旧 parser fail-closed；这不是“兼容”，只是“诚实失败”。
4. Normal 策略与 extractor v2 的兼容/fixture 证据仍必须齐备。

**本文推荐选项 A。** 选项 B 不是“没有版本影响”，而是显式风险接受；不得在发布说明中
写成“1.89.0 已覆盖 conic”或“握手可保护”。

### 3.4 不臆造批准

- 本包未 bump 版本、未改 `contract-freeze.json`、未签字。
- “建议 1.90.0”不表示 CCB/Owner 已批准；也不表示 1.90.0 已实现/已发布。
- 若 CCB 选择选项 B，必须留下可验证条件与后续 bump 前置；不得以默认 off 代替版本决策。

---

## 4. Freeze / bundle / validator

> 下表是**工作树当前状态与本包建议**；本包没有修改这些文件。实现切片已按脚本更新
> 过 freeze/bundle（含既有漂移），但那些改动仍未提交、未发布。

### 4.1 当前清单与 source hash

| 文件 | 当前值 | 本包判断 |
|---|---|---|
| `docs/architecture/contract-freeze.json` | `LubanFeatureRpcInterface` **1.90.0**，sourceHash `sha256:454c7d58cfa7b55df6d20db41b1d516b2bf7fff4305efc733e60fa41b3c9bf6c`；`LubanRpcInterface` 1.1.0，`sha256:f0992a0c79ed…`；文件 SHA-256（LF）`sha256:a287c0bca60355373dfd98a999b36e238099602d07a0c8fa4b0f4ca04b984927` | **2026-12-09 已按 `--update` 重算**；捕获 1.90.0 版本与 SK-C13 RPC 导出面；`--mode ci` PASS |
| `docs/architecture/modeling-contract-freeze.json` | 35 modules；sourceHash `sha256:fff94cc33e6d0f2e49f208a6fb0cf0901949b909e33e06e7cdc0911fd9eabc5b`；文件 SHA-256（LF）`sha256:aede08cd119aff4ea4e55e419fe2f5983a0b0df628fd865671601100c2d928e7` | 未回归；仍是 conic/Normal/shared-vertex 的 `src/modeling` 导出面冻结（35 modules） |
| `docs/architecture/rpc-validator-freeze.json` | `src/rpc/v2-fields` sourceHash `sha256:441cd48d672c2a8575df86768afb19ac924ba9fb3cbc48e892ab59226169ee22`；文件 SHA-256（LF）`sha256:9db6ba49e157f57f0f554e112ac61e217092c55afa03e5e5006b3c0bf3d45bcf` | **2026-12-09 已按 `--update` 重算**；捕获 attach/merge/conic 的 validator 语义变化；note 已同步 |
| `docs/contracts/contract-bundle.json` | 文件 SHA-256（工作树 LF）`sha256:d14e5975b67c45246946f5f98e3aa67164fb63d51ee140af2187a5ccae566dd7`；`source.commit=9cef2fd9…`、`source.dirty=true`、`dirtyEntryCount=226`；`generatedAt=2026-12-09T04:27:59.686Z` | **dirty 快照，不是发布证据**；**`--mode ci` PASS（dirty 警告）**、`--mode release` FAIL；发布前必须在 clean commit 重生成 |
| `luban-cad/packages/shared/src/sketch/conic.ts` | 文件 SHA-256 `sha256:65c8594398f6e4116aab3f695adb5d5990e13d3d2b9875b745d94ec2ef4e7d4e` | **仍无 freeze 覆盖**：不是 `modeling/index.ts` 的 re-export 边（`sketch-ir.ts` 只 import），也不在 `contract-freeze`/`rpc-validator-freeze`。sampler 数学/采样策略变化不会被现有门禁发现（**D2 开放**） |
| `src/index.ts` 的 conic / fitSpline A1 导出 | 无冻结清单 | **根导出面未冻结**；K10 `fit-spline-a1.ts`/conformance 与 conic sampler 均从包根导出，私有 backend 直接消费。这是跨仓消费面，当前无 manifest 记录（**D2 开放**） |

矩阵注记：2026-12-09 版本列车已把 `INTERFACE-FREEZE-MATRIX.md` 的 1.90.0 行、
`LubanFeatureRpcInterface` 行与 §4.1/§4.2 同步到工作树事实；旧的
`P1-CO-FREEZE-MATRIX-189` 文档滞后已在该行修正。仍未闭合的是**根导出 freeze 覆盖
盲区**（D2）与 clean/release bundle（D8），不得把矩阵更新当作发布证据。

**dirty 归因**：bundle 的 `dirtyEntryCount=226` 远大于本切片改动文件数，说明它同时
包含工作树中的既有漂移（B01/C13-W1/shared conic/K10 等）。评审时必须按文件逐项归因，
不得把整个 bundle 当作 conic/extractor 切片的独占证据；发布前必须在 clean commit
重新生成。

**清单文本注记**：`rpc-validator-freeze.json` 的 `note` 已随 1.90.0 更新，列出
attach/merge caps、conic 白名单与严格 parser 扩展；`note` 不参与 token-stream hash，
但属于审计文本，后续语义变化必须同 PR 同步。

### 4.2 EOL / 平台敏感问题（发布前必须处理）

- 2026-12-09 生成器重写后，`contract-freeze.json`/`rpc-validator-freeze.json`/
  capability ledger/contract bundle 在当前工作树均为 **LF**；bundle 记录的
  `manifests.contractFreeze.fileSha256` 为 LF `sha256:a287c0bc…`、
  `rpc-validator-freeze` 文件为 LF `sha256:9db6ba49…`、bundle 自身为
  `sha256:d14e5975…`。本机 `core.autocrlf=true` 且 `.gitattributes` 未钉死这些 JSON，
  之后任何 `git checkout`/`git touch` 都可能把工作树改回 CRLF，使裸字节 hash 再次
  漂移。
- bundle 的文件哈希 recipe 仍是**裸字节 SHA-256**（无 EOL 归一化）。CI/Linux 的 LF
  检出与当前记录一致，但 Windows 工作树不稳定；**D8 仍未修复**（本包不改
  `.gitattributes`/脚本）。
- 发布前必须在 release 环境（LF/clean）重新生成 bundle 并复跑 `--mode release`，或由
  工具 owner 先修复 EOL 归一化。不得把 Windows dirty bundle 当作发布证据；
  `--mode release` 当前仍因 `source.dirty` FAIL。

### 4.3 旧 fixture / 兼容矩阵

| 输入/场景 | 期望行为 | 门 |
|---|---|---|
| v1 设计（无 conic） | 逐字不变，双读/写路径不变 | 旧 v1 fixture 回归 |
| v2 设计（无 conic/normal 变化） | 逐字不变 | 既有 v2 fixture + `designHash` 基线 |
| v1 设计携带 conic | 拒收 `sketch/unsupported-legacy-kind`；零写 | 负例 fixture |
| v2 conic（rho=0.5/0.3/0.7） | parser 接受；冷开可读；采样 65 点确定性；`start≠end` | 新 conic fixture |
| v2 conic 非法（rho≤0/≥1/NaN/Inf、start=end、非有限） | `sketch/invalid-value`；零写 | 负例 fixture |
| v2 conic 共线/control 与端点重合 | 设计 parser 允许（除 start=end/非有限/rho 非法）；sampler 标记 degenerate；backend output `sketch/profile-degenerate`，不产 Region | 负例 + Owner 裁决（SK-C13 退化语义未 accepted） |
| Normal（line+fitSpline，两序） | v2 设计 parser 接受；后端 solver 仍 unsupported（零写） | 正例 |
| Normal（line+line、vertex/origin/external、非有限） | `sketch/unsupported-binding` / `sketch/invalid-value` | 负例 |
| 含 conic 的闭链 Region | `sketch/output-unsupported-entity`（本切片无共享顶点/merge 编辑 op） | 负例 |
| 旧 output record（extractor v1） | `unsupported-version` / `sketch/output-unavailable`；需重建 | 旧 record fixture；重建测试 |
| 新 output record（extractor v2）被旧 backend 读取 | 旧 build 视为 unsupported；不得当作 v1 | 前向兼容负例（按旧 build 支持范围） |
| 冷重开 | conic 设计持久化；输出按 v2 重建；无 v1 静默回退 | 真栈/StandaloneDb 冷开 |
| undo | 一次 conic create/update = 一个操作单元；undo 完全移除；失败零写 | 真栈 undo 用例 |

### 4.4 回滚

| 场景 | 回滚 |
|---|---|
| 默认 off | capability gated、工具不注册、backend v2/solver/output flags off；零产品行为 |
| 已产品启用后出问题 | 先翻回 `sketchConic: 'gated'`/取消注册/关闭 v2 flags；已持久 conic 行保留只读；旧栈对 conic fail-closed；**不删除数据、不降级为 bezier/polyline、不做 schema downgrade** |
| extractor v2 出问题 | reader/writer 成对回退；旧栈不能消费 v2 record（`unsupported-version`），需兼容 build 重建；不批量改写/删除 record |
| Normal 策略出问题 | 保持 v2 设计 parser 的失败语义；不回退到“静默接受任意 target”；已持久 invalid normal 行需显式修复/裁决，不静默重绑 |
| freeze/bundle | 版本、manifest、bundle 同批回退；不得单改 hash；旧客户端跨代 fail-closed |

---

## 5. 默认 off、配对发布与旧 backend fail-closed

### 5.1 “默认 off”的四个层面（不得混淆）

| 层面 | 当前事实 | 含义 |
|---|---|---|
| shared schema | v2 parser 接受 conic；v1 拒绝；B1 gate `conic` 仍 `pending` | 契约可表达 ≠ 产品可用；B1 gate 不是运行时开关 |
| web | `sketchConic`/`sketchNormal` 仍 gated；无 Conic/Normal 工具注册；v2 设计读面只有计数摘要 | 用户不可创建 conic/normal；无 v2 曲线显示/拾取 |
| private backend | v2 RPC/solver/output 默认 off；C13 切片默认 off；Normal 仍 unsupported | 即使调用 RPC，未启用的能力零写/稳定拒收 |
| output record | 1.0.5 目标默认 off；extractor v2 只在 output producer 启用时运行 | 旧 record 不会被自动改写；新 record 只在显式路径产生 |

**C13 W1 工具、capability 翻转、真栈产品 e2e、Agent 入口都不在本包范围。**

### 5.2 配对发布顺序（若 CCB 批准且版本选定）

1. shared：clean commit 上重生成 freeze/bundle；`build` + `test` + `lint`；
   若选 1.90.0，先完成版本 bump 与 freeze/bundle 更新。
2. backend：消费 link 的 shared `dist`；私有 C13/extractor v2 默认 off；跑私有
   定向/全量测试与 StandaloneDb/冷开；产物 provenance 记录 RPC 版本、bundle、
   extractor 版本。
3. web：按 shared → editor → viewer → web 顺序重建；消费新 shared；工具保持
   gated/不注册；v2 显示/拾取仍缺。
4. 隔离真栈：conic 创建/编辑/删除、rho 0.5/0.3/0.7、非法 rho 零写、一次 undo、
   冷开、output open wire、旧客户端 fail-closed；不得碰 live 栈。
5. CCB/Release owner：确认证据、配对版本、clean bundle/release manifest；
   `verify-stack` Release 模式通过后才可发布。
6. 产品启用（capability 翻转/工具注册/Agent）是**后续独立 CCB**，不在本包。

### 5.3 旧 backend / 旧客户端 fail-closed 矩阵

| 组合 | 行为 |
|---|---|
| 旧 1.89 backend + 新 web（**不分 bump**） | 握手通过；conic 写入由旧 `v2-fields` 拒收（`rpc-v2/unsupported-entity-kind`/稳定码，零写）；conic 设计读取由旧 parser fail-closed（unknown kind/strict parse）。**不得声称兼容或受握手保护** |
| 旧 1.89 backend + 新 web（**1.90 bump**） | 握手拒绝（frontend 1.90 > backend 1.89）；不会进入 conic 混合栈 |
| 新 1.90 backend + 旧 1.89 web | 握手通过；旧 web 无 conic 工具/parser，不会写 conic；读 conic 设计 fail-closed |
| 新 backend + 旧 extractor v1 output record | `unsupported-version` / `sketch/output-unavailable`；设计不受影响；需重建 |
| 旧 backend + 新 extractor v2 output record | 旧 build 视为 unsupported；不得降级消费；需兼容 build 重建 |
| 任意旧客户端读取含 conic 的 v2 设计 | 严格 parser fail-closed；不静默丢弃/不降级为 bezier/polyline |

---

## 6. 测试与证据门

### 6.1 当前已有证据

| 证据 | 结果 | 性质 |
|---|---|---|
| shared `pnpm test`（2026-12-09 版本列车后） | **54 files / 1877 tests PASS**（含 `tsc -p tsconfig.test.json`） | 公共单测 |
| shared `build` / `lint` | PASS | 公共构建 |
| `check-contract-freeze` | **PASS**（1.90.0 / 454c7d58…；legacy 1.1.0 / f0992a0c…） | 公共契约门 |
| `check-modeling-freeze` | **PASS**（35 modules / fff94cc3…） | 公共契约门 |
| `check-rpc-validator-freeze` | **PASS**（v2-fields / 441cd48d…） | 公共契约门 |
| `check-contract-bundle --mode ci` | **PASS（dirty 警告）**；capabilityLedger 已重生成并 verify PASS | 公共契约门 |
| `check-contract-bundle --mode release` | **FAIL**（`source.dirty`，exit 1） | 发布门 |
| contract tooling node tests | **76/76 PASS**（freeze/modeling/validator/bundle/feature-manifest） | 工具门 |
| web capability-ledger | **6/6 PASS**（接口版本/账本一致性） | 公共单测 |
| 私有 backend（实现记录，脱敏） | 12 files / 317 tests PASS + native worker smoke（rho=0.5）PASS | 私有单测；**本包未复跑** |
| 真栈 conic UI e2e | 隔离栈 **2/2 PASS（test-only 注册）**；产品注册/真栈未做 | 证据有限 |
| v2 design-nominal 显示/拾取 | B01 隔离栈 **2/2 PASS ×3**；solved/Region/DOF/glyph 无 | 部分 |
| K10 fitSpline/Normal solver | **无** | 缺口 |
| 闭环 conic Region | shared-vertex/merge op 已实现（default off）；生产仍显式 fail-closed | 部分 |

### 6.2 发布前必须补齐的证据门

| 门 | 内容 | 当前 |
|---|---|---|
| E0 契约 | v1/v2 fixture、unknown kind/key、`paramsVersion`、freeze/bundle | 部分（shared 单测 + freeze；clean bundle 缺） |
| E1 单元/StandaloneDb | conic 设计/顶点/idMap/删除保护/结构失败零写；extractor 开放 wire/退化/版本；normal 正负例 | shared 单测 PASS；私有单测记录 PASS（未复跑） |
| E2 真栈 e2e | conic create/update/delete、rho、非法零写、一次 undo、冷开、output open wire、旧客户端 fail-closed | **缺** |
| E3 UI 行为 | v2 曲线显示/拾取、选择、预览、失败文案、gated 负例 | **缺**（工具未实现/未注册） |
| E4 几何 oracle | conic 端点/内部点/分类/采样 bbox/面积（诊断）/DOF；与 shared sampler 对拍 | 部分（私有记录；未公开真栈） |
| E5 失败/undo/冷开 | 失败零写、undo/redo、push、冷重开、旧 record 重建 | **缺**（尤其真栈） |
| E6 规模 | 1k 实体/5k 约束性能与取消 | 未采集 |

### 6.3 发布前命令（建议；在 clean commit 上执行）

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @luban-cad/shared run test
corepack pnpm@10 --filter @luban-cad/shared run lint
node ../scripts/check-contract-freeze.mjs
node ../scripts/check-modeling-freeze.mjs
node ../scripts/check-rpc-validator-freeze.mjs
node ../scripts/check-contract-bundle.mjs --mode release
```

真栈（隔离环境；具体脚本按私有/公共 harness）：

```bash
powershell -NoProfile -File scripts/e2e-sketch-v2.ps1 -OutputMode enforce
```

> 注：当前 `e2e-sketch-v2.ps1` 的既有证据覆盖 sketch v2 输出/Region（commit
> `9cef2fd90b`），**不覆盖 conic UI**；conic 批次必须新增，不能引用旧证据冒充。

### 6.4 不得作为证据

- shared 单测绿 ≠ 真栈/end-to-end；私有单测计数 ≠ 公共发布证据。
- `--mode ci` PASS ≠ release 模式 PASS；dirty bundle ≠ clean bundle。
- 默认 off 的代码存在 ≠ 产品可用；B1 gate 仍 `pending`。
- 旧 e2e（线/圆弧/Region）≠ conic/normal 已验收。

---

## 7. CCB 决策项与风险

### 7.1 决策项（本包只提出，不替 CCB 决定）

| ID | 决策 | 选项/建议 | 责任 |
|---|---|---|---|
| D1 | 版本列车 | A：1.89.0→1.90.0（推荐，conic wire 接受面）；B：不分 bump，仅当 conic 产品路径不可达且记录例外 | Owner/CCB |
| D2 | conic sampler/根导出 freeze 覆盖 | 新增独立 freeze（或扩展现有工具）；在发布前落地；至少记录 sampler 源文件 hash 与采样策略 | P1 契约 owner + 工具 owner |
| D3 | 本批范围 | conic + extractor v2 + Normal 目标策略同一条目 vs 拆分；建议同一条目、分类分开（additive/behavioral） | CCB |
| D4 | Normal 存量兼容 | 扫描既有 v2 设计/fixture；如存在非 line+fitSpline 的 normal 行，先裁决修复/迁移/例外 | Feature/CCB |
| D5 | extractor v2 旧 record | 重建（推荐）/拒绝/影子迁移；不得静默改写或把 v1 当 v2 | Backend/Release |
| D6 | conic 退化/Region 语义 | 接受当前“创建允许（除 start=end/非有限/rho 非法）、output 退化 fail-closed、闭链 Region 不支持”作为临时口径；SK-C13 acceptance 仍待 Owner | Owner |
| D7 | R2 应用层版本门 | 当前未实现；发布条件或显式风险接受；不得凭配对发布替代 | Platform |
| D8 | bundle EOL/可复现 | 发布环境（LF/clean）重生成并复跑 release；或先修工具归一化 | Release/Tooling |
| D9 | package semver | 保持 1.0.0 或与 `interfaceVersion` 对齐；本包不动 | Owner |
| D10 | 产品启用 | 本包不启用；C13 W1/capability/Agent 另立 CCB，且以真栈 e2e 为前提 | CCB/Release |

**2026-12-09 决策状态（实现进展不等于批准）**：

- **D1 版本列车**：已在工作树落地 **1.90.0**（测试/freeze/bundle/矩阵一致）；
  **CCB 签字仍未完成**，无 commit/push/release。
- **D2 conic sampler / 根导出 freeze**：**仍开放**。conic sampler 与 K10
  fitSpline A1/conformance 从 `src/index.ts` 导出，contract/modeling/validator
  freeze 均不覆盖包根导出；需独立 freeze 或扩展现有工具。
- **D3 批次范围**：**仍待 CCB**。本列车只记录 C13/K10 additive 面；Normal 目标策略
  （behavioral）与私有 extractor v2 的分类/配对仍是原建议，未被本列车批准或合并。
- **D7 R2 应用层版本门**：**仍未实现**。1.90 握手只保证 1.89 backend 不能服务
  1.90 web；1.90 backend → 1.89 web 的下发保护仍需应用层等值 pin/能力门。
- **D8 bundle EOL/可复现**：**部分改善但未闭合**。生成物当前为 LF、`--mode ci`
  PASS；`--mode release` 仍因 dirty FAIL，且裸字节 manifest hash + `core.autocrlf`
  的跨平台稳定性未修。

### 7.2 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | `contract-freeze` 只冻结 RPC 文件导出面，conic 通过 imported type 进入 wire | 版本/hash 不变但 wire 接受面已变，审计误判“无变化” | 选 1.90.0；在矩阵/CCB 记录覆盖盲区；必要时扩展冻结工具 |
| R2 | conic sampler 无 freeze | sampler 数学/采样策略漂移，backend `outputHash` 不可复现 | 独立 freeze/版本化；输出记录 pin 采样策略；对拍测试 |
| R3 | 不分 bump 的混合栈 | 新 web + 旧 backend 握手通过；conic 只能靠应用层稳定拒收 | 默认 off；R2 门；发布前选 1.90.0 |
| R4 | extractor v2 使旧 record 失效 | 旧 output 不可消费；冷开需重建 | 默认 off；明确重建策略；不静默迁移 |
| R5 | Normal 策略收紧 | 既有 normal 行解析失败 | 存量扫描/fixture；显式兼容说明；不静默重绑 |
| R6 | conic Region/退化语义未 accepted | 用户/Agent 误以为 conic 可成 Region 或退化可消费 | 显式 fail-closed；UI 文案/能力门；Owner 裁决 |
| R7 | bundle dirty/EOL | release 门 FAIL 或不同平台 hash 不一致 | clean LF 树重生成；不把 Windows dirty bundle 当证据 |
| R8 | 私有工作树未提交 | 证据不可追溯、易丢失/混淆 | 发布前私有 PR + commit + 证据指针；公共仓只记录脱敏结论 |
| R9 | v2 显示/拾取/注册未产品启用 | conic 工具即使写成功也不可见；无法宣称 UI/1:1 | B01 S0/S1/S2 已完成（默认 off）；C13-W1 注册/真栈 UI/CCB 前不启用 |
| R10 | 默认 off 被误读为“已批准/已启用” | 违反 P0/CCB 诚实性 | 本文/CCB 明确 Proposed；capability 保持 gated |
| R11 | 许可/native 边界 | 误把 conic solver 映射当作 native 新能力 | 本切片未改 native/worker 协议；libslvs 边界不变；K10 仍需 capability/ADR |

---

## 8. 发布前检查清单（Release owner 用）

- [ ] CCB 条目已由非 requester 的 P1 契约 owner（必要时 ARB/Owner）签字；D1/D2/D5/D7 有结论。
- [ ] 版本选型落地：若 1.90.0，`interfaceVersion`/测试/`contract-freeze.json`/矩阵一致；
      若不分 bump，例外与后续 bump 前置已登记。
- [ ] clean commit（`source.dirty=false`）；LF/clean 树生成 bundle；
      `check-contract-bundle --mode release` PASS。
- [ ] `check-contract-freeze` / `check-modeling-freeze` / `check-rpc-validator-freeze` PASS。
- [ ] conic sampler freeze/版本化已落地（或 CCB 记录的等价门）。
- [ ] shared → backend → web 同批构建；backend 产物 provenance 记录 RPC 版本、
      bundle、extractor 版本；web 镜像与 MS 产物配对。
- [ ] 隔离真栈 e2e：conic create/update/delete、rho、非法零写、一次 undo、冷开、
      output open wire、旧客户端 fail-closed；闭环 Region 负例。
- [ ] 旧 fixture：v1/v2 无 conic、v1 conic 拒收、旧 extractor v1 record 拒收/重建。
- [ ] Normal 存量/fixture 兼容结论；Normal solver 仍 unsupported 的诚实文案。
- [ ] 默认 off 验证：capability gated、工具未注册、backend flags off、output 1.0.5 目标 off。
- [ ] `verify-stack` Release 模式全绿；release manifest/SBOM/provenance（若发布）由
      Release owner 执行；本包不发布。
- [ ] 未把 jsdom-only/私有单测/旧 e2e 当作 conic 端到端证据。

---

## 9. CCB 条目草案（按 `CONTRACT-CHANGE-BOARD.md` §6 模板）

> 条目 ID 由 CCB 主持分配；本文不虚构编号。以下为**待登记草案**，Status 只能是
> Proposed。

```markdown
### CCB-YYYYMMDD-NNN（待分配）— P1A conic v2 / Normal 目标策略 / extractor v2

- **Status**: Proposed
- **Requester**: P1 Architecture/Platform（Phase 1A V2-B04）
- **Owner**: shared contract owner + private backend owner + web owner
- **Approver**: 待定；必须是非 requester 的 P1 契约 owner；如 CCB 判定
  behavioral/冻结后变更，需 ARB 共同签署
- **Repos**: public / private-backend / release（不写私有路径）
- **Contract surface**: `SketchEntityKind`/`SketchEntityGeometry`/`SketchDefinitionV2`
  （经 `SketchEditOpV2.createEntity/updateEntity.geometry` 与 `getSketchDesign` 进入
  wire）；`src/rpc/v2-fields.ts` 严格 parser；Normal v2 设计目标策略；私有
  extractor `sketch-region-extractor-v2` 与 `SketchOutputRecord.extractorVersion` pin
- **Change type**: additive（conic wire 接受面/validator widening）+
  behavioral（Normal 目标策略收紧；extractor v2/旧 record 失效）
- **Version bump**: 建议 `LubanFeatureRpcInterface.interfaceVersion` 1.89.0 → 1.90.0；
  package semver 1.0.0（不变）；`LUBAN_IPC_INTERFACE_VERSION` 1.1.0（不变）；
  EC `LubanCAD 1.0.5`/payload `sketch-output-record-v1`（不变）；
  extractor v1 → v2。若不分 bump，必须写明理由与后续 bump 前置
- **Dual release**: shared → backend → web 同批；Hub/WA/native 不同批；
  release manifest 记录 RPC 版本/bundle/extractor 版本
- **Freeze matrix update**: `modeling-contract-freeze`/`rpc-validator-freeze` 已更新；
  `contract-freeze` 仅 1.90.0 时更新；bundle clean 重生成；矩阵行同步
- **Compatibility**: 旧 backend 对 conic 零写拒收；旧客户端对 conic fail-closed；
  旧 extractor v1 record `unsupported-version`；无 schema 迁移；无 v1 静默回退
- **Evidence**: shared 53/1843 PASS；freeze/bundle ci PASS；release bundle 待 clean；
  私有记录 12 files/317 tests + native smoke（未复跑）；真栈 conic e2e 缺失
- **Rollback**: 默认 off；capability/工具/flags 回退；数据保留只读；不删不改写；
  freeze/bundle 同批回退
- **Security/license/HITL**: 无新增 native/许可面；libslvs GPL 边界不变；无破坏性操作
- **Decision**: 未决策；无签字
```

---

## 10. 不宣称

- 不宣称本包已批准、已实现、已冻结、已配对发布或已产品启用。
- 不宣称 conic/Normal 已端到端/full/1:1；不宣称 SK-C13/SK-K10 已 accepted；
  W0 仍 reviewed=5、accepted=0。
- 不宣称 v2 曲线显示/拾取、C13 W1 工具、K10 fitSpline/Normal solver、闭环 conic
  Region 已存在。
- 不宣称旧 backend 与新 web 兼容；不宣称握手提供精确保护；R2 应用层门仍未实现。
- 不宣称 extractor v2 旧 record 可自动迁移或无需重建。
- 不宣称任何私有测试/真栈证据已由本包复核。
- 不宣称 Gate/Stage/release 变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release。**
- 不宣称 Slot/Text/Relations/Intersection/Quadrant/G2/G3 解锁。
- 不宣称 public 仓包含私有源码/路径/native 证据；本文只记录契约级脱敏事实。

---

## 10.1 2026-12-09 未发布 1.90.0 列车 scope 扩大补遗（不改变本包决策状态）

> 本节只记录本包起草后同日的 additive 落地与证据，供 CCB 签收/拆分判断；
> **不是批准、不是冻结完成、不是发布**。

- **仍为 1.90.0（未发布列车，未二次 bump）**，新增：
  - SK-C13：`SketchEditOpV2.createEntity.vertexAttachments`、`mergeVertices`、
    `transferVertexLineage`；v2 `conic` 可写白名单；`conicRho` dimensionless
    ratio 尺寸；caps 32/256；
  - C4：`getSketchV2MigrationReport`/`applySketchV2Migration`/
    `verifySketchV2Migration`（`SKETCH_V2_MIGRATION_RPC` 默认 off）；
  - C3：只读 `getSketchV2Output`（`SKETCH_V2_OUTPUT_RPC` 默认 off）；
  - W-03：`createSketchV2`（`SKETCH_V2_CREATE` 默认 off；原子元素+空 design）；
  - C3 revolve：`RevolveParams.axisRefV2`（与 legacy `axis` 恰一、仅 v2 草图行；
    `SKETCH_V2_FEATURE_CONSUME` 默认 off）；
  - C3 RegionRef：`ExtrudeParams`/`RevolveParams`/`BooleanParams.regionRefs`
    + `RegionRefV2.designHash` pin（全 pin、上限 256、唯一、与 legacy
    `regions`/`regionIndex` 互斥；默认 off）；
  - C3 Hole 孔位：`HoleParams.positionRefsV2` / `HolePositionRefV2`（kind
    `point`|`vertex`、canonical `lbid_` ID、vertexId、可选 role、非空 ≤256、
    唯一、同一 sketchId、与 legacy `pointIds`/`vertexRefs` 互斥；默认 off）；
  - C3 Loft/Sweep：`LoftParams.sketchIds` 变为 optional 且与 `sectionRefs`
    （有序全 pin `RegionRefV2`，≥2、≤256、`(sketchId, regionId)` 唯一、允许同一
    草图多 region 作截面）恰一；`SweepParams.profileRegionRefs`（恰 1 项全 pin）
    与 `pathRefV2`（canonical line `{sketchId, entityId}`）additive（仅 v2 行，
    默认 off；legacy 字段语义逐字不变）；
  - C3 upToVertex：`ExtrudeParams.endVertexRefV2`（kind point|vertex、canonical
    `sketchId`/`entityId`、vertex 必填 `vertexId`、可选 role；仅
    `endBound="upToVertex"`、与 legacy `endVertexRef` 互斥、仅 v2 目标草图；
    默认 off）；
  - v2 删除：**新 RPC 方法** `deleteSketchV2`（canonical sketchId/可选 elementId
    一致性、必填 baseRevision/baseDesignHash/idempotencyKey、严格 parser；gate
    `SKETCH_V2_DELETE` 默认 off；引用守卫含 regionRefs/positionRefsV2/
    endVertexRefV2/axisRefV2/pathRefV2/sectionRefs/profileRegionRefs/legacy 引用；
    单事务零写失败/一次 undo；journal-only 幂等；legacy deleteSketch gate-on
    拒收 v2 行；无 Web 接线）；
  - design unavailable 信封：`SketchDesignReadUnavailable` 改 `sketchId?` +
    新 `sketchElementId?` **恰一**（canonical 严格不变、元素 id BIS 形状；双给/
    都缺拒收；私有去掉 `as SketchId`、W-16 legacy 分类修复；默认 off）；
  - v2 尺寸表达式 Phase A：`SketchDimensionConstraint.expression?`（nominal 仍
    为求值快照、进 designHash、11 子族域门）+ `updateConstraintDimension`
    三态；私有 gate `SKETCH_V2_DIMENSION_EXPRESSION` 权威求值/漂移零写；
    `updateVariables` 不传播、整体拒收可能漂移（默认 off）；
  - relations：`SketchDefinitionV2.editRelations?`（mirror/linearPattern/
    circularPattern 实现；slot 类型预留 fail-closed）+ 实例账本 +
    `origin:"relation"` + `expandSketchRelationPlan`；RPC additive relation
    ops/idMap.kind:"relation"（仅 shared；默认 off）；
  - relations pattern：`linearPattern`/`circularPattern` schema + 实例账本
    （index 从 1、gridTotal） + 多实例展开/active 过滤 + RPC parser
    （slot 仍 fail-closed；默认 off）；
  - K10：fitSpline A1/A2 为 shared 包根导出（纯函数；不改 RPC 方法面；D2
    包根导出独立 freeze 仍开放）。
- **当前 freeze/bundle 事实**（工作树）：contract Feature `1.90.0`
  `sha256:1532c2a4b5f8…`；rpc-validator `sha256:b0abdfaefcc4…`；modeling
  `sha256:31ee40ec4a84…`（37 modules；含 `RegionRefV2.designHash`、尺寸表达式、
  relations mirror/pattern additive modeling 变更，需 CCB 审计）；`--mode ci`
  PASS；`--mode release` 仅因 `source.dirty` FAIL
  （未 clean、未发布）。**发布卫生缺口**：`dist-backend` 内 packaged shared
  Feature RPC 仍为 1.86.0，发布前必须重新产出 backend artifact/配对发布。
- **新增证据**：`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`（真栈 240/240）、
  `C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`、
  `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md`、
  `C13-CONIC-ATTACH-UI-E2E-EVIDENCE-2026-12-09.md`（3/3 ×2）、
  `C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`（真栈 75/75）、
  `C4-MIGRATION-WEB-UI-EVIDENCE-2026-12-09.md`、
  `C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`（真栈 277/277+252/252）、
  `C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`、
  `C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md`（真栈 52/52）、
  `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`（真栈 45/45）、
  `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`（真栈 70/70）、
  `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`（真栈 45/45）、
  `C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md`（Web 默认 off 接线，jsdom）、
  `C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`（真栈 63/63）与 Draft AIRR
  `AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`、
  `C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`（真栈 65/65）与 Draft AIRR
  `AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`、
  `C3-V2-LOFT-SWEEP-WEB-EVIDENCE-2026-12-10.md`（Web 默认 off 接线，jsdom）、
  `C3-V2-EXTRUDE-UPTOVERTEX-WEB-EVIDENCE-2026-12-10.md`（Web 默认 off 接线，jsdom）、
  `C3-V2-WRITE-SAFETY-LOFT-SWEEP-EVIDENCE-2026-12-10.md`（私有写安全清单）、
  `C3-V2-HOLE-WEB-UI-E2E-EVIDENCE-2026-12-10.md`（真栈 UI：标准矩形 3/3 +
  圆板回归；500→484.2928 rel 1.6e-6）、
  `V2-SKETCH-DELETE-IMPLEMENTATION-EVIDENCE-2026-12-10.md`（真栈 82/82）、
  `V2-SKETCH-DESIGN-UNAVAILABLE-ENVELOPE-FIX-EVIDENCE-2026-12-10.md`（契约形状 +
  私有/Web 修复）、
  `C3-V2-SWEEP-UPTOVERTEX-UI-E2E-EVIDENCE-2026-12-10.md`（真栈 UI：sweep 500 /
  upToVertex 500 / loft 1000，3 跑 4/4）、
  `V2-SKETCH-DELETE-WEB-UI-E2E-EVIDENCE-2026-12-10.md`（真栈 UI：4 cells 3 跑全绿）、
  `C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md`（Trim/单 owner Split PASS；
  矩形 Split/Extend 闭环缺陷登记）、
  `V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`（Phase A
  契约/求值/守卫；shared 64/2241、定向 394、真实 worker area≈100）、
  `R-SKETCH-14-16-EXPRESSION-DRIVEN-UI-E2E-EVIDENCE-2026-12-10.md`（表达式/
  driven/画布 pick 真栈 2 跑 5/5；`10*2`/200 mm²、solved 20、500−5π）、
  `R-FEAT-15-FEATURE-UI-E2E-EVIDENCE-2026-12-10.md`（feature UI 2 跑 4/4：
  symmetric 500、boolean 2000→1960、revolve 1200.10 mm³）、
  `C4-MIGRATION-WEB-UI-TRUE-STACK-EVIDENCE-2026-12-10.md`（迁移 UI 2 跑 4/4：
  report/apply/verify/recreate-only/零写；JSON null scope 修复）、
  `R-FEAT-13-HOLE-VARIANTS-COMPLETION-EVIDENCE-2026-12-10.md`（hole tip/
  upToNext/多目标 2 跑 4/4；493.09/500−5π/500−15π；up-to-face 契约不支持）、
  `R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`（关系契约/账本/
  Mirror 展开；shared 70/2407）、
  `R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`（linear/circular
  pattern schema/账本/展开；shared 70/2428）、
  `R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md`（materializer/
  账本/keyed ID/逐实例过滤；relation 33/33、私有全量 4776；StandaloneDb）、
  `R-SKETCH-RELATIONS-PATTERN-WEB-EVIDENCE-2026-12-10.md`（gizmo v2 分支；
  23/23、web 255/4646）、
  `R-SKETCH-RELATIONS-PATTERN-TRUE-STACK-EVIDENCE-2026-12-10.md`（隔离真栈
  裸 RPC 2×106/106：create/update/count/skip/delete/零写/undo/冷开）、
  `R-SKETCH-RELATIONS-PATTERN-UI-E2E-EVIDENCE-2026-12-10.md`（UI 2 跑 4/4
  expected：linear 60 mm³、circular 1500π、负例零写）、
  `R-SKETCH-RELATIONS-MANAGE-WEB-EVIDENCE-2026-12-10.md`（edit/skip/delete
  管理 UI 默认 off；web 259/4700）、
  `R-SKETCH-RELATIONS-MANAGE-UI-E2E-EVIDENCE-2026-12-10.md`（manage UI
  2 跑 6/6：edit/skip/delete pattern/mirror、零写；RegionRef re-pin 未做）、
  `R-SKETCH-RELATIONS-MANAGE-CIRCULAR-UI-E2E-EVIDENCE-2026-12-10.md`（circular
  manage 2 跑 5/5：count/skip/delete、1000π/500π 重建）、
  `R-SKETCH-RELATIONS-MIRROR-EDIT-WEB-EVIDENCE-2026-12-10.md`（Mirror Edit UI
  默认 off；web 261/4720）、
  `R-SKETCH-RELATIONS-MIRROR-EDIT-UI-E2E-EVIDENCE-2026-12-10.md`（Mirror Edit
  真栈 2 跑 5/5：换轴/IDs/2×100 mm²/1000 mm³）、
  `V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md`（真栈 50/50）、
  `V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE-2026-12-09.md`（UI 3 跑 2/2）、
  `K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`（含 §5 spanIndex 修复）、
  `K10-A2-FITSPLINE-PARAMETERIZATION-EVIDENCE-2026-12-09.md`。
- **CCB 必须选择**：签收扩大的 1.90.0 scope，或要求拆分/单独 bump；任何选择
  都不改变默认 off、无 release、未启用。D1/D2/D3/D7/D8 决策仍 Pending；
  握手语义不变（1.89 backend 不能服务 1.90 web；1.90 backend 可服务 1.89 web；
  R2 应用层门仍未实现）。
- 不宣称任何新增方法/op 已被 CCB 批准、已冻结发布或已产品启用。

---

## 11. 参考

- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（§2/§4.1/§4.2/§4.3）
- `docs/architecture/contract-freeze.json`
- `docs/architecture/modeling-contract-freeze.json`
- `docs/architecture/rpc-validator-freeze.json`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`（§5/§6/§9）
- `docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`（§4.1/§6/§14）
- `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（V2-B04）
- `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
- `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
- `docs/architecture/AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/sketch/conic.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
