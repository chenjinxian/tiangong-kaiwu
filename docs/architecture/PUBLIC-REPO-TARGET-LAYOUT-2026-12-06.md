# 公开主仓目标布局与改造（2026-12-06，Proposed）

> 依据公开/前端仓审计 + 跨仓目标架构。不是 Gate/发布。

## 1. 角色

产品壳 + 第一方编辑/查看基座 + 跨仓契约 + 参考引擎/harness + 部署/发布验证。
不含私有后端/内核源码、native 证据、密钥。

## 2. 目标布局

```text
apps/web                    # 产品组合：routes/auth/documents/Part Studio
packages/shared             # 契约 only：rpc/ipc/identity/params/query/feature/...
packages/modeling-reference # 纯参考引擎（harness/对拍；不进生产）
packages/editor/{common,backend,frontend}
packages/viewer/{host,react}
services/bff
itwinjs-core                # vendored upstream
scripts/                    # freeze/harness/release
docs/contracts/             # contract-bundle/registry/schema
```

## 3. 关键改造

1. **shared 去运行引擎化**：新增 `exports` 子路径与 `sideEffects:false`；运行引擎
   （NamingService/QueryEngine/FeatureExecutor/PDM/Collaboration 等）迁
   `modeling-reference`；shared 只留类型/校验/解析/错误码/哈希。
2. **契约 bundle**：生成 `contract-bundle.json`（shared semver/RPC/IPC/modeling/
   schema/capability）；web 镜像标签、MS metadata、artifact manifest 必须相等。
3. **两套 feature/sketch 契约桥**：冻结旧 `FeatureOp/SketchDto` 为当前产品事实，
   新 `FeatureDefinition/sketch-ir` 标迁移目标；补双向映射/parity suite 后才切换。
4. **editor/viewer/web 边界**：editor-backend 进公共 CI 或迁私有（不得孤儿）；
   editor-frontend 去 shared 运行时常量；viewer React hooks 拆子路径；web 大
   页面/对话框按 family/schema 拆，必要时抽 `@luban-cad/part-studio`。
5. **构建可复现**：web 镜像不得复制宿主 itwinjs-core `lib/` 而不记录来源；容器内
   hermetic build 或 commit/hash 标签+校验；去掉镜像内动态 `pnpm add`。
6. **CI**：加 modeling freeze、registry validator、harness、OpenAPI drift、
   editor-backend、contract bundle；真栈 e2e 夜间/发布门；去掉 jsdom-only 完成声明。
7. **REST DTO 去重**：`shared/src/projects/types.ts` 标 deprecated；官方 clients
   为语义基准；适配层过渡后移除。
8. **文档治理**：已批准 ADR 去掉 `-DRAFT` 文件名；生成索引/状态 lint；收敛
   数字基线；归档 superseded 工作稿。
9. **发布**：contract bundle + 三仓 commit-set + image digest + MS artifact +
   SBOM/签名/attestation；fetch-backend 强制 digest。

## 4. 迁移顺序

Phase 0（天）：备份/提交当前未跟踪 AG1 工作；CI 接入 freeze/registry/harness；
把 tri-repo commit-set 固定；web 镜像标签记录来源。
Phase 1（2–4 周）：shared 子路径 + modeling-reference；契约 bundle；editor-backend
CI；去 shared 运行时常量；镜像 hermetic。
Phase 2（1–3 月）：feature/sketch 映射 parity；viewer React 子路径；web 拆分；
OpenAPI/registry 生成；真栈 e2e 必过。
Phase 3：抽 part-studio 包（如需）；文档/发布工业化。

## 5. 当前最高风险

- 未提交 AG1 工作树（180 untracked + 9 modified）无分支/远端副本；
- shared 成为 66k 行运行引擎库，违背包角色；
- 旧/新 feature/sketch 契约无映射；
- 契约/版本面分散（shared 1.0.0/RPC 1.87.0/IPC 1.1.0/modeling hash）；
- web 镜像依赖宿主构建产物；CI 无真栈/native/editor-backend；
- 文档 sprawl/状态漂移。
