# AIRR（Draft）— P1-A v2 草图关系管理 UI：编辑 / 跳过实例 / 删除关系

- 标题：v2 草图关系（Mirror / Linear Pattern / Circular Pattern）的既有关系
  发现、参数编辑、实例 skip、关系删除与 Mirror 线管理的 UI/事务设计
- 日期：2026-12-10
- Owner：chenjinxian（**审批状态：Draft / Pending Owner；未批准、未实现、不是
  证据、不是产品启用、不是 Onshape 1:1 结论**）
- 关联需求/行：`R-SKETCH-01..03`（relations ADR / Mirror / Pattern）、
  `R-SKETCH-24`（关系产品显示/拾取/编辑过滤 READY 子集）、`B0-02`
- 关联决定：`OWNER-DECISION-QUEUE-2026-12-10.md` **DQ-06**（relations ADR；
  `DQ-09` 仅在与 Mirror/Midline 特化相交处引用）
- 预计影响仓：`luban-cad/apps/web`（主）；`packages/viewer` 仅回归；
  `packages/shared`、私有 `modeling-server` **预期无契约变更**（relation op
  与严格 parser 已在未发布列车中；本 AIRR 只消费）；`editor`/`itwinjs-core`/
  `imodel-native` 不涉及
- 是否需要 ADR：**是，但已有 Draft**。实现级 schema/账本/op 集以
  `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（下称“relations ADR”）为准；
  本 AIRR 只评审 **关系管理 UI 的实现就绪性**，不替代、不扩权、不冻结任何契约。

> **状态（不得被选择性引用）**：本文件是 **read-only 设计/AIRR 草案**；没有
> 产品代码、没有测试改动、没有 commit/push/release。relations ADR 仍 Draft；
> `SK-E07`（Mirror）/`SK-E08`（Linear/Circular Pattern）仍 `not-collected`，
> W0-A `accepted=0`。产品默认仍 off：`VITE_SKETCH_V2_RELATIONS` /
> `SKETCH_V2_RELATIONS` 缺省 off，`SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release**。公共仓不记录私有绝对路径、私有源码、密钥或 native 证据。

---

## 0. 读前：现有事实与证据边界

> 本节只做“设计输入对齐”，不是批准，也不把工作树实现当产品可用。

| 输入 | 路径（相对仓库根） | 本 AIRR 如何使用 |
|---|---|---|
| relations ADR（Draft） | `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md` | §3 账本/§4 op/§5 UI 接线是唯一设计基线；R-08/R-09/R-10 语义、§8/§9 计划 |
| Mirror v2 真栈 UI e2e | `docs/architecture/R-SKETCH-RELATIONS-MIRROR-UI-E2E-EVIDENCE-2026-12-10.md` | 证明 **create** 一条 relation/一次批次/一次 undo/冷开；明确未覆盖 update/delete/skip/编辑入口 |
| Pattern web 证据 | `docs/architecture/R-SKETCH-RELATIONS-PATTERN-WEB-EVIDENCE-2026-12-10.md` | 证明 gizmo create 分支、shared 预览、一次 `applyV2Edit`；明确无编辑/skip/delete |
| Pattern 私有 materializer 证据 | `docs/architecture/R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md` | 私有 StandaloneDb 已覆盖 create/update/skip/delete/count/second/undo/引用保护（类别级）；本 AIRR 不复制私有源码 |
| R-SKETCH-24 READY 子集 | `docs/architecture/R-SKETCH-24-READY-SUBSET-WEB-EVIDENCE-2026-12-10.md` | 关系产品可见性纯函数、显示/拾取/Delete 隐藏拒绝、默认 off |
| shared 契约 | `luban-cad/packages/shared/src/modeling/sketch-relations.ts`、`rpc/LubanFeatureRpcInterface.ts`、`rpc/v2-fields.ts` | `createRelation`/`updateRelation`/`deleteRelation`/`skipRelationInstance` 已存在；`instanceIndex` 严格 1..999；账本/展开/`countInRange` 语义 |
| web 现状 | `apps/web/src/modules/part-studio/**` | 只有 create（Mirror + Pattern gizmo）；**无** update/delete/skip UI，`SketchEditBatchBuilder` 也未暴露这三个 op |
| Onshape 语料 | `docs/research/onshape-help-analysis/sections/ps-sketch.md` | 仅 Help 二次整理：Edit pattern 入口、删除实例不破坏阵列、改 count 不复活、>10 只预览前 10；非 live 证据 |

**关键现状差距（诚实登记）**：

1. web `SketchEditBatchBuilder` 只有 `createRelation`；shared op/parser 已有
   `updateRelation`/`deleteRelation`/`skipRelationInstance`，但 web 无调用面。
2. v2 Delete 路径 `planSketchV2Delete` 不识别 relation-owned 的**有效**产品；
   今天若选中 active 生成实体按 Delete，会规划 `deleteEntity` 并由后端
   `sketch/relation-owned-edit` 拒绝（私有证据）；本 AIRR 要把该路径改成
   “skip（Pattern）/明确拒绝（Mirror）”，而不是继续发 doomed RPC。
3. `v2SelectedPicks` 的隐藏过滤只覆盖账本判定的 skipped/out-of-grid 产品；
   active 产品正常可选，因此“从生成实体发现关系”可行，但缺少
   entity → relation/instance 的映射纯函数与菜单项。
4. `SketchPatternGizmo` 的 v2 分支只面向 create：参数映射固定为
   `angle` 方向 / `nominal` 圆心；编辑时必须保留既有 `line` 方向 / `entity`
   圆心参数模式（除非用户显式改动手柄），否则一次无操作编辑会把参数语义
   改写。
5. shared `expandSketchRelationPlan` 对 Pattern 要求 **每个 in-grid 槽位都有
   账本记录**（`patternSlotMissing`）。因此“count/second 增大”的编辑预览对
   **持久化账本**不足以展开：必须补 **仅预览** 的缺失槽位记录（同 create
   预览的合成账本技术），提交仍由服务端分配。任务文本“设计已有记录、
   无需合成账本”只在 count/second 不变或缩小时成立。
6. `>10 实例只预览前 10` 在 create web 切片也尚未实现（证据文档未宣称）；
   编辑预览若沿用同一实现，仍属未完成项，不得在验收中默认通过。
7. `SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off：relation 编辑/删除会改变 Region
   集合；“一次 undo 同时退 design+output”只在隔离栈开启 grouping 时成立
   （Mirror 证据 §5.2）。产品语义仍属 CCB/开放项。

---

## 1. 目标与验收

### 1.1 用户问题 / 业务目标

v2 关系已具备 **create**（Mirror 真栈；Pattern web+私有默认 off），但用户
创建关系后无法：

- 从生成实体找到并重新打开**同一条**关系的参数编辑；
- 修改 count/间距/角度/第二方向/圆心等参数而保持实例与下游 ID 稳定；
- 跳过（删除）单个阵列实例并保持“改 count 不复活”的 Onshape 语义；
- 删除整条关系（含 Mirror）并得到引用保护与一次 undo；
- 在失败/陈旧设计/开关关闭时得到稳定、可诊断的零写行为。

**目标**：在**不新增工具/toolId/RPC/schema/第二预览/第二 undo** 的前提下，
为已持久化的 `SketchDefinitionV2.editRelations[]` 提供完整的管理 UI：

1. 选择生成实体 → 解析 relation/instance（账本唯一权威）；
2. Pattern：重开同一 `SketchPatternGizmo` 编辑模式，加载持久参数，shared
   `expandSketchRelationPlan` 预览，一次 `updateRelation` 提交；
3. Pattern：Delete/上下文 → `skipRelationInstance`（index 1..999；seed 不可
   skip；Mirror 不提供）；
4. 任意 relation：显式删除 → `deleteRelation`（seed 保留；下游引用保护）；
5. Mirror：编辑镜像线（`updateRelation`）、删除关系；无 skip；
6. 失败零写、一次批次一次 undo、冷开一致、flag 默认 off 时逐字不变。

### 1.2 可观察验收（Draft）

| # | 验收 | 证据等级 |
|---|---|---|
| M-A1 | 发现/选择：active 生成实体/顶点/约束可经账本解析到恰好一条 relation + `instanceIndex/instanceKey`；skipped/out-of-grid 产品不可见/不可选；不新增选择 kind | E0/E2 |
| M-A2 | Pattern 编辑：从生成实体进入同一 gizmo；初始值 = 持久参数（direction/distance/count/second/center/angle/equalSpacing/reverse）；未改动的 `line` 方向 / `entity` 圆心参数模式不被静默改写 | E0/E2 |
| M-A3 | Pattern 编辑预览：shared 展开与提交同一算法；count/second 增大时补“仅预览”缺失槽位记录，提交由服务端分配；不改 store/params/RPC | E0/E2 |
| M-A4 | Pattern 编辑提交：恰一次 `applyV2Edit`、恰一条 `updateRelation`；kind/seed 集不可变；服务端只追加缺失记录/保留越界 ID；一次 undo | E1/E2 |
| M-A5 | Skip：选中 Pattern 生成实体按 Delete → 每实例一条 `skipRelationInstance`（去重）同一批次；seed index 0/Mirror/slot/混合选择稳定拒绝 | E0/E2 |
| M-A6 | Skip 终态：skipped 记录/ID 保留但永不复活；改 count/参数/重开/undo 后语义正确；产品隐藏（显示/拾取/编辑/删除） | E1/E2 |
| M-A7 | 删除关系：显式上下文 + 确认；一次 `deleteRelation`；生成产品移除、seed 保留；下游特征引用/用户约束绑定守卫失败时零写 | E1/E2 |
| M-A8 | Mirror 管理：重开 `Sketch.Mirror` 仅换轴（seed 固定）；一次 `updateRelation`；删除关系；Delete 对 Mirror 产品稳定拒绝并引导“删除镜像” | E0/E2 |
| M-A9 | 失败/陈旧：pin 复验、relation 消失、kind/seed 变化、非法参数、超限、服务拒绝 → 稳定码 + 零写（revision/designHash/journalSeq/idMap 不变） | E0/E1/E2 |
| M-A10 | 一次批次一次 undo；redo 允许 `retiredUndo` 语义；冷开重读账本/隐藏/删除一致；不依赖 solved cache；无 v1 回退 | E1/E2/E5 |
| M-A11 | 默认 off：relations flag off 时无菜单/徽标/编辑入口；既有 v1/v2 只读行为逐字不变；relation 数据只读 | E2 |
| M-A12 | Onshape live：`SK-E07/E08` 的 Edit pattern 入口/删除实例行为/确认/文案被采集并复核 | E3（当前 `not-collected`） |

### 1.3 Onshape 证据状态（不得臆造）

| 行为 | Help 二次整理（非 live） | 本 AIRR 的处理 |
|---|---|---|
| Edit pattern 入口 | 鼠标悬停阵列实例 → 右键出现的图案图标 → `Edit pattern` → 调整 → 绿色对勾/确认（`ps-sketch.md` §7.1/§附录） | 设计“选择生成实体 → 上下文菜单 `Edit pattern`”为 Phase 1 入口；悬停徽标为可选项（OD-02/OD-03）；**live 未采集** |
| 删除实例 | “可删除阵列中任一实体且不破坏阵列；改实例数不会恢复已删实体（位置留空）” | 设计为实例级 skip；键位/菜单/是否确认、删除多实体实例中的一个实体是否等于整实例 skip **均未采集**（OD-01） |
| 改 count | 不复活已删实例 | 与账本 `state:"skipped"` 终态一致；恢复 count 只复活 active 越界记录 |
| >10 预览 | 实例超过 10 个只预览前 10 | 沿用 relations ADR；create/edit 预览的实现仍是缺口（§6/§7） |
| Mirror 编辑/删除实例 | Help 只描述镜像工具流程；未文档化“编辑镜像关系”“删除单个镜像实例” | Mirror 编辑线/删除关系为设计提案；skip 明确不提供；**live 未采集**（SK-E07） |
| 确认/错误文案/undo | 未采集 | 以本 AIRR 提案 + `not-collected` 标记；不得标 `F` |

### 1.4 非目标

- 不实现 Slot / Transform relation；不实现 Pattern-of-pattern（nested 禁止）。
- 不改变账本/schema/op/上限；不新增 RPC 方法、不新增 `idMap.kind`。
- 不实现特征级 pattern/mirror（F-5）。
- 不把 v1 独立副本/`mirror` 约束/`slotWidth` 升级为关系；C4/X-30 不变。
- 不实现求解器传播（seed 拖动实例跟随）、RegionRef 自动重 pin。
- 不宣称 Onshape 1:1、不宣称关系 UI 产品启用。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径（公共仓相对） | 结论 |
|---|---|---|---|---|
| itwinjs-core | 事务/undo、工具生命周期 | `BriefcaseTxns`/`saveChanges`；`PrimitiveTool` | `itwinjs-core/` | 复用；不改源码 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用/回归 |
| luban-cad/packages/viewer | 视口/装饰件/选择 | 装饰件只显示；选择适配 | `packages/viewer/` | 复用；预期不改 |
| luban-cad/packages/shared | relation 设计/账本/parser/展开 | `SketchDefinitionV2.editRelations`；`expandSketchRelationPlan`；四类 relation op 严格 parser；`sketchRelationInstanceKey` | `packages/shared/src/modeling/sketch-relations.ts`、`rpc/v2-fields.ts`、`rpc/LubanFeatureRpcInterface.ts` | **复用，零契约变更**（除非评审要求 shared 纯函数；见 §4） |
| luban-cad/apps/web | 关系创建/选择/显示/Delete | createRelation（Mirror/Pattern）；`sketch-v2-relation-visibility`；`planSketchV2Delete`；`SketchPatternGizmo`；`CanvasContextMenu` | `apps/web/src/modules/part-studio/**` | **扩展**（本 AIRR 的核心） |
| 私有 modeling-server | 账本分配/regeneration/引用保护 | `updateRelation`/`deleteRelation`/`skipRelationInstance` 已实现默认 off；StandaloneDb 证据 | 私有仓（类别级；不得复制源码/路径） | **复用**；需确认下游引用守卫稳定码（§5.4） |
| 私有 webhook-agent | 无 | — | — | 不适用 |
| imodel-native | 无（2D） | — | — | 不适用 |
| imodelhub-services | 无 | — | — | 不适用 |
| 官方 clients/BisSchemas | 无 | — | — | 不适用 |
| DanQing/参考项目 | 不适用 | — | — | 不适用 |
| Onshape live | 1:1 规范 | W0-A `SK-E07/E08` | `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md` | `not-collected` / `accepted=0` |

---

## 3. 复用决策矩阵与交互模型（提案）

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 关系发现（entity → relation/instance） | `editRelations[].instances[].entityIds/vertexIds/constraintIds` | 高（账本唯一权威） | **新建纯函数索引**（web `internal/`，零 RPC） | 不新增 schema；不按坐标/下标反推身份 | MIT/自研 |
| 选择 | `store.canvas.selection` + `sketchV2Entity/Vertex/Constraint` | 高 | **复用**；不新增选择 kind/第二权威 | 现有 v2 拾取已覆盖生成产品 | 自研 |
| 关系产品可见性 | `sketch-v2-relation-visibility.ts` | 高 | **复用**（skipped/out-of-grid 已隐藏）；编辑会话仅加 UI-only 抑制集合 | 不写设计、不做第二套显示事实 | 自研 |
| Pattern 编辑 UI | 同一 `SketchPatternGizmo` + store `startSketchPattern` 会话 | 高 | **扩展会话 `{ kind, relationId? }` + 编辑初始化** | 不新增第二 gizmo/对话框/工具 | 自研 |
| Pattern 预览 | shared `expandSketchRelationPlan` | 中（需补缺失槽位） | **复用 + 预览专用合成槽位** | 不能新增服务级预览 RPC | 自研 |
| Pattern 提交 | `applyV2Edit` + `SketchEditBatchBuilder` | 中（缺 3 op 方法） | **扩展 builder** 暴露 shared 已有 op | 不新增写 API/第二 undo | 自研 |
| Skip 规划 | 账本 + `skipRelationInstance` | 高 | **新建 web 纯 planner** | 服务端 op 已存在；UI 需去重/拒绝矩阵 | 自研 |
| 删除关系 | `deleteRelation` + 服务端守卫 | 高 | **复用**；上下文 + 确认 | 不新增级联删除 API | 自研 |
| Mirror 编辑 | `Sketch.Mirror` v2 分支 | 中（只有 create） | **扩展 v2 编辑会话（仅换轴）** | 不新增 Mirror 对话框/第二预览 | 自研 |
| 右键菜单 | `CanvasContextMenu`（选择驱动纯函数） | 中（v2 选择当前空菜单） | **扩展** relation 动作 | 复用唯一菜单模型 | 自研 |

### 3.2 交互模型（提案）

#### 3.2.1 发现与选择

- **唯一映射**：新增 web 纯函数模块（建议
  `apps/web/src/modules/part-studio/internal/sketch-v2-relation-target.ts`）：
  - `buildSketchV2RelationOwnershipIndex(definition)`：一次 O(n) 建立
    `entityId/vertexId/constraintId → { relationId, kind, index, instanceKey, state }`；
    严格 parser 保证每个生成 ID 恰好属于一条记录；重复/孤儿 → fail-closed。
  - `resolveSketchV2RelationTargetForSelection(design, selection)`：把唯一选择
    权威中的 v2 条目映射为 relation/instance 目标；非 v2 条目忽略（由调用方
    判定）；混合/跨 relation → 稳定拒绝（§3.2.3）。
- **选择**：不新增 `SKETCH_V2_SELECTION_KINDS`；生成实体/顶点/约束仍以
  `sketchV2Entity`/`sketchV2Vertex`/`sketchV2Constraint` 进入
  `store.canvas.selection`。整实例选择（点一条生成边选中整实例）Phase 1 不
  提供；条目自身已足够定位实例。
- **可见性**：skipped/tombstoned/out-of-grid 产品继续由
  `sketch-v2-relation-visibility` 隐藏（显示/拾取/Delete/拖拽/尺寸编辑）；
  关系管理入口只对**可见**产品出现。
- **关系徽标（可选）**：Onshape Help 的“悬停实例 → 图案图标 → Edit pattern”
  是文档行为，live 未采集。Phase 1 以“选中生成实体后的画布右键菜单”为基线
  入口；徽标 overlay（DOM 按钮锚定实例确定性屏幕点、纯显示、不参与拾取）
  列为 OD-02，若做必须只读投影、零持久化、默认 off。

#### 3.2.2 Pattern 参数编辑（同一 gizmo 的编辑模式）

- **入口**：选中生成实体 → 右键 `Edit pattern`（i18n 文案明确 kind）。宿主经
  所有权索引解析 relation，调用既有 store `startSketchPattern` 扩展签名
  `startSketchPattern(kind, { relationId })`；`PartStudioCanvas` 在活动 v2 面
  且 relations enforce 时把 `editRelation`（来自当前设计）传给同一
  `SketchPatternGizmo`。不新增 tool/toolId/ribbon 命令。
- **初始化（持久参数 → gizmo 状态）**：新增纯映射
  `gizmoStateFromSketchV2PatternRelation(relation)`：
  - Linear：`direction`（`line` → 由线段方向求 angle；`angle` → 直接使用）、
    `distance`、`count`、`second`（存在时）、`centered`（`true` 仍拒绝）；
  - Circular：`center`（`entity` → 取该 point 实体的 `geometry.position`；
    `nominal` → 点）、`angle`（rad→deg）、`count`、`equalSpacing`、`reverse`；
  - seeds = `relation.seedEntityIds`（只读；seed 集不可编辑，与
    `updateRelation` 不可变一致）。
  - **参数模式保留标记**：若 `line`/`entity` 分支未被用户改动手柄，提交时保留
    原分支；只有用户旋转方向手柄/移动圆心手柄时才降级为 `angle`/`nominal`
    （OD-07；live 未采集）。同理：
    - 既有 gizmo 由 angle 推导 `equalSpacing`（整周 true / 部分角 false）；
      编辑时必须先保留持久 `equalSpacing`，只有用户在编辑会话中改变 angle
      才按同一口径重算，避免“打开即无操作提交”翻转持久语义；
    - `reverse` 当前 gizmo 无开关（create 只映射 true）。编辑时必须原样保留
      持久 `reverse`；是否新增显式反向开关列为 OD-07 的可选项，未决前不改。
  - `SketchV2PatternGizmoState` 需补齐 `equalSpacing`/`reverse`/显式
    `centerEntityId`/`directionEntityId` 等“原样保留”输入（web-only 类型）。
- **预览**：新增
  `planSketchV2PatternRelationUpdate(design, relationId, input)`：
  1. 重新校验 relation 存在且 `kind` 与 gizmo kind 一致；seed 集来自持久
     记录，不以当前选择替换；
  2. 复用 create 侧参数校验（seed/direction/center/limit 等），但 seed 固定；
  3. 构造**投影 relation**：`id/seedEntityIds` 与原记录一致，`instances` 保留
     原记录（含 skipped/tombstoned/越界），仅当 `count/second` 增大时补
     **仅预览** 缺失槽位记录（`state:"active"`、空生成 ID、
     `instanceKey = relationId:index`；不铸造 StableId、绝不进入请求）；
  4. 调 shared `expandSketchRelationPlan`（`validatePatternLedger` 允许
     active 空列表，preview 可行）；预览设计只追加 `preview:` 占位实体
     （非持久身份）；预览渲染过滤 `countInRange !== false` 且实例 active；
  5. 返回 `{ updateRelation, expansion, previewDesign, previewEntityIds,
     suppressedRelationProductIds }`；`suppressedRelationProductIds` 是当前
     relation 的全部 active 生成实体（会话内 UI 隐藏，避免新旧几何重叠；
     零写）。
  - **显示注意**：`preview:` 实体不在账本中，若对预览设计套用
    `buildSketchV2RelationHiddenProducts` 会被当作“孤儿 relation 实体”隐藏；
    预览模型必须走不带该过滤的显示路径（或显式豁免 preview 前缀）。
  - **>10 预览**：沿用 relations ADR（只渲染前 10，UI 明示 N/总）；当前
    create 切片未实现，编辑切片不得默认合格（§7 known gap）。
- **提交**：Enter/画布单击（与 create 相同）→
  1. `revalidateSketchV2ToolPin` 复验活动草图/设计身份/帧；
  2. 以**最新设计**重新解析 relation（仍存在、kind 一致、seed 集未变）并从
     当前 gizmo 状态重建 update plan（不接受会话启动时的陈旧设计）；
  3. 一次 `applyV2Edit`、恰一条 `updateRelation`（`parameters` 全量替换；
     `kind/seed` 不变）；不产生独立几何 op、不调用 v1 `applyUpdate`；
  4. 成功后清空选择（生成 ID 可能因 count 变化而新增；避免陈旧选择），刷新
     设计读面并 toast“阵列已更新”；失败保留草图/预览与选择，稳定码透出。
  - count 增大时服务端追加缺失账本记录；count 缩小保留越界记录/ID；UI
    不依赖 idMap（update 无 idMap），只依赖刷新后的设计读面。
- **取消**：Esc/退出草图 → 零写；不得留下半套实例或本地关系。

#### 3.2.3 跳过实例（Pattern only）

- **删除规划**：新增纯 planner（同 `sketch-v2-relation-target.ts` 或
  `sketch-v2-relation-manage-logic.ts`）：
  `planSketchV2RelationDelete(design, selection, { isVisible })`：
  - 选择条目先经既有隐藏过滤（skipped/out-of-grid 不可进入）；
  - 全部为**同一/多条 Pattern** 的生成实体/顶点 → 去重 `instanceIndex`，输出
    有序 `skipRelationInstance` 列表（index 1..999；账本不存在则 fail-closed）；
  - 仅选中生成**约束/尺寸** → 稳定拒绝（删除尺寸不应删除几何；引导编辑
    relation，OD-01/OD-08）；
  - 混合“关系产品 + 用户实体” → 稳定拒绝（不做部分成功，OD-04）；
  - 命中 Mirror/slot/未知 kind → 稳定拒绝并提示“删除镜像/关系”（Mirror 无
    skip）；
  - 选择为空/无 relation 产品 → 返回 `none`，宿主走既有
    `planSketchV2Delete`（逐字不变）。
- **键位与确认**：Delete = 跳过所选实例（Onshape Help 的“删除实例不破坏阵列”
  语义；**键位/菜单 live 未采集**）。Phase 1 **不弹确认框**（可撤销、单批次；
  P0-10 的“可撤销或 HITL”满足），成功 toast“已跳过实例 N；可撤销”。
  上下文菜单同时提供 `Skip instance`（显式可发现性）。
- **终态**：`state:"skipped"` 持久；改 count/参数/重开/cold reopen 都不复活；
  count 恢复只复活 active 越界记录；skipped 记录/ID 保留用于诊断与失效判定。
- **隐藏**：skipped 产品由可见性纯函数隐藏（显示/拾取/编辑/Delete）；
  编辑 gizmo 中不预览 skipped；是否在编辑模式用幽灵标记表示“空槽”列为
  OD-08（Phase 1 默认不显示）。
- **Undo/Redo**：一次批次一次 undo；undo 恢复到 skip 前状态（历史回滚，不是
  “复活”语义）；redo 重新 skip；redo 若按 `retiredUndo` 分配新 ID，旧选择/
  下游引用 fail-closed（成功后选择已清空）。
- **幂等**：服务端重复 skip 幂等（私有证据）；UI 因产品隐藏不会重复选中；
  陈旧选择重复提交按服务端结果诚实呈现。

#### 3.2.4 删除关系

- **入口**：生成实体右键菜单 `Delete pattern` / `Delete mirror`（kind 判别）；
  若徽标实现，徽标菜单同源。删除对象是**整条 relation**，不是实例。
- **确认**：级联删除多个生成实体/约束/尺寸，且可能使下游引用失效；Phase 1
  使用既有画布删除 HITL 风格确认框（“将删除 N 个生成实体；seed 保留；
  下游引用可能失效”）。确认后一次 `applyV2Edit` 一条 `deleteRelation`。
  取消/失败零写，保留选择。
- **语义**：服务端级联移除/墓碑化生成产品；seed/方向线/圆心**保留**；
  生成 ID 永不复用；relation 自身从 `editRelations` 移除。
- **引用守卫**：
  - relation 存在期间，删除 seed/direction/center 实体 → 服务端
    `sketch/entity-in-use`（私有证据 §1.6）；UI 不越权预判，只透出稳定码。
  - `deleteRelation` 本身受下游特征 params 引用/用户约束绑定守卫（私有证据
    §1.6）；失败零写并以服务端稳定码呈现；**具体下游引用码需在实现前与私有
    仓确认**（当前证据未写明码名；不得在公共仓臆造）。
- **Undo**：一次批次一次 undo；redo 重新删除；IDs 按 `retiredUndo` 语义，
  下游旧引用 fail-closed。
- **可见性**：删除成功后产品不再存在（或 tombstoned 不可见）；刷新设计读面
  即可；无“隐藏但仍在账本”的歧义。

#### 3.2.5 Mirror 管理

- **编辑镜像线**：生成实体右键 `Edit mirror` → 复用 `Sketch.Mirror` 的 v2
  分支进入“仅换轴”编辑会话（`IModelApp.tools.run(toolId)` 无参数注入通道，
  需既有 session/handoff 模式：模块级 pending relationId 或 store 字段，安装
  时读取；不新增第二工具）。工具进入 `axis` 相；点同草图 line → shared 展开
  预览（反射用新轴）；Enter → 一次 `updateRelation`
  `{kind:"mirror", mirrorLine:{kind:"sketchLine",entityId}}`；Esc/退出零写。
  seeds 固定为持久记录；新轴退化/与 seed 相交/seed 落在轴上 → shared
  `sketch/relation-invalid` 零写。
- **删除关系**：同 §3.2.4；文案 `Delete mirror`；确认框。
- **无 skip**：Mirror 账本只有 index 0（seed 槽），RPC 严格 parser 拒绝
  index 0；Delete 命中 Mirror 生成产品 → 稳定拒绝
  `web-sketch-v2-relations/skip-unsupported` + 提示“删除镜像关系”。
- **不做**：镜像线改为平面/face/edge（Phase 2，external refs 写支持门控）；
  Mirror 生成 `symmetric` 约束（SK-E07 live 裁决）。

#### 3.2.6 失败、零写、undo、冷开与默认 off

- **一批一事务**：编辑/跳过/删除各一次 `applyV2Edit` = 一个 EditTxn = 一次
  undo；全部 op 或零。预览/取消/失败不产生 revision/journal/idMap。
- **pin 复验**：编辑提交前 `revalidateSketchV2ToolPin`；relation 必须仍存在
  且 kind/seed 未变；否则稳定码零写（`web-sketch-v2-edit/write-target-changed`
  或 `web-sketch-v2-relations/relation-not-found`）。
- **默认 off**：`VITE_SKETCH_V2_RELATIONS` 缺省/非法 = off → 无菜单项/徽标/
  编辑入口，Delete 走既有路径（若设计含 relation 数据，后端
  `sketch/relation-owned-edit` 仍 fail-closed）；`SKETCH_V2_RELATIONS` off 时
  服务端 relation op 一律 `sketch/relation-disabled`。管理 UI 额外要求
  `VITE_SKETCH_V2_EDITOR=enforce` + 活动 v2 设计，否则按既有工具 gate
  blocked 文案零写退出，**不回退 v1**。
- **冷开**：设计 JSON 中的 `editRelations` 账本 + `origin:"relation"` 产品是
  唯一事实；skipped 隐藏、删除即无、ID/instanceKey 稳定、designHash 反映参数
  变化；不依赖 solved cache。
- **下游**：参数/删除改变 `designHash`；`RegionRefV2` 旧 pin fail-closed，
  不自动重指（CCB-7，OD-12）。

#### 3.2.7 Delete 键路由（确定表）

| 选择内容 | flag off | flag on + v2 可写 | flag on + 非 v2/blocked |
|---|---|---|---|
| 用户实体/约束（无 relation 归属） | 既有 `planSketchV2Delete` | 既有路径逐字不变 | 既有 gate 文案 |
| Pattern 生成实体/顶点（全部条目同属 Pattern） | 不路由；后端拒绝 | `skipRelationInstance`（去重、一批） | blocked 零写 |
| Pattern 生成约束/尺寸 | 不路由；后端拒绝 | 稳定拒绝（引导编辑 relation） | blocked 零写 |
| Mirror 生成实体 | 不路由；后端拒绝 | 稳定拒绝（引导删除关系） | blocked 零写 |
| 混合关系产品 + 用户实体 | 不路由 | 稳定拒绝（无部分成功） | blocked 零写 |
| skipped/out-of-grid 产品 | 不可见/不可选 | 隐藏过滤拒绝（既有码） | 同左 |

### 3.3 必需代码触点（web-only；不新增契约）

| 文件（相对 `luban-cad/apps/web/src/modules/part-studio/`） | 变更 | 约束 |
|---|---|---|
| `internal/sketch-v2-editor.ts` | `SketchEditBatchBuilder` additive 增 `updateRelation(relationId, parameters)`、`deleteRelation(relationId)`、`skipRelationInstance(relationId, instanceIndex)` | 调 shared `parseSketchEditRequestV2`；不新增写通道；op/parser 已存在 |
| `internal/sketch-v2-relation-target.ts`（新） | 所有权索引、entity/vertex/constraint → relation/instance 解析、skip/delete 规划、混合/拒绝矩阵 | 纯函数；零 RPC/零 store 写 |
| `tools/sketch/sketch-pattern-relation-v2-logic.ts` | 参数双向映射（持久 → gizmo；gizmo → update op）；`planSketchV2PatternRelationUpdate`；`commitSketchV2PatternRelationUpdate`；预览缺失槽位合成与 `suppressedRelationProductIds` | 复用 create 校验；不铸造 ID；不新增 RPC |
| `components/SketchPatternGizmo.tsx` | 编辑模式 props/初始值/参数模式保留；预览抑制；提交 update；错误透出 | 同一 gizmo/同一次会话槽；无第二预览/undo |
| `components/PartStudioCanvas.tsx` | Delete 先走 relation planner；上下文菜单回调（编辑/跳过/删除）；编辑会话启动；预览期间 UI-only 抑制；可选徽标 | 选择权威不变；显示投影零写 |
| `canvas/CanvasContextMenu.tsx` | v2 relation 选择驱动菜单项（Edit pattern / Skip instance / Delete pattern / Edit mirror / Delete mirror）；删除关系确认框回调 | 纯菜单模型扩展；不改变非关系选择行为 |
| `stores/use-part-studio-store.ts`、`types.ts` | `SketchPatternSession` 增可选 `relationId`；`startSketchPattern(kind, {relationId?})` | 会话态不是持久身份 |
| `tools/sketch/SketchMirrorTool.ts`、`tools/sketch/sketch-mirror-relation-v2-logic.ts` | v2 仅换轴编辑会话（handoff relationId）；`updateRelation` 计划/提交；删除关系由宿主菜单负责 | 不新增工具/toolId；seeds 固定 |
| `internal/sketch-v2-relation-visibility.ts` | 预期不改；若需要，仅 additive 暴露“可见实例/产品”查询供徽标/菜单复用 | 不改变 off 空集合语义 |
| `common/i18n/locales/{zh-CN,en}/part-studio.json` | 菜单/确认/toast/错误键 | 稳定码原样插值 |
| `test/**` | 见 §7 | 单元/jsdom；真栈另列 |

**禁止**：新工具/toolId、新 RPC 方法、新 schema/账本字段、第二选择权威、第二
预览/undo 状态机、v1 `applyUpdate` 回退、按坐标/下标反推 relation 身份、
把 UI 预览/徽标写回设计。

### 3.4 复用矩阵结论

| 能力 | 复用 | 新 web-only | 禁止第二套 |
|---|---|---|---|
| 关系/账本 | shared `sketch-relations` + parser | 所有权索引纯函数 | 第二 relation DTO/ID 分配 |
| 写 | `applyV2Edit` + builder（补 3 方法） | — | 第二草图写 API/服务级预览写 |
| 预览 | shared `expandSketchRelationPlan` | 缺失槽位仅预览记录 | 第二几何实现/前端独立副本 |
| UI | gizmo 会话 / Mirror 工具 / 画布菜单 | 编辑模式与菜单项 | 第二工具/对话框/快捷入口 |
| 选择/显示 | `store.canvas.selection` + visibility | 徽标 overlay（可选） | 第二选择/命中权威 |
| 事务 | `BriefcaseTxns` | — | 第二 undo |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | **消费** shared 现有 op；builder 暴露 3 方法 | 无 | 无 | 单元/jsdom + 真栈 UI e2e | 同批；默认 off |
| shared | 预期**无**变更（op/parser/展开已存在）；若评审要求导出新的纯 helper，则 additive | 无 | 无 | contract-freeze 检查 | 若变更则先发 |
| viewer | 预期无改动（装饰件/选择回归） | 无 | 无 | 回归 | 同批 |
| editor | 无 | 无 | 无 | 回归 | 不涉及 |
| itwinjs-core | 无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 无 | 无 | 无 | 无 | 不涉及 |
| modeling-server（私有） | 消费现有 4 op；无新 RPC/schema | 无 | 无 | 既有 StandaloneDb 证据复核 + 下游守卫码确认 | 无新产物要求（默认 off） |
| webhook-agent | 无 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无 | 无 | 无 | 回归 | 不涉及 |

- **版本兼容矩阵**：`paramsVersion=2`、`requestVersion=2` 不变；
  `interfaceVersion` 保持当前未发布列车（1.90.0，CCB 未签）；本 AIRR **不**
  提议 bump。旧客户端读到 `editRelations`/relation op 仍 fail-closed。
- **配对 PR**：若 shared 无变更 → web + 私有测试复核即可；若新增 shared
  additive（不推荐）→ shared → backend → web 同批并更新冻结矩阵/bundle。
- **发布顺序**：不发布；产品启用需 CCB/release owner + `SK-E07/E08`
  accepted/blocked-evidence + 真栈 e2e + 回滚演练。
- **契约冻结**：本 AIRR 不改 `INTERFACE-FREEZE-MATRIX.md` /
  `contract-freeze.json` / `rpc-validator-freeze.json` / `contract-bundle.json`；
  实现 PR 若触碰 shared 再按规则更新。

---

## 5. 数据 / 事务 / 安全

### 5.1 数据事实源与 schema

- 事实源：`SketchDefinitionV2.editRelations[]` + 物化的
  `origin:"relation"` entities/vertices/constraints（账本唯一拥有）。
- UI 不写设计：选择、预览、徽标、抑制集合都是只读投影；唯一写入是
  `applyV2Edit` 批次。
- schema/迁移：**无变更**；paramsVersion 保持 2；v1 只读/recreate-only
  （X-30）不变；不自动把 v1 Mirror/Pattern 副本转 relation。
- 旧数据 fixture：已有 v2 无 relation 文档、v1 文档保持逐字；relation 文档
  冷开由既有私有持久化测试覆盖（类别级）。

### 5.2 事务边界

- 一次用户动作 = 一个 `applyV2Edit` = 一个 EditTxn；op 顺序确定：
  - 编辑：恰一条 `updateRelation`；
  - skip：1..N 条 `skipRelationInstance`（按实例 index 升序、去重）；
  - 删除：恰一条 `deleteRelation`。
- 失败/取消/预览零写；不产生 revision/designHash/journalSeq/idMap 变化；
  错误带 `code/path`，本地化文案插值稳定码。

### 5.3 Undo/Redo

- 一个批次一个用户可见 undo 组；relation/生成产品/复制约束尺寸全部或零。
- `SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off：design 与 output 两段式 undo 可能
  分裂；本 AIRR 的“一次 undo”验收只在隔离栈 grouping=on 下成立（Mirror 证据
  §5.2）。产品默认与 CCB 决定不在本 AIRR 变更。
- redo 允许 `retiredUndo` 新 ID；旧选择/下游引用 fail-closed；不宣称 ID 恒定。

### 5.4 引用保护与稳定码

| 场景 | 行为 | 稳定码（复用优先） |
|---|---|---|
| flag off 时 relation op 到达服务端 | 零写拒绝 | `sketch/relation-disabled` |
| 编辑时 relation 已不存在/已换 kind/seed 变 | 零写拒绝 | `web-sketch-v2-relations/relation-not-found`（草案） / `sketch/relation-invalid` |
| 非法参数/方向/圆心/超限 | 零写拒绝 | `sketch/relation-invalid` / `sketch/relation-limit` |
| seed/direction/center 被删除（relation 存在） | 零写拒绝 | `sketch/entity-in-use` |
| 直接编辑/删除生成实体/约束（未走管理路由） | 零写拒绝 | `sketch/relation-owned-edit` |
| 选中生成约束/尺寸按 Delete | 零写拒绝（引导编辑 relation） | `web-sketch-v2-relations/owned-product-delete`（草案） |
| Mirror/slot/未知 kind 的 skip | 零写拒绝 | `web-sketch-v2-relations/skip-unsupported`（草案） |
| 混合关系产品 + 用户实体 | 零写拒绝 | `web-sketch-v2-relations/mixed-selection`（草案） |
| 删除关系被下游特征/用户约束引用 | 零写拒绝 | 服务端稳定码（**码名待私有仓确认**；不得臆造） |
| 陈旧 pin/设计换代 | 零写拒绝 | `web-sketch-v2-edit/write-target-changed` / `sketch/base-stale` |
| 预览/隐藏关系产品被操作 | 零写拒绝 | `web-sketch-v2-edit/relation-product-hidden`（既有） |
| 传输失败 | 零写 | `web-sketch-v2-editor/transport-failed`（既有） |

- 草案 web 码只在本仓新增，不改变 shared/backend 契约；若 CCB 要求统一错误
  词表，按 CCB-5 审核。失败分支不得携带 revision/idMap，不得假成功。
- 下游引用到 skipped 产品的专用码 `sketch/relation-skipped-reference` 目前
  **无生产者**（私有证据 §6）；本 AIRR 不假装已实现（OD-08/OD-12）。

### 5.5 写租约 / 权限 / 审计 / 安全

- 复用 `applyV2Edit` 的写租约/ACL/PEP；本轮不新增权限面。
- CommandJournal/OpLog 记录 actor/op payload；日志不含私有路径/密钥/客户
  数据；公共仓不记录私有源码/路径。
- `canEdit=false` 时管理入口不出现/禁用；程序化路径由 gate + 服务端拒绝兜底。
- 无新内核/许可依赖（2D 反射/平移/旋转仍在 shared 纯函数）。

---

## 6. 性能与渲染

- **所有权索引**：每次设计读面变化构建一次并缓存（O(entities+vertices+
  constraints+instances)）；菜单/Delete/徽标共用；禁止每次渲染扫描全部关系。
- **预览**：shared 纯函数；编辑会话只在参数/手柄变化时重算；>10 实例只渲染
  前 10（UI 明示“预览前 10/共 N”）；提交生成全部。当前 create 切片未实现
  10 上限，编辑切片必须补齐或显式登记 gap（不得静默全量渲染）。
- **渲染路径**：iTwin 默认装饰件/覆盖层；徽标是 DOM overlay（若做），不参与
  命中/持久化；显示模型只读设计 nominal。
- **抑制集合**：编辑预览期间对当前 relation 的 active 产品做 UI-only 隐藏
  （显示模型层），不写 store/BIS；预览结束/提交后恢复由设计读面驱动。
- **性能预算**：1k 实体/5k 约束、pattern 100/双方向 ≤1000；p50/p95/内存/
  取消阈值待 Owner（relations ADR E6）；本 AIRR 不新增数值承诺。
- **视觉基线**：无；Onshape 入口/徽标/确认文案 live 未采集，不得先做视觉
  断言。

---

## 7. 测试证据

### 7.1 单元 / jsdom（web）

- 所有权索引/解析：entity/vertex/constraint → relation/instance；重复/孤儿/
  跨 relation/未知 ID fail-closed；off 设计无关系空结果。
- Skip 规划矩阵：单实例/多实例去重；跨 relation；生成约束拒绝；混合选择
  拒绝；Mirror/slot 拒绝；skipped/越界选择被隐藏过滤拒绝；空选择走既有
  `planSketchV2Delete`（逐字不变）。
- 编辑参数映射：持久 linear（line/angle、second、count）与 circular
  （entity/nominal、angle、equalSpacing、reverse）→ gizmo 状态 → update op；
  未改动手柄时保留 `line`/`entity` 分支；改动手柄后转换；`centered:true`
  拒绝；非法值/超限拒绝。
- 编辑预览：count/second 不变/缩小/增大（缺失槽位合成）；skipped 不进入
  预览；越界 active 不进入预览；`preview:` 实体不被可见性过滤误隐藏；
  >10 截断（若本切片实现）。
- 提交：一次 `applyV2Edit` 只含目标 op；update 无 idMap 依赖；delete/skip
  各恰一条/多条有序；服务端码透出；非法输入不进入提交；零 v1 回退。
- 菜单/gizmo 组件：v2 选择显示关系项；非关系选择逐字不变；删除关系确认框
  取消零写；编辑会话初始化/取消；flag off 无入口。
- Mirror 编辑：仅换轴会话、seeds 固定、退化/轴在 seed 拒绝、一次 update。

### 7.2 私有 StandaloneDb（已有）

`R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md` 已覆盖：

- create → update（distance/count/second/center/angle/reverse）→ skip →
  delete；count 缩小/恢复同 ID；越界 active 过滤；skipped 不复活；重复 skip
  幂等；index 0/缺失 index fail-closed；seed/direction/center 删除
  `sketch/entity-in-use`；生成实体直改 `sketch/relation-owned-edit`；一次
  undo/redo；designHash/revision 零写断言；RPC round-trip。
- 本 AIRR 新增要求（私有/联合验证）：①UI 形状的 `updateRelation` 载荷
  （参数模式保留）→ 账本/ID 稳定；② `deleteRelation` 下游特征引用守卫的
  稳定码与零写；③ skipped 产品在下游消费时的失败码（当前无专用生产者）。
  不复制私有源码/路径/计数到公共仓。

### 7.3 真栈 UI e2e（必须；不得 jsdom-only 宣称完成）

隔离真栈（workers=1、retries=0、真实 UI 路径、测试 Vite 构建）：

1. Pattern 全生命周期：创建 3 实例 → 从生成实体 `Edit pattern` → 改
   distance/count → 提交 → 校验账本/实例数/ID 稳定/一次 undo → skip 一个
   实例（Delete）→ 校验隐藏、count 改大不复活 → 删除关系（确认）→ 产品消失、
   seed 保留 → undo/redo → 显式 flush + 整页导航冷开（同 relation/生成 ID/
   designHash/输出一致）。
2. Circular：entity/nominal 圆心、angle/equalSpacing/reverse 编辑；中心
   手柄移动后参数模式转换；一次 update。
3. Mirror：`Edit mirror` 换轴 → update；删除 Mirror → 产品消失；Delete 对
   Mirror 产品稳定拒绝；seed 删除被 `sketch/entity-in-use` 拒绝。
4. 负例/零写：陈旧 pin（编辑期间设计要求换代/切草图）、relation 被并发删除、
   非法 count/方向、超限、混合选择、生成约束 Delete、Mirror skip；断言无
   `applySketchEdit`（或恰一条且失败）、revision/designHash 不变、无 idMap、
   选择保留。
5. 默认 off：flag off 时无菜单/徽标；有 relation 数据的文档 Delete 稳定失败
   （后端码）；冷开只读一致。
6. 传输计数：编辑/跳过/删除各恰一次 `applySketchEdit`；预览/取消 0 次。

### 7.4 证据门映射

| 门 | 内容 | 当前状态 |
|---|---|---|
| `SK-E07`（Mirror live） | 编辑/删除/失败/undo 的 Onshape 行为 | `not-collected` |
| `SK-E08`（Pattern live） | Edit pattern 入口、删除实例、改 count、>10、undo | `not-collected` |
| E0 | 纯函数/解析/映射/预览合成矩阵 | 无（本 AIRR 设计） |
| E1 | 私有 StandaloneDb（已有 create/update/skip/delete） | 已有默认 off 证据；新增确认项 §7.2 |
| E2 | 真栈 UI e2e（本 AIRR §7.3） | **无** |
| E3 | Onshape live 1:1 | 未 accepted |
| E4 | 几何/账本 oracle（实例数/隐藏/ID 稳定/面积） | 部分私有；无 UI 证据 |
| E5 | 失败零写/一次 undo/redo/冷开/回滚 | 无 UI 证据 |
| E6 | 性能（1k/5k、100/1000、>10） | 待 Owner |

### 7.5 known gaps / 不得放水

- `>10` 预览上限在 create web 切片未实现；编辑切片补齐前不得标完成。
- `SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off 的 design/output 分裂 undo 仍开放。
- skipped 下游引用专用码无生产者；下游 fail-closed 依赖现有 region/entity 码。
- Onshape 悬停徽标/右键图标/确认行为未采集；UI 文案不得声称 1:1。
- Mirror 编辑入口的 tool handoff 机制须走既有 session 模式；不得用
  `IModelApp.tools.run` 参数注入（仓内已知无参数通道）。

---

## 8. 回滚与发布

- **代码回滚**：删除新增 `sketch-v2-relation-target.ts` 与相关测试；还原
  `SketchEditBatchBuilder` 三方法、gizmo 编辑分支、菜单项、store 会话字段、
  Mirror 编辑 handoff、i18n 键；既有 create 路径不受影响。
- **运行时回滚**：保持 `VITE_SKETCH_V2_RELATIONS=off`（产品缺省）→ 管理 UI
  不可达；`SKETCH_V2_RELATIONS=off` → 服务端 relation op 稳定拒绝，已含
  relation 的设计只读；不删除/不 strip/不 downgrade。
- **数据**：无 schema/迁移；skip/update/delete 只在 flag on 时写入；回滚后
  数据仍可严格读，写面 fail-closed。
- **产物/provenance**：本 AIRR 不发布；若实现，按 shared→backend→web 同批
  （仅当 shared 变更）并记录 commit/digest；无 release 声明。
- **发布门**：CCB（op/错误码/flag/配对）+ Owner（ADR）+ `SK-E07/E08`
  accepted/blocked-evidence + 真栈 e2e + 回滚演练；Gate/Stage 不变。

---

## 9. 评审结论

- 复用矩阵完成：**是（Draft）**
- 跨仓影响明确：**是**（web 主；shared/私有预期零契约变更）
- 关系 op/parser 现状核对：**是**（shared 四 op 已存在；web builder 缺三方法）
- 证据充分性：**否**（`SK-E07/E08` `not-collected`；无真栈 UI e2e；无 live）
- P0 例外：**无新增**
- ADR：**需要且已有 Draft**（relations ADR）；本 AIRR 不替代批准
- Owner 签字：**无（Draft / Pending Owner）**
- 结论：**Draft / Pending**——不是实现授权、不是证据、不是产品启用

### 9.1 开放决策（OD，编号供 Owner/ARB/CCB）

| # | 决策 | 选项 | 建议 | 映射 |
|---|---|---|---|---|
| OD-01 | Pattern 实例 Delete 语义 | (a) Delete=skip，删除关系仅显式菜单+确认；(b) Delete=删除整条关系；(c) Delete 弹选择框 | (a)；Onshape Help 仅说“删除实例不破坏阵列”，键位/确认 live 未采集 | DQ-06 / `SK-E08` / CCB-3 |
| OD-02 | 关系徽标/图标 UI | (a) Phase 1 仅右键菜单；(b) 常显/悬停徽标 overlay | (a)；徽标待 live 视觉与拾取证据；做也只读 overlay | DQ-06 / CCB-8 |
| OD-03 | 编辑入口 | (a) 选中生成实体右键 `Edit pattern`；(b) 悬停图标再右键（Onshape Help 描述） | (a) 为基线；(b) 待 live | DQ-06 / `SK-E08` |
| OD-04 | 多选 skip | (a) 多实例去重、同批；(b) 仅单实例；(c) 混合选择拆分 | (a) + 混合选择稳定拒绝（无部分成功） | DQ-06 / CCB-3 |
| OD-05 | 树入口 | (a) 不做关系树行；(b) 草图行下加 relation 子行/编辑 | (a)；树关系行需要跨草图读投影/新树类型，另立切片 | DQ-06 / R-SKETCH-24 |
| OD-06 | Mirror 线编辑 UX | (a) 复用 `Sketch.Mirror` 仅换轴编辑会话；(b) 新对话框/工具 | (a)；不新增第二入口/预览；需 handoff 会话 | DQ-06 / `SK-E07` |
| OD-07 | 参数模式保留 | (a) 未改动手柄保留 `line`/`entity`；(b) 一律规范化为 `angle`/`nominal` | (a)；否则无操作编辑会改变语义/引用守卫 | `SK-E08` / CCB-3 |
| OD-08 | skipped/空槽可视化与下游码 | (a) 默认隐藏，编辑模式可幽灵标记；(b) 专用 `sketch/relation-skipped-reference` | 先 (a) 隐藏；下游码需 output/Region 设计（不本切片） | DQ-06 / CCB-5 / CCB-7 |
| OD-09 | flag 粒度 | (a) 单一 `VITE_SKETCH_V2_RELATIONS`；(b) 新增 manage-only flag | (a)；manage 额外要求 editor enforce；不新增 env | CCB-8 |
| OD-10 | 删除关系确认 | (a) 确认框；(b) 立即执行（可 undo） | (a)；级联多产品，减少误触 | DQ-06 / P0-10 |
| OD-11 | v1/legacy 与 Midline | (a) v1 独立副本无管理 UI、recreate-only；(b) 迁移后可选 | (a)；C4/X-30 不变；DQ-09 若选 Midline=Mirror 特化，按 Mirror 管理复用 | DQ-06 / DQ-09 / X-30 |
| OD-12 | 下游重 pin | (a) fail-closed + 显式重选；(b) 自动重解析 | (a)；禁止静默 retarget；与 CCB-7 一致 | CCB-7 / DQ-06 |

### 9.2 批准前需补齐（Draft 条件）

1. relations ADR 获批（Owner/ARB）且与 2026-12-08 Draft 的替代关系书面化。
2. `SK-E07/E08` accepted 或显式 blocked-evidence（含 Edit pattern 入口、
   删除实例键位/确认、Mirror 可编辑性）。
3. 下游引用守卫稳定码与 `RegionRefV2` 重 pin 行为确认（私有联合验证）。
4. `>10` 预览、`OUTPUT_UNDO_GROUP` 缺省 off 的 undo 语义有明确口径。
5. CCB 对 op 集/错误码/flag/配对的裁决（CCB-3/5/8）。
6. 真栈 UI e2e 计划与隔离栈 harness 就绪；回滚演练。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用；不宣称关系管理 UI 可用。
- 不宣称 relations ADR 已批准；不宣称 `editRelations`/relation op 已冻结。
- 不宣称 Onshape 1:1；`SK-E07/E08` 仍 `not-collected`，W0-A `accepted=0`；
  Help 二次整理不是 live 证据。
- 不宣称 Mirror/Pattern 的编辑/删除/skip 已真栈验证；当前只有 create
  （Mirror 真栈、Pattern web+私有默认 off）与 R-SKETCH-24 的可见性过滤。
- 不宣称 solver 传播、Region 输出过滤、下游重 pin、多用户/ACL、release。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。

---

## 11. 参考（相对路径）

**架构/规则**

- `CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`
- `docs/architecture/AIRR-TEMPLATE.md`、`INTERFACE-FREEZE-MATRIX.md`、
  `CANONICAL-SOURCES.md`、`EXCEPTIONS.md`（X-30）
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md`（模板风格/条件 C1–C6）
- `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R1/D-R3）
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-06/DQ-09）
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-SKETCH-01..05/24）

**证据**

- `docs/architecture/R-SKETCH-RELATIONS-MIRROR-UI-E2E-EVIDENCE-2026-12-10.md`
- `docs/architecture/R-SKETCH-RELATIONS-PATTERN-WEB-EVIDENCE-2026-12-10.md`
- `docs/architecture/R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md`
- `docs/architecture/R-SKETCH-24-READY-SUBSET-WEB-EVIDENCE-2026-12-10.md`
- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
- `docs/parity/STATUS-DEFINITIONS.md`、`docs/parity/CAPABILITY-LEDGER.md`
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`

**代码（公共仓）**

- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-pattern-relation-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-mirror-relation-v2-logic.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchMirrorTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/components/SketchPatternGizmo.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
- `luban-cad/apps/web/src/modules/part-studio/canvas/CanvasContextMenu.tsx`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-relation-visibility.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-delete-drag.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-selection.ts`
- `luban-cad/apps/web/src/modules/part-studio/stores/use-part-studio-store.ts`、
  `types.ts`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-edit-tool-support.ts`

**私有（仅类别级引用；不得复制源码/路径/证据到公共仓）**

- 私有 modeling-server 的 relation materializer/design edit batch/持久化/
  solver port/output producer，与 `SKETCH_V2_RELATIONS` gate；
  本 AIRR 只引用其公开证据文档中的类别级行为。
