# ADR-MAP-02：GeometryService 进程拓扑、artifact 与 revision（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05，按独立红队复核修订版）；
> ARB 为 owner-acting（非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05（草案）；2026-12-05（Owner 批准）
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D3/D22、
> MAP-I8/I26）、ADR-MAP-01、ADR-G0-09（进程模型）、ADR-G2-06（进程隔离与
> solved envelope）、ADR-G2-08（cache/undo 边界）、WP-04A/07/11/18。
> 影响面：modeling-server 宿主、GeometryService 进程池、EvalRequest/
> ArtifactManifest 协议、Query 解析边界、artifact store/GC、snapshot 读、
> 预览通道、changeset 体积预算。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **当前 MS 单进程持有 briefcase、写租约、EDE 与 ACIS native kernel。**
   求值直接读写 briefcase body；拓扑引用解析需要当前 body 在同进程。
2. **native 崩溃曾越过 JS finalize（2026-11-29 事故类别）**；libslvs 进程内
   探针大面积 abort；**进程边界是唯一可靠的崩溃隔离**（ADR-G2-06 §1.2）。
   worker threads 无法隔离 native abort/SEH。
3. **求值与文档会话耦合**：没有“输入 artifact”抽象；cache 是进程本地；
   pattern/mirror 有隐藏 cache 读；EDE 在 save-time 仍执行部分写。
4. **revision 未定义**：changeset id 在会话内不够（有未提交事务），OpLog/
   journal 序号在 push 后不够（rebase）。snapshot-consistent 读没有 token。
5. **预览已经是跨界传输**：FeaturePreviewGeometryDto 把序列化 BRep 交给
   TileRpc 动态图形，零写、不入 tile cache。这条通道不需要也不应被“架构
   升级”改坏。
6. **物化有爆炸风险**：若每次重建把所有 body 写回，changeset/blob 会膨胀；
   需要脏端口物化 + 内容去重 + 字节预算。

## 2. 决策

### 2.1 进程拓扑：同机 GS 进程池 + MS 拥有 briefcase/writeback

- **主选**：同机 GeometryService 进程池；MS 保留 briefcase、写租约、BIS
  writeback、EDE 适配、查询解析。
- **角色必须分开**：(a) 唯一可写 MS（文档会话/租约/写回）；(b) GS kernel
  worker（纯函数几何求值）；(c) 专用 Slvs worker（ADR-G2-06 要求独立进程，
  不得并入通用 GS worker）；(d) 未来 per-document actor（ADR-G0-09 的 C5/C7
  前提另行满足，不由 GS 池替代）。GS 进程池是无状态求值资源，**不是**文档
  actor 的实现，也不绕过任何 actor/GPL 约束。
- **GS 是纯函数式求值器**：输入 = 参数 + 已解析引用 + 输入 artifact，输出 =
  新 artifact + provenance + OpResult。**GS 不持 briefcase handle、不回调、
  不依赖文档会话生命周期。**
- **崩溃隔离复用既有 solver worker 模式**：typed IPC、watchdog/heartbeat、
  结构化 crash receipt、重启退避；kernel 崩溃只杀一个 worker，op 标 fault
  并保留 last-healthy。
- **迁移顺序**：先 in-MS 模块（同接口、纯重构，强制第一步），再进程池
  （仅 transport 变化）。**明确拒绝 worker-threads-only 作为崩溃隔离。**
- **全远程服务只作 scale-out 备选**；协议保持 transport-agnostic。
- 若需要 in-process 预览快速通道，必须是 Owner 批准的显式例外（会重新打开
  交互路径的 SEH 爆炸半径），默认不开启。

### 2.2 EvalRequest / ArtifactManifest 协议

```text
EvalRequest {
  opPlan, materializedParams,
  sourceToken { changesetId, journalSeq, sessionId, branchId },
  command { opId, baseRevision, groupId, actor },
  config, queryResolutionDigest,
  resolvedRefs,                 // MS 在 sourceToken 锚点解析后的文档/会话级 PersistentRef[]
  resolvedAnchorBindings,       // [{queryHash,nodeId,refs,diagnostics}]：锚点节点→refs 的对号绑定（见 ADR-MAP-06）
  resolutionDiagnostics,
  inputArtifactLocators,        // 内容寻址 locator
  topologyIdMaps,               // 每个输入 artifact 的拓扑 id-map snapshot
  evalEnvelope { kernelId/version, solverId/version,
                 kernelTolerance, kernelSeed,
                 solverLengthTolerance, solverAngleTolerance, solverSeed,
                 modelingToleranceDigest,
                 paramsVersion, definitionVersion }
}
→ GS 在 GeometryContext 内执行（per-op savepoint）
ArtifactManifest {
  sourceToken, command, config, queryResolutionDigest,   // 回显供写回校验
  outputArtifacts[],            // locator + logical OutputRef{featureId,portId,outputRevision}
  topologyIdMaps,               // 每个输出 revision 的 id-map snapshot
  entityProvenance,             // created/modified/consumed/creatorOpId/split side/instanceName
  opResult, receipts, diagnostics
}
→ MS 在写回事务内重查当前 token + 写租约 + resolution digest，
  一致才写回（只写脏端口）；不一致则拒绝该响应、零写入。
```

- **解析边界（关键）**：MS 只解析**文档/会话锚点级**引用（外部 body/草图/
  平面/mate connector 等）。**op 计划内部产生的查询**（`qCreatedBy`、
  `qSplitBy`、`trackThroughMerge`、依赖同一计划内前一个 op 生成的实体）由
  **GS 在自己被下发的 GeometryContext/id-map 上求值**，不回调 MS——这些实体
  在 MS 解析时根本不存在。替代方案：MS 把多 op 计划拆成逐 op 请求并自行
  编排；但默认走 GS 内求值。**验收必须含“同一计划内 op2 查询 op1 产出”的
  双 op 用例**（证明无回调且指向正确）。
- **锚点绑定（关键，混合 MS/GS 查询树）**：QuerySpec 的每个节点有稳定的
  版本化 `nodeId`/canonical path；MS 下发的不是扁平 `resolvedRefs`，而是
  **`resolvedAnchorBindings[]{queryHash,nodeId,refs,diagnostics}`**，使 GS 能把
  注入 refs 对号到对应的锚点子查询。`queryResolutionDigest` 由 queryHash 全集 +
  每个 binding 的 refs/diagnostics 计算，覆盖 binding 结构与内容，供写回一致性
  校验。没有 nodeId/binding 的混合查询树一律 fail-closed（见 ADR-MAP-06）。
- **stale-base 防护（关键）**：请求/回执都携带 sourceToken、command
  （opId/baseRevision/groupId/actor）、config、queryResolutionDigest；MS 在
  写回事务内重查**当前** token、写租约与 resolution digest，一致才写回；
  任何一项不一致即拒绝该响应、零写入。慢 GS 结果不得覆盖更新的会话状态。
- **per-output-revision topology id-map snapshot 是硬交付**（kernel 拓扑 id
  只在写出后存在），依赖 WP-04/04A 的身份服务先行。

### 2.3 artifact store 与物化

- **内容寻址 store（CAS）**，后端为 Hub 对象存储（开发用 Azurite/本地文件
  CAS，同一 locator 接口）。hash 只做完整性/去重/缓存键；**BIS 中
  `OutputRef.outputRevision` 仍是逻辑身份**，hash 不替代身份。
- **iModel geometry stream 只是当前 head 的物化投影**，不是 artifact store。
- **GC**：按可达 output revision 引用计数 + pin（Named Version/checkpoint
  可达即 pin）；orphan 清理沿用 owner 审批 + 证据先例；默认拒绝跨租户去重。
- **物化防爆**：每个**逻辑** operation group 只写回**脏端口**，但允许一个
  逻辑组/一张 receipt 包含**多个物理事务**（含 EDE indirect writes，沿用
  ADR-G0-10/ADR-G2-08，**不改成“一组=一个 EditTxn”**）；未变端口不重新
  物化；内容 hash 去重避免重建风暴撑爆 blob store；**AT-12 增加
  bytes-per-changeset 预算**。
- **预览通道兼容性（限定承诺）**：仅承诺 **TileRpc 通道/DTO 传输兼容**；
  求值迁到 GS 后，预览的生产路径变为 GS→MS 预览适配器，必须显式实现并测试：
  源 revision 与 sourceToken 一致、零写、不依赖 EDE/port graph、延迟有预算。
  不得笼统宣称“预览路径完全不变”。

### 2.4 revision 定义

- **snapshot token = {changesetId, journalSeq, sessionId, branchId}**：
  - 持久层 = changeset id/index（push 后）；
  - 会话层 = 自上次 push 起的 command-journal 序号（依赖 MAP-D7 的
    opId/baseRevision envelope）；
  - `sessionId`/`branchId` 提供**唯一性标识**，**不提供时间序**。
- **token 不是全局单调**：`journalSeq` 只在**其所属 epoch（同一 session/branch
  且未被 rebase）内**可比较。**跨会话/跨分支**不能用裸序号比较大小，必须用
  **changeset 祖先关系 + branch/fencing 校验**；stale-base 判定按“同 epoch 的
  序号比较 + 跨 epoch 的 ancestry/fencing 校验”进行，绝不拿 `sessionId/branchId`
  当排序依据。
- **依赖顺序（修正）**：`journalSeq` 依赖 command journal，但完整 journal
  （WP-10）在 AG4。因此**必须在 WP-18/WP-11（AG3）之前先交付一个最小的、
  持久且单调递增的 journal sequence（含 opId/baseRevision，AG2 契约期），
  完整 journal 语义在 AG4 补齐**；否则 snapshot-token 验收推迟到 AG4。
- **journalSeq 的单调性（限 epoch 内）**：undo/redo/rebase 都不得回退序号
  （新事件以更大序号记录“撤销/重做/rebase”动作），保证 epoch 内 token 单调、
  可比较。
- **读一致性不是免费**：捕获 token 不等于 pin 住快照。读路径必须采用
  **MVCC/pinned read**（按 token 读固定版本）或 **recheck-and-retry**（读后
  重查 token，变化则重读），二者择一并写入契约。
- **cache key 用完整求值键**（沿用 MAP §6.6/ADR-G2-08）：params/definition/
  config/kernel/solver/tolerance/seed/**query-resolution digest**/revision；
  不得只用 `{token range, port}`。失效以 `{token range, port}` 为辅助索引，
  主键仍是完整求值键。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| in-MS 模块为终态 | 拒绝为终态（仅作迁移第一步） | native 崩溃仍杀宿主与全部会话 |
| worker threads in MS | 拒绝 | native abort/SEH 跨线程同样杀进程；只缓解事件循环 |
| **同机 GS 进程池 + 文档锚点解析/op 内查询 + CAS** | **采用** | 唯一可靠崩溃隔离；纯函数求值可缓存/重放；与现有 worker 模式一致 |
| GS 回调 briefcase | 拒绝 | 分布式重入、版本漂移、与单写租约死锁、破坏纯函数性 |
| 全远程服务 | 备选 | 网络 RTT 影响交互预览；部署/tenancy 复杂；仅 scale-out 需要 |
| BIS 内全量 content-addressed body | 拒绝 | changeset/checkpoint 爆炸；hash 不是身份；GC 困难 |

## 4. 后果

### 正面
- kernel 崩溃被限制在单个 worker；op fault + last-healthy，不再威胁宿主。
- 求值与文档会话解耦，可缓存、可重放、可水平扩展。
- snapshot 读有确定 token；changeset/blob 体积有预算。
- 预览通道保持兼容，交互回归风险可控（需实现并测试 GS→MS 预览适配器）。

### 负面/风险
- 多一跳 IPC + artifact 传输；需要 warm pool、输入 artifact 复用、优先级
  通道，p95 预算必须在 AG3 实测门槛后才能放 family。
- per-artifact topology id-map 是新的硬依赖；id-map 不保真就是 W4/SD-7 的
  静默改指风险，必须 fail-closed。
- 迁移期 in-MS 与进程池必须**同语义**，否则又形成第二执行权威。
- CAS 的 GC/pin/tenancy 是新运营面；误删可达 artifact 会破坏版本可读。

## 5. 迁移与回滚

1. 先 in-MS 模块实现同一 EvalRequest/ArtifactManifest 接口（不跨进程），
   验证语义与 conformance。
2. 再把同一接口跨进程化到 GS 进程池；transport 变化不改语义；灰度按
   feature family 切换，可回退 in-MS。
3. artifact store 先本地 CAS，后 Hub 对象存储；locator 接口不变。
4. 任一步失败：回退到上一稳定求值路径（同语义）；禁止引入第三套语义。
5. 迁移期禁止新 feature family；禁止冻结 schema/manifest/ports。

## 6. 验收

- GS 无回调、不持 briefcase handle（结构证据 + 运行证据）；MS、GS kernel
  worker、专用 Slvs worker、未来 document actor 角色分离；
- **同一计划内 op2 查询 op1 产出**（qCreatedBy/qSplitBy/trackThroughMerge）
  双 op 用例通过且无回调；
- **stale-base 拒绝**：会话在 GS 求值期间推进（新 op/undo/push/config 变化/
  租约交接）后到达的响应被写回事务拒绝、零写入；
- kernel 崩溃只杀 worker，op 标 fault 并保留 last-healthy，MS 不死；
- snapshot token 含 changesetId/journalSeq/sessionId/branchId；**epoch 内单调**，
  跨会话/分支用 changeset ancestry + fencing 校验（非裸序号比较）；
  读路径 MVCC/pinned 或 recheck-and-retry 之一有证据；最小单调 journal seq
  在 AG3 前交付（否则 token 验收推迟 AG4）；
- cache key 含完整求值键（params/definition/config/kernel/solver/tolerance/
  seed/query-resolution digest/revision）；
- 1k feature/5k constraint 的 p50/p95 与 bytes/changeset 预算实测；
- **预览**：TileRpc 通道/DTO 兼容 + GS→MS 预览适配器源 revision 一致、零写、
  延迟达标；
- artifact GC/pin/tenancy：可达 artifact 不被误删，orphan 清理有 owner
  审批与证据；
- 以上进 AT-08/12/24。

## 7. 不宣称

- 不宣称 GS 进程池/artifact store 已实现；不宣称崩溃隔离已覆盖所有 SEH
  类别（非 FP 类仍须 halt）；
- 不宣称 in-process 硬超时或 in-flight cancel 已实现；
- **Owner 批准不等于实现授权**：本 ADR 虽已获 Owner 批准，仍只允许接口/原型，
  不写产品写路径；
- 不宣称 Stage 1/G0/G1 关闭、生产/HA/多用户就绪。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（按独立红队复核修订版）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |

---

## 附录 A — `materializedParams` 归属（2026-12-07 Owner 裁决 RT-11 正式记录）

> 来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 RT-11；
> 实现级说明见 `ADR-MAP-19-geometry-service-2026-12-07.md` §4.2/§16。
> 本附录只消除 §2.2 wire 形状的歧义，不改变本 ADR 已批准的语义
> （token/command/config/digest 回显、MS 唯一写回、GS 纯函数、无 MS 回调）。

1. `materializedParams` **归 op 记录所有**，不是 `EvalRequest` 顶层字段，也不得作为
   untyped geometry/materialization bag。MS 在 dispatch 前把 feature params/表达式/
   变量 materialize 到 `GsOpPlan` 内的 op 记录；每个 op 的 materialized 字段由其
   shared 类型声明（当前为 canonical `ParamsEnvelope`：版本 + canonical JSON +
   `paramsDigest` + unknown-key policy）。GS 不评估表达式/变量/单位，不再 materialize。
2. `EvalRequest` 顶层携带 `materializedParams`（或任何未类型化 bag）一律 fail-closed。
3. `config` 继续放在 shared GS `CommandEnvelope` 作为回显；`idempotencyKey`/
   `payloadHash` 仍归 MS journal/receipt（ADR-MAP-19 §4.3），不进入 GS wire envelope。
4. 若未来某 op 需要新的 materialized 字段：additive 扩展该 op 类型 + shared 契约评审 +
   双方发布；不得加回顶层 `materializedParams`。
5. 本附录是文本记录，不构成 ARB 批准、实现授权、Security 批准或发布/Gate 证据。
