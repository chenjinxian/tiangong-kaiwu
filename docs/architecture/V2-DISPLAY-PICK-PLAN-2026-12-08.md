# v2 草图曲线/顶点/约束 glyph/尺寸显示与拾取最小实现切片计划（2026-12-08）

> 状态：**Proposed plan；不是 AIRR/ADR、不是批准、不是实现授权、不是完成、不是能力 full、不是
> 1:1、不是 Gate/Stage/release 证据。**
> 默认 **off**；本文件是只读审计产物，**不修改产品代码、不运行产品/真栈、不 commit/push、
> 不改变能力账本/冻结矩阵**。
> 审计快照：2026-12-09（公共仓当前工作树）；下文 `file:line` 均以该快照为准。
> 计划日期按任务文件名固定为 2026-12-08。
>
> 依据：
> - `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
> - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（V2-B01）
> - `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
> - `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（v2 design/edit/read 契约）
> - 公共源码：`luban-cad/apps/web`、`luban-cad/packages/viewer`、`luban-cad/packages/shared`
>
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。** SK-C13/SK-K10 仍 gated；`sketchConic`/`sketchNormal` 仍 `gated`。
>
> 实现前仍需：**B01 的 AIRR（显示/拾取/选择改动）+ 复用矩阵 + 跨仓影响 + 回滚计划**。
> 本文件只回答“最小切片怎么做”，不替代 AIRR/ADR，也不构成实现授权。
>
> **2026-12-09 实现状态**：S0/S1/S2 已实现并通过隔离真栈 **2/2 PASS ×3**
> （`V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`）；C13-W1 工具壳也已实现，
> 默认 off/**不注册**、capability 仍 gated（未运行真栈 UI）。下文“待实现/未来”
> 按 2026-12-08 计划基线阅读。

---

## 0. 结论摘要

| 问题 | 结论 |
|---|---|
| 现在能否显示 v2 草图？ | **能实现，但当前尚未实现**；且只能显示设计（nominal）事实。`getSketchDesign` 严格返回 `SketchDefinitionV2`（名义几何、持久 ID、约束/externalRefs）；没有 solved 坐标、Region、DOF/冲突状态。 |
| 是否必须用 v1 DTO？ | **不必须，且禁止**。v1 DTO（`SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/数字 id）不得进入 v2 曲线/顶点/glyph/尺寸显示或拾取；当前 v1 显示/拾取组件对 v2 仍会挂载，必须在 v2 active 时关闭。 |
| 当前 v2 设计读是否独立？ | **不独立**：`useSketchSystem` 先 `getSketch`，返回 `undefined` 就提前返回，`getSketchDesign` 不会被尝试（`hooks/useSketchSystem.ts:301-318`）。B01 必须把 v2 设计读从“legacy DTO 成功”前提中解耦。 |
| v2 active 是否还暴露 v1 DTO？ | **当前是**（`useSketchSystem.ts:382-397` 仍 `setActiveSketch(sketch)`）。B01 建议 v2 ready 时**不发布 legacy DTO 到 UI**（`activeSketch=undefined`），从结构上杜绝 v1 显示/拾取误用；legacy 草图的 off 路径逐字不变。 |
| 拾取身份是什么？ | **canonical `lbid_` 持久 ID**：曲线=`entityId`，顶点=`vertexId`（含 owner `entityId`/role），约束=`constraintId`。不得用 v1 数字 id、数组下标、坐标反推或 role 代替身份。 |
| 选择权威是什么？ | 仍是 **`store.canvas.selection`**。新增 v2 选择 kind（只带稳定字符串 ID），经 `internal/selection-authority.ts` 单向投影；v2 ID **不进入** `connection.selectionSet`（selectionSet 只承载 part 元素）。 |
| conic 能否先做？ | **能**。shared `sampleConic` 是确定性 rational quadratic 采样（65 点，0<rho<1），设计 conic 可精确显示/拾取；不依赖 solver。C13 W1 工具仍需另做。 |
| fitSpline 能否显示为曲线？ | **不能**。设计只存 fit points/closed/可选端点导数，不存控制点/阶次/节点；K02 前没有诚实的曲线求值语义。第一切片只画 fit point 顶点标记，不画折线/三次曲线冒充。 |
| 哪些必须等 backend/solver/output？ | solved 坐标、DOF/冲突着色、Region 填充/Region 选择、output 版本绑定；**当前公共 RPC 没有 `SketchOutput` 读方法**（sketch v2 相关只有 `getSketchDesign`/`applySketchEdit`，见 `packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1933,1942`）。必须新增 additive 读 RPC/契约/CCB 后才能做。 |
| 是否改 shared 契约？ | **本切片不需要**。显示采样是 web/viewer 的显示投影；复用 shared `sampleConic`，其余纯几何采样放在 web。零 RPC/版本/freeze/bundle 变更。 |
| 是否注册工具/翻能力？ | **否**。不新增 ribbon 注册、不注册 `NormalAddTool`/Conic 工具、不翻 `capabilities.ts`；`sketchConic`/`sketchNormal` 保持 `gated`。 |

---

## 1. 现状审计事实（公共源码）

### 1.1 web 读面与现有显示/拾取

| 事实 | 公共证据 | 对本计划的影响 |
|---|---|---|
| v2 设计读 DTO 只有设计事实 | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1659-1685`；严格解析 `packages/shared/src/rpc/v2-fields.ts:1425-1489` | 可显示 nominal 曲线/顶点/约束/尺寸；不可显示 solved/Region/DOF |
| web 读面只暴露计数摘要 | `apps/web/src/modules/part-studio/internal/sketch-v2-readsurface.ts:93-135,162-195`；`components/SketchV2DesignReadout.tsx:1-11` | 当前 v2 没有曲线显示/拾取；B01 新增 |
| v2 design read 依赖 `getSketch` 成功 | `hooks/useSketchSystem.ts:301-318`（`sketch === undefined` 提前返回），`:352-362`（之后才读 design） | v2 显示必须解耦：shadow/enforce 下 design read 独立尝试 |
| v2 ready 仍发布 legacy `SketchDto` | `hooks/useSketchSystem.ts:382-397`（`setActiveSketch(sketch)`、`setProjection(sketch.projection)`） | B01 应改为 v2 ready 不发布 activeSketch/projection；否则 v1 组件会继续消费 |
| v1 曲线显示只认 v1 DTO 的 kind | `internal/sketch-curves.ts:45-48,60-64,118-170`（line/circle/arc/spline；无 conic/ellipse/bezier/fitSpline）；`:239-257` 从 `FeatureTreeEntry.params` 取 | v2 曲线必须新写转换器；v1 转换器不得处理 v2 params |
| v1 拾取用数字 entityId | `internal/sketch-entity-picker.ts:11-17,20-82`；`components/SketchEntityPicker.tsx:186-215`；选择写入 `components/PartStudioCanvas.tsx:1432-1447` | v2 拾取必须用稳定字符串 ID；不能复用该 numeric 选择结构 |
| v1 glyph/尺寸用数字约束 id | `internal/sketch-constraint-glyphs.ts:24-37,164-203`；`internal/sketch-annotations.ts:398-585` | v2 需独立 builder；不得把 v2 stable ID 强转 number |
| v1 标注/拾取层对 v2 仍会挂载 | `components/PartStudioCanvas.tsx:364-390,1395-1448,1502-1550` | v2 active 时必须关闭 v1 picker/annotations/dimension editor |
| v1 树参数显示可能画 v2 草图 | `internal/sketch-curves.ts:239-257`；v2 标记见 `internal/sketch-paste-target.ts:59-72` 与现有 fixture `test/FeatureTree.test.tsx:1013` | 树 params（行级 `entry.paramsVersion` 或 params 内 `paramsVersion:2`）带 v2 标记时，v1 显示路径必须跳过（无 v1 显示，不做伪显示） |
| v2 写路径已存在但本切片不用 | `internal/sketch-v2-editor.ts:346-363,543-666`；`hooks/useSketchSystem.ts:484-574` | 本切片只读显示/拾取；不调用 `applyV2Edit`/`applyUpdate` |
| tools/sketch 全部消费 v1 DTO/`applyUpdate` | `tools/sketch/SketchCreateTool.ts:37,262-297,425`；`tools/sketch/SketchAddConstraintTool.ts:40,122-167` | v2 不得复用这些工具输入/写路径；本切片不注册新工具、不改这些工具 |
| 选择权威与投影 | `internal/selection-authority.ts:38-50,53-57,104-132`；`types.ts:53,64-98` | v2 选择新增 kind；只有 part 投影到 selectionSet，v2 ID 不投影 |
| 现有能力门 | `internal/capabilities.ts:72,88,214,222`；`ribbon/sketch-tools.ts:113,163` | 保持 gated；本切片不改 ribbon/能力 |

### 1.2 viewer 装饰器

| 事实 | 公共证据 | 对本计划的影响 |
|---|---|---|
| 曲线装饰器是纯显示 canvas decoration | `packages/viewer/src/viewport/decorations/sketch-curves-decoration.ts:120-169,175-271` | 可复用；但 `entityId`/高亮 id 目前是 number（`:41-59,70-82,161-168,235-268`） |
| 约束 glyph 装饰器只消费世界锚点 | `.../sketch-constraint-glyphs-decoration.ts:42-48,80-102,203-252` | 可复用；锚点由 web 从 v2 bindings 计算 |
| 尺寸装饰器只消费世界锚点/文字 | `.../sketch-dimensions-decoration.ts:23-67,377-417` | 可复用；v2 dimension subfamily 由 web 映射 |
| glyph/尺寸 annotation id 已是 string | glyph `:42-48`；dimension `:23-67` | v2 可用 `constraint-<lbid_>`/`dimension-<lbid_>`；不得被 v1 数字解析器消费 |
| 活动曲线颜色绑定 solve 状态 | `sketch-curves-decoration.ts:18-40,84-93,224-231` | v2 不能用 underconstrained/constrained/error 着色（没有 solve 事实）；需显式 `designNominal` 显示模式 |
| 选择投影已支持 stable sketchEntity/sketchVertex | `packages/viewer/src/selection/modeling-selection-adapter.ts:100-230,390-500,540-740` | v2 工具输入复用该 adapter 产出 shared `PersistentRef`；新增 v2 selection kind 需扩展 compatibility matrix；constraint 无 PersistentRef |
| 既有 selection kind 镜像不含 v2 kind | `modeling-selection-adapter.ts:108-119,540-650` | 若采用新 kind，必须在该 adapter 显式映射，否则 `selection/unsupported-selection-kind` fail-closed |

### 1.3 shared v2 契约

| 事实 | 公共证据 | 对本计划的影响 |
|---|---|---|
| 14 种 entity kind | `packages/shared/src/modeling/sketch-ir.ts:333-352` | 支持边界按 kind 逐一列 |
| 名义几何完整、无 kernel handle | `sketch-ir.ts:557-714`（line/circle/arc/ellipse/ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/polyline/conic） | 除 fitSpline/text/image 外可确定性显示 |
| v2 顶点有必填 `nominal` | `sketch-ir.ts:461-474,3729-3732` | 顶点标记/尺寸锚点用 `vertexId` → nominal，不用坐标反推身份 |
| v2 constraint 有稳定 id/bindings/dimension | `sketch-ir.ts:1084-1169`；dimension subfamily `:980-1049` | glyph/尺寸锚点可按 binding 解析；dimension 是单一 kind + subfamily |
| 16 个手动约束 kind | `sketch-ir.ts:872-951` | normal/fix 等 glyph 支持需逐项裁决；不得用 perpendicular/mirror 冒充 |
| v2 parser 严格、拒绝未知 key | `sketch-ir.ts:4114`；RPC `v2-fields.ts:1425-1489` | 显示输入只接受严格解析后的 `SketchDefinitionV2` |
| `SketchOutput` 有类型/构造/校验 | `sketch-ir.ts:7515-7586,7714-7925` | solved/Region 的正确来源；但见下条 |
| 无 `SketchOutput` 读 RPC | `LubanFeatureRpcInterface.ts:1848-1942`（sketch 相关仅 getSketch/listSketches/getSketchDesign/applySketchEdit） | 第一切片不得消费/伪造 solved output；需后续 additive RPC/CCB |
| conic 采样是 shared 纯函数 | `packages/shared/src/sketch/conic.ts:37-65,112-197` | 直接复用 `sampleConic`；不用 cubic/折线替代 |
| v2 design hash / revision 严格 | `v2-fields.ts:1436-1464`；`LubanFeatureRpcInterface.ts:1666-1674` | 显示模型必须携带 `sketchId/designHash/sketchRevision` 作为投影 pin；不参与身份寻址 |

---

## 2. 目标数据流设计

### 2.1 唯一链路

```text
getSketchDesign (strict parse; shadow/enforce, default off)
  └─► useSketchSystem.v2Design { design: SketchDefinitionV2, summary }
        │  （v2 ready：不向 UI 发布 legacy SketchDto / projection）
        ▼
  active v2 design predicate: design.sketchId === store.sketch.activeSketchId
        ▼
  internal/sketch-v2-display.ts   [NEW, pure]
        ├─ frame = definition.plane.resolvedFrame（严格校验；失败 fail-closed）
        ├─ curves    = entity.geometry → 局部精确采样 → 世界折线
        │              entityId = canonical lbid_（不是数字 id）
        ├─ vertices  = definition.vertices.nominal → 世界点
        │              vertexId/entityId/role = 持久身份
        ├─ glyphs    = constraints.bindings → vertex nominal / entity 代表点
        │              id = "constraint-<lbid_>"
        └─ dimensions= constraints.dimension → 现有 viewer annotation 形状
                       id = "dimension-<lbid_>"; 文字 = nominal Quantity
        ▼
  hooks/useSketchV2Decorations.ts  [NEW]
        ├─ SketchCurvesDecoration      (display only; designNominal style)
        ├─ SketchConstraintGlyphsDecoration
        └─ SketchDimensionsDecoration
        ▼
  internal/sketch-v2-pick.ts + components/SketchV2EntityPicker.tsx [NEW]
        ├─ 屏幕命中：顶点优先（≤6px），其次曲线（≤5px）
        └─ 产出 stable IDs only
        ▼
  internal/selection-authority.ts
        └─ store.canvas.selection（唯一权威）
           kind = sketchV2Entity | sketchV2Vertex | sketchV2Constraint
           id   = stable lbid_
           （不投影到 connection.selectionSet；不写模型/不写 params）
        ▼
  （未来）C13-W1 / K10-V2 工具输入
        ├─ internal/sketch-v2-selection.ts
        │    v2 selection → ResolvedSelectionIdentity（sketchEntity/sketchVertex）
        ├─ packages/viewer/src/selection/modeling-selection-adapter.ts
        │    mapSelectionRef → shared identity/query PersistentRef
        └─ 工具只读 stable IDs/PersistentRef + 当前 v2 design pins；
           constraint 无 PersistentRef；写操作只能 applyV2Edit
```

### 2.2 硬规则（写入 AIRR/实现检查单）

1. **v1 DTO 禁止进入 v2 显示/拾取**：不得 import/消费 `SketchDto`、`SketchEntityDto`、
   `SketchConstraintDto`、`SketchRef`、数字 `entityId`/`constraintId` 作为 v2 显示或命中身份。
2. **v1 转换器禁止处理 v2 数据**：`sketchEntitiesToWorldPolylines` /
   `sketchControlPointsToWorld` / `buildSketchConstraintGlyphs` /
   `buildSketchDimensionAnnotations` 仅服务 v1；v2 另写纯函数。对树 params 中带
   `paramsVersion:2` 的条目，v1 显示路径必须跳过（不画、不猜）。
3. **v2 ready 不发布 legacy DTO**：`useSketchSystem` 在 `outcome.kind === 'ready'` 时
   不 `setActiveSketch`/`setProjection`；legacy DTO 只可用于识别/兼容门，不进入 UI 显示或拾取。
4. **设计读独立于 legacy 读**：shadow/enforce 下即使 `getSketch` 为空/失败，也必须尝试
   `getSketchDesign`；ready 即进入 v2 显示，不得因 v1 DTO 缺失而拒绝 v2 设计。
5. **身份 ID-first**：曲线/顶点/约束命中只返回 canonical `lbid_`；不得按数组顺序、
   最近坐标、role 或 tag 选择目标；缺失 binding 必须 fail-closed 并给稳定诊断。
6. **显示分层**：v2 第一切片只显示 **design nominal**；不显示 solved 位置、DOF、
   冲突/过约束颜色、Region 填充、output-pinned 几何。禁止把 nominal 标成 solved。
7. **单一选择权威**：v2 选择写 `store.canvas.selection`；`connection.selectionSet`
   仍只承载 part 元素；不得新增第二选择状态/选择事件。
8. **单一写管道**：本切片零写。未来工具只能经 `applyV2Edit`（`applySketchEdit`）
   写入；禁止 legacy `updateSketch`/`updateSketchConstraint`。
9. **默认 off / 不注册工具**：无 `VITE_SKETCH_V2_MODE`（缺省 off）时零
   `getSketchDesign`、零 v2 显示/拾取；不新增工具注册、不翻 capability、不改 ribbon。
10. **显示不持久化**：不得把显示采样/世界坐标写回 params/BIS/SketchOutput；装饰器
    `pickable=false`，命中由独立纯函数完成。

### 2.3 v2-first 读面改造（B01 必做）

当前顺序（`useSketchSystem.ts:301-362`）是：`getSketch` 成功 → 解析 identity →
shadow/enforce 才 `getSketchDesign`。B01 改为：

```text
activeId + mode !== off
  ├─ 并行/先尝试 getSketchDesign(activeId)
  │    ├─ kind=ready
  │    │    v2Design = { design, summary }
  │    │    activeSketch = undefined      （不向 UI 发布 legacy DTO）
  │    │    projection = undefined
  │    │    readBlockedReason = legacy-write-blocked
  │    │    不再要求 getSketch 成功
  │    ├─ kind=unavailable, code=sketch/not-v2
  │    │    → 走既有 legacy getSketch 路径（off/shadow/enforce 行为不变）
  │    └─ 其它 unavailable/invalid
  │         → fail-closed：无 legacy 回退；若 legacy identity 表明是 v2，拒绝显示/写
  └─ mode=off：逐字保留 legacy 行为；零 getSketchDesign
```

要点：

- `sketchV2Summary`/`designReady` 的 legacy 写门继续使用；v2 ready 时
  `readStateRef` 只保留 `{ sketchId, blockedReason }`，`applyUpdate`/`applyConstraintValue`
  继续零写。
- `activeSketch=undefined` 是**结构性**保证：`SketchEntityPicker`、`SketchDimensionEditor`、
  v1 annotations、pattern/use overlay 的条件自然为 false，无需在每个组件里散落 v1 判断。
- 若实现时选择保留 `activeSketch`（不推荐），必须在 `PartStudioCanvas` 对
  `useSketchCurveDecorations`/`useSketchAnnotations`/`SketchEntityPicker`/
  `SketchDimensionEditor`/pattern gizmo/use overlay/region marker 全部增加 v2-active
  反向门，且用测试证明 v1 DTO 不参与显示/拾取；风险高于不发布。
- 现有测试中“v2 ready 仍断言 `activeSketch`”的用例（例如
  `test/useSketchSystem.sketch-v2.test.ts:219,251,293,376,405` 与
  `test/useSketchSystem.sketch-v2-editor.test.ts:593,614`）需要按新语义更新：
  v2 ready 断言 `v2Design`、`activeSketch === undefined`，legacy 草图用例保持不变。

### 2.4 v2 显示模型（web 内部类型，不进入 shared 契约）

```ts
// internal/sketch-v2-display.ts（示意，最终以实现为准）
export type SketchV2DisplayIssueCode =
  | 'web-sketch-v2-display/invalid-frame'
  | 'web-sketch-v2-display/invalid-geometry'
  | 'web-sketch-v2-display/unsupported-entity'
  | 'web-sketch-v2-display/unsupported-constraint'
  | 'web-sketch-v2-display/missing-binding';

export interface SketchV2DisplayIssue {
  readonly code: SketchV2DisplayIssueCode;
  readonly path: string;
  readonly entityId?: string;
  readonly constraintId?: string;
  readonly message: string;
}

export interface SketchV2CurveGeometry {
  readonly entityId: string;        // canonical lbid_
  readonly kind: SketchEntityKind;
  readonly points: readonly Point3d[]; // world
  readonly closed: boolean;
  readonly construction: boolean;
}

export interface SketchV2VertexMarker {
  readonly vertexId: string;        // canonical lbid_
  readonly entityId: string;        // owning/lineage entity
  readonly role: SketchVertexRole;
  readonly position: Point3d;       // world
}

export interface SketchV2PointMarker {
  readonly entityId: string;        // canonical lbid_
  readonly position: Point3d;       // world（point 等无 vertex 行的实体）
}

export interface SketchV2DisplayModel {
  readonly sketchId: string;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly curves: readonly SketchV2CurveGeometry[];
  readonly vertices: readonly SketchV2VertexMarker[];
  readonly points: readonly SketchV2PointMarker[];
  readonly glyphs: readonly SketchConstraintGlyphAnnotation[];
  readonly dimensions: readonly SketchDimensionAnnotation[];
  readonly issues: readonly SketchV2DisplayIssue[];
}
```

规则：

- 曲线采样使用 entity `geometry` 的 design 参数；顶点标记使用 `vertices[].nominal`；
  两者不互相反推。若同一实体几何端点与其 vertex nominal 显著不一致，产出
  `invalid-geometry`/完整性诊断（不静默选一个覆盖另一个）。
- point 等实体若没有 vertex 行，可按 `entityId` 产出一个实体代表点标记（拾取返回
  `entity`），不得伪造 `vertexId`。
- 世界变换从 `definition.plane.resolvedFrame` 构造：校验有限、非零、正交、右手系；
  失败则整帧 fail-closed（不退回 XY 缺省，也不画错平面）。
- 所有输出确定性、无随机、无时间依赖；同一 `designHash` 输出 byte-identical。
- 任何不支持的 kind/binding 只跳过该项并记录 issue；不得用近似几何或另一 kind 的
  符号/映射冒充。

### 2.5 拾取、选择权威与工具输入

```ts
// internal/sketch-v2-pick.ts（示意）
export type SketchV2Pick =
  | { readonly kind: 'curve'; readonly sketchId: string; readonly entityId: string }
  | { readonly kind: 'vertex'; readonly sketchId: string; readonly entityId: string; readonly vertexId: string }
  | { readonly kind: 'entity'; readonly sketchId: string; readonly entityId: string }; // 无 vertex 行的 point 等

export function hitTestSketchV2(
  model: SketchV2DisplayModel,
  screenPoint: { x: number; y: number },
  project: (world: Point3d) => { x: number; y: number },
): SketchV2Pick | null;
```

- 命中阈值沿用现有 live 口径：控制点 ≤6px、曲线 ≤5px（`sketch-entity-picker.ts:25-26`）；
  顶点优先于曲线。
- `SketchV2EntityPicker` 只做 hover/click（第一切片不做 drag/框选/右键菜单/Delete）；
  它调用 `applyCanvasSelection` 写唯一权威，不写模型、不触发写事务。
- `CanvasSelection` 新增（`types.ts:53,64-98`）：
  - kind：`'sketchV2Entity' | 'sketchV2Vertex' | 'sketchV2Constraint'`；
  - 字段：`sketchId?`、`sketchV2EntityId?`、`sketchV2VertexId?`、`sketchV2ConstraintId?`；
  - **不设置** v1 数字 `entityId`/`constraintId`；`id` 即 stable ID。
- `selection-authority`：
  - `canvasSelectionKey` 纳入新增 stable 字段（`:38-50`）；
  - `bodyIdsFromCanvasSelection` 仍只取 `kind==='part'`（`:53-57`），v2 条目不会进入
    `selectionSet`（`:104-132`）；
  - 退出草图/清空时移除所有 v2 选择（扩展 `PartStudioCanvas.tsx:456-460` 的过滤）；
  - `CanvasContextMenu` 对 v2 kind 返回空菜单（`canvas/CanvasContextMenu.tsx:332-336`）。
- 工具输入（未来 C13-W1/K10-V2）：
  ```ts
  // internal/sketch-v2-selection.ts（示意；compose，不另立身份）
  export interface SketchV2ToolSelection {
    readonly sketchId: string;
    readonly designHash: string;
    readonly sketchRevision: number;
    /** entity/vertex 的 canonical 跨包引用（viewer adapter 产出）。 */
    readonly refs: readonly PersistentRef[];
    /** constraint 没有 PersistentRef；工具直接读 stable constraint id。 */
    readonly constraintIds: readonly SketchConstraintId[];
  }
  export function readSketchV2ToolSelection(
    scope: RefScope,
    selection: readonly CanvasSelection[],
    design: SketchDesignV2Read,
  ): SketchV2ToolSelection | { readonly error: string };
  ```
  - `sketchV2Entity` / `sketchV2Vertex` 条目先构造
    `ResolvedSelectionIdentity`（`sketchEntity`/`sketchVertex`），再交给 viewer
    `modeling-selection-adapter.ts#mapSelectionRef` 产出 shared identity/query
    `PersistentRef`；**不得**自造第二套跨包引用。
  - `sketchV2Constraint` 没有 shared `PersistentRef` 类型（adapter 对
    `sketchConstraint` 明确返回 unsupported）；工具只读 stable constraint id。
  - 工具必须校验每个稳定 ID 仍存在于当前 design；不匹配 → fail-closed
    （`sketch/missing-binding` 或 web 稳定码），不得回退数字 id/坐标。
  - 本切片只提供读取函数与测试，**不注册任何工具**；写操作只能 `applyV2Edit`。

### 2.6 Flag、默认 off、证据边界

- 显示/拾取门 = `VITE_SKETCH_V2_MODE !== 'off'` **且** 活动草图存在严格解析的
  `v2Design`。`off` 缺省：零 `getSketchDesign`、零 v2 显示/拾取、legacy 行为逐字不变。
- 不新增“用户可绕过的第二开关”；若需单独关闭显示，设 `VITE_SKETCH_V2_MODE=off`
  （代价是同时关闭 v2 设计读面）。是否另加 `VITE_SKETCH_V2_DISPLAY` 作为后续
  运维开关，见开放问题。
- 本切片假设 `VITE_SKETCH_V2_EDITOR=off`；测试显式断言无 `applySketchEdit`。
- 不注册 iTwin 工具：`SketchV2EntityPicker` 是 React/DOM 覆盖层（与 v1 picker 同类），
  不是 `PrimitiveTool`/`ElementSetTool`；`IModelApp.tools.run` 无新增 toolId。
- 真栈证据只证明“设计显示/拾取 + 零写”；不证明 solver、Region、output、undo（本切片无写）。

---

## 3. 曲线/顶点/约束/尺寸支持边界

### 3.1 entity kind 支持矩阵（第一切片）

| kind | design 数据 | 第一切片显示 | 第一切片拾取 | 说明 |
|---|---|---|---|---|
| `point` | `position` | 顶点标记（不画曲线） | 顶点（有 vertex 行）或实体（无 vertex 行） | `vertexIds` 可能为空；不得伪造 vertexId |
| `line` | `start/end` | 线段（2 点） | 曲线 + 端点顶点 | 精确 |
| `circle` | `center/radius` | 闭合圆周（确定性 56/64 段） | 曲线 + 圆心顶点 | 精确采样 |
| `arc` | `center/radius/startAngle/endAngle` | 圆弧（非零扫掠） | 曲线 + 端点/圆心顶点 | `endAngle` 与 sweep 处理需确定性；零扫掠 fail-closed |
| `ellipse` | `center/majorRadius/minorRadius/rotation` | 全椭圆采样 | 曲线 + 中心/轴顶点（若有） | 精确参数采样 |
| `ellipticalArc` | 同上 + `startParameter/endParameter` | 椭圆弧采样 | 曲线 + 端点/中心顶点 | 参数区间非零 |
| `bezier` | `controlPoints` 2..16 | 任意阶 Bézier 采样（de Casteljau） | 曲线 + 控制点顶点 | 不得沿用 v1 仅 4 点采样 |
| `fitSpline` | `points/closed/startDerivative?/endDerivative?` | **只画 fit point 顶点标记，不画曲线** | 仅 fit point 顶点；曲线不可拾取 | K02 前无诚实求值语义；禁止折线/三次曲线冒充；记录 `unsupported-entity` 诊断 |
| `regularPolygon` | `center/firstVertex/sides` | 派生多边形 | 曲线 + 角点顶点（若有） | 精确派生 |
| `rectangle` | `firstCorner/secondCorner` | 派生四边 | 曲线 + 角点顶点 | 精确派生 |
| `text` | 文本/字体/placement；glyph contours 不持久化 | **不显示**（记录 `unsupported-entity`） | 不拾取 | 字体 provider/许可（C2）未闭；不得用文字框冒充 |
| `image` | `imageRef/placement` | **不显示**（记录诊断） | 不拾取 | 资产解析/显示规则未定 |
| `polyline` | `points/closed` | 折线（闭合则闭合） | 曲线 + 端点顶点 | 精确 |
| `conic` | `start/control/end/rho` | shared `sampleConic`（65 点，rho 分类仅诊断） | 曲线 + start/end/control 顶点 | 精确 rational quadratic；退化标记不阻止显示，但不得据此生成 Region |
| 带 `externalRefId` 的实体 | 名义几何 + external 元数据 | 第一切片 **跳过**（诊断） | 不拾取 | 外部解析状态/显示规则未定；不得把未解析名义几何当 resolved |

统一规则：

- `construction: true` 的曲线画虚线（沿用现有显示语义）。
- 不支持/非有限/退化几何只跳过该项并出 issue；不整体崩溃、不静默画错。
- 闭合曲线绘制闭合路径；开放曲线不闭合。闭合/Region 身份仍只来自 `SketchOutput`，
  显示不得自行判定 Region。

### 3.2 约束 glyph 支持矩阵

| v2 kind | 第一切片 glyph | 锚点来源 | 说明 |
|---|---|---|---|
| `coincident` | `coincident` | 顶点 nominal（优先）/实体代表点平均 | 已有 live 符号 |
| `concentric` | `concentric` | 圆/弧中心（entity） | 已有 |
| `equal` | `equal` | 两实体代表点平均 | 已有 |
| `horizontal` / `vertical` | 对应 glyph | 线中点/实体代表点 | 已有 |
| `midpoint` | `midpoint` | 线中点/点 | 已有 |
| `parallel` / `perpendicular` | 对应 glyph | 两实体代表点平均 | 已有 |
| `tangent` | `tangent` | 两实体代表点平均 | 已有 |
| `fix` | **第一切片不显示**（待裁决） | — | 语义可能同固定，但 v2 未采 live；Owner/ARB 批准前不复用 `fixed` 符号 |
| `normal` | **无 glyph** | — | 不得复用 `perpendicular` 冒充；K10 live glyph 未采集 |
| `symmetric` | **无 glyph** | — | 不得复用 `mirror`；镜像实体 glyph 与对称约束语义不同 |
| `curvature` / `flow` / `pierce` | **无 glyph** | — | 无 live glyph 证据；记录 `unsupported-constraint` |
| `dimension` | 不是 glyph | — | 走尺寸标注 builder |

- binding 解析：
  - `vertex`：按 `(entityId, vertexId)` 找到 design vertex，用 `nominal`；找不到 →
    `missing-binding`，该约束不画 glyph。
  - `entity`：用实体代表点（line 中点、circle/arc 中心、point 位置、polyline/bezier/
    ellipse/conic 的采样代表点）；多实体取平均（与 v1 锚点口径一致，但不读 v1 DTO）。
  - `origin`：`(0,0)` 局部。
  - `external`：第一切片不支持 → `unsupported-constraint`。
- glyph id 必须是 `constraint-<lbid_>`；禁止生成数字 id，避免 v1 `SketchDimensionEditor`
  误命中。

### 3.3 dimension subfamily 显示矩阵

v2 的 `kind` 是 `dimension`，实际形状由 `dimension.subfamily` 决定
（`sketch-ir.ts:980-1049`）。第一切片只映射现有 viewer 能诚实表达的三种 annotation：

| subfamily | 第一切片 | 锚点/文字 | 说明 |
|---|---|---|---|
| `horizontal` / `vertical` | 线性标注 | 两个 vertex nominal；文字=`dimension.nominal.value` | 不支持时（非 vertex binding）→ issue |
| `minimumDistance` | 线性标注 | 两实体/点的 distance anchors；仅支持 point/vertex/line/circle-center 组合 | 不支持组合 → issue，不猜 |
| `angle` | 角度标注 | 两线交点 + 远端点；文字=弧度转度 | 仅两线 binding |
| `diameter` / `radius` | 径向标注 | 圆/弧中心 + 弧上点；文字前缀 `⌀`/`R` | 仅 circle/arc |
| `arcLength` | **不显示** | — | 现有 annotation 无弧长类型；不近似为弦长 |
| `splinePoint` | **不显示** | — | 依赖 fitSpline 语义/K02；不猜 |
| `sketchToPlane` | **不显示** | — | 外部平面显示未定 |
| `centerline` | **不显示** | — | v2 centerline 语义/显示未定 |
| `driving:false`（从动） | 显示 nominal 标签，不重算 solved 测量 | `dimension.nominal.value` | 明确是 design nominal；不宣称 solved 值 |
| tolerance/expression 元数据 | 不显示 | — | 无 v2 表达式显示契约；不伪造 |

- 尺寸 id 必须是 `dimension-<lbid_>`；不接 v1 `SketchDimensionEditor` 的 numeric
  `constraintIdFromDimensionLabel`（`internal/sketch-dimension-picker.ts:13-18`），
  避免把 v2 尺寸送进 legacy 改值/删除通道。
- 第一切片尺寸**只读**：不双击改值、不右键删除、不联动变量/表达式。

### 3.4 稳定诊断（web-local，不新增 shared 契约）

| code | 触发 | UI/测试要求 |
|---|---|---|
| `web-sketch-v2-display/invalid-frame` | resolvedFrame 非有限/零向量/非正交/左手 | 不显示任何 v2 几何；可见诊断；不回退 XY |
| `web-sketch-v2-display/invalid-geometry` | 非有限/零半径/零扫掠/采样退化 | 跳过该实体，其余继续 |
| `web-sketch-v2-display/unsupported-entity` | fitSpline 曲线/text/image/external | 跳过/仅顶点；可见计数 |
| `web-sketch-v2-display/unsupported-constraint` | normal/symmetric/curvature/flow/pierce/arcLength/... | 不画 glyph/标注；可见计数 |
| `web-sketch-v2-display/missing-binding` | binding 指向不存在/非 owner 的 entity/vertex | 不画该约束；fail-closed |
| `web-sketch-v2-pick/unavailable` | 显示模型为空/帧无效 | 拾取返回 null；不猜测 |

诊断只用于显示/调试，不得改变能力状态或写路径。

---

## 4. 逐文件改动表（公共 `file:line`）

### 4.1 新增文件

| 文件 | 改动 | 测试 | 风险/门 |
|---|---|---|---|
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-display.ts`（新） | 纯转换器：`SketchDefinitionV2` → 世界曲线/顶点/glyph/尺寸/issue；复用 shared `sampleConic`；本地实现 ellipse/ellipticalArc/bezier/regularPolygon/rectangle/polyline 采样；fitSpline 只出顶点标记；text/image/external 跳过；帧严格校验 | 新 `test/sketch-v2-display.test.ts`：各 kind 采样、conic 与 `sampleConic` 对拍、确定性、帧失败、issue、无 v1 DTO | 显示层不得持久化；不得近似 fitSpline |
| `.../internal/sketch-v2-pick.ts`（新） | 纯命中：顶点优先/曲线阈值；stable `entityId`/`vertexId`；无数字 ID | 新 `test/sketch-v2-pick.test.ts`：阈值、优先级、空模型、projection 非有限、稳定 ID | 与 v1 picker 相同阈值，不共享 numeric 结构 |
| `.../internal/sketch-v2-selection.ts`（新） | 由 `CanvasSelection` 构造 `ResolvedSelectionIdentity`，compose viewer `mapSelectionRef` 产出 shared `PersistentRef`；constraint 仅 stable id；缺 ID/跨 design fail-closed | 新 `test/sketch-v2-selection.test.ts`：stable ID、PersistentRef 投影、constraint 无 ref、缺失/跨 design、无 v1 字段 | 只读；不注册工具；不自造第二套引用 |
| `.../hooks/useSketchV2Decorations.ts`（新） | 为 active v2 design 挂载 `SketchCurvesDecoration`/`SketchConstraintGlyphsDecoration`/`SketchDimensionsDecoration`；传递 `designNominal` 显示模式；退出/切换清理 | 组件/hook 测试；可在 `PartStudioCanvas.test.tsx` mock viewer 断言构造参数 | 仅显示；不参与拾取/持久化 |
| `.../components/SketchV2EntityPicker.tsx`（新） | 轻量 hover/click 覆盖层；写 `applyCanvasSelection`；data-testid 观测面；无 drag/框选/右键/Delete | 新 `SketchV2EntityPicker.test.tsx`；PartStudioCanvas 集成测试 | 不是 iTwin 工具；不注册 toolId |
| `.../test/sketch-v2-display.test.ts`、`sketch-v2-pick.test.ts`、`sketch-v2-selection.test.ts`、`SketchV2EntityPicker.test.tsx`（新） | 见上 | — | 单测不得宣称真栈 |

### 4.2 修改文件

| 文件 `file:line` | 改动 | 测试 | 风险/门 |
|---|---|---|---|
| `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts:301-361,382-397` | shadow/enforce 下 `getSketchDesign` 独立于 `getSketch` 成功；ready 分支不发布 `activeSketch`/`projection`，只发布 `v2Design`；写门/错误码保持 | 更新 `test/useSketchSystem.sketch-v2.test.ts`（v2 ready 断言 `activeSketch===undefined`、`v2Design` 成功、off 零 design RPC）；更新 `useSketchSystem.sketch-v2-editor.test.ts` 相关断言 | **行为变化仅 shadow/enforce**；off/legacy 逐字不变；需评审确认 |
| `.../components/PartStudioCanvas.tsx:364-390` | v2 active 时 v1 `useSketchCurveDecorations`/`useSketchAnnotations` 不再有 activeSketch（自然为空）；接入 `useSketchV2Decorations` | `PartStudioCanvas.test.tsx` 扩展 v2 用例（约 `:1700-1748`）：v2 显示挂载、v1 picker/editor/annotations 不挂载 | 需确保非 active v1 草图仍正常 |
| `.../components/PartStudioCanvas.tsx:442-460,1395-1448` | v1 `SketchEntityPicker` 仅在 legacy active 时挂载；v2 active 挂 `SketchV2EntityPicker`；退出草图的 selection 清理加入 v2 kinds | 选择写入/清理测试；data-testid | v2 picker 不共享 v1 菜单/拖拽 |
| `.../components/PartStudioCanvas.tsx:1451-1550` | v2 active 时 gate pattern gizmo/use overlay/region-fill marker/`SketchDimensionEditor`（因 activeSketch 为空已多数自然关闭，仍需删除 v1 依赖的兜底路径） | 组件测试断言 `sketch-dimension-editor`、`sketch-region-fills` 等不在 v2 出现 | 不得让 v1 尺寸改值通道作用于 v2 |
| `.../components/PartStudioCanvas.tsx:1695-1701` | 保留 `SketchV2DesignReadout`；可附显示 issue 计数/“design nominal”标签（不改变能力） | 现有 v2 readout 测试扩展 | 不宣称 solved |
| `.../components/PartStudioCanvas.tsx:531,588-609,848-855,1336-1339` | v2 active（`activeSketch===undefined`）时 fit/zoom/status/range 的 v1 DTO 依赖变为 no-op；第一切片必须显式禁用或改由 v2 显示模型提供 range（推荐），不得回退 v1 坐标 | 组件测试：v2 fit/zoom 不读 v1 DTO；no-op 有可见原因 | 不是显示事实源；不得静默用 v1 |
| `.../internal/sketch-curves.ts:60-64,239-257` | `asSketchParams`/`sketchEntriesToWorldPolylines` 识别行级 `entry.paramsVersion===2` 或 params 内 `paramsVersion:2` 并跳过（v1 不再显示 v2 树 params）；不改变 v1 数据输出 | `test/sketch-curves.test.ts` 新增 v2 params 跳过用例 | 非 active v2 草图第一切片不显示（诚实缺省）；见风险 |
| `.../hooks/useSketchCurveDecorations.ts:32-94` | 无需 v2 逻辑；验证 `activeSketch` 为空时只走 `sketchEntriesToWorldPolylines` 且 v2 params 已被跳过；必要时加显式 `v2Active` 兜底参数 | 现有/新增 hook 测试 | 不把 v2 数据喂给 v1 转换器 |
| `.../hooks/useSketchAnnotations.ts:29-81` | 无需 v2 builder；v2 active 时 `sketch` 为 undefined，annotations/glyphs 为空；v2 由新 hook 提供 | 现有测试保持；新增 v2 active 为空断言 | 不误挂 v1 标注 |
| `.../types.ts:53,64-98` | `CanvasSelectionKind` 加 `'sketchV2Entity' \| 'sketchV2Vertex' \| 'sketchV2Constraint'`；加 `sketchV2EntityId?`/`sketchV2VertexId?`/`sketchV2ConstraintId?`（string） | 类型/键值测试 | v2 条目不得填数字 `entityId`/`constraintId` |
| `.../internal/selection-authority.ts:38-50,53-57,104-132` | `canvasSelectionKey` 纳入 v2 stable 字段；投影逻辑继续只处理 part；可加 `isSketchSelection` 辅助（可选） | `selection-authority` 相关测试：v2 不投影 selectionSet、键稳定 | 不改投影语义 |
| `.../canvas/CanvasContextMenu.tsx:332-336` | v2 kinds 返回空菜单（不暴露未实现动作） | 菜单测试 | 不显示假菜单 |
| `.../hooks/useOnshapeSelection.ts:142` | **第一切片不改**；记录：v2 选择在工具激活时会被清空；C13/K10 工具接线时再扩展保留逻辑 | 测试记录/后续 | 不新增 v1/v2 双权威 |
| `luban-cad/apps/web/src/common/i18n/locales/zh-CN/part-studio.json`、`en/part-studio.json` | 新增 v2 显示状态/issue 标签（如 `designNominal`、unsupported 计数） | i18n/组件测试 | 文案不得声称 solved/full |
| `luban-cad/packages/viewer/src/viewport/decorations/sketch-curves-decoration.ts:41-59,70-82,84-93,120-169,224-268` | `SketchCurveGeometry.entityId`/`SketchControlPointGeometry.entityId`/`highlightedEntityIds` 放宽为 `number \| string`；新增 `displayMode: 'solve' \| 'designNominal'`（默认 solve）；designNominal 用中性实线色，不读 solve state | `viewport/test/sketch-curves-decoration.test.ts`：string ID 高亮、designNominal 忽略 constraintState、v1 用例不变 | 仅显示；不参与拾取 |
| `luban-cad/packages/viewer/src/viewport/decorations/sketch-constraint-glyphs-decoration.ts`、`sketch-dimensions-decoration.ts` | **无需改动**（annotation id 已是 string，绘制只消费世界锚点/文字）；实现 PR 复核即可 | 现有测试保持 | 不改布局/绘制 |
| `luban-cad/packages/viewer/src/selection/modeling-selection-adapter.ts:100-230,540-740` | `ExistingSelectionKind`/`allowedResolvedKinds`/`selectionEntityKindFor` 增加 v2 kinds：`sketchV2Entity→sketchEntity`、`sketchV2Vertex→sketchVertex`；`sketchV2Constraint` 保持 unsupported（无 PersistentRef） | `selection/modeling-selection-adapter.test.ts`：v2 entity/vertex 产出 `PersistentRef`；constraint fail-closed；未知 kind 不变 | 不得自造 PersistentRef/数字回退；只扩展映射 |
| `luban-cad/packages/shared/src/sketch/conic.ts`、`modeling/sketch-ir.ts`、`rpc/LubanFeatureRpcInterface.ts` | **不改**；复用已导出的 `sampleConic`/`SketchDefinitionV2`/`SketchDesignV2Read` | shared 全量回归保持 | 零契约/freeze/bundle 变更 |
| `internal/capabilities.ts:72,88,214,222`、`ribbon/sketch-tools.ts:113,163` | **不改**；`sketchConic`/`sketchNormal` 保持 gated；不新增 ribbon 项/工具注册 | 能力测试保持 gated | 不伪 full |

### 4.3 测试新增/修改清单

| 测试文件 | 覆盖 | 证据等级 |
|---|---|---|
| `apps/web/src/modules/part-studio/test/sketch-v2-display.test.ts`（新） | 采样/帧/顶点/issue/确定性/无 v1 字段 | 单测 |
| `.../test/sketch-v2-pick.test.ts`（新） | 阈值/优先级/stable ID/空模型 | 单测 |
| `.../test/sketch-v2-selection.test.ts`（新） | 选择条目/工具输入/缺失 ID fail-closed | 单测 |
| `.../test/SketchV2EntityPicker.test.tsx`（新） | hover/click/写选择权威/不写模型 | 组件 |
| `.../test/PartStudioCanvas.test.tsx`（改，约 `:1700-1748`） | v2 显示挂载、v1 picker/annotations/editor 不挂载、off 零变化 | 组件 |
| `.../test/useSketchSystem.sketch-v2.test.ts`、`...sketch-v2-editor.test.ts`（改） | v2 ready 不发布 activeSketch、design read 独立、off 零 RPC、写门不变 | hook |
| `.../test/sketch-curves.test.ts`（改） | 树 params `paramsVersion:2` 被 v1 显示跳过 | 单测 |
| `packages/viewer/src/viewport/test/sketch-curves-decoration.test.ts`（改） | string entityId 高亮、designNominal 不着 solve 色 | viewer 单测 |
| `packages/viewer/src/selection/modeling-selection-adapter.test.ts`（改） | v2 entity/vertex → shared `PersistentRef`；constraint 无 ref fail-closed；未知 kind 不变 | viewer 单测 |
| `apps/web/e2e/sketch-v2-display.spec.ts`（新，隔离真栈） | 真实 v2 设计读 → 显示标记 → 点击稳定 ID → 选择权威；无写；off 零 v2；legacy 不受影响 | 真栈 e2e（隔离栈） |

---

## 5. 最小可执行切片（默认 off、不注册工具）

> 原则：每一步都可独立合并、可单测、可回滚；没有任何步骤翻能力/注册工具/写数据。
> 证据不足时停在该步，不宣称 B01 完成。

### S0：v2-first 读面与 legacy DTO 隔离

- 改 `useSketchSystem`：shadow/enforce 下 design read 独立；v2 ready 不发布
  `activeSketch`/`projection`；off/legacy 逐字不变。
- 改 `sketch-curves.ts`：v1 显示跳过 `paramsVersion:2` 树 params。
- 验证：hook 单测（off 零 `getSketchDesign`；v2 ready `activeSketch===undefined`；
  legacy ready 仍 active；v2 unavailable 无 legacy 回退）；`sketch-curves` 单测。
- 退出条件：v2 active 时 `SketchEntityPicker`/`SketchDimensionEditor`/v1 annotations
  因 `activeSketch===undefined` 不挂载（组件测试断言）。

### S1：先显示“无需 solver 的 exact 曲线 + 顶点”

- 显示：**line、circle、arc、conic、point 顶点**（最小可见集，覆盖 C13 conic 前置）。
- 新增 `sketch-v2-display.ts` 的帧/采样/顶点/issue；新增 `useSketchV2Decorations`。
- 显示样式：`designNominal` 中性实线；construction 虚线；控制点沿用蓝色小圆点；
  **不做** under/over/conflict 着色；**不做** Region 填充。
- 验证：单测各 kind/conic 对拍/帧失败；viewer string ID + designNominal 测试；
  PartStudioCanvas 组件测试（v2 显示挂载、v1 不挂载）；off 零 v2 RPC。
- 退出条件：真实浏览器（非真栈也可先组件）能看见 v2 line/circle/arc/conic；
  但**不宣称**真栈显示证据。

### S2：曲线/顶点拾取 → 选择权威

- 新增 `sketch-v2-pick.ts` + `SketchV2EntityPicker`；曲线/顶点稳定 ID 写入
  `store.canvas.selection` 的 v2 kind；`applyCanvasSelection` 单一写点。
- 无 drag、无框选、无右键、无 Delete、无写事务。
- 验证：拾取单测、组件测试、选择权威测试（v2 不投影 selectionSet；退出清空）；
  真栈 e2e（隔离栈）：点击已知曲线/顶点 → `data-selected-v2` 等于 design 中的稳定 ID；
  网络/写探针证明零 `updateSketch`/`applySketchEdit`。
- 退出条件：**B01 的最小可执行切片完成**（显示+拾取+选择权威，默认 off，零工具）。
  仍不显示 glyph/尺寸，仍不宣称 full。

### S3：其余 exact 几何 kind

- 增加 ellipse/ellipticalArc/bezier/polyline/rectangle/regularPolygon 采样与拾取。
- fitSpline 只保留 fit point 顶点与 `unsupported-entity` 诊断（曲线仍不画）。
- text/image/external 跳过并诊断；不新增占位几何。
- 验证：每种 kind 单测 + 真栈 fixture 覆盖（至少 ellipse/bezier/conic/fitSpline 顶点）。

### S4：约束 glyph + 尺寸显示（只读）

- `sketch-v2-display.ts` 扩展 bindings → glyph 锚点、dimension subfamily → annotation；
  支持矩阵见 §3.2/§3.3；不支持项只出 issue。
- 不挂 v1 `SketchDimensionEditor`；不支持双击改值/删除/变量联动；**glyph hover 高亮
  也不在第一切片**（v1 hover 由该 editor 提供，v2 不得借道 v1 editor）。
- 可选：glyph/尺寸标签拾取写入 `sketchV2Constraint`（若做，必须使用 viewer 布局纯函数
  `layoutSketchConstraintGlyphs`/`sketchDimensionLabels`，不得复制避让逻辑）。
- 验证：glyph 锚点（vertex nominal vs entity 代表点）、normal/symmetric 不出假 glyph、
  尺寸文字/锚点、unsupported issue；真栈显示计数与截图/DOM 观测。
- 退出条件：v2 约束/尺寸显示证据；仍不宣称 solved。

### S5：必须等待 backend/solver/output 的部分（不在本切片）

| 能力 | 为什么必须等 | 正确来源 |
|---|---|---|
| solved 曲线位置 | design read 只有 nominal；当前无 `SketchOutput` 读 RPC | 新 additive `getSketchOutput`/等价只读 RPC + shared `validateSketchOutput`/`consumeSketchOutput`，按 revision/designHash pin |
| DOF/under/over/conflict 着色 | design read 无 solve status | `SketchOutput.validity`/solve result；不得用 v1 `SketchDto.solve` |
| Region 填充/Region 选择 | design 无 Region；C13 闭环 Region 仍 fail-closed | `SketchOutput.regions` + `matchSketchOutputRegionRef`；ID-first |
| output-pinned/冷开显示 | 需要 revision/hash 校验 | `SketchOutput.sketchRevision/designHash/solvedHash` |
| fitSpline 曲线显示/拾取曲线本体 | K02 求值语义未定 | K02 ADR/spike；在此之前仅 fit point 顶点 |
| text/image 真实显示 | 字体 provider/许可（C2）、图像资产 | 单独 provider/许可 ADR；不做占位冒充 |
| 非 active v2 草图显示 | 需要按 sketch 批量/缓存 design read，当前只有活动草图读面 | 后续批量只读 RPC/缓存设计；不得用树 params v1 快照 |
| 尺寸/约束编辑 | 本切片只读；v2 编辑 op 需工具与选择契约 | C13-W1/K10-V2 工具经 `applyV2Edit`，默认 off + CCB |

---

## 6. 测试与验收

### 6.1 单测/组件（按依赖顺序）

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @luban-cad/viewer run build
corepack pnpm@10 --filter @luban-cad/viewer run test
corepack pnpm@10 --filter @luban-cad/web run test
corepack pnpm@10 --filter @luban-cad/web run build
```

定向：

```bash
cd luban-cad/packages/viewer && corepack pnpm@10 vitest run src/viewport/test/sketch-curves-decoration.test.ts
cd luban-cad/apps/web && corepack pnpm@10 vitest run \
  src/modules/part-studio/test/sketch-v2-display.test.ts \
  src/modules/part-studio/test/sketch-v2-pick.test.ts \
  src/modules/part-studio/test/sketch-v2-selection.test.ts \
  src/modules/part-studio/test/SketchV2EntityPicker.test.tsx \
  src/modules/part-studio/test/PartStudioCanvas.test.tsx \
  src/modules/part-studio/test/useSketchSystem.sketch-v2.test.ts
```

### 6.2 反伪显示断言（必须有）

1. **v1/v2 几何分歧**：构造 legacy `SketchDto` 与 v2 design 同一草图但坐标/kind 不同；
   断言 v2 显示/拾取只匹配 v2 design（例如 v1 DTO 没有 conic，v2 有 conic；v2 显示
   必须有 conic，v1 路径不得出现 conic）。
2. **无 v1 组件**：v2 active 时 `sketch-entity-picker`、`sketch-dimension-editor`、
   v1 annotations 的 DOM 观测面不存在；`sketch-v2-entity-picker` 存在。
3. **无写**：拾取/悬停/选择不调用 `applySketchEdit`/`updateSketch`/`updateSketchConstraint`；
   不触发 `BriefcaseTxns`；无网络写。
4. **无 solved 宣称**：v2 显示 marker 带 `data-solver-state="design-nominal"`；
   不使用 under/over/conflict 颜色；无 Region fill；无 DOF 文本。
5. **off 零行为**：`VITE_SKETCH_V2_MODE=off` 时零 `getSketchDesign`；legacy 草图
   曲线/拾取/标注逐字不变。
6. **失败封闭**：v2 design 不可用/invalid/帧非法时不回退 v1 DTO；不显示部分几何
   冒充完整；可见稳定诊断。
7. **身份稳定**：拾取返回的 `entityId`/`vertexId` 与 design 的 canonical `lbid_`
   完全一致；无数字 id、无数组下标。
8. **跨包引用一致**：v2 entity/vertex 选择经 viewer adapter 产出的 shared
   `PersistentRef` 与 design ID 一致；v2 constraint 选择不得伪造 `PersistentRef`
   （adapter 必须 fail-closed 为 unsupported）。

### 6.3 真栈 e2e（隔离栈；不得 jsdom-only 宣称）

- 复用 `e2e/sketch-v2-rpc.spec.ts` 的真实 1.0.5 v2 fixture/隔离栈路径；新增
  `e2e/sketch-v2-display.spec.ts`（或同 spec 新 test）：
  1. 打开含 v2 草图（最好含 conic）的真实 briefcase；web 以
     `VITE_SKETCH_V2_MODE=shadow|enforce` + `VITE_SKETCH_V2_EDITOR=off` 构建。
  2. 断言 `sketch-v2-readout` 计数与 design 一致；新显示 marker 的
     `data-curve-count/data-vertex-count/data-issues` 与纯函数输出一致。
  3. 通过 `viewport.worldToView`（页面内真实 viewport）计算已知 conic 采样点/端点
     的屏幕坐标，派发 pointer hover/click；断言 `data-selected-v2` 为稳定 ID。
  4. 断言页面无 `applySketchEdit`/`updateSketch` 写调用；briefcase 无新 changeset。
  5. 重新加载 `VITE_SKETCH_V2_MODE=off`：零 `getSketchDesign`、无 v2 显示；
     legacy 草图仍由 v1 picker 正常拾取。
- 若相机/投影不稳定：必须先固定视图（fit/正视）并记录截图；不得用“模块级纯函数
  在真实页面跑通”替代真实 pointer 路径来宣称 UI 显示/拾取完成。
- 只有在真栈证据存在后，B01 才能从 `pending` 前进；本文件不产生该证据。

### 6.4 未运行声明

本计划**未运行**任何产品、真栈、e2e 或测试；上述命令是实施时的验收口径，不是已通过证据。
测试计数/基线不得写入本文件。

---

## 7. 与 C13-W1 / K10-V2 的依赖

| 工作 | 依赖 B01 的哪部分 | B01 后的状态 | 仍阻塞 |
|---|---|---|---|
| **C13-W1** Conic 工具（3 点 + rho，默认 off） | v2 conic 曲线显示 + start/end/control 顶点拾取 + 选择权威 | 可做可见的 conic 预览/提交（另需工具与 `applyV2Edit`）；不再“写成功但不可见” | 工具实现、退化/rho 裁决、真栈/CCB；不是 B01 范围 |
| **C13 闭环 Region** | 无（B01 不生成 Region） | 仍需 shared-vertex/merge 编辑 op ADR + solver/output | Region 输出、闭环语义 |
| **K10-V2** Normal 工具 | 曲线/顶点拾取与选择权威；line 可显示/拾取 | 部分解除：可通过顶点/直线拾取构造选择 | fitSpline 曲线显示/拾取被 K02 阻塞；normal 求解未实现；不得用折线/三次冒充 |
| **V2-B02** v2 工具壳 | B01 的选择契约（stable IDs + shared `PersistentRef` 投影） | 工具可消费 `readSketchV2ToolSelection`（内部 compose viewer adapter） | 默认 off/不注册；工具实现、AIRR |
| **V2-B03** 真栈 harness | B01 的显示/拾取 marker | 可扩展 create/update/rho/invalid/undo/冷开显示断言 | 写路径、solver、output |
| **V2-B04** 契约/CCB | 无（本切片零 shared 变更） | 不受影响 | 若未来新增 `getSketchOutput`/显示相关 RPC，另走契约/CCB |

关键判断：

- B01 只解除“设计可见/可选中”；**不解除** C13/K10 的 solver、Region、工具、证据、CCB。
- C13 conic 是 B01 最有价值的第一显示对象（v1 DTO 无法表达 conic；可直接证明 v2-only）。
- K10-V2 不能仅靠 B01 完成：fitSpline 曲线显示本身就是 K02 的一部分；B01 只能先显示
  fit point 顶点，不能宣称 spline 可用。

---

## 8. 风险、回滚、开放问题

### 8.1 主要风险

| 风险 | 说明 | 缓解 |
|---|---|---|
| R1 v1 DTO 泄漏 | `useSketchSystem` 仍会读 legacy `getSketch`；任一处遗漏 gate 就会显示/拾取 v1 数据；fit/zoom/status/range 仍有 activeSketch 依赖 | v2 ready 不发布 `activeSketch` 的结构性隔离；组件测试断言 v1 picker/editor/annotations 不挂载；fit/zoom/status/range 显式禁用或改由 v2 模型；反伪显示测试 |
| R2 nominal 被误读为 solved | design read 只有 nominal；用户/评审可能把设计显示当求解结果 | 显式 `designNominal` 样式 + “design nominal”标签；无 DOF/冲突色；不显示 Region；测试断言 |
| R3 fitSpline 伪显示 | 用折线/三次曲线近似 fitSpline 会违反诚实显示 | 第一切片只画 fit point 顶点；曲线显示等 K02；issue 可见 |
| R4 非 active v2 草图消失 | 树 params v1 快照被跳过，未实现按草图 design 读 | 第一切片明确只显示 active；文档/诊断说明；后续批量只读设计 |
| R5 选择 kind 冲突 | v1 消费者按 `sketchEntity`/数字 id 过滤，可能误吞/漏掉 v2；viewer adapter 不认识新 kind 会 fail-closed | 新 kind + 全量枚举消费点（PartStudioCanvas/CanvasContextMenu/useOnshapeSelection/sketch-delete/Slot 工具）；同步扩展 `modeling-selection-adapter` compatibility matrix；测试覆盖 |
| R6 viewer ID 放宽回归 | `entityId: number` → `number|string` 可能影响高亮 Set/测试 | 仅显示用途、additive union；v1 测试全量回归 |
| R7 glyph/尺寸“缺项”被误为 bug | normal/symmetric/curvature/flow/pierce/arcLength 等第一切片不支持 | issue 计数 + 文档；不画假 glyph/近似尺寸 |
| R8 显示性能/刷新 | 每次 refresh 全量采样；大草图可能卡顿 | 纯函数 memo（按 designHash）；第一切片规模小；后续缓存/增量 |
| R9 真栈 e2e 不稳定 | 相机/投影/DOM 命中可能 flaky | 固定视图+fit；使用真实 viewport 投影；失败不伪造证据；必要时分步（模块探针仅 interim，不宣称完成） |
| R10 v2 工具未注册但用户可见选择 | 选中后无工具动作，可能误以为可编辑 | 不注册工具+只读提示；拾取仅选择/高亮；不显示假菜单/假动作 |

### 8.2 回滚

| 场景 | 回滚 |
|---|---|
| 显示/拾取出问题 | 设 `VITE_SKETCH_V2_MODE=off`（缺省）或移除 v2 hook/picker 挂载；legacy 行为恢复；零数据迁移 |
| viewer 样式/ID 放宽出问题 | 回退 viewer 变更（additive union），不影响数据/契约 |
| v2 选择 kind 影响 v1 消费者 | 移除 v2 picker/选择写入；v2 显示可保留或一起关闭；不删除任何设计数据 |
| 发现必须显示 solved/Region 才能继续 | 停在 S2/S4，等 `SketchOutput` 读 RPC + CCB；不得用 v1 `getSketch` 或 nominal 冒充 |
| 任何契约/能力误改 | 本切片不应有 shared/RPC/freeze/bundle/capability 变更；若出现，回滚并单独走 CCB |

回滚不需要迁移/备份：本切片不写 params/BIS/SketchOutput，不新增持久 ID。

### 8.3 开放问题（需 Owner/ARB/私有 backend 评审）

1. **design nominal 的产品语义**：未求解时向用户显示 v2 设计几何是否可接受？是否需要在
   UI 明示“未求解/设计名义”？本计划默认明示。
2. **非 active v2 草图**：第一切片不显示；是否需要批量 `getSketchDesign`/缓存 API，
   还是接受建模态暂不显示 v2 草图？
3. **v2 显示样式**：v2 没有 solve 状态，Onshape 的 under/over 颜色不能直接复用；
   中性色/线型需 design/owner 决定（本计划只要求“不冒充 solve”）。
4. **`fix`→`fixed` glyph 复用**：语义相同但 v2 未采 live；是否允许复用现有符号，
   还是等 v2 live 证据？
5. **dimension 从动/表达式**：第一切片只显示 nominal；从动尺寸是否应显示“从动”标记、
   表达式是否显示，需 UI 证据/契约。
6. **external 实体显示**：未解析 external 名义几何是否显示、如何标记 stale，需规则。
7. **选择 kind 命名**：`sketchV2Entity`/`sketchV2Vertex`/`sketchV2Constraint` 是否
   长期命名，还是并入统一 stable-ID 选择模型（需与 C13/K10 工具共同评审）。
8. **是否新增显示开关**：当前复用 `VITE_SKETCH_V2_MODE`；若需要“读面开、显示关”
   的独立运维开关，需另行评审（不得形成用户可绕过能力的第二开关）。
9. **`getSketchOutput`/output 读面**：是否在 C13-E1 前新增 additive RPC？版本列车/
   freeze/bundle/CCB 需 Owner/ARB 决定。

---

## 9. 不宣称

- 不宣称 v2 曲线/顶点/约束 glyph/尺寸显示或拾取**已实现/可用**；本文件只是 Proposed plan。
- 不宣称任何测试已通过、真栈显示/拾取已有证据；本文件未运行产品/真栈/测试。
- 不宣称 v2 全量启用、C13/K10 端到端/full/1:1、v1 已退役、Region/solved 显示可用。
- 不宣称 `sketchConic`/`sketchNormal` 已翻 full；能力保持 gated，工具不注册。
- 不宣称 Slot/Text/Relations/Intersection/Quadrant/G2/G3 解锁。
- 不宣称 W0 accepted、Gate/Stage/release 变化；**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release；accepted=0**。
- 不把本计划当 AIRR/ADR 批准或实现授权；实现前必须完成 B01 AIRR、复用矩阵、跨仓影响、
  测试/回滚计划，并保持默认 off。
- 本文件尚未挂入 `docs/README.md` 索引；索引更新按文档治理在实现 PR 或后续文档批次执行，
  本批次只新增本计划文件。
