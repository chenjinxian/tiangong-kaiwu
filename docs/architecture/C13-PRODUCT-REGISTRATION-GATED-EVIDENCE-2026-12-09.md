# C13 产品注册 build-time 门证据（gated registration，2026-12-09）

> 状态：**实现与单测证据；不是 ADR/AIRR、不是 CCB/Owner 签字、不是产品启用、
> 不是能力 full、不是 1:1、不是真栈产品 UI 证据、不是 Gate/Stage/release 证据。**
> 授权：Owner 2026-12-09 决策 `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`
> §1“C13 产品注册”选择 **B（条件）**——先以 build-time
> `VITE_SKETCH_V2_EDITOR=enforce` 门注册；capability 在 C 条件满足前仍 gated；
> C（能力启用）作为目标，待 rho/Region/约束/证据/CCB 完成。
>
> 本文件记录的是 **gated registration（条件注册）**，不是产品启用、不是 CCB、
> 不是 C13 完成。默认 Vite 构建（无 env）不注册 `Sketch.Conic`。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 实现摘要

| 项 | 结果 |
|---|---|
| 注册路径 | **单一**：仍由 `registerSketchTools()`（`SketchCreateTool.ts`）编排；未新建第二套注册表/工具族 |
| 注册门 | `shouldRegisterSketchConicTool(editorMode, v2Mode)`：`editorMode === 'enforce'` **且** `v2Mode !== 'off'` |
| env 来源 | `resolveSketchV2EditorMode()`（`VITE_SKETCH_V2_EDITOR`，缺省/非法→off）与 `resolveSketchV2Mode()`（`VITE_SKETCH_V2_MODE`，缺省/非法→off）——构建期 Vite env，调用时求值 |
| 默认构建 | 无 env → 不注册；注册面仍为既有 13 个草图绘制工具 |
| enforce + v2≠off | 注册 `Sketch.Conic`（末位），共 14 个；注册类身份唯一 |
| 编辑器 shadow/off/缺省/非法 | 不注册 |
| v2 mode off/非法 | 不注册 |
| 幂等 | 保留模块级 `sketchToolsRegistered` flag；重复调用不重复注册（单测覆盖） |
| capability | `TOOL_CAPABILITIES.sketchConic` 静态保持 `gated`；未改 ribbon 能力投影、未翻 full |
| 工具自身前置门 | 未改动：`VITE_SKETCH_V2_MODE≠off`、`VITE_SKETCH_V2_EDITOR=enforce`、活动 v2 design、平面坐标架、写目标 pin；失败 fail-closed 零写 |
| K10 | `Sketch.FitSpline` / `Sketch.Constraint.Normal` **未注册**（不在本任务范围，单测断言负例） |
| 后端/RPC/契约/one-undo | 未改；`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认仍 off |

实现位置：

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
  - 新增 `shouldRegisterSketchConicTool()`（纯函数，默认参数取两个 env resolver 的生效模式）；
  - `registerSketchTools()` 末尾条件调用 `IModelApp.tools.register(SketchConicTool)`；
  - 其余 13 个工具的注册顺序/集合不变。
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchConicTool.ts`、
  `sketch-conic-logic.ts`：仅头注更新（不再宣称“不注册”），运行逻辑未改。
- `luban-cad/apps/web/e2e/sketch-v2-conic-tool.spec.ts`：真栈 e2e 从
  “test-only 页面内注册 + 断言未注册”改为“产品 build-time 条件注册”口径——
  enforce 构建下断言产品注册已生效（poll）、capability 仍 gated、动态 import
  Vite dev 源仅用于 instrument（若产品未注册才补注册）。**本次未运行该 e2e**
  （见 §5）。

## 2. 单元测试（实际执行）

命令与结果（工作目录 `luban-cad/apps/web`）：

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/SketchConicTool.test.ts` | **1 file passed；37/37 tests PASS** |
| 同一文件 `-t 'build-time 条件注册门' --reporter=verbose` | 注册门 **12/12 PASS**（逐条：纯门矩阵、默认不注册+幂等、enforce+enforce 注册且唯一、enforce+shadow 注册、enforce+v2 off 不注册、enforce+v2 非法不注册、编辑器 shadow/off/缺省/非法不注册、capability 不翻转） |
| `corepack pnpm@10 exec vitest run SketchFitSplineTool.test.ts SketchNormalConstraintTool.test.ts SketchAddConstraintTool.test.ts SketchOffsetTool.test.ts sketch-conic-logic.test.ts` | **5 files passed；116/116 tests PASS** |
| `corepack pnpm@10 exec vitest run PartStudioPage.test.tsx part-studio-structure.test.tsx` | **2 files passed；110/110 tests PASS** |
| `corepack pnpm@10 exec vitest run`（web 全量） | **222 files passed；3766/3766 tests PASS；exit 0** |

默认不注册的保证仍在单测中显式断言：注册调用序列严格等于既有 13 个 toolId；
`Sketch.Conic`、`Sketch.FitSpline`、`Sketch.Constraint.Normal` 均不出现。
`enforce + v2 mode=enforce` 用例断言 14 个注册项、`Sketch.Conic` 仅 1 个、
toolId 全表唯一、第 14 项为同一代 `SketchConicTool` 类，且 capability 仍 `gated`。

> 测试隔离方式：`vi.resetModules()` + 动态 import 取新模块实例（规避
> `registerSketchTools` 模块级幂等 flag），`vi.stubEnv` 改写 `import.meta.env`，
> `afterEach` 复原。未新增生产测试钩子。

## 3. 静态检查与构建（实际执行）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit` | **exit 0** |
| `corepack pnpm@10 run typecheck:e2e`（`tsc -p tsconfig.e2e.json`） | **exit 0** |
| `corepack pnpm@10 exec eslint`（`SketchCreateTool.ts`、`SketchConicTool.ts`、`sketch-conic-logic.ts`、`SketchConicTool.test.ts`） | **exit 0** |
| `corepack pnpm@10 exec eslint e2e/sketch-v2-conic-tool.spec.ts` | **exit 0** |
| `corepack pnpm@10 run build`（`tsc --noEmit && vite build`） | **exit 0**（约 10.07s；仅有既有 >500 kB chunk 警告） |

全量 vitest 日志中的 jsdom `HTMLCanvasElement.prototype.getContext` “Not
implemented” 输出为既有环境噪声，测试计数仍 3766/3766 PASS。

## 4. 行为边界（重要）

1. **注册 ≠ 能力启用**：`sketchConic` capability 仍 `gated`；ribbon 点击仍走
   能力引导，不因注册变成用户可用入口。
2. **注册 ≠ 安全边界**：capability 是 UI 路由，不是权限边界；enforce 构建内
   `IModelApp.tools.run('Sketch.Conic')` 可启动已注册工具。工具 post-install
   门（v2 mode / editor enforce / 活动 v2 design / pin）保持 fail-closed 零写；
   该风险与 D-C13-1 B §2.5 登记一致。
3. **构建期耦合**：注册与否由构建 env 决定；默认构建（无 env）不注册。启用该
   门的部署/产物必须在 provenance 中记录 `VITE_SKETCH_V2_EDITOR=enforce` 与
   `VITE_SKETCH_V2_MODE` 值。
4. **v2 mode=shadow**：按 Owner 门公式（`v2Mode !== 'off'`）在 editor=enforce
   时注册；工具运行仍需活动 v2 design 且编辑器 enforce。
5. **K10 未动**：FitSpline / Normal 工具保持不注册；本文件不构成 K10 证据。

## 5. 未做 / 未证明

- **真栈产品 UI 未跑**：本任务被要求不运行隔离真栈（其他代理占用真栈端口），
  `e2e/sketch-v2-conic-tool.spec.ts` 仅完成静态更新 + `typecheck:e2e` + ESLint，
  **未执行**；产品构建内的真实注册面/UI 行为未由本轮真栈证明。
- **CCB 未签字**：D-C13-1 B 的 CCB/Release 最小决策集未在本轮完成。
- **C（能力启用）未做**：无 `sketchConic: full`、无 ribbon 能力投影翻转、无
  用户可达入口。
- **配对发布未做**：shared → backend → web 未发布、无 release manifest/provenance。
- **one-undo 默认未翻**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认仍 off。
- **C13 能力闭环未做**：rho 后置编辑/regenerate、闭环 Region、conic 实体级
  约束/rho 表达式、真栈产品 e2e、冷开/undo 产品证据均未由本轮完成。
- **其他状态文档**：`C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md` §1.3/§7.2
  等段落仍按注册前时点描述（本文件不重写决策包）；`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN`
  的 C13-W1/§8.5/§9 已同步为 gated registration 口径。

## 6. 回滚

- 移除 `registerSketchTools()` 中的条件分支，或让构建 env 保持
  `VITE_SKETCH_V2_EDITOR` 缺省/off：默认构建零注册、零产品行为；
- 已持久 conic 数据不受影响（不删数据、不 schema downgrade）；
- capability 从未翻转，无需回滚能力表；
- 无后端/RPC/契约/数据变更，回滚为纯前端构建开关变更。

## 7. 状态不变声明

- 不改变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0。**
- 不宣称：C13 完成、产品启用、用户可用、能力 full、1:1、CCB 已签、真栈产品
  UI 已证、K10 已解锁、许可项解冻。

## 8. 参考

- `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`（§1 C13 产品注册 B 条件）
- `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`（§3.2、§8.5、§9）
- `docs/architecture/C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`（§2 D-C13-1 B）
- `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（V2-B02/C04/C05）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/SketchConicTool.test.ts`
- `luban-cad/apps/web/e2e/sketch-v2-conic-tool.spec.ts`
