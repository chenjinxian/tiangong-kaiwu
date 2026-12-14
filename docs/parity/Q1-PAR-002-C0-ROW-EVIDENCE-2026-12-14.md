# Q1 PAR-002 — C-C0 147 行逐行证据登记（2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据）
> 状态：**Q1 工程侧交付（E0）；逐行证据登记；非证据/非 supported/full/非签收/非发布**
> 关联 taskId：PAR-002（`docs/superpowers/specs/phase1-task-registry.json:8925-8947`，`phase1Status:"listed"`）
> 证据等级：E0（文档/登记；未执行测试、构建、StandaloneDb、真栈或 live 采集）
> 配套 JSON：[`q1-par-002-c0-row-evidence-register-2026-12-14.json`](./q1-par-002-c0-row-evidence-register-2026-12-14.json)

本文件只做 C-C0 147 行的逐行证据状态登记（E0）。它**不**修改
`c0-capability-traceability-matrix.json` / `C0-CAPABILITY-TRACEABILITY-MATRIX.md`、
`c002-assembly-capability-matrix.json` / `C002-ASSEMBLY-CAPABILITY-MATRIX.md`、
`a0-par-001-row-disposition-register-2026-12-14.json`、能力账本、overrides、AIRR 或任何
生成器；未运行生成器/测试/构建/真栈/live 采集；未使用 git。本文件与配套 JSON 中
**没有任何 evidenceId、没有任何行被写为有证据、已验证、已实现、`supported` 或 `full`**。

## 1. 基线与计数（只读，2026-12-14 树内复算）

| 计数项 | 值 | 来源 / 复算 |
|---|---:|---|
| C-C0 总行 | **147** | `c0-capability-traceability-matrix.json` `summary.total`；PAR-001 JSON C0 行 147 |
| registry 行 | **126** | `summary.registryRows`；逐行 `family`：S1 23 + S2 26 + F1 33 + F2 18 + F3 22 + X 4 = 126 |
| 非 registry 行 | **21** | 逐行 `family`：TREE 2 + EDIT 4 + CONFIG 2 + RENDER 2 + CONTEXT 1 + MBD 3 + ASM 4 + OTHER 3 = 21 |
| disposition | covered **141** / excluded **4** / deferred **1** / out-of-scope **1** / gap **0** | `summary` 与逐行 `scope` 复算 |
| catalog-only | **120** | `AIRR-VOLUME-INDEX-2026-12-12.md:49-58`；PAR-001 `airrStatus="catalog-only-需完整 AIRR"` |
| catalog-only 构成 | covered **114** + disposition **6** | 120 − 6 = 114（`AIRR-VOLUME-INDEX-2026-12-12.md:52-55,156-159`） |
| detailed | **27** | S1 23 + `Sketch/rectangle` + `PartStudio/extrude` + `FT-READ` + `FT-EDIT`（`AIRR-VOLUME-INDEX-2026-12-12.md:50,67-102`） |
| 120 + 27 | **147** | 逐 ID 对账（`AIRR-VOLUME-INDEX-2026-12-12.md:51,74-81`） |
| airrGapRequired（`catalog-only-需完整 AIRR`） | **120** | JSON `rows[].airrGapRequired=true`；其中 `airrGapClass="covered-catalog-only"` 114、`"disposition"` 6 |
| evidenceIdRows（非空 evidenceId 的行） | **0** | JSON 147/147 行 `evidenceId:null`；C0 JSON / C002 JSON / PAR-001 JSON / `capability-ledger.json` 中 `evidenceId` 出现 **0** 次 |
| notEvidencedRows（无证据行） | **147** | 口径见下方说明：141 covered（`evidenceState:"not-evidenced"`）+ 6 disposition（`evidenceState:"disposition-only（非 gap；不适用证据）"`） |
| notEvidencedCoveredRows | **141** | `evidenceState="not-evidenced"` 的 covered 行；141/141 均无证据 |
| dispositionOnlyRows | **6** | excluded 4 + deferred 1 + out-of-scope 1；只有处置与 AIRR 缺口登记，不进入 covered 覆盖率 |
| covered 证据覆盖 | **0/141（0.0%）** | 无 evidenceId、无 evidenceRefs、无 E2/E3 |
| E2/E3 parity 证据 | **0** | `AIRR-VOLUME-INDEX-2026-12-12.md:58`：“已执行 E0–E4 证据 0” |
| detailed 的 AIRR 草案引用 | sketch 24 / extrude 1 / tree 2 | JSON `rows[].airrDraftRef`；见 §1.2 |

> **计数口径说明**：`counts.notEvidencedRows = 147` 是“无证据行”的合计
> （141 covered 的 `evidenceState="not-evidenced"` + 6 个非 covered 的
> `evidenceState="disposition-only（非 gap；不适用证据）"`）；`notEvidencedCoveredRows = 141`，
> `dispositionOnlyRows = 6`。三者与 `rows` 逐行自洽（生成脚本断言 + 写后重新载入复核）。

### 1.1 来源与只读哈希

行数按 LF 字节数统计（与 `wc -l` 一致）；SHA-256 为文件字节（原样换行）的只读计算。

| 文件 | 行数 | SHA-256 | 备注 |
|---|---:|---|---|
| `docs/parity/a0-par-001-row-disposition-register-2026-12-14.json` | 4504 | `2d8d846a6e7534fa5fe2b7745ed85374b3ec4f871d066b6fe2ccc8f868cb3404` | `a0-par-001-row-disposition/1`；195 行（C0 147 + C002 48） |
| `docs/parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md` | 157 | `524e5604d2cfc5fe75280a773e55b0572b332b8e1bddb083a92f6c6b86a24670` | 基线/口径 |
| `docs/parity/c0-capability-traceability-matrix.json` | 4009 | `c9358d0d17e1531bd3eda60d0609004f608c036a72a761b9ace328ca3a5e5d83` | `generatedAt 2026-12-11T16:19:23.126Z`；147 rows |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` | 196 | `4f71f5828efef2a4228277e9dfda1d6f45cadfda60b44d41b3efe671efd06d71` | 表 147 行在 L50-196 |
| `docs/architecture/AIRR-VOLUME-INDEX-2026-12-12.md` | 259 | `bb1e9c0b769f8080c95cac5f5b48b525b427f55cc9935e919e43d06de9ac5c60` | 11 卷/120 项/6 Disposition 对账 |
| `docs/parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md`（引用） | 166 | `c7f961618d15f5a75bb680c6a94461099ea509459a893c526461141480247468` | 账本差异 §4 |
| `docs/parity/capability-ledger.json`（引用） | 2615 | `a0493253b671608aeded79e266bd9609e9d28f4887d8a2b3bb18d718266130ef` | 136 行、`full=0` |
| `docs/parity/STATUS-DEFINITIONS.md`（引用） | 113 | `87d354303996005ac24ca90654fe91e534a71a014c261983b721dc20a170dec9` | 状态定义 |
| `docs/parity/onshape-evidence-record.schema.json`（引用） | 180 | `7ead1c22c05d60c1e6e37aee27253d37623064cfe5ee8b72aa9800e58e315e74` | live 记录 schema（正则） |

- C0 ID 清单 SHA-256（按 ID 字典序、`\n` 连接）：`83c3311877d615f169f2d040b6f1f46f42a3193fe7cec02f8ee9e406b5044bbc`
  （与本登记复算、PAR-001 `sources.c0.idsSha256`、`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:120-121` 一致）。
- 合并 ID 清单哈希（PAR-001）：`5a14fddedeaffd5fa2a1c580499422ceaed545e424a9fd8bd5397f3f655a6b0f`（引用，未重算跨矩阵声明）。

### 1.2 6 个 Disposition 行（非 covered；`airrGapClass="disposition"`）

| rowId | family | disposition | exclusionCode（沿用 PAR-001） | primaryOwner | evidenceState |
|---|---|---|---|---|---|
| `PartStudio/add_custom_features` | F1 | excluded | `excluded:featurescript` | B-C2 | disposition-only（非 gap；不适用证据） |
| `PartStudio/flex_pcb_model` | F3 | excluded | `excluded:flex-pcb` | B-C4 | disposition-only（非 gap；不适用证据） |
| `PartStudio/finish_flex_pcb_model` | F3 | excluded | `excluded:flex-pcb` | B-C4 | disposition-only（非 gap；不适用证据） |
| `DRAWING` | OTHER | deferred | `deferred:drawing` | PAR-C1 | disposition-only（非 gap；不适用证据） |
| `FEATURESCRIPT` | OTHER | excluded | `excluded:featurescript` | PAR-C1 | disposition-only（非 gap；不适用证据） |
| `PDM-RELEASE` | OTHER | out-of-scope | `out-of-scope:pdm-release` | PAR-C1 | disposition-only（非 gap；不适用证据） |

来源：`C0-CAPABILITY-TRACEABILITY-MATRIX.md:131,165-166,194-196`；`AIRR-VOLUME-INDEX-2026-12-12.md:145-159`。
这 6 行计入 120 个 catalog-only（114 covered + 6 Disposition），但只是处置与 AIRR 草案例目；
不是 gap、不是完成、不是证据，也不代表处置已获逐项批准（D-NOFINE-01 为
`PENDING_CCB`，`docs/superpowers/specs/phase1-decisions.json:102-132,109,117,128`）。

### 1.3 detailed 27 行的 `airrDraftRef`

| AIRR 草案（detailed 来源） | 行数 | 覆盖行 |
|---|---:|---|
| `docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` | 24 | S1 23 + `Sketch/rectangle` |
| `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` | 1 | `PartStudio/extrude` |
| `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md` | 2 | `FT-READ`、`FT-EDIT` |

来源：`AIRR-VOLUME-INDEX-2026-12-12.md:50,93-108,187-188`。草案只是登记来源：
**未执行、非批准、非证据**（三份首切片的 Conditional/blocking 与 CCB/ARB 门仍开放）。

## 2. `not-evidenced` 口径（全部 147 行无证据）

配套 JSON 逐行：`evidenceId:null`、`evidenceRefs:[]`、`evidenceLevel:"none（仅文档/规划登记；未执行）"`；
141 个 covered 行 `evidenceState:"not-evidenced"`；6 个非 covered 行
`evidenceState:"disposition-only（非 gap；不适用证据）"`。全量无证据的原因与边界：

1. **两矩阵与登记均无 evidenceId。** C0 JSON 每行字段仅
   `id/family/domain/name/scope/tasks/acceptance/evidenceStatus/note`（无 `evidenceId`）；
   PAR-001 JSON 195 行只有 `evidenceTarget{level,pathOrCommand}`（目标，不是证据）而
   无 `evidenceId`（`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:53-56,69-71`）。复算：
   C0 JSON / C002 JSON / PAR-001 JSON / `capability-ledger.json` 中 `evidenceId` 出现 0 次。
2. **无 E2/E3 parity 证据。** `AIRR-VOLUME-INDEX-2026-12-12.md:58` 记“已执行 E0–E4 证据 0”；
   树内无 `OS-LIVE-*` 证据记录文件（仅 `onshape-evidence-record.schema.json:20-23` 的
   `evidenceId` 正则与规划/指针文本）。C0 的 `evidenceStatus` 是**文档级来源标注**
   （doc-explicit 102 / doc-implied 16 / needs-review 7 / planned 18 / live-required 1 /
   deferred 1 / excluded 1 / out-of-scope 1，C0 JSON 逐行复算），**不是证据**，不得换算为
   evidenceId 或证据等级；其中 `live-required` 仅 `PartStudio/extrude`（`C0-CAPABILITY-TRACEABILITY-MATRIX.md:99`），
   也仍无 live 证据。
3. **`evidenceTarget` 是目标，不是已执行结果。** 规则见
   `A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:53-56`；等级写 E0/E1（AIRR 草案；未执行）或
   E0（当前）→E4（目标），均未执行。
4. **无独立 runner / 签收记录。** 证据必须由 Q1 或独立 runner 执行/复核，实现者不得自证
   （`docs/dispatch/2026-12-14/SLOT-Q1.md:40-48`；`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26,213-221`）。
   本次 Q1 只做工程侧登记，未执行任何测试/构建/真栈/live 采集。
5. **产品切片 E2/E3 文档不得计入 parity 覆盖率。** 例如
   `docs/evidence/S4B-PRODUCT-E3-2026-12-13.md:3-7`、`docs/evidence/S4B-PRODUCT-E2-2026-12-13.md:3-8`、
   `docs/evidence/S5-BATCH1-E2E-2026-12-13.md:3-5` 均明示不是 Onshape live/1:1、不是独立 QA、
   不是发布，且无 evidenceId、不对应 C-C0 147 行中的任一行。
6. **evidenceId 规则尚未产生任何记录。** PAR-005 规定 `EV-<capabilityId>-<NN>` 且尚未机器强制
   （`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:40-52`）；Onshape live 记录 schema 规定
   `OS-LIVE-...`（`onshape-evidence-record.schema.json:20-23`）；两者当前实际记录均为 0。

**结论：147 行逐行登记为无证据；covered 证据覆盖 0/141（0.0%）；0 条 E2/E3 parity 证据；
0 个 evidenceId。** 本文件不把 `covered`/`gap 0`/`catalog-only`/`doc-explicit` 写成完成度或证据。

## 3. 与 PAR-001 JSON 衔接（不改原登记）

- **同一行集**：配套 JSON `rows[147]` 的顺序与 `rowId` 与 PAR-001 JSON 的 C0 行（147）一致，
  且与 C0 JSON 147 行顺序一致；无新增/删除/重命名行；`rowId` 清单哈希复算为
  `83c3311877d615f169f2d040b6f1f46f42a3193fe7cec02f8ee9e406b5044bbc`。
- **字段承接**：`family`（PAR-001 的 `group`）、`name`、`scope`、`disposition`、`primaryOwner`、
  `owners[]`、`airrStatus`、`evidenceTarget`、`note` 逐字复制 PAR-001 JSON；复算 `name/family/scope`
  与 C0 JSON 一致（0 差异）。`disposition` 只取矩阵 `scope`，未新增处置。
- **新增字段**：`airrGapRequired`、`airrGapClass`、`airrDraftRef`（仅 detailed 27）、
  `evidenceId:null`、`evidenceState`、`evidenceLevel`、`evidenceRefs:[]`、`ledgerCrossRef`。
- **不改原登记**：未修改 PAR-001 JSON、`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md`、C0 JSON/MD、
  C002 JSON/MD、`AIRR-VOLUME-INDEX-2026-12-12.md`、能力账本、overrides、overlay 或任何生成器；
  未重跑 `scripts/parity/*`。

## 4. 与 PAR-005 / 能力账本的关系（只登记缺口，不改账本）

- 能力账本（只读复算）：**136** 行；`full=0`；状态分布 blocked-design 1 / blocked-kernel 2 /
  blocked-license 1 / gated 50 / partial 81 / planned 1；family 仅 constraint 19 / entity 5 /
  feature 22 / sketch 7 / tooling 83；`evidence` 非空 24/136；`evidenceId` 0 行；owner 全部
  `parity-program`；`generatedAt` 为常量 `2026-11-19`（`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:17-31`）。
- **C0 147 vs 账本 136 非 1:1**：计数单位不同（界面行 vs 生成源行），无 crosswalk；
  `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:119`（§4 #1）与 `:124`（§4 #6）已列为缺陷/待办；
  `:120`（§4 #2）记录账本无 `assembly` family。本登记在 147 行的 `ledgerCrossRef` 上统一标
  `status:"not-mapped"`，不编造映射、不改账本。
- 现状口径：C0 行可逐行回溯到 PAR-001 JSON 与 C0 JSON（同 rowId/scope/owner/evidenceTarget）；
  但**到能力账本尚无 crosswalk**（缺口已登记，待 C1/Q1 给出映射或明确“不映射”，
  `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:129-146`）。账本既有 24 条 evidence 也未映射到
  C0 行；本登记不宣称“矩阵/账本已可追溯闭合”。

## 5. 不宣称清单

- 不宣称任何一行有证据、已验证、已实现、`supported` 或 `full`；不生成、不伪造任何 evidenceId。
- 不宣称 120 项 AIRR 缺口已关闭；11 份 AIRR 卷为 Draft / Proposed，仅为 Owner 文档/方向批准
  （2026-12-12 第二轮），不是逐项批准、不是 CCB/ARB 会签、不是证据
  （`AIRR-VOLUME-INDEX-2026-12-12.md:5-7,133-141,174-179`）。
- 不宣称 6 个 Disposition 已获 Owner/CCB/ARB 逐项批准
  （`AIRR-VOLUME-INDEX-2026-12-12.md:156-159`；D-NOFINE-01 `PENDING_CCB`）。
- 不宣称 `covered` / `gap 0` / `catalog-only` / `doc-explicit` / `evidenceStatus` 是完成度或证据。
- 不宣称矩阵与账本已 crosswalk、可相互换算或已修改/重生成；`full=0` 不变。
- 不宣称 G0 / G1 / G2 / G3 / Stage 1 / Release 有任何变化；不宣称任何产品启用或发布。
- 本文件与配套 JSON 为 E0 登记，不是证据、不是签收、不是发布；未运行测试/构建/真栈/live 采集。

## 6. 关联任务与验收对照（PAR-002）

验收原文（`docs/superpowers/specs/phase1-task-registry.json:8936`）：
“147 行每行有 evidenceId 或 `not-evidenced`；无 E2/E3 不得写 supported/full；120 项 AIRR 缺口显式；矩阵/账本可追溯”。
notes（`:8941`）：“未执行/未采集”。依赖（`:8935`）：“PAR-001、P-13、C-001 和解、对应实现”。

| 验收点 | 本文 / 配套 JSON 对应 | 结论 |
|---|---|---|
| 147 行每行有 evidenceId 或 `not-evidenced` | JSON `rows[147]`；`evidenceId` 147/147 为 `null`；`evidenceState`：141 `not-evidenced` + 6 `disposition-only`；§1、§2 | 已登记（E0）；未执行（0 evidenceId） |
| 无 E2/E3 不得写 supported/full | JSON 行无 `supported`/`full`/`verified`/`implemented` 值（`noRowDeclaresSupportedOrFull`）；§2、§5 | 已登记（E0）；无 supported/full 声明 |
| 120 项 AIRR 缺口显式 | `counts.airrGapRequired=120`（`covered-catalog-only` 114 + `disposition` 6）；`airrStatus` 逐字复制；`airrDraftRef` 仅 detailed 27；§1、§1.2 | 已登记（E0）；缺口未关闭（仍 Draft/Proposed） |
| 矩阵/账本可追溯 | `rowId/scope/owner/evidenceTarget` 与 PAR-001 一致（147/147）；`ledgerCrossRef` 147/147 `not-mapped`；§3、§4 | 已登记（E0）；矩阵侧可追溯；账本 crosswalk 未执行（待 C1/Q1） |
| notes：未执行/未采集 | 头部状态、§2、§5；证据等级 E0 | 未执行 |
