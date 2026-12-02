# Linux modeling-server 容器（N8 实验形态）

**状态：实验 / 未授权 / 不发布。** 默认支持的 MS 形态仍是宿主进程
（`scripts/start-ms-host.ps1`）；本文的 Linux 容器形态是 **opt-in**，不改变
默认 `docker compose up` 的服务集合，也不改变发布口径。

镜像链接 **GPLv3 libslvs**（`slvs.node`）。**N7/GPL stop-ship 仍然有效**：
镜像不得推送、不得签名后作为发布物、不得分发。K8s 部署未授权。SBOM/签名
脚手架存在不等于发布证据；release manifest 仍要求 registry digest、产物
bytes、签名身份与发布 owner。

## 1. 现有资产

| 资产 | 位置 | 状态 |
|---|---|---|
| Linux 运行时镜像定义 | 私有 backend 仓的容器构建定义（不写入公开仓） | 实验；本地构建 |
| 构建/staging/provenance | 私有 backend 仓的构建工具（细节见私有仓 README） | 跨平台 staging + 构建 + provenance |
| 镜像内硬门禁 | 私有 backend 仓的镜像内 smoke（仓外） | 缺 addon/求解/containment/健康/密钥泄漏/优雅退出均硬失败 |
| compose profile | 本仓 `docker-compose.yml` 的 `modeling-server`（`profiles: ["container"]`） | `config` 已校验；隔离 smoke 见 §3 |
| K8s 脚手架 | 本仓 `deploy/k8s/` | `kubectl kustomize` 已通过；**未部署** |
| 私有仓 CI | 私有 backend 仓的 runtime-image workflow（仓外） | 已添加；GitHub 远程执行 **UNKNOWN** |
| provenance | 私有 backend 仓的 provenance 工具（仓外） | 构建后记录两仓 HEAD/dirty、基底 digest、addon/runtime 哈希；仓库内不落盘 |
| SBOM/签名脚手架 | 私有 backend 仓的 release 证据工具（仓外） | 未生成/未签名；无 keys/tools |

> 受公开仓 P0-07 约束，私有仓文件路径、镜像 ID/尺寸、addon/基底哈希与
> native 构建证据不在本文件展开；需要时的摘要与哈希记录在仓外受控证据库
> `stage0-20261201`（INDEX 由 Release/Security 管理）。

## 2. 构建镜像（本地）

前置：Docker（Linux 容器）；公开仓 sibling checkout 已构建
`itwinjs-core/core/*/lib/cjs` 与 `luban-cad/packages/editor/*/lib/cjs`。
在**私有 backend 仓**按其 README 执行 Linux 镜像构建（`-Check` 可先做静态
校验，`-Smoke` 会在构建后运行镜像内 smoke）；本公开仓不复制私有构建命令或
路径。构建脚本写出私有 provenance（仓库外），不 push。基础镜像按 multi-arch
digest 钉死，pnpm 与 Eigen/mimalloc 按私有构建定义中的 commit+sha256 拉取。

## 3. Compose（opt-in）

```bash
# 只启动 MS（不含 Hub/Azurite/nginx；MS 对 Hub 是惰性连接）
docker compose --profile container up -d modeling-server

# 健康（必须 200 且 solver.state=available）
curl -fsS http://127.0.0.1:5401/health
```

默认 `docker compose up -d` 不包含 `modeling-server`（已用
`docker compose config --services` 校验）。容器姿态：

- **非 root**：`user: "1000:1000"`（镜像 `USER node`）；
- **tini PID1**：镜像 ENTRYPOINT 已带，不要加 `init: true`；
- **只读根文件系统** + `tmpfs /tmp`（`noexec,nosuid,size=256m`）；
- `cap_drop: [ALL]`、`no-new-privileges`、`pids_limit`、`mem_limit`、`cpus`；
- 只挂 `ms-briefcase-cache:/data/briefcase-cache`；
- `LUBAN_SOLVER_MODE=worker`、`LUBAN_SOLVER_CONTAINMENT=required`；
- `LUBAN_SOLVER_PROFILE=local-lan`（Stage 1 本地/LAN 显式选择；`single-user` 为
  pool 1；空串/未知值 fail-closed）。该变量由根 `.env`（`generate-env` 默认
  `local-lan`）与 compose `modeling-server.environment` 显式注入：未设置时
  compose 用单项默认渲染 `local-lan`（不沿用生产云默认），空串/未知值不被
  compose 掩盖，原样传给 MS 由其 fail-closed。未设置时 MS 会保留既有 gate/云
  默认，因此本地部署不得依赖“未设置”状态。**该档只选择容量阈值，不授予租户
  身份**：tenantId 仍须来自 Hub 签发/校验的 active session，或单独配置的服务端
  allowlisted 映射；本仓不提供默认租户映射或密钥。若使用可选
  `LUBAN_SOLVER_TENANT_MAP`（默认禁用），格式为已验证 Hub user id/email =
  tenantId、逗号分隔；出现即必须全部合法，否则 MS 启动 fail-closed，且不得用
  客户端/iTwin/user 值直接充当 tenant。
- healthcheck 同时要求 `/health` 200 与 `solver.state=available`；
- 宿主端口仅回环 `127.0.0.1:${MS_PORT:-5401} -> 4001`。

全栈切到容器 MS（可选，需显式覆盖根 `.env`）：

```dotenv
MS_UPSTREAM=modeling-server:4001
BFF_MS_UPSTREAM=http://modeling-server:4001
WA_MODELING_SERVER_URL=http://modeling-server:4001
```

然后 `docker compose --profile container up -d`。若仍用宿主 MS，保持
`host.docker.internal:5401` 默认值不变。

### 3.1 本轮验证（2026-12-01/02，本地）

- `docker compose config --quiet` 通过；`config --services` **不含**
  `modeling-server`（默认流程未变）。
- `docker compose --profile container config --quiet` 通过；服务集合含
  `modeling-server`；渲染结果含 `read_only: true`、`no-new-privileges`、
  `cap_drop: ALL`、`pids_limit`、`mem_limit`、`LUBAN_SOLVER_CONTAINMENT:
  required`、`LUBAN_SOLVER_PROFILE: local-lan`，healthcheck 要求
  `solver.state==='available'`。
- 本地/D27 部署 wiring（2026-12-02）：显式 `LUBAN_SOLVER_PROFILE=single-user`
  时渲染值原样透传；空值渲染为空而非被默认值掩盖（MS fail-closed）；
  `scripts/check-solver-profile.mjs` 对缺失/空/未知值一律拒绝。本仓无默认租户
  映射；租户身份仍为独立 OPEN 项。
- 隔离 compose smoke（唯一 project，本地实验镜像，dummy env；未使用真实
  密钥）：
  - 容器健康 `healthy`；`GET /health` → `status=healthy`,
    `solver.state=available`；
  - 容器内真实 10x5 求解 Exit 0；
  - job_object 探针 Exit 0（pidfd/pdeathsig/seccomp 字段符合预期）；
  - 私有仓的 dist worker 探针 Exit 0（containment=active、dof=0）；
  - `docker compose down -v --remove-orphans` 清理完成；无残留
    container/volume/network。
- 该 smoke 同时验证了 `read_only: true` + tmpfs + 非 root + named volume
  的运行时姿态（镜像内 `USER node`、tini PID1）。
- 首次镜像构建与镜像内 smoke 全部 PASS；具体镜像 ID/尺寸、addon 哈希与
  基础镜像 digest 记录在仓外受控证据库，不在公开仓展开。
- 第二次 no-cache 构建（同一 staging 快照）：`job_object.node`/
  runtime-deps/`dist/main.js`/staging 树哈希一致；`slvs.node` 首次不一致，
  已定位为 mimalloc `__DATE__`/`__TIME__` 内嵌时间戳。加入
  `SOURCE_DATE_EPOCH` 并删除 apt/dpkg 日志后，`native-builder` 两次独立
  no-cache 构建产出一致的 addon；整镜像仍不声称 bit-identical（tsc/pnpm/
  apt 文件 mtime、镜像 `Created` 时间戳）。

## 4. Kubernetes（未授权）

见 [`deploy/k8s/README.md`](../../deploy/k8s/README.md)。要点：

- 单副本 `Recreate`（单写租约，不支持多副本）；
- `runAsNonRoot`、`readOnlyRootFilesystem`、`seccompProfile: RuntimeDefault`、
  `capabilities.drop: [ALL]`；
- 只写 PVC `/data/briefcase-cache`、memory emptyDir `/tmp`、emptyDir
  `/home/node`；
- CPU/内存/临时存储 limits；**memory limit 是整容器 limit，不是逐 solver
  配额**（solver 内存配额 OPEN）；
- Secret 是占位文件且不在 kustomization；真实 secret 由 secret store 注入；
- 镜像 digest 是占位符；没有任何已发布 MS 镜像可拉。

校验（本地、离线）：`kubectl kustomize deploy/k8s` 通过（5 个资源），
`kubectl apply --dry-run=client` 因无集群/API discovery 不可用；未连接集群、
未 apply、未部署。远程/集群校验 UNKNOWN。

## 5. 可复现性与 provenance

- 基底镜像与 Eigen/mimalloc 的 commit/digest 钉定值在私有构建定义中；本公开
  仓只记录“已钉定、构建期校验”，不展开具体 digest。pnpm 版本同样由私有
  构建定义钉定。
- 基础依赖闭包先按仓库 lockfile `--frozen-lockfile` 安装；之后的 Docker-only
  overlay 必须 `--no-frozen-lockfile`（它新增 link: 闭包/平台包），由私有仓的
  runtime-closure 校验脚本在构建期逐项校验。
- provenance 记录：两仓 HEAD/branch/dirty、Dockerfile 钉定值、镜像 ID/size/
  labels、镜像内 addon/runtime/dist 的 SHA-256、staging 上下文树哈希、宿主
  构建输入哈希、node/tini 版本；记录落在仓外，不进入公开仓。
- 公开仓 `lib/cjs` 来自宿主 Rush/pnpm 构建，不是镜像内重编译；同源重建是
  provenance 的一部分，不能只凭镜像 tag 声称可复现。
- apt 的 `tini` 未钉版本（基底 digest 固定，但 Debian 软件源会移动）；这是
  已知可复现性缺口，记录在 provenance 的 `tiniVersion`。
- 不伪造 bit-identical。

## 6. SBOM / 签名（脚手架，未执行）

- 私有 backend 仓的 release 证据工具提供 `plan`（只打印命令/工具可用性，
  不签名、不写文件）、`sbom`（需要外部 `syft`，写 SPDX JSON + `.sha256`）、
  `sign`/`attest`/`sign-artifact`（需要外部 `cosign` + KMS/secret store key，
  且必须 `LUBAN_ACK_N7_STOP_SHIP=YES`；没有 key 时拒绝；tag-only 引用拒绝
  签名）。
- 未生成任何 SBOM/签名，未推送，未发布；N7/GPL stop-ship 不变。

## 7. CI

- 私有 backend 仓的 runtime-image workflow：Linux 全镜像构建 + 镜像内 smoke
  硬门禁 + provenance 打印；不 push、不上传 artifact。**远程执行 UNKNOWN**
  （未在 GitHub 运行）。
- 私有 backend 仓的 native workflow：Windows/Linux 原生 addon 构建与探针
  （缺 addon/求解/containment 硬失败）；远程执行 UNKNOWN。
- 本仓 `ci.yml` 新增 `deploy-scaffolds`：`docker compose config`（默认不含
  MS、profile 含 MS）+ 安全字段断言 + `LUBAN_SOLVER_PROFILE` 显式选择/
  空值 fail-closed/未知值拒绝断言 + `kubectl kustomize deploy/k8s` 安全
  字段断言；不 apply、不启动容器。远程执行 UNKNOWN。

## 8. 已闭合 / OPEN

已闭合（本地可验证口径）：

- 镜像可构建；镜像内 smoke 覆盖：loader 路径、10x5 真实求解、job_object
  平台、Linux 进程组 SIGKILL/PDEATHSIG containment、dist worker
  `jobProtection=active`、`/health` 200 + `solver.state=available`、密钥不回显、
  SIGTERM 优雅退出；
- compose profile 渲染正确且默认服务集合不变；安全字段（非 root/只读根/
  cap drop/tini/healthcheck/limits/solver env）落地；
- K8s 清单 kustomize 渲染与 YAML 解析通过；安全字段落地；未部署；
- provenance 脚本可用；SBOM/签名脚本的安全门（无 key/无 ack/tag-only 拒绝）
  已验证；
- 缺 addon/求解/containment 会让构建或 smoke 硬失败。

OPEN（未声称完成）：

- **N7/GPL**：stop-ship；镜像不得分发/发布；K8s 部署未授权；
- **registry**：无推送、无 registry digest；仅有本地镜像 ID；
- **签名/SBOM**：未生成、未签名；无 keys/KMS 决策；syft/cosign 未安装；
- **远程 CI**：workflow 已添加但未在 GitHub 运行，结果 UNKNOWN；
- **solver 内存配额**：job_object 仅进程组 containment；整容器 limit 不是
  逐 solver 配额；
- **多架构**：仅 linux/amd64；arm64 未验证；
- **几何/native 一致性**：镜像用官方 Linux iModel native 包，与 Windows
  宿主 inject 的本地 native Delivery（真形/BRepCore）不是同一二进制；容器内
  Feature/几何 parity 未验证；
- **可复现性**：overlay install 非 frozen、宿主 lib/cjs、apt tini 未钉版本、
  Docker 层时间戳；未声称 bit-identical；
- **发布**：release compose 仍要求 `RELEASE_MS_UPSTREAM`；release manifest
  未包含 MS 镜像（不能包含，直到 N7 解除）。
