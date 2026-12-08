# 上游同步指南 (Upstream Sync)

如何把 [iTwin/itwinjs-core](https://github.com/iTwin/itwinjs-core) 官方 master 的更新同步到
**tiangong-kaiwu 单仓** 的 `itwinjs-core/` 目录（vendor 前缀，git-subtree squash 谱系）。

> 最近一次同步实例：**2026-10-03 完成 5.14.0-dev.19 → 5.15.x（上游 `8bdef3e3cd`，filter-repo 清史后的首次同步，subtree 谱系验证存活）**。
> 上一次：2026-09-26 5.14.0-dev.17→dev.19（基线 `6407fdd4c5`）；2026-09-23 dev.15→dev.17 + 仓库整合。
> 历史嵌套 fork 仓时期：2026-09-22 5.9→5.14 合并（merge `6f260204a6` + 修复 `8feafd5efc`）。

## 仓库模型（2026-09-23 起）

| 位置 | 角色 |
|------|------|
| `tiangong-kaiwu`（本仓） | **唯一 git 仓库**（origin: `chenjinxian/tiangong-kaiwu`） |
| `itwinjs-core/` | 依赖库源码 = iTwin 官方 + 自定义改动；以 subtree-squash 与上游同步 |
| `luban-cad/` | 鲁班CAD 应用目录（link: 消费 itwinjs-core 源码） |

上游远程：本仓 `upstream` = `https://github.com/iTwin/itwinjs-core.git`。

## 一键同步

```bash
bash scripts/sync-from-upstream.sh   # 于仓库根目录执行
```

REST 契约以 `docs/api-specs/`（官方 iTwin Platform OpenAPI 规格）为对照基准；SDK 面
必须官方形状，自研扩展路由须挂在官方资源下并显式标注。

统一部署（根 docker-compose.yml）：重建 itwinjs-core 后需 `docker compose build web`
（web 镜像按本仓源码构建；MS 为宿主进程，非 compose 服务）。

## 手动流程

```bash
git fetch upstream master
git subtree pull --prefix=itwinjs-core --squash upstream master
# 有冲突时解决后: git add -A && git commit --no-edit
# 完成后在下方「同步记录」追加一行
```

> squash 谱系保证 git 每次都能做三方合并；自定义改动集中在少量 `core/*` 文件
> （editor 模块已于 2026-10-22 收编 luban-cad，见下节），冲突面很小。
> **不要**手工改 `common/config/rush/pnpm-lock.yaml`——冲突时取上游版本。

## 冲突处理

（新模型）自定义改动集中在少量 `core/*` 文件（editor 模块已于 2026-10-22 收编
luban-cad，见下节）；lockfile / rush 配置与上游逐字节一致（合体工作区已解耦），
冲突一律取上游版本。

（历史经验——嵌套 fork 仓合体工作区时期，2026-09 同步 5.9→5.14 实测；保留备查）

1. **lockfile 冲突**：`common/config/rush/pnpm-lock.yaml` 不要手工合并——取 master 版本
   (`git checkout --theirs`)，然后跑 `rush update` 重新生成。上游删除了根目录
   `pnpm-lock.yaml`，跟随删除即可。

2. **`rush update` 报版本不一致** (`ensureConsistentVersions`)：把 occ 各 package.json
   的 vitest/vite/ws/tsx 等版本对齐到上游用的版本。

3. **pnpm 报 `No matching version found for @itwin/xxx@5.xx.0-dev.N`**：某个发布包
   （如 `@itwin/web-viewer-react`）的 peerDependencies 需要 itwin 包，pnpm 会拿
   workspace 当前版本号去 registry 找——但 dev 版本没发布。解法：在对应 occ 包里
   显式声明 `"@itwin/xxx": "workspace:*"`，让 peer 由本地链接满足。

4. **接口新增方法**：上游给 `IpcAppFunctions` 等接口加方法时，occ 的实现类
   （如 `AppFunctionIpcHandler`）要补实现。参照 `core/backend/src/IpcHost.ts` 里
   的官方实现照搬即可。

5. **依赖小版本升级的类型收紧**：vitest 4 的 `vi.fn()` 泛型、react-query 的
   `StaleTimeFunction`、@types/react 的 Profiler phase 新增 `'nested-update'`、
   iTwinUI 的 `menuItems` 回调要求返回 `Element[]`——都是局部小修。

6. **`git config` 注意**：Rush 有 git 邮箱策略检查（要求
   `xxx@users.noreply.github.com` 格式）。本地 rush 操作加 `--bypass-policy` 跳过即可，
   不影响提交本身。

## 路径搬迁注意事项（2026-09-23 实测，仍然适用）

仓库根曾整体搬迁（依赖库在其 `itwinjs-core/` 子目录），此后
`itwinjs-core/common/temp/last-install.flag` 会钉着旧
`rushJsonFolder`/`storePath`，rush 报 `Current PNPM store path does not match the last one used`
并拒绝安装。修复：把这两个字段改写为当前绝对路径，或 `rush update --purge` 全量重装。
另：工作区项目集变化后 pnpm 要清旧 `node_modules`，非交互环境报
`ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`——加 `CI=true` 环境变量即可（2026-09-23 实测）。

## editor/ 收编检查单（2026-10-22 起，每次同步必办）

**editor 模块（frontend/backend/common）已是 luban-cad 第一方包**（`luban-cad/packages/editor/`，
包名暂保 `@itwin/editor-*`），fork 内不再维护、上游也不会再更新建模功能。但上游 subtree 仍携带
`editor/` 目录——**每次 `subtree pull` 都会把它带回来**，pull 后必办：

1. **删目录**：`git rm -r itwinjs-core/editor/`（上游带回的 editor/frontend、editor/backend、
   editor/common 整体删除；`scripts/sync-from-upstream.sh` 尾部会检测并提示），并
   **括注连带删孤儿 API 台账六件**：`git rm itwinjs-core/common/api/editor-*.api.md
   itwinjs-core/common/api/summary/editor-*.exports.csv`（editor 三包的 extract-api
   产物，目录删后成孤儿）。
2. **删 rush.json 条目**：`@itwin/editor-common` / `@itwin/editor-backend` / `@itwin/editor-frontend`
   三条 `projectFolder: editor/*` 一并删除（上游带回）。
3. **删 fork 测试应用的 editor 依赖**：`full-stack-tests/core/package.json` 与
   `test-apps/display-test-app/package.json` 里 `@itwin/editor-*: workspace:*` 三行删除
   （上游带回；不删则 rush update 因 workspace 依赖无对应项目而失败。这两处源码仍
   import @itwin/editor——它们只是上游本地测试壳，fork 内不再可编译，属已知搁置）。
4. **`rush update`**（`CI=true`，非交互环境）重新生成 lockfile——上游 lockfile 含 editor
   importer 而目录已删，**「lockfile 取上游逐字节一致」原则自本日起对 lockfile 失效**：
   冲突时照旧先取上游版，随后必须紧跟本步重生成。
5. 验证：`rush build --to @itwin/core-frontend --to @itwin/core-backend`
   （editor 是叶子，core 链不依赖它；editor 的构建自收编起由 luban-cad pnpm workspace
   负责：`pnpm --filter @itwin/editor-common --filter @itwin/editor-backend --filter
   @itwin/editor-frontend run build`，apps/web 的 `build:deps` 已如此接线）。

## imdl worker 快照检查单（2026-10-23 起，每次同步必办）

- **重拷 web worker 快照**：`cp itwinjs-core/core/frontend/lib/public/scripts/parse-imdl-worker.js luban-cad/apps/web/public/scripts/`（源=`core/frontend/lib/public/scripts/`；worker 与 lib/esm 主包须同轮构建成对，上游同步/rush 重编译后不重拷即版本漂移——`apps/web/Dockerfile` 构建尾有 cmp 字节对齐断言，漂移即构建红；机理见 `luban-cad/apps/web/README.md`「public/scripts」节）。

## core 提交/读钩子检查单（2026-12-05 起，每次同步必办）

N9 R4/R15 在 core-backend 增加了默认 inert 的进程内 commit/read 注册点（详见
`docs/ITWINJS_CORE_MODIFICATIONS.md` §0.2）。上游同步时按以下清单复核：

1. **保留 hook 调用点**：`EditTxn.saveChanges`（native save 之前、含 `onClose`
   标志）、`IModelDb` 的 `closeIModel` shim/`performCheckpoint`/`StandaloneDb`/
   `SnapshotDb.beforeClose`（任何 native save/class-view 写/cache clear 之前）、
   `withPreparedStatement`/`withStatement`/`withQueryReader`/`withPreparedSqliteStatement`/
   `withSqliteStatement`/`createQueryReader` 批次、`Elements.tryGetElementProps`/
   `queryElementIdByCode`、`Models.tryGetModelProps`（屏障必须在既有 try/catch 外）、
   `IModelReadRpcImpl.queryRows/queryBlob`、`SchemaSync` 两处 `withInternalIModelCommit`。
   冲突时以 `assertIModelCommitAllowed` / `runIModelRead` / `withInternalIModelCommit`
   符号检索定位本 fork 块，按上游新结构重放。
2. **inert 语义**：未安装 guard/barrier 时不得改变任何上游行为；若上游新增了提交/读漏斗，
   先在本文件登记再决定是否加入 `IModelCommitOperation`/`IModelReadOperation`（只追加，
   host 策略在私有 `N9CoreModelHooks.ts` 同步消费）。
3. **API report**：`common/api/core-backend.api.md` 只用 `npm run extract-api`
   （core/backend）重新生成，不手改；新增 hook 符号保持 `@internal`。
4. **构建/回归**：`rush build --to @itwin/core-backend` 后跑
   `mocha --grep "IModelGuardHooks|IModel guard hooks"`（当前 24 例）及受影响
   EditTxn/SnapshotDb/StandaloneDb/IModelElements/IModelModels/QueryReaders 套件；
   私有 `modeling-server` 的 `N9CoreModelHooks.db.test.ts` 需随之转绿。
5. **禁止**：不要为通过上游新路径把 guard/barrier 改成 ambient external-apply 旁路；
   外部 apply 的提交只允许经宿主的显式 owner scope。

## 同步记录

### 2026-10-03（5.14.0-dev.19 → 5.15.x，filter-repo 清史后首次同步）

- **上游版本**：`6407fdd4c5` → **`8bdef3e3cd`**（上游约一周提交，380 文件 +9967/-4175）；
  私有依赖版本同步（细节归私有仓，不在公开同步记录展开）
- **谱系验证**：这是公开仓 git filter-repo 历史重写（2026-10-01，后端私有化）后的
  首次真实同步——subtree squash 谱系在重写后存活，`sync-from-upstream.sh` 一次走通
  （此前的 `git subtree split` 干跑演练已验证）。
- **冲突与处理**：仅 `core/common/src/RenderSchedule.ts` 一处（fork 侧仅行尾规范化
  噪音差异），按「与上游逐字节一致」原则取上游版（`git checkout --theirs`）。
- **rush 重建**：`rush update --bypass-policy`（1m48s）+ `rush build --to core-backend
  --to core-frontend --to editor-backend --to editor-frontend`（1m46s，增量）。
- **私有依赖联动**：版本门、构建与二进制替换细节由私有仓维护，不在公开同步记录展开。
- **新坑②（私有仓测试修正）**：ACIS blob 头时间戳**个位数日期日为空格填充**
  （`Oct␣␣3`），normalize 正则 `\d{2}` 只匹配零填充——9/23–10/02 全两位数日从未
  暴露，10/03 首现。私有仓 `TestHost.ts` 正则改 `{1,2}\d{1,2}`（非上游回归）。
- **新坑③（GitHub 100MB 上限）**：上游 `display-test-app/assets/` 的两个 .Tiles
  测试资产（278MB/347MB，上游仓以 LFS 存放，subtree 拉取变普通 blob）被
  `git add -A` 卷入 merge，push 被 pre-receive 拒（GH001）。处理：`git filter-repo
  --invert-paths --refs origin/main..main` 清洗本地未推提交 + .gitignore 挡
  `*.Tiles`。**上游同步后提交前必查 `git diff --stat origin/main.. | grep -iE
  '\.(Tiles|bim)'`**。
- **回归与产物**：私有仓 MS 262/8 + WA 43/43 全绿（零回归）；产物链 backend-20261003
  重发（MS tgz Release + WA/imodelhub/web 三镜像 GHCR 双 tag）；全栈 verify-stack
  **14/14**（新产物 MS 宿主 + 新基线三容器）。
- **提交**：公开仓 482b762（同步 merge）→ 收口提交；私有仓 2857cd5（normalize 正则）。

### 2026-09-26（5.14.0-dev.17 → 5.14.0-dev.19）

- **上游版本**：5.14.0-dev.17 → **5.14.0-dev.19**（基线 `0b08bc37cc` → `6407fdd4c5`）
- **冲突与处理**：仅 `core/frontend/src/internal/tile/OrbitGtTileTree.ts` 一处（上游重写），
  该文件不在自定义改动清单，取上游版本
- **私有依赖版本变化**：按私有仓流程跟进；公开同步记录不展开版本/构建细节。
- 首次带尾步自动检测的真实同步；`stays at` 分支已在合并完成后的重跑中验证

### 2026-09-23（仓库整合 + 5.14.0-dev.17）

- **上游版本**：5.14.0-dev.15 → **5.14.0-dev.17**（`0b08bc37cc`），上游提交数 **8**
  （版本推进 dev.16/17、Presentation `getElementProperties` 性能改进 #9743、
  5.13.5 changelogs）
- **冲突与处理**：仅 `common/config/rush/pnpm-lock.yaml` 一处，按清单取上游版本；
  上游无接口新增，无需补实现
- **工作区解耦**：`@luban-cad/*` 退出 rush 工作区，`rush.json`/`browser-approved-packages`/
  `common-versions`/`repo-state` 还原上游纯净版（此后 lockfile 与上游逐字节一致）
- **应用外迁**：冻结历史拷贝 → `luban-cad/`，以 pnpm `link:` 源码引用 itwinjs-core
- **仓库整合**：tiangong-kaiwu 成为唯一 git 仓库；itwinjs-core/ 以 subtree-squash 导入
  基线 `0b08bc37cc`，自定义改动（editor 工具集等）回灌为普通提交；luban-cad/ 并入本仓。
  旧嵌套仓历史已 bundle 备份仓外留存

### 2026-09-22（嵌套 fork 仓时期）

- 5.9→5.14 合并（merge `6f260204a6` + 编译/锁文件修复 `8feafd5efc`）

## 原则

- **本仓是唯一仓库**；对 `itwinjs-core/` 源码的修改要最小化，并记录在
  `docs/ITWINJS_CORE_MODIFICATIONS.md`（仓库根 docs/）
- 应用代码在 `luban-cad/`；itwinjs-core 内的历史拷贝目录已于 2026-10-29 删除
  （fork 本地整理），同步若带回须再删，见「旧应用拷贝检查单」
- 保持 `common/config/rush/pnpm-lock.yaml` 与上游逐字节一致是「随时同步」的关键
  ——不要为应用再生成锁文件。**例外（2026-10-22 起）**：editor/ 收编 luban-cad 后，
  每轮同步删目录后须 `rush update` 重生成 lockfile（见「editor/ 收编检查单」第 4 条）；
  冲突时仍先取上游版再重生成。重生成时 pnpm 若夹带少量与本次改动无关的传递依赖
  版本漂移（上游推进后重解析所致），属预期，不必逐一回拨
