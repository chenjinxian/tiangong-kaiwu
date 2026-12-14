# Q1 全量 Parity 审计与差异报告（PAR-006）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据）
> 状态：**Q1 工程侧交付（E0）；只读审计报告；非证据/非签收/非 release**
> 关联 taskId：PAR-006（`docs/superpowers/specs/phase1-task-registry.json:9021-9043`，`phase1Status:"listed"`；依赖 PAR-002..005、P-12，L9031）
> 证据等级：E0（文档/只读复算；未执行测试、构建、真栈、live 采集或生成器）
> 审计 JSON：[`q1-par-006-parity-audit-2026-12-14.json`](./q1-par-006-parity-audit-2026-12-14.json)

**一句话结论**：C-C0 **147** + C-002 **48** = **195** 行；其中 **0** 行有 `evidenceId`（证据覆盖 **0/195**）；E2/E3 parity 证据 **0**；`OS-LIVE-*` 证据记录 **0**；能力账本 **136** 行、`full=0`；本报告只做只读审计与差异登记，**不宣称 release/full/supported**，所有差异与整改项均未关闭或 pending。

---

## 1. 范围与基线（只读，2026-12-14）

**只读范围与方法**：2026-12-14 在 `docs/m12-q1-evidence-plan` 工作树内只读读取下列文件并用 node 逐文件复算计数/哈希/词频；未运行构建、单元/契约/e2e 测试、StandaloneDb、真栈、live 采集或任何生成器；未修改源矩阵、账本、overrides、overlay、schema、PAR-001 登记 JSON 或生成器；未运行 git。文件内容 SHA-256 为本次读取快照的 Q1 复算，**仅用于审计追溯，不是 freeze/签名**。

| 基线文件 | 本次读取的关键事实 / 行号 | 文件 SHA-256（Q1 复算） |
|---|---|---|
| `docs/parity/c0-capability-traceability-matrix.json` | `generatedAt 2026-12-11T16:19:23.126Z`；summary total 147 / registryRows 126 / covered 141 / gap 0 / excluded 4 / deferred 1 / outOfScope 1；rows 147 | `c9358d0d17e1531bd3eda60d0609004f608c036a72a761b9ace328ca3a5e5d83` |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` | 196 行；`PartStudio/extrude` L99；非 covered 行 L131/165-166/194-196 | `4f71f5828efef2a4228277e9dfda1d6f45cadfda60b44d41b3efe671efd06d71` |
| `docs/parity/c002-assembly-capability-matrix.json` | `generatedAt 2026-12-11T15:24:46.510Z`；summary total 48 / covered 41 / gap 0 / excluded 3 / outOfScope 4；rows 48 | `dd3d584f483fddaaf80ef6a706a7d733e5f341707f9f5ab82ac0980a2dba1cf0` |
| `docs/parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md` | 88 行；excluded L46-48；10 Mate L55-64；Relations L73-77；out-of-scope L81-84 | `23a73ed21e202a33434bfab4b0fef92f24cf95bc8128f755162048489fe102d1` |
| `docs/parity/capability-ledger.json` | 136 行；`generatedAt 2026-11-19`；counts.total 136；byStatus 见 §2 | `a0493253b671608aeded79e266bd9609e9d28f4887d8a2b3bb18d718266130ef` |
| `docs/parity/capability-overrides.json` | schemaVersion 1；`overrides` 25 条 | `11d70a2a0be624ff1b03296b8aca436f02cd0eab83c6ecdf99869766ecdabcba` |
| `docs/parity/feature-manifest-overlay.json` | `types` 21 类型；`reviewStatus:"shadow-draft"`；frozen 0/21 | `15ff47be32658fa2c2cca178c59858424c624aaec72e35796838cb131a17e223` |
| `docs/parity/a0-par-001-row-disposition-register-2026-12-14.json` | schemaVersion `a0-par-001-row-disposition/1`；195 行；counts/sources/idsSha256 | `2d8d846a6e7534fa5fe2b7745ed85374b3ec4f871d066b6fe2ccc8f868cb3404` |
| `docs/parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md` | §1 基线 L17-31；§4 差异 9 条 L117-127；§5 修正建议 L129-146 | `c7f961618d15f5a75bb680c6a94461099ea509459a893c526461141480247468` |
| `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` | §1.3 L131-148；§8.4 L491-500；PR-02 L714；OD-14 L744 | `509a57a8fd522bbc31f7a8e5181fff39c33dacd20464d54cc525f4e6cb6cac34` |
| `docs/architecture/AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md` | BLK-02 L45；PR-02 L62；未采集 L98；不宣称 L110-111 | `aa64eef641c241f83d5f3a5a8079848e6fb1210ee2f91a2c9e5bc5a6a50fa7a1` |
| `docs/superpowers/specs/phase1-decisions.json` | gateSnapshot L6-26；D-NOFINE-01 L102-132；D-R0-EX-01 L513-540；D-LEDGER-01 L827-857 | `5ef1454066b26a0a7d4aaba142e7423aee81d536614d1d6d3f0a6580f3ba450c` |
| `docs/superpowers/specs/phase1-task-registry.json` | 330 任务行；PAR-004 L8973-8995；PAR-006 L9021-9043；C-001 L5012-5034；C-002 L5036-5053 | `55458176d26efb87b103c5a870abf73cc5d235c9134f47b533864539f4ea94b6` |
| `docs/parity/onshape-evidence-record.schema.json` | evidenceId 正则 L20-23；status enum L28-37；blockedReason L118-121；blocked-evidence required L162-169 | `7ead1c22c05d60c1e6e37aee27253d37623064cfe5ee8b72aa9800e58e315e74` |

**其他只读引用（未计文件哈希）**：`docs/parity/A0-PAR-001-MATRIX-BASELINE-2026-12-14.md:15-31,75-87,119-126`；`docs/architecture/AIRR-VOLUME-INDEX-2026-12-12.md:45-58,118-141`；`docs/parity/STATUS-DEFINITIONS.md:20-39`；`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:14-37,43-75`；`docs/HISTORY.md:74`；`docs/parity/README.md:23-24`；`docs/architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md:143,163`；`docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md`；`docs/evidence/S4B-PRODUCT-E2-2026-12-13.md:3-4`；`docs/evidence/S4B-PRODUCT-E3-2026-12-13.md:3-6`；`docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md:3-8`；`docs/evidence/S5-BATCH1-E2E-2026-12-13.md:3-4`；`scripts/parity/lib/capability-ledger.mjs:17`；`scripts/parity/build-onshape-w0b-checklist.mjs:16-20,48-49`。

---

## 2. 计数与校验表

| 校验项 | 基线/期望（来源） | Q1 复算 | 结果 |
|---|---|---|---|
| C-C0 总行 | 147 = 126 registry + 21 非 registry（C0 summary；PAR-001 §1） | 147；126 + 21 | 一致 |
| C-C0 scope | covered 141 / gap 0 / excluded 4 / deferred 1 / out-of-scope 1（C0 summary） | 141 / 0 / 4 / 1 / 1 | 一致 |
| C-002 总行 | 48（C002 summary） | 48 | 一致 |
| C-002 scope | covered 41 / gap 0 / excluded 3 / out-of-scope 4（C002 summary） | 41 / 0 / 3 / 4 | 一致 |
| 合计 | 147 + 48 = 195（PAR-001 §3.1） | 195 | 一致 |
| 行标识唯一 | `matrix:rowId` 195；去重 rowId 193（PAR-001 §3.1） | 195 / 193；跨矩阵同名 `ASM-BOM`、`ASM-INTERFERENCE` | 一致 |
| AIRR 缺口口径 | catalog-only 120 = 114 covered + 6 Disposition；detailed 27；120 + 27 = 147（AIRR-VOLUME-INDEX:45-58；PAR-001 counts） | 120 / 27；114 + 6；147 | 一致 |
| 非 covered 行 | C0 6（excluded 4 + deferred 1 + out-of-scope 1）；C002 7（excluded 3 + out-of-scope 4） | 6；7；6 + 7 = 13 | 一致 |
| C0 `evidenceStatus` 分布 | —（C0 JSON 逐行） | doc-explicit **102** / doc-implied **16** / needs-review **7** / planned **18** / live-required **1**（`PartStudio/extrude`）/ deferred **1** / excluded **1** / out-of-scope **1**（合计 147） | 记录（口径差见 §5 D-10） |
| C002 `evidenceStatus` 字段 | 无该字段（C002 行字段 11 个：id/section/name/scope/contract/kernel/backend/ui/solver/acceptance/note） | 无该字段 | 记录 |
| 行级 `evidenceId` | 0（C0/C002 行无该字段；PAR-001 登记 0；账本 0） | C0 0；C002 0；PAR-001 0；账本 0 | 一致（0/195） |
| PAR-001 登记 | 195 行；0 空 owner；0 空 evidenceTarget | 195；0；0 | 一致 |
| 能力账本 | 136 行；`full=0`；partial 81 / gated 50 / blocked-kernel 2 / blocked-design 1 / blocked-license 1 / planned 1（PAR-005 §1） | 136；0；81 / 50 / 2 / 1 / 1 / 1 | 一致 |
| 账本 evidence / lastUpdated / owner | evidence 非空 24/136；lastUpdated 非空 25/136；owner 全 `parity-program`（PAR-005 §1） | 24/136；25/136；136/136 | 一致 |
| overrides / overlay | overrides 25；overlay 21 类型、frozen 0/21、shadow-draft（PAR-005 §1） | 25；21；0；shadow-draft | 一致 |
| 账本 `generatedAt` | 常量 `2026-11-19`（PAR-005 §1、§4 #7；`scripts/parity/lib/capability-ledger.mjs:17`） | JSON `generatedAt` = `2026-11-19` | 一致（非真实重生成时间，见 D-07） |

### 2.1 哈希复算（ID 清单）

| 项 | 期望值（PAR-001 §4 第 1 条，L119-126） | Q1 复算 | 结果 |
|---|---|---|---|
| C0 ID 清单 SHA-256（字典序，`\n` 连接） | `83c3311877d615f169f2d040b6f1f46f42a3193fe7cec02f8ee9e406b5044bbc` | 同左 | 一致 |
| C002 ID 清单 SHA-256 | `ed09a4686a75b4f9f1141a76c6f5467befa55571e5808e0a31d8e96f5fb1fe40` | 同左 | 一致 |
| 合并清单 SHA-256（`C0\n` + C0 IDs + `\nC002\n` + C002 IDs） | `5a14fddedeaffd5fa2a1c580499422ceaed545e424a9fd8bd5397f3f655a6b0f` | 同左 | 一致 |

> 复算方式：node 读取 C0/C002 JSON 的 `rows[].id`，按字典序排序、`\n` 连接后 SHA-256；与 PAR-001 登记 JSON `sources.*.idsSha256` / `sources.combinedIdsSha256` 逐字一致。该哈希只证明行 ID 清单未漂移，不证明行内容/证据。

---

## 3. 证据覆盖

| 指标 | 值 | 说明/来源 |
|---|---:|---|
| 总行数 | **195** | C0 147 + C002 48 |
| 有 `evidenceId` 的行 | **0** | C0/C002 行无 `evidenceId` 字段；PAR-001 登记无 `evidenceId`；账本 136 行无 `evidenceId` 字段 |
| 证据覆盖率 | **0/195（0.0%）** | 0 ÷ 195 |
| `not-evidenced` 行 | **195** | 全量 195 行均无 `evidenceId`；拆分：需证据目标 **182** = C0 covered **141** + C002 covered **41**（均 `not-evidenced`）；`disposition-only` **13** = C0 **6**（excluded 4 + deferred 1 + out-of-scope 1）+ C002 **7**（excluded 3 + out-of-scope 4；非 gap、不适用证据目标）；13 行计入 195 的“无 evidenceId”总数、单列说明 |
| E2/E3 parity 证据 | **0** | 无独立 runner 的逐行 parity E2/E3 记录；`AIRR-VOLUME-INDEX-2026-12-12.md:58` 记“已执行 E0–E4 证据 0” |
| `OS-LIVE-*` 证据记录 | **0** | 当前树无符合 `onshape-evidence-record.schema.json` 的 `OS-LIVE-*` 记录文件；例如 registry L8984 验收原文、schema 正则（L22/L124）与旧 ADR pointer 提及 |
| 账本 `evidence` 非空行 | 24/136 | `evidence` 为私有/测试指针数组，不是行级 `evidenceId`；账本 136 与 195 非 1:1（PAR-005 §4 #1/#6），**不得**计为 parity 行证据 |
| 产品切片 E2/E3 文档计入 parity 覆盖 | **0** | 见下 |

**产品切片 E2/E3 不计入说明**：`docs/evidence/` 内的 S4B/S4F/S5 等记录是**产品切片/真栈执行记录**，不是逐行 Onshape parity 行证据：

- `S4B-PRODUCT-E3-2026-12-13.md:3-6` 自述“**不是 Onshape live/1:1、不是 artifact-mode、不是隔离栈/fresh DB、不是独立 QA、不是发布**”；
- `S4B-PRODUCT-E2-2026-12-13.md:3-4` 自述“不是 E3、不是 Onshape live/1:1、不是 artifact-mode、不是独立 QA、不是发布”；
- `S4F-TRUE-STACK-E2-RPC-2026-12-12.md:3-8` 自述“release artifact-mode、人类 QA 未完成；……不是产品启用、不是能力 supported/full、不是发布”（删节号处省略“不是 S4f 完成、”）；
- `S5-BATCH1-E2E-2026-12-13.md:3-4` 自述“不是 S5 完成、不是 V1 wire 删除、不是全部 spec 迁移、不是独立 QA、不是发布”。

这些文档**无 `evidenceId`**、**无逐行 C0/C002 行映射**、**自述非独立 QA**，因此不计入 0/195 覆盖率，也不能用作任何 C0/C002 行的证据或能力升级依据（`STATUS-DEFINITIONS.md:20-39`；`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:14-37,200-207`）。

**`covered` / `gap 0` / `catalog-only` 不是证据**：C0 scope `covered=141`、C002 `covered=41` 是规划覆盖/任务映射；`gap 0` 不代表已有证据；120 项 `catalog-only` 仅为 AIRR 草案（Owner 文档/方向批准，非逐项批准、非证据、非实现：`AIRR-VOLUME-INDEX-2026-12-12.md:5-21,133-141`）。

---

## 4. 无 unsupported 声明检查（`supported` 词频与状态值扫描）

**方法**：2026-12-14 用 node 对下列 9 个文件做只读文本扫描——统计小写 token `supported` 出现次数并逐处归类（`unsupported*` 子串 / 否定或口径文字 / 其他），同时枚举状态字段取值（C0 `scope`/`evidenceStatus`、C002 `scope`、PAR-001 `scope`/`disposition`/`airrStatus`、账本与 overrides 的 `status`）以确认无完成态取值。**仅扫描以下文件**；未扫描其余 `docs/`、`docs/evidence/`、私有仓、已删除文件、commit message/PR 文本。

| 文件 | `supported` 次数 | 上下文归类（行号） | 判定 |
|---|---:|---|---|
| `docs/parity/c0-capability-traceability-matrix.json` | **0** | — | 无命中 |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` | **0** | — | 无命中 |
| `docs/parity/c002-assembly-capability-matrix.json` | **0** | — | 无命中 |
| `docs/parity/C002-ASSEMBLY-CAPABILITY-MATRIX.md` | **0** | — | 无命中 |
| `docs/parity/capability-ledger.json` | 10 | 全部为 `unsupported` / `projection-unsupported` / `unsupportedChain` 子串（L920、L946、L954、L958、L969、L1013、L1021、L1025、L2147、L2263） | 非 `supported` 声明 |
| `docs/parity/CAPABILITY-LEDGER.md` | 10 | 全部为同类 `unsupported*` 子串（6 行：L62=1、L63=3、L64=1、L66=3、L127=1、L132=1） | 非 `supported` 声明 |
| `docs/parity/capability-overrides.json` | 10 | 全部为同类 `unsupported*` 子串（L241、L296、L340、L372、L392、L399、L403、L410、L417、L421） | 非 `supported` 声明 |
| `docs/parity/feature-manifest-overlay.json` | **0** | — | 无命中 |
| `docs/parity/a0-par-001-row-disposition-register-2026-12-14.json` | 35 | 35 次均为否定/口径文字：`status` 字段 1 次（L4，“非证据/非 supported/非批准”）+ C002 行 `note` 34 次（“C002 规划覆盖；不是证据/supported”）；无行状态值 | 非 `supported` 声明 |

**状态字段取值复核**（枚举值，无完成态）：

- C0 `scope`：covered 141 / excluded 4 / deferred 1 / out-of-scope 1；C0 `evidenceStatus`：doc-explicit 102 / doc-implied 16 / needs-review 7 / planned 18 / live-required 1 / deferred 1 / excluded 1 / out-of-scope 1。
- C002 `scope`：covered 41 / excluded 3 / out-of-scope 4（无 `evidenceStatus` 字段）。
- PAR-001 登记：`scope` 与 `disposition` 取值一致——covered 182 / excluded 7 / deferred 1 / out-of-scope 5；`airrStatus`：detailed 27 / catalog-only-需完整 AIRR 120 / not-tracked 48。
- 账本 `status`：partial 81 / gated 50 / blocked-kernel 2 / blocked-design 1 / blocked-license 1 / planned 1；**无 `full`/`supported` 行**。
- overrides `status`：partial 18 / gated 2 / blocked-kernel 2 / blocked-license 1 / blocked-design 1 / planned 1（25 条）；**无完成态**。
- 账本/overrides 中英文词 `full` 仅出现在 `missing` 的“未按七维 full 门审计（W0 基线）”与否定句“入口可用不等于 full parity”等文字（账本 JSON 67 次、MD 65 行；overrides 2 条）；账本 JSON 中 `"full"` 作为状态值出现 **0** 次（`counts.byStatus` 无 full）。

**结果**：在所列 9 个文件中，**未发现把矩阵行或能力行声明为 `supported` 或 `full` 的状态值或肯定断言**；命中均为 `unsupported*` 子串或否定/口径文字。

**局限（不宣称穷尽）**：本检查只是对 9 个文件、2026-12-14 快照的词频与状态值扫描，**不宣称穷尽全部文本**；未覆盖其余 docs/ 文档、docs/evidence/、私有仓、已删 W0 文件、提交历史/PR 描述；词频扫描不能证明语义上不存在其他形式的过度宣称，未做全部段落的逐句人工审阅；未要求外部 OCR/多语言检查；扫描结果不替代独立 QA 逐行证据审查。

---

## 5. 差异清单（D-01..D-15）

> D-01..D-09 逐条引用 `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md` §4（L117-127）；D-10..D-15 为本次审计补充。`status` 使用既定状态词（`pending-decision` 待决策/确认；`not-evidenced` 未取证；`not-collected` 未采集；`disposition` 说明性/已按既有处置）。**`disposition` ≠ 已关闭**（仅为口径说明，不表示差异已解决）；**全部差异未关闭**。

| ID | 差异（摘要） | 事实与证据（文件:行） | 状态 | 责任角色 | 关闭判据 |
|---|---|---|---|---|---|
| **D-01** | 账本 **136** vs C0 **147**（计数单位不同，非 1:1；缺 crosswalk） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:119`；C0 summary；账本 counts | pending-decision | C1 / Q1 | 给出 C0 147 → 账本 136 的映射表或明确“不映射”结论；不得手改账本 |
| **D-02** | 账本 **136** vs C002 **48**（账本无 `assembly` family；装配能力未入账） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:120`；账本 family 分布 | pending-decision | CCB / A0 / C1 | CCB/A0/C1 决策 assembly 是否入账并留记录；未入账差异保持显式 |
| **D-03** | 旧快照 **127** vs 当前 **136**（净增 +9 行无逐行变更台账可解释） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:121`；`phase1-decisions.json:12`（gateSnapshot capabilityLedger `127 行 / full=0`） | pending-decision | A0 / C1 | 旧快照更正注记（127 为 2026-11-19 旧快照、当前 136）+ 变更可追溯条目；不改写历史决策正文 |
| **D-04** | **126**（C0 registry）vs **127**（旧快照）是不同工件（说明性，非缺陷） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:122`；C0 summary registryRows 126 | disposition | A0 / C1 | 保持口径说明：不得把 126 当账本行数或互相替代 |
| **D-05** | D-LEDGER-01 **45** 建议行仅部分并表（账本仅比 127 多 9 行；`PENDING_CCB`） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:123`；`phase1-decisions.json:827-857`（chosen L830；counts L833；status L853） | pending-decision | CCB / A0 / C1 | 逐项 `capabilityId` 清单与落点（已并入 +9 / 未并入余量）；D-LEDGER-01 状态处理有记录 |
| **D-06** | evidence **24/136**、lastUpdated **25/136**、owner 全 `parity-program`（粒度不足；无 `evidenceId`） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:124`；账本逐行复算 | not-evidenced | C1（账本 owner）/ Q1 | 补证据指针与 `evidenceId`；owner 拆分为主槽/包；重生成并 verify |
| **D-07** | `generatedAt` 常量 `2026-11-19`（非真实重生成时间） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:125`；`scripts/parity/lib/capability-ledger.mjs:17` | pending-decision | C1（生成器 owner） | 生成器改为真实时间或明确常量口径并在 verify 校验；不得手改已提交日期 |
| **D-08** | overlay **21 类型 / frozen 0/21**（`shadow-draft`，非账本状态源） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:126`；`feature-manifest-overlay.json` | disposition | CCB / Manifest Owner | 保持说明：overlay 不作账本状态源；freeze 另走 CCB/ADR 门 |
| **D-09** | 账本 `full=0` vs 矩阵 `covered=141/41`（两套状态词不同） | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:127`；`STATUS-DEFINITIONS.md:20-29` | disposition | Q1 / A0 | 保持说明：`covered` 不是能力状态；`full=0` 不变；不得用 `covered` 论证完成度 |
| **D-10** | C0 `scope` excluded **4** vs `evidenceStatus` excluded **1** 口径差：3 个 excluded 行的 `evidenceStatus` 为 doc-implied/doc-explicit | C0 JSON rows；`C0-CAPABILITY-TRACEABILITY-MATRIX.md:131`（add_custom_features：scope excluded / doc-implied）、`:165-166`（flex_pcb_model、finish_flex_pcb_model：scope excluded / doc-explicit）、`:195`（FEATURESCRIPT：scope excluded / excluded）；PAR-001 counts `C0:excluded: 4` | disposition | C1（矩阵生成器 owner）/ A0 | 在矩阵口径/生成器说明中明确 `scope` 与 `evidenceStatus` 为不同轴；如需改字段须经官方生成器重建并更新 PAR-001 基线；不手改矩阵 |
| **D-11** | C002 **7** 行（excluded 3 + out-of-scope 4）Owner 记录 **pending** | `C002-ASSEMBLY-CAPABILITY-MATRIX.md:46-48,81-84`（note 仅引 D14/D2）；`phase1-task-registry.json:5036-5053`（acceptance L5047 要求“Owner 确认记录”；`phase1Status: pending-decision` L5049；notes L5052 TBD）；`phase1-decisions.json:102-132`（D-NOFINE-01 status `PENDING_CCB` L128；L109/L117 仅记 6 个 C-C0 Disposition 仍须逐项批准） | pending-decision | Owner / CCB | 取得逐行书面确认/批准记录并落到 decisions/registry；未取得前保持 pending |
| **D-12** | W0 队列文件缺失：原件不在当前树，脚本/README 仍指向已删路径 | `docs/HISTORY.md:74`（W0 过程稿 8 篇已清理）；`scripts/parity/build-onshape-w0b-checklist.mjs:16-20`（读 `phase1-parity-matrix.json`、写 checklist 路径，均不在树）；`:48-49` 保留 FOCUS 文本；`docs/parity/README.md:23-24`（提及历史文件，但 Q1 在 `docs/parity/` 未找到 `*ONSHAPE-1TO1*` / `*W0B*` 文件）；PAR-004 仅引 FOCUS 文本、AIRR、D-R0-EX-01、registry | disposition | A0 / C1（索引与脚本维护） | 不恢复/不引用已删过程稿为存在工件；PAR-004/PR-02 登记以现行工件替代；如需修复 README/脚本失效引用另立任务走变更 |
| **D-13** | **C-001 未和解**（126/122/153 差集；NR-001..010 处置未完成） | `phase1-task-registry.json:5012-5034`（acceptance L5023；notes L5028）；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:143` | pending-decision | C1（A0 协同） | C-001 验收满足：126/122/153 差集表可复核、NR-001..010 有处置、行 owner/证据目标明确、不写 supported |
| **D-14** | registry **126** 行仍 `unreconciled`（X-010b 行内容冻结前置） | `phase1-task-registry.json:5028`；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:143`；`C0` summary `registryRows:126` | pending-decision | C1 / A0 | C-001 和解完成并留下 reconciled 记录；X-010b 前置解除有书面记录 |
| **D-15** | **PAR-004 F-2-01 `not-collected`**（D-R0-EX-01 `PENDING_EVIDENCE`；PR-02 未满足） | `phase1-task-registry.json:8973-8995`；`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:139-148,714,744`；`AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md:45,62`；`phase1-decisions.json:513-540`；`Q1-PAR-004-F-2-01-BLOCKED-EVIDENCE-2026-12-14.md` | not-collected | Owner + QA | Owner 书面签收 blocked-evidence（范围/不宣称 1:1/aligned/最迟关闭时点/责任人）或完成 F-2-01 live 采集并登记 `OS-LIVE-F-2-01-NN` 记录；PR-02 关闭；当前两项均未满足 |

---

## 6. Owner 确认与整改项（R-01..R-11）

> 全部项为**建议/待确认**；本报告不代签、不写日期、不写人名。`status` 沿用既定状态词：全部 `pending-decision`（R-02 为 `not-collected`）。

| ID | Owner 确认 / 整改项 | 对应差异 | 责任角色 | 关闭判据（可复核） | 状态 |
|---|---|---|---|---|---|
| **R-01** | Owner/CCB 对 C0 **6** 个 Disposition（`PartStudio/add_custom_features`、`PartStudio/flex_pcb_model`、`PartStudio/finish_flex_pcb_model`、`DRAWING`、`FEATURESCRIPT`、`PDM-RELEASE`）与 C002 **7** 行（excluded 3 + out-of-scope 4）的**书面确认** | D-11 | Owner / CCB | 逐项书面确认/批准记录可追溯；更新 decisions/registry 状态；未取得前保持 pending | pending-decision |
| **R-02** | Owner + QA 对 **PAR-004 blocked-evidence 的书面签收**，或完成 F-2-01 **live 采集**并登记 | D-15 | Owner + QA | 书面签收写明范围/不宣称 1:1/aligned/最迟关闭时点/责任人，或 live 记录 `OS-LIVE-F-2-01-NN` 按 schema 登记；PR-02 关闭 | not-collected |
| **R-03** | C1/Q1 矩阵-账本 **crosswalk**（136/147；assembly 是否入账） | D-01、D-02、D-06 | C1 / Q1（assembly 入账另需 CCB/A0/C1 决策） | 给出映射表或明确“不映射”；assembly 入账决策有记录；不手改账本 | pending-decision |
| **R-04** | CCB/A0 对 **D-LEDGER-01 45 建议行**落点对账 | D-03、D-05 | CCB / A0 / C1 | 逐项 `capabilityId` 清单与落点（已并入 +9 / 未并入余量）；D-LEDGER-01 `PENDING_CCB` 处理结果有记录 | pending-decision |
| **R-05** | C1 对 **126/122/153 C-001 和解**与 registry `unreconciled` 解除 | D-13、D-14 | C1（A0 协同） | 差集表可复核 + NR-001..010 处置 + 行 owner/证据目标明确 + reconciled 记录；不写 supported | pending-decision |
| **R-06** | 生成器/verify **强制 evidenceId**（覆盖账本与 overrides 变更；规则见 PAR-005 §2.1/§5.4） | D-06 | C1（生成器/verify owner） | schema/生成器/verify 变更与回归；每次状态变更可追溯 `evidenceId`/runner/批准角色；否则不得声称规则已强制 | pending-decision |
| **R-07** | `generatedAt` 常量**真实化** | D-07 | C1（生成器 owner） | `GENERATED_AT`（`scripts/parity/lib/capability-ledger.mjs:17`）改为真实构建时间或在 verify 明示常量口径；不得手改已提交账本日期 | pending-decision |
| **R-08** | 账本 **owner 粒度**拆分（136 行均 `parity-program` → 主槽/包） | D-06 | C1 / A0 | 账本 owner 按主槽/包重生成并 verify；与 PAR-001 登记口径一致；不写人名 | pending-decision |
| **R-09** | 旧快照 **127→136** 更正注记 | D-03、D-04 | A0 | 在 `phase1-decisions.json` gateSnapshot 或后续 decision 注明“127 为 2026-11-19 旧快照，当前 136”；不改写历史决策正文 | pending-decision |
| **R-10** | **AIRR 11 卷逐项批准**（CCB/ARB 受理/签署；Owner 文档/方向批准不替代） | D-01、D-06（关联 120 项 AIRR 口径） | CCB / ARB（Owner 文档批准已存在） | 11 卷/120 项逐项 AIRR 正式批准与 CCB/ARB 记录；当前 Draft/Proposed、已执行证据 0（`AIRR-VOLUME-INDEX-2026-12-12.md:5-21,133-141`） | pending-decision |
| **R-11** | C0 `scope` vs `evidenceStatus` 口径差说明（不手改矩阵） | D-10 | C1（矩阵生成器 owner） | 在矩阵口径/生成器说明中明确两轴区别；若改字段走官方生成器重建并更新 PAR-001 基线 | pending-decision |

---

## 7. Gate / Release 不宣称（引用 gateSnapshot）

引用 `docs/superpowers/specs/phase1-decisions.json:6-26` `gateSnapshot`（逐字）：

- **G0** `NO-GO`；**G1** `formal 0/15`；**G2** `未冻结`；**G3** `未开始`；**Stage1** `未启动`；
- **capabilityLedger** `127 行 / full=0`（**旧快照**；当前账本 136 行、`full=0`，见 §2 与 D-03）；
- **release** `无`；**W0** `reviewed=5 / accepted=0`；
- **defaultWritePath** `v2-target（当前代码 v1，S3 合入后切换）`；**newCapabilities** `default off`；**S0** `CONDITIONAL（仅有限子集）`；**S1-S4** `NO-GO`；
- **SolverCore** `不存在`；**玄机几何内核** `未立项/M0`；**Legal** `未闭合`；**PERF** `全 TBD-BM`；**PAR** `未执行`；**P-17** `B`；**P-18** `A`。

当前账本 `full=0`（§2）；`docs/parity/STATUS-DEFINITIONS.md:20-29` 的 `full` 判定 ①–⑦ 无一行满足（无 E2/E3 证据）。本报告**不是 release 记录、不是发布证据、不是 Gate/Stage 变更**；不宣称任何 release/full/supported。另引 `AIRR-VOLUME-INDEX-2026-12-12.md:23-27` 的 Gate 快照一致口径（G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、full=0、无 release；shared 1.92 视为未冻结）。

---

## 8. 不宣称清单

- 不宣称全量 parity 已达成、已 release、任何能力 `full`/`supported`；`full=0` 不变。
- 不宣称任何 C0/C002 行已验证/已实现/已有证据；`covered`、`gap 0`、`catalog-only`、`approx` 不是证据或完成度。
- 不宣称产品切片 E2/E3 文档（S4B/S4F/S5 等）是 parity 行证据或计入 §3 覆盖率。
- 不宣称 Owner/CCB/ARB/Legal/QA 已签字、已确认或已批准本报告的差异/整改项；不代签、不写人名/日期。
- 不宣称 `pending`/`not-evidenced`/`not-collected` 差异已关闭；D-01..D-15 全部未关闭。
- 不宣称 `evidenceId` 规则已机器强制、账本 `generatedAt` 已真实化、old snapshot 已更正或 AIRR 11 卷已逐项批准。
- 不宣称审计穷尽全部文本（范围/方法/局限见 §1、§4；仅 2026-12-14 只读快照）。
- 未运行测试/构建/StandaloneDb/真栈/生成器/live 采集；未修改源矩阵、账本、overrides、overlay、schema、PAR-001 登记 JSON 或生成器；未运行 git；未修改能力账本或 Gate。
- 本报告不是证据记录、不是签收、不是接口冻结、不是发布；真实证据须按 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` 由独立 runner/QA 另行产生并签收。

---

## 9. 关联任务与验收对照（PAR-006）

验收原文（`phase1-task-registry.json:9032`）：`报告含 147+48 计数与证据覆盖；无 unsupported 声明；差异可追溯；Owner 确认/整改项；不宣称 release/full`。证据等级 `E0`（L9033）；notes“未执行”（L9037）。

| 验收点 | 本文对应 | 结论 |
|---|---|---|
| 报告含 147+48 计数 | §2（147+48=195；含 registry/non-registry、scope、AIRR 120/27、6+7、账本 136、overrides/overlay） | 已提供并逐项复算一致 |
| 证据覆盖 | §3（0/195；需证据目标 182 + disposition-only 13；E2/E3 parity 0；OS-LIVE 0；产品切片不计入说明） | 覆盖率 0/195（0.0%）；182/13 均无 evidenceId；产品切片 E2/E3 不计入 |
| 无 unsupported 声明 | §4（方法/结果/局限；9 文件扫描；C0/C002 `supported` 0 次；账本/overrides 命中均为 `unsupported*` 子串；PAR-001 为否定文字） | 所扫描文件中未发现 `supported`/`full` 状态值或肯定断言；不宣称穷尽 |
| 差异可追溯 | §5（D-01..D-15；逐条事实/证据文件:行/状态/责任角色/关闭判据；D-01..D-09 引 PAR-005 §4） | 15 条差异均已列并附文件:行；全部未关闭 |
| Owner 确认/整改项 | §6（R-01..R-11；角色+判据；无日期/人名） | 已列角色与关闭判据；全部 pending/待确认（未代签） |
| 不宣称 release/full | §7、§8（引 gateSnapshot；明确不宣称 release/full） | 满足：full=0、无 release、Gate 快照引用；非发布/非签收 |
| 证据等级 E0 / notes 未执行 | 头部（E0；未执行测试/构建/真栈/live/生成器） | 满足：仅只读审计与复算 |
