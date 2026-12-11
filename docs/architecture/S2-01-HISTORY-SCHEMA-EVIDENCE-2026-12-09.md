# S2-01 历史 schema/ports 共享切片证据（2026-12-09）

> 状态：**Internal shared schema/projection evidence；不是 RPC/产品接口、不是
> 执行器/多输出/树编辑实现、不是 Onshape 1:1、不是 Gate/release 证据。**
> 默认内部模块，不导出到 frozen public modeling surface；未 commit/push。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现

- 新内部模块 `modeling/history-schema.ts`：
  - `HistoryTreeRowV1` 包装 canonical `HistoryRow`（9 kinds/5 states/
    inputs/outputs/rollback/fault/pending），仅增加显示 `treeIndex` 与 `ports`。
  - S2-01 row-kind gate：feature/sketch/plane/variable 支持；其余 5 kinds 显式
    deferred/unsupported（catalog 仍保留 9 类）。
  - feature-owned ports：`{featureId,featureIdKind,portId,revision,kind,
    cardinality,role}`，与 canonical outputs 1:1；owner/kind/revision 精确；
    `main` 至多一个；跨 row 单生产者；单输出 row 必须投影 `main`。
  - `treeIndex` 仅显示投影，可与 `historyPosition` 不同/重复；不是身份/执行顺序。
  - legacy `main` 合成 helper；synthetic revision 1 只读、不持久。
  - legacy `FeatureTreeEntry` 投影：仅当 orderKey 全有限且互异时映射唯一位次；
    否则整体 `legacy-unresolved` + reason（duplicate/invalid/missing identity/
    duplicate owner/unsupported kind/invalid treeIndex/invalid entry）。身份只取
    `featureInstanceId` 或 v1.87+ `stableId`，绝不取 `FeatureTreeEntry.id`/数组
    下标/orderKey/位置。
  - 纯函数、无写入、无输入 mutation。

## 2. 验证

- 新 suite：**32/32 PASS**；shared full **55 files / 1914 tests PASS**；
  test-typecheck/build PASS；scoped lint PASS。
- 未改 RPC/interfaceVersion/modeling freeze/contract bundle；modeling freeze
  仍 PASS（模块在 frozen surface 之外）。
- full shared lint 仍有无关既存 `sketch-v2.test.ts` no-shadow 错误（非本切片）。

## 3. 仍阻塞

- S2-02 多输出执行/port binds/Split/Mirror；S2-03 insert/delete/reorder/
  rollback/Final/paused；S2-04 suppression/fault；S2-05 preview/commit plan；
  S2-06 undo group/opId/receipts。
- BIS 持久化/迁移 ADR、StandaloneDb/真栈 e2e、Onshape live 1:1、任何未来
  导出/promotion 的 CCB。
- **不宣称历史编辑/多输出产品行为、S2 完成或 1:1。**
