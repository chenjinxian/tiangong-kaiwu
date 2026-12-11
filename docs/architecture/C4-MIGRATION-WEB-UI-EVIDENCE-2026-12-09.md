# C4 v1→v2 草图迁移 Web HITL UI 证据（2026-12-09）

> 状态：**Default-off Web HITL UI 实现 + 单元测试证据；不是真栈产品 UI 证据、
> 不是真实用户数据迁移、不是 CCB 签收、不是能力启用、不是发布、不是 Gate/Stage
> 证据。**
> 授权：Owner 2026-12-09 决策
> `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`（C4 可映射迁移 +
> X-30 recreate-only；先 inventory/dry-run/report，后 HITL 迁移；真实数据迁移须
> 备份/确认/回滚）。RPC 依据：
> `docs/architecture/C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
> 未 commit/push/publish；未触碰真实用户数据；未启用任何能力。

---

## 1. 范围与结论

本切片交付 **Web 侧 HITL 迁移 UI**：默认产品构建不可见；仅
`VITE_SKETCH_V2_MIGRATION_UI=enforce` 构建渲染文档菜单入口与单对话框状态机。
打开即只读 dry-run；用户必须显式确认；提交只调 `applySketchV2Migration` 并携带
同一 `reportHash` + `confirm:true`；可选只读 `verifySketchV2Migration`。UI
不创建/恢复备份、不自动重试、不轮询、不写 legacy v1 DTO。

未修改：后端/RPC/shared 契约/migration service、capability 表、工具注册表、
C2 工具文件（`SketchCreateTool.ts`/`sketch-v2-write-logic.ts`/`sketch-*-v2-logic.ts`）
与 conic/fitSpline/normal 工具。

---

## 2. 构建期门（default off）

| 项 | 行为 |
|---|---|
| env | `VITE_SKETCH_V2_MIGRATION_UI`，`off` \| `enforce` |
| 缺省/空串 | `off`（无诊断；默认产品构建） |
| 合法值 | `trim` + 大小写不敏感 |
| 非法值 | fail-closed 到 `off`，稳定诊断 `web-sketch-v2-migration/invalid-mode`，`path=VITE_SKETCH_V2_MIGRATION_UI` |
| 渲染门 | **仅 enforce** 构建渲染菜单入口与对话框；off/缺省/非法时零渲染 |
| 诊断面 | 非法值时渲染隐藏 `data-testid="sketch-v2-migration-ui-config-issue"`（`data-code`/`data-path`） |
| capability | **未改/未翻**；工具注册表/ribbon 零改动 |
| 入口 | 文档汉堡菜单（`DocumentMenuBar`）唯一入口；无连接/会话时入口禁用（不猜库键） |
| 启动上下文 | `iModelKey=connection.key`、`sessionId=useEditorSession`、`canApply=canEdit && leaseOk` |

实现：`src/modules/part-studio/internal/sketch-v2-migration-ui.ts`
（`resolveSketchV2MigrationUiMode`）。单测断言缺省/空串/合法/非法矩阵，以及
DocumentMenuBar 的 off/enforce/无上下文/非法值四种构建形态。

---

## 3. HITL 单对话框状态机

实现：`src/modules/part-studio/dialogs/SketchV2MigrationDialog.tsx` +
`internal/sketch-v2-migration-ui.ts`（reducer/提交门）。

### 3.1 状态

- 报告：`idle | loading | ready | error`（打开即自动只读 dry-run 一次；手动
  「重新生成预览」可重跑；无自动重试/轮询）；
- 提交：`idle | submitting | success | error`；
- 校验：`idle | loading | success | error`（与提交解耦）；
- `confirmed`（显式勾选备份/逐项后果）、`scope`（`mappable` 缺省 /
  `recreate-only` 显式）、`reportStale`（同一 `reportHash` 不得再提交）。

### 3.2 流程与载荷

1. 打开 → `getSketchV2MigrationReport(iModelKey, undefined, sessionId)`（只读；
   文档级，未传 `partStudioId`）；
2. 展示分类计数（total/mappable/needs-review/recreate-only/already-v2）、逐草图
   稳定 `sketchElementId`/classification/designResolution/reason/commitAllowed、
   逐项 `items`（itemKind/legacyKey/resolution/reason/reselectRequired）、
   `reportHash`、报告 issues；
3. 用户勾选确认后提交 → **精确载荷**
   `{ reportHash: <本次报告>, confirm: true, scope: state.scope }`；
   `mappable` 只在 `formatReady` 且候选 > 0 时允许；`recreate-only` 仅显式
   选择，并按 RPC 语义呈现服务端零写结果（X-30 标记）；
4. 结果逐项显示 `migrated`/`already-migrated`/`skipped-not-mappable`/
   `recreate-only` + `errors`；不整批假成功；
5. `sketch/base-stale` → `reportStale=true`、清空确认、提示手动重新 dry-run；
   不自动重试提交；成功后同一 `reportHash` 同样不可复用（须重新 dry-run）；
6. 「只读校验」→ `verifySketchV2Migration(iModelKey, { reportHash }, sessionId)`，
   显示 checks/sketches/outputs/currentReportHash；不迁移、不生成 output/Region；
7. 提交中禁用重复点击/关闭；同步 `applyInFlight` ref 防同 tick 双发；
8. 失败按稳定 `sketch/*` 码本地化，同时显示原始 `code`/`error`/`path`/
   `diagnostics`（不隐藏错误）；未知码回落通用键并显示原始码。

### 3.3 备份与回滚

- UI **不创建/恢复备份**；文案明确要求先完成备份（受支持路径：CLI 文件备份 +
  rollback），并说明迁移按草图逐项提交、失败需用备份回滚。
- `sketch/base-stale` 分支不自动续跑；调用方须重新 dry-run 后再次人工确认。

---

## 4. 安全/边界

1. **默认 off**：默认构建菜单/对话框零渲染；后端 `SKETCH_V2_MIGRATION_RPC`
   默认 off 时，enforce Web 构建的 dry-run 会得到
   `sketch/migration-disabled` 并本地化显示（预期，零写）。
2. **无真实数据迁移**：本切片未触碰真实/用户文档；UI 单测全部 mock RPC。
3. **无 v1 写**：未调用 `updateSketch` 或任何 legacy v1 写通道。
4. **无第二套迁移/写 API**：只调用既有三个 additive migration RPC；未改
   backend/RPC/shared/migration service。
5. **无能力翻转**：`internal/capabilities.ts` 未改；ribbon/注册表/工具不变。
6. **C2 工具文件未动**：`SketchCreateTool.ts`、`sketch-v2-write-logic.ts`、
   `sketch-*-v2-logic.ts`、conic/fitSpline/normal 工具均未修改。
7. **文档级范围**：报告/提交覆盖文档全部草图行；UI 未传 `partStudioId`（不缩小
   范围，避免无效 scope 提示）。

---

## 5. 变更文件

新增（Web）：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-migration-ui.ts`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchV2MigrationDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchV2MigrationDialog.css`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-migration-ui.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/SketchV2MigrationDialog.test.tsx`

修改（Web）：

- `luban-cad/apps/web/src/modules/part-studio/components/DocumentMenuBar.tsx`
  （enforce 菜单入口 + 对话框宿主 + 非法 env 诊断）
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioTopBar.tsx`
  （转发迁移启动上下文）
- `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx`
  （由 `useEditorSession` 提供 iModelKey/sessionId；`canApply=canEdit && leaseOk`）
- `luban-cad/apps/web/src/modules/part-studio/test/DocumentMenuBar.test.tsx`
  （新增 4 个构建门用例）
- `luban-cad/apps/web/src/common/i18n/locales/zh-CN/part-studio.json`
- `luban-cad/apps/web/src/common/i18n/locales/en/part-studio.json`
  （新增 `partStudio.sketchMigration.*`，zh/en 键集一致）

新增（本文档）：

- `docs/architecture/C4-MIGRATION-WEB-UI-EVIDENCE-2026-12-09.md`

未修改：`docs/README.md`、V2 执行计划、shared/backend 私有仓、任何迁移服务文件。

---

## 6. 测试与静态检查（实际执行）

工作目录 `luban-cad/apps/web`；命令均为 `corepack pnpm@10 exec …`。

| 项 | 命令 | 结果 |
|---|---|---|
| 新增/直接相关 | `vitest run sketch-v2-migration-ui.test.ts SketchV2MigrationDialog.test.tsx DocumentMenuBar.test.tsx` | **3 files / 46 tests PASS**（15 状态机/env + 9 对话框 + 22 菜单，含 4 个构建门用例） |
| 相邻回归 | `vitest run PartStudioPage.test.tsx part-studio-structure.test.tsx i18n.test.ts capabilities.test.ts PushChangesetDialog.test.tsx CreateNamedVersionDialog.test.tsx ribbon-registry.test.ts` | **7 files / 396 tests PASS** |
| Web 全量 | `vitest run` | **227 files / 3915 tests PASS，exit 0**（基线 225 files/3887 tests；本切片 +2 files/+28 tests；工作树含本切片外的既存修改，本切片未触碰） |
| TypeScript | `pnpm run build` 内 `tsc --noEmit` | **exit 0** |
| ESLint | 目标 8 文件 + `pnpm run lint`（全量 src/e2e） | **exit 0** |
| 构建 | `pnpm run build`（tsc + vite build） | **exit 0**（最终 40.39s；仅有既有 >500 kB chunk 警告） |

单元测试覆盖：默认 env 不渲染入口；enforce 渲染/无上下文禁用；非法 env 稳定
诊断；打开即 `getReport` 且 apply/verify 零调用（报告零写）；确认前不可 apply；
apply 载荷精确（`reportHash`/`confirm:true`/`scope`）；recreate-only 显式零写；
提交中防重入/禁关闭；base-stale 手动重跑且不自动重试；逐项结果/错误呈现；
verify 只读载荷与显示；i18n zh/en 键集奇偶；既有 Part Studio 结构与菜单序列
回归。

**未运行**：dev server、Playwright/e2e、隔离真栈、任何真实数据迁移。

---

## 7. 未做 / 不宣称

- 不宣称 C4 完成、Web UI 已真栈验证、v1 已退役、v2 对等/1:1；
- 不宣称真实/用户数据已迁移或已分类；未创建/验证真实备份或回滚演练；
- 不宣称迁移直接生成 output/Region；Region 仍 gated；
- 不宣称 CCB 已签收 1.90.0 scope 扩大；无 capability 翻转、无产品启用；
- 不宣称发布、无 Gate/Stage/release 变化；
- UI 为 jsdom 单测 + mock RPC；真栈产品 UI（HITL 点击链）留待后续波次；
- 报告/提交为文档级；UI 未实现按 `partStudioId` 缩小范围（RPC 当前也不缩小）；
- 备份/回滚仍由 CLI/调用方负责；UI 只做文案与流程门。

---

## 8. 回滚

- 构建 env 不设/设为 `off`，或移除 `DocumentMenuBar` 的条件入口：默认构建零
  UI、零行为；
- 无 schema/数据/capability/RPC 变更，无需数据迁移回滚；
- 后端 `SKETCH_V2_MIGRATION_RPC` 保持默认 off，即使 Web 构建为 enforce 也只会
  得到稳定 `sketch/migration-disabled`（零写）。

---

*Default-off C4 migration Web HITL UI evidence；2026-12-09；未 commit/push；
未发布；真实用户数据未触碰；Gate 不变。*
