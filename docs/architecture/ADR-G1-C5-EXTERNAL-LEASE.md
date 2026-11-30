# ADR-G1-C5：Postgres 外部写租约与 fencing（C5）

> 状态：**Proposed; owner direction approved 2026-11-30; no ARB signature; C5 not implemented; LS-01..07 BLOCKED; P0-04 gate open**（owner 已批准 ADR 方向与独立 lease DB 方向，见 [D30-3](./OWNER-DECISIONS-2026-11-30-PHASE30.md)；ARB 签字/实现未开始）
> 日期：2026-11-28
> 决策来源：`AIRR-2026-11-27-C5-EXTERNAL-LEASE.md` §5.11（实施前开放决策）、`SESSION-ISOLATION-DESIGN.md` §6/§6.6（§6.6.1–§6.6.8）、`P1-STATUS-2026-11-25.md` §8.2/§15.4、`G1-EXECUTION-PLAN.md` C5（“写租约外置；session router/tie-break；双实例不双写”）。
> 关联：`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`（C5/C7 边界的主源，只读）、`ADR-G0-03-collaboration-model.md`（D-C 第 13 条租约/fencing 前置）、`ADR-G0-09-session-process-model.md`（D-A/D-D 单实例与 docId 租约）、`ADR-G0-17-data-platform-object-storage-queue.md`（Postgres HA/迁移门）、`ADR-G0-14-dr-rpo-rto.md`（DR 等级/恢复顺序）、`ADR-G0-18-observability-release-rollback.md`（观测/发布/回滚）、`EXCEPTIONS.md` X-06/X-26、`CONTRACT-CHANGE-BOARD.md`、`INTERFACE-FREEZE-MATRIX.md`。
> 影响面：私有 `luban-backend/modeling-server`（未来实现）、独立 lease Postgres 数据库/schema/迁移、MS 配置与启动守卫、briefcase sidecar manifest、审计/指标、部署拓扑与 DR；公共 `shared`/web/viewer/editor/itwinjs-core/imodel-native/Hub/WA 均不改。
> 本 ADR 不含私有源码、密钥、连接串、宿主绝对路径或 native 构建证据；未来实现证据留私有仓，公开侧只留脱敏结论。

> **本 ADR 只把 C5 的实施前决策落成可评审稿。它不是 owner/ARB 批准，不授权任何代码、迁移、配置或测试开工；P0-04 gate 仍 open。**
>
> - 当前唯一 C5 相关代码仍是 fail-closed 启动守卫：`EXTERNAL_LEASE_MODE=off`（默认）、`MS_INSTANCE_COUNT=1`（默认）；`shadow`/`enforce` 在当前构建启动即拒绝。外部 lease 客户端、lease 表/迁移、epoch 持久化、写/推送屏障、双实例故障注入**均未实现**。
> - **LS-01..07 全部 BLOCKED/未运行**；本 ADR 不含任何双实例、真栈、故障注入或性能证据。
> - 不宣称多实例安全、HA、多写者、生产 SLA、B7/WORM 或 C5 完成；不勾 G1 Gate（仍 0/15），不改变 G0 NO-GO。
> - C7 会话重连**不是** C5；C7 不提供跨实例单写者、lease、epoch 或 fencing，也不解除 C5 BLOCKED（AIRR §1.5）。

---

## 1. 背景与约束

### 1.1 当前事实

1. 当前写互斥依赖**单进程 30s 内存 `WriteLease`**（X-06）。一旦运行两个可写 MS 实例，两个进程会各自认为自己持有同一文档的写租约，导致双写、changeset 分叉和 briefcase 互相覆盖；这些数据损坏不可逆。X-06 仍 open；本 ADR 是其退出路径的输入，但**不关闭 X-06**。
2. G1 C5 的验收是“双实例不双写”（`G1-EXECUTION-PLAN.md` C5）。设计已选择 Postgres 条件写、单调 epoch、TTL/续约、validate-before-write/push 与“更高 epoch 需新副本”（`SESSION-ISOLATION-DESIGN.md` §6.6；AIRR §1.2/§5）。本 ADR 只裁决实现前仍未定的工程决策，不改变这些语义。
3. 当前唯一已落地代码是部署守卫（`deploymentGuard`）：`EXTERNAL_LEASE_MODE!=off` 或 `MS_INSTANCE_COUNT>1` 时在 `IModelHost.startup` 前拒绝可写启动；无调用方 `writable:false` 旁路；检测是部署层显式配置，不是自动发现（设计 §6.6.7；P1-STATUS §8.2）。这**不是**外部 lease 功能证据。
4. C5 与 C7 边界：C7 只在同一 MS 实例内、grace 内重接同一逻辑 session/file；reconnect token 不是 lease/fencing token；C7 的 canary 不构成 C5 证据（AIRR §1.5；C7 主源 `AIRR-2026-11-26-C7-SESSION-RECONNECT.md`）。

### 1.2 约束

- **P0-04**：ADR 未获 owner/ARB 批准前不得写代码、迁移、配置或测试。
- **P0-05/P0-06/P0-10**：不新增第二套编辑/撤销状态机或模型事实源；写路径仍走标准事务/事件；不可逆操作需 HITL。
- **P0-07**：`@luban-cad/shared` 是唯一跨仓契约；C5 不新增公共 RPC/DTO/字段，不改变 `interfaceVersion` 1.85.0 与 `LUBAN_IPC_INTERFACE_VERSION` 1.1.0；lease 表不进 Hub 业务 schema，不新增 Hub 端点。
- **单一租约服务**：外部租约只有 Postgres 表 + MS 内部 client 一套；不新建第二套 lease 服务，不以 Redis 为默认（AIRR §3；设计 §6.6.1）。
- **ACL 不替代**：lease 不是 ACL；B3.1d 写强制仍默认 `off`，C5 不改变该默认，也不宣称 per-doc ACL 已强制；ACL/会话撤销独立生效（AIRR §5.9）。
- **单区域**：C5 的 Postgres 是单区域权威；不做 geo-consensus、跨区域自动切换或网络分区下的 lease 选主（AIRR §1.4）。
- **不宣称**：不把本 ADR、守卫单测、C7 canary、影子日志或单实例 `enforce` 当作 C5 完成；不宣称 B7/合规审计、HA/SLA、多写者。
- **公私边界**：公共文档不出现私有源码、密钥/token、连接串、宿主绝对路径、客户数据或私有 canary 归档路径。

### 1.3 范围

本 ADR 覆盖 AIRR §5.11 的八类实施前决策：lease DB 拓扑/表/迁移/DR、时间语义、acquire/renew/validate/release 与 epoch、off/shadow/enforce 与混合版本、briefcase/session/manifest epoch 绑定、写/推送屏障与故障注入、超时/连接池/长操作/事务边界、审计/指标/LS-01..07/回滚/发布序列。

**明确不在本 ADR**：DAG/多写者/OT/CRDT、跨区域 lease、跨实例 session router/tie-break/reattach、process-per-document actor、Redis 后端、租户隔离/RLS、per-doc ACL 的替代、B7 WORM 扩展、C7 会话恢复语义、C5 实现或发布。

---

## 2. 决策摘要

| 决策 | 主题 | 推荐决策 |
|---|---|---|
| D-A | lease DB 拓扑、schema 所有权、故障域 | 生产用**独立 HA Postgres 实例/集群 + 独立数据库 + 最小权限角色**；与 Hub 同集群但独立库/角色仅作有书面接受的降级选项；禁止与 Hub 共库/共 schema；**LS-01..07 夹具必须使用独立 lease Postgres 实例**（AIRR §4/§7.2） |
| D-B | 表/约束/迁移/DR/epoch 回退 | 单表 `doc_write_leases`（`doc_id` 主键、`epoch bigint check>0`、无 `briefcase_id`/`tenant_id`）；私有 MS 拥有 additive 迁移与预检；行永久保留；恢复后先停写、清点/隔离本地 briefcase，再以 `enforce` 单实例恢复 |
| D-C | 时间语义/时钟/测试注入 | 生产统一用 DB 事务时间 `now()`；不用 `clock_timestamp()`、不用应用时钟；租赁事务短、`statement_timeout`/`lock_timeout` 严格小于 TTL；测试用 fixture `expires_at`/`pg_sleep`/DB 进程级时钟偏移，不用 `SET LOCAL` 伪造 `now()` |
| D-D | acquire/renew/validate/release 与 epoch | 同一事务内“同 holder 续期→过期/空位夺取”；只有 acquire 递增 epoch；release 只 `expires_at=now()`/`released_at=now()` 保留行/epoch；`released_at` 墓碑/代际 + 串行化覆盖 acquire(a)/renew/begin/end，防止在途延长复活；renew/validate 0 行即 `Fenced`；begin/end 需 fresh validate、`expires_at>now()`、预算上限；基础 renew 用 `GREATEST` 不缩短预算；未知结果先读确认，不盲重试 |
| D-E | off/shadow/enforce、启动守卫、混合版本 | 默认 `off`；`off`/`shadow` 强制单可写实例；`enforce` 才可用外部权威并允许多实例；所有模式拒绝 `MS_INSTANCE_COUNT<1`；`MS_INSTANCE_COUNT` 是部署声明；`instance_id` 仅审计；旧 MS 与新 MS 不得在 enforce 期共存 |
| D-F | briefcase/session/manifest epoch 绑定 | epoch 来自服务端，写入 `SessionRecord.lease`、`BriefcaseRecord.leaseEpoch` 与 sidecar manifest（十进制字符串）；顺序为 acquire→manifest `provisioning` epoch→下载/打开→首次写；本地低 epoch 文件不复用、高 epoch/行缺失隔离、缺失按未知；dirty 文件不自动 push/删除；C5+C7 dirty reattach 是未决边界 |
| D-G | 写/推送屏障、故障语义、超时/池、无 2PC | 所有写入口（含 PartStudio/briefcase/Assembly/legacy acquireWriteLease）先本地镜像后 validate（缓存 ≤2s）；可写 pull 走屏障，只读 pull/read 不取 lease；push 在创建 changeset 前 validate；lease DB 不可达 503，不降级；长操作 `beginOperation` 续期且不被基础 renew 缩短；lease DB 与 briefcase 事务不做 2PC |
| D-H | 审计/指标、LS 验收、回滚/发布、非目标 | v1 审计用结构化日志（含 begin/endOperation；B7 v1 不覆盖 lease；实施前登记例外或走 B7 扩展）；指标覆盖冲突/fenced/DB 错误；LS-01..07 7/7 前不发布；回滚 `enforce→off` + 单实例，保留表/epoch；旧 MS 表存在/回滚后兼容测试 |

---

## 3. 决策

### D-A lease DB 拓扑、schema 所有权与故障域

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | 与 Hub 同一个数据库/schema，lease 表混在 Hub 业务表旁 | **禁止**：Hub 成为隐含租约权威；权限、迁移、锁争用、备份/恢复与业务 schema 耦合；违反 AIRR §2/§4 的“Hub 不是租约权威、lease 表不进 Hub 业务 schema” |
| B | 与 Hub 同一个 HA Postgres 集群，但独立数据库 + 独立角色 | **条件允许（降级）**：成本低、角色/迁移隔离，但故障域与 Hub 共享；必须由 Data/SRE owner 书面接受，且不得宣称 LS-04 的故障分离在生产成立；不作为默认 |
| C | 独立 HA Postgres 实例/集群 + 独立数据库 + 独立最小权限角色 | **推荐（生产）**：lease 可用性、迁移、连接池、故障与 Hub 解耦；**LS 夹具必须使用独立实例**（AIRR §4） |
| D | Redis（`SET NX PX` + Lua） | **v1 不采用**：需独立持久化/HA/时钟语义 ADR；只有在 Postgres 条件写经实测证明吞吐不足、且另立 ADR 后才考虑（设计 §6.6.1；AIRR §1.4） |

**决策**

1. **生产推荐选项 C**：lease DB 是独立 HA Postgres 实例/集群上的独立数据库（例如 `luban_lease`），与 Hub 的数据库、角色、连接池、迁移流水线、备份/PITR 计划分开。lease DB 只承载 `doc_write_leases`（及最小 schema 版本记录），不承载 iModel、changeset、checkpoint、briefcase、ACL 或审计业务表。
2. **LS-01..07 夹具必须使用独立的 lease Postgres 实例**（只放 lease 表；不与 Hub 共用实例/数据库/schema/角色；AIRR §4/§7.2；设计 §6.6.8）：只有停止/拒绝 lease DB、同时保持 Hub/Azurite 健康，才能证明 LS-03/LS-04 的故障归因。这里不采用设计 §6.6.8 的“实例/数据库”二选一宽松表述；**独立实例是 LS 的硬要求**（AIRR §4/§7.2）。
3. **若生产暂时采用选项 B**：必须是独立数据库 + 独立角色，而不是 Hub 数据库内的一个 schema；必须记录共享故障域的接受人/日期/退出计划；不得以 B 的测试结果宣称“lease 故障与 Hub 故障分离”。
4. **所有权**：私有 MS owner 拥有 lease 表、lease client、迁移与 schema 预检；Data owner 拥有 HA/PITR/备份/恢复演练；SRE owner 拥有连接池/告警/容量；Hub owner 不维护 lease 表，也不得把 lease 状态写入 Hub 业务表作为授权。
5. **最小权限**：应用角色只有 `SELECT/INSERT/UPDATE` 与 `EXECUTE`（如引入测试时间封装的内部函数）所需权限，**无 `DELETE`、无 DDL**；迁移角色独立、短期使用；诊断只读角色可选。凭据走现有密钥/环境注入，不写日志、不入公共仓。
6. **故障域**：lease DB 故障时写/acquire/push fail-closed（503 `LeaseUnavailable`），只读继续；Hub 故障时按数据面既有语义失败，不得误报为 lease 故障。日志/指标必须区分 `lease_db` 与 `hub` 错误来源。
7. **HA/PITR/DR**：lease DB 与 Hub 一样按 `ADR-G0-17` D-B 的最低能力（HA、WAL 归档/PITR、自动基础备份、恢复验证）纳入生产 DR；本 ADR 不声称 RPO/RTO 达标，具体目标由 `ADR-G0-14` 与 Data/SRE 在生产评审中确定并演练。

**失败判据**

- lease 表与 Hub 业务表共库/共 schema，或 Hub 代码/迁移创建/删除 lease 表。
- MS 应用角色拥有 `DELETE`/DDL，或 lease DB 与 Hub 共用高权限角色。
- LS 夹具与 Hub 共用 lease DB 实例，导致无法只注入 lease 故障。
- 用同一集群的选项 B 宣称“故障域隔离/HA 已验证”。
- 把 lease DB 故障误报为 Hub 故障，或把 Hub 故障误报为 lease 故障。

**回滚**

- 拓扑变更（C↔B、换实例）必须先在 `enforce` 下 drain 所有写会话，停止写，再迁移/切换 lease DB；不得双写两个 lease DB。
- 回滚不删除 lease 表/行；不把 Hub 数据库作为临时 lease 后端；不得已以“lease DB 不可用”为由自动切到本地内存租约。
- 若生产只能提供选项 B，必须保留后续升级到 C 的迁移跑道（独立数据库/角色不变，只换实例）。

---

### D-B 表、约束、迁移所有权、保留与 DR 恢复

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | 独立 lease DB、单表、additive 迁移；不加 `briefcase_id`/`tenant_id`；行永久保留 | **推荐（v1）**：最小授权面、epoch 高水位不丢、与现有设计/AIRR 表形状一致 |
| B | 在 lease 表加 `briefcase_id`/`tenant_id`/通用软删除或版本列（**D-D 的 `released_at` 释放墓碑除外**） | **v1 不加**：briefcase 绑定放 session/manifest/审计；租户在 B10 前不做授权（X-22）；软删除会破坏高水位 |
| C | 复用 Hub 业务表/迁移表，或按 TTL 清理/删除行 | **禁止**：Hub 不是租约权威；删除/清理会让 epoch 从头发号，破坏 fencing |
| D | 用破坏性重建（DROP/清空）代替 additive 迁移 | **仅 HITL + ARB**：会丢失 epoch 高水位；必须隔离全部在途 briefcase |

**表（设计名；不是迁移代码）**

```text
doc_write_leases (
  doc_id        text        primary key,          -- 服务端稳定文档 id；G1 head = iModelId
  epoch         bigint      not null check (epoch > 0),
  session_id    text        not null,
  user_id       text        not null,
  instance_id   text        not null,
  expires_at    timestamptz not null,
  updated_at    timestamptz not null,
  released_at   timestamptz,                      -- NULL=自上次 grant 后未 release；release 置 now() 墓碑
  check (char_length(doc_id) between 1 and 200),
  check (char_length(session_id) between 1 and 200),
  check (char_length(user_id) between 1 and 200),
  check (char_length(instance_id) between 1 and 200)
)

lease_schema_migrations (
  version       integer     primary key check (version > 0),  -- 迁移/预检读取 MAX(version)
  applied_at    timestamptz not null
)
```

- `released_at` 是 release 墓碑/代际标记，不替代 epoch：release 设置它，acquire 的 (b) 新 grant 清空它；所有“延长租约”的路径（acquire (a)/renew/beginOperation/endOperation）必须要求 `released_at IS NULL`（或匹配等价的 release_seq），由数据库阻止在途延长复活已释放的 epoch。若实现选择 `release_seq` 而不是 `released_at`，必须提供等价的 DB 条件与并发测试。
- `lease_schema_migrations` 是 lease DB 的 schema 版本元数据（不是 Hub 迁移表）；`enforce`/`shadow` 预检读取 `MAX(version)` 并要求等于构建期望值；缺失、空表、版本非连续/重复、`MAX(version)` 与构建期望不符，或旧 MS 无法识别的版本，均拒绝可写启动。迁移版本表本身也须 additive/向后可读。

**决策**

1. **一行/文档**：`doc_id` 主键即唯一约束，也是数据库层面的单写者；不新增额外唯一索引。`doc_id` 由服务端从已打开/已解析的 iModel 派生（G1 为 `iModelId`），不接受客户端任意 id，也不使用 per-session 文件 key（设计 §4.6/§6.6.1）。
2. **不扩 `briefcase_id`**：v1 不在 lease 表加 `briefcase_id`。理由是 lease 的授权身份是 `session_id`；`SessionRecord`/`BriefcaseRecord`/sidecar manifest 记录 session→briefcase 绑定，lease 审计事件携带 `briefcaseId`。这满足 `ADR-G0-03` §2 D-C 第 13 条的“租约带 user/session/briefcase”语义，同时避免 nullable 字段在重入/换 briefcase 时被误读为授权。若 ARB 明确要求表级绑定，须另立 additive 迁移（nullable、审计用途、不参与条件写），不得在本 ADR 下直接扩表。
3. **不引入 `tenant_id`/RLS**：B10 未完成前不以 `tenantId` 做租约/授权判断（X-22；AIRR §5.9）。租约表只以 `doc_id` + `session_id` 为键。
4. **epoch 类型/比较**：`bigint`，只有 acquire 递增；MS 内部用 `BigInt`/十进制字符串比较，不先转 JS `number`；不向浏览器/客户端下发可提交的 epoch。`CHECK (epoch > 0)` 防止 0/负值。
5. **无二级索引/无 TTL 清理**：`doc_id` 主键点查足够；`expires_at` 索引仅在运维观测确有需要时另行添加，且不得用于 TTL 删除。行是 epoch 高水位，**不得按 TTL 删除、重置或复用**；release 只改 `expires_at`/`released_at`。未来若需清理，必须另立高水位/tombstone ADR。**隐私/数据删除（DSR）不得删除 lease 行或把 epoch 归零**：可将 `user_id/session_id/instance_id` 替换为不可识别占位（如 `erased`），但必须保留 `doc_id/epoch/expires_at/released_at` 的高水位/墓碑；擦除应在租约已 release/过期后执行，不得通过擦除身份字段让其他人续租/继承；脱敏动作需 Data/Privacy owner 批准并审计，不得让下一次 acquire 从头发号。
6. **迁移所有权**：私有 MS 仓拥有版本化 additive 迁移（plain SQL 或现有 Postgres 驱动；不新增第二套迁移服务，不复用 Hub 的 TypeORM 实体/迁移表）。迁移由部署步骤以独立迁移角色执行，**不在 MS 启动时自动迁移**；MS 启动只做 schema 预检。
7. **预检**：`enforce` 启动必须验证连接、`doc_write_leases` 表存在、列/类型/主键/check 约束（含 `released_at`）、`lease_schema_migrations.MAX(version)` 与构建期望值一致、以及最小权限；任一项不符即拒绝可写启动（`startup refused`）。`off` 不连接 lease DB；`shadow` 只读预检。
8. **迁移回滚**：首选**保留表 + 回退代码**；旧 MS 忽略表。破坏性回滚（`DROP TABLE`/重建/清空）会丢失 epoch 高水位，必须 HITL + ARB 批准，并隔离全部在途 briefcase；不得自动从 0/1 重新发号或自动删表。additive 迁移无 iModel schema/params 迁移与旧 fixture 需求。
9. **DR 恢复（强制流程）**：
   1. 停止所有可写 MS（不启动/停写），记录事故窗口；不得在有任何可写实例存活时恢复 lease DB。
   2. 按 lease DB 自己的备份/PITR 目标恢复；记录恢复点；不得用 Hub 的恢复点代替 lease DB 的恢复点。
   3. 恢复后**不自动恢复写入**。先做 schema 预检与本地 manifest 清点：任何 manifest `leaseEpoch` 高于恢复行 epoch、或恢复行缺失但文件仍有 epoch 的，全部隔离/只读保留；不得把旧文件“降级”给新 lease。**schema 版本分支**：若 `MAX(version)` 与当前 MS 期望不符（恢复点早于/晚于当前迁移），停止，不做自动迁移/降级写；由 owner 决定先跑迁移/升级还是改恢复点，旧 schema 不得被 `enforce` 使用。
   4. 以 `EXTERNAL_LEASE_MODE=enforce` + `MS_INSTANCE_COUNT=1` 启动第一个可写实例（`off` 不检查外部 epoch，不能作为恢复后的首个写形态）；由 Data/SRE/平台 owner 记录恢复决定、epoch 差异、隔离清单与审计事件。
   5. 只有清点/隔离完成、单实例验证通过后，才允许重新开放写/增加实例；lease DB 缺失/不可读/被回滚到空按同一流程处理，不得从空表自动重发。若恢复点为空表/缺少全部行，这是**全局 epoch 回退**：不得让 acquire 从 1 自动开始；必须按本地 manifest/审计高水位人工预置/恢复受影响 row，或在更好的恢复点重试，并记录恢复决定后才启动 `enforce`。
10. **epoch 回退 fail-closed**：启动/首次 validate 检测到行 epoch 低于本地 `SessionRecord.lease.epoch`/manifest，或行缺失但本地有高 epoch 文件，记 `EpochRegression`，拒绝写、隔离在途 briefcase、人工处置；不得自动 bump 本地 epoch、不得自动删除文件、不得从 0 重新发号。

**失败判据**

- 表有多行/文档、无 `epoch>0` 约束、`doc_id` 来自客户端或 per-session 文件 key。
- lease 表被 TTL 清理/`DELETE`/release 删除行，导致 epoch 重置。
- 迁移在 MS 启动时自动执行，或使用 Hub 迁移角色/迁移表。
- `lease_schema_migrations` 缺失/版本不符仍启动或写，或从 Hub 迁移表推断 lease schema 版本。
- 恢复 lease DB 后直接开写、未停写、未清点本地高 epoch 文件，或未处理 schema 版本不符分支。
- 破坏性 DROP 未经 HITL/ARB，或恢复后从 0 重新发号。

**回滚**

- 迁移回滚保留表；`enforce→off` 时表与行原样保留，不删除、不重置。
- 破坏性回滚只在 HITL + ARB 下执行，先导出/隔离全部在途 briefcase；执行后不得宣称可恢复旧 epoch。
- 恢复流程失败时保持写停止，不回退到“空表 + 本地租约”继续服务。

---

### D-C 时间语义、时钟安全与测试注入

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | DB 事务时间 `now()`（`transaction_timestamp()`）用于所有 lease 比较与 `expires_at` 写入 | **推荐（v1）**：同一事务内时间一致、可预测；与设计 §6.6.2/AIRR §5.3 的 SQL 形状一致，不需要修改 lease SQL 语义（测试注入口径仍按第 6 条更正） |
| B | DB 语句时间 `clock_timestamp()` | **v1 不采用**：能减少 release→acquire 并发交接的假冲突，但同一事务内时间会变化；若选定必须同批修改 `SESSION-ISOLATION-DESIGN.md` §6.6、AIRR §5.3/§7.3 与 LS-01/LS-06 断言，不得静默偏离（AIRR §5.3 已明确） |
| C | MS/客户端本地时钟判断有效性 | **禁止**：客户端时钟不可信；MS 本地时钟只用于安排续约，不判断“是否仍有效” |

**决策**

1. **唯一权威是 DB 时钟**。acquire/renew/validate/release/beginOperation/endOperation 的时间比较与 `expires_at` 写入都用同一个数据库的 `now()`；MS 只使用返回的 `expires_at` 安排后台续约，不用本机时间判断租约有效性。客户端时间不参与。
2. **短事务是 `now()` 语义的一部分**：lease 事务内不得做 native 下载/重建/网络大操作；`statement_timeout` 与 `lock_timeout` 必须显著小于 TTL（初始建议 `statement_timeout=2s`、`lock_timeout=1s`，以实现/L2 测量为准），避免长事务把 `now()+TTL` 实际缩短或在行锁上等待过久。
3. **TTL/边际**：基础 TTL 30s；后台续约每 10s（TTL/3）；validate 要求 `expires_at > now() + 2s`；validate 结果缓存 ≤2s；`beginOperation` 延长到 `budget + 10s`（默认 budget 60s、上限 120s），结束后恢复基础 TTL。以上为设计值，未实测；不得当作 SLA/容量承诺（AIRR §5.6/§6）。
4. **释放→获取交接**：release 在同一 DB 时钟下写 `expires_at=now()` 并设置 `released_at=now()` 墓碑。acquire 的 (b) 条件包含 `released_at IS NOT NULL`，因此 **release 后即使并发旧事务使用较早的 `now()`，也能立即夺取**（不依赖 `now()` 排序）；release 后新开始的事务同样立即成功且 epoch+1。**自然 TTL 到期（没有 release 墓碑）**时，在到期前已开始、到期后才执行的并发 acquire 可能用较早的 `now()` 判定“尚未过期”而返回 409 `DocumentLocked`，实现必须允许一次有界重试（短抖动，不等待 30s TTL），并记录 `handoff_retry`。这是 `now()` 语义的已知代价，不是双写风险；LS-01 的断言应写“release 后墓碑使新 acquire 立即成功；自然过期并发旧事务可有界重试后成功”，而不是保证零 409。
5. **时钟漂移/HA 切换**：DB 时钟倒退会让现有租约在墙钟上显得更久（可能延迟释放/接管，降低可用性）；DB 时钟前进会让租约提前过期（持有者被 fence，安全但可能中断）。两种方向都**不应产生双写**，因为唯一获取条件是 `expires_at <= now()` 或 `released_at IS NOT NULL`，唯一续期条件是匹配 `session_id+epoch`、`released_at IS NULL` 且 `expires_at > now()`，两者使用同一 DB 时钟。仍必须监控 DB 时钟偏移、PITR/故障切换后的偏移，并在漂移超过安全边际时告警/暂停写，而不是依赖墙钟。
6. **测试注入（不伪造时钟）**：
   - **生产代码不提供时钟注入开关/配置**；MS 不接受客户端时间，也不把本地时间写进 lease SQL。
   - **L1 单测**：对 MS 侧的本地时钟接口注入偏移，断言本地时钟不影响 acquire/validate/renew 的决定与 `expiresAt` 解析。
   - **L2 集成**：用 fixture 直接设置 `expires_at = now() - interval '1 second'`/`+ interval '...'` 与 `pg_sleep` 测 TTL/边界；不要用 `SET LOCAL` 假装移动 `now()`——`SET LOCAL timezone` 只影响显示，**不会改变 `now()`/`clock_timestamp()` 的绝对时间**。若需要 DB 时钟偏移，必须在隔离测试环境的 Postgres 进程/容器级注入（如测试专用时钟偏移工具），并记录方法；做不到时 LS-06 的“DB 时钟偏移”子断言保持 **BLOCKED**，不得用 `SET LOCAL` 伪造通过。
   - AIRR §7.2/设计 §6.6.8 中“事务内 `SET LOCAL` 模拟时钟偏移”的措辞必须在 LS-06 执行前更正；本 ADR 不改那两份文件，只在此裁决测试口径。
7. **后台续约独立性**：续约定时器/通道不得排在 IPC 每连接队列或长 native 操作之后；事件循环饥饿/GC 停顿导致的续约失败是**可接受的安全失败**（fenced），但必须由 LS-06/长操作测试测量，不得用客户端 10s renew 代替服务端续约。

**失败判据**

- 用应用/客户端时钟判断租约有效，或把本地时间写入 `expires_at`。
- lease 事务内做 native/下载/大重建，或事务时长可超过 TTL。
- 使用 `clock_timestamp()` 但未同批修改设计/AIRR/LS 断言。
- 用 `SET LOCAL` 或 mock 数据库时间冒充 LS-06 的时钟偏移证据。
- 依赖客户端 renew 作为生产续约机制。

**回滚**

- 回滚到 `now()` 语义不需要数据迁移；`expires_at` 是绝对时间，已有行继续有效。
- 若未来实测证明并发交接假冲突不可接受，另立 ADR 评估 `clock_timestamp()`/`statement_timestamp()`，并在同一变更中更新设计/AIRR/LS；不得在实现中悄悄切换。

---

### D-D acquire / renew / validate / release 与 epoch 单调性

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | 同一事务两条条件写：先同 holder 续期，再插入/过期夺取 | **推荐（v1）**：与设计 §6.6.2/AIRR §5.3 一致；单行锁串行化，败者快速 409 |
| B | `SELECT ... FOR UPDATE` + 条件 insert/update | **等价允许**：语义必须与 A 相同；短事务、行锁内不做 native/网络 |
| C | 应用层读-改-写/本地锁 | **禁止**：跨实例无法原子化，会产生双赢家 |
| D | 每次同 holder 重入都递增 epoch | **拒绝**：有效租约内重入不应制造新 grant/新副本；只有过期/夺取才 +1 |
| E | release 墓碑/代际（`released_at` 或 `release_seq`）阻断旧代际的延长；配合 MS 串行化 | **推荐与 A 组合（补强）**：DB 强制，避免仅靠应用排序；必须在 acquire (a)/renew/beginOperation/endOperation 全部条件中检查 |

**接口语义（MS 内部；不新增公共 RPC）**

```text
DocLeaseService {
  acquire(docId, contender, ttlMs): LeaseGrant | LeaseConflict | LeaseUnavailable | EpochRegression
  renew(docId, sessionId, epoch, ttlMs): LeaseGrant | LeaseFenced | LeaseUnavailable
  validate(docId, sessionId, epoch): LeaseValid | LeaseFenced | LeaseUnavailable
  release(docId, sessionId, epoch): LeaseReleased | LeaseUnavailable   // 0-row no-op 视为 released
  current(docId): LeaseRow | undefined | LeaseUnavailable
  beginOperation(docId, sessionId, epoch, budgetMs): LeaseGrant | LeaseFenced | LeaseUnavailable | LeaseBudgetExceeded
  endOperation(docId, sessionId, epoch): LeaseGrant | LeaseFenced | LeaseUnavailable
}
```

**决策**

1. **acquire 在同一事务内两步**（设计 §6.6.2；AIRR §5.3）：
   - (a) 同 holder、`released_at IS NULL` 且 `expires_at > now()`：只续期（`expires_at = GREATEST(expires_at, now()+ttl)`，同样不得缩短长操作预算），**epoch 不变**；返回当前 epoch。
   - (b) 无行、`released_at IS NOT NULL` 或 `expires_at <= now()`：插入或条件更新，**epoch+1**，清空 `released_at`；写入新的 `session_id/user_id/instance_id/expires_at`。
   - (a) 与 (b) 都 0 行 ⇒ `LeaseConflict`（409 `DocumentLocked`），读取 holder 只用于显示，**不返回可提交 epoch**。
   - 两步必须在同一 READ COMMITTED 事务中完成，靠 `doc_id` 主键行锁串行化；不得在两步之间做网络/native 操作。参考 SQL 见 AIRR §5.3；实现可选择等价的条件 UPDATE/INSERT，但语义必须一致。
2. **同 holder 重入**：租约仍有效且 `released_at IS NULL` ⇒ 同一 epoch，允许复用同一 session/briefcase 文件；租约已过期或已 release ⇒ 走 (b) epoch+1，按“新 grant”处理，本地文件必须经过 D-F 的 epoch 检查（默认不复用，见 D-F 的 C7 边界）。acquire/renew 的 `session_id`/`user_id` 必须来自服务端会话注册表；若当前 session 的已验证主体与行 `user_id`/session 绑定不一致，拒绝并重建 session，不得靠续租继承旧 holder（AIRR §5.3）。
3. **过期夺取**：不同 holder 在租约过期后 acquire ⇒ epoch+1；旧 holder 的 renew/validate/写入必须 `Fenced`，不得因为“它曾经持有”而续期。
4. **release**：匹配 `doc_id + session_id + epoch` 时 `expires_at=now()`、`updated_at=now()`、`released_at=now()`，**保留行与 epoch**；不匹配（旧 epoch/错 session）为静默 no-op。release 后旧 holder 新开始的 renew 0 行；release 的墓碑使新 holder 的下一次 acquire 立即成功且 epoch+1（不依赖 `now()` 排序；自然过期场景的并发旧事务按 D-C 有界重试）。release 不得删除行/重置 epoch；不得用“删除行”代替 release。**release 与所有“延长租约”的路径必须串行且由 DB 条件兜底**：acquire (a)、renew、beginOperation、endOperation 都必须要求 `released_at IS NULL`（或匹配 release_seq），release 前停止续约定时器并等待在途延长结束。否则，一个在 release 之前开始、之后才执行的 acquire (a)/renew/begin/end 可能用较早的 `now()` 看到 `expires_at=now()`，从而复活已释放的 epoch（acquire (a) 甚至不递增 epoch 就延长）。不得仅凭 `now()` 排序宣称 release 后旧路径必 0 行；必须同时有 DB 墓碑/代际条件和 MS 串行化（或等价证明）。
5. **renew**：匹配 `doc_id + session_id + epoch`、`released_at IS NULL` 且 `expires_at > now()`，设置 `expires_at = GREATEST(expires_at, now()+ttl)`；0 行 ⇒ `LeaseFenced`；立即停止写、abandon 在途事务、不重试旧 epoch。`GREATEST` 防止后台基础续约把 `beginOperation` 已延长的长操作预算缩短；长操作期间也可暂停基础续约，但无论哪种实现都不得降低 `expires_at`。若 release 已提交，renew 必须 0 行；与 release 并发的在途 renew 由第 4 条的墓碑/串行化保证不复活。
6. **validate**：读取 `epoch/session_id/expires_at/released_at`，要求 epoch 与 session 匹配、`released_at IS NULL` 且 `expires_at > now() + 2s`；返回 `expiresAt` 供续约调度；DB 时钟是唯一权威。validate 结果可缓存 ≤2s，超窗回源；validate 不是 ACL，不替代会话所有权/per-doc ACL。
7. **beginOperation/endOperation（长操作；与 release 同一 session 串行，不嵌套）**：
   - **begin**：只允许当前 `doc_id+session_id+epoch` 且 `released_at IS NULL` 的持有者；**必须先做一次不缓存的 validate 并成功**，再执行条件更新；条件更新同时要求 `expires_at > now()`。预算默认 60s、上限 120s；超过上限返回 `LeaseBudgetExceeded`，不延长。成功时 `expires_at = GREATEST(expires_at, now() + budget + 10s)`；返回 `LeaseGrant`。0 行/epoch 或 session 不匹配/已 release/已过期 ⇒ `LeaseFenced`；DB 不可达/超时/池耗尽 ⇒ `LeaseUnavailable`（不得开始长操作；若已开始，写 fail-closed）。
   - **end**：同样要求当前 epoch/session、`released_at IS NULL` 且 `expires_at > now()`；成功时恢复基础 TTL（`expires_at = now()+ttl`），返回 `LeaseGrant`；0 行 ⇒ `LeaseFenced`；DB 故障 ⇒ `LeaseUnavailable`。**end 不得作用于已被新 holder 夺取的租约**（epoch/session 不匹配即 0 行/no-op），不得缩短新 holder 的预算。
   - **提交前**：长操作 commit 前必须再 validate 一次；失败/到期 ⇒ `LeaseFenced`，abandon 在途事务，不提交半成品。
   - **审计**：begin/end 均记录 `eventType`、docId、epoch、session、budgetMs、结果（ok/fenced/unavailable/budget-exceeded）、`expiresAt`、原因；长操作期间续约失败/预算到期单独记事件。
8. **epoch 单调性**：只有 acquire 的 (b) 递增；release/renew/validate/begin/end 不改变 epoch；MS 重启、数据库重启、连接重建都不重置（行持久化）；DB 恢复导致回退按 D-B fail-closed。epoch 是 fencing token，不是模型版本；只经服务端内部传递，**不向浏览器下发作为授权/可提交凭证**。changeset appData/描述中的 epoch 仅是审计标记，Hub 和客户端都不得据此授权；服务端不接受客户端提交/猜中的 epoch。
9. **未知结果**：
   - acquire 超时/连接中断：**不盲重试写**；先用 `current(docId)` 读取确认是否已有本 session 的有效行/epoch/`released_at`。确认成功才打开 briefcase；无法确认 ⇒ `LeaseUnavailable`/fail-closed。
   - renew/validate 超时：返回 `LeaseUnavailable`，写入口 fail-closed；后台可继续尝试，但在恢复前不得提交写。
   - begin 超时：`LeaseUnavailable`，不得开始长操作；end 超时：`LeaseUnavailable`，保持写 fail-closed，不假定已释放/已恢复 TTL。
   - release 超时：可安全重试（匹配 epoch 时幂等；若已被新 holder 夺取则 0 行 no-op）；重试失败只记录，TTL 仍会回收。
10. **错误分类**：`DocumentLocked`（他人有效持有）、`Fenced`（epoch/session 不匹配、已 release、过期或 renew/begin/end 0 行）、`LeaseUnavailable`（DB 不可达/超时/池耗尽）、`LeaseBudgetExceeded`（预算超过上限/非法）、`EpochRegression`（恢复/回退）、`InvalidLeaseRequest`（服务端内部参数错误）。不得把 DB 故障伪装成 `Fenced` 或 `DocumentLocked`。

**失败判据**

- renew/validate/release/begin/end 递增 epoch，或 release 删除行/清空 epoch。
- 旧 epoch 仍可 renew/写/推送；或客户端可提交/猜中 epoch。
- release 与 acquire (a)/renew/beginOperation/endOperation 的并发未由墓碑/代际/串行化阻断，导致在途延长复活已释放的 epoch。
- acquire 两步不在同一事务、在事务内做 native/网络操作，或冲突败者拿到可提交 epoch。
- beginOperation 未做“立即前”不缓存 validate、未要求 `expires_at > now()`/`released_at IS NULL`/预算上限，或 begin 后至 end 前的 acquire (a)/基础 renew 把长操作预算缩短。
- 未知结果盲重试/降级本地租约，或把 DB 故障误分类。
- `epoch` 用 JS `number` 截断/丢失精度。

**回滚**

- `enforce→off` 后本地租约恢复；lease 表/行保留，不重置 epoch。
- 若发现协议缺陷，先停写/降级 `off` + 单实例，再按 D-B 的破坏性回滚规则处置；不得在线“修补”epoch。

---

### D-E off / shadow / enforce、启动守卫、instance_id 与混合版本

**模式**

| 模式 | 权威 | 可写实例 | lease DB | 写准入 | lease DB 不可达 |
|---|---|---|---|---|---|
| `off`（默认） | 本地内存 `WriteLease` | 必须 `MS_INSTANCE_COUNT=1` | 不连接 | 本地租约 | 不适用 |
| `shadow` | 本地内存租约（观察外部） | 必须 `MS_INSTANCE_COUNT=1` | 只读；启动预检 | 不改变（仍本地） | 记录 observation gap，写继续（单实例） |
| `enforce` | 外部 lease | 允许 `>=1`（0/非法拒绝；由 lease 表保证正确性） | 读写；启动预检 | 本地镜像 + 外部 validate | 写/acquire/push 503；只读继续；不降级 |

**决策**

1. **默认 `off` 不变**；本 ADR 不改变当前默认，也不把任何模式标为已实现。当前构建对 `shadow`/`enforce` 启动拒绝，目标实现后才按上表运行。
2. **shadow 只读**：shadow 的观察查询必须运行在 DB `READ ONLY` 事务中（`SET TRANSACTION READ ONLY`），不得写 lease 表、不得 acquire/reserve、不得改变写准入；只记录 `would-conflict/would-fence/epoch-diff`。shadow 仍只允许单可写实例，因为写仍由本地租约决定；shadow 启动需要 lease DB 只读预检，运行中 DB 不可达时记录 gap 但写继续（不把观察失败伪装成写失败）。
3. **enforce 是唯一外部权威**：本地 `WriteLease` 降级为镜像/快速检查；本地认为持有但外部 validate 失败 ⇒ fail-closed，本地不得单独授予写权。enforce 启动必须显式配置 lease DB 并通过 schema/权限/连通预检；预检失败拒绝可写启动。MS 当前没有只读启动形态；未来只读副本需要独立显式启动门，不得用调用方 `writable:false` 绕过。
4. **启动守卫**：
   - `EXTERNAL_LEASE_MODE=off|shadow|enforce`（默认 `off`）；`MS_INSTANCE_COUNT`（默认 `1`）。
   - **所有模式**：`MS_INSTANCE_COUNT<1`、非整数/非法值 ⇒ 拒绝可写启动（`off/0`、`shadow/0`、`enforce/0` 均为非法）。
   - `off`/`shadow` + `MS_INSTANCE_COUNT>1` ⇒ 拒绝可写启动。
   - `enforce` + `MS_INSTANCE_COUNT>1` 仅在实现/预检/LS 全部通过后允许。
   - 现有函数不接受 `writable:false` 或运行时多余属性；未来也不得增加调用方旁路。检测是部署层显式配置，不是自动发现；`MS_INSTANCE_COUNT` 在 enforce 下不是正确性前提，只是部署声明/审计/告警，运维不得误以为“设为 1 就安全”。
   - `enforce` 启动预检失败（表缺失/版本不符/权限不足/连接失败）⇒ 拒绝可写启动；运行中 DB 故障按 D-G 让读继续、写 503。
5. **instance_id**：实例标识（建议配置名 `MS_INSTANCE_ID`，实现可定名；部署提供、非秘密）；缺省时生成随机 ULID/UUID（可选非敏感部署前缀），不强制使用 hostname/pid。仅用于审计、冲突显示与定位；**不作为 fencing 依据**，不要求全局唯一，不写客户端。长度受限、脱敏；不得包含密钥/宿主路径；如使用 hostname/pid 仅作运维定位且必须脱敏，不写入公共文档/客户端。
6. **混合版本/滚动发布**：
   - 旧 MS 不识别 lease 表、也不执行 epoch 检查；因此 **enforce 开启前必须保证所有可写实例都是 C5 能力版本**，且中间态保持单可写实例。
   - 推荐顺序：停止写/drain → 部署全部 C5 版本（`off`、单实例）→ `shadow`（单实例，观察无误报）→ `enforce`（单实例，LS 证据）→ 再允许 `MS_INSTANCE_COUNT>1`（多实例）。
   - 回滚到旧版本前必须先 `enforce→off`、drain 并强制单实例；不得让旧版本与 enforce 实例并存。
   - C7 reattach 不得继承旧 epoch；drain 时释放外部租约，reattach 重新 acquire（新 epoch）。C5 不改变 C7 的 token/所有权语义。

**失败判据**

- `off`/`shadow` 下运行多个可写实例，或 `shadow` 写 lease 表/改变写准入。
- `enforce` 与旧 MS 并存，或在未通过 LS/预检时开启多实例。
- 调用方用 `writable:false`/运行时属性绕过守卫，或依赖自动发现实例数。
- 用 `instance_id` 作为 fencing token/唯一授权依据。
- enforce 运行中 lease DB 不可达却继续写或回退本地租约。

**回滚**

- `enforce→off`：先 drain/停写，切 `off`，强制 `MS_INSTANCE_COUNT=1`，重启；lease 表/行保留，本地 briefcase 保留。
- `shadow→off`：关闭观察，行为不变。
- 回滚不删除 lease 表/epoch，不把“回滚”当作“恢复多实例写入”的许可；off 不是多实例安全配置。

---

### D-F briefcase / session / manifest 的 epoch 绑定与 dirty 文件

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | 严格新副本：低 epoch 文件不复用；同 session 释放后重取到新 epoch 也按新副本 | **v1 推荐**：fencing 规则最简单、与 AIRR §5.4/设计 §6.6.3 一致；代价是 C7 dirty reattach 不能直接续写 |
| B | 同 session resume 例外：满足“release 后无其他 holder 介入 + session 仍拥有文件 + 原子更新 manifest epoch”时复用 dirty 文件 | **未批准**：须 owner/ARB 在 C5+C7 同时 enforce 前单独裁决；本 ADR 不授权 |
| C | manifest 不记录 epoch/由客户端记录 | **禁止**：客户端不可信；无法证明副本 epoch |
| D | 高 epoch 文件降级复用 | **禁止**：等于把可能已越过 fence 的数据交给新 lease |

**决策**

1. **服务端来源**：`SessionRecord.lease = { docId, epoch, expiresAt }`、`BriefcaseRecord.leaseEpoch`、OpLog/审计中的 epoch 都来自 lease 服务响应；客户端不得提交/覆盖。`BriefcaseRecord.leaseEpoch` 与 `SessionRecord.lease.epoch` 必须一致；不一致即 fail-closed。
2. **manifest additive 字段**：sidecar manifest（设计 §4.1）新增可选 `leaseEpoch`（**十进制字符串**，服务端写入；按 bigint/字符串比较，不用 JS `number`）与 `docId`（若尚未存在）。manifest 仍只在本机、不进客户端；`open`/`draining`/`closed`/`retained`/`quarantined` 原子更新。manifest 写入失败 ⇒ 不得以可写方式打开，按 `provisioning` 半成品清理/隔离。
3. **写入顺序（对齐设计 §6.6/§4.1）**：外部 acquire 提交 → 在 manifest `provisioning` 写入服务端 `docId/leaseEpoch` → 下载/打开 per-session briefcase → manifest 置 `open` → 允许首次写。不得先打开可写文件再 acquire；不得在 lease DB 事务内做下载/打开；manifest 的 provisioning epoch 是“此文件副本属于哪个 grant”的持久证据，必须在下载/打开前落盘。
4. **复用规则**：

| 本地 manifest epoch | 当前 lease epoch | 行为 |
|---|---|---|
| 相等 | 相等 | 同一 session/同一 holder 可复用；写入前仍做 validate |
| 低于 | 更高 | **不可复用、不可写**；必须下载新 briefcase 或从 checkpoint 重建；旧文件只读保留/隔离 |
| 更高，或行缺失但本地有 epoch | 更低/无行 | `EpochRegression`：隔离该文件、拒绝写、人工处置；不得降级使用 |
| 缺失/未知（旧文件） | 任意 | enforce 下视为未知，不得假设为 0；必须新副本/checkpoint 重建或走 ADR 批准的迁移 |

5. **按 session 目录隔离**：per-session 目录继续保留；B 不得触碰 A 的目录/文件。更高 epoch 的新 holder 必须下载自己的新副本，不得复用旧 holder 的文件（设计 §6.6.3；AIRR §5.4）。
6. **dirty 文件**：任何 `Fenced`/`EpochRegression`/lease DB 故障都不得自动 push/save/删除 dirty 文件；文件标记 `retained`/`quarantined`，保留到用户重连/人工恢复窗口。清理只允许对 clean 且无活跃句柄的文件按既有 C2b 策略执行；dirty 文件不得因 C5 被自动删除。
7. **C7 边界（重要未决；C7 主源为 `AIRR-2026-11-26-C7-SESSION-RECONNECT.md`）**：C7 drain 会释放写租约；C5 enforce 下 reattach 必须重新 acquire，得到**新 epoch**。按上表“低 epoch 文件不复用”的严格规则，C7 重连的 dirty 文件不能直接写回；若要求保留 dirty 并继续编辑，需要“同 session resume”例外（证明 release 后没有其他 holder 介入、session 仍拥有该文件、原子更新 manifest epoch）或接受 C7 的 dirty 损失。**本 ADR 不批准该例外**；在 C5 enforce 与 C7 enforce 同时开启前，必须由 owner/ARB 单独裁决，且不得用 C5 宣称 C7 会话连续性。C5 v1 保持严格新副本规则；C5 不改变 C7 的 reconnect token/所有权语义。
8. **启动 sweeper**：读取 `sessions/` manifest；`leaseEpoch` 高于当前 lease 行，或行缺失但本地有 epoch ⇒ 隔离；低于当前 ⇒ 只读保留、不可写；`provisioning/opening` 半成品按既有策略清理；不得把旧文件交给新 session。sweeper 不删除 dirty 用户数据，不自动 push。

**失败判据**

- epoch 来自客户端/前端，或 manifest/OpLog 的 epoch 与服务端不一致仍写入。
- 低 epoch 文件被复用/写回；高 epoch 文件被降级给新 lease；缺失 epoch 被当作 0。
- fenced 后自动 push/save/删除 dirty；B 触碰 A 的目录。
- 在未裁决 C7 例外时宣称 C5+C7 dirty reattach 可用。

**回滚**

- 回滚 `off` 不删除 manifest/文件；per-session 隔离继续生效；dirty 文件保留。
- 回滚不重写 manifest 的 epoch；再次进入 enforce 时按严格规则重新判定（高 epoch 隔离/低 epoch 新副本）。
- 若 C7 例外被否决，C5 enforce 下 C7 reattach 的文件按“新 epoch 新副本”处理，并诚实记录 dirty 不可续写。

---

### D-G 写/推送屏障、故障语义、超时/连接池、长操作与无 2PC

**选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | lease DB 不可达/超时 ⇒ 写/acquire/push 503，只读继续，不降级 | **推荐**：唯一安全的多实例行为；保留 dirty，恢复后再确认租约 |
| B | 回退本地内存租约或自动切 `off` | **禁止**：多实例下会产生双写；切换只能由 operator 先 drain |
| C | lease DB 与 briefcase 做 2PC/分布式事务 | **禁止**：无共享事务协调器；按固定顺序 + TTL 处理崩溃窗口 |
| D | 未知结果盲重试/自动重放写 | **禁止**：可能重复 acquire 或绕过 fence；先读确认或 fail-closed |

**写/推送屏障**

| 入口 | 检查 | 失败行为 |
|---|---|---|
| `FeatureOp` 写/提交、直改写方法 | 本地镜像 epoch + validate（≤2s 缓存） | 409 `Fenced`；不提交事务；不产生 changeset |
| `saveChanges`/`abandonChanges` | 同上 | 409 `Fenced`；abandon 在途事务；不保存半成品 |
| `pullChanges`（可写 session；会改本地库） | 同上 | 409 `Fenced`；不 pull；保留 dirty |
| `pushChanges` | 创建 changeset 前 validate | 409 `Fenced`；不 push、不产生 changeset；dirty 保留；恢复租约后可重试 |
| `PartStudio` create/rename/delete、`Assembly` create/rename/delete | 同上（iModel 写） | 409 `Fenced`；不写；不产生 changeset |
| 可写 briefcase 创建/下载/打开/reserve | acquire 已提交 + 本地镜像 + validate；manifest `provisioning` 写入 epoch | 409/503；不下载/不打开可写/不 reserve |
| legacy `acquireWriteLease`（MS 本地 RPC） | 映射到外部 acquire/epoch；enforce 下不得本地授予或续租 | 409/503；不返回本地租约 |
| 其他 PartStudio/briefcase/assembly 写入口（白名单外） | 反向白名单：默认拒绝 | 403/409；不得绕过 |
| 只读打开/读取/`pullChanges`（readonly session） | 不取 lease、不参与 fencing；per-session checkpoint；只读 pull | 按 C2/C6；写入口仍 403 |

`abandonChanges` 的 `Fenced` 返回用于阻止它被当作写授权；fenced 后的本地清理仍可按会话所有权执行 abandon，不产生 changeset，不得借 abandon 绕过写门禁。可写 `pullChanges` 是写路径，必须走 lease 屏障；只读 session 的 pull/read 不走 lease，也不得产生 lease 行（LS-07）。

**决策**

1. 每个写入口先检查 `SessionRecord.lease.epoch == BriefcaseRecord.leaseEpoch` 且 session/文件所有权有效，再做或复用 ≤2s 的 validate；任何 `Fenced` 都拒绝新写、`dropOwner` 活跃编辑命令、abandon 活动事务、把 briefcase 标只读/隔离；**不自动 push/pull/删除**。
2. **push 屏障**：`pushChanges` 在创建 changeset 前 validate；失败 409，不 push，本地 dirty 保留；changeset 描述/appData 可带 epoch 便于审计，但 Hub 不把它当授权。**该 epoch 只是审计标记，不是客户端能力**：即使 changeset appData 被读取，服务端也不接受客户端提交/猜中的 epoch，浏览器不得据此 acquire/renew/validate。**validate 后到 Hub 创建 changeset 之间**无法做分布式事务，这是登记残余风险（设计 §10 问题 13；AIRR §5.5）；Hub changeset 冲突/审计是兜底，不得宣称“推送零竞态”。
3. **lease DB 不可达/超时/池耗尽**：写/acquire/push 返回 503 `LeaseUnavailable`，写入口 fail-closed，**绝不降级本地内存租约**；只读继续。已打开会话可保持读；后台续约继续尝试。若写已开始而 commit 前无法确认 lease，abandon 在途事务，不提交。
4. **DB 故障 vs fenced 区分**：DB 不可达是 `LeaseUnavailable`（503），不是 `Fenced`；只有 DB 可达且 renew/validate 明确 0 行/epoch 不匹配才是 `Fenced`，才执行 dropOwner/隔离。避免短暂 DB 抖动直接销毁用户编辑命令。
5. **Hub 故障 vs lease 故障**：分别记录来源；Hub 正常时不得把 lease 故障写成 Hub 故障，反之亦然。
6. **长操作**：后台续约独立于 IPC 队列；`beginOperation` 必须先在**无缓存 validate 成功**后执行，要求 `released_at IS NULL`/`expires_at > now()`、当前 epoch/session、预算 ≤120s；成功时 `expires_at = GREATEST(expires_at, now()+budget+10s)`。**begin 后至 end 前，acquire (a) 与后台基础 renew 都必须用 `GREATEST` 或暂停**，绝不能把长操作预算缩短；end 才恢复基础 TTL。`begin` 返回 `LeaseGrant`/`LeaseFenced`/`LeaseUnavailable`/`LeaseBudgetExceeded`，`end` 返回 `LeaseGrant`/`LeaseFenced`/`LeaseUnavailable`；任一失败按 D-D 第 7/9 条 fail-closed。commit 前最后一次 validate；续约失败/事件循环饥饿 TTL 过期 ⇒ fenced/abandon；native 操作不可中断时停止后续操作并 fence；不自动保存/推送；begin/end 写审计事件（budget、result、expiresAt、原因）。
7. **真实连接池/超时预算**（初始建议，L2 实测后调整，不得当容量承诺）：

| 项 | 初始值 | 约束 |
|---|---|---|
| `statement_timeout`（lease 查询） | 2s | 必须 < TTL；超时按 `LeaseUnavailable` fail-closed |
| `lock_timeout` | 1s | 避免长等行锁 |
| 连接超时 | 1s | 启动预检/运行期一致 |
| 连接池 | 每 MS 实例 5–10（min 1，max 10） | 独立于 Hub 池；耗尽时写 fail-closed，不扩容到无界 |
| idle/max lifetime | 30s / 30m | 由配置管理，定期回收 |
| 重试 | acquire 允许一次“读确认”；renew/validate 不盲重试；release 可安全重试 | 未知结果不得盲写 |

8. **无 2PC**：lease DB 事务与 iModel/briefcase 事务**不做分布式事务/两阶段提交**。顺序固定为：认证/会话 → ACL 写门禁 → acquire（提交）→ manifest `provisioning` 写入 epoch → 下载/打开 briefcase → 写前 validate → `saveChanges`/`pushChanges` 前 validate → release（关闭/drain）。崩溃窗口按 TTL 回收；lease 行保留为高水位；新 holder 更高 epoch + 新副本；不自动接管旧内存/旧文件。
9. **只读会话**：只读打开/读取/`pullChanges` 不取写 lease、不产生 lease 行、不参与 fencing；其 checkpoint/只读文件仍按 per-session 规则；写入口仍按 ACL/只读拒绝。

**失败判据**

- 任写入口缺少本地镜像检查或 validate，或缓存超过 2s；可写 `pullChanges` 未走屏障。
- 只读打开/读取/`pullChanges` 取了写 lease、产生 lease 行或参与 fencing（LS-07 失败）。
- `PartStudio`/briefcase/`Assembly` 写入口、legacy `acquireWriteLease` 或白名单外写入口绕过屏障。
- lease DB 不可达时继续写/回退内存租约/自动切 off。
- fenced 后自动 push/save/删除 dirty，或未 abandon 在途事务。
- `beginOperation` 未做无缓存 validate/未检查 `expires_at > now()`/`released_at IS NULL`，或 begin 后至 end 前的 acquire (a)/后台 renew 缩短长操作预算；begin/end 的 timeout/unavailable/fenced 未 fail-closed。
- 把 changeset appData 的 epoch 当作客户端授权/可提交凭证。
- lease 查询无 `statement_timeout`/池无上限，或 lease DB 与 Hub 共池导致互相拖垮。
- 对 briefcase 与 lease DB 做 2PC/分布式事务，或宣称推送零竞态。

**回滚**

- 停写 → `off` + 单实例；lease 表/行保留；dirty 文件保留。
- 回滚不重放/不自动推送未提交编辑；用户恢复租约后自行处理。
- 若连接池/超时配置导致误 fence，先恢复配置并观察，不得放宽到无界。

---

### D-H 审计/指标、LS-01..07 验收、回滚与发布序列

**审计 sink 选项**

| 选项 | 内容 | 结论 |
|---|---|---|
| A | 结构化 JSON 日志（现有日志管道）+ 指标；固定 lease 事件 schema | **v1 推荐**：不新增服务/表；可用于运维/审计调查；**不是 WORM/合规审计** |
| B | 扩展 B7 `audit_events`（append-only/哈希链）覆盖 lease | **长期首选**，但 B7 v1 只覆盖 authz shadow（X-26），需独立设计/迁移/保留/查询；v1 不实现 |
| C | 在 lease DB 内存审计表 | **拒绝**：与 lease DB 同故障域，DB 恢复会丢审计；不能用于恢复对账/WORM |

**决策**

1. **v1 审计事件**：acquire/renew/release/conflict/fenced/validate-fail/epoch-regression/**begin-operation/end-operation/long-op-budget-exceeded** 记录 `eventType`、`docId`、`epoch`、`user_id`、`session_id`、`instance_id`、`briefcaseId`（来自 SessionRecord，不在 lease 表）、`reason`、`expiresAt`、`budgetMs`（begin/end）、DB 时间/结果、`requestId`。**不含 token/cookie/JWT/连接串/SQL/宿主路径**；`user_id`/`session_id` 是内部 opaque id，不用 email。日志保留期至少覆盖 lease DB 备份/PITR 与恢复窗口（具体值 Data/SRE 定）；v1 为 best-effort 结构化日志，不做“审计失败即阻断”，也不宣称 WORM；若合规要求阻断，另立 B7 扩展/例外。隐私擦除不删除 lease 行/epoch；日志按保留策略处理（D-B 第 5 条）。
2. **不宣称 B7**：B7 v1 未覆盖 lease（X-26）；C5 v1 不得宣称合规审计/WORM。若发布/合规要求 B7 覆盖，必须在实现前登记 `EXCEPTIONS.md` 例外（owner/失效日/退出计划）或另立 B7 扩展 ADR；本 ADR 不编辑 `EXCEPTIONS.md`，也不把日志 sink 写成 B7。
3. **指标**（复用 ADR-G0-18 的观测栈，不新建平台）：acquire 成功/冲突/不可用、renew 失败、validate 失败/缓存命中、release no-op、`lease_db_errors_total`、`lease_db_latency`、连接池使用率/等待、`lease_fenced_sessions_total`、`lease_dirty_quarantined_files`、`lease_epoch_regression_total`。告警阈值由 SRE 在实现后设定；本 ADR 不承诺 SLO。
4. **故障注入只注入 lease 通道**：LS-03/LS-04 只暂停/拒绝独立 lease DB 或 lease 网络；Hub/Azurite 保持健康；用一个健康探针证明不是整栈故障。另测（L2 必测；LS-02/LS-06 复验）连接池耗尽、statement timeout、未知结果、重复 renew、旧 epoch 重放、release 后 renew、**release 与在途 acquire (a)/renew/beginOperation/endOperation 并发**、长操作预算与基础 renew 竞争、kill MS、DB 恢复/空表/版本不符、manifest 高/低/缺失 epoch、只读会话（含只读 pull）、旧 MS 在 lease 表存在/回滚后启动、ACL 拒绝。
5. **LS-01..07 验收**（全部 **BLOCKED**；证据未来留私有仓，公开侧只留脱敏结论）：

| ID | 验收（摘要） | 附加 ADR 断言 | 状态 |
|---|---|---|---|
| LS-01 | 两实例同时 acquire 同一文档；A release 后 B 立即 acquire | 恰一成功/一 409；DB 一行；epoch 只 +1；release 后旧 renew 0 行；release 墓碑使新 acquire 立即成功；自然过期并发旧事务可有界重试但不得等待 TTL | BLOCKED |
| LS-02 | 旧 holder renew/写入；release 后自己 renew；release 与在途 acquire (a)/renew/begin/end 并发 | `Fenced`/409；无事务提交/新 changeset；文件只读/隔离；release 后必须重新 acquire 新 epoch；旧代际延长不复活（墓碑/串行化），DB 断言旧 epoch 的 renew/begin/end 0 行且未改写 `expires_at`/`released_at` | BLOCKED |
| LS-03 | 仅 lease DB 故障后 push | push 前 validate 拒绝；无 changeset；dirty 保留；Hub 读正常；恢复后重新 acquire 才能推 | BLOCKED |
| LS-04 | lease 服务不可用 | 写/acquire/push 503；只读继续；无本地租约回退；Hub 健康不被误报 | BLOCKED |
| LS-05 | 新 holder 更高 epoch | 新副本/checkpoint 重建；不复用旧文件；manifest epoch = 服务端新 epoch；A 目录不被触碰 | BLOCKED |
| LS-06 | TTL/时钟边界；长操作预算 | 到期 validate 失败；新 acquire epoch+1；安全边际不误判；DB 时钟偏移按 D-C 注入口径（不得用 `SET LOCAL` 伪造）；`beginOperation` 后 acquire (a)/基础 renew 不缩短预算，`endOperation` 恢复 TTL；begin/end 的 timeout/unavailable/fenced 各自 fail-closed | BLOCKED |
| LS-07 | 只读会话（含只读 pull） | 只读打开/读取/pull 不产生 lease 行；不参与 fencing；互不关闭；写入口仍 403 | BLOCKED |

6. **ADR 级附加验收**（实现后、LS 前/同批）：启动守卫矩阵（`off/0`/`shadow/0`/`enforce/0` 拒绝、`off/1`/`shadow/1`/`enforce/1` 允许、`off/>1`/`shadow/>1` 拒绝、`enforce/>1` 在实现后允许）；shadow `READ ONLY` 事务/零写入；schema 预检（`lease_schema_migrations.MAX(version)`）与迁移回滚；manifest 四种 epoch 情形与“acquire→provisioning epoch→download/open→first write”顺序；`released_at` 墓碑/延长路径并发与 acquire (b) 清空墓碑；长操作预算/begin/end/审计；**旧 MS（C5 前版本）在 lease 表存在时以 off 启动/写入，以及 enforce→off 回滚后启动，断言不读写 lease 表**；审计字段无 token；`instance_id` 仅审计；`CONTRACT-CHANGE-BOARD` 无未登记契约变化；privacy erasure 保留 `doc_id/epoch/released_at` 高水位。
7. **发布序列（全部前置满足才讨论发布；本 ADR 不批准发布）**：
   1. 本 ADR 评审 + owner/ARB 签字（当前空白；未批准不得写代码）。
   2. 私有 MS 实现（默认 `off`）+ additive 迁移 + schema 预检；不改变 shared/web/Hub/WA。
   3. L1 单测 + L2 隔离 lease Postgres 集成 + 迁移 dry-run/回滚 + 故障注入（仅 lease DB）+ 旧 MS 在表存在/回滚后的兼容测试。
   4. LS-01..07 **7/7** 隔离真栈（两个 MS 实例、独立 lease Postgres 实例（只放 lease 表）、真实 Hub/native/browser），DB 行/changeset/文件 hash/审计断言；任何一项失败 ⇒ 不发布。
   5. Security/DR 评审：审计 sink/例外、恢复演练、最小权限、凭据/日志脱敏、B7 边界。
   6. 部署 canary：`off` 单实例 → drain → `shadow` 单实例（零写表、零行为变化）→ drain → `enforce` 单实例 → 再评估 `enforce` 多实例；每次切换记录 drain/DB 行/日志。
   7. Release owner 按发布流程执行；C5 只涉及私有 MS 产物（+ 公共状态文档）；无 shared/web 配对发布；无 Hub 发布。
8. **回滚序列**：`enforce` → drain/停写 → `off` + `MS_INSTANCE_COUNT=1` → 重启；lease 表/行保留；本地 briefcase 保留；不删除/不重置。`shadow→off` 直接切换。迁移回滚保留表 + 回退代码；破坏性 DROP 需 HITL + ARB、先隔离全部在途 briefcase；回滚不得以“恢复多实例”为目的，也不得自动推 dirty。
9. **明确非目标**：DAG/多写者/OT/CRDT/操作合并；跨区域/geo-consensus/多区域自动切换；跨实例 session router/tie-break/reattach；process-per-document actor；Redis 默认后端；租户隔离/RLS（B10）；per-doc ACL 替代；B7 WORM 扩展；HA/SLA/多用户生产承诺；C5 实现/发布。

**失败判据**

- 无 LS-01..07 7/7 或故障注入/DB 行断言即宣称 C5 完成/多实例安全。
- 用 C7 canary、守卫单测、shadow 日志或单实例 enforce 当作 C5 证据。
- B7 v1 未覆盖仍宣称合规审计/WORM；审计日志含 token/密钥/连接串。
- 只读 pull 产生 lease 行、可写 pull 未走屏障，或 PartStudio/briefcase/assembly/legacy lease 写入口绕过屏障。
- 旧 MS 在 lease 表存在/回滚后无法以 off 启动/写入，或 enforce 与旧 MS 并存。
- 未签 ADR/未获批就实现、迁移、改默认或发布。
- 回滚时删除 lease 表/重置 epoch、自动推 dirty、或借回滚继续多实例写入。

**回滚**

- 见 D-A/D-B/D-E/D-F/G 的回滚；总原则：先 drain，再 `off` + 单实例，保留表/行/文件，不自动推送/删除。
- 若发布后发现 epoch/恢复缺陷，停止写者、隔离全部在途 briefcase、按 D-B 恢复流程人工处置；不得“热修”epoch 或删除表。

---

## 4. 不变量（实现与测试必须编码）

| ID | 不变量 |
|---|---|
| INV-C5-1 | 同一 `doc_id` 最多一行、最多一个有效写 holder；只有 acquire 的条件写能产生赢家 |
| INV-C5-2 | 只有 acquire 递增 epoch；release/renew/validate/begin/end 不重置、不删除；行是永久高水位；`released_at` 是 release 墓碑 |
| INV-C5-3 | release 只 `expires_at=now()`/`released_at=now()` 并保留行/epoch；release 提交后旧 holder 新开始的 acquire (a)/renew/begin/end 0 行；在途延长由 `released_at`/release 代际 + D-D 串行化阻止复活 |
| INV-C5-4 | 每个写/推送入口（含 PartStudio/briefcase/Assembly/legacy acquireWriteLease）在提交前做本地镜像 + validate（缓存 ≤2s）；无 validate 不写；只读 pull/read 不取 lease |
| INV-C5-5 | enforce 下 lease DB 不可达 ⇒ 写/acquire/push fail-closed；绝不降级本地租约 |
| INV-C5-6 | 本地 manifest epoch 低于当前 ⇒ 不复用；高于当前，或行缺失但本地有 epoch ⇒ 隔离；缺失 ⇒ 未知/新副本；epoch 以十进制字符串持久化 |
| INV-C5-7 | dirty 文件不自动 push/save/删除；fenced 只 abandon 在途事务并隔离文件 |
| INV-C5-8 | `off`/`shadow` 只能单可写实例；只有 `enforce` 才能多实例；所有模式拒绝 `MS_INSTANCE_COUNT<1` |
| INV-C5-9 | lease DB 事务与 briefcase 事务无 2PC；崩溃按 TTL/恢复流程处理 |
| INV-C5-10 | epoch 只在服务端内部；客户端不能提交/猜中；浏览器不得到可提交/授权 epoch；changeset appData epoch 仅审计 |
| INV-C5-11 | 不改变 shared/Hub REST/iModel schema/IPC 契约；lease 表不进 Hub 业务 schema |
| INV-C5-12 | 审计/日志无 token/密钥/连接串/宿主路径；B7 v1 未覆盖前不宣称合规审计 |
| INV-C5-13 | 长操作 `beginOperation` 必须成功 validate + `expires_at>now()` + `released_at IS NULL`；begin 后至 end 前的 acquire (a)/基础 renew 不得缩短预算（end 才恢复基础 TTL）；begin/end 失败 fail-closed |
| INV-C5-14 | 隐私擦除不删除 lease 行/不归零 epoch；保留 `doc_id/epoch/released_at` 高水位/墓碑 |

---

## 5. 后果

**正向**

- 把 C5 的实施前开放决策收敛为可评审的 ADR：拓扑、表/迁移/DR、时间、协议/epoch、模式/守卫、manifest、屏障/超时、审计/LS/回滚均有推荐与失败判据。
- 保持单一 Postgres lease 服务、单一写管道与现有 briefcase/事务接缝，不引入第二套会话/租约/撤销状态机。
- 明确 fail-closed 与数据保留边界：lease DB 故障不降级，dirty 文件不自动推送/删除，epoch 回退人工处置。
- 为 LS-01..07 与后续 owner/ARB 评审提供可执行的前置清单。

**负向/成本**

- 独立 HA lease Postgres + PITR/DR + 迁移/预检/连接池带来额外运维成本；选项 B 的共享故障域会降低可用性。
- epoch/manifest/恢复清点增加实现复杂度；C7 dirty reattach 在严格规则下存在未决损失。
- v1 审计仅结构化日志，不满足 B7/WORM 合规；需要例外或后续 B7 扩展。
- LS-01..07 双实例真栈、故障注入、DB 行断言和恢复演练成本较高；在完成前 C5 仍 BLOCKED、只能单实例。

**未决/风险**

- `now()` 并发交接可能产生 409 重试；若实测不可接受，需另立 ADR 切换 `clock_timestamp()` 并同批更新设计/AIRR/LS。
- release 与在途 acquire (a)/renew/begin/end 的复活风险由 `released_at` 墓碑/代际 + MS 串行化兜底；实现必须用并发测试证明，不能只靠 `now()` 排序。
- `released_at` 与 `release_seq` 的最终选型、schema 版本表/迁移工具形态、隐私擦除占位值与保留期仍需实现/Data/Privacy 评审确定。
- 生产选项 C vs B 的成本/可用性取舍由 Data/SRE owner 评审；本 ADR 只给推荐与条件。
- C5+C7 同时 enforce 的 dirty reattach 例外未批准；在裁决前不得宣称 C7 会话连续性。
- lease DB 的 RPO/RTO 目标、审计保留期、告警阈值需 Data/SRE/安全 owner 在生产评审中确定；本 ADR 不虚构数值。
- `briefcase_id` 表级绑定是否被 ARB 要求；若要求，按 additive 迁移另批处理。

---

## 6. 本 ADR 未决定（后续 ADR/评审）

1. lease DB 生产采用独立实例（C）还是同集群独立库（B）；Data/SRE 成本/故障域接受。
2. 是否在未来把时间语义切到 `clock_timestamp()`/`statement_timestamp()`；需 L2/LS 证据与设计/AIRR 同批修改。
3. C7 dirty reattach 的“同 session resume”例外或 C7 损失接受；需 owner/ARB 单独裁决。
4. v1 审计 sink 是结构化日志 + 例外，还是先做 B7 扩展；需安全/合规与 B7 owner 决定。
5. lease DB 的 RPO/RTO、备份/PITR 演练频率与告警阈值。
6. `briefcase_id` 是否进入 lease 表（本 ADR 推荐不进入）。
7. 迁移工具/驱动细节（plain SQL vs 现有 Postgres 驱动）与迁移版本表形态（私有 MS 实现决定）。
8. `MS_INSTANCE_ID` 是否由部署强制提供、格式与审计保留期。
9. 错误码是否进入 web 可见契约；若改变公共错误 DTO/语义，需 `CONTRACT-CHANGE-BOARD.md` 登记与 ADR。
10. 未来只读副本/只读启动门（C5 不提供；另行设计）。
11. `released_at` 墓碑 vs `release_seq` 代际的最终选型；无论哪种都必须覆盖 acquire (a)/renew/begin/end 并发测试。
12. `lease_schema_migrations` 的具体迁移工具/版本号策略，以及旧 MS 兼容矩阵的维护方式。
13. 隐私擦除（DSR）的占位值、保留期与审计策略；不得删除 lease 行/归零 epoch。
14. 旧 MS 在 lease 表存在时以 `off` 启动/写入的兼容测试是否进入常规 CI（本 ADR 只要求实现后做）。

---

## 7. 签字与状态

- 拟制依据：P1 Phase 3 Task 2（docs-only 草案）；本 ADR 由实现者拟制，**不构成 owner/ARB 批准**。
- 当前状态：**Proposed — no ARB signature；C5 未实现；LS-01..07 BLOCKED；P0-04 gate open**。在 owner/ARB 签字前，本 ADR 只能作为评审输入与实现约束，不能作为 C5 完成、G1 Gate、多实例/HA 或发布证据。
- 签字栏（待；空白，不虚构）：

| 角色 | 姓名 | 日期 | 结论 |
|---|---|---|---|
| 架构 owner | | | |
| 平台/MS owner | | | |
| Data owner（HA/PITR/恢复） | | | |
| SRE owner（连接池/告警/容量） | | | |
| 安全 owner（权限/审计/凭据） | | | |
| ARB | | | |

---

## 8. 关联文档

- `AIRR-2026-11-27-C5-EXTERNAL-LEASE.md` §1.2–§1.5、§2、§3、§5.1–§5.11、§6、§7.2–§7.6、§8。
- `AIRR-2026-11-26-C7-SESSION-RECONNECT.md` §1/§7.2（C5/C7 边界主源；C7 不是 C5）。
- `SESSION-ISOLATION-DESIGN.md` §4.1/§4.5/§4.6、§6.1–§6.6.8、§7.1、§7.2 Phase 4、§7.4、§8.5、§9.2/§9.3、§10 问题 11/13。
- `ADR-G0-03-collaboration-model.md` §2 D-C 第 13 条（租约带 user/session/briefcase、单写者）。
- `ADR-G0-09-session-process-model.md` D-A/D-D（单实例、owner-scoped、docId 租约）。
- `ADR-G0-17-data-platform-object-storage-queue.md` D-B（Postgres HA/PITR/迁移门）。
- `ADR-G0-14-dr-rpo-rto.md`（DR 等级、恢复顺序、RPO/RTO 不虚构）。
- `ADR-G0-18-observability-release-rollback.md`（日志/指标/发布/回滚）。
- `P1-STATUS-2026-11-25.md` §8.2（C5 设计/守卫现状）、§15.4（C5 ADR 评审下一步）。
- `G1-EXECUTION-PLAN.md` C5（双实例不双写）。
- `EXCEPTIONS.md` X-06（单进程内存租约，仍 open）、X-26（B7 v1 审计覆盖不足，仍 open）；X-17/X-23 为 checkpoint/存储作业面例外，与本 ADR 无关且不因本 ADR 改变。
- `CONTRACT-CHANGE-BOARD.md` §3（私有内部实现；若错误码/契约面变化须登记）、`INTERFACE-FREEZE-MATRIX.md`（shared 1.85.0 / LUBAN_IPC 1.1.0 不变）。
- `docs/DEVELOPMENT-RULES.md` P0-04/P0-05/P0-06/P0-07/P0-10。
