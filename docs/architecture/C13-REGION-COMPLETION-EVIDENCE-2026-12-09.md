# C13 Region 完成门证据：lineage root transfer + 批次级共享顶点移动 + 真栈/undo/冷开（2026-12-09）

> 状态：**Default-off implementation + isolated true-stack evidence；不是
> ADR/CCB 批准、不是 O-14 已签字、不是产品启用、不是 Region/共享顶点/C13 完成、
> 不是 1:1。** 生产 closed conic Region 默认仍 fail-closed；`sketchConic`
> capability 仍 gated；无发布。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 实现依据（语义提案，非批准）：`DECISION-PROPOSAL-ROOT-TRANSFER-2026-12-09.md`；
> ADR 草案：`ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md` §4.4.1/§12 O-14；
> Owner 方向：`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`（默认 off、证据/CCB/HITL
> 不变）。

---

## 1. 实现范围

### 1.1 Shared additive op（public）

- 新增 `SketchEditOpV2.transferVertexLineage`：

  ```ts
  { kind: "transferVertexLineage"; opId: string;
    vertexId: SketchVertexId; newOwnerEntityId: SketchEntityId }
  ```

- `v2-fields.ts`：`SKETCH_EDIT_OP_KEYS` 白名单 +
  `transferVertexLineage: ["kind","opId","vertexId","newOwnerEntityId"]`；严格
  parser 复用 canonical sketch vertex / stable entity ID 校验与既有 duplicate
  `opId` 检测；unknown key / missing field / 非法 ID / duplicate opId 均 fail-closed。
- `interfaceVersion` **保持 1.90.0**（未发布列车 scope 扩大；CCB 需签收，未 bump
  1.91）。capability/feature manifest 本切片未改。
- shared 测试新增：合法 round-trip、缺 `vertexId`/`newOwnerEntityId`/`opId`、
  unknown key、非法 ID、重复 `opId`。

### 1.2 私有批次语义（modeling-server，默认 off）

`SketchDesignEditBatch.ts` / `SketchV2Rpc.ts` / `SketchDesignPersistence.ts`：

- **transferVertexLineage**：
  - `newOwnerEntityId` 必须是该顶点既有 co-owner（精确匹配 `sharedOwners` 条目，
    且实体 `vertexIds` 含该顶点）；新 root 的 `role` 取该 co-owner 的精确持久
    role（含 `{controlPoint:0}` 这类对象 role）。
  - 旧 root 变为 co-owner（保留原 role），`sharedOwners` 按 `entityId` code-unit
    升序重排；不移动几何/`nominal`，不产生新 ID，`idMap` 为空。
  - 转移到当前 root → `sketch/invalid-value` + reason
    `lineageAlreadyOwnedByEntity`（不静默 no-op）。
  - 未知顶点 → reason `missing`；被同批更早 merge tombstone → reason
    `tombstoned`；未知实体 → `unknownEntity`；非 owner → `notAnOwner`。
    失败携带 `opIndex`/`path`（RPC 失败再回填 `opId`）。
  - 同批有序：先 transfer 再 `deleteEntity` 旧 root；`deleteEntity` 的既有 root
    检查保持（先删 root 仍 `lineageRootDeleteRequiresTransfer`）。批次全有或全无。
  - 内部 `sketch/invalid-value` 只映射到既有公共码 `sketch/edit-batch-invalid`；
    不新增公共错误码。一次 `applySketchEdit` = 一个 design EditTxn + 一个
    CommandJournal 事件；`sketchRevision` +1、`designHash` 变化。
- **批次级共享顶点移动**：
  - 单条 `updateEntity` 移动 shared vertex 的默认拒绝保留。
  - 实现为延迟校验：批内记录每个 owner 的 role 派生 nominal；全部 op 后在
    materialize 前校验。仅当该顶点最终 **所有** 存活 owner 都被本批 update 且
    role 派生 nominal 在 `geometricClosureTolerance` 内一致时才允许；vertex row
    只写一次最终 nominal。
  - 缺 owner / role 无法派生 → `sharedVertexMoveIncompleteBatch`；位置不一致 →
    `sharedVertexMovePositionMismatch`；只有单个 owner 更新（默认场景）→
    `sharedVertexMoveRequiresExplicitOp`；同批新实体附着到被移动顶点也按
    incomplete 拒绝。失败整批零写，无半移动。
  - 不改 `ownerEntityId`，不新增第二套顶点 CRUD，不改 output/extractor 语义。
- 持久化层 union 增内部 `sketch/invalid-value`（仅 reason 载体），保持类型闭合。

## 2. 验证结果（实际命令与计数）

### 2.1 Shared（public）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/rpc/sketch-v2-rpc.test.ts` | **35/35 PASS** |
| `corepack pnpm@10 run test` | **57 files / 1978 tests PASS**（工作树含其它并行切片；基线 56/1939） |
| `corepack pnpm@10 run build`（tsc） | PASS |
| `eslint`（changed files） | PASS |

### 2.2 私有（modeling-server，默认 off）

| 命令/范围 | 结果 |
|---|---|
| `vitest run src/feature/SketchDesignEditBatch.sharedVertex.test.ts` | **24/24 PASS**（T1–T9；含 transfer/role/排序、transfer+delete、零写、全 owner 移动、缺 owner、位置不一致、新附着 owner、跨批半移动） |
| RPC/persistence/solverPort/conicRho/restamp/output 6 文件 | **129/129 PASS** |
| `vitest run src/feature/SketchDesignPersistence.test.ts` | **32/32 PASS**（含 transfer+delete 的 revision/hash/journal） |
| `pnpm run build`（tsc） | PASS |
| `eslint`（changed files） | PASS |
| `vitest run`（全量） | **365 files passed + 1 skipped；4473 passed + 1 expected fail + 24 skipped，0 failed** |

### 2.3 隔离真栈（C13 canary，test-only）

隔离端口 29100/29110/29111/29112（web 15314）；未触碰 live
5300/5301/5400/5401/5402/10500，未使用 292xx。栈从当前工作树源码启动，运行后
已停止并验证端口全空、无残留 worker 进程。

MS flags（证据 JSON 内）：`RPC_SKETCH_V2_MODE=enforce`、
`RPC_V2_FIELDS_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
`SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`
（test-only）、`SKETCH_V2_OUTPUT_UNDO_GROUP=on`（test-only）、
`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`。

**结果：240 checks / 0 failures PASS**（evidence
`c13-region-completion-20261209.json`，位于仓外 canary 根目录）。

覆盖与结果：

- conic+line 通过 `createEntity.vertexAttachments` 共享 conic 的 start/end 顶点，
  **extractor v3** 产出恰好 1 个 closed Region；持久 `RegionId`
  `lbid_2fc6163923a0db7922fec493d2c48c63`，signature 为
  `sketch-region-signature-v1:{...}`（identity-first token set），loops=1。
- merge（point owner 并入共享 end 顶点，三 owner）后 RegionId/signature 不变；
  输出 revision 前进。
- 全 owner 同批移动（conic + closing line + point）到同一 nominal 成功；vertex
  row 唯一、nominal 唯一；RegionId/signature 不变；输出 revision 前进。
- 单 owner 移动、缺 owner 的不完整移动：均 `sketch/edit-batch-invalid` 零写；
  design head + output record 不变（RPC 层；内部 reason 由单元测试断言）。
- transfer 两个 shared vertex 的 root 给 closing line，再同批删除旧 root conic：
  成功，revision/hash/journal 前进（14→15；journalSeq 44→45）；删除后 loop 打开，
  Region 从 output 移除。
- **一次 undo** 精确恢复 pre-transfer design head 与 output record（含同一
  RegionId/signature）；**redo** 重新落地 post-delete head/output 且无 Region；
  再 undo 恢复。undo/redo 均 1 步（`SKETCH_V2_OUTPUT_UNDO_GROUP=on`）。
- **cold reopen**：design head、conic identity、output record byte-identical、
  closed Region identity 一致。
- 失败批零写：design head + output record 均不变。
- 首轮真栈曾出现 2 个 harness 级失败并已如实修正（未放宽产品断言）：
  1) conic entity-level tangent 的公共错误文本改为“candidate design fails the
     strict v2 parser”，断言改为同时要求 `sketch/edit-batch-invalid` 与结构化
     `sketch/unsupported-binding`（conic/unsupported）诊断，更强而非更弱；
  2) 首版第三 owner 用共端 line，造成 profile 顶点 3 条 incident edges，
     extractor 正确 `sketch/profile-branching` fail-closed 并保留旧 output；
     改用 point owner（不产生 profile edge）后场景成立。这两个都是测试场景
     错误，不是产品行为放宽。

### 2.4 C13 产品注册 UI 真栈 e2e（test-only build）

`powershell -NoProfile -File scripts/e2e-sketch-v2-conic-tool.ps1`（独立 Vite
:15314，隔离 Hub/MS/WA/Azurite；未触碰 live 栈）：

| cell | 结果 |
|---|---|
| `SKETCH_V2_CONIC_UNDO=on`（grouped one-undo） | **2 expected / 0 unexpected / 0 flaky**，67.3s |
| `SKETCH_V2_CONIC_UNDO=baseline`（flag-off 两步 undo） | **2 expected / 0 unexpected / 0 flaky**，69.6s |

spec 断言 **product registration 生效**（enforce build 下产品路径已注册
`Sketch.Conic`）且 **`sketchConic` capability 仍 gated**；未修改任何产品断言。
runner 仅把静态 evidence 元数据从旧的“registration=off”更正为
“enforce-gated（capability stays gated）”。

### 2.5 private 全量

`vitest run`（working tree）：**365 files passed + 1 skipped（366）；4473 passed
+ 1 expected fail + 24 skipped，0 failed**。本切片新增 sharedVertex 5 个用例与
persistence 1 个用例；未修改 K10 文件与 `feature-manifest-runtime.ts`。

### 2.6 契约列车

- `interfaceVersion` **1.90.0 不变**。
- `node scripts/check-contract-freeze.mjs --update` → `contract-freeze.json` 更新。
- `node scripts/check-rpc-validator-freeze.mjs --update` → `rpc-validator-freeze.json`
  更新（`v2-fields.ts` token stream 变化）。
- `node scripts/check-modeling-freeze.mjs` → PASS（modeling 导出面未变）。
- `node scripts/generate-contract-bundle.mjs` + `check-contract-bundle.mjs --mode ci`
  → **PASS**（dirty 警告，允许）。
- `--mode release` → **FAIL**，仅因工作树 dirty（如实记录；非版本/哈希漂移）。
  CCB 未签字、未发布。

### 2.7 Native 诚实说明

- Region 的闭环分类/提取/签名全部在 **TS 服务端**（extractor v3）；本切片没有
  新增几何内核调用。
- v2 求解走真实 solver worker：隔离栈中观察到 `SolverWorkerMain` 子进程
  （`--import tsx`），该 worker 加载真实 native `slvs.node`；求解身份/worker port
  校验未放宽。
- undo/redo/BIS 探针、design parser、output record 写入均无 ACIS/TrueForm 参与；
  本切片不声称任何 native 分类、内核或性能证据。隔离栈的 legacy
  `LUBAN_SOLVER_MODE=in-process` 仅是其 v1 运行时配置，v2 路径使用
  `SKETCH_V2_SOLVER_MODE=worker`。

## 3. 未完成 / 仍阻塞

- `splitVertex` 按 ADR §4.3 后置，未实现；C13 闭环 Region 不依赖它。
- 跨 feature `PersistentRef` preflight（写事务前枚举引用并返回可读冲突）未实现；
  现有 `sketch/tombstoned-id` / `sketch/stale-binding` fail-closed 保持。
- UI 拖动/选择/预览接入未做；批次移动仅服务端语义 + 真栈 RPC 证据。
- Region capability 未翻转；生产 closed conic Region 默认仍
  `sketch/output-unsupported-entity`/fail-closed；无产品启用、无 v1 回退。
- O-14 / 语义提案未获 Owner/ARB 签字；CCB 未签收 1.90.0 scope 扩大；无 release。
- 大 loop/性能、跨仓 artifact 冒烟未跑。
- 不宣称 C13/Region/共享顶点/merge 已完成、不宣称 1:1 或 Gate 变化。

## 4. 变更文件

Public：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/rpc/sketch-v2-rpc.test.ts`
- `docs/architecture/contract-freeze.json`
- `docs/architecture/rpc-validator-freeze.json`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`
- `scripts/e2e-sketch-v2-conic-tool.ps1`（仅 evidence 元数据/头注更正）

Private（modeling-server，相对路径）：

- `src/feature/SketchDesignEditBatch.ts`
- `src/feature/SketchDesignEditBatch.sharedVertex.test.ts`
- `src/feature/SketchDesignPersistence.ts`
- `src/feature/SketchDesignPersistence.test.ts`
- `src/feature/SketchV2Rpc.ts`
- `scripts/run-c13-conic-real-stack.mts`（true-stack 场景扩展 + 租约续期）
- `docs/canary/c13-conic-20261209/harness/stack.mjs`（test-only flags：
  `SKETCH_V2_SHARED_VERTEX_REGIONS`、undo-group 双开关）

未修改：K10 文件（`src/sketch/FitSplineA1*`、
`SketchFitSplineA1WorkerConformance.test.ts`、`SketchSolveWorkerPort.ts`、
`SolverRuntime.ts`、`scripts/k10-*`、`docs/canary/k10-fitspline-20261209/`）、
`feature-manifest-runtime.ts`、`docs/README.md`、`V2-ONLY-EXECUTION-PLAN`、
`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN`。
