# Q1 证据登记规则（证据 schema / append-only / 公共私有边界，proposed，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；证据登记规则草案（proposed）；非批准/非生效/未被 CI 校验；不是证据执行**
> 关联 taskId：**Q-006**（`docs/superpowers/specs/phase1-task-registry.json:7029-7050`；`phase1Status:"disposition"`；`gate:"S0-limited"`；`evidenceLevel:"E0/E1"`；验收逐字：「证据规则；evidence schema/append-only；公开仓只写类别/相对路径」；notes：「S0 允许模板；证据台账未建立；公共/私有边界规则；不是证据执行。」）
> 证据等级：E0（治理/规则 + JSON 骨架）
> 配套文件：[`q1-evidence-record.schema.json`](./q1-evidence-record.schema.json)（记录级 JSON Schema draft，`status:"proposed"`）、[`q1-evidence-ledger.json`](./q1-evidence-ledger.json)（append-only 空台账骨架，`entries:[]`）
> 关联：[`Q1-TEST-STRATEGY-2026-12-14.md`](./Q1-TEST-STRATEGY-2026-12-14.md)（Q-001）、[`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`](./EVIDENCE-RECORD-TEMPLATE-2026-12-12.md)、[`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md`](./Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md)

本文件登记 Q1 证据的**规则提案**：ID 口径、记录 schema、append-only 与哈希链规范化、公共/私有边界、
更正/supersedes、保留策略与校验器待办。全部为 **proposed**：未被批准/采纳/生效，未被任何脚本或 CI
校验；`q1-evidence-ledger.json` 为空骨架（`entries:[]`），**未登记任何证据或 evidenceId**。

---

## 1. 依据与范围

### 1.1 依据（只读，2026-12-14 树内）

| 文件 | 作用 | 引用要点 |
|---|---|---|
| `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` | E0–E3 记录模板（Proposed） | L3–7、L18–26、L29–35、L41–74、L78–92、L200–207、L225–238 |
| `docs/parity/onshape-evidence-record.schema.json` | Onshape live 记录 schema（私有通道） | L4、L7、L22、L28–36、L90–94 |
| `docs/parity/A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md` | PAR-005 能力账本变更控制（A0 工程侧交付） | L40–52、L50–52、L91–99 |
| `docs/parity/a0-par-005-ledger-change-log.json` | PAR-005 空变更台账 | 全文（`entries:[]`） |
| `docs/evidence/A0-SEC-004-SECRET-SCAN-2026-12-14.md` | 公开仓只读扫描/脱敏范例 | L24–30（不打印真实密钥值） |
| `scripts/parity/verify-onshape-evidence.mjs` | Onshape 证据校验脚本 | L5–8（不验证证据是否实际采集） |
| `docs/architecture/A0-SLOT-HANDOVER-INDEX-2026-12-14.md` | A0 交接索引 | L149（evidenceId 未机器强制） |
| `docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md` | E0–E4 定义 | L84–91 |
| `docs/superpowers/specs/phase1-task-registry.json` | 任务字典 | Q-006 `:7029-7050` |

### 1.2 范围

- **本文覆盖**：三套现有 ID 口径及边界；记录字段/必填（对齐模板 L41–74）；append-only 与
  `recordHash`/`prevRecordHash` 规范化规则（模板 L200–203 明确「由 Q1 登记」——本文为**提案**）；
  公共/私有边界；更正/`supersedes`；保留策略；校验器/CI 强制（待实现）。
- **不覆盖/不做**：不改 `scripts/`、`.github/`、模板、RUNBOOK、PAR-005 文件、生成物；不签发
  evidenceId；不登记任何证据；不声称规则已批准/生效/被 CI 校验。

### 1.3 基线事实（只读，2026-12-14）

| 事实 | 值 | 来源 |
|---|---|---|
| 模板状态 | Proposed 模板；E4 不在模板范围 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:3-7` |
| 模板 ID 规则 | 建议 `E<level>-<YYYY-MM-DD>-<NNNN>`；同一天按登记顺序递增；一旦登记不得复用/改写 | 同上 `:45`、`:200-201` |
| 哈希链要求 | 每条记录附 `recordHash`（记录规范化 JSON 的 SHA-256）与 `prevRecordHash`，形成 append-only 链；**哈希算法/规范化规则由 Q1 登记** | 同上 `:202-203`（此前未定义） |
| 证据登记簿/台账 | `registry` Q-006 notes「证据台账未建立」；`docs/evidence/` 无通用 E0–E3 schema 或台账（本文新增空骨架，非「已建立」） | `phase1-task-registry.json:7045`；`docs/evidence/` 目录清单 |
| 现有 Onshape schema | 仅 Onshape live 记录（私有通道）：`^OS-LIVE-[A-Za-z0-9-]+-[0-9]{2}$`；`additionalProperties:false`；`privateArtifactRef` path-free | `onshape-evidence-record.schema.json:4,7,22,90-94` |
| PAR-005 evidenceId | `EV-<capabilityId>-<NN>`；账本 136 行均无 evidenceId，overrides 25 条无 evidenceId/批准人；`verify-capability-ledger.mjs` 不检查 evidenceId；尚未机器强制 | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:40-52`、`:93` |
| evidenceId 在脚本/CI | `grep evidenceId scripts/ .github/` 仅命中 `scripts/parity/build-onshape-w0-queue.mjs:120`（OS-LIVE 私有队列文案）；无校验脚本/CI 门 | 只读检索（2026-12-14）；`A0-SLOT-HANDOVER-INDEX-2026-12-14.md:149` |
| Onshape 校验边界 | 只查公开矩阵内部一致与无私有路径/凭据；**「does NOT validate that evidence was actually captured」** | `scripts/parity/verify-onshape-evidence.mjs:5-8` |
| PUB/PRIV 边界 | 模板 §8 表；禁止「私有源码路径/native 构建证据」「密钥/租户/用户/客户数据」 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-238` |
| 脱敏范例 | 命中只记录 `文件:行 + 模式类型 + 判定`；密钥值以占位符替换，不回显 | `A0-SEC-004-SECRET-SCAN-2026-12-14.md:29-30`、`:79-81` |

---

## 2. 三套现有 ID 口径及边界

当前树内并存三套 evidence ID 口径，互不替代、不得混用/互改；本文件只登记边界，不改写任何既有口径。

| 口径 | 格式 | 适用域 | 定义/维护 | 当前状态 | 来源 |
|---|---|---|---|---|---|
| **Q1 通用证据记录（本文件）** | `E<level>-<YYYY-MM-DD>-<NNNN>`（`level` ∈ E0–E4） | E0–E3 通用证据记录（模板）；本 schema 扩展枚举含 E4（仅标注 E4 定义来源，不把 E4 写进模板） | 模板建议；Q-006 登记 | **proposed**；未签发任何 ID；台账 `entries:[]` | 模板 `:45`、`:200`；`q1-evidence-record.schema.json` |
| **PAR-005 能力账本变更证据** | `EV-<capabilityId>-<NN>` | `capability-ledger.json` 的 `row.id` 状态变更/override 证据 | PAR-005（A0 工程侧规则）；台账 `a0-par-005-ledger-change-log.json` | 规则已登记但**未机器强制**；账本/overrides 0 evidenceId | `A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:40-52`、`:93` |
| **Onshape live 证据** | `OS-LIVE-[A-Za-z0-9-]+-[0-9]{2}`（`^OS-LIVE-...-[0-9]{2}$`） | Onshape live 采集记录（私有通道），公开脱敏矩阵视图 | `docs/parity/onshape-evidence-record.schema.json` | 仅校验矩阵一致性与私有路径模式；**不验证实际采集** | `onshape-evidence-record.schema.json:22`；`verify-onshape-evidence.mjs:5-8` |

**边界规则（提案）**：

1. **不混用前缀**：Q1 通用记录只使用 `E0|E1|E2|E3|E4-YYYY-MM-DD-NNNN`；不分配/不改写 `EV-` 或 `OS-LIVE-` 前缀。
   PAR-005 的 `EV-<capabilityId>-<NN>` 与 Onshape `OS-LIVE-...` 仍由其各自 owner/规则维护。
2. **交叉引用**：能力账本升级条目（`a0-par-005-ledger-change-log.json` 的 `artifact`/`refs`）或 Onshape
   记录需要引用通用证据时，可在既有字段内写通用 `evidenceId`（只读引用），但不改变对端口径格式；
   对端 schema/校验是否接受该引用属其各自变更，不在本次修改范围（见 §8 待办）。
3. **全局唯一**：通用 `evidenceId` 一旦登记不得复用/改写；更正用新 ID + `supersedes`（模板 L201）。
4. **一个记录一个证据单元**：一个 task/场景/命令/结果一个 `evidenceId`；不得一条记录覆盖多个不相关断言（模板 L16–17）。
5. **未签发声明**：当前**不存在**任何已签发的通用 `evidenceId`；本文出现的 `E<level>-...` 均为格式示例/模式，
   不是已登记证据。

---

## 3. 记录字段与必填（对齐模板 L41–74）

模板必填字段表位于 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:41-74`（「所有级别」），条件/扩展字段见
`:78-92`。本文不重写模板，只登记 schema 字段映射（`q1-evidence-record.schema.json` 为 draft 2020-12，
`additionalProperties:false`）。

### 3.1 本 schema 根级 `required`（公共脱敏记录最小形状，proposed）

`evidenceId`、`level`、`taskId`、`claim`、`repo`、`package`、`commitSha`、`worktreeDirty`、
`interfaceVersion`、`environment`、`commands`、`testIds`、`redTestIds`、`artifacts`、`result`、
`timestamp`、`runner`、`signer`、`publicPrivate`、`publicSummary`、`recordedAt`、`recordedByRole`、
`recordHash`、`prevRecordHash`、`limitations`、`reproduce`。

### 3.2 字段映射表（模板 L41–74 + 本 schema 公共字段）

| 字段 | 模板必填/条件（行号） | schema 属性 | 本 schema 要求 | 说明 |
|---|---|---|---|---|
| `evidenceId` | 是（L45） | string，pattern `^E[0-4]-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{4}$` | required | 全局唯一；见 §2 |
| `level` | 是（L46） | enum `E0`/`E1`/`E2`/`E3`/`E4` | required | E0–E3 模板 L18–23；E4 见 AIRR-CATALOG-CROSS L88（模板不含 E4） |
| `taskId` | 是（L47） | string | required | 任务 ID（不写人名） |
| `capabilityId` | 条件（L48） | string | optional | 无对应账本行写 `not-yet-in-ledger` |
| `claim` | 是（L49） | string（1–500） | required | 一句可证伪断言 |
| `repo` / `package` | 是（L50） | string ×2 | required | 公共仓相对名；私有仓只写角色名 |
| `commitSha` | 是（L51） | `^[0-9a-f]{40}$` | required | 完整 40 位 commit |
| `worktreeDirty` / `dirtyEntries` | 是（L52） | boolean / string[] | `worktreeDirty` required；`dirtyEntries` optional | dirty 时附 `dirtyEntries`；dirty 不得作为 supported 证据 |
| `bundleHash` / `bundleSource` | E1/E2/E3 是（L53） | string / object | 条件（if level∈E1–E3） | `docs/contracts/contract-bundle.json` SHA-256 + source commit/dirty/RPC 版本 |
| `freezeHashes` | E1/E2/E3 是（L54） | object（3 键） | 条件 | contract/modeling/rpcValidator freeze SHA-256 |
| `interfaceVersion` | 是（L55） | string | required | 不适用写 `n/a` |
| `nativeAddonDigest` | 条件（L56） | string | optional | native 必填；非 native 写 `not-applicable` |
| `environment` | 是（L57） | object（os/arch/runtime/browser/imageDigests/notes） | required | 含镜像 digest（如适用） |
| `composeProject` / `ports` / `volumes` / `seed` | E2/E3 是（L58–60） | string / string[] ×3 | 条件（if level∈E2/E3） | 隔离 project（不得是主栈）、端口、独立卷、固定 seed |
| `workers` / `retries` / `fullyParallel` | E2/E3 是（L61） + L130–132 | const `1` / `0` / `false` | 条件（if level∈E2/E3） | 证据中记录；Playwright 同要求 |
| `artifactMode` | 条件（L62） | object（enabled/artifactCommit/artifactDigest/provenance） | optional | editor/backend/native/web 变更时填写 |
| `commands` | 是（L63） | string[]（minItems 1） | required | 实际执行命令逐字 |
| `testIds` | 是（L64） | string[]（minItems 1） | required | spec/测试用例 ID |
| `redTestIds` | 是（L65） | string[]（minItems 1） | required | 失败/跳过/阻塞 ID；无则显式 `["none"]`；**不得留空** |
| `logs` / `screenshots` / `trace` | 是（L66） | string[]（相对路径模式） | optional（拟收紧项，见下） | 公共仓只写类别/相对路径/受控区 ID |
| `result` | 是（L67） | enum `PASS`/`FAIL`/`BLOCKED`/`RED`/`NOT-RUN` | required | 模板 L67 定义 `PASS`/`FAIL`/`BLOCKED`；`RED` 用于红测试登记（模板 L29–30）；`NOT-RUN` 表示未执行（不得当 PASS）；不得写“基本通过” |
| `timestamp` | 是（L68） | object（start/end date-time） | required | ISO 8601，含时区 |
| `recordedAt` | 本 schema 公共字段 | string date-time | required | 登记时间（ISO 8601，含时区） |
| `recordedByRole` | 本 schema 公共字段 | string（`^[A-Za-z0-9._-]+$`） | required | 记录者**角色**（如 `q1`/`independent-runner`）；不写人名 |
| `runner` / `signer` | 是（L69） | string（角色，不写人名） | required | 独立 runner 与 QA 签收角色；未签写 `not-signed`（不得伪造签字） |
| `isolation` / `networkPolicy` | E2/E3 是（L70–71） | string ×2 | 条件（if level∈E2/E3） | 隔离栈说明；不得用 mock 冒充 |
| `publicPrivate` / `redaction` | 是（L72） | enum `public-redacted`/`private-controlled`；string | `publicPrivate` required；`redaction` optional | 脱敏说明；未脱敏不得入公共仓 |
| `dataFixture` / `schemaVersion` / `defaultFlags` / `expected` / `actual` / `kernelHandshake` / `uiArtifacts` / `signature` | 条件/扩展（L82–92） | schema 中保留同名属性 | optional | 按模板条件使用 |
| `limitations` | 是（L73） | string（1–2000） | required | 本证据不能证明什么；已知红/阻塞/未覆盖 |
| `reproduce` | 是（L74） | string | required | 复现步骤/seed/时间窗 |
| `publicSummary` | 本 schema 公共字段 | string（1–2000） | required | 公共脱敏摘要；不含私有路径/密钥/native 证据/客户数据 |
| `artifacts` | 本 schema 公共字段（brief 要求） | 对象数组：`category` enum + `path` 相对路径 | required（minItems 1） | 公共仓只写**类别 + 相对路径**；禁止绝对路径/盘符/`..`（模式校验） |
| `privateRef` | 模板术语 `privateEvidenceRef`（L33、L83） | 对象：`category` enum + `pointer` 不透明 ID | optional | 类别级/pointer；不含私有路径/SHA/URL/token/账号 |
| `recordHash` | 模板 L202（哈希算法/规范化由 Q1 登记） | string `^sha256:[0-9a-f]{64}$` | required | 见 §4 |
| `prevRecordHash` | 模板 L202 | `null` 或 `sha256:<64 hex>` | required | 首条为 `null`；后续为上一条 `recordHash`；见 §4 |
| `supersedes` | 模板 L82、L201 | string（evidenceId 模式） | optional | 更正/取代的旧 `evidenceId`；旧记录保留 |
| `notes` | 本 schema 公共字段 | string（maxLength 1000） | optional | 备注 |

> **拟收紧项（proposed，非已生效）**：模板 L66 将 `logs`/`screenshots`/`trace` 列对所有级别必填；
> 本 schema 当前把它们保留为可选数组，公共路径/类别统一由必填的 `artifacts` 承载（每项含 `category` + 相对路径）。
> 是否在采纳时恢复为根级必填，待评审确认；不改变模板原文。
> 另：`runner`/`signer` 采用**角色化**（不写人名），与公共仓规则一致；模板 L69 的「角色+姓名/ID」
> 在本 schema 收紧为角色字符串（不写人名）。
>
> **E4 边界**：模板 `:7` 明确「E4（工业/发布）不在本模板范围」；本 schema 的 `level` 枚举含 E4 仅为
> 与 `AIRR-CATALOG-CROSS-2026-12-12.md:84-88` 的 E0–E4 定义（及 PAR-005 `entrySchema.evidenceLevel`
> 的 `E0|E1|E2|E3|E4` 枚举，`a0-par-005-ledger-change-log.json`）对齐，**不把 E4 写入模板**；
> E4 字段/门（发布产物/DR/HA/规模）另见 Q-005 计划与发布清单。

---

## 4. append-only 与 recordHash/prevRecordHash 规范化规则（proposed）

模板 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:200-203` 逐字：

> - 建议格式：`E0|E1|E2|E3-YYYY-MM-DD-NNNN`；同一天按登记顺序递增。
> - `evidenceId` 一旦登记不得复用/改写；更正用新 ID + `supersedes`。
> - 每条记录附 `recordHash`（记录规范化 JSON 的 SHA-256）与 `prevRecordHash`，
>   形成 append-only 链；哈希算法/规范化规则由 Q1 登记。
> - `result=FAIL/BLOCKED` 必须附红测试 ID、错误码/日志与阻塞原因；不得隐藏。

模板 `:34-35` 逐字：

> 7. **append-only**：已登记记录不覆盖；更正以新 `evidenceId` + `supersedes`
>    追加。

### 4.1 台账结构（`q1-evidence-ledger.json`）

- 根字段：`schemaVersion`（`q1-evidence-ledger/1`）、`createdAt`（`2026-12-14`）、`status`（`proposed`）、
  `entrySchema`（`$ref` 指向 `q1-evidence-record.schema.json` + 摘要）、`entries`（数组，当前 `[]`）、`notes`。
- **append-only**：只允许在 `entries` 末尾追加；禁止删除、改写或重排既有条目；禁止复用 `evidenceId`。
- 台账条目即一条符合 `q1-evidence-record.schema.json` 的公共脱敏记录；受控字段放私有证据区
  （模板 `:205`：「证据目录/登记簿的公共视图只放脱敏字段；受控字段放私有证据区」）。

### 4.2 规范化 JSON 与哈希链（提案；此前未定义）

1. **哈希输入**：取记录对象，**剔除** `recordHash` 与 `prevRecordHash` 两个字段后得到 `hashInput`。
2. **规范化 JSON（canonical JSON）**：
   - UTF-8 编码；不得有 BOM；
   - 对象键按 UTF-16 码元升序排序（等价于 JavaScript 默认 `Array.prototype.sort()` 的字符串序）；
     嵌套对象递归处理；
   - 无多余空白：分隔符为 `,` 与 `:`（即 `JSON.stringify` 风格，无空格/换行）；
   - 数组保持原顺序（不排序）；字符串按 JSON 转义（不额外转义非 ASCII；不输出 `NaN`/`Infinity`）；
   - 数值仅允许 JSON 有限数；整数/小数按 JSON 序列化规则输出（本 schema 无数值型断言字段，此条为通用规则）。
3. **算法**：`recordHash = "sha256:" + lowerHex(SHA-256(UTF8(canonicalJSON(hashInput))))`（64 位小写 hex）。
4. **链**：
   - 第一条记录的 `prevRecordHash` 为 `null`；
   - 第 N 条记录的 `prevRecordHash` = 第 N−1 条记录的 `recordHash`；
   - 链顺序 = `entries` 数组顺序；任何中间条目缺失/改写都会使后续链校验失败（fail-closed）。
5. **更正**：不修改旧记录；以**新 `evidenceId`** 追加新记录并写 `supersedes: <旧 evidenceId>`；
   旧记录保留原 `recordHash` 不变（模板 L201；RUNBOOK L215–218）。
6. **状态**：以上算法/规范化均为 **proposed**；尚未被任何校验器实现/强制；若采纳前的实现与此处
   不一致，须先更新本文并评审，不得各自定义第二套规范化。

---

## 5. 公共/私有边界

### 5.1 边界表（逐字引模板 L225–238）

模板 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-238` 逐字：

> ## 8. 公共/私有边界
>
> | 内容 | 公共仓 `docs/evidence/` | 私有受控区 |
> |---|---|---|
> | commit/hash/bundle/版本 | 可（脱敏） | 可 |
> | 命令/测试 ID/结果 | 可（脱敏） | 可 |
> | 日志/trace/截图 | 仅脱敏类别/相对路径/受控区 ID | 原始文件 |
> | 私有源码路径/native 构建证据 | **禁止** | 可 |
> | 密钥/租户/用户/客户数据 | **禁止** | 仅受控最小化 |
> | ACIS/native 逐符号/许可细节 | 按公开边界；默认不写 | 可 |
>
> > 公共仓记录不得出现私有仓绝对路径、私有源码、native 构建证据、密钥或
> > 客户数据；需要引用时写 `privateEvidenceRef`。

模板 `:31-33`（逐字）：

> 6. **公共/私有边界**：公共仓记录只写类别级/脱敏事实；私有源码路径、
>    native 构建证据、密钥、客户数据不得写入公共仓。需要时写
>    `privateEvidenceRef`（受控区 ID），不写路径。

### 5.2 公共仓书写规则（提案）

| 内容 | 公共仓允许写法（`docs/evidence/`） | 禁止写法 |
|---|---|---|
| 证据文件路径 | `artifacts[].path` 仅相对路径 + `category`（log/screenshot/trace/report/manifest/fixture/other）；模式禁止盘符（`C:`）、前导 `/`、`..` | 宿主绝对路径、盘符路径、私有仓路径、URL |
| 日志/trace/截图 | 类别 + 相对路径 + 脱敏摘要 | 原始日志内容含 token/cookie/账号/客户数据 |
| 受控区引用 | `privateRef.category` + `privateRef.pointer`（`^[A-Za-z0-9._-]+$` 不透明 ID） | 路径/URL/完整 SHA/token/账号 |
| 密钥/租户/用户/客户数据 | 仅类别级说明（如「已脱敏」） | 任何真实值；扫描命中只记 `文件:行 + 模式类型 + 判定`（参照 `A0-SEC-004-SECRET-SCAN-2026-12-14.md:29-30`） |
| 私有源码/native 构建证据 | 类别级/角色名（如「私有 backend（配对）」） | 私有源码、私有绝对路径、native 构建证据/逐符号/许可细节 |
| 命令 | 逐字命令（不含密钥参数；密钥以占位符） | 带真实 token/密码的命令行 |
| 脱敏 | `redaction` 字段说明脱敏方法 | 「已脱敏」但不说明方法/未脱敏即入公共仓 |

- 模板 `:36-37`（逐字）：「**模板非证据**：空白模板、占位符、示例不算证据；只有实际执行并签收的记录才可能成为证据。」
- `privateRef` 不透明 ID 设计参照 Onshape schema `privateArtifactRef`（`onshape-evidence-record.schema.json:90-94`：
  「Opaque private-channel reference; never a URL, absolute path, token, or account.」）。
- 若公共摘要无法在不泄露私有路径/密钥的前提下写清，则写 `publicSummary` 为类别级事实，原文放受控区并用 `privateRef` 引用。

---

## 6. 更正 / supersedes

1. **只追加**：既有记录/台账条目不得覆盖或删除（模板 L34–35、L201）。
2. **更正方式**：新 `evidenceId` + `supersedes`（指向旧 `evidenceId`）；新记录保留旧记录原样。
3. **失败重跑**：修复后以新 `evidenceId` 重跑（RUNBOOK L215）；`result=FAIL/BLOCKED` 旧记录必须保留并附红测试 ID/原因（模板 L204）。
4. **台账**：新条目 append 到 `entries` 末尾；不得改 `recordHash`/`prevRecordHash` 链上的旧值。
5. **撤回**：本草案不提供删除/撤回语义；如将来需要「撤回/作废」，只能以新记录（新 `evidenceId` + `supersedes` + `result`/`limitations` 说明）追加，具体状态词待采纳时定义（当前不新造状态词）。

---

## 7. 保留策略（proposed）

| 项 | 规则 | 状态 |
|---|---|---|
| 公共仓记录 + 台账 | 永久保留、append-only；不删除；不手改；更正仅以新记录追加 | proposed（模板 L34–35、L201 已要求 append-only） |
| 私有受控区原始文件（日志/trace/截图/原始报告） | 由受控区保留；公共仓只保留类别/相对路径/`privateRef` ID；保留期限与销毁规则由受控区 owner 决定 | **未定/未记录**（不在本仓公开文档内定义期限） |
| 红测试/失败证据 | 不得删除失败日志；不得覆盖旧记录（RUNBOOK L216–218） | 已由 RUNBOOK 要求 |
| 脱敏 | 入公共仓前完成脱敏；未脱敏不得入公共仓（模板 L91–92、L225–237） | 已由模板要求 |
| 保留期限/审计归档 | **TBD**（本次不伪造具体期限） | 未定 |

---

## 8. 校验器 / CI 强制：待实现（不改 `scripts/`、`.github/`）

**现状事实**：
- 无脚本/CI 检查证据记录 schema、台账或通用 `evidenceId`（`grep evidenceId scripts/ .github/` 仅命
  `scripts/parity/build-onshape-w0-queue.mjs:120` 的私有队列文案）。
- `ci.yml` 触发 paths 不含 `docs/evidence/**`（`.github/workflows/ci.yml:25-49`、`:52-76`）；
  公开 CI 无 evidence 校验 job（`ci.yml:12-13`、`:83-449`）。
- `verify-capability-ledger.mjs` 覆盖「重生成一致/重复 ID/非法状态/full 必须 evidence 等」，**不覆盖**
  「evidenceId、E2/E3 独立性、升级批准…」（`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:93`）。
- PAR-005 规则明确「尚未机器强制，是待实现门」（同上 `:50-52`）。
- `scripts/parity/verify-onshape-evidence.mjs:5-8` 明确不验证证据是否实际采集。

**待实现提案（仅提案；不在 Q1 写边界内）**：

| 提案 | 内容 | 负责角色（待确认） | 状态 |
|---|---|---|---|
| V1 Schema 校验 | 读取 `q1-evidence-ledger.json`，逐条用 `q1-evidence-record.schema.json` 校验（fail-closed） | C1/Q1 评审，CI 写者接线 | **待实现** |
| V2 链校验 | 按 §4.2 重算每条 `recordHash` 与 `prevRecordHash` 链；检测重复/复用 `evidenceId`、`supersedes` 指向存在、链断裂 | 同上 | **待实现** |
| V3 公共边界检查 | 对 `artifacts[].path`、`privateRef.pointer`、`publicSummary` 等做绝对路径/盘符/`..`/密钥模式检查 | 同上 | **待实现** |
| V4 append-only 差异检查 | CI 对比基线：已有条目不得被删除/改写（允许末尾追加） | 同上 | **待实现** |
| V5 CI 接线 | 在 CI 增加只读校验 job（含 `docs/evidence/**` 触发 paths）；不执行 `--update` | CI 写者/Release owner | **待接线**（未在 Q1 写边界） |

> 以上均为**提案**；当前没有任何校验器/CI 门存在或生效；本文件不声称规则已被强制。

---

## 9. 未执行清单（如实）

1. 未签发任何 `evidenceId`；`docs/evidence/q1-evidence-ledger.json` 的 `entries` 为空；未登记任何证据。
2. 未运行任何校验器/脚本/CI；未执行任何测试/真栈/E2/E3。
3. 未修改 `scripts/`、`.github/`、模板、RUNBOOK、PAR-005 文件、生成物；未运行 git；未 commit/push。
4. 保留期限/私有受控区规则未定义（TBD）；跨口径（PAR-005/Onshape）引用接受性未实现。

---

## 10. 不宣称清单

- 不宣称本规则/schema/台账已批准、已采纳、已生效、已冻结或被 CI/脚本校验。
- 不宣称证据台账「已建立」为强制台账：本文件仅提供空骨架（`entries:[]`）与规则提案。
- 不宣称已登记任何 evidenceId/证据/结果；不宣称任何能力 `supported`/`full`。
- 不宣称 `EV-`/`OS-LIVE-` 口径被修改或已接入通用 schema；不宣称 PAR-005/Onshape 校验覆盖发生变化。
- 不宣称任何 `full`/`supported` 或 Gate/Stage/Release 变化；不包含私有源码、私有路径、密钥、native 构建证据或客户数据。

---

## 11. 关联任务与验收对照（Q-006）

> registry `phase1-task-registry.json:7029-7050`：title「证据登记/公共私有边界」；`dependencies:"Q-001"`；
> `acceptance:"证据规则；evidence schema/append-only；公开仓只写类别/相对路径"`；`evidenceLevel:"E0/E1"`；
> `phase1Status:"disposition"`；`gate:"S0-limited"`；notes「S0 允许模板；证据台账未建立；公共/私有边界规则；不是证据执行。」

| 验收点（registry 原文） | 本文对应章节 | 结论 |
|---|---|---|
| 「证据规则」 | §2（三套 ID 口径与边界）、§3（字段/必填）、§4（append-only/哈希链）、§5–§7（边界/更正/保留） | **已登记提案（proposed）**；未批准/未生效 |
| 「evidence schema/append-only」 | `q1-evidence-record.schema.json`（draft 2020-12、`additionalProperties:false`、`status:"proposed"`）；`q1-evidence-ledger.json`（`entries:[]`）；§4 | 骨架已建；**未机器强制、未登记任何条目** |
| 「公开仓只写类别/相对路径」 | §5（逐字引模板 L225–238；`artifacts` 类别+相对路径；`privateRef` 类别+不透明 pointer；禁止绝对路径/盘符/`..`） | 规则已登记；schema 用模式约束；校验器待实现 |
| notes「S0 允许模板；证据台账未建立；公共/私有边界规则；不是证据执行。」 | 头部状态；§8（待实现）；§9；§10 | 满足（空骨架+规则；未宣称台账已建立/证据执行） |
