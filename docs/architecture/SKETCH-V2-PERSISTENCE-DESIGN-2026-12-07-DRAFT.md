# SKETCH-V2 持久化与 Web 启用设计（DRAFT）

> **RED-TEAMED 2026-12-07;** findings at `AG1-DRAFT-REDTEAM-2026-12-07.md`; open Owner questions remain open;
> this file is still DRAFT. Relevant findings: **C05** (P2 legacy output)、**C06** (sketchRevision/undo)、
> **C08** (designHash format/validator)、**H01** (solver-in-txn)、**H02** (migration nominal values/hash)、
> **H08** (replaceSketchDesign)、**M05/M06/M11**、**L01**。
>
> **OWNER APPROVED 2026-12-07（scoped）**：Owner chenjinxian 已批准红队最小问题集
> S-01..S-08 及实现指导（见 `AG1-OWNER-DECISIONS-2026-12-07.md` §1）。本文件其余
> open 子问题仍未决；实现前仍须 ADR/AIRR、接口冻结与配对发布。
>
> **ADR 落地（2026-12-07）**：已批准方向的实现级 ADR 见
> `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（Proposed for ARB；含
> StandaloneDb-only 私有实现状态、revision/journal 语义、写校验顺序与仍开放项）。
> 该 ADR 不改变本文件的 DRAFT 性质，也不打开 RPC/Web/Gate。
>
> **ADR 红队阻断（2026-12-07）**：`ADR-MAP-17-21-REDTEAM-2026-12-07.md` 发现 RT-02（双
> journal 权威）、RT-03（第二套 undo）、RT-04（缺 S-01 下游门）、RT-05（FNV/SHA-256 迁移
> 哈希与 `nominalSource`）为 Critical；在这些问题解决前，草图 v2 原型不得产品化、不得接
> RPC/Web/真栈，ADR-MAP-21 仍为 Proposed。
>
> 状态：**Owner 已批准 scoped 决策；本文仍为设计稿（2026-12-07）**。本文不是 AIRR、不是 ADR、不是 schema 冻结、
> 不是接口冻结、不是实现计划批准，也不是发布或 Gate 证据。任何 v2 草图产品写路径、
> RPC/DTO 变更、schema/迁移变更、solver/拖动/推断启用，仍须按 P0-04、P0-07、
> ADR-MAP-15、AG1-B0-SKETCH 与 CCB 版本列车另行批准并评审。
> 日期：2026-12-07
> 任务：SKETCH V2 持久化 + Web 启用设计（docs-only；不写产品代码、不 commit）。
> 依据：
> - `AIRR-AG1-SKETCH-2026-12-06.md`（Owner approved 2026-12-06）
> - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`（Owner approved 2026-12-06；文件名保留 `-DRAFT`）
> - `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（B0-OD-01 approved 2026-12-06；§7.1/§7.4/§7.6 为当前实现切片时点）
> - `ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`（RPC 1.88 读面 additive 字段）
> - `EXCEPTIONS.md`（X-05/X-08/X-11/X-30/X-31/X-32）
> - 公开仓代码事实：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`、
>   `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
>   `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`、
>   `.../internal/sketch-drag.ts`、`.../components/SketchEntityPicker.tsx`、
>   `.../internal/rpc-v2-readsurface.ts`、`.../internal/rpc-v2-write-gate.ts`、
>   `.../hooks/useFeatureSystem.ts`
> - 私有 `luban-backend`/modeling-server 只做**类别级**核对：M3 `SketchDesignService`
>   （plan-only）、`SketchV2Migration`（StandaloneDb-only）与 1.0.4 additive schema
>   名称；本文不写私有源码路径、密钥或 native 证据。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。

---

## 0. 目的、范围与不宣称

### 0.1 目的

本文回答一个具体问题：**在 M3 已存在“只读 legacy / v2 plan / StandaloneDb 迁移”
切片的前提下，如何设计一条可评审的 v2 草图设计持久化与 Web 启用路径**，使：

1. v2 设计事实进入 `LubanCAD.SketchDesign` aspect，旧 `Sketch.params` 只作为
   只读 `legacySolvedSnapshot`；
2. 身份、revision、designHash、Naming 记录与 FeatureOp/事务/撤销边界一致；
3. Web 只在显式开关、服务端能力、文档格式与行级版本全部满足时启用；
4. 任何未关闭的 X-05/X-11/S-4/AT-12/NR/conic/solver 门都显式失败，不静默降级。

### 0.2 范围

- 当前 legacy `updateSketch` 路径与 M3 只读/迁移状态的**设计级**梳理；
- 目标 `SketchDesign` aspect / `Sketch` 行级标记 / legacy snapshot / Naming 身份 /
  `sketchId` / `sketchRevision` / `designHash` / regions-outputs 的持久化模型；
- v2 草图创建/编辑/保存 API 形状提案（FeatureOp 内，不新增第二套建模 API）；
- 事务、undo、solver 边界、失败原子性、回滚、迁移与 dual-read；
- Web 启用 flag、读取/编辑/保存/错误流、拖动与 X-05 影响；
- 测试矩阵与依赖门清单；
- 开放决策与不宣称。

### 0.3 非目标

- 不写产品代码、shared/backend/web/viewer/editor 代码、schema 文件或测试代码；
- 不启动 live 栈、不跑真栈、不 commit/push/release；
- 不宣称 13 实体、约束全表、拖动、诊断、推断、Region/SketchOutput、solver
  worker 或 v2 产品写路径已实现；
- 不替代 ADR-MAP-15、B0-SKETCH、ADR-MAP-16 或私有仓 schema/迁移评审；
- 不裁决 NR-008/009/010、conic、text/image 资产、`sketchCurve` 引用、兼容矩阵；
- 不改变 Gate、Stage 1、G0/G1/G2/G3。

---

## 1. 当前事实基线

### 1.1 Legacy `updateSketch` 路径

**契约与 RPC（公开仓可核验）**

- `FeatureOp` 目前有：
  - `insertSketch { entities: SketchEntityDto[]; constraints: SketchConstraintDto[]; plane?; projections?; externalRefs? }`
  - `updateSketch { sketchId: string; entities: SketchEntityDto[]; constraints: SketchConstraintDto[]; externalRefs? }`
  - `updateSketchConstraint { sketchId: string; constraintId: number; value: number }`
  （`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`）。
- `SketchEntityDto` 只有 5 类：point/line/circle/arc/spline；实体和约束使用
  **per-sketch 局部整数 id**；约束 `refs` 是数字/`{entity,part}`/`{origin:true}` 等
  旧形态；没有稳定 `SketchEntityId`/`SketchVertexId`/`SketchConstraintId`。
- `SketchSolveStateDto.status` 为 `ok | underconstrained | conflicting | failed`，
  `ok` 可与 `dof > 0` 并存（AIRR §1.1 已列为事实）。
- `FeatureOp` 的 `paramsVersion`/`paramsDigest` 写者声明只存在于
  `insertFeature`/`updateParams`；`insertSketch`/`updateSketch` **没有**行级 v2
  声明字段。
- `LubanFeatureRpcInterface.interfaceVersion = "1.88.0"`。v1.88 只增加了
  `SketchDto.paramsVersion?/sketchRevision?/designHash?`、
  `SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?` 等**读面
  additive 字段**；没有 v2 草图写方法、没有 design body 读方法、没有 drag session。

**Web 写路径（公开仓可核验）**

- `useSketchSystem.applyUpdate(entities, constraints, externalRefs?)` 组装
  `{ kind: "updateSketch", sketchId, entities, constraints, externalRefs? }`，
  经 `useFeatureSystem.applyOp` 发 RPC；成功后 `refresh()` 重取 `getSketch`。
  这是**整表覆写**，成功/拒收都直接透出 `FeatureOpResult`。
- 所有草图工具（`SketchCreateTool`、`SketchAddConstraintTool`、尺寸、fillet、
  trim、extend、offset、mirror、slot、split、pattern、paste/DXF import 等）都以
  `max(id)+1` 局部 int 生成实体/约束，再调用 `applyUpdate` 整表提交。当前没有
  第二套草图写 API。
- `applyConstraintValue` 走 `updateSketchConstraint`；这是尺寸内联编辑的既有
  通道，仍是旧 DTO/局部 id。
- 读面：`useSketchSystem.refresh()` 调 `getSketch`，经
  `readSketchIdentity()` 校验可选 v2 字段。非法 v2 → `activeSketch` 被拒绝、
  `readBlockedReason` 置位，`applyUpdate`/`applyConstraintValue` **零写**
  （R2-WEB review2 P1）。合法 v2 读面目前也只提供摘要字段，不提供
  `SketchDefinitionV2` 实体/顶点/约束主体。
- 拖动：`sketch-drag.ts` 把屏幕位移换算到草图局部，`applySketchDrag()` 生成
  实体副本；`SketchEntityPicker` 在 pointermove 期间只更新本地预览，pointerup
  调用 `onCommitDrag`；`PartStudioCanvas.commitSketchDrag` 最终仍调用
  `applyUpdate(entities, constraints)`。**拖动期间零 RPC，释放后一次整表
  `updateSketch`。** 这不是目标 v2 实现，且是 X-05 的具体来源。

**服务端 legacy 行为（类别级）**

- `updateSketch` 在私有 modeling-server 内仍走 legacy 求解/写回路径：读取旧
  `Sketch.params`、求解、把结果写回 params（当前设计/求解混合），并走
  `BriefcaseTxns`/saveChanges 与 EDE/标准事件。具体实现不在本文复制。
- M3 记录：旧 legacy writer（含 `PartStudioMigration` 旧路径）对 v2 行应
  fail-closed，不得用旧 params 覆写 v2 设计快照。该拒绝是产品启用前的必要
  事实，但不能替代 v2 写 API。

### 1.2 现有 v2 读面与写门

| 机制 | 当前行为 | 与草图 v2 的关系 |
|---|---|---|
| `readSketchIdentity` / `readSketchOrThrow` | 校验 `SketchDto.paramsVersion/sketchRevision/designHash` 与 region v2 字段；非法 v2 → 整张草图读面拒收（稳定 code/path），调用方零写 | v2 读面的 fail-closed 基础；**不读取设计主体** |
| `rpc-v2-write-gate.ts` | `VITE_RPC_V2_WRITE_MODE=off/shadow/enforce`；仅识别 `insertFeature`/`updateParams` 的 `paramsVersion:2`/`paramsDigest`/feature params v2 标记 | **不覆盖 `insertSketch`/`updateSketch`/`updateSketchConstraint`**；不能把现有 feature 门当作草图 v2 写门 |
| `guardRpcV2WriteOp` | 在 `useFeatureSystem.applyOp/applyOps` 发 RPC 前拒收 off/shadow 下 v2 feature 写 | 草图写调用 `applyOp`，但 `featureOpHasRpcV2Write` 返回 false；当前不会被它拦截 |
| `FeatureOpResult` | `{ ok: true; featureId?: string } | { ok: false; error }` | 没有 `sketchRevision`/`designHash`/`idMap`/solve summary，v2 保存无法回传新 revision |
| `getSketch` | 返回 legacy `entities/constraints/solve` + 可选 v2 摘要字段 | 没有 `SketchDefinitionV2` 主体；不能作为 v2 编辑的 base 读取 |
| M3 `SketchDesignService` | 读旧 params → 深冻结 `legacySolvedSnapshot`；`planSketchV2Write` 只产出计划；格式检测要求 `LubanCAD 1.0.4` + `LubanCAD.SketchDesign`；`committable:false`、`writePlanOnly:true`、`persistenceImplemented:false` | **只读/计划**；不分配身份、不写 aspect、不接 RPC |
| M3 `SketchV2Migration` | StandaloneDb-only；显式 `sketchV2:true`/CLI opt-in；单事务写 `SketchDesign` + 行级 marker + LegacyNameMapping + operation receipt；失败 abandon 零写；verify 只读 | 迁移切片，不是产品 dual-read 或编辑路径；不写 solve receipt/output/region；不接 solver/RPC/UI/真栈 |

### 1.3 M3 状态与边界（关键事实）

- **schema**：`LubanCAD 1.0.4` additive 引入：
  - `Sketch` 行级 nullable 标记：`sketchId`、`paramsVersion`、`sketchRevision`、
    `designHash`、`lastReceiptId`；
  - `SketchDesign`（UniqueAspect）：`paramsVersion`、`sketchRevision`、
    `designHash`、`definitionJson`、`planeJson`、`unitSystemJson`、
    `updatedAt/By`；
  - `SketchSolveReceipt` / `SketchOutputRecord`（UniqueAspect，cache，M3 不写）；
  - `SketchOwnsSketchDesign` / `SketchOwnsSolveReceipt` / `SketchOwnsOutputRecord`
    （ElementOwnsUniqueAspect）。
- **M3 service（plan-only）**：`readPersistedSnapshot`/`readPersistedSketch` 只接受
  v1；`paramsVersion=2` 出现在 legacy params 中时以 `SKETCH_V2_IN_LEGACY_PARAMS`
  拒收（双权威/双存储 fail-closed）；`planSketchV2Write` 验证 `paramsVersion:2`、
  document/writer 版本、格式、region refs、legacy snapshot hash、identity 延迟分配，
  但**不分配、不写库**。
- **M3 migration（StandaloneDb-only）**：只迁移可验证的 plane/entities/constraints；
  实体/顶点/约束/平面/特征实例 ID 由 NamingService 在写事务内分配 canonical
  `lbid_`；旧 local int 只写 `LegacyNameMapping.sketchLocalInt`，不进入 v2 身份；
  distance（符号不保真）、>2 coincident、length/offset/mirror/slotWidth、
  expression/slotMode、externalRefs、projected、裸实体最近点绑定等保持
  `unsupported`/`ambiguous`/`missing`，不按 area/index/nearest/bbox 猜。
  migration **不生成 region 身份**，不写 solve/output。
- **pre-M3 1.0.4**：缺少 M3 类/关系/行标记的 1.0.4 文档以
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；X-30 已定为 **recreate-only**
  （不构建 in-place repair）。
- **M3 verify 的适用范围（类别级）**：M3 迁移后验证（私有实现中的 `validateAlreadyV2`；
  该函数名是**私有实现名，公开仓不可核验**，此处只按类别级行为引用）要求 v2 行有
  `migration` 证据且 `migration.sourceParamsHash` 与旧 `Sketch.params` 快照一致；这是
  **迁移后验证**的假设。全新 v2 草图（无 legacy params、无 migration）不能直接复用该
  验证路径，必须另行定义“greenfield v2”验证规则。这是本设计的关键开放点之一。

### 1.4 关键缺口

1. 没有 v2 草图创建/编辑/保存 API；legacy `updateSketch` 不能写 `SketchDesign`。
2. 没有 v2 design 读 API；`getSketch` 的 legacy DTO 无法表达 13 类实体与持久绑定。
3. Web 写门只覆盖 feature params，`updateSketch` 不识别 v2 行；一旦切换 v2，
   必须新增草图专属门，不能依赖现有 feature 门。
4. `FeatureOpResult` 无法回传新 `sketchRevision`/`designHash`/ID 映射/solve 摘要。
5. M3 迁移的“greenfield v2”与“migrated v2”验证语义不同；产品 dual-read 尚未实现。
6. 拖动/释放整表覆写与 X-05 冲突；v2 草图在 X-05 关闭前不能沿用该通道。
7. 求解、region/output、身份分配在 M3 中均未接入产品写路径；不能把 M3 迁移
   切片当作 solver/编辑能力证据。

---

## 2. 目标持久化模型

### 2.1 记录布局

目标仍以 BIS/iModel + `params` 为事实源，不新增第二套数据库或 native geometry
stream。v2 草图持久化由以下三层组成：

| 层 | 记录 | 内容 | 规则 |
|---|---|---|---|
| 行 | `LubanCAD.Sketch` additive 标记 | `sketchId`、`paramsVersion=2`、`sketchRevision`、`designHash`、可选 `lastReceiptId` | 行标记与 aspect 必须一致（`sketchId` 由 `definitionJson` 承载，见 §2.5）；缺一/多义/未知高版本 fail-closed |
| 设计事实 | `LubanCAD.SketchDesign`（UniqueAspect） | `paramsVersion=2`、`sketchRevision`、`designHash`、`definitionJson`（canonical `SketchDefinitionV2`）、`planeJson`、`unitSystemJson`、`updatedAt/By` | 唯一设计权威；禁止 solved/region index/后端 handle |
| 派生 cache | `SketchSolveReceipt` / `SketchOutputRecord`（UniqueAspect） | solve envelope / output 摘要、hash、extractorVersion、artifactLocator | 可丢弃、可重建；不是设计身份；不得反写设计 |
| 身份/迁移 | Naming `NamedRecord`、`LegacyNameMapping`、`NamingOperationReceipt` | 稳定 ID/父子关系、legacy local int 映射、迁移证据 | append-only 式中性记录；迁移/重建不进用户 undo |

- `SketchDesign` 是 UniqueAspect；同一 Sketch 出现多条必须 fail-closed。
- `Sketch` 行可以没有 `SketchDesign`（legacy v1）；`paramsVersion=2` 必须有且仅有
  一条 `SketchDesign`；`SketchDesign` 存在但行标记不是 2 视为双权威，fail-closed。
- `Sketch.params` 在 v1 是 legacy snapshot；在 v2 迁移后保持原字节只读；在全新 v2
  行上必须为空/非权威占位（具体占位规则开放，见 OD-06）。v2 设计不得同时写入
  legacy params 与 `SketchDesign`。

### 2.2 `SketchDefinitionV2` 设计事实

`SketchDefinitionV2` 由 shared `sketch-ir.ts` 严格定义；本文不重复 13 类几何字段，
只固定持久化边界：

- 必含：`sketchId`、`paramsVersion:2`、`plane {ref, resolvedFrame}`、
  `unitSystem {length:"mm", angle:"rad"}`、`entities`、`vertices`、`constraints`、
  `externalRefs`、`origin {featureInstanceId, createdByOpId?}`、可选
  `migration {migrationId, sourceParamsHash, migratedAt}`。
- 设计事实只含名义参数、持久 ID/role/side、约束、绑定、分类、来源与表达式意图；
  **不含** solved 坐标、solved-cache/worker 状态、region 数组/面积下标、libslvs
  handle/workplane、内核 FaceId/EdgeId/ECInstanceId、`bodyKey`/`localEntityId`、
  屏幕坐标等。
- `entities[*].nominalSource?` / `vertices[*].nominalSource?` 可为
  `"user" | "legacySolvedSnapshot"`；迁移值不得声称为用户 authored；首次用户编辑
  后可清除该标注（具体语义按 ADR-MAP-15 §4.5；是否采用名义值迁移见 §7 SV2-OD-16）。
- `SketchDefinitionV2` **不携带** `sketchRevision`/`designHash`；二者是持久记录
  信封（aspect/row）字段，不是设计 JSON 内部事实。

### 2.3 `legacySolvedSnapshot`

- 旧 `Sketch.params`（`paramsVersion=1`/缺省）整体是只读
  `legacySolvedSnapshot`：无法追溯区分 authored/solved。
- 是否把旧快照的**名义值**复制进 `SketchDefinitionV2`（带 `nominalSource` 标注、
  进入 designHash），以及迁移 pin 的 hash 算法，是**开放决策 SV2-OD-16**，本文
  不再断言。ADR-MAP-15 §4.5 允许在证据成立时保留名义值并标记 `nominalSource`；
  未决前迁移记录只用 `migration.sourceParamsHash` + `migrationId` 指向旧快照，
  可回放、可回滚，且不得把旧 solved 数值当新设计事实或 solver 权威初值。
- 旧 `params` 在迁移后保留原字节，供 dual-read 与回滚；保留/GC 规模是
  B-15-12/B-15-13 开放项，本文不宣布 GC 策略。
- `sourceParamsHash` 是迁移/回滚 pin（现有 M3 使用 64-bit FNV canonical digest，
  非密码学、非防篡改）；是否改用 SHA-256（或加独立 SHA-256 pin）同为 SV2-OD-16，
  不得把 FNV 当防篡改证据。
- 可选 `SketchSolveSeed` 是可重建派生 artifact；只用于 warm start，不是设计
  事实、不进 design params、不成为唯一事实源。

### 2.4 Naming 身份与 ID 分配

#### 2.4.1 设计身份

| 身份 | 分配者 | 作用域 | 进入设计 JSON |
|---|---|---|---|
| `SketchId` | NamingService（写事务内） | 文档作用域 | 是（`sketchId`） |
| `SketchEntityId` | NamingService | 文档作用域 | 是 |
| `SketchVertexId` | NamingService | 文档作用域；`(entityId, role)` 幂等 | 是 |
| `SketchConstraintId` | NamingService | 文档作用域 | 是 |
| `PlaneId` / `FeatureInstanceId` | NamingService | 文档作用域 | 是（plane ref / origin） |
| `SketchExternalReferenceId` | NamingService/受控分配 | 文档作用域 | 是（externalRefs） |
| `RegionId` | NamingService（输出流程） | 文档作用域 | **否**（只在 `SketchOutput`/cache） |
| `SketchCurveId` | 派生输出/命名扩展（OPEN-05） | 文档作用域 | 仅输出；未批准前不冻结 |

- 所有 ID 为 canonical `lbid_`，不透明、创建时分配、删除即 tombstone、永不
  复用；旧 local int/数组下标/面积/质心/nearest/bbox/屏幕坐标不是身份。
- Web 客户端**不得**为新实体铸造 `lbid_`。临时引用使用 op 作用域的
  `draftKey`（不持久、可重复）；服务端在一次写事务内分配 canonical ID，并
  返回 `idMap {draftKey → stableId}`。这是 v2 编辑 API 的关键身份协议。
- 迁移：旧 local int 只写入 `LegacyNameMapping.sketchLocalInt`，不进入 v2 身份；
  同一 local int 同时映射到实体与约束必须拒绝（M3 已验证该规则）。
- copy/mirror/pattern/paste/import/fork 必须显式映射或重新分配 ID；不得隐式
  复用源 ID；`sketchCurve` 引用在 OPEN-05/B-15-10 批准前退化为 owning entity +
  role，不引入第二套曲线引用。

#### 2.4.2 服务端分配还是客户端声明

目标规则：

1. 已有实体/顶点/约束的 `stableId` 由读面提供，客户端原样回传；不得改名/重排。
2. 新实体/新约束使用 `draftKey`；约束可引用 `{entity: draftKey, role}` 或
   `{constraint: draftKey}`；服务端先分配实体/顶点，再解析约束绑定。
3. 服务端在写事务内完成“分配 → 物化设计 → 严格解析 → 求解 → 写 aspect”；
   分配失败不得发布任何 ID。
4. `idMap` 作为保存结果回传；客户端更新本地状态后刷新读面。重试/幂等属于
   FeatureOp envelope（B-15-06），未落地前不得宣称安全自动重试。

### 2.5 `sketchId`、`sketchRevision`、`designHash`、`paramsVersion`

- `sketchId`：文档作用域稳定 ID；行标记与 `definitionJson.sketchId` 必须一致。
  公开 B0 的 `SketchDesign` 字段列表为 `paramsVersion/sketchRevision/designHash/
  definitionJson/planeJson/unitSystemJson/updatedAt/updatedBy`，**没有独立
  `sketchId` 列**；本稿不以“aspect 独立 sketchId 字段”为前提（若未来增加，须
  版本化并更新本表）。
- `sketchRevision`：非负整数、单调递增（opaque，不是 changeset id）；每次成功
  设计写 +1；失败/preview/求解会话不推进；M3 迁移初始写 `1`。并发写以
  `baseRevision` 为乐观锁；不匹配即 stale，零写。（与 undo 的关系见下方
  C06 注记。）
- `designHash`：ADR-MAP-15 §3.4 **已决定**
  `designHash = sha256(canonicalJson(SketchDefinitionV2))`（涵盖 paramsVersion/
  plane/unitSystem/entities/vertices/constraints/externalRefs/migration 元数据；
  **不含** solved artifact/cache/seed、不含 revision 本身）；**格式不重开**。
  实现必须使用严格 validator 校验 `sha256:<64 lowercase hex>`；当前
  `validateSketchV2Fields` 只检查非空字符串，须在 X-31/freeze/manifest/bundle
  中收紧并增加格式负例（C08）。canonicalizer：键排序、数组保序、`undefined`
  省略、有限数、无 locale/平台格式化。行标记与 `SketchDesign.designHash` 必须
  一致；读取时重算并比对。
- `paramsVersion`：行级唯一版本（1=legacy，2=v2）；新写只写 2；reader 支持 1/2；
  `>2` → `PARAMS_VERSION_UNSUPPORTED` 零写。
- 文档级版本门：`contractVersion` / `minWriterContractVersion` /
  `minReaderContractVersion`；`required = max(doc.minWriterContractVersion ?? 1,
  target.paramsVersion)`；旧 writer 不满足 → `CONTRACT_WRITER_TOO_OLD` 零写。
  `namingRecordSchemaVersion` 只描述命名记录 schema，**不是**草图/文档代际。
- `lastReceiptId` 可选，指向最近一次 solve receipt；必须与当前 revision/designHash
  匹配才可被下游视为当前，否则只作历史 cache。

> **REQUIRES OWNER/ARB DECISION (C06)：** `sketchRevision` 的“单调递增”承诺与完全
> 依赖 `BriefcaseTxns` undo 不能同时成立（undo 可能恢复旧 row/aspect，使 revision
> 从 N 回到 N-1，令旧 `baseRevision` 重新“有效”）。Owner/架构必须在“内容 revision +
> 独立、不可回退的 journal/op sequence”与“撤销单调承诺并证明 stale-base 不复活”
> 之间裁决；未决前不得把 revision 当不可回退 token。

### 2.6 Regions / Outputs（阶段范围）

**设计侧不允许出现 region。** `SketchDefinitionV2` 不写 `regions:number[]`、
`regionIndex`、面积/质心/数组下标。Region 是 `SketchOutput` 的派生结果：

- `SketchOutput` 含 `scope`、`sketchId`、`sketchRevision`、`designHash`、
  `entities`/`vertices`/`curves`/`regions`/`wires`、`validity`；
- `SketchOutputRegion` 使用 `RegionId` + `signature`；`signature` 只做 ID 命中后的
  一致性 matcher，不做候选搜索/排序；area 只作诊断，不是身份或排序；
- `SketchOutputRecord` 是 cache：`outputEligible`、`outputHash`、
  `extractorVersion`、`artifactLocator`，与当前 revision/designHash 匹配才可消费；
- under-constrained 默认 `validity.outputEligible=false`；下游谓词必须是
  `validity.valid && validity.outputEligible`；over/failed 不生成 output；
- `SketchDto.regions`/`SketchRegionDto` 仍是 legacy 读面；v2 读面在 output cache
  未实现/不匹配时不得伪造 region，也不得按 area/index 回退。

**阶段建议（开放决定 SV2-OD-06）**：

| 阶段 | 设计持久化 | solve receipt | output/region | 下游消费 |
|---|---|---|---|---|
| P1 读/迁移 | M3 迁移写 `SketchDesign` + markers | 可缺省 | 不生成；旧 regions 只读 | 只读显示/诊断 |
| P2 编辑 | v2 编辑写 `SketchDesign` | 可选写 cache（同 revision/hash） | 可暂不生成 | 特征仍用旧路径/legacy output（**与 ADR-MAP-05 §2.4 冲突；见下**） |
| P3 输出 | 同上 | 写 | 写 `SketchOutputRecord` + RegionId | 按 revision 消费；受 outputEligible 约束 |

> **REQUIRES OWNER/ARB DECISION (C05)：** P2 行“特征仍用旧路径/legacy output”与已批准
> ADR-MAP-05 §2.4（下游绑定 `sketchRevision`，不读可变 `Sketch.params`）及 P0-06
> 单一事实源冲突。Owner 必须在 (A) 先生成 v2 `SketchOutput` 后才允许下游消费 /
> (B) 未生成输出时 fail-closed 阻断下游 之间裁决；不得以本表作为 legacy output
> fallback 的批准，也不得把 under-constrained 设计送入下游。

本文的“v2 编辑/保存”主设计覆盖 P1/P2；P3 的 region 身份与 output 持久化需要
单独的 output 流程设计/评审，不在本稿宣称完成。

### 2.7 持久化不变量（本文建议）

1. **单一设计权威**：同一草图只能有 legacy params 或 `SketchDesign` 之一作为
   设计事实，不得双存。
2. **solved 不入设计**：任何 solved 键/整表坐标/worker 状态/seed 进入
   `SketchDefinitionV2` 即零写。
3. **身份不透明**：客户端 draftKey 不持久；local int 只做 legacy 映射。
4. **行/aspect 一致**：行标记 `sketchId` 必须等于 `definitionJson.sketchId`；
   `paramsVersion`/`sketchRevision`/`designHash` 在 row 与 aspect 之间一致
   （公开 B0 的 `SketchDesign` 字段列表没有独立 `sketchId`）。
5. **写者门**：新写只写 2；旧 writer 拒绝；未知高版本零写；不 strip 未知键。
6. **事务单写权威**：MS 唯一写权威；preview/读/solve frame 零写；一次用户动作
   一个 undo group。
7. **失败零写**：任何格式/身份/绑定/solver/lease/stale 失败不留下半写设计。

---

## 3. v2 草图编辑/保存 API（设计提案）

> 本节是 [DESIGN] 形状提案，不是接口冻结；所有方法/字段名以 shared 契约评审
> 与 CCB 为准，必须 bump `interfaceVersion`、更新 `contract-freeze.json`，并按
> shared → backend → web 配对发布。不得在本文之外另建第二套建模/选择/undo API。

### 3.1 读 API

**推荐：新增 additive 读方法，而不是把设计主体塞进 legacy `SketchDto`。**

```ts
// 名称/字段为设计占位，不是已实现契约
type SketchReadMode = "legacy" | "v2";

interface SketchV2ReadRequest {
  sketchId: string;
  partStudioId?: string;
}

interface SketchV2ReadResult {
  kind: "v2";
  sketchId: string;
  paramsVersion: 2;
  sketchRevision: number;
  designHash: string;
  definition: SketchDefinitionV2;
  // 只读 cache；必须与 revision/designHash 匹配，否则省略
  solve?: SketchSolveResult;
  output?: SketchOutput;
}

type SketchReadResult =
  | { kind: "legacy"; sketch: SketchDto }
  | SketchV2ReadResult
  | { kind: "invalid"; code: string; path?: string; message: string };
```

- 选项 A（推荐）：`getSketchDesign(sketchId, partStudioId?)` 返回上述只读结果；
  `getSketch` 继续作为 legacy 摘要/兼容读面，并保留 v2 摘要字段。优点：不破坏
  `SketchDto` 现有 required 字段；大 payload 按需读取；legacy 消费者不感知。
- 选项 B：在 `SketchDto` 增加 optional `definition?: SketchDefinitionV2`；缺点：
  legacy DTO 的 `entities/constraints/solve` 对 v2 不适用，容易诱导消费方混用；
  仍可能触发大 payload。非推荐。
- 读路径规则：只读、不迁移、不分配 ID、不 rebuild、不写 ledger；v2 行若
  `SketchDesign` 缺失/重复/不一致 → 稳定错误；v1 行返回 legacy snapshot/摘要；
  `paramsVersion>2` → `PARAMS_VERSION_UNSUPPORTED`；非法 v2 字段 → 现有
  `validateSketchV2Fields`/`readSketchOrThrow` 语义，整张读面拒收。
- Web 的 `useSketchSystem` 消费选项 A：`v2Design` 与 legacy `activeSketch` 分离；
  `SketchEntityPicker`/装饰件/尺寸 UI 在 v2 模式只读 `definition`/`solve`/`output`，
  不回退 `SketchDto.entities`。

### 3.2 写 API 选项

| 选项 | 形状 | 优点 | 风险 |
|---|---|---|---|
| A. 扩展现有 `updateSketch` | 仍发整表 `entities/constraints`，增加 `paramsVersion:2` + `design` + base pins | 改动面小；工具现有整表构造可复用 | 仍是整表覆写；身份/ID 分配困难；X-05 非可逆边界不变；无法安全表达 draft→stable ID 映射 |
| B. 新 FeatureOp `applySketchEdit`（推荐） | 有序 mutation batch（create/update/delete），base pins，draftKey，服务端分配 ID | 每次用户动作一个 op；可定义逆变换；不整表覆写；易于 undo/审计 | 工具需从“整表构造”迁移到“动作/批次”；契约与测试成本高 |
| C. 服务端命令流（长驻 edit session） | start/apply/finish session | 适合高交互/Agent | 与现有 FeatureOp/事务边界冲突；不推荐首切片 |
| D. 全量设计替换（仅管理/导入/迁移） | `replaceSketchDesign`，仅 owner/admin/import 路径 | 适合 fixture/迁移/导入 | **禁止作为普通用户编辑通道**；不得进入日常 undo |

**推荐组合**：

1. 普通用户/Agent：`applySketchEdit`（选项 B），一次动作一个 FeatureOp/undo group。
2. 全新草图：`createSketchV2`（轻量创建，初始空设计）或 `applySketchEdit` 带
   `create` 模式；服务端分配 sketch/plane/featureInstance。
3. 迁移/导入/管理：`replaceSketchDesign`（选项 D），显式审计、非用户 undo；
   仍须通过严格 parser、身份/格式/版本门。
4. 拖动：独立 drag session（ADR-MAP-15 §5），不得用上述保存 API 伪装成帧提交。

> **REQUIRES OWNER/ARB DECISION (H08)：** `replaceSketchDesign` 不进用户 undo 属不可逆
> 全量替换，与 P0-10 冲突。必须限定为维护 CLI/受控导入（预览→确认→提交 + ACL/审计 +
> P0 例外登记），禁止普通 UI/Agent 调用；或删除该 API 只保留迁移 CLI。

### 3.4 编辑批次语义

### 3.3 建议的 FeatureOp 形状（占位）

```ts
// [DESIGN] 名称/字段待 shared 评审；不是实现
type SketchEditOp =
  | { kind: "createEntity"; draftKey: string; entityKind: SketchEntityKind;
      entityClass: SketchEntityClass; geometry: SketchEntityGeometry;
      exprParams?: Record<string, PersistedExpression>; origin?: SketchEntityOrigin }
  | { kind: "updateEntity"; entityId: SketchEntityId;
      geometry: SketchEntityGeometry } // 首切片要求角色/顶点集合保持；增删走 delete+create
  | { kind: "deleteEntity"; entityId: SketchEntityId; cascadeConstraints?: boolean }
  | { kind: "setEntityClass"; entityId: SketchEntityId; entityClass: SketchEntityClass }
  | { kind: "createConstraint"; draftKey: string; constraintKind: ManualConstraintKind;
      bindings: SketchEditBinding[]; dimension?: SketchDimensionConstraint;
      continuity?: SketchContinuity; origin?: SketchConstraintOrigin;
      groupId?: string }
  | { kind: "updateConstraintDimension"; constraintId: SketchConstraintId;
      nominal?: Quantity; expression?: PersistedExpression }
  | { kind: "deleteConstraint"; constraintId: SketchConstraintId };

type SketchEditBinding =
  | { ref: { kind: "entity"; entityId: SketchEntityId } | { kind: "origin" }; role: string; side?: SketchBindingSide }
  | { ref: { kind: "vertex"; entityId: SketchEntityId; vertexId: SketchVertexId; role: SketchVertexRole }; role: string; side?: SketchBindingSide }
  | { ref: { kind: "draftEntity"; draftKey: string; role: SketchVertexRole }; role: string; side?: SketchBindingSide };

interface ApplySketchEditInput {
  kind: "applySketchEdit";
  sketchId: SketchId;
  paramsVersion: 2;
  baseRevision: number;          // expected sketchRevision
  baseDesignHash: string;        // expected designHash
  expectedSolveHash?: string;    // optional; last read receipt
  batchId: string;               // client correlation only; not identity/idempotency
  ops: SketchEditOp[];
}
```

- `createSketchV2`（占位）：输入 `planeRef + resolvedFrame`、可选初始空设计/名称，
  服务端分配 `SketchId`/`PlaneId`/`FeatureInstanceId`，写 row markers 与空
  `SketchDesign`；不写 legacy params。是否与现有 feature 树行/`insertSketch`
  共用创建元素，是开放决策。
- `replaceSketchDesign`（占位）：输入完整 `SketchDefinitionV2` + `baseRevision` +
  `baseDesignHash` + `mode:"migration"|"import"|"admin"`；仅用于受控迁移/导入/
  fixture；不进用户 undo；仍须 Naming 校验/分配（或已有稳定 ID）。
- **禁止**在 `updateSketch` 上直接加 `design` 字段并让普通 UI 使用；这会保留整表
  覆写语义并绕过 draftKey 协议。

### 3.4 编辑批次语义

1. **有序、全有或全无**：服务端按数组顺序应用；任一失败整批零写；错误带
   `opIndex`/`path`/稳定 code。
2. **draftKey 解析**：`createEntity` 分配实体/顶点 ID；后续 `createConstraint`
   的 `draftEntity` 绑定在同一批次内解析为真实 `entityId`/`vertexId`。跨批次
   引用必须使用 stable ID，不得复用 draftKey。
3. **更新约束**：首切片只允许尺寸 nominal/expression 更新与显式 driving 变更；
   其他结构变化建议 delete+create，避免未定义的局部重写。`setDimensionDriving`
   / accept-as-driven 需要独立显式 op（ADR-MAP-15 §9.3），不得求解器自动翻转。
4. **删除语义**：`deleteEntity` 若被约束/外部引用/下游特征引用，默认拒绝
   （`sketch/stale-binding` 或 `sketch/entity-in-use`）；`cascadeConstraints`
   必须显式、审计、并在预览中展示；不得静默级联。删除即 tombstone，ID 不复用。
5. **更新实体**：首切片保持顶点角色集合不变；改变 kind、增删控制点/角点等
   结构变化走 delete+create，避免“同一 entityId 语义漂移”。
6. **externalRefs**：P1/P2 首切片建议**不新增/不改写** externalRefs；v2 迁移的
   legacy 草图 externalRefs 为空；投影/Use/Intersection 的 v2 来源需要
   QuerySpec/PersistentRef（B-15-11/AG3），未批准前不得接线（SV2-OD-07）。
7. **不允许**：solved 坐标、region index、局部 int、`class:"reference"`、
   双形态 binding、未批准 kind/conic、未解析 external source。

### 3.5 服务端校验顺序与写者门

推荐顺序（与 ADR-MAP-15 §10.3、B0 §3.2 对齐）：

```text
1. auth/ACL(doc.write) + 写租约 + 会话/连接身份
2. 客户端能力/写模式：off/shadow 拒绝；enforce 且服务端能力匹配才继续
3. 文档级 contractVersion/minWriter/minReader + 行级 paramsVersion=2
4. 格式：LubanCAD 1.0.4 + SketchDesign 类/关系/行标记完整；pre-M3 1.0.4 拒绝
5. 读取当前设计：SketchDesign 唯一、definition 严格解析、designHash 重算、
   row/aspect 一致；legacy row → 必须显式迁移/创建 v2，不得隐式覆写
6. 比较 baseRevision/baseDesignHash/expectedSolveHash（stale 零写）
7. 校验 edit batch：结构、draftKey、绑定、cardinality、Tolerance 适用性、
   禁止键、kind/class、externalRefs 策略
8. NamingService 分配新 ID（同一写事务）；物化候选 design；再次严格解析
9. 构造 SolverNeutralSketchIR；专用 worker solve；校验 SketchSolveResult 信封
10. 若 failed/over：设计零写 + 诊断；若 solved/under：写 SketchDesign + row
    markers + Naming/LegacyNameMapping + operation receipt（同一 BriefcaseTxns/
    命令组）；按阶段决定是否写 solve receipt/output cache
11. 提交后 recheck revision/designHash/lease/digest；返回新 revision/designHash/
    idMap/solve summary；onCommitted 刷新
```

> **REQUIRES OWNER/ARB DECISION (H01)：** 步骤 8–10 把专用 worker 求解放在打开的写事务/
> 写租约内，与 ADR-MAP-02 §2.2 的“GS 求值与 MS 写回分离”存在张力。Owner/架构必须在
> “事务外用 draftKey 求解、事务内只 reparse/身份/一致性写”与“事务内求解 + 明确的
> lease/超时/worker 故障/零写证明”之间裁决；未决前不得声称事务时长与失败零写已被证明。

- 旧 writer/旧客户端：对 v2 行只读/拒绝，`CONTRACT_WRITER_TOO_OLD`；不得
  `zod strip`、不得降级解释。
- `shared strict:false`（X-11）未关闭前，服务端必须自行校验 envelope/未知键；
  不得依赖类型系统或旧 reader 合作。
- v2 写只能由 MS 执行；Web/Agent 不得直接写 aspect/params，也不得把客户端
  solved positions 作为设计。

### 3.6 保存结果与错误

**结果形状建议**（占位，需 CCB）：

```ts
interface SketchEditSuccess {
  ok: true;
  sketchId: SketchId;
  sketchRevision: number;
  designHash: string;
  idMap: Array<{ draftKey: string; stableId: string; kind: string }>;
  solve?: {
    status: SketchSolveStatus;      // solved/under/over/failed
    dof: number;
    outputEligible: boolean;
    solvedHash?: string;
    diagnostics: SketchDiagnostic[];
  };
  committed: true;
}

type SketchEditResult = SketchEditSuccess | { ok: false; error: string; code: string;
  path?: string; diagnostics?: SketchDiagnostic[]; idMap?: never };
```

- 现有 `FeatureOpResult` 只有 `ok/featureId`；需要 additive 扩展或为 sketch edit
  增加明确结果类型。建议 additive optional 字段，避免破坏 legacy 消费者；具体
  由 CCB 决定（SV2-OD-03）。
- 失败码必须 locale-neutral；前端本地化；不得依赖 message 文本。沿用
  ADR-MAP-15 Appendix A 与 M3 的稳定码，新增如：
  `sketch/not-v2`、`sketch/v2-create-unavailable`、`sketch/legacy-write-on-v2`、
  `sketch/base-revision-stale`、`sketch/base-design-hash-stale`、
  `sketch/edit-batch-invalid`、`sketch/entity-in-use`、`sketch/format-unavailable`、
  `sketch/migration-required`（名称待契约评审）。
- `under` 成功写设计时返回 `ok:true` 但 `solve.status:"underConstrained"`、
  `outputEligible:false`；不得让 UI 显示“完全约束”。
- `over`/`failed` 不写设计、不生成 output；可返回诊断供 UI 修正；不得假成功。

### 3.7 事务、undo 与幂等

- 一次用户动作 = 一个 FeatureOp = 一个 undo group。`applySketchEdit` 的 batch
  内部即使包含多条 mutation，仍是一个 group。
- 设计要求每个 mutation 具备可逆语义（before/after 设计快照、删除 tombstone、
  新增 ID 的反向释放/墓碑策略），或整批走正式 HITL（预览→确认→提交+审计）。
  在 X-05 关闭前，不得把现有整表覆写或新的 batch 提交声称为完整 undo。
- `BriefcaseTxns`/saveChanges 仍是提交边界；设计 aspect + row markers + Naming
  记录 + receipt 在同一事务/命令组；失败 abandon 零写。
- preview/shadow/solve 会话零持久写；不产生 undo/journal 条目。
- 迁移/重建/冷开修复不上用户 undo 栈；不得用迁移制造 undo 条目。
- 幂等：`FeatureOp` envelope（`opId`/`baseRevision`/idempotency）尚未实现
  （B-15-06）。本设计要求：未落地前不自动重试、不宣称幂等；客户端 stale 后
  必须重新读面并重新提交。`batchId` 不是幂等键。
- 真实 actor 归因进入 changeset/briefcase/OpLog/audit；Agent 与人类共用同一
  管道；破坏性操作 HITL。

### 3.8 Solver 边界

- MS 从 `SketchDefinitionV2` 构造 `SolverNeutralSketchIR`：名义值、持久绑定、
  seed、`solverLengthTolerance`/`solverAngleTolerance`、iteration budget、
  deadline；不含 libslvs handle/workplane、不含 modeling `Tolerance` 数值输入。
- 求解只走专用 Slvs worker（未来绳墨专用 worker）；不得并入通用 GS kernel
  worker 或在 MS 事件循环内同步全表求解。worker 崩溃只杀 worker，MS 存活；
  last-healthy 仅显示、不可消费。
- `SketchSolveResult` 校验：`ok:true` 仅 solved；under/over/failed 不得掩盖；
  `solvedHash` 重算比对；envelope/tolerances/seed/designHash 匹配；失败
  `sketch/solve-envelope-invalid`/`sketch/solved-hash-mismatch`。
- 设计写策略（建议，开放决定 SV2-OD-04）：
  - `failed`/`overConstrained` → **设计零写**，返回诊断；
  - `underConstrained` → 可写设计（用户保存有效），但 `outputEligible=false`，
    下游不可消费；
  - `solved` → 写设计；若 P3 启用，可写 output cache。
  - 若需要“保存欠定草稿但不求解”或“求解不可用时仍保存”，必须另立 ADR/显式
    `saveWithoutSolve` 管理/导入模式，不得由普通 UI 默认启用。
- 建模 `Tolerance` 只作标注/审计；`modelingToleranceDigest` 不进 `solvedHash`；
  solver/kernel/modeling 容差分字段。
- 求解器许可（X-08/libslvs GPL-3.0-only）保持 blocked；本设计不宣称绳墨可用。

### 3.9 失败与回滚

| 失败 | 持久写 | 输出/消费 | 返回/恢复 |
|---|---|---|---|
| 格式不支持（1.0.3/缺 SketchDesign/pre-M3 1.0.4） | 0 | 无 | `SKETCH_V2_FORMAT_UNAVAILABLE`/`SCHEMA_PRE_M3_104_UNSUPPORTED`；只读/重建 |
| legacy row 未迁移就 v2 写 | 0 | 无 | `sketch/migration-required`；提示迁移或保持 legacy 编辑 |
| v2 行但 aspect 缺失/重复/不一致 | 0 | 无 | 稳定错误；只读/修复流程（不得自动猜） |
| baseRevision/designHash 陈旧 | 0 | 无 | stale；刷新读面/重放编辑 |
| edit batch 非法/绑定缺失/双形态 | 0 | 无 | 稳定 code/path；不部分提交 |
| solver failed/over | 0（设计不变） | 无 output | 诊断；用户修正/重解 |
| worker fault/超时 | 0 | 无 | `sketch/worker-fault`；last-healthy 仅显示 |
| 写事务/lease/权限失败 | 0 | 无 | 结构化错误；重试前重新取租约/base |
| output cache 写失败（P3） | 设计已提交或整体回滚（需选定策略） | 无/旧 cache 不可消费 | 本文建议 cache 失败不回滚设计，但必须留诊断并阻断消费（SV2-OD-10） |
| 迁移未解析项 | 0（旧文档不变） | legacy 只读 | `legacy-unresolved` + 重选；报告可回放 |
| 未知高版本/旧 writer | 0 | 只读/拒绝 | `PARAMS_VERSION_UNSUPPORTED`/`CONTRACT_WRITER_TOO_OLD` |

- 回滚：关闭 v2 写开关；保留 legacy reader；v2 记录只读；不删 schema/字段；
  不做 schema downgrade；不把 v2 展开回旧 int/area 索引冒充等价回滚。
- 失败零写必须由 StandaloneDb/真栈负例证明；不得只靠单元测试。

### 3.10 迁移与 dual-read

**读路径（目标）**

```text
getSketchDesign(sketchId):
  gate = read capability + contractVersion/minWriter/minReader
  row.paramsVersion ?? 1
  1 -> legacy snapshot/摘要只读（不含 v2 design）
  2 -> SketchDesign 唯一 + definition strict + designHash/revision 匹配 -> v2
  >2 -> PARAMS_VERSION_UNSUPPORTED
  读不迁移、不分配、不 rebuild、不写
```

**写路径（目标）**

- 新写只写 `paramsVersion=2` + `SketchDesign`；v1 行由显式迁移/创建转为 v2。
- 旧 `updateSketch`/legacy writer 对 v2 行拒绝；不得双写。

**迁移策略选项**：

| 选项 | 行为 | 优点 | 风险/依赖 |
|---|---|---|---|
| M1 先批量迁移后启用 | 用 M3/CLI 迁移可唯一映射的 legacy 草图，再开放 v2 编辑 | 路径清晰；M3 已存在 StandaloneDb 切片 | M3 未解析项保持 legacy；批量迁移成本/报告规模 B-15-13；产品触发与管理流程未定 |
| M2 首次编辑时 lazy 迁移 | 首次 v2 写在同一事务内迁移该草图 | 用户无感；按需 | 需要把 M3 迁移逻辑做成服务 API；失败零写/报告/回滚更复杂；不得读时迁移 |
| M3 只读 dual-read，不迁移 | 打开 v2 只读显示，legacy 编辑另走 v1 | 最安全 | 用户无法在同一草图获得 v2 编辑；需 UI 清晰 |

- 本文建议：**P1 先只读 dual-read + M1 受控迁移**；P2 再启用 `applySketchEdit`；
  lazy 迁移（M2）只在服务 API、报告、回滚测试完成后考虑。具体由 Owner 决定
  （SV2-OD-05）。
- 迁移证据必须满足 ADR-MAP-15 §4.2：可验证 provenance + 迁移前 hash/revision，
  且无破坏性编辑；缺失即 `legacy-unresolved` + 重选。M3 当前比 ADR 更保守
  （不做一次性 nearest-point 重放，裸实体/最近点绑定保持 unresolved）；产品
  迁移是否扩展重放需单独决定，不能把 M3 现状当作 A11 完整实现。
- 迁移/重建不进用户 undo；失败零写；旧文档保留原字段；迁移报告可回放。
- greenfield v2（无 legacy params）与 migrated v2 必须区分验证：前者不能要求
  `migration.sourceParamsHash`；后者必须有快照证据。M3 迁移验证（私有实现名
  `validateAlreadyV2`，公开仓不可核验）目前面向后者，产品服务需新增明确分支
  （SV2-OD-06/OD-11）。

---

## 4. Web 启用设计

### 4.1 开关与能力握手

**建议新增草图专属构建期开关**，不要复用 feature params 的
`VITE_RPC_V2_WRITE_MODE` 作为唯一门：

```text
VITE_SKETCH_V2_MODE = off | shadow | enforce   （默认 off；非法值=off）
```

| 模式 | 读 v2 design | 本地预览 | 服务端 v2 写 | 说明 |
|---|---|---|---|---|
| `off` | 否（只读摘要/拒绝） | 否 | 否 | 现有 legacy 行为；v2 行只读 |
| `shadow` | 是（只读） | 是（显示/诊断/计划） | 否（显式 `web-v2/shadow-no-write`） | 用于验证读面/工具草稿/错误路径 |
| `enforce` | 是 | 是 | 仅当服务端能力/格式/文档门全通过 | 首切片仍建议禁用 drag |

- 服务端能力（capability handshake，X-11 关闭前以服务端校验兜底）至少：
  `paramsV2`、`sketchV2Read`、`sketchV2Edit`、`sketchV2Drag`、
  `unknownKeyPassthrough`；客户端 1.88+ 声明，服务端按文档/行/租约复验。
- 文档格式：`LubanCAD 1.0.4` + `SketchDesign` 类/关系/行标记；缺一即只读；
  不能用前端 flag 绕过。
- 所有门是 AND：客户端 mode=enforce、服务端能力、文档格式、行 `paramsVersion=2`、
  写租约/ACL、base pins、solver 可用性。任一失败 → 显式原因，不降级 legacy
  写 v2 行，也不静默 strip v2 字段。
- 现有 `rpc-v2-write-gate.ts` 需要扩展或新增 `sketch-v2-write-gate.ts`：
  - `featureOpHasRpcV2Write` 增加 `insertSketch`/`updateSketch`（含 v2 声明）与
    `applySketchEdit` 的识别；
  - off/shadow 下草图 v2 写/预览按同一语义拒收；
  - enforce 下校验完整 v2 身份/base pins/载荷，不得把 feature digest 规则
    机械套到 sketch design（Sketch 的 hash 是 `designHash`，不是 `paramsDigest`）。

### 4.2 UI 流程（目标）

```text
进入草图
  -> useSketchSystem.refresh()
     -> getSketch（摘要/legacy）
     -> 若行 paramsVersion=2 且 mode>=shadow：getSketchDesign（只读）
        -> 校验 identity/designHash/revision；非法 -> readBlockedReason
  -> 渲染：v2 design + 可选 solve/output；legacy 则现有路径
编辑
  -> 工具产生 draft/批次（不是 maxId+1 整表）
  -> shadow：本地预览/计划；保存按钮禁用并显示原因
  -> enforce：applySketchEdit(baseRevision, baseDesignHash, ops)
     -> 成功：idMap 合并、刷新 design/solve/树；onCommitted
     -> 失败：稳定 code/path；stale -> 刷新后重试；solver over/failed -> 诊断
保存/退出
  -> 一次动作一个 FeatureOp/undo group；退出不额外隐式提交
```

`useSketchSystem` 建议新增（名称占位）：

```ts
interface UseSketchSystemV2Additions {
  mode: "legacy" | "v2";
  v2Design?: SketchV2ReadResult;       // 只读设计 + 可选 solve/output
  v2Capabilities?: {
    read: boolean;
    edit: boolean;
    drag: boolean;
  };
  saveSketchEdit(
    ops: SketchEditOp[],
    base: { revision: number; designHash: string; expectedSolveHash?: string },
  ): Promise<SketchEditResult>;
  // applyUpdate/applyConstraintValue 仅 legacy；v2 行必须返回 stable error/zero write
}
```

- `activeSketch`/`v2Design` 单一来源：v2 模式以 `v2Design.definition` 为准；
  `activeSketch` 只做树行摘要/兼容显示；不得同时把 legacy `SketchDto.entities`
  当 v2 编辑 base。
- 选择：`store.canvas.selection` 仍是唯一权威；v2 实体选择使用稳定
  `SketchEntityId`/role；`connection.selectionSet` 只做单向投影。
- 装饰件：viewer 只显示；消费 v2 design + solve/output（或只读兼容）；不参与
  拾取/持久化。
- 错误本地化：`code @ path` 稳定呈现；不依赖 message 文本；不输出私有路径。

### 4.3 工具迁移/禁用矩阵（Web 启用前必须逐项决定）

| 工具/入口 | 当前写路径 | v2 启用策略（建议） |
|---|---|---|
| `SketchCreateTool` | `applyUpdate` 整表 | 改为 `createEntity` draft + `applySketchEdit`；未移植前 v2 模式禁用 |
| `SketchPoint/Line/Circle/Arc/Spline` 等 | 整表 | 同上；按实体 kind 逐项迁移 |
| `SketchAddConstraintTool`/尺寸 | 整表 + 局部 id | 改为 `createConstraint`/`updateConstraintDimension`；driving 变更显式 |
| Fillet/Trim/Extend/Offset/Mirror/Slot/Split/Pattern | 客户端几何 + 整表 | 需定义批次逆变换/派生约束 provenance；未移植前禁用 |
| Paste/DXF import | 整表 | 批量 create + draftKey/idMap；导入需 identity 映射 |
| `SketchEntityPicker` 拖动 | 本地预览 + `onCommitDrag` → `applyUpdate` | v2 模式禁用（推荐）或改 drag session；不得调用 `updateSketch` |
| `applyConstraintValue` | `updateSketchConstraint` | v2 模式改用 `applySketchEdit` 尺寸 op；未移植前禁用 |
| Undo/Redo | 标准 events | 仍由 `BriefcaseTxns`/标准事件；不得第二套 undo |

- **禁止“混合模式”**：v2 草图上任何工具不得回退到 legacy `updateSketch`；否则会
  产生双权威/旧 int 引用/静默改指。未移植的工具在 v2 模式诚实禁用并说明原因。
- 首切片可以只启用“创建空草图 + 点/线/圆/弧 + 尺寸/约束”子集；其余保持 v1
  或禁用；不得宣称全工具可用。

### 4.4 拖动与 X-05

当前路径：

- `sketch-drag.ts` 客户端整表预览；释放一次 `updateSketch`；
- 整表覆写不可逆（X-05）；A8/A10 在 X-05 关闭前不得 PASS；
- v2 设计写入 (`SketchDesign`) 与 legacy solved 写回是两种语义，拖动不能沿用
  “客户端移动几何 → 释放整表覆写”的模式。

**建议**：

1. **P2 首切片 v2 模式禁用拖动**：`SketchEntityPicker` 的 `canEdit`/drag 门拆分为
   `canSelect` / `canDrag`；v2 且 drag capability=false 时只允许选择/右键菜单，
   不生成预览、不调用 `onCommitDrag`；UI 显示“拖动/求解会话尚未启用”的稳定
   原因，不伪造成可拖。
2. **不得 fallback**：v2 行不得把拖动结果通过 `updateSketch` 提交；也不得把
   客户端 solved 坐标写入 `SketchDesign`。
3. **未来 drag 会话**（ADR-MAP-15 §5）：`startSketchDrag`/`solveSketchDragFrame`/
   `cancelSketchDrag`/`commitSketchDrag`；帧零写、frameSeq 单调、旧帧丢弃、
   warm start、deadline/cancel、松开一次 commit/一个 undo group；commit 后端
   重解，只写最小设计 delta + seed artifact；S-4/AT-12 配额未批准前 AT-12
   Not Runnable/No Pass。
4. **推断/accept-as-driven** 同样受 X-05 约束；A10 在 X-05 关闭前不得 PASS。
5. 拖动/推断需要 `sketchV2Drag` 服务端能力 + 独立 flag；即使 `VITE_SKETCH_V2_MODE=enforce`
   也不得自动开启拖动。

### 4.5 读/写 UX 状态

| 状态 | UI 行为 |
|---|---|
| legacy 行 | 现有行为不变（v1 求解/写回） |
| v2 行 + 格式缺失/非法 | 只读；稳定错误；不显示编辑/拖动 |
| v2 行 + shadow | 只读设计 + 诊断/预览；保存/拖动禁用并显示原因 |
| v2 行 + enforce + edit | v2 编辑/保存；under 显示欠约束（蓝）、over/failed 显示错误（红）；不显示“完全约束” |
| v2 行 + enforce + drag 未启用 | 可编辑/保存，拖动禁用；说明 X-05/S-4 |
| stale base | 禁止覆盖；刷新读面，提示重新应用；不自动重放 |
| solver worker fault | 保留上一帧显示/最后已知；标记不可消费；不假成功 |
| 只读 briefcase | 统一只读错误；零 RPC 写/零租约 |

---

## 5. 测试矩阵

### 5.1 证据规则

- 四级证据：单元 / StandaloneDb / 真栈 e2e / 视觉性能（P1-06）。
- 触碰 iModel/RPC/schema/工具事务的改动必须有**真栈**证据；jsdom-only 不宣称
  完成。
- `scripts/map-harness` 的 sketch runner 是合成参考模型；PASS 不是产品/真栈/
  Onshape parity/Gate 证据。
- NR-008/009/010 与 conic 裁决前不冻结对应字段、不记 full。
- 所有 AT 当前 not-run；AT-12 在 S-4 数值批准前 **Not Runnable/No Pass**。
- 未执行 case 不写 PASS；失败/未关闭项必须保留 known-red/blocked。

### 5.2 单元/契约

| 组 | 用例 | 关键断言 |
|---|---|---|
| v2 schema | `SketchDefinitionV2`/实体/顶点/约束/绑定 round-trip | 无 solved/region index/handle；ID canonical；失败不发布 ID |
| design hash | canonical JSON/hash 稳定；键序/undefined/有限数 | row/aspect/definition 一致；篡改失败 |
| dual-read | 缺省/1/2/>2；v2 in legacy params | 1=snapshot；2=design；>2 零写；双存储拒收 |
| write gate | paramsVersion 必填；doc 高版本；旧 writer | `PARAMS_VERSION_UNSUPPORTED`/`CONTRACT_WRITER_TOO_OLD`；不 strip |
| edit batch | draftKey 解析/顺序/失败全有或全无 | idMap 正确；失败零写；不部分提交 |
| binding | role/side 持久；draft→stable；删除/悬空 | 0 silent retarget；missing/ambiguous fail-closed |
| constraint | 16 手工 + 尺寸子族 + continuity；Tolerance 适用性 | 不适用拒收；无 `class:"reference"`/双形态 |
| solver envelope | solved/under/over/failed；ok；solvedHash；conflictRank | ok 仅 solved；under outputEligible=false；fail 无 output |
| output | RegionRefV2 matcher；outputEligible；under 消费 | 无 area/index 回退；`sketch/solve-not-consumable` |
| migration | 证据/hash/nearest/area/split/merge/cross-sketch | 只有 unique 写 v2；否则 unresolved；不重跑 |
| web gate | `VITE_SKETCH_V2_MODE` 三态 + 非法值 | off 零写；shadow 零 RPC 写；enforce 仅完整身份 |
| web hook | legacy/v2 分支；v2 行 legacy 写拒绝 | `applyUpdate` 零写/稳定错误；无第二套状态 |

### 5.3 StandaloneDb / 私有 MS（类别级）

| 组 | 用例 | 关键断言 |
|---|---|---|
| create v2 | 新草图 row markers + SketchDesign + Naming | 无 legacy 双写；revision=1；greenfield 验证分支 |
| edit v2 | 点/线/圆/弧 + 约束 + 尺寸；draft/idMap | 设计事实正确；无 solved 写回；一个 txn |
| markers/aspect | row/aspect 一致；缺/重复/双权威 | fail-closed；零写 |
| legacy snapshot | 迁移后旧 params 字节不变；sourceParamsHash | 不复制旧 solved；可回放 |
| dual-read | v1/v2 读；旧 reader/旧 writer；未知高 | 只读/拒绝；不 strip |
| migration | M3 迁移/verify/dry-run；未解析 | 失败零写；报告可回放；不进 undo |
| stale/lease | base revision/hash/lease 不匹配 | 零写；无半成功 |
| solver | solved/under/over/failed/worker fault | 设计写/零写符合策略；last-healthy 不可消费 |
| cold open/undo | 关闭再开、undo/redo | ID/binding/revision/hash 保持；0 silent retarget |
| greenfield vs migrated | 无 migration 的新 v2；有 migration 的旧转 v2 | 验证分支正确；不误用 `validateAlreadyV2`（私有实现名，公开仓不可核验） |
| cache | solve receipt/output record 匹配/不匹配 | stale cache 不可消费；可丢弃 |
| old writer | `updateSketch` 对 v2 行 | 拒绝/零写；不覆写 SketchDesign |

### 5.4 Web 单元

- `VITE_SKETCH_V2_MODE` off/shadow/enforce/非法值；`useFeatureSystem` 中央门；
- `useSketchSystem` v2 read/legacy 分支；非法 v2 → `readBlockedReason` 零写；
- v2 行 `applyUpdate`/`applyConstraintValue` → 稳定错误零写；
- `SketchEntityPicker` v2 drag 禁用（无预览/无提交）；
- 错误码/路径本地化；stale/under/over/failed 状态；
- 工具 porting 逐项：未移植工具在 v2 模式禁用，不出现 legacy 回退。

### 5.5 真栈 e2e

| 用例 | 关键断言 |
|---|---|
| v1 → M3 迁移 → 打开 | 旧 params 不变；v2 design 可读；未解析项保持 legacy |
| v2 新建空草图 → 画线/圆/弧 → 尺寸/约束 | 一次动作一个 undo；ID 稳定；冷开保持 |
| v2 编辑保存 → undo/redo | 设计/revision/designHash 正确；无半成功 |
| stale 保存 | 拒绝并刷新；不覆盖新 revision |
| under/over/failed | under 可显示不可消费；over/failed 零写/诊断 |
| 旧客户端/旧 writer | 只读/拒绝；不 strip |
| 格式缺失/pre-M3 1.0.4 | 稳定错误/只读；不自动修复 |
| 拖动禁用 | v2 模式无 `updateSketch` 提交；无客户端 solved 入库 |
| 读权限/写租约 | 越权/无租约零写 |
| 冷开/重开 | sketchId/binding/region（若 P3）保持；0 silent retarget |

### 5.6 负路径/故障注入

- solved 键/整表坐标进入 design → `sketch/legacy-solved-field` 零写；
- `class:"reference"`、双形态 binding、区域下标/area 引用 → 拒收；
- draftKey 重复/跨批次复用/未解析 → 零写；
- 删除被引用实体/约束（无显式 cascade）→ 拒收；
- unknown high paramsVersion/contractVersion、旧 writer、旧 reader → 零写/只读；
- v2 行缺/多 SketchDesign、行/aspect hash 不一致 → 零写/只读；
- migration 两候选/零候选/候选随版本变化 → unresolved + 重选；不重跑 nearest；
- solver worker crash/timeout、stale frame（未来 drag）→ 只杀 worker/丢弃旧帧；
- lease 过期/权限失败 → 零写；
- 失败事务后冷开 → 设计/revision 不变；无半写 cache 被消费。

### 5.7 证据边界

- 本文所有测试均为**计划**；未运行、未 PASS。
- M3 的 StandaloneDb 测试与 shared 单测是已有类别级切片证据，不是本文的
  v2 编辑/UI/真栈证据；不得把 M3 测试数当作产品能力。
- AT-15/16/22 等仍 not-run；AT-12 Not Runnable；X-05/X-11 未关闭前不宣称
  A8/A10 PASS。
- 真栈 e2e 需要真实栈、会话注入、workers=1、种子库；不在此文档中运行。

---

## 6. 依赖与门禁

| 依赖 | 当前状态 | 对本设计的影响 | 关闭条件 |
|---|---|---|---|
| **X-05** 非 invertible 草图覆写 | blocked（失效 2026-12-31） | v2 保存/拖动/推断 commit 的 undo 边界；A8/A10 不得 PASS | 可逆 op（设计 delta + 逆）或正式 HITL+审计并更新例外 |
| **X-11** `strict:false`/无握手 | blocked（失效 2026-12-31） | 旧 writer 可 strip v2 字段；写者门不能依赖类型系统 | strict + capability handshake + unknown-key passthrough；关闭或书面续期 |
| **S-4/AT-12** | 未批准；Not Runnable | drag p95/配额/deadline/1k-5k 基准；首切片禁用 drag | Owner 书面批准阈值/机器/fixture/seed |
| **NR-008/009/010 + conic** | pending | skConstraint 绑定、ConstraintType 全集、skImage 字段；conic 分类；不得冻结对应字段 | Owner/规格逐项裁决 |
| **solver worker / X-08** | 私有 backend 有类别级集成；libslvs GPL-3.0-only blocked | v2 编辑保存需 solver preflight；不得把同步 libslvs 路径当 v2 产品 | 专用 worker + 许可边界；on-prem 前替换绳墨/ Legal |
| **FeatureOp envelope**（B-15-06） | 未实现 | `opId`/`baseRevision`/idempotency；安全重试/完整 undo 的前置 | AG4/WP-10 落地 |
| **私有 schema/迁移评审**（B0-OD-06） | M3 additive 1.0.4 切片存在（StandaloneDb-only）；正式评审仍待 | `SketchDesign`/markers/关系/字段冻结；产品迁移 | 私有仓 schema/迁移评审通过 |
| **`sketchCurve` 引用**（B-15-10/OPEN-05） | 未批准 | curve 绑定只能退化 owning entity + role | Owner 对 PersistentRefV2 扩展的书面决定 |
| **externalRefs QuerySpec/PersistentRef**（B-15-11/AG3） | 未批准/未实现 | v2 投影/Use/Intersection 的持久来源；P1/P2 建议不支持修改 | ADR-MAP-06 + AG3/WP-04A |
| **text/image 资产**（B-15-02/14） | 未裁决 | text profile/image 资格；不得冻结字段 | Owner 规格 + 资产/字体方案 + NR-010 |
| **legacy snapshot 保留/GC**（B-15-12/13） | 未定 | 旧 params 保留成本、迁移报告规模 | Owner 接受成本/GC 策略 |
| **CCB/paired release** | interfaceVersion 1.88.0；CCB 版本列车 | 新 FeatureOp/DTO/读方法必须 bump + `contract-freeze.json` + shared→backend→web 同批 | CCB 批准 + 配对发布 + 真栈/StandaloneDb 证据 |
| **M3 greenfield 验证缺口** | M3 verify 假设 migrated v2 | 新 v2 草图可能被 M3 迁移验证（私有实现名 `validateAlreadyV2`，公开仓不可核验）误拒 | 设计并实现 greenfield 验证分支（SV2-OD-06/11） |

---

## 7. 开放决策

| ID | 决策 | 默认/建议 | 未决时行为 |
|---|---|---|---|
| SV2-OD-01 | v2 design 读 API：`getSketchDesign` vs `SketchDto.definition?` | 推荐独立 `getSketchDesign`；legacy `getSketch` 不变 | 不启用 v2 设计读/编辑；只读摘要 |
| SV2-OD-02 | 写 API：`applySketchEdit` mutation batch vs 扩展 `updateSketch` vs 全量替换 | 推荐 batch；全量替换仅迁移/导入/管理 | 不写 v2；保持 legacy |
| SV2-OD-03 | `FeatureOpResult` 扩展 vs sketch 专用结果 | 推荐 additive optional `sketch` 结果 | 不能回传 revision/idMap；不启用 |
| SV2-OD-04 | solver failed/over 时是否允许保存设计；under 是否保存 | 建议 failed/over 零写；under 保存但 outputEligible=false | 未定前只允许 migration/import 写设计 |
| SV2-OD-05 | 迁移触发：M1 批量 / M2 lazy / M3 只读 | 建议 P1 只读 + M1；M2 后置 | 不自动迁移；v2 编辑不开放 |
| SV2-OD-06 | regions/outputs 阶段范围；greenfield vs migrated 验证分支 | P1/P2 仅设计+可选 receipt；P3 输出另设计 | 不生成/不消费 v2 region；旧 regions 只读 |
| SV2-OD-07 | P1/P2 是否允许修改 externalRefs | 建议不允许；迁移值保持只读 | 拒绝修改 stable code；不静默丢引用 |
| SV2-OD-08 | 开关命名/层级与 rollout；服务端能力字段 | 建议 `VITE_SKETCH_V2_MODE=off/shadow/enforce` + 服务端 capabilities | 默认 off；不启用 |
| SV2-OD-09 | v2 drag 禁用 UI vs 等待 drag session | 建议首切片禁用 drag，诚实提示 | 不生成 drag 预览/不提交 |
| SV2-OD-10 | 派生 cache 写失败是否回滚设计 | 建议不回滚设计但阻断消费并留诊断；需评审 | 未定前同事务全有或全无 |
| SV2-OD-11 | greenfield v2 创建是否复用 `insertSketch`/feature 树行 | 建议独立 `createSketchV2` 或明确 mode | 未定前不开放新建 v2 |
| SV2-OD-12 | 并发冲突 UX：stale 后自动重放 vs 用户重做 | 建议禁止自动重放；刷新+用户确认 | 仅返回 stale，不改写 |
| SV2-OD-13 | `sketchRevision` 递增规则（每 op vs 内容变化才递增） | 建议每次成功设计写 +1（opaque） | 实现前冻结；不得混用 changeset |
| SV2-OD-14 | 旧 `Sketch.params` 在新 v2 行上的占位/空值规则 | 建议空串/非权威占位，不写 solved | 未定前只允许迁移行 |
| SV2-OD-15 | 13 实体/约束子集的首切片范围 | 建议先点/线/圆/弧/样条 + 已批准约束/尺寸 | 未移植项禁用，不得假 full |
| SV2-OD-16 | 迁移是否复制旧快照名义值（`nominalSource`）与迁移 pin hash 算法（64-bit FNV-1a vs SHA-256/独立 SHA-256 pin） | **开放，由 Owner 裁决**；ADR-MAP-15 §4.5 允许证据成立时保留名义值；不得把 FNV 当防篡改 | 不复制名义值、不宣称 hash 防篡改，按现状迁移 pin 运行 |

---

## 8. 不宣称

- 本文是 **DRAFT 设计稿**，不是 AIRR/ADR、不是接口冻结、不是 schema 冻结、
  不是实现计划批准、不是 release 或 Gate 证据。
- 不宣称 v2 草图创建/编辑/保存、读 API、写门、Web UI、拖动、推断、
  accept-as-driven、region/output 或 solver 已实现。
- 不宣称 M3 迁移切片是产品 dual-read、产品迁移完成、A11 完成或 nearest-point
  重放已实现；M3 只是 StandaloneDb-only 的受控切片。
- 不宣称 `SketchDesignService` 的 plan-only 能力可写库；其
  `committable:false`/`writePlanOnly:true`/`persistenceImplemented:false` 仍成立。
- 不宣称 X-05/X-11/S-4/AT-12/NR-008/009/010/conic 已关闭；A8/A10 不得 PASS；
  AT-12 Not Runnable/No Pass。
- 不宣称 libslvs 合规、绳墨可用、on-prem 可交付、Onshape parity、13 实体/
  约束全表、122 接口覆盖、S-11、G0/G1/G2/G3/Stage 1 关闭或 release。
- 不宣称私有 schema/迁移评审、Legal/SBOM、独立 ARB/Security 意见已完成。
- 本文不修改 `docs/README.md` 索引；实现 PR 必须按 P1-09 同 PR 更新文档索引、
  能力账本、接口冻结/例外与修改台账。

---

## 附录 A — 参考文件（公开仓）

- `docs/architecture/AIRR-AG1-SKETCH-2026-12-06.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
- `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/EXCEPTIONS.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-drag.ts`
- `luban-cad/apps/web/src/modules/part-studio/components/SketchEntityPicker.tsx`
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-readsurface.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts`
