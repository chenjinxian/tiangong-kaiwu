# AIRR S4：SketchDesign v2 补齐计划（2026-12-12，Proposed）

> **状态：Proposed（程序级 AIRR）。不是批准、不是接口冻结、不是实现授权、不是证据、不是发布。**
> 本文只定义 S4 的问题、依赖、切片与门；每个切片开工前仍须独立 AIRR（模板
> `AIRR-TEMPLATE.md`），每个共享契约变更仍须 ADR/CCB，实现仍需 Owner 明确授权。
> 基线：`ADR-FT-08`（D-FT08-04/05，§5 S4）、`AIRR-FT08-S3`、S3 静态证据
> `docs/evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md`、`ADR-FT-04` D-FT04-07、
> `ADR-FT-05` D-FT05-04、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §4、`MODULE-TECHNICAL-ROUTES` M05。
> **证据等级：无。** 除引用既有 E1 静态证据外，本文不产生新证据；真栈（E2/E3）未执行，
> 且在没有 paired backend 1.92+ 与 v2 gates 前**不能**执行。本文不宣称任何能力 `supported/full`。

---

## 1. 当前差距总表

图例（Blocker）：**W**=纯 web；**S**=shared 契约；**P**=私有 backend；**K**=内核/求解器；**E**=证据；**L**=许可/字体/导入授权。

### 1.1 被禁用的工具/命令

| 项 | 当前状态（代码事实） | 今日可用的 v2 机制 | Blocker | 建议切片 | 需要 AIRR |
|---|---|---|---|---|---|
| Offset | `Sketch.Offset` 的 v1 几何/约束逻辑存在（`SketchOffsetTool.ts:64,212`），但 S3 写入口已 fail-closed、工具禁用（`sketch-v2-disabled-commands.ts:17`） | 单成员 offset 需在 S4a AIRR 证明：createEntity 建偏移 line + 由 created point 实体与 point/point 或 point/line `minimumDistance` 表达（v2 无 single-line length 子族，`sketch-dimension-v2-logic.ts:828-838,879-890`）；**链式 offset 使用 v1 `kind:'offset'` 4-ref 关系（`sketch-offset-logic.ts:489-499`），v2 `ManualConstraintKind` 无 offset（`sketch-ir.ts:926-943,1013-1025`）** | **W（仅单成员，待 AIRR 证明 point+minimumDistance 方案）+ S+P（链式 offset 需 shared additive + backend 求解）** | S4a（单成员）/S4c（链式） | 是 |
| Slot | `Sketch.Slot` 的 v1 几何逻辑存在（`SketchSlotTool.ts:83,196`），S3 写入口 fail-closed、工具禁用；capability `gated`（`capabilities.ts:83`） | v1 已实现的单直线槽实际展开为 coincident/tangent/parallel/equal（`sketch-slot-logic.ts:149-166`）+ 尺寸 diameter，v2 `createConstraint` 可用前四者、diameter 走 v2 dimension 子族；**`slotWidth` 仅是 v1 constraint kind，v2 `validateSketchConstraint` 拒收（`sketch-ir.ts:3437-3443`），不得声称走 `createConstraint`** | W+E（仅单直线槽；弧/整圆/闭环槽需新增 v2 语义/S） | S4a（单直线槽）/S4c（弧/整圆/闭环槽） | 是 |
| Fillet | `Sketch.Fillet` 的 v1 几何/约束逻辑存在（`SketchFilletTool.ts:73,211`），S3 写入口 fail-closed/禁用 | 拓扑保持用 `updateEntity`，拓扑变化用 delete+create；约束用 create/delete | W（同 v1 支持范围；共享顶点按 Trim/Split 口径） | S4a | 是 |
| Chamfer | `Sketch.Chamfer` 的 v1 几何逻辑存在（`SketchChamferTool.ts:50,115`），S3 fail-closed/禁用；`gated` | 同 Fillet | W（同上） | S4a | 是 |
| Intersection | 命令 `sketchIntersection` 禁用（`sketch-v2-disabled-commands.ts:31`）；无 v2 写路径 | 无（投影/交点需 backend） | S+P+E | S4d | 是 |
| Pierce | `PierceAddTool` 的 v1 逻辑存在（`SketchPierceTool.ts:20-22,200-218`），S3 写入口 fail-closed/禁用 | **无**：v2 binding 明确排除 external（`LubanFeatureRpcInterface.ts:2102-2108`） | S+P+K+E | S4d | 是 |
| Midline | `SketchMidlineTool` 壳存在（`SketchCreateTool.ts:1026-1037`），无 `v2CommitKind`（`:183-188`）；S3 fail-closed/禁用；`gated`（`capabilities.ts:75`） | 新 line + 约束（createEntity/createConstraint） | W+E（Onshape 语义须 live 证据） | S4b | 是 |
| Bezier | `SketchBezierTool` 存在（`SketchCreateTool.ts:2006-2015`），v1 逻辑存在但 S3 fail-closed/禁用；`bezier` 不在可写列表 | **无**（`v2-fields.ts:1547-1554`） | S+P+K+E | S4c | 是 |
| Use/投影 | v1 `insertSketch.projections` + `upsert externalRefs`（`sketch-use.ts:7-12`；RPC `LubanFeatureRpcInterface.ts:1682-1696`）；命令 `sketchUse` 禁用 | v2 设计有 `externalRefs` 只读（`sketch-ir.ts:4161-4170`），**无编辑 op** | S+P+E | S4d | 是 |
| Transform | ribbon 命令 `sketchTransform` 注册（`sketch-tools.ts:144`），S3 禁用；无 v2 planner | `updateEntity`（transform）+ `createEntity`（copy） | W+E（仅 normal/user 实体；外部/关系实体拒绝；标签/约束语义须证据） | S4b | 是 |
| DXF | ribbon 命令 `sketchInsertDxf`（`sketch-tools.ts:146`；`Ribbon.tsx:209`），禁用；无 v2 路径 | **无**（需要 imported 来源） | S+P+L+E | S4e（deferred） | 是 |
| 剪贴板 | 会话内存复制/粘贴（`sketch-clipboard.ts:110-136,244-266`）；**树内“粘贴到草图”是页级路径，读 legacy `getSketch` 后写 `updateSketch`（`PartStudioSidebar.tsx:419-486`），不是 active-sketch 批次漏斗**；S3 禁用 | createEntity（含 constraint）+ update/delete，单批 | W（需先把树粘贴改为 v2 design-pinned 批次；外部/关系/不支持 kind 拒绝） | S4a | 是 |
| 构造切换 | 无 v2 `entityClass` 切换；命令禁用 | createEntity 可建 `construction`（`v2-fields.ts:2670-2680`），但 updateEntity 只收 geometry（`:2787-2799`） | S（additive `updateEntity.entityClass`） | S4c | 是 |
| 文本 | capability `gated`（`capabilities.ts:71`）；无工具 | 无（`text` 不可写） | S+P+K+L | S4e（deferred） | 是 |
| 图像 | capability `gated`（`capabilities.ts:85`）；无工具 | 无（`image` 不可写且 profile ineligible，`sketch-ir.ts:825`） | S+P+渲染 | S4e（deferred） | 是 |

### 1.2 v2 实体类型（14 定义 / 6 契约可写）

14 种定义见 `sketch-ir.ts:364-380`；可写白名单见 `v2-fields.ts:1547-1554`
（point/line/circle/arc/fitSpline/conic；conic 后端默认关，未配对的旧后端稳定拒收，
同文件 `:1543-1554`）。`updateEntity` 与 `createEntity` 使用同一 geometry parser。

| kind | profile/语义（`sketch-ir.ts:814-826`） | 现状 | 需要什么 / Blocker | 切片 | 需要 AIRR |
|---|---|---|---|---|---|
| point/line/circle/arc/fitSpline | 可写 | 产品工具已有 v2 写路径（保留） | 无 | — | 否 |
| conic | 可写、default-off | 契约可写；工具 `gated`；backend 未配对时拒收 | P+E（求解/显示/证据） | 现有列车 | 是（配对/证据） |
| ellipse | 闭合、profile eligible | 不可写；capability `gated`（`capabilities.ts:76`，实体/求解/后端未实现） | S 白名单/parser + P solver/output + 渲染 + 工具 UX + E | S4c | 是 |
| ellipticalArc | 开放、profile eligible | 同上 | 同上 | S4c | 是 |
| bezier | 开放、profile eligible | 不可写；v1 工具有 UI 无 v2 commit | S+P+K+E；渲染/区域语义 | S4c | 是 |
| regularPolygon | 闭合、profile eligible | 不可写；web 多边形工具实际写 N 条 line（`sketch-arc-polygon-v2-logic.ts:599-673`） | 决策：保留构造器分解 或 一等领域 kind（后者 S+P） | S4c | 是 |
| rectangle | 闭合、profile eligible | 不可写；web 矩形工具写 4 条 line（`sketch-primitive-v2-logic.ts:329-352`） | 同上 | S4c | 是 |
| text | annotation、textKindEligible | 不可写；无工具 | S+P+K+L（glyph provider/字体）+ 渲染/区域 | S4e | 是 |
| image | annotation、profile ineligible | 不可写；无工具 | S+P+渲染（图像实体/引用/存储） | S4e | 是 |
| polyline | 开放、profile eligible | 不可写；无 v2 工具 | S+P+K+E；或决策为多 line 构造器 | S4c | 是 |

### 1.3 外部引用 / 求解 / 输出 / undo / 特征消费

| 项 | 当前状态 | v2 机制今日 | Blocker | 切片 | 需要 AIRR |
|---|---|---|---|---|---|
| 外部引用写 | `createSketchV2` 建空 `externalRefs`（`LubanFeatureRpcInterface.ts:3131-3132`）；`applySketchEdit` 不接受 externalRefs（`:281,2102-2108`） | 只读读面（`SketchDesignV2Read.definition.externalRefs`） | S+P+K+E | S4d | 是 + ADR |
| 求解 | `sketch/solver-unavailable` 是稳定码；underConstrained 输出 `outputEligible=false`（`sketch-ir.ts:8312-8326`） | 设计/求解/输出均在 backend；default-off | P+K+E；欠约束策略须 ADR/CCB（D-A13） | S4f | 是 + ADR/CCB |
| 输出 | `getSketchV2Output` 只读已存 1.0.5 记录（`LubanFeatureRpcInterface.ts:3255-3259`）；不可用有 16 个稳定 reason（`:2738-2754`） | web 已消费（`FeatureDialog.tsx:2608,4248-4260`） | P+E | S4f | 是 |
| undo | `applySketchEdit`=一个 EditTxn/undo（`:3115-3126`）；design+output 是独立内部事务；`SKETCH_V2_OUTPUT_UNDO_GROUP=off` | 一次工具确认=一批=一次 undo；输出 undo 不成立 | P+E；须与 output enforce 同批开启（`ADR-FT-04:85`、`ADR-FT-05:78-84`） | S4f | 是 + ADR/CCB |
| 特征消费 | web 已按 `getSketchV2Output`→`RegionRefV2` 构造（`FeatureDialog.tsx:3447,4782-4843`）；`SKETCH_V2_FEATURE_CONSUME=off` | 契约与 web 接线存在，产品未启用 | P+E | S4f | 是 |

---

## 2. 逐工具可行性（不夸大）

分类含义：**W**=只用现有 v2 ops 即可在 web 完成；**S**=需 shared additive；**P**=需私有 backend；**K**=需内核/求解器能力；**E**=需 live/真栈证据；**L**=许可。

| 工具 | v1 现状 | 可复用的 v2 构件 | 分类 | 结论/限制 |
|---|---|---|---|---|
| Offset | 整体覆写 | createEntity/updateEntity/deleteEntity、constraint；批量上限 `SKETCH_EDIT_MAX_OPS_V2=1000`（`v2-fields.ts:1519`） | **W（单成员，待 S4a AIRR 证明 point+minimumDistance 方案）/ S+P（链式）** | 单成员 line/arc/circle 用 parallel + point↔line `minimumDistance`（需 createEntity 建 point）或 concentric+radius；v2 无 single-line distance 子族（`sketch-dimension-v2-logic.ts:856-857`），方案须在 S4a AIRR 证明；**链式 offset 的 4-ref `offset` 关系不在 v2 约束词表**，需 shared additive + backend 求解；外部/关系实体 fail-closed；不生成 v1 数字 id |
| Slot | 单直线槽，v1 展开为 coincident/tangent/parallel/equal + 尺寸 diameter（`sketch-slot-logic.ts:149-166`）；slotWidth 仅用于 gated 的 ring/mixed 模式 | createEntity（line/arc）+ createConstraint（coincident/tangent/parallel/equal）+ dimension(diameter) + delete/update | W+E | 仅单直线槽（dimension diameter 路径）；**slotWidth 不是 v2 constraint kind**，不得走 createConstraint；弧/整圆/闭环槽需新 v2 语义/S；不得静默降级 |
| Fillet | 几何+约束展开后整体覆写 | update（拓扑保持）/delete+create（拓扑变化）/createConstraint；共享顶点复用 Trim/Split 的 all-owner 规则（`sketch-v2-edit-tools.ts:1037-1175`） | W | 拓扑变化显式删除受影响约束并报告，不静默重绑；不支持的 kind 稳定拒收 |
| Chamfer | 同上 | 同上 | W | 同上 |
| Midline | 工具有壳、无 v2 commit | createEntity(line)+createConstraint；单批 | W+E | 语义须 live 证据；不得用第二套工具 |
| Bezier | v1 有提交 | 无 | S+P+K+E | `bezier` 须进可写白名单与严格 geometry parser；backend 求解/输出/渲染/证据缺一不可 |
| Pierce | v1 externalRefs row | 无 | S+P+K+E | 先有 externalRef 写契约；pierce 需 external binding 或派生语义；见 §4 |
| Use/投影 | v1 projections + externalRefs | 无 | S+P+E | 投影由 backend 生成，客户端不得提交 projected 几何；见 §4 |
| Transform | 命令占位、无 v2 planner | updateEntity（移动/旋转/缩放）+ createEntity（复制） | W+E | 仅 normal/user 实体；外部/关系实体拒绝；尺寸/约束标签与复制身份须证据；不作为 3D 特征 transform |
| DXF | 命令占位 | 无 | S+P+L+E | 导入身份/许可/格式转换不在 web；不接假入口 |
| 剪贴板 | 内存复制 + v1 整表粘贴（树粘贴为页级 v1 路径） | createEntity（含 constraint）+同批 draft 引用 | W（active-sketch 先做；树粘贴需单独 v2 design-pinned 适配） | 外部/关系/不支持 kind、跨文档 pin 不一致均 fail-closed；粘贴=一个批次=一次 undo |
| 构造切换 | 无 v2 写路径 | createEntity 可建 construction；updateEntity 不可改 class | S+W | 既有实体切换需 additive `updateEntity.entityClass`；delete+recreate 会破坏身份/约束，不接受 |
| 文本 | 无 | 无 | S+P+K+L | 字体 provider/许可/渲染/区域；未闭前保持 gated |
| 图像 | 无 | 无 | S+P+渲染 | `image` profile ineligible；只做 annotation/显示，不得进入区域消费 |

**硬规则（所有切片）**：复用 `Sketch.*` toolId 与基类；工具只产出**一个有序批次**，
经 `commitSketchV2ToolPlan` → `UseSketchSystem.applyV2Edit` → `applySketchEdit`
（`sketch-v2-edit-tools.ts:2755-2768`、`useSketchSystem.ts:772-875`）；创建/删除草图
只走 `createSketchV2`/`deleteSketchV2`；**不新增第二套草图写 RPC、不新增第二建模 API、
不回落 `insertSketch/updateSketch`**。

---

## 3. 实体类型路线（8 个非可写 kind）

| kind | shared（白名单/parser） | backend（求解/output） | 渲染/区域 | 工具 UX | 备注 |
|---|---|---|---|---|---|
| ellipse | 加入 writable + 严格几何 parser；尺寸/约束绑定规则 | 求解、区域 loop、output record；cold rebuild | 装饰件投影；closedCurve | 椭圆工具（当前 gated） | 14/14 的第一步 |
| ellipticalArc | 同上 | 同上；开放曲线 | 同上 | 椭圆弧工具 | 与 ellipse 同批 |
| bezier | 加入 writable；控制点/退化校验 | 求解/DOF、区域、曲线离散 | 精确曲线 + 选择 | 复用 `Sketch.Bezier` | 现有 v1 UI 可改 v2 commit |
| polyline | 加入 writable 或明确“多 line 构造器” | 区域/共享顶点 | 折线显示 | 新/扩展工具 | 需先做领域决策，避免两套语义 |
| regularPolygon | 一等领域 kind 还是构造器分解 | 若第一类：求解/区域 | 闭合显示 | 现有 Polygon 工具已写 lines | **推荐保留构造器分解**；kind 仅用于读/导入 |
| rectangle | 同上 | 同上 | 同上 | 现有矩形工具写 4 lines | 同上 |
| text | 白名单 + glyph/字体元数据 | 区域生成依赖 glyph 轮廓 | 文本渲染/选择 | 文本工具 | 需 glyph provider ADR 与字体许可 |
| image | 白名单 + 引用/placement | 不参与求解/区域 | 图像渲染/存储 | 插入图像 | profile ineligible，不得消费 |

**判定**：ellipse/ellipticalArc/bezier/polyline 是真正的实体能力缺口；rectangle/regularPolygon
当前由构造器分解覆盖，S4c 先冻结“读 kind、写 lines”的现状，禁止既写 lines 又写同名 kind。
text/image 属独立授权域，不能以 S4 主切片“顺手”打开。

---

## 4. 外部引用（Use / Pierce）：契约缺口与拟议 additive 形状

**缺口（事实）**
- v2 设计**有** `SketchExternalRefV2`（`sketch-ir.ts:4146-4154`；来源 `QuerySpecV2|PersistentRefV2`，
  全 pin、`derivation=project|intersect|use|import`、`resolutionState=resolved|stale|ambiguous|unsupported`）。
- v2 **写面没有**任何 externalRef op；binding 明确排除 external（`LubanFeatureRpcInterface.ts:2102-2108`），
  `createSketchV2` 只建空表（`:3131-3132`），`applySketchEdit` 不接受（`:281`）。
- v1 通道（`insertSketch/updateSketch.projections/externalRefs`，`:1682-1696`）是唯一现存写路径，
  S3 已关闭产品入口。

**拟议 additive（Proposed；未冻结，需新 ADR + CCB + paired backend）**

```text
SketchEditOpV2 +=
  createExternalRef { opId, draftKey, derivation: "project"|"use"|"import"|"intersect",
                      source: QuerySpecV2 | PersistentRefV2,
                      sourceRevision, sourceConfig }
  updateExternalRef { opId, externalRefId, sourceRevision?, sourceConfig? }   // 重 pin/重投影
  deleteExternalRef { opId, externalRefId }
SketchEditBindingRefV2 += { kind:"external", externalRefId, entityId, role? } // 仅 pierce 等显式允许的约束
idMap.kind += "externalRef"
```

- **服务端生成 projected/imported 实体**（origin、`externalRefId`、`entityToSource` 只由 backend 写）；
  客户端**不得**提交 projected 几何，避免第二套投影真源。
- 所有来源必须全 pin（`sourceRevision`/`sourceConfig`/scope），禁止 head/latest；失效、
  stale、ambiguous 一律 fail-closed 并带稳定诊断。
- `deleteExternalRef` 必须在同一批次内处理派生实体/约束：默认拒绝删除仍被约束引用的行；
  显式级联须报告。
- 一次提交 = 一个有序批次 = 一次 undo；投影/求解在 backend 内完成；失败零写。
- pierce 优先建模为“外部 binding 的 pierce 约束”；若 backend 选择 externalRef 派生语义，
  必须给出与求解器一致的 DOF/状态映射，不得两套。

**backend 依赖**：同草图/同 Part Studio 投影、模型边/面拓扑解析、外部实体排除 DOF、
source revision/config 解析、stale/ambiguous 检测、ACL/租约/事务/undo。Use 与 Pierce
可分两步：先 Use（草图→草图投影），后 Pierce（模型边 + 求解约束）。

---

## 5. 求解 / 输出 / undo / 特征消费产品化

| 关注点 | 目标产品行为 | 今日门槛 | 验收（S4f） |
|---|---|---|---|
| Solver | worker 求解；DOF/冲突/失败稳定返回；冲突零写 | `SKETCH_V2_SOLVER_MODE=worker`（default off） | 隔离真栈：solve/reject/undo 全链路；失败码钉死 |
| 欠约束/可消费 | 目标允许“可消费 + DOF 警告”或 strict 模式（D-A13）；当前 shared 强制 underConstrained `outputEligible=false`（`sketch-ir.ts:8312-8326`） | 保守默认；策略未决 | ADR/CCB 决策；UI 警告；区域/特征行为与决策一致 |
| Output | 仅消费已持久化 `SketchOutputRecord`；ready/unavailable 全有或全无；不合成 | `SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true` | ready 的 region/wire/curve 与 design head 严格一致；stale/under-constrained 等 reason 可见 |
| Undo | design+output 同一逻辑命令/一个用户可见 undo；receipt 报 `outputState`；不得静默“设计成功、输出 pending、下游不可用” | `SKETCH_V2_OUTPUT_UNDO_GROUP` off；create/edit 的设计是一个 EditTxn，输出是独立内部事务 | 与 output enforce **同批**开启（`SKETCH_V2_OUTPUT_UNDO_GROUP=on`）；撤销/重做后 output/region 失效/恢复可观察 |
| 特征消费 | 仅 `RegionRefV2` + 全 pin；legacy/数字下标/坐标回退禁止；未解算/不合格 fail-closed | `SKETCH_V2_FEATURE_CONSUME=off` | 特征对话框、冷重建、版本 pin、失效引用全链路；无 v1 regions 生成 |
| 证据 | E2 隔离真栈 + E3 产品 e2e，由独立 runner/QA 签收 | 无 | 真栈未执行即写“未执行”，不得写 PASS |

**配对门槛（不可绕过）**：RPC 源码 1.92；paired backend 1.92+；S3 §8 全部门同时开启
（`RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_CREATE/DELETE=on`、`OUTPUT_RPC=on`、
`OUTPUT_MODE=enforce`、`FEATURE_CONSUME=on`、`DIMENSION_EXPRESSION=enforce`、
`SOLVER_MODE=worker`、`SHARED_VERTEX_REGIONS=enforce`、`OUTPUT_RECORD_V105_ENABLED=true`、
`RPC_V2_FIELDS_MODE=enforce`）。任何一项缺失，web 必须 fail-closed，不得回退 v1。

---

## 6. 切片顺序 S4a–S4f

| 切片 | 内容 | 依赖 | 静态/单元验收 | 真栈验收 | 回滚 |
|---|---|---|---|---|---|
| **S4a Web 工具补齐 A（授权后启动）** | Offset（仅单成员）、Slot（仅单直线槽）、Fillet、Chamfer、active-sketch 剪贴板粘贴 + 树内粘贴改 v2 design-pinned 批次（S3 残留 v1 `updateSketch` 路径先删除并 fail-closed，恢复归本切片）：纯计划 + `commitSketchV2ToolPlan` 单批；**保持工具禁用直到 paired gates + E2**，不得在真栈前收缩禁用集合/暴露入口；ledger 标 `partial` 并记“true-stack 未执行” | 现有 shared v2 ops；无新 RPC；需 Owner 实现授权 + 切片 AIRR | E1：planner 单测（成功/失败/零写/一次批次）、禁用集仍 fail-closed、ledger 逐命令行 | E2 延后 | revert web；工具回到禁用/fail-closed；无数据迁移 |
| **S4b Web 工具补齐 B** | Midline、Transform（normal/user 实体）；先采 live 证据再实现 | S4a 模式；live 证据 | E1：同上；证据文件登记 | E2 延后 | 同上 |
| **S4c shared additive 微批 + 实体 A** | `updateEntity.entityClass`（构造切换）；ellipse/ellipticalArc/bezier/polyline 白名单/parser；rectangle/regularPolygon 决策冻结；**链式 Offset 的 v2 关系/求解扩展**；**Slot 弧/整圆/闭环槽 v2 语义** | shared CCB；paired backend 求解/输出 | shared parser 正/负测试；web 工具测试；contract freeze/bundle | E2 隔离栈（entity 求解/区域/undo） | additive default-off + 版本 bump；共享回滚须与 web/backend 同批；旧数据只读 |
| **S4d 外部引用/投影** | externalRef edit ops + Use（投影）；Pierce（external binding）；**Intersection 投影/交点后端路径** | S4c 契约基础；backend 投影/拓扑 | op/parser/绑定单测；失败矩阵；无客户端投影 | E2 隔离栈；E3 产品 | 关 op/gate，web fail-closed；已写 externalRefs 保持只读可见 |
| **S4e 导入/独立授权（deferred）** | DXF、text、image | 许可（DXF/字体）、glyph provider ADR、渲染/存储 | 只做契约/许可门测试；不接假入口 | 未执行（blocked） | 保持 gated；不开入口 |
| **S4f 产品化与证据** | solver/output/undo/feature-consume gates 开启、欠约束策略、one-undo、E2/E3 | **paired backend 1.92+ + 全 gates**；S4a–d 已完成 | E1 只作前置 | E2/E3 独立 runner | gate 关闭 + web fail-closed；已产 v2 文档只读，不做迁移 |

**建议**：获得 Owner 明确实现授权并完成切片 AIRR 后，可启动 **S4a**（纯 web、现有 v2 ops，且仍保持工具禁用直到 E2）。S4b 可在 live 证据齐后启动。
S4c 起必须等 shared CCB 与 backend 配对；S4d 起必须等 backend 投影；S4e 等许可；
S4f 必须等 paired 1.92+ 与全部 v2 gates，**在此之前 S4 不能宣称完成**。

---

## 7. 每切片 AIRR 清单与复用矩阵要求

每个切片开工前必须单独完成 AIRR（模板 §1–§9），至少包含：

1. **范围/非目标**：列出该切片解除的精确命令/kind；明确不包含的 v1 wire 删除（S5）。
2. **复用矩阵**：itwinjs-core、`packages/editor`、`packages/viewer`、`packages/shared`
   （v2 ops/parser/读面）、私有 backend gates、native/solver；逐项写“复用/扩展/不适用”，
   禁止新建第二实现。
3. **接口判定**：是否新增 op/字段/RPC；additive/default-off/版本 bump/CCB/ADR；
   producer（shared）→ backend → web 的配对顺序。
4. **写路径**：仅 `applySketchEdit`/`createSketchV2`/`deleteSketchV2`/`getSketchV2Output`；
   工具仅 `Sketch.*` toolId；不 unregister（S5 才退役）；无 v1 回落。
5. **事务/undo/HITL**：一次确认=一个有序批次=一次 undo；失败零写；破坏性操作预览→确认。
6. **测试/证据**：planner 单测（成功、稳定失败、零写、批次上限）、只读谓词、能力账本逐命令行；
   真栈 E2/E3 计划与“未执行”声明；独立 runner。
7. **回滚**：web revert、shared default-off、gate 关闭；v2 已写数据只读；无迁移/回填。
8. **文档**：能力账本/overrides、`docs/README`、contract bundle、接口冻结矩阵同 PR。

**禁止**：以 S4 程序级 AIRR 代替切片 AIRR；以“工具已存在”代替 v2 写路径；以
jsdom/静态测试代替真栈证据；把 `gated` 与“已实现但产品禁用”混写。

---

## 8. 风险、不宣称与完成条件

| 风险 | 处置 |
|---|---|
| 过度宣称 | 每切片 ledger 逐命令降级/升级；未配对前只写 partial/gated；真栈未执行写“未执行” |
| shared 契约漂移 | additive/default-off；严格 parser；版本 bump + 双端同批；CCB |
| 求解/输出回归 | 隔离真栈；区域身份/signature pin；cold rebuild；独立复核 |
| 欠约束策略未决 | D-A13 ADR/CCB；默认保持保守 `outputEligible=false`，不得先开产品 |
| design+output 两 undo | 不宣称 one-undo；S4f 与 output enforce 同批开 `OUTPUT_UNDO_GROUP` |
| 外部拓扑/投影 | Use 先草图→草图；Pierce 后置；stale/ambiguous fail-closed |
| 许可 | DXF/字体/导入保持 blocked-license fail-closed；不接假入口 |
| v2 数据回滚 | 一旦写入 v2-only 文档，旧 v1 build 不可读；回滚=迁移/恢复或 paired backend 回滚 + ADR/CCB |
| 私有仓耦合 | 公共仓只改契约/web；backend 改动走 X 项与 paired release，不在本仓出现私有源码/证据 |

**完成条件（硬）**：S4 的完成 = S4a–S4d 产品切片 + S4f 的 paired backend 1.92+ 与
全 v2 gates 开启 + **E2 隔离真栈与 E3 产品 e2e 由独立 runner 签收** + 能力账本与证据
同批更新。**仅 S4a/S4b 的 E1 静态/单元结果不构成 S4 完成。**

**不宣称**：本文不宣称 v2 已补齐、工具可用、14/14 可写、外部引用可写、求解/输出/undo/
特征消费闭环、true-stack/e2e 通过、能力 `supported/full`、接口/schema 冻结、Gate 变化或 release；
不包含私有源码、native 证据或密钥；真栈未执行即写“未执行”。

## 9. 参考

- `docs/architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`（D-FT08-04/05、§5 S4）
- `docs/architecture/AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md`、`docs/evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md`
- `docs/architecture/ADR-FT-04-FEATURE-LAYER-QUERY-MANIFEST-2026-12-12.md` D-FT04-07；
  `ADR-FT-05-COMMAND-UNDO-VERSION-2026-12-12.md` D-FT05-04
- `docs/architecture/FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §4（草图闭环、D-A13/D-A14）
- `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md` M05
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`、`LubanFeatureRpcInterface.ts`、
  `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/{sketch-v2-disabled-commands,sketch-v2-edit-tools,sketch-v2-output-ui,sketch-clipboard,sketch-use}.ts`、
  `hooks/useSketchSystem.ts`、`tools/sketch/*`、`dialogs/FeatureDialog.tsx`
