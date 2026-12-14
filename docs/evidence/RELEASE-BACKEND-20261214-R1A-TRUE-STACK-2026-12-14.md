# Release backend-20261214-r1a 真栈证据（2026-12-14）

> 证据等级：本机 artifact 模式真栈 smoke + 发布镜像 UI smoke。**不是**全量 e2e，
> 不含独立 QA 签收、SBOM 或签名/attestation；不得用于生产结论。
> 本文不记录私有仓路径、密钥或私有 provenance 内容。

## 1. 环境与版本

- 公开源：`main`（发布记录提交 `0843d80f9f042f636156572ac66198c0522a9915`；
  tag `backend-20261214-r1a` 指向该提交）。
- Feature RPC 契约：`1.95.0`；`LubanRpcInterface`/IPC：`1.1.0`；
  modeling-contract/1 `sha256:427a321887f4…`。
- 产物：`modeling-server-win-x64-backend-20261214-r1a.tgz`
  （1,617,943,157 B；sha256
  `90ca59a15441cca767e557236469a2433c307dce72cab659128c6eceedac3d91`）。
- native：`@bentley/imodeljs-native` 5.15.5（explicit-delivery dev build）。
- web 镜像：`ghcr.io/chenjinxian/luban-web-public:backend-20261214-r1a`
  （`GIT_COMMIT=cd96b93f4198`；E2E hooks 关闭；B-model 开）。

## 2. 契约门（release 模式）

```text
node scripts/check-contract-bundle.mjs --mode release \
  --artifact dist-backend/modeling-server/provenance.public.json
→ contract bundle OK: LubanFeatureRpcInterface 1.95.0,
  LubanRpcInterface 1.1.0, IPC 1.1.0, modeling-contract/1 (sha256:427a321887f4...)
  source b3f81787d8715fcffc57716076ac9c0d1a83244d (clean)
  note: shared package semver 1.0.0 differs from interfaceVersion 1.95.0
exit=0
```

## 3. artifact 模式握手

- `fetch-backend.ps1 -LocalArtifact <tgz>` → 解压完成，契约一致 1.95.0。
- `start-ms-host.ps1 -Detach` → `GET /health` 200（日志 native 横幅
  `using dev build from …`；provenance：native=5.15.5、source=explicit-delivery、
  devBuild=true）。
- `GET /rpc/metadata` → 含 `LubanFeatureRpcInterface-1.95.0` 与
  `LubanRpcInterface-1.1.0`。
- 打包断言（构建日志）：release lock frozen（lockfileVersion=3、
  dependencies 20/20、packages 673）；真实 `tsc`；`@itwin/core-common` 唯一；
  `@luban-cad/shared` 无 `node_modules`；flatbuffers 顶层/下沉断言；
  native load probe OK；slvs 矩形 sync+async probe OK；job_object probe OK。

## 4. verify-stack（artifact MS + 发布 web 镜像）

命令：`powershell -NoProfile -File scripts/verify-stack.ps1`
结果：**16/17 通过，1 WARN，退出码 0**。

| Step | 结果 | 关键输出 |
|---|---|---|
| A | OK | HUB :5400/health 200；MS :5401/health 200；web :5301 200；WA :5402 200；azurite :10500 400（视为 up） |
| B | OK | 登录 200（admin）；iTwin 201；iModel 201；baseline 5 次轮询后 initialized；iModel/iTwin 清理 204 |
| C | OK | WS 握手 101（cookie，无 query token）；无凭证 401 |
| D | OK | MS 日志 `using dev build from …`；provenance native=5.15.5/source=explicit-delivery/devBuild=true；rpc=1.95.0 |
| E | OK | web 镜像 revision 与最新 web 源提交一致 `cd96b93f4198` |
| F | **WARN** | hub 作为 release compose 项目容器运行且 `:5400/health` 200；本仓根 `docker compose ps -q imodelhub` 为空，挂载/陈旧比较被跳过；不扣退出码 |
| G | OK | web/MS Feature RPC 契约 1.95.0/1.95.0（同代） |

## 5. 发布 web 镜像 UI smoke

工作目录：`luban-cad/apps/web`

```text
PLAYWRIGHT_BASE_URL=http://localhost:5301 \
  npx playwright test e2e/documents.spec.ts -g "筛选切换" --reporter=line
→ Running 2 tests using 1 worker
  [setup] auth.setup.ts › authenticate  passed
  [chromium] documents.spec.ts › 筛选切换：默认我的文档真实数据（≥1 文档）→ 最近 → 收藏  passed
  2 passed (1.6m)
```

同目录 `test-results/.last-run.json`：`status=passed`、`failedTests=[]`。
发布镜像 E2E hooks 关闭，依赖 `__lubanE2EApp` 的零写/编辑 spec 未对本镜像执行。

## 6. 发布面核对（2026-12-14 发布后）

- GitHub：`isDraft=false`、`isPrerelease=true`、tag `backend-20261214-r1a`
  指向 `0843d80f9f…`；远端 tag 存在。
- 资产（均 `state=uploaded`）：
  - `.tgz` 1,617,943,157 B，digest `sha256:90ca59a1…3d91`；
  - `.tgz.sha256` 115 B，digest `sha256:3291efff…2599`；
  - `.provenance.public.json` 9,990 B，digest `sha256:494003b7…79bb`。
- GHCR 远端 digest（`docker buildx imagetools inspect` 独立复核）：
  - web `sha256:6f3335ae8ce0…fdb8`（本次重建）；
  - hub `sha256:e1a52ad2b2ce…b003c`、WA `sha256:7c4c170744ec…7eed1`、
    BFF `sha256:33dc3b885029…40fb5`（与 `backend-20261129b` 逐字节相同）。

## 7. 未执行 / 边界

- 未执行全量 e2e；未执行独立 QA 签收。
- 无 SBOM、无产物签名/attestation、无满足 `--require-release-evidence` 的
  release-manifest；`release-gate.ps1` 全量门未通过。
- 1.92 回滚对不存在；回滚目标为 `backend-20261129b`（1.85.0）。
- 不得将本证据用于 `supported`/`full` 或生产发布声明。
