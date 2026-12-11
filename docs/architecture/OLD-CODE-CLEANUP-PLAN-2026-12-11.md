# 旧代码清理计划（2026-12-11）

- 状态：**Proposed（计划，非批准、非执行）**
- 输入：`LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md` §9、`C5-V1-RETIREMENT-READINESS-2026-12-10.md`、`V2-ONLY-PUBLIC-CLEANUP-REGISTER-2026-12-08.md`、2026-12-11 公共仓只读引用盘点
- 快照：公共 `stage0b-gate-only-20261202` 合并 `main` 后（merge `0d04e7f3`）；盘点基线为 `fb8e8bacf2` + 合并前暂存改动，行号会继续漂移，任何删除 PR 必须**重新扫描当前 HEAD**
- 影响仓：仅公共仓 `luban-cad/*`、`docs/*`、`scripts/*`；不涉及私有仓源码
- 非声明：本计划不执行删除、不改变 v1 默认、不改变能力状态/Gate/Stage/接口冻结/发布状态

> 本文只给**候选、前置条件、验证与 HITL 顺序**。任何一项删除都必须有独立
> PR、当前树引用证据、测试/构建证据与 Owner 批准；没有证据不得删除。

---

## 1. 总原则（与架构 §9 一致）

1. **v1 仍是产品默认**：草图对话框/工具仍走 `insertSketch`/`updateSketch`，
   特征树仍走 `getFeatureTree`。C5 退出前，v1 产品路径**一律不删**。
2. **零引用 ≠ 可删**：`packages/shared` 导出可能被仓外私有 backend 消费；
   只按“公共仓可见引用”下结论不足以删除 shared 导出。
3. **不删兼容/身份/错误码/fixture**：`stableId` 回退、`FeatureTreeEntry.id`
   legacy 投影、`LegacyHistoryRowV1`、`SCHEMA_PRE_M3_104_UNSUPPORTED`、
   `history/read-*` 三码、旧库 fixture 与 freeze/checker 脚本是兼容与回滚面。
4. **不删历史文档**：ADR/AIRR/CCB/证据/审计不因代码清理删除；旧设计文档
   标记归档，不改写结论。
5. **不夹带**：清理 PR 不夹带功能、契约、版本、默认值或 hash 变化。
6. **HITL**：批量/不可逆删除必须预览→确认→提交+审计；公共仓不写私有路径/
   源码/证据。

---

## 2. 分类与授权门

| 类别 | 判定 | 授权门 | 本计划动作 |
|---|---|---|---|
| **A 安全删除** | 死代码；产品非测试引用 0；仅自身测试/注释引用；无数据/契约/fixture 依赖 | 独立 PR + Owner 批准 + 当前树检索/构建/测试证据 | 分 A1/A2 两批执行 |
| **B cutover 后删除** | 仅在新路径产品默认、迁移/回滚、旧客户端退场后成立 | C2–C4 exit + CCB/ADR + 配对发布 | 只登记，不排期删除 |
| **C 必须保留** | 产品默认、旧数据/旧客户端兼容、fixture、冻结/审计工具 | 无（删除须另立 ADR/迁移） | 明确列入禁止清单 |
| **D 重复/superseded** | 同一能力多实现；需先定权威再合并 | 单项 AIRR/HITL（B-01/B-03） | 先标记/deprecation，不裸删 |
| **E 生成物/脚本** | dist/lib/OpenAPI/freeze/演示脚本 | 生成器流程；旧脚本按 A 类 | 重建或独立删除 |

---

## 3. A 类：安全删除候选（按批次）

### 3.1 A1 — 零测试依赖（最低风险）

> 前置：当前树枝检索（排除 `node_modules`/`dist`/`lib`）确认产品引用为 0；
> `apps/web` `tsc --noEmit` + 单元测试通过；不触碰 shared 契约。

| # | 候选 | 证据（2026-12-11 盘点） | 删除时同步修改 |
|---|---|---|---|
| A1-01 | `luban-cad/apps/web/demo-full-flow.cjs`、`demo-no-store-check.cjs`、`demo-visual-check.cjs` | 无代码/包/CI 引用；仅 `luban-cad/README.md` 与历史计划引用；脚本头为 2026-10-27 旧栈 | `luban-cad/README.md` 引用 |
| A1-02 | `luban-cad/scripts/test-webhook-signature.js` | 全仓引用 0；含占位 secret；无 CI | 无 |
| A1-03 | `luban-cad/packages/editor/verify-config.sh` | 仅 `docs/ITWINJS_CORE_MODIFICATIONS.md`、`EDITOR_MODULE_ANALYSIS.md` 提及；无执行路径 | 台账保留说明（不删文档） |
| A1-04 | `luban-cad/apps/web/src/clients/auth/LubanAuthorizationClient.ts` + 同目录测试 | 非测试引用 0；产品直接用 `AuthSession.getValidAccessToken()` | 无 |
| A1-05 | `luban-cad/apps/web/src/modules/part-studio/hooks/useEditorKeyboard.ts` + 测试 | 非测试导入 0；`PartStudioPage.tsx` 仅注释声称使用；产品当前无 Ctrl+S 绑定 | **Owner 决策：wire or delete**；删除则修注释；若产品要 Ctrl+S 应先接线 |
| A1-06 | `luban-cad/apps/web/src/modules/part-studio/components/DisplaySettingsPanel.tsx` + CSS + 测试 | 非测试导入 0；dock 实际渲染 `AppearancesPanel`；渲染设置走 `GraphicsPreferencesDialog` | **Owner 决策：dock display 表单是否保留**；删除则修 `ViewCube.tsx`/`useDisplaySettings.ts` 注释 |
| A1-07 | `luban-cad/apps/web/src/modules/part-studio/dialogs/PushChangesetDialog.tsx` + CSS + 测试 | 非测试导入 0；产品自动保存走 `useAutoPush`；dock 无推送按钮 | 修 `PartStudioPage.tsx`、`PartStudioTopBar.tsx`、`CreateNamedVersionDialog.tsx`、`useAutoPush.ts` 过期注释 |

**A1 验证**

```bash
# 每个候选：
rg -n "<symbol-or-path>" luban-cad scripts docs --glob '!**/node_modules/**' --glob '!**/dist/**' --glob '!**/lib/**'
cd luban-cad/apps/web && corepack pnpm@10 exec tsc --noEmit
corepack pnpm@10 --filter @luban-cad/web run test
```

- 不运行真栈（A1 不触碰 RPC/iModel/工具事务/几何）；
- 不重建 shared/editor/viewer（A1 不改其导出与源码依赖），但保留常规 web 构建验证。

### 3.2 A2 — 需同步改测试/工具链（低-中风险）

| # | 候选 | 证据 | 前置/同步 |
|---|---|---|---|
| A2-01 | `luban-cad/apps/web/e2e/examples/sample-assignment.spec.ts` | 头部 `LEGACY`；默认 `test.skip`；验收由 `sample-assignment-scenario.spec.ts` 承担 | Owner 确认；或保留为 `EXAMPLE_UI_LEGACY=1` 演示 |
| A2-02 | `scripts/generate-part-studio-interface-registry.mjs` | 头部自标 legacy；输出未入库；仅 `scripts/feature-manifest/feature-manifest.test.mjs` 引用；curated registry 由 `docs/parity/validate-registry.mjs` 校验 | 先改/删测试依赖，再删脚本 |
| A2-03 | `luban-cad/apps/web/src/modules/part-studio/internal/params-write-declaration.ts` | 非测试导入 0；但注释声称 9 个对话框统一复用，实际内联重复在 `PartStudioPage.tsx`、`FeatureTree.tsx`、`PartStudioCanvas.tsx` | **不要裸删**：先接线到对话框并删内联副本，加 v2 声明/digest 一致性测试，再删 helper 测试壳 |

**A2 验证**

```bash
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
cd luban-cad/apps/web && corepack pnpm@10 exec tsc --noEmit && corepack pnpm@10 run test
node scripts/generate-feature-manifest.mjs --check
node scripts/verify-feature-platform-consistency.mjs
```

---

## 4. B 类：cutover 后删除（当前只登记）

统一前置：**C2 工具对等 → C3 solver/output/下游 → C4 迁移/recreate-only +
回滚 → CCB/配对发布**。当前**均不满足**，不得排期删除。

| 对象 | 当前状态 | 解锁条件 |
|---|---|---|
| v1 草图 UI/工具栈（`SketchDialog`、`useSketchSystem`、`PartStudioCanvas` v1 挂载、`tools/sketch/*`） | 产品默认 | C2 每族 v2 产品默认 + 真栈 UI/undo/冷开/失败零写 + C4 迁移 + CCB |
| v1 草图写 RPC/DTO（`getSketch`/`listSketches`、`insertSketch`/`updateSketch`/`updateSketchConstraint`/`deleteSketch` FeatureOp、`SketchDto`/`SketchConstraintDto`/`SketchSummaryDto`） | 产品默认；旧库/旧客户端 | C4 全量分类/迁移 + O-08 冻结 decoder 决策 + shared 主版本 + 双端同发布 |
| 旧 `FeatureTree`/树组件/`useFeatureTree` | 产品唯一树；76 个 e2e 依赖 | typed rows 产品树 cutover + 旧客户端最小版本 + e2e 重写 |
| 旧 FeatureDialog/Hole/MoveFace 的 v1 读面 | 产品默认 | v2 `getSketchV2Output`/Region 全下游产品默认（C3 exit） |
| 旧 store v1 状态（`use-part-studio-store` sketch/dialog 字段） | 产品默认 | v2 创建/编辑 UI 产品默认（P2） |
| v1 e2e/单测（约 54 个 v1 sketch spec、76 个树耦合 spec、138 个 v1 FeatureOp spec） | 默认 e2e 主体 | 按工具族先建 v2 对等 spec，再重写/删除；迁移/decoder fixture 保留 |
| editor vendored `SketchTools` 默认注册 | 产品显式关闭，但 editor 默认开启 | editor API/上游 subtree AIRR + 真栈工具清单（B-01）；当前不得改默认 true |
| 旧尺寸 trio vs 统一 `Sketch.Dimension` | 双 toolId；Agent 白名单仍可见 | B-02：Agent/ribbon 迁移到统一工具 + shared 契约列车 |
| `opDsl`/legacy Agent 工具面 vs manifest | 双清单漂移 | v2 DSL/manifest 成为唯一清单 + Agent 迁移（S-08/S-09） |
| `getFeatureFormModel` | web 无调用；私有 backend 可能实现 | 全 FeatureType 表单迁移后独立审计 |
| `LubanRpcInterface` 非草图旧 RPC（15 方法） | shared 已注册，公共仓无直接调用 | C5 KEEP-13 独立静态+运行审计；不与草图 C5 混删 |

---

## 5. C 类：必须保留（禁止以“旧”删除）

- v1 产品默认写/读：`SketchDialog`、`useSketchSystem`、`useFeatureSystem.getFeatureTree`；
- legacy 解码/兼容：`createLegacySolvedSnapshot`、`planSketchV2Write`、`readSketchParams`、`classifyLegacySketchRef`、`LegacyRef`、`LegacyHistoryRowV1`、`stableId` 回退；
- 稳定错误码与 fail-closed：`SCHEMA_PRE_M3_104_UNSUPPORTED`、`history/read-disabled`、`history/read-unavailable`、`canonical-history-base-unavailable`、R2 版本门；
- fixture/corpus/gold：`e2e/imodel-fixtures/*`、`e2e/fixtures/onshape-tutorial2/gold/*`、`e2e/examples/corpus/*`、`scripts/fixtures/*`；
- 迁移：`getSketchV2MigrationReport`/`applySketchV2Migration`/`verifySketchV2Migration` 与迁移对话框/真栈脚本；
- 旧客户端握手：`interfaceVersion` 1.92.0 / 1.1.0、`handshake-incompatible`；
- 安全审计与冻结：三旧编辑方法 undefined 断言、`direct-edit`/`agent` denylist、`check-*-freeze.mjs`、`check-v1-freeze.mjs`；
- 标准选择/undo：`internal/selection-authority.ts`、`useUndoRedo`、viewer 快捷键；
- 新 v2/default-off 代码：shared `history-*`/`feature-*`/`identity-*`、web `sketch-v2-*`/`HistoryTreeReadDiagnostics`、v2 e2e runner/config。

---

## 6. D/E 类：重复与生成物

| 项 | 处置 |
|---|---|
| `docs/api-specs/luban-rpc.json` | **过期生成物**：仍含已删除的 `startEditCommand/callEditMethod/finishEditCommand` 与 `LubanRpcInterface-1.0.0`；应运行 `pnpm gen:openapi` 重新生成并接 drift gate，**不得手改** |
| `docs/contracts/contract-bundle.json`、freeze JSON | 生成/校验脚本维护；`source.dirty=true` 不得当发布证据 |
| `luban-cad/packages/shared/src/generated/feature-manifest.json` | 由 registry/overlay/freeze 生成；改源后 `--update`，不手改 |
| `NativeInterfaceContract.generated.ts` | 由 native baseline 生成器维护；不手改 |
| dist/lib/test-results/playwright auth 输出 | 构建/测试缓存；重建或清理，不入库 |
| `opDsl` vs manifest、`Mirror/Pattern` 双语义、`ViewCube` 双实现、ProjectExtents 双实现 | 先定权威（B-03/V-05 等），标记 deprecation；不按“旧”裸删 |

### 6.1 需单独修正的真实性缺口（非删除）

- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts` 的
  `sketchSlot: 'full'` 与能力账本 `partial` 不一致，应按
  `STATUS-DEFINITIONS.md` §1.1 第 4 条修正或登记例外；不得保留双口径。
- `useHistoryTreeRead.ts` 文件头“未接任何 UI/产品入口”已过期（隐藏诊断面板已接），只改注释。

---

## 7. 执行顺序与 HITL

1. **Owner 决策**（A1-05/A1-06/A2-01/A2-03）：wire or delete、dock display 表单、
   legacy 演示 spec、params-write 接线。
2. **PR-A1**：A1-01..A1-04 + 决策为 delete 的 A1-05..A1-07；每项附当前树检索证据。
   验证：web `tsc`/单测；不跑真栈；不重建 shared/editor/viewer。
3. **PR-A2**：A2-01/A2-02；A2-03 先接线后删。验证：shared/editor/viewer 重建 +
   web tsc/单测 + manifest/一致性校验。
4. **B 类**：仅在 C2–C4 exit 后逐项立 ADR/CCB，不在本次清理排期。
5. **E 类生成物**：单独 PR 重新生成 OpenAPI/freeze/bundle；不夹带在产品清理 PR。
6. 每个 PR 记录：候选路径、当前 HEAD、检索命令与结果、测试/构建命令与结果、
   回滚方式（`git revert`）、Owner 批准链接。

### 7.1 回滚

- A 类全部为源码/测试/脚本删除，无数据/契约变化；回滚 = revert 单个 PR。
- 不涉及 iModel/schema/参数迁移；若发现任何 shared 导出被私有 backend 消费，
  立即 revert 并转入 B/C 类评估。

---

## 8. 本轮未做与边界

- 本计划基于**只读静态检索**；未运行测试、e2e、构建或真栈，测试计数来自
  历史文档/扫描，不是本次执行证据。
- 未删除任何文件；未改变 v1 默认、能力状态、接口冻结、Gate/Stage/发布状态。
- 未审计仓外私有 backend 对 shared 导出的消费；A 类不包含 shared 导出删除。
- 行号与引用会随合并漂移；执行前必须重新扫描当前 HEAD，并以本计划 §3 的
  验证命令为准。
