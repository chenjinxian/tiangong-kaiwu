# AIRR-EXTRUDE 阻塞项解决记录（BLK-01..BLK-04，2026-12-12）

> **状态：文档修订记录（Document Revision Only）。**
>
> 本文件记录对独立评审 `docs/superpowers/specs/2026-12-11-airr-extrude-review.md`
> 的 4 个 Blocking（BLK-01..BLK-04）及相关批准前置的文档层处理，以及
> AIRR 修订位置。**本文件不是 AIRR/ADR/CCB/ARB/Owner 批准，不是接口冻结，
> 不是实现授权，不是证据验收，不是发布结论；不修改产品代码、契约、schema、
> native、测试或冻结记录，不 commit/push。**
>
> Gate 快照（2026-12-12，逐字保持不变）：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
> accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> - 被修订对象：`docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md`
>   （2026-12-12 修订；仍为 Draft / Proposed）
> - 评审依据：`docs/superpowers/specs/2026-12-11-airr-extrude-review.md`
>   （2026-12-12 评审；Conditional，4 Blocking）
> - 参考基线：`docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`、
>   `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
>   `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（`PartStudio/extrude`
>   行）、`docs/parity/part-studio-interface-registry.json`（只读）、
>   `docs/superpowers/specs/2026-12-11-{p02-n-kernel-plan,p04-b-evaluator-plan,
>   p05-b-sketch-plan,p15-fine-task-assignment,vertical-slice-1-plan}.md`

---

## 1. Owner 指令（2026-12-12）

1. 按独立评审建议解决 4 个 blocking；允许修订 AIRR 文本。
2. 正式 CCB/ARB 签收仍待；不得把文档修订写成已批准、已签收、已冻结、
   已实现或已支持；不得伪造证据。
3. 首切片 Gate 姿态、live 证据、undo 验收层、批准前置必须写入 AIRR，
   并保持产品默认 v1、v2 消费 default off。
4. Gate 保持：**G0 NO-GO、G1 0/15、full=0、无 release**。
5. 不修改产品代码；不 commit/push。

---

## 2. 逐 Blocking 解决表

| 编号 | 评审发现的阻塞点（摘要） | AIRR 修订位置 | 文档层解决动作 | 文档层判定 | 仍需外部动作（不是本文可关闭） |
|---|---|---|---|---|---|
| **BLK-01** | `RegionRefV2` 目标路径与 `SKETCH_V2_FEATURE_CONSUME=off` 冲突；无法判断 A2 是产品路径、测试栈还是 legacy 桥 | 文首修订注；§0.3；§1.2 A2/A4/A6；§3.1 Region 身份两行；§5.3 RegionRefV2/legacy 行；**§5.3.1 新增 gate 姿态表**；§11 | 明确首切片 gate 姿态：**产品默认 `SKETCH_V2_FEATURE_CONSUME=off` 不变；隔离测试栈显式 `on` 以验证 canonical `RegionId`；产品路径在 (a) canonical v2 / (b) 经批准的 legacy/兼容桥（产品兼容或 test-only 由批准决定）/ (c) blocked 中书面选一**。A2 只在隔离测试栈 gate profile 下设计；A4/A6 补 gate-off/多 Region 负例与默认 off 回归 | **已解决（文档层）**：矛盾已消除，姿态可执行、可审计 | (1) Owner/ARB 对 PR-01 的书面选择；(2) 隔离测试栈 `on` 的执行与证据（当前未运行）；(3) 若选 legacy 桥，ARB/CCB 登记 |
| **BLK-02** | live 证据同时被写成“批准前采集或 blocked-evidence”、OD-14 开放问题和 §8.4 发布门；批准条件无唯一答案 | §1.3；§8.4；§12.1 PR-02；§12.2 OD-14；§11 | 在 §1.3 写入**单一裁决**：F-2-01 live 采集是批准前置之一；批准前**完成 live 采集**或**Owner 书面签收 `blocked-evidence`**，二者必居其一；当前 `not-collected`，无签收，因此**当前不满足批准前置**。§8.4 只引用该裁决，不再另设第二套 live 口径 | **已解决（文档层）**：裁决唯一、状态诚实（`not-collected`） | Owner/QA 完成 live 采集或书面签收 `blocked-evidence`（PR-02 当前未满足；AIRR 当前不可批准） |
| **BLK-03** | A3 无条件要求 undo/redo 覆盖整次插入/更新，但 service-side `insertFeature` undo 尚不完整；§5.4.7 错引 B-017 | §0.3；§1.2 A3/A4；§5.4.4；**§5.4.7 重写**；§10.6；§12.1 PR-03；§12.2 OD-16；§11 | 明确首切片 undo 验收层 = **v1 native `BriefcaseTxns`**；service-side undo 缺口归 **B-014（EditTxn/CommandJournal/undo/receipt）与 B-018（建模编辑后端）**，**不是 B-017**（B-017 是特征树编辑）；A3 按所选层改写；补“失败插入 + undo/redo 零半写”负例；不得无条件断言整次插入可 undo | **已解决（文档层）**：验收层与限制明确，错引已修正 | ARB/后端 Owner 确认 PR-03；native 层 E2 证据；service-side undo 仍不完整，等待 B-014/B-018 |
| **BLK-04** | 15 个 OD 只有“阻塞对象”，未区分批准前/实现前/发布前；AIRR 无“批准前置”章节；manifest/`ExtrudeTarget`、N-105 验收未列入前置 | **§12.1 新增批准前置表（PR-01..PR-08）**；§12.2 OD 表新增“批准前置？”列；§7.1 证据口径；§10.5 N-105/PSBRep/许可文字；§10.1 残留 | 建立 **AIRR 批准前置 6 项（PR-01..PR-06）**、**S2 开工前置 1 项（PR-07）**、**治理记录 1 项（PR-08）**；其余 OD 明确为实现/发布前。**PR-04** 明确 wire 唯一运行时 DTO = `ExtrudeParams`，`ExtrudeTarget` 仅为 registry/目标名或另立 ADR，manifest 保持 shadow-draft、不作运行时校验权威；**PR-05** 明确 N-105 二选一及 **E1 ctest/op conformance + E2 真实 addon 握手（checked-in 2/39 + exact-match）**；§10.1 旧“P-13 口头 S2 特征见 OD-01”已删除 | **已解决（文档层）**：分类表与前置表已建立，批准门可判定 | PR-01..PR-06 全部未签；PR-07 入口未满足；PR-08 治理记录未签；详见 §3 |

**文档层关闭计数：4/4 Blocking 有明确修订位置且可复核（表格“文档层判定”
均为已解决）。** 该计数**只表示评审指出的文本矛盾已被修订**，不表示批准、
签收、冻结、实现、证据或 Gate 状态变化。

---

## 3. 仍开放项

### 3.1 AIRR 批准前置（当前 0/6 正式关闭）

| ID | 事项 | 当前状态 | 关闭方 |
|---|---|---|---|
| **PR-01** | 首切片 v2 消费 gate 姿态（产品 off；测试栈 on；产品路径三选一：canonical / 经批准 legacy 桥 / blocked） | 未决；产品 off 不变；隔离栈证据未执行 | Owner/ARB |
| **PR-02** | F-2-01 live 采集或 Owner 签收 `blocked-evidence` | **`not-collected`；未满足** | Owner + QA |
| **PR-03** | undo 验收层（v1 native `BriefcaseTxns`；service-side 归 B-014/B-018） | 文档建议已写入；正式确认待签 | ARB/后端 Owner |
| **PR-04** | manifest/`ExtrudeTarget` vs `ExtrudeParams` 对齐与 freeze 决策 | 未决；manifest 仍 `frozen:false`/`shadow-draft` | CCB + shared/Manifest Owner |
| **PR-05** | 内核路径（复用 v1 通道或 N-105）与 N-105 证据（E1 ctest/op conformance + E2 2/39 握手） | 未决；N-105 未交付；证据未执行 | ARB/内核 Owner（ADR） |
| **PR-06** | FeatureOp v1 vs v2 信封 | 建议 v1；未签；v2 仍 internal/test-only | ARB/CCB |

### 3.2 S2 开工前置与治理记录（未满足/未签）

- **PR-07**：`AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` 仍为 Draft / Proposed；
  S1 至少一个闭合 region 可被 B-142a 消费的证据未产生；或 legacy 桥未按
  PR-01 登记。**S2 不得开工。**
- **PR-08**：OD-01 family 口径已在文档层关闭（P-13 已按 F1 修正），但无
  Registry Owner/CCB 正式关闭记录；如治理要求，需另行登记。

### 3.3 其他仍未关闭的评审项（非本轮 blocking 要求）

- **HIGH-01（证据等级）**：AIRR §7.1 已补证据口径（后端 E2；UI 入口 E3；
  N-105 E1+E2；DS oracle 单列；禁止“E2/E3 二选一”），但实际 E2/E3
  证据未执行。
- **HIGH-02（内核路径）**：已转入 PR-05；op 8/29 已改为 TBD，不再作为
  已确认复用事实；N-105 ctest/op conformance/2-39 握手未执行。
- **HIGH-03（manifest/目标 DTO）**：已转入 PR-04；`ExtrudeTarget` 仍是
  registry 目标名，shared 无该运行时类型；manifest 与 wire 不同形未对齐。
- **MED-01**：cross-AIRR 入口条件已列为 PR-07；AIRR-Sketch 未批准。
- **MED-03**：性能预算数值、known-red 登记 schema、兼容窗口、旧数据
  fixture 位置仍未补齐（不阻塞，但批准时应核验）。
- **MED-04/LOW-02/LOW-03**：已在 AIRR 中修正“21 FeatureType”口径、
  §0.3“全部关键接缝”表述、N-101/N-C2 归属；不改变 Gate。
- 2026-12-11 修订补记（`2026-12-11-plan-fix-verification.md` §8）已把
  OD-16 undo 依赖改为 B-014/B-018、OD-01 标为文档层关闭；本轮沿用，
  但仍不等同于 CCB/ARB 签收。

### 3.4 未执行/未验证

- 未运行任何测试、构建、StandaloneDb、Playwright、真栈、native ctest、
  op conformance、2/39 握手或发布命令。
- 未采集 F-2-01 live 证据；未开启隔离测试栈 `SKETCH_V2_FEATURE_CONSUME=on`。
- 未修改产品代码/契约/schema/native/测试/冻结记录；未 commit/push。

---

## 4. 明确不宣称

- 不宣称 AIRR-EXTRUDE 已批准、可批准、已签收或已冻结；本文件与修订后的
  AIRR 仍为 Draft / Proposed；**当前不满足批准前置，不得开工**。
- 不宣称 4 个 Blocking 的“文档层关闭”等于 CCB/ARB/Owner 批准或风险接受。
- 不宣称 `SKETCH_V2_FEATURE_CONSUME` 已开启、`RegionRefV2` 已产品可用、
  A2 已在产品路径成立；产品默认仍 off，隔离测试栈开启仍是待执行计划。
- 不宣称 F-2-01 live 已采集或 `blocked-evidence` 已签收；当前
  `not-collected`。
- 不宣称 service-side `insertFeature` undo 已完整；首切片仅按 v1 native
  `BriefcaseTxns` 层验收；缺口归 B-014/B-018（不是 B-017）。
- 不宣称 `ExtrudeTarget` 已是运行时 DTO、manifest 已 freeze/enforce 或
  manifest↔wire 已对齐；`ExtrudeTarget` 仍是 registry 目标名。
- 不宣称 N-105/N-101/N-102 已完成、ACIS 许可已获 Legal 书面确认、
  N-105 ctest/op conformance/2-39 握手已执行；授权记录只按工程口径引用，
  未授权能力仍须 fail-closed。
- 不宣称 Extrude 任何参数族 supported/full/1:1；`feature.extrude` 仍是
  `partial`，能力账本 `full=0` 不变。
- 不宣称 G0/G1/G2/G3/Stage 1/Release 有任何变化：**G0 NO-GO、
  G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
  W0 reviewed=5、accepted=0；full=0；v1 仍是产品默认写路径。**
- 本文件不是 AIRR/ADR/CCB/ARB/Owner 记录，不是接口冻结、不是证据验收、
  不是发布批准；未 commit/push。
