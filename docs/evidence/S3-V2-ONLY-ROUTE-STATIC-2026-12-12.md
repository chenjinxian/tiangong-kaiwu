# S3 v2-only 产品路线静态证据（E1，2026-12-12）

> **状态：E1 静态/单元证据；不是 E2/E3，不是真栈证据，不是能力 `supported/full`、**
> **接口冻结或发布。** 真栈 e2e 未执行；UI e2e 迁移为已知残余。

## 1. 范围与提交

| 项 | 值 |
|---|---|
| Task | `FT-08 / S3` |
| Branch | `feat/web-m01-v2-only-route` |
| 实现提交 | `cfda415eb5` feat(web)!: switch sketch product route to v2-only |
| 能力降级 | `c5752d5472` feat(web): gate S3-disabled sketch capabilities |
| 复核修复 | `8bbb1c7afe` fix(web)!: close S3 review gaps for legacy read-only and shortcuts；`test(web): cover dialog legacy read-only and reset on sketch switch` |
| 依据 | `ADR-FT-08`、`AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md`、CCB-20261212-002 |
| 性质 | E1（typecheck/lint/unit、web 构建前置静态、freeze/bundle/ledger） |
| 未执行 | 真栈 e2e、Docker、MS、native、发布 |

## 2. 已实现

1. **路由硬切**：MODE/EDITOR/OUTPUT_UI/RELATIONS/CANVAS_PICK/DIMENSION_EXPRESSIONS/
   DRIVEN_DIMENSIONS 默认 `enforce`；EXTEND_ENDPOINT_MERGE/MIGRATION_UI 固定 `off`；
   产品路径不再读取 `VITE_SKETCH_V2_*`。Dockerfile 删除 `VITE_SKETCH_V2_MODE` build arg。
2. **v2 创建/编辑**：`SketchDialog` 只走 `createSketchV2`；`insertSketch` 回落删除；
   缺传输返回 `web-sketch-v2-create/transport-failed @ createSketchV2`。
3. **旧文档模型只读**：`isLegacySketchDocument`（任一 sketch 行非 v2）→
   `useFeatureSystem.legacyDocumentReadOnly`；在 RPC/租约前拦截 applyOp/applyOps/
   previewOp/rename/applySketchEdit/createSketchV2/deleteSketchV2；v1 草图写
   （applyUpdate/applyConstraintValue）恒定 fail-closed；边删除、命令面板、对话框、
   Ribbon 写工具与 undo/redo 均受门；UI 只读 banner。
4. **旧草图编辑**：树双击/编辑进入只读画布，不打开 legacy SketchDialog。
5. **工具禁用**：Offset/Slot/Fillet/Chamfer/Pierce/Midline/Bezier/Use/Transform/
   DXF/construction/clipboard 在 Ribbon 逐项禁用，`onPostInstall` fail-closed。
6. **能力账本**：Midline/Chamfer 置 `gated`；Slot/Pierce 保持 `partial` 并在
   overrides 的 `missing[]` 增加 `v2 write path (S4)`；guidance/overrides 同步；
   ledger 重新生成并 verify。
7. **VS-0**：v1-only `vs0-v1-loop.spec.ts` 按 S3 AIRR 退休；v2 闭环由
   `e2e/sketch-v2-create-extrude.spec.ts` 覆盖（未执行）。

## 3. 静态验证（2026-12-12）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit`（apps/web） | exit 0 |
| `corepack pnpm@10 --filter @luban-cad/web run lint` | exit 0 |
| `corepack pnpm@10 --filter @luban-cad/web run test` | 260 files / 4790 tests passed（R1–R4 + 复核 Low 修复后） |
| `corepack pnpm@10 run typecheck:e2e` | exit 0 |
| `corepack pnpm@10 exec playwright test --list` | 662 tests / 261 files（**仅 list，未执行**；R3 退役 3 个场景后） |
| `node scripts/check-contract-freeze.mjs` | PASS（1.92.0） |
| `node scripts/check-modeling-freeze.mjs` | PASS（41 modules） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS |
| `node scripts/check-v1-freeze.mjs` | PASS（featureTypes=22；twistExtrude 既有漂移已按 CCB/X-40 修正） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；source clean（`source.dirty=false`） |
| `node scripts/check-contract-bundle.mjs --mode release` | PASS（仅契约 bundle 检查；无 release 产物/声明） |
| `node scripts/parity/build-capability-ledger.mjs` | 136 rows（gated=51, partial=80；R2 增 9 行） |
| `node scripts/parity/verify-capability-ledger.mjs` | PASS |

- jsdom canvas warning 为既有噪声；测试通过。
- 额外覆盖：FeatureDialog/HoleDialog 的 `v2OnlyProductRoute` legacy 只读、
  HoleDialog 切草图重置、PartStudioCanvas → viewer `setEditorWriteGuard` 接线。
- `Sketch.Constraint.Pierce` 的真实类为 `PierceAddTool`（非 `SketchAddConstraintTool` 子类），
  两处均加了 fail-closed 守卫。

## 4. 已知残余（必须在真栈前关闭）

1. **e2e 未执行**：全部 true-stack e2e 仍为“未执行”；paired 1.92+ backend 与 §5 gates
   就绪后由独立 runner 执行。
2. **UI e2e 迁移**：大量 v1 UI e2e 仍按 legacy 草图/工具行为编写（纯 RPC 旧 fixture
   可作为 legacy wire 回归）。S3 只钉住静态编译/list；逐 spec 重写/退役仍是 QA 门。
   R3（2026-12-12）已退役 migration/display/trim-split 三对 config+spec、清除
   `playwright*.config.ts` 中全部已忽略的 `VITE_SKETCH_V2_*` env，并给出全量分类、
   legacy-wire 头注与未重写 UI 清单，见
   `S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md`；该证据仍是静态 list，
   true-stack e2e 未执行，不证明这些场景。
3. **per-command ledger 行（R2 已关闭）**：Offset/Fillet/Bezier/Use/Transform/DXF/
   Construction 已登记独立 capability（`ui.sketch*`），剪贴板 Copy/Paste 以
   `sketch.clipboard.copy|paste` 两行登记；均为 `partial` + `missing[]="v2 write
   path (S4)"`，账本 127→136 行。S4 按切片翻转，不得提前宣称 full。
4. **后端 gates**：见 §5；未开启时 web 必须 fail-closed，不得回退 v1。
5. **v2 数据回滚**：一旦产生 v2-only 文档，旧 v1 build 不能读取；回滚需迁移/恢复或
   paired backend 回滚 + ADR/CCB，不是简单 revert。
6. **真栈 `getFeatureTree` 投影**：文档只读谓词依赖 v2 sketch 行携带
   `paramsVersion:2`；S3 只钉 UI fixture，后端投影需 S4 真栈验证。
7. **稳定码偏差（R1 已关闭）**：`useSketchSystem.applyUpdate/applyConstraintValue`
   现按 AIRR 优先级返回：legacy 文档只读 → `legacy-document-read-only`；活动草图
   行身份为 v2（含设计读失败；不要求设计已就绪）→ `legacy-write-blocked`；否则
   `v1-write-disabled`。三类分支均零写。
8. **残留 v1 草图写通道（R4 已关闭）**：树「粘贴到草图」零读面/零 RPC/零 applyOp；
   legacy 草图行删除经一次只读 `getSketchDesign` 分类（AIRR §5 唯一分类器）后零写，
   两者都给稳定诊断 `web-sketch-v2/legacy-document-read-only @ sketch:<id>`。
   SketchDialog 的 dead `deleteSketch` 取消/清平面分支与 `applyOp` prop 已删除。
   `grep` 证明产品源码零 v1 草图写 op。树粘贴 v2 恢复归 S4a。

## 5. 配对后端 gates（私有仓；S3 未修改）

`RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_CREATE=on`、`SKETCH_V2_DELETE=on`、
`SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_OUTPUT_MODE=enforce`、
`SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_DIMENSION_EXPRESSION=enforce`、
`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、
`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`RPC_V2_FIELDS_MODE=enforce`。
`SKETCH_V2_OUTPUT_UNDO_GROUP` 不宣称；`SKETCH_V2_MIGRATION_RPC=off`；SK-C13 合并保持 off。

## 6. 不宣称

- 不宣称 v2 已完成、S3 可运行、旧文档已迁移、特征闭环/undo 已通。
- 不宣称 e2e/真栈 PASS、能力 `supported/full`、接口/schema 冻结、Gate 变化或 release。
- 不包含私有源码/native 证据/密钥；真栈未执行即写“未执行”。
