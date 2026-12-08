# AIRR：G1 C5 — Postgres 外部写租约与 fencing（跨 MS 实例）

- 标题：C5 外部 lease/fencing：Postgres 条件写、epoch 单调、TTL/续约、写/推送屏障、多实例 fail-closed
- 日期：2026-11-27
- Owner：平台/MS（G1 C5；角色，签字栏见 §9）
- 关联：`SESSION-ISOLATION-DESIGN.md` §6、§6.6（§6.6.1–§6.6.8）、§7.1、§7.2 Phase 4、§7.4、§8.5、§9.2、§9.3；`G1-EXECUTION-PLAN.md` C5（“写租约外置；session router/tie-break；双实例不双写”）；`P1-STATUS-2026-11-25.md` §8.2；`TEAM-BOARD-2026-11-25.md` P1-D8；`EXCEPTIONS.md` X-06；`DEVELOPMENT-RULES.md` P0-04；`CONTRACT-CHANGE-BOARD.md`；`ADR-G0-03`/`ADR-G0-09`（均为 Proposed，未 ARB 签字）；`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`（关系，只读）
- 预计影响仓：`<私有 backend 仓>/modeling-server`（未来实现，本任务不写）；公共仓仅本文档。`shared`/`web`/`viewer`/`editor`/`itwinjs-core`/`imodel-native`/`<私有 backend 仓>/webhook-agent`/`imodelhub-services` 均不改。
- 是否需要 ADR：**是（Proposed；尚未落盘、未编号、未批准）**。C5 新增 Postgres lease 表与迁移、新的外部 lease 服务接口/后端选型、跨实例 epoch/fencing 语义与恢复流程，按 P0-04 与设计 §6.6.8/§9.3 必须先有 ADR；本 AIRR 只提供评审输入，不替代 ADR，也不构成批准。

> **状态：Proposed（2026-11-27）。未批准；不是实现、不是发布、不是 C5 完成。**
>
> - **P0-04 gate**：本 AIRR 及 C5 ADR（Postgres 表/迁移/回滚、外部 lease 接口与后端选型）获 owner/ARB 批准前，**不得开始任何实现**（代码/迁移/配置/测试）。
> - **C5 未实现**。唯一既有的 C5 相关代码是 fail-closed 启动守卫（设计 §6.6.7）：默认 `EXTERNAL_LEASE_MODE=off`、`MS_INSTANCE_COUNT=1`；`shadow`/`enforce` 在当前构建启动即拒绝。外部 lease 客户端、epoch 持久化、写/推送屏障、双实例故障注入均未实现。
> - **LS-01..LS-07 全部 BLOCKED/未运行**；本文只给可执行计划与断言，不含双实例证据。
> - **C7 会话重连不是 C5**。C7 的 reattach 只在同一 MS 实例内复用同一逻辑 session/file，不提供跨实例单写者、lease、epoch 或 fencing；C7 不解除单实例守卫，C5 仍 BLOCKED。
> - 不宣称多实例安全、HA、多写者或生产 SLA；不勾 G1 Gate（仍 0/15），不改变 G0 NO-GO。

---

## 0. 结论摘要

1. **本 AIRR 覆盖的 C5 核心是把文档级写租约从“进程内 30s 内存租约”（X-06）外置为跨 MS 实例的权威租约**，并用单调 epoch + 写前/推送前 validate 形成 fencing；它不是多人同时编辑，也不是跨实例会话迁移。G1 C5 条目另列的 session router/tie-break 不在本 AIRR。
2. **复用现有设计，不新建第二套租约服务**：存储用 Postgres（设计 §6.6.1），表与条件写沿用 `doc_write_leases` 的设计形状与 §6.6.2 SQL；本地 `WriteLease` 降级为外部租约的本地镜像；`SessionRegistry`/`SessionRecord`、briefcase manifest、OpLog 与 Hub push 屏障沿用现有路径。
3. **数据面语义不变**：Hub 仍是 changeset/checkpoint/briefcase 的最终账本与数据面，但不是租约权威；lease 表不进 Hub 业务 schema，不新增 Hub 端点，不改变公共 REST DTO。`shared` 契约保持冻结；任何 shared 变更必须走 `CONTRACT-CHANGE-BOARD.md` 与 ADR。
4. **单写者由服务端条件写保证**：同一 `docId` 只有一行；acquire 在同一事务内先尝试“同 holder 续期”、再尝试“插入/过期夺取”，两者都失败即 409；只有 acquire 递增 epoch；release 用 `expires_at=now()` 立即让出租约而保留行与 epoch。
5. **失败一律 fail-closed**：lease DB 不可达/超时时写与 push 503，绝不降级为本地内存租约；renew 0 行、validate 失败、epoch 低于本地记录均 fence 会话、abandon 在途事务、保留 dirty 文件、不自动 push。
6. **完成判据不是本 AIRR**：LS-01..07 7/7 隔离真栈证据 + 只注入 lease DB/通道的故障日志 + DB 行断言；在此之前 C5 未完成，`EXTERNAL_LEASE_MODE` 保持 `off`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

- 当前写互斥依赖单进程 30s 内存 `WriteLease`（X-06）。一旦部署两个 MS 实例，两个进程会各自认为自己持有同一文档的写租约，导致双写、changeset 分叉、briefcase 内容互相覆盖，且不可逆。
- G1 C5 的验收是“双实例不双写”（`G1-EXECUTION-PLAN.md` §5）：把文档级租约放到共享 Postgres，使用条件写产生唯一赢家，用单调 epoch 让旧持有者在写/推送前被 fence，并让本地 briefcase 文件按 epoch 隔离（更高 epoch 必须新副本）。
- 读路径不受影响：只读 session 不取写租约、不产生租约行、不参与 fencing；lease 服务故障时只读继续，写 fail-closed。

### 1.2 可观察验收标准（目标；**全部未执行**）

| # | 验收标准 |
|---|---|
| A1 跨实例单写者 | 两个 MS 实例对同一 `docId` 同时 acquire：恰好一个成功（201/ok），另一个 409 `DocumentLocked`；DB 只有一行；epoch 只增加一次；败者不打开可写 briefcase。 |
| A2 epoch/fencing | 只有 acquire 递增 epoch；renew/validate/release 必须匹配 `docId + sessionId + epoch`；旧 epoch 的 renew/write/validate 返回 `Fenced`；客户端不能提交、覆盖或猜中 epoch。 |
| A3 本地文件 epoch 隔离 | `SessionRecord.lease.epoch`、briefcase manifest、OpLog/审计中的 epoch 均来自服务端；本地文件记录的 epoch 低于当前租约 epoch 时，该文件不可复用、不可写，必须下载新 briefcase 或从 checkpoint 重建；per-session 目录隔离仍保留。 |
| A4 释放交接 | 当前 holder 的 release 设置 `expires_at=now()` 并保留行/epoch；旧 holder 立即不能再 renew，新 holder 的下一次 acquire 立即成功且 epoch+1（不等待 30s TTL）；不匹配的 release 是静默 no-op。 |
| A5 写/推送屏障 | FeatureOp、直改写门禁、`saveChanges`、`pullChanges`、`abandonChanges`、`pushChanges` 在提交/推送前检查本地镜像 epoch 并做 validate（缓存 ≤2s）；失败返回 409 `Fenced`，不提交事务、不产生 changeset、不自动 push；本地 dirty 文件保留。 |
| A6 故障 fail-closed | lease DB 不可达、条件写超时且无法确认结果时，新写/acquire/push 503 `LeaseUnavailable`/fail-closed；只读继续；绝不回退到本地内存租约；Hub 正常不得被误报为 lease 故障。 |
| A7 读不受影响 | 两个只读 session 可同时打开/读/pull；不产生 lease 行、不参与 fencing、互不关闭；写入口仍按 ACL 拒绝（403）。 |
| A8 多实例启动守卫 | 目标实现前，当前构建继续对 `EXTERNAL_LEASE_MODE!=off` 或 `MS_INSTANCE_COUNT>1` 拒绝可写启动；目标实现后，`off`/`shadow` 仍只允许部署层声明的单实例可写，只有 `enforce` 才允许多实例；无调用方 `writable:false` 旁路；检测是部署层显式配置，不是自动发现。 |
| A9 恢复/回退 fail-closed | lease DB 恢复导致 epoch 低于本地记录时，启动/首次 validate fail-closed、隔离全部在途 briefcase、人工处置；不得从 0 重新发号；开关回退/滚动升级不产生双写。 |
| A10 审计/指标 | acquire/renew/release/conflict/fenced/validate-fail 记录 `docId`、user、session、instance、epoch、原因、DB 时间；不含 token；指标覆盖冲突、fenced、lease DB 错误率/延迟。持久审计 sink 在 ADR 中明确；B7 v1 未覆盖前不得宣称合规审计。 |

**本 AIRR 覆盖的 C5 external lease/fencing 完成判据**：LS-01..07 共 7 项在隔离真栈（双 MS 实例 + 独立 lease Postgres + 真实 Hub/native briefcase）全部通过，且有故障注入日志与 DB 行断言。本 AIRR 不满足该判据；G1 C5 条目中的 session router/tie-break 不在本 AIRR，不能据此宣称 C5 全部完成。

### 1.3 证据来源

- **设计事实**：`SESSION-ISOLATION-DESIGN.md` §6/§6.6（Postgres 选型、条件写、epoch、TTL、屏障、失败模式、启动守卫、LS 计划）；§7.1（开关）、§7.2 Phase 4（C5 shadow→enforce）、§7.4（回滚）、§8.5（外部 lease 测试矩阵）、§9.2/§9.3（私有模块与门禁）。
- **既有实现/证据**（仅守卫，不是 C5 功能证据）：`deploymentGuard` 单测 4 例 + `config.test.ts` 默认/边界；真实启动路径对 `MS_INSTANCE_COUNT=2` 与 `EXTERNAL_LEASE_MODE=enforce` 在 `IModelHost.startup` 前拒绝（设计 §6.6.7、`P1-STATUS` §8.2、`AIRR-C7` §7.2）。
- **规则/计划**：`G1-EXECUTION-PLAN.md` C5；[`DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md) P0-04；`EXCEPTIONS.md` X-06；`CONTRACT-CHANGE-BOARD.md`；`ADR-G0-03`/`ADR-G0-09`（Proposed）。
- **Onshape/live/参考证据**：**不适用**。C5 是平台工程能力，Onshape 不公开其外部租约实现；本 AIRR 没有 live/Onshape 证据，也不把参考实现当规格。

### 1.4 非目标（明确不做）

- **DAG/多写者**：不做同一文档/同一 Part Studio 的多人同时编辑、OT/CRDT、操作合并、服务端权威 op 流；C5 只保证文档级单写者。执行器口径为 history-ordered evaluator（DAG 仅依赖校验/失效；D-03 A，2026-12-06）；“DAG 执行器”为历史命名，相关事项另立 ADR。
- **跨区域 lease**：不做 geo-consensus、多区域自动切换、跨区域时钟/网络分区下的 lease 选主；C5 的 Postgres 是单区域权威。
- **SaaS 计费**：不做 metering、配额计费、租户账单；租约指标只用于运维/审计。
- **未授权 schema 变更**：除 ADR 批准的 additive lease 表外，不改 Hub/业务 schema、iModel schema、changeset schema、`shared` 契约或 native 接口；任何未经批准的字段/迁移/索引都属于越界。
- 不做跨实例 session router/tie-break、跨实例 reattach、process-per-document actor（`ADR-G0-09` 的 HA 目标）；G1 C5 条目中的 session router 不在本 AIRR 范围。
- 不把 Redis 作为默认租约后端，不新建第二套 lease 服务，不让 Hub 成为租约权威或授权源。
- 不提供只读副本启动形态；未来只读副本必须有独立的显式启动门，不能由调用方传 `writable:false` 绕过守卫。
- 不改共享契约、不新增公共 RPC、不向浏览器下发 epoch；不勾 G1 Gate，不宣称多用户/HA/生产 SLA。

### 1.5 与 C7 的边界

- C7（`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`）解决的是 `/ipc` 断线后同一已验证主体在 grace 内重接**同一逻辑 session/file**；它只在同一 MS 实例内工作，不提供跨实例路由，也不提供跨实例单写者。
- C7 的 reconnect token 是会话连续性辅助凭证，**不是** lease 或 fencing token；它不能代替 epoch，也不能授权写。
- C7 在 drain 时释放本地写租约；C5 实现后，drain 也必须放弃外部租约，reattach 必须重新 acquire（新 epoch），不得继承旧 epoch 作为授权。此为 C5 实施要求，未实现/未测试。
- C7 的 canary 证据（C7-A/C7-B/T3b）不构成 C5 证据；C7 通过不改变 `MS_INSTANCE_COUNT=1` 的部署限制。C5 仍 **BLOCKED**。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | briefcase 事务、保存、几何变更事件 | `BriefcaseTxns`、`saveChanges`、`onCommitted`/`onModelGeometryChanged` 标准 API | 现有 vendored 源；不改 | **复用**；C5 不新增第二套事务/事件，不绕过工具生命周期 |
| luban-cad/packages/editor | 直改命令生命周期与写门禁接缝 | `EditWriteGuard` DI 钩子（设计 §9.1） | 当前包；不改 | **复用接缝**；C5 只在门禁后追加 lease/epoch 检查，不改 editor 导出 |
| luban-cad/packages/viewer | IPC/连接/前端展示 | 现有 viewer 连接层 | 当前包；不改 | **不适用/不改**；epoch 只在服务端内部，不下发客户端 |
| luban-cad/packages/shared | 跨仓契约 | `LubanFeatureRpcInterface`/`LubanIpcInterface`/`LubanRpcInterface`；`interfaceVersion` 1.85.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0 | 冻结；本 AIRR 不改 | **不变**；若 C5 后续需要 shared 字段，必须 `CONTRACT-CHANGE-BOARD.md` 登记 + ADR + 版本 bump + 双端同发布 |
| <私有 backend 仓>/modeling-server | 会话/写租约/部署守卫/briefcase manifest/OpLog/FeatureOp/直改/推送 | `SessionRegistry`、`WriteLease`、deployment guard、config、FeatureService、直改门禁、briefcase 记录 | 私有实现未读取；设计 §6.6/§9.2 描述模块角色 | **实现**（未来、需批准）；复用现有模块，不新建第二套会话/租约状态机 |
| <私有 backend 仓>/webhook-agent | baseline 生成/上传 | 现有 WA 流程 | — | **不适用**；WA 不是 lease 权威，不改；baseline 仍按既有 webhook-agent 路径 |
| imodel-native | 几何内核/native addon | — | — | **不适用**；无 native 改动、无 native 证据进入本 AIRR |
| imodelhub-services | 数据面/changeset/checkpoint/briefcase/locks | 官方 REST 语义（公开 API specs） | 现有；不改 | **只读/数据面语义不变**；Hub 不是 lease 权威；无新端点/表/迁移；lease 故障与 Hub 故障分离测试 |
| 官方 clients/BisSchemas | REST DTO/BIS schema | 官方 clients/BisSchemas | — | **不适用**；无 DTO/schema 变更 |
| DanQing/参考项目 | 渲染/参考实现 | — | — | **不适用**；C5 与渲染无关，无 Onshape/live 对照 |

### 2.1 能力关联

- **C5**：本文档；外部 lease/fencing 的唯一设计输入。
- **C7**：会话重连（已单独批准、默认 off、有 canary）；只是同实例会话连续性，不是 C5，不解除 C5 BLOCKED（§1.5）。
- **SessionRegistry/WriteLease**：前者提供 session 身份/所有权/writable reservation；后者是进程内写互斥与本地镜像。C5 后外部租约是权威，本地 `WriteLease` 不得单独授予写权。
- **briefcase manifest**：记录服务端签发的 epoch；文件按 per-session 目录隔离；更高 epoch 必须新副本。
- **OpLog**：记录写者 author 与 epoch（作为追加字段/审计；不改 iModel schema）；undo 仍按现有 author 过滤。
- **Hub push**：`pushChanges` 在创建 changeset 前做 validate；Hub 的 changeset 冲突检测是最后兜底，不是授权；epoch 可写入 changeset 描述/appData 便于审计，但不作为 Hub 授权依据。
- **B3 ACL / B2.2 归因**：写门禁同时要求会话所有权、per-doc ACL、有效租约/epoch 与标准事务/审计（`ADR-G0-09` Proposed D-D）；**租约不是 ACL 的替代**，ACL 撤销/会话撤销仍独立生效。

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用（现状/设计） | 覆盖度 | 决策 | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 跨实例租约权威 | 设计 §6.6.1/§6.6.2 的 Postgres `doc_write_leases` 单行/文档 + 条件写 SQL | 设计完整；实现 0 | **扩展**（按设计实现私有 lease client/表/迁移） | 不新建第二套 lease 服务；Postgres 已在栈内（设计 §6.6.1），事务/条件更新可原子化、可审计/备份 | 现有 Postgres（PostgreSQL License）；不新增 |
| 本地写互斥/本地镜像 | `WriteLease`（稳定 docId、TTL、`assertHeld`、`holderSessionId`） | 单进程完整 | **复用 + 扩展**（加 epoch、beginOperation、外部租约适配） | 不复制锁实现；外部权威 + 本地镜像只保留一份 | 第一方代码 |
| 会话所有权/writable reservation | `SessionRegistry`、`SessionRecord`（principal、briefcases、lease、retained） | 完整 | **复用 + 扩展**（记录服务端 epoch、fenced 语义） | 不新建第二套会话状态机；fenced 与 C7 draining 状态对齐方式由 ADR 定 | 第一方代码 |
| 会话→租约键 | 稳定 `docId = iModelId`（设计 §6.6.1/§4.6） | 完整 | **复用** | 不用 per-session 文件 key；否则两个会话会持有“不同 key 的租约” | 第一方代码 |
| 启动 fail-closed 守卫 | 现有 deployment guard + config zod（设计 §6.6.7） | 已落地（单测） | **扩展**（实现后仅在 enforce 允许多实例，仍拒绝非法组合） | 不新建自动发现/旁路；部署层显式配置 | 第一方代码 |
| Postgres 访问/迁移 | 现有 Postgres/TypeORM/迁移纪律（Hub 现有；具体驱动由 ADR 定） | 工具链完整；lease 表未建 | **扩展**（additive 表 + 迁移 + 回滚；ADR 必填） | 不新建数据库/不引入新存储；lease 表独立 schema/数据库与最小权限角色 | 现有依赖（PostgreSQL License/MIT） |
| 时钟/TTL | DB `now()` 为唯一权威；MS 只安排续约 | 设计完整 | **复用设计**（TTL 30s、续约 TTL/3、validate 缓存 ≤2s、beginOperation 预算） | 不用客户端/进程时钟判断有效性；不默认引入 Redis | 第一方/现有 |
| 审计/可观测性 | 现有结构化日志/审计字段约定（设计 §6.5） | 部分；B7 v1 未覆盖 lease 事件（X-26） | **复用 + 扩展**（事件字段/指标）；持久 sink 由 ADR 定 | 不新建审计服务；不宣称 B7/合规审计 | 第一方 |
| 只读会话 | 现有只读打开/pull 路径 | 完整 | **复用** | 只读不取 lease、不产生行、不参与 fencing | 第一方 |
| Hub push 屏障 | 现有 `pushChanges` + Hub changeset 冲突检测 | 完整 | **复用 + 扩展**（validate 前屏障） | Hub 不是授权源；不新增 Hub API | 第一方/官方 API |
| 双实例测试夹具 | 现有隔离 compose/真实 Hub/native 与设计 §6.6.8 夹具 | 计划完整；未执行 | **复用**（独立 lease Postgres + 两个 MS 实例） | 不新造测试栈；lease 故障与 Hub 故障分离 | 第一方 |

**规则**：

1. **不新建第二套租约服务**。外部租约只有 Postgres 表 + MS 内部 client 一套；Redis 只在未来有实测吞吐证据时另立 ADR，不作为默认。
2. **不双权威**。enforce 下外部租约是权威，本地 `WriteLease` 只是镜像/快速检查；本地认为持有但外部 validate 失败时，必须 fail-closed。
3. **不把 lease 当 ACL**。写门禁顺序仍是认证 → 会话所有权 → per-doc ACL → lease/epoch → 标准事务/审计；任何一项失败都拒绝。
4. **复用现有迁移纪律**。lease 表为 additive，旧 MS 可忽略；不得复用 Hub 业务表或改 Hub schema。
5. **许可证**：不新增许可依赖；Postgres 连接/迁移使用现有栈内组件（具体驱动由 ADR 定）。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| modeling-server（私有） | 无公共契约变化；内部新增 lease client/配置/模块 | **未来**：additive `doc_write_leases` 表 + 迁移（ADR 批准后）；本 AIRR 不写 | 无 native；使用现有 briefcase/事务接缝 | 未来：单测 + 隔离 Postgres 集成 + 双实例真栈 LS-01..07 | 需 ADR + owner/ARB + LS 7/7；**本 AIRR 不授权发布** |
| shared（公共） | **不变**；`interfaceVersion` 1.85.0 / `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 保持 | 无 | 无 | 不跑（无改动） | 不发布 |
| web / viewer / editor（公共） | 无变化；epoch 不下发客户端 | 无 | 无 | 不跑（无改动） | 不发布 |
| itwinjs-core（vendored） | 不变；复用标准事务/事件 | 无 | 无 | 不跑（无改动） | 不发布；无需 P0-08 登记 |
| imodel-native | 不变 | 无 | 无 | 不跑 | 不发布 |
| imodelhub-services（Hub，私有） | **不变**：公共 REST DTO/权限/数据面语义不变；Hub 不是 lease 权威 | 无新表/迁移；lease 表不进 Hub 业务 schema | 无 | Hub 读/数据面回归按既有基线；C5 只做只读依赖 | 不发布 Hub |
| webhook-agent（私有） | 不变 | 无 | 无 | 不跑（无改动） | 不发布 |
| DanQing/参考项目 | 不适用 | 无 | 无 | 不跑 | 不发布 |

- **版本兼容矩阵**：`shared` 1.85.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0、iModel schema/params 均不变；C5 配置为 MS 内部（默认 `off`），旧客户端/旧 MS 无感知。lease 表为 additive，旧 MS 忽略。
- **配对 PR**：未来只有私有 MS 实现 PR（+ 私有 ADR/迁移/测试）+ 公共文档状态更新；**无 shared/backend/web 配对发布**。若未来需要 shared 字段，必须先在 `CONTRACT-CHANGE-BOARD.md` 登记并走 ADR/双端发布，不能在本 AIRR 下直接改。
- **发布顺序**：C5 ADR（Proposed → 批准）→ 私有 MS 实现（默认 off）→ 隔离 Postgres 集成 + 双实例 LS-01..07 → owner/ARB 评审 → 部署 canary/回滚演练 → 才讨论发布；Hub/shared/web 不在该序列中。
- **Hub 数据面语义**：Hub 继续提供 changesets/checkpoints/briefcases/locks 的官方语义；C5 不新增 Hub 调用，不把 lease 状态写入 changeset/Named Version/checkpoint 元数据作为授权；Hub 故障与 lease DB 故障在 LS-03/LS-04 中分离验证。
- **部署面**：lease 表使用独立数据库/schema 与最小权限角色（不与 Hub 业务表混用）；生产是否使用独立 Postgres 实例由 ADR 决定；LS 夹具使用独立实例以隔离故障域。

---

## 5. 数据/事务/安全

### 5.1 数据事实源与租约键

- **模型事实源不变**：iModel/BIS + feature `params` 是模型事实源；briefcase 是本地工作副本；lease 表只回答“谁是当前写者”，不是模型数据、不是 changeset、不是授权记录。
- **租约键**：`doc_id` 是服务端派生的稳定文档 id（G1 head 为 `iModelId`，设计 §6.6.1），**不得**使用 per-session 文件 key 或客户端提交的任意 id；同一 iModel 的多个 Part Studio 共享一个文档级租约（C5 是文档级单写者）。
- **epoch**：fencing token，不是模型版本；只由 lease 服务在 acquire 时递增，客户端/前端不得提交或覆盖。服务端把 epoch 写入 `SessionRecord.lease`、briefcase manifest、OpLog/审计；浏览器只看到 holder/过期时间，不得到可提交的 epoch。
- **user/session**：`user_id` 来自已验证主体（不得由客户端指定）；`session_id` 是 MS 服务端会话标识，不由客户端提交；`instance_id` 是 MS 实例标识，仅用于审计/定位，不作为唯一 fencing 依据。
- **briefcase 绑定**：`ADR-G0-03`（Proposed）要求租约带 user/session/briefcase。设计 §6.6.1 的表没有 `briefcase_id`；本 AIRR 将其列为 ADR 必须裁决项（§5.11）：要么加 nullable `briefcase_id` 审计字段，要么在 `SessionRecord`/manifest 中记录 session→briefcase 绑定并审计。不得在未裁决前擅自扩表。

### 5.2 表与约束（设计名；不是迁移代码）

```text
doc_write_leases(
  doc_id        text primary key,     -- 服务端稳定文档 id（G1 head: iModelId）
  epoch         bigint not null,      -- 单调递增；只有 acquire 递增
  session_id    text not null,        -- MS 服务端会话
  user_id       text not null,        -- 已验证主体（显示/审计）
  instance_id   text not null,        -- MS 实例（审计/定位）
  expires_at    timestamptz not null, -- 数据库时钟
  updated_at    timestamptz not null
)
```

- **唯一约束**：`doc_id` 主键 = 每文档最多一行 = 数据库层面的单写者。
- ADR 可评估追加 `CHECK (epoch > 0)` 与显式 NOT NULL/长度约束；具体类型/索引/权限由 ADR/迁移定，不得在本 AIRR 下直接改表。
- 不需要为 acquire/renew/validate 增加额外索引（主键点查）；`expires_at` 索引只在运维观测确实需要时添加，不得用于 TTL 删除（见上条保留规则）。
- **保留**：行是 epoch 高水位（high-water mark），**不得按 TTL 删除或重置**；release 只改 `expires_at`。若未来要做清理，必须引入独立的高水位/tombstone 设计并走 ADR，否则下一次 acquire 会从 1 重新发号，破坏 fencing。
- **权限**：lease 表使用独立数据库/schema 与最小权限角色；MS 只有该表的读写权限，不接触 Hub 业务表；凭据走现有密钥/环境注入，不写日志、不进入公共仓。

### 5.3 acquire / renew / validate / release（设计 §6.6.2 语义）

> 以下 SQL 是**设计参考**，不是迁移/实现代码；参数化、事务边界、超时与索引由 ADR/实现定稿。

**Acquire**：在**同一事务**内先 (a) 同 holder 续期，再 (b) 插入/过期夺取；两步都 0 行 = `LeaseConflict`。

```sql
-- (a) 同一 holder 且租约仍有效：只续期，epoch 不变
UPDATE doc_write_leases
   SET expires_at = now() + $5::interval,
       updated_at = now()
 WHERE doc_id = $1
   AND session_id = $2
   AND expires_at > now()
RETURNING epoch, expires_at;

-- (b) 无人有效持有（插入）或原租约已过期（夺取）：新 epoch
INSERT INTO doc_write_leases
  (doc_id, epoch, session_id, user_id, instance_id, expires_at, updated_at)
VALUES ($1, 1, $2, $3, $4, now() + $5::interval, now())
ON CONFLICT (doc_id) DO UPDATE
   SET epoch = doc_write_leases.epoch + 1,
       session_id = EXCLUDED.session_id,
       user_id = EXCLUDED.user_id,
       instance_id = EXCLUDED.instance_id,
       expires_at = EXCLUDED.expires_at,
       updated_at = now()
 WHERE doc_write_leases.expires_at <= now()
RETURNING epoch, expires_at;
```

- 同一 session 的租约**已过期**时走 (b)，epoch+1：连续持有被中断过，按“新 grant”处理，本地文件须经 §5.4 的 epoch 检查。
- 竞争只由单条条件写决定；败者读取 holder 仅用于显示，**不返回可提交的 epoch**。
- acquire 返回的 epoch 是服务端权威；调用方若本地记录不同，必须按 §5.4 处理，不得沿用本地值。
- acquire (a) 不信任客户端：`session_id` 由服务端会话注册表提供，`user_id` 必须与已验证主体一致；若发现 session 的 user 绑定变化，必须拒绝/重建 session，不得靠续租继承旧持有者。
- 设计使用事务时间 `now()`；release 与并发 acquire 重叠时，先开始的 acquire 事务使用较早的事务时间，可能判定“尚未释放”而失败，重试即可。若 ADR 决定改用 statement-time `clock_timestamp()` 以满足更严格的“释放后立即夺取”语义，必须同步修改设计与本 AIRR 的测试断言，不得静默偏离。

**Renew**：

```sql
UPDATE doc_write_leases
   SET expires_at = now() + $4::interval,
       updated_at = now()
 WHERE doc_id = $1
   AND session_id = $2
   AND epoch = $3
   AND expires_at > now()
RETURNING epoch;
```

0 行 = `Fenced`；立即停止写、abandon 在途事务；不得重试旧 epoch。

**Validate**：读取 `epoch + session_id + expires_at`，要求 epoch/session 匹配且 `expires_at > now() + safety_margin`（设计建议 2s）；数据库时钟是唯一权威；MS 只用返回的 `expires_at` 安排续约，不用本地时钟判断有效性。validate 结果可缓存 ≤2s，超窗必须回源；validate 不是 ACL。

**Release**：

```sql
UPDATE doc_write_leases
   SET expires_at = now(),
       updated_at = now()
 WHERE doc_id = $1
   AND session_id = $2
   AND epoch = $3
RETURNING epoch;
```

- 匹配时 `expires_at=now()`，行/epoch 保留；旧 holder 立即不能再 renew；新 holder 的下一次 acquire 立即成功且 epoch+1。
- 不匹配（旧/错 epoch）为静默 no-op（已 fenced）。
- release 成功后调用方必须清空本地镜像并停止续约，不得继续用旧 epoch 写。

**beginOperation/endOperation（设计 §6.6.4）**：长操作开始时把 `expires_at` 延长到 `now() + budget + margin(10s)`，默认 budget 60s、上限 120s，只允许当前 epoch 持有者；操作结束恢复基础 TTL；条件更新失败即 `Fenced`。具体 SQL 形状由 ADR/实现定稿，不得改变“只有当前 holder 能延长”的语义。

### 5.4 epoch 与本地文件隔离

1. epoch 只由 acquire 递增；release 不重置、不删除行；MS 重启/数据库重启不重置（行持久化）。
2. `SessionRecord.lease.epoch`、briefcase manifest、OpLog/审计中的 epoch 必须来自服务端响应；前端/客户端不得提交。
3. **本地文件记录的 epoch < 当前租约 epoch** ⇒ 该文件不可复用、不可写；新 holder 必须下载新 briefcase（或从 checkpoint 重建），绝不复用旧文件；per-session 目录仍保留，B 不触碰 A 的目录。
4. **本地文件记录的 epoch > 当前租约 epoch**（如 lease DB 恢复/回退）⇒ fail-closed：隔离该 briefcase、拒绝写、人工处置；不得把旧文件“降级”给新租约使用。
5. **本地文件没有 epoch**（旧数据/迁移前）⇒ enforce 下视为未知，不得假设为 0；必须走新副本/从 checkpoint 重建，或在 ADR 批准的迁移中补齐。
6. 同一 session 的过期重入走 (b) 时 epoch+1，同样触发第 3 条：连续持有已中断，需要新副本。

### 5.5 写/推送屏障与租约丢失

- **写入口**（设计 §6.6.5）：FeatureOp、直改写门禁、`saveChanges`、`pullChanges`、`abandonChanges`、`pushChanges` 先检查本地镜像 epoch，再做（或复用 ≤2s 的）validate；任何 `Fenced` 都拒绝新写、`dropOwner` 活跃编辑命令、abandon 活动事务、把 briefcase 标只读/隔离；**不自动 push/pull/删除**，dirty 文件保留。
- **push 屏障**：`pushChanges` 在创建 changeset 前 validate；失败 409 `Fenced`，不 push，本地 dirty 保留；用户恢复租约后可再推。changeset 描述/appData 可带 epoch 便于审计，Hub 不把它当授权（`§6.6.5`）。
- **残余窗口**：validate 后到 Hub 创建 changeset 之间无法与 Hub 做分布式事务；这是登记残余风险（设计 §10 问题 13），由 Hub changeset 冲突检测/审计兜底；不得宣称“推送零竞态”。
- **fenced 后的半成品**：`txn.end("abandon")`，不写半成品；若 native 操作已无法中断，则停止后续操作并 fence；由于新 holder 使用新副本，旧内存中的未提交修改不会进入新 holder 的文件。不得自动保存/推送/删除旧文件。
- **只读 session**：不取写 lease、不参与 fencing；其 checkpoint/只读文件仍按 per-session 规则。

### 5.6 TTL、续约与预算

| 参数 | 设计值（§6.6.4） | 规则/状态 |
|---|---|---|
| 基础 TTL | 30s | DB `expires_at` 为准；未实测 |
| 后台续约 | TTL/3（10s） | 独立定时器/通道，不排在 IPC 每连接队列后；必须测事件循环饥饿/延迟 |
| `beginOperation` 预算 | 默认 60s，上限 120s | 延长到 budget + margin(10s)；只允许当前 epoch holder |
| 写前 validate 缓存 | ≤ safety_margin（2s） | 超窗回源；不得用客户端时间 |
| validate 安全边际 | 2s | `expires_at > now()+2s` |
| op 结束 | 恢复基础 TTL | `endOperation` 条件更新；失败即 fenced |

- 客户端 10s renew 仅作兼容提示；生产续约由 MS 后台完成（设计 §4.6）。
- 续约失败/epoch 被抢：立即 fenced；abandon 事务；不写半成品、不 push、不删除 dirty。
- TTL 与 30s 本地租约保持一致；任何修改（更短/更长）必须重新评估 LS-01/02/06 的交接/时钟断言。

### 5.7 多实例启动守卫（当前事实与目标）

**当前事实（已实现，唯一 C5 相关代码）**：

- `EXTERNAL_LEASE_MODE=off|shadow|enforce`，默认 `off`；`MS_INSTANCE_COUNT` 默认 1。
- `MS_INSTANCE_COUNT>1` 或 `EXTERNAL_LEASE_MODE!=off` ⇒ 在 `initializeBackend`/`IModelHost.startup` 前 `startup refused` + `exit(1)`；不打开文档、不服务客户端；native 模块静态导入但宿主未启动。
- 函数不接受 `writable:false`；运行时多余属性也不生效（单测覆盖）。
- 检测是**部署层显式配置**，不是自动发现：没有共享存储无法可靠发现动态副本；部署必须 `replicas=1`/单宿主进程并设置 `MS_INSTANCE_COUNT=1`。
- 证据：`deploymentGuard.test.ts` 4 例 + `config.test.ts` 默认/边界；C7 canary 的真实启动路径拒绝（设计 §6.6.7、P1-STATUS §8.2、AIRR-C7 §7.2）。**这些不是外部 lease 功能证据。**

**目标（Proposed，需 ADR/实现）**：

- `off`：仅本地内存租约；只能单实例可写；`MS_INSTANCE_COUNT>1` 拒绝。
- `shadow`：只读观察外部租约（读当前行/比较本地 epoch，记录 would-conflict/would-fence），**不写 lease 表、不改变写准入**；仍只能单实例可写（因为写仍由本地租约决定）。
- `enforce`：外部租约为权威；允许多实例（`MS_INSTANCE_COUNT>1`）；启动必须显式配置 lease DB 并做连通/表结构预检，预检失败拒绝可写启动（当前 MS 没有只读启动形态；运行中的 lease DB 故障按 A6 让读继续、写 503）。未来若要“lease DB 不可达仍只读启动”，必须另设显式只读启动门，需另设计。
- `MS_INSTANCE_COUNT` 在 enforce 下不是正确性前提（正确性由 lease 表保证），但仍作为部署声明用于审计/告警；不得让运维误以为“设为 1 就安全”（off/shadow 下实际副本数仍是运维责任）。
- 未来只读副本必须有独立、显式的启动门；不得由调用方传 `writable:false` 绕过。

### 5.8 数据库恢复 / epoch 回退 fail-closed

- **检测点**：启动时和首次 validate/写前检查时，比较 lease 行 epoch 与本地 `SessionRecord.lease.epoch`/briefcase manifest 记录的 epoch。
- **DB epoch < 本地记录** ⇒ `EpochRegression`：拒绝写、隔离全部在途 briefcase、记录审计、人工处置；不得从 0 重新发号，不得自动删除/重建 lease 表。
- **lease 表缺失/不可读/被回滚到空** ⇒ 与回退同等处理：停止可写启动（或全部写 fail-closed），隔离在途 briefcase，人工恢复。
- 没有本地副本的文档无法用本地记录比较，因此 **lease DB 恢复本身必须被视为运维级 fail-closed 事件**：停止所有 MS 写者、不自动恢复写入、由 ADR 定义的恢复流程（高水位/纪元基线/人工 re-issue）处置。仅恢复 Hub DB 不等于恢复 lease DB；两者不得混淆。
- `EXTERNAL_LEASE_MODE=off` 回退时也必须有单实例约束；回退不是“删除 lease 表/重置 epoch”的同义词。
- 该流程与 DR/RPO 相关，但 C5 不宣称 DR 达标；lease DB 的备份/PITR/恢复演练是 ADR 与 DR 计划的输入。

### 5.9 审计、指标与权限边界

- **审计字段**（每次 acquire/renew/release/conflict/fenced/validate-fail）：事件类型、`docId`、epoch、user、session、instance、原因、`expiresAt`、DB 时间/结果；**不含 token、cookie、JWT、连接串**。
- **指标**：租约等待时长、冲突/409 次数、fenced 次数、dirty 文件数、lease DB 错误率/延迟、续约失败数。
- **审计持久化**：现有 B7 v1 只覆盖 authz shadow decision（X-26），**不覆盖** lease 事件；C5 不得宣称合规审计/WORM。ADR 必须指定 sink（结构化日志/审计表/后续 B7 扩展）或在实施前登记例外。
- **权限**：lease DB 最小权限；MS 内部调用无公共端点；不向浏览器暴露 lease 读写；SQL 参数化；docId 服务端派生；日志脱敏。
- **租约不是授权**：ACL 撤销、会话撤销、B1.2c 的复验窗口仍独立生效；持有 lease 不得延长已被撤销的访问权。B3.1d 写强制默认 off；C5 不改变该默认，也不在 C5 中宣称 per-doc ACL 已强制；发布前必须按 B3 状态单独评估。
- **租户**：本 AIRR 不引入 `tenantId`/RLS；B10 未完成前不以 `tenantId` 做租约/授权判断（X-22）；跨租户问题不在 C5 范围。

### 5.10 事务边界

- lease 操作使用**独立的 lease DB 事务**，不与 iModel/briefcase 事务做分布式事务；顺序为：认证/会话 → ACL 写门禁 → acquire（提交）→ 打开/写入 briefcase → 写前 validate → `saveChanges`/`pushChanges` 前 validate → release（关闭/drain）。
- acquire 事务提交后才打开可写 briefcase；不得在持有 lease DB 行锁时做 native 下载/重建/大操作。
- 崩溃：lease 的有效期按 TTL 到期（行保留为 epoch 高水位）；新 holder 以更高 epoch 获取并下载新副本；不自动接管旧内存/旧文件。
- 释放：正常关闭/drain 时按 epoch 匹配 release；异常崩溃则 TTL 回收。不得用“删除行”代替 release。

### 5.11 实施前必须裁决（ADR/评审项）

1. **ADR 本体**：编号、表/迁移/回滚、lease client 接口、部署拓扑、DR/恢复流程；未批准不得写代码。
2. **时钟语义**：acquire/release 使用 `now()`（事务时间）还是 `clock_timestamp()`（语句时间）；以 LS-01 交接断言为准，选定后同步修改设计/测试。
3. **shadow 语义**：只读观察（不写 lease 表、不改变写准入）是否足够；shadow 是否只允许单实例可写。
4. **briefcase 绑定**：`ADR-G0-03` 要求 user/session/briefcase；决定加 `briefcase_id` 字段还是在 session/manifest 中记录（不得未裁决先扩表）。
5. **审计 sink**：B7 v1 未覆盖 lease 事件；确定落地形式，或在实施前登记例外。
6. **lease DB 拓扑/恢复**：独立实例 vs 独立数据库/schema；备份/PITR 与恢复后的 epoch 处理。
7. **超时/连接池/重试**：acquire/renew/validate 的 statement timeout、连接池大小、未知结果是否重试（默认不盲重试）。
8. **instance_id 与混合版本发布**：生成规则、滚动升级时旧 MS 与新 MS 的共存约束、enforce 开启前的排空顺序。

---

## 6. 性能与容量

### 6.1 设计参数（不是实测承诺）

| 项 | 设计值/建议 | 状态 |
|---|---|---|
| 基础 TTL | 30s | 设计值，未压测 |
| 后台续约 | 10s（TTL/3） | 设计值；需测事件循环/网络抖动 |
| validate 缓存 | ≤2s | 设计值；需测写放大/误判 |
| `beginOperation` | 60s 默认/120s 上限 + 10s margin | 设计值；需测长操作续约 |
| 每活跃写文档 renew QPS | 约 0.1/s（10s 一次） | 算术推导，未实测 |
| 每活跃写文档 validate QPS | ≤0.5/s（2s 缓存最坏情况） | 算术上界，未实测 |

### 6.2 QPS/容量（明确为未测算术）

- 单文档：acquire/release 为事件驱动（打开/关闭/接管），稳态只有 renew（0.1/s）与写前 validate（缓存命中时远低于 0.5/s）。
- 示例上界：1,000 个同时活跃写文档 ⇒ 约 100 renew/s + 最坏 ≤500 validate/s；这是**算术上界，不是容量承诺**。实际值取决于写频率、缓存命中、DB 延迟与连接池。
- 表大小：每文档一行（不含已删除文档的清理；行不得按 TTL 删除），规模随文档数线性；不存储 briefcase 内容。
- 不承诺 p95/p99；LS/基准测试前不得对外引用性能数字。

### 6.3 索引、锁争用与超时

- **索引**：`doc_id` 主键点查；不需要额外索引。`expires_at` 索引仅在观测/排障需要时添加，不能用于 TTL 删除；避免为写路径增加无谓索引。
- **锁争用**：同一文档的 acquire/renew/release 串行在单行锁上；不同文档互不阻塞；事务保持短小，不在事务内做 native/网络大操作。跨实例的同文档竞争只在 acquire 时发生，败者快速 409。
- **超时**：acquire/renew/validate 必须有 statement timeout（具体值 ADR 定，须 < TTL 且能在故障时 fail-closed）；连接池独立且有限；超时/未知结果不得盲重试；写请求宁可 503 也不降级。
- **连接池**：lease DB 使用独立连接池/角色，避免与 Hub 业务查询互相拖垮；池耗尽时写 fail-closed。若与 Hub 共用 Postgres 实例，需单独评估争用；LS 夹具使用独立实例。
- **事件循环**：后台续约不能依赖 IPC 每连接队列；native 长操作/GC 停顿可能使续约延迟，必须用 LS-06/长操作测试测量；TTL 内无法续约即 fenced 是可接受的安全失败。
- **渲染**：无变化。

### 6.4 测量计划（未执行）

- 隔离 Postgres 基准：单文档/多文档 acquire/renew/validate/release 延迟与错误率；连接池大小与超时。
- 双实例 LS 期间记录：冲突率、fenced 次数、续约延迟、事件循环延迟、DB 锁等待。
- 规模：按可达文档数（至少 1k/10k 行）测点查与写入；不把本 AIRR 的算术上界当结果。
- 未测前：不承诺 SLA/p95/容量，不在发布说明/状态文档写性能结论。

---

## 7. 测试证据

### 7.1 当前状态

> **C5 未实现；本 AIRR 为 docs-only。没有运行任何 C5 单测/集成/双实例测试；LS-01..07 全部 BLOCKED。**

| 项 | 结果 |
|---|---|
| C5 lease client/表/迁移 | **未实现**（无代码、无迁移、无配置） |
| C5 单元测试 | **未编写/未运行** |
| C5 隔离 Postgres 集成 | **未运行** |
| C5 双实例真栈 | **未运行** |
| 既有守卫单测（非 C5 功能证据） | `deploymentGuard.test.ts` 4 例 + `config.test.ts` 默认/边界；真实启动路径 `MS_INSTANCE_COUNT=2`/`EXTERNAL_LEASE_MODE=enforce` 在 `IModelHost.startup` 前拒绝（设计 §6.6.7、P1-STATUS §8.2、AIRR-C7 §7.2） |
| known-red | 无（没有 C5 测试可红；不得把守卫单测当 lease 通过） |

### 7.2 双实例夹具（计划，设计 §6.6.8）

1. 隔离 compose 项目（独立网络/卷/端口）：Hub 使用自己的 Postgres；**lease 使用独立的 Postgres 实例/数据库（只放 lease 表）**，避免“lease 故障”与“Hub/整栈故障”混淆。
2. 两个 MS 实例（不同端口/不同 `instance_id`、`MS_INSTANCE_COUNT=2`、同一 lease DB）；前提是 `EXTERNAL_LEASE_MODE=enforce` 已真正实现并解除单实例守卫——**当前构建会拒绝该形态，故本计划 BLOCKED**。
3. 同一 Hub/Azurite/baseline；两个独立主体 A/B；两个浏览器/WS 客户端；真实 native briefcase。
4. 每用例记录：两端 WS/IPC 日志、DB `doc_write_leases` 行（doc/epoch/holder/expires_at）、Hub changeset 列表、本地 briefcase mtime/hash、审计事件；证据脱敏归档私有仓，公开侧只留结论。
5. 故障注入**仅**暂停/拒绝独立 lease DB 或 lease 通道（Hub/对象存储仍健康）、网络分区、DB 时钟偏移（事务内 `SET LOCAL` 模拟）、杀实例、重复 renew、push 竞态；`workers=1`，避免限流误伤。

### 7.3 LS-01..07（逐项计划；全部 BLOCKED）

#### LS-01 — 两实例同时 acquire 同一文档

- **前置**：双 MS 实例、独立 lease DB、同一 docId、A/B 两个主体与客户端。
- **步骤**：A、B 同时发写打开/acquire；随后 A 释放，B 立即 acquire。
- **断言**：恰好一个 201/ok，另一个 409 `DocumentLocked`；DB 只有一行；epoch 恰递增一次。**交接**：A 匹配 release 后 `expires_at=now()`；B 的下一次 acquire（新事务）**立即**成功且 epoch+1（不等待 30s TTL）；A 旧 epoch 的 renew 0 行/`Fenced`。
- **故障注入**：无（基础竞争）；可加重复并发 acquire 观察单赢家。
- **证据**：两端日志、DB 行、Hub changesets（应无新增）、文件 hash/mtime。
- **状态**：**BLOCKED（未运行）**。

#### LS-02 — 旧 holder renew/写入

- **前置**：A 先持有；让 A 的租约过期或被 B 以更高 epoch 夺取。
- **步骤**：A 继续 renew + 尝试写；另测 A 主动 release 后 A 自己 renew。
- **断言**：A renew 返回 `Fenced`；写入口 409；无事务提交、无新 changeset；A 的文件保留但标只读/隔离。**释放断言**：A release 后 A 的 renew 也 0 行（必须重新 acquire 得到新 epoch）；B 不被 A 的旧行阻塞。
- **故障注入**：重复 renew、旧 epoch 重放。
- **证据**：renew 返回、写入口响应、changeset 数、A 文件只读标记。
- **状态**：**BLOCKED（未运行）**。

#### LS-03 — 续租失败后 push

- **前置**：A 持租约并有 dirty 编辑；Hub/DB 仍可用，只有 lease DB 可被暂停/拒绝。
- **步骤**：暂停/拒绝 lease DB，使 renew/validate 失败；A 调 push。
- **断言**：push 前 validate 拒绝；无新 changeset；本地 dirty 保留；恢复后 A 重新 acquire 才能推；Hub 读/其他只读不受影响（证明不是整栈故障）。
- **故障注入**：仅 lease DB 暂停/拒绝（不碰 Hub/Azurite）。
- **证据**：validate 错误、changeset 数、dirty 文件 hash、Hub 读响应。
- **状态**：**BLOCKED（未运行）**。

#### LS-04 — lease 服务不可用

- **前置**：Hub 与对象存储正常；只停 lease Postgres 或断到 lease DB 的网络。
- **步骤**：尝试新写/acquire/push；打开只读会话；恢复 lease DB。
- **断言**：新写/acquire/push 503 fail-closed；只读会话仍可打开 checkpoint/读；不得回退本地租约；不得把 Hub 正常误报为 lease 故障；恢复后新 acquire 成功。
- **故障注入**：停 lease DB/断网（仅 lease 通道）。
- **证据**：503 响应、只读成功记录、无本地租约回退日志、Hub 正常响应。
- **状态**：**BLOCKED（未运行）**。

#### LS-05 — 新 holder 获得更高 epoch

- **前置**：A 的旧 briefcase 文件存在；B 取得更高 epoch 后打开。
- **步骤**：B acquire 并打开同一 docId；检查 B 的文件来源与 A 目录。
- **断言**：B 必须下载新 briefcase/从 checkpoint 重建；不复用 A 的文件；A 的文件目录不被 B 触碰；B 的 manifest epoch 等于服务端新 epoch。
- **故障注入**：可模拟 A 在旧文件上继续写并失败。
- **证据**：文件路径/hash、manifest epoch、目录访问日志。
- **状态**：**BLOCKED（未运行）**。

#### LS-06 — TTL 到期/时钟边界

- **前置**：A 持有租约；可在 DB 事务内用 `SET LOCAL` 模拟时钟前后 1s。
- **步骤**：让 `expires_at` 到期；DB 时钟前后各 1s 测试；并发 acquire。
- **断言**：到期后旧租约 validate 失败；新 acquire 成功且 epoch+1；安全边际内不误判；不因客户端时钟漂移误 fence/误续期。
- **故障注入**：DB 时钟偏移、重复 acquire。
- **证据**：DB 时间/expires_at、validate 结果、epoch 行。
- **状态**：**BLOCKED（未运行）**。

#### LS-07 — 只读会话不取 lease

- **前置**：同一 docId，两个只读会话（不同主体/客户端）。
- **步骤**：同时打开/读/拉取；尝试写入口。
- **断言**：不产生 lease 行；不参与 fencing；互不关闭；写入口仍 403（ACL/只读拒绝）。
- **故障注入**：无；可加 lease DB 故障下只读仍可读。
- **证据**：DB 行数、session 日志、写入口响应。
- **状态**：**BLOCKED（未运行）**。

### 7.4 测试层级计划

| 层级 | 内容 | 状态 |
|---|---|---|
| L1 单元 | guard/config 组合、epoch 比较、fenced 决策、validate 缓存窗口、manifest epoch 规则、release 语义的纯逻辑 | 未编写/未运行 |
| L2 集成（单 MS + 真实隔离 Postgres） | acquire/renew/validate/release SQL 语义；过期/接管/释放交接；条件写竞争；DB 不可达；未知结果；恢复模拟；不涉及 native | 未编写/未运行 |
| L3 真栈双实例 | LS-01..07：真实 Hub/Azurite/baseline + 两个 MS 实例 + 两个主体/客户端 + 真实 native briefcase + 故障注入 | 未运行；**BLOCKED** |
| StandaloneDb | 不适用：lease 不写 iModel；以 L2 隔离 Postgres + L3 真栈替代 | — |
| 视觉/性能 | 无 UI；性能按 §6.4 测量计划，未执行 | 未运行 |

### 7.5 失败注入与负路径（必须覆盖）

- lease DB 暂停/拒绝/网络分区（仅 lease 通道）；Hub/Azurite 保持健康。
- 条件写超时、未知结果、连接池耗尽；不得盲重试/降级本地租约。
- renew 0 行、旧 epoch 重放、重复 renew、release 后旧 holder 再 renew。
- 两实例同时 acquire、release→acquire 立即交接、并发 acquire。
- push 前 validate 失败、validate 后 push 前窗口（残余风险，观察不宣称零竞态）。
- DB 时钟 ±1s/漂移；TTL 边界；kill 实例后 TTL 回收。
- lease DB 恢复/epoch 回退/表缺失；本地 manifest epoch 高于/低于/缺失。
- 只读会话不取 lease；ACL/会话撤销仍拒绝写。
- 日志/审计脱敏：无 token/cookie/JWT/连接串。

### 7.6 退出标准

- LS-01..07 **7/7** 在隔离真栈通过，且有故障注入日志、DB 行断言、Hub changeset 计数、本地文件 hash/mtime。
- 否则 C5 保持未完成：`EXTERNAL_LEASE_MODE=off`，G1 不勾选，不宣称多实例/HA/多写者。
- 本 AIRR 不提供任何 LS 结果；不得把计划、守卫单测或 C7 canary 当作 LS 证据。

---

## 8. 回滚与发布

### 8.1 回滚方式

- **主回滚**：`EXTERNAL_LEASE_MODE=off` + 重启 MS；部署强制单实例（`MS_INSTANCE_COUNT=1`、`replicas=1`），恢复本地内存租约。
- 回滚前先 drain active session：abandon 活跃命令、关闭句柄、写 manifest；不得在开关切换瞬间让两个 session 同时持有同一文件。
- lease 的有效期按 TTL 到期；行保留（epoch 高水位），**不删除** lease 表/行；本地 briefcase 文件保留，dirty 不自动删除。
- 回退后不得以“回滚”为名继续多实例写入；off 不是多实例安全配置。

### 8.2 双写过渡（shadow → enforce）

- **shadow（Proposed）**：只读观察 lease 表/本地 epoch，记录 would-conflict/would-fence；**不写 lease 表、不改变写准入**；本地租约仍是唯一写准入；只允许单实例可写。当前构建对 shadow 也启动拒绝（未实现）。
- **enforce**：外部租约为权威；本地 `WriteLease` 为镜像。写路径要求本地镜像与外部 validate 同时满足；本地认为持有但外部失败 ⇒ fail-closed。任何情况下本地都不能单独授予写权。
- **切换**：先停止写/排空在途会话 → 切换配置/重启 → 再开放写；不得在切换瞬间保留旧 epoch 的写者。混合版本期（旧 MS 不识别 lease）必须保持单实例可写，且所有实例具备 C5 能力后才可开启 enforce。
- 不进行“分布式事务双写”：lease DB 与 briefcase 事务不做 2PC；external acquire 提交后再打开文件；崩溃按 TTL/恢复流程处理。
- **Undo/redo 与 HITL**：C5 不改变 undo/redo 所有权；fencing 失败时 abandon 在途事务并保留 dirty 文件，不自动提交；除破坏性表回滚（§8.3 的 HITL + ARB）外不新增 HITL 例外。

### 8.3 表保留与迁移回滚

- `doc_write_leases` 行**长期保留**；release 只改 `expires_at`；不得按 TTL 清理/重置 epoch。若未来需要清理，必须引入高水位/tombstone 设计并走 ADR。
- **迁移回滚首选“保留表 + 回退代码”**：旧 MS 忽略表；表保留可避免 epoch 丢失。不要默认 `DROP TABLE`。
- **破坏性回滚（drop/重建表）**：必须 HITL + ARB 批准；所有本地 manifest 记录的 epoch 将失效，必须隔离全部在途 briefcase 并人工处置；不得自动从 0 发号。破坏性操作按 P0-10 登记。
- 迁移本身为 additive（新表）；无 iModel schema 迁移、无旧数据 fixture 需求；但必须验证旧 MS 在表存在时正常启动/写入（off 模式忽略表）与回退后正常。

### 8.4 发布门与状态

- **本 AIRR 不批准发布，也不构成 RC/发布证据。** 默认 `off`；`shadow`/`enforce` 在当前构建不可用。
- 未来发布前置（全部满足才可讨论）：ADR 批准（owner/ARB）、实现与单测/集成、LS-01..07 7/7 隔离真栈证据、部署 canary/回滚演练、审计 sink/DR 恢复决策、release owner 按发布流程执行。
- 产物 provenance：未来 MS 镜像/commit/digest 由发布流程记录；当前无构建/发布产物。
- 兼容窗口：`shared`/`LUBAN_IPC_INTERFACE_VERSION` 不变；旧客户端不受影响；旧 MS 与 lease 表共存（忽略）。滚动升级必须保证 enforce 开启前没有旧写者，off/shadow 期间只有单实例可写。

---

## 9. 评审结论

- 复用矩阵完成：**是**（§3；不新建第二套 lease 服务，复用现有 Postgres/TypeORM/`WriteLease`/`SessionRegistry`/deployment guard/Hub 数据面）
- 跨仓影响明确：**是**（§4；私有 MS 实现；Hub 只读/数据面语义不变；公共 shared 契约不变）
- P0 例外已登记：**否/不需要新增**。X-06（单进程 30s 内存租约）仍 open；C5 是其退出路径，但本 AIRR 不关闭它，也不新增例外。
- ADR：**需要（Proposed；尚未落盘、未编号、未批准）**。理由：新增 Postgres lease 表/迁移、外部 lease 接口/后端选型、跨实例 epoch/fencing 与恢复语义；按 P0-04、设计 §6.6.8/§9.3。
- Owner 签字：**________（待签；本 AIRR 不构成批准）**
- ARB 签字：**________（待签；ADR 审批时）**
- 结论：**Proposed（未批准）**

**P0-04 gate：批准前不写任何代码/迁移/配置/测试。**

- 本 AIRR 不声明 C5 完成；**本 AIRR 覆盖的 external lease/fencing** 的完成需要 LS-01..07 **7/7** 隔离真栈证据 + 故障注入 + DB 行断言；G1 C5 条目中的 session router/tie-break 不在本 AIRR，不据此宣称 C5 全部完成。
- 当前事实保持：`EXTERNAL_LEASE_MODE=off`、`MS_INSTANCE_COUNT=1`；`shadow`/`enforce` 启动拒绝；LS-01..07 **BLOCKED**。
- 不宣称多实例安全、HA、多写者、生产 SLA；不勾 G1 Gate（0/15），不改变 G0 NO-GO。
- C7 会话重连（已单独批准、默认 off、有 canary）**不是** C5，也不解除 C5 BLOCKED。
- 待裁决事项（§5.11）未解决前，即使 owner 原则同意方向，也不得进入实现：ADR、时钟语义、shadow 语义、briefcase 绑定、审计 sink、lease DB 拓扑/恢复、超时/连接池、instance_id/混合版本发布。
