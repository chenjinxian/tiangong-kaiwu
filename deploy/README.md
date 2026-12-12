# deploy/

玄镜CAD 的**部署资产**：nginx 入口配置、发布 profile 与 Kubernetes 脚手架。部署权威仍是根 `docker-compose.yml`；本目录不替代发布决策。

## 内容

| 路径 | 作用 |
|---|---|
| `default.conf.template` | 开发/本地栈 nginx 模板：同源代理 `/auth`、`/itwins`、`/imodels` → Hub；`/ipc`、`/ws`、`/rpc`、`/api` → MS；tile 静态路由 |
| `nginx.conf` | 本地栈 nginx 配置 |
| `release/` | 发布 profile、TLS/nginx 模板与发布边缘配置 |
| `k8s/` | modeling-server Linux 容器脚手架（**实验/未授权部署**；见其 README） |

## 边界

- **根 `docker-compose.yml` 是本地栈唯一部署权威**；`deploy/` 只提供入口/发布辅助配置。
- web 镜像不随 backend 产物自动更新；`apps/web`/`itwinjs-core` 有改动须 `scripts/rebuild-web.ps1`。
- `k8s/` 链接 GPLv3 libslvs，N7/GPL stop-ship 仍有效：不得推送、签名发布或分发；真实部署需 Legal/Owner 显式授权。
- 发布由 release owner 执行；本目录不构成发布授权/证据。

## 文档

- [部署指南](../docs/Deployment-Guide.md)
- [端口登记](../docs/PORTS.md)
- [发布检查清单](../docs/RELEASE-CHECKLIST.md)
- [运维手册](../docs/operations/)
