# @luban-cad/web

玄镜CAD 下一代 Web 应用（web M0 基座）。

## 先 build 后 dev

本应用经 pnpm workspace 以 `workspace:*` 引用仓内 `link:` 包（`@luban-cad/shared`、
`@luban-cad/viewer`），而 viewer 的入口是**构建产物**
（`main: ./dist/index.js`），并非源码直引。**全新检出或重装依赖后，必须先在这些
workspace 包内跑 `pnpm build` 产出 `dist/`，再回 apps/web 跑 `pnpm dev`**——
否则 Vite 解析不到包入口，dev server 直接起不来（或运行期报模块缺失）。

## public/scripts/parse-imdl-worker.js（快照，勿手改）

`publicPath: '/'`（viewer `web-initializer.ts`）下，core-frontend 的
ImdlParser 按 `<origin>/scripts/parse-imdl-worker.js` 取 imdl tile 解码
worker；该文件缺席时 SPA 回退返回 index.html 当 JS——worker 静默死亡、
几何渲染不出（publicpath-worker-404 教训，2026-10-09/2026-10-22 两代实证）。
本目录快照 = `itwinjs-core/core/frontend/lib/public/scripts/parse-imdl-worker.js`
的拷贝（dev vite publicDir 与 Docker 生产构建同一来源）；**itwinjs-core 上游
同步/重编译后须重拷对齐**（worker 与 lib/esm 主包版本漂移同病）。生产镜像
在 `apps/web/Dockerfile` 构建尾有硬断言（dist 缺该文件即构建失败）。

## 测试与 e2e 类型门禁

- `pnpm test`：Vitest 单测。
- `pnpm typecheck:e2e`：Playwright specs + `playwright.config.ts` 的 tsc 门禁。
  主 `tsconfig.json` 只 include `src`/`vite.config.ts`，e2e 不在 `pnpm build`
  覆盖面内；本命令用 `tsconfig.e2e.json`（复用严格选项，全局 types 切 node）。
  改 e2e/helpers 后须单独跑，避免拼写/契约漂移要到真栈才暴露。
- `pnpm test:e2e`：先跑上述 tsc 门禁，再跑 Playwright 真栈（前置与配额见根
  CLAUDE.md；设置 `PLAYWRIGHT_BASE_URL` 时测已部署产物，否则自起/复用 :5300
  dev server）。仅跑 Playwright 本身可用 `pnpm exec playwright test`。
- `pnpm lint`：覆盖 `src/**` + `e2e/**` + `playwright.config.ts`（e2e 至少过
  TS parser；细则规则仍主要面向 src）。

### e2e 环境变量（隔离栈必须显式指定 Azurite）

默认 e2e 打本地栈：Hub `http://localhost:5400`、MS `http://localhost:5401`、
WA `http://localhost:5402`、Azurite blob 宿主 `http://127.0.0.1:10500`。
指向隔离栈时用下列进程环境变量（注意 `E2E_*` 与根 `.env` 是两套变量）：

| 变量 | 缺省 | 用途 |
|---|---|---|
| `E2E_HUB_URL` | `http://localhost:5400` | Node 侧 Hub 直连（API / auth refresh） |
| `E2E_MS_URL` | `http://localhost:5401` | Node 侧 MS HTTP RPC |
| `E2E_WA_URL` | `http://localhost:5402` | webhook-agent `/baseline/process` |
| `E2E_MAILDEV_URL` | `http://127.0.0.1:1080` | 分享/邀请确认邮件 |
| `PLAYWRIGHT_BASE_URL` | `http://localhost:5300` | 外部已部署 web（如 nginx `:5301`） |
| `E2E_AZURITE_ENDPOINT` | `http://127.0.0.1:10500`（仅默认本地栈） | baseline presigned PUT 的目标 origin |
| `E2E_SKIP_SEED_RESET` | 未设置 | `1` 跳过 auth.setup 的 A/B 种子重置（隔离夹具栈） |

**fail-closed 规则**：任一 base URL（`E2E_HUB_URL`/`E2E_MS_URL`/`E2E_WA_URL`/
`PLAYWRIGHT_BASE_URL`）不是对应默认本地端点且 `E2E_AZURITE_ENDPOINT` 未显式设置时，
`resetFixtureImodel` 会在任何 Hub 写操作/上传之前抛错——否则隔离运行会把 baseline
写进默认（live）Azurite `127.0.0.1:10500`。`E2E_AZURITE_ENDPOINT` 只接受 origin
（`http(s)://host[:port]`），不得带路径/查询/凭据；Hub 签发 URL 的
path/query（含 SAS）原样保留，只替换 scheme/host/port。

隔离运行必须使用隔离栈自己的 Azurite 发布端口，例如：

```powershell
$env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
$env:E2E_MS_URL           = 'http://127.0.0.1:15401'
$env:E2E_WA_URL           = 'http://127.0.0.1:15402'
$env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:20500'   # 与 live 10500 不同
```

端口示例取自现有隔离编排（DR drill Hub/MS/WA 15400/15401/15402、Azurite
20500；bench 隔离栈 Azurite 11500），按实际栈替换，禁止回落到 live 端口。
纯函数回归：`pnpm exec vitest run e2e/azuriteEndpoint.unit.test.ts`。

### workspace-runtime 三模式真栈 e2e（E-01..E-07）

`e2e/workspace-runtime-typed.spec.ts` 的行为由构建期 flags 决定，必须按
`on` / `off` / `invalid` 三种构建分别运行，不能把 on 用例跑在 off dev server
上。默认 `pnpm test:e2e` 仍使用主 `playwright.config.ts`（flags 缺省 off，
spec 缺省 `WORKSPACE_RUNTIME_MODE=off`）；三模式复跑使用 checked-in runner：

```powershell
$env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
$env:E2E_MS_URL           = 'http://127.0.0.1:15401'
$env:E2E_WA_URL           = 'http://127.0.0.1:15402'
$env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'

powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1
# 只跑某一模式： -Modes off
# 附带 N3B 零写：-IncludeN3B（只在 on 模式追加）
```

runner 会为每个模式在 `WORKSPACE_RUNTIME_WEB_PORT`（默认 15300）启动独立
Vite（`playwright.workspace-runtime.config.ts` +
`vite.workspace-runtime.config.ts`，不依赖临时 config、不复用 :5300），并
fail-closed 拒绝 live 默认端口。证据 JSON/日志写在
`%TEMP%\n9c-workspace-runtime-<timestamp>`，token 与绝对路径会被脱敏；
auth.setup 的 session 文件在运行后恢复原字节。它不启动/停止 Docker，也不触碰
live 栈。

### AF-2 W4 历史树读诊断真栈 e2e（default off）

`e2e/history-tree-read.spec.ts` 只由专用 `playwright.history-tree-read.config.ts`
运行（主 `playwright.config.ts` 下 skip），runner 为
`scripts/e2e-history-tree-read.ps1`。它验证：

- `-WebMode off`（构建期 `VITE_HISTORY_TREE_READ_MODE=off`）：即使 URL 带
  `?historyTreeDiagnostics=1` 也不渲染诊断面板，无 `getHistoryTree` WS 帧；
- `-WebMode shadow` + MS 后端 default-off：面板显式
  `data-code=history/read-disabled`；产品树仍由 `getFeatureTree` 驱动、
  单源、无写/undo/changeset 变化；
- 可选 on 阶段：需 operator 先以 `HISTORY_TREE_READ_MODE=on` 启动隔离 MS，
  再执行 `-WebMode shadow -Expect unavailable`，断言
  `history/read-unavailable` + `canonical-history-base-unavailable`。

runner 在 `127.0.0.1:15334` 自起 Vite（`vite.workspace-runtime.config.ts`，
`reuseExistingServer:false`），要求显式 `E2E_*` 隔离端点，拒绝 live 端口，
不启动/停止 Docker/MS。诊断面板不是产品入口，不接 FeatureTree/store；
typed rows/base 不在本套件证明范围。

shared 1.92 起 `getHistoryTree` 返回 `HistoryTreeReadResultV1 |
HistorySketchTreeReadResultV192`：hook 仅按 `schemaVersion ===
'history-tree-read/2'` 选择 V2 严格校验器，其余仍走 1.91 V1 校验；V2 摘要
读取真实 envelope 计数（`deferredRows`/`legacyRows`/`diagnostics`/`source`，
可为 `mixed`）并追加 `sketchRows`/`sketchPorts`/只读 `base.revision` 与
`schemaVersion`（仍只有计数/标量、不渲染行）。backend V2 映射未落地前 e2e
仍只覆盖 V1/不可用路径；default off 不变。

```powershell
$env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
$env:E2E_MS_URL           = 'http://127.0.0.1:15401'
$env:E2E_WA_URL           = 'http://127.0.0.1:15402'
$env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
$env:E2E_SKIP_SEED_RESET  = '1'   # 隔离夹具已 initialized 时

powershell -NoProfile -File scripts/e2e-history-tree-read.ps1 -WebMode off
powershell -NoProfile -File scripts/e2e-history-tree-read.ps1 -WebMode shadow
# on 阶段（隔离 MS 已置 HISTORY_TREE_READ_MODE=on）：
# scripts/e2e-history-tree-read.ps1 -WebMode shadow -Expect unavailable
```

