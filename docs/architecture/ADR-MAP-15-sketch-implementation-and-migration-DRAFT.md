# ADR-MAP-15：草图实现与迁移（实现级 ADR；DRAFT 文件名保留）

> 状态：**Owner approved 2026-12-06（owner-acting，非独立 ARB/Security/Legal）；
> implementation authorized within the scope of this ADR。文件名保留 `-DRAFT` 作为
> 历史标识，不表示仍待批准。**
> 批准记录：`AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-01（签字人 chenjinxian，
> 2026-12-06，“批准全部（Owner 签字）”，非附条件批准）。
> **批准边界：不是独立 ARB/Legal 意见；不是格式冻结；不是实现完成；不是 release；
> 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动。**
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
> 批准前历史：A1 以 Draft/Pending 准备本 ADR；2026-12-06 由 Owner 批准。原开放项
> （§12）保留，转实施待解项，不因批准关闭。
> 日期：2026-12-06
> 任务：AG1 红队 S-1（实现级 ADR 门禁）与 S-2/S-3 契约空洞裁决；Task B-03a。
> 关联：
> - `AG1-AIRR-REDTEAM-2026-12-06.md`（S-1/S-2/S-3、S-4/S-5、CC-1/CC-3/CC-4）
> - `AG1-CONTRACT-HARDENING-2026-12-06.md`（CH-S1-01、CH-S2-01..03、
>   CH-S3-01..05、CH-CC1-01..04、CH-Q1-01、CH-Q2）
> - `AIRR-AG1-SKETCH-2026-12-06.md`；
>   `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`；
>   `AG1-HARNESS-FINDINGS-2026-12-06.md` §2
> - ADR-MAP-05（本 ADR 是其实现级附录）、ADR-MAP-03/04/06/02/01
> - `MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（WP-02/02A–02E/03/05/06/09/10/18；
>   AT-15/16/22/12）
> - `INTERFACE-FREEZE-MATRIX.md`、`DEVELOPMENT-RULES.md`（P0-04/05/06/07/09/10）
> 影响面（类别级）：shared 草图/求解器/拖动契约；web 草图工具/拖动/诊断/推断/
> 选择；viewer 草图装饰件；私有 modeling-server（仅类别级）；无 native 改动、
> 无 Hub schema 改动。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。
>
> **效力（2026-12-06 更新）**：本 ADR 是 ADR-MAP-05 的实现级附录。Owner 已于
> 2026-12-06 书面批准本 ADR，其决定 MAP15-D01..D15 与 §3–§10 实现规则作为
> ADR-MAP-05 的实现解释/补充生效。批准为 owner-acting，不替代独立 ARB/Legal；
> 不冻结 schema/接口，不关闭 Gate，不构成 Phase B 一次性开工授权或 release。
> 与 ADR-MAP-05 及已批准 ADR 原文冲突时，仍以已批准原文为准。AIRR SKETCH 的
> `§0.4` 修订转为实施前文档门（不再是批准条件），未完成前不得进入对应实现。
>
> **公共仓边界**：只使用公开、脱敏事实；不包含私有源码路径、密钥、native 构建
> 证据或客户数据。SK/Part Studio 规格为 Owner 受控副本，不在本公开仓；本文只
> 按章节引用其语义，不逐字复制。

---

## 0. 摘要、决定索引与关闭映射

### 0.1 为什么需要本 ADR（S-1）

AIRR SKETCH 原本文首写“是否需要 ADR：**不需要新增**”（2026-12-06 已更新为引用
本 ADR），但其范围明确包含：

1. 新 drag session RPC（start/frame/cancel/commit）；
2. 新 `SketchDefinition`/`SketchOutput`/`paramsVersion=2` schema；
3. 旧 5 实体/19 约束文档迁移与一次性 nearest-point 重放；
4. solver-neutral IR wire shape、profile/Region 提取规则与撤销分组。

按 P0-04 与 `INTERFACE-FREEZE-MATRIX.md` 的 `LubanCAD schema / params` 行
（“ADR + 迁移 + 旧数据 fixture”），这些变更必须有实现级 ADR 或 Owner 批准的
ADR-MAP-05 附录。**本 ADR 就是该实现级 ADR 的草案。**

- **批准前历史门禁（2026-12-06 前）**：不得新增 drag RPC、不得写 v2 sketch
  params、不得迁移旧文档；只允许契约草案、fixture 与合成参考模型。
- **2026-12-06 批准后**：本 ADR 的实施规则生效；AIRR SKETCH 必须删除“不需要新增
  ADR”表述并引用本 ADR（§0.4 修订作为实施前文档门），S-1 的治理矛盾按本 ADR
  批准记录关闭；实现仍受 §12 未决项、schema/迁移评审、X-05/X-11 处置与配对发布
  等实施门约束。

### 0.2 决定索引

| ID | 决定 | 主要章节 | 对应红队/harness |
|---|---|---|---|
| MAP15-D01 | 本 ADR 作为 ADR-MAP-05 实现级附录；**2026-12-06 已获 Owner 批准**（批准前不产生实现授权为历史语义） | §0、§10 | S-1 |
| MAP15-D02 | `SketchDefinitionV2` 只含设计事实；`paramsVersion=2`；solved 字段禁止进入设计 params | §3 | S-2、CC-1、P-4 |
| MAP15-D03 | 旧 `Sketch.params` 数值整体归类为只读 `legacySolvedSnapshot`；迁移需 provenance + 迁移前 hash/revision 证明；否则 fail-closed | §4 | S-2、N-1、CC-4 |
| MAP15-D04 | 拖动会话协议：帧零写、warm start、旧帧丢弃、松开一次 FeatureOp/undo group、配额/背压、协作式取消 | §5 | S-4、S-5、A8 |
| MAP15-D05 | solver-neutral IR 与专用 worker 边界；MS 唯一写权威；建模公差不是求解输入 | §6 | SK-A5/A12、S-4 |
| MAP15-D06 | profile/Region 提取资格与确定性规则；禁止 area/index 回退 | §7 | SK-A3/A6、S-3 |
| MAP15-D07 | image 默认 `profileEligible=false`；启用条件显式化（NR-010） | §8.1 | S-3 空洞 1 |
| MAP15-D08 | 不新增 `conflict` status；冲突 = `overConstrained` + diagnostics/`conflictRank` | §8.2 | S-3 空洞 2 |
| MAP15-D09 | under-constrained `SketchOutput` 默认不可下游消费；`validity.outputEligible=false` | §8.3 | S-3 空洞 3 |
| MAP15-D10 | 10 个尺寸子族的 Tolerance 适用性矩阵；`precision:"workspace"` 逐尺寸持久 | §8.4 | S-3 空洞 4、P-5 |
| MAP15-D11 | 禁止 `class:"reference"`；来源用 `origin`+`externalRefs`；`SketchBindingRef→PersistentRef` 单一 canonical 转换、禁止双存 | §8.5 | S-3 空洞 5、S-7、OPEN-05 |
| MAP15-D12 | 推断约束提交时持久化 provenance（origin/groupId/sourceOpId）；只推断一次、不重猜 | §9.1–9.2 | SK-A10 |
| MAP15-D13 | accept-as-driven 只能由显式命令改变 driving；求解器永不自动翻转 | §9.3 | SK-A9 |
| MAP15-D14 | 一次用户动作 = 一个 undo group；迁移/重建不进用户 undo；X-05 关闭前 A8/A10 不得记 PASS | §10 | S-5、X-05 |
| MAP15-D15 | 版本列车/写者门：文档级 + 行级 `paramsVersion`、capability handshake、未知键 passthrough、禁止 zod strip | §10.3 | CC-1、CC-5、X-11 |

### 0.3 红队/harness 关闭映射（advisory）

| Finding | 本 ADR 的处置 | 当前状态 |
|---|---|---|
| **S-1**（High） | 提供实现级 ADR，列出 RPC/schema/迁移/undo/配额/测试范围（§0、§3–§11） | **Owner approved 2026-12-06**；S-1 的治理门按本 ADR 批准记录关闭。实施仍受 §12 未决项与 schema/迁移评审约束；AIRR SKETCH §0.4 修订为实施前文档门 |
| **S-2**（High） | 旧坐标整体 = `legacySolvedSnapshot`，只读派生；设计 params 不含 solved；迁移需 hash/revision 证明；drop 规则明确（§3、§4） | 设计层已裁决；本 ADR 已批准（2026-12-06）；**迁移评审 + 旧 fixture 仍待**（实施门） |
| **S-3.1** image | 默认不合格；启用条件与 NR-010 前置明确（§8.1） | 默认 fail-closed 已决；**启用仍待 Owner/规格** |
| **S-3.2** conflict | 不新增 status；冲突用 over + diagnostics + `conflictRank`（§8.2） | 本 ADR 2026-12-06 批准后生效；实施仍受测试门约束 |
| **S-3.3** under 输出 | 默认不可消费；`outputEligible` 策略明确（§8.3） | 本 ADR 2026-12-06 批准后生效；实施仍受测试门约束 |
| **S-3.4** Tolerance | 10 子族矩阵 + `workspace` 持久位置（§8.4） | 本 ADR 2026-12-06 批准；单线距离定义仍待 Owner/规格冻结 |
| **S-3.5** reference | 无 `class:"reference"`；`externalRefs`/`origin`；单一转换（§8.5） | 本 ADR 2026-12-06 批准后生效；实施仍受测试门约束 |
| **S-4**（Medium） | 拖动会话配额/背压/公平队列/协作式取消（§5.4–5.5） | 机制已定；**数值预算待 Owner**（AT-12） |
| **S-5**（Medium） | 一次动作一个 undo group；X-05 退出门（§10.1–10.2） | **C-Cond**：X-05 关闭前 A8/A10 不得记 PASS |
| `AG1-HARNESS-FINDINGS` §2 五项 | 逐项见 §8.1–§8.5 | 同 S-3 |

### 0.4 对 AIRR SKETCH 的修订要求（Owner 已批准；实施前必须完成）

Owner 已于 2026-12-06 批准本 ADR；AIRR SKETCH 必须在实施前完成以下修订（作为
实施前文档门，不再是批准条件）：

1. 文首 ADR 结论改为“需要实现级 ADR：本 ADR”；删除“不需要新增”。
2. §4 跨仓影响改为引用本 ADR 的 RPC/schema/迁移版本列车。
3. §5.1/§5.2 迁移规则按本 ADR §4 重写（`legacySolvedSnapshot`、hash 证明、
   drop 规则、一次性 nearest-point 重放）。
4. §9 待决项逐项引用本 ADR §8；删除已裁决项，保留仍需 Owner/规格裁决项。
5. A8/A10 标注 `blocked on X-05 resolution`；X-05 未关闭前不得记 PASS。
6. A3/A5/A6/A12 增加 image/conflict/under/Tolerance/reference 的负例。
7. 测试证据边界更新：`run-sketch.mjs` 已存在并通过，但仍是合成参考模型，
   不是产品证据。

### 0.5 术语

- **设计事实（design fact）**：用户/Agent 编辑产生并持久化的名义参数、约束、
  引用与分类；是模型的事实源。
- **派生 artifact（derived artifact）**：求解结果、solved 坐标、曲线、region、
  缓存；带 revision/validity，不是设计事实。
- **legacy solved snapshot**：旧 `Sketch.params` 中无法区分 authored/solved 的
  几何数值整体；只读、非设计事实。
- **outputEligible**：`SketchOutput` 是否允许被下游消费；与 `validity.valid`
  （信封/数学有效）分离。

---

## 1. 背景与公开仓可核验事实

### 1.1 当前事实（公开仓可核验）

| 事实 | 位置/表现 | 影响 |
|---|---|---|
| 只有 5 类实体 / 19 类约束 | `SketchEntityDto`（point/line/circle/arc/spline）、`SketchConstraintDto`（19 kind） | 需迁移到 13 实体/完整 catalog；旧 DTO dual-read |
| 实体/约束用 per-sketch 局部整数；前端 `maxId+1` | `SketchCreateTool` 等 | 删除最高 ID 后可复用；旧 int 不能作持久身份 |
| solved 坐标写回 `Sketch.params`；`SketchSolveStateDto.status="ok"` 可与 `dof>0` 并存 | shared RPC/fixture | 必须引入 `SketchSolveResult`/`SketchOutput`，显式 under/over/failed |
| 拖动是客户端整表预览，释放后一次 `updateSketch` 整体覆写 | `internal/sketch-drag.ts`、`useSketchSystem` | 目标：后端帧内求解、帧零写、松开一次 commit；当前不是目标实现 |
| 自动推断只有客户端 coincident 子集（端点/点在线/点在圆），无 provenance | `sketch-auto-weld.ts` | 推断必须持久化且只推断一次 |
| region 是面积降序数组下标，无 `regionId`/revision | `SketchRegionDto`、`FeatureDialog` | 新写必须 `RegionRef{regionId,signature}`；禁止 area/index 回退 |
| `LubanFeatureRpcInterface` **1.87.0**；`shared` `strict:false` | `contract-freeze.json`、X-11 | 契约变更必须 bump + 配对发布；运行时握手缺失 |
| `insertSketch`/`updateSketch` 整体覆写非 invertible | X-05（失效 2026-12-31） | 拖动/推断 commit 前必须补可逆 op 或 HITL+审计 |

私有求解器/K1/后端细节（worker solver 生产默认、legacy 并存、zod strip 逐类型、
D20 缓存）在公开仓**不可核验**（CC-4）；本文只做类别级引用，不作为已验证事实。

### 1.2 规范来源与章节

- **SK v0.6**：13 个 `sk*` 函数 §A.1–A.13（13 实体 + `skConstraint` + `skSolve`）、
  §B.1–B.2；`skImage` 返回值为 §A.12（NR-010 冲突来源）。它是 authoring
  语义参考，不是后端 API。
- **Part Studio v1.1**：§2.5.1（数值输入/单位/表达式）、§2.5.6（Tolerance 11 型/
  precision）、§3.4（line/circle/arc/spline）、§3.5.2（约束全表）、§3.6–3.7
  （草图工具/构造/Use/Intersection/Text/Image/Wrap）、§3.6.4（conic）、
  §3.6.7（text 可被拉伸成实体）。
- 上述规格副本不在公开仓；schema 冻结前必须以 Owner 副本逐项核对字段
  （OPEN-15），不得把章节语义当作已逐字核验。

---

## 2. 范围与非目标

### 2.1 本 ADR 覆盖

1. `SketchDefinitionV2`/`SketchOutput`/`SketchSolveResult` 的 params/schema v2
   与版本信封；
2. 旧 5 实体/19 约束 `Sketch.params` 的迁移与 `legacySolvedSnapshot` 规则；
3. drag session RPC 协议、配额/背压、取消、commit 与 undo 分组；
4. solver-neutral IR wire shape、worker 进程边界、结果信封、缓存键；
5. profile/Region 提取资格与确定性规则；
6. image/conflict/under/Tolerance/reference 五个契约空洞；
7. 推断 provenance、accept-as-driven、undo 分组；
8. 测试矩阵（unit/StandaloneDb/真栈/负例）与回滚；
9. 未决项与阻塞，以及本 ADR 生效后的发布门。

### 2.2 非目标

- 不写产品代码、不改 shared/backend/editor/viewer、不启动 live 栈；
- 不宣称 13 实体/约束全表/拖动/诊断/推断/Region 已实现；
- 不替代 ADR-MAP-06/02 的 QueryEngine/GS op-local 运行时（AG3）；
- 不做 3D mate/装配/工程图/配置产品化（ADR-MAP-12/13/14）；
- 不裁决 libslvs GPL/绳墨替换/Onshape parity；
- 不定义新的 `PersistentRef` 第二套 union；以 ADR-MAP-06 + CH-Q1 勘误为准；
- 不改变 Gate、Stage 1、G0/G1/G2/G3。

---

## 3. 决策 A：Sketch params/schema v2（MAP15-D02）

### 3.1 单一版本信封

采纳 CH-CC1-01 的双层版本信封；草图**不新增第三套版本机制**：

- 文档级：`contractVersion`、`minWriterContractVersion`、`minReaderContractVersion`、
  `writerCapabilities{paramsV2,namingV2,unknownKeyPassthrough}`；
- 行级：`FeatureTreeEntry.paramsVersion?: 1 | 2`、`SketchDto.paramsVersion?: 1 | 2`、
  `FeatureOp.paramsVersion?: 1 | 2`；
- 语义：`1` = legacy（5 实体/19 约束、局部 int、solved 混存）；`2` = 本 ADR；
- 新写只写 2；reader 支持 1/2；未知高版本 fail-closed
  （`PARAMS_VERSION_UNSUPPORTED`/`sketch/high-version`）；
- 文档级与行级版本都进入 cache/eval key（设计包 §4.8）。

### 3.2 `SketchDefinitionV2` 契约草案（非实现代码）

```ts
interface SketchDefinitionV2 {
  sketchId: SketchId;
  paramsVersion: 2;
  plane: SketchPlaneRef;          // 持久引用 + 捕获时 resolvedFrame 快照
  unitSystem: { length: "mm"; angle: "rad" };
  entities: SketchEntityV2[];     // 名义参数 + 可选 exprParams；无 solved 坐标
  vertices: SketchVertexV2[];     // 设计位置/role；无 solved 写回
  constraints: SketchConstraintV2[];
  externalRefs: SketchExternalReferenceV2[];
  origin: { featureInstanceId: FeatureInstanceId; createdByOpId?: string };
  migration?: {
    migrationId: string;
    sourceParamsHash: string;     // 旧 params 的只读快照 hash
    migratedAt: string;           // 审计时间（UTC）
  };
}
```

- 每类实体/顶点/约束的详细字段以 ADR-MAP-05 §2.1/§2.2 与设计包 §1.3/§1.5 为准；
  本 ADR 不重复定义 13 类几何参数。
- **本 ADR 新增的实现级字段**（已随本 ADR 于 2026-12-06 批准）：
  `entities[*].nominalSource?: "user" | "legacySolvedSnapshot"` 与
  `vertices[*].nominalSource?`，默认 `"user"`；仅用于 §4.5 的迁移标注，不是
  solved 字段、不是新身份。若后续 ADR 修订移除该字段，迁移只可保留
  `migration.migrationId` 级标注（更粗），但不得把旧值声称为 authored。
- **2026-12-08 additive 实现级字段（D-2026-12-08-04）**：
  `vertices[*].sharedOwners?: Array<{ entityId: SketchEntityId, role: VertexRole }>`；
  仅用于 §3.6 的跨实体共享顶点身份。单 owner 顶点必须省略；在场时是
  canonical、parser 严格校验的 co-owner/lineage 记录，不是 solved 字段、
  不是第二身份层、不是第二几何存储。
- **设计事实**：名义参数、约束、绑定、引用、分类、表达式意图。
- **派生**：`SketchSolveResult`、`SketchOutput`（solved positions/curves/regions）、
  solved-cache/artifact；不得反写 `SketchDefinitionV2`。
- `unitSystem` 固定 canonical `mm`/`rad`；显示单位属于 UI 投影，不改变设计事实。
- 数值字段遵循 ADR-MAP-04 的 `ParamValue`/`ExprWithUnits`；表达式失败不得回退 0。

### 3.3 设计 vs solved：字段级禁止与 drop 规则

`SketchDefinitionV2` 及其实体/顶点/约束/外部引用中，**禁止**出现：

1. 任何命名为 `solved`/`solve`/`__solved`/`solvedPosition`/`solvedParams` 的键；
2. 求解器写回的整表坐标、solved cache envelope、worker 私有状态；
3. `regions:number[]`、`regionIndex`、面积降序下标/质心/数组下标；
4. libslvs handle/常量/workplane、内核 FaceId/EdgeId、ECInstanceId、`bodyKey`、
   `localEntityId`、`CacheId`/`subEntityId`、屏幕坐标/行号；
5. 旧 params 的 `solved*`/`__solved*` 兼容键（v2 writer 见到即拒绝）。

- **drop 规则**：显式迁移到 v2 后，v2 design params 不复制任何 solved-only
  字段；**无法表示为名义设计字段的 solved-only 状态（worker/缓存/整表解/分支
  簿记）直接丢弃，不迁移**；旧值只保留在旧 params/legacy 子对象中用于双读与
  回滚，或保留为 `legacySolvedSnapshot` 引用（见 §4.1）。求解器不得把旧值当
  权威初值，除非该值作为**一次性、可重建**的 `SketchSolveSeed` 派生 artifact
  （见 §4.5）。
- 违反时零写，错误码：
  - `sketch/legacy-solved-field`（v2 design params 含 solved 键）；
  - `sketch/invalid-envelope`（信封/schema 不合法）；
  - `sketch/backend-specific-handle`（libslvs/内核句柄泄漏）；
  - `sketch/positional-reference`（面积/下标/局部 int 进入设计引用）。

### 3.4 designHash 与序列化

- `designHash = sha256(canonicalJson(SketchDefinitionV2))`，包含 paramsVersion/
  plane/unitSystem/entities/vertices/constraints/externalRefs/migration 元数据；
  **不含** solved artifact、cache、seed artifact。
- 共享顶点（§3.6）的 `ownerEntityId`/`role` 与 canonical `sharedOwners`
  （entityId 严格升序 + per-owner role）全部进入 designHash；同一 owner/role
  语义只能有一种 canonical 数组顺序。旧单 owner 行的 canonical JSON 与
  designHash 逐字不变。
- canonical JSON：对象键排序、`undefined` 省略、数组保序、数字有限、无 locale/
  平台相关格式化。
- params 信封层未知键 `unknownKeyPolicy:"passthrough"`（未来字段不丢）；语义严格
  子对象（判别 union、QuerySpec/SelectionSpec）仍 strict unknown-key fail-closed。
  不得用 `zod strip` 静默丢字段（P0-07/X-11）。

### 3.5 读写规则

| 输入 | reader | writer | 行为 |
|---|---|---|---|
| 无 `paramsVersion`/`1` | v1 dual-read | 不得直接写 v2 | 旧字段只读；显式迁移才写 2 |
| `2` | v2 | v2 | 正常读写；未知键 passthrough |
| `>2` | 拒绝 | 拒绝 | `PARAMS_VERSION_UNSUPPORTED`，零写 |
| v2 文档 + 旧 writer | — | 拒绝/只读 | `CONTRACT_WRITER_TOO_OLD`，不得 strip |
| v2 文档 + 旧 reader | 只读/拒绝 | — | 不得降级解释 |

- 旧 writer 的写者门、capability handshake 按 CH-CC1-02/04；部署/回滚不得让
  无写者门的旧 build 写 v2 文档。
- `shared` `strict:false` **不得**作为忽略新字段的依据（X-11 必须在 Phase B
  前关闭或书面续期，失效 2026-12-31）。

### 3.6 共享顶点身份（2026-12-08 D-2026-12-08-04 修订）

- **契约**：一个 `SketchVertexId` 可由多个 entity 共同拥有。`ownerEntityId`
  + `role` 是 lineage/root owner 及其 role；additive `sharedOwners`
  （`{entityId, role}`，按 entityId code-unit 严格升序、非空、无重复、不含
  root owner）记录其他 co-owner 及各自 role。单 owner 顶点省略该字段。
- **parser/validator（v1 dual-read 与 v2 同规则，v2 要求 canonical `lbid_`）**：
  1. 每个 owner entity 的 `vertexIds` 必须包含该顶点；`vertexIds` 每项必须
     指向该 entity 拥有的顶点（root 或 co-owner），双向 cross-check；
  2. `entity.vertexIds` 内重复条目、重复 owner、非 canonical 顺序、空
     `sharedOwners`、未知 owner、`sharedOwners` 未知键/非法 role 均 fail-closed；
  3. 全局 `(entityId, role)` 顶点分配唯一；shared vertex 的绑定按
     `(entityId, vertexId, role)` 对照该 entity 的 role，不做几何/nearest 回退；
  4. closed-loop 仍只按 `startVertexId === endVertexId`；坐标近重合但 ID
     不同保持 open + `sketch/profile-near-miss`，assembler 不得按坐标合并。
- **写入**：只有本修订后的 writer 可写 shared 顶点；修订前的旧 reader/writer
  build 遇到未知 `sharedOwners` 必须 fail-closed（不得 strip/降级）。新建或 merge/join 编辑
  必须在同一 `applySketchEdit` 批次内 all-or-nothing 重写 vertex rows、
  `entity.vertexIds` 与约束绑定；失败零写。merge 是编辑而不是迁移，不自动发生。
- **迁移**：旧单 owner 设计保持原样、无需迁移，canonical JSON/designHash
  逐字不变；不自动把几何重合的旧顶点合并成 shared vertex（那会改变设计事实）。
- **回滚**：回退 shared parser 后，含 `sharedOwners` 的新 v2 行解析失败
  （未知键/非 owner 引用），下游保持 `sketch/output-unavailable`；旧单 owner
  设计不受影响。不得通过 strip 新字段“兼容”回滚。
- **求解/输出**：solver-neutral IR 可在多个 entity 中列同一 vertexId（各带
  role），但 solver 变量唯一；solved geometry/`SketchOutput.vertices` 每
  vertex ID 一行（lineage owner/role），不复制几何。

---

## 4. 决策 B：旧文档迁移（MAP15-D03，S-2）

### 4.1 旧 `Sketch.params` 的读取语义：`legacySolvedSnapshot`

旧 `Sketch.params`（`paramsVersion=1`）的几何数值**无法区分 authored 与
solver 写回**：同一 `x/y/radius/angle` 字段被两者共用。因此：

1. 旧数值整体归类为 **`legacySolvedSnapshot`**：它是用户当时看到的结果快照，
   **不追溯区分 authored/solved**；
2. 只读；**不得当作新 `SketchDefinitionV2` 的权威设计事实**；不得把其中任何
   坐标标记为“用户设计值”；
3. 保留在原旧 params/legacy 子对象中，**不嵌入 v2 design params**；迁移记录用
   `sourceParamsHash` + `migrationId` 指向它，可回放、可回滚；
4. 旧下游在迁移期可读旧值（只读兼容），但不得把它们当新事实；
5. 新写路径只持久设计记录；solved 坐标只存在于 `SketchSolveResult`/
   `SketchOutput`/solved-cache 等派生 artifact。

**旧 `SketchSolveStateDto` 映射（CH-S2-01）**：

| 旧 status | 条件 | 新 status | 规则 |
|---|---|---|---|
| `ok` | `dof===0` 且残差合格 | `solved` | 可生成 output |
| `ok` | `dof>0` | `underConstrained` | **不得保持 ok**；`ok:false` |
| `conflicting` | — | `overConstrained` | 不生成 output；诊断保留 |
| `failed` | — | `failed` | 不生成 output |
| 其他/未知 | — | `failed` 或 `unsupported` | 结构化诊断；不猜 |

`ok:true` 只能表示 `solved`；不得掩盖 under/over/failed。旧 `ok`+`dof>0` 的
fixture 必须迁移为 under，不得在 UI 显示“完全约束”。

### 4.2 迁移证据规则（hash/revision 证明，默认 fail-closed）

任何旧引用/旧参数向 v2 的映射必须同时满足两个条件（AND）：

1. **可验证 provenance**：OpLog/history 记录、已持久 `stableId`、`regionId`+
   signature、命名记录、拓扑/命名 ledger 等可核验证据；
2. **迁移前 hash/revision 证明**：存在 `preMigrationHash`（旧 params/设计快照
   hash）或 `preMigrationRevision`，且其值与当前旧记录一致；并证明自该引用/
   实体创建以来**没有破坏性编辑**。

缺任一条件 → `legacy-unresolved` + 要求用户重选；**不得**按“当前唯一 ID”
映射，不得用面积/下标/最近点/质心/包围盒兜底。

**破坏性编辑（草图）至少包括**：删除/新增实体；删除/新增/重排 loop；改变导致
region 提取结果变化的几何/约束；split/merge；trim/extend；跨草图引用变更。

**其他规则**：

- 旧 region 面积下标：即使 `sketchRevision` 未变，也必须存在 `regionId` 或可校验
  `RegionSignature`；仅 area index 不构成 evidence。
- `split/merge`：只按显式 lineage；无 lineage 的多后继 → `ambiguous`，不得选
  最大/最近/第一个。
- `cross-sketch`：必须带 `sketchId` + 源 `sketchRevision`；不得全局按 localId 搜索。
- feature：`FeatureTreeEntry.stableId` 只有在唯一映射到 `FeatureInstanceId`
  记录时才可作为 evidence；缺失 `stableId` 且无 FederationGuid/OpLog 证据 →
  `legacy-unresolved`，不得回退树 `id`。

### 4.3 迁移映射表

| 旧事实 | 新契约 | 迁移规则 |
|---|---|---|
| `point/line/circle/arc/spline` | 13 类 `SketchEntityV2` | 旧实体/内联点唯一映射到稳定 ID；无法唯一映射 → `legacy-unresolved` |
| 旧 `spline`（4 controlPoints） | `bezier` | 控制点 → controlPoint[i]；端点 start/end；degree=3 |
| 旧 `spline`（fitPoints 为真源且可证明） | `fitSpline` | 仅当可证明；否则 unresolved；periodic/不支持 → unresolved |
| `SketchRef` 数字 / `(entity,part)` / `{origin:true}` | `SketchBindingRef` | 创建时持久 role；旧 `{origin:true}` → `{kind:"origin"}` |
| 19 kind（含 offset/mirror/slotWidth/length） | 16 行手工 catalog + 尺寸子族 + 工具派生复合 | 逐 kind 显式映射；offset/mirror/slotWidth 只可建 `origin:"constructor"` group 或 unresolved；旧 `length` 无显式子族 → 仅能唯一表达为 minimumDistance 时迁移，否则 unresolved |
| 求解时 nearest-point side/role | 持久 endpoint/side/role | 一次性重放（§4.4）；恰好一个候选才固化；否则 unresolved |
| solved 坐标回写 params | `SketchSolveResult`/`SketchOutput`/solved-cache | 旧值 = `legacySolvedSnapshot` 只读；不进入 v2 design params |
| `SketchSolveStateDto` | `SketchSolveResult` | 按 §4.1 表映射 |
| `SketchRegionDto.area/outerEntityIds` | `RegionRef{regionId,signature}` + `SketchOutput.regions` | 唯一映射才迁移；碰撞/歧义 → unresolved；无 area/index 回退 |
| `SketchExternalReferenceDto`（数字 entityIds/localEntityId/`LubanTopologyId`） | `SketchExternalReferenceV2`（QuerySpec/PersistentRef、sourceRevision/sourceConfig/resolutionState/entityToSource） | 唯一映射才更新；歧义/缺失保留旧投影并 fail-closed；`id`/`options`/`construction`/projected 冗余字段逐项保留或退役（Q-8 仍 open） |
| 旧 `driven` | `dimension.driving=false` | 求解器不消费；UI 只读值 |
| 旧 `expression` | `ExprWithUnits` + `EvalResult` | 不支持表达式 → unresolved；不回退 0 |
| 旧 `value` | `Quantity`（mm/rad canonical） | 非有限/量纲不符 → unresolved |

- 所有新实体/顶点/曲线/约束 ID 由命名服务分配；旧 int 保存到 `legacyIdMap`，
  仅用于旧引用解析，不进入 v2 设计身份。
- 旧 `regions:number[]`/`regionIndex` 新写不得再出现；旧字段只读 dual-read。
- 旧 body/face/edge 引用迁移按 ADR-MAP-03 + CH-Q1；本 ADR 不重定义。

### 4.4 一次性 nearest-point 重放（关键安全规则）

```text
for each legacy constraint needing side/role:
  load the PRE-MIGRATION stored geometry snapshot (not post-migration rebuilt)
  enumerate all candidate bindings under the old nearest-point rule
  if exactly one candidate within the old tolerance:
      persist that (vertexId, role, side) into the new constraint
  else:
      mark legacy-unresolved; require user reselect; do NOT guess
never rerun this replay on subsequent rebuilds
```

- 必须覆盖 coincident/tangent/offset 的负例：两候选、零候选、候选随版本变化。
- 迁移报告记录每个未解析项、候选集与重选动作。
- **禁止**在每次重建/冷开时重跑 nearest-point；那会保留被禁止的行为并制造新的
  静默改指。

### 4.5 迁移输出、`SketchSolveSeed` 与 v2 名义值

- 迁移状态只有：`mapped` / `ambiguous` / `missing` / `unsupported`；只有
  `mapped` 写 v2；其余保留 legacy 只读并要求重选。
- 当且仅当证据成立时，v2 `SketchDefinitionV2` 可以包含从旧快照解码的**名义值**，
  但必须：
  - 标记 `nominalSource:"legacySolvedSnapshot"`（实体/顶点级）与
    `migration.migrationId`；
  - 不声称这些值是用户 authored；
  - 首次用户编辑后清除该标记，转为 authored；
  - 这些值不是 solved 字段，但仍进入 `designHash`（因为它们是迁移后设计记录
    的一部分）。
- 可选 `SketchSolveSeed` 派生 artifact（branch/初值）可记录拖动/分支的 warm
  start；可重建、非设计事实、不进 design params；不得成为唯一事实源。
- 迁移记录至少含（CH-N1-02）：
  `legacyKind`、`legacyKey`、`sketchId`、`sketchRevision`、`paramsVersion`、
  `preMigrationHash`/`preMigrationRevision`、`extractorVersion`（region）、
  `resolution`、`evidenceHash`、`migrationId`、`createdAt`。

### 4.6 事务/审计/回滚

- 迁移/重建**不进用户 undo 栈**；失败零写；旧文档保留原字段。
- 迁移 dry-run/report 可回放；不批量改写旧文档。
- 破坏性 remap/拒绝/迁移报告写审计/OpLog，带真实 actor 归因。
- 回滚：保留 legacy reader；v2 记录只读；不做 schema downgrade；禁止把 v2
  `SketchDefinition` 展开回旧 solved params 冒充等价回滚。
- 迁移期不冻结 manifest/schema/ports；旧 fixture 至少覆盖简单草图、弧/切点/
  偏移绑定、样条、external refs、旧 solved 坐标和负例。

---

## 5. 决策 C：拖动会话协议（MAP15-D04，S-4）

### 5.1 RPC/方法（additive；名称以 shared 契约评审为准）

| 方法 | 输入（要点） | 输出（要点） | 持久写 |
|---|---|---|---|
| `startSketchDrag` | `sketchId`、`baseRevision`、`baseSolveHash`、`draggedSet`、`initialParams`、`deadlineMs` | `sessionId`、server limits（maxDeadline/frameRate/quota） | 否 |
| `solveSketchDragFrame` | `sessionId`、`frameSeq`（严格单调）、`dragged[{vertexId,target}]`、`deadlineMs`、`cancelToken?` | `frameSeq`、`status`、`vertexPositions`、solve summary（dof/status/diagnostics）、`stale` | 否 |
| `cancelSketchDrag` | `sessionId` | `{cancelled:boolean}`（幂等） | 否 |
| `commitSketchDrag` | `sessionId`、`frameSeq`、`expectedSolveHash`、`expectedSketchRevision`、`designDelta` | `FeatureOpResult` + 新 `sketchRevision` | 是（一次 FeatureOp） |

- 所有方法走同一认证/ACL/写租约口径：start/frame/cancel 需要 `doc.read`；
  commit 需要 `doc.write` + 写租约（与 FeatureOp 一致）。
- **commit 也可以实现为 FeatureOp**（`commitSketchDrag`）；若 Owner 决定不新增
  op，则复用 `updateSketch` 的显式 drag 模式，并证明可逆/审计；不得把客户端
  solved positions 直接写入 params。
- 新 RPC/DTO 必须 bump `interfaceVersion`（CCB 版本列车，1.88.0 仅为占位）并
  更新 `contract-freeze.json`；shared → backend → web 同批发布，禁止单独
  `--update`。

### 5.2 帧语义（零写、warm start、旧帧丢弃）

1. **零持久写**：帧内不创建 BriefcaseTxn、不写 BIS/params、不产生 changeset/
   OpLog/undo 条目、不触发 region/profile 重算（除非显式预览请求）。
2. **warm start**：`initialParams` 来自上一帧/已持久 solve seed；服务端校验
   其与 `baseRevision`/`baseSolveHash` 一致；不一致不采用。
3. **dragged-set**：每帧只发被拖动顶点的目标位置；求解器应用
   `minimizeMovement`/显式锚定/反翻转策略；非拖动实体的 solved 结果只回显。
4. **帧序**：`frameSeq` 严格单调；服务端对 `frameSeq <= lastApplied` 返回
   `stale:true` 且不求解（或直接丢弃）；客户端只应用最新帧，旧响应/旧 session
   响应必须丢弃（防 stale-clobber）。
5. **会话刷新**：若 `baseRevision` 变化（其他 op/undo/push/config/lease），
   服务端返回 `sketch/drag-session-stale`，会话终止；不得把新会话结果覆写。
6. **失败显示**：帧求解失败/超时/worker fault 时保留上一帧显示 + 诊断；不得
   假成功或把部分解当 valid。
7. **超时**：`deadlineMs` 由服务端 clamp 到上限；超时返回 `cancelled`/`failed`，
   不阻塞事件循环；协作式取消（见 §5.5）。
8. **无 solved 坐标入库**：帧结果只在内存/响应中；不写 design params、不写
   `SketchOutput` artifact、不生成 valid output。

### 5.3 松开提交：一次 FeatureOp / 一个 undo group

- **只在鼠标释放时 commit**；拖动过程中零 commit。
- commit 校验：`sessionId`、`baseRevision`、`frameSeq`、`expectedSolveHash`、
  写租约/ACL/当前 token；任一不符 → 零写 + 结构化错误。
- 后端**重解**（不信任客户端 solved positions）；通过后以一个 FeatureOp/
  BriefcaseTxn 写入：
  - 用户显式拖动的自由 DOF 的**最小设计 delta**（例如被拖线的端点、被拖圆的
    圆心/半径）；
  - 分支选择所需的 `SketchSolveSeed` 派生 artifact（可重建）；
  - **不写**非拖动实体/约束的整表 solved 坐标；
  - 约束导致的几何变化仍由重解产生，作为 `SketchOutput`/artifact 暴露。
- 返回 `FeatureOpResult` + 新 `sketchRevision`；一次用户动作一个 undo group。
- 若拖动顶点被约束完全决定，commit 可只记录 seed/无设计 delta，由后端重解得到
  最终几何。
- stale base/lease/digest 不一致 → 零写；cancel 后 commit 拒绝。
- commit 的幂等性依赖 FeatureOp envelope（`opId/baseRevision/idempotency`）；
  当前 envelope 未实现，必须登记为 AG4/WP-10 前置，**不得伪造幂等**。

### 5.4 配额、背压与公平性

| 机制 | 规则 | 数值 |
|---|---|---|
| 每会话 in-flight | 最多 1 个求解帧；客户端合并/最新帧优先 | 固定机制 |
| 每会话队列 | 深度 1；旧帧直接丢弃，不排队 | 固定机制 |
| 每用户会话数 | 有上限；超限拒绝新会话 | **待 Owner（S-4/OPEN-12）** |
| 帧率 | 服务端接受上限；超限丢弃/背压 | **待 Owner** |
| 帧 payload | 顶点数量/消息大小上限；超限拒绝 | **待 Owner** |
| deadline | 服务端 clamp；最大 deadline | **待 Owner** |
| 会话空闲超时 | 释放 worker/队列槽 | **待 Owner** |
| 全局队列 | 有界；按用户/会话公平调度；防饿死 | 固定机制 |
| 限流分桶 | 拖动帧走独立 token bucket，**不受**普通 HTTP RPC 的
  100 req/15min 限制直接拒绝 | 固定机制 |
| 过载响应 | `sketch/drag-backpressure` + `retryAfterMs`；不阻塞事件循环 | 固定机制 |
| 恶意/越权 | 会话绑定 user+document+connection；越权/伪造 sessionId 拒绝 | 固定机制 |

- 配额数值在 Owner 以 AT-12 书面批准前只能记录、不能宣称交互达标；未批准前
  AT-12 记 **Not Runnable/No Pass**。
- 不得把拖动帧并入通用 HTTP RPC limiter 的 100/15min 桶；也不得因此绕过
  认证/ACL/审计。

### 5.5 取消与 worker 故障

- **协作式取消**：`cancelToken`/`cancelSketchDrag` 标记会话；in-flight 求解
  可以完成但结果丢弃；不宣称硬取消/in-flight 强杀已实现。
- cancel 幂等；cancel 后 commit 拒绝；会话资源（队列/worker 槽）释放。
- worker crash/fault：只杀该 worker；MS 存活；会话标 `faulted`；last-healthy
  仅显示、不可消费；重启退避。
- 会话过期/连接关闭：自动取消并清理；不产生 undo 条目。

### 5.6 失败语义表

| 场景 | 持久写 | 输出/消费 | 返回 |
|---|---|---|---|
| start baseRevision 已过期 | 0 | 无 | `sketch/drag-session-stale` |
| 帧 `frameSeq` 旧/重复 | 0 | 丢弃 | `stale:true`（或直接空响应） |
| 帧超时/取消 | 0 | 保留上一帧显示 | `cancelled`/`failed` |
| 帧 worker fault | 0 | 保留上一帧显示；op fault | `sketch/worker-fault` |
| 队列满/超配额 | 0 | 保留上一帧显示 | `sketch/drag-backpressure` + retry |
| commit stale base/lease/digest | 0 | 拒绝 | `sketch/drag-commit-stale` |
| commit 后 worker 重解 failed/over | 0（不写设计） | 无 SketchOutput | `SketchSolveResult` 诊断 |
| cancel 后 commit | 0 | 拒绝 | `sketch/drag-session-cancelled` |

---

## 6. 决策 D：求解器中立 IR 与 worker 边界（MAP15-D05）

### 6.1 `SolverNeutralSketchIR`（契约草案，非实现代码）

```ts
interface SolverNeutralSketchIR {
  irVersion: "solver-neutral-sketch-ir-v1";
  sketchRevision: SketchRevision;
  designHash: string;
  paramsVersion: 1 | 2;
  plane: SketchPlaneFrame;          // 已解析局部系；不含 workplane handle
  unitSystem: { length: "mm"; angle: "rad" };
  seed: number;
  tolerances: { length: number; angle: number };  // solverLength/AngleTolerance
  iterationBudget: number;
  deadlineMs?: number;
  entities: Array<{
    id: SketchEntityId;
    kind: SketchEntityKind;
    params: SketchEntityGeometry;   // 名义值；不含 libslvs handle/常量
    vertices: Array<{ id: SketchVertexId; role: VertexRole }>;
    construction: boolean;          // 仍参与求解
    exprDependencies?: string[];
  }>;
  constraints: Array<{
    id: SketchConstraintId;
    kind: ManualConstraintKind;
    bindings: SketchConstraintBinding[];   // 持久 (id, role, side)
    dimension?: {
      subfamily: DimensionSubfamily;
      nominal: Quantity;            // 已求值；不传建模 Tolerance
      driving: boolean;
      branch?: string;
    };
    continuity?: "G1" | "G2" | "G3";
    origin: "user" | "constructor" | "projected" | "imported";
    groupId?: string;
    sourceOpId?: string;
  }>;
  draggedSet: Array<{ vertexId: SketchVertexId; target: SketchPoint2 }>;
  initialParams?: SolvedVertexParams;  // warm start
  motionPolicy?: {
    minimizeMovement?: boolean;
    anchorVertices?: SketchVertexId[];
    preventFlip?: boolean;
  };
  modelingToleranceDigest?: string;   // 仅审计；不进入数值求解
}
```

**硬规则（ADR-MAP-05 §2.3）**：

- IR 中不得出现 libslvs 常量、数值 handle、workplane、首点锚定语义、4-state
  映射；不得把建模 `Tolerance`（fit/deviation/limits 等）作为几何求解输入。
- 约束按稳定顺序传给求解器（`createdSeq`/ID 的确定性顺序）；不得依赖 Map/
  对象属性迭代顺序。
- `initialParams`/`draggedSet` 只来自受控求解会话，不从客户端自由文本读入。
- `seed`、`solverId`/`solverVersion`、length/angle tolerance 进入结果 envelope
  与 cache key；同 design/config/solver 版本/seed 必须复现同一解。

### 6.2 专用 worker 与进程边界

- 草图求解只走**专用 Slvs worker**（或未来绳墨专用 worker），不得并入通用
  GS kernel worker，也不得在 MS 事件循环内同步执行全表求解。
- worker：有界队列、watchdog/heartbeat、结构化 crash receipt、重启退避；
  崩溃只杀该 worker，MS 存活。
- MS 是唯一写权威：读设计、构造 IR、校验 envelope、写回 BriefcaseTxn；
  worker 不持 briefcase、不写 BIS/params、不面向用户、不持有用户 ACL。
- 未来绳墨后端可插拔；SLVS 专有物不得越过 worker 边界（ADR-MAP-05、ADR-G2-06）。
- legacy 同步 libslvs 路径：保留只读/灰度回退，不成为新契约一部分；
  worker-backed 路径逐步成为全部产品路径；生产默认/containment 关闭前不得称
  “异步已全覆盖”；没有通用 in-flight 硬取消，只有协作式取消/队列级超时。

### 6.3 结果信封与状态语义

```ts
type SketchSolveStatus = "solved" | "underConstrained" | "overConstrained" | "failed";
```

| status | 含义 | `ok` | `validity.valid` | `outputEligible` | 下游 |
|---|---|---|---|---|---|
| `solved` | 残差在容差内，DOF=0 | true | true | true | 可生成 `SketchOutput`；按 revision 消费 |
| `underConstrained` | 残差在容差内，DOF>0 | false | true（数学有效） | **false（默认）** | 显示/测量/诊断；不得特征/BOM/导出/装配/AI 消费（§8.3） |
| `overConstrained` | 冲突/冗余/rank>DOF | false | false | false | 不生成输出；诊断可显示；accept-as-driven 后可重解 |
| `failed` | 不收敛/迭代/超时/worker fault/非法 IR | false | false | false | 不生成输出；last-healthy 仅显示 |

- `SketchSolveResult` 至少含：`sketchRevision`、`designHash`、`config`、`status`、
  `dof`、`residualMax`、`iterations`、`solverId`/`solverVersion`、
  `lengthTolerance`/`angleTolerance`、`seed`、`diagnostics`、
  `failedConstraintIds`、`redundantConstraintIds`、`conflictRank`、
  `acceptedAsDrivenIds`、`solvedHash`、`validity`、`solved`。
- `ok:true` 只能表示 `solved`；不得用 `ok:true` 掩盖 under/over/failed。
- `solvedHash` 覆盖 envelope + solved 输入；`validateSolveEnvelope` 必须重算并
  比对；不匹配 `sketch/solve-envelope-invalid`。
- `dof` 与状态一致：solved/over 时 0；under 时 `baseDof-rank>0`；failed 时 0
  （未定义）并带诊断。
- `conflictRank` 确定性排序：建议键
  `(failureClass: failed < redundant, createdSeq, constraintId)`；rank 从 1 递增，
  每次求解可复现；不得依赖未排序 diagnostics 的副产品。

### 6.4 缓存键与失效

| Key | 组成 | 说明 |
|---|---|---|
| `SketchSolveKey` | irVersion + designHash + paramsVersion + configDigest + solverId/Version + solverLengthTolerance + solverAngleTolerance + seed + mode + initialParamsDigest + draggedSetDigest | 仅求解相关；**不含 modelingTolerance** |
| `SketchOutputKey` | SketchSolveKey + solvedHash + extractorVersion + profileTolerances(digest) | 派生输出/region artifact |
| `ArtifactKey` | content hash（SHA-256 bytes） | 完整性/去重；不是逻辑输出身份 |

- cache 命中不等于当前：必须校验 designHash/sketchRevision/config/solver
  version/tolerances/seed；任一不符即丢弃重算。
- failed/over 诊断可缓存供 UI 复现，但**永不**产生 `SketchOutput`/valid artifact。
- solved 坐标/曲线/region 作为 content-addressed artifact；逻辑身份仍是
  `sketchRevision`/`RegionId`；hash 只做完整性/去重/缓存。
- 建模公差、求解公差、内核公差分字段命名（`modelingToleranceDigest`、
  `solverLengthTolerance`、`solverAngleTolerance`、`kernelTolerance`），不得
  用未限定 `tolerance` 混淆。

### 6.5 许可与公开边界

- libslvs **GPL-3.0-only，仅纯云 SaaS 专用 worker**（X-08，仍 blocked）；
  on-prem/客户端交付前必须替换为绳墨或取得独立 Legal 结论。
- SBOM/许可清单同 PR；不把 GPL/native 证据写入公开仓。
- 本 ADR 只定义 solver-neutral 契约，不宣称绳墨可用或任意第二后端已接入。

---

## 7. 决策 E：profile/Region 提取（MAP15-D06）

### 7.1 实体资格矩阵

| 实体/来源 | class | profile 资格 | 规则 |
|---|---|---|---|
| point | normal | false | `pointHasNoProfile` |
| line/arc/bezier/fitSpline/ellipticalArc/polyline(open) | normal | true，但需组装闭环 | 开线输出 wire，不是 region |
| circle/ellipse/regularPolygon/rectangle/polyline(closed) | normal | true | closedSingle/loop |
| 任意 construction | construction | false | `constructionExcluded`；仍参与约束/求解 |
| text | annotation | **按 kind 可 true** | 每个 glyph contour 必须闭合/非自交/非零面积；无效 contour 只拒该 profile |
| image | annotation | **默认 false** | `sketch/profile-image-not-eligible`；启用条件见 §8.1 |
| 投影/导入普通几何 | normal（按 kind） | 逐条按 kind + derivation + `resolutionState==="resolved"` | 不 blanket 排除；未解析 false |
| 未解析 external | 任意 | false | `sketch/external-reference-unresolved` |

- `class` 只有 `normal|construction|annotation`；**禁止 `class:"reference"`**
  （§8.5）。
- `profileEligible` 是有效资格（extractor 可重算），不是“是否参与约束”。
- 文字（text）按 Part Studio §3.6.7 可被拉伸成实体；`profileEligible` 按 kind
  可为 true，但依赖字体/glyph 提供方（见 §12）。

### 7.2 提取语义

- **构造排除**：construction 永不产生边/loop/region；仅含构造几何的 profile
  请求 fail-closed（`sketch/construction-excluded`）。
- **开/闭**：闭环必须由持久顶点身份首尾相等 `startVertex === endVertex` 判定；
  多实体闭环（四线矩形、弧环）要求相邻实体引用同一 `SketchVertexId`（§3.6
  shared vertex），由 assembler 按精确 ID 组装，不按坐标配对。显示容差/视觉
  接近不得闭合 loop（`loopNearMiss` 仅诊断）；开线输出 wire；solid profile
  默认拒绝开 wire（`sketch/profile-open`）。
- **自交**：闭环边界精确自交 → `sketch/profile-self-intersect` fail-closed；
  不得选“较大/较小”区域。优先复用 `@itwin/core-geometry` 精确 curve-curve
  相交；不支持的曲线类型 → `sketch/profile-intersection-unsupported`，不得用
  采样折线冒充。
- **嵌套/孔**：even-odd 深度确定 outer/hole；交叉/边界相触 →
  `sketch/profile-ambiguous-nesting`；不得按面积排序猜孔。
- **degenerate**：零面积、重复塌缩、零长度段、单线首尾重合 →
  `sketch/profile-degenerate`/`sketch/degenerate-segment`；不得输出零体积。
- **text**：每个 glyph contour 必须 `closed`、点数 ≥3、非自交、面积 >
  `areaTolerance`；无效 contour 只拒该 profile（`sketch/text-glyph-invalid`）；
  字体不可用 → `sketch/text-glyph-missing`，不得用占位字形冒充。
- **image**：默认拒绝（§8.1）；`imageId` 与 corner IDs 分开（NR-010 未裁决前
  不得冻结字段）。
- **投影/导入**：按 kind + derivation + resolutionState 逐条判定；未解析即拒收。
- **确定性**：loop token 规范化为 `(sourceStableId, direction, loopRole)`；
  方向由有符号面积符号确定；闭环 token 旋转到字典序最小起点；region 排序按
  签名，不按面积；同一输入 + extractorVersion/tolerances ⇒ 同一 region 顺序与
  签名。

### 7.3 RegionRef 与命名

- `RegionSignature = outer + holes` 的 canonical token set；不含 area/centroid/
  boundary anchor/region ordinal/fragment count。
- `RegionId` 由命名服务分配并持久；签名只做 matcher/一致性校验。
- **ID-first**：先按 `regionId` 找唯一 region，再校验 signature；签名碰撞
  （对称 spline/多交叉）必须确定性归属或 fail-closed；不得 area/index 回退。
- 新 FeatureOp 不得写 `regions:number[]`/`regionIndex`；旧字段只读 dual-read。
- preflight：拟议编辑 → 重新 extract → 解析所有依赖 RegionRef；唯一且身份不变
  才允许写入（ADR-MAP-03 §2.5）。

### 7.4 profile 容差分离

- `displayTolerance`（UI/视觉）、`geometricClosureTolerance`（持久顶点闭合/
  退化判定）、`areaTolerance`（零面积判定）分开命名；均不是求解器
  length/angle tolerance，也不是建模 `Tolerance`。
- `extractorVersion` + profile tolerances 进入 `SketchOutputKey`；不得把显示
  容差当几何闭合容差。

---

## 8. 决策 F：五个契约空洞裁决（S-3）

### 8.1 image profile eligibility（MAP15-D07）

**默认：image 不具备 profile 资格。**

- `image.profileEligible=false` 默认；profile 提取拒绝并返回
  `sketch/profile-image-not-eligible`；
- 不得用占位/近似轮廓/位图边界/位图 alpha 猜测冒充 profile；
- **启用条件（缺一不可）**：
  1. Owner 依据 SK §A.12 与 Part Studio image/Text/Image/Wrap 语义给出书面
     规格补遗或新 ADR，明确 image 是否可形成 profile（栅格边界 vs 矢量追踪）、
     追踪/阈值/分辨率/嵌套/孔规则与确定性输出；
  2. 定义显式 `imageProfileSpec`（asset resolution、placement 可逆、阈值、
     opt-in 开关），且默认关闭；
  3. 解决 NR-010：确认 `skImage` 返回值是否含角点 ID，冻结 `imageId` 与
     `cornerIds` 的身份/字段分离；
  4. 测试覆盖有效 trace、空/退化、不可逆 placement、低分辨率、自交与嵌套
     负例；
  5. 该能力作为 ADR-MAP-05 附录/新 ADR 批准，不得由实现默认启用。
- 在启用前，image 可作为 annotation 实体存在/显示，但不得进入 region/profile，
  也不得被下游拉伸/查询为 profile。
- `imageId` 与 corner IDs 必须分开；NR-010 裁决前不得冻结 image 字段。

### 8.2 conflict 语义（MAP15-D08）

**不新增 `conflict` status。**

- `SketchSolveStatus` 固定为
  `solved | underConstrained | overConstrained | failed`；
- 冲突表达为 `status:"overConstrained"` + `diagnostics`
  （`sketch/conflicting-constraints`、`sketch/redundant-constraint`、
  `sketch/duplicate-constraint`）+ `failedConstraintIds`/
  `redundantConstraintIds`/`conflictRank`；
- `ok:false`；`validity.valid=false`；不生成 `SketchOutput`；
- `conflictRank` 真实确定性排序（见 §6.3），不是未排序 diagnostics 的副产品；
- 若未来要独立 `"conflict"` status，必须修订 ADR-MAP-05 并统一所有消费者；
  Phase B 不引入。
- 旧 `conflicting` status 映射到 `overConstrained`；不得保留旧 `ok:true`。

### 8.3 under-constrained `SketchOutput` 可消费性（MAP15-D09）

**默认：under-constrained 输出不可被下游消费。**

- 定义分离：
  - `validity.valid` = 信封/数学有效（under 时可为 true）；
  - `validity.outputEligible` = 可被下游消费；
  - 下游谓词必须是 `validity.valid && validity.outputEligible`。
- 策略表：

| status | validity.valid | outputEligible | 下游行为 |
|---|---|---|---|
| `solved` | true | true | 可消费（特征/BOM/导出/装配/AI） |
| `underConstrained` | true | **false（默认）** | 可显示/测量/诊断；下游消费返回 `sketch/solve-not-consumable` |
| `overConstrained` | false | false | 不生成输出 |
| `failed` | false | false | 不生成输出 |

- `SketchOutput` 可在 under 时生成供显示/测量，但不得进入特征求值、BOM、
  导出、装配、AI；
- `solveStatus` 必须原样暴露；UI 不得显示为“完全约束”；
- 若未来允许用户显式接受欠定输出，必须新增契约字段/ADR（例如
  `outputEligiblePolicy:"explicitUserAccept"` + 审计），不能默认放开；
- 迁移期旧下游读旧 solved 值只读兼容，但不得作为新事实或新输出。

### 8.4 Tolerance 适用性矩阵与 `workspace` precision（MAP15-D10）

**原则**：建模 `Tolerance` 只作建模/标注元数据，不是数值求解输入；不适用项
必须拒收，不得“接受但不使用”或静默剥离。

| 尺寸子族 | 量纲类 | Tolerance 适用 | 规则/诊断 |
|---|---|---|---|
| horizontal | length | 是 | 线性公差（length `Quantity`） |
| vertical | length | 是 | 线性公差 |
| minimumDistance（两实体） | length | 是 | 线性公差；不得冻结偶然最近点对 |
| minimumDistance 的“单线距离”退化（单个 line/单实体/无第二对象） | length | **否** | `sketch/tolerance-not-applicable` |
| angle | angle | 是 | 角度公差（angle `Quantity`）；`branch` 显式 |
| diameter | length | 是 | 线性公差；>0 |
| radius | length | 是 | 线性公差；>0 |
| arcLength | length | **否** | `sketch/tolerance-not-applicable` |
| splinePoint | length | 是 | 按持久 fitPoint/controlPoint ID 的点距线性公差 |
| sketchToPlane | length | 是 | 有符号距离；external plane 必须 resolved/pinned |
| centerline | length | 是 | 中线必须 construction line；线性公差 |
| 未列/未知子族 | — | 否 | `sketch/unsupported-dimension-kind` |

- 线性子族只接受 length `Quantity`；角度子族只接受 angle `Quantity`；量纲不符 →
  `sketch/tolerance-semantics-mismatch`/`sketch/invalid-tolerance`。
- 上表以 ADR-MAP-04 §2.5“单线距离、弧长不可”为下限；若 Owner/规格给出更精确的
  单线距离定义，按其调整适用集合，但不得把不适用项静默接受。
- **`precision:"workspace"` 持久位置**：作为该尺寸 `Tolerance.precision` 的
  **字面值**持久（ADR-MAP-04 §2.5 已允许 `number | "workspace"`）；显示时由
  workspace 设置解析；AG1 不建立全局 side table；解析后的显示值不进入
  solver/kernel/cache 数值容差分量；`modelingToleranceDigest` 对字面值
  `"workspace"` 计算，不随 workspace 显示设置变化。
- 不适用项拒收并给结构化诊断，不得静默剥离；`Tolerance` 不得作为 solver/
  kernel 输入；cache key 分字段（§6.4）。

### 8.5 reference 术语与 canonical 转换（MAP15-D11）

**持久 `class` 只有 `normal | construction | annotation`；禁止
`class:"reference"`。**

- 投影/导入来源用 `origin:"projected"|"imported"` + `externalRefId`/
  `externalRefs[]` 记录；“reference”只允许作为 UI/投影的**派生显示分类**，
  不得持久化为 class。
- `SketchBindingRef` 用于草图内部约束/尺寸绑定；跨域查询/选择/外部引用只用
  `PersistentRef`；只允许单向转换，**禁止双存**。转换目标以 ADR-MAP-06 的
  `PersistentRef` + CH-Q1-01 勘误草案为准；在勘误批准前，本 ADR 只定义方向，
  不新增第二套 `PersistentRef`。

| `SketchBindingRef`（草图内持久） | 转换目标（跨域 `PersistentRef`） | 规则 |
|---|---|---|
| `{kind:"vertex", id, role}` | `{kind:"sketchVertex", scope, sketchId, entityId, vertexId, role}` | 唯一方向；携带完整 `RefScope` |
| `{kind:"entity", id}` | `{kind:"sketchEntity", scope, sketchId, entityId}` | 唯一方向 |
| `{kind:"origin"}` | `{kind:"sketch", scope, sketchId}` + `role:"origin"`（或专用 origin ref） | 旧 `{origin:true}` 归一 |
| `{kind:"external", ref}` | 原样 `PersistentRef`（带 `refVersion`/`scope`） | 不重复包装 |
| `{kind:"curve", id}` | owning entity + role（默认）；若 Owner 批准 `PersistentRef{kind:"sketchCurve"}` 扩展则用扩展 | **OPEN-05**；未批准前不得引入第二套曲线引用 |

- 转换函数必须在 shared 单一实现（如 `toPersistentRef(binding, scope)`），
  前后端不得各写一份；
- 同一绑定不得同时持久 `SketchBindingRef` 与等价的 `PersistentRef`；
  JSON 序列化全文扫描测试必须证明无重复表示；
- 旧 `SketchExternalReferenceDto` 的数字 `entityIds`/`localEntityId`/
  `LubanTopologyId` 只在 legacy；v2 用 `source: QuerySpec|PersistentRef` +
  `sourceRevision`/`sourceConfig`/`resolutionState`/`entityToSource`；唯一映射
  才更新，否则 fail-closed（Q-8 的完整字段映射仍 open）。

---

## 9. 决策 G：推断与 accept-as-driven（MAP15-D12/D13）

### 9.1 自动推断规则与 provenance

- 规则表（绘制期）：H/V、midpoint、parallel、perpendicular、coincident
  （端点/点在线/点在圆）、tangent（G1）、quadrant、Use/Intersection；每条规则
  需正/负例与抑制键规则。
- 推断结果在**提交时**转成真实 `SketchConstraint` 行：
  - `origin:"constructor"`；
  - `groupId` = 一次绘制手势/操作组；
  - `sourceOpId` = 提交 FeatureOp id（若 envelope 尚无 opId，登记为 AG4/WP-10
    前置，不伪造幂等）；
  - `inference.rule`/`suppressKey`/`confidence`（可选）；
  - `deletable` 与用户手工约束一致（默认 true，关键构造关系可 false）。
- 推断**只发生一次**：加载/重建/冷开时读取已持久约束，不得按几何重新猜测；
  抑制键可关闭规则；抑制后不得在后续版本复活。
- 推断引擎不得成为第二套约束权威：推断行与手工行使用同一 `SketchConstraint`
  schema、同一求解器 IR、同一 undo/审计路径。
- 当前 `sketch-auto-weld.ts` 的客户端 coincident 扫描只作输入辅助；产品化后
  必须纳入上述 provenance 模型，不得保持“每版重算、无来源”。

### 9.2 抑制与重放

- 抑制键（`suppressKey`）持久化；用户关闭某规则后，同一手势/上下文的推断
  不得复活；跨文档/复制/导入时按命名服务重映射或显式保留；
- 冷开/undo/redo 后推断行与抑制状态保持一致；不得重新推断产生重复约束；
- 推断失败/不确定时不得猜；只允许显式候选或用户操作。

### 9.3 accept-as-driven（MAP15-D13）

- 只能通过显式命令把指定 `dimension.driving` 从 true 改为 false；求解器
  **永不**自行翻转 driving 状态；
- 命令必须记录 `acceptedAsDriven`/`acceptedConflictIds`；一次命令一个 undo
  group；失败零变更；
- 推荐新增 FeatureOp `acceptSketchDimensionAsDriven`（或 `updateSketchConstraint`
  的显式 mode）；不得把“求解时自动转 driven”当实现；
- `acceptedConflictIds` 在后续求解中保留用于诊断；不得用来掩盖新冲突；
- 旧文档的 `driven` 映射为 `driving=false`；求解器不消费，UI 只读值。

### 9.4 与 undo 分组的关系

- 推断约束创建、accept-as-driven、尺寸编辑各自是独立命令组；
- 同一绘制手势产生的多条推断约束共用一个 `groupId` 和一个 undo group；
- 一次用户动作一个 undo group；preview/求解/拖动帧零写；迁移/重建不进用户
  undo（见 §10）。

---

## 10. 决策 H：事务、undo、版本与发布（MAP15-D14/D15）

### 10.1 一次用户动作 = 一个 undo group

- 拖动释放：一次 commit = 一个 FeatureOp = 一个 undo group；拖动帧/取消无
  undo 条目。
- accept-as-driven：一次命令一个 group。
- 推断约束创建：一次手势一个 group（可含多条约束）。
- 尺寸编辑/草图实体编辑：各自命令组。
- 写路径仍走 `BriefcaseTxns`/`saveChanges` + FeatureOp；标准事件
  `onCommitted`/`onModelGeometryChanged` 是唯一提交/几何变更信号。
- 迁移/重建/冷开修复不上用户 undo 栈；不得用迁移过程制造 undo 条目。
- 真实 actor 归因进入 changeset/briefcase/OpLog/audit；Agent/MCP 与人类共用
  同一 FeatureOp/事务/审计管道，破坏性操作 HITL。

### 10.2 X-05 退出门（S-5）

- 当前 `insertSketch`/`updateSketch` 整体覆写非 invertible（X-05，失效
  2026-12-31）；在本 ADR 的拖动/推断/accept 提交前必须：
  - 补可逆 op（最小设计 delta + 可逆事务），或
  - 正式 HITL（预览→确认→提交）+ 审计，并登记例外。
- **X-05 关闭前，AIRR A8（拖动一次 undo）与 A10（推断约束持久 + 可撤销）
  不得记 PASS**；只能记 blocked/部分。
- 不得把现有整表覆写伪装成“可撤销已完成”。

### 10.3 版本列车、写者门与契约冻结（MAP15-D15）

- `LubanFeatureRpcInterface` 批准时点 1.87.0；2026-12-07 R1 后当前 **1.88.0**
  （ADR-MAP-16 DRAFT）；本 ADR 的 RPC/DTO 变更必须由 CCB
  统一版本列车，同批更新 `contract-freeze.json`；
  禁止单独 `--update` 掩盖未配对变更（P0-07）。
- 写者门（CH-CC1-02）：
  `required = max(doc.minWriterContractVersion ?? 1, target.paramsVersion ?? 1)`；
  `required > caps.maxContractVersion` → `CONTRACT_WRITER_TOO_OLD`（零写）；
  v2 且不支持的 capability → 拒绝；旧 backend/旧 client 对 v2 文档只读/拒绝，
  不得 zod strip。
- 未知键 passthrough（params 信封层）与语义 strict（QuerySpec/SelectionSpec）
  同时执行；v2 writer 无法保证 passthrough 时不得写 v2。
- 支持矩阵与 6 个 mixed-version 夹具按 CH-CC1-04；X-11 必须在 Phase B 前关闭
  或书面续期（失效 2026-12-31）。
- 发布顺序：shared → editor → viewer → web；私有 MS 产物与 shared 版本对齐；
  没有配对发布不得宣称契约完成。

### 10.4 ACL、租约与审计

- start/frame/cancel 读权限；commit 写权限 + 写租约；越权/无租约一律零写。
- 求解 worker 不是用户权威：不持 ACL、不直接面向用户；输入由 MS 授权后下发。
- 每个写命令记录 actor/opId/groupId/config/token、queryHash/resolutionDigest
  （如有）、solver envelope（solverId/version/tolerances/seed）、receipt/
  diagnostics；错误码 locale-neutral；不输出私有路径/密钥/native 证据。
- 求解读/诊断不得隐式触发 rebuild 或写事务。

### 10.5 回滚

- 保留 legacy reader/legacy 求解读；关闭 v2 写开关；v2 文档只读；不删除
  schema/字段；不做 schema downgrade。
- 迁移失败零写；旧文档保留原字段；迁移报告可回放。
- 无法无损 down-migration 时执行只读写冻结，禁止把新域展开成旧 int/area 索引
  后宣称等价回滚。
- solved-cache/artifact 可丢弃/重建；逻辑身份仍是 `sketchRevision`/`RegionId`。

---

## 11. 测试矩阵与证据

### 11.1 证据规则

- 四级证据：单元 / StandaloneDb / 真栈 e2e / 视觉性能（P1-06）。
- 触碰 iModel/RPC/schema/工具事务的改动必须有**真栈**证据；jsdom-only 不宣称
  完成。
- `scripts/map-harness` 的 runner 是**合成参考模型**，不是产品证据；fixture
  不得篡改；未执行 case 不写 PASS/full。
- `needs-review`/`live-required` 项（NR-008/009/010 等）裁决前不得冻结字段或
  记 full。
- 所有 AT 当前 **not-run**；本文不改变证据状态。

### 11.2 单元/契约

| 组 | 用例（设计） | 关键断言 | AT | WP |
|---|---|---|---|---|
| v2 schema | `SketchDefinitionV2`/13 实体/顶点/约束 round-trip | 无 solved 键；未知高版本拒绝 | AT-15 | WP-02A/06 |
| paramsVersion | 1/2 reader、writer、未知高版本 | 新写 2；1 只读；高版本零写 | AT-15/16 | WP-06 |
| solved drop | 注入 `solved*`/`__solved*`/`solve` | `sketch/legacy-solved-field`；零写 | AT-15 | WP-02B |
| migration classifier | 证据/hash/破坏性编辑/ID 复用/area reorder/split-merge/cross-sketch | 默认 unresolved；无“当前唯一”路径 | AT-01/15 | WP-02/05 |
| drag state machine | seq/旧帧/session stale/cancel/commit 校验 | 帧零写；旧帧丢弃；commit 一次 group | AT-15/16 | WP-02C |
| IR strict | 无 SLVS handle/workplane；约束稳定顺序；seed/tolerances | strict JSON；同 seed 复现 | AT-15 | WP-02B |
| solve envelope | solved/under/over/failed；ok；conflictRank；solvedHash | `ok` 仅 solved；rank 确定性；fail 无 output | AT-15 | WP-02B/02D |
| accept-as-driven | 显式命令改 driving；conflict IDs 保留 | 求解器不自动翻转；一次 undo | AT-15/16 | WP-02D |
| inference | 规则正/负；round-trip；抑制键 | origin/group/sourceOp 持久；不重猜 | AT-15 | WP-02E |
| profile eligibility | construction/text/image/projected/开闭/自交/嵌套 | image 默认拒；无 area 猜孔 | AT-15 | WP-03 |
| Tolerance matrix | 10 子族适用/不适用；workspace precision | 弧长/单线距离拒收；量纲不符拒 | AT-16 | WP-06E |
| reference conversion | 单一转换；无 `class:"reference"`；无双存 | JSON 扫描无重复表示 | AT-15/17 | WP-02A/06C |
| under consumability | `valid && outputEligible` 谓词 | under 默认不可消费 | AT-15 | WP-02B |
| undo cardinality | 一次动作一个 group；迁移不进 undo | group 数/事件数一致 | AT-16/22 | WP-09/10 |
| writer gate | mixed-version/capability/unknown-key passthrough | 旧 writer 零写；字段往返不丢 | AT-16 | WP-06 |

### 11.3 StandaloneDb / 私有 MS（类别级）

| 组 | 用例 | 关键断言 | 证据边界 |
|---|---|---|---|
| old fixtures | 5 实体/19 约束/arc side/spline/external refs/region index/旧 solved 坐标 | dual-read、legacy-unresolved、无 silent retarget | 私有仓证据，不写路径 |
| migration proof | preMigrationHash 匹配/不匹配；破坏性编辑；split/merge | 只有 mapped 写 v2；否则只读 | 私有仓 |
| migration report | 未解析项/候选/重选/回放 | 不批量改写；零写失败 | 私有仓 |
| solved-cache | 同 key 命中；design/config/solver/tolerance/seed 变化失效 | 无 stale；cache 可丢弃 | 私有仓 |
| drag commit | commit 后冷开/undo；stale base/lease | 一次 group；stale 零写 | 私有仓 |
| region refs | RegionId exact resolve；split/merge/delete/copy | 0/1/>1 fail-closed；无 area/index | 私有仓 |
| external refs | source revision/config/state/entityToSource | 未解析阻断；无旧坐标 fallback | 私有仓 |
| worker fault | Slvs worker crash/timeout | 只杀 worker；op fault；last-healthy 不可消费 | 私有仓；不写 native 证据 |
| version gate | 旧 writer/旧 reader/v2 文档 | 只读/拒绝；不 strip | 私有仓 |

### 11.4 真栈 e2e

| 用例 | 现有/新增 | 关键断言 | AT | WP |
|---|---|---|---|---|
| 13 实体创建/编辑 | 新增（现有 `sketch-*.spec.ts` 子集回归） | 实体/顶点/约束往返；region；undo | AT-15 | WP-02A/02B |
| 拖动 | 改写 `sketch-entity-drag.spec.ts` 语义 | 帧零写；松开一次 undo；冷开；p95 记录 | AT-15/16/12 | WP-02C |
| accept-as-driven | 新增 | 显式接受；冲突定位；重解 | AT-15/16 | WP-02D |
| 推断 | 新增 | origin/group/sourceOp 持久；抑制键；不重猜 | AT-15 | WP-02E |
| 旧文档迁移 | 新增 | 旧文档可读；未解析重选；无 silent retarget | AT-01/15 | WP-02/05 |
| region/profile | 现有 `sketch-region-fill`/`sketch-extrude` + 新负例 | 构造排除/开闭/自交/嵌套/text/image 负例 | AT-15 | WP-03 |
| under 输出阻断 | 新增 | 特征/BOM/导出消费 → `solve-not-consumable` | AT-15/16 | WP-02B/03 |
| drag 配额/背压 | 新增（负载） | 过载 `backpressure`；无饿死；事件循环不阻塞 | AT-12 | WP-02C/11 |
| 冷开/undo/重开 | 现有回归 | binding/region/ordered/undo 保持；0 silent retarget | AT-01/15 | WP-05/09 |
| 单动作单事件（AT-22 前置） | 新增 | commit/accept/inference 各一个 journaled op/actor | AT-22 | WP-10（AG4） |

### 11.5 负路径/故障注入

| 负例 | 期望 | AT |
|---|---|---|
| image profile 请求 | `sketch/profile-image-not-eligible`；不得占位 | AT-15 |
| 出现 `status:"conflict"` | 契约拒绝；只允许 over + diagnostics | AT-15 |
| under 输出被下游消费 | `sketch/solve-not-consumable` | AT-15/16 |
| 弧长/单线距离携 Tolerance | `sketch/tolerance-not-applicable` | AT-16 |
| 持久 `class:"reference"` | 拒收 | AT-15 |
| 同绑定双存 `SketchBindingRef`+`PersistentRef` | 拒收 | AT-15/17 |
| v2 design params 含 solved/solve 键 | `sketch/legacy-solved-field`；零写 | AT-15 |
| 未知高 `paramsVersion` | fail-closed | AT-15/16 |
| 旧 writer 写 v2 | `CONTRACT_WRITER_TOO_OLD`；零写 | AT-16 |
| 删除最高 ID 后新建同 ID | 旧绑定 stale；不改指 | AT-01/15 |
| 草图 loop 增删导致 area 顺序翻转 | `legacy-unresolved`；无 area fallback | AT-15 |
| split/merge 无 lineage | `ambiguous`；不选最大/最近 | AT-01/15 |
| nearest-point 多候选/零候选 | unresolved + 重选；不重跑 | AT-15 |
| 旧快照缺 preMigrationHash | `legacy-unresolved` | AT-15 |
| 拖动旧帧/旧 session | 丢弃；不覆写新帧 | AT-15 |
| commit stale base/lease | 零写 | AT-15/22 |
| 拖动配额超限 | `drag-backpressure` + retry；不假成功 | AT-12 |
| worker crash | 只杀 worker；last-healthy 不可消费 | AT-15/24 |
| 迁移失败/部分失败 | 零写；旧文档只读；报告可回放 | AT-15/11 |

### 11.6 AT/WP 映射摘要

- **AT-15**：13 实体/schema、绑定持久、solve 状态、SketchOutput、profile 负例、
  0 silent retarget（本 ADR §3/§4/§6/§7/§8）。
- **AT-16**：单位/表达式/公差、`workspace` precision、Preview/Final、一次
  accept 一个 undo（§8.4、§9、§10）。
- **AT-22**（AG4 前置切片）：拖动 commit/accept/inference 各产生一个有序
  journaled op 与 actor 归因；迁移不进用户事件；完整协同 journal 仍归 WP-10。
- **AT-12**：拖动 p95、solve deadline、配额、1k/5k 基准；阈值/机器/fixture/
  seed 未获 Owner 书面批准前记 Not Runnable/No Pass。
- **WP**：WP-02（身份迁移）、WP-02A（域）、WP-02B（求解）、WP-02C（拖动）、
  WP-02D（诊断）、WP-02E（推断）、WP-03（region）、WP-05（preflight）、
  WP-06/06B/06E（版本/公差）、WP-09/10（preview/commit/undo）、WP-18
  （GS 边界，外部引用 QuerySpec 运行时）。

### 11.7 证据状态

- 本 ADR 不运行任何测试；所有 AT 仍 **not-run**。
- 参考 harness（`run-sketch.mjs` 77 cases 等）是合成模型，PASS 不等于产品
  实现/Onshape 对拍/Gate 证据。
- 私有三项（K1 regionId、worker solver 生产路径、zod strip/D20）必须在私有仓
  以受控证据指针回填；公开仓只保留类别级说明（CC-4）。

---

## 12. 未决项与阻塞（Owner 批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准本 ADR 未关闭以下任何一项；它们是实现、schema/迁移评审、
> 私有仓评审与发布前的实施待解项，不是批准前置条件。表中“批准后处理”语义保留。

| ID | 未决/阻塞 | 影响 | 关闭条件 |
|---|---|---|---|
| B-15-01 | **libslvs GPL-3.0-only**（X-08，blocked） | 仅纯云 SaaS 专用 worker；on-prem/客户端交付前必须替换为绳墨或 Legal 结论 | Legal/替换方案；SBOM/许可清单同 PR |
| B-15-02 | **text 字体/glyph 与 image 资产管线**（OPEN-13） | text profile 需确定性字体；image 需资产引用/分辨率/资格；NR-010 未裁决 | Owner 规格 + 字体/资产方案 + NR-010 裁决 |
| B-15-03 | **交互/规模预算**（S-4/OPEN-12） | 拖动 p95、solve deadline、会话/帧率/队列配额、1k/5k 基准无 Owner 定量结论 | Owner 以 AT-12 书面批准阈值/机器/fixture/seed |
| B-15-04 | **私有 backend 证据不可核验**（CC-4） | K1 regionId 实际落地、worker solver 生产默认/legacy 并存、zod strip 逐类型、D20 缓存 | 私有仓受控证据指针回填（不写路径/native 证据） |
| B-15-05 | **NR-008/009/010、conic §3.6.4** | skConstraint 绑定、ConstraintType 全集、skImage 返回值；conic 不属于 13 实体 | Owner/规格逐项裁决；裁决前不冻结对应字段 |
| B-15-06 | **FeatureOp envelope**（AG4/WP-10） | 无 `opId/baseRevision/idempotency`；拖动/推断 commit 不能宣称幂等/完整 undo | E-01/WP-10 落地；在此之前只登记依赖 |
| B-15-07 | **X-05 非 invertible 草图覆写**（2026-12-31） | A8/A10 不得记 PASS；拖动/推断 commit 需可逆 op 或 HITL+审计 | 补可逆 op 或正式 HITL+审计并更新例外 |
| B-15-08 | **X-11 `strict:false`/无握手**（2026-12-31） | 旧 writer 可 strip v2 字段；写者门不可依赖类型系统 | 关闭或书面续期；capability handshake + passthrough 实现 |
| B-15-09 | **SK/Part Studio 规格副本不在公开仓**（OPEN-15） | 字段级 schema 冻结前无法逐字核对；Tolerance 单线距离定义、text 资格等 | Owner 副本逐项核对并记录证据 |
| B-15-10 | **`PersistentRef{kind:"sketchCurve"}` 扩展**（OPEN-05） | 未批准时 curve 绑定只能退化为 owning entity + role；部分 curvature/flow 仅能引用整实体 | Owner 对 ADR-MAP-06 勘误/扩展的书面决定 |
| B-15-11 | **GS/AG3 op-local runtime** | 外部引用 QuerySpec 的完整解析/传播不在本 ADR；AG1 只定义契约边界 | ADR-MAP-02/06 + AG3/WP-04A；不得把 op2→op1 写成已实现 |
| B-15-12 | **`legacySolvedSnapshot` 保留规模/GC** | 旧快照长期保留的存储/冷开成本未定义；AT-12 未覆盖 | 定义保留/压缩/GC 或 Owner 接受增长上限；纳入 AT-12 |
| B-15-13 | **旧迁移 per-reference 报告规模** | 大文档逐引用报告可能膨胀；UI 重选成本未评估 | 迁移 dry-run 基准 + UI 流程；Owner 接受成本 |
| B-15-14 | **text 是否最终可作为 profile** | Part Studio §3.6.7 支持 text 拉伸；本 ADR 保留按 kind 资格，但需字体/轮廓确定性 | 字体/glyph 方案 + 正/负例；不得用占位字形 |

- 以上未决项不改变本 ADR 的契约方向，但在关闭前不得宣称对应能力已实现/
  已通过/可发布。
- 许可项（Slvs/STEP/InterOp/OCCT/GPL/ACIS）保持 blocked；本 ADR 不是 Legal
  意见。

---

## 13. 不宣称

- 不宣称 13 实体/约束全表/拖动/诊断/推断/Region/SketchOutput 已实现；
- 不宣称 `sketchRevision`/`RegionRef`/`PersistentRefV2`/拖动 RPC 已可落地；
- 不宣称 libslvs 合规、绳墨可用、on-prem 可交付；
- 不宣称 Onshape parity、122 接口覆盖、AG1/Stage 1/G0/G1/G2 关闭；
- 本 ADR 已获 Owner **2026-12-06** 批准（owner-acting）；不宣称该批准是独立
  ARB/Security/Legal 意见，也不宣称它等于格式冻结、实现完成、release 或 Gate；
- 不宣称任何 AT 已运行/通过；所有 AT 仍 not-run；
- 不宣称私有 K1/worker solver/zod strip/D20 行为已被公开仓核验。

---

## 14. 签字块（Owner approved 2026-12-06；无独立 ARB/Legal 签字）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | **2026-12-06** | **Approved（全部；owner-acting；非附条件批准）** |
| ARB | owner-acting（非独立意见） | 2026-12-06 | 无独立 ARB 会签；不构成独立 ARB 意见 |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |

> 批准记录（`AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-01）明确：
> (a) 本 ADR 作为 ADR-MAP-05 实现级附录；(b) §8.1–§8.5 五项裁决；
> (c) §4 `legacySolvedSnapshot` 与迁移证据规则；(d) §5 拖动协议与配额机制；
> (e) X-05/X-11 的到期处理作为实施门（未关闭）；(f) 未决项按 §12 处理，
> 不得由实现默认。批准不等于格式冻结、实现完成、release 或 Gate 通过。

---

## Appendix A：本 ADR 固定的错误码（locale-neutral）

**草图/版本/迁移**：`sketch/high-version`、`sketch/invalid-envelope`、
`sketch/legacy-solved-field`、`sketch/legacy-unresolved`、`sketch/tombstoned-id`、
`sketch/positional-reference`、`sketch/backend-specific-handle`、
`sketch/stale-binding`、`sketch/prevented-rebind`、`sketch/missing-binding`、
`sketch/ambiguous-binding`、`sketch/unknown-kind`、`sketch/unknown-constraint-kind`、
`sketch/constraint-cardinality`、`sketch/invalid-dimension-expression`、
`sketch/invalid-dimension-unit`、`sketch/dimension-dimension-mismatch`、
`sketch/unsupported-dimension-kind`。

**Tolerance**：`sketch/tolerance-not-applicable`、
`sketch/tolerance-semantics-mismatch`、`sketch/invalid-tolerance`。

**profile/region**：`sketch/profile-image-not-eligible`、
`sketch/profile-open`、`sketch/profile-near-miss`、
`sketch/profile-self-intersect`、`sketch/profile-ambiguous-nesting`、
`sketch/profile-degenerate`、`sketch/profile-branching`、
`sketch/profile-intersection-unsupported`、`sketch/construction-excluded`、
`sketch/text-glyph-missing`、`sketch/text-glyph-invalid`、
`sketch/region-ambiguous`、`sketch/region-missing`、
`sketch/region-signature-mismatch`。

**求解/拖动**：`sketch/solve-envelope-invalid`、`sketch/solved-hash-mismatch`、
`sketch/solve-not-converged`、`sketch/iteration-budget-exceeded`、
`sketch/deadline-exceeded`、`sketch/over-constrained`、
`sketch/conflicting-constraints`、`sketch/redundant-constraint`、
`sketch/duplicate-constraint`、`sketch/solve-not-consumable`、
`sketch/stale-design-hash`、`sketch/stale-revision`、`sketch/worker-fault`、
`sketch/drag-session-not-found`、`sketch/drag-session-stale`、
`sketch/drag-session-cancelled`、`sketch/drag-frame-stale`、
`sketch/drag-commit-stale`、`sketch/drag-backpressure`。

**版本/写者**：`PARAMS_VERSION_UNSUPPORTED`、`SCHEMA_VERSION_UNSUPPORTED`、
`CONTRACT_WRITER_TOO_OLD`。

> 错误码只表达语义；前端负责 zh/en 本地化；不得依赖 message 文本；不得输出
> 私有路径/密钥/native 证据。

## Appendix B：本 ADR 与既有文档的关系

> **2026-12-06 B0-FIX 勘误**：本 ADR 已于 2026-12-06 由 Owner 批准（OD-01）。
> 下表已移除批准前的“待批准/批准后”措辞；历史批准边界以文首状态为准。该勘误
> 不改变批准范围、不代签、不把本文变成 schema/native/许可批准。

| 文档 | 关系 |
|---|---|
| ADR-MAP-05 | 本 ADR 是其实现级附录；不改变已批准方向，只补充实现规则；冲突以 ADR-MAP-05 原文为准（本 ADR 已于 2026-12-06 批准） |
| ADR-MAP-03 | 身份/引用/RegionRef/迁移证据规则的上级契约；本 ADR 复用，不重定义 |
| ADR-MAP-04 | `ParamValue`/`ExprWithUnits`/`Tolerance`/cache key 的上级契约；本 ADR 只补尺寸子族适用性与 workspace precision 位置 |
| ADR-MAP-06 | QuerySpec/PersistentRef/两层解析的上级契约；本 ADR 只定义草图内部绑定到 PersistentRef 的单一转换方向 |
| ADR-MAP-02 | GS/worker/artifact/revision 的上级契约；本 ADR 只定义 Slvs 专用 worker 与草图求值边界 |
| `AG1-CONTRACT-HARDENING-2026-12-06.md` | 本 ADR 采纳其 CH-S1/S2/S3/CC1/Q1 决策；该备忘录本身仍不是批准，其决策按 G-01 在实现/勘误中逐项确认（本 ADR 已于 2026-12-06 批准，但不在批准记录中自动批准该备忘录全文） |
| `AIRR-AG1-SKETCH-2026-12-06.md` | 本 ADR 是其 S-1 要求的实现级 ADR；AIRR §0.4 实施前文档修订已于 2026-12-06 按 B0-SKETCH 完成，AIRR 与 ADR 均已 Owner 批准；仍不等于 B0 schema/迁移设计、native 或许可批准 |
| `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` | 设计参考；本 ADR 把其中与 S-1/S-2/S-3 相关的选择转为已批准决策；设计包仍不是 ADR |
| `AG1-HARNESS-FINDINGS-2026-12-06.md` §2 | 五个空洞由 §8.1–§8.5 逐项裁决 |
