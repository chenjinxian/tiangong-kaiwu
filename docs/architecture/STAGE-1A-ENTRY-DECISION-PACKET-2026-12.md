# Stage 1A 入口决策包（2026-12）

> 状态：**Owner + ARB approved 2026-12-01（方案 B：开发-only Stage 1A；N6 延后 on-prem；N7/GPL 仅隔离开发/no release；真实 Hub core PASS；S6/L2 作 1A 工作项）；不是发布许可。**
> 日期：2026-12-01
> 目的：在 K1/S9 owner 方向已批准、真实本机 Hub core pull/push 已过的基础上，
> 明确 Stage 1A 能否启动、以什么例外启动，以及哪些门禁必须保持关闭。
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md`、`STAGE-0-DECISION-REGISTER-2026-12.md`、
> K1/S9 决策包、N7 audit、S6 inventory。

## 1. 当前满足项

- EDE/BIS：S1–S9 temp 证据；S2 端口 decision；S3/S6/S7/S8 temp gate；
  S5 local rebase + HubMock + **真实本机 Hub core pull/push PASS**（briefcase
  6/7，cs1/cs2，duplicate/attribution；lock/lease 为 G1 residual）。
- Native：N1/N3/N5/N11 PASS；N4 代表子集、N9 temp envelope、N10 benchtop、
  N8 prototype PASS；N2 in-process FAIL → Slvs 进程隔离强制。
- N7：artifact inventory/SBOM/gate 原型 10/10；**真实 artifact 3/3 FAIL**
  （GPL `slvs.node`、无 notice/source offer/SBOM/signature/attestation）。
- Owner directions：K1 方案 A、S9 方案 A（均 **ARB 未签字**）。
- S6 product inventory：34 入口完成，产品 gate 未实现。

## 1.1 已批准决定（2026-12-01）

Owner 选择 **方案 B（开发-only Stage 1A）**，并以 ARB 身份批准 K1 方案 A + S9
方案 A；N6 ShengMo 延后到 on-prem/Stage 2；N7/GPL 仅隔离开发、无 release/
on-prem；真实本机 Hub core pull/push 接受为环境等价证据，lock/lease/生产
OAuth 为 G1 residual；S6 产品 gate、S3/S7/S8 真实几何/显式 recompute/cycle
预检列为 Stage 1A 工作项。**仍禁止** release/publish/云部署/on-prem 产物；
Legal/Release 在首次发布前仍必须签字。

## 2. 严格门禁 vs 开发-only 入口

### 方案 A — 严格等待（安全但慢）

Stage 1A 暂不启动，直到：
- K1/S9 获 ARB 签字；
- N6 ShengMo 有 evidence pack；
- N7/GPL 有 Legal/Release 结论且 artifact 不再 stop-ship；
- S6 产品 gate、S3/S7/S8 真实几何/cycle 预检作为 Stage 1 工作 — 但按严格
  门禁，这些实现本身需要 Stage 1 启动，形成循环；需要 owner 明确“Stage 1A
  实现期内允许的 gate 工作”。

### 方案 B — 开发-only Stage 1A（推荐，若目标是先做架构闭环）

入口条件：
1. Owner/ARB 签字：K1 方案 A、S9 方案 A（语义对象/cleanup A1；最终 BIS 基类/
   几何映射留 schema ADR）。
2. N6 ShengMo **延后**到 on-prem/Stage 2；Stage 1A 只用 Slvs SaaS plugin
   （进程隔离）和 stub；不得宣称 on-prem/default。
3. N7/GPL：Stage 1A 仅开发/隔离环境，不发布、不打包 on-prem/默认产物；Slvs
   必须是独立 C-ABI plugin，不得进入 `imodeljs.node`/Delivery root；Legal
   在首次发布前签字；当前 artifact stop-ship 保持。
4. 真实 Hub：接受本机 iModelHub core pull/push 作为 Stage 0b 环境等价证据；
   lock/lease/生产 OAuth 为 G1 residual，不阻塞开发，但不得宣称生产锁/多用户。
5. S6 产品 gate、S3/S7/S8 真实几何/显式 recompute/cycle 预检作为 Stage 1A
   首批工作项，必须在 1A 出口前完成；不得以“未完成”进入 1B。
6. 证据从 `%TEMP%` 转受控存储；schema/port/ABI 冻结按 ARB 决定（可 Stage 1A
   内 additive 演进，但需 ADR）。

**允许**：Stage 1A 开发、隔离环境验证、文档/ADR/测试。
**禁止**：任何 release/publish/云部署；on-prem/默认产物；GPL 进入核心/客户端；
宣称 schema/port/ABI 已冻结；宣称 N6/N7/生产 Hub 已通过。

### 方案 C — 最小解耦（如果 owner 不接受 GPL 风险）

Stage 1A 只用 stub backend（无 Slvs）做身份/图/端口/undo/cache 垂直切片；
solver 语义验证延后。避免 GPL，但 solver 路线无法并行验证。

## 3. 推荐

**方案 B（Owner+ARB 已批准 2026-12-01）**：以“开发-only、无发布、无 on-prem”
的明确例外启动 Stage 1A；K1/S9 owner+ARB 已签；N6 延后；N7/GPL 仅隔离开发/
legal pending；S6/L2 作为 Stage 1A 工作项；1A 出口前必须关闭产品 gate/真实
几何/cycle 预检。

理由：K1/S9 owner 方向已批准；真实 Hub core 已过；S3/S6 temp gate 已过；继续
等待 N6/N7 legal 会把所有架构工作停住。但**不能**把例外当发布许可：release/
on-prem/GPL/生产 Hub 仍关闭。

## 4. 签字状态

- Owner + ARB：**已批准**方案 B、K1 方案 A、S9 方案 A（2026-12-01，owner acting
  as ARB）。
- N6 ShengMo：**Owner 已批准延后**到 on-prem/Stage 2；Stage 1A 仅 Slvs SaaS
  plugin/stub，不宣称 on-prem。
- N7/GPL：**Owner 已批准仅隔离开发/no release**；Legal/Release 首次发布前
  仍必须签字；当前 artifact 仍 stop-ship。
- 真实 Hub：core pull/push PASS；lock/lease/生产 OAuth 为 G1 residual，Owner
  接受不阻塞开发，但不得宣称生产锁/多用户。
- 证据受控存储：已建立 repo 外 local controlled store `stage0-20261201`，复制
  EDE v1/v2/v3、native v2、K1、N7、real-Hub S5/S5C 共 8 份 manifest，SHA-256
  与 temp 原件一致；长期保留/外部存储策略仍由 owner/数据 owner 确认。

## 5. Stage 1A 入口/出口

**入口（2026-12-01 已满足）**：方案 B Owner+ARB 签字；K1/S9 ARB；N6 延后
owner 确认；N7 开发-only 例外；S6/L2 工作项列入 1A 计划；证据 store
`stage0-20261201` 建立。Stage 1A 以 **development-only** 姿态启动；release/
on-prem 仍关闭。

**出口**：S1-01/02/02b/03–06、S1-07 代表子集、S1-08 负例；S6 产品 gate 在
RPC/service/direct-edit/pull/push/import/model 入口实现并有负例；S3/S7/S8 真实
几何/cycle 预检；1B 全 N4/N8 production/N9-N10 product 另计；无 release 声明。

## 6. 不宣称

- 不宣称 Stage 1A 是 release/on-prem/生产批准；仅 development-only 入口已批准。
- 不宣称 K1/S9 ARB 已签字、N6/N7 已通过、GPL 合规或可发布。
- 不改变 G0/G1/G2/G3；不替代 owner/ARB/法务签字。
