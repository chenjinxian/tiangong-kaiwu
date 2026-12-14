# A0 ACIS 许可/模块处置登记册（Register v0.1）

> **状态：A0 工程侧登记（E0）；Legal 未确认；非授权 / 非法律意见。** Register 版本 **v0.1**（2026-12-14）。
> 本文件是工程侧处置记录，**不是**法律意见、**不是**授权、**不是**合规结论、**不是**发布证据，**不是**接口冻结，也不代表任何 Legal/QA 签收。
> 日期：2026-12-14
> 槽位：A0（N1 提供 native 技术事实输入）
> 关联 taskId：**X-005**（ACIS 许可/模块处置/License Gap）、**LGL-001**（ACIS License/Module Disposition Register）
> registry 状态：X-005=`disposition`；LGL-001=`listed-blocked`（Legal 未闭合/仅文档；不是法律意见）
> 证据等级：E0（治理工件）。X-005 目标为 E0/E1；本文件**未新增任何 E1/E2 测试证据**，未运行构建、测试或发布命令。
> 缩略引用：`registry` = `docs/superpowers/specs/phase1-task-registry.json`；`KERNEL-BOUNDARIES` = `docs/parity/KERNEL-BOUNDARIES.md`；`MODULE-TECHNICAL-ROUTES` = `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md`；`INTERFACE-FREEZE-MATRIX` = `docs/architecture/INTERFACE-FREEZE-MATRIX.md`；`EXCEPTIONS` = `docs/architecture/EXCEPTIONS.md`；`ADR-*` = `docs/architecture/` 下同名 ADR 文件。

---

## 0. 文档角色与边界

1. 本文件把公开树中已有的 ACIS/格式/求解器许可边界**收敛为可逐条引用的登记册**：每条有处置、门禁位置、来源文档、Legal 状态与复核口径。
2. 登记事实来自公开文档（ADR、冻结矩阵、例外表、parity 边界、发布记录）；逐符号/opcode 的原生证据在私有仓受控区，**不写入公开仓（P0-07）**。
3. **工程处置不等于授权**：`use-authorized-base` 只表示“该能力在工程侧按 Modeler+Polyhedra 口径被使用”，不表示 Legal 已确认、也不表示全部专业变体已通过验证。
4. 未获书面结论的能力保持 `blocked-license`/`excluded-import`/`do-not-wire`，不得接线、不得进入 conformance、不得对外承诺（ADR-G0-07 L47-54；registry X-005 notes L6781）。

---

## 1. 授权基础（工程口径，非 Legal 结论）

### 1.1 授权范围

- ACIS 授权范围（工程口径）：**仅 3D Modeler + Polyhedra**；InterOp、healing、STEP/IGES 等未授权能力不得接线。来源：ADR-G0-07 L31；`docs/parity/KERNEL-BOUNDARIES.md` L10-12；ADR-FT-07 D-FT07-01 L33；`docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md` L69（“`SPAAcisDs` 是复合包，DLL 导出不是许可边界”）。
- 含 ACIS 的 MS 产物**对外分发前**须取得法务书面结论（覆盖再分发权、第三方通知、出口分类、目标市场），当前没有该书面结论（ADR-G0-07 L33/L70-75；ADR-G0-19 D-D L57-62）。本 Register 不推定、不替代该结论。

### 1.2 “已使用”类别清单（已使用 ≠ 全部变体已授权/已验证）

来源：`docs/parity/KERNEL-BOUNDARIES.md` L17-33；ADR-MAP-10 §1.2 L18（“‘已使用’不等于全部专业变体已通过”）。

| 类别 | 当前口径 | 说明 |
|---|---|---|
| 布尔（Unite/Subtract/Intersect） | 已用 | 体/面布尔、空交/消费语义已有产品与测试（KERNEL-BOUNDARIES L17） |
| Sweep/Loft（体） | 已用（受限） | 曲线路径、多截面等深度见能力账本（L20） |
| Blend/Chamfer | 已用（受限） | 多边全圆链等存在内核边界，按 blocked 登记（L21） |
| Hollow/OffsetFaces | 已用 | OffsetBody 待暴露（原生 smoke 通过，但未完成产品链）（L22） |
| Imprint/Sew | 已用 | Disjoin/ConvertSolidToSheet 待暴露（有原生 smoke 证据）（L23） |
| TaperFaces（拔模，AX-01） | 已用 | 原生 ctest + PSBRep op 37 + editor IPC + backend evaluator + DraftDialog 真栈记录；高级 draft 组合未证明（L25；ADR-MAP-10 L76） |
| BodyFromExtrusionToBody | 已用/已测 | 拉伸到体（upTo 语义）内核已覆盖（L32） |
| TransformSubEntity / BooleanCut | 原生/编辑器已通，产品待接线 | 产品接线前不构成“已用”（L30-31） |
| SweepFaces / OffsetEdges / Emboss / IntersectSheetFaces | 待暴露 | 授权范围内但未完成 PSBRep op / editor IPC / evaluator / UI 全链；批准前不接线（L26-29/L34-35） |
| DeleteFaces | `blocked-kernel` | 通式补洞无共面分裂种子时不可靠闭合；不是许可问题（L24；ADR-MAP-10 L79） |
| DeleteEdges | 政策允许 edge-only，未证明 | 不能宣称已验证（L24；MODULE-TECHNICAL-ROUTES L70；INTERFACE-FREEZE-MATRIX L41/L43） |

### 1.3 明确排除 / 未授权（工程侧）

- **ThickenSheet**：私有原生测试注记明确其为 InterOp 未授权路径，维持 `blocked-license`；不得因“原生可运行”而产品化（KERNEL-BOUNDARIES L39-40）。
- **STEP / healing / 导入修复**：`excluded-import`，不接 ACIS InterOp（KERNEL-BOUNDARIES L41）。
- 任意 FeatureScript 解释器：`excluded-custom-feature`（L42）；钣金、框架、外部螺纹等为独立 ADR/能力域（L43）。
- 第三方翻译器与 TrueForm IO 路线必须各自 ADR、许可与迁移/回滚评估，不得直接接线（ADR-G0-07 L53）。

### 1.4 工程分类 ≠ 授权

本 Register 的 `use-authorized-base` 等工程枚举只用于**门禁与处置**，不产生任何许可权利；Legal 书面结论必须另行取得并登记（见 §3.2/§3.4）。

---

## 2. Register 主表

> 主表按条目 ID 拆为 2.1（工程处置）与 2.2（Legal/复核），两表按 `条目ID` 连接，合计覆盖 brief 指定的全部列。表格只写公开可得事实；逐符号证据留在受控区（P0-07）。

### 2.1 工程处置表

| 条目ID | 能力家族 | ACIS 模块 | 暴露面 | 公开符号/opcode（可得者） | 工程处置 | 门禁位置 + 稳定错误码 | 负向测试/证据 | 来源文档 |
|---|---|---|---|---|---|---|---|---|
| ACIS-REG-001 | Modeler 基础实体族：prism/revolve/primitive/boolean/transform | Modeler | SolidKernel/PSBRep → backend evaluator → FeatureOp；editor IPC | `SolidKernel.h` 116 exports（源码基线，非接口冻结）；逐符号 `unknown` | `use-authorized-base` | 授权范围内无许可门；未证变体按 ADR-MAP-10 默认 unproven fail-closed；native 运行时握手 checked-in 基线 2/39 exact-match（部署 addon 可能仍为 2/38） | 产品测试既有；本文件未执行 | KERNEL-BOUNDARIES L17-19/L32；MODULE-TECHNICAL-ROUTES L67-69；INTERFACE-FREEZE-MATRIX L40 |
| ACIS-REG-002 | Sweep/Loft（含 helix/Frenet 扩展） | Modeler | native addon op；core-common props；backend evaluator | `BRepSweepProps.sweepHelix`/`sweepFrame`（@alpha）；native op 8 `parameters.sweepHelix`/`sweepFrame` | `use-authorized-base`（受限） | 无许可门；专业深度/guide/continuity 等变体未证 → unproven fail-closed（ADR-MAP-10 L70/L108-110） | 记录引用：ctest/addon 证据见 INTERFACE-FREEZE-MATRIX L39；本文件未执行 | KERNEL-BOUNDARIES L20；ADR-MAP-10 L70；INTERFACE-FREEZE-MATRIX L39 |
| ACIS-REG-003 | Blend/Chamfer（含 full-round/variable/face blend） | Modeler | op family → editor IPC → FeatureOp | 逐符号 `unknown` | 基础：`use-authorized-base`；高级变体：unproven | S-K1 not-run；变体按 fail-closed 关闭（ADR-MAP-10 L108-110）；稳定码由 op 能力矩阵给出（本文件不逐项登记） | S-K1 not-run；本文件未执行 | KERNEL-BOUNDARIES L21；ADR-MAP-10 L73/L102-111/L258 |
| ACIS-REG-004 | Hollow / OffsetFaces / OffsetBody | Modeler | op family → editor IPC | 逐符号 `unknown` | Hollow/OffsetFaces：`use-authorized-base`；OffsetBody：`do-not-wire`（待暴露） | 待暴露项批准前不接线（KERNEL-BOUNDARIES L34-35） | 原生 smoke 记录（OffsetBody）；本文件未执行 | KERNEL-BOUNDARIES L22/L34-35 |
| ACIS-REG-005 | Imprint / Sew / Disjoin / ConvertSolidToSheet | Modeler | op family → editor IPC | 逐符号 `unknown` | Imprint/Sew：`use-authorized-base`；Disjoin/Convert：`do-not-wire`（待暴露） | 待暴露项批准前不接线（KERNEL-BOUNDARIES L34-35） | 原生 smoke 记录（Disjoin/Convert）；本文件未执行 | KERNEL-BOUNDARIES L23 |
| ACIS-REG-006 | TaperFaces（拔模） | Modeler | PSBRep op → editor IPC → backend evaluator → DraftDialog | PSBRep **op 37**；`DraftParams` | `use-authorized-base`（AX-01）；parting-line/body-draft 等高级组合 unproven | 高级变体按 S-K2 not-run fail-closed（ADR-MAP-10 L115-118） | 记录引用：原生 ctest + 真栈体积记录（KERNEL-BOUNDARIES L25）；本文件未执行 | KERNEL-BOUNDARIES L25；ADR-MAP-10 L76/L112-118 |
| ACIS-REG-007 | DeleteFaces（删除面/通式补洞） | Modeler | editor IPC `deleteSubEntities`；core `elementGeometryCacheOperation` op22 | op22（edge-only） | `blocked-kernel`（非许可问题） | core op22 face → `blocked-kernel`；editor `OperationCapability.deleteSubEntities: edge-only`；稳定错误 `blocked-kernel` | S-K3 not-run；本文件未执行 | KERNEL-BOUNDARIES L24；ADR-MAP-10 L79/L128-129；INTERFACE-FREEZE-MATRIX L41/L43 |
| ACIS-REG-008 | DeleteEdges | Modeler | editor IPC | 逐符号 `unknown` | `do-not-wire`（政策允许 edge-only、未证明） | 无许可门；未验证前不得宣称可用（KERNEL-BOUNDARIES L24） | 探针未执行 | KERNEL-BOUNDARIES L24；MODULE-TECHNICAL-ROUTES L70 |
| ACIS-REG-009 | 待暴露族：SweepFaces / OffsetEdges / Emboss / IntersectSheetFaces / TransformSubEntity / BooleanCut | Modeler | 未完成 op/IPC/evaluator/UI 全链 | 逐符号 `unknown` | `do-not-wire`（待暴露） | 批准前不接线；接线须走 ADR-MAP-10 §2.1 capability 协议（KERNEL-BOUNDARIES L34-35/L49-51） | 未执行 | KERNEL-BOUNDARIES L26-32/L34-35 |
| ACIS-REG-010 | Polyhedra：tessellation / 派生质量属性 | Polyhedra | core mass/tessellation 查询；`MeasureFaceMassProperties` | PSBRep **op 38**；`IModelDb.getMassProperties` 等入口（握手前置） | `use-authorized-base` | 无许可门；mass-oracle 近似容差只支撑 `approx`（ADR-MAP-10 L88-89） | 记录引用：ctest/基线记录见 INTERFACE-FREEZE-MATRIX L40；本文件未执行 | ADR-MAP-10 L88-89；INTERFACE-FREEZE-MATRIX L40 |
| ACIS-REG-011 | **ThickenSheet（加厚）** | InterOp 未授权路径（私有原生测试注记） | core `createBRepGeometry` **op6**；core `elementGeometryCacheOperation` **op16**；editor `thickenSheets` | op6/op16（core `BRepGeometryOperation` 枚举）；`EDIT_IPC_METHOD_POLICY.thickenSheets` | `blocked-license` | core op6/op16 → `blocked-license`；editor `thickenSheets: blocked-license`；native 前运行时握手，失败 → `blocked-unknown-capability` 零 native op | public core/editor/web 已 fail-closed（ADR-G0-07 L9-17/L156）；native 运行时握手已实现、X-07 整体未关闭；负向 ctest/发布产物真栈未执行 | ADR-G0-07 L32/L47-54/L148-161；KERNEL-BOUNDARIES L39-40；ADR-MAP-10 L75；INTERFACE-FREEZE-MATRIX L41/L43 |
| ACIS-REG-012 | 3D InterOp 精确格式：STEP/IGES/Parasolid | InterOp（未授权） | 无文件 I/O；`opImportForeign` 为 blocked 能力 | `opImportForeign`（ADR-MAP-10 L91） | `blocked-license` | 能力账本 `blocked-license`；无产品入口；ImportExportJob 作业面未实现（ADR-G0-07 L158） | 未执行；负面事实=无翻译器/无文件 I/O（ADR-G0-07 L27/L154） | ADR-G0-07 L25-29/L47-54/L156；ADR-MAP-10 L91；ADR-G0-19 D-F L71-76 |
| ACIS-REG-013 | ACIS InterOp / 通用 healing / import repair | InterOp / healing（未授权） | 禁止接线；无入口 | `opImportForeign`；无独立 heal op | `blocked-license` | ADR-MAP-10 L153：“任何 ACIS healing/STEP/InterOp 接线都禁止”；稳定码沿用能力账本 | 未执行 | ADR-G0-07 L49-54；ADR-MAP-10 L91-92/L150-163；KERNEL-BOUNDARIES L41 |
| ACIS-REG-014 | licensed 局部修复 recipe（delete/replace/offset 组合） | Modeler 原语组合（不调用 healing） | 无独立 op；逐案 recipe | `unknown`（recipe 级，不公开符号） | `use-licensed-local-repair`（**白名单当前为空**） | 未入白名单一律 fail-closed；S-K3/S-K4 not-run（ADR-MAP-10 L128-138/L259） | not-run；无 recipe 进入 conformance | ADR-MAP-10 L150-163/L259 |
| ACIS-REG-015 | DWG/DWT（二进制图纸/模板） | 非 ACIS（格式）；外部 SDK（ODA/RealDWG） | 无解析/模板交换；Drawing 域，独立 ADR | `unknown` | `blocked-license` | 无入口；许可裁决前不得接线；归 DrawingService/工程图域（ADR-G0-07 L45） | 未执行 | ADR-G0-07 L28/L45；`docs/architecture/S4E-WORK-BREAKDOWN-2026-12-13.md` L13/L30 |
| ACIS-REG-016 | 第三方商业翻译器：HOOPS Exchange / CAD Exchanger 类 | 外部商业 SDK | 无 | `unknown` | `blocked-license` | 未接线；Legal 批准前不得排期实现/接线/假入口（ADR-MAP-11 L82-83） | 未执行 | ADR-MAP-11 L72-73/L209-221；ADR-G0-07 L53 |
| ACIS-REG-017 | OCCT 翻译服务（fallback） | 外部开源组件（许可未断言） | 无 | `unknown` | `do-not-wire`（仅“商业路线均失败后”的 fallback） | 未接线；许可/再分发/通知/部署/出口义务须 Legal 书面确认（ADR-MAP-11 L74-76） | 未执行 | ADR-MAP-11 L74-76/L213/L282 |
| ACIS-REG-018 | TrueForm IO / 自研 STEP reader | 自研 / TrueForm | 无 | `unknown` | `not-implemented`（长期战略；parser 3–6 个月为量级估计，非生产承诺） | 无入口；接线须独立 ADR + 许可 + 迁移/回滚（ADR-G0-07 L53） | 未执行 | ADR-G0-07 L53；ADR-MAP-11 L77-79/L214 |
| ACIS-REG-019 | NODS 研究仓 | `unknown`（定义待 Owner/N1/Legal 提供） | `unknown`（见 LGL-003） | `unknown` | `unknown`（候选状态 `prohibited-until-legal`，见 LGL-003） | release/packaging 硬拒绝规则**未实现**（LGL-003 §4） | 未执行 | registry L8661-8683；MODULE-TECHNICAL-ROUTES L75 |
| ACIS-REG-020 | libslvs（GPL-3.0-only） | 求解器（非 ACIS）；native 插件 `slvs.node` | MS 产物 `slvs.node`；backend 同步/隔离 worker 路径 | `slvs.node`（公开产物名） | 纯云 SaaS 之外 `blocked-license`；纯云姿态为 X-08 登记例外（工程政策，非许可结论） | X-08 政策：on-prem/客户端禁止打包；无自动 artifact 扫描（LGL-004/LGL-006） | 未执行；r1a 公开 Pre-release 含 `slvs.node`（事实登记，见 LGL-004 §5） | EXCEPTIONS X-08 L17；DEVELOPMENT-RULES P0-09 L99-105；ADR-SOLVERCORE D-SC-05 L123-136；ADR-G0-19 D-E L64-69 |
| ACIS-REG-021 | PlaneGCS | 求解器（非 ACIS） | 未集成 | `unknown` | `do-not-wire`（候选/未集成） | 未集成；后端替换须走 SolverCore 独立 ADR（ADR-FT-07 L38/L69） | 未执行 | ADR-SOLVERCORE D-SC-04 L111；ADR-FT-07 L69 |
| ACIS-REG-022 | OndselSolver | 求解器（非 ACIS） | 仅 test prototype | `unknown` | `do-not-wire`（候选/未集成） | 未集成（ADR-FT-07 L15/L69） | 未执行 | ADR-SOLVERCORE D-SC-04 L113/L120 |
| ACIS-REG-023 | Ansatz（Wasm/JS） | 求解器（非 ACIS） | 候选/观察，未接线 | `unknown` | `do-not-wire`（Wasm 分发形态属 Legal 问题） | 未接线；分发形态未定（D-SC-05 L134-135） | 未执行 | ADR-SOLVERCORE D-SC-04 L114；D-SC-05 L134-135 |
| ACIS-REG-024 | SolveSpace | 求解器（非 ACIS） | 3D 仅原型参考；2D 与 libslvs 同源路径 | `unknown` | 非纯云 `blocked-license`；仅原型参考 | 与 ACIS-REG-020 同一 GPL 门（X-08） | 未执行 | ADR-SOLVERCORE L30-35/L112 |

### 2.2 Legal 与复核表

| 条目ID | Legal 状态 | Legal 证据编号（受控区，不抄内容） | Owner（角色） | 复核/失效 | 备注 |
|---|---|---|---|---|---|
| ACIS-REG-001..010 | `not-confirmed` | 未分配 | A0（登记）/N1（技术事实） | 每季度复核；任一 ACIS/native/发布变更即时复核 | 授权范围仅有工程口径；无 Legal 文书 |
| ACIS-REG-011（ThickenSheet） | `not-confirmed` | 未分配 | A0/N1 | 同上 | `blocked-license` 不因工程 fail-closed 而关闭；X-07 仍 open |
| ACIS-REG-012/013（InterOp/STEP/IGES/Parasolid/healing） | `not-confirmed` | 未分配 | A0 | 同上 | 书面结论须覆盖许可范围/再分发/通知/出口/部署形态（ADR-G0-07 L53） |
| ACIS-REG-014（局部修复） | `not-confirmed` | 未分配 | A0/N1 | 同上 | 白名单为空；候选可用 ≠ 已接线（ADR-MAP-10 L155） |
| ACIS-REG-015/016/017/018（DWG/翻译器/OCCT/TrueForm） | `not-confirmed` | 未分配 | A0 | 同上 | 各自独立 ADR/采购/Legal |
| ACIS-REG-019（NODS） | `not-confirmed` | 未分配 | A0 | 同上 | 定义/清单待提供，不得自拟（LGL-003） |
| ACIS-REG-020..024（求解器分发形态） | `not-confirmed` | 未分配 | A0 | 同上 | GPL/LGPL 姿态见 LGL-004；D10 不是许可结论 |

---

## 3. 状态枚举与规则

### 3.1 工程处置枚举（本 Register 局部词表）

| 枚举 | 含义 | 允许的工程动作 |
|---|---|---|
| `use-authorized-base` | 在 Modeler+Polyhedra 工程口径内、已有使用记录的类别 | 维持现有使用；**不等于**全部变体已授权/已验证 |
| `use-licensed-local-repair` | 只由经许可原语组合构成、逐案白名单批准的局部修复 | 仅白名单 recipe；当前为空 |
| `do-not-wire` | 授权范围内但未批准暴露，或仅候选/原型 | 不接线；不得有假入口 |
| `blocked-license` | 许可未授权或未获书面结论 | native/服务入口 fail-closed；不排产、不接线、不承诺 |
| `blocked-kernel` | 内核能力不足（非许可） | face/edge 受限路径按稳定码拒绝 |
| `excluded-import` | 明确排除的导入/修复路径 | 不接 ACIS InterOp；无入口 |
| `not-implemented` | 尚未实现（含长期战略） | 不得宣称可用 |
| `unknown` | 公开树信息不足 | 按最保守处理：不接线、不进入承诺 |

> 工程处置**不得**用于推导 Legal 状态，也不得替代 Legal 结论。

### 3.2 Legal 状态枚举

`not-requested` / `requested` / `pending` / `written-allowed` / `written-conditional` / `written-denied` / `not-confirmed`。

- 规则：**无书面文件一律 `not-confirmed`**；工程状态不得映射为 `written-*`。
- 当前全部条目为 `not-confirmed`（明确未确认：未取得任何书面许可/拒绝文书）。

### 3.3 关系规则

1. Legal 未确认时，工程处置仍按最保守执行（`blocked-license`/`do-not-wire`），不得因“原生可运行”“文档计划”“供应商口头声明”放宽（ADR-G0-07 L35/L161）。
2. `written-allowed`/`written-conditional` 只在收到可引用书面文件后由 A0 登记证据编号，并同批更新门禁、负向测试与发布门。
3. 任何 Legal 结论收紧，立即停止相关分发/能力暴露（ADR-G0-19 §5.2）。

### 3.4 证据编号规则

- 编号格式：`LEGAL-EVID-<条目ID>-<NN>`；只登记编号、状态与适用范围，**不抄写内容**；全文留在受控 Legal 证据区。
- 当前：全部 `未分配`。

---

## 4. 覆盖条目说明（按族）

### 4.1 Modeler + Polyhedra 基础（ACIS-REG-001..010）

- 处置：`use-authorized-base`（受限）与 `do-not-wire`（待暴露）并存；`blocked-kernel` 仅 DeleteFaces。
- 门禁：native addon 运行时握手（interfaceVersion 2 / 39 ops，exact-match）；core/editor 能力门；未证变体按 ADR-MAP-10 默认 fail-closed。
- 注意：X-07 残余（进程内 `_nativeDb`/`IModelNative.platform` 旁路、handler mutation/TOCTOU、binary `geometryStream` deserialize、`IModelElementCloneContext.cloneElement`、raw SQL/ECSQL/changeset apply、`BRepData` tag 降级、Linux addon、发布产物/真栈负例/托管 CI）**仍 open**；本 Register 不关闭、也不代替 X-07。

### 4.2 ThickenSheet（ACIS-REG-011）

- 处置：`blocked-license`；core op6/op16、editor `thickenSheets` 三处暴露面均有稳定 `blocked-license`。
- 现状：public core/editor/web 已 fail-closed；native 运行时握手已实现；**整体未关闭**（X-07 open；负向 ctest/发布产物真栈未执行）（ADR-G0-07 L9-17/L156）。

### 4.3 3D InterOp / STEP / IGES / Parasolid（ACIS-REG-012/013）

- 处置：`blocked-license`；`opImportForeign` 为 blocked 能力；无文件 I/O、无翻译器、无作业面。
- 门禁：无产品入口 + 能力账本 `blocked-license`；ImportExportJob 未实现，因此“blocked 格式不得进入作业队列”尚无可执行作业面（ADR-G0-07 L158）。

### 4.4 healing / 通用 import repair（ACIS-REG-013/014）

- 通用 healing：`blocked-license`；“任何 ACIS healing/STEP/InterOp 接线都禁止”（ADR-MAP-10 L153）。
- 局部修复：`use-licensed-local-repair`，白名单**当前为空**，S-K3/S-K4 not-run；未入白名单一律 fail-closed。

### 4.5 DWG/DWT（ACIS-REG-015）

- 处置：`blocked-license`；需 ODA/RealDWG 或等效供应商协议与再分发批准；工程图域独立 ADR/许可裁决，不属于 ADR-G0-07 近期范围（ADR-G0-07 L45；S4E-WORK-BREAKDOWN L13/L30）。

### 4.6 第三方翻译器与 TrueForm IO（ACIS-REG-016/017/018）

- HOOPS Exchange / CAD Exchanger：`blocked-license`，与 ACIS InterOp 并行可逆评估，未预选厂商（ADR-MAP-11 L72-73/L212）。
- OCCT：仅 fallback；`do-not-wire`；本 Register 不断言其许可兼容性（ADR-MAP-11 L74-76/L282）。
- TrueForm IO / 自研 STEP reader：`not-implemented`；长期战略；接线须独立 ADR + 许可 + 迁移/回滚（ADR-G0-07 L53）。

### 4.7 NODS（ACIS-REG-019）

- 处置：`unknown`；候选状态 `prohibited-until-legal`；release/packaging 硬拒绝规则未实现。详见 `A0-LGL-003-NODS-DISPOSITION-AND-RELEASE-REJECT-2026-12-14.md`。

### 4.8 求解器分发形态相关（ACIS-REG-020..024）

- libslvs/SolveSpace：GPL-3.0-only；仅纯云 SaaS 姿态（X-08 登记例外）；on-prem/客户端 `blocked-license`。
- PlaneGCS/OndselSolver/Ansatz：候选/未集成/观察；`do-not-wire`。
- 以上均为分发形态问题，见 `A0-LGL-004-GPL-ONPREM-POSTURE-2026-12-14.md`；D10 是路线/排期姿态，不是许可结论（ADR-SOLVERCORE L42-44）。

### 4.9 与 X-07 的关系

本 Register 只登记许可/模块处置；X-07 例外与残余（运行时握手覆盖面、进程内旁路等）独立管理，**未关闭**。不得以本 Register 的存在宣称 X-07 关闭或 native 入口全部可控。

---

## 5. 变更与版本化规则

1. **版本**：当前 `v0.1`。条目只增不删；退役条目保留并注明“已退役”+日期/原因（历史可查）。
2. **触发升版**：
   - 新增能力家族/暴露面/公开符号/opcode → 同 PR 增加条目并升 minor；
   - 任一 Legal 书面结论登记 → 更新 Legal 状态、证据编号、门禁与负向测试，升 minor 并记录适用范围；
   - 门禁位置/稳定错误码变化 → 升 minor；
   - 词汇表（§3.1/§3.2）变化 → 升 major。
3. **禁止**：静默删除条目；把工程处置改写成 `written-*` 而无书面文件；把 `unknown` 填成猜测值。
4. **发布关系**：本 Register 不是发布门证据；发布仍受 ADR-G0-19 D-H stop-ship 与 LGL-006 合规门约束（当前 Legal 未签、release 仍 blocked）。

| 版本 | 日期 | 变更摘要 |
|---|---|---|
| v0.1 | 2026-12-14 | 初始登记（X-005 + LGL-001）；24 个条目；全部 Legal `not-confirmed`；无 E1 证据 |

---

## 6. 不宣称清单

- 不宣称任何 ACIS 能力已获授权、已合规、可对外分发或已通过 Legal 确认。
- 不宣称 ThickenSheet/STEP/IGES/Parasolid/healing/InterOp 已授权或可用。
- 不宣称 `use-authorized-base` 等于全部变体已验证，或等于接口/能力 `supported/full`。
- 不宣称 fail-closed 已全关闭、X-07 已关闭、负向 ctest 已执行。
- 不宣称 NODS 已处置、已定义或可作候选。
- 不宣称 libslvs/GPL 已合规、on-prem 可用或 D10 是许可结论。
- 不宣称本 Register 是 SBOM、发布证据、接口冻结或 ARB/CCB 批准。

---

## 7. 关联任务与验收对照

### X-005（ACIS 许可/模块处置/License Gap；registry L6765-6787）

| 验收点（registry L6776） | 本文对应 |
|---|---|
| 许可矩阵 | §1 授权基础 + §2 Register 主表 |
| 逐 API 处置 | §2.1 逐条目（24 条）；未知写 `unknown` |
| `blocked-license` fail-closed | §2.1 门禁列 + §4.2/§4.3/§4.4 |
| Legal 书面或明确未确认 | 全部 `not-confirmed`（§2.2；§3.2） |
| notes：仅 Modeler+Polyhedra；未授权不接线/不进 conformance；不是法律意见 | §0（:19）/§1.1/§1.4/§6 |

### LGL-001（ACIS License/Module Disposition Register；registry L8613-8635）

| 验收点（registry L8624） | 本文对应 |
|---|---|
| 每 API 家族/符号有处置与依据 | §2.1 + §2.2（逐条来源文档列） |
| 供应商/Legal 书面确认或明确未确认 | §2.2 全部 `not-confirmed`（明确未确认） |
| Register 版本化 | §5（v0.1 + 升版规则 + 变更表） |
| 不把工程分类当授权 | §1.4 + §3.3 |
| notes：Legal 未闭合/仅文档；不是法律意见 | 页首状态 + §6 |
