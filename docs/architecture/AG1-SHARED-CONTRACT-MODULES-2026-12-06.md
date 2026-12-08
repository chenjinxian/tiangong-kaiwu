# AG1 shared 契约模块实现状态（2026-12-06）

> 状态：**additive shared contract/runtime modules；不是 RPC/backend 接线、
> 不是发布、不是 Gate/Stage 1 证据。**
> 入口：`luban-cad/packages/shared/src/modeling/`；已通过 `src/index.ts` 导出。
> 关联：AG1-CONTRACT-HARDENING、ADR-MAP-15、AG1-IMPL-DESIGN-*、ADR-MAP-02..14。
> **2026-12-07 R1（ADR-MAP-16 DRAFT）**：shared RPC DTO（`src/rpc/`）增加
> additive optional v2 字段；`LubanFeatureRpcInterface` **1.88.0**。
> **2026-12-07 R1-FIX**：关闭复核 3 P1 + 关键 P2——opDsl v2 键往返、握手文档更正
> （iTwin 单向兼容，记录 R2 门）、`projectFeatureOp` 接受并复验 v2 声明；新增
> `src/rpc/v2-fields.ts` shared 校验入口（canonical ID/refVersion/paramsVersion/
> digest 配对、`faceRefsV2` 等长/同序/重复/scope）。R1 `projectFeatureOp
> RAW_OP_KEYS` 缺 `paramsVersion`/`paramsDigest` 的旧记录已关闭（键已包含并校验）。
> **X-31 已关闭（2026-12-07 DOCS-X31）**：`v2-fields.ts` 的校验语义由独立
> `scripts/check-rpc-validator-freeze.mjs` +
> `docs/architecture/rpc-validator-freeze.json` 覆盖（完整模块 token 流；不改
> RPC freeze/bundle）；委托依赖模块函数体仍由 modeling 导出面冻结与单测覆盖。
> shared 全量
> **47 files / 1620 tests PASS**（R1-FIX 时 1619）；modeling 模块集/计数不变
> （33 modules/34 files/1236 tests）；modeling freeze 更新为 `35b19c43…`
> （manifest `24875080…`）。**2026-12-07 DOCS-CLEAN3 clean bundle**：在 clean
> commit `0e04e95d…` 上重生成 `15c234d9…`（`dirty=false`、`dirtyEntryCount=0`；
> `--mode ci`/`--mode release` 均 PASS；2026-12-07 DOCS-FINAL2 复核：已 push
> （HEAD=origin=06cb818307）、未 release）。此前 DOCS-CLEAN2/R1
> clean `36df28a2…`/`745410db…` 与 R1-FIX 工作树 dirty `37a9504c…`
> （source `df1a8c8c…`、`dirtyEntryCount=25`）为历史。
> **R1/R1-FIX 仅 shared；R2-BACKEND/R2-WEB 已局部只读消费（默认 off/只读；
> 未配对发布/真栈）；shared 未接产品写路径、未发布**。

## 1. 模块与测试

| 模块 | 内容 | 单测 |
|---|---|---:|
| `identity.ts` | ID/RefScope/14 类 PersistentRef（无 ECInstanceId）、resolution、legacy fail-closed、ID 不复用 | 39 |
| `params.ts` | Unit/Dimension/Quantity/ParamValue/11 类 Tolerance/Any 只读/FieldSpec | 20 |
| `expression-v2.ts` | 单位感知解析/求值：函数/幂/%/三角(度)/变量；v1 不重解释；失败无 value | 81 |
| `query.ts` | 17 类 QuerySpec、nodeId/digest、SelectionSpec/ordered/U-V/seed、anchors（v1 只读/迁移/适配输入）；B1-QUERY-FIX2：expectRecord own-data/null-prototype（拒绝继承字段/accessor） | 34 |
| `query-v2.ts` | B1-QUERY-SHARED Q-1/Q-2：`QuerySpecV2`（queryVersion:2 + `qnd_` nodeId）、唯一 `PersistentRefV2`（OutputRef 不进联合，仅显式 `outputRefs`/companion 承载）、queryHash/subtree hash/resolution digest、TopologyBinding 锚点（0/1/>1 无回退）、版本化 SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow、document writer/reader gate、op-local unsupported；B1-QUERY-FIX：literal/output binding 对号、owner scope 校验、parsed 输出 null-prototype、resolution variant 严格字段；B1-QUERY-FIX2：literal+output anchor 拒绝、literal refs 检查与 anchor kind 无关、委托 sourceToken/diagnostic/OutputRef 深拷贝 own-data、owner scope 身份键忽略 iModelId/ledgerId、op id 拒绝 prefix-wrapped 句柄、CompiledQueryV2.config 对齐 ADR/AIRR | 50 |
| `feature.ts` | FeatureDefinition/Instance、typed ports、OpRegistry/Result/provenance | 27 |
| `adapters.ts` | identity↔query 引用/scope、params↔expression-v2、持久表达式求值适配 | 27 |
| `version-gate.ts` | minWriterContractVersion/paramsVersion 双门、unknown 高版本 fail-closed、passthrough、handshake | 37 |
| `naming-service.ts` | 内存 ledger + allocate/resolve/delete/split/merge/copy/fork/import/undo/preflight | 18 |
| `query-engine.ts` | 17 类 QuerySpec 求值、revision pin、ordered/anchors、fail-closed | 43 |
| `param-eval.ts` | ParamValue/变量 history/Tolerance/cache key、接 expression-v2 | 40 |
| `feature-executor.ts` | ordered history/DAG、typed ports、dirty closure、OpPlan、preview/commit | 30 |
| `sketch-ir.ts` | 13 实体/constraint catalog/profile 提取/SketchSolveResult/Output/绑定；**B1-SKETCH-SHARED（2026-12-07）**：严格 `SketchDefinitionV2` parser、v2 external ref/binding（QuerySpecV2/PersistentRefV2）、只读 `legacySolvedSnapshot` dual-read、`planSketchV2Write`、`SolverNeutralSketchIR` parser、RegionRefV2 ID-first matcher、B1 gate marker；tolerances 拆为 solverLength/Angle + audit-only modelingToleranceDigest；**B1-SKETCH-FIX2（2026-12-07）**：entityToSource 嵌套白名单重建、solver result/state/cache/output 别名、role.handle 路径感知、legacy 键归一化、`vertexIds` required + 双向集合一致、entity/constraint/externalRef/entityToSource/IR geometry/binding 未知键白名单 | 109（45 `sketch-ir.test.ts` + 64 `sketch-v2.test.ts`；B1-SKETCH-FIX4/G6-FIX 后） |
| `gs-protocol.ts` | EvalRequest/Manifest/sourceToken/writeback/dirty ports/budget/reads | 43 |
| `mate.ts` | mate connector 身份、10 类 DOF、Width 2、Relations、occurrence、3D IR | 22 |
| `config.ts` | ConfigContext/definitions/overlay/visibility/cache/ref/tree/BOM | 53 |
| `interop.ts` | ImportExportJob/job plane、import provenance/remap、mesh、export pin | 19 |
| `metadata.ts` | PartProperties/PartId、材料/外观、BOM、drawing/PMI、artifact flags | 34 |
| `security.ts` | 授权/ACL、append-only audit、quota、HITL | 45 |
| `command.ts` | durable command、undo/changeset 三分离、journal seq/epoch、幂等 | 18 |
| `recipe.ts` | 声明式 op 组合、typed RecipeValue、version pin、trust/hash、sandbox | 17 |
| `agent.ts` | Agent toolId allowlist/actor/授权/HITL/batch/recipe 作者 | 35 |
| `assembly.ts` | occurrence 树/path、mate refs、BOM 数量/有效 revision、composite | 21 |
| `direct-edit.ts` | 直改 history row、EditTools/IPC 通道、provenance、one undo、HITL | 14 |
| `collaboration.ts` | session/lease/presence/comments、多写者 reserve、零几何写 | 20 |
| `pdm.ts` | changeset/checkpoint/named version/restore/duplicate/fork/where-used | 30 |
| `history-contract.ts` | canonical 有序历史行/OutputRef/FeatureInstancePath、5 状态与优先级、行/输入/输出校验、reorder fail-closed；B1-QUERY-FIX2：expectRecord own-data/null-prototype、OutputRef 深拷贝 null-proto | 50 |
| `history-storage-mapping.ts` | F-03 九类逻辑 `HistoryRow.rowKind` 与 BIS 存储判别（feature/directEdit/import）及 `VariableRow` 锚点的显式映射；`import` 只作存储判别；未知值 fail-closed；纯 shared 映射，不改 BIS/schema | 10 |
| `output-revision.ts` | F-01 canonical branded `OutputRevision`、number/wire parser、`HistoryContractError` 叶模块；无 import，避免 history-contract↔query 循环；history-contract 原样 re-export | 7（`output-revision-leaf.test.ts`） |
| `params-envelope.ts` | ParamsEnvelope v2/paramsDigest、FeatureOp→FeatureInstance/HistoryRow 投影、legacy fail-closed | 13 |
| `reference-target.ts` | D-08 B 显式 `ReferenceTarget`（`PersistentRefTarget` 或 `OutputRefTarget`）；严格 PersistentRef/scope 解析；mate/metadata/GS/Interop/query 只读适配；F-01/F-02 codec 由调用方提供 | 16 基础用例（另有 3 例硬化补充；历史总口径 1363；DOCS-CLEAN3 当前最终 1620，R1-FIX 时 1619） |
| `workspace.ts` | T1-Y typed workspace/tab/selection 契约（`map-typed-workspace-selection/2`）：DocumentLocator/DocumentRef、TypedWorkspaceRef、WorkspaceRoute、LubanTab/TabDirectory、WorkspaceModule descriptor、SelectionRef/SelectionDomain 适配、legacy `CanvasSelection` 只读解析；kind 身份字段白名单/occurrence fail-closed | 52 初始用例（T1-Y）；T1-AB 硬化后 77（历史总口径 1363；DOCS-CLEAN3 当前最终 1620，R1-FIX 时 1619） |

历史 shared 全量（2026-12-06 INT 实测；B1-QUERY-FIX2 前）：**43 files / 1363 tests PASS**
（shared 契约自检，非生产/真栈证据）；`src/modeling` 31 modules / 31 test files /
1018 tests；`tsc` build PASS；`eslint` 0 errors / 0 warnings；`contract-freeze` 仍
`LubanFeatureRpcInterface 1.87.0` / `LubanRpcInterface 1.1.0`（IPC 1.1.0 未变）；
modeling freeze `modeling-contract/1`，31 modules，sha256
`5d96a8ce5d1601666e44654c46c988040519d8e982fd1ecccbe0d7b6e1881682`；manifest 文件
SHA-256 `22f173cde2cca455a37a07ca4c67193c3d1031eaaef072112784777d24d7c623`；
contract bundle 文件 SHA-256
`11b3cb594854d33fc6cb889d3a3346ee93c25d518884de48c1647a2ca5dd0438`（`source.dirty=true`）。
Root export smoke **631 exports**（实测 `Object.keys(import(dist/index.js))`；
modeling 子入口 609 exports；记录时点数值，不当作冻结基线）。

**2026-12-06 B1-QUERY-FIX2 后实测（历史时点；已被 FIX3/SKETCH-FIX3 超越）**：shared **45 files / 1505
tests PASS**；`src/modeling` **33 modules / 33 test files / 1160 tests**
（`query-v2.test.ts` 32 → 46 → 50 例；`query.test.ts` 34；`history-contract.test.ts` 50）；
`tsc` build PASS；`eslint` 0 errors / 0 warnings；modeling freeze **33 modules**
`sha256:85e94ae662c3f743b601142b9ea8718ea785e4ba9e0ad7738673148173bb4b23`
（manifest `5bba5a853f262b3b31eaae6bcd5a2720b5b2ab184d8d999551abbe66bd8db0f7`）；
contract bundle `6ab6e7bea00fe6e3ecb36532beae6fa9c8b60fed67eaa4205e3ec57c17573d3d`
（`source.dirty=true`，ci PASS，release 被拒）；root export **710** / modeling
子入口 **688** / `query-v2` **36** runtime exports（记录时点，不当作冻结基线；
B1-QUERY-FIX2 未新增 runtime 导出）；RPC 1.87.0 / legacy 1.1.0 / IPC 1.1.0 未变。
B1-QUERY-FIX2 关闭复核2 的 2 个残余 P1（literal+output anchor；嵌套 parser
原型污染）并处理 P2；**preview 仍未实现**（无 preview/compile API、无 preview
零写路径，`preview:` nodeId 被 parser 拒绝）。**未接 RPC/backend/BIS/迁移/
QueryEngine/GS，未发布；仍非 Gate 证据。**

**2026-12-07 B1-SKETCH-FIX 后实测（历史时点）**：shared **46 files / 1561
tests PASS**；`src/modeling` **34 files / 1216 tests**（`sketch-v2.test.ts` **47**、
`sketch-ir.test.ts` 45）。B1-SKETCH-SHARED 记录时 `src/modeling` 写为 1203，实测
当为 **1204**（文档漂移已修正）；B1-SKETCH-FIX 新增 12 例。`sketch-v2.test.ts`
已纳入 `tsconfig.test.json`（`test:types` 真正类型检查）。
`tsc` build PASS；eslint 0 errors / 0 warnings；modeling freeze **33 modules**
`sha256:eb8155d56fe63ddc24a98ac4515ebe103159cb98936e0ce4398db0a203809db5`
（manifest 文件 SHA-256 `f9bc499472dd184bbb6d5dc85a155ad3ae63d80708765e1e7af9116776e0d4f4`）；
contract bundle 文件 SHA-256 `dbae892946f45b797ac5f74c28d4b8249788205c9e347add378206c5d3e73d6b`
（`source.dirty=true`，`--mode ci` PASS；release 仍被拒）；RPC 1.87.0 / legacy
1.1.0 / IPC 1.1.0 未变；root/modeling/sketch-ir runtime exports **721/699/67**
未变（记录时点，非冻结基线）。
B1-SKETCH-FIX 关闭 B1-SKETCH-REVIEW 的 3 个 P1（P1-1 派生 solved 键；
P1-2 handle/workplane/session 变体；P1-3 旧 ref/双形态）及关键 P2（solve 冲突证据
一致性、`planSketchV2Write` 显式 `paramsVersion`、canonical curveIds/vertexIds、
IR 引用存在性、SketchOutput document/workspace scope）。所有 parser 返回 own-data
净化副本，不返回原始 raw；跨文档/跨 workspace RegionRef 匹配 fail-closed。
**B1-SKETCH-SHARED/FIX 只实现 shared contract/parser**；solver worker、backend/BIS、
native、RPC、拖动、迁移、StandaloneDb/真栈/发布均未做，X-05/X-11/S-4/AT-12/
NR-008/009/010/conic 仍为 B1 门，A8/A10 blocked。

**2026-12-07 B1-SKETCH-FIX2 后实测（历史时点）**：shared **46 files / 1571
tests PASS**；`src/modeling` **34 files / 1226 tests**（`sketch-v2.test.ts` **57**、
`sketch-ir.test.ts` 45；较 B1-SKETCH-FIX +10 例）。`tsc` build PASS；eslint 0 errors
/ 0 warnings；modeling freeze **33 modules**
`sha256:cdf35fd7bbcad8ea2a54eb1817ef3efbbbddbb0a3db0f00c1abcffd6c8acc1be`
（manifest 文件 SHA-256
`8f6cb7c3bd7a1a919a09d388184d59923bb620d69154528757d4afab36a2a273`）；
contract bundle 文件 SHA-256
`df8fbbc1d881939aee723ccf8ab944b8bd6ad8c51f4d08b335297c9b983d76cf`
（`source.dirty=true`，`--mode ci` PASS；release 仍被拒）；RPC **1.87.0** / legacy
**1.1.0** / IPC 1.1.0 未变；root/modeling/sketch-ir runtime exports
**721/699/67** 未变（记录时点，非冻结基线）。
B1-SKETCH-FIX2 关闭复核2 的 2 个残余 P1：P1-1 `entityToSource` 每项按 schema
（`entityId`/`sourceRef`）重建并拒绝嵌套 legacy/未知键，不再整对象 sanitize
passthrough；P1-2 solved-state 别名语义化（`solver` + result/state/cache/output、
`solution`、`warm*`、`*solved*`），同时保留合法 `solverId`/`solverVersion`/
`solverLengthTolerance`。关键 P2：legacy 键新增 snake/kebab 归一化检查；`role`
结构白名单使 PersistentRefV2 sketchVertex `{handle:1}` 合法而裸 `handle` 仍拒绝；
`SketchEntityBase.vertexIds` 在 v2 parser 内 required 并双向校验 owned vertices
集合（v1 legacy rows 允许缺省；FIX3 已修正）；
entity/geometry/constraint/binding/binding ref/dimension/externalRef/entityToSource/
IR 顶层与几何采用字段白名单。**仍未接 RPC/backend/BIS/迁移/solver/发布，未改变
Gate。**

**2026-12-07 B1-SKETCH-FIX3 后实测（历史时点；已被 B1-SKETCH-FIX4/G6-FIX 超越）**：shared **46 files / 1574
tests PASS**；`src/modeling` **34 files / 1229 tests**（`sketch-v2.test.ts` **60**、
`sketch-ir.test.ts` 45；FIX3 +3）。`tsc` build PASS；eslint 0 errors / 0 warnings；
modeling freeze **33 modules**
`sha256:4f3139efbb7c800ad894087f3ea66d096bf91a51cd8a16afbd2597247fb58a9b`
（manifest 文件 SHA-256
`a75dce1ed986038f05fe5f918abdd81e647e1cbe6fbfb1c4cd66cbcc519ac217`）；
contract bundle 文件 SHA-256
`a55983d7c03b23d965e9d06226191d252ad0d15127bc86e86eaee9488445e8b2`
（`source.dirty=true`，`--mode ci` PASS；release 仍被拒）；RPC **1.87.0** / legacy
**1.1.0** / IPC 1.1.0 未变；root/modeling/sketch-ir runtime exports
**721/699/67** 未变（记录时点，非冻结基线）。FIX3 关闭 3 P2：v1 无 `vertexIds`
legacy 读取（required 只留在 v2 parser）、non-own-data 命中即 early-return
（getter 0 次）、嵌套 point/Quantity 字段白名单。**仍未接
RPC/backend/BIS/native/迁移/solver/真栈/发布，未改变 Gate。**

**2026-12-07 B1-SKETCH-FIX4（G6-FIX）后实测（历史时点；当前值见文件头）**：shared **46 files / 1578
tests PASS**；`src/modeling` **34 files / 1233 tests**（`sketch-v2.test.ts` **64**、
`sketch-ir.test.ts` 45；FIX4 +4）。`tsc` build PASS；eslint 0 errors / 0 warnings；
modeling freeze **33 modules**
`sha256:c62d1a58f9e48b369ef402536b2711250abf488f45ddfc081ae58ac487ce9ff6`
（manifest 文件 SHA-256
`db9f3537b64c0d407b2fce6529bf56fb771f43669d893dde56475a36359647fa`）；
contract bundle 文件 SHA-256
`a59829b6b646e3bee6661319814d16b8dcab661ba143bc6ba3a8ee2d246033314e`
（source `728ae63aab99949b75da5d105785ab3084b755c3` clean，
`--mode ci`/`--mode release` PASS；clean commit 未 push/未 release；
工作树时点 `773fa42f…`/dirty 为历史）；RPC **1.87.0** / legacy
**1.1.0** / IPC 1.1.0 未变；root/modeling/sketch-ir runtime exports
**721/699/67** 未变（记录时点，非冻结基线）。G6-FIX（即 B1-SKETCH-FIX4）关闭
legacy snapshot own `__proto__` 原型污染与 `sourceParamsHash`/snapshot 不一致 P1：
`deepFreezeClone` 改为 null-prototype + `Object.defineProperty` own-data 克隆，
hash 与 snapshot 同源；并严格拒绝稀疏/undefined/accessor/非 plain/循环。
**仍未接 RPC/backend/BIS/native/迁移/solver/真栈/发布，未改变 Gate。**

Web additive 适配层：`modeling-field-contract.ts` 37 tests + `evaluateFeatureNumberFieldV2` 43 tests（默认旧路径不变）。
Viewer 选择适配：`packages/viewer/src/selection/modeling-selection-adapter.ts` 35 tests。
BIS/后端实现设计：
`docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`（设计 only）。

## 2. 验证命令

```text
corepack pnpm@10 --filter @luban-cad/shared run build        # tsc OK
corepack pnpm@10 --filter @luban-cad/shared test             # 47 files/1620 tests PASS（2026-12-07 DOCS-CLEAN3；R1-FIX 1619，R1 时 46/1587，R1 前 46/1578）
corepack pnpm@10 --filter @luban-cad/shared lint             # eslint 0 errors / 0 warnings
node scripts/check-modeling-freeze.mjs                       # 33 modules / 35b19c43…（R1-FIX 后；R1 时 c62d1a58…）
node scripts/check-contract-freeze.mjs                       # Feature RPC 1.88.0 / legacy 1.1.0
node scripts/check-contract-bundle.mjs --mode ci             # PASS（clean bundle 15c234d9…，source 0e04e95d…；R1 clean 745410db… 与 R1-FIX dirty 为历史）
node scripts/check-contract-bundle.mjs --mode release        # PASS（clean bundle 15c234d9…；source 0e04e95d… clean）
node --input-type=module -e "import('./luban-cad/packages/shared/dist/index.js')..." # 721 exports（记录时点；B1-SKETCH-FIX3 后）
```

## 3. 契约硬化/ADR 对应

- `AG1-CONTRACT-HARDENING-2026-12-06.md`：1 Critical + 9 High 已有决策；本实现落实
  ID-only refs、Any 只读、表达式 text+parserVersion、legacy fail-closed、nodeId、
  version gate、sketch solved/under 输出策略、Tolerance 矩阵、MS/GS 角色文档。
- `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`：Sketch drag RPC/
  schema/迁移 5 个空洞的实现级决策；**Owner approved 2026-12-06**（DRAFT 文件名
  保留为历史标识）；**未实现运行时**，仍受 §12 未决项/schema/迁移/X-05/X-11 门。
- `reference-target.ts`：按 Owner 已记录 D-08 B 方向实现显式 `ReferenceTarget`
  包装与 mate/metadata/GS/Interop/query 只读 adapter；F-01/F-02 已由 Owner
  2026-12-06 按推荐批准（ARB 为 owner-acting，非独立 ARB；不等于格式冻结/实现
  授权），revision codec 仍由调用方提供；F-05 metadata 投影显式报告 omitted
  字段。**不是格式冻结，也不是 RPC/backend 接线。**
- `workspace.ts`：T1-Y 新增 typed workspace/tab/selection 契约，T1-AB 硬化到
  `map-typed-workspace-selection/2`（SelectionRef kind 白名单、occurrence path
  不可持久化、legacy 只读）；**不是 RPC/backend 接线、不是格式冻结、未接产品**。
- 复核链：T1-Y → T1-AA → T1-AB（修复 5 P1；shared 当时 1363 tests；DOCS-CLEAN3 当前 1620，R1-FIX 时 1619，T1-AB 时 1578）→ T1-AC
  （lint 0 errors / 0 warnings）→ T1-AD 独立复核未发现 P0/P1；T1-V/T1-AD P2 债务见
  `AG1-PHASE-B-STATUS`。

## 4. 明确未做

- 未接 RPC/`LubanFeatureRpcInterface`、未改 backend/web/viewer/editor 现有行为；
  R1 已 bump `LubanFeatureRpcInterface` 到 **1.88.0**（仅 shared DTO additive v2
  字段），但 backend/web 仍未接线，不能据此宣称 RPC/产品行为已变更；
- 未实现 BIS/iModel 持久化、BriefcaseTxns、GS/MS 进程、真实 solver/kernel；
- 未发布；contract bundle 已在 clean commit `0e04e95d…` 上重生成 `15c234d9…`
  （clean，ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push
  （HEAD=origin=06cb818307）、未 release）；DOCS-CLEAN2/R1 clean
  `36df28a2…`/`745410db…`、R1-FIX 工作树 dirty `37a9504c…`
  （`df1a8c8c…`、`dirtyEntryCount=25`）与更早 clean
  `728ae63aab`/`a59829b6…` 均为历史；Gate 不变；
- CC-1 写者门只在 shared 层；ADR-MAP-15 已于 2026-12-06 Owner approved，但
  B1-SKETCH-SHARED 仅完成 shared contract/parser（solver/backend/native/拖动/
  迁移/真栈未做；X-05/X-11 等仍为 B1 门）；N-2 GS 接线未做；
- QUERY 终检 P2 Interop scope 未关闭：`reference-target.ts` 只提供 Interop
  `InteropRefScope` ↔ canonical `OutputRef` 的显式转换；`QuerySpecV2`/Selection
  对 `origin:"imported"` 产物的 Interop scope 归属、跨文档/版本 pin 与 query
  owner scope 一致性缺专门适配与负例，归 resolver/backend；
- F-01/F-02/F-03/F-05 已由 Owner 2026-12-06 按推荐批准（owner-acting ARB，非独立
  ARB/Legal；不等于格式冻结/实现授权）；T1-V/T1-AD P2 债务见
  `AG1-PHASE-B-STATUS`；
- 所有产品/StandaloneDb/真实栈测试 Not run；G0 NO-GO、G1 0/15、Stage 1 未启动不变。
