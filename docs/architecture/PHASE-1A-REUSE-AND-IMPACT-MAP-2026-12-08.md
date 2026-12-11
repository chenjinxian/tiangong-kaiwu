# Phase 1-A S1–S5 复用与影响图（只读审计，2026-12-08）

> 状态：**Read-only audit / Proposed planning input**。本文不是实现计划批准、不是代码变更记录、
> 不是接口/格式/schema 冻结、不是 AIRR/ADR 批准、不是证据、不是 Gate/Stage/release 结论。
> 审计对象：`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md` 的 S1–S5 工作包；
> 审计基线：当前工作树（branch `stage0b-gate-only-20261202`）。
> 审计方式：只读。未修改产品代码，未运行真栈/e2e/单元测试，未 commit/push。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 0. 范围、方法与限制

### 0.1 审计范围

- `luban-cad/packages/shared`：`SketchDefinitionV2`、`SketchOutput`/`RegionId`、
  `SolverNeutralSketchIR`/`SketchSolveResult`、`history-contract`/`feature-executor`、
  `FeatureManifest` shadow、`paramsVersion`/`ParamsEnvelope`、身份/命名/拓扑引用、
  `LubanFeatureRpcInterface` 1.89.0。
- `luban-cad/packages/editor`、`packages/viewer`、`apps/web`：标准工具生命周期、
  草图 v2 读写门、特征树、RPC v2 读写门、诊断/装饰显示、Vitest/Playwright 测试。
- `scripts/parity`、`scripts/feature-manifest`、`scripts/map-harness`：矩阵/能力账本/
  W0 checklist/AIRR 覆盖/Feature Manifest shadow/MAP 参考 harness。
- 文档：`docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、S1–S5 的
  AIRR Draft、`CANONICAL-SOURCES.md`、`INTERFACE-FREEZE-MATRIX.md`、AG1 状态/证据
  文档、`docs/parity/*`。

### 0.2 方法

1. 以 `PHASE-1A-ENABLERS-BACKLOG` 的 WP 编号为骨架；
2. 对每个 WP 在公开仓定位**现有文件/符号/测试/门禁**，只引用源码与公开文档；
3. 对私有 `modeling-server`/`imodel-native` 只写**类别与接口消费**，不写私有路径、
   私有符号级实现声明、native 证据；
4. 用矩阵 JSON 的 145 行状态码（`M/C/P/S/U/F/B`）校对“现有 vs 缺口”；
5. 用静态检索统计测试文件/用例点位；**不把静态计数当作测试已通过**。

### 0.3 限制

- 未启动隔离栈，未运行 `scripts/e2e-*.ps1`、Playwright、Vitest、StandaloneDb 或
  私有 backend 测试；本文所有“已有测试”是**存在性**而不是本次执行结果。
- 私有 backend 的 handler、worker、特征求值、输出生产、Naming 持久化、迁移只能按
  公开状态文档做**类别级**判断；公共仓无法独立核验其实现与证据。
- 未采集 Onshape live；W0-A/W0-B 当前 `accepted=0`，所以任何“Onshape 1:1 已达成”
  的结论都不在本文范围。

### 0.4 状态码与结构前置

矩阵状态码来自 `docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md:94-108`：
`M` 无契约/无实现、`C` 仅契约/无执行路径、`P` 部分实现、`S` 有隔离真栈证据但默认 off、
`U` 产品入口可用（不等于七维 `F`）、`B` blocked、`F` 七维 full。
结构前置来自同文 `:112-121`：`ID`=S1 身份、`EX`=S2 执行器、`SO`=S3 求解器、
`DA`=S5/S6 数据、`UI`=S7、`KN`=内核/许可、`EV`=S8 证据/规模。

---

## 1. 总览

### 1.1 审计到的资产规模（静态）

| 对象 | 数量 | 说明 |
|---|---:|---|
| `packages/shared` 非测试 TS | 51 | 其中 `modeling/` 36 个模块 |
| `packages/shared` 测试文件 | 52 | 静态 `it/test` 点位 1,721 |
| `apps/web` 测试文件 | 209 | 静态 `it/test` 点位 3,065（不含 `it.each` 展开） |
| `apps/web/e2e` spec 文件 | 245 | 151 个根级 + 94 个 `examples/`；静态 `test` 点位 539 |
| 其中草图 e2e spec | 55 | `sketch-*.spec.ts` |
| 其中 `examples/live-*` spec | 31 | 既有特征/示例真栈回归 |
| 真栈专用 Playwright 配置 | 3 | sketch v2 / RPC v2 write / workspace-runtime |
| 真栈 e2e runner 脚本 | 3 | `e2e-sketch-v2.ps1`、`e2e-rpc-v2-write.ps1`、`e2e-workspace-runtime.ps1` |
| Phase 1 矩阵 | 145 行 | 70 SK、53 F、12 FT、10 UI |
| W0-A 草图 checklist | 70 行 | 65 not-collected / 5 reviewed / 0 accepted |
| W0-B 特征 checklist | 53 行 | 53 not-collected / 0 accepted |
| Feature Manifest shadow | 21 entries | manifestHash `sha256:0d8648…`，frozen 0/21 |
| Part Studio interface registry | 126 interfaces | 122 非 X + 4 X |
| Capability ledger | 126 rows | 73 `partial`、49 `gated`、2 `blocked-kernel`、1 `blocked-license`、1 `blocked-design` |
| MAP harness | 23 个参考 slice + runner | `scripts/map-harness/run-*.mjs` |
| Parity 工具 | 15 个脚本 + 3 个 lib | build/verify 矩阵、账本、W0、AIRR 覆盖 |

**关键可复用资产（13 个 shared 模块/入口）**：

1. `modeling/sketch-ir.ts`：`SketchDefinitionV2`、`SketchOutput`/Region、`SolverNeutralSketchIR`、
   `SketchSolveResult`、严格 parser/validator。
2. `modeling/identity.ts` + `modeling/identity-v2.ts`：持久 ID、四态解析、
   `PersistentRefV2`、`RegionRefV2`、`TopologyBinding`。
3. `modeling/naming-service.ts`：内存参考实现，覆盖 allocation/resolve/tombstone/
   split/merge/remap/preflight/cold serialize。
4. `modeling/history-contract.ts`：9 类 row、5 态、inputs/outputs/ports/rollback/fault/pending。
5. `modeling/history-storage-mapping.ts`：9 类 rowKind ↔ BIS 存储判别映射。
6. `modeling/feature-executor.ts`：参考执行器（insert/delete/reorder/rollback/suppress/
   preview/commit/ports/dirty），**文件头禁止生产依赖**。
7. `modeling/feature.ts`：`FeatureDefinition`/`FeatureInstance`/`FeatureOutputPort`/
   `OpDefinition`/provenance。
8. `modeling/gs-feature-spi.ts`：GSP-P0 21 类型 closed SPI（无 runtime）。
9. `modeling/params-envelope.ts`：`ParamsEnvelope` v2、canonical digest、写前校验。
10. `modeling/workspace.ts`：选择域 `TopologyRef`、`selectionRefToPersistentRef`。
11. `rpc/LubanFeatureRpcInterface.ts`：1.89.0，`getSketchDesign`/`applySketchEdit`/
    `applyFeatureOps`/`previewFeatureOp` 等。
12. `rpc/v2-fields.ts`：FeatureTreeEntry/Sketch/Body/FaceRefs v2 字段严格校验。
13. `generated/feature-manifest.json` + `scripts/feature-manifest`：21 类型 shadow manifest。

### 1.2 复用成熟度分级

| 级别 | 含义 | 代表 |
|---|---|---|
| **A 可直接复用** | 契约/严格解析/UI 壳/测试已存在，缺口主要是接线或启用 | `SketchDefinitionV2` + v2 RPC/gates；`PersistentRefV2`/`RegionRefV2`/`TopologyBinding`；`HistoryRow`/`OutputRef`；`FeatureOutputPort`/GSP-P0；`ParamsEnvelope`；矩阵/账本/清单工具 |
| **B 复用 + 扩展** | 语义可复用，但需 additive schema/RPC/投影或产品接线 | Region 生命周期、Naming 退役、history tree 投影、多输出 ports、manifest enforce、paramsVersion 全 21 类型 |
| **C 仅参考** | 已实现且测试充分，但文件头明确不是产品权威 | `feature-executor.ts`、`naming-service.ts`、FreeCAD/planegcs |
| **D 缺失/新做** | 公开仓无实现或只有 gated 入口 | 产品 ordered evaluator、multi-output、region lineage、solver conformance、Constraint manager、manifest-driven form |
| **E 阻塞** | 私有仓/内核/许可/范围门 | libslvs GPL artifact、ACIS 未授权能力、FeatureScript（P2/out-of-scope） |

### 1.3 关键判断

- **S1 的身份契约是五条流里最成熟的**：v2 sketch 读写、RegionRef/TopologyBinding、
  Naming 参考实现、v2 字段校验均已在 shared 落地；但“产品写路径唯一身份”、
  Region tombstone/split/merge、Naming 删除退役、迁移 fixture 仍未闭环。
- **S2 是最大缺口，也是关键路径**：公开仓只有参考契约/执行器；产品 `FeatureTreeEntry`
  仍是扁平 `orderKey`，无 `rowId/historyPosition/treeIndex/rowKind/ports`；多输出/
  split 双侧/mirror new-body 均未产品化。
- **S3 已有 solver-neutral 契约与默认 off 的 v2 路径，但无公开 conformance，
  无 solved+DOF0 真栈证据，无 drag/inference/accept-as-driven**；libslvs GPL 仍 blocked。
- **S4 的 shared 契约比 UI/求解广度更完整**：13 个实体 kind、16 个手动约束（含 dimension）、
  10 个尺寸子族已在 shared；但 5 个实体、4 个约束、4 个尺寸、诊断管理器和关系化编辑
  缺失或 gated。
- **S5 的 manifest 仍是 shadow**：21/21 类型、opDsl、GSP-P0 契约在；`frozen=0`、
  无运行时握手、无 1C 可执行登记、FeatureDialog 仍是手写 7,277 行。

---

## 2. S1 身份与引用

### 2.1 现有资产（跨 WP）

- 持久 ID/四态解析：`packages/shared/src/modeling/identity.ts:47-90`、`:1015-1035`；
  `identity-v2.ts:153-161`（`lbid_`）、`:684`（scope 兼容）、`:949`（`PersistentRefV2`）、
  `:1181`（`RegionRefV2`）、`:1217-1300`（`TopologyBinding`）、`:1531`（`resolveTopologyBinding`）。
- 草图 v2：`sketch-ir.ts:3598`（`SketchDefinitionV2`）、`:3947`（strict parser）、
  `:4591`（`planSketchV2Write`）、`:4340`（paramsVersion classifier）、`:4683`（v1/v2 dual-read）。
- Region/Output：`sketch-ir.ts:7376`（`SketchOutputRegion`）、`:7401`（`SketchOutput`）、
  `:7770`（ID-first `selectSketchOutputRegion`）、`:8503`（`matchSketchOutputRegionRef`）。
- Naming：`naming-service.ts:1388`（`NamingService`）、`:1460`（allocate）、`:1536`（resolve）、
  `:2187`（split）、`:2260`（merge）、`:3165`（resolveLegacy）、`:3205`（snapshot）；
  `NamingRecord`/lineage 在 `:596-677`。
- RPC：`rpc/LubanFeatureRpcInterface.ts:1837`（1.89.0）、`:1933`（`getSketchDesign`）、
  `:1942`（`applySketchEdit`）、`:1635`（idMap 三类身份）。
- Web：`internal/sketch-v2-editor.ts:103`（`VITE_SKETCH_V2_EDITOR`）、`:274`（batch builder）、
  `:543`（`commitSketchV2Edit`）；`internal/sketch-v2-readsurface.ts:71`（`VITE_SKETCH_V2_MODE`）、
  `:230`（legacy 写阻断）；`hooks/useSketchSystem.ts:356`（`getSketchDesign`）、`:485`
  （`applyV2Edit`）；`hooks/useFeatureSystem.ts:420`（`applySketchEdit` 通道）。
- 选择/拓扑：`modeling/workspace.ts:1611`（`TopologyRef`）、`:2319`
  （`selectionRefToPersistentRef`）；`packages/viewer/src/selection/modeling-selection-adapter.ts:529`
  （`mapResolvedSelectionToPersistentRef`）。

### 2.2 逐 WP 表

| WP | 现有文件/符号 | 已有测试 | 缺口 | 候选改动面（文件级） | 跨仓影响 | 验证前置 / 风险 |
|---|---|---|---|---|---|---|
| **S1-01** 草图实体/顶点/约束/尺寸持久 ID 产品接线 | `sketch-ir.ts:3598/3947`、`:1635` idMap；`identity-v2.ts:153`；RPC `:1933/:1942`；web `sketch-v2-editor.ts`、`useSketchSystem.ts:484` | shared `sketch-v2.test.ts` 70、`sketch-v2-rpc.test.ts` 25、`v2-fields.test.ts` 16；真栈 `sketch-v2-rpc.spec.ts` 1 场景（read/edit/negatives） | 默认 off；React 点击路径、编辑器工具到 v2 batch 的完整映射未接；无 `createSketchV2`；`applyFeatureOps` 组结果不回填 sketch；drag/preview 后置 | `shared`：如需 additive 字段则 `rpc/v2-fields.ts`/RPC；`web`：`sketch-v2-editor.ts`、`useSketchSystem.ts`、`useFeatureSystem.ts`；私有 backend：Naming/SketchDesign 写路径 | shared（可能 bump/freeze）、web、backend；editor/viewer/itwin/native 预期不改 | 隔离栈 `RPC_SKETCH_V2_MODE=enforce` + `NAMING_V2_ENABLED`；push+reopen；零写负例；W0 accepted。风险：客户端合成 ID、legacy 双写、契约 bump |
| **S1-02** RegionRef/signature/RegionId + tombstone/split/merge lineage | `sketch-ir.ts:7376/7401/7770/8503`；`identity-v2.ts:767`；Naming 通用 lineage `naming-service.ts:596-677`；私有 producer 输出 1.0.5（类别级） | `sketch-v2.test.ts:1226` RegionRef matcher；`sketch-ir.test.ts:1148` SketchOutput；隔离 output e2e（create/update/delete、同一 RegionId、delete 0 region） | 无 Region tombstone/split/merge 的持久 policy/schema；无 area flip/split/merge/冷开 0 silent retarget 真栈；outputRevision 存储/审计未闭环；Naming `sketchRegion` 删除退役未证 | `shared`：`sketch-ir.ts`/`identity-v2.ts` additive lineage 字段（需 schema ADR）；私有 backend：Region 生产者/Naming；web：region 选择/诊断；`viewer` 显示 | shared、web、backend；viewer 显示；editor/native 不改 | 面积翻转、split、merge、删除、冷开；W4 11 类风险矩阵；output e2e 扩展。风险：W4 签名碰撞（整圆+弦）、area/index 回退、kernel FaceId 冒充 region ID |
| **S1-03** TopologyRef body/face/edge/vertex/workspace/validity | `identity-v2.ts:723-793`、`:1217-1300`、`:1531`；`workspace.ts:1611/2319`；`v2-fields.ts:473`；web `rpc-v2-write-gate.ts:203/242/323/447`；RPC `resolveEdgeRef`/`resolveFaceRef` | `identity-v2.test.ts:1029` topology binding；`v2-fields.test.ts` 16；`rpc-v2-write.spec.ts` 4（含负例 + fillet seed→canonical binding）；shared RPC tests | 无产品统一的 `TopologyRef` 类型：body/face/edge/vertex 分散在 `PersistentRefV2`、`TopologyRef`（selection）、`TopologyBinding`；vertex 稳定策略未定；跨 body/workspace/validity 全组合未证 | `shared`：复用现有 ref/binding，必要时 additive；web：target refs；私有 backend：TopologyBinding 事务分配；viewer：选择投影 | shared、web、viewer、backend；editor/native 不改 | `rpc-v2-write` 真栈（edge/face seed、跨 scope、stale pin）；W0。风险：AIRR 使用不存在的 `TopologyRefV2` 名称、kernel ID 混用 |
| **S1-04** Naming 生命周期/retire/split/merge/幂等/审计 | `naming-service.ts:596-677`（record/lineage/import mapping）、`:1460-1677`、`:2187-2260`、`:3165`；shared 测试覆盖 tombstone/split/merge/remap/preflight/cold | `naming-service.test.ts` 18（allocation/resolve/delete/split/merge/signature/no-reuse/undo/scope/legacy/remap/preflight/cold） | 公开实现是**内存参考 runtime**，不是产品 BIS 持久化；AIRR 记录的“删除后仍 active”未关闭；产品退役/审计无真栈；undo 复活边界未证 | 私有 backend：NamingService/ledger/preflight；shared 可能无需改；web：失效态显示；文档 | shared（参考语义）、web、backend；native/editor 不改 | 删除退役、重复分配 0、审计可查、undo 恢复；真实 briefcase。风险：undo 复活、tombstone 状态机、X-34 high-water |
| **S1-05** 迁移/dual-read/旧 fixture/回滚 | `sketch-ir.ts:4340` classifier、`:4683` dual-read、`:846` migration 信息；`AG1-B0-SKETCH-SCHEMA-MIGRATION`；`EXCEPTIONS.md:41` X-30 recreate-only；web `sketch-v2-readsurface.ts:230` | `sketch-v2.test.ts:857/2493` legacySolvedSnapshot；`sketch-ir.test.ts:1387` legacy migration；无公开产品旧 fixture/迁移测试 | 旧局部 int/area index/裸 topology ID 的 fixture/迁移/回滚未在公开仓闭环；X-30 只 recreate-only；跨草图引用/1.0.4/1.0.5 旧库未证 | 私有 backend：migration/preflight；shared：已有分类器，不批量改写；web：只读/阻断；docs | shared、web、backend；native 不改 | 旧 fixture、unknown version 拒绝、回滚/报告；W0。风险：静默改写、schema downgrade、X-30 范围 |
| **S1-06** 产品启用/配对发布/UI 只读门 | `sketch-v2-readsurface.ts:71/230`；`sketch-v2-editor.ts:103`；`SketchV2DesignReadout.tsx`；backend `RPC_SKETCH_V2_MODE`/`NAMING_V2_ENABLED`（公开状态文档类别级） | `SketchV2DesignReadout.test.tsx` 4；`useSketchSystem.sketch-v2*.test`；隔离真栈 `sketch-v2-rpc.spec.ts` | 产品默认启用未做；CCB/release owner 门；React 全 UI 路径、冷开（MS 进程重启）、undo 未覆盖 | web flags/readout；发布脚本/环境；私有 backend 环境门；无需 schema | shared（若 bump）、web、backend；配对发布 | 隔离栈 + push + 冷开 + 零 legacy 回退；CCB。风险：unpaired release、默认 off 变默认 on、GPL 无关 |

### 2.3 S1 结论

- **A 级可直接复用**：`SketchDefinitionV2`/`SketchEditRequestV2`/idMap、`RegionRefV2`
  matcher、`PersistentRefV2`/`TopologyBinding`、Naming 参考语义、v2 字段校验。
- **B 级需扩展/接线**：S1-02 Region 生命周期、S1-04 产品 Naming 退役、S1-05 迁移。
- **E 级阻塞**：S1 不直接依赖内核/许可；但 product enablement 需私有 backend 与
  CCB/paired release，公共仓不能独立完成。
- **最大 S1 风险**：AIRR 的 `TopologyRefV2` 符号不存在（见 §9.5），实现时必须以
  `PersistentRefV2` + `TopologyBinding` 为准，避免造出第二套引用。

---

## 3. S2 Ports / history 执行器

### 3.1 现有资产（跨 WP）

- 契约：`history-contract.ts:137`（version）、`:152`（9 rowKind）、`:167`（5 态）、
  `:285`（`OutputRef`）、`:300-365`（input/output/suppression/rollback/fault/pending）、
  `:367`（`HistoryRow`）、`:2089/2100`（validator）。
- 存储映射：`history-storage-mapping.ts:44-60`（BIS 判别/锚点）、`:110`（9 类映射表）。
- 参考执行器：`feature-executor.ts:93`（唯一 evaluator id）、`:727`（`OrderedHistoryModel`）、
  `:867`（insert）、`:921`（delete）、`:979`（reorder）、`:1043`（rollback）、
  `:1078`（suppression）、`:1549`（`OrderedHistoryEvaluator`）、`:1605/1609`（preview/commit）。
- 类型化端口：`feature.ts:177`（`FeatureOutputPort`）、`:216`（`FeatureDefinition`）、
  `:246`（`FeatureInstance.historyPosition`）；`gs-feature-spi.ts:180`（output spec）、
  `:693`（21 类型 entry）。
- 产品读面：`rpc/LubanFeatureRpcInterface.ts:1307`（扁平 `FeatureTreeEntry`）、`:1870`
  （`getFeatureTree`）、`:1878`（`applyFeatureOps`）、`:1883`（`previewFeatureOp`）；
  `apps/web/.../hooks/useFeatureTree.ts:91`（按 `orderKey` 排序）、`tree/FeatureTree.tsx:1233`
  （rollback 装饰条）、`components/PartStudioSidebar.tsx:523`（suppression op）、
  `hooks/useFeatureSystem.ts:325/351`（`applyOps`）。

### 3.2 逐 WP 表

| WP | 现有文件/符号 | 已有测试 | 缺口 | 候选改动面（文件级） | 跨仓影响 | 验证前置 / 风险 |
|---|---|---|---|---|---|---|
| **S2-01** History row/tree schema | `history-contract.ts:367`；`history-storage-mapping.ts:110`；RPC `FeatureTreeEntry:1307`；web `useFeatureTree.ts:91` | `history-contract.test.ts` 50；`history-storage-mapping.test.ts` 10；`FeatureTree.test.tsx` 100；`tree-interactions.spec.ts` 1 | RPC 树 DTO 无 `rowId/historyPosition/treeIndex/rowKind/status/inputs/outputs/ports`；无 typed rows；旧 `orderKey` 唯一全序迁移未做；legacy `main` 未合成 | `shared`：RPC additive tree DTO（建议 1.90.0）+ 复用 history contract；私有 backend：树读投影/schema；web：`useFeatureTree`/`types.ts` | shared、web、backend；viewer 显示；editor/native 不改 | StandaloneDb/RPC/真栈；旧 orderKey fixture；200/1000。风险：第二棵树、rowId 当行号、RPC bump |
| **S2-02** Ports/多输出/输入绑定/port pin | `feature.ts:177/216`；`history-contract.ts:285/306/325`；`gs-feature-spi.ts:180`；legacy split/mirror dialogs/e2e | `feature.test.ts` 27；`gs-feature-spi.test.ts` 30；`history-contract.test.ts` 50；`live-split-part.spec.ts`、`live-body-mirror.spec.ts` 等单输出回归 | 无 feature-owned 多输出产品 schema；私有 evaluator 单输出/单 body 源；Split 单侧、Mirror 无 new-body、Pattern 并体；无 per-port cache/writeback | `shared`：additive ports/body identity；私有 backend：FeatureOutputCache/writeback、split/mirror 求值；web：树/body/parts | shared、web、backend；viewer 显示；editor/native 不改 | Split 双侧 + Mirror new-body 真栈；下游分别消费；W0-B。风险：bodyKey/ECInstanceId 混用、单生产者破坏 |
| **S2-03** 任意 insert/delete/reorder/rollback/Final/paused | `feature-executor.ts:867/921/979/1043`；`history-contract.ts:2137` reorder；RPC `reorderFeature`/`suppress`/`delete`；web 树 | `feature-executor.test.ts` 31（含 reorder/delete/rollback/suppression）；`FeatureTree.test.tsx`；无产品 rollback/Final e2e | 产品仍 append/tail-only/rollback 装饰；无 Final/paused/编辑回创建；无依赖守卫 UI；无中间编辑真栈 | 私有 backend：FeatureService/evaluator；web：树交互；shared：复用 validators | shared（可能无改动）、web、backend；editor 不改 | 中间 insert/delete/reorder/rollback 真栈；依赖守卫。风险：undo 与 cache、order 语义混用 |
| **S2-04** Suppression 级联/fault/last-healthy | `history-contract.ts:333-365`；`feature-executor.ts:1078`；web `FeatureNode.hasError/isSuppressed` | `feature-executor.test.ts` cascade/fault tests；`history-contract.test.ts`；无真栈 | 无级联抑制、持久 fault/pending、last-healthy 不可消费的产品实现；树只显示 status ≠0/斜体 | shared 投影；私有 backend evaluator；web 树；viewer 状态 | shared、web、backend；viewer 显示 | 级联/恢复/下游重算；fault 持久；零写。风险：stale 输出被消费 |
| **S2-05** Preview/commit 同一 plan/digest；零副作用 | `feature-executor.ts:1605/1609`、`:1952` planDigest；RPC `PreviewResult:1395`；web `useFeatureSystem.ts:356` | `feature-executor.test.ts:923/956`（同 digest、stale reject）；既有 feature preview e2e（loft/sweep 等） | RPC `PreviewResult` 无 planDigest/receipt/warnings；BIS 零写缺少统一 oracle；D20 冷 preview 仅私有状态；无全路径零副作用证明 | shared：additive preview 字段；私有 backend：validate/plan；web：对话框；preview 渲染 | shared、web、backend；viewer 预览；editor 不改 | before/after ECSql 零写；commit 同 digest；冷缓存 fail-closed。风险：preview/commit 分叉、缓存陈旧 |
| **S2-06** 操作组/undo/opId/idempotency/receipt | RPC `applyFeatureOps:1878` + `FeatureOpGroupResult:1368`；web `applyOps:325/351`；C7 文档 `AIRR-2026-12-C3-C7...:77-95`；私有 CommandJournal（类别级） | `useFeatureSystem.test.ts:216` group 转发；`n3b-zero-write.spec.ts` 提及方法；C7 真栈证据在文档，公开仓无 C7 spec | 产品命令/草图/direct edit 未统一接组；DTO 无 opId/baseRevision/idempotency/receipt；push 边界与 native undo 关系未闭环 | shared：additive group DTO；私有 backend：applyOpGroup/CommandJournal；web：命令入口；editor：标准通道 | shared、web、backend、editor（标准工具）；itwinjs-core 复用；native 不改 | 一组=一次 undo；重试不重复；push 边界；UD-01..10。风险：第二 undo 权威、X-15 push |
| **S2-07** Pattern/mirror 源边/结构键；隐藏 cache 读清除 | 参考 executor 源边/`dirtyClosure`；legacy pattern/mirror 实现；`feature-executor.test.ts:604` | 参考测试；无产品测试 | 产品 pattern/mirror 仍读源缓存；无显式 source edge/structural key/scope；跨 scope 未 fail-closed | shared：ports/structural keys；私有 backend：源边；web：树/对话框 | shared、web、backend | 源变更 dirty 正确；跨 scope fail-closed；真栈。风险：隐式 cache、结构键漂移 |
| **S2-08** 多 body/merge scope/consumed | `history-contract.ts:285`；`booleanBodies` 多 target；web body 列表 | 既有 boolean e2e；`feature-executor.test.ts` ports | 无 merge scope/consumed 类型的产品语义；多 body 端口未统一；body identity 未全接线 | shared：body/port 投影；私有 backend：多 body evaluator；web：body/parts | shared、web、backend；viewer 显示 | 多目标/多输出真实消费；单生产者；真栈。风险：body identity/consumed 时序 |

### 3.3 S2 结论

- **A 级可直接复用**：`HistoryRow`/`OutputRef`/5 态/validator、`FeatureOutputPort`/
  `FeatureDefinition`、`FeatureOpGroupResult` 的组转发语义、参考执行器的测试模型。
- **B 级需扩展**：树 DTO 投影、old `orderKey` 映射、legacy `main`、preview digest/
  receipt、group opId/idempotency。
- **D 级新做**：产品 ordered evaluator、per-port cache/writeback、Split 双侧、Mirror
  new-body、suppression cascade/fault、Final/rollback cursor。
- **C 级仅参考**：`feature-executor.ts`、`naming-service.ts`；不能把它们的测试通过
  当成产品完成。
- **最大 S2 风险**：`FeatureTreeEntry` 已成 UI/Agent/选择的事实入口；若 additive
  投影与旧 `orderKey`/`id` 混用，会制造第二棵树或静默错序。

---

## 4. S3 Solver worker

### 4.1 现有资产（跨 WP）

- 契约：`sketch-ir.ts:7853`（`SolverNeutralSketchIR`）、`:6759`（`SketchSolveResult`）、
  `:6708-6715`（`solved/underConstrained/overConstrained/failed`）、`:7333`
  （`isSketchSolveResultConsumable`）、`:1142-1143`（`acceptedAsDriven`）、
  `:1126-1131`（inference provenance）；`SketchOutput` 在 `:7401`。
- Web 交互：`internal/sketch-drag.ts:1-20/192`（拖拽本地预览、释放一次提交）、
  `tools/sketch/sketch-auto-weld.ts:27`（`AUTO_WELD_TOL=1.0`）、`hooks/useSketchCurveDecorations.ts:26-29`
  （DOF 颜色）、`components/SketchStatusReadout.tsx`（长度/坐标读数）。
- 私有 worker（类别级）：公开 `AG1-SKETCH-SOLVER-STATUS-2026-12-08.md` 记录 worker host/
  native slvs、pool=1、有界队列、单 in-flight、cancel/deadline、失败零写；公共真栈
  `sketch-v2-rpc` 观察到 `SolverWorkerMain` 子进程。
- 许可：`docs/architecture/EXCEPTIONS.md:17` X-08（libslvs GPL-3.0-only，纯 SaaS）；
  `scripts/check-solver-profile.mjs:1-20` 仅校验部署 profile `single-user|local-lan`。

### 4.2 逐 WP 表

| WP | 现有文件/符号 | 已有测试 | 缺口 | 候选改动面（文件级） | 跨仓影响 | 验证前置 / 风险 |
|---|---|---|---|---|---|---|
| **S3-01** Worker 产品化（envelope/base pins/事务边界/pool/deadline/cancel） | shared IR/result；私有 worker（类别级）；web v2 editor 走 `applySketchEdit`；`sketch-v2-rpc.spec.ts` 观察到 worker 子进程 | shared parser/result tests；公开 e2e 仅 under-constrained（outputEligible=false）；无公开 worker 单测 | 产品默认 off；soft deadline/pool ownership 未决；无 DOF0 真栈；取消/重启/崩溃零写未在公开仓证明 | `shared`：复用；私有 backend：worker；web：v2 门；发布/artifact | shared（通常不改）、web、backend；editor/native 不改 | `SKETCH_V2_SOLVER_MODE=worker`；隔离栈；kill/restart/cancel；失败零写。风险：GPL artifact、事件循环阻塞 |
| **S3-02** Conformance（13/21 实体、15 约束、10 尺寸行（9 类 + SK-D10）、黄金向量、双跑） | `SolverNeutralSketchIR` strict parser；`SketchSolveResult` solvedHash/validity；shared tests | `sketch-ir.test.ts`/`sketch-v2.test.ts` parser/result 测试；无公开 conformance/黄金向量；私有状态只记录 fixed/horizontal/distance line smoke | 无代表子集“solved+DOF0”公开证据；无 13/21+15+9 黄金向量；无双跑/跨版本；fitSpline/conic/部分尺寸 unsupported | 私有 backend：conformance；shared：测试向量/工具（如适用）；docs | shared（测试/eval）、backend；native 不改 | 代表子集真栈 solved+DOF0；solvedHash 复算；W0-A。风险：无 oracle、映射不完整、planegcs 仅算法参考 |
| **S3-03** 诊断（DOF/冲突/冗余/部分/畸形 + messages/UI） | `SketchSolveResult` 的 `dof/conflictRank/redundantConstraintIds/acceptedAsDrivenIds`；web DOF 颜色；`SketchStatusReadout` | shared result tests；web `sketch-constraint-glyphs.test.ts` 8、`sketch-drag` 8；无 Constraint manager/诊断 e2e | 无 Constraint manager/Profile inspector/DOF 面板；冲突/冗余只有 status/颜色；无 UI 消息与定位 | web：诊断组件/树/面板；viewer：装饰；shared：如需 additive messages；私有 backend：诊断算法 | shared、web、viewer、backend | 诊断 e2e；与求解结果一致；Onshape live。风险：启发式当最小冲突集 |
| **S3-04** 交互（drag frames/inference/auto constraints/accept-as-driven） | legacy `internal/sketch-drag.ts`、`sketch-auto-weld.ts`、constraint glyphs、dimension inference；shared `draggedSet`/`acceptedAsDriven` 字段 | web `sketch-drag.test.ts` 8、`SketchAutoWeld.test.ts` 13；e2e `sketch-entity-drag.spec.ts` 1 等 | v2 drag frame、Onshape inference、auto constraints、accept-as-driven 未实现；X-05 草图 op 非可逆仍 open；legacy 拖拽仅本地预览 | web：tools/hooks/panels；shared：IR 已有字段；私有 backend：solver/临时约束 | web、shared（如需）、backend；viewer 显示 | Onshape live；X-05/FeatureOp envelope；真栈 drag/accept。风险：FreeCAD 行为误当规范、undo 不完整 |
| **S3-05** 许可/artifact（GPL plugin、纯 SaaS、SBOM、on-prem 排除） | `EXCEPTIONS.md:17` X-08；`check-solver-profile.mjs`；公开状态文档 | 无 artifact/SBOM 测试；仅部署 profile 校验 | Legal/SBOM/artifact provenance 未闭合；on-prem/客户端红线；无 release artifact | release/legal/artifact 文档与脚本；不改 shared/web | 发布/合规；backend artifact | Legal/SBOM/artifact 可查；无 GPL 进客户端。风险：stop-ship、许可误判 |
| **S3-06** 性能/配额（大草图 p50/p95、超时/内存/迭代上限） | `scripts/bench` 冷开 runner；web `perf.spec.ts`/`multibody-perf.spec.ts`（视口/多体，不是 solver）；无 solver 基线 | web perf e2e（需真栈）；无 solver perf | PB-SK-01..05 数值/机器/fixture/seed 未批；列队/内存/迭代取消未测 | `scripts/bench`/新 bench；私有 backend worker；web no | 工具/backend；shared 不改 | Owner 批准预算；E6；超限 fail-closed。风险：无基线、数值未批 |

### 4.3 S3 结论

- **A 级可直接复用**：solver-neutral IR/result 严格契约、四态/DOF/solvedHash/validity、
  失败零写语义、web 的 legacy 拖拽/焊接/颜色显示。
- **B 级需扩展**：诊断字段的消息/UI、per-request tolerance、soft deadline、pool 归属。
- **D 级新做**：v2 drag/inference/accept-as-driven、Constraint manager/Profile inspector、
  conformance 黄金向量、性能基线。
- **E 级阻塞**：libslvs GPL artifact/on-prem；未授权内核能力；X-05 未关闭前 drag 不能产品化。
- **最大 S3 风险**：公开仓没有 solved+DOF0 的 conformance；若没有私有对拍，任何
  “草图求解完成”都是过度声明。

---

## 5. S4 草图域

### 5.1 现有资产（跨子域）

- 共享域：`sketch-ir.ts:333`（13 entity kinds）、`:872`（16 manual constraint rows，含
  `dimension`）、`:959`（10 dimension subfamilies）、`:830`（`SketchExternalRef`）、
  `:793`（derivation）、`:802-810`（resolution states）、`:1083`（externalRefId）。
- Web 工具：`SketchCreateTool.ts:91`（line/rectangle/circle/arc/spline/bezier/polygon）、
  `SketchPointTool.ts`、`SketchSlotTool.ts`；约束 `SketchAddConstraintTool.ts:223-303`
  （11 个手动约束 toolId：coincident/horizontal/vertical/parallel/perpendicular/equal/
  midpoint/tangent/concentric/symmetric/fixed）+ `SketchPierceTool`；尺寸
  `SketchAddDimensionTool.ts:248-264`（distance/radius/length）；编辑 `SketchTrimTool`、
  `SketchExtendTool`、`SketchSplitTool`、
  `SketchOffsetTool`、`SketchFilletTool`、`SketchChamferTool`、`SketchMirrorTool`、
  `internal/sketch-pattern.ts`/`sketch-pattern-session.ts`、`SketchTransform` 入口。
- 能力门：`internal/capabilities.ts:71-95` 明确 `gated`：text/conic/ellipse/elliptical arc/
  spline control point/intersection/image/normal/curvature/flow。
- 输出/Region：`SketchOutput`/`matchSketchOutputRegionRef`；私有 producer 1.0.5（类别级）；
  隔离 output e2e 证据。
- 迁移：`classifySketchParamsVersion:4340`、`readSketchParams:4683`、
  `legacySolvedSnapshot` 定义。

### 5.2 子域表

| 子域 | 现有文件/符号 | 已有测试 | 缺口 | 候选改动面（文件级） | 跨仓/验证 | 风险 |
|---|---|---|---|---|---|---|
| **S4-ENTITIES** 21 创建实体 | shared `SketchDefinitionV2` 13 kinds；web 16 个创建入口 + gated 入口；`SketchCreateTool.ts:91`；`capabilities.ts:71-95` | `sketch-ir.test.ts:270` 13 kinds；`SketchCreateTool.test.ts`；e2e `sketch-create-parity`、`sketch-slot`、`sketch-tangent-arc` 等 | 矩阵 21 行中 C08 ellipse、C09 elliptical arc、C13 conic、C18 spline control point、C20 text 为 `M`；image 不在 21 工具；shared 有 ellipse/text kind 但 UI/求解/轮廓未接 | shared：conic/slot schema（ADR Draft）；web：创建工具/对话框；私有 backend：求解/提取；viewer：曲线显示 | shared/web/backend；W0-A 70 行 accepted；几何 oracle | Conic/Slot/Text 需新 schema/ADR；字体 provider 未定；椭圆求解映射 |
| **S4-CONSTRAINTS** 15 手动 + 自动推断/交点 | shared `MANUAL_CONSTRAINT_KINDS` 16（含 dimension）、catalog；web 11 个手动约束 toolId + `SketchPierceTool` + 3 个尺寸 toolId；`sketch-auto-weld.ts:27` | `sketch-ir.test.ts:367` catalog；`SketchAddConstraintTool.test.ts`；e2e `sketch-concentric`、`sketch-constraint-glyphs`、`sketch-pierce` | K10 normal、K14 curvature、K15 flow 为 `M/gated`；K17 intersection 为 `M`；K16 auto inference 仅 1.0mm endpoint weld；无 accept-as-driven；quadrant/use 未接 | shared：新 kind（Intersection/Quadrant ADR Draft）；web：工具/推断；私有 backend：求解映射；viewer：glyph | shared/web/backend；W0-A live；真栈 | G2/G3 能力门；Intersection/Quadrant 新 kind；推断 provenance |
| **S4-DIMENSIONS** 9/10 尺寸族 | shared `DIMENSION_SUBFAMILIES` 10；web `SketchAddDimensionTool` distance/radius/length；driven 切换 `sketch-dimension-logic.ts:169`；表达式 | `sketch-ir.test.ts:966`；`sketch-dimension-tool.test.ts`；e2e `sketch-angle-dimension`、`sketch-driven-dimension`、`sketch-dimension-edit` | D05 arc length、D06 spline point spacing、D07 sketch-to-plane、D08 centerline 为 `M`；D10 driven/driving/tolerance/units/negative 只部分；无 9 族完整 UI | shared：子族已有，扩展 UI/求解；web：尺寸工具/编辑器；私有 backend：求解映射 | shared/web/backend；W0-A；live | 表达式/单位/负值/公差；sketch-to-plane 依赖外部引用 |
| **S4-EDIT** 10 编辑工具 | trim/extend/split/offset/fillet/chamfer/mirror/pattern/transform/use；`sketch-mirror-logic.ts`、`sketch-pattern.ts`、`sketch-pattern-session.ts` | 对应 web tests；e2e `sketch-trim`、`sketch-extend`、`sketch-fillet`、`sketch-mirror-tool`、`sketch-pattern` 等 | 阵列/镜像/变换是独立几何副本（`SketchMirrorTool` 使用 `applyUpdate` 整体覆写，pattern 是 canvas gizmo），不是 relation-owned；关系 schema 未冻 | shared：relation schema（ADR Draft）；web：编辑工具/关系；私有 backend：regeneration；viewer：预览 | shared/web/backend；W0-A | 旧副本只读不自动转换；稳定实例 ID；skip；undo |
| **S4-DIAGNOSTICS** 诊断/生命周期 | shared `SketchSolveResult`/diagnostics；web status 颜色/`SketchStatusReadout`/glyph；`SketchStatusReadoutLive` | `sketch-status.test.ts` 9；`sketch-constraint-glyphs.test.ts` 8；无 manager/inspector e2e | G02 Constraint manager、G03 Profile inspector、G07 accept-as-driven 为 `M`；G01/G04/G05/G06/G08 为 `P`；无三面板/冲突定位/修复 | web：面板/树；viewer：高亮；shared：诊断消息 additive；私有 backend：诊断算法 | shared/web/viewer/backend；live + 真栈 | 启发式冲突集；诊断与求解一致性 |
| **S4-EXTERNAL** 外部引用/投影 | shared `SketchExternalRef`/14 码/derivation/state；web `sketch-use.ts`、`SketchUseOverlay`、`SketchPierceTool`；RPC `projection-*` 码 `:1498-1504` | `sketch-use.test.ts`、`sketch-pierce-logic.test.ts`；e2e `sketch-use`、`sketch-use-face`、`sketch-projection`、`sketch-projection-body`、`sketch-pierce` | 同文档 use/pierce 已有；Intersection 为 blocked-kernel/待 ADR；linked/version 引用后续；spline/ellipse pierce fail-closed | shared：externalRefs 扩展；web：Use/Project/Pierce；私有 backend：投影 | shared/web/backend；live；真栈 | 14 码/缺失/翻转/stale；Intersection 无精确面×平面 API |
| **S4-OUTPUT** 输出/Region | shared `SketchOutput`/`matchSketchOutputRegionRef`/`consumeSketchOutput`；私有 producer 1.0.5（类别级）；e2e output | `sketch-ir.test.ts:1148`；`sketch-v2.test.ts:1226`；output e2e（2 passed） | web 无 `SketchOutput` 下游消费 UI；Region split/merge/tombstone 未做；outputRevision 存储；fitSpline/conic 提取未支持 | shared：region lineage；web：region 选择/消费；私有 backend：producer/extractor | shared/web/backend；真栈 + 几何 oracle | 面积/孔洞/嵌套；签名碰撞；output 只是 cache |
| **S4-MIGRATION** v1→v2 | shared classifier/dual-read/`legacySolvedSnapshot`；`AG1-B0-SKETCH-SCHEMA-MIGRATION`；X-30 recreate-only | `sketch-v2.test.ts:857/2493`、`sketch-ir.test.ts:1387`；无旧 fixture 产品测试 | 分类器/旧 fixture/报告/回滚未完成；v1 只读、v2 写者门；跨草图/旧 1.0.4/1.0.5 | shared：已有分类；私有 backend：migration；web：只读门；docs | shared/web/backend；旧 fixture | 不批量改写；unknown version 拒绝；X-30 |

### 5.3 S4 结论

- **A/B 级复用**：13 个 shared entity kinds、16 个 constraint rows、10 个 dimension
  subfamilies、externalRefs 14 码、`SketchOutput`/Region matcher、v1/v2 dual-read；
  web 16 个创建入口、12 个约束工具、10 个编辑入口、既有 e2e。
- **D 级新做**：5 个实体（ellipse/elliptical arc/conic/control point/text）、4 个约束
  （normal/curvature/flow/intersection）、4 个尺寸（arc length/spline point/sketch-to-plane/
  centerline）、Constraint manager/Profile inspector/accept-as-driven、关系化阵列/镜像/变换。
- **E 级阻塞**：text glyph provider、conic/slot schema、Intersection（kernel）、
  linked/version 外部引用；这些均有 Draft ADR/AIRR 但未批准。
- **最大 S4 风险**：shared 契约比 UI/求解“看起来更全”；若把 13 kinds 当 21 tools、
  把 16 constraint rows 当 15 手动约束完成，会误判能力状态。

---

## 6. S5 特征平台

### 6.1 现有资产（跨 WP）

- 类型/Op：`rpc/LubanFeatureRpcInterface.ts:309`（21 `LubanFeatureType`）、
  `opDsl.ts:62-69`（21/21）、`:59-60` 编译期穷举说明。
- Definition/ports：`feature.ts:177/216`、`:237`（`FeatureInstance`）、`:289`（`OpDefinition`）、
  `:314`（`OpReceipt`）、`:326`（`OpProvenance`）。
- GSP-P0：`gs-feature-spi.ts:72-78`（版本）、`:529-553`（21 类型闭集）、`:585`（57 个
  不支持 interface）、`:693`（21 entries）、`:1300`（materialized params parser）。
- Manifest：`generated/feature-manifest.json:7`（hash `0d8648…`）、`:10`（21 entries）、
  `:11`（frozen 0）、`:17`（schemaVersion 0）、`:20`（interfaceVersion 1.89.0）、
  `:5124-5125`（sketchManifest not-frozen）；生成器 `scripts/generate-feature-manifest.mjs:12-16`
  明确 shadow-only；`scripts/feature-manifest/feature-manifest.test.mjs` 40 测试。
- Params：`params-envelope.ts:88`（v2）、`:391`（build）、`:498`（write validation）、
  `:525`（projectable op kinds）；RPC 1.88 additive `FeatureTreeEntry.paramsVersion/paramsDigest`。
- Web：`dialogs/FeatureDialog.tsx` 7,277 行手写；`getFeatureFormModel` 仅 RPC 声明
  `:1919`，公开 web 无调用点；`FeatureTreeEntry` 无 ports。
- 登记：`docs/parity/part-studio-interface-registry.json` 126 interfaces；
  `capability-ledger.json` 126 rows；`feature-depth-matrix.md` 只 20 类型。

### 6.2 逐 WP 表

| WP | 现有文件/符号 | 已有测试 | 缺口 | 候选改动面（文件级） | 跨仓影响 | 验证前置 / 风险 |
|---|---|---|---|---|---|---|
| **S5-01** Manifest 21+sketch+1C 登记 | generated manifest 21 entries/0 frozen；`scripts/generate-feature-manifest.mjs`；`gs-feature-spi.ts`；registry 126 | `feature-manifest.test.mjs` 40；`gs-feature-spi.test.ts` 30 | 无运行时 handshake/enforce；manifest 未被 shared/web runtime import；1C 未进可执行 manifest；`sketchManifest` not-frozen | `shared`：manifest DTO/运行时读取（ADR）；scripts：生成/校验；docs parity | shared/web/backend；CI（当前未接） | `generate-feature-manifest --check`；golden vectors；1C 账本同步。风险：shadow 当 enforce、hash/registry 漂移 |
| **S5-02** paramsVersion/envelope 全 21 类型 | `params-envelope.ts`；RPC `FeatureTreeEntry.paramsVersion/paramsDigest:1595`；web `params-write-declaration.ts` | `params-envelope.test.ts` 23；`rpc-v2-write.spec.ts` 4（v2 extrude envelope + reopen） | feature params v1 仍是主链；全 21 类型 strict schema/旧 fixture/迁移/回滚未做；v2 默认 off | shared：schema/validator；私有 backend：params 迁移；web：写声明/表单 | shared/web/backend | `rpc-v2-write` 真栈；旧 fixture；unknown version。风险：v1/v2 双读歧义、digest/表达式 |
| **S5-03** FeatureDefinition/OpDefinition 21/21 + ports | `feature.ts:216/289`；GSP-P0 `gs-feature-spi.ts:693`；`feature.test.ts` 27 | `feature.test.ts` 27；`gs-feature-spi.test.ts` 30；`history-contract.test.ts` 50 | legacy 单输出合成 `main` 未在产品读面执行；ports 未进 `FeatureTreeEntry`；structural keys/inputs 未全 21 类型产品化 | shared：additive;私有 backend：registry/FeatureService；web：树/表单 | shared/web/backend | 契约/真栈；legacy main；21/21。风险：手写 registry 与 manifest 漂移 |
| **S5-04** RPC additive paramsVersion/paramsDigest/ports | RPC 1.88/1.89 additive 字段；`v2-fields.ts`；`FeatureOpGroupResult`；web gates | `LubanFeatureRpcInterface.test.ts` 129；`v2-fields.test.ts` 16；`rpc-v2-write.spec.ts`；`sketch-v2-rpc.spec.ts` | ports/history DTO 未 additive 到 1.90；旧客户端/旧文档兼容矩阵未全；配对发布未做 | shared：RPC bump 1.90（CCB）；web；backend；freeze/bundle | shared/web/backend；接口矩阵 | 契约冻结/bundle/配对；旧客户端。风险：版本握手、freeze 破坏 |
| **S5-05** 1C 登记（曲面/曲线/钣金/框架/MBD/配置/派生/复合） | registry 126（含 4 X）；GSP unsupported 57；capability ledger 126；feature-depth-matrix 20 | `verify-capability-ledger.mjs`；`validate-registry.mjs`；manifest tests | 1C 未登记为可执行 FeatureType；gated/excluded/ADR 状态未与 manifest 统一；无实现 | docs parity/manifest overlay；shared 类型登记；私有 backend registry | docs/shared/backend | ledger/registry/manifest 三方一致；无孤儿类型。风险：假 full/静默缺失 |
| **S5-06** manifest/ledger/UI form/registry 交叉一致 | manifest shadow；capability ledger；registry；`FeatureDialog` 手写 | `feature-manifest.test.mjs`；`verify-capability-ledger.mjs`；`validate-registry.mjs`；web `capability-ledger.test.ts` | 交叉校验未进 CI；`FeatureDialog` 无 manifest consumption；`getFeatureFormModel` 无调用点；无孤儿/假 full 自动门 | scripts/CI；web `FeatureDialog`；shared form model | shared/web/backend/CI | 三角一致；manifest-driven 表单；1:1 live。风险：手写漂移、无 CI 门 |
| **S5-07** W0-B 特征证据 | `ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST` 53 行；矩阵 F 行 | 53 行全 not-collected；`accepted=0` | 无 W0-B accepted；F 行 P/M/B/X 未闭合；live 证据未采 | docs/parity；无产品代码 | 证据/治理 | W0-B accepted；E3/E4。风险：用 FreeCAD/旧 Help 冒充 live |
| **S5-08** 表单/对话框 manifest-driven | `FeatureDialog.tsx` 7,277 行；manifest shadow；`getFeatureFormModel` 无调用 | `FeatureDialog.test.tsx`（大量手写表单测试）；无 manifest-driven e2e | 手写字段/默认/禁用与 manifest 无单一来源；1:1 字段/分支未闭合 | web：表单/对话框；shared：form model/ports；scripts manifest | web/shared/backend | manifest golden + live；E3/E6。风险：字段顺序/默认/禁用与 Onshape 偏离 |

### 6.3 S5 结论

- **A 级可直接复用**：21 `LubanFeatureType`/opDsl、`FeatureDefinition`/`OpDefinition`/
  `FeatureOutputPort`、GSP-P0 21 类型 closed SPI、`ParamsEnvelope`、manifest shadow 与
  golden vectors、capability ledger/registry 工具。
- **B 级需扩展**：manifest enforce/handshake、全 21 类型 paramsVersion、tree/ports RPC
  additive、1C 登记、manifest-driven form。
- **D 级新做**：真正的单一 manifest 运行时、1C 可执行登记、跨 manifest/ledger/UI 的 CI 门。
- **E 级阻塞/范围外**：1C 几何实现、FeatureScript（F-17，P2/out-of-scope）、Thicken/
  Delete Face 等 blocked-license/kernel。
- **最大 S5 风险**：shadow manifest 的 21/0 frozen 容易被误读为“已实施 21 类型”；
  `FeatureDialog` 7,277 行手写表单与 manifest 并行，存在字段/默认值漂移。

---

## 7. 矩阵行 → 现有实现映射（按家族）

> 行状态与计数以 `docs/parity/phase1-parity-matrix.json` 为准；状态码定义见
> `PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md:94-108`。以下只覆盖关键行/家族，
> 不是 145 行逐行核对。

### 7.1 总量与状态码

| 家族 | 行数 | `U` | `M` | `P` | `C` | `S` | `B` | `X` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SK（草图） | 70 | 45 | 17 | 7 | 0 | 1 | 0 | 0 |
| F（特征） | 53 | 0 | 27 | 22 | 0 | 0 | 2 | 2 |
| FT（特征树） | 12 | 0 | 5 | 5 | 2 | 0 | 0 | 0 |
| UI（框架） | 10 | 2 | 2 | 5 | 0 | 1 | 0 | 0 |

> 注意：`U` 只表示入口可用，不等于 `F`（七维 full）；`S` 只表示默认 off 的隔离
> 真栈切片。

### 7.2 SK 家族

| 行组 | 现状/关键行 | 现有实现 | 缺口/结论 |
|---|---|---|---|
| SK-C 21 创建 | C01–C07、C10–C12、C14–C17、C19、C21 为 `U`；C08/C09/C13/C18/C20 为 `M` | shared 13 kinds；web `SketchCreateTool`/`SketchPointTool`/`SketchSlotTool`；gated 入口 `capabilities.ts:71-95` | 5 个实体缺失/仅 gated；shared 有 ellipse/text kind 但未接 UI/求解/轮廓 |
| SK-E 10 编辑 | E01–E10 `U` | trim/extend/split/offset/fillet/chamfer/mirror/pattern/transform/use 入口；`sketch-mirror-logic.ts`、`sketch-pattern.ts` | 入口可用但阵列/镜像/变换是副本，不是 relation；与 S4-EDIT/S2 ports 冲突 |
| SK-K 18 约束 | K01–K09、K11–K13 `U`；K10/K14/K15/K17/K18 `M`；K16 `P` | shared 16 manual rows；web 12 toolId；pierce/symmetric/fix；auto-weld 1.0mm | normal/curvature/flow/intersection/quadrant 缺；推断仅 endpoint weld；accept-as-driven 无 |
| SK-D 10 尺寸 | D01–D04、D09 `U`；D05–D08 `M`；D10 `P` | shared 10 subfamilies；web distance/radius/length + driven toggle | arc length/spline point/sketch-to-plane/centerline 缺；单位/公差/负值不全 |
| SK-G 11 诊断/输出 | G10 `U`；G11 `S`；G01/G04/G05/G06/G08 `P`；G02/G03/G07 `M`；G09 `U` | shared result/diagnostics；web status/颜色/外部引用；v2 sketch 真栈 | Constraint manager/Profile inspector/accept-as-driven 缺；v2 默认 off |

### 7.3 F 家族

| 行组 | 现状 | 现有实现 | 缺口/结论 |
|---|---|---|---|
| F-1/F-13/F-14/F-15 平台/语义 | `P` | 21 types/opDsl；GSP-P0 契约；manifest shadow；`FeatureTreeEntry` 扁平；`applyFeatureOps` | 无 ports/多输出/typed history；manifest 未 enforce；F-14-01 无产品多输出 |
| F-2 基础造体 | F-2-01..04 `P`；F-2-05 `B`；F-2-06 `M` | Extrude/Revolve/Sweep/Loft 既有实现；Thicken blocked-license；Enclose 待内核/许可 | 终止条件/多区域/薄壁等分支不全；W0-B 0 accepted |
| F-3 Blend/Draft | F-3-01/03/04 `P`；F-3-02/05 `M` | Fillet/Chamfer/Draft 既有；Face Blend/Body Draft 未实现 | 内核/许可 ADR；变半径/face blend/body draft 缺 |
| F-4 壁/孔/螺纹 | F-4-01 `M`、F-4-02/03 `P`、F-4-04 `M`（P1B） | Shell/Hole 既有；Rib/External Thread 未实现 | 钻表/标准孔径/螺纹数据/内核未闭合 |
| F-5 Pattern/Mirror/Boolean/Split/Transform | F-5-01/02/04/05/06/07 `P`；F-5-03 `M` | 既有 pattern/mirror/boolean/split/transform；单侧/并体 | Split 双侧、Mirror new-body、Curve Pattern、keep tools 缺；消费 S2-02 |
| F-6/F-10/F-11/F-12/F-16 P1B | 多数 `M`/`P1B` | 只有规划/部分 UI gated | 曲面/曲线、钣金/框架、MBD/材料/表格、Configurations 不在 P1-A 实现 |
| F-7 直接编辑 | F-7-02 `B`；F-7-03 `P`；F-7-01/04/05 `M` | Delete Face blocked-kernel；Move Face 部分 | Delete Part/Replace/Modify Fillet 缺；消费 S1 拓扑引用 |
| F-8 构造/参考 | F-8-01 `P`；F-8-02/03 `M` | CPlane 部分；Helix/Mate Connector 缺 | 8 平面类型/Helix/MC 未实现 |
| F-9 参数化复用 | F-9-02 `P`；F-9-01/03/04/05 P1B `M`；F-9-06 P2 `X` | Variable 部分；Derived/Query/Composite/Tag 未实现 | FeatureScript 明确 out-of-scope |

### 7.4 FT 家族

| 行 | 现状 | 现有实现 | 缺口/结论 |
|---|---|---|---|
| FT-01 持久有序树 + typed rows | `P` | `FeatureTreeEntry` 扁平；web `useFeatureTree` | 无 `rowId/historyPosition/treeIndex/rowKind/ports`；S2-01 核心 |
| FT-02 任意位置 insert | `M` | 产品 append | 无产品 insert；S2-03 |
| FT-03 任意中间 delete | `M` | tail-only | 无消费级联/依赖守卫；S2-03/04 |
| FT-04 任意 reorder | `C` | RPC 有 reorder；UI 无；纯链被拒 | 无 UI/依赖守卫；S2-03 |
| FT-05 Rollback cursor/Final | `M` | 树内装饰条 `FeatureTree.tsx:1233` | 无 cursor/Final；S2-03 |
| FT-06 Suppression | `P` | boolean suppression；web 斜体 | 无级联/fault/last-healthy；S2-04 |
| FT-07 查看依赖 | `M` | 菜单禁用/gated | 无依赖边 UI；S2-01/07 |
| FT-08 诊断/warning/fault | `P` | status 红显/error | 无 fault/pending/诊断树；S2-04 |
| FT-09 Variables 行 | `P` | 独立变量表/`VariablesDialog` | 非 history row；S2-01/S5 |
| FT-10 Configurations | `M` | 无 | S6/后续 |
| FT-11 一组=一次 undo | `P` | C7 RPC/`applyOps`；产品未接 | 无 opId/idempotency/receipt；S2-06 |
| FT-12 ports/多输出消费 | `C` | 参考模型 `history-contract` | 无产品 ports；S2-02/07/08 |

### 7.5 UI 家族

| 行 | 现状 | 现有实现 | 缺口 |
|---|---|---|---|
| UI-01 Ribbon/能力门禁 | `U` | `ribbon/ribbon-registry.ts`、`internal/capabilities.ts` | 能力账本与 ribbon 交叉一致性有测试，但非全量 |
| UI-02 特征对话框全选项/默认 | `P` | `FeatureDialog.tsx` 7,277 行手写 | 无 manifest-driven；字段/默认/禁用未全 1:1 |
| UI-03 草图工具条/约束/尺寸 | `U` | sketch ribbon 16 入口/12 约束/尺寸 | 缺 gated 全家族/关系化编辑 |
| UI-04 草图诊断三面板 | `M` | 无 manager/inspector | S3-03/S4-DIAGNOSTICS |
| UI-05 特征树交互 | `P` | 树选择/右键/抑制/删除/重命名 | insert/reorder/rollback/Final/依赖无 UI |
| UI-06 选择/预览/HITL/失败恢复 | `P` | 选择权威/预览组件/错误提示 | 预览 plan digest/receipt、统一失败恢复未闭环 |
| UI-07 变量/表达式/单位 | `P` | 变量对话框/表达式字段 | 全单位/负值/公差未全 |
| UI-08 配置 UI | `M` | 无 | S6/后续 |
| UI-09 v2 sketch read/edit UI | `S` | `SketchV2DesignReadout` + web gates + 真栈 e2e | 默认 off；React 全点击路径未证 |
| UI-10 全量入口覆盖 | `P` | gated 诚实禁用 | 1C/曲面/钣金等仍 gated |

### 7.6 结构前置 → S 流映射

| 矩阵前置 | 对应流 | 现有覆盖 | 缺口 |
|---|---|---|---|
| `ID` 持久身份 | S1 | `PersistentRefV2`/`RegionRefV2`/`TopologyBinding`/Naming 参考 | 产品接线、Region lineage、Naming 退役、迁移 |
| `EX` 执行器 | S2 | `history-contract`/`feature-executor` 参考；C7 组 RPC | 产品 ordered evaluator/ports/multi-output/rollback/suppression |
| `SO` 求解器 | S3 | `SolverNeutralSketchIR`/`SketchSolveResult`；默认 off worker | conformance、DOF0、drag/inference/accept、诊断 UI |
| `DA` 数据 | S5/S6 | manifest shadow、`ParamsEnvelope`、registry/ledger | enforce、全 21 params、1C、typed tabs/config |
| `UI` 框架 | S7 | ribbon/tree/dialog 壳；v2 readout | 诊断三面板、全 1:1、manifest-driven |
| `KN` 内核/许可 | F 族/S3-05 | ACIS Modeler+Polyhedra；GPL 边界 | blocked-license/kernel 项 |
| `EV` 证据/规模 | S8 | 矩阵/清单/真栈 runner | W0 accepted 0；200/1000/性能 |

---

## 8. 现有测试套件与可复用的真栈/e2e 入口

### 8.1 Shared（Vitest）

| 套件 | 文件/测试（静态） | 与 S1–S5 的关系 |
|---|---|---|
| `sketch-ir.test.ts` | 53 点位、11 组 | 13 kinds、constraint catalog、SketchOutput、legacy migration |
| `sketch-v2.test.ts` | 70 点位、20 组 | v2 design、shared vertex、external refs、RegionRefV2、writer gate、SolverNeutralSketchIR |
| `sketch-v2-rpc.test.ts` | 25 点位、6 组 | 1.89.0 sketch RPC、base pins、designHash |
| `v2-fields.test.ts` | 16 点位、6 组 | FeatureTreeEntry/Body/Sketch/FaceRefs v2 字段 |
| `LubanFeatureRpcInterface.test.ts` | 129 点位 | RPC 版本/方法/字段回归 |
| `identity.test.ts` | 39 点位、6 组 | 四态解析、RefScope、legacy、no reuse |
| `identity-v2.test.ts` | 56 点位、7 组 | lbid、PersistentRefV2、TopologyBinding、legacy |
| `naming-service.test.ts` | 18 点位、14 组 | allocation/resolve/split/merge/signature/remap/preflight/cold |
| `history-contract.test.ts` | 50 点位、13 组 | row/output/status/port/revision/scope |
| `history-storage-mapping.test.ts` | 10 点位、3 组 | 9 rowKind ↔ BIS |
| `feature-executor.test.ts` | 31 点位、7 组 | insert/delete/reorder/rollback/suppress/ports/dirty/preview/commit/fault |
| `feature.test.ts` | 27 点位、4 组 | FeatureDefinition/Instance/OpDefinition/provenance |
| `gs-feature-spi.test.ts` | 30 点位 | GSP-P0 21 类型 |
| `params-envelope.test.ts` | 23 点位 | v2 envelope/digest/projection |

运行入口（不本次执行）：
`corepack pnpm@10 --filter @luban-cad/shared test`（CI `.github/workflows/ci.yml:190`）。

### 8.2 Web（Vitest）

关键可复用套件（均在 `luban-cad/apps/web/src/modules/part-studio/test/`）：

| 套件 | 静态点位 | 覆盖 |
|---|---:|---|
| `FeatureTree.test.tsx` | 100 | 树渲染/菜单/抑制/删除/重命名/身份显示 |
| `rpc-v2-write-gate.test.ts` | 45 | v2 写门/canonical target refs |
| `rpc-v2-readsurface.test.ts` | 36 | v2 读面/身份/region revision |
| `sketch-v2-editor.test.ts` | 25 | batch builder/commit/off/shadow/enforce/idMap |
| `useSketchSystem.sketch-v2*.test.ts` | 10+10 | v2 read/edit hook |
| `sketch-drag.test.ts` | 8 | legacy 拖拽帧 |
| `SketchAutoWeld.test.ts` | 13 | endpoint welding |
| `sketch-status.test.ts` | 9 | 底部读数 |
| `sketch-constraint-glyphs.test.ts` | 8 | glyph/DOF 显示 |

运行入口：`corepack pnpm@10 --filter @luban-cad/web test`（CI `.github/workflows/ci.yml:194`）。

### 8.3 真栈 e2e（可复用入口，本次未运行）

| 入口 | 测试/范围 | 前置 |
|---|---|---|
| `scripts/e2e-sketch-v2.ps1` + `playwright.sketch-v2.config.ts` + `e2e/sketch-v2-rpc.spec.ts` | v2 read + enforce create/update/delete + zero-write negatives + push/reopen + 1.0.5 output/Region；公开记录 `2 passed`（含 setup） | 隔离栈；`RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`；v2 fixture；`VITE_SKETCH_V2_MODE/EDITOR=enforce` |
| `scripts/e2e-rpc-v2-write.ps1` + `playwright.rpc-v2-write.config.ts` + `e2e/rpc-v2-write.spec.ts` | v2 extrude/updateParams envelope + 拓扑/body 负例 + fillet seed→canonical binding；`4` 个 test | 隔离栈；`RPC_V2_WRITE_MODE` 为 `enforce` 或 `shadow`、`RPC_V2_FIELDS_MODE=enforce`、`NAMING_V2_ENABLED` |
| `scripts/e2e-workspace-runtime.ps1` + `playwright.workspace-runtime.config.ts` + `e2e/workspace-runtime-typed.spec.ts` | 7 个 typed workspace/selection/Assembly gate/preview 测试 | 隔离栈；runtime flags |
| `e2e/tree-interactions.spec.ts` | 1 个树交互场景（过滤/菜单/属性/特征行菜单） | 常规 live/seed 栈 |
| `e2e/b-model-undo.spec.ts` | 1 个双 scope 文档级 undo/redo | 常规 live/seed 栈 |
| `e2e/sketch-*.spec.ts`（55 个） | 草图创建/约束/尺寸/编辑/投影/诊断/Pattern 等既有回归 | 常规 live/seed 栈 |
| `e2e/examples/live-*.spec.ts`（31 个） | 既有特征/示例真栈回归 | 常规 live/seed 栈 |

注意：
- `sketch-v2-rpc` 的公开记录覆盖的是**web client gate/batch builder + 真实 RPC**，
  **不是 React 点击路径**；`getSketchDesign`/`applySketchEdit` 的默认 off 产品启用
  仍需 CCB。
- `sketch-v2-rpc` 记录的是 under-constrained 设计（`outputEligible=false`），
  **不是 solved+DOF0 的 conformance**。
- output e2e 证明 create/update/delete + 1.0.5 record/RegionId + push/reopen；
  不覆盖 split/merge/tombstone lineage、下游 BOM/导出消费、MS 进程重启冷开。

### 8.4 Parity / Manifest / MAP harness

| 工具 | 用途 | 现状 |
|---|---|---|
| `scripts/parity/build/verify-phase1-parity-matrix.mjs` | 生成/校验 145 行矩阵 | 有；公开 CI 未发现该 verify 步骤 |
| `scripts/parity/build-onshape-w0a-checklist.mjs` / `w0b` | 从矩阵生成 70/53 行 checklist | 有；W0-A 5 reviewed/0 accepted，W0-B 0 accepted |
| `scripts/parity/verify-onshape-evidence.mjs` | 校验证据状态/无私有路径 | 有；不证明证据真实 |
| `scripts/parity/build-airr-coverage.mjs` | 145 行 AIRR 规划覆盖 | 有；覆盖≠批准 |
| `scripts/parity/build/verify-capability-ledger.mjs` | 126 行能力账本 | 有；Capability 73 partial/49 gated |
| `scripts/feature-manifest/feature-manifest.test.mjs` | 40 个 manifest shadow/golden/enforce 测试 | 有；公开 CI 未发现该 node test 步骤 |
| `scripts/generate-feature-manifest.mjs --check` | shadow manifest 漂移检查 | 有；默认 `--check`，不 enforce |
| `scripts/map-harness/run-all.mjs` | 23 个 MAP 参考 slice + registry | CI `map-parity` 运行（`.github/workflows/ci.yml:220-230`） |
| `scripts/check-solver-profile.mjs` | `LUBAN_SOLVER_PROFILE` 部署门 | 有；不证明 solver 性能/许可 |

### 8.5 公共 CI 已覆盖/未覆盖

- 已覆盖：`shared`/`editor-backend`/`editor-frontend`/`viewer`/`web` 单测
  （`.github/workflows/ci.yml:190-194`）；MAP harness + registry（`:220-230`）。
- 未发现：`verify-phase1-parity-matrix`、`generate-feature-manifest --check`、
  `feature-manifest.test.mjs`、`verify-onshape-evidence`、`verify-capability-ledger`
  在 CI 中的独立步骤。
- 真栈 e2e 不在 `unit`/`map-parity` job；需要隔离栈与 runner 手动执行。

---

## 9. 结论

### 9.1 可复用现有资产（不需要新 schema）

- **S1**：`SketchDefinitionV2`/`SketchEditRequestV2`/idMap、`PersistentRefV2`/
  `RegionRefV2`/`TopologyBinding`、Naming 参考语义、v2 字段校验、web v2 gates。
- **S2**：`HistoryRow`/`OutputRef`/5 态/validator、`FeatureOutputPort`/`FeatureDefinition`、
  `FeatureOpGroupResult`、`feature-executor` 的测试模型（仅语义/测试参考）。
- **S3**：`SolverNeutralSketchIR`/`SketchSolveResult` 严格契约、DOF/validity/solvedHash、
  失败零写语义、legacy 拖拽/焊接/颜色。
- **S4**：13 个 shared entity kinds、16 个 constraint rows、10 个 dimension subfamilies、
  externalRefs 14 码、`SketchOutput`/Region matcher、v1/v2 dual-read。
- **S5**：21 types/opDsl、`FeatureDefinition`/`OpDefinition`/ports、GSP-P0、`ParamsEnvelope`、
  manifest shadow/golden、capability ledger/registry 工具。
- **共用**：145 行矩阵、W0-A/W0-B checklist、AIRR coverage、map-harness、真栈 runner。

### 9.2 需要新 schema/ADR（不能只靠复用）

- **S1-02**：Region tombstone/split/merge/outputRevision 持久 schema（schema ADR）。
- **S1-05**：迁移/旧 fixture/回滚（schema/迁移 ADR；X-30 recreate-only 约束）。
- **S2-01**：tree DTO/`historyPosition`/`treeIndex`/`rowKind`/ports 的持久投影或
  params 派生（schema ADR）。
- **S2-02/07/08**：ports/body identity/per-port cache/merge scope（schema/ports ADR）。
- **S2-06**：operation group/undo 语义如果改 native undo/CommandJournal（undo ADR）。
- **S3-03/04**：诊断字段、drag/inference/accept-as-driven 的 RPC/语义（AIRR/ADR；
  X-05 关闭前置）。
- **S4-ENTITIES/CONSTRAINTS/DIMENSIONS/EDIT**：conic/slot、Intersection/Quadrant、
  text glyph provider、sketch edit relations（均有 Draft ADR/AIRR，未批准）。
- **S5-01/02/05**：manifest enforce/handshake、全 21 paramsVersion、1C 登记
  （manifest/params ADR/CCB）。

### 9.3 被私有仓/内核/许可阻塞

- **私有 backend 阻塞（类别级）**：S1 产品 Naming/SketchDesign/Region 生命周期/
  migration；S2 产品 ordered evaluator/ports/multi-output/cache；S3 solver worker/
  conformance/诊断；S4 output producer/求解映射；S5 registry/params 迁移。公共仓只能
  验证契约/门/UI 壳；产品实现与真实证据需私有仓、隔离栈、配对发布。
- **内核阻塞**：Intersection/Quadrant（精确面×平面切片 API）、Delete Face（edge-only）、
  Thicken/Enclose/Face Blend/Body Draft/Rib/Curve Pattern 等按矩阵 `B/M`；不得用
  近似/假失败替代。
- **许可阻塞**：libslvs GPL-3.0-only 仅纯 SaaS（`EXCEPTIONS.md:17` X-08）；on-prem/
  客户端分发红线；ACIS 仅 Modeler+Polyhedra；FeatureScript F-17 P2/out-of-scope。
- **证据阻塞**：W0-A 70 行 0 accepted、W0-B 53 行 0 accepted；没有 Onshape live 的
  UI/交互/失败行为，不得宣称 1:1。

### 9.4 最大缺口与风险排序

1. **S2 产品 ordered history/ports/multi-output**：`FeatureTreeEntry` 仍是扁平
   `orderKey`，无 `rowId/historyPosition/treeIndex/rowKind/ports`；参考执行器不能
   产品化。它是 S4/S5 的关键路径，也是 schema/BIS 风险最高的改动。
2. **S1 产品身份生命周期**：契约强，但 Region tombstone/split/merge、Naming 删除退役、
   outputRevision 存储、迁移 fixture 未闭环；“0 silent retarget”目前只在参考/切片层。
3. **S3 conformance/交互**：公开仓无 solved+DOF0、无 13/15/9 黄金向量；drag/inference/
   accept-as-driven 无；GPL artifact 未闭合。
4. **S4 广度**：5 个实体、4 个约束、4 个尺寸、诊断三面板、关系化编辑缺；shared 契约
   的完整度容易造成“已完成”误判。
5. **S5 平台**：manifest 仍 shadow/0 frozen；params v1 主链；1C 不可执行；手写
   `FeatureDialog` 与 manifest 并行。
6. **证据/治理**：W0 accepted=0；矩阵/manifest/账本 verify 未全部进 CI；公共仓
   不能独立核验私有 backend/native 证据。

### 9.5 与 AIRR/文档不一致之处（审计发现）

1. **`INTERFACE-FREEZE-MATRIX.md:29` 的 1.89 sketch v2 状态已落后于代码/证据**：
   该行写“shared-only contract，default-off，未接 backend/web/真栈/未发布”；但公开
   工作树已有 web v2 editor/readsurface/gates（`sketch-v2-editor.ts`、
   `sketch-v2-readsurface.ts`）、backend 状态文档 `AG1-SKETCH-V2-RPC-STATUS` 记录
   handler 实现，以及 checked-in 隔离真栈 `e2e/sketch-v2-rpc.spec.ts`（2026-12-08
   18:xx–19:xx 提交）。这是**文档滞后**，不是本文改写的对象；应由 owner 在接口矩阵
   更新。**（2026-12-08 更新：已由 DOCS-CLEANUP DCR-013 更新该矩阵行；本条保留为
   审计时点记录。）**
2. **`AIRR-P1A-IDENTITY-WIRING` 引用了不存在的 `TopologyRefV2` 符号**：
   `AIRR-P1A-IDENTITY-WIRING-2026-12-08.md:58/118/138` 写 `TopologyRefV2`，但
   `packages/shared/src` 无该导出；实际是 `PersistentRefV2` 的 face/edge/vertex
   分支 + `TopologyBinding`（`identity-v2.ts:723-793/1217-1300`），另有 selection
   域的 `workspace.ts:1611` `TopologyRef`。实现前需统一命名，否则有造第二套引用的
   风险。**（2026-12-08 更新：该 AIRR 后续文本已校正——shared 无 `TopologyRefV2`，
   实际为 `PersistentRefV2` + `TopologyBinding`；本条保留为审计历史。）**
3. **同一 AIRR 把 `SketchOutputRecord 1.0.5` 归到 shared**：`SketchOutputRecord`
   未在 `packages/shared/src` 导出；shared 有 `SketchOutput`（`sketch-ir.ts:7401`），
   1.0.5 record/producer 是私有 backend 类别（公开状态
   `AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md`）。契约/产品的边界写法需修正。**（2026-12-08
   更新：该 AIRR 后续文本已校正——`SketchOutputRecord 1.0.5` record/producer 属私有
   backend，shared 只有 `SketchOutput`；本条保留为审计历史。）**
4. **backlog 列出的 S1/S3 子 AIRR 未落地**：`PHASE-1A-ENABLERS-BACKLOG:61-65`
   列 `AIRR-P1A-REGION-LIFECYCLE`、`TOPOLOGYREF`、`NAMING-LIFECYCLE`、
   `IDENTITY-MIGRATION`；`:178-183` 列 `SOLVER-CONFORMANCE`、`SOLVER-DIAGNOSTICS`、
   `SKETCH-INTERACTION`、`SOLVER-LICENSE`。公开仓实际只有
   `AIRR-P1A-IDENTITY-WIRING` 和 `AIRR-P1A-SOLVER-WORKER`。`AIRR-COVERAGE` 用
   跨切面 AIRR 覆盖 145/145，但**逐 WP 的 Draft AIRR 缺口仍在**；不能把“覆盖”当
   “每 WP 实现就绪”。**（2026-12-08 更新：backlog §0.1 已注明这些名称为可选拆分、
   由父 AIRR 覆盖（DCR-020）；本条保留为审计历史。）**
5. **`AG1-RPC-V2-WRITE-STATUS` 的“operation groups 未做”与 C7 已落地需要区分**：
   `AG1-RPC-V2-WRITE-STATUS-2026-12-07.md:39` 写 v2 写切片“operation groups 仍拒绝/
   未做”，而 `AIRR-2026-12-C3-C7...:77-95` 与 RPC 1.86 `applyFeatureOps` 表明组
   RPC/服务层已实现。该状态文档应明确“v2 成员组未接”，而不是“组不存在”，否则会
   误导 S2-06 的复用判断。**（2026-12-08 更新：已由 DCR-014 改写
   `AG1-RPC-V2-WRITE-STATUS` 口径；本条保留为审计历史。）**

### 9.6 不宣称

- 不宣称 S1/S2/S3/S4/S5 已批准/已开工/已完成/已产品启用。
- 不宣称 145 行矩阵已 accepted、W0-A/W0-B 已采集、Onshape 1:1 已达成。
- 不宣称 `feature-executor.ts`/`naming-service.ts` 是产品实现；它们是参考模型。
- 不宣称私有 backend/native 的实现/测试/artifact 已核验。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
- 本文不是实现计划批准，也不构成代码变更记录；任何 WP 开工仍需 AIRR/ADR、Owner/ARB
  与对应证据门。

---

## 10. 引用索引（本次审计主要依据）

- `docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- `docs/architecture/AIRR-P1A-IDENTITY-WIRING-2026-12-08.md`
- `docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md`
- `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`
- `docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`
- `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`
- `docs/architecture/AIRR-P1A-SUPPRESSION-FAULT-2026-12-08.md`
- `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`
- `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`
- `docs/architecture/AIRR-P1A-SKETCH-DOMAIN-2026-12-08.md`
- `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`
- `docs/architecture/AIRR-P1A-S4-{ENTITIES,CONSTRAINTS,DIMENSIONS,EDIT,DIAGNOSTICS,EXTERNAL,OUTPUT,MIGRATION}-2026-12-08.md`
- `docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`
- `docs/parity/phase1-parity-matrix.json`、`STATUS-DEFINITIONS.md`、
  `ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`、`ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`
- `docs/architecture/AG1-SKETCH-V2-RPC-STATUS-2026-12-08.md`、
  `AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md`、`AG1-SKETCH-SOLVER-STATUS-2026-12-08.md`、
  `AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08.md`、`AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08.md`、
  `AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`、`AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、`EXCEPTIONS.md`
- `luban-cad/packages/shared/src/modeling/{sketch-ir,identity,identity-v2,naming-service,history-contract,history-storage-mapping,feature-executor,feature,gs-feature-spi,params-envelope,workspace}.ts`
- `luban-cad/packages/shared/src/rpc/{LubanFeatureRpcInterface,v2-fields}.ts`
- `luban-cad/packages/shared/src/generated/feature-manifest.json`
- `luban-cad/apps/web/src/modules/part-studio/internal/{sketch-v2-editor,sketch-v2-readsurface,rpc-v2-readsurface,rpc-v2-write-gate,params-write-declaration,sketch-drag}.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/{useSketchSystem,useFeatureSystem,useFeatureTree}.ts`
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`、
  `components/SketchV2DesignReadout.tsx`、`dialogs/FeatureDialog.tsx`
- `luban-cad/apps/web/e2e/{sketch-v2-rpc,rpc-v2-write,workspace-runtime-typed,tree-interactions,b-model-undo}.spec.ts`
- `scripts/e2e-sketch-v2.ps1`、`scripts/e2e-rpc-v2-write.ps1`、`scripts/e2e-workspace-runtime.ps1`
- `scripts/feature-manifest/`、`scripts/parity/`、`scripts/map-harness/`
- `.github/workflows/ci.yml`
