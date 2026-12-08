# ADR-MAP-21 — Sketch v2 持久化核心（设计事实、revision/journal、事务写）

> **状态：Owner-acting ARB sign-off 2026-12-08; default-off implementation authorized; not frozen/not released.**
> （Owner 兼任 ARB 签核（非独立 ARB）；产品写/Web/RPC 启用仍为独立门。）
> （中文：提议供 ARB 评审；Owner 已于 2026-12-07 批准方向（D-2026-12-07-01 §1，S-01..S-08）；
> 未冻结、未实现。公共 RPC/DTO、Web、真栈、solver worker、output/receipt 与发布均未实现。）
> **Owner rulings recorded 2026-12-07; updated design below; coding still requires ARB review and the listed tests.**
> （Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-02..RT-05；
> RT-01 的 P0-04 授权按该记录 §0 红队阻断与 §1 方向批准约束，并由更新后本 ADR 的 ARB 评审
> 决定；红队 findings 的逐项处置见 §9。§8 的私有 StandaloneDb 切片是 **uncommitted
> prototype**，不是批准实现、不是完成证据；在产品禁用门解除前不得引用。）
> 日期：2026-12-07
> 依据：
> - `AG1-OWNER-DECISIONS-2026-12-07.md` §1（S-01..S-08）
> - `SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`（Design DRAFT；Owner scoped 批准）
> - `AG1-DRAFT-REDTEAM-2026-12-07.md`（C05/C06/C08/H01/H02/H08/M05/M06/M11/L01）
> - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` §3.4/§4/§5/§10
> - `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（B0-OD-01；1.0.4 additive）
> - `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`（`SketchDesign` 布局）
> - 公开 shared 契约：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`、
>   `.../modeling/identity-v2.ts`、`.../rpc/LubanFeatureRpcInterface.ts`
> - 私有 modeling-server 现有 M3/Naming 切片（类别级）：`SketchDesign`/`Sketch` 行标记、
>   `SketchV2Migration`（StandaloneDb-only）、`NamingService`/`NamingLedger`、`OpLogEntry`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release。**
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
>
> **2026-12-08 修订（D-2026-12-08-04）**：新增 §D-21.13 共享顶点身份
> （additive `sharedOwners`；旧单 owner 设计不变；merge 是编辑而非迁移）；
> 不改变 D-21.1..D-21.12、S-01..S-08、默认 off 或任何 Gate/Stage。
>
> **2026-12-08 增补（D-2026-12-08-06，§10）**：Owner 批准公共 **shared-only** RPC 契约
> 切片——`LubanFeatureRpcInterface` additive `getSketchDesign`/`applySketchEdit`、
> `FeatureOpResult.sketch`（sketchRevision/designHash/idMap）、严格 v2 DTO/validator，
> `interfaceVersion` 1.88.0 → **1.89.0**（与 Q-7 `resolveQuerySpec` 同一版本列车）。
> 本增补只交付 shared 契约/冻结/bundle；**没有** backend handler、Web、真栈、产品写路径
> 或 release；公共方法默认 off，启用仍由 release owner/独立门控制。D-21.11 的“内部切片
> 不改 shared”结论被本条**仅就 shared 契约**取代，其余不变。

---

## 1. 背景与问题

v2 草图已具备（a）shared 严格 `SketchDefinitionV2` 契约与 parser、
（b）1.0.4 additive BIS 面（`SketchDesign` aspect + `Sketch` 行级标记）、
（c）StandaloneDb-only 迁移切片。但没有**设计写路径**：
legacy `updateSketch` 仍按旧 params/solved 写回，不能写 `SketchDesign`；
也没有 v2 设计读、批量编辑、revision/journal、stale-base 与失败零写语义。

红队指出两个单行道：
- **C06**：`sketchRevision` 若同时承诺单调又被 `BriefcaseTxns` undo 回退，旧 `baseRevision`
  会在 undo 后复活。
- **C08**：`designHash = sha256(canonicalJson(SketchDefinitionV2))` 已批准，但现有
  shared 读面 validator 只检查“非空字符串”，implement 必须自己收紧。

本 ADR 记录 Owner 已批准方向下的**最小持久化核心**：设计事实、revision/journal、
求解事务边界、批量编辑原子性、迁移/dual-read、失败/回滚与测试矩阵。它不打开 RPC/UI。

Owner 2026-12-07 追加裁决（`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06）
进一步要求：ADR-MAP-09 `CommandJournal` 是唯一 journal/undo/序号权威（sketch OpLog 只是
投影/消费者）；删除 sketch 服务级 undo/redo；v2 草图无有效 `SketchOutput` 时下游硬性
返回 `sketch/output-unavailable`；迁移哈希版本化并保留 `nominalSource`。本文以下按这些
裁决改写，任何实现仍须 ARB 评审更新后的本 ADR。

### 1.1 Owner-approved direction 与 ADR 实现选择（RT-28）

| 类别 | 内容 |
|---|---|
| Owner 已批准（D-2026-12-07-01 §1） | S-01 下游阻断；S-02 内容 revision + 单调 journal/op sequence（D-2026-12-07-06 明确由 ADR-MAP-09 `CommandJournal` 承载，sketch 仅投影）；S-03 事务外求解；S-04 `nominalSource` + SHA-256；S-05 `replaceSketchDesign` 受限；S-06 `designHash` 格式；S-07 greenfield + externalRefs 只读；S-08 首切片实体。 |
| Owner 2026-12-07 追加裁决（D-2026-12-07-06） | RT-02 单一 CommandJournal；RT-03 删除服务级 undo/redo；RT-04 `sketch/output-unavailable` 硬下游门；RT-05 版本化迁移哈希。 |
| ADR 实现选择（需 ARB 评审，不在 Owner 记录中预先批准） | `SketchDesignSolverPort` 具体形状；journal projection payload schema；internal stable codes；greenfield 创建入口形态（Owner 明确仍 open）；测试 double；per-sketch revision 作用域（+1 为 Owner 指导）。 |

> 本 ADR 不把“Owner 批准方向”当作实现授权；上述实现选择必须由 ARB 在更新后的 ADR 中确认。

---

## 2. 决策（Owner approved direction 的落地）

### D-21.1 单一设计权威（S-01/S-06，P0-06）

- 同一草图只能有 **legacy `Sketch.params`（v1，只读）** 或 **`LubanCAD.SketchDesign`（v2）**
  之一作为设计事实。不得双存、不得互相覆写。
- v2 行：`Sketch.paramsVersion=2`；`SketchDesign` 必须唯一；行标记与 aspect/definition
  的 `sketchId/paramsVersion/sketchRevision/designHash` 必须一致。
- `Sketch.params`（迁移行）保留**原字节**，作为只读 `legacySolvedSnapshot`；v2 设计不写回
  legacy params。
- greenfield v2（无 migration 证据）只在 legacy params **为空**（无 entities/constraints）
  时合法；legacy params 非空但无 migration 证据 => `sketch/migration-required`（fail-closed）。
- `paramsVersion>2` => `PARAMS_VERSION_UNSUPPORTED`，零写、不降级、不猜。

### D-21.2 设计事实与派生边界

- `SketchDesign` 只存 `SketchDefinitionV2`（名义参数、持久 ID、约束、externalRefs、
  migration 元数据）。solved 坐标、region 数组/area/index、kernel/EC 句柄、worker 状态
  一律不得进入设计 JSON（shared parser 已是权威拒绝点）。
- 设计 JSON 必须以 shared `sketchCanonicalJson` 规范化后存储；读取时重算并逐字节比对。
- `designHash = "sha256:" + sha256(sketchCanonicalJson(SketchDefinitionV2))`；实现必须用
  **严格 validator** `^sha256:[0-9a-f]{64}$`，并重算比对（C08/S-06）。行标记与 aspect
  必须一致。
- `planeJson`/`unitSystemJson` 是 `definitionJson` 的投影：读取时要求与
  `canonicalJson(definition.plane/unitSystem)` 完全一致（M05）。
- `SketchDesign` 无独立 `sketchId` 列；`sketchId` 由 `definitionJson.sketchId` 承载，
  行标记 `Sketch.sketchId` 必须与之相等（M06）。

### D-21.3 身份与 externalRefs（S-07）

- 新实体/顶点/约束的稳定 ID 只由 NamingService 在**写事务内**分配；客户端/编辑批次使用
  不持久的 `draftKey`。同一批次内 `createConstraint` 可引用 `draftEntity/draftVertex`；
  跨批次必须用 stable ID。
- 服务端返回 `idMap`（draftKey → stableId）。客户端不得铸造 `lbid_`。
- 首切片实体：`point/line/circle/arc/fitSpline`。其他 kind（ellipse/ellipticalArc/bezier/
  regularPolygon/rectangle/text/image/polyline）=> `sketch/entity-kind-unsupported` 零写。
- **externalRefs 只读/空（B-15-11 前）**：编辑批次不得新增/修改/删除 externalRefs，
  不得创建 projected/imported 实体或 external binding。违反 => 稳定码零写。
- 删除实体：被任何约束/外部实体映射引用时拒绝（`sketch/entity-in-use`）；首切片不提供
  隐式级联。删除约束显式 `deleteConstraint`。
- **共享顶点（D-2026-12-08-04）**：一个 `SketchVertexId` 可由多个 entity 共用；不得为
  每个 owner 铸造新 vertex ID，也不得用几何重合代替同一 ID。ownership/role 写入
  additive `sharedOwners`（§D-21.13）；NamingService 仍只分配该 vertex 的一次身份。

### D-21.4 内容 revision + 单一 CommandJournal 投影（S-02/RT-02/RT-03/RT-17/RT-27）

**内容 revision**（`Sketch.sketchRevision` + `SketchDesign.sketchRevision`）：

- 非负整数、opaque、**per-sketch 单调**；每次成功设计写分配
  `nextRevision = max(当前行 revision, 该 sketch 在 CommandJournal 中的 maxResultRevision) + 1`。
  `maxResultRevision` 必须按 `sketchId` 过滤，不得使用 document 全局值；因此正常序列
  **严格 +1**（Owner 指导“每次成功设计写 +1”）。失败/preview/solve 探针不推进；
  M3 迁移初始写 `1`。
- 多草图并发写互不影响 revision；不得出现跨 sketch 的跳号。

**Journal：唯一权威 = ADR-MAP-09 `CommandJournal`**（Owner D-2026-12-07-06 RT-02）：

- MS 的 `CommandJournal` 是唯一持久 journal/undo/序号权威；sketch 的 `OpLogEntry` 条目
  只是其**投影/消费者**，使用**同一 `journalSeq`**；不得存在第二 high-water、第二 undo
  游标或第二 append-only 序列。
- 每个成功设计写对应一个 committed `CommandJournal` 事件（由标准 FeatureOp/EditTxn 写
  路径产生）；投影记录只保存 `sketchId/sketchElementId/opId/journalSeq/operation/
  base pins/resultRevision/resultDesignHash/resultOutputEligible/solveStatus/
  baseDesignHash` 及 **delta/digest**（不逐事件存完整前后 canonical definition；需要快照
  时按 ADR-MAP-09 的 snapshot/compaction 规则）。
- **append-only 语义**：不修改历史事件；undo/redo 只追加新 `CommandJournal` 事件；不得用
  `undone=true`/`discarded` 的旧行突变作为权威。投影可由 journal 重建；若投影保留状态
  字段，它们是派生/可重建的，不是第二事实。
- **用户 undo/redo = `BriefcaseTxns`/标准工具**（Owner RT-03）：本 ADR **不提供**服务级
  undo/redo API；仅允许内部 replay/compensation 测试 helper，且不得暴露为产品入口。
  用户可见 undo 组由标准事务/journal 提供；不存在第二 undo 状态机。
- **stale-base 不可复活**：写请求必须同时满足 `baseRevision == 当前行 revision`、
  `baseDesignHash == 当前行 designHash`、`baseJournalSeq == CommandJournal` 的当前
  **document/workspace head**。
  任何新 committed 事件（含标准 undo/redo）推进 head；undo 之后旧 base 的 seq < head
  即拒绝。历史 revision/hash 即便被恢复，也不能让旧 base 重新生效。
- **原生 undo 与 journal**：`BriefcaseTxns` undo 不得回退/删除持久 `CommandJournal`
  序列；若实现发现原生 undo 会回滚投影行，J-02 的恢复规则必须重新投射/追加缺失事件。
  该交互由 ADR-MAP-09/J-02 定义；本 ADR 只消费，不定第二规则。push/rebase 同理：只追加/
  重锚，不复用序号。
- **retention/GC**：由 ADR-MAP-09/J-02 定义；本 ADR 不把完整设计快照作为每事件载荷，避免
  无界增长。未定义前不得宣称“append-only 已完成”。

### D-21.5 求解在用户事务之外（S-03/H01）

- 写路径固定为：**事务外**用 draftKey/dt 占位 ID 物化候选设计 → 严格 parse →
  构造 `SolverNeutralSketchIR` → 调用 solver port；**事务内只做 reparse/身份分配/
  一致性写**。事务内不得调用 worker/求解器。
- 本切片定义 seam `SketchDesignSolverPort`（输入 shared `SolverNeutralSketchIR`，
  输出 solve 结果字段），由服务包装为 shared `SketchSolveResult` 并用
  `validateSketchSolveResult` 校验（solvedHash/status/DOF 矩阵）。**没有生产 v2 solver
  worker 时默认 port = unavailable，写路径 fail-closed（`sketch/solver-unavailable`）；
  测试使用确定性 test double。不得把 legacy 同步求解器冒充 v2 生产能力。**
- 事务外求解使用占位 `lbid_` ID；事务内分配真实 ID 后重新 parse/写。
  真实 ID 变化不改变拓扑；solve receipt 与最终 `designHash` 的持久绑定**延后**到
  output/receipt 切片（本切片不写 `SketchSolveReceipt`/`SketchOutputRecord`）。
- 状态策略（S-04/设计指导）：`failed`/`overConstrained` => 设计零写，返回诊断；
  `underConstrained` => 写设计但 `outputEligible=false`；`solved` => 写设计。
  `outputEligible` 由 `validity.valid && status=="solved"` 推导，服务不得放宽。

### D-21.6 applySketchEdit 批次语义

- 批次有序、全有或全无；任一 op 失败 => 整批零写，错误含 `opIndex`/稳定 code。
- op 集合：`createEntity`、`updateEntity`、`deleteEntity`、`createConstraint`、
  `updateConstraintDimension`、`deleteConstraint`。
  - `updateEntity` 首切片只允许几何/顶点名义位置更新，顶点角色集合必须不变；
    kind 或顶点结构变化走 delete+create。
  - `createConstraint` 支持 catalog 中的手工约束与 dimension；`dimension` 必须带
    nominal/driving；Tolerance 适用性由 shared parser 权威校验。
  - driving 变化必须显式 op；求解器不得自动翻转 driving。
- 批次不得包含 solved 键、region/area/index、local int、`class:"reference"`、双形态
  binding、未批准 kind、externalRefs 变更。
- 服务端先对“当前设计 + 批次”物化候选，再以 shared `parseSketchDefinitionV2` 严格校验；
  parser 是设计语义的唯一权威。

### D-21.7 读路径（dual-read，只读）

- `readSketchDesign(sketchElementId)`：
  1. 格式门：`LubanCAD 1.0.4` + `SketchDesign` 类/关系 + 行标记列（pre-M3 1.0.4 =>
     `SCHEMA_PRE_M3_104_UNSUPPORTED`）。
  2. `paramsVersion` 缺省/1 => legacy `legacySolvedSnapshot`（只读，不含 v2 design）；
     2 => 唯一 `SketchDesign` + strict parse + designHash/planeJson/unitSystemJson/
     canonical JSON/row-aspect 一致性；>2 => `PARAMS_VERSION_UNSUPPORTED`。
  3. greenfield/migrated 分支：有 `migration` 证据时必须验证
     `sourceParamsHash == legacy snapshot hash`；无 migration 时仅允许空 legacy params。
  4. 返回 `sketchRevision/designHash/journalSeq`（CommandJournal head 的投影读数，
     非第二 high-water）；读不迁移、不分配、不写、
     不重建、不生成 region/output。

### D-21.8 迁移、版本化哈希与不降级（S-04/RT-05）

- 迁移仍由 M3 `SketchV2Migration`（StandaloneDb-only，显式 opt-in，单事务、幂等、
  失败零写）承担；本 ADR 不改其 **storage** 语义，但迁移哈希格式按下述版本化规则。
- **版本化迁移哈希**：`migration.sourceParamsHash` 格式为
  `legacy-params-v1:<sha256|fnv1a>:<hex>`。
  - **新迁移只写** `legacy-params-v1:sha256:<64 lowercase hex>`；SHA-256 覆盖 legacy
    params 的 canonical bytes。
  - **双读**：读取接受 `sha256` 与 `fnv1a` 两个算法标记；历史未带算法标记的
    `legacy-params-v1:<hex>` 按 **FNV-1a 64-bit** 解释（grandfathered），不得静默改写。
  - **保留名义值**：实体/顶点 `nominalSource:"legacySolvedSnapshot"` 必须保留
    （ADR-MAP-15 §4.5）；迁移/读/重迁移都不得丢失或改写。
  - **FNV 行重迁移/审计/回滚**：维护 CLI 可列出 FNV 行并重算 SHA-256；重迁移必须显式、
    幂等、单事务、报告 old→new hash；读路径**不得**读时静默 re-hash。回滚保留旧 hash
    与旧只读快照，不 downgrade 设计；审计记录 sketchId/old/new hash/source bytes digest。
  - **B0/P2 记录**：S-04 取代“FNV 算法不变”的旧实现口径；B0/P2 必须更新记录；新迁移
    不得再写 FNV。
- 迁移后：legacy params 原字节只读；`migration.sourceParamsHash` 绑定旧快照；旧 local int
  只进 LegacyNameMapping，不进入 v2 身份。
- 不支持降级：不把 v2 展开回旧 int/area/index；不删 schema/字段；旧 writer 对 v2 行
  fail-closed（现有 `updateSketchParams` 拒绝即证据）。
- 本切片的 v2 写路径**不是**产品迁移入口，也不替代 M3 verify/报告。

### D-21.9 事务、失败与回滚

- 一次 `applySketchEdit` = 一个 EditTxn（+ 一个 undo group 目标）；设计 aspect、行标记、
  Naming 记录、journal 条目在同一事务提交；失败 abandon 零写。
- 事务外已完成的 solve 不落任何持久证据；失败不产生 journal/receipt。
- 回滚策略：关闭写入口；保留 legacy reader 与 v2 只读；不做 schema downgrade；
  不删除已写 v2 记录。
- 写租约/ACL/审计由调用方边界提供；服务边界必须**断言**一个 capability/lease token
  （缺失/过期/actor 不匹配 -> 稳定码拒绝），并记录允许的调用方；不得只靠调用方自觉。
  负例测试覆盖 missing/expired lease 与未授权 actor（RT-26）。本服务切片不实现 RPC
  会话（见 D-21.11）。

### D-21.10 本切片不写 region/output、硬性下游门（S-01/RT-04）

- 不生成 `SketchOutput`/RegionId/`SketchOutputRecord`；不写 `SketchSolveReceipt`；P2 不
  提前生成 v2 output。
- **硬性下游门**：任何消费 `paramsVersion=2` 草图的 feature/evaluator/服务入口，在该草图
  没有**有效 v2 `SketchOutput`**（且 `outputEligible=true`）时，必须返回稳定码
  **`sketch/output-unavailable`** 并**零写**；不得读取 legacy `Sketch.params` 作为 fallback，
  不得部分求值。该门在 MS 的 FeatureOp resolver/evaluator 边界强制执行，不能只靠 UI。
- 测试要求：v2 设计无 output -> 下游 fail-closed + 零写；output 无效/不匹配 -> 同码；
  有效 output -> 才允许消费（output 切片落地前该分支标 Not run）。
- under 设计可保存但 `outputEligible=false`；下游同样视为无有效 output；UI/消费方不得
  显示“完全约束”。

### D-21.11 接口面：内部服务，无公共 RPC/DTO 变更

> **2026-12-08 增补（D-2026-12-08-06）**：公共 shared RPC 契约已由 §10 单独授权并交付
> （`getSketchDesign`/`applySketchEdit`/`FeatureOpResult.sketch`；1.89.0）。本节以下
> “本切片不改 shared”仅指 §1–§9 的**内部持久化切片**；backend handler、Web、真栈与
> 产品启用仍未实现、仍受独立门约束。

- 本切片不新增/修改 `LubanFeatureRpcInterface`、shared DTO、`FeatureOpResult`、
  `interfaceVersion` 或 `contract-freeze.json`。
- 未来公共面（另行 ADR + CCB + 配对发布）：
  `getSketchDesign(sketchId, partStudioId?)` 独立只读方法；
  `applySketchEdit` FeatureOp（base pins + ops + idMap 结果）；
  `createSketchV2` 创建入口；drag session。
  （2026-12-08：前两项的 **shared-only 契约**已由 D-2026-12-08-06 落地；`createSketchV2`
  与 drag session 仍未批准/未实现。）
- 本切片不接 web；`VITE_SKETCH_V2_MODE` 与写门留待 Web 启用 ADR。
- `replaceSketchDesign` 仅在维护 CLI/受控导入（HITL+ACL+审计+P0 例外）中允许；
  本切片**不实现**为产品 API。
- **shared validator/role 是公共 RPC 切片的硬交付**（RT-15/RT-16）：`v2-fields.ts` 的
  `designHash` 必须在同一 RPC/freeze PR 收紧为 `^sha256:[0-9a-f]{64}$` 并更新 X-31/
  `rpc-validator-freeze.json`；`SketchVertexRole` 的 canonical v2 union 裁定为
  `sketch-ir.ts` 严格联合，identity 域同名类型必须 alias/rename。共享冻结前，顶层导出
  不得当作 v2 角色契约。本切片不修改 shared，因此这些仍是**未交付的公共门**。

### D-21.12 Schema 与 payload 版本

- 不新增 EC schema/aspect/关系；journal 复用既有 `OpLogEntry`，revision/hash 复用既有
  `Sketch` 行标记与 `SketchDesign` 字段。
- “无 EC schema 变更”**不覆盖 payload 语义**（RT-35）：`OpLogEntry.payload` 的 sketch
  projection 必须带 `payloadSchemaVersion`、严格 unknown-key 行为与兼容规则；它是版本化
  stored contract，必须纳入待完成的私有 schema 评审。评审前不得宣称“schema 未变”即安全。
- 若未来需要独立 journal aspect、op sequence 列或 `SketchOutput` 新类，
  必须先有 schema ADR；本切片不预设。

### D-21.13 共享顶点身份（D-2026-12-08-04 修订）

Owner 2026-12-08 批准修订 ADR-MAP-05/15/21：允许跨实体共享/合并顶点身份，使
四线矩形与弧环按持久身份闭合。本条只落实该批准，不改变 D-21.1..D-21.12、
S-01..S-08、region/output 门或任何 Gate/Stage。

- **契约**：`SketchVertex.id` 仍是唯一身份；`ownerEntityId`/`role` 是
  lineage/root owner 与其 role；additive `sharedOwners`
  （`{entityId, role}`，按 entityId code-unit 严格升序、非空、无重复、不含
  root owner）记录其他 co-owner；单 owner 顶点必须省略。不得新增 alias 表、
  第二身份层或按坐标合并。
- **parser/validator**：v1 dual-read 与 v2 同规则（v2 要求 canonical `lbid_`）；
  owner ↔ `entity.vertexIds` 双向集合一致；重复 owner/role、非 canonical 顺序、
  未知 owner、空 `sharedOwners`、跨实体非法引用全部 fail-closed；binding 仍按
  `(entityId, vertexId, role)` 精确解析，shared vertex 的 role 按 entity 查表。
- **写入/编辑**：greenfield 第一次引用 shared vertex 时由 NamingService 分配一次
  `SketchVertexId`；后续实体只追加 co-owner/role，不再分配新 ID。merge/join 是
  普通 `applySketchEdit` 批次：同一 `EditTxn` 内 all-or-nothing 重写 surviving
  vertex 的 `sharedOwners`、相关 `entity.vertexIds` 与约束绑定；失败零写；
  无法唯一重映射或产生重复 `(entityId, role)` 时拒绝。
- **designHash/canonical**：`ownerEntityId`/`role`/`sharedOwners` 全部进入
  `sha256(canonicalJson(SketchDefinitionV2))`；`sharedOwners` 只有一种 canonical
  顺序。旧单 owner 行的 canonical JSON/designHash 逐字不变。
- **迁移/回滚**：不自动迁移或合并旧顶点；旧设计保持有效。回退 shared parser
  后，含 `sharedOwners` 的新行必须 fail-closed（未知键/非 owner 引用），不得
  strip、不得降级；旧设计不受影响；下游保持 `sketch/output-unavailable`。
- **求解/输出**：IR 可在多个 entity 中列同一 vertexId（各带 role），但 solver
  变量唯一；solved geometry/`SketchOutput.vertices` 每 vertex ID 一行（lineage
  owner/role），不复制几何。
- **测试门**：四线矩形/弧环按 shared ID 闭合；旧单 owner round-trip/designHash
  不变；重复/非 canonical ownership、跨实体非法引用、近重合不同 ID 均 fail-
  closed；assembler 不以坐标闭合。默认 off/产品启用仍受既有门约束。

---

## 3. 写校验顺序（实现权威顺序）

```text
1. 调用方边界：ACL/写租约/会话身份；服务边界断言 capability/lease token
   （缺失/过期/未授权 -> 稳定码零写；本切片不实现 RPC 会话）
2. 格式门：LubanCAD 1.0.4 + SketchDesign 类/关系 + Sketch 行标记列
3. 读当前行/aspect：唯一性、strict parse、designHash 重算、canonical JSON、
   plane/unit 投影、row-aspect 一致、greenfield/migrated 分支
4. base pins：baseRevision/baseDesignHash/baseJournalSeq == ADR-MAP-09 CommandJournal
   的当前 document/workspace head（stale 零写；不存在第二 high-water）
5. 批次结构：未知键/未知 op/unsupported kind/draftKey 重复或跨批次/
   externalRefs 变更/被引用删除 => 稳定 code 零写
6. 物化候选设计（占位 ID）+ shared strict parse
7. 构造 SolverNeutralSketchIR（strict parse）+ 事务外 solver port + 结果信封校验
8. failed/over => 零写返回诊断；under/solved 继续
9. 单个 EditTxn：重新校验 base/行/aspect（事务内重读）=> NamingService 分配新 ID =>
   真实 ID 物化 + strict reparse + designHash => 写 aspect + 行标记 + CommandJournal
   投影记录（同一 journalSeq，payloadSchemaVersion；一次提交；任何异常 abandon 零写）
10. 返回 revision/designHash/journalSeq/idMap/solve status/outputEligible
```

---

## 4. 测试矩阵（本切片）

| 组 | 用例 | 断言 |
|---|---|---|
| create | greenfield 空草图 -> v2 设计 | revision=1、唯一 aspect、无 migration、legacy params 原字节不变、CommandJournal 事件 1、投影 seq 相同 |
| update | 点/线/圆/弧/fitSpline + 约束/尺寸单批次 | 一次事务、idMap 完整、revision +1、CommandJournal seq 递增、读面可 strict parse |
| journal | sketch write + Q-7 token 对照 | sketch OpLog 只是 CommandJournal 投影；同一 journalSeq；无第二 high-water；Q-7 看到同一 seq（交叉测试） |
| revision | 多草图交替 create/edit | 每个 sketchRevision 各自 +1、无 document 全局跳号；失败/preview 不推进 |
| undo | 标准 BriefcaseTxns undo/redo | 用户 undo 只走标准事务；无服务级 undo/redo API；journal 只追加/重锚；一组 undo 仅一个用户可见单元（未接产品前标 Not run） |
| stale base | 旧 revision/hash/seq；undo 后旧 base | 稳定 stale code、零写、旧 base 不复活；seq < CommandJournal head 拒绝 |
| solver | solved/under/over/failed | over/failed 零写；under 写入且 outputEligible=false |
| S-01 downstream | v2 行无有效 SketchOutput；output 无效/不匹配 | 下游返回 `sketch/output-unavailable` 且零写；不得 legacy fallback；有效 output 分支在 output 切片前标 Not run |
| hash | canonical JSON + `sha256:<64hex>` | 非 canonical/篡改/格式错 => 读/写 fail-closed |
| migration hash | sha256/fnv1a/无算法标记 legacy；重迁移 | 双读；新迁移只写 sha256；无标记按 FNV 解释；`nominalSource` 保留；重迁移报告/审计/回滚幂等 |
| migration | 旧 legacy fixture + 二次 apply | 幂等、无降级、legacy 字节不变；服务可读可编辑 |
| greenfield | 无 migration 但 legacy params 非空 | `sketch/migration-required` 零写 |
| externalRefs | projected/external binding/变更尝试 | 稳定码拒绝；既有 externalRefs 不变 |
| unsupported | ellipse/text/image/bezier 等 | `sketch/entity-kind-unsupported` 零写 |
| lease/ACL | missing/expired lease；未授权 actor | 稳定码拒绝、零写；仅允许调用方 |
| cold reopen | 关闭再开 | ID/revision/hash/CommandJournal head 保持；可继续编辑 |
| dual-read | v1/v2/>2 | v1 只读快照；v2 设计；>2 拒收 |

证据级别：私有 modeling-server StandaloneDb/单元测试；**没有**真栈 e2e、RPC、UI、
solver worker、region/output 证据。本 ADR 不宣称 A8/A10/AT-12 或 Gate 状态变化。

---

## 5. 失败与回滚矩阵

| 失败 | 持久写 | 返回 |
|---|---|---|
| 格式不支持/pre-M3 1.0.4 | 0 | 稳定 code；只读/重建 |
| legacy 非空未迁移 | 0 | `sketch/migration-required` |
| v2 行 aspect 缺失/重复/不一致 | 0 | 稳定 code；不自动修复 |
| base 陈旧 | 0 | `sketch/base-stale`（revision/hash/CommandJournal head 维度） |
| 批次非法/绑定悬空/kind 不支持/externalRefs 变更 | 0 | 稳定 code + opIndex/path |
| solver failed/over | 0 | 诊断；设计不变 |
| solver 不可用 | 0 | `sketch/solver-unavailable` |
| 下游消费 v2 行无有效 SketchOutput | 0（不写设计） | `sketch/output-unavailable`；不 legacy fallback |
| 迁移哈希不匹配/算法未知 | 0 | 稳定 code；读时不得静默 re-hash；走重迁移 |
| Naming 分配/写事务失败 | 0（abandon） | 结构化错误 |
| 标准 undo 与 journal/投影不一致 | 0（由 J-02 重锚/重投射） | 稳定 code；不得回退/复用 seq |

回滚：关闭写入口、保留只读 reader；不回退 schema、不删除 v2 记录、不把 v2 展开为旧 int。

---

## 6. 明确延后 / 仍开放（需 Owner/ARB 后续决定）

1. **v2 solver worker 与 receipt 持久绑定**：本切片只有 seam + test double；生产
   `SketchSolveReceipt`/output/receipt 与 `designHash` 的绑定未实现。
2. **标准 undo 与 CommandJournal 集成**：服务级 undo/redo 已删除（Owner RT-03）；
   用户 undo 只走 `BriefcaseTxns`/标准工具。原生 undo 与持久 CommandJournal 的交互
   （是否回滚投影行、如何重锚/重投射）必须在 J-02/ADR-MAP-09 落地并验证；未验证前
   不得宣称完整 undo，也不得恢复服务级 undo。
3. **FeatureOp envelope / 幂等键**（B-15-06）：未实现；本切片不接受自动重试。
4. **v2 SketchOutput / RegionId / 下游消费**（S-01）：未实现，下游继续 fail-closed。
5. **externalRefs / 投影 / Use / Intersection**（B-15-11/AG3）：只读/空。
6. **公共 RPC/DTO**（`getSketchDesign`/`applySketchEdit`/`createSketchV2`）与 Web 启用：
   另行 ADR + CCB + 配对发布。**2026-12-08 更新**：`getSketchDesign`/`applySketchEdit` 的
   shared-only 契约/validator/freeze/bundle 已按 D-2026-12-08-06 落地（§10，1.89.0）；
   backend handler、Web 启用、`createSketchV2`、drag session 仍开放。公共方法默认 off。
7. **schema 评审**：私有 1.0.4 M3 类/行标记的正式 schema ADR/评审仍待；本切片不加字段。
8. **drag/inference/accept-as-driven**：X-05 关闭前不做；AT-12 Not Runnable。
9. **push/pull/rebase 对 journal/cache 的影响**（M11）：未做。
10. **迁移报告规模/legacy GC**（B-15-12/13）：未定。
11. **命名记录 `sketchRevision`/`recordRevision` 的逐写推进**：本切片为新增实体/顶点/
    约束分配新记录，但不更新 sketch 记录自身的 revision；读面/Query 的 expectedSketchRevision
    语义在 RPC/Query 切片前不启用。
12. **solve receipt 的 `designHash` 绑定**：事务外 solve 使用占位 ID 的候选设计（仅取
    状态）；最终设计哈希不同，receipt 绑定必须在 P3 输出/receipt 切片单独实现与验证。
13. **shared `SketchVertexRole` 同名导出歧义**（公开仓代码事实）：顶层
    `@luban-cad/shared` 的 `SketchVertexRole` 当前解析到 identity 域旧联合（无
    `"point"/"corner"`、含 `"handle"`），而 `sketch-ir` 的严格角色联合不同。本切片内部
    使用 sketch-ir 同形本地类型，不依赖歧义导出。该命名冲突须在 shared 接口冻结
    （INTERFACE-FREEZE-MATRIX/shared 版本）中裁决并加往返负例；在此之前不得把顶层
    `SketchVertexRole` 当作 v2 草图角色契约。ADR 裁决：canonical v2 union 为
    `sketch-ir.ts` 严格联合；identity 域同名类型必须 alias/rename（RT-16）。
14. **单一 CommandJournal 投影（J-02 前置）**：sketch 条目必须作为 ADR-MAP-09
    `CommandJournal` 的投影/消费者；J-02 未交付前本切片不得产品化。
15. **S-01 下游门**：`sketch/output-unavailable` 必须在 MS FeatureOp/evaluator 边界
    实现并有 fail-closed 测试；仅写 D-21.10 规则不构成完成。
16. **迁移哈希重迁移**：FNV 行的 SHA-256 重迁移/审计/回滚必须实现并演练；未演练前
    只允许双读，不得宣称迁移完成。
17. **shared designHash validator / SketchVertexRole**：公共 RPC 切片必须在同 PR 收紧
    validator 并裁决角色联合（X-31/freeze）；本切片不修改 shared。
    **2026-12-08 更新（已交付部分）**：公共契约切片已把 `v2-fields.ts` 的 `designHash`
    收紧为 `^sha256:[0-9a-f]{64}$` 并更新 `rpc-validator-freeze.json`（X-31）；v2 角色
    契约只使用 `sketch-ir.ts` 严格联合（顶层身份域同名类型的 alias/rename 仍开放）。
18. **journal projection payload schema**：`payloadSchemaVersion`、unknown-key 行为与
    兼容规则必须纳入私有 schema 评审（RT-35）。

---

## 7. 不宣称

- 不是 AIRR/ADR 冻结、不是接口冻结、不是 schema 冻结、不是发布或 Gate 证据。
- 不宣称 v2 草图产品写路径、RPC、Web UI、拖动、推断、solver worker、region/output、
  receipt、真栈 e2e 已实现。
- 不宣称 X-05/X-11/S-4/AT-12/NR-008/009/010/conic 关闭；A8/A10 不得 PASS。
- 不宣称服务级 undo/redo 可用（已按 Owner RT-03 删除）；
- 不宣称 `sketch/output-unavailable` 下游门已实现；
- 不宣称版本化迁移哈希/重迁移已实现；
- 不宣称本 ADR 已获 ARB 批准或私有原型可产品使用；
- 不宣称 libslvs/绳墨合规、on-prem、Onshape parity、G0/G1/G2/G3/Stage 1 或 release 变化。

---

## 8. 实现状态

- **Uncommitted private StandaloneDb prototype（2026-12-07，未 commit）**：私有
  modeling-server 工作树含 StandaloneDb-only 读、greenfield create、`applySketchEdit`
  批次、revision/journal 投影、solver seam 与 migration/cold-reopen 测试。它是
  **uncommitted private StandaloneDb prototype**，不是批准实现、不是完成证据，不得在
  公开仓引用为产品实现。
- **产品禁用门（blocked from product use）**：在以下 reconciliation 落地并经 ARB 评审
  更新后的本 ADR 前，该原型不得接 RPC/Web/真栈、不得合并、不得引用为完成证据：
  RT-02 单一 CommandJournal 投影；RT-03 删除服务级 undo/redo；RT-04
  `sketch/output-unavailable` 下游硬门；RT-05 版本化迁移哈希 + `nominalSource`；
  RT-01 P0-04 授权（本 ADR 修订 + ARB 评审）。
- **编码门**：任何进一步编码（含修复上述问题）必须等待更新后的本 ADR 经 ARB 评审并有
  对应 AIRR/冻结；原型不得作为默认决定或“已实现”证据。
- **公共状态一致（RT-34）**：公开 B0 状态仍准确地表示“无产品 v2 持久化”；本 ADR 不与之
  矛盾——上述切片仅为未提交私有 prototype，不是公开实现事实。
- 仍未实现/未宣称：公共 RPC/DTO、Web、drag、真实 v2 solver worker、solve receipt/
  `SketchOutput`/RegionId、下游消费、标准 undo 集成、共享 validator/角色联合、FNV 重迁移。
- 实现未改 EC schema（journal 复用 `OpLogEntry` payload，payload schema 版本仍须评审）；
  未 commit/push/release。
- 私有符号（如 `SketchDesignService`/`SketchV2Migration`/`NamingService`/`OpLogEntry`）
  仅为类别级引用，公开仓不可独立验证（RT-38）；不以符号名替代证据。
- 后续 PR 必须同批更新：`docs/README.md` 索引、`INTERFACE-FREEZE-MATRIX.md`
  （RPC/角色联合裁决时）、`EXCEPTIONS.md`（若产生例外）、能力账本。

---

## 9. 红队 finding 处置（Owner 2026-12-07 裁决后更新）

> Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-02..RT-05；
> RT-01 是该记录 §0 的红队阻断/P0-04 授权问题，按 §8 状态与 ARB 编码门处理。下表只记录
> 设计处置；不是 ARB 批准，不是实现/schema 冻结，不是产品授权。

| Finding | 处置 |
|---|---|
| RT-01 (Critical) | **Resolved by status correction + hard gate**：§8 改为 uncommitted prototype + 产品禁用门 + 编码门；不再声称已实现/已授权。 |
| RT-02 (Critical) | **Resolved by design**：§D-21.4 单一 ADR-MAP-09 `CommandJournal` 权威；sketch OpLog 只是投影/消费者，同一 `journalSeq`，无第二 high-water。 |
| RT-03 (Critical) | **Resolved by design**：§D-21.4 删除服务级 undo/redo；用户 undo 走 `BriefcaseTxns`/标准工具；仅内部 test helper。 |
| RT-04 (Critical) | **Resolved by design + required test**：§D-21.10 硬性 `sketch/output-unavailable` 下游门；§4 S-01 downstream 测试；实现前不得产品化。 |
| RT-05 (Critical) | **Resolved by design**：§D-21.8 `legacy-params-v1:<sha256\|fnv1a>:<hex>` 双读、新迁移只写 SHA-256、`nominalSource` 保留、FNV 重迁移/审计/回滚。 |
| RT-15 (High) | **Explicitly deferred to public RPC slice**：shared `designHash` validator 收紧 + X-31/freeze 同 PR；本切片不修改 shared。 |
| RT-16 (High) | **Adjudicated / deferred to shared freeze**：canonical v2 union = `sketch-ir.ts` 严格联合；identity 同名类型 alias/rename；top-level 导出在冻结前不是契约。 |
| RT-17 (High) | **Resolved by design**：§D-21.4 append-only 事件、不突变旧行、delta/digest、retention/GC 归 ADR-MAP-09/J-02。 |
| RT-26 (Medium) | **Resolved by design + test**：§D-21.9 服务边界 capability/lease 断言 + lease/ACL 负例。 |
| RT-27 (Medium) | **Resolved by design**：§D-21.4 per-sketch revision，`maxResultRevision` 按 sketchId 过滤，正常 +1；多草图测试。 |
| RT-28 (Medium) | **Resolved by separation**：§1.1 区分 Owner-approved direction、追加裁决与 ADR 实现选择；greenfield entry 仍 open。 |
| RT-34 (Medium) | **Resolved**：§8 明确 public B0 状态一致、原型非公开实现。 |
| RT-35 (Medium) | **Deferred to private schema review**：§D-21.12 payloadSchemaVersion/unknown-key；不得以“无 EC schema 变更”覆盖 payload 语义。 |
| RT-38 (Low) | **Resolved**：§8 标注私有符号不可独立验证，仅类别级。 |

---

## 10. 公共 RPC 契约切片（D-2026-12-08-06 增补；shared-only）

> 状态：**Owner-acting ARB sign-off 2026-12-08；default-off contract slice；not released。**
> Owner 决定：`AG1-OWNER-DECISIONS-2026-12-07.md` §12 D-2026-12-08-06。本条只记录
> **shared 公共契约**的落地事实；不是 backend/Web 实现、不是产品启用、不是发布/Gate 证据。

### 10.1 方法与版本

| 项 | 落地 |
|---|---|
| 读方法 | `LubanFeatureRpcInterface.getSketchDesign(iModelKey, sketchId, partStudioId?)` → `SketchDesignReadResultV2`；只读、零写，不降级 legacy。 |
| 写方法 | `LubanFeatureRpcInterface.applySketchEdit(iModelKey, request, sessionId, partStudioId?)` → `SketchEditResultV2`；有序 all-or-nothing 批次；一次调用=一个 EditTxn/undo group 目标。 |
| FeatureOp 结果 | `FeatureOpResult.ok` 增 optional `sketch: SketchFeatureOpResultV2`（`sketchRevision`/`designHash`/optional `idMap`）；失败分支不变。 |
| 版本 | `interfaceVersion` **1.88.0 → 1.89.0**（additive minor）。与 Q-7 `resolveQuerySpec` 同一 **1.89.0 版本列车**；Q-7 方法仍待其自身切片落地，本增补不声明其已实现。 |
| legacy | `getSketch`/`updateSketch`/`insertSketch` 及其 DTO 逐字不变；不新增第二草图写 API；不提供 drag。 |

### 10.2 DTO（最小 additive；不复制 SketchDefinitionV2）

- `SketchDesignV2Read`：`{ kind:"v2"; sketchId; paramsVersion:2; sketchRevision; designHash; journalSeq; definition: SketchDefinitionV2 }`。
  直接复用 shared `SketchDefinitionV2`（设计事实唯一来源）；`sketchRevision`/`designHash`/
  `journalSeq` 是 ADR-MAP-09 `CommandJournal` head 的只读投影。
- `SketchDesignReadUnavailable`：`{ kind:"unavailable"; sketchId; code; diagnostics? }`；
  稳定码集合 `sketch/not-v2`、`sketch/migration-required`、`sketch/format-unavailable`、
  `PARAMS_VERSION_UNSUPPORTED`、`sketch/invalid-design`、`sketch/not-authorized`、
  `sketch/internal`；不返回部分设计。
- `SketchEditRequestV2`：`{ requestVersion:2; sketchId; baseRevision; baseDesignHash;
  baseJournalSeq; ops }`；三个 base pin 全部必填且必须等值于当前行/CommandJournal head
  （`sketch/base-stale` 零写；旧 base 在 undo 后不得复活）。
- `SketchEditOpV2`（D-21.6 已批准 op 集）：`createEntity`/`updateEntity`/`deleteEntity`/
  `createConstraint`/`updateConstraintDimension`/`deleteConstraint`。每 op 必填 `opId`
  （批次内唯一，仅关联/审计，不是幂等键）；`create*` 使用不持久的 `draftKey`。
  首切片可写实体 kind 仅 `point/line/circle/arc/fitSpline`；几何复用
  `SketchEntityGeometry`；更新只接受名义几何（结构变化走 delete+create）。
- 绑定：`entity`/`vertex`/`origin` 稳定引用，或 `draftEntity`/`draftVertex`（只能引用
  **同一批次更早**的 `createEntity`）。external 绑定不在本切片；solved/region/local int/
  externalRefs 变更一律拒绝。
- `SketchEditResultV2`：成功 `{ ok:true; sketchId; sketchRevision; designHash; journalSeq;
  idMap }`（`idMap` 为 `{draftKey, stableId, kind:"entity"|"vertex"|"constraint"}`，可为空）；
  失败 `{ ok:false; error; code; opIndex?; opId?; path?; diagnostics? }`，不携带 revision/idMap。
- 上限：`SKETCH_EDIT_MAX_OPS_V2=1000`、`SKETCH_EDIT_MAX_BINDINGS_V2=256`；校验拒绝空批次、
  稀疏数组与超限 payload。

### 10.3 严格 validator 与冻结

- `src/rpc/v2-fields.ts` additive 新增：`parse/validateSketchEditRequestV2`、
  `parse/validateSketchDesignReadResultV2`、`parse/validateSketchEditResultV2`、
  `validateFeatureOpSketchResultV2`、`checkSketchEditBasePinsV2`、
  `isSketchDesignHashV2`、`SKETCH_EDIT_MAX_OPS_V2`、`SKETCH_EDIT_MAX_BINDINGS_V2`。
- strict own-data：未知 key、非 plain、accessor、symbol、稀疏数组、原型污染键一律
  `rpc-v2/*` 稳定码拒绝；`getSketchDesign.definition` 重跑 `parseSketchDefinitionV2`，
  envelope/definition `sketchId` 必须一致。
- **RT-15 已交付**：`validateSketchV2Fields.designHash` 收紧为
  `^sha256:[0-9a-f]{64}$`（旧 “non-empty string” 不再接受）；X-31
  `rpc-validator-freeze.json` 同 PR 更新。重新计算 `designHash` 并逐字节比对仍为 backend 职责。
- 记录值（本切片实现时点，**非发布证据**）：
  - Feature RPC sourceHash `sha256:bbdd96419177496fa9704acab5c3c24e319ab91f479253e445efefaf2dbfaaed`；
  - `contract-freeze.json` 文件 sha256 `sha256:497e87687ed9b9f18b299a13fe47905da3690532a52c2010ad2d7e020418842b`；
  - `v2-fields.ts` token-stream `sha256:f11adf218a9623cc8d1bffe2a9df8b6e3b45d7a23a9a1ddd59f145117d0bbef3`；
  - `rpc-validator-freeze.json` 文件 sha256 `sha256:c0e3564819d21ba04bb3c20e8958fa8affe1dacc41e6a88fffaedc41efb4862d`；
  - `contract-bundle.json` 文件 sha256 `sha256:7a8fbbb6b1a6a113398cf92e3ca8702fa0960232d1e4402c7957894ffa726bf6`
    （dirty test build；release 必须 clean commit 重新生成且 `--mode release` PASS）；
  - modeling freeze **未回归**：`sha256:9d0ed436a378…`（shared-only RPC 契约不修改
    `src/modeling/**` 或 modeling 导出面）。
- 证据级别：shared 单测/契约（49 files / 1703 tests，其中本切片新增 25 tests）、`tsc`、
  ESLint、`check-contract-freeze`/`check-rpc-validator-freeze`/`check-modeling-freeze`、
  `generate-contract-bundle` + `check-contract-bundle --mode ci`（dirty 警告）。**没有**
  backend handler、Web、真栈 e2e、solver worker、region/output 或发布证据。

### 10.4 backend/web 待实现（不在本切片）

- **modeling-server**：FeatureRpc handler `getSketchDesign`/`applySketchEdit`；格式门/
  读面一致性（D-21.7）；base pin 对 CommandJournal head 的读取（J-02）；ACL/写租约/
  capability token；事务外 solve seam；事务内 Naming 分配 + strict reparse + 单 EditTxn；
  失败零写；`idMap` 回传；`sketch/output-unavailable` 下游门；`FeatureOpResult.sketch` 填充。
- **Web**：`VITE_SKETCH_V2_MODE`/写门、只读 design 消费、idMap 合并、错误本地化；
  不得直接写 BIS/params、不得把 draftKey 持久化、不得用 legacy solved 坐标当设计。
- 公共方法必须 **default-off**；启用需独立 Web/启用 ADR + CCB + 配对发布。

### 10.5 仍开放（Owner/ARB）

1. 1.89.0 列车内 Q-7 `resolveQuerySpec` 方法与 sketch 方法的最终同批 freeze/bundle/发布顺序
   （见 ADR-MAP-17 §3.10 增补）。
2. `createSketchV2` 创建入口与 drag session 未批准。
3. 公共方法启用门/feature flag 与 release owner 启用清单。
4. `SketchVertexRole` 顶层身份域同名导出的 alias/rename（RT-16）仍待 shared 版本治理。
5. solve summary（under/outputEligible）是否进入 `applySketchEdit` 响应：本切片未包含，
   需在 output/receipt 或 Web 启用切片决定。
6. shared 包 semver 仍为 1.0.0，而 `interfaceVersion=1.89.0`；版本列车策略由 Owner 决定。

### 10.6 不宣称

- 不宣称 backend handler、Web、真栈、产品草图 v2 写路径、drag、solver worker、
  `SketchOutput`/receipt、下游消费或 release 已实现；
- 不宣称公共方法已启用（默认 off）；
- 不宣称 Q-7 `resolveQuerySpec` 已加入 shared/已实现（仅同一版本列车）；
- 不宣称 G0/G1/G2/G3/Stage 1 或任何 Gate 状态变化。
