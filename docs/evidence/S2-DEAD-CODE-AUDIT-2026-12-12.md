# S2 单轨清理审计（E1，2026-12-12）

> **状态：E1 静态审计；不是 E2/E3，不是能力/发布/Gate 证据。**
> 本记录对应 ADR-FT-08 S2a/S2b/S2c：删除 shared 内部 V1 命令信封、8 组安全死代码、
> 重新生成 OpenAPI。真栈/e2e **未执行**；不宣称任何能力 `supported/full` 或 release。

## 1. 范围与提交

| 项 | 值 |
|---|---|
| Task | `FT-08 / S2` |
| Branch | `refactor/shared-m01-single-track-cleanup`（squash 前的分支提交） |
| S2a | `624be4cff2` refactor(shared): remove internal V1 FeatureOp command envelope |
| S2b | `1303117652` refactor(web): remove dead legacy components and scripts；`8820a39826` refactor(viewer): update keyboard comments |
| S2c | `e5f3f628c4` docs(api): regenerate RPC OpenAPI from 1.92 source |
| S2 review fixes | `f8889c4343` unused test imports；`a49ab9afc9` render-showcase/comment cleanup；`fa57e40107` OpenAPI warning path normalization |
| Base | `de8b3889a2` docs(m01): adopt single-track v2-only route and RPC 1.92 floor |
| 性质 | E1（shared 构建/测试、web typecheck/lint/unit、freeze/bundle 静态检查） |
| 未执行 | 真栈 e2e、Docker、MS、native、发布 |

## 2. S2a 内部 V1 命令信封

- 删除 `luban-cad/packages/shared/src/modeling/feature-op-command.ts` 与
  `feature-op-command.test.ts`（test-only，不导出、不上 wire）。
- `af2-conformance.test.ts` 移除信封覆盖，保留 `history-tree-read` /
  `feature-port-read` 读一致性测试。
- `tsconfig.test.json` 移除测试入口。
- 代码零引用检查：`git grep "feature-op-command\|FeatureOpCommandV1\|FeatureOpGroupCommandV1"`
  在 `luban-cad`/`scripts` 为 0。
- **不改变** wire/RPC/schema/freeze；V1 RPC 方法仍保留至 paired backend 的 S5。

## 3. S2b 删除清单与审计

| 组 | 文件 | 审计方法 | 结果 |
|---|---|---|---|
| 1 | `apps/web/demo-full-flow.cjs`、`demo-no-store-check.cjs`、`demo-visual-check.cjs` | 全仓 import/package/CI 检索（排除互相引用） | 无产品引用 |
| 2 | `scripts/test-webhook-signature.js` | 全仓检索 | 0 引用 |
| 3 | `packages/editor/verify-config.sh` | import/CI/脚本检索 | 仅历史文档提及；文档已加删除注 |
| 4 | `apps/web/src/clients/auth/LubanAuthorizationClient.ts` + 自身测试 | 产品 import 检索 | 仅自身测试；无 barrel |
| 5 | `apps/web/src/modules/part-studio/hooks/useEditorKeyboard.ts` + 自身测试 | 产品 import 检索 | 仅注释/自身测试；注释已更新 |
| 6 | `.../components/DisplaySettingsPanel.tsx` + CSS + 自身测试 | 产品 import/测试 fixture 检索 | 未挂载；注释已更新；`e2e/render-showcase.spec.ts` 的已失效面板交互段已删除并注明 |
| 7 | `.../dialogs/PushChangesetDialog.tsx` + CSS + 自身测试 | 产品 import 检索 | 无产品 import；注释已更新；`partStudio.pushChangeset.disconnected` 键仍被创建版本断连提示使用 |
| 8 | `apps/web/e2e/examples/sample-assignment.spec.ts` | e2e/CI 检索 | `LEGACY`；仅 `EXAMPLE_UI_LEGACY=1`；验收由 `sample-assignment-scenario.spec.ts` 承担 |

- 删除均为 git 历史可恢复；未删除任何 v1 wire 方法、legacy read adapter、freeze 清单或旧库 fixture。
- `DisplaySettingsPanel` 的显示设置 hook `useDisplaySettings` 保留（ViewCube 仍使用）。

## 4. S2c OpenAPI

- `corepack pnpm@10 run gen:openapi`（工作目录 `luban-cad`）exit 0。
- 生成结果：45 个 path = **30 个唯一 `LubanFeatureRpcInterface-1.92.0` 路径** +
  15 个 `LubanRpcInterface-1.1.0` 路径；旧 `LubanRpcInterface-1.0.0` 编辑三方法路径与
  `LubanFeatureRpcInterface-1.18.0` 已消失。"60" 是版本串出现次数（path key + operationId），
  不是路径数。
- `info.version: 1.0.0` 是 OpenAPI 文档格式版本（生成器固定值），不是 RPC 版本；
  RPC 版本以路径与 `interfaceVersion` 为准。
- 生成器只产生 warning（unsupported type syntax / unresolved/derived type → free-form object），无失败；
  warning 中的文件路径已规范化为 `/`，避免 Windows 分隔符进入生成物。

## 5. 静态验证

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 --filter @luban-cad/shared run build` | exit 0 |
| `corepack pnpm@10 --filter @luban-cad/shared test` | 74 files / 2598 tests passed |
| `corepack pnpm@10 exec tsc --noEmit`（apps/web） | exit 0 |
| `corepack pnpm@10 --filter @luban-cad/web run lint` | exit 0 |
| `corepack pnpm@10 --filter @luban-cad/web run test` | 259 files / 4751 tests passed（jsdom canvas warning 为既有噪声，测试通过） |
| `corepack pnpm@10 --filter @luban-cad/shared run lint` | 8 个既有错误（未触碰文件）；`af2-conformance.test.ts` 0 新增 |
| `corepack pnpm@10 run typecheck:e2e`（apps/web） | exit 0 |
| `corepack pnpm@10 exec eslint e2e/render-showcase.spec.ts` | exit 0（`render-showcase` 为 opt-in demo，非 CI 套件） |
| `node scripts/check-contract-freeze.mjs` | PASS（1.92.0） |
| `node scripts/check-modeling-freeze.mjs` | PASS（41 modules） |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS |
| `node scripts/check-v1-freeze.mjs` | **FAIL（既有）**：`v1FeatureTypes` source `twistExtrude` 22 vs manifest 21；**非 S2 引入**，未运行 `--update` |

## 6. 未执行与限制

- 未启动 Docker/MS/Vite/Playwright 浏览器；真栈 e2e **未执行**，不得写 PASS。
- 未触碰 iModel/RPC/native/schema/事务；无 E2/E3。
- 未修复 `v1-freeze` 的 `twistExtrude` 既有漂移；需单独评审的 manifest 更新/S3 决策。
- 架构/历史文档中仍引用已删除 `feature-op-command.ts` 的段落（`INTERFACE-FREEZE-MATRIX.md:578`、
  `AIRR-EVALUATOR-2026-12-12.md`、`TECHNICAL-ARCHITECTURE-2026-12-12.md:91`、
  `LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md:151/330-331`）作为历史/设计引用保留，
  不构成当前代码面；当前代码零引用。
- 不宣称 S2 完成 v2-only 产品路线；S3 才切换产品路由。
- 不宣称能力账本变化、Gate/Release 变化或任何 `supported/full`。

## 7. 复现

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @luban-cad/shared test
corepack pnpm@10 --filter @luban-cad/web run lint
corepack pnpm@10 --filter @luban-cad/web run test
cd ../..
node scripts/check-contract-freeze.mjs
node scripts/check-modeling-freeze.mjs
node scripts/check-rpc-validator-freeze.mjs
node scripts/check-contract-bundle.mjs --mode ci
node scripts/check-v1-freeze.mjs   # 既有 twistExtrude 漂移；未 --update
```
