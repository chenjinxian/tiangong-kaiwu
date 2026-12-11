# AF-0 特征参数化建模架构决议草案（Decision Drafts）

> **状态：Proposed / Unsigned。本文件不是 Owner/ARB/CCB 批准、不是签字、不是
> AIRR/ADR 裁决、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件把
> `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> 的推荐解（FZ-01..FZ-08）转成**可直接评审、可逐项签字的决议草案**。
> 所有“拟议决定”都是**未批准建议**；没有任何主体在本文件中表示同意。
>
> 本文件不修改 shared/RPC/schema/backend/web，不改变任何默认 flag，不删除/新增
> 功能，不改变 DQ/437 backlog/能力账本。Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；
> 能力账本 full=0；v1 仍是产品默认写路径。**
>
> 日期：2026-12-11
> 依据：冻结包、`OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01..DQ-33）、
> `PHASE-1-REMAINING-BACKLOG-2026-12-10.md`、既有 ADR/AIRR。
> 公共仓边界：只用公开/脱敏事实；不含私有源码、私有绝对路径、密钥、native
> 构建证据或客户数据。
>
> **2026-12-11 进展（不改变本文件的 Proposed 状态）**：Owner 已对本文件的
> 8/8 项（D-FZ-01..D-FZ-08）明确选择“按推荐解批准”，记录见
> `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`、
> `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`、
> `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md` 与
> `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`。这些记录
> 只批准架构方向，**不批准任何 AIRR/ADR、不替代 ARB/CCB、不是实现授权**；
> AF-1 契约冻结准备须另行提交 ARB/CCB。

---

## 0. 使用方式

1. 本文件按 **AF-0.1 → AF-0.2 → AF-0.3 → AF-0.4** 分批评审。
2. 每项给出：
   - **拟议决定文本**（可直接落入独立 Owner/ARB/CCB 决定记录）；
   - **决定主体**；
   - **条件/前置**；
   - **批准后的文档动作**（只改文档/契约提案，不写功能代码）；
   - **明确不授权**。
3. 任何同意/拒绝/条件批准/暂缓必须由对应主体在**独立决定记录**中签字；
   不得在本文件上补签，不得把“拟议”读成“已决”。
4. 即使某项获批，也仍需 AIRR/ADR、版本 bump、双端同发布、旧 fixture、
   真栈证据与回滚方案；获批不等于实现完成、能力 full、产品启用或 Gate 通过。

---

## 1. 评审批次与顺序

| 批次 | 决议项 | 目的 | 依赖 |
|---|---|---|---|
| **AF-0.1 平台主干** | D-FZ-01、D-FZ-02、D-FZ-03、D-FZ-06 | 先冻结执行/历史/ports/undo 四个主干，避免后续特征族返工 | DQ-14、DQ-16；S2 AIRRs；CCB 版本列车 |
| **AF-0.2 身份与编辑** | D-FZ-04、D-FZ-07 | 冻结 RegionRef/修复/特征编辑生命周期 | DQ-33、DQ-06/13；C+ AIRR |
| **AF-0.3 定义与表单** | D-FZ-05 | 冻结 manifest/schema/form/命令单一来源 | DQ-18、DQ-19；S7 ADR |
| **AF-0.4 产品化边界** | D-FZ-08 | 冻结数据/版本/会话边界 | DQ-20/21；R-DATA；C4/C5 |

> AF-0.4 可与 AF-0.2/AF-0.3 并行评审，但在任何 product enablement/
> checkpoint/version/多用户声明前必须退出。

---

## 2. 决议草案

### D-FZ-01 执行权威与执行顺序

**拟议决定（未批准）**

> 批准 FZ-01 采用推荐解 A：
> (1) 唯一参数化执行权威是单一 ordered-history evaluator；Phase 1 过渡期在
> 私有 modeling-server，目标为 geometry-service；二者共享同一
> `ExecutionPlan`/`planDigest` 契约；
> (2) EDE 仅作为可选存储/通知适配器，不执行 feature/op，不决定 dirty/cursor/
> undo/cache 有效性；
> (3) DAG 仅做依赖合法性、cycle、前向边、dirty 传播与失效，不替代
> `historyPosition` 执行顺序；
> (4) legacy/单链/隐式 cache 只能作为显式 compatibility adapter，默认 off 或
> 只读，不得获得第二套执行/dirty/undo 权威；
> (5) 任何第二执行器、EDE 执行路径、DAG 拓扑重排均不批准。
>
> 本决定只冻结架构方向与边界，不授权实现、不冻结 RPC/schema、不启用任何
> 产品行为。

- **决定主体**：Owner/ARB。
- **条件/前置**：
  - D-02 A、D-03 A、D-05 A 已在
    `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` 记录；
  - 明确 `ExecutionPlan`/`planDigest` 的契约归属（shared 契约 vs 私有执行内部），
    不得把私有形状泄漏为跨仓事实源；
  - 与 DQ-14/DQ-16、S2 AIRRs 的依赖关系登记。
- **批准后的文档动作（不写功能代码）**：
  - 在 ADR-MAP-08/相关 AIRR 登记“单一 evaluator/EDE/DAG”边界与 known-red；
  - 在冻结包/本草案记录决定，建立独立决定记录；
  - 如需调整规范表述，另立 supersede/修订记录，不批量改写历史。
- **明确不授权**：不实现 evaluator/geometry-service；不接 RPC；不启用
  preview/undo；不关闭任何 Gate 或 C5 条件。

**签字（空白，不得预填）**

| 主体 | 决定（同意/拒绝/条件批准/暂缓） | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |

---

### D-FZ-02 历史树 DTO 与历史编辑

**拟议决定（未批准）**

> 批准 FZ-02 采用推荐解 A：
> (1) `HistoryRow` 是唯一树事实；`FeatureTreeEntry` 仅作为 legacy read
> adapter/兼容投影，不再新增字段语义；
> (2) `historyPosition` 是语义执行序，`treeIndex` 只做显示投影；
> `rowId` 是不透明文档作用域身份，不得由位置/数组下标/`FeatureTreeEntry.id`
> 或 `ECInstanceId` 派生；
> (3) 首切片 rowKind 为 feature/sketch/plane/variable；其余 5 类显式 deferred，
> 不静默丢弃；
> (4) 历史编辑按 S2-03 方向：任意合法 insert、delete 有消费者默认拒收/显式
> cascade、reorder 依赖仍向后、rollback cursor/Final/paused 语义；
> (5) suppression/fault/pending/rollback-clipped 的状态优先级冻结为
> `rollback-clipped > suppressed > faulted > pending > active`；
> (6) 旧 `orderKey` 仅在唯一全序时映射到 `historyPosition`；否则
> `legacy-unresolved` + 显式重排/重选，禁止静默猜测；
> (7) 不新增第二棵树、第二套 ports 或第二套执行顺序。
>
> 本决定不批准具体 RPC 形状、不启用产品树编辑、不删除 v1 路径。

- **决定主体**：Owner/ARB/CCB（Owner/ARB 定语义，CCB 定 DTO/版本）。
- **条件/前置**：
  - S2-01、S2-03、S2-04 AIRR 当前为 Draft/Pending，须由 Owner 另行批准；
  - 树读取 DTO/RPC additive 方案须 CCB 批准并登记版本；
  - 旧 `FeatureTreeEntry`/`orderKey` 兼容窗口写入冻结矩阵；
  - 与 FZ-01 的 evaluator 执行顺序一致。
- **批准后的文档动作（不写功能代码）**：
  - 更新 `INTERFACE-FREEZE-MATRIX.md` 的 additive 读面/版本条目（提案）；
  - 在 ADR-MAP-08/S2 AIRRs 登记 `historyPosition`/`treeIndex`/rowKind 语义；
  - 建立 `FeatureTreeEntry`→`HistoryTreeRowV1` 兼容矩阵（文档）；
  - 记录 deferred rowKind 的上线顺序。
- **明确不授权**：不实现 insert/delete/reorder/rollback/Final/paused；
  不接 RPC/UI；不把 S2 internal schema 导出；不产品启用。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |
| CCB |  |  |  |  |

---

### D-FZ-03 Ports / 多输出 / outputRevision

**拟议决定（未批准）**

> 批准 FZ-03 采用推荐解 A：
> (1) D-R5 范围先做两个垂直切片：Split 双侧、Mirror new-body；F-14 全量后置；
> (2) 单输出读时合成 legacy `main`；多输出必须显式声明每个 output port，
> 允许零个或一个 `main`；零 `main` 不等于默认输出；
> (3) `OutputRef`/`BodyId`/`PartId` 采用 D-08 B 的 canonical 类型 + 显式包装；
> `outputRevision` 是 revision pin，不参与身份比较；数组下标/ECInstanceId/
> body 序号永远不是身份；
> (4) 每端口独立 cache/writeback；单生产者；非 active 端口不得暴露 valid
> output；禁止隐藏 cache 读；
> (5) X-33：先批准 FeaturePort/OutputRevision schema ADR 与迁移窗口，再迁移
> interim `DocumentIdentity.jsonProperties`；迁移前不宣称严格 FeaturePort/
> 多 output port 完成；
> (6) 不新增第二套 ports/输出事实源。
>
> 本决定不批准具体 Split/Mirror 执行实现、不启用多输出、不改变现有产品默认。

- **决定主体**：Owner/ARB（范围/身份）；CCB（X-33 schema/版本）。
- **条件/前置**：
  - DQ-14（D-R5 范围）与 DQ-26（X-33 FeaturePort schema ADR）作出决定；
  - S2-02 AIRR 由 Owner 另行批准（当前 Draft/Pending）；
  - `OutputRef`/`BodyId`/`PartId`/`outputRevision` 的 canonical 形状写入
    冻结矩阵；
  - X-33 迁移写 id-map/回读/回滚 fixture 计划。
- **批准后的文档动作（不写功能代码）**：
  - 建立 FeaturePort/OutputRevision schema ADR 草案；
  - 更新端口/输出契约文档与旧单输出兼容矩阵；
  - 登记 Split/Mirror 两个切片的证据门（不是实现授权）。
- **明确不授权**：不实现 Split 双侧/Mirror new-body；不做 F-14 全量；
  不迁移 X-33 interim；不启用多输出。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |
| CCB |  |  |  |  |

---

### D-FZ-06 Preview=commit / Undo Group / 事务

**拟议决定（未批准）**

> 批准 FZ-06 采用推荐解 A：
> (1) preview 与 commit 共享同一 validate→plan，返回同一 canonical
> `planDigest`；preview 零副作用；commit 携带 expected digest，stale/不同 plan
> 在执行前拒绝并零写；
> (2) 用户可见 undo 权威唯一为 operation group/CommandJournal；native
> `BriefcaseTxns` 降为物理事务通道；一组可含多个物理事务，但一次用户动作
> 恰好一个 undo 项；
> (3) FeatureOp/草图 v2/直改/树操作/变量共享同一组语义；失败/取消零变更、
> 无半成功、无孤儿输出；
> (4) opId/baseRevision/groupId/actor/idempotency/receipt 进入 additive 命令
> 信封；重试不得重复插入/输出；
> (5) push/autosave 边界显式（forward-revert 或 re-anchor），禁止静默破坏
> undo；X-15 登记并按期关闭；
> (6) preview/Final/内部迁移/rebuild 不进用户 undo；undo 恢复 ID/输出/状态；
> (7) one-undo 当前保持 off；在 output enforce 的产品启用批次默认 on。
>
> 本决定不批准具体 RPC 字段/默认值启用、不改变产品行为。

- **决定主体**：Owner（方向/默认时点）+ CCB（契约/版本）。
- **条件/前置**：
  - DQ-03（one-undo 默认时点）与 DQ-16（S2-05/06 AIRR）作出决定；
  - S2-05/06 AIRR 由 Owner 另行批准（当前 Draft/Pending）；
  - X-15 有正式口径；CommandJournal 持久权威边界登记；
  - 与 FZ-01/FZ-02/FZ-07 的事务/undo 语义一致。
- **批准后的文档动作（不写功能代码）**：
  - 建立 FeatureOp envelope/planDigest/receipt additive 契约提案；
  - 更新 ADR-MAP-09 的 implementation boundary/known-red；
  - 登记 one-undo 启用时点与回滚开关（文档，不翻 flag）。
- **明确不授权**：不实现 preview/commit/undo 组；不启用 one-undo；不接
  CommandJournal/OpLog 产品路径；不改变自动保存/push 行为。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| CCB |  |  |  |  |

---

### D-FZ-04 拓扑身份 / RegionRef / 修复

**拟议决定（未批准）**

> 批准 FZ-04 / DQ-33 采用选项 E（混合）：
> (1) 默认保持 fail-closed（A）；先做显式修复/重选 UX（C+）；
> (2) 身份为 `(scope, sketchId, regionId)` 的 ID-first 唯一命中；
> `signature` 仅做 ID 命中后的 matcher；禁止 area/index/centroid/nearest/
> ordinal 候选搜索与静默 retarget；
> (3) 形成单一 canonical resolver 顺序与 `designHash`/`sketchRevision` 语义；
> 在统一前不得让多个 matcher 各自解释同一字段；
> (4) C+：稳定 stale 原因、身份预检、每特征一次 `updateParams`、缺失/歧义
> 必须用户显式处理；ref 集改变必须显式；一次修复一组 undo；失败/取消零写；
> (5) B0/B1 自动 re-pin 后置：仅在 CCB 批准、独立版本/flag、全部身份条件
> 满足时允许；缺失/歧义/lineage 不唯一一律 fail-closed；
> (6) last-healthy 几何仅显示，不作为 current output/下游输入；测量/导出/BOM
> 策略由 Owner 另定；
> (7) 不改变 `RegionRefV2` 身份 DTO 为自动可选；不做 relation-owned binding
> （Option D）。
>
> 本决定不授权实现 C+ 修复、不启用自动 re-pin、不改变 pin 语义。

- **决定主体**：Owner/ARB（策略/身份）；CCB（契约/版本/错误码）。
- **条件/前置**：
  - DQ-33 作出决定；C+ AIRR 由 Owner 另行批准（当前 Draft/Pending）；
  - DQ-06/13 的 Region 身份/lineage 结果作为输入；
  - canonical resolver 顺序与 `designHash`/`sketchRevision` 语义写入
    shared/ADR/冻结矩阵；
  - `updateParams` base pin 是否需要另立 additive 字段由 CCB 决定。
- **批准后的文档动作（不写功能代码）**：
  - 统一 resolver 语义文档；建立 C+ 修复 AIRR 的批准流程；
  - 登记 B0/B1 的 CCB/flag/版本条件；
  - 记录 last-healthy 显示/消费/导出策略的 Owner 决定。
- **明确不授权**：不实现 C+ UI；不实现自动 re-pin；不迁移 refs；不改变
  designHash/sketchRevision 的运行时语义；不启用 v2 特征编辑。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |
| CCB |  |  |  |  |

---

### D-FZ-07 特征编辑 / 重建 / Fault / 修复生命周期

**拟议决定（未批准）**

> 批准 FZ-07 采用推荐解 A：
> (1) 创建/编辑同构；结构键编辑只读，除非契约明确允许；
> (2) 编辑=一次 FeatureOp（`updateParams`）=一组 undo；失败/取消零写；
> 成功推进 revision/paramsDigest；stale base 拒绝；
> (3) 持久 `faulted` 状态 + 稳定原因码；faulted 行保留 params；
> last-healthy 仅显示、不得作为 current output/下游输入；
> (4) C+ 修复先行；自动 re-pin B0/B1 后置 CCB/flag；缺失/歧义 fail-closed；
> 禁止静默删除/吸收 Region；
> (5) edit-to-creation/Final/paused 作为 FZ-02 历史编辑的一部分统一设计，
> 不另造第二套 cursor/状态；
> (6) 不改变现有 v2 feature edit fail-closed 行为，直到独立 AIRR/实现完成。
>
> 本决定不授权实现 v2 特征编辑/修复正路径、不启用 fault/repair UI。

- **决定主体**：Owner/ARB。
- **条件/前置**：
  - C+ AIRR 由 Owner 另行批准；DQ-33 作出决定；
  - S2-04 状态 schema 接入方案批准；
  - 特征编辑/修复的 FeatureOp 信封、base pin、fault 状态、last-healthy
    策略写入契约；
  - 与 FZ-02/FZ-06 统一。
- **批准后的文档动作（不写功能代码）**：
  - 建立特征编辑/修复 AIRR 批准路径（C+ 已备）；
  - 登记 fault/last-healthy/结构键只读边界；
  - 记录 edit-to-creation/Final/paused 归入 FZ-02。
- **明确不授权**：不实现 create/edit 对话框改造；不实现修复入口；
  不启用 fault UI；不改变 v2 edit fail-closed。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |

---

### D-FZ-05 Feature Manifest / 参数 Schema / 表单 / 命令投影

**拟议决定（未批准）**

> 批准 FZ-05 采用推荐解 A：
> (1) 单一 UI 元数据链：`PartStudioInterfaceRegistry`（authoring）→ versioned
> Feature Manifest → `FeatureDefinition`/`FieldSpec` → UI descriptor/form model；
> UI 只读，不手写第二套字段/默认/禁用/校验；
> (2) form model 走 build-time 生成 + shared 导出/可校验 artifact；legacy
> `getFeatureFormModel` 冻结，不再新增消费方；新读面走 additive read RPC；
> (3) 每类型 `paramVersion > 0` 必须绑定该类型 live 默认/条件证据 + 契约提升 +
> CCB；在此之前只允许 shadow/test-only form model，不得用占位 schema 生成
> 产品默认值/禁用态；
> (4) 命令/能力/Agent 共用同一 commandId/toolId；gated 能力诚实投影；
> (5) 结构键编辑只读；修复入口按 FZ-04；创建/编辑同构，预览/提交共享 plan；
> (6) 不新增第二套表单/dialog 状态机；现有手写对话框冻结，不再扩展。
>
> 本决定不批准具体字段/默认值、不启用 manifest-driven 产品表单、不改变 1.90。

- **决定主体**：Owner/ARB/CCB。
- **条件/前置**：
  - DQ-18（S5-04 additive RPC）与 DQ-19（S5-08/S7 UI）作出决定；
  - S7 ADR 由 Owner/ARB 批准；S7-CCB-01..09 逐条答复；
  - 21 类型 `paramVersion > 0` 的分批计划与 live 证据门写入文档；
  - additive 字段进入 1.91（1.90 冻结后不得私扩）。
- **批准后的文档动作（不写功能代码）**：
  - 建立 S5-04 additive DTO/读面契约提案；
  - 建立 21 类型 `paramVersion`/formSchema 分批表（文档）；
  - 记录 legacy `getFeatureFormModel` 冻结与手写对话框不扩展。
- **明确不授权**：不实现 manifest-driven 表单；不生成产品默认值/禁用态；
  不接 S5-04/S7 RPC；不删除现有手写对话框。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |
| CCB |  |  |  |  |

---

### D-FZ-08 数据 / 版本 / 会话边界

**拟议决定（未批准）**

> 批准 FZ-08 采用推荐解 A：
> (1) BIS/iModel + `params` 是事实源；HistoryRow/ports/refs 是持久投影/身份，
> 几何/cache 是派生；不双持久化同一语义；
> (2) checkpoint/version 绑定 history rows/ports/journal high-water；Named
> Version 绑定真实 checkpoint；不可变 changeset 父链/校验和；回读验证；
> (3) 单写者先实现；多用户/多 session 之前必须完成 per-session IPC/briefcase/
> Editor/undo 与 server-authoritative 所有权；不得先承诺协作；
> (4) 迁移显式、可回滚、可分类；不可映射走 recreate-only/X-30；备份/HITL/
> 失败零写；不批量改写旧文档；
> (5) 读 API 零 rebuild/零写；冷开/缓存失效确定；last-healthy 只显示；
> (6) EDE 仅存储/通知；journal 是命令/审计权威；native tx 是物理通道；
> (7) 不新增第二版本/undo/历史权威。
>
> 本决定不授权实现 checkpoint/version/多用户/迁移，不改变 v1 默认。

- **决定主体**：Owner/ARB/CCB（可分批）。
- **条件/前置**：
  - R-DATA-02/03/04 的决策与证据计划；
  - DQ-20/21 的 C4/C5 HITL/备份/回滚政策；
  - BIS/params/history 持久化形状的 ADR/契约评审；
  - 不得在 FZ-08 退出前宣称 checkpoint/version/多用户/HA/DR。
- **批准后的文档动作（不写功能代码）**：
  - 建立持久化/版本/会话边界 ADR 草案；
  - 登记迁移/回滚/双读窗口；
  - 记录读路径零 rebuild/零写验收。
- **明确不授权**：不实现 checkpoint/version；不做多用户/会话隔离；不迁移
  真实数据；不改变 v1 默认；不宣称 HA/DR。

**签字（空白）**

| 主体 | 决定 | 条件 | 日期 | 记录文件 |
|---|---|---|---|---|
| Owner |  |  |  |  |
| ARB |  |  |  |  |
| CCB |  |  |  |  |

---

## 3. 批准后的最小文档动作（仍不写功能代码）

若 AF-0.1 四项按推荐解批准，下一步只做文档/契约提案，不做实现：

1. 为 D-FZ-01/02/03/06 各建独立决定记录（Owner/ARB/CCB 签字页），引用本
   草案与冻结包；不得在本草案上补签。
2. 建立 `AF-1` 契约冻结清单：
   - `ExecutionPlan`/`planDigest` 的契约归属；
   - `HistoryTreeRowV1` 读面与 `FeatureTreeEntry` 兼容矩阵；
   - ports/outputRevision 与 X-33 迁移窗口；
   - FeatureOp envelope/planDigest/receipt/undo group；
   - 1.90 冻结后只进 1.91 的版本列车规则。
3. 更新 `INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md`、能力账本口径（只做
   机械一致性，不伪造 full）。
4. 仍不实现、不启用、不宣称 1:1/产品可用；AF-2 垂直切片须另行开工授权。

---

## 4. 评审检查表

- [ ] 是否确认每项只有**一个权威**，没有第二执行器/树/ports/undo/表单？
- [ ] 是否明确 **historyPosition vs treeIndex vs orderKey** 的分离？
- [ ] 是否明确 **ID-first + signature matcher + fail-closed**，禁止静默 retarget？
- [ ] 是否明确 **单输出 `main` / 多输出显式 ports / outputRevision** 的语义？
- [ ] 是否明确 **manifest→definition→form/command** 单一来源，UI 不手写？
- [ ] 是否明确 **preview=commit / 一组一 undo / 失败零写**？
- [ ] 是否明确 **legacy 兼容窗口**（旧客户端/旧文档/旧树/旧单输出）？
- [ ] 是否明确 **版本/CCB/双端发布**（1.90 冻结后一律 1.91）？
- [ ] 是否明确 **默认 off/逐族启用/回滚开关**，未把默认 off 当完成？
- [ ] 是否保持 **Gate 不变**（G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
      Stage 1 未启动、无 release）？
- [ ] 是否没有把本草案的“拟议”读成任何主体的同意？

---

## 5. 空白签字汇总（不得预填）

> 仅为未来会议记录提供格式；当前无任何签字、无任何同意。正式签字必须落在
> 独立 Owner 决定记录 / ARB 签字页 / CCB 记录 / Legal 意见。

| 决议 | 决定（同意/拒绝/条件批准/拆分/暂缓） | 条件 | 签字主体 | 日期 | 记录文件 |
|---|---|---|---|---|---|
| D-FZ-01 |  |  | Owner/ARB |  |  |
| D-FZ-02 |  |  | Owner/ARB/CCB |  |  |
| D-FZ-03 |  |  | Owner/ARB/CCB |  |  |
| D-FZ-04 |  |  | Owner/ARB/CCB |  |  |
| D-FZ-05 |  |  | Owner/ARB/CCB |  |  |
| D-FZ-06 |  |  | Owner/CCB |  |  |
| D-FZ-07 |  |  | Owner/ARB |  |  |
| D-FZ-08 |  |  | Owner/ARB/CCB |  |  |

---

## 6. 不宣称

- 本文件不是批准、签字、CCB/ARB 记录、AIRR/ADR 裁决、实现授权或证据。
- 不宣称任何 D-FZ 项已决/已冻结/已实现；不宣称任何推荐已成为决定。
- 不宣称任何 R-任务已解锁/完成；不宣称任何能力 full/1:1/产品启用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
