# A0-STF-003：成本与许可预算模型（A0 提案）

> **日期**：2026-12-14
> **槽位**：A0（STF-C1 / SP1、SP8）
> **状态**：A0 设计提案（E0）；registry 状态 `listed`；待 Owner 确认。**非预算、非报价、非采购计划、非法律意见；Owner 批准前不是预算承诺。**
> **关联任务**：STF-003（`docs/superpowers/specs/phase1-task-registry.json:9093-9115`）
> **证据等级**：E0（文档与模型）。本文件未执行任何询价、Legal 结论、采购、财务审批或预算批准。

## 0. 口径与事实基线

| 事实 | 值/口径 | 来源 |
|---|---|---|
| STF-003 验收 | 预算科目/计费口径/量级/采购触发/状态齐全；许可预算单列；未询价标未询价；不写虚构价格；Owner 批准前不是预算承诺 | `phase1-task-registry.json:9104` |
| STF-003 notes | 未开始；未批准/未询价；LGL 前置收窄为 LGL-001/002；SOL/TF 保持软输入，不硬展开 | `phase1-task-registry.json:9109` |
| ACIS 授权边界 | 仅 **Modeler + Polyhedra**；InterOp、healing、STEP/IGES 等未授权能力不得接线 | `docs/architecture/ADR-G0-07-import-export-licensing.md:31`、`:49-54` |
| ACIS 公开分发 | 含 ACIS 的 MS 产物对外分发前须有 Legal 书面结论（再分发、第三方通知、出口分类）；当前无法务书面结论 | `ADR-G0-07-import-export-licensing.md:33`、`:72-74`、`:157` |
| ThickenSheet | public core/editor/web 已 fail-closed（`blocked-license`）；native/整体入口未关闭（X-07 仍 open） | `ADR-G0-07-import-export-licensing.md:32`、`:156`；`EXCEPTIONS.md:16` |
| 求解器许可 | PlaneGCS: LGPL-2.1-or-later；SolveSpace/libslvs: GPL-3.0-only，纯云姿态；OndselSolver: LGPL-2.1；Ansatz: MIT（待 Legal） | `docs/architecture/ADR-SOLVERCORE-2026-12-12.md:111-114` |
| GPL 红线 | libslvs 仅纯云 SaaS；禁止打包进 on-prem/客户侧产物；GPL/LGPL 产物不得静默进入发布物 | `EXCEPTIONS.md:17`；`ADR-SOLVERCORE-2026-12-12.md:126-128` |
| 商业兜底 | D-Cubed 3D DCM / Spatial CDS 是否启用待许可采购决策；暂缓 | `ADR-SOLVERCORE-2026-12-12.md:133`、`:204` |
| DWG/DWT | 无二进制解析/模板交换；需 ODA/RealDWG 或自研 + 许可裁决 | `ADR-G0-07-import-export-licensing.md:28`；`docs/architecture/S4E-WORK-BREAKDOWN-2026-12-13.md:13`、`:30` |
| 商业互操作/OCCT | HOOPS Exchange / CAD Exchanger 同级评估；OCCT 仅在商业路线失败时作 fallback；未预选厂商 | `docs/architecture/ADR-MAP-11-interop-and-import-identity-DRAFT.md:72-74`、`:212-213`、`:282` |
| LGL-005 口径 | 评估/询价/条款/席位/分发/出口；预算科目与触发条件；不承诺采购；不使用未授权能力；不公开供应商价格 | `phase1-task-registry.json:8720` |

> **路径约定**：`phase1-task-registry.json` / `phase1-decisions.json` = `docs/superpowers/specs/` 下同名文件；`EXCEPTIONS.md`、`ADR-G0-07-import-export-licensing.md`、`ADR-SOLVERCORE-2026-12-12.md`、`ADR-MAP-11-interop-and-import-identity-DRAFT.md`、`S4E-WORK-BREAKDOWN-2026-12-13.md` 均在 `docs/architecture/`。
>
> 本文件只给**预算科目、计费口径、相对量级与触发条件**；**不写任何金额、不写供应商价格、不写询价结果、不写采购承诺**。所有许可项状态均为“未询价/未批准”，Owner 批准前不构成预算或采购授权。

---

## 1. 预算科目与计费口径

### 1.1 科目表

| 科目 | 内容 | 计费单位 | 量级口径（非金额） | 当前状态 | 预算责任角色（提案） |
|---|---|---|---|---|---|
| 人力—槽/包 | 19 槽、46 包的开发/治理工作量 | FTE 月 | 以 STF-002 的行数负载与场景倍数为量级；按槽 T 恤尺寸归集（§1.2） | 未估算/未批准 | Owner + 各槽 owner |
| 基础设施—Hub/存储 | Hub、对象存储、Postgres/备份、Redis/Maildev 等运行环境 | 环境月 / GB 月 | T 恤尺寸 TBD；开发/CI/发布环境分列 | 未核算/未批准 | Hub/运维 owner（P-SUP-07 提案） |
| 基础设施—CI runner | Windows native ctest、Linux unit/e2e、Playwright 真栈 runner | runner 小时 / runner 月 | 按 Gate 与真栈 e2e 需求计；当前 TBD | 未核算/未批准 | Q1/Release owner（P-SUP-03/04 提案） |
| 工具/许可 | 编译器/IDE/测试工具、求解器/几何/格式许可 | 每席位 / 每 title / 每环境 | 许可项单列（§2）；工具类 T 恤 TBD | 未询价/未批准 | Owner + Legal/采购（P-SUP-02 提案） |
| 外部评审/QA | 独立 CCB/ARB 评审、独立 QA/runner、安全评审 | 每次评审 / runner 批次 | T 恤 TBD；不与实现者合并 | 未询价/未批准 | Owner office（P-SUP-09 提案） |
| Legal/采购 | 法律意见、合同、出口分类、供应商协议 | 每次委托/每合同 | T 恤 TBD；按触发条件启动（§3） | 未启动/未询价 | Owner + Legal（P-SUP-02 提案） |
| 培训/预留 | 新角色培训、许可替换/迁移预留、不可预见项 | 占总额比例（Owner 设定） | **比例未定**；不使用虚构百分比 | 未定 | Owner |

> 计费口径说明：
> - **人力**只按槽/包/FTE 月归集，不按人天报价；
> - **基础设施**按环境月/runner 小时/存储容量归集，不用供应商报价；
> - **外部评审/QA**按评审/批次归集，不把独立 QA 与实现人力混算；
> - **Legal/采购**按委托/合同归集，不以“预估价格”代替书面报价；
> - **培训/预留**比例由 Owner 设定，本文不预设数值。

### 1.2 T 恤量级（A0 定义，不是报价/工期）

| 尺寸 | 单槽展示行数 | 槽位（按 19 槽负载） | 数量 |
|---|---|---:|---:|
| S | ≤ 10 | B6(1)、C3(6)、C6(2) | 3 |
| M | 11–20 | N2(13)、B1(16)、B3(19)、B5(12)、C2(15)、C4(11)、C5(19)、H1(17)、Q1(18) | 9 |
| L | 21–30 | A0(25)、N1(27)、N3(25)、N4(21)、B2(26)、C1(25) | 6 |
| XL | > 30 | B4(33) | 1 |
| **合计** | — | 19 槽，展示 331 / 唯一 330 | **19** |

> T 恤尺寸仅用于预算科目归集与量级比较（依据 STF-002 行数负载）；**不是工期、不是报价、不是人力承诺**。最低负载 B6(1)/C6(2) 与最高 B4(33) 的失衡见 `A0-STF-002-KPI-CAPACITY-MODEL-2026-12-14.md` §4。

---

## 2. 许可预算单列（全部未询价）

> 本表与人力/基础设施分列；**所有 10 项状态均为“未询价/未批准”**。表中的“既有授权范围”是工程口径，不是 Legal 书面结论；“未授权”是当前公开边界，不是采购批准。

| 项 | 许可/授权事实（工程侧引用） | 当前状态 | 触发条件（何时才需要预算动作） | 预算科目 | 决策门 | 备注/不宣称 |
|---|---|---|---|---|---|---|
| **ACIS Modeler + Polyhedra** | 现有授权范围仅 Modeler + Polyhedra（工程口径）；含 ACIS 产物公开分发须 Legal 书面结论（再分发/第三方通知/出口分类） | 既有授权范围（工程口径）；公开分发书面结论**未确认**；**未询价** | 对外分发含 ACIS 的 MS 产物前；发布形态变化 | 许可/法务 | LGL-001/002 + Legal/ARB + Release 门 | 不把“可运行”当“可分发”；不是法律意见；未确认再分发权 |
| **ACIS InterOp / STEP / IGES / Parasolid / healing / ThickenSheet** | InterOp/healing/STEP/IGES/Parasolid 未授权、不得接线；ThickenSheet `blocked-license` | **未授权/未接线/未询价** | 精确导入/格式范围立项；Legal 覆盖；ADR-G0-07/ADR-MAP-11 评审/批准（当前未批准）；采购门 | 许可/采购 + 工程替换 | LGL-002/005 + Legal + ADR | ThickenSheet public core/editor/web 已 fail-closed，但 native/整体入口未关闭（X-07 open）；不得接假入口 |
| **libslvs（SolveSpace）** | GPL-3.0-only；当前仅纯云 SaaS 姿态；on-prem/客户端红线 | **未询价**；合规方案未定 | on-prem/客户端交付形态；GPL 产物分发；发布门 | 合规/替换 | LGL-004 + SOL-007 + Legal/Release | 禁止打包进 on-prem/客户侧产物；不得静默进入发布物；需源 offer/SBOM 可查（如适用） |
| **PlaneGCS** | LGPL-2.1-or-later；2D 基线候选（NS-004） | **未询价**；链接/分发义务待 Legal | release/on-prem 分发；LGPL 链接义务需要结论 | 合规 | LGL-004 | 候选不等于已采用；LGPL 链接方式/义务未确认 |
| **OndselSolver** | LGPL-2.1；3D 装配基线候选（NS-005） | **未询价**；许可/分发义务待 Legal | release/on-prem；3D 装配后端采用 | 合规 | LGL-004 + ADR-SOLVERCORE | 候选不等于产品化；不得泄漏到业务层 |
| **Ansatz** | MIT（待 Legal 确认）；Wasm/JS 候选（NS-006） | **未询价/未采用**；Wasm 分发形态 Legal 未定 | Wasm 产物分发；正式采用；benchmark 达标 | 合规/许可 | ADR-SOLVERCORE + Legal | 不宣称许可已清/可分发；不表示已采用 |
| **D-Cubed 3D DCM / Spatial CDS** | 商业 3D 求解器兜底候选；暂缓，开源/自研不达标时再评估 | **未询价/未启用** | NS-007/008 benchmark/稳定性/覆盖不达标；Owner/ARB 决定兜底 | 许可/采购 | LGL-005 + Owner/ARB | 不与开源/自研路线冲突；未预选厂商；不公开价格 |
| **ODA / RealDWG** | DWG/DWT 需 ODA/RealDWG 或自研 + 许可裁决；当前 `blocked-license` | **未询价**；供应商协议未启动 | DWG 范围批准（S4E-01/S4E-08） | 许可/采购 | LGL-005 + S4E-01 + Legal | 许可前不接 DWG/ODA 入口；不得先做功能后补许可 |
| **HOOPS Exchange / CAD Exchanger** | 商业互操作 SDK 同级候选；未预选厂商 | **未询价/未预选** | ADR-MAP-11 路线 (c) 评估；精确导入需求立项 | 许可/采购 | ADR-MAP-11 + LGL-005 | 与 ACIS InterOp/OCCT 路线并行评估；不预设胜出者 |
| **OCCT fallback** | 仅在商业路线均失败时作 fallback；许可/再分发/鲁棒性需评估 | **未询价/未评估** | 商业路线失败；fallback 启用 | 许可/合规 | ADR-MAP-11 + LGL-004/005 | 不宣称许可兼容/可分发；不默认接线 |

**许可预算说明**：

1. **单列原因**：许可项跨越工程、Legal、采购、发布多个门，不能混入人力或基础设施科目；许可未闭不因“预算已列”而解锁。
2. **未询价**：全部 10 项均未向供应商询价、未取得报价、未签条款、未获 Owner 预算批准；本表不写价格与席位数量。
3. **既有授权 vs 采购**：ACIS Modeler + Polyhedra 的“既有授权范围”只解决工程侧可用性，不解决再分发/公开分发；其余项均为未授权或候选。
4. **不公开供应商价格**：按 LGL-005 验收口径（`phase1-task-registry.json:8720`）；本表不写金额、折扣、席位单价。
5. **NODS 预算行**：LGL-003 notes 允许“NODS 可作预算假设/预算行”（`phase1-task-registry.json:8677`），但 NODS 在 Legal 书面结论前不作候选、不发布；本表不把 NODS 列为可用许可项。

---

## 3. 采购触发条件（触发式，不是日期）

| 触发 | 判据 | 受影响许可项 | 预算动作 | 门/依赖 |
|---|---|---|---|---|
| **benchmark/conformance 不达标** | NS-007/008、N-C5 conformance 或 PF 基准未达 Owner 批准阈值 | D-Cubed/Spatial CDS、OndselSolver/Ansatz 评估 | 启动评估/询价（LGL-005），不自动采购 | Owner/ARB 阈值；Q1 证据 |
| **Legal 红线** | ACIS 再分发、GPL/on-prem、Wasm 分发、出口分类不通过 | ACIS Modeler/InterOp、libslvs、Ansatz | 停线/替换/取得书面意见；预算转向合规或替换 | LGL-001/002/004；Legal 书面 |
| **发布形态变化** | 从内部/评估转为公开自助/on-prem/客户端 | 全部许可项 | 重新评估分发、通知、源 offer、SBOM | LGL-006；Release 门；Legal |
| **GPL 分发前置** | 发布物包含 GPL/LGPL 二进制或链接 | libslvs、PlaneGCS、OndselSolver | 合规方案或自研替换；预算科目转合规/替换 | LGL-004；SOL-007；SBOM/许可清单 |
| **自研替换延期/失败** | SOL-007/008 或玄机几何内核未按期达到替换判据（不写日期，按判据） | D-Cubed/Spatial CDS、商业后端 | 启动商业兜底评估/询价 | LGL-005；Owner/ARB |
| **格式范围批准** | Owner 批准 STEP/DWG 等格式进入实施 | ACIS InterOp、ODA/RealDWG、HOOPS/CAD Exchanger、OCCT | 采购/许可评估；**须在实现开工前完成 Legal + 采购门** | LGL-002/005；ADR-MAP-11；ADR-G0-07 |
| **release candidate** | 每次发布候选前 | 全部 | 合规扫描、SBOM、notice、许可门 | LGL-006；X-008；Release owner |

**采购原则**：

- 触发条件成立**不等于**采购决定；仍需 Owner 批准、Legal 书面结论、预算科目与合同条款；
- 未授权能力不得因“已排预算”而接线；`blocked-license` 仍在 native/服务入口 fail-closed；
- 不写询价结果与供应商价格；不在公开仓披露受控合同细节。

---

## 4. 状态（全部未询价/未批准）

| 项 | 状态 | 说明 |
|---|---|---|
| 预算整体 | **未批准** | 本文件不是预算；Owner 批准前不是预算承诺 |
| 询价 | **未询价** | 10 项许可均未向供应商询价；无报价/条款/席位 |
| Legal | **未闭合** | ACIS 公开分发、GPL/on-prem、Ansatz Wasm 均待 Legal 书面结论（`phase1-decisions.json:21`） |
| 采购 | **未启动** | 无采购申请、无合同、无供应商承诺 |
| 财务审批 | **未执行** | 未走财务/采购审批 |
| 许可预算 | **单列但未批准** | §2 表为科目与触发模型，不是可用预算 |

> 本文件不构成任何金额承诺、采购授权、法律意见或财务批准；Owner 批准前不得据本文件对外承诺价格、席位、交付或采购时间。

---

## 5. 与 STF-002 / STF-004 的联动

1. **STF-002 → STF-003**：STF-002 的 19 槽负载、场景倍数是本文件人力科目与 T 恤量级的输入；若 STF-002 的容量/并表口径变化，本文件的**量级**需重算，但**仍不产生价格**。
2. **STF-003 → STF-004**：STF-004 的采购/许可里程碑使用本文件的触发条件（§3），而不是日期；采购里程碑必须挂在 Legal/采购门之后。
3. **LGL-004/005**：LGL-004 消费 STF-002 量级做 GPL/on-prem 姿态（`phase1-task-registry.json:8701`）；LGL-005 消费 STF-002 量级做商业兜底与采购路径，**不等待 STF-003 最终预算**（`:8725`）；本文件不替代 LGL 的书面结论。
4. **LGL-001/002 前置**：STF-003 的 LGL 前置收窄为 LGL-001/002（`phase1-task-registry.json:9109`）；SOL/TF 仅软输入，不硬展开；本文件不把 SOL/TF 未立项写成已排期。
5. **发布门**：任何许可项进入发布物前，必须经 LGL-006 合规门与 Release owner；本文件不改变 Gate。

---

## 6. 关联任务与验收对照（STF-003）与不宣称

**不宣称**：

- 不宣称任何预算已批准、已询价、已采购、已签约；
- 不宣称任何价格、折扣、席位或供应商条款；
- 不宣称 ACIS InterOp/STEP/healing/ThickenSheet 已授权或可接线；
- 不宣称 libslvs/PlaneGCS/OndselSolver/Ansatz 的许可已清、可 on-prem/可分发；
- 不宣称 ODA/RealDWG/HOOPS/CAD Exchanger/OCCT 已选型或已获许可；
- 不把“既有授权范围（工程口径）”写成 Legal 书面结论；
- 不把触发条件写成日期或采购承诺。

| 验收点（STF-003） | 本文对应章节/结论 | 状态 |
|---|---|---|
| 预算科目/计费口径/量级/采购触发/状态齐全 | §1 科目表/计费口径/T 恤；§3 触发表；§4 状态 | 满足（E0 模型） |
| 许可预算单列 | §2 独立 10 项表；与人力/基础设施分列 | 满足 |
| 未询价标未询价 | §2 每项“未询价”；§4 汇总“未询价/未批准” | 满足 |
| 不写虚构价格 | 全文无金额、无供应商价格、无席位单价 | 满足 |
| Owner 批准前不是预算承诺 | 头部状态、§4、§6 | 满足 |
| 依赖 LGL-001/002；SOL/TF 软输入 | §5 第 4 条；未把 SOL/TF 写成硬前置 | 满足 |
| notes：未开始/未批准/未询价 | §0、§4 | 满足（未执行） |

**未执行**：询价、Legal 书面意见、采购申请、合同、财务审批、预算批准、许可扫描/SBOM 生成，均**未执行**。本文件为 A0 工程侧预算模型（E0），不是法律意见，不构成授权。
