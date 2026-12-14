# Release backend-20261214-r1a（公开预览候选，1.95.0 R1-1a）

> **非工业发布，非生产可用**。本 release 标记为 GitHub **Pre-release**，用于让团队成员与
> 外部体验者在同一版本上验证 1.95.0 R1-1a 契约与最小建模闭环。**未提供 SBOM、
> 产物签名/attestation、release-manifest，也未取得独立 QA 签收；1.92 回滚对不存在；
> 能力账本 full=0**。不得用于生产、合规、对外 SLA 或安全承诺。
>
> 前一个公开预览是 `backend-20261129b`（契约 1.85.0）。本候选的回滚目标即该版本。

- 日期：2026-12-14
- 发布状态：**已发布为 GitHub Pre-release**；tag `backend-20261214-r1a` 指向本记录
  提交 `0843d80f9f042f636156572ac66198c0522a9915`；三个资产均 `uploaded`
  （`.tgz` digest 与下方 sha256 一致）。
- 公开源：`main`（代码基线 `bd47069aeaab141d0705cddc6fdaf434546b224b3`；
  本发布记录提交 `0843d80f9f…` 为 tag 目标）
- Feature RPC 契约：`1.95.0`（source sha256 `07eaaec230ad223c…`）
- GitHub Release：<https://github.com/chenjinxian/tiangong-kaiwu/releases/tag/backend-20261214-r1a>
- Release 资产：
  - `modeling-server-win-x64-backend-20261214-r1a.tgz`
    - size：1,617,943,157 B
    - sha256：`90ca59a15441cca767e557236469a2433c307dce72cab659128c6eceedac3d91`
  - `modeling-server-win-x64-backend-20261214-r1a.tgz.sha256`
  - `modeling-server-win-x64-backend-20261214-r1a.provenance.public.json`（脱敏公开
    provenance；私有完整 provenance 不入公开仓/资产）

## 镜像（GHCR，tag `backend-20261214-r1a`）

| 镜像 | digest | 说明 |
|---|---|---|
| `ghcr.io/chenjinxian/luban-web-public` | `sha256:6f3335ae8ce0c5160ecbd7775c46da747867ef62b8f4431cbae8e04ea4befdb8` | 本仓源码重建（`GIT_COMMIT=cd96b93f4198`，R1-1a；E2E hooks 关闭，生产行为）；`VITE_B_MODEL_ENABLED=true` |
| `ghcr.io/chenjinxian/imodelhub-public` | `sha256:e1a52ad2b2cea00480eac06c9b1e68ca7c8d826453b60cf97e859714d30b003c` | 与 `backend-20261129b` 内容逐字节相同，仅按新 tag 重推 |
| `ghcr.io/chenjinxian/luban-webhook-agent-public` | `sha256:7c4c170744ec8d61cd35056beb9c9b0eda2b14af7083b362540df5af5d67eed1` | 同上 |
| `ghcr.io/chenjinxian/luban-bff-public` | `sha256:33dc3b88502912fc034f0587216afd683be0649fb6bfb20ad3645ba061940fb5` | 同上 |

`scripts/fetch-backend.ps1 -Tag backend-20261214-r1a` 会把该 tag 写入 `.env` 的
`LUBAN_RELEASE_TAG`；compose 的四个公开镜像与 MS 产物同 tag。hub/WA/BFF 的 digest
与 `backend-20261129b` 完全相同，本 train 未修改其内容；只有 web 与后端产物更新。

## modeling-server 产物

- 契约：`LubanFeatureRpcInterface.interfaceVersion=1.95.0`；产物内
  `provenance.public.json` 记录的 `rpc.interface`/`rpc.version` 与之相同。
- 私有 backend 源提交：`0fc055b35fbf1efb57f597f0ce4930f4a186618b`（R1-1a 配对已合并；
  公开仓只记录 provenance 中的该标识，不含私有路径/源码）。
- native：`@bentley/imodeljs-native` `5.15.5`，dev build（`source=explicit-delivery`，
  `requiredTag=v5.15.5`）；`imodeljs.node` 2117120 B、
  sha256 `59ba005b2bf2d9c4b8f8186ee676326d925da70f747679406b1dc41cb3b64d3f`；
  `SPAAcisDs.dll` sha256 `41be0fd763818f3f288aa9a74aca7c943fdfb69ea766d1fea4a68cd03296ccc6`；
  `iTwinNapi.dll` sha256 `1533e67b74d2caaafe342fa25885b5540f3a9155471a7f728854bce5a9c9f97e`。
- 求解器：`slvs.node` 矩形 sync+async solve probe 通过；`job_object.node`
  （win32-job-object-kill-on-close）probe 通过。
- 打包断言：release lock 冻结安装（lockfileVersion=3，dependencies 20/20，
  packages 673）；`pnpm-lock.yaml`/`package.json` frozen 一致；真实 `tsc`；依赖闭包
  唯一性（`@itwin/core-common` 1 份）；`@luban-cad/shared` 无 `node_modules`；
  flatbuffers 顶层/下沉断言通过；native load probe 通过；产物契约与公开源一致 1.95.0；
  公开 provenance 进 tgz、私有 provenance 不进 tgz。

## 已执行验收（本机 artifact 模式 + 发布镜像）

1. **契约门**：`node scripts/check-contract-bundle.mjs --mode release
   --artifact <产物 provenance>` → OK（`LubanFeatureRpcInterface 1.95.0`、
   `LubanRpcInterface 1.1.0`、IPC 1.1.0、modeling-contract/1
   `sha256:427a321887f4…`；source `b3f81787…` clean）。共享包 semver 1.0.0 与
   interfaceVersion 1.95.0 的版本列车口径仍待 Owner 决策，检查器记录但不强制。
2. **产物模式真栈握手**：`fetch-backend.ps1 -LocalArtifact <tgz>` 解压到
   `dist-backend`（契约一致 1.95.0）；`start-ms-host.ps1 -Detach` 后
   `GET /health` 200；`GET /rpc/metadata` 含 `LubanFeatureRpcInterface-1.95.0`；
   日志 native 横幅 `using dev build from …`；provenance 记
  native=5.15.5 / source=explicit-delivery / devBuild=true。
3. **verify-stack**：16/17 项通过、退出码 0。唯一 WARN 是 Step F「hub dist 挂载
   检查」——hub 实际以 release compose 项目容器运行且 `:5400/health` 200，但本仓根
   `docker compose ps -q imodelhub` 为空，故跳过挂载/陈旧比较。Step B 完成
   登录→iTwin→iModel→baseline 初始化→清理；Step C WS 101/401；Step G web/MS
   契约同为 1.95.0。原始记录见
   `docs/evidence/RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md`。
4. **发布 web 镜像 UI smoke**（工作目录 `luban-cad/apps/web`，
   `PLAYWRIGHT_BASE_URL=http://localhost:5301`）：
   `npx playwright test e2e/documents.spec.ts -g "筛选切换"` **2 passed**
   （auth setup + 真实种子数据/筛选切换，1.6 min；`.last-run.json` status=passed）。
   发布镜像 E2E hooks 关闭，因此依赖 `__lubanE2EApp` 的零写/编辑 spec 未对本镜像执行。
5. **1.95 契约源码栈既有证据**（非本产物）：X-41 旧文档只读行为证明
   （`docs/architecture/AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md` §7 与
   `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 1.95 行）；
   n3b 零写 e2e 2 passed/30.4 s（source-mode 栈）。二者不构成本 artifact 的全量
   e2e 结论。

## 未执行 / 阻断（必须如实引用）

- **SBOM**：本机无 syft/cdxgen；`npm sbom` 对物化后的 release 锁失败
  （`ESBOMPROBLEMS`：link 依赖/物化树与锁不一致）。因此**未附 SBOM**。
- **签名/attestation**：无 cosign/密钥，tgz **未签名**；web 镜像仅有 BuildKit
  内建 provenance attestation（未用 cosign 签名，未验签）。不得宣称已签名。
- **release-manifest**：未生成满足 `--require-release-evidence` 的清单
  （缺 sbom、缺 signature/attestation）；`release-gate.ps1` 全量门未通过。
- **独立 QA**：无 Q1/独立 runner 签收；上述 smoke 由发布执行方自测。
- **回滚对**：1.92 回滚对**不存在**；前一公开版本是 1.85
  `backend-20261129b`。本候选回滚目标即 20261129b。
- **功能状态**：能力账本 full=0；S4c/S4d/S4f/S5 仍有未闭合项；1.95 仅代表
  identity/refs 单一命名与契约统一，不代表功能 supported/full。
- **全量 e2e**：未对本产物执行全量 e2e；不得用局部 smoke 宣称全绿。

## 使用

```powershell
# 拉取本候选产物与四个同代镜像（tag 写入 .env 的 LUBAN_RELEASE_TAG）
powershell -File scripts/fetch-backend.ps1 -Tag backend-20261214-r1a
docker compose up -d
powershell -File scripts/start-ms-host.ps1 -Detach
powershell -File scripts/verify-stack.ps1
```

## 回滚

- 产物/镜像：`powershell -File scripts/fetch-backend.ps1 -Tag backend-20261129b`
  （1.85.0；四个镜像同 tag 可用）。**必须从 GHCR 拉取**：本机构建 web 时已把本地
  `luban-web-public:backend-20261129b` tag 重指到新镜像，不能依赖该本地 tag 回滚。
- 源码：按 PR/提交 revert 回 `bd47069aea` 之前；R1-1a 为单一逻辑提交链。
- 1.92 回滚对不存在，不能以 1.92 作为回滚基线。
