# P1 AIRR Batch 1 批准请求（2026-12-08）

> 状态：**Owner 2026-12-08 条件批准（conditional approval）；本文件保留为
> 请求/条件记录。条件批准不是实现授权、不是证据、不是 Gate/Stage/release 进展；
> 决定记录见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。**
> 对象：Batch 1 的 11 份 AIRR（Owner 2026-12-08 条件批准；C1–C6 未满足前不实现）。
> 决策回填：`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13）；评审依据：`AIRR-P1-BATCH1-SKETCH-REVIEW-AGENDA-2026-12-08.md`、
> `AIRR-P1-REVIEW-PACKET-2026-12-08.md`。
> 覆盖矩阵：`docs/parity/AIRR-COVERAGE-2026-12-08.md`（145/145 行有 Draft AIRR；
> 覆盖 ≠ 批准）。
> W0 证据：全局 145 行 `reviewed=5` / `not-collected=140` / `accepted=0`；
> W0-A 70 行中 5 reviewed / 65 not-collected；`acceptanceStatus` 全部
> `not-started`。5 行 reviewed = SK-C13/SK-C20/SK-K10/SK-K14/SK-K15（Owner
> 2026-12-08 确认，无第二人复核）。
> **2026-12-08 SK-K18 后计数更新（条件批准结论不变）**：矩阵 145 行/W0-A 70
> 行/队列 143/in-scope 未采集 138/全局 `not-collected=140`；C1–C6 条件批准
> 结论不变。下文 §6 的历史缺口引述保留当时口径（144/17 行）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release.**
> **已签字（Owner 条件批准，2026-12-08）；C1–C6 未满足前不进入实现。**

---

## 1. 请求目的与边界

1. Owner 已于 2026-12-08 在交互会话中对 11 份 AIRR 给出 **条件批准**
   （C1–C6）；本请求保留为条件记录。条件不是实现授权。
2. 请求确认 Batch 1 决策回填（D-R1/D-R2/D-R3/D-R4/D-R11/D-R12/D-R13）已正确
   写入各 AIRR 的范围/工作包/验收/失败码，且**不改变** AIRR 的 Draft/Pending 状态。
3. 本文件不替代 AIRR 正文、ADR、W0 `accepted` 证据或实现授权；不改变能力账本、
   Gate、Stage 或发布状态。
4. 签署后也只是**实现就绪性批准**：实现仍需（a）对应 W0 行 `accepted`、（b）
   独立 ADR/schema 批准、（c）Owner 明确开工批次、（d）shared → backend → web
   配对发布。
5. **建议不是批准。未签字前不进入实现。**

---

## 2. 逐份批准请求（11 份）

### 2.1 `AIRR-P1A-IDENTITY-WIRING-2026-12-08`

- **目的**：把持久身份（sketch entity/vertex/constraint/dimension、RegionRef、
  TopologyRef、Naming 生命周期/迁移）从默认 off 切片推进为 P1-A 产品写路径的
  唯一身份；删除退役、ID 不复用、四态解析、0 silent retarget。
- **覆盖矩阵行**：S1 横切：`SK-C*`、`SK-K*`、`SK-D*`、
  `SK-G01/G04/G07/G08/G10/G11`、`FT-01/FT-06`；覆盖文档将其列为跨切面
  （不逐行计数）。
- **已回填决策**：D-R1 适用；D-R2 适用（身份层）；D-R3 适用；D-R4 部分适用；
  D-R11 适用；D-R12 不适用；D-R13 不适用。
- **证据门**：W0-A 身份相关 live（删除/重命名/重排/Region/外部引用/undo）
  `accepted`；I1–I9 + E0–E5 + 真栈/冷开/0 silent retarget。当前全局
  reviewed=5 / not-collected=140 / accepted=0。
- **阻塞项**：W0-A 身份行未 `accepted`；Region tombstone/split/merge lineage
  schema ADR；Naming 删除退役↔undo 复活语义；X-05/X-11/X-15 未闭；产品默认
  启用需 CCB/配对发布。
- **建议决定**：**条件批准（建议，不是批准）**。条件：实现级 schema ADR +
  对应 W0 accepted + 默认 off + 配对发布 + 0 silent retarget 证据。

### 2.2 `AIRR-P1A-SOLVER-WORKER-2026-12-08`

- **目的**：solver-neutral worker 产品化（核心端口 + drag/inference/
  accept-as-driven/诊断/性能 conformance），求解可复现、失败零写、许可可审计。
- **覆盖矩阵行**：S3 横切：`SK-K*`、`SK-D*`、
  `SK-G01/G04/G05/G06/G07/G11`、F-2/F-3 求解前置。
- **已回填决策**：D-R1 适用；D-R2 不适用；D-R3 适用；D-R4 适用；D-R11 适用；
  D-R12 核心适用；D-R13 不适用。
- **证据门**：V1–V10；conformance 黄金向量；W0-A K/D 行 accepted；K10/K14/K15
  仅 reviewed（缺 error/undo）；solved+DOF0 真栈仍缺。
- **阻塞项**：D-2026-12-08-02 只批准核心端口，drag/inference/accept/
  诊断/性能扩展仍待 Owner 明确；G2/G3 capability/spike/conformance 未过；
  libslvs GPL 仅纯 SaaS，Legal/SBOM/on-prem/客户端门未闭；X-05 未闭；
  性能 PB-SK-01..05 数值未批；conic 求解映射 `pending`。
- **建议决定**：**条件批准（建议，不是批准）**。条件：Owner 明确批准范围扩展；
  X-05/FeatureOp envelope/CommandJournal 先关闭或显式处理；GPL Legal/SBOM；
  conformance；G2/G3 能力门；性能数值。若范围扩展不批准，则仅按核心端口
  批准，且不得宣称草图交互/诊断完成。

### 2.3 `AIRR-P1A-SKETCH-DOMAIN-2026-12-08`（S4 父）

- **目的**：S4 草图域全家族伞形验收（21 实体/15+3 约束/10 尺寸/10 编辑/
  诊断/外部/输出/迁移），不重复子 AIRR 实现。
- **覆盖矩阵行**：70 草图行：`SK-C01..C21`、`SK-K01..K18`、`SK-D01..D10`、
  `SK-E01..E10`、`SK-G01..G11`。
- **已回填决策**：D-R1/D-R2/D-R3/D-R4/D-R11/D-R12 均适用；D-R13 适用
  （迁移边界）。
- **证据门**：D1–D10；W0-A 70 行 `accepted`；真栈/几何 oracle/性能。当前
  W0-A 5 reviewed / 65 not-collected；全局 accepted=0。
- **阻塞项**：8 份子 AIRR 尚未决定；W0-A 70 行未 accepted；Text provider/
  字体许可；conic/slot schema；编辑关系 schema；Intersection/Quadrant schema；
  G2/G3；迁移 fixture。
- **建议决定**：**条件批准（建议，不是批准）**。条件：8 份子 AIRR 先获批；
  D10 证据门未达前不得宣称完成；本父 AIRR 不得先于子 AIRR 成为实现授权。

### 2.4 `AIRR-P1A-S4-ENTITIES-2026-12-08`

- **目的**：21 创建实体工具的 kind 映射/几何/UI/持久化/Region eligibility/
  失败与 1:1（含 Conic 新 kind、Slot relation、Text glyph provider）。
- **覆盖矩阵行**：主覆盖 `SK-C01..C21`（21）；关联 `SK-K17`/`SK-G10`/`SK-D06`
  （分别归约束/外部/尺寸）。
- **已回填决策**：D-R1 核心适用；D-R2 核心适用；D-R3 部分适用；D-R4 不适用；
  D-R11 不适用；D-R12 部分适用（间接）；D-R13 不适用。
- **证据门**：S4E-A1..A11；W0-A SK-C01..C21 accepted；几何 oracle/真栈。
  当前 C13/C20 仅 reviewed（C13 invalid/high rho；C20 expression/exact font
  未闭），其余 19 行 not-collected。
- **阻塞项**：Text glyph/font provider ADR + 字体/解析器许可（Legal）；
  Conic/Slot schema ADR；C13/C20 known gaps；Slot 多模式/宽度 live 未采；
  21 行未 accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：provider ADR + 许可；
  conic/slot ADR；C13/C20 缺口补齐并 accepted；未 provider 时 fail-closed。

### 2.5 `AIRR-P1A-S4-CONSTRAINTS-2026-12-08`

- **目的**：15 手动约束 + 自动推断 + Intersection/Quadrant 新 kind +
  glyph/选择 + DOF/冲突接口的 1:1。
- **覆盖矩阵行**：主覆盖 `SK-K01..K18`（18，含 K16 推断、K17 Intersection、
  K18 Quadrant）。
- **已回填决策**：D-R1 适用；D-R2 不适用；D-R3 部分适用；D-R4 部分适用；
  D-R11 核心适用；D-R12 核心适用；D-R13 不适用。
- **证据门**：S4K-A1..A13；W0-A SK-K01..K18 accepted；DOF/几何 oracle。
  当前 K10/K14/K15 仅 reviewed（缺 error/undo），其余 15 行 not-collected。
- **阻塞项**：Intersection/Quadrant 实现级 schema ADR（开放/闭合语义、
  Quadrant 自动生成 provenance）；G2/G3 solver 能力/spike/conformance；
  K error/undo 缺口；K16/K17/K18 live；求解器 conformance。
- **建议决定**：**条件批准（建议，不是批准）**。条件：新 kind ADR + G2/G3
  能力门 + K 行 error/undo accepted + 求解映射 conformance + W0 accepted。

### 2.6 `AIRR-P1A-S4-DIMENSIONS-2026-12-08`

- **目的**：10 尺寸子族、驱动/从动、单位/公差/负值/表达式/放置的 1:1；
  新建过定义自动 driven + 提示/回执。
- **覆盖矩阵行**：主覆盖 `SK-D01..D10`（10）。
- **已回填决策**：D-R1 部分适用（Slot relation 尺寸绑定）；D-R2 不适用；
  D-R3 部分适用；D-R4 核心适用；D-R11/D-R12/D-R13 不适用。
- **证据门**：S4D-A1..A14；W0-A SK-D01..D10 accepted；几何/DOF oracle。
  当前 10 行全部 not-collected；SK-D10 auto-driven 边界未采。
- **阻塞项**：SK-D10 live；自动 driven 的回执/审计/undo 设计；表达式/单位
  安全与持久化；10 行未 accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：SK-D10 accepted +
  回执/审计规格 + 表达式安全 + W0 accepted。

### 2.7 `AIRR-P1A-S4-EDIT-2026-12-08`

- **目的**：10 编辑工具 + Mirror/Linear-Circular Pattern/Transform（及 Slot）
  的参数化 relation 化；禁止独立副本。
- **覆盖矩阵行**：主覆盖 `SK-E01..E10`（10，含 SK-E10 Use/Project）；
  SK-E10 的 externalRefs 语义消费 S4-EXTERNAL。
- **已回填决策**：D-R1 适用（Slot 作为新 relation 类型）；D-R2 不适用；
  D-R3 核心适用；D-R4 不适用；D-R11 不适用；D-R12 不适用；D-R13 不适用。
- **证据门**：S4E-A1..A15；W0-A SK-E01..E10 accepted；关系 oracle。
  当前 10 行全部 not-collected。
- **阻塞项**：relation schema ADR（mirror/pattern/transform/slot）；稳定实例
  ID/skip/下游引用；复制哪些约束/尺寸以 live 为准；X-05/undo；10 行未 accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：relation ADR/schema +
  实例 ID/skip 验收 + W0 accepted + 禁止独立副本的 oracle。

### 2.8 `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08`

- **目的**：DOF/Constraint manager/Profile inspector/冲突冗余/推断 UI/拖拽/
  accept-as-driven/会话 undo/表达式单位诊断的 1:1。
- **覆盖矩阵行**：主覆盖 `SK-G01..G09`（9）；`SK-G10` 归外部、`SK-G11` 归
  输出/迁移。
- **已回填决策**：D-R1 部分适用；D-R2 部分适用；D-R3 部分适用；D-R4 核心
  适用；D-R11 适用；D-R12 适用；D-R13 不适用。
- **证据门**：S4G-A1..A13；W0-A SK-G01..G09 accepted；诊断 oracle。
  当前 9 行全部 not-collected。
- **阻塞项**：稳定诊断码/状态源 ADR；拖拽求解协议；accept-as-driven 回执/
  undo；Constraint manager/Profile inspector live；K error/undo 缺口；9 行
  未 accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：诊断码/拖拽协议 ADR +
  accept 回执/undo + W0 accepted + 单一 solve 权威。

### 2.9 `AIRR-P1A-S4-EXTERNAL-2026-12-08`

- **目的**：同文档边/轮廓边/面/曲面 → 草图；Use/Intersection/Pierce；
  externalRefs source pin/缺失/翻转/更新 fail-closed。
- **覆盖矩阵行**：主覆盖 `SK-G10`（1）；关联 `SK-E10`/`SK-K11`/`SK-K17`
  （主覆盖分别归 S4-EDIT/S4-CONSTRAINTS）。
- **已回填决策**：D-R1/D-R2/D-R3/D-R4/D-R13 不适用；D-R11 适用
  （Intersection 部分）；D-R12 部分适用（外部边参与 G2/G3 时）。
- **证据门**：S4X-A1..A12；W0-A SK-E10/K11/K17/G10 accepted；几何/Region
  oracle。当前四行全部 not-collected。
- **阻塞项**：silhouette 可追踪性/自交/类型变化 live；Intersection schema；
  externalRefs update/reselect；linked/version 明确后续；4 行未 accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：Intersection ADR +
  silhouette/更新语义 accepted + W0 accepted + linked/version 保持后续。

### 2.10 `AIRR-P1A-S4-OUTPUT-2026-12-08`

- **目的**：每 revision 输出、持久 RegionId、profile eligibility、下游消费门、
  缓存丢弃/冷开重建。
- **覆盖矩阵行**：主覆盖/共享 `SK-G11`（与 S4-MIGRATION 共担；coverage 文档将
  G11 同时计入两者）。
- **已回填决策**：D-R1 适用；D-R2 适用；D-R3 适用；D-R4 不适用；D-R11 部分
  适用；D-R12 不适用；D-R13 不适用。
- **证据门**：S4O-A1..A11；区域/下游 live + 几何 oracle；SK-G11（输出部分）
  accepted。当前 not-collected。
- **阻塞项**：text-glyph/conic/slot eligibility 取决于实体 ADR；下游
  RegionRef 绑定/失效；output schema 1.0.5 演进；区域 live 未采；G11 未
  accepted。
- **建议决定**：**条件批准（建议，不是批准）**。条件：实体 eligibility ADR +
  区域/下游 live accepted + no area/index fallback + W0 accepted。

### 2.11 `AIRR-P1A-S4-MIGRATION-2026-12-08`

- **目的**：v1 双读/只读、paramsVersion 写者门、legacySolvedSnapshot、映射/
  未解析、旧 fixture、迁移报告/回滚。
- **覆盖矩阵行**：主覆盖/共享 `SK-G11`（与 S4-OUTPUT 共担）。
- **已回填决策**：D-R13 核心适用；D-R1/D-R2/D-R3/D-R4/D-R11/D-R12 不适用。
- **证据门**：S4M-A1..A11；ADR-MAP-15/CH-S3-05 + 旧 fixture + 私有受控证据；
  SK-G11（迁移部分）accepted。当前 not-collected。
- **阻塞项**：B-15-04 私有证据不可核验；B-15-12 legacySolvedSnapshot 上限/
  窗口/GC 数值待 Owner；迁移分类器/旧 fixture/报告/回滚演练未完成；v1 只读
  不得污染 v2。
- **建议决定**：**条件批准（建议，不是批准）**。条件：Snapshot 上限/GC 批准 +
  旧 fixture/回滚演练 + 私有证据可核验 + W0 accepted。

---

## 3. 汇总条件（所有条件批准共同适用）

| # | 条件 | 内容 | 关联 AIRR |
|---|---|---|---|
| C1 | **W0-A 缺口** | 全局 reviewed=5 / not-collected=140 / accepted=0；W0-A 70 行仅 5 reviewed、65 not-collected；5 行无第二人复核；Known gaps（K error/undo、C13 invalid/high rho、C20 expression/exact font）未闭。未 accepted 的行不得标 `F`。**2026-12-08 Owner 对 SK-C13/C20/K10/K14/K15 豁免 C1**（reviewed + 一般行为/operator trace；见 `AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`）；C2–C6 继续适用，不升 accepted/F。 | 全部；5 行按豁免记录 |
| C2 | **字体/字形许可** | Text in-scope，但 glyph/font provider 的解析器、字体资产、许可、缓存、安全仍需 `ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`（Draft）批准 + 独立 Legal；当前未选型、未引入依赖；未 provider 时 fail-closed。 | ENTITIES、OUTPUT、S4 父 |
| C3 | **G2/G3 conformance** | G1 现在交付；G2（Curvature）/G3（Flow）仅在 S3 solver capability/spike + conformance 通过后启用，未通过保持 gated，不假约束/假连续；`ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md` 仍 Draft；conic 求解映射 `pending`。 | S3、CONSTRAINTS、DIAGNOSTICS、S4 父 |
| C4 | **内核/许可 blocked 项** | 本批不含特征内核，但下游依赖保持 blocked：ACIS（Thicken/Enclose/Face Blend/Body Draft/Rib/External Thread/Delete Face/Replace/Modify/STEP/healing）、libslvs GPL-3.0-only（仅纯 SaaS；on-prem/客户端 stop-ship）、planegcs/FreeCAD LGPL（仅参考、不复制，需 Legal）、TrueForm（未就绪）、绳墨（未研发）；Legal/SBOM 未签。 | S3、其余批次的求解/特征依赖 |
| C5 | **实现级 ADR/schema 未批** | Conic/Slot schema、Text provider、Edit relations、Intersection/Quadrant、Continuity gate、Identity lineage、Migration snapshot、Output schema 均为 Draft；AIRR 批准不等于 ADR 批准，未批 ADR 前不实现。 | 全部 |
| C6 | **启用/发布门** | 默认 off；产品启用需 CCB/release owner + 配对 shared → backend → web + 真栈/oracle；本批不发布、不改 Gate/Stage/能力账本。 | 全部 |

---

## 4. 签字表（Owner 条件批准，2026-12-08）

| 批次 | AIRR 组 | 决定 | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 1 | S1 身份（`AIRR-P1A-IDENTITY-WIRING`） | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S3 求解器（`AIRR-P1A-SOLVER-WORKER`） | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4 父（`AIRR-P1A-SKETCH-DOMAIN`） | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-ENTITIES | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-CONSTRAINTS | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-DIMENSIONS | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-EDIT | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-DIAGNOSTICS | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-EXTERNAL | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-OUTPUT | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |
| Batch 1 | S4-MIGRATION | 条件批准 | C1–C6 | Owner（会话） | 2026-12-08 |

> 已由 Owner 2026-12-08 在交互会话中条件批准（电子记录）；见
> `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。条件 C1–C6 未满足前不进入实现。

---

## 5. 签字前规则与生效语义

1. **已签字（Owner 2026-12-08 条件批准）**；11 份 AIRR 为
   **Approved (conditional) / Pending conditions**；C1–C6 未满足前不进入实现。
2. 签字只表示**实现就绪性批准**，不是实现授权、不是 W0 证据通过、不是能力
   `full`、不是 Gate/Stage/release 变更。
3. 条件批准的条件未满足前：不得开工对应工作包、不得把相关行标 `F`、不得
   宣称 1:1/完成。
4. AIRR 批准不替代 ADR/schema 批准；新增 kind/字段/迁移仍需实现级 ADR 与
   跨仓评审。
5. 任何实现仍需 Owner 明确开工批次与配对发布；默认 off 保持到 CCB 放行。

---

## 6. 发现并需确认的冲突/缺口

1. **决策编号重复（D-R6 vs D-R13）**：评审包/Batch 0 记录 D-R6 为“迁移
   legacy snapshot 保留/GC”，Batch 1 决策记录同一主题为 D-R13，且
   Batch 1 决策 §3 仍把 D-R6 列为后续批次。建议明确 D-R13 取代 D-R6 主题，
   并更新评审包引用。
2. **验收/工作包 ID 冲突（S4E）**：`S4-ENTITIES` 与 `S4-EDIT` 都使用
   `S4E-A#` / `S4E-##`。建议加前缀区分（如 `S4EN-` / `S4ED-`）后再签字。
3. **覆盖计数口径**：coverage 文档把 S4-EXTERNAL 计为 1 行（SK-G10）、
   S4-OUTPUT/S4-MIGRATION 各计 1 行并共享 SK-G11；而 AIRR 正文还声明关联
   SK-E10/K11/K17。无未覆盖行，但“覆盖计数”不等于“声明关联行”，需确认
   多覆盖语义。
4. **证据计数分母**：`not-collected=140` 是 145 行全局口径；W0-A 是
   65/70。报告必须写明分母，避免把 140 误读为 W0-A 单域数字。
5. **Draft ADR 依赖**：11 份 AIRR 引用的五份实现级 ADR 均为 Draft；AIRR
   批准不得被解释为这些 ADR 已批准或已选型（尤其 Text 字体/许可）。
6. **代码 gate 仍为 pending**：shared `SKETCH_B1_IMPLEMENTATION_GATES.conic`
   仍为 `"pending"`；D-R1 只记录方向，不改变该 gate，未实现前不得宣称
   Conic 可用。
7. **批次外过期状态（历史）**：`AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md` 曾写
   “W0-A 69 行 not-collected”（当时）；现为 5 reviewed / 65 not-collected；
   该文档已按 70 行/65 口径回填；不在本批 11 份 AIRR 内。
8. **第二人复核缺失**：5 行 `reviewed` 仅 Owner 确认，无第二人复核；
   `accepted` 仍需第二人复核与 acceptanceStatus 流程。
9. **编辑性缺陷**：`AIRR-P1A-SOLVER-WORKER` §9.1 有两个“6.”编号（不影响
   语义，建议签字前顺手修正；已修正）。
10. **Quadrant 无独立 W0-A 行**：D-R11 决定 Quadrant 为新约束 kind，但矩阵
    `SK-K01..K17` 没有 Quadrant 行，`SK-K16` 是 Auto inference、`SK-K17` 是
    Intersection。需 Owner/ARB 决定新增 `SK-K18`（并重算 144/145 与所有计数）
    或登记 `blocked-evidence`/明确映射；未决前 Quadrant 不得标 `F`，不得以
    K16/K17 代替。已登记 `P1-CO-QUADRANT-EVIDENCE`。
    （2026-12-08：矩阵已新增 `SK-K18` Quadrant；本历史缺口记录保留，计数更新
    见文首。）
11. **Slot 能力口径差**：Web capability 显示 `sketchSlot` 为 full，但只读审计
    发现 `SketchSlotTool` 仍走 legacy `updateSketch` + v1 `slotWidth` 写独立
    几何副本，不是 D-R1/D-R3 要求的 v2 relation-owned。需校正能力账本/注释或
    实现 v2 relation；未校正前不得宣称 Slot full。已登记 `P1-CO-SLOT-LEGACY`。

---

## 7. 不宣称

- 不宣称任何 AIRR 已批准/已实现/已产品启用；全部仍 Draft / Pending。
- 不宣称 Batch 1 已评审完成；本文件只是批准请求与条件汇总。
- 不宣称 Text/Conic/Slot/relation/auto-driven/Intersection/Quadrant 已实现；
  仅记录方向并回填范围。
- 不宣称 W0 已采集/已接受；`accepted=0`，5 行仅 reviewed。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
