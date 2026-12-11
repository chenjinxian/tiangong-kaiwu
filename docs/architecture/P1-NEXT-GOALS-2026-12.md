# P1 下一阶段目标与角色规划（2026-12）

> 状态：**Planning / Proposed；不是 Gate、不是排期承诺、不是实现授权。**
> **状态更新（2026-12-08）：历史规划输入；已被 MAP v2.1
> （[`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`](./MODELING-ARCHITECTURE-PROGRAM-2026-12.md)）、
> AG1 与 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代。本文保留为 Phase 0.5/1C 规划输入，不是当前执行计划。**
> 依据：[建模架构与数据管理评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md)、
> [能力与成熟度矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)、
> `PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md`、
> `TEAM-EXECUTION-PLAN-2026-11-25.md`、`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`。
> 基线：Phase 31 架构就绪工作已合并到三仓 `main`（public `f3d6599a63`、
> Hub `83bce16`、backend `f0404b8`）；当前不部署云、不对外发布。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 前提与结论

1. **方向正确，成熟度不足。** 单一 FeatureOp 写管道、params 事实源、solver-neutral
   边界、封账 changeset/checkpoint/只读版本打开是真实资产；但能力账本 `full=0`，
   数据管理 `0/12` 家族完整，无家族达到 AML-4。
2. **下一阶段不是“继续铺特征/UI”**，而是先补三个结构性层：
   身份（草图/region/topology/document/tab/version/config/reference）、执行器
   （Manifest/paramsVersion/ports/DAG/多输出）、数据管理平台（typed tabs/
   version graph/config/reference/release/PDM）。
3. **P1 的角色要从“功能实现者”转为“平台架构 owner + 证据 owner”。** 技术负责人
   负责范围与裁决，总架构师负责端到端契约与不变量，成员按五条工作流交付设计、
   Spike、契约与证据；P2/P3 继续通过契约板消费，不直接改 shared/schema。
4. **G2 仍不能冻结。** G1 的真实归因、全入口 ACL、账本冻结/悬挂恢复、NV 只读
   打开、会话隔离、CI/读路径无写等前置仍在；本计划的任何交付都不改变 Gate。

### 0.1 需要 owner 立即确认（不涉及 Gate）

1. 接受《建模架构与数据管理评估》和《能力与成熟度矩阵》作为当前架构基线。
2. 裁决 **D1 范围**：本阶段是“Part Studio 子集 + 数据管理地基”，还是承诺
   “Onshape 级阶段化全量”（含 Assembly/Drawing/PDM 的长期路线）。
3. 批准五条工作流与 lead 编制（人员可后定）：草图/约束、Manifest/DAG、
   数据管理、验证/账本、平台安全。
4. 授权 W1–W2 的决策/Spike 阶段（不改产品代码；不铺新特征；不冻结 G2）。

### 0.2 Owner 2026-11-30 战略澄清

- **Phase 1**：实现 Part Studio 需要的全部草图、约束、特征功能，严格对齐 Onshape；
  随后编写全部接口规格设计文档，供后续 MCP 服务使用。
- **Phase 2**：增加装配功能。
- **Owner 2026-11-30 批准（D1）**：Phase 1 = Full Part Studio 1A/1B/1C；
  **1C（曲面/曲线、钣金/框架、MBD/PMI）纳入 Phase 1，作为独立子轨道**；
  D1-2 排除清单、D1-4 数据最小集、D1-5 MCP manifest-first 一并批准；
  Phase 0.5 W1–W2 已授权启动。
- “全部 Part Studio 特征”仍必须按 D1 的纳入/排除清单执行：Onshape 有 81 个
  Feature Tools 主题，曲面/曲线/钣金/框架/MBD/Thread/Wrap/Decal/Derived/
  Variable Studio/FeatureScript 等是独立子系统或受许可/内核边界，不是
  “再加一个 FeatureType”。
- **Phase 1 数据管理最小集**：typed tabs（Part Studio/Variable Studio）、
  paramsVersion、稳定身份、checkpoint/NV/只读版本、事务/undo/push、显式数据协同
  模型。branch/merge/configurations/release/PDM 可后置，但契约必须预留，避免
  Phase 2 装配/PDM 返工。
- **Phase 2 装配前置**：occurrence/part 身份、typed Assembly tab、版本/配置引用、
  ports/DAG、拓扑稳定。Phase 1 的契约（尤其 C2/C3/C4）必须现在预留。
- 因此 **W1–W2 是 Phase 0.5 架构硬化**，不是 Phase 1 功能开发；出口通过后才启动
  草图/特征波次。
- 范围签字见 [D1](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md)；8 周执行与 Exit
  Gate 见 [Phase 0.5](./PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md)。

---

## 1. 角色与决策权

### 1.1 项目技术负责人（Technical Lead）

**使命**：把评估转成可执行的范围、决策与证据；对交付节奏、跨仓协调、风险与
Gate 口径负责；防止在错误架构上扩大功能面。

**下一阶段目标**

1. **范围裁决（D1）**：明确当前阶段是 “Part Studio 子集 + 数据管理地基” 还是
   “Onshape 级全量”（含 Assembly/Drawing/PDM 的阶段化承诺）；明确非目标。
2. **建立决策与风险机制**：D1/D2/D11/D12/D15/D16/D17/D18/D19/D20/D21/D22
   的 owner、截止周期、阻塞关系；维护返工风险登记（R1–R12）。
3. **组织与容量**：任命五条工作流 lead；技术负责人 + 总架构师 + 安全/数据/产品
   liaison 的评审机制；P2/P3 契约接口人。
4. **G1→G2 依赖图**：把 G1 的归因/ACL/账本/NV/会话/CI/读路径前置映射到 P1
   工作流；在 G1 未满足前不提交 G2 冻结。
5. **纪律**：R1/R2/R6 未解决前，不批准新特征族/大规模 UI/PDM UI；gated 不得
   当 planned；不以运行时 `full` 替代账本 `full`。
6. **评审**：每周架构评审、每两周契约同步、每月证据评审；8 周后对基础工作流做
   go/no-go。

**交付/验收**

- 《建模架构章程 v1》（范围、非目标、决策清单、owner、验收、风险）。
- 决策登记册（每项：问题/选项/建议/失败判据/回滚/阻塞/截止）。
- 五条工作流的 owner/RACI 与 2/4/8 周计划。
- G1→G2 依赖矩阵 + 不宣称清单。
- 每周评审记录、风险登记更新。

### 1.2 总架构师（Chief Architect）

**使命**：对端到端建模/数据架构、跨仓契约、数据不变量和 ADR/AIRR 质量负责；
把“能跑”提升为“身份/历史/版本/引用/配置闭环”。

**下一阶段目标**

1. **参考架构 v1**：数据/契约/执行/草图/验证五层（见评估 §7），明确每层的
   source of truth、派生数据、身份、失败/回滚、跨仓 owner。
2. **决策包**：D11 特征图/多输出、D15 账本/checkpoint/history、D17 草图/region
   身份与平面/面关联、D18 数据管理目标、D19 Manifest/paramsVersion、D20
   undo/cache/pending。
3. **契约治理**：C1–C8 的 owner/版本锚点/兼容/迁移/失败判据/证据计划；
   manifest hash、package/interface 对齐；禁止第二套手写注册点。
4. **Spike 计划**：S-G2-01/03/04 优先；明确 PASS/FAIL/STOP 与“不冻结”动作；
   DM-VER-01（版本/引用/restore 一致性）、DM-PDM-01（config/release/BOM/PLM 契约）。
5. **数据不变量**：I1–I10 的自动测试与 CI 门；未知 schema/版本/引用/配置
   fail-closed；不得静默回退。
6. **评审**：所有 shared/schema/FeatureOp/拓扑/版本/配置/引用变更必须过架构评审。

**交付/验收**

- 参考架构文档 + 分层图 + 数据流/身份/派生数据表。
- D11/D15/D17/D18/D19/D20 决策包（可提交 ARB/owner）。
- C1–C8 契约矩阵；至少 4 个 Spike 有 PASS/FAIL/STOP 证据。
- 数据不变量测试计划与首套负例。
- 每项重大变更的 ADR/AIRR 与回滚。

### 1.3 P1 成员与五条工作流

> 以下是**角色编制建议**；具体人员由技术负责人任命。每条工作流 1 名 lead +
> 1–2 名 P1 成员；P2/P3 作为契约消费方参与评审，不直接改 shared/schema。

| 工作流 | Lead 角色 | 使命 | 主要交付 |
|---|---|---|---|
| **WS1** | 草图/约束架构 owner | 草图/约束/region/平面关联的数据完整性 | 稳定身份 AIRR、实体×约束矩阵、依赖索引、失败/迁移测试 |
| **WS2** | 特征平台架构 owner | Manifest/paramsVersion/ports/DAG/拓扑/undo/cache | Manifest 单一来源、端口信封、双端口 Spike、缓存失效、操作组 |
| **WS3** | 数据平台架构 owner | typed tabs、版本图、config/reference/PDM、checkpoint 生命周期、信任边界 | DM 分类决策、版本一致性 Spike、typed tab、checkpoint/规模、PDM 契约 |
| **WS4** | 验证/Parity owner | 能力账本 v2、Onshape corpus→spec、oracle、矩阵/证据 | 100% 分类映射、家族级账本、证据审计、冷开/不变量测试 |
| **WS5** | 平台/安全 owner（G1 liaison） | 归因/ACL/lease/session/CI/读路径；G1→G2 前置 | 信任边界计划、双用户/负例、lease/fencing、G1 证据 |

#### WS1 — 草图/约束/引用身份

**2 周**
- 写《Sketch/Region Identity & Dependency AIRR》：稳定的 entity/constraint/region
  身份方案、旧数据迁移、feature→entity 依赖索引、删除/重排/面积顺序变化的
  fail-closed 语义。
- 建立 21 创建实体 × 15 手动约束 × solver 组合矩阵（含外部引用/PIERCE/面投影）。
- 盘点现有失败/静默风险：删除点、重编号、area flip、cPlane 被引用、草图平面源面。

**4 周**
- Spike：稳定 ID/region 签名 + 依赖索引；删除/重排/area flip 负例；冷重开。
- 设计草图平面/面关联：源面/源 cPlane 跟踪或显式 fail-closed；迁移旧草图。
- 表达式/单位/诊断：确定是否进入本轮；至少补齐变量/尺寸的版本化需求。

**8 周**
- 实现经批准的稳定身份/依赖守卫切片；接入 `updateSketch`/delete/renumber/
  feature planning；旧库 fixture；公共 e2e + 私有 StandaloneDb 证据。
- 目标：**0 silent retarget**；失败显式 status/错误；冷重开一致。

**验收**
- 删除被 hole/revolve/extrude 引用的实体 → op 拒绝/feature fail-closed，绝不
  使用另一实体；重编号/area flip → 同一几何或显式错误；冷重开一致。
- 21×15 矩阵每格有状态/证据/owner；无“未审计”占位。

#### WS2 — 特征平台 / Manifest / 端口 / DAG

**2 周**
- 把 ADR-G2-01/v0 与 C1/C2 决策包落地：Manifest 存储、paramsVersion 位置、
  package/interface 对齐、未知版本 fail-closed、legacy 读。
- S-G2-01（Manifest 生成 dry-run）与 S-G2-02（split/mirror 双端口）执行计划。
- 盘点 21 类型的手写注册点、隐藏 cache 引用、preview/commit 验证差异。

**4 周**
- 运行 S-G2-01：生成 21/21 schema/form/DSL/capability/AI spec，opDsl 全等，
  generated diff=0；未通过则停止 Manifest 冻结。
- 运行 S-G2-02：split/mirror 两端口下游消费；旧单输出合成 `main`；跨 body/
  insert/delete 负例；未通过则只冻结信封不冻结执行器。
- 设计 paramsVersion 迁移与旧 fixture；cache invalidation 测试（pull/native undo）。

**8 周**
- 实现经批准的 manifest shadow、paramsVersion、端口信封切片；不铺新特征。
- 消除 `featurePattern`/`featureMirror` 隐藏依赖；reorder/delete 守卫覆盖。
- 建立 operation group/opId 方案（D20），与 WS5/WS3 对齐。

**验收**
- 21/21 manifest/hash/DSL 一致；未知版本/未知键 fail-closed；旧行可读。
- split/mirror 两端口真实下游；无静默 wrong-body；跨 body/insert/delete 负例通过。
- pull/native undo 后无 stale cache；预览零副作用（或明确记录例外）。

#### WS3 — 数据管理 / 版本 / 配置 / 引用 / PDM

**2 周**
- 发布 DM-TAX-01 分类 JSON（68 主题/12 家族），映射账本/UI/代码/计划；0 unmapped。
- 设计 DM-VER-01（≥20 用例）：版本/NV/checkpoint/只读打开/compare/restore/
  version-ref/负例；明确 head 不变、无 fallback、无静默 no-op。
- 设计 typed tab 双读（S-G2-03）：legacy Part Studio 合成、旧 URL、无迁移写回。

**4 周**
- 运行 DM-VER-01；产出脱敏矩阵；branch/merge/restore-execution 的 absent/501
  必须显式，不得假装。
- 运行 typed tab 双读 Spike；版本引用 pin/解析一个真实消费者（Assembly/Derived
  桩或集成 harness），不回退 head。
- checkpoint 200/1000 冷开基线计划；GC/retention 设计；pull 后 cache 失效测试。
- 起草 DM-PDM-01：configurations/release/BOM/Where Used/PLM 契约（不实现）。

**8 周**
- 实现 typed tab/WorkspaceRef 增量契约与一个消费者；checkpoint 生命周期/规模
  切片；pull 缓存失效；config/reference 契约评审。
- 信任边界计划与 WS5 对齐；branch/merge/config/PDM **仍不实现**，等契约与
  ledger/checkpoint 前置。

**验收**
- `listTabs` 旧文档兼容；未知 tab/version fail-closed。
- 版本引用精确 pin、无 head fallback；restore/merge absent 显式。
- 200/1000 冷开 p50/p95 有基线；pull 后无陈旧几何。
- DM 家族逐项有 AML/证据；**不宣称 0/12 已完整**。

#### WS4 — 验证 / 能力账本 / Onshape 语料

**2 周**
- 把矩阵落成机器可读 taxonomy/capability 快照；所有 153 Part Studio + 68 DM
  主题映射到家族；输出 unmapped 清单（目标 0）。
- 设计账本 v2：增加 dimension/expression/variable/profile/diagnostics/feature
  options/outputs/state/DM 家族；区分 UI 入口/七维 full/AML。

**4 周**
- 家族级矩阵 v1（本文件配套矩阵的机器版）；证据审计（当前 11/126）；建立
  “证据缺失清单”。
- Onshape corpus→spec 流水线：主题→工具规格→测试断言；strict/approx/blocked/
  excluded 语义；oracle 独立。

**8 周**
- 账本 v2 生成/verify 门；证据覆盖目标（例如 >80% 行有证据指针）；
  冷开/迁移/引用/缓存不变量的自动测试计划。
- 任何 `full`/AML-4 升级必须有七维证据；禁止 gated→full 跨级。

**验收**
- 100% 主题映射、0 unmapped 家族；矩阵每行有状态/证据/owner/missing。
- 账本与运行时 gating 一致；无 `full` 无证据；无私有路径/原始 canary 入公共账本。

#### WS5 — 平台/安全前置（G1 liaison）

**2 周**
- 把 G1 的归因/ACL/lease/session/CI/读路径前置映射到 owner/证据/截止；
  与 WS2/WS3 的 D20/D18 对齐。
- 设计信任边界 WP1：每入口 PEP、共享 key 退役、真实用户归因、审计范围。

**4 周**
- 双用户/只读、撤销/过期、非成员/viewer/outsider 负例；外部 lease/fencing
  的 LS-01..07 计划；不宣称通过。
- 与 WS3 的 typed tab/version-ref ACL 对齐。

**8 周**
- 在 owner 批准下推进 enforced defaults 与隔离 canary；G1 证据如实登记；
  G2 冻结前置未满足则保持 blocked。

**验收**
- 归因/拒绝矩阵/双用户/lease 证据按 G1 计划；无服务 key 旁路；无跨会话串线。
- 不把默认 off/单机证据写成多用户/HA/企业级。

---

## 2. 2 / 4 / 8 周执行计划

| 周期 | 目标 | 交付 | 明确不做 |
|---|---|---|---|
| **Phase 0.5 / W1–W2** | 真值、范围与决定 | 评估/矩阵/角色计划评审；D1（Phase 1 全 Part Studio 纳入/排除清单）/D11/D15/D17/D18/D19/D20 决策登记；WS owner/RACI；taxonomy 初版；G1→G2 依赖图 | 不改产品代码；不铺新特征；不冻结 G2 |
| **Phase 0.5 / W3–W4** | 设计 + Spike | Sketch/Region Identity AIRR；Manifest/paramsVersion 决策包；S-G2-01/02/03 执行；DM-VER-01 ≥20 用例；checkpoint 200/1000 方案；typed tab 双读 | 不把 Spike 写成通过；不新增 FeatureType |
| **Phase 0.5 / W5–W8** | 基础切片（需 AIRR/ADR 批准） | 稳定草图/region 身份 + 依赖守卫；paramsVersion/manifest shadow；端口信封切片；typed tab 增量契约；checkpoint GC/规模；pull 缓存失效；信任边界计划 | 不做 branch/merge/config/PDM UI；不铺曲面/钣金/装配/工程图 |
| **W9–W12（可选）** | 执行器与数据管理设计 | DAG/多输出 pilot；version graph/branch/restore 设计；configurations/reference pilot；PDM 状态机设计；G2 前置复盘 | 不宣称 Onshape 级/完整数据管理/PDM |

> 每个周期末做证据评审；未通过则回到设计/Spike，不以“默认 off”或“入口可开”
> 记为完成。

---

## 3. 决策日历

| 决策 | Owner | 最晚 | 阻塞 |
|---|---|---|---|
| D1 范围（Phase 1 全 Part Studio 纳入/排除清单；Phase 2 装配边界） | 技术负责人 | W2 | 全部排期/范围 |
| D17 草图/region 身份 + 平面/面关联 | 总架构师 + WS1 | W4 | 下游特征/数据完整性 |
| D11 特征图/DAG/多输出 | 总架构师 | W4 | 特征家族/历史编辑/输出身份 |
| D15 账本/checkpoint/history/GC | 总架构师 + 数据 | W4 | 版本图/冷开/规模 |
| D18 数据管理目标（tabs/version graph/config/reference/PDM 边界） | 技术负责人 + 总架构师 | W4 | Assembly/Drawing/PDM/BOM |
| D19 Manifest/paramsVersion/package 对齐 | 总架构师 + WS2 | W4 | G2 C1/C2；新特征 |
| D20 Undo/cache/pending/outbox 语义 | 总架构师 + 平台 | W4 | 协同/Agent/历史 |
| D2 协同模型 | 技术负责人 + 总架构师 | W6 | 多用户/评论/presence |
| D12/D16 ACL/归因/租户 | 安全/平台 | W6 | 企业/PDM/审计 |
| D21 Solver 实体/约束/性能 | 总架构师 + 求解器 owner | W6 | 草图家族/大文档/绳墨 |
| D22 PDM Release vs 部署 release 边界 | 技术负责人 + 产品 | W8 | Release/BOM/PLM |

> 以上是决策截止，不是 Gate 日期。G2 冻结必须等 G1 前置与 ARB 签字；
> 本计划不承诺冻结日期。

---

## 4. 验收、指标与完成定义

### 4.1 指标

- **覆盖**：153 个 Part Studio 主题 + 68 个数据管理主题 **100% 映射到家族**；
  0 unmapped。
- **账本**：所有 sketch/feature/DM 家族有账本/矩阵行；证据覆盖从 11/126 提升到
  周期目标（建议 W8 ≥80% 行有证据指针）；无 `full` 无七维证据。
- **身份**：删除/重编号/area flip/平面源变化 → **0 silent retarget**；全部
  fail-closed 或保持同一几何。
- **缓存/重算**：pull/native undo 后无陈旧几何；预览零副作用；冷开可复现。
- **契约**：21/21 Manifest/DSL/类型一致；未知 paramsVersion/未知键 fail-closed；
  旧 fixture 可读；package/interface/manifest hash 对齐。
- **数据管理**：DM-VER-01 ≥20 用例通过/显式 absent；typed tab 旧文档兼容；
  版本引用无 head fallback；200/1000 冷开有 p50/p95。
- **风险**：R1/R2/R3/R4 的 owner/决策/证据每周期更新；未关闭前不铺新特征/
  Assembly/Drawing/PDM。

### 4.2 完成定义（DoD）

每项架构交付必须同时具备：决策/ADR/AIRR、契约/版本、实现（如批准）、
单元 + 契约 + 真栈证据、旧库/迁移/回滚、数据不变量测试、文档/账本更新。
“默认 off”“入口可开”“单测绿”“Spike 有代码”均不等于完成。

### 4.3 运营节奏

- **每周架构评审**：技术负责人主持、总架构师共同主持；WS lead 报决策/证据/
  风险；形成 decision log。
- **每两周契约同步**：P2/P3 契约消费方；shared/schema/FeatureOp 变更走契约板。
- **每月证据评审**：账本/矩阵/AML/风险更新；未达标项回退设计。
- **每周期末**：go/no-go；不满足则不进入下一周期；不更新 Gate。

---

## 5. 不做什么 / 不宣称

1. 不在 R1（身份）/R2（执行器）/R6（契约）解决前，新增特征族或大规模 UI。
2. 不在 typed tabs/version graph 前做 Assembly/Drawing/BOM/Release UI。
3. 不在 ledger freeze/checkpoint 前做 branch/merge/restore。
4. 不在 configurations/paramsVersion 前做 config-aware release/BOM。
5. 不在 G1 信任边界/lease/归因前宣称多用户/HA/企业级。
6. 不把运行时 25 个 `full` 当能力完成；账本 `full=0`。
7. 不把 gated 当 planned；不把部署 release 与 PDM release 混用。
8. 不宣称完整数据管理、Onshape 全量、PDM/Release/BOM、生产/HA/规模。
9. Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
