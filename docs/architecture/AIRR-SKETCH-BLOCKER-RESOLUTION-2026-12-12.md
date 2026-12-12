# AIRR-Sketch Blocking 逐条解决记录（2026-12-12）

> **状态：Draft / Proposed 修订记录；不是 AIRR/ADR/CCB/ARB 批准，不是实现，
> 不是接口冻结，不是证据，不是产品启用，不是 Gate/Stage/release 变化。**
>
> - **修订对象**：`docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`
>   （2026-12-12 修订版）。
> - **评审输入**：`docs/superpowers/specs/2026-12-11-airr-sketch-review.md`
>   （独立只读评审；结论 Conditional；Blocking 7、High 4、Medium 4、Low 1）。
> - **Owner 指令**：2026-12-12，按评审建议解决 blocking，允许修订 AIRR；
>   正式 CCB/ARB 签收仍待，不得伪造。
> - **Gate 基线（不变）**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
>   Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
>   v1 仍是产品默认写路径。
> - **只写文档**：本次只修改上述 AIRR 并新增本记录；未修改产品代码/测试/
>   配置/冻结记录；未运行测试、构建、真栈或发布命令；未 commit/push/publish。
> - **不宣称**：本文不宣称任何 blocking 对应的实现/证据/批准已完成；只记录
>   **AIRR 文档层面的处置**与仍开放的 Owner/ARB 决定。

---

## 1. Owner 指令（2026-12-12，摘要）

1. **Track A/B 验收矛盾**：首切片明确采用 **Track A：v1 产品路径 + v2 影子/
   测试栈**；首切片验收只使用 v1 可观测字段；v2 持久 opaque ID/`RegionId`/
   `signature` 仅作为 shadow/test-only 断言，不在产品路径宣称；Track B
   （v2 产品化）仍需 CCB/ARB，列为后续。
2. **B-142a 与 Extrude 消费冲突**：首切片只验证“区域/轮廓可生成/可读/失败
   fail-closed”，**不把 Extrude 消费写入 Sketch AIRR 验收**；Extrude 消费归
   Extrude AIRR；与 `vertical-slice-1-plan` 对齐（S1 不含特征消费）。
3. **create/output/undo 语义**：明确首切片是“创建草图+提交区域”一组事务还是
   两事务；若 `SKETCH_V2_OUTPUT_UNDO_GROUP=off`，验收改为“v1 可观测的 undo
   行为 + 文档化限制”，不得断言一次 undo 删除整张草图；把该决策列为批准前置
   （Owner/ARB）。
4. **其余 blocking/High** 按评审建议逐条处理；不能关闭的标
   `OWNER/ARB DECISION REQUIRED`，不得伪装关闭。
5. 补 Owner/关联 Issue 字段（Owner 可写“待指定”）；补 P-13 Tool Spec 必需
   字段/验收；补 P-12 独立 runner/证据 schema 引用。
6. 修正“已冻结/已批准/supported/已产品化”表述；Gate 基线保持
   G0 NO-GO/G1 0/15/full=0/无 release。

---

## 2. 逐 blocking 处置表

> “是否关闭”只表示**该评审发现在 AIRR 文档层面是否已按建议处置**。
> 它不表示 AIRR/CCB/ARB 已批准，也不表示实现/证据/产品化已完成。
> 任何 `OWNER/ARB DECISION REQUIRED` 项在决议前保持开放。

| BLK-ID | 原问题（评审摘要） | 处置（AIRR 修订） | 证据位置（修订后 AIRR / 评审） | 是否关闭 | 剩余决定 |
|---|---|---|---|---|---|
| **B-01** | 首切片默认 Track A，但 A2/A5/A6 又要求 v2 持久 opaque ID/`RegionId`/signature 与设计/区域读面一致；按 Track A 不可验收，按 Track B 又未批准 | 按 Owner 2026-12-12 指令固定首切片为 **Track A（v1 产品路径 + v2 影子/测试栈）**；A1–A8 改为 **Track A 出口（只使用 v1 可观测字段）**，A9 为删除范围说明（删除不新增验收）；v2 持久身份/`RegionId`/`signature`/design-output 一致性只列 **shadow/test-only** 断言，不计出口；Track B 单列为后续，需重写验收与 CCB/ARB | 修订后 AIRR 页首状态、§1.1、§1.2、§1.3（Track A/v2 shadow 两列）、§2.3、§2.4、§8.1、§9.0、§18.2 #1/#9/#11/#13；评审 B-01 | **关闭（文档矛盾已消除）** | AP-02：Owner 对 Track A 的正式记录仍待；AP-13：Track B 产品化（CCB/ARB、版本列车、双端兼容、回滚演练）仍开放 |
| **B-02** | 未满足 P-13“每 interface 独立 AIRR 行 + Tool Spec + 验收”；只有家族级 A1–A8 | 新增 §2.6 **逐 interface Tool Spec**：10 个直接 S1 行 + `Sketch/point` + `Sketch/rectangle` 共 12 行；逐行给出 interfaceId/toolId、输入/字段、默认/分支、错误/fail-closed、事务/undo、Track A 身份/读面、v2 shadow 断言、验收/证据计划；并给出 P-13 十项到 AIRR 章节的映射 | 修订后 AIRR §2.6、§2.4、§12“证据 ID 计划”；评审 B-02 | **关闭（文档缺口）** | AP-10：12 个 interface 的 E0/E1/E2 证据仍需逐项执行并由 Q1/独立 runner 签收；不以“家族完成”代替 |
| **B-03** | `createSketchV2` 设计提交与 output 生成是两个内部事务；`SKETCH_V2_OUTPUT_UNDO_GROUP=off`；A1/A6 却断言一次 undo 删除整张草图、设计/区域读面一致 | 新增 §9.0 明确：**Track A 首切片只有一个产品写事务**（v1 `insertSketch`；区域是派生读面，不是独立提交）；一次 undo 断言**只适用于 Track A v1 FeatureOp**；v2 影子在 `SKETCH_V2_OUTPUT_UNDO_GROUP=off` 下**不断言**一次 undo 同时删除设计与 output，只记录设计 undo + output 清理/失效的**文档化限制**；把 v2 design+output 用户可见分组列为 **AP-03（Owner/ARB）** | 修订后 AIRR §9.0、§9.1、§9.2、§1.3 A1/A6/A9、§18.1 AP-03、§18.2 #13；评审 B-03 | **关闭（首切片 Track A 语义已定义）** | **AP-03：OWNER/ARB DECISION REQUIRED**（Track B/v2 产品的 design+output undo 分组、output 失败判定、undo/redo 清理规则） |
| **B-04** | B-142a 验收写“区域→Extrude 消费”，与首切片“特征消费：否”冲突；B-142a 未进入 `vertical-slice-1-plan` S1，B-142/B-142a 边界与 P-15 不一致 | 删除 Sketch AIRR 验收中的 Extrude 消费；§7.2 按 P-15 重写：**B-142 = 约束/尺寸/DOF**，**B-142a = 区域/轮廓求值与端口**；B-142a 首切片只验收单外环矩形/圆的“可生成/可读/失败 fail-closed”，**不验收消费**；显式披露 B-142a 相对计划 S1 的增量；Extrude 消费归 Extrude AIRR（S2）；计划 S1 “可被下游消费”按“端口形状可为未来下游提供输入、但 S1 不做消费”解释 | 修订后 AIRR §1.2“特征消费：否”、§1.3 A5/A9、§7.2（含增量披露）、§18.2 #12；评审 B-04/M-01 | **关闭** | Extrude AIRR 必须在 S2 自行验收 profile 消费与 `RegionRef` 身份；`vertical-slice-1-plan` 文本同步 B-142a/“可被消费”措辞属计划 Owner 的文档治理待办（不在本次允许修改范围） |
| **B-05** | AIRR 缺 Owner、关联 Issue/需求，无法满足模板与 P0-04 责任链 | 页首新增 **Owner：待指定**；新增关联需求/任务清单（`vertical-slice-1-plan` S1、B-002/B-140..B-142/B-142a/C-030/C-033、评审与解决记录）；§17 增加签字状态表与模板结论词汇“修改后批准（仅为建议）”；批准范围写入 §1.1/§17 | 修订后 AIRR 页首 Owner/关联 Issue、§1.1、§17；评审 B-05 | **关闭（模板字段已补齐）** | AP-01：Owner 指派与正式签署仍待；Owner/CCB/ARB 未签前本文仍为 Draft |
| **B-06** | E2/E3 证据计划缺 P-12 的独立 runner/QA 签收与证据记录 schema | §12 增加 P-12 §2.1/§2.2 引用：E2/E3 由 Q1/独立 runner 执行、QA 签收、实现 Owner 不能自证；列全证据记录字段（evidenceId/commitSha/bundleHash/nativeAddonDigest/composeProject/ports/volumes/seed/artifactMode/command/testIds/redTestIds/logs/runner/signer/timestamp/result/environment）；为 A1–A7 与逐 interface 给出**计划 evidenceId 前缀**（明确未执行）；旧库 fixture 回归加入 E2 表；禁止用 jsdom/单测/mock 冒充 | 修订后 AIRR §12 全节、§5.6、§1.3；评审 B-06 | **关闭（证据计划已补）** | AP-10：E2/E3 实际执行、旧 fixture 回归、Q1/独立 runner 签收仍开放；计划 ID 不得当证据 |
| **B-07** | 1.90/1.92 的 CCB 状态未作为前置；LATEST 与冻结矩阵/P-05/P-15 对 CCB-20261211-003 的状态互相冲突 | §15.1 以 **CCB 决策记录/合同变更板为唯一权威**汇总：1.89 草图 v2 列车无已登记 CCB 签署记录；1.90 列车 **CCB 未签**（CCB-20261209-001..004 Proposed）；1.91 CCB-20261211-001 Approved（X-35）；1.92 CCB-20261211-003 **Approved default-off（X-37）**，只覆盖 1.92 sketch owner/ports/input 与私有 1.0.7；**Track A 不依赖任何 v2 方法作为产品路径**，v2 shadow 不作为首切片开工/验收依据；LATEST §7.4 与 CCB 记录一致；冻结矩阵 1.92 条目与 P-05/P-15 头部的“Proposed/未签”属旧文案，登记为文档治理待办 | 修订后 AIRR §2.3 注记、§2.4 轨道注记、§15.1、§18.1 AP-08；评审 B-07 | **关闭（以 CCB 记录为准；Track A 不依赖）** | AP-08：1.89 无已登记签署、1.90 CCB 未签；Track B 产品化审批、版本列车、双端兼容、回滚演练仍开放。文档一致性修正（冻结矩阵/P-05/P-15）由各自 Owner 另行处理 |

**Blocking 统计**：7 项均已在 **AIRR 文档层面**按评审建议处置（7/7）；其中
B-01/B-03/B-05/B-07 仍绑定 Owner/ARB/CCB 的批准前置（AP-01/02/03/08），
**不得据此宣称 AIRR 已批准或 blocking 对应的实现/证据已关闭**。

---

## 3. High / Medium / Low 处置表

> 评审建议 High 4 项也应作为批准前置关闭；Medium/Low 在同一轮修订中处理。
> 不能关闭的语义/数值项明确标 `OWNER/ARB DECISION REQUIRED` 或
> `OWNER/CCB DECISION REQUIRED`。

| ID | 级别 | 原问题（评审摘要） | 处置 | 证据位置 | 状态/剩余决定 |
|---|---|---|---|---|---|
| **H-01** | High | A4 的 diameter/angle 尺寸没有可核对 toolId；“另行核对”未进入开放决策/前置 | 只读核对确认：统一 `Sketch.Dimension` 按拾取推断 `distance`/`radius`/`diameter`/`length`/`angle`；既有 `Sketch.Dimension.Distance`/`.Radius`/`.Length` 为注册工具；**仓库不存在 `.Diameter`/`.Angle` 独立 toolId**。§2.4/§2.6 写入映射；不编造 toolId；“若要求独立工具”列为 AP-12 | 修订后 AIRR §2.4、§2.6 尺寸行、§18.1 AP-12；代码锚点 `SketchDimensionTool.ts`、`SketchAddDimensionTool.ts`、`sketch-dimension-logic.ts` | **关闭（文档映射）**；若 Owner/ARB 要求独立 `.Diameter`/`.Angle` 工具，则 **OWNER/ARB DECISION REQUIRED**（AP-12） |
| **H-02** | High | `Sketch/coincident` 漏掉 NR-006；仅列 NR-008/NR-009；配对语义未决 | §2.2/§2.5/§2.6 补 **NR-006**（配对语义）+ NR-008/NR-009（绑定/ConstraintType）；首切片只验收**单对显式选择**，多选 `pairs` 不宣称；开放决策 #7 与 AP-06 纳入三项 | 修订后 AIRR §2.2 #6、§2.5、§2.6 coincident 行、§18.1 AP-06、§18.2 #7；registry `Sketch/coincident` notes | **文档缺口关闭；语义未关闭 — OWNER/ARB DECISION REQUIRED（AP-06）** |
| **H-03** | High | P0 例外/ADR/开放决策未形成“批准前置”清单；20 项未分级 | 新增 §18.1 批准前置表 AP-01..AP-13（owner/关闭证据/blocking-defer/当前状态）；§18.2 的 20 项逐项标注 Blocking/Defer 与 AP 引用 | 修订后 AIRR §18.1、§18.2；评审 H-03 | **关闭（文档）**；前置项本身的关闭仍按各自 Owner 执行 |
| **H-04** | High | 性能预算全部 TBD；无 NS-007 benchmark 门槛/owner/验收 | §11 增加最小语料与测量方法（小：20 实体/30 约束；中：100 实体/200 约束；region 边界 ≤200/≤2000 点；iters/时间/内存/DOF），owner 为 N4/Q1/P-16；**数值门槛不伪造**，明确“性能不作为首切片出口硬门，但 Owner/CCB 必须接受数值门槛延后”；列为 AP-11 | 修订后 AIRR §11、§18.1 AP-11；P-12 §4、P-16 | **部分关闭（语料/方法已定）；数值门槛 — OWNER/CCB DECISION REQUIRED（AP-11）** |
| **M-01** | Medium | “C-030 四工具”误标（C-030 含 polygon）；B-142/B-142a 边界双写；B-142a 相对计划 S1 的增量未披露 | 全文统一为“**C-030 首切片四工具子集（C-030 全量含 polygon，首切片不含 polygon）**”；按 P-15 重写 B-142/B-142a；§7.2 显式披露 B-142a 增量与“S1 不含消费”解释 | 修订后 AIRR §1.2 题注、§2.2、§7.2；评审 M-01 | **关闭（文档）** |
| **M-02** | Medium | `Sketch/rectangle` 首切片模式未钉死；与三种 toolId 的对应不清 | §2.2/§2.5/§2.6 钉死：首切片**只做 `Sketch.Rectangle` 角点矩形**；`Sketch.CenterRectangle`/`Sketch.AlignedRectangle`、ALT 正方形延后 | 修订后 AIRR §2.2 rectangle 行、§2.5、§2.6 rectangle 行；评审 M-02 | **关闭（文档）** |
| **M-03** | Medium | default-off 表把 feature 投影写与 sketch 投影读混写（`HISTORY_PROJECTION_MODE` vs `HISTORY_SKETCH_OWNER_READ_MODE`） | §15.2 拆成两行：feature 投影写（`HISTORY_PROJECTION_MODE=off`，1.0.6 需 `HISTORY_PROJECTION_V106_ENABLED`）与 sketch 投影读（`HISTORY_SKETCH_OWNER_READ_MODE=off`，还需 `HISTORY_PROJECTION_MODE=on` 与显式 1.0.7 目标） | 修订后 AIRR §15.2；LATEST §8.1；评审 M-03 | **关闭（文档）** |
| **M-04** | Medium | `deleteSketchV2` 范围未定；A5 output 失败语义未定；旧 fixture 未进 E2 表 | §1.3 增加 A9 说明：删除不在首切片新增验收；Track A 只回归 v1 `deleteSketch`；`deleteSketchV2` 仅 shadow 清理 helper；Track B 另加 A9。写入 A5 输出失败语义（v1 create 成功但 regions 为空 → A5 失败；v2 shadow 失败只记录）；§12 E2 表加入旧库 fixture 回归 | 修订后 AIRR §1.3 A5/A9、§9.1/§9.2、§12；评审 M-04 | **关闭（文档）**；实际删除验收/证据在 Track B 另行立项 |
| **L-01** | Low | “SolverCore 尚不存在，2D 未接线”易被误读；“对齐 D-VS1-13”把开放决策写成已对齐 | §3.1/§7.1 改为“SolverCore 尚不存在，SolverCore 2D 未接线；现有 v1 草图求解路径仍存在，但不在本切片目标接口下”；AI 边界改为“按 D-VS1-13 的提议默认（不是已决结论）” | 修订后 AIRR §3.1、§7.1、§13、§1.5；P-03 §1；评审 L-01 | **关闭（文档）** |

---

## 4. 仍需 Owner/ARB 的决定（不得伪装关闭）

> 以下为 AIRR 批准/后续产品化的开放项；在正式决定前，AIRR 保持
> Draft/Proposed、v2/default-off、无产品启用、无 release。

| 编号 | 决定项 | 需要的角色 | 当前状态 | 影响 |
|---|---|---|---|---|
| **AP-01** | 指派 AIRR Owner、签署人/批准范围 | Owner | Owner 待指定；本文未签署 | P0-04 责任链；不指派不得批准 |
| **AP-02** | 正式记录首切片采用 Track A（v1 产品 + v2 影子）；D-VS1-01 关闭 | Owner | 2026-12-12 指令已固定修订方向；正式记录仍待 | 首切片范围/开工门 |
| **AP-03** | v2 产品路径的 create/output/undo 用户可见分组：design+output 是否同一 undo group；output 失败判定；undo/redo 后 output/region 清理/失效 | Owner/ARB | `SKETCH_V2_OUTPUT_UNDO_GROUP=off`；Track A 不依赖；v2 产品语义未决 | Track B/产品化；不得断言“一次 undo 删除整张草图含 output” |
| **AP-04** | SolverCore 2D：X-006 ADR、接口/版本/能力握手、NS-003/NS-004 后端选择、NS-007 benchmark | A0/N4/ARB | 未登记/未选择 | S1 求解硬前置 |
| **AP-05** | SolverCore native 计算模块的 P0 例外/ADR 登记 | A0/ARB | 未登记 | 开工门 |
| **AP-06** | NR-006/NR-008/NR-009：coincident `pairs` 配对、`skConstraint` 绑定/ConstraintType 语义 | ARB/CCB | `Sketch/coincident` needs-review；`SKETCH_B1_IMPLEMENTATION_GATES` nr008/009 pending | 6 类必需约束语义；不得宣称全配对语义 |
| **AP-07** | 区域边界与端口冻结：单外环；B-142a 范围；不含 Extrude 消费 | B3/ARB | 本文拟议单外环；端口未冻结 | S1 区域验收/S2 接口 |
| **AP-08** | CCB/版本治理：1.89 无已登记 CCB 签署、1.90 仍 Proposed；1.92 CCB-003 已批 default-off；Track B 产品化 | CCB/ARB | 1.89 未登记签署、1.90 未签；1.92 已批 default-off；Track B 未启动 | v2 shadow 证据若要用于 Track B，对应 CCB 必须先签 |
| **AP-09** | 许可：D10 短期 GPL/LGPL；发布/on-prem 前 Legal 复核 | Legal/CCB/ARB | 未关闭 | 发布/on-prem |
| **AP-10** | 证据：E2/E3 独立 runner/QA 签收、旧 fixture、P-12 schema 落地 | Q1/A0 | 未执行/未签收 | 验收门；本文只有计划 |
| **AP-11** | 性能：NS-007 数值门槛，或 Owner/CCB 书面接受首切片延后 | Owner/CCB/N4 | 语料/方法已列；数值 TBD | 批准前置/实现验收 |
| **AP-12** | Tool Spec/工具映射：接受统一 `Sketch.Dimension` 承载 diameter/angle；或要求独立 `.Diameter`/`.Angle` 工具（需契约变更/ADR） | Owner/ARB/C3 | 现有映射已澄清；独立工具未决 | Tool Spec/验收 |
| **AP-13** | Track B 产品化：CCB/ARB、版本列车、双端兼容、回滚演练、产品启用 | Owner/CCB/ARB | 未启动 | 后续；不在本切片 |

**文档治理待办（不属于 Owner/ARB 决定，但需对应 Owner 处理）**：

1. `INTERFACE-FREEZE-MATRIX.md` 的 1.92 条目仍写 CCB-20261211-003
   “Proposed/未签”，与 `CONTRACT-CHANGE-BOARD.md`/CCB 决策记录冲突；以 CCB
   记录为准，冻结矩阵文本需其 Owner 修正。
2. P-05/P-15 头部的“shared 1.92 为 Proposed（CCB-20261211-003 未签）”为旧
   文案，需其 Owner 修正。
3. `vertical-slice-1-plan` S1 未列 B-142a，且出口写“可被下游消费”；本文按
   “S1 不含消费”解释并披露增量；计划文本需其 Owner 同步（加入 B-142a 或
   明确其不属 S1）。
4. 1.90.0 列车 CCB-20261209-001..004 仍为 Proposed；若 v2 shadow 要升级为
   Track B 证据，必须先完成 CCB/ARB 签署（AP-08）。

---

## 5. 明确不宣称

- 本记录及修订后的 AIRR **不是 AIRR/ADR/CCB/ARB 批准**，不是接口冻结，不是
  证据验收，不是 P0-04 放行，不是产品启用，不是 release。
- **7 项 blocking 的“关闭”仅指 AIRR 文档层面已按评审建议处置**；不表示
  其背后的实现、真栈证据、Owner/ARB 决定或产品化已完成。
- 不宣称 Track A 的正式 Owner 记录、Track B 产品化、Extrude 消费、AI 写工具、
  v2 持久 opaque ID/`RegionId`/`signature` 产品读面、1.92 typed rows 产品树
  已批准或已实现。
- 不宣称 1.89/1.90 草图 v2 列车已获 CCB/ARB 签署；不宣称 1.92 已发布/
  已产品启用——CCB-20261211-003 只批准 default-off 契约面。
- 不宣称任何能力 supported/full/已对齐 Onshape；C-C0 `covered`/registry
  `doc-explicit` 不等于实现或验收。
- 不宣称 G0/G1/G2/G3/Stage 1/release 发生变化；Gate 仍为 G0 NO-GO、
  G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
  W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。
- 未运行测试/构建/真栈/发布；未修改产品代码/测试/配置/冻结记录；
  未 commit/push/publish。

---

*AIRR-Sketch Blocking 逐条解决记录；2026-12-12；Draft/Proposed，不是批准；
只记录 AIRR 文档处置与开放决定。*
