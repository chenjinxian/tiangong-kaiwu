# SKETCH-SOLVER-PORT-DESIGN：v2 草图求解器生产 Port 适配器设计（DRAFT）

> **状态：DRAFT / Owner pending（2026-12-08）。**
> 本文不是 AIRR、不是 ADR、不是接口/格式/schema 冻结、不是实现计划批准、不是产品授权，
> 也不是发布或 Gate 证据。本文不宣称任何实现、测试、性能、许可或 Gate/Stage 结论。
> 任何开工仍须按 P0-04 完成对应 AIRR/ADR、接口冻结、配对发布与测试；本 DRAFT 不预先批准
> 任何选项或数值。
>
> 日期：2026-12-08
> 范围：v2 草图域（`SketchDefinitionV2` + `SolverNeutralSketchIR` + `SketchSolveResult`）
> 的生产求解器 Port 适配器设计：port 契约、执行拓扑、确定性与容差、拖动/提交/验收语义、
> 失败语义、许可与安全、性能与证据计划、选项与开放决策。
>
> 依据（均为公开、只读；不写私有路径/源码/密钥/native 构建证据）：
> - `ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（Owner approved 2026-12-05）
> - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`（Owner approved 2026-12-06；
>   文件名中的 `-DRAFT` 是历史标识）
> - `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（**Proposed for ARB；Owner approved
>   direction 2026-12-07；unfrozen/unimplemented；私有原型不得产品化**）
> - `SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`（DRAFT；已红队）
> - `AG1-OWNER-DECISIONS-2026-12-07.md` §1（S-03 求解事务边界、S-08 首切片实体范围）
>   与 §7（D-2026-12-08-01 同步 `getSketch` 输出门）
> - `AG1-DRAFT-REDTEAM-2026-12-07.md`（C05/C06/C08/H01/H02 等）与
>   `ADR-MAP-17-21-REDTEAM-2026-12-07.md`（RT-02..RT-05、RT-15/RT-16 等）
> - 公开 shared 契约：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`
>   （`SolverNeutralSketchIR`、`parseSolverNeutralSketchIR`、`SketchSolveResult`、
>   `createSketchSolveResult`、`validateSketchSolveResult`、`SketchOutput`）
> - `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`（PB-SK-01..05；绝对数值 Pending）
> - `ADR-G2-06-native-constraint-solver.md`、`ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`、
>   `EXCEPTIONS.md` X-08、`N7-GPL-INTERNAL-USE-POSITION-2026-12.md`（slvs GPL/SaaS-only）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release。**
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
>
> 公共仓边界：本文只使用公开、脱敏的类别级事实；不包含私有源码路径、密钥、客户数据、
> native 构建证据或私有仓符号级“已实现”声明。私有求解器/worker 只按类别引用。

---

## 0. 摘要与建议（结论先行）

### 0.1 本文回答的问题

在以下前提下，v2 草图求解器的**生产 port 适配器**应当如何定义与运行：

1. 设计事实已经是 `SketchDefinitionV2`，求解输入已经是 shared
   `SolverNeutralSketchIR`，求解结果已经是 shared `SketchSolveResult`；
2. Owner S-03 已定：**事务外以 draftKey 求解，事务内只 reparse/身份/一致性写**；
3. 生产 v2 solver worker、solve receipt、`SketchOutput` 与下游消费**均未实现**
   （ADR-MAP-21 §6/§8）；
4. libslvs 只为 GPL-3.0-only、仅纯云 SaaS 专用 worker（X-08）；
5. 拖动/accept-as-driven/推断受 X-05、FeatureOp envelope 与 S-4/AT-12 门禁。

### 0.2 建议摘要

| # | 建议 | 依据 |
|---|---|---|
| R1 | **Port 采用“内部 solve envelope 包裹 shared IR”**：业务层只接触 shared `SolverNeutralSketchIR`/`SketchSolveResult`；envelope 只承载 base pins、mode、deadline、correlation、drag session 等传输语义，不引入第二套草图语义 DTO。 | ADR-MAP-05 §2.3；ADR-MAP-15 §6.1；ADR-MAP-21 D-21.5 |
| R2 | **求解在用户 EditTxn 之外执行**：MS 以 draftKey 物化候选设计 → strict parse → 构造 IR → port 求解 → 事务内 reparse/分配真实 ID/写。事务内不得调用 worker。 | Owner S-03；ADR-MAP-21 D-21.5；红队 H01 |
| R3 | **专用求解器 worker 进程（可小池）**：owner thread、每 worker 同时最多 1 个 in-flight、有界队列、watchdog、soft deadline、队列级取消、超时/故障 kill 进程、重启退避；不得在 MS 事件循环内同步求解，不得并入通用 GS kernel worker。 | ADR-MAP-05 §2.3；ADR-MAP-15 §6.2；ADR-G2-06 §2.3 |
| R4 | **确定性按“规范顺序 + 服务端派生 seed + 显式 solver 容差/迭代预算”定义**；结果必须通过 shared 信封校验（`validateSketchSolveResult`）与 `solvedHash` 重算；同一 worker artifact、同一机器、进程重启后要求 bit-identical 结果。跨平台/跨编译器只承诺容差内等价，不承诺 bitwise。 | ADR-MAP-05 §2.4；shared `sketch-ir.ts`；本文 §4/§8 |
| R5 | **失败/过约束零设计写；欠约束可保存设计但 `outputEligible=false`**；`ok:true` 只允许 `solved`；无有效结果不得被下游消费；不得把部分解/上一帧/legacy 解冒充 current。 | ADR-MAP-15 §6.3/§8.2/§8.3；ADR-MAP-21 D-21.5；Owner D-2026-12-08-01 |
| R6 | **拖动/accept-as-driven/推断在本设计只定义接缝，不启用产品能力**：X-05 关闭前 A8/A10 不得 PASS；拖动 commit 必须走可逆 op 或正式 HITL+审计；求解器永不自动翻转 `driving`；推断不在求解时发生。 | ADR-MAP-15 §5/§9/§10.2；ADR-MAP-21 §6 第 8 项；Owner S-08 |
| R7 | **libslvs 仅纯 SaaS 专用 worker；on-prem/客户端交付是红线**；当前含 GPL native addon 的公开产物仍为 stop-ship；本文不构成 Legal/SBOM 结论。 | X-08；ADR-G2-06 §2.5；N7 |
| R8 | **性能数值不做承诺**：只有“取消 ≤100 ms 且零半写”等 B0 硬不变量已获 Owner 部分批准；PB-SK-01..03 绝对数值、配额、机器、fixture、seed 仍 Pending，AT-12 记 Not Runnable/No Pass。 | D-I 2026-12-06 部分批准记录 |

### 0.3 一句话

**用一个求解器中立的内部 port envelope 包住 shared IR，在 EditTxn 之外用专用 worker 进程
求解，把结果作为派生 artifact 严格校验；设计写入仍由 MS 在事务内完成；拖动/验收/推断在
X-05、FeatureOp envelope 与配额批准前一律后置。**

---

## 1. 当前事实、证据边界与术语

### 1.1 公开仓可核验事实（本文的设计输入）

| # | 事实 | 公开位置/来源 | 对本设计的影响 |
|---|---|---|---|
| F1 | `SolverNeutralSketchIR`（`solver-neutral-sketch-ir-v1`）已存在严格 parser；必填 `sketchRevision/designHash/paramsVersion/plane/unitSystem/seed/tolerances/iterationBudget/entities/constraints/draggedSet`；`deadlineMs`/`initialParams`/`motionPolicy`/`modelingToleranceDigest` 可选。 | `sketch-ir.ts`（`SolverNeutralSketchIR`、`parseSolverNeutralSketchIR`） | Port 的语义输入只能用该类型；不得另造求解 DTO。 |
| F2 | IR parser 拒绝建模/内核 `Tolerance`、未限定 `tolerance` 字段、solved 表、kernel/worker handle、非有限数值；只接受 `solverLengthTolerance`/`solverAngleTolerance` 两个容差键。 | 同上 | “建模公差不是求解输入”由 parser 强制；port 不再重复定义容差族。 |
| F3 | `SketchSolveResult` 固定四态 `solved/underConstrained/overConstrained/failed`；`ok` 仅 `solved` 为 true；`validity.outputEligible` 由 status 矩阵推导；`solvedHash` 覆盖信封+solved 几何、不含 diagnostics；`validateSketchSolveResult` 重算并比对。 | 同上（`SKETCH_SOLVE_STATUSES`、`createSketchSolveResult`、`validateSketchSolveResult`、`computeSketchSolvedHash`） | Port 结果必须原样使用 shared 信封并通过校验；不得自造“conflict”第五态。 |
| F4 | 不存在 `conflict` status；冲突 = `overConstrained` + diagnostics/`conflictRank`；legacy `conflicting` 映射到 `overConstrained`；legacy `ok`+`dof>0` 必须映射为 `underConstrained`。 | ADR-MAP-15 §4.1/§8.2 | 失败分类必须按四态；本文的“conflicting”只作为 legacy 术语解释。 |
| F5 | ADR-MAP-05 已批准求解器执行边界：独立原生子系统、owner thread、有界队列、queued cancel + soft deadline；Slvs 仅专用 worker 进程；SLVS 常量/句柄/workplane/首点锚定/4-state 映射不得越过 backend。 | ADR-MAP-05 §2.3 | 拓扑与泄漏边界不是本设计新造，是已批准方向的实现化。 |
| F6 | ADR-MAP-15 已批准拖动会话协议：帧零写、warm start、旧帧丢弃、松开一次 FeatureOp/undo group；commit 后端重解、只写最小设计 delta；无 in-flight 硬取消承诺，只有协作式取消/队列级超时。 | ADR-MAP-15 §5 | 拖动/提交的语义直接沿用；本文只补 port 侧契约。 |
| F7 | Owner S-03（2026-12-07）选择 **A：事务外以 draftKey 求解，事务内只 reparse/校验/写**；Owner S-08 首切片实体为 point/line/circle/arc/fitSpline + 已批准约束/尺寸。 | `AG1-OWNER-DECISIONS-2026-12-07.md` §1 | 求解事务边界已定；port 不得在 txn 内调用。 |
| F8 | ADR-MAP-21 定义 `SketchDesignSolverPort` seam：输入 shared IR，输出 solve 结果字段；**没有生产 v2 solver worker 时默认 port=unavailable，写路径 fail-closed（`sketch/solver-unavailable`），测试使用确定性 double**；事务外 solve 使用占位 `lbid_` 身份，真实 ID 在事务内分配，receipt 绑定延后。 | ADR-MAP-21 D-21.5/§6/§8 | 本文的 port 必须支持“unavailable”并禁止把 legacy 同步求解器冒充 v2 生产。 |
| F9 | 两轮红队：H01（求解在事务内，`AG1-DRAFT-REDTEAM`）已由 Owner S-03 裁决；RT-02 单一 `CommandJournal`、RT-03 删除服务级 undo、RT-04 `sketch/output-unavailable` 下游硬门、RT-05 FNV/SHA-256 迁移哈希、RT-15 `designHash` validator 未收紧、RT-16 `SketchVertexRole` 顶层导出歧义（`ADR-MAP-17-21-REDTEAM`）。 | `AG1-DRAFT-REDTEAM-2026-12-07.md`；`ADR-MAP-17-21-REDTEAM-2026-12-07.md` | `journalSeq`、设计哈希与角色联合都存在公共前置门；port 不能假装它们已解决。 |
| F10 | shared `v2-fields.ts` 当前只把 `designHash` 校验为“非空字符串”；严格 `^sha256:[0-9a-f]{64}$` 尚未在公共 validator 交付。 | 红队 RT-15；ADR-MAP-15 §3.4；ADR-MAP-21 D-21.2 | Port/MS 必须自行严格校验；本文不宣称公共 validator 已修复。 |
| F11 | `SketchVertexRole` 在 shared 顶层解析到 identity 域旧联合，与 `sketch-ir.ts` 的严格角色联合不同；冻结前顶层导出不是 v2 角色契约。 | 红队 RT-16；ADR-MAP-21 §6.13 | Port 使用 `sketch-ir` 同形严格联合；公开 RPC 切片前必须裁决。 |
| F12 | D-I 预算：PB-SK-01 拖动帧 p95（S ≤16.7 ms，M ≤33.3 ms）、PB-SK-01b p99、PB-SK-02 首次/完整求解（S ≤500 ms，M ≤2 s）、PB-SK-03 外参投影 ≤100 ms、PB-SK-04 queued cancel ≤100 ms 且零半写（H）、PB-SK-05 每帧不得全表覆写（H）；**除已作为 B0 硬不变量批准的取消 ≤100 ms/零半写外，绝对数值均为候选；D-I 性能测量仍 not-run；AT-12 Not Runnable/No Pass**。 | `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md` §0/§5.2/§9 | 本文只引用预算编号与测量纪律，不产生性能结论。 |
| F13 | libslvs 为 GPL-3.0-only，仅纯云 SaaS；on-prem/客户端交付红线；当前含 GPL native addon 的公开产物仍为 stop-ship；Legal 未签。 | X-08；ADR-G2-06 §1/§2.5；N7 | 许可边界是硬约束；本文不构成合规意见。 |
| F14 | CommandJournal 是单一持久 journal/undo 权威（Owner RT-02）；公共产品尚无 Q-7/公共 RPC 可提供 `journalSeq`；同步 `getSketch` 在 v2 草图无有效 v2 `SketchOutput` 时必须 fail-closed。 | Owner D-2026-12-07-06；Owner D-2026-12-08-01；`AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`（类别级） | Port 的 `journalSeq` 只能作为可选外层 pin；缺失时必须显式标记“无 journal fencing”，不得合成序号。 |

### 1.2 私有/类别级事实与不可核验项

- 公开 ADR-MAP-05 §1.3 记录：Stage 0b 已存在 worker-backed 求解客户端 + solved-cache
  路径（类别级：进程隔离 worker、有界队列、solved-cache envelope），但**生产默认/
  containment 未关闭，legacy 同步 libslvs 路径并存**；**没有通用 in-flight cancel**，
  只有队列级取消/超时。本文只按该类别级事实设计，不引用私有实现符号、路径或测试数字。
- “生产 v2 solver worker”不存在（ADR-MAP-21 §6/§8）；本文不把 legacy 同步求解器、
  worker-backed 旧路径或测试 double 当成 v2 生产能力。
- 私有 backend 的 schema/迁移评审、`SketchDesign` 服务、CommandJournal 高水位等只按公开
  状态文档的类别级记录处理；本文不宣称它们在公开仓可核验或已产品化。

### 1.3 术语

- **设计事实（design fact）**：`SketchDefinitionV2` 中的名义参数、持久 ID/role/side、约束、
  绑定、`externalRefs`、`origin/migration` 元数据；是唯一持久事实。
- **派生 artifact（derived artifact）**：`SketchSolveResult.solved`、solvedHash、solve cache、
  `SketchOutput`/region、warm-start seed；可重建、可丢弃，不反写设计。
- **候选设计（candidate design）**：事务外用 draftKey/占位 ID 物化的设计；用于求解与校验，
  不是持久事实，也不是最终 `designHash`。
- **最终设计（final design）**：事务内分配真实 stable ID、重新 parse 后写入
  `SketchDesign` 的设计；其 `designHash` 与候选设计不同。
- **commit solve**：为一次设计写入授权而执行的求解；**求解本身不写库**。
- **preview solve**：零持久写的预览求解；结果只显示/诊断。
- **drag frame**：拖动会话中的一帧增量求解；零持久写、旧帧丢弃、warm start。
- **port disposition**：port 传输层结果（`completed/rejected/unavailable/timedOut/
  cancelled/crashed`）；与 shared 四态 `SketchSolveStatus` 是两个层次，不得混用。
- **base pins**：`sketchId`、内容 `sketchRevision`、`designHash`、可选 `journalSeq`；
  MS 在接受结果与写入前必须复核其仍为 current。
- **draftKey**：一次写批次内可重复、不持久的临时身份；服务端在事务内映射为 stable ID。
- **solveKey**：求解缓存/比较键；由 IR 版本、设计哈希、solver 配置/版本/容差/seed、
  mode、warm start/dragged set 摘要组成；**不含 modeling tolerance、不含 journalSeq**。

### 1.4 范围与非目标

**范围**：port 契约形状与映射；执行拓扑；事务边界；确定性/容差；拖动/提交/验收接缝；
失败语义；许可/安全；性能与证据计划；选项、推荐与开放决策。

**非目标**：

1. 不实现 port、worker、backend、RPC、UI 或持久化；
2. 不选择生产 backend（Slvs/ShengMo/stub）或宣称任一可用；
3. 不修改 shared 类型、parser、`interfaceVersion`、`contract-freeze` 或 schema；
4. 不定义公共 RPC/DTO（`getSketchDesign`/`applySketchEdit`/drag session 另行 ADR）；
5. 不批准或实现 `SketchOutput`/`SketchSolveReceipt`/RegionId/下游消费；
6. 不批准拖动、accept-as-driven、推断或 X-05/X-11 例外；
7. 不给出配额、超时、帧率、实体上限的最终数值；
8. 不改变 Gate/Stage/release，不替代 ARB/Legal/Security 意见。

### 1.5 不得直接继承的旧草案

公开仓早期工业文档中的原生 C ABI 草案（单一 `tolerance` 字段、`conflicting` 等五态、
以原生 C ABI/Napi 边缘作为 wire shape）**不是当前已批准契约**。当前语义契约以 ADR-MAP-05/ADR-MAP-15
与 shared `sketch-ir.ts` 为准：两个分离容差、四态 status、IR/结果信封。实现不得把旧草案
直接冻结成 wire shape；如需原生 C ABI，必须另行版本化并映射到本 port 语义。
ADR-MAP-15 §6.1 的简写 `tolerances:{length,angle}` 以 shared 的
`solverLengthTolerance`/`solverAngleTolerance` 为准；本文不复制简写。

---

## 2. Port 契约

### 2.1 设计规则

1. **业务层只使用 shared 语义类型**：`SolverNeutralSketchIR`、`SketchSolveResult`、
   `SketchDiagnostic`、`SketchSolveStatus`；不得在 FeatureService/web 出现 backend 类型。
2. **Port envelope 是内部契约**：在公开 RPC 切片前，不新增 shared 导出、不 bump
   `interfaceVersion`、不冻结格式。若未来跨服务暴露，必须按 P0-07/CCB 加入 shared 并
   配对发布，不得另造第二套公共 DTO。
3. **Port 无持久副作用**：不写 BIS/params、不分配 stable ID、不写 journal/receipt/output、
   不持有 briefcase、不面向用户、不做 ACL 决策。MS 是唯一写权威。
4. **Worker 只接受已授权、已严格解析的语义输入**：MS 先做 ACL/租约/格式/版本/禁止字段
   校验，再构造 IR；worker 不读取用户 token/briefcase。
5. **结果不可信**：MS 必须重新校验响应信封、pin echo、`validateSketchSolveResult`、
   `solvedHash`、status/DOF 矩阵与 accepted-as-driven 子集；不得直接信任 worker JSON。
6. **`journalSeq` 是外层 fencing/audit pin，不是求解输入**：不进入 IR、不进入
   `solvedHash`、不改变求解结果；缺失时显式标记无 journal fencing。
7. **候选设计哈希与最终设计哈希分离**：port 结果绑定候选设计 `designHash`；不得把该
   `solvedHash` 声称为最终设计 receipt；receipt/`SketchOutput` 绑定属于后续切片。
8. **一个结果信封**：preview/commit/drag frame 的 `completed` 结果都返回 shared
   `SketchSolveResult`；MS 对 web 的 frame 投影（只发 vertex positions/summary）是
   RPC 层职责，不新增第二结果类型。

### 2.2 建议的 TypeScript 形状（Proposed；非冻结、非公共 DTO）

```ts
// [DESIGN] 内部 port 契约草案；不是 shared 导出、不是 RPC、不是实现。
import type {
  SketchId,
  SketchRevision,
  SketchDiagnostic,
  SolverNeutralSketchIR,
  SketchSolveResult,
} from "@luban-cad/shared";

export type SketchSolveMode = "commit" | "preview" | "drag-frame";

export interface SketchSolveBasePin {
  readonly sketchId: SketchId;
  /** 内容 revision；不是 changeset id，也不是不可回退 journal seq。 */
  readonly sketchRevision: SketchRevision;
  /** 候选设计的 sha256:canonicalJson；严格 ^sha256:[0-9a-f]{64}$。 */
  readonly designHash: string;
  /**
   * ADR-MAP-09 CommandJournal head。公共产品暂不可得；缺失表示
   * journalFencing:"unavailable"，不得合成序号，也不得声称 stale-base 已受 journal 保护。
   * 使用 safe integer；若未来序号超过 2^53-1，改用十进制字符串并版本化，不得用浮点。
   */
  readonly journalSeq?: number;
}

export interface SketchSolveRequest {
  /** 仅用于 correlation/幂等探针；不是设计身份、不是写操作幂等键。 */
  readonly requestId: string;
  /** 内部 port 协议版本；与 irVersion、worker capability 一起握手。 */
  readonly portVersion: "sketch-solve-port-v1";
  readonly mode: SketchSolveMode;
  readonly base: SketchSolveBasePin;
  /** 唯一语义输入；严格 parse 后发送。 */
  readonly ir: SolverNeutralSketchIR;
  /** 仅 drag-frame/commit 会话使用；commit 的 frameSeq 必须为最后已应用帧。 */
  readonly session?: {
    readonly dragSessionId: string;
    readonly frameSeq: number;
    readonly baseSolveHash?: string;
  };
  /** MS clamp 后的总 deadline；worker 只收到剩余预算。 */
  readonly deadlineMs: number;
  /** 协作式取消；硬 kill 由 supervisor 执行。 */
  readonly cancelToken?: string;
}

export type SketchSolveDisposition =
  | "completed"     // 有合法 SketchSolveResult；status 决定是否可消费
  | "rejected"      // 请求/信封/pin 校验失败；未求解
  | "unavailable"   // 无健康 worker/backend
  | "timedOut"      // deadline/硬 kill；无结果
  | "cancelled"     // 取消生效；无结果
  | "crashed";      // worker fault；无结果

export interface SketchSolveResponse {
  readonly requestId: string;
  readonly portVersion: "sketch-solve-port-v1";
  readonly mode: SketchSolveMode;
  readonly base: SketchSolveBasePin; // echo；MS 必须与 current 复核
  readonly disposition: SketchSolveDisposition;
  /** 仅 disposition="completed" 且信封合法时存在。 */
  readonly result?: SketchSolveResult;
  /** port 级稳定诊断；completed 时 result.diagnostics 另含求解诊断。 */
  readonly diagnostics: readonly SketchDiagnostic[];
  readonly worker?: {
    readonly workerEpoch: string;
    readonly restartCount: number;
    readonly solverId: string;
    readonly solverVersion: string;
  };
  readonly timings?: {
    readonly queueMs: number;
    readonly solveMs: number;
    readonly totalMs: number;
  };
  /** 不含 modeling tolerance、不含 journalSeq；由 MS 计算/复核。 */
  readonly solveKey?: string;
}

/** 便捷类型；实际校验必须用 shared validateSketchSolveResult。 */
export type SketchSolveCompleted = SketchSolveResponse & {
  readonly disposition: "completed";
  readonly result: SketchSolveResult;
};
```

说明：

- `result.status` 仍由 shared 四态定义；`SketchSolveDisposition` 只表达传输/执行结果。
  “solver 返回 failed”是 `disposition:"completed"` + `result.status:"failed"`，不是
  `disposition:"rejected"`。
- 取消/硬超时/崩溃**不返回** `result`；soft deadline 只有在 worker 能收尾时才返回
  `completed` + `failed`（空 solved），不得把半成品包装成可消费结果。
- `requestId` 不承诺写幂等；commit 的写幂等依赖 FeatureOp envelope（B-15-06，未实现）。

**请求/响应字段 ↔ shared 结果字段（显式映射）**：

| Port 字段 | shared 对应 | 规则 |
|---|---|---|
| `request.base.sketchId` | `result.sketchId` | 必须相等；shared IR 本身不含 sketchId。 |
| `request.base.sketchRevision` | `ir.sketchRevision` / `result.sketchRevision` | 必须相等；内容 revision。 |
| `request.base.designHash` | `ir.designHash` / `result.designHash` | 候选设计哈希；严格格式；必须相等。 |
| `request.base.journalSeq` | 无 shared 对应 | 外层 fencing/audit；不进 IR/`solvedHash`/solveKey；缺失=无 journal fencing。 |
| `request.ir.tolerances.*` | `result.solverLengthTolerance` / `solverAngleTolerance` | 必须相等；不是建模公差。 |
| `request.ir.seed` | `result.seed` | 必须相等；服务端派生。 |
| `request.ir.unitSystem` | 无独立结果字段（canonical 常量） | `mm`/`rad`；结果继承同一约定。 |
| `response.result.status/dof/diagnostics` | shared `SketchSolveResult` | 原样使用；MS 不重定义状态。 |
| `response.result.solved` | shared 派生几何 | 只作派生 artifact；不写设计。 |
| `response.disposition/timings/worker` | 无 shared 对应 | 传输/运行元数据；不进 `solvedHash`/solveKey。 |
| `response.result.solvedHash` | shared `computeSketchSolvedHash` | MS 重算比对；作用域是候选设计。 |

### 2.3 从 `SketchDefinitionV2` 到 `SolverNeutralSketchIR` 的映射

| 目标 IR 字段 | 来源 | 规则 |
|---|---|---|
| `irVersion` | 常量 | 必须是 `solver-neutral-sketch-ir-v1`。 |
| `sketchRevision` | 候选设计的 revision pin | 非负整数；与 `base.sketchRevision` 相等。 |
| `designHash` | 候选设计 canonical JSON 哈希 | 严格 `sha256:<64 lowercase hex>`；与 `base.designHash` 相等；不是最终写入后的哈希。 |
| `paramsVersion` | 候选设计 | 只允许 1/2；v2 产品路径只写 2。 |
| `plane` | `SketchDefinitionV2.plane.resolvedFrame` | 必须已解析；缺 `resolvedFrame` 不得求解（`sketch/invalid-envelope`），不得用旧/缓存平面。 |
| `unitSystem` | 常量 | 固定 `{length:"mm", angle:"rad"}`；显示单位不进 IR。 |
| `seed` | MS 按 §4.3 派生 | 服务端决定；客户端不得自选；记录进结果与 solveKey。 |
| `tolerances.solverLengthTolerance` | solver config | 正有限数；mm；不是建模 Tolerance。 |
| `tolerances.solverAngleTolerance` | solver config | 正有限数；rad；不是建模 Tolerance。 |
| `iterationBudget` | solver config（按 mode） | 正整数；不得 0/省略。 |
| `deadlineMs` | MS clamp 后的剩余预算 | 可选；正有限数；必须与 envelope deadline 一致或更小。 |
| `entities` | 候选设计实体 | 名义几何 + `construction`（`class==="construction"`）+ `exprDependencies`（audit）；annotation/image/text 按能力门决定，首切片 S-08 只支持 point/line/circle/arc/fitSpline。 |
| `constraints` | 候选设计约束 | 权威 `(vertexId, role, side)` 绑定；dimension 只带已求值 `nominal`、`driving`、`branch`；**不带 modeling `Tolerance`**；`origin/groupId/sourceOpId` 保留。 |
| `draggedSet` | 拖动会话/commit 目标 | 每次必填数组；非拖动求解传 `[]`；目标有限点；vertex 必须存在。 |
| `initialParams` | 受控 warm start（上一帧/已持久 seed artifact） | 可选；只能来自服务端已校验会话/seed；不得读客户端自由文本；必须匹配 base revision/designHash。 |
| `motionPolicy` | 拖动会话策略 | 可选；`minimizeMovement/anchorVertices/preventFlip` 为建议输入；backend 语义须 conformance。 |
| `modelingToleranceDigest` | MS 建模元数据摘要 | 可选、audit-only；不得变成数值输入；不进 `solvedHash`。 |

**禁止进入 IR 的内容**（parser 已强制）：solved 坐标/整表解、region 数组/面积下标、
libslvs 常量/句柄/workplane、kernel FaceId/EdgeId/ECInstanceId、`bodyKey`/`localEntityId`、
屏幕坐标、建模/内核 Tolerance、非有限数、未知 kind 的近似替代。

**externalRefs/投影**：shared IR 可表达 v2 external binding，但 B-15-11/AG3 前产品
externalRefs 只读/空（Owner S-07）；首切片不得创建 projected/imported 实体或修改
external binding。违反时由上游写路径以稳定码零写，不进入 port。

**首切片能力**：S-08 只允许 point/line/circle/arc/fitSpline + 已批准约束/尺寸
（S-08 的 spline 按 ADR-MAP-21 D-21.3 落为 fitSpline）；其他 kind 在构造 IR 前以
`sketch/entity-kind-unsupported` 拒绝，不得用近似几何过 port。

**占位 ID 规则（重要）**：事务外候选设计必须使用**服务端签发的、满足 shared canonical
stable-ID 形状的占位 ID**（ADR-MAP-21 的 `lbid_` 占位；类别级），**不得把客户端
`draftKey` 原串直接写入 IR**。`draftKey → 占位 ID` 的映射只存在于 MS 内存；事务内再
`占位 ID → 真实 stable ID` 映射并重写。`initialParams`/`draggedSet` 的键也必须使用这些
占位 ID；真实 ID 变化不得改变拓扑/端点角色/绑定顺序。占位 ID 不得持久化，也不得被
声称为设计身份。

### 2.4 从 port 结果到 shared `SketchSolveResult` 的校验

MS 接受结果前必须按顺序执行：

```text
1. 响应是对象；portVersion/requestId/mode/base 与请求一致（echo 校验）。
2. disposition="completed" 才允许有 result；其他 disposition 必须无 result。
3. result.sketchId === base.sketchId；
   result.sketchRevision === base.sketchRevision；
   result.designHash === base.designHash；
   result.paramsVersion === ir.paramsVersion；
   result.seed === ir.seed；
   result.solverLengthTolerance/AngleTolerance === ir.tolerances.*。
4. validateSketchSolveResult(result) 成功（含 solvedHash 重算、ok/status/DOF/validity 矩阵）。
5. result.status 与 worker 报告的原始 status 映射一致；无第二套 status 编码。
6. failedConstraintIds/redundantConstraintIds/conflictRank 只允许出现在
   overConstrained/failed；solved/under 携带冲突证据即拒绝。
7. acceptedAsDrivenIds（如有）必须是 MS 显式接受命令集合的子集；solver 不得新增。
8. diagnostics 的 code 必须来自稳定码集合；未知 code 映射为 failed/内部错误，
   不得把 backend 原始 message 当 code 暴露。
9. 结果只作为派生 artifact 使用；在写入前再次复核 base pins 仍为 current。
10. 任一失败 → 不接受结果；按 §6 返回稳定失败/零写；不得降级消费。
```

补充：

- `outputEligible` 由 shared 推导（`valid && status==="solved"`）；MS **不得**放宽。
- `underConstrained` 的 `solved` 几何是“一个确定性选择的解”，不是唯一解；必须记录
  seed/initialParams/warm start，UI 不得显示“完全约束”。
- `failed`/`overConstrained` 的 `solved` 几何建议为**空数组**（无 `draggedVertexIds`），
  以免把部分迭代/旧解冒充解；冲突证据只通过 diagnostics/IDs/rank 表达。该策略需在
  shared 语义澄清或 port ADR 中确认（见 §10 SP-OD-03/04）。
- `solvedHash` 只覆盖 shared 信封+solved 几何；port 的 queueMs/timings/workerEpoch
  不得进入哈希，否则确定性/缓存会被运行环境污染。

### 2.5 `sketchId`、revision、designHash、journalSeq 的权威语义

| 字段 | 权威 | Port 中的位置 | 规则 |
|---|---|---|---|
| `sketchId` | 命名服务/设计事实 | 外层 `base` + `result.sketchId` | 必须相等；IR 不含 sketchId（shared 类型现状）。 |
| `sketchRevision` | 内容 revision（per-sketch，opaque） | 外层 `base` + IR + result | 每次成功设计写 +1（Owner 指导）；undo 不得让旧 base 复活（依赖 CommandJournal/写门，未产品化）。 |
| `designHash` | 候选设计的 canonical 哈希 | 外层 `base` + IR + result | 严格 sha256 格式；MS 重算比对；候选/最终分离。 |
| `journalSeq` | ADR-MAP-09 CommandJournal head | **仅外层 `base`** | 不进入 IR、不进入 solvedHash、不进入 solveKey；缺失时标记 `journalFencing:"unavailable"`；不得合成。 |

`journalFencing` 是实现/审计层的派生标记（`journalSeq` 存在=available，缺失=unavailable），
不是 shared 字段，也不写入设计。它不得被用来构造第二个序号或第二个 undo 游标。

**关键限制（必须写入实现契约）**：

1. **候选设计哈希不是最终设计事实哈希**：事务外求解使用 draftKey/占位 ID；事务内分配
   真实 stable ID 后重新 parse/计算 `designHash`。port 的 `result.designHash`/`solvedHash`
   只对候选设计有效。
2. **不得把 port 的 `solvedHash` 持久化为最终设计的 receipt**，除非后续 output/receipt
   切片定义并实现“候选→最终”的重绑定/重解规则（ADR-MAP-21 §6 第 12 项仍开放）。
3. **journalSeq 缺失时**：MS 只能用 `sketchRevision`+`designHash`+写租约/ACL 做 stale
   检查；不得宣称“stale-base 已由单调 journal 保护”。这是公共产品启用 v2 求解写路径
   的前置门（CommandJournal/公共 token 未产品化）。
4. **revision 与 journal 不得混用**：revision 是内容版本，journal 是不可回退序号；
   undo/redo/push/rebase 后旧 base 不得因 revision 恢复而重新有效。

### 2.6 确定性顺序与规范化

1. **实体/约束顺序**：MS 构造 IR 时必须使用文档化的全序。建议按稳定 ID 的
   code-unit 顺序排序（或按 CommandJournal/创建序 + 稳定 ID），不得依赖 Map/对象属性
   迭代顺序、locale 比较或 UI 当前顺序。
2. **绑定顺序**：约束内 binding 顺序保留持久顺序（绑定是创建时事实）；持久化层不得
   任意重排 binding。若未来引入 `pairs`，配对顺序必须显式且进入设计哈希。
3. **诊断/冲突排序**：`conflictRank` 采用确定性键 `(failureClass, createdSeq,
   constraintId)`；无 `createdSeq` 时用 canonical 稳定 ID 顺序并在结果中标注策略。
   rank 从 1 连续；不得依赖未排序 diagnostics 的副产品。
4. **数值规范化**：有限数；`-0` 规范化为 `0`；不得输出 NaN；非有限仅允许在
   failed/over 的 `residualMax` 且 shared 哈希已定义编码；布尔/字符串不得 locale 化。
5. **JSON**：键排序、数组保序、无平台相关格式；输入/输出都不得携带注释或非数据字段。

### 2.7 求解器专有物不越界

- backend 适配器只在 worker 内存在；它负责 `SolverNeutralSketchIR` ↔ backend 的映射。
- libslvs 常量、数值 handle、workplane、equation id、首点锚定语义、内部状态枚举、
  handle 上限（公开文档记录的 `<0x4000` 约束）一律**不得**出现在 port request/response、
  shared 类型、MS 业务对象、web DTO 或公开日志中。
- worker 只返回 shared 语义字段（sketchId/revision/designHash/paramsVersion/status/DOF/
  solved/ids/solverId/version/tolerances/seed）。
  未知 backend kind/constraint 必须映射为 `unsupported`/`sketch/unknown-*` 的稳定失败，
  不得近似或静默丢弃。
- backend 原始错误文本不得作为稳定 code；只能作为私有诊断（不含几何/用户数据），
  公开层只出现 locale-neutral code/path。

---

## 3. 执行拓扑

### 3.1 选项与结论

| 方案 | 描述 | 结论 | 原因 |
|---|---|---|---|
| A. MS 进程内同步求解 | 在 MS 事件循环内调用 addon | **拒绝** | libslvs 进程全局状态/abort 风险；阻塞事件循环；无硬隔离；GPL 进程内；ADR-G2-06 N2 22/33 abort 记录。 |
| B. `worker_threads` | 同进程线程池 | **拒绝为 Slvs 路径** | 线程不能隔离 native abort/全局状态；崩溃杀 MS；仅 stub/纯 TS 后端可考虑。 |
| C. 专用 worker 进程（可小池） | 独立 OS 进程、owner thread、typed IPC、watchdog、Job Object/cgroup | **推荐** | 崩溃只杀 worker；可硬 kill；GPL 可分层；每 worker 单 in-flight 使 kill 只影响一个请求。 |
| D. 通用 GS kernel worker | 与几何求值共用进程 | **拒绝** | solver 与 kernel 是 peer 子系统；许可证/版本/线程/崩溃域不同；ADR-MAP-10 §2.2。 |
| E. 外部 job plane/服务 | 独立求解服务/队列 | **未来可选，不在本切片** | 增加部署/租户/网络/审计面；Stage 1 单写者不需要；需独立 ADR/Security。 |

### 3.2 推荐拓扑

```text
MS (only write authority)
  ├─ SketchSolvePortClient (typed, versioned IPC; async)
  │    ├─ Supervisor (health, restart/backoff, circuit breaker, quotas)
  │    └─ Worker pool (initial: 1 warm worker; scale after AT-12)
  │         └─ worker process
  │              ├─ owner thread (serialized solver calls)
  │              ├─ bounded queue (1 in-flight per worker)
  │              ├─ strict IR parse + backend adapter
  │              └─ soft-deadline/cancel checks; structured crash/timeout receipt
  └─ EditTxn: reparse / ID allocation / journal projection / design write
```

- **每 worker 同时最多 1 个 in-flight**：libslvs serialized；硬 kill 只丢弃该 worker 的
  in-flight 及其本地排队请求，supervisor 将它们以 `crashed` 结束；其他 worker/会话不受
  影响。并发度由 worker 数控制。
- **初始规模**：Stage 1 单写者/单 Part Studio 建议 1 个 warm worker；是否扩池、按租户
  隔离、池大小、冷启动预算均为 Open（SP-OD-02）。
- **warm pool**：降低启动/首次求解延迟；idle 回收与内存上限需配置；冷启动时间计入
  PB-SK-02 的测量范围。
- **supervisor**：启动握手校验 `portVersion`/`irVersion`/solver capability，不匹配
  fail-closed；心跳/typed IPC 断开检测；退出码分类；重启退避与断路；结构化
  `crashReceipt`（requestId/mode/workerEpoch/退出类别；不含路径/内存转储）。
- **MS 事件循环**：只 await Promise/回调；不得同步等待；不得在 EditTxn 内 await。
- **部署形态**：worker 与 MS 同机/同宿主（Stage 1），专用进程；未来是否远端化需
  独立 ADR/Security/网络与租户评审。

### 3.3 求解事务边界（Owner S-03）

```text
write path:
  1. 调用方边界：ACL/doc.write + 写租约 + 会话身份；
     服务边界断言 capability/lease token（缺失/过期/actor 不匹配 → 稳定码零写）。
  2. 格式/版本门：LubanCAD 1.0.4 + SketchDesign + 行标记；
     paramsVersion=2；writer gate；未知高版本零写。
  3. 读当前设计：唯一 aspect/strict parse/designHash 重算/canonical JSON/
     plane/unit 投影/row-aspect 一致；base pins 初查。
  4. 事务外物化候选设计：应用 edit batch（含 draftKey）→ 重新 strict parse →
     计算候选 designHash → 构造 SolverNeutralSketchIR（strict parse）。
  5. 事务外调用 solver port（mode=commit）；校验 result 信封/hash/status/DOF/pins。
  6. 若 failed/over：零设计写，返回诊断；若 solved/under：进入写事务。
  7. 单个 EditTxn：重读并复核 base pins（revision/designHash/journalSeq，如可用）→
     NamingService 分配真实 ID → 真实 ID 物化 + strict reparse + 最终 designHash →
     写 SketchDesign + 行标记 + CommandJournal 投影（同一 journalSeq，若可用）。
  8. 返回新 revision/designHash/idMap/solve status/outputEligible；
     一次用户动作 = 一个 undo group；失败 abandon 零写。
```

硬规则：

- **事务内不得调用 worker/求解器**；若实现发现事务内需要重解，必须回到步骤 4 重做，
  而不是在 txn 内等待。
- **候选设计使用占位 ID 不改变拓扑**；真实 ID 分配后不重解，状态/DOF 视为不变；
  但不得把候选 `solvedHash` 冒充最终 `designHash` receipt（§2.5）。
- **失败零写**：solver failed/over、信封非法、pin stale、租约/ACL 失败、Naming/写事务
  失败、worker fault/timeout 均不得留下半写设计或半写 journal。
- **under 写设计但 `outputEligible=false`**；下游必须 fail-closed（§6.3）。
- **`journalSeq` 缺失时**：该 v2 写路径不得产品启用；只能作为受控原型/测试，并显式
  标记“无 journal fencing”；不得用 revision/hash 冒充单调 journal（SP-OD-12）。
- 求解结果本身不落持久证据；journal 投影的 `solveStatus/outputEligible` 是派生字段，
  不是第二个设计事实。

### 3.4 队列、背压与公平性

| 机制 | 建议规则 | 数值 |
|---|---|---|
| 每会话 in-flight | 最多 1 帧；客户端只保留最新帧 | 固定机制 |
| 每会话队列 | 深度 1；旧帧直接丢弃，不排队 | 固定机制 |
| worker 并发 | 每 worker 1 in-flight；并发度=worker 数 | 固定机制 |
| 提交 vs 拖动 | 逻辑队列分级：commit/preview 优先于 drag-frame，或独立 worker；防拖帧饿死提交 | 机制固定；池大小 Open |
| 每用户会话数 | 有上限；超限拒绝新会话 | **SP-OD-01（Owner）** |
| 帧率 | 服务端接受上限；超限丢弃/背压 | **SP-OD-01** |
| 帧 payload | 顶点数/消息字节上限；超限拒绝 | **SP-OD-01** |
| deadline | 服务端 clamp；按 mode 不同 | **SP-OD-01** |
| 空闲回收 | 会话空闲释放 worker/队列槽 | **SP-OD-01** |
| 全局队列 | 有界；按用户/会话公平调度；防饿死 | 机制固定；容量 Open |
| 限流分桶 | 拖动帧独立 token bucket，不并入通用 HTTP RPC 100/15min 桶；不绕过认证/ACL | 固定机制 |
| 过载响应 | `sketch/drag-backpressure` + `retryAfterMs`；不阻塞事件循环；不假成功 | 固定机制 |
| commit 排队 | 不得静默丢弃；排队到 deadline 或显式 backpressure | 固定机制 |

- 配额数值在 Owner 以 S-4/AT-12 书面批准前只记录，不宣称交互达标；AT-12
  **Not Runnable/No Pass**。
- 队列/字节上限同时用于防 DoS：超大 IR、超多实体/约束、超长 diagnostics 均在入口拒绝。

### 3.5 Deadline、取消与 kill 语义

| 情形 | 语义 | 结果 | 持久写 |
|---|---|---|---|
| 队列等待超时 | queued deadline；出队前取消 | `disposition:"timedOut"`，无 result | 0 |
| 显式取消（排队中） | 队列移除 | `disposition:"cancelled"`，无 result | 0 |
| 显式取消（in-flight） | 协作式 cancel token；backend 在迭代边界检查 | 若及时停止：`cancelled`，无 result；否则进入硬 kill | 0 |
| soft deadline（worker 可收尾） | 停止迭代并返回结构化失败 | `disposition:"completed"` + `status:"failed"` + `sketch/deadline-exceeded` | 0 |
| hard deadline（worker 不响应） | supervisor kill 进程树 | `disposition:"timedOut"` 或 `crashed`，无 result | 0 |
| worker fault/abort | supervisor 检测 | `disposition:"crashed"`，无 result | 0 |
| 客户端断开/会话过期 | 自动取消/清理 | `cancelled`；无 undo 条目 | 0 |

- **不承诺通用 in-flight 硬取消**（ADR-MAP-05/ADR-MAP-15/ADR-G2-06 一致）；硬超时只能
  通过杀隔离 worker 实现。
- cancel 幂等；cancel 后 commit 拒绝；会话资源释放。
- 超时/取消/崩溃不得把上一帧/部分解作为 `result` 返回；客户端保留 last-healthy 显示，
  但该显示不可消费、不得写库。
- deadline 总预算应包含 queue+solve；port 返回 `queueMs/solveMs/totalMs` 供预算归因。

### 3.6 崩溃恢复

1. supervisor 检测 IPC 关闭/心跳超时/进程退出；杀进程树并回收 Job Object/cgroup。
2. 记录结构化 crash receipt（requestId、mode、workerEpoch、退出类别、是否已发出响应）；
   不记录几何/用户数据/内存转储。
3. 当前请求与该 worker 的本地排队请求以 `crashed` 结束；MS 存活；其他 worker/session
   不受影响（每 worker 单 in-flight + 有界本地队列是硬前提；排队请求按重试策略重发）。
4. 重启退避（指数/上限）与断路：连续失败达到阈值 → worker 池标记 unavailable；
   新请求返回 `sketch/solver-unavailable`；已排队请求 fail-closed。
5. **重试策略**：
   - preview/drag frame：可丢弃/下一帧重发；不得自动重放旧帧覆盖新帧。
   - commit solve：在尚未进入写事务且 base pins 仍 current 时，可重试**求解**；
     一旦进入写事务，必须按事务/journal 语义处理，不得盲目重试整个操作。
   - 无 FeatureOp envelope/idempotency 前，不得宣称 commit 可安全自动重试（B-15-06）。
6. 冷开/重启后 worker 无状态；求解结果靠输入+seed 重现，不依赖内存历史。

### 3.7 Preview / drag session 与 commit solve

| 模式 | 触发 | 持久写 | 输出/消费 | undo | 备注 |
|---|---|---|---|---|---|
| commit solve | 用户保存/应用编辑批次 | 无（求解本身）；随后一个 EditTxn | solved 可进入 output 流程；under 不可下游 | 一次动作一个 group | 事务外求解；事务内写 |
| preview solve | 预览/诊断/影子求值 | 0 | 显示/诊断；不生成 valid output | 无 | 可在 capability 门后启用；不得写设计 |
| drag frame | 拖动会话帧 | 0 | 只显示最新帧；不生成 output | 无 | frameSeq 单调；旧帧丢弃；不写 params/artifact |
| drag commit | 松开鼠标 | 一个 FeatureOp/EditTxn | 按 solved/under 策略 | 一次动作一个 group | **X-05 关闭前禁用** |
| accept-as-driven | 显式命令 | 一个 EditTxn | 重解后按 status | 一次动作一个 group | **未批准/未实现；求解器不自动翻转** |
| inference | 绘制期推断 | 提交时随约束行写 | 同普通约束 | 同一手势 group | **后置；不在求解时推断** |

### 3.8 幂等、缓存与去重

- **求解是纯函数**：相同 IR/config/seed/backend artifact ⇒ 相同结果（同一机器/artifact
  类，见 §4.7）；重复请求可以重算。
- `requestId` 只做 correlation；不得作为写幂等键。
- 可选的 in-memory solve 去重/缓存：
  - 键 = `SketchSolveKey`（§4.8）；命中必须复核 base pins/designHash/revision/solver
    version/tolerances/seed；不匹配即丢弃重算；
  - `modelingToleranceDigest`、`journalSeq`、timings、workerEpoch **不进入**键；
  - failed/over 诊断可缓存供 UI 复现，但永不产生 `SketchOutput`/valid artifact；
  - **本设计不授权持久/跨进程 solve cache**；如需持久 cache，须等 output/receipt 切片
    并定义租户/ACL/保留/GC（SP-OD-10）。
- 缓存命中不是 current 的证明；结果仍需 pin 校验与写入前复核。
- commit 的写幂等依赖 FeatureOp envelope（`opId/baseRevision/idempotencyKey/
  payloadHash`）尚未实现；在它落地前，客户端 stale 后必须重新读面/重做，不得自动重放。

---

## 4. 确定性与容差

### 4.1 容差族与命名分离

| 容差族 | 字段/位置 | 用途 | 是否进入求解 |
|---|---|---|---|
| 求解长度收敛 | `solverLengthTolerance`（IR/结果） | 长度残差收敛判据（mm） | 是 |
| 求解角度收敛 | `solverAngleTolerance`（IR/结果） | 角度残差收敛判据（rad） | 是 |
| 建模公差 | `Tolerance`/`modelingToleranceDigest` | 标注/制造/显示意图 | **否**（仅 audit digest） |
| 内核容差 | `kernelTolerance`（kernel envelope，另域） | 几何内核求值 | 否（不进 sketch IR） |
| profile 容差 | `displayTolerance`/`geometricClosureTolerance`/`areaTolerance`（输出切片） | region/loop 判定 | 否（不进求解） |

硬规则：

- 不得用未限定 `tolerance` 字段；shared IR parser 已拒绝。
- `modelingToleranceDigest` 不进入 `solvedHash`/solveKey；不得用建模公差“帮助”收敛。
- 任何容差变化都必须进入 solver config/版本、结果信封与 solveKey；不得静默放大。
- 容差数值默认值、是否按 mode 不同、是否随规模缩放：**SP-OD-01/03**。

### 4.2 单位与数值

- Canonical `mm`/`rad`；所有长度/角度名义值在进入 IR 前已求值并转换为 canonical。
- 显示单位/格式化不进 IR；表达式求值失败不得回退 0，必须在构造 IR 前失败。
- 有限数校验：parser 拒绝非有限；port 不得把 NaN/Infinity 传给 backend（failed/over
  的 `residualMax` 例外按 shared 编码）。
- `-0` 规范化为 `0`；数值序列化不得依赖 locale。

### 4.3 Seed 策略（建议）

- Seed 由 **MS** 确定性派生，客户端不可选：
  `seed = first32(sha256("sketch-solve-seed-v1|" + designHash + "|" + solverId + "|" +
  solverVersion + "|" + canonicalNumber(solverLengthTolerance) + "|" +
  canonicalNumber(solverAngleTolerance) + "|" + seedPolicyVersion))`，作为非负 safe
  integer 写入 IR/结果；`canonicalNumber` 使用非 locale 的稳定数值格式。
- **不包含 mode/session/时间**：同一候选设计/config 的 preview 与 commit 使用同一
  seed，避免预览与提交选到不同欠定分支。
- 拖动/分支选择通过 `initialParams` + `motionPolicy` 表达，而不是换 seed。
- 后端若当前不使用 seed，仍必须记录；确定性主要由规范顺序、初值策略与 backend
  算法保证。未来 backend 可使用 seed，但不得改变已冻结 policy 的语义。
- 变更 seed policy 必须版本化并使相关 cache 失效；不得用随机/时钟 seed。

### 4.4 迭代预算、收敛与失败分类

- `iterationBudget` 为正整数，由 config 按 mode 设置；耗尽 → `failed` +
  `sketch/iteration-budget-exceeded`，不得输出半解。
- Soft deadline → `failed` + `sketch/deadline-exceeded`（若 worker 能收尾）；硬 kill →
  `timedOut` 无结果。
- **收敛判据建议**（需 shared/ARB 澄清，见 SP-OD-03）：
  - 定义归一化残差 `rNorm = max_i(|r_i| / tol_i)`，其中 `tol_i` 取该约束对应的
    length 或 angle solver tolerance；
  - `solved`/`underConstrained` 要求所有约束残差有限且 `rNorm <= 1`；
  - `overConstrained`/`failed` 不受该阈值约束，但必须有 diagnostics/冲突证据；
  - shared `residualMax` 当前未定义归一化语义；在该语义冻结前，MS 不根据
    `residualMax` 重新判 status，只校验有限性与 shared 信封矩阵；worker 的 status
    是唯一分类来源，且必须可重复。
- 不得用“迭代次数少/速度快”判定成功；不得用近似几何/降容差凑 solved。
- `failed` 必须有至少一个 diagnostic（shared builder 强制）；`over` 必须有
  failed/redundant/conflictRank/diagnostics 证据（shared builder 强制）。

### 4.5 状态、DOF 与 legacy 映射

| shared status | 含义 | `ok` | `dof` | `validity.valid` | `outputEligible` | 设计写（commit） |
|---|---|---|---|---|---|---|
| `solved` | 残差合格，DOF=0 | true | 0 | true | true | 可写 |
| `underConstrained` | 残差合格，DOF>0 | false | >0 | true | **false** | 可写但下游不可消费 |
| `overConstrained` | 冲突/冗余/rank>DOF | false | 0 | false | false | **零写** |
| `failed` | 不收敛/迭代/超时/非法 IR/worker fault | false | 0（未定义） | false | false | **零写** |

Legacy 术语：

- `conflicting` **不是** shared status；映射到 `overConstrained` + 诊断。
- legacy `ok:true` + `dof>0` 必须映射为 `underConstrained`；`ok:true` 只允许 `solved`。
- legacy `failed` 映射 `failed`；未知状态映射 `failed`/`unsupported` 并给结构化诊断，
  不得猜。
- 本文标题中的“failed/conflicting/under/ok”分别对应：`failed`/`overConstrained`/
  `underConstrained`/`ok=true`（仅 solved）。

### 4.6 冲突排序与诊断

- `conflictRank` 条目：`constraintId/rank/reason`；rank 1..n 连续；确定性键
  `(failureClass, createdSeq, constraintId)`；无 createdSeq 时用 canonical ID。
- diagnostics 顺序也需确定性（按 code/path/constraintId 排序或按稳定插入顺序）；
  同一输入重复求解必须得到相同 diagnostics（除 timings/workerEpoch）。
- `acceptedAsDrivenIds`/`acceptedConflictIds` 只作为显式接受命令的回显；不得掩盖新冲突。
- 不得输出 backend 原始错误文本作为 reason/code；reason 用稳定语义短语/码。

### 4.7 可重复性、重启与跨平台

三级承诺：

1. **同进程重复**：同一请求 N 次 ⇒ canonical 结果（status/DOF/diagnostics/solvedHash）
   完全一致。
2. **同机跨进程重启**：同一 worker artifact/solver version/config/seed/输入 ⇒
   `solvedHash` 与 solved 几何 bit-identical；必须测试。
3. **跨平台/跨编译器**：只承诺**容差内等价**（例如 max abs 偏差 ≤ 声明的报告容差），
   不承诺 `solvedHash` 相同。若未来要求跨平台 hash 一致，需独立 ADR/backend 证明。

测试要求：

- golden vectors 固定 `irVersion/solverId/solverVersion/config/seed/input`；
- 期望值包含 status/DOF/outputEligible/solvedHash；不把 iterations 作为跨版本硬断言；
- 进程重启后重放同一 vector，逐字节比较 canonical outcome（排除 timings/workerEpoch）；
- 约束/实体输入顺序经 canonical 化后应得到同一请求字节与同一结果；若 backend 对顺序
  敏感，必须登记为限制而不是接受随机顺序。

### 4.8 SolveKey

建议键组成（与 ADR-MAP-15 §6.4 对齐）：

```text
SketchSolveKey =
  irVersion
  + designHash (候选)
  + paramsVersion
  + configDigest
  + solverId + solverVersion
  + solverLengthTolerance + solverAngleTolerance
  + seed (+ seedPolicyVersion)
  + mode
  + initialParamsDigest
  + draggedSetDigest
```

**不包含**：`modelingToleranceDigest`、`journalSeq`、timings、workerEpoch、UI 状态。
命中后必须复核 base pins/designHash/revision/solver version/tolerances/seed 仍 current；
不匹配即丢弃。

---

## 5. 拖动、验收、推断与 X-05

### 5.1 能力阶段（本设计只定义接缝，不授权启用）

| 阶段 | 能力 | 前置门 | 本设计的处置 |
|---|---|---|---|
| P0 | commit solve（无 UI，仅内部/测试） | ARB 更新 ADR-MAP-21；solver available；shared validator/role freeze | 可作首个实现切片；默认 unavailable，fail-closed |
| P1 | preview solve（零写） | P0 + capability handshake + explicit flag；无 v2 写路径 | **有条件建议**；仍未批准 |
| P2 | drag session（frames + commit） | P1 + X-05 关闭 + FeatureOp envelope + S-4/AT-12 配额批准 | **后置**；首切片禁用 drag（Owner 指导） |
| P3 | accept-as-driven / inference | P2 + 独立显式命令/推断 ADR + undo 组证明 | **后置**；本设计不实现 |
| P4 | v2 SketchOutput/RegionId/receipt | output/receipt 切片 + downstream gate | 不在本设计 |

### 5.2 Drag session 帧语义（沿用 ADR-MAP-15 §5）

- 方法（名称以 shared 契约为准）：`startSketchDrag` / `solveSketchDragFrame` /
  `cancelSketchDrag` / `commitSketchDrag`；均需认证/ACL；commit 需写租约。
- 帧零写：不创建 BriefcaseTxn、不写 params/`SketchDesign`、不写 journal/undo/receipt/
  output、不重算 region/profile（除非显式预览请求）。
- `frameSeq` 严格单调；`frameSeq <= lastApplied` 返回 `stale:true` 且不求解；客户端只
  应用最新帧；旧 session/旧响应丢弃（防 stale-clobber）。
- `baseRevision`/`baseSolveHash` 变化 → `sketch/drag-session-stale`；会话终止；不得覆写。
- warm start：`initialParams` 来自上一帧/已持久 seed artifact；服务端校验与 base 一致；
  不一致不采用。
- 每帧只发被拖动顶点的目标位置；非拖动实体结果只回显。
- 帧失败/超时/worker fault：保留上一帧显示 + 诊断；不假成功、不把部分解当 valid。
- 会话绑定 user+document+connection；越权/伪造 sessionId 拒绝。

### 5.3 松开提交（commit）语义

1. **只在鼠标释放时 commit**；拖动过程零 commit。
2. 校验：sessionId、baseRevision、frameSeq、expectedSolveHash、写租约/ACL/token；
   任一不符 → 零写 + 结构化错误。
3. 后端**重解**（不信任客户端 solved positions）；求解在事务外；通过后在一个
   FeatureOp/EditTxn 写入：
   - 被拖动自由 DOF 的**最小设计 delta**（例如端点/圆心/半径的名义参数）；
   - 可选 `SketchSolveSeed` 派生 artifact（可重建、非设计事实）；
   - **不写**非拖动实体/约束的整表 solved 坐标；
   - 约束导致的几何变化由重解产生，作为派生 artifact/output 暴露。
4. 返回 `FeatureOpResult` + 新 `sketchRevision`（未来公共 RPC 形状；本切片不实现）；
   一次用户动作一个 undo group。
5. 被拖动顶点若被约束完全决定，commit 可只记录 seed/无设计 delta，由后端重解得到
   最终几何。
6. stale base/lease/digest 不一致 → 零写；cancel 后 commit 拒绝。
7. 写幂等依赖 FeatureOp envelope（未实现）；未落地前不得宣称安全自动重试。

### 5.4 accepted/driven 尺寸

- `dimension.driving` 是显式设计事实：`driving=true` 进入求解；`driving=false` 不作为
  驱动约束（只读值），求解器**永不**自动翻转。
- 拖动改变几何时：
  - 受 driving 尺寸约束的自由度不得被静默违反；若拖动目标与 driving 尺寸冲突，
    应得到 failed/over 诊断，不得自动把尺寸改为 driven；
  - driven 尺寸随几何更新显示值，但不成为约束；
  - commit 只写被拖动实体的最小名义 delta，不改 driving 标志、不改尺寸名义值。
- **accept-as-driven 只能通过显式命令**（ADR-MAP-15 MAP15-D13）：
  - 推荐独立 `acceptSketchDimensionAsDriven` FeatureOp 或显式 mode；
  - 一次命令一个 undo group；失败零变更；
  - 记录 `acceptedAsDriven`/`acceptedConflictIds`；后续求解不得用它们掩盖新冲突；
  - 求解器结果中的 `acceptedAsDrivenIds` 只能是该命令的回显，不能由 solver 发明。
- **本设计不批准/不实现 accept-as-driven**；X-05/FeatureOp envelope 前不得产品化；
  A10 不得 PASS。

### 5.5 X-05 影响（硬门）

- 当前 `insertSketch`/`updateSketch` 整体覆写不可逆（X-05，登记失效 2026-12-31；
  本 DRAFT 日期时仍 open）；legacy 拖动路径“客户端移动几何 → 释放整表覆写”不得用于 v2。
- 拖动/推断/accept 的 commit 必须：
  - 使用可逆 op（最小设计 delta + 逆）或
  - 正式 HITL（预览→确认→提交 + 审计）并登记 P0 例外；
- **X-05 关闭前，A8（拖动一次 undo）与 A10（推断持久+可撤销）不得记 PASS**；
  只能记 blocked/部分。
- 本设计建议：在 X-05 关闭 + FeatureOp envelope 落地前，**禁用产品拖动 commit**；
  允许零写 preview solve 作为诊断/影子能力（仍需 capability 门，见 SP-OD-06）。
- 不得把整表覆写伪装成“可撤销已完成”；不得把客户端 solved 坐标写入设计。

### 5.6 推断（inference）

- 推断不在求解时发生；求解器只消费已持久约束。
- 若未来批准推断，推断结果在**提交时**转成普通 `SketchConstraint` 行：
  `origin:"constructor"` + `groupId/sourceOpId` + 可选 `inference.rule/suppressKey/
  confidence`；只推断一次，加载/重建/冷开不得重猜。
- 推断行与手工行使用同一 IR/求解/undo/审计路径；不得成为第二套约束权威。
- 本设计明确**不实现/不启用**推断；A10 不得 PASS；推断 ADR/测试另行。

### 5.7 欠约束“用户接受”语义

- 默认：under 输出 `outputEligible=false`，下游不可消费；UI 显示欠约束，不显示
  “完全约束”。
- 若未来允许用户显式接受欠定输出，必须新增契约字段/ADR（例如
  `outputEligiblePolicy:"explicitUserAccept"` + 审计），不能默认放开；本设计不打开。

---

## 6. 失败语义

### 6.1 Disposition 与 status 对照

| 场景 | disposition | result.status | 持久写 | 下游/UI |
|---|---|---|---|---|
| 请求/IR/pin 校验失败 | `rejected` | —（无 result） | 0 | 稳定码；不得求解 |
| 无健康 worker/backend | `unavailable` | — | 0 | `sketch/solver-unavailable`；fail-closed |
| 队列满/超配额 | `rejected`（backpressure） | — | 0 | `sketch/drag-backpressure` + retryAfterMs |
| 排队超时/硬 deadline kill | `timedOut` | — | 0 | 保留 last-healthy；不可消费 |
| soft deadline（worker 可收尾） | `completed` | `failed`（`sketch/deadline-exceeded`） | 0 | 诊断；不可消费 |
| 硬 kill/worker crash | `timedOut`/`crashed` | — | 0 | `sketch/worker-fault`；MS 存活 |
| 取消 | `cancelled` | — | 0 | 放弃；无 undo |
| 求解不收敛/迭代耗尽 | `completed` | `failed` | 0 | 诊断；不生成 output |
| 冲突/冗余/rank>DOF | `completed` | `overConstrained` | 0 | 诊断/conflictRank；不生成 output |
| 残差合格、DOF>0 | `completed` | `underConstrained` | 0（preview）/按策略写设计（commit） | `outputEligible=false`；不可下游 |
| 残差合格、DOF=0 | `completed` | `solved` | 0（preview）/写设计（commit） | 可进入后续 output 切片；本切片仍无 v2 output |
| 结果信封/hash/echo 非法 | `rejected` | — | 0 | `sketch/solve-envelope-invalid`/`solved-hash-mismatch` |

### 6.2 零写规则

- failed/over：**零设计写**；不生成 output/region/receipt；可缓存诊断供 UI 复现。
- 排队超时/硬 kill/取消/崩溃/unavailable/rejected：**零写**；无 result；不得写半成品。
  （soft deadline 的 completed+failed 结果同样是零写、不可消费。）
- preview/drag frame：永远零写。
- 写事务失败：abandon 零写；不得留下部分 aspect/行标记/journal/ID。
- 缓存命中不得绕过零写规则；缓存只是派生 artifact。

### 6.3 Under-constrained 输出

- `validity.valid=true`（数学有效）但 `outputEligible=false`；下游谓词必须是
  `valid && outputEligible`。
- 下游消费 under 输出 → `sketch/solve-not-consumable`；v2 行无有效 v2 `SketchOutput`
  → `sketch/output-unavailable`（Owner D-2026-12-08-01 同步读面同样 fail-closed）。
- 本切片不生成 v2 `SketchOutput`；因此即使 solved，下游 v2 消费仍应 fail-closed，
  直到 output 切片落地。不得 legacy fallback。
- UI 必须原样显示 under；不得显示“完全约束”。

### 6.4 稳定错误码

**复用 ADR-MAP-15 Appendix A 与 ADR-MAP-21 已有的码**（示例）：

- 求解：`sketch/solve-envelope-invalid`、`sketch/solved-hash-mismatch`、
  `sketch/solve-not-converged`、`sketch/iteration-budget-exceeded`、
  `sketch/deadline-exceeded`、`sketch/over-constrained`、
  `sketch/conflicting-constraints`、`sketch/redundant-constraint`、
  `sketch/duplicate-constraint`、`sketch/solve-not-consumable`、
  `sketch/solver-unavailable`、`sketch/worker-fault`、`sketch/stale-design-hash`、
  `sketch/stale-revision`、`sketch/output-unavailable`。
- 拖动/会话：`sketch/drag-session-not-found`、`sketch/drag-session-stale`、
  `sketch/drag-session-cancelled`、`sketch/drag-frame-stale`、
  `sketch/drag-commit-stale`、`sketch/drag-backpressure`。
- 版本/写者：`PARAMS_VERSION_UNSUPPORTED`、`CONTRACT_WRITER_TOO_OLD`。

**Port 内部码**（不直接暴露为公共 RPC；如未来暴露须 freeze）：

- `solver-port/pin-mismatch`、`solver-port/invalid-response`、
  `solver-port/queue-full`、`solver-port/cancelled`、`solver-port/crashed`、
  `solver-port/unavailable`、`solver-port/overloaded`。

规则：

- locale-neutral；前端本地化；不得依赖 message 文本。
- 不得输出私有路径/密钥/native 证据/几何数据。
- 不得新增与 shared 冲突的码；新增公共码必须走 CCB/契约冻结。

### 6.5 无假成功规则

1. 只有 `validateSketchSolveResult` 成功且 echo/pin 一致的结果才可被标记为 completed。
2. `ok:true` 仅 `solved`；under/over/failed 一律 false。
3. 不接受“status=solved 但 dof>0”“over 无证据”“failed 无诊断”等矛盾信封。
4. 不接受过期 worker/旧 base/旧 frame 的结果；session/revision/hash 必须匹配。
5. 不接受部分解/上一帧/legacy 解作为 current；last-healthy 只显示、不消费。
6. 不接受客户端提供的 solved positions/seed/容差/iterationBudget 作为权威输入。
7. 写事务失败不得返回成功；不得“先返回成功再异步修复”。

### 6.6 故障注入（设计）

- worker kill at queue/in-flight/after-solve-before-response；
- soft deadline vs hard kill；cancel before/during/after；
- malformed response（缺字段、错 status、tamper solvedHash、ok=true on under）；
- stale result（旧 revision/designHash/session）；
- queue full/backpressure；session expiry/disconnect；
- backend abort/SEH 分类（类别级；不写 native 证据）；
- 资源耗尽（实体/约束/消息/内存）fail-closed；
- 冷重启后重放 golden vector。

---

## 7. 许可与安全

### 7.1 GPL / SaaS-only 边界

- libslvs（SolveSpace）为 **GPL-3.0-only**；仅纯云 SaaS 专用 worker（X-08）。
- **on-prem/客户端交付红线**：不得把 libslvs 打包进客户端、on-prem、通用 native addon、
  `imodeljs.node` 或 core；GPL backend 必须是独立 artifact/plugin，且只在 SaaS worker。
- 当前公开取用的含 GPL native addon 的产物为 **stop-ship**；缺 notices/source offer/
  SBOM；工程不得自行宣称合规；需 Legal/Release 处置（N7）。
- SBOM/许可清单/扫描必须与 worker artifact 同批；GPL notice/source offer 义务由
  Legal/Release 判定；本文不构成 Legal 意见。
- 网络服务使用（GPL 非 AGPL）不自动等于“无义务”；交付副本才触发分发义务，具体由
  Legal 判定。不得把“SaaS”当作普遍豁免。

### 7.2 backend 可替换性

- Port 只依赖 shared IR/结果；Slvs、stub、未来绳墨通过同一语义 conformance。
- `solverId/solverVersion` 进入 shared 结果信封与 solveKey；ABI/schema/capability
  进入 worker 握手、日志与 artifact manifest，**不新增 shared 字段**；任一 backend/
  版本/能力变化使相关 cache 失效。
- 未知 backend/ABI/capability 不匹配 → `sketch/solver-unavailable` 或结构化
  unsupported，fail-closed；不得近似。
- 绳墨未研发/未证（N6）；不得宣称可用或 on-prem 已解决。
- 双 backend 差异必须显式登记；未通过的 backend 不进入支持矩阵。

### 7.3 Worker 隔离与资源限制

- 独立 OS 进程；不共享 MS 地址空间；Job Object（Windows）/cgroup（Linux）限制
  CPU/内存/进程数/子进程；超时杀进程树。
- 每 worker 单 in-flight；typed/versioned IPC；消息大小/深度上限；禁止任意文件路径。
- worker 无 briefcase、无用户 ACL、无网络、无 secrets；只接受 MS 已授权 IR。
- 崩溃/abort 只杀 worker；MS 保持健康；supervisor 退避重启/断路。
- 临时文件/工作目录在受控位置并清理；不得持久化客户几何；日志不记录几何/参数。
- 资源数值（内存/CPU/消息/实体/约束）为 **SP-OD-01/02**，未批准前只记录。

### 7.4 输入校验与后端安全

- 入口严格校验：类型、上限、refs、有限性、未知键、禁止字段、重复 ID、单位；
  不得把 raw wire 直接交给 libslvs（非法 handle 会 abort）。
- backend 内部 handle 映射/上限（公开记录的 libslvs `<0x4000` 约束）不得越过 worker；
  越界/未知 handle fail-closed。
- SEH/浮点异常/C++ 异常在 native 边界捕获；跨 ABI 只返回状态码/结构化错误；
  不跨 ABI 抛异常、不混用 allocator。
- 无部分写：求解是纯函数；失败不改变设计/几何。
- 超限显式失败，不静默降级/截断（截断会被当作假成功）。

### 7.5 数据、日志与遥测

- 设计/几何是客户数据：worker 日志只记录 requestId/mode/solverId/version/耗时/status/
  错误码/大小计数；不记录实体/约束几何、参数值、用户标识、路径、token。
- crash receipt/诊断脱敏；不生成含客户几何的内存转储到共享位置。
- 指标：p50/p95、失败率、超时、取消、队列深度、worker 重启；指标不带模型内容。
- 审计：谁在哪个文档/会话发起了 commit solve、base pins、结果 status；真实 actor
  归因进 changeset/journal/audit（由 MS 边界完成）。

### 7.6 多租户与缓存隔离

- 共享 worker 时请求必须无跨请求状态；一个请求的 IR/结果不得被另一个请求读取。
- 若未来启用持久 solve cache：tenant/workspace 作用域、ACL/PEP、加密/保留/GC 必须
  先经 Security 评审（SP-OD-10）；跨租户去重默认拒绝。
- 客户端不得注入 solved cache/compiled refs；只接受 MS 生成的派生 cache。
- 进程池按租户隔离/配额仍是 Open（SP-OD-02）。

### 7.7 供应链与发布

- worker 镜像/artifact 进 SBOM、版本/commit/digest/provenance；GPL 分层；
  不得把私有路径/native 证据写入公开仓。
- 发布门：paired release（shared→backend→web）、contract bundle、license gate、
  `verify-stack`；本设计不授权发布。
- 当前含 GPL 组件的产物 stop-ship 未解除；不得以“内部使用”作为对外分发理由。

---

## 8. 性能与证据计划

### 8.1 预算（引用 D-I；数值 Pending）

| 编号 | 场景 | 候选预算 | 状态 | 本设计关系 |
|---|---|---|---|---|
| PB-SK-01 | 拖动增量求解 S/M | p95 ≤16.7 ms / ≤33.3 ms | A（未批准） | 帧求解端到端预算；不含客户端渲染 |
| PB-SK-01b | 拖动帧 p99 | S ≤33.3 ms / M ≤50 ms | A（未批准） | 掉帧率同时记录 |
| PB-SK-02 | 首次/完整求解 S/M | ≤500 ms / ≤2 s | A（未批准） | commit/preview 全量求解 |
| D-I F-SK-L 规模项 | 1k 实体/5k 约束 | 强制测量，无绝对阈值 | M | 只记录 p50/p95；非正式预算编号 |
| PB-SK-03 | 外部引用投影 ≤100 边/环 | ≤100 ms | A（未批准） | 输出/AG3 另域；port 不实现 |
| PB-SK-04 | queued cancel 生效/无半写 | ≤100 ms | **H（Owner 部分批准 B0）** | port/supervisor 必须满足 |
| PB-SK-05 | 每帧不得全表覆写/重排约束 | 0 次全表写 | H（设计硬规则） | 帧零写；ADR-MAP-15 §5.2 |

Port 新增**仅测量**指标（数值待定）：

- queue wait（p50/p95）、IPC 往返、IR parse/validate、envelope validate；
- worker 冷启动、热启动、重启恢复时间；
- 单 worker 内存、消息字节、最大实体/约束；
- commit 求解（S/M/L）与 drag 帧（S/M）分列；
- 1k/5k 约束规模；soak（重复会话/崩溃）内存/句柄趋势。

**明确**：除 PB-SK-04 等 B0 硬不变量外，任何绝对数值在 Owner 书面批准（阈值/机器/
fixture/seed）前只记录、不判 PASS；AT-12 **Not Runnable/No Pass**；D-I 性能测量
仍 not-run。

### 8.2 测量协议

- 分位数统一 R-7 线性插值；报告样本数/min/p50/p95/max/mean；重尾加 p99；
  冷场景 n<30 时 p95 只作指示，门禁优先 p50/max + bootstrap CI。
- 环境块：CPU/RAM/OS/GPU/Node/worker artifact/commit/build mode/stack digest/
  solverId/version；缺环境块标 INVALID。
- 生产构建 + 隔离栈；dev server 数字只作诊断；jsdom/L1 不替代真栈。
- 先判正确性（status/DOF/零写/undo/身份），再判性能；正确性失败则整轮无效。
- 报告不得含 token/密钥/SAS/私有路径/客户几何；证据目录每轮独立、不覆盖。
- 私有 backend 的性能结果只能以脱敏聚合进入公开证据；不得写私有符号/路径/native
  构建细节。

### 8.3 测试矩阵

| 层 | 组 | 关键断言 |
|---|---|---|
| 单元 | IR 构造/parse | 禁止字段/未知键/非有限/缺 plane/tolerances/iterationBudget/draggedSet 负例；单位 canonical |
| 单元 | envelope/pins | echo 错、pin 错、journalSeq 不进 IR/hash/key、候选/最终哈希分离 |
| 单元 | 结果校验 | `validateSketchSolveResult` 正负例；tamper hash；ok/status/DOF 矩阵；over/failed 空 solved；conflictRank 排序；accepted 子集 |
| 单元 | 确定性 | 同请求 N 次；canonical 顺序置换；seed 策略；重启向量；跨平台容差等价 |
| 单元 | 错误映射 | backend 未知错误 → 稳定码；无原始 message/path 泄漏 |
| StandaloneDb/MS | 写路径 | 事务外求解；failed/over 零写；under 写且 outputEligible=false；stale base；draftKey→idMap；候选/最终哈希；journal 投影（类别级）；无 receipt/output |
| StandaloneDb/MS | 故障 | worker kill/timeout/cancel/queue；重启；租约/ACL 失败；冷开；无半写 |
| 真栈 e2e | commit/preview | 求解/保存/undo/重开；under 下游阻断；failed/over 零写/诊断；worker 崩溃 MS 存活 |
| 真栈 e2e | drag | 仅当 X-05 关闭后：帧零写、旧帧丢弃、松开一次 undo、stale session；未关闭时记 blocked |
| 真栈 e2e | capability | 无 worker/无能力 → fail-closed；不 legacy fallback；不假成功 |
| 性能 | PB-SK/FB | 按 D-I；未批准前只测；PB-SK-04 H 必须验证 |
| soak | 重复会话/崩溃 | 堆/句柄/队列/错误率；worker 重启不泄漏 |

### 8.4 确定性 golden vectors

```json
{
  "schema": "sketch-solver-golden-v1",
  "irVersion": "solver-neutral-sketch-ir-v1",
  "solver": { "id": "<solverId>", "version": "<solverVersion>" },
  "config": {
    "seedPolicyVersion": 1,
    "seed": 123456789,
    "solverLengthTolerance": "<pending>",
    "solverAngleTolerance": "<pending>",
    "iterationBudget": "<pending>"
  },
  "input": { "SolverNeutralSketchIR": "..." },
  "expected": {
    "status": "solved",
    "dof": 0,
    "outputEligible": true,
    "solvedHash": "sketch-solved-v1:...",
    "maxAbsGeometryDelta": 0
  }
}
```

规则：

- 只用公开/合成、脱敏草图；不含客户数据/私有 native 证据；
- vector 固定 artifact/config/seed；迭代次数不作跨版本硬断言；
- 同机重启要求 `solvedHash` 逐字节一致；跨平台比较几何 max abs 与 status/DOF，
  不要求 hash 一致；
- vector 变更需版本化并保留旧向量；不得用旧 vector 冒充新 backend 通过。
- 至少覆盖：solved 简单闭环、under（含 warm start 分支）、over 冲突、redundant、
  failed（不收敛）、不同容差/seed、拖动帧（如启用）、大量约束确定性排序。

### 8.5 证据状态

- 本文所有测试/性能/确定性项均为**计划**；未运行、未 PASS。
- shared 单测/parser 已有类别级证据，但不等于 solver worker/真栈/性能证据。
- AT-12/S-4 未批准前 Not Runnable/No Pass；A8/A10 在 X-05 关闭前不得 PASS。
- 私有实现/测试数字只按类别级引用，公开仓不写路径/源码/native 证据。

---

## 9. 选项、权衡与推荐

### 9.1 Port 面

| 选项 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. 直接以 shared IR 作为请求 | 最少类型 | 无 base pins/mode/deadline/correlation/session；无法 stale/取消/审计；IR 被传输语义污染 | 拒绝 |
| B. **内部 envelope + shared IR** | 语义与传输分离；可校验 pin；可扩展 mode/session；不新增公共 DTO | 需实现两层校验 | **推荐** |
| C. 公共 RPC 直接求解 | 调用简单 | 绕过 MS 写权威/ACL/租约；第二套建模 API；P0-05 风险 | 拒绝 |
| D. backend 专用 DTO | 映射直接 | SLVS 泄漏；GPL/句柄/版本耦合；不可替换 | 拒绝 |

### 9.2 执行拓扑

见 §3.1：in-process/worker_threads/通用 GS worker 均拒绝；**专用 worker 进程（可小池）**
推荐；外部分离服务未来可选。

### 9.3 求解事务位置

| 选项 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. EditTxn 内求解 | 事务内一致 | 长事务/租约；worker 故障/超时难零写；违反 Owner S-03 | 拒绝 |
| B. **事务外 draftKey 求解** | 短事务；失败零写；worker 隔离 | 候选/最终哈希不同；receipt 绑定延后 | **推荐（已由 Owner S-03 选定）** |
| C. 先分配 ID/短事务→求解→再写 | 最终 ID 求解 | 两事务；失败需墓碑/回滚；ID 泄漏面 | 拒绝 |

### 9.4 确定性策略

| 选项 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. backend 默认 RNG/插入顺序 | 无工作 | 不可复现；缓存/诊断不稳定 | 拒绝 |
| B. 固定 seed + canonical 顺序 | 简单可复现 | 欠定分支策略弱 | 最低要求 |
| C. **派生 seed + canonical 顺序 + 显式 warm start** | 可复现且支持拖动/分支 | 需 policy 版本化 | **推荐** |

### 9.5 拖动/验收启用

| 选项 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. 立即启用拖动 commit | 交互完整 | 违反 X-05；undo 不可逆；无 envelope | 拒绝 |
| B. **零写 preview solve（capability 门）** | 可验证 port/诊断 | 不是完整拖动 | **有条件建议**（SP-OD-06） |
| C. 完整 drag session | 目标能力 | 需 X-05/envelope/配额/undo | 后置（P2） |
| D. accept-as-driven/inference 随拖动 | 交互强 | 需显式命令/ADR/undo | 后置（P3） |

### 9.6 推荐组合

1. **内部 envelope + shared IR**，MS 双重校验，worker 只做语义求解。
2. **专用 worker 进程**（初始 1 warm），owner thread，每 worker 单 in-flight，
   有界队列，soft deadline + queued cancel + 硬 kill + 退避重启。
3. **事务外 solve-before-txn**，候选设计 draftKey；事务内 reparse/ID/写；失败零写。
4. **canonical 顺序 + 派生 seed + 显式 solver 容差/迭代预算**；重启 golden vectors。
5. **failed/over 零写；under 保存但 outputEligible=false；无假成功**。
6. **拖动/accept/inference 后置**；X-05 关闭前 A8/A10 不 PASS。
7. **Slvs GPL SaaS-only worker**；on-prem/客户端红线；Legal 未签。
8. **性能数值不做承诺**；先完成测量工具/隔离栈/基线，再请 Owner 批准 AT-12。

---

## 10. 开放 Owner/ARB 决策

> 以下均为本 DRAFT 的待决项；未决前不得由实现默认决定。

| ID | 决策 | 建议/默认 | 需谁决定 | 未决时行为 |
|---|---|---|---|---|
| SP-OD-01 | 拖动 p95/p99、commit 求解上限、队列/会话/帧率/实体/消息/内存配额、deadline/kill grace | 机制按本文；数值待定 | Owner（S-4/AT-12） | 只记录；AT-12 Not Runnable/No Pass；不得宣称交互达标 |
| SP-OD-02 | worker 池规模/租户隔离/同机或分离部署/资源限制 | 初始 1 warm worker，每 worker 单 in-flight | ARB/Platform/Security | 不得上线多租户/扩池 |
| SP-OD-03 | solver 容差默认值、iterationBudget 按 mode、`residualMax` 归一化语义 | 归一化残差 `rNorm<=1`；数值待定 | ARB/Solver owner（+ shared 澄清） | MS 不据 residualMax 重判 status；只校验信封 |
| SP-OD-04 | seed 派生 policy、欠定分支选择/anchor/preventFlip 语义 | §4.3 派生 seed + warm start | ARB/Solver owner | 不得用随机/插入顺序；不得宣称稳定分支 |
| SP-OD-05 | 跨平台/跨编译器确定性验收：bitwise vs 容差内等价 | 同机 bitwise；跨平台容差内 | ARB | 不得宣称跨平台 hash 一致 |
| SP-OD-06 | 是否允许零写 preview solve 先于拖动 commit 启用 | 有条件建议（capability 门） | Owner | 默认关闭；不得生成预览/提交 |
| SP-OD-07 | 拖动/accept-as-driven/推断的产品启用与顺序 | X-05 + envelope + 配额后再评估 | Owner/ARB | 全部后置；A8/A10 不 PASS |
| SP-OD-08 | solve receipt / solvedHash 与最终 `designHash` 的绑定；output/receipt 切片归属 | 候选/最终分离；receipt 延后 | Owner/ARB | 不得持久化 receipt/output；不得下游消费 |
| SP-OD-09 | port 内部码是否/何时进入公共错误码契约 | 先内部；公共 RPC 时 freeze | ARB/CCB | 不得把 `solver-port/*` 暴露给 web |
| SP-OD-10 | 持久 solve cache 作用域/保留/GC/租户/加密 | 本切片不授权持久 cache | ARB/Security | 只允许可选 in-memory 精确键；无持久 cache |
| SP-OD-11 | `SketchVertexRole` canonical union 与 `designHash` 严格 validator 的 shared 冻结 | 立即作为公共门 | ARB/shared CCB | 不得依赖顶层导出/宽松 validator；port 内部严格 |
| SP-OD-12 | `journalSeq` 缺失/可用语义与 CommandJournal 产品门 | 缺失即无 fencing；不合成 | Owner/ARB | 不得声称 stale-base 已由 journal 保护 |
| SP-OD-13 | under-constrained 输出是否允许“用户显式接受” | 默认 false；需新 ADR | Owner | 下游持续 fail-closed |
| SP-OD-14 | worker 日志/审计/遥测字段与保留 | 只记录脱敏元数据 | Security | 不得记录几何/用户数据/路径 |
| SP-OD-15 | `conflictRank` 的 `createdSeq` 来源：必须来自 CommandJournal/历史序，还是允许 canonical ID 兜底 | 有 journal 序时优先；无则 canonical ID 并标注 | ARB/设计 | 不得依赖未排序 diagnostics/插入顺序 |
| SP-OD-16 | 旧 worker-backed 求解路径/legacy 同步路径的退役/灰度 | 只读/灰度回退；不成为新契约 | ARB/Platform | 不得把 legacy 路径当 v2 生产 |

**实施门（前置于任何编码）**：

1. ADR-MAP-21（含本 port envelope）经 ARB 评审/更新；Owner S-03 的实现授权明确；
2. shared `SketchVertexRole` 联合冻结与 `designHash` 严格 validator 收紧（更新
   `rpc-validator-freeze`/X-31 记录）；
3. CommandJournal/token/`journalSeq` 产品门，或明确本切片无 journal fencing；
4. X-05 关闭或 HITL/可逆 op 方案；
5. S-4/AT-12 配额/超时/预算书面批准；
6. GPL/Legal/SBOM 门（至少不发布含 GPL 的客户端/on-prem 产物）；
7. 私有 schema/迁移评审与旧 fixture（v2 写路径启用前）。

---

## 11. 明确不宣称

- 本文不是 AIRR/ADR/接口冻结/schema 冻结/实现计划批准/产品授权/发布或 Gate 证据；
  不宣称 Owner/ARB 已批准本文任何选项。
- 不宣称生产 v2 solver port/worker/backend 已实现、可用、默认开启或通过测试；
  不宣称 legacy 同步求解器/旧 worker 路径可冒充 v2 生产。
- 不宣称 libslvs/SolveSpace 合规、绳墨（ShengMo）可用、on-prem/客户端可交付；
  许可项保持 blocked，Legal 未签。
- 不宣称拖动、preview、drag commit、accept-as-driven、推断、DOF 诊断或 undo 已实现/
  已启用；X-05 关闭前 A8/A10 不得 PASS。
- 不宣称 v2 `SketchOutput`/RegionId/SketchSolveReceipt/下游消费已实现；当前下游仍
  fail-closed。
- 不宣称 `journalSeq`/CommandJournal/Q-7 已产品化；缺失时无 journal fencing。
- 不宣称跨平台 bitwise 确定性；只承诺定义范围内可重复性。
- 不宣称任何性能/配额/延迟/SLO 已达标；D-I 数值 Pending、AT-12 Not Runnable/No Pass。
- 不宣称 shared `designHash` validator、`SketchVertexRole`、write gate、FeatureOp
  envelope 或版本握手已修复/已冻结。
- 不宣称任何私有实现/测试数字在公开仓可核验；私有事实只按类别级引用。
- 不改变 G0 NO-GO、G1 0/15、G2/G3、Stage 1、release 或 Legal 状态。

---

## 12. 公开参考

- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`
- `docs/architecture/AG1-OWNER-DECISIONS-2026-12-07.md`
- `docs/architecture/AG1-DRAFT-REDTEAM-2026-12-07.md`
- `docs/architecture/ADR-MAP-17-21-REDTEAM-2026-12-07.md`
- `docs/architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`
- `docs/architecture/ADR-G2-06-native-constraint-solver.md`
- `docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
- `docs/architecture/EXCEPTIONS.md`（X-05/X-08/X-11/X-31/X-34）
- `docs/architecture/N7-GPL-INTERNAL-USE-POSITION-2026-12.md`
- `docs/architecture/AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`（类别级）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`

---

*本文为 DRAFT（2026-12-08），Owner pending；仅公开、脱敏事实。未写产品代码、未改
shared/schema/RPC、未运行真栈/求解器、未 commit/push/release；不改变 Gate/Stage/许可/
Legal 状态。*
