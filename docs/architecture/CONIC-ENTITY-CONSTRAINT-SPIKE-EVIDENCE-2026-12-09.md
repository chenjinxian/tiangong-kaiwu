# Conic entity-level constraint exact-solver capability spike（2026-12-09）

> 状态：**Test-only spike evidence；不是 ADR/CCB 批准、不是能力登记、不是产品启用、
> 不是 1:1、不是真栈 e2e。** 未修改产品 dispatcher/port/solver/worker 行为；未接
> RPC/UI；默认 off；无 capability 变化。Gate 不变：G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。
>
> 任务：#49 conic entity-level 约束 exact solver capability spike。
> 依据：Owner 2026-12-09「conic 约束/rho 尺寸/表达式按目标能力实现，但须 solver
> conformance/CCB，默认 off；不得用 chord/bezier/point 近似冒充」
> （`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）；C13 §2/§5
> （`C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`）。
>
> 实现位置（私有 modeling-server，test-only；相对路径，源码不入公开仓）：
> `src/sketch/spike-conic-constraints/`。
> 本文件只记录证据；不修改 `docs/README.md`、V2 计划或任何能力账本。

---

## 1. 结论摘要

1. **数学上可精确表达**：rational quadratic conic 的曲线级约束（point-on-conic、
   line-conic tangent、端点导数关系）可以写成精确代数方程；用辅助参数 t +
   `X·D(t) − N(t) = 0` 等方程，无采样、无 chord、无 bezier 近似。spike 用测试侧
   LM + 前向自动微分求得残差 **1.8e-15…4.7e-13（≤1e-9 要求）**，椭圆/抛物线/
   双曲线 3 类均通过；DOF/rank、退化与不一致 fail-closed 均有断言。
2. **现有生产求解器栈不能精确表达**：vendored libslvs 只有 point/line/circle/arc/
   cubic 实体与固定约束集；没有 conic/rational 实体、没有 point-on-cubic、没有
   任意 equation/residual/Jacobian 注入；frozen worker 协议没有 conic 实体；v2
   dispatcher 把 conic 映射为 3 个顶点并拒绝 entity binding；shared design parser
   以 `sketch/unsupported-binding`（reason `conicEntityConstraintUnsupported`）
   fail-closed。**这是 API/协议缺口，不是容差问题**；不得用近似冒充。
3. **最小可行路径**：需 native solver 扩展（新增 rational-quadratic 实体与
   point-on-conic / line-conic tangent 约束方程）或独立 solver-neutral 后端实现
   精确残差；两者都必须 ADR/CCB，默认 off。native 路径还受 GPLv3/纯云姿态与
   native provenance/构建/容器约束。详见 §6。
4. **真实栈正/负证据都已跑**：真实 `slvs.node`（进程内与真实 fork worker）能精确
   求解 point-on-circle 与 cubic **端点**切向（对照）；conic entity 约束在
   dispatcher/parser 层被拒绝，未进入 native，未做近似。

**不宣称**：conic 约束已实现、C13 完成、1:1、Gate/Stage 变化或产品可用。

---

## 2. Capability matrix（现有 slvs API / wire / IR）

### 2.1 原生 libslvs

| 能力 | 现有支持 | 结论 | 源码/API 证据 |
|---|---|---|---|
| 辅助未知量（auxiliary unknown） | 任意 POINT_IN_2D 参数、DISTANCE 参数；`PT_ON_LINE` 等约束会为内部参数 `valP` 自动加参数 | **有**，但不能把辅助参数与自定义 conic 方程绑定 | `native/slvs/include/slvs.h:51-67`（实体）、`:83-120`（约束）；`src/constrainteq.cpp:250-271`（`ConstraintBase::Generate` 为 PT_ON_LINE 加 `valP`） |
| 参数化 point-on-curve | `PT_ON_CIRCLE`（实际是圆柱面距离方程）、`PT_ON_LINE`（无限直线） | **仅 line/circle**；没有 point-on-cubic、没有 point-on-conic | `src/constrainteq.cpp:659-674`（PT_ON_LINE）、`:676-698`（PT_ON_CIRCLE） |
| 自定义方程/表达式 | `Slvs_Constraint` 只有固定 `type` + 数值槽；方程由 solver 内部 `GenerateEquations` 生成 | **无** | `slvs.h:122-140`；`src/constrainteq.cpp` 的 `case Type::*` 固定集合 |
| 自定义 residual/Jacobian 注入 | C API 无回调、无表达式字段、无 equation 输入 | **无** | `slvs.h:143-205`（`Slvs_System` 只有 param/entity/constraint/dragged/failed）；`addon.cc:20-44` wire 只有数值槽 |
| cubic/spline 实体 | `SLVS_E_CUBIC` 四个控制点、多项式三次 Bezier | **有（仅多项式）** | `slvs.h:65,326-342`；`src/entity.cpp:938-1006`（cubic 实体自身不生成方程） |
| cubic 曲线约束 | `CUBIC_LINE_TANGENT` 只作用于 **start/finish 端点**；`CURVE_CURVE_TANGENT` 只按端点配对 | **仅端点切向；无内部参数点/切向** | `src/constrainteq.cpp:953-976`（CUBIC_LINE_TANGENT）、`:978-1013`（CURVE_CURVE_TANGENT） |
| rational quadratic（权重 w≠1）实体 | 无实体类型、无权重槽 | **无** | `slvs.h:51-67` 实体枚举 |
| 任意 curve-level 方程（如 X·D(t)−N(t)=0） | 无 | **无** | 同上的固定约束集；无 equation/expression 注入 |

### 2.2 Worker / IR / shared 契约

| 层 | 现状 | 证据 |
|---|---|---|
| frozen legacy 请求（`SolverTypes`） | 实体仅 point/line/circle/arc/spline；约束仅固定 19 种；无 conic、无 conic entity binding | `src/sketch/SolverTypes.ts:23-29,75-84,198-207` |
| v2 IR dispatcher | conic 是“无内部 DOF 的派生曲线”：3 个顶点映射为 3 个 legacy point；`rho` 不进 solver；绑定 conic **entity** 的约束一律 `solver-port/unsupported-constraint`；`curvature/flow/pierce` 无映射 | `src/sketch/SketchSolveWorkerDispatcher.ts`：`buildLegacyEntities` conic 分支、`resolveBinding` 的 conic/fitSpline 拒绝、`expandConstraint` 末尾 `failKind` |
| shared design parser | conic entity-level 约束 fail-closed：`sketch/unsupported-binding`，reason `conicEntityConstraintUnsupported`（tangent/fix/coincident/...）；仅 `conicRho` dimension 允许 entity binding | `luban-cad/packages/shared/src/modeling/sketch-ir.ts` 的 `validateConicEntityConstraintPolicy`（约 3052-3098）；C13 §2 |
| shared solver-neutral IR | 有 `tangent/coincident/curvature/normal/pierce` 等 `ManualConstraintKind` 与 entity binding 形状；结构校验本身不执行 conic entity policy（policy 在 design parser；dispatcher 独立拒绝） | `sketch-ir.ts:893-910`（kinds）、`:1124-1136`（binding）、`:8135-8210`（solver-neutral IR） |
| 生产 path | 默认 off；conic 能力 gate 仍 pending；conic entity 约束无 RPC/UI/注册 | C13 evidence §4/§5；本 spike 未改任何产品文件 |

### 2.3 精确性数学结论（为什么现有 primitive 不够）

- 固定形式（与 shared `sampleConic` 一致）：
  `w = rho/(1−rho)`，
  `P(t) = ((1−t)²P0 + 2t(1−t)wP1 + t²P2) / ((1−t)² + 2t(1−t)w + t²)`。
- 对 `0<rho<1`，`w>0`；`D(t)=1+2(w−1)t(1−t)`。
  - `t∈[0,1]`：`D(t) > 0`（最小值 `min(1,(1+w)/2) > 0.5`），清分母在弧段上精确、
    无有限增根。
  - `rho>0.5`（w>1）：`D(t)` 在 `[0,1]` 外有两个实极点
    `t=(1±√(1+2/(w−1)))/2`；投影参数可跨极点换叶，因此**必须**对 t 做区间
    约束/事后校验，或改用隐式 conic 方程并做分支选择。
- 现有 primitive 只能生成 circle/line 距离、角度、平行/垂直、对称等固定形式方程；
  没有可组合的标量表达式变量，无法把 `X·D(t)−N(t)` 这种由 4 个点坐标与权重
  决定的方程注入 solver。cubic 只能表示 rho=0.5 的抛物线（次数提升为精确三次），
  且仍无 point-on-cubic/内部切向原语；rho≠0.5 的 rational conic **不是多项式曲线**
  （若三次多项式 X(t) 满足 X(t)D(t)=N(t)，左侧 5 次、右侧 2 次，矛盾），任何
  cubic/chord 都只能近似。

---

## 3. 精确方程（spike 采用的映射）

变量：conic 三控制点 P0/P1/P2、rho（solve 中输入常数或设计标量）；约束辅助参数 t。

1. **point-on-conic**（2 方程，长度单位）：
   `X·D(t) − N(t) = 0`（x/y 各一条）。
   变量 X(2)+t(1)，方程 2 → 净 −1 DOF。
2. **line-conic tangent**（4 方程）：
   - 接触点在线上：`cross(B−A, X−A)/|B−A| = 0`；
   - 接触点在 conic 上：`X·D(t) − N(t) = 0`（2 条）；
   - 曲线在 t 处切向与 line 平行：
     `cross(B−A, V(t)) / (|B−A|·|V(t)|) = 0`，
     其中 `V(t) = N'(t)D(t) − N(t)D'(t)`，`P'(t)=V(t)/D(t)²`。
   变量 B(2)+X(2)+t(1)；加上线长约束后 5 方程 → 净 −1 DOF（与 Onshape 语义的
   “tangent 去 1 DOF”一致；产品语义仍未采集/未冻结）。
3. **端点导数关系**：
   `V(0)=2w(P1−P0)`、`V(1)=2w(P2−P1)`，故 `P'(0) ∥ P1−P0`、`P'(1) ∥ P2−P1`。
   这是精确的；且 **端点切向可以用现有 legacy primitive 表达**（起/端点 coincidence
   + 与 P0P1 / P1P2 辅助线 parallel），但它不是内部 point-on-conic/tangent 的替代。
4. **curvature**：`κ(t)=|P'×P''|/|P'|³`，用解析一/二阶导数计算；spike 只验证公式
   与导数参考，不宣称 curvature constraint 的产品语义。

> 明确边界：t∈[0,1] 是**不等式**，等式方程不能强制。任何生产映射都必须在
> init/branch 选择后做 `t∈[0,1]` 校验（或采用隐式 conic + 分支判定），否则可能
> 返回扩展曲线/另一叶的解；spike 已用 `t=1.4` 场景证明“残差为 0 但不在弧段内”。

---

## 4. Spike 实现与 conformance 结果

实现（全部 test-only，未被产品 import）：

| 文件 | 作用 |
|---|---|
| `src/sketch/spike-conic-constraints/dual.ts` | 前向模式 dual 数（精确解析 Jacobian；无有限差分） |
| `.../conicExact.ts` | rational quadratic 精确求值、一/二阶导数、point-on-conic / line-conic tangent / endpoint tangent 残差、退化校验 |
| `.../lm.ts` | Levenberg-Marquardt（damped least squares）+ 数值 rank/DOF；测试侧求解器，非生产后端 |
| `.../exactConicSolver.spike.test.ts` | 33 个方程级 conformance 测试 |
| `.../nativeStackBoundary.spike.test.ts` | 10 个真实 native/worker/dispatcher/parser 边界测试 |

固定 fixture：P0=(0,0)、P1=(6,8)、P2=(12,0)；rho 分别 0.3（ellipse）、0.5
（parabola）、0.7（hyperbola）；`classifyConicRho` 与 shared `sampleConic` 交叉校验
（同参数点差 ≤1e-12）。

### 4.1 方程级 conformance（33 tests PASS）

| 场景 | 迭代 | 残差最大值 | 结果 |
|---|---|---|---|
| ellipse rho=0.3 point-on-conic | 3 | 1.0125e-13 | converged；t≈0.4；DOF 0（x 固定）/ DOF 1（自由） |
| parabola rho=0.5 point-on-conic | 3 | 1.7764e-15 | 同上 |
| hyperbola rho=0.7 point-on-conic | 3 | 4.6896e-13 | 同上 |
| ellipse line-conic tangent | 5 | 8.8818e-16 | converged；rank 5/DOF 0（含线长）；rank 4/DOF 1（不含线长） |
| parabola line-conic tangent | 4 | 8.5962e-14 | 同上 |
| hyperbola line-conic tangent | 4 | 1.7764e-15 | 同上 |
| 多初值确定性（3 类） | 3/2/3、3/2/3、3/2/4 | ≤4.7e-13 | 解在 1e-8 内一致；rank/dof 一致 |
| 端点切向（3 类） | — | ≤1e-12 | P'(0)∥P1−P0、P'(1)∥P2−P1；线过起点的 t=0 切向可精确求解 |
| 不一致系统（x/y 固定离 conic） | — | 3.5251（不收敛） | `not-converged`，无假成功 |
| 越界 t=1.4（3 类） | — | ≤2.1e-13 | 收敛但 `t>1`；区间谓词 false（必须事后校验） |
| 非法 rho（0/1/−0.2/NaN/∞）、start=end、共线/非有限控制点 | — | — | fail-closed（`invalidRho` / `startEqualsEnd` / `degenerateControl` / `nonFinitePoint`） |
| 64 段 chord 最大偏差 | — | 9.9389e-4 / 9.7656e-4 / 9.2652e-3 | >1e-4，且 >1e5×1e-9；chord 不能冒充 |
| 三次插值最大偏差 | — | 0.18527 / 4.4409e-15 / 0.63629 | 仅 rho=0.5 精确（次数提升）；其余非多项式，不能用 cubic 冒充 |
| 导数/曲率参考 | — | ≤1e-10（一阶 complex-step）/ ≤1e-7（二阶 Richardson） | κ(0.37)=0.10476 / 0.18744 / 0.32582 |
| 分母 | — | — | [0,1] 内 D≥min(1,(1+w)/2)>0.5；rho=0.7 的两极点均在区间外 |

### 4.2 真实栈边界（10 tests PASS，无 mock）

| 测试 | 结果 |
|---|---|
| 真实 `slvs.node` point-on-circle（进程内 `SlvsSolver`） | `underconstrained` dof=1；点到圆心距离与半径差 **8.88e-16** |
| 真实 `slvs.node` cubic **端点**切向（`CUBIC_LINE_TANGENT`） | `ok`；切向 sine **0**；线长误差 **1.78e-15** |
| 真实 fork worker（`SolverWorkerMain.ts` + `LUBAN_SOLVER_WORKER_MODE=slvs` + 真实 `slvs.node`）point-on-circle | 成功；残差 **8.88e-16** |
| 真实 fork worker cubic 端点切向 | 成功；sine 0；线长误差 1.78e-15 |
| v2 dispatcher + 真实 worker：conic IR **仅顶点约束**（fix start） | `completed`；`underConstrained` dof=8；solved conic start=(0,0)（当前产品边界=顶点） |
| dispatcher：conic **entity** tangent binding | `rejected`，`solver-port/unsupported-constraint`，未派发 |
| dispatcher：conic **entity** coincident binding | 同上（mapping 阶段拒绝） |
| shared design parser：tangent/fix/coincident entity binding | `sketch/unsupported-binding`，reason `conicEntityConstraintUnsupported` |
| shared design parser：`conicRho` dimension entity binding | 通过（唯一允许的 conic entity binding） |
| frozen legacy 请求 schema 携带 conic entity | 结构校验拒绝（无该 kind/字段） |

### 4.3 执行的检查

- `npx vitest run src/sketch/spike-conic-constraints` → **2 files / 43 tests PASS**
  （33 方程级 + 10 真实栈）；耗时约 4.8s（含真实 worker 启动）。
- `npx tsc --noEmit` → exit 0（全项目；无 spike 错误）。
- `npx eslint src/sketch/spike-conic-constraints` → exit 0。
- 本地 native 绑定存在：`native/slvs/build/Release/slvs.node`；真实 worker 通过
  `forkSolverWorker` + `--import tsx` 启动。
- **未跑隔离真栈 e2e**（按任务边界）；没有 release/CCB 证据。

---

## 5. 精确 blocker（现有栈为何不可行）

1. **Native API 缺口**（`slvs.h` / `constrainteq.cpp` / `entity.cpp`）：
   - 无 rational conic 实体、无权重参数；cubic 只支持多项式且无内部参数。
   - 无 point-on-cubic / point-on-conic / 内部参数切向；`CUBIC_LINE_TANGENT` 只在
     start/finish 端点。
   - 无 generic equation/expression/residual/Jacobian 注入；`Slvs_Constraint` 的
     `type` 是固定枚举，方程由内部生成。
2. **Wire/协议缺口**：`addon.cc` 只搬运固定数值槽（无表达式/方程字段）；
   `SolverTypes` 实体/约束 union 无 conic；worker 协议的 solve payload 复用该
   schema。
3. **IR/契约缺口**：dispatcher 把 conic 当“无内部 DOF 的派生曲线”，绑定 entity 的
   约束 fail-closed；shared design parser 以 `conicEntityConstraintUnsupported`
   fail-closed。当前无冻结的 point-on-conic/tangent binding role 语义。
4. **不能靠近似绕过**：chord/采样在 64 段下偏差 ~1e-3…1e-2（远超 1e-9）；cubic
   对 rho≠0.5 偏差 ~1e-1；即使 rho=0.5 的三次表示精确，也没有 point-on-cubic/
   内部切向原语。任何 chord/bezier/point 替代都不满足 Owner 决策与 C13 §2。

因此：**数学可行 ≠ 现有 solver 栈可实现**。当前生产路径保持 fail-closed 是正确的。

---

## 6. 最小可行路径与验证计划

### 6.1 方案 A：native libslvs 扩展（推荐，若坚持 libslvs 单一求解路径）

- **新增实体**：`SLVS_E_RATIONAL_QUADRATIC`（point[0..2]=P0/P1/P2，param[0]=权重
  或 distance 参数；实体自身不生成内在方程）。
- **新增约束**：
  - `SLVS_C_PT_ON_RATIONAL_QUADRATIC`：在 `ConstraintBase::Generate` 中加内部参数
    t（仿 `PT_ON_LINE` 的 `valP`），`GenerateEquations` 加 2 条
    `X·D(t)−N(t)=0`；
  - `SLVS_C_RATIONAL_QUADRATIC_LINE_TANGENT`：内部参数 t，加接触点在线 +
    `cross(line, V(t))=0`（接触点由 P(t) 给出）；
  - 端点导数可用现有 parallel/coincidence 组合，或单独约束。
- **改动面**：`slvs.h`、`src/sketch.h`（枚举/结构）、`constrainteq.cpp`；`addon.cc`
  的 wire 可能无需新字段（`type`、`point[4]`、`param[4]`、`entityA/B`、`other`
  已通用；`entityC/entityD` 未接线，但本方案不需要）；TS 侧需 `SlvsSolver` 新
  kind 映射、frozen schema/worker 协议扩展与 dispatcher 映射。
- **必须解决**：
  - `t∈[0,1]` 区间：等式方程无法表达不等式；需 init/branch + 事后校验，或隐式
    conic + 分支选择；越界必须 fail-closed。
  - 极点/近退化：rho→0/1、rho>0.5 的极点、控制点多边形近共线；需要条件数/尺度
    归一化与 conformance 用例。
  - 多解/多切向：构造性初值 + 分支稳定性；确定性/可复现实验。
  - 多方程约束的 `failed[]`/DOF/冗余归因：1 个用户约束展开 2-3 条方程时，
    failed 归因、rank/dof 与冲突扫描需重新定义并测试。
  - GPLv3/许可证：vendored libslvs 为 GPL-3.0（`native/slvs/VENDOR.md:13,204-210`），
    当前仅纯云服务姿态；native 改动属 GPL 衍生，必须 ADR/法务/provenance/CCB，
    不得把 native 证据写入公开仓。
  - native 构建/CI/ABI/容器：win32/linux 构建、probe、Job Object/cgroup、
    `slvs.node` 哈希/attestation 与发布批次。
- **验证计划**：把本 spike 的 33 个方程级用例搬成真实 worker/native conformance
  （残差 ≤1e-9、DOF/rank、越界/退化/不一致、随机化 property、近退化 rho、真实
  worker 进程、跨平台、性能预算），再由 CCB 决定默认 off→gated 的启用。

### 6.2 方案 B：独立 solver-neutral 后端（绳墨/专用数值后端）

- 在 solver-neutral 契约下实现精确残差/Jacobian（本 spike 的 LM 是数学原型），
  补齐：鲁棒 LM/trust-region、rank/DOF、冲突归因、分支/区间、确定性 seed、性能
  与 worker 协议 v2/identity。
- 不触碰 GPL native；但需要新的 solver backend 与 conformance/CCB；工作量大于
  方案 A 的 native 切片，且与“过渡期 libslvs”并行期需要 solver identity/回滚。
- 适合作为长期绳墨路径，或以 feature flag 在测试/影子模式先验证。

### 6.3 方案 C：向 libslvs 注入自定义方程/回调

- C API 无此能力；需深度改造 solver 的 expression/equation 内核，风险与维护成本
  高于新增 conic primitive；**不建议**。

### 6.4 共享契约与产品面（任一方案都需要）

- `ManualConstraintKind` 已有 `tangent/coincident/curvature/normal/pierce`，无需新增
  用户 kind；需要冻结 conic **entity** binding 的 role 语义（curve/contact 等）、
  接受策略（当前 `conicEntityConstraintUnsupported` 需在 capability flag 后放开）
  与 `SKETCH_B1_IMPLEMENTATION_GATES` 的 conic 子门；RPC/UI 另行 ADR。
- 默认 off、capability gated、双端同发布；不得把 spike 代码接入产品。

### 6.5 性能/收敛观察（test-side，仅参考）

- 小型系统（3-5 变量）：2-5 次 LM 迭代，0-1 ms/solve（本机）；
  残差 1.8e-15…4.7e-13。真实 native 的表达式引擎条件数与大规模草图性能**未测**；
  方案 A 必须补真实 worker 的性能/收敛/超时与取消边界证据（libslvs 无进度/取消钩子）。

---

## 7. 边界与未决

- **未改产品**：dispatcher/port/solver/worker/RPC/UI/能力注册均未改；spike 仅在新增
  test-only 目录。
- **未提交/未发布**：私有仓文件未 commit/push；本证据文档未 commit。
- **未声明**：不声称 conic entity 约束已实现、C13 完成、1:1、产品可用、Gate/Stage
  变化或 CCB 批准。
- **仍阻塞**：产品语义（Onshape 约束种类/方向/coincidence/contact 选择/失败 UX）
  未采集/未冻结；solver conformance/CCB 未做；native/worker/shared 契约变更未
  ADR；许可/native provenance 未闭合。
- 另一代理正在修改的 `SketchV2Migration.ts`/RPC/迁移文件与 `FitSplineA1*`、
  `SketchDesignEditBatch*`、`SketchOutputUndoGroup*` 均未触碰。

---

## 8. 参考

- Owner 决策：`docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`
- C13 rho/conic 证据：`docs/architecture/C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`
- shared conic 语义：`luban-cad/packages/shared/src/sketch/conic.ts`
- shared schema/policy：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- 私有 native：`native/slvs/{include/slvs.h,src/constrainteq.cpp,src/entity.cpp,addon.cc,VENDOR.md}`
- 私有 worker/dispatcher：`src/sketch/{SolverTypes.ts,SolverProtocol.ts,SlvsSolver.ts,SlvsWorkerAdapter.ts,SketchSolveWorkerDispatcher.ts,SketchSolvePort.ts}`
- 本 spike：`src/sketch/spike-conic-constraints/{dual.ts,conicExact.ts,lm.ts,exactConicSolver.spike.test.ts,nativeStackBoundary.spike.test.ts}`
