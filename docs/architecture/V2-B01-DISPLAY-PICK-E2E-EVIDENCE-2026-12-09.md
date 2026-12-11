# V2-B01 显示/拾取真栈 e2e 证据（2026-12-09）

> 状态：**Evidence record（S0/S1/S2 范围）；不是能力 full、不是 1:1、不是 Gate/Stage/
> release 证据。** 默认 off；未产品启用。
> 依据：`AIRR-P1A-V2-DISPLAY-PICK-2026-12-08.md`（Owner 条件批准）、
> `V2-DISPLAY-PICK-PLAN-2026-12-08.md`、`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。**

---

## 1. 测试与运行

- Spec：`luban-cad/apps/web/e2e/sketch-v2-display.spec.ts`
- Config：`luban-cad/apps/web/playwright.sketch-v2-display.config.ts`
- Runner：`scripts/e2e-sketch-v2-display.ps1`
- 隔离栈：私有 harness（类别级；不写路径）；fresh volumes；测试后已停止并
  `compose down -v`，live 容器未动。
- Web：独立 Vite `127.0.0.1:15313`，`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=off`、`VITE_E2E_HOOKS=true`。
- MS flags（脱敏）：`RPC_V2_FIELDS_MODE=enforce`、`RPC_SKETCH_V2_MODE=enforce`、
  `SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、
  `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`、
  `SESSION_ISOLATION_MODE=enforce`、`SESSION_BRIEFCASE_LAYOUT=per-session`。
- Fixture：真实 LubanCAD 1.0.5 `.bim`（C13 greenfield v2 草图，line/circle/arc/conic），
  真实特征树进入 v2 草图。

## 2. 结果

- 连续三次运行均 **2 passed / 0 failed / 0 skipped / 0 flaky**；测试本体约 16s，
  含 fixture 上传/seed/reopen 总时长约 22s。
- 最终统计 JSON：`expected=2, skipped=0, unexpected=0, flaky=0`。
- 原始证据在临时目录（`sketch-v2-display-e2e-*`），公共仓不落截图/原始日志；
  公共记录只用脱敏结果。

## 3. 覆盖项

- 显示：`data-curve-count=4`、`data-vertex-count=9`、`data-issue-count=0`；
  readout `arc:1,circle:1,conic:1,line:1`；conic 由 shared `sampleConic` 显示。
- 拾取：生产 `SketchV2EntityPicker` 真实 pointer 命中 line/circle/arc/conic
  四条曲线，稳定服务端 `lbid_`；conic（v1 DTO 无法表达）可拾取。
- 顶点：conic start 顶点拾取返回稳定 `vertexId`；`readSketchV2ToolSelection`
  投影 shared `PersistentRef`（`sketchEntity` + `sketchVertex`）。
- v1 隔离：v2 active 时 v1 `sketch-entity-picker`/annotations/constraints overlay/
  status readout/region fills/dimension label 均未挂载。
- 零写：pick 前后 ECSql（Sketch 行、SketchDesign aspect、CommandJournal/投影、
  Naming、SketchOutputRecord）、`connection.selectionSet`、briefcase txns、
  Hub changeset 列表均不变；RPC spy 无 `applySketchEdit`/`updateSketch`/
  `updateSketchConstraint`/`applyFeatureOp`。
- 失败：非法 frame → 0 曲线/顶点 + `invalid-frame`；`text`/`fitSpline` → 0 伪曲线
  （fitSpline 仅 fit-point 顶点）+ `unsupported-entity`；错误 sketch id →
  `sketch/not-v2`，无伪设计。

## 4. 边界（必须保留）

- 真实树双击同时打开 v1 `SketchDialog`；测试用 E2E store `closeDialog` 只关对话框、
  保持草图模式。该对话框不属于 B01 显示/拾取路径。
- 点击位置由生产显示采样 + `hitTestSketchV2` 选择 curve-only 点，命中/选择仍是
  真实 pointer 与生产 picker。
- 选择 overlay 的 `data-selected-v2` 前缀显示 `entity:`（非 `curve:`），身份按
  稳定 `lbid_` 匹配，不影响身份。
- 失败/未知 kind/设计读失败是页面内模块探针 + 一条真实 RPC 负路径，不是 UI
  失败态。
- 未跑：off 模式真栈回归、solved/Region/DOF、glyph/尺寸、工具/编辑/C13-W1/K10。
- 未产品启用；`sketchConic`/`sketchNormal` 仍 gated；默认 off。

## 5. 结论

在 S0/S1/S2 范围内，v2 design nominal 显示与稳定 ID 拾取已通过隔离真栈
（2/2，连续三次）。**不宣称** solved/Region/DOF、glyph/尺寸、C13/K10 工具、
编辑、full/1:1 或 release。
