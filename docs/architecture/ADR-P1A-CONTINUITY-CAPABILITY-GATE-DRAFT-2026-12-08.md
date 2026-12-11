# ADR（Draft）— P1-A G1/G2/G3 连续性能力门

- 标题：P1-A 草图连续性（Tangent G1 / Curvature G2 / Flow G3）的 solver
  capability descriptor、conformance 向量、能力探测、启用/拒绝、UI gating 与
  诊断
- 日期：2026-12-08
- 版本：Draft v2（2026-12-08 强化：能力标志、conformance 向量、SK-K10/K14/K15
  error/undo/conflict 缺口）
- 状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08；
  K10 G1 only；G2/G3 仍 gated；不是实现授权/证据、不改变 Gate。** 决定记录：
  `ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`。
- 关联：`AIRR-P1A-SOLVER-WORKER-2026-12-08.md`（S3）、
  `AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md`（SK-K04/K14/K15）、
  `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R12：G1 现在；G2/G3 按能力门）、
  `docs/parity/phase1-parity-matrix.json`（SK-K10/K14/K15）、
  `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`（reviewed/
  not accepted，error/undo 缺口）、`docs/architecture/EXCEPTIONS.md`（X-08
  solver artifact 许可，另由 Legal/发布门处理）
- 影响仓：shared（capability/contract）、私有 modeling-server（worker/
  handshake/conformance）、web（gating/诊断）；`viewer`/`editor`/`itwinjs-core`/
  `imodel-native` 预期不改

> **状态语义**：本文的“提议/草案/候选”均不是批准、不是实现授权、不是冻结；
> “conformance 计划”不是已通过；“capability 字段”不是已实现；“G1 交付范围”
> 不是已交付。任何实现/启用须另行 ADR/CCB/Owner 批准。
>
> **Owner 2026-12-08（D-R12）**：**G1 现在交付；G2/G3 仅在 S3 solver 能力/
> spike/conformance 通过后启用；未通过保持 gated，不假实现**。本 ADR 只定义
> “能力门”如何工作，不宣称任何 solver 已支持 G2/G3。
>
> **Gate 不变**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release.**

---

## 1. 背景与范围

- shared v2 已含 `SKETCH_CONTINUITY_LEVELS = G1/G2/G3`；`tangent`=G1、
  `curvature`=G2、`flow`=G3；solver-neutral IR 已可携带 continuity。
- 当前 Normal/Curvature/Flow gated；后端求解能力未验证；G2/G3 可能依赖
  spline/conic 控制点、数值稳定性和求解器支持。
- W0-A `SK-K10`（Normal）、`SK-K14`（Curvature/G2）、`SK-K15`（Flow/G3）均为
  `reviewed`、**不是 accepted**；`acceptanceStatus` 仍 `not-started`；
  **error/undo 未采集，冲突/冗余未采集**；未 accepted 不得标 `F`。
- 不能把 G2/G3 静默降级为 G1 或普通相切；不能在能力未知时假 full。

### 1.1 术语边界（关键）

| 概念 | 含义 | 本 ADR 关系 |
|---|---|---|
| G1 | 相切连续（tangent） | 连续性 level；唯一当前交付范围（D-R12） |
| G2 | 曲率连续（curvature） | 连续性 level；conformance 通过前 gated |
| G3 | 流/曲率变化率连续（flow） | 连续性 level；conformance 通过前 gated |
| Normal 约束（SK-K10） | 线-曲线/曲线-平面法向，**不是 G1/G2/G3 连续性 level** | 独立 capability flag；同样受 fail-closed/error/undo/conflict 契约约束 |
| Tangent/Curvature/Flow 约束 kind | shared 已有约束 kind，可请求对应 level | 求解映射由 S3；本 ADR 只定义门 |

> 本 ADR 覆盖 G1/G2/G3 能力门，并把 SK-K10 Normal 的 error/undo/conflict 作为
> **同一诚实性契约下的独立能力**纳入 conformance；不得把 Normal 冒充 G2/G3，
> 也不得把 G2/G3 降级成 Normal/Tangent。

范围：capability descriptor、探测/握手、conformance 向量、启用/拒绝、失败码、
UI gating、事务/undo/conflict、证据/回滚。
非范围：具体 solver 算法/数值实现；solver artifact 选型；libslvs/绳墨许可结论
（X-08 另处理）；G2/G3 的产品承诺。

---

## 2. 决策驱动

1. **能力诚实**：只有 solver artifact 实际支持且 conformance 通过的 level 才可
   启用；不得静态假定。
2. **不可假约束/不可假状态**：G2/G3 不得静默降级 G1；不得伪造 solved/DOF/
   连续 glyph/Region。
3. **fail-closed/零写**：不支持/失败/冲突一律零设计写、零部分输出；可诊断/可
   恢复。
4. **可复现**：capability/artifact/digest/conformance/容差/seed 可追溯；版本
   变化重跑。
5. **1:1**：G1/G2/G3 与 Normal 的选择/错误/undo/conflict/glyph 以 Onshape live
   `SK-K10/K14/K15` 为准。
6. **UI 诚实**：未支持时禁用/说明，不静默隐藏或自动切换 level。
7. **事务一致**：一次约束创建/编辑 = 一个 EditTxn；失败零写；undo 组。
8. **证据边界**：私有 solver 证据不入公共仓；公共仓只放脱敏结论/指针。

---

## 3. 提议决策（Draft）

| ID | 提议 | 理由 |
|---|---|---|
| K-01 | G1 为当前唯一交付范围；G2/G3 保持 gated 直到 capability+conformance+live+Owner 全部通过 | D-R12；不假实现 |
| K-02 | G2/G3 由 **solver capability descriptor + conformance** 决定，不在 shared/前端静态假定 | 能力可变/私有 solver |
| K-03 | descriptor 字段：schemaVersion、solverId/version、artifactDigest、interfaceVersion/buildId、supportedContinuity、continuityByEntityKind、supportedConstraints、control point 上下限、tolerances、deterministic、conformance suite/result digest、flags、签名/有效期（可选） | 可审计/可重放 |
| K-04 | 能力探测：worker 启动握手返回 descriptor；MS 校验 schema/digest/签名/有效期；web 只接收脱敏 projection；不得前端硬编码 | 单一权威 |
| K-05 | conformance 套件版本化；G1/G2/G3 × line/arc/spline/conic/bezier/ellipticalArc × 合法/非法/控制点不足/offset spline/wrong-kind/determinism/zero-write/undo/conflict；required 全过才启用 | 通过才启用 |
| K-06 | 任一 required conformance 向量失败 → **该 level 整体 off**；Phase 1 不做“部分实体 kind 启用”；不得放宽断言/开发模式绕过 | 诚实/简单 |
| K-07 | offset spline 不支持 G2/G3；控制点不足/类型不符/选择非法 fail-closed；conic/bezier/ellipticalArc 支持边界按 descriptor + live | 语义边界 |
| K-08 | 未支持/未启用时写入/求值返回稳定 **`sketch/continuity-unsupported`**（含 detail reason），零写、零 output、零 constraint | fail-closed |
| K-09 | 区分 unsupported / invalid-selection / solve-failed / conflict：独立稳定码；不得把求解失败/冲突伪装成 unsupported 或成功 | 诊断诚实 |
| K-10 | UI 按 capability 显示/禁用/说明；未支持时不静默隐藏（Onshape live 若证明隐藏则按 live）；不得自动降级 level | 1:1/诚实 |
| K-11 | G2/G3 启用需 **conformance + SK-K14/K15 live accepted（或 Owner 批准的 blocked-evidence）**；Normal 需 SK-K10 live + 独立 flag；conformance 单独不足以标 F | 1:1 + 求解 |
| K-12 | capability/artifact/digest/suite 变化 → 重新 conformance；旧结果/缓存不消费；conformance 结果绑定精确 digest | 可复现 |
| K-13 | 事务：一次 constraint 创建/编辑=一 EditTxn；失败零写；preview 零写；undo 组 S2-06；solver 不自动翻转 driving | P0-10 |
| K-14 | 回滚：per-level flag off；既有 G2/G3 约束保留但求值/输出 gated；不得静默降级/删除/改写；显式用户动作 | 数据安全 |
| K-15 | capability/conformance/证据入私有受控库；公共仓只放脱敏结论/指针；签名/摘要/时间/操作者可审计 | P0-07 |
| K-16 | 性能/取消：5k 约束、1k 实体、continuity 残差/诊断、queued cancel 零半写；数值 Pending | 可运维 |
| K-17 | 不可假约束：禁止 G2/G3→G1/Tangent/Normal 的静默映射；禁止 fake glyph/status/DOF；未通过只标 gated/partial | 核心红线 |
| K-18 | Normal（SK-K10）为独立 capability flag，不与 G2/G3 捆绑；其 error/undo/conflict 向量必须通过 | 术语边界 |
| K-19 | release 级启用需 Owner 书面批准 + CCB/配对发布 + 回滚演练；本 ADR 不授权 | 发布门 |
| K-20 | 不申请新 P0 例外；如需按 `EXCEPTIONS.md` 登记 | 规则 |

---

## 4. Capability 模型与探测

### 4.1 Descriptor 草案（字段以实现 schema 为准）

```ts
type ContinuityLevel = "G1" | "G2" | "G3";

interface SolverContinuityCapability {
  readonly schemaVersion: string; // e.g. "solver-capability/1" (草案)
  readonly solverId: string;
  readonly solverVersion: string;
  readonly artifactDigest: string;
  readonly interfaceVersion: string;
  readonly buildId: string;
  readonly deterministic: boolean;

  /** level 级开关；必须与 conformance/flags 同时满足。 */
  readonly supportedContinuity: Readonly<Record<ContinuityLevel, boolean>>;

  /** 仅列实际支持组合；未列=不支持；不做通配推断。 */
  readonly continuityByEntityKind: Readonly<
    Partial<Record<SketchEntityKind, readonly ContinuityLevel[]>>
  >;

  /** Normal/Tangent/Curvature/Flow 等约束 kind 的实际支持。 */
  readonly supportedConstraints: readonly SketchConstraintKind[];

  readonly minControlPoints?: Readonly<Partial<Record<SketchEntityKind, number>>>;
  readonly maxControlPoints?: Readonly<Partial<Record<SketchEntityKind, number>>>;

  readonly tolerances: {
    readonly linear: number;
    readonly angular: number;
    readonly curvature?: number;
    readonly flow?: number;
  };

  readonly conformance: {
    readonly suiteVersion: string;
    readonly resultDigest: string;
    readonly vectorsPassed: number;
    readonly vectorsFailed: number;
    readonly generatedAt: string; // ISO-8601
  };

  readonly flags: {
    readonly g1: boolean;
    readonly g2: boolean;
    readonly g3: boolean;
    readonly normal: boolean;
    readonly tangent: boolean;
  };

  /** 可选：发布级签名/有效期；缺失时 release 不得启用。 */
  readonly capabilitySignature?: string;
  readonly expiresAt?: string;
  readonly notes?: string;
}
```

> 字段/位置/命名以实现 schema 与实现级 ADR 为准；本草案不冻结。descriptor 不得
> 携带私有源码路径/构建日志/密钥。

### 4.2 能力探测与权威链

1. worker 启动 → 加载 solver artifact → 读取/计算 descriptor。
2. MS 校验：schema 版本、`artifactDigest` 与实际 artifact 一致、
   `interfaceVersion`/build、签名（release 必须）、有效期、字段完整性。
3. MS 获取/运行 conformance：结果必须绑定 `artifactDigest + suiteVersion`；
   过期/不匹配 → 重跑或 off。
4. MS 计算 **effective capability**：
   - level 启用 = descriptor 支持 ∧ conformance required 全过 ∧ flag on ∧
     Owner 批准记录 ∧ live 证据 accepted/批准的 blocked-evidence；
   - 任一不满足 → 该 level off；Normal 同理使用独立 flag 与 SK-K10 证据。
5. MS 向 web 提供 projection：`{level, enabled, reasonCode, entityKinds,
   solverVersion, conformanceVersion}`；**不暴露 solver 内部细节/路径**。
6. web 不得自行计算/硬编码 capability；projection 变化需刷新 UI。

### 4.3 默认与变更

- 所有 flag 默认 **off**（含 G1；G1 是交付范围，不是已启用）。
- 升级/重启不得自动开启 G2/G3；必须重新 conformance + Owner 批准。
- capability 过期/签名失效/探测失败 → 所有 G2/G3 off，G1/Normal 按各自门；
  不静默继续。
- 跨 solver/跨 artifact 不混用 conformance 结果。

---

## 5. Conformance 套件（草案）

### 5.1 向量

| ID | Level/能力 | 输入 | 期望 |
|---|---|---|---|
| CAP-V01 | 全局 | descriptor | schema/必填/类型/枚举合法；无通配 |
| CAP-V02 | 全局 | artifact digest 不匹配 | 所有 level off；零写 |
| CAP-V03 | 全局 | conformance suite/digest 不匹配 | 重跑或 off；旧结果不消费 |
| CAP-V04 | 全局 | 签名缺失/过期（release） | off；不得 release 启用 |
| CAP-V05 | 全局 | web projection | 无前端硬编码能力；禁用原因可见 |
| G1-V01 | G1 | line+arc/curve | tangent；status/DOF 正确 |
| G1-V02 | G1 | line+spline | tangent；控制点足够 |
| G1-V03 | G1 | arc+spline | tangent；合法 |
| G1-V04 | G1 | spline+spline | tangent；合法 |
| G1-V05 | G1 | 非法选择/类型不符 | 明确失败；零写 |
| G1-V06 | G1 | 过约束/冲突 | conflict；零写；不 fake solved |
| G1-V07 | G1 | 应用后 undo | 一次 undo 恢复；无残留 |
| G1-V08 | G1 | 同输入冷开/重启 | 同结果/容差内；hash 可复算 |
| G2-V01 | G2 | spline+spline | curvature 连续；无 fake G1 |
| G2-V02 | G2 | conic+curve | 按 descriptor：支持则 G2；否则 unsupported |
| G2-V03 | G2 | 控制点不足 | `sketch/continuity-unsupported`（insufficient-control-points） |
| G2-V04 | G2 | offset spline | **拒绝**；零写 |
| G2-V05 | G2 | 不支持实体/类型 | unsupported；零写 |
| G2-V06 | G2 | 过约束/冲突 | conflict；零写；状态诚实 |
| G2-V07 | G2 | 应用后 undo | 一次 undo 恢复；无残留 |
| G2-V08 | G2 | 同输入冷开/重启 | 同结果/容差内；hash 可复算 |
| G3-V01 | G3 | spline+spline（控制点足够） | flow 连续；无 fake |
| G3-V02 | G3 | 偏移样条 | **拒绝**；零写 |
| G3-V03 | G3 | 控制点不足/阈值以下 | unsupported；零写 |
| G3-V04 | G3 | conic/其他实体 | 按 descriptor+live；否则 unsupported |
| G3-V05 | G3 | 不支持实体/类型 | unsupported；零写 |
| G3-V06 | G3 | 过约束/冲突 | conflict；零写 |
| G3-V07 | G3 | 应用后 undo | 一次 undo 恢复；无残留 |
| G3-V08 | G3 | 同输入冷开/重启 | 同结果/容差内；hash 可复算 |
| N-V01 | Normal | line+spline / curve+plane | 法向应用；glyph/status 正确 |
| N-V02 | Normal | 非法选择/类型不符 | 明确失败；零写 |
| N-V03 | Normal | 应用后 undo | 一次 undo 恢复；无残留 |
| N-V04 | Normal | 过约束/冲突 | conflict；零写 |
| E-V01 | 全局 | 任一失败/不支持 | 零设计写、零 output、零部分 constraint |
| E-V02 | 全局 | 任一失败/不支持 | 无 fake glyph/status/DOF/Region；不降级 level |
| E-V03 | 全局 | UI gating | 禁用/说明与 projection 一致；不自动切换 level |

### 5.2 通过标准

- CAP + E 向量是所有 level 的全局前置；任一失败 → 全部 G2/G3 off（G1/Normal
  按各自门）。
- 对 G2-V02/G3-V04（conic 等边界实体）：descriptor 声明支持时按几何 PASS；
  声明不支持时必须稳定返回 `sketch/continuity-unsupported` 且零写；两种结果都
  必须与 descriptor/live 一致，不能“声明不支持但实际假 G2/G3”。
- 某 level 的 required 向量全部 PASS 才可启用；任一 FAIL → 该 level off。
- Phase 1 不做“部分实体 kind 启用”；descriptor 列出的支持组合必须全部通过；
  未列组合视为不支持。
- 连续性判定：tangent/curvature/flow 的数值残差、容差、DOF/status、glyph
  必须记录并可复算；不得只检查“返回 ok”。
- 失败/冲突/undo 向量必须真实执行（真栈/StandaloneDb + worker），不得用 mock
  代替；不得改断言放水/跳过。
- 记录：solverId/version/artifact digest、interface/build、suiteVersion、
  fixture hash、seed/tolerance、结果、操作者、日期；证据入私有受控库。

---

## 6. 启用/拒绝流程与失败码

### 6.1 流程

1. worker 启动/重载 → descriptor。
2. MS 校验 descriptor + artifact + 签名/有效期。
3. MS 获取/运行 conformance（绑定 digest）。
4. 计算 effective capability；写审计。
5. 若 level off → 该 level 的创建/编辑/求值请求直接拒绝。
6. 若 level on 但选择/控制点/类型不符 → 明确失败。
7. 若求解失败/冲突 → 明确失败/冲突；零写；不返回假成功。
8. UI 按 projection gating；错误/undo/冲突与 live 一致。

### 6.2 失败码（草案，未冻结）

| 代码（草案） | 触发 | 行为 |
|---|---|---|
| **`sketch/continuity-unsupported`** | level off、descriptor 不支持、实体 kind 不支持、控制点不足、offset spline、conformance 未过、artifact/digest 不匹配、握手失败 | fail-closed；零写/零 output/零 constraint；诊断 detail；不降级 |
| `sketch/continuity-invalid-selection` | 选择/类型/数量不合法 | 拒绝；零写；UI 选择提示 |
| `sketch/continuity-solve-failed` | 数值不收敛/求解失败/超时 | 零写；诊断；不 fake solved；可重试/调整 |
| `sketch/continuity-conflict` | 过约束/冗余/冲突 | 零写；冲突诊断；不自动翻转 driving |
| `sketch/continuity-capability-mismatch` | descriptor/artifact/interface/签名不匹配 | fail-closed；全部 G2/G3 off；审计 |

`sketch/continuity-unsupported` 的 detail reason 至少包含：

```ts
type ContinuityUnsupportedReason =
  | "capability-missing"
  | "level-disabled"
  | "entity-kind-unsupported"
  | "insufficient-control-points"
  | "offset-spline-unsupported"
  | "conformance-failed"
  | "artifact-mismatch"
  | "capability-handshake-failed";
```

> 最终代码/字段/schema 以实现 ADR/CCB 与 live 为准；本表不冻结。诊断可带
> solverId/version/artifact digest/conformance 版本；不得带私有路径/源码。

### 6.3 不可假约束（硬红线）

- 不得把 G2/G3 映射为 G1/Tangent/Normal 后仍标 G2/G3。
- 不得在 unsupported/失败时返回 `solved`、full DOF、正常 glyph 或可消费 output。
- 不得在 UI 显示“成功”后后端零写/降级。
- 不得用 legacy 求解结果/上一帧/部分解冒充当前。
- 不得用“开发模式/内部开关”绕过 conformance 后对用户启用。

---

## 7. UI gating 与诊断

| 场景 | UI 行为（草案） | 约束 |
|---|---|---|
| level off / capability 缺失 | 工具禁用并说明原因；是否隐藏按 Onshape live | 不静默隐藏/不自动切换 |
| 实体 kind 不支持 | 选择后明确错误；不生成约束 | 不 fake glyph |
| 控制点不足 | 明确提示；不应用 | 不降级 G1 |
| offset spline G2/G3 | 明确不支持 | 不近似 |
| 求解失败 | 错误/可重试；零写 | 不 fake solved |
| 冲突/过约束 | 冲突诊断/Constraint manager；不自动翻转 driving | 与 live 一致 |
| undo | 一次 undo 恢复整次应用 | 无残留/半成功 |
| capability 变化/过期 | 刷新 gating；既有约束标记 unsupported | 不静默删除/改写 |

- web 只消费 projection；不得在前端硬编码 `solverSupportsG2`。
- 诊断文案/颜色/glyph 位置以 SK-K10/K14/K15 live 为准；FreeCAD/planegcs 仅
  算法参考，不作规范。
- 未支持时不得显示 G2/G3 的“成功 glyph”或 solved 状态。

---

## 8. 数据、事务、undo 与冲突

- continuity 是约束属性/设计事实；solved 结果/DOF/诊断/glyph 是派生。
- 一次 constraint 创建/编辑 = 一 EditTxn；preview 零写；失败零写；undo 组
  S2-06；不得半成功/残留约束。
- 求解器永不自动翻转 driving/driven；accept-as-driven 显式（S3/S4-diagnostics）。
- 冲突/冗余/部分冗余状态必须来自求解结果；不得伪造。
- 既有 G2/G3 约束在 capability 丢失/flag off 时：
  - 保留 persisted 数据，不删除/不改写为 G1；
  - 打开/求解返回 `sketch/continuity-unsupported`，output 不 eligible；
  - UI 标记 unsupported 并说明；用户显式删除/改为 G1 后才可继续；
  - capability 恢复且 conformance 通过后可恢复求解；不自动重绑/降级。
- Normal（SK-K10）同上，但由独立 normal flag 控制。
- 版本升级/迁移不得把 G2/G3 静默降级；旧文档 fixture 必须覆盖。

---

## 9. 证据、安全、性能与回滚

### 9.1 证据/provenance

- descriptor 与 conformance 结果绑定 artifact digest/suiteVersion；记录
  fixture hash、seed、tolerance、结果、日期、操作者。
- release 级 descriptor 必须签名/可验证；无签名/过期 → G2/G3 off。
- 私有证据（solver 日志/artifact/路径）不入公共仓；公共仓只放脱敏结论/指针。
- 审计：请求 level、entity kind、capability、reason、conformance 版本、零写
  结果、耗时；不含私有源码/几何/用户数据。

### 9.2 安全

- 不信任前端上报的 capability；以 MS/worker 握手为准。
- descriptor/conformance 文件按受控资产处理：完整性/签名/权限；不得运行期
  从网络拉取。
- worker 崩溃/超时/篡改 → fail-closed、零写、审计；不消费旧帧。
- solver artifact 许可（如 libslvs GPL/X-08）另由 Legal/Release 门处理；本 ADR
  不构成许可结论。

### 9.3 性能

- 5k 约束/1k 实体求解/诊断/continuity 残差；queued cancel ≤100ms 且零半写
  （已批准硬不变量）；其余 p50/p95/内存/配额 Pending。
- 不得阻塞 MS 事件循环；不得用未测量数字宣称达标。
- conformance 套件运行时间/CI 预算需定义；不得因慢而跳过。

### 9.4 回滚

| 场景 | 行为 |
|---|---|
| level flag off | 该 level 请求 `sketch/continuity-unsupported`；零写；既有约束保留但 gated |
| artifact 回退 | 只接受曾对同一 digest conformance 通过的 artifact；旧缓存/结果不消费 |
| conformance 失败 | level off；不启用部分能力；不降级 |
| live 证据被撤回/未 accepted | level off/gated；不得标 F |
| solver 许可/发布门失败 | 不启用；不打包；按 X-08/Legal/Release 处理 |
| 文档含 G2/G3 但能力不可用 | 只读/诊断/gated；不删数据、不改写、不伪造成功 |

---

## 10. SK-K10 / SK-K14 / SK-K15 证据缺口

> 三行当前均 `reviewed`（Owner 2026-12-08 确认，**无第二人复核**）、
> **不是 accepted**；`acceptanceStatus=not-started`；error/undo 未采集，
> 冲突/冗余未采集。下表是本 ADR 的启用门，不得用 conformance 结果替代 live
> 1:1。

| 行 | 当前证据 | 缺口 | 需要的 live/conformance | 启用条件 |
|---|---|---|---|---|
| SK-K10 Normal | 人工应用成功：line 对 spline 法向、glyph 可见；无错误弹窗 | **error/undo** 未采集；冲突/非法选择未采集；平面/曲线组合未全采 | N-V01..V04 + SK-K10 error/undo/conflict/glyph live | normal flag + conformance + SK-K10 accepted/批准的 blocked-evidence + Owner |
| SK-K14 Curvature (G2) | 两条 spline G2、几何改变、glyph 可见；无错误弹窗 | **error/undo** 未采集；冲突/控制点不足/offset spline/实体边界未采集 | G2-V01..V08 + SK-K14 error/undo/conflict live | descriptor 支持 G2 + G2 conformance 全过 + flag + SK-K14 accepted/批准 blocked-evidence + Owner |
| SK-K15 Flow (G3) | 两条 spline G3 flow glyph 可见；无错误弹窗 | **error/undo** 未采集；控制点阈值/offset spline/实体边界未采集 | G3-V01..V08 + SK-K15 error/undo/conflict live | descriptor 支持 G3 + G3 conformance 全过 + flag + SK-K15 accepted/批准 blocked-evidence + Owner |

补充：

- SK-K10 的 Normal 不是 G1/G2/G3 level；不得因 G1 交付而自动启用 Normal。
- SK-K14/K15 的“人工应用成功”不等于失败/undo/冲突语义已证；不得标 F。
- 任何 live 捕获必须包含：失败 UI/文案、undo 深度/一次恢复、冲突/冗余诊断、
  驱动/从动状态；否则只能 gated/blocked-evidence。
- FreeCAD/planegcs 行为不作规范；Onshape live 是唯一 1:1 源。

---

## 11. 测试/验收（草案）

- **单元/契约**：descriptor schema/枚举/无通配；projection；reason code；
  unsupported/invalid/solve-failed/conflict 区分；零写。
- **StandaloneDb/真栈**：G1/G2/G3 × 实体组合；控制点不足/offset spline/
  wrong-kind；conflict/over/redundant；undo 一次恢复；冷开/重启；hash/DOF。
- **Conformance**：CAP/E/G/N 向量；同 artifact 双跑；跨版本不消费旧结果；
  签名/过期；失败注入。
- **UI**：gating/禁用原因/不自动切换/fake glyph 负例；diagnostics 与 projection
  一致。
- **Live 1:1**：SK-K10/K14/K15 error/undo/conflict/glyph；未 accepted 不得 F。
- **性能**：5k 约束/1k 实体；cancel ≤100ms 零半写；p50/p95 Pending。
- **回滚**：flag off/artifact 回退/既有约束 gated；不删数据/不降级。
- **安全**：capability 篡改/伪造/过期；前端伪造请求；私有证据不泄露。
- **许可/发布**：solver artifact/SBOM/Legal/CCB；本 ADR 不作为许可结论。

---

## 12. 开放问题

1. capability descriptor 由谁生成/签名；artifact digest/interfaceVersion 来源；
   release 签名/有效期策略。
2. conformance fixture/容差/G3 控制点阈值/suite 版本化；CI 运行预算。
3. G2/G3 在 conic/bezier/ellipticalArc/offset spline 的支持边界；live 证据。
4. Normal 与 G1 的语义/UI/flag 关系；SK-K10 是否也需 G1 conformance。
5. Owner 批准记录/worker flag/RPC/interfaceVersion bump/配对发布。
6. 既有文档在 capability 丢失时的 UI/编辑/输出/undo 细节。
7. 冲突/冗余/部分冗余/accept-as-driven 与 S4-diagnostics 的接口。
8. 性能数值/配额/大草图；跨平台确定性。
9. 公共仓脱敏结论与私有证据指针的格式。
10. 是否需要新 P0 例外（当前不申请）。

---

## 13. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用。
- 不宣称 solver 支持 G2/G3；当前 Curvature/Flow 仍 gated；Normal 仍 gated。
- 不宣称 G1 已交付/已启用；G1 只是当前交付范围，flag 仍默认 off，需实现/
  conformance/Owner。
- 不宣称 SK-K10/K14/K15 已采集/已接受；W0-A 仍 reviewed/not accepted，
  accepted=0；error/undo/conflict 未采集。
- 不宣称 conformance 套件已运行/已通过；本 ADR 只定义计划。
- 不宣称 solver artifact/许可/SBOM 已合规；X-08/Legal/Release 另处理。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。**
