# scripts/

仓库级**构建、起栈、验证、发布辅助脚本**。这里不是产品代码，也不是第二套后端/契约实现；脚本只编排现有构建与运行入口。

## 脚本分类

| 类别 | 代表脚本 | 作用 |
|---|---|---|
| 契约/冻结检查 | `check-contract-bundle.mjs`、`check-contract-freeze.mjs`、`check-modeling-freeze.mjs`、`check-rpc-validator-freeze.mjs`、`check-v1-freeze.mjs`、`check-naming-allowlist.mjs` | 校验 shared 契约/bundle/freeze/生成物 + P0-11 代际命名 allowlist（AST 标识符/模板/私有名/字符串、产品 JSON key/value、全仓路径目录段与文件名，按 V1/V2/V3/V192 分代只减不增；所有非 TS/JS-family 代码/非 JSON 内容（含 Vue/Svelte/MDX）延后 R1-5；`--check` 默认，`--update` 增加时需 `--allow-increase <reason>`）；CI 阻断 |
| 生成 | `generate-contract-bundle.mjs`、`generate-feature-manifest.mjs`、`shadow-feature-manifest.mjs` | 从唯一源生成契约/清单/registry；不手改产物 |
| 本地栈 | `generate-env.ps1`、`quickstart.ps1`、`start-ms-host.ps1`、`stop-ms-host.ps1`、`verify-stack.ps1`、`backup-stack.ps1`、`restore-stack.ps1` | 生成环境、起停宿主 MS、全栈验收、备份/恢复 |
| 产物/发布 | `fetch-backend.ps1`、`rebuild-web.ps1`、`make-deploy-bundle.ps1`、`release-gate.ps1`、`release-manifest.mjs`、`check-release-hygiene.mjs` | 拉取发布产物、重建 web、部署包、发布门/清单 |
| E2E | `e2e-*.ps1`、`e2e-baseline.mjs` | 隔离真栈/专项 e2e 编排；不启动未授权的 live 写 |
| 上游/依赖 | `sync-from-upstream.sh`、`replace-imodeljs-native.ps1`、`dedupe-artifact-deps.ps1` | iTwin.js 同步、native 替换、产物依赖整理 |
| Parity/harness | `map-harness/`、`parity/` | 规划不变量/示例语料/registry 校验；不是产品能力证据 |

## 规则

- 只做编排：不在脚本内复制业务逻辑/契约/几何实现；无法复用现有入口时先改架构与文档。
- 破坏性/发布操作必须显式参数与 fail-closed；默认不删除数据、不推镜像、不发布。
- 不写死密钥、token、私有仓路径或 live 证据；公开脚本只引用公开资产与脱敏配置。
- 生成物必须由源文件重新生成；禁止手改 `lib/`/`dist/`/生成契约。
- 新增脚本需有幂等性说明、失败语义和最小自检；影响栈/发布时更新对应文档与索引。

## 文档

- [平台开发规则](../CLAUDE.md)
- [部署指南](../docs/Deployment-Guide.md)
- [端口登记](../docs/PORTS.md)
- [证据/真栈 runbook](../docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md)
