# AIRR 卷 — F3 钣金/框架（11 项，B 卷，2026-12-12）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **文档类型：逐项完整 AIRR 草案卷（Volume），Draft / Proposed。**
> **状态（全部 11 项）：未提交评审、未批准、未冻结、未实现、未运行测试/构建/StandaloneDb/真栈/发布；本卷不是批准、实现、验收、冻结或发布证据，也不是开工令。**
>
> **Owner：Owner 文档/方向批准（2026-12-12 第二轮）；B3/B-C4 与 C4/C-C4 槽位；本卷不写人名、不承诺排期。**
>
> **范围：仅 F3（钣金/框架/Flex PCB）；不含 F1（实体特征）与 F2（曲面/曲线）。本卷是 C-C0 F3 22 行中的 11 行子集，不把 F3 写成 F1/F2，也不宣称 F3 全族完成。**
>
> **Gate 基线（精确，本卷不改变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；shared 1.92 的 CCB 记录（Approved default-off，X-37）与 `INTERFACE-FREEZE-MATRIX` 的 Proposed/未签条目存在状态冲突，正式冻结记录统一前本卷**保守视为未冻结**；registry 126/122/153 仍 `unreconciled`。
>
> **关键计数（详见 §1.4）**：总条目 **11**；常规 AIRR **9**；Disposition AIRR **2**（D13）；严格 blocked-license **4**；LICENSE-CHECK **5**；EXCLUDED（D13）**2**；NO-FINE-TASK **2**；Approved/Implemented/Supported **0/0/0**；已执行 E0–E4 证据 **0**；F1/F2 条目 **0**。
>
> **索引/Disposition/许可行数**：索引见 §1.5（11 项）；Disposition 汇总见 §1.4.2（2 项）；许可行数见 §1.4.3（4 + 5 + 2 = 11）。

---

## 1. 依据、边界与计数/索引

### 1.1 必读依据

- `docs/architecture/AIRR-TEMPLATE.md`：AIRR 字段、复用矩阵、跨仓影响、数据/事务/安全、证据、回滚与评审结论。
- `docs/architecture/AIRR-CATALOG-SURFACE-SHEET-2026-12-12.md`：F3 22 行目录、F3-12..F3-22 的 registry 摘要、许可门（SPAsheet/HLC）、D13 排除与任务映射。
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与 `docs/parity/part-studio-interface-registry.json`：C-C0 147 行、F3 22 行、registryVersion 0.1.0、`reconciliation=unreconciled`、`paramsVersion=0`、`definitionVersion=0`、`ports=[]`。本文用 Node 只读读取，未修改 registry。
- `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md`：N-C2/N-C4、N-102/N-103/N-105/N-107/N-126/N-133/N-123 的 License/Disposition 与 fail-closed 规则。
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`：FeatureOp、ordered evaluator、B-011/B-012/B-013/B-014/B-016、preview=commit、失败零写、undo/receipt。
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`：C-C4、C-047、真栈 E3、jsdom 不替代真栈。
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`：E0–E4、Q1/独立 runner 签收、证据记录 schema、`supported` 判据。
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`：槽位、B-130/B-131、C-047、许可受限任务、依赖与波次。
- `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`：逐特征 AIRR/Tool Spec 必填与流程。
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`：附录 B 的 B-130/B-131/C-047；§0.9 的 D13 Flex PCB 排除。
- `docs/architecture/PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md`：逐工具计划处置（Gate/Plan/Defer）与公开内核/许可未知项；本卷只作**参考**，不把其计划状态当批准。
- `docs/research/onshape-help-analysis/sections/ps-sheet-frame.md`：Onshape Help 分析；本卷用于“参考/验收”的语义来源，不替代 live 验证。
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`、`ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`、`ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`：身份/历史/undo 契约草案；不是实现或冻结记录。

### 1.2 文档类型与不宣称

1. 本卷是**逐项 AIRR 草案卷**，不是 AIRR-lite 目录，也不是批准记录；每项仍须按 P-13 走独立评审、Owner 签字、ADR/CCB/ARB（适用时）与 Legal（受限项）。
2. 本卷不宣称任何 interface 已 `supported`/`full`/已实现/已验收/已批准/已冻结；`doc-explicit`、`covered`、`gate`、`plan` 均不是实现或证据。
3. 本卷不创建新 interfaceId、taskId、B/C/N/NS ID、FeatureType、toolId、RPC、schema 或 manifest；只引用已有 registry、C-C0、WBS/P-15 与 P-02 任务。
4. 本卷不改变 v1 产品默认写路径，不改变任何 Gate/Stage/Release，不改变能力账本（`full=0`）。
5. 本卷未修改产品代码，未 commit/push；只新增本文件。
6. 本卷 11 项均无 W0-B live 截图/DOM/接口测试；F-11-01/F-11-02/F-11-03 均为 not-collected；Onshape Help 分析仅作语义参考，不替代 live 验证。

### 1.3 F3 与 F1/F2 的边界

- **F1** 是实体特征族（Extrude/Revolve/Sweep/Loft/Fillet/Shell/Draft/Pattern/Mirror/Boolean/Split/Transform 等）；本卷不含 F1 行。
- **F2** 是曲面/曲线族（Boundary/Fill/Offset Surface/Curve 等）；本卷不含 F2 行。
- **F3** 是钣金/框架/Flex PCB 族；本卷 11 行全部是 F3，且只是 F3 22 行的子集：4 个钣金（F3-12..F3-15）、2 个 Flex PCB（F3-16..F3-17，D13 排除）、5 个框架/切割清单（F3-18..F3-22）。
- 本卷不把 `sheet_metal_*`、`finish_sheet_metal_model`、`frame*`、`gusset`、`end_cap`、`cut_list` 误记为 F1/F2；也不把 Flex PCB 当作“钣金产品化”。
- C-C0 对 F3 的计数为 **22 行（20 covered + 2 excluded）**；本卷取其中 11 行（9 个 covered 子集 + 2 个 excluded）。`covered` 仍是**计划覆盖**，不是 supported/实现/验收证据。

### 1.4 计数、Disposition 与许可行数

#### 1.4.1 总计数

| 维度 | 数量 | 说明 |
|---|---:|---|
| 总条目 | **11** | 本卷仅这 11 行；不增不减 |
| family | **F3 11** | F1 0；F2 0 |
| 常规 AIRR（Draft / Proposed） | **9** | 4 钣金 + 5 框架 |
| Disposition AIRR（D13） | **2** | Flex PCB Model / Finish Flex PCB Model |
| 严格 blocked-license | **4** | 4 个钣金行（SPAsheet/HLC） |
| LICENSE-CHECK | **5** | 5 个框架/切割清单行 |
| EXCLUDED（D13） | **2** | Flex PCB 2 行 |
| NO-FINE-TASK | **2** | Flex PCB 2 行（无 B/C/N/NS 任务） |
| Approved / Implemented / Supported | **0 / 0 / 0** | 未批准、未实现、未 supported |
| 已执行 E0–E4 证据 | **0** | 本卷未运行任何测试/构建/真栈/发布 |

> F3 全族有 15 行严格 blocked-license；本卷只覆盖其中 **4** 行，**不因本卷子集缩小而改变** F3 全族 15 行的许可结论。
>
> **NO-FINE-TASK 口径**：本卷按“无任何 B/C/N/NS 任务”计数（仅 Flex 2 项）；部分接口只有族级包（B-130/B-131）而无接口级专属细任务，已在各条 backend 与开放决策中注明，不重复计入 NO-FINE-TASK。

#### 1.4.2 Disposition AIRR 汇总（2）

| 卷内 ID | 目录 ID | interfaceId | Disposition | 任务 | 重开条件（摘要） |
|---|---|---|---|---|---|
| V-F3-05 | F3-16 | `PartStudio/flex_pcb_model` | **EXCLUDED（D13）** | **NO-FINE-TASK** | Owner 新项目决定、K 0/0.5、PCB Studio 集成、独立 Legal、完整 AIRR、ADR/schema/ports、P-12 证据、WBS 归位 |
| V-F3-06 | F3-17 | `PartStudio/finish_flex_pcb_model` | **EXCLUDED（D13）** | **NO-FINE-TASK** | 同上；另需 Finish/unfold 状态与展开图冻结语义的专门 AIRR |

> **D13 口径**：本卷的 D13 指 WBS §0.9 与 C-C0 的“Flex PCB 本期排除”决策；注意与 MAP-D13（Feature/Op 分层）编号不同，二者不是同一决策。本卷不把 Flex PCB 接线到钣金/框架任务，也不借用 B-130/B-131。

#### 1.4.3 许可行数（4 + 5 + 2 = 11）

| 许可门 | 行数 | 条目 |
|---|---:|---|
| 严格 **BLOCKED-LICENSE**（SPAsheet / HLC N-133+N-123） | **4** | `sheet_metal_make_joint`、`sheet_metal_tab`、`sheet_metal_table`、`finish_sheet_metal_model` |
| **LICENSE-CHECK**（框架；标准型材库/表/复合零件内容另立） | **5** | `frame`、`frame_trim`、`gusset`、`end_cap`、`cut_list` |
| **EXCLUDED（D13）** | **2** | `flex_pcb_model`、`finish_flex_pcb_model` |
| **合计** | **11** | — |

### 1.5 索引（11 项）

| 卷内 ID | 目录 ID | interfaceId | 名称 | 子族 | AIRR 类型 | 许可门 | kernel 映射 | backend | UI | P0.5 处置（参考） |
|---|---|---|---|---|---|---|---|---|---|---|
| V-F3-01 | F3-12 | `PartStudio/sheet_metal_make_joint` | 创建接缝 (Sheet Metal Make Joint) | 钣金 | 常规 AIRR（Draft/Proposed） | 严格 BLOCKED | N-C4 / N-133+N-123 | B-C4 / B-130 | C-C4 / C-047 | Gate |
| V-F3-02 | F3-13 | `PartStudio/sheet_metal_tab` | 钣金标签 (Sheet Metal Tab) | 钣金 | 常规 AIRR（Draft/Proposed） | 严格 BLOCKED | N-C4 / N-133+N-123 | B-C4 / B-130 | C-C4 / C-047 | Defer |
| V-F3-03 | F3-14 | `PartStudio/sheet_metal_table` | 钣金表/展开图 (Sheet Metal Table and Flat View) | 钣金 | 常规 AIRR（Draft/Proposed） | 严格 BLOCKED | N-C4 / N-133+N-123 | B-C4 / B-130 | C-C4 / C-047 | Gate |
| V-F3-04 | F3-15 | `PartStudio/finish_sheet_metal_model` | 结束钣金 (Finish Sheet Metal Model) | 钣金 | 常规 AIRR（Draft/Proposed） | 严格 BLOCKED | N-C4 / N-133+N-123（族级） | B-C4 / B-130 | C-C4 / C-047 | Plan |
| V-F3-05 | F3-16 | `PartStudio/flex_pcb_model` | Flex PCB 模型 (Flex PCB Model) | Flex PCB | **Disposition AIRR** | **EXCLUDED（D13）** | 无 N 任务 | **NO-FINE-TASK** | C-047 占位 | Defer |
| V-F3-06 | F3-17 | `PartStudio/finish_flex_pcb_model` | 结束 Flex PCB (Finish Flex PCB Model) | Flex PCB | **Disposition AIRR** | **EXCLUDED（D13）** | 无 N 任务 | **NO-FINE-TASK** | C-047 占位 | Defer |
| V-F3-07 | F3-18 | `PartStudio/frame` | 框架 (Frame) | 框架 | 常规 AIRR（Draft/Proposed） | LICENSE-CHECK | N-C2 / N-107+N-102 | B-C4 / B-131 | C-C4 / C-047 | Plan |
| V-F3-08 | F3-19 | `PartStudio/frame_trim` | 框架修剪 (Frame Trim) | 框架 | 常规 AIRR（Draft/Proposed） | LICENSE-CHECK | N-C2 / N-103+N-126+N-107 | B-C4 / B-131 | C-C4 / C-047 | Plan |
| V-F3-09 | F3-20 | `PartStudio/gusset` | 角撑 (Gusset) | 框架 | 常规 AIRR（Draft/Proposed） | LICENSE-CHECK | N-C2 / N-105+N-102 | B-C4 / B-131 | C-C4 / C-047 | Plan |
| V-F3-10 | F3-21 | `PartStudio/end_cap` | 端盖 (End Cap) | 框架 | 常规 AIRR（Draft/Proposed） | LICENSE-CHECK | N-C2 / N-105+N-107+N-102 | B-C4 / B-131 | C-C4 / C-047 | Defer |
| V-F3-11 | F3-22 | `PartStudio/cut_list` | 切割清单 (Cut List) | 框架/切割清单 | 常规 AIRR（Draft/Proposed） | LICENSE-CHECK | N-C2（无新增 op） | B-C4 / B-131 | C-C4 / C-047 | Gate |

---

## 2. 跨项不变量（11 项适用）

> 以下规则对 11 项全部适用；逐项字段若写“见 §2”即为引用本节，不因简写而改变约束。

### 2.1 契约与版本

1. **唯一跨仓契约**：`@luban-cad/shared` 的 `C-C1`；不得新增并行 REST DTO、第二份 registry、第二套 manifest 或私有契约。
2. **契约哈希**：本卷 11 个 `contractHash` 均来自 registry 行，是**行哈希**，不是接口冻结、评审批准或 manifest 冻结。
3. **版本状态**：`registryVersion=0.1.0`、`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；全部行的默认/枚举/单位/禁用条件未被 live UI 冻结。
4. **shared 1.92**：CCB 记录与 freeze matrix 存在状态冲突；在正式冻结记录统一前，本卷**不把 1.92 当已冻结**；v1 仍是产品默认写路径。
5. **变更规则**：新契约/schema/native/渲染/求解器/迁移必须先 ADR；shared 变更必须 bump 版本并 shared→backend→web 同批发布；跨仓影响必须登记。

### 2.2 数据、schema 与迁移

1. **事实源**：参数化建模的 `params` 是事实源；几何/显示是求值产物；不得写第二份几何 stream，不得把派生显示数据当事实源。
2. **schema**：本卷 11 项**不提出** schema 变更、不新增 FeatureType、不改 BIS/`params` 版本；若未来新增，必须版本化 + 旧库 fixture + 可逆迁移 + 回滚。
3. **迁移**：本卷不做数据迁移、不回填、不批量重写；registry 行内容未冻结，不得据本卷生成迁移脚本。
4. **派生数据**：表、展开图、复合零件、Cut List 表、端盖/角撑零件均为派生或投影候选；不得把派生数据写成第二事实源。

### 2.3 内核与许可 fail-closed

1. **单一内核门面**：只经 `SolidKernel.h`/PSBRep op 消费；上层不得直接触 ACIS；本卷不新增 op、不新增 native 导出。
2. **许可处置**：每个 API 家族必须有 `USE / LICENSE-CHECK / LICENSE-GAP / PLATFORM-CONFLICT`；`LICENSE-GAP` 一律 `blocked-license`，只允许 fail-closed/负例。
3. **严格 blocked**：SPAsheet 与 HLC（N-123/N-133）为 `LICENSE-GAP`；本卷 4 个钣金行整行 blocked，Legal/许可书面结论前**不得产品接线**、不得 UI/API 暴露、不得计入 conformance 或 baseline v1。
4. **禁止近似**：未授权能力不得以应用层近似实现替代；不得因“编译通过/ctest 通过/模块存在”推断为已授权或 supported；不得把 `ThickenSheet`、healing、tolerant stitch、InterOp 等未授权路径接线。
5. **框架许可**：N-107/N-102/N-103/N-126 为 `USE` 或 `LICENSE-CHECK`；标准型材库内容、版本、权限、再分发与许可另立，不在本卷宣称已清。

### 2.4 单一写管道、事务与 undo

1. **单一写管道（P0-05）**：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；直改只走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；AI 复用同一 `toolId`/事务/审计；禁止第二套建模 API。
2. **单一执行序**：`historyPosition` 是唯一执行序；DAG 只做依赖/cycle/dirty/失效校验；不做第二套求值。
3. **preview=commit**：preview/commit 同一代码路径；只有提交持久化；不得假成功 no-op。
4. **事务**：提交在 `BriefcaseTxns`/`saveChanges` 内；一次用户动作恰好一个用户可见 undo 项；undo/redo 覆盖整组；失败零写、无半成功、无部分持久化。
5. **事件**：只用标准 `onCommitted`/`onModelGeometryChanged`；不得自定义事件替代。
6. **blocked 行**：Legal 前只允许稳定 `blocked-license`、零 native op、零写、负例登记；不存在可宣称的产品 undo 路径。

### 2.5 身份、历史与 ports

1. **当前事实**：11 行 `ports=[]`；无 `OutputRef`/`OutputRevision`/`FeatureInstanceId` 赋值；产品多输出 evaluator（B-012）未实现。
2. **未来身份规则**：`FeatureId` 持久；`FeatureInstanceId` 在创建时分配并持久；`instanceIndex` 仅非身份元数据；`OutputRef{featureId, portId, outputRevision, bodySetId?, kind}` 为输出引用；`historyPosition` 是唯一执行序；lineage 必须持久。
3. **禁止**：不得用 legacy `id`/`stableId`/数组下标/树行号/显示顺序作为 canonical 身份；读面不得合成 ID；重排不得改 `FeatureId`/`FeatureInstanceId`/`OutputRef`。
4. **读面零写**：`getFeatureTree`/`getHistoryTree`/表/展开图读取不触发 rebuild/写事务，不分配 ID，不改 revision/journalSeq/undo/changeset/ACL。
5. **多输出候选**：`frame`、`cut_list`、钣金表/展开图、Sheet Metal Finish 等可能是多输出/状态机候选；在 B-012 与 ports 契约未实现前只能记为开放决策，不得虚构端口。

### 2.6 权限与审计

1. **目标口径**：Hub 是 PDP；modeling-server/worker/storage 每个入口是 PEP；写租约、ACL、租户、actor 归因、审计与真实用户归因进入 changeset/briefcase/OpLog/audit；禁止服务账号直通用户路径。
2. **读面**：读取不隐式触发 rebuild/写事务；表/展开图读取不产生 audit 写事件（除非产品审计策略另有明确要求）。
3. **外部引用**：Frame 的 profile 可来自其他 Part Studio/文档；必须校验文档/版本/ACL；外部 profile 必须存在于某个 version；无 version 时提示创建，不得静默读未版本化内容。
4. **库**：标准型材库/表单库为公司/个人库；库的更新是显式动作（Update my library），不是自动传播；库的删除/共享编辑须先 Unset；库内容/许可/版本另立。
5. **blocked/D13**：不建立产品 ACL 面；不得因“只读展示”而暴露未授权几何/表。

### 2.7 测试与证据

1. **等级**：E0 单元/纯契约；E1 契约/组件/StandaloneDb；E2 真栈隔离（真实服务/iModel/IPC/native）；E3 端到端 UI/Agent/MCP；E4 工业/发布。E1/StandaloneDb/jsdom 不替代 E2/E3。
2. **签收**：E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收；实现 Owner 不能自证；证据记录须含 commit SHA、bundle hash、native addon digest、compose project、端口、日志/截图/trace、红测试 ID、runner/signer、时间与结果。
3. **supported 判据**：缺 E2/E3 时最高只能 `partial`/`draft`/`gated`，不得写 `supported`/`full`；`blocked-license` 行不得进入 conformance 退出标准或 baseline v1。
4. **当前**：本卷未执行任何 E0/E1/E2/E3/E4；不得写“测试绿”“已支持”“已验收”。

### 2.8 AI 与 HITL

1. **无 AI 工具注册**：本卷 11 项均无 `toolId`/MCP schema/Agent 入口；AI/MCP schema 的冻结属 G2/X-007，不在本卷。
2. **同一管道**：未来 AI 只能复用同一 FeatureOp/标准工具/事务/审计；不得新增第二套建模 API 或直接调用 native op。
3. **HITL**：破坏性/生命周期/多体/布尔/表编辑/Finish/Cut List 复合零件创建等操作必须预览→确认→提交 + 审计；拒绝/失败可见；不得绕过 HITL。
4. **blocked/D13**：不得为 blocked-license 或 D13 排除项注册 AI 工具/只读工具；不得用 AI 绕过许可门。

### 2.9 版本、default off 与回滚

1. **default off**：本卷所有未来实现必须 default off；未获 AIRR 批准 + ADR/CCB/ARB（适用时）+ Legal（受限项）+ E2/E3 证据前，不得产品启用。
2. **v1**：v1 仍是产品默认写路径；本卷不切换 v2、不启用 typed rows、不启用多输出。
3. **blocked**：blocked-license 不是“default off 即可”，而是**不接线/fail-closed**；不得以 feature flag 包装成可用。
4. **回滚**：本卷不产生 schema/迁移；回滚方式为保持 off/移除 gated UI/删除派生输出；`params` 为事实源，派生表/展开图/复合零件可重建；不得保留第二份几何 stream。
5. **库版本**：Frame 的型材库按 version 引用；回滚为切回旧 version/Unset library（不删除内容），不自动传播。

### 2.10 性能与渲染

- 渲染只走 iTwin WebGL（D12）；不做离线渲染/DanQing/第二套渲染管线；本卷不新增材质/PBR 管线。
- 性能预算（selection/hover、rebuild、IPC、draw call、表/展开图规模）未测量；Frame 多段/复合件、Cut List 表、Sheet Metal 表/展开图的规模测试属 P-16，当前不得写成完成条件。
- 大模型/多体/表行数上限与取消/超时语义未定；不得以“可打开”代替性能验收。

---

## 3. 逐项 AIRR（11）

> 每项字段按用户要求与 P-13 必填项组织；所有“目标/待执行”均为计划，不是结果。`contractHash` 均为 registry 行哈希，不是冻结。

### 3.1 钣金 blocked-license（4）

#### V-F3-01 `PartStudio/sheet_metal_make_joint` — 创建接缝 (Sheet Metal Make Joint)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；严格 blocked-license；未评审/未批准/未实现/无证据。** 范围：选两处相交壁的边/侧面，创建 Bend（圆柱几何）或 Rip（Edge joint / Butt joint Direction 1 / Direction 2；Butt 仅 90°），写入 Bend/Rip 表；可在 Sheet Metal Table/Flat View 中把 rip 转 bend。Owner 未指定（B3/B-C4 与 C4/C-C4 槽位）。 |
| P0.5 计划处置（参考） | **Gate**（Phase 0.5 §2.1 的 Make Joint 行（表内编号 S10））；仅规划参考，不是批准、不是排期。 |
| 参考/验收 | 参考：Onshape Help 分析 `ps-sheet-frame.md` §4.12/§7.5；Phase 0.5 §2.1 的 Make Joint 行（表内编号 S10）；registry §3.12.12；W0-B `F-11-01` not-collected，无 live 截图/DOM/接口测试。验收（registry 摘要，未执行）：正常：单边/多边；接缝类型；Gap；边界：无权威数值上界，接缝类型/Gap 范围未给出，需 live verification；失败：边无效、非钣金。附加目标断言：必须恰好两次选择（两边、两面或一面+一边）；Butt joint 仅 90°，非 90° 必须 Edge；Bend 使用模型半径或自定义半径；接受后写入 Bend/Rip 表。 |
| 参数/DTO | `targetDto = MakeJointTarget`；registry 字段：`edges`（selection，array，min 1）、`jointType`（keyboard，string）、`gap`（keyboard，quantity，length）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；无权威默认、枚举、单位换算、表达式与校验冻结；manifest 条目未定义。 |
| 契约 | `C-C1` 唯一跨仓契约；contractHash `sha256:791607dce687d2e42466f334b90083bff65c31504d8203f9e8504fd85c2463f3`；registryVersion 0.1.0；hash 仅为 registry 行哈希，不是冻结/批准；不得新增并行 DTO。 |
| 复用/跨仓影响 | 复用 F3 目录/registry 行、B-130 族级包、C-047 族级 UI、N-133/N-123 族级映射；shared 契约、backend B-C4、web/editor/viewer C-C4、native N-C4、Hub 权限/版本；不新建包、桥、REST DTO、第二树或第二渲染；不引用私有源码/证据。 |
| kernel | N-C4：N-133（钣金 unfold/flat pattern，HLC；`LICENSE-GAP`）+ N-123（HLC unfold/wrap/snap/compare；`LICENSE-GAP`）；SPAsheet `LICENSE-GAP`；门 N-010/011/012。Make Joint 的折弯/rip 几何与表写入无公开授权通道（Phase 0.5 公开评估为 Unknown/App）；按整行 **blocked-license**，只允许 fail-closed/负例，不得接线。 |
| backend（B-C4 B-126..132） | B-C4 → **B-130**（钣金 model/bend/flange/hem/jog/relief/tab/loft/finish 族级包；依赖 B-011/012/N-133）。WBS 摘要未逐字列出 `sheet_metal_make_joint`，**无接口级专属细任务**；B-130 为 blocked-license，Legal 前不得产品化，只能 fail-closed。B-126/B-127/B-128/B-129/B-132 不适用于本接口。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（钣金/框架 UI；族级）。当前未见已实现的 Make Joint 对话框/选择器/表联动；现有 ribbon 仅 gated 引导，不得把 gated 入口当支持。 |
| solver | 无 SolverCore 依赖；无 NS-001..012 任务；草图求解只发生在输入边/面所属上游，不属于本接口验收；不得宣称求解器覆盖。 |
| 身份/历史/ports | `ports=[]`；无 `FeatureInstanceId`/`OutputRef`/`OutputRevision`。未来需：joint 行稳定身份（bend/rip）、与表行和 Modify Joint 的双向关系、`historyPosition` 唯一执行序、失败不留下半行/半几何；当前未定义。 |
| 事务/undo | 目标：FeatureOp + `BriefcaseTxns`；一次用户动作 = 一个 undo 项；joint 几何与表行在同一事务；失败零写；表编辑生成/更新 Modify Joint 时的 undo 分组待定。**当前 blocked**：只允许稳定 `blocked-license`、零 native op、零写，不存在产品 undo 路径。 |
| 权限/审计 | 目标：ACL/租户/actor、写租约、审计、真实用户归因；Hub PDP/MS PEP；禁止服务账号直通。blocked 期间不建立产品权限面，不得因只读展示暴露未授权几何/表。 |
| 测试证据 | Legal 前：仅 E0/E1 fail-closed/负例目标（稳定 `blocked-license`、零 native op、零写、负例登记）；E2/E3 不得用于 conformance。计划断言（若 Legal 解除）：恰好两次选择；Butt 仅 90°；非 90° Edge；Gap/模型半径；表行写入。当前：未执行，无证据。 |
| AI/HITL | 无 toolId/MCP schema；不得注册 AI 工具。未来 AI 只能复用同一 FeatureOp/toolId；Make Joint 为几何变更，需 preview→confirm→commit + 审计；blocked 期间不得以 AI 负例以外方式暴露。 |
| 许可 | **严格 BLOCKED-LICENSE**：SPAsheet `LICENSE-GAP`；N-133（HLC unfold/flat pattern）`LICENSE-GAP`；N-123（HLC）`LICENSE-GAP`。Legal/许可书面结论前只允许 E0/E1 fail-closed/负例（稳定 blocked-license、零 native op、零写），不得产品接线，不得计入 conformance/退出标准/baseline v1；不得应用层近似。 |
| 版本/default off | 无产品 feature flag、无产品默认；未来即使 Legal 解除也必须 default off，经 AIRR 批准 + ADR/CCB/ARB + E2/E3 后才可灰度。v1 仍默认写路径；shared 1.92 冻结状态未统一；registry paramsVersion 0。 |
| 回滚 | 本卷不产生 schema/迁移；blocked 回滚 = 保持不接线/移除任何误加 gated 入口并 fail-closed；若未来实现，params 为事实源，派生表/几何可重建；失败零写，无第二份几何 stream。 |
| 开放决策 | ① 恰好两次选择的类型组合与错误码；② jointType 枚举（Bend/Edge joint/Butt D1/D2）与 Gap/Minimal gap 范围；③ joint 行/表行/Modify Joint 的双向身份；④ B-130 内接口级细任务拆分；⑤ SPAsheet/HLC Legal 结论与整行 blocked 分类；⑥ 失败码与非钣金/无效边的零写语义。 |

#### V-F3-02 `PartStudio/sheet_metal_tab` — 钣金标签 (Sheet Metal Tab)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；严格 blocked-license；未评审/未批准/未实现/无证据。** 范围：用与翻边平行的草图轮廓在翻边上加 tab/凸舌（可多草图/多翻边）；用 Subtraction scope 去除干涉材料（可含普通零件）；可设 offset、桥接两个同模型翻边；结果反映在展开图。 |
| P0.5 计划处置（参考） | **Defer**（Phase 0.5 §2.1 的 Tab 行（表内编号 S4））；仅规划参考，不是批准/排期。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.6/§7.5；Phase 0.5 §2.1 的 Tab 行（表内编号 S4）；registry §3.12.13；W0-B `F-11-01` not-collected。验收（registry 摘要，未执行）：正常：边；长度/宽度/角度；边界：无数值上界，尺寸/角度范围未给出，需 live verification；失败：边无效、尺寸非法。附加目标断言：草图必须与目标翻边平行；可多选草图/翻边；Subtraction scope 可含普通零件；offset 示例最小 0.05；桥接两个翻边；展开图同步。 |
| 参数/DTO | `targetDto = SheetMetalTabTarget`；字段：`edge`（selection，reference）、`length`（quantity，length）、`width`（quantity，length）、`angle`（quantity，angle）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/范围/校验未冻结；manifest 条目未定义。 |
| 契约 | `C-C1`；contractHash `sha256:9b24549bb48235b6e34b3543fb3e91ef4f4883033182bb5a74a805f82eb6e029`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 F3 registry、B-130、C-047、N-133/N-123 族级映射；shared/backend/web/native/Hub 同上；不新建第二套 extrude/boolean；不引用私有源码。 |
| kernel | N-C4：N-133 + N-123（均 HLC，`LICENSE-GAP`）；SPAsheet `LICENSE-GAP`；门 N-010/011/012。Tab 的 extrude+boolean 与展开反射无公开授权通道（Phase 0.5 S4：App/拓扑映射未证）；整行 **blocked-license**，仅 fail-closed/负例。 |
| backend（B-C4 B-126..132） | B-C4 → **B-130**（族级包；WBS 摘要明确列出 tab；依赖 B-011/012/N-133）。无接口级专属任务；blocked-license，Legal 前不得产品化。B-126..B-129、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Tab 对话框/草图选择/Subtraction scope/预览；gated 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；草图求解属于上游草图，不是本接口验收；不得宣称求解覆盖。 |
| 身份/历史/ports | `ports=[]`；无 FeatureInstanceId/OutputRef；Tab 输出 body/face 与 subtraction scope 引用未定义；未来需持久 body/face 引用与失败零写；当前未定义。 |
| 事务/undo | 目标：FeatureOp + BriefcaseTxns；extrude+boolean+offset 在同一事务；一次用户动作一个 undo 项；失败零写。blocked 期间只允许 fail-closed/零写，无产品 undo。 |
| 权限/审计 | 目标 ACL/租户/actor/写租约/审计；blocked 期间无产品权限面；不得暴露未授权几何。 |
| 测试证据 | Legal 前仅 E0/E1 fail-closed/负例；E2/E3 不计入 conformance。计划断言：平行草图、多翻边、Subtraction scope（含普通零件）、offset、桥接、展开图同步。当前未执行。 |
| AI/HITL | 无 toolId；未来同一 FeatureOp/toolId；几何变更需 HITL；blocked 期间不注册 AI 工具。 |
| 许可 | **严格 BLOCKED-LICENSE**：SPAsheet/N-133/N-123 均为 LICENSE-GAP；只允许 fail-closed/负例；不得产品接线、不得 conformance/baseline v1、不得应用层近似。 |
| 版本/default off | 无产品 flag/默认；未来 default off + 批准 + 证据；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0。 |
| 回滚 | 无 schema/迁移；保持不接线/移除 gated 入口；未来 params 事实源、派生几何可重建；失败零写。 |
| 开放决策 | ① 平行草图/多翻边/桥接的精确选择语义；② Subtraction scope 是否含普通零件及 offset 默认（示例 0.05）；③ 长度/宽度/角度范围；④ Tab 输出身份与下游引用；⑤ B-130 内接口级任务；⑥ SPAsheet/HLC Legal；⑦ P0.5 Defer 是否维持。 |

#### V-F3-03 `PartStudio/sheet_metal_table` — 钣金表/展开图 (Sheet Metal Table and Flat View)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；严格 blocked-license；未评审/未批准/未实现/无证据。** 范围：查看/编辑 Bend/Rip 表与展开图；Folded/Flat/Table 视图；表↔展开图↔3D 交叉高亮；编辑半径/接缝类型/K/BA/BD；rip↔bend；展开图草图/精简 Extrude；DXF/DWG 导出。 |
| P0.5 计划处置（参考） | **Gate**（Phase 0.5 §2.1 的 Table/Flat View 行（表内编号 S15））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.17/§7.5；Phase 0.5 §2.1 的 Table/Flat View 行（表内编号 S15）；registry §3.12.14；W0-B `F-11-01` not-collected。验收（registry 摘要，未执行）：正常：Folded/Flat/Table；编辑半径/接缝类型；边界：body 必须是钣金体；view 三选一；失败：非钣金体。附加目标断言：表↔展开图↔3D 交叉高亮；表编辑生成/更新特征；仅 90° 可 Butt、非 90° 必须 Edge；Hem 行仅可移序不可编辑；Corner Break 后 Type/Style 冻结；K/BA/BD 越界标红 + tooltip；展开图草图/精简 Extrude；DXF/DWG 三种 scope。 |
| 参数/DTO | `targetDto = SheetMetalTableTarget`；字段：`body`（selection，reference）、`view`（list，enum；variant `folded; flat; table`）、`edit`（list，array）、`edit[].cornerRadius`（quantity，length）、`edit[].jointType`（string）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/范围/双向编辑语义未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:925558bbb706c788736be03a74baaff50e7947f7dfafbf5706b63b1cb7548ce1`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 F3 registry、B-130、C-047、N-133/N-123；表/展开图是模型事实的可编辑投影，不得成为第二事实源；DXF/DWG writer/导出规则需另立许可/产品决策；不新建渲染/展开内核。 |
| kernel | N-C4：N-133（unfold/flat pattern，HLC）+ N-123（HLC）；SPAsheet `LICENSE-GAP`；门 N-010/011/012。展开/unfold 数学与表同步无公开授权通道；表本身可为 Data/App，但家族依赖 SPAsheet/N-133，整行按 **blocked-license**；DXF/DWG 导出许可另为 Unknown。 |
| backend（B-C4 B-126..132） | B-C4 → **B-130**（族级包；依赖 B-011/012/N-133）。WBS 摘要未逐字列出 `sheet_metal_table`，无接口级专属任务；blocked-license，Legal 前不得产品化。B-126..B-129、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Sheet Metal Table/Flat View 面板、交叉高亮、表编辑或 DXF/DWG 导出；gated 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；展开数学不是 SolverCore 2D/3D 求解；不得宣称 solver 覆盖。 |
| 身份/历史/ports | `ports=[]`；表行必须与 bend/rip/feature 稳定身份关联；表编辑生成 Modify Joint 等特征；展开图/表是投影，不能成为第二事实源；多输出/端口未定义。 |
| 事务/undo | 目标：单元格编辑/行移动/rip↔bend 在 FeatureOp/事务内生成或更新特征；一次用户动作一个 undo 项；多单元格编辑的 undo 分组待定；失败零写、无假成功。blocked 期间只允许 fail-closed。 |
| 权限/审计 | 目标：读表/展开图与写表编辑区分权限；写需租约/ACL/审计；导出需权限与许可；blocked 期间无产品面。 |
| 测试证据 | Legal 前仅 E0/E1 fail-closed/负例；E2/E3 不计入 conformance。计划断言：交叉高亮、rip↔bend、非 90° Edge、Hem/Corner Break 限制、越界标红、展开图草图/精简 Extrude、DXF/DWG scope。当前未执行。 |
| AI/HITL | 无 toolId；未来读表可为只读 AI 工具，但编辑/导出必须 HITL；blocked 期间不注册任何工具。 |
| 许可 | **严格 BLOCKED-LICENSE**：SPAsheet/N-133/N-123；展开/unfold 与表同步不得接线；DXF/DWG 导出许可未清，须单独 fail-closed/法律结论；不得应用层近似；不得 conformance/baseline v1。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0；表列/视图枚举未冻结。 |
| 回滚 | 无 schema/迁移；表/展开图为派生投影，回滚可丢弃并重建；blocked 回滚=不接线/移除 gated 入口；未来 params 事实源；失败零写。 |
| 开放决策 | ① Folded/Flat/Table 只读 vs 可编辑；② 表行↔特征↔展开图的双向身份；③ 非 90° Edge/90° Butt 的强制；④ K/BA/BD 范围与越界错误；⑤ DXF/DWG 导出许可/scope/参数；⑥ 展开图草图/精简 Extrude 的边界；⑦ B-130 内接口级任务；⑧ SPAsheet/HLC Legal；⑨ P0.5 Gate。 |

#### V-F3-04 `PartStudio/finish_sheet_metal_model` — 结束钣金 (Finish Sheet Metal Model)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；严格 blocked-license；未评审/未批准/未实现/无证据。** 范围：停用当前活动钣金模型，之后的特征按普通 3D 模型处理；停用后的特征不影响展开图/表值；Finish 属于状态/生命周期操作。 |
| P0.5 计划处置（参考） | **Plan**（Phase 0.5 §2.1 的 Finish Sheet Metal 行（表内编号 S16））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.1（本组无独立 Finish 主题，行为在 Sheet Metal Model 正文）/§7.5；Phase 0.5 §2.1 的 Finish Sheet Metal 行（表内编号 S16）；registry §3.12.15；W0-B `F-11-01` not-collected。验收（registry 摘要，未执行）：正常：结束当前钣金模型；边界：必须有活动钣金模型，无额外数值参数；失败：无活动钣金模型。附加目标断言：激活时仅允许普通特征子集（如 Extrude Remove、Move face、Boolean、Hole），Extrude Add/Intersect 在 Finish 前不允许；Finish 后普通特征可用；停用后特征不改写展开图/表值。 |
| 参数/DTO | `targetDto = FinishSheetMetalTarget`；字段：`body`（selection，reference）；无额外数值参数；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；无默认；状态机语义未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:b0fb7deafc944bd8eba9d8858b65d342a9a792df61ddfa925bb5e7ff1873a4e0`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 F3 registry、B-130、C-047、N-133/N-123 族级映射；Finish 是 Data/App 状态机而非新内核 op；需要模型状态/表/展开图状态契约；不得新建第二套钣金状态或第二事实源。 |
| kernel | N-C4 族级分类 N-133 + N-123（HLC，`LICENSE-GAP`）；SPAsheet `LICENSE-GAP`；Finish 本身不新增内核 op（Phase 0.5 S16：Data/App），但因其所属钣金父特征族依赖 SPAsheet/N-133，本卷按整行 **blocked-license**；Legal 只允许 fail-closed/负例。 |
| backend（B-C4 B-126..132） | B-C4 → **B-130**（族级包；依赖 B-011/012/N-133）。WBS 摘要列出 finish；无接口级专属任务；blocked-license，Legal 前不得产品化；需状态机/data model 设计但不得写产品代码。B-126..B-129、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Finish 命令/状态提示/表冻结展示；ribbon 的 `endSheetMetal` 仅为 gated 引导，不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；不做求解器接线。 |
| 身份/历史/ports | `ports=[]`；需持久活动/停用状态、模型成员、表/展开图快照与 Finish 特征身份；Finish 后普通特征与展开图/表的关系需明确；当前未定义。 |
| 事务/undo | 目标：Finish 为一个可撤销生命周期特征；undo 必须恢复活动模型与表/展开图状态；停用后特征不回写展开图/表；失败零写。blocked 期间只允许 fail-closed/零写。 |
| 权限/审计 | 目标：生命周期操作需写租约/ACL/actor/审计；blocked 期间无产品面。 |
| 测试证据 | Legal 前仅 E0/E1 fail-closed/负例；E2/E3 不计入 conformance。计划断言：无活动模型失败；Extrude Add/Intersect 在 Finish 前禁止；Finish 后普通特征可用；停用后展开图/表值不变；undo 恢复。当前未执行。 |
| AI/HITL | 无 toolId；未来 AI 生命周期操作必须 HITL 预览→确认→提交 + 审计；blocked 期间不注册工具。 |
| 许可 | **严格 BLOCKED-LICENSE**：SPAsheet/N-133/N-123；即使 Finish 本身不是 unfold，也因整行族级依赖 blocked；不得以“状态操作”规避；不得产品接线/conformance/baseline v1。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0。 |
| 回滚 | 无 schema/迁移；回滚=undo 恢复活动状态/保持不接线；表/展开图快照为派生，可重建；失败零写；无第二事实源。 |
| 开放决策 | ① 活动钣金模型判定与多 body 成员；② Finish 前允许的普通特征子集；③ 停用后展开图/表冻结与快照；④ 状态机/data model 与身份；⑤ undo 语义；⑥ B-130 内接口级任务；⑦ SPAsheet/HLC Legal；⑧ P0.5 Plan 是否维持。 |

### 3.2 Disposition AIRR（2，D13）

> 本节不是“待实现 AIRR”，而是**排除处置记录**：没有任务、没有验收、没有实现、没有证据。它保留 registry 身份以便追溯，并写明重开条件；不得据此开工。

#### V-F3-05 `PartStudio/flex_pcb_model` — Flex PCB 模型 (Flex PCB Model)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed（Disposition AIRR）；EXCLUDED（D13）；不立项、不开工、不接线、不实现、无证据。** 范围：本期排除；仅保留 registry 身份与 D13 记录；不覆盖 PCB Studio/Rigid-Flex/IDX；不把 Flex PCB 当作钣金产品化。 |
| P0.5 计划处置（参考） | **Defer**（Phase 0.5 §2.3 的 Flex PCB Model 行（表内编号 X1））；仅规划参考，不是批准/排期。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.18（Convert/Extrude/Thicken；K 默认 Part Studio 0、PCB Studio 0.5；展开/表）仅用于未来重开语义；registry §3.12.16；W0-B `F-11-03` not-collected。**验收：不适用（D13 排除）**；不执行功能验收、不写测试目标、不宣称支持。 |
| 参数/DTO | registry `targetDto = FlexPcbModelTarget`；字段：`entities`（selection，array，min 1）、`thickness`（quantity，length）、`material`（string）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；仅身份元数据，不是产品契约、不冻结、不排期。 |
| 契约 | registry 有 `C-C1` 行与 contractHash `sha256:77ee84ab3b0f98dbfbedfaab536d7220355b11296f07cdf5c1bf71e24708307f`；但 D13 排除，**不构成产品契约/冻结/批准**；不得新增 Flex PCB DTO/schema。 |
| 复用/跨仓影响 | 无跨仓实现；不新增 shared/backend/web/native/Hub 任务；不借用 B-130/B-131、不借用 N-133/N-123；不引用私有源码。 |
| kernel | **无 N 任务；D13 排除；不得接线**；不得借用 N-133/N-123 或 SPAsheet/HLC 路径；不得以“钣金同族”绕过 D13。 |
| backend（B-C4 B-126..132） | **NO-FINE-TASK**：无 B-C4/B-126..132 任务；不得借用 B-130；不得新增后端处理器/RPC。 |
| UI（C-C4 C-047） | **NO-FINE-TASK**：C-047 仅为族级占位；不得新增 Flex PCB 入口/对话框/面板；不得把占位当支持。 |
| solver | **N/A**：无 SolverCore 依赖/NS 任务。 |
| 身份/历史/ports | **未定义/不排期**：无 FeatureType、无 FeatureInstanceId/OutputRef/ports；D13 不进入身份/历史迁移；重开需先定身份、ports、schema。 |
| 事务/undo | **N/A**：无产品事务/undo；不得新增写路径。 |
| 权限/审计 | **N/A**：无产品 ACL/审计面；重开需重做权限/审计设计。 |
| 测试证据 | **N/A（D13 排除）**；不执行 E0–E4；若重开按 P-12 重新定级并附独立 runner/QA 签收。当前无证据。 |
| AI/HITL | 无 toolId/MCP schema；不得注册 AI/只读工具；不得暴露 Flex PCB 能力。 |
| 许可 | **EXCLUDED（D13）**：本期排除，不开工、不产品接线；无内核/许可接线。若重开，需 Owner 新项目决定、独立 Legal 与完整 AIRR；不得假设现有授权覆盖。 |
| 版本/default off | **不存在**：无 feature flag、无产品默认；不得以 default off 包装后暴露。 |
| 回滚 | **N/A**：无产品代码/数据；若出现误接线，必须移除并 fail-closed；无迁移。 |
| 重开条件 | ① Owner 新项目决定与范围（非本卷）；② K 0/0.5（Part Studio/PCB Studio）语义；③ PCB Studio/Rigid-Flex/IDX 集成边界；④ 独立 Legal/许可结论；⑤ 完整 AIRR + ADR/schema/ports/身份；⑥ P-12 证据计划与 WBS 任务归位；⑦ 与 Sheet Metal 的族级关系重新裁决。 |
| 开放决策 | D13 维持；重开条件与任务归位；不得把本 Disposition 当作待实现 backlog；不得宣称 Flex PCB 支持/已排除项已完成。 |

#### V-F3-06 `PartStudio/finish_flex_pcb_model` — 结束 Flex PCB (Finish Flex PCB Model)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed（Disposition AIRR）；EXCLUDED（D13）；不立项、不开工、不接线、不实现、无证据。** 范围：本期排除；仅记录 Finish Flex PCB 的排除；不覆盖 PCB Studio/Rigid-Flex/IDX。 |
| P0.5 计划处置（参考） | **Defer**（Phase 0.5 §2.3 的 Finish Flex PCB 行（表内编号 X2））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.18（Unfold all/selected/none；hold face/edge；完成删除展开图面板内容；后续模型更改不影响展开图/表值）仅用于未来重开语义；registry §3.12.17；W0-B `F-11-03` not-collected。**验收：不适用（D13）**。 |
| 参数/DTO | registry `targetDto = FinishFlexPcbTarget`；字段：`body`（selection，reference）；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；仅身份元数据，不是产品契约。 |
| 契约 | registry 有 `C-C1` 行与 contractHash `sha256:11ad1e567f15f48800e3e2285e9d2a7ca642b3db6d99ea462a9e2615f95bc2ab`；D13 排除，不构成产品契约/冻结/批准。 |
| 复用/跨仓影响 | 无跨仓实现；不新增任务；不借用 B-130/B-131、N-133/N-123；不引用私有源码。 |
| kernel | **无 N 任务；D13 排除；不得接线**；不得借用 HLC/SPAsheet。 |
| backend（B-C4 B-126..132） | **NO-FINE-TASK**：无 B-C4/B-126..132 任务；不得借用 B-130；不得新增后端处理器/RPC。 |
| UI（C-C4 C-047） | **NO-FINE-TASK**：C-047 占位；不得新增 Finish Flex PCB 入口/面板。 |
| solver | **N/A**。 |
| 身份/历史/ports | **未定义/不排期**：Finish 状态、展开图/表快照、ports/身份均未定义；重开需专门 AIRR。 |
| 事务/undo | **N/A**：无产品事务/undo。 |
| 权限/审计 | **N/A**：无产品面。 |
| 测试证据 | **N/A（D13）**；不执行 E0–E4；重开按 P-12 重新定级。 |
| AI/HITL | 无 toolId；不得注册 AI 工具；不得暴露。 |
| 许可 | **EXCLUDED（D13）**：无内核/许可接线；重开需独立 Legal/完整 AIRR。 |
| 版本/default off | **不存在**；无 flag；不得暴露。 |
| 回滚 | **N/A**；误接线则移除并 fail-closed。 |
| 重开条件 | 同 V-F3-05；另需 Finish/unfold 状态、hold face/edge、展开图删除/冻结语义的专门 AIRR 与数据契约。 |
| 开放决策 | D13 维持；Finish 状态机/展开图冻结/删除语义待重开；不得宣称已实现或已排除项完成。 |

### 3.3 框架 LICENSE-CHECK（5）

#### V-F3-07 `PartStudio/frame` — 框架 (Frame)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；LICENSE-CHECK；未评审/未批准/未实现/无证据。** 范围：沿路径草图用共享截面扫掠出框架段集合；支持标准/自定义截面、路径、Merge tangent、Angle、四种角（Miter/Butt/Coped Butt/None）、Corner override、Limit frame ends、Lock profile faces。 |
| P0.5 计划处置（参考） | **Plan**（首切片候选，Phase 0.5 §2.2 的 Frame 行（表内编号 F1））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.2/§7.5；Phase 0.5 §2.2 的 Frame 行（表内编号 F1）；registry §3.12.18；W0-B `F-11-02` not-collected。验收（registry 摘要，未执行）：正常：自定义截面/标准库截面；路径；Merge tangent；Angle；四种角；Corner override；Limit frame ends；边界：Profile/Path 必须存在，路径必须连续；失败：Profile/Path 缺失、路径不连续、角类型不支持。附加目标断言：Profile 与 Path 必须在不同 Part Studio；外部 profile 必须存在于某个 version；Merge tangent 默认开；Miter 默认/可覆盖；路径可为草图曲线/顶点/边/面。 |
| 参数/DTO | `targetDto = FrameTarget`；字段：`profile.sketch`（reference）、`profile.standard`（string）、`profile.type`（string）、`profile.size`（string）、`path`（reference）、`mergeTangentSegments`（boolean）、`angle`（quantity，angle）、`angleReference`（reference）、`mirrorY`（boolean）、`defaultCorner`（enum）、`cornerOverrides`（array）、`cornerOverrides[].type`（enum）、`cornerOverrides[].flip`（boolean）、`limitFrameEnds.end`（enum）、`limitFrameEnds.ref`（reference）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/枚举/配置未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:b07f63b878cfaf0e16ce372c5d571178894a8f8c6dcef194f0a13eb24ca89cfd`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 N-107（sweep）/N-102（boolean）与 N-103/N-126 候选；shared 契约、backend B-131、web C-047、Hub 文档/版本/ACL、editor/viewer 选择；标准型材库是数据/许可问题，不得编造型材；不新建第二扫掠/第二树。 |
| kernel | N-C2：N-107（sweep）+ N-102（boolean）；miter/coped trim 为 App/拓扑，N-103/N-126 为候选；门 N-010/011/012。**非 SPAsheet 门**；Disposition 为 `USE` 或 `LICENSE-CHECK`；标准型材库内容/版本/许可另立；不得宣称 miter/coped 已有公开通道。 |
| backend（B-C4 B-126..132） | B-C4 → **B-131**（Frame profile/path/corner/gusset/end cap/cut list；依赖 B-011/012/N-107/N-102）。WBS 摘要以 Frame profile/path/corner 覆盖 frame；族级包，无接口级独立任务；LICENSE-CHECK，不得产品化至许可/证据闭合。B-126..B-130、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Frame 对话框（profile 库/路径选择/角型/override/limit ends）；现有 frame 子项为 gated 引导，不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；profile/path 草图求解属于上游草图；本接口不做 2D/3D 求解；不得宣称 solver 覆盖。 |
| 身份/历史/ports | `ports=[]`；需持久 profile 引用（跨 Part Studio/文档 + version）、path 引用、段/复合件输出身份；Frame 可产生多段/复合件（多输出候选），但 B-012/ports 未实现；不得用行号/数组下标作身份。 |
| 事务/undo | 目标：FeatureOp + BriefcaseTxns；一次 Frame 特征一个 undo 项；profile 库更新是显式动作，不在 Frame 提交中自动传播；失败零写；多段/复合件输出在同一事务；undo 恢复整组。 |
| 权限/审计 | 目标：跨文档/Part Studio profile 需读权限与 version；库为公司/个人库，共享/删除需先 Unset；写租约/actor/审计；不得读取无权限文档或无 version profile。 |
| 测试证据 | 目标 E1（native op/sweep/boolean）+ E2（backend 真栈）+ E3（C-047 UI）；Q1/独立 runner 签收。计划断言：Profile/Path 不同 Part Studio；路径连续；外部 profile 有 version；Merge tangent 默认开；Miter 默认 + override；Limit ends；失败零写。当前未执行。 |
| AI/HITL | 无 toolId/MCP schema；未来同一 FeatureOp/toolId；Frame 创建多体/复合件，需 HITL 预览→确认→提交 + 审计；外部 profile 选择需权限校验。 |
| 许可 | **LICENSE-CHECK**：N-107/N-102/N-103/N-126 为 USE 或 LICENSE-CHECK；标准型材库内容/版本/权限/再分发/许可另立（不得整库照抄 AISC/ISO/ANSI/8020/AS 等）；Register/书面结论关闭前不计入 conformance；非 blocked-license 行。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0；标准库按 version 引用、显式更新。 |
| 回滚 | 无 schema/迁移；回滚=切回型材库旧 version/Unset library（不删除内容）/保持不接线；params 事实源，段/复合件可重建；失败零写。 |
| 开放决策 | ① 标准型材库来源/内容/版本/权限/许可；② 跨 Part Studio profile 的 version/权限语义；③ 路径连续/merge tangent/lock faces 的校验；④ Miter/Butt/Coped Butt/None 与 override 枚举；⑤ Limit frame ends 语义；⑥ 多段/复合件输出身份与 ports；⑦ B-131 内接口级任务；⑧ 许可 Register 关闭；⑨ P0.5 Plan。 |

#### V-F3-08 `PartStudio/frame_trim` — 框架修剪 (Frame Trim)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；LICENSE-CHECK；未评审/未批准/未实现/无证据。** 范围：按有序组（Ordered groups）或面/平面/Mate connector 修剪框架段；支持 Opposite、Trim to face boundaries。 |
| P0.5 计划处置（参考） | **Plan**（Phase 0.5 §2.2 的 Frame Trim 行（表内编号 F3））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.19/§7.5；Phase 0.5 §2.2 的 Frame Trim 行（表内编号 F3）；registry §3.12.19；W0-B `F-11-02` not-collected。验收（registry 摘要，未执行）：正常：Ordered groups；Face/Plane；Opposite；Trim to face boundaries；边界：type 决定 groups 或 parts/trimTo 条件必填；失败：组无效、面无效、不可修剪。附加目标断言：Ordered groups 默认；Face 可选面/平面/显式或隐式 Mate connector；Trim to face boundaries 默认勾选，取消则延伸超过面边。 |
| 参数/DTO | `targetDto = FrameTrimTarget`；字段：`type`（enum；variant `orderedGroups; face`）、`groups`（array；条件 `type == orderedGroups`）、`parts`（array；条件 `type == face`）、`trimTo`（reference；条件 `type == face`）、`opposite`（boolean）、`trimToFaceBoundaries`（boolean）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/条件校验未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:d0492837a342204a63a71fcdb62ad461ed1205d6740b94d589966ff379e64c46`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 N-103（intersection/trim）+ N-126（split）+ N-107（frame segment）；B-131；C-047；不新建修剪内核；面/平面/MC 引用需持久；标准库许可另立。 |
| kernel | N-C2：N-103 + N-126；N-107 为框架段依赖；门 N-010/011/012。miter/coped/trim 的 App/拓扑映射未证（Phase 0.5 F3）；Disposition 为 `USE` 或 `LICENSE-CHECK`；不得宣称已有公开 trim 通道。 |
| backend（B-C4 B-126..132） | B-C4 → **B-131**（族级包；依赖 B-011/012/N-107/N-102）。WBS 摘要未逐字列出 `frame_trim`（但属于 Frame 族），无接口级独立任务；LICENSE-CHECK，不得产品化至许可/证据闭合。B-126..B-130、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Frame Trim 对话框（Ordered groups/Face/MC/Opposite/Trim to face boundaries）；gated 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；不做求解器接线。 |
| 身份/历史/ports | `ports=[]`；需持久 group/parts/face/plane/MC 引用与修剪后 body 身份；当前未定义；不得用行号/数组下标作身份。 |
| 事务/undo | 目标：FeatureOp + BriefcaseTxns；一次修剪特征一个 undo 项；失败零写；组/面无效不得半修剪；undo 恢复整组。 |
| 权限/审计 | 目标：face/plane/MC 引用需同一文档/权限；写租约/actor/审计；不得读取无权限引用。 |
| 测试证据 | 目标 E1+E2+E3；计划断言：Ordered groups 默认；Face + MC；trim to face boundaries 默认勾选；Opposite；失败不可修剪零写。当前未执行。 |
| AI/HITL | 无 toolId；未来同一 FeatureOp/toolId；修剪为破坏性几何操作，需 HITL 预览→确认→提交 + 审计。 |
| 许可 | **LICENSE-CHECK**：N-103/N-126/N-107 为 USE 或 LICENSE-CHECK；标准型材库/表内容另立；Register 关闭前不计入 conformance；非 blocked-license。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0。 |
| 回滚 | 无 schema/迁移；回滚=保持不接线/移除 gated 入口；params 事实源，修剪结果可重建；失败零写。 |
| 开放决策 | ① Ordered groups vs Face 条件必填；② 显式/隐式 MC 是否纳入首版；③ Trim to face boundaries 默认/取消语义；④ 修剪后 body/段身份；⑤ B-131 内接口级任务；⑥ 许可 Register；⑦ P0.5 Plan。 |

#### V-F3-09 `PartStudio/gusset` — 角撑 (Gusset)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；LICENSE-CHECK；未评审/未批准/未实现/无证据。** 范围：在相邻框架段之间创建 Triangle/Rectangle 角撑；控制沿边长度、跨框宽度厚度、居中/对齐定位与可选偏移；结果为独立零件。 |
| P0.5 计划处置（参考） | **Plan**（Phase 0.5 §2.2 的 Gusset 行（表内编号 F4））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.20/§7.5；Phase 0.5 §2.2 的 Gusset 行（表内编号 F4）；registry §3.12.20；W0-B `F-11-02` not-collected。验收（registry 摘要，未执行）：正常：三角/矩形；长度/厚度；居中/对齐；偏移；边界：无数值上界，长度/厚度/偏移范围需 live verification；失败：圆管/角类型 None、边无效、尺寸非法。附加目标断言：选择框架段切口面的线性边（可多选）；Centered 或 Aligned + Alignment entity；offset 可选；Gusset 为独立零件。 |
| 参数/DTO | `targetDto = GussetTarget`；字段：`edges`（array，min 1）、`type`（enum；variant `triangle; rectangle`）、`length`（length）、`thickness`（length）、`position.kind`（enum）、`position.edge`（reference；条件 `position.kind == aligned`）、`position.flip`（boolean）、`offset`（length）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/范围未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:48a4af1b95b4d21250cd5809c4235f5a5f64ff68fe8115852669ff3f143c4c0b`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 N-105（extrude）+ N-102（boolean）；B-131；C-047；独立零件输出；不新建第二套布尔/extrude；标准库许可另立。 |
| kernel | N-C2：N-105（extrude）+ N-102（boolean）；门 N-010/011/012；App/拓扑映射未证（Phase 0.5 F4）；Disposition 为 `USE` 或 `LICENSE-CHECK`；不得宣称已有公开 gusset 通道。 |
| backend（B-C4 B-126..132） | B-C4 → **B-131**（族级包；依赖 B-011/012/N-107/N-102）。WBS 摘要明确列出 gusset；无接口级独立任务；LICENSE-CHECK，不得产品化至许可/证据闭合。B-126..B-130、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Gusset 对话框/边选择/类型/定位/offset；gated 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；不做求解器接线。 |
| 身份/历史/ports | `ports=[]`；Gusset 为独立零件输出；需持久边引用与零件身份；当前未定义；不得用行号/数组下标作身份。 |
| 事务/undo | 目标：FeatureOp + BriefcaseTxns；extrude+boolean 同一事务；一次用户动作一个 undo 项；失败零写；undo 删除整组输出。 |
| 权限/审计 | 目标：边引用需同一文档/权限；写租约/actor/审计；不得读取无权限引用。 |
| 测试证据 | 目标 E1+E2+E3；计划断言：Triangle/Rectangle；Centered/Aligned；offset；圆管段/None 拒绝；独立零件。当前未执行。 |
| AI/HITL | 无 toolId；未来同一 FeatureOp/toolId；布尔/加料需 HITL；不得注册独立工具。 |
| 许可 | **LICENSE-CHECK**：N-105/N-102 为 USE 或 LICENSE-CHECK；标准库/表另立；Register 关闭前不计入 conformance；非 blocked-license。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0。 |
| 回滚 | 无 schema/迁移；回滚=保持不接线/移除 gated 入口；零件为派生输出可删除；失败零写。 |
| 开放决策 | ① Triangle/Rectangle 与 Centered/Aligned 枚举；② 长度/厚度/offset 范围；③ 圆管/None 拒绝的错误码；④ 独立零件身份与 Parts list 展示；⑤ B-131 内接口级任务；⑥ 许可 Register；⑦ P0.5 Plan。 |

#### V-F3-10 `PartStudio/end_cap` — 端盖 (End Cap)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；LICENSE-CHECK；未评审/未批准/未实现/无证据。** 范围：为框架段端面创建端盖；支持 Match profile/Rectangle/Circle/Internal、厚度/偏移/反向、矩形角处理、Internal 偏移。 |
| P0.5 计划处置（参考） | **Defer**（Phase 0.5 §2.2 的 End Cap 行（表内编号 F5））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.21/§7.5；Phase 0.5 §2.2 的 End Cap 行（表内编号 F5）；registry §3.12.21；W0-B `F-11-02` not-collected。验收（registry 摘要，未执行）：正常：四种截面；厚度/偏移/反向；矩形角处理；Internal 偏移；边界：profileType 决定 rectangle/internal 条件字段；失败：端面无效、截面不支持。附加目标断言：可选多个端面；Rectangle 需角处理；Internal 需相对端面偏移；端盖为独立几何/框架集合一部分。 |
| 参数/DTO | `targetDto = EndCapTarget`；字段：`faces`（array，min 1）、`profileType`（enum；variant `matchProfile; rectangle; circle; internal`）、`thickness`（length）、`reverseThickness`（boolean）、`offset`（length）、`reverseOffset`（boolean）、`cornerTreatment`（string；条件 `profileType == rectangle`）、`internalOffset`（length；条件 `profileType == internal`）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/条件校验未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:2aeffa27ab243011547a0f846c15f00e215bada8d044fc661d0b8ed112cf0444`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 N-105（extrude）+ N-107（frame segment）+ N-102（boolean）；B-131；C-047；端盖为独立几何；profile match 语义未证；不新建第二套 extrude/boolean。 |
| kernel | N-C2：N-105 + N-107 + N-102；门 N-010/011/012；profile match 为 Unknown（Phase 0.5 F5）；Disposition 为 `USE` 或 `LICENSE-CHECK`；不得宣称已有公开 end cap 通道。 |
| backend（B-C4 B-126..132） | B-C4 → **B-131**（族级包；依赖 B-011/012/N-107/N-102）。WBS 摘要明确列出 end cap；无接口级独立任务；LICENSE-CHECK，不得产品化至许可/证据闭合。B-126..B-130、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 End Cap 对话框/端面选择/四种 profile/反向/角处理；gated 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；不做求解器接线。 |
| 身份/历史/ports | `ports=[]`；端盖为独立几何/框架集合输出；需持久端面引用与端盖身份；当前未定义。 |
| 事务/undo | 目标：FeatureOp + BriefcaseTxns；一次端盖特征一个 undo 项；失败零写；undo 删除端盖输出。 |
| 权限/审计 | 目标：端面引用需同一文档/权限；写租约/actor/审计；不得读取无权限引用。 |
| 测试证据 | 目标 E1+E2+E3；计划断言：四种 profileType；Rectangle 角处理；Internal 偏移；厚度/偏移反向；端面无效失败。当前未执行。 |
| AI/HITL | 无 toolId；未来同一 FeatureOp/toolId；创建几何需 HITL；不得注册独立工具。 |
| 许可 | **LICENSE-CHECK**：N-105/N-107/N-102 为 USE 或 LICENSE-CHECK；标准库/表另立；Register 关闭前不计入 conformance；非 blocked-license。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0。 |
| 回滚 | 无 schema/迁移；回滚=保持不接线/移除 gated 入口；端盖为派生输出可删除；失败零写。 |
| 开放决策 | ① 四种 profileType 与条件字段；② Rectangle 角处理默认；③ Internal 偏移语义；④ profile match 的内核映射；⑤ 端盖身份/Parts list；⑥ B-131 内接口级任务；⑦ 许可 Register；⑧ P0.5 Defer 是否维持。 |

#### V-F3-11 `PartStudio/cut_list` — 切割清单 (Cut List)

| 字段 | 内容 |
|---|---|
| 状态/范围 | **Draft / Proposed；常规 AIRR 草案；catalog-only；LICENSE-CHECK；未评审/未批准/未实现/无证据。** 范围：把选定框架段生成开放复合零件与 Cut List 表；支持 Select all frames/逐选、列覆盖、列移动/隐藏/复制、表编辑（删除 override 后更新）；推荐装配插入复合零件以保证 BOM 正确。 |
| P0.5 计划处置（参考） | **Gate**（Phase 0.5 §2.2 的 Cut List 行（表内编号 F6））；仅规划参考。 |
| 参考/验收 | 参考：Onshape Help `ps-sheet-frame.md` §4.22/§7.5；Phase 0.5 §2.2 的 Cut List 行（表内编号 F6）；registry §3.12.22；W0-B `F-11-02` not-collected。验收（registry 摘要，未执行）：正常：全选/逐选；复合零件；列覆盖；表编辑；边界：frames 可为空且 selectAll=true；列覆盖必须指定 column/value；失败：无框架段。附加目标断言：Item/Qty/Length/Angle 1/Angle 2 不可覆盖；Select all 自动包含 gussets 与 end caps 并在 Description 标注；未赋值列不显示，未 override 的框架显示 “Not set”。 |
| 参数/DTO | `targetDto = CutListTarget`；字段：`frames`（selection，array，min 0）、`selectAll`（boolean）、`columnOverrides`（array）、`columnOverrides[].allFrames`（boolean）、`columnOverrides[].column`（string）、`columnOverrides[].value`（string）。`paramsVersion=0`、`definitionVersion=0`、`ports=[]`；默认/列校验未冻结。 |
| 契约 | `C-C1`；contractHash `sha256:d3eef112b435ed9f2c99990ea73f97b3838dcc456c2d299448324257fc62a7e7`；registry 0.1.0；hash 非冻结/批准；无并行 DTO。 |
| 复用/跨仓影响 | 复用 N-102/N-107 的框架段；B-131；C-047；复合零件/表是派生输出；无新增 native op；不新建 BOM/装配域；标准库/表/复合零件许可另立。 |
| kernel | N-C2：**无新增内核 op**；Cut List 为派生表/复合零件，依赖 N-102/N-107 的框架段；不得虚构 N 任务；Disposition 为 `LICENSE-CHECK`（表/库/复合零件），非 blocked-license。 |
| backend（B-C4 B-126..132） | B-C4 → **B-131**（族级包；WBS 摘要明确列出 cut list；依赖 B-011/012/N-107/N-102）。无接口级独立任务；LICENSE-CHECK；无新增 native op。B-126..B-130、B-132 不适用。 |
| UI（C-C4 C-047） | C-C4 → **C-047**（族级）。当前无已实现 Cut List 面板/Select all/列覆盖/列操作/复合零件；gated `cutList` 入口不等于支持。 |
| solver | 无 SolverCore 依赖/NS 任务；不做求解器接线。 |
| 身份/历史/ports | `ports=[]`；Cut List 有复合零件 + 表两个输出候选，但无端口定义；表是模型事实/框架段的投影，不得成为第二事实源；复合零件/表行身份未定义；B-012 未实现。 |
| 事务/undo | 目标：一次 Cut List 特征创建复合零件 + 表，作为一个 undo 组；列覆盖是特征参数；表编辑/删除 override 生成/更新特征；失败零写、无半表/半零件；多输出提交需 B-012/ports。 |
| 权限/审计 | 目标：复合零件/表/BOM 边界权限；写租约/actor/审计；不得声称 BOM/装配能力；标准库/表内容许可另立。 |
| 测试证据 | 目标 E0/E1（表/复合件契约）+ E2（backend 真栈）+ E3（C-047 UI）；无新增 native op；Q1/独立 runner 签收。计划断言：Select all 含 gusset/end cap；不可覆盖列拒绝；未赋值列不显示；"Not set"；删除 override 更新表；复合零件创建。当前未执行。 |
| AI/HITL | 无 toolId；未来读表可只读 AI，但创建复合零件/列覆盖/表编辑需 HITL 预览→确认→提交 + 审计；不得注册独立工具。 |
| 许可 | **LICENSE-CHECK**：无新增内核授权门；表/复合零件/标准库/权限/再分发待定；不得宣称 BOM/标准库已清；Register 关闭前不计入 conformance；非 blocked-license。 |
| 版本/default off | 无产品 flag/默认；未来 default off；v1 默认写路径；shared 1.92 冲突未统一；paramsVersion 0；BOM/复合零件契约未冻结。 |
| 回滚 | 无 schema/迁移；回滚=删除派生复合零件/表或保持不接线；params/框架段为事实源，表可重建；失败零写；无第二事实源。 |
| 开放决策 | ① selectAll vs 逐选/空 frames 语义；② 不可覆盖列与 override column/value 校验；③ Description 对 gusset/end cap 的标注；④ 复合零件/表/BOM 边界与权限；⑤ 多输出身份/ports；⑥ 表编辑/undo 分组；⑦ B-131 内接口级任务；⑧ 标准库/表许可；⑨ P0.5 Gate。 |

---

## 4. 汇总、评审入口与开工前置

### 4.1 汇总计数（再次核对）

| 维度 | 值 | 说明 |
|---|---:|---|
| 条目 | **11** | 4 钣金 + 2 Flex + 5 框架 |
| 常规 AIRR | **9** | V-F3-01..04、V-F3-07..11 |
| Disposition AIRR | **2** | V-F3-05..06（D13） |
| 严格 blocked-license | **4** | V-F3-01..04 |
| LICENSE-CHECK | **5** | V-F3-07..11 |
| EXCLUDED（D13） | **2** | V-F3-05..06 |
| NO-FINE-TASK | **2** | V-F3-05..06 |
| 有 B-C4/B-130/B-131 族级任务 | **9** | 4 钣金 + 5 框架；接口级细分仍需族内归位 |
| C-C4/C-047 覆盖 | **11** | Flex 为占位，不实现 |
| P0.5 处置（参考） | **Gate 3 / Plan 4 / Defer 4** | 仅 Phase 0.5 计划参考，不是批准/排期 |
| F1/F2 条目 | **0** | 本卷仅 F3 |
| Approved/Implemented/Supported | **0/0/0** | 未批准/未实现/未 supported |
| 已执行 E0–E4 | **0** | 未运行测试/构建/真栈/发布 |

### 4.2 任务与许可汇总

- **B-130（钣金族）**：覆盖 V-F3-01..04；依赖 B-011/012/N-133；blocked-license；Legal 前只允许 fail-closed/负例。WBS 摘要列举 model/bend/flange/hem/jog/relief/tab/loft/finish；`make_joint`/`table` 等接口级细分未单列（Finish 由摘要的 `finish` 覆盖），需在 B-130 内登记，**不得以族级包冒充接口完成**。
- **B-131（Frame 族）**：覆盖 V-F3-07..11；依赖 B-011/012/N-107/N-102；LICENSE-CHECK；标准型材库/表/复合零件内容另立。WBS 摘要列出 profile/path/corner/gusset/end cap/cut list；`frame_trim` 未逐字列出但属于 Frame 族，需在 B-131 内登记。
- **C-047**：覆盖 11 项 UI；Flex 2 项仅为占位；其余 9 项无接口级独立 UI 任务，需在 C-047 内逐项拆分/验收。
- **N 任务**：钣金 4 项映射 N-C4/N-133+N-123（HLC，blocked）；框架 5 项映射 N-C2 的 N-102/N-103/N-105/N-107/N-126（USE 或 LICENSE-CHECK）；`cut_list` 无新增 op；Flex 2 项无 N 任务（D13）。
- **Solver**：11 项均无 NS-001..012 任务；不得宣称 SolverCore 覆盖。

### 4.3 必须由 Owner/CCB/ARB/Legal 决定的事项

1. **Legal/许可**：SPAsheet、HLC（N-123/N-133）的书面结论；`ThickenSheet`/healing/tolerant stitch/InterOp 的 fail-closed 边界；DXF/DWG 导出许可；标准型材库/表内容/再分发许可；Flex PCB 重开的独立 Legal。
2. **契约/版本**：registry 126/122/153 和解；shared 1.92 的 CCB 与 freeze matrix 状态统一；`paramsVersion`/`definitionVersion`/manifest/ports 的冻结；本卷 11 个 target DTO（如 `MakeJointTarget`）的默认/枚举/单位/校验。
3. **内核**：钣金折弯/展开/joint 是否有公开授权通道；Frame 的 miter/coped/trim/profile match 的 App/拓扑映射；`cut_list` 无新增 op 的边界；不得以应用层近似替代。
4. **后端/evaluator**：B-011/B-012/B-013/B-014/B-016 的落地；B-130/B-131 内的接口级任务拆分；Sheet Metal 状态机/表同步；Frame/Cut List 多输出；Cut List 复合零件/BOM 边界。
5. **UI/证据**：C-047 的逐项 UI 拆分；W0-B F-11-01/02/03 的 live 采集；E2/E3 独立 runner/隔离栈资源；不得以 jsdom/StandaloneDb 代替。
6. **Gate/阶段**：G0 NO-GO/G1 0/15 不因本卷改变；开工前必须有 AIRR 批准、ADR/CCB/ARB（适用时）、Legal（受限项）、P-12 证据计划与 Owner 签字。
7. **D13 Flex PCB**：维持排除；重开需 Owner 新项目决定、K 0/0.5、PCB Studio 集成、独立 Legal、完整 AIRR、ADR/schema/ports、P-12 证据与 WBS 归位。

### 4.4 开工前置（逐项，P0-04/P-13）

任何一项进入实现前，必须同时具备：

1. 本 AIRR 经架构/内核/前端/QA 评审并由 Owner 批准（当前为 Draft/Proposed，未评审）；
2. 复用矩阵与跨仓影响完成（shared/backend/web/editor/viewer/native/Hub），无第二写管道/第二树/第二渲染；
3. 身份/历史/ports 契约（FeatureInstanceId、OutputRef、OutputRevision、historyPosition）已冻结或明确阶段性方案；
4. 事务/undo/失败零写/标准事件方案已评审；
5. 权限/审计/租户/actor/AI-HITL 方案已评审；
6. 受限项已获 Legal/许可书面结论；blocked 行不得开工；
7. P-12 证据计划、隔离栈、Q1/独立 runner 与红测试登记就绪；
8. version/default off/回滚/迁移方案（如有 schema）完成；
9. 新契约/schema/native/渲染/求解器/迁移已按 P0-04 立 ADR。

> 上述任何一项未满足，均不得写产品代码；不得用“先做出来再说”、原型、jsdom 测试或 mock 绕过。

---

## 5. 不宣称与 Gate 基线

- 不宣称任何 F3 interface 已 `supported`/`full`/已实现/已验收/已产品启用/已批准/已冻结。
- 不宣称本卷是 AIRR 批准、ADR、CCB/ARB 结论、Legal 结论、接口冻结、manifest 冻结或发布记录。
- 不宣称 `covered`、`doc-explicit`、`Gate`、`Plan`、`Defer` 等于能力完成、任务完成或验收证据。
- 不宣称任何 native op、FeatureType、RPC/schema、UI、表/展开图、复合零件、迁移或发布已接线。
- 不宣称 F3 全族完成；本卷只是 11 行子集；F3 全族 15 行 blocked-license 的结论不因本卷缩小而改变。
- 不宣称 Flex PCB 产品化/许可已清；D13 排除维持，重开需独立决定与 Legal。
- 不宣称标准型材库/表/DXF-DWG 导出已获授权；这些是 LICENSE-CHECK/开放决策。
- 不改变 Gate 基线：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径；shared 1.92 状态冲突未统一，保守视为未冻结。
- 编制说明：本卷为只读规划文档；未修改产品代码，未 commit/push。

---

## 附录 A：11 项计数、ID 与字段自检

### A.1 条目清单（11）

1. `PartStudio/sheet_metal_make_joint` — 创建接缝 (Sheet Metal Make Joint)
2. `PartStudio/sheet_metal_tab` — 钣金标签 (Sheet Metal Tab)
3. `PartStudio/sheet_metal_table` — 钣金表/展开图 (Sheet Metal Table and Flat View)
4. `PartStudio/finish_sheet_metal_model` — 结束钣金 (Finish Sheet Metal Model)
5. `PartStudio/flex_pcb_model` — Flex PCB 模型 (Flex PCB Model)
6. `PartStudio/finish_flex_pcb_model` — 结束 Flex PCB (Finish Flex PCB Model)
7. `PartStudio/frame` — 框架 (Frame)
8. `PartStudio/frame_trim` — 框架修剪 (Frame Trim)
9. `PartStudio/gusset` — 角撑 (Gusset)
10. `PartStudio/end_cap` — 端盖 (End Cap)
11. `PartStudio/cut_list` — 切割清单 (Cut List)

### A.2 自检表

| 检查 | 结果 |
|---|---|
| 总条目 | **11** |
| 唯一 interfaceId | **11/11** |
| 目录 ID | F3-12..F3-22 子集，**11/11** |
| F1 条目 | **0** |
| F2 条目 | **0** |
| 常规 AIRR | **9** |
| Disposition AIRR | **2** |
| 严格 blocked-license | **4** |
| LICENSE-CHECK | **5** |
| EXCLUDED（D13） | **2** |
| NO-FINE-TASK | **2** |
| contractHash 与 registry 对照 | **11/11**（行哈希，非冻结） |
| 字段完整性（状态/范围、参考/验收、参数/DTO、契约、复用/跨仓、kernel、backend、UI、solver、身份/历史/ports、事务/undo、权限/审计、测试证据、AI/HITL、许可、版本/default off、回滚、开放决策） | **11/11**（Flex 以 Disposition 语义填写 N/A/NO-FINE-TASK） |
| Approved / Implemented / Supported | **0 / 0 / 0** |
| 已执行 E0–E4 | **0** |
| Gate 基线 | **G0 NO-GO / G1 formal 0/15 / full=0 / 无 release（未改变）** |

### A.3 许可行数自检

- 严格 blocked-license：**4**（V-F3-01、V-F3-02、V-F3-03、V-F3-04）。
- LICENSE-CHECK：**5**（V-F3-07、V-F3-08、V-F3-09、V-F3-10、V-F3-11）。
- EXCLUDED（D13）：**2**（V-F3-05、V-F3-06）。
- 合计：**11**；与总条目一致。

### A.4 Disposition 自检

- Disposition AIRR 数：**2**（`flex_pcb_model`、`finish_flex_pcb_model`）。
- 两项均标 **NO-FINE-TASK**；无 B/C/N/NS 任务；不实现、不接线、不验收。
- 重开条件已逐项写明：Owner 新项目决定、K 0/0.5、PCB Studio 集成、独立 Legal、完整 AIRR、ADR/schema/ports、P-12 证据、WBS 归位。
- 未把 Flex PCB 借用为 B-130/B-131 或 N-133/N-123 的任务；未宣称支持。
