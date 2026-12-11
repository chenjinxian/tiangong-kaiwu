# AF-2 回填/迁移 HITL 方案与产品启用/发布 readiness（2026-12-11）

> **状态：Proposed / readiness only（2026-12-11）。本文件不是执行授权，不是
> 迁移/回填/发布/产品启用命令，不是 Gate/Stage/release 结论，不是 AIRR/ADR
> 正式批准、不是 CCB/ARB 签字、不是接口冻结、不是证据、不是实现完成、不是
> release manifest/digest/provenance。**
>
> Owner 2026-12-11 “全部批准，继续完成全部任务”指令已由
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
> 解释并记录：其中第 5 项**只做回填/迁移 HITL 方案/工具设计**，第 6 项**只做
> 产品启用/发布 readiness 材料与证据**；**不在该指令内执行破坏性迁移、不启用
> 产品、不发布**。本文件即该两项的准备材料；实际启用/发布/回填/迁移仍须各自
> Gate/HITL/CCB/Release Owner 条件，不因本文件或 Owner 指令跳过。
>
> 本文件**不执行任何回填/迁移、不写产品数据、不改任何 flag 默认、不接产品
> 树/`FeatureTree`/store/UI、不生成 release manifest、不发布**；未
> commit/push/publish。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品
> 默认写路径。**
>
> 日期：2026-12-11
>
> 依据：
> - [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)（Owner 指令第 5/6 项；只做方案/readiness，不执行）
> - [`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)（D-TR-8 无回填；D-BLITE-1..4；回填/迁移另立 HITL）
> - [`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)（1.0.6 feature-only default-off；E0–E3 类别级；feature 插入 undo/redo revision 单调 BLOCKED）
> - [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)（D-TR-1..10；IT-1/IT-2/IT-3）
> - [`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)（shared 1.92 sketch owner/ports/input；Proposed；internal/test-only 切片已实现、未导出/未 bump）
> - [`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)（R2 精确版本门；Proposed/未实现）
> - [`AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md`](./AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md)（variable canonical 行/多输出；未登记 CCB/未实现）
> - [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)（1.91 Signed/Approved，非发布/非启用）
> - [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)（`CCB-20261211-001`..`004`；`002` 1.0.6 schema/revision 已按 X-36 签署但无回填）
> - [`EXCEPTIONS.md`](./EXCEPTIONS.md)（X-30 recreate-only、X-32 CLI/staged 前例、X-35/X-36 单人项目治理例外）
> - [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)、[`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md)（发布清单/发布门操作真源）
> - [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)、根 `CLAUDE.md`（发布/Gate/Agent 规则）

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 后续完成第 5 项的 HITL 方案（设计，不执行）**：给出“旧 1.0.5/
  legacy-only 文档 → 1.0.6 持久投影 + 未来 shared 1.92 canonical sketch
  owner”的回填/迁移对象、前置条件、HITL 流程、工具边界与当前诚实状态。
- **AF-2 后续完成第 6 项的 readiness 材料（只做准备，不启用/不发布）**：
  给出产品启用与发布所需的 Gate/CCB/Release 前置、当前缺口与可勾选的
  readiness checklist；为未来 Release Owner / Gate 决策提供输入，不替代
  它们。
- **缺口登记**：如实记录 feature 插入 undo/redo 的 revision 单调追加
  BLOCKED、1.92 sketch owner 仅 internal/test-only（未导出/未配对）、R2 未实现、无回填工具/
  数据、bundle dirty、无 release manifest/digest 等事实。
- **不改变任何默认与结论**：v1 默认、`getHistoryTree`/
  `HISTORY_TREE_READ_MODE=off` 默认、所有 typed rows/投影/版本门 flag
  默认均不变；Gate/Stage/W0/能力账本不变。

### 1.2 本文件不是什么

- **不是执行授权**：不授权任何回填、迁移、批量改写、发布、产品启用、flag
  翻转、产品树接线或用户入口。
- **不是批准/签字**：不是 AIRR/ADR 正式批准、不是 CCB/ARB 签字、不是接口
  冻结、不是 Gate/Stage 结论、不是 Release Owner 批准；不得把 Owner 指令
  或本文件写成上述记录。
- **不是证据**：不含新测试计数、真栈结果、发布产物、manifest/digest/
  provenance；引用的 B-lite 39/41/25 checks 等只是私有 canary 类别级报告
  值，不是本文件的证据，也不是发布证据。
- **不是迁移工具/回填数据**：不含工具、脚本、dry-run 输出、迁移清单或任何
  已回填数据；当前**没有**迁移工具、**没有**回填数据、**没有**执行计划批次。
- **不是产品启用/发布**：不改变 v1 默认、不启用 typed rows/1.92/R2/
  variable/多输出、不接产品树、不发布、不配对发布、不宣称 Shipped。
- **不是 ready 结论**：本文件的 checklist 全部未完成；不得据此宣称
  ready/release/product-enabled。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2/typed rows/投影/R2 全部默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；CCB/ARB 2026-12-11 已签、未发布、未启用） |
| 私有 schema | 1.0.6 additive 已按 X-36 签署（`CCB-20261211-002`）；default off；未发布/未启用；**无回填/迁移** |
| 1.92 | **不存在、未实现、未冻结**；`CCB-20261211-003` Proposed |
| R2 | **未实现、未验证、未启用**；`CCB-20261211-004` Proposed |
| 回填/迁移 | **未执行；无工具；无回填数据**；旧 1.0.5/legacy-only 文档保持 fail-closed |
| 发布 | **无 release**；bundle `source.dirty=true`（`--mode ci` PASS、`--mode release` 拒绝）；无 release manifest/digest/provenance |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / readiness only** | 设计/readiness 材料；供后续决策 | 批准、执行授权、ready、release |
| **回填（backfill）** | 为既有旧文档补写持久 canonical 投影/身份，使未来读面有 base；仅作为未来 HITL 设计对象 | 读时派生/隐藏写、产品启用 |
| **迁移（migration）** | 数据/格式的阶段式转换（含 staging/原子替换/回滚） | 无备份改写、批量强推 |
| **HITL** | 不可逆/破坏性操作必须人工预览→确认→提交并留审计 | 自动批处理、静默执行 |
| **dry-run** | 只读扫描并产出报告，零写 | 预演写、影子写 |
| **fail-closed** | 缺前置/校验失败/未知状态时显式不可用，不猜、不补、不降级 | 空成功、部分成功、静默回退 |
| **readiness** | 前置条件清单与差距登记 | Gate 通过、发布批准 |

---

## 2. 回填/迁移 HITL 方案（设计，不执行）

### 2.1 对象与目标状态

**对象类别（未来，非本文件执行）**：

1. **旧 1.0.5 / legacy-only 文档**：无 `HistoryRowProjection`/
   `HistoryProjectionState` 持久投影的文档；读面当前按
   `history/read-unavailable` + `canonical-history-base-unavailable`
   fail-closed（B-lite legacy-only 真栈 25 checks 即此形态，类别级报告值）。
2. **混合/缺身份文档**：有 feature/sketch 行但缺 canonical
   `FeatureInstanceId`（C 测量 feature/plane `featureInstanceId` 0/7）、
   sketch 无 canonical owner（sketch owner 0/10）、顺序/修订无持久
   canonical 事实的文档。

**目标状态（未来，取决于独立决定）**：

- **1.0.6 持久投影（B-lite）**：为既有 feature 行补写 `HistoryRowProjection`/
  `HistoryProjectionState`（含持久 `historyPosition`、revision/journalSeq/
  `rowsHash`、definition pin）；**既有行的身份分配策略必须另行设计**
  （D-BLITE-1 当前只对新行经 Naming 分配，既有行零分配/不回填；回填若为
  既有行分配身份，属新的身份决策与审计对象）。
- **shared 1.92 canonical sketch owner（未来）**：仅对已有持久 canonical
  `sketchId` 的 v2 草图，按 `AIRR-AF-2-SKETCH-OWNER-1.92` 的 D-SK 规则
  投影 sketch 行/端口/input 边；**须先 CCB 签署并实现**（当前
  `CCB-20261211-003` Proposed/未实现）。v1 legacy 草图仍然走显式 legacy 行。
- **mixed 语义**：canonical feature + canonical v2 sketch + 显式 legacy
  v1 sketch；同一草图不得同时 canonical/legacy；legacy 不静默丢弃
  （D-TR-5/D-BLITE-2/D-SK-9）。

**明确不做的回填/迁移（红线）**：

- 不把 `stableId`/`FeatureTreeEntry.id` 映射为 `FeatureInstanceId`/
  `SketchId`；不做推测性身份匹配（D-TR-5/D-BLITE-1/D-SK-8）。
- 不把 legacy/v1 草图升格 canonical；不伪造 sketch owner/端口。
- 不把 `journalSeq`/changeset index 冒充 revision；不重算/伪造 hash
  （D-TR-4）。
- **不读时回填**（读时回填是隐藏写，D-TR-8 禁止）；不在读路径零写原则下
  开例外。
- **不改写历史行/changeset/params**；投影是 additive 新事实，历史不可变；
  不删除/不重排旧数据。
- 不迁移 1.0.4 pre-M3 文档：X-30 的 **recreate-only** 决定不因本方案改变。
- 不把 X-32 的 CLI/staged 路径自动扩展到 1.0.6/1.92；它只是同类迁移的
  纪律前例，不是现成工具或授权。

### 2.2 前置条件（全部满足才可申请执行）

| # | 前置 | 要求 | 当前状态 |
|---|---|---|---|
| 1 | **正式 schema ADR / CCB** | 回填/迁移本身（数据改写/投影写入）**不在** `CCB-20261211-002`（只覆盖 1.0.6 additive schema/revision、明确无回填）范围内；须另立 ADR/CCB 记录（契约面/兼容/证据/回滚）。若含 1.92 sketch owner，还须 `CCB-20261211-003` 先签署并实现 | 未建立；1.92 仅 Proposed |
| 2 | **备份 / 恢复演练** | 文档级冷备份 + 栈级备份恢复演练（可回读验证几何/树/账本，不只复制文件）；演练记录与恢复时间写入操作记录；无演练不得回填 | 未针对本回填完成 |
| 3 | **staging 同目录 / 原子替换** | 在目标同目录生成 staging 副本，校验通过后原子替换；失败目标零写、备份保留（X-32 对 `applyLubanCad104Migration` 的 CLI/staged 纪律作为前例） | 无 1.0.6/1.92 工具 |
| 4 | **dry-run 报告** | 只读扫描全部目标文档：分类、预计新建行/身份、跳过项、诊断、校验和；报告归档并评审；dry-run 零写 | 未设计/未运行 |
| 5 | **幂等** | 同一输入 manifest 重复执行结果一致；重复行/重复身份稳定拒收；idempotency key 记录；中断后可从 manifest 续跑且不重复写 | 未设计 |
| 6 | **校验和 / manifest** | 每文档 before/after `rowsHash`/revision/journal 高水位、行数、身份分配清单、工具版本/hash；manifest 与实际结果逐字节可核验 | 未设计 |
| 7 | **失败零写** | 单文档事务边界：任何失败/取消 → 目标零写、staging 丢弃、源不变；不得留下半迁移文档 | 未实现 |
| 8 | **回滚** | 方案 A：从备份恢复并回读验证；方案 B：flag off + additive forward-fix（不删行）；禁止手改 hash/只回退部分文件；回滚演练必须先于执行 | 未设计/未演练 |
| 9 | **旧 fixture** | 覆盖 1.0.5 legacy-only、mixed、v1 legacy sketch、v2 sketch 输出与负例（缺 owner/重复/未知 kind/跨文档引用）；迁移后旧方法（`getFeatureTree`/`getVariables`）逐字兼容 | 未建立本回填 fixture 集 |
| 10 | **审计 / 操作者确认** | HITL：预览→确认→提交；记录操作者、文档范围、manifest hash、时间、结果；审计 append-only；按批次/租户范围授权；禁止静默批处理 | 未建立流程记录 |

### 2.3 HITL 流程（不可逆操作）

1. **Prepare（只读）**：扫描/分类/身份与顺序评估；产出 dry-run 报告与
   预计写入量；确认写租约/文档静默（无并发编辑），记录 base
   revision/journalSeq/`rowsHash`。
2. **Preview（HITL）**：向操作者展示报告、风险、备份/恢复演练证据与回滚
   方案；操作者显式确认具体文档范围与批次。
3. **Commit**：staging 同目录副本 → 逐文档事务写入投影/（未来）sketch
   owner；失败/取消零写原则沿用 B-lite（D-TR-6），具体事务边界由未来
   ADR 决定；写审计与 manifest。
4. **Verify**：回读 canonical rows/base（flag on 的测试环境）、旧方法逐字
   兼容、行数/校验和/manifest 对比；异常进入回滚。
5. **Close**：归档 manifest/审计；更新状态文档；保留回滚窗口；不删除备份。

**规则**：

- **不可逆操作必须预览→确认→提交 + HITL**；无预览、无确认、无审计不得
  执行。
- **不得读时回填**；不得以“读面顺手补行”替代 HITL。
- **不得改写历史行**；只允许 additive 投影/身份记录，历史 changeset/
  params 不变。
- 回填是**独立于产品启用**的动作：回填完成不等于启用；启用仍需 Gate/
  HITL/CCB。
- 任何默认行为（读 flag/写 flag）在回填期间保持 off；回填不得顺带打开
  产品面。

### 2.4 工具边界（尚未设计实现）

- **当前没有任何回填/迁移工具**；未来工具（若批准）必须：
  - 位于私有仓维护工具面（CLI/staged），**不**以服务 API 直接调用为支持
    路径（沿用 X-32 边界）；不新增公共 RPC/schema/错误码/导出面。
  - 只提供 `--dry-run` 与受控 `--apply`；无 web/UI 入口；无产品树接线。
  - 不改变 v1 默认、不改变 `getHistoryTree`/`HISTORY_TREE_READ_MODE=off`
    默认、不发布。
  - 证据按 E0–E4 分级；不得以 E1/E2 冒充 E3/E4；私有证据保持类别级，
    公共仓不写私有路径/源码。
- 工具设计/实现本身须走 AIRR/ADR/CCB（P0-04），本文件不授权开工。

### 2.5 当前状态（诚实）

- **未执行**任何回填/迁移；**无迁移工具**；**无回填数据**；没有批次、
  没有 dry-run 输出、没有 manifest。
- 旧 1.0.5/legacy-only 文档**保持 fail-closed**（无 base），B-lite 仍是
  “仅新写生效、无回填”（D-TR-8）。
- 1.0.6 schema/revision 已签署（X-36），但**签署不等于回填授权**；其
  变更记录明确“无回填/迁移”。
- 1.92 sketch owner 仅 internal/test-only（未导出/未 backend 映射）；variable canonical 行/多输出未登记 CCB、
  未实现。
- X-30（1.0.4 recreate-only）与 X-32（CLI/staged 前例）均保持原状；本
  方案不扩大它们的适用范围。

---

## 3. 产品启用 / 发布 readiness

### 3.1 两个不同决策

- **产品启用（enablement）**：翻转读/写 flag（如 `HISTORY_TREE_READ_MODE`、
  `HISTORY_PROJECTION_MODE`、未来 R2/1.92 flag）并接产品树/UI。当前无产品
  树接线、无用户入口、全部默认 off；启用须独立 HITL/CCB/Gate 决定。
- **发布（release）**：shared → backend → web（+hub/WA/native 如适用）同批
  产物、release profile、manifest/digest/provenance 与发布门；由 Release
  Owner 执行（根 `CLAUDE.md` 发布规则）。
- 本文件**两者都不做**；以下只列前置与缺口。

### 3.2 Gate / 发布硬前置

| 面 | 前置（不限于） | 当前状态 |
|---|---|---|
| **G0/G1/G2/Stage 1/发布门** | G0 通过、G1 全 15 项、G2 契约冻结、Stage 1 启动、发布门（`release-gate.ps1`）通过 | **全部未满足**（G0 NO-GO、G1 0/15、G2 未冻结、Stage 1 未启动、无 release） |
| **治理记录** | 1.92/R2/variable/多输出等公共契约变更的 CCB/ARB 记录（若推进）；任何回填/迁移 ADR/CCB；Release Owner 发布批准 | `CCB-20261211-003/004` Proposed；variable 未登记；回填未立项；无发布批准 |
| **干净 bundle** | `contract-bundle.json`/freeze 与源码一致，`source.dirty=false`；`check-contract-bundle --mode release` PASS；冻结矩阵同批更新 | dirty（`--mode ci` PASS、release 拒绝） |
| **配对发布** | shared → backend → web 同批（+hub/WA/native 如适用）；commit/digest/provenance 可查；`contractVersion` 与源码/MS `/rpc/metadata`/manifest 一致 | 1.91/1.0.6 均工作树/私有 canary，未 commit/push、未配对 |
| **release manifest / digest / provenance** | 真实 registry digest、artifacts、SBOM、signature/attestation、native provenance；`verify`/`verify-files`/`release-gate` 通过；禁止占位 digest | **无 release manifest/digest/provenance** |
| **真栈证据** | undo 修复后的 typed/mixed E3 复跑；R2 实现后的 E3（1.90 声明客户端 + 1.91 backend）；冷重开；1.90 backend + 1.91 web 握手失败证明；零写/授权/ACL | 现有 typed 39/mixed 41/legacy-only 25 checks 为私有 canary 类别级值；undo 路径 BLOCKED；R2/1.92 未实现；握手失败方向未证明 |
| **会话隔离 / ACL / 账本** | per-session IPC/briefcase/Editor/undo；ACL/PEP 覆盖；不可变账本/checkpoint/DR；单写租约不得支撑多用户承诺 | 未证明（G1 工程项与 X-21/X-27 等例外仍 open） |
| **能力账本 / W0** | 以真实证据更新能力账本与 W0；不得伪造计数/状态 | W0 5/0、full=0；未更新 |

### 3.3 当前缺口（已知阻塞）

1. **feature 插入 undo/redo 的 revision 单调**：已在 StandaloneDb 修复
   验证（revision/journalSeq 2→3→4；rowsHash A→B→A）；**未单独在真栈
   wire 上证明**；服务侧 JSON ledger 为 interim，正式 ledger schema/
   崩溃恢复窗口未完成。
2. **1.92 sketch owner 已 default-off 配对并签署**：`CCB-20261211-003`
   已由 `chenjinxian` 按 X-37 签署；shared 1.92 导出 + web richer V2 +
   私有 1.0.7 映射已完成，真栈 V2 **42 checks / 0 failures**；
   `endVertexRefV2`/多 sketch/多输出未验证；未发布/未启用/未回填。
3. **R2 已 default-off 实现并签署**：`CCB-20261211-004` 已由
   `chenjinxian` 按 X-38 签署；隔离真栈 enforce **46 checks / 0 failures**；
   shadow 未单独真栈；旧客户端生产保护未启用，不得宣称已受保护。
4. **回填未执行**：无工具、无数据、无 dry-run/manifest；旧文档持续
   fail-closed。
5. **dirty bundle**：`source.dirty=true`；release 模式拒绝；冻结矩阵与
   产物未达发布口径。
6. **无 release manifest/digest**：无真实 registry digest/evidence；工具只
   能证明结构/本地字节，不证明发布就绪。
7. **1.91/1.0.6 未配对**：工作树/私有 canary default-off，未 commit/push、
   未发布、未产品启用。
8. **真栈证据不足**：typed/mixed 的 undo 路径、R2、1.92、产品树接线均无
   E3/E4 证据；1.91 web + 1.90 backend 握手失败未证明。
9. **Gate 未变**：G0 NO-GO、G1 0/15、G2 未冻结、Stage 1 未启动、无 release；
   W0 5/0；full=0；v1 默认。

### 3.4 Readiness checklist（全部未完成）

> 以下全部为 **未完成**；本文件不预勾任何项，也不得以部分完成宣称 ready。

**A. 决策与治理**

- [ ] 1.92 sketch owner `CCB-20261211-003` 正式签署（当前 Proposed）
- [ ] R2 `CCB-20261211-004` 正式签署（当前 Proposed）
- [ ] variable canonical 行/多输出登记 CCB 并作出决策（当前未登记）
- [ ] 回填/迁移 ADR/CCB + HITL 方案批准（含身份分配策略）
- [ ] Release Owner 发布批准与回滚/公告计划

**B. 实现与证据**

- [ ] feature 插入 undo/redo 的 revision 单调追加在隔离真栈证明（当前 BLOCKED）
- [ ] undo 修复后 typed/mixed/legacy E3 复跑（报告值不可冒充 E3/E4）
- [ ] 1.92 sketch owner 的**正式签署**（shared 导出/web/私有 1.0.7/真栈 42 已完成，未签/未启用）
- [ ] R2 实现 + E3（1.90 声明客户端 + 1.91 backend；未知版本 fail-closed）
- [ ] 1.91 web + 1.90 backend 握手失败证明
- [ ] 产品树/UI 启用路径的独立 AIRR/CCB 与真栈证据（如启用）
- [ ] 回填 dry-run/预演与回滚演练（如启用；当前无工具）

**C. 发布**

- [ ] bundle `source.dirty=false`，`--mode release` PASS，冻结矩阵同批更新
- [ ] shared → backend → web 配对（+hub/WA/native 如适用）同批同 digest
- [ ] 真实 release manifest + registry digest + SBOM/签名/attestation/provenance
- [ ] `verify`/`verify-files`/`release-gate`/`verify-stack` 全绿（release profile）
- [ ] 产物模式编辑器冒烟与发布后回滚/监控

**D. 平台 Gate**

- [ ] G0/G1/G2/Stage 1/发布门全部满足（当前均未满足）
- [ ] 会话隔离/ACL/账本/DR 的真栈证据（X-21/X-27 等例外收敛）
- [ ] 能力账本/W0 以真实证据更新（当前 5/0、full=0）

### 3.5 本文件不得用于宣称 ready/release

- 本文件是 readiness **输入**，不是 ready **结论**；任何“checklist 存在”
  都不等于“条件满足”。
- 不得用本文件宣称产品已启用、已发布、已 Shipped、已配对、已冻结、
  能力 full、Gate 通过或旧客户端已受保护。
- 不得以私有 canary 报告值（如 typed 39/mixed 41/legacy-only 25 checks）
  冒充公共仓可复现证据或 E4 发布证据。

---

## 4. 不宣称 / 边界 / Gate 快照

### 4.1 不宣称

- 不宣称本文件是 AIRR/ADR 正式批准、接口冻结、CCB/ARB 签字、Release
  Owner 批准、Gate/Stage/release 结论或执行授权。
- 不宣称已执行回填/迁移、已有迁移工具或回填数据；旧文档仍 fail-closed。
- 不宣称 1.0.6/1.91 已发布/已产品启用/已配对；不宣称 1.92/R2/
  variable/多输出已存在或已实现。
- 不宣称 feature 插入 undo/redo 的 revision 单调已证明（BLOCKED）。
- 不宣称 release manifest/digest/provenance、SBOM/签名、干净 bundle 或
  release gate 已具备。
- 不宣称 W0 accepted、能力 full、会话隔离/ACL/账本/DR 就绪。
- 不宣称多用户/工业发布/灾备/合规能力。
- 不伪造任何计数、证据、签字或日期。

### 4.2 边界

- 公开仓只记录类别级结论；私有仓路径/源码/native 证据/客户数据不入公开
  仓（P0-07）。
- 回填/迁移、产品启用、发布均须独立 HITL/CCB/Gate/Release Owner 决策；
  本文件不替代。
- 任何默认变更、schema/params 变更、RPC/contract 变更、迁移均须按
  `DEVELOPMENT-RULES.md`、AIRR/ADR、CCB/ARB 与冻结矩阵流程执行。
- 证据分级 E0–E4；不得以 E1/E2 冒充 E3/E4（P1-06）。

### 4.3 Gate 快照

| 项 | 状态 |
|---|---|
| G0 | **NO-GO** |
| G1 | **formal 0/15** |
| G2 | **未冻结** |
| G3 | **未开始** |
| Stage 1 | **未启动** |
| Release | **无 release** |
| W0 | **reviewed=5、accepted=0** |
| 能力账本 | **full=0** |
| 产品默认 | **v1 仍是产品默认写路径** |

---

## 5. 关联

- Owner 指令：[`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
- B-lite Owner 决策：[`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)
- B-lite 证据：[`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)
- Typed rows AIRR：[`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
- 1.92 sketch owner AIRR：[`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)
- R2 AIRR：[`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)
- Variable/多输出 AIRR：[`AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md`](./AIRR-AF-2-VARIABLE-MULTI-OUTPUT-2026-12-11.md)
- CCB 决策记录（1.91）：[`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)
- 契约变更板：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)（`CCB-20261211-001`..`004`）
- 例外：X-30（1.0.4 recreate-only）、X-32（CLI/staged 前例）、X-35/X-36（单人项目治理例外）[`EXCEPTIONS.md`](./EXCEPTIONS.md)
- 冻结矩阵：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)
- 发布清单/发布门：[`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)、[`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md)、[`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md)
- 规则：[`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md)、根 [`CLAUDE.md`](../../CLAUDE.md)

---

*AF-2 回填/迁移 HITL 方案与产品启用/发布 readiness（Proposed / readiness only，
2026-12-11）；回填/迁移/发布/启用均未执行；无迁移工具、无回填数据；feature
插入 undo/redo revision 单调 BLOCKED；1.92/R2 未实现；bundle dirty；无
release manifest/digest；未 commit/push/publish；Gate 不变。*
