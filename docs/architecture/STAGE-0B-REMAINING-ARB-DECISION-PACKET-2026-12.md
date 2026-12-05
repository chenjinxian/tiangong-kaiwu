# Stage 0b 剩余 ARB 决策包（2026-12）

> 状态：**Owner 2026-12-02 D27 已批准推荐方向/本地阈值（本地/LAN 范围）；config 方案 A 首片 + overlay 求值 + direct-edit/editor/IPC 拒绝 + BriefcaseDb/HubMock 7/7、N10 `LUBAN_SOLVER_PROFILE` 编码 + missing-tenant 真实栈 94/94、N9-01/02 + R1/R2/R3/R5–R10 残余 writer guard 已实现并验证；gate-only 第一批、第二批已提交（public `339d7824` / private `f9a097e`），第三批已提交（public `aab9b2bba1` / private `154a777`）。本文仍是决策包，不替代 ARB schema 冻结、Legal 意见或其他签字；未进入 Stage 1、不是发布授权。**
> 日期：2026-12-01（状态更新 2026-12-02）
> 性质：供 Owner/ARB/Legal/Release 裁决的输入材料。本文本身 docs-only；gate-only
> 代码提交由 D27 授权并记录于 §6 与决策册。本文不预填批准、不预填日期/人名，
> 也不替代 AIRR/ADR/签字。
> 依据：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`（下称 ROUTE）、
> `STAGE-0-DECISION-REGISTER-2026-12.md`（D24/D25）、
> `STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md`（Stage 1A 入口包）、
> `ADR-G2-09/10/11`、`ADR-G2-05/06/08`、
> `S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`、
> `AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md`（gate-only AIRR）、
> `STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md`、
> `STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md`。
> 证据边界：只使用公开/脱敏事实；**不含私有仓路径、私有源码、密钥、native 构建证据、
> 客户数据或宿主路径**。已公开的 manifest SHA-256/计数可引用；临时证据目录不展开。

---

## 0. 本包怎么用

1. **只整理，不裁决。** 本文把 Stage 0b gate-only 实现后仍阻塞 Stage 1 的剩余事项
   变成逐项决策卡：问题、候选、推荐、失败判据、回滚、依赖、owner、关闭证据。
2. **不重开已批准方向。** Owner 已批准 K1/S9 方案 A（2026-12-01，owner acting as
   ARB）、D24 gate-only 实现、D25 cursor/N9/N10/N8 口径。本包只处理这些方向下
   **尚未决定/未冻结/未签字的实现与门禁细节**，不把“已批准方向”升级为“已完成”。
3. **区分 Owner 方向与 ARB 签字。** D27（2026-12-02）已批准本地/LAN 的
   config/cursor/N10/N9/证据/提交方向及 N10 阈值；其余推荐仍未批。没有
   ARB/Legal/Release 签字前，不得写进 Stage 1 入口判定、schema/port/ABI 冻结或
   发布记录；也不得把“方向已批”写成“已关闭”。
4. **不宣称 Stage 1。** 当前 0b Gate 仍 NO-GO；本文任何一项关闭都不单独构成
   Stage 1 入口。入口判定以 ROUTE/登记册的严格门禁与 §8 最小签字集为准。

### 0.1 当前事实基线（只读摘要）

- **已关闭/已推进（gate-only）**：
  - S6：`DocumentVersionGate` 纯策略核、schema 1.0.2 + 文档版本 store + 显式迁移、
    FeatureRpc/FeatureService/DirectEdit/Registry/push 接线；pull pre-apply 只读探测、
    push merge-pull 入站预探测、TOCTOU `beforeApplyChangesets` core 钩子；S6 负例矩阵
    与 34 入口 inventory 已建立。**真实栈 E2E（2026-12-02，隔离栈）PASS（scoped）**：
    v1 legacy 1.0.1 后端 47/47 拒绝且零写、current 1.0.2 控制组 apply/preview/save/
    tree 正向、前端 Playwright 2/2；**v2 93/93**：真实 remote changesets 验证
    benign inbound 应用、positive push（index 3→4、parentId 正确）、legacy inbound
    拒绝、missing/higher/unknown/invalid 精确状态拒绝且零写，createAssembly ACL
    enforce（admin 允许、非成员 403 零写、Editor 撤权后拒绝、default-off 不变）；
    local-sink 单源化（`closeIModel`/重开前关闭/`finalizeSession` abandon-before-close，
    6/6 真实 StandaloneDb）。**OPEN：`DOC_VERSION_MISMATCH` inbound 经 pull/push
    不可达（仅单测）；测试/harness 转提交（需 owner 授权）；ARB/schema freeze。**
  - N9：`LubanSolvedCache` 产品接线、read overlay + certification、strict readers
    （miss 抛 `SKETCH_SOLVE_NOT_CERTIFIED`，无 params 回退）、post-op body/projection
    预测、EDE save guard、rebuild 两阶段、group 累积预检、pull/import neutral guard、
    stale-certification TOCTOU、预测/实算一致性 guard、缓存原子发布、group 成员
    逐个预测/实算比对、跨 scope ready real-cache 终端；**后续闭合**：group
    `updateVariables`/suppress-with-body 显式永久限制（`GROUP_UNSUPPORTED`，任何
    成员预计算前拒绝，零 solver/零写）、group 预检微窗口（epoch + 成员提交前
    changeset/txn 连续性，外部 txn 注入即 `PRECERT_STALE` 零写）、pull/push/import
    neutral-guard 对 FeatureService、direct-edit、IPC `saveChanges` 与 editor
    lifecycle 写入口闭合（external window 内写/预览/rename/reparam/write-init
    拒绝，warm 冷重建 defer；`DirectEditWriteGate` 在命令体前 `PRECERT_STALE`
    零写；IPC/editor 由 `ExternalApplyWindowError`/`N9EditorAppHandler` 拒绝）、
    cross-scope 无 ready cache 改为 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED`
    显式 fail-closed（重建前零 solver/零写）、undo/redo 七入口与 save-on-close
    已纳入窗口策略（撤销零写拒绝；close abandon-before-close 不保存）、
    createAssembly 第二写管道与 editor startCommand/requestFinish override
    已纳入窗口守卫、跨 briefcase memo 审计无泄漏。**OPEN：group 单成员 apply 内
    txn 交错仅部分可检、其他 native/in-process finish、读路径瞬态独占
    （owner/ARB 政策）、cross-scope 多源 body warn-and-skip、read-miss 持久化
    （owner 未决）。**
  - N8：worker 栈（typed protocol/tenant queue/真实 slvs child/ready timeout/heartbeat/
    pool/restart/backoff/租户配置）、产品 SolverClient/Runtime/读路径 overlay（生产默认
    worker、无 in-process 回退）、Windows Job Object + `KILL_ON_JOB_CLOSE`、Linux 进程组 +
    `PR_SET_PDEATHSIG(SIGKILL)` + parent-PID 校验；**后续闭合**：cgroup v2 opt-in
    配额 + `cgroup.kill`、pidfd leader pinning、binding SHA-256 attestation、
    `securityCapabilities`、Linux 完整 native 构建、Windows provenance、Linux 原生/
    完整 TS 运行时镜像、compose/K8s、runtime-image CI、addon 可复现、SBOM/sign
    scaffolding；**后续闭合**：solve-phase liveness watchdog、抢占式 worker 终止
    取消、admitted-job dispatch token、pidfd/start-time 必需 + pidfd-less fallback
    不杀未验证/复用 PGID、**WSL2 Linux Docker 真路径 containment 实跑 PASS**、
    binding file-content SHA-256 attestation。**OPEN：cgroup delegation/生产配置
    （systemd/K8s）、parent-crash 无 cgroup 时孙进程、生产 seccomp/LSM policy
    proof、memory/runtime attestation、remote CI/registry/signing keys/SBOM
    actual、cluster apply、multi-arch、容器几何一致性、native 线程内挂起仅 hard
    timeout 兜底、WSL2 非生产 host、Hub tenantId 缺失 fail-closed 的部署保证。**
- **仍为 0b 未关项（D26 本地/LAN 口径）**：S6 测试/harness 转提交（需 owner
  授权）与 ARB/schema freeze；config container/BIS 基类/schema freeze（S3/S8/S9）；
  cursor/Final RPC/持久化/edit-at-cursor（S3/S7）；N10 阈值/公平性/本地容量；
  本地 Hub 会话/ACL/单写租约/审计归因/checkpoint 回读/备份恢复；N7/GPL 内部
  使用/分发法务判定；证据治理与 gate 实现提交；owner/ARB/legal 签字。
  **不作为 Stage 1 入口**（D26，转未来发布里程碑）：生产云/公网、生产 OAuth/
  OIDC、lease TTL/fencing、registry/K8s 集群/多架构/远端 CI/签名 SBOM/
  attestation、生产 cgroup/seccomp 证明。
- **结论：Stage 0b 仍 NO-GO；Stage 1 不启动；schema/port/ABI 不得冻结。**

### 0.2 决策编号与状态

本包用 `S0B-ARB-01..07` 仅作**本包内追踪**；在写入
`STAGE-0-DECISION-REGISTER-2026-12.md` 并由 owner 确认前，不得作为正式 D 编号引用。

| ID | 决策 | 推荐方向 | 主 owner | 状态 |
|---|---|---|---|---|
| S0B-ARB-01 | Config 容器/BIS 基类/overlay 存储/cache/非活动写/A1 audit | 单树 + overlay；A1 级联+audit；config-scoped cache；非活动写拒绝 | ARB + WS2/config owner | **Owner D27 方向已批；方案 A 首片 + overlay 求值（FeatureEngine/N9/cache epoch）+ direct-edit/editor/IPC 文档级拒绝已实现/验证；BriefcaseDb/HubMock 7/7 + 隔离真实本地 Hub config e2e 64/64 已实现/验证；config 写 lease/ACL/version/window/rebuild 编排 16 tests；stableId P0/tree DTO 1.87.0 已实现；显式 1.0.3 stableId/回填迁移已实现；PartStudioMigration legacy-source stableId 合成/undo、literal cache key、durable rebuild marker、MS transport/session/ACL 变体与 ARB schema freeze OPEN** |
| S0B-ARB-02 | Cursor/Final 持久化与 RPC 形状 | 会话级优先；RPC 后置；不持久化；ghost/hidden 固定语义 | ARB + editor/backend owner | **Owner D25/D27 方向已批；会话级首切片已实现；RPC/持久化/edit-at-cursor/ghost-hidden OPEN** |
| S0B-ARB-03 | N8 安全策略 | cgroup v2 + pidfd + subtree kill + seccomp/LSM + native attestation；Slvs 仅 SaaS | Security owner + native owner | **Owner D27 本地/LAN 方向已批；Windows/WSL2 containment PASS；生产 cgroup/seccomp/LSM 转发布里程碑；Security 签字 OPEN** |
| S0B-ARB-04 | N10 阈值与租户身份 | 有界 quota/queue-age/fairness；Hub tenantId 缺失 fail-closed、不 fallback | Solver owner + platform/security | **Owner D27 阈值已批并编码；服务端 allowlist + 隔离本地 Hub e2e 94/94 PASS；ARB 阈值/身份源确认与 production tenant claim 仍 OPEN** |
| S0B-ARB-05 | 真实 Hub 环境/等价性 | 定义 Stage 0b Hub 等价环境；或由 owner 显式修订 Stage 1 入口 | Owner + Hub/backend owner | **Owner D27 已接受 3 UNKNOWN；本地/LAN 55/0/3 证据有效；Stage 1 仍 NO-GO** |
| S0B-ARB-06 | 证据与提交策略 | gate-only 分支提交、无 release；受控证据 store + sanitized index | Owner + Release owner | **Owner D27 已授权 gate-only commit/push；第一批已 push，第二批已提交（public `339d7824` / private `f9a097e`）；无 release/tag/publish** |
| S0B-ARB-07 | N7/GPL/legal | 移除/隔离 GPL artifact；notice/source offer/SBOM/signature/attestation；Legal/Release 签字 | Legal + Release owner | Proposed；N7/GPL Legal 未签 |

---

## 1. S0B-ARB-01：Config 容器与配置语义

### 1.1 问题

S8 已证明“单树 + `LubanConfigOverlay/Value`”可在 temp schema/真实 params 上工作：
config A/B 的参数覆盖、cache key 分离、inactive-config write denied。S9 方案 A 已由
owner 以 ARB 身份批准**语义对象集/所有权/级联**与 **config cleanup A1（删除 feature
级联 config values + audit）**。但以下仍未决定，因而不能在 S3/S8 产品代码中冻结：

- `LubanConfigOverlay/Value` 的最终 BIS 基类/容器（`InformationRecordElement`、
  `DefinitionElement`、aspect、child 关系）与索引/唯一性；
- overlay 存储位置（DefinitionModel/Part Studio scope）、config 身份与 active 语义；
- config-scoped cache 的键与失效范围；
- inactive-config 写策略（哪些写被拒、哪些需要显式 config 操作）；
- A1 cleanup/audit 的产品化与旧 fixture/迁移；
- 与 S9 `Part/Body/Instance/fault`、feature-set、pattern seed config 的关系。

**这是 S3/S8 product config 的前置决策**；未关闭前，config container、config-scoped
cache、inactive 写策略与 audit 都不得标记完成。

### 1.2 选项

- **方案 A（推荐）**：单棵 FeatureTree + 独立 `LubanConfigOverlay`（每个 config 一条
  overlay）与 `LubanConfigValue` child；overlay 不 feature-owned；value 以
  `(overlay, targetStableId, param)` 应用层唯一；Feature/Port/Part/Body 仍是单份事实，
  config 只存覆盖（params/suppression/visibility/properties）；删除 feature 按 A1
  跨 overlay 级联删除 value 并写 audit/changeset evidence；cache key 含 config id +
  config revision；非活动 config 的特征写拒绝；config value 编辑走显式 config 操作
  （租约/审计/可选 HITL）；最终 BIS 基类由 schema ADR 决定（S9 候选为
  `InformationRecordElement`，未冻结）。
- **方案 B**：config value 作为 feature-owned aspect/child（每个 feature 拥有自己的
  config 值）。优点是删除 feature 时 BIS embedding 可级联；缺点是跨 feature config
  查询/求解、pattern seed/config 共享、overlay 级操作与 release identity 更复杂，
  且会把 config 身份绑到 feature 生命周期。
- **方案 C**：per-config 树。已由 ADR-G2-05/S8 拒绝：重复身份、迁移/undo/cache 爆炸。
- **方案 D**：推迟到 Stage 1A 再定。不可接受：S3/S8 product gate 与 schema freeze
  都依赖它；继续推迟会把第二次迁移留给 Stage 2。

### 1.3 推荐

**采用方案 A，并把它作为 S3/S8/config 与 schema ADR 的前置。** 具体提案：

| 子项 | 推荐 |
|---|---|
| BIS 基类/容器 | overlay 放 Part Studio `DefinitionModel`（或等价 scope）；基类候选 `InformationRecordElement`；value child of overlay；最终基类/索引由 schema ADR + ARB 签字，temp `LubanStage0` 不提升 |
| overlay 身份 | `configId` 稳定、scope 唯一；`name` 可改；`active` 每 Part Studio 至多一个；不用 ECInstanceId/UserLabel 作身份 |
| value 键 | `(overlay, targetStableId, param)` 应用层唯一（BIS 无 unique/FK）；targetStableId 必须解析到存在 feature；不存裸 ECInstanceId/orderKey |
| 单树 | Feature/Port/Part/Body/Instance 只存一份；config 只存 override；不复制特征树/几何 |
| cache | key 至少含 configId、configRevision、paramsHash/paramsVersion、feature/port、suppression、kernel/solver、schema/revision；不同 config 不共享未证明等价的缓存 |
| inactive 写 | 特征/params/直改写只允许 active config；inactive 写稳定拒绝 `CONFIG_INACTIVE_WRITE_DENIED` 且零写；config value 编辑仅经显式 config 操作，不隐式改 overlay |
| A1 cleanup | 删除 feature 时跨所有 overlay 级联删除 target value，写 audit + changeset evidence；删除 config 时删除其 value；清理失败 fail-closed，不留下可静默使用的 orphan |
| audit | 记录 actor/config/feature/param/old-new（脱敏）、operation group/revision；audit 与写同事务或同 operation group；release 前可查询 |
| 旧数据 | 无 config 的旧文档迁移为单一 default config（或显式“无 config”状态）；旧 fixture 只读；迁移 dry-run/idempotent/rollback；未知版本 fail-closed |

### 1.4 失败判据

出现下列任一即判决策/实现失败：

- 出现 per-config 树或 per-config Feature/Port 复制；
- overlay/value 只写在 `JsonProperties`/local value，无法查询/迁移/审计；
- inactive config 可被隐式写、EDE 自动传播写入 config 外节点，或 deny 后仍提交半写；
- cache key 不含 config/configRevision，跨 config 返回 stale 几何；
- 删除 feature/config 留下 orphan value 且不 blocking、不 audit；
- 同一 `(overlay,targetStableId,param)` 多值/重复边无应用层拒绝；
- temp `LubanStage0` schema 被直接提升/冻结；
- 旧 fixture 不可读或迁移不可回滚。

### 1.5 回滚

- schema 采用 additive；config container 初始可 shadow/observe，再 enforce；
- 若决策失败，回退到“单 default config / 无 overlay”只读或仅 Final 模式，不删除
  Feature/Part/Body 事实；旧文档保持只读；
- 不执行 destructive migration；迁移前备份/快照，失败回滚到迁移前文件副本；
- 不把已写入的 overlay 静默丢弃；标记 unresolved 并阻止 release，交由显式清理。

### 1.6 依赖

S8/S9、ADR-G2-05（单树/config）、ADR-G2-08（cache key）、ADR-G2-09（版本/迁移）、
S2 端口模型、D11/D18、U6、schema ADR/ARB、config owner/WS2、data owner（audit）。

### 1.7 Owner 与关闭证据

- **Owner/ARB**：ARB 批准最终 BIS 基类/容器、唯一性/索引、cache key、inactive 写
  策略、A1 audit 与 freeze 时点；config owner 提供语义/验收。
- **关闭证据**：
  1. StandaloneDb/真实 BIS fixture：2 config（A/B）+ 真实 params/suppression/visibility；
  2. cache 命中/失效：config 切换 miss、A/B 隔离、undo/pull/config revision 失效；
  3. inactive 写负例：特征/直改/EDE 均零写，稳定码；
  4. 删除 feature/config：value 级联、audit、旧 fixture 可读、迁移回滚；
  5. 冷开/undo/redo/group/pull 后 config 状态一致；
  6. ARB 签字的 schema ADR（含基类/索引/freeze 时点）。

---

## 2. S0B-ARB-02：Cursor/Final 持久化与 RPC 形状

### 2.1 问题

ADR-G2-11 首切片已实现**会话级** cursor/Final：feature-id cursor/Final 哨兵、
显示树前缀、cursor 期间全部写/preview/group/rename/reparam 拒绝且零写/零 txn/零 warm/
零缓存；物理几何保持 Final。D25 已定“**会话级、内部 API 先行；不落库、不冻结 RPC**”。
仍未决定：

- cursor/Final 是否/何时持久化为 Named View（BIS schema）；
- `setPlannerView` RPC 的形状、shared 类型、版本与冻结时点；
- hidden vs ghost 的可见性/可选择性语义；
- edit-at-cursor/insert-at-cursor/roll-forward 的语义与首批实现边界；
- stale cursor（外部删除/撤销/pull）与跨会话隔离。

### 2.2 选项

- **方案 A（推荐）**：Stage 0b/1A 保持**会话级、内存态**，不持久化、不加 shared
  RPC；先补内部 API 的 precheck 顺序（deny 前移到 `ensureInitialized` 之前）与
  ghost/hidden/edit-at-cursor 语义；等 S3/S7 产品 seam 稳定、ARB 批准 shared 形状后，
  再以 additive `setPlannerView`/`getPlannerView` RPC 暴露（shared 版本 bump + 双端
  同发布）。持久化 Named View 推迟到 Stage 2+，另立 schema ADR。
- **方案 B**：现在就把 cursor 持久化为 BIS Named View（版本化视图对象）。优点是跨
  会话/分享；缺点是需要 schema/迁移/ARB，且 cursor 是**规划视图**不是文档事实，
  容易与几何/undo/ACL 混淆；Stage 0b 不推荐。
- **方案 C**：现在直接加 shared RPC（不持久化）。比 A 早暴露，但若 precheck 未前移，
  RPC deny 仍可能触发初始化写；且 RPC 形状未冻结，容易形成第二套会话状态。
- **方案 D**：保存为侧车文件（非 schema）。可作为个人视图的临时方案，但不是跨用户
  事实，仍不能替代 A 的语义冻结。

### 2.3 推荐

**方案 A。** 具体语义提案：

| 子项 | 推荐 |
|---|---|
| 视图模型 | tag union：`{kind:"final"}` 或 `{kind:"cursor", featureId}`；featureId 稳定，不用 index/orderKey；Final 是“历史末端”哨兵，不是最后一个 feature id |
| 持久化 | 0b/1A 不持久化；会话结束清理；Named View 另立 schema ADR，不把 cursor 当文档事实 |
| RPC | 仅当内部语义稳定且 ARB 批准后，在 `LubanFeatureRpcInterface` additive 增加 `setPlannerView`/`getPlannerView`；请求含 document/scope/view，服务端按连接/session 绑定；不接受客户端任意 sessionId；返回稳定状态码 |
| ghost | cursor 之后的树行是 **ghost**：可见于树、不可求值、不可在几何中选择/编辑、无 body 输出；UI 必须标为规划视图，不是几何回退 |
| hidden | **hidden/抑制**是独立状态：抑制特征仍可见于树但标 suppressed/不参与求值；hidden 不等于 cursor ghost，两者不互相冒充 |
| 几何 | 物理 Body/FeatureOutputCache 始终为 Final；cursor 只影响树/计划视图；`getBodies`/`getSketch` 读面不变；文档/UI 不得声称“几何已回滚” |
| edit-at-cursor | 首批继续拒绝全部写；后续仅允许：在 cursor 前插入（suffix 顺移）、编辑 prefix 内特征（dirty closure 限 prefix）；cursor 之后特征不评估；写入必须带 prefix plan/EDE gate/body terminal |
| roll-forward | cursor → Final：从 cursor 起重算受影响后缀/闭包；一次 operation group；失败保留 fault，不半成功；不自动 clamp stale cursor |
| stale cursor | 外部删除/undo/pull/remote 变更导致 featureId 不存在或 order 变化：fail-closed 并提示 roll-to-end；不得静默指向另一个 feature |

### 2.4 失败判据

- cursor 持久化但无 schema/ADR/迁移，或把 cursor 写入 Feature/Part 事实；
- 用 index/orderKey/树行号作 cursor，reorder 后静默改指；
- cursor 期间写/preview/group 仍触发 txn、warm、cache 或初始化写；
- 把 ghost 当几何回退、把 hidden 当 cursor、或 UI/API 返回“已回滚几何”；
- stale cursor 被静默 clamp/重选到别的 feature；
- RPC 在 precheck 前暴露，deny 仍可能隐写；
- 跨会话/session 泄漏 cursor；
- edit-at-cursor 求值 cursor 之外节点或绕过 EDE plan guard。

### 2.5 回滚

- 删除/关闭 RPC，保留内部 API；会话视图随会话丢弃，无 schema 回滚；
- 关闭 cursor 功能即恢复逐字旧行为（Final、全写允许）；
- 不删除物理几何/缓存；不执行数据迁移；
- 若已加 shared 类型，按 double-read/版本配对回退；未发布前不 bump 发布版本。

### 2.6 依赖

ADR-G2-11、ADR-G2-05（历史/端口）、S3/S7/S8、D25、S6 版本门、shared 契约冻结流程、
editor/backend/front-end owner。

### 2.7 Owner 与关闭证据

- **Owner/ARB**：ARB 批准 RPC 形状/shared 类型/ghost-hidden 语义/edit-at-cursor 与
  roll-forward 边界；owner 决定是否/何时持久化 Named View。
- **关闭证据**：
  1. 两会话隔离：A 的 cursor 不影响 B；会话结束清理；
  2. cursor 期间 apply/preview/group/rename/reparam 全部零写/零 txn/零 warm/零缓存，
     稳定 `FEATURE_VIEW_ROLLED_BACK`；
  3. `getTree` Final 逐字旧行为；会话树前缀正确；Final/roll-to-end 恢复全树；
  4. stale cursor 负例 fail-closed；
  5. 真实几何：cursor 改变树/计划但不改 BodySolid/缓存；roll-forward 后几何一致；
  6. RPC 暴露前 precheck 在 `ensureInitialized` 之前；RPC 负例零写；
  7. 前端/Agent 文案不声称几何回滚；无持久化/schema 变更（除非另立 ADR）。

---

## 3. S0B-ARB-03：N8 安全策略

### 3.1 问题

N8 已能从 worker abort/hang 恢复，Windows Job Object 与 Linux 进程组/PDEATHSIG 已有
真实 child 测试；但生产安全策略仍未冻结：

- cgroup memory/pids/cpu 配额与“未配置 limit 即拒绝”的 fail-closed；
- worker 所需权限（root/non-root、caps、no-new-privs、只读 rootfs、网络）；
- pidfd/PID 复用与进程组/子树 kill；
- parent-crash 下 worker 已派生的孙进程；
- 自定义 worker entry 可绕过 arming；
- seccomp/LSM profile；
- native binding attestation（当前 identity 是配置回显）；
- on-prem/GPL 限制（当前 SolveSpace 仅 SaaS）。

### 3.2 选项

- **方案 A（推荐）**：生产 worker 按“最小权限沙箱”强制：
  - 非 root、独立 UID、`no_new_privs`、只读 rootfs、最小挂载、无网络（仅 typed IPC）、
    drop 全部非必要 capabilities；
  - Linux cgroup v2：每 worker 专用 cgroup，设置 `memory.max`、`pids.max`、`cpu.max`、
    `memory.swap.max=0`、`memory.oom.group=1`；拆除/超时/父崩溃用 `cgroup.kill`；
    任一配额未配置则拒绝启动 worker（fail-closed）；
  - pidfd + start-time/identity 校验后再发信号；不以数值 PID 作为唯一击杀依据；
  - worker 为进程组 leader；所有派生进程必须留在同一 cgroup/进程组；parent-crash
    通过独立 keeper/supervisor（或 cgroup.kill）清理整棵子树，测试覆盖孙进程；
  - Windows 保持 Job Object `KILL_ON_JOB_CLOSE`，限制子进程创建/句柄继承；
  - seccomp default-deny allowlist（solve/内存/IPC 必需 syscall）；生产要求
    AppArmor/SELinux profile（或容器等价 LSM）；profile 未加载即 fail-closed；
  - native binding attestation：发布 manifest 记录 `slvs.node`/`job_object.node`
    的 SHA-256/build-id/source commit/profile，worker 启动校验已加载模块哈希；
    mismatch 拒绝（实现稳定码 `SOLVER_IDENTITY_ATTESTATION_MISMATCH`；旧文写的
    `SOLVER_NATIVE_IDENTITY_MISMATCH` 不是实际代码名）；不把配置回显当 attestation；
    该能力当前仅在设置 `LUBAN_SLVS_NODE_SHA256` 时启用，默认 off，需在 Security
    签字的 local/LAN 档案中明确是否强制；
  - Slvs 仅 SaaS profile；on-prem/default 产物不得含 libslvs；on-prem 只在未来
    ShengMo N6 证据后另立 ADR。
- **方案 B**：只做部署侧建议（文档/SOP），接受未配置 cgroup/seccomp 的部署。不可接受：
  与“生产 worker”门禁冲突，无法 fail-closed。
- **方案 C**：把 N8 生产延后到 Stage 1 之后。违反 owner 严格指令（N8 生产须 0b 关闭）。

### 3.3 推荐初始参数（Proposed；未批准，以实测校准）

| 参数 | 建议初始值 | 说明 |
|---|---|---|
| worker 用户 | 非 root 专用 UID | 禁止与 modeling-server 同 UID |
| `memory.max` | 512 MiB/worker | 超限 OOM kill；不得回退 in-process |
| `pids.max` | 64/worker | 防止 fork bomb/孙进程爆炸 |
| `cpu.max` | 1 core（`100000 100000`） | 与单 owner thread 匹配 |
| `memory.swap.max` | 0 | 避免 swap 拖死宿主 |
| 网络 | 无（仅 IPC） | 禁止外联/宿主路径 |
| seccomp | default-deny allowlist | solve/IPC/内存/退出所需 |
| LSM | AppArmor/SELinux（或容器等价） | 生产必选 |
| 心跳 | 生产要求 native control thread；local/LAN 当前为 JS 事件循环 tick + hard timeout | **不得把 JS tick 宣称为 native 进度证明**；当前实现仅证明事件循环存活，native 线程挂起最终靠 `solveTimeoutMs` kill；native control thread 属未来/生产项（D26） |
| 取消 | 抢占式 worker 终止 + 有界 solve liveness | 硬超时仍由 worker kill；协作式仅 direct protocol 兼容；当前 `SolverWorkerHost.cancel` 已有真实测试，但产品 `SolverClient`/RPC 未暴露取消入口，Stage 1 是否要求用户/IPC 取消仍待 owner/Security 明确 |

### 3.4 失败判据

- worker 以 root/额外 capability/可写宿主路径/可外联网络运行；
- cgroup limit 未配置仍启动，或 OOM 后 MS 崩溃/回退 in-process；
- 用数值 PID kill，未校验 pidfd/start-time，PID 复用误杀；
- parent-crash 后孙进程存活/继续持有 IPC；
- 自定义 worker entry 绕过 Job Object/cgroup/PDEATHSIG arming；
- seccomp/LSM 未加载或允许危险 syscall；
- native identity 仅配置回显，tamper 后的 addon 仍被接受；
- on-prem/default artifact 含 Slvs/libslvs；
- 用 N8 prototype 结果宣称生产 worker 已关闭。

### 3.5 回滚

- 关闭 worker path → solver 稳定 `SOLVER_UNAVAILABLE` fail-closed；**不得回退到
  in-process libslvs**；
- 回退到上一版 sandbox profile/镜像，不删除 queue/cache 事实；
- 若 cgroup/seccomp 不可用，部署 fail-closed 并保留只读/无 solver 模式；
- on-prem 回滚同样不得打包 Slvs；用 stub/无 solver。

### 3.6 依赖

N7/GPL Legal、Release owner、SRE/部署、Windows/Linux CI、native owner、Security owner、
N9/N10（worker/client/queue）、AIRR gate-only、ADR-G2-06。

### 3.7 Owner 与关闭证据

- **Owner**：Security owner 签安全策略；native owner 签实现；ARB 接受残余风险；
  Legal 签 on-prem/GPL 边界。
- **D26 本地/LAN 证据边界（不得混入生产声明）**：Stage 1 只要求进程/容器 containment、
  required fail-closed、attestation 能力、本地容器姿态（非 root/只读 rootfs/cap drop/
  no-new-privs）；生产 systemd/K8s cgroup 委派、生产 seccomp/LSM proof、内存/运行时
  attestation、K8s/registry/多架构/远端 CI/签名 SBOM 按 D26 转未来发布里程碑。
- **关闭证据（local/LAN）**：
  1. Linux/Windows containment 矩阵：hard kill、hang（hard timeout）、abort、
     parent-crash+同组孙进程、PID 复用/start-time 变化 close-skip；
  2. worker 以 required 姿态启动、非 root/只读 rootfs/cap drop/no-new-privs 的
     容器 smoke；生产 seccomp/LSM 另列；
  3. native 哈希 tamper 负例（实际码 `SOLVER_IDENTITY_ATTESTATION_MISMATCH`）；
  4. on-prem/default artifact scan 不含 Slvs；SaaS profile 隔离（与 N7 联动）；
  5. 部署 runbook/Guard 配置、签名/provenance（发布时）。
- **Security 必须显式接受的残余**：无 cgroup 时 parent-crash 后 `setsid` 孙进程可能
  存活；pidfd-less verify-then-kill 竞态；自定义 worker entry 的 child-side arming；
  native 线程挂起仅 hard timeout；Windows 宿主非专用 UID/沙箱。任一项未修则签字必须
  写明 accepted residual，不得写成“完全封闭”。

---

## 4. S0B-ARB-04：N10 阈值与租户身份

### 4.1 问题

N10 benchtop 已证明有界 admission/backpressure/queued deadline：limit 4 时
4 accepted/8 `queue-full` rejected；后续 limit 2 反压再拒 1；queued 40 ms deadline
约 46 ms 触发且无 partial；~10.8 req/s（80 ms solve）。但这些是**进程级全局、gate
占位阈值**，不是产品阈值。D25 已定：**solver 租户键要求 Hub tenantId，缺失
fail-closed，不 fallback iTwin/user**。仍未决定：

- per-tenant/global in-flight、队列深度、queue-age、权重/公平性具体值；
- Hub tenantId 的部署保证（哪个 token/claim/映射、何时可用、B10 依赖）；
- 缺失/非法 tenantId 的稳定拒绝与 no-fallback 证据；
- per-tenant 指标、过载/雪崩防护与产品集成。

### 4.2 选项

- **方案 A（推荐）**：冻结一组**明确命名的 gate 默认值**，并要求每个 solver 请求
  在 admission 前携带服务端验证的 Hub tenantId；缺失/非法即
  `SOLVER_TENANT_MISSING`/`SOLVER_TENANT_INVALID` 拒绝，绝不 fallback。per-tenant
  weighted fair queue；queue-age 拒绝；全局上限防雪崩；指标按 tenant 聚合。
- **方案 B**：维持进程级全局限制，租户只做标签。违反 D25/0b 要求，不可接受。
- **方案 C**：等生产流量再定阈值。无法关闭 0b Gate，不可接受。
- **方案 D**：用 iTwinId/userId/session 派生租户键。D25 明确禁止，不可接受。

> **实现现状（2026-12-02）**：代码稳定码为 `SOLVER_TENANT_UNAVAILABLE`，缺失与非法
> 值目前共用该码；决策包旧文的 `SOLVER_TENANT_MISSING`/`SOLVER_TENANT_INVALID` 尚未
> 实现。是否拆分/改名由 ARB 在 B5 决定，文档不得把未实现码写成已存在。更关键的是：
> 当前本地 Hub 的 `/auth/me` 没有 tenantId，MS 若不配置服务端 allowlist 映射，所有
> 求解都会按 D25 fail-closed——本地/LAN solver 功能在 tenant 身份源落地前不可用。
> 允许的服务端 allowlist 映射必须显式、服务端维护、默认关闭，且不得读取客户端
> 字段或回退 iTwin/user；需 Owner/ARB/Security 签字（见 §4.4/§4.8）。

### 4.3 D27 已批准/编码阈值（ARB 确认仍 open）

| 项 | D27 值（2026-12-02） | 说明 |
|---|---|---|
| worker pool | `single-user` 1；`local-lan` 2 | 由 `LUBAN_SOLVER_PROFILE` 显式选择；空串/未知值 fail-closed；pool ≤ 4 |
| per-tenant max in-flight | 8 | 与 per-tenant 配额一致 |
| global max outstanding | 32 | 防止单租户打满全局 |
| queue-age deadline | 5000 ms | 排队等待超时拒绝；不承诺 in-flight hard timeout |
| solve wall-clock kill | 10000 ms（supervisor） | 仅 worker kill；libslvs 无 in-process deadline/取消 |
| fairness | weighted fair queue，默认 weight 1，最大 2；量子 1 个作业 | 有等待者时按租户轮转，不允许按权重连发 |
| anti-starvation | starvation guard 2000 ms + per-tenant 配额 | 防止大租户饿死小租户 |
| per-tenant queue depth | D27 未单独冻结 | 由 per-tenant 8/global 32/queue-age 5000 共同约束；不得自称生产 SLO |
| 指标 | per-tenant accepted/rejected/queueDepth/queueAge/p95/solveTime | 不记录 token/密钥 |

阈值已编码为两个命名档（`single-user`/`local-lan`）及结构性不变量（per-tenant ≤
global、pool ≤ 4、weight ≤ 2、guard < age、正整数、公平量子 = 1）。Owner D27
批准的是本地/LAN 阈值；missing-tenant 本地 Hub 真实栈 e2e 已提供（94/94），
ARB 正式确认仍未签字；不得据此宣称生产容量/SLO。

### 4.4 租户身份与部署保证

- **D25 不变**：租户键必须是 Hub-issued/服务端验证的 tenantId；缺失 fail-closed；
  不 fallback iTwin/user/session/global。
- 推荐载体（按优先级）：
  1. Hub 认证 token 的 tenant claim（若 Hub 支持且部署可保证）；
  2. 服务端 allowlisted 映射：由认证 principal（Hub account/iTwin）映射到 tenantId，
     映射表由平台/安全 owner 维护，客户端不可写；
  3. B10 完整租户能力（ADR-G0-02）——若前两者不可用，B10 是长期正解。
- **边界**：tenantId 仅用于 solver 配额/公平性，不用于授权/ACL；B10 未完成前，
  tenantId 不得参与数据授权（ADR-G0-02）。若 owner 要在 B10 前启用 quota-only
  租户键，必须书面接受“非授权用途”并保留 ACL 独立。
- **部署保证**：部署配置必须证明每个 solver 请求在进入队列前已有可信 tenantId；
  若 Hub 无法保证，Stage 1 入口保持 blocked，或由 owner 显式修订 D25/入口定义，
  不得静默 fallback。
- **当前事实（2026-12-02）**：本地 Hub 用户实体/`/auth/me` 没有 tenantId；D25 的
  fail-closed 行为正确，但意味着本地/LAN solver 在 tenant 身份源落地前不可用。
  最小可行路径是服务端 allowlist（Hub verified subject/email → tenantId），显式配置、
  默认关闭、无客户端输入、无 iTwin/user fallback；这需要 Owner/ARB 修订/确认 D25
  的部署保证，并与 Security 的 B6 签字一起关闭。不得以 iTwin/user/session 派生。
- **实现接缝（2026-12-02，未提交/未批准）**：已增加服务端
  `LUBAN_SOLVER_TENANT_MAP` 解析与 `SolverTenantIdentity` 解析顺序（verified
  principal.tenantId 优先；缺失时仅 allowlist；冲突/歧义/非法 fail-closed）；
  allowlist 默认禁用、缺失 tenant 仍 `SOLVER_TENANT_UNAVAILABLE`。这不是 D25
  关闭，也不代表 Hub 已签发 tenant；Owner/ARB 必须批准 map 的 owner/轮换/审计，
  Security 必须确认身份源和 no-fallback。**隔离本地 Hub/MS 真实栈 e2e 已 PASS
  （94/94）**：stock Hub `/auth/me` 无 tenantId；缺失 tenant 零 admission/
  queue/pending/active、无请求相关 spawn/restart、零 briefcase/Hub 写；服务端
  映射正例真实求解；/auth/me 注入非法值标注为 synthetic；invalid map 启动拒绝；
  主机 contract 证明绝对零 admission/spawn。生产 tenant claim/多租户公平性仍
  未测/未宣称。

### 4.5 失败判据

- 缺失 tenantId 仍入队/求解，或 fallback 到 iTwin/user/session/global；
- tenantId 来自客户端 header/query 未验证；
- 单租户打满全局队列，其他租户饿死；
- queue-age/in-flight/queue 深度没有命名值，或与生产配置不一致；
- 宣称 in-process hard timeout/in-flight cancel；
- 无 per-tenant 指标/告警；
- 用 benchtop 数字宣称产品容量/SLO。

### 4.6 回滚

- 关闭 per-tenant 配额 → 不降级为无租户全局池；应 fail-closed 或仅允许单 tenant
  受控模式；
- 回退阈值到上一组已批准值，保留指标/审计；
- 不删除队列/缓存；不把 tenantId 写进审计敏感字段；
- 不 fallback 到 in-process 或 iTwin/user。

### 4.7 依赖

D25、N8 worker、Hub 身份/B10、SRE/部署、observability、Security owner、ADR-G0-02/
ADR-G2-06、AIRR gate-only。

### 4.8 Owner 与关闭证据

- **Owner/ARB**：Solver owner 提阈值/容量证据；platform/security owner 保证 tenant
  来源；ARB 批准阈值与 no-fallback；owner 接受 B10 前的 quota-only 边界（如适用）。
- **关闭证据**：
  1. tenant A/B 真实/等价 Hub 请求：队列隔离、公平性、queue-age；
  2. missing/invalid tenant 在 admission 前稳定拒绝、零 solve、零入队；
  3. 源码扫描无 fallback 分支；
  4. 负载测试：max in-flight/queue depth/p95/rejected/queue-age 与配置一致；
  5. per-tenant 指标/告警可抓取；
  6. 部署配置/身份映射证明（token claim 或 allowlisted mapping）；
  7. owner/ARB 签字的阈值表与 no-fallback 声明。

---

## 5. S0B-ARB-05：真实 Hub 环境与等价性

### 5.1 问题

真实本机 Hub 已证明：core pull/push、changeset、EDE indirect write、Hub REST lock、
client lock semantics（lock-enabled copy）、new-source product default lock path
（baseline→download→无 NoLocking→ServerBasedLocks→exclusive/conflict/release；
`productDefaultPathPass=true`）。但以下仍 UNKNOWN/未建立：

- 生产 OAuth/网络/token 生命周期；
- Hub 无 lease/TTL API；外部 lease 语义（ADR-G1-C5）未实现/未验证；
- `userCreated`/human-vs-service attribution 未建立；
- checkpoint 路径未做同等级 e2e；
- 真实测试 iModel 清理（HITL）等。

Owner 已**推迟云部署**。严格指令又要求这些在 Stage 1 前关闭、不允许 G1 residual。
因此必须二选一：定义**等价环境**，或**显式修订 Stage 1 入口**。

### 5.2 选项

- **方案 A（推荐）**：建立并命名 **Stage 0b Hub 等价环境**：
  - 真实 imodelhub-services（本地/隔离栈），官方 clients，真实 REST/lock/changeset；
  - production-shaped OIDC：authorization code + PKCE、refresh/rotation、JWKS、
    issuer/audience/expiry、用户与服务主体分离；不能覆盖生产 IdP/租户的项明确列出；
  - lock-enabled iModel + ServerBasedLocks；外部 lease DB（ADR-G1-C5）提供 TTL/
    renew/epoch/fencing；写/推送 validate；
  - human vs service 身份与归因：changeset/briefcase/audit 记录 actor/type；
  - checkpoint 创建/readback/绑定/失败回滚 e2e；
  - 故障注入：401/403/409/429/5xx、网络中断、token 过期、lease 过期、checkpoint 失败；
  - 由 owner 签署**等价声明**，逐项列出“等价/不可等价/接受为 Stage 0b”的边界；
    不可等价项（如生产 IdP、真实云网络）不得宣称已验证。
- **方案 B**：要求真实 iTwin 云/staging 与生产 OAuth。与 owner 推迟云部署冲突，
  当前不可执行；若未来执行，需 owner 解冻。
- **方案 C**：显式修订 Stage 1 入口：由 owner 书面接受“本地 Hub + 测试 OAuth”作为
  Stage 0b 证据，把生产 OAuth/网络/lease 等列为后续门禁。**必须 owner 签字，
  不得静默当 G1 residual**；若 owner 坚持严格指令，则 C 不可用，只能 A/B。

### 5.3 推荐

**优先方案 A；若 A 无法覆盖某项（特别是 production OAuth），则由 owner 在 A 的
等价声明中明确接受，或走方案 C 的书面入口修订。** 不允许：
- 把本地 Hub/HubMock 称为生产 iModelHub；
- 把测试 OIDC 称为生产 OAuth；
- 把 briefcase owner 当 human-vs-service 归因；
- 把 checkpoint 无 e2e 当已关闭；
- 把未验证项写成 G1 residual 而不改入口。

### 5.4 等价矩阵（模板，待 owner 填写/签字）

| 项 | 本地等价环境 | 是否可完全等价 | Stage 0b 证据 |
|---|---|---|---|
| OAuth/OIDC | 本地 IdP，auth code+PKCE/refresh/JWKS/issuer/audience | 否（生产 IdP/租户不可复制） | token 生命周期/拒绝/刷新测试；owner 接受边界 |
| Hub lock | 真实 imodelhub-services + lock-enabled iModel | 是（同 REST/官方 client） | exclusive/conflict/shared/release/`GET /locks` |
| lease/TTL | 外部 lease DB（ADR-G1-C5） | 否（Hub 无 lease API，需应用层） | acquire/renew/expire/fence/双实例负例 |
| human vs service | 两类 token/principal + actor 字段 | 部分（本地 IdP 可造） | changeset/briefcase/audit actor/type |
| checkpoint | 真实 worker/readback/绑定 | 是（本地栈） | create→ready→readback→NV 绑定/失败回滚 |
| 网络/429 | 代理/故障注入 | 否（真实云网络不可复制） | 重试/退避/幂等/不半写 |
| 清理/隔离 | 隔离栈、HITL 删除 | 是 | 测试 iModel/briefcase 清理记录 |

### 5.5 失败判据

- 本地 Hub/HubMock/测试 OIDC 被写成生产 OAuth/生产 Hub；
- 无 owner 等价声明或入口修订，却把未验证项当已关闭；
- lease/TTL 只测内存/无过期/无 fencing；
- attribution 只有 briefcaseId，无 human/service 区分；
- checkpoint 无 e2e 或不可回读；
- 把 G1 residual 静默带入 Stage 1；
- 真实测试 iModel 未按 HITL 清理且无记录。

### 5.6 回滚

- 保持本地等价环境，不做云部署；
- 若等价声明被撤回，Stage 1 入口回到 blocked；不删除证据；
- 不把本地环境数据当生产数据；测试 iModel 按 HITL 清理；
- 入口修订一旦撤回，恢复严格条目。

### 5.7 依赖

Hub/backend owner、Identity/Security owner、Release owner、ADR-G1-C5、ADR-G0-02/
ADR-G0-16、B10（长期租户）、D24/D25、AIRR gate-only。

### 5.8 Owner 与关闭证据

- **Owner**：Owner 选择 A 或 C，并签等价声明/入口修订；Hub/backend owner 提供环境；
  Security/Identity 签 OAuth/归因边界。
- **关闭证据**：
  1. 等价环境 runbook + 隔离栈版本/digest；
  2. 生产形状 OAuth 流程（登录/刷新/过期/撤销/服务 token）；
  3. lease/TTL/fencing 负例；
  4. human-vs-service 归因链路；
  5. checkpoint e2e；
  6. 故障注入/重试/幂等；
  7. owner 签字等价声明或 Stage 1 入口修订；
  8. 测试 iModel/briefcase 清理记录。

---

## 6. S0B-ARB-06：证据与提交策略

### 6.1 问题

Stage 0b gate-only 第一批已提交（public `a72bb2e…` / private `2d740b5…`）；
D27 第二批（config 容器、N10 档案编码、N9-01/02）已实现/验证并已提交（public
`339d7824` / private `f9a097e`）；第三批（config overlay/直接编辑拒绝/BriefcaseDb、
N10 missing-tenant 真实栈、N9 残余 writer guard、证据刷新）已提交
（public `aab9b2bba1` / private `154a777`）。
证据已复制到 repo 外 local controlled store `stage0-20261201/refresh-20261202`
（当前 INDEX 72 条：29 份 manifest + 28 个 artifact + 15 个早期条目，SHA-256
已复核，INDEX SHA-256 `7A383414…CF09`；含 S6 v1/v2 真栈 E2E、final10 全量
288/3337、N8 WSL2 Docker 真路径 containment、N10 本地容量/D27 阈值与
missing-tenant 隔离真实栈 94/94、config BriefcaseDb 7/7、本地/LAN
全栈 55/0/3、public 验证 16/17 与 hygiene 刷新 PASS），长期外部存储/owner
策略仍 open。
公开仓不得出现私有路径/源码/密钥/native 证据；历史 corpus 已做 P0-07 sweep 并
新增 X-28 例外登记，BOM 已清理。public 唯一 FAIL（dist-backend shared 1.85.0）
已用本地 dirty 1.86.0 artifact 刷新修复并通过 hygiene，但这不是发布产物；提交
必须避免被误当 release/Stage 1 通过，未关项保持 OPEN/BLOCKED。

### 6.2 选项

- **方案 A（推荐）**：Owner 明确授权 **gate-only 提交，不发布**：
  - 在各自仓使用专用 gate-only 分支/提交（不放 release tag、不 publish、不生成
    发布产物）；提交信息与文档标注 `NO-RELEASE / Stage 0b gate-only`；
  - 代码 + 测试一起提交，确保可复现；不把未完成项写成 PASS；
  - 证据放 repo 外受控 store（访问控制、只追加/不可变、版本化），保留
    `INDEX.json`（manifest 名/SHA-256/来源/日期）；repo 只记录 store ID + INDEX
    digest，不写私有路径；
  - manifest 做脱敏（无私有绝对路径/密钥/native 构建证据），公开仓只保留
    sanitized 摘要/哈希；
  - 提交前跑全量 suite/tsc/真实栈子集；提交后用 commit hash 关联证据。
- **方案 B**：继续不提交，仅外部 store。不可接受：代码/测试非持久、无法复现、
  review/回滚困难。
- **方案 C**：直接合入 main 并准备 release。不可接受：违反 D24/严格指令，且
  N7/GPL/Stage 1 未关。
- **方案 D**：只提交文档/证据，不提交代码。证据无法复现，不可接受。

### 6.3 推荐

**方案 A。** 具体边界：

| 项 | 推荐 |
|---|---|
| 提交范围 | gate-only 代码 + 测试 + 文档；不含功能广度/发布配置/密钥 |
| 分支/tag | 专用分支或普通提交；**不打 release tag、不 publish、不部署云** |
| 证据 store | repo 外受控 store（可沿用 `stage0-20261201` 或新建）；只追加、访问控制；`INDEX.json` 记录 SHA-256 |
| 公开仓 | 只记录 store ID/INDEX digest + sanitized manifest 摘要；不写私有路径/native 证据 |
| 关联 | commit hash ↔ manifest/index digest；CI/测试日志归档 |
| 失败可见性 | 未关项保持 OPEN/BLOCKED；不得因提交把 Gate 写成通过 |
| 回滚 | revert 提交/关闭 flag；store 不删除 |

### 6.4 失败判据

- 代码/证据仍只存在于个人工作树/临时目录，无法复现；
- 提交被当作 release/Stage 1 通过，或打 tag/publish；
- 公开仓/提交包含私有路径、密钥、native 构建证据；
- manifest/index SHA 不一致，或 store 可被静默改写；
- 提交未跑测试/无 CI 记录；
- 未关项在提交说明/文档中被写成 PASS。

### 6.5 回滚

- revert gate-only 提交或关闭入口 flag；不删除证据 store；
- 若证据/代码发现泄漏，立即从公开面移除并按安全流程处置；
- 不通过 amend/force-push 改写已共享证据；用后续提交修正并记录。

### 6.6 依赖

D24/D25、Owner 提交授权、Release owner（不发布）、Security（证据/密钥）、
GitHub 权限/分支保护、CI。

### 6.7 Owner 与关闭证据

- **Owner**：Owner 书面授权 gate-only 提交（不发布）；Release owner 确认无 release/
  tag/publish；Security 确认 store/脱敏。
- **关闭证据**：
  1. owner 提交授权记录；
  2. commit hash + CI/测试结果（unit/StandaloneDb/真栈子集）；
  3. 受控 store `INDEX.json` SHA-256 与 temp/源 manifest 对账；
  4. 公开仓扫描无私有路径/密钥/native 证据；
  5. 无 release tag/publish/云部署记录；
  6. 回滚演练（revert/flag off）。

---

## 7. S0B-ARB-07：N7/GPL/Legal

### 7.1 问题

当前公开取用的 MS 产物含 `slvs.node`（GPL-3.0-only），且产物内无 GPL COPYING/
VENDOR/source offer/第三方 notices；公开 provenance 也记录该文件。N7 remediation
synthetic gate 17/17，但**真实 artifact default/on-prem/SaaS 3/3 FAIL**（13 failed
checks/profile）：`slvs.node` embedded with NAPI marker、无 slvs COPYING/NOTICE/
source offer/SBOM/signature/attestation；backend license null、101 missing package
licenses、ACIS NOASSERTION、2 GPL text hits；provenance 缺 sourceCommit/buildId/
profile binding。Legal/Release L1–L8 未签。N6 ShengMo 已按 owner 2026-12-01 转未来
backend（当前 SolveSpace SaaS-only）。这是 **stop-ship**，不是“以后补 SBOM”。

### 7.2 选项

- **方案 A（推荐）**：**移除/隔离 GPL，SaaS-only 交付**：
  - Slvs 仅作为独立 GPL C-ABI plugin/worker 组件，SaaS profile；不得进入
    `imodeljs.node`、默认包、on-prem 产物或 Delivery root；
  - 提供 GPL COPYING/NOTICE、第三方 notices、source offer（含对应源码获取方式）；
  - 生成文件型 SBOM（CycloneDX/SPDX），含 license allow/deny 策略与完整组件；
  - 产物签名/attestation/provenance（sourceCommit/buildId/profile 绑定）；
  - artifact scan/CI 强制；on-prem/default 产物扫描失败即拒绝；
  - 现有含 `slvs.node` 的 artifact（如 backend-20261129b 预览）由 Legal/Release
    决定隔离/撤回/通知/source offer 补救，并记录处置；
  - Legal/Release 签 L1–L8 后再进入 Stage 1。
- **方案 B**：保留 embedded `slvs.node`，补齐 GPL notices/source offer 并限制分发。
  仍与“on-prem/default 禁止 libslvs”红线冲突，且 `imodeljs.node` 内嵌 GPL 风险高；
  不推荐。
- **方案 C**：停止 solver/发布，直到 Legal 结论。安全但阻塞；可作为 A 未获批时的
  保守回退。
- **方案 D**：工程自行判断 GPL 合规/继续发布。禁止；必须 Legal/Release 签字。

### 7.3 推荐

**方案 A。** Legal/Release 需逐项关闭（L1–L8，ROUTE §3.6）：

| ID | 决策/证据 | 签什么 |
|---|---|---|
| L1 | GPL source offer（Slvs/ICU/OpenOffice）与获取方式 | Legal 接受文本/分发方式 |
| L2 | SPDX/license policy（allow/deny、GPL 隔离） | Legal/Release 批准 |
| L3 | 101 missing package licenses 的清单/处置 | Legal 接受风险/补齐 |
| L4 | ACIS NOASSERTION / 商业许可边界 | Legal/商业 owner |
| L5 | ICU/OpenOffice GPL text hits | Legal 结论 |
| L6 | on-prem/default exclusion + artifact scan | Release/Security 验证 |
| L7 | signing/attestation/provenance 方案与身份 | Release/Security/KMS |
| L8 | existing artifact disposition + final release approval | Legal/Release 签 |

### 7.4 失败判据

- default/on-prem/Delivery root 含 `slvs.node`/libslvs；
- 无 COPYING/NOTICE/source offer/第三方 notices；
- SBOM 缺失/不完整/不解析 license allow-deny；
- signature/attestation 缺失、不可验签、未绑定镜像/产物 digest；
- provenance 缺 sourceCommit/buildId/profile；
- `check-release-hygiene` 失败仍发布；
- Legal/Release L1–L8 未签，或工程自行宣称合规；
- 把 N6 ShengMo 未来能力当当前 on-prem 方案。

### 7.5 回滚

- 移除/隔离 Slvs plugin，使用 stub/无 solver；不把 libslvs 放回核心；
- 回退打包/发布配置，保留 legal hold；
- 不删除既有 artifact 记录；按 Legal 处置；
- 不因回滚而宣称 on-prem 可用。

### 7.6 依赖

N7、N6（future）、Release owner、Legal、Security/supply chain、ADR-G0-19、
ADR-G2-06、D23、U9/U12。

### 7.7 Owner 与关闭证据

- **Owner**：Legal 签 L1–L8；Release owner 签 artifact disposition/发布门；
  Security/Release 签 SBOM/signature/attestation/provenance；ARB 接受 profile。
- **关闭证据**：
  1. default/on-prem/SaaS 3/3 profile gate PASS；
  2. artifact scan 无 GPL 进入核心/on-prem；
  3. SBOM（CycloneDX/SPDX）+ license policy 结果；
  4. COPYING/NOTICE/source offer 归档；
  5. signature/attestation 验签记录 + 镜像/产物 digest 绑定；
  6. provenance sourceCommit/buildId/profile；
  7. Legal/Release L1–L8 签字；
  8. existing artifact 处置记录；
  9. `check-release-hygiene` PASS（发布模式）。

---

## 8. 最小 Stage 1 签字集（Checklist）

> 下面是最小集；缺任一签字，Stage 1 不启动。签字不能由本包替代，也不能用“已批准
> 方向”代替“已完成/已冻结”。角色名按现有治理口径，不预填人名。

- [ ] **Owner**：Stage 1 入口 go/no-go；gate-only 提交与证据策略；Hub 等价声明或
      Stage 1 入口修订（S0B-ARB-05/06）；确认不发布、不云部署、不 on-prem/default。
- [ ] **ARB**：config 容器/BIS 基类/overlay/cache/inactive 写/A1 audit（S0B-ARB-01）；
      cursor/Final RPC/ghost-hidden/edit-at-cursor/roll-forward（S0B-ARB-02）；
      schema/port/ABI freeze（S2/D19/S9）；N10 阈值表（S0B-ARB-04）。
- [ ] **Security owner**：N8 沙箱/权限/cgroup/pidfd/seccomp/LSM/attestation
      （S0B-ARB-03）；tenantId no-fallback/身份来源（S0B-ARB-04）。
- [ ] **Legal**：N7/GPL artifact disposition、notice/source offer、SBOM/license
      policy、L1–L8（S0B-ARB-07）。
- [ ] **Release owner**：artifact/release gate、signature/attestation/provenance、
      无 release tag/publish、受控证据 store（S0B-ARB-06/07）。
- [ ] **Hub/backend owner**：Hub 等价环境、生产形状 OAuth 边界、lease/TTL、
      human-vs-service 归因、checkpoint e2e（S0B-ARB-05）。

**附加确认（非签字但必需）**：
- Solver owner：N8/N10 实现与容量证据；
- Data/Config owner：A1 audit/迁移证据；
- 证据 store owner：INDEX/SHA-256/访问控制；
- 所有 owner 确认：不宣称 Stage 1 已进入、不宣称 schema/port/ABI 已冻结、不宣称
  N7/GPL 合规或生产 Hub 已通过。

---

## 9. Decision → Gate → Evidence 映射

| 决策 | Gate 项 | 当前状态 | 关闭所需证据 | 签字 |
|---|---|---|---|---|
| S0B-ARB-01 Config 容器 | S3/S8、D11/U6、schema freeze | Owner D27 方案 A 方向已批；**方案 A 首片 + overlay 求值 + direct-edit/editor/IPC 文档级拒绝已实现/验证**（独立 LubanConfig、single active、inactive 写拒绝、config epoch、A1 级联+audit；ConfigEvaluation/Container/Gate 40/40；direct gate 100/100）；BriefcaseDb/HubMock 7/7 + 隔离真实本地 Hub config e2e 64/64 已实现/验证；config 写 lease/ACL/version/window/rebuild 编排 16 tests；stableId P0/tree DTO 1.87.0 已实现；显式 1.0.3 stableId/回填迁移已实现；PartStudioMigration legacy-source stableId 合成/undo、literal cache key、durable rebuild marker、MS transport/session/ACL 变体未做 | 2 config 真实 BIS fixture；cache 隔离/失效；inactive 写零写；删除级联+audit；旧 fixture/迁移回滚；ARB schema ADR；上述集成项 | ARB + config owner |
| S0B-ARB-02 Cursor/Final | S3/S7、D25、ADR-G2-11 | 会话级首切片已做；RPC/持久化/edit-at-cursor/ghost-hidden 未定 | 会话隔离；deny 零写/零 txn/零 warm；stale fail-closed；真实几何 Final 不变；RPC 前 precheck；无持久化/schema | ARB + editor/backend |
| S0B-ARB-03 N8 安全 | N8、未来发布 | 本地 Windows Job Object + WSL2 Linux Docker containment PASS；binding SHA-256 attestation；生产 cgroup/K8s/seccomp/LSM/CI 属未来发布 | 本地/LAN containment + required fail-closed + attestation；安全签字；生产集群证据转发布里程碑 | Security + native |
| S0B-ARB-04 N10 | N10、本地/LAN Gate | 本地容量 benchmark PASS（24 场景/756 warm/135 cold）；**D27 阈值已批并编码为 `LUBAN_SOLVER_PROFILE`（single-user/local-lan）**；missing-tenant 本地 Hub/MS 真实栈 e2e **94/94 PASS**（含 host contract 零 admission）；targeted profile/queue/runtime tests PASS | ARB 确认阈值与身份源/allowlist 运维；边界/默认值/真实 worker 证据 | Solver + platform/security + ARB |
| S0B-ARB-05 本地/LAN Hub | S4/S5、本地全栈、0b Gate | 本地/LAN 全栈 **55 PASS/0 FAIL/3 UNKNOWN**：LAN IP/容器视角、双用户 ACL、会话隔离、单写租约、checkpoint 回读、备份/恢复 PASS；第二物理机、checkpoint REST download、deny audit UNKNOWN；**D27 已接受 3 UNKNOWN** | owner/ARB 签字确认；清理记录；生产 OAuth/lease TTL 转发布里程碑（D26） | Owner + Hub/backend + Security |
| S0B-ARB-06 证据/提交 | 证据治理、0b 出口 | **INDEX 72/72 已入 repo 外 store**（SHA-256 `7A383414…CF09`；final10 288/3337 + D27 实现验证）；public 验证 16/17 + hygiene 经本地 1.86.0 artifact 刷新 PASS（dirty 非发布）；历史 P0-07 sweep + X-28；**D27 授权 gate-only commit/push，第一批已 push，第二批已提交（public `339d7824` / private `f9a097e`）** | commit hash 与 CI；冻结点重跑；无 release/tag/publish；回滚演练 | Owner + Release + Security |
| S0B-ARB-07 N7/GPL | N6/N7、U12、本地/LAN 法务 | synthetic 17/17；真实 artifact 3/3 FAIL；Legal/Release 未签 | 内部使用/局域网交付是否构成 distribution 的法务结论；如构成：notice/source offer/provenance；生产 SBOM/signature/attestation 转发布里程碑（D26） | Legal + Release + Security |

**派生 Gate 项**：

| Gate 项 | 依赖决策 | 进入 Stage 1 前必须 |
|---|---|---|
| Schema/port/ABI freeze | 01 + 02 + S2/D19/S9 | ARB 签字；temp schema 不提升；旧 fixture/迁移证据 |
| Stage 0b 证据治理 | 06 | 受控 store + 可复现提交 + sanitized 公开面 |
| 0b Gate 总判定 | 01–07 | 所有项严格关闭；无开发-only/延后/G1 residual 例外 |

---

## 10. 推荐执行顺序（不改变 Gate）

1. **S0B-ARB-06 先决**：先取得 commit/evidence 授权，把 gate-only 代码/测试与
   manifest 固化，否则后续证据无法复现。
2. **S0B-ARB-01 + 02 并行**：config 容器与 cursor/RPC 语义是 S3/S7/S8 与 schema
   freeze 的直接前置；先 ARB 决策，再实现/证据。
3. **S0B-ARB-03 + 04 并行**：N8 sandbox 与 N10 租户/阈值可共用 worker/queue
   测试环境；Security/platform 一起签。
4. **S0B-ARB-05 贯穿**：Hub 等价环境可与 lease/归因/checkpoint 实现并行；owner
   等价声明/入口修订是 Stage 1 入口的硬条件。
5. **S0B-ARB-07 最后收口**：N7/GPL artifact 处置与 L1–L8 依赖 packaging/legal/
   release，不能由工程自行关闭；在任何发布前完成。
6. 以上全部关闭后，才由 Owner/ARB 按 §8 最小签字集判定 Stage 1 入口；此前
   **Stage 1 不启动、schema/port/ABI 不冻结、不发布**。

---

## 11. 不宣称

- 本包是 **决策输入**，不是 ARB/Legal 签字、不是 ADR、不是冻结、不是 Stage 1
  入口判定或发布授权；
- D27 仅批准记录的方向/本地阈值；不宣称其余 S0B-ARB 推荐已获 ARB 批准；不宣称
  config/cursor/N8/N10/Hub/evidence/N7 已关闭；
- 不宣称 Stage 1A 已启动、schema/port/ABI 已冻结、N7/GPL 合规、ShengMo 可用、
  生产 Hub/生产 OAuth/lease/TTL/human-vs-service 已通过；
- 不宣称本地 Hub/HubMock/测试 OIDC 等于生产 iModelHub/生产 OAuth；
- 不改变 G0/G1/G2/G3；Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
