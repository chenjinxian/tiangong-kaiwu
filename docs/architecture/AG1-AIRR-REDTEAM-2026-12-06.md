# AG1 AIRR Red-Team Review (Task A-07)

- 日期：2026-12-06
- 状态：**Advisory review only. Not an approval, not a signature, not Gate evidence.**
- 评审对象：`AIRR-AG1-NAMING-2026-12-06.md`、`AIRR-AG1-PARAMS-2026-12-06.md`、
  `AIRR-AG1-SKETCH-2026-12-06.md`、`AIRR-AG1-QUERY-2026-12-06.md`
- 对照基准：ADR-MAP-02/03/04/05/06、MAP v2.1、`AIRR-TEMPLATE.md`、
  `DEVELOPMENT-RULES.md`、`INTERFACE-FREEZE-MATRIX.md`、`CANONICAL-SOURCES.md`、
  `EXCEPTIONS.md`、`AG1-EXECUTION-PLAN-2026-12-06.md`、
  `AG1-HARNESS-FINDINGS-2026-12-06.md`，以及当前公开仓代码/测试（只读）。
- 方法：公开仓只读审查；关键断言按代码/路径复核；执行五个相关 map-harness
  runner（identity/params/sketch/query/gs），结果作为“参考切片存在且可执行”的
  证据，**不是产品证据**。未启动 live 栈，未访问私有 backend/私有 parity 数据，
  未修改 AIRR，未提交/推送，未签字。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动**。

> 本文件不影响任何 AIRR/ADR 的审批状态。Owner 决定是否批准、附条件批准或退回。

---

## 0. 结论摘要

### 0.1 计数

| 严重度 | 数量 | 含义（本评审口径） |
|---|---|---|
| Critical | 1 | 已批准契约之间的直接矛盾，按现有 AIRR 实现会破坏 AIRR 自己的核心不变量；**必须修复后才可批准** |
| High | 9 | 会导致数据/身份/迁移错误或 P0 门禁不成立；**批准前必须修订** |
| Medium | 16 | 需要明确规则、里程碑或验收，否则实现会分叉；可附条件批准 |
| Low | 10 | 事实陈旧、引用错误、验收遗漏或协调项；不单独构成阻塞 |
| **合计** | **36** | |

未发现可直接归为“当前代码已造成数据丢失/安全漏洞”的 Critical 事实；唯一
Critical 是**契约层矛盾**（Q-1），其余为前瞻性设计/迁移缺口。

### 0.2 Top blockers

1. **Q-1（Critical）**：`BodyRef`/`FeatureRef` 仍以 `ECInstanceId`/树 `id` 为唯一
   现定义，而 QUERY AIRR A10 禁止 `ECInstanceId` 进入 QuerySpec。
2. **CC-1（High）**：mixed-version 写路径可被旧后端 zod strip 静默丢失 v2 身份/
   单位/公差/查询字段；四个 AIRR 都把它当“旧后端忽略新增字段”而没有写门禁。
3. **S-1（High）**：SKETCH AIRR 声称“不需要新增 ADR”，但其范围包含新 drag
   session RPC、新 sketch params/schema 与旧文档迁移，与 P0-04/冻结矩阵冲突。
4. **Q-2（High）**：两层解析的 `nodeId`/canonical path 生成、稳定与持久规则未定义。
5. **N-1（High）**：旧局部 int/area index 的“唯一映射”不可判定；ID 复用与面积
   排序变化会让迁移本身成为新的 silent retarget 源。
6. **S-2（High）**：旧 `Sketch.params` 同时含设计坐标与 solved 坐标，迁移表未定义
   如何区分；按现状无法实现“solved 坐标只读派生”。
7. **P-1/P-2（High）**：`Any` 与 ADR-MAP-04 的 fail-closed 冲突未裁决；AIRR 未写
   持久表达式形态/版本化（并行设计包 §4.3 已提出 text+parserVersion，但未被
   AIRR 引用、未获批准）。
8. **S-3（High）**：SKETCH AIRR 未吸收 `AG1-HARNESS-FINDINGS-2026-12-06.md §2`
   的契约空洞（image 资格、conflict 状态、欠定输出可消费性、reference 术语等）。

### 0.3 各 AIRR 审批就绪度（advisory；Owner 决定）

| AIRR | 结论 | 理由摘要 |
|---|---|---|
| NAMING | **Not ready** | N-1 旧身份迁移规则缺失、N-2 缺 GS/id-map 边界、N-5 验收超出 AG1；需修订后再批 |
| PARAMS | **Ready with conditions** | 方向与复用成立；P-1/P-2 等须作为 Owner 条件在 Phase B 前收敛，不构成契约方向矛盾 |
| SKETCH | **Not ready** | S-1 ADR 门禁矛盾、S-2 旧坐标迁移不可实现、S-3 已知契约空洞未纳入 |
| QUERY | **Not ready** | Q-1 Critical 身份矛盾、Q-2 nodeId 未定义；需修订后再批 |

工作树中的两份并行实现设计包（见 §0.4）已覆盖部分 finding（N-2/N-4/P-2/P-4/
Q-1 的部分/Q-6/S-3），但它们未跟踪、未提交、不是 ADR，且未被 AIRR 引用。
因此上表结论不因设计包存在而改变；若 Owner 把设计包批准为 AIRR 的实现附件，
相应 finding 可按“设计包已覆盖”关闭，但 N-1、N-5、S-1、S-2、S-4、Q-2 仍未
解决；批准前结论为 NAMING/SKETCH/QUERY 需修改后才能批准。四份 AIRR 已于
2026-12-06 获 Owner 批准（OD-01..OD-05）；上述修改/收敛转为实施待解项。

> **2026-12-06 后续**：Owner 已批准 ADR-MAP-15 与四份 AG1 AIRR
> （OD-01..OD-05；“批准全部（Owner 签字）”，非附条件；owner-acting，非独立
> ARB/Security/Legal）。本评审结论保留为**批准前时点**；findings 不因批准关闭，
> 转为实施待解项/实施门，见 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`。

### 0.4 并行实现设计包（评审期间出现在工作树）

评审期间工作树出现两份未跟踪的实现设计包：

- `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md`
- `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`

它们**不是 ADR、不是 AIRR、未被四份 AIRR 引用**，也未提交；但它们确实给出了
一些 AIRR 缺失的规则。为避免把“AIRR 未写”误报成“项目完全没有设计”，本评审
在相关 finding 增加“设计包状态”。原则：

- finding 仍以**四份 AIRR 本身**为对象；AIRR 未写、未引用设计包，仍是审批
  就绪度问题。
- 如果 Owner 把设计包作为 AIRR 的实现附件/ADR 附录批准，下列 finding 可在
  批准记录中按“已由设计包 §X 覆盖”关闭；否则 AIRR 仍缺这些规则。
- 设计包中的 `[OPEN-*]` 仍是未决项（尤其 image 资格、conflict 状态、欠定输出
  可消费性、reference 术语），不能把“设计包写了选项”当作 Owner 决策。

设计包覆盖较多的项：CC-1（§5.4 版本门）、N-2（SKETCH-QUERY §4.1/4.2 GS
边界）、N-4（NAMING-PARAMS §2.2/2.3 schema 形状）、P-2（§4.3 `ExprWithUnits`
text+parserVersion）、P-4（§4.8 paramsVersion）、Q-1（SKETCH-QUERY §3.5
`BodyIdRef`/`PartRef`/`FeatureInstanceRef`）、Q-6（§3.10 前端边界）、S-3
（§6.1 OPEN-01..05）。设计包**没有**解决：N-1（旧 ID 复用的唯一性判定）、
N-5（N5 跨文档验收范围）、S-1（ADR 门禁）、S-2（旧 solved/design 坐标区分）、
S-4（求解会话配额）、Q-2（nodeId 的不可变规则仍只写“编译时分配并冻结”）。
上述未解决项仍按原严重度阻塞。

---

## 1. 跨 AIRR 发现

### CC-1 [High] Mixed-version 写路径可静默丢失 v2 字段

- **文件/章节**：NAMING §4“版本兼容矩阵”；PARAMS §4/§5；SKETCH §4；QUERY §4；
  `MODELING-ARCHITECTURE-PROGRAM-2026-12.md` §0.3；`EXCEPTIONS.md` X-11。
- **问题**：四个 AIRR 都把“旧后端忽略新增可选字段”当作兼容策略。但 program
  §0.3 明确当前是 **16/21 top-level zod strip unknown keys、5/21 strict**；`shared`
  `strict:false` 且无运行时协商（X-11）。旧后端不是“忽略”新字段，而是在读改写
  时**丢弃**它们。AIRR 只写了“同批发布”“运行时断言”“未配对不得 --update”，
  但没有规定旧写者进入 v2 文档时如何被拒绝或如何保留未知键。
- **具体失败场景**：新客户端在 v2 文档写入 `RegionRef`/`ParamValue`/`Tolerance`/
  `QuerySpec` 并 push；同一文档被上一个 web/backend 构建（或旧客户端）打开，
  用户编辑任一 feature 并保存；旧后端按 16/21 strip 路径写回，v2 字段消失；
  冷开时回落旧局部 int/area index 或直接失败——**静默改指/数据丢失**，且新代码
  的运行时断言此时并未运行。
- **必须的修复**：定义并实现最低写者版本门（`interfaceVersion` 或
  `paramsVersion` 最小版本 + 文档级写许可）：旧写者对 v2 文档只读或拒绝；
  或在旧/新后端写回前保留未知 params 键（passthrough）并加 round-trip 测试。
  四个 AIRR 的 release gate 都必须包含 old-client/old-backend mixed-version
  夹具与冷开回归。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §5.4 已提出“文档版本门 +
  特性 paramsVersion 双门拒绝旧 backend”、`assertNoUnknownKeys` 与运行时
  capability handshake，方向正确；但 AIRR 未引用，设计包也未提交，且
  SKETCH/QUERY 设计包未重复该门。审批条件应把 §5.4 纳入四份 AIRR 的共同门禁。
- **是否阻塞批准**：**是**（对所有 v2 写路径成立）。
- **核验**：program §0.3 与 X-11 已核验；逐类型 zod 行为在私有 backend，公开仓
  不可核验。

### CC-2 [Medium] 验收表混合 AG1/AG2/AG3/AG4 里程碑，未标注归属

- **文件/章节**：NAMING N5/N6；PARAMS P4/P5；SKETCH A4/A8/A10；QUERY A4/A5/A8。
- **问题**：AIRR 标题均为 AG1，但验收包含 Query Engine 传播、Query Variable
  history 行、GS op-local 两层解析、拖动增量求解等 AG2/AG3/AG4 能力；文内虽在
  §9 给出部分“待决”，验收表本身没有逐项里程碑标签。
- **具体失败场景**：实现方把 A4（传播）/A8（op2 查询 op1）当作 AG1 交付，或
  因为 GS/Query Variable 尚不存在而把 AG1 判为不可完成；Owner 无法从验收表
  判断 Phase B 的范围。
- **必须的修复**：增加“验收 → AG/WP → 交付里程碑”矩阵；明确 AG1 只交付契约 +
  文档锚点 resolver/参考切片，op-local/传播/Query Variable 由 AG3/AG4 验收。
- **是否阻塞批准**：否（可在批准条件中要求补表）。
- **核验**：AG1 执行计划 §2/§4 与各 AIRR §1.4/§9 已核验。

### CC-3 [Medium] 依赖的 P0 例外在 Phase B 前可能过期

- **文件/章节**：四个 AIRR 的 §5/§9；`EXCEPTIONS.md` X-05/X-08/X-11/X-15。
- **问题**：AIRR 把 X-05（草图整体覆写不可逆）、X-11（`strict:false`）、
  X-08（libslvs GPL）、X-15（autosave push 清 undo）作为“既有债务”沿用。但
  X-05/X-11 的失效日期是 **2026-12-31**，X-08 仍 blocked，X-15 到 2027-03-31；
  AIRR 未把“Phase B 前续期或关闭”写入发布门。
- **具体失败场景**：2027 年实现开始时 X-05/X-11 已过期，草图仍整表覆写、
  `shared` 仍 `strict:false`；按 P0-10/P0-07 属于未登记例外，不能在发布门通过。
- **必须的修复**：每个 AIRR 的 Phase B/发布门列出所依赖例外的到期日与续期/
  关闭条件；X-05 必须在拖动/推断提交前补可逆 op 或正式 HITL，不得把过期例外
  当作长期豁免。
- **是否阻塞批准**：否（附条件）。
- **核验**：EXCEPTIONS 表日期已核验。

### CC-4 [Medium] 关键前提只能在私有仓核验，公开评审无法验证

- **文件/章节**：NAMING §1/§2/§9.1(2)；PARAMS §2/§7；SKETCH §2/§5.3；QUERY §5.3。
- **问题**：以下前提被 AIRR 当作已知事实，但公开仓无法验证：K1 的持久
  `regionId/RegionRef` 落地范围；worker-backed `SolverClient`/solved-cache 与
  legacy 同步 libslvs 并存的精确状态；solved 坐标写回 params、nearest-point
  绑定、过约束策略；backend zod strip 的逐类型行为；D20 缓存与
  `FeatureExpressionResolution`。AIRR 引用的 Onshape SK/PS/OP 规格文件也不在
  公开仓（应在受控证据库）。
- **具体失败场景**：若 K1 的 `regionId` 未实际落地，NAMING 的旧 region 迁移不是
  “核对已有 ID”，而是“全部无 ID、必须重选”，迁移/回滚成本与验收完全不同；
  若 worker solver 未成为产品路径，SKETCH A8/A12 的拖动与隔离证据不可按计划取得。
- **必须的修复**：在 AIRR 中增加“前提 → 私有证据类别 → 已核验/未核验”表；
  批准条件要求私有仓评审先确认 K1/solver/cache 三项，再进入 Phase B。公开
  文档只保留类别级指针，不写私有路径/源码/native 证据。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §6.2 [OPEN-15] 也确认
  “SK/Part Studio 规格不在公开仓，schema 冻结前必须 Owner 副本逐项核对”；
  这与本 finding 一致，不是解决方案。
- **是否阻塞批准**：否（Owner 可附条件）；但 NAMING 的 N-1 依赖该确认。
- **核验**：公开 DTO 与 ADR 文本已核验；私有实现不可核验。

### CC-5 [Low] 接口版本 bump 与 contract-freeze 更新缺统一计划

- **文件/章节**：NAMING §4（建议 1.88.0）；PARAMS §4（建议 1.88.0）；
  SKETCH §4；QUERY §4；`INTERFACE-FREEZE-MATRIX.md` §4.1。
- **问题**：NAMING 与 PARAMS 都建议 1.88.0；若分别落地，版本号/冻结 hash 会冲突。
  四个 AIRR 都要求更新 `contract-freeze.json`，但没有一个统一的 CCB 版本列车。
- **具体失败场景**：两个 AIRR 顺序合并，第二个仍写 1.88.0 或未同步更新冻结
  hash；CI `check-contract-freeze` 失败，或更糟——单独 `--update` 掩盖未配对
  变更（P0-07 违规）。
- **必须的修复**：由 CCB 给出一次版本列车计划（如 1.88.0 覆盖全部 additive
  DTO），四个 AIRR 同批更新 shared 契约与冻结清单；禁止单独 `--update`。
- **是否阻塞批准**：否。
- **核验**：红线复核时点（2026-12-06）`contract-freeze.json` 为 1.87.0，已核验；
  2026-12-07 R1 后当前为 **1.88.0**（ADR-MAP-16 DRAFT）。

---

## 2. AIRR-AG1-NAMING 发现

### N-1 [High] 旧局部 int/area index 的“唯一映射”不可判定，ID 复用会制造新的静默改指

- **文件/章节**：§1.2 N7；§5“schema/params 变化与迁移”；§9.1(2)。
- **问题**：AIRR 要求“唯一映射才迁移，否则 `legacy-unresolved` + 重选”。但旧
  草图整数 ID 没有持久历史：前端 `max(id)+1` 在删除最高 ID 后会复用（当前
  `SketchCreateTool` 已核验）；旧 feature 引用 `{entity:5, part}` 无法知道 5 是
  被删除的旧实体还是后来创建的新实体。旧 region 的 area index 同理：草图只要
  新增/删除/重排 loop，面积降序下标就可能指向另一个 region，且旧 params 没有
  签名或 regionId 可校验。
- **具体失败场景**：旧文档先删除实体 5，再新建实体 5；旧 extrude 引用
  `{entity:5, part:"start"}`。迁移时当前实体集里 5 唯一，按“唯一映射”通过，
  但实际指向了另一个实体——**这正是 W4 的静默改指类**，与 N1 “0 silent
  retarget”直接矛盾。旧 region index 在草图被编辑后也会被“唯一”映射到错误
  profile，违反 ADR-MAP-03 §2.5 的“宁可 fail-closed 也不改指”。
- **必须的修复**：默认 fail-closed：只有存在可验证 provenance（OpLog/历史
  快照/迁移前已记录的 stableId 或 regionId）且当前仍唯一时才迁移；否则一律
  `legacy-unresolved` + 要求重选。明确“草图自 feature 创建后未发生破坏性变化”
  的判据（如记录的设计 hash/revision），并加入删除最高 ID 再创建、split/merge、
  面积顺序翻转、cross-sketch 的负例夹具。
- **是否阻塞批准**：**是**。
- **核验**：`maxId+1` 与 area 降序已核验；K1 是否已有 `regionId` 私有不可核验
  （见 §9.1(2)，该 AIRR 已正确标注）。

### N-2 [High] 缺 GeometryService id-map/provenance 边界，身份分配权威未定义

- **文件/章节**：§2 能力表；§3 复用矩阵“输出/实例身份”；§4 跨仓影响。
- **问题**：AIRR 规定“命名服务统一分配 ID”，并把实现放在私有 modeling-server；
  但没有列出 ADR-MAP-02 的 `GeometryService`（AG3）边界。ADR-MAP-02 §2.2 把
  `topologyIdMaps` 与 `entityProvenance` 定为硬交付，并声明“依赖 WP-04/04A 的
  身份服务先行”。AIRR 没有说明 `OutputRef`/`BodyId`/`FeatureInstanceId` 是由
  MS 命名服务、GS 求值器还是二者的交接点分配，也没有说明 GS 返回的 id-map 如何
  与命名服务对账。
- **具体失败场景**：AG1 在 MS 内按自己的求值顺序分配 body/output ID；AG3 GS
  接入后按 kernel 输出返回另一套 provenance/id-map；pattern/mirror 实例与
  body 身份不一致，MS 与 GS 形成两个身份权威（违反 P1-01/P0-01），或必须重写
  AG1 身份层。
- **必须的修复**：明确“MS 命名服务是唯一 ID 分配者；GS 只返回 `entityProvenance`
  + per-output `topologyIdMap`，由 MS 写回事务内分配/核对持久 ID”；把
  GeometryService/AG3 加入跨仓影响与依赖表，并写一条契约级交接验收。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §4.1–§4.4 已给出 MS/GS/Slvs
  角色、EvalRequest/ArtifactManifest 与写回数据流；NAMING-PARAMS §2.8 已给
  Body/Output/FeatureInstance 生命周期。AIRR 本身仍未引用；设计包也未明确
  “谁调用命名服务分配 ID”（MS 写回还是 GS），需补 authority 说明后按条件关闭。
- **是否阻塞批准**：**是（作为批准条件：补边界说明或明确 AG3 另行 ADR）**。
- **核验**：ADR-MAP-02/03 已核验；GS 未实现（公开仓无运行证据）。

### N-3 [Medium] Tombstone/lineage/映射记录无保留、GC 或规模验收

- **文件/章节**：§3“身份语义要点”；§5；§6“性能”。
- **问题**：设计是“删除即 tombstone、ID 永不复用、copy/fork/import 维护
  `sourceId→newId` 映射、lineage 永久保存”。这意味着命名记录随编辑单调增长，
  但 AIRR 没有定义存储粒度、保留期、压缩/GC、索引或 hot/cold 分离；AT-12 的
  bytes-per-changeset 预算（ADR-MAP-02）只覆盖 artifact，不覆盖命名记录。
- **具体失败场景**：长期文档经历大量草图编辑/复制/导入后，命名 aspect 数量
  远超实体数量；冷开按 AIRR §6“只加载命名记录/索引”实际变成全量扫描；
  changeset/blob 膨胀，undo/保存变慢，且没有任何回收策略。
- **必须的修复**：定义命名记录的存储粒度与索引；给出 tombstone/lineage 的保留
  或压缩策略；把命名记录数量、冷开时间、bytes/changeset 纳入 AT-12 规模验收；
  如坚持永不删除，需 Owner 明确接受增长上限与容量预算。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §2.4 明确“Phase B 不 GC
  tombstone，将来 GC 需 Owner 批准 + 审计 + 可达性规则”；这承认了增长但未给
  容量上限/规模预算。AIRR 仍应把“不 GC”写成 Owner 接受的显式风险，并补规模
  验收，否则该 Medium 不关闭。
- **是否阻塞批准**：否（附条件）。
- **核验**：设计陈述；无实现/基准。

### N-4 [Medium] 未给出 BIS/EC schema/aspect 的具体形态，无法评估迁移/undo/规模

- **文件/章节**：§2/§3/§5。
- **问题**：AIRR 只说“BIS Element/ElementMultiAspect + LubanCAD EC schema 新增
  schema 类/aspect”，没有给出：每个文档一个命名 aspect 还是每实体一个；键
  （scope/kind/identifier）如何映射；tombstone 与 active 记录如何区分；索引
  字段；schema 版本；与 `ExternalSourceAspect` 的关系。AIRR 自我定位是“实现就绪
  性评审”，但最核心的 schema 形态留到未写的实现级 ADR。
- **具体失败场景**：实现者选择 per-entity aspect → aspect 数量与实体数同阶，
  changeset 膨胀；或选择单文档大 aspect → 每次 ID 分配都重写整块 JSON，undo
  粒度与并发写 contention 恶化；两种选择都改变 AT-12 与冷开结论。
- **必须的修复**：在 AIRR 或批准的 ADR-MAP-03 实现附录中给出最小 schema 草图
  （类/aspect、key、cardinality、版本、索引），并明确与 `ExternalSourceAspect`
  的边界；否则 Phase B 不得开始。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §2.2–§2.3 已给出具体
  `DocumentIdentity`/`NamingLedger`/`NamedRecord`/lineage/receipt 的
  ElementMultiAspect 形状、宿主与 key；若 Owner 把设计包批准为 AIRR 的实现
  附件，本 finding 可关闭；仅按 AIRR 文本则仍缺。
- **是否阻塞批准**：否（作为实现级 ADR 条件）。
- **核验**：BIS API 已核验；AIRR 中 schema 形态未定义（设计包 §2.2/2.3 已给出）。

### N-5 [Medium] N5 的跨文档/version restore 验收超出 AG1 可交付范围

- **文件/章节**：§1.2 N5；§9.1(3)。
- **问题**：N5 要求“in-place/版本 restore 保留 ID”“跨文档引用不得 head
  fallback”，但 §9.1(3) 明确说 typed tabs/`WorkspaceRef`/`VersionRef`/
  `ConfigContext` 尚未成为公开契约，AG1 只能做同文档 + 当前 changeset/workspace。
  验收表没有把 N5 标为部分/延后。
- **具体失败场景**：实现者为满足 N5 自行发明 scope/version DTO（第二套契约），
  或在跨文档场景退回 head fallback；两者都违反 ADR-MAP-03 §2.8。
- **必须的修复**：拆分 N5：AG1 只验收同文档/当前 workspace 的 ID 保留与
  `copy/fork/import` 规则；跨文档/version pin 明确标注 AG2/WP-12A 依赖，不在
  AG1 记 PASS。
- **是否阻塞批准**：**是（按现状，验收与范围不一致）**。
- **核验**：ADR-MAP-03 §2.8 与 shared 当前无 typed tabs 已核验。

### N-6 [Medium] Feature stableId 的 backfill/fallback 规则缺失

- **文件/章节**：§3“身份语义要点”；§1.2 N6。
- **问题**：AIRR 要求 `Feature.stableId` 成为 feature 全路径身份，但当前
  `FeatureTreeEntry.stableId?` 是可选字段，旧 1.0.2 回退 `FederationGuid`，
  草图行等没有 stableId 时客户端回退 `id`。AIRR 没有规定旧 feature 的 stableId
  backfill、缺失时 fail-closed，还是允许继续用 `id` 作新持久引用。
- **具体失败场景**：pattern/mirror/copy 引用一个没有 stableId 的旧 feature，
  新 `FeatureInstanceId` 的 parent 仍落在 `id`/ECInstanceId 上；copy/fork 后
  parent 身份变化，触发 silent retarget。
- **必须的修复**：迁移时为所有 feature 生成/回填 stableId，或在新的持久引用
  中禁止回退 `id` 并 fail-closed；为 1.0.2/1.0.3 旧文档加夹具。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §2.13.1 已列
  `featureStableId` legacy 映射（唯一 FederationGuid/stableId 才回填，否则
  `legacy-unresolved`）；与 N-6 一致。AIRR 未引用；若设计包作为附件批准，
  本项可关闭。
- **是否阻塞批准**：否（附条件）。
- **核验**：`FeatureTreeEntry.stableId?` 与回退注释已核验。

### N-7 [Low] ADR-MAP-03 “§1.2”引用不存在；K1 前提未在公开仓核验

- **文件/章节**：§9.1(2) 与 §2。
- **问题**：AIRR 写“ADR-MAP-03 §1.2 称 K1 已有持久 `regionId/RegionRef`”，但
  ADR-MAP-03 只有 §1 编号条目，没有 §1.2；对应内容是 §1 第 2 条。且当前
  公开 `SketchRegionDto` 确实没有 `regionId`（AIRR 已正确指出），K1 的实际
  落地范围只能在私有 backend 核验。
- **具体失败场景**：评审者按错误章节查找，或把 ADR 的“K1 已有”误当作公开
  契约事实，导致迁移估算错误。
- **必须的修复**：改为“ADR-MAP-03 §1 第 2 条”，并显式标注 K1 证据为私有/
  未核验。
- **是否阻塞批准**：否。
- **核验**：ADR-MAP-03 标题与 shared `SketchRegionDto` 已核验。

---

## 3. AIRR-AG1-PARAMS 发现

### P-1 [High] `Any` 与 ADR-MAP-04 的 fail-closed 冲突未裁决

- **文件/章节**：§7“known-red”；§9.1(1)。
- **问题**：ADR-MAP-04 §2.4 要求 `type:"any"` 暂 `unsupported/needs-review` 并
  fail-closed；当前 `VariableType` 明确包含 `"any"`，且 web
  `feature-expression-field.ts` 的 length/angle 类型门把 `"any"` 当作可接受
  （已核验 `LENGTH_FIELD_VARIABLE_TYPES`/`ANGLE_FIELD_VARIABLE_TYPES` 含
  `"any"`）。AIRR 把它列为待决，但没有给出 v2 的默认行为或迁移路径。
- **具体失败场景**：实现者延续现状，把 Any 当 number 静默求值，违反已批准的
  ADR；或 v2 直接拒收所有含 Any 的旧文档，使既有设计无法打开。两者都不是
  fail-closed + 可迁移的明确语义。
- **必须的修复**：Owner/ARB 在批准前选择：(a) 定义 Any 的类型化值模型；或
  (b) 只读透传、不参与数值求值，并给旧 Any 文档明确的只读/迁移规则。无论哪种，
  都要有正/负例与错误码。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §4.5/§4.10.2 已选择
  `unsupportedType/AnyIsNotNumeric` fail-closed、旧 Any 保持只读；这与
  ADR-MAP-04 一致，但仍是设计包选择，未获 Owner/ARB 书面确认。AIRR 的
  §9.1(1) 仍是 open。
- **是否阻塞批准**：**是**。
- **核验**：shared `VariableType` 与 web 类型门已核验。

### P-2 [High] AIRR 未定义持久表达式形态（文本 vs `ExprWithUnits` AST）与版本化（设计包 §4.3 已提出）

- **文件/章节**：§1.2 P3/P8；§5；§9.1(3)。
- **问题**：P3 要求“表达式文本（设计意图）与 EvalResult 分离”，ADR-MAP-04
  的 `ParamValue.expression` 写的是 `expr: ExprWithUnits`，但 AIRR 没有规定
  最终持久化的是源文本还是 AST、AST 的 wire schema/版本、规范化（canonical）
  序列化，以及旧纯算术表达式如何选择 v1/v2 reader。P8 又要求 cache key 含
  表达式解析结果。
- **具体失败场景**：v2 把旧纯算术文本按单位/函数语义重新解析（例如 `%`、单位
  后缀），旧的 `#var`/数值表达式结果改变；或 AST JSON 字段随版本变化，旧文档
  无法读取、cache key 不稳定；两种都违反“旧表达式不得被静默重新解释”。
- **必须的修复**：明确持久形态（建议文本 + 版本化 grammar，AST 为派生），或
  版本化 AST schema；给出 v1/v2 判别、canonical 序列化、旧表达式迁移报告与
  夹具；cache key 使用稳定 digest。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §4.3 已给出
  `ExprWithUnits { text, parserVersion, sourceHash, expectedDimension,
  defaultUnit, ast? }`（文本持久、AST 派生）与 v1/v2 reader，直接覆盖本项。
  AIRR 未引用；若设计包作为 AIRR 实现附件批准，本 finding 可关闭。
- **是否阻塞批准**：**是（按 AIRR 现状；设计包纳入后转为条件关闭）**。
- **核验**：v1 仅纯算术已核验；AIRR 中 v2 形态未定义（设计包 §4.3 有草案）。

### P-3 [Medium] 变量表 → history 行的“唯一位置”规则未定义

- **文件/章节**：P4/P9；§5；§9.1(2)。
- **问题**：当前变量是 `updateVariables` 整表覆写（已核验），没有 history。
  AIRR 要求旧变量表映射为 history 行“必须唯一或显式失败”，ADR-MAP-04 §5 说
  “按 OpLog 计数推定初始位置，需人工/规则复核”。但旧文档未必有可用的 OpLog
  计数，且变量表本身没有插入顺序证据。
- **具体失败场景**：给旧变量任意分配 historyPosition，会改变可见性与 dirty
  closure，导致下游 feature 解析到不同变量值；若全部 fail-closed，则旧文档
  变量功能不可用。两者都没有在 AIRR 中定义为可接受结果。
- **必须的修复**：给出确定性规则（例如旧表整体 pin 到固定位置并标记 legacy，
  或要求用户确认迁移）；明确“唯一”的判据与失败时的用户可见流程；加入旧变量
  表夹具与负例。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §4.10.2 仍是“按存储顺序/
  OpLog 唯一推定，否则 legacy-unresolved”，没有给出旧表无 OpLog 时的确定性
  规则；与本 finding 相同，未解决。
- **是否阻塞批准**：否（附条件）。
- **核验**：当前 `updateVariables` 整表覆写已核验；OpLog 私有。

### P-4 [Medium] AIRR 未定义 `paramsVersion` 的作用域/位置（设计包 §4.8 已提出），与 SKETCH AIRR 可能形成两套版本机制

- **文件/章节**：P9；§5；SKETCH §5.2。
- **问题**：PARAMS 说“无 per-feature/sketch paramsVersion”，SKETCH 说“sketch params
  使用 paramsVersion（1=legacy，2=新域）”；ADR-MAP-04 又把它放进 cache key。
  但没有一个统一规定：paramsVersion 是文档级、Part Studio 级、feature 级还是
  sketch 级；由谁写；旧 reader 如何遇到未知高版本。
- **具体失败场景**：PARAMS 与 SKETCH 各自实现一个 `paramsVersion`，同一 feature
  的两个子对象版本不一致；缓存 key/迁移/回滚判断分叉；未知高版本 fail-closed
  无法一致执行。
- **必须的修复**：定义单一版本信封（文档/workspace + 可选 per-object 版本），
  明确所有权、存储位置与读取规则；两个 AIRR 交叉引用同一节。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §4.8 已把 `paramsVersion`
  放到 `FeatureTreeEntry`/`SketchDto`/`FeatureOp`（optional 1/2，新写 2，
  未知高 fail-closed），并进 eval/cache key；这解决了作用域问题。AIRR 未引用；
  若设计包作为附件批准，本 finding 可关闭。
- **是否阻塞批准**：否（附条件）。
- **核验**：公开 shared 无 `paramsVersion`；ADR 仅提及 cache key。

### P-5 [Medium] Tolerance 的逐尺寸适用性未枚举

- **文件/章节**：P6；§9.1(7)；`AG1-HARNESS-FINDINGS` §2.4。
- **问题**：P6 要求“草图不适用项拒收”，ADR-MAP-04 只举了“单线距离、弧长不可”，
  没有给出 16 行手工约束 + 10 个尺寸子族（水平/竖直/最小距/角度/直径/半径/
  弧长/样条点距/草图到平面/中心线）的完整适用性表。`precision:"workspace"` 的
  持久位置也未定。
- **具体失败场景**：实现者自行决定哪些尺寸可加公差，拒绝/接受集合与 Onshape
  不一致；drawing/PMI 后续复用同一 DTO 时出现三域默认值分叉。
- **必须的修复**：在 PARAMS 或 ADR-MAP-04 实现附录中给出尺寸子族 × Tolerance
  类型适用性矩阵，以及 `workspace` precision 的持久位置；加入正/负例。
- **设计包状态**：`AG1-IMPL-DESIGN-NAMING-PARAMS` §4.6 给出了
  linear/angular=true、single-line/arc-length=false、unknown=
  `unsupportedDimensionKind` 的规则与条件矩阵，但仍未逐一枚举 10 个尺寸
  子族，`workspace` 持久位置仍写“另定”。部分解决，仍需 Owner 冻结。
- **是否阻塞批准**：否（附条件）。
- **核验**：ADR 文本与 harness findings 已核验。

### P-6 [Low] `@itwin/core-quantity` 进入 shared 的打包/链接影响未具体化

- **文件/章节**：§3；§4；§9.1(5)。
- **问题**：`apps/web` 已 link `@itwin/core-quantity` 且 src 未 import（已核验）；
  `packages/shared` 当前只依赖 `@itwin/core-common`。AIRR 说若把单位适配器放
  shared 需登记 link/build 顺序，但没有说明私有 backend 的独立 pnpm 项目如何
  解析该 link，以及 `shared` 构建是否需要 core-quantity 的 `lib/`。
- **具体失败场景**：shared 加入 core-quantity 后，私有 backend 安装/构建失败，
  或两端各自复制单位表导致换算漂移。
- **必须的修复**：明确适配器位置（shared 单一实现或两端 conformance），更新
  package/lockfile/构建顺序计划，并在配对 PR 中验证。
- **是否阻塞批准**：否。
- **核验**：web/shared package.json 已核验。

### P-7 [Low] “仓内尚无 run-params.mjs”与当前仓状态不符

- **文件/章节**：§1.2“当前证据边界”；§7。
- **问题**：AIRR 写“`scripts/map-harness/corpus/params/units.json` 22 案为 skeleton，
  仓内尚无 `run-params.mjs`；…AT-16 仍为 Not run”。当前仓已有
  `scripts/map-harness/run-params.mjs`，`run-all.mjs` 也包含它；本评审执行得到
  22/22 PASS（合成参考模型）。
- **具体失败场景**：评审者按 AIRR 以为 runner 不存在，低估可执行参考切片；或
  把“runner PASS”误当产品证据。AIRR 应区分“corpus skeleton / runner 存在且
  通过 / 产品未运行”三态。
- **必须的修复**：更新证据边界陈述；保留“合成、非产品证据”的限定。
- **是否阻塞批准**：否。
- **核验**：文件存在与 22/22 PASS 已核验。

### P-8 [Low] P7 字段元数据清单遗漏 `propagation`

- **文件/章节**：P7。
- **问题**：ADR-MAP-04 §2.1 的字段元数据包含 `propagation`；AIRR P7 列出了
  unit/dimension/inputKind/valueKind/selectionFilter/min/max/ordered/default/
  conditional/mutex/tolerance，但没有 `propagation`。
- **具体失败场景**：选择类字段的 Create Selection 能力没有进入统一字段模型，
  122 接口后续再次迁移。
- **必须的修复**：把 `propagation`（及 ADR 中其他字段）纳入 P7 验收。
- **是否阻塞批准**：否。
- **核验**：ADR-MAP-04 §2.1 已核验。

---

## 4. AIRR-AG1-SKETCH 发现

### S-1 [High] “不需要新增 ADR”与 P0-04/冻结矩阵冲突

- **文件/章节**：文首“是否需要 ADR：不需要新增”；§4；§9。
- **问题**：AIRR 的范围明确包含新 drag session RPC（§4 “RPC 方法/参数 additive
  （`insertSketch`/`updateSketch`/drag session）”）、新的 `SketchDefinition`/
  `SketchOutput` params 形态、旧 5 实体/19 约束文档迁移。P0-04 规定新 RPC、
  schema 变更、数据迁移必须 ADR；`INTERFACE-FREEZE-MATRIX.md` 对
  `LubanCAD schema / params` 要求 “ADR + 迁移 + 旧数据 fixture”。AIRR 的
  条件句“若实现需要超出这些契约…必须另立 ADR”与文首“不需要新增”自相矛盾；
  同批的 NAMING/PARAMS 都明确要求实现级 ADR。
- **具体失败场景**：Phase B 按“无需 ADR”直接新增 drag RPC 与 params schema，
  未经过 ADR/CCB 审阅；接口冻结与迁移方案未批准，违反 P0-04，后续 schema
  迁移不可回滚。
- **必须的修复**：要么把 ADR-MAP-05 明确声明为“实现级 ADR”并逐项证明它覆盖
  params schema、新 RPC、迁移；要么在 AIRR 中把“需要实现级 ADR（或
  Owner 批准的 ADR-MAP-05 附录）”写成硬条件，并删除“不需要新增”的表述。
- **是否阻塞批准**：**是**。
- **核验**：P0-04、冻结矩阵、AIRR 自身 §4 已核验。

### S-2 [High] 旧 `Sketch.params` 的设计坐标与 solved 坐标不可区分，迁移规则不可实现

- **文件/章节**：§1.1；§5.1/§5.2 迁移表。
- **问题**：AIRR 说当前“求解坐标写回 `Sketch.params`”，新模型要求定义进
  `SketchDefinition`、求解结果进 `SketchSolveResult`/`SketchOutput`，并称
  “旧 solved 坐标保留只读派生”。但旧 params 里没有标记哪些坐标是用户输入、
  哪些是求解器写回；同一 `x/y` 字段被两者共用。迁移时无法区分。
- **具体失败场景**：旧草图经过多次求解后，实体坐标是 solver 输出；迁移把它
  当设计意图 → 后续求解以错误初值/错误约束状态工作；若丢弃所有坐标 → 用户
  绘制内容丢失。两种都与“旧文档只读 dual-read、唯一映射才迁移”矛盾。
- **必须的修复**：明确旧 params 的读取语义：建议把旧坐标整体视为“legacy
  design snapshot”（与用户当时看到的结果一致），声明不再追溯区分 solved/author；
  或对无法证明的文档 fail-closed/要求重选。加入旧 solved 坐标夹具与迁移报告。
- **是否阻塞批准**：**是**。
- **核验**：AIRR/ADR 文本已核验；写回行为在私有 backend，公开不可核验。

### S-3 [High] 未吸收 harness 已登记的契约空洞（含欠定输出可消费性）

- **文件/章节**：§9“待决/阻塞” vs `AG1-HARNESS-FINDINGS-2026-12-06.md §2`。
- **问题**：HARNESS-FINDINGS §2 已列出五个 ADR-MAP-05 契约空洞：image
  `profileEligible` 未定义；“conflict”是 status 还是诊断未定；欠定
  `SketchOutput` 是否可被下游消费未写死；Tolerance 按 dimension subfamily 的
  适用性未枚举；`class:"reference"` 术语冲突。SKETCH AIRR 的待决列表只部分
  覆盖（image/text 在 §9(9) 提了一句，Tolerance 在 §9(6) 泛提），没有把
  “欠定输出是否可消费”“conflict 状态语义”“reference 术语”列入。
- **具体失败场景**：A5 说“无有效结果不得被下游消费”，但未定义欠定
  （`underConstrained`, `dof>0`）是否算“有效”；实现者选择允许消费
  → 下游用欠定几何做 BOM/导出；选择禁止消费 → 与 Onshape 的正常欠定草图
  使用冲突。同一 AIRR 的 A6/A8 又依赖下游消费。
- **必须的修复**：逐项采纳或反驳 HARNESS-FINDINGS §2 的五个空洞，写入
  ADR-MAP-05 修订/实现附录与 AIRR 验收；至少明确欠定输出的
  `validity`/consumability 规则、conflict 的状态码、image 资格与 reference
  术语。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §6.1 的 OPEN-01..05 正好
  覆盖 image 资格、conflict 状态、欠定输出可消费性、Tolerance 适用性与
  reference 术语，并给出选项/建议；但它仍是设计包未决项，AIRR 未引用，
  Owner 也未裁决。因此“AIRR 遗漏”仍成立，只是修复路径已存在。
- **是否阻塞批准**：**是（作为批准条件：必须逐项登记处置）**。
- **核验**：HARNESS-FINDINGS 原文已核验。

### S-4 [Medium] 拖动求解会话缺配额/背压/限流设计

- **文件/章节**：§5.4；§6；§5.5“写租约/ACL/限流沿用现有入口”。
- **问题**：拖动要求鼠标帧率增量求解、warm start、cancel/deadline；但 AIRR
  没有定义求解会话的并发上限、队列公平性、每用户配额、消息大小/频率限制，
  也没有说明它与现有 HTTP RPC 限流（开发栈约 100 req/15min）的关系。
- **具体失败场景**：一个用户拖动时每帧发求解请求，填满 Slvs worker 队列，
  其他请求饿死；或现有 limiter 直接把拖动打成 429，交互不可用；恶意客户端
  可借此做资源耗尽。
- **必须的修复**：为求解会话设计独立通道/配额（会话数、帧率、队列深度、
  超时/取消、每用户公平性），并明确它不受普通 HTTP RPC limiter 的 100/15min
  约束或如何分桶；加入负载/负例测试。
- **是否阻塞批准**：否（附条件）。
- **核验**：e2e 限流数字来自项目开发说明；求解队列私有。

### S-5 [Medium] A8/A10 的 undo 验收依赖未修复的 X-05，但未在验收表标记阻塞

- **文件/章节**：A8“松开一次 undo”；A10“推断约束持久”；§5.5；§9(4)。
- **问题**：当前草图 `insertSketch`/`updateSketch` 是整体覆写且非 invertible
  （X-05），AIRR 也承认“必须在实现前补可逆 op 或正式 HITL+审计”。但 A8/A10
  仍把“一次 undo”“推断约束持久”写成可验收项，没有标注它们被 X-05 阻塞。
- **具体失败场景**：实现者用现有整表覆写提交拖动/推断，A8 看似有 undo 实际
  只能回到整表前状态或 push 后失效；审计/回滚不可靠，违反 P0-10。
- **必须的修复**：在 A8/A10 上标注“blocked on X-05 resolution（reversible op
  或 HITL）”；提供对应的标准事务/undo 证据门槛。
- **是否阻塞批准**：否（附条件；但 A8/A10 不应在 X-05 关闭前记 PASS）。
- **核验**：X-05 与 AIRR §5.5 已核验。

### S-6 [Low] “W3 runner 当时未落地”与当前仓状态不符

- **文件/章节**：§3 表“测试/证据”；§7。
- **问题**：AIRR 写“runner 当时未落地（W3 交付）”；当前
  `scripts/map-harness/run-sketch.mjs` 已存在，`run-all.mjs` 包含它；本评审
  执行得到 77/77 PASS（合成参考模型）。
- **具体失败场景**：证据边界陈述陈旧，评审者低估可执行切片或误读 W3 状态。
- **必须的修复**：更新为“corpus 77 skeleton；runner 已存在并通过；不是产品
  证据”。
- **是否阻塞批准**：否。
- **核验**：文件与 77/77 PASS 已核验。

### S-7 [Low] `RegionRef` 迁移表缺 scope/sketchId/paramsVersion；草图引用表示重叠未列入待决

- **文件/章节**：§5.2 迁移表；§9。
- **问题**：迁移表写 `RegionRef{regionId, signature}` + `SketchOutput.regions`，
  但 ADR-MAP-03 §2.5 定义为 `RegionRef{scope, sketchId, regionId, signature?,
  paramsVersion}`。另外 `SketchBindingRef` 与 ADR-MAP-06 的
  `PersistentRef{kind:"sketchVertex"}` 重叠，QUERY AIRR §9(5) 已列为待决，
  SKETCH AIRR 未列。
- **具体失败场景**：实现出两套草图引用表示或漏掉 scope，导致跨文档/版本时
  再次改指。
- **必须的修复**：迁移表与 ADR-MAP-03 对齐；与 QUERY AIRR 共同定义唯一转换
  规则并列入待决。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §1.1.2 [OPEN-05] 已给出
  `SketchBindingRef → PersistentRef` 的唯一转换方向与“不双存”规则；仍待
  Owner 批准。AIRR 未引用；若设计包作为附件批准，本项可关闭。
- **是否阻塞批准**：否。
- **核验**：ADR-MAP-03 与 QUERY AIRR 已核验。

### S-8 [Low] “自动推断只有端点 coincident”描述不完整

- **文件/章节**：§1.1。
- **问题**：`sketch-auto-weld.ts` 除端点重合外还处理点在线上（point-on-line）
  与点在圆上（point-on-circle）的 coincident 推断（已核验）。AIRR 说“只有端点
  coincident 扫描”低估了现状；但“无 provenance、每版重算”的核心判断成立。
- **具体失败场景**：迁移/扩展范围估算偏差；推断覆盖面被误读。
- **必须的修复**：准确描述现有推断子集，并把所有推断类别纳入 provenance 要求。
- **是否阻塞批准**：否。
- **核验**：源码已核验。

---

## 5. AIRR-AG1-QUERY 发现

### Q-1 [Critical] `BodyRef`/`FeatureRef` 的 ECInstanceId 现定义与 A10 直接矛盾

- **文件/章节**：§1.2 A10；“§3 复用决策矩阵”；§5.2 迁移表；ADR-MAP-06
  `PersistentRef`/`TopologyPersistentRef`。
- **问题**：A10 要求“QuerySpec 只含 `PersistentRef`/scope，不含 ECInstanceId”。
  但 ADR-MAP-06 §2.1 的 `TopologyPersistentRef` 明确包含 `BodyRef`；当前
  `BodyRef` 的唯一公开定义是 `{ bodyKey: string }`，注释写明 `bodyKey` = body
  元素（`LubanCAD.BodySolid`）的 **ECInstanceId**（已核验）。同理，
  `PersistentRef{kind:"feature", featureId}` 未说明使用 `FeatureTreeEntry.stableId`
  还是 `FeatureTreeEntry.id`（后者不是持久的跨 copy/fork 设计身份）。
- **具体失败场景**：实现者按 ADR-MAP-06 的 union 在 `literal` QuerySpec 中保存
  `BodyRef`，于是新的“持久”查询引用实际存的是 ECInstanceId；copy/fork/restore
  或冷开重建后 bodyKey 变化，查询静默改指或永久 stale。AIRR 的核心目标
  “不把 ECInstanceId 当设计引用”在它自己引用的 ADR 里被违反。
- **必须的修复**：为 QuerySpec 定义新的持久 `BodyRef`/`PartRef`/`FeatureRef`
  （`BodyId`/`PartId`/`FeatureInstanceId` 或 stableId + `RefScope`）；
  `{bodyKey}` 只允许出现在 legacy DTO；迁移表必须先把 `BodyRef[]` 经命名服务
  映射为 `BodyId`，不得原样包装。`featureId` 明确使用 `stableId`/
  `FeatureInstanceId`，不得用树 `id`。加入 copy/fork/restore 夹具。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §3.5 已给出新的
  `PersistentRef` union（`BodyIdRef`/`PartRef`/`FeatureInstanceRef`/
  `OutputRef` 等），方向正确；但 §3.9 迁移表仍写“裸 `FaceRef`/`EdgeRef`/
  `BodyRef`”，且该设计包的 `PersistentRef` 与 ADR-MAP-06 §2.1 的
  `PersistentRef`（含 `BodyRef`）**不是同一个定义**。除非 Owner 明确以设计包
  修订 ADR-MAP-06 的 union，否则现在存在两套 `PersistentRef`，Critical 不变。
- **是否阻塞批准**：**是**。
- **核验**：`BodyRef{bodyKey}`、`FeatureTreeEntry.stableId?`、ADR-MAP-06
  `PersistentRef` 已核验。

### Q-2 [High] AIRR 未定义两层解析的 `nodeId`/canonical path 生成、稳定与持久规则（设计包 §3.2.2 仅部分覆盖）

- **文件/章节**：§1.2 A7；§5.3“锚点绑定”；ADR-MAP-06 §2.5。
- **问题**：A7 要求每个 QuerySpec 节点有“稳定版本化 `nodeId`/canonical path”，
  MS 下发 `{queryHash,nodeId,refs,diagnostics}` 供 GS 对号。但 AIRR/ADR 都没有
  定义 `nodeId` 如何生成（UUID？路径？）、在 reorder/编辑/序列化后是否不变、
  是否持久化在 QuerySpec 中、canonical path 与 nodeId 的关系，以及 queryHash
  如何包含 nodeId 结构。参考 harness 的 nodeId 是 fixture 输入，不是产品规则。
- **具体失败场景**：实现者用数组下标/路径生成 nodeId；Loft profile Reorder 或
  QuerySpec 序列化后 nodeId 变化；MS 的 anchor binding 与 GS 的树对不上，
  触发全量 fail-closed，或更糟——binding 对到错误的锚点子查询。
- **必须的修复**：定义不可变 opaque `nodeId`（创建时分配、跨 reorder 不变）、
  独立 canonical path、严格 JSON 中的位置、hash/digest 规则与缺失/重复
  nodeId 的 fail-closed 验收；加入 reorder/序列化/多 anchor 测试。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §3.2.2 增加了“新写必须有
  稳定 nodeId（或编译时分配并冻结回写 spec）；canonical path=parentPath+kind+
  ordinal；重复 nodeId fail”，比 AIRR 前进了一步；但仍未规定 reorder/编辑后
  nodeId 是否保持不变、是否持久在 params 中。“编译时分配并冻结回写”会写 spec，
  与 preview 零写/QuerySpec 设计意图一致性还需澄清。未完全解决。
- **是否阻塞批准**：**是**。
- **核验**：ADR-MAP-06 与 harness `query-engine.mjs` 的 fixture nodeId 已核验；
  AIRR/产品生成规则不存在（设计包 §3.2.2 仅有部分规则）。

### Q-3 [Medium] 旧引用类型的描述与公开代码不符，迁移夹具可能覆盖错对象

- **文件/章节**：§1.1；§1.2 A11；§5.2 迁移表。
- **问题**：AIRR 反复说旧输入是“裸 `FaceRef`/`EdgeRef`/`BodyRef` 数组”，并要
  对“旧 `FaceRef`/`EdgeRef` 数组”dual-read。当前公开 shared **没有**
  `FaceRef`/`EdgeRef` 类型：面引用是 `LubanTopologyId`，边引用是
  `FilletEdgeRef`（`{edge: LubanTopologyId; bodyKey?}`），另有
  `SketchExternalReferenceDto` 与 `BodyRef{bodyKey}`。`tangentPropagation`
  在公开 shared/web 也未找到（可能在私有 params；AIRR 未标注）。
- **具体失败场景**：迁移 handler/fixture 按不存在的 `FaceRef[]`/`EdgeRef[]`
  设计，漏掉实际的 `LubanTopologyId[]`/`FilletEdgeRef[]`/`SketchExternalRef`
  形态；上线后发现真实旧文档无法 dual-read。
- **必须的修复**：按当前 shared 的实际类型逐一列出 legacy 形态与映射；若
  `tangentPropagation` 只存在于私有 backend，明确标注私有证据来源；否则删除。
- **是否阻塞批准**：否（附条件）。
- **核验**：shared 类型已核验；`tangentPropagation` 公开仓缺失已核验。

### Q-4 [Medium] QuerySpec/传播缺复杂度与资源上限

- **文件/章节**：§5.6；§6。
- **问题**：QuerySpec 是递归代数（union/intersect/subtract/adjacent/tangent/
  pattern/propagate），但没有深度、节点数、union 元数、结果集大小、传播
  迭代次数或超时限制；`SelectionSpec.max` 可为 null。安全/限流只写了“沿用
  现有 ACL/租约”，没有查询求值配额。
- **具体失败场景**：构造深层嵌套 union/adjacent 的 QuerySpec，使 MS/GS 解析
  指数级展开或长时间占用 worker；或一个查询返回巨大集合，拖垮 UI/缓存。
- **必须的修复**：定义 QuerySpec 深度/节点数/结果数/时间上限与错误码；
  在 MS/GS 两侧 fail-closed；加入对抗性负例与性能预算。
- **是否阻塞批准**：否（附条件）。
- **核验**：ADR-MAP-06 无限制；公开 harness 无资源边界。

### Q-5 [Medium] `queryResolutionDigest` 覆盖 diagnostics，但未定义 canonical 排序/序列化

- **文件/章节**：A7；§5.3；§5.4；ADR-MAP-06 §2.5。
- **问题**：ADR/ AIRR 要求 digest 覆盖 queryHash 全集 + 每个 binding 的
  refs/diagnostics。diagnostics 的数组顺序、消息文本、locale、可选字段没有
  canonical 规则；不同实现/不同运行可能产生语义相同但字节不同的 diagnostics。
- **具体失败场景**：MS 与 GS 对同一解析产生不同 diagnostics 顺序，digest
  不一致；写回一致性检查把正常响应判为 stale，或缓存永远不命中；也可能
  让审计/回放不可复现。
- **必须的修复**：定义 diagnostics 的规范化（排序键、稳定 code、可选字段省略
  规则、locale-neutral message），digest 只覆盖规范化后的结构；加入跨实现
  digest 稳定性测试。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §3.7 已给出
  `stableStringify` + queryHash 排序 + binding 按 `(queryHash,nodeId)` 排序，
  但仍未定义 diagnostics 内部的排序/文本/code 省略规则；部分解决。
- **是否阻塞批准**：否（附条件）。
- **核验**：ADR-MAP-06 文本已核验；无 canonical 规则。

### Q-6 [Medium] 前端候选枚举只被列为“冲突”，没有过渡规则防止其成为持久权威

- **文件/章节**：§5.6；§9(3)。
- **问题**：AIRR 正确指出 `internal/sketch-use-candidates.ts` 在 UI 侧枚举面/
  边候选并调用 `resolveFaceRef`/`resolveEdgeRef`（已核验），与 ADR-MAP-06
  “传播是后端算子、前端不得自行遍历”冲突；但只写了“必须收敛为 seed +
  QuerySpec”，没有定义过渡期规则：候选枚举结果能否进入选择集/params、
  如何防止 UI 把枚举结果直接持久化、旧候选如何失效。
- **具体失败场景**：过渡期内 UI 将候选面集合写入 feature params，绕过
  QuerySpec 传播与审计；之后重建时集合失效/改指，形成新的静默选择来源。
- **必须的修复**：明确候选枚举只做显示/输入辅助、不得生成持久引用；accept
  时必须由后端经 SelectionSpec/QuerySpec 归一；加入“前端自行传播被拒收”的
  真栈/单测。
- **设计包状态**：`AG1-IMPL-DESIGN-SKETCH-QUERY` §3.10 已写明候选枚举仅
  显示/输入辅助、不得成为持久选择、提交走 seed+QuerySpec；与 QUERY AIRR
  §9(3) 一致。AIRR 未引用；若设计包作为附件批准，本项可关闭。
- **是否阻塞批准**：否（附条件）。
- **核验**：`sketch-use-candidates.ts` 已核验。

### Q-7 [Low] “不需要新增 ADR”未说明 document-anchor resolver 是否是新 RPC

- **文件/章节**：文首 ADR 结论；§4 跨仓影响。
- **问题**：AIRR 说“不需要新增 ADR”，同时 §4 写 modeling-server “RPC 扩展”。
  如果 document-anchor QuerySpec resolver 需要新的 RPC 方法，P0-04 要求 ADR；
  如果复用现有 `resolveFaceRef`/`resolveEdgeRef` 或 FeatureOp 内部解析，则不是
  新 RPC。AIRR 没有说清楚。
- **具体失败场景**：实现时新增 resolver RPC 但未立 ADR；或为了不改 RPC 把
  解析塞进不合适的现有方法，破坏契约边界。
- **必须的修复**：明确 resolver 的入口形态；若新增 RPC，按 P0-04 立实现级
  ADR 或扩展现有 ADR。
- **是否阻塞批准**：否。
- **核验**：共享 RPC 现只有 `resolveFaceRef`/`resolveEdgeRef`（已核验）。

### Q-8 [Low] `SketchExternalReferenceDto` 迁移表只覆盖部分字段

- **文件/章节**：§5.2 迁移表。
- **问题**：当前 `SketchExternalReferenceDto` 有 `id`、`kind`、`source`、
  `entityIds`、`localEntityId`、`options`、`construction`，且
  `SketchProjectedMarker` 还有一个冗余 `source`/`refId`/`derivation`。迁移表只写
  “sourceRevision/sourceConfig/resolutionState/entityToSource”，没有说明 `id`
  如何映射到新引用身份、`options`/`construction` 是否保留、projected marker
  的冗余 source 如何消除。
- **具体失败场景**：迁移后 `refId`/`entityIds` 与新 `entityToSource` 不一致，
  投影引用重复或丢失；`construction` 被丢弃导致 region 资格变化。
- **必须的修复**：补全字段级映射表，明确冗余字段的退役/同步规则。
- **是否阻塞批准**：否。
- **核验**：当前 DTO 已核验。

---

## 6. 核验状态：已核验 vs 仅可作“合理但未核验”

### 6.1 已在公开仓核验通过的关键断言

| 断言 | 证据 |
|---|---|
| `LubanFeatureRpcInterface` 1.87.0 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`；`contract-freeze.json` |
| `FeatureTreeEntry.stableId?`、1.0.2 回退 FederationGuid、缺省回退 `id` | 同上 |
| `LubanTopologyId{nodeId,entityId}`、`BodyRef{bodyKey}`、`FilletEdgeRef` | 同上 |
| `SketchRegionDto` 无 `regionId`，regionIndex=面积降序下标 | 同上 |
| `SketchEntityDto` 5 类、`SketchConstraintDto` 19 kind | 同上 |
| `SketchSolveStateDto` 与 fixture `status:"ok", dof:2` 共存 | 同上；`sketch-entity-picker.test.ts` |
| `VariableType` 含 `"any"`；web 类型门接受 Any | shared + `internal/feature-expression-field.ts` |
| `FeatureFormField` 仅 name/label/kind/readOnly | shared |
| v1 表达式仅 `+ - * /`、括号、一元、`#var`；1024/64 限制 | `packages/shared/src/expressions/expression-evaluator.ts` |
| `apps/web` link `@itwin/core-quantity` 但 src 未 import；`BasicUnitsProvider` 有 sync/async | package.json；itwinjs-core `core/quantity` |
| `sketch-drag.ts` 拖拽零 RPC、释放一次 `updateSketch` | 源码注释与实现 |
| `SketchCreateTool` `maxId+1`（删除最高 ID 后可复用） | 源码 |
| `CanvasSelection` session 语义；`selection-authority` 只投影 part 元素 | web types/源码 |
| `sketch-use-candidates` 在 UI 侧用 `resolveFaceRef`/`resolveEdgeRef` 枚举候选 | 源码 |
| harness corpus 状态：identity 20、params 22、sketch 77、query 32、gs 11，全部 `skeleton` | corpus JSON |
| `run-identity/params/sketch/query/gs` 存在且本评审执行全 PASS（20/22/77/32/11） | map-harness runner 输出（合成） |
| `run-params.mjs`/`run-sketch.mjs` 已存在，与 PARAMS §7/SKETCH §7 的“尚无/未落地”不符 | `scripts/map-harness/` |
| `reconciliation.status="unreconciled"`；NR-008/009/010 存在 | registry / needs-review JSON |
| `ExternalSourceAspect` 有 scope/kind/identifier/version/checksum；`ElementMultiAspect`/`ElementDrivesElement`/`BriefcaseTxns` 存在 | itwinjs-core |
| program §0.3：16/21 zod strip、5/21 strict | `MODELING-ARCHITECTURE-PROGRAM` |
| X-05/X-11 失效 2026-12-31；X-08 blocked；X-15 2027-03-31 | `EXCEPTIONS.md` |
| ADR-MAP-02 要求 GS `topologyIdMaps`/`entityProvenance` 与写回重查 | ADR-MAP-02 §2.2 |
| ADR-MAP-06 `PersistentRef` 含 `BodyRef`；`nodeId`/`resolvedAnchorBindings` 是硬契约 | ADR-MAP-06 §2.1/§2.5 |
| `FeatureOp` 无 `opId/baseRevision/idempotency` | shared `FeatureOp` |

### 6.2 公开仓不可核验（须私有仓评审确认）

- K1 是否真的落地了持久 `regionId`/`RegionRef` 及其迁移/回滚范围。
- worker-backed solver / solved-cache / legacy 同步 libslvs 的精确生产路径、
  nearest-point 绑定、过约束策略、solved 坐标写回 params。
- backend zod 16/21 strip 的逐类型行为与 `FeatureExpressionResolution`/D20 缓存。
- AIRR 引用的 Onshape SK/PS/OP 规格文件（公开仓未找到；应在受控证据库）。
- W4 11 类静默改指是文档/参考模型结论，不是公开仓可执行的产品测试。

这些不代表断言为假；只代表**公开评审不能把它们当已验证事实**。建议 Owner
在批准条件中要求私有仓逐项回填受控证据指针（不写路径/源码/native 证据）。

---

## 7. 逐 AIRR 审批就绪度（advisory）

### NAMING — Not ready

- 阻塞项：N-1（旧身份迁移的 ID 复用/area reorder 规则）、N-5（N5 跨文档
  验收超出 AG1）。N-2 的 GS 边界已由并行设计包 §4.1–§4.4 提出，但 AIRR 未引用；
  N-3/N-4 也由设计包 §2.2–§2.4 部分覆盖。
- 可保留的优点：复用矩阵具体；明确实现级 ADR；对 K1/shared 漂移有自我披露；
  fail-closed/scope/undo 原则与 ADR-MAP-03 一致。
- 建议的批准条件（若 Owner 选择附条件批准）：补 legacy 迁移判定树（含 ID
  复用/area reorder 负例）、把设计包 §2/§4 纳入 AIRR 或实现 ADR、拆分 N5、
  补命名记录规模/保留策略。

### PARAMS — Ready with conditions

- 阻塞项（条件）：P-1（Any 的 Owner/ARB 决策）。P-2/P-4 已由并行设计包
  §4.3/§4.8 提出（文本+parserVersion、paramsVersion 位置），AIRR 未引用。
- 其他条件：P-3（变量 history 位置规则；设计包 §4.10.2 仍未解决无 OpLog 的
  情况）、P-5（Tolerance 适用性矩阵；设计包 §4.6 部分覆盖）。
- 可保留的优点：复用 `@itwin/core-quantity` 的边界清楚；v1/v2 分离；
  公差与 solver/kernel 容差分离；测试/回滚计划具体；对 Any/变量表冲突诚实披露。
- 建议：在批准文件中把 P-1/P-2 写成“Phase B 前必须关闭的 Owner 决策”，
  而不是由实现默认。

### SKETCH — Not ready

- 阻塞项：S-1（“不需要新增 ADR”与 P0-04/冻结矩阵冲突）、S-2（旧 solved/
  design 坐标不可区分）。S-3 的五个空洞已由并行设计包 §6.1 OPEN-01..05 列出，
  但仍未裁决且 AIRR 未引用；它仍是批准条件，不是已解决项。
- 其他条件：S-4（拖动配额/背压）、S-5（A8/A10 依赖 X-05）。
- 可保留的优点：13 实体/约束全表/求解器中立 IR 与 ADR-MAP-05 对齐；
  libslvs GPL 边界明确；测试分层与真栈要求清楚；needs-review 项已登记。
- 建议：先修 S-1 的 ADR 结论（把 ADR-MAP-05 声明为实现 ADR 或另立附录），
  再补 S-2/S-3 的规则，之后才进入 Phase B。

### QUERY — Not ready

- 阻塞项：Q-1（Critical：`BodyRef`/`FeatureRef` 的 ECInstanceId 现定义与 A10
  矛盾；设计包 §3.5 提出 `BodyIdRef` 等新 union，但未修订 ADR-MAP-06，
  形成两套 `PersistentRef`）、Q-2（nodeId/canonical path 规则；设计包 §3.2.2
  仅部分覆盖）。
- 其他条件：Q-3（legacy 类型描述与夹具）、Q-4（复杂度上限）、Q-5（digest
  canonicalization）、Q-6（前端候选过渡规则）。
- 可保留的优点：两层解析与 ADR-MAP-02 对齐；解析四态/cardinality/fail-closed
  规则清楚；compiled refs 只作缓存；对 registry unreconciled/Query Variable
  history/前端传播冲突有自我披露。
- 建议：先修 Q-1/Q-2 再批准；Q-1 修复前，QuerySpec 的“持久引用”不具备其
  声称的持久性。

**本评审不批准任何 AIRR。** 上表只是就绪度判断；Owner 仍可决定附条件批准或
退回修改。

---

## 8. 类别覆盖对照（按 A-07 任务清单）

| 任务维度 | 结论 | 对应 finding |
|---|---|---|
| false reuse claims | **未发现可证实的 false reuse**。主要复用断言（`ExternalSourceAspect`、`ElementDrivesElement`、`BriefcaseTxns`、`@itwin/core-quantity`/`BasicUnitsProvider`、editor 工具、ECSql）已核验存在；边界问题见 Q-3/P-6 | Q-3、P-6 |
| missing/incorrect cross-repo impact | 有：GS/id-map、core-quantity/shared 打包、mixed-version 门、QuerySpec 身份迁移前置 | N-2、CC-1、CC-4、P-6、Q-1 |
| data/schema/migration gaps | 有：旧 ID 复用、tombstone 增长、schema 形状（AIRR 未写）、feature stableId、表达式形态、变量 history、paramsVersion、solved/design 坐标、BodyRef、nodeId | N-1、N-3、N-4、N-6、P-2、P-3、P-4、S-2、Q-1、Q-2 |
| undo/rollback gaps | 有：X-05 依赖、X-15 边界、迁移不进入用户 undo、旧写者 strip 后回滚 | S-5、CC-1、CC-3 |
| test evidence gaps (unit/StandaloneDb/true-stack) | 有：PARAMS/SKETCH 对 runner 状态陈述陈旧；无产品/真栈证据；私有证据不可核验 | P-7、S-6、CC-4 |
| security/ACL/quota/HITL | 有：求解会话配额、QuerySpec 复杂度上限、破坏性迁移的 HITL/审计；未发现 ACL 绕过；AIRR 均称沿用现有 ACL/租约 | S-4、Q-4、CC-3 |
| licensing | **未发现新许可问题**。SKETCH 正确保持 libslvs GPL-3.0-only blocked；PARAMS 复用 MIT core-quantity；无新增 GPL/研究代码进入产品路径 | 无（SKETCH S-1 的 GPL 边界本身正确） |
| public/private boundary | **未发现公开仓私有路径/密钥/native 证据**。四份 AIRR 均为类别级引用；限制是私有证据不可核验（CC-4），不是边界违规 | CC-4 |
| contradictions with ADRs/current code | 有：QUERY A10 vs `BodyRef.bodyKey`；PARAMS Any vs ADR-MAP-04；SKETCH “无 ADR” vs P0-04；PARAMS/SKETCH runner 状态；QUERY 旧类型名 | Q-1、P-1、S-1、P-7、S-6、Q-3、N-7 |
| unverifiable statements | 有：K1 `regionId`、solver 生产路径、zod strip 逐类型、D20 缓存、Onshape 规格副本 | CC-4 |
| missing acceptance criteria | 有：N5 范围、N4 schema、P7 `propagation`、S3 五个契约空洞、Q2 nodeId、Q8 DTO 字段 | N-5、N-4、P-8、S-3、Q-2、Q-8 |

---

## 9. 局限与声明

- 本评审只读公开仓；未访问私有 backend、私有 Onshape parity 数据或受控证据
  库；CC-4 列出的前提无法在公开仓核验。
- 未启动 live 栈或产品代码；未运行真栈 e2e/StandaloneDb。执行的五个
  map-harness runner 全部是合成参考模型，PASS 不等于产品实现或 Onshape 对拍。
- 未对 ADR-MAP-07..14 做全量交叉评审；只在被 AIRR 引用处核对。
- 评审期间工作树出现两份未跟踪的并行实现设计包（§0.4）。本评审把它们作为
  “部分 finding 的修复路径/反证”记录，但没有把它们当作已批准设计；它们不是
  ADR、未提交，且未被 AIRR 引用。若它们后续被合并/批准，部分 findings 可按
  文中“设计包状态”关闭，结论需复核。
- 评审基于 2026-12-06 工作树（分支 `stage0b-gate-only-20261202`）；未提交文档
  的后续变化可能改变部分事实（尤其 harness runner 与 registry 状态）。
- 本文件不修改四份 AIRR、不签字、不构成 Gate/AIRR 批准，也不改变
  **G0 NO-GO、G1 formal 0/15、Stage 1 未启动**。四份 AIRR 与 ADR-MAP-15 已于
  2026-12-06 由 Owner 另行批准（OD-01..OD-05）；本评审 findings 仍为实施待解项。
