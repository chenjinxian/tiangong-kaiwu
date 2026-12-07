# ADR-MAP-21 — Sketch v2 持久化核心（设计事实、revision/journal、事务写）

> **状态：Proposed for ARB。Owner 已批准方向（D-2026-12-07-01 §1，S-01..S-08，2026-12-07）；
> 不是接口/schema 冻结。实现状态：私有 `luban-backend`/modeling-server 的 StandaloneDb
> 切片已实现（见 §8）；公共 RPC/DTO、Web、真栈、solver worker、output/receipt 与发布
> 未实现。**
> **RED-TEAMED 2026-12-07:** findings RT-01..RT-05 (`ADR-MAP-17-21-REDTEAM-2026-12-07.md`)
> block product use and further coding: single journal authority (RT-02), no service-level
> undo (RT-03), hard downstream S-01 gate (RT-04), and versioned migration hash +
> `nominalSource` (RT-05) must be resolved first. The private StandaloneDb slice is an
> uncommitted prototype, not an approved contract or completion evidence.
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

### D-21.4 revision + 独立单调 journal（S-02/C06）

**内容 revision**（`Sketch.sketchRevision` + `SketchDesign.sketchRevision`）：

- 非负整数、opaque；每次成功设计写分配 `nextRevision = max(当前行 revision,
  journal.maxResultRevision) + 1`。`journal.maxResultRevision` 覆盖所有历史 journal 条目
  （含已 undo），因此即使原生 undo 把行/aspect 回退，下一次写也不会复用旧 revision。
- 失败/preview/solve 探针不推进；M3 迁移初始写 `1`。

**Journal**（独立、单调、append-only）：

- 使用**既有** `LubanCAD.OpLogEntry`（append-only 元素；`undone/discarded` 只做标记，
  服务不删除、不重写历史条目），不新增 EC schema/aspect；journal 载荷置于既有
  `payload` JSON（与 C3 author 同一“无 schema 变更”扩展方式）。
- 每个成功设计写（create/apply/undo/redo）追加一条 `journalSeq = highWater + 1`，
  记录：`sketchId/sketchElementId/operation/journalSeq/previousJournalSeq/base pins/
  resultRevision/resultDesignHash/resultOutputEligible/solveStatus/前/后 canonical
  definition`。`highWater`/`maxResultRevision` 取所有历史条目最大值，**永不回退**。
- undo/redo 是**新 journal 条目 + 新 content revision**（undo 恢复目标设计的 canonical
  内容，但以新 revision 写入）；被 undo 的 apply 条目只标记 `undone=true`，不删除、
  不把 seq 归还。undo 后再写新编辑时，撤销段按 `discarded` 语义出栈（不再 redo）。
- **stale-base 不可复活**：写请求必须同时满足
  `baseRevision == 当前行 revision`、`baseDesignHash == 当前行 designHash`、
  `baseJournalSeq == journal.highWater`。任何新写（含 undo/redo）都推进 high-water；
  undo 之后旧 base 的 seq < high-water 即拒绝。历史 revision/hash 即便被恢复，
  也不能让旧 base 重新生效。
- 该模型不把 `sketchRevision` 当不可回退 token；跨会话 stale 只信 journal high-water
  + 当前内容 pins。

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
  4. 返回 `sketchRevision/designHash/journalHighWater`；读不迁移、不分配、不写、
     不重建、不生成 region/output。

### D-21.8 迁移与不降级

- 迁移仍由 M3 `SketchV2Migration`（StandaloneDb-only，显式 opt-in，单事务、幂等、
  失败零写）承担；本 ADR 不改其 storage 语义。
- 迁移后：legacy params 原字节只读；`migration.sourceParamsHash`（SHA-256，S-04）
  绑定旧快照；旧 local int 只进 LegacyNameMapping，不进入 v2 身份。
- 不支持降级：不把 v2 展开回旧 int/area/index；不删 schema/字段；旧 writer 对 v2 行
  fail-closed（现有 `updateSketchParams` 拒绝即证据）。
- 本切片的 v2 写路径**不是**产品迁移入口，也不替代 M3 verify/报告。

### D-21.9 事务、失败与回滚

- 一次 `applySketchEdit` = 一个 EditTxn（+ 一个 undo group 目标）；设计 aspect、行标记、
  Naming 记录、journal 条目在同一事务提交；失败 abandon 零写。
- 事务外已完成的 solve 不落任何持久证据；失败不产生 journal/receipt。
- 回滚策略：关闭写入口；保留 legacy reader 与 v2 只读；不做 schema downgrade；
  不删除已写 v2 记录。
- 写租约/ACL/审计由调用方边界提供；本服务切片不实现 RPC 会话（见 D-21.11）。

### D-21.10 本切片不写 region/output、不接通下游（S-01/C05）

- 不生成 `SketchOutput`/RegionId/`SketchOutputRecord`；不写 `SketchSolveReceipt`。
- 下游特征**不得**消费 v2 设计或 legacy fallback；在 v2 `SketchOutput` 存在前，
  下游必须 fail-closed（S-01 A）。本切片只提供设计事实与写语义。
- under 设计可保存但 `outputEligible=false`；UI/消费方不得显示“完全约束”。

### D-21.11 接口面：内部服务，无公共 RPC/DTO 变更

- 本切片不新增/修改 `LubanFeatureRpcInterface`、shared DTO、`FeatureOpResult`、
  `interfaceVersion` 或 `contract-freeze.json`。
- 未来公共面（另行 ADR + CCB + 配对发布）：
  `getSketchDesign(sketchId, partStudioId?)` 独立只读方法；
  `applySketchEdit` FeatureOp（base pins + ops + idMap 结果）；
  `createSketchV2` 创建入口；drag session。
- 本切片不接 web；`VITE_SKETCH_V2_MODE` 与写门留待 Web 启用 ADR。
- `replaceSketchDesign` 仅在维护 CLI/受控导入（HITL+ACL+审计+P0 例外）中允许；
  本切片**不实现**为产品 API。

### D-21.12 Schema 不变

- 不新增 EC schema/aspect/关系；journal 复用既有 `OpLogEntry`，revision/hash 复用既有
  `Sketch` 行标记与 `SketchDesign` 字段。
- 若未来需要独立 journal aspect、op sequence 列或 `SketchOutput` 新类，
  必须先有 schema ADR；本切片不预设。

---

## 3. 写校验顺序（实现权威顺序）

```text
1. 调用方边界：ACL/写租约/会话身份（本切片由调用方负责；服务内部不伪造）
2. 格式门：LubanCAD 1.0.4 + SketchDesign 类/关系 + Sketch 行标记列
3. 读当前行/aspect：唯一性、strict parse、designHash 重算、canonical JSON、
   plane/unit 投影、row-aspect 一致、greenfield/migrated 分支
4. base pins：baseRevision/baseDesignHash/baseJournalSeq（stale 零写）
5. 批次结构：未知键/未知 op/unsupported kind/draftKey 重复或跨批次/
   externalRefs 变更/被引用删除 => 稳定 code 零写
6. 物化候选设计（占位 ID）+ shared strict parse
7. 构造 SolverNeutralSketchIR（strict parse）+ 事务外 solver port + 结果信封校验
8. failed/over => 零写返回诊断；under/solved 继续
9. 单个 EditTxn：重新校验 base/行/aspect（事务内重读）=> NamingService 分配新 ID =>
   真实 ID 物化 + strict reparse + designHash => 写 aspect + 行标记 + journal
   （一次提交；任何异常 abandon 零写）
10. 返回 revision/designHash/journalSeq/idMap/solve status/outputEligible
```

---

## 4. 测试矩阵（本切片）

| 组 | 用例 | 断言 |
|---|---|---|
| create | greenfield 空草图 -> v2 设计 | revision=1、唯一 aspect、无 migration、legacy params 原字节不变、journal seq=1 |
| update | 点/线/圆/弧/fitSpline + 约束/尺寸单批次 | 一次事务、idMap 完整、revision/seq 递增、读面可 strict parse |
| batch | 有序全有或全无；失败 opIndex | 任一失败零写；revision/hash/aspect/journal 不变 |
| revision | create/edit/undo/redo 序列 | revision 严格递增、journal high-water 严格递增、seq 不复用 |
| stale base | 旧 revision/hash/seq；undo 后旧 base | 稳定 stale code、零写、旧 base 不复活 |
| solver | solved/under/over/failed | over/failed 零写；under 写入且 outputEligible=false |
| hash | canonical JSON + `sha256:<64hex>` | 非 canonical/篡改/格式错 => 读/写 fail-closed |
| migration | 旧 legacy fixture + 二次 apply | 幂等、无降级、legacy 字节不变；服务可读可编辑 |
| greenfield | 无 migration 但 legacy params 非空 | `sketch/migration-required` 零写 |
| externalRefs | projected/external binding/变更尝试 | 稳定码拒绝；既有 externalRefs 不变 |
| unsupported | ellipse/text/image/bezier 等 | `sketch/entity-kind-unsupported` 零写 |
| cold reopen | 关闭再开 | ID/revision/hash/journal high-water 保持；可继续编辑 |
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
| base 陈旧 | 0 | `sketch/base-stale`（revision/hash/journalSeq 维度） |
| 批次非法/绑定悬空/kind 不支持/externalRefs 变更 | 0 | 稳定 code + opIndex/path |
| solver failed/over | 0 | 诊断；设计不变 |
| solver 不可用 | 0 | `sketch/solver-unavailable` |
| Naming 分配/写事务失败 | 0（abandon） | 结构化错误 |
| undo/redo 目标不一致或历史分支已废弃 | 0 | 稳定 code |

回滚：关闭写入口、保留只读 reader；不回退 schema、不删除 v2 记录、不把 v2 展开为旧 int。

---

## 6. 明确延后 / 仍开放（需 Owner/ARB 后续决定）

1. **v2 solver worker 与 receipt 持久绑定**：本切片只有 seam + test double；生产
   `SketchSolveReceipt`/output/receipt 与 `designHash` 的绑定未实现。
2. **原生 `BriefcaseTxns` undo 与 journal 的集成**：本切片的 undo/redo 是服务级
   新 journal 条目（新 revision）；产品级 undo 栈（X-05/ADR-MAP-09）接入时必须保证
   journal 不被原生回退吞掉（或 undo 追加新条目）。journal 条目对既有应用级 undo 栈
   是可见的（本切片未接产品 undo；v2 草图写后 legacy undo 按 fail-closed 处理）。
   未验证前不得宣称完整 undo。
3. **FeatureOp envelope / 幂等键**（B-15-06）：未实现；本切片不接受自动重试。
4. **v2 SketchOutput / RegionId / 下游消费**（S-01）：未实现，下游继续 fail-closed。
5. **externalRefs / 投影 / Use / Intersection**（B-15-11/AG3）：只读/空。
6. **公共 RPC/DTO**（`getSketchDesign`/`applySketchEdit`/`createSketchV2`）与 Web 启用：
   另行 ADR + CCB + 配对发布。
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
    `SketchVertexRole` 当作 v2 草图角色契约。

---

## 7. 不宣称

- 不是 AIRR/ADR 冻结、不是接口冻结、不是 schema 冻结、不是发布或 Gate 证据。
- 不宣称 v2 草图产品写路径、RPC、Web UI、拖动、推断、solver worker、region/output、
  receipt、真栈 e2e 已实现。
- 不宣称 X-05/X-11/S-4/AT-12/NR-008/009/010/conic 关闭；A8/A10 不得 PASS。
- 不宣称 libslvs/绳墨合规、on-prem、Onshape parity、G0/G1/G2/G3/Stage 1 或 release 变化。

---

## 8. 实现状态

- **Prototype（2026-12-07，未 commit）**：私有 `luban-backend`/modeling-server 工作树含
  StandaloneDb-only 读、greenfield create、`applySketchEdit` 批次、revision/journal、
  服务级 undo/redo、solver seam 与 migration/cold-reopen 测试。`tsc`/lint/新测试通过
  （私有证据，不写入公开仓）。
- **红队阻断（不得产品化）**：该原型未 commit/push，且存在 4 个 Critical 设计问题：
  RT-02 双 journal 权威、RT-03 第二套 undo、RT-04 缺 S-01 下游门、RT-05 FNV/SHA-256
  迁移哈希与 `nominalSource` 冲突。解决前不得接 RPC/Web/真栈，不得引用为完成证据。
- 仍未实现/未宣称：公共 RPC/DTO、Web、drag、真实 v2 solver worker、solve receipt/
  `SketchOutput`/RegionId、下游消费、原生 undo 集成。
- 实现未改 EC schema（journal 复用 `OpLogEntry` payload）；未 commit/push/release。
- 后续 PR 必须同批更新：`docs/README.md` 索引、`INTERFACE-FREEZE-MATRIX.md`
  （未来 RPC/角色联合裁决时）、`EXCEPTIONS.md`（若产生例外）、能力账本。
