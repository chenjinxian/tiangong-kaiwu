# C4 v1→v2 草图迁移 RPC 实现证据（2026-12-09）

> 状态：**Default-off additive RPC implementation evidence；不是 Web UI、不是真实用户
> 数据迁移、不是发布、不是 CCB 签收、不是 Gate/Stage 证据。**
> 本切片只做 shared additive RPC + 私有 handler + 隔离真栈证据；Web UI 属下一波。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。未 commit/push/publish；真实用户数据未触碰。

---

## 1. 范围与结论

Owner 2026-12-09 决策（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）：C4 实现
可映射迁移 + X-30 recreate-only；先 inventory/dry-run/report，后 HITL 迁移；
真实用户数据迁移须备份/确认/回滚。私有 default-off migration 服务此前已存在
（`C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`），缺 RPC。

本切片交付：

1. `LubanFeatureRpcInterface` 三个 **additive** 方法：
   `getSketchV2MigrationReport` / `applySketchV2Migration` / `verifySketchV2Migration`；
2. shared 严格 DTO/parser（own-data、unknown-key、reportHash 形状、`confirm:true`）；
3. 私有 RPC handler：`SKETCH_V2_MIGRATION_RPC=off|on`（默认 off）、session/ACL/
   写租约/文档版本门、稳定错误映射、零写 report/verify、per-sketch EditTxn apply、
   幂等/已编辑拒重迁；
4. 隔离真栈证据：**75 checks / 0 fail**（off/on、HITL、幂等、verify、
   迁移后编辑生成 output/Region、cold reopen、CLI plan/apply/verify/rollback）；
5. 契约 freeze/validator freeze/bundle 重生成：`--mode ci` PASS，
   `--mode release` 仅因 dirty FAIL（如实记录）。

**未完成/不宣称**：Web UI 未做（下一波）；未迁移任何真实/用户文档；迁移本身只写
设计事实（不生成 SketchOutput/Region，C3 职责）；无提交/发布；CCB 未签收 1.90.0
scope 扩大。

---

## 2. RPC 形态（public shared）

### 2.1 方法与版本

| 方法 | 签名 | 语义 |
|---|---|---|
| `getSketchV2MigrationReport` | `(iModelKey, partStudioId?, sessionId?)` | 只读 dry-run 报告：分类计数（mappable/needs-review/recreate-only/already-v2）、稳定 items、`reportHash`、tool/version；零写 |
| `applySketchV2Migration` | `(iModelKey, request, sessionId, partStudioId?)` | HITL 提交；`request = {reportHash, confirm:true, scope?: "mappable"\|"recreate-only"}`；每草图一个 EditTxn；只写 mappable |
| `verifySketchV2Migration` | `(iModelKey, request, sessionId, partStudioId?)` | 只读回读校验；`request = {reportHash}`；不生成 output/Region |

- `interfaceVersion` **保持 1.90.0，不二次 bump**。1.90.0 是**未发布列车**；本批以
  “同一列车扩大 scope”落地，头注与矩阵记录 CCB 需签收扩大的 1.90.0 scope。
  握手语义不变：1.89 backend 不能服务 1.90 web；1.90 backend 可服务 1.89 web。
- 方法命名与 C4 词表一致；`reportHash` 是 `sha256:<64 lowercase hex>` 的内容派生
  确认令牌（排除 `generatedAt`/`reportId`），不是安全/防篡改证明。
- 报告是**文档级**（全部草图行）；`partStudioId` 是 scope 提示：必须解析到本文档的
  Part Studio 分区，否则 `sketch/invalid-request`；当前**不缩小**报告/提交范围
  （与受支持 CLI 路径一致）。此限制写入方法 JSDoc。

### 2.2 DTO 与严格 parser

`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`：

- `SketchMigrationReport` / `SketchMigrationSketchReport` / `SketchMigrationReportItem` /
  `SketchMigrationReportCounts` / `SketchMigrationSketchCounts`；
- `SketchV2MigrationApplyRequest` / `SketchMigrationApplyResult` /
  `SketchMigrationApplySketch`；
- `SketchV2MigrationVerifyRequest` / `SketchMigrationVerifyResult` /
  `SketchMigrationVerifySketch` / `SketchMigrationVerifyOutput`；
- `SketchMigrationErrorCode`（复用既有 `sketch/*`，仅新增显式要求的
  `sketch/migration-disabled`）、`SketchMigrationScope`。

`luban-cad/packages/shared/src/rpc/v2-fields.ts`（严格 own-data 风格）：

- `parseSketchV2MigrationApplyRequest` / `validateSketchV2MigrationApplyRequest`：
  仅 `reportHash`/`confirm`/`scope`；unknown key、accessor、非 plain、非 canonical
  reportHash、`confirm !== true`、未知 scope 全部 fail-closed
  （`rpc-v2/unknown-key`/`rpc-v2/invalid-envelope`）；
- `parseSketchV2MigrationVerifyRequest` / `validate...`：恰 `{ reportHash }`；
- `parseSketchV2MigrationReport` / `validateSketchV2MigrationReport`：own-data、
  枚举闭集、计数非负、`counts.total === sketches.length`、分类计数与 sketches
  一致、hash 形状；
- 无新公共错误闭集扩张；`SKETCH_MIGRATION_REPORT_HASH_RE`/`SKETCH_MIGRATION_SCOPES`/
  `isSketchMigrationReportHash` 为 additive 导出。

### 2.3 稳定错误映射（RPC failure envelope）

公开码只使用既有 `sketch/*` 词汇 + 显式要求的 `sketch/migration-disabled`：

| 私有/情形 | 公开 code |
|---|---|
| gate off | `sketch/migration-disabled` |
| SessionError | `sketch/not-authorized` |
| WriteLeaseError | `sketch/lease-required` |
| parser 失败 | `sketch/invalid-request`（附 `rpc-v2/*` + path） |
| reportHash 不匹配 / stale base / 已编辑拒重迁 / 部分批次 | `sketch/base-stale` |
| 文档 blocked / 格式门 | `sketch/format-unavailable` |
| verify 无批次证据 | `sketch/migration-required` |
| 回读设计非法 | `sketch/invalid-design` |
| 其它内部失败 | `sketch/internal`（不泄露 SQL/路径/身份细节） |

内部原因（kebab reason）只在报告 items 中暴露；raw service/SQL 文本不进公共 DTO。

---

## 3. 私有实现与安全语义

### 3.1 文件

- `src/feature/SketchV2MigrationRpc.ts`（新）：gate、document token、reportHash→
  batch `migrationId`、报告投影、apply/verify 编排、output record 只读摘要。
- `src/feature/FeatureRpcImpl.ts`：注册三个 override + 门序 + 稳定错误映射 +
  `assertSketchV2MigrationRpcHandlers()`。
- `src/config.ts`：`SKETCH_V2_MIGRATION_RPC: z.enum(["off","on"]).default("off")`
  （非法值启动失败，fail-closed）；测试 seam 亦校验非法 override。
- `src/authz/pepCoverage.ts`：report/verify 归 `feature.read`，apply 归
  `feature.write`（PEP 覆盖测试通过）。
- `src/feature/FeatureRpcImpl.sketchV2Migration.test.ts`（新，9 cases）。
- `src/config.test.ts`：默认 off/on/非法退出用例。
- `scripts/c4-migration-fixture.mts`（新）：合成 1.0.5 fixture（briefcase +
  standalone），4 张草图（mappable/needs-review/recreate-only/真实服务迁移的
  already-v2）。
- `scripts/run-c4-migration-rpc-real-stack.mts`（新）：隔离真栈 e2e + CLI 校验。

### 3.2 门序与零写

- **off**：三方法在解析请求/开库/读设计之前返回稳定
  `sketch/migration-disabled`；零写（真栈 off-phase 验证）。
- **report/verify**：mode → session/读 ACL → 文档读屏障（外部 apply/import 窗口内
  fail-closed）→ 只读服务；不发 EditTxn、不分配 ID、不 solver/output、不写
  journal/cache。真栈以 `hasPendingTxns`（写入前）＋BIS 行/输出对比验证。
- **apply**：mode → session/写 ACL（`AUTH_B3_WRITE_MODE`）→ 写租约
  `assertHeld` → strict request → 文档版本写门 → 文档/scope → 当前 dry-run hash
  必须等于 `request.reportHash` → `applySketchV2C4Migration`（不绕过 migration
  service）。`scope:"recreate-only"` 在 hash 匹配后显式返回零写结果（X-30 标记）。
- actor：真实会话 principal/租约 holder 传入服务审计（aspect updatedBy/receipt）。
- **不新增第二套迁移/写 API**；不写 legacy `updateSketch`；不自动 merge shared
  vertex；不生成 Region。

### 3.3 HITL / 幂等 / 回滚

- `confirm:true` + 当前 dry-run `reportHash` 双必需；否则
  `sketch/invalid-request`/`sketch/base-stale` 零写。
- 每草图一个 `EditTxn`；只写 `classification:"mappable"`；needs-review/
  recreate-only/already-v2 一律 `skipped-not-mappable`（already-v2 不重写）。
- 成功结果逐项报告 `migrated`/`already-migrated`/`skipped-not-mappable`/
  `recreate-only`；失败逐项报告，绝不整批假成功。
- 幂等：`migrationId = mig_ + sha256("sketch-v2-c4-rpc:"+reportHash)[0:32]`；
  同一 `reportHash` 成功后重试 → 已验证 no-op（不写）；部分批次 → `base-stale`
  （必须重新 dry-run 后续跑）；迁移后用户编辑（`nominalSource` 已清除）→
  `base-stale` 零写。
- RPC **不创建/恢复文件备份**；调用方负责迁移前备份。CLI 文件备份 + rollback
  是受支持路径（真栈验证：apply 改变文件字节，rollback 恢复精确 pre-migration
  sha256，re-plan 得到同一 `reportHash`）。

### 3.4 真栈发现并修复的集成缺陷

MS 新进程在未初始化 FeatureService 时直接读文档，`element.classFullName` 可能以
schema alias 拼写（`LubanCAD:Sketch`）返回，导致 migration service 的
`classFullName !== LubanCAD.Sketch` fail-closed。修复：三个入口先调用
`LubanCadSchema.register()`（进程内类注册，**零文档写**、幂等）。修复后 apply 在
真栈通过；未修改 migration service 的判定逻辑。

---

## 4. 隔离真栈证据

- 端口：Hub **29110**、MS **29111**、WA **29112**、Azurite **29100**（C13 canary
  compose）；未触碰 live 5300/5301/5400-5403/10500-10502，未使用 292xx。
- MS 从当前工作树源码（tsx）启动；C13 test-only flags（`RPC_SKETCH_V2_MODE=enforce`、
  `SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、
  `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`、
  `SESSION_ISOLATION_MODE=enforce`、`DIRECT_EDIT_GUARD_MODE=enforce` 等）。
- 流程：stack 默认（migration gate unset）→ **off-phase** → 向隔离 `ms.env` 追加
  `SKETCH_V2_MIGRATION_RPC=on` → canary harness `restart-ms`（不修改 harness 文件）
  → **on-phase** → CLI 校验。运完 `stack.mjs stop`；端口仅 TIME_WAIT 无 LISTEN，
  无残留 MS/SolverWorker 进程。
- 证据 JSON（仓外，测试根目录）：`<C4_ROOT>/evidence/c4-migration-rpc-real-stack.json`
  （`C4_ROOT` 默认 `%TEMP%\c4-migration-rpc-20261209`）。
  **75 checks / 0 failures；openItems=[]。**

覆盖（全部通过）：

1. **默认 off**：report/apply/verify 均 `sketch/migration-disabled`，零写。
2. **report**：counts 1/1/1/1（mappable/needs-review/recreate-only/already-v2）、
   `reportHash` canonical、同状态二次 hash 相同、零写。
3. **错误确认零写**：错误 reportHash → `sketch/base-stale`；缺 `confirm` →
   `sketch/invalid-request`；显式 `scope:"recreate-only"` → applied=false 且
   X-30 项标记 `recreate-only`。
4. **HITL apply**：只迁移 mappable；needs-review/recreate-only/already-v2 状态
   `skipped-not-mappable`；migrationId = reportHash 派生值；行标记
   paramsVersion=2/revision=1/designHash；legacy `Sketch.params` 字节不变。
5. **getSketchDesign v2**：entities=4/constraints=4；`migration.migrationId`/
   `sourceParamsHash`（`legacy-params-v1:sha256:…`）；`nominalSource:"legacySolvedSnapshot"`。
6. **幂等**：同 reportHash 重试 applied=false/alreadyMigrated=true/verified=true；
   BIS 行与 output 记录逐字节不变。
7. **verify 只读**：batch evidence check 绿；design hash/revision/migrationId
   match；迁移未写 output（outputs=[]）。
8. **迁移后可消费**：一次正常 `applySketchEdit`（加 construction point）后
   output producer 写入 `SketchOutputRecord`（designHash/revision 匹配当前设计），
   Region 数=1 且 RegionId 为 canonical `lbid_`（圆闭合 profile）；verify 报告该
   output。**迁移本身不生成 output/Region。**
9. **用户编辑后拒重迁**：同 reportHash 重试 → `sketch/base-stale`；BIS 行 +
   output 记录不变。
10. **cold reopen**：design head（revision/designHash/journalSeq）与 output record
    （含 Region 身份）byte-consistent。
11. **CLI 备份/回滚**（standalone 合成文档）：plan（1/1/1/1）→ apply（文件字节改变）
    → verify → rollback（恢复精确 pre sha256）→ re-plan 同 `reportHash`。

---

## 5. 测试与契约

| 项 | 结果 |
|---|---|
| shared 全量（`tsc -p tsconfig.test.json && vitest run`） | **59 files / 2026 tests PASS** |
| 新增 shared contract tests | **7/7 PASS** |
| private 新增 handler tests | **9/9 PASS**（off/on、非法 env、lease、错误 envelope、zero-write、幂等、编辑后拒重迁、verify） |
| private 相关聚焦回归（migration/RPC/CLI/PEP/config） | **7 files / 141 tests PASS** |
| private `tsc` build | PASS |
| 真栈 | **75 checks / 0 fail**（见 §4） |
| 改动文件 ESLint | PASS（public shared 新/改文件；private 新/改文件） |
| repo-wide shared lint | 1 个**既存/他代理**错误 `src/modeling/sketch-v2.test.ts` no-shadow（非本切片文件）；`config.ts` 有既存 zod-deprecation/no-console 错误（非本切片新增行） |

契约（public）：

- `interfaceVersion` **1.90.0 不变**；`contract-freeze.json` Feature sourceHash
  `sha256:d87c5bcb5d72640bbf297b3edbbb4c03cdc913db98bff5fcb2a3a12a1204ebdd`
  （文件 LF `ad6ee9d1…`）；
- `rpc-validator-freeze.json` v2-fields
  `sha256:cefedaa6b1bf55363e96dab69c41501bffcdc59df021318239b780b4d5c32a0b`
  （文件 LF `1b58c939…`）；
- `modeling-contract-freeze.json` 35 modules `sha256:389c761bc889…`（本切片未改
  modeling；manifest 未由本切片更新）；
- `docs/contracts/contract-bundle.json` 文件 `05038c21…`
  （`source.commit=9cef2fd9…`、`source.dirty=true`、`dirtyEntryCount=283`）；
- `check-contract-freeze` / `check-rpc-validator-freeze` / `check-modeling-freeze`
  **PASS**；`check-contract-bundle --mode ci` **PASS**；
  `--mode release` **FAIL（`source.dirty`，非版本/哈希漂移）**。
- capability ledger / feature manifest **未改**；无 modeling schema 变更。

---

## 6. 未决 / 风险

1. **Web UI 不在本切片**：用户无法在产品内预览/确认迁移；下一波（HITL UI）前
   RPC 仅后端可用。
2. **真实数据未迁移**：只跑合成 fixture；真实用户文档须 Owner/CCB 批准 + 备份/
   确认/回滚演练。
3. **RPC 无文件备份**：apply 调用方必须自行备份；CLI 备份/rollback 仍是支持
   路径。
4. **文档级范围**：报告/提交覆盖文档全部草图行；`partStudioId` 仅 scope 提示。
5. **部分批次/已编辑**：重试 `base-stale`，需重新 dry-run；不自动续跑/覆盖。
6. **already-v2 判定依赖 migration 证据**：现有 C4 服务把无 `migration` 证据的
   greenfield v2 行判为 `invalid-v2-design`/recreate-only（既有服务行为；本切片
   未改）。产品化前需评估是否属于期望语义。
7. **迁移不生成 output/Region**：本切片证明迁移设计可被后续编辑/输出管线消费
   （C3），但不宣称 C4 迁移直接产出 Region；Region capability 仍 gated。
8. **`hasPendingTxns` 语义**：它是“未 push 的本地 changeset”而非“未保存”，
   真栈零写证明使用 BIS 行/输出对比（写入前才用该 flag）。
9. **CCB/Gate**：1.90.0 scope 扩大未签收；无 commit/push/release；Gate/Stage
   不变。
10. **无产品启用**：gate 默认 off；无 capability 翻转、无用户路径暴露。

---

## 7. 变更文件

Public（相对路径）：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/rpc/sketch-v2-migration-rpc.test.ts`（新）
- `luban-cad/packages/shared/src/index.ts`
- `docs/architecture/contract-freeze.json`（note 更新；manifest 重新生成）
- `docs/architecture/rpc-validator-freeze.json`（note 更新）
- `docs/contracts/contract-bundle.json`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（C4 RPC 事实）
- `docs/architecture/C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`（本文件）

Private `luban-backend/modeling-server`（相对路径；仓外）：

- `src/feature/SketchV2MigrationRpc.ts`（新）
- `src/feature/FeatureRpcImpl.ts`
- `src/feature/FeatureRpcImpl.sketchV2Migration.test.ts`（新）
- `src/config.ts` / `src/config.test.ts`
- `src/authz/pepCoverage.ts`
- `scripts/c4-migration-fixture.mts`（新）
- `scripts/run-c4-migration-rpc-real-stack.mts`（新）

未修改：C13/K10 已交付文件（`FitSplineA1*`、`SketchDesignEditBatch.sharedVertex*`、
`SketchOutputUndoGroup*`、`SketchV2Rpc.ts`、`SketchDesignPersistence.ts`）；
`src/sketch/spike-c13`；capability ledger/feature manifest；`docs/README.md`；
`V2-ONLY-EXECUTION-PLAN`。

---

## 8. 不宣称

- 不宣称 C4 完成、Web UI 可用、真实数据已迁移/已分类、v1 已退役；
- 不宣称迁移直接生成 output/Region、v2 对等/full、X-30 扩展已正式登记；
- 不宣称 CCB 已签收 1.90.0 scope、任何能力翻转或产品启用；
- 不宣称发布、无 Gate/Stage/release 变化；不改变 G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、W0 accepted=0。

---

*Default-off C4 migration RPC evidence；2026-12-09；未 commit/push；未发布；
真实用户数据未触碰。*
