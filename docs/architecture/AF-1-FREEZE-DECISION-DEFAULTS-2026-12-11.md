# AF-1 冻结设计默认选择（Freeze Decision Defaults）

> **状态：Proposed / 设计默认（Design Defaults）。本文件不是批准、不是接口冻结、
> 不是 CCB/ARB 决定记录、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 日期：2026-12-11
>
> 性质：把 AF-1 评审中剩余的核心 CCB/ARB 决策（planDigest、definition 权威、
> base 类型、outputRevision、DQ-18/S5-04 范围、C+ 首切片 lifecycle、S7 类型、
> DQ-01/03/16/26/33 方向）收敛为**可评审的设计默认值**，供 AF-1 Design
> Baseline R1 与 CCB/ARB 评审使用。**默认值不是决定，不是签收，不是冻结。**
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有绝对
> 路径、密钥、native 构建证据或客户数据。
>
> 本文件只新增自身；未修改任何其他文件、代码、测试、配置、freeze/bundle/矩阵、
> flag 或默认值；未 commit/push/publish。

---

## 0. 目的与使用方式

### 0.1 本文件解决什么问题

`AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md` §6 列出了 21 项冻结前
必须完成的决定。其中以下 8 组在现有提案中被反复讨论、但仍以“二选一/待决定”
形式悬空，导致 WP-01/02/03/05/06/07 无法形成稳定的冻结评审基线：

1. `planDigest` 方案 A/B（WP-01/WP-06）；
2. definition 权威（WP-03/WP-05）；
3. base 类型统一/别名/导出（WP-02/WP-06）；
4. `outputRevision` 非递减 vs 严格递增（WP-03）；
5. DQ-18/S5-04 范围（WP-05）；
6. C+ 首切片 lifecycle/lineage（WP-04/WP-07）；
7. S7 form/command 类型来源（WP-05，AUD2-01 blocking）；
8. DQ-01/03/16/26/33 的方向保持。

本文件为这 8 组各给出一个**设计默认选择**，使评审主体可以在同一页看到
“若不另行改选，AF-1 基线按什么值推进”，并把“改选”从默认文本中显式分离。

### 0.2 使用方式

- 本文件的默认值用于 **AF-1 Design Baseline R1** 和 **CCB/ARB 评审**：
  评审主体可对每一项选择“接受默认 / 改选备选 / 延后”。
- **默认值不替代正式记录**：任何接受、改选、条件批准或延后，都必须由对应
  正式 owner 在**独立记录**（Owner 决定记录 / ARB 签字页 / CCB 记录 / S7
  Owner 记录 / C+ AIRR Owner 记录）中出具；不得在本文件上补签，不得把默认值
  引用为“已决”。
- **任何变更需新决定**：默认值一旦被 CCB/ARB 改选，本文件不自动跟随；必须
  出具新的决定记录并产生本文件的下一修订（如 R2），不得在正文中静默改写，
  也不得让 WP-01/WP-06 各自保留不同版本。
- 默认值只覆盖本文件 §2 列出的 8 组；`AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
  §6 中其余决定（如多 op 组 digest 公式、fault 持久化位置、checkpoint
  binding、compatibility adapter 登记处、错误码词表、X-15 边界等）**不在本文件
  默认之列**，仍按该评审包逐项处理。
- 若本文件的默认与任何正式记录冲突，**正式记录优先**；本文件应被修订或
  标记失效，不得被援引为“第二套决定”。

### 0.3 状态词

| 词 | 含义 |
|---|---|
| **设计默认（Design Default）** | 本文件给出的“未改选时按此评审/推进”的默认值；不是决定 |
| **正式 owner** | 有权把默认值转为正式决定的记录主体（Owner/ARB/CCB/S7 Owner/C+ AIRR Owner） |
| **开放条件** | 默认值转为可引用基线的必要条件；未满足前默认值仍只是评审输入 |
| **改选** | 正式 owner 选择非默认备选；需新记录 + 本文件下一修订 |

---

## 1. 默认值总表

> 表中“理由”为摘要；完整理由与开放条件见 §2 逐项。所有条目均为
> **Proposed / 设计默认**，不表示任何一项已被接受。

| ID | 问题 | 默认选择 | 理由（摘要） | 影响 WP | 正式 owner | 版本列车 | 开放条件（摘要） |
|---|---|---|---|---|---|---|---|
| **D1** | `planDigest` 复用/扩展 S2-05（方案 A）还是另立 `FeatureOpPlanV1`（方案 B） | **方案 B**：另立 `FeatureOpPlanV1`；canonical whitelist 含 base、ordered rows、op payload/params/ports、kernel/solver/config pins；S2-05 `HistoryPreviewPlanV1` 保留为历史编辑 plan；同一操作只允许一个 digest | S2-05 的实际 digest 域是历史编辑 intent（`insert/delete/reorder/rollback-clip/suppress/unsuppress/set-fault/clear-fault/set-pending/clear-pending`），输入 `{schemaVersion, base, intent, rows, order, summary}` 不含 pins；FeatureOp 的 params/refs/ports/pins 不属于该域；扩展 S2-05 会把两类操作混入一个 schema | WP-01、WP-06；WP-02/03/05/07 消费 | CCB/ARB（S2-05 域不变需 DQ-16 AIRR Owner 记录） | 1.91 | CCB/ARB 记录白名单与方案 B；S2-05 不 bump；WP-01/WP-06 引用同一记录；若改选 A 则本默认失效、两份提案重写 |
| **D2** | definition/role/cardinality 的唯一权威是 S5-03 `FeatureDefinitionPortV1`（分支 A）还是 `FeatureOutputPort`+role（分支 B） | **分支 A**：S5-03 `FeatureDefinitionPortV1` 为唯一权威；`FeatureOutputPort` 作为 legacy/definition 投影；1.91 增加 public read projection/导出；WP-05 form outputs 映射该权威；WP-03 读投影不得另造第三套 | S5-03 是当前唯一带 `role` 的形状，role/重复 main 规则已在该模块实现；`FeatureOutputPort` 无 role，新增 role 需 definition 版本化/迁移；21/21 manifest 无 role；选 A 避免第二套 role 推导 | WP-03、WP-05、WP-02、WP-07 | CCB/ARB（authority）；CCB（export/freeze） | 1.91 | CCB/ARB 记录 authority 与导出路线；若改选 B，`FeatureOutputPort` 版本化新增 role + 迁移，WP-03/05 重写；不得第三套 |
| **D3** | WP-02 `HistoryTreeReadBaseV1` 与 WP-06 `FeatureOpBaseHistoryV1` 是统一型/别名还是转换型 | **统一型**：同形、同 `schemaVersion: 'map-history-preview-base/1'`、别名/同一 wire 类型；不保留转换函数，除非 CCB 明确要求两个类型名；读 base 不是写授权 | R-04 后两侧已含同一 `schemaVersion` 与相同字段域；两套 wire 类型会产生不兼容桥与重复冻结面；统一型让 WP-02/WP-06/S2-05 共享唯一 base 形状；提交仍由服务端三重比对 | WP-02、WP-06；WP-04/07 引用 | CCB/ARB | 1.91 | CCB/ARB 记录统一型/别名与导出名；若保留两个类型名，只允许恒等转换且冻结；WP-02 §2.2 与 WP-06 §2.1 同批；R-04 最终签收 |
| **D4** | `outputRevision` 每次求值严格递增（废弃 stable/content-addressed 复用）还是按策略推进、跨求值非递减 | **非递减**：`increment-per-evaluation` 每次成功求值递增；`stable-per-version`/`content-addressed` 可复用同一 revision；同一逻辑输出跨求值非递减；`output-revision.ts` 注释与契约版本在 FeaturePort ADR 中同步 | WP-03 §1.3.5/§2.3 已把策略推进写成语义；严格递增会废弃两种既有策略的复用语义并造成 revision churn/隐性兼容破坏；revision 是 pin、不是身份；注释需契约级解释 | WP-03；WP-02/06/08 消费 | CCB/ARB（语义）；FeaturePort/OutputRevision ADR（注释/契约版本） | 1.91 | CCB/ARB 记录非递减；ADR 同步 `output-revision.ts` 注释/契约版本；若改选严格递增，stable/content-addressed 复用废止并另立决定；DQ-26 仍待 |
| **D5** | DQ-18/S5-04 范围：anchor-only、既有 Feature RPC additive fields（paramsVersion/paramsDigest/ports/history）、ports/history 新读 DTO，还是新方法 | **anchor-only**：WP-05 只负责 manifest/form contract anchor 与 form artifact digest；ports/history 读面归 WP-02/WP-03；若 CCB 选择 additive fields/ports/history，另立 revision，不在本默认内 | WP-05 §2.3 已按 AUD2-02 收敛；ports/history 已在 WP-02/03 定义，重复会造第二 DTO；anchor-only 是 1.91 最小握手且不扩冻结面；AUD2-01 是 S7 类型问题，不应被 S5-04 范围拖大 | WP-05；WP-02/03 相邻 | CCB/ARB（DQ-18） | 1.91 | CCB 记录单一范围；`AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 的 WP-05 交付物需文档 owner 同步；方法 vs additive 字段由 CCB 定并登记；若选 additive/ports/history，WP-05 修订 + WP-02/03 承接 |
| **D6** | C+ 首切片是否包含 lifecycle/lineage（deleted/retired/lineage 分类） | **不含**：首切片不读取 lifecycle/lineage；需要时返回稳定 fallback（`web-sketch-v2-repair/ref-lifecycle-unavailable`；WP-04/C+ AIRR 已统一；web 读侧草案短名，不是 wire 码；最终拼写待 CCB-5）；后续切片另立 web 读面；不得推断 deleted/retired/lineage | `identity-lifecycle.ts` 未从 `modeling/index.ts` 导出，无 web/RPC 读面；首切片若读 lifecycle 只能自造数据或把“无记录”误报为 deleted/retired；按当前 output 的 regionId 命中/缺失/多命中分类已足够支撑显式修复；fail-closed 保诚实 | WP-04、WP-07；C+ AIRR | ARB/CCB（resolver）；C+ AIRR Owner（AIRR）；CCB-5（词表） | C+ 首切片 web-only、不在 shared 列车；若 shared resolver/词表落地则 1.91 | C+ AIRR §3.3/§5.4/§7/§10 同步（AUD2-04）；DQ-33 正式决定；后续 lifecycle 读面提案；CCB-5 词表裁决 |
| **D7** | WP-05/S7 的 form/command 类型采用什么规范形状 | **采用 `AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 的规范形状**；shared 类型/导出/CCB 仍待 S7 ADR 批准。**核对状态**：appendix 已创建（Proposed/Pending）；在 S7 Owner/ARB 批准前，唯一可引用的规范草案形状是该 appendix；shared 类型/导出/CCB 仍待 | appendix 是设计默认指定的单一类型源，可避免 WP-05 artifact 与 S7 ADR 各自定义；S7 ADR 仍 Draft/Pending，AUD2-01 未关闭；即使 appendix 存在，shared 类型/导出也需 S7 批准与 CCB 登记 | WP-05（blocking AUD2-01）；WP-02/03 读面 descriptor | S7 Owner/ARB（ADR）；CCB（freeze） | 1.91（若 S7 批准） | appendix 已存在（Proposed/Pending），待 S7 Owner/ARB 确认/批准；S7 ADR 批准；S7-CCB-01/02/06 记录；WP-05 entry/digest 确认；AUD2-01 关闭 |
| **D8** | DQ-01/03/16/26/33 的方向如何处理 | **保持当前方向**：1.90 未冻结（工作树；CCB 未签、未发布、未启用；新增一律 1.91）；one-undo off（在 output enforce 产品启用批次默认 on）；S2-05/06 AIRR Draft/Pending 待 Owner；X-33 interim（`DocumentIdentity.jsonProperties.luban.outputRevision`）保持，迁移窗口未开；C+ 先行、B0/B1 后置（DQ-33 方向 E；正式决定仍缺）。正式记录另行出具 | 与 `OWNER-DECISION-QUEUE-2026-12-10.md` 和 AF-0.x 方向记录一致；避免半启用/抢跑版本/迁移；默认不能替代 Owner/CCB 记录 | 全部 WP | CCB（DQ-01）；Owner+CCB（DQ-03）；Owner（DQ-16）；ARB/CCB（DQ-26）；Owner/ARB+CCB（DQ-33） | 1.90 工作树未冻结；新增 1.91；2.0 未规划（C5） | 各 DQ 正式记录；任何方向变化需新决定 |

---

## 2. 逐项设计默认

### D1 — planDigest：默认方案 B（另立 `FeatureOpPlanV1`）

**问题**：FeatureOp 的 preview/commit 共享 digest，是复用并扩展 S2-05
`HistoryPreviewPlanV1`（方案 A），还是在 FeatureOp 层另立更宽的
`FeatureOpPlanV1`（方案 B）？

**默认选择**：**方案 B**。

1. FeatureOp preview/commit 使用独立的 `FeatureOpPlanV1`；`FeatureOpPlanV1`
   保持 evaluator 私有，shared 只冻结 `planDigest` 的 wire 形状
   （`sha256:` + 64 位小写 hex）与 preview/commit 结果字段。
2. canonical whitelist **含** base、ordered rows、op payload/params/ports、
   kernel/solver/config pins；是否包含 `summary`/额外上下文、intent 如何表达，
   由 CCB/ARB 在同一记录中定；本默认不把 S2-05 的 `summary` 直接搬入。
3. S2-05 `HistoryPreviewPlanV1` **保留为历史编辑 plan**，其现行 digest 输入
   `{schemaVersion, base, intent, rows, order, summary}`（不含 pins）与
   intent 词表不变；不因 FeatureOp 需求 bump S2-05 schema。
4. **同一操作只允许一个 canonical digest**：FeatureOp 若包装一次历史编辑，
   必须把内层 S2-05 `planDigest` 作为 child reference，不得为同一次编辑重算
   第二个 digest；preview 与 commit 必须使用同一构建/校验入口。
5. CCB/ARB 仍可改选方案 A（扩展 S2-05）；改选后本默认失效，WP-01 与 WP-06
   必须按同一记录重写，不得双方案并存。

**理由**：

- S2-05 的 digest 域是历史编辑 intent 词表
  （`insert/delete/reorder/rollback-clip/suppress/unsuppress/set-fault/
  clear-fault/set-pending/clear-pending`），其实际输入不含 kernel/solver/
  config pins；FeatureOp 的 params/refs/ports/pins 不属于该域。
- 把 FeatureOp 输入塞进 S2-05 会把“历史编辑”和“特征执行”两类操作混入
  一个 schema，既扩大 S2-05 AIRR 的评审面，也让历史编辑 plan 承担 pins
  版本负担。
- 方案 B 让 preview=commit 在 FeatureOp 自己的构建器内闭环，同时保持
  S2-05 作为历史编辑 plan 的独立性；两层 digest 的关系可由 child reference
  表达，不需要双 digest 冒充同一操作。

**影响 WP**：WP-01（执行边界）、WP-06（信封/preview/receipt）；WP-02/03
（base/rows 引用）、WP-05（表单预览/提交）、WP-07（编辑提交）消费。

**正式 owner**：CCB/ARB（单一决定）；S2-05 域保持不变的记录需 DQ-16 AIRR
Owner 在批准 S2-05 时确认。

**版本列车**：**1.91**。`FeatureOpPlanV1` 为 evaluator 私有；shared 新增面
仅限 digest wire 形状与 preview/commit 结果字段；1.90 不增加任何内容。

**开放条件**：

- CCB/ARB 在独立记录中确认方案 B、canonical whitelist（base/rows/params/
  ports/pins/summary 取舍）与“同一操作一个 digest”；
- S2-05 不 bump、intent 词表不变；WP-01 §2.2 与 WP-06 §2.4 引用同一记录；
- DQ-16 的 S2-05/S2-06 AIRR Owner 批准（另行记录）；
- 若改选方案 A，本默认失效，WP-01/WP-06 需重写并重新评审。

---

### D2 — definition 权威：默认分支 A（S5-03 `FeatureDefinitionPortV1`）

**问题**：definition 层的 role/cardinality 唯一权威，是 S5-03
`FeatureDefinitionPortV1`（分支 A），还是在 `FeatureOutputPort` 的版本化
后继中新增 `role` 字段（分支 B）？

**默认选择**：**分支 A**。

1. S5-03 `FeatureDefinitionPortV1` 是定义/role/cardinality 的唯一权威；
   role 推导按现状（单输出或 `portId === "main"` → `main`，否则
   `additional`；重复 main 以 `feature-definition/multiple-main-ports`
   拒绝；重复 portId 以 `feature-definition/duplicate-port` 拒绝）。
2. `FeatureOutputPort` 保留为 **legacy/definition 投影**（执行/求值面），
   不新增第二套 role 推导；form outputs 与读面均映射 S5-03 权威。
3. 1.91 增加 **public read projection/导出**，在以下两种形态中只选一种：
   - 导出 `FeatureDefinitionPortV1` + `FeatureDefinitionPortRole` +
     `FeatureDefinitionOutputKind`（及必要的 role 常量）；或
   - 定义只读投影，把 role/cardinality 展平进 `HistoryPortV1`/
     `FeaturePortReadV1`，definition 内部实现不导出。
4. WP-05 form outputs 映射该权威（四字段：`portId/kind/cardinality/role`）；
   WP-03 读投影不得另造第三套 definition/role 形状。
5. CCB/ARB 仍可改选分支 B（`FeatureOutputPort` + role）；改选后需
   definition 版本化 + 迁移，并按同一记录重写 WP-03/05。

**理由**：

- S5-03 是当前 shared 中**唯一**带 `role` 的形状，且 role/重复 main 的
  规则已有单一实现；选择它不需要新增字段或迁移。
- `FeatureOutputPort` 当前无 `role`，新增 role 会改变 definition 契约、
  需要 schema 版本化与迁移，且 21/21 manifest 输出均无 role。
- 以 S5-03 为权威可以保持“一个语义只有一个 canonical 来源”；读面只需
  一次只读投影，不复制 role 推导。

**影响 WP**：WP-03（FeaturePort）、WP-05（form outputs）、WP-02（读面
role/cardinality）、WP-07（编辑/修复表单）。

**正式 owner**：CCB/ARB（authority）；CCB（导出/冻结登记）。

**版本列车**：**1.91**（public read projection/导出）；1.90 不变。

**开放条件**：

- CCB/ARB 记录分支 A 与导出路线（直接导出 S5-03 类型 vs 只读投影）；
- 若选直接导出，`FeatureDefinitionPortV1`/`FeatureDefinitionPortRole`/
  `FeatureDefinitionOutputKind` 及常量逐项登记 freeze/bundle；
  若选只读投影，登记投影类型与 parser/reader 边界；
- WP-05 §2.2.1 的 form outputs 映射与 WP-03 §1.2/§3.4 同批确认；
- 若改选分支 B，本默认失效，需 definition 版本化/迁移决定与 WP-03/05
  重写；不得第三套。

---

### D3 — base 类型：默认统一型（同形/同版本/别名）

**问题**：WP-02 的 `HistoryTreeReadBaseV1` 与 WP-06 的
`FeatureOpBaseHistoryV1` 是统一型/别名（同一 wire 形状），还是转换型
（保留两个类型名 + 显式转换函数）？

**默认选择**：**统一型**。

1. `HistoryTreeReadBaseV1` 与 `FeatureOpBaseHistoryV1` 同形：
   `{schemaVersion: 'map-history-preview-base/1', revision, journalSeq,
   rowsHash}`；字段名与域逐一相同（non-negative safe integer；
   `^sha256:[0-9a-f]{64}$`）。
2. 两者作为**同一 wire 形状的别名**（或同一导出类型的两个名字），由
   CCB/ARB 在冻结记录中定唯一导出名；不得并存两个不兼容类型。
3. **不保留转换函数**，除非 CCB 明确要求保留两个类型名；若保留两个名称，
   只允许一个显式、纯函数、逐字段恒等的转换，并登记冻结集；不得重算
   `rowsHash`、不得改写 `revision`/`journalSeq`、不得去掉 `schemaVersion`
   降级为裸三元组。
4. **读 base 不是写授权**：它不携带 ACL、租约、`groupId`、
   `idempotencyKey`、actor 或任何授权语义；客户端可把它作为
   `FeatureOpCommandV1.baseHistory` 的候选值，但 WP-06 服务端必须按当前
   head 重做 `revision`/`journalSeq`/`rowsHash` 三重比对（冷 base
   fail-closed、stale 拒绝）。
5. CCB/ARB 仍可改选转换型（两个类型名 + 冻结恒等转换）；改选后 WP-02
   §2.2 与 WP-06 §2.1 必须同批记录。

**理由**：

- R-04 修复后，WP-02 读 base 已包含 `schemaVersion:
  'map-history-preview-base/1'`，与 WP-06 命令 base 及内部 S2-05
  `HistoryPreviewBaseV1` 同形同版本；“两个 wire 类型”只会产生不兼容桥。
- 统一型减少冻结面、避免转换函数漂移，并保持“读快照 pin ≠ 写授权”的
  单一语义。
- 服务端三重比对不因统一型而放宽；默认值不改变 stale/冷 base 的拒绝规则。

**影响 WP**：WP-02、WP-06；WP-04（base 读 token）、WP-07（编辑/修复 base）
引用。

**正式 owner**：CCB/ARB。

**版本列车**：**1.91**（复用 `map-history-preview-base/1`；不 bump
S2-05 内部 schema）。

**开放条件**：

- CCB/ARB 记录统一型/别名与唯一导出名；
- 若保留两个类型名，转换函数逐字段恒等、同批冻结、只保留一种；
- WP-02 §2.2 与 WP-06 §2.1 同批同步；R-04 最终签收；
- 若改选转换型，本默认失效并产生 WP-02/WP-06 联合修订。

---

### D4 — outputRevision：默认非递减（按策略推进）

**问题**：`outputRevision` 是每次求值严格递增（废弃
`stable-per-version`/`content-addressed` 复用），还是按定义层策略推进、
同一逻辑输出跨求值非递减？

**默认选择**：**非递减**。

1. 同一逻辑输出（`scope + featureId + portId + instancePath?`）的
   canonical 整数 revision 按定义层策略推进：
   - `increment-per-evaluation`：每次成功求值递增；
   - `stable-per-version`：仅当 definition/params 版本 pin 变化时分配新值，
     同版本重复求值复用；
   - `content-addressed`：仅当内容 hash 变化时分配新值，内容相同复用。
2. 因此 canonical 整数序列在跨求值时是**非递减（non-decreasing）**，
   不是每次严格递增；revision 是 revision pin，不是身份/内容哈希/
   `historyPosition`/`rowId`/ECInstanceId。
3. `luban-cad/packages/shared/src/modeling/output-revision.ts` 的
   “Positive, monotonically increasing logical output revision” 注释与
   契约版本，必须在 FeaturePort/OutputRevision schema ADR 中按
   non-decreasing 解释并同步；这是契约决定，不能只改注释。
4. 若 CCB 要求严格递增，则必须废弃 `stable-per-version`/
   `content-addressed` 的复用语义，并另立决定（含迁移/兼容/测试影响）；
   本默认不预留“同一语义两种取值”。

**理由**：

- WP-03 §1.3.5/§2.3 已把“按策略推进；同版本/同内容复用”写成语义；
  严格递增会直接废弃两种既有 `OutputRevisionRule` 策略，属于行为变更，
  不是注释修订。
- revision 是“这份输出是否仍是同一代”的 pin；身份由
  `(scope, featureId, portId, instancePath?)` 决定，revision 变化不改变身份。
- 现有注释使用 “monotonically increasing”；在契约 ADR 中明确解释为
  non-decreasing 并同步版本，比保留一个与实现/提案不一致的形容词更诚实。

**影响 WP**：WP-03（主）；WP-02（读面 revision）、WP-06（commit/plan）、
WP-08（checkpoint `sketchDesignPins` 与 ports/refs 绑定）消费。

**正式 owner**：CCB/ARB（语义）；FeaturePort/OutputRevision schema ADR
（注释/契约版本同步）。

**版本列车**：**1.91**（FeaturePort/OutputRevision ADR）；本默认**不**
开启 X-33 迁移窗口，interim 仍按 D8/DQ-26 保持。

**开放条件**：

- CCB/ARB 记录非递减语义与策略推进；
- FeaturePort ADR 同步 `output-revision.ts` 注释与契约版本；
- 若改选严格递增，`stable-per-version`/`content-addressed` 复用废止，
  另立 CCB 决定（含迁移/兼容/测试）；
- X-33 迁移窗口仍待 DQ-26，不在本默认内。

---

### D5 — DQ-18/S5-04 范围：默认 anchor-only

**问题**：S5-04/DQ-18 的范围是 anchor-only（manifest/form contract anchor
+ form artifact digest），还是既有 Feature RPC 的 additive fields
（`paramsVersion`/`paramsDigest`/ports/history）、ports/history 新读 DTO，
或新方法？

**默认选择**：**anchor-only**。

1. WP-05 只负责 **manifest/form contract anchor 与 form artifact digest**
   的只读握手；建议方法 `getFeatureContractAnchor`（工作名，最终由 CCB 定）
   或既有 Feature RPC 上的 additive anchor 字段；scope 始终 anchor-only。
2. `paramsVersion`/`paramsDigest`/ports/history 的 additive 字段或读 DTO
   **明确归 WP-02/WP-03**；WP-05 不重复定义，也不在 form artifact 中嵌入
   运行时 `HistoryPortV1` 字段。
3. 读路径零写：不分配 ID、不写 params/BIS/cache/journal/undo/push、不触发
   rebuild/几何求值；只读 system 侧已有的契约锚点与摘要（无则不返回）。
4. 若 CCB 最终选择 DQ-18 选项 A 的 additive fields 或 ports/history 读 DTO，
   必须另立 WP-05 修订版本，由 WP-02/WP-03 承接字段定义与冻结；本默认
   不覆盖该选择。

**理由**：

- WP-05 §2.3 已按 AUD2-02 收敛为 anchor-only；把 ports/history 再放进
  WP-05 会与 WP-02/WP-03 形成第二套读 DTO。
- anchor-only 是 1.91 的**最小**握手：它让客户端校验本地 form artifact
  与 system 锚点一致，同时不扩大 shared 读面/冻结面。
- AUD2-01（S7 类型未定义/未批准）是 WP-05 的 blocking，与 S5-04 范围
  是两个问题；用 anchor-only 可以先把范围收敛，不被 S7 类型问题拖大。

**影响 WP**：WP-05（主）；WP-02/WP-03（相邻读面）。

**正式 owner**：CCB/ARB（DQ-18）。

**版本列车**：**1.91**。

**开放条件**：

- CCB/ARB 在独立记录中确认 anchor-only 单一范围；
- `AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 的 WP-05 交付物目前仍写
  ports/history（该文件由文档 owner 在独立变更中同步；本文件不修改它）；
- 方法名/签名（新方法 vs 既有 Feature RPC additive 字段）由 CCB 定并
  登记 `INTERFACE-FREEZE-MATRIX.md`/freeze/bundle；
- 若选择 additive fields/ports/history，WP-05 修订 + WP-02/03 承接，
  不在本默认内。

---

### D6 — C+ 首切片 lifecycle：默认不含

**问题**：C+（显式修复/重选）第一切片是否包含 lifecycle/lineage
（deleted/retired/lineage 分类与自动解析）？

**默认选择**：**不含 lifecycle/lineage**。

1. C+ 第一切片不读取 `IdentityLifecycleRecord`、不读取 split/merge
   lineage、不推断 deleted/retired；只按当前 output 的 `regionId`
   命中/缺失/多命中分类（`current`/`ref-region-missing`/
   `ref-ambiguous` 等），由用户显式替换/移除/重新固定。
2. 需要 lifecycle 语义时返回稳定 fallback：
   `web-sketch-v2-repair/ref-lifecycle-unavailable`（WP-04 §2.10 B 与
   C+ AIRR §5.4 已统一使用该草案短名）。它是 **web 读侧草案短名，不是
   wire 码**；不得另造第二个拼写或使用旧工作名，最终词表仍由 CCB-5
   裁决。
3. 后续切片在定义 web 读面（导出/读 RPC/缓存 + “无记录”稳定分类）后
   再加入 lifecycle/lineage；第一切片不得自造 lifecycle 数据，也不得把
   “无记录”当作 deleted/retired。
4. 任何情况下禁止按 signature/面积/质心/下标/最近曲线/包围盒做候选搜索，
   禁止用 lineage 自动跟随，禁止用 last-healthy 冒充 current output。

**理由**：

- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts` 未从
  `modeling/index.ts` 导出，也没有 web/RPC 读面；首切片若把 lifecycle
  写进诊断顺序，实现者只能自造数据或误报“无记录=删除”。
- 按当前 output 的 `regionId` 命中/缺失/多命中分类已足以支撑显式修复；
  lifecycle/lineage 是后续切片的增强，不是首切片的前置。
- fail-closed 的稳定 fallback 保持诚实：不推断 deleted/retired/lineage，
  不把“未知”包装成“已删除”。

**影响 WP**：WP-04（RegionRef resolver/C+）、WP-07（编辑/fault 生命周期）；
C+ AIRR。

**正式 owner**：ARB/CCB（resolver 语义）；C+ AIRR Owner（AIRR 同步）；
CCB-5（错误码/词表裁决）。

**版本列车**：C+ 第一切片为 **web 读侧提案，不在 shared 冻结集**，不新增
RPC/schema；若 canonical resolver/错误词表进入 shared，按 **1.91** 提案。

**开放条件**：

- C+ AIRR Owner 按 WP-04 §2.12 同步 §3.3/§5.4/§7/§10（AUD2-04）；
- DQ-33 正式决定（Owner/ARB；契约/版本/错误码由 CCB）；
- ARB/CCB 记录单一 resolver 顺序且首切片不含 lifecycle；
- 后续 lifecycle web 读面另行提案；CCB-5 统一词表；
- 任何 wire 码/词表变更按 1.91 提案，不在本默认内。

---

### D7 — S7 类型：默认采用 appendix 规范形状

**问题**：WP-05 的 form model/command descriptor 类型、槽位与 shared 导出
采用什么规范形状？

**默认选择**：**采用
`AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 的规范形状**；shared
类型/导出/CCB 仍待 S7 ADR 批准。

1. 本默认指定的类型源是该 appendix：WP-05 的 `FeatureFormModelV2`/
   `FeatureCommandDescriptorV2`/`UiFieldSpecV1`/`FeatureFormInputV1`/
   `FeatureFormOutputV1` 槽位应以 appendix 的规范形状为准；WP-05 不另行
   定义平行/扁平的第二套形状。
2. **核对状态（2026-12-11 主流程更新）**：
   `docs/architecture/AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`
   已创建（Proposed/Pending），并已在 S7 ADR §5.1 与 WP-05 §2.2.1 加指针；
   附录逐字段定义/绑定了 `FeatureFormModelV2`、
   `FeatureCommandDescriptorV2`、`FeatureFormInputV1`、
   `FeatureFormOutputV1` 的规范形状。因此：
   - appendix **已存在**，但仍未由 S7 Owner/ARB 批准，也未进入 shared
     导出/freeze/bundle；
   - 在 S7 ADR 正式批准前，唯一可引用的规范草案是该 appendix；
     不得再引用“未定义类型”或另造平行形状；
   - 不得把附录存在读成“S7 类型已定义/已冻结”；AUD2-01 的**正式关闭**
     仍待 S7 Owner/ARB/CCB 记录，但“类型未定义”的文档缺口已消除。
3. shared 类型/导出/CCB：即使 appendix 存在，`FeatureFormModelV2`/
   `FeatureCommandDescriptorV2` 等仍需 S7 ADR 批准并由 CCB 登记
   freeze/bundle；本默认不授权任何 shared 导出。
4. 若 appendix 与 S7 ADR §4.1/§5.1 不一致，以 S7 Owner 最终批准文本为准；
   本文件只记录默认来源，不裁决两者冲突。

**理由**：

- 设计默认需要一个单一类型源，避免 WP-05 artifact 与 S7 ADR 各自定义
  form/command；appendix 是任务指定的规范形状来源。
- S7 ADR 仍 Draft/Pending，`FeatureFormModelV2`/`FeatureCommandDescriptorV2`
  尚未在 shared 定义/批准；AUD2-01 是 WP-05 的唯一 blocking，不能由
  WP-05 自行“补定义”关闭。
- appendix 已创建但仍为 Proposed/Pending；避免把“来源已存在”误读为
  “来源已批准/已冻结”。

**影响 WP**：WP-05（blocking AUD2-01）；WP-02/03（读面 descriptor/form
metadata）相邻。

**正式 owner**：S7 Owner/ARB（ADR 与类型批准）；CCB（freeze/bundle/
矩阵登记）。

**版本列车**：**1.91**（若 S7 批准）；1.90 不变。

**开放条件**：

- `AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 已存在（Proposed/
  Pending），仍需 S7 Owner 确认路径/内容并批准；
- S7 ADR 由 Owner/ARB 批准（Draft → 批准）；S7-CCB-01/02/06 等有记录；
- WP-05 §2.2.1 entry 包装与摘要输入经 CCB/ARB 确认；
- WP-03 §5 Q1 definition 权威按 D2 记录；
- AUD2-01 由 CCB/ARB 记录关闭；shared 类型/导出登记 freeze/bundle。

---

### D8 — DQ-01/03/16/26/33：默认保持当前方向

**问题**：在正式记录缺位时，AF-1 基线如何处理 DQ-01/03/16/26/33？

**默认选择**：**保持当前方向**，正式记录另行出具：

1. **DQ-01（1.90 签收/内容冻结/1.91 列车）**：1.90.0 仍是工作树，
   CCB 未签字、未发布、未启用；**1.90 未冻结**；“1.90 只减不增”是
   DQ-01 按推荐签收后的条件规则，不是当前事实。本文件的所有新增面按
   **1.91** 提案。
2. **DQ-03（one-undo 默认时点）**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 保持
   **off**；在 `SKETCH_V2_OUTPUT_MODE=enforce` 的产品启用批次同批默认
   on；不独立翻 on，避免半启用状态。
3. **DQ-16（S2-05/S2-06 AIRR）**：两份仍 **Draft/Pending**，需 Owner
   批准；本文件不引用为已批准；D1 的 S2-05 域保持以该批准为前提之一。
4. **DQ-26（X-33 FeaturePort schema ADR）**：保持 **interim**：
   `TopologyBinding.outputRevision` 仍寄存
   `DocumentIdentity.jsonProperties.luban.outputRevision`；FeaturePort/
   OutputRevision schema ADR 与迁移窗口未开；不宣称严格 FeaturePort/
   多输出。
5. **DQ-33（RegionRef re-pin）**：保持 **C+ 先行、B0/B1 后置**的方向
   （AF-0.2 记录为方向 E；不是正式决定）；C+ AIRR 仍 Draft/Pending；
   B0/B1 未批准、未实现；缺失/歧义/lineage 不唯一一律 fail-closed。

**理由**：

- 与 `OWNER-DECISION-QUEUE-2026-12-10.md`、AF-0.1..AF-0.4 的方向记录及
  WP 提案的现状口径一致；默认值只把“当前方向”写成可评审基线，不制造
  半启用/抢跑版本/迁移。
- 这些 DQ 的正式记录需要 Owner/CCB/ARB 在不同主体间分工出具；本文件
  不能替代，也不应把“默认保持”读成“已决定保持”。
- 保持 1.90 未冻结、one-undo off、S2 AIRR 待批、X-33 interim、C+ 先行
  可以避免默认值本身成为“隐性批准”。

**影响 WP**：全部 WP（版本/冻结/信用边界）。

**正式 owner**：CCB（DQ-01）；Owner + CCB（DQ-03）；Owner（DQ-16）；
ARB/CCB（DQ-26）；Owner/ARB（DQ-33；契约/版本/错误码由 CCB）。

**版本列车**：1.90 工作树未冻结；新增 1.91；2.0 未规划（C5 破坏性删除）。

**开放条件**：

- 各 DQ 由对应主体出具独立正式记录；
- 任何方向变化（例如 1.90 签收、one-undo 翻 on、X-33 迁移、DQ-33 改选）
  均需新决定，本文件不自动跟随；
- 本文件的默认保持不改变 `AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
  §6 的“未决”状态。

---

## 3. 与现有 DQ/AIRR/ADR 的关系

### 3.1 与 DQ 的关系

| DQ | 本文件如何引用 | 本文件不做什么 |
|---|---|---|
| **DQ-01** | D8 保持“1.90 未冻结、新增 1.91、2.0 未规划”；所有新增默认按 1.91 | 不签收 1.90、不宣布内容冻结、不创建 1.91 列车记录 |
| **DQ-03** | D8 保持 one-undo off，产品启用批次 on 的方向 | 不翻 on、不改 flag、不宣布产品 undo 组可用 |
| **DQ-14** | D2/D4 默认在 DQ-14 的多输出/ports 范围内工作；DQ-14 仍 Pending | 不决定 Split/Mirror 多输出范围、不宣称多输出可用 |
| **DQ-16** | D1 引用 S2-05 域；D8 保持 S2-05/06 AIRR 待批 | 不批准 AIRR、不把 S2-05 域改为已签 |
| **DQ-18** | D5 默认 anchor-only；DQ-18 仍 Pending | 不代签 S5-04 范围、不新增读 DTO |
| **DQ-19** | D7 默认采用 S7 类型源（appendix）；S7 ADR 仍 Draft/Pending | 不批准 S7 ADR、不批准 form/command 类型、不登记 shared 导出 |
| **DQ-26** | D4/D8 保持 X-33 interim；迁移窗口未开 | 不迁移 `outputRevision`、不宣称严格 FeaturePort、不宣称多输出 |
| **DQ-33** | D6/D8 保持 C+ 先行、B0/B1 后置；正式决定仍缺 | 不作出 DQ-33 裁决、不批准 C+ AIRR、不批准 B0/B1 |

### 3.2 与 S2 AIRR、S7 ADR、C+ AIRR 的关系

- **S2-01/02/03/04/05/06 AIRR**：均仍 Draft/Pending；本文件的 D1/D3/D4/D6
  引用其现状语义（plan/base/ports/state），但不批准、不签署、不宣称已
  实现。
- **S7 ADR**（`ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`）：仍
  Draft/Pending；D7 只记录默认类型来源，不把 ADR §4.1/§5.1 的提案类型
  读成 shared 已定义或已批准。
- **C+ AIRR**（`AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`）：仍
  Draft/Pending；D6 只记录首切片不含 lifecycle/lineage 的默认，不批准
  C+、不修改 AIRR 正文；AUD2-04 的同步仍由 C+ AIRR Owner 完成。

### 3.3 与 ADR-MAP-08/09 及例外的关系

- **ADR-MAP-08**（ordered history/direct edit）：D1/D3/D4 保持单一
  ordered evaluator、单一 base 语义；本文件不修改 ADR，也不把
  `ExecutionPlan`/私有计划变成 shared DTO。
- **ADR-MAP-09**（command/undo/collaboration）：D1/D3/D8 保持
  CommandJournal/operation group 为唯一用户 undo 权威、native
  `BriefcaseTxns` 仅物理通道；本文件不新增第二套 undo/base 状态机。
- **EXCEPTIONS**：X-15（push/autosave 边界）、X-30（pre-M3 recreate-only）、
  X-33（outputRevision interim）、X-34（journal high-water interim）均
  **未被本文件关闭或延长**；D4/D8 只确认当前方向。
- **AF-0.1..AF-0.4 Owner 方向记录**：是本文件的输入事实（8/8 FZ 方向
  已记录），但**不是**本文件任何默认的正式签收；默认值的正式化仍需
  独立记录。

### 3.4 与 AF-1 评审包的关系

- 本文件默认的 8 组对应评审包 §6 的第 2/3/4/5/6/7/10/11/12/13/14 项中
  与本批 8 组直接相关的部分；**其余决定**（如多 op 组 digest 公式、
  compatibility adapter 登记处、fault 持久化位置、checkpoint binding、
  DQ-20/21 等）仍以评审包 §6 为准，本文件不默认、不改写。
- 评审包中“文档级 fixed”不等于 CCB/ARB 签收；本文件同样不改变该口径。

---

## 4. 评审、变更与失效规则

1. **逐项评审**：CCB/ARB 可对 D1..D8 逐项“接受默认 / 改选备选 / 延后”；
   任何结果必须落在独立记录中，不得在本文件上补签。
2. **接受默认**也需要正式记录：只有对应正式 owner 在独立记录中确认后，
   默认值才可作为冻结评审基线引用；本文件本身不产生该效果。
3. **改选**：若选择非默认备选（如 D1 方案 A、D2 分支 B、D3 转换型、
   D4 严格递增、D5 additive/ports/history、D7 非 appendix 形状），需：
   - 新决定记录（含理由/影响/版本/回滚）；
   - 本文件下一修订（R2+）或明确标记该行失效；
   - 受影响 WP 的同批修订；不得让 WP 各自保留不同方案。
4. **失效**：若正式记录与本文件冲突，正式记录优先；本文件对应行应在
   下一次修订中删除或改写，不得并存两套默认。
5. **不产生版本/实现效力**：本文件不创建 1.91、不改 1.90 状态、不启用
   任何能力、不授权 AF-2；版本列车仅是评审标签。

---

## 5. 不宣称

- 本文件不是批准、签字、CCB/ARB 决定记录、AIRR/ADR 裁决、实现授权、
  证据或冻结。
- 不宣称 D1..D8 的默认值已被接受、已生效或已成为 AF-1 基线；它们只是
  Proposed / 设计默认。
- 不宣称 `FeatureOpPlanV1`/`FeatureDefinitionPortV1` 权威/
  `FeatureOpBaseHistoryV1`/`outputRevision` 非递减/DQ-18 anchor-only/
  C+ 无 lifecycle/S7 类型已冻结、已实现或已批准。
- 不宣称 `AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 已批准/已冻结：
  附录已创建（Proposed/Pending），但 S7 Owner/ARB 与 CCB 的正式记录仍待。
- 不宣称 1.90 已冻结/已发布/已启用；不宣称 1.91 已创建；不宣称 2.0
  已规划。
- 不宣称 one-undo 已启用（当前保持 off）；不宣称 X-33 已迁移；不宣称
  C+ AIRR/S2-05/S2-06/S7 ADR/DQ-33 已批准；不宣称 B0/B1 已批准/已实现。
- 不宣称任何测试计数、真栈结果、性能数据、证据 accepted 或发布产物；
  本文件未运行测试/构建/真栈/发布命令。
- 不宣称 Gate/Stage/release/能力账本/W0 变化：**G0 NO-GO、G1 formal
  0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 6. 依据（仓库相对路径）

### 6.1 AF-1 与评审输入

- `docs/architecture/AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1B-2026-12-11.md`
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND2-2026-12-11.md`

### 6.2 决策、ADR 与 AIRR

- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01/03/14/16/18/19/26/33）
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-33、X-34）

### 6.3 共享源码与契约现状（只读锚点）

- `luban-cad/packages/shared/src/modeling/history-preview.ts`
- `luban-cad/packages/shared/src/modeling/history-contract.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
- `luban-cad/packages/shared/src/modeling/feature.ts`
- `luban-cad/packages/shared/src/modeling/output-revision.ts`
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
- `luban-cad/packages/shared/src/modeling/index.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/generated/feature-manifest.json`

> 上述源码/生成物只作事实核对锚点，不是本文件的证据或冻结清单；任何
> 导出/版本变更仍须按 CCB/ARB 记录与 freeze/bundle 流程执行。

---

*Proposed / 设计默认；2026-12-11；不构成批准、冻结、实现授权或证据；
未修改产品代码/契约/默认值；未 commit/push/publish；Gate 不变。*
