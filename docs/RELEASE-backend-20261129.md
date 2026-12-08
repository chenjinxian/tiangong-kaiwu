# Release backend-20261129（本地体验预览）

> **已由 `backend-20261129b` 取代（2026-11-29）**：镜像 digest 相同，MS 产物更换为
> W7.1 native（数值 SEH 源侧守卫 + 码级 fail-closed）。新部署请使用
> [`RELEASE-backend-20261129b.md`](./RELEASE-backend-20261129b.md)；本记录仅作历史。

> **非工业发布**。本 release 用于让新用户 `clone` 后可用 quickstart 完成
> 注册/登录 → 建文档 → 建模型 → 编辑模型；未提供 SBOM、镜像签名/attestation、
> release-manifest，未通过 G0/G1 Gate，不得用于生产、合规或对外 SLA 承诺。

- 日期：2026-11-29
- 公开源提交：`7d95bd9b4e52`（branch `p1-platform-20261125`；web 镜像
  `GIT_COMMIT=7d95bd9b4e52`；本发布记录提交随后，tag `backend-20261129` 指向
  发布记录提交）
- Feature RPC 契约：`1.85.0`
- GitHub Release：<https://github.com/chenjinxian/tiangong-kaiwu/releases/tag/backend-20261129>
- Release 资产：`modeling-server-win-x64-backend-20261129.tgz`
  - size：144,358,662 B
  - sha256：`bbe4a0c6abb7e990aed32346e193f696a9acb410463feb4497af69b5fafe3c1c`

## 镜像（GHCR，tag `backend-20261129`）

| 镜像 | digest | 说明 |
|---|---|---|
| `ghcr.io/chenjinxian/luban-web-public` | `sha256:26b64e79066c1526beb0a8f3aa379b2b701f53f01fd4aafd29f4ac4c057aadb7` | 本仓当前源码构建（`GIT_COMMIT=7d95bd9b4e52`；生产行为，E2E hook 关闭）；`VITE_B_MODEL_ENABLED=true`；`latest` 同 digest |
| `ghcr.io/chenjinxian/imodelhub-public` | `sha256:e1a52ad2b2cea00480eac06c9b1e68ca7c8d826453b60cf97e859714d30b003c` | 同代 hub 镜像；`latest` 同 digest |
| `ghcr.io/chenjinxian/luban-webhook-agent-public` | `sha256:7c4c170744ec8d61cd35056beb9c9b0eda2b14af7083b362540df5af5d67eed1` | 同代 webhook-agent 镜像；`latest` 同 digest |
| `ghcr.io/chenjinxian/luban-bff-public` | `sha256:33dc3b88502912fc034f0587216afd683be0649fb6bfb20ad3645ba061940fb5` | 同代 BFF 镜像；`latest` 同 digest |

`scripts/fetch-backend.ps1` 会把 release tag 写入 `.env` 的
`LUBAN_RELEASE_TAG`；compose 的四个公开镜像与 MS 产物使用同一 tag。

## modeling-server 产物

- 契约：`LubanFeatureRpcInterface.interfaceVersion=1.85.0`
  （source sha256 `eae4bc5a…`，与公开源一致）。
- native：`@bentley/imodeljs-native` `5.15.5`，dev build；从 pinned tag
  `v5.15.5` 的显式 Delivery 打包。
- 修复：**W7 SEH 越过键控任务收尾导致的下游会话关闭死锁**已在 native 修复——
  键控任务闭包内的 ACIS 结构化异常（`0xC0000090`）现在由任务边界守卫捕获并转为
  确定性操作失败，完成/回收信号必达；不再出现建模后 `GET /health` 永久超时。
  详见 `docs/architecture/P1-STATUS-2026-11-25.md` §40.4。
- 产物 native 指纹（与 `dist-backend` 实际文件一致）：
  - `iTwinBRepCore.dll` `9f07e9f30c786feaf94c7ff387c15ca677867573be54d4cab7fc0dcbcfa2ca98`（885,248 B）
  - `iTwinPSBRepGeometry.dll` `e2519d1ae54c707179ddae78625c6047f9757558c5bb0702ebadae203780599a`（315,904 B）
  - `imodeljs.node` `5e05c73a24170ff9b88667941b99e7a1925c717ac181e4c366813cc77c9a5ef6`
  - `SPAAcisDs.dll` `41be0fd763818f3f288aa9a74aca7c943fdfb69ea766d1fea4a68cd03296ccc6`
  - `iTwinNapi.dll` `1533e67b74d2caaafe342fa25885b5540f3a9155471a7f728854bce5a9c9f97e`
- 打包前通过 release lock 冻结安装、真实 `tsc`（无 `--noCheck`）、
  依赖唯一性/tgz 断言；产物内只含脱敏 `provenance.public.json`。native 交付
  未被 `Gtest`/调试备份目录污染（`tar -tzf` 断言 0 命中）。

## 验收（本机生产镜像 + artifact 模式）

1. 使用 `docker compose` project `tiangong-kaiwu-release`（hub/WA/BFF 为
   `backend-20261129`），web 容器切到生产镜像
   `luban-web-public:backend-20261129`（`GIT_COMMIT=7d95bd9b4e52`；
   `VITE_E2E_HOOKS` 关闭）。
2. `dist-backend` 解压本 release tgz；`start-ms-host.ps1` 产物模式启动，原生
   指纹与上节一致。
3. `sketch-extrude`（草图线+弧闭环 → 拉伸 → 撤销 → 重做）：**2 passed**。
   说明：该 spec 的断言需要通过 `window.__lubanE2E` 读取 briefcase 信息；深链验证
   使用**同源同提交**的 E2E-hook 镜像 `luban-web-public:backend-20261129-e2e`
   （仅测试观测面，发布镜像 hooks 关闭，行为代码相同）。生产镜像本身由
   `verify-stack` 与 auth/页面链路验证。
4. 用例后 `GET http://127.0.0.1:5401/health`：**200**（修复前为永久超时）。
5. `verify-stack.ps1 -SkipBaseline`（生产 web 镜像 + artifact MS，独立
   project）：**13/13 全部通过**（Step E web revision 与源提交一致
   `7d95bd9b4e52`；Step G web/MS 契约同为 1.85.0；Step F hub 镜像/stale 检查通过）。

## 已知限制与后续

- 本 release 未生成 SBOM/签名/attestation/release-manifest；不是 G1/G0 工业
  Gate 的产物，也不证明生产可用。
- SEH 触发的几何操作本身按失败返回（fail-closed）；操作成功需继续定位 ACIS
  浮点异常（后续几何质量项）。
- 同代工业发布必须：重发全部镜像、补齐发布证据与 manifest、通过 release gate +
  `verify-stack` + 产物模式编辑器冒烟，并在发布记录中登记 digest 与审批。
- 上一版 `backend-20261125b` 保留为历史预览；`backend-20261125`（无 `b`）
  产物的 native 组合在打开 briefcase 时挂起，已废弃，不得使用或发布。
