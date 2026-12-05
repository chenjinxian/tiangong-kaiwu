# Stage 0 决策登记册（2026-12）

> 状态：**Draft / Proposed；非 ARB 签字、非冻结、非实现授权。**
> 本文是 Stage 0 的单一决策登记入口；具体证据/方案见
> `ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`。其他文档的 Stage 编号/
> 执行顺序以修正版计划为准；旧 “topological schedule/treeIndex only display”
> 表述已被 **history-ordered DAG** 取代。

## 1. 决策状态

| ID | 决策 | 建议方向 | Owner | 状态 | Stage 0 证据 |
|---|---|---|---|---|---|
| **D17** | 身份 | **K1 分层**：extractor 拥有 sketch loop/region；kernel 拥有 B-rep face/edge（kernel ID 不作 region ID）；additive `stableId`；`RegionRef` 主 fragment/方向签名 + 精确 resolver；`TopologyRef` scope/0/>1 guard；FC-A..G；plane/face 源跟踪/detached；依赖索引/预检；solved 状态分离 | 总架构师 + WS1 | **Owner+ARB approved plan A 2026-12-01（owner acting as ARB）**；full spline out-of-full/M5 later；未冻结 | K1/W4 12/12 + S7 |
| **D19** | Manifest/params | shared JSON 单一来源；顶层 `paramsVersion`；`interfaceVersion+manifestHash+paramsVersion+solver/kernel` 握手；sketch 纳入；旧 fixture | 总架构师 + WS2 | Proposed；ADR-G2-01/manifest dry-run/contract tests；S6 read-only + temp 7-entry write/import gate PASS；34 入口 inventory 完成；**schema 1.0.2 持久版本记录 + 34 入口产品 gate 已接线；真实栈 E2E v1 47/47 + 前端 2/2、v2 93/93（真实 changeset inbound/positive push/hostile 状态/ACL）PASS（scoped）**；`DOC_VERSION_MISMATCH` inbound 已由服务端本地版本预检可达（R13；unit/HubMock + 真实栈 88/88 PASS）；D27 已授权并完成 gate-only 提交/推送（public `a72bb2e…`/`339d7824`，private `2d740b5…`/`f9a097e`）；**仍 OPEN：ARB/schema freeze、#33/#34/#18 入口残余处置** | ADR-G2-01/09 + S6 + real-stack E2E |
| **D11** | 历史/图/端口 | **history-ordered DAG**；EDE 只存储/通知；端口模型选 **port/edge elements + 所有权**（S2 已证 feature-level metadata 不足）；instance/part/body 生命周期；config overlay；fault/repair；pattern feature-set order | 总架构师 + WS2 | Proposed；S2 decision/S7/S8/S9 temp prototype PASS；S3/S7/S8 real-geometry PARTIAL/PASS；产品 pre-EDE L2/config/cursor/cycle seams BLOCKED；**Owner+ARB approved S9 plan A 2026-12-01**；schema/BIS mapping freeze open | S1/S2/S3/S4/S7/S8/S9 |
| **D20** | Undo/cache/push | 应用层 operation group 权威；per user/tab/session；push 边界诚实（native `startCreateChangeset` 立即清 undo，必须 forward-revert/new-version）；revisioned per-port cache；preview 零写；opId/idempotency；pull rebase 后强制 L2 重算；pull undo 边界=after incoming，本地 pending reverse/reinstate | 总架构师 + 平台 | Proposed；S4/S5 本地+HubMock+真实本机 Hub core pull/push PASS；client lock semantics PASS on lock-enabled copy；product default lock/lease/attribution/production UNKNOWN；S3/S7/S8 real-geometry PARTIAL/PASS（product seams BLOCKED） | S4/S5 + C3/C7 + W4 CACHE |
| **D21** | Solver 语义 | 语义 IR；过约束接受/诊断；结构化 DOF/conflict；确定性欠定解；显式 anchor/fix；持久子元素绑定；native 复合约束；units/tolerance | 总架构师 + solver owner | Proposed；N4 枚举契约 59/417 + 47/152 PASS（status/DOF/failed IDs/redundant 全一致）；N6 未开始（当前 SolveSpace，未来替换）；arbitrary geometry/independent solver 不宣称 | N4/N5 + conformance |
| **D23** | Native solver | C ABI core + thin NAPI；Slvs C plugin（SaaS，**必须进程隔离**）；ShengMo static（内部 C++，语义一致）；owner thread；两阶段 async/txn；N2/N8 隔离；canonical build/SBOM/provenance；**Slvs handle 必须 <0x4000 或 remap，C ABI fail-closed** | Native owner + 总架构师 | Proposed；N1/N3/N5/N8 prototype/N10 benchtop/N11/N9 temp PASS；N4 枚举契约（matrix+attribution）PASS；N2 in-process FAIL；N6 FUTURE/NOT STARTED（当前 SolveSpace，未来自研）；N7 artifact prototype PASS/real artifact FAIL/legal open；N8 production、N9 product 集成 open；arbitrary geometry/independent solver 不宣称 | N1–N11 |
| **D15** | 账本/checkpoint | 现有窄闭环 + 生命周期/规模；branch/merge 后置 | 总架构师 + 数据 | Proposed | DM-01 + scale |
| **D18** | 数据最小集 | typed tabs/Workspace/version refs/config/reference 最小集；Phase 1 单写+多读；不称工业数据管理 | 技术负责人 + 总架构师 | Proposed；S8/S9 temp schema prototype PASS；schema/BIS mapping/freeze open | S8/S9 + typed tab/version-ref pilot |
| **D24** | Gate-only 实现 | **Owner 2026-12-01 执行方案 A**：授权 0b 内 gate-only 产品实现（S6/S3/S7/S8/N8/N9/N10/NoLocking），须 AIRR/ADR/回滚/失败判据；不做功能广度、不发布、不云、不 on-prem/default；N6 ShengMo 转为未来 backend，当前 SolveSpace SaaS-only | Owner | **Approved 2026-12-01**；NoLocking 修复 + new-source real-stack e2e PASS（productDefaultPathPass=true）；S6 schema 1.0.2/store/migration + 34 入口 gate + TOCTOU core 钩子；真实栈 E2E v1 47/47 + 前端 2/2、v2 93/93（真实 changeset inbound/positive push/hostile 状态/ACL enforce）PASS（scoped）；local-sink 单源化 + `finalizeSession` abandon-before-close；L2 planner 首切片（updateParams/suppress/sketchConstraint）+ cursor/Final 会话视图；N9 全路径预认证 + post-op 预测 + EDE guard + 两阶段 rebuild + group/pull 预检 + group 永久限制/微窗口/FeatureService neutral-guard；N8 worker 栈 + Windows Job Object + Linux 进程组/PDEATHSIG + cgroup v2 opt-in + pidfd + attestation + 本地镜像/CI/SBOM scaffolding；N10 tenant queue/config、Hub tenantId 缺失 fail-closed；全 suite 288 files/3337 pass/1 expected/24 skip、tsc 0 错；D27 第二批 config/N10/N9-01/02 与第三批 config overlay/直接编辑拒绝/BriefcaseDb/N10 missing-tenant 真实栈/N9 残余 writer guard 已实现/验证；第一批、第二批已提交（public `339d7824` / private `f9a097e`），第三批已提交（public `aab9b2bba1` / private `154a777`）；第四批已提交（public `1affe65267` / private `448092c`）；第五批 stableId 1.0.3 已提交（public `945c8df` / private `85923e0`）；第六批 R13 证据已提交（public `f0d48717` / private `23e17c6`）；第七批 core commit/read hooks 已提交（public `7bf4fbc` / private `73bcfed`）；Stage 1 仍 NO-GO | AIRR + gate 实现/证据 |
| **D25** | 0b 剩余口径（Owner 2026-12-01） | **S3 cursor/Final：会话级、内部 API 先行**（不落库、不冻结 RPC）；**N9 同步求值：全路径预认证**（不接受未认证 miss 的 params 回退，接受大重构）；**N10 solver 租户键：要求 Hub tenantId，缺失 fail-closed**（不 fallback iTwin/user）；**N8：现在投入原生实现**（Windows Job Object/kill-on-job-close、native 求解中实时心跳/取消；必须如实报告可行性） | Owner | **Approved 2026-12-01**；对应实现/设计进行中；不改变 Stage 1 NO-GO | 本册 + 后续实现证据 |
| **D26** | Stage 1 环境范围（Owner 2026-12-02） | **Stage 1 目标环境 = 本地 + 局域网**；按 Phase 1 单写者/多只读口径；不要求生产云/公网/registry 发布/K8s 集群/多架构/生产 OAuth/OIDC/远端 CI/签名 SBOM。生产项转未来发布里程碑，不作为 Stage 1 入口证据。本地/LAN 仍要求：本地 Hub/MS/web 全栈、会话隔离、ACL、单写租约、审计归因、checkpoint 回读、备份/恢复；N7/GPL 仍按内部使用/分发事实由法务判定；schema/BIS/config/cursor/N10 决策仍必须关闭 | Owner | **Approved 2026-12-02**；本地/LAN 证据 **55 PASS/0 FAIL/3 UNKNOWN**（LAN IP、双用户 ACL、会话隔离、单写租约、checkpoint、备份/恢复 PASS；第二物理机、checkpoint REST download、deny audit UNKNOWN）；Stage 1 仍未启动，其他 Gate 不放宽 | 本册 + 本地/LAN 证据 |
| **D27** | Stage 1 本地/LAN 决策包（Owner 2026-12-02） | **一次性批准推荐方案**：schema/BIS freeze **方向**按 1.0.2（最终 BIS 基类/容器/索引/时点仍须 ARB 签字，不因 D27 自动冻结）；config 方案 A（单树+overlay、config-scoped cache、inactive 写拒绝、A1 级联+audit）；cursor/Final Stage 1 仅会话级内部 API（不持久化/RPC 冻结）；N10 本地阈值（pool 2、per-tenant 8、global 32、queue-age 5000ms、solve 10000ms、starvation 2000ms）；N9-01 保持零写 + 指标、N9-02 冷重建 cross-scope 多源 fail-closed、N9-03 接受边界级检测、N9-04 接受非快照一致读；本地/LAN 3 UNKNOWN 接受为冻结证据（第二物理机环境限制、checkpoint storage+open 回读、deny audit 例外）；备份接受在线 best-effort；N7/GPL 按内部使用/分发事实处理；**授权 gate-only commit/push（不发布/tag）** | Owner | **Approved 2026-12-02**。实现验证：config 方案 A 首片 12/12（独立 LubanConfig、single active、inactive 写拒绝、config-scoped cache、A1 级联+audit）+ overlay 求值（FeatureEngine/N9/preview/group/tree/config epoch）+ direct-edit/editor/IPC 文档级拒绝 + BriefcaseDb/HubMock 7/7（schema import、只读零写、legacy 不迁移、half/future fail-closed、push/pull/reopen、pull epoch 失效）+ 隔离真实本地 Hub config e2e 66/66（含显式 1.0.2→1.0.3 迁移，in-process production pull handler）+ config 写 lease/ACL/version/window/rebuild 编排 16 tests + stableId P0/tree DTO 1.87.0 + N9 R4/R13/R14/R15 产品面闭合；N10 `LUBAN_SOLVER_PROFILE` 编码 `single-user`/`local-lan` + missing-tenant 隔离本地 Hub/MS 真实栈 94/94；N9-01/N9-02 + R1/R2/R3/R5–R10 残余 writer 窗口 guard（4 个窗口测试文件 17 tests）；D27 targeted 10 files/213 + freeze targeted 24/24；final10 全量 288 files/3337 pass/1 expected/24 skip、tsc 0；受控 store INDEX 72/72、SHA-256 `7A383414…CF09`。第一批 gate-only 已提交（public `a72bb2e…` / private `2d740b5…`），第二批已提交（public `339d7824` / private `f9a097e`），第三批、第四批、第五批 stableId 1.0.3、第六批 R13 证据已提交。真实外部 Hub e2e 已提供（66/66 scoped；MS WebSocket/session/ACL 变体未跑）；显式 LubanCAD 1.0.3 stableId/回填迁移已实现；PartStudioMigration legacy-source stableId 合成/undo、literal cache key、R13 client-declared protocol、geometry/tile/native 读快照、跨进程协调、ARB schema freeze、N7/GPL Legal 与最终签字仍 OPEN；Stage 1 仍需全部关闭 | 本册 + final10/D27 实现证据 + commit |
| **D28** | Stage 1 合并签字 | **Owner chenjinxian 2026-12-02 承担 S1–S10 全部签字责任**；批准 1.0.2 方向、独立 `LubanConfig`、显式 stableId、config epoch+全量失效/有 overlay 即拒、session-only cursor、N10 服务端 allowlist、N8 本地/LAN 进程 containment 范围、N7/GPL 仅内部使用/不分发；N9 R4/R13/R14/R15 不豁免；Stage 1 入口仍需 E1–E8 工程关闭和最终冻结点复核 | Owner | **Recorded 2026-12-02**；签字文件 `STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md`。合并签字不冒充独立 ARB/Security/Legal/Release 意见，不关闭工程证据，不改变 G0–G3。 | 签字文件 + 本册 |

## 2. 必须补充的架构对象

- `LubanPart`（至少 name/material/appearance/body identity；Part Number/Revision/
  state 受 D1 冲突约束，见 U3）
- `LubanFeatureInstance`（pattern/mirror 实例、skip、实例属性/配置）
- `LubanConfigOverlay/Value`（单树 + config 列/覆盖；不是 per-config 树）
- fault/repair 状态/记录（missing-ref/healthy moment/1:1 replace/release blocker）
- feature-set 输入（pattern/mirror 按 feature-list order 选择）
- 端口模型：S2 已决定 **port/edge elements + feature ownership**；ARB 签字前不冻结
- `paramsVersion`/manifest/handshake；solved state 派生缓存。
- **S8/S9 的 `LubanStage0` 1.0.0 只是 temp 语义原型**（含上述对象、删除级联、
  instance/config/fault），不是最终 schema；基类/几何映射/cleanup policy 未定，
  不得提升为产品 schema 或 ARB 证据替代。

## 3. Stage 0a/0b 与执行

- **0a**：S1–S4、N1/N3/N5、ADR/AIRR/decision register/stage map；无产品代码。
- **0b**：S5–S9、K1、N2/N4/N6/N7/N8/N9/N10/N11、GPL artifact inventory/legal、
  SBOM/CI/canonical native；无产品代码。EDE 侧 S5（本地 rebase+HubMock outer
  pull）/S6（read-only + temp 7 入口写/import 门）/S8/S9（temp BIS 原型）/
  S3/S7/S8（temp L2 gate + real-geometry harness）已有可复现证据，但真实 Hub
  产品默认 lock 路径/lease 语义/生产 OAuth/用户归因（core pull/push 与 client
  lock semantics 已过）、S6 产品 gate、L2 产品集成（real geometry 已测；
  pre-EDE/cycle op seam open）、schema freeze、cleanup policy 与 owner/ARB
  复核未关；
  native 侧 N2/N7 + N8 生产/N9 产品为 0b/owner/legal 未关项（严格指令不得
  延后到 Stage 1）；N6 已按 owner 澄清转未来 backend（当前 SolveSpace）；
  N4 枚举契约已过（arbitrary geometry/独立 solver 不宣称）。
- **Stage 1**：只有 0b 通过 + owner/ARB 签字后启动；不得提前冻结 schema/port/ABI。
- 当前已启动的验证：EDE S1–S9（S5 local+HubMock、S6 read-only+temp write/import、
  S3/S7/S8 temp L2 gate + real-geometry harness、S8/S9 temp prototype）、native
  N1–N11、K1、ADR/需求矩阵、独立复核；S3/S7/S8 real-geometry PARTIAL/PASS，
  但 product pre-EDE L2/config/cursor/cycle seams BLOCKED。
- EDE 证据清单：`STAGE0B-EVIDENCE-MANIFEST.txt`（仓外受控证据库
  `stage0-20261201`）SHA-256
  `b8dde77fe83347e36f232ec4c726d7d2e4b4c23b7c02efc40b773ea91fc17013`；
  HubMock outer pull addendum V2 `STAGE0B-EVIDENCE-MANIFEST-V2.txt` SHA-256
  `726444ebadc3e25026803083de745f859176a17278390278ca6415d1e3304adb`；
  L2/S6 addendum V3 `STAGE0B-EVIDENCE-MANIFEST-V3.txt` SHA-256
  `87640f6b92105cbf3863284720b7e19af594ff60bfa6c4dc998934ee074db5c6`；
  已转存受控库，不是发布/冻结证据；Stage 0 退出前仍须 owner/ARB 复核。
- S6 product inventory：[`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`](./S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md)；
  34 顶层入口；初始分析时产品无持久 paramsVersion/schemaVersion、产品 gate 未实现
  （后续 2026-12-01/02 已实现 schema 1.0.2 + 入口 gate + 真实栈 E2E scoped PASS，
  见 D19 与 S6 文档 §7）；inventory 本身只读分析，不是 gate 证据。
- K1 证据：`K1-EVIDENCE-MANIFEST.json`（仓外受控证据库 `stage0-20261201`）
  SHA-256 `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
  20 artifacts 全部哈希复核（0 mismatch）；W4 12/12、26 regions/25 unique、
  wave-f collision、wave-f op8 65542、cubic attribution 4.24/4.27 vs sampling 0、
  kernel 15/15；K1/S9 决策已由 owner 以 ARB 身份批准，但未冻结。
- Native 证据清单：`STAGE0B-EVIDENCE-MANIFEST.json`（native 批次，仓外受控证据库
  `stage0-20261201`）；v2 SHA-256
  `7e2f26d2a6606b69cc79fc05a2a4c8ce1ed0f81c4b5c100325b55498657c1689`
  （sidecar `aacfb38f...ed7e52a2`；v1 `d1426ba9...` 保留对照）；40 workspace +
  11 只读外部输入；`productReposModified=false`；N10 最终 4 accepted/8 rejected、
  累计 9、depth 4；N8 最终 176ms（早期 193ms）。
- N7 证据：`STAGE0B-N7-EVIDENCE-MANIFEST.json`（仓外受控证据库 `stage0-20261201`）
  SHA-256 `e300d08f8dfbfabf9613d4dbcaeace5fa11964a41a02d7ed4b1cdcebc4d1b1f3`
  （sidecar `b1743237...709b2`）；35 temp 文件 + 11 只读输入；当前 artifact
  含 `slvs.node`，无 slvs COPYING/NOTICE/source offer/SBOM/signature/attestation；
  CycloneDX 6 组件原型，10/10 gate 期望满足，真实 artifact 3/3 FAIL；legal open。
- Real local Hub 证据：`REALHUB-S5-MANIFEST.txt`（仓外受控证据库 `stage0-20261201`）
  SHA-256 `7DD5A9EEDBDFF47FE3EEC87B7BE085117814967D9DBE290A36F3985570AF0953`；
  briefcase 6/7、cs1/cs2、download/open/push/pull/duplicate PASS；lock/conflict、
  `userCreated` 归因、EDE indirect over Hub、schema upgrade UNKNOWN；测试 iModel
  `b1d45918-...` 未删除（HITL）。

## 4. 未决 owner/ARB/法务事项

> 文档指针：schema/BIS 1.0.2 方向的冻结依据/ARB 未决项见
> [`ADR-G2-12-schema-bis-freeze-local-lan.md`](./ADR-G2-12-schema-bis-freeze-local-lan.md)；
> N7/GPL 内部使用 vs LAN 交付的 Proposed 分析见
> [`N7-GPL-INTERNAL-USE-POSITION-2026-12.md`](./N7-GPL-INTERNAL-USE-POSITION-2026-12.md)。
> 两者均为 Proposed，不改变本册 D26/D27 记录，也不构成冻结/Legal 签字/Stage 1。

| ID | 事项 | 权限 | 证据关闭 |
|---|---|---|---|
| U1 | Region：extractor fragment/direction vs kernel persistent loop/face；对称/多交叉 spline 类别；cubic attribution 与 wave-f 挤出缺陷；**Owner+ARB approved plan A 2026-12-01（fail-closed/out-of-full，M5 后置）** | 总架构师/ARB/kernel | K1/W4 12/12；ARB approved；schema freeze open |
| U2 | stableId/dependency index/plane source/破坏性编辑默认 | ARB | K1/W4 |
| U3 | D1 Part Number/Revision/state 冲突；Phase 1 Part 暂只保留 name/material/appearance/body identity，PN/revision/state 待 D1 修订或移除 | Owner | D1 修订 |
| U4 | 端口 schema：feature-level edges+metadata vs port elements；S2 已选 port/edge elements + ownership，待 ARB 签字 | ARB | S2 |
| U5 | instance/part/body/composite/boolean 语义与 Phase 1/2 边界；temp BIS 原型已过；**Owner+ARB approved S9 plan A 2026-12-01（语义对象/所有权，BIS 基类留 schema ADR）** | Owner/ARB | S9；BIS mapping/freeze open |
| U6 | config overlay 语义/缓存/release identity；**Owner+ARB approved A1（删除 feature 级联 config values + audit）2026-12-01** | Owner/ARB | S8/S9 |
| U7 | undo authority/push/per-tab/per-user/跨 push；本地 operation group 已过；pull undo=after incoming 待批准 | Owner/ARB/G1 | S4/S5/S7 |
| U8 | solver 过约束/欠定/anchor/subelement/composite；N4 枚举契约（matrix + 47 conflict/redundant）已过，arbitrary geometry 不宣称 | ARB/solver | N4 |
| U9 | D23 ABI/backend/GPL/ShengMo/async/process isolation；N1/N3/N5/N8/N10/N11 与 N4 枚举契约已过；GPL open；ShengMo future/not started | ARB/legal/native | N1–N11 |
| U10 | EDE gating/scale/pull；S5 local+HubMock、S6 read-only+temp 7 入口、S3/S7/S8 real-geometry PARTIAL/PASS；真实 hub（core pull/push PASS；client lock semantics PASS on lock-enabled copy；product default lock path/lease/attribution/production UNKNOWN）、S6 产品 gate（inventory 已完成）、L2 product pre-EDE/cycle seam（real geometry 已测）、schema freeze 未关 | ARB/backend | S1–S9 |
| U11 | 文档权威/stage map/decision register/命名 owner | 技术负责人 | 本册 |
| U12 | GPL 当前 `slvs.node` artifact 处置/SBOM/legal；N7 remediation synthetic 17/17、真实 artifact 3/3 FAIL；Legal/Release L1–L8 未签 | 法务/release | artifact inventory/opinion |
| U13 | 1C/TrueForm/ShengMo 时间线与 Phase 1 口径 | Owner | 独立 ADR |

## 5. Stage 0 出口核对（Draft）

> 2026-11-30 独立红队复核发现已处置（Part/D1、强制隔离、plugin ABI、history
> order、K1 分层、schema 对象、fault、ShengMo、证据 manifest、S3/S7/S8 temp
> gate、S6 read-only+temp write/import、pull undo 边界）；剩余项见本表与
> `ROUTE` §3.7。

| Gate | 项目 | 当前证据 | 状态 |
|---|---|---|---|
| 0a | S1 EDE 语义/规模 | PASS with fault caveat（callback 异常吞掉、cycle poison；L2 必须 session-fatal） | 条件通过 |
| 0a | S2 端口模型 | PASS；port/edge elements + feature ownership（ARB 未签字） | 条件通过 |
| 0a | S3 rollback/suppression | temp L2 gate 5/5；**real geometry test**：真 sketch+extrude/native BRep、cursor/suppression/hidden/config/cycle 实测；产品无 pre-EDE L2/fault seam，deny 可致 ok+stale；产品 gate 按严格指令须 0b 关闭，但需产品代码，待 owner 裁决 | real-geometry PARTIAL-PASS；product BLOCKED |
| 0a | S4 undo/push | 本地 + HubMock + real local Hub push/changeset/creator-owner link PASS；Hub REST exclusive/shared lock PASS；client lock semantics PASS；**new-source product default lock path PASS**（baseline→download→no NoLocking→ServerBasedLocks→exclusive/conflict/release；old decoy 复现缺陷）；Hub 无 lease/TTL、`userCreated`/human-vs-service 未建立；checkpoint 路径未同等级 e2e | 未关（lease/attribution） |
| 0a | N1/N3/N5 | PASS（prototype；N3 仍需两阶段 txn） | 条件通过 |
| 0a | ADR/AIRR/需求矩阵 | ADR-G2-05/06/07/08 draft 已建；D19/D15/D18/需求矩阵/AIRR 归并仍待 owner/ARB | 部分完成 |
| **0a Gate** | | S3 产品 pre-EDE L2 集成（real geometry 已测）+ S4 hub push + ADR/AIRR + owner 复核 | **未通过** |
| 0b | S5 pull/apply | **core PASS**：local rebase+HubMock + real local Hub cs1/cs2/cs3、duplicate、EDE indirect A=30/B=31/C=32、B pull+cache；Hub REST lock PASS；client lock semantics PASS；**new-source product default lock path PASS**；lease API absent、`userCreated`/schema upgrade UNKNOWN；checkpoint 路径未同等级 e2e | 未关（lease/attribution） |
| 0b | S6 版本门 | read-only + temp 7 入口 gate PASS；34 入口 inventory 完成；**schema 1.0.2 + store + 显式迁移 + 写入口接线**；**pull pre-apply 只读探测已实现**（HubMock legacy/missing/higher/unknown/invalid 拒绝，B 索引/版本记录/挂起事务不变）；**push merge-pull 入站预探测已实现**（IPC + auto-push sink）；**TOCTOU 已关闭**（core `beforeApplyChangesets` 下载后/apply 前固定 target 复查，产品钩子比对预探测 target，不等即 fail-closed；core 修改登记 §0.1 并重建；真 HubMock 绕过/过期用例通过）；**#13 createAssembly、#7 saveChanges 汇聚点、#25 SolidModeling 逐方法负例、#22 读路径零写断言、#5 rename 负例已闭合**；S6 负例矩阵 7 产品入口 × 5 状态 + direct-edit/assembly/save/pull/push；全 suite **288 files/3337 pass/1 expected/24 skip**、tsc 0 错（final10，含 D27 config/N10/N9-01/02 变更后重跑；D27 targeted 213/213）。**createAssembly 已加单写租约 + `doc.write` ACL/PEP**（`luban-ipc.createAssembly`；enforce 下 deny/unavailable/缺失身份 fail-closed、零写；默认 off 不变；真实 Hub ACL enforce e2e PASS，v2）。**后续闭合**：#4/#5/#17/#18/#19 all-state 真实 StandaloneDb；#25 18/18 方法 + `isEditWriteMethod`；#10 undo/redo 七入口 all-state；#11 legacy rw open 不升级；#20 auto-push 稳定码诊断；#21 migration 目标/源门；#23 cache changeset guard + epoch；前端五类 DOC_VERSION 拒绝可见/零变更，auto-push 终态不重试。**真实栈 E2E（2026-12-02）PASS（scoped）**：v1 legacy 1.0.1 后端 47/47 稳定拒绝且零写（FeatureOp/preview/group、PartStudio、direct-edit、save、push、createAssembly、undo/redo；briefcase SHA/Hub head/txn/只读 DB 快照不变）、current 控制组正向、前端 Playwright 2/2；**v2 93/93**：真实 remote changesets 验证 benign inbound 应用、positive push（index 3→4、parentId 正确）、legacy inbound 拒绝、missing/higher/unknown/invalid 精确状态拒绝且零写（25 项零写断言）；createAssembly ACL enforce 真栈 admin 允许/非成员 403 零写/Editor 撤权后拒绝/default-off 不变。local-sink 单源化 + `finalizeSession` abandon-before-close（6/6 真实 StandaloneDb；Hub push 结构性未测）。**OPEN：ARB/schema freeze 未签字；R13 已由本地版本预检可达（unit/HubMock + 真实栈 88/88），client-declared protocol 仍缺**；gate-only 提交由 D27 授权，第一批已 push（public `a72bb2e…` / private `2d740b5…`），第二批已提交（public `339d7824` / private `f9a097e`） | 未关（ARB/schema freeze 签字） |
| 0b | S7/S8/S9 | temp BIS prototype + **real-geometry S7 PASS/S8 PARTIAL**；**L2 FeatureGraphPrecheck**（current/projected，deny 零写）；**plan-scoped 执行首切片已落地**：`FeaturePlan` 纯核 17/17、`executeFeaturePlan`/EDE plan guard 10/10、接入 `updateParams`/`setFeatureSuppressed`/`updateSketchConstraint` 7/7（计划节点按 history 排序、计划↔执行集合校验、体在 `txn.end` 前从终端写回、预期 EDE 回调跳过/意外回调记录违规）；**insert/delete/reorder 投影门已前移到 `ensureWarm` 之前**（冷缓存 deny 零写测试：修复前 insert 拒绝触发 `rebuildAll` 写入，修复后 `ensureWarm` 零调用）；**cursor/Final 会话级首切片已落地**（内部 API：cursor feature-id/Final 哨兵、显示树前缀、cursor 期间拒绝全部写/preview/group/rename/reparam、零写/零 txn/零 warm/零缓存；无 cursor 逐字旧行为；视图仅影响树/计划视图，物理几何保持 Final）；**其余 op 迁移、edit/preview-at-cursor、RPC/持久化、EDE 意外回调 session-fatal 策略未做**；**Owner+ARB approved S9 A**；**D27 后 config 方案 A 首片已实现/验证**（独立 LubanConfig、single active、inactive 写拒绝、config-scoped cache、A1 级联+audit，12/12）；overlay 被 FeatureEngine/N9 消费、direct-edit deny、真实栈 e2e、stableId 迁移、最终 BIS 基类/几何映射与 freeze 仍留 schema ADR | planner 首切片 + warm 顺序 + cursor 视图 done；config 首片 done；config/BIS freeze 未关 |
| 0b | K1 identity | **Owner + ARB approved plan A（2026-12-01）**：fail-closed/out-of-full，M5 后置；对称/多交叉 spline 等 out-of-full | 决策通过；schema/port freeze 未关 |
| 0b | N2/N8 | N2 in-process FAIL；N8 **worker 栈 Windows 360 pass/10 skip（19 文件；10 个 Linux-only 测试在 Windows 跳过）**：typed protocol、tenant queue、真实 `slvs.node` child adapter、worker slvs 模式（exit 78）、ready 超时、心跳 watchdog、pool、重启/backoff、租户配置；**产品集成 A/B/C 已落地**：`SolverClient` 生产默认 `Unavailable`（无 in-process 回退）、`solveSketchChecked` 异步走 client、`WorkerSolverClient`+`SolverRuntime`（worker 默认/in-process 回滚截止/off、最小 env 白名单、health/shutdown、`+worker-v1` identity）、读路径 overlay + `getSketchAsync` 认证、同步读不再求解、PIERCE 事务内求解移除、静态 `SlvsSolver` 从 SketchSolve 移除；真子进程测试父进程未加载 `slvs.node`；**硬化 D**：worker IPC disconnect/SIGTERM/SIGINT 自停（父崩溃退出路径）、ready 可选 identity 握手（host 存 stats、mismatch/missing fail-closed、真 slvs mismatch 用例）、runtime pool failed 后按 backoff 重建（health 触发、`worker.resets`）、worker stderr 仅白名单稳定码诊断；**N8 原生（Windows）**：`job_object.node` 实现 create/assign/close Job Object + `KILL_ON_JOB_CLOSE`，父进程 fork 后立即 assign，handle 关闭→子进程退出（真 child 测试 12/12；win32 生产 `required` fail-closed）；`solveWithSlvsAsync` 将 solve 放到 libuv 线程，JS 事件循环在求解期间存活，solve-phase 心跳带 job/token/elapsed + host 有界 liveness watchdog；取消为抢占式（终止 worker/Job Object/进程组，协作式仅 direct protocol）；**N8 原生（Linux，Docker 实测）**：进程组 create/assign/close（leader 校验 + SIGKILL 组）、child `PR_SET_PDEATHSIG(SIGKILL)` + parent-PID 校验、required fail-closed；Linux-only 真实测试 10/10（parent-crash/grandchild/hard-timeout）；缺 addon 的 CI 硬断言失败。**打包/可移植性已关闭**：Linux 完整 `slvs.node`+`job_object.node` 构建（pinned Eigen 3.4.0/mimalloc 2.2.2，Docker 真实 solve/containment 通过）、Windows 本地产物含两 addon + 完整 provenance（未发布）、Linux 原生镜像、CI native gate（未远端执行）。**N8 安全/发布后续闭合**：cgroup v2 opt-in 配额 + cgroup.kill 子树 + required fail-closed（普通 Docker delegation UNKNOWN；production systemd/K8s 未配）；pidfd 固定 leader + start-time fallback；binding file-content SHA-256 attestation；securityCapabilities probe；compose profile + isolated smoke、K8s manifests/Kustomize syntax、runtime-image CI、SOURCE_DATE_EPOCH 使两 addon 可复现、SBOM/sign scaffolding（无 keys）；**后续闭合**：solve-phase liveness watchdog
（`SOLVER_WORKER_SOLVE_HEARTBEAT_TIMEOUT`）、抢占式 worker 终止取消、admitted-job
dispatch token。**OPEN：cgroup delegation/生产配置（systemd/K8s）、parent-crash
无 cgroup 时孙进程、pidfd/start-time fallback WSL2 Docker 真路径 PASS（生产
host/systemd UNKNOWN）、生产 seccomp/LSM policy proof、memory/runtime attestation、
remote CI/registry/signing keys/SBOM actual、cluster apply、multi-arch、容器几何
一致性、native 线程内挂起仅 hard timeout 兜底、Hub tenantId 缺失 fail-closed 的
部署保证** | 未关（生产 cgroup/seccomp/CI/registry/集群/多架构） |
| 0b | N4 | **枚举契约 PASS**：59/417 solve matrix（5/5、19/19）+ 47/152 conflict/redundant（failed IDs 全一致，handle ≥0x4000 根因已修）；arbitrary geometry/independent solver/产品集成不宣称 | 通过（枚举契约） |
| 0b | N6(future)/N7/GPL | **N6 FUTURE/NOT STARTED（owner 2026-12-01）**：ShengMo 尚未研发；当前 SolveSpace 源码，未来自研替换；仅 SolveSpace SaaS-only，on-prem/default 禁止；N6 不再是当前入口，转未来 backend milestone。N7 remediation pack synthetic 17/17，但真实 artifact 3/3 FAIL；SaaS/default/on-prem 13 failed checks/profile；GPL/legal L1–L8/release 必须通过；开发-only 例外已撤销 | 未关（N7 fail；N6 future） |
| 0b | N9/N10/N11 | N9 temp PASS + **solved-cache 产品接线**（独立 LubanSolvedCache schema/store/read认证/pull invalidation；read overlay + certification、read-miss 经 worker、不落 envelope）；**Owner D25：N9 改为全路径预认证、不接受 params 回退**（ADR-G2-10）；认证核心/闭包收集/全写+preview+rebuild+group 预检已实现；**strict readers 已翻转**（miss 抛 `SKETCH_SOLVE_NOT_CERTIFIED`，params/投影回退与 fallback trace 删除，源码扫描门禁通过）；**post-op body/projection 预测已实现**（shadow dirty 源链 → predicted body entries + effective sketch params → bodyEntriesOverride 认证 externalRefs/PIERCE；updateParams/updateSketchConstraint/updateSketch/updateVariables 的 PIERCE/边/面消费按新几何成功，无 in-txn solve）。**仍 fail-closed**：直接源 suppress、delete/reorder order-flip/undo-redo 改体、被编辑草图本身即引用草图、多源 body/多目标/booleanBodies、无预测 1-BRep、冷缓存上游缺失。**EDE guard 已覆盖所有写 op 的 save**（save 前全量预求值、体终端显式写回、预期回调跳过、意外回调记录且绝不求值）。**rebuild 两阶段已实现**（Phase A shadow、Phase B 单事务写状态/体、guard 下零特征求值）。**group 累积预检、pull/import neutral guard、stale-certification TOCTOU 已实现**（group 累积 shadow 认证；pull/import apply 零求值并失效；preflight 前后 txn/changeset 校验失败零写）。**预测/实算一致性 guard 已实现**（提交前 source/terminal/规范化 entries 哈希，偏差零写）。**group 成员逐个比对、缓存原子发布、跨 scope ready cache、group 回滚修复已实现**；**group `updateVariables`/suppress-with-body 显式永久限制**（`GROUP_UNSUPPORTED`，任何成员预计算前拒绝，零 solver/零写；无草图 `updateVariables` 不再死锁）；**group 预检微窗口加强**（epoch + 成员提交前 changeset/txn 连续性，外部 txn 注入即 `PRECERT_STALE` 零写）；**pull/push/import neutral guard 对 FeatureService 表面闭合**（external window 内写/预览/rename/reparam/write-init 拒绝，warm 冷重建 defer）；**跨 briefcase memo 审计无泄漏**（key 含 `db.key`）；**direct-edit、IPC `saveChanges`、editor lifecycle `saveChanges`/`endEdits`、undo/redo 七入口与 save-on-close 已纳入 neutral window 策略（写入/撤销零写拒绝；close abandon-before-close 不保存）；cross-scope 无 ready cache 改为 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` 显式 fail-closed**。**createAssembly 第二写管道与 editor `startCommand`/`requestFinish` override 已纳入窗口守卫**。**D27（2026-12-02）方向已批并落地**：N9-01 read-miss 保持零写 + `readMissSeedsDiscarded`/metrics；N9-02 冷重建跨 scope 多源在认证/求值/txn 前 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail-closed，同 scope 多源保持 T4、EDE no-throw；N9-03 接受成员边界+组尾检测；N9-04 接受非快照一致读（targeted N9 34 tests PASS）。**OPEN：group 单成员 apply 内 txn 交错仅部分可检、其他 native/in-process finish、ARB 对 N9 不变量的确认、N9 整体关闭**；N10 benchtop PASS + tenant queue + **runtime 按 `SolverTenantConfig` 组装 host、session tenant 传入 client**；**Owner D25：要求 Hub tenantId，缺失 fail-closed（不 fallback）**；N11 PASS。**N10 本地容量 benchmark PASS（24 场景；756/756 warm、135/135 cold）；D27 阈值已批准并编码为 `LUBAN_SOLVER_PROFILE` `single-user`/`local-lan`（pool 1/2、per-tenant 8、global 32、queue-age 5000ms、solve 10000ms、starvation 2000ms），targeted N10 167 tests PASS。OPEN：ARB 阈值/身份源签字；N9 ARB/整体关闭（missing-tenant 本地 Hub/MS 真实栈 e2e 94/94 已提供）** | 未关（N9 残余/ARB；N10 ARB 确认） |
| 0b | 证据治理 | EDE/native/K1/N7（initial+remediation）/real-Hub S5/S5C/lockgate/lockenable/lockmode-e2e/N4 full/N4 attribution/S3-S7-S8 realgeom 共 15 份 manifest 已复制到 repo 外 local controlled store `stage0-20261201`，SHA-256 一致；**2026-12-02 refresh 批次新增 55 个 entries（含 S6 v1 scoped 47/47+2/2、v2 93/93 inbound/push/hostile/ACL；final10 全量 288/3337/1 expected/24 skip/tsc 0；D27 config/N10/N9-01/02；N10 missing-tenant 隔离真实栈 94/94；config BriefcaseDb/HubMock 7/7；N8 WSL2 Docker 真路径 containment；N10 本地容量 24 场景/756 warm/135 cold；本地/LAN 全栈 55 PASS/0 FAIL/3 UNKNOWN；public 验证 16/17 + hygiene 刷新 PASS）；INDEX 72/72 哈希复核 0 mismatch（INDEX SHA-256 `7A383414…CF09`）；E2E artifact 已递归脱敏（无宿主/私有仓路径、secret scan 0，JSON 可解析）**；N4 full `1f7841fe...`（matrix-only，fullPass=false）、N4 attribution `e950e454...`（fullSemanticEquivalence=true，枚举 scope）、lockenable `01143a52...`（clientLockPass=true）、realgeom `984a0607...`（S3/S7/S8 产品 gate BLOCKED）、lockmode-e2e `4a66492f...`（productDefaultPathPass=true）；owner/thresholds/p95/长期外部存储策略仍 open | 条件通过 |
| 0b | 冻结/签字 | K1/S9 Owner+ARB 方向有效，但不构成 Stage 1 入口；schema/port/ABI 未冻结；N7 Legal/Release 未签；无开发-only/延后例外 | 未关 |
| **0b Gate** | | **Owner strict directive 2026-12-01 + D26 本地/LAN 范围（2026-12-02）**：不允许开发-only/延后/跳过；本地/LAN 0b 项、N7/GPL 内部使用/分发法务、schema/port/ABI 冻结、owner/ARB/legal 签字必须先关闭；生产云/registry/K8s/多架构/生产 OAuth/远端 CI/签名 SBOM 转未来发布里程碑，不作为 Stage 1 入口；N6 已转未来 backend（当前 SolveSpace） | **NO-GO** |

**结构性冲突（2026-12-01 提出，D26 部分收窄）**：S3/S7/S8 real geometry/L2
product、S6 product gate、N9/N10 product、baseline/checkpoint NoLocking fix 均需
产品代码；Owner 已授权 0b 内 gate-only 实现（AIRR/ADR/回滚），该冲突已解除。
D26 将生产云/registry/K8s/多架构/生产 OAuth/远端 CI/签名 SBOM 移出 Stage 1 入口，
但本地/LAN 全栈、会话/ACL/单写租约/归因/checkpoint/备份恢复仍须关闭。未满足前
Stage 1 NO-GO；D27 仅授权 gate-only commit/push（不发布/tag），未关项保持 OPEN。

**Stage 1 入口（严格，D26 本地/LAN 口径）**：0b Gate 全部通过；S1–S9/K1/
N1–N11 证据；**本地/LAN Hub 等价证据（会话/ACL/单写租约/归因/checkpoint/
备份恢复）、N7/GPL 内部使用/分发法务判定、schema/port/ABI 冻结、owner/ARB/
legal 签字全部关闭**。生产云/公网、registry/K8s 集群/多架构、生产 OAuth/OIDC、
远端 CI、签名 SBOM/attestation 不作为 Stage 1 入口。**不允许开发-only、延后、
跳过或 G1 residual 例外**。当前未满足，Stage 1A 不启动；不提交新代码，不 release。

## 6. 不宣称

- 本册不是 schema/port/ABI 冻结或 release 授权；K1/S9 的 Owner+ARB approval
  记录在对应 packets，不扩展到其他决策；
- 不宣称 EDE 可作执行器/拓扑可替代历史/当前工业级/Onshape 全链；
- 不宣称 native solver 可发布/ShengMo 可用/GPL 合规；
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
