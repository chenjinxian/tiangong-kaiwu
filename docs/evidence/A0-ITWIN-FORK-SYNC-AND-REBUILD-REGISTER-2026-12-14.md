# A0 iTwin fork 同步/重建登记（X-004，2026-12-14）

> **状态：A0 工程侧交付（E0/E1）；非冻结/非发布/非法律意见。**
>
> 日期：2026-12-14；槽位：A0；关联 taskId：X-004（`listed`，X-C2）；
> 证据等级：E0/E1（治理/登记；不含新执行的同步、构建或发布）。
>
> 本文只登记公开仓既有记录与规则，**本次未执行任何 `git subtree pull`、
> rush/pnpm 构建、imdl worker 重拷、verify-stack 或发布**；表中历史结果均为
> 引用，不是本次复测。原文未记录处一律写“未记录/未执行”，不以推断补齐。

---

## 1. 目的与边界

- **目的**：为 X-004 建立一行式同步/重建台账：上游 commit → 冲突处置 →
  editor 删除检查单 → rush 重生成/构建 → imdl worker 重拷 → viewer `dist`
  一致性 → shared/editor/viewer/web 构建 → verify-stack → push/release 状态。
- **边界**：A0 治理登记；`docs/UPSTREAM_SYNC.md` 与
  `docs/ITWINJS_CORE_MODIFICATIONS.md` 为**只读引用**，本文不改其既有记录；
  不修改 shared/backend/web/native 源码或生成物。
- **不手改生成物**：`lib/`/`dist/` 不得手改（registry X-004 notes：
  `docs/superpowers/specs/phase1-task-registry.json` L6757；根 `CLAUDE.md`
  L47 P0-02、L53 P0-08）。
- **来源**：`docs/UPSTREAM_SYNC.md`、`docs/ITWINJS_CORE_MODIFICATIONS.md`、
  根 `CLAUDE.md`、`docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md`、
  `docs/evidence/VERSION-UNIFICATION-2026-12-13.md`、`.github/workflows/ci.yml`
  的公开文本；私有仓内容不在公开仓展开。
- **证据等级说明**：E0/E1 只表示治理记录与静态规则核对；不构成构建、真栈、
  QA 或发布证据。

---

## 2. 同步台账（逐次）

> 依据：`docs/UPSTREAM_SYNC.md`「同步记录」L141-193；2026-12-13 行依据
> `docs/evidence/VERSION-UNIFICATION-2026-12-13.md`（本机构建列车，**不是**
> 上游同步）。列按任务 brief 固定。

| 日期 | 上游 commit | 方向/版本 | subtree squash 父 | 冲突文件与处置 | editor 删除检查单完成? | rush update/build 包集 | imdl worker 重拷? | viewer dist 一致性检查? | shared/editor/viewer/web 构建 | verify-stack | push/release 状态 | 证据来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-09-22（嵌套 fork 仓时期） | 未记录（原文未记上游 commit；本地 merge `6f260204a6`，编译/锁文件修复 `8feafd5efc`） | 5.9→5.14 | 不适用（嵌套 fork 仓时期，尚未采用单仓 subtree-squash 模型） | 原文未列冲突文件；仅记 merge 后的编译/锁文件修复 | 不适用（editor 收编 2026-10-22 之前） | 未记录 | 不适用（检查单 2026-10-23 起） | 未记录 | 未记录 | 未记录 | 未记录（同步 merge + 修复提交） | `docs/UPSTREAM_SYNC.md` L8、L191-193 |
| 2026-09-23 | `0b08bc37cc` | 5.14.0-dev.15→dev.17（上游提交 8） | 基线导入 `0b08bc37cc`（当日建立单仓 + subtree-squash） | `common/config/rush/pnpm-lock.yaml` 一处，按清单取上游版；上游无接口新增，无需补实现 | 不适用（editor 收编前） | 未记录（原文记工作区解耦：`rush.json`/`browser-approved-packages`/`common-versions`/`repo-state` 还原上游纯净版） | 不适用 | 未记录 | 未记录 | 未记录 | 未记录 | `docs/UPSTREAM_SYNC.md` L7、L177-190 |
| 2026-09-26 | `6407fdd4c5` | 5.14.0-dev.17→dev.19 | squash 谱系 `0b08bc37cc`→`6407fdd4c5` | `core/frontend/src/internal/tile/OrbitGtTileTree.ts` 一处（上游重写，不在自定义改动清单），取上游版 | 不适用（editor 收编前） | 未记录（原文仅记“首次带尾步自动检测的真实同步”） | 不适用 | 未记录 | 未记录 | 未记录 | 未记录 | `docs/UPSTREAM_SYNC.md` L7、L169-176 |
| 2026-10-03 | `8bdef3e3cd` | 5.14.0-dev.19→5.15.x（filter-repo 清史后首次同步；380 文件 +9967/-4175） | `6407fdd4c5`→`8bdef3e3cd` | `core/common/src/RenderSchedule.ts` 一处（fork 侧仅行尾规范化噪音），按“与上游逐字节一致”取上游版 | 不适用（editor 收编 2026-10-22 之前） | `rush update --bypass-policy`；`rush build --to @itwin/core-backend --to @itwin/core-frontend --to @itwin/editor-backend --to @itwin/editor-frontend` | 不适用（检查单 2026-10-23 起；原文未记重拷） | 未记录 | 未记录（原文未记 luban-cad workspace 构建） | **14/14**（原文记录；含私有仓 MS 262/8、WA 43/43；本次未复测） | 公开仓 `482b762`（同步 merge）→收口提交；私有仓 `2857cd5`；产物链 backend-20261003 重发（原文：MS tgz Release + 三镜像 GHCR 双 tag） | `docs/UPSTREAM_SYNC.md` L6、L143-167；`docs/ITWINJS_CORE_MODIFICATIONS.md` L8-10 |
| 2026-12-13（本机构建，非同步） | 不适用（未同步上游；vendored `itwinjs-core` 追踪基线仍为 `8bdef3e3cd`） | 1.94 本地构建列车（shared→editor→viewer→web） | 不适用 | 不适用 | **未执行**（2026-10-22 收编后无同步，检查单未被真实演练） | 未运行 rush 同步构建；workspace 构建按 shared→editor→viewer→web | **未执行** | **未执行**专项比对（仅 viewer 构建 exit 0） | shared exit 0；editor common/backend/frontend exit 0；viewer exit 0；web `tsc --noEmit && vite build` exit 0 | **未记录/未执行** | **未 push/未发布/未重建部署镜像；非 QA** | `docs/evidence/VERSION-UNIFICATION-2026-12-13.md` L15-18、L36-37、L41-45；基线见 `docs/ITWINJS_CORE_MODIFICATIONS.md` L8-9 |

**台账注记**

- 2026-10-22 之前 editor 模块仍在 fork 内维护（收编决策见
  `docs/ITWINJS_CORE_MODIFICATIONS.md` L502-506），故 2026-10-03 及以前各次
  同步**不需要**执行 editor 删除检查单；2026-10-22 之后**尚无公开同步记录**，
  该检查单、imdl worker 重拷检查单与 core commit/read hooks 检查单在真实同步中
  均未被演练。
- 2026-10-03 的 verify-stack 14/14、MS 262/8、WA 43/43 为原文历史记录
  （`docs/UPSTREAM_SYNC.md` L164-166）；其中私有仓结果公开仓不可复测，本文
  不重新验证。
- `docs/ITWINJS_CORE_MODIFICATIONS.md` L8-10 记录“基准 upstream master
  `8bdef3e3cd`（5.15.0-dev.2；2026-10-03 同步后基线）”，即此后无新同步。
- `docs/evidence/VERSION-UNIFICATION-2026-12-13.md` L34 记录 vendored
  `itwinjs-core` 无 tracked/untracked 代码改动、“subtree 同步待 P0 复测”。

---

## 3. 构建顺序规则

1. **固定顺序 shared → editor → viewer → web**：根 `CLAUDE.md` L183 明确
   workspace 产物顺序，L288 重申 shared → editor → viewer；
   `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md` L129-139 将同一顺序列为
   E2/E3 构建前置；`.github/workflows/ci.yml` L200-213 按序构建
   `@luban-cad/shared`、editor 三包、`@luban-cad/viewer`，再构建
   `@luban-cad/web`。
2. **editor 导出变化必须重建 viewer `dist`**：删除/改名 editor 导出后不重建
   viewer `dist`，会让 Vite 加载旧代码并导致整表工具注册失败
   （`CLAUDE.md` L183）；P0-08 将“改 editor 导出后不重建 viewer `dist`”列为
   禁止（`CLAUDE.md` L53）。`CLAUDE.md` L288 再次强调该规则。
3. **不得手改构建产物**：`packages/shared` 有 `dist/`、`packages/editor/*` 有
   `lib/`、`packages/viewer` 有 `dist/`，均为构建产物，须由构建生成
   （`CLAUDE.md` L183；P0-02 `CLAUDE.md` L47；registry X-004 notes L6757）。
4. **web 镜像单独重建**：web 镜像不随 `fetch-backend`/compose pull 更新；
   `apps/web` 或 `itwinjs-core` 有更新须 `scripts/rebuild-web.ps1` 重建
   （`CLAUDE.md` L266；脚本 `scripts/rebuild-web.ps1` 存在）。
5. **imdl worker 快照与主包成对**：`parse-imdl-worker.js` 必须从
   `itwinjs-core/core/frontend/lib/public/scripts/` 重拷到
   `luban-cad/apps/web/public/scripts/`，与 `lib/esm` 主包同轮构建成对；
   `apps/web/Dockerfile` 构建尾有 cmp 字节对齐断言，漂移即构建红
   （`docs/UPSTREAM_SYNC.md` L111-113）。
6. **viewer `dist` 一致性的当前状态**：该一致性目前是构建前置/静态规则
   （TRUE-STACK-RUNBOOK L54-55），公开 CI 只按序构建各包、**没有**
   “editor 导出变更 → 重建 viewer → 比对”的自动门（`ci.yml` L200-213）；
   公开仓无该专项检查的执行记录（见 §5）。

---

## 4. editor 收编规则

- **归属**：editor 模块（frontend/backend/common）自 2026-10-22 起是
  `luban-cad/packages/editor/` 第一方包（包名暂保 `@itwin/editor-*`），fork
  内不再维护；上游 subtree 仍携带 `editor/` 目录，每次 `subtree pull` 都会
  把它带回（`docs/UPSTREAM_SYNC.md` L86-90；
  `docs/ITWINJS_CORE_MODIFICATIONS.md` L502-506）。
- **pull 后必办**（`docs/UPSTREAM_SYNC.md` L92-109）：
  1. `git rm -r itwinjs-core/editor/`，并连带删除孤儿 API 台账六件：
     `itwinjs-core/common/api/editor-*.api.md` 与
     `itwinjs-core/common/api/summary/editor-*.exports.csv`；
  2. 删除 `rush.json` 中 `@itwin/editor-common`/`@itwin/editor-backend`/
     `@itwin/editor-frontend` 三条 `projectFolder: editor/*`；
  3. 删除 `full-stack-tests/core/package.json` 与
     `test-apps/display-test-app/package.json` 的 `@itwin/editor-*: workspace:*`
     三行（不删则 `rush update` 因 workspace 依赖无对应项目而失败；两应用是
     上游本地测试壳，fork 内不再可编译，属已知搁置）；
  4. `rush update`（`CI=true`，非交互）重新生成 lockfile——自 2026-10-22 起
     “lockfile 与上游逐字节一致”**对该 lockfile 失效**：冲突时照旧先取上游
     版本，随后必须紧跟本步重生成（`docs/UPSTREAM_SYNC.md` L104-105；
     根 `CLAUDE.md` L279 的同步/“绝不手工合并 lockfile”规则仍适用，但
     lockfile 的逐字节一致性例外已登记）；
  5. 验证 `rush build --to @itwin/core-frontend --to @itwin/core-backend`；
     editor 三包构建由 luban-cad pnpm workspace 负责（`pnpm --filter
     @itwin/editor-common --filter @itwin/editor-backend --filter
     @itwin/editor-frontend run build`；`apps/web` 的 `build:deps` 已如此
     接线）。
- **core commit/read hooks 检查单**：同步时按 `docs/UPSTREAM_SYNC.md`
  L115-139 复核 `assertIModelCommitAllowed`/`runIModelRead`/
  `withInternalIModelCommit` 调用点（机制见
  `docs/ITWINJS_CORE_MODIFICATIONS.md` §0.2 L54-81），只允许追加新漏斗，
  不得为通过上游新路径改成 ambient external-apply 旁路。
- **规则来源**：editor 收编决策与台账 `docs/ITWINJS_CORE_MODIFICATIONS.md`
  L502-506；根 `CLAUDE.md` L278-279；同步脚本
  `scripts/sync-from-upstream.sh`（等价于 `git subtree pull
  --prefix=itwinjs-core --squash upstream master`）。

---

## 5. 未执行/缺口清单

| 项 | 状态 | 依据/说明 |
|---|---|---|
| 2026-10-03 之后的上游同步 | **无记录/未执行** | 最近实例仍为 2026-10-03（`docs/UPSTREAM_SYNC.md` L6-8）；追踪基准仍 `8bdef3e3cd`（`docs/ITWINJS_CORE_MODIFICATIONS.md` L8-9）；`VERSION-UNIFICATION` L34“subtree 同步待 P0 复测” |
| editor 删除检查单（收编后） | **未演练** | 2026-10-22 收编后无同步记录；检查单文本见 `docs/UPSTREAM_SYNC.md` L86-109 |
| imdl worker 重拷证据 | **无记录** | 检查单 2026-10-23 起（`docs/UPSTREAM_SYNC.md` L111-113）；无同步后重拷记录 |
| core commit/read hooks 同步复核 | **未演练** | 检查单 2026-12-05 起（`docs/UPSTREAM_SYNC.md` L115-139）；此后无同步 |
| viewer `dist` 一致性专项检查 | **未执行** | 无脚本/CI 门；仅有构建顺序规则（§3）与 E2/E3 前置文字（TRUE-STACK-RUNBOOK L54-55） |
| 托管 native ctest/CI | **未覆盖** | X-09（`docs/architecture/EXCEPTIONS.md` L18）；`ci.yml` L12-13 明示不覆盖 native ctest（需 self-hosted） |
| 2026-12-13 构建 | **仅本机 exit 0** | 非 push/非发布/非 QA（`VERSION-UNIFICATION` L3-5、L36-37） |
| 本次构建/同步/verify-stack | **未执行** | 本文件仅登记，未运行任何命令 |

**结论（如实）**：X-004 验收的“同步记录/构建顺序”证据部分依赖既有公开记录；
**最新状态未验证**；2026-10-03 之后没有可引用的上游同步、发布级重建或发布记录
（2026-12-13 只有本机构建列车，见 §2）。

---

## 6. 不宣称清单 + 关联任务与验收对照

### 6.1 不宣称

- 不宣称 2026-10-03 之后已完成任何上游同步，或当前 fork 与上游最新 master 一致。
- 不宣称 viewer `dist` 已验证与 editor 导出一致；不宣称 imdl worker 快照已与
  当前 `lib/esm` 主包逐字节一致。
- 不宣称托管 native ctest/CI 通过（X-09 未关闭）。
- 不宣称 2026-12-13 本机构建为 QA、artifact-mode 或发布级证据；不宣称任何
  镜像/产物已发布。
- 不宣称任何接口/schema 已冻结；本文不改变 Gate/Stage/Release/能力账本。
- 本文未修改 `docs/UPSTREAM_SYNC.md`、`docs/ITWINJS_CORE_MODIFICATIONS.md`
  的既有记录，未修改任何构建产物或源码。

### 6.2 关联任务与验收对照

| taskId | registry 验收/notes | 本文对应 | 结论 |
|---|---|---|---|
| X-004 | 验收“同步记录/构建；shared→editor→viewer→web 顺序”；notes“既有 fork；无新冻结；不得手改 `lib/`/`dist/`；viewer `dist` 一致性”（`docs/superpowers/specs/phase1-task-registry.json` L6752-6757） | §2 台账；§3 构建顺序；§4 editor 收编；§5 缺口；§6 不宣称 | 登记完成（E0/E1）；验收证据为既有公开记录 + 未执行项登记；registry 状态仍 `listed`（L6754）；**最新同步/重建未验证** |
