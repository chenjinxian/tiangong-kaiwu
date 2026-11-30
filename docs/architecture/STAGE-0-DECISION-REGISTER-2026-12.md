# Stage 0 决策登记册（2026-12）

> 状态：**Draft / Proposed；非 ARB 签字、非冻结、非实现授权。**
> 本文是 Stage 0 的单一决策登记入口；具体证据/方案见
> `ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`。其他文档的 Stage 编号/
> 执行顺序以修正版计划为准；旧 “topological schedule/treeIndex only display”
> 表述已被 **history-ordered DAG** 取代。

## 1. 决策状态

| ID | 决策 | 建议方向 | Owner | 状态 | Stage 0 证据 |
|---|---|---|---|---|---|
| **D17** | 身份 | **K1 分层**：extractor 拥有 sketch loop/region；kernel 拥有 B-rep face/edge（kernel ID 不作 region ID）；additive `stableId`；`RegionRef` 主 fragment/方向签名 + 精确 resolver；`TopologyRef` scope/0/>1 guard；FC-A..G；plane/face 源跟踪/detached；依赖索引/预检；solved 状态分离 | 总架构师 + WS1 | **Owner approved plan A 2026-11-30**；ARB 签字 pending；full spline out-of-full/M5 later | K1/W4 12/12 + S7 |
| **D19** | Manifest/params | shared JSON 单一来源；顶层 `paramsVersion`；`interfaceVersion+manifestHash+paramsVersion+solver/kernel` 握手；sketch 纳入；旧 fixture | 总架构师 + WS2 | Proposed；ADR-G2-01/manifest dry-run/contract tests；S6 read-only + temp 7-entry write/import gate PASS；34 入口 inventory 完成；**产品 schema/FeatureOp 无持久版本字段，产品 gate 未实现** | ADR-G2-01/S6 + contract tests |
| **D11** | 历史/图/端口 | **history-ordered DAG**；EDE 只存储/通知；端口模型选 **port/edge elements + 所有权**（S2 已证 feature-level metadata 不足）；instance/part/body 生命周期；config overlay；fault/repair；pattern feature-set order | 总架构师 + WS2 | Proposed；S2 decision/S7/S8/S9 temp prototype PASS；S3/S7/S8 temp gate PASS；产品/真实几何/cycle 预检 open；**Owner approved S9 plan A 2026-12-01**；ARB 与 schema freeze open | S1/S2/S3/S4/S7/S8/S9 |
| **D20** | Undo/cache/push | 应用层 operation group 权威；per user/tab/session；push 边界诚实（native `startCreateChangeset` 立即清 undo，必须 forward-revert/new-version）；revisioned per-port cache；preview 零写；opId/idempotency；pull rebase 后强制 L2 重算；pull undo 边界=after incoming，本地 pending reverse/reinstate | 总架构师 + 平台 | Proposed；S4/S5 本地+HubMock+真实本机 Hub core pull/push PASS；真实 hub lock/lease/生产环境 UNKNOWN；S3/S7/S8 temp gate PASS（产品/真实几何 open） | S4/S5 + C3/C7 + W4 CACHE |
| **D21** | Solver 语义 | 语义 IR；过约束接受/诊断；结构化 DOF/conflict；确定性欠定解；显式 anchor/fix；持久子元素绑定；native 复合约束；units/tolerance | 总架构师 + solver owner | Proposed；N4 代表子集/43 checks PASS；全 5×19/N6 未证 | N4/N5 + conformance |
| **D23** | Native solver | C ABI core + thin NAPI；Slvs C plugin（SaaS，**必须进程隔离**）；ShengMo static（内部 C++，语义一致）；owner thread；两阶段 async/txn；N2/N8 隔离；canonical build/SBOM/provenance | Native owner + 总架构师 | Proposed；N1/N3/N5/N8 prototype/N10 benchtop/N11/N4 subset/N9 temp PASS；N2 in-process FAIL；N7 artifact prototype PASS/real artifact FAIL/legal open；N4 full/N6/N8 production/N9 product 集成 open | N1–N11 |
| **D15** | 账本/checkpoint | 现有窄闭环 + 生命周期/规模；branch/merge 后置 | 总架构师 + 数据 | Proposed | DM-01 + scale |
| **D18** | 数据最小集 | typed tabs/Workspace/version refs/config/reference 最小集；Phase 1 单写+多读；不称工业数据管理 | 技术负责人 + 总架构师 | Proposed；S8/S9 temp schema prototype PASS；schema/ARB open | S8/S9 + typed tab/version-ref pilot |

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
  S3/S7/S8（temp L2 gate）已有可复现证据，但真实 Hub lock/lease/生产 OAuth
  （core pull/push 已过）、S6 产品 gate、L2 产品/真实几何/cycle 预检、schema
  freeze、cleanup policy 与 owner/ARB 复核未关；
  native 侧 N2/N6/N7 + N4 全契约/N8 生产/N9 产品为 Stage 1/owner/legal 未关项。
- **Stage 1**：只有 0b 通过 + owner/ARB 签字后启动；不得提前冻结 schema/port/ABI。
- 当前已启动的验证：EDE S1–S9（S5 local+HubMock、S6 read-only+temp write/import、
  S3/S7/S8 temp L2 gate、S8/S9 temp prototype）、native N1–N11、K1、ADR/需求
  矩阵、独立复核；产品/真实几何/cycle 预检仍 open。
- EDE 证据清单：`%TEMP%\p1-stage0-ede\run\STAGE0B-EVIDENCE-MANIFEST.txt`
  SHA-256 `b8dde77fe83347e36f232ec4c726d7d2e4b4c23b7c02efc40b773ea91fc17013`；
  HubMock outer pull addendum V2 `...\STAGE0B-EVIDENCE-MANIFEST-V2.txt` SHA-256
  `726444ebadc3e25026803083de745f859176a17278390278ca6415d1e3304adb`；
  L2/S6 addendum V3 `...\STAGE0B-EVIDENCE-MANIFEST-V3.txt` SHA-256
  `87640f6b92105cbf3863284720b7e19af594ff60bfa6c4dc998934ee074db5c6`；
  temp-only，不是发布/冻结证据；Stage 0 退出前须转受控证据存储。
- S6 product inventory：[`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`](./S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md)；
  34 顶层入口、产品无持久 paramsVersion/schemaVersion、产品 gate 未实现；只读分析，
  不是 gate 证据。
- K1 证据：`%TEMP%\p1-w4-id\K1-EVIDENCE-MANIFEST.json`
  SHA-256 `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
  20 artifacts 全部哈希复核（0 mismatch）；W4 12/12、26 regions/25 unique、
  wave-f collision、wave-f op8 65542、cubic attribution 4.24/4.27 vs sampling 0、
  kernel 15/15；temp-only，ARB 未签字。
- Native 证据清单：`%TEMP%\p1-stage0-native\stage0b\STAGE0B-EVIDENCE-MANIFEST.json`
  v2 SHA-256 `7e2f26d2a6606b69cc79fc05a2a4c8ce1ed0f81c4b5c100325b55498657c1689`
  （sidecar `aacfb38f...ed7e52a2`；v1 `d1426ba9...` 保留对照）；40 workspace +
  11 只读外部输入；`productReposModified=false`；N10 最终 4 accepted/8 rejected、
  累计 9、depth 4；N8 最终 176ms（早期 193ms）。
- N7 证据：`%TEMP%\p1-stage0-native\stage0b\n7\STAGE0B-N7-EVIDENCE-MANIFEST.json`
  SHA-256 `e300d08f8dfbfabf9613d4dbcaeace5fa11964a41a02d7ed4b1cdcebc4d1b1f3`
  （sidecar `b1743237...709b2`）；35 temp 文件 + 11 只读输入；当前 artifact
  含 `slvs.node`，无 slvs COPYING/NOTICE/source offer/SBOM/signature/attestation；
  CycloneDX 6 组件原型，10/10 gate 期望满足，真实 artifact 3/3 FAIL；legal open。
- Real local Hub 证据：`%TEMP%\p1-stage0-ede\realhub\REALHUB-S5-MANIFEST.txt`
  SHA-256 `7DD5A9EEDBDFF47FE3EEC87B7BE085117814967D9DBE290A36F3985570AF0953`；
  briefcase 6/7、cs1/cs2、download/open/push/pull/duplicate PASS；lock/conflict、
  `userCreated` 归因、EDE indirect over Hub、schema upgrade UNKNOWN；测试 iModel
  `b1d45918-...` 未删除（HITL）。

## 4. 未决 owner/ARB/法务事项

| ID | 事项 | 权限 | 证据关闭 |
|---|---|---|---|
| U1 | Region：extractor fragment/direction vs kernel persistent loop/face；对称/多交叉 spline 类别；cubic attribution 与 wave-f 挤出缺陷；**Owner approved plan A 2026-11-30（fail-closed/out-of-full，M5 后置）**；ARB 签字仍 pending（见 `STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md`） | 总架构师/ARB/kernel | K1/W4 12/12；ARB 签字 |
| U2 | stableId/dependency index/plane source/破坏性编辑默认 | ARB | K1/W4 |
| U3 | D1 Part Number/Revision/state 冲突；Phase 1 Part 暂只保留 name/material/appearance/body identity，PN/revision/state 待 D1 修订或移除 | Owner | D1 修订 |
| U4 | 端口 schema：feature-level edges+metadata vs port elements；S2 已选 port/edge elements + ownership，待 ARB 签字 | ARB | S2 |
| U5 | instance/part/body/composite/boolean 语义与 Phase 1/2 边界；temp BIS 原型已过；**Owner approved S9 plan A 2026-12-01（语义对象/所有权，BIS 基类留 schema ADR）**；ARB pending（见 S9 packet） | Owner/ARB | S9 |
| U6 | config overlay 语义/缓存/release identity；**Owner approved A1（删除 feature 级联 config values + audit）2026-12-01**；ARB pending | Owner/ARB | S8/S9 |
| U7 | undo authority/push/per-tab/per-user/跨 push；本地 operation group 已过；pull undo=after incoming 待批准 | Owner/ARB/G1 | S4/S5/S7 |
| U8 | solver 过约束/欠定/anchor/subelement/composite；N4 代表子集已过，全契约待证 | ARB/solver | N4 |
| U9 | D23 ABI/backend/GPL/ShengMo/async/process isolation；N1/N3/N5/N8/N10/N11 与 N4 子集已过 | ARB/legal/native | N1–N11 |
| U10 | EDE gating/scale/pull；S5 local+HubMock、S6 read-only+temp 7 入口、S3/S7/S8 temp gate 已过；真实 hub（core pull/push PASS；lock/conflict/生产环境 UNKNOWN）、S6 产品 gate（inventory 已完成）、L2 产品/真实几何/cycle 预检、schema freeze 未关 | ARB/backend | S1–S9 |
| U11 | 文档权威/stage map/decision register/命名 owner | 技术负责人 | 本册 |
| U12 | GPL 当前 `slvs.node` artifact 处置/SBOM/legal；N7 inventory/SBOM/gate 原型已完成，真实 artifact 3/3 FAIL | 法务/release | artifact inventory/opinion |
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
| 0a | S3 rollback/suppression | temp L2 gate 5/5（cursor/suppression/config/fault）；真实几何/产品/cycle 预检列为 Stage 1A 工作项 | 条件通过（1A 工作项） |
| 0a | S4 undo/push | 本地 + HubMock + real local Hub push/changeset/creator-owner link PASS；Hub REST exclusive/shared lock PASS（A 200/B 409/release）；`BriefcaseDb.locks` NoLocking → client lock/lease UNKNOWN（G1 residual） | 条件通过 |
| 0a | N1/N3/N5 | PASS（prototype；N3 仍需两阶段 txn） | 条件通过 |
| 0a | ADR/AIRR/需求矩阵 | ADR-G2-05/06/07/08 draft 已建；D19/D15/D18/需求矩阵/AIRR 归并仍待 owner/ARB | 部分完成 |
| **0a Gate** | | S3 产品/真实几何/cycle 预检 + S4 hub push + ADR/AIRR + owner 复核 | **未通过** |
| 0b | S5 pull/apply | **通过（core+EDE indirect）**：local rebase+HubMock + real local Hub cs1/cs2/cs3、duplicate、EDE indirect A=30/B=31/C=32、B pull+cache；Hub REST lock PASS；client lock/`userCreated`/schema upgrade 为 G1/生产 residual | 通过（core） |
| 0b | S6 版本门 | read-only + temp 7 入口 gate PASS；34 入口 inventory 完成；产品无持久版本字段/产品 gate 未实现；**列为 Stage 1A 首批工作项** | 1A 工作项 |
| 0b | S7/S8/S9 | temp BIS prototype + temp L2/config gate PASS；**Owner + ARB approved S9 A**（语义对象/cleanup A1）；最终 BIS 基类/几何映射留 schema ADR | 通过（语义；BIS 映射后置） |
| 0b | K1 identity | **Owner + ARB approved plan A（2026-12-01）**：fail-closed/out-of-full，M5 后置；对称/多交叉 spline 等 out-of-full | 通过（owner+ARB） |
| 0b | N2/N8 | N2 in-process FAIL；N8 prototype PASS；生产 worker UNKNOWN | 未关 |
| 0b | N4 | 代表子集 PASS；全 5×19/packaged Stage 1 | 0b 条件通过 |
| 0b | N6/N7/GPL | **Owner approved N6 deferral 到 on-prem/Stage 2**；N7 inventory/SBOM/gate prototype 10/10，但真实 artifact 3/3 FAIL；**Owner approved Stage 1A dev-only/no release/on-prem**；GPL stop-ship 保留，Legal/Release 首次发布前仍必须签字 | 1A 例外通过；release 未关 |
| 0b | N9/N10/N11 | N9 temp PASS、N10 benchtop PASS、N11 PASS；产品集成 Stage 1 | 0b 条件通过 |
| 0b | 证据治理 | EDE/native/K1/N7/real-Hub S5/S5C 共 8 份 manifest 已复制到 repo 外 local controlled store `stage0-20261201`，SHA-256 一致；owner/thresholds/p95/长期外部存储策略仍 open | 条件通过 |
| 0b | 冻结/签字 | K1/S9 Owner+ARB approved；schema/port/ABI 未冻结（BIS/几何映射留 schema ADR）；N7 Legal/Release 首次发布前未签；Stage 1A dev-only 入口已批准 | 1A 入口通过；release 未关 |
| **0b Gate** | | **Stage 1A development-only entry approved 2026-12-01**（Owner+ARB K1/S9；N6 延后；N7 dev-only；S6/L2 为 1A 工作项；real Hub core PASS；evidence store 建立） | **1A 入口通过；release gate NO-GO** |

**Stage 1A 开发-only 入口（已批准 2026-12-01）**：Owner+ARB K1/S9；N6 延后到
on-prem/Stage 2；N7/GPL 仅隔离开发/no release/on-prem；real Hub core pull/push
PASS（lock/lease/生产 OAuth 为 G1 residual）；证据 store `stage0-20261201`；
S6 产品 gate、S3/S7/S8 真实几何/显式 recompute/cycle 预检列为 1A 工作项。

**Release/on-prem 仍 NO-GO**：N7/GPL Legal/Release 签字、N6 ShengMo 证据、生产
Hub OAuth/lock/lease、schema/port/ABI 冻结和所有 1A 出口证据关闭前，不得
release/publish/on-prem/生产多用户；不得用 1A 入口批准替代 release 门禁。

## 6. 不宣称

- 本册不是 schema/port/ABI 冻结或 release 授权；K1/S9 的 Owner+ARB approval
  记录在对应 packets，不扩展到其他决策；
- 不宣称 EDE 可作执行器/拓扑可替代历史/当前工业级/Onshape 全链；
- 不宣称 native solver 可发布/ShengMo 可用/GPL 合规；
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
