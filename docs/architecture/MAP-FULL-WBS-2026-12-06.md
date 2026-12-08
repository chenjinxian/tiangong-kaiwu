# MAP 全量工作分解（WBS，2026-12-06）

> 状态：**工作版全量清单；不是 Gate、不是实现授权、不是 Owner 签字。**
> 目的：把从当前架构证据到专业级 CAD 产品的全部步骤一次列清，标明依赖、
> 阻塞与当前状态，避免“做到哪算哪”。执行仍受 P0-04（AIRR）、许可与私有
> 仓边界约束。
> **2026-12-06 Owner 批准**：ADR-MAP-15 与四份 AG1 AIRR（OD-01..OD-05）已获
> Owner chenjinxian 批准（owner-acting，非独立 ARB/Security/Legal）。B 段实现
> 改为按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` **逐域执行**（身份 → 参数 →
> 查询 → 草图；依赖见该计划），不能一口气全开；后端契约实现现在可规划，但仍受
> schema/migration/ADR、私有仓、Legal、clean commit 等门约束。批准不等于格式
> 冻结/实现完成/release/Gate；OD-06 D-I 原 Pending，**2026-12-06 后续仅部分批准
> B0 硬不变量（绝对数值仍 Pending）**。
> **2026-12-06 后续 B0 决策层批准**：B0-NAMING schema/迁移设计 + D-B0-01..08、
> B0-QUERY Q-1/Q-2、B0-SKETCH B0 schema/迁移设计获批；B0-PARAMS 仅 P-1=A 与
> ADR-0020 边界修订获批（P-2..P-8 仍为 B1 门）；X-05/X-11/S-4/AT-12/
> NR-008/009/010/conic 仍为 B1 实施门。
> **2026-12-06 B1-PARAMS-SHARED**：P-1=A 的 **shared-only** 切片已实现
> （legacy Any 只读/`legacyReadOnly` 投影、新写拒绝、数值上下文
> `anyNotNumeric` 无 0 回退、tombstone 词表不含 `legacyReadOnly`；12 新测试；
> modeling freeze 32 modules `3d68f651…`、bundle `a5997718…` dirty）。
> P-2..P-8、web/backend 类型门、schema/迁移/配对发布仍 open；不是 P-1 实现关闭、
> 格式冻结、release 或 Gate 变化。
> **2026-12-07 R2-BACKEND（私有 backend，StandaloneDb-only）**：1.88 additive
> v2 字段已在 backend handler 边界被消费——`RPC_V2_FIELDS_MODE=off|shadow|enforce`
> （默认 `off`）+ 客户端能力 pin（RPC invocation frontend interfaceVersion ≥1.88）；
> shared `v2-fields`/canonical parser 校验，未知版本/digest 不匹配/faceRefsV2
> 不对齐/v1-v2 混写 fail-closed；v2 写在 off/shadow 与旧客户端拒收，
> enforce+1.88 通过校验后对未接持久化显式 unavailable（不 strip 写 v1）；读投影
> 输出 `featureInstanceId/refVersion/paramsVersion/paramsDigest`、`bodyId/partId`、
> sketch `paramsVersion/sketchRevision`（Naming ledger + ParamsEnvelope；
> ambiguous/corrupt fail-closed；默认 off 键集不变）。backend `tsc`/build PASS；
> 新增定向 **49 tests** + 既有 FeatureService/RPC 回归 **9 files/145 PASS**；
> 真栈/配对发布、web 写/编辑接线（只读消费见下条 R2-WEB）、FeatureService v2
> 产品路径、topology/body v2 求值、sketch `designHash`/regionId 持久化未做；
> 不宣称 RPC/产品/发布/Gate 变化。
> **2026-12-07 R2-WEB（apps/web，只读消费）**：新增
> `internal/rpc-v2-readsurface.ts`，FeatureTreeEntry `featureInstanceId/refVersion/
> paramsVersion/paramsDigest`、BodyInfo `bodyId/partId`、Sketch revision/designHash、
> RegionId、FilletEdgeRef `edgeRefV2`、faceRefsV2/faceRefV2/endFaceRefV2 在场时
> 只读消费；legacy 缺省路径不变；非法 v2 稳定 code/path 拒绝（不回退 legacy
> 改指）；v2+legacy 混合提示；v2 编辑禁提交（不转发 stale v2/不 strip 成 v1）。
> v2 不作为选择/undo/写权威；合法 body v2 元数据仅随 part 选择进入 store（只读，
> selectionSet/undo/写载荷仍只认 legacy id），非法 v2 不入 store。web 全量
> **198 files / 3212 tests PASS（R2-WEB-FIX 时点；DOCS-FINAL2 复跑 200/3223；DOCS-FINAL3 最终 202/3272）**（shared 47/1620 PASS）、
> `tsc --noEmit`/`vite build` PASS；未改 shared RPC 版本/backend；未跑真栈、未 commit。
> 剩余：真栈 e2e、paired release、v2 写/编辑接线、sketch designHash/regionId 与
> body partId 的 backend 持久化/投影。
> **2026-12-07 B1-PARAMS-BACKEND（私有 backend 切片）**：P-1=A 数值门 +
> additive 1.0.4 `ParamsEnvelope`/`VariableTable`/`VariableRow` 最小持久化
> （shared contract 校验、未知高版本/未批准字段 fail-closed、失败零写）已实现；
> 默认 1.0.3 路径不变、params v2 仅 `NAMING_V2_ENABLED`/显式开启。RPC/产品路径/
> 变量表迁移/配对发布/真栈与 Gate 未做（见 B-02）。
> **2026-12-07 G7 M1 NAMING 数据迁移（私有 backend，StandaloneDb-only）**：
> `migrate-lubancad` 在文档版本迁移后接入命名数据迁移——feature/body
> `NamedRecord`+`LegacyNameMapping`、有 id-map 证据的 face/edge/vertex
> `TopologyBinding`、统一 `unique/ambiguous/missing/unsupported` resolution、
> tombstone/`retiredUndo`/split 多后继 fail-closed、单事务零写/幂等、`--evidence`
> 与 `namingPlanDigest`；定向 6 files/83 tests PASS，tsc/build PASS，
> lockfile/package 未改。Params/Sketch/Part 数据迁移、RPC/UX/Briefcase
> checkpoint/真栈/发布/Gate 未做（见 B-01）。
> **2026-12-07 M2 Feature.params 迁移（私有 backend，StandaloneDb-only）**：
> `migrate-lubancad` 在 M1 后接入 legacy `Feature.params` → `ParamsEnvelope` v2
> （shared `buildParamsEnvelope`/digest；P-1=A；同事务 envelope +
> `Feature.paramsVersion=2` + 清空 legacy params；幂等/失败零写；显式 paramsV2，
> 1.0.3 默认不迁移）。Any/损坏/未知高版本保持 legacy 原文（unmapped，不 strip），
> authority 高版本/双权威写前 fail-closed。P-3 变量整表与 P-4 双层 paramsVersion
> 仍 open；P-2/P-5/P-8 未实现。定向 4 files/77 tests PASS，tsc/build PASS，
> lockfile/package 未改；RPC/UI/真栈/发布/Gate 未做（见 B-01/B-02）。
> **2026-12-06 B1-QUERY-SHARED（历史时点）**：Q-1/Q-2 的 **shared-only** 第一切片已实现
> （`query-v2.ts`：唯一 `PersistentRefV2` + `OutputRef` companion、`QuerySpecV2`
> nodeId/hash/digest、TopologyBinding 锚点、版本化 Selection/Resolution/Variable
> Row、`minWriter/minReader` 写者门、op-local unsupported；B1-QUERY-FIX2 后
> shared 45 files/1505 tests，modeling 33 modules `85e94ae6…`、bundle
> `6ab6e7be…` dirty；FIX2 关闭 literal+output anchor 与嵌套 parser 原型污染两个
> 残余 P1，并处理 owner scope 身份键/prefix-wrapped op id/`CompiledQueryV2.config`
> 等 P2；preview 仍未实现）。Q-7/N-4/Q-6、X-11、QueryEngine/GS/backend/schema/迁移/真栈/配对发布
> 仍 open；不是 Q-1/Q-2 runtime 实现关闭、格式冻结、release 或 Gate 变化。
> **2026-12-07 B1-QUERY-BACKEND-ANCHOR（私有 backend 切片）**：StandaloneDb-only
> 文档锚点 resolver/preflight/写回重查第一切片已实现（ID-first、严格 pinned
> scope、TopologyBinding、materialized OutputRef companion、Query Variable
> anchor-only、selection cardinality/identity filters、legacy 只读归一；失败与
> stale-base 零写）；backend resolver **17 tests** + NAMING 回归 **3 files/48
> tests PASS**、`tsc`/build PASS、changed-files eslint 0；RPC/N-4/Q-6/X-11/
> QueryEngine/GS/复合锚点/迁移/真栈/发布/Gate 未做，package.json/lockfile 未改
> （见 B-05）。
> **2026-12-07 B1-SKETCH-FIX4 后历史时点（当前值见「当前执行边界」）**：shared **46 files/1578 tests**、
> `src/modeling` **34 files/1233 tests**（`sketch-v2.test.ts` **64**）；modeling
> freeze **33 modules `sha256:c62d1a58…`**（manifest `db9f3537…`）；contract
> bundle `a59829b6…`（source `728ae63aab` clean，ci/release PASS；clean commit
> 未 push/未 release；工作树时点 `773fa42f…`/dirty 为历史；Gate 不变）；RPC 1.87.0/1.1.0、
> IPC 1.1.0、exports 721/699/67 未变。B1-SKETCH-SHARED/FIX/FIX3/FIX4 完成
> shared-only v2 schema/parser 切片与 legacy snapshot own-data 硬化；QUERY 终检
> P2 Interop scope 仍未关闭（见 B-05 行）。
>
> **2026-12-07 B1-SKETCH-FIX3 后（历史时点；已被 B1-SKETCH-FIX4 超越）**：shared
> **46 files/1574 tests**、`src/modeling` **34 files/1229 tests**；modeling freeze
> **33 modules `sha256:4f3139ef…`**（manifest `a75dce1e…`）；contract bundle
> `a55983d7…`（dirty，`--mode ci` PASS，release 被拒）；RPC 1.87.0/1.1.0、
> IPC 1.1.0、exports 721/699/67 未变。
> **2026-12-07 B1-SKETCH-BACKEND-SERVICE（私有 backend 切片）**：StandaloneDb-only
> 草图设计服务第一切片（legacy 只读深冻结快照、v2 写计划 paramsVersion=2/scope/
> identity/RegionRefV2/legacy snapshot/FeatureOp 占位、只读 IR 无 solver、X-05/
> X-11/S-4/AT-12/NR/conic 显式 gates）；backend 14 tests + `tsc`/build PASS、
> eslint 0、package/lockfile 未改；未持久化 v2、未新增 schema 类、未接 RPC/
> native/迁移/真栈；A8/A10 blocked、AT-12 Not Runnable（见 B-03）。

## 0. 状态图例

- **DONE**：已有可复核产出（仍非产品/Gate 证据）。
- **ACTIVE**：本轮并行执行。
- **BLOCKED**：有明确门禁（AIRR 批准、私有仓、许可、Owner 决策）。
- **NEXT**：门禁解除后即可开工。

## A. 架构证据闭环（当前波）

| WBS | 任务 | 产出/验收 | 状态 |
|---|---|---|---|
| A-01 | registry 122/page-map | 126 行 registry + 154 行 page map；validator PASS | DONE |
| A-02 | 153→122 页账 | 21 concept+4 metadata+7 variant−Quadrant | DONE |
| A-03 | 158/150 缺口 | P0.0 5 页、P0.1 150 语义、28 concept 逐项；已找到候选（158 A/B、150 availability=150、28 A/B/C），仍缺 Owner 选择/P0.0/P0.1 | DONE（保持 unreconciled） |
| A-04 | identity/query/gs 切片 | 20/32/11 cases + 不变量 | DONE |
| A-05 | params/sketch/interop/mate 切片 | 22/77/15/12 cases + 不变量 | DONE |
| A-06 | 剩余 16 个 P0 suite | 16 个 suite、122 cases；`run-all` 25/25 | DONE |
| A-07 | AIRR 红队复核 | 36 findings（1 Critical/9 High/16 Medium/10 Low）；NAMING/SKETCH/QUERY Not ready，PARAMS Ready with conditions | DONE |
| A-08 | 实现级设计包 | `AG1-IMPL-DESIGN-{NAMING-PARAMS,SKETCH-QUERY}` 两份，OPEN 决策已列 | DONE |
| A-09 | 统一集成 | 23 suites/311 cases；run-all 25/25；两次确定性；fixture 未篡改 | DONE |

## B. AG1 实现（基础契约落地）

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| B-01 | 持久命名服务 | document-scoped ID、split/merge/copy/fork/import/undo、preflight、fail-closed | AIRR-NAMING Owner approved 2026-12-06；**B0-NAMING schema/迁移设计 + D-B0-01..08 Owner approved 2026-12-06**；B1 私有 schema 评审 | NEXT（**B1 shared additive 第一切片 DONE 2026-12-06**：`PersistentRefV2`/`PersistedRefScope`/`RegionRefV2`/canonical ID/`TopologyBinding`/legacy fail-closed；**B1-NAMING-FIX DONE**：原型链污染 P1 关闭（own-data 规范化）、workspace kind 比较、`paramsVersion` required、role/冻结等 P2；`identity-v2` 51 测试，shared 44 files/1414 tests；modeling 32 modules/`7a596235...`（以上为 B1-NAMING-FIX 历史时点；当前最终见 B-06）。**G7 维护迁移 CLI + M1 NAMING 数据迁移 DONE 2026-12-07（私有 backend，StandaloneDb-only）**：`migrate-lubancad` dry-run/apply/verify/rollback；强制本地备份 + manifest、staging 原子替换、1.0.3→1.0.4 schema/current 记录/stableId 回填、幂等/部分迁移重试/1.0.4 no-op/未知高版本拒绝；报告计数/哈希/unmapped；**M1 NAMING**：feature/body `NamedRecord`+`LegacyNameMapping`、有 id-map 证据的 face/edge/vertex `TopologyBinding`、`resolution` 统一 `unique/ambiguous/missing/unsupported`、tombstone/`retiredUndo`/split 多后继 fail-closed、单事务零写+幂等、`--evidence` 与 `namingPlanDigest`；定向 **6 files / 83 tests PASS**，`tsc`/build PASS，lockfile/package 未改；未接产品 UI/RPC/真栈/发布。**M2 Feature.params→ParamsEnvelope v2 DONE 2026-12-07（私有 backend，StandaloneDb-only）**：shared `buildParamsEnvelope`/digest；P-1=A；同事务 envelope + `Feature.paramsVersion=2` + 清空 legacy params；幂等/失败零写；显式 paramsV2，1.0.3 默认不迁移；Any/损坏/高版本 unmapped 不 strip；authority 高版本/双权威写前 fail-closed；P-3/P-4 仍 open。P-3 变量整表/Sketch/Part 数据迁移仍未实现（报告中 unmapped/open）。**仍未做**：RPC/interfaceVersion、P-3 `VariableTable`/`VariableRow` 与 Sketch/Part 身份迁移、产品迁移命令/UX/Briefcase checkpoint、真栈 e2e；G-01..G-16 未全关；X-11 未完成；v1 读取面/allocator 非 canonical 与 root `SketchExternalRef` 遮蔽仅记录） |
| B-02 | 参数/单位/表达式服务 | ParamValue/Quantity/EvalResult、变量 history、Tolerance DTO、字段元数据 | AIRR-PARAMS Owner approved 2026-12-06；**P-1=A + ADR-0020 边界修订 Owner approved 2026-12-06**；P-2..P-8 仍为 B1 门 | NEXT（**B1-PARAMS-SHARED DONE 2026-12-06（shared-only P-1=A）**：legacy Any 只读透传/`legacyReadOnly` 投影、新 authored Any 拒绝、数值上下文 `anyNotNumeric` 无 0 回退、tombstone 词表不含 `legacyReadOnly`、持久 token 仍 `"any"`；12 新测试，shared 44 files/1431 tests，modeling freeze 32 modules `3d68f651…`，bundle `a5997718…`（dirty；以上为 B1-PARAMS-SHARED 历史时点；当前最终见 B-06）。**B1-PARAMS-BACKEND DONE 2026-12-07（私有 backend 切片）**：P-1=A 数值门（legacy Any 只读/逐字透传、新 authored Any 拒绝、数值类型门移除 any、Any 引用 fail-closed 无 0 回退）；additive 1.0.4 `ParamsEnvelope`/`VariableTable`/`VariableRow` 最小映射（既有 1.0.3 类逐字不变），ParamsEnvelope 复用 shared digest/unknown-key/authored-Any/Tolerance 校验，未知高版本/篡改/未批准字段 fail-closed 且失败零写；`(table,rowId)` CodeSpec 唯一；params v2 仅 `NAMING_V2_ENABLED`/显式迁移 + 1.0.4 类存在时启用。backend `tsc` PASS、changed-files eslint 0、targeted vitest 7 files/125 + feature expression 81 + sketch expression 23 + version-gate 6 files/117；lockfile/package 未变；未接 RPC/UI、未跑真栈。**M2 Feature.params→ParamsEnvelope v2 DONE 2026-12-07（私有 backend 维护迁移切片）**：shared `buildParamsEnvelope`/digest；P-1=A；同事务 envelope + `Feature.paramsVersion=2` + 清空 legacy params；幂等/失败零写；显式 paramsV2，1.0.3 默认不迁移；Any/损坏/高版本 unmapped 不 strip；P-3/P-4 仍 open。**仍未做**：P-2/P-5/P-6/P-8、web v1/v2 类型门、RPC/DTO bump 与接线、产品路径切换 v2 envelope、变量整表→`VariableRow` 迁移（P-3）、双层 paramsVersion（P-4）、私有 schema/迁移正式评审、paired release、真栈/AT 证据） |
| B-03 | 草图域 | 13 实体/vertex/construction/reference/annotation、profile 提取 | AIRR-SKETCH Owner approved 2026-12-06；**B0-SKETCH schema/迁移设计 Owner approved 2026-12-06；AIRR-SKETCH §0.4 修订生效**；X-05/X-11/S-4/AT-12/NR/conic 仍为 B1 门 | NEXT（**B1-SKETCH-SHARED/FIX/FIX3/FIX4 DONE 2026-12-07（shared-only contract/parser；FIX 关闭 3 P1 + 关键 P2，FIX3 关闭 3 P2，FIX4 关闭 legacy snapshot own-data P1）**：`parseSketchDefinitionV2`/`readSketchParams`/`createLegacySolvedSnapshot`/`planSketchV2Write`/`parseSolverNeutralSketchIR`/`matchSketchOutputRegionRef`；shared 46 files/1578 tests、modeling 34 files/1233、freeze `c62d1a58…`、bundle `a59829b6…`（均为 FIX4 历史时点；2026-12-07 DOCS-FINAL2 当前最终：shared 47/1620、modeling 34/1236、freeze 33 modules `35b19c43…`、bundle `15c234d9…`、RPC 1.88.0；已 push（HEAD=origin=06cb818307）、未 release）；FIX3 关闭 v1 vertexIds 兼容/non-own-data 短路/嵌套 point+Quantity 白名单；FIX4 关闭 legacy `deepFreezeClone` 的 own `__proto__` 原型污染/hash 不一致，并严格拒绝稀疏/undefined/accessor/非 plain/循环。**B1-SKETCH-BACKEND-SERVICE DONE 2026-12-07（私有 backend 服务层切片，StandaloneDb-only）**：legacy `Sketch.params` 深冻结只读快照、v2 design 严格解析/写计划（paramsVersion=2/scope/identity/RegionRefV2/legacy snapshot/FeatureOp 占位）、只读 solver-neutral IR（无 solver/容差分离）、X-05/X-11/S-4/AT-12/NR/conic 显式 gates；1.0.3 默认不写 v2，1.0.4 当前无 `SketchDesign` 类故 fail-closed；backend 14 tests PASS + `tsc`/build PASS、eslint 0、lockfile/package 未改；未持久化 v2、未新增 schema 类、未接 RPC/native/迁移/真栈。**B1-SKETCH-BIS-MIGRATION DONE 2026-12-07（私有 backend M3，StandaloneDb-only TDD）**：1.0.4 additive `SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord` 关系 + `Sketch` 行级标记；显式 `sketchV2`/CLI `--sketch-v2` 只迁移可验证 legacy plane/entities/constraints 为设计事实 + NamingService 身份；旧 params 只读快照、不写 solved/output/region；dry-run 零写/apply 单事务幂等/verify/rollback/失败零写；M3 35 tests + 定向 7 files/100 tests PASS；tsc/build/eslint PASS；lockfile/package 未改。**仍未做**：X-05/X-11/S-4/AT-12/NR-008/009/010/conic、私有 schema/迁移正式评审、已存 v2 产品 dual-read、region/SketchOutput 生成、solver worker/拖动/推断、RPC/native/UI/真栈/配对发布；A8/A10 blocked；2026-12-07 DOCS-FINAL3 修正：distance/>2 coincident unresolved、constraint local-int 映射、PartStudioMigration 拒 v2 sketch/空 params；pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED` 兼容决定 OPEN（X-30）） |
| B-04 | 求解器中立 IR | SolverTypes/worker/solved-cache、SketchSolveResult/SketchOutput、drag/inference | B-03；Slvs/绳墨许可结论；X-05/X-11 处置 | BLOCKED（B-03 B1 实施门与许可/X-05/X-11 未完成；**shared IR parser/类型 DONE（B1-SKETCH-SHARED）**；**backend 只读 IR 校验 DONE（B1-SKETCH-BACKEND-SERVICE，无 solver）**；solver worker/drag/inference 未接，AT-12 Not Runnable） |
| B-05 | Query/Selection 引擎 | QuerySpec 编译/执行、ordered/boundary/pattern、query variables、anchor bindings | AIRR-QUERY Owner approved 2026-12-06；**Q-1 勘误/Q-2 规则 Owner approved 2026-12-06**；TopologyRef 迁移；Q-7/N-4/Q-6 仍为 B1 门 | NEXT（**B1-QUERY-SHARED DONE 2026-12-06（shared-only Q-1/Q-2 契约）**：`query-v2.ts` 唯一 `PersistentRefV2` + 显式 `outputRefs`/OutputRef companion、`QuerySpecV2`/nodeId/hash/digest、TopologyBinding 锚点、版本化 Selection/Resolution/Variable Row、写者门、op-local unsupported；B1-QUERY-FIX2 后 50 tests，shared 45 files/1505，modeling 33 modules `85e94ae6…`，bundle `6ab6e7be…` dirty（历史时点；当前最终见 B-06）；FIX2 关闭 literal+output anchor 与嵌套 parser 原型污染两个残余 P1，处理 owner scope 身份键/prefix-wrapped op id/`CompiledQueryV2.config`；preview 未实现。**B1-QUERY-BACKEND-ANCHOR DONE 2026-12-07（私有 backend StandaloneDb-only 第一切片）**：MS 文档锚点 resolver/preflight/写回重查（ID-first body/sketch/plane/region/mateConnector/feature/literal、face/edge/vertex 仅经 TopologyBinding、materialized OutputRef companion、Query Variable anchor-only、selection cardinality/identity filters、legacy 只读归一；严格 pinned owner scope；失败与 stale-base 零写；shared binding/digest 校验）；backend resolver 17 tests + NAMING 回归 3 files/48 PASS、`tsc`/build PASS、changed-files eslint 0；package.json/lockfile 未改；未接 RPC/真栈。**仍未做**：QueryEngine/GS/op-local runtime、复合锚点推导、preview/compile、Q-7 RPC/ADR、N-4 schema/迁移、Q-6 前端收敛、X-11、身份迁移/私有 resolver/schema 正式评审、真栈/配对发布；**Interop scope（QUERY 终检 P2）未关闭**：shared 仅 `reference-target.ts` 提供 Interop `InteropRefScope` ↔ canonical `OutputRef` 转换，`QuerySpecV2`/Selection 对 imported 产物的 scope 归属/负例缺专门适配，归 resolver/backend） |
| B-06 | shared 契约与 DTO | shared 版本 bump、双端同发布、迁移/dual-read、fixtures | B-01..05 设计冻结；schema/migration ADR | BLOCKED（B1 NAMING additive + B1-NAMING-FIX + **B1-PARAMS-SHARED P-1** + **B1-QUERY-SHARED Q-1/Q-2 + B1-QUERY-FIX2/FIX3** + **B1-SKETCH-SHARED/FIX/FIX3/FIX4** 后 modeling freeze **33 modules**/`sha256:35b19c432008b36a3934d56c3821a6d50086cffbb1cedd626fc735d780b4c07a` DONE（2026-12-07 DOCS-FINAL2 当前最终；`c62d1a58…`/`db9f3537...` 为 FIX4 历史时点）；manifest `248750806b5ca3e871cd056d0292f931b4fd1ecdd34dd2cb41e0654bc774d710`；contract bundle 当前 clean `15c234d9…`（source `0e04e95d…` clean，ci/release PASS；已 push（HEAD=origin=06cb818307）、未 release；`a59829b6…`/`745410db…` 为历史）；RPC 1.88.0/legacy 1.1.0/IPC 1.1.0；shared 47 files/1620 tests（modeling 34/1236）；版本 bump、双端发布、schema ADR 与迁移 fixtures 未做）。**2026-12-07 R2-BACKEND**：私有 backend handler 已消费 1.88 v2 字段（默认 off + 客户端能力门；v2 写 fail-closed；StandaloneDb 读投影）；**R2-WEB**：apps/web 只读消费/校验 v2 读面（树/body/sketch/region/edge/face refs；非法 v2 稳定拒绝；v2 编辑禁提交；合法 body v2 元数据仅作只读选择元数据进入 store，selectionSet/undo/写载荷仍只认 legacy id；web 198/3212 PASS（R2-WEB-FIX 时点；DOCS-FINAL2 200/3223；DOCS-FINAL3 最终 202/3272，build/lint/typecheck:e2e PASS）；R2-WEB-FIX 关闭 P0 确认门与 trustedBodies/sketch 读入口/BodyRef v2 等 P1）；配对发布、真栈、FeatureService v2 产品路径与 v2 拓扑/params 持久化仍未做） |
| B-07 | editor/viewer/web 接入 | 标准工具生命周期、参数 UI、选择/预览；禁止第二套状态机 | B-06；真实栈 e2e | BLOCKED（web/viewer 适配 DONE；**R2-WEB 只读 v2 消费 DONE（本地测试/build；真栈未跑）**；产品接线未做） |
| B-08 | AG1 验收 | 单测/StandaloneDb/真栈 e2e；AT-15/16/17/24 证据 | B-01..07 | BLOCKED |

## C. AG2 特征平台与契约

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| C-01 | FeatureDefinition/Instance + OpRegistry | typed ports、paramsVersion/definitionVersion、manifest hash、unknown 高版本 fail-closed | B-06 | NEXT |
| C-02 | 122 接口 manifest 冻结 | field metadata/defaults/evidence、needs-review 裁决、contractHash | C-01；NR-001..010 | NEXT |
| C-03 | 变量/查询变量 history 行 | 位置/可见性/dirty closure/rename/move | B-02/B-05 | NEXT |
| C-04 | Config 定义/规则/overlay | ConfigContext、configured/unconfigured、per-feature configure、visibility conditions | C-01 | NEXT |
| C-05 | 元数据/材料/外观/BOM | PartProperties/PartId、material library、pattern copy、BOM valid revision | C-01 | NEXT |
| C-06 | interop 产品化 | ImportExportJob、import identity、STEP/DXF/STL 许可与双轨评估 | 独立 Legal；C-01 | BLOCKED |
| C-07 | recipe/custom feature | recipe SDK、origin/trust/hash、sandbox、AI 作者 | C-01；Owner 产品决定 | NEXT |

## D. AG3 执行、历史与 GeometryService

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| D-01 | ordered history + DAG | historyPosition、insert/delete/reorder/rollback/suppress、dirty closure | C-01 | NEXT |
| D-02 | 单 evaluator + typed outputs | design/derived 分离、valid revision、partial/fault 语义 | D-01 | NEXT |
| D-03 | GeometryOp SPI + kernel 调用边界 | op provenance、port elements、direct edit 入历史 | D-01；AG5 矩阵 | NEXT |
| D-04 | GeometryService 进程池 | GS worker、EvalRequest/ArtifactManifest、op-local queries 无回调 | B-05；D-01 | NEXT |
| D-05 | 写回协议 | sourceToken/command/config/digest 重查、stale zero-write、CAS/预算 | D-04 | NEXT |
| D-06 | preview/commit 同 plan | zero-write preview、fault persist、partial 不冒 valid | D-02/D-05 | NEXT |
| D-07 | body-set/part 生命周期 | BodyId/PartId、consume/keep/split/merge、pattern lineage | B-01 | NEXT |

## E. AG4 命令、Undo、协同

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| E-01 | durable command envelope | opId/baseRevision/actor/config/groupId/idempotency | D-02 | NEXT |
| E-02 | session undo/changeset 三分离 | 一动作一 group、多物理事务、push 边界、agent batch | E-01 | NEXT |
| E-03 | 最小 journal seq | epoch 内单调、跨 epoch ancestry/fencing | E-01 | NEXT |
| E-04 | 协同预留/多写者 | per-op events、锚点非行号、租约交接、server-authoritative | E-02/E-03 | NEXT |
| E-05 | presence/comments | 零几何写、ACL/审计 | Owner 产品决定；E-04 | BLOCKED |

## F. AG5 内核/求解器能力

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| F-01 | 55 op 能力矩阵落地 | 每 op kernel 支持级别/失败模式/降级策略 | ADR-MAP-10 已批；私有内核 | BLOCKED（私有仓） |
| F-02 | blend 高风险 spike | 溢出/变半径/全圆角/自交 | F-01 | BLOCKED |
| F-03 | draft/分模线/等倾线 spike | body draft、isocline、自阴影 | F-01 | BLOCKED |
| F-04 | delete/replace face 修复 | healing licensed scope、fail-closed | Legal + F-01 | BLOCKED |
| F-05 | offset/thicken/曲面连续性 spike | 鲁棒性、G1–G3、offset 退化 | F-01 | BLOCKED |
| F-06 | TrueForm M0→usable | SAB 兼容/双后端一致性/迁移/回滚 | 私有 TrueForm；B-04 | BLOCKED |
| F-07 | 绳墨替换 Slvs | solver-neutral conformance、GPL 退出 | 私有绳墨；Legal | BLOCKED |

## G. AG6 装配/工程图/配置产品化

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| G-01 | assembly occurrence | 插入保留 PartId、OccurrenceId/Path、BOM 读模型 | B-01/C-01 | NEXT |
| G-02 | mate connector/mate/3D solver | 10 类 DOF、Relations、独立 3D IR、in-context | G-01；绳墨 3D | NEXT |
| G-03 | config productization | 单树+版本化 overlay、config-aware eval/cache/ref/BOM | C-04 | NEXT |
| G-04 | drawing definitions | 视图/投影/标注、pin revision、Tolerance/PMI | C-05；渲染管线 ADR | NEXT |
| G-05 | visualization/artifact | tessellation 参数、sharp/tangent/silhouette 分类、缓存 key | D-02 | NEXT |
| G-06 | BOM/表格/材料库产品化 | valid revision only、模板/导出 | C-05/G-01 | NEXT |

## H. AG7 工业化与 Gate

| WBS | 任务 | 产出/验收 | 依赖 | 状态 |
|---|---|---|---|---|
| H-01 | G1 0/15 关闭 | 逐项证据、真实栈 canary、scope 裁决 | 既有 G1 计划 | BLOCKED（Gate） |
| H-02 | Stage 1 入口 | AIRR/ADR/许可/N6/N7/N9/N10 | H-01 | BLOCKED |
| H-03 | 会话隔离/多用户 | per-session IPC/briefcase/Editor/undo | E-04 | NEXT |
| H-04 | 身份/ACL/审计 | Hub PDP、MS/worker/storage PEP、真实用户归因 | H-03 | NEXT |
| H-05 | 不可变账本/checkpoint/版本 | append-only、父链/校验和、restore/duplicate | E-02 | NEXT |
| H-06 | 存储/HA/PITR/DR | Postgres HA、对象存储、备份恢复演练、RPO/RTO | 部署计划 | BLOCKED（商业部署非当前优先） |
| H-07 | 发布可复现 | 镜像/产物 digest、SBOM、签名、attestation、verify-stack | 发布计划 | BLOCKED |
| H-08 | 规模/性能/许可/合规 | 预算、压测、licence、on-prem 姿态 | H-01..07 | BLOCKED |

## X. 横切

| WBS | 任务 | 状态 |
|---|---|---|
| X-01 | 每 WP 的 AIRR + 复用矩阵 + 跨仓影响 + 回滚 | 按需 |
| X-02 | 接口冻结矩阵/规范来源/例外登记同步 | 持续 |
| X-03 | 真实栈 e2e/负路径/故障注入/对拍证据 | 按需 |
| X-04 | 文档索引/能力账本/记忆同步 | 持续 |
| X-05 | 许可（Slvs/STEP/InterOp/OCCT/GPL/ACIS）独立 Legal | BLOCKED |

## 当前执行边界

- Phase A（A-01..A-09）已完成：23 suites / 311 cases、25/25 集成、AIRR 红队、
  两份实现级设计包。
- Phase B **shared additive 契约层（当前最终：2026-12-07 DOCS-CLEAN3 + R2 + clean bundle 后）**：
  `src/modeling/` **33 模块 + entry / 34 test files**、shared **47 test files /
  1620 tests**（modeling **34 files / 1236 tests**）；modeling-contract/1 freeze
  **33 modules `35b19c43…`**（manifest `24875080…`）；contract bundle
  `15c234d9…`（source `0e04e95d…` clean，`--mode ci`/`--mode release` PASS；
  2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；
  RPC **1.88.0**（ADR-MAP-16 DRAFT）/legacy 1.1.0/IPC 1.1.0。web 全量
  **202 files / 3272 tests PASS**（DOCS-FINAL3 最终；DOCS-FINAL2 200/3223、
  R2-WEB-FIX 时点 198/3212 为历史；build/lint/typecheck:e2e PASS）。
  R2-BACKEND（默认 off v2 门/校验/读投影）与 R2-WEB（只读 v2 消费；
  R2-WEB-FIX）已 DONE，均非配对发布/真栈；R1 clean `745410db…`/`36df28a2…`、
  R1-FIX 工作树 `37a9504c…`（source `df1a8c8c…`、`dirtyEntryCount=25`）、
  DOCS-CLEAN `a59829b6…` 与 RPC 1.87.0 为历史。
  B1 NAMING（identity-v2）、PARAMS P-1=A、QUERY Q-1/Q-2、SKETCH v2 parser 及
  复核修复/FIX4 own-data 硬化均已落到 shared；历史时点：B1-NAMING-FIX 44/1414
  （32 模块 `7a596235…`）、B1-PARAMS 44/1431（`3d68f651…`/`a5997718…`）、
  B1-QUERY-FIX2 45/1505（`85e94ae6…`/`6ab6e7be…`）、B1-QUERY-FIX3 45/1514
  （`df621e41…`/`b4a343ec…`）、B1-SKETCH-FIX 46/1561、FIX2 46/1571、FIX3
  46/1574（`4f3139ef…`/`a75dce1e…`/`a55983d7…`），均在文内标注为历史。
  T1-Y `workspace.ts`（52→77）、`reference-target`（D-08 B）、web v2 默认 off、
  viewer 选择适配、BIS schema 设计保持；ADR-MAP-15 Owner approved 2026-12-06
  （DRAFT 文件名保留）。它是契约/纯运行时参考层，不是产品
  NamingService/Solver/QueryEngine/GS/BIS/RPC 接线。
- **2026-12-07 DOCS-FINAL3**：R1 `RAW_OP_KEYS` 缺口关闭；私有 backend 复核修复
  （NAMING evidence zero-write/preflight/parser、M3 修正、PartStudioMigration/
  pattern/mirror/delete planning/`RpcV2Fields`/M2/104 preflight）已记录。
  2026-12-07 DOCS-X31 收口：`v2-fields.ts` 语义由独立 validator freeze gate
  覆盖（X-31 关闭）；pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED` 定为
  recreate-only（X-30，不构建 in-place repair）；`applyLubanCad104Migration`
  非跨阶段 all-or-nothing 登记为 X-32 accepted residual（仅支持 CLI/staged）；
  X-07 残余仍 open。无 release/artifact 1.88/真栈/Gate/Stage 变化。
- N3C/N3D/N3E 已完成 **public core/editor/web blocked-capability gate**：Thicken 在
  core/editor/web 公共入口返回 `blocked-license`；DeleteFaces 的 face 路径返回
  `blocked-kernel`、edge-only 删除保留；unknown op 在 checked-in PSBRep baseline
  （interfaceVersion 2 / 38 ops）之外返回 `blocked-unknown-capability`。native 运行时
  握手已实现（X-07 退出项），但 **X-07 例外仍 open**：N9C 隔离栈完成 N3B
  narrow PASS；G3（2026-12-07）完成 N3C 握手正向/缺失与 N3E editor IPC 门真栈
  PASS；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈与发布产物/托管
  native CI 未跑，S-11 未关闭；详见
  `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`。X-29 已由 N8 关闭。
- typed workspace/selection AIRR 首个受控切片已在工作树实现
  (`workspace-runtime`，10 files / 62 unit/jsdom tests，flags 默认 off/legacy)；
  依赖 AG1 shared modeling 契约；N9C 隔离栈 e2e：E-01/E-02/E-03/E-05 PASS，
  E-04/E-06/E-07 PARTIAL（AIRR §14.5），不是生产/发布证据；不打开 Phase B/Gate。
  **2026-12-06 后续：D-I 仅部分批准 B0 硬不变量（flags-off 零额外、pick/hover 零
  服务端调用、取消 ≤100 ms 零半写、冷开 target/head 不变）作为首切片门；绝对候选
  预算数值待首个生产构建基线；D-I 性能测量仍 not-run。**
- **2026-12-06 更新**：ADR-MAP-15 与四份 AIRR 已由 Owner 批准（OD-01..OD-05；
  owner-acting，非独立 ARB/Security/Legal）；B 段按
  `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域规划/执行，不得一次性全开。
  每域仍需实现级 schema/migration ADR、私有仓评审、回滚与真栈计划；许可项仍
  blocked；不得用“并行工作”绕过 P0-04。A1 红队结论（NAMING/SKETCH/QUERY
  Not ready，PARAMS Ready with conditions）保留为批准前历史；其 findings 转为
  实施待解项，不因批准关闭。
- **2026-12-06 后续 B0 决策层批准**：B0-NAMING + D-B0-01..08、B0-QUERY Q-1/Q-2、
  B0-SKETCH B0 schema/迁移设计（B0-OD-01，AIRR-SKETCH §0.4 修订生效）已获 Owner
  批准；B0-PARAMS 仅 P-1=A 与 ADR-0020 边界修订批准，P-2..P-8 仍为 B1 门；
  X-05/X-11/S-4/AT-12/NR-008/009/010/conic 与许可项仍为 B1 实施门/blocked。
  批准不等于独立 ARB/Security/Legal、格式冻结、实现完成、release/Gate；本地
  clean commit `0e04e95d…` 已创建并 push（HEAD=origin=06cb818307）、未 release；contract bundle 已在该
  clean commit 上重生成 `15c234d9…`（ci/release PASS）；DOCS-CLEAN2/R1 clean
  `36df28a2…`/`745410db…`、R1-FIX 工作树 `37a9504c…` 与 DOCS-CLEAN
  `728ae63aab`/`a59829b6…` 为历史。
- 私有仓/内核/求解器/许可任务在公开仓只做契约、测试计划与 fail-closed 设计，
  不写入私有路径、密钥或 native 证据。
- registry 158/150/28 已有候选枚举（158 A/B、150 availability=150、28 A/B/C），
  但仍缺 P0.0/P0.1 与 Owner 选择，`reconciliation` 保持 unreconciled。
