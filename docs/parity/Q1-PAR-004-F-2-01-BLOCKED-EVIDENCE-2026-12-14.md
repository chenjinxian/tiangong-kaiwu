# Q1 PAR-004 — F-2-01 Extrude blocked-evidence 登记（not-collected）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据）
> 状态：**Q1 工程侧交付（E0）；blocked-evidence 草案；未获 Owner 书面签收；非 live 证据；非证据/非批准/非发布**
> 关联 taskId：PAR-004（`docs/superpowers/specs/phase1-task-registry.json:8973-8995`，`phase1Status:"listed-blocked"`）
> 证据等级：Live 参考证据（非产品 E2）；本次交付为 E0 工程侧草案（0 条 live 证据）
> 登记 JSON：[`q1-par-004-f-2-01-blocked-evidence-2026-12-14.json`](./q1-par-004-f-2-01-blocked-evidence-2026-12-14.json)

## 1. 状态与结论

| 项 | 当前事实 | 来源 |
|---|---|---|
| F-2-01 Extrude live 采集 | **`not-collected`**（未采集） | `phase1-task-registry.json:8989`；`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:135-148` |
| AIRR 批准前置 **PR-02** | **`not-collected`；未满足** | `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:714`；`AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md:62` |
| D-R0-EX-01 | **`PENDING_EVIDENCE`**；选 B：Owner 书面签收 blocked-evidence（写明范围、不宣称 1:1/aligned、最迟关闭时点、责任人；在 PR-02/W0-B 登记） | `phase1-decisions.json:513-540` |
| Owner 对 blocked-evidence 的书面签收 | **pending（尚未取得；本文件不构成签收）** | `phase1-decisions.json:524-529`；`AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md:45,62` |
| QA/Q1 登记与复核 | 本文件 + 登记 JSON（E0 草案） | 本批交付 |
| `OS-LIVE-F-2-01-*` 证据记录 | **0 条**（当前树无此记录文件） | 全仓只读检索；`onshape-evidence-record.schema.json:20-23` |
| C0 矩阵行 `PartStudio/extrude` | scope `covered`（规划覆盖）；evidenceStatus **`live-required`**；无 `evidenceId` | `C0-CAPABILITY-TRACEABILITY-MATRIX.md:99`；C0 JSON row |
| 能力账本 | `feature.extrude` / `ui.extrude` 均 `partial`，`evidence: []` | `capability-ledger.json`；`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:17-34` |
| 本登记状态 | **Q1 工程侧登记（E0；blocked-evidence 草案；未获 Owner 书面签收；非 live 证据）** | 本文件头部与 JSON `status` |

**结论**：当前唯一可登记的结论是 **PR-02 未满足、F-2-01 仍 `not-collected`**。本文件只提供一份**待 Owner 书面签收的 blocked-evidence 草案**；它不构成签收、不构成 live 证据、不关闭 PR-02。Owner 2026-12-12 的文档批准不关闭 PR-02（`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:144-147`）。

## 2. blocked-evidence 草案（待 Owner 书面签收）

> 以下为**草案字段**，用于 Owner 书面签收时逐项确认；当前全部未签。角色而非人名；期限不写具体日期。

| 字段 | 草案内容 | 说明/来源 |
|---|---|---|
| **范围（scope）** | F-2-01 Extrude live 采集范围：创建类型 / 结果操作 / 六端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll）/ 第二方向 / 薄壁 / 拔模 / merge scope / target body / 预览 / 失败 / 树 / body | 按 `scripts/parity/build-onshape-w0b-checklist.mjs:48-49` 的 F-2-01 FOCUS 文本（W0 队列原件不在当前树，见 `docs/HISTORY.md:74`） |
| **期限（deadline）** | 未定（待 Owner 确认；不写具体日期） | 与 AIRR §1.3 “最迟关闭时点”要素对应；`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:142-143` 要求签收时明确 |
| **责任人角色（responsibleRoles）** | Owner（书面签收）；QA/Q1（登记与复核，不代替 Owner 签字）；live 访问合规角色（Legal/受控负责人，当前未取得书面结论） | 只写角色，不写人名；对应 `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:142-143`、`phase1-decisions.json:516` |
| **不宣称（claimsNotMade）** | 不宣称 1:1；不宣称 aligned；不宣称 supported/full；blocked-evidence 签收本身不是 live 证据；不宣称 F-2-01 live 已采集/已 reviewed/已 accepted | `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:142-143`；`phase1-decisions.json:521,528` |
| **blockedReason 候选** | `permission`、`other`（按 schema enum：permission / rate-limit / session / mobile-only / doc-missing / other） | `onshape-evidence-record.schema.json:118-121,162-169`；registry notes 记 live 访问/合规限制（`phase1-task-registry.json:8989`）；**最终由 Owner 书面结论确定** |
| **登记落点（registrationTargets）** | ① `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` §12.1 PR-02；② 本 Q1 登记（本文件 + JSON）；③ W0 队列：原件不在当前树（`docs/HISTORY.md:74`），**不引用已删除路径作为存在工件** | 对应 `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:143`、`phase1-decisions.json:516` |
| **公开仓指针规则（publicPointerRule）** | 公开仓只写 pointer/类别级；原始截图/DOM/几何 oracle 留私有证据区；不写私有路径/账号/密钥 | `docs/parity/README.md:3`；`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:31-33` |
| **未来 live evidenceId 模式** | `OS-LIVE-F-2-01-NN`（未来采集才可登记，当前无） | schema 正则 `^OS-LIVE-[A-Za-z0-9-]+-[0-9]{2}$`（`onshape-evidence-record.schema.json:20-23`）；`rowId` 正则可表 `F-2-01`（L24-27） |

**范围类别（逐项）**：创建类型；结果操作；六端条件（Blind / UpToNext / UpToFace / UpToPart / UpToVertex / ThroughAll）；第二方向；薄壁；拔模；merge scope；target body；预览/失败/树/body。来源：`scripts/parity/build-onshape-w0b-checklist.mjs:48-49`（F-2-01 FOCUS 文本；不是批准、不是证据）。

## 3. 依赖与环境限制

- **依赖**（registry L8983）：PAR-001、W0-B 队列、AIRR-Extrude PR-02、Legal/live 访问。
- **当前限制**：live 访问/合规限制（`phase1-task-registry.json:8989`）；F-2-01 `not-collected`；未取得 Legal/合规角色书面结论；W0-B 过程稿不在当前树（`docs/HISTORY.md:74`），本次只能引用 FOCUS 文本、AIRR、D-R0-EX-01 与 registry。
- **未执行**：未执行任何 live 采集/live 访问；未开启任何浏览器/会话；未写私有证据区；未填 `capturedAt`/`privateArtifactRef`；未创建 `OS-LIVE-F-2-01-*` 记录；未运行测试/构建/真栈；未运行 git。此限制与 registry notes（`not-collected`；live 访问/合规限制）一致。
- **Gate 约束**：`phase1-decisions.json:6-26` 快照——G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；能力账本 `full=0`。

## 4. 与 PR-02 / D-R0-EX-01 / AIRR §1.3 / §8.4 的衔接

| 工件 | 位置 | 与本登记的衔接 |
|---|---|---|
| AIRR §1.3 live 证据单一裁决 | `AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md:139-148` | F-2-01 live 采集是 AIRR 批准前置之一；批准前二者必居其一：①完成 live 采集并登记；②Owner 书面签收 `blocked-evidence`（明确范围、不得宣称 1:1/aligned、最迟关闭时点与责任人，并在 §12.1 PR-02 登记）。当前两项均未满足。本登记只把②的要素列为草案，**未获签收**。 |
| AIRR §8.4 发布门（未来） | 同上 `:491-500` | 发布门只引用 §1.3 单一裁决，不再另设第二套 live 口径；本登记不满足该门、不改变发布门。 |
| AIRR §12.1 PR-02 | 同上 `:714` | 当前状态 **`not-collected`；未满足**；最迟关闭时点 AIRR 批准前；建议裁决方 Owner + QA。 |
| AIRR §9 / §11 / §12.2 OD-14 | 同上 `:509-510,680-681,744` | §9 live 证据未采集；§11 不宣称 live 已采集或 blocked-evidence 已签收；OD-14 为 live 门（PR-02）。 |
| BLOCKER-RESOLUTION BLK-02 / PR-02 | `AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md:45,62,98,110-111` | 单一裁决已在文档层写入；仍开放项 PR-02 `not-collected`、未满足；未采集；不宣称签收。 |
| D-R0-EX-01 | `phase1-decisions.json:513-540` | 状态 `PENDING_EVIDENCE`；选 B（Owner 书面签收 blocked-evidence）；impact：0 条 live 证据、签收本身不是 live 证据、PAR-004 仍 not-collected、feature.extrude/ui.extrude 仍 partial、无 1:1/aligned 宣称；pendingGates 含 Owner+QA 书面签收 pending、W0 队列/PAR-004 登记 pending。 |
| schema | `onshape-evidence-record.schema.json` | status enum 含 `blocked-evidence`，但 schema 缺专用字段且 required 仍含采集元数据（见 §5）；本登记不是 schema 记录。 |

## 5. schema 缺口（schemaGap）

> 本任务**未修改** `docs/parity/onshape-evidence-record.schema.json`；以下只登记缺口，供 schema owner/CCB 后续决定。

| # | 缺口 | 事实（文件:行） |
|---:|---|---|
| 1 | 无 blocked-evidence 专用字段（无范围/期限/责任人/不宣称 aligned 专用字段；可承载说明的自由文本仅有 `summary`/`notes`） | schema 可承载说明的自由文本仅有 `summary`（L95-99）与 `notes`（L126-129）；无 scope/deadline/responsibleRole/claimsNotMade 字段；`additionalProperties:false`（L7）不允许附加自定义字段 |
| 2 | `status:"blocked-evidence"` 仍受 required 采集元数据约束 | required 含 `evidenceId/rowId/status/types/capturedAt/capturedBy/environment/privateArtifactRef/summary`（L8-18）；blocked-evidence 只追加 `blockedReason`（L162-169），不豁免 `capturedAt`/`privateArtifactRef`；对 `not-collected` 的 blocked-evidence 若按现 schema 提交将需要填写不存在的采集元数据，存在造假风险 |
| 3 | 标识正则与 enum | `evidenceId` `^OS-LIVE-[A-Za-z0-9-]+-[0-9]{2}$`（L20-23）；`rowId` 可表 `F-2-01`（L24-27）；`status` enum 含 `blocked-evidence`（L28-37）；`blockedReason` enum permission/rate-limit/session/mobile-only/doc-missing/other（L118-121）；blocked-evidence 强制 blockedReason（L162-169） |

**建议（不执行）**：由 schema owner/CCB 决定是否新增 blocked-evidence 专用可选字段并澄清 required；本任务不提交任何 schema 记录、不伪造 `capturedAt`/`privateArtifactRef`。

## 6. 未来升级路径（append-only）

- **路径 A — Owner 书面签收 blocked-evidence**：Owner/QA 在 PR-02（`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` §12.1）登记签收，写明范围、不宣称 1:1/aligned、最迟关闭时点、责任人；如按 `onshape-evidence-record.schema.json` 提交记录，需先解决 §5 的 schemaGap。新记录 append-only，不改写本草案；本草案与 MD 保留作为历史。
- **路径 B — 实际 live 采集**：完成 F-2-01 采集后登记 `OS-LIVE-F-2-01-NN` 记录（schema 正则 L20-23）及日期；原始截图/DOM/几何 oracle 留私有证据区，公开仓只写 pointer/类别级；由独立 QA/复核流程签收。新记录 append-only，`supersedes` 本草案（若 schema 采纳），不覆盖历史。
- **共同约束**：两条路径均不得伪造 `capturedAt`/`privateArtifactRef`；不得宣称 1:1/aligned/supported/full；不得据本登记关闭 PR-01/PR-03..PR-08、AIRR 批准前置或 Gate；live 证据未采集前不引用其数值/期望。
- **当前**：两条路径均未发生——F-2-01 `not-collected`；`OS-LIVE-F-2-01-*` 记录 0 条；Owner 书面签收 pending（D-R0-EX-01 `PENDING_EVIDENCE`）。

## 7. 不宣称清单

- 不宣称 Owner 已书面签收 blocked-evidence；不宣称 Legal 已批准或 live 合规结论已取得。
- 不宣称 F-2-01 live 已采集/已 reviewed/已 accepted；不宣称存在 `OS-LIVE-F-2-01-*` 证据记录。
- 不宣称 1:1 / aligned / supported / full；不把 blocked-evidence 签收当作 live 证据。
- 不宣称 PR-02 已关闭、AIRR-EXTRUDE 已可批准/已实现、Extrude 参数族 supported/full/1:1；`feature.extrude`/`ui.extrude` 仍 `partial`，账本 `full=0`。
- 不宣称 W0 队列文件存在（`docs/HISTORY.md:74` 已清理）；不恢复/引用已删除过程稿作为存在工件。
- 不宣称 Gate/Stage/Release 变化：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release（`phase1-decisions.json:6-26`）。
- 本文件不是 Owner 签收、不是证据记录、不是接口冻结、不是发布；未运行 live 采集/测试/构建/真栈；未运行 git。

## 8. 关联任务与验收对照（PAR-004）

验收原文（`phase1-task-registry.json:8984`）：`` `OS-LIVE-F-2-01-*` 证据或书面 blocked-evidence（范围/期限/责任人/不宣称 aligned）；不伪造；公开仓只写 pointer ``

| 验收点 | 本文对应 | 结论 |
|---|---|---|
| `OS-LIVE-F-2-01-*` 证据 **或** 书面 blocked-evidence | §1、§2、§4、§6 | 二者均未完成：live 证据 0 条；blocked-evidence 为 Q1 草案、Owner 书面签收 pending；PR-02 `not-collected`、未满足 |
| 范围 | §2 scope；JSON `blockedEvidenceDraft.scope` | 草案已列（按 F-2-01 FOCUS 文本 12 类）；待 Owner 签收确认 |
| 期限 | §2 deadline | 未定（待 Owner 确认）；未写具体日期 |
| 责任人 | §2 responsibleRoles | 角色已列（Owner / QA-Q1 / live 访问合规角色）；未写人名 |
| 不宣称 aligned | §2 claimsNotMade；§7 | 明确不宣称 1:1 / aligned / supported / full |
| 不伪造 | §1、§5、§6、§7 | 未填 `capturedAt`/`privateArtifactRef`；未创建 `OS-LIVE-*` 记录；未代签 Owner/Legal |
| 公开仓只写 pointer | §2 publicPointerRule；§6 | 规则已写；本次未写任何私有路径/原始证据 |
| 证据等级 | 头部（Live 参考证据（非产品 E2）；本次 E0 草案） | 与 registry L8985 口径一致；本交付为 E0 登记，不是 live 证据 |
