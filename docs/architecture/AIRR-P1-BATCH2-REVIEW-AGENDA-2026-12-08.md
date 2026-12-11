# P1 AIRR Batch 2 评审议程：S2 历史执行器 / S5 特征平台 / F-13–F-15 横切（2026-12-08）

> 状态：**Proposed review agenda；不是 AIRR 批准、不是实现授权、不是证据、不是排期承诺、不改变 Gate。**
> 本议程只用于组织 Owner/ARB 评审；全仓 35 份 P1 AIRR 全部仍为
> **Draft / Pending（2026-12-08，未签字）**，本批 8 份不例外。Batch 0/1
> 决策已记录，但**不是 AIRR 批准**，也不改变本批状态；**未批准 AIRR 保持
> Draft，不进入实现**。
> 依据：`AIRR-P1-REVIEW-PACKET-2026-12-08.md`、
> `PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、
> `docs/parity/phase1-parity-matrix.json`、
> `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、`ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`、
> `AIRR-P1-BATCH0-DECISIONS-2026-12-08.md`、`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
> 与本批 8 份 AIRR。
> 证据现状（以矩阵 JSON 为准）：145 行中 **reviewed=5 / not-collected=140 /
> accepted=0**；5 个 reviewed 全部是 Batch 1 的 W0-A 草图行
> （`SK-C13`/`SK-C20`/`SK-K10`/`SK-K14`/`SK-K15`），**与本批无关**。
> **W0-B P1A 34 行全部 `not-collected`**；W0-C 树/UI 22 行也全部
> `not-collected`。本批相关 W0 行为 **0 reviewed / 0 accepted**。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 批次目标

1. 判定 S2-01..S2-06 的**历史 schema、ports/多输出、历史编辑、抑制/fault、
   preview/commit plan、操作组/undo**是否具备**实现就绪性**（不是实现授权）。
2. 判定 S5 **特征平台**（Feature Manifest、paramsVersion/envelope、
   FeatureDefinition/OpDefinition、21 FeatureType、1C 登记、legacy 兼容）是否
   具备平台级实现就绪性。
3. 判定 **F-13/F-14/F-15 横切语义**（创建/结果/端条件、outputs/ports/多 body、
   状态/重建）是否与 S2/S5 对齐，且**不重复实现** S2/S5 的第二套权威。
4. 裁决 **D-R5（Ports/multi-output 范围）**、**D-R6（legacy snapshot/迁移）**，
   并记录条件；确认附加 ARB 确认项（schema/RPC/manifest/undo 语义）。
5. 建立**证据门**与 Batch 3 进入条件。任何“AIRR 批准”都不等于 W0 证据通过、
   不等于能力 `F`、不等于实现开工。

> 本批评审结论只能是：**批准 / 修改后批准 / 拒绝 / 仅确认边界**。
> 本议程不预填任何结论。

---

## 2. AIRR 清单、状态与覆盖

### 2.1 清单（8 份，全部 Draft / Pending）

| # | AIRR | 层 | 范围 | 关联矩阵行/家族 | 内部依赖 | 外部依赖/关键阻塞 | 状态 |
|---|---|---|---|---|---|---|---|
| B2-1 | `AIRR-P1A-HISTORY-SCHEMA-2026-12-08` | S2-01 | 有序历史树 schema、typed rows、legacy `main` 合成、ports 读投影 | `FT-01..05`、`FT-07`、`FT-12`、`F-14-01`、`F-5-01/02`（AIRR §关联行） | 无（S2 起点）；消费 S1 身份 | schema/RPC/持久化 ADR；旧 `orderKey` 唯一全序映射；旧 fixture | Draft/Pending |
| B2-2 | `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08` | S2-02 | feature-owned ports、legacy `main`、**Split 双侧**、**Mirror new-body** 两个垂直切片 | `F-14-01`、`F-5-01/02/03/04/06`、`FT-12`、`SK-*` 输出消费 | S2-01 | D-R5；ports/body identity/schema ADR；RPC bump；F-14 全量后置 | Draft/Pending |
| B2-3 | `AIRR-P1A-HISTORY-EDIT-2026-12-08` | S2-03 | 任意 insert/delete/reorder、rollback cursor、Final、paused、edit-to-creation、依赖守卫 | `FT-02..05`、`FT-07`、`F-1`、`F-15-01` | S2-01、S2-02 | 历史编辑 schema/RPC；delete 消费者策略；cursor 持久化；S2-06 undo 协同 | Draft/Pending |
| B2-4 | `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` | S2-04 | user/cascade suppression、fault/pending、5 态优先级、last-healthy 不可消费 | `FT-06`、`FT-08`、`F-1`、`F-15-01`、`SK-G04/G10` | S2-01 | 状态/诊断 schema/RPC；旧 `Suppressed` boolean 兼容；release blocker | Draft/Pending |
| B2-5 | `AIRR-P1A-PREVIEW-PLAN-2026-12-08` | S2-05 | preview=commit 同一 validate→plan、`planDigest`、preview 零写、失败 receipt | `F-1`、`F-15-01`、`UI-02`、`UI-06`、`F-2/F-3/F-5` 相关预览 | S2-01、S2-02 | plan digest canonicalization；receipt 持久/审计；冷缓存 fail-closed | Draft/Pending |
| B2-6 | `AIRR-P1A-UNDO-GROUP-2026-12-08` | S2-06 | 一操作一 undo、opId/baseRevision/idempotency、CommandJournal、push/autosave 边界 | `FT-11`、`FT-05`、`F-1`、`F-15-01`、`UI-05`、`SK-G08` | S2-01..S2-05 | undo 权威映射；X-15 收敛；push forward-revert/re-anchor；journal schema | Draft/Pending |
| B2-7 | `AIRR-P1A-FEATURE-PLATFORM-2026-12-08` | S5 | Feature Manifest、paramsVersion/envelope、FeatureDefinition/OpDefinition、21 类型、1C 登记、迁移 | `F-1`、`F-2..F-17` 平台行、`F-13-01`、`F-14-01`、`F-15-01` | S1/S2（接口） | manifest enforce/handshake 时点；paramsVersion 全 21 迁移；1C 登记粒度；RPC/CCB | Draft/Pending |
| B2-8 | `AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08` | 横切 F-13/14/15 | 创建/结果/端条件矩阵、outputs/ports/多 body/consumed、状态/重建/rollback/suppression | `F-13-01`、`F-14-01`、`F-15-01`；21 FeatureType 横向对齐 | 消费 S2-01/02/03/04/06 与 S5 | W0-B 三行 accepted；不得建第二套历史/状态/输出权威 | Draft/Pending |

> 所有 AIRR 的 “Owner 签字” 均为 **Pending**；“结论”均为 **Pending**。
> 本议程不修改 AIRR 正文。

### 2.2 覆盖口径与家族

- **矩阵覆盖**：`docs/parity/AIRR-COVERAGE-2026-12-08.md` 报告 145/145 行有
  Draft AIRR（覆盖 ≠ 批准）。本批覆盖的核心家族是：
  - **历史/树**：`FT-01..FT-12`（W0-C）；
  - **特征框架/状态**：`F-1`、`F-13-01`、`F-14-01`、`F-15-01`（W0-B P1A）；
  - **特征工具端口消费**：`F-5-01/02/03/04/06` 等（W0-B P1A，Batch 3 实现）；
  - **UI 预览/树**：`UI-02`、`UI-05`、`UI-06`（W0-C；S7 在 Batch 5）；
  - **草图诊断/undo 接口**：`SK-G04`、`SK-G08`、`SK-G10`（W0-A；S4 在 Batch 1）。
- **计数口径差异（维护项，不阻塞评审）**：`AIRR-COVERAGE` 的机器计数与本批
  AIRR 自报“关联矩阵行”不完全一致（例如 `HISTORY-SCHEMA` 自报 10 行，覆盖文档
  计数为 2；`HISTORY-EDIT`/`SUPPRESSION-FAULT` 自报 7/5 行，覆盖文档按
  `FT-01..12` 宽口径计数）。本议程以 **AIRR 自报行 + 覆盖矩阵逐行表** 交叉核对，
  建议评审包维护者在本批结论后校正计数口径；**该差异不改变任何证据状态**。
- **F-1 覆盖**：Batch 0 已记录 **F-1 由 S7 + F-13/14/15 覆盖**（D-R10），
  本批不再单列 Feature Entry AIRR；如 ARB 认为需要单列，应记录为新增工作项，
  不是本议程默认动作。

---

## 3. 相互依赖与关键路径

### 3.1 文本依赖链

```text
S1 身份（Batch 1）
  └─→ S2-01 History schema/legacy main
        └─→ S2-02 Ports（Split 双侧 / Mirror new-body 切片）
              └─→ S2-03 History edit（insert/delete/reorder/rollback/Final/paused）
                    ├─→ S2-04 Suppression/fault/pending ─┐
                    ├─→ S2-05 Preview/commit plan/digest ─┤
                    └─────────────────────────────────────┴─→ S2-06 Undo group / opId / push 边界
S2-01/S2-02 ─→ S5 Feature Manifest / paramsVersion / 21 类型 / 1C 登记
S2-01/02/03/04/06 + S5 ─→ F-13/F-14/F-15 横切验收（消费，不重复实现）
S5 ─→ Batch 3 特征族（F-2..F-9）的新 FeatureType/端口对接
```

### 3.2 依赖说明

| 依赖边 | 含义 | 评审含义 |
|---|---|---|
| **S2-01 → S2-02** | ports/多输出必须有稳定的 `rowId`/`historyPosition`/`featureInstanceId`/outputs 投影 | S2-02 不得在 S2-01 schema 未定时先行锁定持久字段 |
| **S2-02 → S2-03** | 历史编辑的依赖守卫/端口消费者基于 ports/输入绑定 | delete/reorder 的“有消费者”判定依赖 S2-02 契约 |
| **S2-03 → S2-04/S2-05** | 抑制/恢复与 preview/commit 都在同一 history-ordered 执行上下文 | 不得各自另造执行/计划权威 |
| **S2-04/S2-05 → S2-06** | 一次抑制/恢复/提交/取消必须落为一个 undo 单元 | S2-06 最后评审；其“组语义”覆盖 02/03/04/05 的原子性 |
| **S2-01/02 → S5** | manifest/paramsVersion/FeatureDefinition/ports 需要与 history schema 对齐 | S5 的 ports/structural keys 必须引用 S2，不另立第二套 |
| **S5 → Batch 3** | 新 FeatureType（Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Helix/MC 等）必须先在 manifest/1C 登记为 gated/ADR | S5 未批准前，Batch 3 不得以“先做出来再说”新增类型 |
| **S2-01/02/03/04/06 → F-13/14/15** | F-13/14/15 是横切验收，不实现第二套执行器/状态机/端口 | F-13/14/15 批准不等于 S2 批准；二者须一致 |
| **S1/S3/S4（Batch 1）→ 本批** | 身份、草图输出、solver 接口是本批输入 | Batch 1 未决项（如 D-R1..D-R4/D-R11..D-R13）不阻塞 S2 设计评审，但阻塞相关实现 |

> **硬规则**：本批任何 AIRR 的“批准”都不构成 S2 实现开工；开工仍需 Owner
> 明确波次、W0 证据、schema/RPC ADR 与配对发布。

---

## 4. Owner/ARB 决策点

### 4.1 D-R5：Ports / multi-output 范围

**背景**：S2-02 只请求 **Split 双侧** 与 **Mirror new-body** 两个垂直切片；
Pattern 实例、Boolean keep-tools、Composite 多输出的完整端口化被后置到
S2-07/S2-08。F-14-01 的完整验收（outputs/ports/多输出/多 body/merge scope/
consumed）**不会**因 S2-02 完成而自动达成。

| 选项 | 内容 | 影响 | 建议 |
|---|---|---|---|
| A | S2-02 仅 schema + Split 双侧 + Mirror new-body；Pattern/Boolean/Composite 端口化后置；F-14 保持 partial | 范围可控；F-5 的 Split/Mirror 可先做；F-14 全量不能标 `F` | **建议** |
| B | 21 FeatureType 全量 ports + Pattern/Boolean/Composite 全量进 P1-A | 范围膨胀；schema/RPC/UI/undo 风险高；与 S2-02 边界冲突 | 不建议本批 |
| C | 先只做 legacy `main`/schema，所有多输出后置 | 风险最低但 F-5 Split 双侧/Mirror new-body 无法验收；与矩阵 P1A 行不符 | 可作为降级选项 |
| D | 不做多输出，继续单输出 | 与 F-14-01/P1-A 目标冲突；不得声称 1:1 | 不建议 |

**建议裁决**：A，且写入条件：

1. `F-14-01` 在 S2-02/S2-07/S2-08 全量完成且 W0-B `accepted` 前**不得标 `F`**；
   S2-02 只证明“两个垂直切片”。
2. Split 双侧/Mirror new-body 必须有**真实下游消费**（编辑/重排/undo/冷开），
   不接受 UI 占位或只读展示。
3. Pattern/Boolean/Composite 端口化保留在 S2-07/S2-08 工作包，并在 F-5 AIRR
   与能力账本中显式保持 partial/gated。
4. S2-06 的 undo 组必须覆盖多输出原子性（一次 Split/Mirror = 一次 undo）。

**Owner/ARB 决定**：__________（批准 A / 修改后批准 / 选择其他 / 拒绝）

### 4.2 D-R6：Legacy snapshot / 迁移

**背景**：S2-01 需要处理旧单输出 → legacy `main`、旧 `orderKey` → `historyPosition`
的映射；S2-03 需要 rollback cursor；旧文档必须可读/可回滚且不批量改写。
Batch 1 已就 **草图** `legacySolvedSnapshot` 记录 **D-R13：保留 + Owner 上限 +
压缩/GC**（`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`）。评审包 §4 将 D-R6 列为
“迁移 legacy snapshot 保留/GC”，但影响栏写的是 `S4-MIGRATION/存储`，与 D-R13
存在**范围重叠**。

| 选项 | 内容 | 影响 | 建议 |
|---|---|---|---|
| A | 将 D-R13 的“保留 + 上限 + 压缩/GC + hash/migrationId 证明”**延伸到 S2 历史 schema**：legacy `main`/旧 `orderKey`/迁移 manifest/旧 fixture | 统一迁移与回滚策略；存储可控；可审计 | **建议** |
| B | S2 历史迁移采用 recreate-only（类似 X-30），不保留 legacy snapshot | 存储最省；回滚/审计弱；旧文档兼容风险 | 备选，需明确回滚证据 |
| C | 无限保留 legacy snapshot | 存储不可控；与 D-R13 冲突 | 不建议 |

**建议裁决**：A，并请 ARB 明确：

1. **D-R6 的范围** = S2-01/S2-03 的 history legacy snapshot、legacy `main`、
   旧 `orderKey` 映射与迁移 manifest；若 ARB 认定 D-R6 等同于 D-R13 的草图
   snapshot，则记录“D-R6 由 D-R13 覆盖/关闭”，避免两个决定互相矛盾。
2. 上限/压缩/GC 的 Owner 责任人与数值（不写死在本议程）。
3. 迁移前 backup/manifest；未知版本 fail-closed；无 schema downgrade；
   不批量改写旧文档；旧 `orderKey` 只在唯一全序时映射，否则显式
   `legacy-unresolved` + 重排/重选。
4. GC 后保留 hash/migrationId/sourceParamsHash 证明，供回滚/审计。

**Owner/ARB 决定**：__________（批准 A / 修改后批准 / 选择其他 / 拒绝）

### 4.3 附加 ARB 确认项（不新增 D-R 编号）

| ID | 确认项 | 需回答 | 未定前状态 |
|---|---|---|---|
| B2-C1 | **schema/RPC 持久形态** | `historyPosition/treeIndex/rowKind/ports` 是 BIS 关系/属性，还是 `params` 派生投影？shared `interfaceVersion` 1.89.0 → 1.90.0 的 CCB/冻结/配对发布时点 | S2-01/02 保持条件批准/Draft；不写实现 |
| B2-C2 | **S5 manifest 执行边界** | manifest enforce/handshake 与 G1/S-G2-01/ARB 的关系；paramsVersion 全 21 类型迁移/旧 fixture/回滚；1C 登记粒度（gated/blocked/excluded/ADR） | S5 平台实现保持 Draft；1C 只登记不实现 |
| B2-C3 | **preview plan/receipt** | `planDigest` canonicalization/hash 版本；receipt 是否持久/审计；preview 零写/冷缓存 fail-closed 的精确边界 | S2-05 条件批准；不得以 preview 冒充 commit |
| B2-C4 | **undo 权威** | 用户可见权威 = operation group/CommandJournal，还是 native `BriefcaseTxns`？X-15（push 清 undo）如何收敛？push 边界用 forward-revert 还是 re-anchor？ | S2-06 条件批准；不得出现第二 undo 事实源 |
| B2-C5 | **横切边界** | F-13/14/15 只消费 S2/S5，不建第二套；F-1 由 S7+F13/14/15 覆盖是否维持（D-R10 已记录）；21 FeatureType 语义归 F-2..F-9 还是 F-13/14/15 | F-13/14/15 条件批准；边界写入结论 |

> 以上为**评审确认项**，不是新的 Owner 决策编号；ARB 可在签字记录中决定是否
> 编号。任何一项未定时，相关 AIRR 只能“条件批准”，不得进入实现。

---

## 5. 证据门

### 5.1 总则

- 证据状态：`not-collected → captured → reviewed → accepted`；**只有 `accepted`
  可支撑 `F`**。W0-B 只证明“Onshape 规范已采集/复核”，不等于玄镜实现完成；
  仍需 E0–E5（必要时 E6）。
- 当前：矩阵 **reviewed=5（全部 W0-A Batch 1 草图行）/ not-collected=140 /
  accepted=0**；**W0-B P1A 34 行全部 not-collected**；W0-C 22 行全部
  not-collected；本批相关行 **0 reviewed / 0 accepted**。
- 原始 DOM/截图/行为 trace/质量属性留私有仓；公共仓只更新脱敏指针/状态。
- 无法采集登记 `blocked-evidence` + 原因/替代/owner；**不得用 Help/FreeCAD/
  内部惯例补洞**。
- 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 →
  undo/重做 → 树/持久化。

### 5.2 本批证据矩阵

| AIRR | 需覆盖的 W0 行（示例/核心） | 队列 | 必采 OS-* 类型 | 当前状态 |
|---|---|---|---|---|
| S2-01 HISTORY-SCHEMA | `F-14-01`、`F-1`、`F-5-01/02`；`FT-01..05`、`FT-07`、`FT-12` | W0-B + W0-C | W0-B：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO；W0-C：OS-UI / OS-BEH / OS-ERR / OS-GEO | 全部 not-collected |
| S2-02 PORTS-MULTIOUTPUT | `F-14-01`、`F-5-01/02/03/04/06`、`FT-12` | W0-B + W0-C | 同上；W0-B 含 OS-DEF/OS-GEO | 全部 not-collected |
| S2-03 HISTORY-EDIT | `F-1`、`F-15-01`；`FT-02..05`、`FT-07`、`UI-05` | W0-B + W0-C | W0-B 5 类；W0-C UI：OS-UI / OS-DEF / OS-BEH / OS-ERR | 全部 not-collected |
| S2-04 SUPPRESSION-FAULT | `F-1`、`F-15-01`；`FT-06`、`FT-08`；`SK-G04`、`SK-G10` | W0-B + W0-C + W0-A | W0-B 5 类；FT：OS-UI / OS-BEH / OS-ERR / OS-GEO；SK：OS-UI / OS-BEH / OS-ERR | 全部 not-collected（W0-A 的 5 个 reviewed 不含 G04/G10） |
| S2-05 PREVIEW-PLAN | `F-1`、`F-15-01`；`UI-02`、`UI-06`；`F-2/F-3/F-5` 相关预览 | W0-B + W0-C | W0-B 5 类；UI：OS-UI / OS-DEF / OS-BEH / OS-ERR | 全部 not-collected |
| S2-06 UNDO-GROUP | `F-1`、`F-15-01`；`FT-05`、`FT-11`、`UI-05`；`SK-G08` | W0-B + W0-C + W0-A | W0-B 5 类；FT/UI/SK 按队列类型 | 全部 not-collected |
| S5 FEATURE-PLATFORM | `F-1`、`F-13-01`、`F-14-01`、`F-15-01`；F-2..F-17 平台/类型行（P1A 为门；P1B/P2 仅登记） | W0-B | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 全部 not-collected |
| F-13/14/15 | `F-13-01`、`F-14-01`、`F-15-01` | W0-B | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 全部 not-collected |

> **关键约束**：没有 `accepted` 证据的行不得标 `F`；本批任何 AIRR 批准都不能
> 替代 W0。`F-14-01` 在 D-R5 选 A 时保持 partial；`F-15-01` 在 S2-03/04/06
> 未全部落地前保持 partial；`F-1` 由 S7+F13/14/15 覆盖，仍需 W0-B/W0-C 证据。

---

## 6. 内核 / 许可阻塞

Batch 2 是**平台/契约层**，不实现几何，但 S5 manifest/1C 登记与 F-13/14/15
必须对下列能力保持 **gated/blocked/excluded，不得静默缺失或假成功**：

| 能力 | 相关 AIRR | 当前状态 | Batch 2 处理 | 实现归属 |
|---|---|---|---|---|
| Thicken | S5 / F-2（Batch 3） | blocked-license | manifest 登记 gated；不实现、不 `full` | F-2 后续 ADR/Legal |
| Enclose | S5 / F-2（Batch 3） | 无实现；内核/许可待 ADR | 登记 gated/blocked；不新增 FeatureType 除非 ADR | F-2 + ADR |
| Face Blend | S5 / F-3（Batch 3） | gated；内核/许可待 ADR | 登记 gated；F-13 不得把它当通用语义 | F-3 + ADR |
| Body Draft | S5 / F-3（Batch 3） | 无实现；内核/许可待 ADR | 登记 gated；不假成功 | F-3 + ADR |
| Rib | S5 / F-4（Batch 3） | gated；内核/许可待 ADR | 登记 gated；不因 P1A 矩阵行自动实现 | F-4 + ADR |
| External Thread | S5 / F-4（Batch 3） | gated；**P1B** | 登记 P1B/gated；本批不实现 | F-4（P1B，Batch 4 评审） |
| Curve Pattern | S5 / F-5（Batch 3） | gated；内核/许可待 ADR | 登记 gated；ports 不等于曲线内核能力 | F-5 + ADR |
| Delete Face | S5 / F-7（Batch 3） | blocked-kernel（edge-only） | 登记 blocked；不得以 edge-only 冒充 Heal/Cap/Leave open | F-7 + ADR |
| Replace Face | S5 / F-7（Batch 3） | gated；内核/许可待 ADR | 登记 gated；不实现 | F-7 + ADR |
| Modify Fillet | S5 / F-7（Batch 3） | gated；内核/许可待 ADR | 登记 gated；与 F-3 Fillet 身份/参数关系另定 | F-7 + ADR |
| 曲面/曲线/钣金/MBD/配置（1C） | S5 / F-10/F-11/F-12/F-16（Batch 4） | P1B/缺 | 只登记 gated/excluded/ADR；不实现 | Batch 4 / 后续 |
| FeatureScript/Custom Features | S5 / F-9-06 / F-17 | P2/out-of-scope | 明确 excluded；未知自定义特征/表 fail-closed | 不实现 |

- **内核边界**：P1-A 几何仍只经 `SolidKernel.h` 的既有 ACIS Modeler+Polyhedra
  能力；TrueForm 接入需独立 M1 决策；**不得**因 S2/S5 的 ports/manifest 引入
  未授权内核能力或 native API。
- **许可边界**：Thicken/Enclose/Face Blend/Body Draft/Rib/External Thread/
  Curve Pattern/Delete Face/Replace/Modify/曲面/钣金/STEP/字体/标准表等保持
  blocked-license/blocked-kernel，除非独立 Legal/ADR。S5 的 1C 登记只记录状态，
  不是许可批准。

---

## 7. 建议评审顺序

1. **D-R5 / D-R6 先行**：先把 ports/multi-output 范围与 legacy snapshot/迁移
   策略定下，避免 S2-01/02/03 评审时反复改边界。
2. **S2-01 History schema**：确认 typed rows/legacy `main`/持久化/RPC/迁移
   方向；这是 S2 的 schema 地基。
3. **S2-02 Ports**：在 D-R5 决定后确认 Split 双侧/Mirror new-body 切片、
   单生产者、下游消费与 F-14 partial 口径。
4. **S2-03 History edit**：确认 insert/delete/reorder/rollback/Final/paused、
   依赖守卫与零写语义。
5. **S2-04 + S2-05（可并行）**：抑制/fault/pending 与 preview=commit plan/
   digest/receipt；两者都依赖 S2-03 的执行上下文。
6. **S2-06 Undo group**：最后确认一操作一 undo、opId/幂等、CommandJournal/
   push 边界。
7. **S5 Feature platform**：可与 S2-03/04/05 并行评审，但 manifest enforce/
   paramsVersion/1C 登记的结论必须在 Batch 3 前记录。
8. **F-13/14/15**：在 S2/S5 边界明确后做横切验收；确认“消费不重复实现”。
9. **Batch 2 结论与签字**：逐份记录决定/条件/新 ADR/证据计划；未批准保持
   Draft，不进入实现。

---

## 8. 退出标准

Batch 2 结束需产出（缺一不可）：

1. **每份 AIRR 的决定**：批准 / 修改后批准 / 拒绝 / 仅确认边界；未批准项
   保持 Draft，不进入实现；所有批准仍需 Owner 另行明确开工波次。
2. **D-R5/D-R6 裁决**：记录选择、条件、责任人、上限/GC 责任（D-R6）与
   F-14 partial 口径；若 D-R6 与 D-R13 合并/关闭，记录引用关系。
3. **附加确认项 B2-C1..B2-C5 的结论**：schema/RPC、manifest、preview、undo
   权威、横切边界；未决项列为条件。
4. **ADR/CCB 清单**：schema ADR、ports/body identity ADR、manifest/
   paramsVersion 迁移 ADR、undo/journal ADR、RPC bump 1.89.0→1.90.0 的 CCB
   与配对发布路径；每项有 owner/时点（不写死日期）。
5. **证据计划**：本批相关 W0-B/W0-C/W0-A 行的采集人、复核人、私有通道、
   批次节奏；明确 `accepted=0` 前不得标 `F`。
6. **Batch 3 进入条件**：S2-01/02 契约方向、S5 manifest 方向、D-R5 范围、
   F-14 partial 口径已记录；Batch 3 特征族只能在这些条件下评审。
7. **无 Gate 变化**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、无 release；本议程不产生任何 Gate/Stage/release 证据。

---

## 9. 签字表（空白）

| 批次 | AIRR/组 | 决定（批准/条件批准/拒绝/仅边界） | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 2 | D-R5 Ports/multi-output 范围 |  |  |  |  |
| Batch 2 | D-R6 legacy snapshot/迁移 |  |  |  |  |
| Batch 2 | S2-01 `HISTORY-SCHEMA` |  |  |  |  |
| Batch 2 | S2-02 `PORTS-MULTIOUTPUT` |  |  |  |  |
| Batch 2 | S2-03 `HISTORY-EDIT` |  |  |  |  |
| Batch 2 | S2-04 `SUPPRESSION-FAULT` |  |  |  |  |
| Batch 2 | S2-05 `PREVIEW-PLAN` |  |  |  |  |
| Batch 2 | S2-06 `UNDO-GROUP` |  |  |  |  |
| Batch 2 | S5 `FEATURE-PLATFORM` |  |  |  |  |
| Batch 2 | F-13/14/15 `FEATURE-SEMANTICS` |  |  |  |  |
| Batch 2 | 附加确认项 B2-C1..C5 |  |  |  |  |
| Batch 2 | 批次结论（含 Batch 3 进入条件） |  |  |  |  |

> 当前所有行空白；本议程不预填任何批准。

---

## 10. 口径说明（与评审包/其他记录）

1. **W0 状态（已校正）**：评审包 §3 与本议程起草时曾写“144 行全部
   `not-collected`”（当时 144；SK-K18 后 145）；矩阵 JSON 现为 **reviewed=5 /
   not-collected=140 / accepted=0**，5 个 reviewed 是 W0-A 草图行（`SK-C13`/
   `SK-C20`/`SK-K10`/`SK-K14`/`SK-K15`）。评审包与 `AIRR-COVERAGE` 已更新：
   W0-A 70 行中 5 reviewed / 65 not-collected；**in-scope 未采集 138** = 145 −
   5 reviewed − 2 out-of-scope；执行队列“143”是“未 accepted”（含 5 reviewed），
   不是未采集。本议程按矩阵 JSON 实际状态编写。
2. **D-R6 与 D-R13 重叠**：评审包 §4 的 D-R6 影响栏指向 `S4-MIGRATION`，
   而 Batch 1 已记录 D-R13（草图 `legacySolvedSnapshot` 保留+上限+压缩/GC）。
   本议程要求 ARB 明确 D-R6 的 S2 历史迁移范围，或记录 D-R6 由 D-R13 覆盖。
3. **覆盖计数**：`AIRR-COVERAGE` 的每 AIRR 计数（如 HISTORY-SCHEMA=2、
   FEATURE-PLATFORM=2、F13-F15=26）与 AIRR 自报“关联矩阵行”口径不同。本议程
   以 AIRR 自报行 + 覆盖逐行表交叉核对；建议后续校正文档口径，不影响证据/Gate。
4. **D-R7 不在本批**：Batch 0 决策记录将 D-R7（P1B 排期与 gated 诚实）
   指向 Batch 4（评审包 §4 将其列为待裁决）。本批评审安排将 D-R7 纳入
   Batch 3 议程，以覆盖 F-4-04/F-9 P1B 行；Batch 2 不裁决 D-R7。Batch 3
   议程记录该口径并允许 ARB 明确延到 Batch 4，但未决前 P1B 一律 gated。

---

## 11. 不宣称

- 不宣称 Batch 2 已评审/已批准/已实现/已产品启用。
- 不宣称 S2-01..06、S5、F-13/14/15 已完成；全部 AIRR 仍 Draft/Pending。
- 不宣称 W0 证据已采集/已接受；当前 accepted=0，W0-B P1A 34 行全部
  not-collected。
- 不宣称 D-R5/D-R6 已有结论；本议程只提供选项与建议。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
