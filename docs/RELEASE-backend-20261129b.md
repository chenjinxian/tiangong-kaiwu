# Release backend-20261129b（本地体验预览，W7.1 native）

> **非工业发布**。本 release 用于让新用户 `clone` 后可用 quickstart 完成
> 注册/登录 → 建文档 → 建模型 → 编辑模型；未提供 SBOM、镜像签名/attestation、
> release-manifest，未通过 G0/G1 Gate，不得用于生产、合规或对外 SLA 承诺。
>
> **取代 `backend-20261129`**：镜像内容与 digest 完全相同（web 源未变），仅
> modeling-server 产物更换为 W7.1 修复后的 native。`backend-20261129` 保留为历史预览。

- 日期：2026-11-29
- 公开源提交：`7d95bd9b4e52`（branch `main`；web 镜像
  `GIT_COMMIT=7d95bd9b4e52`；本发布记录提交随后，tag `backend-20261129b` 指向
  发布记录提交）
- Feature RPC 契约：`1.85.0`
- GitHub Release：<https://github.com/chenjinxian/tiangong-kaiwu/releases/tag/backend-20261129b>
- Release 资产：`modeling-server-win-x64-backend-20261129b.tgz`
  - size：144,360,435 B
  - sha256：`80659839b8734a27329fabf32500406565c41fbb61dcdc628051e719d3d8cebf`

## 镜像（GHCR，tag `backend-20261129b`）

| 镜像 | digest | 说明 |
|---|---|---|
| `ghcr.io/chenjinxian/luban-web-public` | `sha256:26b64e79066c1526beb0a8f3aa379b2b701f53f01fd4aafd29f4ac4c057aadb7` | 本仓当前源码构建（`GIT_COMMIT=7d95bd9b4e52`；生产行为，E2E hook 关闭）；`VITE_B_MODEL_ENABLED=true`；与 `backend-20261129` 同 digest |
| `ghcr.io/chenjinxian/imodelhub-public` | `sha256:e1a52ad2b2cea00480eac06c9b1e68ca7c8d826453b60cf97e859714d30b003c` | 同代 hub 镜像；与 `backend-20261129` 同 digest |
| `ghcr.io/chenjinxian/luban-webhook-agent-public` | `sha256:7c4c170744ec8d61cd35056beb9c9b0eda2b14af7083b362540df5af5d67eed1` | 同代 webhook-agent 镜像；与 `backend-20261129` 同 digest |
| `ghcr.io/chenjinxian/luban-bff-public` | `sha256:33dc3b88502912fc034f0587216afd683be0649fb6bfb20ad3645ba061940fb5` | 同代 BFF 镜像；与 `backend-20261129` 同 digest |

`scripts/fetch-backend.ps1` 会把 release tag 写入 `.env` 的
`LUBAN_RELEASE_TAG`；compose 的四个公开镜像与 MS 产物使用同一 tag。四个镜像
tag 由 `backend-20261129` 原样重推（层未变化），digest 逐字节相同。

## modeling-server 产物

- 契约：`LubanFeatureRpcInterface.interfaceVersion=1.85.0`
  （source sha256 `eae4bc5a…`，与公开源一致）。
- native：`@bentley/imodeljs-native` `5.15.5`，dev build；从 pinned tag
  `v5.15.5` 的显式 Delivery 打包。
- 修复（W7.1，承 W7）：
  - **源侧**：`AcisTopology` 两处裸 `surface/curve::point_perp`（Face/Edge 最近点）
    使用 ACIS `fp_sentry` 屏蔽浮点异常，并对 foot/uv/parameter 做有限性校验；
    NaN/Inf 查询 fail-closed。
  - **边界策略**：键控任务边界 SEH 守卫按码分级——浮点类
    `0xC000008D..0xC0000093` 转为可恢复的任务失败（会话继续）；其他 SEH 转为
    任务失败并请求会话停机（fail-closed）。
  - **C++ 异常**：MSVC `throw` 的 SEH 码在守卫过滤器中放行，异常类型/消息由调用方
    原样收到，不会误触发停机。
  - W7 的逐任务 trace/watchdog 诊断已从产品二进制移除（无 env 分支）。
  - 详情见 `docs/architecture/P1-STATUS-2026-11-25.md` §40.5。
- 产物 native 指纹（与 `dist-backend` 实际文件一致）：
  - `iTwinBRepCore.dll` `225e44fe3952307f82caadada00d9777e0b25a7b2e800615b8de0250026888e1`（880,640 B）
  - `iTwinPSBRepGeometry.dll` `e2519d1ae54c707179ddae78625c6047f9757558c5bb0702ebadae203780599a`（315,904 B）
  - `imodeljs.node` `5e05c73a24170ff9b88667941b99e7a1925c717ac181e4c366813cc77c9a5ef6`
  - `SPAAcisDs.dll` `41be0fd763818f3f288aa9a74aca7c943fdfb69ea766d1fea4a68cd03296ccc6`
  - `iTwinNapi.dll` `1533e67b74d2caaafe342fa25885b5540f3a9155471a7f728854bce5a9c9f97e`
- 与 `backend-20261129` 的产物差异仅在 `iTwinBRepCore.dll`（W7.1）；`imodeljs.node`
  导出面未变，故字节相同。
- 打包前通过 release lock 冻结安装、真实 `tsc`（无 `--noCheck`）、
  依赖唯一性/tgz 断言；产物内只含脱敏 `provenance.public.json`。native 交付
  未被 `Gtest`/调试备份目录污染（`tar -tzf` 断言 0 命中）。

## 验收（本机生产镜像 + artifact 模式）

1. 使用 `docker compose` project `tiangong-kaiwu-release`（hub/WA/BFF/web 为
   `backend-20261129`，与 b 同 digest）。
2. `dist-backend` 解压本 release tgz；`start-ms-host.ps1` 产物模式启动，
   `iTwinBRepCore.dll` 指纹与上节一致，`GET /health` 200。
3. `sketch-extrude`（草图线+弧闭环 → 拉伸成体 → 撤销重做闭环）：**2 passed**
   （3.7 min；含 auth setup）。说明：该 spec 的断言需要通过 `window.__lubanE2E`
   读取 briefcase 信息；深链验证使用**同源同提交**的 E2E-hook 镜像
   `luban-web-public:backend-20261129-e2e`（仅测试观测面，发布镜像 hooks 关闭，
   行为代码相同）。
4. 用例后 `GET http://127.0.0.1:5401/health`：**200**；MS 日志中
   `unrecoverable structured exception`、`recoverable FP SEH`、
   `session shutdown requested` 均为 **0** 次，`session closed` 正常出现——
   即 W7.1 源侧守卫下不再触发任务级 SEH，且会话未被错误停机。
5. `verify-stack.ps1 -SkipBaseline`（生产 web 镜像 + artifact MS，独立
   project）：**13/13 全部通过**（Step E web revision 与源提交一致
   `7d95bd9b4e52`；Step G web/MS 契约同为 1.85.0；Step F hub 镜像/stale 检查通过）。

## 已知限制与后续

- 本 release 未生成 SBOM/签名/attestation/release-manifest；不是 G1/G0 工业
  Gate 的产物，也不证明生产可用。
- 触发过 SEH 的几何操作仍有“无结果”的失败面；W7.1 只保证它不挂死、不错误停机，
  数值路径的其余入口按同一 `fp_sentry` + 有限性模式逐步铺开。
- 同代工业发布必须：重发全部镜像、补齐发布证据与 manifest、通过 release gate +
  `verify-stack` + 产物模式编辑器冒烟，并在发布记录中登记 digest 与审批。
- `backend-20261129`（W7 产物）保留为历史预览，由本 release 取代；
  `backend-20261125b` 及更早预览保留为历史；`backend-20261125`（无 `b`）产物
  的 native 组合在打开 briefcase 时挂起，已废弃，不得使用或发布。
