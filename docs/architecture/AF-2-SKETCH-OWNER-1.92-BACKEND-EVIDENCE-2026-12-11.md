# AF-2 Sketch Owner 1.92 Backend 映射证据（2026-12-11）

> **状态：Owner-directed default-off 实现证据（类别级报告值；非产品证据、
> 非签署记录、非发布/启用；私有仓不可由公共仓独立复现）。**
> CCB-20261211-003（1.92 + 私有 1.0.7）已于 2026-12-11 由 `chenjinxian`
> 按 X-37 签署；仍未发布、未产品启用、未迁移/回填。
>
> 依据：[`AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md`](./AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md)、
> [`AF-2-SKETCH-OWNER-1.92-GAP-OWNER-DECISION-2026-12-11.md`](./AF-2-SKETCH-OWNER-1.92-GAP-OWNER-DECISION-2026-12-11.md)、
> [`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 实现范围（类别级）

- 私有 **1.0.7 additive schema**（1.0.6 不变）：
  - `HistorySketchRowProjection`（Sketch 持有）：rowId/kind/status/
    historyPosition/sketchId/sketchRevision/designHash/outputRevision/
    ports/outputs/inputs/suppression/rollback/fault/pending/updatedAt；
  - `HistorySketchProjectionState`（DefinitionPartition 持有）：
    combinedRowsHash/rowCount/sketchRowCount/featurePositions/featureInputs；
  - 新 owning relationships；无迁移/回填。
- **Flag**：`HISTORY_SKETCH_OWNER_READ_MODE=off|on`（缺省 off；非法值
  startup fail-closed）；on 需 `HISTORY_PROJECTION_MODE=on` 与显式 1.0.7
  目标。
- **身份**：持久 v2 `sketchId`；不新分配/不 stableId 映射/不
  `NamingMigration`。
- **输出/端口**：持久 `SketchOutputRecord` → regions/curves/wires/points、
  kind region/curve/wire/point、role `additional`、cardinality `{0,null}`。
- **输入边**：持久 v2 params → `regionRefs`/`sectionRefs`/
  `profileRegionRefs`（regions）、`positionRefsV2`（points）、
  `pathRefV2`（curves）；显式 `expectedOutputRevision`/`sourceRegionRef`。
  `endVertexRefV2` 未映射并 fail-closed。
- **顺序（D-GAP-3）**：canonical `historyPosition` **仅在投影写入时一次性
  分配并持久化**（持久 `Feature.orderKey` + 既有 OpLog 派生 sketch
  orderKey）；读路径只读持久值，**不读 orderKey、不重排、不合成位置**；
  仅做陈旧性校验（输出 pin/ports/inputs 与持久 state 对比），不一致
  fail-closed。旧文档无 1.0.7 投影 → V2 fail-closed，无回填。
- **revision/journal/rowsHash**：非 undoable ledger/CommandJournal；
  `combinedRowsHash` 覆盖 feature+sketch canonical rows；native undo/redo
  回退/恢复行/state，但 revision 单调追加（rev1→rev2→undo rev3→redo
  rev4；rowsHash A/B/A）。
- **V1/V2 条件**：flag off → 现有 V1 逐字不变；on 且无 canonical v2
  sketch → V1；on 且 1.0.7 投影完整 → `history-tree-read/2` +
  `map-history-sketch-owner/1`。1.91 声明客户端不得收 V2（既有
  `IncompatibleVersion` 135168；无新 wire code）；1.92+ 才返回 V2。
- **fail-closed**：缺 output/sketchId/state/aspect、重复 sketchId、pin
  过期、端口/输入不一致、同一 sketch canonical+legacy。

## 2. 证据（类别级报告值）

| 等级 | 证据 | 结果 |
|---|---|---|
| E0 | 新进程 tsc | **exit 0 / 0 errors**（语言服务报错为过期索引） |
| E1 | 私有定向 | **9 files / 93 tests passed / 0 failed** |
| E1 | 私有全量 | **390 files passed / 1 skipped；4847 passed / 1 expected fail / 24 skipped / 0 failed** |
| E3 | 隔离真栈 V2 | **42 checks / 0 failures**：1.92 V2 canonical sketch + region port + feature region edge + base/hash；1.91 V2 拒绝；旧方法/1.90 getFeatureTree/ACL/零写/Hub head 全通过 |
| 证据 | 私有 canary `af2-sketch-owner-192-20261211` | README/JSON/manifest 自检 PASS |

## 3. 限制 / 未证明

- 真栈为合成单 sketch/单 region/单 feature；`endVertexRefV2` 未映射；
  多 sketch/多输出未验证。
- V2 仅对显式 1.0.7 projection 成立；旧 1.0.6/legacy 文档不回填、V2
  fail-closed。
- 私有 1.0.7 ADR 为 Owner-directed implementation；private schema
  review、CCB/ARB 签字仍待；未正式冻结。
- 未改 shared/公共契约/RPC 方法/interfaceVersion（shared 1.92 已在
  导出波次完成）；未产品启用/发布/迁移/回填。
- 未宣称完整 1.90 web 应用；旧方法面/1.90 client 仅按声明版本验证。

## 4. 不宣称

- 不宣称 1.92/1.0.7 已冻结/已签/已发布/已产品启用。
- 不宣称 sketch owner/typed rows 已产品可用或完整覆盖。
- 不宣称回填/迁移/多输出/variable canonical 行已实现。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

*AF-2 Sketch Owner 1.92 Backend 映射证据（类别级，2026-12-11）；default
off；未 commit/push/publish；Gate 不变。*
