# K10 A2 fitSpline persisted/chord parameterization 实现证据（2026-12-09）

> 状态：**Default-off implementation evidence（shared + 私有 modeling-server）；
> 不是 ADR 批准、不是 capability 启用、不是产品启用、不是 K10 完成或 1:1。**
> K10 仍 gated；生产 dispatcher/factory 未启用；未 commit/push/publish。
> 私有 worker conformance 使用真实 worker + native `slvs.node` + StandaloneDb。
> **2026-12-09 追加隔离 292xx 真栈 RPC/worker/native 证据（§9）：四阶段
> 265 checks / 0 failures；仍不是 CCB、不是产品启用、不是 live/1:1。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 范围与 A2 语义决定

按 Owner 2026-12-09 最优路线（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`），
在 A1（cubic、uniform knots、natural/clamped、open only）之外实现 **A2
persisted/chord parameterization** 的 shared 精确求值/采样与私有 solver 映射，
默认 off、test-only 开关、不改变 A1 行为、不启用产品、不注册工具。

### 1.1 曲线语义

- degree 3、C2 interior、精确插值每个 `points[i]`；**open only**
  （`closed` 必须为 `false`）。
- 参数域 `[0,1]`；knots 严格递增，`knots[0]=0`、`knots[N-1]=1`。
- 三种 knot rule：
  - **`persisted`**：调用方给定 knot vector，逐字使用；
  - **`chordLength`（A2 默认 fallback）**：归一化累计弦长
    `t_i = t_{i-1} + |P_i - P_{i-1}|`，再除以总长；
  - **`centripetal`（可选，非默认）**：归一化累计 `sqrt(|P_i - P_{i-1}|)`
    （alpha=0.5），保留给未来 Onshape live 对齐。
- 端点条件：无 `startDerivative`/`endDerivative` 为 natural，两者同时存在为
  clamped；单侧/零/非有限导数拒绝。`startDerivative`/`endDerivative` 是
  `dC/du`（mm/单位归一化参数），不是单位方向。
- 相邻重复点、非有限点、closed、非法 knots、chord/centripetal 参数化退化
  （零/非有限/溢出/归一化后塌缩）全部 fail-closed；不产生部分曲线。

**选择 `chordLength` 作为无 persisted knots 时的默认 fallback**，理由：

1. 本切片的命名与 Owner 决策是 persisted/chord；A2 的 solver 映射需要一个
   确定性、与点序一致的参数化；
2. centripetal 对不均匀间距更稳健，但缺少 Onshape sketch Spline 参数化的 live
   证据；保留为显式可选 rule，不默认冒充 Onshape；
3. chord-length 的 knot 只依赖 authored fit points，可被“派生一次并冻结”，
   使 Natural 端点切向成为固定 knot 下的精确线性组合（见 §1.2）。

**Onshape live 未验证**：Help 语料的 sketch Spline 只描述多点样条/切线手柄/
闭合行为，未给出参数化类型；`3D Fit Spline` 特征的 Approximation 参数组
（Target degree/Max control points/Tolerance）不是本 sketch `fitSpline` 契约。
因此本切片的 chord/centripetal 语义是 XJ-defined，不能宣称 Onshape 1:1。

### 1.2 精确端点切向与 solver 冻结

对**固定 knot vector**，natural 端点切向是 fit points 的精确线性组合：

```text
C'(0|1) = sum_i w_i * P_i
```

`fitSplineA2EndpointTangentRule` 返回：
- clamped：authored `C'(0)/C'(1)` 固定向量；
- natural：精确 `w`，**并携带这些权重所属的 knot vector**。

因为 `chordLength`/`centripetal` 的 knot 值依赖点坐标，私有 mapping 采取
**冻结参数化**：

1. 从 authored（设计）fit points 派生 knot vector，一次性冻结；
2. Normal 方程使用该固定 knot 下的精确权重（线性、Jacobian 精确）；
3. solve 后重建的 derived curve 必须使用**同一冻结 knot vector**；
   绝不从 solved points 重新派生 chord knots（那会使权重与曲线不一致，
   属于动态非线性重参数化，本切片不支持且不静默近似）。
4. cold reopen 时 authored design points 不变，重新派生得到同一 knot vector，
   因此 derived curve 可确定复现。

这是本切片对 A2 “persisted/chord” 的诚实边界：**chord 参数化在 authored
配置上冻结**；solver 移动 fit points 后不重算参数化。Onshape 是否在求解中
重参数化未采集 live 证据。

### 1.3 私有 Normal 映射

- clamped：authored 导数 → 固定 helper line + `perpendicular`（无 chord 替代）；
- natural N=2：`C'(0)=C'(1)=P1-P0` → 两点 fit-point helper line + `perpendicular`；
- natural N>2：固定 knot 下的精确 dense 线性切向，复用
  `FitSplineA1NaturalNormalEquation` 的数学与解析 Jacobian，方程带
  `slice:"fit-spline-a2"`、`semanticsVersion:"fit-spline-a2-normal-equation-v1"`
  与冻结 `knots`；不向 legacy worker 发 Normal 行；
- 端点关系仍必须是显式 `coincident`（line 端点 ↔ first/last fitPoint），
  缺失/歧义 fail-closed；坐标不猜测；
- 方向/位置耦合的 line 仍显式 `normalNaturalLineCoupledToConstraints`
  fail-closed；shared vertex ID 仍拒绝（`sharedVertexUnsupported`）。

## 2. 契约缺口：v2 没有 persisted knots

- v2 persisted fitSpline geometry keys 仍为
  `kind/points/closed/startDerivative/endDerivative`
  （`luban-cad/packages/shared/src/modeling/sketch-ir.ts` 的 key 闭集）；
  **没有 `knots`/`parameterization`/`degree` 字段**。
- v2 编辑几何经 `validateSketchEntity` 严格 key 校验；携带 `knots` 的
  `createEntity` 在 parser 处被拒绝，**零写、零 solver 请求**；本切片未改
  v2 schema/RPC/DTO/`interfaceVersion`/freeze/bundle。
- 因此：
  - 产品/设计数据只能走 `chordLength`（默认）fallback；
  - `persisted` knots 仅作为 **shared evaluator / 内存 embedding seam**
    （例如直接 dispatcher 映射）可用，不是持久化字段；
  - 若要产品化 persisted knots，必须另立 schema/CCB/ADR（版本化、迁移、
    旧库 fixture、回滚），本切片不做半成品。
- 证据：worker conformance 中“design edit 携带 `knots` → parser 拒绝、文件
  hash/design revision 不变、无 solver 请求”的用例；以及直接 dispatcher seam
  的 persisted-knot real-worker 用例。

## 3. 变更文件

### Shared（public）

- 新增 `luban-cad/packages/shared/src/sketch/fit-spline-a2.ts`
  （A2 evaluator/sampler：persisted/chord/centripetal、非均匀 knot 的三对角
  二阶导求解、精确端点切向权重 O(N)、采样/确定性）。
- 新增 `luban-cad/packages/shared/src/sketch/fit-spline-a2-conformance.ts`
  （descriptor `fit-spline-a2-v1`、`persistedKnots:"unsupported-by-v2-schema"`、
  `productEnabled:false`、`capabilityStatus:"gated"`、`solverMapping:"default-off"`；
  正/负 conformance vectors）。
- 新增 `luban-cad/packages/shared/src/sketch/fit-spline-a2.test.ts`。
- 修改 `luban-cad/packages/shared/src/index.ts`：additive A2 包根导出
  （无独立 freeze；A1 已记录无独立 freeze；未改 RPC/interfaceVersion）。

### 私有 modeling-server

- 新增 `src/sketch/FitSplineA2Mapping.ts`（derived-curve A2 映射、冻结 knots、
  exact Normal planning、solved curve 重建、fail-closed）。
- 新增 `src/sketch/FitSplineA2Mapping.test.ts`。
- 新增 `src/sketch/SketchSolveWorkerDispatcher.fitSplineA2.test.ts`
  （flag/port/A1-A2 precedence/A1 不变/非法 knots）。
- 新增 `src/feature/SketchFitSplineA2WorkerConformance.test.ts`
  （真实 worker + native + StandaloneDb；含 direct real-worker persisted 用例）。
- 修改 `src/sketch/SketchSolveWorkerDispatcher.ts`：A2 option/context/plan、
  Normal 扩展、solved curve、diagnostic `slice`；A1 默认路径不变。
- 修改 `src/solver/SketchSolveWorkerPort.ts`：`SKETCH_V2_FIT_SPLINE_A2`
  （off|on，缺省 off，非法 `RangeError`）、explicit port option、A2 precedence。
- 修改 `src/sketch/FitSplineA1NormalEquation.ts`：仅 additive 可选
  `slice/semanticsVersion/knots` 元数据（A1 方程不带这些字段，行为不变）。

未改：`SketchDesignEditBatch*`、`SketchOutputUndoGroup*`、`SketchV2Migration*`、
`feature-params-schema*`、`feature-manifest-runtime*`、RPC/interfaceVersion/
freeze/bundle、v2 design schema、worker/native 协议、能力/工具注册。

## 4. 开关与默认边界

- `SKETCH_V2_FIT_SPLINE_A2`：`off|on`；缺省/空白=off；非法值抛 `RangeError`
  （fail-closed）；explicit port option 可覆盖 env（tests/embedding）。
- A2 与 A1 同时 on 时 **A2 优先**（A1 plans 为空）；A2 off 时 A1 路径与既有
  行为一致（A1 targeted/full 回归全绿）。
- 生产 `resolveSketchV2SolverPort` 仅在显式 test-only env/option 下把 A2 传给
  dispatcher；无 capability 翻转、无工具注册、无产品 handler 启用。
- worker 协议不变：A2 仍是“每 fitPoint 一个 legacy point、无 curve entity”，
  Normal 方程在私有 result path 应用；未新增 worker 字段或 native 改动。

## 5. 验证

| 范围 | 结果 |
|---|---|
| shared A2 新增 | **42/42 PASS**（vectors、精确插值、C2、有限差分、A1 uniform parity（含中段 u）、切向权重 N=2..8、采样确定性、4096 点、fail-closed） |
| shared A1（spanIndex 修复后） | **31/31 PASS**（28 原有 + 3 个 spanIndex 回归） |
| shared A1+A2 目标 | **73/73 PASS** |
| shared 全量 | **60 files / 2071 tests PASS**（基线 2026 + A1 3 回归 + A2 42） |
| shared `tsc`/build | PASS（`test:types` + `build`） |
| shared ESLint（A1/A2/index） | PASS |
| 私有 A2 mapping | **13/13 PASS**（chord/persisted seam、冻结 knots、vertex/shared-vertex、Normal clamped/N=2/N>2、coupled fail-closed、真实 in-process native solve） |
| 私有 A2 dispatcher/port | **6/6 PASS**（flag 默认/非法、A2-only、A2>A1、A1 不变、非法 knots direct seam、env 独立） |
| 私有 A2 worker conformance | **8/8 PASS**（真实 `SolverWorkerHost` + tsx worker + native `slvs.node` + 真实 `SketchDesignPersistence`/StandaloneDb；natural N>2 chord、N=2、clamped N>2、persisted direct real worker、knots schema gap 零写、closed/one-sided 零写、flag off；output fail-closed 零 record；undo/redo；cold reopen） |
| 私有 A1 worker conformance（spanIndex 修复后） | **8/8 PASS**（真实 worker + native + StandaloneDb；A1 修复后复跑） |
| 私有 targeted（A1+A2 8 files） | **116/116 PASS**（A1 mapping/normal/dispatcher/port/conformance 回归 + A2 新增） |
| 私有全量（A1 修复后） | **371 passed files + 1 skipped file（372）；4553 passed + 1 expected fail + 24 skipped，0 failed** |
| 私有 `tsc --noEmit` | PASS |
| 私有 ESLint（A2/修改文件） | PASS |
| 隔离真栈（2026-12-09 追加，§9） | **四阶段 265 checks / 0 failures**（main 178、off 24、a1-only 31、precedence 32；292xx canary） |

### 5.1 私有全量最终计数

- 首次默认 profile 全量（A1 修复前、A2 切片已含）：**371 passed files + 1
  skipped file（372）；4553 passed + 1 expected fail + 24 skipped，0 failed**。
  该次运行的 1 个失败文件（`X1EdeBrepSpike`）仅因另一代理运行中的
  modeling-server 栈占用默认 iModel profile（`Db is busy`）；该栈退出后
  `X1EdeBrepSpike` 单独复跑 **5/5 PASS**。测试基线 4473 是并发工作前的旧
  计数；当前树含其他代理新增测试。
- A1 spanIndex 修复后私有全量：**371 passed files + 1 skipped file（372）；
  4553 passed + 1 expected fail + 24 skipped，0 failed**。
- 中间一次修复后全量曾出现 `N9SaveGuard` 的 ACIS body 字节比较失败（diff
  显示 `Wed Dec 9 16:51:31` vs `16:51:32` 的 ACIS 时间戳差异），与本切片
  无关；该套件单独复跑 **14/14 PASS**，随后全量复跑 **0 failed**。
- 不宣称旧测试基线数字；任务书的 4473 为并发工作前的旧计数，当前树含其他
  代理新增测试，以实际输出为准。

### 5.2 残差（真实 native/in-process 测量）

用真实 `slvs.node`（私有 in-process `SlvsSolver`）对 A2 mapping 的 Normal 方程
测量 `cos(angle(lineDirection, C'(endpoint)))`；fit points 固定、line 自由
端点由方程修正后：

| 用例 | 实测 max \|cosine\| |
|---|---|
| natural N>2 chord（[(0,0),(4,3),(12,0)]） | **6.37e-17**（固定 fit points 场景为 0） |
| natural N>2 persisted knots `[0,0.25,1]` | **1.90e-16** |
| clamped N>2 chord（authored derivative helper） | **3.02e-16** |
| natural N=2 chord | **0** |

A2 worker conformance 的断言：natural N>2 analytic 方程 `|cosine| ≤ 1e-9`；
clamped/N=2 的 legacy perpendicular（worker 收敛带 1e-8）`|cosine| ≤ 1e-8`。
两者均通过。上述数值是 private analytic correction 后的机器精度残差，不是
产品性能/跨平台确定性声明。

## 6. A1 evaluator spanIndex 缺陷：发现并已在本切片修复（2026-12-09）

实现 A2 的 A1 parity 测试时发现 `fit-spline-a1.ts` 的 `spanIndex`：

```ts
const lastSpan = knots.length - 2;
const scaled = u * lastSpan;   // 错的缩放：应为 u * (knots.length - 1)
```

对 N>2，A1 在 non-knot 参数处会选错 span（把相邻 cubic 外推），导致
`evaluateFitSplineA1` / `sampleFitSplineA1` 在 knots 之间取到错误曲线点；
knot 样本、二阶导与端点切向不受影响（插值系统本身正确）。主会话独立复现：
N=4 均匀 knots、`u=0.4` 时 API 取 span 0（应为 span 1），y=1.696 vs 正确
1.728。插值点/端点不暴露此 bug，但曲线中段与采样错误。

**按协调者 2026-12-09 追加指令，本切片已修复该缺陷**（不再作为“未修复
风险”）：

- `spanIndex` 改为与实际 knots 的二分查找（与 A2 相同）；保留末端 clamp，
  `u=0` 返回 0，内部 knot 选择右侧 span（C2 连续，点/导数/二阶导不变）。
- 未改 A1 semantics version/descriptor/导出面/采样密度。
- 新增 3 个 shared A1 回归测试：N=4 非共线 `[(0,0),(1,2),(2,1),(3,0)]`
  `u=0.4`（正确 span 1 y=1.992；旧 span 0 y=1.9776）与 `u=0.7`（正确
  span 2 y=0.8658；旧 span 1 y=0.867）的 evaluate/derivative 对显式局部
  三次式；`sampleFitSplineA1(...,5)` 的 u=0.4 样本；N=2/端点/内部 knot
  不回归。
- A2 uniform-parity 测试恢复为**中段 u 全量对比**，同时验证 A1/A2 修复后
  一致性。
- 复跑：shared A1+A2 73/73；shared 全量 60 files / 2071 tests；私有 A1
  worker conformance 8/8；私有 A2 conformance 8/8；私有 targeted 116/116；
  shared/private `tsc`/build/ESLint PASS。
- 详细前/后数值与复跑记录见 `K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
  §5（Appending correction，不改写历史）。

影响边界：A1 evaluator 的中段采样/显示现在与插值曲线一致；A1 Normal
端点/权重、solver mapping solved geometry 点、A2 曲线不受影响。未复跑
public web 显示/拾取真栈 e2e；该边界仍按既有证据状态记录。

## 7. 未决风险与未做事项

1. **A1 spanIndex 缺陷**（§6）：已在同一 A2 切片内修复并加回归；A1 中段
   采样/显示现在按实际 knots 选 span。public web 显示/拾取真栈 e2e 仍未
   复跑。
2. **v2 无 persisted knots schema**：产品只能 chord fallback；persisted 仅
   seam；产品化需 schema/CCB/ADR/迁移/回滚。
3. **无 Onshape live 证据**：chord/centripetal 是 XJ-defined；不能宣称 1:1；
   Onshape 是否在 solve 中重参数化未知。
4. **冻结参数化的语义边界**：chord/centripetal knots 在 authored 点配置
   上冻结；solved points 移动后不重算参数化；这是保持 Normal 线性/精确的
   显式选择，不是 Onshape 行为证明。
5. **A2 下游不可消费**：solved geometry 不持久化 `parameterization/knots`；
   display/profile/Region 若要消费 A2，必须使用同一冻结 knots；当前无
   display/profile/Region 集成，output 对 fitSpline 仍 fail-closed。
6. **共享 vertex ID / lineage**：仍拒绝（`sharedVertexUnsupported`），依赖
   C13 Region/lineage 切片。
7. **无 capability descriptor/握手/CCB/配对发布/回滚演练**；K10 gated。
8. **隔离真栈已在 292xx canary 上追加（§9）**；未触碰 live/291xx/15314；
   仍无 web UI/glyph/工具，仍无 CCB/产品启用。
9. **worker/native 协议未变**；未做 native 源码改动；X-08/libslvs 许可边界
   不变。

## 8. 不宣称

- 不宣称 K10/fitSpline/Normal 已产品化、已 full/1:1、已解冻或已发布。
- 不宣称 A2 已与 Onshape live 对齐；不宣称 persisted knots 已是 v2 契约。
- 不宣称 A1 的 public web 显示/拾取真栈 e2e 已因该修复复跑（未跑）；A1
  evaluator 的修复本身有 shared 回归与私有 conformance 复跑证据。
- 不宣称 capability/conformance suite 已 CCB 批准；本 evidence 只是
  default-off 实现与测试证据。
- 不宣称 Gate/Stage/W0 有任何变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**

---

## 9. 2026-12-09 追加：隔离 292xx 真栈 RPC/worker/native 证据（Appending，不改写历史）

> 本节追加在 §1–§8 之后；§1–§8 的原始结论按当时状态保留。本节只新增隔离
> 真栈证据，不改变产品默认，不构成 CCB/能力启用/发布/1:1。真栈证据与
> runner 位于私有仓 test-only 路径，公开仓只记录相对/类别级结论。

### 9.1 环境与开关

- 私有 canary harness：隔离 Hub/MS/Azurite/WA，独占 292xx 端口；不复用 live
  栈、291xx 或 15314。MS 以当前工作树源码运行（tsx），非发布产物。
- 四个阶段（TEST-ONLY flags；产品默认仍 off）：

| 阶段 | `SKETCH_V2_FIT_SPLINE_A1` | `SKETCH_V2_FIT_SPLINE_A2` | 目的 |
|---|---|---|---|
| `main` | `off` | `on` | A2 正向 + 零写负例 + undo/redo + 冷开 + 冷开重解残差 |
| `off` | `off` | `off` | fitSpline 写路径拒收 + 零写 |
| `a1-only` | `on` | `off` | A1 控制：A1 均匀 knot 退化几何零写拒收 |
| `precedence` | `on` | `on` | 同一几何提交（A2 优先） |

- 每阶段相同的 serving flags：`RPC_V2_FIELDS_MODE=enforce`、
  `RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
  `SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_OUTPUT_UNDO_GROUP=on`
  （test-only）、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、
  `NAMING_V2_ENABLED=true`。
- 未改产品 dispatcher/port/mapping、shared/RPC/契约、worker/native 协议；
  仅新增 test-only A2 flag 支持（私有 canary harness）与 A2 true-stack runner。

### 9.2 结果总表

| 阶段 | flags（A1/A2） | checks | failures |
|---|---|---|---|
| `main` | off / on | **178** | **0** |
| `off` | off / off | **24** | **0** |
| `a1-only` | on / off | **31** | **0** |
| `precedence` | on / on | **32** | **0** |
| **合计** | | **265** | **0** |

私有证据 JSON（canary evidence，不随公开仓发布）：
`k10-fitspline-a2-real-stack.json`、`k10-fitspline-a2-flag-off.json`、
`k10-fitspline-a2-flag-a1-only.json`、
`k10-fitspline-a2-flag-precedence.json`。

### 9.3 main：A2 正向覆盖

- 真实 RPC `applySketchEdit` 创建 4 个 open fitSpline + 显式 coincident line +
  Normal 批次：natural N>2（无 knots → chord fallback）、clamped N>2、
  natural N=2、以及 A2 判别几何。4 次提交全部成功，设计 revision 2→5。
- **solved/DOF（真栈 RPC）**：公共 `applySketchEdit` DTO 不携带 solve
  envelope；solved/DOF 从持久 CommandJournal receipt（BIS
  `LubanCAD.OpLogEntry`）读取，4 个批次均为 `solveStatus=solved`、
  `solve.dof=0`、未 undone/discarded。
- **output fail-closed**：每批次后 `SketchOutputRecord` 计数为 0；设计不回滚。
- **A2 参数化生效判别**：几何 `[(0,100),(2.5,100),(3,100)]` 在 A1 uniform
  knots 下 natural 端点切向精确为 0（`a1-only` 阶段以
  `sketch/edit-batch-invalid` / `sketch/solve-failed` + reason
  `normalNaturalTangentDegenerate`、slice `fit-spline-a1` 零写拒收）；在 A2
  chord 下切向为 `(3,0)`，同一批次提交并 solved/DOF 0。A1+A2 同时 on 时同一
  批次也提交（A2 优先）。这是“服务器实际使用 A2 chord 参数化，而非 A1
  uniform 或弦近似”的真栈行为证据。
- **冷开副本重解（真实 worker/native）**：对已提交设计在副本上以同一真实
  worker/dispatcher/native 重解（A2 on）：`status=solved`、`DOF=0`；测得
  Normal 垂直残差 |cos|：

| 用例 | 冻结 chord knots | 切向 | \|cos\| | 阈值 |
|---|---|---|---|---|
| natural N>2 | `[0, 0.3691670568, 1]` | `(13.2640, -8.8188)` | **2.79e-16** | ≤1e-9 |
| clamped N>2 | `[0, 0.5, 1]` | authored `(0,-3)` | **0** | ≤1e-8 |
| natural N=2 | `[0, 1]` | `(8,0)` | **5.18e-10** | ≤1e-8 |
| A2 判别 | `[0, 0.8333333333, 1]` | `(3,0)` | **3.79e-14** | ≤1e-9 |

- 同一 natural N>2 解出的线相对 A1 uniform 切向的 \|cos\| 为 **0.1228**
  （>1e-3），相对 A2 chord 切向为 **2.79e-16**；A2 切向与首弦方向
  \|cos\|=**0.3340**（不是弦近似）。
- **曲线不变量**：solved fit points 与 authored 一致；solved A2 曲线使用与
  authored 派生完全相同的冻结 knots；曲线在每个 knot 处回到对应 solved fit
  point；8 samples/span 重采样确定性。
- **边界**：本批次 fit points 全部被 fix，solved points 与 authored 相同，
  因此“冻结 authored knots”与“从 solved points 重派生 chord knots”在数值上
  相同；frozen-knot 计划本身由 §5 的真实 worker conformance 直接检查
  （plan.knots 与 authored 派生一致），真栈以 A2 判别几何证明服务器用了 A2
  chord 切向。不宣称动态重参数化或 Onshape live 语义。

### 9.4 main：零写负例

- closed / one-sided derivative：`sketch/entity-kind-unsupported` +
  `solver-port/unsupported-entity`。
- A2 专属 chord 退化（有限坐标、chord 参数化塌缩）与相邻重复 fit points：
  `sketch/edit-batch-invalid` + `solver-port/invalid-binding`。
- coupled line（自由端点被 fix）：`sketch/edit-batch-invalid` +
  `solver-port/unsupported-constraint`。
- design edit 携带 persisted `knots`：`sketch/invalid-request` +
  `rpc-v2/invalid-sketch-edit-op`（v2 schema 无 knots，解析层零写拒收）。
- 以上每例均断言 design head、BIS `SketchDesign` aspect、output record、
  CommandJournal 指纹不变（零写）。

### 9.5 undo/redo 与冷开

- 一次标准 undo：revision **5→4**（移除最后 A2 判别批次）；一次 redo：
  **4→5**，head 与全部实体身份恢复；output 仍为 0。
- 冷关/冷开：design head、实体身份、4 个 fitSpline 保持；BIS aspect
  字节一致；output 仍 fail-closed。

### 9.6 flag 负例与 A1/A2 优先级

- A1=off + A2=off：同一 fitSpline 写入在 mapping 阶段拒收（不进入 worker），
  `sketch/entity-kind-unsupported` / `solver-port/unsupported-entity`，
  design/aspect/output/journal 全部不变（24/24）。
- A1=on + A2=off：标准 natural N>2 批次正常提交（solved/DOF 0，31/31），
  同一 A2 判别几何以 `normalNaturalTangentDegenerate` 零写拒收。
- A1=on + A2=on：判别几何与标准批次均提交，receipt `solved`/`DOF=0`
  （32/32）；A2 优先按实现语义成立。

### 9.7 复跑与边界

- 私有 A2 worker conformance（真实 worker + native + StandaloneDb）复跑
  **8/8 PASS**；A2 mapping/dispatcher/port 三个目标测试文件 **27/27 PASS**。
- 真栈跑完已停止 292xx 栈，并验证 29xxx 端口无监听、无 canary 容器/卷残留。
- 未做：public web 显示/拾取/工具 UI、live Onshape 对齐、capability/CCB、
  产品默认启用、配对发布/回滚演练、persisted knots schema/迁移。
- 不宣称：K10/A2 完成、产品启用、1:1、full、Gate/Stage/W0 变化。
