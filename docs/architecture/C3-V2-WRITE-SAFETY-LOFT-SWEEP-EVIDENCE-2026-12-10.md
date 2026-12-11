# C3 RPC v2 写安全清单：loft/sweep 同步证据（2026-12-10）

状态：**私有后端实现 + 定向/相关 StandaloneDb 测试证据；默认 off；未配对发布、
未启用能力、不勾 Gate/Stage。**
本文件记录私有 `modeling-server` 的 RPC v2 写安全类型清单与已落地 1.90.0 未发布列车
契约（loft/sweep/草图驱动 boolean）的同步事实，不替代 ADR/AIRR，也不构成发布或
能力启用。类别级记录，不含私有源码/路径。

> 2026-12-07 的 `AG1-RPC-V2-WRITE-STATUS-2026-12-07.md` §1.1 列出的安全类型为
> `extrude/revolve/hole/fillet/chamfer/shell`；本文把 1.90 C3 的草图驱动增量纳入同一
> 清单，作为该行的**类别级更新**。该旧状态文档未在本切片改写。

## 0. 效力与不宣称

- 只登记代码路径与可复现测试结果；两仓均未 commit/push。
- 不宣称：paired release、artifact 1.90、真栈 e2e、Linux/CI、G0–G5、Stage 1、
  v2 写默认开启、草图 v2 消费开启、装配/工程图/互操作、legal。
- 默认配置不变：`RPC_V2_WRITE_MODE=off`、`RPC_V2_FIELDS_MODE=off`、
  `SKETCH_V2_FEATURE_CONSUME=off`、`VITE_RPC_V2_WRITE_MODE=off`；
  enforce/shadow 仍为显式 opt-in。
- 不新增 RPC 方法、不改 shared 契约、不改 schema/迁移、不启用任何产品能力。

## 1. 写安全定义

RPC v2 写只落**一个事实源**：同一 `EditTxn` 内写 `ParamsEnvelope.params` +
`Feature.paramsVersion=2` + Naming `featureInstance`（及本次输出 body 的 body 身份）。
`params` 为纯 JSON，无第二几何存储；写入前 fail-closed。

据此，写安全类型分为两组：

1. **既有 6 类**（extrude/revolve/hole/fillet/chamfer/shell）：params 纯 JSON，
   经单一 params 权威解析；其 v2 body/face/edge 引用在写入前经 Naming ledger /
   scope-limited body elements 的只读权威校验（`RPC_V2_REF_*` 稳定码），失败零写。
2. **1.90 C3 草图驱动 4 类**（booleanAdd/booleanSubtract/loft/sweep）：v2 增量只引用
   **v2 草图/区域/线身份**（`RegionRefV2`、`SweepPathRefV2`），不引入任何 v2
   body/face/edge 拓扑引用；区域选择消费仍受默认 off 的
   `SKETCH_V2_FEATURE_CONSUME` 门控。

附加载荷规则（防“夹带”）：

- 草图驱动类型的载荷若出现 v2 body/face/edge 引用（例如在 loft/sweep 参数中夹带
  `edgeRefV2`/BodyRef），稳定拒收 `RPC_V2_WRITE_UNSUPPORTED_FEATURE`。这些类型的
  params schema 没有对应字段；若接受，引用会原样进入 ParamsEnvelope 而无人消费。
- **boolean 仅接受草图驱动形态**（有 `sketchId`、无内联 `profile` 键）。内联 profile
  布尔走两步 trajectory-defense 插入路径，会在 v2 信封写后重写 `Feature.params`，
  形成双 params 权威，因此显式排除。

## 2. 类型矩阵（1.90 面）

| 类型 | 1.90 v2 增量 | 判定 | 理由 |
|---|---|---|---|
| extrude | `regionRefs`、`endVertexRefV2`（另有既有 `mergeScope` BodyRef、`endFaceRefV2`） | 已在清单 | 增量均为草图域选择；既有拓扑/体引用由写入前权威校验；既有 v1 语义不变 |
| revolve | `axisRefV2`、`regionRefs` | 已在清单 | 轴= v2 草图线、面域= v2 草图区域；同一 profile materializer |
| hole | `positionRefsV2` | 已在清单 | 位置= v2 草图点/顶点；无 profile 要求 |
| fillet/chamfer | `edgeRefV2`（含首写 seed 分配） | 已在清单 | 边引用写入前经 Naming/TopologyBinding 权威校验 |
| shell | `faceRefsV2` | 已在清单 | 面引用写入前经权威校验 |
| booleanAdd / booleanSubtract | `regionRefs` | **新增** | 草图驱动布尔；只引用 v2 草图区域；额外要求非内联 profile 形态 |
| loft | `sectionRefs`（有序，≥2） | **新增** | 只引用 v2 草图区域；有序数组=截面顺序 |
| sweep | `profileRegionRefs`（恰 1）、`pathRefV2` | **新增** | 轮廓= v2 草图区域、路径= v2 草图线；无 v2 体/面/边引用 |
| createSketchV2 | —（独立 RPC 方法） | 不适用 | 不经过 FeatureOp v2 写清单；有独立 `SKETCH_V2_CREATE` 默认 off 门 |
| booleanBodies / draft / mirror / featurePattern 等 | 体/面驱动或无 v2 params 契约 | 仍拒绝 | 体/面/边引用或非草图画布参数，不在本切片 |

## 3. 判定一致性审计（1.90 面）

- **extrude**：`regionRefs` 与 `endVertexRefV2` 在 RPC 边界按“形状选择”分类
  （不计入 v2 身份写声明），布尔/索引 legacy 互斥由 shared 严格 parser 裁决；
  `mergeScope`/`endFaceRefV2` 的既有权威校验路径不变。
- **revolve**：`axisRefV2` 与 `regionRefs` 同属草图域；`axis`/`axisRefV2` 恰一由
  shared parser 裁决；写入路径与 extrude 共用同一 profile materializer。
- **boolean**：`regionRefs` 与 extrude/revolve 同一 shared 校验/材料化语义；差异仅在
  存在内联 profile 旧形态与两步插入路径，故增加“仅草图驱动形态”的载荷门。
- **hole**：`positionRefsV2` 只引用 v2 草图点/受支持顶点；无拓扑/体引用。
- **loft / sweep**：`sectionRefs` / `profileRegionRefs`+`pathRefV2` 均为 API 1.90
  additive；RPC 边界只做严格形状校验（scope/ID/唯一性/互斥），不做身份写声明；
  消费仍在默认 off 的 `SKETCH_V2_FEATURE_CONSUME` 之后。
- **createSketchV2**：独立默认 off RPC 方法，不进入 FeatureOp v2 写安全清单。

## 4. 门控与默认行为

- `RPC_V2_WRITE_MODE=off`（默认）：委托切片前 gate，保持
  `RPC_V2_WRITE_DISABLED` / `RPC_V2_WRITER_TOO_OLD` / `RPC_V2_PARAMS_WRITE_UNAVAILABLE`
  等稳定码；不写 v2。
- `shadow`：校验/计划，提交零写（`RPC_V2_WRITE_SHADOW_ONLY`）；预览可运行。
- `enforce`：仅声明 1.88+ 客户端 + 安全类型 + 合法载荷进入服务层；服务层复验
  （纵深防御），存储类型在 update 时按库内行判定。
- `SKETCH_V2_FEATURE_CONSUME=off`（默认）不变：v2 草图行的特征消费仍 fail-closed
  （`sketch/output-unavailable`），本切片未改消费门。

## 5. 测试证据（类别级，私有 modeling-server）

- 定向 v2 写安全（RPC 声明/字段边界 + StandaloneDb v2 写套件）：**71 passed**。
  覆盖 include：loft `sectionRefs`、sweep `profileRegionRefs`+`pathRefV2`、草图驱动
  boolean `regionRefs`（unite/subtract）；exclude：draft/mirror/booleanBodies/
  featurePattern、草图驱动载荷夹带 v2 边/体引用、内联 profile 布尔、非法 1.90 形状。
  `RPC_V2_WRITE_MODE=off` 下 loft v2 声明仍返回切片前稳定码（字段 off→
  `RPC_V2_WRITE_DISABLED`；字段 enforce→`RPC_V2_PARAMS_WRITE_UNAVAILABLE`）。
  StandaloneDb 还证明：loft/sweep 的合法 v2 声明在 `enforce` 下通过写安全校验，
  随后在默认 off 的消费门/严格 v2 截面解析处**零写**停止（不是类型拒收）。
- RPC v2 字段管线（默认 off 读面/写前拒收、能力钉）既有套件：**16 passed**。
- 相关 v2 全量（投影/字段/引用写/捕获/body 身份/topology seed/Standalone/参数权威/
  seed 写入/body 身份写入）：**102 passed**。
- 相关服务/RPC/消费/注册表（FeatureService、FeatureRpcImpl、sketch v2 RPC 面、
  v2 草图消费、特征类型注册表）：**198 passed**。
- 私有 `src/feature` 目录全量：**230 files passed；2627 passed | 1 expected fail |
  8 skipped（2636）；exit 0**。
- `tsc --noEmit`：PASS；改动文件 ESLint：PASS。
- 未出现 flake，无需重跑；上述定向计数不含跳过用例；全量中的 1 expected fail / 8 skipped
  为既有基线，与本切片无关。

## 6. 仍开放

1. **真实启用**：需要 CCB 签字 + shared/backend/web paired release；1.90.0 未发布
   列车未发布，Web enforce 真栈端到端未在本切片验证。
2. **消费未开启**：`SKETCH_V2_FEATURE_CONSUME` 仍 off；v2 草图输出消费能力未开启。
3. **其余类型**：draft/mirror/booleanBodies 等拓扑/体驱动（或无 v2 params 契约）
   类型仍不在安全清单；如未来纳入须单独论证，不得直接套用本清单。
4. **文档同步**：本文只登记类别级事实；旧状态文档/总表未在本切片改写。
5. 未新增 RPC/schema/shared 契约；Gate/Stage/能力账本不变。
