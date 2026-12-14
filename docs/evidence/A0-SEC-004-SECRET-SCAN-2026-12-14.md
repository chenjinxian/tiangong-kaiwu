# SEC-004 密钥扫描证据（公开仓只读，E1）

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E1）；只读扫描证据；非全平台结论、非发布、非法律意见**
> 关联 taskId：SEC-004
> 证据等级：E1（本地只读扫描）
> 仓库分支：`docs/m14-a0-slot-governance`；HEAD `3689f915e0dcbca21d11714cb1626eccf321df4a`
> 执行时间：2026-12-14 16:12–16:14（+0800）
> 工具：ripgrep 14.1.1；Node v24.20.0
> 配套：[SEC-004 密钥/配置卫生](../operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md) / [轮换 runbook](../operations/A0-SEC-004-SECRET-ROTATION-RUNBOOK-2026-12-14.md)

**结论（限定）**：**本次扫描范围内未发现高危真实凭据命中**；发现 1 个需复核的
文档示例项（R-SEC-004-01，见 §7）与既有 local/CI waiver 债务。**本文不得写成
“全平台无高危”**；私有仓、部署 secret store、CI secrets、容器镜像与 git 历史
均未扫描。

## 1. 执行环境与真实性说明

- 未运行任何 git 命令；分支与 HEAD 由 `.git/HEAD` +
  `.git/refs/heads/docs/m14-a0-slot-governance` 只读解析（值如上）。因此
  **未确认工作树是否 clean**；扫描对象是执行时刻的文件系统快照，且同树可能有
  其他文档任务并发写入。
- 扫描工具为 `rg`（ripgrep 14.1.1），只读；未生成/修改仓库文件（本证据文档除外）。
- 第一条命令的首次运行因同树并发写入的临时文件
  `docs/evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md.tmp.*`
  被删除而报 `os error 2`、退出码 2（见 §3.1）；加 `-g '!**/*.tmp.*'` 重跑后
  退出码 0。记录两次命令与结果。
- **不打印真实密钥值**：所有命中只记录 `文件:行 + 模式类型 + 判定`；Azurite
  well-known key 的输出在记录时以占位符替换。

## 2. 范围与排除

| 项 | 内容 |
|---|---|
| 纳入 | 仓库工作树文本文件（`--hidden`，`.git` 排除）；配置/文档/脚本/源码/测试 |
| 排除（glob） | `.git`、`**/node_modules/**`、`**/dist/**`、`**/lib/**`、`**/build/**`、`**/coverage/**`、`**/*.bim*`、`**/*.tmp.*` |
| 未读取 | 根 `.env`（被 `.gitignore` 排除，可能含真实本地密钥；为避免读取真实值**主动不扫描**） |
| 未扫描 | git 历史（`git log -p` 未执行）；私有仓 `luban-backend`/`imodelhub-services`/`imodel-native`/私有内核；部署 secret store；GitHub/CI secrets；容器镜像层；二进制文件内容；运行时进程内存/环境 |
| 未使用 | gitleaks / trufflehog / detect-secrets / secretlint（未配置、未运行） |

## 3. 命令 1：提供商令牌与私钥模式

### 3.1 首次运行（记录失败）

```bash
rg -n --no-heading --hidden -g '!.git/**' -g '!**/node_modules/**' -g '!**/dist/**' \
  -g '!**/lib/**' -g '!**/build/**' -g '!**/coverage/**' -g '!**/*.bim*' \
  -e 'AKIA[0-9A-Z]{16}' \
  -e '-----BEGIN (RSA|EC|OPENSSH|DSA|PGP) PRIVATE KEY-----' \
  -e '\bsk-[A-Za-z0-9]{20,}\b' -e '\bghp_[A-Za-z0-9]{20,}\b' \
  -e '\bgithub_pat_[A-Za-z0-9_]{20,}\b' -e '\bxox[baprs]-[A-Za-z0-9-]{10,}\b' .
```

结果：**退出码 2**；`rg` 报告并发临时文件
`docs/evidence/A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md.tmp.*`
已不存在（`os error 2`）。该失败是并发写文件的瞬时状态，不是命中；重跑见 §3.2。

### 3.2 重跑（加入临时文件排除）

在相同命令基础上追加 `-g '!**/*.tmp.*'`，其余模式与范围不变。

结果：**退出码 0；3 行命中**：

| 文件 | 行 | 模式 | 判定 |
|---|---:|---|---|
| scripts/dr/production-drills.test.mjs | 93 | 测试夹具（AKIA 示例/断言） |
| scripts/dr/pitr-core.test.mjs | 475 | 测试夹具（AKIA 示例/断言） |
| scripts/dr/pitr-core.test.mjs | 484 | 测试夹具（AKIA 示例/断言） |

判定：3 行均为**测试夹具/断言**——`scripts/dr/production-drills.test.mjs:93` 用
`AKIA…`（20 字符测试串，值省略）测试“能识别具体值”；
`scripts/dr/pitr-core.test.mjs:475` 与 `:484` 使用 AWS 文档示例键
`AKIA…EXAMPLE`（值省略）作为 fixture。均非真实凭据；未发现私钥头、`sk-`、
`ghp_`、`github_pat_`、`xox[baprs]-` 命中。

### 3.3 Azurite well-known key 位置（值不回显）

命令（仅前缀匹配；执行时使用完整 well-known key 前缀，记录时为不回显密钥值以
占位符代替；输出同样替换为 `[well-known-azurite-key-redacted]`）：

```bash
rg -n --no-heading -g '!.git/**' -g '!**/node_modules/**' \
  -e '<Azurite-well-known-key-prefix-redacted>' .
```

结果：**退出码 0；16 行**（只列位置，不打印值）：

| 文件 | 行 | 判定 |
|---|---:|---|
| `docker-compose.yml` | 123, 194, 196 | dev compose 回退默认；local/ci waiver（2026-12-31 到期） |
| `scripts/generate-env.ps1` | 26 | dev `.env` 生成器种子；local/ci waiver（2026-12-31 到期） |
| `scripts/check-release-hygiene.mjs` | 195 | 检测器常量（用于识别 well-known key） |
| `scripts/dr/drill-runner.mjs` / `drill-core.mjs` / `drill-core.test.mjs` | 72 / 1152 / 582 | DR 演练夹具 |
| `scripts/test/check-release-hygiene.test.mjs` | 1119, 1264, 1296 | 检测器测试夹具 |
| `itwinjs-core/utils/workspace-editor/README.md` | 68 | 上游 vendored 文档示例 |
| `itwinjs-core/example-code/snippets/src/backend/AzuriteTest.ts` | 24 | 上游 vendored 示例 |
| `itwinjs-core/full-stack-tests/core/src/backend/AzuriteTest.ts` | 24 | 上游 vendored 测试 |
| `itwinjs-core/full-stack-tests/backend/src/integration/AzuriteTest.ts` | 25 | 上游 vendored 测试 |
| `itwinjs-core/full-stack-tests/backend/src/integration/TileUpload.test.ts` | 63 | 上游 vendored 测试 |

判定：release 相关配置面（dev compose、generate-env）由 local/ci waiver 覆盖，
**release 模式不接受 waiver**；上游 vendored 文件是测试/示例夹具，不属于发布
配置。`itwinjs-core` 是 vendored 上游代码，不作为本项目发布门输入，但作为信息
登记。

## 4. 命令 2：敏感键字面赋值（广义）

### 4.1 命令

```bash
rg -n --no-heading --hidden -i -g '!.git/**' -g '!**/node_modules/**' -g '!**/dist/**' \
  -g '!**/lib/**' -g '!**/build/**' -g '!**/coverage/**' -g '!**/*.bim*' -g '!**/*.tmp.*' \
  -e '\b(password|passwd|secret|token|api[_-]?key|account[_-]?key|private[_-]?key|signing[_-]?key)\b\s*[:=]\s*["'"'"']?[A-Za-z0-9+/=_\-]{8,}' .
```

（`["'"'"']?` 是 bash 中单引号内嵌单引号的写法，逻辑模式为可选引号。）

### 4.2 汇总

| 项 | 值 |
|---|---:|
| 命中行 | **195** |
| 命中文件 | **83** |
| 不同匹配值 | **64**（逐值检查） |
| 源码文件（43 个）命中 | 115 |
| 测试文件（27 个）命中 | 52 |
| 文档文件（13 个）命中 | 28 |

逐值检查结论：64 个不同值全部是**源码标识符/类型名/形参**（如
`IModelRpcProps`、`credentials`、`RpcRoutingToken`、`MapLayerAccessToken`）、
**测试夹具**（如 `testApiKey`、`testPassword`、`password1`、`valid-b12c-*`、
`sha3-256-token-abc`、`super-secret-token-value`）或**文档示例**；未出现 32+ 位
随机/base64/hex 形态的候选凭据。**唯一需跟进项**是 `docs/Deployment-Guide.md`
中重复 7 次的字面 `X-API-Key` 示例值（行 209、535、536、614、620、624、628），
见 §7 R-SEC-004-01；该值未在 `docker-compose*.yml`、
`deploy/release/release-profile.json`、`scripts/generate-env.ps1`、
`scripts/start-ms-host.ps1`、`.env.example`、`.github/workflows/ci.yml` 中出现
（逐文件 grep 无命中）。

### 4.3 含数字的字面子集（15 行逐条判定）

为降低“标识符/类型名”噪声，追加 PCRE 前瞻要求值至少含一个数字
（`-P` + `(?=[A-Za-z0-9+/=_\-]*[0-9])`），同一 glob/排除：

| 文件 | 行 | 判定 |
|---|---:|---|
| services/bff/test/app.test.ts | 277 | 测试夹具/断言，非真实凭据 |
| services/bff/test/app.test.ts | 301 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/common/api/map-layers-auth.api.md | 165 | 文档/API 类型标识符示例，非凭据 |
| scripts/check-naming-allowlist.mjs | 512 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | 1020 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | 1076 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | 1149 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | 1172 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | 1212 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.test.ts | 317 | 测试夹具/断言，非真实凭据 |
| luban-cad/apps/web/e2e/b-share.spec.ts | 46 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/extensions/map-layers-formats/src/test/ArcGisFeature/ArcGisFeatureFormats.test.ts | 52 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/extensions/map-layers-auth/src/ArcGis/ArcGisTokenManager.ts | 92 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/test/SchemaViewInvalidation.test.ts | 75 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/tile/map/ArcGisUtilities.test.ts | 43 | 测试夹具/断言，非真实凭据 |

判定：15 行全部为源码标识符、测试夹具或文档 API 签名；无真实凭据。

### 4.4 逐文件清单（83 文件）

| 文件 | 类别 | 命中数 | 判定 |
|---|---|---:|---|
| itwinjs-core/presentation/backend/src/presentation-backend/PresentationRpcImpl.ts | source | 19 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/gs-protocol.ts | source | 9 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.ts | source | 8 | 源码标识符/类型名/形参，非字面凭据 |
| docs/Deployment-Guide.md | docs | 7 | 文档示例值，需复核（R-SEC-004-01） |
| luban-cad/packages/shared/src/modeling/security.test.ts | test | 7 | 测试夹具/断言，非真实凭据 |
| scripts/bench/prepare.mjs | source | 7 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/map-harness/run-snapshot.mjs | source | 7 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/command.ts | source | 6 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/map-harness/run-security.mjs | source | 6 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/bench/cold-open-runner.mjs | source | 5 | 源码标识符/类型名/形参，非字面凭据 |
| services/bff/test/app.test.ts | test | 5 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/common/api/map-layers-auth.api.md | docs | 4 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/core/ecschema-metadata/src/test/SchemaViewManager.test.ts | test | 4 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/Google3dTilesProvider.test.ts | test | 4 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/extensions/map-layers-auth/src/ArcGis/ArcGisTokenManager.ts | source | 4 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/query-resolve.test.ts | test | 4 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/common/api/core-common.api.md | docs | 3 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/common/api/core-frontend.api.md | docs | 3 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/core/frontend/src/IModelRoutingContext.ts | source | 3 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/tile/map/MapLayerImageryFormats.ts | source | 3 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/common/api/core-backend.api.md | docs | 2 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/common/api/ecschema-rpc-interface.api.md | docs | 2 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/core/ecschema-rpc/common/src/ECSchemaRpcLocater.ts | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/internal/render/webgl/Sync.ts | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/test/SchemaViewInvalidation.test.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/tile/map/MapLayerSources.test.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/extensions/map-layers-auth/src/ArcGis/ArcGisAccessClient.ts | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/presentation/common/src/test/PresentationRpcInterface.test.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/test-apps/display-test-app/src/frontend/signIn.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| luban-cad/apps/web/e2e/b-share.spec.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| luban-cad/apps/web/src/clients/auth/test/AuthSession.test.ts | test | 2 | 测试夹具/断言，非真实凭据 |
| luban-cad/packages/shared/src/modeling/security.ts | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/bench/run.mjs | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/map-harness/run-gs.mjs | source | 2 | 源码标识符/类型名/形参，非字面凭据 |
| docs/api-specs/itwins.json | docs | 1 | 文档/API 类型标识符示例，非凭据 |
| docs/architecture/AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07/environment.txt | docs | 1 | 证据环境说明；抽查声明不含 token/密码，命中为脱敏说明文本 |
| docs/architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07/environment.txt | docs | 1 | 证据环境说明；抽查声明不含 token/密码，命中为脱敏说明文本 |
| docs/architecture/AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07/environment.txt | docs | 1 | 证据环境说明；抽查声明不含 token/密码，命中为脱敏说明文本 |
| docs/architecture/AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08/environment.txt | docs | 1 | 证据环境说明；抽查声明不含 token/密码，命中为脱敏说明文本 |
| docs/architecture/AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08/environment.txt | docs | 1 | 证据环境说明；抽查声明不含 token/密码，命中为脱敏说明文本 |
| docs/WEBHOOK_CONFIG.md | docs | 1 | 文档/API 类型标识符示例，非凭据 |
| itwinjs-core/core/backend/src/BlobContainerService.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/backend/src/CloudSqlite.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/backend/src/IModelHost.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/backend/src/test/standalone/CloudSqlite.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/backend/src/test/standalone/Settings.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/common/src/MapLayerSettings.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/common/src/rpc/core/RpcControl.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/common/src/rpc/core/RpcOperation.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/common/src/rpc/IModelReadRpcInterface.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/common/src/rpc/SnapshotIModelRpcInterface.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/common/src/rpc/web/BentleyCloudRpcProtocol.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend-devtools/src/tools/MapLayerTool.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/test/RealityDataSource.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/RealityDataSourceGoogle3dTilesImpl.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/Request.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/test/tile/map/ArcGisUtilities.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/core/frontend/src/tile/map/CesiumTerrainProvider.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/tile/map/MapLayerAuthentication.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/core/frontend/src/tile/map/MapLayerFormatRegistry.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/extensions/map-layers-auth/src/ArcGis/ArcGisTokenGenerator.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/extensions/map-layers-formats/src/ArcGisFeature/ArcGisFeatureFormat.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/extensions/map-layers-formats/src/test/ArcGisFeature/ArcGisFeatureFormats.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/full-stack-tests/backend/src/perftest/Changeset.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/full-stack-tests/core/src/common/IModelHubUserMgr.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/full-stack-tests/rpc/src/backend/TestRpcImpl.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/full-stack-tests/rpc/src/frontend/RpcInterface.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/presentation/common/src/presentation-common/RpcRequestsHandler.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| itwinjs-core/presentation/common/src/test/RpcRequestsHandler.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| itwinjs-core/test-apps/display-test-app/android/imodeljs-test-app/settings.gradle | test | 1 | 测试夹具/断言，非真实凭据 |
| luban-cad/apps/web/e2e/helpers.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/apps/web/src/routes/SignInRoute.tsx | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/apps/web/src/routes/SignUpRoute.tsx | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/modeling/gs-protocol.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| luban-cad/packages/shared/src/modeling/identity.test.ts | test | 1 | 测试夹具/断言，非真实凭据 |
| luban-cad/packages/shared/src/modeling/pdm.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| luban-cad/packages/shared/src/rpc/v2-fields.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/check-naming-allowlist.mjs | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/check-release-hygiene.mjs | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/dr/pitr-drill.mjs | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/map-harness/run-query.mjs | source | 1 | 源码标识符/类型名/形参，非字面凭据 |
| scripts/test/b3.1g-negative-matrix.test.mjs | test | 1 | 测试夹具/断言，非真实凭据 |
| services/bff/src/app.ts | source | 1 | 源码标识符/类型名/形参，非字面凭据 |

> 类别“source”包含 vendored `itwinjs-core` 源码；“docs”包含 API 文档与项目
> 文档；“test”包含单测/e2e/full-stack-tests。每行判定为该类别的整体判定；
> 逐值检查见 §4.2/§4.3。

## 5. 命令 3：release hygiene（CI 模式）

```bash
node scripts/check-release-hygiene.mjs --mode ci --format markdown
```

结果：**退出码 0；PASS**（0 error / 0 warning / 6 waived / 2 skipped）。

| Check | Status | Errors | Warnings | Waived | Skipped |
|---|---|---:|---:|---:|---:|
| images.pinned | waived | 0 | 0 | 2 | 1 |
| release.profile | ok | 0 | 0 | 0 | 0 |
| build.scripts | waived | 0 | 0 | 1 | 0 |
| contract.shipped | ok | 0 | 0 | 0 | 0 |
| provenance.public | ok | 0 | 0 | 0 | 0 |
| manifest.release | skipped | 0 | 0 | 0 | 1 |
| secrets.defaults | waived | 0 | 0 | 3 | 0 |
| waivers.expired | ok | 0 | 0 | 0 | 0 |

waived 明细（来自工具输出）：

| Check | 文件 | Subject | Waiver | 到期 |
|---|---|---|---|---|
| images.pinned | docker-compose.yml | maildev/maildev:latest | dev-compose-maildev-latest | 2027-03-31 |
| images.pinned | docker-compose.yml | mcr.microsoft.com/azure-storage/azurite | dev-compose-azurite-untagged | 2027-03-31 |
| build.scripts | scripts/quickstart.ps1 | host-path:<Docker Desktop bin>（值省略） | dev-docker-desktop-path-quickstart | 2027-03-31 |
| secrets.defaults | docker-compose.yml | weak-default:HUB_DATABASE_PASSWORD | dev-postgres-password-default | **2026-12-31** |
| secrets.defaults | docker-compose.yml | well-known:storage-account-key | dev-compose-azurite-well-known-key | **2026-12-31** |
| secrets.defaults | scripts/generate-env.ps1 | well-known:storage-account-key | dev-generate-env-azurite-well-known-key | **2026-12-31** |

skipped：`docker-compose.release.yml` 由 release.profile + manifest 钉住；
release manifest 不存在，manifest 检查跳过。**release 模式未执行**（需要真实
dist-backend、release-manifest、native provenance/evidence）。

## 6. 未执行项（如实）

1. git 历史扫描（`git log -p` / `git grep` 历史）——未执行；本文 HEAD 由
   `.git` 文件只读解析，未运行 git。
2. 私有仓（luban-backend / imodelhub-services / imodel-native / 私有内核）——
   不可检查。
3. 部署 secret store、CI secrets、容器镜像层、运行时环境/内存——不可检查。
4. `.env`（可能含本地真实密钥）——主动未读取/未扫描。
5. gitleaks/trufflehog/detect-secrets/secretlint——未配置/未运行。
6. release 模式 hygiene、release manifest/native provenance、SBOM/签名/漏洞
   扫描——未执行。
7. 二进制文件内容与编码混淆扫描——未执行（rg 文本匹配）。
8. 未运行 git status，无法确认工作树 clean；并发文档任务可能改变文件集合。
9. **未执行** `scripts/generate-env.ps1`（会写根 `.env`）；仅静态阅读
   `scripts/generate-env.ps1` 与 `.env.example`。同理未执行任何启动/部署脚本。

## 7. 风险登记（不修复代码）

| ID | 风险 | 位置 | 判定/关闭条件 |
|---|---|---|---|
| R-SEC-004-01 | 文档字面 `X-API-Key` 示例值 | `docs/Deployment-Guide.md:209,535-536,614,620-628` | 文档示例；未在运行时配置中发现同值；需文档 owner + 安全 owner 复核是否曾为 live 凭据。关闭：改为占位符；如曾使用则按 runbook 轮换并留审计（值不在本文回显） |
| R-SEC-004-02 | 产品日志脱敏未实现 | 见卫生文档 §4.3 | 登记 gap；结构化脱敏+回归测试后关闭 |
| R-SEC-004-03 | local/ci waiver 债务（3 条 2026-12-31 到期） | `scripts/release-hygiene-waivers.json` | 到期前迁移或带 owner/期限续期；release 不得依赖 |
| R-SEC-004-04 | 无历史密钥扫描/专用 scanner | §6 | 引入专用 scanner 并跑 baseline 后关闭 |
| R-SEC-004-05 | service-token secret 未纳入 release requiredInputs | release-profile / RELEASE-EDGE §5 | 启用 service-token 时纳入并轮换 |

## 8. 关联任务与验收对照（SEC-004 扫描）

| 验收/约束 | 本文对应 | 结论 |
|---|---|---|
| 必须实际执行只读扫描并如实记录 | §3、§4、§5（命令/退出码/命中） | 已执行并记录 |
| 提供商令牌/私钥模式 + 敏感赋值模式 | §3.2、§4.1 | 已执行；命中逐类/逐值判定 |
| 命中逐个判定，不打印真实值 | §3.2/§4.3/§4.4（文件:行+判定）；Azurite 值替换 | 满足 |
| 范围声明（历史/私有仓/secret store/CI secrets） | §2、§6 | 明确未执行/不可检查 |
| 结论不得写成全平台 | 头部、§7 | 仅“本次扫描范围内无高危命中”+ 文档示例待复核 |
| 证据等级 E1 + 执行时间 + HEAD | 头部、§1 | 满足 |
| 命中登记风险项（owner 角色、关闭条件），不修复代码 | §7 | 满足 |
