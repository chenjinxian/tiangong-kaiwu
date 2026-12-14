# Onshape Part Studio 接口设计规格（目标接口）

| 项目 | 内容 |
|---|---|
| 版本 | **v1.23（5 项文档冲突全部裁决；Modify Joint K Factor 按 Help 原文 -1000–1.00）** |
| 日期 | 2026-12-07 |
| 范围 | **全量 Part Studio**：官网 158 页面 / 150 语义接口 / 122 非 concept |
| 状态 | 122 个非 concept 接口均有正式条款或约束表覆盖；**70 个 `sk*` / `op*` 接口逐项字段对齐 FsDoc（附录 I.1 + I.5）**；40 个有同名/直接对应 feature 函数的 `*Target` 已改名；剩余 23 个 `*Target` 确认无同名函数；19 个核心特征有 UI 默认值证据；5 项文档冲突均已裁决（Modify Joint K Factor 按 Help 原文；模型默认 K 系数为另一字段） |
| 定位 | **Onshape 优先的标准接口文档**；只写 Onshape 目标接口、字段与验收 |
| 编写计划 | [ONSHAPE-PART-STUDIO-INTERFACE-SPEC-PLAN.md](./ONSHAPE-PART-STUDIO-INTERFACE-SPEC-PLAN.md) |
| 评审报告 | [ONSHAPE-SPEC-REVIEW.md](./ONSHAPE-SPEC-REVIEW.md) |
| 来源 | Onshape Help + FeatureScript 标准库 + P0.0 抓取原文 |

> 本规范回答的是“按 Onshape，这个接口应该是什么样”，不是“我们代码现在长什么样”。  
> 本文只定义 Onshape 目标接口、字段、选项与验收；本地实现情况不在本文范围内。

---

## 0. 与现有文档的关系

| 文档 | 角色 |
|---|---|
| 本文 | **目标接口规范**：Onshape 有什么，接口就定义什么 |
| [ONSHAPE-PART-STUDIO-INTERFACE-SPEC-PLAN.md](./ONSHAPE-PART-STUDIO-INTERFACE-SPEC-PLAN.md) | 编写计划、批次与验收 |
| `ONSHAPE-PART-STUDIO-COVERAGE-MATRIX.md` | 待生成：Onshape 条目 ↔ 目标接口 |
| `onshape-part-studio-interfaces.json` | 待生成：机器可读接口清单 |
| `tiangong-kaiwu/docs/research/onshape-help-analysis/` | 全量 Onshape 分析（527 主题） |

---

## 1. 清单与分类

来源：**Onshape 官网 Part Studio 页面**（P0.0 直接抓取，记录 URL/时间/SHA256）。`tool-catalog.md` 只是 2026-11-22 的派生索引，仅用于覆盖核对，不作为字段/选项/默认值的来源。

| 子域 | 主题数 | 处理方式 |
|---|---:|---|
| Sketch Tools | 56 | 目标接口：实体、草图工具、约束 |
| Feature Tools | 81 | 目标接口：实体特征、曲面、钣金、框架、曲线 |
| 概念/UI/表格/材料 | 16 | 不是接口；单独标 `concept`，只记录对接口有影响的规则 |

**注意**：137（56 + 81）是**页面数**，不是去重后的接口数。弧、矩形、多边形、阵列等变体页会合并为一个语义接口 + 模式；纯概念页不算接口。P0.1 产出“页面 → 语义接口”映射后再定精确数量。

### 1.1 批次

| 批次 | 内容 | 页面数 | 语义接口（待 P0.1） |
|---|---|---:|---:|
| S1 | 草图实体与约束 | 56 中的实体/约束页 | 5 实体 + 15 手动约束 + 自动约束 |
| S2 | 草图工具（矩形/圆/弧/椭圆/圆锥/多边形/样条/文本/修剪/延伸/分割/偏移/槽/镜像/阵列/变换/Use/Intersection/Pierce/Construction） | 约 41 | 约 30–35（变体合并） |
| F1 | 核心实体特征（Extrude/Revolve/Sweep/Loft/Thicken/Enclose/Fillet/Face Blend/Chamfer/Draft/Body Draft/Rib/Shell/Hole/External Thread/Pattern/Mirror/Boolean/Split/Transform/Wrap/Decal/Delete Part/Modify Fillet/Delete Face/Move Face/Replace Face/Plane/Helix/Mate Connector/Derived/Variable/Query Variable/Composite Part/Tag） | 约 40 | 约 30–35（概念/元数据另分） |
| F2 | 曲面与曲线（Boundary/Fill/Ruled/Constrained/Mutual Trim/Offset Surface/Curve Pattern/3D Fit Spline/...） | 约 18 | 约 15–20 |
| F3 | 钣金与框架（Sheet Metal Model + 14 个后续工具、Frame/Frame Trim/Gusset/End Cap/Cut List） | 约 23 | 约 20–25 |
| X | MBD/表格/材料/外观 | 约 16 | 分类为 metadata/concept/out-of-scope |

---

## 2. 目标条款模板

> 命名约定：有 Onshape FeatureScript 同名函数的接口，类型名直接使用 `sk*` / `op*`（如 `skArc`、`opExtrude`）；没有同名函数的工具保留 `*Target`，并标 `no-direct-onshape-name`。  
> 字段尽量对齐 Onshape 签名；仍是归一化抽象的地方，条款里给出“字段来源”。接口 ID 保留 Onshape 页面路径（如 `Sketch/arc`）以便追溯。

每条目标接口必须包含：

```text
ID: Onshape 页面路径（如 PartStudio/extrude）
Onshape 语义: 原文要点（工具做什么）
可用位置: Sketch / Part Studio / Assembly / Drawing
输入选择: 选什么几何、过滤条件、最小/最大选择数
参数与选项: 字段 / 类型 / 默认 / 值域 / 互斥
行为规则: 自动选择、方向、终止、合并、容差、失败条件
目标接口: 字段/类型/引用/选项（只写标准，不写本地实现）
验收: 正常/边界/失败用例
来源: Onshape URL / 原文摘录位置
```

本文只定义 Onshape 目标接口，不写本地实现对照、代码位置或测试。

---

## 2.5 通用模型（P0.2）

> 来源：Onshape 官网 `Home/numeric_fields.htm`、`Home/dialogs.htm`、`Home/selection.htm`、`Home/create_selection.htm`、`Home/tolerance_options.htm`。  
> 以下是 Onshape 的标准规则；不涉及本地实现。

### 2.5.1 单位与数值字段

Onshape 规则：

- 数值字段接受整数、小数、单位、参数表达式、三角函数；
- 默认单位决定未写单位时的含义；
- 可输入任意单位，系统转换并显示默认单位；字段激活时显示原始单位；
- 角度单位：`deg`、`degree`、`rad`、`radian`；长度单位：`mm/cm/m/in/ft/yd` 等；
- 三角函数以**度**为单位（`sin(30)=0.5`）；
- 表达式结果必须是**无量纲**或**一次单位**；
- 不允许混合量纲（`3mm+2deg` 非法）；
- 支持 `+ - * / ^ %`、`ceil/floor/round/exp/sqrt/abs/max/min/log/log10`、三角/双曲函数、`pi`；
- 单位幂次必须为 1；`3[unit]*3[unit]` 非法。

目标接口：

```ts
type NumericInput =
  | { kind: "number"; value: number; unit?: string }
  | { kind: "expression"; expression: string; unit?: string };
```

- 每个数值字段必须声明 `unit`（length/angle/number）；
- 表达式与数值快照分离：表达式是设计意图，数值是求值结果；
- 求值失败必须显式报错，不得回退到 0。

### 2.5.2 对话框输入语义

Onshape 规则：

- **蓝底字段**：由图形区/Feature list 选择填充；
- **蓝框字段**：键盘输入（通常是数值）；
- 选择有健康/被抑制/缺失状态；
- 接受或取消对话框后，对话框内动作从 Undo/Redo 列表移除（即一次操作一个撤销单位）；
- `Enter` 接受并关闭；`Shift+Enter` 接受、关闭并以空对话框重新调用同一功能；
- 支持 Preview slider（0–100% 不透明度）和 Final 按钮（编辑非最后一个特征时显示最终结果）。

目标接口：

- 每个字段声明 `inputKind: "selection" | "keyboard" | "toggle" | "list"`；
- 选择字段声明 `selectionFilter`、`min`、`max`；
- 一次提交对应一个事务/撤销单位；
- 预览与提交使用同一份校验/规划。

### 2.5.3 选择语义

Onshape 规则：

- 点击切换选择；再次点击取消；点击其他实体追加；
- 光标显示选中数量，最多显示 `5+`；
- 空白处点击、`Space`、右键 `Clear selection` 清空；
- Shift+点击选择范围（Feature list）；
- 框选：左→右选“完全在框内”；右→左选“与框接触”；
- `Ctrl+拖动` 取消框内选择；
- 可选中点（测量、建平面、Use）；
- Create Selection 支持面/边传播：
  - 面：Protrusion、Pocket、Hole、Fillets、Tangent connected、Bounded faces、Select patterns；
  - 边：Tangent connected、Loop/chain connected、Equal length/radius、Parallel、Select pattern。

目标接口：

```ts
interface SelectionInput {
  filters: SelectionFilter[];
  min: number;
  max: number | null;
  mode: "toggle" | "range" | "box-inside" | "box-crossing";
  propagation?: "protrusion" | "pocket" | "hole" | "fillet" | "tangent" | "bounded" | "loop" | "equal" | "parallel" | "pattern";
}
```

- 选择集必须稳定、可序列化；
- 传播选择必须在目标接口中显式声明，不得由前端隐式猜。

### 2.5.4 引用类型

目标接口必须统一定义引用，不得在每个工具里各造一套：

```ts
type SketchRef = number | { entity: number; part: "start" | "end" | "center" } | { origin: true };
type FaceRef = { body: BodyRef; topology: TopologyId };
type EdgeRef = { body: BodyRef; topology: TopologyId };
type VertexRef = { body: BodyRef; topology: TopologyId } | { sketch: string; entity: number; part: "start" | "end" | "center" };
type PlaneRef = { kind: "world"; plane: "top" | "front" | "right" } | { kind: "face"; ref: FaceRef } | { kind: "mateConnector"; ref: MateConnectorRef };
type AxisRef = { kind: "world"; axis: "X" | "Y" | "Z" } | { kind: "edge"; ref: EdgeRef } | { kind: "mateConnector"; ref: MateConnectorRef };
type MateConnectorRef = { id: string };
type BodyRef = { bodyKey: string };
type PartRef = BodyRef;
type SketchRegionRef = { sketchId: string; regionIndex: number };
type PlanarFaceRef = { body: BodyRef; topology: TopologyId };
type FeatureRef = { featureId: string };
type DirectionRef =
  | { kind: "edge"; ref: EdgeRef }
  | { kind: "face"; ref: FaceRef }
  | { kind: "sketch"; ref: SketchRef }
  | { kind: "mateConnector"; ref: MateConnectorRef };
type CurveRef = { kind: "sketch"; ref: SketchRef } | { kind: "edge"; ref: EdgeRef };
type SurfaceRef = { body: BodyRef; topology: TopologyId };
type PointRef = VertexRef | MateConnectorRef;
```

- 所有引用必须带作用域（body/scope）；
- 失效必须 fail closed；
- 不得用草图内 id 冒充面/边/体引用。

### 2.5.5 变量与表达式

Onshape 规则：

- 参数表达式按 FeatureScript 求值；
- 支持单位、函数、变量；
- 表达式结果必须无量纲或一次单位；
- 变量可在 Part Studio / Variable Studio 中定义。

目标接口：

- 变量表 `VariableDto { id, name, expression, type, description }`；
- 表达式字段与数值快照分离；
- 变量名在 scope 内唯一，表达式可求值且无循环；
- 角度变量的求值与字段单位对齐（见 P0.2 待决项）。

### 2.5.6 容差

Onshape 规则：

- Precision：Workspace precision 或 0–6 位小数；
- Tolerance type：Default、No tolerance、Symmetrical、Deviation、Limits、Min、Max、Basic、Fit、Fit with tolerance、Fit (tolerance only)；
- Deviation 用于 Symmetrical：输入 deviation；
- Upper/Lower 用于 Deviation/Limits；
- Fit 类需要 Standard（ANSI/ISO）、Fit type（User defined/Clearance/Transition/Interference）、Hole class、Shaft class；
- 草图尺寸中部分类型可加容差；单线距离、弧长不可。

目标接口：

```ts
interface Tolerance {
  precision: number | "workspace";      // 0..6
  type: "default" | "none" | "symmetrical" | "deviation" | "limits" | "min" | "max" | "basic" | "fit" | "fitWithTolerance" | "fitToleranceOnly";
  deviation?: number;
  upper?: number;
  lower?: number;
  standard?: "ANSI" | "ISO";
  fitType?: "userDefined" | "clearance" | "transition" | "interference";
  holeClass?: string;
  shaftClass?: string;
}
```

### 2.5.7 特征状态与回滚

- Feature list 有 rollback bar；编辑特征时默认回滚到该特征创建时的状态；
- `Final` 显示最终结果；
- 抑制/恢复、重排、更新是特征状态的一部分；
- 预览 slider 只影响显示，不改变数据。

目标接口：

- 特征必须有 `suppressed`、`order`、`status`；
- 预览与提交共享校验/规划；
- 回滚/最终状态不得影响持久 params。

### 2.5.8 撤销

- 一次对话框接受/取消 = 一个撤销单位；
- 对话框内动作不单独进入 Undo 列表；
- 参数化写操作、直接编辑、草图编辑共享同一撤销语义。

目标接口：

- `FeatureOp` 写操作必须可撤销；
- 多 op 逐 op 事务 + 失败逆序 undo；
- 预览不写事务、不进 OpLog。

---

### 2.5.9 失败原子性与选择顺序

- 失败原子性：特征失败不得留下部分修改；取消对话框丢弃本次输入；不得静默 no-op。
- 选择顺序：顺序敏感输入（Loft 截面、Boundary U/V、Pattern seed、路径扫描）必须保留选择顺序；界面提供 Reorder。
- 选择过滤：每个选择字段声明可选类型（面/边/顶点/体/草图/曲线/平面/Mate connector）；不匹配的实体不得进入选择集。
- 选择数量：每个字段声明 min/max；不满足时不得提交。

### 2.6 字段命名与对齐规则

本规范的目标接口以 Onshape FeatureScript 的 `definition` map 为字段命名基准，按以下优先级处理：

| 优先级 | 字段来源 | 命名 | 标记 |
|---|---|---|---|
| 1 | FeatureScript `sk*` / `op*` 同名函数 | 直接使用 `definition` map 参数名（如 `entities`、`endDepth`、`startBound`） | — |
| 2 | 仅 UI/REST 有对应语义（`data-parameter-id` / REST 参数） | 保留 Onshape UI/REST 参数名（如 `bodyType`、`operationType`、`hasDraft`） | `ui-only` |
| 3 | FsDoc 与 UI/REST 都没有、但目标接口必须表达 | 保留本规范归一化命名 | `abstract` |

约束：

- **类型归一化**：FsDoc 的 `Query`、`ValueWithUnits` 等类型在本规范中映射为具体引用/数值类型；映射表保留 FsDoc 原类型。
- **枚举值**：目标接口字面量保持本文 lowerCamel；FsDoc 常量名（如 `BoundingType.BLIND`）在映射表给出。
- **逐项覆盖**：v1.5 对 24 个 `op*` 条款附「字段对齐」表，逐项覆盖 FsDoc `definition` 输入参数及 Return 表返回字段，并标出 `ui-only` / `abstract` 字段；其余 `op*` / `sk*` 的覆盖状态见附录 I。
- **三层区分**：FsDoc 页面有三层——函数位置参数（如 `sketch`、`arcId`）、`definition` map 输入字段、Return 表返回字段。目标接口只收输入字段；返回字段（如 `startId`、`endId`、`pointId`）在映射表标为“返回字段/上下文”，不写进接口输入。
- **`*Target` 的含义**：`*Target` 不是 Onshape 函数名，而是“Onshape 有该 UI 工具、但 FsDoc 没有同名函数”的归一化目标接口标记。有同名函数时必须使用函数名（如 `mirror`、`rib`、`frame`、`sheetMetalBend`）；没有同名函数时保留 `*Target`（如 `SketchSlotTarget`、`ConicTarget`），不得改写成 skSlot、skConic 之类不存在的函数名。
- **`*Target` 的来源**：字段来自 Onshape Help 页面的语义/选项/选择规则，以及 live UI 的 `data-parameter-id`（有采集时）；不是 FsDoc。因此 `*Target` 条款没有「字段对齐」表，字段名是本文归一化命名，来源写在条款的 `#### 来源`。
- **不要与 REST `featureType` 混淆**：REST 特征 JSON 的 `featureType`（如 `extrude`、`compositePart`、`mateConnector`）是 Onshape 内部特征类型，不是可调用的 FeatureScript 函数；本文 `*Target` 是 UI 语义归一化，也不直接等同 `featureType`。
- **feature 级函数另列**：FsDoc 还有 feature 级函数（`extrude`、`mirror`、`rib`、`frame`、`sheetMetalBend` 等）。本规范当前只对 `sk*` / `op*` 做逐项字段对齐；`*Target` 到 feature 级函数的映射待完成，分类见 `docs/reference/onshape/FSDOC-FUNCTION-INDEX.md`。
- **不写本地实现**：映射表只列 Onshape 侧来源，不写本地代码字段名、实现状态或测试。

## 3. 条款正文

> 原 3.1–3.3 已归位：点 → §3.4.1，重合 → §3.5.2，拉伸 → §3.8.1。条款模板见 §2。

## 3.4 S1 实体（P1.1）

### 3.4.1 `Sketch/point` 点

#### Onshape 语义

- 在草图中创建点；快捷键 `Shift+s`。
- 点可以应用许多与其他草图实体相同的约束。
- 点没有额外参数；创建后通过约束定位。

#### 可用位置

`Sketch`

#### 输入选择

无；点击图形区创建。

#### 参数与选项

| 项 | 说明 |
|---|---|
| 位置 | 点击位置；后续由约束/尺寸驱动 |
| 约束 | 可参与 Onshape 草图约束（水平、垂直、重合、距离、固定等） |

#### 目标接口

```ts
// Onshape: skPoint(sketch: Sketch, pointId: string, value: { position: Vector }): map
interface skPoint {
  position: Vector;
}
```

#### 字段对齐（FsDoc `skPoint` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `position` | FsDoc | `Vector` | 必填 | `position` | 点位置 |
| `pointId` | FsDoc 返回字段 | — | 输出 | —（上下文） | 创建后返回的点 id；不是 definition map 输入 |

- 约束集：Onshape 手动约束全集 + 自动推断结果。
- 点作为孔位、阵列锚点、约束引用时，语义与其它草图实体一致。
- Onshape 点页面**未说明**构造点；不把 `construction` 写入目标接口，标 `absent`，除非 live 确认存在。

#### 验收

- 正常：`skPoint(sketch, "p1", { position: vector(0,0) * inch })`。
- 边界：position 带单位；被线/圆/弧引用。
- 失败：缺 position；约束引用了非点实体。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/point.htm`（原文：Create points；可应用许多相同约束）

### 3.4.2 `Sketch/line` 线

#### Onshape 语义

- 连续点击创建首尾相连的线段；也可点击拖动创建单段。
- 创建后可直接输入长度（数值或 `=#变量`）完成尺寸。
- 在线段端点可 `Shift+a` 或悬停端点切换到 Tangent Arc，创建后自动切回 Line。

#### 可用位置

`Sketch`

#### 目标接口

```ts
// Onshape: skLineSegment(sketch: Sketch, lineId: string, value: { start, end, construction }): map
interface skLineSegment {
  start: Vector;
  end: Vector;
  construction?: boolean;
}
```

#### 字段对齐（FsDoc `skLineSegment` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `start` | FsDoc | `Vector` | 必填 | `start` | 起点 |
| `end` | FsDoc | `Vector` | 必填 | `end` | 终点 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造线 |
| `startId` / `endId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 端点 id，不属于 definition map |

#### 验收

- 正常：`skLineSegment(sketch, "l1", { start, end })`。
- 边界：构造线；连续线段由多次调用组成。
- 失败：缺 start/end；start=end 退化。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/line.htm`

---

### 3.4.3 `Sketch/circle` 圆

#### Onshape 语义

- Onshape UI 有**两种**圆创建工具：Center Point Circle、3 Point Circle。
- 3 Point Circle 是圆周三点决定圆；最终仍落为“圆心 + 半径”。
- Onshape FeatureScript 只有**一个** `skCircle(sketch, circleId, { center, radius, construction })`，没有 skCircle3Point 这个函数。
- 创建后可直接输入直径（数值或 `=#变量`）。

#### 可用位置

`Sketch`

#### 目标接口

```ts
// Onshape: skCircle(sketch: Sketch, circleId: string, value: { center, radius, construction }): map
interface skCircle {
  center: Vector;
  radius: ValueWithUnits;
  construction?: boolean;
}
```

#### 字段对齐（FsDoc `skCircle` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `center` | FsDoc | `Vector` | 必填 | `center` | 圆心 |
| `radius` | FsDoc | `ValueWithUnits` | 必填 | `radius` | 半径 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造圆 |
| `centerId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 圆心 id，不属于 definition map |

#### 验收

- 正常：`skCircle(sketch, "c1", { center, radius })`。
- 边界：构造圆；三点圆属于 UI 创建模式，最终仍落为 center/radius。
- 失败：缺 center/radius；radius ≤0。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/center_point_circle.htm`、`3_point_circle.htm`

---

### 3.4.4 `Sketch/arc` 三点弧（skArc）

#### Onshape 语义

- Onshape FeatureScript `skArc` 是**三点弧**：start → mid → end。
- UI 的 Center Point Arc / Tangent Arc 是创建方式；它们最终仍产生弧，但 FeatureScript 侧没有另一个同名函数。
- Elliptical Arc 是独立工具（`skEllipticalArc`）。
- 创建后可直接输入半径（UI）。

#### 可用位置

`Sketch`

#### 目标接口

```ts
// Onshape: skArc(sketch: Sketch, arcId: string, value: map): map
interface skArc {
  start: Vector;
  mid: Vector;
  end: Vector;
  construction?: boolean;
}
```

#### 字段对齐（FsDoc `skArc` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `start` | FsDoc | `Vector` | 必填 | `start` | 弧起点 |
| `mid` | FsDoc | `Vector` | 必填 | `mid` | 弧中点 |
| `end` | FsDoc | `Vector` | 必填 | `end` | 弧终点 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造弧 |
| `startId` / `endId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 端点 id，不属于 definition map |

命名与字段说明：

| 项 | Onshape |
|---|---|
| 接口名 | `skArc` |
| 调用形态 | `skArc(sketch, arcId, { start, mid, end, construction })` |
| 弧类型 | **三点弧**（start → mid → end） |
| Center Point Arc / Tangent Arc | UI 工具；本文不再把它们合并进 `skArc` 的 `creationMode`，而是单独说明 |

#### 验收

- 正常：三点弧；构造弧。
- 边界：start/end 重合、mid 与端点重合等退化情况。
- 失败：点缺失/不共面；草图无效。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/center_point_arc.htm`、`3_point_arc.htm`、`arc_tangent.htm`

---

### 3.4.5 `Sketch/spline` 样条

#### Onshape 语义

- 点击起点、逐点建立、双击结束。
- 拖动点调整；白色切线手柄调整相切，手柄不可删除。
- 样条点/手柄可参与尺寸与约束。
- 闭合：尾点连回首点。
- 可用 Spline point 工具增加控制点。
- 右键 `Confirm spline` 在当前点前一点结束。

#### 可用位置

`Sketch`

#### 目标接口

```ts
// Onshape: skFitSpline(sketch: Sketch, splineId: string, value: { points, parameters?, construction?, startDerivative?, endDerivative? }): map
interface skFitSpline {
  points: Vector[];
  parameters?: number[];
  construction?: boolean;
  startDerivative?: Vector;
  endDerivative?: Vector;
}
```

#### 字段对齐（FsDoc `skFitSpline` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc | `array` | 必填 | `points` | 首尾相同即闭合 |
| `parameters` | FsDoc | `array` | 可选 | `parameters` | 对应点的参数 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造样条 |
| `startDerivative` | FsDoc | `Vector` | 可选 | `startDerivative` | 起点一阶导；闭合时忽略 |
| `endDerivative` | FsDoc | `Vector` | 可选 | `endDerivative` | 终点一阶导；闭合时忽略 |

#### 验收

- 正常：多点拟合样条；start=end 时闭合。
- 边界：点顺序决定形状；样条点/手柄由 UI 编辑。
- 失败：点数不足；点重合退化。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/spline.htm`、`spline_control_point.htm`、`bezier.htm`

---

## 3.5 S1 约束（P1.2）

### 3.5.1 目标接口

```ts
type ConstraintKind =
  | "coincident" | "concentric" | "parallel" | "tangent" | "horizontal" | "vertical"
  | "perpendicular" | "equal" | "midpoint" | "normal" | "pierce" | "symmetric"
  | "fix" | "curvature" | "flow" | "dimension";

interface skConstraint {
  // ---- FsDoc skConstraint definition map ----
  constraintType: ConstraintKind;
  length?: NumericInput;      // 需要长度的约束（尺寸类）
  angle?: NumericInput;       // 需要角度的约束（尺寸类）

  // ---- 上下文（函数参数/引用集，不属于 definition map）----
  id: number;
  refs: Array<SketchRef | PlaneRef | EdgeRef>;
  driven?: boolean;
  continuity?: "G1" | "G2" | "G3";
}
```

#### 字段对齐（FsDoc `skConstraint` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `constraintType` | FsDoc | `ConstraintType` | 必填 | `constraintType` | 约束类型；原 `kind` 改名 |
| `length` | FsDoc | `ValueWithUnits` | 长度类约束必填 | `length` | 必须为长度单位 |
| `angle` | FsDoc | `ValueWithUnits` | 角度类约束必填 | `angle` | 必须为角度单位 |
| — | 函数参数/引用集 | — | — | `id`、`refs`、`driven`、`continuity` | 不属于 definition map；由调用方与选择集提供 |

### 3.5.2 `Sketch/coincident` 重合

#### Onshape 语义

- 使两个或多个实体重合，包括草图实体与平面。
- 可用位置：`Sketch`、`Drawing`；快捷键 `i`。
- 每选一对实体就建立一对重合；开启约束后连续选择，直到关闭工具。
- 约束作用于实体的**无限底层几何**（例如两条线段的底层直线）。

#### 输入选择

- 两个或多个草图实体/点/线/圆/弧，或草图实体 + 平面。
- 成对建立约束。

#### 参数与选项

| 项 | 说明 |
|---|---|
| 实体集 | ≥2；每对建立重合 |
| 平面 | 可与草图实体重合 |
| 连续选择 | 工具开启期间持续建立 |

#### 目标接口

Onshape 没有 skCoincident 这个函数；重合是 `skConstraint` 的一个 `constraintType`。本条款不新增接口，直接使用 3.5.1 的 `skConstraint`：

```ts
skConstraint(sketch, constraintId, {
  constraintType: "coincident",
})
// refs 是引用集上下文，按对传入：
// [[entityA, entityB], [entityC, planeP], ...]
```

- `length` / `angle` 对重合不适用。
- `refs` 用成对数组表达“哪两个实体成对”，避免多选顺序歧义；它不是 FsDoc `definition` map 字段。
- `driven` 是本文扩展，Onshape 有从动尺寸，但不直接对应。
- Onshape UI 的多选“每对实体”具体配对规则（相邻/全组合）未在页面写死，标 `needs-review`，需 live 确认。
- 平面引用必须是 `PlaneRef`，不能用草图内实体 id 冒充。

#### 验收

- 正常：两点重合、点在线上、点在圆/弧上。
- 边界：3 个点连续重合；点 + 平面。
- 失败：arc+arc 直接重合（端点配对歧义）；悬空引用。
- 对拍：Onshape 多选重合后的求解状态。

#### 来源

`https://cad.onshape.com/help/Content/Sketch/coincident.htm`（原文：two or more entities，including a sketch entity and a plane；infinite underlying geometry）

### 3.5.3 手动约束

> 下表每一行即对应一个 `Sketch/<constraint>` 接口；目标接口统一为 3.5.1 的 `skConstraint` + `constraintType`。Coincident 另有 3.5.2 专条。

| 接口 ID | 约束 | Onshape 语义 | 输入 | value |
|---|---|---|---|---|
| `Sketch/coincident` | Coincident | 两个或多个实体重合，包括草图实体与平面 | ≥2；成对 | 无 |
| `Sketch/concentric` | Concentric | 圆/弧共享圆心 | 2 圆/弧 | 无 |
| `Sketch/curvature` | Curvature | 样条/圆锥与相邻几何 G2 连续 | 2 曲线 | 无 |
| `Sketch/equal` | Equal | 线等长或弧/圆等半径 | 2 线 或 2 圆/弧 | 无 |
| `Sketch/fix` | Fix | 固定草图实体 | 1 实体 | 无 |
| `Sketch/flow` | Flow | G3 流连续；至少一条为有足够控制点的样条/圆锥 | 2 曲线 | 无 |
| `Sketch/horizontal` | Horizontal | 线水平或点集水平 | 1 线 或 2 点 | 无 |
| `Sketch/midpoint` | Midpoint | 点在线/弧中点 | 点+线/弧；或 3 点 | 无 |
| `Sketch/normal` | Normal | 线与曲线、或曲线与平面法向 | 2 实体/平面 | 无 |
| `Sketch/parallel` | Parallel | 两条或多条线平行 | ≥2 线 | 无 |
| `Sketch/perpendicular` | Perpendicular | 两线垂直 | 2 线 | 无 |
| `Sketch/pierce` | Pierce | 草图点/曲线与“草图平面和外部曲线交点”重合 | 点/曲线 + 外部曲线 | 无 |
| `Sketch/symmetric` | Symmetric | 两同型实体关于线/平面/边对称 | 2 实体 + 轴 | 无 |
| `Sketch/tangent` | Tangent | 两曲线相切，或曲线与平面相切 | 2 实体/平面 | 无 |
| `Sketch/vertical` | Vertical | 线竖直或点集竖直 | 1 线 或 2 点 | 无 |
| `Sketch/dimension` | Dimension | 水平/垂直/最短距离/角度/直径/半径/弧长/样条点距/草图-平面/中心线 | 1–2 实体/平面 | 有 |

### 3.5.4 自动约束

Onshape 在绘制时自动推断并产生约束（水平/垂直/中点/平行/重合等），以及自动生成的 Quadrant / Use / Intersection。

| 项 |
|---|
| Automatic Inferencing |
| Quadrant |
| Use |
| Intersection |

### 3.5.5 来源

`https://cad.onshape.com/help/Content/Sketch/` 下各约束页；`working_with_constraints.htm`、`automatic_inferencing.htm`。

---

## 3.6 S2 草图工具（上，P2.1）

> 说明：同一语义的变体页合并；目标状态是接口状态，不是 UI 完成度。

| 工具 | Onshape 语义/选项 | 目标接口要点 |
|---|---|---|
| Rectangle (`Sketch/rectangle`) | Corner / Center point / **Aligned Rectangle** 三种矩形；即时长宽；ALT 正方形 | 一个 `skRectangle`，`mode` 三值 |
| Ellipse | 圆心 + 主轴半径 + 次轴半径；即时主轴/次轴直径 | `skEllipse { center, majorRadius, minorRadius, majorAxis? }` |
| Elliptical Arc | 临时构造椭圆，再定起止点；构造椭圆自动删除 | `skEllipticalArc { center, majorAxis, majorRadius, minorRadius, startParameter, endParameter }` |
| Conic | 起点/终点/控制点 + rho；rho>0.5 双曲、=0.5 抛物、<0.5 椭圆 | `ConicTarget { start, end, control, rho }` |
| Polygon (`Sketch/polygon`) | Inscribed / **Circumscribed Polygon**；边数 3–50；构造圆 | `skRegularPolygon { center, firstVertex, sides }` |
| Bezier | 沿控制多边形；最大次数 15；不可闭合；修剪/分割保留次数 | `skBezier { points, construction? }` |
| Text | ≤250 字符；字体/粗体/斜体/翻转；可转表达式；不可在草图内阵列/镜像 | `skText { text, fontName, firstCorner, secondCorner }` |
| Midpoint Line | 以中点为起点对称画线；移动端仅查看/编辑 | `LineTarget { creationMode:"midpoint" }` |
| Spline Point (`Sketch/spline_control_point`) | 在样条/Bezier 控制多边形上增加控制点 | `SplineTarget.points` 追加 |
| Construction | 新建构造几何或把已有实体切换为构造；q 键 | 实体 `construction` 标记 |

来源：`https://cad.onshape.com/help/Content/Sketch/{corner_rectangle,center_point_rectangle,aligned_rectangle,ellipse,elliptical_arc,conic,inscribed_polygon,circumscribed_polygon,bezier,text,midpoint_line,spline_control_point,construction}.htm`

### 3.6.1 `Sketch/rectangle` 矩形

#### Onshape 语义

三种创建模式：Corner（对角两点）、Center point（中心+角点）、Aligned（基线+垂直距离）；可即时输入长/宽，ALT 约束为正方形。

#### 目标接口

```ts
type skRectangle =
  // FsDoc skRectangle definition map
  | { mode: "corner"; firstCorner: SketchPointRef; secondCorner: SketchPointRef; length?: NumericInput; width?: NumericInput; square?: boolean; construction?: boolean }
  // UI-only：中心+角点；firstCorner 由中心与 secondCorner 推导
  | { mode: "centerPoint"; center: SketchPointRef; secondCorner: SketchPointRef; length?: NumericInput; width?: NumericInput; square?: boolean; construction?: boolean }
  // UI-only：基线+垂直距离；firstCorner/secondCorner 为基线两端
  | { mode: "aligned"; firstCorner: SketchPointRef; secondCorner: SketchPointRef; distance: NumericInput; length?: NumericInput; width?: NumericInput; square?: boolean; construction?: boolean };
```

#### 字段对齐（FsDoc `skRectangle` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `firstCorner` | FsDoc | `Vector` | 必填 | `firstCorner` | Corner/Aligned 的第一点；Center point 模式由 `center` + `secondCorner` 推导 |
| `secondCorner` | FsDoc | `Vector` | 必填 | `secondCorner` | Corner 的对角点；Center point 的角点；Aligned 的第二点 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造矩形 |
| — | UI `mode` | — | 必填 | `mode` | `ui-only`；corner / centerPoint / aligned |
| — | UI Center point | — | `centerPoint` 必填 | `center` | `ui-only` |
| — | UI Aligned distance | — | `aligned` 必填 | `distance` | `ui-only` |
| — | UI 即时长/宽/Square | — | 可选 | `length`、`width`、`square` | `ui-only`；ALT 正方形 |

> FsDoc `skRectangle` 只描述“四段线、正确约束”的角矩形；Center point / Aligned 是 UI 构造方式，最终仍生成同样的四段线与约束。

#### 验收

- 正常：三种模式；即时长/宽；ALT 正方形。
- 失败：角点重合；aligned 缺垂直距离；边退化。

#### 来源

`corner_rectangle.htm`、`center_point_rectangle.htm`、`aligned_rectangle.htm`

### 3.6.2 `Sketch/ellipse` 椭圆

#### Onshape 语义

圆心 + 主轴半径 + 次轴半径；即时主/次轴直径；长短轴由绘制大小决定。

#### 目标接口

```ts
interface skEllipse {
  // ---- FsDoc skEllipse definition map ----
  center: SketchPointRef;
  majorRadius: NumericInput;
  minorRadius: NumericInput;
  majorAxis?: Vector;        // 主轴方向（unitless 2D）
  construction?: boolean;
}
```

#### 字段对齐（FsDoc `skEllipse` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `center` | FsDoc | `Vector` | 必填 | `center` | 圆心 |
| `majorRadius` | FsDoc | `ValueWithUnits` | 必填 | `majorRadius` | 原 `primaryRadius` 改名 |
| `minorRadius` | FsDoc | `ValueWithUnits` | 必填 | `minorRadius` | 原 `secondaryRadius` 改名 |
| `majorAxis` | FsDoc | `Vector` | 可选 | `majorAxis` | 主轴方向；原 `rotation` 改为方向向量 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造椭圆 |
| `centerId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 圆心 id，不属于 definition map |

#### 验收

- 正常：主/次轴绘制；即时直径；主轴旋转。
- 失败：半径 ≤0；主/次轴重合（退化为圆，可用圆工具）。

#### 来源

`ellipse.htm`

### 3.6.3 `Sketch/elliptical-arc` 椭圆弧

#### Onshape 语义

先放临时构造椭圆，再在构造椭圆边上定起止点；构造椭圆创建后删除；可吸附轴/象限点。

#### 目标接口

```ts
interface skEllipticalArc {
  // ---- FsDoc skEllipticalArc definition map ----
  center: SketchPointRef;
  majorAxis: Vector;
  minorRadius: NumericInput;
  majorRadius: NumericInput;
  startParameter: number;    // 0..1；0 = 主轴，0.25 = 次轴
  endParameter: number;
  construction?: boolean;

  // ---- UI/REST only ----
  startPoint?: SketchPointRef;  // UI 在构造椭圆边上点选起止点，最终换算为参数
  endPoint?: SketchPointRef;
}
```

#### 字段对齐（FsDoc `skEllipticalArc` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `center` | FsDoc | `Vector` | 必填 | `center` | 椭圆中心 |
| `majorAxis` | FsDoc | `Vector` | 必填 | `majorAxis` | 主轴方向 |
| `minorRadius` | FsDoc | `ValueWithUnits` | 必填 | `minorRadius` | 次轴半径 |
| `majorRadius` | FsDoc | `ValueWithUnits` | 必填 | `majorRadius` | 主轴半径；不要求大于次轴 |
| `startParameter` | FsDoc | `number` | 必填 | `startParameter` | 起点参数 |
| `endParameter` | FsDoc | `number` | 必填 | `endParameter` | 终点参数 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造弧 |
| `startId` / `endId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 端点 id，不属于 definition map |
| — | UI 起止点 | — | 必填 | `startPoint`、`endPoint` | `ui-only`；换算为 start/endParameter |

#### 验收

- 正常：起止点；轴/象限吸附；即时主/次轴直径。
- 失败：起止点相同；点不在构造椭圆上；半径非法。

#### 来源

`elliptical_arc.htm`

### 3.6.4 `Sketch/conic` 圆锥曲线

#### Onshape 语义

起点 + 终点 + 控制点 + rho 值；rho>0.5 双曲、=0.5 抛物、<0.5 椭圆。

#### UI 位置

`Sketch` 工具栏 → `3 点圆弧` 下拉菜单 → `圆锥`；与 `相切圆弧`、`圆心圆弧`、`椭圆弧` 同组。

#### 目标接口

```ts
interface ConicTarget {
  start: SketchPointRef;
  end: SketchPointRef;
  control: SketchPointRef;
  rho: NumericInput;   // 0..1
  construction?: boolean;
}
```

#### 验收

- 正常：rho <0.5 / =0.5 / >0.5；即时 rho 输入。
- 失败：rho 越界；控制点与起终点共线/重合。

#### 来源

`conic.htm`

### 3.6.5 `Sketch/polygon` 多边形

#### Onshape 语义

Inscribed（构造圆外）/ Circumscribed（构造圆内）；边数 3–50；构造圆自动带 construction 标记。

#### 目标接口

```ts
interface skRegularPolygon {
  // ---- FsDoc skRegularPolygon definition map ----
  center: SketchPointRef;
  firstVertex: SketchPointRef;   // 到中心的距离决定半径
  sides: number;                 // ≥3 的整数
  construction?: boolean;

  // ---- UI/REST only ----
  mode?: "inscribed" | "circumscribed";
  diameter?: NumericInput;
  constructionCircle?: true;
}
```

#### 字段对齐（FsDoc `skRegularPolygon` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `center` | FsDoc | `Vector` | 必填 | `center` | 多边形中心 |
| `firstVertex` | FsDoc | `Vector` | 必填 | `firstVertex` | 原 `circumferencePoint` 改名；到中心距离决定半径 |
| `sides` | FsDoc | `number` | 必填 | `sides` | ≥3 的整数 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造多边形 |
| — | UI 模式/直径/构造圆 | — | 可选 | `mode`、`diameter`、`constructionCircle` | `ui-only`；FsDoc 多边形是未约束几何，UI 构造圆是额外行为 |

#### 验收

- 正常：两种模式；边数 3/50；即时直径；拖拽调整边数。
- 失败：边数越界；半径 ≤0；中心/圆周点重合。

#### 来源

`inscribed_polygon.htm`、`circumscribed_polygon.htm`

### 3.6.6 `Sketch/bezier` Bezier

#### Onshape 语义

沿控制多边形生成 Bezier；点击起点/逐点/双击结束；控制点可拖动、可标注/约束；修剪/分割保留次数与控制点；不可闭合；最大次数 15。

#### 目标接口

```ts
// Onshape: skBezier(sketch: Sketch, bezierId: string, value: { points, construction? }): map
interface skBezier {
  points: Vector[];
  construction?: boolean;
}
```

#### 字段对齐（FsDoc `skBezier` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc | `array` | 必填 | `points` | 控制点数组；次数由点数决定 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造 Bezier |

#### 验收

- 正常：控制多边形点序列；修剪/分割。
- 边界：次数由 UI 控制（最大 15）；不可闭合。
- 失败：点数不足；闭合请求。

#### 来源

`bezier.htm`

### 3.6.7 `Sketch/text` 文本

#### Onshape 语义

最多 250 字符；拖框确定位置与首行高度；默认下边水平约束；字体/粗体/斜体/双向翻转；可转表达式，使用 string/length/angle/number 变量。

#### 目标接口

```ts
interface skText {
  // ---- FsDoc skText definition map ----
  text: string;                 // ≤250；可含 \n
  fontName?: string;            // 含 .ttf/.otf；-Regular/-Bold/-Italic/-BoldItalic
  construction?: boolean;
  firstCorner?: SketchPointRef; // 文本框一角
  secondCorner?: SketchPointRef;
  mirrorHorizontal?: boolean;
  mirrorVertical?: boolean;

  // ---- UI/REST only ----
  bold?: boolean;               // 编码进 fontName
  italic?: boolean;             // 编码进 fontName
  expression?: string;
  horizontalConstraint?: true;
}
```

#### 字段对齐（FsDoc `skText` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `text` | FsDoc | `string` | 必填 | `text` | 可含换行 |
| `fontName` | FsDoc + UI 字体 | `string` | 可选 | `fontName` | 字体文件；粗/斜体通过 `-Bold`/`-Italic` 编码 |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | 构造文本 |
| `firstCorner` | FsDoc + UI 文本框 | `Vector` | 可选 | `firstCorner` | 原 `box.origin` 改为矩形角点 |
| `secondCorner` | FsDoc | `Vector` | 可选 | `secondCorner` | 文本框另一角 |
| `mirrorHorizontal` | FsDoc | `boolean` | 可选 | `mirrorHorizontal` | 原 `flipHorizontal` |
| `mirrorVertical` | FsDoc | `boolean` | 可选 | `mirrorVertical` | 原 `flipVertical` |
| `textId` | FsDoc 返回字段 | — | 可选 | —（上下文） | 文本 id，不属于 definition map |
| — | UI 粗体/斜体/表达式/水平约束 | — | 可选 | `bold`、`italic`、`expression`、`horizontalConstraint` | `ui-only` |

#### 验收

- 正常：文本输入；字体/粗斜体；双向翻转；表达式变量；拉伸/标注/约束。
- 失败：>250 字符；字体不支持语言；框退化。

#### 来源

`text.htm`

### 3.6.8 `Sketch/midpoint_line` 中点线

#### Onshape 语义

以中点为起点对称画线；移动端仅查看/编辑桌面创建的 Midpoint line。

#### 目标接口

```ts
interface MidpointLineTarget {
  center: SketchPointRef;
  direction: DirectionRef;
  length: NumericInput;
  construction?: boolean;
}
```

#### 验收

- 正常：中点+方向+长度；桌面创建；移动端只读。
- 失败：长度 ≤0；方向无效。

#### 来源

`midpoint_line.htm`

### 3.6.9 `Sketch/spline_control_point` 样条控制点

#### Onshape 语义

在样条或 Bezier 控制多边形上增加控制点；控制点属于样条定义。

#### 目标接口

```ts
interface SplineControlPointTarget {
  spline: SketchRef;       // spline/bezier 实体
  position: SketchPointRef;
  insertionIndex?: number;
}
```

#### 验收

- 正常：样条加点；Bezier 加点；按位置插入。
- 失败：目标不是样条/Bezier；位置无效。

#### 来源

`spline_control_point.htm`

### 3.6.10 `Sketch/construction` 构造几何

#### Onshape 语义

新建构造几何，或把已有实体切换为构造；构造几何不参与特征创建；`q` 键切换。

#### 目标接口

```ts
interface ConstructionTarget {
  entities: SketchRef[];
  construction: boolean;
}
```

#### 验收

- 正常：新建构造实体；已有实体切换；`q` 切换。
- 失败：实体不存在；引用悬空。

#### 来源

`construction.htm`

---

## 3.7 S2 草图工具（下，P2.2）

| 工具 | Onshape 语义/选项 | 目标接口要点 |
|---|---|---|
| Trim | 修剪到首个交点/边界；无交点整条删除；m | `TrimTarget { targets, boundary? }` |
| Extend | 线/弧延伸到首个交点/边界；x | `ExtendTarget { targets, boundary? }` |
| Sketch Split | 拆分开放/闭合曲线；开放≥1 点，闭合≥2 点 | `opSplitPart { entity, points }` |
| Offset | 偏移曲线/环；负距离反向；o | `OffsetTarget { entities, distance, direction }` |
| Slot | 围绕选中曲线生成槽；直径控制槽宽；多曲线共享尺寸 | `SlotTarget { seeds, width, mode }` |
| Sketch Fillet | 点/两曲线圆角；Shift+f；留下虚拟尖点与半径尺寸 | `SketchFilletTarget { entities, radius }` |
| Sketch Chamfer | 顶点/两边缘倒角；默认 45°；两个距离字段 | `SketchChamferTarget { entities, distances }` |
| Sketch Mirror | 关于草图线/平面/零件面/边镜像 | `SketchMirrorTarget { entities, axis }` |
| Sketch Linear Pattern (`Sketch/pattern`) | 一/两个方向；数量/间距/角度；超 10 实例只预览前 10 | `SketchLinearPatternTarget { kind:"linear", directions[] }` |
| Sketch Circular Pattern (`Sketch/pattern`) | 绕轴/Mate connector；默认 360°；可张开 | `SketchCircularPatternTarget { kind:"circular", center, angle, count }` |
| Transform Sketch | 三轴操纵器平移/旋转/缩放；Enter 提交，Esc 取消 | `SketchTransformTarget { entities, translation, rotation, scale }` |
| Use | 投影边/轮廓边到当前草图；silhouette 需悬停面 | `UseTarget { source, projectionKind }` |
| Intersection | 曲面/面与草图平面的交线；随几何更新 | `IntersectionTarget { source }` |
| Construction | 构造几何切换 | 实体 `construction` 标记 |
| Insert DXF or DWG | 选单位、Use file origin position；首次标注自动缩放 | `InsertDxfTarget { document, units, origin }` |
| Insert Image | PNG/JPEG/GIF/BMP；默认下边水平；首尺寸缩图 | `skImage { blobInfo, firstCorner, secondCorner }` |
| Wrap | 草图包覆到面/曲线 | `SketchWrapTarget { tools, target, angle? }` |

来源：`https://cad.onshape.com/help/Content/Sketch/{trim,extend,sketch_split,offset,slot,sketch_mirror,sketch_linear_pattern,sketch_circular_pattern,sketch_transform,use,intersection,construction,insert_dwg_or_dxf,insert_image,wrap,sketch_chamfer,sketch_fillet}.htm`

### 3.7.1 `Sketch/trim` 修剪

#### Onshape 语义

把曲线修剪到第一个交点或边界；无交点/边界则整条删除；可拖过多条实体；可删除孤立点；Bezier 修剪保留次数/控制点。

#### 目标接口

```ts
interface TrimTarget {
  targets: SketchRef[];
  boundary?: SketchRef | EdgeRef;
  deleteIsolatedPoints?: boolean;
}
```

#### 验收

- 正常：修剪到交点；无交点整条删除；拖过多条；Bezier 保留次数。
- 失败：目标不是曲线；边界无效。

#### 来源

`trim.htm`

### 3.7.2 `Sketch/extend` 延伸

#### Onshape 语义

把线/弧延伸到第一个交点或边界；无边界时止于释放点；弧可双击/拖拽自动补全。

#### 目标接口

```ts
interface ExtendTarget {
  target: SketchRef;
  to?: SketchRef | EdgeRef | SketchPointRef;
  autoComplete?: boolean;
}
```

#### 验收

- 正常：延伸到边界；无边界止于释放点；弧自动补全。
- 失败：目标不是线/弧；边界无效。

#### 来源

`extend.htm`

### 3.7.3 `Sketch/sketch_split` 分割

#### Onshape 语义

把开放/闭合草图曲线拆成多段；开放曲线需 ≥1 点，闭合曲线需 ≥2 点；Bezier 分割后两段次数/控制点相同。

#### 目标接口

```ts
interface SketchSplitTarget {
  target: SketchRef;
  points: SketchPointRef[];
}
```

#### 验收

- 正常：开放曲线 1 点；闭合曲线 2 点；Bezier 分割。
- 失败：点数不足；点不在曲线上。

#### 来源

`sketch_split.htm`

### 3.7.4 `Sketch/offset` 偏移

#### Onshape 语义

按距离和方向偏移曲线/环；负距离反向；回车后可继续点其它曲线做等距偏移。

#### 目标接口

```ts
interface SketchOffsetTarget {
  curves: SketchRef[];
  distance: NumericInput;
  direction?: "left" | "right";
  continueEqualDistance?: boolean;
}
```

#### 验收

- 正常：单曲线；环；负距离反向；多曲线等距。
- 失败：曲线无效；偏移后自交/退化。

#### 来源

`offset.htm`

### 3.7.5 `Sketch/slot` 槽

#### Onshape 语义

围绕选中草图曲线（线/弧/样条/链/闭合轮廓）生成槽；直径尺寸控制槽宽；多曲线可共享/链接尺寸。

> 尺寸语义（2026-12-03 已裁决）：链选多个草图曲线时，槽尺寸**链接**；编辑任一尺寸会更新所有槽。“unlinked” 指源曲线不构成链，不指尺寸。证据：Onshape Help `slot.htm` 图片 alt “links the dimensions of the slots”，以及四个槽共用单个 Ø0.25 尺寸的示例图；见 `docs/reference/onshape/live-evidence/conflict-adjudication-2026-12-03/slot-dimension-link.json`。  
> UI 采集结论：Slot 是直接操作工具，没有 `[data-parameter-id]` 参数对话框；宽度由槽尺寸标注控制，需在草图内预选曲线。

#### 目标接口

```ts
interface SketchSlotTarget {
  curves: SketchRef[];
  width: NumericInput;
  linkDimensions?: boolean;
  chainSelection?: boolean;
}
```

#### 验收

- 正常：线/弧/样条/闭合轮廓；链选；多曲线共享尺寸。
- 失败：曲线无效；槽宽 ≤0；链不连续。

#### 来源

`slot.htm`

### 3.7.6 `Sketch/sketch_mirror` 草图镜像

#### Onshape 语义

关于草图线、平面、零件面或边镜像草图实体；可先选实体后点工具，或先点工具再选。

#### 目标接口

```ts
interface SketchMirrorTarget {
  entities: SketchRef[];
  axis: SketchRef | PlaneRef | FaceRef | EdgeRef;
}
```

#### 验收

- 正常：线/平面/面/边作轴；预选/后选两种流程。
- 失败：轴无效；实体无效。

#### 来源

`sketch_mirror.htm`

### 3.7.7 `Sketch/pattern` 线性草图阵列

#### Onshape 语义

沿一或两个方向线性阵列草图实体；编辑数量/间距/角度；超 10 个实例只预览前 10。

#### 目标接口

```ts
interface SketchLinearPatternTarget {
  entities: SketchRef[];
  directions: Array<{ direction: DirectionRef; distance: NumericInput; count: number; angle?: NumericInput }>;
  skipInstances?: number[];
}
```

#### 验收

- 正常：单方向；两方向；角度；编辑数量/间距；删除实例。
- 失败：方向无效；count < 1；间距 ≤0。

#### 来源

`sketch_linear_pattern.htm`

### 3.7.8 `Sketch/pattern` 圆周草图阵列

#### Onshape 语义

绕轴或 Mate connector 圆周阵列；默认闭合 360°；可拖动张开；初始绕原点但不约束于原点。

#### 目标接口

```ts
interface SketchCircularPatternTarget {
  entities: SketchRef[];
  axis: AxisRef;
  angle: NumericInput;      // 默认 360
  count: number;
  equalSpacing?: boolean;
  skipInstances?: number[];
}
```

#### 验收

- 正常：闭合 360°；张开角度；绕轴/Mate connector；编辑数量/角度。
- 失败：轴无效；count < 1；角度越界。

#### 来源

`sketch_circular_pattern.htm`

### 3.7.9 `Sketch/sketch_transform` 变换草图

#### Onshape 语义

用三轴操纵器平移/旋转/缩放草图及图像/文本/DWG/DXF；球点吸附；Enter/点空白提交，Esc 取消；90°/270° 旋转交换水平/垂直约束。

#### 目标接口

```ts
interface SketchTransformTarget {
  entities: SketchRef[];
  translation?: { x: NumericInput; y: NumericInput };
  rotation?: { angle: NumericInput; snapPoint?: SketchPointRef };
  scale?: NumericInput;
  scaleAbout?: SketchPointRef;
}
```

#### 验收

- 正常：平移；旋转 + 角度；缩放；球点吸附；图像/文本/DXF 变换。
- 边界：90°/270° 约束交换；无旋转/180° 保持约束。
- 失败：实体无效；缩放 ≤0。

#### 来源

`sketch_transform.htm`

### 3.7.10 `Sketch/use` Use

#### Onshape 语义

把零件/草图的边或可追踪轮廓边投影到当前草图平面；silhouette 无预选、需悬停面；投影随几何更新。

#### 目标接口

```ts
interface UseTarget {
  source: SketchRef | EdgeRef | FaceRef;
  kind: "edge" | "silhouette";
  selectAllOnFace?: boolean;
}
```

#### 验收

- 正常：边投影；轮廓边投影；面选全部轮廓边；随几何更新。
- 失败：不可追踪轮廓边；投影自交；源几何类型变化。

#### 来源

`use.htm`

### 3.7.11 `Sketch/intersection` 交线

#### Onshape 语义

把曲面/面与当前草图平面的交线投影到草图；随几何更新；交点处由 Intersection/Pierce 约束固定。

#### 目标接口

```ts
interface IntersectionTarget {
  source: SurfaceRef | FaceRef;
}
```

#### 验收

- 正常：曲面交线；面交线；随几何更新。
- 失败：无交线；源无效。

#### 来源

`intersection.htm`

### 3.7.12 `Sketch/insert_dwg_or_dxf` 插入 DXF/DWG

#### Onshape 语义

把已导入文档的 DXF/DWG 作为草图实体插入；选单位；可选 Use file origin position；首次标注自动缩放；Insert 进 Undo 栈。

#### 目标接口

```ts
interface InsertDxfTarget {
  documentId: string;
  fileId: string;
  units: string;
  useFileOrigin?: boolean;
}
```

#### 验收

- 正常：当前文档/其它文档/Import；单位选择；文件原点；首次标注缩放。
- 失败：文件未导入；单位缺失；文件格式/完整性错误。

#### 来源

`insert_dwg_or_dxf.htm`

### 3.7.13 `Sketch/insert_image` 插入图片

#### Onshape 语义

把 PNG/JPEG/GIF/BMP 作为草图底图；默认下边水平约束；保持纵横比；首尺寸缩图；可旋转（先删水平约束）。

#### 目标接口

```ts
interface skImage {
  // ---- FsDoc skImage definition map ----
  blobInfo: { source: "currentDocument" | "otherDocument" | "imageLibrary"; documentId?: string; fileId?: string };
  firstCorner: SketchPointRef;
  secondCorner: SketchPointRef;

  // ---- 上下文 / UI-only ----
  imageId?: string;             // FsDoc 返回字段（输出/引用 id）
  maintainAspectRatio?: true;
  horizontalConstraint?: true;
}
```

#### 字段对齐（FsDoc `skImage` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `blobInfo` | FsDoc | `map` | 必填 | `blobInfo` | 图片来源；吸收原 `documentId` 语义 |
| `firstCorner` | FsDoc | `Vector` | 必填 | `firstCorner` | 图片矩形一角 |
| `secondCorner` | FsDoc | `Vector` | 必填 | `secondCorner` | 图片矩形另一角 |
| `imageId` | FsDoc 返回字段 | — | 输出 | `imageId` | 创建后返回的图片 id |
| — | UI 保持纵横比/水平约束 | — | 可选 | `maintainAspectRatio`、`horizontalConstraint` | `ui-only` |

#### 验收

- 正常：当前文档/其它文档/图片库；拖放定位；保持纵横比；首尺寸缩放；旋转。
- 失败：不支持的格式；图片缺失。

#### 来源

`insert_image.htm`

### 3.7.14 `Sketch/wrap` 包覆

#### Onshape 语义

把曲面/草图实体包覆到圆柱或圆锥；仅支持圆柱/圆锥；可调整 Angle/U shift/V shift；可生成实体/曲面。

#### 目标接口

```ts
interface SketchWrapTarget {
  tools: Array<SketchRegionRef | FaceRef>;
  target: FaceRef;          // 圆柱/圆锥
  angle?: NumericInput;
  uShift?: NumericInput;
  vShift?: NumericInput;
  result?: { kind: "surface" } | { kind: "solid"; operation: "new" | "add" | "remove" | "intersect"; thickness: NumericInput; trimToTarget?: boolean; anchorPoints?: PointRef; mergeScope?: BodyRef[] | "all" };
}
```

#### 验收

- 正常：圆柱包覆；圆锥包覆；Angle/U/V shift；实体 New/Add/Remove/Intersect；Trim to target；Anchor points。
- 失败：目标不是圆柱/圆锥；工具无效；包覆后自交。

#### 来源

`wrap.htm`

### 3.7.15 `Sketch/sketch_chamfer` 草图倒角

#### Onshape 语义

在草图内按距边距离打断尖角；可选一个顶点或两条边，默认角度 45°，可输入两个距离。

#### 可用位置

`Sketch`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 一个顶点，或两条边 | `entities` |
| 距离 | 两个距离字段 | `distances` |
| 角度 | 默认 45° | `angle` |

#### 目标接口

```ts
interface SketchChamferTarget {
  entities: Array<SketchRef | VertexRef>;   // 两条边或一个顶点
  distances: [NumericInput, NumericInput];  // 两个距离
  angle?: NumericInput;                     // 默认 45°
}
```

#### 验收

- 正常：两条边倒角；顶点倒角；两个距离不同；多选同尺寸。
- 边界：倒角过大时 UI 显示红色；拖拽操纵器调整。
- 失败：选择无效；倒角几何无法生成。

#### 来源

`sketch_chamfer.htm`

### 3.7.16 `Sketch/sketch_fillet` 草图圆角

#### Onshape 语义

在草图内沿一个或多个线、弧、样条创建指定半径的圆角/圆边；Shift+f；保留虚拟尖点与半径尺寸。

#### 可用位置

`Sketch`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 一个顶点，或两条草图曲线 | `entities` |
| 半径 | 圆角半径 | `radius` |
| 连续 | 选中多个点/曲线时使用同一半径 | — |

#### 目标接口

```ts
interface SketchFilletTarget {
  entities: Array<SketchRef | VertexRef>;   // 一个顶点或两条曲线
  radius: NumericInput;
}
```

#### 验收

- 正常：两线圆角；顶点圆角；样条圆角；多选同半径。
- 边界：虚拟尖点与半径尺寸保留；半径过大时 UI 显示红色。
- 失败：选择无效；圆角几何无法生成。

#### 来源

`sketch_fillet.htm`

---

## 3.8 F1 轮廓类特征（P3.1）

| 特征 | Onshape 选项/语义 | 目标接口要点 |
|---|---|---|
| Extrude | Solid/Surface/Thin；六种端条件；Direction；Starting offset；Symmetric；Second end；Draft；Merge scope；Tolerance | `opExtrude { entities, endBound, endDepth, startBound, ... }` |
| Revolve | 草图面域绕轴；角度/全周；Solid/Surface/Thin；New/Add/Remove/Intersect；Draft? | `opRevolve { entities, axis, angleForward, angleBack }` |
| Sweep | 轮廓沿路径；可选第二轮廓/引导；Twist/Scale；Solid/Surface | `opSweep { profiles, path, profileControl }` |
| Loft | ≥2 截面；Guides；End conditions；Solid/Surface；Merge | `opLoft { profileSubqueries, guideSubqueries, derivativeInfo }` |
| Thicken | 曲面加厚成实体；厚度/方向 | `opThicken { entities, thickness1, thickness2 }` |
| Enclose | 封闭区域生成实体 | `opEnclose { entities }` |

来源：`https://cad.onshape.com/help/Content/PartStudio/{extrude,revolve,sweep,loft,thicken,enclose}.htm`

### 3.8.1 `PartStudio/extrude` 拉伸

#### Onshape 语义

给选定的面域或平面面沿直线路径加深度；创建实体/曲面/薄壁，或用 New/Add/Remove/Intersect 修改现有零件。

#### 可用位置

`Sketch`、`Part Studio`；快捷键 `Shift+e`。

#### 输入选择

- 草图闭合面域、嵌套实体、平面面。
- 草图打开时选择 Extrude Solid，Onshape **自动选中所有闭合面域**（含嵌套）。
- 记住上次 Creation type（Solid/Surface/Thin）。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`） |
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| End type | Blind / Up to next / Up to face / Up to part / Up to vertex / Through all | `endBound` |
| Depth | 数值 + Tolerance options | `endDepth`、`tolerance` |
| Direction | 法向/轴/Mate connector | `direction` |
| Starting offset | Blind / Entity（面/零件/Mate connector） | `startBound`、`startDepth`、`startBoundEntity`、`startTranslationalOffset` |
| Symmetric | 仅 Blind / Through all | `symmetric`（`ui-only`） |
| Second end position | 相同终止条件 + 独立深度 + draft | `startBound` 组 + `draft` |
| Draft | 草图平面为中性面；角度；反向 | `draft`（`ui-only`） |
| Merge scope | 合并范围 | `mergeScope`（`ui-only`） |
| 选择 | 面域/面；自动全选闭合面域 | `entities` |

#### 目标接口

```ts
interface opExtrude {
  // ---- FsDoc opExtrude definition map ----
  entities: Array<SketchRegionRef | PlanarFaceRef>;
  direction?: { kind: "normal" } | { kind: "axis"; axis: AxisRef } | { kind: "mateConnector"; ref: MateConnectorRef };
  endBound: "blind" | "upToNext" | "upToSurface" | "upToBody" | "upToVertex" | "throughAll";
  endDepth?: number;                       // endBound=blind 必填
  endBoundEntity?: FaceRef | PartRef;      // endBound=upToSurface/upToBody 必填
  endTranslationalOffset?: number;         // 与 direction 同向；负值拉离边界面
  startBound?: "blind" | "upToNext" | "upToSurface" | "upToBody" | "throughAll";
  isStartBoundOpposite?: boolean;          // startBound=upTo* 时有效；默认 true
  startDepth?: number;                     // startBound=blind 必填
  startBoundEntity?: FaceRef | PartRef;    // startBound=upToSurface/upToBody 必填
  startTranslationalOffset?: number;       // 与 direction 反向；负值拉离边界面

  // ---- UI/REST only（FsDoc opExtrude 无对应参数）----
  creationType?: "solid" | "surface" | "thin";   // UI bodyType
  operation: "new" | "add" | "remove" | "intersect"; // UI operationType；布尔合并由 opBoolean 承担
  symmetric?: boolean;                            // UI symmetric；仅 blind / throughAll
  draft?: { angleDeg: number; reverse?: boolean }; // UI hasDraft；草图平面为中性面
  mergeScope?: BodyRef[];                          // UI mergeScope
  tolerance?: Tolerance;                           // UI tolerance；见 2.5.6
  thin?: { thickness: number; midPlane?: boolean }; // creationType=thin 时必填（`abstract`）
}
```

#### 字段对齐（FsDoc `opExtrude` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI `entities` | `Query` | 必填 | `entities` | 要拉伸的边/面；UI 文案“要拉伸的面和草图面域” |
| `direction` | FsDoc | `Vector` | 可选 | `direction` | UI 开关 `hasExtrudeDirection` |
| `endBound` | FsDoc + UI `endBound` | `BoundingType` | 必填 | `endBound` | UI：Blind / Up to next / Up to face / Up to part / Up to vertex / Through all |
| `endDepth` | FsDoc | `ValueWithUnits` | `endBound=BLIND` | `endDepth` | UI 参数名 `depth` |
| `endBoundEntity` | FsDoc | `Query` | `endBound=UP_TO_SURFACE/UP_TO_BODY` | `endBoundEntity` | UI 面/零件选择 |
| `endTranslationalOffset` | FsDoc | `ValueWithUnits` | 可选 | `endTranslationalOffset` | 与 `direction` 同向；负值拉离边界面 |
| `startBound` | FsDoc | `BoundingType` | 可选 | `startBound` | UI“起始偏移”；默认从 `entities` 起始 |
| `isStartBoundOpposite` | FsDoc | `boolean` | `startBound=UP_TO_*` 时必填 | `isStartBoundOpposite` | 默认 `true` |
| `startDepth` | FsDoc | `ValueWithUnits` | `startBound=BLIND` | `startDepth` | UI 参数名 `startOffsetDistance` |
| `startBoundEntity` | FsDoc | `Query` | `startBound=UP_TO_SURFACE/UP_TO_BODY` | `startBoundEntity` | UI 面/零件选择 |
| `startTranslationalOffset` | FsDoc | `ValueWithUnits` | 可选 | `startTranslationalOffset` | 与 `direction` 反向 |
| — | UI/REST `bodyType` | — | 必填 | `creationType` | `ui-only`；实体/曲面/薄壁 |
| — | UI/REST `operationType` | — | 必填 | `operation` | `ui-only`；FsDoc 通过 `opBoolean` 完成合并/切除 |
| — | UI/REST `symmetric` | — | 可选 | `symmetric` | `ui-only`；UI 仅 Blind / Through all |
| — | UI/REST `hasDraft` | — | 可选 | `draft` | `ui-only`；FsDoc `opExtrude` 无 draft 参数 |
| — | UI/REST `hasSecondDirection` | — | 可选 | `startBound` 组 | `ui-only`；开关第二个终止位置 |
| — | UI/REST `mergeScope` | — | 可选 | `mergeScope` | `ui-only` |
| — | UI/REST `tolerance` | — | 可选 | `tolerance` | `ui-only` |
| — | 无 | — | `creationType=thin` | `thin.thickness` | `abstract`；UI 薄壁厚度 |

> **已知差异**：UI 支持 `endBound=upToVertex`，但 FsDoc `opExtrude` 明确写明 `endBound` 不可为 `UP_TO_VERTEX`；该项保留为 UI 目标，差异待裁决。`upToFace` / `upToPart` 对齐 FsDoc 的 `UP_TO_SURFACE` / `UP_TO_BODY`。
>
> Surface/Thin 与 Result 的组合限制页面未完全写死，标 `needs-review`。

#### 验收

- 正常：Solid + Blind + New。
- 正常：Surface + Blind + New。
- 正常：Up to part；Up to face + offset；Up to vertex + offset。
- 正常：Direction 轴 / Mate connector；Starting offset Entity。
- 边界：Symmetric + Through all；Second end 独立深度 + draft。
- 失败：New + Through all；Up to next 未完全终止；无上游 Add/Remove/Intersect。
- 对拍：同一参数在 Onshape 与鲁班的体积/包围盒/面数。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/extrude.htm`（原文含 Creation type、End type、Direction、Starting offset、Symmetric、Second end position、Draft、Tolerance、Merge scope）

### 3.8.2 `PartStudio/revolve` 旋转

#### Onshape 语义

将草图面域、草图实体、平面面或曲线绕轴旋转，创建实体/曲面/薄壁，或用 New/Add/Remove/Intersect 修改现有零件。

#### 可用位置

`Sketch`、`Part Studio`。

#### 输入选择

- 可旋转对象：草图面域、草图实体、平面面、曲线。
- 轴：线性草图实体、线性边/曲线、圆柱边、圆/弧草图实体、Mate connector。
- 草图打开时 Solid 自动选中所有闭合面域。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`） |
| Result | New / Add / Remove / Intersect（Solid）；Surface 仅 New/Add | `operation`（`ui-only`） |
| End | Full revolve（默认 360°）/ Blind（角度）/ Up to next / Up to face / Up to part / Up to vertex | `fullRevolve`、`endBound`（`ui-only`） |
| Angle | Blind 角度 | `angleForward` / `angleBack` |
| Direction | Opposite direction；Symmetric（角度居中） | `oppositeDirection`、`symmetric`（`ui-only`） |
| Offset | Up to next/face/part/vertex 支持 offset；Flip offset | `endBoundEntity`、`endTranslationalOffset`（`ui-only`） |
| Second End Position | 另一端的独立端条件 | `secondEnd`（`ui-only`） |
| Thin | Thickness 1/2；Flip wall；Mid plane | `thin`（`ui-only` / `abstract`） |
| Merge | Merge scope / Merge with all | `mergeScope`（`ui-only`） |
| Tolerance | Precision/Type（Blind 角度） | `tolerance`（`ui-only`） |

#### 目标接口

```ts
interface opRevolve {
  // ---- FsDoc opRevolve definition map ----
  entities: Array<SketchRegionRef | PlanarFaceRef | SketchRef>;
  axis: { kind: "sketchLine"; ref: SketchRef } | { kind: "edge"; ref: EdgeRef } | { kind: "mateConnector"; ref: MateConnectorRef };
  angleForward?: NumericInput;   // 旋转结束角；与 angleBack 相等时即为全周
  angleBack?: NumericInput;      // 旋转起始角；可选

  // ---- UI/REST only ----
  creationType?: "solid" | "surface" | "thin";
  operation: "new" | "add" | "remove" | "intersect";
  fullRevolve?: boolean;         // 默认 true；等价于 angleForward == angleBack
  endBound?: "blind" | "upToNext" | "upToSurface" | "upToBody" | "upToVertex";
  symmetric?: boolean;
  oppositeDirection?: boolean;
  endBoundEntity?: FaceRef | PartRef | VertexRef;
  endTranslationalOffset?: { value: NumericInput; flip?: boolean };
  secondEnd?: {
    endBound: NonNullable<opRevolve["endBound"]>;
    angle?: NumericInput;
    endBoundEntity?: opRevolve["endBoundEntity"];
    endTranslationalOffset?: opRevolve["endTranslationalOffset"];
  };
  thin?: { thickness1: NumericInput; thickness2?: NumericInput; flipWall?: boolean; midPlane?: boolean };
  mergeScope?: BodyRef[] | "all";
  tolerance?: Tolerance;
}
```

#### 字段对齐（FsDoc `opRevolve` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI | `Query` | 必填 | `entities` | 边/面/草图曲线 |
| `axis` | FsDoc + UI | `Line` | 必填 | `axis` | UI 可选草图线/边/Mate connector |
| `angleForward` | FsDoc | `ValueWithUnits` | 必填 | `angleForward` | 归一化到 `[0, 2π)`；UI Blind 角度/全周 |
| `angleBack` | FsDoc | `ValueWithUnits` | 可选 | `angleBack` | 与 `angleForward` 相等即全周；UI 对称/第二端的近似 |
| — | UI/REST `bodyType` | — | 必填 | `creationType` | `ui-only` |
| — | UI/REST `operationType` | — | 必填 | `operation` | `ui-only` |
| — | UI `fullRevolve` | — | 可选 | `fullRevolve` | `ui-only`；默认 360° |
| — | UI `endBound` | — | 可选 | `endBound` | `ui-only`；FsDoc 只按角度描述 |
| — | UI `oppositeDirection` / `symmetric` | — | 可选 | 同名字段 | `ui-only` |
| — | UI 偏移/第二端/薄壁/合并/公差 | — | 可选 | 对应字段 | `ui-only`；FsDoc `opRevolve` 无对应参数 |

#### 验收

- 正常：Full revolve + New；Blind 90° + Add；Symmetric。
- 正常：Up to face + offset；Second End Position；Thin + Mid plane；Surface。
- 失败：轴无效/非线；Blind 无角度；Up to next 未完全终止；未选实体。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/revolve.htm`

---

### 3.8.3 `PartStudio/sweep` 扫掠

#### Onshape 语义

沿路径扫掠轮廓，生成实体、曲面或薄壁实体；轮廓可闭合或开放。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`） |
| Result | New / Add / Remove / Intersect（Solid）；Surface New/Add | `operation`（`ui-only`） |
| Profile | 闭合/开放草图区域、零件面、曲面；开放轮廓可生成曲面/薄壁 | `profiles` |
| Path | 一条或多条草图实体、整张草图、曲线、模型边 | `path` |
| Profile control | None / Keep profile orientation / Lock profile faces / Lock profile direction | `profileControl`、`keepProfileOrientation`、`lockFaces`、`lockDirection` |
| Twist | Turns / Angle / Pitch；Opposite direction | `twist`、`oppositeDirection`（`ui-only`） |
| Path extent | Extend to full path；轮廓在路径中间时双向扫掠 | `extendToFullPath`（`ui-only`） |
| Scale | Scale factor | `scale`（`ui-only`） |
| Thin | Thickness 1/2；Midplane | `thin`（`ui-only` / `abstract`） |
| Merge | Merge scope / Merge with all | `mergeScope`（`ui-only`） |

#### 目标接口

```ts
interface opSweep {
  // ---- FsDoc opSweep definition map ----
  profiles: SketchRegionRef | PlanarFaceRef | SurfaceRef;
  path: Array<CurveRef | SketchRef | EdgeRef>;
  keepProfileOrientation?: boolean;
  lockFaces?: FaceRef[];
  lockDirection?: DirectionRef;
  profileControl?: ProfileControlMode;

  // ---- UI/REST only ----
  creationType?: "solid" | "surface" | "thin";
  operation: "new" | "add" | "remove" | "intersect";
  twist?: { kind: "turns" | "angle" | "pitch"; value: NumericInput };
  oppositeDirection?: boolean;
  extendToFullPath?: boolean;
  scale?: NumericInput;
  thin?: { thickness1: NumericInput; thickness2?: NumericInput; midPlane?: boolean };
  mergeScope?: BodyRef[] | "all";
}

type ProfileControlMode = "none" | "keepOrientation" | "lockDirection";
```

#### 字段对齐（FsDoc `opSweep` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `profiles` | FsDoc + UI | `Query` | 必填 | `profiles` | 要扫掠的边/面 |
| `path` | FsDoc + UI | `Query` | 必填 | `path` | 路径边可任意顺序，但必须连通 |
| `keepProfileOrientation` | FsDoc | `boolean` | 可选 | `keepProfileOrientation` | 默认 false：轮廓随路径转动保持法向 |
| `lockFaces` | FsDoc | `Query` | 可选 | `lockFaces` | 轮廓对齐到这些面的法向 |
| `lockDirection` | FsDoc | `Query` | 可选 | `lockDirection` | 轮廓垂直于该方向 |
| `profileControl` | FsDoc | `ProfileControlMode` | 可选 | `profileControl` | 默认 `NONE`；枚举 `NONE/KEEP_ORIENTATION/LOCK_DIRECTION` |
| — | UI/REST `bodyType` | — | 必填 | `creationType` | `ui-only` |
| — | UI/REST `operationType` | — | 必填 | `operation` | `ui-only` |
| — | UI Twist / Path extent / Scale / Thin / Merge | — | 可选 | 对应字段 | `ui-only`；FsDoc `opSweep` 无对应参数 |

#### 验收

- 正常：闭合轮廓 Solid/Thin；开放轮廓 Surface/Thin；Path 为多段草图/模型边。
- 正常：Profile control 四种；Twist Turns/Angle/Pitch；Extend to full path；Scale；Midplane。
- 失败：无轮廓/路径；开放轮廓生成 Solid；路径与轮廓不相交；扫掠自交。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/sweep.htm`

### 3.8.4 `PartStudio/loft` 放样

#### Onshape 语义

在 ≥2 个截面之间做平滑过渡，生成实体/曲面/薄壁；可加引导线、中心路径、起止条件。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Creation type | Solid / Surface / Thin | `creationType`（`ui-only`；FsDoc `bodyType` 仅 SOLID/SURFACE） |
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| Profiles | ≥2；区域/面/边/点；按顺序选择；可 Reorder；每个截面必须单轮廓 | `profileSubqueries` |
| Start/End condition | Normal to profile / Tangent to profile / Match tangent / Match curvature / Normal direction / Tangent direction；Magnitude | `derivativeInfo`；`startCondition` / `endCondition`（`abstract`） |
| Guides | Guides and continuity；G1 连续且与每个截面边界相交；Continuity：Normal to guide / Tangent to guide / Match tangent / Match curvature | `guideSubqueries` |
| Path | 中心线路径 + Section count（中间截面数） | `spine`、`addSections`、`sectionCount` |
| Thin | Thickness；Midplane | `thin`（`ui-only` / `abstract`） |
| Merge | Merge scope / Merge with all | `mergeScope`（`ui-only`） |

#### 目标接口

```ts
interface opLoft {
  // ---- FsDoc opLoft definition map ----
  profileSubqueries: Array<SketchRegionRef | PlanarFaceRef | EdgeRef | PointRef>; // ≥2，有序
  guideSubqueries?: CurveRef[];
  connections?: Array<{ profileIndex: number; connectionEntities: Array<VertexRef | EdgeRef>; connectionEdgeParameters?: number[] }>;
  connectionsArcLengthParameterization?: boolean;
  makePeriodic?: boolean;
  bodyType?: "solid" | "surface";
  trimGuidesByProfiles?: boolean;
  trimProfiles?: boolean;
  derivativeInfo?: Array<{ profileIndex: number; [key: string]: unknown }>; // 起止形状约束
  showIsocurves?: boolean;          // 默认 false
  curveCount?: number;              // 默认 10
  loftTopology?: string;            // FsDoc LoftTopology；默认 MINIMAL
  addSections?: boolean;
  spine?: CurveRef;
  sectionCount?: number;            // addSections=true 时必填

  // ---- UI/REST only / 归一化 ----
  creationType?: "solid" | "surface" | "thin";
  operation: "new" | "add" | "remove" | "intersect";
  startCondition?: LoftCondition;   // `abstract`；落到 derivativeInfo
  endCondition?: LoftCondition;     // `abstract`；落到 derivativeInfo
  thin?: { thickness: NumericInput; midPlane?: boolean };
  mergeScope?: BodyRef[] | "all";
}

type LoftCondition =
  | { kind: "normalToProfile" }
  | { kind: "tangentToProfile" }
  | { kind: "matchTangent"; adjacentFaces?: FaceRef[] }
  | { kind: "matchCurvature"; adjacentFaces?: FaceRef[] }
  | { kind: "normalDirection"; direction: DirectionRef; magnitude?: NumericInput }
  | { kind: "tangentDirection"; direction: DirectionRef; magnitude?: NumericInput };
```

#### 字段对齐（FsDoc `opLoft` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `profileSubqueries` | FsDoc + UI Profiles | `array` | 必填 | `profileSubqueries` | 有序；实体放样需 sheet body/face/vertex |
| `guideSubqueries` | FsDoc + UI Guides | `array` | 可选 | `guideSubqueries` | 每条引导线必须与每个截面相交一次 |
| `connections` | FsDoc | `array` | 可选 | `connections` | 多截面配对 |
| `connectionsArcLengthParameterization` | FsDoc | `boolean` | 可选 | `connectionsArcLengthParameterization` | 默认 false |
| `makePeriodic` | FsDoc | `boolean` | 可选 | `makePeriodic` | 默认 false；闭合引导线自动 periodic |
| `bodyType` | FsDoc + UI Creation type | `ToolBodyType` | 可选 | `bodyType` / `creationType` | FsDoc 仅 SOLID/SURFACE；UI 另有 Thin |
| `trimGuidesByProfiles` | FsDoc | `boolean` | 可选 | `trimGuidesByProfiles` | 默认 false |
| `trimProfiles` | FsDoc | `boolean` | 可选 | `trimProfiles` | 默认 false |
| `derivativeInfo` | FsDoc | `array` | 可选 | `derivativeInfo` / `startCondition` / `endCondition` | UI 起止条件归一化为 `LoftCondition` |
| `showIsocurves` | FsDoc | `boolean` | 可选 | `showIsocurves` | 默认 false |
| `curveCount` | FsDoc | `number` | 可选 | `curveCount` | `showIsocurves=true` 时使用，默认 10 |
| `loftTopology` | FsDoc | `LoftTopology` | 可选 | `loftTopology` | 默认 MINIMAL |
| `addSections` | FsDoc | `boolean` | 可选 | `addSections` | 默认 false |
| `spine` | FsDoc | `Query` | 可选 | `spine` | 路径边 |
| `sectionCount` | FsDoc | `number` | `addSections=true` | `sectionCount` | 中间截面数 |
| — | UI/REST `operationType` | — | 必填 | `operation` | `ui-only` |
| — | UI Thin / Merge | — | 可选 | `thin`、`mergeScope` | `ui-only` |

#### 验收

- 正常：两截面 Solid；多截面；Surface/Thin；起止条件；Guides；Path + Section count。
- 边界：Reorder；Match tangent/curvature + Adjacent faces；Guide continuity。
- 失败：截面顺序错误；多轮廓截面；Guide 不连续/不与边界相交；起止条件与几何不匹配。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/loft.htm`

---

## 3.9 F1 修饰类特征（P3.2）

| 特征 | Onshape 选项/语义 | 目标接口要点 |
|---|---|---|
| Fillet | 边/面圆角；半径；Conic/Curvature/Variable/Partial/Full-round；Tangent propagation | `opFillet { entities, radius, crossSection, tangentPropagation }` |
| Face Blend | 面-面过渡；Conic/Curvature；半径/截面 | `opFaceBlend { side1, side2, blendControlType, crossSectionShape }` |
| Chamfer | 边倒角；mode 0–4；距离/角度；Tangent propagation | `opChamfer { entities, chamferType, width, angle }` |
| Draft | 面拔模；中性面；拔模方向；角度 | `opDraft { draftType, draftFaces, referenceSurface, pullVec, angle }` |
| Body Draft | 整体拔模；中性面；方向；角度 | `opBodyDraft { selectionType, bodies/faces/topEdges, partingObject, pullDirection, angle }` |
| Rib | 草图肋；厚度；拔模；合并 | `rib { profile, thickness, draft, mergeScope }` |
| Shell | 选面抽壳；厚度；移除面 | `opShell { entities, thickness }` |
| Hole | Simple/Counterbore/Countersink；Thread；Standard；Blind/Up to next/Through all；Tip angle | `opHole { holeDefinition, axes, targets }` |
| External Thread | 外螺纹；规格/长度/方向 | `externalThread { face/edge, spec, length }` |

来源：`https://cad.onshape.com/help/Content/PartStudio/{fillet,face_blend,chamfer,draft,body_draft,rib,shell,hole,external_thread}.htm`

### 3.9.1 `PartStudio/fillet` 圆角

#### Onshape 语义

对尖锐内/外边缘倒圆：支持标准等半径、Conic、Curvature、Variable、Full round、Asymmetric、Partial 等模式。

#### 可用位置

`Part Studio`。

#### 输入选择

- Edge fillet：边或面；Tangent propagation 默认开启。
- Full round：两个相对侧之间的一个或多个面。
- 可选：顶点（Variable fillet）、边上的点（Add point on edge）。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Fillet type | Edge / Full round | `type`（`ui-only`；Full round 对应 FsDoc `opFullRoundFillet`） |
| Measurement | Radius / Width；Radius 支持 Tolerance | `radius`、`width`（`ui-only`）、`tolerance`（`ui-only`） |
| Control | Distance（圆形）/ Conic（Rho 0.25/0.5/0.999）/ Curvature（Magnitude 0–0.999） | `crossSection`、`rho`、`magnitude` |
| Tangent propagation | 默认开启 | `tangentPropagation` |
| Asymmetric | Second radius；Flip asymmetric | `asymmetric`（`ui-only`） |
| Partial fillet | Start：Position（%）/ Entity（平面或 Mate connector）/ Offset；Opposite direction；Second bound（End type/position） | `partialFilletBounds`；`partial`（`abstract`） |
| Variable fillet | 顶点 + 每点值；Add point on edge（位置 + 半径）；Smooth transition | `isVariable`、`vertexSettings`、`pointOnEdgeSettings`、`smoothTransition` |
| Edge overflow | Allow edge overflow（默认开）；可保留指定边 | `allowEdgeOverflow`、`keepEdges` |
| Corners | Smooth fillet corners；可排除指定角 | `smoothCorners`、`smoothCornerExceptions` |
| Detached surface | — | `createDetachedSurface` |

#### 目标接口

```ts
interface opFillet {
  // ---- FsDoc opFillet definition map ----
  entities: EdgeRef[] | FaceRef[];
  radius?: NumericInput;                   // 半径测量时必填
  tangentPropagation?: boolean;
  crossSection?: "circular" | "conic" | "curvature"; // 默认 CIRCULAR
  rho?: number;                            // crossSection=conic，0..1
  magnitude?: number;                      // crossSection=curvature，0..1
  partialFilletBounds?: Array<{ boundaryEdge: EdgeRef; boundaryParameter: number; isFlipped?: boolean }>;
  isVariable?: boolean;
  vertexSettings?: Array<{ vertex: VertexRef; vertexRadius: NumericInput; variableMagnitude?: number }>;
  pointOnEdgeSettings?: Array<{ edge: EdgeRef; edgeParameter: number; pointOnEdgeRadius: NumericInput }>;
  smoothTransition?: boolean;              // isVariable=true 时必填
  allowEdgeOverflow?: boolean;             // 默认 true
  keepEdges?: EdgeRef[];
  smoothCorners?: boolean;                 // 默认 false
  smoothCornerExceptions?: VertexRef[];
  createDetachedSurface?: boolean;         // 默认 false

  // ---- UI/REST only / 归一化 ----
  type: "edge" | "fullRound";              // ui-only
  width?: NumericInput;                    // ui-only；FsDoc 只有 radius
  tolerance?: Tolerance;                   // ui-only
  asymmetric?: { secondRadius: NumericInput; flip?: boolean }; // ui-only
  partial?: {                              // abstract；落到 partialFilletBounds
    start: { kind: "position"; percent: number } | { kind: "entity"; ref: PlaneRef | MateConnectorRef } | { kind: "offset"; distance: NumericInput };
    opposite?: boolean;
    secondBound?: { end: ... };
  };
  variable?: {                             // abstract；落到 vertexSettings / pointOnEdgeSettings
    points: Array<{ vertex: VertexRef; value: NumericInput }>;
    smoothTransition?: boolean;
  };
}
```

#### 字段对齐（FsDoc `opFillet` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI | `Query` | 必填 | `entities` | 边或面；面圆角作用于相邻边 |
| `radius` | FsDoc | `ValueWithUnits` | 半径测量时必填 | `radius` | UI Measurement=Radius |
| `tangentPropagation` | FsDoc | `boolean` | 可选 | `tangentPropagation` | FsDoc 默认 false；UI 默认开启 |
| `crossSection` | FsDoc | `FilletCrossSection` | 可选 | `crossSection` | 默认 CIRCULAR；UI 的 Distance 即圆形截面 |
| `rho` | FsDoc | `number` | `crossSection=CONIC` | `rho` | 0..1 |
| `magnitude` | FsDoc | `number` | `crossSection=CURVATURE` | `magnitude` | 0..1 |
| `partialFilletBounds` | FsDoc | `array` | 可选 | `partialFilletBounds` | UI Partial start/second bound 的底层表达 |
| `isVariable` | FsDoc | `boolean` | 可选 | `isVariable` | 默认 false |
| `vertexSettings` | FsDoc | `array` | 可选 | `vertexSettings` | 顶点处半径/变量幅值 |
| `pointOnEdgeSettings` | FsDoc | `array` | 可选 | `pointOnEdgeSettings` | 边上点半径 |
| `smoothTransition` | FsDoc | `boolean` | `isVariable=true` | `smoothTransition` | — |
| `allowEdgeOverflow` | FsDoc | `boolean` | 可选 | `allowEdgeOverflow` | 默认 true |
| `keepEdges` | FsDoc | `Query` | 可选 | `keepEdges` | 溢出时保留的边 |
| `smoothCorners` | FsDoc | `boolean` | 可选 | `smoothCorners` | 默认 false |
| `smoothCornerExceptions` | FsDoc | `Query` | 可选 | `smoothCornerExceptions` | 不参与平滑的顶点 |
| `createDetachedSurface` | FsDoc | `boolean` | 可选 | `createDetachedSurface` | 默认 false |
| — | UI `filletType` | — | 必填 | `type` | `ui-only`；Full round 用 `opFullRoundFillet` |
| — | UI Width / Tolerance / Asymmetric | — | 可选 | `width`、`tolerance`、`asymmetric` | `ui-only` |
| — | UI Partial / Variable | — | 可选 | `partial`、`variable` | `abstract`；落到 FsDoc 边界/顶点设置 |

#### 字段对齐（FsDoc `opFullRoundFillet` definition map）

> UI 的 Fillet type = Full round 由 `opFullRoundFillet` 承担；`opFillet` 本身只覆盖 Edge fillet。

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `side1Face` | FsDoc + UI 侧 1 面 | `Query` | 必填 | `side1Face` | 过渡的一侧 |
| `side2Face` | FsDoc + UI 侧 2 面 | `Query` | 必填 | `side2Face` | 过渡的另一侧 |
| `centerFaces` | FsDoc + UI 中心面 | `Query` | 必填 | `centerFaces` | 被圆角替换的中心面 |
| `tangentPropagation` | FsDoc | `boolean` | 可选 | `tangentPropagation` | 默认 true |

#### 验收

- 正常：等半径 Edge fillet；Tangent propagation；Asymmetric；Conic（rho 0.25/0.5/0.999）；Curvature。
- 正常：Partial（Position/Entity/Offset）；Variable + Add point；Full round；Smooth corners。
- 失败：边/面无效；半径/宽度越界；Partial 起止不可达；Variable 顶点不在边上。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/fillet.htm`

### 3.9.2 `PartStudio/hole` 孔

#### Onshape 语义

在草图点、顶点、圆/弧中心、样条点或 Mate connector 处创建孔；支持 Simple / Counterbore / Countersink，及 Drilled / Clearance / Tapped / PEM 孔类型。

#### 可用位置

`Part Studio`。

#### 输入选择

- 位置：草图点、几何角点、线端点、样条点、圆心、Mate connector。
- 选择整张草图自动选中非构造点。
- Merge scope：指定要切孔的零件。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Measurement | Inch / Metric | `holeDefinition.measurement`（`ui-only`） |
| Style | Simple / Counterbore / Countersink | `holeDefinition.style`（`ui-only`） |
| Hole type | Drilled / Clearance / Tapped / PEM | `holeDefinition.holeType`（`ui-only`） |
| Drilled | Drill size；Diameter 可编辑 | `holeDefinition.drillSize` |
| Clearance | Size；Fastener fit：Close / Free / Close (ASME) / Normal (ASME) / Loose (ASME) | `holeDefinition.clearanceSize`、`fastenerFit` |
| Tapped | Cosmetic thread；Tap type：Straight tap / Straight pipe tap / Tapered pipe tap；Thread type（G/RP，pipe）；Size；Threads/inch；Fastener fit；Thread class | `holeDefinition.tapped` |
| Start plane | Start from part / Start from sketch plane / Start from selected plane | `holeDefinition.startPlane`、`startPlaneRef` |
| Termination | Through all / Blind / Up to next（可选 offset、opposite）/ Up to entity（可选 offset from tip） | `holeDefinition.endBound`、`depth`、`endRef`、`offset` |
| Tip | Tip angle style（平底/钻尖等） | `holeDefinition.tipAngleDeg` |
| Tolerance | Diameter/Depth；Counterbore/Countersink 额外容差 | `holeDefinition.tolerance` |
| 位置 | 草图点/顶点/圆心/Mate connector | `axes`、`identities` |
| 目标 | 要切孔的零件 | `targets`、`subtractFromTargets`、`keepTools` |

#### 目标接口

```ts
interface opHole {
  // ---- FsDoc opHole definition map ----
  holeDefinition: {                       // FsDoc HoleDefinition；`abstract` 归一化
    measurement: "inch" | "metric";
    style: "simple" | "counterbore" | "countersink";
    holeType: "drilled" | "clearance" | "tapped" | "pem";
    drillSize?: string;
    clearanceSize?: string;
    fastenerFit?: "close" | "free" | "closeAsme" | "normalAsme" | "looseAsme" | "none";
    tapped?: {
      tapType: "straight" | "straightPipe" | "taperedPipe";
      threadType?: "G" | "RP";
      size: string;
      threadsPerInch?: number;
      threadClass?: string;
    };
    startPlane: "part" | "sketch" | "selected";
    startPlaneRef?: PlaneRef;
    endBound: "throughAll" | "blind" | "upToNext" | "upToEntity";
    depth?: NumericInput;
    endRef?: FaceRef | PlaneRef;
    offset?: { value: NumericInput; opposite?: boolean; fromTip?: boolean };
    tipAngleDeg?: number;
    tolerance?: { diameter?: Tolerance; depth?: Tolerance; counterbore?: Tolerance; countersink?: Tolerance };
  };
  axes: Array<{ origin: SketchRef | VertexRef | MateConnectorRef; direction?: DirectionRef }>; // UI positions + 钻孔方向
  identities?: Array<FaceRef | EdgeRef | VertexRef>;
  targets?: BodyRef[];                    // UI mergeScope
  subtractFromTargets?: boolean;          // 默认 true
  targetsToExcludeFromSubtraction?: BodyRef[];
  keepTools?: boolean;                    // 默认 false
}
```

#### 字段对齐（FsDoc `opHole` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `holeDefinition` | FsDoc | `HoleDefinition` | 必填 | `holeDefinition` | `abstract` 归一化；覆盖 UI 的 Style/Hole type/Size/Start plane/Termination/Tip/Tolerance |
| `axes` | FsDoc + UI positions | `array` | 必填 | `axes` | 每个 `Line` 的原点=孔起点，方向=钻孔方向 |
| `identities` | FsDoc | `array` | 可选 | `identities` | 每轴一个查询，用于消歧 |
| `targets` | FsDoc + UI mergeScope | `Query` | 条件必填 | `targets` | 非 AXIS_POINT 孔或 `subtractFromTargets=true` 时必填 |
| `subtractFromTargets` | FsDoc | `boolean` | 可选 | `subtractFromTargets` | 默认 true |
| `targetsToExcludeFromSubtraction` | FsDoc | `Query` | 可选 | `targetsToExcludeFromSubtraction` | 仅减材时有效 |
| `keepTools` | FsDoc | `boolean` | 可选 | `keepTools` | 默认 false；减材时是否输出孔工具 |

#### 验收

- 正常：Simple + Drilled + Blind；Through all；Up to next + offset；Up to entity + from tip。
- 正常：Counterbore；Countersink；Tapped + Straight/Straight pipe/Tapered；Clearance + Fastener fit；PEM。
- 正常：Start from part / sketch plane / selected plane；Mate connector 定位。
- 失败：无孔位；盲孔无深度；Counterbore/Countersink 参数缺失；Start plane 无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/hole.htm`

### 3.9.3 `PartStudio/chamfer` 倒角

#### Onshape 语义

用斜面打断尖锐边；按距边距离和角度定义。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 边或面 | `entities` |
| Measurement | Offset（从起始边量）/ Tangent（从两邻面切线交线量） | `measurement`（`ui-only`） |
| 操作 | Equal distance / Two distances / Distance and angle | `chamferType` |
| 值 | Distance；Two distances 的第二距离；Distance and angle 的角度（默认 45°） | `width`、`width1`、`width2`、`angle` |
| 方向 | 全部翻转；Direction overrides 逐边翻转 | `oppositeDirection`、`directionOverrides`（`ui-only`） |
| Tangent propagation | 可选 | `tangentPropagation` |
| Tolerance | Precision/Type | `tolerance`（`ui-only`） |

#### 目标接口

```ts
interface opChamfer {
  // ---- FsDoc opChamfer definition map ----
  entities: EdgeRef[] | FaceRef[];
  chamferType: "equalOffsets" | "twoOffsets" | "offsetAngle";
  width?: NumericInput;      // equalOffsets / offsetAngle 必填
  width1?: NumericInput;     // twoOffsets 必填
  width2?: NumericInput;     // twoOffsets 必填
  angle?: NumericInput;      // offsetAngle 必填；默认 45°
  oppositeDirection?: boolean; // offsetAngle / twoOffsets 时指定翻转哪两条边
  tangentPropagation?: boolean; // 默认 false

  // ---- UI/REST only ----
  measurement?: "offset" | "tangent";
  directionOverrides?: Array<{ edge: EdgeRef; flip: boolean }>;
  tolerance?: Tolerance;
}
```

#### 字段对齐（FsDoc `opChamfer` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI | `Query` | 必填 | `entities` | 边或面 |
| `chamferType` | FsDoc + UI 操作 | `ChamferType` | 必填 | `chamferType` | `EQUAL_OFFSETS` / `TWO_OFFSETS` / `OFFSET_ANGLE` |
| `width` | FsDoc | `ValueWithUnits` | `EQUAL_OFFSETS` / `OFFSET_ANGLE` | `width` | UI Equal distance / Distance |
| `width1` | FsDoc | `ValueWithUnits` | `TWO_OFFSETS` | `width1` | 第一距离 |
| `width2` | FsDoc | `ValueWithUnits` | `TWO_OFFSETS` | `width2` | 第二距离 |
| `angle` | FsDoc | `ValueWithUnits` | `OFFSET_ANGLE` | `angle` | 默认 45° |
| `oppositeDirection` | FsDoc | `boolean` | `OFFSET_ANGLE` / `TWO_OFFSETS` | `oppositeDirection` | 翻转两条边 |
| `tangentPropagation` | FsDoc | `boolean` | 可选 | `tangentPropagation` | 默认 false |
| — | UI Measurement / Direction overrides / Tolerance | — | 可选 | `measurement`、`directionOverrides`、`tolerance` | `ui-only` |

#### 验收

- 正常：Equal distance；Two distances；Distance and angle；Offset/Tangent；Cylindrical chamfer。
- 边界：逐边翻转；Tangent propagation。
- 失败：无有效边；距离/角度非法；Two distances 缺第二距离。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/chamfer.htm`

### 3.9.4 `PartStudio/shell` 抽壳

#### Onshape 语义

移除选定面并把其余部分抽成等壁厚空腔；也可不移除任何面（Hollow）。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Faces to shell | 要移除的面；可为空（Hollow） | `entities` |
| Thickness | 壁厚 | `thickness` |
| Direction | 默认向内；Opposite direction 向外 | `oppositeDirection`（`ui-only`）；FsDoc 用 `thickness` 正负表达方向 |
| Hollow | 不移除面，直接抽空 | `hollow`（`ui-only`） |

#### 目标接口

```ts
interface opShell {
  // ---- FsDoc opShell definition map ----
  entities: Array<FaceRef | BodyRef>; // 要抽壳的面与要抽空的实体
  thickness: NumericInput;            // 正值向外，负值向内

  // ---- UI/REST only ----
  oppositeDirection?: boolean;
  hollow?: boolean;
}
```

#### 字段对齐（FsDoc `opShell` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI Faces to shell | `Query` | 必填 | `entities` | 传入的面被移除；传入的实体被抽空 |
| `thickness` | FsDoc + UI Thickness | `ValueWithUnits` | 必填 | `thickness` | 正值向外、负值向内 |
| — | UI Opposite direction / Hollow | — | 可选 | `oppositeDirection`、`hollow` | `ui-only` |

#### 验收

- 正常：移除一面抽壳；移除多面；Hollow；Opposite direction。
- 失败：面无效；壁厚非法；抽壳后自交。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/shell.htm`

---

### 3.9.5 `PartStudio/thicken` 加厚

#### Onshape 语义

给草图、零件面或曲面加厚成实体；可新建、加料、去料或求交。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| 选择 | Sketch / part face / surface | `entities` |
| Thickness | Mid plane + Thickness；或 Thickness 1 + Thickness 2（反向） | `thickness1`、`thickness2`；`midPlane`、`thickness`（`ui-only`） |
| Direction | 方向箭头（Remove 自动翻转） | `oppositeDirection`（`ui-only`） |
| Keep tools | 保留原曲面 | `keepTools` |

#### 目标接口

```ts
interface opThicken {
  // ---- FsDoc opThicken definition map ----
  entities: Array<SketchRegionRef | PlanarFaceRef | SurfaceRef>;
  thickness1: NumericInput;    // 沿法向加厚
  thickness2?: NumericInput;   // 反方向加厚
  keepTools?: boolean;         // 默认 true

  // ---- UI/REST only ----
  operation: "new" | "add" | "remove" | "intersect";
  midPlane?: boolean;
  thickness?: NumericInput;    // midPlane 模式的单值表达
  oppositeDirection?: boolean;
}
```

#### 字段对齐（FsDoc `opThicken` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI 选择 | `Query` | 必填 | `entities` | 曲面/面/草图区域 |
| `thickness1` | FsDoc | `ValueWithUnits` | 必填 | `thickness1` | 沿法向 |
| `thickness2` | FsDoc | `ValueWithUnits` | 可选 | `thickness2` | 反方向 |
| `keepTools` | FsDoc | `boolean` | 可选 | `keepTools` | 默认 true；false 时尝试删除源 |
| — | UI/REST `operationType` | — | 必填 | `operation` | `ui-only`；FsDoc 只生成新体 |
| — | UI Mid plane / Direction | — | 可选 | `midPlane`、`thickness`、`oppositeDirection` | `ui-only` |

#### 验收

- 正常：曲面 New；零件面 Add；Remove/Intersect；Mid plane；Thickness1+2。
- 边界：Keep tools；面/曲面混合选择。
- 失败：无有效曲面/面；厚度非法；方向缺失。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/thicken.htm`

### 3.9.6 `PartStudio/enclose` 封闭

#### Onshape 语义

用面、平面、曲面或零件围出封闭体积，生成实体；边界必须相交或相接。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add / Remove / Intersect | `operation`（`ui-only`） |
| 边界 | 曲面、平面、面、零件；必须形成封闭体积 | `entities` |
| Keep tools | 保留边界实体 | `keepTools`（`ui-only`） |

#### 目标接口

```ts
interface opEnclose {
  // ---- FsDoc opEnclose definition map ----
  entities: Array<FaceRef | PlaneRef | SurfaceRef | BodyRef>;

  // ---- UI/REST only ----
  operation: "new" | "add" | "remove" | "intersect";
  keepTools?: boolean;
}
```

#### 字段对齐（FsDoc `opEnclose` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI 边界 | `Query` | 必填 | `entities` | 面/平面/曲面/零件；必须封闭 |
| — | UI/REST `operationType` / Keep tools | — | 可选 | `operation`、`keepTools` | `ui-only` |

#### 验收

- 正常：曲面+平面封闭；多面封闭；New/Add/Remove/Intersect。
- 边界：Keep tools。
- 失败：边界不封闭；边界不相交；无边界。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/enclose.htm`

### 3.9.7 `PartStudio/draft` 拔模

#### Onshape 语义

对选中面或分型线施加拔模角；支持中性面和分型线两种模式。

#### 参数与选项

| 模式 | Onshape 选项 | 目标字段 |
|---|---|---|
| Neutral plane | Neutral plane（面或 Mate connector）；Entities to draft；Angle；Tangent propagation；Reapply fillets | `draftType=referenceSurface`、`referenceSurface`、`draftFaces`、`angle`、`tangentPropagation`、`reFillet` |
| Parting line | Pull direction（面或 Mate connector）；Parting edges；Parting line propagation；One sided / Symmetric / Two sided；Angle；Reverse；Reapply fillets | `draftType=referenceEntity`、`pullVec`、`partingEdges`、`referenceEntityPropagation`、`partingLineSides`、`angle`、`secondAngle`、`negatePullVec`、`reFillet` |

#### 目标接口

```ts
interface opDraft {
  // ---- FsDoc opDraft definition map ----
  draftType: "referenceSurface" | "referenceEntity";
  pullVec: DirectionRef;
  angle: NumericInput;                   // 0–89.9°
  draftFaces?: FaceRef[];                // referenceSurface 必填
  referenceSurface?: PlaneRef | FaceRef | MateConnectorRef; // referenceSurface 必填
  tangentPropagation?: boolean;          // 默认 false
  referenceEntityDraftOptions?: Array<{ face: FaceRef; references: Array<EdgeRef | FaceRef>; angle?: NumericInput }>;
  referenceEntityPropagation?: boolean;
  reFillet?: boolean;                    // 默认 false
  inferReferences?: boolean;             // 默认 false
  inferReferenceOptions?: unknown;
  partingLineSides?: "oneSided" | "symmetric" | "twoSided";
  secondAngle?: NumericInput;            // twoSided 时必填
  alongPull?: boolean;
  negateSecondPullDirection?: boolean;
  negatePullVec?: boolean;
  partingEdges?: EdgeRef[];              // partingLine + inferReferences 时必填
  hintFaces?: FaceRef[];                 // Onshape internal
}
```

#### 字段对齐（FsDoc `opDraft` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `draftType` | FsDoc + UI 模式 | `DraftType` | 必填 | `draftType` | `REFERENCE_SURFACE`（中性面）/ `REFERENCE_ENTITY`（分型线） |
| `draftFaces` | FsDoc + UI Entities to draft | `Query` | `REFERENCE_SURFACE` | `draftFaces` | 要拔模的面 |
| `referenceSurface` | FsDoc + UI Neutral plane | — | `REFERENCE_SURFACE` | `referenceSurface` | 面或平面 |
| `referenceEntityDraftOptions` | FsDoc | `array` | `REFERENCE_ENTITY` | `referenceEntityDraftOptions` | 每项含 face/references/angle |
| `pullVec` | FsDoc + UI Pull direction | `Vector` | 必填 | `pullVec` | 拔模方向 |
| `angle` | FsDoc | `ValueWithUnits` | 必填 | `angle` | 0–89.9° |
| `tangentPropagation` | FsDoc | `boolean` | 可选 | `tangentPropagation` | 默认 false |
| `referenceEntityPropagation` | FsDoc | `boolean` | 可选 | `referenceEntityPropagation` | 分型线传播 |
| `reFillet` | FsDoc + UI Reapply fillets | `boolean` | 可选 | `reFillet` | 默认 false |
| `inferReferences` | FsDoc | `boolean` | 可选 | `inferReferences` | 默认 false |
| `inferReferenceOptions` | FsDoc | `map` | 可选 | `inferReferenceOptions` | — |
| `partingLineSides` | FsDoc + UI One sided/Symmetric/Two sided | `PartingLineSides` | `inferReferences=true` | `partingLineSides` | — |
| `secondAngle` | FsDoc | `ValueWithUnits` | TWO_SIDED 时必填 | `secondAngle` | — |
| `alongPull` | FsDoc | `boolean` | 可选 | `alongPull` | ONE_SIDED 时选择拔模面 |
| `negateSecondPullDirection` | FsDoc | `boolean` | 可选 | `negateSecondPullDirection` | — |
| `negatePullVec` | FsDoc | `boolean` | 可选 | `negatePullVec` | UI Reverse |
| `partingEdges` | FsDoc + UI Parting edges | `Query` | `inferReferences=true` | `partingEdges` | 分型边 |
| `hintFaces` | FsDoc | `Query` | 可选 | `hintFaces` | Onshape internal |

#### 验收

- 正常：中性面拔模；分型线 One sided/Symmetric/Two sided；Tangent propagation；Reapply fillets。
- 失败：中性面无效；分型边无效；角度越界；分型线未预分割。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/draft.htm`

### 3.9.8 `PartStudio/body_draft` 整体拔模

#### Onshape 语义

用分型面和拉出方向对零件/面/边做整体拔模，只加料不减料。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Scope | Parts to draft / Faces to draft / Edges to hold | `selectionType`、`bodies`、`faces`、`topEdges` |
| Parting entity | 分型面/面/Mate connector；Draft on self | `partingObject`、`draftOnSelf` |
| Pull direction | 边/面/平面/Mate connector；Reverse | `pullDirection`、`negatePullVec`（`ui-only`） |
| Angle | 拔模角 | `angle` |
| Symmetric | 两侧重复；Match faces at parting | `bothSides`、`bottomEdges`、`matchFacesAtParting` |
| Match type | Reference edge / Tangent to face | `matchFaceType` |
| Concave repair | None / Radius / Mix | `concaveRepair`、`concaveRepairRadius` |
| Corner type | Extend / Plane | `cornerType` |
| Keep material | 保留重叠材料 | `keepMaterial` |

#### 目标接口

```ts
interface opBodyDraft {
  // ---- FsDoc opBodyDraft definition map ----
  selectionType?: "edges" | "faces" | "parts"; // 默认 EDGES
  topEdges?: EdgeRef[];                         // selectionType=edges
  bottomEdges?: EdgeRef[];                      // selectionType=edges && bothSides
  faces?: FaceRef[];                            // selectionType=faces
  bodies?: BodyRef[];                           // selectionType=parts
  excludeFaces?: FaceRef[];
  angle: NumericInput;
  bothSides?: boolean;                          // 默认 false
  pullDirection: DirectionRef;
  draftOnSelf?: boolean;                        // 默认 false
  partingObject?: PlaneRef | FaceRef | MateConnectorRef; // draftOnSelf=false 时必填
  matchFacesAtParting?: boolean;                // 默认 false
  matchFaceType?: "referenceEdge" | "tangentToFace";
  cornerType?: "extend" | "plane";
  concaveRepair?: "none" | "radius" | "mix";
  concaveRepairRadius?: NumericInput;           // concaveRepair=radius/mix 时必填
  keepMaterial?: boolean;                       // 默认 false
  showRefs?: boolean;                           // 调试

  // ---- UI/REST only ----
  negatePullVec?: boolean;                      // UI Reverse
}
```

#### 字段对齐（FsDoc `opBodyDraft` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `selectionType` | FsDoc + UI Scope | `BodyDraftSelectionType` | 可选 | `selectionType` | 默认 EDGES |
| `topEdges` | FsDoc | `Query` | `selectionType=EDGES` | `topEdges` | 分型面以上的边 |
| `bottomEdges` | FsDoc | `Query` | EDGES + bothSides | `bottomEdges` | 分型面以下的边 |
| `faces` | FsDoc | `Query` | `selectionType=FACES` | `faces` | 要拔模的面 |
| `bodies` | FsDoc | `Query` | `selectionType=PARTS` | `bodies` | 要拔模的零件 |
| `excludeFaces` | FsDoc | `Query` | 可选 | `excludeFaces` | 排除面 |
| `angle` | FsDoc + UI Angle | `ValueWithUnits` | 必填 | `angle` | — |
| `bothSides` | FsDoc + UI Symmetric | `boolean` | 可选 | `bothSides` | 默认 false |
| `pullDirection` | FsDoc + UI Pull direction | `ValueWithUnits` | 必填 | `pullDirection` | — |
| `draftOnSelf` | FsDoc + UI Draft on self | `boolean` | 可选 | `draftOnSelf` | 默认 false |
| `partingObject` | FsDoc + UI Parting entity | — | `draftOnSelf=false` | `partingObject` | 面/曲面 |
| `matchFacesAtParting` | FsDoc + UI Match faces | `boolean` | 可选 | `matchFacesAtParting` | 默认 false |
| `matchFaceType` | FsDoc + UI Match type | `BodyDraftMatchFaceType` | 可选 | `matchFaceType` | 默认 REFERENCE_EDGE |
| `cornerType` | FsDoc + UI Corner type | `BodyDraftCornerType` | 可选 | `cornerType` | 默认 EXTEND |
| `concaveRepair` | FsDoc + UI Concave repair | `BodyDraftConcaveRepairType` | 可选 | `concaveRepair` | 默认 NONE |
| `concaveRepairRadius` | FsDoc | `ValueWithUnits` | radius/mix 时必填 | `concaveRepairRadius` | — |
| `keepMaterial` | FsDoc + UI Keep material | `boolean` | 可选 | `keepMaterial` | 默认 false |
| `showRefs` | FsDoc | `boolean` | 可选 | `showRefs` | 调试数据 |
| — | UI Reverse | — | 可选 | `negatePullVec` | `ui-only` |

#### 验收

- 正常：Parts/Faces/Edges to hold；Draft on self；Symmetric；Match faces。
- 边界：Concave repair/Corner type；Keep material。
- 失败：无分型实体；Pull direction 无效；角度越界。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/body_draft.htm`

### 3.9.9 `PartStudio/rib` 加强筋

#### Onshape 语义

沿草图中心线生成薄壁加强筋；可法向/平行于草图平面，带拔模与延伸。

#### 参数与选项

| 组 | Onshape 选项 |
|---|---|
| Sketch | 中心线草图曲线 |
| Parts | 目标零件；Merge ribs |
| Direction | Normal to sketch plane / Parallel to sketch plane；Flip |
| Thickness | 筋厚 |
| Draft | 两侧拔模；Draft angle；Opposite direction |
| Extend | Extend profiles to part |

#### 目标接口

```ts
interface rib {
  sketchCurves: SketchRef[];
  parts: BodyRef[];
  mergeRibs?: boolean;
  direction: "normal" | "parallel";
  flip?: boolean;
  thickness: NumericInput;
  draft?: { angle: NumericInput; opposite?: boolean };
  extendProfiles?: boolean;
}
```

#### 验收

- 正常：法向筋；平行筋；Merge ribs；Draft；Extend profiles。
- 失败：筋不在零件边界内；草图无效；厚度非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/rib.htm`

### 3.9.10 `PartStudio/face_blend` 面过渡

#### Onshape 语义

在相连或不相连的内/外侧面之间做过渡；可创建、分离、裁剪过渡面，控制截面/对称/约束/限制。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Sides | Side 1 / Side 2（可多面、可不同零件）；Flip | `side1`、`side2`、`flipSide1Normal`、`flipSide2Normal` |
| Propagation | Tangent / Adjacent / Custom（最大角度） | `propagation`、`propagationType`、`propagationAngle` |
| Cross section | Rolling ball / Swept profile（Spine：零件边或草图边） | `crossSection`、`spine` |
| Measurement | Radius / Width；Asymmetric：Second radius / Ratio | `blendControlType`、`radius`、`width`、`asymmetric`、`secondRadius`、`widthRatio` |
| Control | Circular / Conic（Rho）/ Curvature（Magnitude 0–0.999）/ Chamfer | `crossSectionShape`、`rho`、`magnitude` |
| Trim | Walls / Short / Long / No trim | `trim` |
| Display | Show isocurves + Count；Detached | `showIsocurves`、`curveCount`、`detach` |
| Constraints | Tangent hold lines/Inverse；Conic hold lines/Inverse；Cliff edges；Caps；Limits（plane/second plane/face/edge）；Help point | `tangentHoldLines`、`tangentEdges`、`inverseTangentEdges`、`conicHoldLines`、`conicEdges`、`inverseConicEdges`、`hasCliffEdges`、`cliffEdges`、`hasCaps`、`caps`、`hasLimits`、`limitPlane1`、`limitPlane2`、`faceLimits`、`edgeLimit`、`hasHelpPoint`、`helpPoint` |

#### 目标接口

```ts
interface opFaceBlend {
  // ---- FsDoc opFaceBlend definition map ----
  side1: FaceRef[];
  side2: FaceRef[];
  flipSide1Normal?: boolean;
  flipSide2Normal?: boolean;
  propagation?: boolean;                    // 是否传播
  propagationType?: "tangent" | "adjacent" | "custom";
  propagationAngle?: NumericInput;          // custom 时使用
  crossSection: "rollingBall" | "disc";     // DISC = Swept profile
  spine?: EdgeRef | SketchRef;              // crossSection=disc 时必填
  blendControlType: "radius" | "width";
  crossSectionShape: "circular" | "conic" | "curvature" | "chamfer";
  radius?: NumericInput;                    // blendControlType=radius
  width?: NumericInput;                     // blendControlType=width
  asymmetric?: boolean;
  secondRadius?: NumericInput;              // radius + asymmetric
  widthRatio?: number;                      // width + asymmetric
  rho?: number;                             // crossSectionShape=conic
  magnitude?: number;                       // crossSectionShape=curvature
  tangentHoldLines?: boolean;
  tangentEdges?: EdgeRef[];
  inverseTangentEdges?: EdgeRef[];
  conicHoldLines?: boolean;
  conicEdges?: EdgeRef[];
  inverseConicEdges?: EdgeRef[];
  hasCliffEdges?: boolean;
  cliffEdges?: EdgeRef[];
  hasCaps?: boolean;
  caps?: Array<{ entity: PlaneRef | FaceRef; flip?: boolean }>;
  hasLimits?: boolean;
  limitPlane1?: PlaneRef;
  limitPlane1Flip?: boolean;
  limitPlane2?: PlaneRef;
  limitPlane2Flip?: boolean;
  faceLimits?: FaceRef[];
  edgeLimit?: Array<{ edge: EdgeRef; edgeLimitSide?: unknown }>;
  hasHelpPoint?: boolean;
  helpPoint?: VertexRef | MateConnectorRef;
  trim?: "walls" | "short" | "long" | "none";
  detach?: boolean;
  showIsocurves?: boolean;
  curveCount?: number;                      // showIsocurves=true 时使用，默认 10
}
```

#### 字段对齐（FsDoc `opFaceBlend` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `side1` | FsDoc + UI Side 1 | `Query` | 必填 | `side1` | 同一实体上的面 |
| `side2` | FsDoc + UI Side 2 | `Query` | 必填 | `side2` | 同一实体上的面 |
| `flipSide1Normal` | FsDoc | `boolean` | — | `flipSide1Normal` | 翻转 side1 法向 |
| `flipSide2Normal` | FsDoc | `boolean` | — | `flipSide2Normal` | 翻转 side2 法向 |
| `propagation` | FsDoc + UI Propagation | `boolean` | 可选 | `propagation` | 是否传播 |
| `propagationType` | FsDoc | `FaceBlendPropagation` | 可选 | `propagationType` | TANGENT / ADJACENT / CUSTOM |
| `propagationAngle` | FsDoc | `ValueWithUnits` | custom 时使用 | `propagationAngle` | 默认 0 rad |
| `crossSection` | FsDoc + UI Cross section | `FaceBlendCrossSection` | 必填 | `crossSection` | ROLLING_BALL / DISC（Swept profile） |
| `spine` | FsDoc | `Query` | `crossSection=DISC` | `spine` | 过渡截面垂直于 spine |
| `blendControlType` | FsDoc + UI Measurement | `BlendControlType` | 必填 | `blendControlType` | RADIUS / WIDTH |
| `crossSectionShape` | FsDoc + UI Control | `FaceBlendCrossSectionShape` | 必填 | `crossSectionShape` | CIRCULAR / CONIC / CURVATURE / CHAMFER |
| `radius` | FsDoc | `ValueWithUnits` | `blendControlType=RADIUS` | `radius` | — |
| `width` | FsDoc | `ValueWithUnits` | `blendControlType=WIDTH` | `width` | — |
| `asymmetric` | FsDoc + UI Asymmetric | `boolean` | 可选 | `asymmetric` | 两侧半径/宽度不同 |
| `secondRadius` | FsDoc | `ValueWithUnits` | RADIUS + asymmetric | `secondRadius` | side2 半径 |
| `widthRatio` | FsDoc | `number` | WIDTH + asymmetric | `widthRatio` | 宽度分配比例 |
| `rho` | FsDoc | `number` | `crossSectionShape=CONIC` | `rho` | 0..1 |
| `magnitude` | FsDoc | `number` | `crossSectionShape=CURVATURE` | `magnitude` | 0..1 |
| `tangentHoldLines` | FsDoc + UI Tangent hold lines | `boolean` | 可选 | `tangentHoldLines` | 使用 tangentEdges/inverseTangentEdges |
| `tangentEdges` | FsDoc | `Query` | 可选 | `tangentEdges` | 相切保持线 |
| `inverseTangentEdges` | FsDoc | `Query` | 可选 | `inverseTangentEdges` | 反向相切保持线 |
| `conicHoldLines` | FsDoc + UI Conic hold lines | `boolean` | 可选 | `conicHoldLines` | 使用 conicEdges/inverseConicEdges |
| `conicEdges` | FsDoc | `Query` | 可选 | `conicEdges` | 圆锥保持线 |
| `inverseConicEdges` | FsDoc | `Query` | 可选 | `inverseConicEdges` | 反向圆锥保持线 |
| `hasCliffEdges` | FsDoc + UI Cliff edges | `boolean` | 可选 | `hasCliffEdges` | 使用 cliffEdges |
| `cliffEdges` | FsDoc | `Query` | 可选 | `cliffEdges` | 悬崖边 |
| `hasCaps` | FsDoc + UI Caps | `boolean` | 可选 | `hasCaps` | 使用 caps |
| `caps` | FsDoc | `array` | 可选 | `caps` | 每项含 entity/flip |
| `hasLimits` | FsDoc + UI Limits | `boolean` | 可选 | `hasLimits` | 使用 limitPlane1/2、faceLimits、edgeLimit |
| `limitPlane1` | FsDoc | `Query` | 可选 | `limitPlane1` | 第一限制平面 |
| `limitPlane1Flip` | FsDoc | `boolean` | — | `limitPlane1Flip` | 翻转第一平面法向 |
| `limitPlane2` | FsDoc | `Query` | 可选 | `limitPlane2` | 第二限制平面 |
| `limitPlane2Flip` | FsDoc | `boolean` | — | `limitPlane2Flip` | 翻转第二平面法向 |
| `faceLimits` | FsDoc | `Query` | 可选 | `faceLimits` | 限制面 |
| `edgeLimit` | FsDoc | `array` | 可选 | `edgeLimit` | 每项含 edge/edgeLimitSide |
| `hasHelpPoint` | FsDoc + UI Help point | `boolean` | 可选 | `hasHelpPoint` | 使用 helpPoint |
| `helpPoint` | FsDoc | `Query` | 可选 | `helpPoint` | 选择最近的过渡 |
| `trim` | FsDoc + UI Trim | `FaceBlendTrimType` | 可选 | `trim` | WALLS / SHORT / LONG / NONE |
| `detach` | FsDoc + UI Detached | `boolean` | 可选 | `detach` | 生成独立曲面 |
| `showIsocurves` | FsDoc + UI Show isocurves | `boolean` | 可选 | `showIsocurves` | 默认 false |
| `curveCount` | FsDoc | `number` | 可选 | `curveCount` | 默认 10 |

#### 验收

- 正常：Rolling ball；Swept profile + Spine；Conic/Curvature/Chamfer；Walls/Short/Long/No trim。
- 边界：Asymmetric；Detached；Show isocurves；Caps/Limits/Help point。
- 失败：Side 1/2 无效；Spine 无效；测量值非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/face_blend.htm`

### 3.9.11 `PartStudio/external_thread` 外螺纹

#### Onshape 语义

在凸圆柱面上放置装饰螺纹；不影响几何，图纸以虚线表示。

#### 参数与选项

| 组 | Onshape 选项 |
|---|---|
| 选择 | 凸圆柱边；同尺寸可多选 |
| Standard | ANSI / ISO |
| Size | 按标准与直径自动生成，可手动 |
| Thread | ANSI：Threads per inch；ISO：Pitch |
| End | Blind（Length）/ Up to next |
| Chamfer | Add chamfer；Length；Angle |
| Undercut | Add undercut；Diameter；Length |
| Split face | 可选；Undercut 时不可用 |

#### 目标接口

```ts
interface externalThread {
  edges: EdgeRef[];
  standard: "ANSI" | "ISO";
  size: string;
  threadsPerInch?: number; // ANSI
  pitch?: NumericInput;    // ISO
  endBound: "blind" | "upToNext";
  length?: NumericInput;
  chamfer?: { length: NumericInput; angle: NumericInput };
  undercut?: { diameter: NumericInput; length: NumericInput };
  splitFace?: boolean;
}
```

#### 验收

- 正常：ANSI/ISO；Blind/Up to next；Chamfer；Undercut。
- 边界：同尺寸多边；Split face。
- 失败：非凸圆柱边；不同尺寸混选；Undercut+Split face 同用。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/external_thread.htm`

---

## 3.10 F1 组合/阵列/基准（P3.3）

| 特征 | Onshape 选项/语义 | 目标接口要点 |
|---|---|---|
| Pattern | Part/Feature/Face；Linear/Circular；数量/间距/角度；Skip；第二方向 | `opPattern { entities, transforms, instanceNames, scope }` |
| Mirror | Part/Feature/Face；平面；Transform/Derived | `mirror { scope, plane, mode }` |
| Boolean | Union/Subtract/Intersect；Solid/Surface；Keep tools | `opBoolean { tools, targets, operationType, keepTools }` |
| Split | Split part/face/curve；平面/曲面；Both sides | `opSplitPart { targets, tool, keepType }` |
| Transform | Body/Face/Curve；平移/旋转/缩放；Copy | `opTransform { bodies, transform, copy }` |
| Decal | 图片贴到面 | `decal { image, face, angle, uShift, vShift, width, height }` |
| Delete Part | 删除体 | `opDeleteBodies { entities }` |
| Modify Fillet | 编辑已有圆角 | `opModifyFillet { faces, modifyFilletType, radius, reFillet }` |
| Delete Face | 删除面并修复 | `opDeleteFace { deleteFaces, includeFillet, capVoid, leaveOpen }` |
| Move Face | 偏移/旋转面 | `opMoveFace { moveFaces, transform, reFillet, mergeFaces }` |
| Move Boundary | 移动面边界 | `MoveBoundaryTarget { entities, endBound, distance, offset }` |
| Replace Face | 用面/曲面替换 | `opReplaceFace { replaceFaces, templateFace, offset, oppositeSense }` |
| Plane | Offset/Angle/Point/3-point/Midpoint | `opPlane { plane, width, height }`（UI 构造方式见 3.10.6） |
| Helix | 轴/螺距/圈数/锥度 | `opHelix { direction, axisStart, startPoint, interval, clockwise, helicalPitch, spiralPitch }` |
| Mate Connector | 点 + 方向 + 坐标系 | `opMateConnector { coordSystem, owner, attachTo, originEntities }` |
| Derived | 派生零件/特征 | `importDerived { source, placement, locations }` |
| Composite Part | 合并体 | `opCreateCompositePart { bodies, closed }` / `opModifyCompositePart { composite, toAdd, toRemove }` |
| Add Custom Features | FeatureScript 自定义特征 | `CustomFeatureTarget { documentId, versionId, featureStudioId, featureIds }` |

来源：`https://cad.onshape.com/help/Content/PartStudio/{linear_pattern,circular_pattern,mirror,boolean,split,transform,decal,delete_part,modify_fillet,delete_face,move_face,replace_face,move_boundary,plane,helix,mate_connector,derived,composite_part,add_custom_features}.htm`

### 3.10.1 `PartStudio/pattern` 阵列

#### Onshape 语义

对 Part / Feature / Face 做线性或圆周阵列；支持第二方向、居中、跳过实例、重新应用特征。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Scope | Part / Feature / Face | `scope`（`ui-only`） |
| Result | New / Add / Remove / Intersect（Part pattern） | `operation`（`ui-only`） |
| Linear | Direction：平面/平面面/线性边/线性草图/线性曲线；Distance；Instance count（含 seed）；Opposite direction；Centered；Second direction（Direction/Distance/Instance count） | `linear`（`abstract`）；底层落到 `transforms` |
| Circular | Axis：圆边/圆柱面/Mate connector/草图圆；Angle；Instance count；Equal spacing；Opposite direction；Centered | `circular`（`abstract`）；底层落到 `transforms` |
| Skip instances | 跳过指定实例；线性用 (dir1, dir2) 位置，圆周用角度位置 | `skipInstances`（`ui-only`） |
| Feature pattern | Reapply features（按实例重新生成特征） | `reapplyFeatures`（`ui-only`） |
| Merge | Merge scope / Merge with all | `mergeScope`（`ui-only`） |
| 选择 | 要阵列的 Part/Feature/Face | `entities` |

#### 目标接口

```ts
interface opPattern {
  // ---- FsDoc opPattern definition map ----
  entities: Array<BodyRef | FeatureRef | FaceRef>;
  transforms?: TransformRef[];              // 每个实例的变换；也可由 linear/circular 生成
  instanceNames?: string[];                 // 与 transforms 等长
  copyPropertiesAndAttributes?: boolean;    // 默认 true
  companionBodyPattern?: string;            // feature-selection pattern
  companionFacePatternSeeds?: FaceRef[];    // feature-selection pattern

  // ---- UI/REST only / 归一化 ----
  scope: "part" | "feature" | "face";
  operation?: "new" | "add" | "remove" | "intersect";
  kind: "linear" | "circular";
  linear?: {
    direction: DirectionRef;
    distance: NumericInput;
    instanceCount: number;
    oppositeDirection?: boolean;
    centered?: boolean;
    secondDirection?: { direction: DirectionRef; distance: NumericInput; instanceCount: number; centered?: boolean };
  };
  circular?: {
    axis: AxisRef;
    angle: NumericInput;
    instanceCount: number;
    equalSpacing?: boolean;
    oppositeDirection?: boolean;
    centered?: boolean;
  };
  skipInstances?: Array<{ first: number; second?: number }>;
  reapplyFeatures?: boolean;
  mergeScope?: BodyRef[] | "all";
}
```

#### 字段对齐（FsDoc `opPattern` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI 选择 | `Query` | 必填 | `entities` | 要阵列的体/面 |
| `transforms` | FsDoc | `array` | 必填（UI 模式下由 linear/circular 生成） | `transforms` | 每个实例的变换 |
| `instanceNames` | FsDoc | `array` | 必填 | `instanceNames` | 与 transforms 等长 |
| `copyPropertiesAndAttributes` | FsDoc | `boolean` | 可选 | `copyPropertiesAndAttributes` | 默认 true |
| `companionBodyPattern` | FsDoc | `Id` | 可选 | `companionBodyPattern` | feature-selection pattern |
| `companionFacePatternSeeds` | FsDoc | `Query` | 可选 | `companionFacePatternSeeds` | — |
| — | UI Scope / Result / Linear / Circular / Skip / Reapply / Merge | — | — | 对应字段 | `ui-only` / `abstract` |

#### 验收

- 正常：线性单方向；线性第二方向；居中；圆周 360°；圆周部分角 + Equal spacing；Opposite direction。
- 正常：Part/Feature/Face 三种 scope；Skip instances；Reapply features。
- 失败：Direction/Axis 无效；Instance count < 1；第二方向缺距离；圆周缺角度。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/linear_pattern.htm`、`circular_pattern.htm`

---

### 3.10.2 `PartStudio/mirror` 镜像

#### Onshape 语义

沿镜像平面复制 Part / Feature / Face，并按 New/Add/Remove/Intersect 合并。

#### 参数与选项

| 组 | Onshape 选项 |
|---|---|
| Scope | Part / Feature / Face |
| Result | New / Add / Remove / Intersect |
| Entities | 要镜像的 Part/Feature/Face |
| Mirror plane | 平面面 / 标准平面 / Plane 特征 / Mate connector（次轴作镜像平面） |
| Reapply features | Feature 类型可选；按实例重新生成外部引用 |
| Sketch seed | 种子草图对原点/默认平面的尺寸与约束默认不重新应用 |
| Merge | Merge scope / Merge with all |

#### 目标接口

```ts
interface mirror {
  scope: "part" | "feature" | "face";
  operation: "new" | "add" | "remove" | "intersect";
  entities: Array<BodyRef | FeatureRef | FaceRef>;
  mirrorPlane: PlaneRef | MateConnectorRef;
  reapplyFeatures?: boolean; // Feature scope
  mergeScope?: BodyRef[] | "all";
}
```

#### 验收

- 正常：Part 镜像 + Add；Feature 镜像 + Reapply；Face 镜像；Mate connector 平面。
- 边界：New/Remove/Intersect；Merge with all。
- 失败：无镜像平面；Feature 类型选到钣金；实体无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/mirror.htm`

### 3.10.3 `PartStudio/boolean` 布尔

#### Onshape 语义

对 Part/Surface 做 Union / Subtract / Intersect；布尔要求几何相交，两个完全分离的零件不生效。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Operation | Union / Subtract / Intersect | `operationType` |
| Tools | 参与布尔的 Part/Surface | `tools` |
| Targets | Subtract 的目标 | `targets` |
| Keep tools | 保留工具体 | `keepTools` |
| Grouping | — | `targetsAndToolsNeedGrouping` |
| Make solid | 曲面并集尝试封闭成实体 | `makeSolid` |
| Subtract | Offset / Offset all；Faces to offset；Offset distance；Opposite direction；Reapply fillet | `offset`、`reapplyFillet`（`ui-only`） |

#### 目标接口

```ts
interface opBoolean {
  // ---- FsDoc opBoolean definition map ----
  tools: BodyRef[];
  targets?: BodyRef[];                 // subtract / 分组时必填
  operationType: "union" | "subtract" | "intersect";
  targetsAndToolsNeedGrouping?: boolean; // 默认 false
  keepTools?: boolean;                   // 默认 false
  makeSolid?: boolean;                   // 默认 false

  // ---- UI/REST only ----
  offset?: {
    all?: boolean;
    faces?: FaceRef[];
    distance?: NumericInput;
    oppositeDirection?: boolean;
  };
  reapplyFillet?: boolean;
}
```

#### 字段对齐（FsDoc `opBoolean` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `tools` | FsDoc + UI Tools | `Query` | 必填 | `tools` | 工具体 |
| `targets` | FsDoc + UI Targets | `Query` | SUBTRACTION / 分组时必填 | `targets` | 目标体 |
| `operationType` | FsDoc + UI Operation | `BooleanOperationType` | 必填 | `operationType` | UNION / SUBTRACTION / INTERSECT |
| `targetsAndToolsNeedGrouping` | FsDoc | `boolean` | 可选 | `targetsAndToolsNeedGrouping` | 默认 false |
| `keepTools` | FsDoc + UI Keep tools | `boolean` | 可选 | `keepTools` | 默认 false |
| `makeSolid` | FsDoc + UI Make solid | `boolean` | 可选 | `makeSolid` | 默认 false |
| — | UI Subtract Offset / Reapply fillet | — | 可选 | `offset`、`reapplyFillet` | `ui-only` |

#### 验收

- 正常：Union；Subtract + Target；Intersect；Keep tools。
- 边界：Subtract + Offset/Offset all + Faces to offset；Opposite direction；Reapply fillet。
- 失败：无相交几何；Subtract 无 Target；工具/目标无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/boolean.htm`

### 3.10.4 `PartStudio/split` 分割

#### Onshape 语义

用平面、Mate connector、曲面、面或曲线把 Part/Face 分割成多个 Part/Face。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Type | Part / Face | `type`（`ui-only`） |
| Entities to split | 要分割的 Part/Surface/Curve 或 Face | `targets` |
| Tool | 平面/圆柱/Mate connector/曲面/面/曲线；一次一个工具 | `tool` |
| Keep tools | 保留工具；面作工具时默认保留 | `keepTools` |
| Trim to face boundaries | 仅 Face 工具；限制到边界 | `useTrimmed` |
| Keep both sides | 保留两侧；否则按方向保留一侧 | `keepType`；`keepBothSides`（`ui-only`） |
| Split Face direction | Use sketch plane direction / 指定边方向 / Normal to target | `direction`（`ui-only`） |

#### 目标接口

```ts
interface opSplitPart {
  // ---- FsDoc opSplitPart definition map ----
  targets: Array<BodyRef | FaceRef | CurveRef>;
  tool: PlaneRef | MateConnectorRef | SurfaceRef | FaceRef | CurveRef;
  keepTools?: boolean;                 // 默认 false
  keepType?: "all" | "one" | "both";   // FsDoc SplitOperationKeepType；默认 KEEP_ALL
  useTrimmed?: boolean;                // 默认 false

  // ---- UI/REST only ----
  type: "part" | "face";
  keepBothSides?: boolean;             // 与 keepType 互斥表达
  direction?: { kind: "sketchPlane" } | { kind: "edge"; ref: EdgeRef } | { kind: "normalToTarget" };
}
```

#### 字段对齐（FsDoc `opSplitPart` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `targets` | FsDoc + UI Entities to split | `Query` | 必填 | `targets` | 实体/曲面/曲线/面 |
| `tool` | FsDoc + UI Tool | `Query \| Plane` | 必填 | `tool` | 平面/面/曲面/曲线 |
| `keepTools` | FsDoc + UI Keep tools | `boolean` | 可选 | `keepTools` | 默认 false |
| `keepType` | FsDoc + UI Keep both sides | `SplitOperationKeepType` | 可选 | `keepType` | 默认 KEEP_ALL |
| `useTrimmed` | FsDoc + UI Trim to face boundaries | `boolean` | 可选 | `useTrimmed` | 默认 false |
| — | UI Type / Direction | — | — | `type`、`direction` | `ui-only` |

#### 验收

- 正常：Part + 平面；Part + 曲面；Face + 平面；Face + 曲线。
- 边界：Keep tools；Trim to face boundaries；Keep both sides / Opposite direction；Split Face 三种方向。
- 失败：工具无效；多工具；面工具与 Trim 组合不合法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/split.htm`

### 3.10.5 `PartStudio/transform` 变换

#### Onshape 语义

平移/旋转/缩放 Part，或按 Mate connector 重定向；可复制原件。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | Part（及其 Mate connector/轴） | `bodies` |
| 方式 | Translate by line（1 线或 2 点）/ Translate by distance（方向+距离）/ Translate by XYZ / Transform by Mate connectors（from/to）/ Rotate（轴+角度）/ Copy in place / Scale | `transform`（`abstract`） |
| Copy | Copy part | `copy`（`ui-only`；复制用 `opPattern`） |
| Scale | Uniform / Non-uniform X/Y/Z；绕点或 Mate connector/轴 | `transform.kind=scale` |

#### 目标接口

```ts
interface opTransform {
  // ---- FsDoc opTransform definition map ----
  bodies: BodyRef[];
  transform: TransformRef;        // FsDoc Transform；下方为归一化表达

  // ---- UI/REST only ----
  copy?: boolean;                 // 复制请用 opPattern
}

type TransformRef =
  | { kind: "line"; line: EdgeRef }
  | { kind: "points"; from: VertexRef; to: VertexRef }
  | { kind: "distance"; direction: DirectionRef; distance: NumericInput }
  | { kind: "xyz"; x: NumericInput; y: NumericInput; z: NumericInput }
  | { kind: "mateConnectors"; from: MateConnectorRef; to: MateConnectorRef }
  | { kind: "rotate"; axis: AxisRef; angle: NumericInput }
  | { kind: "copyInPlace" }
  | { kind: "scale"; uniform: boolean; factors: { x: NumericInput; y?: NumericInput; z?: NumericInput }; about?: PointRef | MateConnectorRef };
```

#### 字段对齐（FsDoc `opTransform` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bodies` | FsDoc + UI 选择 | `Query` | 必填 | `bodies` | 要变换的实体 |
| `transform` | FsDoc + UI 方式 | `Transform` | 必填 | `transform` | `abstract`；UI 的 line/points/distance/xyz/mateConnectors/rotate/scale 归一化 |
| — | UI Copy | — | 可选 | `copy` | `ui-only`；FsDoc 明确复制用 `opPattern` |

#### 验收

- 正常：Translate by line/distance/XYZ；Transform by Mate connectors；Rotate；Copy in place；Scale uniform/non-uniform。
- 边界：Copy part；绕 Mate connector/轴缩放。
- 失败：无变换目标；距离/角度非法；Mate connector 无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/transform.htm`

### 3.10.6 `PartStudio/plane` 基准面

#### Onshape 语义

创建构造平面；支持偏移、过点平行、线角度、点法向、三点、中面、曲线点、圆柱面相切。

#### 参数与选项

| 类型 | 参考 |
|---|---|
| Offset | 平面/平面面/Mate connector/圆形边 + 距离；Opposite direction；Flip normal |
| Plane point | 平面 + 点；过点平行于平面 |
| Line angle | 线 + 参考几何 + 角度；Opposite direction；Flip normal |
| Point normal | 轴线 + 点；过点、法向为轴 |
| Three point | 三个点 |
| Mid plane | 两个平面；Flip alignment；Flip normal |
| Curve point | 曲线 + 点；法向为曲线切线 |
| Tangent | 圆柱面 + 点或平面；相切平面 |

#### 目标接口

```ts
type opPlane = {
  // ---- FsDoc opPlane definition map ----
  plane: PlaneRef;              // 最终构造平面；由 construction 计算
  width?: NumericInput;         // 初始显示宽度
  height?: NumericInput;        // 初始显示高度
  defaultType?: string;         // Onshape internal

  // ---- UI/REST only / abstract ----
  construction: PlaneConstruction;
};

type PlaneConstruction =
  | { mode: "offset"; base: PlaneRef | MateConnectorRef | EdgeRef; distance: NumericInput; opposite?: boolean; flipNormal?: boolean }
  | { mode: "planePoint"; plane: PlaneRef; point: PointRef; flipNormal?: boolean }
  | { mode: "lineAngle"; line: AxisRef; reference?: DirectionRef; angle: NumericInput; opposite?: boolean; flipNormal?: boolean }
  | { mode: "pointNormal"; axis: AxisRef; point: PointRef; flipNormal?: boolean }
  | { mode: "threePoint"; points: [PointRef, PointRef, PointRef]; flipNormal?: boolean }
  | { mode: "midPlane"; plane1: PlaneRef; plane2: PlaneRef; flipAlignment?: boolean; flipNormal?: boolean }
  | { mode: "curvePoint"; curve: CurveRef; point: PointRef; flipNormal?: boolean }
  | { mode: "tangent"; cylinderFace: FaceRef; point?: PointRef; plane?: PlaneRef; flipNormal?: boolean };
```

#### 字段对齐（FsDoc `opPlane` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `plane` | FsDoc | `Plane` | 必填 | `plane` | 最终平面；由 UI 的 `construction` 计算 |
| `width` | FsDoc | `ValueWithUnits` | 可选 | `width` | 构造平面初始显示宽度 |
| `height` | FsDoc | `ValueWithUnits` | 可选 | `height` | 构造平面初始显示高度 |
| `defaultType` | FsDoc | `DefaultPlaneType` | 可选 | `defaultType` | Onshape internal |
| — | UI 构造方式 | — | 必填 | `construction` | `abstract`；Offset/Plane point/Line angle/Point normal/Three point/Mid plane/Curve point/Tangent |

#### 验收

- 正常：Offset（平面/面/Mate connector/圆形边）；Plane point；Line angle；Point normal；Three point；Mid plane；Curve point；Tangent。
- 边界：Flip normal；Flip alignment；Opposite direction；预选面默认 Offset、预选线+点默认 Point normal。
- 失败：参考几何无效；三点共线；Mid plane 两平面不平行且不相交；Tangent 非圆柱面。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/plane.htm`

---

### 3.10.7 `PartStudio/modify_fillet` 修改圆角

#### Onshape 语义

修改或删除已有圆角/圆边；Direct Editing 工具，适合无参数历史的导入零件。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 要修改/删除的圆角面 | `faces` |
| 操作 | Change radius / Remove fillet | `modifyFilletType` |
| 半径 | 新半径（Change radius） | `radius` |
| 重新应用 | Reapply fillet（默认开） | `reFillet` |

#### 目标接口

```ts
interface opModifyFillet {
  // ---- FsDoc opModifyFillet definition map ----
  faces: FaceRef[];
  modifyFilletType: "changeRadius" | "removeFillet";
  radius?: NumericInput;     // changeRadius 必填
  reFillet?: boolean;        // changeRadius 时必填；默认 false
}
```

#### 字段对齐（FsDoc `opModifyFillet` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `faces` | FsDoc + UI 选择 | `Query` | 必填 | `faces` | 要修改的圆角面 |
| `modifyFilletType` | FsDoc + UI 操作 | `ModifyFilletType` | 必填 | `modifyFilletType` | `CHANGE_RADIUS` / `REMOVE_FILLET` |
| `radius` | FsDoc + UI Fillet radius | `ValueWithUnits` | `CHANGE_RADIUS` | `radius` | 新半径 |
| `reFillet` | FsDoc + UI Reapply fillet | `boolean` | `CHANGE_RADIUS` | `reFillet` | FsDoc 默认 false；UI 默认勾选 |

#### 验收

- 正常：改半径；删除圆角；Reapply fillet 开/关。
- 失败：所选面不是圆角；新半径非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/modify_fillet.htm`

---

### 3.10.8 `PartStudio/delete_part` 删除零件

#### Onshape 语义

删除一个或多个零件/曲面；是参数化操作，生成 Delete Part 特征，可撤销。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 零件或曲面；可多选 | `entities` |
| Composite | 非复合零件时下拉选择无关 | — |

#### 目标接口

```ts
interface opDeleteBodies {
  // ---- FsDoc opDeleteBodies definition map ----
  entities: Array<BodyRef | FaceRef | EdgeRef>; // 传非 body 时删除其所属 body
}
```

#### 字段对齐（FsDoc `opDeleteBodies` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `entities` | FsDoc + UI 选择 | `Query` | 必填 | `entities` | 要删除的 body；传面/边会删除其所属 body |

#### 验收

- 正常：删除单个零件；删除多个；删除曲面。
- 边界：复合零件需先转换为独立零件再删除。
- 失败：实体无效；删除后无剩余 body。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/delete_part.htm`

---

### 3.10.9 `PartStudio/delete_face` 删除面

#### Onshape 语义

删除实体上的面，并选择修复方式：延伸相邻面直到相交（Heal）、用平面封口（Cap），或保留开口（Leave open）。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 要删除的面；可 Create Selection | `deleteFaces` |
| 修复 | Heal / Cap / Leave open | `capVoid`、`leaveOpen` |
| 圆角 | Delete fillet faces | `includeFillet` |

#### 目标接口

```ts
interface opDeleteFace {
  // ---- FsDoc opDeleteFace definition map ----
  deleteFaces: FaceRef[];
  includeFillet: boolean;
  capVoid: boolean;
  leaveOpen?: boolean;      // 默认 false
}
```

#### 字段对齐（FsDoc `opDeleteFace` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `deleteFaces` | FsDoc + UI 选择 | `Query` | 必填 | `deleteFaces` | 要删除的面 |
| `includeFillet` | FsDoc + UI Delete fillet faces | `boolean` | 必填 | `includeFillet` | 同时删除相邻圆角面 |
| `capVoid` | FsDoc + UI Cap | `boolean` | 必填 | `capVoid` | 无法延伸修复时用平面封口 |
| `leaveOpen` | FsDoc + UI Leave open | `boolean` | 可选 | `leaveOpen` | 默认 false；true 时保留开口，可能把实体变成曲面 |

> UI 的三种修复方式映射：Heal = `capVoid=false, leaveOpen=false`；Cap = `capVoid=true, leaveOpen=false`；Leave open = `leaveOpen=true`。

#### 验收

- 正常：Heal；Cap；Leave open；Delete fillet faces。
- 边界：多面选择；Create Selection 关联面。
- 失败：面无效；修复后自交/无法封闭。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/delete_face.htm`

---

### 3.10.10 `PartStudio/move_face` 移动面

#### Onshape 语义

平移、旋转或偏移一个或多个面；Direct Editing 工具。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 要移动的面 | `moveFaces` |
| 方式 | Offset / Translate / Rotate | `transform.kind`（`abstract`） |
| 终止 | Blind / Up to entity | `transform.endBound`、`transform.endRef` |
| 方向 | 方向箭头 / 轴 / Mate connector | `transform.direction`、`transform.axis` |
| 值 | 距离 / 角度 / offset | `transform.distance`、`transform.angle`、`transform.offset` |
| 圆角 | Reapply fillet | `reFillet` |
| 合并 | Merge faces | `mergeFaces` |

#### 目标接口

```ts
interface opMoveFace {
  // ---- FsDoc opMoveFace definition map ----
  moveFaces: FaceRef[];
  transform: FaceMoveTransform;   // FsDoc Transform；`abstract` 归一化
  reFillet?: boolean;             // 默认 false
  mergeFaces?: boolean;           // 默认 true
}

type FaceMoveTransform =
  | { kind: "offset"; distance: NumericInput; opposite?: boolean }
  | {
      kind: "translate";
      direction: DirectionRef;
      distance: NumericInput;
      endBound?: "blind" | "upToEntity";
      endRef?: FaceRef | VertexRef;
      offset?: NumericInput;
      opposite?: boolean;
    }
  | { kind: "rotate"; axis: AxisRef; angle: NumericInput; opposite?: boolean };
```

#### 字段对齐（FsDoc `opMoveFace` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `moveFaces` | FsDoc + UI 选择 | `Query` | 必填 | `moveFaces` | 要移动的面 |
| `transform` | FsDoc + UI 方式 | `Transform` | 必填 | `transform` | `abstract`；Offset/Translate/Rotate 归一化 |
| `reFillet` | FsDoc + UI Reapply fillet | `boolean` | 可选 | `reFillet` | 默认 false |
| `mergeFaces` | FsDoc | `boolean` | 可选 | `mergeFaces` | 默认 true；移除冗余边 |
| — | UI 终止/方向/轴/角度/offset | — | 可选 | `transform.*` | `ui-only`，已折叠进 `FaceMoveTransform` |

#### 验收

- 正常：Offset Blind；Translate Blind；Translate Up to entity；Rotate。
- 边界：Reapply fillet；Merge faces；方向翻转。
- 失败：面无效；方向/轴无效；移动后自交。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/move_face.htm`

---

### 3.10.11 `PartStudio/replace_face` 替换面

#### Onshape 语义

用一个或多个面/曲面的几何替换目标面，可修剪或延伸目标面，并可加偏移。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | Faces to replace | `replaceFaces` |
| 替换源 | Faces to replace with | `templateFace` |
| 偏移 | Offset distance；Opposite direction | `offset`、`oppositeSense` |
| 对齐 | Flip alignment | `oppositeSense` |

#### 目标接口

```ts
interface opReplaceFace {
  // ---- FsDoc opReplaceFace definition map ----
  replaceFaces: FaceRef[];
  templateFace: FaceRef[];
  offset?: NumericInput;
  oppositeSense?: boolean;   // UI Flip alignment
}
```

#### 字段对齐（FsDoc `opReplaceFace` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `replaceFaces` | FsDoc + UI Faces to replace | `Query` | 必填 | `replaceFaces` | 要被替换的面 |
| `templateFace` | FsDoc + UI Faces to replace with | `Query` | 必填 | `templateFace` | 提供替换几何的面 |
| `offset` | FsDoc + UI Offset | `ValueWithUnits` | 可选 | `offset` | 正/负距离 |
| `oppositeSense` | FsDoc + UI Flip alignment | `boolean` | 可选 | `oppositeSense` | 翻转替换面的法向 |

#### 验收

- 正常：单面替换；多面替换；带偏移；Flip alignment。
- 失败：替换面无效；几何无法相交/延伸。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/replace_face.htm`

---

### 3.10.12 `PartStudio/helix` 螺旋线

#### Onshape 语义

沿圆柱/圆锥面、圆边、单轴或 Mate connector 的 Z 轴创建螺旋/涡旋曲线；可用于扫掠生成弹簧。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 类型 | Cylinder/Cone / Circular edge / Axis / Mate connector | `source`（`ui-only`） |
| 输入 | Turns / Pitch / Turns and pitch | `inputType`、`revolutions`、`pitch`（`ui-only`） |
| 起始 | Start angle / Start point | `startCondition`（`ui-only`） |
| 终止 | Height / End point；Flip rounding | `endCondition`（`ui-only`） |
| 方向 | Clockwise / Counterclockwise；Opposite direction | `clockwise` |
| 显示 | Show start and end profiles | `showProfiles`（`ui-only`） |

#### 目标接口

```ts
interface opHelix {
  // ---- FsDoc opHelix definition map ----
  direction: DirectionRef;
  axisStart: PointRef;
  startPoint: PointRef;
  interval: [number, number];     // 以圈数表示的区间
  clockwise: boolean;
  helicalPitch: NumericInput;
  spiralPitch: NumericInput;      // 0 时为圆柱螺旋

  // ---- UI/REST only ----
  source?: FaceRef | EdgeRef | MateConnectorRef;
  inputType?: "turns" | "pitch" | "turnsAndPitch";
  revolutions?: NumericInput;
  pitch?: NumericInput;
  startCondition?: { kind: "startAngle"; angle: NumericInput } | { kind: "startPoint"; point: PointRef };
  endCondition?: { kind: "height"; height: NumericInput } | { kind: "endPoint"; point: PointRef; rounding?: "down" | "up" };
  showProfiles?: boolean;
}
```

#### 字段对齐（FsDoc `opHelix` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `direction` | FsDoc + UI 方向 | `Vector` | 必填 | `direction` | 螺旋轴方向 |
| `axisStart` | FsDoc | `Vector` | 必填 | `axisStart` | 轴上一点 |
| `startPoint` | FsDoc + UI Start point | `Vector` | 必填 | `startPoint` | 不在轴上 |
| `interval` | FsDoc | `Vector` | 必填 | `interval` | 圈数区间，如 `[0, 10]` |
| `clockwise` | FsDoc + UI 旋向 | `boolean` | 必填 | `clockwise` | 沿 direction 看 |
| `helicalPitch` | FsDoc + UI Pitch | `ValueWithUnits` | 必填 | `helicalPitch` | 每圈轴向距离 |
| `spiralPitch` | FsDoc | `ValueWithUnits` | 必填 | `spiralPitch` | 每圈半径变化；0 = 圆柱螺旋 |
| — | UI 类型/输入方式/起止/显示 | — | 可选 | `source`、`inputType`、`revolutions`、`pitch`、`startCondition`、`endCondition`、`showProfiles` | `ui-only` |

#### 验收

- 正常：圆柱面 + Turns；圆锥面 + Pitch；Turns and pitch；圆边；Mate connector 轴。
- 边界：Start angle / Start point；Height / End point；Flip rounding；Show profiles。
- 失败：源面/边无效；startPoint 在轴上；pitch/圈数非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/helix.htm`

---

### 3.10.13 `PartStudio/mate_connector` Mate Connector

#### Onshape 语义

创建局部坐标系实体（显式 Mate Connector），用于装配定位、特征轴选择和下游变换。

#### 可用位置

`Part Studio`、`Assembly`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 坐标系 | 原点、Z 轴、X 轴 | `coordSystem` |
| 所属 | Owner body | `owner` |
| 附着 | Attach to face/body | `attachTo` |
| 来源 | 面/边/顶点 | `originEntities` |

#### 目标接口

```ts
type CoordSystemRef = { origin: PointRef; zAxis: DirectionRef; xAxis?: DirectionRef };

interface opMateConnector {
  // ---- FsDoc opMateConnector definition map ----
  coordSystem: CoordSystemRef;
  owner?: BodyRef;
  attachTo?: FaceRef | BodyRef;
  originEntities?: FaceRef | EdgeRef | VertexRef;
}
```

#### 字段对齐（FsDoc `opMateConnector` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `coordSystem` | FsDoc + UI 坐标系 | `CoordSystem` | 必填 | `coordSystem` | 原点 + Z/X 轴 |
| `owner` | FsDoc + UI Owner | `Query` | 可选 | `owner` | 装配中随 owner 刚性移动 |
| `attachTo` | FsDoc + UI Attach to | `Query` | 可选 | `attachTo` | 附着到面/体，跟随下游变换 |
| `originEntities` | FsDoc | `Query` | 可选 | `originEntities` | 放置所依据的面/边/顶点 |

#### 验收

- 正常：显式 Mate connector；选面/边/顶点定位；设置 Z/X 轴。
- 边界：Owner body；Attach to；装配中随 owner 移动。
- 失败：坐标系无效；Z/X 轴共线；来源实体无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/mate_connector.htm`

---

### 3.10.14 `PartStudio/composite_part` 复合零件

#### Onshape 语义

把选中的零件、曲面、曲线、点组合成一个复合零件；Closed 会消耗成员，Open 保留成员。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 创建 | 选择 bodies；Closed | `opCreateCompositePart.bodies`、`closed` |
| 修改 | 添加/移除成员 | `opModifyCompositePart.toAdd`、`toRemove` |

#### 目标接口

```ts
interface opCreateCompositePart {
  bodies: BodyRef[];
  closed?: boolean;      // 默认 false
}

interface opModifyCompositePart {
  composite: BodyRef;
  toAdd?: BodyRef[];
  toRemove?: BodyRef[];
}
```

#### 字段对齐（FsDoc `opCreateCompositePart` / `opModifyCompositePart` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bodies` | FsDoc + UI 选择 | `Query` | 创建时必填 | `opCreateCompositePart.bodies` | 组成复合零件的 bodies |
| `closed` | FsDoc + UI Closed | `boolean` | 可选 | `opCreateCompositePart.closed` | 默认 false；true 时消耗成员 |
| `composite` | FsDoc | `Query` | 修改时必填 | `opModifyCompositePart.composite` | 要修改的复合零件 |
| `toAdd` | FsDoc | `Query` | 可选 | `opModifyCompositePart.toAdd` | 添加成员 |
| `toRemove` | FsDoc | `Query` | 可选 | `opModifyCompositePart.toRemove` | 移除成员 |

#### 验收

- 正常：Open 复合零件；Closed 复合零件；添加/移除成员。
- 边界：零件/曲面/曲线/点混合；Closed 后成员不可单独选择。
- 失败：成员无效；Closed 复合零件被修改成非法状态。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/composite_part.htm`

### 3.10.15 `PartStudio/decal` 贴图

#### Onshape 语义

在平面或圆柱面上放置图片贴图；可旋转、平移、重定位原点、按宽高缩放。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 图片 | Current document / Other documents / Machine / Image library | `image` |
| 目标面 | 平面或圆柱面 | `face` |
| 旋转 | Angle；Angle opposite direction | `angle`、`flipAngle` |
| 位置 | U shift / V shift；Realign；Placement origin | `uShift`、`vShift`、`realign`、`origin` |
| 对齐 | Reference point；Horizontal reference | `referencePoint`、`horizontalReference` |
| 尺寸 | Width / Height；Maintain aspect ratio | `width`、`height`、`maintainAspectRatio` |

#### 目标接口

```ts
interface decal {
  image: { source: "currentDocument" | "otherDocument" | "machine" | "imageLibrary"; documentId?: string; imageId?: string; filePath?: string };
  face: FaceRef;                       // 平面或圆柱面
  angle?: NumericInput;
  flipAngle?: boolean;
  uShift?: NumericInput;
  vShift?: NumericInput;
  realign?: boolean;
  origin?: MateConnectorRef;
  referencePoint?: PointRef;
  horizontalReference?: FaceRef | EdgeRef | MateConnectorRef;
  width?: NumericInput;
  height?: NumericInput;
  maintainAspectRatio?: boolean;
}
```

#### 验收

- 正常：平面贴图；圆柱面贴图；旋转；U/V 平移；宽高缩放；保持纵横比。
- 边界：Realign + Mate connector；Reference point；Horizontal reference。
- 失败：面类型不支持；图片缺失；宽高非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/decal.htm`

### 3.10.16 `PartStudio/derived` 派生

#### Onshape 语义

把同一或其它文档中的 Part Studio、零件、曲面、曲线、草图、平面、钣金模型或 Mate connector 以关联链接方式插入当前 Part Studio；单向关联。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 源 | 文档/Part Studio/版本/元素与实体 | `source` |
| 放置 | Base origin / Base mate connector | `placement` |
| 位置 | Locations（Mate connector） | `locations` |
| 附加 | Include mate connectors；Flip direction | `includeMateConnectors`、`flipDirection` |

#### 目标接口

```ts
interface importDerived {
  source: {
    documentId?: string;
    partStudioId: string;
    versionId?: string;
    elementId: string;
    entities: Array<BodyRef | FaceRef | CurveRef | SketchRef | PlaneRef | MateConnectorRef>;
  };
  placement?: { kind: "baseOrigin" } | { kind: "baseMateConnector"; ref: MateConnectorRef };
  locations?: MateConnectorRef[];
  includeMateConnectors?: boolean;
  flipDirection?: boolean;
}
```

#### 验收

- 正常：同文档派生；跨文档派生；指定版本；多个实例；Include mate connectors。
- 边界：Base origin / Base mate connector；Locations；Flip direction。
- 失败：源缺失；无权限；版本无效。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/derived.htm`

### 3.10.17 `PartStudio/move_boundary` 移动边界

#### Onshape 语义

移动曲面的边界边，以延伸或修剪曲面；支持 Blind / Up to face / Up to part or surface / Up to vertex。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 选择 | 曲面或边界边 | `entities` |
| 终止 | Blind / Up to face / Up to part/surface / Up to vertex | `endBound`、`endRef` |
| 值 | Distance（负值修剪）；Offset（Up to 条件） | `distance`、`offset` |
| 方向 | Opposite direction | `opposite` |
| 传播 | Tangent propagation | `tangentPropagation` |
| 连续性 | Maintain curvature | `maintainCurvature` |

#### 目标接口

```ts
interface MoveBoundaryTarget {
  entities: Array<EdgeRef | SurfaceRef>;
  endBound: "blind" | "upToFace" | "upToPart" | "upToVertex";
  distance?: NumericInput;            // blind；负值修剪
  endRef?: FaceRef | BodyRef | VertexRef;
  offset?: NumericInput;              // Up to 条件的偏移
  opposite?: boolean;
  tangentPropagation?: boolean;
  maintainCurvature?: boolean;
}
```

#### 验收

- 正常：Blind 延伸；Blind 负值修剪；Up to face；Up to part/surface；Up to vertex；Offset。
- 边界：Tangent propagation；Maintain curvature；Opposite direction。
- 失败：边界边无效；目标不可达；曲面无法延伸/修剪。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/move_boundary.htm`

### 3.10.18 `PartStudio/add_custom_features` 添加自定义特征

#### Onshape 语义

把其它文档中的 FeatureScript 自定义特征加入当前 Part Studio 的特征工具栏；按文档版本链接，可插入全部顶层特征或单个特征。

#### 可用位置

`Part Studio`。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| 源文档 | FeatureScript samples / 标准过滤器 / 搜索 / 文档 URL | `documentId`、`versionId` |
| Feature Studio | 选择包含自定义特征的 Feature Studio | `featureStudioId` |
| 特征 | 顶层图标（全部）或单个特征 | `featureIds` |

#### 目标接口

```ts
interface CustomFeatureTarget {
  documentId?: string;
  versionId?: string;          // 默认最新版本
  featureStudioId?: string;
  featureIds?: string[];       // 省略 = 插入该 Feature Studio 的全部顶层特征
}
```

#### 验收

- 正常：插入全部顶层特征；插入单个特征；跨文档；指定版本。
- 边界：无版本时可请求所有者创建；权限不足时不可用。
- 失败：文档/Feature Studio 无效；无写权限。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/add_custom_features.htm`

---

## 3.11 F2 曲面与曲线（P4.1）

> 以下为 Onshape 曲面/曲线工具的目标接口。

| 工具 | Onshape 语义/选项 | 目标接口要点 |
|---|---|---|
| Boundary Surface | 多方向边界 + 边界条件（G0–G3 等） | `opBoundarySurface { uProfileSubqueries, vProfileSubqueries, uDerivativeInfo, vDerivativeInfo }` |
| Constrained Surface | 受约束曲面 | `opConstrainedSurface { points, tolerance, smooth }` |
| Fill | 封闭边界填充曲面 | `opFillSurface { edgesG0, edgesG1, edgesG2, guideVertices }` |
| Ruled Surface | 沿边/曲线生成直纹面 | `opRuledSurface { path, width, ruledSurfaceType, angle }` |
| Mutual Trim | 曲面互剪 | `mutualTrim { surfaces }` |
| Offset Surface | 曲面偏移 | `offsetSurface { surface, distance }` |
| Curve Pattern | 曲线阵列 | `curvePattern { curves, pattern }` |
| 3D Fit Spline | 3D 拟合样条 | `opFitSpline { points, startDerivative, endDerivative }` |
| Bridging Curve | 两曲线间桥接 | `bridgingCurve { curves, continuity }` |
| Composite Curve | 合并曲线 | `compositeCurve { curves }` |
| Edit Curve | 编辑曲线控制点/阶数 | `editCurve { curve, edits }` |
| Intersection Curve | 两曲面/面交线 | `intersectionCurve { group1, group2, approximate? }`（字段待对齐） |
| Isocline | 等倾线 | `opCreateIsocline { faces, direction, angle }` |
| Isoparametric Curve | 等参曲线 | `opCreateCurvesOnFace { curveDefinition, showCurves }` |
| Offset Curve | 曲线偏移 | `offsetCurveOnFace { curve, distance }` |
| Projected Curve | 曲线投影 | `projectCurves { curve, target }` |
| Routing Curve | 布线曲线 | `routingCurve { points, tangents }` |
| Trim Curve | 曲线修剪 | `trimCurve { curve, boundary }` |

来源：`https://cad.onshape.com/help/Content/PartStudio/{boundary_surface,constrained_surface,fill,ruled_surface,mutual_trim,offset_surface,curve_pattern,3d_fit_spline,bridging_curve,composite_curve,edit_curve,intersection_curve,isocline,isoparametric_curve,offset_curve,projected_curve,routing_curve,trim_curve}.htm`

### 3.11.1 `PartStudio/boundary_surface` 边界曲面

#### Onshape 语义

由 U/V 边界轮廓创建或添加曲面；每个轮廓可选边界条件与 Magnitude。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add | `operation`（`ui-only`） |
| U profile | 一条或多条草图曲线/曲线轮廓；每个可选边界条件 | `uProfileSubqueries` |
| V profile | 同上 | `vProfileSubqueries` |
| Boundary condition | None / Normal to profile / Tangent to profile / Match tangent / Match curvature / Normal direction / Tangent direction | `uDerivativeInfo`、`vDerivativeInfo` |
| Magnitude | 正/负，按轮廓调整形状 | `SurfaceBoundaryCondition.magnitude` |
| Faces | Match tangent/curvature 的相邻面 | `SurfaceBoundaryCondition.faces` |
| Display | Show isocurves + Count | `showIsocurves`、`curveCount` |
| Merge | Merge with all / Merge scope | `mergeScope`（`ui-only`） |

#### 目标接口

```ts
interface opBoundarySurface {
  // ---- FsDoc opBoundarySurface definition map ----
  uProfileSubqueries: CurveRef[];          // 有序；最多 2 条
  vProfileSubqueries?: CurveRef[];
  uDerivativeInfo?: Array<{ profileIndex: number; condition: SurfaceBoundaryCondition }>;
  vDerivativeInfo?: Array<{ profileIndex: number; condition: SurfaceBoundaryCondition }>;
  showIsocurves?: boolean;
  curveCount?: number;                     // 默认 10
  useProfileApproximation?: boolean;       // 默认 true

  // ---- UI/REST only ----
  operation: "new" | "add";
  mergeScope?: SurfaceRef[] | "all";
}

type SurfaceBoundaryCondition =
  | { kind: "none" }
  | { kind: "normalToProfile"; magnitude?: NumericInput }
  | { kind: "tangentToProfile"; magnitude?: NumericInput }
  | { kind: "matchTangent"; magnitude?: NumericInput; faces?: FaceRef[] }
  | { kind: "matchCurvature"; magnitude?: NumericInput; faces?: FaceRef[] }
  | { kind: "normalDirection"; direction: DirectionRef; magnitude?: NumericInput }
  | { kind: "tangentDirection"; direction: DirectionRef; magnitude?: NumericInput };
```

#### 字段对齐（FsDoc `opBoundarySurface` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `uProfileSubqueries` | FsDoc + UI U profile | `array` | 必填 | `uProfileSubqueries` | 最多 2 条；边或 wire body |
| `vProfileSubqueries` | FsDoc + UI V profile | `array` | 可选 | `vProfileSubqueries` | 最多 2 条 |
| `uDerivativeInfo` | FsDoc + UI Boundary condition | `array` | 可选 | `uDerivativeInfo` | 每项含 profileIndex 与条件 |
| `vDerivativeInfo` | FsDoc | `array` | 可选 | `vDerivativeInfo` | 同上 |
| `showIsocurves` | FsDoc + UI Display | `boolean` | 可选 | `showIsocurves` | 默认 false |
| `curveCount` | FsDoc | `number` | 可选 | `curveCount` | 默认 10 |
| `useProfileApproximation` | FsDoc | `boolean` | 可选 | `useProfileApproximation` | 默认 true |
| — | UI/REST Result / Merge | — | 可选 | `operation`、`mergeScope` | `ui-only` |

#### 验收

- 正常：U/V 各一条 None；Normal/Tangent to profile；Match tangent/curvature + Faces；Normal/Tangent direction + Magnitude。
- 边界：多 U/V 轮廓；Show isocurves；Merge。
- 失败：U/V 缺失；轮廓无效；条件与几何不匹配。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/boundary_surface.htm`

### 3.11.2 `PartStudio/fill` 填充曲面

#### Onshape 语义

用闭合边界链填充曲面；可用点/曲线引导，控制连续性。

#### 参数与选项

| 组 | Onshape 选项 | 目标字段 |
|---|---|---|
| Result | New / Add | `operation`（`ui-only`） |
| Boundary | 边、曲面、草图/3D 曲线；必须闭合链；Create selection 可用 | `edgesG0`、`edgesG1`、`edgesG2` |
| Continuity | Position（G0）/ Tangency（G1）/ Curvature（G2）；可指定 Adjacent faces | 由 `edgesG0/G1/G2` 分组表达 |
| Guides | 点/顶点/曲线；Curves：Sampled（Sample size）/ Precise | `guideVertices`；曲线引导为 `guides`（`ui-only`） |
| Display | Show isocurves + Count | `showIsocurves`、`curveCount` |
| 闭合面 | Add 且结果封闭时自动生成实体 | `operation=add` |

#### 目标接口

```ts
interface opFillSurface {
  // ---- FsDoc opFillSurface definition map ----
  edgesG0?: EdgeRef[];          // 位置连续边界
  edgesG1?: EdgeRef[];          // 相切连续边界
  edgesG2?: EdgeRef[];          // 曲率连续边界
  guideVertices?: VertexRef[];  // 曲面需插值的顶点
  showIsocurves?: boolean;      // 默认 false
  curveCount?: number;          // 默认 10

  // ---- UI/REST only ----
  operation: "new" | "add";
  adjacentFaces?: FaceRef[];    // Continuity = Adjacent faces
  guides?: Array<
    | { kind: "point"; point: PointRef }
    | { kind: "curve"; curve: CurveRef; method: "sampled" | "precise"; sampleSize?: number }
  >;
}
```

#### 字段对齐（FsDoc `opFillSurface` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `edgesG0` | FsDoc + UI Continuity=Position | `Query` | 至少一组边界 | `edgesG0` | 位置约束边 |
| `edgesG1` | FsDoc + UI Continuity=Tangency | `Query` | 同上 | `edgesG1` | 相切约束边 |
| `edgesG2` | FsDoc + UI Continuity=Curvature | `Query` | 同上 | `edgesG2` | 曲率约束边 |
| `guideVertices` | FsDoc + UI Guides（点） | `Query` | 可选 | `guideVertices` | 插值顶点 |
| `showIsocurves` | FsDoc + UI Display | `boolean` | 可选 | `showIsocurves` | 默认 false |
| `curveCount` | FsDoc | `number` | 可选 | `curveCount` | 默认 10 |
| — | UI/REST Result / Adjacent faces / 曲线引导 | — | 可选 | `operation`、`adjacentFaces`、`guides` | `ui-only` |

#### 验收

- 正常：闭合边界 Position；Tangency/Curvature；Guide 点；Guide 曲线 Sampled/Precise。
- 边界：多段边界；Adjacent faces；Show isocurves。
- 失败：边界不闭合；Guide 不与边界接触（Precise）；连续性条件与几何不匹配。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/fill.htm`

### 3.11.3 `PartStudio/offset_surface` 偏移曲面

#### Onshape 语义

对现有面、曲面或草图区域做偏移生成新曲面；距离 0 表示原位复制。

#### 参数与选项

| 组 | Onshape 选项 |
|---|---|
| 选择 | Faces / surfaces / sketch regions |
| Distance | 偏移距离；0 = 原位复制 |
| Direction | Opposite offset direction |

#### 目标接口

```ts
interface offsetSurface {
  entities: Array<FaceRef | SurfaceRef | SketchRegionRef>;
  distance: NumericInput;
  oppositeDirection?: boolean;
}
```

#### 验收

- 正常：单面偏移；多面偏移；曲面/草图区域；距离 0 复制。
- 边界：Opposite direction。
- 失败：无有效面/曲面；距离非法。

#### 来源

`https://cad.onshape.com/help/Content/PartStudio/offset_surface.htm`

### 3.11.4 `PartStudio/constrained_surface` 约束曲面

#### Onshape 语义

用点或网格数据在给定容差内创建曲面；可显示偏差、优化性能或光滑度。

#### 目标接口

```ts
interface opConstrainedSurface {
  // ---- FsDoc opConstrainedSurface definition map ----
  points: Array<{ point: PointRef; normal?: DirectionRef }>;
  tolerance?: NumericInput;          // 默认 1e-6 m
  smooth?: boolean;                 // 默认 false
  references?: unknown;             // Onshape internal

  // ---- UI/REST only / 归一化 ----
  source?: { kind: "points"; flipNormal?: boolean } | { kind: "mesh"; meshes: Array<MeshRef | FaceRef> };
  optimize?: "performance" | "smoothness"; // 与 smooth 互转
}
```

#### 字段对齐（FsDoc `opConstrainedSurface` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc + UI 点/网格 | `array` | 必填 | `points` | 每项含 point，可选 normal |
| `tolerance` | FsDoc | `ValueWithUnits` | 可选 | `tolerance` | 默认 1e-6 m |
| `smooth` | FsDoc + UI 优化模式 | `boolean` | 可选 | `smooth` / `optimize` | true=光滑，false=性能 |
| `references` | FsDoc | `Query` | 可选 | `references` | Onshape internal |
| — | UI 源类型/网格/翻转法向 | — | 可选 | `source` | `ui-only` |

#### 验收

- 正常：点曲面 + 法向；网格曲面；容差；优化模式。
- 失败：点不足；网格无效；容差非法。

#### 来源

`constrained_surface.htm`

### 3.11.5 `PartStudio/ruled_surface` 直纹面

#### Onshape 语义

沿边/草图线/曲线生成直纹面；支持 Normal/Tangent/Aligned with direction/Angled from direction。

#### 目标接口

```ts
interface opRuledSurface {
  // ---- FsDoc opRuledSurface definition map ----
  path: Array<EdgeRef | SketchRef | CurveRef>;
  cornerType?: "spun" | "extended" | "lofted" | "none";
  useCubicInterpolation?: boolean;        // 默认 true
  width: NumericInput;
  ruledSurfaceType: "normal" | "tangent" | "alignedWithVector" | "angleFromFace";
  ruledDirection?: DirectionRef;          // alignedWithVector 时必填
  angle?: NumericInput;                   // 默认 0
  referenceFaces?: FaceRef[];             // angleFromFace 时必填
  vertexOverrides?: Array<{ vertex: VertexRef; ruledDirection?: DirectionRef; width?: NumericInput; angleFromFaces?: NumericInput; upToEntity?: FaceRef }>;
  manipulatorPositions?: Array<{ edge: EdgeRef; parameter: number }>;

  // ---- UI/REST only ----
  reverseAngle?: boolean;
  reverseDistance?: boolean;
  showRuledLines?: { count: number };     // 1..100，默认 40
}
```

#### 字段对齐（FsDoc `opRuledSurface` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `path` | FsDoc + UI 边/曲线 | `Query` | 必填 | `path` | 形成直纹面的路径边 |
| `cornerType` | FsDoc + UI Corner type | `RuledSurfaceCornerType` | 可选 | `cornerType` | 默认 SPUN |
| `useCubicInterpolation` | FsDoc | `boolean` | 可选 | `useCubicInterpolation` | 默认 true |
| `width` | FsDoc + UI Distance | `ValueWithUnits` | 必填 | `width` | 直纹面宽度 |
| `ruledSurfaceType` | FsDoc + UI 类型 | `RuledSurfaceType` | 必填 | `ruledSurfaceType` | Normal/Tangent/Aligned/Angle |
| `ruledDirection` | FsDoc | `Vector` | ALIGNED_WITH_VECTOR | `ruledDirection` | — |
| `angle` | FsDoc + UI Angle | `ValueWithUnits` | 可选 | `angle` | 默认 0 |
| `referenceFaces` | FsDoc | `Query` | ANGLE_FROM_FACE | `referenceFaces` | 参考面 |
| `vertexOverrides` | FsDoc + UI Vertex overrides | `map` | 可选 | `vertexOverrides` | 每顶点覆盖 |
| `vertex` | FsDoc `vertexOverrides` 子字段 | `Query` | 每项 | `vertexOverrides[].vertex` | 覆盖点 |
| `angleFromFaces` | FsDoc `vertexOverrides` 子字段 | `ValueWithUnits` | 可选 | `vertexOverrides[].angleFromFaces` | 局部角度 |
| `upToEntity` | FsDoc `vertexOverrides` 子字段 | `Query` | 可选 | `vertexOverrides[].upToEntity` | 触达实体 |
| `manipulatorPositions` | FsDoc | `map` | 可选 | `manipulatorPositions` | 内部 manipulator |
| `edge` | FsDoc `manipulatorPositions` 子字段 | `Query` | 每项 | `manipulatorPositions[].edge` | 路径边 |
| `parameter` | FsDoc `manipulatorPositions` 子字段 | `number` | 每项 | `manipulatorPositions[].parameter` | 边上参数 |
| — | UI Reverse / Show ruled lines | — | 可选 | `reverseAngle`、`reverseDistance`、`showRuledLines` | `ui-only` |

#### 验收

- 正常：四种类型；Angle/Distance；Vertex overrides；Cubic interpolation；Show ruled lines；四种 corner。
- 失败：无边/曲线；方向无效；距离/角度非法。

#### 来源

`ruled_surface.htm`

### 3.11.6 `PartStudio/mutual_trim` 互剪

#### Onshape 语义

通过延伸交线互剪两组相邻曲面；每组可选保留侧；可合并或保留全部裁剪面。

#### 目标接口

```ts
interface mutualTrim {
  first: SurfaceRef[];
  second: SurfaceRef[];
  keepOppositeSide: { first?: boolean; second?: boolean };
  merge: boolean;
}
```

#### 验收

- 正常：两组互剪；翻转保留侧；Merge/不 Merge。
- 失败：曲面不相邻/不相交；组无效。

#### 来源

`mutual_trim.htm`

### 3.11.7 `PartStudio/curve_pattern` 曲线阵列

#### Onshape 语义

沿草图曲线/相邻曲线/实体边/线框边按选择顺序复制 Part/Face/Feature。

#### 目标接口

```ts
interface curvePattern {
  scope: "part" | "feature" | "face";
  entities: Array<BodyRef | FeatureRef | FaceRef>;
  path: Array<CurveRef | EdgeRef>;
  count: number;
  operation?: "new" | "add" | "remove" | "intersect";
  skipInstances?: number[];
  reapplyFeatures?: boolean;
  mergeScope?: BodyRef[] | "all";
}
```

#### 验收

- 正常：Part/Feature/Face；多段路径；Skip；Reapply；Merge。
- 失败：路径无效；count < 1；路径不连续。

#### 来源

`curve_pattern.htm`

### 3.11.8 `PartStudio/3d_fit_spline` 3D 拟合样条

#### Onshape 语义

通过顶点或边/曲线序列拟合 3D 样条；可闭合、起止方向、曲率匹配、近似简化。

#### 目标接口

```ts
interface opFitSpline {
  // ---- FsDoc opFitSpline definition map ----
  points: PointRef[];                       // 首尾相同即闭合
  parameters?: number[];
  startDerivative?: DirectionRef;
  endDerivative?: DirectionRef;
  start2ndDerivative?: DirectionRef;
  end2ndDerivative?: DirectionRef;
  derivatives?: Array<{ index: number; derivative: DirectionRef }>;
  hasTargetLength?: boolean;                // 默认 false
  targetLength?: NumericInput;              // hasTargetLength=true 时使用

  // ---- UI/REST only / 归一化 ----
  source?: { kind: "vertices" } | { kind: "edges"; curves: Array<EdgeRef | CurveRef> };
  closed?: boolean;                         // 等价于 points 首尾相同
  startDirection?: { direction: DirectionRef; magnitude?: NumericInput; matchCurvature?: boolean; opposite?: boolean };
  endDirection?: { direction: DirectionRef; magnitude?: NumericInput; matchCurvature?: boolean; opposite?: boolean };
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean; showDeviation?: boolean };
}
```

#### 字段对齐（FsDoc `opFitSpline` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc + UI 点 | `array` | 必填 | `points` | 首尾相同即闭合 |
| `parameters` | FsDoc | `array` | 可选 | `parameters` | 对应点的参数 |
| `startDerivative` | FsDoc + UI Start direction | `Vector` | 可选 | `startDerivative` / `startDirection` | 起点一阶导 |
| `endDerivative` | FsDoc | `Vector` | 可选 | `endDerivative` / `endDirection` | 终点一阶导；闭合时忽略 |
| `start2ndDerivative` | FsDoc | `Vector` | 可选 | `start2ndDerivative` | 起点二阶导 |
| `end2ndDerivative` | FsDoc | `Vector` | 可选 | `end2ndDerivative` | 终点二阶导 |
| `derivatives` | FsDoc | `map` | 可选 | `derivatives` | 非端点导 |
| `hasTargetLength` | FsDoc | `boolean` | 可选 | `hasTargetLength` | 默认 false |
| `targetLength` | FsDoc | `ValueWithUnits` | `hasTargetLength=true` | `targetLength` | — |
| — | UI 源=边/曲线、Closed、Approximate | — | 可选 | `source`、`closed`、`approximate` | `ui-only` / `abstract` |

#### 验收

- 正常：顶点序列；边/曲线序列；闭合；起止方向；近似。
- 失败：点不足；序列不连续；近似参数非法。

#### 来源

`3d_fit_spline.htm`

### 3.11.9 `PartStudio/bridging_curve` 桥接曲线

#### Onshape 语义

连接任意两点/顶点/Mate connector；可匹配切线/位置/曲率/G3 流；支持 Magnitude/bias 或 Control points。

#### 目标接口

```ts
interface bridgingCurve {
  start: { point: PointRef; face?: FaceRef; continuity: "matchTangent" | "matchPosition" | "matchCurvature" | "matchFlow" };
  end: { point: PointRef; face?: FaceRef; continuity: "matchTangent" | "matchPosition" | "matchCurvature" | "matchFlow" };
  method: { kind: "magnitude"; value: NumericInput } | { kind: "controlPoints"; editControlPoints?: boolean; magnitude?: NumericInput; startCurvatureOffset?: NumericInput };
}
```

#### 验收

- 正常：四种连续性；Magnitude；Control points；Edit control points。
- 失败：起终点无效；连续性条件与几何不匹配。

#### 来源

`bridging_curve.htm`

### 3.11.10 `PartStudio/composite_curve` 复合曲线

#### Onshape 语义

把多条相邻边/草图/曲线合并为一条 Curve；不消耗源实体；可按近似参数简化。

#### 目标接口

```ts
interface compositeCurve {
  entities: Array<EdgeRef | SketchRef | CurveRef>;
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean; showDeviation?: boolean };
}
```

#### 验收

- 正常：相邻实体合并；多组曲线；近似；保留源实体。
- 失败：不连续/重叠；近似失败。

#### 来源

`composite_curve.htm`

### 3.11.11 `PartStudio/edit_curve` 编辑曲线

#### Onshape 语义

对曲线做近似、升阶、平面化、控制点编辑，保持下游关联。

#### 目标接口

```ts
interface editCurve {
  curve: CurveRef;
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean };
  elevate?: { targetDegree: number };
  planarize?: { plane: PlaneRef | MateConnectorRef; lockEnds?: boolean };
  editControlPoints?: Array<{ index: number; offset?: Vec3; weight?: NumericInput; reference?: PointRef }>;
}
```

#### 验收

- 正常：Approximate/Elevate/Planarize/Edit control points；保持下游关联。
- 失败：曲线无效；平面不合法；控制点索引越界。

#### 来源

`edit_curve.htm`

### 3.11.12 `PartStudio/intersection_curve` 交线

#### Onshape 语义

在两组曲面/面/平面/零件相交处创建 3D 曲线；同组内不相交。

#### 目标接口

```ts
// FsDoc 有同名 feature 函数 intersectionCurve；但 definition 字段未在 FsDoc 展开。
// 以下字段是规范归一化（abstract），待 REST/FeatureScript 证据对齐。
interface intersectionCurve {
  group1: Array<SurfaceRef | FaceRef | PlaneRef | BodyRef>; // abstract
  group2: Array<SurfaceRef | FaceRef | PlaneRef | BodyRef>; // abstract
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean; showDeviation?: boolean }; // abstract
}
```

#### 验收

- 正常：两组相交；多曲线；近似。
- 失败：组内相交/两组不相交；组为空。

#### 来源

`intersection_curve.htm`

### 3.11.13 `PartStudio/isocline` 等倾线

#### Onshape 语义

在斜面上按相对参考方向的给定角度生成等倾线；可沿等倾线分割面。

#### 目标接口

```ts
interface opCreateIsocline {
  // ---- FsDoc opCreateIsocline definition map ----
  faces: FaceRef[];
  direction: DirectionRef;
  angle: NumericInput;               // (-90, 90) 度

  // ---- UI/REST only ----
  oppositeDirection?: boolean;
  split?: boolean;
}
```

#### 字段对齐（FsDoc `opCreateIsocline` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `faces` | FsDoc + UI 面 | `Query` | 必填 | `faces` | 要生成等倾线的面 |
| `direction` | FsDoc | `Vector` | 必填 | `direction` | 参考方向 |
| `angle` | FsDoc | `ValueWithUnits` | 必填 | `angle` | (-90, 90) 度 |
| — | UI Opposite direction / Split | — | 可选 | `oppositeDirection`、`split` | `ui-only` |

#### 验收

- 正常：单面/多面；方向/反向；角度；Split。
- 失败：面无斜率；方向无效；角度非法。

#### 来源

`isocline.htm`

### 3.11.14 `PartStudio/isoparametric_curve` 等参曲线

#### Onshape 语义

沿面/曲面 U 或 V 方向生成曲线；可等距（Instance count）或按位置（0–1 / 点）。

#### 目标接口

```ts
interface opCreateCurvesOnFace {
  // ---- FsDoc opCreateCurvesOnFace definition map ----
  curveDefinition: Array<{
    face: FaceRef | SurfaceRef;
    direction: "U" | "V";
    placement: { kind: "equalSpacing"; count: number } | { kind: "positions"; positions: Array<{ location?: number; point?: PointRef }> };
  }>;
  showCurves?: boolean;              // 预览中着色显示
  skipTrim?: boolean;                // 不按面边界裁剪
  useFaceParameter?: boolean;        // Onshape internal
}
```

#### 字段对齐（FsDoc `opCreateCurvesOnFace` definition map）

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `curveDefinition` | FsDoc + UI 面/U-V/放置 | `array` | 必填 | `curveDefinition` | 每个面一组曲线定义 |
| `showCurves` | FsDoc + UI Display | `boolean` | 可选 | `showCurves` | 默认 false |
| `skipTrim` | FsDoc | `boolean` | 可选 | `skipTrim` | 默认 false |
| `useFaceParameter` | FsDoc | `boolean` | 可选 | `useFaceParameter` | Onshape internal |

#### 验收

- 正常：U/V；等距；位置；多点。
- 失败：面无 UV；位置越界；计数 < 1。

#### 来源

`isoparametric_curve.htm`

### 3.11.15 `PartStudio/offset_curve` 偏移曲线

#### Onshape 语义

沿周围面的边偏移生成/延伸/分割曲线；Geodesic/Euclidean；Gap fill；Scope；Trim；近似。

#### 目标接口

```ts
interface offsetCurveOnFace {
  edges: Array<EdgeRef | CurveRef>;
  distance: NumericInput;
  offsetType: "geodesic" | "euclidean";
  flip?: boolean;
  gapFill?: "linear" | "round";
  scope?: "offsetAndExtend" | "offsetExtendAndSplit";
  trim?: { equal?: boolean; value?: NumericInput };
  targets?: FaceRef[];
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean; showDeviation?: boolean };
}
```

#### 验收

- 正常：Geodesic/Euclidean；Gap fill；两种 Scope；Trim/Equal trim；Targets；近似。
- 失败：边无效；偏移自交；Targets 不包含源面。

#### 来源

`offset_curve.htm`

### 3.11.16 `PartStudio/projected_curve` 投影曲线

#### Onshape 语义

两草图投影相交，或曲线投影到面；投影需连续相交。

#### 目标接口

```ts
interface projectCurves {
  mode: "twoSketches" | "curveToFace";
  firstSketch?: SketchRef;
  secondSketch?: SketchRef;
  curve?: CurveRef;
  direction?: { kind: "normalToTarget" } | { kind: "direction"; ref: DirectionRef };
  target?: FaceRef;
  approximate?: { targetDegree: number; maxControlPoints: number; tolerance: NumericInput; keepStartDerivative?: boolean; keepEndDerivative?: boolean };
}
```

#### 验收

- 正常：两草图；Curve to face + Normal/Direction；Target；近似。
- 失败：投影不相交/不连续；目标面无效。

#### 来源

`projected_curve.htm`

### 3.11.17 `PartStudio/routing_curve` 布线曲线

#### Onshape 语义

跨一个或多个平面创建多点 3D 路径；支持插值样条/折线/弯管半径。

#### 目标接口

```ts
interface routingCurve {
  points: Array<{ position: Vec3; bendRadius?: NumericInput }>;
  curveType: "interpolatedSpline" | "polyline";
  bendRadius?: NumericInput;
  targetLength?: NumericInput;
}
```

#### 验收

- 正常：插值样条；折线；Bend radius；Target length。
- 失败：点不足；弯管半径非法；目标长度不可达。

#### 来源

`routing_curve.htm`

### 3.11.18 `PartStudio/trim_curve` 修剪曲线

#### Onshape 语义

按距离或边界修剪/延伸曲线；支持边界实体/Mate connector、Help point、反向。

#### 目标接口

```ts
interface trimCurve {
  curves: CurveRef[];
  mode: "trim" | "extend";
  upTo?: { kind: "entity"; ref: CurveRef | FaceRef | EdgeRef | PlaneRef } | { kind: "mateConnector"; ref: MateConnectorRef };
  helpPoint?: PointRef;
  oppositeDirection?: boolean;
}
```

#### 验收

- 正常：Trim/Extend；Up to entity/Mate connector；Help point；Opposite direction。
- 失败：曲线不与边界相交；边界无效。

#### 来源

`trim_curve.htm`

---

## 3.12 F3 钣金与框架（P5.1）

> 以下为 Onshape 钣金/框架工具的目标接口。

| 工具 | Onshape 语义/选项 | 目标接口要点 |
|---|---|---|
| Sheet Metal Model | 转换为钣金/拉伸/加厚；折弯表/展开 | `sheetMetalStart { body, thickness, bendTable }` |
| Sheet Metal Bend | 折弯；角度/半径/方向 | `sheetMetalBend { edge, angle, radius }` |
| Sheet Metal Bend Relief | 折弯释放槽 | `sheetMetalBendRelief { edge, type, size }` |
| Sheet Metal Corner | 角接 | `sheetMetalCorner { edges, type }` |
| Sheet Metal Corner Break | 角断裂 | `sheetMetalCornerBreak { corner, size }` |
| Sheet Metal Flange | 法兰 | `sheetMetalFlange { edge, length, angle }` |
| Sheet Metal Form | 成形工具 | `FormTarget { face, tool }` |
| Sheet Metal Hem | 折边 | `HemTarget { edge, type, length }` |
| Sheet Metal Jog | 错折 | `sheetMetalJog { edge, offset }` |
| Sheet Metal Modify Joint | 修改接缝 | `JointTarget { edge, gap }` |
| Sheet Metal Loft | 钣金放样 | `sheetMetalLoft { sections }` |
| Sheet Metal Make Joint | 创建接缝 | `sheetMetalMakeJoint { edges }` |
| Sheet Metal Tab | 钣金标签 | `TabTarget { edge, length }` |
| Sheet Metal Table and Flat View | 折弯表/展开图 | `sheetMetalUnfold { body }` |
| Finish Sheet Metal Model | 结束钣金模型 | `sheetMetalEnd { body }` |
| Flex PCB Model | 柔性 PCB 模型 | `FlexPcbTarget { body }` |
| Finish Flex PCB Model | 结束 Flex PCB | `pcbEnd { body }` |
| Frame | 框架；截面/路径/角型 | `frame { path, profile, corner }` |
| Frame Trim | 框架修剪 | `frameTrim { frame, boundary }` |
| Gusset | 角撑 | `gusset { faces, size }` |
| End cap | 端盖 | `endcap { frameEnd }` |
| Cut List | 切割清单 | `cutlist { body }` |

来源：`https://cad.onshape.com/help/Content/PartStudio/{sheet_metal_*,frame,frame_trim,gusset,end_cap,cut_list,flex_pcb_model,finish_flex_pcb_model}.htm`

### 3.12.1 `PartStudio/sheet_metal_model` 钣金模型

#### Onshape 语义

把现有零件转换为钣金，或对草图/面加厚生成钣金；折弯/接缝生成钣金表与展开图。

#### 参数与选项（Extrude / Relief，2026-12-03 以 Onshape 产品实测为准）

- **Extrude 端型**：Blind / Up to next / Up to face / Up to part / Up to vertex；**没有 Through all**。
- **Symmetric**：只在 **Blind** 端型下出现；切换为 Up to next 等端型后不再渲染。
- **Relief → Bend relief depth scale**：`1.00–5.00`；**Width scale**：`0.0625–2.00`。
- 证据：`docs/reference/onshape/live-evidence/conflict-adjudication-2026-12-03/sheet-metal-extrude-endbound.json`、`bend-relief-depth-scale.json`。

#### 目标接口

```ts
interface sheetMetalStart {
  mode: "convert" | "extrude" | "thicken";
  entities: BodyRef[] | SketchRegionRef[] | FaceRef[];
  excludeFaces?: FaceRef[];
  bendEdges?: EdgeRef[];
  includeBends?: boolean;
  keepInputParts?: boolean;
  thickness: NumericInput;
  thicknessDirection?: "forward" | "backward";
  bendRadius: NumericInput;
  flipDirection?: boolean;
  endBound?: "blind" | "upToNext" | "upToFace" | "upToPart" | "upToVertex"; // extrude；无 throughAll
  symmetric?: boolean;             // 仅 endBound=blind
  material?: string;
  relief?: {
    type?: string;                 // Rectangle/Obround/Tear；Sized 或 Scaled
    depthScale?: NumericInput;     // 1.00–5.00
    widthScale?: NumericInput;     // 0.0625–2.00
  };
}
```

#### 验收

- 正常：Convert/Extrude/Thicken；折弯边/接缝；Include bends；Keep input；厚度/半径/方向；Material/Relief。
- 正常：Extrude + Blind + Symmetric；Extrude + Up to next（Symmetric 不可用）；Relief 深度比例 3.00。
- 失败：Extrude 指定 Through all；Up to next + Symmetric；深度比例越界（<1.00 或 >5.00）。
- 失败：无可转换体；折弯边无效；厚度/半径非法。

#### 来源

`sheet_metal_model.htm`

### 3.12.2 `PartStudio/sheet_metal_bend` 钣金折弯

#### Onshape 语义

沿参考线折弯钣金面；可控制折弯对齐、角度、K 因子/半径。

#### 目标接口

```ts
interface sheetMetalBend {
  bendLine: EdgeRef | SketchRef;
  face: FaceRef;
  holdOppositeSide?: boolean;
  alignment: "bendLine" | "holdLine" | "holdOtherLine" | "inner" | "outer" | "middle";
  angleControl: { kind: "angle"; value: NumericInput } | { kind: "alignToGeometry"; ref: DirectionRef } | { kind: "angleFromDirection"; direction: DirectionRef; angle: NumericInput };
  bendRadius?: NumericInput;
  kFactor?: NumericInput;
}
```

#### 验收

- 正常：参考线/面；对齐六种；角度三种；自定义半径/K 因子。
- 失败：参考线/面无效；角度非法；非钣金面。

#### 来源

`sheet_metal_bend.htm`

### 3.12.3 `PartStudio/sheet_metal_bend_relief` 折弯释放

#### Onshape 语义

在折弯端部创建释放槽，控制类型/尺寸。

#### 目标接口

```ts
interface sheetMetalBendRelief {
  edge: EdgeRef;
  type: string;               // Square/Rectangle/Obround；Sized 或 Scaled；Tear
  size?: NumericInput;        // Sized 类型
  depthScale?: NumericInput;  // Scaled 类型；1.00–5.00
  widthScale?: NumericInput;  // Scaled 类型；0.0625–2.00
}
```

#### 验收

- 正常：类型/尺寸；释放槽生成；Scaled 深度比例 3.00。
- 失败：边无效；尺寸非法；深度比例越界（<1.00 或 >5.00）。

#### 来源

`sheet_metal_bend_relief.htm`

### 3.12.4 `PartStudio/sheet_metal_corner` 钣金角

#### Onshape 语义

修改单个角；角释放类型 Square/Rectangle/Round/Closed/Simple；Sized 或 Scaled。

#### 目标接口

```ts
interface sheetMetalCorner {
  corner: EdgeRef | VertexRef | FaceRef;
  reliefType: "squareSized" | "rectangleScaled" | "roundSized" | "roundScaled" | "closed" | "simple";
  width?: NumericInput;   // sized
  scale?: NumericInput;   // scaled 1..2
}
```

#### 验收

- 正常：六种释放；Sized/Scaled；单角。
- 失败：多角同选；角无效；scale 越界。

#### 来源

`sheet_metal_corner.htm`

### 3.12.5 `PartStudio/sheet_metal_corner_break` 角断裂

#### Onshape 语义

对钣金角做断裂处理。

#### 目标接口

```ts
interface sheetMetalCornerBreak {
  corner: EdgeRef | VertexRef;
  size: NumericInput;
  type?: string;
}
```

#### 验收

- 正常：单角/多角；尺寸；类型。
- 失败：角无效；尺寸非法。

#### 来源

`sheet_metal_corner_break.htm`

### 3.12.6 `PartStudio/sheet_metal_flange` 法兰

#### Onshape 语义

沿边/侧面创建壁，通过折弯连接；支持对齐、端条件、角度、斜接、部分法兰、第二边界。

#### 目标接口

```ts
interface sheetMetalFlange {
  edges: Array<EdgeRef | FaceRef>;
  alignment: "inner" | "outer" | "middle";
  endType: "blind" | "upToEntity" | "upToEntityWithOffset";
  distance?: NumericInput;
  endRef?: BodyRef | MateConnectorRef;
  endOffset?: NumericInput;
  angleControl: { kind: "bendAngle"; angle: NumericInput } | { kind: "alignToGeometry"; ref: DirectionRef } | { kind: "angleFromDirection"; direction: DirectionRef; angle: NumericInput };
  automaticMiter?: boolean;
  miterAngle?: NumericInput;
  useModelBendRadius?: boolean;
  bendRadius?: NumericInput;
  partial?: { offset: NumericInput; chain: "perEdge" | "perChain"; flip?: boolean; holdAdjacentEdges?: boolean };
  secondBound?: { endType: sheetMetalFlange["endType"]; distance?: NumericInput; endRef?: BodyRef | MateConnectorRef; offset?: NumericInput };
}
```

#### 验收

- 正常：边/侧面；对齐；三种端条件；三种角度控制；Automatic miter；自定义半径；Partial；Second bound。
- 失败：边无效；端条件不可达；角度非法。

#### 来源

`sheet_metal_flange.htm`

### 3.12.7 `PartStudio/sheet_metal_form` 成形

#### Onshape 语义

在钣金上应用标准/自定义成形工具。

#### 目标接口

```ts
interface sheetMetalFormed {
  face: FaceRef;
  form: { documentId: string; formId: string } | { library: string; formId: string };
  position?: PointRef;
  rotation?: NumericInput;
}
```

#### 验收

- 正常：当前文档/其它文档/库；定位/旋转。
- 失败：成形工具无效；面无钣金。

#### 来源

`sheet_metal_form.htm`

### 3.12.8 `PartStudio/sheet_metal_hem` 折边

#### Onshape 语义

沿边/侧面创建 Straight/Rolled/Teardrop 折边；控制长度/内半径/角度/对齐/角类型。

#### 目标接口

```ts
interface HemTarget {
  edges: Array<EdgeRef | FaceRef>;
  flip?: boolean;
  type: "straight" | "rolled" | "teardrop";
  flattened?: boolean;
  innerRadius?: NumericInput;
  totalLength?: NumericInput;
  rollAngle?: NumericInput;   // rolled >180
  useMinimalGap?: boolean;
  gap?: NumericInput;
  alignment: "outer" | "inPlace";
  cornerType: "simple" | "closed";
}
```

#### 验收

- 正常：三种类型；Flattened；内半径/长度/滚角；Minimal gap；对齐/角类型。
- 失败：边无效；滚角 ≤180；长度非法。

#### 来源

`sheet_metal_hem.htm`

### 3.12.9 `PartStudio/sheet_metal_jog` 错折

#### Onshape 语义

沿参考线对钣金做两反向折弯，形成 S/Z 形。

#### 目标接口

```ts
interface sheetMetalJog {
  bendLine: EdgeRef | SketchRef;
  face: FaceRef;
  holdOppositeSide?: boolean;
  offset: NumericInput;
  angle?: NumericInput;
  alignment?: string;
  orientation?: string;
}
```

#### 验收

- 正常：参考线/面；Offset；Angle；对齐/方向。
- 失败：面无效；偏移非法。

#### 来源

`sheet_metal_jog.htm`

### 3.12.10 `PartStudio/sheet_metal_joint` 修改接缝

#### Onshape 语义

修改钣金接缝/折弯接缝类型与参数。

#### 目标接口

```ts
interface sheetMetalJoint {
  joint: EdgeRef;
  type: string;                 // Bend / Rip / Tangent
  gap?: NumericInput;
  overlap?: NumericInput;
  useModelKFactor?: boolean;    // 默认 true
  bendCalculation?: "kFactor" | "bendAllowance" | "bendDeduction";
  kFactor?: NumericInput;       // 取消 useModelKFactor 后；Modify Joint 范围 -1000–1.00（见 3.12.23）
}
```

> K 因子范围：**Modify Joint 的 K Factor 输入范围按官方 Help `sheet_metal_joint.htm` 为 `-1000–1.00`**；模型默认折弯 K 系数是另一个字段，live UI 校验 `0–1.00`，两者不要混用。表内单元格的实时校验本轮未复测，以 Help 文本为准。

#### 验收

- 正常：接缝类型；Gap/Overlap。
- 失败：接缝无效；参数非法。

#### 来源

`sheet_metal_joint.htm`

### 3.12.11 `PartStudio/sheet_metal_loft` 钣金放样

#### Onshape 语义

在钣金截面之间放样。

#### 目标接口

```ts
interface sheetMetalLoft {
  profiles: SketchRegionRef[];
  thickness: NumericInput;
  bendRadius?: NumericInput;
}
```

#### 验收

- 正常：多截面；厚度/半径。
- 失败：截面无效；厚度非法。

#### 来源

`sheet_metal_loft.htm`

### 3.12.12 `PartStudio/sheet_metal_make_joint` 创建接缝

#### Onshape 语义

在钣金边之间创建接缝。

#### 目标接口

```ts
interface sheetMetalMakeJoint {
  edges: EdgeRef[];
  jointType?: string;
  gap?: NumericInput;
}
```

#### 验收

- 正常：单边/多边；接缝类型；Gap。
- 失败：边无效；非钣金。

#### 来源

`sheet_metal_make_joint.htm`

### 3.12.13 `PartStudio/sheet_metal_tab` 钣金标签

#### Onshape 语义

在钣金上加标签/凸舌。

#### 目标接口

```ts
interface sheetMetalTab {
  edge: EdgeRef;
  length: NumericInput;
  width?: NumericInput;
  angle?: NumericInput;
}
```

#### 验收

- 正常：边；长度/宽度/角度。
- 失败：边无效；尺寸非法。

#### 来源

`sheet_metal_tab.htm`

### 3.12.14 `PartStudio/sheet_metal_table` 钣金表/展开图

#### Onshape 语义

查看/编辑折弯与接缝表、3D 与展开视图。

#### 目标接口

```ts
interface sheetMetalUnfold {
  body: BodyRef;
  view?: "folded" | "flat" | "table";
  edit?: Array<{ bendOrRip: string; cornerRadius?: NumericInput; jointType?: string }>;
}
```

#### 验收

- 正常：Folded/Flat/Table；编辑半径/接缝类型。
- 失败：非钣金体。

#### 来源

`sheet_metal_table.htm`

### 3.12.15 `PartStudio/finish_sheet_metal_model` 结束钣金

#### Onshape 语义

停用钣金特征，之后的特征按普通 3D 模型处理。

#### 目标接口

```ts
interface sheetMetalEnd {
  body: BodyRef;
}
```

#### 验收

- 正常：结束当前钣金模型。
- 失败：无活动钣金模型。

#### 来源

`finish_sheet_metal_model.htm`

### 3.12.16 `PartStudio/flex_pcb_model` Flex PCB 模型

#### Onshape 语义

创建柔性 PCB 模型。

#### 目标接口

```ts
interface pcbStart {
  entities: BodyRef[] | SketchRegionRef[];
  thickness: NumericInput;
  material?: string;
}
```

#### 验收

- 正常：转换/加厚；厚度/材料。
- 失败：实体无效；厚度非法。

#### 来源

`flex_pcb_model.htm`

### 3.12.17 `PartStudio/finish_flex_pcb_model` 结束 Flex PCB

#### 目标接口

```ts
interface pcbEnd {
  body: BodyRef;
}
```

#### 验收

- 正常：结束 Flex PCB。
- 失败：无活动 Flex PCB。

#### 来源

`finish_flex_pcb_model.htm`

### 3.12.18 `PartStudio/frame` 框架

#### Onshape 语义

沿路径草图用共享截面扫掠出框架段集合；支持标准/类型/尺寸、角类型、末端限制。

#### 目标接口

```ts
interface frame {
  profile: { sketch: SketchRef } | { standard: string; type: string; size: string };
  path: SketchRef;
  mergeTangentSegments?: boolean;
  angle?: NumericInput;
  angleReference?: DirectionRef;
  mirrorY?: boolean;
  defaultCorner: "miter" | "butt" | "copedButt" | "none";
  cornerOverrides?: Array<{ corner: string; type: frame["defaultCorner"]; flip?: boolean }>;
  limitFrameEnds?: { end: "start" | "end"; ref: PlaneRef | FaceRef | BodyRef };
}
```

#### 验收

- 正常：自定义截面/标准库截面；路径；Merge tangent；Angle；四种角；Corner override；Limit frame ends。
- 失败：Profile/Path 缺失；路径不连续；角类型不支持。

#### 来源

`frame.htm`

### 3.12.19 `PartStudio/frame_trim` 框架修剪

#### Onshape 语义

按有序组或面/平面修剪框架段。

#### 目标接口

```ts
interface frameTrim {
  type: "orderedGroups" | "face";
  groups?: Array<{ trimming: BodyRef[]; trimmed: BodyRef[] }>;
  parts?: BodyRef[];
  trimTo?: FaceRef | PlaneRef;
  opposite?: boolean;
  trimToFaceBoundaries?: boolean;
}
```

#### 验收

- 正常：Ordered groups；Face/Plane；Opposite；Trim to face boundaries。
- 失败：组无效；面无效；不可修剪。

#### 来源

`frame_trim.htm`

### 3.12.20 `PartStudio/gusset` 角撑

#### Onshape 语义

在相邻框架段之间创建 Triangle/Rectangle 角撑；长度/厚度/位置/偏移。

#### 目标接口

```ts
interface gusset {
  edges: EdgeRef[];
  type: "triangle" | "rectangle";
  length: NumericInput;
  thickness: NumericInput;
  position: { kind: "centered" } | { kind: "aligned"; edge: EdgeRef; flip?: boolean };
  offset?: NumericInput;
}
```

#### 验收

- 正常：三角/矩形；长度/厚度；居中/对齐；偏移。
- 失败：圆管/角类型 None；边无效；尺寸非法。

#### 来源

`gusset.htm`

### 3.12.21 `PartStudio/end_cap` 端盖

#### Onshape 语义

为框架段端面创建端盖；Match profile/Rectangle/Circle/Internal。

#### 目标接口

```ts
interface endcap {
  faces: FaceRef[];
  profileType: "matchProfile" | "rectangle" | "circle" | "internal";
  thickness: NumericInput;
  reverseThickness?: boolean;
  offset?: NumericInput;
  reverseOffset?: boolean;
  cornerTreatment?: string; // rectangle
  internalOffset?: NumericInput; // internal
}
```

#### 验收

- 正常：四种截面；厚度/偏移/反向；矩形角处理；Internal 偏移。
- 失败：端面无效；截面不支持。

#### 来源

`end_cap.htm`

### 3.12.22 `PartStudio/cut_list` 切割清单

#### Onshape 语义

把选定框架段生成开放复合零件与属性表；可全选/逐选、列覆盖。

#### 目标接口

```ts
interface cutlist {
  frames: BodyRef[];
  selectAll?: boolean;
  columnOverrides?: Array<{ frames?: BodyRef[]; allFrames?: boolean; column: string; value: string }>;
}
```

#### 验收

- 正常：全选/逐选；复合零件；列覆盖；表编辑。
- 失败：无框架段。

#### 来源

`cut_list.htm`

---

### 3.12.23 已知文档冲突（裁决记录）

| 项 | 冲突 | 证据位置 | 裁决方式 | 状态 |
|---|---|---|---|---|
| Sheet Metal Model / Bend `Symmetric` | 正文写可用端型 Blind + Through all；步骤写 Blind only | `sheet_metal_model.htm`：正文 “available only for Blind and Through all end types”；Steps “available for Blind end types only” | **已裁决（live）**：端型下拉只有 Blind/Up to next/Up to face/Up to part/Up to vertex，无 Through all；Symmetric 在 Up to next 下不渲染 → **Blind only** | `resolved` |
| Sheet Metal Bend Relief `depth scale` | Sheet Metal Model 的 Relief 写 1.00–5.00；Bend Relief 页面描述写 1.00–2.00，步骤又写 1.00–5.00 | `sheet_metal_model.htm` “Bend relief depth scale - A value between 1.00 and 5.00”；`sheet_metal_bend_relief.htm` 描述 1.00–2.00、Steps 1.00–5.00 | **已裁决（live）**：两个作用域的深度比例均校验 **1.00–5.00**；1.00–2.00 描述过期 | `resolved` |
| Sheet Metal Modify Joint `K Factor` | 原文 “-1000 to 1.00”，单位/范围可疑（疑似 -1.000） | `sheet_metal_joint.htm` “If K Factor is selected, enter a value between -1000 to 1.00” | **已裁决（Onshape Help 原文 + 字段区分）**：Modify Joint 的 K Factor 输入范围按 Help 为 **-1000–1.00**；模型默认折弯 K 系数是另一字段，live UI 校验 0–1.00。本轮 live 未能生成有效折弯行，表内单元格未复测，以 Help 文本为准 | `resolved` |
| Sketch Slot 尺寸 | “同一（未链接）尺寸”与“改尺寸后所有槽都变化”矛盾 | `slot.htm`：Chain selection → “same (unlinked) dimension”；下一句 “When you edit the dimension, all slots are changed” | **已裁决（Onshape Help 图片）**：链选尺寸是**链接**的，单尺寸 Ø0.25 控制全部槽；“unlinked” 指源曲线不构成链 | `resolved` |
| Sketch Insert Image 格式 | 一处 description 写 PNG/JPEG/BMP；正文写 PNG/JPEG/GIF/BMP | `insert_image.htm`：正文 “Supported image types include: PNG, JPEG, GIF, and BMP”；文末 “Supported file formats JPEG PNG GIF BMP” | **已裁决（以 Onshape 正文为准）**：PNG/JPEG/GIF/BMP；`<meta name="description">` 缺 GIF，属页面摘要滞后 | `resolved` |

> 这些冲突不能用文档猜；裁决前条款保持现有描述，不写入默认值/边界结论。裁决证据写入 `docs/reference/onshape/live-evidence/` 后，再更新本表与相关条款。
>
> **裁决记录（2026-12-03）**：Insert Image 按 Onshape 正文与文末 “Supported file formats” 为准，支持 PNG/JPEG/GIF/BMP；页面 `<meta name="description">` 只列 PNG/JPEG/BMP，属摘要滞后，不影响接口。
> 同日完成 live/帮助页裁决：Symmetric → Blind only；Bend Relief depth scale → 1.00–5.00；Slot → 尺寸链接。证据见 `docs/reference/onshape/live-evidence/conflict-adjudication-2026-12-03/`。
> **裁决记录（2026-12-07）**：Modify Joint K Factor 按官方 Help `sheet_metal_joint.htm` 原文 **-1000–1.00** 裁决；同页的 “模型默认 K 系数” 是另一字段（live 校验 0–1.00）。至此 5 项冲突全部 `resolved`。证据见 `docs/reference/onshape/live-evidence/conflict-adjudication-2026-12-07/`。

---

## 3.13 X MBD/表格/材料/元数据（P6.1）

| 主题 | 类型 | 处理 |
|---|---|---|
| Variable | metadata | 变量表；可参与表达式 |
| Query Variable | metadata | 查询变量；待设计 |
| Tag | metadata | 标签/元数据 |
| Variable Table | metadata | 变量表 UI/数据 |
| Custom Tables | concept/metadata | 自定义表 |
| Hole Table | metadata | 孔表 |
| Inspection Table | metadata | 检验表 |
| MBD | concept | 模型定义/PMI |
| Materials/Appearance | metadata | 材料/外观 |
| Configurations | concept | 配置；影响接口可见性 |
| Configured Properties | concept | 配置属性 |
| Managing Configurations | concept | 配置管理 |
| Part Studio/Assembly Configurations | concept | 配置规则 |
| Visibility Conditions | concept | 可见性条件 |
| Input Propagation | concept | 输入传播 |
| Mixed Modeling | concept | 混合建模说明 |
| Surface Modeling | concept | 曲面建模说明 |
| Part Studios / Feature Basics / Feature Tools / Features and Parts Lists | concept | 容器/UI 规则 |
| Customizing Appearance / Materials | concept | 外观/材料规则 |

来源：`https://cad.onshape.com/help/Content/PartStudio/` 对应页面。

---

### 3.13.1 `PartStudio/variable` 变量

#### Onshape 语义

创建变量用于表达式、尺寸与特征；变量是 Feature list 中的特征，位置影响下游可用性。

#### 参数与选项

| 项 | Onshape 规则 |
|---|---|
| Name | 英文字母/数字/下划线；区分大小写；不能以数字开头 |
| Type | Length / Angle / Number / Any |
| Value | 数值 + 可选单位；Any 可为无单位、不同单位或 FeatureScript 值 |
| Description | 可选 |
| Measured | 可选：从几何测量生成变量 |

#### 目标接口

```ts
interface assignVariable {
  name: string;
  type: "length" | "angle" | "number" | "any";
  value: NumericInput | unknown;   // Any 可为非数值
  description?: string;
  measured?: { source: ... };
}
```

#### 验收

- 正常：四种类型；带单位；描述；Measured。
- 失败：名称非法/重复；类型与值不匹配；循环依赖。

#### 来源

`variable.htm`

### 3.13.2 `PartStudio/query_variable` 查询变量

#### Onshape 语义

创建参数化选择组，供下游特征动态使用；修改自动反映到所有下游；支持并/差/交组合。

#### 目标接口

```ts
interface queryVariable {
  name: string;
  description?: string;
  selectionType: "selection" | "criteria" | "convexity" | "upstreamFeature";
  selections?: Array<FaceRef | EdgeRef | BodyRef>;
  criteria?: unknown;
  convexity?: "convex" | "concave" | "tangent";
  upstreamFeature?: FeatureRef;
  combine?: { operation: "union" | "subtract" | "intersect"; with: queryVariable["selections"] };
}
```

#### 验收

- 正常：Selection/Criteria/Convexity/UpstreamFeature；并/差/交；下游联动。
- 失败：名称为空/重复；选择为空；组合无效。

#### 来源

`query_variable.htm`

### 3.13.3 `PartStudio/tag` 标签

#### Onshape 语义

给草图轮廓实体/零件打标签，用于 Frame、Sheet metal form、PCB 孔、自定义标准件库；定义方向与属性。

#### 目标接口

```ts
interface tag {
  kind: "frame" | "sheetMetalForm" | "pcbHole" | "customStandardContent";
  geometry: Array<SketchRef | FaceRef | BodyRef>;
  orientation?: DirectionRef;
  properties: Array<{ header: string; value: string }>;
}
```

#### 验收

- 正常：Frame 标签；Form 标签；PCB 孔标签；自定义属性列。
- 失败：几何无效；属性列重复；方向无效。

#### 来源

`tag.htm`

### 3.13.4 `PartStudio/variable_table` 变量表

#### Onshape 语义

在 Part Studio/Assembly 右侧创建、查看、编辑变量；可插入 Variable Studio；支持 CSV 导入。

#### 目标接口

```ts
interface VariableTableTarget {
  scope: "partStudio" | "assembly";
  variables: assignVariable[];
  insertVariableStudio?: { documentId: string; studioId: string; readOnly: true };
  importCsv?: { fileId: string };
}
```

#### 验收

- 正常：新建/编辑变量；类型/值/描述；插入 Variable Studio；CSV 导入。
- 失败：名称非法/重复；跨文档无版本；类型不匹配。

#### 来源

`variable_table.htm`

---

## 5. 下一步

1. 按 S1 → S2 → F1 → F2 → F3 分批，每批先出“Onshape 条目清单”，再写目标条款。
2. 每条目标条款必须带：Onshape 选项表、目标接口、验收、来源。
3. 目标接口只写标准，不写本地实现、代码位置、测试或状态。
4. 全部条目有归属后，再冻结 v1.0。

---

## 附录 D：Onshape UI 实测默认值（2026-11-30）

> 只读打开参数面板后取消，不提交任何特征。完整证据：`docs/reference/onshape/live-evidence/LIVE-EVIDENCE-SUMMARY.md`。

| 工具 | 实测默认 |
|---|---|
| Extrude | 实体；新建；给定深度；深度 `0.025 m`；方向/起始偏移/对称/拔模/第二终止位置默认关闭 |
| Revolve | 实体；新建；全方位旋转默认开启 |
| Sweep | 见 live-evidence/sweep.json |
| Loft | 见 live-evidence/loft.json |
| Thicken | 见 live-evidence/thicken.json |
| Fillet | 边；切向延伸开启；测量半径；控制距离；半径 `0.005 m`；不对称/部分/可变关闭；允许边溢出开启；平滑圆角关闭 |
| Chamfer | 测量偏移；等距离；距离 `0.005 m`；切向延伸开启 |
| Draft | 中性面；拔模角 `3 deg`；切向延伸开启；重新应用圆角关闭 |
| Rib | 见 live-evidence/rib.json |
| Shell | 见 live-evidence/shell.json |
| Hole | 钻孔；尺寸 `1/4`；直径 `0.006 m`；从零件开始；给定深度，深度 `0.012 m`；钻尖 118° |
| External Thread | ANSI；尺寸 `1/4`；20 tpi；给定深度 |
| Pattern | 见 live-evidence/pattern.json |
| Mirror | 见 live-evidence/mirror.json |
| Boolean | 并集/差集/相交；保留工具默认关闭 |
| Split | 见 live-evidence/split.json |
| Transform | 见 live-evidence/transform.json |
| Plane | 见 live-evidence/plane.json |
| Sheet Metal Model | 转换；厚度 `0.002 m`；折弯半径 `0.002 m`；间隙 `0 m`；包含折弯/保留输入默认关闭 |

其余 `live-required` 项已登记在 3.12.23：钣金端条件、Slot 尺寸语义与 Modify Joint K Factor 均已裁决。

---

## 附录 E：版本记录

| 版本 | 内容 |
|---|---|
| v0.1-pilot | 点/重合/拉伸三条样板 |
| v0.2-draft | 全量页面/语义接口覆盖 |
| v0.3-draft | S1/S2 草图、F1 核心特征逐项 |
| v0.4-draft | F2/F3/X 全量条款 |
| **v1.0** | 122 个非 concept 接口全量条款 + 19 个核心特征 live 默认值；5 项已知问题冻结 |
| **v1.1** | 增加 Learning Center 课程索引（附录 F）；接口条款不变 |
| **v1.2** | 增加 Onshape 命名对照（附录 G：FeatureScript / REST 参数名）；接口条款不变 |
| **v1.3** | 有同名函数的接口类型名改为 `sk*` / `op*`；实体字段对齐 `sk*` 签名 |
| **v1.4** | 增加 70 个 Onshape FeatureScript 函数的签名/参数索引（附录 H） |
| **v1.5** | 新增 §2.6 字段命名与对齐规则；24 个 `op*` 接口字段逐项对齐 FsDoc definition map，并附逐条「字段对齐」表 |
| **v1.6** | S1/S2 的 13 个 `sk*` 接口字段逐项对齐 FsDoc；原 RectangleTarget 改名为 `skRectangle`；字段对齐检查覆盖 37 个接口 |
| **v1.7** | 条款归位：point → §3.4.1，coincident → §3.5.2，extrude → §3.8.1；后续小节顺延，原 3.1–3.3 编号不再占用 |
| **v1.7.1** | FsDoc 解析修正：Return 表从 `parameters` 分离为 `returns`；字段对齐表把 `startId`/`endId`/`centerId`/`pointId`/`textId`/`imageId` 标为返回字段；检查覆盖输入 + 返回 |
| **v1.8** | 原 CPlaneTarget → `opPlane` 并对齐 `plane/width/height`；3.10 摘要表的同名 Target 全部改为 FsDoc 函数名；新增全局命名审计（38 个 sk* / op* + 58 个 *Target） |
| **v1.9** | 3.10 补正式条款：Modify Fillet / Delete Part / Delete Face / Move Face / Replace Face / Helix / Mate Connector / Composite Part；Full round fillet 在 3.9.1 登记；附录 I.2 清空 |
| **v1.9.1** | 删除 CoincidentTarget；重合改为 `skConstraint` + `constraintType="coincident"`；`*Target` 审计数 58 → 57 |
| **v1.10** | 补 Sketch Chamfer/Fillet、Decal/Derived/Move Boundary/Add Custom Features 正式条款；修 5 处清单 ID 不一致；新增 `check-coverage`（107 条款 + 15 约束表 = 122） |
| **v1.11** | FsDoc 索引从 70 个 `sk*`/`op*` 扩到 838 个唯一函数；新增 `FSDOC-FUNCTION-INDEX.md` 分类目录；附录 H 与命名审计口径更新 |
| **v1.12** | 新增 `FSDOC-OVERVIEW.md`：feature/op 关系、54/55/15/409/305 分层、helper 族说明、内部函数可见性；索引与附录 H 加入链接 |
| **v1.13** | 新增建模相关函数子集（124 个：feature 54 + op 55 + sk 15）与 `query-functions.cjs` 查询 CLI；补充 AI 查询说明 |
| **v1.14** | 新增查询/求值子集（138 个：q 94 + ev 44）与 `GEOMETRY-QUERY-TOOLS.md` 运行时契约；明确 FsDoc q/ev 不能直接查询模型 |
| **v1.15** | 新增 `ONSHAPE-OP-LAYER-SPEC.md`：55 个 `op*` 函数的签名/参数/必填/返回/来源细化文档；由 `build-op-layer-doc.cjs` 生成 |
| **v1.16** | 新增 `ONSHAPE-SK-LAYER-SPEC.md`：15 个 `sk*` 函数（实体 13 + 约束/求解 2）的签名/参数/必填/返回/规范映射；由 `build-sk-layer-doc.cjs` 生成 |
| **v1.17** | 新增 feature/helper/other 三层细化文档：feature 54、helper 409、other 305；与 op/sk 合计覆盖 838 个 FsDoc 函数 |
| **v1.18** | 新增 `ONSHAPE-UI-FUNCTION-MAP.md`：122 个 UI 按钮 → 主函数/其他函数 → 参数；feature 无字段时回退 op 或 `*Target` |
| **v1.19** | 新增 `ONSHAPE-UI-DETAIL.md`：122 个 UI 功能逐节详解；参数回退 feature→op→target；UI 设置优先 live 参数面板，其次规范选项表；截图占位 |
| **v1.20** | 40 个有同名/直接对应 feature 函数的 `*Target` 改名为函数名（mirror/rib/frame/sheetMetal*/...）；剩余 23 个 Target 确认无同名函数 |
| **v1.21** | 附录 I.5 补齐其余 20 个 `op*` + 2 个 `sk*` 的逐字段对齐；op/sk 字段对齐达到 70/70；新增 `build-op-sk-alignment.cjs` |
| **v1.22** | 按 Onshape 产品/帮助页裁决文档冲突：Symmetric → Blind only；Bend Relief depth scale → 1.00–5.00；Slot → 尺寸链接；Insert Image → PNG/JPEG/GIF/BMP；Modify Joint K Factor 部分验证。补齐 3.12.1/3.12.3/3.12.10 的端型、Relief、K 因子字段与范围说明 |
| **v1.23** | Modify Joint K Factor 按官方 Help 原文裁决为 -1000–1.00（模型默认 K 系数为另一字段，0–1.00）；5 项文档冲突全部 `resolved`。feature 层文档补 REST `definition` 参数证据（39/54，15 个仍缺证）；UI 截图 52 → 73 |

---

## 附录 F：Onshape Learning Center 课程索引

> 站点：https://learn.onshape.com/  
> 性质：课程/学习路径/认证目录，不是接口参考；课程视频通常需要登录。  
> 完整索引：`docs/reference/onshape/learn/INDEX.md`。

| 课程/路径 | 对应规范 |
|---|---|
| Onshape Fundamentals | 通用模型、Part Studio 工作流 |
| Fundamentals: Sketching | 3.4–3.7 草图实体/工具/约束 |
| Introduction to Part Studios | 3.8–3.10 特征工作流 |
| 3D Fit Splines | 3.11 曲线示例 |
| Add Versus New | 3.8.1 / 3.10 New/Add 语义 |
| Additional Tips for Modifying Imported Geometry | 3.10 直接编辑 |
| Onshape API - The Document Model | 第 6 章 AI/DSL 与文档模型 |

课程内容只用于场景与流程，不作为字段、默认值、错误码的规范依据；与 Help/FsDoc/live UI 冲突时，以后者为准。

---

## 附录 G：Onshape 命名对照

> 来源：FeatureScript 标准库（`cad.onshape.com/FsDoc/library.html`）+ live UI 的 `data-parameter-id`。  
> 本文的 `*Target` 是归一化目标接口，不是 Onshape 原样类型。

| 本文接口 | Onshape UI | FeatureScript | REST/UI 参数名 |
|---|---|---|---|
| `Sketch/point` | Point | `skPoint(sketch, pointId, { position })` | — |
| `Sketch/line` | Line | `skLineSegment(sketch, lineId, { start, end, construction })` | — |
| `Sketch/circle` | Center point circle | `skCircle(sketch, circleId, { center, radius, construction })` | — |
| `Sketch/arc` | Center point / 3 point / Tangent arc | `skArc(sketch, arcId, { start, mid, end, construction })`（三点弧） | — |
| 约束 | Coincident / Tangent / … | `skConstraint(sketch, constraintId, { constraintType, length, angle })` | — |
| `PartStudio/extrude` | Extrude | `opExtrude(context, id, { entities, direction, endBound, … })` | `bodyType`、`operationType`、`entities`、`endBound`、`depth`、`symmetric`、`hasDraft`、`hasSecondDirection` |
| `PartStudio/revolve` | Revolve | `opRevolve(context, id, { … })` | `bodyType`、`operationType`、`entities`、`axis`、`fullRevolve` |
| `PartStudio/fillet` | Fillet | `opFillet(context, id, { entities, radius, tangentPropagation, crossSection, … })` | `filletType`、`entities`、`radius`、`tangentPropagation`、`crossSection` |
| `PartStudio/chamfer` | Chamfer | `opChamfer(context, id, { … })` | `chamferMethod`、`chamferType`、`width`、`tangentPropagation` |
| `PartStudio/shell` | Shell | `opShell(context, id, { … })` | `entities`、`thickness`、`oppositeDirection` |
| `PartStudio/hole` | Hole | `opHole(context, id, { holeDefinition, axes, identities, … })` | `unitsSystem`、`styleV2`、`locations`、`scope`、`holeType`、`size`、`startStyle`、`endStyleV2`、`holeDepthV3`、`tipAngleStyle` |
| `PartStudio/pattern` | Linear / Circular pattern | `opPattern(context, id, { … })` | — |

### G.1 已对齐到 Onshape 名称

以下接口类型名已改为 Onshape FeatureScript 函数名：

`skPoint`、`skLineSegment`、`skCircle`、`skArc`、`skFitSpline`、`skBezier`、`skEllipse`、`skEllipticalArc`、`skRegularPolygon`、`skRectangle`、`skText`、`skImage`、`skConstraint`；  
`opExtrude`、`opRevolve`、`opSweep`、`opLoft`、`opThicken`、`opEnclose`、`opFillet`、`opFaceBlend`、`opChamfer`、`opDraft`、`opBodyDraft`、`opShell`、`opHole`、`opPattern`、`opBoolean`、`opSplitPart`、`opTransform`、`opWrap`；  
`opBoundarySurface`、`opConstrainedSurface`、`opFillSurface`、`opRuledSurface`、`opFitSpline`、`opCreateIsocline`、`opCreateCurvesOnFace`。

v1.6 起，`skPoint`、`skLineSegment`、`skCircle`、`skArc`、`skFitSpline`、`skConstraint`、`skEllipse`、`skEllipticalArc`、`skRegularPolygon`、`skBezier`、`skText`、`skRectangle`、`skImage` 的字段均已逐项对齐 FsDoc 签名；逐条状态见附录 I.4。

### G.2 无直接同名函数（保留 `*Target`）

`ConicTarget`、`ConstructionTarget`、`CustomFeatureTarget`、`ExtendTarget`、`HemTarget`、`InsertDxfTarget`、`IntersectionTarget`、`MidpointLineTarget`、`MoveBoundaryTarget`、`SketchChamferTarget`、`SketchCircularPatternTarget`、`SketchFilletTarget`、`SketchLinearPatternTarget`、`SketchMirrorTarget`、`SketchOffsetTarget`、`SketchSlotTarget`、`SketchSplitTarget`、`SketchTransformTarget`、`SketchWrapTarget`、`SplineControlPointTarget`、`TrimTarget`、`UseTarget`、`VariableTableTarget`。

这些工具在 FeatureScript 标准库中没有同名函数，保留本文命名，标 `no-direct-onshape-name`。

**结论**：

- 接口名已尽可能对齐 Onshape FeatureScript 函数名；
- 没有同名函数的工具保留 `*Target`，不强行编造 Onshape 名称；
- **v1.5 起**，24 个 `op*` 条款的字段已逐项对齐 FsDoc `definition` map（见各条款「字段对齐」表）；其余 `*Target` 工具仍为归一化抽象，后续按同一规则补齐。

---

## 附录 H：Onshape 函数参数索引

FsDoc 全量索引：**838 个唯一函数**（1,107 个签名条目，121 个函数有重载），其中 **70 个 `sk*` / `op*`** 用于本规范的字段对齐。

- 机器可读：`docs/reference/onshape/functions.json`
- 可读表：`docs/reference/onshape/ONSHAPE-FUNCTIONS.md`
- 分类目录：`docs/reference/onshape/FSDOC-FUNCTION-INDEX.md`（feature / op / sk / sheet metal / frame / helper）
- 分层说明：`docs/reference/onshape/FSDOC-OVERVIEW.md`（feature/op 关系、helper 族、可见性）
- **op 层细化接口**：`docs/architecture/ONSHAPE-OP-LAYER-SPEC.md`（55 个 `op*` 函数的签名/参数/必填/返回）
- **sk 层细化接口**：`docs/architecture/ONSHAPE-SK-LAYER-SPEC.md`（15 个 `sk*` 函数的签名/参数/必填/返回）
- **feature 层细化接口**：`docs/architecture/ONSHAPE-FEATURE-LAYER-SPEC.md`（54 个 UI 特征函数）
- **helper 层细化**：`docs/architecture/FSDOC-HELPER-LAYER-SPEC.md`（409 个查询/求值/校验工具）
- **other 层细化**：`docs/architecture/FSDOC-OTHER-LAYER-SPEC.md`（305 个内部/支撑函数）
- **UI 按钮 → 函数 → 参数**：`docs/architecture/ONSHAPE-UI-FUNCTION-MAP.md`（122 个 UI 接口）
- **逐 UI 功能详解**：`docs/architecture/ONSHAPE-UI-DETAIL.md`（每按钮：函数参数 + UI 设置 + 截图）
- 建模子集：`docs/reference/onshape/FSDOC-MODELING-SUBSET.md`（124 个：feature 54 + op 55 + sk 15）
- 查询/求值子集：`docs/reference/onshape/FSDOC-QUERY-SUBSET.md`（138 个：q 94 + ev 44）
- 运行时几何查询工具：`docs/architecture/GEOMETRY-QUERY-TOOLS.md`
- 查询 CLI：`_local-dev/onshape-spec/query-functions.cjs`（`--subset` / `--query` / `--search` / `--level` / `--json`）

包含每个函数的：

- 函数名与签名；
- 顶层参数与子字段；
- 类型、Optional/Required 说明、默认值/examples；
- Return 表的返回字段（与输入参数分开）。

示例：`opExtrude` 的参数为 `entities`、`direction`、`endBound`、`endDepth`、`endBoundEntity`、`endTranslationalOffset`、`startBound`、`isStartBoundOpposite`、`startDepth`、`startBoundEntity`、`startTranslationalOffset`（共 12 个，含 `definition`）。

用途：

- 字段对齐：已把 35 个 `op*` + 13 个 `sk*` 接口的字段逐项对到 Onshape definition map（各条款「字段对齐」表）；其余 20 个 `op*` + 2 个 `sk*` 见附录 I.5；
- feature 级映射：`extrude`、`mirror`、`frame`、`sheetMetalBend` 等 feature 级函数与 `*Target` 的映射尚未逐项完成，分类见 `FSDOC-FUNCTION-INDEX.md`；
- 验收：按 Required/Optional 与默认值生成用例；
- AI 输入：函数名 + 参数表可直接作为生成约束。

REST/UI 的 `parameterId` 与 FeatureScript 参数名是两套命名；需要时以 live UI 的 `data-parameter-id` 为准。

---

## 附录 I：字段对齐覆盖状态（v1.21）

> 目标：让“哪些接口已按 FsDoc `definition` map 对齐、哪些还没有”一眼可见，避免把归一化抽象误当 Onshape 原样字段。

### I.1 已对齐（35 个 `op*`：34 个条款 + Full round fillet 单列）

`opExtrude`、`opRevolve`、`opSweep`、`opLoft`、`opFillet`、`opHole`、`opChamfer`、`opShell`、`opThicken`、`opEnclose`、`opDraft`、`opBodyDraft`、`opFaceBlend`、`opPattern`、`opBoolean`、`opSplitPart`、`opTransform`、`opPlane`、`opModifyFillet`、`opDeleteBodies`、`opDeleteFace`、`opMoveFace`、`opReplaceFace`、`opHelix`、`opMateConnector`、`opCreateCompositePart`、`opModifyCompositePart`、`opBoundarySurface`、`opFillSurface`、`opConstrainedSurface`、`opRuledSurface`、`opFitSpline`、`opCreateIsocline`、`opCreateCurvesOnFace`。

每条的「字段对齐」表逐项覆盖 FsDoc `definition` 参数，并标出 `ui-only` / `abstract`。`opFullRoundFillet` 的字段表在 3.9.1 单列，与上述 34 条合计 35 个 `op*`。

### I.2 同名 FsDoc 函数，但本文仍是 `*Target` / 摘要条目

无。v1.9 已为 Modify Fillet、Delete Part、Delete Face、Move Face、Replace Face、Helix、Mate Connector、Composite Part 补正式条款；Full round fillet 在 3.9.1 单独登记。

### I.3 FsDoc 有函数、但不在 Part Studio 目标条款范围（或为内部/工具链）

`opPoint`、`opPolyline`、`opSphere`、`opCreateBSplineCurve`、`opCreateBSplineSurface`、`opTessellatedLoft`、`opDropCurve`、`opExtractWires`、`opFlipOrientation`、`opImportForeign`、`opIntersectFaces`、`opMergeContexts`、`opMoveCurveBoundary`、`opSplineThroughEdges`、`opSplitByIsocline`、`opSplitBySelfShadow`、`opSplitEdges`、`opSplitFace`、`opWrap`、`opOffsetFace`。

其中 `opWrap` / `opOffsetFace` 没有对应的官网 Part Studio 工具页或清单条目，故不建目标条款；Sketch 的 Wrap 见 3.7.14。

这些函数不直接对应官网 Part Studio 工具页，或属于 FeatureScript 内部构造；本文不为它们建目标条款。字段对齐见 **附录 I.5**。

### I.4 `sk*` 状态（13 个已对齐）

`skPoint`、`skLineSegment`、`skCircle`、`skArc`、`skFitSpline`、`skConstraint`、`skEllipse`、`skEllipticalArc`、`skRegularPolygon`、`skBezier`、`skText`、`skRectangle`、`skImage` 已逐项对齐 FsDoc definition map，并附「字段对齐」表。

未建独立条款或属于求解器内部：`skPolyline`、`skSolve`。字段对齐见 **附录 I.5**。

<!-- BEGIN OPSK-ALIGNMENT (generated by build-op-sk-alignment.cjs) -->
### I.5 其余 op/sk 字段对齐（22 个）

> 以下函数属于内部/工具链或未建 Part Studio 目标条款（见 I.3 / I.4），但字段仍按 FsDoc `definition` / `value` map 逐项对齐。

#### I.5.1 `opOffsetFace`

> This is a direct editing operation that offsets one or more faces.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `moveFaces` | FsDoc | `Query` | 必填 | `moveFaces` | The faces to offset. |
| `offsetDistance` | FsDoc | `ValueWithUnits` | 必填 | `offsetDistance` | The positive or negative distance by which to offset. EXAMPLE 0.1 * inch will offset the face 0.1 inches, normal to the face. |
| `reFillet` | FsDoc | `boolean` | 可选 | `reFillet` | Optional true to attempt to defillet moveFaces prior to the offset and reapply the fillet after. Default is false . |
| `mergeFaces` | FsDoc | `boolean` | 可选 | `mergeFaces` | Optional true to remove redundant edges from moveFaces. Default is true . |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opOffsetFace-Context-Id-map

#### I.5.2 `opWrap`

> Wraps or unwraps faces from one surface onto another. The location and orientation of the wrapped faces on the destination surface are controlled by the anchorPoint and anchorDirection of the source and destination WrapSurface s. The entities of the operation are not affected, the result of this op…

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `wrapType` | FsDoc | `WrapType` | 必填 | `wrapType` | The type of wrap to execute. EXAMPLE WrapType.SIMPLE wraps entities around the infinite definition of destination . |
| `entities` | FsDoc | `Query` | 必填 | `entities` | Faces to wrap from source to destination . |
| `source` | FsDoc | `WrapSurface` | 必填 | `source` | The surface to wrap from. All entities must lie on this surface. |
| `destination` | FsDoc | `WrapSurface` | 必填 | `destination` | The surface to wrap onto. Must be defined using the face field for WrapType.TRIM or WrapType.IMPRINT . |
| `orientWithDestination` | FsDoc | `boolean` | 可选 | `orientWithDestination` | Optional If true (default), the normals of the resulting surface will point in the same direction as the destination . If false, the normals of the resulting surface will point in the opposite direction. For the purpose of this parameter, the normals of a Wra… |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opWrap-Context-Id-map

#### I.5.3 `opPoint`

> Creates a construction point (a BodyType.POINT with one vertex).

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `point` | FsDoc | `Vector` | 必填 | `point` | The location of the point. EXAMPLE vector(0, 0, 1) * inch |
| `origin` | FsDoc | `boolean` | 可选 | `origin` | Optional For Onshape internal use. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opPoint-Context-Id-map

#### I.5.4 `opPolyline`

> Creates a polyline passing through an array of 3D points.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc | `array` | 必填 | `points` | An array of Vector s with length units corresponding the points of the polyline. If the firstpoint is the same as the last point, the polyline is closed. EXAMPLE [ vector( 1, 1, 1) * inch, vector(-1, 1, -1) * inch, vector( 1, -1, -1) * inch, vector(-1, -1, 1)… |
| `bendRadii` | FsDoc | `array` | 可选 | `bendRadii` | Optional An array of ValueWithUnits , corresponding to the bend radii at each point. The value at index i corresponds to the bend at the point at index i + 1 in points . A value of 0 * meter means no bend at the corresponding point. Its size should be size(po… |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opPolyline-Context-Id-map

#### I.5.5 `opSphere`

> Creates a sphere.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `radius` | FsDoc | `ValueWithUnits` | 必填 | `radius` | The radius of the sphere. EXAMPLE 1 * inch |
| `center` | FsDoc | `Vector` | 必填 | `center` | The location of the center of the sphere. EXAMPLE vector(1, 1, 1) * inch |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSphere-Context-Id-map

#### I.5.6 `opImportForeign`

> Brings foreign geometry into the context. This function is used for importing uploaded parts.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `blobData` | FsDoc | `CADImportData` | 必填 | `blobData` | Reference to a blob element hosting uploaded CAD data. |
| `flatten` | FsDoc | `boolean` | 可选 | `flatten` | Optional Whether to flatten assemblies; defaults to false. |
| `yAxisIsUp` | FsDoc | `boolean` | 可选 | `yAxisIsUp` | Optional If true, the y axis in the import maps to the z axis and z maps to -y. If false (default), the coordinates are unchanged. |
| `isModifiable` | FsDoc | `boolean` | 可选 | `isModifiable` | Optional Whether the imported data is modifiable (default) or not. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opImportForeign-Context-Id-map

#### I.5.7 `opCreateBSplineCurve`

> Generates a wire body given a BSplineCurve definition. The spline must have dimension of 3 and be G1-continuous.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bSplineCurve` | FsDoc | `BSplineCurve` | 必填 | `bSplineCurve` | The definition of the spline. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opCreateBSplineCurve-Context-Id-map

#### I.5.8 `opCreateBSplineSurface`

> Generates a sheet body given a BSplineSurface definition. The spline must have dimension of 3 and be G1-continuous.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bSplineSurface` | FsDoc | `BSplineSurface` | 必填 | `bSplineSurface` | The definition of the spline surface. |
| `boundaryBSplineCurves` | FsDoc | `array` | 可选 | `boundaryBSplineCurves` | Optional An array of BSplineCurve s defined in the parameter space of bSplineSurface to use as the boundary of the created sheet body. The boundary must form a single closed loop on the surface. The dimension of each curve must be 2 , as the boundaries are be… |
| `makeSolid` | FsDoc | `boolean` | 可选 | `makeSolid` | Optional When set to true , the operation will produce a solid instead of a sheet if the surface encloses a region. Default is false . |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opCreateBSplineSurface-Context-Id-map

#### I.5.9 `opTessellatedLoft`

> Create a tessellated loft between two edge or vertex profiles.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `profileSubqueries` | FsDoc | `array` | 必填 | `profileSubqueries` | A two element array containing edge or vertex profiles to loft between. |
| `chordalTolerance` | FsDoc | `ValueWithUnits` | 必填 | `chordalTolerance` | The maximum distance a chord can deviate from the path. Default is 0.005 meters |
| `connections` | FsDoc | `array` | 可选 | `connections` | Optional An array of maps to define multiple profile alignments. Each connection map should contain: (1) connectionEntities query describing an array of vertices or edges (one per profile), (2) connectionEdges an array of individual queries for edges in conne… |
| `modelParameters` | FsDoc | `map` | 可选 | `modelParameters` | Optional |
| `frontThickness` | FsDoc | `ValueWithUnits` | 必填 | `frontThickness` | The front thickness of the sheet metal. |
| `backThickness` | FsDoc | `ValueWithUnits` | 必填 | `backThickness` | The back thickness of the sheet metal. |
| `bendRadius` | FsDoc | `ValueWithUnits` | 必填 | `bendRadius` | The bend radius of the sheet metal. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opTessellatedLoft-Context-Id-map

#### I.5.10 `opDropCurve`

> Projects curves on a face.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `tools` | FsDoc | `Query` | 必填 | `tools` | The edges to project. |
| `targets` | FsDoc | `Query` | 必填 | `targets` | The faces/bodies the edges are to be projected onto. |
| `projectionType` | FsDoc | `ProjectionType` | 必填 | `projectionType` | Projection method. |
| `direction` | FsDoc | `Vector` | 可选 | `direction` | Optional The direction in which to project the curve. Required if projectionType is ProjectionType.DIRECTION. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opDropCurve-Context-Id-map

#### I.5.11 `opExtractWires`

> Generates wire bodies from the supplied edges. If the edges are disjoint multiple wires will be returned. If the edges overlap or cross, or more than two meet at a point, the function will fail.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `edges` | FsDoc | `Query` | 必填 | `edges` | The edges to be extracted. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opExtractWires-Context-Id-map

#### I.5.12 `opSplineThroughEdges`

> Creates a 3D spline curve representing a sequence of edges. The edges must form a tangent-continuous chain.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `edges` | FsDoc | `Query` | 必填 | `edges` | Edges to approximate. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSplineThroughEdges-Context-Id-map

#### I.5.13 `opMoveCurveBoundary`

> Trims or extends a wire body to an entity or by a distance.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `wires` | FsDoc | `Query` | 必填 | `wires` | The wire bodies to modify. |
| `moveBoundaryType` | FsDoc | `MoveCurveBoundaryType` | 可选 | `moveBoundaryType` | Optional Whether to trim or extend. Default is TRIM . |
| `trimTo` | FsDoc | `Query` | 条件：moveBoundaryType is TRIM | `trimTo` | Required if moveBoundaryType is TRIM . Single entity to trim wires to. |
| `endCondition` | FsDoc | `CurveExtensionEndCondition` | 可选 | `endCondition` | Optional If moveBoundaryType is EXTEND defines whether to extend wires by a distance of to an entity. Default is BLIND . |
| `extensionDistance` | FsDoc | `ValueWithUnits` | 条件：endCondition is BLIND Distance to extend wires | `extensionDistance` | Required if endCondition is BLIND Distance to extend wires . |
| `extendTo` | FsDoc | `Query` | 条件：endCondition is BLIND Single entity to extend wires to | `extendTo` | Required if endCondition is BLIND Single entity to extend wires to. |
| `extensionShape` | FsDoc | `CurveExtensionShape` | 可选 | `extensionShape` | Optional Specifies how to transition into the curve extensions. Default is SOFT . |
| `helpPoint` | FsDoc | `Query` | 条件：endCondition is BLIND Specifies vertex used to choose a solution | `helpPoint` | Required if endCondition is BLIND Specifies vertex used to choose a solution. If this is not provided, the closest vertex to the bounding entity will be used. |
| `flipHeuristics` | FsDoc | `boolean` | 可选 | `flipHeuristics` | Optional If true , will trim or extend from the opposite end of wires . Default is false . |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opMoveCurveBoundary-Context-Id-map

#### I.5.14 `opIntersectFaces`

> Intersect two faces, creating curves appropriately.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `tools` | FsDoc | `Query` | 必填 | `tools` | First array of faces to intersect. |
| `targets` | FsDoc | `Query` | 必填 | `targets` | Second array of faces to intersect. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opIntersectFaces-Context-Id-map

#### I.5.15 `opSplitByIsocline`

> Split the given faces by isocline edges. Each isocline follows a path along a face with a constant angle in the (-90, 90) degree range (e.g., lines of latitude on a sphere). This angle is the face tangent plane's angle with respect to the direction with its sign determined by the dot product of dir…

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `faces` | FsDoc | `Query` | 必填 | `faces` | The faces on which to imprint isoclines. |
| `direction` | FsDoc | `Vector` | 必填 | `direction` | A reference direction. |
| `angle` | FsDoc | `ValueWithUnits` | 必填 | `angle` | The isocline angle with respect to the direction in the (-90, 90) degree range. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSplitByIsocline-Context-Id-map

#### I.5.16 `opSplitBySelfShadow`

> Splits the faces of the given bodies into visible and invisible regions with respect to the given viewDirection , creating shadow curves as necessary. A shadow curve represents the transition of one face from visible to invisible. Depending on the geometry, there may be zero, one, or more shadow cu…

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bodies` | FsDoc | `Query` | 必填 | `bodies` | The bodies which cast shadows and on which to imprint shadow curves. |
| `viewDirection` | FsDoc | `Vector` | 必填 | `viewDirection` | The viewing direction. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSplitBySelfShadow-Context-Id-map

#### I.5.17 `opSplitEdges`

> Splits an array of edges with an entity or at specified parameters.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `edges` | FsDoc | `Query` | 必填 | `edges` | Edges to split. |
| `parameters` | FsDoc | `array` | 必填 | `parameters` | An array of array of parameters. Each edge gets split at the parameter values at the matching index in this array. |
| `splittingSurface` | FsDoc | `Query` | 必填 | `splittingSurface` | A sheet body, a construction plane or a face to cut with. Can be either a Query or a Plane . Either splittingSurface or parameters must be specified but not both. |
| `arcLengthParameterization` | FsDoc | `boolean` | 可选 | `arcLengthParameterization` | Optional If true (default), the parameter returned for edges measures distance along the edge, so 0.5 is the midpoint. If false, use an arbitrary but faster-to-calculate parameterization. Default is true . |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSplitEdges-Context-Id-map

#### I.5.18 `opSplitFace`

> Split faces with the given edges or faces. Returns an array of edges where the faces intersect. This includes already existing edges as well as edges that were created by opSplitFace.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `faceTargets` | FsDoc | `Query` | 必填 | `faceTargets` | The faces to split. |
| `edgeTools` | FsDoc | `Query` | 可选 | `edgeTools` | Optional The edges to cut with. |
| `projectionType` | FsDoc | `ProjectionType` | 可选 | `projectionType` | Optional Edge projection method. Default is ProjectionType.NORMAL_TO_TARGET |
| `direction` | FsDoc | `Vector` | 条件：edgeTools are present and projectionType is ProjectionType | `direction` | Required if edgeTools are present and projectionType is ProjectionType.DIRECTION . The projection direction. |
| `faceTools` | FsDoc | `Query` | 可选 | `faceTools` | Optional The faces to cut with. |
| `bodyTools` | FsDoc | `Query` | 可选 | `bodyTools` | Optional The sheet or wire bodies to cut with. |
| `keepToolSurfaces` | FsDoc | `boolean` | 可选 | `keepToolSurfaces` | Optional If true , the bodyTools do not get consumed by the operation. Default is true . |
| `planeTools` | FsDoc | `Query` | 可选 | `planeTools` | Optional These planar faces are treated as infinite, rather than bounded to the face extents. |
| `extendToCompletion` | FsDoc | `boolean` | 可选 | `extendToCompletion` | Optional if true , imprinted edges are extended to complete split of faces. Default is false . |
| `mutualImprint` | FsDoc | `boolean` | 可选 | `mutualImprint` | Optional if true and only bodyTools are supplied target faces are used to split faces of bodyTools . Default is false . |
| `ownExistingImprints` | FsDoc | `boolean` | 可选 | `ownExistingImprints` | Optional If true , already existing edges where the faces intersect are treated as created by this operation. Default is false . |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opSplitFace-Context-Id-map

#### I.5.19 `opFlipOrientation`

> Reverses the orientation of sheet bodies.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `bodies` | FsDoc | `Query` | 必填 | `bodies` | Sheet bodies whose orientation should be flipped. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opFlipOrientation-Context-Id-map

#### I.5.20 `opMergeContexts`

> Bring all of the information from contextFrom into context . This is used, for example, for the Derived feature.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `context` | FsDoc | `Context` | 必填 | `context` | The target context. |
| `contextFrom` | FsDoc | `Context` | 必填 | `contextFrom` | The source context. It is rendered unusable by this operation. EXAMPLE MyPartStudio::build() |
| `trackThroughMerge` | FsDoc | `array` | 可选 | `trackThroughMerge` | Optional Array of queries to map evaluation result in contextFrom to context post-merge |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#opMergeContexts-Context-Id-map

#### I.5.21 `skPolyline`

> Add a polyline (line segments, optionally with constrained endpoints) or a polygon to a sketch.

| FsDoc 参数 | 来源 | FsDoc 类型 | 必填 | 本文字段 | 说明 |
|---|---|---|---|---|---|
| `points` | FsDoc | `array` | 必填 | `points` | An array of points, each a Vector of two lengths. If first and last point are the same, the polyline is closed. EXAMPLE [ vector( 0, 0) * inch, vector( 0, -1) * inch, vector( 1, 1) * inch, vector(-1, 0) * inch, vector( 0, 0) * inch ] |
| `construction` | FsDoc | `boolean` | 可选 | `construction` | Optional true for a construction line. Default false. |
| `constrained` | FsDoc | `boolean` | 可选 | `constrained` | Optional true if constraints should be created. Default false. |

> FsDoc：https://cad.onshape.com/FsDoc/library.html#skPolyline-Sketch-string-map

#### I.5.22 `skSolve`

> Solve any constraints in the sketch and add all sketch entities form the sketch to its context.

无输入参数；仅对草图求解。

> FsDoc：https://cad.onshape.com/FsDoc/library.html#skSolve-Sketch

<!-- END OPSK-ALIGNMENT -->
