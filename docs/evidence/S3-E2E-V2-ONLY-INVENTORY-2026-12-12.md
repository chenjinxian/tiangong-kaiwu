# S3 e2e v2-only 盘点与场景退役静态证据（R3，2026-12-12）

> **状态：E1 静态证据（`typecheck:e2e` + Playwright `--list`），不是 E2/E3，不是真栈**
> **证据，不是能力 `supported/full`、接口冻结或发布声明。**
> **true-stack e2e 未执行；本文件不写 PASS。**
>
> 依据：`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`、
> `AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md`（§3/§9）、
> `S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md` §4.2。

## 1. 任务与边界

| 项 | 值 |
|---|---|
| Task | `FT-08 / S3` residual **R3**（e2e 静态清理与盘点） |
| Branch | `fix/web-ft08-s3-residuals` |
| 修改范围 | `luban-cad/apps/web/playwright*.config.ts`、`luban-cad/apps/web/e2e/**`、`luban-cad/apps/web/tsconfig.e2e.json`、本文件 |
| 未修改 | `luban-cad/apps/web/src/**`（产品源码）、`docs/README.md`、`shared`/native/backend |
| 性质 | 配置/场景/头注/盘点 + 静态 typecheck/list；仅列测试，不执行测试 |
| 未执行 | 真栈 e2e、web production build、Docker、MS、backend gates、native |

**规则**：不新增 `skip/fixme/grepInvert` 掩盖失败；不修改断言放水；不把未执行写成
PASS。退役场景整文件删除，不保留空壳 skip。

## 2. 命令与结果（2026-12-12）

工作目录：`luban-cad/apps/web`

| 命令 | 退出码 | 结果 |
|---|---|---|
| `corepack pnpm@10 run typecheck:e2e` | 0 | `tsc -p tsconfig.e2e.json` 无输出（通过） |
| `corepack pnpm@10 exec playwright test --list` | 0 | `Total: 662 tests in 261 files` |

- `--list` 只做静态发现，**未执行任何测试、未启动 webServer、未连接 Hub/MS**。
- 261 个文件 = 165 个根 `e2e/*.spec.ts` + 93 个 `e2e/examples/**/*.spec.ts` +
  `auth.setup.ts` + `examples/live/*.test.ts` 2 个。
- 与 `S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md` 记录的 `672 tests / 264 files`
  相比：**−10 tests / −3 files**，差值正好是本次退役的 3 个场景 spec（§4）。
  退役前静态计数：migration 3 + display 1 + trim-split 6 = 10 tests。
  该差值只证明 list 发现面缩小，不证明其余用例可运行或通过。
- 工作树同时存在其他 residual 任务对 `luban-cad/apps/web/src/**`、
  `scripts/parity/**` 等路径的并发修改；**R3 未触碰这些文件**，本证据只覆盖
  §1 列出的 ownership 路径。

## 3. `VITE_SKETCH_V2_*` env 清理

产品源码已不读取任何 `VITE_SKETCH_V2_*`（仅注释提及）；Playwright config 中的
这些 env 均为无效设置。本次处理：

| 配置 | 删除的 `VITE_SKETCH_V2_*` env 赋值 | 处理 |
|---|---|---|
| `playwright.sketch-v2.config.ts` | 2（MODE/EDITOR） | 保留 config，更新头注 |
| `playwright.sketch-v2-conic-tool.config.ts` | 2（MODE/EDITOR） | 保留 config，更新头注 |
| `playwright.sketch-v2-create-extrude.config.ts` | 3（MODE/EDITOR/OUTPUT_UI） | 保留 config，更新头注 |
| `playwright.sketch-v2-delete.config.ts` | 3（MODE/EDITOR/OUTPUT_UI） | 保留 config，更新头注 |
| `playwright.sketch-v2-expression-driven.config.ts` | 6（MODE/EDITOR/OUTPUT_UI/DIMENSION_EXPRESSIONS/DRIVEN_DIMENSIONS/CANVAS_PICK） | 保留 config，更新头注 |
| `playwright.sketch-v2-feature-gaps.config.ts` | 3（MODE/EDITOR/OUTPUT_UI） | 保留 config，更新头注 |
| `playwright.sketch-v2-hole.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/CANVAS_PICK） | 保留 config，更新头注 |
| `playwright.sketch-v2-hole-variants.config.ts` | 3（MODE/EDITOR/OUTPUT_UI） | 保留 config，更新头注 |
| `playwright.sketch-v2-mirror-relation.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/RELATIONS） | 保留 config，更新头注 |
| `playwright.sketch-v2-mirror-relation-edit.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/RELATIONS） | 保留 config，更新头注 |
| `playwright.sketch-v2-pattern-relation.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/RELATIONS） | 保留 config，更新头注 |
| `playwright.sketch-v2-pattern-relation-manage.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/RELATIONS） | 保留 config，更新头注 |
| `playwright.sketch-v2-pattern-relation-manage-circular.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/RELATIONS） | 保留 config，更新头注 |
| `playwright.sketch-v2-sweep-uptovertex.config.ts` | 4（MODE/EDITOR/OUTPUT_UI/CANVAS_PICK） | 保留 config，更新头注 |
| `playwright.sketch-v1-to-v2-migration.config.ts` | 3（MODE/EDITOR/MIGRATION_UI） | 整文件退役 |
| `playwright.sketch-v2-display.config.ts` | 2（MODE/EDITOR=off） | 整文件退役 |
| `playwright.sketch-v2-trim-split.config.ts` | 4（MODE/EDITOR/EXTEND_ENDPOINT_MERGE/OUTPUT_UI） | 整文件退役 |

- 合计删除 **59** 条 env 赋值（14 个保留 config 中 50 条 + 3 个退役 config 中 9 条）。
  删除后 `playwright*.config.ts` 中不再有 `VITE_SKETCH_V2_*:` 赋值；剩余文本仅为
  “已删除 / v2-only”说明注释。
- 保留的非 sketch 开关：`VITE_B_MODEL_ENABLED`、`VITE_E2E_HOOKS`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS`；`VITE_RPC_V2_WRITE_MODE` 仍按原设计
  “intentionally NOT set”（未新增/未删除该行为）。
- 头注统一改为 v2-only/removed 口径；原“Product defaults are unchanged”等把
  build gate 当活跃开关的措辞已删除。`SKETCH_V2_E2E_MODE=enforce` 是测试运行
  守卫（输出路径/模式选择），不是产品 build flag，保留。

## 4. 退役场景（config + spec 整文件删除）

| 删除文件 | 原因（S3 AIRR §3/§9） | 替代/状态 |
|---|---|---|
| `luban-cad/apps/web/playwright.sketch-v1-to-v2-migration.config.ts` | `MIGRATION_UI` 固定 off 且入口移除（P-18 A） | 无；迁移 UI 场景不适用 |
| `luban-cad/apps/web/e2e/sketch-v1-to-v2-migration.spec.ts` | 同上（HITL 迁移对话框不可达） | 无；不得作为 v2 证据 |
| `luban-cad/apps/web/playwright.sketch-v2-display.config.ts` | `EDITOR=off` 场景依赖已删除的 build gate | 无；v2 display 断言保留在 create-extrude/hole/pattern 等 v2 spec（未执行） |
| `luban-cad/apps/web/e2e/sketch-v2-display.spec.ts` | 同上（display/pick 零写切片） | 无；后续如需零写 display 证据须按 v2-only 重写 |
| `luban-cad/apps/web/playwright.sketch-v2-trim-split.config.ts` | `EXTEND_ENDPOINT_MERGE` 固定 off（SK-C13），且依赖已删除的 build gate | 无；Trim/Split/Extend 的 v2 UI spec 待 QA 重写 |
| `luban-cad/apps/web/e2e/sketch-v2-trim-split-extend.spec.ts` | 同上（endpoint-merge enforce 场景不可表示） | 无；不得以 skip 伪装保留 |

引用核查：

- `luban-cad/apps/web/package.json`：无任何脚本引用这 3 个 config/spec。
- `.github/workflows/ci.yml`：无引用；仓库无 nightly workflow。
- `luban-cad/apps/web/tsconfig.e2e.json`：已删除 migration config 的 include。
- 仓根 `scripts/e2e-sketch-v1-to-v2-migration.ps1`、`scripts/e2e-sketch-v2-display.ps1`、
  `scripts/e2e-sketch-v2-trim-split.ps1` 仅调用已删除的 config；集成阶段已一并删除，
  `grep` 无悬空引用（见 §7 风险 1 的关闭记录）。
- 删除后未新增任何 `test.skip`/`test.fixme`/`grepInvert`。

## 5. 全量盘点

分类定义：

- **(a) v2 product-route**：驱动 v2 创建/编辑/删除/关系/输出或 v2 RPC 线路的用例。
- **(b) 纯 RPC legacy-wire 回归**：主要直发 v1 `insertSketch`/`applyFeatureOp` 与
  v1 读 helper，不驱动产品 UI；保留但已加头注，**非产品路线证据**。
- **(c1) 旧 UI 场景（写路径）**：通过 v1 草图/工具 UI 或 v1 RPC 草图种子写模型，
  S3 后文档级只读会 fail-closed；**必须由 QA 在 E2 前重写/退役/改 gated 断言**。
- **(c2) 只读/显示 UI（v1 种子）**：只读/显示 v1 种子文档，可能仍可运行，但不是
  v2 产品路线证据，需在 v2 种子上复验。
- **(d) examples/live/other**：非草图产品路线的文档/查看器/交互/诊断/门禁用例；
  `e2e/examples/**` 单独归类。

### 5.1 根 `e2e/*.spec.ts`（165 个）

| 分类 | 数量 |
|---|---|
| (a) v2 product-route | 15 |
| (b) 纯 RPC legacy-wire | 17 |
| (c1) 旧 UI 写路径 | 95 |
| (c2) 只读/显示 UI（v1 种子） | 10 |
| (d) other | 28 |
| **合计** | **165** |

**(a) v2 product-route（15）**

`rpc-v2-write`、`sketch-v2-conic-tool`、`sketch-v2-create-extrude`、
`sketch-v2-delete`、`sketch-v2-expression-driven`、`sketch-v2-feature-gaps`、
`sketch-v2-hole`、`sketch-v2-hole-variants`、`sketch-v2-mirror-relation`、
`sketch-v2-mirror-relation-edit`、`sketch-v2-pattern-relation`、
`sketch-v2-pattern-relation-manage`、`sketch-v2-pattern-relation-manage-circular`、
`sketch-v2-rpc`、`sketch-v2-sweep-uptovertex`。

> `rpc-v2-write`/`sketch-v2-rpc` 是 v2 RPC/线路验证而非 UI 点击路径；两者都在此
> 归类为 v2 路线，但都**未执行**。`sketch-v2-hole-variants-helpers.ts` 为支撑文件。

**(b) 纯 RPC legacy-wire（17，已加头注）**

`boolean-intersect`、`cplane-line-angle`、`cplane-line-point`、
`cplane-three-point`、`extrude-up-to-vertex`、`feature-contracts`、`feature-mirror`、
`feature-pattern-face`、`loft-multi-section`、`mirror-plane-line`、`sketch-expressions`、
`sketch-pierce`、`sketch-projection`、`split-part`、`transform`、
`transform-nonuniform`、`transform-scale`。

头注原文（17 个文件均已在文件首部加入）：

```
LEGACY WIRE REGRESSION — not product-route evidence.
```

**(c1) 旧 UI 写路径（95，必须 QA 重写/退役）**

- 旧草图 UI（49）：`sketch-aligned-rectangle`、`sketch-angle-dimension`、
  `sketch-bezier`、`sketch-center-arc`、`sketch-center-rectangle`、`sketch-chamfer`、
  `sketch-concentric`、`sketch-constraint-glyphs`、`sketch-continuous-draw`、
  `sketch-create-parity`、`sketch-delete`、`sketch-dimension-edit`、
  `sketch-draw-readout`、`sketch-driven-dimension`、`sketch-dxf-import`、
  `sketch-edit`、`sketch-entity-delete`、`sketch-entity-drag`、`sketch-entity-menu`、
  `sketch-entity-select`、`sketch-expression-ui`、`sketch-extend`、`sketch-extrude`、
  `sketch-face-plane`、`sketch-face-projection`、`sketch-fillet`、`sketch-midline`、
  `sketch-mirror-tool`、`sketch-offset-circle`、`sketch-pattern`、
  `sketch-perimeter-circle`、`sketch-pierce-ui`、`sketch-point-hole`、
  `sketch-point-tool`、`sketch-polygon`、`sketch-projection-body`、
  `sketch-region-fill`、`sketch-slot`、`sketch-split`、`sketch-symmetric`、
  `sketch-tangent-arc`、`sketch-tool-activation`、`sketch-toolbar-variants`、
  `sketch-tree-copy-paste`、`sketch-tree-menu-variant`、`sketch-trim-vertical`、
  `sketch-trim`、`sketch-use-face`、`sketch-use`。
- 旧特征/其他 UI（46，v1 RPC 草图种子或 v1 写路径）：`b-model-undo`、
  `boolean-bodies`、`boolean-intersect-ui`、`chamfer-expression`、`cplane-point`、
  `draft-ui`、`extrude-draft-ui`、`extrude-second-direction`、`extrude-thin-wall-ui`、
  `extrude-up-to-next-ui`、`extrude-up-to-surface-offset-ui`、`extrude-up-to-surface-ui`、
  `extrude-up-to-surface`、`extrude-up-to-vertex-ui`、`feature-expression-fields`、
  `feature-expression-ui`、`feature-flow-parity`、`feature-mirror-ui`、
  `feature-pattern-edit-ui`、`feature-pattern-expression-fields`、
  `feature-pattern-tree-ops`、`hole`、`hole-expression-fields`、`loft-sweep-preview`、
  `mirror-face`、`mirror-face-ui`、`mirror-operation-ui`、`move-face`、
  `move-face-per-face`、`move-face-ui`、`newbody`、`part-rename`、
  `pattern-angle-expression`、`pattern-centered-ui`、`pattern-second-direction-ui`、
  `pattern-second-spacing-expression`、`pattern-spacing-expression`、
  `per-body-volume-ui`、`revolve-multi-region`、`shell`、`split-part-ui`、
  `toolbar-live-parity`、`transform-ui`、`tutorial2`、`tutorial2-tools`、
  `variables-ui`。

> 说明：第二组中多数用例本身不是“v1 工具”用例，而是通过
> `applyFeatureOpRpc insertSketch` 造 v1 草图种子后走特征 UI。S3 的文档级只读
> 谓词会把这些文档判为 legacy（任一 sketch 行非 v2），写入口 fail-closed。因此
> 它们的**失败原因在种子而非 UI 代码**：需把种子改为 v2 草图/`createSketchV2`，
> 再复验 UI 载荷；不能仅凭“UI 是新写的”就保留。第一组中 S3 已禁用的工具
> （Offset/Slot/Fillet/Chamfer/Pierce/Midline/Bezier/Use/Transform/DXF/clipboard/
> construction 等）应改写为 gated 断言或退役。

**(c2) 只读/显示 UI（10，可能保留，非产品路线证据）**

`b-model`、`b-viewport`、`context-menu-states`、`editor-state-refresh`、
`feature-toolbar-variants`、`mouse-interaction`、`sketch-camera-fit`、
`sketch-camera-parity`、`tree-interactions`、`ui-parity`。

> 这些用例只读/显示 v1 种子或仅观察工具栏/相机/菜单，不写模型；S3 后可能仍可
> 运行，但不是 v2 产品路线证据，需在 v2 种子上复验；若断言依赖 v1 草图编辑入口，
> 按 c1 处理。

**(d) other（28）**

`a-geometry`、`auth`、`autosave-version`、`b-share`、`doc-version-denied`、
`document-details`、`documents`、`editor-first-frame`、
`editor-keyboard-shortcuts`、`half-graph`、`history-tree-read`、`itwin-viewcube`、
`keyboard`、`login`、`multibody-perf`、`n3-native-gate-mismatch`、
`n3-native-gate-positive`、`n3b-zero-write`、`new-part-studio`、`part-delete`、
`part-isolate`、`part-studio`、`perf`、`render-showcase`、`seed-safety`、`settings`、
`visual`、`workspace-runtime-typed`。

### 5.2 `e2e/examples/**`（93 个 spec，单独归类）

`e2e/examples/**` 共 93 个 `*.spec.ts`（另有 corpus/replay/live 支撑脚本与
`examples/live/*.test.ts` 2 个 Playwright 用例），归为 **(d) examples/live/other**：

- 这些是示例回放、corpus 对比、live/入口/注册表验证，不是 v2 产品路线证据；
- 大量用例经 replay/scenario 直发 v1 FeatureOps，属于示例/历史验证面；本次**不**
  给它们加 legacy-wire 头注（按任务要求 examples 单独分类），也不在 R3 重写；
- 其中任何被引用为产品能力的结论都必须另行提供 v2 真栈证据。

### 5.3 Playwright config（19 个）

保留（19）：

`playwright.config.ts`（默认，testDir=`./e2e`）、`playwright.demo.config.ts`（Tutorial 2
演示）、`playwright.history-tree-read.config.ts`、`playwright.rpc-v2-write.config.ts`、
`playwright.workspace-runtime.config.ts`、`playwright.sketch-v2.config.ts`、
`playwright.sketch-v2-conic-tool.config.ts`、`playwright.sketch-v2-create-extrude.config.ts`、
`playwright.sketch-v2-delete.config.ts`、`playwright.sketch-v2-expression-driven.config.ts`、
`playwright.sketch-v2-feature-gaps.config.ts`、`playwright.sketch-v2-hole.config.ts`、
`playwright.sketch-v2-hole-variants.config.ts`、`playwright.sketch-v2-mirror-relation.config.ts`、
`playwright.sketch-v2-mirror-relation-edit.config.ts`、`playwright.sketch-v2-pattern-relation.config.ts`、
`playwright.sketch-v2-pattern-relation-manage.config.ts`、
`playwright.sketch-v2-pattern-relation-manage-circular.config.ts`、
`playwright.sketch-v2-sweep-uptovertex.config.ts`。

退役（3，见 §4）：migration、display、trim-split。

| Config | 对应分类 |
|---|---|
| `playwright.config.ts` | 默认聚合（testDir=`./e2e`，list 载体；跨全部分类） |
| `playwright.demo.config.ts` | (c1) Tutorial 2 演示（系统 Chrome 录制） |
| `playwright.history-tree-read.config.ts` | (d) history-tree 只读诊断 |
| `playwright.rpc-v2-write.config.ts` | (a) v2 params-write RPC |
| `playwright.workspace-runtime.config.ts` | (d) typed workspace/selection runtime |
| `playwright.sketch-v2*.config.ts`（14 个） | (a) v2 product-route 场景 |

## 6. QA 重写门（E2 前）

1. §5.1 (c1) 的 95 个 UI spec 是**已知未重写**用例；QA 必须在 E2 前逐项决定：
   改写为 v2 读/形状、改写为 gated/zero-write 断言、或退役。不得用 skip/fixme/
   grepInvert 掩盖。
2. (c2) 的 10 个只读/显示用例需在 v2 种子上复验；它们不是产品路线证据。
3. (b) 的 17 个纯 RPC legacy-wire 用例仅作 legacy-wire 回归；S5 退役 v1 wire 时
   一并处理，不得计入 E2 产品路线覆盖。
4. `examples/**` 不计入产品路线覆盖。
5. 本次只证明：3 个 off/shadow 场景已退役、env 清理完成、静态 typecheck/list
   可发现；**不证明任何用例可运行或通过**。

## 7. 风险与后续

1. **`scripts/*.ps1` 悬空引用（已关闭）**：三个废弃 runner
   （`e2e-sketch-v1-to-v2-migration.ps1`、`e2e-sketch-v2-display.ps1`、
   `e2e-sketch-v2-trim-split.ps1`）已在集成阶段随场景一起删除；仓内无悬空
   引用。不得以“保留 runner + config 缺失报错”冒充退役完成。
2. **v2 spec 的 flag 探针可能过时**：`sketch-v2-rpc.spec.ts` 等仍以注释/探针引用
   `VITE_SKETCH_V2_*` build gate；产品已硬编码 v2-only，E2 真栈前需由 QA 对齐
   （本次未执行、未修改 spec 主体）。
3. **`--list` 的边界**：list 使用默认 config 的 `testDir: './e2e'`，会列出所有
   spec（含 examples）；它不校验各专用 config 的 `testMatch`/端口/env 在真栈可用。
4. **(c1) 清单基于静态阅读与 UI/RPC 使用面**：混合用例可能需要更细的三分类；
   清单是 QA 起点，不是逐文件结论。
5. **无真栈证据**：无 web build、无 backend gates、无 MS/native；不得据此宣称
   E2/E3 通过。
6. **并发工作树**：R3 运行期间工作树含其他 residual 任务对 `src/**`、
   `scripts/parity/**` 的修改，未由 R3 触碰；R3 diff 以 §1 路径为准。

## 8. 不宣称

- 不宣称 true-stack e2e 通过或已执行；**true-stack e2e 未执行**。
- 不宣称 v2 产品路线完成、UI e2e 已重写、能力 `supported/full`、接口/schema 冻结、
  Gate 变化或 release。
- 不包含私有源码、密钥、native 证据；未执行即写“未执行”，不写 PASS。
