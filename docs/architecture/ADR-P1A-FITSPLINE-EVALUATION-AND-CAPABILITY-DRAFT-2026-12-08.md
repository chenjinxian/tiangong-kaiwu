# ADR（Draft）— P1-A SK-K10-V2 fitSpline 求值语义与 v2 solver capability

- 标题：P1-A SK-K10-V2 fitSpline 精确求值语义、v2 solver capability 与
  Normal 映射门
- 日期：2026-12-08
- 版本：Draft v1（2026-12-08；依据同日私有 backend 只读审计与公共实现计划）
- 状态：**Draft / Pending；不是批准、不是实现授权、不是契约冻结、不是证据、
  不改变 Gate/Stage/release、不改变能力账本。**
- 关联：
  - `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`（Owner 2026-12-08
    条件批准；K10 仅 G1/Normal 实现范围；G2/G3 仍 gated）
  - `ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`（条件批准、
    默认 off、C1 豁免仅 5 行）
  - `AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`（K10-V2 为唯一路线；
    不做 v1 DTO normal）
  - `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`（§2.2/§2.3 K10-V2；
    §8.4 私有可行性审计脱敏结论）
  - `V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（V2-K02、V2-F04）
  - `OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`（v2 唯一前进架构）
  - `docs/parity/phase1-parity-matrix.json`（SK-K10 仍 `reviewed`、
    `acceptanceStatus=not-started`、accepted=0）
  - `docs/architecture/EXCEPTIONS.md:17`（X-08：libslvs GPL-3.0-only，
    仅纯云 SaaS 姿态）
- 影响仓：shared（fitSpline 求值/采样/能力契约）、私有 modeling-server
  （v2 solver capability、设计/持久化、profile/output）、web（v2 曲线显示/拾取/
  工具 gating）、viewer（glyph/显示）；`editor`/`itwinjs-core`/`imodel-native`
  预期不改。
- 私有证据边界：本文只写公共 `file:line` 与私有模块类别；私有源码路径、构建
  日志、native 证据、artifact 细节一律不进入公共仓。私有审计的脱敏结论已记录在
  公共计划 §8.4（`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md:389-409`）。

> **状态语义**：本文中的“提议/候选/推荐”均不是批准、不是实现授权、不是冻结；
> “conformance 计划”不是已通过；“capability 字段”不是已实现；“推荐路径”不是
> 已选择。任何实现/启用须另行 ADR/CCB/Owner 批准。
>
> **Owner 2026-12-08 已定**：`SK-K10` Normal 采用 **v2 目标路线（K10-V2）**；
> 不新增 v1 `SketchConstraintDto.kind` 的 `normal`，不走 v1 legacy 端到端。
> 该路线选择不改变本 ADR 的 Draft/Pending 状态。
>
> **Owner 2026-12-09 最优路线追加**：选择 **A 通用 N 点精确求值**为产品目标，
> 第一实现切片 **A1**（cubic、uniform knots、natural/clamped、open only）；
> A2（persisted/chord）作为高保真后续；B Hermite 只能是显式窄能力，不冒充
> 通用 fitSpline；C 仅为未完成期间的合法状态。记录见
> `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`。本 ADR 的语义冻结/CCB/证据状态
> 仍需正式评审；实现必须默认 off、fail-closed。
>
> **C1 豁免边界**：C1 豁免仅 5 行；本 ADR 不扩大豁免范围，不改变 SK-K10
> `reviewed`/not accepted 状态，也不替代 W0 live 证据。
>
> **K10 当前保持 gated**：在本 ADR 批准且 capability/conformance/live/CCB 全部
> 通过前，`sketchNormal` 保持 `gated`；v2 solver 对 `fitSpline`/`normal` 保持
> fail-closed/零写；不得宣称 K10 已实现、已 full、已 1:1。
>
> **Gate 不变**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 证据 reviewed=5、accepted=0。**

---

## 0. 结论摘要（Draft，不是决定）

| 问题 | Draft 结论 |
|---|---|
| 通用 N 点 fitSpline 能否精确映射到 legacy 四句柄三次 Bézier？ | **不能**。N 个拟合点不是 N 个控制点；4 点也不能绕过；需要插值/节点/参数化语义。 |
| 最小诚实路线是什么？ | **A（通用精确求值语义 + v2-native solver capability）为目标**；B（2 端点+双导数=Hermite）只能是显式的窄子集；C（保持 gated）是未决期间的唯一合法状态。 |
| Normal 能否先于 fitSpline 求解实现？ | **不能**。Normal 端点切向必须来自曲线定义；“端点→相邻控制点”helper 只对精确三次曲线成立。 |
| 当前能否实现或宣称 K10？ | **不能**。本 ADR 未批准、无 solver capability/conformance/live/CCB；K10 保持 gated，fitSpline/normal 求解保持 fail-closed/零写。 |

---

## 1. 背景与范围

### 1.1 背景

- `SK-K10` Normal 的语义是“直线与曲线在共享端点处垂直（曲线法向）”，不是
  G1/G2/G3 连续性 level。shared 已有 `normal` 约束 kind（2..2）与 v2 目标
  策略（line + fitSpline，两序），但**没有求解实现**，且 Normal 不得携带
  `continuity` 字段。
- Owner 2026-12-08 选择 K10-V2：v2 worker 必须先把 `fitSpline` 作为可求解
  实体支持，再映射 `normal`；不做 v1 DTO normal、不扩 legacy 写管道。
- shared `fitSpline` 当前只保存**拟合/插值点、`closed`、可选起/末导数**，不保存
  控制点、次数、节点向量或求值函数；也就是说它定义的是“输入数据形状”，不是
  “唯一曲线”。没有唯一求值语义，就无法证明求解、profile、显示与 Onshape
  之间的任何“精确”关系。
- 私有 backend 只读审计（2026-12-08）结论：legacy solver 唯一 spline 实体是
  四句柄三次 Bézier；通用 N 点 fitSpline 与它不是同一种曲线数据，无法精确映射；
  “4 个拟合点”也不等于“4 个 Bézier 控制点”；Normal 的“端点→相邻控制点”
  helper 只对**精确三次曲线**成立，不能推广到通用 fitSpline。
- 因此 K10-V2 的阻塞点不是 UI，也不是 normal 约束 kind，而是 **fitSpline 的
  精确求值语义与 v2 solver capability**。本 ADR 只讨论这个阻塞点及其能力门。
- 本 ADR 对应 `V2-ONLY-EXECUTION-PLAN-2026-12-08.md` 的 **V2-K02**
  （fitSpline 求值语义 + v2 solver capability spike/ADR，阻塞 K10）；
  V2-K03（fitSpline 实体 + Normal 映射）与 V2-K04（K10 UI/真栈）以其通过为
  前置；V2-F04（可选的 Hermite 收缩）不是默认路线。

### 1.2 范围

**在范围内**：

1. fitSpline 的精确求值/插值语义候选：次数、节点/参数化、端点条件、端点导数、
   `closed` 语义、退化/重复点、误差与确定性。
2. v2 solver capability：fitSpline 实体/约束如何被精确求解，Normal 在该表示上的
   端点切向与方程，以及 capability descriptor/conformance/失败零写。
3. shared 求值/采样与私有 solver/profile/output 的一致性要求。
4. 版本、许可、默认 off、CCB 与回滚边界。
5. 需要 Owner/ARB 决定的问题与 K10 gated 判据。

**不在范围内**：

- G2（curvature）/G3（flow）、conic、Slot、Text、Relations、Intersection、
  Quadrant；这些仍按各自 ADR/Gate 处理。
- v1 DTO normal、v1 legacy 写回、第二套建模/编辑 API。
- Onshape `3D Fit Spline` **特征**的近似参数（Target degree / Max control points /
  Tolerance / Keep derivative / Show deviation）；那是 Part Studio 曲线特征
  （`opFitSpline`），不是 sketch `fitSpline` 实体。不得把两者混为同一契约。
- 具体数值算法实现、求解器选型、libslvs/绳墨许可结论；这些由 spike、Legal/
  Release 与独立 ADR 处理。
- 任何实现授权或产品启用。

### 1.3 术语边界（关键）

| 概念 | 含义 | 本 ADR 关系 |
|---|---|---|
| sketch `fitSpline` | shared 草图实体：`points[]` + `closed` + 可选 `startDerivative`/`endDerivative` | 本 ADR 要定义其唯一曲线语义 |
| 拟合点/插值点 | `points[i]` 与顶点角色 `fitPoint[i]`；不是 Bézier 控制点 | 通用 N 点不能当控制点使用 |
| Bézier 控制点 | 精确三次 Bézier 的 4 个控制点；legacy solver 的 `spline` 实体语义 | 与 fitSpline 不同；不得互相冒充 |
| 参数化/节点 | 拟合点对应的参数值与节点向量；决定插值系统与曲线形状 | 当前 shared 未定义/未保存 |
| 端点导数 | `startDerivative`/`endDerivative`；`SketchPoint2` 向量 | 当前只做有限性校验，无语义 |
| Normal（SK-K10） | line 与曲线在共享端点处垂直；曲线法向与直线方向对齐 | 独立 capability；不是 G1/G2/G3 |
| Tangent（G1） | 相切连续 level | 不得把 Normal 映射为 Tangent 后仍标 Normal |
| 3D Fit Spline 特征 | Part Studio 曲线特征，可带近似参数 | 与本 ADR 的 sketch 实体不是同一能力 |
| 精确 vs 近似 | 曲线必须精确通过拟合点并保持端点导数语义；采样只是派生离散化 | 禁止 cubic/折线/公差近似冒充 |

证据：Onshape Help 分析把 sketch `Spline` 描述为多点样条、拖点/切线手柄、点与
手柄可标注/约束、只能首尾相连闭合（`docs/research/onshape-help-analysis/sections/ps-sketch.md:40`、
`:156`）；`3D Fit Spline` 特征另有近似参数组
（`docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md:89`）。两者不得
在契约里混用。

---

## 2. 问题陈述与现状证据

### 2.1 核心问题

1. **fitSpline 契约是数据形状，不是曲线定义。** 同一个 `points[]` 可以用均匀
   参数化、弦长参数化、自然/夹持/周期端点条件等得到不同曲线；没有定义就无法
   建立“shared 求值 = solver 求值 = profile 采样 = 显示”的唯一事实。
2. **通用 N 点无法精确映射到 legacy 四句柄三次 Bézier。** N 个拟合点不是
   N 个控制点，也不是“每 4 个拟合点一段 Bézier”；需要插值算法与节点/参数化，
   当前 shared 与 legacy solver 都没有该算法。
3. **“只支持 4 点”不解决问题。** IR 没有“拟合点↔控制点”关系字段；即使点数=4，
   仍没有定义参数化、节点、端点导数如何决定曲线，无法证明精确。
4. **唯一可精确映射的特例是“2 端点 + 两端导数 = 单段三次 Hermite”。** 但它
   不是当前 fitSpline 契约的语义，也不是 Onshape 多点样条；若采用，必须做
   shared 语义收缩/ADR，且不得把它冒充通用 fitSpline。
5. **Normal helper 只对精确三次曲线成立。** 对单段三次 Bézier，端点切向就是
   “端点→相邻控制点”；对通用 fitSpline，端点切向必须由曲线解析导数给出。
   当前 fitSpline 没有端点切向定义，用前两个拟合点的弦方向冒充切向不是精确。
6. **v2 当前无诚实端到端切片。** shared 设计/目标策略可以表达 normal，但
   v2 solver 拒绝 `fitSpline` 与 `normal`；profile/output 对 fitSpline
   fail-closed；v2 无曲线显示/拾取；web 无 Normal 工具/glyph。apply 在 solver
   处稳定失败零写，不能宣称创建成功。

### 2.2 公共契约与前端证据（public file:line）

> 行号以当前工作区为准；shared 契约变更后必须重核。私有事实只以模块类别出现，
> 脱敏结论见公共计划 §8.4。

#### 2.2.1 shared fitSpline 数据与校验

| 事实 | 公共证据 | 影响 |
|---|---|---|
| fitSpline 几何只有 `points[]`、`closed`、可选 `startDerivative`/`endDerivative`；无控制点/次数/节点/求值函数 | `luban-cad/packages/shared/src/modeling/sketch-ir.ts:609-615` | 无法从契约推导唯一曲线 |
| 几何键闭集只允许上述 5 个键 | `sketch-ir.ts:1658` | 新增次数/节点/参数化必须走 schema/CCB；当前没有 |
| 校验只要求 points ≥2、有限、closed 布尔、导数有限 | `sketch-ir.ts:2083-2098` | 通过校验≠曲线已定义；重复点/零导数/退化仍可能通过 |
| fitSpline 是 profile-eligible `normalCurve`，`closedByKind=false`；闭合由几何 `closed` 决定 | `sketch-ir.ts:788`、`:802-808` | 可进 profile 但当前无采样；闭合语义未定义 |
| v2 可写实体含 fitSpline；点列表硬上限 4096 | `luban-cad/packages/shared/src/rpc/v2-fields.ts:599-600`、`:605-617`、`:909-947` | 可写面大于可求解面；后端必须稳定拒收 |
| shared 现有曲线采样器只有 conic；无 fitSpline 求值/采样导出 | `luban-cad/packages/shared/src/index.ts:365-380` | 前端/后端没有共同曲线定义可实现 |

#### 2.2.2 solver-neutral IR 与顶点结构

| 事实 | 公共证据 | 影响 |
|---|---|---|
| `SolverNeutralSketchEntity.params` 直接携带完整 `SketchEntityGeometry`；IR 接受任意 catalog kind，只校验几何形状 | `sketch-ir.ts:7974-7983`、`:8266-8338` | IR 可携带 fitSpline，但“可携带”不等于“可求解”；IR 不校验 solver capability |
| IR 的顶点集合是 `(vertexId, role)`；顶点身份跨实体可共享 | `sketch-ir.ts:7969-7983`、`:8072-8083`、`:8341-8356` | 端点共享/coincidence 语义是独立问题，不在 fitSpline 几何内 |
| shared 校验 vertexIds 为不透明 ID、去重；校验单体顶点 role 合法；但**不校验 kind↔role 数量/必需角色** | `sketch-ir.ts:2478-2501`、`:3539-3619` | 设计文档说 fitSpline 顶点角色是 `fitPoint[i]` + `start`/`end`（`docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md:226`），但 parser 不强制，solver 可能收到无法重建的结构 |
| profile 链只按持久顶点 ID 闭合；坐标接近但 ID 不同保持开放并报 near-miss | `sketch-ir.ts:5517-5522`、`:5464-5514` | Normal 的“共享端点”不能用坐标重合猜测 |

#### 2.2.3 Normal 契约现状

| 事实 | 公共证据 | 影响 |
|---|---|---|
| `normal` 是手工约束 kind，catalog 2..2 | `sketch-ir.ts:902`、`:964` | kind 已存在，但只是 parser 面 |
| Normal 不是 G1/G2/G3；`sketchConstraintEffectiveContinuity` 对 normal 返回 `undefined` | `sketch-ir.ts:1068-1082` | 携带 `continuity` 会被 `sketch/continuity-kind-mismatch` 拒绝（`:1197-1206`） |
| v2 目标策略：恰 2 个 entity binding，line + fitSpline 两序；只查 kind/有限性，**不要求共享顶点/coincidence** | `sketch-ir.ts:2935-3028` | 后端必须自行 fail-closed 选择端点；shared 当前不会阻止“无法求解的 Normal” |
| 同一注释明确：solver 映射在 backend 仍 unsupported，`continuity` 不适用，v1 DTO 未改 | `sketch-ir.ts:2941-2948` | 与 Owner K10-V2 决定一致；不得误读为已求解 |
| v1 `SketchConstraintDto.kind` 不含 `normal` | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1542` | 不存在 v1 normal 路线；不得新增 |

#### 2.2.4 v2 编辑 op、显示与 gating

| 事实 | 公共证据 | 影响 |
|---|---|---|
| v2 `createEntity` 只有 geometry，没有 vertices/vertex refs；`updateEntity` 结构变化走 delete+create | `LubanFeatureRpcInterface.ts:1714-1735` | RPC 现场不能创建共享顶点 ID；Normal 端点关系第一切片只能走 coincidence 或等待 shared-vertex op |
| v2 编辑 op 集无共享顶点/merge op | `LubanFeatureRpcInterface.ts:1728-1769` | 同上；坐标重合不得当共享端点 |
| `sketchNormal` gated；ribbon 有 Normal 入口但无工具实现 | `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:88`、`:222`；`ribbon/sketch-tools.ts:163`；`tools/sketch/SketchAddConstraintTool.ts:223-331`（12 个约束工具，无 Normal） | 默认 off 已成立；启用前必须补 v2 工具/显示/glyph |
| v2 设计读面返回完整 design + 计数，但 UI 只有只读计数，无曲线显示/拾取 | `apps/web/src/modules/part-studio/internal/sketch-v2-readsurface.ts:108-135`；`components/SketchV2DesignReadout.tsx` | 即使后端可解，v2 写入也不可见；这是 K10 UI 前置 |
| v1 曲线显示只处理 v1 DTO 的 line/circle/arc/spline | `apps/web/src/modules/part-studio/internal/sketch-curves.ts:119-160` | v2 fitSpline 无显示通道；不得复用 v1 DTO 写路径 |

### 2.3 私有 backend 审计结论（仅模块类别）

> 来源：私有 backend 只读审计（2026-12-08，仓外）；脱敏摘要见公共计划 §8.4
> （`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md:389-409`）。本节不写
> 私有路径、源码片段或 native 证据。

| 模块类别 | 现状 | 对 K10-V2 的影响 |
|---|---|---|
| v2 solver worker/派发（实体/约束映射、solved geometry 合成） | 实体仅 point/line/circle/arc；显式拒绝 `fitSpline`；显式拒绝 `normal`/`curvature`/`flow`/`pierce`；solved geometry 只合成四类 | 当前无可解 fitSpline/Normal；任何 apply 在 solver 处失败零写 |
| legacy solver 类型/求解映射 | 唯一 spline 实体是四句柄三次 Bézier；无 fitSpline/有理二次实体；约束 kind 闭集无 normal | 通用 N 点无法精确映射；把 fitSpline 加入 legacy 类型=扩冻结的 v1 worker 契约，与 v2-only 冲突 |
| v2 worker 协议/主机进程适配 | 复用冻结的 v1 legacy 求解请求/类型 envelope；新增 legacy 实体 kind 会改变 payload 面 | 新能力必须走 v2-native capability/协议版本，不能用旧 solverVersion 冒充 |
| v2 设计编辑批次/持久化 | 设计层可携带 `normal`（按 shared catalog 接受）；`createEntity` 为 fitSpline 派生 `fitPoint[i]` 顶点；solve 在事务外、写事务内；失败零写 | 设计路径已能“表达” normal，但 solver 未支持前 apply 必失败；不得宣称创建成功 |
| v2 profile 提取/output producer | 提取只允许 point/line/circle/arc（C13 后另有 conic 开放 wire）；fitSpline fail-closed；output 要求 solved receipt 精确覆盖设计 | fitSpline 目前无 profile/output；Normal 无下游产物 |
| capability/flags | v2 RPC/solver 默认 off；无 fitSpline/normal descriptor/projection | K10 只能保持 gated；能力翻转必须另行 descriptor/conformance/CCB |

**审计的关键判断**（与公共计划 §8.4 一致）：

1. 通用 N 点 fitSpline **当前不可精确映射**；4 点也不能绕过。
2. 唯一精确特例是“2 端点 + 两端导数 = 三次 Hermite”，但那是 shared 语义
   收缩/ADR，不是当前 IR 可推导的规则。
3. Normal 的 helper 方程本身对**精确三次曲线**可行，但不能先于 fitSpline 的
   精确曲线表示；用前两个拟合点当切向不是精确。
4. 在 solver capability 落地前，K10 没有诚实的端到端切片；可立即做的只有
   失败门、结构门、spike 文档与 conformance 向量。

### 2.4 现状判断

**今天能做到的（默认 off、失败零写）**：

- shared 已能解析/持久化 fitSpline 设计数据与 normal 目标策略；
- v2 设计编辑路径能携带 normal（line + fitSpline entity binding）；
- 后端在 solver 不支持时稳定失败、零写，不产生假 solved/output；
- 可以写 spike/ADR/conformance 向量与结构失败测试。

**今天不能做到的**：

- 精确求解通用 fitSpline；
- 精确求解 Normal（端点切向未定义、端点关系未约束）；
- fitSpline 的 profile/output/Region；
- v2 曲线显示/拾取、Normal 工具/glyph；
- 任何 K10 full/1:1/full-stack 声明。

---

## 3. 选项分析

### 3.1 选项 A：定义精确 fitSpline 求值语义 + v2-native solver capability

**主张**：在 shared 契约中定义一个唯一的精确 fitSpline 曲线（插值/节点/次数/
端点条件/closed/导数语义），并在 v2 solver 中建立对应的 capability，使求解、
profile、显示与 Normal 都消费同一曲线定义。

#### 3.1.1 需要定义的语义包（候选，待 SPIKE/ADR 冻结）

| 项 | 候选（Draft） | 备选/说明 |
|---|---|---|
| 曲线族 | 三次（degree 3）插值样条，C2 内部连续 | 更高次/近似拟合不在第一切片；不得用折线 |
| 插值性质 | 曲线精确通过所有 `points[i]`（浮点容差内） | 不是“逼近/拟合公差”语义；3D Fit Spline 特征的 tolerance 参数不适用 |
| 参数化/节点 | A1：固定均匀参数化（`u_i = i / (N−1)`，`N = points.length`，跨度 `[0,1]`），无需持久化节点；A2：持久化参数值/节点向量，以匹配 Onshape live | 弦长/向心参数化若需保真，必须持久化或作为求解变量；不得在求解中隐式重算 |
| 端点条件 | 有 `startDerivative`/`endDerivative` 时按夹持导数；缺省时自然端点（二阶导=0） | 自然/not-a-knot/夹持的选择是契约决定，不得默认声称 Onshape 一致 |
| 端点导数语义 | `D0 = dC/du(0)`、`D1 = dC/du(1)`，参数域 `[0,1]`，单位 mm/参数；零向量拒绝 | 若 Onshape 只有方向语义，需 live 证据；不得猜测 magnitude |
| `closed` | 周期闭合：`points` 首尾相接，接缝 C2（或明确 C1）；`start/end` 导数必须与接缝一致 | 第一切片可选择**拒绝 closed**以缩小范围；不得静默当开放曲线 |
| 退化/重复点 | 连续重复点、总弦长为 0、零导数 → 稳定失败；共线允许但 profile 可能按退化规则处理 | 不得用 0/NaN/默认值回退 |
| 采样策略 | 固定每跨段数或固定总段数，端点精确；采样版本进入 outputHash | 采样不是曲线事实；但必须与后端/前端一致 |
| 确定性 | 同输入同算法同容差 → 同曲线/同采样/hash；不依赖时间/随机/对象序 | 跨平台浮点差异必须由容差/hash 策略显式处理 |
| 求值函数 | shared 纯函数：`C(u)`、`C'(u)`、采样；后端 solver 与 profile 引用同一数学定义 | 后端可有优化实现，但必须 conformance 对拍 |

**A1 与 A2 的区别**：

- **A1（固定算法，不新增持久字段）**：shared 契约直接规定“三次 + 均匀参数化 +
  自然/夹持端点”的唯一算法。优点是无需 schema 扩展、无节点迁移、求解可微且
  不依赖点坐标；缺点是与 Onshape live 参数化可能不一致，若不采集 live 证据，
  只能作为 XJ 自定语义，不能宣称 1:1。
- **A2（持久化次数/节点/参数值）**：geometry 增加 `degree`/`knots`（或参数值）
  等字段，允许未来与 Onshape 参数化对齐或支持更高次。优点是表达力/保真；缺点
  是 schema/validator/migration/freeze/CCB 全面变更，求解必须消费持久节点，
  不能隐式重算。

#### 3.1.2 正确性

- A 是唯一能对**任意 N 点**给出精确、可证明曲线的路线；曲线通过所有拟合点，
  端点导数按定义参与。
- Normal 的端点切向由 `C'(u_end)` 解析给出，不依赖“相邻控制点”是否存在；
  对通用 fitSpline 也可精确。
- 但“精确”只对**已冻结的语义**成立；在语义未冻结前，A 也只是“可定义”，
  不是“已定义”。

#### 3.1.3 复杂度（高）

- shared：语义契约、求值/采样纯函数、validator/退化规则、v1/v2 代际门、
  测试与 freeze/bundle。
- 私有 solver：v2-native fitSpline 实体/capability、插值系统与解析 Jacobian、
  Normal 方程、DOF/rank/冲突/取消/确定性、worker 协议版本、conformance。
- profile/output：采样入链、开放 wire/闭合语义、提取器/采样策略版本、old
  output record 重建。
- web/viewer：v2 曲线显示/拾取、Normal 工具/glyph、capability project/gating。
- 若需要 native 求解器扩展，还要走 P0-08 provenance/ctest/下游回归。

#### 3.1.4 证据要求

- 必须有 shared 求值/采样的正/负例与确定性测试；
- 必须有 solver conformance（DOF/端点切向/插值/冲突/取消/零写）；
- 若宣称 Onshape 1:1，必须有 live 曲线形状/切向/闭合/法向证据；仅靠
  shared 自定语义不足以标 1:1；
- 必须有真栈 e2e（失败/undo/冷开），不得 jsdom-only。

#### 3.1.5 风险

1. **语义选择错误**：均匀参数化/自然端点可能与 Onshape 不一致；未经 live
   对拍就宣称 1:1 是不可接受的。
2. **求解稳定性**：插值系统密集、条件数随点数/重复点恶化；求解中若重算
   chord-length 会引入非光滑；必须固定参数化。
3. **端点导数权威不明**：导数若是固定常量，端点切向被冻结，Normal 语义退化；
   若是求解变量，需要新的持久身份/顶点角色，shared 当前没有。
4. **closed/退化边界**：周期闭合、首尾导数一致、重复点、零长度段都可能产生
   不稳定曲线；第一切片是否需要全部支持必须裁决。
5. **性能/规模**：4096 点上限与 solver/采样性能；需要预算与取消。
6. **版本/契约成本**：shared 求值语义、solver protocol、extractor 版本、
   capability descriptor 同批变更，跨仓配对复杂。
7. **许可/native**：若走 native 扩展，GPL/SaaS 边界与 provenance 不变；
   不得把私有证据写入公共仓。

### 3.2 选项 B：收缩为“端点 + 导数的三次 Hermite”特例

**主张**：把可支持的 fitSpline 严格收缩为：`points.length === 2`、`closed === false`、
`startDerivative` 与 `endDerivative` 均存在、有限且非零、两个端点不同；曲线
定义为单段三次 Hermite：

```text
C(u) = h00(u) P0 + h10(u) D0 + h01(u) P1 + h11(u) D1,  u ∈ [0,1]
Bézier 控制点：B0 = P0, B1 = P0 + D0/3, B2 = P1 − D1/3, B3 = P1
```

其中 `D0`/`D1` 是 `u ∈ [0,1]` 上的导数向量（`dC/du`），不是单位方向；若
shared/Onshape 采用“方向 + magnitude”语义，必须在契约中明确换算，不能直接
套用该公式。其他所有 fitSpline（>2 点、缺导数、closed、退化）必须稳定拒绝，
不得回退到 cubic/折线/近似。

#### 3.2.1 正确性

- 对该**特例**，B 是精确的：曲线唯一，端点导数精确，可映射为单段三次 Bézier；
  Normal 在端点可用“端点→相邻 Bézier 控制点”的内部 helper 线精确表达。
- 在 A 选择夹持端点条件时，B 是 A 在 `N=2` 时的子集；因此 B 不能替代 A 的
  通用能力，也不能据此宣称 fitSpline/K10 已通用支持。
- B **不是**通用 fitSpline：它不定义 N>2 的插值，不允许 closed，不覆盖
  Onshape 多点样条；4 个拟合点仍不是 4 个 Bézier 控制点。
- 若把 `startDerivative`/`endDerivative` 当作设计固定常量，端点切向被冻结为
  常向量；Normal 只能旋转直线去适配固定切向，不能随拟合点变化。这不是完整
  的 Onshape Normal 语义，必须在能力名/文案/证据中显式。
- 若希望导数可随求解变化，需要把导数/切线手柄变成求解变量与持久身份；
  shared 当前没有该结构，B 也不能自动提供。

#### 3.2.2 复杂度（中，但不是“免费”）

- shared：仍必须做**语义收缩 ADR/契约**（明确“2 点+双导数=Hermite”），
  否则 backend 单方面解释不是契约；需要 validator/测试/freeze。
- solver：若复用四句柄 CUBIC，仍需解决“内部控制点 = 端点 + 固定导数的仿射
  函数”这一耦合；legacy CUBIC 的 4 个句柄是独立点实体，legacy 约束集不一定
  能精确表达该仿射关系。可能需要 v2-native 的派生句柄/线性方程，不能假定
  “映射成 CUBIC 就完成”。
- Normal：helper 线使用 solver 内部端点/相邻控制点，不新增 DOF，加 1 条
  perpendicular 方程；但只在精确三次表示成立时。
- profile/output：仍要定义 2 点 Hermite 的采样与版本；不能沿用未定义语义。
- 版本/CCB：仍要 shared 契约与配对发布；能力只能标 Hermite 子集。

#### 3.2.3 证据要求

- 逐点对拍：Hermite 公式 vs CUBIC 控制点；端点导数误差；
- Normal 点积≈0、DOF 净 −1、无 `continuity`、无 Tangent 归因；
- 负例：>2 点、缺导数、closed、零导数、重复点必须稳定失败零写；
- 真栈 e2e 一次 undo/冷开/失败零写。

#### 3.2.4 风险

1. **冒充通用**：把 B 说成 fitSpline 支持/K10 full，是最大红线；能力名、
   descriptor、UI、证据都必须明确 Hermite 子集。
2. **契约语义变更**：同样的 `fitSpline` 数据被赋予新含义；已存在的 2 点+双导数
   数据可能被重新解释；需要迁移审计。
3. **求解耦合**：legacy CUBIC 的独立句柄语义与 Hermite 仿射控制点不匹配；
   可能需要新的 solver capability，B 并不必然更便宜。
4. **切向冻结/语义窄**：固定导数使 Normal 退化为“对齐固定方向”；若 Onshape
   的 spline 切向可随点变化，B 不是 1:1。
5. **后续升级死路**：B 的专用语义/数据可能拖累 A 的迁移；能力版本必须可审计。
6. **v2-only 冲突**：不得为了 B 扩 v1 `SketchConstraintDto`/legacy worker
   类型；若必须扩 legacy solver，必须证明属于 v2 worker 内部实现而非 v1 路线。

### 3.3 选项 C：保持 gated/defer

**主张**：不定义通用语义、不做 Hermite 收缩；K10 继续 gated，等 Owner/ARB
明确选择 A 或 B 后再立项。

- **正确性**：没有新语义/新求解声明，不存在近似冒充风险；K10 仍不可用。
- **复杂度**：零新增实现；只需保持现有 fail-closed 与文档状态。
- **证据**：无新增证据；不改变 accepted=0。
- **风险**：K10 长期不可用；Onshape 1:1 差距持续；但比“假实现”更诚实。
- **适用**：Owner/ARB 在 A 的成本与 B 的窄语义之间尚未决定时，C 是唯一
  合法的保持状态；C 不是“已实现”，只是“不宣称”。

### 3.4 选项对比

| 维度 | A：精确定义 + v2 capability | B：三次 Hermite 特例 | C：保持 gated |
|---|---|---|---|
| 通用 N 点 fitSpline | 可精确（需冻结语义） | 不支持 | 不支持 |
| Normal 精确性 | 端点解析切向；通用 | 仅精确三次/固定切向子集 | 无 |
| 是否需 shared 语义 ADR | 是（A1 或 A2） | 是（收缩必须成契约） | 否 |
| 是否需 v2 solver capability | 是 | 是（可能仍需派生句柄/线性方程） | 否 |
| 是否可复用 legacy CUBIC | 否（通用） | 部分，但耦合需证明 | 否 |
| 是否可宣称 SK-K10 full | 仅在 live/证据/CCB 后 | **不可以**（只是子集） | 不可以 |
| 复杂度 | 高 | 中（但非免费） | 无 |
| 主要风险 | 语义/数值/版本成本 | 冒充通用/语义变窄/契约变更 | 长期阻塞 |
| 与 v2-only 一致 | 是 | 仅当不扩 v1 DTO/协议 | 是 |

### 3.5 不成立的伪选项（硬红线）

| 伪选项 | 为什么不成立 | 公共证据/约束 |
|---|---|---|
| 4 个拟合点 = 4 个 Bézier 控制点 | IR 明确区分拟合点与控制点；没有“点↔控制点”关系字段 | `sketch-ir.ts:609-615`、`:1658` |
| 用 cubic 近似/插值冒充 fitSpline | 曲线形状不一致；无误差/容差契约，无法证明精确 | 私有审计结论（公共计划 §8.4） |
| 用折线采样冒充曲线 | 折线不是曲线事实，切向/法向/Region 都会错 | 同上；`sketch-ir.ts:788` 只声明 eligibility |
| 用前两个拟合点弦方向当端点切向 | 拟合点弦方向不是曲线切向；Normal 会假精确 | 私有审计结论；`sketch-ir.ts:2935-3028` 不定义切向 |
| 把 Normal 当 Tangent 求解后仍标 Normal | 违反语义与 ADR K-17；Normal 不是 G1 | `sketch-ir.ts:1068-1082`、`:1197-1206` |
| 用固定 `startDerivative` 当通用切向 | 只冻结常向量，不随拟合点变化；只可能是 B 的子集语义 | `sketch-ir.ts:609-615`（导数是静态几何字段） |
| 坐标重合当共享端点 | ID-first；near-miss 明确不闭合 | `sketch-ir.ts:5464-5514`、`:5517-5522` |
| 走 v1 DTO/legacy 写回 | Owner 已选 K10-V2；v1 kind 不含 normal | `AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md:14-25`；`LubanFeatureRpcInterface.ts:1542` |

---

## 4. 推荐路径（Draft，供 Owner/ARB 评审；不是决定）

### 4.1 推荐

**以 A 为目标路线**：先冻结一个最小、可证明的精确 fitSpline 语义包（A1：
三次插值、固定参数化、自然/夹持端点、导数/closed/退化规则明确），建立 shared
求值/采样与 v2-native solver capability，再实现 Normal。只有在 live 证据证明
必须持久化节点/参数化时，才升级到 A2。

**B 只能作为 Owner/ARB 明确批准的“精确收缩”备选**，且必须：

- 在 shared 契约中明确“2 端点+双导数=Hermite”的语义；
- 能力名/descriptor/UI/证据都标注“Hermite 子集”，不得称通用 fitSpline；
- 对所有非 Hermite fitSpline 稳定拒绝零写；
- 不宣称 SK-K10 full/1:1；
- 不扩 v1 DTO/legacy worker 类型；若复用 cubic 求解器，必须证明派生句柄/
  线性方程精确且 DOF 正确。

**C 是未决定期间的强制保持状态**：K10 保持 gated，fitSpline/normal 继续
fail-closed/零写；不得因为“路线未定”而先写近似实现。

### 4.2 推荐理由

1. 通用 N 点才是 shared fitSpline 契约的实际形状；B 只是特例，不能作为
   K10-V2 的通用交付。
2. Normal 的精确性依赖曲线端点切向；A 用解析导数，B 只在精确三次且导数
   语义明确时成立。
3. 任何“cubic/折线/拟合点弦方向”的实现都不是精确，违反 K10 的诚实性红线。
4. A 的成本高，但可以在 spike 中证明/否决；B 的成本被低估（仿射控制点耦合），
   且不能解决问题。
5. 在 A 未通过前，C 是唯一不伪造能力的合法状态。

### 4.3 提议决策表（Draft；未批准，不构成决定）

| ID | 提议 | 理由 |
|---|---|---|
| FS-01 | fitSpline 的唯一曲线语义必须先进入 shared 契约，再谈 solver | 数据形状≠曲线；无可证明的求值定义 |
| FS-02 | 精确插值所有拟合点；禁止 cubic/折线/公差近似冒充 | 与 Onshape 多点样条语义一致的最小诚实要求 |
| FS-03 | solver 能力走 v2-native capability；不扩 v1 legacy 求解类型/worker 协议 | v2-only Owner 指令；冻结的 v1 payload 面 |
| FS-04 | Normal 用曲线端点解析切向；不得映射为 Tangent/Normal 后标 G1 | Normal 不是连续性 level；ADR K-17 |
| FS-05 | Normal 端点关系必须是持久共享顶点 ID 或显式 coincident；坐标重合禁止 | ID-first；`sketch-ir.ts:5464-5522` |
| FS-06 | 端点无关系/多候选/类型不符 → 稳定失败零写 | 防止静默猜端点 |
| FS-07 | 求值、solver 重建、profile 采样、显示必须消费同一 shared 数学定义 | 避免四套曲线 |
| FS-08 | capability descriptor + conformance + default off + CCB 后才可启用 | 不静态假定能力 |
| FS-09 | B 若采用，必须命名/门控为 Hermite 子集，不得称通用 fitSpline/K10 full | 防止语义冒充 |
| FS-10 | profile 提取器/采样策略版本随 fitSpline 语义变化 bump；旧输出重建/拒绝 | 防止旧 hash 误命中 |
| FS-11 | 许可不由本 ADR 结论；libslvs GPL 仅纯 SaaS；native 改动走 P0-08 | X-08；P0-08/P0-09 |
| FS-12 | 在 ADR 批准 + 全部 gating 条件满足前，K10 保持 gated，不做近似实现 | 诚实性/零写 |

---

## 5. Capability spike 计划（K10-SPK）

> Spike 是研究/验证活动，不是产品实现；任何原型代码必须默认 off、不得注册工具、
> 不得翻 capability、不得写入产品路径。Spike 通过只证明“可做”，不等于实现/
> 发布授权。

### 5.1 目标

1. 证明或否决 A 的最小语义包可被唯一、确定、可求解地实现。
2. 证明 solver 能精确表示 fitSpline 并让 Normal 端点方程成立。
3. 证明 shared 求值、solver 重建、profile 采样与显示一致。
4. 产出 conformance 向量、失败零写/undo/冷开证据与 capability descriptor 草案。
5. 给出 A/B/C 的最终建议与成本，供 Owner/ARB 决定。

### 5.2 阶段与出口

| 阶段 | 内容 | 出口条件 | 交付 |
|---|---|---|---|
| SPK-0 语义冻结 | 选定 A1/A2、次数、参数化、端点条件、导数/closed/退化/采样规则 | 唯一 tuple 可写成契约草案；无“TBD 才可求值”的空白 | 语义决策包 + 反例清单 |
| SPK-1 求值一致性 | shared 参考求值/采样；与独立高精度实现对拍；端点/插值/切向/closed/确定性 | 所有 evaluation 向量 PASS；误差在容差内；无 NaN/漂移 | 求值原型 + conformance 结果（私有/脱敏） |
| SPK-2 solver 映射 | v2-native fitSpline 实体/约束原型；fit 点为变量；解析 Jacobian；Normal 方程；DOF/rank/冲突/取消/确定性 | solver 向量 PASS；DOF 正确；无隐藏 DOF；失败零写 | solver capability 原型 + descriptor 草案 |
| SPK-3 Normal 端点 | 共享顶点 vs coincidence；端点识别；helper/解析切向；垂直性/DOF/无 continuity | Normal 向量 PASS；无端点关系/多候选 fail-closed | Normal 映射与 conformance |
| SPK-4 profile/output | shared 采样入 profile；开放 wire/闭合语义；提取器/采样版本；output hash | 采样与 solver 重建一致；版本 bump；旧记录策略明确 | profile/output 原型与证据 |
| SPK-5 capability/证据 | descriptor 字段、握手、conformance suite 版本、artifact/digest、零写/undo/冷开 | descriptor/conformance 可审计；无旧 solverVersion 冒充 | 脱敏结论 + 私有证据指针 |
| SPK-6 决策门 | 汇总 A/B/C 可行性、成本、风险与证据 | Owner/ARB 书面决定；未决定则 C（保持 gated） | 决定记录 |

### 5.3 Spike 的具体验证点

**求值一致性（SPK-1）**

- 同一 `points`/`closed`/导数输入，shared 求值与独立参考实现对拍（端点、内部
  插值点、切向、C2 接缝、closed seam）。
- 参数化必须固定；不得在求值/求解中隐式重算 chord length 导致非光滑。
- 退化：连续重复点、零长度、零导数、共线、closed 首尾冲突；稳定失败或明确
  规则，不产生 NaN。
- 采样：端点精确、固定段数/策略、输出 hash 确定性；版本化。

**solver 映射（SPK-2）**

- v2-native fitSpline 实体：拟合点各 2 DOF；`start`/`end` 若与首末 fitPoint
  别名则不另计，否则按独立顶点计；端点导数若为常量不增 DOF，若为变量必须定义
  持久身份/角色。DOF 结论必须与冻结的顶点结构一致，不能事后凑数。
- 曲线/切向由 fit 点解析计算；Normal 用 `dot(lineDir, C'(u_end)) = 0` 或等价
  精确方程；不得引入辅助点/DOF 除非证明零净增。
- 约束/冲突/过约束/取消/超时：稳定状态、零写、无假 solved。
- 与 legacy 四句柄 CUBIC 的关系：若采用 B，必须证明内部控制点的仿射耦合
  可精确表达；否则不得声称复用 CUBIC 完成。

**Normal helper（SPK-3）**

- A：解析切向，不需要相邻控制点；helper 仅是可能的可视化，不是求解事实。
- B：端点→相邻 Bézier 控制点的 helper 线只在精确三次成立；复用 solver 内部
  点实体，不新增设计 DOF；加 1 条 perpendicular 方程。
- 端点关系：共享 vertex ID（需 shared-vertex op/IR lineage 修复）或显式
  coincident（两个顶点 + 约束）；坐标重合禁止；多候选 fail-closed。
- 不得写 `continuity`；不得输出 Tangent glyph/语义。

**conformance 向量（SPK-5）**

- 见 §6；所有 required 向量必须真栈/真实 solver 执行，不以 mock 代替失败/
  undo/冲突/冷开。

**失败零写（SPK-2/3）**

- solver 失败、unsupported、冲突、取消、超时、capability 缺失：design
  revision/hash/journal 不变；无 output/Region；无部分 constraint；无假 glyph。
- 设计写路径必须“先校验/求解、后事务写”；不得先写后回滚。

**版本/许可（SPK-5）**

- shared 契约/求值版本、solver capability/artifact digest、conformance suite
  version、extractor/sampler version 分开命名、可审计。
- libslvs GPL 仅纯 SaaS；不打包客户侧；native 改动按 P0-08 记录；本 ADR 不做
  许可结论。

### 5.4 停止/回退条件

- 若 SPK-0 无法在 Owner/ARB 处得到唯一语义 tuple → 保持 C（gated）。
- 若 SPK-1 无法在容差内证明求值确定性/插值精确 → 不进入 solver；C。
- 若 SPK-2 需要扩 v1 冻结协议或引入未授权 native → 停止，重新 ADR。
- 若 SPK-3 端点关系无法在不猜坐标的前提下定义 → Normal 不实现；C。
- 若 SPIKE 发现 Onshape live 语义与候选冲突且无法对拍 → 不得宣称 1:1；
  要么改语义，要么保持 gated。
- 任何阶段不得以“先近似上产品”作为回退；回退只能是 C。

---

## 6. Conformance 向量（Draft）

> 容差数值、采样段数、hash 策略均为 Draft，待 Owner/ARB 与 spike 冻结；本表
> 不是已通过证据。所有失败/undo/冲突/冷开向量必须在真实 solver/真栈执行。

### 6.1 求值（Evaluation）

| ID | 输入 | 期望 |
|---|---|---|
| FS-E01 | 2 点 + 双导数（Hermite 特例，仅 A 子集或 B） | 曲线为单段三次 Hermite；Bézier 控制点 `P0+D0/3`、`P1−D1/3`；端点导数精确 |
| FS-E02 | 3+ 点开放 fitSpline | 曲线精确通过每个拟合点；内部 C2（按冻结语义）；无自交要求另定 |
| FS-E03 | 缺省端点导数 | 按冻结的默认端点条件求值；端点切向由曲线导出；确定性 |
| FS-E04 | 显式 `startDerivative`/`endDerivative` | 端点导数与输入一致（容差内）；方向/量纲语义按冻结定义 |
| FS-E05 | `closed=true`（若第一切片支持） | 周期闭合；接缝 C2/C1 按定义；首尾点/导数一致；采样闭合 |
| FS-E06 | 连续重复点/零长度/零导数/非有限 | 稳定失败码；无 NaN/Inf；零写 |
| FS-E07 | 同一输入重复求值/冷开 | 同采样/hash（容差内）；无时间/顺序依赖 |
| FS-E08 | shared 求值 vs solver 重建 vs profile 采样 | 三者一致（容差内）；差异必须可解释/版本化 |

### 6.2 Solver

| ID | 场景 | 期望 |
|---|---|---|
| FS-S01 | 无约束 fitSpline | DOF 按冻结的顶点结构计算：`start`/`end` 与首末 `fitPoint` 别名时为 2×拟合点数，否则另计；求解不改变曲线 |
| FS-S02 | 固定部分拟合点/拖动内部点 | 解后曲线精确插值解后点；无隐藏 DOF；确定性 |
| FS-S03 | line + fitSpline Normal（共享端点/coincidence） | 端点切向·直线方向≈0；DOF 净 −1；无 `continuity`；无 Tangent 归因 |
| FS-S04 | 端点关系缺失/多候选/类型不符 | 稳定 unsupported/invalid 码；零写；不猜坐标 |
| FS-S05 | 过约束/冲突 | conflict 诊断；零写；不 fake solved/DOF |
| FS-S06 | 取消/超时/worker fault | 零半写；无旧帧冒充；可重试 |
| FS-S07 | 一次 undo | 一次恢复约束/几何；无残留 |
| FS-S08 | 冷开/重启 | 同结果/容差内；hash 可复算 |
| FS-S09 | B 子集下 >2 点/缺导数/closed | 必须 `unsupported`；零写；不得近似 |
| FS-S10 | capability 缺失/descriptor 不匹配 | K10/fitSpline 能力 off；零写；审计 |
| FS-S11 | 共享 vertex ID（若第一切片采用） | solved vertices 唯一、无重复行；owner/role 覆盖设计；否则 fail-closed（不得把重复行当成功） |
| FS-S12 | fitSpline 顶点角色结构（`fitPoint[i]` 连续；`start`/`end` 与首末拟合点一致） | 缺失/重复/不一致 → invalid/零写；不得把结构错误当可解 |

### 6.3 Normal 专项

| ID | 场景 | 期望 |
|---|---|---|
| FS-N01 | line 端点 + fitSpline 起点共享 vertex ID | Normal 精确；无新增 DOF；glyph 归 Normal |
| FS-N02 | line 端点 + fitSpline 端点 coincidence | Normal 精确；coincidence 保持；无共享 ID 也可解 |
| FS-N03 | 两个端点都满足关系 | 歧义 fail-closed；零写 |
| FS-N04 | 坐标重合但无共享 ID/coincidence | 拒绝；`sketch/profile-near-miss` 语义不得被 Normal 绕过 |
| FS-N05 | Normal + `continuity` 字段 | `sketch/continuity-kind-mismatch` 零写 |
| FS-N06 | 冲突/过约束 | conflict；零写；不降级为 Tangent |

### 6.4 零写、事务、undo、版本

| ID | 场景 | 期望 |
|---|---|---|
| FS-Z01 | 任一失败/不支持 | design revision/designHash/journal 不变；无 output/Region；无部分 constraint |
| FS-Z02 | 任一失败 | 无 fake glyph/solved/DOF；不静默降级 |
| FS-Z03 | 一次 Normal 创建 | 一个 EditTxn/FeatureOp；一次 undo 完全移除 |
| FS-Z04 | capability 丢失/flag off | 既有数据保留但 gated；不删/不改写；显式用户动作才迁移 |
| FS-V01 | descriptor/artifact/conformance digest 不匹配 | 能力 off；零写；审计 |
| FS-V02 | 旧 solverVersion/旧 conformance 结果 | 不消费；重跑或 off |
| FS-V03 | 未配对 backend/旧客户端 | 稳定 fail-closed；不把未知当支持 |
| FS-V04 | 提取器/采样版本变化 | 旧 output record 按策略重建/拒绝，不静默复用 |

---

## 7. 失败零写、事务、undo 与诊断

### 7.1 写路径

- v2 设计写必须“先结构校验/求解、后事务写”；失败零写。任何 fitSpline/Normal
  失败不得留下半实体、半约束、半 output。
- fitSpline 顶点结构（`fitPoint[i]` 连续、`start`/`end` 与首末拟合点一致）必须
  在求解前校验；shared 当前 parser 只校验单体 role 合法、不校验 kind↔role 结构
  （`sketch-ir.ts:2478-2501`、`:3539-3619`），backend 必须补结构门，缺失/重复/
  不一致 → invalid/零写。
- 设计事实（fitSpline 几何、normal 约束）与求解产物（solved fit points、
  curve reconstruction、profile/output）分离；solved 数据不回写设计 params。
- 复用现有 stable code：`sketch/entity-kind-unsupported`、
  `sketch/unsupported-binding`、`sketch/missing-binding`、
  `sketch/stale-binding`、`sketch/constraint-cardinality`、`sketch/invalid-value`、
  `sketch/continuity-kind-mismatch`；solver 侧既有 unsupported/conflict/cancel
  码继续使用。`sketch/continuity-unsupported` 等仍是 Continuity ADR 的草案码，
  未冻结；不得在本文中当作已存在。
- 不得发明“成功但降级”的路径：不能把 Normal 解成 Perpendicular/Tangent、
  不能把 fitSpline 解成 cubic/折线、不能返回 fake solved/DOF/glyph。

### 7.2 事务与 undo

- 一次 Normal 创建/编辑 = 一个 FeatureOp/EditTxn；一次 undo 完全移除约束与
  solver 状态；不得半成功。
- preview/试算零写；求解失败不得进入事务；事务内不得再触发第二次求解。
- 冲突/过约束状态必须来自 solver 结果；不得伪造或静默翻转 driving。

### 7.3 诊断

- 必须区分：unsupported（能力/kinds/端点）、invalid（几何/选择/参数）、
  solve-failed（数值/预算/超时）、conflict（过约束/冗余）。
- 诊断 detail 可带 solverId/version/artifact digest/conformance 版本；
  不得带私有源码路径/构建日志/用户数据。
- UI 必须显示禁用原因；未支持时不得显示成功 glyph 或 solved 状态。

---

## 8. 版本、capability、许可与发布

### 8.1 shared 契约与版本列车

- fitSpline 求值语义是**契约变更**：即使 A1 不新增几何字段，也必须把算法/
  参数化/端点条件/采样写进 shared 契约与测试，并更新 modeling freeze/
  contract bundle；若新增 `degree`/`knots`/参数值（A2），必须 schema 版本化、
  迁移与回滚。
- 若 RPC/DTO 面变化（不预期第一切片需要新 RPC 方法），必须 bump
  `interfaceVersion` 并走 shared → backend → web 配对发布；不得只改 manifest。
- profile/output 提取器/采样策略版本必须 bump；旧 output record 按重建/拒绝
  策略处理，不得静默复用。

### 8.2 capability descriptor（fitSpline/Normal 相关字段）

按 Continuity Gate ADR K-03..K-12 的 descriptor 模型，至少需要：

```ts
interface FitSplineSolverCapability {
  readonly schemaVersion: string;
  readonly solverId: string;
  readonly solverVersion: string;
  readonly artifactDigest: string;
  readonly interfaceVersion: string;
  readonly buildId: string;
  readonly deterministic: boolean;

  /** 仅列实际支持组合；未列=不支持。 */
  readonly fitSpline: {
    readonly supported: boolean;
    readonly semanticsVersion: string;     // 冻结的求值语义版本
    readonly degree: number;
    readonly parameterization: "uniform" | "chord" | "centripetal" | "persisted";
    readonly closed: boolean;
    readonly endpointDerivatives: "fixed" | "solver-variable" | "unsupported";
    readonly minFitPoints: number;
    readonly maxFitPoints: number;
    readonly hermiteOnly: boolean;         // B 子集必须为 true；A 为 false
  };

  readonly supportedConstraints: readonly SketchConstraintKind[]; // 含 normal 的实支持
  readonly normal: boolean;
  readonly tolerances: {
    readonly linear: number;
    readonly angular: number;
  };
  readonly conformance: {
    readonly suiteVersion: string;
    readonly resultDigest: string;
    readonly vectorsPassed: number;
    readonly vectorsFailed: number;
    readonly generatedAt: string;
  };
}
```

> 字段/命名/位置以实现 schema 为准；本草案不冻结。descriptor 不得携带私有
> 源码路径/构建日志/密钥。

### 8.3 能力权威与版本

- 以 worker 启动握手返回 descriptor；MS 校验 schema/artifact digest/
  interfaceVersion/签名（release）与有效期；web 只消费脱敏 projection；
  前端不得硬编码 `fitSpline`/`normal` 支持。
- conformance 结果必须绑定 `artifactDigest + semanticsVersion + suiteVersion`；
  artifact/语义/套件变化 → 重跑；旧结果/缓存不消费。
- **不得沿用旧 solverVersion** 让 receipt/cache 误命中；新增 fitSpline/Normal
  能力必须有新的 identity/版本与审计。
- 任一 required conformance 失败 → fitSpline/Normal 整体 off；Phase 1 不做
  “部分实体 kind/部分子集静默启用”。B 的 Hermite 子集若要启用，必须作为
  显式 capability（`hermiteOnly=true`）由 Owner/ARB 批准，不是“部分 kind 通配”。

### 8.4 许可与 native

- libslvs 为 GPL-3.0-only，当前仅纯云 SaaS 姿态（X-08）；不得打包进客户侧
  产物；on-prem 需另案。
- 若 v2-native capability 需要 native 求解器扩展：按 P0-08 记录源码/构建/
  provenance/ctest/下游回归；私有证据不入公共仓；只保留一个 canonical
  native。
- 若未来切绳墨：其能力/许可/契约另行立项；本 ADR 不依赖/不预设。
- 本 ADR 不作为 SBOM/Legal/Release 的许可结论；release 仍需独立门。

### 8.5 默认 off、CCB 与回滚

- 所有 fitSpline/Normal 能力默认 **off**；工具不注册、capability gated。
- 产品启用需：ADR 批准 + shared 契约 + solver capability/conformance +
  live 证据（或 Owner 批准的 blocked-evidence）+ CCB/release owner + 配对发布。
- 回滚：flag off → 请求返回 unsupported/零写；既有数据保留且 gated，不删除/
  不改写/不降级；恢复需重新 conformance + Owner。
- 旧客户端/未配对 backend 必须按 unknown-kind/unsupported fail-closed。

---

## 9. 需要 Owner/ARB 决定的问题

### 9.1 路线与语义

1. **A/B/C 路线**：选择 A（通用精确）、B（Hermite 特例）、还是 C（保持
   gated）？若选 B，是否同意其能力只能称为 Hermite 子集、不得称通用
   fitSpline/K10 full？
2. **A1 vs A2**：采用固定算法（均匀参数化、自然/夹持端点，不新增持久字段），
   还是持久化次数/节点/参数值以追求 Onshape 参数化保真？
3. **次数/参数化/端点条件**：三次是否足够？均匀/弦长/向心？自然/not-a-knot/
   夹持？缺省导数时用哪种端点条件？需不需要 C2 内部连续？
4. **端点导数权威**：`startDerivative`/`endDerivative` 是设计固定常量（切向
   冻结），还是 solver 变量/切线手柄（需持久身份与角色）？这直接决定 Normal
   语义与 DOF。
5. **closed 语义**：第一切片支持周期闭合，还是先拒绝 `closed=true`？若支持，
   首尾点/导数/接缝条件如何定义？
6. **退化规则**：连续重复点、共线、零长度段、零导数：创建期拒绝、求解期拒绝，
   还是允许但 profile fail-closed？不得静默回退。

### 9.2 端点与共享顶点

7. **Normal 端点关系**：第一切片接受共享 vertex ID、显式 coincident，还是
   两者都接受？是否要求 Normal 自动创建 coincidence？
8. **shared-vertex 依赖**：若需要共享 vertex ID，是否先立项 shared-vertex/
   merge 编辑 op ADR 并修复 solver-neutral IR/result lineage owner？公共计划
   §8.4 记录的“生产 dispatcher 对共享 vertex ID 产生重复 solved vertex 行”
   必须先修复，否则 shared-endpoint Normal 不能端到端。该问题同时影响 C13
   Region，需与 C13 计划协调。
9. **歧义策略**：line 与 fitSpline 两端都满足关系、存在多个 coincident/
   共享端点时，是否一律 fail-closed？是否允许用户显式选择端点（需新 binding
   语义/ADR）？
10. **shared 目标策略是否收紧**：当前 `normal` 只校验 kind/有限性，不校验
    共享端点/coincidence。是否在 shared 增加端点关系校验（防止设计出永远无法
    求解的 Normal），还是保持 backend fail-closed？

### 9.3 精度、容差与证据

11. **精确性容差**：插值点误差、端点导数误差、solver 残差（线性/角度）、
    shared vs solver vs profile 一致性容差；是否要求跨平台确定性？
12. **采样策略**：每跨段数/总段数/自适应；是否允许自适应但需确定性；采样
    版本如何进入 outputHash/提取器版本？
13. **live 证据**：是否必须采集 Onshape sketch spline 的形状/切向/closed/
    Normal 行为才能宣称 1:1？若无法采集，是否接受“XJ 自定语义、非 1:1”并
    保持 gated/partial？SK-K10 当前仍 reviewed/not accepted，error/undo/
    conflict 未采集。
14. **证据边界**：fitSpline/Normal 的 solver 日志/artifact/conformance 结果
    如何以脱敏形式进入公共仓？是否只放指针与结论？

### 9.4 能力、版本与发布

15. **capability 粒度**：一个 `fitSpline` 能力，还是 `fitSpline.hermite` 与
    `fitSpline.general` 分开？B 必须显式为子集；A 的 descriptor 如何表达
    closed/导数/点数上限？
16. **版本列车**：shared 契约、solver capability、extractor/sampler、
    interfaceVersion 是否同批？K10 与 C13 是否同一 release train？
17. **CCB/发布**：K10 产品启用是否必须等 v2 曲线显示/拾取、真栈失败/undo/
    冷开证据、SK-K10 error/undo/conflict live 或 Owner 批准的 blocked-evidence？
18. **回滚演练**：flag off/artifact 回退/既有 fitSpline+Normal 数据的 gated
    读取/不删不改写，是否作为启用前置？

---

## 9.5 Spike 结果（2026-12-09 追加；不改变本 ADR Draft 状态）

- **B（Hermite 窄子集）**：精确；可用 conic 式 **derived-curve** 映射（只解
  `fitPoint` 顶点，解后用 solved points + 持久导数重建），**不依赖 legacy 四句柄
  CUBIC 的移动 handle**。原 ADR 对 B 需要 legacy affine coupling 的假设需修正。
  B 的 Normal 端点切向是固定设计常量（精确但与 fit 点移动解耦）。
- **A（通用 N 点）**：数学上可精确且确定性；solver 几何成本低（仅 fit points，
  无内部曲线 DOF）。真正成本是 shared 语义冻结（参数化/端点条件/closed/退化）
  与 **A-natural 的 v2-native 解析导数 Normal 方程**；A1 = fixed uniform knots
  + natural/clamped + open only 是 solver 友好范围，A2（chord/persisted knots）
  成本更高。
- **Normal**：B / clamped A 的固定 D 方程精确；natural A 需解析导数 residual；
  首弦/相邻点冒充切向不精确；共享 vertex ID 仍受 solved-vertex lineage 阻塞。
- 证据：`K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`（test-only；
  52/52 spike、114/114 combined；K10 仍 gated、生产 dispatcher 仍 fail-closed）。
- **仍待决定**：A/B/C、A1/A2、导数语义、退化、顶点 alias、Normal 关系/方程、
  capability 身份、profile/display、worker 协议、live 证据、CCB/配对发布。
  本 ADR 仍 **Draft/Pending**，不因 spike 自动批准或实现。

---

## 9.6 A1 第一实现切片（2026-12-09；默认 off，不改变 Draft 状态）

- shared：`fit-spline-a1-v1` evaluator/sampler（cubic C2、uniform、natural/
  clamped、open-only、deterministic 8 samples/span、O(N)），descriptor
  `productEnabled:false`/`capabilityStatus:"gated"`；28 新测试，shared 1872 PASS。
- 私有：default-off derived-curve mapping（fitPoint 顶点、无 legacy curve
  entity、每 vertex 一行、deterministic lineage）；clamped、natural N=2 与
  **natural N>2 exact v2-native 解析方程/Jacobian** 已实现；方向/位置耦合
  line 显式 fail-closed；shared vertex 本切片拒绝。私有 targeted 90 PASS；
  全量回归待 stale test 清理（与 K10/Region 无关）。
- 无 RPC/DTO/schema/paramsVersion/IR/native 变更；生产 factory/dispatcher 未
  启用；web build 与 3652 tests PASS。
- 证据：`K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。
- **仍待**：natural N>2 方程、A2、worker conformance/真栈、fitSpline 显示/
  Normal 工具、shared-vertex、ADR/CCB/发布。K10 保持 gated。

---

## 10. K10 gated 判据与不宣称

### 10.1 K10 保持 gated 的判据（全部满足才可讨论启用）

- [ ] 本 ADR 获 Owner/ARB 批准（不是 Draft）。
- [ ] shared fitSpline 求值/采样语义冻结并有正/负例/确定性测试。
- [ ] v2-native solver capability 实现并通过 conformance（含 DOF/端点切向/
      Normal/冲突/取消/零写）。
- [ ] Normal 端点关系语义确定（共享 vertex ID 或 coincidence），且歧义/缺失
      fail-closed。
- [ ] profile/output 采样与 solver 重建一致；版本 bump；旧记录策略明确。
- [ ] v2 曲线显示/拾取 + Normal 工具/glyph 实现；capability 仍默认 off。
- [ ] 隔离真栈 e2e：成功、失败零写、一次 undo、冷开、旧客户端 fail-closed。
- [ ] SK-K10 live error/undo/conflict 证据 accepted，或 Owner 批准
      blocked-evidence；W0 accepted 状态按实更新。
- [ ] capability descriptor/projection/握手通过；conformance 绑定 digest。
- [ ] CCB/配对发布/回滚演练完成；默认 off 直到 release owner 启用。

在上述条件满足前：`sketchNormal` 保持 `gated`；`fitSpline`/`normal` 求解保持
fail-closed/零写；不得注册工具、不得翻 capability、不得标 F/full/1:1。

### 10.2 不宣称

- 不宣称本 ADR 已批准/已实现/已冻结/已产品启用。
- 不宣称 fitSpline 已可精确求值或已可求解；不宣称 Normal 已支持。
- 不宣称 K10/C13/Slot/G2/G3/Text 已解锁或已完成。
- 不宣称 v2 曲线显示/拾取、v2 Normal 工具/glyph 已存在。
- 不宣称任何 conformance/测试已通过；本文只是 Draft 计划与选项分析。
- 不宣称 shared 契约变更已提交/已发布；不宣称 freeze/bundle 已闭合。
- 不宣称 solver artifact/许可/SBOM 已合规；X-08/Legal/Release 另处理。
- 不推荐 v1 DTO/legacy 路线；不以 cubic/折线/拟合点弦方向冒充 fitSpline/Normal。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**

---

## 附录 A：公共证据索引（便于评审复核）

| 主题 | 公共证据 |
|---|---|
| fitSpline geometry/keys/validation | `luban-cad/packages/shared/src/modeling/sketch-ir.ts:609-615`、`:1658`、`:2083-2098` |
| fitSpline kind info/closed | `sketch-ir.ts:788`、`:802-808` |
| v2 fitSpline 可写/上限/geometry parser | `luban-cad/packages/shared/src/rpc/v2-fields.ts:599-600`、`:605-617`、`:909-947` |
| shared 曲线采样器仅 conic | `luban-cad/packages/shared/src/index.ts:365-380` |
| Normal catalog/非连续性 | `sketch-ir.ts:902`、`:964`、`:1068-1082`、`:1197-1206` |
| Normal v2 目标策略（无共享端点校验） | `sketch-ir.ts:2935-3028`（注释 `:2941-2948`） |
| solver-neutral IR 实体/解析 | `sketch-ir.ts:7974-7983`、`:8266-8338` |
| 顶点结构校验（不校验 kind↔role） | `sketch-ir.ts:2478-2501`、`:3539-3619` |
| profile 按持久顶点 ID 闭合/near-miss | `sketch-ir.ts:5517-5522`、`:5464-5514` |
| v2 编辑 op 无 vertices/共享顶点 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1714-1735`、`:1728-1769` |
| v1 DTO 无 normal | `LubanFeatureRpcInterface.ts:1542` |
| web Normal gated/无工具 | `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:88`、`:222`；`ribbon/sketch-tools.ts:163`；`tools/sketch/SketchAddConstraintTool.ts:223-331` |
| v2 读面返回完整 design + 计数，UI 仍只显示计数 | `apps/web/src/modules/part-studio/internal/sketch-v2-readsurface.ts:108-135` |
| v1 曲线显示只处理 v1 DTO | `apps/web/src/modules/part-studio/internal/sketch-curves.ts:119-160` |
| K10-V2 路线决定 | `docs/architecture/AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md:14-25` |
| 私有审计脱敏结论 | `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md:389-409` |
| V2-K02/V2-F04 | `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md:61-69`、`:89` |
| SK-K10 reviewed/not accepted | `docs/parity/phase1-parity-matrix.json:1552-1592` |
| Continuity Gate 条件批准/K10 仅 G1 | `docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md:9-11`、`:99-108` |
| libslvs GPL（X-08） | `docs/architecture/EXCEPTIONS.md:17` |
| Onshape sketch Spline 行为 | `docs/research/onshape-help-analysis/sections/ps-sketch.md:40`、`:156` |
| 3D Fit Spline 特征近似参数 | `docs/research/onshape-help-analysis/01-PRODUCT-SURFACE.md:89` |

## 附录 B：与 C13/K10 计划的关系

- C13 Conic 的求解路线是“顶点派生曲线 + shared sampler”，不依赖 fitSpline
  求值；C13 可在本 ADR 未决时按自身计划推进（默认 off）。
- K10-V2 的关键路径是 **fitSpline 语义/能力 spike/ADR（V2-K02）→
  fitSpline+Normal（V2-K03）→ K10 UI/真栈（V2-K04）**；本 ADR 只覆盖 V2-K02
  的语义/能力部分。
- V2-F04（可选收缩为端点导数特例）必须以本 ADR 的 B 选项与 Owner/ARB 决定为
  前提；不得默认采用。
- shared-vertex/merge 编辑 op 是 C13 Region 与 K10 Normal 共享端点的共同
  前置；若 Owner 选择共享 vertex ID 路线，需与 C13 计划协调 ADR/CCB。
