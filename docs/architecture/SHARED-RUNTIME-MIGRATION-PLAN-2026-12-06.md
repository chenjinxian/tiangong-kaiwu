# shared → modeling-reference 迁移计划（2026-12-06，T1-AH）

> **状态：Planned / planning-only。**
> **Owner 已于 2026-12-06 按 D-06 选择 A**（`shared` 契约-only +
> `packages/modeling-reference` oracle + 真实 RPC/backend conformance gate；
> 见 `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` §2 C-6 / §4.1）。
> **本文件不是 ADR、不是实现授权、不是 Gate/发布证据。**
> 本任务只写文档与机器可读分类清单；**未移动代码、未改 `package.json`/CI/ADR、
> 未 commit、未创建包、未运行真实栈 conformance。**（2026-12-07 DOCS-CLEAN：
> 本文件已包含在 clean commit `728ae63aab` 中；该 commit 未 push/未 release。）
> 配套清单：`docs/architecture/shared-runtime-module-classification-2026-12-06.json`。
> 依据（只读）：`SHARED-RUNTIME-BOUNDARY-2026-12-06.md`、
> `PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md`、`CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md`、
> `AG1-PHASE-B-STATUS-2026-12-06.md`、`AG1-SHARED-CONTRACT-MODULES-2026-12-06.md`、
> `INTERFACE-FREEZE-MATRIX.md`、`luban-cad/packages/shared` 源码、`scripts/map-harness`、
> `scripts/check-modeling-freeze.mjs`、`scripts/contract-bundle-core.mjs`。
> **现行状态不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release。**
> **2026-12-07 DOCS-CLEAN3 计数注**：文中“INT 时点（2026-12-06）”均为 2026-12-06 规划时点
> （31 模块/1018 tests）。当前最终为 modeling 33 模块+entry / 34 test files /
> 1236 tests、shared 47 test files/1620 tests；DOCS-FINAL 的 46/1578、FIX3 的
> 46/1574 为历史时点；分类 JSON 未更新，迁移未执行。

---

## 0. 一页结论

1. **T1-AH 时点 29 个模块分为 14 contract / 11 mixed / 4 runtime**（另有
   `index.ts` barrel 需拆分）；INT 时点（2026-12-06）31 模块、当前最终 33 模块
   +entry；新增模块尚未纳入该分类，迁移前需先分类（不得默认留 shared）。
   逐项分类、行数、测试数、依赖、风险、拆分符号与验收见配套 JSON。
2. **shared 最终只保留契约面**：类型/DTO、validator、parser、canonical hash、稳定错误码、
   纯代数、纯投影、版本门。**不得**保留 allocator/ledger、evaluator/executor、planner/
   state machine、journal/undo coordinator、cache、IO/时钟/随机、BIS/briefcase/host 依赖。
3. **`packages/modeling-reference` 是非生产 oracle**：`private:true`、不发布、不进生产依赖图；
   只允许 `scripts/map-harness`、参考单测与 conformance runner 消费。
4. **harness 不再是第三套语义**：保留 corpus + driver + assertions；删除/收敛
   `scripts/map-harness/lib` 中重复的 service 实现（实测 23,693 行语义候选，另 405 行
   harness 基础设施）。
5. **迁移分 5 阶段**：0 分类/边界检查 → 1 影子包 → 2 harness 改用 reference →
   3 删除 shared 运行时并拆 freeze/bundle → 4 真实 RPC/backend conformance gate。
   每阶段有可回滚开关；Phase 3 前依赖门禁先 audit、后 enforce。
6. **本计划不宣称任何迁移已执行**；D-06 A 已批准不等于本计划已获实现授权。

---

## 1. 只读实测事实（2026-12-06）

### 1.1 源快照

| 项 | 值 |
|---|---|
| 仓库/分支 | `tiangong-kaiwu` / `stage0b-gate-only-20261202` |
| HEAD | `d7066073620edd6bf2d7eec0d96ff71325115d2a` |
| 工作树 | **dirty**（大量已修改/未跟踪 AG1/MAP 工作）；本任务只新增两份文档 |
| 统计时点 | 2026-12-06；**不是冻结基线**，不得写成永久测试计数 |

### 1.2 `shared/src/modeling` 规模（T1-AH 记录时点）

> **INT 时点（2026-12-06）基线：modeling 31 modules / 31 test files / 1,018 tests；
> shared 全量 43 files / 1,363 tests；freeze `sha256:5d96a8ce…`（31 modules）；
> bundle `11b3cb59…`（`source.dirty=true`）。** 下表行数/分类为 T1-AH 时点的
> 29 模块快照，新增的 2 个模块未纳入行数分类与逐项处置；不得把下表当作当前
> 31 模块的完整计量。

| 指标 | 实测 |
|---|---:|
| 非测试模块（不含 barrel） | **29** |
| 非测试源码行（不含 barrel） | **73,559** |
| `index.ts` barrel 行 | **667** |
| 非测试源码行（含 barrel） | **74,226** |
| 测试文件 | **29** |
| 测试源码行 | **31,789** |
| 全部 `.ts` 行 | **106,015** |
| `src/modeling` 单测 | **29 files / 958 tests PASS** |

分类汇总（按模块归属，未按拆分后代码重新计量）：

| 类别 | 模块数 | 行数 | 测试 |
|---|---:|---:|---:|
| contract（留 shared） | 14 | 30,058 | 525 |
| mixed（拆分） | 11 | 32,212 | 302 |
| runtime（移 reference） | 4 | 11,289 | 131 |
| **合计** | **29** | **73,559** | **958** |

> 对照：T1-AH 时点 `AG1-PHASE-B-STATUS` 记录 shared 全量 41 files / 1,303 tests、
> `src/modeling` 29 modules / 958 tests；该轮只复跑 modeling 29 files/958 tests。
> **INT 2026-12-06 已复跑：shared 43 files / 1,363 tests，modeling 31 files /
> 1,018 tests。** `SHARED-RUNTIME-BOUNDARY` 的“约 94k 行”是 25 模块
> 记录时点；当前实测（含测试）已 **106,015 行**，迁移面比该文档估计更大。

### 1.3 只读命令与结果

```text
# 每模块行数（wc -l，非测试；不含 index.ts）
cd luban-cad/packages/shared/src/modeling
for f in *.ts; do case "$f" in *.test.ts|index.ts) continue;; esac; ...
# 合计 73,559；index.ts 667；测试 31,789；全部 106,015

# 每模块测试数（Vitest JSON reporter）
cd luban-cad/packages/shared
./node_modules/.bin/vitest run src/modeling --reporter=json --outputFile="$TEMP/modeling-vitest.json"
# Test Files 29 passed / Tests 958 passed   # T1-AH 记录时点
# INT 时点（2026-12-06）：Test Files 31 passed / Tests 1018 passed

# modeling 冻结
node scripts/check-modeling-freeze.mjs
# T1-AH：modeling freeze OK: modeling-contract/1 ... + 29 module(s)
# sha256:e074bd0b4312...；exit 0
# INT 时点（2026-12-06）：31 module(s)，sha256:5d96a8ce5d16...；exit 0

# harness（CI 同一入口；registry 另跑）
node scripts/map-harness/run-all.mjs --skip-registry
# MAP harness integration: 24/24 steps passed
# （docs 记录 full run 25/25；本轮未跑 registry 步骤）

# 依赖关系（顶层相对 import；解析 import ... from）
# 结果见 §3 与 JSON 的 dependencies 字段

# 生产源码扫描（web/editor/viewer）
# 214 个源文件 import @luban-cad/shared
# 0 处引用 NamingService/QueryEngine/FeatureExecutor/OrderedHistory*/
#   DirectEditHistory/CommandJournal/CommandSession/CollaborationKernel/
#   SecurityKernel/ConfigCache/InteropJobPlane/ImportFeatureService/
#   ExportService/PlatformIdAllocator
# web：166 条单行 type-only import；17 条单行 value import（多行 import 未计）
```

### 1.4 当前 freeze / bundle 事实

- `scripts/check-modeling-freeze.mjs` 当前（2026-12-07 DOCS-CLEAN3/R2 后）把
  **shared modeling 入口 + 33 模块导出面**作为一个 `modeling-contract/1` 冻结；
  `sourceHash = sha256:35b19c432008b36a3934d56c3821a6d50086cffbb1cedd626fc735d780b4c07a`；
  manifest 文件 SHA-256 `24875080…`。历史时点：DOCS-FINAL/G6-FIX `c62d1a58…`/
  `db9f3537…`、T1-AH 29 模块 / `e074bd0b…`、INT 2026-12-06 31 模块 /
  `5d96a8ce…`/`22f173…`、P-1=A 32 模块 `3d68f651…`、FIX3 33 模块
  `4f3139ef…`/`a75dce1e…`。
- `docs/contracts/contract-bundle.json` 当前记录 `shared=1.0.0`、RPC
  `LubanFeatureRpcInterface 1.88.0`、legacy 1.1.0、IPC 1.1.0、modeling
  `contractVersion/entry/modules/sourceHash`；bundle 文件 SHA-256 `15c234d9…`；
  `source.dirty=false`（clean commit `0e04e95d…`；`--mode ci`/`--mode release`
  均 PASS；未 push/未 release）。DOCS-CLEAN 的 `728ae63aab`/`a59829b6…`、旧工作树
  `773fa42f…`（dirty）、FIX3 时点 `a55983d7…`、INT 时点 `11b3cb59…` 均为历史。
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` §4.2 明确 bundle 包含 modeling freeze
  hash；**目前没有单独的 shared-contract 与 reference 冻结面**。

### 1.5 生产消费事实与边界

- **公开生产包没有消费 modeling 运行时符号**（上表 0 处）；`@luban-cad/shared` 的
  root barrel 仍 `export * from './modeling/index.js'`（`src/index.ts` 第 358 行），
  因此运行时符号仍可从包根获得。
- **私有 backend 不在本仓**；既有 sanitized 只读扫描输入（源码/dist/artifact）为
  **0 处 modeling runtime symbol 导入**；本 INT 未复跑（私有仓不在本仓），该结论
  仍需在 clean commit 上复跑（P2-P1）；任何“backend 不 import shared runtime”的结论
  必须在私有仓核验（开放项 P2-P1）。backend 是生产包，**不得** import
  `modeling-reference`。
- 当前 `scripts/map-harness` 的 `lib/*.mjs` 与 `@luban-cad/shared` **没有 import 关系**；
  它是独立的第三套合成实现（见 §1.2 与 §9）。

---

## 2. 分类规则与依赖方向

### 2.1 三类定义

| 类别 | 判定 | 处置 |
|---|---|---|
| **contract** | 类型/DTO、schema、validator、canonical serialization、hash、稳定错误码、纯 parser/algebra、**纯投影**；无状态、无 IO、无时钟/随机 | 留 `shared` |
| **runtime** | 有状态 allocator/ledger、evaluator/executor、planner/state machine、journal/undo coordinator、kernel、cache、state-transition simulator | 移 `modeling-reference` |
| **mixed** | 同一模块同时含 contract 子集与 runtime 子集 | 符号级拆分；shared 子集**不得** import reference |

**判定口径**：不按“是否有 class”机械判定（`expression-v2` 也是纯求值但属契约白名单）；
按**是否拥有运行时状态/状态转移/分配/持久协调语义**判定。纯投影部分（`metadata`
与 `assembly` 的读模型）保留在 shared，但不得长成服务。

### 2.2 目标依赖 DAG

```text
shared (contract only) <---- modeling-reference (private oracle) <---- scripts/map-harness
   ^                                   ^
   |                                   +---- conformance runner (corpus -> reference)
   |
   +---- apps/web / packages/editor / packages/viewer   (production)
   +---- private modeling-server (production; outside this repo)
```

允许/禁止边：

| 边 | 允许 | 说明 |
|---|---|---|
| `shared → modeling-reference` | **禁止** | 不得用 reference 反向补充 shared 运行时 |
| `shared → private backend/native/fs/net/child_process` | **禁止** | shared 纯契约；`@itwin/core-common` 仅作为现有 RPC 契约依赖保留 |
| `modeling-reference → shared` | 允许 | 只消费 contract 子路径 |
| `modeling-reference → iTwin backend/frontend/BIS/briefcase/kernel/native` | **禁止** | oracle 纯内存、无宿主 |
| `apps/web / editor / viewer → modeling-reference` | **禁止** | 生产只消费 shared |
| private MS → `modeling-reference` | **禁止** | reference 不进生产；生产语义由 backend 自己承担 |
| `scripts/map-harness → modeling-reference` | 允许 | 只允许测试驱动/corpus；语义只来自 reference，node:fs 等仅限 harness 基础设施 |
| `scripts/map-harness` 保留本地 service 语义 | **禁止** | 第三套模型必须消灭 |

**模块依赖层次（共享子图，近似分层；精确边见 JSON `dependencies.internal`）**

| 层 | 模块（contract 子集） | 主要依赖 |
|---|---|---|
| L0 | `identity`、`params`、`expression-v2`、`version-gate` | 无 modeling 内部依赖；`expression-v2` 依赖 shared `../expressions/expression-evaluator` |
| L1 | `query`、`sketch-ir` | identity / params |
| L2 | `feature`、`adapters`、`gs-protocol`、`interop`、`security`、`pdm` | query / identity / params |
| L3 | `history-contract`、`config`、`mate`、`command`、`collaboration` | feature / query / identity / gs / params |
| L4 | `metadata`、`params-envelope`、`recipe` | identity / mate / params / feature / history |
| L5 | `assembly`、`agent`、`direct-edit`、`reference-target`、`workspace` | 上述 contract 子集 |
| reference | `naming-service`、`query-engine`、`feature-executor`、`param-eval` + mixed runtime | **只能向下依赖 shared contract**，不得反向 |

> 注意：`assembly` 的 insertion helper 依赖 `mate.AssemblyIdentityAllocator`，因此二者
> 必须同批移 reference；`direct-edit` 依赖 `feature-executor` 的常量/类型，必须先抽取
> 到 shared。这两条是 Phase 3 的硬依赖约束。

### 2.3 shared 白名单/黑名单（迁移后 CI 口径）

**允许**：类型/DTO/联合/常量；schema/validator；canonical 序列化/hash；错误码；
纯代数/parser（含 `expression-v2`）；纯投影（`metadata` 与 `assembly` 读模型）；
registry/manifest 数据；版本门/握手。

**禁止**：`NamingService`/`InMemoryNamingLedger`、`QueryEngine`、`OrderedHistoryModel`/
`OrderedHistoryEvaluator`、`DirectEditHistory`、`CommandJournal`/`CommandSession` 工厂及
协调器、`CollaborationKernel`、`SecurityKernel`、`ConfigCache`、`InteropJobPlane`/
`ImportFeatureService`/`ExportService`/`PlatformIdAllocator`、`AssemblyIdentityAllocator`、
PDM planner/state machine、任何 cache/clock/random/IO/persistence/host 依赖。

---

## 3. 29 模块逐项处置

`行数/测试` 为 2026-12-06 实测（wc/Vitest）；完整字段见 JSON。

| # | 模块 | 行/测试 | 类别 | 目标 | 关键处置 / 拆分 | 风险 |
|---:|---|---:|---|---|---|---|
| 1 | `identity.ts` | 1,542 / 39 | contract | shared | ID/RefScope/14-kind PersistentRef、四态解析、legacy 分类；无分配器 | low |
| 2 | `params.ts` | 2,340 / 20 | contract | shared | 单位/量纲/Quantity/Tolerance/参数值/字段校验 | low |
| 3 | `expression-v2.ts` | 2,052 / 81 | contract | shared | 纯单位感知 parser/evaluator；变量历史求值归 `param-eval` | low |
| 4 | `query.ts` | 2,144 / 31 | contract | shared | QuerySpec/SelectionSpec/parser/hash/cardinality；求值归 `query-engine` | low |
| 5 | `feature.ts` | 1,624 / 27 | contract | shared | FeatureDefinition/Instance、OpDefinition/Result、纯校验 | low |
| 6 | `adapters.ts` | 1,148 / 27 | contract | shared | identity↔query/params↔expression 显式转换；无状态 | low |
| 7 | `version-gate.ts` | 1,422 / 37 | contract | shared | 版本封套/能力协商/读写门/未知键保留 | low |
| 8 | `sketch-ir.ts` | 4,882 / 45 | contract | shared | Sketch IR/约束目录/solve-output 契约/校验/hash；profile/solve 算法为纯函数，P2-M1 复核是否拆出 | medium |
| 9 | `metadata.ts` | 3,235 / 34 | contract | shared | Part 元数据/材料/图纸/PMI/artifact 契约 + 纯投影 | low |
| 10 | `agent.ts` | 2,693 / 35 | contract | shared | 不可变 tool registry、actor/HITL/batch/receipt 校验、agent recipe 校验 | low |
| 11 | `assembly.ts` | 2,666 / 21 | **mixed** | split | contract：occurrence/BOM 读模型与纯投影/消费门；runtime：`insertAssemblyPartOccurrence`/`insertAssemblySubassemblyOccurrence`（依赖状态 allocator） | medium |
| 12 | `history-contract.ts` | 2,086 / 40 | contract | shared | canonical HistoryRow/OutputRef/FeatureInstancePath、五状态、reorder | low |
| 13 | `params-envelope.ts` | 850 / 13 | contract | shared | ParamsEnvelope v2/digest、FeatureOp→FeatureInstance 投影 | low |
| 14 | `reference-target.ts` | 1,233 / 19 | contract | shared | 显式 `PersistentRef | OutputRef` 边界与只读适配；F-01/F-02 已按推荐批准（owner-acting ARB，非格式冻结） | medium |
| 15 | `workspace.ts` | 2,807 / 77 | contract | shared | typed workspace/tab/selection 契约/适配器；无 host/store | low |
| 16 | `naming-service.ts` | 3,928 / 18 | **runtime** | reference | `NamingService`/`InMemoryNamingLedger`/allocate/resolve/split/merge/... 全部移出 | medium |
| 17 | `query-engine.ts` | 2,496 / 43 | **runtime** | reference | `QueryEngine` 对 synthetic GeometryContext 的求值 | medium |
| 18 | `feature-executor.ts` | 3,074 / 30 | **runtime** | reference | `OrderedHistoryModel/Evaluator`、dirty closure、preview/commit；先抽取 direct-edit 常量/类型到 shared | high |
| 19 | `param-eval.ts` | 1,791 / 40 | **runtime** | reference | 变量 history/ParamValue 求值编排/cache key | medium |
| 20 | `config.ts` | 4,148 / 53 | **mixed** | split | contract：定义/规则/context/digest/校验；runtime：apply/visibility/propagation/`ConfigCache`/command/writeback/tree/BOM/overlay plan | high |
| 21 | `interop.ts` | 3,663 / 19 | **mixed** | split | contract：类型/SPI/结果/校验；runtime：`IoRegistry`/`ImportExportJob`/`InteropJobPlane`/`PlatformIdAllocator`/`ImportFeatureService`/`OutputRevisionStore`/`ExportService` | high |
| 22 | `security.ts` | 2,627 / 45 | **mixed** | split | contract：ACL/授权/quota/HITL/audit 校验；runtime：`SecurityKernel`/`createSecurityKernel` | high |
| 23 | `recipe.ts` | 1,736 / 17 | **mixed** | split | contract：RecipeDefinition/parse/hash/sandbox/trust；runtime：`compileRecipe`/`updateRecipePins` | medium |
| 24 | `command.ts` | 2,667 / 18 | **mixed** | split | contract：envelope/receipt/journal/undo 类型 + token 纯函数；runtime：journal/session/undo/changeset 全部工厂与协调器 | high |
| 25 | `collaboration.ts` | 2,938 / 20 | **mixed** | split | contract：session/lease/presence/comment 类型与纯校验；runtime：`CollaborationKernel`/factory | high |
| 26 | `pdm.ts` | 3,018 / 30 | **mixed** | split | contract：changeset/checkpoint/version 类型、checksum、verifier；runtime：restore/duplicate/fork/schema/where-used planner | high |
| 27 | `direct-edit.ts` | 1,386 / 14 | **mixed** | split | contract：row/undo/receipt 类型与校验；runtime：`DirectEditHistory` | medium |
| 28 | `mate.ts` | 4,551 / 22 | **mixed** | split | contract：mate/connector/occurrence/solver-neutral 契约与校验；runtime：`AssemblyIdentityAllocator`/insert/identity planners/snapshot builder | high |
| 29 | `gs-protocol.ts` | 2,812 / 43 | **mixed** | split | contract：SourceToken/EvalRequest/Manifest/parsers/hash/validity；runtime：`applyWriteback`/`materializeDirtyPorts`/`readConsistent` | medium |
| — | `index.ts` | 667 / — | **mixed** | split | 现 `export *` 运行时；拆为 shared contract barrel + private reference barrel | high |

> 与 `SHARED-RUNTIME-BOUNDARY` §6 的差异：该表把 `sketch-ir`、`mate`、`assembly`、
> `gs-protocol` 整体标为 shared。本计划按 D-06 A 的“shared 不得含
> allocator/state-transition”口径，把 `mate`/`assembly`/`gs-protocol` 的运行时子集
> 标为 mixed；`sketch-ir` 保持 contract（纯算法），但列 P2-M1 复核。四项均需
> Owner/ARB 在 Phase 0 确认（见 §10）。

---

## 4. 目标包布局与 exports

### 4.1 `packages/shared`（contract only）

```text
luban-cad/packages/shared/
  package.json                 # 加 exports / sideEffects:false；版本 major bump（Phase 3）
  src/
    index.ts                   # 只导出 contract + 现有 RPC/IPC/非 modeling 契约
    modeling/
      contracts.ts             # 新 contract barrel（Phase 3）
      identity.ts params.ts expression-v2.ts query.ts feature.ts ...
      config.ts interop.ts security.ts recipe.ts command.ts collaboration.ts
      pdm.ts direct-edit.ts mate.ts gs-protocol.ts ...
      # 每模块只保留 contract 子集；runtime 子集移 reference
```

建议 `exports`（统一放在 `./modeling/*` 命名空间，避免与既有 `src/sketch` 等目录冲突）：

```json
{
  ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
  "./modeling": { "types": "./dist/modeling/contracts.d.ts", "import": "./dist/modeling/contracts.js" },
  "./modeling/identity": "...",
  "./modeling/params": "...",
  "./modeling/expression-v2": "...",
  "./modeling/query": "...",
  "./modeling/feature": "...",
  "./modeling/adapters": "...",
  "./modeling/version-gate": "...",
  "./modeling/history": "...",
  "./modeling/params-envelope": "...",
  "./modeling/reference-target": "...",
  "./modeling/workspace": "...",
  "./modeling/metadata": "...",
  "./modeling/agent": "...",
  "./modeling/assembly": "...",
  "./modeling/config": "...",
  "./modeling/interop": "...",
  "./modeling/security": "...",
  "./modeling/recipe": "...",
  "./modeling/command": "...",
  "./modeling/collaboration": "...",
  "./modeling/pdm": "...",
  "./modeling/direct-edit": "...",
  "./modeling/mate": "...",
  "./modeling/gs": "...",
  "./modeling/sketch": "..."
}
```

约束：

- 根 `.` 不再 `export * from './modeling/index.js'`；改为 `export * from
  './modeling/contracts.js'`。这会移除 root 的 runtime 导出，需要 **shared major bump**
  与弃用窗口。
- `sideEffects:false`；子路径只导出 contract，不导出 runtime。
- `@itwin/core-common` 仅保留现有 RPC 契约依赖；不得新增 backend/frontend/native 依赖。
- 旧消费者若确实 import 了 runtime（当前公开仓为 0），必须迁移到 reference 需求
  或改为 backend 生产实现；**不得**把 runtime 放回 shared。

### 4.2 `packages/modeling-reference`（非生产 oracle）

```text
luban-cad/packages/modeling-reference/
  package.json                 # name @luban-cad/modeling-reference；private:true；
                               # exports 子路径；version 独立；不发布
  src/
    index.ts                   # reference barrel（只在测试/harness/对拍使用）
    runtime/
      naming-service.ts
      query-engine.ts
      feature-executor.ts
      param-eval.ts
      config-runtime.ts
      interop-runtime.ts
      security-kernel.ts
      recipe-compiler.ts
      command-journal.ts
      collaboration-kernel.ts
      pdm-planner.ts
      direct-edit-history.ts
      mate-runtime.ts
      assembly-runtime.ts
      gs-runtime.ts
    adapters/
      in-memory.ts             # harness/test 内存 port 适配
  README.md                    # 明确非生产、不发布、不可被产品 import
```

- `private:true`、不进入 GHCR/Release/SBOM/产品镜像。
- 只依赖 `@luban-cad/shared` 的 contract 子路径；不得 import iTwin backend/frontend、
  BIS/briefcase、fs/net/child_process、native/kernel。
- 包内可保留原始文件名的对应关系（便于 diff/追溯）；Phase 3 用 `git mv` 而不是复制，
  避免双份语义。
- 许可/公开分发姿态未决（P2-L1）；本计划不裁决。

### 4.3 `scripts/map-harness`（driver only）

```text
scripts/map-harness/
  corpus/                      # 保留；期望值不得由 reference 反向生成
  corpus-manifest.json         # 保留 hash；Phase 2 不改语料
  lib/harness-runner.mjs       # 保留：corpus 读取/断言基础设施
  lib/gs-protocol.mjs          # 仅保留 crash-worker/fault-injection 夹具；
                               # 语义校验改调 reference
  run-*.mjs                    # 改为 reference driver；只做 case 映射/断言
  run-all.mjs                  # 保留 25-step 结构
```

- **删除/收敛**：`lib/*-service.mjs`、`lib/*-domain.mjs`、`lib/*-engine.mjs` 等
  23,693 行语义候选；Phase 0 必须先逐文件分类“语义重复 vs harness 基础设施”，
  不得把 fault injection/IO 夹具误删。
- harness 不得再实现 naming/query/history/params/command/collaboration/pdm 语义。

---

## 5. 混合模块拆分清单（符号级）

> 拆分的共同规则：**shared 子集不得 import reference**；若 shared 子集需要被移动的
> 辅助函数，必须先把该辅助函数提升为 contract，或随 runtime 一起移动。Phase 0
> 生成符号级依赖扫描，Phase 3 用该扫描作为拆分验收。

| 模块 | 留 shared（contract） | 移 reference（runtime） | 拆分注意 |
|---|---|---|---|
| `config` | 定义/规则/context 类型、`validateConfigDefinition`、`makeConfigContext`、`validateConfigContextShape`、`configDefinitionDigest`、`configContextDigest`、`configCacheKey`、`selectedConfigScalarValue` | `applyConfigRules`、`resolveConfigVisibility`、`resolveConfigInputPropagations`、`ConfigCache`、`executeConfigCommand`、`writebackWithConfig`、`resolveConfiguredReference`、`reuseCompiledConfigResolution`、`projectConfigTree`、`projectConfigBom`、`preflightConfigOverlayRemoval`、`planConfigOverlayCleanup` | `projectConfigTree/Bom` 调 `applyConfigRules`，必须同移；`assembly` 只依赖留 shared 的 context/digest/validator |
| `interop` | 类型/SPI/格式策略、`interopDigestOf`、`validate*`、`assert*`、`evaluateBrepQuery`、`platformIdPrefix` | `IoRegistry`、`createTranslatorBackend`、`ImportExportJob`、`InteropJobPlane`、`PlatformIdAllocator`、`ImportFeatureService`、`OutputRevisionStore`、`ExportService` | `reference-target` 只 import interop 类型；保持 |
| `security` | 权限/ACL/审计/HITL 类型、`validateAuthorizationBoundary`、`deriveActor`、`hasPermission`、`checkWriteLease`、`evaluateQuota`、`evaluateRateLimit`、`computePlanDigest`、`verifyAuditChain`、`validateReceipt` | `SecurityKernel`、`createSecurityKernel` | `agent` import 的 contract 函数保持 shared |
| `recipe` | RecipeDefinition/Value/step、`parseRecipeDefinition`、`computeRecipeHash`、`assertRecipeSandboxData`、`assertRecipeAdmissible`、`computeRecipePlanDigest` | `compileRecipe`、`updateRecipePins` | `agent` 只用声明/哈希/准入契约 |
| `command` | envelope/receipt/journal/undo/changeset 类型、`sessionToken`、`journalTopology`、`compareJournalTokens` | `createCommandJournal`、`createCommandSession` 及全部 submit/preview/undo/redo/group/push/forward-revert/mutate/batch/handoff 函数 | 无 shared 模块依赖 command |
| `collaboration` | session/lease/presence/comment/audit 类型与纯校验、`sessionIpcChannelId`、`sessionUndoOwnerKey`、`isolationOfSession`、`validateCommentAnchor` | `CollaborationKernel`、`createCollaborationKernel` | 无 shared 模块依赖 collaboration |
| `pdm` | changeset/checkpoint/version/restore/fork/where-used 类型、checksum、`verifyChangesetChain`、`verifyCheckpointReadback`、`verifyPdmHistory`、`validateIdRemap` | `createChangesetHistory`、`appendChangeset`、`registerCheckpoint`、`registerNamedVersion`、`resolvePinnedVersion`、`planSchemaMigration`、`planRestore`、`planDuplicate*`、`planForkWithHistory`、`findWhereUsed`、`planDeleteObject` | 校验/哈希留 shared；planner 全移 |
| `direct-edit` | row/undo/receipt 类型、`validateDirectEditRecord`、`isDestructiveDirectEditKind`、`directEditResultDigest`、`toFeatureHistoryRow` | `DirectEditHistory` | 先从 `feature-executor` 抽取 `DIRECT_EDIT_CHANNEL`/`DIRECT_EDIT_IPCS`/`DirectEditIpc`/`HistoryDirectEditRef`/`HistoryInputBinding`/`HistoryRowInit` 到 shared（建议 `history-contract` 或新 `direct-edit-contract.ts`） |
| `mate` | mate/connector/occurrence/DOF/catalog 类型与校验、`makeOccurrencePath`、`createOccurrenceRef`、`computeMateDofBudget`、`validateMateSolveRequest`、`SKETCH_SOLVER_2D_CONTRACT` | `AssemblyIdentityAllocator`、`insertAssemblyOccurrence`、`AssemblyInsertContext`、`planIdentityRemap`、`planInPlaceRestore`、`planDerivedMergeMap`、`createMateAssemblySnapshot` | 状态分配器不得留 shared；`toSolverMate`/`buildMateSolveRequest` 为纯 builder，暂留 shared，P2-M3 复核 |
| `assembly` | occurrence/BOM 读模型类型与投影（`buildAssemblyDocumentReadModel`、`buildAssemblyBom`、`consumeAssemblyBom` 等） | `insertAssemblyPartOccurrence`、`insertAssemblySubassemblyOccurrence`、`AssemblyOccurrenceInsertContext` | 插入 helper 依赖 `AssemblyIdentityAllocator`，必须与 mate allocator 同批移动，否则 shared `assembly` 会 import reference |
| `gs-protocol` | SourceToken/EvalRequest/Manifest/writeback 类型、parser/hash、`compareSourceTokens`、`evaluateGsOutputValidity`、`verifyEvalRequest`、`computeGsQueryResolutionDigest` | `applyWriteback`、`materializeDirtyPorts`、`readConsistent` | 三者为 pure state-transition simulator；边界表原标 shared，P2-M2 由 Owner/ARB 确认 |
| `sketch-ir`（P2-M1） | IR/约束/solve-output 契约、validator、hash | 暂无（若 P2-M1 决定拆分：profile 分类、nesting、solve-output 创建/消费一起移） | 边界表保持 shared；不得在 shared 新增求值逻辑 |

---

## 6. 迁移阶段、验收与回滚

### Phase 0 — 分类 / 边界检查（只读，1–3 天）

**动作**

1. 固化本 JSON 与源快照；生成模块→符号→import 的机器可读 inventory（JSON 已含
   模块级依赖；Phase 0 补符号级）。
2. 审计公开生产 import（已完成基线：214 files / 0 runtime symbol hits），并把
   **私有 backend import 核验**列为 P2-P1。
3. 审计 `scripts/map-harness/lib` 每个文件：语义重复 vs harness 基础设施 vs fault
   injection；产出删除/保留清单。
4. 确认 P2-M1/M2/M3 四组 disposition（sketch-ir、gs-protocol、mate、assembly）。
5. 基线记录：T1-AH `check-modeling-freeze` hash `e074...`；INT 时点（2026-12-06）
   `5d96a8ce...`；modeling 958 tests（T1-AH）/ 1018 tests（INT）；harness
   25/25（full）/24/24（skip-registry）。

**验收**

- T1-AH 分类 JSON 可解析、29 模块、14/11/4 计数一致；INT 时点（2026-12-06） 31 模块（新增 2
  个未分类）；行数/测试数可由命令复现（当前 31 files / 1,018 tests）。
- 未改任何源码/`package.json`/CI/ADR；`git status` 仅新增文档。
- 冻结 hash 未变；无“迁移完成”声明。

**回滚**：删除文档/清册；无代码影响。

---

### Phase 1 — 影子包（`packages/modeling-reference` facade）

**动作**

1. 新建 `packages/modeling-reference`，`private:true`，入口作为 **facade** 重导出当前
   shared 运行时（`reference -> shared` 允许）。先不移动实现，避免双份语义。
2. 包内加一个最小 smoke test：从 reference 入口取 `NamingService`/`QueryEngine`/
   `OrderedHistoryEvaluator` 等，确认可编译/可运行。
3. 生产依赖扫描、shared boundary scan 先以 `--mode audit` 接入 CI（不阻断）。
4. 记录 reference 包在 workspace 依赖图中的位置；**不加入任何生产包**。

**验收**

- `pnpm --filter @luban-cad/modeling-reference build/test` 通过。
- 生产依赖图（web/editor/viewer）无 reference 边；shared 无 reference import。
- T1-AH 时点现有 shared 29 modules/958 tests 不变（INT 时点（2026-12-06）
  31 modules/1018 tests；2026-12-07 DOCS-CLEAN3 当前 34 files/1236 tests、
  shared 47/1620）；freeze hash 随当前 33 模块为 `35b19c43...`（DOCS-FINAL 时点
  `c62d1a58...`、FIX3 时点 `4f3139ef...`、INT 时点 `5d96a8ce...`）。
- harness 仍跑旧 lib（Phase 2 才切换）。

**回滚**：删除新包与 workspace 条目；shared 完全未动。

---

### Phase 2 — harness 改用 reference（消灭第三套语义）

**动作**

1. map-harness 的 `run-*.mjs` 改为 import reference（构建后的 ESM `dist/` 或稳定
   workspace 链接）；corpus/fixture/期望值**不改**。
2. 按 Phase 0 清单删除/收敛 `lib/*-service.mjs` 等语义重复实现；保留
   `harness-runner.mjs`、corpus 读取、断言、crash-worker/fault-injection 夹具。
3. 增加 `G-HARNESS-SINGLE`：禁止 harness 本地出现 service/domain/engine 语义；
   run-*.mjs 只允许 reference + harness 基础设施。
4. 记录 `corpus-manifest.json` hash；不得用 reference 反向生成期望值。

**验收**

- `run-all.mjs` **25/25**（full）；CI `--skip-registry` 24/24；23 suites/311 cases
  结果与切换前一致。
- `lib/` 不再含 naming/query/history/... 语义实现；仅剩 driver/夹具。
- shared 未动；无 production -> reference 边。
- corpus manifest hash 未变；无 golden 重写。

**回滚**：恢复 Phase 2 前的 `lib/`/driver 版本；corpus 未动；shared 未动。

---

### Phase 3 — 删除 shared 运行时，拆 freeze/bundle

**动作**

1. 用 `git mv` 把 4 个 runtime 模块与 11 个 mixed 模块的 runtime 子集移入
   `modeling-reference`；reference 不再 facade，改为本地实现 + import shared contract。
2. 先做依赖抽取：
   - `feature-executor` → shared：`DIRECT_EDIT_*`、`HistoryRowInit` 等；
   - `config`：`projectConfigTree/Bom` 与 `applyConfigRules` 同移；
   - `mate` + `assembly`：`AssemblyIdentityAllocator`、`insertAssemblyOccurrence`
     与 assembly 的 insertion helper 同批移 reference，避免 shared→reference；
   - `reference-target`：保持只 import shared 的 interop/mate/gs contract 子集。
3. shared 生成 `src/modeling/contracts.ts`；删除 `modeling/index.ts` 的 runtime
   `export *`；root `src/index.ts` 改为只导出 contract barrel。
4. `package.json` 加 `exports` 子路径、`sideEffects:false`；shared **major bump**
   （1.0.0 → 2.0.0）；提供弃用说明。
5. freeze 拆分：
   - `docs/architecture/shared-contract-freeze.json`（`modeling-contract/2`，
     contract-only entry/modules/hash）；
   - `docs/architecture/modeling-reference-freeze.json`（reference entry/modules/hash，
     `reference-only`）；
   - `scripts/check-modeling-freeze.mjs` 改为 dual-manifest 或拆成两个脚本；
     现有 8/8 tests 更新。
6. contract bundle v2（见 §8）；CI 依赖门禁从 audit 切 enforce。

**验收**

- shared export 扫描：0 runtime class/factory/allocator；`@luban-cad/shared` 根导出
  不含 modeling runtime。
- shared contract tests 全绿（数量会低于 T1-AH 的 958 / INT 的 1018；以拆分后
  contract 测试清单为准）；reference runtime tests 全绿；原测试文件的用例总数仍可
  对账（958/1018 或明确
  拆分为 shared+reference 之和）。
- `apps/web`、`packages/editor/*`、`packages/viewer` build/test 全绿；生产依赖图
  无 reference。
- `check-shared-contract-freeze` + `check-modeling-reference-freeze` 通过；
  `check-contract-bundle --mode ci` 通过（clean commit 后 release 模式另行）。
- `run-all` 25/25；harness 仍无本地 service。

**回滚**

- 回到 Phase 2 tag：runtime 文件回到 shared、reference 回到 facade、freeze/bundle v1；
  依赖门禁回 audit。**不得**把 reference 复制回 shared 作为长期方案。
- 若 shared 已发布 2.0.0，不能把 runtime 重新放进 shared；只能 pin 1.x 或通过
  backend 生产实现满足需求。

---

### Phase 4 — 真实 RPC/backend conformance gate

**动作**

1. 用同一 corpus 经真实 RPC → private MS → backend/GS/kernel（按 case）执行；
   对拍 `status`、diagnostic codes、resolution/plan digest、receipt status、
   affected IDs、error class。
2. 首批 10–15 个代表接口（与 `SHARED-RUNTIME-BOUNDARY` §9.1 对齐）：Sketch v2、
   Extrude（blind/up-to-face）、Fillet（持久边）、Hole、Pattern、Transform、Plane、
   Query Variable、Direct Edit、ordered history、preview vs commit、command
   幂等/stale base、undo/redo group、config overlay、selection/query fail-closed。
3. 输出脱敏 conformance report：case 名、状态、hash、稳定错误码；不含私有路径/
   源码/native 证据/客户数据。
4. 夜间/发布门接入 `G-REALSTACK`；差异 stop-the-line。

**验收**

- 代表 case 语义差异 0；未覆盖路径明确列出，不得写“full parity”。
- report 记录 contract bundle、reference commit/hash、corpus manifest hash、
  三仓 commit-set。
- 无 reference 进入生产依赖/发布清单。

**回滚**

- conformance 失败：停止新功能扩展，修 backend/reference/corpus；不得改 corpus
  掩盖差异，不得把失败记 PASS。
- reference 本就不在生产；backend 不受 reference 版本回滚影响；只 pin 上一
  reference/corpus 版本。

---

## 7. 依赖门禁（CI）

> 建议新增脚本（名称可调整；本计划不修改 CI）：
> `scripts/check-shared-runtime-boundary.mjs`、
> `scripts/check-reference-isolation.mjs`、
> `scripts/check-harness-single-model.mjs`；与现有 freeze/bundle 检查组合。

| Gate | 检查 | 通过 | 失败动作 | 生效阶段 |
|---|---|---|---|---|
| `G-SHARED-PURITY` | shared `package.json` + TS import graph：不得 import reference/backend/native/fs/net/child_process | 无禁止边 | CI fail | Phase 1 audit；Phase 3 enforce |
| `G-SHARED-CONTRACT-ONLY` | shared export allowlist：无 runtime class/factory/allocator/planner/cache | 仅 contract 符号 | CI fail | Phase 3 enforce |
| `G-REFERENCE-ORACLE-ONLY` | reference `private:true`、不发布、只在 harness/test 依赖图 | 无生产边 | CI fail | Phase 1 audit；Phase 3 enforce |
| `G-REFERENCE-PURITY` | reference 只 import shared contract；无 iTwin backend/frontend、BIS/briefcase、kernel/native、fs/net | 无禁止边 | CI fail | Phase 3 enforce |
| `G-PROD-NO-REFERENCE` | web/viewer/editor/BFF（及 backend 配置清单）不得出现 `@luban-cad/modeling-reference` 或相对路径 | 0 命中 | CI/发布 fail | Phase 1 audit；Phase 3 enforce |
| `G-HARNESS-SINGLE` | `scripts/map-harness/lib` 无 service/domain/engine 语义；run-*.mjs 只 import reference + harness 基础设施 | 无本地语义 | CI fail | Phase 2 enforce |
| `G-CORPUS-FREEZE` | corpus manifest/hash 未变；期望值不由 reference 生成 | hash 匹配 | 拒绝 | Phase 2 |
| `G-SHARED-FREEZE` / `G-REFERENCE-FREEZE` | 两个冻结 manifest 导出面 hash | 匹配 | 拒绝未配对变更 | Phase 3 |
| `G-CONTRACT-BUNDLE` | bundle v2 与源码一致；未知高版本 fail-closed | 相等 | 发布拒绝 | Phase 3 |
| `G-REALSTACK` | 真实 RPC/backend 对拍 | 代表 case 语义一致 | stop-the-line | Phase 4 |
| `G-RELEASE-MANIFEST` | 产物记录 contract bundle/corpus/reference provenance（reference 不作为产品 artifact） | 可追溯 | 发布拒绝 | Phase 3/4 |

扫描实现建议：不新增第三方依赖；用 Node 解析 `package.json` + TS `import`/`export`
语句（或复用 workspace TypeScript parser），生产包集合从 `pnpm-workspace.yaml` 与
根 `package.json` 读取，reference 包加入显式 deny list。release manifest 检查不得
只读 JSON，还要扫描构建产物/镜像标签。

---

## 8. Freeze、contract bundle 与发布列车

### 8.1 modeling freeze 拆分

当前 `check-modeling-freeze.mjs` 是一个 manifest / 一个 entry / 33 modules（2026-12-07；
INT 时点 31；T1-AH 为 29），
hash recipe 为 `typescript-modeling-module-export-token-stream/v1`，`scope` 固定
`shared-only`，`authorizes.rpc/backend/release=false`（见脚本）。

Phase 3 建议：

```text
docs/architecture/shared-contract-freeze.json
  contractVersion: "modeling-contract/2"
  entry: luban-cad/packages/shared/src/modeling/contracts.ts
  modules: <contract-only>
  scope: "shared-contract-only"
  sourceHash: sha256:...

docs/architecture/modeling-reference-freeze.json
  contractVersion: "modeling-reference/1"
  entry: luban-cad/packages/modeling-reference/src/index.ts
  modules: <reference runtime>
  scope: "reference-only"
  private: true
  sourceHash: sha256:...
```

- 现有 `check-modeling-freeze.mjs` 的 module discovery 默认限制在 entry 目录内；
  拆成两个独立 entry 后分别运行，不能用一个 manifest 混装 contract/runtime。
- 现有 8/8 `check-modeling-freeze.test.mjs` 需更新/拆分；`--update` 仍不得在 CI 运行。
- `modeling-contract/1` 到 `modeling-contract/2` 是 breaking 冻结面变更；旧 bundle
  消费者必须同批升级。

### 8.2 contract bundle v2

当前 `docs/contracts/contract-bundle.json` `schemaVersion=1`、`bundleVersion=
contract-bundle/1`，`modeling` 节点混合 contract/runtime。Phase 3 建议：

```json
{
  "schemaVersion": 2,
  "bundleVersion": "contract-bundle/2",
  "modeling": {
    "sharedContract": { "contractVersion": "modeling-contract/2", "entry": "...", "modules": [...], "sourceHash": "sha256:..." },
    "reference": { "contractVersion": "modeling-reference/1", "entry": "...", "modules": [...], "sourceHash": "sha256:...", "private": true },
    "corpusManifestHash": "sha256:..."
  }
}
```

- `scripts/contract-bundle-core.mjs` / `check-contract-bundle.mjs` 必须 bump
  schema/bundle 版本并 fail-closed 拒绝未知更高版本；不能在 v1 结构里静默塞新字段。
- `generate-contract-bundle.mjs` 仍只读源码，不访问网络/npm/docker/native；生成前
  两个 freeze 都必须匹配源码。
- `source.dirty=true` 的 dev bundle 不能被 release 模式接受；Phase 3 验收必须在
  clean commit 上重生成。**2026-12-07 DOCS-CLEAN3：clean commit `0e04e95d…` 上
  已重生成 `15c234d9…`（ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push
  （HEAD=origin=06cb818307）、未 release）；DOCS-CLEAN 的
  `728ae63aab`/`a59829b6…` 为历史。**

### 8.3 release manifest / 发布列车

- **shared 版本**：移除 root runtime 导出是 breaking；建议 `1.0.0 → 2.0.0`。
  当前 bundle 记录 shared 1.0.0 与 RPC **1.88.0**（ADR-MAP-16 DRAFT；1.87.0 为
  历史）不同步；版本列车策略本就是 Owner 决策，本计划不改变 RPC/IPC 版本。
- **RPC/IPC/schema**：不 bump。D-06 A 是包边界迁移，不是 RPC 契约变更；`FeatureOp`
  仍是唯一公共写管线（P0-05）。
- **backend**：私有 MS 继续消费 `@luban-cad/shared`（contract）；**不得** import
  reference。shared major bump 后 backend 必须同批重建 link/产物；发布 manifest
  记录新 bundle。
- **web/editor/viewer**：按 shared → editor → viewer → web 顺序重建；root 导出变小，
  build 应通过；新增 `./modeling/*` 子路径可逐步采用。
- **reference**：不发布、不进镜像/Release/SBOM 产品部分；只在 conformance report
  记录 commit/hash。若将来决定发布/开源，需另立 ADR/Legal（P2-L1）。
- **release manifest**：记录三仓 commit-set、contract bundle v2、corpus hash、
  image/artifact digest；reference 仅作为测试/对拍 provenance，不能作为产品 artifact。
- **verify-stack / contract gate**：更新期望的 bundle 版本；release 模式仍要求
  clean source；失败不得用 `--update` 掩盖。

---

## 9. harness 第三套模型收敛

### 9.1 实测

| 项 | 实测 |
|---|---:|
| `scripts/map-harness/lib/*.mjs` | 24 files / **24,098 lines** |
| 语义候选（service/domain/engine/protocol） | 23 files / **23,693 lines** |
| harness 基础设施（`harness-runner.mjs`） | 405 lines |
| 语料/runner | 23 suites / 311 cases；docs 记录 full 25/25；本轮实测 `--skip-registry` 24/24 |

### 9.2 收敛规则

1. **保留**：corpus/fixture、期望值、`validate.mjs`、`harness-runner.mjs`、
   `run-*.mjs` 的 case 映射与断言、crash-worker/fault-injection（仅作为进程夹具）。
2. **删除/替换**：`naming-service.mjs`、`query-engine.mjs`、`history-service.mjs`、
   `param-service.mjs`、`command-service.mjs`、`config-service.mjs`、
   `interop-service.mjs`、`mate-service.mjs`、`security-service.mjs`、
   `sketch-domain.mjs`、`pdm/migration-service.mjs` 等语义实现；改为调用 reference。
3. **不删除**：`gs-protocol.mjs` 的 crash-worker 部分（用于 fault-injection）；
   其语义校验改 reference。
4. **不反向生成**：期望值来自 ADR/Onshape 规范/真实内核证据，不得由 reference
   运行结果生成；corpus manifest hash 作为门禁。
5. **单一性**：Phase 2 后 harness 只允许 import reference + 基础设施；本地出现
   第二套 allocator/evaluator/planner 即 CI fail。

### 9.3 与 shared 的关系

- Phase 2 前：reference 是 shared runtime 的 facade，harness 仍可跑通；shared 仍是
  唯一实现。
- Phase 3 后：reference 是唯一 oracle 实现；shared 只留 contract；harness 不 import
  shared runtime。
- 任何阶段：harness PASS 只证明合成参考模型满足 corpus，**不是产品/真栈/Gate 证据**。

---

## 10. 风险、P2 与未决项

| ID | 事项 | 影响 | 建议/状态 |
|---|---|---|---|
| P2-M1 | `sketch-ir` 的 profile/solve/output 纯算法是否拆 reference | 边界表标 shared；若冻结在 contract 会扩大契约面 | Phase 0 由 Owner/ARB 决定；本计划暂留 shared，不新增求值逻辑 |
| P2-M2 | `gs-protocol` 三个 state-transition simulator 是否拆 | 边界表标 shared；拆分更符合 D-06 A 契约-only | 建议拆；Owner/ARB 确认 |
| P2-M3 | `mate` allocator/planners 与 `assembly` insertion helper 拆分 vs 边界表“shared” | 状态 allocator 不能留 shared；assembly 插入 helper 依赖它 | 建议同批拆；solver builder 暂留，随 3D solver ADR 复核 |
| P2-P1 | 私有 backend 是否 import shared modeling runtime | 若有，移除 root 导出会破坏生产 | **静态核验通过（2026-12-06）：源码/dist/artifact 0 处 modeling runtime symbol 导入；clean commit 复跑待办。** 复跑前不得删除 shared root runtime 导出；backend 不得 import reference |
| P2-H1 | harness 23,693 行语义候选逐文件分类 | 误删 fault-injection/IO 夹具 | Phase 0 产出保留/删除清单 |
| P2-C1 | corpus 期望值 authoring/review 归属 | oracle 自证会失真 | 指定 owner；期望值不得由 reference 生成 |
| P2-R1 | 真实 RPC/backend conformance 未运行 | 无法宣称语义一致 | Phase 4；报告脱敏；差异 stop-the-line |
| P2-F1 | freeze 工具多 manifest | 单 entry 假设会阻止拆分 | 拆脚本 + 更新 8/8 tests |
| P2-B1 | contract bundle v1 混装 contract/runtime | 版本/发布不可追溯 | v2 schema；release 模式 clean commit |
| P2-L1 | reference 许可/公开分发 | 公共仓代码可读；生产分发未定 | Owner/Legal 另案；本计划不裁决 |
| P2-S1 | shared major bump/弃用窗口 | 旧消费者可能 import runtime | 公开仓实测 0；仍要发弃用说明与 codemod/窗口 |
| P2-T1 | CI 运行时间 | reference + harness + 真栈成本 | reference 单测进 PR；真栈夜间/发布门 |
| P2-O1 | 本计划与 `SHARED-RUNTIME-BOUNDARY` §6 的差异 | 四组 disposition（sketch-ir/gs-protocol/mate/assembly）未签 | Phase 0 记录 Owner/ARB 确认，不默认生效 |

**高风险总结**：

1. **私有 backend import 核验**（P2-P1）：sanitized 静态扫描已通过（0 处 modeling
   runtime symbol 导入，2026-12-06），但 **clean commit 复跑仍待办**；复跑前不得删除
   shared root runtime 导出。
2. **拆分造成 shared → reference 反向依赖**：`direct-edit`/`config`/`mate`+`assembly`/
   `reference-target` 必须在 Phase 3 前做符号级抽取；否则迁移会引入禁止边。
3. **harness 切换的语义漂移**：corpus 期望值不可改；必须逐 case 对拍。
4. **冻结/bundle 版本列车**：shared major、freeze v2、bundle v2、release manifest
   必须同批；不能只改一处。
5. **oracle 独立性**：reference 与 backend 仍是两套代码；D-06 A 的真实 conformance
   gate 是唯一收敛机制，不能以单测替代。

---

## 11. 不宣称

- 不宣称 `modeling-reference`、shared 拆分、任何代码移动、harness 单一化或
  conformance gate 已执行；
- 不宣称 73,559 行已迁移、958 tests（T1-AH；INT 1018）已重分配、三套语义已消除；
- 不宣称共享/生产/真实栈/StandaloneDb 证据存在；本任务未运行真实栈；
- 不宣称 RPC/IPC/schema/BIS 已变更，或 backend 已接 reference/engine；
- 不宣称 G0/G1/Stage 1、发布、多用户、HA/DR、Onshape parity 有任何变化；
- 不宣称 D-06 A 之外的新决策已批准；P2-M1/M2/M3 仍需 Owner/ARB 确认；
- 不宣称本计划是实现授权；任何 Phase 1+ 动作仍需 AIRR/ADR、版本 bump、双端同发布
  与真栈证据。

---

## 12. 附：配套 JSON 的机器可读约定

`docs/architecture/shared-runtime-module-classification-2026-12-06.json`：

- `schemaVersion: 1`；`kind: "shared-runtime-module-classification"`；`status:
  "planning-only; not approval, not implementation authorization, not executed"`。
- `modules[]`：每项含 `id/path/category/target/split/lineCount/testCount/risk/
  sharedSurface/referenceSurface/extractToShared/dependencies/runtimeIndicators/
  notes/acceptance`。
- `measuredStats`：行数/测试/freeze/harness/生产 import 扫描实测值。
- `openItems[]`：P2/未决项。
- 重复生成方式：Phase 0 用同一统计命令重算 `lineCount`/`testCount`，并运行
  `node scripts/check-modeling-freeze.mjs` 与
  `node scripts/map-harness/run-all.mjs --skip-registry` 核对基线。
