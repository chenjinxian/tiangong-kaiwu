# 规范冲突 Owner 决策登记（C-1..C-8，2026-12-06）

> **状态：Owner 决策已记录（2026-12-06）：D-01..D-11 按推荐解批准；D-12 按登记立场
> 仅作为 Phase B 前置门禁，签署时点不预判/不替代 ADR-MAP-15 与四份 AG1 AIRR 的
> 独立签署。2026-12-06 后续：Owner 已通过 OD-01..OD-05 另行批准 ADR-MAP-15 与四份
> AG1 AIRR（见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md`）；D-12 登记本身不变。
> 不是 ADR、不是 Gate 证据、不是实现/发布授权；ARB 为 owner-acting（非独立意见），
> Legal（D-01/D-11）仍独立且 blocked。**
> 日期：2026-12-06
> 依据（只读）：`docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md` §6/§7.5/§9、
> 根 `CLAUDE.md`、`luban-cad/CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`、
> `docs/architecture/CANONICAL-SOURCES.md`、`docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`、
> `ADR-G2-02`、`ADR-MAP-01/02/03/06/08/09/10`、`docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
> `luban-cad/packages/shared/src/modeling/{identity,direct-edit,feature,mate,feature-executor}.ts`。
> 范围：**只使用公开/脱敏信息**；本文件只新增决策登记，**不修改**既有 canonical 规范、
> `CLAUDE.md`、ADR 或产品代码，**不 commit**。
> **现行状态不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release。**
> **计数注明：本文中的 25 模块 / 37 test files / 1129 tests 等为 2026-12-06 记录时点；
> 决策时点基线为 31 modules / 43 test files / 1363 tests（modeling 31 files / 1018
> tests；freeze sourceHash `sha256:5d96a8ce…`）。**2026-12-07 DOCS-CLEAN3
> 当前最终基线为 shared 47 test files / 1620 tests、modeling 34 files / 1236 tests、
> freeze 33 modules `sha256:35b19c43…`（manifest `24875080…`）、bundle `15c234d9…`
> （source `0e04e95d…` clean，ci/release PASS；2026-12-07 DOCS-FINAL2 复核：
> 已 push（HEAD=origin=06cb818307）、未 release）；
> R2-BACKEND/R2-WEB 已局部只读接线（默认 off/只读），非配对发布/真栈；DOCS-CLEAN/
> DOCS-FINAL 的 46/1578、`c62d1a58…`、`a59829b6…` 与旧 `773fa42f…`/dirty 为历史；
> 31/43/1363 仅为决策时点，FIX3 的 46/1574 亦为
> 历史，不是当前值。**
> 本登记不回溯改写决策正文（见 `AG1-PHASE-B-STATUS-2026-12-06.md`）。**

**阅读规则**

> **§4 已记录 Owner 2026-12-06 对 D-01..D-12 的签署（D-12 仅按登记立场）。**
> 以下规则适用于未来新增/重开项；D-01..D-12 以 §4 的已签记录为准，不再视为“待签”。

1. 本文件中的“推荐”在未签项中是**未批准建议**，不是默认裁决；D-01..D-12 已按 §4 签字。
2. 只有 Owner 在 §4 明确写下 `A` / `B` / `条件批准` / `拒绝` / `暂缓` 并签字，才形成有效裁决。
3. **未在 §4 记录签字 = 冲突仍未裁决，规范原文继续有效**；不得以“推荐”或本文件的存在代替签字。
4. 本登记不修改也不替代任何 ADR/AIRR。签字后由后续 PR 按裁决修改规范，并在对应文档登记
   `superseded` / 例外 / 迁移；实现仍需 AIRR/ADR 与真栈证据。
5. “Owner+ARB”不等于独立 ARB 意见。当前 `ADR-MAP-01/08/09` 已记录 ARB 为
   **owner-acting（非独立意见）**；Legal 事项保持独立、blocked。

---

## 0. 决策机制与编号

### 0.1 编号

- `C-1..C-8`：`ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md` §6 登记的规范冲突。
- `D-01..D-08`：本登记为每个冲突建立的 Owner 决策行。
- `D-09..D-11`：审计 §7.5 要求 Owner 现在裁决的三个上位问题（产品边界、BIS 角色、几何/许可路线）。
- `D-12`：与本登记同一签署窗口的 Phase 0 关联门禁（ADR-MAP-15 + 四份 AG1 AIRR），
  不是 C-1..C-8 冲突项。

### 0.2 有效裁决词汇

| 结果 | 含义 |
|---|---|
| `A` | 采选项 A，并授权后续 PR 按 A 修改规范/契约 |
| `B` | 采选项 B，并授权后续 PR 按 B 修改规范/契约 |
| `条件批准` | 仅在一组书面条件/期限内有效；条件必须逐条列出 |
| `拒绝` | 不采纳当前 A/B，冲突保持未裁决；需重新提交选项 |
| `暂缓` | 明确推迟；必须写复查日期与前置证据，不得默认等于 A 或 B |

### 0.3 生效与执行边界

- 签字只产生**决策记录**，不产生产品实现、不冻结 schema/接口、不关闭 Gate、不授权发布。
- P0 级语义/许可变化仍须按 `DEVELOPMENT-RULES.md` §5 登记例外（Owner 书面 + ADR + 期限 + 退出计划）。
- 任何实现开工前仍须 AIRR；任何 schema/契约变更仍须版本 bump、双端同发布、旧 fixture 与回滚方案。
- 计数、测试与 harness 通过不得被用作本登记任何决策的“已实现”证据（见 §5）。

---

## 1. 总览

| 决策 | 冲突 | 现有规范来源 | 推荐/选择 | 签字主体 | 状态（2026-12-06） |
|---|---|---|---|---|---|
| D-01 / C-1 | TrueForm“唯一内核” vs ACIS 生产基线 | `CANONICAL-SOURCES.md`、`luban-cad/CLAUDE.md` 铁律 4、ADR-MAP-10 | **A**：ACIS 受控生产基线；TrueForm 长期第二后端 | Owner+ARB（Legal 另签） | **Owner 已批准 A**；Legal blocked |
| D-02 / C-2 | EDE 执行器 vs 仅存储/通知 | 根 `CLAUDE.md`、ADR-MAP-01 §2.1、ADR-MAP-08 §2.8 | **A**：EDE 仅可选存储/通知；单一 evaluator | Owner+ARB | **Owner 已批准 A** |
| D-03 / C-3 | DAG 拓扑执行 vs history-ordered | `09` §7.2、ADR-MAP-08 §2.1 | **A**：history-ordered 执行；DAG 只校验/失效 | Owner（ARB 会签建议） | **Owner 已批准 A** |
| D-04 / C-4 | 几何回退 vs fail-closed | `09` §7.3/§9、ADR-G2-02 §2.2(4)、ADR-MAP-03/06 | **A**：ID-first fail-closed；仅显式 QuerySpec/用户重选 | Owner+ARB | **Owner 已批准 A** |
| D-05 / C-5 | `orderKey` 显示 vs `historyPosition` 语义 | ADR-G2-02 §2.1(4)、ADR-MAP-08 §2.1 | **A**：historyPosition 是语义执行序；orderKey 只显示/兼容 | Owner（ARB 会签建议） | **Owner 已批准 A** |
| D-06 / C-6 | shared 契约 vs 运行时引擎 | `CROSS-REPO...` §1/§4.1、`luban-cad/CLAUDE.md` 包边界、AG1-BIS 设计 §0.3 | **A**：shared 只契约；运行引擎移 reference-only + 产品 conformance gate | Owner+ARB | **Owner 已批准 A**；B 未采纳 |
| D-07 / C-7 | direct-edit group 基数 | `direct-edit.ts`、ADR-MAP-09 §2.4 | **A**：一个逻辑组可含多物理事务；一次用户动作仍一个 undo 项 | Owner+ARB | **Owner 已批准 A** |
| D-08 / C-8 | PersistentRef 缺 OutputRef/InstancePath/rowId | `identity.ts`、`feature.ts`、`mate.ts`、ADR-MAP-03/08 | **B**：独立冻结 canonical 类型 + 显式 ReferenceTarget | Owner+ARB | **Owner 已批准 B** |
| D-09 | 产品边界 | 审计 §7.5 | **A**：单写者 Part Studio + 基本装配 | Owner+ARB | **Owner 已批准 A** |
| D-10 | BIS 的角色 | 审计 §7.5 | **A**：BIS 是文档/版本/ACL 基座；设计历史在应用层 | Owner+ARB | **Owner 已批准 A** |
| D-11 | 几何数据与许可路线 | 审计 §7.5、ADR-MAP-10 | **A**：ACIS SAB 受控基线 + TrueForm 阶梯；中立 BRep 仅在 Legal/ADR 后评估 | Owner+ARB（Legal 独立） | **Owner 已批准 A**；Legal blocked |
| D-12 | ADR-MAP-15 + 四份 AG1 AIRR | `AG1-PHASE-B-STATUS`、`AG1-EXECUTION-PLAN` | 仅登记为关联门禁，不预判批准/条件/拒绝 | Owner | **按登记立场记录**；签署时点不构成 AIRR/ADR 批准；同日后续 OD-01..OD-05 另行批准 |

---

## 2. 逐项决策登记

### C-1 / D-01 TrueForm“唯一内核” vs ACIS 生产基线

**冲突原文/位置**

- `docs/architecture/CANONICAL-SOURCES.md` “真形（TrueForm）几何内核 / 绳墨”行：
  “**真形（TrueForm）几何内核是唯一几何内核来源**；经冻结接口接入”。
- `luban-cad/CLAUDE.md` 铁律 4：“生成物由 **真形（TrueForm）几何内核** 产出（BRep）”。
- 对立事实：`ADR-MAP-10` §1/§6 与 `CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md` §1.4
  规定当前生产内核是 **ACIS Modeler + Polyhedra**，TrueForm 仍为 M0；审计 §3.5 判
  “TrueForm 作为当前依赖 NO-GO；作为长期第二后端 GO”。

**当前事实**

- 生产 BRep 走 ACIS SAB；`INTERFACE-FREEZE-MATRIX.md` 登记 TrueForm 公共 API
  **0.1.0（M0，未接入）**。
- `ADR-MAP-10` 明确当前为 TF0；TF1–TF7 是阶梯；TF4 前禁止 SAB+TrueForm 双写，
  TrueForm 不得进入产品写路径。
- 因此“唯一来源”是目标承诺，不是当前实现事实。不签此裁决，规范与生产继续矛盾，
  且容易被误读为“TrueForm 已可用/可切换”。

**可选裁决**

- **A（生产基线口径）**：ACIS Modeler+Polyhedra 是受控生产基线；TrueForm 是长期第二后端，
  按 TF0–TF7 推进。`CANONICAL-SOURCES.md` 与 `luban-cad/CLAUDE.md` 铁律 4 改为
  “ACIS 受控基线 + TrueForm 契约优先第二后端”；TrueForm 未经 M1/TF4 不得写入或切换。
- **B（目标口径 + 例外）**：保留“TrueForm 是唯一几何内核来源”的规范表述，把 ACIS
  作为已登记的 P0-09 例外（Owner 书面 + ADR + 失效日期 + 退出计划），并明确在 TrueForm
  M1 前不得宣称“唯一内核”已实现。

**推荐解（未批准）**

- 推荐 **A**。理由：与现行生产、ADR-MAP-10、CROSS-REPO 目标一致；避免把 M0 写成可用；
  保留 TrueForm 轨道和替换接缝；不改变 ACIS/TrueForm 的 Legal blocked 状态。
- 该推荐**不等于批准**。若 Owner 选 B，必须同时签 P0-09 例外与到期/退出计划，否则规范
  仍与事实冲突。

**影响面**

- Canonical 规范、品牌/内核表述、P0-09 许可、native BRep 标签、release/SBOM、能力账本、
  文档索引、Onshape 对齐口径、Legal。
- 不影响当前产品代码；不授权 native/TrueForm 接线。

**签字主体**

- **Owner+ARB**（架构/内核口径）。
- **Legal 独立签字**（ACIS 授权与 TrueForm 分发/许可）不属于本登记，保持 blocked。
- 若选 B，另需 P0-09 例外签字。

**失效/回滚**

- 失效条件：TrueForm 达到 M1 且 SAB/双后端/迁移/回滚/provenance/Legal 全部就绪；或 ACIS
  授权失效；或 Legal 对任一内核作出相反结论。
- 回滚：恢复原规范文字并登记 `superseded` 记录；不改产品代码；TrueForm 任何 cutover
  另立 ADR，失败回退 ACIS 基线。

---

### C-2 / D-02 EDE 执行器 vs EDE 仅存储/通知

**冲突原文/位置**

- 根 `CLAUDE.md` 第 73 行：“特征求值走 iTwin EDE；标准事件 `onCommitted`/
  `onModelGeometryChanged` 是唯一提交/几何变更信号。”
- `ADR-MAP-01` §2.1：“**EDE 只做可选 storage/notification adapter**，不是 projection，
  也不做 feature/op 执行器或第二套 dirtiness/undo 权威。”
- `ADR-MAP-08` §2.8：“EDE 仅是可选 storage/notification adapter，不执行 kernel、不决定
  cursor、suppression、dirty closure、cache validity 或 undo。”

**当前事实**

- `ADR-MAP-01/08` 已由 Owner 批准；审计 §0.3/§4.3 指出 legacy / plan-gated / EDE 三路径
  并存，EDE 不能当执行器（同步、无 ports/cache/config/cursor、回调越界、cycle poison）。
- 当前实现仍有 EDE save-time 写与 legacy 路径；根 `CLAUDE.md` 仍写“求值走 EDE”。
  该表述与已批准 ADR 不一致，是“第二套 dirtiness/undo 权威”的制度入口。

**可选裁决**

- **A（单一 evaluator）**：根规范明确 supersede；EDE 只做可选存储/通知适配器；执行权威是
  单一 ordered-history evaluator（过渡期 in-MS，目标 GS）；EDE 执行、决定 dirty/undo
  一律禁止。同步修改根 `CLAUDE.md` 与冻结矩阵相关表述。
- **B（EDE 执行器保留）**：保留 EDE 作为部分路径执行器，但以 P0-01/P0-05 例外批准；必须
  修订 ADR-MAP-01 §2.1 与 ADR-MAP-08 §2.8，并明确接受两套 dirtiness/undo，不得再宣称
  单一 evaluator。

**推荐解（未批准）**

- 推荐 **A**。理由：与已批准 ADR-MAP-01/08 一致；避免永久三路径；保护 undo/cache/dirty
  单一权威；不改变 iTwin 作为文档/渲染底座（P0-01 仍成立）。
- 该推荐**不等于批准**；若选 B，必须同时给出 P0 例外、期限、退出计划与双权威验收。

**影响面**

- 根规范、ADR-MAP-01/08、MS 求值路径、cache/dirty/undo、预览/提交、迁移与测试。
- 不改变标准事件 `onCommitted`/`onModelGeometryChanged` 的唯一信号地位。

**签字主体**

- **Owner+ARB**（P0-01/P0-05 解释与执行权威）。

**失效/回滚**

- 失效条件：EDE 补齐 ports/cache/config/cursor/rollback 语义，且能作为唯一执行器通过
  conformance；或 GS 方案被否决。
- 回滚：恢复根规范原文并登记 P0 例外；不得静默切换；已存在的 EDE 存储/通知适配器可保留，
  但不得成为执行/undo 权威。

---

### C-3 / D-03 DAG 拓扑执行 vs history-ordered 执行

**冲突原文/位置**

- `09-INDUSTRIAL-TARGET-ARCHITECTURE.md` §7.2：“执行器：DAG 拓扑排序；`treeIndex` 只做显示/
  tie-break；显式 dirty closure。”
- `ADR-MAP-08` §2.1：“用户可见有序历史是唯一执行顺序……**禁止用任意拓扑排序替代
  feature-list order**。基线执行按 historyPosition 逐行进行。”

**当前事实**

- ADR-MAP-08 已 Owner 批准；审计 §2.3 明确“用户可见历史是有序 feature list；底层 DAG 只做
  依赖合法性、cycle、dirty closure 和失效传播；禁止任意拓扑排序执行”。
- 当前生产仍是追加式单链 + 显示游标，尚未实现目标历史；但目标契约已选 history-ordered。
  `09` §7.2 是旧目标表述，与已批准 ADR 冲突。

**可选裁决**

- **A（history-ordered）**：以 ADR-MAP-08 为准；DAG 只做依赖合法性/cycle/dirty closure/
  失效传播/显示；基线执行按 historyPosition 逐行；reorder 必须过全部依赖校验；禁止任意
  拓扑重排。
- **B（DAG 拓扑执行）**：保留 `09` §7.2 的 DAG 拓扑排序执行，`treeIndex` 仅显示；这将
  supersede ADR-MAP-08，并放弃 Onshape 的 insert/rollback/Final/变量位置语义。

**推荐解（未批准）**

- 推荐 **A**。理由：与已批准的 ADR-MAP-08、Onshape 语义、审计结论一致；DAG 仍保留为
  依赖校验/失效工具，不是执行顺序权威。
- 该推荐**不等于批准**；若选 B，必须修订 ADR-MAP-08 并明确承认历史编辑能力降级。

**影响面**

- 执行器、历史模型、feature graph、pattern/mirror、变量可见性、UI 树、迁移、测试。
- 规范层只需修正 `09` §7.2；产品实现仍需 S-4 等 spike 与真栈证据。

**签字主体**

- **Owner**（ADR-MAP-08 已 Owner 批准；修正旧目标文档属于对齐决定）。
- ARB 会签为建议项，不是本项生效前提；若 ARB 有独立意见应记录。

**失效/回滚**

- 失效条件：S-4（有序历史/中间插入/rollback/reorder）失败且产品边界接受非 Onshape 历史；
  或 ADR-MAP-08 被正式替代。
- 回滚：恢复 `09` §7.2 原文并登记 ADR-MAP-08 的替代关系；不改产品代码。

---

### C-4 / D-04 几何回退 vs fail-closed

**冲突原文/位置**

- `09` §7.3：“插入/删除/多输出后引用解析有几何回退/查询命名；失败 fail-closed。”
- `09` §9：“拓扑 ID：……无几何回退则明确引用失效语义。”
- `ADR-G2-02` §2.2(4)：“允许几何回退/查询命名作为**显式**解析策略……回退结果必须可诊断
  （resolved-by-geometry/ambiguous/not-found），不得静默命中；无法判定时 fail-closed。”
- `ADR-MAP-03` §2.4（四态 fail-closed）与 `ADR-MAP-06` §2.1/§2.2（无 stale fallback、
  无 nearest/名称猜测）：ambiguous/stale/unsupported 一律 fail-closed；
  **不得回退到 area/index/centroid/nearest**；签名只做 matcher。

**当前事实**

- `shared/src/modeling/identity.ts` 已实现四态 `resolved/stale/ambiguous/unsupported`；
  `PersistentRef` 拒绝 `bodyKey`/`nodeId`/`index`/`area`/`nearest` 等位置字段；失败结果
  结构上不带 `target`。
- 生产仍使用 legacy `{nodeId,entityId}` 与 nearest-point 选择；但目标契约已选 ID-first
  fail-closed。`09` 与 ADR-G2-02 的“几何回退”表述会为隐藏改指留下制度口子。

**可选裁决**

- **A（严格 fail-closed）**：持久引用只允许 ID-first 四态；0=stale、1=resolved、>1=ambiguous、
  不支持=unsupported；只允许显式 `QuerySpec` 或用户重选；签名只校验 ID 命中，不做候选搜索；
  **禁止任何自动几何回退**（area/index/centroid/nearest）。ADR-G2-02 §2.2(4) 的“显式几何
  回退”被 supersede 或收紧为仅诊断。
- **B（显式诊断回退）**：允许 `resolved-by-geometry` 作为**临时 UX 修复路径**，但必须：
  显式触发、结构化诊断、永不持久化为身份、写操作必须用户确认；并修订 ADR-MAP-03/06
  为该例外留出明确条款。

**推荐解（未批准）**

- 推荐 **A**。理由：与 identity.ts 现行契约、ADR-MAP-03/06、审计 §0.3/§4.3 一致；避免
  “集合消费/最近命中”再次固化；重选成本是一次性 UX 成本，优于静默改指。
- 该推荐**不等于批准**；若选 B，必须另立 ADR、给出 HITL 与证据，不能由实现自行放宽。

**影响面**

- 身份/引用解析、QueryEngine、特征/直改、选择、迁移、UI 重选、测试。
- 不影响 `SolidKernel.h` 或几何内核本身。

**签字主体**

- **Owner+ARB**（P0-06/身份安全语义）。

**失效/回滚**

- 失效条件：S-1/S-6 证明 fail-closed 造成不可接受的 re-select 率，且产品边界要求放宽。
- 回滚：回到 fail-closed 契约；任何 B 的试点必须可一键关闭并保留诊断；不得重新引入
  静默 nearest/area/index 回退。

---

### C-5 / D-05 `orderKey` 显示 vs `historyPosition` 语义

**冲突原文/位置**

- `ADR-G2-02` §2.1(4)：“**`orderKey` 只作显示/tie-break**；依赖关系由 inputs/outputs 表达；
  G2 不冻结 `FeatureRow` 的持久布局。”
- `ADR-MAP-08` §2.1：“每个 Part Studio workspace 维护全序 `HistoryRow[]`；每行有稳定
  `rowId`、`historyPosition`……**`historyPosition` 在同一 workspace、同一历史 revision 内
  唯一且有语义**；重排可改变它，但不得改变持久身份。”

**当前事实**

- 生产 `FeatureTreeEntry` 只有 `orderKey`（追加式单链），无持久 `historyPosition`；
  sketch 没有持久 historyPosition；reorder 只校验 feature→feature 边。
- ADR-MAP-08 已 Owner 批准；ADR-G2-02 仍是 Proposed（未 ARB 签字），其 §2.1(4) 与
  ADR-MAP-08 冲突。ADR-MAP-08 同时规定显示顺序 `displayOrder` 与 historyPosition 分离。

**可选裁决**

- **A（historyPosition 语义）**：`historyPosition` 是语义执行序；`orderKey` 只作显示/
  tie-break/legacy 兼容；迁移仅在旧 `orderKey` 形成唯一全序时映射，ties/缺失进入
  `legacy-unresolved`；身份绝不从位置派生。标记 ADR-G2-02 §2.1(4) 被 ADR-MAP-08 supersede。
- **B（orderKey 语义）**：保留 `orderKey` 为语义执行序，`historyPosition` 只作显示/投影；
  这将与 ADR-MAP-08 冲突，并使 insert/rollback/reorder 语义失效。

**推荐解（未批准）**

- 推荐 **A**。理由：与已批准的 ADR-MAP-08 和审计 §2.3 一致；保留旧 `orderKey` 的兼容
  读取；不把显示顺序当执行顺序。
- 该推荐**不等于批准**；若选 B，必须正式替代 ADR-MAP-08，并接受历史编辑能力降级。

**影响面**

- 历史 schema、UI 树、执行器、API、迁移、测试、旧文档 dual-read。
- 不改变 `FeatureTreeEntry` 现有字段；新增/迁移属后续契约工作。

**签字主体**

- **Owner**（ADR-G2-02 为 Proposed、未 ARB 签字；ADR-MAP-08 已 Owner 批准；本项是
  supersession 记录）。
- ARB 会签为建议项；若 ARB 有独立意见应记录。

**失效/回滚**

- 失效条件：S-4 无法建立 historyPosition 唯一性/迁移；或 ADR-MAP-08 被替代。
- 回滚：恢复 ADR-G2-02 §2.1(4) 原文并标注 ADR-MAP-08 被 block；不批量改写旧数据。

---

### C-6 / D-06 shared 契约 vs shared 运行时引擎

**冲突原文/位置**

- `CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md` §1/§4.1：公开 `@luban-cad/shared`
  只承载跨仓契约；运行引擎（NamingService、QueryEngine、FeatureExecutor、PDM、
  Collaboration 等）移至 `packages/modeling-reference`（仅测试/对拍/参考，不进生产依赖）。
- `luban-cad/CLAUDE.md` 包边界表：`packages/shared` 负责“跨仓契约（FeatureOp/草图/选择 DTO）”，
  **不承担“运行时实现、私有平台代码”**。
- 冲突事实：`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md` §0.3 将
  `naming-service.ts`（in-memory 参考运行时）、`query-engine.ts`（合成 GeometryContext
  参考执行器）、`feature-executor.ts`（ordered history 参考）列为可复用模块，同时 §0.2
  声明它们只是语义参考、不是产品证据；审计 §5 P1-16 记录 shared 约 94k 行运行引擎，
  与 backend 生产引擎、map-harness 合成模型形成三套语义。

**当前事实**

- `shared/src/modeling` 已有 25 模块、37 test files / 1129 tests（T1-B 记录时点；
  决策时点 31 模块 / 43 files / 1363 tests；2026-12-07 DOCS-CLEAN3 当前最终
  34 files / 47 test files / 1620 tests，见文件头注释）；其中包含参考运行时，
  但未接 RPC/backend、未做真栈/StandaloneDb 证据（`AG1-PHASE-B-STATUS`）。
- 后端 `FeatureService/FeatureEngine` 是生产实现；harness 是第三套合成模型。三套语义
  并存是审计认定的“必然分叉”风险。
- `CROSS-REPO` 已提出 `modeling-reference` 只读参考包；尚未执行迁移。

**可选裁决**

- **A（契约-only + reference-only oracle）**：`shared` 只保留契约/类型/校验/解析/hash/
  错误码；运行引擎移至 `packages/modeling-reference`，仅供 harness/对拍，不得被生产
  import；以 S-6 conformance gate 强制用同一 corpus 经真实 RPC/backend 跑通，禁止第三套
  语义成为生产。
- **B（单一生产引擎包）**：建立独立生产引擎包（如 `@luban-cad/modeling-engine`），MS 与
  harness 共用；`shared` 只 re-export 契约；生产依赖该引擎包并版本化。此选项要求更大的
  跨仓发布/兼容承诺，但语义分叉风险最低。

**推荐解（未批准）**

- 推荐 **A**。理由：与 CROSS-REPO 目标布局和 `luban-cad/CLAUDE.md` 包边界一致；避免让
  公开 shared 成为私有 backend 的生产运行时；S-6 gate 足以先暴露分叉，再决定是否升级到 B。
- 该推荐**不等于批准**；若 Owner 选 B，必须把 `shared` 拆为 `contracts`/`engine` 两个
  发布单元，并让 MS 以生产依赖方式采用，不能仅“复制代码”。

**交叉引用（T1-C 设计）：** `SHARED-RUNTIME-BOUNDARY-2026-12-06.md` 的推荐是建立
独立生产引擎包 `@luban-cad/modeling-engine`（相当于本登记选项 **B**）。Owner 于
2026-12-06 按本登记推荐解选择 **A**（shared 只契约 + `modeling-reference` oracle +
真实 RPC/backend conformance gate）；因此 T1-C 文档中的 **B 推荐未被采纳**，仅保留为
备选/回退。两条路线都必须有 S-6 真实 RPC/backend conformance gate，且都不得把运行
引擎继续留在 `shared`。任何向 B 的切换需另立 ADR/重新决策，不能由实现自行选择。

**影响面**

- 包布局、exports、构建顺序、CI、backend 集成、harness、发布列车、P0-07。
- 本决策不删除任何现有模块；迁移需单独 AIRR/ADR 与旧 import 兼容窗口。

**签字主体**

- **Owner+ARB**（包边界/P0-07 契约治理）。

**失效/回滚**

- 失效条件：S-6（同一 corpus 经真实 RPC/backend）失败，证明 reference-only 无法收敛语义；
  或 MS 明确要求共享生产引擎。
- 回滚：保留现有模块并标记 reference-only；恢复生产 import 需显式例外；不得以删除代码
  作为“回滚”。

---

### C-7 / D-07 direct-edit group 基数

**冲突原文/位置**

- `luban-cad/packages/shared/src/modeling/direct-edit.ts` 模块不变量：
  “a group may never aggregate two direct-edit rows or two physical transactions here.”
  实现上 `DirectEditUndoGroup` 为 `rowIds: [string]`、`txnIds: [string]`、
  `itemCount = DIRECT_EDIT_UNDO_ITEM_COUNT = 1`。
- `ADR-MAP-09` §2.4：“一次已提交用户动作对应**一个 operation group、一次用户 Undo/Redo、
  一张聚合 receipt**；组可包含**多个 OpLog 行、多个 native txn、多个 GeometryOp** 以及
  全部 EDE indirect writes，**不强制一组一个事务**。”
- `ADR-MAP-08` §2.7：直接编辑与普通特征共享 ordered evaluator、journal/undo、refs、
  suppression、rollback、dirty closure；accepted edit 产生持久 direct feature record。

**当前事实**

- `direct-edit.ts` 是参考契约，**未接** `EditTools.startCommand`、IPC、RPC、backend、
  BIS、kernel（模块头明确声明）。
- ADR-MAP-09 已 Owner 批准；C7 operation group 仅是 service/RPC 切片，未接普通产品命令、
  草图和直接编辑；两套物理 undo 仍存在。
- 因此当前冲突是**契约基数**冲突，不是已实现行为冲突；但若先冻结 direct-edit 的
  `1 row / 1 txn`，后续混合特征+直改会被迫拆成多次 undo 或第二套栈。

**可选裁决**

- **A（多物理事务组）**：一个逻辑 operation group 可含多个 direct-edit 行、多个 OpLog 行、
  多个 native txn、多个 GeometryOp；**一次用户动作仍恰好一个 undo 项**；组关闭前必须归集
  全部间接写入并具备逆序补偿；混合“特征+直改”只有在显式 group envelope、同一 receipt 与
  同一 undo 项下允许。`direct-edit.ts` 后续按此扩展（不在本登记中改代码）。
- **B（严格一组一行一事务）**：保留 direct-edit 的 `1 row / 1 txn` 硬约束；修订 ADR-MAP-09
  为不允许混合组；特征+直改必须拆成多个用户动作/多个 undo 项，并接受两套栈或显式边界。

**推荐解（未批准）**

- 推荐 **A**。理由：与已批准的 ADR-MAP-09 §2.4、ADR-MAP-08 §2.7、P0-10 的“一次用户
  动作一个撤销单位”一致；避免把物理事务数误当用户可见粒度。
- 该推荐**不等于批准**；若选 B，必须同时修订 ADR-MAP-09 与 direct-edit 契约，并明确
  两套 undo 的边界与 UX。

**影响面**

- shared direct-edit/command 契约、MS journal、native 事务、undo、receipt、混合特征+直改、
  测试与冻结清单。
- 不改变“不可逆组阻断 Undo”“失败零半组”等 ADR-MAP-09 不变量。

**签字主体**

- **Owner+ARB**（P0-05/P0-10 事务与 undo 语义）。

**失效/回滚**

- 失效条件：AT-07 证明多事务组无法保证补偿/原子性，或两套 undo 无法收敛。
- 回滚：契约版本 bump，保留旧 `1 row / 1 txn` 作为 legacy adapter；不得半组成功；
  混合组默认 off，经证据后再 enable。

---

### C-8 / D-08 PersistentRef 缺 OutputRef/FeatureInstancePath/rowId

**冲突原文/位置**

- `luban-cad/packages/shared/src/modeling/identity.ts` 的 `PersistentRef` 联合包含
  `BodyIdRef/FaceRef/EdgeRef/VertexRef/PlaneRef/CurveRef/SurfaceRef/RegionRef/PartRef/
  FeatureRef/SketchIdRef/SketchEntityRef/SketchVertexRef/MateConnectorRef`；
  `FeatureRef` 只有 `{featureInstanceId, portId?}`，**没有** `OutputRef`、
  `FeatureInstancePath` 或 `rowId`。
- `OutputRef` 目前只定义在 `mate.ts`（`{kind:"output", outputKind, featureInstanceId,
  portId, outputRevision, bodySetId?}`），供 mate connector/assembly 使用；它没有
  `RefScope`，不在 `PersistentRef` 联合中。
- `FeatureInstancePath` 没有 canonical 导出类型；`metadata.ts` 内部以
  `readonly FeatureInstanceId[]`（`featurePath`）表达。
- `rowId` 是 `direct-edit.ts`/`feature-executor.ts` 的字符串约定，不是 canonical 身份类型。
- ADR-MAP-03 §2.2 要求 `OutputRef{scope, featureId, portId, outputRevision, bodySetId?,
  kind}` 与 `FeatureInstanceId + FeatureInstancePath`；ADR-MAP-08 §2.1/§2.8 要求
  `rowId`/`historyPosition` 与 `OutputRef{featureId,portId,outputRevision,...}`。

**当前事实**

- 目标契约已要求这些身份，但 shared 的实体引用联合没有承载它们；不同模块各自定义
  局部形态（mate 的 OutputRef、metadata 的 featurePath、direct-edit 的 rowId）。
- 这不是“少一个可选字段”，而是**输出身份、实例路径、历史行身份**三者的契约缺口；
  若在 Phase B 前不冻结，后续 pattern/mirror、annotation 锚点、direct-edit replay、
  assembly 引用会各自长一套。

**可选裁决**

- **A（单一联合扩展）**：扩展 `PersistentRef`，增加 `output` 变体（携带 canonical
  `OutputRef` + `FeatureInstancePath`）与 `historyRow`/`rowId` 变体；所有选择/查询/
  直改/注释 API 统一使用该联合；`outputRevision` 作为校验 pin，不参与身份比较。
- **B（独立 canonical 类型 + 显式包装）**：保持 `PersistentRef` 为实体/特征引用联合；
  把 `OutputRef` 从 `mate.ts` 提升为 canonical 身份类型（带 `RefScope`），新增
  `FeatureInstancePath` 与 `RowId` 类型；需要同时引用实体与输出的 API 使用显式的
  `ReferenceTarget = PersistentRef | OutputRef`（或等价包装），在边界做一次转换；
  **禁止同一语义同时持久化两种形态**。

**推荐解（未批准）**

- 推荐 **B**。理由：`PersistentRef` 的现行不变量是“ID 是名字，不是位置”；`rowId` 是
  历史行身份，`outputRevision` 是 revision pin，把三者塞进实体联合会制造第二个身份
  命名空间。独立类型 + 显式包装更易审计，也便于把 mate 的局部 `OutputRef` 统一为带
  `RefScope` 的 canonical 形态。
- 该推荐**不等于批准**；若选 A，必须证明 `outputRevision` 只作校验 pin、`rowId` 不参与
  几何解析，且不会出现同一输出的双重持久表示。

**影响面**

- shared identity/query/feature/command/direct-edit/mate/assembly/metadata 契约；
- FeatureOp/直改/注释锚点/pattern/mirror/assembly 引用；迁移、冻结清单、双端发布。
- 不改变 `PersistentRef` 现有字段的运行时校验；新增属 additive + 版本 bump。

**签字主体**

- **Owner+ARB**（P0-07 契约冻结与身份语义）。

**失效/回滚**

- 失效条件：S-1/S-2/S-3 证明现有联合不足以表达输出/实例路径/行身份，或 canonical
  OutputRef 与 mate/assembly 的局部形态无法收敛。
- 回滚：保留旧 `PersistentRef` 与旧 `FeatureRef` 作为 legacy 读取；新类型只增不改；
  契约版本回退需保留双读；不得把 rowId 当几何身份或把 outputRevision 当稳定 ID。

---

## 3. 八个特别裁决焦点（速览）

| 焦点 | 必须二选一 | 推荐（未批准） | 选另一支的后果 |
|---|---|---|---|
| TrueForm vs ACIS 生产基线 | A：ACIS 受控基线 + TrueForm 第二后端；B：TrueForm“唯一”+ ACIS P0 例外 | **A** | B 需 P0-09 例外/期限；在 M1 前不得宣称唯一内核可用 |
| EDE 执行器 vs 存储/通知 | A：仅存储/通知；B：执行器 + P0 例外 | **A** | B 需修订 ADR-MAP-01/08，接受双 dirtiness/undo，不能宣称单一 evaluator |
| DAG 拓扑执行 vs history-ordered | A：history-ordered；B：DAG 拓扑排序 | **A** | B 需替代 ADR-MAP-08，insert/rollback/Final/变量位置语义降级 |
| 几何回退 vs fail-closed | A：严格 fail-closed；B：显式诊断回退 | **A** | B 需另立 ADR，且必须 HITL、可诊断、永不持久化身份 |
| orderKey 显示 vs historyPosition 语义 | A：historyPosition 语义；B：orderKey 语义 | **A** | B 与 ADR-MAP-08 冲突，历史编辑能力失效 |
| shared 契约 vs 运行时引擎 | A：契约-only + reference oracle；B：单一生产引擎包 | **A** | B 需拆分 contracts/engine 并让 MS 生产采用；否则继续三套语义 |
| direct-edit group 基数 | A：一组可多物理事务；B：一组一行一事务 | **A** | B 需修订 ADR-MAP-09；混合特征+直改拆成多次 undo |
| PersistentRef 缺 OutputRef/InstancePath/rowId | A：扩展单联合；B：独立 canonical 类型 + 包装 | **B** | A 需证明 outputRevision 只作校验 pin、rowId 不作几何身份，且无双持久表示 |

> 速览只是索引；每个焦点的完整原文、影响面、签字主体与失效/回滚见 §2 对应 C 项。
> 表中“推荐”在 §4 签字前为未批准建议；D-01..D-12 已由 Owner 2026-12-06 按推荐
> 批准（D-12 仅登记立场），当前状态见 §4；本表保留批准前文字作为历史。

---

## 4. Owner 决策清单与签字记录（一页，2026-12-06 已签）

> **Owner 已于 2026-12-06 在对话中明确指示“按推荐解批准 D-01..D-12”。**
> 本节据此记录 Owner 选择；推荐解内容见各决策项。D-12 按登记立场只产生“Phase B
> 前置门禁”的登记，**签署时点不产生 ADR-MAP-15/四份 AG1 AIRR 的批准**；它们于同日
> 后续由 Owner 通过 OD-01..OD-05 单独批准（见 `AG1-OWNER-DECISION-PACKET`）。
> 签字记录不等于独立 ARB/Legal 意见，也不授权实现、发布或 Gate 关闭。

### 4.1 规范冲突决策 D-01..D-08

| 决策 | 需要 Owner 选 | 推荐 | 签字主体 | Owner 选择 | 日期 |
|---|---|---|---|---|---|
| D-01 TrueForm vs ACIS | A 受控基线 / B 唯一内核+例外 | A | Owner+ARB（Legal 另签） | **A** | 2026-12-06 |
| D-02 EDE 角色 | A 仅存储/通知 / B 执行器+例外 | A | Owner+ARB | **A** | 2026-12-06 |
| D-03 执行顺序 | A history-ordered / B DAG 拓扑 | A | Owner（ARB 会签建议） | **A** | 2026-12-06 |
| D-04 引用解析 | A fail-closed / B 显式诊断回退 | A | Owner+ARB | **A** | 2026-12-06 |
| D-05 orderKey vs historyPosition | A historyPosition 语义 / B orderKey 语义 | A | Owner（ARB 会签建议） | **A** | 2026-12-06 |
| D-06 shared 归属 | A 契约-only+reference / B 单一生产引擎包 | A | Owner+ARB | **A** | 2026-12-06 |
| D-07 direct-edit group | A 一组多物理事务 / B 一组一行一事务 | A | Owner+ARB | **A** | 2026-12-06 |
| D-08 输出/实例/行身份 | A 扩展 PersistentRef / B 独立 canonical 类型+包装 | B | Owner+ARB | **B** | 2026-12-06 |

### 4.2 上位决策 D-09..D-11（审计 §7.5，不能留给实现阶段）

| 决策 | 需要 Owner 选 | 推荐 | 签字主体 | Owner 选择 | 日期 |
|---|---|---|---|---|---|
| D-09 产品边界 | A 单写者 Part Studio + 基本装配 / B Onshape 全量（branch/merge、实时协同、drawings/sheet metal/weldments/MBD/PMI、公开 API/SDK） | A | Owner+ARB | **A** | 2026-12-06 |
| D-10 BIS 角色 | A 文档/版本/ACL 基座，设计历史在应用层 op journal/ordered history / B CAD 历史/协同权威 | A | Owner+ARB | **A** | 2026-12-06 |
| D-11 几何数据与许可路线 | A ACIS SAB 受控基线 + TrueForm 阶梯，中立 BRep 仅 Legal/ADR 后评估 / B TrueForm-first 或中立格式-first | A | Owner+ARB（Legal 独立） | **A** | 2026-12-06 |

> D-09 选 A 表示近中期的产品边界是**单写者 Part Studio + 基本装配**；全量 Onshape
> 仍可在后续以路线 C 的 op journal/版本图扩展，但不在本阶段承诺。D-11 的 A 不等于
> ACIS/TrueForm/STEP/healing 已获 Legal 批准；许可项继续保持 blocked。

### 4.3 关联门禁 D-12（不是 C-1..C-8 冲突）

| 决策 | 需要 Owner 做 | 本登记立场 | 签字主体 | Owner 结论 | 日期 |
|---|---|---|---|---|---|
| D-12 ADR-MAP-15 + 四份 AG1 AIRR | 批准 / 条件 / 拒绝 / 暂缓 | 本登记不预判；只登记为 Phase B 前置 | Owner | **按登记立场：仅登记为前置门禁；签署时点不构成 AIRR/ADR-MAP-15 批准；同日后续 OD-01..OD-05 另行批准** | 2026-12-06 |

### 4.4 签字块

| 角色 | 姓名 | 签字 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | **chenjinxian** | 按推荐解批准 D-01..D-12（D-12 仅按登记立场） | 2026-12-06 | 记录自本会话 Owner 明确指示；非独立 ARB/Legal 意见 |
| ARB（如要求会签） | owner-acting | 同 Owner（非独立意见） | 2026-12-06 | 未产生独立 ARB 签字 |
| Legal（D-01/D-11） | — | 未签 | — | 许可事项独立；ACIS/TrueForm/STEP/healing/GPL 仍 blocked |

**签署后仍然有效的边界**

- 本签字不关闭 G0/G1/Stage 1，不授权实现/发布/多用户，不冻结 schema/接口。
- 任何实现仍需 AIRR/ADR、版本 bump、双端同发布、旧 fixture 与真栈证据。
- 任何 P0 例外仍需按 `DEVELOPMENT-RULES.md` §5 登记期限与退出计划。

---

## 5. 计数能宣称什么、不能宣称什么

### 5.1 先对齐口径

| 计数 | 实际口径 | 当前核对 |
|---|---|---|
| **122 registry** | page-map 的 `dispositions.interface`（非 X 接口行）；registry 另有 4 个 X 元数据行，合计 **126 registry rows** | `docs/parity/part-studio-interface-registry.json` 当前 126 `interfaces`；page-map 声明 122 non-X + 4 X |
| **153 page-map** | 本地 corpus 的 Part Studio 页面数（56 Sketch + 81 Feature + 16 concept/UI/table/material）；page-map 另有 1 个 non-page 行，合计 **154 rows** | `docs/parity/part-studio-interface-page-map.json` 当前 154 `rows`；`counts.localCorpusPartStudioPages = 153` |
| **23 suites / 311 cases** | `scripts/map-harness` 参考 harness 的 suite/case 数；`run-all` 25/25 PASS | `AG1-PHASE-B-STATUS-2026-12-06.md`、`MAP-FULL-WBS-2026-12-06.md` A-09 |
| **1129 shared tests（记录时点）** | T1-B 时点 `luban-cad/packages/shared/src/modeling` 25 modules / 37 test files 的单元测试；**决策时点 shared 43 files / 1363 tests（modeling 31 files / 1018 tests）；2026-12-07 DOCS-CLEAN3 当前最终 shared 47 files / 1620 tests（modeling 34 files / 1236 tests）**，以实际命令输出为准 | `AG1-PHASE-B-STATUS-2026-12-06.md`、`AG1-SHARED-CONTRACT-MODULES-2026-12-06.md` |

**重要限定**

- `docs/parity/*` 与 `scripts/map-harness/` 在本次核对时为工作树未跟踪文件（`git status`
  显示 `??`），不是 committed evidence；page-map 的 `status` 为 `unreconciled`，且
  `declaredPages`/`conceptTopics` 两个 count check 仍为 `pass:false`。因此上表是
  **2026-12-06 工作树快照**，不是冻结基线；引用前必须提交并重新导出。
- 计数会随 registry/page-map/harness 更新而变化；不得把本表数字写成永久测试基线（P1-09）。

### 5.2 能宣称什么

- **目录/对账层**：122 个非 X 接口与 153 个页面有可追溯的 catalog 映射；
  `AG1-EXECUTION-PLAN` 记录 registry validator PASS（本轮未复跑）；page→semantic 的算术
  对账可复核（但整体仍 `unreconciled`，且 page-map 两个 count check 仍为 `pass:false`）。
- **参考语义层**：23 suites/311 cases 是确定性的参考模型自检；负例可证明 fail-closed；
  `run-all` 25/25 PASS 说明这些合成 runner 在当前工作树中可重复通过。
- **shared 契约层**：决策时点 43 files / 1363 tests（modeling 31 files / 1018 tests；
  T1-B 记录时点为 25 模块 / 37 files / 1129 tests；2026-12-07 DOCS-CLEAN3 当前
  最终 47/1620、34/1236）说明 shared `src/modeling` 的
  纯契约/参考模块在单元层面自洽；freeze hash 可固定导出面；这些可以作为
  “契约草案/参考实现”的证据。
- **文档层**：上述计数可以支撑“覆盖分析/差距清单/参考模型自洽”的讨论，不支撑产品能力。

### 5.3 不能宣称什么

- **不是生产实现证据**：未接 `LubanFeatureRpcInterface`、未接 backend `FeatureService/
  FeatureEngine`、未做 BIS/iModel 持久化、未做 StandaloneDb、未做真栈 e2e。
- **不是几何/求解器证据**：未经过真实 ACIS/TrueForm 内核路径、未经过 solver worker/
  绳墨；不证明几何正确性、拓扑身份、质量属性或性能。
- **不是 Onshape parity**：122/153 是目录覆盖，不是行为对齐；311 cases 是合成参考模型，
  不是 Onshape live 对拍；不得写“122 接口已实现/已对齐”。
- **不是 Gate/发布证据**：不得据此宣称 G0/G1/Stage 1 通过、专业 CAD 可用、可发布、
  多用户/HA/DR 就绪。
- **不是许可证据**：不改变 ACIS/GPL/STEP/healing/TrueForm 的 Legal blocked 状态。
- **不是“单一语义”证据**：shared 参考引擎、backend 生产引擎、harness 合成模型仍是三套
  语义；S-6 未通过前不得宣称统一实现。

> 审计原文已明确：311 个 harness case、shared 单测（记录时点 1129；决策时点
> 1363；2026-12-07 DOCS-CLEAN3 当前最终 1620）和 25/25 run-all 是**参考模型自检**，不是生产
> 路径证据，不得用于宣称专业能力或 Gate 通过。

---

## 6. 统一失效与回滚规则

1. **失效触发**（任一即需重开本登记对应项）：
   - S-1 拓扑 lineage、S-2 direct-edit replay、S-3 GS 纯求值、S-4 有序历史、S-6 单一实现
     任一失败；
   - S-11 blocked capability fail-closed、S-12 序列化/旧数据裁决未通过；
   - Legal 对 ACIS/TrueForm/STEP/healing/GPL 作出新结论；
   - ADR-MAP-15 或四份 AG1 AIRR 被拒绝/条件批准，导致前提变化；
   - registry/harness 从 reference 升为生产路径，或 shared 运行引擎被生产 import；
   - 任何新 ADR 改变本登记的前提（尤其是 EDE/TrueForm/identity/history 语义）。
2. **回滚方式**：
   - 文档层：恢复原规范文字并登记 `superseded`/`reopened`，保留本登记作为历史；
   - 契约层：additive 版本 bump，旧字段/旧形态保留 dual-read，旧客户端走 legacy adapter；
   - 行为层：开关 `off|shadow|enforce`，默认 off；失败回到上一同语义稳定路径；
   - 数据层：不批量改写旧文档、不静默重定向引用、不删除历史；失败零写 + 可诊断。
3. **不得用回滚掩盖失败**：不得以“重建空文档”“删除历史”“恢复跨 push native undo”
   冒充回滚；不得在未签字时把推荐解当默认行为。

---

## 7. 依据、边界与不宣称

**只读依据**

- 审计：`docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md` §0.3/§1/§2/§3/§4/§5/§6/§7.5/§9。
- 规则：`docs/DEVELOPMENT-RULES.md` P0-01/P0-05/P0-06/P0-07/P0-09/P0-10；`docs/architecture/CANONICAL-SOURCES.md`。
- 目标：`docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md` §7.2/§7.3/§9；
  `docs/architecture/CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md` §1/§4.1/§5.4。
- ADR：`ADR-G2-02`、`ADR-MAP-01/02/03/06/08/09/10`。
- 契约：`docs/architecture/INTERFACE-FREEZE-MATRIX.md`；
  `luban-cad/packages/shared/src/modeling/{identity,direct-edit,feature,mate,feature-executor}.ts`。
- 状态/计数：`AG1-PHASE-B-STATUS-2026-12-06.md`、`AG1-SHARED-CONTRACT-MODULES-2026-12-06.md`、
  `AG1-EXECUTION-PLAN-2026-12-06.md`、`MAP-FULL-WBS-2026-12-06.md`、`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`。
- 目录：`docs/parity/part-studio-interface-registry.json`、`docs/parity/part-studio-interface-page-map.json`、
  `scripts/map-harness/`。

**不宣称**

- 不宣称 C-1..C-8 的推荐解已实现、已修复或已落地；Owner 已按推荐批准 D-01..D-12
  （2026-12-06；D-12 仅登记立场），但**批准不等于实现完成、格式冻结、发布或 Gate
  通过**。§2 决策正文保留批准前的“未批准/推荐”原文，当前状态以文件头阅读规则与
  §4 签字记录为准，不因保留历史文字而重新变为“待签”。
- 不宣称 G0/G1/Stage 1 通过、G2 冻结、Stage 1 启动、生产/发布/多用户/HA/DR 就绪。
- 不宣称 TrueForm/ACIS 许可已解决，或 STEP/healing/InterOp/OCCT/GPL 可用。
- 不宣称 122/153/23/311/1363（记录时点 1129）是产品实现、Onshape parity、真栈或
  Gate 证据。
- 不宣称 §4 签字记录之外存在任何默示同意；§4 的 Owner 批准不是独立 ARB 意见，
  也不代表 Legal 对 ACIS/TrueForm/STEP/healing/GPL 的同意（Legal 仍 blocked）。
- 不修改任何既有规范/ADR/CLAUDE；本文件之外的动作需另行评审与授权。
