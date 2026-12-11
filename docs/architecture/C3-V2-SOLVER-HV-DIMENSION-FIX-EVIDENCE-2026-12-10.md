# C3 v2 solver：horizontal / vertical 距离尺寸修复（缺陷 B）证据（2026-12-10）

> 范围：修复 `C3-V2-HOLE-WEB-UI-E2E-EVIDENCE-2026-12-10.md` §5 缺陷 B ——
> v2 solver worker 对 horizontal / vertical 距离尺寸稳定拒绝
> `solver-port/unsupported-constraint`（"轴对齐距离尺寸当前无精确 legacy 映射"）。
>
> 性质：私有仓代码修复 + test-only 隔离真栈验证。**不启用能力、不改变产品默认
> （`SKETCH_V2_SOLVER_MODE` 默认 off 等均不变）、不改变 Gate/Stage、不改公共契约、
> 不 commit/push/publish。** 公共仓仅新增本文档，未编辑 `docs/README.md` 或其他
> 总表；未修改 e2e spec。

## 1. 根因

v2 dispatcher（私有仓 `modeling-server/src/sketch/SketchSolveWorkerDispatcher.ts`）
把共享 `SolverNeutralSketchIR` 映射到冻结的 legacy worker 协议
（`SolverTypes.SketchConstraint`）。该协议只有：

- `horizontal` / `vertical`：1 条 line，或 2 个 point 的**轴相等**约束；
- `distance`：2 个 point 的**无符号欧氏距离**（内部 `SLVS_C_PT_PT_DISTANCE`）；
- `radius` / `diameter` / `angle` / `length` 等。

没有轴投影距离（dx/dy）原语。修复前，dimension switch 对
`subfamily: "horizontal" | "vertical"` 直接 fail-closed：

```
axis-aligned distance dimensions have no exact legacy mapping in this slice
→ solver-port/unsupported-constraint
```

生产 `Sketch.Dimension` 创建的两顶点 h/v 驱动尺寸因此无法求解（缺陷 B 的
`run7` 证据），只能改用 “point 实体 + 点点距离 + coincident” 绕行。

## 2. 精确语义映射（libslvs / worker 词汇）

### 2.1 可用原语（只读审计结论）

- `SLVS_C_HORIZONTAL` / `SLVS_C_VERTICAL`（point-pair 形态）= 两点的 v/u 坐标相等；
- `SLVS_C_PT_PT_DISTANCE` = **无符号**点距（`SketchConstraint.kind="distance"`）；
- `SLVS_C_PT_LINE_DISTANCE` = 有符号点到线垂距；
- 没有 “horizontal distance between two points” 或 “vertical distance” 约束类型。

**没有 native / libslvs 源码修改，没有 worker 协议改动，没有 GPL/provenance
影响变化**：本修复只使用既有冻结 kind，在 v2 私有的 IR→legacy 映射层展开。

### 2.2 不采用的近似

“horizontal 约束 + 欧氏距离”（或 vertical 亦然）会把**另一轴**也固定
（horizontal 使 dy=0，点距再固定 |d|），DOF 净变化 −2，与 shared
`horizontal` / `vertical` 尺寸的语义（只控制一个轴、另一轴自由）不符，会改变
设计自由度并制造伪约束。本修复不使用该近似。

### 2.3 采用的精确编码：受控辅助投影点

每个 h/v 尺寸展开为 **1 个派生辅助点 H + 3 条既有 kind 的方程**：

- horizontal（控制 |x(B) − x(A)| = v，y 自由）：
  - `horizontal(H, A)` → `y(H) = y(A)`；
  - `vertical(H, B)` → `x(H) = x(B)`；
  - `distance(A, H) = v` → `|x(B) − x(A)| = v`。
  - 初值 `H0 = (x(B0), y(A0))`。
- vertical（控制 |y(B) − y(A)| = v，x 自由）：
  - `vertical(H, A)` → `x(H) = x(A)`；
  - `horizontal(H, B)` → `y(H) = y(B)`；
  - `distance(A, H) = v` → `|y(B) − y(A)| = v`。
  - 初值 `H0 = (x(A0), y(B0))`。

DOF 守恒：H 引入 2 个参数，3 条方程在解点处独立（轴相等两行 + 投影距离一行），
净变化 **−1**，恰等于尺寸本身的 1 个标量约束；未被尺寸化的另一轴不出现在任何
方程中。H 是**派生几何**：不进入 IR、不进入 id 映射、不出现在 solved receipt /
输出（由端口响应校验“solved 覆盖且仅覆盖 IR 实体/顶点”兜底）。

### 2.4 符号 / 绝对值语义

shared `horizontal` / `vertical` 尺寸的名义值是正的长度量（shared 严格解析器
要求 length 量；dispatcher 另行拒绝 `<= 0` 与非 mm）。实现控制的是**绝对值**
距离 `|dx|` / `|dy|`；符号（点在另一点的左/右、上/下）由初始几何决定：legacy
`PT_PT_DISTANCE` 无符号，worker 从 authored/initial seed 局部收敛，且全部自由
参数作为 dragged 权重（既有 v1 语义），因此解保持初值一侧，等价于 Onshape
“尺寸值恒正、方向由几何/创建时一侧决定”的行为。已验证 B 在 A 左侧（dx=-10）
保持负号，及从 +12 求解收敛到 +10。

### 2.5 拒绝 / 诊断

- driven（`driving:false`）尺寸保持 display-only：映射为 **0 条方程**、不创建辅助点
  （在 subfamily switch 之前已跳过）；
- 名义值 `<= 0` / 非有限 / 非 mm length：fail-closed（共享解析器拒绝非有限；
  dispatcher 拒绝零/负/非 mm）；
- 两个 binding 解析到同一 point：fail-closed（`solver-port/unsupported-constraint`）；
- 约束行按可见尺寸 id 归因：under（dof>0）、over（failed/conflictRank 落在可见
  dimension id，不回泄漏到内部辅助行）、failed 走既有 dispatcher 结果映射；
- 旧 worker 的 `initialGeometrySatisfied` 守卫对辅助点同样成立：初值已满足
  |dx|=v 时保留初值（自由轴不漂移），否则真实求解。

## 3. 代码改动（私有仓，未提交）

- `modeling-server/src/sketch/SketchSolveWorkerDispatcher.ts`
  - 新增 `legacyPointPosition` 与 `expandAxisAlignedDistance`（辅助点 + 3 行展开）；
  - `dimension` 的 `horizontal` / `vertical` 分支由稳定拒绝改为精确映射；
  - 头注释补充该 slice 的语义、DOF 与“非近似”边界。
- `modeling-server/src/sketch/SketchSolveWorkerDispatcher.test.ts`
  - 新增 “axis-aligned distance dimensions (defect B)” 组 11 例：
    映射形状（horizontal / vertical）、driven 零方程、零/负/非有限拒绝、
    同点拒绝、真实原生求解（|dx| 精确 + dy 自由、负号侧保持、|dy| + dx 自由、
    10×10 共享顶点矩形 fully constrained、冲突双尺寸 over-constrained、driven 不求解）；
  - 生产工厂 real smoke 新增 1 例：10×10 h/v 矩形经真实 worker 进程求解。
- `modeling-server/src/feature/SketchOutputProducer.test.ts`
  - 新增 TEST-ONLY `NativeInProcessHost` / `NativeDispatcherPort`（真实 legacy
    solver + 真实 v2 dispatcher，无 worker/native 协议改动）；
  - 新增 StandaloneDb 用例：`createSketchDesign` + `applySketchEdit`（4 条共享顶点
    line + fix/horizontal/vertical/parallel/perpendicular + h/v 两个驱动尺寸）
    → `solved`、dof=0、`outputEligible=true`；legacy 请求含 6 个 point（4 设计
    顶点 + 2 派生辅助点）、3 horizontal + 3 vertical + 2 distance 行；
    design 保持 authored 9.92；enforce 输出 1 Region、area=100、4 line token。
- `modeling-server/scripts/run-c3-v2-hv-dimension-real-stack.mts`（新增，test-only）
  - 隔离真栈：authored 9.92 共享顶点方形，仅用 h-dim(A→B)=10 + v-dim(A→D)=10
    驱动到 10×10，读 `getSketchV2Output` 并拉伸 5 mm。

未触碰：shared/公共仓代码、web UI、e2e spec、`SketchDesignEditBatch`/
`SketchDesignPersistence` 主体、legacy v1 求解路径、worker 协议、native/libslvs。

## 4. 验证结果（实测）

环境：Windows；`corepack pnpm@10`；modeling-server 工作树源码；
`solver-port` 默认 off 的产品默认未改变。

### 4.1 静态与单元/StandaloneDb

- `tsc --noEmit`：通过（建模服务全量）；`eslint`（改动 3 个 src 文件）：通过。
- `SketchSolveWorkerDispatcher.test.ts`：**37/37 pass**
  （含新增 11 例 defect B 组 + 1 例真实 worker 进程 h/v 矩形）。
- `SketchOutputProducer.test.ts`（StandaloneDb）：**39/39 pass**（含新增 1 例）。
- solver port 串行批次（`--no-file-parallelism`）：
  Dispatcher / Dispatcher.fitSplineA2 / SketchSolvePort / 生产
  SketchSolveWorkerPort / SketchDesignPersistence.solverPort ——
  **5 files / 81 tests pass**。
- 尺寸/K10 回归串行批次：`SketchFitSplineA1WorkerConformance` /
  `SketchFitSplineA2WorkerConformance` / `SketchDesignEditBatch.conicRho` ——
  **3 files / 25 tests pass**。
- 输出与设计/RPC 串行批次：`SketchOutputProducer` /
  `SketchDesignEditBatch.sharedVertex` / `SketchDesignPersistence` /
  `FeatureRpcImpl.sketchV2` —— **4 files / 139 tests pass**。
- `src/sketch` 目录全量（串行）：**31 files / 590 tests pass**
  （1 file skipped = Linux-only containment；16 tests skipped = 平台/条件跳过）。
- `FeatureRpcImpl.sketchV2Output` + `SketchDesignService`：**2 files / 26 tests pass**。
- 输出/格式/迁移回归串行批次：`SketchOutputConsumption` / `SketchOutputGate` /
  `SketchOutputRecord` / `SketchOutputRecordSchema105` / `SketchOutputUndoGroup` /
  `SketchV2FeatureConsumption` / `SketchV2C4Migration` / `SketchV2Migration` /
  `FeatureRpcImpl.createSketchV2` / `SketchDesignPersistence.createWithElement` ——
  **10 files / 152 tests pass**。
- 已知并行 flake 规避：多文件 StandaloneDb 批次统一用
  `--no-file-parallelism`（ClassRegistry/host 并行初始化竞态），本轮无失败。

### 4.2 隔离真栈（h/v 尺寸主证据）

- 拓扑与端口：Hub 29110 / MS 29111 / WA 29112 / Azurite 29100
  （`docs/PORTS.md` 的 live 段 5300/5301/5400–5403/10500–10502 均未使用；
  live 栈运行中且未被触碰）。
- MS 以当前工作树源码（tsx）运行；真实 solver worker
  （`SKETCH_V2_SOLVER_MODE=worker`）、`SKETCH_V2_OUTPUT_MODE=enforce`、
  `SKETCH_V2_OUTPUT_RPC=on`、1.0.5 record、命名 v2；脚本仅追加 test-only
  `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`。
- 新脚本 `run-c3-v2-hv-dimension-real-stack.mts`：**28/28 checks pass**。
  - design：4 条共享顶点 line、**0 个 point 实体**、7 个约束；两个 dimension
    的 subfamily 仅 `horizontal` + `vertical` 且 `driving=true`（无
    point/coincident 绕行）；
  - authored L1 端点 **9.92**（设计未被回写）；
  - `getSketchV2Output`：`solveStatus=solved`、`outputEligible=true`、
    `regions=1`、1 outer loop + 4 line tokens、**area=100**、
    `solvedHash=sketch-solved-v1:01aa064360254b07`、
    `regionId=lbid_e919f97bbe4d0b3200187a1bdab7f929`；
  - 输出记录中 L1 solved 端点 x=**10**、角点 B=(10, 0)；
    authored vs solved 差 **0.08 mm ≫ 1e-7**；
  - 拉伸 distance=5：**volume=499.99999999999994 ≈ 500 mm³**；feature tree
    含且仅含 1 个 extrude。
- 证据 JSON（本机 TEMP，未入库）：
  `%TEMP%/c3-v2-hv-dimension-20261210/evidence/c3-v2-hv-dimension-real-stack.json`
- 栈已 `stack.mjs stop`（`compose down -v`，无残留 canary 容器/卷）。

### 4.3 既有真栈回归（同一隔离栈，重跑）

- `run-c3-v2-extrude-real-stack.mts`：**70 checks / 0 failures**
  （固定矩形 500、圆 throughAll 减体积、under-constraint 拒收、
  updateParams/冷开、regionRefs 等）。
- `run-c3-v2-hole-real-stack.mts`：**45 checks / 0 failures**（板 + 三孔）。
- `run-c3-v2-solved-profile-real-stack.mts`（缺陷 C）：**27/27 checks pass**
  （volume=499.99999999999994，delta=0.08），确认本改动未回归缺陷 C 修复。

## 5. 仍开放 / 风险

1. **退化初值**：若尺寸化的轴上两点初值恰好相等（如 horizontal 的 dx=0），
   无符号点距方程在初值处梯度为零，libslvs 可能不收敛并报 failed/conflicting
   （诚实失败，不产出假解）。Onshape 的“拖过零翻转”行为未采集、不宣称；
   本轮未构造该退化用例。
2. **failed 状态**：h/v 的映射级拒绝与 under/over 已覆盖；求解器
   “didnt-converge” 路径由既有 dispatcher 结果映射测试覆盖，未用 h/v 专门触发。
3. **Web UI 路径重跑由主会话执行**：本修复在 solver/RPC 层；`Sketch.Dimension`
   的 UI 复现用例（缺陷 A 修复后）应重跑并给出 500 / 484.2920369… 证据。
   本轮未改 web，不宣称 UI 全链完成。
4. **容量**：每个 h/v 尺寸在 legacy 请求中展开为 1 个派生点 + 3 行；仍在既有
   句柄上限（2^14−1）与队列/超时机制内，未新增配额或预算声明。
5. **默认 off 不变**：`SKETCH_V2_SOLVER_MODE` 默认 off；隔离栈 h/v 证据是
   test-only，不构成产品启用；无 capability/descriptor/CCB 变化。
6. 未覆盖：h/v 尺寸的 drag/preview 模式（port 仍拒绝 draggedSet）、
   expression/负名义值（shared 契约不给）、UI 标注/编辑交互；
   v2 全量/1:1 与 Hole 全变体仍未完成。
7. 无 commit/push/publish；无 Gate/Stage/release 变化。
