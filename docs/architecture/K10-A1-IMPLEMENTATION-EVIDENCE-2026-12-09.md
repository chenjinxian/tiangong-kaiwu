# K10 A1 fitSpline + Normal 第一实现切片证据（2026-12-09）

> 状态：**Default-off implementation evidence（shared + 私有 modeling-server）；
> 不是 ADR 批准、不是 capability 启用、不是产品/真栈/native 证据、不是 K10
> 完成或 1:1。** K10 仍 gated；生产 dispatcher/factory 未启用该切片。
> 未 commit/push。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 范围

按 Owner 最优路线（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`），实现 通用 N 点
fitSpline 的 **A1 第一切片**：

- cubic C2 interpolating spline；
- uniform knots `u_i=i/(N-1)`；
- open only；无导数 = natural，双端导数 = clamped；
- `dC/du` 定义在 `[0,1]`；`closed`/单侧或零导数/相邻重复/非有限/不足点/奇异
  系统 fail-closed；
- deterministic sampler（8 samples/span），O(N) Thomas build；
- capability descriptor `fit-spline-a1-v1`：degree 3、uniform、natural/clamped、
  closed unsupported、min 2/max 4096、`productEnabled:false`、
  `capabilityStatus:"gated"`、`solverMapping:"default-off"`。

私有 mapping：

- 每个唯一 `fitPoint[i]` 映射为一个 legacy point；无 legacy curve entity；
- solved geometry 由 solved fit points + shared evaluator 重建；
- 每 fitPoint vertex 恰好一行 solved vertex；deterministic entity/constraint
  lineage；shared vertex IDs 在本切片拒绝；
- **Normal**：clamped 用 authored `C'(0)/C'(1)` + fixed helper line + exact
  perpendicular；natural N=2 用精确 `P1-P0`；**natural N>2 已实现 exact
  v2-native 解析方程**：`(freeLinePoint-sharedLinePoint)·Σw[i]fitPoint[i]`，
  Jacobian `∂/∂free=+T`、`∂/∂shared=-T`、`∂/∂fitPoint[i]=w[i](free-shared)`，
  对线自由端点做确定性、保长的最近垂线旋转；不向 legacy worker 发 Normal 行，
  在 result mapping 应用方程并减 DOF。方向/位置耦合的 line 情形显式
  `normalNaturalLineCoupledToConstraints` fail-closed（不静默近似）。
- 端点关系要求显式 coincidence；缺失/歧义 fail-closed。
- clamped helper fixed constraints 延后到 user/origin constraints 之后；若没有
  user/origin anchor，legacy auto-anchor 可能选中 helper point，改变报告 DOF
  但不改变方程/曲线（代码/测试记录）。

## 2. 验证

| 范围 | 结果 |
|---|---|
| shared 新增 | 28/28 PASS；full **54 files / 1872 tests PASS**；build/lint PASS |
| 私有新增 | 23/23 PASS；natural N>2 追加 5 files / **90 tests PASS**（含 finite-difference Jacobian/DOF/zero-write） |
| 私有 affected sketch suite | 10 files / 198 tests PASS |
| 私有 feature/solver-port | 55/55 PASS |
| 私有全量 | 361 passed + 1 skipped files；**4421 passed + 1 expected fail + 24 skipped，0 failed**；tsc/eslint PASS（2026-12-09 stale test/1.90 pin 清理后） |
| web | build PASS；typecheck:e2e PASS；fitSpline display/pick 后 full **216 files / 3660 tests PASS** |
| freeze | 1.90.0 列车后 contract/modeling/RPC-validator freeze PASS；bundle `--mode ci` PASS（dirty warning），`--mode release` 仍因 dirty tree FAIL |

## 2.1 v2 fitSpline nominal display/pick（2026-12-09）

- `sketch-v2-display.ts` 已把 open A1 fitSpline 加入 `CURVE_KINDS`，用 shared
  `buildFitSplineA1` + `sampleFitSplineA1`（8 segments/span）生成确定性 nominal
  曲线；fit-point 顶点仍来自 vertex rows；closed/one-sided/duplicate/non-finite/
  singular 等只显示顶点 + stable issue，绝不画假曲线。
- 生产 `SketchV2EntityPicker`/hit-test/selection 对 fitSpline 曲线与 fit-point
  顶点按稳定 `lbid_` 拾取，`PersistentRef` 映射复用既有 `sketchEntity`/
  `sketchVertex`；无 viewer 源码改动、无 drag/写。
- 验证：display/pick/picker/selection 4 files / **31 tests PASS**；web full
  **216 files / 3660 tests PASS**；tsc/typecheck:e2e/build/lint PASS。
- **真栈 fitSpline display/pick 未运行**（B01 fixture 无 fitSpline）；spec probe
  已更新，需后续专用 fixture/隔离栈证据。
- 仍无 fitSpline 创建/编辑工具、Normal 工具/glyph、Region/profile 消费；默认
  off、capability gated。

## 2.2 worker conformance 与隔离真栈（2026-12-09）

- **test-only 开关**：私有 solver 端口新增 `SKETCH_V2_FIT_SPLINE_A1`（`off|on`，
  缺省/空白=off，非法值抛 `RangeError`）与显式 `fitSplineA1` 端口 option；
  生产默认不变，仅显式 `on` 时到达 dispatcher。无 worker/native/shared 协议变更、
  无 capability 翻转、无工具注册。
- **真实 worker conformance**：新测试使用生产工厂 + 真实 `SolverWorkerHost` +
  tsx worker + native `slvs.node` + 真实 `SketchDesignPersistence`（StandaloneDb），
  **8/8 PASS**（主会话独立复跑 8/8）：natural N>2 / N=2 / clamped
  `status=solved`、`DOF=0`、垂直残差（cosine ≤1e-8；N>2 analytic ≤1e-9）、
  每 `fitPoint[i]` 恰一行、A1 derived curve 精确、output re-solve fail-closed
  （`sketch/output-unsupported-entity`，零 record）、四类失败零写、undo+redo、
  cold reopen、flag-off 拒收。
- **隔离真栈**（Hub/MS/Azurite/WA，私有 canary harness；独立 292xx 端口；跑完
  已停止）：**63 checks / 0 failures**。服务 flags：
  `RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
  `SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_FIT_SPLINE_A1=on`（test-only）、
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（test-only）、v1.05/naming v2。
  覆盖：RPC 创建 open fitSpline + 显式 coincident line + Normal（natural N>2 /
  clamped / N=2）；不伪造 `SketchOutputRecord`；closed/one-sided/degenerate/
  耦合 line 四类零写（design head + BIS design aspect + output 不变）；
  one undo（rev 4→3）+ redo（3→4，分组）；cold reopen byte-consistent。
- 私有 `tsc --noEmit`/ESLint PASS；dispatcher 工厂开关 2/2、整个 dispatcher
  文件 PASS。
- 集成清理：私有 `SketchDesignPersistence.solverPort.test.ts` 中一个过期断言
  仍期待 conic entity-level 约束到达 solver port；shared strict parser 现已
  更早以 `sketch/unsupported-binding`（reason `conicEntityConstraintUnsupported`）
  fail-closed。测试已改为断言该更早门 + 零写 + worker 未收到候选（12/12 PASS）。
- **未跑**：public web pointer/display 真栈 e2e、web UI undo/cold reopen、
  capability/CCB/产品启用；fitSpline profile/output 仍诚实 fail-closed。

## 3. 契约/默认边界

- **无** RPC/DTO/schema/geometry-key/`paramsVersion`/`interfaceVersion` 变更；
  shared exports additive；solver-neutral IR 已可携带 fitSpline；无 native/
  worker 协议变更。
- 生产 dispatcher 只在显式 `fitSplineA1` option（默认 false）下工作；工厂未启用；
  capability 未翻转；无 web 工具/显示。
- K10/ADR 仍 Draft/Pending；本切片不构成批准或产品启用。

## 4. 仍待完成

1. **natural N>2 Normal** 的 exact v2-native 方程/Jacobian 已实现；但方向/位置
   耦合的 line 仍需 worker/native 非线性系统才能参与；当前显式 fail-closed。
2. A2（persisted/chord parameterization）与 Onshape 高保真参数化/live 证据。
3. worker capability handshake；共享/worker 身份/limit 语义（worker 实机
   conformance 已完成）。
4. shared-vertex 端点/lineage（依赖 C13 Region 切片）。
5. public web 真栈 pointer/display/UI undo/cold reopen e2e（RPC 真栈链路与
   web 工具/glyph 单测已完成）。
6. ADR/CCB/版本列车、配对发布、回滚；产品启用前保持 gated/default-off。
7. shared/private 全量发布证据与 clean bundle。

**不宣称 fitSpline/Normal 已实现为产品能力、K10 完成、1:1 或 full。**

---

## 5. 2026-12-09 spanIndex correction（A1 evaluator 缺陷修复；Appending，不改写历史）

> 本小节是 A2 切片期间发现并经主会话独立复现的 **A1 evaluator 缺陷修复记录**。
> 它修正 §2 中“deterministic sampler/evaluator”证据的适用范围，但不改写历史
> 结论；§1–§4 的其余内容仍按当时状态保留。

### 5.1 缺陷

`fit-spline-a1.ts` 的 `spanIndex` 使用：

```ts
const lastSpan = knots.length - 2;
const scaled = u * lastSpan;   // 错的缩放：应为 u * (knots.length - 1)
```

对 N>2，knots 之间的 `u` 会落到相邻 span（或外推相邻三次式），导致
`evaluateFitSplineA1`/`sampleFitSplineA1` 在曲线中段取到错误点。knot 样本、
二阶导、端点切向与 Normal 权重/方程不受影响（插值系统本身正确）。主会话
独立复现：N=4 均匀 knots、`u=0.4` 时 API 取 span 0（应为 span 1），
y=1.696 vs 正确 1.728。插值点/端点不暴露此 bug，曲线中段与采样错误。

### 5.2 修复

- `spanIndex` 改为与实际 knots 的**二分查找**（与 A2 相同）：
  `u >= knots[lastSpan+1]` 保留末端 clamp；`u=0` 返回 0；内部 knot 选择右侧
  span（C2 连续，knot 处点/导数/二阶导不受影响）。
- **未改** A1 semantics version（`fit-spline-a1-v1`）、descriptor、导出面、
  参数化/端点条件/采样密度；仅修正 span 选择。
- 新增 shared 回归测试（`fit-spline-a1.test.ts`）：
  - N=4 非共线 `[(0,0),(1,2),(2,1),(3,0)]`：`u=0.4` 对正确 span 1 的局部
    三次式（y=1.992；旧 span 0 为 1.9776），`u=0.7` 对正确 span 2
    （y=0.8658；旧 span 1 为 0.867）；evaluate 与 derivative 同时校验，
    并断言旧 span 公式会产生 >1e-6 差异（防回归）；
  - `sampleFitSplineA1(...,5)` 的 `u=0.4` 样本与正确 span 1 局部三次式一致；
  - N=2/端点/内部 knot 行为不变；内部 knot 左右局部导数一致（C1）。
- A2 parity 测试恢复为**中段 `u` 全量对比**（不再局限于 knots/首跨）。

### 5.3 修复后复跑

| 范围 | 结果 |
|---|---|
| shared A1+A2 目标 | **73/73 PASS**（A1 31 + A2 42；A1 含 3 个新回归） |
| shared 全量 | **60 files / 2071 tests PASS**（原 2068 + 3 回归） |
| shared `tsc`/build/ESLint | PASS |
| 私有 A1 worker conformance | **8/8 PASS**（真实 worker + native + StandaloneDb，修复后复跑） |
| 私有 A2 worker conformance | **8/8 PASS**（同上；A2 使用自有 span，不受 A1 修复影响） |
| 私有 targeted（A1+A2 8 files） | **116/116 PASS** |
| 私有全量（修复后） | **371 passed files + 1 skipped file（372）；4553 passed + 1 expected fail + 24 skipped，0 failed** |

### 5.4 私有全量最终计数

- 修复后私有全量：**371 passed files + 1 skipped file（372）；4553 passed
  + 1 expected fail + 24 skipped，0 failed**。
- 中间一次全量曾出现 `N9SaveGuard` 的 ACIS body 字节比较失败（diff 显示
  `Wed Dec 9 16:51:31` vs `16:51:32` 的 ACIS 时间戳差异），与本修复无关；
  该套件单独复跑 **14/14 PASS**，随后全量复跑 **0 failed**。
- 基线说明：任务书中的 4473 passed 是并发工作前的旧计数；当前树包含其他
  代理新增测试，故最终计数更高。不以旧基线冒充新结果。

### 5.5 影响与不宣称

- A1 evaluator 的中段采样/显示现在与插值曲线一致；A1 Normal 端点/权重、
  solver mapping 的 solved geometry 点、A2 曲线均不受该修复影响（A1
  conformance 8/8 复跑通过）。
- 本修复不改变 A1 语义版本、capability 状态或任何产品默认；K10 仍 gated。
- 不宣称 A1 显示/真栈 e2e 已复跑；public web 显示/拾取与真栈证据仍按
  既有边界处理。
