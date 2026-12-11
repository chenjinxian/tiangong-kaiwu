# ADR（Draft）— P1-A v2 草图 Offset / Fillet / Chamfer

- 标题：P1-A v2 草图 Offset / Fillet / Chamfer 的交互语义、编辑分类
  （relation vs 一次性编辑 vs op 批次）、共享角点顶点问题、约束/尺寸表达、
  契约影响、失败零写与分批证据计划
- 日期：2026-12-10
- 状态：**Draft / Proposed；未批准；不是实现授权、不是证据、不是 Onshape 1:1、
  不是能力/产品启用。无代码。R-SKETCH-07 / R-SKETCH-08 / R-SKETCH-09 只有在
  Owner/ARB 评审并书面采纳本 ADR（或修订版）后才解锁；本文件本身不解锁任何任务。**
- 关联：
  - `AIRR-P1A-S4-EDIT-2026-12-08.md`（Approved (conditional)，条件 C1–C6；
    不是实现授权）
  - `ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`（Trim/Extend/Split/Offset/
    Fillet/Chamfer 总草案；本 ADR 只细化后三者，与总草案冲突时以本 ADR
    提交评审的分歧表 §11 为准，不得选择性引用）
  - `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（Slot/Mirror/Pattern/
    Transform 关系；**本 ADR 不引入 relation**，见 §2）
  - `ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（Owner
    2026-12-05 批准）
  - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`、
    `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（D-21.5/D-21.6/D-21.9
    批次/事务/求解边界）
  - `C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md`、
    `C2-W08-EXTEND-ENDPOINT-MERGE-EVIDENCE-2026-12-10.md`（v2 编辑工具
    实现先例、门、身份/零写口径）
  - `C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md`（删除/共享顶点/拖拽规则）
  - `C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`（v2 尺寸子族/绑定
    形状/minimumDistance 形态）
  - `AG1-SKETCH-SOLVER-STATUS-2026-12-08.md`（solver port 默认 off、映射缺口）
  - `PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-SKETCH-07..09、R-SKETCH-17/18）
  - `OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-08 编辑工具门；DQ-12 auto-driven；
    DQ-17 S3 conformance；DQ-09 Bezier 政策；DQ-01/02 版本列车/发布）
  - `PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md`（Onshape 全量能力、单一管道、
    参数化链、真栈证据）
  - `C5-V1-RETIREMENT-READINESS-2026-12-10.md`（B0-04、TOOL-11）
- 影响仓：`luban-cad/apps/web`（工具/预览/批次构建；Phase 1 主战场）、
  `luban-cad/packages/shared`（仅当选择 §4.2 的 additive 契约项时）、
  私有 `luban-backend/modeling-server`（仓外；严格 parse/事务/求解/持久化）。
  `packages/editor`、`packages/viewer`、`itwinjs-core`、`imodel-native`
  预期不改；不调用 ACIS/TrueForm。

> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0-A `reviewed=5`、`accepted=0`；能力账本 `full=0`
> （`sketchChamfer` 的 `full/partial` 口径矛盾另行登记，见 §11）。
>
> **不宣称**：本 ADR 不宣称三项工具已 v2 实现、已产品启用、已 1:1；不宣称
> `SK-E04/E05/E06` 已采集；Help 语料不是 live 证据；本文件不改变 Gate/Stage/
> release/能力账本/接口冻结。

---

## 0. 摘要与决定索引

### 0.1 决策问题

在 v2 唯一写路径（`applySketchEdit` + solver-neutral IR + 严格 parser）下，
为 Offset / Fillet / Chamfer 定义：

1. 每个工具是 **relation**、**一次性编辑 op**，还是 **工具发出的一批既有
   编辑 op**；
2. Onshape 行为（Help 证据边界）与 v1 实现事实；
3. 源实体/生成实体/顶点/约束的身份、约束继承/删除/新增规则；
4. 共享角点顶点（v2 原语的结构事实）如何不破坏身份与参数化；
5. 契约影响（是否新增 `SketchEditOpV2`、idMap、版本列车、冻结）；
6. 失败零写、一次 undo、Region/输出/冷开；
7. 分批切片、默认 off 门、证据矩阵与回滚。

### 0.2 摘要（提案，不是批准）

1. **三项工具都是一次性几何编辑工具**：toolId 不变（`Sketch.Offset` /
   `Sketch.Fillet` / `Sketch.Chamfer`），每次用户确认 = 一个
   `applySketchEdit` 批次 = 一个 EditTxn = 一次 undo。**不是 relation，
   不是 feature，不新增工具专属 RPC。**
2. **v2 只允许一套写管道**：所有工具通过既有
   `UseSketchSystem.applyV2Edit` → `applySketchEdit`；禁止
   `offsetSketch`/`filletSketch`/`chamferSketch` 第二 RPC、禁止客户端整表
   覆写（v1 `applyUpdate`）、禁止绕过 C2 门/pin/选择权威。
3. **Offset = 工具发出的一批既有 op**：`createEntity`×N +
   `createConstraint`×M；源不动；生成实体/顶点/约束由服务端铸造稳定 ID；
   链/环关节用 `vertexAttachments` 共享**新生成段**顶点（C13；保 profile
   闭合），不是 coincident。Phase 1 **不建立源→生成物的持久 relation**；
   弧/圆偏移的新半径是普通 driving `radius` 尺寸（可被用户改值，但不随源
   半径联动）；直线偏移的“偏移距离”约束依赖 `minimumDistance` 求解映射门
   （§3.1、§10 OD-3）。
4. **Fillet/Chamfer = 工具发出的一批既有 op**：修改两条源曲线的名义几何
   （`updateEntity`）、新建圆角弧/倒角线（`createEntity`，其端点通过
   `vertexAttachments` **共享**修剪后的源端点顶点，而不是只加 coincident）、
   删除旧角点 coincident（若有）、新增强制约束/尺寸（`createConstraint`）。
   它们仍是“有参数”的编辑——半径/距离是普通 driving 尺寸，可由现有尺寸
   编辑改值；但**不是 relation**，不会从源特征/关系账本再生。
5. **关键结构事实（本 ADR 的核心发现）**：v2 原生矩形/多边形/连续线把角点
   表示为**跨实体共享的 `SketchVertexId`**（`vertexAttachments`）。
   `updateEntity` 只允许名义几何/顶点名义位置更新、**顶点角色集合不变**
   （ADR-MAP-21 D-21.6），没有“拆分共享顶点/解除某一 owner”的 op。因此
   Fillet/Chamfer 在共享角点上无法把两条线分别移到两个不同切点/倒角端点。
   **Phase 1 只支持“角点两端顶点互不共享（独立顶点 + coincident/坐标重合）”
   的角点；共享角点稳定 fail-closed。** 建议另立 OD-1：新增
   `splitVertex`（或等价）op 作为后续切片；Owner 若不批，则维持 fail-closed
   或接受“重建一条源线”的身份损失（不推荐）。
6. **闭环/profile 的硬事实**：C13 closed-Region spike 已证明闭合 profile 依赖
   **共享持久 `SketchVertexId`**；仅靠 coincident 约束连接的独立顶点会被判
   open/near-miss（`sketch/profile-near-miss`），不会自动闭合。因此 Fillet/
   Chamfer 的新 arc/line **必须 attach 到修剪后的源端点顶点**，Offset 链/环
   的新段之间**必须共享顶点**；这些都依赖 SK-C13 `vertexAttachments`
   （默认 off）后端启用。C13 未启用时，涉及 profile 的形态 fail-closed，
   不得用 coincident-only 冒充闭合。
7. **首批曲线范围**：line/arc/circle 的 Offset；line-line、line-arc 的
   Fillet；line-line 的 Chamfer。arc-arc、circle→arc 的 Fillet、spline/
   Bezier/conic/ellipse/ellipticalArc/regularPolygon/rectangle/polyline/
   text/image 源一律 fail-closed（§3）。
8. **约束只用 v2 catalog**：`coincident`/`concentric`/`tangent`/`parallel`/
   `equal`/`dimension`（`minimumDistance`/`radius`）。**禁止** v1-only
   `offset`/`mirror`/`slotWidth`；禁止新造求解 kind；禁止把 v1 `distance`
   载荷或数字 ID 原样写入 v2。
9. **无隐藏参数**：设计中没有 `offsetDistance`/`filletRadius`/
   `chamferDistances` 等影子字段；几何进 entities，参数进 dimensions；
   工具设置只是瞬时 UI。预览零写；失败分支不携带 revision/idMap。
10. **一次确认 = 一个批次 = 一次 undo**：多角点/多链的 all-or-nothing 由
   单次 `applyV2Edit` 天然承载；首批建议单角点/单链确认（多选后置，§3/§10）。
11. **默认 off + 证据门**：Phase 1 各切片使用独立 web flag（建议名见 §8.4），
    且必须同时满足既有 `VITE_SKETCH_V2_EDITOR=enforce` +
    `VITE_SKETCH_V2_MODE≠off` + 活动 v2 design pin；`SK-E04/E05/E06` live
    未 accepted 前不标 `F`/1:1。

### 0.3 本 ADR 内部决定索引（草案；不是 Owner 决策）

| 编号 | 主题 | 建议 |
|---|---|---|
| D-OFC-01 | 工具分类 | Offset/Fillet/Chamfer 均 = 工具发出的一批既有 edit ops；非 relation、非新 op（Phase 1） |
| D-OFC-02 | 单一写管道 | 只走 `applySketchEdit`/`applyV2Edit`；禁止第二 RPC/整表覆写 |
| D-OFC-03 | Offset 语义 | 一次性新几何 + 现有约束（无 relation regeneration）；源不动；弧/圆 radius 尺寸；直线距离受求解映射门 |
| D-OFC-04 | Fillet/Chamfer 语义 | `updateEntity` 源曲线 + 新 arc/line（`vertexAttachments` 共享修剪后源端点）+ `tangent`/`radius`/point-point 距离 |
| D-OFC-05 | 共享角点 | Phase 1 fail-closed；OD-1 建议 `splitVertex` op（含同批 draft 引用扩展） |
| D-OFC-06 | 角点发现 | 共享顶点度 2 → 角点；coincident 顶点对；容差内坐标重合（仅发现，不作身份）；度 ≥3/1 拒绝 |
| D-OFC-07 | 旧角点约束 | 仅删除连接两条源曲线角点端点的 `coincident`；不删其它约束；不静默复制/改指 |
| D-OFC-08 | 尺寸表达 | 普通 driving 尺寸；Fillet `radius`；Chamfer 点-点 `minimumDistance`×2；Offset 直线距离受门、弧/圆 `radius` |
| D-OFC-09 | 多选/分组 | 首批单角点/单链；Fillet 多选建议 `equal`×N + 单个 `radius`（待求解证据）；Chamfer 多选后置 |
| D-OFC-10 | 源约束冲突 | 保留并提交求解；over/failed → 零写 + `constraintId`；不自动删/翻转 driving |
| D-OFC-11 | 预览/确认/undo | 预览零写；一次确认一批一次 undo；工具保持活动可连续操作 |
| D-OFC-12 | 失败 | 稳定码 + 零写；不 v1 fallback；不假成功；不回退第二事实 |
| D-OFC-13 | 契约 | Phase 1 shared 无强制变更；`splitVertex`/维度绑定扩展/offset relation 均为独立 OD/CCB |
| D-OFC-14 | 切片 | B3a Offset → B3b Fillet（先独立角点、后共享角点 OD-1）→ B3c Chamfer；B4 高级曲线 |
| D-OFC-15 | 输出/Region/冷开 | designHash 驱动；Region ID-first；冷开重解；无 solved 缓存依赖 |
| D-OFC-16 | 能力/证据 | `SK-E04/E05/E06` not-collected；不改变能力账本；`sketchChamfer` 口径矛盾另案 |
| D-OFC-17 | C13/profile 依赖 | profile 闭合要求共享持久顶点（C13 `vertexAttachments`）；链/环与圆角/倒角端点必须 attach；C13 off 时 fail-closed |

---

## 1. 只读研究事实

> 调研基准：public 工作树（2026-12-09/10，branch
> `stage0b-gate-only-20261202`）与 Onshape Help 语料二次整理。Help 不是 live
> 证据；私有 modeling-server 只按类别级事实引用，不含源码/路径/证据。

### 1.1 Onshape Help 语料（标题/URL/行为）

| 工具 | Help 页面（标题 / 相对 URL） | 语料明确写到的行为 | 未采集（`not-collected`） |
|---|---|---|---|
| Offset | **Offset** — Part Studios > Sketch Tools > Offset，`/Content/Sketch/offset.htm`（快捷键 `o`；162 words / 10 images） | 选择一条或多条曲线；点方向箭头并输入距离（可拖箭头粗调再输入精确值）；**负距离可反向**；回车后继续点其它曲线做等距偏移；支持单实体与链选环。 | 链的相接判定/切线连续语义；环/闭合链的角部连接方式（miter/round/none）；端点 cap；自交裁剪；多链是否同一参数/尺寸联动；与源曲线是否持久联动；undo；错误文案；spline/conic/ellipse 支持。 |
| Sketch Fillet | **Sketch Fillet** — Part Studios > Sketch Tools > Sketch Fillet，`/Content/Sketch/sketch_fillet.htm`（`Shift+f`；445 words / 18 images；页面 desc：“Create fillets or rounds with a specified radius along one or more lines, arcs, or splines.”） | 选一个点或两条草图曲线；弹出半径对话框输入半径；线/顶点/样条三种选择示例；多选同尺寸（第一次输入值成为默认，改第一个值即改全部）；完成后出现虚拟尖点（小空心圆）、保留两线重合约束与半径尺寸；过大显示红色；可拖操纵器或改数值。 | 角点是否必须是共享点/coincident；line-arc 与 arc-arc 的精确切点规则；circle 源；虚拟尖点是否持久实体、能否被尺寸引用；半径默认值与单位；约束管理器中实际出现的约束种类；多选部分失败；undo；错误文案。 |
| Sketch Chamfer | **Sketch Chamfer** — Part Studios > Sketch Tools > Sketch Chamfer，`/Content/Sketch/sketch_chamfer.htm`（343 words / 20 images；页面 desc：“Create bevels by setting the distance to break from the edge.”） | 选顶点或两条边；**两个距离字段**；默认角度 **45°**；填第一个距离，必要时填第二个；多倒角时首个尺寸驱动其余（改第一个值全部选中尺寸同步更新）；过大红色；无法生成黄色警告条；可拖操纵器。 | “distance-angle”模式是否存在（语料只记录两个距离字段 + 45° 默认）；45°/等距是单字段还是双字段联动；虚拟角点/角点标记是否持久；圆弧/样条源；多选部分失败；undo；错误文案。 |

补充事实：`ps-sketch.md` 开头明确“图片全部只剩 `[image: alt]`，大量步骤
（尤其 Sketch Chamfer、Sketch Fillet）是纯截图说明，文字信息有限”。因此
本 ADR 对任何未被文字覆盖的细节一律标 `not-collected`，不据截图/联想补齐。

证据状态（2026-12-10）：`SK-E04` Offset、`SK-E05` Fillet、`SK-E06` Chamfer
在 `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md` 均为
`not-collected / not-started`；W0-A `accepted=0`。**未 accepted 或显式
blocked-evidence 不得标 `F`/1:1。**

### 1.2 v1 实现事实（只读核对）

| 工具 | 入口/纯逻辑 | v1 支持 | 事务/身份/约束口径 | 诚实拒收路径 | 可复用面 |
|---|---|---|---|---|---|
| Offset | `Sketch.Offset`（`SketchOffsetTool.ts`）→ `sketch-offset-logic.ts` | line/arc/circle；两相（先选种子链，后定侧定距）；`collectOffsetChain` 三通道焊接图（coincident(point,point)、共享 point id、弧端点几何重合）；工具默认 `tangentOnly: true`（仅光滑且二价相接处扩展，三价角截断）；距离=光标到种子垂距；第二击打开面板输入精确距离；**circle → 同心圆 R±d**；point/其它 kind 拒收 | 草稿 `buildOffsetDraft` 分配数字 id（实体/约束共用 `maxId+1` 起点）；单线：`parallel` + `distance(源起点, 新线起点)`；单弧/圆：`coincident(center)` + `radius(新半径)`；链 ≥2：逐对发 v1-only **`offset`** 约束 `[offsetA, masterA, offsetB, masterB]`；链桥仅**线↔线**发 `coincident`（弧端点非实体，无法寻址）；提交 `applyUpdate` 整表覆写（可撤销） | `zeroDistance`（d≤1e-6）、`degenerateRadius`（R−d≤tol）、`unsupportedKind`（point/未解算成员）；不检测自交、不裁自交、不做环角部连接；失败时丢弃草稿并回滚 id 计数 | 链提取/切线连续/焊接三通道的**算法意图**；法向偏移/同心半径/端帽数学；测试 fixture（Tutorial 2）；不复用数字 id、整表覆写、v1 `offset`/`distance` 约束 |
| Fillet | `Sketch.Fillet`（`SketchFilletTool.ts`）→ `internal/sketch-fillet.ts` | line-line 角点；line-arc 角点（源弧随 tangent 收窄）；两线虚拟角点（延长交点，要求交点在两线段外且切点落在线段内）；显式 point 端点分离为内联点并清理孤儿 point；默认半径 `DEFAULT_SKETCH_FILLET_RADIUS_MM=5`；点击立即生成，随后可编辑 R 尺寸；连续操作 | 更新两条源线/弧的名义几何（端点回缩/弧扫角收窄）；新 arc；删除旧角点 `coincident`；新增 `coincident(arc.start,lineA)`、`coincident(arc.end,lineB)`、`tangent(arc,lineA)`、`tangent(arc,lineB)`、`radius(arc)`；数字 id 自 `nextId` 起 | `no-corner`、`unsupported`（投影/三线以上共点/整圆/样条）、`degenerate`（平行/共线/近共线）、`radius-too-large`、`invalid-radius`、`outside-segment`；失败返回原实体/约束，不写 | 角点扫描（坐标/coincident 两类）、相切几何公式、错误分类、测试 fixture；不复用整表覆写/数字 id；line-arc 数学可移植 |
| Chamfer | `Sketch.Chamfer`（`SketchChamferTool.ts`）→ `chamferSketchCorner`（同 `sketch-fillet.ts`） | line-line 角点（共享坐标/coincident/显式 point 端点）；默认距离 `DEFAULT_SKETCH_CHAMFER_DISTANCE=5`；点击立即生成；连续操作 | 两条源线回缩 d；新连接 line；新建/保留显式角点 point；删除旧角点 `coincident`；新增 `coincident(chamfer.start,lineA)`、`coincident(chamfer.end,lineB)`、`distance(角点 point, chamfer.start)`、`distance(角点 point, chamfer.end)`（两值相等，登记为对 live 单尺寸的近似）；数字 id | `invalid-distance`、`distance-too-large`、`unsupported`（投影/非 line-line）、`no-corner`；失败原样返回 | 两线回缩/连接线/角点构造、错误分类；**不复用** v1 `distance` 以“线端点 part”为 ref 的载荷（v2 `minimumDistance` 只接受 entity/entity，见 §1.3） |

**共同事实**：v1 三工具全部通过 `useSketchSystem.applyUpdate` → legacy
`updateSketch` **整表覆写**提交；v2 设计行禁止 legacy 写，必须走
`applySketchEdit`。v1 的 `offset` 约束是 4-ref v1-only kind；v2 catalog 没有
`offset`/`mirror`/`slotWidth`。

### 1.3 v2 写路径事实（只读核对）

| 项 | 当前事实（public 源码） | 对本 ADR 的含义 |
|---|---|---|
| `SketchEditOpV2` | `createEntity` / `updateEntity` / `deleteEntity` / `createConstraint` / `updateConstraintDimension` / `deleteConstraint`；SK-C13 additive `mergeVertices` / `transferVertexLineage` / `createEntity.vertexAttachments`；v1.90 Draft relation op `createRelation` / `updateRelation` / `deleteRelation` / `skipRelationInstance`（默认 off，CCB 未签） | Phase 1 三工具全部可用既有 op 组合；唯一可能的新 op 是 OD-1 的共享顶点拆分 |
| 批次语义 | `applySketchEdit` 有序、全有或全无；一次调用=一个 EditTxn/一次 undo；失败零写（ADR-MAP-21 D-21.6/D-21.9）；`SKETCH_EDIT_MAX_OPS_V2=1000`、`SKETCH_EDIT_MAX_BINDINGS_V2=256` | 单链/单角点批次远低于上限；多选/长链仍须算 op 数并 fail-closed |
| `updateEntity` | 只允许名义几何更新；顶点角色集合不变；kind/顶点结构变化走 delete+create（D-21.6） | 拓扑保持可保留 entity/vertex ID；**共享顶点不能分叉**（§1.4） |
| 稳定身份 | 服务端在写事务内分配 `lbid_`；客户端只用 `draftKey`/`draftVertex` 做同批引用；idMap `kind` 目前为 `entity`/`vertex`/`constraint`（+Draft `relation`） | 三工具不铸造 ID；created 实体/顶点/约束的 ID 从 idMap/设计读面获得 |
| 严格 parser | `parseSketchEditRequestV2` + shared `parseSketchDefinitionV2`；unknown key/非法 ref/NaN/超限拒绝；`draftEntity`/`draftVertex` 必须引用同批更早的 `createEntity` | Fillet/Chamfer 的 `radius`/`minimumDistance` 若绑定同批新建 arc/line/point，必须用 `draftEntity`；这是**类型合法但尚无产品先例**的用法，E1 必须证明（§4.4、§10 OD-4） |
| 约束 catalog | 16 manual kinds：`coincident`、`concentric`、`curvature`、`equal`、`fix`、`flow`、`horizontal`、`midpoint`、`normal`、`parallel`、`perpendicular`、`pierce`、`symmetric`、`tangent`、`vertical`、`dimension`；**无 `offset`/`mirror`/`slotWidth`** | 只用 catalog kind；`tangent`/`coincident`/`concentric`/`parallel`/`equal`/`dimension` 足够表达首批 |
| 尺寸子族 | 11 子族含 `minimumDistance`、`angle`、`radius`、`diameter`；`minimumDistance` binding shape = `twoEntities`（`entity`/`entity`），不允许线端点 vertex；`radius` = `circleOrArc` | Chamfer 点-点距离需 point entity 作为 binding（§3.3），或扩展 binding shape（OD-4） |
| v2 尺寸工具已知形态 | C2-W07 证据：`minimumDistance` 支持 point/point、point/line、parallel line/line 的**计划/绑定形状**；无 solver 正确性声明 | 形状可建；求解映射仍是门（§6） |
| v2 原语结构 | 矩形/多边形=多条 line + **共享角点顶点**；连续 line 第二段 `start` attach 到上一段 `end` 持久顶点 | 共享角点是 v2 原生几何的常态（§1.4） |
| profile 闭合身份 | C13 closed-Region spike：闭合 profile 依赖共享持久 `SketchVertexId`；仅 coincident/坐标近接 → open + `sketch/profile-near-miss`，不自动闭合（`C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md` §2.2） | 新 arc/line 与偏移链段必须 attach 共享顶点；C13 是 profile 形态的硬依赖（§1.4） |
| C2-W08 先例 | Trim/Extend/Split 默认 off；同 gate/pin；`commitSketchV2ToolPlan` 唯一提交；拓扑保持 `updateEntity`、拓扑变化 delete+create；共享端点 all-owner；约束显式删除并报告 | 三工具复用同一 gate/提交/预览/失败口径；不新增第二状态 |
| 求解器 | v2 solver port 默认 off；failed/over 零写、under 写但 `outputEligible=false`；fitSpline/conic 与部分尺寸映射 `solver-port/unsupported-*`；drag/accept-as-driven/inference 明确拒绝 | 新增尺寸/约束必须落在已证明映射内；未证明子形态 fail-closed；不自动驱动 |

### 1.4 关键结构事实：v2 共享角点顶点与 `updateEntity` 的边界

**事实链（public 源码）**：

1. v2 轴对齐/对齐矩形与多边形由多条 line 组成，角点通过
   `vertexAttachments` 指向同批 `draftVertex`，即**两条 line 共享同一个
   `SketchVertexId`**（`sketch-primitive-v2-logic.ts` 头注释；第 10–11、
   290–353 行；`sketch-arc-polygon-v2-logic.ts` 第 18–25、593、668 行）。
2. 连续 line 的下一段 `start` attach 到上一段 `end` 的持久顶点
   （`sketch-line-v2-logic.ts` 第 18–20、307 行）。
3. `updateEntity` 只允许名义几何/顶点名义位置更新，**顶点角色集合必须
   不变**；kind/顶点结构变化走 delete+create（ADR-MAP-21 D-21.6）。
   `updateEntity` RPC 类型只携带 `geometry`，不携带顶点结构变更。
4. `mergeVertices` 只能合并，`transferVertexLineage` 只能把 lineage root
   转移给**既有 co-owner**；没有任何 op 能把一个共享顶点拆成两个、或把某一
   owner 的端点迁到新顶点。

**推论**：Fillet/Chamfer 在共享角点上，两条源曲线必须分别终止于两个不同的
切点/倒角端点；而共享顶点只有一个名义位置。因此：

- 不能用 `updateEntity`×2 完成共享角点的圆角/倒角（会把两条线端点拉回同一
  点或产生不符合几何的中间态）；
- 若删除其中一条源线再重建（delete+create），该 line 的 entity ID 退役，
  绑定它的约束/尺寸必须显式删除，且其另一端点若为单 owner 也无法在同批
  `transferVertexLineage` 给新实体（C2-W08 已登记的缺口）；这是有身份损失
  的降级路径，不是 1:1；
- 正确解法是新增一个窄 op（`splitVertex` 或等价）把共享顶点按 owner 分叉，
  或接受共享角点 fail-closed。

**推论 2（profile 闭合）**：C13 closed-Region spike 已证明：闭合 profile
只认同**共享持久 `SketchVertexId`**；仅坐标近接/仅 coincident 的独立顶点
被判 open + `sketch/profile-near-miss`，不会自动闭合。因此：

- Fillet/Chamfer 的新 arc/line 必须用 `createEntity.vertexAttachments` 绑定
  到**修剪后的源端点顶点**（共享身份），不能只加 coincident；否则圆角/倒角
  后闭合矩形会变成 open wire，Region/挤出失效。
- Offset 链/环的相邻新段必须共享顶点（attach 到同批更早的 `draftVertex`），
  不能只用 coincident；否则偏移环不是闭合 profile。
- 这两条都依赖 SK-C13 `vertexAttachments` 默认 off 的后端启用；C13 未启用
  时整批稳定失败、零写（`web-sketch-v2-edit/shared-vertex-unavailable`），
  不得用 coincident-only 冒充闭合。

**结论（本 ADR 提议）**：

- **Phase 1**：只允许“角点两条曲线的端点顶点互不共享”的角点
  （独立顶点 + `coincident`，或容差内坐标重合但仍是独立顶点）。共享角点
  稳定拒绝（`web-sketch-v2-edit/shared-corner-unsupported`），零写。
- **OD-1（建议批准）**：新增 `splitVertex`（草案见 §4.2），带同批 draft 引用
  扩展，作为 Fillet/Chamfer 的第二切片；未批准前不写任何产品代码。
- **不选**：把共享角点伪装成 coincident、按坐标“近似拆分”、或静默删除/
  重建源线并宣称 1:1。

### 1.5 能力/证据/退役现状

| 项 | 事实 | 对 ADR 的含义 |
|---|---|---|
| W0-A `SK-E04/E05/E06` | `not-collected / not-started` | 不得标 `F`/1:1；ADR 批准 ≠ 证据通过 |
| `docs/parity/CAPABILITY-LEDGER.md` `ui.sketchChamfer` | `partial`（“UI 入口可用；全量七维证据未审计”） | 不得因本 ADR 宣称 full |
| `apps/web/.../internal/capabilities.ts` `sketchChamfer` | `'full'`（注释称“首切片…真栈绿”） | **与 ledger 的 `partial` 矛盾**；与 `sketchSlot` 伪 full 同类问题，另案修正（DQ-05 口径） |
| `sketchOffset`/`sketchFillet` 能力行 | 无独立能力行（仅工具存在） | 不得用一行概括三项；实现后按工具登记 |
| C5 | TOOL-11 / B0-04：Offset/Fillet/Chamfer 无 v2 写路径；ADR Draft；SK-E01..E06 not-collected | 删除 v1 工具前必须有 v2 等价 + 真栈证据；本 ADR 不改变 C5 |
| 决策队列 DQ-08 | “Trim/Extend/Split 追认；Offset/Fillet/Chamfer 在 `minimumDistance`/`angle` 求解映射评审后开启，未通过子形态 fail-closed” | 本 ADR 与该建议一致，并细化到子形态 |

---

## 2. 问题与范围：relation vs 一次性编辑 vs op 批次

### 2.1 三项工具的归类（提议）

| 工具 | 归类 | 理由 | 拒绝的替代 |
|---|---|---|---|
| Offset | **工具发出的一批既有 edit ops**：`createEntity`×N（链/环关节 `vertexAttachments` 共享新生成段顶点） + `createConstraint`×M | 源不动、生成新几何；Help 未证明源→偏移持久联动；v1 是一次性快照；relation 会引入实例账本/skip/编辑入口，但当前没有 live 证据支持“编辑源偏移跟随”；一次性几何仍可被普通尺寸参数化（弧/圆半径） | ① Offset relation（source-linked；无 live 证据，且关系账本只覆盖 Mirror/Pattern/Slot）；② 新 `offsetSketch` RPC；③ 客户端整表覆写；④ v1 `offset` 约束 |
| Fillet | **工具发出的一批既有 edit ops**：`updateEntity`×2 + `deleteConstraint`（角点 coincident） + `createEntity`（arc，`vertexAttachments` 共享修剪后端点） + `createConstraint`（tangent×2/radius） | 修改源曲线本身是编辑语义（Onshape 不另存一个“圆角特征”关系）；半径由普通 `radius` 尺寸参数化；关系账本无对应 kind；已有 v1 数学可复用 | ① Fillet relation；② 新 `filletSketch` RPC；③ 仅创建 arc 不修剪源线（几何重叠，假成功）；④ 用采样/折线近似 |
| Chamfer | **工具发出的一批既有 edit ops**：`updateEntity`×2 + `deleteConstraint` + `createEntity`（chamfer line，`vertexAttachments` 共享修剪后端点；角点/leg points） + `createConstraint`（legPoint coincident + point-point minimumDistance×2） | 同 Fillet；两距离是普通尺寸；无关系 kind | ① Chamfer relation；② 新 `chamferSketch` RPC；③ 只建连接线不修剪源线；④ 45° 用假 angle 约束凑 |

**明确边界**：

- **不是 relation**：三项工具都不写 `SketchDefinitionV2.editRelations`，不产生
  relation-owned 实体，不进入实例账本，不使用 `idMap.kind:"relation"`。
  这与 Slot/Mirror/Pattern 的 relation 设计（`ADR-P1A-SKETCH-RELATIONS-DRAFT-
  2026-12-10.md`）**正交**；Offset 不是 Slot，Fillet/Chamfer 也不是
  Mirror/Pattern。
- **不是 feature**：F-3 的 3D Fillet/Chamfer 是特征域（`R-FEAT-02`），
  与草图圆角/倒角是不同能力；本 ADR 不触碰特征求值/内核圆角。
- **不允许第二 RPC 管道**：所有写入必须经 `applySketchEdit`；工具层只构造
  批次。任何“先算好整张草图再 updateSketch”的 v1 行为在 v2 面禁止。

### 2.2 一次性几何编辑 vs 持久关系的取舍

| 语义 | 一次性编辑（本提案） | 持久 relation（拒绝/后置） |
|---|---|---|
| 源变化后生成物跟随 | 无 relation 级 regeneration；普通约束（parallel/concentric/distance）可能传播部分源编辑；弧/圆半径与偏移距离**不会按源重算** | 跟随（需 regeneration/账本/参数重算） |
| 参数化编辑 | 尺寸可改（radius/distance） | relation 参数 + 尺寸双入口，需裁决单一事实 |
| 下游身份 | 生成实体/顶点/约束稳定 ID，删除即失效 | 需实例账本/skip/tombstone |
| 证据要求 | Help + v1 数学 + 真栈 | 额外需要 live 证明 Onshape 存在可编辑持久关系 |
| 契约成本 | Phase 1 零/极小 | 新 kind/账本/parser/CCB/迁移 |
| 结论 | **提议** | Offset 无证据；Fillet/Chamfer 无对应 kind；不选 |

> 如果未来 `SK-E04` live 证明 Onshape 的 Offset 是可编辑持久关系（改源偏移
> 跟随），另立 relation ADR（新增 kind），不得在本 ADR 上偷偷加载。

---

## 3. 语义决策表（子行为逐项）

> 每表列：子行为 / 选项 / 依据（Onshape Help、v1 代码、内核/求解限制）/
> **建议** / 拒绝的替代。凡 Help 没有文字依据的，标 `not-collected`。

### 3.1 Offset

| 子行为 | 选项 | 依据 | 建议（R） | 拒绝 |
|---|---|---|---|---|
| 调用形态 | 选中曲线→点工具；点工具→选曲线 | Help 只写“选一条或多条曲线；点方向箭头并输入距离”；预选/后选顺序未采集 | 两相：先选种子链（即时高亮），再定侧+精确距离；与 v1 工具一致 | 单相“选中即用上次距离”（无证据）；gizmo-only（无证据） |
| 链/环判定 | ①相接焊接图全连通；②只沿 G1 光滑相接扩展；③任意相邻 | v1 `collectOffsetChain` 默认 `tangentOnly:true`（只沿光滑且二价相接扩展，三价角截断）；Help 只说“链选环”，未定义 | **G1 + 二价**扩展；三价及以上分支点截断；闭合回到种子且全 G1 → 环 | 任意相邻/全连通（会把矩形基底拉进链，v1 已登记）；按屏幕距离猜链 |
| 环（闭合链） | 允许/拒绝 | Help 提到“环”；未写环的角部处理 | Phase 1 允许**全 G1 的闭合环**；含锐角/非光滑角的环 fail-closed（`offset-corner-unsupported`） | 用 miter/round 自动连接锐角（无 live 证据）；自动裁剪自交 |
| 源 kind | line / arc / circle / 混合 line+arc 链 | v1 支持 line/arc/circle；Help 未列 kind 白名单 | Phase 1：line、arc、circle 单实体；line+arc 的 G1 链；circle 仅单成员环 | spline/Bezier/conic/ellipse/ellipticalArc/regularPolygon/rectangle/polyline/text/image（无精确/无求解/无输出证据）；circle+链混合 |
| 距离符号/侧 | ①光标侧定侧，输入正距离；②允许负输入反向；③持久方向字段 | Help 明确“负距离也可反向”；v1 用光标侧定侧，输入 d>0 | 光标侧给出默认侧；精确输入允许有符号值（负值相对光标侧反向）；|d|>tol；**方向不落库**（几何自身编码侧） | 存 `side`/`direction` 字段（第二事实）；负数静默取绝对值 |
| 精确距离 | 光标距直接落库 vs 面板输入 | v1 已改面板精确输入（光标含亚像素误差）；Help 写“输入距离” | 面板输入精确值；预览按光标距实时，提交用输入值；零/非有限拒绝 | 光标距直接落库（与距离尺寸冲突）；隐藏默认距离 |
| 角部连接/cap | none / miter / round / 端点 cap | Help 未写；v1 非相切拐角留缝由 coincident 桥接，弧端点不桥 | Phase 1 **none**：只偏移各段，G1 链用**共享顶点**（attach）桥接；锐角 fail-closed；开放端点无 cap | miter/round（无证据）；用折线补角（假精度）；coincident-only 桥（profile 变 open） |
| line 偏移距离约束 | ①`parallel` + `minimumDistance(line,line)`；②`parallel` only（不锁距）；③point/line 距离变体；④无约束裸几何 | v2 catalog 有 `parallel`/`dimension minimumDistance`（twoEntities）；C2-W07 计划支持 parallel line/line 形状；solver 映射未公开证明；v1 用 `parallel + distance(点,点)` | ①为首选；**仅在 line-line `minimumDistance` 求解映射评审通过后启用**；未通过则 fail-closed（`unsupported-dimension`），不提交“只平行不锁距”的半吊子约束 | ②（距离会被拖动改变，假参数化）；④（无参数化）；v1 `offset` 约束（v2 无） |
| arc/circle 偏移 | 同心 R±d + 半径尺寸 | v1 已 live 圆=同心圆；v2 catalog `concentric` + `radius` | `concentric(源,新)` + `radius(新)=R±d`（driving）；R−d≤tol → fail-closed | 只改半径不同心；用 `equal` 冒充半径差 |
| 链桥 | 共享顶点 vs coincident vs 无 | C13 closed-Region spike：仅 coincident/坐标近接 → open + `sketch/profile-near-miss`，不自动闭合；v2 line/polygon 先例用 `vertexAttachments`；C13 默认 off | **共享顶点**：每个新段 `start`（或环的闭合端）用 `vertexAttachments` attach 到同批更早生成段的 `draftVertex`；C13 未启用时链/环 fail-closed（`shared-vertex-unavailable`）。line-arc/arc-arc 桥不另加 `tangent`（构造上 G1，加约束可能冗余/过约束；live 后再定） | coincident-only 桥（open wire，不能 Region/挤出）；无桥（链断开）；`tangent` 堆叠（可能过约束） |
| 自交/退化 | 检测并拒绝 / 忽略 | Help 未写自交裁剪；v1 只查半径坍缩与 d≈0 | Phase 1：d≈0、R−d≤tol、相邻偏移段在关节外相交、环反向 → fail-closed；**不做全局自交裁剪**（`not-collected`） | 静默保留自交；自动裁剪（无证据/无算法门）；改小距离掩盖 |
| 多链 | 一次一条 / 一次多条 / 全部 all-or-nothing | Help：回车后继续点其它曲线；未写是否同一尺寸/同一 undo | 一次一条链一个批次；提交后工具保持活动，回到选链相；每条链独立 undo | 多链强绑一个参数（无证据）；多链一个批次（部分失败语义未证） |
| 生成实体 ID/lineage | 新 ID、无源 lineage | v2 ID 只由服务端铸造；无 relation | 新 entity ID；链内关节共享**新生成段**的顶点（不是源顶点）；开放端点为新顶点；**不建立源→生成物 lineage**；源删除不影响已生成偏移；不 tombstone 源 | 复用源 ID；复制源 lineage；relation 账本；用源顶点做链桥（会把源拖进生成链） |
| 生成实体 origin/class | 服务端 origin；class 随源/构造 | `createEntity` 不携带 origin；entityClass 显式；v1 offset 生成 normal 实体（无 construction 选项） | class 随源（construction 源→construction 偏移；混合 class 链 fail-closed）；origin 由服务端决定，**不宣称**可设为 `constructor` | 把生成物伪装 `origin:"relation"`；无视 class 混链 |
| 源约束/尺寸 | 保留 / 删除 / 复制 | v1 源约束不动；关系账本才复制内部约束 | 源约束/尺寸**完全不动**；不复制到生成物。生成物上的 parallel/concentric/distance 是普通用户约束，源移动时可能按约束传播；但**不按源重算偏移距离/半径**（无 relation regeneration），用户可编辑/删除这些约束 | 复制源约束（假联动）；删除源约束；宣称 relation 级跟随 |
| 参数联动 | 无 / relation / 表达式 | Help 未证明；v1 无 | Phase 1 **无 relation 级联动**；普通约束可传播几何变化；弧/圆半径尺寸可独立编辑，不按源半径重算；未来 live 证明源联动后另立 relation ADR | 用表达式变量自动联动（Phase D 未就绪，默认 off）；宣称 offset relation |
| 上限 | 无界 / 硬上限 | v2 `SKETCH_EDIT_MAX_OPS_V2=1000`；v1 count 上限无关 | 每链成员数/生成实体数/约束数/批次数有硬上限（值由 Owner/CCB 定）；超限 fail-closed 不截断 | 无界载荷；静默截断 |

### 3.2 Fillet

| 子行为 | 选项 | 依据 | 建议（R） | 拒绝 |
|---|---|---|---|---|
| 角点选择 | ①顶点；②两条曲线；③一个 sketch point | Help：选一个点或两条曲线；线/顶点/样条三示例 | Phase 1 主入口=顶点（度 2）或两条曲线；曲线对需找到 coincident/容差重合的**独立**端点对；共享顶点角点识别后稳定拒绝（§1.4）；point 实体可作为点击目标但不作为唯一角点事实 | 只按屏幕距离选最近坐标（无身份）；允许度 ≥3 的角点（歧义）；把共享顶点角点当可编辑 |
| 支持曲线对 | line-line / line-arc / arc-arc / circle | Help：线/弧/样条；v1：line-line、line-arc；arc-arc 未做；circle 会 kind 变化 | Phase 1 line-line、line-arc；arc-arc 后置（§9/B4）；circle 源 fail-closed | arc-arc 首切片（数学/证据未做）；circle→arc 自动 delete+create（身份损失） |
| 共享角点 | 支持 / fail-closed / delete+create / 新 op | v2 原语共享顶点（§1.4）；无拆分 op；updateEntity 不能分叉 | **Phase 1 fail-closed**；OD-1 批准后以 `splitVertex` 支持；delete+create 仅作为 Owner 明确接受身份损失的备选（不推荐） | 坐标近似拆分；静默重建源线；把共享顶点当 coincident |
| 独立角点 | 支持条件 | v1 角点=坐标/coincident；v2 顶点身份可用 | 两曲线端点顶点均为**单 owner**（或各自只被本曲线拥有）且由 coincident/坐标容差配对；近端点不得有第三方 co-owner | 移动有第三方 co-owner 的顶点（all-owner 语义会改无关几何） |
| 半径输入/默认 | ①对话框先输半径；②点击立即用默认，随后改 R 尺寸；③拖操纵器 | Help：弹出半径对话框；v1 live：点击立即生成默认 R 并显示可编辑尺寸（无对话框）；默认值 Help 未写 | 工具设置面板给半径（默认 5 mm，v1 值；**不宣称 1:1 默认**）；点击角点立即用当前值生成；随后双击 R 尺寸改值；连续操作 | 强制先弹模态对话框（v1 live 不符）；0/负/NaN 半径 |
| 修剪行为 | 修剪源曲线 / 不修剪 | Help 隐含圆角替换角点；v1 修剪两线到切点/源弧扫角；虚拟尖点在原角点；C13 spike：profile 闭合需共享顶点 | 两源曲线名义几何更新到切点；端点 vertex ID 保留（独立角点路径）；源弧收窄 startAngle/sweep；新 arc 用 `vertexAttachments` 共享这两个端点顶点（保 profile 闭合）；虚拟尖点仅显示 overlay（Phase 1 不持久化） | 不修剪只叠加 arc（重叠假成功）；持久化无约束的虚拟 point（无证据，污染设计）；coincident-only（open wire） |
| 约束插入 | tangent/radius/equal + 共享端点 | Help：保留两线重合约束与半径尺寸；v1：coincident×2 + tangent×2 + radius；v2 catalog 支持；C13 spike 要求共享身份 | 删除旧角点 `coincident`（仅连接两源端点的那一条；否则求解器会把两个切点拉回一起）；新 arc 创建时 `vertexAttachments` 绑到两条源曲线的修剪后端点顶点（共享身份，**不再加 coincident×2**）；新增 `tangent(arc,lineA)`、`tangent(arc,lineB)`、`radius(arc)`（driving） | coincident×2 替代共享身份（open wire）；用 `equal` 冒充 tangency；不建 radius（失去参数化）；复制源约束 |
| line-arc 特化 | 同 line-line / 特殊 | v1 有 `computeFilletLineArcGeometry`（内切/外切候选，源弧收窄）；Help 有弧示例但无公式 | 复用 v1 line-arc 数学（移植、重测）；新 arc 一端 attach 到 line 端点、另一端 attach 到源 arc 的 start/end 顶点；约束为 tangent 对 line 与源 arc + radius | 用 line-line 公式硬套弧；采样近似；coincident-only |
| 多选同半径 | ①每角独立尺寸；②`equal`×N + 单 `radius`；③表达式变量 | Help：首个尺寸驱动其余；v1 无多选；v2 catalog 有 `equal`；表达式 Phase A 默认 off、Phase D 未做 | Phase 1 单角点；多选后置。多选切片建议 **`equal`（各圆角弧 ↔ 首个弧）+ 单个 `radius`**，以实现“改首个全部更新”；若 solver 对 arc equal 映射未证明则退回独立尺寸并登记差异 | 多选一个批次但各尺寸不联动（与 Help 不符）；用表达式变量（Phase D 未就绪）；部分成功 |
| 过大/退化 | 拒绝 / 红/黄预览 | Help：过大红色；v1：`radius-too-large`/`degenerate`/`outside-segment`/`invalid-radius` | 本地预览红/拒绝；`radius>=min(可用长度)`、θ≤1e-4 或 ≥π−1e-4、平行/共线、切点越界 → fail-closed | 提交后 solver 猜；自动缩小半径 |
| 源约束冲突 | 保留求解 / 自动删 / 自动 driven | Help 未写；D-R4 只对新尺寸过定义自动 driven，执行层未批（DQ-12） | 保留并提交求解；over/failed → 零写 + `constraintId`；**不自动删除/翻转 driving**；D-R4 执行层批准后可对**新建 R 尺寸**显式 acceptAsDriven | 静默把 R 改 driven；删除冲突尺寸；假成功 |
| 构造几何 | 生成 normal / construction | v1 有 construction 选项；但 construction 圆角弧会开环，破坏 profile | Phase 1 生成 **normal** arc；不沿用 construction 开关（Open profile 风险）；源为 construction 的角点 fail-closed 或另案 | 生成 construction 弧却宣称 profile 闭合；混合 class |
| C13/profile 依赖 | 必须/可选 | C13 `vertexAttachments` 默认 off；C13 spike 证明共享身份是闭合条件 | B3b 必须启用 C13（后端）；C13 off → 整批零写 `shared-vertex-unavailable`，不降级 coincident-only | 用 coincident-only 生成“能看但不可挤出”的 open wire；跳过 C13 证据 |
| 上限 | 无界 / 硬上限 | v2 批次上限 | 单批角点数/约束数有上限；超限拒绝 | 无界 |

### 3.3 Chamfer

| 子行为 | 选项 | 依据 | 建议（R） | 拒绝 |
|---|---|---|---|---|
| 模式 | ①等距（45°）；②两距离；③distance-angle | Help：两个距离字段；默认 45°；**未写** distance-angle 模式 | Phase 1 支持等距（d1=d2，UI 单字段）与两距离（d1≠d2，两字段）；落库仍是**两个独立 driving 距离**，创建后改一个会破坏 45°（已知差异；等距联动需 `angle`/表达式，OD-4/OD-9）；distance-angle 标 `not-collected`，不实现 | 发明 distance-angle UI/`angle` 约束；只支持 45° 却宣称全模式；用假 angle 约束锁 45° |
| 选择 | 顶点 / 两条边 | Help：顶点或两条边；v1：仅 line-line 角点 | Phase 1 顶点（度 2 的 line-line）或两条 line；line-arc/arc 源 fail-closed | line-arc 首切片（Help 有弧但无数学/证据）；按坐标选边 |
| 共享角点 | 同 Fillet | 同 §1.4 | Phase 1 fail-closed；OD-1 `splitVertex` 后支持 | 静默重建源线 |
| 修剪 | 两线回缩 d1/d2 + 新连接线 | v1：两线回缩 d + 新 line；Help：按距离断开；C13 spike：profile 闭合需共享顶点 | 两线名义回缩；新 line 用 `vertexAttachments` 共享两条源线的修剪后端点顶点（保 profile 闭合）；端点 vertex ID 保留（独立角点路径） | 只加 line 不回缩（重叠）；回缩但不连接；coincident-only（open wire） |
| 距离尺寸绑定 | ①point-point `minimumDistance`（构造点实体）；②扩展 `minimumDistance` 为 vertex/vertex；③`angle`+单距离 | v2 `minimumDistance` 只接受 entity/entity；v1 用 `distance(pointId, lineEndpoint part)`；C2-W07 point/point 形状可用；`angle` solver 映射未证 | Phase 1 用 ①：创建构造 point 实体（原角点、两个 leg 点），`minimumDistance(cornerPoint, legPoint)`×2（driving）；legPoint 用 `coincident` 绑到**已共享的**倒角/源线端点顶点（legPoint 是独立非 profile 顶点，不改变 profile 的共享身份，也不把 profile 顶点抬到 3 owner）。若同批 `draftEntity` 尺寸绑定 E1 失败，则子形态 gated（OD-4） | ②（需新 binding shape/契约，非 Phase 1）；③（angle 映射未证，且 45° 可由 d1=d2 表达）；v1 线端点 ref（v2 非法） |
| 角点参考点 | 持久构造 point / overlay / 复用源顶点 | v1 保留/新建角点 point；Help：角点标记；是否持久未证 | Phase 1 持久化**construction point** 作为两距离的基准与虚拟角点参考；它是新实体，不参与 profile | 把显示标记当几何事实；无基准的裸距离 |
| 约束插入 | tangent/radius/equal + 共享端点 | v1：coincident×2 + distance×2；Help：两个距离字段；C13 spike 要求共享身份 | 删除旧角点 `coincident`（否则会把两个回缩端点拉回一起）；新 chamfer line 创建时 `vertexAttachments` 绑到两条源线的修剪后端点顶点（共享身份，**不再加 coincident×2**）；两个 driving `minimumDistance`（point-point）+ legPoint coincident；不新增 `angle` | coincident×2 替代共享身份（open wire）；`equal` 冒充距离联动；只建一个距离却显示两字段 |
| C13/profile 依赖 | 必须/可选 | C13 `vertexAttachments` 默认 off；C13 spike 证明共享身份是闭合条件 | B3c 必须启用 C13（后端）；C13 off → 整批零写 `shared-vertex-unavailable` | coincident-only 的 open chamfer；跳过 C13 证据 |
| 多选 | 同 v1 单角 / 首批多选 / 后置 | Help：多倒角首个尺寸驱动其余；v1 无多选；距离尺寸无法用 `equal` 联动 | Phase 1 单角点；多选后置；多选若做，需要“单尺寸驱动多个距离”的表达（表达式/新维度角色），未决前列 OD | 多选各自独立尺寸却宣称“改首个全部更新”；部分成功 |
| 退化/过大 | 拒绝 / 黄警告 | Help：过大红、无法生成黄色警告；v1：`distance-too-large`/`invalid-distance` | d≤tol、d≥该角**最终剩余段长**、两线平行/共线、无法连接 → 本地拒绝（红/黄），零写 | 提交后猜；自动缩短 |
| 构造几何 | normal / construction | 同 Fillet | 生成 normal chamfer line；角点基准 point 用 construction | normal 源 + construction 连接线开环 |
| 上限 | 无界 / 硬上限 | v2 批次上限 | 单批角点/实体/约束上限；超限拒绝 | 无界 |

### 3.4 与 v1 行为差异（必须登记，不得静默）

| 差异 | v1 | 本提案 v2 | 处理 |
|---|---|---|---|
| Offset 链距离约束 | 链 ≥2 发 v1 `offset` 约束；单线 `parallel+distance` | 链成员各自 `parallel`/`concentric` + 可选 distance；无 `offset` kind | 有意差异；能力账本/证据登记 |
| Offset 链桥 | 仅线-线 coincident，弧端点不桥 | 新段之间一律**共享顶点**（`vertexAttachments`，profile 闭合所需） | 有意改进；需 C13 + 真栈证明；coincident-only 会造成 open wire |
| Offset 负距离 | 输入 d>0，光标侧定侧 | 允许有符号输入 | 与 Help 文字一致；需 live 采负数 UI |
| Fillet 角点拓扑 | 坐标/coincident 即可；显式 point 端点可分离并清理孤儿 | 共享 vertex 或端点 owner≥2（含显式 point 共 owner）fail-closed（Phase 1） | 有意差异；OD-1/后续显式 point 处理另案 |
| Fillet 虚拟尖点 | 不持久化（仅移除角点） | display-only overlay；默认不持久化 | 待 SK-E05 |
| Fillet 角点约束呈现 | Help 写“保留两线重合约束与半径尺寸” | v2 用共享顶点身份表达重合，**不新增 coincident 约束**；约束管理器呈现会不同 | 有意差异；SK-E05 live 若要求 coincident 可见/可删，另案（不得同时加共享身份+coincident 造成冗余） |
| Fillet/Chamfer 构造开关 | `constructionMode` 可把新 arc/line 设 construction | Phase 1 生成 normal；构造源 fail-closed | 有意差异（保持 profile 闭合）；OD-13 |
| Fillet/Chamfer 端点连接 | v1 coincident 约束 | v2 共享顶点 attach（C13），coincident-only 不再使用 | profile 闭合硬要求；C13 依赖 |
| Chamfer 距离 | `distance(角点, line endpoint)` | point-point `minimumDistance` + 构造点 | 契约映射差异；不得复用 v1 载荷 |
| 提交 | `updateSketch` 整表覆写 | `applySketchEdit` 批次 | 硬约束 |

---

## 4. 契约影响

### 4.1 Phase 1（仅既有 op）：shared 无强制变更

- 不新增 `SketchEditOpV2` kind；不新增 `SketchDefinitionV2` 字段；不新增
  relation kind/实例账本；不新增 `idMap.kind`；不改
  `SKETCH_DEFINITION_KEYS` / `SKETCH_ENTITY_ORIGINS`。
- 不新增 shared 错误码；工具用 **web-local** 稳定码
  （`web-sketch-v2-edit/*`，§7）并透传后端既有稳定码
  （`sketch/edit-batch-invalid`、`sketch/entity-in-use`、
  `sketch/solver-unavailable`、`solver-port/unsupported-*` 等）。
- 几何纯函数的位置（需 ARB 确认，见 OD-14）：
  - **S-A（Phase 1 建议）**：放 `apps/web/src/modules/part-studio/internal/`
    纯模块（确定性、无 RPC/store），web 预览与批次共用；后端只做严格
    parse + solve，不重算编辑意图。此时 shared 零变更、冻结零变更。
  - **S-B（总草案 E-02 方向）**：若要“web 与 backend 共用同一纯函数”，
    需在 `packages/shared/src/modeling/` 新增模块并从 `modeling/index.ts`
    导出；这是 **additive shared modeling-contract** 变更，必须更新
    `docs/architecture/modeling-contract-freeze.json` 并跑
    `check-modeling-freeze`；不涉及 RPC，仍不得跳过 ARB/CCB 评审。
- 本 ADR 不把 S-A/S-B 的取舍当作已决；Phase 1 建议 S-A，只有在出现第二个
  消费者（服务端重算意图/离线校验）时才升级 S-B。
- **C13 运行依赖**：Offset 链/环、Fillet、Chamfer 的 profile 形态都依赖
  `createEntity.vertexAttachments`（SK-C13 additive，默认 off）。这是**后端
  能力门，不是 shared schema 变更**（op 已存在）；C13 未启用时相应批次零写，
  不得用 coincident-only 降级。B3a 单实体（line/arc/circle）不依赖 C13。

### 4.2 可能需要的 additive 契约（独立决策；未批准不得写）

| 项 | 草案形状（非冻结） | 影响 | 触发条件/OD |
|---|---|---|---|
| `splitVertex`（共享角点拆分） | `{ kind:"splitVertex", opId, vertexId: SketchVertexId, ownerEntityId: SketchEntityId, ownerRole: SketchVertexRole, newVertexNominal: SketchPoint2, draftKey: string }`；把指定 owner 从共享顶点分离，服务端铸造新 vertex ID；原顶点保留给其余 owner（survivor 规则见 §5.1）；同批 `draftVertex` 允许引用该 `draftKey`（需扩展 parser 的“draftKey 必须来自更早 createEntity”为“来自更早 createEntity 或 splitVertex”） | `SketchEditOpV2` union/`SKETCH_EDIT_OP_KEYS`/`v2-fields`/idMap/后端事务/冻结/bundle；新稳定码 | OD-1；Fillet/Chamfer 共享角点 |
| `minimumDistance` vertex/vertex binding | 在 `minimumDistance` 的 `DimensionBindingShape` 增加 `twoVertices`（`vertex`+`vertex`），或新增独立子族；仅用于 Chamfer/Offset 端点距离 | shared catalog/parser/dispatcher；solver 映射；CCB | OD-4；Chamfer 距离表达替代 |
| Offset relation | 新增 `offset` relation kind（source chain/distance/side/cap/实例账本） | 关系账本/regeneration/编辑入口/迁移；远大于 Phase 1 | OD-2；仅当 SK-E04 live 证明持久联动 |
| line-line `minimumDistance` 映射（无契约变化，但求解门） | 无需 schema；需要 backend solver 映射 + conformance | 私有求解器/证据；不改变公共契约形状 | OD-3/DQ-08/DQ-17 |

> `splitVertex` 草案的最大风险是**同批引用**：新 arc/line 的
> `vertexAttachments` 需要绑定到被分叉出的新顶点，而新顶点 ID 由服务端铸造。
> 若不扩展 draft 引用，就只能把操作拆成两个批次（两次 undo），违反一次操作
> 组；或退回 delete+create（身份损失）。因此 OD-1 必须同时批准 draft 引用
> 扩展，否则不建议实现该 op。

### 4.3 `applySketchEdit` 事务分组与 idMap

- **一次用户确认 = 一个 `applySketchEdit` 请求 = 一个 EditTxn = 一次 undo**。
  批次有序、全有或全无；solver 在事务外；事务内只做 reparse/ID 分配/一致性
  写（ADR-MAP-21 D-21.5/D-21.9）。
- **Offset 批次顺序（建议）**：`createEntity`（源链成员逐个，顺序=链序；第二
  段起 `start` 用 `vertexAttachments` attach 到上一段 `end` 的 `draftVertex`；
  闭合环的最后一段 `end` attach 到第一段的 `start`）→ `createConstraint`
  （parallel/concentric/radius → 距离）。所有 `createConstraint` 用
  `draftEntity`/`draftVertex` 引用同批生成物。
- **Fillet 批次顺序（建议）**：`deleteConstraint`（旧角点 coincident）→
  `updateEntity` A → `updateEntity` B → `createEntity` arc（`vertexAttachments`
  start←A 端点、end←B 端点；此附着按**批次内已更新**的顶点名义位置校验）→
  `createConstraint`（tangent×2 → radius）。删除在前避免 solver 把角点拉回。
- **Chamfer 批次顺序（建议）**：`deleteConstraint`（旧角点）→
  `updateEntity` A/B → `createEntity` chamferLine（`vertexAttachments`
  start←A 端点、end←B 端点）+ cornerPoint + legPoints（固定顺序）→
  `createConstraint`（legPoint↔共享端点 coincident → minimumDistance×2）。
- **idMap**：Phase 1 只用既有 `entity`/`vertex`/`constraint`；`draftKey` 只
  批次内有效，不持久、不跨批次复用；工具不铸造 `lbid_`。服务端返回的稳定
  ID 用于后续显示/选择，不写回工具的内部持久状态。
- **多角点/多链**：同一源 entity 在一个批次内只发一次 `updateEntity`
  （合并所有修剪/回缩到最终几何）；不得对同一 entity 发多次互相覆盖的
  update。顺序与合并结果必须确定性可测（当前首批单角点/单链，仍按此规则
  预留）。
- **失败**：失败分支不得携带 `sketchRevision`/`designHash`/`idMap`；错误必须
  定位 `opIndex`/`opId`/`path`；工具零本地推进、不清空可重试的拾取状态以外
  的东西。

### 4.4 严格 parser / fail-closed 规则

- 所有批次必须通过 shared `parseSketchEditRequestV2`；未知键/非法 ID/NaN/
  非有限/超限/重复 draftKey 一律 `rpc-v2/*` 零写拒绝。
- 维度绑定：
  - `radius` 绑定同批新建 arc/circle 必须用 `draftEntity`；
  - `minimumDistance` 绑定点实体（角点/leg）必须用 `draftEntity`；
  - **同批 draft 尺寸绑定是类型合法但无产品先例的用法**（C2-W07 的尺寸都
    绑既有实体）；E1/真栈必须证明后端 resolve/求解接受；不接受则该子形态
    gated，不得改成两批写。
- 禁止：v1 `offset`/`mirror`/`slotWidth`、`distance` 线端点 part、数字 ID、
  坐标反推身份、external refs、relation rows、solved/area/index 字段、
  `class:"reference"`、未批准 kind。
- 共享角点守卫：工具在派发前检查角点两端顶点的 `sharedOwners`；只要任一
  角点端点的 owner 数 **≥2**（无论 co-owner 是另一条角点曲线还是第三方）→
  `web-sketch-v2-edit/shared-corner-unsupported`，零写。Phase 1 只接受每个
  端点顶点恰由单一线/弧拥有（独立顶点 + coincident/坐标配对）。
- C13 守卫：链/环、Fillet、Chamfer 批次需要 `vertexAttachments`；后端 C13
  未启用时不得预检通过。工具应读取已发布的能力门（或由后端失败透传）并
  稳定拒绝 `web-sketch-v2-edit/shared-vertex-unavailable`；不得静默改成
  coincident-only。
- 附着位置校验：`vertexAttachments` 要求新实体端点 nominal 与目标顶点
  nominal 在 `geometricClosureTolerance` 内一致。Fillet/Chamfer 依赖“先
  `updateEntity` 移动源端点、再 `createEntity` 附着”的批次内顺序；若后端
  用批次**前**状态做位置校验（或逐 op 校验中间态），整批会失败——这必须在
  E1 真栈证明；不通过则对应子形态 gated，不得放宽容差/伪造位置。
- 尺寸映射守卫：本地按已发布的能力清单（Phase 1 可为硬编码的“已验证映射
  子形态”表）拒绝未证明的形态；后端返回 `solver-port/unsupported-*` 时
  映射为 `web-sketch-v2-edit/unsupported-dimension`，零写。

### 4.5 版本列车 / CCB / 冻结/再生

- `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`，**未发布列车、CCB
  未签收**（`PHASE-1-REMAINING-BACKLOG-2026-12-10.md` §1.3）。
- Phase 1（仅既有 op、web-local 码、S-A 纯函数）**不需要 bump
  `interfaceVersion`**；不得以“additive/客户端工具”为由跳过 DQ-08 与
  DQ-01/02。
- 若选择 §4.2 任一 shared 变更：
  - 若 1.90.0 在实现前未发布/未冻结：按 DQ-01 建议并入同一列车，但必须由
    CCB 在签收记录中扩大 scope；
  - 若 1.90.0 已签收/冻结：走 **1.91.0**（DQ-01 建议“内容冻结，只减不增”）。
  - 同 PR 更新（本 ADR 不执行）：`INTERFACE-FREEZE-MATRIX.md`、
    `docs/architecture/contract-freeze.json`、
    `docs/architecture/rpc-validator-freeze.json`、
    `docs/architecture/modeling-contract-freeze.json`、
    `docs/contracts/contract-bundle.json`；跑
    `node scripts/check-contract-freeze.mjs`、
    `node scripts/check-rpc-validator-freeze.mjs`、
    `node scripts/check-modeling-freeze.mjs`、
    `node scripts/check-contract-bundle.mjs --mode ci`；shared → backend → web
    同批配对发布。
- Phase 1 若 shared 零变更：冻结文件不变；仍须跑现有检查以证明未漂移。

### 4.6 无隐藏参数

- 设计事实只有 `entities`/`vertices`/`constraints`（及既有固定键）；
  不新增 `offsetDistance`、`offsetSide`、`filletRadius`、`chamferDistance1/2`、
  `sourceEntityId` 等影子字段。
- 工具面板值/预览距/光标侧是瞬时 UI，不持久化；半径/距离落库为
  `SketchDimensionConstraint`（subfamily/nominal/driving）。
- 不把 relation 参数、实例账本、`solved` 坐标、`Region`/`area`/`index` 写入
  设计；不新增第二事实源。

---

## 5. 身份 / undo / Region / 冷开

### 5.1 稳定 ID 与 lineage

| 路径 | 源 entity | 源端点 vertex | 新 entity | 新 vertex | 约束 |
|---|---|---|---|---|---|
| Offset（单） | 不变 | 不变 | 服务端铸造新 ID；无源 lineage | 新实体自己的新顶点 | 新 ID；`origin` 服务端决定 |
| Offset（链/环） | 不变 | 不变 | 服务端铸造新 ID；无源 lineage | 开放端点为新顶点；**链内关节共享新生成段顶点**（attach 到更早 draftVertex） | 新 ID；链桥是共享身份，不是 coincident |
| Fillet（独立角点） | 保留 ID；几何更新 | 被移动端点的 vertex **ID 保留**（名义位置变化）；另一端不变 | 新 arc ID | **不新建 arc 顶点**：arc start/end 用 `vertexAttachments` 共享两条源曲线的端点顶点 | 旧角点 coincident 删除（tombstone）；新增 tangent×2/radius |
| Chamfer（独立角点） | 保留 ID；几何更新 | 被回缩端点 vertex ID 保留 | 新 chamfer line + 角点/leg 构造 point | chamfer line start/end **共享源端点顶点**；角点/leg point 是新顶点 | 旧角点 coincident 删除；legPoint↔共享端点 coincident；minimumDistance×2 |
| Fillet/Chamfer（共享角点，Phase 1） | — | — | — | — | **拒绝**（zero write） |
| Fillet/Chamfer（共享角点，OD-1 后） | 保留 ID | 共享顶点按 owner 分叉：survivor 保留原 ID（规则见下），其余 owner 获新 ID | 新 arc/line | arc/line 端点 attach 到分叉后的各自顶点 | 同左；绑定到原共享顶点的约束留在 survivor |

**survivor 规则（OD-1 提案）**：同一共享顶点被拆时，`entityId` code-unit
序最小（持久字符串序）的 owner 保留原 `SketchVertexId` 与 lineage root；
其余 owner 获得新顶点 ID。选择规则必须确定性、可测试、写进 parser/文档；
不得按点击顺序/数组下标。

**语义诚实**：端点 vertex ID 保留但名义位置变化 = 该顶点上的既有尺寸/约束
现在测量/约束的是新位置（例如线长尺寸会看到修剪后的长度）。这是编辑语义，
不是静默改指；若与驱动尺寸冲突，由 solver 判 over/failed → 零写。

### 5.2 tombstone / undo / redo

- 删除的旧角点 coincident 在同一事务内 tombstone，ID 永不复用；报告
  `deletedConstraintIds`。
- 一次确认一个批次 → 一次用户可见 undo；relation 不存在，无需实例账本。
- **生成物不是特殊生命周期**：用户删除 Fillet arc / Chamfer line 时走正常
  C2-W05 Delete：先显式删绑定它的 radius/distance 约束（否则
  `sketch/entity-in-use`），再删实体；它与源线共享的顶点因仍有源线 owner
  而存活。Offset 链段共享顶点，删除任一段按 C2-W05 共享顶点规则处理
  （lineage root 先 transfer）；工具不新增第二删除路径。
- 标准 `BriefcaseTxns` undo；redo 可能按 `retiredUndo` 分配新 ID，下游旧
  引用 fail-closed；不假装 ID 不变。
- push/autosave 边界沿用 C3/C7 口径（X-15）；跨 push undo 不承诺。
- 预览/失败不产生 revision/journal/idMap；测试断言 head 不变。

### 5.3 Region / 输出 / 下游

- 闭合 profile 的圆角/倒角保持闭合（normal arc/line + **共享顶点** attach）；
  Region/输出在 designHash 变化后重算。Offset 生成的新环/新链：闭合链可
  形成新 profile/Region；开放链不形成 Region。若 C13 未启用、只剩
  coincident，则 profile assembler 报 open/near-miss，**不得**宣称 Region。
- `RegionId` 仍由 NamingService 分配/匹配，ID-first；signature 只做一致性；
  禁止 area/index/最近曲线 fallback（ADR-G2-07、ADR-MAP-22）。
- 下游 `RegionRefV2` 的 `designHash` pin 在编辑后失效 → 显式重选或
  fail-closed；不静默 retarget（CCB-7 口径）。
- 输出记录 schema 不变；三工具不在 output 暴露额外映射。
- **DOF 与可消费性**：按 ADR-MAP-15 D09/ADR-MAP-21，under-constrained 设计
  `outputEligible=false`，下游视为无有效 output。闭合 Offset 环 + Fillet/
  Chamfer 在**源全约束**夹具上应保持 DOF=0（共享顶点 + 尺寸/约束）；开放
  Offset 链/单线会留下沿向/端点 DOF，不可下游消费（开放 wire 本也无 Region）。
  工具不得把 under 当失败、也不得伪造 `outputEligible`；oracle 夹具必须显式
  全约束。

### 5.4 冷开

- 设计持久化只含 entities/vertices/constraints；无 relation 展开；无 solved
  缓存依赖。
- 冷开重读必须 strict parse 且 designHash 一致；输出/Region 若被消费则重解；
  solver 失败/不可用时 `sketch/output-unavailable`，不得读旧缓存冒充。
- 失败注入：损坏/缺约束/悬空绑定 → fail-closed，不“修复”设计。

### 5.5 引用被修改实体的约束

- Fillet/Chamfer 的源实体 ID 保留，所以直接绑定 entity 的约束/尺寸仍有效；
  绑定被移动端点 vertex 的尺寸随新位置重新求解；否则 over/failed → 零写。
- 共享角点路径（OD-1）绑定原共享顶点的约束留在 survivor；被分叉 owner 的
  端点不再拥有该顶点，相关约束不会自动重绑——工具必须在报告中列出，或者
  在 OD-1 语义中显式定义“约束跟随 survivor”。不得静默改指。
- 工具不提供 `rebindConstraint`；不自动删除“冲突”约束；不翻转 driving。
- 源外部引用/投影曲线：fail-closed（不编辑 external）。

---

## 6. 求解器交互

1. **约束/尺寸是事实源**：工具只创建 catalog 约束与 driving 尺寸；初始
   名义几何必须在 `geometricClosureTolerance` 内满足这些约束（构造即满足），
   求解器可再微调。不得把 solved 坐标写回设计。
2. **求解发生位置**：事务外 solve，事务内写（ADR-MAP-21 D-21.5）。工具/
   web 不做“本地已解算成功”的宣称；以服务端 result 为准。
3. **确定性**：同一设计 + 同一批次 + 同一 seed 必须产出同一候选设计/约束
   顺序；工具层排序固定（实体内码序、约束固定顺序）；无时间/随机。
4. **失败策略**：任何 solver `over`/`failed`/`unsupported`/崩溃/超时 →
   整批零写；返回稳定码 + `constraintId` 诊断；不自动删除/翻转约束；不
   把 under 当失败（under 写但 `outputEligible=false`，UI 显示欠约束）。
5. **共享顶点不是求解约束**：链桥/圆角/倒角端点是同一 `SketchVertexId`
   （attach 共享），solver-neutral IR 看到的是共享顶点而不是 coincident 方程；
   这保证 profile 闭合与拖动联动，但工具不得把它当作“求解成功”的替代——
   tangent/radius/距离仍由 solver 校验。
6. **映射门**：
   - Fillet：`tangent`（line/arc 对）、`radius`（arc）——按总草案 §1.4 与
     C2-W07 为已支持形状；端点共享是 attach 不是约束，仍需 E1/真栈证明。
   - Chamfer/Offset 直线距离：`minimumDistance` entity/entity 的
     point/point、point/line、parallel line/line 形状已有 web 计划；**求解
     映射未在公开仓证明**（AG1 solver status：部分尺寸映射
     `solver-port/unsupported-*`）。Phase 1 只对**已证明子形态**开；未证明
     fail-closed（§10 OD-3/OD-4）。
   - `equal`（多选 Fillet）：求解映射未证明；未证明则退回独立尺寸（登记
     差异）。
7. **不自动 driven**：新 R/距离尺寸导致过定义时，Phase 1 默认拒绝；只有
   D-R4 执行层（DQ-12）批准后才可显式 `acceptAsDriven`（仅新尺寸、带回执）。
8. **不泄漏后端**：工具/web 不出现 libslvs 常量/handle、隐藏 fixed 点、内部
   artifact 名；只用 shared 语义/稳定码。

---

## 7. 失败码与零写矩阵

**复用（不新造）**：`sketch/base-stale`、`sketch/edit-batch-invalid`、
`sketch/entity-kind-unsupported`、`sketch/entity-in-use`、
`sketch/missing-binding`、`sketch/stale-binding`、`sketch/unsupported-binding`、
`sketch/solver-unavailable`、`sketch/output-unavailable`、
`sketch/not-authorized`、`sketch/lease-required`、`rpc-v2/*`、
`solver-port/unsupported-*`（内部）。

**复用 C2-W05/C2-W08 既有 web 码**：`web-sketch-v2-edit/design-not-active`、
`write-target-changed`、`unsupported-entity`、`unsupported-selection`、
`missing-entity`、`missing-vertex`、`vertex-not-owned`、
`non-finite-target`、`incomplete-shared-move`、`position-mismatch`、
`lineage-root-delete-requires-transfer`、`degenerate-target`、
`coincident-endpoint-unsupported`、`invalid-frame`、`system-unavailable`、
`transport-failed`。

**本 ADR 新增 web-local 码（提案；不是已存在）**：

| 码 | 触发 |
|---|---|
| `web-sketch-v2-edit/offset-unsupported` | Offset 源 kind/链形态不支持（spline/椭圆/样条/point/锐角环等） |
| `web-sketch-v2-edit/offset-self-intersect` | 偏移自交/环反向/相邻段交叉 |
| `web-sketch-v2-edit/offset-degenerate` | d≈0、R−d≤tol、零长段 |
| `web-sketch-v2-edit/offset-corner-unsupported` | 非 G1 链角/锐角环（Phase 1） |
| `web-sketch-v2-edit/fillet-unsupported` | 曲线对/kind/度 ≠2 角点不支持 |
| `web-sketch-v2-edit/fillet-degenerate` | 平行/共线/近共线/切点越界 |
| `web-sketch-v2-edit/fillet-radius-too-large` | 半径超可用段 |
| `web-sketch-v2-edit/shared-corner-unsupported` | 角点端点顶点 owner 数 ≥2（共享顶点，§1.4） |
| `web-sketch-v2-edit/chamfer-unsupported` | 非 line-line / 模式不支持 |
| `web-sketch-v2-edit/chamfer-degenerate` | 平行/共线/无法连接 |
| `web-sketch-v2-edit/chamfer-distance-too-large` | 距离超可用线长 |
| `web-sketch-v2-edit/unsupported-dimension` | 尺寸/约束映射不在已证明 solver 能力（含 `solver-port/unsupported-*` 映射） |
| `web-sketch-v2-edit/draft-dimension-unproven` | 同批 draft 尺寸绑定被后端拒绝/未启用（OD-4 前） |
| `web-sketch-v2-edit/shared-vertex-unavailable` | SK-C13 `vertexAttachments` 后端未启用/不支持；链、环、Fillet、Chamfer 的 profile 形态必须拒绝 |
| `web-sketch-v2-edit/shared-vertex-split-unavailable` | OD-1 op 未启用/未批准而遇到共享角点（可与 shared-corner 合并） |

> 附着位置不一致复用既有 `web-sketch-v2-edit/position-mismatch`；profile
> 仍为 open 属于后端/Region 码（如 `sketch/profile-open` /
> `sketch/profile-near-miss`），不得在工具层伪造闭合。

失败必须定位 `opIndex/opId/path`；失败分支不携带 revision/idMap；不得空
catch、假成功、静默 no-op、自动 fallback 到 v1。

---

## 8. 测试 / AIRR 矩阵

### 8.1 门矩阵（E0–E6）

| 门 | 内容 | 当前状态 |
|---|---|---|
| E0 契约/单元 | shared/本地纯函数正/负例：line/arc/circle 偏移、G1 链、线-线与线-弧圆角、line-line 倒角；约束/绑定形状；批次严格 parse；确定性 golden；无 nearest/坐标反推 | 无实现 |
| E1 StandaloneDb/私有 | 每工具 create/edit/solve/persist/undo/冷开；draft 尺寸绑定；共享角点 fail-closed；失败零写（revision/designHash/journalSeq/idMap 不变） | 无（私有仓流程） |
| E2 web 单元/jsdom | gate/pin/选择/预览零写/批次 op 顺序/一次 `applyV2Edit`/错误码/toast；v1 路径逐字不变 | 无 |
| E3 真栈 e2e | 每工具至少一条；Offset line/arc/circle/链；Fillet line-line/line-arc；Chamfer 等距/两距离；undo/redo/冷开；失败注入 | 无（不得 jsdom-only 宣称完成） |
| E4 几何 oracle | 坐标/半径/角度/bbox/实体数/约束数/2D 面积/3D 体积（§8.3）；容差按 STATUS-DEFINITIONS | 无 |
| E5 失败/事务 | 失败零写、一 undo、push/冷开、跨 scope、旧客户端 fail-closed | 无 |
| E6 性能 | 1k 实体/5k 约束/长链/多角点预览 p50/p95/取消/不阻塞事件循环；数值待 Owner（DQ-32） | 待定 |
| E7 Onshape live | `SK-E04/E05/E06` OS-UI/OS-BEH/OS-ERR/OS-GEO；第二人复核 accepted 或 Owner 批准 blocked-evidence | `not-collected` |

### 8.2 关键真栈用例（提案）

- **Offset**：line 40 mm、d=10 → 新 line 坐标/长度/parallel/距离；arc r=20、
  d=5 外偏 → r=25、同心；circle r=20、d=5 内偏 → r=15；G1 线-弧链 → 新链
  关节**共享 vertex ID**（不是 coincident）；闭合环 → 1 个 Region；d 负值
  反向；锐角链/环 → `offset-corner-unsupported`；R−d≤tol →
  `offset-degenerate`；自交 → `offset-self-intersect`；源不动；C13 off →
  `shared-vertex-unavailable` 零写；undo/redo/冷开；失败 head 不变。
- **Fillet（夹具）**：Phase 1 的矩形夹具必须用“4 条独立 line + 角点 coincident”
  构造（不能用原生 v2 Rectangle；后者角点是共享顶点，按设计会命中
  `shared-corner-unsupported`）；另加一个原生 Rectangle 负例断言拒绝。
- **Fillet**：矩形/两线独立角点 R=5 line-line；line-arc R=2；半径过大；
  平行/共线；共享角点 → `shared-corner-unsupported`（Phase 1）；旧角点
  coincident 删除、tangent×2/radius 新增、arc 端点与源端点**共享 vertex
  ID**、profile 仍闭合（Region 可挤出）；源线 ID 不变、端点 vertex ID 不变；
  undo/redo/冷开；solver over（驱动尺寸冲突）→ 零写 + `constraintId`；
  C13 off → 零写。
- **Chamfer（夹具）**：同 Fillet，使用独立顶点 + coincident 的 4-line 矩形；
  原生 Rectangle 负例断言 `shared-corner-unsupported`。
- **Chamfer**：line-line 等距 d=5；两距离 d1=3/d2=7；过大；平行/共线；
  共享角点拒绝；chamfer line 与源端点共享 vertex ID、profile 闭合；构造
  角点/leg point/distance×2 形状；draft 尺寸绑定真栈接受；C13 off → 零写；
  undo/冷开；失败零写。
- **跨工具**：v2 面写目标切换/帧变化 → 零写；v1 路径回归不变；旧客户端
  对未知 op/字段 fail-closed（若 §4.2 获批）。

### 8.3 Oracle（精确公式；容差按 STATUS-DEFINITIONS）

- Offset 矩形 100×50 外偏 d=10 → 120×70，面积 **8400 mm²**；内偏 → 80×30，
  面积 2400；挤出 t=10 → 体积 84000 / 24000 mm³（相对误差 ≤0.5%）。
- Offset 圆 r=20 外偏 d=5 → r=25，面积 **625π ≈ 1963.495 mm²**；t=5 →
  9817.477 mm³；内偏 r=15 → 225π ≈ 706.858 mm²。
- Fillet 100×50 矩形四角 R=5（90°）→ 每角去除 25 − 25π/4，总面积
  **5000 − 100 + 25π ≈ 4978.540 mm²**；t=10 → ≈49785.40 mm³。
- Chamfer 100×50 四角 d=5 等距 → 每角去除 12.5，总面积 **4950 mm²**；
  t=10 → 49500 mm³。
- 线-线 R=5 90° 角：切点距角 5，圆心在角平分线距角 5√2；arc 端点/中心/
  sweep 的坐标断言。
- 约束数/实体数/顶点数逐路径断言；共享角点拒绝时零新增。
- 不使用渲染公差；输出数值/公式/容差/运行环境；2D 面积按解析公式或
  高精度多边形积分，不与自身渲染互证。
- **夹具必须全约束**：挤出/体积 oracle 的源矩形/环必须先加尺寸/固定使
  DOF=0；否则按 ADR-MAP-15 D09 `outputEligible=false`，测试只能断言
  output-unavailable，不能拿体积当金标。闭合 Offset 环与 Fillet/Chamfer
  应保持 DOF=0；开放 Offset 链不承诺。

### 8.4 默认 off 门名（建议）

- 基础门（既有）：`VITE_SKETCH_V2_EDITOR=enforce` +
  `VITE_SKETCH_V2_MODE≠off` + 活动 v2 design pin。
- 新工具门（建议名，由 CCB/Owner 定）：
  - `VITE_SKETCH_V2_OFFSET`（B3a）
  - `VITE_SKETCH_V2_FILLET`（B3b）
  - `VITE_SKETCH_V2_CHAMFER`（B3c）
  - 共享角点切片另加 `VITE_SKETCH_V2_SPLIT_VERTEX`（OD-1）
- 全部默认 off；非法值 fail-closed（不把空串/拼写错误当 on）。
- 服务端仍以既有 v2 写/求解开关为准；客户端 flag 不是安全边界。
- **C13 门**：B3a 链/环、B3b、B3c 还要求后端 SK-C13
  `vertexAttachments` 启用；C13 未启用时这些形态稳定拒绝，不得降级为
  coincident-only。

### 8.5 发布/回滚演练

- **回滚**：关闭工具 flag → 入口隐藏、已写入的普通实体/约束继续可读可解
  可编辑（不是 schema 降级）；v1 路径不受影响；不删数据、不 strip 字段。
- **旧读者**：若 §4.2 新 op 上线，旧客户端/旧 backend 对未知 op/字段
  fail-closed；回滚到旧 backend 前保留新读者或从备份恢复。
- **演练**：flag off → 冷开 → 只读/稳定诊断 → flag on → 重做同一编辑 →
  designHash/Region/输出一致；失败不得假成功。
- **发布**：本 ADR 不发布；产品启用需 W0 证据 + 真栈 + CCB/release owner +
  配对发布（shared→backend→web）；当前无 release。

---

## 9. 分批切片（未批准不得开工）

| 片 | 内容 | 依赖 | 退出条件（Draft） |
|---|---|---|---|
| **B3a Offset** | line/arc/circle 单实体；G1 line+arc 链；闭合 G1 环；负值/侧；链/环关节共享顶点（C13）；源不动 | ADR 批准（DQ-08）；`minimumDistance` 映射门（线距）；C2 gate/pin；**C13 启用**（链/环） | 单元 + 真栈 + area/volume oracle + Region 闭合 + undo/冷开 + 失败零写；C13 off 负例；SK-E04 accepted/blocked-evidence（能力声明） |
| **B3a.2 Offset 距离** | line-line/point-line `minimumDistance` 求解映射通过后开线距约束；否则保持 `unsupported-dimension` | solver conformance（DQ-17/S3）；OD-3 | 映射证据 + 真栈 + 失败零写 |
| **B3b.1 Fillet 独立角点** | line-line、line-arc；两曲线端点互不共享；半径尺寸；arc 端点共享源端点（`vertexAttachments`）+ tangent/radius；单角点；虚拟尖点 overlay | ADR 批准；**C13 启用**；E1 draft 尺寸绑定 + 批次内“先 update 再 attach”位置校验证明 | 真栈 line-line/line-arc + 半径过大 + over 零写 + profile/Region 闭合 + undo/冷开 + C13 off 负例 |
| **B3b.2 Fillet 共享角点（OD-1）** | `splitVertex` op + draft 引用扩展；survivor 规则；共享角点 line-line/line-arc | OD-1 Owner/ARB/CCB；shared 冻结；真栈 | op 契约测试 + 共享角点真栈 + 身份断言 + 回滚 |
| **B3b.3 Fillet 多选/equal** | 多角点一批；`equal` + 单 radius；all-or-nothing | B3b.1；solver equal 证据；OD-5 | 真栈多选 + 一次 undo + 失败全回退 |
| **B3c.1 Chamfer 独立角点** | line-line；等距/两距离；chamfer line 共享源端点（C13）；构造点 + point-point minimumDistance；单角点 | B3b.1 经验；**C13 启用**；OD-4 证据；point-point 映射 | 真栈 + 两种模式 + 过大 + profile/Region 闭合 + undo/冷开 + C13 off 负例 |
| **B3c.2 Chamfer 共享角点** | 依赖 OD-1；line-line | B3b.2 | 同 B3b.2 |
| **B4 高级曲线** | arc-arc fillet；spline/Bezier/conic/ellipse 的 offset/fillet/chamfer；circle→arc fillet；虚拟尖点持久化；miter/round 角 | v2 writable/solver/输出能力；内核/算法 ADR；DQ-09/DQ-28 | 逐项证据；未过保持 gated |

**跨片原则**：

- 每片默认 off；未满足证据/CCB 不进入下一片；不以“schema 存在/纯函数”
  宣称产品可用。
- B3b.2/B3c.2 不是 B3b.1/B3c.1 的自动后续；OD-1 未批则共享角点永久
  fail-closed（直到另案）。
- 任何工具入口必须等对应 W0-A 行 accepted 或显式 blocked-evidence 才能
  声明能力；实现可用但不得标 `F`。

---

## 10. 开放决策（OD-1..OD-16）

> 映射到既有 DQ：DQ-08（编辑工具 ADR 门）、DQ-12（auto-driven）、DQ-17（S3
> conformance）、DQ-09（Bezier 政策）、DQ-01/02（版本列车/发布）、DQ-05
> （能力口径）。OD 是本 ADR 的细化问题，不替代 DQ 的决定主体。

| ID | 问题 | 选项 | 建议 | 映射 |
|---|---|---|---|---|
| **OD-1** | 共享角点顶点如何处理 | A 新增 `splitVertex`（+draft 引用扩展）；B 接受 delete+create 一条源线的身份损失；C 永久 fail-closed | **A**；B 仅作 Owner 明确接受损失时的降级；C 作为 A 未批时的当前行为 | DQ-08、CCB |
| **OD-2** | Offset 是否持久 relation | A 一次性快照（本提案）；B 新 offset relation（源联动） | **A**；B 仅在 SK-E04 live 证明持久联动后另立 ADR | DQ-08 |
| **OD-3** | 直线 Offset 距离绑定 | A `minimumDistance(line,line)`；B point/line 变体；C 只 parallel 不锁距；D 无约束 | **A**（映射通过后）；B 作为回退；C/D 拒绝 | DQ-08、DQ-17 |
| **OD-4** | Chamfer 距离绑定 | A 构造 point 实体 + point-point `minimumDistance`；B 扩展 `twoVertices` binding；C angle+单距离 | **A**（Phase 1）；B 作为后续契约简化；C 需 angle 映射 | DQ-08、CCB |
| **OD-5** | Fillet 多选同半径表达 | A 每角独立 radius；B `equal`×N + 单 radius；C 表达式变量 | **B**（求解证据通过后）；A 回退；C 后置（Phase D） | DQ-08、DQ-12 |
| **OD-6** | 虚拟尖点是否持久化 | A display-only overlay；B construction point 持久化；C 可被尺寸引用的 point | **A**（Phase 1）；B/C 待 SK-E05 | DQ-08 |
| **OD-7** | 高级曲线范围 | A Phase 1 拒绝 arc-arc/spline/conic/ellipse/circle 源；B 部分 analytic arc-arc；C 全量 | **A**；B 作为 B4 首项；C 需逐项证据 | DQ-09、DQ-28 |
| **OD-8** | Offset 角部/自交 | A 仅 G1、锐角拒绝、无 miter/round、无自交裁剪；B miter/round；C 自交裁剪 | **A**；B/C 待 SK-E04 | DQ-08 |
| **OD-9** | 多选/多链 all-or-nothing | A 单角点/单链 per 确认；B 多选一批；C 部分成功 | **A**（Phase 1）；B 后续切片；C 不选 | DQ-08 |
| **OD-10** | 新尺寸 over-constraint | A 保留 driving，over/failed 零写；B 新尺寸自动 driven（D-R4）；C 删除冲突尺寸 | **A** 为默认；B 在 DQ-12 执行层批准后显式 opt-in；C 拒绝 | DQ-12 |
| **OD-11** | 构造几何语义 | A 生成 normal，construction 源拒绝；B 继承源 class；C 沿用 v1 construction 开关 | **A**（保持 profile 闭合）；B/C 待 live | DQ-08 |
| **OD-12** | 工具 flag 粒度/命名 | A 三工具独立 flag；B 一个 B3 flag；C 复用 editor flag | **A**（分片回滚）；B 粗糙；C 不可回滚 | DQ-04（产品翻转）、CCB |
| **OD-13** | 错误码归属 | A 全部 web-local + 后端既有码；B 新增 shared `sketch/offset-*` 等 | **A**（Phase 1 零 shared 变更）；B 若需跨端一致再 CCB | DQ-01、CCB |
| **OD-14** | 纯几何函数位置 | A web internal（shared 零变更）；B shared modeling 模块（freeze 更新） | **A**（Phase 1）；B 当出现第二消费者 | ARB、CCB |
| **OD-15** | C13/profile 闭合依赖 | A 链/环/Fillet/Chamfer 必须启用 C13 `vertexAttachments`，否则 fail-closed；B 接受 coincident-only 的 open wire；C 另造 profile 闭合机制 | **A**；B 拒绝（不能 Region/挤出）；C 需独立 ADR | DQ-08、DQ-13（Region）、CCB |
| **OD-16** | “先 updateEntity 再 attach”的批次语义 | A 后端按批次内已物化的前序 op 状态校验 attachment（推荐）；B 只按批次前设计校验（Fillet/Chamfer 需另案）；C 扩展 mergeVertices 支持同批 draft 顶点 | **A**（E1 证明）；B 不接受则子形态 gated；C 作为回退契约项 | CCB、后端实现；DQ-08 |

---

## 11. 与现有 ADR/决策的冲突、差异与需要裁决的点

| # | 现有结论 | 本 ADR 发现 | 处理 |
|---|---|---|---|
| C-1 | 总草案 E-03/E-08：Fillet/Chamfer 用 `updateEntity`×2 + 新 arc/line，源 entity/vertex ID 保留 | v2 原语角点是**共享顶点**；`updateEntity` 不能分叉共享顶点；共享角点上无法把两条线分别移到两个切点 | 本 ADR 把“源 ID 保留”限定为**独立角点**；共享角点 Phase 1 fail-closed；OD-1 新 op。总草案需按此修订，否则实现会撞墙 |
| C-2 | 总草案 E-03 “首批不新增 op”；DQ-08 建议批准 E-01..E-14 | 共享角点需要新 op（或身份损失/永久缺口） | 保留“首批不新增 op”用于 B3b.1/B3c.1；OD-1 单列，不偷跑；DQ-08 批准时应明确本 ADR 的限定 |
| C-3 | 总草案 §1.4：`minimumDistance` dispatcher 只支持 point-like 到 point-like；line-line/point-line 未覆盖 | C2-W07 公开证据显示 web 已能构建 point/point、point/line、parallel line/line 形状；但 solver 映射未公开证明；AG1 solver status 明确部分尺寸映射 unsupported | 两者不矛盾：形状 ≠ 求解支持。本 ADR 把“形状可用/求解映射需证据”分开；Phase 1 只开已证明子形态，OD-3/OD-4 |
| C-4 | 总草案 E-07：Offset 用快照 + `parallel/distance` 或 `concentric/radius`；不引入 v1 `offset` kind | v1 链 ≥2 依赖 v1-only `offset` 约束（4-ref），v2 无；单线 v1 距离用“线端点 part”也不合法 | 本 ADR 明确：v2 用 line-line `minimumDistance`（受门）或 point/line 变体；不得移植 v1 `offset`/线端点 `distance` 载荷 |
| C-5 | relations ADR 引入 `slot` relation，Slot 与 Offset 都涉及“偏移/宽度” | Slot 是 relation-owned 参数化槽；Offset 是用户一次性偏移曲线，不是 Slot 的特例 | 本 ADR 明确 Offset 不写 `editRelations`、不复用 Slot kind；能力账本分别登记 |
| C-6 | `capabilities.ts` `sketchChamfer:'full'` vs `CAPABILITY-LEDGER.md` `partial` | 同一能力两个口径 | 本 ADR 不改账本；建议按 DQ-05 口径修正（另案）；在此之前不引用 `full` 作证据 |
| C-7 | v1 Fillet/Chamfer 支持 `constructionMode` 生成 construction 弧/线 | construction 圆角/倒角会打开 profile，与 Region/输出冲突；且源线仍是 normal | Phase 1 生成 normal；construction 源拒绝；差异登记（OD-11）；不得沿用 v1 开关制造开环 |
| C-8 | C2-W08：`transferVertexLineage` 只能指向既有稳定 entity，不能指向同批新实体 | 共享角点若走 delete+create 回退，连“保原端点 ID”也不完整 | 这也是 OD-1 推荐新 op 的原因之一；不得把 delete+create 说成 1:1 |
| C-9 | DQ-08 建议“Offset/Fillet/Chamfer 在 minimumDistance/angle 求解映射评审通过后开启” | 并非三项所有子形态都依赖 `minimumDistance`/`angle`：Fillet 的 radius/tangent + 共享端点 attach 与 arc/circle Offset 的 concentric/radius 属于既有形状；Chamfer 等距不需要 angle | 本 ADR 建议按**子形态**开门（§9），不是整工具一刀切；DQ-08 批准时应采用本 ADR 的子形态表 |
| C-10 | 总草案 E-02 建议 shared 纯函数 | Phase 1 若放 shared 会触发 modeling-contract freeze；当前只有 web 一个消费者 | 本 ADR 建议 Phase 1 web internal（OD-14）；如 ARB 坚持 shared，则先做 additive freeze 更新，不改变“单一实现”原则 |
| C-11 | 总草案 E-06/E-08 建议 Offset 链桥/Fillet 端点用 coincident 约束（Fillet 列 coincident×2/tangent×2/radius） | C13 closed-Region spike：仅 coincident 的独立顶点是 open/near-miss，不闭合 profile；矩形圆角后无法挤出/Region | 本 ADR 改为 `vertexAttachments` 共享顶点（C13）；Fillet 约束降为 tangent×2/radius（不再 coincident×2）；coincident-only 不再用于 profile 端点；总草案需修订 |
| C-12 | 总草案把 Offset/Fillet/Chamfer 列为 "B2/B3，等 minimumDistance/angle" | 实际还存在 C13 共享顶点依赖与“先 updateEntity 再 attach”的批次位置校验未知项；且共享角点无 op | 本 ADR 增加 C13 门、E1 附着顺序证明、OD-1/OD-15；不把 DQ-08 批准当作实现可行 |

---

## 12. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/op/字段已冻结；
  不宣称 R-SKETCH-07..09 已解锁。
- 不宣称三工具 v2 完成或 Onshape 1:1；`SK-E04/E05/E06` 仍 `not-collected`、
  `accepted=0`；Help 语料不是 live 证据。
- 不宣称共享角点已解决；Phase 1 明确 fail-closed；OD-1 未批准前无共享角点
  圆角/倒角。
- 不宣称 line-line/point-line `minimumDistance` 求解可用；未证明子形态
  fail-closed。
- 不宣称 C13 `vertexAttachments` 已产品启用或“先 updateEntity 再 attach”的
  批次位置校验已被证明；未证明前相关形态 gated。
- 不宣称 coincident-only 的链/圆角/倒角能形成闭合 profile/Region；C13
  spike 已证明不会。
- 不宣称 Fillet/Chamfer/Offset 是 relation、实例账本或可源联动；它们不是。
- 不宣称构造几何圆角/倒角、arc-arc、spline/conic/ellipse/Bezier 编辑可用。
- 不宣称能力账本/接口冻结/Gate/Stage/release 变化：G0 NO-GO、G1 formal
  0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。

---

## 13. 参考（相对路径）

**Onshape Help 语料**

- `docs/research/onshape-help-analysis/data/topics.json`（`Sketch_offset`、
  `Sketch_sketch_fillet`、`Sketch_sketch_chamfer` 标题/URL/词数/图片数）
- `docs/research/onshape-help-analysis/sections/ps-sketch.md` §4.5（工具行为
  二次整理；第 9 行“文字信息有限”声明）
- `docs/research/onshape-help-analysis/data/tool-catalog.md`
- `docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md`
- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`（SK-E04/E05/
  E06 `not-collected`）

**架构/规则/决策**

- `CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`
- `docs/architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
  （D-21.5/D-21.6/D-21.9）
- `docs/architecture/AG1-SKETCH-SOLVER-STATUS-2026-12-08.md`
- `docs/architecture/C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md`
- `docs/architecture/C2-W08-EXTEND-ENDPOINT-MERGE-EVIDENCE-2026-12-10.md`
- `docs/architecture/C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`
- `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-SKETCH-07..09）
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01/02/05/08/09/
  12/17/32）
- `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`（B0-04/TOOL-11）
- `docs/parity/CAPABILITY-LEDGER.md`、`docs/parity/STATUS-DEFINITIONS.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
  `docs/architecture/EXCEPTIONS.md`（X-30）

**代码（public）**

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchOffsetTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-offset-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchFilletTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchChamferTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-fillet.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/SketchOffsetTool.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-fillet.test.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-edit-tool-support.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-primitive-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-line-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-arc-polygon-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-dimension-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-dimensions.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-elementary-constraint-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `docs/architecture/contract-freeze.json`、
  `docs/architecture/modeling-contract-freeze.json`、
  `docs/architecture/rpc-validator-freeze.json`、
  `docs/contracts/contract-bundle.json`
- `scripts/check-contract-freeze.mjs`、`scripts/check-modeling-freeze.mjs`、
  `scripts/check-rpc-validator-freeze.mjs`、`scripts/check-contract-bundle.mjs`

**私有（只类别级引用，公共仓不记录路径/源码/证据）**

- 私有 modeling-server 的 v2 草图 ordered 编辑批次、严格 parse、事务外求解、
  NamingService、持久化与输出管线；v1 草图工具/求解器的行为只作类别级参考。
