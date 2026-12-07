# ADR-MAP-04：参数、单位、表达式、变量与公差契约（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D14/D19/
> D21）、ADR-MAP-03（身份）、ADR-MAP-05（求解器，同批评审）、
> `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5.1/2.5.5/2.5.6、§3.13.1/3.13.2/
> 3.13.4、ADR-0020（表达式）。
> 影响面：shared 参数 DTO、单位/量纲、表达式求值器、变量/变量表/Variable Studio/
> 查询变量、Tolerance DTO、feature/sketch params schema、cache/eval key。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **Part Studio 规格 §2.5.1**：数值字段接受整数、小数、单位、参数表达式、
   三角函数；默认单位决定未写单位时的含义；可输入任意单位并转换显示；
   角度单位 deg/rad；三角函数以度为单位；表达式结果必须无量纲或一次单位；
   不允许混合量纲；支持 `+ - * / ^ %`、`ceil/floor/round/exp/sqrt/abs/max/
   min/log/log10`、三角/双曲、`pi`；单位幂次必须为 1。
2. **当前 shared 表达式求值器只支持纯算术**（`+ - * /`、括号、一元、`#var`），
   **无单位、无函数、无幂、无 `%`、无单位后缀**；变量表按依赖求值、循环归因，
   但求值器只处理数值，角度由后端换算。`FeatureOp` 没有通用
   `ValueWithUnits`/`Query`/Tolerance 类型。
3. **规格的 `NumericInput`/`Tolerance`/`SelectionInput`/引用 lattice 是 122 个
   接口共享的词汇**。若不为它们建统一代数，122 个接口会各造一套解析、默认值、
   校验与失效逻辑。
4. **变量在 Onshape 是 Feature list 中的行**，位置影响下游可用性；可在
   Part Studio/Variable Studio 定义，可 measured，可 CSV 导入；查询变量是
   参数化选择组。当前变量是独立表，不是 history 行。
5. **Tolerance（§2.5.6）**：precision 0–6/workspace；11 种类型（default/none/
   symmetrical/deviation/limits/min/max/basic/fit/fitWithTolerance/
   fitToleranceOnly）；fit 需 standard(ANSI/ISO)/fitType/hole/shaft class；
   部分草图尺寸可用，单线距离/弧长不可。当前无任何尺寸公差模型。
6. **顺序红线（MAP-D14/D21）**：参数/单位/公差契约必须在 AG1 与求解器契约
   同批评审，先于 `paramsVersion`/manifest 数值字段冻结，否则 122 接口的数值
   字段全部二次迁移。

## 2. 决策

### 2.1 统一参数代数 `ParamValue`

所有数值/选择/引用字段统一使用：

```ts
type ParamValue =
  | { kind: "number"; value: number; unit?: Unit }
  | { kind: "expression"; expr: ExprWithUnits; result: EvalResult }
  | { kind: "quantity"; value: Quantity }
  | { kind: "boolean"; value: boolean }
  | { kind: "enum"; value: string }
  | { kind: "string"; value: string }
  | { kind: "reference"; value: PersistentRef }
  | { kind: "query"; value: QuerySpec }        // 见 ADR-MAP-06
  | { kind: "array"; items: ParamValue[]; ordered: boolean }
  | { kind: "tolerance"; value: Tolerance };

// 表达式意图与求值结果分离；失败也必须可表示（fail-closed，不回退 0）
type EvalResult =
  | { ok: true; value: Quantity; validity: "valid"; dependsOn: string[]; revision: string }
  | { ok: false; error: ExpressionError; validity: "invalid" | "stale";
      dependsOn: string[]; revision: string };
```

- **表达式与求值结果分离**：`expr` 是设计意图（持久），`result` 是求值结果
  （派生、可重算）；**求值失败用 `result.ok:false` 显式表示**（带结构化错误、
  依赖与 revision），**不得回退 0、不得用“必然成功的 `evaluated: Quantity`”
  掩盖失败**。
- **每个数值字段声明 `unit`/`dimension`**（length/angle/number/…）；显示单位
  与规范单位分离；未写单位时按字段默认单位解释。
- **字段元数据**（供 WP-06D UI 契约复用）：`inputKind`(selection/keyboard/
  toggle/list)、`valueKind`、`selectionFilter`、`min/max`、`ordered`、
  `propagation`、`default`、`conditional`（条件必填/可见）、`mutex`、`tolerance`。
- **判别 union 与条件必填**：Extrude 的六端型、Draft 的两模式、Plane 的八类、
  Transform 的八法等必须以判别 union + 条件必填表达，不能用“全可选 + 运行时
  猜”。

### 2.2 单位与量纲

- `Quantity { value: number; unit: Unit; dimension: Dimension }`。
- 单位注册表：长度（mm/cm/m/in/ft/yd…）、角度（deg/degree/rad/radian）、
  无量纲；支持换算、量纲检查、`+ - * / ^ %`、函数/三角/`pi`。
- **量纲规则**：加减必须同量纲；乘除跟踪量纲幂次；表达式结果必须**无量纲或
  一次单位**；`3[unit]*3[unit]` 非法；`3mm+2deg` 非法；三角函数以度为单位
  （`sin(30)=0.5`）。
- 单位/量纲错误是结构化 fail-closed 错误，不是静默截断。

### 2.3 表达式服务

- 表达式 AST（不 `eval`/`new Function`，纯函数、无副作用、无 I/O），支持
  `+ - * / ^ %`、括号、一元、`ceil/floor/round/exp/sqrt/abs/max/min/log/
  log10`、三角/双曲、`pi`、变量引用。
- **变量作用域/依赖图**：变量名在 scope 内唯一、大小写敏感；按 historyPosition
  解析可见性；循环/重复名/未知引用/非有限结果全部结构化报错并带引用链。
- **错误不吞**：`empty/syntax/unknownVariable/cycle/duplicateName/nonFinite/
  dimensionMismatch` 均为显式失败；禁止把失败改写成 0 或静默默认值。

### 2.4 变量与查询变量

- **变量是 history 行**：Part Studio 变量、Variable Studio 插入（read-only、
  版本 pin）、measured、CSV 导入；`VariableDto { id, name, expression, type,
  description, measured? }`，type=length/angle/number/any。
- **名称文法（必须校验）**：`[A-Za-z_][A-Za-z0-9_]*`，大小写敏感，**不得以
  数字开头**；违反者给 `invalidName` 失败（不是 syntax 泛化）。
- **`type:"any"` 的处理**：规格允许 Any 为非数值 FeatureScript 值，但本参数
  代数与数值 `Quantity` 求值器**无法表达非数值**。因此 **Any 暂标
  `unsupported/needs-review` 并 fail-closed**（拒收或只读透传，不求值），
  除非另行定义其类型化值模型；**不得**把 Any 当 number 静默求值。
- **查询变量是命名的 `QuerySpec`**（ADR-MAP-06）：selection/criteria/
  convexity/upstreamFeature + union/subtract/intersect；位置影响下游；下游
  绑定查询变量名而非展开后的静态集合。
- **失效**：变量/查询变量变化按 historyPosition + 依赖图驱动 dirty closure；
  cache key 含表达式/变量解析结果。

### 2.5 全平台唯一共享 Tolerance DTO

- 唯一版本化 `Tolerance`（与规格 §2.5.6 对齐，**判别 union + 量纲化数值**）：

```ts
type Tolerance =
  | { precision: number | "workspace"; type: "default" | "none" | "basic" }
  | { precision: number | "workspace"; type: "symmetrical"; deviation: Quantity }
  | { precision: number | "workspace"; type: "deviation"; upper: Quantity; lower: Quantity }
  | { precision: number | "workspace"; type: "limits"; upper: Quantity; lower: Quantity }
  | { precision: number | "workspace"; type: "min" | "max" }
  | { precision: number | "workspace"; type: "fit" | "fitWithTolerance" | "fitToleranceOnly";
      standard: "ANSI" | "ISO";
      fitType: "userDefined" | "clearance" | "transition" | "interference";
      holeClass?: string; shaftClass?: string;
      deviation?: Quantity; upper?: Quantity; lower?: Quantity };
```

  - `deviation/upper/lower` 是**带量纲的 `Quantity` 或表达式**（length/angle
    视字段而定），**不是裸 number**；
  - **判别 union 强制各类型必填**：symmetrical 必须有 deviation；deviation/
    limits 必须有 upper+lower；fit 类必须有 standard/fitType（hole/shaft
    class 按 fitType 条件必填）。不允许“全可选 + 运行时猜”。
- **草图/未来 drawing/PMI 三方共用同一 DTO**（MAP-D19）；不得各域自造枚举。
- **适用性**：部分草图尺寸可加公差；单线距离、弧长不可；不适用项拒收。
- **与 solver/kernel 数值容差分离**：`Tolerance` 是建模/标注公差（元数据），
  求解器/内核的 length/angle tolerance 是数值收敛容差，**不同字段、不同语义、
  不得互相作为输入**（见 ADR-MAP-05 §2.3）。

### 2.6 与 eval/cache/identity 的集成

- 参数代数与 ADR-MAP-03 的身份/引用一致：`reference` 必须是 `PersistentRef`，
  不得存局部 int/area index/裸 id。
- **cache key** 含 paramsVersion/definitionVersion/表达式与变量解析结果/
  config/revision/kernel/solver + **分开命名的容差分量**：
  `modelingToleranceDigest`（建模公差摘要）、`solverLengthTolerance`、
  `solverAngleTolerance`、`kernelTolerance`。不得用一个未限定的 `tolerance`
  字段同时承担建模公差与求解收敛容差，避免后端把 fit/deviation 当几何求解输入。
- **预览与提交共用同一 validate→plan**：表达式/单位/公差/条件字段校验在
  plan 阶段完成；preview 零写。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 各 feature 自造数值/选择/公差类型 | 拒绝 | 122 接口各造一套解析/校验/失效；默认值与单位漂移 |
| 只扩展现有纯算术求值器 | 拒绝 | 无单位/函数/幂/量纲，不满足 §2.5.1 |
| **统一 ParamValue + 单位/量纲 + 表达式服务 + 变量 history 行 + 共享 Tolerance** | **采用** | 122 接口共用一套代数；与身份/查询/求解器契约一致；避免二次迁移 |
| 公差与求解器容差合并 | 拒绝 | 语义不同（建模公差 vs 数值收敛），合并会互相污染 |

## 4. 后果

### 正面
- 122 接口的数值/选择/公差字段共用一套代数与校验；新增接口不重复造轮子。
- 单位/量纲/表达式/变量成为设计意图的一等事实，求值可复现、可审计。
- 公差模型三域同源，drawing/PMI 不会再分裂。
- 与身份/查询/求解器契约同批评审，避免全尺寸二次迁移。

### 负面/风险
- 需要重写表达式求值器与变量模型；旧表达式/旧 number 字段要 dual-read 迁移。
- 量纲/单位规则会暴露大量旧数据不合法；迁移必须唯一映射或 fail-closed。
- 变量改 history 行会改变依赖图与 undo 语义，需要与 WP-08/WP-10 协同。

## 5. 迁移与回滚

1. 旧 `number`/纯算术表达式字段按字段默认单位 dual-read；新写必须带
   unit/dimension。
2. 旧变量表映射为 history 行（按 OpLog 计数推定初始位置，需人工/规则复核），
   不能简单当独立表继续使用。
3. 未知高版本/混合量纲/单位幂次>1 的数据 fail-closed，不静默迁移。
4. 旧无公差字段视为 `type:"default"`；不适用公差的字段显式标 absent。
5. 回滚：保留旧求值器为 legacy 只读；新求值器/变量模型可灰度切换；迁移期
   禁止冻结 manifest/schema/ports。

## 6. 验收（AT-16 + 相关）

- **单位/量纲**：换算、加减同量纲、乘除幂次、`3mm+2deg` 拒绝、`3mm*3mm`
  拒绝、三角以度为单位、结果必须无量纲或一次单位；
- **表达式**：全函数集/幂/`%`/三角/`pi`；表达式与快照分离；失败不回退 0；
  循环/重复/未知/非有限结构化报错带引用链；
- **变量/查询变量**：history 行、位置影响下游、measured/CSV/插入 Variable
  Studio 版本 pin；查询变量 union/subtract/intersect 联动；
- **Tolerance**：11 类型往返、fit 的 standard/hole/shaft class、草图不适用项
  拒收、三域同源；
- **条件字段/判别 union**：Extrude 端型/Draft 模式/Plane 类型/Transform 方法
  的条件必填与互斥；
- **集成**：cache key 含表达式/变量解析；preview/commit 同 plan 且零写；
  与 ADR-MAP-03 引用类型一致（无局部 int/area index）。
- 以上进 `scripts/map-harness/corpus/params`，可执行后独立复核。

## 7. 不宣称

- 不宣称单位/表达式/变量/公差服务已实现；不宣称 122 接口已覆盖；
- 不宣称 drawing/PMI 已实现（仅共享 Tolerance 契约）；
- 不宣称 Stage 1/G0/G1 关闭；许可项保持 blocked；
- 不宣称本 ADR 的签字产生独立 ARB/Legal 意见。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |
