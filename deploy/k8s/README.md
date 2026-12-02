# modeling-server Linux 容器（Kubernetes 脚手架）

**状态：实验 / 未授权部署。** 本目录只是语法与安全姿态脚手架，不是部署证据，
也不是发布声明。默认支持的 MS 形态仍是宿主进程（`scripts/start-ms-host.ps1`）。
Linux 镜像链接 **GPLv3 libslvs**（`slvs.node`），**N7/GPL stop-ship 仍然有效**：
镜像不得推送、不得签名后发布、不得分发。真实部署需先完成 N7 法务/发布决策并由
owner 显式授权；在那之前不要 `kubectl apply`。

## 文件

| 文件 | 作用 |
|---|---|
| `namespace.yaml` | 占位 namespace `luban-system` |
| `configmap.yaml` | 非密钥运行配置（worker 模式、containment required、Hub/Azurite 服务名） |
| `secret.example.yaml` | **占位 Secret，未列入 kustomization**；记录 MS 必需的密钥键名 |
| `pvc.yaml` | briefcase 缓存 RWO PVC（可丢弃缓存，不是模型事实源） |
| `deployment.yaml` | 单副本 Deployment；非 root、只读根、seccomp RuntimeDefault、资源上限、startup/readiness/liveness 探针 |
| `service.yaml` | ClusterIP `4001`；不对外暴露 |
| `kustomization.yaml` | 渲染上述清单（不含 Secret） |

## 安全姿态

- Pod/容器 `runAsNonRoot`、`runAsUser/Group=1000`、`fsGroup=1000`；
- `seccompProfile: RuntimeDefault`，`allowPrivilegeEscalation: false`，
  `capabilities.drop: [ALL]`，`readOnlyRootFilesystem: true`；
- 只写 `/data/briefcase-cache`（PVC）、`/tmp`（memory emptyDir，512Mi）与
  `/home/node`（emptyDir，64Mi）；
- `automountServiceAccountToken: false`、`enableServiceLinks: false`；
- `strategy: Recreate` + `replicas: 1`：当前 MS 单写租约/单 briefcase 形态
  不支持多副本。扩副本前必须先完成会话隔离/外部 lease（C5/C2）验证；
- CPU/内存/临时存储 requests/limits。**注意：memory limit 是整容器 cgroup
  上限，不是逐求解器配额**；`job_object.node` 只做进程组 containment，
  solver 内存配额仍 OPEN（超限会 OOM kill 整个容器）；
- startup/readiness 使用 exec 探针，要求 `/health` 200 **且**
  `solver.state=available`；liveness 只检查进程 HTTP 可达，避免 solver 短暂
  降级导致重启循环。缺失 addon/containment 时 worker 启动 fail-closed，
  readiness 不会变绿。

## 镜像

没有已发布的 MS 镜像。镜像由私有仓本地构建（`luban-ms-linux:dev`），
Deployment 中的 `image:` 是**不可拉取的占位 digest**。授权部署前必须：

1. 在目标集群/节点导入本地镜像，或由授权 registry 提供 digest；
2. 用私有 backend 仓的 provenance 工具记录镜像 ID、两仓 HEAD/dirty、基础
   镜像 digest、addon/runtime-deps 哈希；记录落在仓外，不进入公开仓；
3. 把 `image:` 改为 `luban-ms-linux@sha256:<64 hex>`，并核对 OCI labels
   （`io.luban.gpl-stop-ship=true`、`io.luban.publishable=false`）。

## Secret

`secret.example.yaml` 不在 kustomization 中，值全部是占位符。授权部署时必须
从 secret store 注入同名 Secret `modeling-server-secrets`，至少包含：

`IMODELHUB_ADMIN_EMAIL`、`IMODELHUB_ADMIN_PASSWORD`、`BACKEND_API_KEY`、
`IMODELHUB_API_KEY`、`CSRF_SECRET`、`AZURITE_ACCOUNT_KEY`。

不要把私钥、真实密钥或 `.env` 写入本仓；不要把 Secret 直接 `kubectl apply`。

## 校验（本地、离线）

```bash
kubectl kustomize deploy/k8s | python -c "import sys,yaml; print(sum(1 for d in yaml.safe_load_all(sys.stdin) if d), 'docs')"
```

2026-12-01 本地结果：`kubectl kustomize deploy/k8s` 渲染通过（5 个资源：
Namespace/ConfigMap/Service/PVC/Deployment），全部 YAML `safe_load_all`
解析通过。`kubectl apply --dry-run=client --validate=false` 仍需 API
discovery，本机无集群时失败（`localhost:8080` 拒绝连接）；未连接集群、
未做 server-side dry-run/apply、未部署。远程/集群校验 UNKNOWN。

## 仍未闭合

- **部署授权**：无；N7/GPL stop-ship。
- **镜像分发/registry digest**：无；仅本地实验镜像。
- **solver 内存配额**：无逐求解器 cgroup/limit；只有整容器 limit。
- **seccomp/AppArmor 自定义策略**：仅 RuntimeDefault，无自定义 profile。
- **网络策略**：未提供 NetworkPolicy；授权部署前按 Hub/Azurite/edge 实际
  服务名与端口收口。
- **多副本/HA**：不支持（单写）。PDB/HPA/拓扑分布未提供。
- **PVC 备份/快照**：由部署 owner 决定；briefcase 缓存可重建。
- **Secret 托管**：External Secrets/SealedSecrets/Vault/云 KMS 选型未定。
