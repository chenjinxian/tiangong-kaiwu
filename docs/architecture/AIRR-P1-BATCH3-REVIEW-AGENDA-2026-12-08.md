# P1 AIRR Batch 3 评审议程：F-2 / F-3 / F-4 / F-5 / F-7 / F-8 / F-9 特征族（2026-12-08）

> 状态：**Proposed review agenda；不是 AIRR 批准、不是实现授权、不是证据、不是排期承诺、不改变 Gate。**
> 本议程只用于组织 Owner/ARB 评审；全仓 35 份 P1 AIRR 全部仍为
> **Draft / Pending（2026-12-08，未签字）**，本批 7 份不例外。Batch 0/1
> 决策已记录，但**不是 AIRR 批准**；Batch 2 尚未评审，本批很多结论只能
> “条件批准”。**未批准 AIRR 保持 Draft，不进入实现。**
> 依据：`AIRR-P1-REVIEW-PACKET-2026-12-08.md`、
> `PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、
> `docs/parity/phase1-parity-matrix.json`、
> `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、`ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`、
> `AIRR-P1-BATCH0-DECISIONS-2026-12-08.md`、`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
> 与本批 7 份 AIRR。
> 证据现状（以矩阵 JSON 为准）：145 行中 **reviewed=5 / not-collected=140 /
> accepted=0**；5 个 reviewed 全部是 Batch 1 的 W0-A 草图行
> （`SK-C13`/`SK-C20`/`SK-K10`/`SK-K14`/`SK-K15`），**与本批无关**。
> **W0-B P1A 34 行全部 `not-collected`**；W0-B 全部 53 个 F 行 0 reviewed /
> 0 accepted；本批相关行为 **0 reviewed / 0 accepted**。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 批次目标

1. 逐族判定 **F-2（基础造体）、F-3（Blend/Draft）、F-4（壁/孔/螺纹）、
   F-5（Pattern/Mirror/Boolean/Split/Transform）、F-7（直接编辑）、
   F-8（构造/参考）、F-9（参数化/数据复用）**是否具备实现就绪性
   （不是实现授权）。
2. 裁决 **D-R7：P1B 排期与 gated 诚实**（F-4-04、F-9-01/03/04/05 为 P1B；
   F-9-06 为 P2/out-of-scope；另 12 个 P1B 行归 Batch 4）。
3. 逐族裁决**内核/许可分叉**：哪些保持 blocked/gated，哪些可条件批准做
   P1A 子集，哪些必须先有独立 Legal/内核 ADR。
4. 确认本批对 **S1 身份、S2 history/ports、S5 manifest、S7 UI、S8 证据**的
   依赖；确认 **F-13/14/15 只消费 S2、不重复实现**。
5. 建立**证据门**、退出标准与 Batch 4 进入条件。任何“AIRR 批准”都不等于
   W0 证据通过、不等于能力 `F`、不等于实现开工。

> 本批评审结论只能是：**批准 / 修改后批准 / 拒绝 / 仅确认边界**。
> 本议程不预填任何结论；未批准 AIRR 保持 Draft，不进入实现。

---

## 2. AIRR 清单、状态与覆盖

### 2.1 清单（7 份，全部 Draft / Pending）

| # | AIRR | 覆盖矩阵行 | phase 分布 | 范围 | 关键依赖/阻塞 | 状态 |
|---|---|---|---|---|---|---|
| B3-1 | `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08` | `F-2-01..F-2-06`；关联 `F-13-01`、`F-14-01` | P1A 6/6 | Extrude/Revolve/Sweep/Loft/Thicken/Enclose 全矩阵 | Thicken **blocked-license**；Enclose 内核/许可待 ADR；S1/S2/S4/S5/S7；W0-B 6 行 | Draft/Pending |
| B3-2 | `AIRR-P1A-F3-BLEND-DRAFT-2026-12-08` | `F-3-01..F-3-05`；关联 `F-13-01`、`F-14-01` | P1A 5/5 | Fillet/Face Blend/Chamfer/Draft/Body Draft | Face Blend/Body Draft 内核/许可待 ADR；Fillet 高风险 spike（ADR-MAP-10）；S1/S2/S5/S7 | Draft/Pending |
| B3-3 | `AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08` | `F-4-01..F-4-04`；关联 `F-13-01`、`F-14-01` | P1A 3 + **P1B 1** | Rib/Shell/Hole（P1A）；External Thread（**P1B**，只规划/ADR） | Rib 内核/许可待 ADR；External Thread 内核/许可 + P1B；Hole 钻表/标准孔径/螺纹数据版本/许可；S1/S2/S5/S7 | Draft/Pending |
| B3-4 | `AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08` | `F-5-01..F-5-07`；关联 `F-14-01` | P1A 7/7 | Linear/Circular/Curve Pattern、Mirror、Boolean、Split、Transform | Curve Pattern 内核/许可待 ADR；Split 双侧/Mirror new-body 消费 **S2-02**；Pattern 实例身份；ADR-MAP-10；S1/S2/S5/S7 | Draft/Pending |
| B3-5 | `AIRR-P1A-F7-DIRECT-EDIT-2026-12-08` | `F-7-01..F-7-05` | P1A 5/5 | Delete Part/Delete Face/Move Face/Replace Face/Modify Fillet | Delete Face **blocked-kernel（edge-only）**；Replace/Modify 内核/许可待 ADR；拓扑引用依赖 **S1**；P0-10 HITL | Draft/Pending |
| B3-6 | `AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08` | `F-8-01..F-8-03` | P1A 3/3 | Plane 8 类型/Helix 3 类型/Mate Connector | Helix 曲线内核/ADR；MC owner/attachment 身份依赖 S1/S5；Plane 仅 offset；S1/S2/S5/S7 | Draft/Pending |
| B3-7 | `AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08` | `F-9-01..F-9-06` | **P1A 1 + P1B 4 + P2 1** | Variable（P1A）；Derived/Query/Composite/Tag（P1B）；Add Custom Features（P2/out-of-scope） | Variable 作用域/表达式/CSV 安全；Derived 跨文档/版本依赖 **S6**；Custom 不实现 FeatureScript；S5/S6/S7 | Draft/Pending |

> 所有 AIRR 的 “Owner 签字” 均为 **Pending**；“结论”均为 **Pending**。
> 本议程不修改 AIRR 正文。

### 2.2 覆盖口径与家族

- **Batch 3 覆盖的矩阵行族**：F-2（6）、F-3（5）、F-4（4）、F-5（7）、
  F-7（5）、F-8（3）、F-9（6），合计 **36 行**。其中：
  - **P1A：30 行**（F-2-01..06、F-3-01..05、F-4-01..03、F-5-01..07、
    F-7-01..05、F-8-01..03、F-9-02）；
  - **P1B：5 行**（F-4-04、F-9-01、F-9-03、F-9-04、F-9-05）；
  - **P2/out-of-scope：1 行**（F-9-06）。
- **与 W0-B 队列对齐**：W0-B P1A 共 34 行 = 本批 30 行 + Batch 2 的
  F-1/F-13-01/F-14-01/F-15-01 4 行；W0-B P1B 共 17 行 = 本批 5 行 + Batch 4
  的 F-6（3）+ F-10（2）+ F-11（3）+ F-12（3）+ F-16（1）= 12 行；
  F-9-06/F-17-01 为 P2/X，不进入 W0 采集队列。
- **不做本批范围**：F-6/F-10/F-11/F-12/F-16 归 Batch 4；S6/S7/S8 归 Batch 5；
  装配/mate/BOM/PDM/Configurations 不在本批。F-9-06 只记录 out-of-scope。
- **计数口径**：`AIRR-COVERAGE-2026-12-08.md` 的每 AIRR 计数与各 AIRR
  自报“关联矩阵行”不完全一致（如 F-13/14/15 计 26、本批族为 36 行）；
  本议程以矩阵 JSON 的 phase 分布为准，逐行覆盖见
  `docs/parity/AIRR-COVERAGE-2026-12-08.md` §4。该差异是文档维护项，
  不改变证据状态。

---

## 3. 相互依赖与关键路径

### 3.1 文本依赖链

```text
S1 身份/TopologyRef（Batch 1）
  └─→ S2-01 History schema ─→ S2-02 Ports ─→ S2-03 History edit
        ├─→ S2-04 Suppression/fault ─┐
        └─→ S2-05 Preview/plan ──────┴─→ S2-06 Undo group
S2-01/02 ─→ S5 Feature Manifest / paramsVersion / 21 类型 / 1C 登记
S2-01/02/03/04/06 + S5 ─→ F-13/F-14/F-15 横切语义（Batch 2）
S5 + F-13/14/15 ─→ F-2..F-9 特征族实现验收（本批）
S1 ─→ F-3 边/面引用、F-7 拓扑引用、F-8 MC/Plane 消费
S4（Batch 1）─→ F-2 profile/region、F-4 孔位草图、F-9 Variable/表达式
S7（Batch 5）─→ 本批全部 UI/对话框/预览/树/诊断的 1:1 验收
S8（Batch 5）─→ 本批 W0-B/E0–E6/oracle/证据治理
```

### 3.2 依赖说明

| 依赖 | 内容 | 评审含义 |
|---|---|---|
| **S2-01 → S2-02 → S2-03 → S2-04/S2-05 → S2-06** | 历史 schema → ports → 编辑 → 抑制/预览 → undo | F-2..F-9 的新特征/Case 必须消费这套执行器；不得自建历史树/undo |
| **S5 manifest** | 新 FeatureType（Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Helix/MC 等）必须先登记 manifest/paramsVersion/ports | S5 未批准前，本批不得新增 FeatureType 或参数分支；只能做条件设计 |
| **F-13/14/15 消费 S2** | 创建/结果/端条件、outputs/ports、状态/重建是横切验收，不是第二套实现 | 本批各工具的 F-13/14/15 验收必须引用 Batch 2 结论，不得另立字段/状态机 |
| **S1 身份/TopologyRef** | F-3 边/面链、F-7 Delete/Replace/Modify、F-8 Plane/MC、F-9 引用 | 0 silent retarget；保留/失效 fail-closed；未闭合前不得宣称冷开/重放 |
| **S4 草图输出** | F-2 profile/region、F-4 孔位、F-9 Variable/表达式 | 草图 Region/DOF/身份未稳定前，相关特征只能条件评审 |
| **S5/S6/S7** | manifest、typed tabs/version refs、UI 框架 | S6 未批准前，F-9 Derived 跨文档/版本只能是 P1B 规划；S7 未批准前，UI 1:1 不能标 F |
| **F-13/14/15 ↔ F-2..F-9** | 横切语义与工具几何的分工 | F-13/14/15 负责矩阵一致性/跨工具验收；几何归本批各族；不得双向重复实现 |

### 3.3 批内依赖

| 依赖 | 说明 |
|---|---|
| F-2 → F-5 / F-7 | F-2 产出的 body/多 body 是 Pattern/Mirror/Boolean/Split/Transform 与直接编辑的输入 |
| F-3 Fillet ↔ F-7 Modify Fillet | 圆角参数/面身份必须共享；Modify Fillet 不得另造圆角身份 |
| F-5 Pattern/Mirror ↔ S2-02 | Split 双侧/Mirror new-body 端口是 F-5 的真实下游消费切片；Pattern 实例身份依赖 S1/S2 |
| F-8 MC ↔ F-5 / F-9 | MC 被 Pattern/Derived 带入/复用；MC owner/attachment 身份必须先定 |
| F-4 Hole ↔ S4/S1 | 孔位/草图点/面/轴引用与 S1/S2 一致 |
| F-9 Variable ↔ F-2..F-8 | Variable 驱动参数必须先有 manifest/paramsVersion/S5；Derived 跨文档是 P1B |
| F-9 Query/Tag ↔ F-5/选择 | Query/Tag 的 P1B 选择语义不得反向阻塞 P1A Variable |

---

## 4. Owner/ARB 决策点

### 4.1 D-R7：P1B 排期与 gated 诚实

**背景**：本批 36 行中 **5 行 P1B**（F-4-04 External Thread；F-9-01 Derived、
F-9-03 Query Variable、F-9-04 Composite Part、F-9-05 Tag）和 **1 行 P2**
（F-9-06 Add Custom Features）。Batch 0 决策记录曾把 D-R7 指向 Batch 4
（评审包 §4 将其列为待裁决）；本批评审安排将 D-R7 纳入 Batch 3，以覆盖
本批 P1B 行；**ARB 可明确延到 Batch 4，但未决前 P1B 一律 gated，不占位、
不假成功**。

| 选项 | 内容 | 影响 | 建议 |
|---|---|---|---|
| A | P1B 不阻塞 P1A；未实现 P1B/P2 保持 gated/blocked/excluded，UI 诚实禁用；P1B 正式评审在 Batch 4 | P1A 可先推进；不产生“全部完成”假象；排期清晰 | **建议** |
| B | P1B 与 P1A 并行实现 | 需要额外证据/ADR/内核；F-9 Derived 依赖 S6；风险高 | 不建议本批 |
| C | 把 P1B 当 P1A 现在实现 | 与矩阵 phase 冲突；会绕过 S6/内核/许可门 | 不建议 |
| D | 从 UI 完全隐藏 gated 入口 | 与 Onshape 1:1/可发现性冲突；用户无法理解能力边界 | 不建议 |

**建议裁决**：A，且写入条件：

1. F-4-04、F-9-01/F-9-03/F-9-04/F-9-05 保持 **P1B/gated**；F-9-06 保持
   **P2/out-of-scope**；不实现 FeatureScript 运行时/沙箱，不占位。
2. UI 门禁（S7/UI-10）必须**诚实**：可见但禁用/标注 gated，或按 Onshape
   1:1 的不可用状态；禁止空白按钮/假成功/静默 fallback。
3. P1B 的 W0-B 行（F-4-04、F-9-01/03/04/05）在 Batch 4 正式评审前，至少
   需要 `accepted` 或 `blocked-evidence`；不能用 P1A 证据替代。
4. P1A 的 30 行不受 P1B 阻塞；但每族“P1A 完成”只能在证据门通过后声明。
5. 若 ARB 将 D-R7 延到 Batch 4，记录“延期决定 + P1B 保持 gated”的临时约束。

**Owner/ARB 决定**：__________（批准 A / 修改后批准 / 选择其他 / 延到 Batch 4）

### 4.2 各特征族内核/许可分叉

> 统一前提（B3-K0）：P1-A 几何仍只经 `SolidKernel.h` 的既有 **ACIS
> Modeler+Polyhedra** 能力；TrueForm 接入需独立 M1 决策；不得因本批新增
> 未授权 native 能力、不得把 FreeCAD/OCCT 特有分支当规范、不得假成功。

| ID | 族 | 阻塞/分叉项 | 选项 | 建议 | 影响 |
|---|---|---|---|---|---|
| B3-K0 | 全局 | 内核路径与许可 | 现有 ACIS Modeler+Polyhedra vs TrueForm 提前接入 vs 新增 native | **维持现有授权内核；TrueForm 走 M1 独立决策；本批不新增 native** | 全部 F-2..F-9 |
| B3-K1 | F-2 | Thicken（blocked-license）；Enclose（内核/许可） | 保持 blocked / Legal+内核 ADR 后启用 / 从 P1A 范围移除 | **保持 blocked/gated；F-2-01..04 条件推进；F-2-05/06 不实现、不 `full`** | Extrude/Revolve/Sweep/Loft 可条件评审 |
| B3-K2 | F-3 | Face Blend、Body Draft（内核/许可）；Fillet variable/partial/full round/overflow 高风险 | 保持 gated / 内核 spike+ADR 后启用 / 降级为部分模式 | **Face Blend/Body Draft gated；Fillet/Chamfer/Draft 先完成 ADR-MAP-10 spike；未验证模式 UI 禁用** | F-3 全族条件批准 |
| B3-K3 | F-4 | Rib（内核/许可）；External Thread（内核/许可，P1B）；Hole 钻表/标准孔径/螺纹数据版本/许可 | 保持 gated / Legal+数据 ADR 后启用 / 仅做 Simple 基型 | **Rib/Thread gated；Hole 先基型，标准表/钻表/螺纹表需数据许可/版本 ADR；External Thread 保持 P1B** | Shell/Hole 可条件推进 |
| B3-K4 | F-5 | Curve Pattern（内核/许可）；Split/Boolean 内核能力；Pattern 实例身份 | 保持 gated / 内核 spike+ADR 后启用 / 先做 Linear/Circular/Mirror/Transform | **Curve Pattern gated；Split 双侧/Mirror new-body 依赖 D-R5+S2-02；Boolean keep-tools 需内核 spike；Pattern 实例 ID 需 S1/S2 ADR** | F-5 分阶段条件批准 |
| B3-K5 | F-7 | Delete Face（blocked-kernel，edge-only）；Replace Face/Modify Fillet（内核/许可）；不可逆 HITL | 保持 blocked / 内核+Legal ADR 后启用 / 仅做 Delete Part/Move Face | **Delete Face 保持 blocked，不以 edge-only 冒充 Heal/Cap/Leave open；Replace/Modify gated；Delete Part/Move Face 条件推进；HITL/预览/审计必做** | F-7 分阶段条件批准 |
| B3-K6 | F-8 | Helix 曲线内核/ADR；MC owner/attachment 身份；Plane 仅 offset | 保持 gated / 曲线 ADR 后启用 / 先做 Plane 基础类型 | **Helix gated；MC 需 S1/S5 身份/owner ADR；Plane offset/基础类型可条件推进；装配 mate 不在本 AIRR** | F-8 分阶段条件批准 |
| B3-K7 | F-9 | Variable 作用域/表达式/CSV 安全；Derived 跨文档/S6；Query/Composite/Tag P1B；Custom P2 | Variable P1A / 全部后置 / 提前 P1B | **Variable P1A 条件推进（S5/S6/S7）；Derived/Query/Composite/Tag gated P1B；Custom excluded；不引入 FeatureScript** | F-9 混合 phase |

**建议裁决**：按上表逐项记录；**每族独立裁决，一个族的 blocked 不自动阻塞
其他族**；任何 blocked→enabled 的变更必须独立 Legal/ADR，且不得在本议程内
预批。Owner/ARB 可对每项选择“保持 / 条件启用 / 延后 / 移除”。

**Owner/ARB 决定（按族）**：

- B3-K0：__________
- B3-K1（F-2）：__________
- B3-K2（F-3）：__________
- B3-K3（F-4）：__________
- B3-K4（F-5）：__________
- B3-K5（F-7）：__________
- B3-K6（F-8）：__________
- B3-K7（F-9）：__________

### 4.3 附加 ARB 确认项（不新增 D-R 编号）

| ID | 确认项 | 需回答 | 未定前状态 |
|---|---|---|---|
| B3-C1 | **Batch 2 进入条件** | S2-01/02 契约方向、S5 manifest 方向、D-R5 范围是否已记录？F-14 是否保持 partial？ | 未记录则本批全部只能“仅边界/条件批准” |
| B3-C2 | **F-13/14/15 对齐** | 本批每工具的 creation/result/end、ports、状态是否引用 Batch 2 的横切契约，而非自建字段？ | 未确认前不得批准任何“第二套”实现 |
| B3-C3 | **S1/S4 依赖** | TopologyRef/Region/草图输出是否足以支撑 F-3/F-4/F-5/F-7/F-8？未闭合项的失败/回滚是否显式？ | 相关行保持条件批准 |
| B3-C4 | **S7/S8 证据** | UI 1:1/预览/树/诊断是否由 S7 统一；W0-B/E0–E6/oracle 是否由 S8 统一？ | UI/性能验收不得由各 AIRR 自建证据体系 |
| B3-C5 | **新 FeatureType 清单** | Thicken/Enclose/Face Blend/Body Draft/Rib/External Thread/Helix/MC 等新类型是否统一走 S5 manifest + ADR，不各自新增枚举？ | 未定前不新增类型/参数分支 |

---

## 5. 证据门

### 5.1 总则

- 证据状态：`not-collected → captured → reviewed → accepted`；**只有 `accepted`
  可支撑 `F`**。W0-B 只证明 Onshape 规范已采集/复核；仍需 E0–E5（必要时 E6）。
- 当前：矩阵 **reviewed=5（全部 W0-A Batch 1 草图行）/ not-collected=140 /
  accepted=0**；**W0-B P1A 34 行全部 not-collected**；W0-B 全部 53 个 F 行
  0 reviewed / 0 accepted；本批相关行 **0 reviewed / 0 accepted**。
- 原始 DOM/截图/行为 trace/几何 oracle 留私有仓；公共仓只更新脱敏指针/状态。
- 无法采集登记 `blocked-evidence` + 原因/替代/owner；**不得用 Help/FreeCAD/
  内部惯例补洞**；无等价/结构缺口行（Thicken/Enclose/Face Blend/Body Draft/
  Rib/Thread/Curve Pattern/Delete Face/Replace/Modify/Helix/MC/Variable/
  Derived/Query/Composite/Tag）必须有 live 证据或 blocked 裁决。
- 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 →
  undo/重做 → 树/body/持久化。

### 5.2 本批证据矩阵

| AIRR | W0-B 行 | 必采 OS-* 类型 | 当前状态 |
|---|---|---|---|
| F-2 | `F-2-01..F-2-06`（6 行，全 P1A） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 6/6 not-collected |
| F-3 | `F-3-01..F-3-05`（5 行，全 P1A） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 5/5 not-collected |
| F-4 | `F-4-01..F-4-03`（P1A）；`F-4-04`（P1B） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 4/4 not-collected；P1B 行不支撑 P1A `F` |
| F-5 | `F-5-01..F-5-07`（7 行，全 P1A） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 7/7 not-collected |
| F-7 | `F-7-01..F-7-05`（5 行，全 P1A） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 5/5 not-collected |
| F-8 | `F-8-01..F-8-03`（3 行，全 P1A） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 3/3 not-collected |
| F-9 | `F-9-02`（P1A）；`F-9-01/03/04/05`（P1B）；`F-9-06`（P2） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | P1A 1/1 not-collected；P1B 4 行 not-collected，仅 Batch 4 规划；P2 不采集 |

**建议优先采集**（W0-B checklist §0 "首批优先级"，FreeCAD 无等价/结构缺口）：

- `F-2-05` Thicken、`F-2-06` Enclose；
- `F-3-02` Face Blend、`F-3-05` Body Draft；
- `F-4-01` Rib、`F-4-04` External Thread（P1B，Batch 4）；
- `F-5-03` Curve Pattern；
- `F-7-02` Delete Face、`F-7-04` Replace Face、`F-7-05` Modify Fillet
  （`F-7-03` Move Face 为 partial，不是 blocked，但需 live 补全）；
- `F-8-02` Helix、`F-8-03` Mate Connector；
- `F-9-01/03/04/05`（P1B，Batch 4）；`F-9-02` Variable（P1A）。

> **关键约束**：没有 `accepted` 证据的行不得标 `F`；本批任何 AIRR 批准都不能
> 替代 W0。F-4-04/F-9-01/03/04/05 的 P1B 证据不支撑 P1A；F-9-06 不采集、
> 不实现。W0-B “accepted 不等于 F”，仍需玄镜 E0–E5/真栈/oracle。

---

## 6. 内核 / 许可阻塞（按实际 AIRR）

| 工具/能力 | 行 | 当前状态 | 本批处理 | 所需独立前置 |
|---|---|---|---|---|
| Thicken | F-2-05 | blocked-license | 保持 blocked；不实现、不 `full` | Legal + 内核 ADR |
| Enclose | F-2-06 | 无实现；内核/许可待 ADR | 保持 gated/blocked | 内核能力 + Legal ADR |
| Fillet variable/partial/full round、overflow、smooth | F-3-01 | partial；高风险 spike | 条件推进；未验证模式 UI 禁用 | ADR-MAP-10 spike |
| Face Blend | F-3-02 | gated；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR |
| Body Draft | F-3-05 | 无实现；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR |
| Rib | F-4-01 | gated；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR |
| External Thread | F-4-04 | gated；**P1B** | 保持 P1B/gated | D-R7 + 内核/Legal + 标准数据 |
| Hole 钻表/标准孔径/螺纹数据 | F-4-03 | partial；缺数据 | 基型条件推进；数据表另立 | 数据许可/版本 ADR |
| Curve Pattern | F-5-03 | gated；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR |
| Split 双侧/trim/keep tools、Mirror new-body、Boolean keep tools | F-5-06/F-5-04/F-5-05 | partial；单侧/无 new-body/keep-tools 不可消费 | 依赖 S2-02 + D-R5；内核 spike | S2-02 + 内核 ADR |
| Delete Face（Heal/Cap/Leave open） | F-7-02 | **blocked-kernel（edge-only）** | 保持 blocked；不以 edge-only 冒充 | 内核修复 + Legal ADR |
| Replace Face | F-7-04 | gated；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR |
| Modify Fillet | F-7-05 | gated；内核/许可待 ADR | 保持 gated | 内核 + Legal ADR + F-3 参数/身份 |
| Helix | F-8-02 | 无实现；曲线内核/ADR | 保持 gated | 曲线内核 ADR |
| Mate Connector | F-8-03 | gated；身份/owner 未闭合 | 条件推进需 S1/S5 | S1/S5 身份/owner ADR |
| Variable | F-9-02 | partial（仅 per-PS） | P1A 条件推进 | S5 manifest + S6 数据/作用域 ADR |
| Derived | F-9-01 | gated；跨文档/版本 | P1B/gated | S6 + 跨文档 ACL/version ADR |
| Query/Composite/Tag | F-9-03/04/05 | gated | P1B/gated | Batch 4 + ADR |
| Add Custom Features/FeatureScript | F-9-06 | P2/out-of-scope | **excluded；不实现、不占位** | 重启需独立 ADR/安全/Legal |

**统一红线**：

- 不得把 blocked-license/blocked-kernel 项以“参数占位/假成功/静默 fallback”
  进入产品；不得以 FreeCAD 有/无等价作为规范依据。
- 不得因 P1A 矩阵行是 `P1A` 就自动解除许可/内核阻塞；phase 与许可状态是
  两个维度。
- 不可逆操作（Delete Part/Delete Face 等）必须有预览/HITL/审计（P0-10）。
- 日志不含私有路径/native 证据；公共仓不出现私有源码/密钥/native 细节。

---

## 7. 建议评审顺序

1. **先确认 Batch 2 进入条件与 D-R7**：S2-01/02 契约方向、S5 manifest 方向、
   D-R5 范围、P1B 排期；未记录则本批只能“仅边界/条件批准”。
2. **B3-K0 全局内核/许可政策**：确认维持现有授权内核、TrueForm 走 M1、
   不新增未授权能力；再进入逐族分叉。
3. **F-2 基础造体**：先评审 Extrude/Revolve/Sweep/Loft 的条件推进；Thicken/
   Enclose 单独按 B3-K1 记录 gated/blocked。
4. **F-3 Blend/Draft**：Fillet/Chamfer/Draft 与高风险 spike；Face Blend/
   Body Draft 按 B3-K2 gated。
5. **F-4 壁/孔/螺纹**：Shell/Hole 条件推进；Rib 按 B3-K3 gated；External
   Thread 按 D-R7/P1B 处理。
6. **F-5 Pattern/Mirror/Boolean/Split/Transform**：在 D-R5 与 S2-02 边界明确后
   评审；Curve Pattern 按 B3-K4 gated；Split/Mirror 端口必须是真实下游消费。
7. **F-7 直接编辑**：Delete Part/Move Face 条件推进；Delete Face/Replace/
   Modify 按 B3-K5 保持 blocked/gated；拓扑引用依赖 S1。
8. **F-8 构造/参考**：Plane 条件推进；Helix/MC 按 B3-K6 gated，MC 身份依赖
   S1/S5。
9. **F-9 参数化/数据复用**：Variable P1A 条件推进；Derived/Query/Composite/
   Tag 按 D-R7 P1B gated；Custom 明确 excluded。
10. **Batch 3 结论与签字**：逐族记录决定/条件/ADR/证据计划；未批准保持
    Draft，不进入实现。

> 建议把“许可/内核分叉”放在每族评审的**第一项**，避免先讨论 UI/参数细节后
> 才发现能力不可用。

---

## 8. 退出标准

Batch 3 结束需产出（缺一不可）：

1. **D-R7 结论**：批准 A / 其他选项 / 明确延到 Batch 4；无论哪种，P1B/P2
   保持 gated/excluded 的临时约束必须记录。覆盖 F-4-04、F-9-01/03/04/05、
   F-9-06。
2. **逐族内核/许可分叉记录**：B3-K0..B3-K7 的选择/条件/责任人（Legal/ARB/
   Owner）；blocked 项保持 blocked；未决项不得进入实现。
3. **7 份 AIRR 的决定**：批准 / 修改后批准 / 拒绝 / 仅确认边界；未批准项
   保持 Draft，不进入实现；所有批准仍需 Owner 另行明确开工波次。
4. **范围冻结**：本批 30 个 P1A 行、5 个 P1B 行、1 个 P2 行的 phase 归属
   无歧义；F-6/F-10/F-11/F-12/F-16 归 Batch 4；F-9-06 不实现。
5. **证据计划**：本批 30 个 P1A W0-B 行的采集人、复核人、私有通道、批次
   节奏；`accepted=0` 前不得标 `F`；P1B 行在 Batch 4 前至少 `accepted` 或
   `blocked-evidence`。
6. **依赖确认**：S1/S2/S4/S5/S6/S7/S8 的边界；F-13/14/15 只消费 S2/S5；无第二套
   历史/状态/端口/undo；无隐藏 cache 读；无假成功。
7. **ADR 清单（按族）**：Thicken/Enclose；Face Blend/Body Draft；Rib/
   External Thread/标准表；Curve Pattern/Split/Boolean/Pattern 实例身份；
   Delete Face/Replace/Modify；Helix/MC owner；Variable 作用域/表达式/CSV；
   Derived 跨文档；Query/Composite/Tag（P1B）。每项有 owner/时点（不写死日期）。
8. **Batch 4 进入条件**：D-R7/P1B 策略、P1B 证据计划、F-6/F-10/F-11/F-12/
   F-16 的内核/许可/显示 ADR、Batch 2/3 结论已记录。
9. **无 Gate 变化**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、无 release；本议程不产生任何 Gate/Stage/release 证据。

---

## 9. 签字表（空白）

| 批次 | AIRR/组 | 决定（批准/条件批准/拒绝/仅边界） | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 3 | D-R7 P1B 排期与 gated 诚实 |  |  |  |  |
| Batch 3 | B3-K0 全局内核/许可路径 |  |  |  |  |
| Batch 3 | B3-K1 F-2 Thicken/Enclose |  |  |  |  |
| Batch 3 | B3-K2 F-3 Face Blend/Body Draft/Fillet 高风险 |  |  |  |  |
| Batch 3 | B3-K3 F-4 Rib/Thread/Hole 标准表 |  |  |  |  |
| Batch 3 | B3-K4 F-5 Curve Pattern/Split/Boolean/实例身份 |  |  |  |  |
| Batch 3 | B3-K5 F-7 Delete Face/Replace/Modify |  |  |  |  |
| Batch 3 | B3-K6 F-8 Helix/MC |  |  |  |  |
| Batch 3 | B3-K7 F-9 Variable/S6/P1B |  |  |  |  |
| Batch 3 | F-2 `BASIC-SOLIDS` |  |  |  |  |
| Batch 3 | F-3 `BLEND-DRAFT` |  |  |  |  |
| Batch 3 | F-4 `WALL-HOLE-THREAD` |  |  |  |  |
| Batch 3 | F-5 `PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM` |  |  |  |  |
| Batch 3 | F-7 `DIRECT-EDIT` |  |  |  |  |
| Batch 3 | F-8 `CONSTRUCTION-REFERENCE` |  |  |  |  |
| Batch 3 | F-9 `PARAMETRIC-REUSE` |  |  |  |  |
| Batch 3 | 附加确认项 B3-C1..C5 |  |  |  |  |
| Batch 3 | 批次结论（含 Batch 4 进入条件） |  |  |  |  |

> 当前所有行空白；本议程不预填任何批准。

---

## 10. 口径说明（与评审包/其他记录）

1. **W0 状态（已校正）**：评审包 §3 与本议程起草时曾写“144 行全部
   `not-collected`”（当时 144；SK-K18 后 145）；矩阵 JSON 现为 **reviewed=5 /
   not-collected=140 / accepted=0**，5 个 reviewed 是 W0-A 草图行（`SK-C13`/
   `SK-C20`/`SK-K10`/`SK-K14`/`SK-K15`），与本批无关；评审包与
   `AIRR-COVERAGE` 已更新。W0-A 70 行中 5 reviewed / 65 not-collected；
   **in-scope 未采集 138** = 145 − 5 reviewed − 2 out-of-scope；执行队列
   “143”是“未 accepted”（含 5 reviewed），不是未采集。
   `ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST` 的 53 个 F 行仍全部
   `not-collected`，与矩阵一致。本议程按矩阵 JSON 实际状态编写。
2. **D-R7 的位置**：Batch 0 决策记录把 D-R7 指向 Batch 4（评审包 §4 列为
   待裁决）；本批评审安排把 D-R7 纳入 Batch 3，因为 F-4-04/F-9 P1B 行就在
   本批 AIRR 内。若 ARB 认为 P1B 正式评审仍归 Batch 4，应在 Batch 3 记录
   “D-R7 延到 Batch 4 + P1B 保持 gated”，不能把“未决”解释为默认实现。
3. **F-4 与 F-9 的混合 phase**：F-4/F-9 AIRR 标题未写 phase，文件名与评审包
   按 P1A 命名；实际覆盖 F-4：P1A 3 行 + P1B 1 行；F-9：P1A 1 行 + P1B 4 行
   + P2 1 行。以矩阵 JSON phase 为准（F-4-04 P1B；F-9-01/03/04/05 P1B；
   F-9-06 P2/out-of-scope），本议程不按标题误判。
4. **覆盖计数**：`AIRR-COVERAGE` 的每 AIRR 计数与 AIRR 自报行不完全一致
   （例如 F-13/14/15 计 26；本批族合计 36 行）。本议程以矩阵 JSON 的
   phase 分布与 W0-B 队列为准；建议后续校正文档口径，不影响证据/Gate。
5. **F-7 Move Face 不是 blocked-kernel**：矩阵 `F-7-03` 为 `P（仅 offset）`，
   属于 partial；被列为 blocked-kernel 的是 `F-7-02` Delete Face
   （edge-only）。本议程按实际状态区分，不把 Move Face 误列为 blocked。

---

## 11. 不宣称

- 不宣称 Batch 3 已评审/已批准/已实现/已产品启用。
- 不宣称 F-2/F-3/F-4/F-5/F-7/F-8/F-9 完成；全部 AIRR 仍 Draft/Pending；
  Thicken/Enclose/Face Blend/Body Draft/Rib/External Thread/Curve Pattern/
  Delete Face/Replace/Modify/Helix 等仍 blocked/gated。
- 不宣称 W0 证据已采集/已接受；当前 accepted=0，W0-B P1A 34 行全部
  not-collected。
- 不宣称 D-R7 或任何内核/许可分叉已有结论；本议程只提供选项与建议。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
