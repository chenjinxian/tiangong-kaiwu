# Stage 1A 入口决策包（2026-12）

> 状态：**STRICT GATE / Owner 2026-12-01 执行方案 A；Owner 2026-12-02 D26/D27 批准本地/LAN 范围与推荐决策包（含 gate-only commit/push 授权）。Stage 1A 仍未启动。N6 按 owner 澄清转未来 backend（当前 SolveSpace），N7/GPL、本地/LAN 全栈、schema/BIS/config/cursor/N10 实现与签字仍须通过后才可进入 Stage 1。**
> 日期：2026-12-01
> 目的：在 K1/S9 owner 方向已批准、真实本机 Hub core pull/push 已过的基础上，
> 明确 Stage 1A 能否启动、以什么例外启动，以及哪些门禁必须保持关闭。
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`、`STAGE-0-DECISION-REGISTER-2026-12.md`、
> K1/S9 决策包、N7 audit、S6 inventory。

## 1. 当前满足项

- EDE/BIS：S1–S9 temp 证据；S2 端口 decision；S3/S7/S8 **real-geometry
  PARTIAL/PASS**（真 sketch/extrude/native BRep/FeatureDrives/EDE；product
  pre-EDE L2/config/cursor/cycle seam BLOCKED）；**FeatureGraphPrecheck 18/18
  已接线 FeatureService，deny 零写（314 tests）**；**cursor/Final 会话级首切片
  已做**（feature-id cursor/Final 哨兵、树前缀、cursor 期间全写/preview 拒绝、
  零写/零 warm；RPC/持久化/edit-at-cursor 未做）；**config container 方案 A 首片
  已做**（独立 LubanConfig、single active、inactive 写拒绝、config-scoped cache、
  A1 级联+audit，12/12）；**overlay 求值（FeatureEngine/N9/preview/group/tree/
  config epoch）与 direct-edit/editor/IPC 文档级拒绝已实现/验证**（config 40/40；
  direct gate 100/100）；BriefcaseDb/HubMock 7/7 已补（schema import、只读零写、
  legacy 不迁移、half/future fail-closed、push/pull/reopen、pull epoch 失效）；
  隔离真实本地 Hub config e2e 64/64、config 写 lease/ACL/version/window/rebuild
  编排、stableId P0/tree DTO 1.87.0 已验证；显式 LubanCAD 1.0.3 stableId 与 FederationGuid 回填迁移已验证；
  PartStudioMigration legacy-source stableId 合成/undo e2e、literal cache key、
  durable rebuild marker、MS transport/session/ACL 变体仍 OPEN；**EDE plan-aware/body writeback 首 slice 已做**（`FeaturePlan`/`executeFeaturePlan`
  + EDE plan guard，覆盖 updateParams/suppress/sketchConstraint；34/34）；
  S6 **pull pre-apply 只读探测 + push merge-pull 入站预探测已实现**；**push
  TOCTOU 已关闭**（core `beforeApplyChangesets` 下载后/apply 前固定 target 复查，
  产品比对预探测 target，不等即 fail-closed；core 修改登记 §0.1）；S6 负例矩阵
  7 入口 × 5 状态，另闭合 createAssembly/saveChanges/SolidModeling 逐方法/
  读路径零写/#5 rename；createAssembly 已加强制单写租约 + `doc.write`
  ACL/PEP（enforce 下 fail-closed，默认 off）；**后续闭合**：#4/#5/#17/#18/#19 all-state、#25 18/18、#10 undo/redo、
  #11 open 不升级、#20 auto-push 稳定码、#21 migration 门、#23 cache epoch；
  前端五类 DOC_VERSION 拒绝单元覆盖、auto-push 终态不重试。**真实栈 E2E
  （2026-12-02，隔离栈）PASS（scoped）**：v1 legacy 后端 47/47（FeatureOp/
  preview/group、PartStudio、direct-edit、saveChanges、pushChanges、
  createAssembly、undo/redo 稳定拒绝；briefcase SHA/Hub head/txn/只读 DB
  快照零写）、current 控制组 apply/preview/save/tree 正向、前端 Playwright
  2/2；**v2 93/93**：真实 remote changesets 验证 benign inbound 应用与
  positive push（index 3→4、parentId 正确）、legacy inbound 拒绝、missing/
  higher/unknown/invalid 精确状态拒绝且零写；createAssembly ACL enforce：
  admin 允许、非成员 403 零写、Editor 撤权后拒绝、default-off 不变。
  local-sink（`closeIModel`/重开前关闭/`finalizeSession`）已单源化
  abandon-before-close（6/6 真实 StandaloneDb；Hub push 结构性未测）。
  **`DOC_VERSION_MISMATCH` inbound 已由 R13 服务端本地版本预检可达（unit/
  HubMock；真实栈 MISMATCH fixture 未跑）；ARB/schema freeze 未签字**；S6
  测试/harness 已随 gate-only 第一批提交
  （public `a72bb2e…`、private `2d740b5…`），D27 第二批已提交（public `339d7824` / private `f9a097e`）。
  全 suite 286 files/3312 pass/1 expected/24 skip、tsc 0 错。
  D27 第二批已实现/验证：config 容器方案 A 首片（独立 LubanConfig、单一 active、
  inactive 写拒绝、config-scoped cache、A1 级联+audit，12/12）；N10
  `LUBAN_SOLVER_PROFILE` 以 `single-user`/`local-lan` 编码 D27 阈值并接入
  queue/runtime；N9-01 读 miss 零写指标、N9-02 跨 scope 多源冷重建 fail-closed。
  config overlay 被 FeatureEngine/N9 消费、direct-edit/editor/IPC 文档级拒绝、
  配置 pull epoch 失效、BriefcaseDb/HubMock 7/7、隔离真实本地 Hub config e2e
  64/64、config 写 lease/ACL/version/window/rebuild 编排、stableId P0/tree DTO
  1.87.0 已验证；显式 LubanCAD 1.0.3 stableId 与回填迁移已验证；PartStudioMigration
  legacy-source stableId 合成/undo e2e、literal per-config cache key、durable
  rebuild marker、MS transport/session/ACL 变体与 ARB schema freeze 仍 OPEN。第三批已提交（public `aab9b2bba1` / private `154a777`）；本批已提交（public `1affe65267` / private `448092c`）。
  S5 local rebase + HubMock + **真实本机 Hub core pull/push PASS**（briefcase
  6/7，cs1/cs2，duplicate/attribution）；client lock semantics PASS；**new-source
  product default lock path PASS**（baseline→download→no NoLocking→
  ServerBasedLocks→exclusive/conflict/release；manifest `4a66492f...`）；lease API/
  human-vs-service attribution 仍 open，不允许 G1 residual 延后。
- Native：N1/N3/N5/N11 PASS；N4 枚举契约 PASS（59/417 matrix + 47/152
  conflict/redundant，failed IDs 全一致；handle ≥0x4000 根因已修）；N9 temp
  envelope + 产品 solved-cache；N10 benchtop + tenant queue/config（产品租户
  身份未接）；N8 worker 栈 **334/334（18 文件）**（真 slvs child、ready timeout、heartbeat
  watchdog、pool、restart）+ **产品 SolverClient/Runtime/读路径 overlay 已接**
  （写面默认 worker、无 in-process 回退、静态 `SlvsSolver` 从 SketchSolve 移除）；
  N2 in-process FAIL → Slvs 进程隔离强制；**硬化 D**：worker disconnect/SIGTERM
  自停、ready identity 握手（mismatch/missing fail-closed；file-content
  SHA-256 attestation 经 `LUBAN_SLVS_NODE_SHA256` opt-in 强制）、pool failed 后
  backoff 重建、白名单稳定码诊断。
  **N8 原生（Windows）**：Job Object create/assign/close + `KILL_ON_JOB_CLOSE`
  （真 child 12/12；win32 生产 required fail-closed）、`solveWithSlvsAsync`
  让事件循环在求解期间存活、solve-phase 心跳带 job/token/elapsed；host 有界
  liveness watchdog；取消为抢占式（终止 worker/Job Object/进程组）；dispatch
  token 防旧 worker/跨租户误投。**N8 原生
  （Linux，Docker 实测）**：进程组 + child `PR_SET_PDEATHSIG(SIGKILL)` +
  parent-PID 校验，required fail-closed；Linux-only 真实测试 10/10（parent-crash/
  grandchild/hard-timeout），缺 addon CI 硬断言失败。**N8 安全/发布后续闭合**：cgroup v2 opt-in 配额 + cgroup.kill 子树 + required fail-closed；pidfd leader 固定 + start-time fallback；binding file-content SHA-256 attestation；securityCapabilities probe；Linux 完整 slvs/job_object 构建、Windows provenance、Linux 原生镜像、完整 TS 运行时镜像、compose/K8s 语法与安全姿态、runtime-image CI、addon 可复现、SBOM/sign scaffolding（无 keys）。**后续闭合**：pidfd/start-time 必需 + pidfd-less fallback 不杀未验证/复用 PGID、**WSL2 Linux Docker 真路径 containment 实跑 PASS**（changed/unknown starttime、pidfd:false、PDEATHSIG、hard timeout、cgroup required、seccomp）、binding file-content SHA-256 attestation。**OPEN：cgroup delegation/生产配置（systemd/K8s）、parent-crash 无 cgroup 时孙进程、生产 seccomp/LSM policy proof、memory/runtime attestation、remote CI/registry/signing keys/SBOM actual、cluster apply、multi-arch、container geometry parity、native 线程内挂起仅 hard
  timeout 兜底、WSL2 非生产 host、N10 Hub tenantId fail-closed**。
  arbitrary geometry/independent solver/产品集成不宣称。
- N7：artifact inventory/SBOM/gate 原型 10/10；**真实 artifact 3/3 FAIL**
  （GPL `slvs.node`、无 notice/source offer/SBOM/signature/attestation）。
- Owner directions：K1 方案 A、S9 方案 A（**Owner+ARB approved 2026-12-01，
  owner acting as ARB**；不是冻结/实现授权）。
- S6 product inventory：34 入口完成；产品 gate 已部分实现并有负例（7 入口 × 5
  状态 + createAssembly/saveChanges/direct-edit/read 零写），**未全闭**。

## 1.1 Owner 严格指令（2026-12-01，覆盖前案）

Owner 明确要求：**所有这些必须严格把关才能进入 Stage 1，不允许跳过，不允许
延后。** 因此：

- **撤销**开发-only Stage 1A、N7/GPL 仅开发/no release 的例外；**N6 按 owner
  2026-12-01 澄清转未来 backend（当前 SolveSpace，未来自研）**。
- K1/S9 的 owner+ARB 方向仍有效，但不构成 Stage 1 入口；N7/GPL/真实 Hub
  产品默认 lock/lease/attribution/schema/legal 全部必须先关闭。
- S6 产品 gate、S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle seams 等 Stage 1
  工作项不得以“先进入 Stage 1 再做”为由绕过 0b Gate；real geometry 已测，但
  0b Gate 必须先完整通过。
- 在 0b Gate 严格通过前，不启动 Stage 1A、不写产品代码、不发布、不提交新代码。

## 2. 严格门禁 vs 开发-only 入口

### 方案 A — 严格等待（安全但慢）

Stage 1A 暂不启动，直到：
- K1/S9 ARB approval 已取得（2026-12-01）；schema/BIS mapping/freeze 仍待关；
- N6 已按 owner 澄清转未来 backend（ShengMo 未研发；当前 SolveSpace SaaS-only）；
- N7/GPL 有 Legal/Release 结论且 artifact 不再 stop-ship；
- S6 产品 gate、S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle seams 作为
  Stage 1 工作 — 但按严格门禁，这些实现本身需要 Stage 1 启动，形成循环；
  需要 owner 明确“Stage 1A 实现期内允许的 gate 工作”。

### 方案 B — 开发-only Stage 1A（推荐，若目标是先做架构闭环）

入口条件：
1. Owner/ARB 签字：K1 方案 A、S9 方案 A（语义对象/cleanup A1；最终 BIS 基类/
   几何映射留 schema ADR）。
2. N6 ShengMo 为未来 backend（当前 SolveSpace）；Stage 1A 只用 Slvs SaaS
   plugin（进程隔离）和 stub；不得宣称 on-prem/default。
3. N7/GPL：Stage 1A 仅开发/隔离环境，不发布、不打包 on-prem/默认产物；Slvs
   必须是独立 C-ABI plugin，不得进入 `imodeljs.node`/Delivery root；Legal
   在首次发布前签字；当前 artifact stop-ship 保持。
4. 真实 Hub：接受本机 iModelHub core pull/push 作为 Stage 0b 环境等价证据；
   产品默认 lock/lease/生产 OAuth 不得作 G1 residual，不得宣称生产锁/多用户。
5. S6 产品 gate、S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle seams（real
   geometry 已测）作为 Stage 1A 首批工作项，必须在 1A 出口前完成；不得以
   “未完成”进入 1B。
6. 证据已从临时工作区转存仓外受控证据库 `stage0-20261201`；schema/port/ABI
   冻结按 ARB 决定（可 Stage 1A 内 additive 演进，但需 ADR）。

**允许**：Stage 1A 开发、隔离环境验证、文档/ADR/测试。
**禁止**：任何 release/publish/云部署；on-prem/默认产物；GPL 进入核心/客户端；
宣称 schema/port/ABI 已冻结；宣称 N7/生产 Hub 已通过。

### 方案 C — 最小解耦（如果 owner 不接受 GPL 风险）

Stage 1A 只用 stub backend（无 Slvs）做身份/图/端口/undo/cache 垂直切片；
solver 语义验证延后。避免 GPL，但 solver 路线无法并行验证。

## 3. 推荐

**Owner 2026-12-01 执行方案 A**：授权 0b 内 gate-only 产品实现（S6/S3/S7/S8/
N8/N9/N10/NoLocking；AIRR/ADR/回滚/失败判据），不做功能广度、不发布、不云、
不 on-prem/default。**Stage 1A 仍未启动**，直到 0b Gate 其余项严格通过。
N6 转未来 backend（ShengMo 未研发；当前 SolveSpace SaaS-only），不作当前入口证据。

### 3.1 严格门禁状态（2026-12-01）

- **已关闭/已推进**：K1/S9 plan A（Owner+ARB）；N4 枚举契约；client lock
  semantics；new-source product default lock path；S6 pull pre-apply 探测、
  push merge-pull 入站预探测 + **TOCTOU 关闭**（core hook §0.1）；S6 7 入口 ×
  5 状态负例 + createAssembly/saveChanges/SolidModeling 逐方法/读路径零写/
  rename；L2 FeaturePlan first slice（updateParams/suppress/sketchConstraint，
  34/34）+ warm-order deny 零写；**cursor/Final 会话级首切片**；N8 worker 栈
  Windows 360 pass/10 skip + **产品集成 A/B/C** + **Windows Job Object/异步
  solve**（真 child 12/12）+ **Linux 进程组/PDEATHSIG**（Docker 实测 10/10，
  缺 addon CI 硬失败）+ **Linux 完整 slvs/job_object 构建、Windows 本地产物
  含两 addon+provenance、Linux 原生镜像、CI native gate**；N9 solved-cache +
  **全路径预认证核心/预检** +
  **strict readers（无 params 回退）**；N10 tenant queue/config 已入 runtime。
- **未关闭**：N7/GPL real artifact + Legal/Release L1–L8；lease/TTL、
  `userCreated`/human-vs-service、生产 OAuth；checkpoint 路径未同等级 e2e；
  部分 S6 34 入口 UNKNOWN、前端 E2E 负例、createAssembly enforce 条件/
  identity 兜底；
  S3/S7/S8 config container、其余 op 迁移、edit/preview-at-cursor、cursor
  RPC/持久化、config-scoped cache、EDE 意外回调 session-fatal 策略；**N8
  cgroup 内存配额、pidfd/PID 复用、parent-crash 孙进程、自定义 entry arming、
  seccomp/LSM、完整 TS 运行时镜像已本地构建并通过 health + 真实 solver/containment smoke（未发布）、CI 未远端执行、GPL/signing/
  SBOM 发布未解、memory/runtime attestation、native 线程内挂起仅 hard timeout
  兜底（solve-phase liveness watchdog、抢占式取消、dispatch token 已闭合）**；**N9 post-op body/projection 预测已实现（PIERCE/边/面在
  updateParams/updateSketchConstraint/updateSketch/updateVariables 下按新几何
  成功）；仍 fail-closed：直接源 suppress、delete/reorder order-flip/undo-redo
  改体、被编辑草图即引用草图、多源/多目标/booleanBodies、冷缓存等；**EDE
  guard 已覆盖所有写 op 的 save**；rebuild 两阶段已实现（Phase A shadow、
  Phase B 单事务写状态/体、guard 下零特征求值）；group 累积预检、pull/import neutral guard、
  stale-certification TOCTOU 已实现；预测/实算一致性 guard 已实现（提交前 source/terminal/规范化
  entries 哈希，偏差零写）；group 成员逐个比对、缓存原子发布、跨 scope ready cache、group 回滚
  修复已实现；group updateVariables/suppress-with-body 显式永久限制
  （`GROUP_UNSUPPORTED`，零 solver/零写）、group 微窗口加强
  （`PRECERT_STALE` 零写）、FeatureService + direct-edit + IPC `saveChanges` +
  editor lifecycle neutral window 已闭合、cross-scope 无 ready cache 改
  `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` 显式 fail-closed、跨 briefcase memo
  无泄漏；undo/redo 七入口与 save-on-close 已纳入窗口策略；createAssembly
  第二写管道与 editor startCommand/requestFinish override 已纳入窗口守卫；
  OPEN：group 单成员 apply 内 txn 交错仅部分可检、其他 native/in-process
  finish、读路径瞬态独占（owner/ARB 政策）、cross-scope 多源 body
  warn-and-skip、read-miss 持久化（owner 未决）**；
  **N10 阈值与部署保证 Hub tenantId（D25：
  缺失 fail-closed、不 fallback）**；S2/D19/S9 schema/BIS/port freeze；证据
  长期存储/owner 策略。
- **结构性冲突（已由 owner 方案 A 解除入口障碍，但门禁未关）**：Owner 已授权
  0b 内 gate-only 产品实现（AIRR/ADR/回滚），上述产品代码工作可继续；但所有
  门禁仍须严格通过后才可进入 Stage 1。**当前 NO-GO。**

## 4. 签字状态

> 文档指针：schema/BIS 1.0.2 方向的冻结依据/ARB 未决项见
> [`ADR-G2-12-schema-bis-freeze-local-lan.md`](./ADR-G2-12-schema-bis-freeze-local-lan.md)；
> N7/GPL 内部使用 vs LAN 交付的 Proposed 分析见
> [`N7-GPL-INTERNAL-USE-POSITION-2026-12.md`](./N7-GPL-INTERNAL-USE-POSITION-2026-12.md)。
> 两者均不改变本文签字状态，也不构成 Stage 1 入口。

- K1/S9：Owner+ARB 方向有效，但**不构成 Stage 1 入口**；schema/BIS 映射/0b
  证据仍须完整。
- N6 ShengMo：**FUTURE / NOT STARTED（owner 2026-12-01）**——ShengMo 尚未
  研发；当前 SolveSpace 源码，未来自研替换；无 evidence pack；当前仅
  SolveSpace SaaS-only，on-prem/default 禁止；N6 不再是当前入口，转未来
  backend milestone（切换前须 API/ABI/线程/确定性/5×19/许可/构建/conformance）。
- N7/GPL（**Owner D26：本地/LAN 范围**）：不发布、不对外分发；若局域网交付
  构成 GPL 的 distribution，则 notice/source offer 等义务仍由 Legal 判定并
  执行。生产 registry/SBOM/signature/attestation 是未来发布门，不是 Stage 1
  入口证据；开发-only 例外仍不恢复。
- 真实 Hub（**Owner D26：本地/LAN 范围**）：core pull/push/EDE indirect 已过；
  client lock semantics PASS；**new-source product default lock path PASS**
  （baseline→download→ServerBasedLocks→exclusive/conflict/release）；Phase 1
  单写者/多只读口径下，本地 Hub 无 lease API 不单独构成 Stage 1 阻断；仍需
  本地会话隔离、ACL、单写租约、审计归因（人工/服务可区分时）、checkpoint
  回读与备份/恢复。生产 OAuth/OIDC、lease TTL/fencing、公网多写不纳入 Stage 1。
  **Solver tenant 身份是入口阻塞**：本地 Hub 当前 `/auth/me` 无 tenantId；D25 要求
  缺失 fail-closed，正确行为是求解全部 `SOLVER_TENANT_UNAVAILABLE`。在 Hub tenant
  claim 或服务端 allowlist 映射（显式、默认关闭、无客户端/iTwin/user fallback）
  经 Owner/ARB/Security 批准并部署前，本地/LAN solver 不可用。
  本地/LAN 隔离栈证据 **55 PASS/0 FAIL/3 UNKNOWN**：LAN IP/容器视角、双用户
  ACL/PEP、会话隔离、单写租约冲突/交接、checkpoint 回读、在线备份 + 隔离恢复
  PASS；第二物理机、checkpoint REST download、deny audit 为 UNKNOWN；Owner D27
  已接受 3 UNKNOWN 作为冻结证据（第二物理机环境限制、checkpoint storage+open
  回读、deny audit 例外）。
- 证据受控存储：repo 外 local controlled store `stage0-20261201`（INDEX 68/68，
  SHA-256 `F377A71B…7B74`，含 final9 全量与 D27 config/N10/N9 实现验证）；
  长期外部存储策略仍待 owner 确认。

## 5. Stage 1 入口（严格，D26 本地/LAN 口径）

**入口**：0b Gate 全部通过；S1–S9/K1/N1–N11 证据；本地/LAN Hub 等价证据
（会话/ACL/单写租约/checkpoint/备份恢复）关闭；N7/GPL 按内部使用/分发事实
由 Legal 判定；owner/ARB/legal 签字；schema/port/ABI 冻结；无“开发-only/
延后/跳过”例外。生产云/公网/registry/K8s 集群/多架构/生产 OAuth 不作为
Stage 1 入口证据，转未来发布里程碑。**当前未满足，Stage 1A 不启动。**

**出口（未来）**：S1-01/02/02b/03–06、S1-07 代表子集、S1-08 负例；S6 产品
gate 在 RPC/service/direct-edit/pull/push/import/model 入口实现并有负例；
S3/S7/S8 产品 pre-EDE L2/config/cursor/cycle seams（real geometry 已测但
product BLOCKED）；N8 production、N9-N10 product 均须在 0b 关闭（严格指令
不得另计或延后）。N4 枚举契约已关闭；arbitrary geometry/independent solver/
产品集成仍不宣称。

## 6. 不宣称

- 不宣称 Stage 1A 已批准或可进入；当前严格执行 0b Gate，Stage 1A 不启动。
- 不宣称 K1/S9 是 schema/port/ABI 冻结或实现授权（ARB 已批准 plan A）；不宣称
  N7 已通过、ShengMo 已实现、GPL 合规或可发布。
- 不改变 G0/G1/G2/G3；不替代 owner/ARB/法务签字。
