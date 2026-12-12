# SolverCore 接口冻结提案

> **状态：Owner Approved / 未实现（原文 Proposed；2026-12-12 Owner 批准）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> 原文（Proposed）声明保留：本文提出 X-006 / NS-001..NS-012 的冻结对象、
> 版本语义、op/握手/能力规则与 G1/G2 前置条件，供 CCB/ARB 评审。**当前没有
> 任何 SolverCore 接口被冻结**；本文中的类型、错误码、错误码词表、op id
> 规则、版本号、握手基线、capability bits 均为**草案**，最终以 CCB/ARB 决定
> 记录与冻结 manifest 为准。Owner 批准只覆盖提案文档/方向，**不是接口冻结**。
>
> **Gate 基线（精确，2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本
> full=0；v1 仍是产品默认写路径。** 本文不改变上述任何结论。
>
> 关联：`ADR-SOLVERCORE-2026-12-12.md`（Owner Approved / 未实现；原文
> Draft/Proposed）、
> `2026-12-11-p03-n-solver-plan.md`、WBS NS-001..NS-012、
> `2026-12-11-p01-x-interface-plan.md`（X-006：G1 v0 / G2 v1）、
> `ADR-G2-06`（Proposed）、`ADR-MAP-05`/`ADR-MAP-12`（Draft）、
> `INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md` X-08、P0-08/P0-09。

---

## 1. 目的与不冻结声明

1. 为 SolverCore 建立可评审的**冻结候选面**：公共 C ABI、2D/3D 域头、op 协议、
   版本域、握手、capability、错误码、DOF/冗余/冲突/确定性、语料、交付与
   自研差分。
2. 明确 **append-only、typed、fail-closed** 的变更规则，防止“先实现再补契约”
   或“TS 基线冒充 native 版本”。
3. 明确 **G1 v0 / G2 v1** 的前置条件与待 CCB/ARB 问题。
4. **本文不冻结任何接口**；不 bump 任何版本；不创建 freeze manifest；不修改
   `contract-freeze.json`/`modeling-contract-freeze.json`/`contract-bundle.json`；
   不登记 CCB/ARB；不改变 Gate/Stage/Release。

---

## 2. 冻结对象与当前状态

| 冻结点（候选） | 内容 | 当前状态 | 提议冻结点 | Owner（提议） | 变更流程 | 证据（计划，未执行） |
|---|---|---|---|---|---|---|
| SF-01 `ConstraintSolver.h` | 通用 C ABI：生命周期/solve/analyze/version/capabilities/cancel/budget | **不存在** | G1 v0 / G2 v1 | N4 + A0 | ADR + CCB/ARB + bump + 下游回归 | 头文件/ABI/ctest；负例 |
| SF-02 `SketchSolver.h` | 2D 实体/约束/尺寸/组/参数/结果/诊断 | **不存在** | G1 v0 / G2 v1 | N4 + 2D backend owner | 同上 | 2D conformance |
| SF-03 `MateSolver.h` | 3D 刚体/标记/关节/Mate/grounded/变换/结果 | **不存在** | G1 v0 / G2 v1 | N4 + 3D backend | 同上 | 3D conformance |
| SF-04 op 协议 | op id 表、请求/响应类型、append-only、未知 op fail-closed | **不存在** | G1 v0 / G2 v1 | N4 | op 表变更 = 版本 bump + CCB/ARB | 协议/生成物/握手测试 |
| SF-05 版本/握手 | `solverInterfaceVersion`/`solverOpCount`/`backendId`/digest、exact-match | **不存在** | G1 v0 / G2 v1 | N4 + A0 | 基线变更须 ADR + native ctest + 下游回归 | 握手测试；真实 addon |
| SF-06 capability | capability bits 与 required/optional 语义 | **不存在** | G1 v0 / G2 v1 | N4 | 新增能力 additive；移除/改义 = major | capability 负例 |
| SF-07 错误码/状态 | 稳定错误码、状态机、诊断结构 | **不存在** | G1 v0 / G2 v1 | N4 + B1 | 词表变更须 CCB；不得复用/改义 | 错误码单测/负例 |
| SF-08 DOF/冗余/冲突 | DOF 语义、冗余/冲突定义、诊断排序 | **不存在** | G1 v0 / G2 v1 | N4 + Q1 | 语义变更须 ADR/CCB | 语料/差分 |
| SF-09 确定性 | 初值/顺序/容差/seed/多解策略 | **不存在** | G1 v0 / G2 v1 | N4 + Q1 | 策略变更须 CCB | 确定性语料 |
| SF-10 后端适配器 ABI | core↔backend 的内部/plugin ABI（若动态） | **不存在** | G1 v0 / G2 v1 | N4 | ABI 版本化；未知 ABI 拒绝 | adapter conformance |
| SF-11 2D 语料 NS-007 | 约束/尺寸/表达式/DOF/冗余/冲突/退化/确定/性能 | **不存在** | G1 v0 / G2 v1 | Q1 + N4 | 语料版本化；不得静默改断言 | E1/E2 报告 |
| SF-12 3D 语料 NS-008 | 10 Mate/4 Relations/连接器/grounded/收敛/多解/闭环/性能 | **不存在** | G1 v0 / G2 v1 | Q1 + N4 | 同上 | E1/E2 报告 |
| SF-13 交付 NS-009 | 版本/op count/backend/digest/provenance/SBOM | **不存在** | G1 v0 / G2 v1 | N4 + A0 | 交付清单变更须 ARB/Release | artifact-mode |
| SF-14 自研一致性 NS-010/011/012 | 同接口、差分、替换标准 | **不存在** | G2+（不阻塞过渡后端） | N4 | 替换须差分/性能/CCB | 差分报告 |
| SF-15 消费面（backend） | B-002/B-003/B-141/B-151b 的接口引用 | **不存在** | 随 SF-01..07 | B1/B3/B4 | 版本门/握手/回滚 | E2 真栈 |

> “G1 v0 / G2 v1”沿用 `2026-12-11-p01-x-interface-plan.md` 的 X-006 冻结点：
> G1 下游可开工的接口 v0；G2 接口 v1 冻结。**当前 G1 formal 仍 0/15、
> G2 未冻结**，本文不推进任何 Gate。

---

## 3. NS-001：接口提案（概念级，非最终 ABI）

### 3.1 公共 C ABI 规则

- 只暴露 C ABI；`structSize`/`apiVersion`/`error` 显式；不暴露 C++ 类型、
  STL、异常、引用/模板。
- 所有 handle 不透明、带代次/类型校验；不得跨会话/跨 owner thread 复用。
- API 不拥有文档/身份/undo；只接受纯数据输入并返回纯数据结果。
- 输入/输出必须可序列化；二进制 wire 只是实现细节，语义以版本化结构为准。
- 失败返回稳定错误码；不得返回“部分成功 + 不可见失败”。
- 版本/能力查询可独立于 solve 调用；取消/预算为可选能力，缺失即声明缺失。

### 3.2 通用操作（`ConstraintSolver.h`）

| 操作 | 输入 | 输出 | 备注 |
|---|---|---|---|
| `create/destroy` | 配置/backend 选择/预算 | handle/错误 | 不启动求解 |
| `version` | — | API/backend/op/能力 | 握手用 |
| `capabilities` | — | capability bits | 请求所需能力 |
| `analyze` | 问题/选项 | DOF/冗余/冲突/诊断 | 不求解 |
| `solve` | 问题/选项/预算 | 状态/解/DOF/诊断/迭代/残差 | 唯一求解入口 |
| `cancel` | handle/原因 | 回执 | 仅声明支持时可用 |
| `set_budget` | 迭代/时间/内存上界 | 回执 | 不承诺进程内硬超时 |

### 3.3 2D 域（`SketchSolver.h`）

- 实体：点、线、圆、圆弧、椭圆、样条、构造线；可扩展但 append-only。
- 约束：重合、水平、垂直、平行、相切、同心、等长、对称、固定、点在线上、
  中点、角度、距离、半径、直径、驱动/从动、表达式；内部约束（如槽宽构造）
  必须可归因、可诊断，不得泄漏为业务层第二语义。
- 尺寸/参数：显式 nominal/单位/公差/表达式引用；驱动与从动区分。
- 组/参数：变量/参数表引用、固定/自由、初值。
- 结果：solved 状态、残余 DOF、冗余/冲突、退化/奇异、迭代/残差、
  诊断（实体/约束 id 可归因）。
- 区域/轮廓：SolverCore 只做求解后处理输入/输出形状；Region 身份/端口/
  持久化在 backend/shared（B-142a），不得在 solver 内持久化 RegionId。

### 3.4 3D 域（`MateSolver.h`）

- 刚体/实例：body/instance 引用、标记（marker/connector）、初始变换、
  grounded 集合。
- 10 类 Mate：Fastened、Revolute、Slider、Planar、Cylindrical、Pin Slot、
  Ball、Parallel、Tangent、Width；名称以 C-002/Onshape Help 为准。
- Relations（不是 Mate）：Gear、Rack and Pinion、Screw、Linear。
- Fix 是装配局部状态，不是 Mate；不得作为 Mate 类型进入 wire。
- 结果：状态、残余 DOF（按 `(1 + bodies) * 6` 口径与 grounded 修正）、
  冗余/冲突、收敛/迭代/残差、多解/失败回滚诊断；具体公式/口径由 NS-008
  语料与 CCB 收口。
- SolverCore 不做 occurrence 树/BOM/干涉/持久化；这些在 backend/platform。

---

## 4. NS-002：op 协议、版本、gate 与握手

### 4.1 append-only op 规则

1. op id 一经分配永不复用、不重排、不改语义；删除的 op 保留为保留位。
2. 新 op 只能追加；新字段只做 additive（`structSize`/`optional`/保留位）。
3. 未知 op id/未知字段/未知能力/未知高版本：fail-closed，零求解调用。
4. 不得以“后端换了”“op 表重新生成”为由重编号；不得静默把旧 op 映射到新义。
5. op 表变更必须：版本 bump + 文档/生成物 + ctest/conformance + 下游回归。
6. 2D/3D 是否共用一套 op id 空间由 CCB/ARB 决定；无论哪种，id 只追加。

### 4.2 版本域（不得互相代理）

| 版本域 | 含义 | 变更规则 |
|---|---|---|
| `solverInterfaceVersion` | 公共 C ABI 版本（同 major/minor 兼容规则待定） | 任何 ABI 变化 bump；major = breaking |
| `solverOpCount` | 已登记 op 数量（exact-match 握手） | append-only；增加 = minor；不得回退/重排 |
| `backendPluginAbiVersion` | core↔backend plugin ABI（如有动态后端） | 独立 bump；未知 ABI 拒绝 |
| `backendId/backendVersion` | 具体后端实现标识/版本 | 与接口版本分离；写入 envelope/交付清单 |
| `solverNeutralIrVersion` | shared/backend 的 solver-neutral IR 版本 | 由 shared 契约/CCB 管理；不冒充 native 版本 |
| `corpusVersion` | NS-007/NS-008 语料版本 | 语料变更须版本化；不得静默改断言 |
| `deliveryDigest` | native 交付物 digest/provenance | 与 addon 产物绑定；缺失即不可消费 |

**规则**：`contract-freeze` 的 shared 版本、BRep 的 `interfaceVersion 2/39`、
SolverCore 的接口/op 基线是不同的域；不得把一个域的数字写成另一个域的
证据，也不得用 TS 生成物冒充 native 运行时版本。

### 4.3 运行时握手

- 首次求解/分析前：加载 addon → 查询 `version()`/`capabilities()` →
  校验 `solverInterfaceVersion` + `solverOpCount` + `backendId` + digest。
- 默认 **exact-match**（与 BRep 运行时握手同一思路）；是否允许向后兼容
  区间由 CCB/ARB 决定，但不得无声明地放宽。
- 失败码：`solver/version-mismatch`、`solver/op-unknown`、
  `solver/capability-unsupported`、`solver/backend-unavailable`、
  `solver/provenance-mismatch`；失败零 native op。
- 握手结果可缓存但必须带进程/交付物身份；重启/替换产物后重新握手。

### 4.4 gate 模式

- 提议 `SOLVERCORE_MODE=off|shadow|enforce`（**命名/键名待 CCB，不得在代码中
  先落为已冻结事实**）：
  - `off`：不加载/不调用 SolverCore；既有 v1 路径不变；零行为变化。
  - `shadow`：可计算/可记录差异，但不改变产品结果、不写 solved cache、
    不进入产品事务。
  - `enforce`：使用 SolverCore 结果；需独立产品启用决策与 HITL。
- 非法值在构造期 fail-closed；`shadow` 不得被写成产品可用。
- 默认 `off`；任何默认翻转须独立 CCB/ARB/Gate/证据，不能用“已实现默认 off”
  推导“产品可用”。

### 4.5 capability 语义

- capability bits 由 backend 声明、core 校验；请求标记 required 的能力缺失即
  fail-closed，optional 缺失可降级但必须在结果/诊断中声明。
- 能力至少覆盖：2D 实体/约束族、表达式、区域后处理输入；3D Mate 族/
  Relations/grounded/多解诊断；取消/预算/分析；确定性模式。
- 不得用“能力位全 1”冒充实现；不得静默切到另一后端满足能力。

### 4.6 fail-closed 矩阵（草案）

| 场景 | 行为 |
|---|---|
| 未握手/握手失败 | 拒绝调用；零 native op |
| 未知 op/字段/版本 | 拒绝；稳定码；零写 |
| required capability 缺失 | 拒绝；不降级 |
| 非法输入/non-finite/退化 | 结构化错误；零写 |
| under/over/inconsistent | 返回对应状态 + 诊断；不是“成功” |
| 超时/取消/崩溃 | 结构化回执；无半提交；可重试策略显式 |
| 后端不可用 | `solver/backend-unavailable`；不伪造结果 |
| solved cache stale/未知版本 | 强制重解或 fail-closed；不复用旧解 |

---

## 5. 类型、错误码、DOF、冗余/冲突与确定性

> 以下均为**提议词表/语义**，不是冻结契约；最终以 CCB/ARB 记录为准。

### 5.1 结果状态

| 状态 | 含义 | 是否成功 |
|---|---|---|
| `solved` | 满足约束且 DOF 符合预期 | 是 |
| `under_constrained` | 约束不足（仍有 DOF） | 是（带诊断） |
| `over_constrained` | 约束过度（冗余/冲突需诊断） | 否/条件 |
| `inconsistent` | 无解/冲突 | 否 |
| `failed` | 数值/内部失败 | 否 |
| `cancelled` | 用户/预算取消 | 否 |

- `under_constrained` 不是失败，但必须返回残余 DOF 与自由实体诊断；
  `over_constrained` 必须区分“冗余但一致”与“冲突/无解”。
- 不得用 `solved` 掩盖 conflict；不得用 `ok:true` + 空诊断冒充成功。

### 5.2 错误码（提议词表）

| 码（提议） | 含义 |
|---|---|
| `solver/invalid-argument` | 空/非法/越界参数 |
| `solver/unsupported-entity` | 实体类型不支持 |
| `solver/unsupported-constraint` | 约束类型不支持 |
| `solver/capability-unsupported` | required capability 缺失 |
| `solver/version-mismatch` | 接口/op/digest 不匹配 |
| `solver/op-unknown` | 未知 op |
| `solver/backend-unavailable` | 后端不可用/未加载 |
| `solver/provenance-mismatch` | 交付物 digest/provenance 不匹配 |
| `solver/non-finite` | NaN/Inf/非法数值 |
| `solver/singular` | 奇异/不可解 |
| `solver/degenerate` | 退化几何 |
| `solver/over-constrained` | 过度约束（带冗余/冲突子码） |
| `solver/inconsistent` | 无解/冲突 |
| `solver/conflict` | 冲突集诊断（可作为子码） |
| `solver/redundant` | 冗余诊断（可作为子码） |
| `solver/timeout` | 预算超时 |
| `solver/cancelled` | 取消 |
| `solver/internal-error` | 内部错误 |

- 词表命名空间 `solver/*` 为提议；不得与既有 RPC/领域码冲突；最终由 CCB
  冻结。错误码只追加、不改义；不得把 UI 文案当错误码。

### 5.3 DOF 语义

- DOF = 约束求解后剩余的独立标量自由度；必须显式说明是否包含 grounded/
  fixed 修正、是否按实体/组分解。
- 2D：按草图实体/参数计算；固定/驱动尺寸计入约束；欠约束返回可归因的
  自由实体/方向。
- 3D：按装配刚体口径（例如 `(1 + bodies) * 6` 与 grounded 修正）计算；
  具体公式/命名由 NS-008/CCB 收口，不得在文档间各写一套。
- DOF 不是“约束数差”或“变量数减方程数”的近似；冗余/冲突不得用 DOF
  掩盖。

### 5.4 冗余与冲突

- **冗余**：约束组线性/结构相关但一致；可移除而不改变解空间。
- **冲突**：约束组不一致/无解；必须返回最小或可解释的冲突集（或声明为
  近似集并给稳定诊断）。
- 冗余/冲突诊断必须：稳定排序、可归因到约束/实体 id、可复现；不得只返回
  计数而无 id。
- 多解时：返回所选解 + 多解诊断（是否多解/离散/连续），不得静默选一个
  当唯一解。

### 5.5 确定性

- 相同 canonical 输入 + 相同 backend/version/tolerance/seed + 相同顺序，
  必须产生相同状态/DOF/诊断排序，并在文档化浮点容差内产生相同解。
- 初值、实体/约束顺序、tie-break、多解选择策略必须显式；不得依赖哈希/
  指针/线程调度顺序。
- 诊断排序以稳定 id/类别/序号为键；不得用不确定的 map 迭代顺序。
- 建议返回 `solveDigest`（对 canonical 结果/诊断的摘要）用于差分；是否
  进入冻结面由 CCB 决定。

---

## 6. 后端 NS-003..NS-006（适配器边界）

| 任务 | 维度 | 后端 | 许可（技术参考） | 适配器要求 | 不宣称 |
|---|---|---|---|---|---|
| NS-003 | 2D | SolveSpace/libslvs | GPL-3.0-only | 现有集成收敛到 SolverCore；纯云 SaaS；隔离/worker；不新增依赖 | 不宣称 on-prem 可用/许可已清 |
| NS-004 | 2D | PlaneGCS | LGPL-2.1-or-later | 新 adapter；实体/约束语义与 solver-neutral IR 1:1 映射；DogLeg/LM/BFGS/SQP 策略显式 | 不宣称已选为唯一主后端 |
| NS-005 | 3D | OndselSolver | LGPL-2.1 | ASMT 关节/grounded/DOF/冗余映射；初值/收敛/多解策略；已知 180° flip/闭环/性能风险登记 | 不宣称大装配已达标 |
| NS-006 | 3D | Ansatz | MIT（待 Legal） | Wasm/JS 候选 adapter/PoC；DIAG/DOF/残差映射；性能/稳定性评估 | 不宣称已采用/可分发 |

- 所有 adapter 只依赖 SF-01..04；不得把后端类型泄漏到 shared/backend。
- 每个 adapter 必须有 conformance（NS-007/008）+ 失败负例 + 确定性证据。
- 主后端选择由 benchmark/稳定性/功能覆盖/Legal 决定；未定前不得把任一
  后端写成产品默认。

---

## 7. 语料与 benchmark（NS-007/NS-008）

- **NS-007（2D）**：实体/约束/尺寸/表达式；DOF/冗余/冲突/冲突集；退化/奇异；
  确定性；规模/迭代/时间/内存；驱动/从动；区域后处理输入。
- **NS-008（3D）**：10 类 Mate + 4 类 Relations；连接器/grounded；收敛/迭代/
  残差；多解/闭环/失败回滚；装配规模/性能；与 FreeCAD/OndselSolver 参考
  用例对照（作为参考，不冒充已对齐）。
- 语料来源：Q-002/Q-003；语料 versioned，断言不可静默放宽；失败 ID 必须
  可归因（参照 ADR-G2-06 的 failed-ID 归因原则）。
- benchmark 门槛/指标由 P-16/CCB 定；本文不填数字、不宣称达标。

---

## 8. 交付 NS-009

- 交付清单：`solverInterfaceVersion`、`solverOpCount`、`backendId`/
  `backendVersion`、`deliveryDigest`、provenance、SBOM/许可清单、ctest/
  conformance 结果、构建 commit。
- 单一 canonical native；不得多份 native 并行（P0-08）。
- backend 消费前必须握手 + 交付物校验；不得以源码树/开发 overlay 冒充交付。
- artifact-mode 冒烟（E2）；发布产物与托管 native CI 为后续门。
- GPL/LGPL 产物不得静默进入 on-prem/客户侧；release/on-prem 另行 Legal。

---

## 9. 自研与差分（NS-010/NS-011/NS-012）

- NS-010/NS-011：自研 2D/3D 求解器在**同一 SolverCore 接口**下实现；
  不改变 SF-01..05；后端替换不改变上层契约。
- NS-012：开源 vs 自研差分，比较状态/DOF/冗余/冲突/解/迭代/时间/内存；
  差异必须可解释/可接受，未达标不得替换。
- 自研/差分**不阻塞**过渡后端（NS-003..006）；但自研替换默认路径须单独
  HITL/CCB/Gate，不能以“接口相同”直接切默认。
- clean-room/参考边界：以开源为参考/基准不等于派生；许可与 provenance 由
  Legal 评审，本文不作结论。

---

## 10. 与 B-002/B-003/P-05/P-06/P-14 的消费关系

| 消费者 | 任务 | 依赖的 SolverCore 面 | 允许的结论 | 不允许的结论 |
|---|---|---|---|---|
| B-C5 / P-05（B3） | **B-002** SolverCore 2D 接口集成 smoke | NS-001/NS-002；后续 B-141 依赖 NS-003/NS-004/NS-007 | 可调用/可诊断/失败零写 | 不宣称草图 2D 已产品化/已替换 |
| B-C6 / P-06（B4） | **B-003** SolverCore 3D 接口集成 smoke | NS-001/NS-002；后续 B-151b 依赖 NS-005/NS-006/NS-008 | 可调用/可诊断/失败零写 | 不宣称 Mate/装配已产品化 |
| P-05 草图链 | B-141/B-142/B-142a | NS-001 + NS-002 + NS-003 + NS-004 + NS-007 | 2D 求解/DOF/诊断/区域输入 | 不得把 3D NS 混入 2D 链 |
| P-06 装配链 | B-150/B-151/B-151b | NS-001 + NS-002 + NS-005 + NS-006 + NS-008 | 3D Mate/Relations/DOF/收敛 | 不得用 2D 草图 solver 充当 Mate solver |
| P-14 C-002 | B-151b/B-151c、B-152/153/154 | B-151b 依赖 NS-001/002/005/006/008；B-151c 诊断 | 10 Mate/4 Relations 映射；DOF/冗余/冲突 | Fix 不是 Mate；Relations 不属于 10 类 Mate |
| 交付 | NS-009 | 版本/op/backend/digest/provenance | backend 可消费；握手/失败零调用 | 不得用未交付/未握手二进制宣称可用 |
| 自研 | NS-010/011/012 | 同 SF-01..05 | 差分/替换候选 | 不阻塞过渡后端；不自动切默认 |

**关键边界**：

- B-002/B-003 只是 **smoke**，不是 2D/3D 求解能力的完整验收，也不是
  P-05/P-06 域验收的替代。
- P-05/P-06 的草图/装配域验收仍需各自 AIRR/E2/E3；SolverCore 通过只代表
  接口可调用与诊断可用。
- P-14 的 Mate 映射必须以 C-002/Onshape Help 为准；不得从 SolverCore 反推
  产品 Mate 语义。
- B-141/B-151b 的 backend 只依赖 solver-neutral IR 与 SolverCore 握手；
  backend 不得直接链接 PlaneGCS/OndselSolver。
- 任何消费面在 SF-01..07 未冻结、未交付、未握手前不得开工/宣称。

---

## 11. 冻结门前置（G1 v0 / G2 v1）

> 本节只列前置条件；**当前 G1 formal 0/15、G2 未冻结**，本文不推进 Gate。

### 11.1 G1 v0 前置（下游可开工）

1. **ADR**：`ADR-SOLVERCORE` 进入 ARB 评审；与 `ADR-G2-06` 的合并/取代关系
   有结论；P0-09 例外/范围登记（如需要）。
2. **AIRR**：NS-001/NS-002 的 AIRR（接口/协议/复用矩阵/跨仓/回滚/证据计划）
   批准；未批准不得编码（P0-04）。
3. **接口 v0**：SF-01..07 头文件/op 表/版本/握手/错误码/能力草案评审通过；
   无“先实现再补”。
4. **复用矩阵**：iTwin/native/BRepCore/共享 IR/参考实现逐项核对；不得已有
   标准 API 时自造同类。
5. **跨仓影响**：shared/backend/native/editor 的版本/配对/回滚/许可影响明确。
6. **测试计划**：NS-007/008 语料与 E1/E2 计划；P-12 证据 schema/独立 runner。
7. **X-006 登记**：X-006 G1 v0 范围、owner、例外与 downstream 解冻条件明确。
8. **不改变产品默认**：v1 仍默认；SolverCore 默认 off；无 UI/产品入口。

### 11.2 G2 v1 前置（接口冻结）

1. **CCB/ARB 签字**；SF-01..15 的冻结记录；版本/op 基线/握手 exact-match
   基线登记。
2. **错误码/DOF/冗余/冲突/确定性词表冻结**；不得留“文档间各写一套”。
3. **E1+E2 证据**：ctest/conformance + 真实后端；失败/超时/取消/崩溃回执；
   确定性/差分。
4. **交付/provenance**：NS-009 交付清单、digest、SBOM/许可、artifact-mode
   冒烟；单一 canonical native。
5. **许可结论**：release/on-prem 的 GPL/LGPL/SBOM/源 offer 姿态；D10 不再
   作为唯一依据；Legal/Release 签字。
6. **迁移/回滚**：solved cache envelope、开关回退、旧路径保留、旧 fixture；
   无迁移不得宣称切换。
7. **下游回归**：B-002/B-003 smoke；P-05/P-06 集成计划；无真栈未完成项
   必须显式 known-red。
8. **G2 契约冻结 ≠ release/产品启用**：能力账本、Gate、Stage 不因 G2 自动
   变化。

---

## 12. 待 CCB/ARB 的问题

1. SolverCore 是否作为 P0 冻结接口（与 X-002 native 同级），还是 P1？
2. 与 `ADR-G2-06` 合并/取代/并行；命名 `ConstraintSolve/` vs `SolverCore/`。
3. 2D/3D 是否共用 op id 空间；op id 分配权威（N4/A0？）。
4. `solverInterfaceVersion` 兼容规则：exact-match vs 同 major/backend ≥
   frontend；是否允许区间。
5. capability bits 语义与 required/optional；未知能力是 fail-closed 还是
   可忽略（提议 fail-closed）。
6. 错误码词表/命名空间 `solver/*` 是否与既有 RPC/领域码冲突；谁维护。
7. DOF 3D 公式（`(1+bodies)*6` + grounded 修正）与 2D DOF 口径的 canonical
   定义。
8. 冗余 vs 冲突的最小集/近似集定义；诊断排序/摘要是否进入冻结面。
9. 确定性/multi-solution 策略；`solveDigest` 是否冻结。
10. 后端主选择：PlaneGCS vs SolveSpace/libslvs；OndselSolver vs Ansatz；
    商业兜底触发条件。
11. 许可：release/on-prem 的 GPL/LGPL 分发、LGPL 链接义务、Ansatz Wasm
    分发；D10 的失效时点。
12. 执行模型：in-process owner thread vs 独立 worker；libslvs 永久隔离；
    取消/超时/重启。
13. 构建/交付与 BRepCore 的共享程度；交付 manifest 是否合并。
14. solved cache 迁移是否在本阶段；envelope 字段/旧 fixture/回滚。
15. B-002/B-003 smoke 的最低证据级（E1+E2）与“可调用/诊断”的验收边界。
16. 自研（NS-010/011）替换标准/时间表；与“玄机约束求解器”命名承接。

---

## 13. 不宣称

- 本文在 2026-12-12 前为 Proposed；Owner 已于 2026-12-12 批准本提案文档
  （Owner Approved / 未实现）。Owner 批准不是接口冻结、不是 CCB/ARB 批准、
  不是 ADR 批准、不是实现授权、不是许可结论、不是 release/产品启用。
- 不宣称 SolverCore 已存在/已实现/可调用/已握手/已交付；不宣称任何
  NS-001..NS-012 已完成。
- 不宣称任何后端已选型、已达标、已可分发或已满足 on-prem；D10 不改变
  P0-09/X-08。
- 不宣称 B-002/B-003/P-05/P-06/P-14 的域验收已完成；smoke 不等于域能力。
- 不宣称任何测试/ctest/conformance/benchmark/真栈/发布结果；本文未运行
  任何命令。
- 不宣称 Gate/Stage/Release/能力账本/v1 产品默认变化；Gate 仍为
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；full=0；v1 仍是产品默认写路径**。
- 本文未修改产品代码/契约/测试/冻结记录；未 commit/push。

---

## 14. 依据

- `docs/architecture/ADR-SOLVERCORE-2026-12-12.md`（Draft/Proposed）
- `docs/superpowers/specs/2026-12-11-p03-n-solver-plan.md`
- `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md`（X-006）
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（附录 B：NS-001..012）
- `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`（B-002/B-141）
- `docs/superpowers/specs/2026-12-11-p06-b-assembly-plan.md`（B-003/B-151b）
- `docs/superpowers/specs/2026-12-11-p14-c002-fine-task-plan.md`（B-151b/B-151c、Mate 映射）
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E1+E2、证据 schema）
- `docs/superpowers/specs/2026-12-11-project-replan-design.md`（§3.11/附录 D、D9/D10）
- `docs/architecture/ADR-G2-06-native-constraint-solver.md`（Proposed）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/EXCEPTIONS.md`（X-08）
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`、`docs/architecture/G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`（如有）

*本文状态：Owner Approved / 未实现（原文 Proposed）；未冻结、未实现；
CCB/ARB 独立会签仍待；Gate 不变。*
