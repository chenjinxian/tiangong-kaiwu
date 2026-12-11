# ADR（Draft）— P1-A Conic entity-level 约束的求解器能力路径

- 标题：Conic entity-level 约束（point-on-conic / line-conic tangent / 端点导数）的
  精确求解器能力路径、契约影响与 conformance 计划
- 日期：2026-12-09
- 状态：**Draft / Pending Owner/ARB。不是批准、不是实现授权、不是证据、不是
  实现完成；不改变 Gate/Stage/release；默认 off。**
- 关联：
  - `CONIC-ENTITY-CONSTRAINT-SPIKE-EVIDENCE-2026-12-09.md`（test-only spike 证据）
  - `C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`（§2/§5）
  - `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`（方向记录，不是本 ADR 批准）
  - ADR-MAP-05（草图域与求解器中立契约；Owner 2026-12-05 批准）
  - ADR-MAP-15（草图实现与迁移；Owner 2026-12-06 批准）
  - ADR-G2-06（原生约束求解器边界与后端许可；Proposed）
  - ADR-MAP-10（op 级内核/求解器能力矩阵；Owner 2026-12-05 批准）
  - `AIRR-P1A-SOLVER-WORKER-2026-12-08.md`（Approved (conditional)，条件 C1–C6）
  - `INTERFACE-FREEZE-MATRIX.md`、`DEVELOPMENT-RULES.md`（P0-04/P0-07/P0-08/P0-09）、
    `EXCEPTIONS.md`（X-05/X-08/X-11）
  - `docs/research/onshape-help-analysis/sections/ps-sketch.md`（约束入口参考，
    不是验收）
- 影响面：shared（conic constraint binding/role、capability gate、parser/validator）；
  私有 `modeling-server`/solver worker/后端（仓外，只作类别级描述）；web（约束 UI/
  能力注册，未开工）；viewer（显示，未开工）。`editor`/`itwinjs-core`/
  `imodel-native` 预期不改；若选择 A 方案触碰私有 native，另按 P0-08 登记，
  但本 ADR 不含该实现。
- 公共仓边界：本 ADR 只使用公开、脱敏事实；不包含私有源码、私有绝对路径、
  native 构建证据、密钥或客户数据。所引 spike 为 test-only 证据，不是本 ADR 的
  实现、批准或产品证据。

> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 本 ADR 不声明 conic entity-level 约束已实现、已启用、已 1:1、已通过 CCB 或
> 已获得 Owner/ARB 选择。所有选择与门禁均为 Pending。

---

## 0. 决策问题、摘要与决定索引

### 0.1 决策问题

在**不采用 chord/bezier/point 近似**的前提下，为 conic（rational quadratic）的
entity-level 约束（point-on-conic、line-conic tangent、端点导数关系）选择一条
可精确表达、可 conformance、可许可、可回滚的求解器能力路径；并明确：
shared 契约何时可解冻 conic entity binding、solver-neutral IR/worker 协议如何
additive 演进、dispatch/port 如何做 capability gating、稳定错误码与默认 off 门禁。

### 0.2 摘要（非批准）

1. **数学上可行**：spike 已证明 rational quadratic conic 的曲线级约束可写成精确
   代数方程，无采样、无 chord、无 bezier 近似；测试侧 3 类 conic 残差
   **1.8e-15…4.7e-13（≤1e-9 要求）**，43/43 PASS（33 方程级 + 10 真实栈边界）。
2. **当前生产栈不能精确表达**：libslvs 实体/约束集、frozen worker 协议、
   solver-neutral IR、shared strict parser 均没有可用的 rational conic 实体/
   point-on-conic/内部切向/通用方程注入；当前生产保持 fail-closed。
3. **fail-closed 是正确答案，不是待修容差**：shared parser 以
   `sketch/unsupported-binding`（reason `conicEntityConstraintUnsupported`）拒绝
   conic entity binding；dispatcher 以 `solver-port/unsupported-constraint` 拒绝；
   `SKETCH_B1_IMPLEMENTATION_GATES.conic` 仍为 `pending`。
4. **不得近似**：64 段 chord 偏差约 1e-3…1e-2；cubic 对 rho≠0.5 偏差约
   0.185/0.636；rho=0.5 的三次表示虽精确但没有 point-on-cubic/内部切向原语。
   任何 chord/bezier/point 替代都违反 Owner 2026-12-09 方向与 C13 §2。
5. **选项**：A 扩展 libslvs；B 独立 solver-neutral 精确后端；C 其他（绳墨扩展/
   保持 fail-closed/向 libslvs 注入通用方程）。本 ADR 的**建议**是 **B 为目标
   能力路径**，A 仅作为纯云 SaaS 的条件性过渡，C1（绳墨）是长期归并方向但公开
   信息不足，C3（通用方程注入）不建议。
6. **本 ADR 不替 Owner/ARB 选择**；所有选项、角色语义、错误码、版本列车与
   conformance 门均待 CCB/Owner 决定。

### 0.3 本 ADR 的 CCB 决策草案索引

> 这些是 **ADR 内部草案编号（D-01…D-12）**，不是 Owner 已决记录，也不是
> `D-2026-…` 类 Owner 决策；正式编号由 CCB 分配。详见 §5.9。

| 编号 | 决策主题 | 本 ADR 建议 |
|---|---|---|
| D-01 | 目标能力路径 A/B/C | B 目标；A 条件性过渡；C1 长期；C3 拒绝 |
| D-02 | 默认 off 与 capability gating | 保持 off；新增 conic solver capability 门 |
| D-03 | binding/role 语义与首批 kind | 仅 point-on-conic/line-conic tangent/端点导数为首批候选 |
| D-04 | t∈[0,1]、极点与退化策略 | 后验校验或等价有界/分支策略；越界/极点 fail-closed |
| D-05 | 多解/分支选择 | 确定性初值+分支策略；必要时持久化选择；不得 nearest |
| D-06 | 多方程约束的 failed[]/DOF/conflictRank 归因 | 1 用户约束→N 方程，按用户约束归因 |
| D-07 | IR/worker 协议 additive 版本 | capability descriptor + solver identity + 确定性信封 |
| D-08 | 稳定错误码与诊断 | 复用现有码优先；新增码需 CCB 冻结 |
| D-09 | 版本列车/CCB/冻结矩阵 | shared→backend→web 同批；不单独 bump |
| D-10 | 许可/artifact/provenance | B 非 GPL；A GPL 纯 SaaS；C 另行门禁 |
| D-11 | conformance 退出准则 | 方程级+求解器级+真栈+失败矩阵+性能+live |
| D-12 | 回滚与数据兼容 | flag off、只读/fail-closed、不降级/不转换 |

---

## 1. Context

### 1.1 数学可行性：spike 已证明什么（test-only）

spike（`CONIC-ENTITY-CONSTRAINT-SPIKE-EVIDENCE-2026-12-09.md`）在测试侧验证了
fixed rational quadratic conic 的精确表达。固定形式（与 shared `sampleConic`
一致）：

```text
w = rho / (1 − rho)
D(t) = (1−t)² + 2t(1−t)w + t² = 1 + 2(w−1)t(1−t)
P(t) = ((1−t)²P0 + 2t(1−t)wP1 + t²P2) / D(t)
```

- 对 `0<rho<1`，`w>0`；`t∈[0,1]` 上 `D(t) > 0`（最小值
  `min(1,(1+w)/2) > 0.5`），清分母在弧段上精确、无有限增根。
- `rho>0.5`（w>1）时 `D(t)` 在 `[0,1]` 外有两个实极点；投影参数可跨极点换叶，
  因此必须做 `t∈[0,1]` 区间校验或采用隐式 conic+分支选择。
- spike 采用的三类精确方程：
  1. **point-on-conic**（2 方程）：`X·D(t) − N(t) = 0`（x/y 各一条）；
  2. **line-conic tangent**（4 方程）：接触点在线 + 接触点在 conic 上（2 条）+
     `cross(B−A, V(t)) = 0`，其中 `V(t)=N'(t)D(t)−N(t)D'(t)`，
     `P'(t)=V(t)/D(t)²`；
  3. **端点导数**：`V(0)=2w(P1−P0)`、`V(1)=2w(P2−P1)`，故
     `P'(0) ∥ P1−P0`、`P'(1) ∥ P2−P1`；端点切向可用现有 coincidence/parallel
     组合表达，但它不是内部 point-on-conic/tangent 的替代。
- `curvature` 的解析公式与导数参考已验证，但**产品语义未采集/未冻结**；本 ADR
  不把 curvature constraint 纳入首批能力。

spike 结果（**test-only，不是生产 conformance**）：

| 场景 | spike 结果 | 生产含义 |
|---|---|---|
| point-on-conic，ellipse/parabola/hyperbola | 3 类均收敛；残差 1.0125e-13 / 1.7764e-15 / 4.6896e-13 | 数学可行；需真实后端重跑 |
| line-conic tangent，3 类 | 残差 8.8818e-16 / 8.5962e-14 / 1.7764e-15；rank/DOF 断言通过 | 数学可行；需真实后端重跑 |
| 多初值确定性 | 3 类解在 1e-8 内一致；rank/DOF 一致；残差 ≤4.7e-13 | 需后端确定性 conformance |
| 端点导数 | `P'(0)∥P1−P0`、`P'(1)∥P2−P1`；≤1e-12 | 可作为端点语义候选；仍需 live |
| `t=1.4` 越界 | 残差 ≤2.1e-13 但区间谓词 false | **必须事后校验；不能把残差 0 当成功** |
| 非法 rho 0/1/−0.2/NaN/∞、start=end、共线/非有限控制点 | fail-closed（`invalidRho`/`startEqualsEnd`/`degenerateControl`/`nonFinitePoint`） | 退化策略必须进入生产矩阵 |
| 64 段 chord 最大偏差 | 9.9389e-4 / 9.7656e-4 / 9.2652e-3 | 远大于 1e-9；chord 不能冒充 |
| 三次插值最大偏差 | 0.18527 / 4.4409e-15 / 0.63629 | 仅 rho=0.5 精确；其余非多项式 |
| 导数/曲率参考 | 一阶 complex-step ≤1e-10、二阶 Richardson ≤1e-7 | 可作 oracle 参考；不是产品语义 |

> 关键结论：**数学可行 ≠ 现有 solver 栈可实现**。spike 的 LM + 前向 AD 只是
> 数学原型，不是生产后端；它没有完整 rank/DOF/冲突归因、分支/区间策略、
> 性能预算、worker 协议 v2 或身份/回滚。

### 1.2 当前生产栈缺口（公开事实与类别级事实）

| 层 | 当前事实 | 对本能力的含义 |
|---|---|---|
| 私有 native libslvs（仓外；类别级） | 只有固定实体集（point/line/circle/arc/cubic）与固定约束集；无 rational quadratic 实体/权重槽；无 point-on-cubic/内部参数切向；无通用 equation/residual/Jacobian 注入 | **API/协议缺口，不是容差问题**；A 方案需新增实体/约束 |
| frozen worker / legacy 请求 schema | 实体/约束 union 仅覆盖 point/line/circle/arc/spline 与固定约束；无 conic、无 conic entity binding | 任何新能力都要 additive 协议/版本列车 |
| v2 IR dispatcher | conic 当前是“无内部 DOF 的派生曲线”：3 个顶点映射为 3 个 legacy point；`rho` 不进 solver；绑定 conic **entity** 的约束一律 `solver-port/unsupported-constraint`；curvature/flow/pierce 无映射 | dispatcher 不能把 conic entity 约束“降级”为顶点约束 |
| shared solver-neutral IR | 有 `tangent/coincident/curvature/normal/pierce` 等 `ManualConstraintKind` 与 entity binding 形状；结构校验本身不执行 conic entity policy | IR 形状可承载，但语义/role/能力门未冻结 |
| shared design parser | `validateConicEntityConstraintPolicy` 对绑定 conic **entity** 的约束返回 `sketch/unsupported-binding`，reason `conicEntityConstraintUnsupported`；唯一允许的 conic entity binding 是 `conicRho` dimension | 当前是**有意的 freeze**；解冻需证据+ADR/CCB |
| capability gates | `SKETCH_B1_IMPLEMENTATION_GATES.conic = "pending"`、`conicRho = "pending"` | 默认 off；不得把 schema additive 误当能力启用 |
| 产品入口 | 无 conic entity 约束的 RPC/UI/工具注册；默认 off | 本 ADR 不改入口；启用另需 ADR/CCB |

### 1.3 现有 fail-closed 行为是正确的

- 当前 shared parser 拒绝 conic entity binding，dispatcher 在 mapping 阶段拒绝，
  native 不被调用；spike 的 10 个真实栈边界测试确认了这条负路径。
- 这避免了三类假成功：
  1. 把 conic 当 3 个顶点求解（几何/DOF 语义错误）；
  2. 把 entity 约束静默改成 vertex 约束（静默改指/降级）；
  3. 用 chord/bezier/point 近似（精度与下游 Region/内核不一致）。
- C13 §2/§5 已记录：conic entity-level 约束需 SK-C13 accepted live 语义、精确
  solver capability/conformance、ADR/CCB；当前 fail-closed。

### 1.4 为什么不能用近似

| 近似 | spike 偏差/问题 | 结论 |
|---|---|---|
| 64 段 chord/采样 | 最大偏差 9.9389e-4 / 9.7656e-4 / 9.2652e-3；>1e-4 且 >1e5×1e-9 | 不满足 ≤1e-9；不得冒充 |
| cubic/bezier | rho≠0.5 最大偏差 0.18527 / 0.63629；rho=0.5 精确但无 point-on-cubic/内部切向原语 | 不能通用；不能用“rho=0.5 特例”冒充 |
| point/顶点近似 | 无法表达切向、接触点、曲线级 DOF；会把约束变成离散点约束 | 静默改变语义；禁止 |
| 收紧容差/放宽 oracle | 不是精度问题，是 API/协议缺口 | 禁止；P0-09/P0-10 与 Owner 方向 |

> Owner 2026-12-09 方向明确：conic 约束按目标能力实现，但须 solver
> conformance/CCB，默认 off；**不得 chord/bezier/point 近似**。该方向是任务
> 输入，不是本 ADR 的批准。

### 1.5 证据状态与边界

- spike 只在测试侧新增目录；未改产品 dispatcher/port/solver/worker/RPC/UI/
  能力注册；未跑隔离真栈 e2e（spike 任务边界）。
- `SK-C13` 当前仅 Owner `reviewed`，不是 `accepted`；W0 accepted=0；C13 rho
  实现为 default-off evidence，不是能力启用。
- 本 ADR **不是证据**；它引用 spike 的数学结果，但不把 spike PASS 当生产
  conformance，也不把 C13 rho 的 default-off 实现当 conic 约束能力。

---

## 2. 方案选项（A/B/C）

> 以下方案均为**能力路径**，不是实现授权。每个方案都必须遵守 ADR-MAP-05/
> ADR-MAP-15 的 solver-neutral/worker/结果信封规则，以及 ADR-G2-06 的进程
> 隔离/GPL 边界。

### 2.1 方案 A：扩展 native libslvs

**机制（类别级）**

- 新增 rational-quadratic 实体：3 控制点 + 权重/rho；实体自身不生成内在方程。
- 新增 point-on-conic 与 line-conic tangent 约束：内部辅助参数 `t`，按 spike
  方程生成 2/4 条方程；端点导数可用现有 coincidence/parallel 组合或单独约束。
- TS 侧新增 kind 映射；frozen schema/worker 协议扩展；dispatcher 将 conic
  entity 约束映射到新 native constraint；shared parser 在 capability 门后解冻。
- 现有 C API/wire 的数值槽可复用（spike 判断），但仍需 TS 映射、协议版本与
  native 构建/ABI 变更。

**优点**

- 对当前纯云 SaaS 的 libslvs 单求解路径改动面最小；混合草图仍在同一 solver 内，
  不存在“conic 子求解器 + 其他约束”的 DOF 分裂问题。
- 现有 worker/队列/进程隔离可复用。

**代价与前置（必须全部满足）**

1. **GPL-3.0-only / 纯云姿态**：vendored libslvs 为 GPL；当前仅纯云 SaaS 可用；
   on-prem/客户端不得打包。任何 native 修改属 GPL 衍生，需 ADR/法务/CCB。
2. **native provenance/构建/容器/attestation**：源码+`NativeLibrary.ts` 同步、
   ctest、下游替换回归、canonical checkout、provenance/SBOM/许可清单、
   win32/linux 构建与运行时握手；公开仓不得出现私有构建证据。
3. **上游同步/fork 最小化**：libslvs 变更需登记、可重建、可持续同步；不得
   手改生成产物；fork 扩散会提高长期维护成本。
4. **ABI/协议**：worker 协议 additive 版本、capability 声明、solver identity/
   version；未知版本 fail-closed。
5. **数学/数值**：`t∈[0,1]` 是等式无法强制的不等式；需 init/branch + 事后
   校验或隐式 conic + 分支；极点/近退化/多解/多切向需 conformance；libslvs
   无进度/取消钩子，需要 worker 级 deadline/kill。
6. **失败归因**：1 个用户约束展开 2-4 条方程时，`failed[]`/DOF/冲突/冗余
   归因必须重新定义并测试，不能把内部方程当用户约束。
7. **on-prem 长期**：即使 A 成功，on-prem/客户端仍需替换为绳墨或等价非 GPL
   后端；A 不能作为长期唯一路径。

**结论**

- **不推荐为目标的长期路径**。可作为**纯云 SaaS 的条件性过渡实验**：
  默认 off、独立 ADR/CCB/Legal、只服务 SaaS worker、不得宣称目标能力完成。

### 2.2 方案 B：独立 solver-neutral 精确后端

**机制（类别级）**

- 在 solver-neutral 契约下实现一个**完整草图求解后端**（或显式声明的封闭
  子集），直接表达 rational quadratic conic 的精确残差与解析 Jacobian；
  不经过 libslvs、不把 conic 映射成 3 个顶点。
- 后端能力至少包括：鲁棒 LM/trust-region（或等价非线性最小二乘）、rank/DOF、
  冲突/冗余归因、分支/区间、确定性 seed/tolerance、迭代预算、取消/deadline、
  规模化性能；结果进入 shared `SketchSolveResult` 信封。
- worker 协议 v2：capability descriptor、solverId/version、conic capability、
  请求/响应版本、未知能力 fail-closed；solver 专有物不出 backend 边界。

**完整性要求（关键）**

1. **不得做“conic-only 子求解器 + libslvs 主求解器”的无证据拆分**：同一草图的
   DOF/rank/冲突必须由单一权威求解；两个 solver 各解一部分会产生两个权威、
   DOF 分裂和不可归因冲突。
2. 若 B 不能一次覆盖全部实体/约束，必须声明一个**封闭能力子集**（例如
   point/line/circle/arc + conic）并对其完整系统求解；混合超出子集的草图在
   dispatch 前稳定拒绝，不得部分求解或近似降级。
3. spike 的 LM/前向 AD 只是数学原型；B 需要生产级数值鲁棒性、rank-revealing、
   冲突归因、确定性和性能，不能直接搬测试代码当后端。

**优点**

- 符合目标架构：solver-neutral、可替换、无 GPL 派生、可用于 on-prem/客户端
  （具体许可仍需 Legal 审核）；不与 libslvs fork/上游同步耦合。
- 为绳墨（ShengMo）长期后端保留同一契约位置；避免先在 libslvs 实现、未来再
  重做一遍。
- 可以把 conic 精确方程与完整 DOF/冲突/分支语义一起设计，而不是在固定约束
  枚举上打补丁。

**代价与风险**

- 工作量最大：完整草图求解器、rank/DOF、冲突/冗余、分支/区间、性能、worker
  协议 v2、solver identity/cache、回滚，均需 conformance。
- 若首批只覆盖封闭子集，产品会出现明确的 unsupported 边界；不得用部分覆盖
  冒充 full。
- 与 libslvs 并行期需要 solver identity/版本/cache 失效与清晰的产品选择策略。

**结论**

- **推荐为目标能力路径**（本 ADR 的建议，不是 Owner/ARB 已选）。理由：
  唯一同时满足“精确、非 GPL、可 on-prem、可替换、长期不重复实现”的路径；
  其完整性风险必须在 D-11 conformance 门中正面解决，不能绕过。

### 2.3 方案 C：其他

#### C1：绳墨（ShengMo）自研求解器扩展

- 公开事实仅到：绳墨是自研求解器，未来经 solver-neutral 接入；ADR-G2-06 把
  ShengMo 列为未来 backend 候选，N6 API/线程/确定性/19 约束/许可/构建/
  conformance 证据通过前不得宣称可用或默认。
- 本 ADR **不掌握**绳墨的公开 API、线程模型、确定性、许可、构建或 conformance
  事实，不能编造。若绳墨已具备可公开的精确方程/后端接口，C1 可作为 B 的长期
  归并方向；在公开门证据前，不得把 C1 当作已选或已可用方案。

#### C2：保持 fail-closed（status quo）

- 诚实、零风险，但不满足“按目标能力实现”的产品目标；只能作为路径未定期间
  的临时状态，不能作为长期答案。

#### C3：向 libslvs 注入通用方程/回调

- libslvs C API 只有固定约束枚举与数值槽，无通用 equation/expression/residual/
  Jacobian 注入；需深度改造 solver 内核，风险/维护/上游同步成本高于新增
  conic primitive。
- **不建议**；spike §6.3 同结论。

### 2.4 比较矩阵

| 维度 | A：libslvs 扩展 | B：独立 solver-neutral 后端 | C1：绳墨扩展 | C2：保持 fail-closed |
|---|---|---|---|---|
| 精确 rational conic | 可（新增 native primitive） | 可（精确残差/Jacobian） | 取决于私有实现/公开门 | 不适用 |
| GPL/许可 | GPL-3.0-only；纯 SaaS | 非 GPL（需 Legal 确认具体依赖） | 私有；公开信息不足 | 无新增 |
| on-prem/客户端 | 不可（GPL 红线） | 可目标（许可确认后） | 取决于私有许可/构建 | 不适用 |
| libslvs fork/上游同步 | 深（native 修改） | 无 | 无 | 无 |
| solver-neutral/可替换 | 受限（绑定 libslvs） | 原生符合 | 目标符合 | 不适用 |
| 混合草图完整性 | 同一 solver，风险低 | 需完整系统/封闭子集；风险高 | 同 B（若完整） | 不适用 |
| 工作量 | 中等（native+协议+映射） | 最大（完整后端/conformance） | 私有仓另行评估 | 零 |
| 默认 off/CCB | 必需 | 必需 | 必需 | 现状 |
| 本 ADR 结论 | 条件性过渡，不推荐目标 | **推荐目标** | 长期方向，待公开门 | 仅临时 |

### 2.5 推荐与理由（不宣称 Owner/ARB 已选）

- **推荐 B（独立 solver-neutral 精确后端）作为目标能力路径。**
  - 理由：精确性可直接表达、目标不依赖 GPL、目标可服务 on-prem（具体许可待
    Legal 确认）、符合 solver-neutral/可替换目标、避免在 libslvs 与未来绳墨
    之间重复实现；spike 已证明数学可行，剩下的是工程完整性而非数学未知。
  - 前提：B 必须按 §4 完成方程级/求解器级/真栈/失败矩阵/性能 conformance；
    必须解决完整系统或封闭子集边界；默认 off；CCB/Legal 通过。
- **A 仅作为纯云 SaaS 的条件性过渡**：若业务需要在 B 完成前提供 SaaS 能力，
  可另立 A 的 native/许可/artifact ADR；不得把 A 当长期目标，也不得用 A 的
  通过来关闭 B/C 的迁移义务。
- **C1（绳墨）是长期归并方向**：待其公开门/私有证据满足后，B 的能力应归并到
  绳墨；本 ADR 不替绳墨背书。
- **C2 仅临时；C3 拒绝。**
- 以上是 ADR 建议；Owner/ARB 未选择，D-01 仍 Pending。

---

## 3. 推荐方案的接口/契约影响（B；A/C 差异单列）

> 若 Owner/ARB 选择 A 或 C1，本节 3.1–3.4、3.6 的契约/失败/回滚规则仍适用；
> 3.5 的许可/artifact 部分按方案替换。任何实现前必须有对应 AIRR/ADR 与
> CCB 版本列车。

### 3.1 shared conic constraint binding/role 解冻条件

**当前 freeze（公开源码事实）**

- `validateConicEntityConstraintPolicy` 对任何绑定 conic **entity** 的约束
  （除 `conicRho` dimension）返回 `sketch/unsupported-binding`，reason
  `conicEntityConstraintUnsupported`；这是有意的默认 off 策略。
- `SKETCH_B1_IMPLEMENTATION_GATES.conic` 与 `conicRho` 均为 `"pending"`。
- `ManualConstraintKind` 已有 `tangent/coincident/normal/curvature/pierce/fix`
  等 kind；但 shared parser 目前没有完整的 per-kind binding role 语义表：
  role 通用校验只要求非空字符串（局部 kind 另有 target 校验）。因此“解冻”
  不能只是删掉 policy；必须同时冻结 per-kind role/cardinality 语义与测试。

**解冻条件（AND；缺一不可）**

1. **Onshape live accepted**：SK-C13 的 conic 创建/rho 行至少 `accepted`；
   针对拟开放的每种 entity-level 用户约束，另需采集并接受 Onshape live 行为
   （选择顺序、side/direction、contact/branch、失败 UX、DOF 影响）。当前
   SK-C13 仅 `reviewed`，entity-level 约束 live **未采集**。
2. **solver conformance accepted**：§4 的方程级+求解器级+真栈+失败矩阵+性能
   通过，且 backend capability 可判定。
3. **ADR/CCB 批准**：binding role/cardinality/per-kind 语义、错误码、默认 off/
   capability gate、版本列车。
4. **capability flag**：默认 off；只有声明支持 conic entity constraint 的
   backend/worker 才可接收；不支持即稳定拒绝，不得回退到顶点或近似。
5. **无 silent retarget**：绑定按 `(entityId, vertexId, role)` 精确解析；
   禁止 nearest-point/bbox/area 回退；分支/接触侧若需持久化，必须是显式设计
   字段或确定性选择，不能每次重猜。
6. **归因语义**：1 用户约束展开 N 条方程时，`failedConstraintIds`/
   `redundantConstraintIds`/`dof`/`conflictRank` 按用户约束归因，并有测试；
   不得把内部方程泄漏为用户约束。
7. **旧客户端 fail-closed**：未知 binding/role/约束行不得 strip、降级或
   自动改写；旧 reader 只读/拒绝。

**首批候选（草案，不冻结；需 live+CCB）**

| 用户可见 kind | 候选绑定（草案） | 精确方程 | 本 ADR 状态 |
|---|---|---|---|
| `coincident`（point/vertex ↔ conic entity） | conic entity role `conicCurve` + point/vertex role `point` | point-on-conic 2 方程 | 数学已验证；产品语义未采集 |
| `tangent`（line ↔ conic entity） | conic entity role `conicCurve` + line role `line`；接触侧/分支需定 | line-conic tangent 4 方程（+线长） | 数学已验证；产品语义未采集 |
| 端点导数（conic 端点 ↔ 相邻 line） | conic + 相邻 line + start/end vertex | `P'(0)∥P1−P0`、`P'(1)∥P2−P1` 的等价方程 | 数学已验证；是否作为独立 kind/live 未定 |
| `normal` | line + conic | 由切向推导 | 非首批；语义未采集 |
| `fix` | conic entity 或 vertices | 需明确“固定曲线”还是“固定控制点” | 非首批；语义未采集 |
| `curvature` / `flow` | conic + 周边几何 | 二阶/三阶导数 | 受 S3 能力门（K14/K15）约束；不在本 ADR |
| `pierce` | 草图点/曲线 + 外部边 | 外部交点 | 不在本 ADR（S4-EXTERNAL） |

> **role 字符串（`conicCurve`/`line`/`point`）只是草案，不是冻结契约。**
> 不能在未采集 live/未 CCB 前把它们写进 schema 或测试断言。

**禁止的解冻方式**

- 只删 `conicEntityConstraintUnsupported` 而不补 per-kind 语义/测试；
- 用 `conicRho` dimension 替代曲线级约束（rho 是设计标量，不是曲线方程）；
- 把 conic entity 约束静默映射为 3 个顶点约束；
- 用 chord/bezier/point 近似；
- 让旧客户端 strip 未知 binding。

### 3.2 solver-neutral IR 与 worker 协议的 additive 演进

**IR（shared）**

- 保持 `SolverNeutralSketchIR` 为唯一求解输入；不为 conic 新增第二套 IR/DTO。
- 若现有字段不足以表达能力/分支，按 **additive、版本化**方式扩展（版本号由
  CCB 定；不得在 v1 上静默改变语义）：
  - `capabilities`/`solverCapability`：声明支持的实体/约束/conic 子能力与
    `parameterInterval` 策略（后验校验/有界/隐式分支）；
  - `seed`、`tolerances`（length/angle）、`iterationBudget`、`deadlineMs`
    继续作为求解输入；不得把建模 `Tolerance` 当数值求解输入；
  - `initialParams`/branch seed 属于受控求解会话/派生 artifact，不是设计事实。
- **辅助参数 `t`、权重/rho 的内部实现细节不得成为持久设计身份**：conic 实体
  身份仍是 `SketchEntityId`/`SketchVertexId`；`t` 只存在于求解器内部/派生
  artifact。若产品需要持久化“接触侧/分支”，必须作为显式约束 role/字段，
  并按 §3.1 条件冻结。
- 结果信封保持 `SketchSolveResult` 四态（`solved`/`underConstrained`/
  `overConstrained`/`failed`）、`dof`、`failedConstraintIds`、
  `redundantConstraintIds`、`conflictRank`、`solverId/version`、
  length/angle tolerance、`seed`、`solvedHash`、`validity`；`ok:true` 只允许
  `solved`；under 默认 `outputEligible=false`。
- 多方程约束的 DOF/归因：1 个用户约束 → N 条方程；`dof` 按系统净自由度，
  `failed[]`/`conflictRank` 按用户约束 ID 归因；必须有确定性排序。

**worker 协议**

- additive v2（或等价版本化能力协商）：请求携带 capability/版本，响应携带
  `solverId`/`solverVersion`/`capability`/`conformanceSetId`；未知/缺失能力
  fail-closed，不得回退到 legacy 或近似。
- 不把 libslvs handle/常量/workplane/4-state 映射或任何 backend 专有类型越过
  backend 边界（ADR-MAP-05 §2.3）；worker 不持 briefcase/不写 BIS/不面向用户。
- 取消/deadline：队列级取消 + 协作式/进程级 kill；硬取消只能通过隔离 worker
  进程（ADR-G2-06）；不得阻塞 MS 事件循环。
- 版本/握手：`interfaceVersion` 握手不能替代能力门（R2 应用层门仍未实现）；
  backend/web 必须显式校验 capability 与版本。

### 3.3 dispatch/port capability 与错误语义

**dispatch/port 规则**

1. 在 mapping 前检查 backend capability：实体/约束/conic 子能力/
   `parameterInterval` 策略/版本。
2. 只有声明支持 conic entity constraint 的 backend 才接收；否则稳定拒绝：
   - 内部 reason：`solver-port/unsupported-constraint`；
   - 公开稳定码：优先复用 `sketch/unsupported-binding` +
     `conicEntityConstraintUnsupported`；若 CCB 批准新码，按 D-08 执行。
3. **禁止** conic entity → 3 顶点映射、顶点约束降级、chord/bezier/point 近似、
   跨 backend 拆分同一草图求解。
4. 同一草图混合了 backend 不支持的 conic/其他约束时，整个请求 unsupported；
   不得“部分求解 + 部分忽略”。
5. 结果必须携带 solver identity/version/capability；cache key 包含这些字段；
   capability/solver 变化使 cache 失效。

**错误码表（现有码优先；新增码为草案，需 CCB 冻结）**

| 场景 | 公开稳定码（建议） | 内部 reason（建议） | 持久写/输出 |
|---|---|---|---|
| backend 无 conic capability | `sketch/unsupported-binding`（现有） | `solver-port/unsupported-constraint` / `conicEntityConstraintUnsupported` | 零写；无输出 |
| `t` 越界（收敛但不在弧段） | 草案 `sketch/conic-parameter-out-of-domain` | `conic-parameter-out-of-domain` | 零写；诊断；不得假成功 |
| 极点/分母近零/退化 | 草案 `sketch/conic-pole-degenerate`（或复用 `sketch/invalid-value`） | `conic-pole-degenerate` | 零写；无输出 |
| 多解/切向侧不确定 | 草案 `sketch/conic-branch-ambiguous` | `conic-branch-ambiguous` | 零写；要求确定性选择/用户选择 |
| 多解但可确定 | 无错误；记录 branch seed | `conic-branch-selected`（诊断） | 正常输出；branch 为派生/显式设计 |
| 非收敛/迭代预算 | `sketch/solve-not-converged`（现有） | `solve-not-converged` | 零写；无输出 |
| 过约束/冲突/冗余 | `sketch/over-constrained` / `sketch/conflicting-constraints` / `sketch/redundant-constraint`（现有） | 对应 reason | 零写；无输出 |
| worker crash/timeout/cancel | `sketch/worker-fault` / `sketch/deadline-exceeded`（现有） | 对应 reason | 零写；last-healthy 不可消费 |
| stale base/designHash | `sketch/stale-design-hash` / `sketch/stale-revision`（现有） | 对应 reason | 零写 |
| 未知/高 IR/协议版本 | `sketch/invalid-envelope` / `sketch/high-version`（现有） | 对应 reason | 零写 |
| A 方案 GPL 产物缺失/on-prem 尝试 | `blocked-license`（现有能力门风格） | `gpl-artifact-unavailable` | 零写；不装载 |

> 新增码必须同步 shared 错误码/中英文案/契约测试；未冻结前不得对外承诺。
> 错误 message 不承载语义；前端按 code/reason 本地化；不输出私有路径/native
> 证据。

### 3.4 默认 off 与 capability gating

- **默认 off**：`SKETCH_V2_SOLVER_MODE=off` 等现有开关保持；新增 conic
  capability 只能在 build-time/服务端显式开关后注册；默认用户路径不暴露。
- **能力账本**：`SKETCH_B1_IMPLEMENTATION_GATES.conic` 保持 `pending`；
  建议新增（草案名，CCB 定）`conicEntityConstraint: "pending"` 与
  `conicSolverCapability: "pending"`；未通过前不得标 full/gated 解除。
- **无 UI/RPC 默认注册**：本 ADR 不新增工具/入口；启用需单独 UI/AIRR/CCB。
- **版本列车**：任何 shared 字段/role/错误码变更按 CCB 列车 bump；
  `contract-freeze.json`、`rpc-validator-freeze.json`、modeling freeze、
  contract bundle 同 PR；不得单独 `--update` 掩盖未配对变更。
- **R2 应用层门**：`LubanFeatureRpcInterface` 1.90.0 工作树当前 CCB 未签字；
  1.89 backend 不能服务 1.90 web，1.90 backend 可服务 1.89 web，但 R2 应用层
  版本能力门仍未实现。conic capability 不能只依赖 `interfaceVersion` 握手，
  必须在 backend/web 应用层显式校验。

### 3.5 artifact / license / provenance

| 方案 | artifact/许可/证据要求 |
|---|---|
| B | 非 GPL 目标（具体依赖 Legal 审核）；solver artifact `solverId/version/digest`；SBOM/许可清单；若含 native，按 P0-08 登记源码+`NativeLibrary.ts`+ctest+下游回归+provenance；公开仓只记类别级结论，不写私有路径/native 构建证据 |
| A | GPL-3.0-only；仅纯云 SaaS；专用 worker；GPL notices/source offer/SBOM；on-prem/客户端禁止；native 修改按 P0-08/许可门登记；公开仓不写 native 证据 |
| C1 | 私有仓另行评估；公开信息不足；本 ADR 不替其许可/构建/运行时背书 |
| C2 | 无新增 artifact |

- **私有/公开边界**：公开仓只保留接口/计数/结论；私有源码、构建哈希、宿主
  路径、native 证据留在私有仓/受控证据库。P0-07/P0-08 不变。
- **发布门**：无论 A/B，产品启用需 CCB/release owner、配对 shared→backend→web、
  Legal（GPL/on-prem）与真栈证据；本 ADR 不构成发布授权。

### 3.6 回滚

1. **关闭 capability flag**：新 backend/legacy 路径保持可回退；默认回到
   fail-closed（`conicEntityConstraintUnsupported`）。
2. **已有新设计行只读**：若用户在 flag 开启期间创建了 conic entity 约束，
   关闭后 parser 必须 fail-closed/只读；不得 strip 约束、不得自动改写成
   顶点约束、不得静默删除。
3. **不降级**：不做 schema downgrade；不把 conic 展开为 bezier/chord/点集；
   不把 v2 行改写成 v1。
4. **缓存失效**：`solverId/version/capability`/designHash/revision 变化使
   solve/output cache 失效；不得复用旧解冒充 current。
5. **事务/撤销**：创建/编辑仍走标准 FeatureOp/EditTxn/undo；X-05 未关闭前
   不得宣称完整可撤销；失败零写；不可逆路径需 HITL+审计。
6. **不迁移**：本 ADR 不定义旧数据迁移；旧草图无 conic entity 约束，不自动
   转换；未来迁移另立 ADR + 旧 fixture。

---

## 4. Conformance 计划

> conformance 分四层：方程级、求解器级、真栈、失败矩阵；外加性能与 Onshape
> live 验收边界。spike 的 43/43（33 方程级 + 10 真实栈边界）只是**测试侧
> 原型/边界验证**，不是生产 conformance 通过。

### 4.1 方程级（E0/E1）

- 将 spike 的 33 个方程级用例转为**生产 backend 的方程级 conformance**：
  residual ≤1e-9（生产阈值待 CCB 定；spike 观测约 1e-13），覆盖
  ellipse/parabola/hyperbola；
  point-on-conic、line-conic tangent、端点导数；多初值确定性；rank/DOF 断言。
- 解析 Jacobian 与复杂步/有限差分 oracle 对照（一阶 ≤1e-10；二阶 Richardson
  ≤1e-7，仅作参考）；分母 `D(t)` 与极点分析；`t∈[0,1]` 事后校验。
- 退化矩阵：rho=0/1/NaN/∞；start=end；控制点共线/非有限；近退化 rho；
  近极点；非有限输入；全部 fail-closed。
- 负向对照：64 段 chord、cubic 插值、point 近似**必须被拒绝或不作为 conic
  替代**；不能把近似结果当 PASS。

### 4.2 求解器级（backend conformance）

| 组 | 必须验证 | 失败语义 |
|---|---|---|
| 系统完整性 | 全实体/约束或声明的封闭子集；混合草图不拆分 | unsupported；零写 |
| rank/DOF | 真实 rank-revealing；solved DOF=0；under DOF>0；over/conflict 归因 | 状态/诊断一致；无假 solved |
| 冲突/冗余 | 1 用户约束→N 方程的 failed[]/redundant[]/conflictRank 确定性 | 不得把内部方程当用户错误 |
| 分支/多解 | t 区间、极点、切向侧、多接触点；确定性初值/选择 | 歧义 fail-closed 或确定性选择 |
| 确定性 | 同 design/backend version/seed/tolerance 复现同一解；跨平台容差内等价 | 不复现即失败 |
| 数值鲁棒性 | 近退化、尺度（mm）、病态、大坐标、随机 property tests | 非收敛/非法 → failed |
| 预算/取消 | 迭代预算、deadline、queued cancel、worker kill/restart | 零半写；last-healthy 不可消费 |
| 性能 | 1k/5k 规模 p50/p95、内存、迭代次数 | 未批准前只记录，不宣称达标 |

### 4.3 真栈（E2/E5）

- 路径：shared parse → design → IR → port/dispatcher → worker → backend →
  `SketchSolveResult`/`SketchOutput`；默认 off。
- 正向：conic 创建 + point-on-conic / line-conic tangent / 端点导数的有效
  草图；solved/DOF0 或 under（按设计）；`solvedHash` 复算；输出/Region。
- 负向：parser 拒绝、dispatcher capability 拒绝、worker 无能力/崩溃/超时、
  t 越界、极点、过约束、stale base；全部零写、无输出。
- 持久化/撤销：创建/编辑/冷开/undo/redo/push/重开；不得 jsdom-only 宣称完成；
  X-05 未关闭前按既有 HITL/例外处理。
- 跨平台：至少 Windows + Linux 构建/运行（若 backend 为 native）；容差内等价。

### 4.4 失败矩阵（必须逐行有测试）

| 场景 | 期望状态 | 期望码/reason | 持久写 | 输出/下游 |
|---|---|---|---|---|
| backend 无 conic capability | rejected/unsupported | `sketch/unsupported-binding` / `solver-port/unsupported-constraint` | 0 | 无 |
| `t>1`（收敛但弧段外） | failed | 草案 `sketch/conic-parameter-out-of-domain` | 0 | 无；诊断 |
| 极点/分母近零 | failed | 草案 `sketch/conic-pole-degenerate` | 0 | 无 |
| rho 非法/NaN/∞ | parser reject | `sketch/invalid-dimension`/`sketch/invalid-value` | 0 | 无 |
| start=end/共线/非有限控制点 | parser/backend reject | 现有/草案退化码 | 0 | 无 |
| 不一致固定系统 | failed/not-converged | `sketch/solve-not-converged` | 0 | 无 |
| 过约束/冲突 | overConstrained | `sketch/over-constrained`/`conflicting-constraints` | 0 | 无 |
| 冗余 | solved/under + redundant | `sketch/redundant-constraint` | 按设计 | 诊断 |
| 欠约束 | underConstrained | `ok:false`；`outputEligible=false` | 保存设计 | 仅显示/诊断 |
| 多解/切向侧歧义 | failed 或确定性选择 | 草案 `sketch/conic-branch-ambiguous` 或 branch 诊断 | 0/正常 | 无/正常 |
| rank 不足/奇异 | failed/over | 现有/草案 | 0 | 无 |
| 迭代预算/超时 | failed | `sketch/iteration-budget-exceeded`/`sketch/deadline-exceeded` | 0 | 无 |
| worker crash | fault | `sketch/worker-fault` | 0 | last-healthy 不可消费 |
| stale base/designHash | rejected | `sketch/stale-design-hash`/`sketch/stale-revision` | 0 | 无 |
| 未知/高 IR/协议版本 | rejected | `sketch/high-version`/`sketch/invalid-envelope` | 0 | 无 |
| 旧客户端读新行 | reject/只读 | 未知 binding/role | 0 | 无 |
| A 方案 GPL 产物缺失/on-prem | blocked | `blocked-license` | 0 | 无 |

> 新增码必须走 D-08；在冻结前，上表的“草案码”只能作为内部 reason/诊断，
> 不得对外承诺为稳定契约。

### 4.5 性能与取消

- 规模：1k 实体/5k 约束、冷开、重建、拖拽帧（若后续交互）；记录 p50/p95、
  迭代次数、内存、worker 启动/IPC。
- 已批准硬不变量（AIRR-P1A-SOLVER-WORKER B0）：queued cancel ≤100 ms 且零半写；
  其他 PB-SK 数值/机器/fixture/seed 仍 Pending，未批准前 AT-12
  Not Runnable/No Pass。
- libslvs 无进度/取消钩子（spike 边界）；A 必须补/验证 worker 级 deadline/kill；
  B 必须从设计上支持取消/预算。
- 不得以“性能后补”或删除 fixture/放宽容差凑通过。

### 4.6 Onshape live 验收边界

| 主题 | 需要采集的 live 行为 | 当前状态 |
|---|---|---|
| Conic 创建/rho | 3 选择、rho 默认/0.3/0.7/非法值、分类、失败/取消 | `SK-C13` 仅 `reviewed`，非 accepted；非法 rho/失败待补 |
| point-on-conic / coincident | 选择顺序、点在曲线上语义、端点/内部、失败 UX | **未采集**（entity-level） |
| line-conic tangent | 线/曲线选择顺序、切向侧、接触点/分支、多解 | **未采集**（entity-level） |
| 端点导数 | 端点切向/相邻线选择、是否独立 kind | **未采集** |
| normal/fix/curvature/flow | 语义/选择/DOF/失败 | **未采集**；curvature/flow 另受 S3 能力门 |
| 拖拽/诊断 | 拖动行为、DOF/约束管理器、冲突/冗余显示 | **未采集** |

- **验收 oracle 是 Onshape live，不是 FreeCAD/planegcs**；FreeCAD/planegcs 只作
  算法参考，不进入验收。
- 没有 accepted 的 live 行，不得标 `F`、不得宣称 1:1、不得把本 ADR 当产品
  可用证据。

### 4.7 conformance 退出准则（建议，待 CCB 定）

1. 方程级：全部 conformance case PASS（residual/DOF/退化/区间）。
2. 求解器级：rank/DOF/冲突/冗余/分支/确定性/预算/性能 PASS。
3. 真栈：正向/负向/冷开/undo/push/跨平台 PASS。
4. 失败矩阵：每行有测试，零写/无输出符合表。
5. 性能：按 AT-12 批准阈值 PASS；未批准只记录。
6. Onshape live：拟开放约束逐项 accepted（或显式 blocked-evidence）。
7. CCB/Legal/配对发布：版本/冻结/许可/artifact 全部通过。
8. 以上缺一不可；默认 off 直到全部满足。

---

## 5. 风险、开放问题与 CCB 决策清单

### 5.1 GPL/法务

- A 方案：libslvs GPL-3.0-only；仅纯云 SaaS；on-prem/客户端红线；native 衍生/
  notice/source offer/SBOM 需 Legal。A 不是“补个 SBOM 就能发布”。
- B 方案：非 GPL 目标，但具体数值库/依赖（如参考 planegcs，LGPL）仍需 Legal；
  不得直接复制 LGPL 代码不经 Legal。
- C1：私有仓；公开信息不足；本 ADR 不替其许可背书。
- X-08 仍 open；本 ADR 不关闭任何许可项。

### 5.2 native 修改登记/上游同步（A）

- native 实体/约束/ABI 变更必须登记、可重建、可追溯；源码+
  `NativeLibrary.ts`+ctest+下游回归+provenance；不得手改生成产物。
- libslvs 上游同步/fork 最小化：变更越深，长期同步越贵；需评估是否值得。
- 公开仓不得出现私有源码/路径/native 构建证据；只记类别级结论。

### 5.3 性能与收敛

- conic 方程非线性、极点/近退化条件数差；LM/trust-region 需要尺度化/阻尼/
  分支初值；1k/5k 规模未测。
- libslvs 无进度/取消钩子；A 的 worker deadline/kill 需验证；B 需设计取消。
- 性能数值未获 Owner AT-12 批准前，不得宣称达标。

### 5.4 分支/多解/区间不确定性

- `t∈[0,1]` 是等式无法强制的不等式；越界残差 0 是 spike 已证的陷阱。
- 线-conic tangent 可能有多个接触点/切向侧；必须有确定性初值/分支策略，
  必要时持久化用户选择；禁止 nearest-point/silent retarget。
- rho>0.5 的极点在区间外，但数值路径可能跨极点；需后验校验或隐式分支。

### 5.5 UI/产品呈现

- 用户如何选择切向侧/接触点/是否固定曲线；约束图标/诊断/Constraint manager
  如何显示；拖拽时如何稳定；本 ADR 不实现 UI、不冻结交互。
- Onshape live 未采集前不得凭空设计；P1-05 仍适用。

### 5.6 契约/版本/CCB

- shared role/per-kind validator、IR capability 字段、worker 协议、错误码都
  是 P0 契约变更；需 CCB 版本列车 + 冻结矩阵 + 配对发布。
- `LubanFeatureRpcInterface` 1.90.0 工作树 CCB 未签字；R2 应用层门未实现；
  不得依赖 `interfaceVersion` 握手。
- 旧客户端 fail-closed 与 unknown-key 策略必须在同一列车中验证。

### 5.7 公开/私有证据边界

- spike 的私有相对路径/native 证据不得复制到公开仓；本 ADR 只引用公开证据
  文档与类别级事实。
- 私有 backend/native 的 conformance 结果需以受控证据指针回填；公开仓只保留
  计数/结论。
- 不得把 test-only spike 当产品证据；不得伪造 CCB/Owner 批准。

### 5.8 开放问题

1. **D-01**：目标路径选 B/A/C？（本 ADR 建议 B）
2. 首批开放哪些用户约束：仅 point-on-conic/line-conic tangent/端点导数，
   还是包含 coincident/tangent/normal/fix？curvature/flow 是否继续 gated？
3. binding role/side/branch 如何持久化；contact side 是否必须用户选择？
4. `t∈[0,1]` 策略：后验校验、有界求解、隐式 conic+分支，哪种为首选？
5. 多解/多切向的确定性选择与失败语义；是否允许用户显式选择并持久化？
6. B 的完整系统 vs 封闭子集边界；混合草图如何处理；是否允许两个 backend
   共存但不拆分同一草图？
7. 多方程约束的 `failed[]`/DOF/conflictRank 规范。
8. IR/worker 协议版本号与 capability descriptor 字段；R2 门实现归属。
9. 错误码冻结清单（哪些复用、哪些新增、哪些只内部）。
10. 性能预算/机器/fixture/seed；AT-12 批准。
11. Onshape live 证据 owner/通道/接受标准；SK-C13 仍 reviewed 的补齐。
12. A 的 GPL/native/artifact 许可与 on-prem 红线；B 的依赖许可。
13. UI/undo/HITL：conic 约束创建/编辑的撤销组与 X-05 处理。

### 5.9 CCB 决策清单（D-编号；草案）

> 再次强调：以下为**本 ADR 的 CCB 草案编号**，不是 Owner 已决记录；正式编号/
> 结论由 CCB/Owner 分配。每项在未决前，conic entity 约束保持默认 off。

| ID | 决策 | 选项/建议 | 阻塞 |
|---|---|---|---|
| D-01 | 目标能力路径 | **建议 B**；A 条件性 SaaS；C1 长期；C3 拒绝 | 全部实现/启用 |
| D-02 | 默认 off/capability gate | 保持 `conic/conicRho: pending`；新增 `conicEntityConstraint`/`conicSolverCapability` pending | 产品入口 |
| D-03 | 首批 kind/binding/role | 仅 point-on-conic/line-conic tangent/端点导数候选；role 草案；需 live | shared 解冻 |
| D-04 | t 区间/极点/退化 | 后验校验或有界/隐式分支；越界/极点 fail-closed | 求解器/失败码 |
| D-05 | 多解/分支选择 | 确定性初值/选择；必要时持久化；禁止 nearest | 求解器/IR |
| D-06 | 多方程归因 | 按用户约束归因 failed[]/DOF/conflictRank | 结果信封/诊断 |
| D-07 | IR/worker 协议 | additive 版本 + capability descriptor + solver identity | 契约/冻结 |
| D-08 | 错误码 | 复用现有码优先；新增码需冻结/文案/测试 | 公开契约 |
| D-09 | 版本列车/CCB | shared→backend→web 同批；冻结矩阵/bundle 同 PR | 发布/启用 |
| D-10 | 许可/artifact/provenance | B 目标非 GPL（Legal 确认）；A GPL 纯 SaaS；C1 私有门 | 方案可行性 |
| D-11 | conformance 退出 | 方程+求解器+真栈+失败+性能+live | 能力启用 |
| D-12 | 回滚/数据兼容 | flag off、只读/fail-closed、不降级/不转换 | 产品安全 |

---

## 6. 明确不在本 ADR 内

- **不实现、不改代码**：不新增/修改产品 dispatcher/port/solver/worker/RPC/UI/
  能力注册；不接入 spike 代码。
- **不启用、不迁移**：不默认打开 conic entity 约束；不迁移旧草图；不新增
  schema/字段；不改变 `SKETCH_B1_IMPLEMENTATION_GATES`。
- **不宣称 1:1/完成/可用**：不宣称 conic entity 约束已实现、C13 完成、
  SK-C13 accepted、W0 accepted、Gate/Stage/release 变化。
- **不写私有内容**：不写私有源码、私有绝对路径、native 构建证据、密钥或
  客户数据；不在公开仓替代私有仓 ADR/证据。
- **不替 Owner/ARB/CCB/Legal 决定**：本 ADR 是 Draft；所有 D-01…D-12 仍 Pending。
- **不替代** ADR-MAP-05/15、ADR-G2-06、ADR-MAP-10、AIRR-P1A-SOLVER-WORKER
  的既有边界；冲突以已批准原文为准。

---

## 7. 参考

- `docs/architecture/CONIC-ENTITY-CONSTRAINT-SPIKE-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`
- `docs/architecture/OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-G2-06-native-constraint-solver.md`
- `docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
- `docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/DEVELOPMENT-RULES.md`
- `docs/architecture/EXCEPTIONS.md`（X-05/X-08/X-11）
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`（约束入口参考）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`（conic policy/gates/
  solver-neutral IR 的公开源码事实）
