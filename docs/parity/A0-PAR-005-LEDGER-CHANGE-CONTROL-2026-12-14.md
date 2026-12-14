# PAR-005 能力账本升级/降级与变更控制规则

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E0）；规则与差异说明；非证据、非批准、非 `supported`；账本仍 `full=0`**
> 关联 taskId：PAR-005（`phase1-task-registry.json`，`phase1Status:"listed"`，证据等级 E0/E1；链接 E2/E3）
> 证据等级：E0/E1（文档 + 只读 verify）；未运行账本生成器；未运行真栈；未修改任何生成物
> 变更台账：[`a0-par-005-ledger-change-log.json`](./a0-par-005-ledger-change-log.json)（append-only 空骨架）

本文件定义能力账本状态变更的**规则**，并解释账本、C0/C002 矩阵与旧快照的差异。
它**不**声称规则已被机器强制、不声称 `evidenceId` 已实现、不手改
`capability-ledger.json`/`CAPABILITY-LEDGER.md`/`capability-overrides.json`/
`feature-manifest-overlay.json`。

## 1. 基线事实（只读，2026-12-14 树内）

| 事实 | 值 | 来源 |
|---|---|---|
| 能力账本行数 | **136** | `docs/parity/capability-ledger.json` `counts.total` |
| family 分布 | constraint **19** / entity **5** / feature **22** / sketch **7** / tooling **83** | 逐行 `family` 复算 |
| 状态分布 | blocked-design **1** / blocked-kernel **2** / blocked-license **1** / gated **50** / partial **81** / planned **1** | `counts.byStatus` |
| `full` 行 | **0** | 同上；`CAPABILITY-LEDGER.md` |
| evidence 非空行 | **24 / 136** | 逐行 `evidence.length>0` 复算 |
| `lastUpdated` 非空行 | **25 / 136** | 逐行复算 |
| owner | 全部 `parity-program` | 逐行复算 |
| `generatedAt` | `2026-11-19`（**源码常量**） | `scripts/parity/lib/capability-ledger.mjs:17` `GENERATED_AT`，`:360` 写入 |
| shared 接口版本 | `1.95.0` | `capability-ledger.json` `sources.sharedInterfaceVersion` |
| overrides | **25** 条 | `docs/parity/capability-overrides.json` |
| overlay | 21 类型；`frozen 0/21`；`reviewStatus:"shadow-draft"` | `docs/parity/feature-manifest-overlay.json`（**不是账本状态源**） |
| 旧快照 | `capabilityLedger:"127 行 / full=0"` | `docs/superpowers/specs/phase1-decisions.json` `gateSnapshot` |
| C0/C002 | 147 / 48 行 | `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `C002-ASSEMBLY-CAPABILITY-MATRIX.md` |

> `full=0` 是当前事实，不因本文件改变。`partial`/`gated`/`blocked-*`/`planned`
> 都不是完成；`covered`/`catalog-only`/`gap 0` 也不是能力状态。

## 2. 变更控制规则

### 2.1 evidenceId 与条目必填字段

- **evidenceId 规则**：`EV-<capabilityId>-<NN>`，其中 `capabilityId` 与
  `capability-ledger.json` 的 `row.id` 完全一致（如 `feature.extrude`），`NN`
  为两位序号（`01` 起，单调递增、不复用）。同一 capabilityId 的多个证据使用不同
  序号；一个 evidenceId 只能指向一组可复现证据。
- **每次状态变更必须带 evidenceId**，并至少记录：
  `from/to 状态 | 证据等级 E0–E4 | 命令/路径 + SHA-256 | runner（独立 QA） |
  日期 | 批准角色 | 关联 CCB/ADR/taskId | 原因 | 回滚方式`。
- 变更条目写入 append-only 台账
  [`a0-par-005-ledger-change-log.json`](./a0-par-005-ledger-change-log.json)；
  条目 schema 见该文件 `entrySchema`。禁止改写历史条目；纠正用新条目 + 说明。
- **现状**：账本 136 行均无 `evidenceId` 字段；overrides 25 条也无
  evidenceId/批准人/失效期/原因；`verify-capability-ledger.mjs` 不检查 evidenceId。
  因此本规则**尚未机器强制**，是待实现门，不是已完成能力。

### 2.2 升级规则

1. `gated → full` / `partial → full` / `blocked-* → full`：必须**一次满足**
   `docs/parity/STATUS-DEFINITIONS.md` §1 的 ①–⑦（UI/live 对齐、契约版本化、
   后端完整、内核/求解器可核验、单事务+undo/redo+push+冷重开、单元+契约+
   StandaloneDb+真栈 e2e、至少一个受影响示例）。**不允许“先标 full 再补证据”**。
2. `blocked-* → full`：先关闭许可/内核/设计 blocker（书面结论或复现关闭），
   再走完整证据门。
3. `full` 的门槛证据至少为 **E2/E3**（独立 runner；真栈/StandaloneDb 级别），
   E0/E1 不足以支撑 `full`。
4. 升级条目必须引用 evidenceId、独立 QA runner 与批准角色；没有这三者不得升级。
5. `full=0` 保持到存在满足 §1 ①–⑦ 的 E2/E3 证据；本文件不产生任何 `full`。

### 2.3 降级规则

- `full → partial`：任何依赖项回退、真栈红、契约不兼容或证据失效时**立即降级**
  并留档；禁止“保留旧绿”。
- `strict → approx/blocked`（示例侧）按 `STATUS-DEFINITIONS.md` §3.1 执行。
- 其他降级（如 `partial → gated`、`gated → blocked-design`）同样必须带 evidenceId
  与原因；失败必须 fail-closed，不得静默 no-op。

### 2.4 override 与生成物

1. **禁止手改生成物**：`capability-ledger.json`、`CAPABILITY-LEDGER.md` 只能由
   `scripts/parity/build-capability-ledger.mjs` 重新生成；overrides 只能经
   `capability-overrides.json` 进入生成器。
2. **override 必须引用 evidenceId**：每次通过 override 修改
   `status/refs/evidence/wave/owner/lastUpdated` 都必须引用一个 evidenceId 并进行
   台账登记。**现状缺陷**：overrides 当前不支持 evidenceId 字段，生成器也未校验；
   在扩展前，override 变更无法满足本规则（见 §5 修正建议）。
3. `feature-manifest-overlay.json` 是 Feature Manifest 覆盖，不是账本状态源；
   `verify-feature-platform-consistency.mjs` 只做交叉校验，不得把它当账本。
4. 账本变更与 shared 契约变更同批时，必须重新生成账本并跑 verify；不得只改
   overrides 而跳过生成/校验。

### 2.5 校验命令与覆盖边界

| 命令 | 作用 | 覆盖 | **不覆盖** |
|---|---|---|---|
| `node scripts/parity/verify-capability-ledger.mjs` | 重新生成并逐字节比对已提交账本 | 重生成一致、重复 ID、非法状态、`full` 必须有 evidence+uiRef+contractRef、UI 不得 excluded、四 family 存在、私有路径/仓名禁入 | evidenceId、E2/E3 独立性、升级批准、矩阵-账本差异、generatedAt 真实性 |
| `node scripts/verify-feature-platform-consistency.mjs` | Feature Manifest 投影 vs 账本/registry 交叉校验 | 数据漂移/计数锚点 | 账本逐行证据质量、批准 |
| `node docs/parity/validate-registry.mjs` | interface registry/page-map 结构校验 | 153/122 计数、needs-review 交叉、页面映射 | 账本、C0、C002 |
| CI：`.github/workflows/ci.yml:156-161` | 只读重建比对 | 同上 | 同上；生成器是 updater，CI 不运行它 |

> `validate-registry.mjs --expect 122` 是未来对账目标门，当前
> `MAP RECONCILIATION: UNRECONCILED`，非阻断；它不校验 C0/C002/账本。

**本次只读校验记录（2026-12-14）**：
`node scripts/parity/verify-capability-ledger.mjs` → **exit 0**、输出
`capability ledger OK`。该结果只证明已提交账本与当前生成输入一致（且满足上表
所列不变量），**不证明** evidenceId/批准/E2/E3 独立性；未运行
`build-capability-ledger.mjs`，未改账本。

## 3. 变更台账（append-only）

- 文件：[`a0-par-005-ledger-change-log.json`](./a0-par-005-ledger-change-log.json)
- 当前骨架：`{schemaVersion:"a0-capability-ledger-change-log/1", createdAt:"2026-12-14", entries:[]}`
  （另含 `entrySchema`/`description` 说明字段；`entries` 为空）。
- **空台账 ≠ 无变更历史**：现有 136 行中 24 行有 evidence、25 行有
  `lastUpdated`，但树内没有逐条 evidenceId/批准记录；本文件不补造历史。

## 4. 矩阵/账本差异解释（逐条，不隐藏）

| # | 差异 | 事实 | 解释 | 是否缺陷/待办 |
|---:|---|---|---|---|
| 1 | 账本 **136** vs C0 **147** | 账本按生成源计数：UI 83 + feature 22 + constraint 19 + entity 5 + extra sketch 7 = 136；C0 按 Onshape 界面行计数：126 registry + 21 非 registry = 147 | 计数单位不同，**非 1:1**；C0 的 `covered` 是规划映射，不是账本行；不得相互换算成完成度 | 是：缺 crosswalk；需 C1/Q1 定义矩阵-账本映射 |
| 2 | 账本 **136** vs C002 **48** | 账本无 `assembly` family；C002 是装配能力规划矩阵 | 装配能力未进入能力账本；差异属真实缺口，不得隐藏或宣称已覆盖 | 是：assembly 是否入账需 CCB/A0/C1 决策 |
| 3 | 旧快照 **127** vs 当前 **136** | `phase1-decisions.json` `gateSnapshot.capabilityLedger:"127 行 / full=0"`；当前账本 136、`full=0` | 127 是旧账本快照，非 C0 registry 的 126；净增 **+9** 行发生在快照之后，树内**无逐行变更台账**可解释 | 是：快照陈旧 + 变更不可追溯 |
| 4 | **126**（C0 registry） vs **127**（旧快照） | 126 是 C0 矩阵的 registry 行数；127 是旧账本行数 | 两个不同工件，不可互相替代；不得把 126 当账本行数 | 说明性，非缺陷 |
| 5 | D-LEDGER-01 **45** 建议行 | `phase1-decisions.json:827-856` 方向批准“45 个建议新增行”（39 产品包 + 6 接口补充；`status:"PENDING_CCB"`）；账本仅比 127 多 9 行 | 45 行**仅部分并表**；其余未生成/未验证；不得把方向批准写成已并入或已 full | 是：需 C1/Q1 对账 45 行落点 |
| 6 | evidence **24/136**、lastUpdated **25/136**、owner 全 `parity-program` | 逐行复算 | 多数行无证据指针；owner 粒度不足；账本不能据此升级任何行 | 是：需补证据/owner |
| 7 | `generatedAt` 常量 `2026-11-19` | `scripts/parity/lib/capability-ledger.mjs:17` `GENERATED_AT` 常量，`:360` 写入 | 生成日期不是实际重生成时间；不能作为新鲜度证据 | 是：需改为真实构建时间或明确常量口径 |
| 8 | overlay **21 类型 / frozen 0/21** | `feature-manifest-overlay.json` `reviewStatus:"shadow-draft"` | overlay 是 Feature Manifest 覆盖，不是账本；不得把 `frozen:false` 当能力状态或把 overlay 当状态源 | 说明性；交叉校验见 `verify-feature-platform-consistency.mjs` |
| 9 | 账本 `full=0` vs 矩阵 `covered=141/41` | 两套状态词不同 | `covered` 不是能力状态；`full=0` 保持；不得用 `covered` 论证 `full` | 说明性 |

## 5. 修正建议（给 C1/Q1；**不执行**）

1. **旧快照 127 → 136**：在 `phase1-decisions.json` 的 gateSnapshot 或后续
   decision 中注明“127 为 2026-11-19 旧快照，当前 136”；不得改写历史决策正文，
   用新条目/注释更正。
2. **`generatedAt` 常量**：把 `GENERATED_AT` 改为真实生成日期或构建提交/时间，
   并在 verify 中校验其来源；不得手改已提交账本的日期冒充新鲜。
3. **D-LEDGER-01 45 行**：逐项对账已并入的 +9 行与未并入的其余行，给出
   `capabilityId` 清单与落点；未并入不得写入完成度。
4. **evidenceId 缺失**：扩展 overrides/账本 schema + 生成器 + verify，为每次
   状态变更强制 evidenceId、runner、批准角色；在扩展前不得声称规则已强制。
5. **owner 粒度**：把 `parity-program` 单一 owner 拆成主槽/包（不写人名），与
   PAR-001 行登记口径一致。
6. **矩阵-账本 crosswalk**：由 C1/Q1 给出 C0/C002 行到账本行的映射或明确
   “不映射”；assembly 是否入账走 CCB/A0/C1 决策，不得手改账本。

> 以上均为**建议**，本任务未修改 `phase1-decisions.json`、账本、overrides、
> overlay、生成器或 CI。

## 6. 不宣称清单

- 不宣称 `evidenceId`、升级/降级门、override 校验或变更台账已实现/已强制。
- 不宣称 verify 覆盖 E2/E3 独立性、批准或矩阵-账本差异。
- 不宣称任何能力 `full`/`supported`；`full=0` 不变。
- 不宣称 45 个建议行已并表、127→136 已解释完毕或旧快照已更正。
- 不宣称装配能力已入账；C002 差异保持显式。
- 不宣称账本与 C0/C002 是 1:1 或可相互替代。

## 7. 关联任务与验收对照（PAR-005）

| 验收点（registry） | 本文对应 | 结论 |
|---|---|---|
| 每次状态变更带 evidenceId | §2.1、§2.2、§2.4、§5.4 | 规则已定；**未实现/未强制**（账本 0 evidenceId） |
| 生成物不手改 | §2.4、§5、全文边界 | 规则明确；本次未改任何生成物 |
| verify 可跑 | §2.5 命令表与只读校验记录；CI `ci.yml:156-161` | 已执行 `verify-capability-ledger.mjs` → exit 0（`capability ledger OK`）；生成器未运行 |
| `full=0` 保持到有 E2/E3 | §1、§2.2、§6 | `full=0` 不变；无 E2/E3 组证据 |
| 矩阵/账本差异可解释 | §4（9 条） | 已逐条列出，含未解释/缺陷项 |
| 未执行；仅文档/规则 | 头部状态、§6 | 满足 |
