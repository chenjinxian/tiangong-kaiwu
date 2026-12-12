# AIRR 卷 — F1 实体特征后续批（F1-A，11 项）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed（2026-12-12）。**
> 本卷是 AIRR 卷草案（逐项字段展开），**不是 AIRR 批准、不是 ADR/CCB/ARB 记录、
> 不是接口冻结、不是实现、不是证据验收、不是产品启用、不是发布**。每一 interface
> 开工前仍必须按其独立完整 AIRR 评审/批准（P0-04）；本卷不替代该批准。
>
> **Owner 批准边界**：Owner 2026-12-12 批准记录
> （`docs/architecture/OWNER-APPROVAL-2026-12-12.md`）批准的是**目录/方向/规划
> 基线**（含四份 AIRR-lite 目录，含 F1 33 项目录），**不是**本卷任何 interface 的
> 实现、接口、schema、native、UI、证据、许可或 release。本卷仍为 Draft / Proposed。
>
> **范围**：F1 实体特征中的 **11 项后续批**（registry `family=F1`）：
> `PartStudio/revolve`、`PartStudio/sweep`、`PartStudio/loft`、`PartStudio/thicken`、
> `PartStudio/enclose`、`PartStudio/fillet`、`PartStudio/hole`、`PartStudio/chamfer`、
> `PartStudio/shell`、`PartStudio/draft`、`PartStudio/body_draft`。
> **不包含** S1/S2 草图、F2 曲面/曲线、F3 钣金/框架、X 变量/标签、特征树 TREE/EDIT
> 行；本卷不是草图卷。
>
> **首切片边界（固定）**：**首切片只有 Extrude**，见另卷
> `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md`（Owner Approved /
> 未实现）。**本卷 11 项全部是后续（非首切片）**；本卷不改变 Extrude 首切片范围、
> 不把任何一项塞入首切片。
>
> **Gate 基线（固定，不因本卷变化）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、能力账本 `full=0`、无 release**；W0 reviewed=5 /
> accepted=0；v1 仍是产品默认写路径；shared `LubanFeatureRpcInterface`
> 工作树 1.92.0 存在 CCB-20261211-003（Approved default-off）与
> `INTERFACE-FREEZE-MATRIX`（Proposed/未签）的跨文档状态冲突；在正式对账前，
> 本卷**保守视为未冻结**，不宣称任何一方为最终状态。
>
> **文件头计数（本卷）**：
> - **条目数：11**（interfaceId 逐字取自 registry；无新增、无改名、无第二 ID）。
> - **索引：§0.2**（11 项逐项索引）。
> - **许可行数（按整行主分类）：USE 8 / LICENSE-CHECK 2 / blocked-license 1 = 11**；
>   另 **1 行（`PartStudio/enclose`）含 blocked-license 子项**（N-109 Advanced
>   Covering），该行主分类仍为 LICENSE-CHECK，不重复计入整行 blocked 数。
> - **NO-FINE-TASK：5 处，涉及 3 个 interface**（`PartStudio/enclose` 的 kernel 与
>   UI、`PartStudio/thicken` 的 UI、`PartStudio/body_draft` 的 kernel 与 UI）。
>   逐项见 §0.4 与各条目「开放决策」；本卷不新造任务 ID。
> - **AIRR 状态**：11 项在目录口径均为 `catalog-only`；本卷提供 17 字段展开草案，
>   但不把任何一项升级为已批准/已实现/已冻结/有证据。
>
> **不宣称**：本卷不宣称任何 interface 已 supported、已实现、已测试、已接真栈、
> 已产品启用、已 1:1 对齐、许可已清或接口已冻结。所有验收均为**规划验收，未执行**；
> 所有证据级均为**目标**，当前无 E2/E3 证据。
>
> **只写文档**：本文件是本次任务唯一新增并保留的文件；未修改产品代码/测试/配置/
> 冻结记录；未运行测试、构建、StandaloneDb、Playwright、真栈或发布命令；
> 未 commit/push。

- 标题：AIRR 卷 — F1 实体特征后续批（F1-A，11 项）
- 日期：2026-12-12
- Owner：项目 Owner（2026-12-12 第二轮批准本卷**文档/方向/规划基线**；
  无正式签字栏；每项独立 AIRR 的批准/签字与 CCB/ARB 仍开放）
- 关联需求/任务：C-C0 F1 后续批；P-13 逐特征 AIRR 程序；P-02/P-04/P-10/P-12/
  P-15；WBS 任务见 §0.2 与各条目（B-102/103/104/107/111/112/113/114/116/145/148；
  N-101/102/106/107/108/109/110/111/113/114/115/116/127/129/132；
  C-040/041/043）
- 预计影响仓：`luban-cad/packages/shared`（契约对齐，本卷不改）、
  `luban-cad/apps/web`（C-C4 UI，本卷不改）、私有 `modeling-server`（B 特征
  执行，本卷不改）、私有 `imodel-native`（N 内核 op，本卷不改）、`docs`
  （本卷）；`editor`/`viewer`/`itwinjs-core` 预期不改；Hub/webhook-agent 不涉及
- 是否需要 ADR：**条件性需要**——任何新/变更 DTO、FeatureType、manifest、
  RPC 字段/方法、native op、schema/迁移、渲染/预览管线、求解器接口、UI 工具、
  AI/MCP schema 必须先立 ADR；本卷不批准任何 ADR

---

## 0. 文件头：计数、索引、许可行数与字段口径

### 0.1 计数核对（只读 registry / C-C0 / manifest）

> 以下为编写本卷时的**只读核对**；不是产品测试、不是 E 级证据、不是能力升级。
> registry 与 C-C0 均可能随 C-001/X-010b 和解而变化；本卷只对当前版本有效。

| 检查 | 结果 |
|---|---|
| 本卷 interfaceId 数 | **11**；逐字取自 `docs/parity/part-studio-interface-registry.json`（registryVersion `0.1.0`，schemaVersion 1） |
| interfaceId 唯一性 | **11/11 唯一**；无第二 ID、无别名、无自造 ID |
| `family` | **11/11 = `F1`**（实体特征）；0 项为 S1/S2 草图 |
| C-C0 对应 | 11 行均存在于 `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` 的 F1 行；scope 均为 `covered` |
| F1 总数背景 | C-C0 F1 共 **33**（covered 32 / excluded 1）；本卷只覆盖其中 **11** 项，不外推其余 22 项 |
| 首切片项 | **0**；首切片仅 Extrude（另卷） |
| AIRR 状态 | **11/11 catalog-only（目录口径）**；本卷为 Draft/Proposed 卷草案；无一项 detailed/approved |
| 证据现状 | **11/11 无 E2/E3 证据**；`doc-explicit` 是语义置信度，不是 E0–E4 证据级 |
| manifest（shadow） | 生成器模式 `shadow`、21 entries、frozen `0/21`；本卷 8 项有 shadow 条目，**`thicken`/`enclose`/`body_draft` 无 manifest 条目**（只读检索） |
| shared GS SPI（只读） | `gs-feature-spi.ts` 当前对 `PartStudio/thicken`、`PartStudio/enclose`、`PartStudio/body_draft` 使用 `unsupportedInterface`；这是当前 shadow 接线状态，不是永久排除，也不等于许可结论 |

### 0.2 索引（11 项）

> `contract` 均含 **C-C1 + C-C1a**（含义见 §1.2）。`kernel`/`backend`/`UI` 为规划映射；
> **不是已完成任务**。`NO-FINE-TASK` 列只标记“无专属细任务”的槽位。

| # | interfaceId | 名称 | 范围 | contract | kernel | backend | UI | 许可（整行） | NO-FINE-TASK | AIRR 状态 |
|---:|---|---|---|---|---|---|---|---|---|---|
| 1 | `PartStudio/revolve` | 旋转 (Revolve) | 后续 P2/G4 | C-C1 + C-C1a | N-C2；N-106（+N-101/N-102） | B-C2；B-102 | C-C4；C-040 | USE | — | catalog-only / 本卷 Draft |
| 2 | `PartStudio/sweep` | 扫掠 (Sweep) | 后续 P2/G4 | C-C1 + C-C1a | N-C2；N-107（+N-101/N-102） | B-C2；B-103 | C-C4；C-040 | USE | — | catalog-only / 本卷 Draft |
| 3 | `PartStudio/loft` | 放样 (Loft) | 后续 P2/G4 | C-C1 + C-C1a | N-C2；N-108（+N-101） | B-C2；B-104 | C-C4；C-040 | USE | — | catalog-only / 本卷 Draft |
| 4 | `PartStudio/thicken` | 加厚 (Thicken) | 后续 P2；许可关闭 | C-C1 + C-C1a | N-C3；N-116（blocked）+ N-115 | B-C3；B-116（blocked） | C-C4（无专属） | **blocked-license** | **UI** | catalog-only / 本卷 Draft |
| 5 | `PartStudio/enclose` | 封闭 (Enclose) | 后续 P2；许可核查 | C-C1 + C-C1a | N-C2/N-C3；N-109/N-132/N-102 | B-C2；B-145 | C-C4（无专属） | LICENSE-CHECK（含 blocked 子项） | **kernel + UI** | catalog-only / 本卷 Draft |
| 6 | `PartStudio/fillet` | 圆角 (Fillet) | 后续 P2 | C-C1 + C-C1a | N-C3；N-110/N-111 | B-C3；B-111 | C-C4；C-043 | USE | — | catalog-only / 本卷 Draft |
| 7 | `PartStudio/hole` | 孔 (Hole) | 后续 P2 | C-C1 + C-C1a | N-C3；N-129（+N-101/N-102） | B-C2；B-107 | C-C4；C-041 | USE | — | catalog-only / 本卷 Draft |
| 8 | `PartStudio/chamfer` | 倒角 (Chamfer) | 后续 P2 | C-C1 + C-C1a | N-C3；N-113 | B-C3；B-112 | C-C4；C-043 | USE | — | catalog-only / 本卷 Draft |
| 9 | `PartStudio/shell` | 抽壳 (Shell) | 后续 P2；许可核查 | C-C1 + C-C1a | N-C3；N-114（+N-115 路径） | B-C3；B-113 | C-C4；C-043 | LICENSE-CHECK | — | catalog-only / 本卷 Draft |
| 10 | `PartStudio/draft` | 拔模 (Draft) | 后续 P2 | C-C1 + C-C1a | N-C3；N-127 | B-C3；B-114 | C-C4；C-043 | USE | — | catalog-only / 本卷 Draft |
| 11 | `PartStudio/body_draft` | 整体拔模 (Body Draft) | 后续 P2 | C-C1 + C-C1a | N-C3；N-127（无专属 N） | B-C3；B-148 | C-C4（无专属） | USE | **kernel + UI** | catalog-only / 本卷 Draft |

**合计：11 行；USE 8；LICENSE-CHECK 2；blocked-license 1（整行）；NO-FINE-TASK 5 处 / 3 interface。**

### 0.3 许可行数（本卷 11 行）

| 主分类 | 行数 | interfaceId | 口径 |
|---|---:|---|---|
| **USE** | 8 | revolve、sweep、loft、fillet、hole、chamfer、draft、body_draft | P-02 工程处置：在 Modeler+Polyhedra 授权记录内，按 N-001 Register 逐 API 登记；**不是 Legal 书面确认，不是 supported** |
| **LICENSE-CHECK** | 2 | enclose、shell | 查核/负例/已登记基线内工作；书面结论/Register 关闭前**不计入** N-C2/N-C3 conformance 退出标准 |
| **blocked-license（整行）** | 1 | thicken | LICENSE-GAP；**只允许 fail-closed/负例**；不得开工产品接线；不得进入 conformance/baseline v1；不得以应用层近似替代 |
| **含 blocked-license 子项** | 1（不重复计行） | enclose | N-109 Advanced Covering 子项 LICENSE-GAP/blocked-license；整行主分类仍为 LICENSE-CHECK |
| **合计** | **11** | — | 8 + 2 + 1 = 11 |

> **许可计数不把 USE 当 supported**；`LICENSE-CHECK` 不等于已清；`blocked-license`
> 不等于“可以先用近似实现”。本卷不宣称任何许可结论已由 Legal 书面确认。

### 0.4 NO-FINE-TASK（5 处 / 3 interface）

> 口径：**某字段有明确依赖任务、但没有“专属”细任务**时，标 **NO-FINE-TASK**；
> 必须写开放决策，并先改 WBS/P-02/P-15 归位，**不得在本卷新造 N/B/C ID**。

| # | interfaceId | 槽位 | 现状 | 缺失的专属任务 | 开放决策 |
|---:|---|---|---|---|---|
| 1 | `PartStudio/thicken` | UI | C-C4 包级；P-15 C-040..C-048 无 Thicken | 无专属 C-04x | 由 WBS/P-15 决定 UI 子任务；许可关闭期不得暴露产品入口 |
| 2 | `PartStudio/enclose` | kernel | 依赖 N-109/N-132/N-102 | 无专属 Enclose N | 先在 P-02/WBS 归位（不得新造 N ID）；并裁 Advanced Covering 是否必需 |
| 3 | `PartStudio/enclose` | UI | C-C4 包级；无 Enclose C-04x | 无专属 C-04x | 由 WBS/P-15 归位；许可查清前不得暴露产品入口 |
| 4 | `PartStudio/body_draft` | kernel | 复用 N-127（Draft/taper）路径待确认 | 无专属 Body Draft N | 先在 P-02/WBS 归位；不得直接把 N-127 写成 Body Draft 专属 |
| 5 | `PartStudio/body_draft` | UI | C-C4 包级；无 Body Draft C-04x | 无专属 C-04x | 由 WBS/P-15 归位；与 Draft C-043 的边界需裁决 |

**汇总：5 处 NO-FINE-TASK，涉及 3 个 interface（thicken、enclose、body_draft）；
按 interface 计为 3。**

### 0.5 字段口径（每节 17 字段）

| 字段 | 本卷口径 |
|---|---|
| **状态/范围** | 目录状态、后续阶段、是否首切片、许可门；不写“已实现” |
| **Onshape 参考/验收** | Onshape 帮助分析 + registry/C-C0 规划验收摘要；**未执行**；`doc-explicit` 不是 live/E 级 |
| **参数/DTO** | registry `targetDto`/`variant`/字段名；targetDto **不是** shared 运行时 DTO；wire/manifest 对齐未冻结 |
| **契约** | C-C1（registry/shared/manifest/生成/tool spec/MCP schema）+ C-C1a（历史行/端口/typed rows/读面/版本） |
| **kernel** | C-C0 槽位 N-C2/N-C3 + N-101..136 具体任务；E1+E2 目标；许可处置 |
| **backend** | C-C0 槽位 B-C2/B-C3 + B-101..121/B-145..149 具体任务；B-011/012/014/016 平台依赖；E2 目标 |
| **UI** | C-C4 + P-15 C-04x（如有）；default off；reuse tool lifecycle；E3（启用 UI 时） |
| **solver** | C-C0 solver 槽位（本卷均为 `—`）；不新造 NS；只消费草图求解输出 |
| **身份/历史/ports** | featureInstanceId/rowId/historyPosition/row 状态；输入引用；registry ports=[]；manifest shadow `main` 未对齐；读面规则 |
| **事务/undo** | FeatureOp/EditTxn/BriefcaseTxns；一次动作一个 undo；失败零写；service-side 限制 |
| **权限/审计** | 既有 ACL/租约/限流/actor/receipt/审计；不新造安全 schema |
| **测试证据** | P-12 E0–E4 目标；拟议 oracle/负例；**当前无证据** |
| **AI/HITL** | 同一 toolId/FeatureOp；修改/破坏性需 HITL 重评；manifest shadow risk/hitl 不作安全结论 |
| **许可/Disposition** | USE / LICENSE-CHECK / blocked-license；fail-closed；不近似替代 |
| **版本/default off** | paramsVersion/definitionVersion 0；shared 1.92 未冻结；新路径 off；v1 不变；无 release |
| **回滚** | 关旗/移除新路径；无迁移/回填；旧文档不变；blocked 保持禁用 |
| **开放决策** | 该 interface 开工前必须裁决的事项；NO-FINE-TASK 必须先归位 |

### 0.6 来源（只读）

| 来源 | 用途 |
|---|---|
| `docs/parity/part-studio-interface-registry.json` | interfaceId/family/name/targetDto/variant/paramsVersion/definitionVersion/evidenceStatus/migration/acceptance/fieldMetadata/contractHash |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | F1 行、scope、contract/kernel/backend/ui/solver 槽位、验收摘要 |
| `docs/architecture/AIRR-CATALOG-FEATURES-2026-12-12.md` | F1 33 项目录、许可计数、开放决策口径 |
| `docs/architecture/AIRR-TEMPLATE.md` | AIRR 开工门禁字段 |
| `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` | 首切片边界、身份/历史/端口/undo/证据口径参考 |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C1..N-C5、N-101..136、License/Disposition |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、FeatureOp/evaluator/undo |
| `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md` | C-C4/C-040..048、UI 证据矩阵 |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4、证据 schema、full=0 |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C 细任务与证据级、NO-FINE-TASK 判定 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3、B-101..149、N-101..136 |
| `docs/research/onshape-help-analysis/sections/ps-core.md` | Onshape 语义参考（Revolve/Sweep/Loft/Thicken/Enclose/Shell/Fillet/Chamfer/Draft/Body Draft/Hole） |
| `docs/parity/KERNEL-BOUNDARIES.md` | Modeler+Polyhedra 边界、Thicken blocked-license、TaperFaces AX-01 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 现有 wire `*Params`/`FeatureType`（只读；不是冻结契约） |
| `luban-cad/packages/shared/src/generated/feature-manifest.json` | 生成 manifest shadow 状态（mode shadow、21 entries、frozen 0/21） |
| `luban-cad/packages/shared/src/modeling/gs-feature-spi.ts` | thicken/enclose/body_draft 当前 `unsupportedInterface`（只读） |
| `docs/architecture/OWNER-APPROVAL-2026-12-12.md` | Owner 批准只覆盖目录/方向/规划基线 |

---

## 1. 共同口径（11 项均适用）

### 1.1 状态与批准边界

- 本卷所有条目均为 **Draft / Proposed**；目录口径 `catalog-only`。本卷的 17 字段
  展开**不等于** AIRR 批准、不等于 P0-04 开工依据。
- Owner 2026-12-12 批准的是**目录/方向/规划基线**（含 F1 33 项目录），不批准本卷
  任何实现、接口、schema、native、UI、证据、许可或 release。
- 每一项开工前必须：独立 AIRR 评审/批准 + 复用矩阵 + 跨仓影响 + 回滚计划；
  新契约/schema/native/迁移/渲染/求解器接口必须 ADR（P0-04）。
- 本卷**不新增例外**；若未来需要例外，登记到 `docs/architecture/EXCEPTIONS.md`。

### 1.2 契约与版本（C-C1 + C-C1a）

| 项 | 规则 |
|---|---|
| **C-C1** | registry/shared 契约/manifest/生成/tool spec/MCP schema（C-C0 F1 行的唯一 contract 槽位） |
| **C-C1a** | 特征树契约：canonical HistoryRow 9 类/5 态、historyPosition/rowId、ports/definition ports、OutputRevision、typed rows、FeatureTree read DTO、版本兼容、编辑操作 |
| **本卷含义** | 每行 contract = **C-C1 + C-C1a**；C-C1a 是进入树/端口/投影时的依赖，不把 F1 改成特征树，也不作为额外冻结来源 |
| **wire DTO** | registry `targetDto`（如 `RevolveTarget`）是**目标名**，不是 shared 运行时 DTO；`targetDto` 名不等于运行时类型已存在 |
| **现有 wire** | 8 项（revolve/sweep/loft/fillet/hole/chamfer/shell/draft）在 shared 有 legacy `*Params` 与 `FeatureType` 值（只读检索）；thicken/enclose/body_draft **未检索到**同名 wire/FeatureType |
| **manifest** | generated manifest 为 **shadow**、21 entries、frozen `0/21`；本卷 8 项有 shadow 条目，3 项无；manifest 不是运行时校验权威 |
| **版本** | shared `LubanFeatureRpcInterface.interfaceVersion` 工作树 **1.92.0**；CCB-20261211-003 与 `INTERFACE-FREEZE-MATRIX` 状态冲突，**保守视为未冻结**；本卷不 bump、不 freeze |
| **变更** | 新增/变更 RPC 方法、DTO、schema、FeatureType、manifest、native 接口 → ADR + CCB/ARB + 版本 bump + 双端配对；本卷不授权任何此类变更 |
| **R2** | R2 应用层版本门**未实现**、默认 off；不得把 additive 当作旧客户端安全；新 backend 不得向旧 web 静默下发 v2 |

### 1.3 内核与许可（N-C2 / N-C3 / N-101..136）

- **N-C2**：构造/布尔/扫掠/蒙皮/曲面（N-101..109、N-126、N-132）。
- **N-C3**：混合/抽壳/偏置/局部编辑/变形/修复/螺纹（N-110..123、N-127..129、
  N-134、N-136）。
- 所有 N 任务的验收/证据均为 **计划条件**；本卷未运行 ctest/DS oracle/真栈。
- 每接口目标证据：**E1 ctest/op conformance + E2 真实 addon 握手**（checked-in
  baseline 2/39，exact-match）；DS oracle 单独登记。
- **License/Disposition**：`USE`（授权记录范围内，按 N-001 逐 API 登记）/
  `LICENSE-CHECK`（未查清，不计入 conformance 退出标准）/ `LICENSE-GAP`
  （一律 `blocked-license`，只允许 fail-closed/负例）/ `PLATFORM-CONFLICT`
  （不进内核门面）。
- **blocked-license 不得**以应用层近似实现替代；不得因“模块存在/编译通过/ctest
  通过”推断为已授权或 supported。
- 拓扑身份：ACIS history stream/pid 只在内核内；对外用持久 `TopologyRef`/`vertexId`
  规则；vertex 缺口显式登记（P-02 §1.5）。

### 1.4 后端执行器（B-C2 / B-C3 / B-101..149）

- **单一写管道**：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；应用层
  不自建第二套建模/求值/undo API。
- **有序执行**：按 `historyPosition` 求值；DAG 只做依赖/cycle/dirty/失效校验；
  不做第二套求值。产品多输出 evaluator（B-012）**未实现**。
- **B-C2**：实体特征后端（B-101..110、B-145..147）；**B-C3**：混合/抽壳/直改
  后端（B-111..121、B-148..149）。
- 每接口 backend 依赖平台：**B-011（ordered evaluator）、B-012（多输出/ports，
  未实现）、B-014（EditTxn/CommandJournal/undo/receipt）、B-016（错误/失败零写）**。
- **B-017** 是特征树编辑（reorder/rollback/suppress/rename/delete 等），**不是**
  本卷特征的 insert/update undo；不得把 B-017 当作本卷 undo 验收。
- **E2** 是 backend 特征最低证据；E1 StandaloneDb 不能替代 E2。

### 1.5 UI（C-C4）

- **C-C4**：特征/曲面/钣金/MBD UI，细任务 C-040..C-048。
  - C-040 实体特征对话框（extrude/revolve/sweep/loft）
  - C-041 Boolean/split/hole
  - C-043 Fillet/chamfer/shell/draft/rib
- 本卷 8 项有 C-04x 映射；**thicken/enclose/body_draft 无专属 C-04x**
  （NO-FINE-TASK）。
- UI 必须复用标准工具生命周期/现有 `toolId`/命令；不得第二套工具、选择、
  预览、undo。manifest/form 仅为 shadow，wire 参数是当前运行时权威。
- 新 UI 路径默认 off；无产品入口；启用 UI 时 E3 是必选门，jsdom 不算。
- **manifest shadow 的 `risk:"safe"`/`hitl:"none"` 不作为修改/破坏性操作的
  安全结论**；AI/HITL 必须按 §1.11 重评。

### 1.6 solver

- 本卷 11 项在 C-C0 的 solver 槽位均为 **`—`**：**无直接 SolverCore 依赖**。
- 不新造 NS-xxx 任务；不把 2D 草图求解结果当几何/版本事实源；求解器只提供
  草图 Region/曲线/点输出（输入），不得用求解器“修复”内核失败。
- 装配 Mate/3D 求解（N-C6/NS）不在本卷；Hole 的 Mate connector 定位是身份/
  坐标输入，不是求解器依赖。

### 1.7 身份/历史/ports（共同规则）

| 对象 | 规则 | 禁止 |
|---|---|---|
| **featureInstanceId** | 新 feature 行在同一 EditTxn 内经 Naming 分配并持久；owner 为 featureInstanceId | 由 stableId/id/ECInstanceId 合成；读时零分配 |
| **rowId** | 文档作用域不透明行身份；不派生 | 由 historyPosition/treeIndex/FeatureTreeEntry.id 派生 |
| **historyPosition** | 写入时一次性分配并持久；唯一执行序 | 读时合成/重排/以 orderKey 代替 |
| **row kind/状态** | feature 行；active/faulted（失败）；有 outputs 的行恰一个匹配 owner | 失败行伪装 active；无 owner 输出 |
| **输入引用** | 各接口见 §5 的 `entities`/`profiles`/`edges`/`faces`/`positions` 等；优先持久 ID（RegionRefV2/FaceRefV2/EdgeRefV2/TopologyRef） | area/index/centroid/nearest/ordinal 候选；stale 静默 retarget |
| **输出端口** | registry 11 项均为 `ports: []`；generated manifest shadow 对 8 项声明 `main`/body/one，二者**未对齐**；本卷不声明端口 | 位置派生 portId；第二生产者；把 manifest 当运行时端口契约 |
| **OutputRef/OutputRevision** | 若未来定义端口：`OutputRef{scope,featureId,portId,outputRevision,kind}`；revision 非递减 | revision 当身份/stale-base pin |
| **history revision/journalSeq/rowsHash** | 独立域；不互相代理；失败不伪造 `revision:0` | 用 OutputRevision/changeset index 冒充 |
| **读面** | `getFeatureTree` 是唯一产品树；`getHistoryTree` 1.92 additive/default off；读路径不 rebuild/不写/不分配 ID | 读时回填；第二棵树/store；把 typed rows 塞进 `getFeatureTree` |
| **失败插入** | 校验/内核/许可门失败 → typed 错误、零特征行、零 body、零几何写 | `ok:true + status=1` 假成功、静默 no-op、部分持久化 |
| **已存在特征失败** | 重建失败 → 持久行 status=faulted，不伪装 active；不得静默删除/吞错 | 失败行假 active；无输出却宣称成功 |
| **下游引用** | 面/边/顶点被下游引用时需持久拓扑引用；编辑/删除/重定义的依赖修复属 B-017/B-018，不在本卷宣称 | 用瞬时 ACIS pid；删除后悬空引用 |
| **canonical 投影** | 1.0.6/1.0.7 投影 default off；本卷不写投影 | 异步投影；读时回填；无 definition pin 猜类型 |

### 1.8 事务/undo

- 唯一参数化写管道：`FeatureOp`（v1 产品默认）+ `EditTxn`；native `BriefcaseTxns`
  是物理 undo 通道。
- **一次用户动作 = 一个用户可见 undo 项**（insert/update；含该动作的全部 body
  变更）；preview/rebuild/迁移不进用户 undo。
- **preview = commit 同一构建器**；preview 零副作用；只有提交持久化。
- **失败零写**：校验拒绝/内核失败/许可门/stale 引用/不支持组合 → typed 错误、
  零写；不得产生“幽灵行/半写/部分持久化”。
- **已知限制**：service-side `insertFeature` undo 尚不完整（P-04 §7；
  LATEST-TECHNICAL-ARCHITECTURE §5.2/§8.5），缺口归 **B-014/B-018**，不是 B-017。
  本卷不宣称“整次插入可 undo”已完整；每接口验收必须标注该限制。
- 幂等：v2 信封若启用，按 `opId/idempotencyKey/payloadHash` 返回原 receipt；
  同 key 不同 payload 为冲突；本卷不启用 v2 产品路径。

### 1.9 权限/审计

- 沿用既有写租约/ACL/限流；不新增服务账号直通用户路径。
- 服务端按认证上下文派生 actor/groupId；不信任客户端伪造；真实用户归因进入
  FeatureOp receipt/审计。
- 日志/错误中不出现私有源码路径、native 构建证据、密钥；公共仓只记录类别级事实。
- 失败/许可门/越权必须可诊断、可审计；不得用单一“error”吞掉差异。
- 本卷不新造审计 schema；若未来需要新字段，按 ADR/CCB 处理。

### 1.10 测试证据（P-12 E0–E4）

| 层 | 本卷目标 | 当前 |
|---|---|---|
| E0 单元/契约 | 参数/DTO/parser/错误码/字段组合 | 无 |
| E1 契约/StandaloneDb | FeatureOp/事务/undo/失败零写/冷重开；native op 单测 | 无 |
| E2 真栈隔离 | 真实服务/iModel/IPC/native；保存/重开/undo/重建 | 无 |
| E3 端到端 | 真实 UI/Agent/MCP（仅启用 UI/AI 入口时） | 无 |
| E4 工业/发布 | 本期多数不要求；不宣称 | 不适用 |

- **E1 StandaloneDb 不是真栈**；jsdom/mock 不是 E2/E3；E2/E3 由 Q1/独立 runner
  执行并签收，实现 Owner 不能自证。
- 能力账本 `full=0` 不变；`covered`/`doc-explicit`/目标 E2 都不是 supported 证据。
- 私有 native 证据不入公共仓；公共仓只写类别级结论。

### 1.11 AI/HITL

- AI/Agent 必须复用同一 `toolId`/FeatureOp/EditTxn/审计；禁止第二套建模 API/MCP
  schema；服务端派生 actor。
- **manifest shadow 的 `risk:"safe"`/`hitl:"none"` 不是安全结论**。本卷多数特征
  修改既有 body 或去料（Add/Remove/Intersect、fillet、chamfer、shell、hole、
  draft、body_draft、thicken、enclose），AI 写入口必须重评 risk/HITL。
- 建议规则（待 CCB/ARB 冻结）：AI 写入口至少 **preview → 确认 → commit**；
  破坏性/批量/不可逆操作按 P0-10 HITL；拒绝/失败可见。
- 本卷不宣称任何 manifest `aiSpec`/`dslEligible` 已冻结；AI 写入口未启用；
  blocked-license 能力不得出现在 AI 可执行工具清单中，尝试调用必须 fail-closed。

### 1.12 版本/default off

- registry 11 项均 `paramsVersion=0`、`definitionVersion=0`；字段元数据不是
  冻结 schema。
- shared 1.92.0 工作树**状态冲突未统一**：`CONTRACT-CHANGE-BOARD` 记录
  CCB-20261211-003 为 Approved default-off，`INTERFACE-FREEZE-MATRIX` 仍为
  Proposed/未签；本卷**保守不宣称冻结**，不把任一方当作最终状态。
- generated manifest **shadow**、frozen `0/21`；不得作为运行时校验权威。
- 新 AIRR-gated 路径 **default off**；v1 产品默认写路径/存量行为逐字不变；
  无产品入口、无 release。
- 新增/变更字段、FeatureType、DTO、manifest、native op、RPC → ADR/CCB +
  bump + 双端配对；本卷不 bump、不 freeze、不发布。

### 1.13 回滚

- 回滚方式：关闭/移除新 gated 路径与 UI 入口；legacy/v1 行为保持不变；
  无 schema 迁移、无回填、无旧数据改写。
- 若未来引入 additive 字段：旧客户端/旧文档逐字兼容；写入门控可关；
  不做读时回填；投影 default off。
- blocked-license：保持禁用；保留 fail-closed/负例测试；无产品回滚对象。
- 本卷不宣称已有产品回滚演练或发布回滚；未来发布须 shared → backend → web
  同批 + manifest/digest/provenance。

### 1.14 ADR 触发

以下任一发生即必须另立 ADR（本卷不批准任何 ADR）：

1. 新增/变更 FeatureType、wire DTO、RPC 字段/方法、manifest/paramsSchema；
2. 新增 native op/PSBRep 语义、SolidKernel 接口、许可路径；
3. 新 schema/投影/迁移/回填；
4. 新渲染管线/预览管线/求解器接口；
5. 新 UI 工具/第二套工具生命周期；
6. 新 AI/MCP schema 或写入口；
7. 许可结论变化（尤其 Thicken/Advanced Covering）。

### 1.15 Gate 与非宣称（固定）

- **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0。
- 本卷不宣称：任何 interface supported/已实现/已测试/已接真栈/已产品启用/
  已 1:1 对齐/许可已清/接口已冻结；`doc-explicit` 不是 live；目标 E2 不是证据。
- 本卷不宣称 F1 其余 22 项、S1/S2、F2/F3 或非 registry 行的状态。
- 本卷不宣称 Gate/Stage/Release 有任何变化。

---

## 2. 复用决策矩阵（11 项共同）

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| **参数/DTO** | registry targetDto + shared legacy `*Params`（8 项）+ manifest shadow paramsSchema | 部分；target/wire/manifest 不同形 | **复用/对齐，不新增第二 DTO** | 禁止凭 targetDto 名造运行时 DTO；新增字段走 C-C1/ADR/CCB | 项目自有 |
| **FeatureOp 写路径** | v1 `LubanFeatureRpcInterface` FeatureOp | 现有 v1 完整；v2 未产品化 | **复用 v1；不建第二写管道** | AI/UI 共用同一 FeatureOp/事务/审计 | 项目自有 |
| **有序执行** | B-011 ordered evaluator；单输出；B-012 多输出未实现 | 单输出可用；多输出未实现 | **复用/扩展单输出；不启用多输出** | 本卷端口未定；keep tools/multi-body 需另裁 | 项目自有 |
| **内核** | SolidKernel/PSBRep；N-101..136 映射 | 部分 op 已接线；本卷多数未验证 | **扩展/新建 op 只按 N 任务与 ADR** | ACIS-first；不新建应用层几何/近似 | 按 N-001 Register |
| **许可门** | N-001 License Register + N-012 gate | 部分 USE；Thicken blocked；Enclose 子项 blocked | **USE/CHECK/GAP 分级；GAP 只 fail-closed** | 不以模块存在推断授权 | Modeler+Polyhedra |
| **身份/历史/端口** | C-C1a/1.92/`RegionRefV2`/`FaceRefV2`/`EdgeRefV2`/`TopologyRef` | typed rows/端口未冻结/default off | **复用契约，不建第二棵树/第二身份** | 读面不写；ID-first | 项目自有 |
| **UI** | C-C4 + C-040/041/043 + 现有工具生命周期 | 8 项有 C-04x；3 项无专属 | **复用工具基类/命令；NO-FINE-TASK 先归位** | 禁止第二套工具/选择/undo | 项目自有 |
| **预览/渲染** | iTwin WebGL + 现有 preview/TileRpc | 可复用 | **复用；不自建渲染管线** | D12：iTwin WebGL 唯一 | 项目自有 |
| **solver** | 草图域求解输出（Region/曲线/点） | 作为输入 | **不直接依赖 SolverCore；不新造 NS** | 特征求值不在 2D 求解器 | 项目自有 |
| **AI/工具** | manifest shadow toolSpec/aiSpec + 同一 toolId | 未冻结；3 项无 manifest | **复用同一 toolId/FeatureOp；shadow 不作权威** | 禁止第二套 MCP/建模 API | 项目自有 |
| **参考实现** | Onshape Help/registry/C-C0 | 文档级；无 live | **仅作规格来源** | 不复制实现；不宣称 1:1 | — |

**不新建**：第二套 `*Target` 运行时 DTO、第二套 profile/region/face/edge 身份、
第二套建模/求值/undo/树/预览 API、应用层几何近似、native geometry stream 与
params 双持久化。

---

## 3. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| **web** | C-C4/C-040/041/043；复用现有参数/工具；thicken/enclose/body_draft 无 UI 任务 | 无 | 无 | 单测 + E3 真栈（启用 UI 时） | 不发布 |
| **shared** | C-C1/C-C1a；targetDto/wire/manifest 对齐；本卷不改 | 无 | 无 | tsc/vitest/contract-freeze/bundle | 不发布 |
| **viewer** | 复用预览/渲染/选择 | 无 | 无 | 回归 | 不涉及 |
| **editor** | 不适用（参数化 FeatureOp，非直改） | 无 | 无 | 回归 | 不涉及 |
| **itwinjs-core** | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| **imodel-native（私有）** | N-101..136；PSBRep op/append-only/握手 | 无 iModel schema | 新 op 只按 N 任务与 ADR | ctest/DS oracle/E1+E2 | 不发布；未来配对 |
| **modeling-server（私有）** | B-101..121/B-145..149；FeatureOp/EditTxn | 无迁移/无回填 | 消费 native op | 单测/StandaloneDb/E2 | 不发布；未来配对 |
| **Hub/webhook-agent** | 无 | 无 | 无 | 不适用 | 不涉及 |
| **docs** | 本卷；索引另行处理 | 无 | 无 | — | 不发布 |

- **版本兼容矩阵**：shared 1.92.0 未冻结；本卷不 bump。若未来新增字段/方法，
  按 P-01 additive 列车 + 双端同批 + CCB；新 web 仍需新 backend。
- **配对 PR**：shared/manifest（如有）→ 私有 backend → web；native 另按交付
  配对与握手（不进入公共仓证据）。
- **发布顺序**：本卷不发布；未来任何发布 shared → backend → web 同批，
  附 manifest/digest/provenance。**无 release 声明。**

---

## 4. 性能与渲染（共同）

- **性能预算**：本卷不承诺具体数值；按 P-16，全部门槛仍为 `TBD-BM`（Owner
  2026-12-12 批准不构成数值承诺/达标声明）。每接口实现前须定义 preview/
  commit/rebuild/undo/cold reopen 的 p50/p95、内存、超时/取消。
- **规模**：本卷不做大模型/200/1000 特征承诺；单 Region/单 body 之外的规模
  测试另行批准。
- **渲染**：iTwin WebGL 唯一（D12）；预览复用现有 `FeaturePreviewGeometryDto`/
  TileRpc 动态图形；不自建 shader/第二套渲染管线。
- **视觉基线**：无 live 采集前不建立“对齐”视觉基线；本卷以几何/质量属性
  oracle 为主，不做视觉宣称。
- **读面**：`getFeatureTree`/`getHistoryTree`/ports/版本回读不触发 rebuild、
  几何写、cache 持久写、ID 分配、journal 追加、undo/push/ACL 变更；不
  `ensureWarm`；不读 last-healthy 冒充 current。

---

## 5. 逐项 AIRR 卷条目（11）

> 每节均含 17 字段。所有验收/证据均为**规划/目标**，未执行；所有“未实现/
> 未验证/未批准”均为现状声明，不是能力升级。`§1.x` 引用共同规则。

### 5.1 `PartStudio/revolve` — 旋转（Revolve）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/revolve` |
| family / 名称 | `F1`（实体特征）/ 旋转（Revolve） |
| registry / C-C0 | registryVersion `0.1.0`、schemaVersion 1；C-C0 F1 行；`covered` |
| targetDto / variant | `RevolveTarget` / `solid; surface; thin` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit`（语义置信度，不是 E 级） |
| migration.fromLegacy | `revolve`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow 另声明 `main`，未对齐） |
| contractHash | `sha256:9d4fa6ce65036e91e6c6bc74da7f1b018262c253b85259404719115d7cb10e5a` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2/G4 实体核心，B-C2）。范围是 registry
   全量 Revolve 语义：Solid/Surface/Thin；New/Add/Remove/Intersect；Full/Blind/
   Up to next/face/part/vertex；轴/线/边/曲线/Mate connector；Symmetric；Second
   end；Thin Mid plane/T1/T2；Merge scope；Tolerance。首切片仅 Extrude（另卷）。
   本项未实现、未验证、未批准；`catalog-only`。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Revolve`（registry 记
   §3.8.1）。规划验收（未执行）：正常——Full revolve + New；Blind 90° + Add；
   Symmetric；Up to face + offset；Second End Position；Thin + Mid plane；Surface。
   边界——Full revolve 默认 360°；Blind 必须提供角度。失败——轴无效/非线；Blind
   无角度；Up to next 未完全终止；未选实体。`doc-explicit` 不是 live/E 级证据；
   本项无 live 采集记录，未执行规划验收。
3. **参数/DTO** — registry 字段：`creationType`、`entities`、`axis.kind`、
   `axis.ref`、`operation`、`fullRevolve`、`endBound`、`angle`、`symmetric`、
   `oppositeDirection`、`endRef`、`endOffset.value`、`endOffset.flip`、
   `secondEnd.endBound`、`secondEnd.angle`、`secondEnd.endRef`、`thin.thickness1`、
   `thin.thickness2`、`thin.flipWall`、`thin.midPlane`、`mergeScope`、`tolerance`。
   `RevolveTarget` 是 registry 目标名，**不是** shared 运行时 DTO。shared 有
   legacy `RevolveParams`/`FeatureType "revolve"` 与 `RevolveAxisRefV2`（只读
   检索），但其字段覆盖、单位/默认、manifest paramsSchema 与 target 的逐项
   对齐**未冻结**；不得新造第二个 DTO。
4. **契约** — `C-C1`（C-C0 槽位）+ `C-C1a`（历史/端口/投影依赖，见 §1.2）。
   本接口特有：`entities`/`axis.ref`/`endRef`/`secondEnd.endRef` 需要持久引用；
   Full/Blind/Up-to/Symmetric/Second end/Thin/Surface 的参数组合矩阵未冻结；
   Surface/Thin × Result 的组合限制（NR-007 类）未决。任何新字段/枚举/身份
   类型 → ADR/CCB；manifest 不得当运行时校验权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C2`；**N-106（Revolve）**；N-101
   （primitive/wire/sheet 基础）为依赖；Add/Remove/Intersect 依赖 **N-102**
   （boolean）。许可 USE（Modeler 构造/布尔工程处置；thin/surface 逐 API 后续
   核查）。目标证据：E1 ctest/op conformance + E2 真实 addon 握手（2/39
   exact-match）；DS oracle 单独登记。当前：无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C2`；**B-102
   （Revolve）**；依赖 B-011/B-012（ordered evaluator/ports）、B-014（EditTxn/
   receipt/undo）、B-016（错误/失败零写）。B-017 是特征树编辑，不是本项 insert/
   update undo。目标 E2；当前：无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-040**（实体特征对话框）。复用现有工具生命周期/
   命令；manifest shadow `commandId:"revolve"`（未冻结）仅作参考，不新增第二
   工具。新路径 default off；启用 UI 时 E3 必需；当前无 UI 证据。
8. **solver** — C-C0 `solver=—`；无直接 SolverCore 依赖、无 NS 任务。消费草图
   求解后的 Region/草图实体/轴输出；求解结果不是几何/版本事实源；不得用求解器
   修复内核失败。
9. **身份/历史/ports** — 见 §1.7。本项特有：`entities`（草图 Region/草图实体/
   平面面/曲线）、`axis`（线性草图实体/线性边/线性曲线/圆柱边/圆形草图/弧/
   Mate connector）、`endRef`、`secondEnd.endRef` 必须持久化并可诊断 stale；
   轴失效/非线必须 fail-closed，不静默换轴。registry `ports: []`；manifest
   shadow 声明 `main`/body/one；二者未对齐，本卷不声明端口；多输出 evaluator
   B-012 未实现。失败插入零行/零 body；已存在行重建失败为 `faulted`，不伪装
   active。
10. **事务/undo** — 见 §1.8。FeatureOp/EditTxn/BriefcaseTxns；一次插入/更新
    = 一个 undo 项；preview=commit 同一构建器；失败零写；service-side
    `insertFeature` undo 限制归 B-014/B-018，不宣称完整。Add/Remove/Intersect
    的 body 修改必须整组 undo；不得半成功。
11. **权限/审计** — 见 §1.9。沿用 ACL/写租约/限流；服务端派生 actor；FeatureOp
    receipt/审计；不信任客户端 actor；不泄露私有路径/密钥。
12. **测试证据** — 目标 E0+E1（契约/StandaloneDb）+E2（真栈）；启用 UI 时 E3；
    E4 不要求/不宣称。拟议（未执行）：(a) 平面 Region 绕外轴 Full 360° 体积
    Pappus oracle（V=2πdA）；(b) Blind 90°+Add 体积/拓扑；(c) Symmetric 与
    second end；(d) Up to face/offset 终止；(e) Thin mid-plane/T1/T2；(f) Surface
    仅 New/Add；(g) 轴无效/Blind 无角度/未选实体负例零写；(h) 保存/重开/冷重建/
    undo/redo；读面零写。当前无任何执行证据。
13. **AI/HITL** — 见 §1.11。AI 必须复用同一 toolId/FeatureOp/EditTxn/审计。
    New 为加料，Add/Remove/Intersect 修改/去料；manifest shadow 的
    `risk:"safe"`/`hitl:"none"` 不得沿用；AI 写入口需 preview→确认→commit，
    Add/Remove/Intersect 必须重评 risk/HITL。当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**：Modeler 旋转/构造/布尔，在 Modeler+Polyhedra
    授权记录内，按 N-001 逐 API 登记；thin/surface 的逐 API 授权后续核查。
    无整行 blocked-license；不得写成 Legal 已确认或 supported；未授权路径
    fail-closed。
15. **版本/default off** — `paramsVersion=0`/`definitionVersion=0`；targetDto 非
    运行时 DTO；shared 1.92 未冻结；manifest shadow/未冻结。新增字段/枚举/
    DTO → ADR/CCB + bump + 双端配对。新路径 default off；v1 存量行为不变；
    无 release。
16. **回滚** — 见 §1.13。关闭/移除新 gated 路径；无 schema 迁移/回填；旧文档
    不变；不宣称已有产品回滚。
17. **开放决策** — 轴来源与持久身份（草图线/边/轴/MC）；Full vs Blind vs
    Symmetric vs Up-to 的组合矩阵；Second end 与 Thin 的 wire/身份缺口；
    Surface/Thin × Result 组合限制（NR-007 类）；N-106 参数族与 DS oracle/
    容差；manifest/`RevolveTarget` 与 `RevolveParams` 对齐；C-040 内的 UI
    字段子集；live 采集（`doc-explicit` 不是 live）。均无专属决策 ID；开工前
    在独立 AIRR 关闭。

### 5.2 `PartStudio/sweep` — 扫掠（Sweep）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/sweep` |
| family / 名称 | `F1`（实体特征）/ 扫掠（Sweep） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `SweepTarget` / `solid; surface; thin` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `sweep`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:57d025194c386219029f7dda3e034e8f6d7736bc9388d7d2c11f7ff8cc73182c` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2/G4，B-C2）。范围：闭合/开放轮廓；
   Solid/Surface/Thin；New/Add/Remove/Intersect；路径为多段草图/模型边/曲线；
   Profile control 四种；Twist Turns/Angle/Pitch；Opposite direction；Extend to
   full path；Scale；Thin Mid plane/T1/T2；Merge scope。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Sweep`（registry 记 §3.8.2）。
   规划验收（未执行）：正常——闭合轮廓 Solid/Thin；开放轮廓 Surface/Thin；Path
   为多段草图/模型边；Profile control 四种；Twist Turns/Angle/Pitch；Extend to
   full path；Scale；Midplane。边界——开放轮廓不得生成 Solid；Path extent 决定
   双向扫掠行为。失败——无轮廓/路径；开放轮廓生成 Solid；路径与轮廓不相交；
   扫掠自交。无 live 证据。
3. **参数/DTO** — registry 字段：`creationType`、`operation`、`profile`、`path`、
   `profileControl`、`twist.kind`、`twist.value`、`oppositeDirection`、
   `extendToFullPath`、`scale`、`thin.thickness1`、`thin.thickness2`、
   `thin.midPlane`、`mergeScope`。`SweepTarget` 是目标名，不是运行时 DTO；
   shared 有 legacy `SweepParams`（BySketch/ByPath 联合）、`SweepPathRefV2`、
   `SweepPathSpec`（只读检索），但 target 全字段/默认/manifest 对齐未冻结；
   不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：`profile`/`path` 持久引用（RegionRefV2/
   草图实体/模型边/曲线）、path extent/双向语义、profile control/twist/scale
   组合、Thin/Surface × Result 限制；任何新字段/路径引用类型 → ADR/CCB；
   manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C2`；**N-107（Sweep）**；N-101
   基础；Add/Remove/Intersect 依赖 N-102。许可 **USE**（`SPAswp` Modeler 工程
   处置）；Advanced Covering 不在 Sweep 路径。目标 E1+E2；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C2`；**B-103
   （Sweep）**；依赖 B-011/B-012/B-014/B-016。B-017 不适用。目标 E2；当前无
   实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-040**。复用现有工具生命周期/命令；manifest
   shadow `commandId:"sweep"`、`toolId:"SweepFaces"`（未冻结）仅参考；不新增
   第二工具。新路径 default off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；消费草图求解后的
   profile/path 输出；不把求解结果当几何事实源；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`profile`（单 Region/闭合轮廓）、
   `path`（多段草图/模型边/曲线）、profile control 所需的方向/关系参考；
   path 起点/终点/extent 必须持久且可诊断；stale path/profile fail-closed。
   registry `ports: []`；manifest shadow `main` 未对齐；B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次扫掠插入/更新一个 undo 项；Add/Remove/
    Intersect 整组 undo；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有 ACL/租约/actor/receipt/审计；不新增
    服务账号直通；不泄露私有证据。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 直线路径 + 恒定闭合轮廓 → 体积 = 面积×路径长（无 twist/scale）；(b)
    闭合轮廓 Solid/Thin；(c) 开放轮廓仅 Surface/Thin；(d) 多段路径/模型边；
    (e) Twist/Scale/Extend to full path；(f) 扫掠自交/路径不相交负例零写；
    (g) 保存/重开/undo/冷重建；读面零写。当前无证据。
13. **AI/HITL** — 见 §1.11；同一 toolId/FeatureOp。New 加料；Add/Remove/
    Intersect 修改/去料；manifest shadow risk/hitl 不作结论；AI 写入口
    preview→确认→commit，修改/去料重评 HITL；当前未启用。
14. **许可/Disposition** — **USE**：`SPAswp`/Modeler 工程处置，按 N-001 登记；
    无 blocked-license；不宣称 Legal 已确认/supported；未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — Path extent 的双向/延伸语义；Profile control 四种与
    Twist/Scale 的组合；开放轮廓仅 Surface/Thin 的强制；N-107 与 N-101/N-102
    边界；profile/path 持久身份与 stale 处理；target/wire/manifest 对齐；
    C-040 UI 子集；DS oracle/容差；live 采集。无专属决策 ID。

### 5.3 `PartStudio/loft` — 放样（Loft）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/loft` |
| family / 名称 | `F1`（实体特征）/ 放样（Loft） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `LoftTarget` / 空 |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `loft`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:1f9aa72956b2e9633878e378523eba51fdacbffdd41f9bcede3fa1486a743f6a` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2/G4，B-C2）。范围：≥2 截面、有序；
   Solid/Surface/Thin；New/Add/Remove/Intersect；Start/End conditions；Guides；
   Path + section count；Thin；Merge scope。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Loft`（registry 记 §3.8.3）。
   规划验收（未执行）：正常——两截面 Solid；多截面；Surface/Thin；起止条件；
   Guides；Path + Section count。边界——Reorder；Match tangent/curvature +
   Adjacent faces；Guide continuity。失败——截面顺序错误；多轮廓截面；Guide
   不连续/不与边界相交；起止条件与几何不匹配。无 live 证据；文档对 guide 接触
   外侧的表述存在不一致，需 live 核实。
3. **参数/DTO** — registry 字段：`creationType`、`operation`、`profiles`、
   `startCondition.kind`、`startCondition.direction`、`startCondition.magnitude`、
   `endCondition.kind`、`endCondition.direction`、`endCondition.magnitude`、
   `guides`、`guides[].continuity`、`path.curves`、`path.sectionCount`、
   `thin.thickness`、`thin.midPlane`、`mergeScope`。`LoftTarget` 是目标名，不是
   运行时 DTO；shared 有 legacy `LoftParams`/`LoftSectionRefsV2`（只读检索），
   但 target 全字段/默认/manifest 对齐未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：有序 `profiles` 的持久引用与顺序、单轮廓/
   截面约束、guides/path 引用、起止条件方向/幅值、Surface/Thin × Result 组合；
   任何新字段/引用类型 → ADR/CCB；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C2`；**N-108（Skin/loft）**；N-101
   基础；无 Advanced Covering 依赖。许可 **USE**（`SPAskin` Modeler 工程处置）。
   目标 E1+E2；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C2`；**B-104
   （Loft）**；依赖 B-011/B-012/B-014/B-016。B-017 不适用。目标 E2；当前无
   实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-040**。复用工具生命周期/命令；manifest shadow
   `commandId:"loft"`（未冻结）仅参考；不新增第二工具。新路径 off；启用 UI 时
   E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；消费草图求解后的截面
   Region/边/点；求解结果不是几何事实源；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`profiles` 的持久有序引用（RegionRefV2/
   面/曲面/边/点）、截面顺序、单轮廓约束、guides/path 持久引用、起止条件
   参考；截面顺序错/多轮廓/guide 不连续 fail-closed。registry `ports: []`；
   manifest shadow `main` 未对齐；B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次放样插入/更新一个 undo 项；Add/Remove/
    Intersect 整组 undo；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；不新增直通/密钥暴露。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 两个相同平行截面 → 棱柱体积 oracle；(b) 多截面；(c) Surface/Thin；
    (d) guides 与 path+section count；(e) 起止条件；(f) 截面逆序/多轮廓/guide
    不连续负例零写；(g) 保存/重开/undo/冷重建；读面零写。当前无证据。
13. **AI/HITL** — 见 §1.11；同一 toolId/FeatureOp；New 与 Add/Remove/Intersect
    分级；manifest shadow risk/hitl 不作结论；AI 写入口 HITL 重评；当前未启用。
14. **许可/Disposition** — **USE**：`SPAskin`/Modeler 工程处置，按 N-001 登记；
    无 blocked-license；不宣称 Legal 已确认/supported；未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — 截面顺序/单轮廓约束的强制；guides 与 path+section count 的
    交互；起止条件组合；Surface/Thin × Result；N-108 参数族/DS oracle；guide
    接触语义（文档不一致）；target/wire/manifest 对齐；C-040 UI 子集；live
    采集。无专属决策 ID。

### 5.4 `PartStudio/thicken` — 加厚（Thicken）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/thicken` |
| family / 名称 | `F1`（实体特征）/ 加厚（Thicken） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `ThickenTarget` / `midPlane; twoThickness` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `none` |
| ports | `[]`（registry；无 manifest 条目） |
| contractHash | `sha256:71a20bb29a709ea5af6b3ae7500016669dcda2382b055eb2867c0716a8155685` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；**blocked-license 期不得开工产品接线** |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3）；**许可关闭期只允许
   fail-closed/负例，不进入产品排期**。registry 正常/边界/失败验收的**正常与
   边界部分在许可关闭期不执行**；只验证未授权路径稳定拒收。首切片仅 Extrude。
   本项未实现、未验证、未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Thicken`（registry 记
   §3.9.5）。registry 规划验收（**许可关闭期仅登记，不执行正向**）：正常——曲面
   New；零件面 Add；Remove/Intersect；Mid plane；Thickness1+2；边界——Keep
   tools；面/曲面混合；失败——无有效曲面/面；厚度非法；方向缺失。**blocked
   期间只允许 fail-closed/负例，不进入 conformance 退出标准/baseline v1。**
3. **参数/DTO** — registry 字段：`entities`、`operation`、`midPlane`、
   `thickness`、`thickness1`、`thickness2`、`oppositeDirection`、`keepTools`。
   `ThickenTarget` 是 registry 目标名；**shared 只读检索未发现 `ThickenParams`/
   `FeatureType "thicken"`，manifest 无条目**；在许可开放前不得新造 DTO/
   FeatureType/接线。任何未来 DTO → ADR/CCB + Legal。
4. **契约** — `C-C1 + C-C1a`（登记槽位）。本接口特有：许可关闭期**不建立**
   可写契约路径；不得以 targetDto 名造运行时类型；不得把负例测试包装成
   feature type。未来若 Legal 开放：surface/face 引用、keep tools、T1/T2/
   mid-plane、方向/合并范围需完整 AIRR + ADR/CCB。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-116（Thicken）=
   LICENSE-GAP / blocked-license**；N-115（offset body/faces/edges）=
   LICENSE-CHECK 依赖。**只允许 fail-closed/负例与登记**；不得开工 N-116 产品
   接线；不得进入 N-C3 conformance 退出标准或 baseline v1；不得以应用层近似
   替代 ThickenSheet/InterOp。当前无正向证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`；**B-116
   （Thicken）= blocked-license**；只允许 fail-closed/负例。B-011/B-012/
   B-014/B-016 不用于正向 Thicken；不得因原生可运行而产品化。当前无实现/
   无 E2。
7. **UI（C-C4）** — `C-C4` 包级；**NO-FINE-TASK：无专属 C-04x**。许可前
   **不得暴露产品入口**；不得在工具栏/表单/AI 工具清单出现可执行项。未来 UI
   子任务须先在 WBS/P-15 归位；许可开放前不排期。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不因“求解器可算”而
   绕开许可门；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。**blocked 期间不得创建 feature 行/body/
   输出/端口**；负例必须零行、零 body、零几何写、零 undo 项。若未来开放：
   `entities`（曲面/面）、`keepTools`、T1/T2/mid-plane 需要持久输入引用与
   body 身份；registry `ports: []`，无 manifest 条目；本卷不声明端口。
10. **事务/undo** — 见 §1.8。**blocked 期间在事务前拒收**：typed
    `blocked-license`、零 native op、零写、零 undo 项；不得 `ok:true` 假成功、
    不得静默 no-op、不得用近似实现产生几何。未来开放后另定正向 undo 验收。
11. **权限/审计** — 见 §1.9；许可拒收需可诊断/可审计，但不泄露私有许可细节；
    不新增服务账号直通；不得由应用层伪装成功。
12. **测试证据** — **仅允许 fail-closed/负例**：E1/E2 级别的拒绝测试——调用
    Thicken 路径返回稳定 `blocked-license`；零 native op、零特征行、零 body、
    零几何写、零 undo；不得进入 conformance/baseline v1；不得写正向体积
    oracle/UI E3。当前无任何执行证据。
13. **AI/HITL** — 见 §1.11；**blocked-license 能力不得出现在 AI 可执行工具
    清单**；尝试调用必须 fail-closed；不得以 AI 近似实现替代；无 HITL 可绕过的
    写路径。当前无 manifest/aiSpec 条目。
14. **许可/Disposition** — **blocked-license（LICENSE-GAP）**：N-116/B-116；
    `ThickenSheet` 属未授权 InterOp 路径（`KERNEL-BOUNDARIES.md` §3）；不得因
    原生可运行而产品化；不得以应用层近似替代。未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；**无 FeatureType/wire/
    manifest**；默认不可用；任何未来开放需 Legal + ADR/CCB + 版本列车 + 配对，
    本卷不 bump/不 freeze/不 release。
16. **回滚** — 保持禁用；保留负例测试；无产品路径可回滚；不得为了“可回滚”
    先接线；未来若开放，另立回滚/迁移计划。
17. **开放决策** — Legal 是否/何时开放 Thicken；T1/T2、mid-plane、Keep tools；
    N-115 offset 的 LICENSE-CHECK；N-116 是否仅保留负例；N-116 排除出 N-C3
    conformance/baseline 的登记；**NO-FINE-TASK：UI 子任务归位**；未来
    target/wire/manifest DTO；许可开放前不得排期。无专属决策 ID。

### 5.5 `PartStudio/enclose` — 封闭（Enclose）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/enclose` |
| family / 名称 | `F1`（实体特征）/ 封闭（Enclose） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `EncloseTarget` / 空 |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `none` |
| ports | `[]`（registry；无 manifest 条目） |
| contractHash | `sha256:97cfe7348280403721a74dcc0326366ed40d22b701c491a74987dff298fbf23e` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；LICENSE-CHECK + blocked 子项 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C2）。范围：曲面/实体/平面/面
   边界围出封闭体积；New/Add/Remove/Intersect；Keep tools；多面封闭。整行
   **LICENSE-CHECK**；**N-109 Advanced Covering 子项 blocked-license**；未查清
   路径 fail-closed。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Enclose`（registry 记
   §3.9.6）。规划验收（未执行）：正常——曲面+平面封闭；多面封闭；
   New/Add/Remove/Intersect；边界——Keep tools；失败——边界不封闭；边界不
   相交；无边界。**未授权子路径只做 fail-closed/负例，不执行正向验收。**
3. **参数/DTO** — registry 字段：`operation`、`boundaries`、`keepTools`。
   `EncloseTarget` 是目标名；**shared 只读检索未发现 `EncloseParams`/
   `FeatureType "enclose"`，manifest 无条目**；不得凭 targetDto 造 DTO/
   FeatureType；任何新增 → ADR/CCB + 许可核查。
4. **契约** — `C-C1 + C-C1a`。特有：`boundaries`（曲面/面/平面/实体）的持久
   引用与闭合/相交语义、keep tools 对输入 body 的删除语义、Result 组合；
   许可子路径不得进入 canonical 契约；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C2/N-C3`；**N-109（Cover/fill；
   Advanced Covering 子项 LICENSE-GAP/blocked-license；basic cover
   LICENSE-CHECK）+ N-132（曲面；offset 子项 LICENSE-CHECK）+ N-102
   （boolean）**。**NO-FINE-TASK：无专属 Enclose N 任务**——必须先归位
   P-02/WBS/P-15；不得在本卷新造 N ID。未授权路径只 fail-closed/负例；当前
   无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C2`；**B-145
   （Enclose）**；依赖 B-101..104/N-109/N-132。未授权子路径不得接线；只允许
   fail-closed/负例。目标 E2（仅在许可查清后）；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4` 包级；**NO-FINE-TASK：无专属 C-04x**。许可查清前
   不得暴露产品入口；UI 子任务须先在 WBS/P-15 归位；Advanced Covering 路径
   不得作为默认/隐式回退。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不因求解器可算而绕开
   许可门；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`boundaries` 的持久引用（曲面/面/
   平面/实体）、闭合/相交关系、keep tools 对输入 body 的删除/保留、输出 body
   身份；边界不封闭/不相交 fail-closed。registry `ports: []`；无 manifest 条目；
   B-012 多输出未实现；本卷不声明端口。
10. **事务/undo** — 见 §1.8。许可关闭期在事务前拒收未授权子路径；正向事务
    仅在许可查清后定义；Add/Remove/Intersect/keep tools 必须整组 undo；失败
    零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；许可拒收/边界失败可诊断/审计；不泄露私有许可
    细节；不新增直通路径。
12. **测试证据** — 目标（仅在许可查清后）：E0+E1+E2；UI 启用时 E3；E4 不宣称。
    拟议（未执行）：(a) 简单曲面+平面封闭体积 oracle；(b) 多面封闭；(c) keep
    tools；(d) 未封闭/不相交/无边界负例零写；(e) **Advanced Covering 子项
    fail-closed 负例**；(f) offset 子项 LICENSE-CHECK 负例；(g) 保存/重开/
    undo/冷重建。当前无证据；未授权路径不进入 conformance/baseline。
13. **AI/HITL** — 见 §1.11；Enclose 修改/去料/keep tools 删除输入，AI 写入口
    必须 HITL；**blocked 子项不得进入 AI 可执行工具清单**；尝试调用 fail-closed；
    当前无 manifest/aiSpec 条目。
14. **许可/Disposition** — 整行 **LICENSE-CHECK**；**N-109 Advanced Covering
    子项 LICENSE-GAP/blocked-license**；N-132 offset 子项 LICENSE-CHECK。未
    授权路径不得产品化，不得以基础 cover 冒充 Advanced Covering，不得近似
    替代；书面结论/Register 关闭前不计入 conformance 退出标准。
15. **版本/default off** — 0/0；target 非运行时 DTO；**无 FeatureType/wire/
    manifest**；新路径不可用/off；任何开放需许可 + ADR/CCB + 版本列车 + 配对；
    本卷不 bump/不 freeze/不 release。
16. **回滚** — 保持禁用；未授权子路径 fail-closed；无产品路径可回滚；未来若
    开放，另立回滚/迁移计划。
17. **开放决策** — Enclose 是否必须 Advanced Covering，还是 basic cover+trim
    足够；N-109/N-132 的逐子项许可结论；B-145 新增/复用 op；**NO-FINE-TASK：
    kernel（无专属 N）与 UI（无 C-04x）先归位**；target/wire/manifest DTO；
    keep tools/多面/结果组合；live 采集。无专属决策 ID。

### 5.6 `PartStudio/fillet` — 圆角（Fillet）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/fillet` |
| family / 名称 | `F1`（实体特征）/ 圆角（Fillet） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `FilletTarget` / `edge; fullRound` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `fillet`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:cc0ab876221309fc42470cb6344a7be158bf25cf6ca372efe6af2be51d563d5d` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3）。范围：Edge/Full round；
   等半径/Width；Tangent propagation；Asymmetric；Conic；Curvature；Partial；
   Variable + Add point；Smooth corners；Allow edge overflow；Keep/exclude
   edges/corners。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Fillet`（registry 记
   §3.9.1）。规划验收（未执行）：正常——等半径 Edge fillet；Tangent
   propagation；Asymmetric；Conic（rho 0.25/0.5/0.999）；Curvature；Partial
   （Position/Entity/Offset）；Variable + Add point；Full round；Smooth corners。
   边界——radius/width 有效；rho 集合；curvature 0–0.999。失败——边/面无效；
   半径/宽度越界；Partial 不可达；Variable 顶点不在边上。无 live 证据。
3. **参数/DTO** — registry 字段：`type`、`entities`、`measurement.kind`、
   `measurement.value`、`measurement.tolerance`、`control.kind`、`control.rho`、
   `control.magnitude`、`tangentPropagation`、`asymmetric.secondRadius`、
   `asymmetric.flip`、`partial.start.kind`、`partial.start.percent`、
   `partial.start.ref`、`partial.start.distance`、`partial.opposite`、
   `partial.secondBound.end`、`partial.secondBound.ref`、`variable.points`、
   `variable.smoothTransition`、`allowEdgeOverflow`、`keepEdges`、
   `smoothFilletCorners`、`excludeCorners`。`FilletTarget` 是目标名；shared 有
   legacy `FilletParams`（半径/表达式/传播/边集合的子集，只读检索），但 target
   全字段/默认/manifest 对齐未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：边/面持久引用（`FilletEdgeRef` 含
   `bodyKey`/`edgeRefV2`）、Partial 起止引用、Variable 边上点的参数化身份、
   keep/exclude corners、full round 的 side/opposite 面引用；任何新字段/身份
   类型 → ADR/CCB；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-110（恒定半径）/
   N-111（变半径/full-round）**；Face Blend 与 N-112 分界。许可 **USE**
   （`SPAblend` Modeler 工程处置；变半径/full-round 逐 API 后续核查）。目标
   E1+E2；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`；**B-111
   （Fillet）**；依赖 B-011/B-012/B-014/B-016。B-121（Modify Fillet）是相邻
   能力，不是本项。目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-043**（Fillet/chamfer/shell/draft/rib 对话框）。
   复用工具生命周期/命令；manifest shadow `commandId:"fillet"`、
   `toolId:"RoundEdges"`（未冻结）仅参考；不新增第二工具。新路径 off；启用 UI
   时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不因求解器可算而绕开
   内核/许可门；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：边/面引用、`bodyKey`/`edgeRefV2`、
   Partial 起止（Position/Entity/Offset）引用、Variable 点/边上点、keep/
   exclude corners、full round 的 side/opposite 面；边/面失效/半径越界/
   partial 不可达/顶点不在边上 fail-closed。registry `ports: []`；manifest
   shadow `main` 未对齐；B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次 fillet 插入/更新一个 undo 项，含所有 body
    拓扑变化；preview=commit；失败零写；service-side insert undo 限制归
    B-014/B-018；不宣称完整。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；不新增直通/私有证据泄露。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 90° 盒边等半径圆角体积减少 `(1−π/4)r²L` oracle；(b) Width/Asymmetric；
    (c) Conic rho 0.25/0.5/0.999；(d) Curvature 0–0.999；(e) Partial；
    (f) Variable + Add point；(g) Full round；(h) 边/面无效、半径越界、partial
    不可达、vertex 不在边上负例零写；(i) 保存/重开/undo/冷重建；读面零写。
    当前无证据。
13. **AI/HITL** — 见 §1.11；Fillet 修改既有 body，AI 写入口必须
    preview→确认→commit + HITL 重评；manifest shadow `risk:"safe"`/
    `hitl:"none"` 不得沿用；当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**：`SPAblend`/Modeler 工程处置，按 N-001
    登记；变半径/full-round/Conic/Curvature 逐 API 后续核查；无整行 blocked；
    不宣称 Legal 已确认/supported；未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — N-110/N-111 的切分与 conformance；Conic/Curvature/Partial/
    Variable/Full round 组合矩阵；Asymmetric/Smooth corners/Allow edge
    overflow；圆角退化/相切/容差；边/面/点上点的持久身份；与 Modify Fillet
    （B-121）的编辑关系；target/wire/manifest 对齐；C-043 UI 子集；DS oracle；
    live 采集。无专属决策 ID。

### 5.7 `PartStudio/hole` — 孔（Hole）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/hole` |
| family / 名称 | `F1`（实体特征）/ 孔（Hole） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `HoleTarget` / `simple; counterbore; countersink; drilled; clearance; tapped; pem` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `hole`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:d3b123a78f61ef53fb9efa1069f4e770f81a0e6ff2b2b826dc862954370389e8` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C2）。范围：Simple/Counterbore/
   Countersink；Drilled/Clearance/Tapped/PEM；孔位（草图点/顶点/圆/弧中心/
   样条点/Mate connector）；Start plane；终止（Blind/Through all/Up to next/
   Up to entity）；Tip angle；Tolerance；Merge scope；Hole callout 不在本卷。
   未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Hole`（registry 记 §3.9.2）。
   规划验收（未执行）：正常——Simple+Drilled+Blind；Through all；Up to next+
   offset；Up to entity+from tip；Counterbore；Countersink；Tapped+
   Straight/Straight pipe/Tapered；Clearance+Fastener fit；PEM；Start from
   part/sketch plane/selected plane；Mate connector 定位。边界——Blind 必须有
   深度；Counterbore/Countersink 额外容差可选；终止枚举。失败——无孔位；盲孔
   无深度；Counterbore/Countersink 参数缺失；Start plane 无效。无 live 证据。
3. **参数/DTO** — registry 字段：`measurement`、`style`、`positions`、
   `mergeScope`、`holeType`、`drillSize`、`clearanceSize`、`fastenerFit`、
   `tapped.tapType`、`tapped.threadType`、`tapped.size`、`tapped.threadsPerInch`、
   `tapped.threadClass`、`startPlane`、`startPlaneRef`、`endBound`、`depth`、
   `endRef`、`offset.value`、`offset.opposite`、`offset.fromTip`、`tipAngleDeg`、
   `tolerance.diameter`、`tolerance.depth`、`tolerance.counterbore`、
   `tolerance.countersink`。`HoleTarget` 是目标名；shared 有 legacy
   `HoleParams`（含 simple/counterbore/countersink、blind/throughAll/upToNext、
   tip 等；未覆盖 tapped/clearance/PEM、start plane、按面引用等 target 字段；
   源码对未覆盖的高级形态明确拒收）与 `HolePositionRefV2`（只读检索）；target
   全字段/默认/manifest 未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：孔位引用（`positions`/`HolePositionRefV2`）、
   `startPlane`/`startPlaneRef`、`endRef`、mergeScope body 引用、Tip/tolerance；
   标准件数据（D14）不在本卷；任何新字段/标准库/identity → ADR/CCB；manifest
   不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-129（Hole 内核支撑：
   cylinder/boolean/tip）**；N-101/N-102 为基础。许可 **USE**（Modeler
   cylinder/boolean 工程处置）；无 blocked-license。目标 E1+E2；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C2`；**B-107
   （Hole）**；依赖 B-011/B-012/B-014/B-016。目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-041**（Boolean/split/hole 对话框）。复用工具
   生命周期/命令；manifest shadow `commandId:"hole"`、`toolId:"CreateHole"`
   （未冻结）仅参考；不新增第二工具。新路径 off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；孔位来自草图/顶点/
   Mate connector 的身份输入，不是求解器依赖；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`positions`（草图点/顶点/圆/弧中心/
   样条点/整草图/Mate connector）的持久引用与唯一性；`HolePositionRefV2`
   已存在但仍属 legacy/v2 混合；start plane/end ref/mergeScope 持久引用；
   孔位失效/盲孔无深度/起始面无效 fail-closed；多孔位整组失败零写。registry
   `ports: []`；manifest shadow `main` 未对齐；B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次 Hole 插入/更新一个 undo 项（多孔位整组）；
    失败零写；preview=commit；service-side insert undo 限制归 B-014/B-018；
    不宣称完整。
11. **权限/审计** — 见 §1.9；沿用既有 ACL/租约/actor/receipt/审计；不新增
    标准件库账号/密钥；不泄露私有证据。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) Blind 平底孔体积 πr²d；(b) Drilled 118° 钻尖锥体体积；(c) Through all；
    (d) Counterbore/Countersink 解析 oracle；(e) Up to next/entity + offset/
    from tip；(f) 多孔位/整草图/Mate connector；(g) 起始面无效、盲孔无深度、
    参数缺失负例零写；(h) Tapped/Clearance/PEM 仅在标准数据来源裁决后；
    (i) 保存/重开/undo/冷重建；读面零写。当前无证据；D14 标准内容不默认引入。
13. **AI/HITL** — 见 §1.11；Hole 去料/修改 body，AI 写入口必须
    preview→确认→commit + HITL；manifest shadow `risk:"safe"`/`hitl:"none"`
    不得沿用；标准件库不得由 AI 默认引入；当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**：Modeler cylinder/boolean 工程处置，按
    N-001 登记；无 blocked-license；但 Tapped/Clearance/PEM 的标准数据来源
    受 **D14 Standard Content 排除**约束，不得默认打包/引入；不宣称 Legal 已
    确认/supported；未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；标准库/
    新字段/FeatureType/DTO → ADR/CCB + 独立决策；新路径 off；v1 不变；
    无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；标准库不引入；旧文档不变；
    不宣称产品回滚已演练。
17. **开放决策** — Tapped/Clearance/PEM 的标准件/尺寸库来源（D14 排除后
    如何提供，不得默认引入）；N-129 钻尖/终止语义；多孔位/多边；与 Mate
    Connector 定位的身份；start plane 选择语义；target/wire/manifest 对齐；
    C-041 UI 子集；live 采集。无专属决策 ID。

### 5.8 `PartStudio/chamfer` — 倒角（Chamfer）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/chamfer` |
| family / 名称 | `F1`（实体特征）/ 倒角（Chamfer） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `ChamferTarget` / `equalDistance; twoDistances; distanceAngle` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `chamfer`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:9b0c53fce99b42085ffb2746a5b9078a68c48bbc086a31967b1f3accfdebb674` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3）。范围：Equal distance/
   Two distances/Distance and angle；Offset/Tangent measurement；逐边翻转
   （Direction overrides）；Tangent propagation；Cylindrical chamfer；
   Tolerance。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Chamfer`（registry 记
   §3.9.3）。规划验收（未执行）：正常——Equal distance；Two distances；
   Distance and angle；Offset/Tangent；Cylindrical chamfer。边界——逐边翻转；
   Tangent propagation；Two distances 必须提供第二距离；默认 45°。失败——
   无有效边；距离/角度非法；Two distances 缺第二距离。文档与视频对 Tangent
   propagation 默认存在表述不一致，需 live 核实。无 live 证据。
3. **参数/DTO** — registry 字段：`entities`、`measurement`、`mode`、`distance`、
   `secondDistance`、`angle`、`flipDirection`、`directionOverrides`、
   `tangentPropagation`、`tolerance`。`ChamferTarget` 是目标名；shared 有
   legacy `ChamferParams`（mode/propagateSmooth/edges/values1 子集，只读检索），
   但 target 全字段/默认/manifest 对齐未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：边引用（`FilletEdgeRef`）、逐边方向
   override、measurement mode/距离/角度、tangent propagation、tolerance；
   任何新字段/引用类型 → ADR/CCB；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-113（Chamfer）**；许可
   **USE**（`SPAblend` Modeler 工程处置）；无 blocked-license。目标 E1+E2；
   当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`；**B-112
   （Chamfer）**；依赖 B-011/B-012/B-014/B-016。目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-043**。复用工具生命周期/命令；manifest shadow
   `commandId:"chamfer"`、`toolId:"ChamferEdges"`（未冻结）仅参考；不新增第二
   工具。新路径 off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：边引用、逐边方向 override、距离/
   角度模式、tangent propagation；边失效/距离/角度非法/Two distances 缺第二
   距离 fail-closed。registry `ports: []`；manifest shadow `main` 未对齐；
   B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次 chamfer 插入/更新一个 undo 项，含所有
    body 拓扑变化；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；不新增直通/私有证据泄露。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 90° 直边 Equal distance d 去除三角棱柱体积 `d²L/2` oracle；(b) Two
    distances；(c) Distance and angle（默认 45°）；(d) Offset/Tangent；(e)
    Cylindrical chamfer；(f) 逐边翻转/Tangent propagation；(g) 无有效边/
    距离角度非法/缺第二距离负例零写；(h) 保存/重开/undo/冷重建；读面零写。
    当前无证据。
13. **AI/HITL** — 见 §1.11；Chamfer 修改既有 body，AI 写入口必须
    preview→确认→commit + HITL 重评；manifest shadow `risk:"safe"`/
    `hitl:"none"` 不得沿用；当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**：`SPAblend`/Modeler 工程处置，按 N-001
    登记；无 blocked-license；不宣称 Legal 已确认/supported；未授权路径
    fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — Cylindrical chamfer 的内核路径；Offset/Tangent 语义与
    文档/视频不一致；逐边翻转；N-113 与 N-110 的共享实现边界；target/wire/
    manifest 对齐；C-043 UI 子集；DS oracle/容差；live 采集。无专属决策 ID。

### 5.9 `PartStudio/shell` — 抽壳（Shell）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/shell` |
| family / 名称 | `F1`（实体特征）/ 抽壳（Shell） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `ShellTarget` / 空 |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `shell`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:6e36b83c3c7672ed946e59da9d285d08698354f69e855d806d0fa22ef706371b` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；LICENSE-CHECK |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3）。范围：移除一面/多面抽壳；
   Hollow；Opposite direction；壁厚；removeFaces 可为空。整行 **LICENSE-CHECK**
   （含 offset 路径需核），**不是 blocked-license**。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Shell`（registry 记
   §3.9.4）。规划验收（未执行）：正常——移除一面抽壳；移除多面；Hollow；
   Opposite direction；边界——removeFaces 可为空；壁厚必须有效；失败——面
   无效；壁厚非法；抽壳后自交。许可查清前不计入 conformance 退出标准；无 live
   证据。
3. **参数/DTO** — registry 字段：`removeFaces`、`thickness`、
   `oppositeDirection`、`hollow`。`ShellTarget` 是目标名；shared 有 legacy
   `ShellParams`（defaultDistance/faces/distances 子集，只读检索），但 target
   全字段/默认/manifest 对齐未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：removeFaces 面引用（`FaceRefV2` 路径）、
   body 身份、壁厚/方向、Hollow、抽壳后拓扑；offset 路径的许可/契约未清；
   任何新字段/引用类型 → ADR/CCB；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-114（Shell/hollow）**；
   含 offset 路径需按 **N-115（Offset body/faces/edges）LICENSE-CHECK** 核查。
   许可：**LICENSE-CHECK**（Shell 已用；offset 子路径待核），不是 blocked；
   查清前不计入 conformance。目标 E1+E2（许可查清后）；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`；**B-113
   （Shell）**；依赖 B-011/B-012/B-014/B-016。许可查清前不得把 offset 子路径
   接入; 目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-043**。复用工具生命周期/命令；manifest shadow
   `commandId:"shell"`、`toolId:"HollowFaces"`（未冻结）仅参考；不新增第二
   工具。新路径 off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`removeFaces` 面引用、body 身份、
   壁厚/方向、Hollow；面失效/壁厚非法/抽壳后自交 fail-closed；offset 子路径
   未查清时 fail-closed。registry `ports: []`；manifest shadow `main` 未对齐；
   B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次 shell 插入/更新一个 undo 项，含 body 拓扑
    变化；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；许可核查状态可诊断/审计；
    不泄露私有许可细节。
12. **测试证据** — 目标 E0+E1+E2（仅许可查清路径）；UI 启用时 E3；E4 不宣称。
    拟议（未执行）：(a) 盒体移除一面、等壁厚抽壳体积解析 oracle；(b) 移除
    多面；(c) Hollow；(d) Opposite direction；(e) 面无效/壁厚非法/自交负例
    零写；(f) offset 子路径 LICENSE-CHECK 负例/fail-closed；(g) 保存/重开/
    undo/冷重建。当前无证据；未查清路径不计入 conformance。
13. **AI/HITL** — 见 §1.11；Shell 修改既有 body，AI 写入口必须
    preview→确认→commit + HITL 重评；manifest shadow `risk:"safe"`/
    `hitl:"none"` 不得沿用；当前 AI 写入口未启用。
14. **许可/Disposition** — **LICENSE-CHECK**：`SPAshell`/Modeler 工程处置；
    offset 子路径按 N-115/`SPAoff` 核查；**不是 blocked-license**；查清前不计入
    conformance 退出标准；不宣称 Legal 已确认/supported；未查清路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — Shell 的 offset 子路径是否在 Modeler 授权内；Hollow/多面
    移除；壁厚/自交；N-114 与 N-115 的切分；是否与 N-116 Thicken 共用实现
    （**不得因此开放 Thicken**）；target/wire/manifest 对齐；C-043 UI 子集；
    DS oracle；live 采集。无专属决策 ID。

### 5.10 `PartStudio/draft` — 拔模（Draft）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/draft` |
| family / 名称 | `F1`（实体特征）/ 拔模（Draft） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `DraftTarget` / `neutralPlane; partingLine` |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `draft`（仅迁移来源） |
| ports | `[]`（registry；manifest shadow `main` 未对齐） |
| contractHash | `sha256:7c49fac1f507e6082898537c9ac01d6db6645ca507f914c458fe789b714f1b43` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3）。范围：Neutral plane 与
   Parting line；Tangent propagation；Reapply fillets；One sided/Symmetric/
   Two sided；Pull direction；Angle；Reverse。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Draft`（registry 记
   §3.9.7）。规划验收（未执行）：正常——中性面拔模；分型线 One sided/
   Symmetric/Two sided；Tangent propagation；Reapply fillets。边界——sides ∈
   {oneSided,symmetric,twoSided}；角度范围未给出，需 live。失败——中性面无效；
   分型边无效；角度越界；分型线未预分割。无 live 证据。
3. **参数/DTO** — registry 字段：`mode`、`neutralPlane`、`faces`、
   `pullDirection`、`partingEdges`、`propagation`、`sides`、`angle`、`reverse`、
   `tangentPropagation`、`reapplyFillets`。`DraftTarget` 是目标名；shared 有
   legacy `DraftParams`（bodyId/faces/neutralFace/pullDirection/angleDeg 子集，
   只读检索），但 target 全字段/默认/manifest 对齐未冻结；不得新造 DTO。
4. **契约** — `C-C1 + C-C1a`。特有：neutral plane/faces/pull direction/
   parting edges 的持久引用；分型线必须预分割；Reapply fillets 的拓扑变化；
   角度/侧别/反向；任何新字段/引用类型 → ADR/CCB；manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**N-127（Draft/taper）**；
   许可 **USE**（`TaperFaces` 已用，AX-01 工程处置）。目标 E1+E2；当前无
   证据（TaperFaces 的既有接线不等于本 target 全字段已验收）。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`；**B-114
   （Draft）**；依赖 B-011/B-012/B-014/B-016。目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4`；**C-043**。复用工具生命周期/命令；manifest shadow
   `commandId:"draft"`、`toolId:"DraftFaces"`（未冻结）仅参考；不新增第二
   工具。新路径 off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`neutralPlane`、`faces`、
   `pullDirection`、`partingEdges` 的持久引用；分型线预分割；Reapply fillets
   改变拓扑；中性面/分型边无效、角度越界、分型线未预分割 fail-closed。
   registry `ports: []`；manifest shadow `main` 未对齐；B-012 多输出未实现。
10. **事务/undo** — 见 §1.8。一次 draft 插入/更新一个 undo 项，含 body 拓扑
    变化；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；不新增直通/私有证据泄露。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 简单棱柱中性面拔模角 θ 的体积/偏移解析 oracle（offset=h·tanθ）；(b)
    Parting line One sided/Symmetric/Two sided；(c) Tangent propagation；
    (d) Reapply fillets；(e) 中性面/分型边无效、角度越界、未预分割负例零写；
    (f) 保存/重开/undo/冷重建；读面零写。当前无证据。
13. **AI/HITL** — 见 §1.11；Draft 修改既有 body，AI 写入口必须
    preview→确认→commit + HITL 重评；manifest shadow `risk:"safe"`/
    `hitl:"none"` 不得沿用；当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**：`TaperFaces`/Modeler 工程处置（AX-01），
    按 N-001 登记；无 blocked-license；不宣称 Legal 已确认/supported；未授权
    路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；1.92 未冻结；新字段/
    FeatureType/DTO → ADR/CCB；新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — 角度范围/符号；分型线预分割；Reapply fillets；中性面拾取
    live 深度；N-127 与 B-148 Body Draft 的共享实现；target/wire/manifest
    对齐；C-043 UI 子集；DS oracle；live 采集。无专属决策 ID。

### 5.11 `PartStudio/body_draft` — 整体拔模（Body Draft）

**身份与来源**

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/body_draft` |
| family / 名称 | `F1`（实体特征）/ 整体拔模（Body Draft） |
| registry / C-C0 | registryVersion `0.1.0`；C-C0 F1 行；`covered` |
| targetDto / variant | `BodyDraftTarget` / 空 |
| paramsVersion / definitionVersion | `0` / `0`（未冻结） |
| evidenceStatus | `doc-explicit` |
| migration.fromLegacy | `none` |
| ports | `[]`（registry；无 manifest 条目） |
| contractHash | `sha256:f223fb337e6755fc3ea927d290758b981bd8105ce573178113c7ead9f62a422e` |
| AIRR 状态 | 目录 `catalog-only`；本卷 Draft/Proposed；未批准/未实现 |

1. **状态/范围** — 后续（**非首切片**；P2，B-C3；WBS 2026-12-11 新增 B-148）。
   范围：Parts/Faces/Edges to hold；Parting entity；Draft on self；Pull
   direction；Angle；Symmetric；Match faces；Match type；Concave repair；
   Corner type；Keep material；Exclude faces。未实现/未验证/未批准。
2. **Onshape 参考/验收** — 参考 `ps-core.md` `#### Body Draft`（registry 记
   §3.9.8）。规划验收（未执行）：正常——Parts/Faces/Edges to hold；Draft on
   self；Symmetric；Match faces。边界——Concave repair/Corner type；Keep
   material。失败——无分型实体；Pull direction 无效；角度越界。无 live 证据。
3. **参数/DTO** — registry 字段：`scope`、`entities`、`excludeFaces`、
   `partingEntity`、`draftOnSelf`、`pullDirection`、`angle`、`reverse`、
   `symmetric`、`matchFacesAtParting`、`matchType`、`concaveRepair`、
   `cornerType`、`keepMaterial`。`BodyDraftTarget` 是目标名；**shared 只读
   检索未发现 `BodyDraftParams`/`FeatureType "bodyDraft"`，manifest 无条目**；
   不得凭 targetDto 造 DTO；任何新增 → ADR/CCB。
4. **契约** — `C-C1 + C-C1a`。特有：scope/entities/excludeFaces/partingEntity/
   pullDirection 的持久引用；draftOnSelf；symmetric/match faces；concave
   repair/corner type/keep material；任何新字段/引用类型/FeatureType → ADR/CCB；
   manifest 不作运行时权威。
5. **kernel（N-C2/N-C3/N-101..136）** — `N-C3`；**复用 N-127（Draft/taper）
   路径待确认；无专属 N 任务（NO-FINE-TASK）**。Body Draft 比 Draft 更复杂
   （concave repair/corner type/keep material），不得仅凭 N-127 名称宣称覆盖；
   先在 P-02/WBS/P-15 归位，不得新造 N ID。许可 **USE**（N-127/TaperFaces
   工程处置）；当前无证据。
6. **backend（B-C2/B-C3，B-101..121/B-145..149）** — `B-C3`（C-C0/WBS）；
   **B-148（Body Draft，WBS 2026-12-11 新增）**；依赖 B-114/N-127。P-15 把
   B-148 写入 B2/B-C3→B2 槽位口径，**C-C0/WBS 与 P-15 槽位描述需对齐**（开放
   决策）；无论槽位如何，B-148 是唯一 backend 任务，不得再借 B-114 冒充。
   目标 E2；当前无实现/无 E2。
7. **UI（C-C4）** — `C-C4` 包级；**NO-FINE-TASK：无专属 C-04x**。复用工具
   生命周期/命令；不得新增第二工具；UI 子任务须先在 WBS/P-15 归位；新路径
   off；启用 UI 时 E3；当前无证据。
8. **solver** — C-C0 `solver=—`；无 SolverCore/NS 依赖；不修复内核失败。
9. **身份/历史/ports** — 见 §1.7。特有：`entities`（parts/faces/edges）、
   `excludeFaces`、`partingEntity`、`pullDirection` 的持久引用；draftOnSelf
   与 symmetric/match faces 的拓扑关系；concave repair/corner type 对拓扑的
   影响；无分型实体/拉出方向无效/角度越界 fail-closed。registry `ports: []`；
   无 manifest 条目；B-012 多输出未实现；本卷不声明端口。
10. **事务/undo** — 见 §1.8。一次 body draft 插入/更新一个 undo 项，含 body
    拓扑变化；失败零写；service-side insert undo 限制归 B-014/B-018。
11. **权限/审计** — 见 §1.9；沿用既有安全边界；不新增直通/私有证据泄露。
12. **测试证据** — 目标 E0+E1+E2；UI 启用时 E3；E4 不宣称。拟议（未执行）：
    (a) 简单 body 以 parting entity 整体拔模的体积/偏移解析 oracle；(b)
    Draft on self；(c) Symmetric + Match faces/Match type；(d) Concave
    repair/Corner type；(e) Keep material；(f) 无分型实体/拉出方向无效/
    角度越界负例零写；(g) 保存/重开/undo/冷重建；读面零写。当前无证据。
13. **AI/HITL** — 见 §1.11；Body Draft 修改/加料既有 body，AI 写入口必须
    preview→确认→commit + HITL 重评；无 manifest/aiSpec 条目；不得凭
    run-time shadow 声称 safe；当前 AI 写入口未启用。
14. **许可/Disposition** — **USE**（N-127/TaperFaces 工程处置，按 N-001
    登记）；**复用路径需先确认能覆盖 Body Draft 语义**；无 blocked-license；
    不宣称 Legal 已确认/supported；未授权路径 fail-closed。
15. **版本/default off** — 0/0；target 非运行时 DTO；**无 FeatureType/wire/
    manifest**；1.92 未冻结；任何新增/接入 → ADR/CCB + 版本列车 + 配对；
    新路径 off；v1 不变；无 release。
16. **回滚** — 关旗/移除新路径；无迁移/回填；旧文档不变；不宣称产品回滚已演练。
17. **开放决策** — **NO-FINE-TASK：kernel（无专属 N）与 UI（无 C-04x）先
    归位**；是否复用 N-127 或需要新 N（须先改 WBS/P-02，不得本卷新造）；
    Concave repair/Corner type/Keep material 的内核边界；与 Draft B-114 的
    共享；B-148 的 conformance 归属；**C-C0/WBS 的 B-C3 与 P-15 的 B2 槽位
    描述对齐**；target/wire/manifest DTO；live 采集。无专属决策 ID。

---

## 6. 汇总与不宣称

### 6.1 许可计数（最终）

| 类别 | 行数 | interface |
|---|---:|---|
| USE（工程处置，非 Legal/supported） | 8 | revolve、sweep、loft、fillet、hole、chamfer、draft、body_draft |
| LICENSE-CHECK（含 enclose 的 blocked 子项） | 2 | enclose、shell |
| blocked-license（整行） | 1 | thicken |
| **合计** | **11** | — |

- **整行 blocked-license = 1（thicken）**；
- **含 blocked-license 子项 = 1（enclose；整行仍 LICENSE-CHECK）**；
- 8 + 2 + 1 = 11；不把 enclose 重复计入整行 blocked 数。

### 6.2 NO-FINE-TASK（最终）

| # | interfaceId | 槽位 |
|---:|---|---|
| 1 | `PartStudio/thicken` | UI |
| 2 | `PartStudio/enclose` | kernel |
| 3 | `PartStudio/enclose` | UI |
| 4 | `PartStudio/body_draft` | kernel |
| 5 | `PartStudio/body_draft` | UI |

**5 处 / 3 interface（thicken、enclose、body_draft）。** 每处均须先在
WBS/P-02/P-15 归位；本卷不新造 N/B/C ID。

### 6.3 跨接口开放决策（汇总）

1. **registry 未和解**：126 行 `unreconciled`；X-010b 未冻结；本卷 11 个
   interfaceId 只对当前 registry 版本有效；ID/行内容变更走 C-001/X-010b。
2. **targetDto vs wire vs manifest**：11 项目标名均不是运行时 DTO；8 项有
   legacy wire/manifest shadow，3 项无；对齐/冻结是每项 AIRR 前置；不得凭
   targetDto 造 DTO。
3. **端口/多输出**：registry 11 项 `ports: []`；manifest shadow 对 8 项声明
   `main`/body/one；二者未对齐；B-012 多输出 evaluator 未实现；keep tools/
   multi-body 端口语义未定。
4. **持久拓扑/引用**：边/面/顶点/轴/孔位/分型线引用需持久身份；vertex id 缺口
   显式登记；下游依赖修复归 B-017/B-018，不在本卷宣称。
5. **service-side insert undo**：首切片/本卷均不宣称完整；缺口归 B-014/B-018，
   不是 B-017；每项 undo 验收必须标注限制。
6. **UI/kernel 细任务缺口**：thicken/enclose/body_draft 的 NO-FINE-TASK 5 处；
   必须先归位。
7. **许可**：Thicken 整行 blocked；Enclose 的 Advanced Covering 子项 blocked；
   Shell/N-115 offset LICENSE-CHECK；Thin/Surface/Variable/Full round/
   Cylindrical 等逐 API 待核；所有未授权路径 fail-closed。
8. **live 证据**：11 项均无 live 采集；`doc-explicit` 不是 live/E 级；不得
   宣称 1:1/aligned。
9. **Surface/Thin × Result**：revolve/sweep/loft 的组合限制（NR-007 类）未决；
   不得用文档猜测冻结组合矩阵。
10. **Standard Content（D14）**：Hole 的 Tapped/Clearance/PEM 标准数据来源
    不在本卷；不得默认引入标准件库。
11. **B-C3 vs B2 槽位**：Body Draft B-148 在 C-C0/WBS 写 B-C3，P-15 另有
    B2/B-C3→B2 口径；开工前对齐；不得两边各自实现。
12. **ADR**：任何新 DTO/FeatureType/manifest/RPC/native/schema/迁移/渲染/
    求解器/UI/AI schema 变更 → ADR；本卷不批准任何 ADR。

### 6.4 不宣称

- 不宣称本卷是 AIRR 批准、ADR、CCB/ARB 记录、接口冻结、实现、证据、产品
  启用或发布；Owner 2026-12-12 批准的是**目录/方向/规划基线**，不是本卷。
- 不宣称 11 项中任何一项已实现、已测试、已接真栈、已产品启用、supported、
  full 或 1:1 对齐；`catalog-only`/`doc-explicit`/目标 E2 都不是证据。
- 不宣称 shared 1.92 已冻结、manifest 已 freeze/enforce、`targetDto` 已是
  运行时 DTO、端口/typed rows 已产品化。
- 不宣称 Thicken 已可用；Thicken 是整行 blocked-license，只允许 fail-closed/
  负例。不宣称 Enclose 的 Advanced Covering 子项可用；该子项 blocked-license，
  只允许 fail-closed/负例。
- 不宣称 Shell/N-115 offset、Thin/Surface、变半径/Full round、Cylindrical
  chamfer、Tapped/Clearance/PEM 等许可已清；未查清路径 fail-closed。
- 不宣称 Heal/External Thread 等非本卷 interface 的状态；本卷不新增 Heal 行。
- 不宣称 Gate/Stage/Release 变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**。
- 未运行测试/构建/StandaloneDb/Playwright/真栈/发布命令；未修改产品代码/
  契约/schema/native/测试/冻结记录；除本文件外未新增/保留任何文件；未
  commit/push。

### 6.5 评审结论（草案，不构成批准）

- 复用矩阵完成：**是（Draft）**；覆盖 shared/editor/viewer/native/backend/UI/
  solver/参考实现。
- 跨仓影响明确：**是（Draft）**；shared/web/backend/native 的契约、证据、
  配对与回滚边界见 §3。
- P0 例外：**无新增**；若未来需要，另行登记 `EXCEPTIONS.md`。
- ADR：**条件性需要**；本卷不批准任何 ADR。
- Owner 签字：**卷文档/方向已获 Owner 2026-12-12 第二轮批准；无正式签字栏；逐项 AIRR 批准未完成**。
- 评审结论：**Draft / Proposed；未批准；不构成 P0-04 开工依据**。每项须按
  `AIRR-TEMPLATE.md` 完成独立 AIRR 并经评审/批准；NO-FINE-TASK 项先归位。

### 6.6 文末状态

**本卷状态：Draft / Proposed（2026-12-12）；11 条；1 整行 blocked-license
（thicken）+ 1 含 blocked 子项（enclose）；5 处 NO-FINE-TASK / 3 interface。
不是批准、不是实现、不是证据；首切片仅 Extrude（另卷）；Gate 基线不变。**

*文档结束。*
