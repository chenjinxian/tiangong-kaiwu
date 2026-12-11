# AF-2 B-lite 实现证据（Owner-directed / default-off，2026-12-11）

> **状态：Owner-directed default-off 实现证据（类别级报告值；非产品证据、
> 非签署记录、非 typed rows 产品启用、非发布）。**
> 1.0.6 schema 与 revision 语义的 CCB/ARB 已于 2026-12-11 由 `chenjinxian`
> 按 X-36 签署（`CCB-20261211-002`）；仍未发布、未产品启用、未回填/迁移。
> **类型检查复核完成（2026-12-11）**：新进程 `tsc --noEmit -p tsconfig.json`
> **exit 0 / 0 errors**；此前语言服务报错为过期索引。私有 canary 证据新增
> `tsc-and-tests-recheck.json`，manifest 自校验 PASS；源码/测试/真栈计数
> 未变。
>
> 依据：[`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)
> （D-TR-1..10 + D-BLITE-1..4）、
> [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)、
> [`AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`](./AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md)。
> 私有 backend 实现，test-only/默认 off；公共仓不可独立复现，以下只写
> 类别级结果，不写私有路径/源码/端口/密钥。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 实现范围（类别级）

- **私有 schema 1.0.6 additive**：新增 `HistoryRowProjection`（Feature 行
  aspect）与 `HistoryProjectionState`（Part Studio 分区 aspect）及 owning
  relationships；既有类/属性不变；未发布、未 ARB/CCB 签 schema freeze。
- **写 flag**：`HISTORY_PROJECTION_MODE=off`（默认）；1.0.6 目标需显式
  `HISTORY_PROJECTION_V106_ENABLED`。
- **读 flag**：沿用 `HISTORY_TREE_READ_MODE=off`（默认）；无新 wire code/
  subreason；旧 `getFeatureTree`/`getVariables` 不变。
- **写入集成**：FeatureOp/设计 `EditTxn` 内经 CommandJournal post-append
  hook 维护投影（owner/definition/status/historyPosition/inputs/outputs/
  params pin）；不复制 params；失败/取消零写；无异步投影。
- **身份（D-BLITE-1）**：新 `cPlane` 行在投影写入同一 `EditTxn` 内经
  Naming 分配 **1 条 active `featureInstance`** 记录，canonical owner 使用
  该 `lbid_`；既有 feature/plane 行仍 **0/7 无 active 记录**，零分配、不
  回填、不调用 `NamingMigration`，保持 fail-closed；未把 stableId/
  FederationGuid 映射为 `FeatureInstanceId`。
- **顺序/revision（D-BLITE-3/4）**：持久唯一 `historyPosition`；revision/
  journalSeq 高水位移入服务侧非 undoable ledger；投影成功 save 后追加
  revision；native undo/redo 由标准 `TxnManager.onBeforeUndoRedo/
  onAfterUndoRedo` 比较 row-aspect 指纹，仅实际变化时追加 revision 与
  durable journalSeq；投影行仍随 undo/redo 回退/恢复；读面 revision 取
  ledger、rowsHash 取当前 canonical rows、journalSeq 取 max(committed,
  high-water)；definition pin 写入时持久。
  **StandaloneDb 序列（修复后）**：insert×2 = revision 2/journalSeq 2/
  rowsHash A；native undo = 3/3/B；native redo = 4/4/A，单调追加；
  undo 后读取零写。
- **读语义（D-BLITE-2）**：mixed 文档返回 canonical feature 行 + 显式
  legacy sketch 行（`legacyStableId`、ports=[]）+ 诊断，不静默丢弃；
  legacy-only 返回 `history/read-unavailable` +
  `canonical-history-base-unavailable`。
- **无回填/迁移**：旧文档保持不可用；不写产品数据；不接产品树/
  `FeatureTree`/`store`；无公共契约/1.92/stableId 映射/新 subreason。

## 2. 证据（类别级报告值）

| 等级 | 证据 | 结果 | 可复现性 |
|---|---|---|---|
| E0/类型 | 新进程 `tsc --noEmit` | **exit 0 / 0 errors**；语言服务报错为过期索引；私有 canary 新增 `tsc-and-tests-recheck.json` | 私有仓报告值 |
| E1 | AF-2 定向（私有） | **4 files / 30 tests passed / 0 failed**（+mixed v2-sketch + 单调 ledger）：1.0.6 schema、投影/读回、native undo/redo 单调、失败零写、mixed、legacy-only、重复 orderKey、授权、W2 壳 | 私有仓；公共仓不可独立复现 |
| E1 | 私有全量单测（停栈后干净运行） | **386 test files passed / 1 skipped；4806 tests passed / 1 expected fail / 24 skipped / 0 failed** | 私有仓报告值 |
| E2/E3 | 隔离真栈 typed run | **39 checks / 0 failures**：off `history/read-disabled`；on typed canonical plane 行；base revision=1、journalSeq=1、`sha256:` rowsHash；零写；旧方法不变；1.90 client 兼容；ACL admin allow typed / outsider 403 denied | 私有隔离真栈报告值 |
| E3 | 隔离真栈 mixed run | **41 checks / 0 failures**：同一文档 canonical feature（cPlane）+ 显式 legacy v2 sketch（legacyStableId、ports=[]、诊断）；source=mixed；base revision=1/journalSeq=1/rowsHash；零写；旧方法/1.90 client/ACL | 私有隔离真栈报告值 |
| E3 | 隔离真栈 legacy-only run | **25 checks / 0 failures**：1.0.5 无投影文档 `canonical-history-base-unavailable`；零写；旧方法不变 | 私有隔离真栈报告值 |

- 证据持久化：私有仓 canary `af2-b-lite-20261211`（README/JSON/sha256
  manifest），manifest 自校验 PASS；真栈已停止清理，临时 fixture 删除；
  W3 证据哈希未变。

## 3. 限制与未证明

- 真栈 typed fixture 为**合成、test-only、单 `cPlane` 行**，不是产品 UI
  写入路径；mixed 已在真栈展示（41 checks），但 canonical feature 是
  cPlane；**未执行 feature 消费 sketch region**（需要 `SketchOutputRecord`
  与消费管线）。
- **Feature 插入 undo/redo：StandaloneDb 单调已验证，真栈 wire 未单独证明**：
  修复后序列 revision 2→3→4、journalSeq 2→3→4，rowsHash A→B→A；
  native undo/redo 由标准 `TxnManager` hook 追加 revision/journal，投影行
  随树回退/恢复；读零写。**限制**：仅 StandaloneDb probe，未单独在真栈
  wire 上执行 undo/redo；服务侧 JSON ledger 为 interim 存储，正式 ledger
  schema/迁移与 post-save 崩溃恢复窗口未完成；service undo 仍不支持
  `insertFeature`。
- feature-only：sketch 仅显式 legacy 行；variable 不写 canonical row；
  多输出未实现。
- 既有 feature/plane 行无 `featureInstanceId`，未回填；旧文档不可用。
- shared 1.92 sketch owner、stableId 映射、新 subreason、迁移/回填均未做；
  如需应停止并走 CCB/ARB。
- 1.0.6 schema/revision 已由 `chenjinxian` 按 X-36 签署
  （`CCB-20261211-002`）；仍未发布、未产品启用、未回填/迁移。

## 4. 不宣称

- 不宣称 typed canonical rows/`deferredRows`/`legacyRows`/base 已产品可用；
  不宣称产品树接线/第二棵树/用户入口。
- 不宣称 1.0.6 已发布/产品启用/回填、1.91 已发布/启用、G2 已冻结、
  能力 full；CCB/ARB 已按 X-36 签署（CCB-20261211-002）。
- 不宣称 D-BLITE-3 已在真栈 wire 的 feature 插入 undo/redo 下单独证明；
  仅 StandaloneDb 序列 2→3→4 已验证，interim ledger/崩溃恢复窗口未完成。
- 不宣称既有旧文档可读 canonical rows；无回填/迁移。
- 不宣称本文件可由公共仓独立复现；W2/W3/B-lite 均为私有仓报告值。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

*AF-2 B-lite default-off 实现证据（类别级，2026-12-11）；Owner-directed；
未 commit/push/publish；Gate 不变。*
