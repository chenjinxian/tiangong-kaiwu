# Phase 0.5 — 架构硬化 8 周计划（2026-12）

> 状态：**Owner-approved plan（2026-11-30）；W1–W4 已授权启动；不是排期承诺、
> 不是实现授权、不是 Gate 证据。**
> **状态更新（2026-12-08）：Phase 0.5 证据（W1–W4/1C 规划）保留；执行顺序由
> Phase 1 总计划（[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代。本文的 Exit Gate 不是当前开工门，也不证明 Phase 1 已启动。**
> 依据：[D1 Phase 1 范围](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md)、
> [建模架构评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md)、
> [能力矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)、
> [P1 下一阶段目标](./P1-NEXT-GOALS-2026-12.md)。
> 目标：在启动 Phase 1 全量草图/特征波次前，把身份、契约、执行器、数据管理最小集、
> 信任/undo/cache 五块地基做成“可裁决、可验收、可回滚”的状态。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 目标与退出条件

### 0.1 目标

Phase 0.5 不是功能开发，而是 **架构硬化与决策**：

1. 把 D1 范围（Full/Core Part Studio、1A/1B/1C、排除清单）签字定稿。
2. 让草图/region/topology/document/tab/version 的身份方案可实施、可迁移。
3. 决定 Manifest/paramsVersion/inputs-outputs/ports/DAG/拓扑引用的目标契约。
4. 决定 Phase 1 数据管理最小集与协同模型；Phase 2 装配契约预留。
5. 建立 trust boundary / undo / cache / pending 的架构方案与首批测试。
6. 产出 MCP 接口规格的 manifest-first 骨架（不是手写第三套契约）。

### 0.2 退出条件（Exit Gate，不是 G2/Gate）

Phase 0.5 只有全部满足才退出；否则不启动 Phase 1 功能波次：

- [ ] D1 签字：1A/1B 纳入，1C 纳入或书面排除；排除清单进账本/MCP 规格。
- [ ] 参考架构 v1 批准：五层、source of truth、身份、失败/回滚、跨仓 owner。
- [ ] Sketch/Region Identity AIRR 批准，Spike 有 PASS/FAIL/STOP 与迁移方案。
- [ ] C1/C2 manifest/paramsVersion/ports/DAG 决策；S-G2-01/02 有结论。
- [ ] C4 typed tab/WorkspaceRef 双读与 S-G2-03 有结论。
- [ ] DM-VER-01 版本/引用/restore 一致性矩阵 ≥20 用例；absent/501 显式。
- [ ] Phase 1 数据管理最小集与协同模型（D2）签字；Phase 2 预留项列出。
- [ ] pull/native undo 缓存失效、preview 零副作用、pending/undo 语义有测试计划/首批证据。
- [ ] 信任边界/归因/ACL/lease 的 G1→G2 依赖图与 owner 明确。
- [ ] MCP 规格骨架由 manifest 生成/校验；排除项不生成工具。
- [ ] 1C 三个子项目（曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格）的
  ADR/内核/许可/owner/验收计划完成；Phase 0.5 不实现 1C。
- [ ] 风险 R1–R12 有 owner、决策、证据计划；未关闭项不阻塞“开始 Phase 1A”的条件明确。

> 退出 Gate 不是 G2 冻结；G2 仍需 G1 前置与 ARB 签字。

---

## 1. 输入与约束

- **D1 owner-approved（2026-11-30）：Phase 1 = Full Part Studio（1A+1B+1C）；
  1C 是独立子轨道，Phase 0.5 只做范围/ADR/内核/许可/验收计划，不实现 1C。**
- 当前能力账本 `full=0`；数据管理 0/12 完整；无家族 AML-4。
- G1 0/15，G2 未冻结；Phase 0.5 的产出不能替代 G1/G2 证据。
- 不部署云、不对外发布；所有 canary 只在隔离环境。

### 1.1 1C 子轨道（已纳入 Phase 1，Phase 0.5 只规划）

| 子轨道 | 范围 | Phase 0.5 交付 | 明确不做 |
|---|---|---|---|
| 1C-S | 曲面/曲线 18 工具 | 内核暴露/许可/ADR/验收计划；与核心特征的数据交互 | 不实现曲面/曲线 FeatureType |
| 1C-M | 钣金/框架/Flex PCB 24 文档（22 工具 + 2 数据库；Owner-approved 2026-11-30 计数修正） | 独立子系统 ADR；折弯表/展开图/框架 profile 数据模型；许可/内核 | 不实现钣金/框架 |
| 1C-B | MBD/PMI/材料/外观/表格 1C-B 核心 8 主题 + 3 表格主题拆分（Owner-approved 2026-11-30 计数修正） | 与稳定面引用/尺寸/配置的依赖 ADR；PMI/公差/材料/表格数据模型 | 不实现 MBD/PMI |

> 1C 的 owner/团队/排期在 Phase 0.5 结束前单独确认；不能把 1C 当作“核心波次
> 顺手加几个 FeatureType”。
>
> 1C-S 规划草案见 `PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md`（Draft；18 工具
> 矩阵、内核/许可差距、首切片与 1CS-D1..D12；不含实现/ARB/Gate 结论）。
> 1C-M 规划草案见 `PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md`（Draft；
> 24 文档/22 工具 + 2 库计数、Phase A 方向与 Frame core 首切片方向已获 Owner 批准
> 2026-11-30；1CM-D1..D12）。
> 1C-B 规划草案见 `PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md`（Draft；
> 1C-B 核心 8 主题 + 3 表格拆分、Phase A/B 方向（含材料/外观首切片、材料快照、
> 表格投影、oracle）已获 Owner 批准 2026-11-30；1CB-D1..D12）。
> 剩余决策分类/签核见 `PHASE-0.5-1CM-1CB-DECISION-PACKET-2026-12.md`（A1–A10、
> B1–B4 已批；evidence/ARB/appointment gate 仍开放）。

---

## 2. 组织与 RACI

| 角色 | 职责 |
|---|---|
| 项目技术负责人 | 范围/决策/退出 Gate；资源与跨仓协调；风险接受 |
| 总架构师 | 参考架构、C1–C8、ADR/AIRR、Spike 设计、技术裁决 |
| WS1（草图/约束） | Identity AIRR、实体×约束矩阵、region/plane 关联、失败/迁移测试 |
| WS2（特征平台） | Manifest/paramsVersion、ports/DAG、拓扑/选择、undo/cache、MCP schema |
| WS3（数据管理） | typed tabs、版本/checkpoint、config/reference/PDM 契约、DM-VER-01 |
| WS4（验证/账本） | taxonomy/ledger v2、证据审计、oracle/不变量、MCP 规格校验 |
| WS5（平台安全） | G1 归因/ACL/lease/session/CI、信任边界、双用户/负例 |
| P2/P3 | 契约消费方/评审；不直接改 shared/schema |

RACI：技术负责人 A（scope/exit）、总架构师 A/R（architecture/contracts）、
各 WS lead R、Security/Data/SRE C、P2/P3 C。

---

## 3. 8 周计划

| 周 | 主题 | 交付 | 退出/评审 |
|---|---|---|---|
| **W1** | 范围与组织 | D1 owner 批准记录；1A/1B/1C 纳入/排除清单；1C 子项目 owner/ADR/内核/许可缺口；WS owner/RACI；taxonomy/ledger v2 冻结初版；risk register R1–R12；G1→G2 依赖图 | D1 已批准；不改代码 |
| **W2** | 参考架构与决策包 | 参考架构 v1（五层/身份/数据流/失败/回滚）；Identity AIRR 草案；C1/C2/C3/C4 决策草案；typed tab/version ref、checkpoint 200/1000、1C ADR 范围、MCP 规格范围 | 决策清单进入评审 |
| **W3** | Spike 启动 | Sketch/Region Identity spike（稳定 ID/region/依赖索引）；S-G2-01 manifest dry-run；S-G2-03 typed tab 双读；S-G2-04 topology/selection；DM-VER-01 ≥20 用例；pull/native undo cache 复现 | Spike 每日记录；失败动作明确 |
| **W4** | Spike 结论 | 各 Spike PASS/FAIL/STOP；S-G2-01 生成 21/21 或停止冻结；S-G2-02 split/mirror 双端口；DM-VER-01 矩阵；Identity 负例 | 周五架构评审；FAIL 则改方案/停止 |
| **W5** | 实现计划/AIRR | 获批切片的 AIRR/ADR；数据不变量测试计划；Manifest shadow/paramsVersion 计划；typed tab 增量计划；checkpoint GC/规模计划；trust boundary 计划 | 只批准“基础切片”，不批特征族 |
| **W6** | 基础切片 | 稳定草图/region ID + 依赖守卫；paramsVersion/manifest shadow；端口信封切片；typed tab 增量契约；checkpoint GC/规模；pull 缓存失效；MCP schema 生成骨架 | 每项带测试/证据；无新 FeatureType |
| **W7** | 集成与验证 | 旧库 fixture/迁移；负例矩阵；冷开/undo/preview 测试；MCP 规格由 manifest 生成；数据管理最小集联调；风险复核 | 证据评审；未过项回退 |
| **W8** | 退出评审 | Phase 0.5 证据包；Exit Gate 逐项勾选；Phase 1A go/no-go；决策日志/账本/矩阵更新 | 未过 Exit Gate 不启动 Phase 1 功能波次 |

> **2026-11-30 W4 执行状态**：7/7 Spike 有分类结果；ID-01 真实集成确认 R1 且
> fragment/方向签名碰撞（D17-3 需升级）；DM-01 isolated-stack **PASS** 55/55
> （required 20/20；error-envelope 修复后复跑）；CACHE-01 **原始 FAIL**；D20 slice
> 已提交 review 分支并在隔离 full-stack UI T1/T2 2/2 PASS（C3/C7 仍缺）；
> PORT/TAB/TOPO 仍只有语义原型。
> 1 个 isolated full-stack Spike PASS（DM-01）+ D20 slice UI PASS。证据与边界见
> [`PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md`](./PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md)。
> 不改变本计划的 Gate/授权状态。

### 3.1 W1–W2 硬规则

- 只写决策/架构/Spike 方案，不改产品代码；不新增 FeatureType；不冻结 G2。
- D1 未签字前，所有实现准备都是候选，不得对外称范围已定。

### 3.2 W3–W4 Spike 清单

| Spike | 目的 | 失败动作 |
|---|---|---|
| Identity/Region | 稳定 ID/region 签名/依赖索引；删除/重编号/area flip 不静默改指 | 改方案或停止下游特征 wave |
| S-G2-01 Manifest | 21/21 生成、opDsl 全等、hash 可复现 | 停止 Manifest 冻结；修 schema/生成器 |
| S-G2-02 Ports | split/mirror 两端口下游消费 | 只冻结信封，不铺多输出特征 |
| S-G2-03 Typed tab | legacy 双读、旧 URL、无迁移写回 | 不冻结 typed tab；保留 legacy |
| S-G2-04 Topology/Selection | 多 body/插入删除不静默错命中；批量 pick | 只冻结 body/scope，禁用歧义引用 |
| DM-VER-01 | ≥20 版本/NV/checkpoint/只读/compare/restore/version-ref 用例 | 记录 absent/501；不虚构通过 |
| Cache/Undo | pull/native undo 后 stale cache 复现与修复方案 | 不开 undo/caching 宣称 |

### 3.3 W5–W8 基础切片边界

- 只做经 AIRR/ADR 批准的身份/契约/数据最小集；不做新特征族、不做 Assembly/
  Drawing/PDM UI、不做 branch/merge/restore 实现。
- 允许的切片：稳定 ID/region/依赖守卫、paramsVersion/manifest shadow、端口信封、
  typed tab 增量、checkpoint GC/规模、pull 缓存失效、MCP schema 骨架、信任边界
  设计/首批测试。
- 每项必须有：代码（如批准）、单元+契约+真栈证据、旧库/迁移、回滚、文档/账本。

---

## 4. 角色周度产出

| 角色 | W1–W2 | W3–W4 | W5–W8 |
|---|---|---|---|
| 技术负责人 | D1/角色/风险/依赖图 | Spike 评审/资源仲裁 | 退出 Gate/Phase 1A go-no-go |
| 总架构师 | 参考架构/决策包 | Spike 设计/裁决 | AIRR/ADR/契约评审 |
| WS1 | Identity AIRR/矩阵 | Identity spike/负例 | 稳定 ID/region/依赖守卫 |
| WS2 | Manifest/端口/DAG 决策 | S-G2-01/02/Cache spike | paramsVersion/manifest shadow/端口切片 |
| WS3 | DM 分类/版本计划 | S-G2-03/DM-VER-01 | typed tab/checkpoint/GC/缓存 |
| WS4 | taxonomy/ledger v2 | 证据审计/oracle | MCP schema/不变量测试 |
| WS5 | G1→G2/trust plan | 双用户/负例计划 | 信任边界首批证据 |

---

## 5. 证据与指标

### 5.1 指标

- 100% Onshape 153 Part Studio + 68 DM 主题映射到家族；0 unmapped。
- 账本/矩阵：所有 sketch/feature/DM 家族有行；证据覆盖从 11/126 提升到周期目标
  （建议 W8 ≥80% 行有证据指针）；无 `full` 无七维证据。
- Identity：删除/重编号/area flip **0 silent retarget**；失败显式。
- Cache/Undo：pull/native undo 后无陈旧几何；preview 零副作用。
- Contract：21/21 manifest/DSL 一致；未知 paramsVersion/键 fail-closed；旧 fixture 可读。
- Data：DM-VER-01 ≥20 用例；typed tab 双读；版本引用无 head fallback；
  200/1000 冷开 p50/p95 有基线。
- MCP：规格由 manifest 生成/校验；排除项不生成工具。

### 5.2 DoD

每项=决策/AIRR/ADR + 契约/版本 + 实现（如批准）+ 单元/契约/真栈证据 + 旧库/
迁移/回滚 + 数据不变量测试 + 文档/账本。默认 off/入口可开/单测绿不算完成。

### 5.3 不宣称

- 不宣称 G2 冻结、G1 通过、Onshape 全量、完整数据管理、PDM/Release/BOM、
  多用户/HA/生产。
- Phase 0.5 退出不等于 Phase 1 完成；Phase 1 仍需逐族七维证据。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 6. 风险与决策依赖

| 风险/决策 | 处理 |
|---|---|
| D1 范围未定 | W1–W2 签字；未定不进入 W3 实现 |
| Identity/Region 失败 | 停止特征波次；回到 AIRR/方案 |
| Manifest/端口 Spike FAIL | 不冻结 G2 C1/C2；不铺新特征 |
| Data DM-VER/版本失败 | 先修账本/checkpoint/版本；不宣称数据管理 |
| Trust/lease 未就绪 | 不做多用户/PDM/BOM；G2 不冻结 |
| 1C 子系统（曲面/曲线、钣金/框架/Flex、MBD/PMI/材料/表格） | Owner 已批准纳入 Phase 1；Phase 0.5 只做 ADR/内核/许可/owner/验收计划，独立于核心波次，不实现 |
| 资源不足 | 缩减 1C/排除；不缩减身份/契约/数据最小集 |

**决策依赖**：D1 → D17/D11/D15/D18/D19/D20 → Phase 1 wave；G1 前置 →
G2 冻结；Phase 2 装配 → occurrence/part/typed tabs/version refs。

---

## 7. 不做什么

1. 不在 Exit Gate 前启动 Phase 1 全量特征/装配/PDM UI。
2. 不新增 FeatureType 来绕过 Manifest/端口/DAG/身份。
3. 不把 gated 当 planned；不以运行时 `full` 替代账本 `full=0`。
4. 不把 Phase 0.5 的 Spike/默认 off 写成 Gate 通过。
5. 不宣称完整数据管理/Onshape 全量/多用户/HA/生产。
