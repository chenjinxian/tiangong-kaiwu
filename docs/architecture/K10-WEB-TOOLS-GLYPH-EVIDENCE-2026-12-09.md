# K10 v2 fitSpline/Normal web 工具与 glyph 证据（2026-12-09）

> 状态：**Default-off web/viewer implementation evidence；不是产品注册、不是
> capability 翻转、不是 K10 完成、不是真栈/native/1:1 证据。**
> 工具未注册、`sketchNormal` 仍 gated；私有 v2 求解默认 off；未 commit/push。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。

---

## 1. 工具

| toolId | 状态 | 行为 |
|---|---|---|
| `Sketch.FitSpline` | 未注册、无 ribbon 入口、默认 off | 多点 fitSpline 创建：click 添加 fit points，双击/右键完成（≥2）；Dynamics 预览只用 shared `buildFitSplineA1`/`sampleFitSplineA1`；一次 v2 `applyV2Edit` 单 `createEntity fitSpline`（open natural）；服务端 idMap；取消/失败零写；非法/重复/closed/one-sided/singular fail-closed |
| `Sketch.Constraint.Normal` | 现有 ribbon 入口但工具未注册；`sketchNormal:gated` | 只接受恰一 line + 一 fitSpline（顺序不限）；端点关系必须显式共享 vertex 或精确 `coincident`；切向用 shared A1 analytic tangent；一次 `createConstraint normal`；无 v1 DTO；失败零写 |
| glyph | viewer `normal` kind，独立 curve+normal-ray 符号 | 仅当共享端点/精确切向分析成功时显示；不复制 perpendicular；显示-only，无 pick/write/undo 权威 |

## 2. 验证

- 新增 web targeted：**88/88 PASS**（fitSpline logic 14、Normal logic 27、
  v2 glyph 11、FitSpline tool 15、Normal tool 21）。
- viewer full：**20 files / 218 tests PASS**；glyph 9/9（含 normal vs
  perpendicular draw-call distinctness）。
- web full（agent 记录）：**221 files / 3748 tests PASS**；tsc/typecheck:e2e/
  build/lint PASS。
- **natural N>2**：web Normal 已改用 shared A1 `fitSplineA1EndpointTangent`/
  exact weights（N=3/4 测试含 ghost/commit/glyph）；仍拒绝 closed/one-sided/
  zero derivative/duplicate/非有限/singular，不用 chord/相邻点。
- **真栈 e2e NOT RUN**：backend v2 solver 默认仍不启用 fitSpline/normal，
  无真实 pointer/Dynamics 证据；本证据仅 web/viewer unit。

## 3. 边界

- 无共享契约/parser/RPC 变更；viewer dist 因新 glyph 已重建。
- 无工具注册/capability flip/ribbon 入口（FitSpline 无入口；Normal 仍 gated）。
- 无 shared-vertex/merge 新 op；端点关系复用现有 identity/lineage。
- natural N>2 的 web tangent/ghost/glyph 已接线，但私有 solver 方程仅 unit
  conformance，未真栈执行；FitSpline 工具当前只创建 natural（无 derivative UI）。
- 不宣称 K10 完成、Normal 可用、1:1、full 或产品启用。
