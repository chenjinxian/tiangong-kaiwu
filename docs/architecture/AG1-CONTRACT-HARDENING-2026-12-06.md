# AG1 契约加固：Critical/High 红队发现处置（Task B-00）

- 日期：2026-12-06
- 状态：**Contract decision memo（advisory）；不是 AIRR、不是 ADR、不是批准/签字、
  不是实现授权、不是 Gate 证据。**
- 输入：`AG1-AIRR-REDTEAM-2026-12-06.md`（Q-1、CC-1、N-1、N-2、P-1、P-2、S-1、
  S-2、S-3、Q-2）；`AIRR-AG1-{NAMING,PARAMS,SKETCH,QUERY}-2026-12-06.md`；
  `AG1-IMPL-DESIGN-{NAMING-PARAMS,SKETCH-QUERY}-2026-12-06.md`；
  ADR-MAP-02/03/04/05/06；`AG1-HARNESS-FINDINGS-2026-12-06.md`；
  `docs/DEVELOPMENT-RULES.md`；`INTERFACE-FREEZE-MATRIX.md`；
  `MODELING-ARCHITECTURE-PROGRAM-2026-12.md`；`EXCEPTIONS.md`；
  `AG1-EXECUTION-PLAN-2026-12-06.md`；当前公开 shared 代码事实（只读）。
- 范围：只处置 Red-Team 的 **1 Critical + 9 High**。Medium/Low 不在此文关闭，
  见 §12。所有结论只使用公开、脱敏事实；不包含私有仓路径、源码、密钥或 native
  构建证据。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。

> **Owner directive 2026-12-06:** “continue additive shared-contract work;
> this memo is not an independent ARB/Legal opinion and does not close
> Gate/Stage 1.”
>
> Owner 2026-12-06 指令：继续 additive shared-contract 工作；本备忘录不是独立
> ARB/Legal 意见，不关闭 Gate/Stage 1。

---

## 0. 效力、用法与结论摘要

### 0.1 效力边界

1. 本备忘录把红队 Critical/High 转成**可实现的契约决策**，供 Owner 在 AIRR 批准
   记录、ADR 勘误/实现附录或配对的 shared 契约评审中确认。
2. **本备忘录不修改 AIRR/ADR，不签字，不替代 Owner/ARB/Legal 意见。** 若与已批准
   ADR 原文冲突，在 Owner 以书面形式记录处置前，以 ADR 原文为准；记录后，本备忘录
   的处置作为该 ADR 的批准解释/勘误生效。
3. 决策编号 `CH-<finding>-NN` 可直接作为 AIRR 批准条件、实现 PR 检查项和测试
   用例 ID 的引用锚点。
4. 四份 AIRR 已于 2026-12-06 由 Owner 批准（OD-01..OD-05；owner-acting，非附条件）。
   未完成实现级 ADR/附录、未完成 `shared → backend → web` 配对发布、未满足
   schema/migration/私有仓门禁前，仍不得开始 Phase B 产品实现
   （`DEVELOPMENT-RULES.md` P0-04、`AG1-EXECUTION-PLAN-2026-12-06.md` §4、
   `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`）。
5. 本备忘录不改变任何 AIRR/ADR 的批准状态，也不改变任何证据状态；所有 AT
   仍为 **Not run**。四份 AIRR 的批准不使本备忘录的决策自动生效；G-01 仍要求
   Owner 在批准记录/ADR 勘误中逐项确认。

### 0.2 关闭图例

| 标记 | 含义 |
|---|---|
| **C** | 契约决策关闭 finding；实现仍需通过本文所列发布门与测试，但设计歧义已消除 |
| **C-Cond** | 只有在指定 Owner/ARB 记录、ADR 勘误/附录或外部前提完成后才关闭；之前保持 open |
| **O** | 本备忘录未关闭 |

“关闭”只表示 **contract/design 层** 的 finding 已处置，不等于产品测试、Gate、
Stage 1 或发布证据。

### 0.3 结论摘要

| Finding | 严重度 | 决策摘要 | 受影响契约 | 关闭 |
|---|---|---|---|---|
| Q-1 | Critical | `PersistentRefV2` 只用 ID-only kinds；`BodyRef{bodyKey}`/ECInstanceId/tree-id 只允许 legacy DTO；给出精确字段映射 | ADR-MAP-06 §2.1/§2.2、ADR-MAP-03 §2.2、shared `BodyRef`/`FeatureTreeEntry`/`LubanTopologyId`/`FilletEdgeRef` | **C-Cond**（ADR-MAP-06 §2.1 勘误） |
| CC-1 | High | 文档级 `minWriterContractVersion` + 特性 `paramsVersion` 双门；未知键 passthrough；mixed-version 夹具 | shared 1.87.0 契约、`FeatureTreeEntry`/`SketchDto`/文档版本门、zod 层、X-11 | **C** |
| N-1 | High | 默认 `legacy-unresolved`；只有 provenance + 迁移前 hash/revision 证明无破坏性编辑才迁移；“当前唯一 ID”永不作为映射依据 | NAMING AIRR N7/§5、ADR-MAP-03 §5、`LegacyNameMapping`/迁移 API | **C** |
| N-2 | High | MS 命名服务是唯一持久 ID 分配者；GS 只返回 `entityProvenance`/`topologyIdMaps`；写回分配/校验 | ADR-MAP-02 §2.2、ADR-MAP-03 §2.3、`EvalRequest`/`ArtifactManifest` | **C**（AG1 契约层）；AG3 交接 **C-Cond** |
| P-1 | High | `Any` = 只读透传、永不数值；稳定错误码；旧 Any 只读 | ADR-MAP-04 §2.4、shared `VariableType`、web 类型门、`ParamErrorCode` | **C-Cond**（Owner 记录选择） |
| P-2 | High | 持久 `text` + `parserVersion`/`sourceHash`/`defaultUnit`/`expectedDimension`；AST 派生；canonical digest；v1/v2 reader | ADR-MAP-04 §2.1/§2.3/§2.6、`ExprWithUnits`、`EvalKey` | **C-Cond**（AIRR/契约 annex 采纳设计包 §4.3） |
| S-1 | High | 删除“不需要新增 ADR”；drag session RPC/schema/migration 必须先有实现级 ADR 或 Owner 批准的 ADR-MAP-05 附录；列出范围 | AIRR SKETCH 文首/§4/§9、ADR-MAP-05、P0-04、冻结矩阵 | **C**（治理门已明确） |
| S-2 | High | 旧 `Sketch.params` 坐标 = legacy solved snapshot，只读派生；新设计 params 不含 solved 坐标；迁移映射 + drop 规则 | AIRR SKETCH §5.1/§5.2、ADR-MAP-05 §2.1/§2.4/§5、`SketchDto`/`SketchSolveStateDto` | **C-Cond**（S-1 ADR/附录） |
| S-3 | High | 五个空洞逐项裁决：image 默认不合格；conflict 不是新 status；under 输出默认不可消费；Tolerance 适用性矩阵；reference 统一为 externalRefs | ADR-MAP-05 §2.1/§2.2/§2.4/§2.6、ADR-MAP-04 §2.5、AIRR SKETCH A3/A5/A6/A12 | **C-Cond**（ADR-MAP-05 附录；image 启用仍待 Owner/规格） |
| Q-2 | High | `nodeId` 创建时分配、持久 opaque、不可变；canonical path 派生；hash/digest 规则 | ADR-MAP-06 §2.5、ADR-MAP-02 §2.2、`QueryNodeMeta`/`ResolvedAnchorBinding` | **C** |

---

## 1. Q-1（Critical）：`PersistentRef` 只用 ID-only kinds

### 1.1 Finding 与证据

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 第 472 行
  `BodyRef { bodyKey: string }`；`bodyKey` 是 body 元素（`LubanCAD.BodySolid`）的
  ECInstanceId 存储句柄（`BodyInfo` 注释同义）。
- ADR-MAP-06 §2.1 的 `TopologyPersistentRef` 仍把 `BodyRef` 放进
  `PersistentRef`，且 `feature` 分支只写 `featureId: string`，未说明是
  `FeatureTreeEntry.stableId` 还是 `FeatureTreeEntry.id`。
- QUERY AIRR A10 要求 QuerySpec 不含 ECInstanceId；因此按 ADR-MAP-06 现状实现
  会把 ECInstanceId 存进“持久”查询引用，copy/fork/restore/冷开后静默改指或 stale。
- 设计包 `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` §3.5 提出了
  `BodyIdRef`/`PartRef`/`FeatureInstanceRef` 等新 union，但未修订 ADR-MAP-06
  §2.1；设计包 §3.9 迁移表仍写裸 `FaceRef`/`EdgeRef`/`BodyRef`，形成两套
  `PersistentRef`。这是 Red-Team 的唯一 Critical。

### 1.2 决策

#### CH-Q1-01：定义唯一 `PersistentRefV2`（ID-only union）

新写入与 QuerySpec 只允许：

```ts
interface RefEnvelope {
  /** 2 = hardened persistent ref；legacy ref 无此字段，v2 parser 拒收 */
  refVersion: 2;
  /** 持久化时必须物化为完整 RefScope；InheritScope 只允许输入 DTO */
  scope: RefScope | InheritScope;
}

interface SketchRef extends RefEnvelope { kind: "sketch"; sketchId: SketchId }
interface SketchEntityRef extends RefEnvelope {
  kind: "sketchEntity"; sketchId: SketchId; entityId: SketchEntityId;
}
interface SketchVertexRef extends RefEnvelope {
  kind: "sketchVertex"; sketchId: SketchId; entityId: SketchEntityId;
  vertexId: SketchVertexId; role: VertexRole;
}
interface SketchConstraintRef extends RefEnvelope {
  kind: "sketchConstraint"; sketchId: SketchId; constraintId: SketchConstraintId;
}
interface RegionRef extends RefEnvelope {
  kind: "region"; sketchId: SketchId;
  regionId: SketchRegionId;          // 新写必填；legacy DTO 才允许省略
  signature?: string;                // 只做 matcher，不做 ID 搜索
  sketchRevision?: number;
  paramsVersion: 1 | 2;
}
interface TopologyRef extends RefEnvelope {
  kind: "topology"; bodyId: BodyId;
  topologyKind: "face" | "edge" | "vertex";
  /** opaque；MS 写回事务内由命名服务/拓扑适配器绑定并签发，绑定
   *  body/output revision；GS 只返回候选 id-map（见 N-2）。
   *  不是裸 {nodeId,entityId}，不是内核 handle，不是 ECInstanceId */
  persistentId: string;
  outputRef?: OutputRef;
  lastKnown?: TopologyHealth;        // 只读诊断，不是事实
}
interface BodyIdRef extends RefEnvelope { kind: "body"; bodyId: BodyId }
interface PartRef extends RefEnvelope { kind: "part"; partId: PartId }
interface BodySetRef extends RefEnvelope { kind: "bodySet"; bodySetId: BodySetId }
interface FeatureIdRef extends RefEnvelope {
  kind: "feature";
  /** 必须是 FeatureInstanceId；不是 FeatureTreeEntry.id，也不是裸 stableId */
  featureId: FeatureInstanceId;
  portId?: string;
}
interface OutputRef extends RefEnvelope {
  kind: "output"; featureInstanceId: FeatureInstanceId; portId: string;
  outputRevision: number; outputKind: OutputKind; bodySetId?: BodySetId;
}
interface OccurrenceRef extends RefEnvelope {
  kind: "occurrence"; path: OccurrencePath; target?: PersistentRef;
}
interface MateConnectorRef extends RefEnvelope {
  kind: "mateConnector"; output: OutputRef; bodyId: BodyId;
  ownerQuery: QuerySpecRef; attachToQuery?: QuerySpecRef;
  lineage: MateConnectorLineage;
}

export type PersistentRef =
  | SketchRef | SketchEntityRef | SketchVertexRef | SketchConstraintRef
  | RegionRef | TopologyRef | BodyIdRef | PartRef | BodySetRef
  | FeatureIdRef | OutputRef | OccurrenceRef | MateConnectorRef;
```

- `OutputKind` 沿用 ADR-MAP-03 §2.2 的
  `body|sheet|wire|curve|point|plane|mateConnector|composite`（设计包 §3.4
  同形）。
- `QuerySpecRef`/`MateConnectorLineage`/`OccurrencePath`/`TopologyHealth`/
  `VertexRole`/`FeatureInstanceId`/`SketchId` 等基础类型沿用 ADR-MAP-03/06 与
  设计包 §3.1–§3.5；本文不重复抄写，避免第二份定义。
- `TopologyHealth` 沿用 `{valid|stale|ambiguous|unsupported}` +
  `{none|one|many}`；只读诊断，写入方不得把它当持久事实。
- `Reference` 的 **ID-first**：`BodyIdRef`/`PartRef`/`FeatureIdRef`/`OutputRef`/
  `RegionRef`/`TopologyRef` 都只按 ID 解析；signature 只做一致性校验。

#### CH-Q1-02：禁止作为新写身份的值

以下值不得出现在 v2 `PersistentRef`、QuerySpec、v2 feature/sketch params 或
新写 selection 输入中：

1. `BodyRef.bodyKey` / `BodyInfo.bodyKey`（ECInstanceId 存储句柄）；
2. 任何 `ECInstanceId`/`ElementId`（包括字符串化、前缀包装、JSON 字段隐式携带）；
3. `FeatureTreeEntry.id`（树/元素 id）；
4. `FeatureTreeEntry.stableId` 作为**最终**身份（只允许作为迁移来源；最终必须
   落到 `FeatureInstanceId` 记录）；
5. 裸 `LubanTopologyId{nodeId,entityId}`、`FilletEdgeRef.edge` 原始值；
6. `CacheId`/`subEntityId`/`localEntityId`/`entityIds:number[]`/局部 int；
7. `regionIndex`/面积排序/质心/数组下标/最近点/包围盒；
8. 内核 FaceId/EdgeId、libslvs handle、workplane、屏幕坐标、行号。

`ECInstanceId` 只允许作为 BIS 存储定位、legacy 迁移输入与审计日志中的
**非持久句柄**；不得成为设计引用。

#### CH-Q1-03：精确字段映射（legacy → v2）

| Legacy/现定义 | v2 目标 | 映射规则 |
|---|---|---|
| `BodyRef{bodyKey}`（shared 第 472 行；ECInstanceId） | `BodyIdRef{scope, bodyId}` | `LegacyNameMapping(legacyKind="bodyEckey", legacyKey=bodyKey)` 唯一解析到 active `BodyId` 才迁移；否则 `legacy-unresolved`。`bodyKey` 不进入 v2 JSON。 |
| ADR-MAP-06 `{kind:"feature", featureId, portId?}` | `FeatureIdRef{scope, featureId: FeatureInstanceId, portId?}` | `featureId` 必须是 `FeatureInstanceId`。legacy `FeatureTreeEntry.stableId` 只有在唯一映射到 `FeatureInstanceId` 记录时才可作为迁移来源；`FeatureTreeEntry.id` 永不使用。 |
| `LubanTopologyId{nodeId,entityId}`；ADR-only `FaceRef/EdgeRef/VertexRef` | `TopologyRef{scope, bodyId, topologyKind, persistentId, outputRef?}` | 通过 `topologyNodeEntity` 映射 + 同一 output revision 的 id-map 唯一解析；`nodeId/entityId` 只保留在 legacy DTO。 |
| `FilletEdgeRef{edge:LubanTopologyId; bodyKey?}` | `TopologyRef{kind:"topology", topologyKind:"edge", bodyId, persistentId}` | `edge` 按上一行映射；`bodyKey` 仅 legacy，v2 用 `bodyId`。 |
| ADR-MAP-06 `PlaneRef` | `OutputRef{outputKind:"plane"}` | 若 plane 是 feature 输出；若为 datum body，则用 `BodyIdRef`。不得保留无 scope 的 `PlaneRef`。 |
| ADR-MAP-06 `CurveRef`/`SurfaceRef` | `OutputRef{outputKind:"curve"/"sheet"}`，或 `BodyIdRef`/`TopologyRef` | 按生产者判定：feature 输出 → `OutputRef`；body → `BodyIdRef`；B-rep 子实体 → `TopologyRef`。不导出独立 v2 `CurveRef`/`SurfaceRef`。 |
| ADR-MAP-06 `PartRef` | `PartRef{scope, partId}` | `PartId` 独立于 `BodyId`；禁止 `partId = bodyId`。 |
| ADR-MAP-03 `RegionRef{sketchId, regionId, signature?, paramsVersion}` | 同名 v2 `RegionRef` + `refVersion:2` + `scope` | 新写 `regionId` 必填；signature 只 matcher；旧 `SketchRegionDto` 面积数组只 legacy。 |
| `SketchRef` 局部 int / `(entity,part,index)` | `SketchEntityRef`/`SketchVertexRef`/`SketchConstraintRef` | 按 N-1 证据规则迁移；无证据 → `legacy-unresolved`。 |
| `SketchExternalReferenceDto.entityIds/localEntityId` + `LubanTopologyId` | `source: QuerySpec / PersistentRef` + `entityToSource: [{entityId, sourceRef}]` | 唯一映射才更新；`localEntityId`/数字 id 不进入 v2。 |
| `ExtrudeParams.endFaceRef`、`ShellParams.faces`、`MoveFaceParams.faces`、`DraftParams.faces`、`MirrorParams.faceRef`、`FaceExtrudeParams.faceRef` 等旧面引用 | 对应 `TopologyRef` | 旧字段只 dual-read；v2 字段用 `TopologyRef`；不得同名改形。 |
| `FeatureOp.targetBodyId/targetBodyIds`（旧） | `BodyIdRef`/`BodySetRef` | 新写不再接受裸字符串/ECInstanceId；迁移由命名服务完成。 |

#### CH-Q1-04：QuerySpec 准入与 legacy 边界

- QuerySpec 只接受上述 v2 union；`literal.refs: PersistentRef[]` 必须全部
  `refVersion:2` 且持久化前 `scope` 为完整 `RefScope`。
- 旧 `FaceRef[]`/`EdgeRef[]`/`BodyRef[]`（含设计包 §3.9 的 legacy 列）只允许出现在
  `LegacyInputRefsV1` 迁移 DTO；迁移 handler 必须先经 MS 命名服务映射为 v2 refs，
  不得“原样包装成 literal”。
- 序列化器/校验器必须拒绝：
  `bodyKey`、`ECInstanceId`、`FeatureTreeEntry.id`、裸 `{nodeId,entityId}`、
  `localEntityId`、`cacheId`、`regionIndex`、面积/质心/数组下标。
- `BodyRef`/`LubanTopologyId`/`FilletEdgeRef` 保留导出但标 `@deprecated`；
  只能在 legacy 适配器类型中使用，v2 parser 见到即 `legacy-unresolved` 或
  `unsupported(positional-reference)`。
- 旧 ADR-MAP-06 `TopologyPersistentRef` 名字可保留为 deprecated type alias，
  但不得用于新写。
- 明确的 legacy-only DTO（v2 parser 见即拒绝）：

```ts
/** @deprecated v2 写路径禁止；仅 migration dual-read */
interface LegacyBodyRef { bodyKey: string }
/** @deprecated nodeId/entityId 只作旧拓扑句柄 */
interface LegacyTopologyRef { nodeId: string; entityId: string; bodyKey?: string }
/** @deprecated 只作迁移来源；不是 FeatureInstanceId */
interface LegacyFeatureRef { featureId?: string; stableId?: string }
```

  现有 `BodyRef` 保留为 `LegacyBodyRef` 的兼容别名；`LubanTopologyId`/
  `FilletEdgeRef` 同理，直到下一个 major 或显式退役 ADR。

### 1.3 受影响 DTO/字段/ADR 章节

- ADR-MAP-06 §2.1（`TopologyPersistentRef`/`PersistentRef` union、`feature` 分支）、
  §2.2（QuerySpec）、§5（迁移规则）。
- ADR-MAP-03 §2.2（身份类型）、§2.3（分配）、§2.4（四态）、§2.5（Region）、§5。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`：
  `BodyRef`（472）、`LubanTopologyId`、`FilletEdgeRef`、
  `FeatureTreeEntry.stableId?id`（1199–1213）、
  `SketchExternalReferenceDto`（1332–1345）、
  `SketchRegionDto`（1430–1436）、各 feature params 的面/体/特征引用字段。
- `luban-cad/packages/shared/src/identity/*`（新增 v2 union，设计落点见
  `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md` §3.1–§3.5）。
- `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` §3.5（union）与 §3.9（legacy
  迁移表）：§3.9 的 legacy 列在本决策下只作迁移输入，不再表示 v2 可写形态。
- QUERY AIRR §1.2 A10、§3 复用矩阵、§5.2 迁移表。

### 1.4 迁移/向后兼容规则

1. **版本**：`LubanFeatureRpcInterface` 1.87.0 → 下一版本（CCB 决定，建议
   1.88.0 占位）；`contract-freeze.json` 同 PR 更新；禁止单独 `--update`。
2. **新写**：v2 只写 v2 refs；`BodyRef{bodyKey}` 作为新写载荷直接拒收
   （零写、结构化错误）。旧后端遇到 v2 字段必须由 CC-1 的写者门拒绝，不得 strip。
3. **dual-read**：旧文档/旧载荷仅在 legacy 适配器读取；映射成功才生成 v2 ref；
   失败 `legacy-unresolved` + 重选，不静默迁移。
4. **copy/fork/import/restore**：ID 由命名服务重生成；旧 bodyKey/ECInstanceId
   不跨文档隐式解析；映射表显式记录。
5. **回滚**：保留 legacy reader；关闭 v2 写开关；已写 v2 refs 只读；不删除
   schema/记录；body/part/mate 无 K1 可退，只能只读冻结或经测试的 down-migration。

### 1.5 测试/负例夹具

- 正例：`BodyIdRef`/`PartRef`/`FeatureIdRef`/`TopologyRef`/`RegionRef` 在
  rebuild/冷开/undo/copy/fork 后精确解析。
- 负例（必须零写且结构化）：
  - `BodyRef{bodyKey}` 进入 QuerySpec → `legacy-unresolved`/`unsupported`；
  - `bodyKey` 在 copy/fork 后变化 → `stale`，不得按新 bodyKey 改指；
  - `FeatureTreeEntry.id` 作为 feature ref → 拒收；
  - 同一 `nodeId/entityId` 在 id-map 中多候选 → `ambiguous`；
  - JSON 序列化全文扫描不得出现 `ECInstanceId`/`bodyKey`/`localEntityId`；
  - 面积/数组下标/最近点输入 → `unsupported(positional-reference)`。
- 夹具：copy/fork/restore、pattern/mirror body、split/merge、
  `SketchExternalReferenceDto` 旧数字 id、旧 `FilletEdgeRef`、旧 `BodyRef`。
- 参考 harness 的 identity 20 案只作设计输入；产品必须重新执行并附
  StandaloneDb/真栈证据。

### 1.6 发布门与关闭结论

- **发布门**：Owner 以书面形式批准 **ADR-MAP-06 §2.1 勘误**（移除 legacy
  `BodyRef`/`FaceRef`/`EdgeRef` 等从 `PersistentRef`，`feature` 改为
  `FeatureInstanceId`）；shared 版本 bump + `contract-freeze.json` 配对；
  v2 序列化拒绝 legacy ref 的契约测试；copy/fork/restore 真栈 e2e；
  CC-1 mixed-version 夹具通过。
- **关闭**：**C-Cond**。决策已消除 Critical 的契约矛盾；在 ADR-MAP-06 勘误
  被 Owner 记录前，finding 仍以“待 Owner 记录”状态保留。

---

## 2. CC-1（High）：最小写者/文档版本门 + 未知键 passthrough

### 2.1 Finding 与证据

- 四份 AIRR 都把“旧后端忽略新增可选字段”当兼容策略；但
  `MODELING-ARCHITECTURE-PROGRAM-2026-12.md` §0.3 明确：当前 **16/21
  top-level zod strip unknown keys、5/21 strict**；`shared` `strict:false`
  且无运行时协商（X-11，失效 2026-12-31）。
- 失败路径：新客户端写 v2 身份/单位/公差/QuerySpec → 旧 backend/旧客户端
  打开并保存 → zod strip 丢掉 v2 字段 → 冷开回退旧 int/area 或失败。
- `AG1-IMPL-DESIGN-NAMING-PARAMS` §5.4 已提出“文档版本门 + 特性 paramsVersion
  双门 + `assertNoUnknownKeys` + capability handshake”，但 AIRR 未引用；
  SKETCH/QUERY 设计包未重复该门。

### 2.2 决策

#### CH-CC1-01：双层版本信封

在现有文档版本门（`DocumentVersionGate`）上 additive 增加：

```ts
interface DocumentContractEnvelope {
  /** 文档当前使用的最大 contract/params 版本 */
  contractVersion: number;
  /** 允许写本文件的最低写者 contract 版本；一旦写 v2 即提升，不回落 */
  minWriterContractVersion: number;
  /** 允许读本文件的最低 reader 版本（用于只读/拒绝策略） */
  minReaderContractVersion: number;
  /** 能力位；未知位忽略但必须 passthrough */
  writerCapabilities: {
    paramsV2: boolean;
    namingV2: boolean;
    unknownKeyPassthrough: boolean;
  };
}
```

- 行级：`FeatureTreeEntry.paramsVersion?: 1 | 2`、`SketchDto.paramsVersion?:
  1 | 2`、`FeatureOp.paramsVersion?: 1 | 2`；新写 `2`，reader 支持 1/2。
- 文档级与行级都进 cache/eval key（设计包 §4.8）；任一未知高版本
  `PARAMS_VERSION_UNSUPPORTED`/`SCHEMA_VERSION_UNSUPPORTED` fail-closed。
- `minWriterContractVersion` 只增不减；显式 down-migration 必须走独立 ADR +
  备份/回滚，不得由普通写路径降低。

#### CH-CC1-02：写者门（服务端强制 + 客户端握手）

新 RPC 能力握手（名称由 shared 评审定，语义如下）：

```ts
getContractCapabilities(): {
  maxContractVersion: number;
  maxParamsVersion: number;
  unknownKeyPassthrough: boolean;
  namingV2: boolean;
}
```

写路径在打开 `BriefcaseTxns` 前执行：

```text
required = max(doc.minWriterContractVersion ?? 1, target.paramsVersion ?? 1)
if required > caps.maxContractVersion -> reject CONTRACT_WRITER_TOO_OLD (zero write)
if target.paramsVersion >= 2 && !caps.paramsV2 -> reject
if target.paramsVersion >= 2 && !caps.unknownKeyPassthrough -> reject
if doc.contractVersion >= 2 && client.interfaceVersion < floor -> reject
```

- **旧写者不能静默 strip**：旧 backend/旧 client 对 v2 文档只能只读或拒绝；
  `CONTRACT_WRITER_TOO_OLD` 是稳定错误码，零写。
- 新 client 在握手发现 backend 不支持 v2 时不得启用 v2 写；UI 显示只读/升级提示。
- **服务端下限**：支持矩阵（§2.5）排除没有写者门的旧 backend build；部署/
  回滚不得让旧 build 服务含 v2 的文档；需要服务 v2 的旧 build 必须 backport
  该门，否则只读冻结。
- `shared` `strict:false` **不得**作为忽略新字段的依据；运行时检查必须在
  TypeScript 类型之外执行（P0-07/X-11）。

#### CH-CC1-03：未知键 passthrough（新写者）

- **params 信封层**：v2 文档/feature/sketch params 的未知键必须
  `unknownKeyPolicy:"passthrough"`：
  - 在 zod/严格解析前对 raw object 收集未知键；
  - 读改写时保留未修改子树的未知键与原始值；
  - 只重写被显式修改的路径；若被修改路径与未知键冲突，拒绝并结构化报错；
  - round-trip 后字节级/结构级等价（允许键序规范化，不允许丢键）。
- **语义严格的子对象**：QuerySpec/SelectionSpec/判别 union 仍按 ADR-MAP-06
  strict unknown-key fail-closed（`query/unknown-key`）；这是防“前端伪设计”
  的安全要求，不因 passthrough 放宽。
- v2 writer 无法保证 passthrough 时（legacy/未实现能力）必须拒绝写 v2，
  不得“先 strip 再保存”。
- `FieldSpec.unknownKeyPolicy: "reject" | "passthrough"` 由单一 field spec
  来源生成；不得前端/后端各写一份。
- 测试必须证明：v2 新字段经过旧/新 reader 往返不丢；旧后端 strip 路径被
  fixture 捕获并拒绝，而非“测试通过但字段消失”。

#### CH-CC1-04：受支持版本矩阵（发布门）

| 写者 \ 文档 | v1 文档 | v2 文档 |
|---|---|---|
| 旧 backend（无门） | 读/写旧字段（现状） | **不支持**；不得部署/回滚到该状态；fixture 必须让发布验证失败 |
| 旧 backend（backport 写者门） | 读/写 v1；不自动升级 | 只读或拒绝写；`CONTRACT_WRITER_TOO_OLD` |
| 新 backend + 旧 client | 读/写 v1；旧 client 不能创建 v2 | 旧 client 写拒绝；读可只读/拒绝；不得 strip |
| 新 backend + 新 client | 读；首次 v2 写显式升级并设 `minWriterContractVersion` | 读/写 v2；未知键 passthrough |
| 新 client + 旧 backend | 读/写 v1；握手禁止 v2 写 | 握手不通过；不打开写会话，只读/拒绝 |

### 2.3 受影响 DTO/字段/ADR 章节

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  `interfaceVersion` 1.87.0、`FeatureTreeEntry`（1199）、`SketchDto`（1437）、
  `FeatureOp`（1148）、`FeatureFormField`（1274）。
- `DocumentVersionGate`/`LubanDocumentVersion.paramsVersion`（现有文档级门）。
- `shared` `strict:false`（`INTERFACE-FREEZE-MATRIX.md` §3.2）；
  zod 16/21 strip（program §0.3）；X-11；`contract-freeze.json`。
- ADR-MAP-04 §2.6（cache key）、§5（迁移）；ADR-MAP-03 §5；
  四份 AIRR 的版本兼容矩阵与发布门。

### 2.4 迁移/向后兼容规则

1. v1 文档保持现状；不做批量升级。
2. 首次 v2 写在同一事务内设置 `contractVersion=2`、
   `minWriterContractVersion=2`；失败零写。
3. v2 文档的旧 reader 只读；旧 writer 拒绝写。
4. 不支持 passthrough 的 writer 不得写 v2；不得用“未知键会被忽略”作为兼容。
5. 回滚：关闭 v2 写开关；保留旧 reader；v2 文档只读；不删除 schema/字段；
   降级部署需 read-only 冻结并记录 Owner 例外。
6. X-11 必须在 Phase B 前关闭或续期（失效 2026-12-31）；不得以
   `strict:false` 继续充当运行时协议。

### 2.5 测试/负例夹具

- 六个 mixed-version 组合（§2.2 表）逐一有 fixture；每个断言：
  - 写被拒时零写、无 changeset/无部分字段；
  - 允许写时 v2 字段完整往返；
  - 冷开/undo/push 后字段仍在；
  - 旧 writer 不得通过 zod strip 路径“成功保存但丢字段”。
- unknown-key round-trip：在 params 信封、feature params、sketch params
  三处分别注入未来字段；读写后逐字保留。
- 负例：v2 文档被旧 backend 打开 → 发布验证必须在部署前失败；v2 文档被旧
  client 写 → `CONTRACT_WRITER_TOO_OLD`；未知高 `paramsVersion` → fail-closed。
- 现有 `doc-version-legacy.bim`/`doc-version-current.bim` 作为回归基线，
  另加 v2 夹具（公开仓只放可公开 fixture）。

### 2.6 发布门与关闭结论

- `LubanFeatureRpcInterface` 版本 bump + `contract-freeze.json` 配对；
- capability handshake + 写者门 + passthrough 实现与测试；
- 六个 mixed-version 夹具全绿；
- X-11 关闭或书面续期；部署/回滚检查禁止旧 build 写 v2；
- shared → backend → web 同批发布。
- **关闭**：**C**。CC-1 的“旧后端静默丢字段”路径被契约层禁止；实际关闭
  仍需实现与上述夹具，但不再有待决设计选择。

---

## 3. N-1（High）：旧身份默认 `legacy-unresolved`

### 3.1 Finding 与证据

- 旧草图实体/约束是 per-sketch 局部 `id:number`，前端 `max(id)+1`；删除最高
  ID 后会复用（`SketchCreateTool` 已核验）。
- 旧 region 是面积降序数组下标；loop 新增/删除/重排后 index 可能指向另一个
  region；旧 feature refs 没有 signature/regionId 可校验。
- 因此“当前实体集中 localId 唯一”不能证明它还是当年那个实体；按此迁移会
  制造新的 silent retarget，与 ADR-MAP-03 §5 的 fail-closed 冲突。

### 3.2 决策

#### CH-N1-01：迁移判定树（默认拒绝）

```text
classifyLegacyRef(ref, doc):
  evidence = findVerifiableProvenance(ref)
    // 允许的 evidence：
    //  - OpLog/history：记录 ref 创建时的目标与之后无破坏性编辑
    //  - stableId：ref 目标已有持久 stableId 记录
    //  - regionId：K1/后端已持久 regionId + signature
    //  - bodyEckey/topologyNodeEntity：唯一命名记录 + 同 output revision id-map
  if evidence == none:
      return legacy-unresolved
  if !preMigrationHashOrRevisionMatches(doc, evidence.revision):
      return legacy-unresolved
  if destructiveEditSince(evidence.revision, ref.kind):
      return legacy-unresolved
  candidates = resolveUniqueUnderEvidence(ref, evidence)
  if candidates.length == 1: return mapped
  if candidates.length > 1:  return ambiguous
  return missing
```

- **默认结果**：`legacy-unresolved` + 要求重选；不得自动选择、不得“当前唯一
  即映射”、不得用面积/下标/最近点/重心兜底。
- **两个必要条件（AND）**：
  1. 可验证 provenance（OpLog/history/stableId/regionId/命名记录）；
  2. 迁移前 hash/revision 证明自引用创建以来没有破坏性编辑。
  缺任一即 unresolved。
- “破坏性编辑”对草图至少包括：删除/新增实体、删除/新增/重排 loop、
  改变导致 region 提取结果变化的几何/约束、split/merge、trim/extend。
- **region 面积下标**：即使 `sketchRevision` 未变，也必须存在
  `regionId` 或可校验的 `RegionSignature`；仅 area index 不构成 evidence。
- **cross-sketch**：必须带 `sketchId` + 源 `sketchRevision`；不得在全局按
  localId 搜索。
- **split/merge**：只按显式 lineage；无 lineage 的多后继 → `ambiguous`，
  不得选最大/最近/第一个。
- **feature**：`FeatureTreeEntry.stableId` 只有在唯一映射到
  `FeatureInstanceId` 记录时才可作为 evidence；缺失 `stableId` 且无
  FederationGuid/OpLog 证据 → `legacy-unresolved`，不得回退 `id`。

#### CH-N1-02：迁移记录与输出

- `LegacyNameMapping` 必须记录：
  `legacyKind`、`legacyKey`、`sketchId`、`sketchRevision`、
  `paramsVersion`、`preMigrationHash`（或 `preMigrationRevision`）、
  `extractorVersion`（region）、`resolution`（`unique|ambiguous|missing|
  unsupported`）、`evidenceHash`、`migrationId`、`createdAt`。
- 迁移输出状态只有：`mapped` / `ambiguous` / `missing` / `unsupported`；
  只有 `mapped` 写 v2 ref；其余保留 legacy 只读并要求重选。
- 迁移报告逐引用列出：legacyKey、目标 ID（仅 mapped）、原因、候选（
  仅诊断）、需要用户动作。
- 不做批量改写；lazy migration 与显式迁移都必须逐引用可回放。

#### CH-N1-03：不进入用户 undo / 不改变旧文档

- 迁移/重建不进入用户 undo 栈；迁移失败零写；旧文档保留原字段。
- 破坏性 remap/拒绝/迁移报告写入审计/OpLog；真实 actor 归因。
- 回滚：保留 legacy reader；迁移产物只读；不删除旧字段；不做 schema downgrade。

### 3.3 受影响 DTO/字段/ADR 章节

- `AIRR-AG1-NAMING-2026-12-06.md` §1.2 N7、§5“schema/params 变化与迁移”、
  §9.1(2)。
- ADR-MAP-03 §2.4（四态）、§2.5（Region）、§5（迁移与回滚）。
- `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md` §2.13.1（legacy 表）、
  §2.13.2（dual-read 状态机）。
- shared：旧 `SketchEntityDto`/`SketchConstraintDto` 数字 refs、
  `SketchRegionDto.area`、`FeatureTreeEntry.stableId?`/`id`。
- `LegacyNameMapping`/`LegacyMigrationRequest`/`MigrationReport`（设计包 §3.7）。

### 3.4 测试/负例夹具

| 夹具 | 期望 |
|---|---|
| 删除最高 localId 后新建同 localId 实体，旧 ref 仍指向该 localId | `legacy-unresolved`，不得按“当前唯一”映射 |
| 草图中插入/删除 loop 使 area 下标顺序翻转 | `legacy-unresolved`；无 area/index fallback |
| split/merge 无显式 lineage | `ambiguous`，不得选最大/最近/第一个 |
| 两个草图使用相同 localId，旧 ref 未带 sketchId/revision | `legacy-unresolved` |
| 旧 feature 无 `stableId`、无 FederationGuid/OpLog | `legacy-unresolved`，不得回退 `id` |
| 有 OpLog 证明 ref 创建 + 之后无破坏性编辑 + hash 匹配 | `mapped` |
| K1 `regionId` + signature + revision 匹配且无破坏性编辑 | `mapped` |
| `preMigrationHash` 缺失或与当前不符 | `legacy-unresolved` |
| 迁移失败/部分失败 | 零写；旧文档只读；报告可回放 |

- 这些夹具同时进入 StandaloneDb 与真栈；参考 harness identity 20 案只是设计输入，
  不是产品证据。

### 3.5 发布门与关闭结论

- 迁移分类器实现必须证明**不存在**“当前唯一 ID”代码路径（代码审查 + 负例）；
- 全部负例 fixture 通过；`0 silent retarget`；
- migration dry-run/report 可回放；回滚演练通过；
- NAMING AIRR N7/§5 与 ADR-MAP-03 §5 的批准条件引用本决策。
- **关闭**：**C**。默认 fail-closed 与证据规则已明确；实现测试仍需通过发布门。

---

## 4. N-2（High）：MS 是唯一持久 ID 权威；GS 只返回 provenance/id-map

### 4.1 Finding 与证据

- ADR-MAP-02 §2.2 把 `topologyIdMaps` 与 `entityProvenance` 定为 GS 硬交付，
  并依赖 WP-04/04A 身份服务先行。
- NAMING AIRR §3/§4 只说“命名服务统一分配 ID”，没有说明 `OutputRef`/
  `BodyId`/`FeatureInstanceId` 是 MS、GS 还是交接点分配，也没有说明 GS 的
  id-map 如何与命名服务对账。
- 风险：MS 与 GS 各形成身份权威，pattern/mirror 实例/body 身份不一致，
  违反 P0-01/P1-01，或需重写 AG1 身份层。

### 4.2 决策

#### CH-N2-01：权威矩阵

| 动作 | MS（唯一可写） | GS（纯函数） | UI/viewer |
|---|---|---|---|
| 分配 `StableId`/`BodyId`/`PartId`/`FeatureInstanceId`/`RegionId`/`OutputRef` | **唯一** | **禁止** | 禁止 |
| 分配 `GeometryOpId`（op-local，非持久设计 ID） | 可校验 | 可生成（OpPlan 内） | 禁止 |
| 生成 `entityProvenance`（created/modified/consumed/splitSide/instanceName） | 消费/校验 | **返回候选** | 禁止 |
| 生成 per-output `topologyIdMaps` | 消费/绑定 | **返回候选**（kernel 写出后） | 禁止 |
| 写 `NamingLedger`/`DocumentIdentity`/tombs/lineage | **唯一** | 禁止（无 briefcase/ledger） | 禁止 |
| 分配 `OutputRef.outputRevision` | **唯一** | 只读回显 | 禁止 |
| 文档锚点解析 | **唯一** | 禁止回调 MS | 禁止 |
| op-local 查询求值 | 禁止（看不到计划内新实体） | **唯一** | 禁止 |
| 持久引用写入 params/QuerySpec | **唯一**，写回事务内 | 禁止 | capture 只发 seed |

- **MS 命名服务是唯一持久 ID 分配者**；GS 的任何 id-map 条目都只是
  **候选映射**，必须由 MS 在写回事务内绑定到已分配/已存在的持久 ID。
- GS 不得返回可用于持久引用的 stable ID；只返回
  `persistentId`（拓扑 opaque 候选）+ `localKey`/provenance。
- UI/Agent 不得生成/猜测 ID；只提交 `localKey` + kind。

#### CH-N2-02：`EvalRequest`/`ArtifactManifest` 交接字段

`EvalRequest`（在 ADR-MAP-02 §2.2 基础上补充）：

```ts
interface EvalRequest {
  // ...token/command/config/queryResolutionDigest/resolvedAnchorBindings...
  namingContext: {
    documentToken: string;
    workspaceId: string;
    reservedLocalKeys: string[];       // MS 预分配的请求内键，不是身份
    inputIds: PersistentRef[];         // 已存在的持久 ID（只读）
  };
  topologyIdMaps: Array<{
    artifactId: string;
    outputRef: OutputRef;
    idMapVersion: number;
    entries: Array<{
      persistentId: string;            // 拓扑候选，不是持久设计 ID
      topologyKind: "face" | "edge" | "vertex";
      localKey?: string;
    }>;
  }>;
}
```

`ArtifactManifest`（GS → MS）：

```ts
interface ArtifactManifest {
  // ...echo token/command/config/queryResolutionDigest...
  entityProvenance: Array<{
    localKey: string;
    kind: "body" | "part" | "output" | "featureInstance" | "topology";
    change: "created" | "modified" | "consumed";
    creatorGeometryOpId: string;
    splitSide?: "front" | "back";
    instanceName?: string;
    sourceStableId?: string;           // 仅 import/remap provenance
    topology?: {
      topologyKind: "face" | "edge" | "vertex";
      persistentId: string;
    };
  }>;
  topologyIdMaps: Array<{
    outputRef: OutputRef;              // 逻辑输出回显；revision 以 MS 写回为准
    artifactLocator: string;
    idMapVersion: number;
    entries: Array<{
      persistentId: string;
      topologyKind: "face" | "edge" | "vertex";
    }>;
  }>;
  outputArtifacts: Array<{
    locator: string;
    portId: string;
    outputKind: OutputKind;
    // 不返回持久 BodyId/FeatureInstanceId；由 MS 分配
  }>;
}
```

#### CH-N2-03：写回算法

```text
writeback(manifest, request):
  verify token/config/command/digest/lease
  for each provenance entry:
     validate localKey/kind/change
     allocate or reuse persistent ID via NamingService (MS only)
     validate split/merge lineage; no multi-successor silently
  for each topologyIdMap entry:
     require outputRef corresponds to a created/modified output
     require body/output binding; duplicate persistentId -> reject
     bind topology persistentId to MS-issued BodyId/OutputRef
  assign outputRevision (MS, monotonic per logical output)
  write BIS params/ledger/artifacts in same transaction/operation group
  if any check fails -> reject manifest, zero write
```

- `entityProvenance` 中 `created` 的 body/part/feature instance 必须由 MS
  命名服务分配；GS 返回的 `localKey` 只用于请求内对号。
- `topologyIdMaps` 缺失/不完整/重复/指向未知 body/output → 零写。
- `outputRevision` 是 MS 的逻辑 revision；GS 回显不匹配时以 MS 为准并拒绝
  旧 manifest。

#### CH-N2-04：契约级交接验收（AG1/AG3）

- AG1 只要求契约与 MS 命名服务边界；AG3 GS 接入前必须有：
  - `EvalRequest`/`ArtifactManifest` 的 transport-agnostic conformance；
  - “同一 op 序列，in-MS 参考路径与 GS 路径产生同一持久 ID 分配”的
    双跑测试；
  - pattern/mirror reapply、split/merge、copy/fork/import、body consume；
  - missing/duplicate id-map、provenance 指向未知 body、stale token 全负例；
  - 结构证据：GS 进程没有 ledger 写权限、没有持久 ID 分配 API、无 MS 回调。
- 若未来 GS 远程化，协议 transport 可变，权威矩阵不变。

### 4.3 受影响 DTO/字段/ADR 章节

- ADR-MAP-02 §2.1（进程角色）、§2.2（`EvalRequest`/`ArtifactManifest`）、
  §2.3（artifact）、§6（验收）。
- ADR-MAP-03 §2.3（ID 分配）、§2.2（身份域）。
- NAMING AIRR §2 能力表、§3“输出/实例身份”、§4 跨仓影响。
- `AG1-IMPL-DESIGN-SKETCH-QUERY` §4.1–§4.4（MS/GS/Slvs 角色与数据流）。
- `NamingService`/`NamingTxn`/`AllocateRequest`（设计包 §3.6–§3.7）。

### 4.4 迁移/向后兼容规则

- 首实现为 in-MS 模块（ADR-MAP-02 §5 第一步），同接口；GS 进程池只是 transport
  变化，不得改变权威。
- 现有产品路径没有 GS ID 分配；不迁移历史 ID；不建立第二个 ledger。
- 回滚：关闭 GS，回到 in-MS 求值；已分配 ID 不变；GS 缓存全部可丢弃。

### 4.5 测试/负例夹具

- MS 分配/GS 提交同一 `localKey` 两次 → 幂等返回同一 ID（若 opId 可用），
  否则同一 operation group 内原子；不得重复分配。
- GS 返回重复 `topologyIdMaps` 条目 → `ambiguous`/零写。
- GS 返回未知 body/output 的 provenance → 零写。
- GS 尝试返回 stable ID/BodyId → 契约拒收（schema 不允许）。
- pattern/mirror 实例 ID 由 MS 分配；`instanceIndex` 不参与身份。
- split/merge lineage 由 GS provenance 描述、MS 校验；多后继无收敛 → 零写。
- copy/fork/import 映射由 MS 生成；GS 不跨文档解析。

### 4.6 发布门与关闭结论

- AIRR NAMING / ADR-MAP-02 §2.2 的实现附录明确权威矩阵与交接字段；
- AG1 契约测试 + AG3 conformance/双跑；
- GS 无持久 ID API/无 ledger 的结构与运行证据；
- 失败零写、审计/回执。
- **关闭**：**C**（AG1 契约层）；AG3 交接为 **C-Cond**，以 GS 实现与
  conformance 通过为条件。

---

## 5. P-1（High）：`Any` 只读透传、永不数值

### 5.1 Finding 与证据

- `VariableType = "length" | "angle" | "number" | "any"`（shared 第 1134 行）。
- web `feature-expression-field.ts` 的 `LENGTH_FIELD_VARIABLE_TYPES`/
  `ANGLE_FIELD_VARIABLE_TYPES` 含 `"any"`，即 Any 被当作可接受数值类型门。
- ADR-MAP-04 §2.4 要求 Any 暂 `unsupported/needs-review` 并 fail-closed；
  AIRR PARAMS §9.1(1) 仍把它列为待决。

### 5.2 决策

#### CH-P1-01：语义

- `type:"any"` 是**不透明非数值值**；参数代数/表达式求值器**永不**把它当
  number/quantity 求值，也永不回退 0/默认值。
- 允许的**只读透传**：
  - 旧 `VariableDto.type:"any"` 行可读、可显示、可原样往返；
  - 不参与数值表达式、不参与尺寸/特征数值字段、不参与 solver 输入；
  - 可保留在 legacy 变量表/旧 params 中，不自动删除、不自动改写。
- **新写**：v2 数字上下文拒绝新 authored `type:"any"`；若未来需要非数值
  FeatureScript 值模型，必须另立 ADR 定义 typed Any；在此之前没有“新 Any 写路径”。

#### CH-P1-02：求值与字段行为

| 场景 | 行为 |
|---|---|
| 表达式引用 Any 变量 | `ok:false`，`code:"unsupportedType"`，`detail:{kind:"anyNotNumeric", variable}`；零写 |
| 数值字段输入/绑定 Any | 同上；字段显示错误；不得物化 0 |
| 旧文档含 Any 变量 | 文档可打开；Any 行只读；依赖 Any 的 feature/字段 fail-closed，其余不受影响 |
| 旧 `updateVariables` 写 Any 行 | 作为 legacy 行保留；不参与求值；不升级为 v2 数值 |
| 新 v2 写 `type:"any"` | 拒绝 `unsupportedType`；不得静默转 string/number |
| UI 类型门 | 移除 `"any"` 出 `LENGTH_FIELD_VARIABLE_TYPES`/`ANGLE_FIELD_VARIABLE_TYPES`；显示只读/不支持提示 |

- 稳定错误标识：`unsupportedType` + `detail.kind="anyNotNumeric"`（locale-neutral）；
  UI 必须按 code/detail 本地化，不得依赖 message 文本。
- 不把 Any 映射为 `ParamValue.kind:"string"`；不把 Any 当 query/reference。

### 5.3 受影响 DTO/字段/ADR 章节

- ADR-MAP-04 §2.4（变量与 Any）、§2.3（错误不吞）、§5（迁移）。
- `AIRR-AG1-PARAMS-2026-12-06.md` §7 known-red、§9.1(1)。
- shared `VariableType`（1134）、`VariableDto`（1140）、`ParamErrorCode`/
  `EvalErrorDetail`（设计包 §4.4）。
- `luban-cad/apps/web/src/modules/part-studio/internal/feature-expression-field.ts`。
- `AG1-IMPL-DESIGN-NAMING-PARAMS` §4.5/§4.10.2。

### 5.4 迁移/向后兼容规则

- 旧 Any 行保持只读；迁移报告标记 `unsupported/any`；不删除。
- 用户可将 Any 显式改为 length/angle/number（新写 v2），但必须显式操作；
  不得自动猜类型。
- 旧文档不因 Any 整库拒绝；只有依赖 Any 的求值/写路径 fail-closed。
- 回滚：v1 变量表仍可读；已转换的 v2 行只读/可再编辑；不声称 Any 可求值。

### 5.5 测试/负例夹具

- Any 在数值表达式/尺寸字段/特征数值字段 → `unsupportedType`，无 value。
- Any 变量只读往返；显示不崩；不得被序列化成 number。
- 旧文档含 Any + 正常数值变量：正常变量仍可用，Any 依赖失败。
- 新 v2 写 Any → 拒绝；web 类型门不再接受 Any。
- 迁移报告列出 Any unsupported；无自动类型猜测。

### 5.6 发布门与关闭结论

- Owner 在 AIRR PARAMS 批准记录或 ADR-MAP-04 解释附录中确认“只读透传、
  永不数值”为 Phase B 行为；
- shared/web/backend 的类型门与错误码同批；
- 旧 Any fixture + 负例通过。
- **关闭**：**C-Cond**。一旦 Owner 记录该选择即关闭；之前保持 open（不得由
  实现默认二选一）。

---

## 6. P-2（High）：持久表达式形态与 v1/v2 reader

### 6.1 Finding 与证据

- AIRR PARAMS P3/P8 要求表达式文本与 `EvalResult` 分离、cache key 含表达式
  解析结果；但未定义持久化是文本还是 AST、AST wire schema/版本、canonical
  序列化、旧纯算术的 v1/v2 判别。
- 设计包 §4.3 已提出 `ExprWithUnits { text, parserVersion, sourceHash,
  expectedDimension, defaultUnit, ast? }`（文本持久、AST 派生）与 v1/v2
  reader，但未被 AIRR 引用/批准。

### 6.2 决策

#### CH-P2-01：持久形态

```ts
interface ExprWithUnits {
  /** 设计意图原文；持久事实 */
  text: string;
  /** 1 = legacy 纯算术（+ - * /、括号、一元、#var；固定 mm/deg 语义）
   *  2 = v2（单位/函数/幂/%/单位后缀/三角以度） */
  parserVersion: 1 | 2;
  /** sha256(UTF-8(text))；检测文本变化；不参与语义解析 */
  sourceHash: string;
  /** 字段期望量纲；求值结果必须匹配 */
  expectedDimension: Dimension;
  /** 字段默认单位；仅字段边界裸数字/无量纲结果解释，不强制每个字面量 */
  defaultUnit?: string;
  /** 派生 AST；可省略、可缓存；不得作为事实源 */
  ast?: ExprAst;
}
```

- `ParamValue.kind:"expression"` 持久 `expr`（上述）与 `result`（`EvalResult`
  派生快照）；`result.ok:false` 是合法持久状态，不得回退 0。
- **AST 派生**：reader 必须从 `text` + `parserVersion` 重新解析/校验 AST；
  持久 `ast` 仅作缓存：
  - `ast` 缺失 → 重新解析；
  - `ast` 存在但 `sourceHash`/`parserVersion` 不匹配或 AST 与重算不一致 →
    忽略持久 AST 并按 text 重算；若无法重算则 fail-closed；
  - 任何身份/digest/cache key 不得以 AST 对象为唯一依据。
- 旧 `*Expression?` 纯数字/纯算术载荷保留；新 v2 写必须带完整
  `ExprWithUnits`。

#### CH-P2-02：canonical digest

```text
sourceHash      = "sha256:" + hex(SHA256(UTF8(text)))       // 精确文本字节
exprDigest      = "sha256:" + hex(SHA256(canonicalJson({
                    text, parserVersion, expectedDimension, defaultUnit
                  })))                                       // 键排序、无 undefined
astDigest       = "sha256:" + hex(SHA256(canonicalJson(ast)))  // 仅缓存校验
EvalResult.revision = sha256(canonicalJson(evalKeyComponents)) // 不含 AST
```

- `canonicalJson`：对象键排序、`undefined` 省略、数组保序、数字有限、无
  locale/平台相关格式化。
- `expressionDigest`（= `exprDigest`）进入 `EvalKey.expressionDigest`；
  `variableResolutionDigest`/`queryResolutionDigest` 分字段，不合并。
- AST 变化但 text/parserVersion 不变 → 必须由同一 parser 重算得到同一 AST；
  否则视为损坏，fail-closed（`invalidSnapshot`/`explicitRevisionRequired`）。
- `EvalResult.revision` 必须与 key 的 revision 一致；否则 `validity:"stale"`，
  显式重算，不得复用旧结果。

#### CH-P2-03：v1/v2 reader 判别

| 输入 | reader | 行为 |
|---|---|---|
| 缺 `parserVersion` | v1 | 旧纯算术；固定字段默认单位（length=mm、angle=deg） |
| `parserVersion:1` | v1 | 只支持 `+ - * /`、括号、一元、`#var`；`%`/函数/单位后缀是语法错误；不得被 v2 重新解释 |
| `parserVersion:2` | v2 | 单位/函数/幂/`%`/三角以度；字段边界默认单位 |
| `parserVersion>2` | 拒绝 | `PARAMS_VERSION_UNSUPPORTED`/`unsupportedType`，零写 |

- `text` 是不可变设计意图；读取/编辑不得静默改写文本。
- 显式 v1→v2 迁移只有在：字段默认单位/量纲已知、v2 可解析、结果与 v1 在
  容差内一致；否则保持 v1 只读并登记 migration warning。
- 旧变量引用 `#var` 语义在 v1 reader 下保持；v2 变量引用使用同一名称文法。

### 6.3 受影响 DTO/字段/ADR 章节

- ADR-MAP-04 §2.1（ParamValue）、§2.3（表达式）、§2.6（cache/eval key）、
  §5（迁移）。
- AIRR PARAMS P3/P8、§9.1(3)。
- shared `expressions/expression-evaluator.ts`（v1 保留）、新增 v2 模块；
  `ExprWithUnits`/`EvalResult`/`EvalKey`（设计包 §4.3–§4.4/§4.9）。
- `AG1-IMPL-DESIGN-NAMING-PARAMS` §4.3/§4.9/§4.10.1。

### 6.4 迁移/向后兼容规则

1. 旧 `expression` 字符串 + 物化数值 → `ExprWithUnits{text, parserVersion:1,
   sourceHash, expectedDimension, defaultUnit}` + `EvalResult` 快照；
2. 不静默把 v1 文本交给 v2 parser；v1 中的 `%` 仍是语法错误，而不是取模；
3. 显式迁移写报告；失败保留 v1 只读；
4. 不批量改写旧文档；不做 schema downgrade；
5. 回滚保留 v1 reader；关闭 v2 写；已写 v2 表达式只读。

### 6.5 测试/负例夹具

- 文本/`parserVersion`/`sourceHash`/`expectedDimension`/`defaultUnit` 往返；
- AST 缺失/存在/被篡改：以 text 重算为准；篡改不得改变结果；
- v1 `3 + 2`、`#var`、角度语义；v1 `%` 语法错误；不得被 v2 重解释；
- v2 `sin(30)=0.5`、单位后缀、`^`、`%`、科学计数；
- 未知 `parserVersion` → fail-closed；
- `sourceHash` 变化 → 新 digest/key；`expressionDigest` 跨 JS 引擎/机器稳定；
- 失败表达式 `ok:false` 无 value；不得 0 回退；
- 旧表达式字段只读/迁移报告。

### 6.6 发布门与关闭结论

- AIRR PARAMS 或经 Owner 批准的契约 annex 明确采纳本形态（设计包 §4.3 转正）；
- golden digest 向量（固定输入/固定 hash）进 shared 测试；
- v1/v2 reader 与旧 fixture 通过；
- cache key 稳定性测试；
- `interfaceVersion` bump + 配对发布。
- **关闭**：**C-Cond**。设计包已给出方向；需 Owner 将其纳入 AIRR/契约后关闭。

---

## 7. S-1（High）：drag session RPC/schema/迁移必须先有 ADR

### 7.1 Finding 与证据

- AIRR SKETCH 文首写“是否需要 ADR：**不需要新增**”，但 §4 范围包含新
  drag session RPC、新 `SketchDefinition`/`SketchOutput` params 形态、旧
  5 实体/19 约束文档迁移。
- P0-04 规定新 RPC、schema 变更、数据迁移必须 ADR；
  `INTERFACE-FREEZE-MATRIX.md` 对 `LubanCAD schema / params` 要求
  “ADR + 迁移 + 旧数据 fixture”。
- 因此 AIRR 的“不需要新增”与 P0-04/冻结矩阵直接冲突。

### 7.2 决策

#### CH-S1-01：ADR 结论替换

- **删除**“不需要新增 ADR”的表述；改为：
  > 草图拖动会话、`SketchDefinition`/`SketchOutput`/paramsVersion、旧文档迁移
  > 与新 RPC 需要**实现级 ADR**（新立）或**Owner 批准的 ADR-MAP-05 附录**，
  > 且必须在 Phase B 前完成；本 AIRR 不构成该 ADR。
- ADR/附录必须覆盖的范围（至少）：
  1. 新 RPC/DTO：`startSketchDrag`、`solveSketchDragFrame`、
     `cancelSketchDrag`、`commitSketchDrag`（或 `FeatureOp.commitSketchDrag`）、
     `acceptSketchDimensionAsDriven`（若新增）、`getSketchV2`/`solveSketchPreview`
     （若启用）；
  2. 新 schema/params：`SketchDefinition`、13 实体/顶点/约束、`SketchSolveResult`、
     `SketchOutput`、solver-neutral IR wire schema、`paramsVersion=2`；
  3. 旧 5 实体/19 约束迁移、nearest-point 一次性重放、region/external refs 迁移；
  4. 事务/undo：drag commit 的最小设计 delta、一次 undo group、X-05 退出计划；
  5. 命令信封依赖：若使用 `opId/baseRevision/idempotency`，登记 AG4/WP-10 依赖；
  6. 求解会话生命周期/取消/配额（与 S-4 一并）；
  7. `interfaceVersion` bump、`contract-freeze.json`、shared → backend → web
     配对发布与回滚；
  8. StandaloneDb + 真栈 e2e + 旧 fixture + 失败注入计划。
- ADR/附录批准前：不得写产品代码、不得新增 drag RPC/schema、不得迁移旧文档；
  只允许契约草案、fixture 和参考模型（当前状态）。

### 7.3 受影响 DTO/字段/ADR 章节

- `AIRR-AG1-SKETCH-2026-12-06.md` 文首 ADR 结论、§4 跨仓影响、§9 评审结论。
- ADR-MAP-05 §2.3（IR）、§2.4（结果/输出）、§2.5（拖动）；
  ADR-MAP-02 §2.1（Slvs worker）；ADR-MAP-04 §2.6（cache key）。
- `INTERFACE-FREEZE-MATRIX.md` §2 `LubanFeatureRpcInterface` 与
  `LubanCAD schema / params` 行、§5 冻结验收规则。
- `DEVELOPMENT-RULES.md` P0-04、P0-05、P0-10、§4 AIRR 强制流程、§5 例外。

### 7.4 迁移/向后兼容规则（由 ADR 定义，当前约束）

- 在 ADR 批准前不产生迁移；现有 1.0.2/1.0.3 文档保持现状只读。
- ADR 必须给出 schema/params 版本、旧数据 fixture、回滚/写冻结方案；
  不得以“AIRR 已覆盖”替代。
- 若采用 ADR-MAP-05 附录路径，附录必须由 Owner 书面批准并在
  `INTERFACE-FREEZE-MATRIX.md`/`contract-freeze.json` 同 PR 登记。

### 7.5 测试/发布门与关闭结论

- 发布门：ADR/附录批准记录 + 接口冻结 + 迁移/回滚计划 + 真栈测试计划；
- 未满足前 Phase B 不得启动；
- **关闭**：**C**。S-1 的治理矛盾已消除：AIRR 必须依赖 ADR/附录，而不是声称
  不需要；但 ADR 本身仍需编写/批准（不属于本备忘录）。

---

## 8. S-2（High）：旧 solved 坐标只读派生；新设计 params 不含 solved

### 8.1 Finding 与证据

- AIRR SKETCH §1.1 说当前“求解坐标写回 `Sketch.params`”；新模型要求设计定义
  进 `SketchDefinition`、求解结果进 `SketchSolveResult`/`SketchOutput`。
- 旧 params 没有标记哪些坐标是用户输入、哪些是 solver 写回；同一 `x/y` 字段
  被两者共用，迁移时无法区分。
- `SketchSolveStateDto.status="ok"` 可与 `dof>0` 并存（fixture 已核验），
  会掩盖欠定。

### 8.2 决策

#### CH-S2-01：旧 params 读取语义

- 旧 `Sketch.params`（paramsVersion 1）的几何数值整体归类为
  **`legacySolvedSnapshot`**：
  - 它是用户当时看到的结果快照，**不追溯区分 authored/solved**；
  - 只读；不得当作新 `SketchDefinition` 的权威设计事实；
  - 不得把其中任何坐标标记为“用户设计值”。
- 旧 `SketchSolveStateDto` 映射：
  - `status="ok"` 且 `dof===0` 且残差合格 → `solved`；
  - `status="ok"` 且 `dof>0` → `underConstrained`（不得保持 ok）；
  - `conflicting` → `overConstrained`；`failed` → `failed`；
  - `ok:true` 不得掩盖 under/over/failed。

#### CH-S2-02：新设计 params 只含设计事实

```ts
interface SketchDefinitionV2 {
  sketchId: SketchId;
  paramsVersion: 2;
  plane: SketchPlaneRef;          // 持久引用 + resolvedFrame 快照
  unitSystem: { length: "mm"; angle: "rad" };
  entities: SketchEntityV2[];     // 名义参数/exprParams；无 solved 坐标
  vertices: SketchVertexV2[];     // 设计位置/role；无 solved 写回
  constraints: SketchConstraintV2[];
  externalRefs: SketchExternalReferenceV2[];
  origin: { featureId: FeatureInstanceId; createdByOpId?: string };
}
```

- 新写只持久设计记录；`SketchSolveResult`/`SketchOutput`/solved-cache 是
  派生 artifact，带 `sketchRevision`/`designHash`/`solver`/`tolerance`/`seed`。
- 新写路径**不得**把 solved 坐标写回 `SketchDefinition` 或 `Sketch.params`；
  `SketchOutput.vertices[].solvedPosition` 只存在于派生输出。
- 拖动 commit 只写用户显式拖动的自由 DOF 最小设计 delta + 分支 seed；
  非拖动实体的 solved 结果不写设计 params（设计包 §2.5.2）。

#### CH-S2-03：迁移映射与 drop 规则

| 旧事实 | 新契约 | 规则 |
|---|---|---|
| `Sketch.params` 实体数值（x/y/radius/角度） | `SketchEntityV2` 名义字段 | 仅在 N-1 evidence 成立时迁移为 legacy snapshot；否则 `legacy-unresolved` |
| solved 写回坐标（与设计共用字段） | 不进入 `SketchDefinitionV2` | 保留在旧 params 只读；不得复制到 v2 design params；可选一次性 `SketchSolveSeed` 派生 artifact，可重建 |
| `SketchSolveStateDto` | `SketchSolveResult` | `ok`+`dof>0` → under；`ok`+`dof=0` → solved；conflicting→over；failed→failed |
| `SketchRegionDto.area`/`outerEntityIds` | `RegionRef`/`SketchOutput.regions` | 按 N-1/Region 身份规则；无 area/index fallback |
| 旧 `solved`/`solve`/`__solved` 字段 | legacy 只读 | v2 writer 必须拒绝这些键（`sketch/invalid-envelope`/`legacySolvedField`） |

- **drop 规则**：显式迁移到 v2 后，v2 design params 不得包含任何 solved
  coordinate 字段；旧字段仅保留在 legacy 子对象/旧文档中用于双读和回滚，
  不得被 solver 当作权威初值（除一次性迁移 seed，且 seed 是可重建派生）。
- 迁移报告必须记录“该坐标来自 legacy snapshot，无法证明为 authored”；UI
  可提示。

### 8.3 受影响 DTO/字段/ADR 章节

- `AIRR-AG1-SKETCH-2026-12-06.md` §1.1、§5.1/§5.2、§9(6)。
- ADR-MAP-05 §2.1（域模型）、§2.4（result/output）、§2.5（拖动）、§5（迁移）。
- shared `SketchDto`、`SketchSolveStateDto`（1425）、`SketchEntityDto`；
  `SketchDefinition`/`SketchOutput`（设计包 §1.2/§1.8）。
- `AG1-IMPL-DESIGN-SKETCH-QUERY` §1.9.6、§2.5.2。

### 8.4 迁移/向后兼容规则

1. 旧文档默认只读；显式迁移才写 v2；
2. 旧 solved 坐标不进入 v2 design params；旧下游在迁移期可读旧值但不得当
   新事实；
3. 新 reader 双读 1/2；新 writer 只写 2；未知高版本 fail-closed；
4. 回滚：关闭 v2 写；旧 params/reader 保留；v2 记录只读；不做 schema downgrade；
5. 禁止把 v2 `SketchDefinition` 展开回旧 solved params 冒充等价回滚。

### 8.5 测试/负例夹具

- 旧草图经多次求解（坐标不可区分）→ 迁移报告标 legacy snapshot；不得声称
  authored；
- `SketchSolveStateDto.status="ok", dof=2` → underConstrained；
- v2 写含 `solved*`/`__solved`/`solve` 字段 → 拒绝零写；
- 旧 solved 坐标只读；新 `SketchOutput` 按 revision 暴露；
- 冷开/undo 后 designHash/sketchRevision 一致；
- 迁移失败/回滚夹具；无 area/index fallback。

### 8.6 发布门与关闭结论

- S-1 的实现级 ADR/附录批准；
- schema 明确排除 solved 字段；迁移报告/fixture；
- 真栈冷开/undo/迁移测试；
- **关闭**：**C-Cond**。规则已可实施；需 S-1 ADR/附录与迁移评审后关闭。

---

## 9. S-3（High）：五个契约空洞逐项裁决

### 9.1 image profile eligibility

**决策 CH-S3-01：默认不合格。**

- `image.profileEligible=false` 默认；profile 提取必须拒绝并返回
  `sketch/profile-image-not-eligible`；
- 不得用占位/近似轮廓/位图边界冒充 profile；
- 只有 Owner 依据规格明确授予 image profile 资格（新增 `imageProfileSpec`、
  asset/placement/阈值语义）后才可启用；启用需 ADR-MAP-05 附录或新 ADR；
- `imageId` 与 corner IDs 必须分开（NR-010 未裁决前不得冻结 image 字段）；
- 该默认是 fail-closed 的**已决行为**；“是否最终允许”仍待 Owner/规格。

### 9.2 conflict 状态

**决策 CH-S3-02：不新增 status；conflict = overConstrained + diagnostics。**

- `SketchSolveStatus` 固定为 `solved | underConstrained | overConstrained | failed`；
- 冲突表达为 `status:"overConstrained"` + `diagnostics`
  （`sketch/conflicting-constraints`/`sketch/redundant-constraint`/
  `sketch/duplicate-constraint`）+ `failedConstraintIds`/
  `redundantConstraintIds`/`conflictRank`；
- `ok:false`；`validity.valid=false`；不生成 `SketchOutput`；
- 若未来要独立 `"conflict"` status，必须修订 ADR-MAP-05 并统一所有消费者；
  本 Phase B 不引入。

### 9.3 under-constrained 输出可消费性

**决策 CH-S3-03：默认不可下游消费。**

- 定义：
  - `validity.valid` = 信封/数学有效（under 时可为 true）；
  - `validity.outputEligible` = 可被下游消费；
  - 下游谓词必须是 `validity.valid && validity.outputEligible`。
- `underConstrained` 默认 `outputEligible=false`：
  - 可显示/测量/诊断；
  - 不得进入特征求值、BOM、导出、装配、AI；
  - 返回 `sketch/solve-not-consumable`；
- `solved` → `outputEligible=true`；`overConstrained`/`failed` → false；
- `solveStatus` 必须原样暴露，UI 不得显示为“完全约束”；
- 若未来允许用户显式接受欠定输出，必须新增契约字段/ADR，不能默认放开。

### 9.4 Tolerance 适用性矩阵

**决策 CH-S3-04：按尺寸子族线性/角度分类；单线距离与弧长不适用。**

| 尺寸子族 | 量纲类 | Tolerance 适用 | 规则 |
|---|---|---|---|
| horizontal | length | 是 | 线性公差 |
| vertical | length | 是 | 线性公差 |
| minimumDistance（两实体） | length | 是 | 线性公差 |
| minimumDistance 的“单线距离”退化（单个 line/单实体，无第二对象） | length | **否** | `toleranceNotApplicable` |
| angle | angle | 是 | 角度公差 |
| diameter | length | 是 | 线性公差 |
| radius | length | 是 | 线性公差 |
| arcLength | length | **否** | `toleranceNotApplicable` |
| splinePoint | length | 是 | 点距线性公差 |
| sketchToPlane | length | 是 | 线性公差 |
| centerline | length | 是 | 线性公差 |

- 上表是本备忘录的**操作性定义**；“单线距离”按“单实体/无第二对象”判定；
  若 Owner/规格给出更精确的 Onshape 定义，按其调整适用集合，但不得把
  不适用项静默接受。
- 线性子族只接受 length `Quantity`；角度子族只接受 angle `Quantity`；
  量纲不符 → `toleranceSemanticsMismatch`/`invalidTolerance`；
- 未列/未知 dimensionKind → `unsupportedDimensionKind`；
- 适用性判定必须在字段/Tolerance 校验层，不得由实现静默剥离；
- 不适用项**拒收**并给结构化诊断，不得“接受但不使用”；
- `precision:"workspace"`：作为该尺寸 `Tolerance.precision` 的字面值持久；
  显示时由 workspace 设置解析；AG1 不建立全局 side table；不进入 solver/
  kernel/cache 的数值容差分量；
- `Tolerance` 仍只作建模/标注元数据；不得作为 solver/kernel 输入；
  `modelingToleranceDigest` 与 `solverLengthTolerance`/`solverAngleTolerance`/
  `kernelTolerance` 分字段。

### 9.5 reference 术语

**决策 CH-S3-05：统一为 externalRefs；禁止 `class:"reference"`。**

- 持久 `class` 只能是 `normal | construction | annotation`；
- 投影/导入来源用 `origin:"projected"|"imported"` + `externalRefId` /
  `externalRefs[]` 记录；“reference” 只允许作为 UI/投影的派生显示分类，
  不得持久化为 class；
- `SketchBindingRef` 用于草图内部约束/尺寸绑定；跨域查询/选择/外部引用只用
  `PersistentRef`；只允许单向转换，禁止双存（设计包 §1.1.2 OPEN-05 的方向）；
- 外部引用迁移：`SketchExternalReferenceDto` 的数字 `entityIds`/
  `localEntityId`/`LubanTopologyId` 只在 legacy；v2 用
  `source: QuerySpec|PersistentRef` + `sourceRevision`/`sourceConfig`/
  `resolutionState`/`entityToSource`；唯一映射才更新；否则 fail-closed；
- 不在本决策中扩展 `PersistentRef{kind:"sketchCurve"}`；若要扩展，归
  OPEN-05 Owner 决策，不得由实现默认。

### 9.6 受影响 DTO/字段/ADR 章节

- ADR-MAP-05 §2.1（class/profile）、§2.2（约束/尺寸）、§2.4（result/output）、
  §2.6（region/profile）。
- ADR-MAP-04 §2.5（Tolerance）、§2.6（cache key）。
- AIRR SKETCH A3/A5/A6/A9/A12、§9 待决；`AG1-HARNESS-FINDINGS-2026-12-06.md`
  §2 五项。
- shared `SketchEntityDto`/`SketchConstraintDto`/`SketchSolveStateDto`/
  `SketchRegionDto`/`SketchExternalReferenceDto`。

### 9.7 迁移/向后兼容规则

- 旧文档：image 默认不合格；under 输出只显示；conflict 旧 `ok` 映射到
  over/under；旧 reference 来源保留为 externalRefs provenance；旧无公差 =
  `type:"default"` 或 absent（不伪造 fit）；旧 `class:"reference"`（若有）
  迁移为 `origin` + externalRefs，找不到映射则 unresolved。
- 不批量改写；旧 reader 只读；未知高版本 fail-closed。
- drawing/PMI 共享 DTO 但不在 AG1 实现适用性扩展；后续 ADR 另定。

### 9.8 测试/负例夹具

| 空洞 | 正例 | 负例 |
|---|---|---|
| image | 默认拒绝；显式 spec（未来） | image profile 请求 → `profile-image-not-eligible`；不得占位 |
| conflict | over + diagnostics + rank | 不得出现 `status:"conflict"`；不得 `ok:true` |
| under | 显示/测量；`solveStatus=under` | 特征/BOM/导出消费 → `solve-not-consumable` |
| Tolerance | 线性/角度适用往返 | 单线距离/弧长携 Tolerance → `toleranceNotApplicable`；量纲不符拒收 |
| reference | class 三值 + externalRefs | `class:"reference"` 持久化 → 拒收；双存 SketchBindingRef+PersistentRef → 拒收 |

- 另加：text/image 边界、构造排除、Tolerance 不喂 solver/kernel、
  `precision:"workspace"` 显示解析。

### 9.9 发布门与关闭结论

- ADR-MAP-05 实现附录/勘误由 Owner 批准，逐项记录：
  image 默认拒绝（启用待 Owner/规格）、conflict 无新 status、under 默认不可
  消费、Tolerance 矩阵、reference 术语；
- 测试通过；下游消费阻断证据；旧 fixture；
- **关闭**：**C-Cond**。四个空洞（conflict/under/Tolerance/reference）在 Owner
  记录后关闭；image 的“默认 fail-closed”已决，但“是否允许”仍待 Owner/规格，
  不阻塞 fail-closed 实现。

---

## 10. Q-2（High）：`nodeId` 分配、不可变与 digest

### 10.1 Finding 与证据

- QUERY AIRR A7 要求每个 QuerySpec 节点有稳定版本化 `nodeId`/canonical path；
  MS 下发 `{queryHash,nodeId,refs,diagnostics}`；ADR-MAP-06 §2.5 把
  `resolvedAnchorBindings` 定为硬契约。
- 但未定义 `nodeId` 如何生成、reorder/编辑/序列化后是否不变、是否持久化在
  QuerySpec、canonical path 与 nodeId 的关系、queryHash 如何包含结构。
- 设计包 §3.2.2 只写“编译时分配并冻结回写 spec”，仍不完整，且与 preview
  零写可能冲突。

### 10.2 决策

#### CH-Q2-01：创建时分配、持久 opaque

- 新 QuerySpec 写路径使用 `queryVersion: 2`；每个节点（不仅 anchor 节点）
  必须有 `nodeId`。
- `nodeId` 格式：opaque 字符串（建议 `qnd_` + UUID/128-bit 随机 hex）；
  不携带路径、kind、数组下标、用户顺序或模型 ID。
- **分配时机**：QuerySpec 创建/accept 时由客户端/共享 builder 分配；
  compiler **只校验**，不得静默改写持久 params 来“补 nodeId”。
- preview/preflight 可使用 `preview:` 前缀的临时 nodeId，`previewOnly:true`；
  不得持久化/发给下游作为引用；commit 重新分配并写入。
- 旧 QuerySpec（无 nodeId）只允许：
  - 一次性显式迁移，分配并冻结 nodeId，写迁移报告；或
  - `legacy-unresolved`/`unsupported(legacy-nodeid)`；
  不得在每次读取时猜测/生成。

#### CH-Q2-02：不可变性

- `nodeId` 一经持久化：
  - reorder/编辑其他节点/序列化/冷开/undo/redo 后不变；
  - 插入/删除节点不重排既有 nodeId；
  - 数组位置/`canonicalPath` 变化不影响 nodeId；
  - copy/fork/import 到新 feature/document 时重新分配 nodeId（新 scope 新
    identity），并在同一操作内重写内部引用；不得跨 scope 复用 nodeId。
- `nodeId` 不是模型持久身份，不得进入 `PersistentRef`、不得作为输出身份。

#### CH-Q2-03：canonical path 派生

- `canonicalPath = parentPath + "/" + kind + "[" + ordinal + "]"`；
  `ordinal` 是当前子节点位置；仅用于诊断/UI/日志；
- canonical path 不持久化、不参与 `queryHash`/`queryResolutionDigest` 的
  identity；可出现在 diagnostics 文本中，但 digest 必须使用规范化结构而非
  路径字符串。
- reorder 后 path 变化是预期行为，不触发 nodeId 变化；binding 仍按 nodeId
  对号。

#### CH-Q2-04：hash/digest 与错误码

- `queryHashFor(spec)`：`sha256(stableStringify(canonicalize(spec)))`；
  `canonicalize` 包含 `queryVersion`、每个节点 `nodeId`、kind、字段与
  ordered 数组顺序；对象键排序、`undefined` 省略、数字有限。
- `ResolvedAnchorBinding`：
  - `queryHash` 必须是该锚点子树的 hash（含 nodeId 结构）；
  - `nodeId` 必须精确匹配一个锚点节点；
  - `refs` 是该节点的 refs，不是全树扁平集合；
  - `diagnostics` 规范化后进入 digest。
- `queryResolutionDigest = sha256(canonicalJson({
    queryHashes: sorted(queryHashes),
    bindings: sortedBy(queryHash,nodeId)(normalizedBindings)
  }))`。
- fail-closed 错误码：
  - `query/missing-node-id`（新写节点无 nodeId）；
  - `query/duplicate-node-id`（同一 QuerySpec 内重复）；
  - `query/missing-anchor-binding`/`query/duplicate-anchor-binding`/
    `query/anchor-query-hash-mismatch`（沿用设计包错误码）。
- `nodeId` 变化 → 新 queryHash/digest；同一 QuerySpec 的 reorder 若改变
  ordered 数组顺序，父节点 hash 变化是正确语义（顺序是设计意图），但
  nodeId 不变，binding 仍可对号。

#### CH-Q2-05：写入/编译规则

```text
compileQuerySpec(spec, ctx):
  validate queryVersion=2, nodeId presence/uniqueness, scope/revision
  canonicalPath = derive(node positions)        // 只诊断
  per-subtree queryHash
  domain/capability check
  output QueryPlan { planId, rootHash, nodes[], anchorNodes, orderedGroups }
  // 不写回持久 spec；preview 零写
```

- 新写若缺 nodeId：commit 前由创建路径补齐；compile 不补；无法补齐 → 拒绝。
- 旧 QuerySpec 迁移必须在同一事务内分配/冻结 nodeId，并记录迁移报告；
  不得每次读取重新生成。

### 10.3 受影响 DTO/字段/ADR 章节

- ADR-MAP-06 §2.5（`ResolvedAnchorBinding`/nodeId/canonical path）、§2.2
  （QuerySpec）、§5（迁移）。
- ADR-MAP-02 §2.2（`resolvedAnchorBindings`、`queryResolutionDigest`）。
- QUERY AIRR A7、§5.3（锚点绑定）、§5.4（digest）。
- 设计包 §3.1 `QueryNodeMeta`、§3.2.2 编译、§3.7 bindings。
- shared QuerySpec/`QueryNodeMeta`/`ResolvedAnchorBinding`/queryHash 工具。

### 10.4 迁移/向后兼容规则

- 旧无 nodeId QuerySpec：一次性迁移（显式报告）或 `legacy-unresolved`；
  不做“读取时自动生成”。
- v1 QuerySpec 只读；不能进入两层解析的混合树；AG1 文档锚点 resolver 可读
  literal/anchors 的 v1 迁移结果。
- copy/fork 重分配 nodeId 并重写内部引用；不跨文档复用。
- 回滚：保留旧 reader；v2 QuerySpec 只读；编译缓存可丢弃。

### 10.5 测试/负例夹具

- 新写缺 nodeId → `query/missing-node-id`；
- 重复 nodeId → `query/duplicate-node-id`；
- reorder operands：nodeId 不变、canonicalPath 变、binding 仍匹配、
  queryHash 按 ordered 顺序变化；
- 序列化/反序列化 round-trip：nodeId/结构稳定；
- 编辑兄弟节点：nodeId 不变；
- copy/fork：nodeId 重分配、无跨 scope 冲突；
- 两个 anchor 同 nodeId/重复 binding → fail-closed；
- digest：键序/诊断顺序规范化后稳定；缺 binding/hash 不匹配 → 零写；
- 旧无 nodeId → 迁移或 unresolved，不猜。

### 10.6 发布门与关闭结论

- QuerySpec/ResolvedAnchorBinding 契约测试 + digest golden vectors；
- shared schema 校验 + `queryVersion:2` 契约；
- AG1 文档锚点 resolver 测试；AG3 混合树双 op 验收（AG3 条件）；
- **关闭**：**C**。nodeId 生成/持久/不可变/canonical path/digest 规则已明确；
  AG3 runtime 仍需独立验收。

---

## 11. 共同发布门（所有 Critical/High 决策适用）

| Gate | 条件 | 关联 |
|---|---|---|
| G-01 Owner 记录 | 本备忘录中需解释已批准 ADR 的决策（Q-1、P-1、P-2、S-3、N-2）由 Owner 在 AIRR 批准记录/ADR 勘误/附录中书面记录；不得以本备忘录代签 | Q-1/P-1/P-2/S-3/N-2 |
| G-02 AIRR/ADR | 四份 AIRR Owner approved 2026-12-06（已满足）+ S-1 要求的实现级 ADR/附录批准（ADR-MAP-15 已批准；schema/迁移附录仍未完成） | 全部 |
| G-03 契约版本 | `LubanFeatureRpcInterface` bump、`contract-freeze.json`/冻结矩阵同 PR；shared → backend → web 配对；禁止单独 `--update` | Q-1/CC-1/P-2/Q-2 |
| G-04 mixed-version | 六个 old/new client×backend 夹具全绿；旧 writer 不 strip；未知键 passthrough | CC-1 |
| G-05 迁移 | N-1/S-2 迁移负例全绿；dry-run/report/回滚；0 silent retarget | N-1/Q-1/S-2 |
| G-06 身份权威 | MS 唯一分配；GS 只回 provenance/idMap；写回校验；无 GS ledger/持久 ID API | N-2 |
| G-07 表达式 | v1/v2 reader + golden digest + 旧表达式只读 fixture | P-2 |
| G-08 S-1 ADR | drag session/params/schema/migration 的 ADR/附录批准；否则不得写产品代码 | S-1/S-2 |
| G-09 例外 | X-11 关闭或书面续期；X-05 退出计划/HITL；X-08 GPL 仍 blocked；X-15 边界声明 | CC-1/S-1/S-2 |
| G-10 许可 | libslvs GPL-3.0-only 仅 SaaS 专用 worker；ACIS 仅授权范围；STEP/healing 未授权不接线；SBOM/许可清单同 PR | 全部（尤其 S-1） |
| G-11 证据 | 触碰 iModel/RPC/schema/事务的改动必须有 StandaloneDb + 真栈证据；jsdom-only 不宣称完成；harness PASS 不是产品证据 | 全部 |
| G-12 Gate 声明 | 不宣称 G0/G1/Stage 1/G2/G3 关闭、不宣称 AG1 完成或发布就绪 | 全部 |

---

## 12. 未关闭项（Medium/Low、许可与私有证据）

### 12.1 Medium/Low findings（本备忘录不关闭）

| Finding | 状态 | 说明 |
|---|---|---|
| CC-2 里程碑归属 | O | AIRR 验收 → AG/WP 矩阵未补；不影响本决策 |
| CC-3 例外到期 | O | X-05/X-11 2026-12-31、X-15 2027-03-31、X-08 blocked；Phase B 前续期/关闭 |
| CC-4 私有证据不可核验 | O | K1 regionId、solver 生产路径、zod 逐类型、D20 缓存、Onshape 规格副本需私有仓受控证据指针 |
| CC-5 版本列车 | O | 由 CCB 给统一版本列车；本备忘录不建议具体版本号（1.88.0 仅为占位） |
| N-3 tombstone/GC/规模 | O | 保留/压缩/GC、AT-12 预算未定 |
| N-4 BIS/EC schema 形态 | O | 设计包 §2.2/2.3 有草案，但需私有 schema ADR/ARB；本备忘录不冻结 |
| N-5 跨文档/version restore 范围 | O | AG1 只做同文档/当前 workspace；跨文档/版本 pin 归 AG2/WP-12A |
| N-6 feature stableId backfill | O | Q-1 要求 FeatureInstanceId 最终身份；backfill/1.0.2/1.0.3 夹具仍需 NAMING AIRR 条件 |
| N-7 引用错误 | O | “ADR-MAP-03 §1.2”应改为 §1 第 2 条；文档勘误 |
| P-3 变量 history 位置 | O | 旧变量表无 OpLog 时确定性位置仍未决；需 WP-06B/WP-08 |
| P-4 paramsVersion 作用域 | O | 设计包 §4.8 给出位置；AIRR 已 approved 2026-12-06，但本备忘录 CC-1 仅定写者门，schema 未冻结，仍需实现级评审 |
| P-5 Tolerance 适用性（完整 10 子族） | O（S-3 主要覆盖） | S-3 给出矩阵；仍需 Owner/规格冻结“单线距离”定义与 drawing/PMI/未来子族扩展 |
| P-6 core-quantity 打包 | O | shared 是否依赖 `@itwin/core-quantity`、link/build 顺序未定 |
| P-7 runner 状态陈述 | O | `run-params.mjs` 已存在；AIRR 证据边界文字需更新 |
| P-8 `propagation` 元数据 | O | P7 字段元数据清单遗漏 `propagation`；需补 |
| S-4 拖动配额/背压 | O | 并发/队列/配额/与 HTTP limiter 的关系未定 |
| S-5 A8/A10 依赖 X-05 | O | A8/A10 在 X-05 关闭前不得记 PASS；需 reversible op 或 HITL+审计 |
| S-6 runner 状态陈述 | O | `run-sketch.mjs` 已存在；AIRR 文字陈旧 |
| S-7 `RegionRef`/绑定表示重叠 | O | `RegionRef` 字段对齐 ADR-MAP-03；`SketchBindingRef`↔`PersistentRef` 由 S-3 给出方向，扩展 `sketchCurve` 仍待 OPEN-05 |
| S-8 auto-weld 描述 | O | 现有推断还有 point-on-line/point-on-circle；AIRR 描述需修正 |
| Q-3 legacy 类型名 | O | 当前 shared 无 `FaceRef`/`EdgeRef`；需按 `LubanTopologyId`/`FilletEdgeRef`/`SketchExternalReferenceDto` 重写迁移夹具 |
| Q-4 QuerySpec 复杂度/资源上限 | O | 深度/节点/结果/超时未定；安全/限流需补 |
| Q-5 diagnostics canonical 排序 | O | 设计包 §3.7 有 stableStringify 草案；diagnostics 内部排序/文本/code 省略仍需规范 |
| Q-6 前端候选过渡规则 | O | `sketch-use-candidates.ts` 仅显示/输入；需真栈负例证明不得持久化 |
| Q-7 resolver RPC ADR | O | 若 `resolveQuerySpec` 是新 RPC，需 P0-04 ADR；若复用 FeatureOp/内部 resolver 则需说明 |
| Q-8 `SketchExternalReferenceDto` 字段映射 | O | `id`/`options`/`construction`/projected marker 冗余字段未在 S-3 完全展开；迁移表需补 |

### 12.2 Owner/外部决策

- image profile 是否最终允许（默认 fail-closed 已决；启用需 Owner/规格）；
- text 字体/glyph 提供方、image 资产管线；
- 旧变量表无 OpLog 时的 historyPosition 规则；
- FeatureOp `opId/baseRevision/idempotency` 的 AG4/WP-10 时点；
- 拖动 p95、求解 deadline、并发/配额（S-4）；
- BIS schema 放置（`LubanCAD 1.0.4` additive vs 独立 `LubanCADIdentity`）；
- 统一版本列车与 `contract-freeze.json` 的最终版本号；
- 跨文档/version pin 的 typed tabs/WP-12A 时点；
- region 提取语义（构造排除/开闭/自交/嵌套/text/image）最终规格。

### 12.3 许可/合规

- libslvs **GPL-3.0-only，仅纯云 SaaS 专用 worker**（X-08，仍 blocked）；
  on-prem/客户端交付前必须替换为绳墨或取得独立 Legal 结论；
- ACIS 仅 Modeler + Polyhedra；STEP/IGES/healing 未授权，不得接线；
- TrueForm/绳墨私有仓未接入；不宣称可用；
- 本备忘录不是 Legal/SBOM 意见；SBOM/许可清单仍需实现 PR 同批。

### 12.4 私有证据（公开仓不可核验）

- K1 是否实际落地持久 `regionId`/`RegionRef` 及其迁移范围；
- worker-backed solver/solved-cache 的生产默认、legacy 同步路径、in-flight
  cancel、nearest-point/过约束/solved 写回行为；
- 后端 zod 16/21 strip 的逐类型行为与 `FeatureExpressionResolution`/D20 缓存；
- Onshape SK/Part Studio 规格副本与 live UI 证据；
- W4 11 类静默改指的产品级证据。

上述必须由私有仓受控证据指针回填，公开仓只保留类别级说明；不得写私有路径/
源码/native 证据。

---

## 13. 状态与非宣称

- 本备忘录没有修改任何 AIRR/ADR 文件，没有签字，没有提交/推送，没有写产品
  代码，没有启动 live 栈。
- 本备忘录不是独立 ARB/Legal/Security 意见；所有许可项保持 blocked。
- 本备忘录不改变 **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动**。
- 任何“关闭”仅指 §0.2 的 contract/design 层；产品实现、StandaloneDb/真栈
  证据、AT 通过、发布与 Gate 关闭均需独立评审与证据。
- 设计包 `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md` 与
  `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` 仍为未批准设计；本备忘录
  引用其中结构，但不等同批准，且 Q-1 明确覆盖设计包 §3.9 的 legacy 列
  （只作迁移输入，不是 v2 可写形态）。

---

## 附录 A：决策索引

| 决策 ID | 一句话 | 主要落点 |
|---|---|---|
| CH-Q1-01 | 定义 `PersistentRefV2` ID-only union | ADR-MAP-06 §2.1；shared identity |
| CH-Q1-02 | 禁止 ECInstanceId/tree-id/bodyKey 作为新身份 | QC/序列化/代码审查 |
| CH-Q1-03 | legacy→v2 字段映射表 | 迁移 handler/fixtures |
| CH-Q1-04 | QuerySpec 只收 v2；legacy 仅迁移 DTO | QuerySpec schema/parser |
| CH-CC1-01 | 文档 + 行级版本信封 | DocumentVersionGate/FeatureTreeEntry/SketchDto |
| CH-CC1-02 | 写者门 + capability handshake | RPC/MS 写入口 |
| CH-CC1-03 | params 信封未知键 passthrough | zod/field spec |
| CH-CC1-04 | 受支持版本矩阵 | 发布/部署门 |
| CH-N1-01 | legacy 迁移判定树（默认 unresolved） | 迁移分类器 |
| CH-N1-02 | `LegacyNameMapping` 证据字段 | 迁移 API/报告 |
| CH-N1-03 | 迁移不进用户 undo/不改旧文档 | 事务/审计 |
| CH-N2-01 | MS 唯一 ID 权威矩阵 | ADR-MAP-02/03 |
| CH-N2-02 | EvalRequest/Manifest 交接字段 | GS 协议 |
| CH-N2-03 | 写回分配/校验算法 | MS writeback |
| CH-N2-04 | AG1/AG3 交接验收 | conformance |
| CH-P1-01 | Any 只读非数值 | 求值器/字段 |
| CH-P1-02 | Any 错误码/旧行为/UI 门 | shared/web |
| CH-P2-01 | `ExprWithUnits` 持久形态 | shared params |
| CH-P2-02 | sourceHash/exprDigest/canonical JSON | EvalKey/cache |
| CH-P2-03 | v1/v2 reader 判别 | 求值器/迁移 |
| CH-S1-01 | drag/schema/migration 必须 ADR/附录 | AIRR/P0-04/冻结 |
| CH-S2-01 | 旧 params = legacy solved snapshot | 迁移/读取 |
| CH-S2-02 | v2 design params 不含 solved | SketchDefinition |
| CH-S2-03 | 迁移/drop 规则 | schema/migration |
| CH-S3-01 | image 默认不合格 | profile extractor |
| CH-S3-02 | conflict = overConstrained + diagnostics | solve status/UI |
| CH-S3-03 | under 输出默认不可消费 | SketchOutput/下游 |
| CH-S3-04 | Tolerance 适用性矩阵 | 字段/公差校验 |
| CH-S3-05 | reference 统一 externalRefs | class/origin/externalRefs |
| CH-Q2-01 | nodeId 创建时分配、持久 opaque | QuerySpec schema |
| CH-Q2-02 | nodeId 不可变；copy/fork 重分配 | 编译/写路径 |
| CH-Q2-03 | canonical path 派生 | 诊断/binding |
| CH-Q2-04 | queryHash/digest/错误码 | resolver/GS |
| CH-Q2-05 | compile 不写回；preview 零写 | 编译/事务 |
