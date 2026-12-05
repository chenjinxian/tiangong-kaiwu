# 隔离 PITR + 对象存储版本化/保留演练（本地 MinIO / S3Mock）

> 状态：**Local drill v2（2026-12-05）**。本文记录 `scripts/dr/pitr-drill.mjs` 的两种
> 对象存储路径：默认 **S3Mock 模拟器** 与显式 **单节点 MinIO 真实 S3 服务**。两者都是
> 本地/LAN 一次性演练，**不是生产灾备**，不改变 G1 #12 的 PARTIAL 状态，也不构成
> RPO≤5m / RTO≤1h 的持续合规证据。
>
> 关联：`docs/operations/DR-DRILL.md`（Phase A harness）、
> `docs/operations/PRODUCTION-DR-DRILL.md`（生产级定义，未执行）、
> `docs/operations/BACKUP-RESTORE.md`（开发基线）。

## 0. 一句话原则

**PostgreSQL PITR 与对象存储恢复必须成套验证，且只在一次性 drill 项目内执行。**
运行器在任何 Docker 调用前拒绝主项目 `tiangong-kaiwu`；卷/网络/端口全部带演练项目
前缀；默认跑完即删容器与卷。S3Mock 快、无凭据，但 retention 不强制；MinIO 是真实
S3 服务，能验证 object-lock 强制删除保护和 lifecycle 规则回读，但仍是单节点本地进程。

## 1. 能力层级（不可互相替代）

| 层级 | 资产 | 对象存储 | 能证明 | 不能证明 |
|---|---|---|---|---|
| 开发基线 | `BACKUP-RESTORE.md`；`pg_dump` + Azurite 卷 tar | Azurite | 可备份/可恢复的开发基线 | PITR、对象版本化、retention、HA |
| 快速演练（默认） | `scripts/dr/pitr-drill.mjs`（`--object-store s3mock`） | Adobe S3Mock（固定 digest） | WAL 归档 + base backup + `recovery_target_time`；bucket versioning、版本读取、delete marker、SHA-256 对账 | 真实对象存储持久性、object-lock 强制保护、lifecycle、永久版本删除 |
| 本地真实存储演练 | 同一运行器（`--object-store minio`） | 单节点 MinIO（固定 release） | 以上全部 + object-lock 阻止版本删除 + lifecycle 规则配置/回读 + 有效永久版本删除 | 生产 DR：HA、多节点纠删码、CRR、KMS、离站备份、备份策略、HITL 签字 |
| 生产 DR | `PRODUCTION-DR-DRILL.md` | 生产级对象存储 | 需真实生产级隔离环境 + owner 签字 | **未执行**；本仓无生产证据 |

## 2. 隔离模型

### 2.1 项目、端口、卷

- compose 项目必须匹配 `tiangong-kaiwu-drill` / `tiangong-kaiwu-drill-*`；主项目
  `tiangong-kaiwu` 被硬拒绝。
- 端口只绑定 `127.0.0.1`，按 `--port-offset 0..9` 整体 +100：

| 用途 | offset 0 | 说明 |
|---|---|---|
| PostgreSQL source | 25432 | WAL 归档 + base backup |
| PostgreSQL restore | 25433 | 一次性只读恢复实例，不属于 compose |
| S3Mock | 29090 | 默认路径；S3Mock 与 MinIO 不同时运行 |
| MinIO | 29091 | 真实 S3 路径；`--object-store minio` |

- 显式命名卷：`<project>-pgdata-source`、`-wal-archive`、`-basebackup`、
  `-s3mock-data`、`-minio-data`、`-pgdata-restore`。S3Mock 与 MinIO 卷互不复用。
- 主栈端口 5300/5301/5400–5403/10500–10502 等全部在保留集合中；preflight 另查
  宿主已发布端口冲突。

### 2.2 HITL 闸门

| 操作 | 闸门 |
|---|---|
| S3Mock 路径 `run` / `create` / 各 phase | 无额外确认（只写 `.drill/` 与演练项目） |
| MinIO 路径 `run` / `create` | **必须** `--confirm-project <drill-project>` **且** `--ack-real-object-store` |
| `down --delete-volumes` | 必须 `--confirm-project <drill-project>` |
| preflight（MinIO） | 必须能在 0600 工作区 `.env` 读到非默认、非弱的 MinIO 凭据，否则 fail-closed |

`run` 在 `finally` 中始终执行 teardown（默认删容器/卷），失败也不留演练容器或命名卷；
cleanup 校验的是演练项目容器与 6 个预期命名卷。postgres 镜像的 helper 容器已用
tmpfs 消除匿名卷，重跑确认没有新增匿名卷。`--keep-volumes` 仅用于调试并会如实记录
`volumesDeleted=false`。

## 3. 对象存储路径

### 3.1 S3Mock（默认，快速）

```powershell
node scripts/dr/pitr-drill.mjs run
```

- 镜像：`adobe/s3mock@sha256:ab01a694…8fca92`（固定 digest）。
- 验 bucket versioning、按 version ID 读取、delete marker、loss simulation。
- object-lock retention API 可写可读，但**不强制删除保护**；永久版本删除在 S3Mock 中
  返回 204 后仍可读到旧版本。运行器把这两点写成限制，不声明 retention enforcement。
- 适合回归：快、无凭据、无需额外镜像。

### 3.2 MinIO（真实 S3 服务，显式）

镜像固定为 `quay.io/minio/minio:RELEASE.2025-04-22T22-12-26Z`（`MINIO_RELEASE`）。
若本机 registry mirror 不能提供该镜像，可从 GitHub 官方 release 二进制构建本地镜像：

```powershell
node scripts/dr/build-minio-image.mjs
# 输出 local image tag + binary SHA-256，随后：
node scripts/dr/pitr-drill.mjs run --object-store minio `
  --minio-image tiangong-kaiwu-drill-minio:RELEASE.2025-04-22T22-12-26Z `
  --confirm-project tiangong-kaiwu-drill-pitr --ack-real-object-store
```

构建脚本的安全属性：

- release 固定，架构只接受 linux amd64/arm64；
- 二进制 SHA-256 同时对照脚本内固定值与 release `.sha256sum`；
- 二进制缓存在 `<repo>/.drill/minio-image-cache/`（gitignored），**不入库**；
- 镜像只含 MinIO 二进制与 `/data`，无凭据；标签记录 release 与 binary SHA；
- 单节点、drill-only，不构成生产数据面镜像。

MinIO 凭据由运行器生成（或从进程环境读取）后写入 0600 工作区 `.env`，compose 只从
环境变量读取；运行器拒绝缺失、过短或 `minioadmin` 默认凭据。凭据不进入 meta/state/
report/command log。

### 3.3 MinIO 路径的额外断言

| 断言 | 机制 | 失败处理 |
|---|---|---|
| bucket versioning | `PUT/GET ?versioning` | 非 Enabled 直接失败 |
| object-lock 已启用 | 创建 bucket 时带 `x-amz-bucket-object-lock-enabled`，`GET ?object-lock` 回读 | 未启用则失败 |
| retention 强制保护 | 对 probe 版本写 GOVERNANCE retention（+1 天），尝试 `DELETE ?versionId` | 删除返回 2xx 或版本仍可读则视为未强制；MinIO 路径要求“删除被拒/版本仍可读” |
| lifecycle 规则 | `PUT ?lifecycle` 写 30 天过期 + 7 天 noncurrent + 1 天 multipart abort，`GET ?lifecycle` 回读 | 规则/状态/天数不一致直接失败 |
| delete marker | 删除最新对象，GET latest 必须 404 | 失败即 integrity error |
| 版本保留 | delete marker 后按 version ID 读取旧版本并核对 SHA-256 | 失败即 integrity error |
| 永久版本删除 | `DELETE ?versionId` 后用 version ID GET 必须 404 | MinIO 路径必须有效；S3Mock 记录为模拟器限制 |
| restore 副本 | 按 version ID copy 到独立 restore bucket，校验 source version ID/大小/SHA | 失败即 integrity error |

**lifecycle 过期本身没有被等待**：过期按天、异步扫描，演练只证明规则被真实服务接受并
回读，不证明某个对象在本次演练中被 lifecycle 删除。retention 规则也不是备份策略。

## 4. 合成 Hub/MS 风格 schema（诚实边界）

演练在源 PostgreSQL 中创建**合成但具有代表性形状**的表，而不是导入私有 Hub/MS
schema 或迁移：

| 表 | 代表对象 | 关键列 |
|---|---|---|
| `hub_schema` | schema 版本 | `schema_version` |
| `hub_itwins` | 租户/项目 | `id` |
| `hub_imodels` | 文档 | `itwin_id`、`changeset_head` |
| `hub_changesets` | 不可变 changeset 链 | `changeset_index`、`parent_index`、`checksum`、`blob_key` |
| `hub_named_versions` | Named Version → checkpoint | `changeset_index`、`checkpoint_id` |
| `ms_briefcases` | briefcase 状态 | `state` |
| `ms_checkpoints` | checkpoint | `changeset_index`、`blob_key` |
| `ms_object_refs` | DB → 对象版本引用 | `object_key`、`version_id`、`sha256`、`bytes` |
| `dr_markers` | 恢复时间边界 | `name`、`created_at` |

对象键：3 个 changeset blob、1 个 baseline、1 个 checkpoint、1 个 tile。
post-target 编辑会插入 changeset 4、checkpoint `ckpt-002`、Named Version
`nv-drill-002`、把 head 推到 4、把 briefcase 置为 `dirty`，并写入 checkpoint 对象
v3。PITR 恢复后必须满足：head=3、changesets=3、checkpoints=1、Named Version=1、
briefcase=`synced`、post-target 行/对象版本全部不存在、无孤儿引用。

这仍然**不是**真实 Hub/MS schema：没有私有迁移、外键/约束全集、ledger/checkpoint
实现、ACL、审计或业务验收。它只证明“DB 行引用 + 对象版本 + 时间点恢复”在相近形状
上可对账。

## 5. 演练流程

1. `preflight`：项目/工作区/卷/网络/端口/镜像/凭据；记录主项目前后快照。
2. `up`：启动隔离 PostgreSQL（WAL 归档）与所选对象存储；等待 healthy。
3. `seed`：创建合成 schema 与 bucket；启用 versioning；MinIO 另配 lifecycle 与
   object-lock probe；写 v1 对象与 DB 引用；执行 delete-marker/版本删除探针。
4. `basebackup`：`pg_basebackup` 到演练卷。
5. `advance`：写入 v2 对象、pre-target marker、WAL switch/archive wait、
   post-target 变更（changeset 4/checkpoint v3/marker B）、SIGKILL 源 PostgreSQL；
   对 selected versions 建 delete marker 模拟对象丢失。
6. `restore`：base backup + 归档 WAL 恢复到 `recovery_target_time`，只读打开并验证
   marker/schema/rows；按 version ID copy 到 restore bucket。
7. `verify`：PITR 目标、marker、schema 版本、行数、跨存储 version/SHA/bytes、
   delete/retention/lifecycle、合成 schema 形状；计算 RPO/RTO。
8. `down`：删除 restore 容器、项目容器、网络与（默认）全部演练卷；检查残留。

RPO 口径：`max(0, lastAckedEditUtc - achievedRecoveryPointUtc)` 与
`max(0, requestedTargetUtc - newestSelectedVersionUtc)` 取最大值；WAL
`archive_timeout=60s` 是最坏归档边界，不是 RPO 承诺。RTO 口径：从宣布灾难点到
DB/对象/跨存储校验完成；不含业务验收、HA 切换、生产规模或签字。

## 6. 证据字段

报告位于 `<workspace>/evidence/pitr-drill-report.json`（+ `.sha256`），关键字段：

- `environment.objectStoreKind/objectStoreImage`、`environment.objectStore`
  （imageId、release、port、credentialsSource）；
- `isolation.checks`、`mainProjectUntouched`；
- `database.*`（base backup、archive、target、markers、schema、rows）；
- `representativeSchema.expected/observed/checks`；
- `objectStore.versioning/objectLock/retention/lifecycle/deletionBehavior/manifest/
  lossSimulation/restore`；
- `integrity.checks/errors`、`rpo`、`rto`；
- `claims`：本地 PITR/对象版本/联合恢复；MinIO 另有
  `localRetentionEnforcementProven`；`retentionEnforcementProven` 恒为 false；
  `productionDisasterRecoveryProven`、`g1Item12Closed`、`gateClaim` 恒为 false；
- `cleanup`（performed/volumesDeleted/residualResources）。

证据目录只在本机/私有证据库；报告含 bucket 名、对象键与本机路径，**不得提交公开仓**。

## 7. 2026-12-05 实际执行结果

> 本节只记录本机单次演练；结果不提升 Gate，也不代表持续合规。主栈/发布栈未停止、
> 未备份、未恢复、未删除任何资源；演练后主项目快照比较 `mainProjectUntouched=true`。

执行环境：Windows 11；Docker server 29.8.1；Docker Compose v5.5.1；Node v24.20.0。
两次演练都使用独立 compose 项目 `tiangong-kaiwu-drill-pitr`，跑完后容器/卷/网络全部删除，
`cleanup.residualResources=[]`、`volumesDeleted=true`。本机 live release 栈
（`tiangong-kaiwu-release`）容器未增删；`otherProjectsSnapshot` 只记录到一个与演练项目
无关的匿名卷新增（Docker/宿主其他活动），不是演练资源。

| 项 | S3Mock 快速路径 | MinIO 真实 S3 路径 |
|---|---|---|
| drill id | `pitr-s3mock-20261205-05` | `pitr-minio-20261205-04` |
| 对象存储 | `adobe/s3mock@sha256:ab01a694…8fca92` | 本地构建 `tiangong-kaiwu-drill-minio:RELEASE.2025-04-22T22-12-26Z`；imageId `sha256:091b0eaf…742afd`；二进制 SHA-256 `53e2a2cb…bb817c` |
| 结果 | **passed** | **passed** |
| RPO（单次） | combined 1.965s（DB 1.965s / object 0.722s） | combined 1.974s（DB 1.974s / object 0.721s） |
| RTO（单次） | 4.794s | 4.962s |
| PITR | target 命中、pre marker 存在、boundary/post marker 不存在、只读、schema 版本一致 | 同上 |
| 联合恢复 | 6 DB refs / 6 object versions，version ID + SHA-256 + bytes 对账通过 | 同上 |
| bucket versioning | source/restore 均 Enabled | source/restore 均 Enabled |
| delete marker / 旧版本读取 | 通过 | 通过 |
| 永久版本删除 | API 返回 204，但版本仍可读；记为 S3Mock 限制，不作为证据 | `DELETE ?versionId` 204 后 GET 404，**有效** |
| object-lock retention | 元数据可写可读，但删除未被阻止；`enforcementSupported=false` | GOVERNANCE 保留期内 `DELETE ?versionId` 返回 400，版本仍可读；`enforcementSupported=true` |
| lifecycle | 不支持（模拟器路径明确记录） | 规则 `drill-retention`：PUT 包含 `Expiration=30d`、`NoncurrentVersionExpiration=7d`、`AbortIncompleteMultipartUpload=1d`；GET 回读确认 Enabled/30d/7d（MinIO 未回显 abort 字段，未计为已验证）；**未等待实际过期** |
| 合成 Hub/MS schema | 14 项形状检查全过（head=3、changesets=3、checkpoints=1、NV=1、briefcase=synced、post-target=0、无孤儿） | 同上 |
| claims | 本地 PITR/对象版本/联合恢复=true；retention enforcement=false；生产/Gate=false | 本地 PITR/对象版本/联合恢复=true；**localRetentionEnforcementProven=true**；`retentionEnforcementProven=false`；生产/Gate=false |
| 报告 SHA-256 | `b98b3a2ebe621f47aaa6faae6e935168ccc4a8e9beabde2dbbc5eaa8c1c9bc6f` | `782dd301be6a6e84dd7aee7161e5f4bef88260c3348bcf3bc70c2fe18702c8e7` |

报告与 SHA 只在本机 `.drill/` 工作区；不要提交。

### 7.1 本次证明了什么

- 单节点 PostgreSQL 的 base backup + 归档 WAL 可以恢复到声明的 `recovery_target_time`，
  并在容差内命中；恢复库只读，post-target 行和 post-target 对象版本不出现。
- 合成 Hub/MS 形状的 changeset 链、Named Version → checkpoint、briefcase 和对象引用
  可以在 PITR 后保持自洽（行数、head、post-target 计数、孤儿引用均为预期值）。
- 对象存储可按 version ID 读取、创建 delete marker、保留旧版本；MinIO 上永久版本删除
  生效，object-lock GOVERNANCE retention 阻止了受保护版本的删除，lifecycle 规则被真实
  服务接受并可回读。
- 跨存储对账（DB 行 → 选定版本 → restore bucket 副本的 version/SHA/bytes）通过。
- 默认清理路径在成功和失败场景都能删除演练容器/卷；失败时报告仍如实标为 failed。

### 7.2 本次没有证明什么

- **不是生产 DR**：单节点 PostgreSQL、单节点 MinIO/S3Mock、单宿主；无 HA、故障切换、
  流复制、CRR、KMS/静态加密审计、离站副本、容量/许可/业务验收。
- **不是 backup policy**：lifecycle/object-lock 规则不替代备份调度、保留治理、DSR/
  legal hold、备份完整性巡检与异机副本；本次也没有等待 lifecycle 实际过期。
- **不是真实 Hub/MS schema**：合成表不代表私有迁移、约束全集、ledger/checkpoint
  实现、ACL/审计或前端业务打开验收。
- **RPO/RTO 只是单次小数据测量**：1.9s / 4.6s 不能推导生产规模、持续合规或 SLO；
  `archive_timeout=60s` 只是本次配置的最坏归档边界。
- **S3Mock 路径不能证明 retention/永久删除**：模拟器接受删除但继续提供旧版本。

### 7.3 本机 blocker 与已解决项

1. **MinIO 镜像 registry 拉取失败**：本机 Docker 配置的 mirror 对
   `quay.io/minio/minio:RELEASE.2025-04-22T22-12-26Z` / `minio/minio` 返回
   “manifest not found / 401 / denied / busy”，`mirror.gcr.io` 超时。
   解决：`scripts/dr/build-minio-image.mjs` 从 GitHub 官方 release 下载 linux-amd64
   二进制，校验固定 SHA-256（并与 release `.sha256sum` 交叉核对）后构建本地
   drill-only 镜像；演练显式传入 `--minio-image`。这是本机 registry 限制，不是
   MinIO 或演练逻辑缺陷。
2. **MinIO lifecycle PUT 需要 Content-MD5**：首次 MinIO 尝试返回
   `400 MissingContentMD5`；运行器现在对 MinIO 的非空请求体自动加 `Content-MD5`
   （同时参与 SigV4 签名），S3Mock 路径不变。
3. **PostgreSQL 首次初始化竞态**：`pg_isready` 可能在官方镜像的临时 initdb server
   上成功，随后该 server 关闭，导致 seed 收到 “database system is shutting down”。
   运行器改为等待 `current_setting('listen_addresses')` 非空（最终 server），
   同时仍检查容器存活。
4. **S3Mock 永久版本删除无效**：DELETE 返回 204 后旧版本仍可读；运行器把
   `permanentDeleteEffective=false` 写入证据，仅 MinIO 路径要求有效删除。
5. **helper 容器匿名卷残留**：`postgres` 镜像声明了
   `VOLUME /var/lib/postgresql/data`；restore prepare 与 `init-volumes` helper
   未挂载该路径时，Docker 会在 `--rm` 后留下匿名卷。已对两处改用 tmpfs，并在
   2026-12-05 重跑两种路径确认“新增卷为空、演练容器/命名卷为零”。

## 8. 明确限制

1. **单节点**：PostgreSQL 与对象存储都是单实例；无 HA、流复制、故障切换、跨区。
2. **S3Mock 不是真实对象存储**：retention 不强制、永久版本删除无效；只能作为快速回归。
3. **单节点 MinIO 不是生产对象存储**：无多节点纠删码、CRR、KMS/静态加密审计、
   容量/配额/限流、离站副本；容器与数据卷都在同一宿主。
4. **lifecycle 未等待过期**：规则被真实服务接受并回读，但过期异步/按天，不能证明
   实际删除行为；retention/lifecycle 规则不能替代备份策略与保留治理。
5. **合成 schema**：不是 Hub/MS 真实 schema/迁移/ledger；不能证明应用级一致性、
   changeset 链校验、checkpoint 内容、ACL/审计或业务验收。
6. **RPO/RTO 单次测量**：小数据量、单次运行；不证明生产规模、持续合规或业务签字。
7. **无生产 provider/凭据/客户数据**：本演练不接入任何生产环境，也不产生生产证据。
8. **G1 #12 仍为 PARTIAL**：真实生产级 PITR/对象版本化、备份策略/HITL、provider
   选择与 owner 签字仍缺；G0 NO-GO、G1 formal 0/15、Stage 1 未启动均不变。
