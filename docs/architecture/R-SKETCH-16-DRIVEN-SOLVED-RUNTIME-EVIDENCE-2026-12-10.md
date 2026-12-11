# R-SKETCH-16 — driven 尺寸 solved 输出运行时接线（Web 证据，默认 off）

- 日期：2026-12-10
- 状态：**Web 工作树实现 + jsdom 单测证据；未 commit、未 push、未发布、未启用。**
- 依据：`docs/architecture/C2-W02-DRIVEN-DIMENSION-UI-EVIDENCE-2026-12-10.md`
  （driven 显示纯函数 / `solvedOutput` 契约 / 当前宿主无输出）、
  `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`
  （严格读面/parser/pins）、
  `docs/architecture/C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`
  （`getSketchV2Output` 只读、ready/unavailable 形状、reason 词表）。
- 范围：把宿主（`useSketchSystem`）从 `getSketchV2Output` 获取的**严格 ready**
  输出按 design head 传给 `useSketchV2Dimensions` / `buildSketchV2Dimensions`，
  使 driven 标签在输出可用时显示 solved；不可用/不匹配时继续显示 design
  nominal + ` (ref)`。
- 不宣称：不是 AIRR 批准、不是 CCB 签收、不是能力启用、不是 release、不是
  真栈 e2e、不是 Onshape 1:1。G0 NO-GO、G1 formal 0/15、Stage 1 未启动、
  无 release 均不变。**默认 off；未改 shared/私有仓；零写、零 solve、零输出
  生成触发。**

---

## 1. 门控（default off；不新增第二门控）

读取 solved 输出需要**同时**满足：

| 条件 | 说明 |
|---|---|
| `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` | 既有 driven 显示/切换门（C2-W02） |
| `VITE_SKETCH_V2_EDITOR=enforce` | 既有 driven 参考显示的叠加门（C2-W02 §1） |
| `VITE_SKETCH_V2_OUTPUT_UI=enforce` | **复用**既有 v2 输出读面门（C3-W15），不新增 flag |
| `VITE_SKETCH_V2_MODE≠off` + 活动草图严格 v2 设计 | 既有 v2 设计读面 |
| 活动设计**至少一条 driven 尺寸**（`kind='dimension'` 且 `driving!==true`） | 没有 driven 标签就不需要 solved 值 |

- 额外要求 `VITE_SKETCH_V2_OUTPUT_UI=enforce` 的理由：`getSketchV2Output`
  的严格响应 parser/读面本来就归该门（FeatureDialog/HoleDialog 同源），
  在缺失该门时读取会得到 `rpc-disabled`/未定义行为；复用它避免第二套读面/
  第二门控。`VITE_SKETCH_V2_OUTPUT_UI=off`（产品缺省）时 driven 显示保持
  C2-W02 的 nominal + ` (ref)`，**零新 RPC**。
- `VITE_SKETCH_V2_MODE=off`、v1 草图、无 driven 尺寸、无活动草图/连接：
  `v2DrivenSolvedOutput` 恒 undefined，显示与 RPC 行为逐字不变。
- 未新增任何 flag；未改 `resolveSketchV2DrivenDimensionMode` /
  `resolveSketchV2OutputUiMode` 语义。

## 2. 读取语义（只读；一次 design head 一次请求）

宿主在既有 `refresh()` 成功取得严格 v2 设计后（同一连接、同一 scope args、
同一活动草图寻址）按需读取：

- RPC：`LubanFeatureRpcInterface.getClient().getSketchV2Output(
  connectionKey, activeSketchElementId, ...scopeArgs)`；
- 响应必须经既有严格读面 `parseSketchV2OutputRead`（shared
  `parseSketchV2OutputReadResultV1`）——**不是第二套 parser/读面**；
- 缓存 key = `connectionKey | activeSketchElementId | design.sketchId |
  design.sketchRevision | design.designHash`（当前 design head）；
- 同 head 的 refresh（undo/redo、提交、`applyV2Edit` 后刷新、重新进入）
  命中缓存并**同步发布**（不闪 `(ref)`），不发第二次请求；
- 并发 refresh 共享同一在途 Promise（in-flight dedupe），同一 head 至多
  一次 RPC；
- 缓存上限 16 个 head（按插入序淘汰最旧），仅 hook 实例内存；
- `unavailable`（含 `missing`/`under-constrained`/`stale-revision`/
  `stale-design-hash`/`rpc-disabled`/…）、结构非法、传输失败**同样按 head
  记忆**：同一修订不重试（无重试风暴），不弹窗、不置位 `error`；下一修订/
  重开才重新读取；
- 通过/失败结果都只影响显示，不进入 store/params/写载荷。

**“已有 output”语义（重要）**：C3 证据中的 `getSketchV2Output` handler 是
只读的——不做 `EditTxn`/native 命令/solver/output 生成/Region 分配/journal/
cache 写；无 stored output 时返回稳定 `sketch/output-unavailable` +
`missing`/`stale-*`。本切片只消费**已存在**的 output，**不会触发** solve、
output 生成或重建。因此 driven 标签在“当前 head 尚无 output”时显示
`(ref)`，这是预期降级而非缺陷。

## 3. 显示语义（单一权威仍在 builder）

宿主只提供 `SketchV2OutputReadReady`；`buildSketchV2Dimensions` 保持唯一
pin/validity 权威（`verifiedSolvedOutput`）：

| 情形 | driven 标签 |
|---|---|
| 无输出 / 未启用 / 无 driven 尺寸 | design nominal + ` (ref)`（既有 C2-W02 行为） |
| ready 且 envelope/output pins 与当前 design head 一致、`validity=solved+valid+outputEligible` | 从 solved 几何测量显示（无 `(ref)`） |
| ready 但 revision/designHash/sketchRevision 不匹配，或非 solved/非 eligible | 回退 design nominal + ` (ref)` |
| solved 输出缺该尺寸的绑定几何 | 回退 design nominal + ` (ref)`（不丢尺寸） |

宿主不在读取侧复制 pin/validity 判定；即使后端返回与 head 不一致的 ready，
builder 也会严格拒绝并回退（单测覆盖）。driving 尺寸语义不变。

## 4. 与 FeatureDialog 的关系（不新建第二缓存事实源）

- 工作树此前**没有**共享的 output 缓存；FeatureDialog 的 output 读取是
  对话框打开期间的本地按需读取（含自己的 design/output 两段异步），本切片
  **未修改** FeatureDialog/HoleDialog；
- 本切片新增的缓存是 `useSketchSystem` 实例内的**派生只读 memo**（按
  design head 失效），不是模型/写事实源，不写 BIS/params，不与对话框共享
  mutable 全局状态；
- 两者对同一草图的读取都是只读且幂等；`getSketchV2Output` 无 sessionId、
  无写事务（C3 证据），不冲突；
- 严格解析与 output 视图构建仍只有一份（`sketch-v2-output-ui.ts`）。

## 5. 测试（实际命令与真实计数）

工作目录 `luban-cad/apps/web`；Windows + `corepack pnpm@10`。

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/useSketchSystem.sketch-v2.test.ts src/modules/part-studio/test/PartStudioCanvas.v2-driven-solved.test.tsx` | **2 files / 26 tests PASS**（useSketchSystem 22：含新增 8；canvas 新增 4） |
| `corepack pnpm@10 exec vitest run`（相邻：`sketch-v2-dimensions`、`useSketchSystem.sketch-v2-editor`、`PartStudioCanvas`、`PartStudioCanvas.v2-glyph-pick`、`PartStudioCanvas.v2-delete-drag`） | **5 files / 144 tests PASS** |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出） |
| `corepack pnpm@10 test`（全量 web vitest） | **248 files / 4560 tests PASS**（87.14s，退出码 0） |
| `corepack pnpm@10 lint`（`src/**/*.ts*` + e2e + playwright.config） | **PASS**（无输出） |
| `eslint`（本切片 5 个改动文件） | **PASS** |

全量日志含既有 jsdom `HTMLCanvasElement.getContext` 未实现噪声
（`SketchEntityPicker`，与本切片无关），测试全绿。
本切片新增 **+1 test file / +12 tests**（useSketchSystem +8、canvas +4）；
全量 248/4560 同时包含工作树其它未提交切片的文件/用例，未把差值全部归因于
本切片。

覆盖（新增）：

- off（仅 v2 mode/editor 在、driven/output UI 未启用）→ `getSketchV2Output`
  零调用、`v2DrivenSolvedOutput` undefined；
- 三门 enforce + driven 设计 → 一次/head 读取 ready；同 head `refresh()`
  复用（仍 1 次）；design revision/designHash 变化 → 第二次请求并发布新 head；
- `unavailable`（`stale-revision`）→ undefined、`error` 不置位、同 head
  不重试；传输 reject → 回退不崩、`error` 不置位、同 head 不重试；
- 设计无 driven 尺寸 → 零 RPC；`VITE_SKETCH_V2_OUTPUT_UI=off` → 零 RPC；
- ready + pin 匹配 → `buildSketchV2Dimensions` 文本 `12`（solved）；
  ready 但 pins 不匹配 → `10 (ref)`；
- PartStudioCanvas：driven+editor enforce 时把 `v2DrivenSolvedOutput` 原样
  下传为 `solvedOutput`（builder → `12`）；无输出 → `10 (ref)`；
  driven 门 off / editor 门 off → 不下传 `showDrivenReference`/`solvedOutput`；
- 零写：`applyOp`/`applySketchEdit`/`applyV2Edit` 均零调用；web 无 solve
  入口，新增 RPC 只有只读 `getSketchV2Output`。

## 6. 变更文件（本切片）

修改：

- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
  （三门门控、按 design head 的只读读取/缓存/在途去重、失败记忆、
  `v2DrivenSolvedOutput` 暴露、各读面分支清空）
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
  （既有 driven+editor 门内把 `v2DrivenSolvedOutput` 下传为 `solvedOutput`）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`
  （新增纯函数 `designHasDrivenDimensions`；builder 显示语义不变）
- `luban-cad/apps/web/src/modules/part-studio/test/useSketchSystem.sketch-v2.test.ts`
  （R-SKETCH-16 八例）

新增：

- `luban-cad/apps/web/src/modules/part-studio/test/PartStudioCanvas.v2-driven-solved.test.tsx`
  （4 例；宿主接线 + builder 显示）
- `docs/architecture/R-SKETCH-16-DRIVEN-SOLVED-RUNTIME-EVIDENCE-2026-12-10.md`
  （本文档）

本切片未触碰：`luban-cad/packages/shared/**`、私有 `luban-backend/**`、
FeatureDialog/HoleDialog、viewer、`docs/README.md` 与其它总表/账本
（工作树中这些路径若有其它未提交切片的改动，不属本切片）。

## 7. 仍开放（诚实登记）

1. **真栈未验证**：仅 jsdom；未跑隔离真栈（`SKETCH_V2_OUTPUT_RPC=on` +
   enforced output producer）验证 ready 显示、pin/undo/冷重开；本切片按
   边界未连真栈。
2. **后端默认 off**：产品缺省 `SKETCH_V2_OUTPUT_RPC=off`；即使 web
   enforce，读取会得到 `rpc-disabled` → 显示 `(ref)`（诚实降级，不崩）。
3. **其他 driven 值来源**：auto-driven（Phase C）、driven 表达式/审计、
   自动重建 output 均不在本切片；本切片不触发 solve/输出生成。
4. **样式**：driven solved 与 nominal 参考标记仍是文本差异；viewer 无
   driven 样式位（C2-W02 §6.3 仍开放）。
5. **失败记忆策略**：同一 head 的 `unavailable`/传输失败不自动重试；后端
   恢复后需要新修订/重开才重新读取（避免重试风暴的取舍，已记录）。
6. **刷新时延**：enforce 构建下 `refresh()` 会等待额外一次只读 RPC；依赖
   传输层超时，未做性能/大草图测试。
7. **CCB/发布**：未改接口冻结/能力账本/文档索引；shared 1.90.0 列车未
   签收；`VITE_SKETCH_V2_DRIVEN_DIMENSIONS` / `VITE_SKETCH_V2_OUTPUT_UI`
   默认 off，未发布。
8. 未 commit/push/publish；工作树含其它既有未提交切片，集成时须只挑选
   本切片文件与证据。

## 8. Gate

**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

本切片不改变 Gate、不改变能力账本、不替代 AIRR/ADR/CCB/真栈证据；不宣称
C2/C13 完成、v1 退役、产品启用或 1:1。
