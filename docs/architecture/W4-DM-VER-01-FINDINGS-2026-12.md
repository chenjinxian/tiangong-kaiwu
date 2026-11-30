# W4 SPIKE-DM-01 — 版本 / checkpoint / NV / 只读 / 引用一致性（2026-12）

> 状态：**EXECUTED — PARTIAL（required 20/20 PASS；55 用例 53 PASS / 2 FAIL）；error-envelope 已在 review 分支修复（unit-level）。**
> 这不是整体 PASS；按 W4 “部分通过≠通过” 规则，不得把 required 20/20 写成
> Spike PASS。两个 FAIL 是额外的 error-envelope 契约发现。
> 隔离 Compose 项目 `p1-w4-dm` 已 `down -v`；live `tiangong-kaiwu-*` 未变。

## 1. 方法与隔离

- 独立 `p1-w4-dm` Compose 项目：fresh Postgres/Redis/Azurite/Maildev + 隔离
  Hub/MS/WA/worker；端口 15942/15989/12400–12402/12425/12480/15720–15722/19193。
- 真实 Part Studio push、native checkpoint、Named Version 只读打开、第二个真实
  changeset、完整 NV/checkpoint/ACL/version-reference 用例集。
- 未重建产品源码；Hub dist 按内容（HEAD 模块/字面量/59 migrations/feature needles）
  校验；MS/WA/worker dist SHA-256 与既有 P29 证据一致。
- 结果：55 用例，**53 PASS / 2 FAIL / 0 NOT-RUN**；20 个 required 类别全部 PASS。
- 清理：W4 容器 0、卷 0、11 个端口全部空闲；live stack hash 前后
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

## 3. 两个额外 FAIL（error-envelope）

Hub 错误包为 `{statusCode,message,error:{code}}`。以下业务码未注册到
`BUSINESS_ERROR_CODES`，所以正确的 HTTP 409 在规范化 envelope 中退化为
`error.code=Conflict`：

- `CheckpointNotReady`（C53 / C12）
- `VersionRefKeyExists`（C54 / C32）
- `NamedVersionHasVersionRefs`（C54 / C34、C49）
- `NamedVersionHasCheckpoint`（C54 / C36）

HTTP 状态/守卫行为正确，required 类别仍 PASS；但如果 SDK/MCP 依赖稳定业务码
分支，这是契约缺口。已在 §7 修复（unit-level）；E2E 未复跑。

## 4. 其他 caveat

- Hub dist mtime 早于 HEAD commit 时间；本轮用内容校验而非重建，记录为 provenance
  caveat。
- MS push 产生 legacy changeset chain（`chainHash` null）；worker 使用 Hub 文档的
  `CHECKPOINT_ALLOW_LEGACY_CHAIN=true` 兼容路径，未改源码。
- checkpoint GET 证据故意省略短时 SAS `directoryAccessInfo/downloadUrl`。
- 本次只证明隔离栈上的版本/checkpoint/只读/引用行为；**不**证明 G1/G2、发布、
  HA、DR、规模、多用户、生产 ACL/多租户。

## 5. 对决策的含义

- DM-VER-01 的 20 个 required 类别在隔离栈上全部通过；这是 W4 从 NOT-RUN 到
  runtime evidence 的主要进展。
- 由于 2 个额外契约 FAIL，整体仍是 **PARTIAL**；不能按“部分通过=通过”勾销。
- 需要单独决定 error-envelope 业务码注册（或声明 SDK 只依赖 HTTP 状态），再复跑
  C53/C54。
- 版本/checkpoint/NV 的 required 行为可作为 C1–C4/G2 评审的输入，但不冻结它们；
  CACHE/ID 的失败仍需 D20/D17-3 处理。

## 6. 证据与不宣称

- 临时结果在 `<TEMP>/p1-w4-dm/`（仓外）；产品仓库未改。
- 私有源路径/凭据/短时 SAS 不进入本文；只保留行为/契约级描述。
- 本文 §1–§6 是修复前证据；error-envelope 修复状态见 §7。无 Spike PASS、无
  Gate/G2 冻结、无发布/DR/HA 声明。

## 7. Error-envelope 修复状态（2026-11-30，owner-approved）

已在 Hub review 分支 `p1-w4-dm-errors-20261130` 提交（`b55c1b1`）并推送；未合并 main，未触碰 live：

- 将 `CheckpointNotReady`、`VersionRefKeyExists`、`NamedVersionHasVersionRefs`、
  `NamedVersionHasCheckpoint` 注册到稳定业务错误码表；HTTP 409 不变，规范化
  `error.code` 保留稳定码。
- 新增 4 条 registry 断言 + 4 条 envelope 断言；独立复跑 7 suites / 89 tests 全绿。
- 这是 unit/envelope-level 修复；C53/C54 的隔离栈 E2E 尚未复跑，DM-01 整体仍是
  PARTIAL，不据此宣称 PASS 或 Gate 进展。
