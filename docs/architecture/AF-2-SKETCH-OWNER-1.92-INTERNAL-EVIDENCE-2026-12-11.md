# AF-2 Sketch Owner 1.92 Internal 切片证据（2026-12-11）

> **状态：internal/test-only 实现证据（类别级；非导出、非 1.92 契约冻结、
> 非 CCB/ARB 签字、非产品证据、非启用）。**
>
> 依据：[`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)
> （Proposed / Owner-directed default-off）、
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 实现范围

- 新增 shared internal 模块 `history-sketch-owner-v192.ts` 与测试；未修改
  `history-contract.ts`/`history-schema.ts`/`history-ports.ts`/
  `history-tree-read.ts`/`modeling/index.ts`。
- 类型/校验（按 AIRR D-SK-1..11，内部提议）：
  - `HistoryRowV192`：1.91 row + optional `sketchId`（仅 `rowKind='sketch'`）；
    sketch 行恰有 `sketchId` 且禁止 `featureInstanceId`；非 sketch 行携带
    `sketchId` fail-closed；旧数据先走 1.91 shadow 校验，错误码/语义保留。
  - `SketchOutputRefV1 = {scope, sketchId, portId, outputRevision, kind}`；
    1.92 outputs 为 `OutputRef | SketchOutputRefV1` 联合；公共 `OutputRef`
    不改。
  - `HistoryPortV192`：ownerKind `'sketchId'`；固定端口类
    regions/curves/wires/points 与 kind region/curve/wire/point 配对；
    cardinality `{0,null}`；role `additional`；输出/端口 1:1、owner 与行一致。
  - `HistoryRowInputRefV192`：additive `sourceRegionRef`/`sourceCurveId`/
    `sourceVertexId`（互斥）与 `expectedKind`；sketch 源边必须显式
    `expectedOutputRevision`；pin/端口/kind/状态/validity 校验。
  - `sketchId` 全树唯一；legacy `LegacyHistoryRowV1` 不得作为 canonical 行。
  - 版本常量 `map-history-sketch-owner/1`、`history-tree-read/2` 为模块内
    非导出常量。
- **未导出/未 bump**：模块不在 `modeling/index.ts` 与 package root；
  `LubanFeatureRpcInterface.interfaceVersion` 仍为 1.91.0；freeze/bundle
  未更新。

## 2. 证据（本机复跑）

| 项 | 结果 |
|---|---|
| shared build（tsc） | 通过 |
| 定向 vitest | **46/46 passed** |
| shared 全量 `test` | **75 files / 2619 tests passed**（新增 46） |
| eslint（新增文件） | 0 error；全包仍有既有未触碰文件错误 |
| `check-modeling-freeze.mjs` | exit 0；hash 仍 `sha256:211b8151c39b…`（新模块不在冻结面） |
| `check-contract-freeze.mjs` | exit 0；1.91.0 未变 |
| `check-contract-bundle.mjs --mode ci` | exit 0（`source.dirty=true` 警告） |
| barrel/package root | 断言未导出 |

## 3. 与 AIRR 的偏差 / 待 CCB 决策

1. 新错误码采用内部提议命名空间 `history-sketch-owner/*`，未冻结。
2. sketch 输出 revision 复用现有 `OutputRevision` 域，未新建独立品牌
   （AIRR D-SK-8 开放）。
3. sketch 端口 id 采用固定保留名并强制 class↔kind 配对；`main` 规则仍待
   CCB。
4. V2 读结果新增 `contractVersion` 字段承载 `map-history-sketch-owner/1`。
5. 共享层只做结构校验；Region/Curve/Vertex 成员校验与 stored scope 同文档
   校验留给私有投影（D-SK-4）。
6. 1.91 无 owner 的 canonical sketch 行现按 D-SK-5/D-SK-9 拒绝；B-lite
   1.0.6 从未产生 canonical sketch 行，不影响合法 feature/plane/variable。

## 4. 未做 / 不宣称

- **未导出、未 bump 1.92、未改 freeze/bundle**；1.92 不是正式契约/未冻结。
- 未接私有 backend 映射、未跑 StandaloneDb/真栈、无 typed sketch 产品证据。
- 未新增/修改公共错误码词表、端口 `main` 规则、sketch output revision 域；
  这些仍待 CCB/ARB。
- 未产品启用、未迁移/回填、未发布；CCB-20261211-003 仍 Proposed/未签。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

*AF-2 Sketch Owner 1.92 internal 切片证据（2026-12-11）；internal/test-only；
未 commit/push/publish；Gate 不变。*
