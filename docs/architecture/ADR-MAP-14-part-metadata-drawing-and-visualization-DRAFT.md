# ADR-MAP-14：Part 元数据、工程图/PMI 锚点与可视化契约（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 契约形态：**Draft**；验收状态：**not-run**。
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（WP-06G/07/12A/13/19，
> MAP-D19、MAP-I27、AT-25、AT-09）、ADR-MAP-03（PartId/BodyId、
> FeatureInstanceId、TopologyRef、OutputRef）、ADR-MAP-04（唯一 Tolerance DTO）、
> ADR-MAP-13（config definitions，按名称衔接）、ADR-G0-08（装配/工程图/PDM 边界）、
> `ONSHAPE-OP-LAYER-SPEC.md` A.17、
> `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5.6/3.12.22/3.13。
> 影响面：shared Part/材料/外观/标注/显示 DTO、配置解析投影、WP-07 artifact、
> Drawing typed tab、未来 BOM/PDM/DrawingService；不授权新建服务或产品 UI。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. ADR-MAP-03 已区分 `BodyId` 与 `PartId`：body 是几何体，part 是可含
   body-set/composite 的零件身份；`PartProperties` 必须绑定 `PartId`，
   `FeatureInstanceId` 是 pattern 实例的持久身份，`instanceIndex` 仅是元数据。
2. Part Studio 规格 §3.13 将材料/外观、custom/hole/inspection tables、tag、
   configured properties 与 MBD 列为 metadata/concept 域；§3.12.22 的 cut list
   会生成 composite part 与属性表。它们不能成为普通 feature params 或
   `JsonProperties` 的无模式堆积。
3. opPattern A.17 的 `copyPropertiesAndAttributes` **默认 true**。若 WP-07 只复制
   几何、不定义属性继承与实例覆盖，后续补做会改变既有零件属性与 BOM 聚合结果。
4. ADR-MAP-04 以**契约草案**约定草图/未来 drawing/PMI 共用的版本化 `Tolerance`
   判别 union（未冻结，status=not-run）；
   它是建模/标注公差，不是求解器、内核或渲染网格化容差。
5. ADR-G0-08 明确：当前无一般 BRep 矢量 HLR、自动工程图、GD&T/PMI、图纸导出、
   BOM/PDM 服务；禁止用 facet 轮廓或截图伪造工程图，域元数据不得塞入
   Part Studio `JsonProperties`。
6. 当前前端 `bodyColors`/body transparency 是 session-only React 状态，并以显示
   body key 寻址；它是现有投影层交互事实，不是持久 Part 外观契约。
7. WP-06G 要求契约先行、实现后置 AG6/AG7；MAP-D19 同时要求 drawing 精确钉版、
   PMI 持久锚点，以及 artifact 网格化参数和源分类边。本文只落这些契约与边界。

## 2. 决策

### 2.1 PartProperties、属性 schema 与配置投影

- **权威记录以 `PartId` 为所有者键**，可写为逻辑记录：

  ```ts
  PartPropertiesRecord {
    partId: PartId;                 // 永不使用 BodyRef/BodyId/ECInstanceId 代替
    scope: RefScope;
    propertySchemaVersion: string;
    name?: string;
    partNumber?: string;
    description?: string;
    material?: MaterialRef;
    customProperties: PropertyValueSet;
  }
  ```

  `RefScope`/revision/config 是解析与投影坐标，不得把 body 存储句柄变成备用主键。
- **属性定义单独版本化**：`PropertySchema { schemaVersion, definitions[] }`，每项至少
  声明稳定的 `name`、`type`、可选 `unit`、可选 `enum` 与 `scope`。类型化值复用
  ADR-MAP-04 的单位/量纲纪律；不得把所有值退化为显示字符串。
- schema 演进采用与 `paramsVersion` 相同纪律：兼容变更 additive，破坏语义变更必须
  升版、迁移、保留旧 fixture 与回滚；**unknown-high-version 一律 fail-closed**，
  不得忽略字段后继续 BOM、质量或导出。
- **configured properties 按 ADR-MAP-13/WP-19 的名称与边界衔接**：配置定义/规则属于
  Part Studio 事实，选中值属于 `ConfigContext`；本 ADR 不复制其定义模型。
- 配置解析后的值以类似 `FeatureTreeEntry.properties` 的**只读投影**提供，投影必须带
  `PartId + ConfigContext + source OutputRef/outputRevision + schemaVersion + validity`。
  解析值不得另存为脱离 config/revision 的第二事实源，也不得回退 live head。
- **custom table = 用户定义的属性 schema 及其行/列投影**，复用上述 schema、类型、
  单位、版本、配置与迁移机制；不得另造无版本的 `Map<string,string>` 表格事实源。
- cut list 的列覆盖也经同一属性机制表达；**每个 composite part 都有独立 `PartId`、
  独立 PartProperties 与 lineage**，不能以成员 BodyRef 或 ECInstanceId 共享身份。
- split/merge/copy/fork/restore 按 ADR-MAP-03 的 PartId 生命周期处理；属性只可随明确
  lineage 复制或映射，禁止因几何相邻、显示顺序或句柄复用而串件。

### 2.2 材料引用与外观分离

- **材料不是自由字符串**：

  ```ts
  MaterialRef { libraryId: string; version: string; materialId: string }
  ```

  `libraryId + version` 钉住版本化材料库，`materialId` 定位库内条目；库条目必须提供
  带单位、可审计的密度及质量计算所需属性。显示名不能替代引用。
- 质量/BOM roll-up 消费同一精确 `MaterialRef`；库版本缺失、密度无效、单位不兼容或
  引用未解析时，受影响质量与 BOM 结果 fail-closed，不得按名称猜材料或使用默认密度。
- 材料库内容、编辑器、库分发与许可均后置独立 ADR/工作包；本契约不内置材料数据库。
- **外观 assignment 是模型元数据**：以 `PartId` 为所有者，引用颜色/纹理/透明度等
  版本化 appearance 资源，并带 scope/revision/config；它不等于材质物理属性。
- **渲染只是 projection plane**：viewer 可把 assignment 投影成颜色、纹理与透明效果，
  但不得反向拥有模型事实、修改质量属性或建立第二套持久外观状态。
- 当前 session-only `bodyColors`/transparency 不得直接固化为 shared 契约；未来若需保留
  会话外观，必须经显式操作映射到唯一 `PartId` 与版本化 assignment，否则仅为临时显示。

### 2.3 Pattern 属性复制与实例覆盖

- 对齐 A.17：`copyPropertiesAndAttributes` **缺省即 true**。同一 output revision 求值中，
  pattern 实例默认从 seed 解析并复制/继承属性，记录 seed PartId、来源实例与已覆盖键。
- `false` 表示不做隐式属性复制，只保留实例明确拥有的值；该开关语义必须进入 op 契约、
  conformance 与迁移，不能由 UI 默认值或后端偶然行为决定。
- 属性复制不共享或复制 `PartId`/`BodyId`；实例身份仍按 ADR-MAP-03 分配，并记录
  `FeatureInstanceId`/path lineage。
- **实例级覆盖以持久 `FeatureInstanceId` 寻址**（可置于 `FeatureInstancePath` 中）；
  `instanceIndex`、显示顺序和 pattern 数量只能作非身份元数据，禁止作为覆盖键。
- seed 继承值与实例 override 必须在投影中可区分；重算时保留合法 override，失效时显式
  stale/fail-closed，不得静默回退 seed 或转移到另一个实例。
- 该语义是 WP-07 首日契约。事后再补会把既有 BOM 的数量、分组与材料汇总静默改变，
  因此不接受“先复制几何、以后补属性”的迁移路线。

### 2.4 BOM-ready 最小消费字段

| 字段 | 权威来源与要求 |
|---|---|
| part number | PartProperties 的类型化值；编号分配/PDM 规则另域治理 |
| name / description | PartProperties，按 ConfigContext 解析 |
| material ref | 完整 `MaterialRef{libraryId,version,materialId}`，非显示名 |
| quantity source | AG6 occurrence count；不得用渲染 body 数或 pattern 下标代替 |
| revision | **PDM-owned** 发布修订，只读投影；不得写入 changeset 自由 JSON |

- 上述字段全部配置解析，并绑定精确 `OutputRef/outputRevision` 与版本上下文。
- **只读 valid output revision**：stale/faulted/ambiguous/unsupported 或配置解析失败时，
  受影响 BOM 行与聚合必须阻断并报告结构化原因。
- last-healthy 只可用于保留显示与诊断；当请求目标无效时，**last-healthy 阻断 BOM**，
  不得冒充当前有效结果、把数量写 0 或静默漏行。
- 本 ADR 只约定消费前置（**契约草案，未冻结**）；BOM 聚合、Where Used 与 BOM 服务本身仍在 **AG6+**。

### 2.5 Drawing typed tab、精确钉版与 PMI 锚点

- Drawing 是独立 typed tab，拥有版本化 definition 记录；不是 Part Studio feature、
  history 分支或 `JsonProperties` 扩展。
- drawing 的视图/尺寸来源必须 pin **精确 `OutputRef.outputRevision`、workspace version、
  `ConfigContext`**；禁止 live head、名称解析或 head fallback。定义钉版不代表已具备
  自动生成视图能力。
- 草图、drawing、PMI **只使用 ADR-MAP-04 的同一版本化 `Tolerance` DTO**；11 种类型、
  precision 与 fit 条件字段不得在各域重定义。标注公差与 solver/kernel/render 容差分字段。
- PMI/MBD 标注是独立、版本化的 metadata/annotation 记录，至少含 annotationId、
  `TopologyRef[]`、可选共享 `Tolerance`、来源 output revision 与 validity；**不是
  feature params，也不是 Part Studio `JsonProperties`**。
- 每个必需 TopologyRef 都按 ADR-MAP-03 解析：恰好 1 个才 resolved；0 个为 missing/
  stale，>1 个为 ambiguous，另含 unsupported；全部 fail-closed。禁止 nearest、面积/
  下标、facet 邻接或屏幕位置重绑。
- PMI 的显示是 projection；锚点失效可保留 orphaned 诊断，但不得继续冒充关联标注。
- **v1.x 范围仅为** Drawing typed tab、既有 2D 内容的只读显示，以及上述钉版/锚点/
  公差契约；不为只读显示增加隐式模型写事务。
- 自动视图、HLR、section hatch、详图/断裂、GD&T、工程图表格、DWT/DWG/DXF/PDF
  导出及 **PMI authoring** 全部后置。每一项开工均须独立 ADR，并先具备 HLR spike、
  相关 kernel capability 结论及格式/许可裁决；无格式项也须书面记录不适用理由。
- 任何阶段都禁止用 facet silhouette、视口截图或近似投影冒充精确工程图或关联尺寸。

### 2.6 物化几何 artifact 的可视化契约（WP-07/13）

- 每个物化几何 artifact 必须携带显示来源与**实际采用**的网格化参数：

  ```ts
  ArtifactDisplayMetadata {
    sourceOutputRef: OutputRef;       // 含精确 outputRevision 与 RefScope
    tessellation: { chordTolerance: Quantity; angleTolerance: Quantity };
    tessellatorVersion: string;
  }
  ```

  记录实际值而非仅记录请求值；缺失或来源不一致时 artifact 不得进入金标消费路径。
- chord/angle tolerance 是**渲染网格化参数**，不是 ADR-MAP-04 的 `Tolerance`，也不是
  solver/kernel tolerance；它们分别命名、分别进入相应 cache/artifact metadata。
- 显示质量可由 source revision + 实际参数诊断；**测量、质量与导出金标路径必须读取
  有效源几何/其专门导出求值，永不依赖渲染网格或渲染公差**。导出若需网格化，必须
  显式使用自己的版本化参数，不得静默复用 viewer artifact。
- **边分类分两类，不得合并为单一 kind**：
  - **拓扑标志（可持久、可多标签）**：`topologyFlags: Array<"sharp" | "tangent">`
    来自 op/modeling 层的源分类，附 output revision 与拓扑 lineage；一条边可同时是
    sharp 与 tangent（例如解析面交线），**允许多标签**，不得强制单选。
  - **视图相关 silhouette artifact（非持久拓扑）**：剪影/自阴影边**随视图方向
    变化**，是**派生显示 artifact**，必须携带 **projection context**（视图方向/
    相机/投影矩阵 + 源 output revision + 生成参数）。它**不是持久拓扑边**，其
    lineage/cache key **必须包含 projection context**，否则无法复现或安全缓存。
  - `ArtifactDisplayMetadata` 必须区分这两类：拓扑标志持久、silhouette 仅作
    view-dependent artifact 并带投影上下文；**不得把 silhouette 当成持久拓扑身份**。
- renderer 只可消费与过滤分类。未来 tangent-edge 显示模式是 view-flag 选择，**不得由
  renderer 依据 facet 邻接、角度或屏幕像素重新猜测**；新写不接受无来源分类的边。
- section/exploded/LOD/PBR/DanQing 各自独立 ADR 后置；渲染、EDE 与 artifact store 均不
  获得建模执行、特征历史或第二 undo 权威。外观渲染也始终是 projection-plane-only。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| BodyRef/ECInstanceId 属性 + 材料字符串 + 自由 JSON | 拒绝 | split/copy/pattern 后串件；密度与 schema 不可审计 |
| 等 BOM/Drawing UI 开工再补属性、公差与钉版 | 拒绝 | pattern 默认值与 BOM 分组已固化，必然二次迁移并静默改数 |
| **PartId + 版本化 schema/材料库 + 实例继承 + typed Drawing/annotation + artifact 元数据** | **采用** | 与 MAP-03/04、四平面及 AG6+ 域边界一致，前置阻断错误耦合 |
| 把 PMI、图纸与表格全塞入 Part Studio params/JsonProperties | 拒绝 | 无独立版本/权限/事务，污染特征链且无法演进 DrawingService |
| facet 邻接猜边类、facet 剪影/截图生成工程图 | 拒绝 | 显示启发式不是拓扑或精确 HLR，会产生错误关联与假能力 |
| viewer session 状态作为持久外观契约 | 拒绝 | body key 非 PartId，会话状态无版本/config/迁移语义 |

## 4. 后果

### 正面

- Part 属性、材料、配置与实例 lineage 可审计，为 BOM/PDM 提供稳定消费前置。
- 三域公差同源，drawing/PMI 锚点精确或显式失效，避免后补契约造成二次迁移。
- 渲染质量可诊断，金标与显示解耦；tangent-edge 将来只是视图选择，不改模型事实。
- Drawing、BOM、材料库与渲染各自保持产品域边界，不侵入 Part Studio 或几何内核。

### 负面/风险

- 需要版本化 schema、材料引用、命名/实例 lineage、迁移与有效 revision 全链协同；
  任一前置未完成都会合法地阻断 BOM/质量/关联标注，不能为“可用性”静默降级。
- 材料库内容与密度治理、精确版本可用性、源边分类能力均有额外成本；能力缺失必须
  fail-closed，而非回退字符串、最近版本或 renderer 猜测。
- 精确钉版意味着模型演进后旧 drawing 明确保持旧版或要求显式更新，不承诺自动跟随。
-  legacy 显示数据可能只能保留只读，无法可靠升级为 PartId/TopologyRef 语义。

## 5. 迁移与回滚

1. 新记录与 artifact 字段 additive、版本化；迁移须有旧 fixture、dry-run、verify、
   停止判据与回滚，不改写不可变 changeset/Named Version。
2. 旧 body-key/ECInstanceId 属性仅在 lineage 唯一时映射到 PartId；否则标
   `legacy-unresolved` 并要求人工归属，禁止按显示名、顺序或当前句柄猜测。
3. 旧材料字符串仅作显示；映射到完整 MaterialRef 前，质量/BOM 保持 blocked。
   旧自由 JSON/custom table 仅在可唯一恢复 schema 时迁移，否则只读保留。
4. 缺 pattern copy provenance 的旧实例不得按 instanceIndex 补造继承/覆盖；BOM 消费前
   必须完成对账，不能假定历史默认 true 已正确执行。
5. 旧 drawing/PMI 名称或 head 引用只有经显式选择精确版本后才可迁移；0/1/>1 锚点
   规则不变，无法唯一解析即 orphaned/blocked，不自动 nearest 重绑。
6. 缺网格化参数/source revision 的 artifact 标为 legacy display-only；从有效源重建后才
   进入新契约。旧无边分类 polyline 不回推 sharp/tangent/silhouette，不进入新金标路径。
7. 回滚优先关闭新写入口并保留新数据只读；不得回退为 BodyRef 主键、session 外观、
   live-head drawing 或 JsonProperties 新写。不可逆 down-migration 必须 fail-closed。

## 6. 验收（AT-25，另映射 AT-09）

以下均为**待执行验收设计，当前 not-run**：

- **AT-25 Part 身份/schema**：split/merge/copy/fork/restore、composite/cut list 下属性不串；
  记录只以 PartId 为所有者；配置投影可复现；unknown-high-version fail-closed。
- **AT-25 材料/外观**：拒绝自由材料字符串进入质量/BOM；库版本/密度变化可审计；
  相同源几何在不同 render tolerance 下质量一致；session bodyColors 不成为持久事实。
- **AT-25 pattern**：默认 true 与显式 false 均符合契约；seed 继承和 FeatureInstanceId
  override 跨 rebuild/reorder/count change/undo/cold-open 不丢失、不转移；BOM 分组不改错。
- **AT-25 BOM-ready**：最小字段全部 config-resolved；valid revision 才能出数；stale/
  faulted/ambiguous 与 last-healthy 替代均阻断；revision 只读且归 PDM。
- **AT-25 Tolerance/PMI**：草图/drawing/PMI 使用同一 DTO 并往返 11 类型；每个锚点
  0/1/>1/unsupported 正确 fail-closed；记录不进入 feature params/JsonProperties。
- **AT-09 + AT-25 Drawing pin**：typed tab/definition 钉精确 workspace version、output
  revision 与 config；无 head fallback；缺失目标、错误版本与只读打开负例均通过。
- **AT-25 artifact**：每个新 artifact 记录实际 chord/angle、tessellatorVersion 与源
  outputRevision；测量/质量/导出金标不读 render tolerance，渲染细化不改变其结果。
- **AT-25 边分类**：sharp/tangent/silhouette 来自 op/modeling 层并带 lineage；view flag
  只过滤显示；构造负例证明 renderer 不按 facet 邻接补猜。
- 可执行后进入 `scripts/map-harness/corpus/{metadata,drawing,visual}`；触及 iModel/RPC/
  schema/txn 时必须补真栈 e2e，不得以 jsdom-only 宣称通过，并安排独立复核。

## 7. 不宣称

- 不宣称 PartProperties、材料库、外观 assignment、configured-properties UI 或 pattern
  属性复制已经实现；不宣称 BOM/Where Used/PDM/occurrence count 服务已交付。
- 不宣称 Drawing 自动生成、HLR、section/GD&T/表格、PMI authoring 或任何图纸格式导出
  已实现；v1.x 只读显示与契约批准不是这些能力的实现授权。
- 不宣称 artifact 网格化元数据、源边分类、tangent-edge 模式或质量金标隔离已经通过
  AT-25/AT-09；本文所有验收均为 not-run。
- 不宣称材料/格式/字体/库内容许可已获批；相关项仍需独立 Legal/格式裁决并保持 blocked。
- 不改变 ADR-MAP-13 的 config definitions 所有权，不扩张 Stage 0b 范围，不关闭
  Stage 1/G0/G1/G2，也不构成发布、商业 Gate 或独立 ARB/Legal 意见。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（契约草案；验收 not-run）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（材料/格式/分发如涉及） | 待独立结论 | — | 未签（许可项保持 blocked） |
