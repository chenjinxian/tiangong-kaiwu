# A0-CONTRACT-VERSION-TRAIN-REGISTER-2026-12-14 — shared 契约版本列车/冻结/配对登记（X-001）

> **状态：A0 工程侧交付（E0/E1）；非冻结 / 非发布 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（X-C1）；关联 taskId：**X-001**；证据等级：E0/E1（治理工件）。
> 本文件不是 CCB/ARB 会签、不是接口/schema 冻结、不是发布记录、不是证据签收，
> 也不改变任何既有结论。所有状态词只引用既有 registry/CCB/矩阵/发布记录的原文事实。
> 快照时点：**2026-12-14 于分支 `docs/m14-a0-slot-governance` 只读读取主树**。
> 本轮未运行构建/生成器/`--update`/任何 checker（X-010 的 registry 默认结构门除外，见该文），
> 未执行 git 操作，未修改 `contract-freeze.json` / `contract-bundle.json` / 任何冻结记录。

## 1. 目的与边界

- **目的**：为 X-001 建立第一份成文的“版本列车/冻结状态/配对状态”登记，使 1.85→1.95 的
  CCB 签字事实、G2 冻结状态与发布状态**分列**、可逐条回查。
- **边界（A0 工程侧）**：
  1. 本文只做登记与对账提示，不代替 CCB/ARB/Owner/Release Owner/QA 签字；
  2. 本文不冻结任何接口/schema，不宣称任何版本处于冻结或发布状态；
  3. 本文不改写 CCB 既有条目（更正须按 `CONTRACT-CHANGE-BOARD.md` §11 追加
     `Decision update`，属后续批，不在本文内做）；
  4. 本文不改 hash、不重生成 bundle、不更新冻结矩阵既有行；
  5. Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权。
- **任务出处**：`docs/superpowers/specs/phase1-task-registry.json` X-001
  （`:6669-6691`，`phase1Status: listed-blocked`，gate `G1/G2`，evidenceLevel E0/E1）；
  派工卡 `docs/dispatch/2026-12-14/SLOT-A0.md` §3 第 2 项（`:37`）。

## 2. 版本列车定义（首次成文登记；治理提议）

**定义（A0 提议，本文首次成文）**：一个**版本列车**指**同一 `interfaceVersion` bump 下的一批
additive/source 契约变更**，其成员在同一 `shared → backend → web` 批次中构建/配对，合并时
保持该 `interfaceVersion` 单一、不二次 bump。

**与既有文档的关系**：当前树内没有“版本列车”的权威定义；只有零散用法——
`CONTRACT-CHANGE-BOARD.md` 对 1.90 使用“1.90.0 SK-C13 additive 版本列车”“同 1.90.0 列车”
（表行 `:247-250`（“同 1.90.0 列车”见 `:248-250`）；正文标题 `:319`），冻结矩阵使用“上一未发布列车 1.90.0”（`INTERFACE-FREEZE-MATRIX.md:35`），
`RELEASE-CHECKLIST.md:298` 把“契约 bundle / 版本列车”并列检查，发布记录写
“版本列车口径仍待 Owner 决策”（`docs/RELEASE-backend-20261214-r1a.md:63-64`）。
因此本节定义是**治理提议**，用于 X-001 登记，不追溯改写任何既有结论，也不改变 CCB 流程。

**列车 ≠ 发布**：

- 列车是**契约变更批次**；发布是 Release Owner 的独立动作，需要 manifest/SBOM/签名/
  独立 QA/回滚对等发布证据（`docs/RELEASE-CHECKLIST.md` §0.1，`:19-36`）。
- 列车内每个版本的 `contract-freeze.json` 导出面 hash 固定是**机械冻结面**，不等于
  **G2 契约冻结基线**（见 §4 双状态字段口径）。
- 同一列车可以“已签但未发布/未启用”（1.91–1.94 的事实）；1.95 已签并发布非生产 Pre-release（未工业发布/未产品启用）；也可以“未签”（1.90）。

## 3. 版本列车表（1.85 → 1.95 + 1.96/1.97 提案）

> 列口径：`freezeStatus` 指 **G2 契约冻结基线**（非 `contract-freeze.json` 的导出面 hash
> 固定）。全表 Gate 基线为：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无工业 release、能力账本 full=0**
> （`INTERFACE-FREEZE-MATRIX.md:602,637,668,701,739`；`phase1-task-registry.json:7`）。

| 版本 | 内容摘要 | CCB 条目 / 签字事实（逐字引用） | freezeStatus | 发布状态 | 回滚目标 / 配对 |
|---|---|---|---|---|---|
| **1.85.0** | 上一公开预览 `backend-20261129b`；W7.1 native 修复；`LubanFeatureRpcInterface.interfaceVersion=1.85.0` | 本板 §9 无 1.85 条目（`CONTRACT-CHANGE-BOARD.md:245-259` 未见 1.85 行） | NotFrozen（非 G2 冻结基线） | `backend-20261129b` 本地体验预览；**非工业发布**；未提供 SBOM/镜像签名/attestation/release-manifest（`docs/RELEASE-backend-20261129b.md:3-5,83-88`） | **本登记时点的回滚目标**：1.95 候选的回滚目标即 `backend-20261129b`（`docs/RELEASE-backend-20261214-r1a.md:8,96-97`） |
| **1.88.0** | R1 additive optional v2 字段（不改方法签名、不新增 `resolveQuerySpec`）；ADR-MAP-16 DRAFT；shared-only 契约 | §9 无 1.88 条目；矩阵记“ADR-MAP-16 DRAFT；backend/web 未接线、未发布”（`INTERFACE-FREEZE-MATRIX.md:3,31`） | NotFrozen | 未发布 / 未启用 | 无配对发布；1.87 backend 不能服务 1.88 web（`INTERFACE-FREEZE-MATRIX.md:126-139`） |
| **1.89.0** | sketch v2 RPC contract slice（`getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`）+ Q-7 `resolveQuerySpec` 同列车；default-off | §9 无 1.89 条目；矩阵记 shared-only/default-off、未接 backend/web/真栈、未发布（`INTERFACE-FREEZE-MATRIX.md:3`）；CCB-20261209-001 记录的是 `1.89.0→1.90.0` bump（`:247`） | NotFrozen | 未发布 / 未启用 | 无配对发布 |
| **1.90.0** | 未发布列车：SK-C13 additive（`vertexAttachments`/`mergeVertices`/conic 写读）+ C4 migration RPC + C3 只读 output RPC + C3 revolve/regionRefs/hole positionRefs additive | **CCB-20261209-001…004 均为 `Proposed / owner-directed implementation`；CCB/ARB 未签字；未 commit/push/release、未产品启用**（`CONTRACT-CHANGE-BOARD.md:247-250`）；矩阵同判“CCB 未签字、未 commit/push、未发布、未启用”（`INTERFACE-FREEZE-MATRIX.md:3,34-35`） | NotFrozen | 未发布 / 未启用；`check-contract-bundle --mode release` 因 `source.dirty` 拒绝（同矩阵 1.90 段） | 无配对发布；无回滚对 |
| **1.91.0** | additive 只读 `getHistoryTree(iModelKey, partStudioId?)`；`getFeatureTree` 逐字不变；default off；私有 backend default-off 外壳、web default-off hook | **CCB-20261211-001：`Approved（CCB/ARB signed by chenjinxian 2026-12-11；solo-project exception EXCEPTIONS X-35；未 Shipped/未发布/未启用）`**（`CONTRACT-CHANGE-BOARD.md:251,697-782`） | NotFrozen（矩阵 Gate 行 G2 未冻结；批准不等于冻结，`INTERFACE-FREEZE-MATRIX.md:602`） | 未发布 / 未启用 / 未 Shipped | 无配对发布；1.90 backend 不能服务 1.91 web；1.91 backend 可服务 1.90 web（矩阵 §3 风险 8 延伸，`:137-139`） |
| **1.92.0** | sketch owner/ports/input additive；`getHistoryTree` 返回类型扩宽为 `HistoryTreeReadResultV1 \| HistorySketchTreeReadResultV192`；default off | **CCB-20261211-003：`Approved（CCB/ARB signed by chenjinxian 2026-12-11；X-37；working-tree default-off；未 commit/未发布/未启用/未迁移）`**（`CONTRACT-CHANGE-BOARD.md:253,839-932`） | **NotFrozen（D-192=C 双状态；`D-192-01` 仍 `PENDING_CCB`）**（`phase1-decisions.json:859-887`） | 未发布 / 未启用 / 未迁移 / 未回填；bundle `source.dirty=true`（release 拒绝）（`INTERFACE-FREEZE-MATRIX.md:617-639`） | **1.92 回滚对不存在**（`docs/RELEASE-backend-20261214-r1a.md:96-97,118`；S5 runbook §3：`MISSING`，`S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:63`）；不得以 1.92 作为回滚基线 |
| **1.93.0** | `outputState` additive（`SketchEditSuccessV2`/`CreateSketchV2SuccessV1` optional 三分支联合）；不新增 RPC 方法 | **CCB-20261213-001：`Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）`；工作树仅 shared；未 push/release；未产品启用**（`CONTRACT-CHANGE-BOARD.md:257,1084-1151`） | NotFrozen（G2 未冻结；`INTERFACE-FREEZE-MATRIX.md:668-670`） | 未发布 / 未启用（记录口径：矩阵条目记“工作树未 commit/push”，§9 行记“未 push/release”，见 §6 待对账项） | 无配对发布；1.92 backend 不能服务 1.93 web；1.93 backend 可服务 1.92 web（`INTERFACE-FREEZE-MATRIX.md:665-667`） |
| **1.94.0** | `updateEntity.entityClass` additive；`reference`/`annotation`/未知值 fail-closed；不新增 op/RPC 方法 | **CCB-20261213-002：`Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）`；shared/web E1/私有配对 backend default-off 已实现/已提交；未 push/release；未产品启用**（`CONTRACT-CHANGE-BOARD.md:258,1153-1236`） | NotFrozen（G2 未冻结；`INTERFACE-FREEZE-MATRIX.md:701-703`） | 未发布 / 未启用（记录口径同上，见 §6） | 无配对发布；1.93 backend 不能服务 1.94 web；1.94 backend 可服务 1.93 web（`INTERFACE-FREEZE-MATRIX.md:697-699`） |
| **1.95.0** | R1-1a identity/refs 单一规范命名；wire 属性/kinds/error code 字符串/`refVersion:2`/`paramsVersion`/`designHash` 逐字不变 | **CCB-20261214-001：`Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）`**；条目正文记“已本地合并；未 push/tag/release；未产品启用”（`CONTRACT-CHANGE-BOARD.md:259,1238-1303`） | NotFrozen（G2 未冻结；CCB Approved ≠ 冻结；`INTERFACE-FREEZE-MATRIX.md:739-740`） | **GitHub Pre-release `backend-20261214-r1a`（非生产）**；无 SBOM、无产物签名/attestation、无 release-manifest、无独立 QA；无 1.92 回滚对；能力账本 full=0；产品开关未启用（`docs/RELEASE-backend-20261214-r1a.md:3-8,87-100`） | **回滚目标 1.85 `backend-20261129b`；1.92 回滚对不存在**（`RELEASE-backend-20261214-r1a.md:96-97`）；配对：私有 backend 配对构建/定向/全量（类别级/脱敏）+ web/viewer 同批（`CONTRACT-CHANGE-BOARD.md:1270-1276`）；**非配对发布**（CCB 1.95 `Dual release: 未配对发布`，`:1256`） |

### 3.1 提案（非列车行、不进冻结矩阵）

以下两项**只存在于 R1-2/R1-3 AIRR 的推荐**，AIRR 自述 Proposed/未批准：

| 提案 | 内容 | 状态 | 出处 |
|---|---|---|---|
| 1.96.0（提案） | R1-2 推荐工作树 bump 1.96.0（`FeatureCommand`/history/read 等）；D-R12-6 推荐批准 | **待决**：AIRR-R1-2 末“Owner 签字：未签；ARB/CCB：未签”（`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:796,1036-1051`） | 交叉引用同批 A0 决策状态登记 [`R1-DECISION-STATUS-REGISTER-2026-12-14.md`](./R1-DECISION-STATUS-REGISTER-2026-12-14.md)（26 条待决；非冻结登记） |
| 1.97.0（提案） | R1-3 依赖 R1-2，推荐单次 bump 1.97.0（sketch 语义/`v2-fields` 拆分等）；D-R13-6 推荐批准 | **待决 / Proposed**：AIRR-R1-3“Owner/ARB/CCB 签字：未签；结论：Proposed / 未批准”（`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md:736-745,897-909`） | 同上 |

**明确**：1.96/1.97 以上两行**不是列车行**；矩阵**无对应版本/冻结行**，仅在
§2.5 以“A0 登记：R1 决策状态（非冻结）”出现（`INTERFACE-FREEZE-MATRIX.md:79-91`）。
本文不为它们写 `freezeStatus`/发布状态，也不引用 X-43 代签。

## 4. D-192=C 双状态登记（1.92）

**决策记录原文**（`docs/superpowers/specs/phase1-decisions.json`：`D-192-01`，`:859-889`；
`status: "PENDING_CCB"`）：

> “C — 双状态。ccbApproval = Approved（按 CONTRACT-CHANGE-BOARD.md/X-37 记载：
> CCB/ARB signed by chenjinxian 2026-12-11；单人项目例外 X-37；default-off/test-only；
> 范围仅 shared 1.92.0 additive sketch owner/ports/input + 私有 1.0.7 sketch projection；
> 本记录不作签署效力认定）；freezeStatus = NotFrozen（非 G2 冻结基线）。机械事实单列并按 HEAD 记录。”

**登记规则（本文遵守）**：

1. `ccbApproval` 与 `freezeStatus` 是**两个独立字段**，不得互相代理：
   - 不得用 CCB 板的 `Approved` 代理 `freezeStatus`；
   - 不得用冻结矩阵的“未冻结”否定 board/X-37 的历史签字事实。
2. 当前权威状态仍是 **`PENDING_CCB`**：矩阵 1.92 明细两字段（`ccbApproval`/`freezeStatus`）
   与 `CONTRACT-CHANGE-BOARD.md` §11 `Decision update` **均未落**，属待更正
   （`phase1-decisions.json:870-877`：`矩阵明细两字段与 board Decision update pending`、
   `v1-freeze 漂移处置 pending`；原文另有否定式禁令：不得宣称 1.92 冻结/发布/启用）。
3. `phase1-task-registry.json:7` 与 X-001 notes（`:6685`）记的也是同一双状态口径；
   X-001 阻塞条件之一即“CCB 明细/冻结矩阵更正 pending”。
4. 本文件只登记上述事实，不作出签署效力认定，不改写任何已签条目。

## 5. 机械事实快照（快照时点 = 2026-12-14 本分支读取）

> 以下数值全部为**本分支 checked-in 文件的只读快照**，不是发布证据。
> 本代理对四个 manifest 文件做了只读 SHA-256 重算，结果与 `contract-bundle.json`
> `manifests.*.fileSha256` 逐项一致（仅证明 checked-in 文件字节，不构成发布证据）。

| 项 | 值（快照） | 出处 |
|---|---|---|
| Feature RPC `interfaceVersion` | **1.95.0** | `docs/architecture/contract-freeze.json:12` |
| Feature RPC `sourceHash` | `sha256:32e8c296cb8c543a69b8ff76465bfd0f085bf87df706f8cb299e1afbd0277510` | `contract-freeze.json:13` |
| Legacy `LubanRpcInterface` | **1.1.0**，`sha256:f0992a0c79ed…` | `contract-freeze.json:21-22`；bundle `:21-25` |
| contract-freeze 文件 | `sha256:f8ceea078a946c53c124bc03454595c5b10244e499e1a2761a77c8abe47b48d6`（重算一致） | `docs/contracts/contract-bundle.json:84-87` |
| bundle `generatedAt` | `2026-12-14T04:42:41.893Z` | `contract-bundle.json:5` |
| bundle `source.commit` | `b3f81787d8715fcffc57716076ac9c0d1a83244d` | `contract-bundle.json:8` |
| bundle `source.dirty` / `dirtyEntryCount` | **`false` / `0`** | `contract-bundle.json:10-11` |
| bundle `rpc.version` | **1.95.0**（同 sourceHash） | `contract-bundle.json:17-20` |
| `ipc` | `LubanIpcInterface` **1.1.0**，channel `luban-ipc` | `contract-bundle.json:27-31` |
| shared 包 semver | **1.0.0**（与 interfaceVersion 对齐规则未决） | `contract-bundle.json:13-16`；`INTERFACE-FREEZE-MATRIX.md:742-749` |
| modeling freeze | `modeling-contract/1`；**43 modules**；`sha256:427a321887f4c875b4b148a32d56ed268e993cc31d5341548d2bb354e3866829`；文件 `sha256:0f61d8f6…`（重算一致） | `docs/architecture/modeling-contract-freeze.json`；bundle `:32-82,88-91` |
| capability ledger | 文件 `sha256:a0493253b671608aeded79e266bd9609e9d28f4887d8a2b3bb18d718266130ef`（重算一致）；bundle 记 136 行 | `contract-bundle.json:92-107` |
| registry schema 文件 | `sha256:1e02f916fa4cd05ab1b0d0e620fa01a5582382c2ef5414ea2d56e92b8c8236f3`（重算一致） | `contract-bundle.json:108-111` |
| `rpc-validator-freeze.json` | 矩阵记 1.95 对应 `sha256:4c9842684679…`（本文未重算） | `INTERFACE-FREEZE-MATRIX.md:719` |

**并列说明（不改写为“阻塞已解除”）**：

- `phase1-task-registry.json` X-001 notes 记 **`contract bundle source.dirty=true`**（`:6685`）；
  冻结矩阵 1.92 条目也记 `bundle 1.92.0 source.dirty=true（release 拒绝）`
  （`INTERFACE-FREEZE-MATRIX.md:630`）。
- 本轮 checked-in bundle 记 **`source.dirty:false`**、source `b3f81787…`、`dirtyEntryCount:0`
  （`contract-bundle.json:8-11`）；发布记录亦记 `--mode release --artifact` OK
  “source `b3f81787…` clean”（`RELEASE-backend-20261214-r1a.md:60-64`）。
- 二者是**快照时点差异**（旧文记录时点 vs 本分支当前 bundle）。A0 只并列记录，
  **不据此宣布 X-001 的 bundle 阻塞已解除**，也不以 bundle clean 充当发布证据。
- `contract-freeze.json` 的 note 对 1.93/1.94/1.95 仍写 `accepted/unsigned`
  （`:14`），与 board/matrix 的 `signed 2026-12-14（X-43）` 记载冲突；该 note 为陈旧文本，
  更正属 CCB `Decision update` 后续批，本文不改写、不手改 hash。

## 6. 冻结 / 配对待办清单（G1 v0 / G2 v1）

**判据出处说明（诚实边界）**：平台级 `G1 v0 / G2 v1` 在当前树内**没有独立定义文件**；
唯一成文的前置判据在 `SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md` §11
（`:349-384`，原生语境为 X-006），其自身声明“**当前 G1 formal 0/15、G2 未冻结**”。
X-001 验收中的 “G1 v0/G2 v1”（`phase1-task-registry.json:6680`）按以下两层登记：

| 判据（A0 工程判读，非新增裁决） | 依据 | 当前状态 |
|---|---|---|
| **G1 v0（下游可开工的登记基线）**：ADR/AIRR 就位、接口 v0 评审通过、复用矩阵、跨仓影响、测试计划、任务登记、不改变产品默认 | `SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md:353-366`；`ADR-FREEZE-PACK-2026-12-12.md:47-54`（Owner→ARB→CCB→冻结矩阵→任务登记→AIRR 开工门） | **未满足**：Gate 基线 `G1 formal 0/15`（`phase1-task-registry.json:7`）；1.95 列车有 D-R1A-1..11 与 CCB 条目，但无独立 ARB/CCB/QA 会签（X-43 明确排除 QA/Legal，`EXCEPTIONS.md:54`） |
| **G2 v1（接口冻结基线）**：CCB/ARB 签字 + 冻结记录 + 版本/错误码/词表冻结 + E1+E2 证据 + 交付/provenance + 许可结论 + 迁移/回滚 + 下游回归 | 同上 `:368-384` | **未满足**：矩阵/registry 基线 `G2 未冻结`；1.92 `freezeStatus=NotFrozen` 且 `D-192-01 PENDING_CCB`；1.95 仅 Pre-release（无 SBOM/签名/独立 QA/无回滚对） |

**待办（按依赖顺序）**：

1. **D-192 更正（PENDING_CCB）**：冻结矩阵 1.92 明细补 `ccbApproval`/`freezeStatus`
   两字段；`CONTRACT-CHANGE-BOARD.md` 按 §11 追加 `Decision update`（不改写历史签字）。
2. **1.92 冻结口径**：在双状态落盘前，任何文档不得把 1.92 写成“冻结”；也不得以
   `ccbApproval=Approved` 代理 `freezeStatus`。
3. **记录对账（本分支当前树的观察）**：
   - 1.95 CCB 条目正文记“已本地合并；未 push/tag/release”（`CONTRACT-CHANGE-BOARD.md:1240-1241`），
     而矩阵/发布记录记已 push `main` 并发布 Pre-release（`INTERFACE-FREEZE-MATRIX.md:705-740`；
     `RELEASE-backend-20261214-r1a.md:11-16`）；本分支当前树已有同批 A0 追加的
     `Decision update`（`CONTRACT-CHANGE-BOARD.md:1296-1303`，仅事实登记、不改写原条目），
     本条不再列为待追加；核对时以该 update 为准；
   - 1.93/1.94 矩阵条目记“工作树未 commit/push”（`INTERFACE-FREEZE-MATRIX.md:641-643,672-674`），
     §9 行记“未 push/release”（`CONTRACT-CHANGE-BOARD.md:257`），与 1.95 已 push `main`
     的事实需对齐口径；
   - 矩阵 §2 `@luban-cad/shared` 总契约行仍记 1.91.0 工作树（`INTERFACE-FREEZE-MATRIX.md:35`），
     与 Feature 行 1.95.0（`:31`）不一致——属矩阵行待更正，本文不改写；
   - `contract-freeze.json` note 的 1.93–1.95 `accepted/unsigned` 与 board/matrix `signed`
     冲突（见 §5）。
4. **配对证据缺口**（X-008 范围）：无 release-manifest、无 SBOM、无签名/attestation、
   无独立 QA、无 1.92 配对产物、无 1.92 回滚对、native canonical pin/provenance 未闭合
   （详见 `A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14.md` §5）。
5. **1.96/1.97**：保持“提案、待决、不进冻结矩阵”，直到对应 AIRR 获 Owner/ARB/CCB
   会签并登记 CCB 条目。

## 7. 不宣称清单

- 不宣称任何接口/schema 冻结（含 1.92；`freezeStatus=NotFrozen` 与 `D-192-01 PENDING_CCB`）。
- 不宣称 G1 v0 或 G2 v1 达成；Gate 基线仍为 G1 formal 0/15、G2 未冻结。
- 不宣称 1.95 是工业发布或生产可用：它是 GitHub **Pre-release**、非生产，且无
  SBOM/签名/attestation/release-manifest/独立 QA。
- 不宣称配对发布已就绪或执行；1.95 的 `Dual release` 记录为“未配对发布”。
- 不宣称 1.92 存在回滚对；1.92 回滚对**不存在**，回滚目标为 1.85 `backend-20261129b`。
- 不宣称 bundle clean 等于可发布/发布证据；bundle clean 与 dirty 记录并列展示，未作解除结论。
- 不宣称 1.96/1.97 是列车行、批准或冻结状态。
- 不宣称本文完成 X-001 验收；冻结/配对记录的外部阻塞仍在。

## 8. 关联任务与验收对照（X-001）

| X-001 验收点 | 本文对应 | 结论 |
|---|---|---|
| 冻结/配对发布记录 | §3（版本×CCB×freezeStatus×发布×配对）、§5（机械事实）、§6（待办） | **记录完成（E0/E1）；冻结未达成、配对发布未执行（外部阻塞）** |
| 版本列车 | §2（首次成文定义，治理提议）、§3（1.85→1.95 表）、§3.1（1.96/1.97 提案非列车行） | **成文登记完成**；列车定义是提议，不改变既有结论 |
| G1 v0 / G2 v1 | §6（判据与当前状态） | **均未满足**；仅登记判据与缺口 |
| X-001 notes 块（1.92 双状态、bundle dirty） | §4（双状态规则与 PENDING_CCB）、§5（dirty 快照差异并列） | 双状态更正仍 pending；bundle 快照差异已并列记录，**不作解除结论** |
| 派工卡 §3 第 2 项（维护矩阵；记录 1.92 回滚对不存在、回滚基线 1.85） | §3、§6、§7 | 已记录：1.92 回滚对**不存在**；回滚基线 1.85 `backend-20261129b` |

**任务状态**：X-001 维持 `listed-blocked`。本文是 E0/E1 治理登记，不构成冻结、发布或
任何签字；解除阻塞需 CCB 更正落盘、G1/G2 门推进与 X-008 配对证据闭环。
