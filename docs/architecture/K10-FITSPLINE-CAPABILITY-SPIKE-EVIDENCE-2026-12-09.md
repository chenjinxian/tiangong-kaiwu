# K10-V2 fitSpline 能力 spike 证据（2026-12-09）

> 状态：**Test-only capability spike evidence；不是 ADR 批准、不是实现授权、
> 不是冻结、不是 conformance/真栈/产品启用、不是 K10 完成、不是 1:1。**
> 私有 modeling-server spike；未改 shared 契约/schema、产品 handler、默认值或
> capability；K10/fitSpline/Normal 仍 gated / fail-closed。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 目的

为 `ADR-P1A-FITSPLINE-EVALUATION-AND-CAPABILITY-DRAFT-2026-12-08.md`（V2-K02）
补可执行证据：通用 N 点 fitSpline 不能精确映射到 legacy 四句柄 CUBIC；需要判定
Hermite 窄子集与通用精确求值各自的精确性、solver 可行性与 Normal 端点切向。

## 2. 结果摘要

| 路线 | 精确性 | Solver 映射 | 主要成本 |
|---|---|---|---|
| **B：2 端点 + 双导数 = 单段 cubic Hermite** | **精确**；`C(0)=P0`、`C(1)=P1`、`C'(0)=D0`、`C'(1)=D1`；Bézier 控制点 `B1=P0+D0/3`、`B2=P1-D1/3` | **可行**：conic 风格 derived-curve——只把 fitPoint 顶点映射为 point 求解，解后用 solved points + 持久导数重建 Hermite；**不依赖 legacy 四句柄 CUBIC 的移动 handle** | shared 语义收缩为 `hermiteOnly`；Normal 端点切向是固定常量（不是随 fit 点移动的 solver 变量）；profile/display/CCB |
| **A：通用 N 点 cubic interpolation** | **精确且确定性**（需冻结语义） | **几何成本低**：只解 fitPoint 顶点，无内部曲线 DOF；自然/夹持端点、uniform knots 可 O(N) 求解 | 真正的成本是契约/CCB：参数化、端点条件、closed、退化；**natural Normal 需要 v2-native 解析导数方程**（legacy constraint vocabulary 不能表达） |
| C：保持 gated | — | — | 当前唯一合法产品状态 |

**关键修正**：Draft ADR 原先假设 B 需要 legacy CUBIC 的 affine handle coupling；
spike 证明 **derived-curve 映射完全不需要该 coupling**。反过来，A 的 solver 几何
成本比原先假设低，主要成本是 shared 语义冻结与 curve-level 约束。

### 2.1 Hermite 精确性（冻结向量）

`P0=(0,0), P1=(10,0), D0=(3,6), D1=(3,-6)`：

- 端点/导数精确；`B1=(1,2)`、`B2=(9,2)`；Hermite 与独立 Bernstein 求值在
  `[0,1]` 上一致到 `1e-12`；`C(0.5)=(5,1.5)`；确定性采样。
- Normal：固定方向 helper 与 `C'(0)=D0` 垂直时 `dot≈0`；用首弦方向冒充切向
  的残差显著不为 0（错误 Normal）。
- 导数幅值是语义：缩放 D0 同时改变切向与 B1。

### 2.2 Legacy solver 实测（in-process libslvs）

| 映射 | 结果 | DOF |
|---|---|---|
| fit points only（无约束） | underconstrained | 2（4−2 anchor） |
| fit points + fixed start + horizontal + distance | ok | 0 |
| 四句柄 CUBIC 全固定 | ok | 0（静态精确表示） |
| CUBIC 只固定端点 | underconstrained | 4（handles 独立） |
| CUBIC + parallel+distance coupling | underconstrained | 2 each；`+D`/`−D` 都被接受 |
| Route-B Normal：固定 D0 helper + perpendicular + 显式 coincidence | underconstrained | baseline 4 → with Normal 3（净 −1）；`dot≈0` |

结论：legacy 词汇没有 orientation-sensitive 的 vector/offset 约束（parallel 不区分
反向、distance 无符号、angle 拒绝 0/π），因此 **自由 fit 点的 affine handle
coupling 不能精确表达**。B 的 Normal 精确，是因为 D0 是固定设计常量，不是让切向
成为 solver 变量。

### 2.3 通用 N 点（A）

- N=3 冻结向量 `(0,0),(1,1),(2,0)`、uniform knots：精确插值、C2 interior、
  `C'(0)=(2,3)`；natural endpoint tangent 是 fit points 的固定线性组合
  （N=3 系数 `(-2.5,+3,-0.5)`），因此解析 Jacobian 可行。
- clamped N=2 精确复现 B；natural N=2 退化为直线段。
- chord-length knots 随点移动改变参数化；若要求它，必须持久化 knots（A2）；
  solver 友好范围是 **A1：fixed uniform knots + natural/clamped + open only**。
- 4096 点 uniform natural build+sample 约 14ms。
- 生产 dispatcher 仍对所有 N 点 fitSpline 返回 `solver-port/unsupported-entity`。

## 3. 验证

- spike 测试 **52/52 PASS**（Hermite 19、natural cubic 16、solver mapping 17）。
- 与既有 dispatcher/solver 测试合并 **114/114 PASS**。
- `tsc --noEmit` PASS；spike 文件 ESLint PASS。
- 真实 libslvs binding 存在并实际运行；无 native/worker 协议改动。
- 未改公共仓/共享契约/产品 handler/默认值；未 commit/push。

## 4. 仍待决策/CCB

1. **D-K10-1** 路线：A / B / C。B 只能以显式 `hermiteOnly` 命名，不能宣称
   general fitSpline 或 K10 full；A 是长期通用目标，但需 shared 语义冻结。
2. **D-K10-2** A1 vs A2：uniform fixed knots vs persisted/chord；degree 3；
   natural/clamped/mixed 端点条件；open-only vs periodic closed。
3. **D-K10-3** 导数语义：`dC/du` 的空间单位/方向+幅值；固定常量 vs
   solver-variable tangent handle。
4. **D-K10-4** 退化规则：相邻重复点、零/NaN 导数、零弦、容差策略。
5. **D-K10-5** 顶点结构：`fitPoint[i]` 连续；`start`/`end` 角色是否 alias；
   生产 RPC 当前只发 `fitPoint[i]`，需结构门与契约决定。
6. **D-K10-6** Normal 端点关系：显式 coincidence vs 共享 vertex ID；共享 ID
   仍受 solved-vertex duplicate-row/lineage 阻塞；禁止坐标猜测。
7. **D-K10-7** Normal 方程：B/clamped A 的 fixed-D helper vs A-natural 的
   v2-native 解析导数 residual；禁止 chord/相邻点冒充。
8. **D-K10-8** capability descriptor/身份：`fitSpline` / `.hermite` / `.general`；
   semanticsVersion/parameterization/degree/closed/derivative mode/point bounds；
   conformance digest；默认 off。
9. **D-K10-9** profile/output/display：fitSpline sampler 语义/版本、extractor bump、
   open wire/Region、v2 曲线显示/拾取。
10. **D-K10-10** worker 协议：B/clamped A 可复用现有协议；A-natural curve-level
    constraints 需要新 v2-native capability/protocol version。
11. **D-K10-11** live Onshape 证据与 1:1 验收；无 live 证据时只能 XJ-defined。
12. CCB/配对发布/回滚/真栈 e2e（成功、失败零写、undo、冷开、旧客户端拒收）。

**当前合法状态仍是 C：K10 保持 gated，fitSpline/Normal 求解 fail-closed。**
