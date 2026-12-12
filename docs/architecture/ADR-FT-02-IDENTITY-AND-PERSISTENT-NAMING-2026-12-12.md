# ADR-FT-02：身份、持久命名与 lineage（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结“身份在写入时分配、读取零合成”的完整身份体系，覆盖 row/feature/sketch/region/topology/body/bodySet/output。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权。**
>
> 关联：`ADR-G2-07`、`ADR-MAP-03`、`ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07.md`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §2/§4、`TECHNICAL-ARCHITECTURE-2026-12-12.md` §4。

---

## 1. 背景

当前身份分裂：legacy `FeatureTreeEntry.id`/numeric sketch IDs/`regionIndex`/`LubanTopologyId {nodeId,entityId}` 与 canonical `FeatureInstanceId`/`SketchId`/`RegionId`/`TopologyRef` 并存；native 没有 body ID/body set，vertex 仅派生；`outputRevision` 仍寄存在 DocumentIdentity。若身份不冻结，特征树、下游引用、undo、版本和 AI 都无法稳定。

---

## 2. 决策

### D-FT02-01 身份域

| 身份 | 含义 | 分配/持久 | 禁止 |
|---|---|---|---|
| `rowId` | 文档作用域不透明历史行 ID | 写入时分配；持久 | 位置/数组/`FeatureTreeEntry.id`/ECInstanceId 派生 |
| `featureInstanceId` | feature/directEdit/mateConnector/composite 行 owner | NamingService 写入时分配；持久 | `stableId`/legacy id 合成 |
| `sketchId` | 草图 owner | v2 已持久 `lbid_`；写入时分配 | 映射 stableId；与 featureId 混用 |
| `regionId` | 草图区域身份 | SketchOutputRecord 写入时分配；持久 | area/index/centroid/loop order |
| `topologyRef` | body/face/edge/vertex 持久引用 | 平台分配/持久；native 候选绑定 | native `cacheId`/`nodeId` 直接当平台身份 |
| `bodyId` / `bodySetId` | 特征输出 body/集合 | **BIS-backed NamingLedger 分配 `lbid_`；scope=document+workspace；持久/tombstone/lineage** | native 数组下标/顺序/cacheId |
| `outputRef` | `{scope,featureInstanceId,portId,outputRevision,kind,bodySetId?,instancePath?}` | 端口/输出写入时生成；legacy `featureId` 仅兼容别名 | revision 当身份 |
| `outputRevision` | 每逻辑输出正整数 revision | 第一闭环 **increment-per-evaluation**；每次成功求值递增 | 历史 revision/内容 hash/identity |
| `definitionRef` | `{interfaceId,definitionVersion}` | 行写入时 pin | 读时猜版本 |

### D-FT02-02 写入与读取规则

- **写入时分配并持久化**；读路径零合成、零回填、零自动修复。
- 旧 `stableId` 只作 legacy 读投影；不得成为 canonical owner。
- 旧数字 sketch entity/constraint ID 只是 legacy 读面；目标 v2 使用持久 `SketchEntityId`/`SketchVertexId`/`SketchConstraintId`。
- `FeatureTreeEntry.id`/`orderKey`/`bodyKey`/`ECInstanceId` 永远不是 canonical 身份。

### D-FT02-03 Region 身份

- `RegionRefV2 = {scope,sketchId,regionId,signature,sketchRevision,designHash,paramsVersion:2}`。
- **ID-first**：先按 `(scope,sketchId,regionId)` 命中，再用 `signature` 做 matcher；signature 不是候选搜索键。
- 区域消失/签名不匹配 → `stale`/`faulted`；不得按 area/index/centroid/nearest/bbox/loop 顺序回退。
- 编辑草图时尽量保留 RegionId；无法保留时显式失败，不静默重定向。

### D-FT02-04 Topology / body / bodySet 身份

- `TopologyRef` 必须带 body/scope：`{scope,bodyId,kind,persistentId}`；face/edge/vertex 解析 0/>1 命中 fail-closed。
- **bodyId/bodySetId 由 BIS-backed 平台 NamingLedger 分配和持久化**（`lbid_`，document+workspace scope，tombstone/lineage）；native 返回 body 候选/句柄，不拥有跨 revision 身份。FT-06 只提供 BIS 存储，不改变本分配语义。
- `OutputRef` 绑定 body/bodySet/port；一个 body 只能有一个 active producer output。
- split/merge/delete/copy/fork/direct edit 必须记录 lineage/tombstone；不得重用 ID。
- vertex：native 持久 vertex ID 或平台命名服务显式 fallback；sheet vertex 不得伪造三面 triple。

### D-FT02-05 解析与失败

- 四态：`resolved | stale | ambiguous | unsupported`。
- 失败必须返回稳定 code + reason + scope/ref；不得 nearest/index/area 回退、不得取第一个候选。
- 缺 scope/版本/config pin 时 fail-closed；不得回退 head。
- 旧引用迁移必须显式 HITL、可回滚；迁移不等于启用。

### D-FT02-06 输出 revision 分域

- `outputRevision` 与 history `revision`、`journalSeq`、`rowsHash`、`rowStateRevision`、`paramsVersion`、`SketchOutputRevision`、changeset index 是不同域。
- 第一闭环冻结 **increment-per-evaluation**：每次成功求值递增、非递减；`stable-per-version`/`content-addressed` 是后续策略，需 ADR，不混用。
- outputRevision 不得与 history revision/journalSeq/rowsHash/内容 hash 互相代理。
- X-33 interim（DocumentIdentity 寄存）是过渡，不是目标；`FeaturePort`/端口持久化需 ADR-FT-03 收口。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；身份/解析/lineage 登记冻结矩阵。
- [ ] `bodyId/bodySetId` 采用 BIS-backed NamingLedger（`lbid_`/document+workspace/tombstone/lineage）；随 FT-02 会签冻结。
- [ ] 第一闭环 outputRevision 采用 increment-per-evaluation；后续策略需独立 ADR。
- [ ] `TopologyRef` v2 与 native v3 的 candidate/binding 契约冻结。
- [ ] RegionRefV2 的 ID-first/signature/失败码冻结。
- [ ] legacy→canonical 迁移/回滚/旧 fixture 策略冻结。
- [ ] 四态解析与失败码进入 wire 前完成 CCB。
- [ ] 身份分配测试矩阵（并发、undo/redo、split/merge、copy/fork、冷重开）冻结。

## 4. 备选方案

- **几何签名优先**：拒绝；不稳定且易误匹配。
- **native ID 当平台身份**：拒绝；native 无 body/output 身份，cacheId 是会话局部。
- **读时合成/回填 ID**：拒绝；隐藏写，破坏零写和可追溯。
- **legacy stableId 升格**：拒绝；无法覆盖新 v2 行。

## 5. 影响与风险

- 影响 history 投影、sketch output、ports、pattern/mirror、direct edit、version binding、AI tools。
- 最大风险：persistent naming 本身是 CAD 难点；必须用 ID-first + lineage + 严格失败，不能靠“猜”。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称当前已有 body/bodySet 身份、vertex 支持或完整拓扑命名；不改变 v1 默认/Gate/Release。
