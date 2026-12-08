# ADR-MAP-18：Query 持久化与 schema（N-4，实现级 ADR）

> 状态：**Owner-acting ARB sign-off 2026-12-08; default-off implementation authorized; not frozen/not released.**
> **Owner D-2026-12-08-05:** Query 使用**独立 `LubanCADQuery` additive schema 家族**；
> 本文原 `LubanCAD 1.0.5` 暂定引用已废止（1.0.5 已被 SketchOutputRecord 占用，ADR-MAP-22）。
> 具体类名/版本/import/迁移由 N-4 schema ADR/评审落定。
> （Owner 兼任 ARB 签核（非独立 ARB）；默认 off 实现获授权；schema/freeze/release 仍为独立门。）
> （中文：提议供 ARB 评审；Owner 已于 2026-12-07 批准方向；未冻结、未实现。）
> **Owner rulings recorded 2026-12-07; updated design below; coding still requires ARB review and the listed tests.**
> （Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-06；RT-24 是
> 红队 High，由本 ADR 的 cache 来源设计处置；红队 findings 的逐项处置见 §14。本文仍不是
> ARB 批准、不是 schema 冻结、不是实现授权。）
> 日期：2026-12-07
> 决策来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §2（D-2026-12-07-02）
> N-4 存储、N-4 schema 版本、Q-7 前置、GS artifact store、Manifest source。
> 关联：ADR-MAP-03（持久身份）、ADR-MAP-06（Query/Selection 代数，Owner approved 2026-12-05）、
> ADR-MAP-08（ordered history）、ADR-MAP-09（command/journal）、ADR-MAP-16（RPC v2 fields）、
> `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`、`AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`、
> `AG1-CONTRACT-HARDENING-2026-12-06.md`、`AIRR-AG1-QUERY-2026-12-06.md`、
> `INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md`（X-11/X-30/X-31/X-32）。
> 影响面：私有 BIS/EC schema 与迁移（仅类别级）、shared Query v2 类型/读写门、Feature/Sketch/
> Variable 的 QuerySpec 持久化、`LubanCAD.Cache`/`EvalReceipt` 边界、旧 fixture 与回滚。
> **本 ADR 只使用公开、脱敏事实；不含私有仓路径、源码、密钥或 native 构建证据。**
>
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release；
> Legal 保持 blocked。** 本 ADR 不写 schema、不执行迁移、不实现 cache/receipt。

---

## 1. 决策摘要

| 项 | 决定 |
|---|---|
| 设计事实 | **QuerySpec 是唯一设计事实**；nodeId/queryVersion/query 子树持久化；不持久化展开后的 refs/anchors。 |
| compiled refs | **只存在于可丢弃 `LubanCAD.Cache`**；不写入 Feature/Sketch/Variable 设计行；不备份、不进版本 pin、不参与身份。 |
| compiled 读路径 | 读取只取设计行的 `scope/spec/query`；持久/legacy `compiled` **不喂给 `parseSelectionInputV2`**，一律忽略并记录诊断（`query/compiled-cache-ignored`），不得静默 strip 后继续（D-2026-12-07-06 RT-06）。 |
| client cache 投影 | **禁止**把客户端提交的 `compiled` 投影到 `LubanCAD.Cache`；cache 只来自服务端 resolver 的 compile，防止 cache poisoning（D-2026-12-07-06 RT-24）。 |
| EvalReceipt | **只存 digest/ID**：`queryResolutionDigest` + `commandId/configDigest/evalEnvelopeDigest/manifestDigest/status/sourceToken/resultRevision`；不进 refs/outputRefs/payload/design JSON。 |
| 复合锚点 | resolver 每次重算；不持久展开；`ResolvedAnchorBindingV2`/`ResolvedOutputAnchorBindingV2` 只进 cache/receipt。 |
| OutputRef | 只作 companion/cache/receipt；**不进入 `PersistentRefV2` 联合**；不与 FeatureRef 双表示。 |
| schema 版本 | **独立 Query schema 版本线**；暂定 `LubanCAD 1.0.5`，**不与 M3 的 1.0.4 混合累积**；最终类名/版本/reader-writer 门由 schema ADR + 私有 schema 评审定。 |
| externalRefs | `SketchExternalReference.source`/`entityToSource` 在 B-15-11/AG3 前为 **reserved/gated**：首版 schema 不写、读取只允许空；不得冻结不可实现字段。 |
| 1.0.4→1.0.5 | 文档升级策略（additive in-place vs recreate-only）由 schema ADR 明确；不得混合同名 1.0.4/1.0.5；无 downgrade。 |
| 迁移 | **唯一映射才迁移**；一次性 nodeId 迁移；dry-run/apply/verify/rollback；失败零写；**无 downgrade**；旧 fixture 全读。 |
| ADR-MAP-06 | 需正式修订其 §2.1/§2.3/§5.4 的“可选持久 compiled refs”语义为 cache-only；修订文本见 §8。 |
| 状态 | 本文不是 ARB 批准、不是 schema 冻结、不是迁移执行、不是实现或发布/Gate 证据。 |

> **不宣称**：不宣称 Query BIS/schema 已批准/已实现/已迁移；不宣称 `1.0.5` 已冻结；
> 不宣称 cache/receipt/复合锚点/OutputRef companion 已实现；不宣称 N-4 关闭任何 Gate/Stage。

---

## 2. 背景与当前事实（source-verified 2026-12-07）

1. **ADR-MAP-06 现状**（Owner approved 2026-12-05，契约草案）：
   - §2.1：“每个几何选择输入持久化 QuerySpec（设计意图）+ **可选 compiled `PersistentRef[]`**”。
   - §2.3：`SelectionInput { scope, spec, query, compiled?: CompiledQuery }`；
     `CompiledQuery { queryHash, sourceToken, config, refs, resolutionDigest, resolverVersion }`。
   - §2.5：两层解析（MS 文档锚点 + GS op-local）；`resolvedAnchorBindings` 必须对号。
   - §5.4：compiled cache 带 resolverVersion/token/config/queryHash，不匹配丢弃重算。
   - 这与 Owner 2026-12-07 的 N4-A（cache-only）**冲突**；必须先修订 ADR-MAP-06（红队 C07）。
2. **shared Query v2 现状**（`luban-cad/packages/shared/src/modeling/query-v2.ts`）：
   - `QUERY_SPEC_VERSION_V2 = 2`；`QuerySpecV2 { queryVersion: 2; query: QuerySpecV2Node }`；
     17 种节点；每节点 `version: 1` + canonical `qnd_` nodeId。
   - `CompiledQueryV2 { compiledVersion: 2; queryHash; sourceToken; config; refs;
     outputRefs; resolutionDigest; resolverVersion }`。
   - `SelectionInputV2 { scope: PersistedRefScope; spec; query; compiled?: CompiledQueryV2 }`。
   - `parseSelectionInputV2` 已校验：`compiled.queryHash === queryHashForV2(query)`；
     `compiled.sourceToken.changesetId` 与 scope.versionRef；`compiled.config` 与
     scope.configContext；compiled refs 的 scope；compiled outputRefs 的 scope。
   - `planQuerySpecWriteV2` 已实现：v2 QuerySpec 写在同一事务提升 document
     `contractVersion`/`minWriterContractVersion`，并要求 v2 params（`CONTRACT_VERSION_V2`）；
     旧 writer/未知高版本 fail-closed；`checkCanReadQuerySpecV2` 拒绝低于 reader floor 的读。
   - **没有** `EvalReceipt`/`QueryCompiledCache` 的 shared 类型；它们是私有 schema 类别，
     本 ADR 只定义类别级契约，不写类名/字段的最终冻结值。
3. **私有 backend 现状**：只有 StandaloneDb-only 的 resolver preflight/写回重查第一切片；
   没有 BIS schema 写入、没有迁移执行、没有真栈证据（类别级，见 `AG1-B0-QUERY` §9.4）。
4. **schema 版本现状**：M3 已向 `LubanCAD 1.0.4` 加入 sketch 类；若再把 Query cache/receipt
   加入同一 1.0.4，会形成两个不同类集的“1.0.4”（红队 H09）。Owner 已决定独立 Query schema
   版本（1.0.5 或明确独立版本），最终由 schema ADR 定。
5. **旧数据形态**：`FaceRef[]`/`EdgeRef[]`/`BodyRef{bodyKey}`/`FilletEdgeRef`/
   `SketchExternalReferenceDto`/`regions:number[]`/旧 QuerySpec 无 nodeId/旧
   `SelectionInput.compiled`/`1.0.2`/`1.0.3`/`1.0.4` 文档。pre-M3 1.0.4 文档按 X-30
   recreate-only，本 ADR 不重开。

---

## 3. 存储地位与映射

### 3.1 唯一事实源

| 位置（类别） | 持久内容 | 禁止持久内容 | 说明 |
|---|---|---|---|
| `Feature` `ParamsEnvelope.paramsJson` | `FeatureInstance.queries: Record<inputId, SelectionInputV2>` 的 `scope/spec/query`（含 nodeId/queryVersion） | `compiled` 作为设计事实；展开 refs/anchors；kernel handle；ECInstanceId | 每个 input 一份设计意图 |
| `SketchDesign.definitionJson` | `SketchExternalReference.source: QuerySpecV2 \| PersistentRefV2` + `entityToSource`（唯一映射结果）；**B-15-11/AG3 前为 reserved/gated：首版 schema 不写、读取只允许空** | 展开后的 anchor 集合；kernel handle；local int；未批准的外部引用 | 投影/Use/Intersection 共用；gated 字段不得冻结 |
| `VariableRow(variableKind="queryVariable")` | `queryJson: QuerySpecV2`；名称/更新位置按 ADR-MAP-04/08 | 展开的静态集合 | Query Variable 不展开 |
| `LubanCAD.Cache`（可丢弃） | `QueryCompiledCache`：`queryHash/sourceToken/config/resolverVersion/resolutionDigest/refsJson/outputRefsJson/createdAt/expiresAt?` + server provenance | 身份/设计事实；版本 pin；客户端提交的 compiled | 仅服务端 compile 写；使用前逐项校验；客户端 compiled 不投影；不匹配丢弃 |
| `LubanCAD.Receipts`（append-only） | `EvalReceipt`：`queryResolutionDigest` + command/config/evalEnvelope/manifestDigest/status/sourceToken/resultRevision 等 digest/元数据 | `refs`/`outputRefs` 数组；design intent | 写回证据/审计；不参与解析 |
| `TopologyBinding` | `bindingKey ↔ persistentId/body/outputRevision/topologyKind/state` | Query 树本身 | 面/边/顶点的身份桥；按需创建 |
| `TopologyIdMapRecord`（Receipts/派生） | 每 output revision 的 id-map locator/digest/entriesCount | 持久身份候选 | GS 只返回候选；MS 写回绑定 |
| `OutputRef` companion | 逻辑输出身份：`featureId/portId/outputRevision/kind/bodySetId?/instancePath?` + scope | 作为 `QuerySpec` 成员；进入 `PersistentRefV2` 联合 | 只进 cache/receipt/`outputRefs` |
| `DocumentIdentity`/版本信封 | `contractVersion/minWriterContractVersion/minReaderContractVersion` | — | 首次 v2 QuerySpec 写同事务升级 |

### 3.2 硬规则

1. QuerySpec 内禁止 ECInstanceId、`bodyKey`、tree-id、裸 `{nodeId,entityId}`、kernel handle、
   面积、数组下标、屏幕坐标、行号。
2. **持久/legacy `compiled` 的读取处置（RT-06/RT-24）**：
   - 设计行只持久化 `scope/spec/query`；`compiled` 不是设计事实。
   - 读路径只从设计行取 `scope/spec/query` 并分别 strict parse；**不得**把持久 `compiled`
     传给 `parseSelectionInputV2`（该 parser 在 hash/scope/config 不匹配时抛
     `query/stale-compiled-query`，没有 ignore 模式）。
   - 若 legacy wire/row 带 `compiled`：读路径**整块忽略**并记录结构化诊断
     `query/compiled-cache-ignored`（原因 `cache-only`）；不返回、不写回、不重算为 cache；
     这不是“先 strip 再 parse”，而是显式类型投影 + 诊断，原存储字节保持不动。
   - **禁止**把客户端提交的 `compiled` 投影到 `LubanCAD.Cache`；cache 只允许由服务端
     resolver 的 compile 产生，并携带服务端 provenance（`producedBy:"modeling-server"` +
     resolverVersion + receipt/eval digest）。shape 校验通过不等于 resolver 产生。
   - 任何 cache 命中仍须逐项校验 queryHash/sourceToken/config/scope/resolverVersion/
     resolutionDigest；不匹配丢弃重算；**不得 stale fallback**。
3. 同一 feature/port 输出不得同时以 `FeatureRefV2` 与 `OutputRef` 作两条独立持久引用
   （F-04 PR-09）；双表示 fail-closed。
4. `TopologyBinding` 是锚点身份；id-map 只是派生；不得用 id-map 替代身份。
5. Query Variable 不展开为静态集合；其 history 行依赖 WP-06B/AG4；未落地前只做 anchor-only。
6. 设计行写入不接受 `compiled`；读取按 §4 显式忽略并诊断；不得静默 strip 后当作成功。

---

## 4. `compiled` 的 cache-only 与读取语义（ADR-MAP-06 修订核心）

1. **设计行不持久化 `compiled`**：Feature/Sketch/Variable 的持久 QuerySpec 只写
   `scope/spec/query`；`compiled` 不进入设计事实，也不作为写成功条件。
2. **读路径：只用 spec/scope，忽略持久 compiled**（Owner D-2026-12-07-06 RT-06）：
   1. 从设计行读取 `scope/spec/query`，分别由 `parsePersistedRefScope`/
      `parseSelectionSpecV2`/`parseQuerySpecV2` 严格解析；这是唯一设计事实来源。
   2. **不调用** `parseSelectionInputV2` 去解析带持久 `compiled` 的整行；不得依赖该
      parser 的 throw 当作“丢弃”。
   3. 若源 payload 含 `compiled`：读结果中省略（读 DTO 不返回 `compiled`），并记录诊断
      `query/compiled-cache-ignored`（`reason:"cache-only"`，含来源/字段路径/计数，不含
      refs/token 全文）。持久字节保持原样，不重写、不 strip、不回写。
   4. 读路径不因持久 `compiled` 而失败（cache 只读丢弃语义），也不把它用于选择/几何/
      stale fallback；真正的 scope/hash/revision 失败仍由设计事实（spec/scope）独立触发。
3. **服务端 cache 是唯一 cache 来源**（RT-24）：`LubanCAD.Cache` 记录只允许由 MS 在
   server-side compile/resolve 后写入，带 `producedBy:"modeling-server"`、
   `resolverVersion`、`sourceToken`、`queryHash`、`resolutionDigest` 与 receipt/eval 关联。
   客户端提交的 `compiled`（即使 shape 合法）**不得**投影为 cache 记录；负例测试必须覆盖
   “client-injected shape-valid refs -> 不写 Cache、诊断忽略”。
4. **`EvalReceipt` 只存 digest/ID**：`queryResolutionDigest`（shared
   `computeQueryResolutionDigestV2` 已覆盖 queryHash 全集 + anchor/output bindings）+
   `commandId/configDigest/evalEnvelopeDigest/manifestDigest/status/sourceToken/
   resultRevision`；**不存 refs/outputRefs/payload/design JSON**。若 schema ADR 另设
   binding digest，必须用同一 canonicalization，不得自造算法。
5. **cache 不是 stale fallback**：token/config/resolverVersion/queryHash/digest 任一不匹配 ->
   丢弃重算；不得用 last-healthy 候选补齐；不得把 cache 结果当 preview 事实。
6. **cache 可整体丢弃**：备份/版本 pin/身份/迁移都不得依赖 cache；删除 cache 不影响文档
   可读性或写回正确性。
7. **不对 `compiled` 做双写**：不得同时写设计行与 cache 两个事实；设计行只写 QuerySpec。
8. **字段去留**：`SelectionInputV2.compiled` 保留为 wire 类型兼容，但 AG1 读路径不消费它。
   若要删除该字段或增加 parser ignore 模式（例如 `compiled:"ignore"`），必须走 breaking /
   additive contract 修订 + 旧 fixture + 双端发布 + freeze/bundle；不得在本 ADR 下静默删除。

---

## 5. 复合锚点、OutputRef 与解析规则

| 复合/结构锚点 | 持久化 | resolver 行为 | 失败 |
|---|---|---|---|
| `ownerBody` | 只存 QuerySpec 子树与 nodeId | MS 解析 body 身份 + 成员；不展开 | mixed revision/缺失/重复 -> fail-closed |
| `union`/`intersect`/`subtract` | 只存子树与顺序 | MS 在文档锚点域求值；op-local 子节点 -> unsupported | mixed domain/revision；非 resolved 子节点 |
| `variable` | 只存 `{kind:"variable",name}` + nodeId | 按 consumer `historyPosition` 解析命名行；不展开 | 未知→`stale(missing)`；前向/循环→`unsupported`；多可见→`ambiguous`；历史行未落地→`unsupported(variable-not-ready)` |
| `upstreamFeature` | 只存 `featureId/portId` 设计意图 | 只读已物化 valid output；revision pin | 未来/隐藏 cache/名称猜测 -> fail-closed |
| `mateConnector` | 只存 ID-only ref + companion output（cache/receipt） | ID-first；owner/attachTo lineage resolver-owned | body/revision 不一致 -> stale/unsupported |
| `OutputRef` 锚点 | 不存 QuerySpec 成员；companion 只进 cache/receipt | 只读已物化 valid output；outputRevision 精确 | 未物化/未来/failed -> unsupported |

**硬规则**：

1. 复合锚点**永不持久展开**；持久层只保留 QuerySpec 设计意图及 nodeId。
2. `ResolvedAnchorBindingV2`/`ResolvedOutputAnchorBindingV2` 只可进 cache/receipt，不进
   Feature/Sketch/Variable 的设计事实。
3. `OutputRef` companion 可在 cache/receipt 保存；若未来产品需要在设计层 pin 特定 output
   revision，必须作为显式 `ReferenceTarget` 字段另立 ADR，不得塞进 QuerySpec/PersistentRefV2。
4. 复合锚点迁移：旧扁平 refs 只能迁移为 `literal`；不得反推 ownerBody/union/intersect/
   subtract；无法唯一映射 -> `legacy-unresolved` + 重选。
5. `SketchExternalReference.source`/`entityToSource` 在 B-15-11/AG3 前为 **reserved/gated**：
   首版 schema 不写；读取只允许空；编辑/迁移不得写入；若必须保留字段，schema ADR 要登记
   reserved 且不得冻结其语义。

---

## 6. Schema 放置与版本

### 6.1 决定

1. **独立 Query schema 版本线**：不与 M3 的 `LubanCAD 1.0.4` 混合累积。
   - 工作标签：`LubanCAD 1.0.5`（**暂定；最终由 schema ADR + 私有 schema 评审定**）。
   - 替代方案：独立 `LubanCADQuery` schema/类族；只有在独立版本节奏/隔离需求被证明时采用。
   - **无论选哪个，最终类名/版本/reader-writer 门必须由 schema ADR 决定；本 ADR 只冻结原则。**
2. **additive 宿主复用**：复用现有 `Feature`/`SketchDesign`/`VariableRow` 宿主字段；新增
   `QueryCompiledCache`（Cache 模型）与 `EvalReceipt` digest 字段（Receipts）；不新建第二套
   Query 图数据库/文档存储；BIS 仍是唯一文档面。
3. **可丢弃性**：`QueryCompiledCache` 不备份、不进版本 pin、不参与身份；`EvalReceipt`
   append-only；`TopologyBinding`/`TopologyIdMapRecord` 按 NAMING/D-B0-04 语义。
4. **reader/writer 门**：
   - 首次 v2 QuerySpec 写在同一事务提升 document `contractVersion`/
     `minWriterContractVersion`（shared `planQuerySpecWriteV2`）。
   - 旧 writer 低于门限 -> 拒绝写；未知高版本 -> fail-closed；不得 strip（X-11）。
   - 读路径用 `checkCanReadQuerySpecV2`；低于 reader floor -> 拒绝；旧 reader 不得 downgrade。
   - schema 版本门与 document contract 门是两个域；二者必须在同一迁移/写事务中对齐，不得
     只升一个。
5. **pre-M3 1.0.4**：X-30 已定 recreate-only；本 ADR 不重开，不提供 down-migration。
6. **不写 1.0.4 的 Query 类**：不得把 `QueryCompiledCache`/receipt digest 塞进 M3 的 1.0.4
   类集；若实现需要 1.0.4 兼容，只能只读/重建，不得声称同一 1.0.4 同时含两套类集。
7. **M3 1.0.4 → 1.0.5 文档升级**（RT-20）：schema ADR（N-02）必须在 N-04 产品写之前明确：
   (a) additive in-place upgrade（同事务升 contractVersion，旧 fixture/回滚演练），或
   (b) recreate-only（仅新文档/重建，不得声称旧文档已升级）。
   未升级的 1.0.4 文档保持可读但 v2 Query 写关闭；不得出现同一 `1.0.4` 同时含 M3 sketch
   类与 Query 类的“同名不同类集”；不得 downgrade。升级/重建策略、fixture、回滚必须在
   schema ADR 中记录后才能进入 N-04。

### 6.2 为什么不能继续 1.0.4

- M3 已使用 1.0.4 加入 sketch 类；再加 Query 类会形成“同名不同类集”，旧 reader 无法判定
  失败码/重建策略。
- 独立版本线允许 Query cache/receipt 演进而不迫使 sketch 类同步升版；回滚边界清晰。
- 代价：多一条 schema 版本线与 reader/writer 门；必须用旧 fixture/迁移演练覆盖。

---

## 7. 迁移、回滚与旧 fixture

### 7.1 迁移原则

1. **唯一映射才迁移**：旧 ref/数组只有在 scope/body/topology/region 唯一映射时才转
   `literal`；否则 `legacy-unresolved` + 重选；不得按“当前唯一 ID”猜。
2. **nodeId 一次性迁移**：旧 QuerySpec 无 `queryVersion:2`/nodeId 时，在同一事务内分配/冻结
   nodeId 并写迁移报告；**禁止读时生成**；无法解析 -> `legacy-unresolved`。
3. **文档级写者门**：首次 v2 QuerySpec 写同事务提升 contractVersion/minWriter；旧 writer
   低于门限拒绝写；不得 strip v2 字段。
4. **不批量改写旧文档**：迁移 CLI 默认 dry-run；apply/verify/rollback 显式触发；失败零写、
   幂等；保留原始字节/报告可回放。
5. **旧 fixture 必须覆盖**：无版本/旧版本/当前版本/未知高版本（负例）；旧字段被剥离诊断；
   旧 writer strip 负例；`paramsVersion=0`/负值/非整数拒绝。
6. **Query Variable history 行**未落地前，不迁移/不展开；只保留 anchor-only 只读；不得假装
   变量表已成为 history 行。
7. **旧→新 queryHash 映射**（RT-31）：nodeId 分配会改变 `queryHash/queryHashRoot/
   resolutionDigest`。迁移报告必须记录 old→new queryHash/digest 映射；compiled cache 全部
   失效；旧 receipt/binding 标记为 historical，不得被当作 current；旧 hash 负例测试必须
   覆盖。

### 7.2 旧 fixture 清单（最低）

- `literal` 面/边/顶点旧数组；`BodyRef{bodyKey}`；`FilletEdgeRef`；
- `SketchExternalReferenceDto`（含 `entityIds/localEntityId/options/construction`）；
- `regions:number[]`/`regionIndex`/面积排序；
- 旧 feature `stableId`/tree id；
- 旧 QuerySpec（无 `queryVersion:2`/nodeId）；
- 旧 `SelectionInput.compiled`（若存在）；
- `1.0.2`/`1.0.3`/`1.0.4` 文档；pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED`
  （X-30 已定 recreate-only；不在本 ADR 重开）；
- 旧→新 queryHash/digest 映射 fixture；旧 receipt/binding/compiled cache 的 historical 负例。

### 7.3 回滚

- 关闭 v2 QuerySpec 写；旧 reader 继续只读；v2 记录只读；compiled cache 整体丢弃。
- **不做 schema downgrade**；不批量改写旧文档；不把变量/传播展开后宣称等价回滚。
- 迁移失败零写；已迁移记录保留；报告可回放；旧 fixture 仍可读。
- 旧 writer 不得 strip v2；未知高版本 fail-closed；部署回滚检查必须验证写者门。
- 若 schema 版本线回退：保留 1.0.5 Query 类只读；不得把 1.0.5 记录写回 1.0.4；recreate-only
  仅适用于 X-30 的 pre-M3 1.0.4，不适用于新的 Query 类。

---

## 8. ADR-MAP-06 修订记录（本 ADR 的配套修订）

本 ADR 不修改 ADR-MAP-06 的批准状态；它提出以下**文字修订**，由 ARB/Owner 在修订流程中确认。
修订后 ADR-MAP-06 仍是 Owner approved 2026-12-05 的契约草案，但 compiled 语义改为 cache-only。

| ADR-MAP-06 位置 | 现行文字 | 修订为 |
|---|---|---|
| §2.1 第 1 条 | “每个几何选择输入持久化 QuerySpec（设计意图）+ 可选 compiled `PersistentRef[]`” | “**QuerySpec 是唯一设计事实**；compiled refs 只是可丢弃 cache 投影，存于 `LubanCAD.Cache`，**不持久到设计行**；`EvalReceipt` 只存 digest。” |
| §2.3 `SelectionInput.compiled` | `compiled?: CompiledQuery; // 派生、可丢弃；不是提交时的替代事实源` | 保留字段作 wire/read 兼容；注明 **cache-only、不持久化、使用前校验、不得 stale fallback**；读路径整块忽略 + 诊断 `query/compiled-cache-ignored`；**客户端 compiled 不得投影到 `LubanCAD.Cache`**（仅服务端 compile 可写）；禁止静默 strip 后继续。 |
| §5.4 | “compiled cache 带 resolverVersion/token/config/queryHash，任一项不符即丢弃重算” | 保持；补充 **cache 只能在 `LubanCAD.Cache`**；`EvalReceipt` 不含 refs；任何不匹配丢弃重算。 |
| §6 验收 | 含 compiled cache 场景 | 补充 cache-only/无 stale fallback/无设计行 compiled 的负例；旧 fixture。 |

**不改变**：Q-1/Q-2 的 QuerySpec 代数、`PersistentRefV2` 14-kind、`OutputRef` companion、
`resolvedAnchorBindings` 对号、两层解析、fail-closed 状态。该修订只解决红队 C07 的
“compiled 可持久 vs cache-only”冲突。

> ADR-MAP-06 的修订与 ADR-MAP-17 的 ADR-MAP-16 修订是**两个不同 ADR 的修订**，不得合并成
> 一次默认批准；两者都必须显式记录并同批发布。

---

## 9. 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | `SelectionInputV2.compiled` 语义注释/读写 gate；读路径 ignore+diagnostic helper；`QueryCompiledCache`/receipt 相关纯 helper（若需要）；不改变现有 parser 的 wire 兼容 |
| `modeling-contract-freeze.json` / `scripts/check-modeling-freeze.mjs` | N-01 若改变 shared modeling 语义/导出，必须在同 PR 更新 modeling freeze（RT-19）；本 ADR 本身不 bump |
| `luban-cad/packages/shared/src/modeling/version-gate.ts` | 文档/工作区版本门；v2 写/读门复用 |
| `luban-cad/packages/shared/src/modeling/identity-v2.ts` | `PersistentRefV2`/`PersistedRefScope`；不新增第二联合 |
| `luban-cad/packages/shared/src/modeling/history-contract.ts` | `OutputRef`/`OutputRevision`；companion 规则 |
| `luban-cad/packages/shared/src/modeling/naming-service.ts` | 四态解析/legacy 分类；不另造身份 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 若 v2 Query DTO 出现在 RPC（与 ADR-MAP-17 协调）；本 ADR 不新增方法 |
| `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md` | §8 修订文字；不改变 Owner 签字日期 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、contract bundle | schema/RPC 变更同 PR；本 ADR 本身不 bump |
| 私有 schema/migration 代码 | 仅类别级；公开仓不写路径/源码 |

---

## 10. 所需 AIRR/ADR 与评审

1. **N-4 实现级 BIS/EC schema + migration ADR**（P0-04）：类/aspect、key、cardinality、索引、
   版本、writer/reader 门、Cache/Receipt 边界、与 ExternalSourceAspect 的关系。
2. **私有 schema 评审/ARB**：OPEN-BIS-1..4；公开仓只记录类别级结论。
3. **迁移 AIRR/ADR**：dry-run/apply/verify/rollback、零写、幂等、备份、旧 fixture、审计/
   报告格式。
4. **ADR-MAP-03/06 附录**：确认 QuerySpec 存放/复合锚点/OutputRef companion 不改变已批准的
   身份/代数决策；ADR-MAP-06 修订按 §8。
5. **AIRR-QUERY 附录**：N-4 条件、旧 fixture、回滚演练、真栈计划。
6. **Security**：client-supplied compiled cache 注入/缓存污染、原型污染、digest 校验、
   迁移报告是否含敏感数据；如适用。

---

## 11. 测试与证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| N4-T01 | QuerySpec 存在 Feature/Sketch/Variable；compiled 不入设计事实 | round-trip 保留 nodeId/queryVersion；cache 可丢弃 |
| N4-T02 | 复合锚点（ownerBody/union/intersect/subtract） | resolver 重算确定；不持久展开；cache 缺失/不匹配时重算或 fail-closed，不得 stale fallback |
| N4-T03 | OutputRef companion 不进 PersistentRefV2 | 双表示拒绝；companion 只在 cache/receipt |
| N4-T04 | 旧数组/BodyRef/FilletEdgeRef/regions 唯一/非唯一 | 唯一迁移 literal；非唯一 `legacy-unresolved`；不猜 |
| N4-T05 | 旧 QuerySpec 无 nodeId | 同事务迁移或 unresolved；读时不生成 |
| N4-T06 | 未知高版本/`paramsVersion=0`/负值 | fail-closed；零写 |
| N4-T07 | 旧 writer strip v2 | 拒绝写；保留字节；minWriter 不降低 |
| N4-T08 | 冷开/undo/redo/copy/fork/import | 0 silent retarget；ID 保留/重分配符合 NAMING |
| N4-T09 | 迁移 dry-run/apply/verify/rollback | 失败零写；幂等；报告可回放；旧 fixture 可读 |
| N4-T10 | 1.0.4/pre-M3 1.0.4/1.0.5 混合 | 1.0.5 不被误读为 1.0.4；pre-M3 1.0.4 recreate-only；不 downgrade |
| N4-T12 | legacy row 持久 `compiled` | 读路径不把它喂给 `parseSelectionInputV2`；不 throw；诊断 `query/compiled-cache-ignored`；不返回/不写回/不重算 cache |
| N4-T13 | 客户端提交 shape-valid `compiled` | 不投影到 `LubanCAD.Cache`；仅服务端 compile 可写；负例证明不污染 |
| N4-T14 | 迁移后 old→new queryHash | 报告映射可回放；旧 cache 失效；旧 receipt/binding 标 historical；旧 hash 负例 fail-closed |
| N4-T15 | receipts 字段 | 只含 digest/ID；无 refs/outputRefs/payload/design JSON；schema 测试通过 |
| N4-T11 | StandaloneDb + 真栈 | 仅真栈通过才可记 e2e；jsdom-only 不算 |

**证据阶梯**：shared 单测/契约 → StandaloneDb fixture（类别级）→ 真栈 e2e → 迁移/回滚演练 →
Owner/ARB 评审。未执行 case 不写 PASS。

---

## 12. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| compiled refs 被当事实 | 静默 stale/改指 | 只入 Cache/Receipt；逐项校验；不匹配丢弃；写路径显式处理 |
| 复合锚点持久展开 | 第二事实源/迁移不可逆 | 只存 QuerySpec；resolver 重算 |
| per-anchor/per-face 记录膨胀 | 冷开/undo/changeset 成本 | `TopologyBinding` + id-map；规模测试/GC 另立 ADR |
| 旧映射歧义 | 错误迁移 | 唯一才迁移；其余 unresolved + 重选 |
| 1.0.4/1.0.5 混用 | reader/writer 误判 | 独立版本线；版本门；旧 fixture |
| 无 schema/迁移 ADR | 产品写路径返工 | N-4 门先关；本 ADR 不授权写 schema |
| cache 污染/原型污染 | 安全/错误身份 | strict own-data parser；digest/token 校验；**客户端 compiled 不写 Cache**；负例 |
| client-supplied compiled 注入 | cache poisoning/错误选择 | 只允许服务端 compile 写 cache；客户端 compiled 忽略 + 诊断；负例 N4-T13 |
| 迁移报告泄露数据 | 隐私 | 只记 hash/计数/脱敏诊断；不写 token/路径/PII |
| 真栈/私有证据缺失 | 无法评估 | 私有受控证据指针；公开仓只记类别级 |

---

## 13. 不宣称

- 不宣称 Query BIS/schema 已批准/已实现/已迁移；
- 不宣称 `LubanCAD 1.0.5` 已冻结或类名/字段已定；
- 不宣称复合锚点、Query Variable、compiled cache、OutputRef companion 已实现；
- 不宣称旧 fixture/迁移/回滚演练已执行；
- 不宣称 OPEN-BIS-1..4 已关闭；
- 不宣称 ADR-MAP-06 已修订生效；§8 是修订提案，仍须 ARB/Owner 流程；
- 不宣称 N-4 关闭任何 Gate/Stage/release。

---

## 14. 红队 finding 处置（Owner 2026-12-07 裁决后更新）

> Owner 裁决：`AG1-OWNER-DECISIONS-2026-12-07.md` §6 D-2026-12-07-06 的 RT-06；RT-24 是
> 红队 High，按本 ADR 的 cache 来源设计处置。下表只记录设计处置；不是 ARB 批准，不是
> schema 冻结，不是实现完成。

| Finding | 处置 |
|---|---|
| RT-06 (Critical) | **Resolved by design**：§4(2) 读路径只取 spec/scope；持久 `compiled` 不喂 parser、显式忽略+诊断、不 strip 后继续；N4-T12 覆盖。 |
| RT-24 (High) | **Resolved by design**：§4(3) 只允许服务端 compile 写 cache；客户端 compiled 不投影；N4-T13 覆盖。 |
| RT-20 (High) | **Explicitly deferred to schema ADR (N-02)**：externalRefs `source/entityToSource` 标 reserved/gated；1.0.4→1.0.5 升级 vs recreate-only 由 schema ADR 定；N-04 前必须记录。 |
| RT-31 (Medium) | **Explicitly deferred to N-03**：old→new queryHash/digest 映射、cache 失效、旧 receipt historical 在迁移报告中强制；N4-T14 覆盖。 |
| RT-32 (Medium) | **Resolved by design**：§4(4) 固定 receipts 为 digest/ID-only；N4-T15 覆盖。 |
| RT-36 (Medium) | **Explicitly deferred**：ADR-MAP-06 cache-only 修订与 ADR-MAP-16 修订分开审批；§8 是修订提案，未生效。 |
| RT-19/RT-35 | **Plan-level gates**：modeling freeze 同 PR 更新；私有 schema/payload 语义评审在 N-02 记录。 |

---

## 15. 签字块（Proposed；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向） | chenjinxian | 2026-12-07 | **Approved direction only（N4-A/cache-only/独立 schema 版本；非 ARB/非冻结）** |
| ARB | TBD | — | **未签（Proposed）** |
| 私有 schema 评审 | TBD | — | 未签 |
| Security（如适用） | TBD | — | 未签 |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |
