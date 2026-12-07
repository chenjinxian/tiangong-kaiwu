# AG1 B0-QUERY：Q-1 勘误草案、Q-2 nodeId 规则与文档锚点 resolver 实施级设计（OWNER APPROVED 2026-12-06；原 DRAFT / PENDING OWNER）

> **状态：OWNER APPROVED 2026-12-06（Q-1 勘误 + Q-2 规则）；原 DRAFT / PENDING OWNER。**
> 批准不等于独立 ARB/Security/Legal、格式冻结、实现完成、release 或 Gate；许可项仍 blocked。
> 本文是 B0（跨域准备）的 **docs-only 实施级设计**，依据 Owner 2026-12-06 批准的
> `AIRR-AG1-QUERY-2026-12-06.md`（OD-04）与
> `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` §3.3 编写。
>
> **关键效力声明**
>
> 1. **AIRR 批准不等于 Q-1/Q-2 批准。** Q-1（ADR-MAP-06 §2.1 勘误）与 Q-2
>    （CH-Q2-01..05 采纳）在本文件中仍为 **PENDING OWNER**；Owner 未书面签字前，
>    ADR-MAP-06 原文继续有效，本文件不修改任何 ADR/AIRR 的批准状态
>    （`AG1-CONTRACT-HARDENING-2026-12-06.md` §0.1、G-01）。
>    **（2026-12-06 更新：Owner 已按下方批准记录批准 Q-1 勘误与 Q-2 规则；
>    ADR-MAP-06 原文的正式勘误文字/索引登记仍待 B1 文档修订，本批准不自行改写 ADR。）**
> 2. 本文不实现 QueryEngine runtime、GS/op-local、MS resolver、RPC/schema、
>    shared/backend/web 产品代码；不启动真栈；不 commit/push。
> 3. 本文不是 release、不是 Gate/Phase B 通过、不是独立 ARB/Security/Legal
>    意见、不是格式冻结、不是实现/测试完成证据。
> 4. **不宣称 QueryEngine、GeometryService、文档锚点 resolver、Selection UI、
>    Query Variable、传播、ordered Reorder 已实现。** 现有 shared 查询模块是
>    契约/参考模型；`scripts/map-harness` 32 案是合成 harness，不是产品证据。
> 5. 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
>    Stage 1 未启动；无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/
>    GPL/libslvs）保持 blocked。
>
> **2026-12-06 后续实现状态**：`B1-QUERY-SHARED` shared-only 契约第一切片已实现，
> 并经 `B1-QUERY-FIX`/`B1-QUERY-FIX2` 修复复核 P1/P2（`query-v2.ts`；见 §9.2）。
> 该实现不包含 QueryEngine/GS/backend/RPC/schema/迁移/发布，不改变 Gate；
> preview 未实现（无 preview/compile API，preview 零写路径不存在）；Q-7/N-4/
> Q-6、X-11、私有 resolver/schema 评审仍是 B1 实施门。
> **2026-12-07 后续**：私有 backend 的 document-anchor resolver/preflight/写回
> 重查 StandaloneDb 第一切片已实现（见 §9.4）；仍无 RPC/QueryEngine/GS/op-local/
> 迁移/真栈/发布，Gate 不变。
>
> 日期：2026-12-06
> Owner：chenjinxian（owner-acting；Q-1/Q-2 已于 2026-12-06 批准）
> 适用范围：AG1/AG2 QUERY 准备；GS/op-local runtime 明确留给 AG3/WP-04A。
> 公开仓边界：本文只含类别级描述，不含私有仓路径、源码、密钥或 native 证据。

> **Owner 批准记录（2026-12-06，chenjinxian）**
>
> - **Q-1 勘误：批准** —— 唯一 `PersistentRefV2`（14-kind ID-only、`refVersion:2` +
>   完整 `RefScope`）；`OutputRef` 不在联合内，走
>   `ReferenceTarget = PersistentRefV2 | OutputRef`（D-08 B/F-04）；CH-Q1-01/03 的
>   修订范围按 §1.4；face/edge/vertex 锚点与 NAMING `TopologyBinding` 模型一致
>   （D-B0-04 同日批准，拓扑载体为按需 `TopologyBinding`）。
> - **Q-2 规则：批准** —— 采纳 CH-Q2-01..05（nodeId 创建时分配、持久 opaque、
>   不可变、canonical path 派生、queryHash/digest 与写入/编译规则），
>   `QuerySpecV2 { queryVersion:2, query }` 信封、`ResolvedOutputAnchorBinding`
>   与建议错误码按本文纳入 B1 契约设计（最终错误码以契约评审为准）。
> - **仍为 B1 实施门（未批准/未完成）**：Q-7 新 RPC 需先立 ADR；N-4 实现级
>   BIS/schema/迁移 ADR；N-5 同文档/当前 workspace 边界实现；Q-6 前端候选枚举
>   收敛；Q-3..Q-8 其余项；X-11 关闭/续期；私有仓 resolver/schema 评审；
>   TopologyRef 身份迁移先于新写；GS/op-local runtime 属 AG3。
>
> **批准边界**：owner-acting；不替代独立 ARB/Security/Legal、不是格式冻结/实现完成/
> release/Gate；许可项仍 blocked；本地 commit 未授权；contract bundle 仍 dirty
> （`--mode release` 仍被拒）。批准不修改 ADR-MAP-06 原文；正式勘误文字与索引登记
> 由 B1 文档修订落地。
> **2026-12-07 DOCS-CLEAN 更新（历史时点）**：clean commit `728ae63aab` 已创建
> （未 push/未 release）；bundle 已在该 commit 上重生成 `a59829b6…`（clean，
> ci/release PASS）；当前 clean bundle 见 `AG1-PHASE-B-STATUS`（source `0e04e95d…`、
> bundle `15c234d9…`；2026-12-07 DOCS-FINAL2 复核：已 push
> （HEAD=origin=06cb818307）、未 release）；上方 2026-12-06 时点 dirty 表述为历史；
> Gate 不变。

---

## 0. 范围、输入与事实基线

### 0.1 本文回答什么

1. **Q-1**：给出 ADR-MAP-06 §2.1 的**可签字勘误文本**——唯一
   `PersistentRefV2`（ID-only），`ECInstanceId`/`BodyRef.bodyKey`/tree-id
   仅允许 legacy；明确“替换段落/保留段落/被取代段落”。
2. **Q-2**：逐条规范 CH-Q2-01..05——nodeId 创建时分配、持久 opaque、
   不可变、canonical path 派生、queryHash/digest/错误码、编译/写回规则。
3. **文档锚点 resolver 实施级 schema**：body/face/edge/vertex（拓扑锚点与
   D-B0-04 一并裁决）/草图/平面/`RegionRef`/`MateConnectorRef`/Query Variable/
   已物化 `OutputRef`；preflight；写回重查；legacy dual-read。
4. **解析语义**：0/stale、1/唯一、>1/ambiguous、unsupported；
   禁止 area/index/nearest/bbox/head 回退。
5. **迁移/回滚/测试计划**；GS/op-local 边界留给 AG3。

### 0.2 输入文档

- `docs/architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` §3.3、§5.3、§8.1
- `docs/architecture/AIRR-AG1-QUERY-2026-12-06.md`（Owner approved 2026-12-06）
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`（§2.1、§2.2、§2.5、§5）
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` §3（Query/Selection）
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md` §1（Q-1）、§10（Q-2）
- `docs/architecture/AG1-AIRR-REDTEAM-2026-12-06.md` Q-1/Q-2
- `docs/architecture/CONTRACT-FORMAT-DECISIONS-2026-12-06.md` §4（F-04 / D-08 B）
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md` §2.2–2.5
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md` §2.2–2.4
- `docs/architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md` §5（OD-04）

### 0.3 当前代码/契约事实（只读复核）

> 以下为 2026-12-06 只读复核结果，用于设计对齐；**不是实现完成证据**。

| 事实 | 位置 | 对本设计的影响 |
|---|---|---|
| 身份联合为 14 kind ID-only `PersistentRef`，另有 `LegacyBodyRef` 显式分离 | `luban-cad/packages/shared/src/modeling/identity.ts` | 作为 `PersistentRefV2` 的结构基线；legacy 不得赋给该联合 |
| 身份解析为四态 `RefResolution`（resolved/stale/ambiguous/unsupported），含 `NAME_*` 结构化错误码 | `identity.ts`、`naming-service.ts` | 文档锚点 resolver 复用命名服务，不另造身份/回退 |
| 命名服务有只读 `preflight()`（zero write）与 `classifyLegacy`/`resolveLegacy` | `naming-service.ts` | 锚点 preflight 与 legacy dual-read 复用这些语义 |
| 查询 AST 已带 `QueryNodeMeta{version:1,nodeId,anchor?}`、`QueryNodeIdAllocator`、`queryHashFor`、`ResolvedAnchorBinding`/digest 校验 | `luban-cad/packages/shared/src/modeling/query.ts` | Q-2 的 shared 参考契约已具雏形；新写语义仍需 `queryVersion:2` 与 Owner 采纳 |
| 查询 `PersistentRef` 仍是与身份并行的结构联合（9 kind，字段名 `id`） | `query.ts` | Q-1 必须收敛为唯一 `PersistentRefV2`；并行联合只作适配器输入 |
| `ReferenceTarget = PersistentRefTarget \| OutputRefTarget` 已存在；`OutputRef` 是 companion | `luban-cad/packages/shared/src/modeling/reference-target.ts` | Q-1 勘误必须服从 D-08 B/F-04：`OutputRef` 不进入 `PersistentRefV2` |
| 现有后端 RPC 只有 `resolveFaceRef`/`resolveEdgeRef` 单子实体解析 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（1.87.0） | 新 `resolveQuerySpec` 若新增 RPC，按 Q-7 先立 ADR；B0 只设计 schema |
| query harness 32 案 + identity harness 20 案为合成参考模型 | `scripts/map-harness/corpus/{query/algebra,identity/adversarial}.json` | 只作语义/fixture 参考，不记产品 PASS |
| `check-modeling-freeze`、`check-contract-freeze`、`check-contract-bundle --mode ci` 全绿 | `scripts/check-*.mjs` | B0 文档不改变冻结面；见 §7 |

### 0.4 非目标

- 不实现 QueryEngine/GS/op-local；不实现 MS 文档锚点 resolver。
- 不接 RPC/DTO、不写 BIS/EC schema、不改 `params`、不迁移数据。
- 不实现选择 UI/传播/Query Variable/ordered Reorder。
- 不裁决 Q-3..Q-8 等 Medium/Low；不裁决私有仓证据、许可项、性能预算。
- 不宣称 55 op/122 接口接入或 Onshape parity。

---

## 1. Q-1（Critical）：ADR-MAP-06 §2.1 勘误草案（OWNER APPROVED 2026-12-06；原 PENDING OWNER）

### 1.1 Finding 回顾

- ADR-MAP-06 §2.1 把 `BodyRef` 放进 `TopologyPersistentRef`；当前 shared
  `BodyRef{bodyKey}` 的 `bodyKey` 是 body 元素的 ECInstanceId 存储句柄。
- §2.1 的 `feature` 分支只写 `featureId: string`，未区分
  `FeatureTreeEntry.id`（树行 id）、`FeatureTreeEntry.stableId`（迁移来源）
  与最终 `FeatureInstanceId`。
- 设计包 §3.5 另造了 `BodyIdRef`/`PartRef`/`FeatureInstanceRef` 等 union，
  与 §2.1、`identity.ts`、`query.ts` 形成多套 `PersistentRef`。
- 直接按现状实现会把 ECInstanceId/tree-id 存入“持久”查询引用，在 copy/fork/
  restore/冷开后静默改指或永久 stale；与 AIRR-QUERY A10（QuerySpec 不含
  ECInstanceId）直接矛盾。

### 1.2 替换文本（Replace ADR-MAP-06 §2.1）

> **生效条件**：Owner 书面批准本勘误后，以下文本整体替换 ADR-MAP-06 §2.1
> 的标题下正文（两个 TS 代码块与三条 bullet）。未批准前，以 ADR-MAP-06 原文
> 为准（G-01）。

```markdown
### 2.1 总原则与持久引用（勘误 2026-12-06）

- **每个几何选择输入持久化 `QuerySpec`（设计意图，`queryVersion:2`）+ 可选
  compiled `PersistentRefV2[]`；禁止只存 `FaceRef[]`。** 直接点击也表达“恰好
  这些稳定实体”，故归一为 `literal`。
- QuerySpec 保存 seed、传播、来源与集合关系，在 pinned revision/config 上求值；
  compiled refs 只是可失效缓存，不是第二事实源或 stale fallback。
- **新写入与 QuerySpec 只接受唯一 `PersistentRefV2`**：ID-only、带
  `refVersion:2` 与完整 `RefScope`。旧 `BodyRef{bodyKey}`、`ECInstanceId`、
  tree-id、裸 `LubanTopologyId{nodeId,entityId}` 仅允许 legacy DTO；
  `PartRef` 不等于 `BodyRef`。
- **`OutputRef` 不是 `PersistentRefV2` 的成员**（D-08 B / F-04）；需要“输出 +
  revision”的 API 使用 `ReferenceTarget = PersistentRefV2 | OutputRef` 显式包装。
- 内核 handle、ECInstanceId、bodyKey、tree-id、面积/索引/质心/最近点/包围盒/
  屏幕坐标/行号不得进入 QuerySpec。
```

#### 1.2.1 `PersistentRefV2` 联合（替换 §2.1 的 `TopologyPersistentRef`/`PersistentRef`）

```ts
// 设计契约，不是产品代码；字段名以 identity.ts 的 14-kind 联合为结构基线。
interface RefEnvelopeV2 {
  /** 2 = hardened persistent ref；无此字段的旧 DTO 由 legacy reader 处理 */
  refVersion: 2;
  /** 持久化时必须物化为完整 RefScope；InheritScope 只允许输入 DTO */
  scope: RefScope;
}

interface BodyIdRefV2 extends RefEnvelopeV2 {
  kind: "body"; bodyId: BodyId;
}
interface FaceRefV2 extends RefEnvelopeV2 {
  kind: "face"; bodyId: BodyId; faceId: FaceId;
}
interface EdgeRefV2 extends RefEnvelopeV2 {
  kind: "edge"; bodyId: BodyId; edgeId: EdgeId;
}
interface VertexRefV2 extends RefEnvelopeV2 {
  kind: "vertex"; bodyId: BodyId; vertexId: VertexId;
}
interface PlaneRefV2 extends RefEnvelopeV2 {
  kind: "plane"; planeId: PlaneId;
}
interface CurveRefV2 extends RefEnvelopeV2 {
  kind: "curve"; curveId: CurveId;
}
interface SurfaceRefV2 extends RefEnvelopeV2 {
  kind: "surface"; surfaceId: SurfaceId;
}
interface RegionRefV2 extends RefEnvelopeV2 {
  kind: "region"; sketchId: SketchId; regionId: RegionId;
  signature?: string;            // 只做 matcher，不做候选搜索
  sketchRevision?: number;       // pin；不匹配 => stale(revision)
  paramsVersion?: 1 | 2;         // 新写必须显式；legacy DTO 才允许省略
}
interface PartRefV2 extends RefEnvelopeV2 {
  kind: "part"; partId: PartId;
}
interface FeatureRefV2 extends RefEnvelopeV2 {
  kind: "feature";
  /** 必须是 FeatureInstanceId；不是 FeatureTreeEntry.id/stableId */
  featureInstanceId: FeatureInstanceId;
  portId?: string;
}
interface SketchRefV2 extends RefEnvelopeV2 {
  kind: "sketch"; sketchId: SketchId;
}
interface SketchEntityRefV2 extends RefEnvelopeV2 {
  kind: "sketchEntity"; sketchId: SketchId; entityId: SketchEntityId;
}
interface SketchVertexRefV2 extends RefEnvelopeV2 {
  kind: "sketchVertex"; sketchId: SketchId; entityId: SketchEntityId;
  vertexId: SketchVertexId; role?: SketchVertexRole;
}
interface MateConnectorRefV2 extends RefEnvelopeV2 {
  kind: "mateConnector";
  mateConnectorId: MateConnectorId;
  /** ID-only lineage；不是 output revision 的替代，也不是 query text/kernel handle */
  bodyId?: BodyId;
  ownerFeatureInstanceId?: FeatureInstanceId;
}

export type PersistentRefV2 =
  | BodyIdRefV2 | FaceRefV2 | EdgeRefV2 | VertexRefV2
  | PlaneRefV2 | CurveRefV2 | SurfaceRefV2 | RegionRefV2
  | PartRefV2 | FeatureRefV2 | SketchRefV2 | SketchEntityRefV2
  | SketchVertexRefV2 | MateConnectorRefV2;

/**
 * 需要“实体身份 或 输出+revision”的 API 使用显式包装；
 * 不得把 OutputRef 强转/塞入 PersistentRefV2。
 */
type ReferenceTargetV2 = PersistentRefV2 | OutputRef;
```

- `FaceRefV2/EdgeRefV2/VertexRefV2` 的 `bodyId + faceId/edgeId/vertexId`
  是 ID-only；`faceId/edgeId/vertexId` 即 NAMING §2.7 的
  `TopologyBinding.bindingKey`，必须经 `TopologyBinding`/id-map 校验
  `bodyId/outputRevision/persistentId`（§3.4.1）；不得退回裸
  `LubanTopologyId{nodeId,entityId}`，也不得按 `persistentId` 反查身份。
- `FeatureRefV2` 的 `featureInstanceId` 是最终身份；`FeatureTreeEntry.id`
  永不使用，`stableId` 只允许作为迁移来源。ADR-MAP-06 §2.2
  `upstreamFeature.featureId` 在本勘误中等同 `FeatureInstanceId`（类型别名），
  持久 ref 的字段名统一为 `featureInstanceId`。
- `SketchVertexRefV2.role` 是非身份结构绑定；`vertexId` 才是权威。
- `RegionRefV2.regionId` 新写必填；signature 只做一致性校验；不得按
  regionIndex/面积排序/loop 下标解析。
- `MateConnectorRefV2` 只能承载 ID-only 身份；完整 mate connector 输出
  anchor（`OutputRef + bodyId + owner/attachTo lineage`）是 companion
  payload，见 §3.4，不属于联合成员。

### 1.3 保留段落（Retain）

以下 ADR-MAP-06 内容**不因 Q-1 勘误改变**：

1. §2.1 的三条总原则语义（设计意图持久化、compiled refs 可丢弃、
   PartRef ≠ BodyRef、禁止 kernel handle/ECInstanceId/面积下标）保留，按
   §1.2 的措辞替换。
2. §2.2 `QuerySpec` 代数（17 kind）、`EntityPredicate`、
   `AdjacencyRelation`、`PropagationRule` 保留；仅把
   `literal.refs: PersistentRef[]` 的类型改为 `PersistentRefV2[]`。
3. §2.3 `SelectionSpec`/`SelectionInput`/`CompiledQuery`、严格 JSON 与
   toggle/range/box/ordered 规则保留；`SelectionInput.query` 类型改为
   `QuerySpecV2`（见 §2.6）。
4. §2.4 Create Selection 传播映射保留；传播仍是后端算子，前端只发 seed+rule。
5. §2.5 pinned 解析、两层解析、`ResolvedAnchorBinding`、cardinality 四态
   保留；nodeId 规则按 Q-2 升级（§2），`OutputRef` 锚点按 §3.4 以 companion
   binding 扩展，不改 `ResolvedAnchorBinding.refs` 的 `PersistentRefV2[]` 类型。
6. §2.6 Query Variable 与 dirty closure 保留；history 行依赖 WP-06B/AG4 不变。
7. §2.7 草图集成保留；`SketchExternalReference.source` 指向
   `QuerySpecV2 | PersistentRefV2`；`SketchBindingRef` 只用于草图内部绑定。

### 1.4 被取代段落（Supersede）

| 原文位置 | 原文/草案 | 处置 |
|---|---|---|
| ADR-MAP-06 §2.1 `TopologyPersistentRef` | `FaceRef \| EdgeRef \| ... \| BodyRef` | 由 §1.2 的 14-kind `PersistentRefV2` 取代；`BodyRef{bodyKey}` 出联合 |
| ADR-MAP-06 §2.1 `PersistentRef` | feature `featureId: string` 未指定身份 | 改为 `featureInstanceId: FeatureInstanceId`；tree id/stableId 只作 legacy/迁移 |
| ADR-MAP-06 §2.1 `RegionRef`/`MateConnectorRef` 简写 | 字段不足以表达 scope/revision/lineage | 以 §1.2 `RegionRefV2`/`MateConnectorRefV2`（ID-only）+ §3.4 companion 为准 |
| CH-Q1-01 草案 `PersistentRefV2` | 含 `OutputRef`、`BodySetRef`、`OccurrenceRef`；`TopologyRef{kind:"topology",topologyKind}`；rich `MateConnectorRef` | 被 F-04/D-08 B 与 identity 14-kind 基线修订：移除 `OutputRef`/`BodySetRef`/`OccurrenceRef`，拓扑用 face/edge/vertex 三 kind，mate connector 用 ID-only |
| CH-Q1-03 草案 Plane/Curve/Surface 映射 | 全部映射到 `OutputRef`/`BodyIdRef`，不保留独立 v2 ref | 修订：`PlaneRefV2`/`CurveRefV2`/`SurfaceRefV2` 保留为 ID-only 成员；feature 输出的 revision pin 由 `OutputRef` companion 表达 |
| 设计包 §3.5 的并行 union | `BodyIdRef`/`PartRef`/`FeatureInstanceRef` 等另一套字段 | 只作实现草案；实现必须收敛到本 §1.2 联合，不冻结第二套 |
| shared `query.ts` 的结构联合 | 9 kind、字段 `id`/`bodyId`/`sketchId` | 保留为适配器/编译输入形状；`literal.refs` 收紧为 `PersistentRefV2`；禁止持久化并行形状 |

> 说明：CH-Q1-01 的其余关键规则（禁止值清单、精确字段映射、QuerySpec 准入）
> 继续有效；本表只修订其“联合成员/字段形态”与 F-04 的冲突部分。
>
> `BodySetRef`/`OccurrenceRef` 暂不进入 `PersistentRefV2`：其语义/生命周期
> 属 body-set（ADR-MAP-10）与装配 occurrence（ADR-MAP-12）域，AG1 不冻结。
> 如 Owner 要求纳入，必须在勘误中显式列出 scope/生命周期与迁移规则，
> 不得由实现默认扩展联合。

### 1.5 legacy-only 值与禁止值

以下值**不得**出现在 `PersistentRefV2`、`QuerySpecV2`、v2 feature/sketch
params 或新写选择输入中；只允许在 legacy DTO、迁移输入、BIS 存储定位或
审计日志中作为**非持久句柄**：

| 值 | 允许位置 | 禁止为身份的理由 |
|---|---|---|
| `BodyRef.bodyKey` / `BodyInfo.bodyKey` | legacy DTO、迁移输入 | ECInstanceId 存储句柄；copy/fork/冷开可变 |
| `ECInstanceId`/`ElementId`（含字符串化/前缀包装/隐式 JSON 字段） | BIS 存储定位、迁移、审计 | 存储句柄，不是设计引用 |
| `FeatureTreeEntry.id` | 仅 legacy 读 | 树行 id，重排/重建可漂移 |
| `FeatureTreeEntry.stableId` | 仅迁移来源 | 必须落到 `FeatureInstanceId` 记录后才可新写 |
| 裸 `LubanTopologyId{nodeId,entityId}`、`FilletEdgeRef.edge` 原值 | legacy DTO | 拓扑位置句柄；ADR-MAP-03 要求 `TopologyRef` 身份 |
| `CacheId`/`subEntityId`/`localEntityId`/`entityIds:number[]`/局部 int | 会话/capture、legacy | 工具活跃期有效，不可持久 |
| `regionIndex`/面积排序/质心/数组下标/最近点/包围盒 | 无（任何新写） | 违反 ID-first 与 fail-closed |
| 内核 FaceId/EdgeId、libslvs handle、workplane、屏幕坐标、行号 | 无（任何新写） | 非持久平台契约 |

### 1.6 Q-1 批准块（OWNER APPROVED 2026-12-06；原 PENDING OWNER）

| 项 | 状态 |
|---|---|
| 替换 ADR-MAP-06 §2.1 为 §1.2 文本 | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认 `OutputRef` 不在 `PersistentRefV2`（服从 D-08 B/F-04） | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认 14-kind 联合为唯一 `PersistentRefV2` 结构基线 | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认 CH-Q1-01/03 的修订范围（§1.4） | **PENDING OWNER**（历史）；**2026-12-06 已批准** |

> 批准后，建议在 ADR-MAP-06 文首追加勘误记录（日期/签字/替换范围），
> 并在 `INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、
> `modeling-contract-freeze.json` 同 PR 记录；**B0 不执行这些变更。**

---

## 2. Q-2（High）：nodeId 规则（OWNER APPROVED 2026-12-06；原 PENDING OWNER）

> 采纳 CH-Q2-01..05，并补充 `queryVersion:2` 信封与 output anchor binding
> 的 digest 规则。以下为规范文本；实现需在 Owner 采纳后经契约评审落地。

### 2.1 CH-Q2-01：创建时分配、持久 opaque

1. 新 QuerySpec 写路径使用 **`QuerySpecV2 { queryVersion: 2, query: QuerySpec }`**
   信封；`queryVersion` 进入 queryHash；节点结构保留 17-kind AST 与
   `QueryNodeMeta{version:1,nodeId,anchor?}`（节点 schema 版本与信封版本分离；
   若实现选择把节点版本也 bump，需在实现级 ADR 中说明，不得静默改变）。
2. **每个节点（不仅 anchor 节点）必须有 `nodeId`**。
3. `nodeId` 格式：opaque 字符串，推荐 `qnd_` + UUID/128-bit 随机 hex；
   **不携带**路径、kind、数组下标、用户顺序或模型 ID。
4. **分配时机**：QuerySpec 创建/accept 时由客户端/共享 builder 分配；
   compiler/resolver **只校验**，不得静默改写持久 params 来“补 nodeId”。
5. preview/preflight 可使用 `preview:` 前缀的临时 nodeId，附
   `previewOnly:true`；不得持久化、不得作为下游引用；commit 重新分配并写入。
6. 旧 QuerySpec（无 nodeId 或无 `queryVersion:2`）只允许：
   - 一次性显式迁移：分配并冻结 nodeId、写迁移报告；或
   - `legacy-unresolved` / `unsupported(legacy-nodeid)`；
   - **禁止**每次读取时猜测/生成 nodeId。

### 2.2 CH-Q2-02：不可变性

`nodeId` 一经持久化：

1. reorder、编辑其他节点、序列化/反序列化、冷开、undo/redo 后**不变**；
2. 插入/删除节点不重排既有 nodeId；
3. 数组位置/canonicalPath 变化不影响 nodeId；
4. copy/fork/import 到新 feature/document 时**重新分配** nodeId（新 scope
   新 identity），并在同一操作内重写内部引用；**不得跨 scope 复用**；
5. `nodeId` 不是模型持久身份，不得进入 `PersistentRefV2`、不得作为输出身份。

### 2.3 CH-Q2-03：canonical path 派生

1. `canonicalPath = parentPath + "/" + kind + "[" + ordinal + "]"`；
   `ordinal` 是当前子节点位置；
2. 仅用于诊断/UI/日志；**不持久化**；
3. **不参与** `queryHash`/`queryResolutionDigest` 的 identity；可出现在
   diagnostics 文本中，但 digest 使用规范化结构而非路径字符串；
4. reorder 后 path 变化是预期行为，不触发 nodeId 变化；binding 仍按
   nodeId 对号。

### 2.4 CH-Q2-04：queryHash / digest / 错误码

```text
queryHashFor(specV2) = sha256(stableStringify(canonicalize(specV2)))

canonicalize:
  - 包含 queryVersion、每个节点 nodeId、kind、字段与 ordered 数组顺序
  - 对象键排序；undefined 省略；数字必须有限
  - 不做本地化/格式化；不把函数/kernel handle/屏幕坐标纳入
```

1. `ResolvedAnchorBinding.queryHash` 必须是**该锚点子树的 hash**（含 nodeId
   结构），不是全树扁平 hash。
2. `ResolvedAnchorBinding.nodeId` 必须精确匹配一个锚点节点；`refs` 是该节点
   的 refs，不是整棵树扁平集合；`diagnostics` 规范化后进入 digest。
3. **output anchor binding 扩展**（设计提案，随 Q-1/Q-2 一并批准）：
   ```ts
   interface ResolvedOutputAnchorBinding {
     queryHash: string;          // 该 output 锚点子树的 hash
     nodeId: QueryNodeId;        // 精确匹配一个 output 锚点节点
     outputRef: OutputRef;       // canonical companion，含 outputRevision
     diagnostics: QueryDiagnostic[];
   }
   ```
   `queryResolutionDigest` 覆盖：queryHash 全集 + `resolvedAnchorBindings`
   + `resolvedOutputAnchorBindings`，各自按 `(queryHash,nodeId)` 排序、
   refs 顺序保留、diagnostics 规范化。
4. `queryResolutionDigest = sha256(canonicalJson({
     queryHashes: sorted(queryHashes),
     resolvedAnchorBindings: sortedBy(queryHash,nodeId)(normalizedBindings),
     resolvedOutputAnchorBindings: sortedBy(queryHash,nodeId)(normalizedOutputBindings)
   }))`
   现有 shared `computeQueryResolutionDigest(queryHashes, bindings)` 未覆盖
   `resolvedOutputAnchorBindings`；实现需扩展该 helper 并更新 golden vectors
   （本次不改代码）。
5. fail-closed 错误码（沿用 + 本设计建议，最终以契约评审为准）：

| 错误码 | 触发 |
|---|---|
| `query/missing-node-id` | 新写节点无 nodeId |
| `query/duplicate-node-id` | 同一 QuerySpec 内重复 nodeId |
| `query/missing-anchor-binding` | 锚点节点无 binding |
| `query/duplicate-anchor-binding` | 同一 nodeId 多个 binding |
| `query/anchor-query-hash-mismatch` | binding.queryHash 与锚点子树不符 |
| `query/missing-output-anchor-binding` | output 锚点无 companion binding（建议） |
| `query/duplicate-output-anchor-binding` | output 锚点 binding 重复（建议） |
| `query/output-anchor-hash-mismatch` | output binding 的 hash/nodeId 不符（建议） |
| `query/stale-base` | 写回重查 token/lease/digest 不一致（建议） |
| `query/op-local-domain` | AG1 遇到 op-local 节点（建议；AG3 前 unsupported） |
| `query/legacy-unresolved` | 旧引用无法唯一迁移（建议；或复用 `NAME_LEGACY_UNRESOLVED`） |
| `query/forbidden-fallback` | 内部探针检测到 first/area/index/nearest/bbox/head 回退（建议） |

6. `nodeId` 变化 → 新 queryHash/digest；同一 QuerySpec 的 reorder 若改变
   ordered 数组顺序，父节点 hash 变化是正确语义（顺序是设计意图），但
   nodeId 不变，binding 仍可对号。

### 2.5 CH-Q2-05：写入/编译规则

```text
compileQuerySpec(specV2, ctx) -> QueryPlan | QueryCompileError
  1. strict validate queryVersion=2、nodeId presence/uniqueness、scope/revision
  2. canonicalPath = derive(node positions)          // 只诊断
  3. per-subtree queryHash
  4. domain/capability check（AG1 仅 documentAnchor；op-local => unsupported）
  5. output QueryPlan { planId, rootHash, nodes[], anchorNodes,
                        orderedGroups, outputAnchorNodes }
  // 不写回持久 spec；preview 零写
```

1. 新写若缺 nodeId：commit 前由创建路径补齐；compile 不补；无法补齐 → 拒绝。
2. 旧 QuerySpec 迁移必须在**同一事务**内分配/冻结 nodeId，并记录迁移报告；
   不得每次读取重新生成。
3. `compile` 不写回；preview/preflight 零写；compile 失败零写、不部分执行。

### 2.6 Q-2 批准块（OWNER APPROVED 2026-12-06；原 PENDING OWNER）

| 项 | 状态 |
|---|---|
| 采纳 CH-Q2-01..05 为 nodeId 唯一规则 | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认 `QuerySpecV2 { queryVersion:2, query }` 信封位置 | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认 `ResolvedOutputAnchorBinding` 扩展与 digest 覆盖 | **PENDING OWNER**（历史）；**2026-12-06 已批准** |
| 确认建议错误码（最终以契约评审为准） | **PENDING OWNER**（历史）；**2026-12-06 已批准（最终码仍以契约评审为准）** |

---

## 3. 文档锚点 resolver 实施级 schema（设计，不实现）

> 范围：AG1/AG2 只设计 **MS 文档锚点 resolver**；GS/op-local runtime 留 AG3。
> 本节描述实现契约与测试计划，**不宣称任何 resolver 已实现**。

### 3.1 请求/回执形状

```ts
interface DocumentAnchorResolverRequest {
  query: QuerySpecV2;                 // { queryVersion:2, query }
  context: QueryResolutionContext;    // domain: "documentAnchor"
  scope: RefScope;                    // 完整、pinned；禁止 head fallback
  config: ConfigContext;              // 显式 config context
  historyPosition: number;            // 消费方 history 位置
  readConsistency: "mvccPinned" | "recheckAndRetry";
  capability: DocumentAnchorCapability;
}

interface DocumentAnchorCapability {
  resolverVersion: string;
  anchors: {
    body: true;
    // 设计能力值；D-B0-04 未批准或未实现时必须返回 "unsupported"，
    // 不得把未实现伪装为 topologyBinding。
    face: "topologyBinding" | "unsupported";   // ID-only bindingKey + TopologyBinding；id-map 是派生
    edge: "topologyBinding" | "unsupported";
    vertex: "topologyBinding" | "unsupported";
    sketch: true;
    plane: true;
    region: true;
    mateConnector: true;
    output: "materializedOnly";       // 只读已物化 OutputRef
    queryVariable: "anchorOnly";      // 不展开静态集合
    literal: true;
  };
  // D-B0-04 待批；批准前拓扑 v2 写不启用，必须返回 "unsupported"。
  // 不提供 "idMapOnly"：NAMING §2.7 明确 id-map 不是身份；若 Owner 未来选择
  // idMapOnly，必须同批重写 NAMING §2.7，不得默认双载体。
  topologyCarrier: "topologyBinding" | "unsupported";
  propagation: "unsupported";        // AG1 仅契约；实现走 AG3
  opLocal: "unsupported";            // AG3/WP-04A
}

interface DocumentAnchorResolution {
  status: "resolved" | "stale" | "ambiguous" | "unsupported";
  reason?: string;
  bindings: ResolvedAnchorBinding[];             // refs: PersistentRefV2[]
  outputAnchorBindings: ResolvedOutputAnchorBinding[];
  resolvedRefs: PersistentRefV2[];               // 扁平缓存，不是事实源
  diagnostics: QueryDiagnostic[];
  queryHashRoot: string;
  resolutionDigest: string;
  resolverVersion: string;
  cardinality?: QueryCardinality;
}
```

- `resolvedRefs` 只作 compiled cache；不得替代 QuerySpec 或 binding。
- `outputAnchorBindings` 只承载 canonical `OutputRef`（F-04 companion）；
  不得把 `OutputRef` 塞进 `ResolvedAnchorBinding.refs`。
- 任何缺失 binding/hash 不匹配/digest 不一致 => 零写、fail-closed。

### 3.2 锚点映射表

| 锚点 | Query/Ref 形态 | Resolver 数据源 | 成功条件 | 失败/禁止 |
|---|---|---|---|---|
| body | `BodyIdRefV2` / `entity(body)` literal | MS 命名服务（pinned scope） | 恰好 1 个 active record；scope/version/config 一致 | 0=`stale:missing`；>1=`ambiguous`；tombstone=`stale:missing/deleted` |
| face | `FaceRefV2{bodyId,faceId}`；`faceId` = `TopologyBinding.bindingKey` | MS 命名服务 + `TopologyBinding`（NAMING §2.7）+ 同 output revision 的 `TopologyIdMapRecord` | `bindingKey` 唯一命中；`bodyStableId` 与 `bodyId` 一致；`outputRevision` 匹配 pin；id-map 含 `persistentId` 且 `topologyKind="face"` | 0 binding=`stale:missing`；>1=`ambiguous`/`NAME_DUPLICATE_ID`；revision/body/id-map 不符=`stale:revision`；无 binding 的 legacy 顶点/面=`unsupported(kind-unsupported)`；禁止裸 `{nodeId,entityId}`/persistentId 反查 |
| edge | `EdgeRefV2{bodyId,edgeId}`；`edgeId` = `TopologyBinding.bindingKey` | 同上 | 同上，`topologyKind="edge"` | 同上 |
| vertex | `VertexRefV2{bodyId,vertexId}`；`vertexId` = `TopologyBinding.bindingKey` | 同上 | 同上，`topologyKind="vertex"`；无稳定身份 → `unsupported(vertex-unsupported)` | 同上；不得用 nearest-point/坐标匹配 |
| 草图 | `SketchRefV2`、`SketchEntityRefV2`、`SketchVertexRefV2` | 命名服务；草图 revision | 唯一 record；pin 的 sketchRevision 匹配 | 0 stale；revision 不符 stale:revision；局部 int/localEntityId 拒绝 |
| 平面 | `PlaneRefV2`（datum/identity）或 output-kind plane companion | 命名服务；或 MS output revision store | 唯一 plane；outputRevision 精确 | 无 head fallback；不得按法向/位置猜平面 |
| `RegionRef` | `RegionRefV2{sketchId,regionId,signature?,sketchRevision?,paramsVersion?}` | 命名服务 ID-first；signature 只 matcher | regionId 命中且 signature 一致；revision 匹配 | 0 stale；signature 不符 stale:revision；碰撞 ambiguous；禁止 regionIndex/面积/loop 下标 |
| `MateConnectorRef` | `MateConnectorRefV2`（ID-only）+ 可选 companion `OutputRef` | 命名服务；MS output revision store；owner lineage | connector ID 唯一；outputRevision/body 一致 | ID 缺失 stale；revision 不符 stale:revision；不得用最近点/包围盒兜底 |
| `OutputRef` | companion `OutputRef{scope,featureId,portId,outputRevision,kind,bodySetId?,instancePath?}` | MS output revision store（已物化 valid output） | 恰好 1 个 valid output；revision/kind 精确 | 0 stale:missing；>1 ambiguous；未物化/未来/failed output unsupported；不得查 head |
| Query Variable | `{kind:"variable",name}` | Query Variable history 行（WP-06B/AG4） | 名称在消费方 historyPosition 可见且唯一；递归解析其 QuerySpec | 未知名/前向/重复/循环/自引用 fail-closed；不得展开成静态集合 |
| literal | `literal.refs: PersistentRefV2[]` | 命名服务逐 ref ID-first | 每个 ref 唯一；pinned scope/revision 一致；按身份去重 | 0 stale；>1 ambiguous；类型/filter 不符不得丢弃凑数 |
| anchor-only 复合 | `entity/ownerBody/upstreamFeature/union/intersect/subtract`（子树仅文档锚点） | 上述锚点结果 | 各子节点 resolved；同一 revision/domain；cardinality ok | 混合 revision/domain fail-closed；子节点失败传播 |
| op-local | `createdBy/modifiedBy/splitBy`、同计划 `pattern`/`trackThroughMerge`、依赖前序 op 的 `adjacent/tangent`、`propagate` | AG3 GeometryContext/id-map | AG1 **不解析** | AG1 返回 `unsupported(op-local-domain)`；不得部分解析或假装 GS 已存在 |

### 3.3 节点域分类与能力检查

1. **documentAnchor**：`literal`、anchor-only `entity`/`ownerBody`/
   `upstreamFeature`（已物化 output）、`variable`（anchor-only）、
   锚点上的 `union/intersect/subtract`。
2. **op-local（AG3）**：`createdBy/modifiedBy/splitBy`、
   `pattern`（同计划 op）、`trackThroughMerge`、依赖 op-local 产出的
   `adjacent/tangent`、`propagate`。
3. **混合树**：任一子节点 op-local => 整棵子树归 GS；MS 只注入锚点
   bindings；AG1 对混合树返回 `unsupported`，但 shared 契约与 binding
   校验可先准备（不运行）。
4. **能力检查**：resolver 必须显式返回 capability；未知/未实现能力
   => `unsupported`，不得降级为位置/面积/最近点。

### 3.4 OutputRef 与 MateConnector 锚点细则（F-04 约束）

- `OutputRef` 只允许来自**已物化、valid** output；必须带
  `outputRevision`、`outputKind`、`featureInstanceId`/`portId`、`scope`。
- `outputRefToFeatureRef` 只做**身份投影**：投影出的 `FeatureRefV2` 可进入
  `ResolvedAnchorBinding.refs`；revision/kind 只进入
  `ResolvedOutputAnchorBinding.outputRef`，不得丢失。
- `MateConnectorRefV2` 的 ID-only 身份与完整 output lineage 分开
  （这是对 CH-Q1-01 rich `MateConnectorRef` 的修订）：
  - `ResolvedAnchorBinding.refs` 放 ID-only `MateConnectorRefV2`；
  - `ResolvedOutputAnchorBinding.outputRef` 放 canonical `OutputRef`；
  - owner/attachTo QuerySpec 与 lineage 由 companion anchor 承载，不进 ref：
    ```ts
    interface MateConnectorAnchor {
      connector: MateConnectorRefV2;
      outputRef: OutputRef;             // canonical companion
      ownerQuery: QuerySpecV2;
      attachToQuery?: QuerySpecV2;
      lineage: MateConnectorLineage;
    }
    ```
  - `MateConnectorAnchor` 是 resolver 的锚点输入/回执类型，不是
    `PersistentRefV2` 成员；不得把 rich output 形态持久化进 ref 联合。
  - **B1 shared 形状（2026-12-07，B1-QUERY-FIX3）**：shared 契约把该锚点表达为
    `literal` 节点（`refs` 恰为 1 个 ID-only `MateConnectorRefV2`，
    `anchor:"output"`）+ `ResolvedOutputAnchorBindingV2.outputRef`
    （`kind:"mateConnector"`）；identity binding 必需且必须与 literal refs 相等。
    `ownerQuery`/`attachToQuery`/`lineage` 不进 shared QuerySpec，仍属 resolver；
    ref 的 `bodyId` 与 output revision/body 一致性仍是 resolver-owned。
- 同一 feature/port 输出不得同时以 `FeatureRefV2` 与 `OutputRef` 作为两条
  独立持久引用（F-04 PR-09）；双表示 fail-closed。

### 3.4.1 face/edge/vertex 锚点验证（与 D-B0-04 一并裁决）

> **状态**：设计提案，随 Q-1/Q-2 与 D-B0-04 一并 PENDING OWNER；未批准前
> face/edge/vertex 锚点不启用，legacy topology 只读。唯一身份模型以 NAMING §2.7
> 为准（`FaceId/EdgeId/VertexId` = `TopologyBinding.bindingKey`）。
> **（2026-12-06 更新：Q-1/Q-2 与 D-B0-04 均已获 Owner 批准；拓扑载体为按需
> `TopologyBinding`。B1 实现门仍未完成：私有 resolver/schema 评审、X-11、shared
> ID-only ref 接线、paired release。）**

**验证顺序（resolver/preflight 共用）**

1. **ID-first**：以 `bindingKey`（ref 的 `faceId/edgeId/vertexId`）查询 `TopologyBinding`；
   不得先按 `persistentId`/signature/面积/最近点找候选。
2. **存在性/状态**：0 binding → `stale:missing`；`bindingState="tombstoned"` →
   `stale:deleted`；>1 binding（损坏/重复）→ `ambiguous`（`NAME_DUPLICATE_ID`/
   `NAME_AMBIGUOUS_MULTIPLE`），不取 first。
3. **body 一致性**：`binding.bodyStableId` 必须等于 ref.`bodyId`，且该 body 在
   pinned scope 内 active；不一致 → `stale:revision`（`NAME_STALE_REVISION`）。
4. **kind 一致性**：`binding.topologyKind` 必须等于 ref kind；不一致 →
   `unsupported(kind-unsupported)`。
5. **revision 一致性**：`binding.outputRevision` 必须落在 QuerySpec 的 pinned
   output revision/config；不匹配 → `stale:revision`；不得 head fallback。
6. **persistentId/id-map 校验**：当前 output revision 的 `TopologyIdMapRecord`
   必须存在且包含该 `persistentId`，且 `topologyKind`/body 一致；缺失/重复/不匹配
   → `unsupported`/`NAME_RECORD_CORRUPT`；写回路径零写。
7. **signature**：只在 ID 命中后做 matcher；不一致 `stale:revision`，不得扩展候选。
8. **0/1/>1**：0 → `stale:missing`；1 → `resolved`；>1 → `ambiguous`；全部失败结果
   不携带 target；不返回 area/index/nearest 候选。

**失败码（建议；最终以契约评审为准）**

| 码 | 触发 |
|---|---|
| `query/topology-binding-missing` | 新写 face/edge/vertex 无 TopologyBinding |
| `query/topology-binding-ambiguous` | 同一 bindingKey 多个 binding |
| `query/topology-revision-mismatch` | outputRevision/body 与 pin 不一致 |
| `query/topology-idmap-missing` | 当前 revision 无 id-map |
| `query/topology-idmap-mismatch` | id-map 不含/重复 persistentId 或 kind 不符 |
| `NAME_STALE_MISSING`/`NAME_STALE_REVISION`/`NAME_AMBIGUOUS_MULTIPLE` | resolver 四态通用 |
| `query/forbidden-fallback` | 内部探针检测到 area/index/nearest/persistentId 反查 |

- **责任**：MS NamingService 分配 `bindingKey` 并写 `TopologyBinding`；GS 只返回
  `persistentId` id-map 候选；MS/resolver 完成 body/kind/outputRevision/persistentId
  校验；UI 只提交 ID-only ref + localKey，不构造 bindingKey。
- **D-B0-04 未决时（历史）**：不启用拓扑 v2 写/锚点；不得先实现 per-face
  NamedRecord 或裸 topology tuple 的第二套路径。审批时须同时确认 NAMING §2.7、
  Q-1 的 `FaceRefV2/EdgeRefV2/VertexRefV2` 字段与 BIS-DESIGN §2.4.1/§2.8 一致。
  **2026-12-06 Owner 已批准按需 `TopologyBinding` 模型（不 per-face）；实际启用
  仍是 B1 实施门。**

### 3.5 preflight（只读、零写）

`preflightDocumentAnchorQuery(request)` 必须按顺序执行，任一步失败即返回
结构化 blockers，**不写任何存储**：

1. **严格解析**：`queryVersion=2`、kind/字段/unknown key、高版本、
   `refVersion=2`、完整 `RefScope`、pinned revision/config。
2. **nodeId**：每个节点存在、唯一、非 `preview:`（commit 路径）；anchor
   节点标记 `anchor:"MS"`。
3. **域分类/能力**：AG1 只允许 documentAnchor；op-local => unsupported；
   capability 缺失 => unsupported。
4. **锚点解析**：逐节点调用命名服务 `resolve`（ID-first）、output revision
   store、face/edge/vertex 的 `TopologyBinding`/id-map 校验（§3.4.1）、
   Query Variable 可见性；收集 bindings。
5. **cardinality/filters**：0/1/>1、min/max、filter 维度 AND；
   不匹配不得进入选择集。
6. **hash/binding/digest**：per-subtree queryHash；binding 精确一次；
   output binding 精确一次；计算 digest。
7. **返回 preflight report**：`status: pass|fail`、blockers、bindings、
   digest、resolverVersion；失败零写。

> preflight 与 commit 使用同一解析/编译计划；preview 不得走另一套语义。

### 3.6 写回重查（stale-base 防护）

写回事务内（BriefcaseTxns/写租约/ACL 边界内）必须：

1. 重新读取**当前** `sourceToken{changesetId,journalSeq,sessionId,branchId}`、
   `scope.versionId`、`configContextId`、`historyPosition`、写租约/fencing。
2. 重新运行锚点 preflight，重算 binding 与 `queryResolutionDigest`。
3. 与请求/回执中的 `queryHashRoot`、每 binding 的 `(queryHash,nodeId)`、
   `resolutionDigest`、`resolverVersion` 逐项比较。
4. 任一不一致 => `query/stale-base`（建议码）或既有 stale 错误；
   **零写**、不重试缓存、不用 last-healthy 兜底。
5. 只写入 QuerySpec 设计意图与允许的 resolution 元数据；compiled refs/cache
   走独立缓存/artifact store，**不得写回 params 作为事实**。
6. preview 零写；慢结果不得覆盖新会话状态。

### 3.7 解析语义（0/1/>1/unsupported）

| 情形 | 结果 | 写入/下游 |
|---|---|---|
| 0 个目标（literal/命名 ref 缺失/tombstone） | `stale:missing`（0 命名的静态 ref） | 零写；阻断；last-healthy 仅显示 |
| 动态集合为空且 min=0 | `resolved` + 合法空集 | 可提交空集 |
| 动态集合为空且 min>0 | `tooFew` | 零写；阻断 |
| 恰好 1 个且 ID-first 唯一、scope/config/revision 一致 | `resolved` | 进入 validate→plan |
| revision 不符 | `stale:revision` | 零写；阻断 |
| >1 候选（单 ref/exactly-one/映射多候选/signature 碰撞/重复 ID） | `ambiguous`，返回全部候选 | 零写；阻断；**绝不取 first/截断** |
| 统一集合但超 max | `tooMany` | 零写；阻断 |
| 未知 kind/高版本/未实现传播/无稳定能力/op-local（AG1） | `unsupported` | 零写；阻断；不降级 |
| 前端自行传播/候选枚举伪装设计意图 | `query/frontend-propagation`（建议码） | 零写；阻断 |

**绝对禁止**：area/index/regionIndex/centroid/nearest/bounding-box/head
fallback；按名称猜测；静默丢弃不匹配类型后凑数；把旧 compiled refs 当
stale fallback。

### 3.8 选择归一（SelectionInput）边界

- 前端 `CanvasSelection`/屏幕坐标/框选方向/行号/cacheId 只属于 capture 事件。
- accept 时归一为 `SelectionInput{scope,spec,query}`；`query` 必须是
  `QuerySpecV2`；`compiled` 可丢弃。
- toggle 未选项追加、已选项移除；ordered 保留追加顺序、移除不重排；
  range 仅 Feature list 且持久化 FeatureId 而非行号；box-inside/box-crossing
  只由 capture 方向决定。
- 前端候选枚举（如 `sketch-use-candidates.ts`）只作显示/输入辅助；
  提交必须走 seed + QuerySpec，后端解析；候选不得成为持久选择。
- 唯一选择权威仍是 `store.canvas.selection`；`selectionSet` 只做单向投影；
  不新增第二套选择状态机。

---

## 4. legacy dual-read 与迁移（设计）

### 4.1 legacy 输入清单

| legacy 形态 | 新契约 | 迁移规则 |
|---|---|---|
| 裸 `FaceRef[]`/`EdgeRef[]`/`BodyRef[]`（旧 feature params 的 `faces`/`faceRef`/`endFaceRef`/`edgeRefs` 等） | `literal` + `PersistentRefV2[]` | 经命名服务映射为 bodyId/topology/Region 等 ID-only ref；唯一才迁移；否则 `legacy-unresolved` + 重选 |
| `BodyRef{bodyKey}` | `BodyIdRefV2{scope,bodyId}` | `LegacyNameMapping(legacyKind="bodyEckey")` 唯一解析 + 迁移前 hash/revision 证明；`bodyKey` 不进入 v2 JSON |
| `LubanTopologyId{nodeId,entityId}`、`FilletEdgeRef{edge,bodyKey?}` | `FaceRefV2/EdgeRefV2/VertexRefV2` | 经 topologyNodeEntity 映射 + 同一 output revision 的 id-map 唯一解析；裸 nodeId/entityId 只留 legacy |
| `FeatureTreeEntry.stableId` | `FeatureRefV2{featureInstanceId}` | 唯一映射到 `FeatureInstanceId` 记录才可作迁移来源；tree `id` 永不使用 |
| `SketchExternalReferenceDto.entityIds/localEntityId/LubanTopologyId` | `source: QuerySpecV2 \| PersistentRefV2` + `sourceRevision`/`sourceConfig`/`resolutionState`/`entityToSource` | 唯一映射才更新；数字/局部 id 不进入 v2；歧义 fail-closed |
| `regions:number[]`/`regionIndex`/面积降序 | `RegionRefV2{regionId,signature}` | 先完成 Region 身份；签名只 matcher；无 regionIndex/面积排序 |
| 旧 `tangentPropagation` 等布尔值 | 显式 `tangent`/`propagate` | 仅语义逐项等价时迁移；不得反推 protrusion/pocket/hole/fillet/bounded 或框选意图 |
| `CanvasSelection`（会话） | `SelectionInput{scope,spec,query}` | 会话选择不持久；accept 时归一；cacheId 不进入 QuerySpec |
| 旧 QuerySpec（无 `queryVersion:2`/nodeId） | `QuerySpecV2` | 一次性迁移分配/冻结 nodeId + 报告；或 `legacy-unresolved`；不读时生成 |

### 4.2 dual-read 规则

1. v2 parser 对 legacy 字段（`bodyKey`、ECInstanceId、tree id/stableId 作为
   最终身份、裸 `{nodeId,entityId}`、`localEntityId`、cacheId、
   regionIndex、面积/质心/数组下标）**拒收**，返回结构化错误。
2. legacy reader 只在旧 DTO/迁移入口工作；读到旧形态时：
   - 有可验证 provenance（OpLog/history snapshot/naming ledger）+ 迁移前
     hash/revision 证明无破坏性编辑 → 可映射；
   - 否则 `legacy-unresolved`，要求重选；
   - **不得**按“当前唯一 ID”/area/index/nearest/centroid/bbox 兜底。
3. 旧数组顺序只在其被记录且语义等价时保留为 ordered；未记录顺序不得伪造
   Loft/Boundary/pattern 顺序。
4. 旧 reader 只读；不得与新写并行双写同一语义字段。
5. 迁移统一使用 NAMING `LegacyNameMapping.resolution` 枚举；
   `legacy-unresolved`/`stale`/`ambiguous` 是运行时/读取状态，不是迁移 resolution
   枚举值；UI 文案映射见 NAMING §2.3.1。

### 4.3 一次性迁移

1. **M1（dry-run）**：读取旧 fixture，生成 per-reference 迁移报告；`resolution`
   统一使用 NAMING `LegacyNameMapping.resolution` =
   `unique/ambiguous/missing/unsupported`（UI 可显示 migrated/legacy-unresolved
   文案）；只有 `unique` 允许迁移；零写；报告可回放。
2. **M2（事务迁移）**：同一事务内分配/冻结 nodeId、映射 refs、写
   `queryVersion:2` 记录与迁移报告；失败整体回滚，零部分迁移。
3. **M3（dual-read 灰度）**：旧 reader 只读，新写只写 v2；按 feature family
   灰度；关闭新写开关可回退到旧读。
4. 迁移报告记录：legacyKind、旧 key（不写敏感原文）、证据 hash、新 ID、
   结果；不写私有路径/密钥。

### 4.4 回滚

- 关闭 v2 写；旧 reader 继续只读；v2 记录只读；compiled cache 可整体丢弃。
- **不做 schema downgrade**；不批量改写旧文档；不把 Query Variable/传播
  展开后宣称等价回滚。
- 迁移失败零写；已迁移记录保留；迁移报告可回放；旧 fixture 仍可读。
- 未知高版本 fail-closed；旧 writer 不得 strip v2 字段（X-11）。

### 4.5 迁移/ schema 门

- 实现前必须有实现级 schema/迁移 ADR（N-4/Q-7）；若新增
  `resolveQuerySpec` RPC，按 P0-04 先立 ADR。
- 文档级写者门/capability handshake 按 §4.6（CH-CC1-01..04）；首次 v2 query 写
  必须与 `DocumentVersionEnvelope` 升级同事务，旧 writer 不得 strip。
- 私有仓评审 + StandaloneDb/真栈证据；公开仓只保留类别级证据。
- TopologyRef 身份迁移先于 QuerySpec 新写；Query Variable history 行依赖
  WP-06B/AG4；FeatureOp envelope（opId/baseRevision）依赖 AG4。

### 4.6 文档级写者门与 mixed-version（CH-CC1-01..04；B0-FIX P1-3；Q-2d 规则 2026-12-06 已批准，实现与 X-11 仍为 B1 门）

> QuerySpec 持久化不是“只写一个字段”的局部行为：它把文档带入 v2 契约代际。
> 本节把 CH-CC1-01..04 的文档级写者门应用到 QUERY；与 PARAMS P-4/SKETCH B0-SK-2
> 共用同一 `DocumentVersionEnvelope`，不另造第三套版本。

**字段与语义**

| 字段 | 层级 | 语义 |
|---|---|---|
| `DocumentVersionEnvelope.contractVersion` | 文档级 L1 | 文档当前契约代际；写 v2 QuerySpec 时至少为 2 |
| `minWriterContractVersion` | 文档级 L1 | 只增不减；首次 v2 query 写在同一事务提升；旧 writer 低于此值必须拒绝写 |
| `minReaderContractVersion` | 文档级 L1 | 低于此值的 reader 只读/拒绝；不得降级解释 |
| `queryVersion` | QuerySpec 行级/对象级 | 新写固定 2；进 queryHash；未知高版本 fail-closed |
| `nodeId`/`refVersion` | 节点/引用级 | v2 新写必须有 nodeId；`PersistentRefV2` 必须有 `refVersion:2` + 完整 scope |

**capability handshake**

- `writerCaps = { maxContractVersion, maxQueryVersion, supportedAnchorKinds, topologyCarrier }`；
  `readerCaps` 同形（`topologyCarrier` 见 §3.2/D-B0-04）。
- `topologyCarrier` 只有 `topologyBinding`（推荐，待 D-B0-04）或 `unsupported`；
  D-B0-04 裁决前必须返回 `unsupported`。不得以 `idMapOnly` 作为第二载体；id-map
  只是派生候选，不能替代 NAMING §2.7 的 `TopologyBinding` 身份。
- 写前计算 `required = max(document.minWriterContractVersion ?? 1, target.queryVersion ?? 1)`；
  `required > writerCaps.maxContractVersion` 或 `target.queryVersion > writerCaps.maxQueryVersion`
  → 零写，`CONTRACT_WRITER_TOO_OLD`/`query/unsupported-version`。
- 读前计算 `requiredRead = document.minReaderContractVersion ?? document.contractVersion`；
  `requiredRead > readerCaps.maxContractVersion` → 只读/拒绝，`unsupported-version`。
- 握手不是类型系统可替代的：旧 writer 即使能通过 TS 编译，也必须在服务端被门拒绝；
  `shared strict:false`/zod strip 不作为兼容依据（X-11）。

**版本/写者组合矩阵（CH-CC1-04；授权负例单列）**

| 写者 \ 文档 | v1 文档 | v2 文档 |
|---|---|---|
| 旧 backend（无门） | 读/写 v1（现状） | **不支持**；不得部署/回滚；发布验证失败 |
| 旧 backend（backport 门） | 读/写 v1；不自动升级 | 只读/拒绝；`writer-too-old` |
| 新 backend + 旧 client | 读/写 v1；旧 client 不能创建 v2 | 旧 client 写拒绝；读只读/拒绝；不得 strip |
| 新 backend + 新 client | 读；首次 v2 写显式升级并设 `minWriterContractVersion` | 读/写 v2；unknown key passthrough（QuerySpec 语义子树 strict） |
| 新 client + 旧 backend | 读/写 v1；握手禁止 v2 写 | 握手失败；不打开写会话，只读/拒绝 |

- **授权负例（独立于版本矩阵）**：新 client + 新 backend，但无写租约/ACL 不足 →
  拒绝写、零写；不得因版本/写者组合通过而绕过授权/租约，也不得把该情形统计为
  版本组合。

**旧 writer strip 负例（必须进 fixture）**

- 旧 writer 收到含 `queryVersion:2`/`nodeId`/`refVersion:2`/unknown key 的载荷时，必须
  拒绝写并保留原字节；**不得**通过 zod strip 成功保存后丢字段。
- fixture 同时断言：文档 `minWriterContractVersion` 未被降低；`queryHash` 不被旧 writer
  重算成旧形状；二次读取仍看到完整 v2 字段（或结构化拒绝）。
- 服务端下限必须排除无写者门的旧 build；部署回滚检查必须验证该门。

---

## 5. GS/op-local 边界（AG3，不在 AG1/AG2）

1. **AG1/AG2 只做**：QuerySpec/SelectionSpec 契约、文档锚点 resolver 设计、
   preflight、写回重查、legacy dual-read、fixture/测试计划。
2. **AG3/WP-04A 才做**：QueryEngine runtime、`createdBy/modifiedBy/splitBy`、
   同计划 `pattern`/`trackThroughMerge`/`adjacent`/`tangent`、`propagate`、
   id-map/provenance、GS typed IPC。
3. AG1 遇到 op-local 节点必须返回 `unsupported(op-local-domain)`；
   **不得**把“同一计划 op2 查询 op1”写成已实现或已通过。
4. 混合树契约可先准备：nodeId + `resolvedAnchorBindings[]` +
   `queryResolutionDigest`；GS 按 nodeId 对号，不回调 MS。
5. `GeometryOpId` 在同一 versioned OpPlan 内唯一、显式、可重放；引用不存在/
   未来/自身/failed op 均失败（AG3 验收）。

---

## 6. 测试与证据计划

> 所有状态为 **Not run / 计划**，除非明确标注为现有 harness 自检。
> harness PASS 不是产品/真栈/Gate 证据（`scripts/map-harness/README.md`）。

### 6.1 shared 契约测试（计划）

| ID | 场景 | 期望 |
|---|---|---|
| Q1-01 | `PersistentRefV2` 14-kind round-trip | refVersion/scope/ID 完整；无 legacy 字段 |
| Q1-02 | v2 parser 注入 `bodyKey`/ECInstanceId/tree-id/裸 topology/regionIndex | 结构化拒收；不静默 strip |
| Q1-03 | `OutputRef` 注入 `PersistentRefV2`/`literal.refs` | 拒绝；提示 `ReferenceTarget` |
| Q1-04 | 同输出 `FeatureRef` + `OutputRef` 双表示 | 拒绝（F-04 PR-09） |
| Q1-05 | `PartRef`/`BodyRef` 混用 | 拒绝；身份域分离 |
| Q2-01 | 新写缺 nodeId / 重复 nodeId | `query/missing-node-id` / `duplicate-node-id` |
| Q2-02 | reorder：nodeId 不变、path 变、ordered hash 变、binding 仍匹配 | 通过 |
| Q2-03 | 序列化/反序列化/编辑兄弟节点 | nodeId 稳定 |
| Q2-04 | copy/fork/import | nodeId 重分配；无跨 scope 冲突 |
| Q2-05 | digest golden vectors：键序/诊断顺序规范化 | 稳定；缺 binding/hash 不符零写 |
| Q2-06 | output anchor binding 缺失/重复/hash 不符 | fail-closed |
| Q2-07 | `queryVersion` 高版本/未知 key | fail-closed |
| Q2-08 | 文档级写者门：`contractVersion/minWriter/minReader` + capability handshake；CH-CC1-04 版本/写者组合 | 旧 writer/旧 client 拒绝写；零写；不 strip；`minWriterContractVersion` 只增不减 |
| Q2-08b | 授权负例（不属于版本组合）：新 client + 新 backend，但无写租约/ACL 不足 | 拒绝写；零写；不得因版本支持绕过授权/租约 |
| Q2-09 | 旧 writer strip 负例：`queryVersion:2`/`nodeId`/`refVersion:2`/unknown key | 拒绝写并保留字节；二次读取完整或结构化拒绝 |
| Q2-10 | face/edge/vertex 锚点：binding 缺失/重复/body 不符/revision 不符/id-map 缺失 | 0 stale、1 resolved、>1 ambiguous；零写；不按 persistentId 反查 |

### 6.2 harness（现有参考模型）

- `node scripts/map-harness/run-query.mjs`：32/32 PASS（15 正/17 负），
  INV-1..6 PASS；合成参考模型。
- `node scripts/map-harness/run-identity.mjs`：20 案（identity harness）。
- `node scripts/map-harness/validate.mjs`：23 suites/311 cases 结构自检。
- 以上只证明参考模型与 fixture 自洽，**不证明产品 resolver/QueryEngine 已实现**。

### 6.3 StandaloneDb / 私有 MS（计划，类别级）

- pinned scope/token/config 解析；命名服务四态；Region signature matcher；
  MateConnector/OutputRef revision；Query Variable 可见性。
- preflight 零写；stale token/lease/digest 写回零写；慢结果不覆盖。
- 旧 fixture：literal 面/边、BodyRef{bodyKey}、FilletEdgeRef、
  SketchExternalReferenceDto、regions 数组、旧 feature stableId。
- 冷开/undo/redo/copy/fork 后 0 silent retarget。

### 6.4 真栈 e2e（计划，未运行）

- 选择 toggle/range/box/ordered/Reorder 归一为 SelectionInput。
- 文档锚点 resolver 经 MS（若新增 RPC/FeatureOp 路径，先有 ADR）。
- Query Variable 下游联动（依赖 WP-06B/AG4；未落地前不记 PASS）。
- 失败路径：stale/ambiguous/unsupported、缺 binding、legacy 字段、
  op-local（AG1 unsupported）、前端传播拒绝。
- jsdom-only 不宣称完成。

### 6.5 证据阶梯

1. shared 契约测试 + freeze/bundle；
2. 私有仓 StandaloneDb + 契约（类别级回填）；
3. 真栈 e2e（真实 MS/Hub/Postgres/Azurite）；
4. 迁移 dry-run/回滚演练；
5. Owner/ARB 评审记录。
未执行 case 不写 PASS/full；`needs-review`/`live-required` 裁决前不冻结字段。

---

## 7. 本次只读检查（2026-12-06）

| 检查 | 命令 | 结果 |
|---|---|---|
| modeling freeze | `node scripts/check-modeling-freeze.mjs` | OK（modeling-contract/1；index + 31 modules） |
| cross-repo contract freeze | `node scripts/check-contract-freeze.mjs` | OK（Feature RPC 1.87.0；LubanRpc 1.1.0） |
| contract bundle CI | `node scripts/check-contract-bundle.mjs --mode ci` | OK（dirty tree WARN；bundle 与源一致；非 release） |
| query harness | `node scripts/map-harness/run-query.mjs` | 32/32 PASS（合成参考模型，非产品证据） |
| docs 哈希 | 写前快照 vs 写后复算（395 个基线文件逐项比较） | **393/395 逐字节不变；2 个并发外部变更，见 §7.1** |

> **2026-12-07 DOCS-CLEAN**：上表为 2026-12-06 历史记录；clean commit
> `728ae63aab` 上 bundle 为 `a59829b6…`（source clean、`dirtyEntryCount=0`），
> `--mode ci`/`--mode release` 均 PASS（2026-12-07 DOCS-FINAL2 复核：已 push
> （HEAD=origin=06cb818307）、未 release）。

### 7.1 docs 哈希核对结果（2026-12-06）

- 本文是 `docs/architecture/` 下**新增文件**；本任务只写本文，
  **未修改任何已有文档、未更新 `docs/README.md` 索引、未 commit**。
- 写前快照 `docs/` 共 395 个文件；写后排除本文复算，395 个基线文件中有
  **393 个 sha256 逐字节不变**。
- 另有 **2 个基线文件在本任务期间被并发工作修改**（非本任务编辑）：
  `docs/README.md`（索引更新）与
  `docs/architecture/AIRR-AG1-SKETCH-2026-12-06.md`；同时出现 3 个其他域的
  B0 新文档（NAMING/PARAMS/SKETCH schema 文档）。这些属于并行任务，
  本任务未触碰；若需严格的单任务哈希证据，应在隔离 worktree 重跑。
- Owner 批准的后续提交应把本文加入 `docs/README.md` 索引，并同 PR 记录
  Q-1/Q-2 签字状态。
- 本文不改变 `contract-freeze.json`、`modeling-contract-freeze.json`、
  `contract-bundle.json` 或任何契约 bundle（§7 三项检查均 PASS）。

---

## 8. Owner 待批项汇总（OWNER APPROVED 2026-12-06：Q-1/Q-2；原 PENDING OWNER）

| ID | 待批项 | 未批时行为 |
|---|---|---|
| Q-1 | ADR-MAP-06 §2.1 勘误（§1.2 文本；14-kind `PersistentRefV2`；`OutputRef` 出联合） | ADR 原文继续有效；不得新写 v2 ref |
| Q-1a | CH-Q1-01/03 的修订范围（§1.4） | 不冻结联合/字段形态 |
| Q-2 | 采纳 CH-Q2-01..05（§2.1–2.5） | 新写不得依赖 nodeId 规则 |
| Q-2a | `QuerySpecV2 { queryVersion:2, query }` 信封位置 | 不冻结 queryVersion 形态 |
| Q-2b | `ResolvedOutputAnchorBinding` + digest 覆盖 | 不冻结 output anchor binding |
| Q-2c | 建议错误码（`query/stale-base` 等） | 以契约评审最终码为准 |
| Q-2d | 文档级写者门/capability handshake/CH-CC1-04 版本组合（§4.6；授权负例单列） | 不启用 v2 query 写；旧 writer 拒绝/只读；无租约/ACL 零写 |
| Q-1b | face/edge/vertex 锚点与拓扑载体（§3.2/§3.4.1，与 D-B0-04 一并裁决；NAMING §2.7） | 拓扑锚点不启用；legacy topology 只读；不得实现第二套载体 |
| Q-7 | 若新增 `resolveQuerySpec` RPC，先立实现级 ADR | 不得新增 RPC |
| N-4 | 实现级 BIS/schema/迁移 ADR | 不得写 schema/迁移 |
| N-5 | AG1 只同文档/当前 workspace；跨文档归 AG2/WP-12A | 不得跨文档解析 |
| Q-6 | 前端候选枚举收敛为 seed+QuerySpec | 候选不得持久化 |
| Q-3..Q-8 | 其余 Medium/Low | 按 fail-closed/Not run 处理 |

**Owner 2026-12-06 批准矩阵**

| ID | 状态 | 说明 |
|---|---|---|
| Q-1 | **批准** | ADR-MAP-06 §2.1 勘误文本；唯一 `PersistentRefV2`；`OutputRef` 出联合 |
| Q-1a | **批准** | CH-Q1-01/03 修订范围（§1.4） |
| Q-1b | **批准** | face/edge/vertex 锚点与拓扑载体：按需 `TopologyBinding`（随 D-B0-04） |
| Q-2 | **批准** | 采纳 CH-Q2-01..05 |
| Q-2a | **批准** | `QuerySpecV2 { queryVersion:2, query }` 信封 |
| Q-2b | **批准** | `ResolvedOutputAnchorBinding` + digest 覆盖 |
| Q-2c | **批准（最终码以契约评审为准）** | 建议错误码 |
| Q-2d | **批准（规则层）** | 文档级写者门/capability handshake/CH-CC1-04 版本组合；实现与 X-11 关闭仍为 B1 门 |
| Q-7 | 未批准（B1 门） | 若新增 `resolveQuerySpec` RPC，先立 ADR |
| N-4 | 未批准（B1 门） | 实现级 BIS/schema/迁移 ADR |
| N-5 | 规则已记录；实现为 B1 门 | AG1 只同文档/当前 workspace；跨文档归 AG2/WP-12A |
| Q-6 | 未批准（B1 门） | 前端候选枚举收敛为 seed+QuerySpec |
| Q-3..Q-8 | 未批准（B1 门） | 其余 Medium/Low；fail-closed/Not run |

> **再次声明（历史）**：AIRR-AG1-QUERY 已于 2026-12-06 获 Owner 批准；该批准
> **不包含**上述 Q-1/Q-2 勘误/规则批准，也不包含 GS/QueryEngine runtime。
> 在 Q-1/Q-2 书面批准、实现级 ADR（如需要）、私有仓评审与配对发布门完成前，
> 不得开始产品写路径。
> **2026-12-06 更新**：Q-1/Q-2 已按上方批准矩阵获 Owner 批准；GS/QueryEngine
> runtime 仍属 AG3；Q-7/N-4/Q-6 等仍为 B1 实施门，产品写路径仍未启动。

---

## 9. 不宣称

- 不宣称 QueryEngine、GeometryService、文档锚点 resolver、Selection UI、
  Query Variable、传播、ordered Reorder、legacy 迁移已实现。
- 不宣称 `PersistentRefV2`/`QuerySpecV2`/nodeId 规则已冻结或已写入产品代码。
  **（2026-12-06 更新：Q-1/Q-2 设计已获 Owner 批准；仍未格式冻结、未写入产品代码、
  未接 RPC/backend。）**
- 不宣称 32/32 harness、shared 契约测试、freeze/bundle 通过是产品/真栈/
  Gate/Onshape parity 证据。
- 不宣称 G0/G1/Stage 1/G2/G3 有任何状态变化；现行 Gate 保持
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
- 不宣称 ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs 许可有任何变化；
  许可项保持 blocked。
- 不宣称独立 ARB/Security/Legal 意见或格式冻结。

### 9.1 本域不新增 native/GPL/许可面

- 本文只做 Query/Selection 契约、文档锚点 resolver、迁移与测试计划的 docs 设计；
  不新增 native 接口、不编译/分发 native 库、不改 kernel/solver 二进制。
- 不新增 GPL/libslvs 交付面；不接线 ACIS/TrueForm/STEP/healing/OCCT 等受限能力；
  拓扑 `persistentId` 只作 opaque string；许可项保持 blocked（P0-09）。
- 本文不构成许可结论或 SBOM 变更。

### 9.2 B1-QUERY-SHARED 共享契约第一切片（2026-12-06 已实现；非 runtime/非冻结）

> 状态：**shared-only additive contract slice implemented**。实现 Q-1/Q-2 的
> 共享契约与校验，不实现 QueryEngine/GS、不接 RPC/backend/BIS、不迁移数据、
> 不发布、不改变 Gate；不是格式冻结或独立 ARB/Legal 证据。

| 项 | 实现 |
|---|---|
| 新模块 | `luban-cad/packages/shared/src/modeling/query-v2.ts` + `query-v2.test.ts`；经 `modeling/index.ts` 导出 |
| Q-1 唯一引用 | `QuerySpecV2.literal.refs` / `ResolvedAnchorBindingV2.refs` 只接受 `identity-v2.PersistentRefV2`（14-kind、`refVersion:2`、完整 `PersistedRefScope`）；`OutputRef` 不进 `PersistentRef` 联合，仅在显式 `outputRefs`（`CompiledQueryV2`/`QueryResolutionV2`）与 `ResolvedOutputAnchorBindingV2.outputRef` companion 承载；不新增第二联合 |
| legacy | v1 `QuerySpec`/`FaceRef`/`EdgeRef`/`BodyRef`/`bodyKey`/`ECInstanceId`/`FeatureTreeEntry.id`/裸 `{nodeId,entityId}` 由 `query.ts` 作为显式只读/迁移输入；`parseQuerySpecV2` 全部拒收，不静默升级、不 strip |
| Q-2 信封 | `QuerySpecV2 { queryVersion:2, query }`；节点保留 `version:1` + `qnd_`+128-bit lowercase hex `nodeId` |
| nodeId | 创建/accept 由 allocator 分配（`createQueryNodeIdAllocatorV2`/`reassignQuerySpecNodeIds`）；parser/compiler 只校验，缺失/重复/非法/preview-only 稳定失败，不补写；copy/fork 重分配，跨 document/workspace 复用 ref 由 `assertQuerySpecScopeV2` fail-closed |
| hash | `queryHashForV2` 覆盖 queryVersion + 全部 nodeId + kind/字段 + ordered 数组顺序；per-anchor `querySubtreeHashV2` 为子树 hash；`canonicalPath` 仅 `describeQuerySpecV2` 诊断派生，不持久化、不进 hash |
| digest | `computeQueryResolutionDigestV2` 覆盖 queryHash 全集 + `ResolvedAnchorBindingV2[]` + `ResolvedOutputAnchorBindingV2[]`，按 `(queryHash,nodeId)` 排序、refs 保序、diagnostics 规范化；缺失/重复/hash 不符由 `validateResolvedAnchorBindingsV2` fail-closed |
| 锚点 | body/sketch/plane/RegionRefV2/MateConnectorRef/QueryVariable/OutputRef/literal；face/edge/vertex 只接受 `TopologyBinding`（`matchTopologyAnchorRefV2`），ID-first、0 stale / 1 resolved / >1 ambiguous 全候选；无 area/index/nearest/bbox/head/first 回退。**B1-QUERY-FIX2**：`anchor:"output"` 只允许 output-capable 节点，literal refs 相等检查与 anchor kind 无关。**B1-QUERY-FIX3**：`anchor:"output"` 允许 `upstreamFeature` 与 `literal`；literal 的 `refs` 必须恰为 1 个 ID-only `MateConnectorRefV2`（Q-1 §3.4），且必须有恰 1 个 identity binding（ID-only ref，与 literal refs 相等）加 companion `OutputRef{kind:"mateConnector"}`；ref 带 `ownerFeatureInstanceId` 时必须等于 companion `featureId`；结构节点与非 MateConnector literal parse 即 `query/invalid-anchor` |
| Selection/解析 | `SelectionSpecV2`/`SelectionInputV2`/`CompiledQueryV2`/`QueryResolutionV2`/`QueryVariableRowV2` 严格 JSON + 版本化；compiled cache 与 query/scope 不一致 fail-closed。**B1-QUERY-FIX2**：`CompiledQueryV2.config` 按 ADR-MAP-06 §2.3/AIRR A9 补齐并必须等于 selection scope `configContext`；owner scope 身份键忽略 `documentRef.iModelId`/`workspaceRef.ledgerId` locator；op id 拒绝 `ecinstance:`/`f0:`/`row-`/`tree-` 前缀句柄；委托 `sourceToken`/diagnostic/`OutputRef` own-data 深拷贝，解析结果全层 null-proto，污染值不进 digest。**B1-QUERY-FIX3**：diagnostic `details` 嵌套 accessor 在 `stableStringify` 前被 descriptor-aware 深拷贝拒绝，getter 不被调用 |
| 信任面（显式；B1-QUERY-FIX3 记录） | shared 不做 resolver 推导：① 复合/结构锚点（`ownerBody`/`union`/`intersect`/`subtract` 等）的 `refs` 属于 resolver-owned 结果，shared 只校验 scope/kind/重复、literal 相等与两种可推导 output identity projection，不能证明其由子节点推导；② `CompiledQueryV2.refs`/`outputRefs` 只做 shape/scope/queryHash/digest 格式一致性，不重新解析候选，候选真实性 resolver-owned；③ preview 在 B1 不存在（无 preview/compile API，`preview:` nodeId 被拒），无 preview 产物可信任；④ MateConnector ref 的 `bodyId` 与 OutputRef revision/body 一致性无共享可推导槽位，继续 resolver-owned。以上均不改变行为 |
| 写者门 | `planQuerySpecWriteV2`/`checkCanReadQuerySpecV2` 复用 `version-gate` 的 `contractVersion`/`minWriterContractVersion`/`minReaderContractVersion`、passthrough 与 unknown 高版本规则；旧 writer/reader 拒绝，minWriter 只增不减 |
| 域边界 | `classifyQueryDomainV2`/`queryDomainSupportV2`：documentAnchor supported；op-local/mixed 返回 `unsupported(op-local-domain)`；无 QueryEngine 实现 |
| 验证 | **B1-QUERY-FIX3 历史时点**：shared **45 files / 1514 tests PASS**（modeling 33 files / 1169；query-v2 **54**、query **35**、reference-target **29**、history-contract 50）；`tsc` build PASS；`eslint` 0 errors / 0 warnings；modeling freeze **33 modules** `sha256:df621e41ec4e…`（manifest `2d4f7e4c…`）；contract bundle `b4a343ec…`（dirty，`--mode ci` PASS；release 仍被拒）；RPC **1.87.0/1.1.0**、IPC **1.1.0** 未变；root/modeling/query-v2 runtime exports **710/688/36** 未变。**DOCS-CLEAN3 当前最终值见 `AG1-PHASE-B-STATUS`：47/1620（R2-WEB-FIX 后）、modeling 34/1236、freeze `35b19c43…`（manifest `24875080…`）、bundle `15c234d9…`（source `0e04e95d…` clean，ci/release PASS；clean commit 未 push/未 release）；DOCS-FINAL 的 46/1578、`c62d1a58…`、`a59829b6…` 为历史；exports 721/699/67。** |
| 未做 | Q-7 新 `resolveQuerySpec` RPC/ADR、N-4 实现级 BIS/schema/迁移、Q-6 前端候选收敛、QueryEngine/GS/op-local runtime、双栈/真栈 e2e、格式冻结、发布；**backend resolver/preflight/写回重查第一切片已于 2026-12-07 单独实现（B1-QUERY-BACKEND-ANCHOR，StandaloneDb-only，见 §9.4）**；**preview 未实现**（无 preview/compile API 与 preview 零写路径，`preview:` nodeId 被 parser 拒绝）；复合/结构锚点推导与 compiled-cache 候选真实性仍是 resolver-owned 信任面（共享不做推导）；**Interop scope（QUERY 终检 P2）未关闭**：`reference-target.ts` 仅提供 `InteropRefScope` ↔ canonical `OutputRef` 转换，`QuerySpecV2`/Selection 对 imported 产物的 scope 归属/负例缺专门适配；Gate 不变 |

> 该切片只证明 shared 契约/负例自检；不是产品/真栈/Gate 证据，也不宣称
> QueryEngine、GeometryService、文档锚点 resolver、Selection UI、Query Variable
> 或传播已实现。（2026-12-07：backend document-anchor resolver 的 StandaloneDb
> 第一切片见 §9.4；仍不宣称 runtime/产品/RPC/发布。）

### 9.3 B1-QUERY-FIX3：ReferenceTarget P1-R + QUERY P2（2026-12-07）

> 状态：**shared-only**。只改 `shared` 的 `reference-target.ts`/`query.ts`/
> `query-v2.ts` 与测试/冻结产物/文档；不改 RPC/backend/native/editor/web，不实现
> QueryEngine/GS，不 commit，不宣称 Gate/发布变化。

- **P1-R（ReferenceTarget 条件性 P1）关闭**：
  - `reference-target.expectRecord` 改为 own-data/null-prototype 规范化：拒绝
    inherit、own accessor、非 plain 对象/类实例，并把只含 own enumerable data
    properties 的记录交给 parser；`parseStrictPersistentRef` 不再直接读输入
    `kind/bodyId/scope/...`，`parseReferenceTarget` 只读 own `targetKind/ref`。
  - `parseStrictPersistentRef` 重建 null-proto 结果；`scope` 经
    `parseStrictRefScope` 后深拷贝为 null-proto；`role` 嵌套对象也做
    descriptor-aware 校验与深拷贝；`parseReferenceTarget` 返回 null-proto
    wrapper，OutputRef 分支深拷贝委托结果。
  - 回归测试（afterEach 清理 `Object.prototype.targetKind/ref/kind/bodyId/scope/
    featureInstanceId/...`）：污染后空 target/空 ref/缺 scope/缺 ID 全部拒绝；
    own accessor/targetKind/ref getter 不被调用；合法 own data 通过且
    `signature/iModelId/portId` 等污染值不进入 JSON/输出；`role` accessor 拒绝。
  - viewer/editor/web 兼容：仅 viewer `modeling-selection-adapter.ts` 使用 v1
    `query.parsePersistentRef`（未改语义）；editor/web 无 `parseReferenceTarget`/
    `parseStrictPersistentRef` 引用。viewer 20 files / 210 tests PASS + build PASS。
- **P2**：
  1. `query.ts` diagnostic `details` 嵌套 accessor：`ownDataCopy` 改为
     descriptor-aware（数组按 descriptor 读取，accessor/稀疏/undefined/非 plain
     拒绝），并在 `stableStringify` 之前规范化；新增嵌套 object/array accessor
     测试（getter 调用次数 0）与 v2 委托负例。
  2. MateConnector output anchor（Q-1 §3.4 B1 形状）：`anchor:"output"` 允许
     `literal`，但 parser 要求 `refs` 恰为 1 个 `MateConnectorRefV2`；
     validator 要求恰 1 个 identity binding（ID-only ref 且等于 literal refs）+
     companion `OutputRef{kind:"mateConnector"}`，`ownerFeatureInstanceId` 存在时
     必须等于 companion `featureId`；缺失 identity、错误 kind、owner 不匹配均
     `unsupported` + `query/invalid-anchor`。完整 owner/attachTo lineage 与 body
     一致性仍属 resolver-owned（AG3），不写入 ref。
  3. 复合 MS anchor（如 `ownerBody(literal)`）的 resolver `refs` 明确记录为
     resolver-owned：shared 只校验 scope/kind/重复、literal 相等和可推导
     output projection，不推导复合结果。
  4. preview/compiled-cache 信任面显式记录：无 preview API/产物；compiled cache
     只校验 shape/scope/queryHash/digest 格式，候选真实性 resolver-owned。未改
     行为。
  5. 补 MateConnector ref 的 `Object.prototype` 污染测试与 diagnostic 嵌套
     accessor 测试。
- **验证（B1-QUERY-FIX3 历史时点；最终见 `AG1-PHASE-B-STATUS`）**：shared 45 files /
  1514 tests PASS（modeling 33/1169；query-v2 54、query 35、reference-target 29）；
  `tsc` build PASS；eslint 0/0；modeling freeze 33 modules `sha256:df621e41ec4e…`
  （manifest `2d4f7e4c…`）；contract bundle `b4a343ec…`（dirty，`--mode ci` PASS）；
  `check-contract-freeze` PASS（RPC 1.87.0 / legacy 1.1.0 / IPC 1.1.0 未变）；
  runtime exports 710/688/36 未变。DOCS-CLEAN3 当前最终：47/1620、modeling 34/1236、
  freeze `35b19c43…`、bundle `15c234d9…`（source `0e04e95d…` clean，ci/release
  PASS；clean commit 未 push/未 release）；DOCS-FINAL 的 46/1578、`c62d1a58…`、
  `a59829b6…` 为历史；exports 721/699/67。
- **剩余**：参考 ADR-MAP-06 §3.4.1/parent 设计项的 resolver/AG3 实现；本切片无
  RPC/backend/BIS/迁移/真栈/发布/Gate 证据。
- **QUERY 终检 P2 Interop scope（未关闭，补登记）**：`reference-target.ts` 仅提供
  Interop `InteropRefScope` ↔ canonical `OutputRef` 的显式转换；`QuerySpecV2`/
  Selection 对 `origin:"imported"` 产物的 Interop scope 归属、跨文档/版本 pin
  与 query owner scope 一致性只做 shape/scope 校验，缺专门适配与负例。归
  resolver/backend（AG3/AG6）关闭；shared 不推导，也不得宣称 Interop 身份完成。

---

### 9.4 B1-QUERY-BACKEND-ANCHOR：私有 backend 文档锚点 resolver 第一切片（2026-12-07）

> 状态：**私有 backend 的 StandaloneDb-only 第一切片已实现**。不接 RPC/DTO、
> 不改 BIS/EC schema、不迁移数据、不实现 QueryEngine/GS/op-local、不跑真栈、
> 不发布，不改变 Gate。公开仓只记录类别级结果，不含私有源码/路径/密钥。

| 项 | 实现 |
|---|---|
| 范围 | 私有 modeling-server 新增 MS 文档锚点 resolver；输入 `QuerySpecV2` 或 `SelectionInputV2`；只读消费 NAMING 服务 |
| 锚点 | literal（body/sketch/plane/region/mateConnector/feature/curve/surface/part/sketchEntity/sketchVertex）；face/edge/vertex 仅经 `TopologyBinding`；`upstreamFeature` 身份投影；已物化 `OutputRef` companion；Query Variable 仅 anchor-only 递归（caller 提供 v2 history row） |
| 四态 | ID-first；0→`stale:missing`、1→`resolved`、>1→`ambiguous`；op-local/结构树/不可推导锚点→`unsupported`；无 area/index/nearest/bbox/head/first 回退 |
| scope | 请求 scope 必须完整 pinned；literal ref 必须与 owner scope 完全一致；`OutputRef` pin/candidate 必须 pinned 且 document/workspace/version/config 全匹配 |
| bindings | 每个 anchor 恰一 `ResolvedAnchorBindingV2`；output anchor 恰一 `ResolvedOutputAnchorBindingV2`；literal `refs` 与 binding `refs` 规范相等；最终经 shared `validateResolvedAnchorBindingsV2` 校验并产出 `queryHashRoot`/`resolutionDigest` |
| preflight | 与 resolve 同一解析路径；read-only、零初始化、零写；pass/fail 均不创建 ledger/记录/aspect/事务 |
| 写回重查 | 纯校验 API（不接 RPC）：逐项比较 `baseRevision`/`sourceToken`/`lease(documentKey,holderId,fencingToken)`/`queryHashRoot`/`resolutionDigest`/`resolverVersion`；任一不符→`query/stale-base`，零写；resolution 失败→`query/anchor-unresolved`，零写 |
| Selection | `SelectionSpecV2` cardinality（min/max）与 identity-checkable filters（entity/region/feature）；bodyKind/geometry/feature-interface/propagation 返回 `unsupported`；不静默丢弃 refs |
| Query Variable | 按 consumer `historyPosition` 可见性；unknown→stale、forward/cycle/legacy-row→unsupported、多可见行→ambiguous；row query 必须 documentAnchor 且不含 output anchor |
| legacy | FaceRef/EdgeRef/BodyRef/bodyKey/tree-id 仅归一为显式只读 legacy dual-read 输入（NAMING `LegacyNamingRef`）；bare `{nodeId,entityId}`/regionIndex 拒绝；结果不可写入 `QuerySpecV2` |
| 验证 | StandaloneDb + NamingService fixtures：resolver **17 tests PASS**；连同 NAMING 回归 **3 files/48 tests PASS**；backend `tsc`/build PASS、changed-files eslint 0；package.json/lockfile 未改；未跑全量/真栈 |
| 未做 | Q-7 `resolveQuerySpec` RPC/ADR；N-4 BIS/schema/迁移；Q-6 前端候选收敛；X-11；QueryEngine/GS/op-local runtime；复合锚点推导（ownerBody/union/intersect/subtract）；preview/compile；真实栈 e2e；迁移/回滚演练；paired release；格式冻结；Interop scope 适配 |

> 该切片只证明私有 backend 在 StandaloneDb fixture 上的 anchor binding/
> preflight/写回重查自检；不是 RPC、QueryEngine、GeometryService、产品路径、
> 真栈或 Gate 证据，也不宣称 Selection UI/Query Variable 产品化已完成。

---

## 10. 参考（公开）

- `docs/architecture/AIRR-AG1-QUERY-2026-12-06.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`
- `docs/architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md`
- `docs/architecture/CONTRACT-FORMAT-DECISIONS-2026-12-06.md`
- `docs/architecture/AG1-AIRR-REDTEAM-2026-12-06.md`
- `luban-cad/packages/shared/src/modeling/{identity,query,reference-target,naming-service,query-engine}.ts`
- `scripts/map-harness/corpus/{query/algebra,identity/adversarial}.json`
- `docs/DEVELOPMENT-RULES.md`、`docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`、`docs/architecture/CANONICAL-SOURCES.md`

---

## 结束语（状态诚实）

本文完成 B0-QUERY 的 **Q-1 勘误草案、Q-2 规则、文档锚点 resolver 实施级设计、
迁移/回滚/测试计划**。**2026-12-06 Owner 已批准 Q-1 勘误与 Q-2 规则；** 其余
B1 实施门（Q-7/N-4/Q-6、X-11、私有仓评审、paired release）仍未完成。本批准不
解锁产品实现，不改变任何 Gate，也不宣称 QueryEngine/GS 已实现。
