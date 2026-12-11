# AF-2 Sketch Owner 1.92 Gap Owner 决策（2026-12-11）

> **状态：Owner decision record（2026-12-11）。不是 CCB/ARB 签字、不是
> 发布/产品启用、不是迁移/回填授权、不是 Gate/Stage 变化。**
>
> 背景：私有 backend 1.92 映射实现前发现 shared 1.92 V2 结果与私有投影
> 承载存在硬缺口：
> 1. `HistorySketchTreeReadResultV192` 仅有 `{schemaVersion, contractVersion,
>    rows, order}`，缺 `base`（revision/journalSeq/rowsHash）/`legacyRows`/
>    `deferredRows`/`diagnostics`/`display`/`source`；
> 2. 私有 1.0.6 投影只锚定 Feature 行，没有 sketch 行/持久
>    `historyPosition`；读时合成顺序违反 AIRR。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 决策

| ID | 决策 | 说明 |
|---|---|---|
| **D-GAP-1** | **补全 shared 1.92 V2 读结果 envelope**：在 `HistorySketchTreeReadResultV192` 增加 `base`（`map-history-preview-base/1`：revision/journalSeq/rowsHash）、`legacyRows`、`deferredRows`、`diagnostics`、`display`、`source`，与 V1 envelope 对齐；`rows`/`order`/`contractVersion` 保持 | 仍属 1.92 列车，不二次 bump；旧 1.91 V1 不变；V2 成为 V1 的超集（增加 sketch-owner 行/端口） |
| **D-GAP-2** | 授权私有 **1.0.7 additive schema**：为 canonical sketch 行/端口/input 与持久 `historyPosition` 增加投影承载；default off；无回填/迁移 | 私有 ADR/CCB 记录；旧 1.0.6 文档无投影 → fail-closed；不改公共契约 |
| **D-GAP-3** | **禁止读时顺序合成**：不得用 `orderKey`/OpLog 派生顺序冒充 canonical `historyPosition`；无 1.0.7 投影的文档 fail-closed | 符合 AIRR D-SK-2/D-SK-9；不伪造 base/rowsHash |
| **D-GAP-4** | mixed 语义：V2 可同时含 canonical feature/sketch 行 + 显式 legacy v1 sketch 行/诊断；同一草图不得 canonical+legacy 双表示 | 依赖 D-GAP-1 的 `legacyRows`/`diagnostics`/`source` |
| **D-GAP-5** | 失败/版本：1.91 客户端不得收 V2（R2 variant 规则 `schemaVersion=history-tree-read/2` min 1.92）；无投影/缺 sketch 输出/重复 sketchId 等 fail-closed；不新增公共错误码（沿用既有或私有诊断） | 新公共码另走 CCB |

## 2. 授权与边界

- 授权：补全 shared V2 envelope（同一 1.92 列车）；私有 1.0.7 additive
  schema ADR/projection/读门控；私有/隔离真栈 default-off 证据。
- 不授权：产品启用/发布、回填/迁移、读时顺序合成、stableId 映射、
  v1 草图 canonical 化、variable/多输出求值器、第二棵树/执行器。
- 1.92 web 必须配 1.92 backend；未重建 live 栈前不得用新 web 对旧
  1.91 backend。
- CCB-20261211-003 仍 Proposed / Owner-directed；正式 CCB/ARB 签字另行
  记录；本文件不替代签字。

## 3. 不宣称

- 不宣称 1.92/1.0.7 已冻结/已签/已发布/已启用。
- 不宣称 sketch owner/typed rows 已产品可用或真栈证明。
- 不宣称回填/迁移/多输出/variable canonical 行已实现。
- 不宣称 Gate/Stage/release/能力 full 变化。

---

*AF-2 Sketch Owner 1.92 Gap Owner 决策（2026-12-11）；default off/test-only；
未 commit/push/publish；Gate 不变。*
