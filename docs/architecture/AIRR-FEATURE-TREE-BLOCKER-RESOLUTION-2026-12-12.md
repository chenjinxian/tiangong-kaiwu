# AIRR 特征树纵向切片 — Blocking 处理记录（2026-12-12）

> **状态：Resolution（文档级）/ Draft。**
>
> - 本文件只记录 `docs/superpowers/specs/2026-12-11-airr-feature-tree-review.md`
>   的 3 个 blocking 与 4 个 High 的逐项处理结果；**不是批准、不是 CCB/ARB
>   签收、不是接口冻结、不是开工授权、不是证据验收**。
> - **正式 CCB/ARB 签收仍待；本文件不伪造签字、不改变 Gate/Stage/Release、
>   不改变能力账本、不宣称任何能力已实现或已支持。**
> - 未运行测试/构建/真栈/发布；未 commit/push；未修改产品代码。
>
> 修订对象：`docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`
> （2026-12-12 修订版）
>
> 评审依据：`docs/superpowers/specs/2026-12-11-airr-feature-tree-review.md`
> （2026-12-12；结论 conditional；blocking=3；High=4）
>
> 相关基线：`2026-12-11-vertical-slice-1-plan.md`（VS1）、
> `LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`、
> `INTERFACE-FREEZE-MATRIX.md`、`CONTRACT-CHANGE-BOARD.md`、
> `2026-12-11-p12-q-evidence-plan.md`、`C0-CAPABILITY-TRACEABILITY-MATRIX.md`、
> `CAPABILITY-LEDGER.md`

---

## 1. Owner 指令（2026-12-12）

1. 按评审建议解决 3 个 blocking；允许修订 AIRR；**正式 CCB/ARB 签收仍待，
   不得伪造**。
2. B-01：把“1.92 已冻结”改为“1.92 工作树/Proposed；G2 未冻结、
   bundle `source.dirty=true`；**CCB-20261211-003 状态以冻结矩阵为准**”；
   不得以“已冻结”为免 ADR 依据；如需 ADR/CCB，列为批准前置。
3. B-02：与 VS1 对齐——首切片只做 rollback/suppress/rename/delete
   （或明确选择其中一个子集）；AIRR 若要 reorder，必须同步修订 VS1 并登记
   差异；不得两处不一致。与 C-024/C-026/C-027/B-015/B-017 明确映射。
4. B-03：A5/A8 不得断言 canonical `historyPosition`/`rowsHash`/`revision`；
   改为 v1 `orderKey`/`id` 可观测验收 + typed rows shadow/test-only；
   delete in-use fail-closed 若 v1 无公开契约，标
   `OWNER/ARB DECISION REQUIRED`，不得伪装关闭。
5. High：delete HITL 矛盾、能力账本 crosswalk、E0–E3/独立签收、
   Owner/live 证据逐条处理或标前置。
6. 修“已冻结/已批准/supported”表述；Gate 保持 G0 NO-GO / G1 0/15 /
   full=0 / 无 release。

---

## 2. 修改文件

| 文件 | 动作 | 说明 |
|---|---|---|
| `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md` | **修订** | 按本记录关闭 blocking、处理 High、修冻结/批准措辞；仍为 Draft/Proposed |
| `docs/architecture/AIRR-FEATURE-TREE-BLOCKER-RESOLUTION-2026-12-12.md` | **新增** | 本处理记录 |

未修改：VS1、P-04、C-003、P-15、LATEST、冻结矩阵、CCB 板、能力账本、
任何产品代码/测试/配置。

---

## 3. 逐 Blocking 处理表

> **关闭口径**：本表“文档级关闭”指 AIRR 已按评审要求改写并消除自相矛盾；
> **不等于** CCB/ARB/Owner 正式签收，也不等于开工授权。

| ID | 评审发现 | 修订动作 | AIRR 落点 | 关闭状态 | 剩余正式前置 |
|---|---|---|---|---|---|
| **B-01** | “已冻结的 1.92 读面”与 G2 未冻结、bundle dirty 矛盾；CCB-20261211-003 状态在 board 与冻结矩阵/P-04/P-15 之间不一致；AIRR 又以“已冻结”支撑免 ADR | 1）删除“已冻结”表述，改为“1.92.0 **工作树/Proposed**；G2 未冻结；bundle `source.dirty=true`；CCB-20261211-003 **以 `INTERFACE-FREEZE-MATRIX.md` 当前登记为准（Proposed/未签）**”；2）记录 board 记为 Approved（X-37）与矩阵不一致，待 CCB 对账；3）免 ADR 理由改为“零新增 RPC/DTO/schema/迁移/渲染管线”，不以冻结为依据；4）如需 ADR/CCB 的触发条件写入 §9.2 P-09 与 §10.1 | 头部状态块、§0.3、关联 ADR 条、§9.1、§9.2、§10.1、§11 | **文档级关闭** | CCB 对账（board vs 冻结矩阵/P-04/P-15）仍开放；CCB/ARB 正式签收仍待 |
| **B-02** | AIRR 首切片为 reorder/suppress/delete，与 VS1 S3 的 rollback/suppress/rename/delete 冲突；AI/HITL 与 typed-read 诊断范围未对齐；未映射 C-024/C-026/C-027/B-015/B-017 | 1）按 Owner 指令与 VS1 S3 对齐，**明确选择子集 {suppress, rename, delete} + v1 读取**；2）**移除 reorder**（VS1 S3 明确不在切片、G4 再做），因此无需修订 VS1；3）**rollback 不认领**：仍属 VS1 S3 阶段目标，但本 AIRR 不验收，前置 S2-04/D-R6 + 产品 UX + ADR，差异显式登记；4）**AI 移出切片**（VS1 §2.4）；5）typed read 降为 shadow/test-only；6）新增 §1.7 任务映射，明确 C-026 子集、shared 零改动 | §0.1、§1.5、§1.7、§3、§5.3.0、§5.3.1、§5.9、§10.2 | **文档级关闭** | Owner/CCB 对子集范围正式确认仍开放；完整 C-026 契约闭合另行流程 |
| **B-03** | A5/A8 断言 v1 不可观测的 canonical `historyPosition`/`rowsHash`/`revision`；typed 断言依赖 default-off 投影；delete in-use fail-closed 无 v1 公开契约；A2/A3 wire 形态未写清 | 1）A5–A8 改为 **v1 可观测验收**（`FeatureTreeEntry.id`/`orderKey`/`status`/`suppressed`/`name`、save/reopen/冷重建、undo、失败零写）；2）canonical 量只在 typed read 显式 on + canonical base 存在时作 **A4/A8b shadow/test-only** 断言；3）A2/A3 写为 **success-only + typed RPC error + 稳定 code/reason**；4）delete in-use 标 **`OWNER/ARB DECISION REQUIRED`**，首切片只做 E2 行为取证、不宣称 fail-closed；5）明确 typed read 不计入 `FT-READ` 产品验收、不升级账本 | §1.2（A2–A8b）、§5.2.1、§5.2.3、§5.3.2（delete）、§5.7、§5.8、§7.4、§9.2 P-04、§10.1 Q9/Q18 | **文档级关闭** | delete in-use 的 Owner/ARB 决策仍开放；typed shadow 的实际 E2 证据仍开放 |

**Blocking 计数**：**3 项文档级关闭 / 0 项正式签收**。正式 CCB/ARB/Owner
签收仍待，不得把“文档级关闭”写成“已批准”。

---

## 4. High 处理表

| ID | 评审发现 | 修订动作 | AIRR 落点 | 状态 |
|---|---|---|---|---|
| **H-01** | delete HITL 自相矛盾（§5.9 写“必须 HITL”，Q9 又写待裁决；VS1 明确首切片 delete 是用户操作 + undo） | 合并为一条统一规则，覆盖人类/Agent/批量：可撤销 v1 suppress/rename/delete **不强制预览确认**，以 undo + 事务/审计为安全边界；不可逆/批量/迁移按 P0-10 HITL；若 Owner/ARB 要求强制 delete 确认，属行为变更 → ADR/CCB，列为批准前置；本 AIRR 不预设、不伪称已强制 | §5.6、§5.9、§9.2 P-05、§10.1 Q9/Q18、§11 | **文档级关闭**；若要求强制确认，ADR/CCB 前置开放 |
| **H-02** | 能力账本无 FT-READ/FT-EDIT 行，无 crosswalk；可能把 C-C0 `covered` 误读为能力完成 | §7.4 新增 crosswalk：`FT-READ`/`FT-EDIT` 标 **`not-yet-in-ledger`**；状态保持 `planned`（最多 `gated`）；必须有 E2/E3 + `evidenceId` 才可升级；C-C0 `covered` 不是实现/验收证据；账本扩展与 CI 校验列为开放（P-06） | §1.4、§7.4、§9.2 P-06 | **文档级关闭**；ledger 扩展/CI 校验仍开放 |
| **H-03** | 证据未用 E0–E3 标签，缺 evidenceId/commit/bundleHash/compose/runner/QA 等；undo 未要求真栈 wire；新增 UI 未要求 E3 | §7 按 P-12 重写：E0–E4 定义与最低要求、证据记录 schema（evidenceId/commitSha/bundleHash/composeProject/ports/volumes/seed/logs/screenshots/trace/runner/signer 等）、E2/E3 独立 runner + QA 签收、实现 Owner 不自证、suppress/rename/delete undo 真栈 wire、artifact-mode 条件、known-red 显式；reorder 已不在切片，故 reorder UI E3 变为不适用 | §7.1–§7.5、§9.2 P-07/P-08 | **文档级关闭**；实际执行与签收仍开放 |
| **H-04** | Owner=TBD；20 个开放问题未区分批准前置/后续；reorder live 交互证据未采 | §9.2 新增独立“批准前置”表（P-01..P-10），区分“文档级已修订/正式确认开放”；Owner 仍保持未指派（不伪造）；§10 拆为“批准前置”与“后续”；reorder 已不在切片，不再要求 reorder live 证据；rollback 等后续项移入 §10.2 | §1.4、§9.2、§10.1、§10.2 | **前置已登记**；Owner 指派/签字仍开放 |

### 4.1 Medium（顺带修正）

| ID | 修订 |
|---|---|
| **M-01** | §2/§12.2 已把 V2 读面归属改为 `history-sketch-owner-v192.ts`（`HistorySketchTreeReadResultV192`/`history-tree-read/2`/`map-history-sketch-owner/1`），并加入只读锚点；`history-tree-read.ts` 标注为 V1 读面 |
| **M-02** | §1.3 结论 1 的 registry 命中示例改为实际命中：`PartStudio/loft`（boundary “Reorder”）、`PartStudio/frame_trim`（“Ordered groups”）、`PartStudio/intersection_curve`（`group1`）；结论“registry 无树 interfaceId”不变 |
| **M-03** | reorder 已移出切片，§5.2.3/§5.3.1 明确不再定义 v1 `reorderFeature.to` 映射；若后续 reorder，另行切片并先采 live 证据 |
| **L-01** | 免 ADR 理由改为“零新增契约”，不以“已冻结”为依据（见 B-01） |
| **L-02** | A2/A3 明确 success-only + typed RPC error（见 B-03） |

---

## 5. 仍开放项

> 以下均为**正式流程/证据/决策**，不得因本记录“文档级关闭”而视为已解决。

| # | 仍开放项 | 责任 | 说明 |
|---|---|---|---|
| 1 | **Owner 指派/签字**；CCB/ARB 评审记录 | Owner | AIRR 头部仍为未指派；本文件不代签 |
| 2 | **CCB-20261211-003 跨文档状态对账** | CCB | 冻结矩阵登记 Proposed/未签，board 登记 Approved（X-37）；本 AIRR 按 Owner 指令以冻结矩阵为准，但差异未消解 |
| 3 | **delete in-use fail-closed 决策** | **OWNER/ARB DECISION REQUIRED** | v1 `deleteFeature` 无公开 in-use 守卫；首切片只取证，不宣称 fail-closed；如要求 fail-closed → ADR/CCB |
| 4 | **delete 强制 HITL 决策** | Owner/ARB | 若要求改变现有“直接删除 + undo”行为 → ADR/CCB 行为变更；本 AIRR 不预设 |
| 5 | **首切片子集范围正式确认** | Owner/CCB | 本 AIRR 认领 VS1 S3 子集 {suppress,rename,delete}+read；rollback 不认领、reorder 不做；需正式确认 |
| 6 | **能力账本扩展/CI 校验** | owner/QA | FT-READ/FT-EDIT 目前 `not-yet-in-ledger`；新增行或 crosswalk 列与 CI 一致性校验未实现 |
| 7 | **E2/E3 实际执行与独立签收** | Q1/独立 runner/QA | 证据计划已写，未执行；undo 真栈 wire 未证明；typed shadow E2 未跑 |
| 8 | **若后续新增 UI（reorder/rollback bar 等）的 live 证据** | 后续 Owner | 不在本切片；实现前必须先采集 live 证据并另行 AIRR/ADR |
| 9 | **P-09 契约边界正式复核 / P-10 Gate/Release 复核** | CCB/ARB/Owner | 当前零新增契约、Gate 不变；正式复核仍待 |
| 10 | **完整 C-026 契约闭合** | C1/CCB | 本 AIRR 只认领 C-026 子集且 shared 零改动；完整树编辑契约（含后续 reorder/rollback/等）另行 |
| 11 | **AI/Agent 入口** | 后续 | 首切片不含 AI；后续另立 AIRR/ADR/HITL |

**Gate 快照（不变）**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 `full=0`；
v1 仍是产品默认写路径。

---

## 6. 明确不宣称

- 本文件**不是** AIRR/ADR/CCB/ARB 批准、不是接口冻结、不是开工授权、
  不是证据验收、不是产品启用。
- 不宣称 3 个 blocking 已获**正式**关闭：仅为**文档级修订**；
  Owner/CCB/ARB 签收仍待。
- **不宣称 1.92 已冻结**；不宣称 CCB-20261211-003 已签（冻结矩阵登记为
  Proposed/未签；board 差异待对账）；不宣称 G2 冻结或 bundle clean。
- 不宣称 `FT-READ`/`FT-EDIT`、特征树读取、suppress/rename/delete 已实现、
  已支持、已验收、已发布或已产品启用；不宣称能力账本有任何变化
  （仍 `full=0`，FT 行为 `not-yet-in-ledger`）。
- **不宣称 delete 已 fail-closed**；不宣称 reorder/rollback/AI 在本切片内。
- 不宣称任何测试计数、真栈结果、性能数据、构建结果、截图或发布产物；
  本次修订未运行测试/构建/真栈/发布命令。
- 不宣称 G0/G1/G2/G3/Stage 1/Release 有任何变化；Gate 仍为
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 5/0；full=0；v1 默认**。
- 未修改任何产品代码/测试/配置/冻结记录；未 commit/push/publish。

---

*AIRR 特征树纵向切片 blocking 处理记录；2026-12-12；文档级 Resolution；
3 个 blocking 与 4 个 High 已按评审建议修订/标注前置；正式 Owner/CCB/ARB
签收、delete in-use/HITL 决策、账本扩展与 E2/E3 执行仍开放；不改变 Gate/
Release/能力账本；不宣称已批准或已实现。*
