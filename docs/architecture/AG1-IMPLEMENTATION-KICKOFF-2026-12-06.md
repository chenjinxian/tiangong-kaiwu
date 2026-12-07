# AG1 实施启动计划（2026-12-06，Owner approved 后逐域执行）

> **状态：实施启动计划（docs-only）；不是 release、不是 Gate/Phase B 一次性开工授权、
> 不是独立 ARB/Security/Legal 意见、不是格式冻结、不是实现完成证据。**
> 依据：Owner chenjinxian 2026-12-06 通过
> `AG1-OWNER-DECISION-PACKET-2026-12-06.md` 的 **OD-01..OD-05** 批准
> ADR-MAP-15 与四份 AG1 AIRR（“批准全部（Owner 签字）”，非附条件；owner-acting）。
> OD-06 D-I 性能预算原 **PENDING**；**2026-12-06 后续仅部分批准 B0 硬不变量，
> 绝对候选预算数值待首个生产构建基线后确认。**
> **2026-12-07 DOCS-FINAL 状态更新**：N9C 已在隔离栈运行 E-01..E-07：
> E-01/E-02/E-03/E-05 PASS、E-04/E-06/E-07 PARTIAL（AIRR §14.5）；
> D-I 性能测量本身仍 not-run；N3B narrow 真栈 PASS；X-07 例外仍 open，
> X-29 已由 N8 关闭。本文件其余“E-01..E-07 not-run”均为 2026-12-06 计划时点。
> DOCS-CLEAN3 当前 shared 基线为 47 test files/1620 tests、modeling 34 files/1236
> tests、freeze 33 modules `35b19c43…`（manifest `24875080…`）、bundle `15c234d9…`
> （source `0e04e95d…` clean，ci/release PASS；2026-12-07 DOCS-FINAL2 复核：
> 已 push（HEAD=origin=06cb818307）、未 release；
> DOCS-FINAL 的 46/1578、`c62d1a58…`、`a59829b6…` 与旧工作树 `773fa42f…`/dirty
> 为历史）。
> **2026-12-06 后续 B0 决策层批准**：B0-NAMING schema/迁移设计 + D-B0-01..08、
> B0-QUERY Q-1/Q-2、B0-SKETCH B0 schema/迁移设计已获 Owner 批准；B0-PARAMS 仅
> P-1=A 与 ADR-0020 边界修订批准，**P-2..P-8 仍为 B1 实施门**。
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
> **本地 clean commit `728ae63aab` 已创建但未 push/未 release；Gate 不变。**
>
> 本计划只回答“批准后如何开始”，不替代实现级 schema/migration ADR、私有仓评审、
> 真栈 e2e、回滚演练与配对发布门。**Phase B 必须逐域执行，不得因批准一次性全开。**

---

## 1. 批准依据、授权范围与非授权

### 1.1 已获 Owner 批准的文档

| 文档 | Owner 决定 | 生效范围 |
|---|---|---|
| `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` | OD-01 批准（全部） | 作为 ADR-MAP-05 实现级附录；MAP15-D01..D15 与 §3–§10 实现规则；DRAFT 文件名保留为历史标识 |
| `AIRR-AG1-NAMING-2026-12-06.md` | OD-02 批准（全部） | 持久身份/命名服务实现就绪基线（该 AIRR §1/§9 范围） |
| `AIRR-AG1-PARAMS-2026-12-06.md` | OD-03 批准（全部） | 参数/单位/表达式/公差实现就绪基线（该 AIRR §1/§9 范围） |
| `AIRR-AG1-QUERY-2026-12-06.md` | OD-04 批准（全部） | QuerySpec/SelectionSpec 与文档锚点解析实现就绪基线 |
| `AIRR-AG1-SKETCH-2026-12-06.md` | OD-05 批准（全部） | 草图域/求解器中立契约实现就绪基线；与 OD-01 同日 |
| `AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md` | **B0 批准（2026-12-06 后续）** | B0 schema/迁移设计 + D-B0-01..08：additive `LubanCAD 1.0.4`；随机 `mig_`+128-bit；B1 不 GC；按需 `TopologyBinding`；additive `retiredUndo`；首次 v2 写显式 `DocumentIdentity`；workspace 删除保留 ledger + tombstone |
| `AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md` | **部分批准（2026-12-06 后续）** | 仅 P-1=A（Any 只读透传）与 ADR-0020 边界修订；**P-2..P-8 未批准，仍为 B1 门** |
| `AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md` | **B0 批准（2026-12-06 后续）** | Q-1 勘误（唯一 `PersistentRefV2`、`OutputRef` 走 `ReferenceTarget`）；Q-2 CH-Q2 规则 |
| `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` | **B0 批准（2026-12-06 后续）** | B0 schema/迁移设计（B0-OD-01）；AIRR-SKETCH §0.4 修订生效 |
| `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md` | **部分批准（2026-12-06 后续）** | 仅 B0 硬不变量为首切片门；绝对数值待首个生产构建基线；E-01..E-07 计划时点 not-run（N9C 后续：E-01/02/03/05 PASS、E-04/06/07 PARTIAL；性能测量仍 not-run） |

批准为 **owner-acting**，不产生独立 ARB/Security/Legal 意见；不冻结
`shared` 类型、RPC/DTO、BIS/EC schema、params、manifest、ports 或
`contract-freeze.json`；不改变 Gate，不构成 release。

### 1.2 明确不授权

1. 不授权 release、镜像/产物发布、版本 tag 或 `contract-bundle --mode release`。
2. 不授权 Phase B 一次性全开；不得以“AIRR 已批准”为由并行启动全部域的产品写路径。
3. 不授权独立 ARB/Security/Legal 结论；许可项仍 blocked。
4. 不授权格式冻结；F-01..F-05、D-01..D-11、D-A..D-J 的既有批准不等于冻结。
5. 不授权 native 改动、TrueForm 接入、libslvs on-prem/客户端打包或 ACIS/STEP/
   healing 未授权能力接线。
6. 不授权批量改写旧文档、schema downgrade、把 v2 展开回旧 solved params 冒充回滚。
7. 不授权 D-I 绝对性能数值；OD-06 原 Pending，**2026-12-06 后续仅部分批准 B0
   硬不变量（首切片门）**；绝对候选预算数值待首个生产构建基线（E-01..E-07 计划
   时点 not-run；N9C 后续结果见文首）。B0-NAMING/QUERY/SKETCH 与 PARAMS P-1/ADR-0020 的批准不解除
   各域 B1 实施门（schema/migration/private review、X-05/X-11、S-4/AT-12、
   NR-008/009/010、conic、paired release）。
8. 不授权宣称产品能力已实现、Onshape parity 或 122/153 接口对齐。

---

## 2. 实施顺序与依赖

### 2.1 推荐顺序：身份 → 参数 → 查询 → 草图

| 顺序 | 工作流 | 主要依赖 | 依赖理由 |
|---|---|---|---|
| 1 | **NAMING**（持久身份/引用） | 无前序 AG1 域；需实现级 schema/migration ADR + 私有仓 | `StableId`/`RefScope`/`TopologyRef`/`RegionRef`/`BodyId`/`PartId`/`FeatureInstanceId` 是参数、查询、草图引用与迁移的公共地基；先做可避免各域自造 ID/回退规则 |
| 2 | **PARAMS**（参数/单位/表达式/公差） | NAMING 的身份/引用边界；ADR-0020 边界修订 | `ParamValue`/`Quantity`/`ExprWithUnits`/`EvalResult`/`Tolerance` 是草图尺寸、查询变量、字段元数据与 cache key 的共同代数；P-1/P-2 未决必须 fail-closed |
| 3 | **QUERY**（QuerySpec/SelectionSpec） | NAMING（`PersistentRefV2`/`TopologyRef`/`RegionRef`）+ PARAMS（`ParamValue kind="query"`、变量 history） | QuerySpec 的 anchor 必须解析到持久身份；Query Variable 依赖变量 history 行与参数代数；Q-1/Q-2 未落地前不得新写 |
| 4 | **SKETCH**（草图域/求解器） | NAMING + PARAMS + QUERY + ADR-MAP-15 §0.4 修订 | 草图实体/顶点/约束/Region 需要身份；尺寸需要单位/表达式/公差；外部引用需要 QuerySpec；求解/拖动/迁移需要 ADR-MAP-15 与 X-05/X-11 处置 |

### 2.2 并行边界

- **允许并行**：shared additive 契约、fixture、参考 harness、schema 设计、迁移 dry-run
  计划与测试计划可跨域并行；它们不产生产品写入。
- **不允许并行**：产品写路径（BIS/EC schema 写入、RPC/DTO 接线、`params` v2 写、
  迁移、web 写交互）必须按域串行，前一域的退出检查点通过后才进入下一域的产品写路径。
- 若 Owner 决定并行多个产品写路径，必须先书面确认接口冻结、写者门、迁移/回滚与
  资源边界；本计划不预设该授权。
- GS/QueryEngine runtime 属 AG3/WP-04A，不在 AG1 实施；AG1/AG2 只做文档锚点解析与
  契约，不得把“同一计划 op2 查询 op1”写成已实现。

---

## 3. 各工作流的首个可执行切片

> “首个可执行切片”指批准后可以立即规划/准备、且在对应实施门通过后可落地的**最小
> 闭环**；不表示已实现。所有切片都先做 shared 契约/fixture 与私有仓设计，再写产品代码。

### 3.1 NAMING 首个切片：身份 ledger + resolver + legacy dual-read

**范围（首个切片）**

- shared：additive `StableId`/`RegionRef`/`TopologyRef`/`OutputRef`/`BodyId`/`PartId`/
  `FeatureInstanceId`/`RefScope` DTO 与严格序列化；`FeatureTreeEntry`/sketch DTO
  的 additive 扩展；接口版本 bump 计划（1.88.0 仅为占位，以 CCB 为准）。
- 私有 backend：`NamingLedger`/`NamedRecord`/`Lineage` 的最小 schema 与 resolver；
  ID 分配、tombstone、resolver 四态（resolved/stale/ambiguous/unsupported）、
  preflight；旧局部 int/area index/裸 `{nodeId,entityId}` 的 dual-read。
- 测试：identity 20 案参考切片继续作为规格；新增 StandaloneDb fixture（简单草图、
  region、cross-sketch ref、pattern/mirror、旧 feature stableId、旧 topology id）。

**实施门**

- AIRR-NAMING 已 Owner approved 2026-12-06；**B0-NAMING schema/迁移设计 +
  D-B0-01..08 已于 2026-12-06 获 Owner 批准**；仍需私有仓 schema/迁移评审、
  shared 缺口 G-01..G-16 处置；CH-N1-01..03、CH-N2-01..04 作为规范附件；
  N5 限定同文档/当前 workspace；X-11 关闭或书面续期；
  `shared → backend → web` 配对版本计划。
- 旧迁移必须默认 `legacy-unresolved`；只有可验证 provenance + hash/revision 证明
  才映射；不得按“当前唯一 ID”或 area/index/nearest/centroid/bbox 兜底。

**必须保持的 fail-closed**

- ID 不透明、文档作用域、永不复用；删除即 tombstone。
- split/merge 只按显式 lineage；多后继 → `ambiguous`。
- 无 head fallback；无第二套数据库/undo/选择权威。
- `PartRef ≠ BodyRef`；kernel FaceId/EdgeId/ECInstanceId/`bodyKey` 不作应用持久身份。

### 3.2 PARAMS 首个切片：shared v2 代数 + 权威求值适配 + v1 兼容

**范围（首个切片）**

- shared：`ParamValue`/`Quantity`/`Dimension`/`ExprWithUnits`/`EvalResult`/
  `Tolerance` 与字段元数据；v1 纯算术 reader 保留；表达式文本与求值快照分离；
  cache/eval key 分字段（`modelingToleranceDigest`、`solverLengthTolerance`、
  `solverAngleTolerance`、`kernelTolerance`）。
- 私有 backend：权威单位/表达式求值、字段校验、变量 history 行（首个切片可为
  只读/双读，不做整表覆写）、公差持久化、cache key。
- web：`ExpressionNumberField`/`feature-expression-field` v2 opt-in、单位显示；
  legacy 路径默认不变。

**实施门**

- AIRR-PARAMS 已 Owner approved 2026-12-06；**P-1=A 与 ADR-0020 边界修订已于
  2026-12-06 获 Owner 批准**；仍需实现级 ADR/schema/迁移评审、私有仓评审与
  P-2..P-8 实施待决项收敛。
- **P-1 `Any`：Owner 2026-12-06 已选择 A（legacy 只读透传；新写拒绝；v2 数值上下文
  拒绝；含 Any 文档可升级 v2，Any 行 `legacyReadOnly`）**；实现关闭条件（ADR-MAP-04
  登记、类型门、错误码、fixture）仍是 B1 工作。原“未选择前实现停在
  `unsupported/fail-closed`”保留为历史。
- P-2 持久表达式形态（文本 + `parserVersion`/`sourceHash`/`defaultUnit`/
  `expectedDimension`，AST 派生）、P-3 变量 history 位置、P-4 双层 `paramsVersion`
  信封、P-5 10 子族 Tolerance 矩阵、P-6 `@itwin/core-quantity` 依赖位置、
  P-8 `propagation` 元数据仍是 **B1 实施门（未批准）**。

**必须保持的 fail-closed**

- `3mm+2deg`、`3mm*3mm`、单位幂次>1、量纲不符、未知高版本 → 结构化拒绝。
- 表达式失败不回退 0；旧纯算术表达式不得被静默按 v2 单位/函数语义重新解释。
- `Tolerance` 只作建模/标注元数据，不得喂给 solver/kernel；弧长/单线距离不适用项拒收。
- `type:"any"` 未定义值模型 fail-closed（直到 P-1 决定）。

### 3.3 QUERY 首个切片：shared 代数 + 文档锚点 resolver + 选择归一

**范围（首个切片）**

- shared：`QuerySpec`/`SelectionSpec`/`SelectionInput`/`CompiledQuery`/
  `QueryResolution`/`QueryVariableRow`/`ResolvedAnchorBinding` 严格 JSON/版本化；
  `ParamValue kind="query"`；`queryHash`/`queryResolutionDigest`；错误码。
- 私有 backend：MS 文档锚点 resolver（body/草图/平面/`RegionRef`/`MateConnectorRef`/
  Query Variable/已物化 `OutputRef`）；preflight；写回重查；旧 FaceRef/EdgeRef/
  BodyRef 数组 dual-read 为 `literal`。
- web：选择输入归一为 `SelectionInput{scope,spec,query}`；toggle/range/box/
  ordered/Reorder 的契约接线；前端候选枚举只作显示/输入辅助。

**实施门**

- AIRR-QUERY 已 Owner approved 2026-12-06；**Q-1 ADR-MAP-06 §2.1 勘误与 Q-2
  CH-Q2-01..05 已于 2026-12-06 获 Owner 批准**（唯一 `PersistentRefV2`，
  ECInstanceId/`bodyKey`/tree-id 仅 legacy；nodeId 创建时分配、持久 opaque、不可变、
  canonical path、digest/错误码）。仍需 Q-7 实现级 ADR（如新增 RPC）、N-4
  schema/迁移 ADR、私有仓 resolver 评审、TopologyRef 身份迁移先于新写、Q-6 前端
  候选收敛、Query Variable history 行（WP-06B/AG4）、X-11 处置。
- GS/op-local runtime 明确不在 AG1/AG2；不得宣称 op2 查询 op1 已实现。

**必须保持的 fail-closed**

- QuerySpec 不含 ECInstanceId、kernel handle、面积/质心/数组下标、屏幕坐标/行号。
- 0 → stale:missing（或 min=0 空集）；1 → ID-first 唯一；>1 → ambiguous；
  不支持 → unsupported；绝不取 first/截断/area/index/nearest/bbox 回退。
- 前端不得自行传播后伪装设计意图；第二套选择权威禁止。
- preview 零写；写回事务内重查 token/租约/digest；不一致零写。
- 未解析/stale/ambiguous/unsupported 阻断 BOM/导出/特征/AI 消费。

### 3.4 SKETCH 首个切片：ADR §0.4 修订 + v2 设计记录 + solver-neutral 契约

**范围（首个切片）**

- 文档：AIRR-SKETCH 按 ADR-MAP-15 §0.4 修订（删除“不需要新增 ADR”、引用
  ADR-MAP-15、重写迁移规则、A8/A10 标注 `blocked on X-05`、补 image/conflict/
  under/Tolerance/reference 负例、更新证据边界）。
- shared：`SketchDefinitionV2`/`SketchVertex`/`SketchConstraint`/`SketchSolveResult`/
  `SketchOutput`/IR DTO 与 `paramsVersion=2`；旧 `Sketch.params` 整体归为只读
  `legacySolvedSnapshot`；错误码。
- 私有 backend：solver-neutral IR、结果信封、专用 Slvs worker/queue、solved-cache、
  迁移/dual-read、preflight；legacy 同步路径只读/灰度回退。
- web/viewer：`Sketch.*` 工具族与拖动/诊断/推断 UI 的契约接线；viewer 只消费
  revision/output，不做身份权威。

**实施门**

- AIRR-SKETCH 与 ADR-MAP-15 已 Owner approved 2026-12-06；**B0-SKETCH schema/
  迁移设计已于 2026-12-06 获 Owner 批准（B0-OD-01）；AIRR-SKETCH §0.4 修订生效**。
  仍需私有仓 schema/迁移评审、X-05/X-11 处置、S-4/AT-12 配额数值（未批准前 AT-12
  记 Not Runnable/No Pass）、NR-008/009/010 与 conic 裁决、FeatureOp envelope
  （AG4/WP-10）依赖登记。
- **X-05 关闭前 A8（拖动一次 undo）与 A10（推断持久 + 可撤销）不得记 PASS**；
  必须有可逆 op 或正式 HITL+审计。
- libslvs GPL-3.0-only 仍 blocked（X-08）；on-prem/客户端前替换绳墨或 Legal 结论；
  专用 worker 不并入通用 GS worker。

**必须保持的 fail-closed**

- v2 design params 禁含 solved 键；旧值只读 `legacySolvedSnapshot`；未知高版本零写。
- `ok:true` 只表示 `solved`；under 默认 `outputEligible=false`；over/failed 不生成输出。
- 不新增 `conflict` status；不持久 `class:"reference"`；image 默认
  `profileEligible=false`。
- 拖动帧零写；松开一次 FeatureOp/一个 undo group；旧帧/旧 session 丢弃；
  commit stale base/lease/digest 零写；worker fault 只杀 worker。
- 建模 `Tolerance` 不进入数值求解；`modelingToleranceDigest` 与 solver/kernel
  容差分字段。
- Region 签名只做 matcher，`RegionId` 由命名服务分配；无 area/index 回退。

---

## 4. 跨域 fail-closed 不变量（所有工作流）

1. **身份**：ID-first、文档作用域、永不复用、tombstone；0/1/>1 显式；无 head
   fallback、无 area/index/centroid/nearest/bbox 回退；`PartRef ≠ BodyRef`。
2. **设计事实 vs 派生 artifact**：solved 坐标/曲线/region/cache 不写回设计 params；
   逻辑身份是 `sketchRevision`/`RegionId`，hash 只做完整性/去重/缓存。
3. **版本**：未知高版本 fail-closed；params 信封层 unknown-key passthrough；语义
   子对象 strict；禁止 zod strip；旧 writer 不得写 v2 文档。
4. **写入**：preview/拖动帧零写；commit 一次事务/一个 undo group；写回重查
   token/租约/digest；stale 零写；失败零变更。
5. **查询/选择**：QuerySpec 不含存储/内核句柄或位置回退；传播由后端算子执行；
   前端只发 seed + rule。
6. **参数/公差**：表达式失败不回退 0；量纲/单位错误拒绝；建模 Tolerance 不是
   solver/kernel 容差；`Any` 未定义前 fail-closed。
7. **草图**：image 默认无 profile；text 需确定性字形成功或 fail；under 输出默认
   不可消费；`ok` 不掩盖 under/over/failed。
8. **许可/边界**：libslvs GPL 仅 SaaS 专用 worker；ACIS 仅 Modeler+Polyhedra；
   STEP/healing 等未授权不接线；公开仓不出现私有路径/源码/密钥/native 证据。
9. **单一权威**：MS 唯一 ID 分配者/写权威；不新增第二套数据库、undo、选择权威、
   QueryEngine；GS/op-local 仅 AG3。

---

## 5. 开放决策与实施待解项

> 以下均**不是**批准前置条件（Owner 2026-12-06 已批准），但仍是实施门/实施待决项；
> 未解决前按 fail-closed 处理。完整清单见 `AG1-OWNER-DECISION-PACKET` §2.4/§3.4/
> §4.4/§5.4/§6.4/§7.4，`ADR-MAP-15` §12，以及各 AIRR §9。

### 5.1 ADR-MAP-15 / SKETCH

| ID | 待决项 | 实施影响/未决时行为 |
|---|---|---|
| B-15-01 / X-08 | libslvs GPL-3.0-only | 仅纯云 SaaS 专用 worker；on-prem/客户端前替换绳墨或 Legal 结论；SBOM/许可清单同 PR |
| B-15-02 / B-15-14 / NR-010 | text 字体/glyph、image 资产管线与 profile 资格 | image 默认 `profileEligible=false`；text 需确定性字形；未裁决前不冻结字段 |
| B-15-03 / S-4 / AT-12 | 拖动 p95、solve deadline、会话/帧率/队列/payload 配额 | 未获 Owner 书面数值前 AT-12 记 Not Runnable/No Pass；不得并入通用 HTTP RPC 限流桶 |
| B-15-04 | 私有 backend 证据不可核验 | K1 `regionId`、worker solver 生产默认、zod strip/D20 需私有仓受控证据指针 |
| B-15-05 | NR-008/009/010、conic §3.6.4 | 裁决前不冻结 skConstraint 绑定、ConstraintType 全集、skImage 字段、conic 分类 |
| B-15-06 | FeatureOp envelope（AG4/WP-10） | 无 `opId/baseRevision/idempotency` 前不得宣称拖动/推断 commit 完整幂等 |
| B-15-07 / X-05 | 非 invertible 草图覆写（失效 2026-12-31） | A8/A10 不得 PASS；需可逆 op 或 HITL+审计 |
| B-15-08 / X-11 | `strict:false`/无握手（失效 2026-12-31） | 旧 writer 可 strip v2 字段；实施前关闭或书面续期；capability handshake + passthrough |
| B-15-09 | SK/Part Studio 规格副本不在公开仓 | schema 冻结前 Owner 副本逐项核对并记录证据 |
| B-15-10 | `PersistentRef{kind:"sketchCurve"}`（OPEN-05） | 未批准前 curve 绑定退化为 owning entity + role |
| B-15-11 | GS/AG3 op-local runtime | 不在 AG1；不得把 op2 查询 op1 写成已实现 |
| B-15-12 / B-15-13 | `legacySolvedSnapshot` 保留/GC、迁移 per-reference 报告规模 | 需保留/压缩/GC 或 Owner 接受增长上限；dry-run 基准 + UI 流程 |

### 5.2 PARAMS

- **P-1 `Any`（硬实施门）**：Owner 必须选择 A 或 B；未选择前实现按
  `unsupported/fail-closed`。**2026-12-06 后续：Owner 已选择 A；ADR-0020 边界修订
  已批准；实现关闭条件（类型门/错误码/fixture/ADR-MAP-04 登记）仍是 B1 工作。**
- P-2 持久表达式形态；P-3 变量 history 位置；P-4 双层 `paramsVersion`；
  P-5 10 子族 Tolerance 矩阵与 `precision:"workspace"` 位置；P-6
  `@itwin/core-quantity` 依赖位置与 link/build 顺序；P-8 `propagation` 元数据；
  ADR-0020 边界修订（已批准）。**P-2..P-8 未批准，仍为 B1 实施门。**

### 5.3 QUERY

- **Q-1（Critical）**：Owner 另行批准 ADR-MAP-06 §2.1 勘误（唯一
  `PersistentRefV2`，ECInstanceId/`bodyKey`/tree-id 仅 legacy）。**2026-12-06 已批准。**
- **Q-2（High）**：采纳 CH-Q2-01..05（nodeId 创建时分配、持久 opaque、不可变、
  canonical path、hash/digest 与 fail-closed 错误码）。**2026-12-06 已批准。**
- TopologyRef 身份迁移先于新写；Query Variable history 行等 WP-06B/AG4；前端候选
  枚举收敛为 seed + QuerySpec；`SketchExternalReferenceDto` 映射规则。**Q-7/N-4/Q-6、
  X-11 与私有 resolver 评审仍是 B1 实施门。**

### 5.4 OD-06 D-I

- **PENDING（数值部分）/ 部分批准（B0 硬不变量）**：性能数值、机器、fixture、seed、
  硬门/仅测性质原均未批准；**2026-12-06 后续 Owner 仅批准 B0 硬不变量作为首切片门**
  （flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener；pick/hover 零服务端调用；
  取消 ≤100 ms 且零半写；冷开 target/head 不变）；绝对候选预算数值仍待首个生产构建
  基线；E-01..E-07 计划时点 not-run（N9C 后续 e2e 结果见文首；D-I 性能测量仍
  not-run）；未批准前不得宣称性能达标或首切片完成。

---

## 6. 跨仓影响

| 层 | 影响 | 实施门 |
|---|---|---|
| `luban-cad/packages/shared` | additive 身份/参数/查询/草图 DTO 与 IR、错误码、版本化 schema；`interfaceVersion` bump；`modeling-contract`/`contract-freeze` 同 PR | 接口冻结矩阵、contract bundle、配对发布；不得单独 `--update` |
| 私有 `luban-backend/modeling-server` | NamingLedger/resolver、params v2、query anchor resolver、solver-neutral IR/worker、迁移/dual-read/preflight、写回重查 | 私有仓实现级 ADR/schema/迁移评审；公开仓只保留类别级说明，不写路径/native 证据 |
| `luban-cad/apps/web` | v2 数值字段/变量表/公差字段、选择模式/ordered/Reorder/Query Variable、草图拖动/诊断/推断 UI 的契约接线 | 默认 off/legacy；不得新增第二套选择/undo/工具状态机；真栈 e2e |
| `luban-cad/packages/viewer` | 草图装饰件消费 revision/output；选择高亮/失效态投影 | 只显示；不持身份/选择权威；随 shared 重建 |
| `luban-cad/packages/editor` | 预期不改；复用标准工具基类/`core-geometry` | 若改导出，登记 + 按顺序重建 |
| `itwinjs-core` / `imodel-native` | 预期不改；不新增 native API/握手 | 若必须改：登记 `ITWINJS_CORE_MODIFICATIONS` + Rush 重建 + native ctest；本计划不授权 |
| Hub / webhook-agent | 无 schema/接口变更（params/BIS 仍 opaque JSON/存储） | 不改 Hub REST 契约 |
| 未来 GeometryService（AG3） | QueryEngine/op-local runtime、id-map/provenance、digest | 不在 AG1；另行 AIRR/ADR |
| release | 不 release；当前源码 RPC **1.88.0**（2026-12-07 R1；1.87.0 为历史）、本地 artifact 1.86.0、已发布 artifact 1.85.0（2026-12-06 时点） | 先重建产物到 **1.88**；contract bundle 已 clean（`15c234d9…`，source `0e04e95d…`）；`verify-stack` 全绿；配对 shared → backend → web |

---

## 7. 测试门与证据阶梯

### 7.1 每域共同退出检查点

1. 对应 AIRR/ADR 已 Owner approved，且实施前文档修订完成（尤其 AIRR-SKETCH §0.4）。
2. 实现级 schema/migration ADR 与私有仓评审通过；迁移/回滚计划与旧 fixture 清单齐备。
3. shared 契约测试 + `tsc` + lint 通过；`modeling-contract-freeze` 与
   `contract-freeze` 同 PR 更新；接口版本 bump 与配对发布计划明确。
4. 私有仓 StandaloneDb/契约测试通过（类别级证据回填公开仓）。
5. 真栈 e2e 通过（真实 MS/Hub/Postgres/Azurite + 独立 web）；jsdom-only 不宣称完成。
6. 负路径/故障注入：stale/ambiguous/unsupported、非法版本、旧 writer strip、
   worker crash、迁移失败、preview 零写、stale commit 零写。
7. 回滚演练：关闭 v2 写、旧 reader 只读、v2 记录只读、迁移报告可回放、无 schema
   downgrade。
8. ACL/写租约/actor 归因进入 changeset/OpLog/audit；错误码 locale-neutral；
   无私有路径/密钥/native 证据。

### 7.2 分域 AT/证据映射（首个切片）

| 域 | 主要 AT/证据 | 当前状态 |
|---|---|---|
| NAMING | AT-01/02/10/21；identity 20 案参考切片；StandaloneDb 旧 fixture | harness 为参考模型；产品/真栈 Not run |
| PARAMS | AT-16；params 22 案参考语料；单位/量纲/公差负例 | runner 存在；参考模型；产品/真栈 Not run |
| QUERY | AT-17/24；query 32 案、gs 11 案参考切片；双 op 用例仅 AG3 | harness 为参考模型；产品/真栈 Not run |
| SKETCH | AT-15/16/22/24；sketch 77 案参考切片；拖动/迁移/负例 | harness 为参考模型；产品/真栈 Not run |
| typed workspace D-I | E-01..E-07；selection mapping/pick/hover/首屏 | **B0 硬不变量已批准为首切片门（2026-12-06 部分批准）；绝对数值 PENDING；E-01..E-07 计划时点 not-run；N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL，性能测量仍 not-run** |

> `scripts/map-harness` 的 23 suites/311 cases 为参考模型自检；shared 基线当前
> （2026-12-07 DOCS-FINAL2 实测）为 **47 files/1620 tests（modeling 34 files/1236）**；
> 历史时点为 46/1578（modeling 34/1233）、43/1363（modeling 31/1018）及 FIX3 的
> 46/1574/1229。均不是产品、真栈、Onshape parity 或 Gate 证据；引用时不得写成
> 产品基线。

---

## 8. 建议检查点与停止条件

### 8.1 检查点

- **B0（跨域准备）**：schema/migration ADR、私有仓设计、旧 fixture/迁移 dry-run、
  测试计划与回滚计划；不写产品代码。**2026-12-06 后续：NAMING/QUERY/SKETCH B0 设计
  与 PARAMS P-1/ADR-0020 已获 Owner 批准；私有仓 B0 设计/评审、fixture 与 dry-run
  仍未完成，B0-EXIT 未通过。**
- **B1（NAMING）**：ledger/resolver/preflight + legacy dual-read 通过 StandaloneDb
  与真栈切片；0 silent retarget。
- **B2（PARAMS）**：v2 代数/求值/公差 + v1 兼容；P-1/P-2 决定并落地；cache key 正确。
- **B3（QUERY）**：QuerySpec/SelectionSpec + 文档锚点 resolver + 选择归一；
  Q-1 勘误/Q-2 规则落地；无 GS 宣称。
- **B4（SKETCH）**：AIRR §0.4 修订 + v2 设计记录/solver-neutral IR/拖动/迁移；
  X-05/X-11 处置；S-4 预算或 Not Runnable。

### 8.2 停止条件（任一触发即停）

- 发现静默改指、半写、假成功、旧 writer strip v2 字段或迁移不可回滚。
- schema/migration ADR 未批准、私有仓证据不可核验、许可项越界。
- X-05/X-11 到期未关闭/续期；libslvs on-prem/客户端打包。
- 真栈 e2e 失败或 jsdom 被当作完成证据。
- 试图以“AIRR 已批准”跳过 schema/迁移/私有仓/clean commit 门。
- 试图一次性全开 Phase B 或宣称 release/Gate/独立意见/格式冻结。

---

## 9. 不宣称

- 不宣称本计划是 release、Gate/Phase B 通过、独立 ARB/Security/Legal 意见、
  格式冻结或实现完成。
- 不宣称产品已实现 NamingService/Solver/QueryEngine/GS/BIS 接线、13 实体、
  拖动、诊断、推断、Region、Assembly、Drawing、PMI、BOM 或 Onshape parity。
- 不宣称 122/153 接口对齐、shared 契约测试（当前 47 files/1620；历史 46/1578、1363、1574）、
  23/311 harness、25/25 run-all 是产品/真栈/Gate 证据。
- 不宣称 D-I 性能达标；OD-06 原 Pending，**2026-12-06 后续仅部分批准 B0 硬不变量，
  绝对数值仍 Pending**；E-01..E-07 计划时点 not-run，N9C 后续 E-01/02/03/05
  PASS、E-04/06/07 PARTIAL（性能测量仍 not-run）。
- 不宣称 B0 批准等于实现：B0-NAMING/QUERY/SKETCH 设计与 PARAMS P-1/ADR-0020 是
  设计/决策层批准；私有 schema/migration review、X-05/X-11/S-4/AT-12/NR-008/009/010/
  conic、paired release 与 clean commit 仍是 B1 实施门/blocked。
- 不宣称 ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs 许可有任何变化。
- 不宣称 G0/G1/G2/G3/Stage 1 有任何状态变化；现行 Gate 保持
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。

---

## 10. 参考（公开）

- `docs/architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/AIRR-AG1-{NAMING,PARAMS,QUERY,SKETCH}-2026-12-06.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
- `docs/architecture/AG1-PHASE-B-STATUS-2026-12-06.md`
- `docs/architecture/MAP-FULL-WBS-2026-12-06.md`
- `docs/architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`
- `docs/DEVELOPMENT-RULES.md`、`docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`、`docs/architecture/CANONICAL-SOURCES.md`
