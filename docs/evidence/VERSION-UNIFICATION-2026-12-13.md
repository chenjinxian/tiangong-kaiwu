# 1.94 版本统一执行记录（2026-12-13）

> **状态：本地源码/构建列车已对齐到 1.94；未推送、未发布、未重建部署镜像。**
> 不是 release、不是 QA、不是 artifact-mode 证据、不是所有仓的发布级统一。
> Owner 2026-12-13 第三轮授权：1.94 最新源码列车；先统一并跑通，再清理；不推送/不发布。

## 1. 已执行（本地）

> 标 † 的行为**本机执行/私有仓审计摘要**，公开仓读者无法复测；不是 release/QA 证据。

| 面 | 动作 | 结果 |
|---|---|---|
| 私有 backend † | local `main` fast-forward 到最新分支（含 outputState/entityClass/reason-matrix；4 个提交领先 origin/main） | 本地合并完成；**未 push** |
| 私有 backend 构建/测试 † | `npm run build`（tsc）；`FeatureRpcImpl.sketchV2Output.test.ts` | build exit 0；**19/19 passed** |
| 公开 shared † | `corepack pnpm@10 --filter @luban-cad/shared run build` | exit 0；产物 `LubanFeatureRpcInterface.interfaceVersion = 1.94.0` |
| 公开 editor † | common/backend/frontend build | exit 0 |
| 公开 viewer † | `--filter @luban-cad/viewer run build` | exit 0 |
| 公开 web † | `tsc --noEmit && vite build` | exit 0；`dist/index.html` 生成 |
| 1.94 候选 MS † | 既有 `dist-backend/modeling-server` provenance：RPC 1.94.0、head `e940b5d`、`dirty=false`、本地 native（非发布） | 与合并后功能代码一致（新增提交仅测试）；此前真栈证据 `211834` 7/7/6.0m |
| 公开 shared 源 | Feature RPC **1.94.0**；`LubanRpcInterface` **1.1.0** | 与候选 MS metadata 1.94.0 配对 |

**配对口径**：私有 backend 以 `link:` 消费公开 `packages/shared`；候选 MS provenance 记录
`LubanFeatureRpcInterface-1.94.0`；本轮构建与既有候选均基于同一 1.94 契约源。不是
release manifest/digest 配对。

## 2. 未对齐/未执行

| 面 | 状态 | 原因/下一步 |
|---|---|---|
| 运行中 release 栈 † | 9 个容器仍为 `backend-20261129b` 镜像（web/Hub/WA/BFF 构建于 2026-11-29） | 未重建/未部署；属 P1/P4，需 release owner 与回滚对 |
| Hub 源码 vs 镜像 † | 源码最后提交 2026-12-07，镜像 2026-11-29 | 镜像旧于源码；fresh-DB bootstrap 未证；未重建 |
| `imodel-native` † | `dev/source-build` 领先 78、6 个 modified/untracked | WIP 未分类；候选使用本地 dev native；无发布 provenance |
| ACIS 内核仓 † | main 领先 1、519 个 dirty/untracked | WIP 不可盲提；未统一 |
| `itwinjs-core`（vendored） | 公开仓内无 tracked/untracked 代码改动；ignored 构建产物存在 | 无需源码变更；subtree 同步待 P0 复测 |
| DanQing † | 0/0、1 个未跟踪 docs 目录、未接入 | 不作为本轮依赖 |
| 公开仓 → origin | 本地 main 领先 origin/main（本轮后 54 提交） | **未 push** |
| tag/release | 无新 tag、无 `release-manifest.json`、无 SBOM/签名/attestation | **未发布** |

## 3. 结论与边界

- **源码/构建列车**：公开 shared→editor→viewer→web 与私有 backend 已在本机对齐到
  1.94；私有 backend 构建与 reason-matrix 测试通过；公开生产构建通过。
- **部署列车**：运行镜像未更新；Hub/web/WA/BFF 仍是旧 tag；不能宣称“运行栈已统一到 1.94”。
- **WIP 仓**：native/ACIS 的未提交改动未盲提；需 owner 分类后再统一。
- **未执行**：push、merge 到远程、tag、manifest、SBOM/签名、部署、发布、独立 QA。

## 4. 不宣称

- 不宣称所有项目已统一到发布级版本；不宣称运行栈已是最新。
- 不宣称 1.94 已发布、已推送、QA 通过、artifact-mode 通过或回滚基线存在。
- 不包含私有源码、私有绝对路径、密钥、native 构建证据或客户数据。
