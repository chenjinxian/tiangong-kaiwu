# AF-2 Sketch Owner 1.92 导出证据（2026-12-11）

> **状态：public 1.92 additive 导出证据（工作树；非产品证据、非签署记录、
> 非发布/启用）。** CCB-20261211-003 已于 2026-12-11 由 `chenjinxian`
> 按 X-37 签署（CCB Approver + ARB）；仍未发布、未产品启用、未迁移/回填。
>
> 依据：[`AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md`](./AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md)、
> [`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)、
> [`AF-2-SKETCH-OWNER-1.92-INTERNAL-EVIDENCE-2026-12-11.md`](./AF-2-SKETCH-OWNER-1.92-INTERNAL-EVIDENCE-2026-12-11.md)。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 导出范围（工作树）

- `LubanFeatureRpcInterface.interfaceVersion` **1.91.0 → 1.92.0**；
  `getHistoryTree` 返回
  `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`；方法名/
  参数不变；`getFeatureTree` 不变。
- 新导出（显式命名，无 `export *`）：`HistoryRowV192`、
  `HistoryRowInputRefV192`、`HistoryRowOutputRefV192`、
  `SketchOutputRefV1`、`SketchSourceRegionRefV1`、`HistoryPortV192`、
  `HistorySketchTreeReadResultV192` 及严格 parser/validator/常量；
  **不修改** 1.91 `HistoryRow`/`HistoryPortV1`/`HistoryTreeReadResultV1`。
- 独立品牌 `SketchOutputRevision`（不复用 feature `OutputRevision`）。
- 错误码命名空间 `history/sketch-*`（最终词表待 CCB）。
- sketch 端口：owner kind `'sketchId'`、kind region/curve/wire/point、
  cardinality `{0,null}`、无 `main`。
- 新常量 `map-history-sketch-owner/1`、`history-tree-read/2`；
  `history-tree-read/1` 语义不变。

## 2. 版本 / hashes（工作树）

| 项 | 值 |
|---|---|
| contract freeze | `LubanFeatureRpcInterface` **1.92.0**，`sha256:e12ab768dd65…`；`LubanRpcInterface` 1.1.0 不变 |
| modeling freeze | **41 modules**（新增 `history-sketch-owner-v192.ts`；V2 envelope 修正后），`sha256:33b61c222b6d…` |
| contract bundle | `contract-bundle/1`，RPC 1.92.0；`source.dirty=true`（dirtyEntryCount=629）；release 模式拒绝 |
| rpc-validator freeze | 不变 `sha256:b0abdfae…` |
| v1 freeze | 不变，exit 0 |
| feature manifest | anchor 1.92.0，`manifestHash sha256:c68e832007d6…` |
| capability ledger | 126 rows，`sharedInterfaceVersion 1.92.0` |

## 3. 验证（本机复跑/子代理报告）

- shared build（tsc）exit 0；`test:types` exit 0。
- shared 全量 **75 files / 2637 tests**（v192 **64**，含 V2 envelope
  base/deferred/legacy/display/diagnostics/source 正负例）；1.91 旧数据/
  V1 结果逐字兼容；V1 结果喂 V2 parser 稳定拒收；V2 与 V1 envelope
  对齐后 V1/V2 互斥拒收。
- 五个 freeze/bundle checker（非 `--update`）exit 0；bundle 有预期 dirty
  warning。
- `verify-feature-platform-consistency.mjs` PASS；capability ledger verify
  OK。

## 4. Web union 适配（已完成，工作树）

- `useHistoryTreeRead` 按 `schemaVersion === 'history-tree-read/2'`（shared
  常量）判别 V2，走 `validateHistorySketchTreeReadResultV192`；其余一律走
  V1 validator，1.91 语义逐字不变；不按行形状猜测、不升降级。
- V2 结果 summary：rows + `sketchRows`/`sketchPorts` 计数与
  `schemaVersion`，不泄漏行内容；诊断面板不 import store/FeatureTree，
  不渲染第二棵树。
- **V2 envelope 二次适配已完成**：hook 从 V2 读取真实
  `deferredRows`/`legacyRows`/`diagnostics`/`source` 与只读
  `baseRevision`；测试 builder 输入改为 `{base, canonicalRows}`；面板
  只显示计数/标量，不渲染行/第二棵树。
- 验证：hook+面板 **51 tests**、PartStudioPage **92**（合计 143）；
  web 全量 **263 files / 4772 tests**；tsc/lint 通过；off 零 RPC 回归。
- **Backend 1.92/1.0.7 映射已完成（私有仓，default off）**：见
  [`AF-2-SKETCH-OWNER-1.92-BACKEND-EVIDENCE-2026-12-11.md`](./AF-2-SKETCH-OWNER-1.92-BACKEND-EVIDENCE-2026-12-11.md)；
  隔离真栈 V2 **42 checks / 0 failures**（canonical sketch+region port+
  feature edge+base/hash；1.91 V2 拒绝；旧方法/ACL/零写）。限制：单
  sketch/region/feature、`endVertexRefV2` 未映射、旧文档 fail-closed。

## 5. 未完成 / 不宣称

- **私有 backend 1.92 映射**（v2 sketchId/SketchOutputRecord/input/mixed）
  进行中；未跑 1.92 隔离真栈；未配对发布。
- 1.92 web 必须配 1.92 backend；未重建/重启 live 栈前不得用新 web 对旧
  1.91 backend；1.92 backend 可服务 1.91 web 旧方法。
- CCB-20261211-003 仍 Proposed/未签；本导出不是正式 contract freeze、
  不是产品启用、不是发布。
- 无回填/迁移；旧文档仍按 1.91 语义；variable/多输出未实现。
- 不宣称 sketch owner 已产品可用、typed sketch rows 已真栈证明。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

*AF-2 Sketch Owner 1.92 导出证据（工作树，2026-12-11）；未 commit/push/
publish；Gate 不变。*
