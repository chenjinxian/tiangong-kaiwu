# Q1 PAR-003 — C-002 48 行逐行处置与证据登记（2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据）
> 状态：**Q1 工程侧交付（E0）；逐行处置与证据登记；非证据/非 supported/full/非签收/非发布**
> 关联 taskId：PAR-003（`docs/superpowers/specs/phase1-task-registry.json:8949-8971`，`phase1Status:"listed"`）
> 证据等级：E0（文档/登记；未执行 E1/E2/E3）
> 配套 JSON：[`q1-par-003-c002-row-evidence-register-2026-12-14.json`](./q1-par-003-c002-row-evidence-register-2026-12-14.json)

本文件只做 C-002 装配能力矩阵 48 行的逐行处置与证据状态登记（E0）。它**不**修改
`c002-assembly-capability-matrix.json` / `C002-ASSEMBLY-CAPABILITY-MATRIX.md`、
`c0-capability-traceability-matrix.json` / `C0-CAPABILITY-TRACEABILITY-MATRIX.md`、
`a0-par-001-row-disposition-register-2026-12-14.json`、能力账本、overrides 或任何生成器；
未运行生成器/测试/构建/StandaloneDb/真栈/live 采集；未使用 git。本文件与配套 JSON 中
**没有任何 evidenceId、没有任何行被写为有证据、已验证、已实现、`supported` 或 `full`**。

## 1. 计数与口径（只读，2026-12-14 树内复算）

| 计数项 | 值 | 来源 / 复算 |
|---|---:|---|
| C-002 总行 | **48** | `c002-assembly-capability-matrix.json` `summary.total`；PAR-001 JSON C002 行 48 |
| disposition | covered **41** / excluded **3** / out-of-scope **4** / gap **0** | `summary` 与逐行 `scope` 复算 |
| covered 全部 `not-evidenced` | **41/41** | JSON covered 行 `evidenceState:"not-evidenced"`、`evidenceId:null`、`evidenceRefs:[]` |
| 非 covered（处置）行 | **7**（excluded 3 + out-of-scope 4） | JSON 非 covered 行 `evidenceState:"disposition-only（非 gap；不适用证据）"`、`isGap:false` |
| evidenceIdRows（非空 evidenceId 的行） | **0** | JSON 48/48 行 `evidenceId:null`；C002 JSON / PAR-001 JSON 中 `evidenceId` 出现 0 次 |
| covered 证据覆盖 | **0/41（0.0%）** | 无 evidenceId、无 evidenceRefs、无 E1/E2/E3 |
| exclusionCode 分布 | `excluded:standard-content` **3**；`out-of-scope:simulation` **4** | 沿用 PAR-001 编码；逐行 `exclusionCode` |
| 10 Mate 行 | **10** | section 2.5 的 10 行（§3.1） |
| Relation 类 | **4 类**（Gear / Rack and Pinion / Screw / Linear）+ **1 行通用 `ASM-RELATIONS`** | section 2.7 共 **5 行**（§3.2）；不得写成 4 行 |
| Owner 记录（7 行非 covered） | **pending-owner-record 7/7**（satisfied 0） | 当前树内无 Owner/CCB 书面确认记录（§4） |
| covered 主 owner | `B-C6` 38 + `B-C10` 3（= 41） | PAR-001 JSON 逐行 `primaryOwner` 复算 |
| 非 covered 主 owner | `C-C1` 7（contract 映射） | PAR-001 JSON 逐行复算；非 Owner 书面确认 |

> **口径**：`gap 0` 不是完成度；`covered` 是规划覆盖，`48/48 disposition` 只表示每行有处置/规划
> 归属（`C002-ASSEMBLY-CAPABILITY-MATRIX.md:2-4`：机器生成矩阵，**不是**实现/验收证据）。
> `notEvidencedRows = 41`（covered 且 `evidenceState="not-evidenced"`）；
> `dispositionOnlyRows = 7`（excluded 3 + out-of-scope 4，不计为 gap，也不走证据覆盖率）。
> 计数与 `rows` 逐行自洽（生成脚本断言 + 写后重新载入复核）。

### 1.1 来源与只读哈希

行数按 LF 字节数统计（与 `wc -l` 一致）；SHA-256 为文件字节（原样换行）的只读计算。

| 文件 | 行数 | SHA-256 | 备注 |
|---|---:|---|---|
| `docs/parity/c002-assembly-capability-matrix.json` | 1000 | `dd3d584f483fddaaf80ef6a706a7d733e5f341707f9f5ab82ac0980a2dba1cf0` | `generatedAt 2026-12-11T15:24:46.510Z`；48 rows |
| `docs/parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md` | 88 | `23a73ed21e202a33434bfab4b0fef92f24cf95bc8128f755162048489fe102d1` | 表 48 行在 L41-88 |
| `docs/parity/a0-par-001-row-disposition-register-2026-12-14.json` | 4504 | `2d8d846a6e7534fa5fe2b7745ed85374b3ec4f871d066b6fe2ccc8f868cb3404` | `a0-par-001-row-disposition/1` |
| `docs/parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md` | 157 | `524e5604d2cfc5fe75280a773e55b0572b332b8e1bddb083a92f6c6b86a24670` | 基线/口径 |
| `docs/superpowers/specs/phase1-task-registry.json` | 9141 | `55458176d26efb87b103c5a870abf73cc5d235c9134f47b533864539f4ea94b6` | C-002 `:5036-5052`；PAR-003 `:8949-8971` |
| `docs/superpowers/specs/phase1-decisions.json` | 922 | `5ef1454066b26a0a7d4aaba142e7423aee81d536614d1d6d3f0a6580f3ba450c` | D-NOFINE-01 `:102-132` |
| `docs/parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md`（引用） | 166 | `c7f961618d15f5a75bb680c6a94461099ea509459a893c526461141480247468` | 账本差异 §4 |
| `docs/parity/capability-ledger.json`（引用） | 2615 | `a0493253b671608aeded79e266bd9609e9d28f4887d8a2b3bb18d718266130ef` | 136 行、`full=0`、无 assembly family |
| `docs/parity/STATUS-DEFINITIONS.md`（引用） | 113 | `87d354303996005ac24ca90654fe91e534a71a014c261983b721dc20a170dec9` | 状态定义 |

- C002 ID 清单 SHA-256（按 ID 字典序、`\n` 连接）：`ed09a4686a75b4f9f1141a76c6f5467befa55571e5808e0a31d8e96f5fb1fe40`
  （与本登记复算、PAR-001 `sources.c002.idsSha256`、`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:122-123` 一致）。

## 2. 41/41 covered 全部 `not-evidenced`

- 配套 JSON：41 个 covered 行逐行 `evidenceId:null`、`evidenceState:"not-evidenced"`、
  `evidenceLevel:"none（规划覆盖；未执行）"`、`evidenceRefs:[]`、`ownerRecord:null`。48/48 行
  `evidenceId:null`。
- C002 JSON 行字段为 `id/section/name/scope/contract/kernel/backend/ui/solver/acceptance/note`
  （无 `evidenceId`、无 `evidenceStatus`、无 owner）；PAR-001 JSON 为 41 covered 行登记的证据目标是
  `"E0（规划覆盖）→E2/E3（目标）"`——**目标不是证据**（`A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:98-106`）。
- 无 E2/E3：`AIRR-VOLUME-INDEX-2026-12-12.md:58`“已执行 E0–E4 证据 0”；树内无 `OS-LIVE-*`
  证据记录文件（`onshape-evidence-record.schema.json:20-23` 只有正则）；产品切片 E2/E3 文档
  （`docs/evidence/S4B-PRODUCT-E3-2026-12-13.md:3-7`、`docs/evidence/S4B-PRODUCT-E2-2026-12-13.md:3-8`、
  `docs/evidence/S5-BATCH1-E2E-2026-12-13.md:3-5`）明示不是 Onshape live/1:1、不是独立 QA、不是发布，
  无 evidenceId、不映射 C-002 行，不得计入覆盖率。
- 依赖侧无逐行证据闭环：registry dependencies 记 `PAR-001、P-14、B-003、B-150..B-157、NS-005/006/008、X-003`
  （`phase1-task-registry.json:8959`；其中 P-14 源文件不在当前树，仅为依赖引用、不可在当前树核对）；notes
  记录包级收窄 B-C6→B-003、B-150..B-157 且“未执行/未采集”（`:8965`）；B-003/B-150..B-157/NS-005/006/008/X-003
  的运行结果、E1/E2/E3 证据在树内不存在。
- 证据独立性规则：由 Q1 或独立 runner 执行/复核，实现者不得自证
  （`docs/dispatch/2026-12-14/SLOT-Q1.md:40-48`；`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26,213-221`）；
  本次 Q1 未执行任何测试/构建/真栈。

**结论：41/41 covered 全部 `not-evidenced`；0/41 有证据；0 条 E1/E2/E3 parity 证据。**
`covered` 与 `gap 0` 不构成完成度。

## 3. 10 Mate / 4 Relation 类（另 1 行通用 `ASM-RELATIONS`）逐类

### 3.1 10 行 Mate（section 2.5）

来源：`C002-ASSEMBLY-CAPABILITY-MATRIX.md:55-64`；C002 JSON section 2.5（total 10 / covered 10）。

| rowId | mateClass | section | primaryOwner | evidenceState |
|---|---|---|---|---|
| `ASM-MATE-FASTENED` | Fastened | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-REVOLUTE` | Revolute | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-SLIDER` | Slider | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-PLANAR` | Planar | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-CYLINDRICAL` | Cylindrical | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-PINSLOT` | Pin Slot | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-BALL` | Ball | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-PARALLEL` | Parallel | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-TANGENT` | Tangent | 2.5 | B-C6 | not-evidenced |
| `ASM-MATE-WIDTH` | Width | 2.5 | B-C6 | not-evidenced |

### 3.2 4 个 Relation 类 + 1 行通用 `ASM-RELATIONS`（section 2.7，共 5 行）

来源：`C002-ASSEMBLY-CAPABILITY-MATRIX.md:73-77`；C002 JSON section 2.7（total 5 / covered 5）。

| rowId | relationClass | section | primaryOwner | evidenceState |
|---|---|---|---|---|
| `ASM-RELATIONS` | general（通用 Relations 行） | 2.7 | B-C6 | not-evidenced |
| `ASM-REL-GEAR` | Gear | 2.7 | B-C6 | not-evidenced |
| `ASM-REL-RACK` | Rack and Pinion | 2.7 | B-C6 | not-evidenced |
| `ASM-REL-SCREW` | Screw | 2.7 | B-C6 | not-evidenced |
| `ASM-REL-LINEAR` | Linear | 2.7 | B-C6 | not-evidenced |

> 口径：**4 个 Relation 类（另 1 行通用 `ASM-RELATIONS`），共 5 行；不得写成 4 行。**
> 10 Mate 与 5 行 Relations 全部为 `covered` + `not-evidenced`；登记只表示规划覆盖与分类归属，
> **不表示已实现、已验证或与 Onshape 对齐**。

## 4. 7/7 排除/超范围处置与 Owner 记录 **pending**

| rowId | section | disposition | exclusionCode | referencedDecision | ownerRecord.status | gap? |
|---|---|---|---|---|---|---:|
| `ASM-STD-CONTENT` | 2.2 | excluded | `excluded:standard-content` | D14 | pending-owner-record | 否（非 gap） |
| `ASM-STD-LIB` | 2.2 | excluded | `excluded:standard-content` | D14 | pending-owner-record | 否（非 gap） |
| `ASM-STD-CUSTOM` | 2.2 | excluded | `excluded:standard-content` | D14 | pending-owner-record | 否（非 gap） |
| `ASM-SIM` | 2.9 | out-of-scope | `out-of-scope:simulation` | D2 | pending-owner-record | 否（非 gap） |
| `ASM-SIM-MODAL` | 2.9 | out-of-scope | `out-of-scope:simulation` | D2 | pending-owner-record | 否（非 gap） |
| `ASM-SIM-ASYNC` | 2.9 | out-of-scope | `out-of-scope:simulation` | D2 | pending-owner-record | 否（非 gap） |
| `ASM-SIM-RIGID` | 2.9 | out-of-scope | `out-of-scope:simulation` | D2 | pending-owner-record | 否（非 gap） |

事实与依据：

1. **矩阵 note 只引处置编号**：excluded 3 行引 D14（`C002-ASSEMBLY-CAPABILITY-MATRIX.md:46-48`），
   out-of-scope 4 行引 D2（`C002-ASSEMBLY-CAPABILITY-MATRIX.md:81-84`）；矩阵生成源
   `scripts/parity/build-c002-assembly-traceability.mjs:32-34,81-84` 同文。matrix `gap 0`、
   `pending: []`（`C002-ASSEMBLY-CAPABILITY-MATRIX.md:11-15,33-35`）——这 7 行是**处置**
   （excluded / out-of-scope），**不是 gap**，也不代表已实现/完成。
2. **registry C-002 未登记 Owner 书面确认**：acceptance 要求“Owner 确认记录”
   （`phase1-task-registry.json:5047`）；`phase1Status:"pending-decision"`（`:5049`）；
   gate “G1（Owner 确认待补）”（`:5050`）；notes “Proposed；TBD：Owner 确认日期/记录；covered≠supported；
   不要与 D14 Standard Content 混淆。”（`:5052`）。
3. **相关决策未关闭**：`phase1-decisions.json` D-NOFINE-01（`:102-132`）`status:"PENDING_CCB"`（`:128`），
   `impact.evidence` 记“0 条 E0–E4 已执行”（`:110`），`pendingGates` 记“CCB：归位方案批准记录 pending”
   （`:114`）与“6 个 C-C0 Disposition：逐项批准 pending”（`:117`）。该决策针对 NO-FINE 归位/ C-C0
   Disposition，**不是** C-002 这 7 行的 Owner 书面确认记录，不能替代。
4. **结论**：当前树内**不存在**这 7 行的 Owner/CCB 书面确认记录 → JSON 逐行
   `ownerRecord: {status:"pending-owner-record", referencedDecision:"D14"|"D2", sourceRef, claimsNotMade:["未获 Owner/CCB 书面确认"]}`；
   `ownerRecordPending = 7`、`ownerRecordSatisfied = 0`。不伪造签字/批准；不把 excluded/out-of-scope
   当 gap（`isGap:false` 48/48）；重开仍需 Owner/CCB 决策与完整流程。
5. 7 行 `primaryOwner` 为 `C-C1`（PAR-001 contract 映射），只是登记 owner，不是 Owner 书面确认。

## 5. 与 PAR-001 / PAR-005 衔接（不改原登记、不改账本）

- **PAR-001 一致**：配套 JSON `rows[48]` 的顺序/`rowId` 与 PAR-001 JSON C002 行及 C002 JSON 一致；
  `section`（PAR-001 的 `group`）、`name`、`scope`、`disposition`、`primaryOwner`、`owners[]`、`note`
  逐字承接；`name/section/scope` 复算与 C002 JSON 一致（0 差异）；`rowId` 清单哈希
  `ed09a4686a75b4f9f1141a76c6f5467befa55571e5808e0a31d8e96f5fb1fe40`。未修改 PAR-001 JSON、
  C002 JSON/MD、C0 JSON/MD、账本或生成器。
- **账本无 assembly family**：能力账本 136 行、`full=0`，family 只有 constraint / entity /
  feature / sketch / tooling；无 `assembly` family（只读复算；`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:17-31,120`）。
  `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:120`（§4 #2）把“账本无 assembly family、
  C002 未入账”列为真实缺口；`:119`（§4 #1）记 136 vs 147 非 1:1、缺 crosswalk。
- **C002 48 行 → 账本无 crosswalk**：本登记不做映射（未宣称已映射），是否入账需 CCB/A0/C1 决策
  （`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:129-146`）；不手改账本。
- **包级收窄同步**：registry notes 记“P15 包级收窄同步（2026-12-12）：未执行/未采集；包级收窄：
  B-C6→B-003、B-150..B-157”（`phase1-task-registry.json:8965`）；不改变 48 行计数与 41/3/4 处置。

## 6. 不宣称清单

- 不宣称 41/41 有证据、已验证、已实现、`supported` 或 `full`；全部 41 covered 为 `not-evidenced`。
- 不宣称 7/7 已有 Owner 记录或已获批准；7/7 为 `pending-owner-record`，未获 Owner/CCB 书面确认。
- 不宣称 Mate / Relations 已实现或已对齐；10 Mate 与 4 Relation 类（另 1 行通用 `ASM-RELATIONS`，
  共 5 行）只做逐类登记，全部 `not-evidenced`。
- 不把 excluded / out-of-scope 当 gap，也不当作已实现/完成；`gap 0` 不是完成度；
  `covered` / `catalog-only` / `approx` 不是证据。
- 不宣称 48 行进入能力账本或有 crosswalk；不宣称账本 `full>0` 或已被修改/重生成。
- 不宣称任何产品启用、发布或 Gate 变化（G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动引用自 `AIRR-VOLUME-INDEX-2026-12-12.md:23-27`，不重算、不改变）。
- 本文件与配套 JSON 为 E0 登记，不是证据、不是签收、不是发布；未执行测试/构建/真栈/live 采集。

## 7. 关联任务与验收对照（PAR-003）

验收原文（`docs/superpowers/specs/phase1-task-registry.json:8960`）：
“48/48 disposition；41/41 covered 有证据或 `not-evidenced`；7/7 排除/超范围有 Owner 记录；10 Mate/4 Relations 逐类；不把 excluded 当 gap”。
notes（`:8965`）：“未执行/未采集；P15 包级收窄同步（2026-12-12）：**未执行/未采集**；包级收窄：B-C6→B-003、B-150..B-157”。
证据等级目标（`:8961`）：`E1+E2、E3（按行）`；本交付实际为 E0。

| 验收点 | 本文 / 配套 JSON 对应 | 结论 |
|---|---|---|
| 48/48 disposition | JSON `rows[48]`；`counts.disposition` 41/3/4；§1 | 已登记（E0）；未执行 |
| 41/41 covered 有证据或 `not-evidenced` | 41/41 `evidenceState="not-evidenced"`、`evidenceId:null`；§2 | 已登记（E0）；未执行（0 有证据） |
| 7/7 排除/超范围有 Owner 记录 | 7/7 `ownerRecord.status="pending-owner-record"`；§4 | 未满足（pending；树内无书面记录） |
| 10 Mate / 4 Relations 逐类 | §3：10 Mate 行；4 个 Relation 类 + 1 行通用 `ASM-RELATIONS`（共 5 行）；JSON `grouping` | 已登记（E0）；未验证 |
| 不把 excluded 当 gap | JSON 48/48 `isGap:false`；7 个非 covered 行仅 disposition-only；§1、§4 | 已登记（E0） |
| notes：未执行/未采集 | 头部状态、§2、§6；证据等级 E0 | 未执行 |
