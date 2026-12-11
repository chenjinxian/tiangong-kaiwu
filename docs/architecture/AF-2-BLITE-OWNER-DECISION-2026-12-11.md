# AF-2 B-lite Owner 决策记录（2026-12-11）

> **状态：Owner decision record（2026-12-11）。不是 CCB/ARB 签字，不是发布
> 批准，不是产品启用，不是 G2 冻结，不是能力 full，不是 Gate/Stage 变化。**
>
> **后续状态（2026-12-11）**：B-lite default-off 实现与 typed/mixed/
> legacy E0/E1/E2/E3 证据已完成（私有 canary；tsc 新进程 exit 0），见
> [`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)；
> 1.0.6 schema 与 revision 语义的 CCB/ARB 已于 2026-12-11 由 `chenjinxian`
> 按 **X-36** 签署（`CCB-20261211-002`）。feature 插入 undo/redo 的
> revision 单调（D-BLITE-3）已通过 StandaloneDb 修复验证
> （revision/journalSeq 2→3→4；rowsHash A→B→A），但未单独在真栈 wire
> 证明；服务侧 JSON ledger 为 interim，正式 ledger/崩溃恢复窗口未完成。
> 仍未发布、未产品启用、未回填/迁移、未 Shipped。
>
> 本文件记录 Owner 2026-12-11 对
> [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
> D-TR-1..10 推荐的批准，并授权在 feature-rich C 测量完成后撰写私有 BIS
> schema ADR 并 **default-off** 实现 B-lite 首切片（feature-only）。该授权
> 不启用产品、不回填/迁移、不接产品树/FeatureTree/store、不发布。
>
> 依据：
> - [`AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`](./AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md)
>   （C 两轮测量完成：首轮 5 夹具 + feature-rich 8 夹具 / 16 checks）
> - [`AF-2-W4-OWNER-DECISION-2026-12-11.md`](./AF-2-W4-OWNER-DECISION-2026-12-11.md)
> - [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)
>   （1.91 Signed/Approved 2026-12-11）
> - [`EXCEPTIONS.md`](./EXCEPTIONS.md) X-35（单人项目治理例外）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品
> 默认写路径。** 本文件不改变任何产品默认；未 commit/push/publish。

---

## 1. Owner 批准内容

Owner 2026-12-11 批准 AIRR 的 D-TR-1..10 推荐，按下表记录；推荐文本以
AIRR 为准，本文件只记录批准与边界：

| ID | Owner 批准的推荐 | 备注 |
|---|---|---|
| **D-TR-1** | C 只做只读测量；**B-lite 持久 canonical 投影**是唯一启用路径；不把读时派生作为启用 | 读时派生只用于 C 诊断 |
| **D-TR-2** | B-lite 首切片 **feature-only**；草图覆盖另立 shared 1.92 additive `SketchId` owner 提案 | 不得在 1.91/`history-tree-read/1` 内静默扩 owner kind |
| **D-TR-3** | 持久唯一正整数 **`historyPosition`**；作用域唯一约束；reorder 同 `EditTxn`；`treeIndex` 只显示 | 不使用 legacy `orderKey` 作为 canonical 顺序 |
| **D-TR-4** | **revision/journalSeq/`rowsHash` 分域**：revision 来自持久 canonical 历史；journalSeq 是 CommandJournal 高水位；`rowsHash` 覆盖 canonical rows；禁止互相代理/伪造 | 禁止 `journalSeq`/`OutputRevision`/changeset index 冒充 revision |
| **D-TR-5** | 新写做**完整投影**；mixed 文档不静默丢弃 legacy 行、显式 supersede 并产生诊断；legacy-only fail-closed | `legacyStableId` 不做推测性匹配 |
| **D-TR-6** | 投影/顺序/revision/journal 与设计 params **同一 `EditTxn`/事务**；undo/redo 同 journaled 路径；失败/取消零写；禁止异步投影 | 不产生“设计已提交、树未更新”或反向不一致 |
| **D-TR-7** | 由**私有 BIS schema ADR** 决定 `HistoryRow` 投影的 element/aspect 承载与 schema 版本；shared 只冻结逻辑 `HistoryRow` 读契约；不复制 params | schema 变更须带旧库 fixture/回读/回滚 |
| **D-TR-8** | **无回填**：B-lite 仅对新写生效；旧文档保持 legacy-only 并 fail-closed；回填/迁移另立 HITL | 读时回填视为隐藏写，禁止 |
| **D-TR-9** | 失败表达沿用已签署三码 `history/read-disabled`、`history/read-unavailable`、`canonical-history-base-unavailable`；**新增 subreason 走 CCB 词表**；保持 success-only + typed RPC error；不返回空树/伪造 rows/base | 不在 B-lite 内暗改 1.91 DTO |
| **D-TR-10** | **默认 off/回滚/证据分级**：B-lite 独立 flag default off；回滚=flag off/删除模块（additive schema forward-fix）；证据按 E0–E4 分级 | 不以 E1/E2 冒充 E3/E4 |

### 1.1 追加裁决（2026-12-11，identity / 混合文档 / revision / definition pin）

> 以下为 Owner 2026-12-11 对 B-lite ADR 暴露的四个实现前决策点的追加裁决；
> 是 Owner 决策，不是 CCB/ARB 签字。身份分配策略与任何公共契约影响仍须
> 按流程独立登记。

| ID | 裁决 | 说明 |
|---|---|---|
| **D-BLITE-1** | **新行经 Naming 分配 `FeatureInstanceId`（含 `cPlane`）**；既有行**零分配、不回填**，保持 fail-closed | B-lite 只在投影写入时为新行通过 Naming 分配 canonical 身份；不得把 `stableId` 当 `FeatureInstanceId`，不得推测映射；既有文档无身份则不可用 |
| **D-BLITE-2** | **混合文档：canonical feature 行 + 显式 legacy sketch 行与诊断**，不静默丢弃；legacy-only 仍 fail-closed | 符合 D-TR-5；legacy 行保留 `LegacyHistoryRowV1`，不升格 canonical，不伪造 sketch owner/端口 |
| **D-BLITE-3** | **revision 单调追加新值（含 undo/redo）**，不回退 | 每次提交 canonical 树变化（含 undo/redo）追加新 revision；配合 journalSeq/`rowsHash` 做 stale 检测与审计；禁止复用旧 revision |
| **D-BLITE-4** | **definition pin 在投影写入时持久**；未知则 fail-closed | 写入时从 feature definition/manifest 持久 `interfaceId` + `definitionVersion`；不得在读时猜测或从 params 临时派生 |

---

## 2. 授权与前置条件

1. **前置**：本授权以 **feature-rich C 测量完成并记录** 为开工前置。
   **2026-12-11 后续：前置已满足**——C 两轮测量完成（feature-rich
   8 夹具 / 16 checks / 0 failures；见 C evidence）。C 证据同时显示
   feature/plane `featureInstanceId` 0/7 等 canonical 身份缺口，B-lite
   私有 ADR 必须先解决 identity 映射，不得合成 owner。
2. **授权范围**：前置满足后，Owner 授权：
   - 撰写**私有 BIS schema ADR**（承载/schema 版本/旧库 fixture/回读/回滚）；
   - 在私有仓 **default-off** 实现 **B-lite 首切片（feature-only）**；
   - 按私有仓 AIRR/测试/证据流程补齐单元/契约/隔离真栈/fixture/负例与回滚
     证据。
3. **明确不授权**：
   - 不启用产品、不改变 v1 默认、不改变 `getHistoryTree` 默认 off；
   - 不回填/迁移旧文档；回填/迁移另立 HITL；
   - 不接产品树/`FeatureTree`/`store.tree`、不形成第二棵树、无用户可见入口；
   - 不发布、不配对发布、不宣称 Shipped；无 release manifest/digest/
     provenance；
   - 不新增第二套执行器/undo 权威/row/port 类型。
4. **CCB/ARB 与公共契约变更**：B-lite 私有 1.0.6 schema/revision 已由
   `chenjinxian` 按 X-36 签署（`CCB-20261211-002`）；任何**公共**
   shared/RPC/schema/错误码/导出面变更（包括新增 subreason、1.92 sketch
   owner、新的读 schema 版本）仍必须另行 CCB/ARB 记录。
5. **证据诚实**：B-lite 不得用 E1 workspace 单测或 E2 私有定向冒充 E3 隔离
   真栈/E4 产品发布证据；C 的测量报告仍只是测量，不是产品证据。

---

## 3. 边界与不宣称

- 不宣称本文件是 CCB/ARB 签字、AIRR 正式批准、接口冻结、实现完成或证据。
- 不宣称 B-lite 已产品启用/已发布/已 Shipped；仅宣称 default-off 实现与
  typed/mixed/legacy E0–E3 证据已完成。不宣称 typed canonical rows/
  `deferredRows`/`legacyRows`/可计算 base 已产品可用。
- 不宣称 D-BLITE-3 已在真栈 wire 的 feature 插入 undo/redo 下单独证明；
  仅 StandaloneDb 序列 2→3→4 已验证，interim ledger/崩溃恢复窗口未完成。
- 不宣称 1.91 已发布、已产品启用、G2 已冻结或能力 full；1.91 的 CCB/ARB
  签署另见 [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)，
  且不等于 release/启用。
- 不宣称 C 已证明 canonical 身份/owner 完整；feature-rich 测量显示
  feature/plane `featureInstanceId` 0/7、output owner 非 canonical、
  sketch owner 0/10 等缺口，B-lite ADR 必须先解决 identity 映射。
- 不宣称 IT-1/IT-2/IT-3 已全量解决；草图 canonical owner、orderKey 读时
  归一化、placeholder base 均未批准。B-lite 的 feature-only 身份/顺序/
  revision 由 D-BLITE-1..4 与 X-36 覆盖，legacy sketch 仅显式 legacy 行。
- 不宣称旧文档可读 canonical rows；无回填，旧文档保持 fail-closed。
- 不改变 Gate/Stage：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 仍是产品默认写路径。**

---

## 4. 关联

- AIRR（D-TR-1..10）：[`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
- C 首轮测量证据：[`AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`](./AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md)
- W4 Owner 决策：[`AF-2-W4-OWNER-DECISION-2026-12-11.md`](./AF-2-W4-OWNER-DECISION-2026-12-11.md)
- 1.91 CCB/ARB 决策记录：[`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)
- 单人项目治理例外：[`EXCEPTIONS.md`](./EXCEPTIONS.md) X-35
- 契约变更板：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) CCB-20261211-001
- 规则：[`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md)

---

*AF-2 B-lite Owner 决策记录（2026-12-11）；Owner 批准 AIRR D-TR-1..10 推荐
与 D-BLITE-1..4 追加裁决；feature-rich C 测量前置已满足，B-lite default-off
实现与 E0/E1/E2/E3 证据已完成（见 AF-2-BLITE-IMPLEMENTATION-EVIDENCE）；
1.0.6 schema/revision 已由 chenjinxian 按 X-36 签署（CCB-20261211-002）。
不是发布/产品启用/G2 冻结/能力 full；未 commit/push/publish；Gate 不变。*
