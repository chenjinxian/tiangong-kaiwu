# G2 ARB 决策包（S3–S6 与 D-M0-1..9，2026-11-27）

> 状态：**Decision packet — Proposed（决策包·提议）；G2 未冻结（not frozen）；ARB 未签字
> （no ARB signature）；S-G2-01 Not run；G1 0/15。**
> 性质：供 owner/ARB 裁决的**输入材料**。本文不是 ADR、不是冻结记录、不是 Gate 通过记录、
> 不是契约变更，也不含任何签字/接受/会议结论。
> 范围：docs-only；不实现 manifest/生成器/表单/握手/迁移；不改 `@luban-cad/shared`、
> `LubanFeatureType`、RPC、schema、`interfaceVersion`、`opDsl`、包版本或任何产品代码。
> 证据边界：只用公开、脱敏事实；不含私有源码、密钥、native 构建证据、客户数据或宿主路径。
> 依据：[`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md) §1.2/§15、
> [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md)、
> [`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md)、
> [`G2-SPIKES-2026-11-24.md`](./G2-SPIKES-2026-11-24.md)、
> [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)、
> [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)。
> 状态上下文（只读引用）：[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §2/§9。

---

## 0. 本包怎么用

1. **只做整理，不做裁决。** 本文把 `FEATURE-MANIFEST-V0` §1.2 的 S3–S6 与 §15 的
   D-M0-1..9 变成逐项决策卡：问题、候选、v0 建议、失败判据、回滚/退出、依赖、影响仓、
   需要 ARB 裁决的点。
2. **建议选项全部转引自 v0 §15，不新增、不替换。** 本文不发明“更容易”的选项，也不
   弱化 ADR-G2-01 的决策或 G2 冻结计划的 Gate 条件。
3. **本文没有结论栏。** ARB 的 Accept/Conditional/Reject（按
   [`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md) §2.2
   的裁决词）必须由 ARB 按其流程单独记录；本包不预填结论、不预填日期/人名/角色签字，
   也不提供“会议纪要”。
4. **冻结判定独立于本包。** 即便 ARB 对全部 D-M0 项给出结论，只要 S-G2-01 无 PASS 证据
   或 G1 前置未满足，G2 仍不得标记 Frozen（见 §7）。
5. **权威顺序见 §6。** 本包与 ADR-G2-01、v0、G2 冻结计划冲突时，以上位文档为准；
   本包必须被修订而不是覆盖它们。

---

## 1. 状态板与不宣称

### 1.1 状态板（截至 2026-11-27）

| 项 | 状态 | 公开依据 |
|---|---|---|
| G2 契约冻结 | **未冻结（not frozen）** | G2 计划 §9 全部 Gate 项 **Not met**；v0 文首/§16 |
| ADR-G2-01 | **Proposed；not ARB-signed** | ADR 文首与 §7 |
| FEATURE-MANIFEST-V0 | **Proposed；未冻结/无实现** | v0 文首/§0/§16 |
| S-G2-01（Manifest dry-run） | **Not run** | `G2-SPIKES-2026-11-24.md` §3/§4；v0 §13 |
| 全部 G2 证据项（E-G2-01..11 / M0-E1..E10） | **Not run** | G2 计划 §8；v0 §13 |
| G1 Gate | **0/15** | `G0-GATE-REPORT-2026-11-24.md`；`P1-STATUS-2026-11-25.md` |
| Manifest / 生成器 / manifestHash / 握手 | **均无实现** | v0 §2 F8/F9；G2 计划 §3 B12 |
| 本任务对 shared/契约的变更 | **无** | 本文与 v0 均为 docs-only；接口冻结矩阵仍 1.85.0 / 1.1.0 |
| ARB 签字/接受/会议记录 | **无** | 本包不包含、也不生成这些记录 |

### 1.2 明确不宣称（详见 §8）

- 不宣称 **G2 冻结**、**ADR 批准**、**manifest 实现或铺开**、**G1 通过**、**契约变更**、
  **任何签字/会议结论**。
- 不宣称 S1/S2 事实勘误已使 G2 达标；不宣称包版本已对齐；不宣称草图 params 已版本化；
  不宣称 manifest 已覆盖 21 类型。

---

## 2. 事实基线（2026-11-27 复核）

> 本节是**审计事实**，不是完成状态。S1/S2 是 2026-11-25 D2 已改变的事实，属**事实勘误**
> （不需 ARB，也不改 ADR 决策/冻结条件）；S3–S6 是**提议/未决/范围缩减**（需 ARB）。

### 2.1 S1/S2：事实勘误，不需 ARB

| # | 2026-11-24 陈述 | 当前事实（2026-11-26/27） | 公开证据 | ARB？ |
|---|---|---|---|---|
| S1 | `LubanFeatureType` 21 类型，`opDsl.FEATURE_TYPES` 只有 20 项，缺 `draft` | `opDsl.FEATURE_TYPES` 已为 **21/21**（含 `draft`）；`opDsl.test.ts` 编译期穷举覆盖 | `luban-cad/packages/shared/src/opDsl.ts`；`opDsl.test.ts`；[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §2 | **否**（事实勘误） |
| S2 | `opDsl.test.ts` 不在默认 typecheck include | `packages/shared/tsconfig.test.json` 已 include `src/opDsl.test.ts`；`shared test` 先 `tsc -p tsconfig.test.json` | 同上 | **否**（事实勘误） |

**边界**：S1/S2 只关闭两条**证据事实**，使“类型/opDsl 子门”当前可通过；它们**不**实现
manifest、**不**满足 21/21 manifest 覆盖（M0-E1 Not run）、**不**改变 `strict:false`
（F5）、**不**改变 Gate 结论。ADR-G2-01 与 G2 计划中的 2026-11-26 勘误注只修正事实，
不改决策、Proposed 状态、冻结条件或 Gate 状态。

### 2.2 F1–F12 摘要（v0 §2，2026-11-27 复核）

| # | 事实 | 公开证据/位置 | 对本包的含义 |
|---|---|---|---|
| F1 | `LubanFeatureType` 共 21 项（含 `draft`） | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | manifest 必须 21/21；`type` 闭集 |
| F2 | `opDsl.FEATURE_TYPES` 21/21（含 `draft`） | `luban-cad/packages/shared/src/opDsl.ts`；P1-STATUS §2 | 类型/opDsl 子门当前可过；manifest 全等门未实现，仍不得手写新增 |
| F3 | `LubanFeatureRpcInterface.interfaceVersion = "1.85.0"` | 同 F1 源文件 | 运行时握手的版本锚点之一 |
| F4 | `@luban-cad/shared` 包版本仍为 `1.0.0` | `luban-cad/packages/shared/package.json` | 与 interfaceVersion 未对齐；握手/发布前必须解决（D-M0-3） |
| F5 | `shared` 仍 `strict:false` | `luban-cad/packages/shared/tsconfig.json` | strict 门未通过（G2 出口条件，不在 D-M0-1..9 内） |
| F6 | `FeatureTreeEntry.params` 仍为 `unknown`；无 `paramsVersion` | `LubanFeatureRpcInterface.ts`；G2 计划 B4 | D-M0-2 的定位置；读取面必须先兼容 legacy |
| F7 | `FeatureFormFieldKind` 仅 `number/json/boolean/edgeRefs/faceRefs/readonlyText`；`getFeatureFormModel` 在前端无消费 | `LubanFeatureRpcInterface.ts`；公开树检索 | formSchema v0 是目标契约，不是现状（D-M0-4） |
| F8 | 无机器可读 Feature Manifest / 生成器 / manifest hash | 公开树无对应文件 | v0 是设计稿；S-G2-01 Not run |
| F9 | 无运行时 manifest 握手；`contract-freeze.json` 只冻结 RPC 接口源文件 token 流 | `scripts/check-contract-freeze.mjs`、`contract-freeze.json` | 握手与 manifest hash 需独立实现（D-M0-6/D-M0-8）；不能把现有冻结门当 manifest 门 |
| F10 | 每 FeatureType 仍跨 9+ 手写注册点 | G2 计划 B3；`08-ARCHITECTURE-EXTENSIBILITY.md` §4.3 | manifest 的目标是消除多事实源；v0 只定义边界 |
| F11 | 单输出/线性 `orderKey`；无显式 inputs/outputs/DAG | G2 计划 B5；ADR-G2-02 | v0 只声明端口信封，不实现执行器；D-M0-9 只解决锚定表达 |
| F12 | G1 Gate 0/15；G2 未冻结；ARB 未签字 | `G0-GATE-REPORT-2026-11-24.md`；P1-STATUS | 本包不得 enforce/冻结/铺特征 |

### 2.3 三个版本锚点现状（v0 §8.1）

| 锚点 | 当前值 | 状态 |
|---|---|---|
| `interfaceVersion` | `1.85.0` | 存在；由 `LubanFeatureRpcInterface` 静态字段与 `contract-freeze.json` 冻结 |
| `manifestHash` | 无 | 无 manifest/生成器；S-G2-01 Not run |
| `sharedPackageVersion` | `1.0.0` | 与 `interfaceVersion` 未对齐；D-M0-3 未决 |

> 复核方式：2026-11-27 只读检查上述公开源码/配置；本任务未运行会改变状态的 Spike，
> S-G2-01 保持 **Not run**。

---

## 3. S1–S6 分类

| # | v0 分类 | 是否需 ARB | 绑定 D-M0 | 本包处理 |
|---|---|---|---|---|
| S1 | 事实勘误 | **否** | — | §2.1 |
| S2 | 事实勘误 | **否** | — | §2.1 |
| S3 | **提议**（paramsVersion 位置） | **是** | D-M0-2 | §4 S3 |
| S4 | **提议**（formSchema v0 字段集） | **是** | D-M0-4 | §4 S4 |
| S5 | **保留未决**（manifest 存储形态） | **是** | D-M0-1 | §4 S5 |
| S6 | **范围缩减提议**（sketch params 延后） | **是** | D-M0-5 | §4 S6 |

---

## 4. S3–S6 范围决定卡

> 每张卡只说明 v0 的提议与其边界，不代表 ARB 已接受。失败判据/回滚均以“当前无实现、
> 无数据变更”为前提；不得把撤销文档提议写成“代码回滚”。

### S3 — `paramsVersion` 固定在 `params.paramsVersion`（顶层整数）

| 项 | 内容 |
|---|---|
| 提议 | 持久化 params 内的版本字段固定为 `params.paramsVersion`（顶层整数）；新写携带当前 `paramVersion`；缺失 = legacy 1；未知高版本 fail-closed；不进入 `FeatureOp` 顶层，也不进入 `FeatureTreeEntry` 顶层（v0 §7.1）。 |
| 绑定 D-M0 | **D-M0-2**（位置）；与 D-M0-7（迁移实现所有权）共同决定迁移链的可执行性。 |
| 为什么不能被读作已批准 | ADR-G2-01 §2.3 只规定“字段位置由实现决定，但必须在 params 文本内且旧代码可忽略”；v0 §7.1 是 **v0 的提议（需 ARB）**，不是本决策包的提议；v0 文首/§16 明确 **Proposed**；无 ARB 签字、无实现。把 S3 读作已批准，等于把附录提议当成 ADR 决策。 |
| 失败判据 | 选到 params 外（违反 ADR §2.3）；解析/持久化往返丢字段；未知高版本按 legacy 1 或当前 schema 猜测；读旧写新时静默改写；缺失/非法值未被稳定拒绝。 |
| 回滚/退出 | 当前无代码/数据，撤回提议即回到 ADR §2.3 的“位置未定”约束；ADR 已定的 legacy 1/fail-closed 语义保留。任何后续实现必须通过 `(type, N→current)` 迁移与双读证据（M0-E4/M0-E5），否则该选型失败。 |
| ARB 提问 | 是否接受“params 顶层整数”，还是选择 params 内其它兼容位置；并确认不得移到 `FeatureTreeEntry` 顶层或文档级注册表。 |

### S4 — formSchema v0 最小字段集

| 项 | 内容 |
|---|---|
| 提议 | 采用 v0 §5.4 的 `FormField` 字段集与 `kind` 枚举（`number/integer/boolean/string/select/edgeRefs/faceRefs/readonlyText`），含 `labelKey/unit/default/enum/min/max/group/visibleWhen/readOnly/helpKey`；明确这是 **v0 子集**，不是最终 FormRuntime API。 |
| 绑定 D-M0 | **D-M0-4**。 |
| 为什么不能被读作已批准 | ADR-G2-01 §8 明确 formSchema 字段集合**未决**；F7 显示现状只有 6 个 kind 且 `getFeatureFormModel` 前端零消费；v0 §5.4 自称“目标契约，不是现状”。无 ARB 签字、无 UI/表单实现。 |
| 失败判据 | 为表单先造完整 UI/FormRuntime 框架；`kind` 与 `paramsSchema` 类型不相容；`unit` 不是登记单位；`default` 不通过 schema；`visibleWhen` 引用运行时全局状态；隐藏字段绕过 schema 校验；manifest 与手写字段表双源。 |
| 回滚/退出 | 若 ARB 不接受最小子集：保留旧 `FeatureFormModel`/6 kind 与手写 UI，pilot 不启动；若 pilot 失败：切回旧 UI，不删旧字段表、不改旧数据（v0 §11 阶段 4 回滚）。当前无代码/数据可回滚。 |
| ARB 提问 | 在“v0 最小子集 / 完整 FormRuntime / 沿用旧 6 kind”中选定；若选最小子集，确认 §5.4 不变量可被生成器与 pilot 校验，且不得宣称 FormRuntime 已完成。 |

### S5 — manifest 存储形态（保留未决）

| 项 | 内容 |
|---|---|
| 提议 | v0 **不裁决** manifest set 的存储位置；只约束属性：单一来源、构建期可读、离线可校验、hash 可复现（v0 §4.1）。 |
| 绑定 D-M0 | **D-M0-1**（shared JSON / 后端生成产物 / 构建期合并）。 |
| 为什么不能被读作已批准 | ADR-G2-01 §8 把 manifest 存储形态列为**未决**；v0 §4.1 明示“不是已提交文件、不是最终存储位置”；位置由实现评审决定。把 S5 读作“已选定 shared JSON”或“已选定后端生成”均为无依据。 |
| 失败判据 | 出现第二事实源；离线不能校验；生成依赖网络/时钟/宿主路径；hash 不可复现；只由后端远程 schema 充当唯一来源（ADR §3 方案 D 已拒绝）；选定 shared 位置却绕过契约变更流程。 |
| 回滚/退出 | 当前无 manifest/生成器可回滚；若未决，保持手写面为现状，生成器/产物只能停留临时目录（v0 §11 阶段 0/1）。若选定位置后被发现违反 §4.1，必须在合并前撤回该选择，不得用 CI 比对长期替代单一来源。 |
| ARB 提问 | 三个候选中选哪一个；如何把 §4.1 四项属性映射到可执行证据（M0-E1 hash 向量、M0-E3 dry-run diff、离线校验）；若在 shared，是否按 shared 契约变更流程登记。 |

### S6 — sketch params 版本化延后（范围缩减提议）

| 项 | 内容 |
|---|---|
| 提议 | v0 只覆盖 21 个 FeatureType 的 **feature params**；草图参数版本化延后到单独的 sketch manifest/契约条目（v0 §7.7）。 |
| 绑定 D-M0 | **D-M0-5**。 |
| 为什么不能被读作已批准 | ADR-G2-01 §2.3 的目标包含“特征/草图 params”；v0 §1.2/§7.7 明示这是 **S6 范围缩减提议（需 ARB）**，不是 ADR 已批准的裁剪。未获批准前不得宣称 ADR §2.3 已完整实现，也不得宣称草图 params 已版本化。 |
| 失败判据 | 把“延后”读作“已批准”；宣称草图已版本化；把只覆盖 feature 的 v0 标为满足 ADR §2.3 全文；没有后续 owner/入口/启动条件就把范围缩减写成永久决定。 |
| 回滚/退出 | 若 ARB 拒绝缩减：v0 不能按现范围冻结，必须把 sketch 纳入或由 ARB 指定独立 ADR/计划，冻结延后；若接受：记录显式范围决定与后续承接的 owner/入口，草图在单独批准前保持未版本化。当前无代码/数据可回滚；草图为现状（无 `paramsVersion`），不改旧草图数据。 |
| ARB 提问 | Accept/Conditional/Reject S6；若 Conditional，写出可验证的后续条件（sketch manifest/ADR/owner/证据），并把“不覆盖 sketch”写入冻结边界。 |

---

## 5. D-M0-1..9 决策卡

> 每张卡的“候选选项”“建议”“失败判据”均为 **v0 §15 原文转引**，不是 ARB 决定；
> 回滚/退出与依赖按现有 ADR/计划/v0 的回滚与变更流程展开，不新增方案。

### D-M0-1 — manifest 存储位置

| 项 | 内容 |
|---|---|
| 决策问题 | Manifest Set 的权威存储位置是什么，且如何满足 v0 §4.1 的单一来源、构建期可读、离线可校验、hash 可复现？ |
| 候选选项（v0 §15） | ① shared JSON；② 后端生成产物；③ 构建期合并。 |
| 建议选项（v0 §15 原文；非裁决） | 机器可读 JSON + 生成器；位置由实现评审定，但必须满足 §4.1 属性。 |
| 失败判据（v0 §15） | 出现第二事实源；离线不能校验。 |
| 回滚/退出 | 当前无实现、无文件，不存在数据/代码回滚。未决或退回时保持 S5 未决；所有生成器/产物只能停留临时目录，不得进入产品路径。若选定后违反 §4.1（第二来源、需联网、hash 不可复现），在合并前撤回该选择并重新评审；不得用 CI 比对长期替代单一来源。退出条件：ARB 记录位置 + §4.1 四项属性各自的可执行校验。 |
| 依赖 | **S-G2-01**（M0-E1 hash 可复现、M0-E3 dry-run diff 0 必须以该位置为输入）；**ARB 裁决**；**shared 变更流程**（若选 shared JSON：`CONTRACT-CHANGE-BOARD.md` 受理、版本 bump、冻结矩阵/`contract-freeze.json`、双端同批）。 |
| 影响仓 | 公共 `luban-cad`（`packages/shared` 若承载）；私有后端（若生成/校验）；`apps/web`（消费）；公共 CI/脚本；release manifest（记录同一 hash）。 |
| 需要 ARB 的裁决点 | 在三个候选中选定一个，并把 §4.1 四项属性逐项映射到 M0-E1/M0-E3/离线校验命令；明确该位置是否构成 shared 契约变更。未选定前不得声称 manifest 有最终位置。 |

### D-M0-2 — `paramsVersion` 位置

| 项 | 内容 |
|---|---|
| 决策问题 | 持久化 params 内的版本字段的确切位置是什么？必须满足 ADR §2.3（在 params 文本内、旧代码可忽略），并支持读取/写回往返不丢。 |
| 候选选项（v0 §15） | ① `params.paramsVersion` 顶层；② params 内嵌套 envelope；③ params 文本内其它兼容位置。**`FeatureTreeEntry` 顶层与文档级注册表被 ADR §2.3 排除。** |
| 建议选项（v0 §15 原文；非裁决） | **params 顶层整数**（v0 §7）。 |
| 失败判据（v0 §15） | 选 params 外 = 违反 ADR §2.3；解析/持久化丢字段。 |
| 回滚/退出 | 当前无实现；未决时保持 F6 现状（`params: unknown`、无版本字段）。若 ARB 选嵌套 envelope，v0 §7.1/§7.3/§8.2 的所有字段路径与示例必须在实现前修订（仍在 params 内）。无论选哪种，必须通过读取→校验→写回→再读往返（M0-E4/M0-E5），否则该选型失败；不得回填旧数据或改 `FeatureTreeEntry` 形状。 |
| 依赖 | **S-G2-01**（manifest 的 `paramVersion` 与迁移 fixture 需位置假设）；M0-E4/E5；**ARB**；**shared 变更流程**（`FeatureParams`/schema 类型或 `paramsVersion` 字段属 shared 契约；新增 typed 字段须 bump + 双端发布）。 |
| 影响仓 | shared（类型/DSL 载荷）；私有后端（zod/持久化/evaluator）；`apps/web`（表单/DSL 往返）；iModel 旧数据读取路径；release（版本锚点）。 |
| 需要 ARB 的裁决点 | 选定唯一位置并确认在 params 文本内；明确拒绝 `FeatureTreeEntry` 顶层/文档级注册表；记录 legacy 1 与未知高版本 fail-closed 的验收证据（M0-E4/E5）。 |

### D-M0-3 — 包版本与 `interfaceVersion` 对齐

| 项 | 内容 |
|---|---|
| 决策问题 | 如何建立 `@luban-cad/shared` 包版本与 `interfaceVersion` 的**机器可检查**对齐，使 enforce 前能阻断版本漂移？当前 1.0.0 vs 1.85.0。 |
| 候选选项（v0 §15） | ① 同步 SemVer；② 显式契约版本字段；③ release 映射校验。 |
| 建议选项（v0 §15 原文；非裁决） | 显式机器可检查机制（v0 §8.4；其中列 A/B/C 三类示例，§15 未在 A/B/C 中单选）。 |
| 失败判据（v0 §15） | 只靠文档/人工记忆。 |
| 回滚/退出 | 机制落地前，`package-version-mismatch` 只进诊断/发布门，不单独触发运行时 fail-closed（v0 §8.4/§10）；运行时聚合判定仍是 `interfaceVersion + manifestHash`。若选定机制误伤配对发布，可回退到 release 映射校验；不得声称包版本已对齐。若新增包字段后被撤销，须走 shared 变更流程并更新冻结矩阵。 |
| 依赖 | **S-G2-01**（manifestHash/配对发布证据的前提）；D-M0-6（握手）；M0-E7/M0-E10；**ARB**；**shared 变更流程**（方案②改 package/契约元数据）；release manifest/CI。 |
| 影响仓 | shared（包元数据/版本）；私有后端；web；release/CI。 |
| 需要 ARB 的裁决点 | 在 A/B/C（或可证明等价的机器可检查机制）中选定，并记录 enforce 前的校验命令与证据；明确机制落地前包版本不一致不单独 fail-closed。 |

### D-M0-4 — formSchema v0 字段集

| 项 | 内容 |
|---|---|
| 决策问题 | v0 formSchema 的字段集合与 `kind` 枚举取哪一档？是 v0 最小子集、完整 FormRuntime，还是沿用旧 6 kind？ |
| 候选选项（v0 §15） | ① 最小子集；② 完整 FormRuntime；③ 沿用旧 6 kind。 |
| 建议选项（v0 §15 原文；非裁决） | v0 §5.4 最小子集。 |
| 失败判据（v0 §15） | 为表单先造完整 UI 框架。 |
| 回滚/退出 | 若不接受最小子集：保持旧 `FeatureFormModel`/6 kind 与手写 UI，pilot 不启动；若 pilot 失败：切回旧 UI，不删旧字段表、不改旧数据（v0 §11 阶段 4）。当前无代码/数据可回滚。退出条件：所选档位的字段/kind 不变量可被生成器与 pilot 校验，且不宣称 FormRuntime 已完成。 |
| 依赖 | **S-G2-01**（formSchema 生成/校验）；**ARB**；**shared 变更流程**（若改 `FeatureFormFieldKind`/表单 DTO）。 |
| 影响仓 | shared（form model）；web（表单）；私有后端（表单元数据生成/校验）；测试。 |
| 需要 ARB 的裁决点 | 选定档位；若选最小子集，确认 `kind`/`unit`/`default`/`visibleWhen`/`readOnly` 不变量与 pilot 边界；若选完整 FormRuntime，须另立 ADR，不在 v0 内实现。 |

### D-M0-5 — v0 是否缩减 ADR-G2-01 §2.3 的 sketch 部分（S6）

| 项 | 内容 |
|---|---|
| 决策问题 | v0 是否只覆盖 feature params 而把 sketch params 版本化延后？若延后，如何显式记录并由谁承接？ |
| 候选选项（v0 §15） | ① v0 只覆盖 feature + 显式范围缩减（需 ARB）；② v0 同时覆盖 feature + sketch（符合 ADR 全文）；③ 独立 ADR 承接 sketch。 |
| 建议选项（v0 §15 原文；非裁决） | 先提交 S6 范围缩减供 ARB；未批准前不得宣称 ADR §2.3 已完整实现。 |
| 失败判据（v0 §15） | 把延后读作已批准；宣称草图已版本化。 |
| 回滚/退出 | 若拒绝缩减：v0 不能按现范围冻结，必须把 sketch 纳入或由 ARB 指定独立 ADR/计划，冻结延后；若接受：记录显式范围决定、后续 owner/入口/启动条件，草图在单独批准前保持未版本化。当前无代码/数据可回滚。 |
| 依赖 | **S-G2-01**（只覆盖 21 feature 类型，不含 sketch）；**ARB**；**shared 变更流程/新 ADR**（sketch manifest 契约）；后续草图迁移需 AIRR。 |
| 影响仓 | shared（sketch params/DTO）；私有后端（草图持久化/迁移）；web（草图 UI）；文档/能力账本。 |
| 需要 ARB 的裁决点 | 对 S6 给出 Accept/Conditional/Reject；若 Conditional，写出可验证的后续条件（独立 sketch manifest/ADR/owner/证据），并把“不覆盖 sketch”写入冻结边界。 |

### D-M0-6 — 握手严格度与旧客户端

| 项 | 内容 |
|---|---|
| 决策问题 | 运行时握手的严格度与旧客户端兼容窗口如何定？何时从 shadow 进入 enforce，无 hash 的旧客户端如何处理？ |
| 候选选项（v0 §15） | ① 立即 enforce；② 发布窗口 shadow；③ 永久兼容。 |
| 建议选项（v0 §15 原文；非裁决） | 发布配对 + 先 shadow 后 enforce；enforce 下无 hash 一律按不匹配，不设人工例外。 |
| 失败判据（v0 §15） | 旧客户端被静默放行或误杀无回滚。 |
| 回滚/退出 | 开关回 `FEATURE_CONTRACT_HANDSHAKE_MODE` 的 `off` 或 `shadow`、`FEATURE_CONTRACT_READONLY_MODE=off`；不得自动迁移/改写 params；回滚不删旧路径（v0 §12.2）。enforce 误杀配对发布时回 shadow 并登记；旧客户端被静默放行视为失败并修复，不得以“本地可过”替代配对验证。 |
| 依赖 | **S-G2-01**（无 manifestHash 就无握手对象）；M0-E7；D-M0-3；**ARB**；**shared 变更流程**（若握手 metadata 进入 RPC/`interfaceVersion`）；release/部署。 |
| 影响仓 | shared；私有后端/MS；web；release/部署。 |
| 需要 ARB 的裁决点 | 选定 enforce 时机；确认“enforce 下无 hash = 不匹配、读只读仅经审计窗口、无口头例外”，并明确 stop-ship 条件与回滚开关。 |

### D-M0-7 — 迁移实现所有权

| 项 | 内容 |
|---|---|
| 决策问题 | `(type, from→to)` 迁移由谁实现，如何保证双端/离线一致且不出现两份行为？ |
| 候选选项（v0 §15） | ① shared 纯函数；② 私有后端；③ 双端各一份。 |
| 建议选项（v0 §15 原文；非裁决） | 单一实现 + manifest 引用 `key`；不双写。 |
| 失败判据（v0 §15） | 双端迁移行为不一致。 |
| 回滚/退出 | 缺失/失败迁移 = fail-closed（`migration-missing`/`migration-verify-failed`），旧行保持只读；不批量改写、不删历史（v0 §5.11/§7.5/§12.2）。若所有权变更（如从后端迁到 shared），走 shared 变更流程并保留同一 `key`/测试向量。 |
| 依赖 | **S-G2-01**（migrations 表与旧 fixture）；M0-E4/E5；**ARB**；**shared 变更流程**（若 shared 纯函数）；私有后端实现。 |
| 影响仓 | shared（若纯函数）；私有后端；web（读取旧 params 的兼容路径）；测试/CI。 |
| 需要 ARB 的裁决点 | 选定唯一实现所有权；manifest 只引用稳定 `key`；明确“双端各一份”不可接受（除非仍保持单一事实源且有等价性证据）；回滚为只读 fail-closed。 |

### D-M0-8 — manifest hash 在 `contract-freeze.json` 的扩展形态

| 项 | 内容 |
|---|---|
| 决策问题 | manifest hash 以什么形态进入 `contract-freeze.json`？**冻结位置已由 ADR-G2-01 §2.4 第 4 项固定为 `contract-freeze.json`（v0 §8.5 同述）；hash 始终写入该清单，不迁移冻结位置。** |
| 候选选项（v0 §15） | ① 顶层 `manifest` 段；② 每 contract 条目内字段；③ 冻结清单引用独立构建信息文件（hash 仍写入 `contract-freeze.json`，文件仅为来源）。 |
| 建议选项（v0 §15 原文；非裁决） | 顶层 `manifest` 段（含 `hashNormalization` + 值）；release manifest 记录同一值。 |
| 失败判据（v0 §15） | 设第二个冻结位置/把 hash 移出清单；无法机器校验；用 RPC hash 冒充。 |
| 回滚/退出 | 工具扩展失败则撤回扩展 PR，保留当前 RPC-only 冻结（1.85.0/1.1.0 两条 hash，未漂移）；不得宣称 manifest hash 已冻结。release manifest 不是第二冻结位置；hash 仍写入 `contract-freeze.json`。退出条件：`check-contract-freeze` 能机器校验 manifest hash，且 release manifest 记录同一值。 |
| 依赖 | **S-G2-01**（目前无 manifest/hash）；**ARB**；**契约板/shared 变更流程**（`contract-freeze.json` 与发布契约字段属契约板受理面；若 hash 进入 shared 构建信息，另按 shared 变更流程）；变更须与双端 PR 同批、`--update` 不在 CI 运行；release manifest/发布门。 |
| 影响仓 | 公共 `scripts/check-contract-freeze.mjs`、`contract-freeze.json`、CI；release 清单/发布门；未来 manifest 生成器。 |
| 需要 ARB 的裁决点 | 选定扩展形态；确认 hash 仍写入 `contract-freeze.json`、`hashNormalization` 与值可机器校验、release manifest 记录同一值；明确拒绝第二冻结位置。 |

### D-M0-9 — chain-ordering/anchor 的 envelope 表达

| 项 | 内容 |
|---|---|
| 决策问题 | 当 target 输入 inactive、但仍需为链排序保留既有 `targetBodyId` 时，如何表达“只锚定、不写回”，而不把 `targetBodyIds` 误当锚定？ |
| 候选选项（v0 §15） | ① target `InputDecl.anchorWhen`（v0）；② 独立 `anchorBodyId`（需 shared 变更）；③ 禁止锚定（需迁移）。 |
| 建议选项（v0 §15 原文；非裁决） | `anchorWhen`：仅 target inactive + 单个 `targetBodyId`；`targetBodyIds` 不授权。 |
| 失败判据（v0 §15） | 写回/锚定混淆；未声明锚定被接受；把 `targetBodyIds` 当锚定。 |
| 回滚/退出 | 若拒绝 `anchorWhen`：选“禁止锚定”或独立 `anchorBodyId`（后者走 shared 变更）；当前 legacy 链排序不得被解释为 target 写回；target inactive 且无 `anchorWhen` 时携带 `targetBodyId(s)` 必须拒绝（v0 §5.2 负例）。若 pilot 发现混淆，停止 pilot，回到现有单输出/线性链行为；不改旧 params。 |
| 依赖 | **S-G2-01**（InputDecl 校验/负例）；M0-E8；**ARB**；**shared 变更流程**（仅 `anchorBodyId` 或 FeatureOp envelope 变更）。 |
| 影响仓 | shared（FeatureOp envelope，若选②）；私有后端（evaluator/排序）；web（链排序/树）；manifest schema。 |
| 需要 ARB 的裁决点 | 选定一种表达；确认 `anchorWhen` 仅 target inactive、单个 `targetBodyId`、`targetBodyIds` 永不授权；把三类负例（inactive 无 `anchorWhen` 携带 key；`targetBodyIds` 当锚定；非 target 带 `anchorWhen`）列为验收阻断项。 |

---

## 6. 权威顺序与交叉引用

### 6.1 权威顺序（冲突时从高到低）

| 层 | 文档 | 作用 | 冲突处理 |
|---|---|---|---|
| 1 | [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md) | 决策权威（为什么单一 manifest、为什么有 `paramsVersion`） | 本文/v0 必须修订，不得覆盖或弱化 ADR |
| 2 | [`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md) | 冻结条件、Gate 与证据要求 | **冻结计划条件 > v0 附录**；v0 必须修订以符合计划 |
| 3 | [`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md) | ADR 的附录/字段级契约（16 字段、版本、迁移、握手、失败、回滚） | 在 1/2 之下；字段级细节以本文为参考，但不得与其上位冲突 |
| 4 | [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) + shared 变更流程 | 任何 shared/schema/FeatureOp/native/公共 REST/冻结清单变更的唯一受理与批准入口 | 任何契约变更必须走该流程；本包与 D-M0 结论都不构成批准 |
| 5 | 本文 | 决策输入/阅读辅助 | 仅整理问题；与以上任一冲突时以以上为准 |

### 6.2 交叉引用规则

1. **ADR-G2-01 > FEATURE-MANIFEST-V0。** v0 不得删除 ADR 字段、不得改写 ADR 决策；
   冲突时 v0 必须修订。
2. **G2 冻结计划条件 > v0 附录。** v0 的采用顺序/证据计划必须服从计划 §1.1/§8.1 的
   冻结判据；不能用 v0 的“评审就绪判据”（§13.1）替代冻结判据（§13.2）。
3. **契约变更只走契约板/shared 流程。** 任何 D-M0 选择若触及 `@luban-cad/shared`、
   FeatureOp/params、schema、native、公共 REST、`contract-freeze.json`，必须先按
   `CONTRACT-CHANGE-BOARD.md` 受理，满足版本 bump、冻结矩阵/`contract-freeze.json`
   更新、双端/多端同批发布、旧 fixture 双读与回滚；本包不授予任何豁免。
4. **sketch 版本化仍是显式 S6 范围缩减，未批准。** 不得把 v0 的“仅 feature”读作
   ADR-G2-01 §2.3 已完整实现；任何“草图已版本化”的表述均为不实。
5. **事实勘误不改变决策。** ADR-G2-01 与 G2 计划的 2026-11-26 勘误只修正事实
   （opDsl 21/21、`opDsl.test.ts` 入 typecheck），不改 Proposed 状态、冻结条件或 Gate；
   S1/S2 不进入 ARB 议程。
6. **[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) 仍是版本登记处。**
   当前 1.85.0 / 1.1.0；本包不更新该矩阵、`contract-freeze.json` 或任何 hash。

---

## 7. ARB 会议最小输入清单

### 7.1 最小必需输入

| # | 输入 | 当前状态（2026-11-27） | 为什么必需 |
|---|---|---|---|
| 1 | **本决策包** | Proposed input；无结论/无签字 | 把 S3–S6、D-M0-1..9 变成可逐项裁决的问题 |
| 2 | [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md) | **Proposed；not ARB-signed** | 决策权威；S3–S6/D-M0 的上位约束 |
| 3 | [`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md) | **Proposed；未冻结/无实现** | 字段级契约、失败语义、回滚与 §15 原始选项/建议 |
| 4 | **S-G2-01 证据** | **Not run；无证据** | 冻结硬前置；不得用本包/v0/设计文档替代 |
| 5 | **G1 状态** | **0/15** | 冻结计划的硬前置（§2.1）；G1 未过时 G2 只能 Pre-freeze |

**辅助材料（只读，不构成冻结证据）**：`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`
§1.1/§8.1（冻结判据）、`G2-SPIKES-2026-11-24.md`（S-G2-01 定义与失败动作）、
`CONTRACT-CHANGE-BOARD.md`（变更流程）、`INTERFACE-FREEZE-MATRIX.md`（版本/冻结规则）、
`P1-STATUS-2026-11-25.md` §2/§9（现状）。

### 7.2 冻结规则（不可绕过）

1. **无 S-G2-01 证据 → 不能冻结。** S-G2-01 当前 **Not run**；不得把
   “本包已整理全部决策项”写成“S-G2-01 已通过”，也不得用单元桩/临时 harness/
   “本地可过”替代。
2. **G1 前置未满足 → 只能 Pre-freeze。** 按 G2 计划 §2.1，身份/归因、不可变账本、
   会话隔离、版本打开语义、CI/契约门等未通过时，G2 不得正式冻结。
3. **ARB 签字 + 证据等级 → 才能 Frozen。** 按计划 §1.1/§8.1：单一来源、版本锚点、
   兼容语义、双读、失败语义、证据（至少 L1 + L2 或 L3）、回滚、Owner/ARB；
   未签字只能保持 Proposed。
4. **本包不预判裁决。** ARB 的结论（Accept/Conditional/Reject）由其按流程记录；
   任何在 S-G2-01 之前给出的结论只能是 Proposed/Conditional，不能写成 Frozen/Approved。
5. **决策不等于实现。** 即便 ARB 接受某项，也不授权改 shared/契约/产品代码；
   实现必须先经契约板/ADR 流程，并附旧 fixture、双端发布与回滚证据。

---

## 8. 明确不宣称

| 不宣称 | 事实 |
|---|---|
| **G2 已冻结** | **否**；G2 计划 §9 全部 Gate 项 Not met；S-G2-01 Not run；v0 文首/§16 |
| **ADR-G2-01 已批准** | **否**；Proposed，not ARB-signed；无签字 |
| **Manifest 已实现/已铺开** | **否**；无机器可读 manifest/生成器/hash/握手（F8/F9）；无 21 条 manifest 条目 |
| **G1 已通过** | **否**；0/15 |
| **发生了契约变更** | **否**；`interfaceVersion` 仍 1.85.0，shared 包仍 1.0.0，`contract-freeze.json` 两条 hash 未漂移；本任务未改 shared/FeatureType/RPC/schema/opDsl/包版本/代码 |
| **存在 ARB 签字/接受/会议记录** | **否**；本包不含、也不生成签字、日期、人名、角色结论或纪要 |
| **Gate 状态已改变** | **否**；G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始 |
| **Manifest 已覆盖 21 类型** | **否**；F2 的 21/21 是类型/`opDsl` 事实，不是 manifest 覆盖（M0-E1 Not run） |
| **包版本已对齐** | **否**；1.0.0 vs 1.85.0；D-M0-3 未决 |
| **草图 params 已版本化** | **否**；S6 是未批准的范围缩减提议；v0 只覆盖 feature params |
| **新增 FeatureType / 功能铺开** | **否**；本包未新增类型、未改 UI/表单/DSL/求值 |
| **生产可用 / Onshape 全量** | **否**；本包不构成发布、Gate 或产品能力证据 |

> 引用本包时必须同时带上：**Decision packet — Proposed；G2 未冻结；ARB 未签字；
> S-G2-01 Not run；G1 0/15。** 任何省略这些状态的引用都应被视为断章取义。

---

## 9. 决策依赖关系（组织建议，不是新决策）

| 组 | 包含 | 作用 |
|---|---|---|
| Manifest schema 成形 | D-M0-1、D-M0-2、D-M0-4、D-M0-7、D-M0-9 | 决定 manifest 集合/字段/迁移/锚定的可评审形态；影响 S-G2-01 fixture 的验收口径 |
| 范围完整性 | D-M0-5（S6） | 决定 v0 是否可声称满足 ADR §2.3；拒绝缩减则冻结延后 |
| 握手/冻结工具 | D-M0-3、D-M0-6、D-M0-8 | 决定 enforce、包版本对齐与 manifest hash 冻结形态 |
| 独立硬前置 | **S-G2-01 PASS**、**G1 前置**、**ARB 签字** | 不与任何 D-M0 结论互相替代；缺一不可冻结 |

> 本表只表达“哪些决定影响哪些契约面”，不规定 ARB 与 Spike 的先后顺序；冻结必须
> 同时满足 §7.2 的全部条件。

---

## 10. 来源映射

| 本文内容 | 落回来源 |
|---|---|
| 状态 banner / 不宣称 | ADR-G2-01 文首/§7；v0 文首/§0/§16；G2 计划文首/§9；G2 Spikes §3/§7；P1-STATUS §9 |
| S1/S2 事实勘误 | v0 §1.2；ADR-G2-01 2026-11-26 勘误注；G2 计划 2026-11-26 勘误注；P1-STATUS §2 |
| F1–F12 | v0 §2；公开源码（`luban-cad/packages/shared/...`）；G2 计划 §3 |
| S3 提议 | v0 §1.2、§7.1；D-M0-2 |
| S4 提议 | v0 §1.2、§5.4；D-M0-4 |
| S5 未决 | v0 §1.2、§4.1；D-M0-1；ADR §8 |
| S6 范围缩减 | v0 §1.2、§7.7；D-M0-5；ADR §2.3 |
| D-M0-1..9 问题/候选/建议/失败判据 | v0 §15（原文）；§4.1/§4.2/§5.4/§7/§8/§12（回滚与依赖） |
| D-M0 回滚/退出 | v0 §7.5/§12；ADR §5.2；G2 计划 §10.3 |
| 权威顺序 | v0 §1.1；ADR 文首；G2 计划 §1.1/§8.1；契约板 §5/§7；冻结矩阵 §2/§4.1 |
| ARB 最小输入/冻结规则 | G2 计划 §2.1/§1.1/§8.1；G2 Spikes §3；G0 Gate 报告/P1-STATUS |
| 非目标/边界 | v0 §14/§16；ADR §2.6；G2 计划 §7；G2 Spikes §7；契约板 §1 |

---

## 11. 文档状态与后续

1. 本文是 **Decision packet — Proposed**；不随 ARB 之外的任何单方编辑改变结论。
2. 任何 D-M0/S3–S6 决定若被 ARB 接受，必须转化为对应的 ADR 修订/字段契约修订/
   契约板条目；**不能只改本包**。
3. 任何 shared/FeatureType/RPC/schema/`interfaceVersion`/`opDsl`/包版本/代码变更
   必须先走 [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) 与
   [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) 的流程；本包不提供
   任何预批准。
4. 冻结状态的唯一合法来源是 G2 计划 §1.1/§8.1 的判据 + S-G2-01 PASS + G1 前置 +
   ARB 签字；本包永远不能替代其中任何一项。

### 关联文档

- 决策：[`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md)
- 字段契约：[`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md)
- 冻结计划：[`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md)
- Spike：[`G2-SPIKES-2026-11-24.md`](./G2-SPIKES-2026-11-24.md)
- 契约流程：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)
- 冻结矩阵：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)、
  [`contract-freeze.json`](./contract-freeze.json)
- 发布：[`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)、
  [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md)
- 状态：[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md)、
  [`TEAM-BOARD-2026-11-25.md`](./TEAM-BOARD-2026-11-25.md)
- Gate：[`G0-GATE-REPORT-2026-11-24.md`](./G0-GATE-REPORT-2026-11-24.md)
