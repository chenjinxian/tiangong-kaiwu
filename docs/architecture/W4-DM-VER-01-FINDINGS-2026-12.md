# W4 SPIKE-DM-01 — 版本 / checkpoint / NV / 只读 / 引用一致性（2026-12）

> 状态：**EXECUTED — PASS（isolated stack；required 20/20；修复后 55/55 PASS）。**
> 首跑 53/55 + 2 个额外 error-envelope FAIL；Hub 修复分支 `b55c1b1` 重建 dist 后
> 在 `p1-w4-dm2` 复跑，C53/C54 转为 PASS。仍只是隔离栈证据：无浏览器 UI、无
> 发布/HA/DR/规模/多用户/Gate 声明。
> 隔离 Compose 项目 `p1-w4-dm`/`p1-w4-dm2` 均已 `down -v`；live `tiangong-kaiwu-*` 未变。

## 1. 方法与隔离

- 独立 `p1-w4-dm` Compose 项目：fresh Postgres/Redis/Azurite/Maildev + 隔离
  Hub/MS/WA/worker；端口 15942/15989/12400–12402/12425/12480/15720–15722/19193。
- 真实 Part Studio push、native checkpoint、Named Version 只读打开、第二个真实
  changeset、完整 NV/checkpoint/ACL/version-reference 用例集。
- 未重建产品源码；Hub dist 按内容（HEAD 模块/字面量/59 migrations/feature needles）
  校验；MS/WA/worker dist SHA-256 与既有 P29 证据一致。
- 首跑结果：55 用例，53 PASS / 2 FAIL / 0 NOT-RUN；20 个 required 类别全部 PASS。
- 修复后复跑（`p1-w4-dm2`，Hub `b55c1b1` dist 重建）：**55/55 PASS**；C53/C54
  的 409 envelope 现在保留稳定业务码。
- 清理：两次运行 W4 容器 0、卷 0、端口全部空闲；live stack hash 前后
  `c1efb697…` 完全一致；源工作树在运行前后不变；日志已脱敏。

## 2. Required 20/20 覆盖

| # | 类别 | 结果 |
|---:|---|---|
| 1 | changeset head/index 前后一致 | PASS |
| 2 | sealed changeset 上 NV create（201 + metadata） | PASS |
| 3 | NV duplicate/conflict/idempotency | PASS |
| 4 | NV list + 分页/范围 | PASS |
| 5 | NV update name/description | PASS |
| 6 | NV 软删除 + 列表消失 | PASS |
| 7 | 软删除后 recreate | PASS |
| 8 | 未绑定 NV checkpoint GET 真 409 | PASS |
| 9 | worker 完成后 bind 200 | PASS |
| 10 | checkpoint current/preceding | PASS |
| 11 | NV 只读打开（readonly=true, briefcaseId=0） | PASS |
| 12 | 只读 NV 上 FeatureOp 写被拒绝 | PASS |
| 13 | 缺失 NV 404 | PASS |
| 14 | malformed NV id fail-closed | PASS |
| 15 | owner vs non-member ACL | PASS |
| 16 | NV 操作不改变 head | PASS |
| 17 | 不存在 changeset/index 的 NV 被拒绝 | PASS |
| 18 | checkpoint binding guard | PASS |
| 19 | version-reference API | PASS |
| 20 | repeated bind/reuse 不重复绑定 | PASS |

关键实际值：head 1→1 和 2→2；baseline index 0 successful；duplicate name 409；
same-changeset different-name 201；`$top`/continuation 分页；PATCH 不改 changeset；
DELETE 204→GET 404→recreate 201（active=1/deleted=1）；unbound 409 + Retry-After 30；
bind 后 200 successful index 1；index 2 读 preceding index 1；readonly
briefcaseId 0 + Part Studio 存在；写 FeatureOp 被拒；owner 200、non-member
read/list/write 403（secured iModel 同样）；index-2 NV 保持 409，PUT 只调度
index 2、0 binding；version-ref create/list/get/resolved/duplicate 409/pinned NV
delete 409/unready index-2 ref null checkpoint/delete 204；重复 bind 仍 200 且
每 NV 恰好 1 binding。

## 3. 两个额外 error-envelope 用例（首跑 FAIL，复跑 PASS）

Hub 错误包为 `{statusCode,message,error:{code}}`。以下业务码未注册到
`BUSINESS_ERROR_CODES`，所以正确的 HTTP 409 在规范化 envelope 中退化为
`error.code=Conflict`：

- `CheckpointNotReady`（C53 / C12）
- `VersionRefKeyExists`（C54 / C32）
- `NamedVersionHasVersionRefs`（C54 / C34、C49）
- `NamedVersionHasCheckpoint`（C54 / C36）

HTTP 状态/守卫行为正确，required 类别仍 PASS；但首跑时如果 SDK/MCP 依赖稳定
业务码分支，这是契约缺口。Hub 修复分支 `b55c1b1` 重建 dist 后复跑：C53/C54
均 PASS，`error.code` 分别为 `CheckpointNotReady`、`VersionRefKeyExists`、
`NamedVersionHasVersionRefs`、`NamedVersionHasCheckpoint`，无 generic `Conflict`。

## 4. 其他 caveat

- Hub dist mtime 早于 HEAD commit 时间；本轮用内容校验而非重建，记录为 provenance
  caveat。
- MS push 产生 legacy changeset chain（`chainHash` null）；worker 使用 Hub 文档的
  `CHECKPOINT_ALLOW_LEGACY_CHAIN=true` 兼容路径，未改源码。
- checkpoint GET 证据故意省略短时 SAS `directoryAccessInfo/downloadUrl`。
- 本次只证明隔离栈上的版本/checkpoint/只读/引用行为；**不**证明 G1/G2、发布、
  HA、DR、规模、多用户、生产 ACL/多租户。

## 5. 对决策的含义

- DM-VER-01 的 required 20/20 与修复后 55/55 均在隔离栈上 PASS；这是 W4 从
  NOT-RUN 到 runtime evidence/通过的主要进展。
- error-envelope 业务码已注册并在隔离栈复跑通过；这是 unit + E2E 的 Hub 修复。
- 但仍只是隔离栈证据：无浏览器 UI、无 release/HA/DR/规模/多用户；不能据此宣称
  生产就绪或 Gate 通过。
- 版本/checkpoint/NV 的 required 行为可作为 C1–C4/G2 评审的输入，但不冻结它们；
  CACHE/ID 的失败仍需 D20/D17-3 处理。

## 6. 证据与不宣称

- 临时结果在 `<TEMP>/p1-w4-dm/`（仓外）；产品仓库只做了已提交的 Hub 修复分支。
- 私有源路径/凭据/短时 SAS 不进入本文；只保留行为/契约级描述。
- 最新证据 run `w4-dm-20261130T072054Z`，project `p1-w4-dm2`；首跑证据保留为历史。
- 这是 isolated-stack PASS；无 Gate/G2 冻结、无发布/DR/HA/UI 声明。

## 7. Error-envelope 修复状态（2026-11-30，owner-approved）

已在 Hub review 分支 `p1-w4-dm-errors-20261130` 提交（`b55c1b1`）并合并/推送 main `ba98c27`；未触碰 live。Hub dist 已从该 commit 重建并复跑 E2E：

- 将 `CheckpointNotReady`、`VersionRefKeyExists`、`NamedVersionHasVersionRefs`、
  `NamedVersionHasCheckpoint` 注册到稳定业务错误码表；HTTP 409 不变，规范化
  `error.code` 保留稳定码。
- 新增 4 条 registry 断言 + 4 条 envelope 断言；独立复跑 7 suites / 89 tests 全绿。
- 修复后 `p1-w4-dm2` 复跑：**55/55 PASS**，required 20/20；C53/C54 稳定码断言
  通过。DM-01 按 W4 isolated-stack 规则为 PASS；仍无浏览器 UI/Gate/生产声明。
