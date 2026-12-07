# ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07

- 状态：**DECIDED（下游迁移已实现；不是 Gate/发布关闭）**
- 日期：2026-12-07
- 范围：公开仓 editor（`@itwin/editor-common` / `@itwin/editor-backend` / `@itwin/editor-frontend`）与私有 modeling-server 的拓扑 id 消费面
- 相关：`docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`、`docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
- 非声明：本 ADR **不**关闭 X-07 / X-30 / X-31，**不**改变 G0 NO-GO / G1 0/15 / Stage1，**不**构成 release 或 native 运行时冻结声明。

## 1. 背景

Native PSBRep op 32 `FacesFromId`、op 33 `EdgesFromId`、op 36 `EdgesFromOwnId` 的
id → 缓存子实体查询已改为**按 cardinality 显式分派**：

- 缺省（请求不带 `allowMultiple`，或 `allowMultiple:false`）= `Cardinality::Unique`：
  恰 1 个命中才成功；0 个命中 → 稳定码 `missing-topology-id`；>1 个命中（分裂/多载体）→
  稳定码 `ambiguous-topology-id`，输出清空、绝不返回分裂集合。
- `allowMultiple:true` = `Cardinality::Any`：返回全部命中（traversal order），并在结果回调中
  携带 `matchCount`（命中总数）与 `cardinality:"any"`；唯一命中时回调为
  `matchCount:1`、`cardinality:"unique"`。

失败路径的原生状态是 `BentleyStatus.ERROR` 且**不回调**；`missing-topology-id` /
`ambiguous-topology-id` 记录在进程可见的 capability 诊断通道，**当前未导出到 JS**。

Editor 既有包装（`facesFromId` / `edgesFromId` / `edgesFromOwnId`）未发送
`allowMultiple`，在 native 改为 Unique 默认后，多载体 id 全部返回 `undefined`；私有
modeling-server 的 fillet/chamfer/shell/faceExtrude/draft/moveFace/草图投影消费方则按
**集合语义**使用这些结果，导致多片（分裂）场景静默失效。

## 2. 决策

### 2.1 Wire 契约（editor-common / editor-backend）

- op32/33/36 请求参数新增可选 `allowMultiple?: boolean`。缺省语义与 native 一致：
  **strict Unique**。
- 结果回调新增可选 `matchCount?: number` / `cardinality?: "unique" | "any"`（旧 native
  二进制缺省时由 editor 以 `subEntityIds.length` 与请求基数回填，保持兼容）。
- `@itwin/editor-common` 新增公开类型：
  `TopologyIdProps`、`TopologyIdQuery`、`TopologyIdQueryOptions`、`TopologyIdMatch`、
  `TopologyIdResolution`、`AMBIGUOUS_TOPOLOGY_ID_CODE = "ambiguous-topology-id"`。
- `SolidModelingCommandIpc` 新增 `resolveTopologyIds(id, query, options?)`，返回
  `TopologyIdResolution`（`resolved` / `missing` / `ambiguous`），用于**显式消费**
  `matchCount`/`cardinality`；该方法的 strict 歧义返回 `ambiguous` 而不抛出。
- `facesFromId` / `edgesFromId` 签名新增可选 `options?: TopologyIdQueryOptions`，
  **默认 strict Unique**。
- `edgesFromOwnId` 签名同样新增可选 options；其**公开契约本来就是分裂片集合**，为保持
  既有行为，缺省 `allowMultiple:true`（`{allowMultiple:false}` 可显式收紧为 Unique）。
  这是唯一一个 wrapper 级默认非 strict 的入口；native wire 缺省仍为 strict。

### 2.2 严格调用的 missing / ambiguous 区分

native 对 missing 与 strict ambiguous 都返回 ERROR 且无回调，且 JS 侧拿不到 capability
码。Editor wrapper 因此在**strict 调用失败后追加一次 `Cardinality::Any` 探测**：

- 探测命中 >1 → 抛结构化 `ITwinError`，`iTwinErrorId.key = "ambiguous-topology-id"`；
- 探测命中 0 → 返回 `undefined`（missing 仍是普通答案）；
- 探测命中 1 → 按 resolved 返回。

这样 strict 调用方**不会**把分裂状态静默当成 missing，也**不会**收到分裂集合；Any 探测只
发生在 strict 失败路径。

### 2.3 下游调用点分类（私有 modeling-server）

| 调用点 | 语义 | 传参 |
|---|---|---|
| fillet `edgesFromOwnId` | 分裂片集合同入 blend | `allowMultiple:true` |
| chamfer `edgesFromOwnId` | 分裂片集合同入倒角 | `allowMultiple:true` |
| shell `facesFromId` | 面分裂多片全入偏置集 | `allowMultiple:true` |
| draft `facesFromId`（faces） | 面分裂多片全入拔模 | `allowMultiple:true` |
| draft `facesFromId`（neutralFace） | identity-unique，恰 1 片 | strict（缺省） |
| moveFace `facesFromId` | 面分裂多片同距偏移 | `allowMultiple:true` |
| faceExtrude `facesFromId` | 取集合后仍要求恰 1，借片数区分 0/>1 诊断 | `allowMultiple:true` |
| mirror faceRef `facesFromId` | identity-unique，恰 1 片 | strict（缺省） |
| upToSurface/upToNext `facesFromId` | identity-unique，恰 1 片 | strict（缺省） |
| sketch projection `edgesFromOwnId` / `facesFromId` | 投影层自行判 `fragments=N` 歧义 | `allowMultiple:true` |
| web 边删除 `edgesFromOwnId` | 删除同 id 全部分裂片 | wrapper 默认 set |
| 既有直接调用测试 | 保持原语义，不改断言 | wrapper 默认/显式 |

## 3. Core 边界

`IModelDb.elementGeometryCacheOperation` 的顶层请求键集合仍为
`{id, op, params, onGeometry}`；`params` 是逐 op 的开放载荷（core-common 类型为
`any`）。本次新增字段位于 `params` 内，**不需要**修改 core 的 plain-data snapshot /
unknown-key 拒绝逻辑；顶层拒绝强度不变。editor 仍经 `assertOperationDispatchAllowed`
与 X-07 runtime handshake 后才 dispatch。

## 4. 迁移与影响半径

- 公开 editor 契约 additive；旧调用方不传 options 时，`facesFromId`/`edgesFromId`
  从“可能返回分裂集”变为 strict（分裂即稳定错误）。现存公开调用点仅 web 边删除
  （`edgesFromOwnId`，默认 set，不受影响）。
- 私有 modeling-server 已按 §2.3 显式分类；identity-unique 入口保持 strict。
- 无 schema/BIS/params 变更；无持久数据迁移；无 RPC `LubanFeatureRpcInterface` 版本变更。
- 回滚：回退 editor wrapper/调用点即可；native op 号与 wire 形态未变，`allowMultiple`
  缺省即旧 strict 默认。

## 5. 验收

- `@itwin/editor-backend` 全量单测（含新增 cardinality 包装测试）通过。
- 私有 backend：M6dEdgeId 5/5、M6dEdgeRefFillet 4/4、ShellFlow 10/10（同跑 19/19）；
  TopologyId/ResolveFaceRef/ResolveEdgeRef/FilletFlow/ChamferFlow/FaceExtrudeFlow/
  Draft/ExtrudeDraft/MoveFace/SketchProjection(Snapshot/Flow)/SketchEdgeProjection(Flow)/
  UpToSurface 14 suites 140/140；全量 backend suite 311/312 files、3717 passed /
  1 expected fail / 24 skipped；`tsc --noEmit` PASS。
- 未执行：真栈 e2e、发布产物验证。

## 6. 残余风险（不关闭任何 Gate）

1. native `ambiguous-topology-id` / `missing-topology-id` capability 码未导出到 JS；
   本 ADR 用 Any 探测在 JS 侧复现分类，探测与 strict 调用之间依赖同一 keyed kernel
   线程与缓存现场（非事务性快照）。
2. strict 失败路径多一次 native 查询（仅失败时）。
3. 旧 native 二进制不返回 `matchCount`/`cardinality` 时使用回填值，无法区分“旧版无元数据”
   与“新版返回 0”（0 只会出现在无命中分支，已按 missing 处理）。
4. 本迁移未接入真栈 e2e；发布产物中的 addon/editor/web 配对仍需发布门验证。
5. X-07 / X-30 / X-31 状态不变；G0 NO-GO、G1 0/15、Stage1 未启动。
