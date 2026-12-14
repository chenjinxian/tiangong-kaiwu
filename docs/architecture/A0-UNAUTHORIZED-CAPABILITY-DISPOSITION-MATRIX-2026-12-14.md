# A0 未授权能力逐项处置矩阵（LGL-002）

> **状态：A0 工程侧处置（E0）；Legal 未确认；非授权 / 非法律意见。** 结论版本 **v0.1**（2026-12-14）。
> 本文件是工程侧处置记录，**不是**法律意见、**不是**授权、**不是**合规结论、**不是**发布证据、**不是**接口冻结。
> 日期：2026-12-14
> 槽位：A0
> 关联 taskId：**LGL-002**（未授权能力逐项书面处置）
> registry 状态：`listed-blocked`（Legal 未闭合；未开始）
> 证据等级：E0（治理工件）；未运行测试/构建/发布；未执行项逐项标注。
> 缩略引用：`registry` = `docs/superpowers/specs/phase1-task-registry.json`；`S4E-WORK-BREAKDOWN` = `docs/architecture/S4E-WORK-BREAKDOWN-2026-12-13.md`；`MODULE-TECHNICAL-ROUTES` = `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md`；`ADR-*` = `docs/architecture/` 下同名 ADR 文件。

---

## 1. 范围与结论规则

### 1.1 范围

本矩阵覆盖公开树已识别的**许可未授权/未闭合能力**，逐项给出工程侧书面处置：ACIS 未授权模块（InterOp/STEP/IGES/Parasolid/healing）、ThickenSheet、DWG/DWT、第三方翻译器与 fallback、NODS、GPL/LGPL 求解器分发形态、字体/文本、DXF 导出与工程图域。能力来源见 `A0-ACIS-LICENSE-MODULE-DISPOSITION-REGISTER-2026-12-14.md`（下称 Register）。

不覆盖：`blocked-kernel`（如 DeleteFaces 通式补洞）——那是内核能力问题，不是许可问题（ADR-MAP-10 L79/L128-129）；本矩阵不把两者混同。

### 1.2 结论取值（仅三种）

| 结论 | 含义 |
|---|---|
| 允许 | 有可引用书面许可且门禁/证据齐备——**当前无一项满足** |
| 拒绝 | 未获书面结论或明确未授权——**当前全部条目** |
| 条件允许（书面） | 仅在具体书面结论与逐案白名单/ADR 同时存在时成立——**当前无一项成立** |

规则（逐字执行）：

1. 未关闭项**继续 `blocked-license`**，并保持 native/服务入口 fail-closed；不得因“原生可运行”而产品化（ADR-G0-07 L35/L65-68）。
2. **不接线**：不得排期实现、不得开放假入口、不得只靠 UI 隐藏（ADR-G0-07 L47-54）。
3. **不进 conformance**：未授权能力不进入 conformance corpus，不得以 conformance PASS 暗示可用（ADR-G0-07 L51-52；ADR-MAP-10 §5.6 L162-163）。
4. 结论**版本化**：见 §4；任何结论变化必须伴随书面依据、门禁、负向测试与发布门同步更新。
5. Legal 状态一律以书面文件为准；无书面一律 `not-confirmed`（不得由工程处置推导）。

---

## 2. 逐项处置矩阵

> 表中“是否接线”“是否进 conformance”两列均为**当前状态**：全部 `否`（唯一事实例外：libslvs 纯云 SaaS 行为 X-08 既有集成、非本矩阵新增接线，见第 2 节对应行；其结论仍是“拒绝作为许可结论”）。门禁列区分“已有可执行门”与“尚无入口/尚无自动门（待实现）”；不得把“没有入口”写成“已有门禁”。

| 能力 | 请求形态 | 结论 | 依据 | fail-closed 门与稳定码 | 是否接线（当前） | 是否进 conformance（当前） | 结论版本 | Legal 状态 |
|---|---|---|---|---|---|---|---|---|
| ThickenSheet（加厚） | core `createBRepGeometry` op6 / `elementGeometryCacheOperation` op16；editor `thickenSheets` IPC；FeatureOp/直改上层调用 | **拒绝**（未获书面结论） | KERNEL-BOUNDARIES L39-40；ADR-G0-07 L32/L47-54；ADR-MAP-10 L75 | 已有门：core op6/op16 → `blocked-license`；editor `EDIT_IPC_METHOD_POLICY` → `blocked-license`；native 前运行时握手失败 → `blocked-unknown-capability` 零 native op | 否 | 否 | v0.1 | `not-confirmed` |
| STEP AP203/AP214 导入 | 上传文件 → ImportExportJob → `opImportForeign` | **拒绝** | ADR-G0-07 L25-29/L47-54；ADR-MAP-10 L91；ADR-MAP-11 L54 | 无产品入口（无文件 I/O、无翻译器）；作业面未实现；无自动作业门可执行（ADR-G0-07 L158） | 否 | 否 | v0.1 | `not-confirmed` |
| STEP 导出 | pin 的 valid output revision → 作业面 → CAS | **拒绝** | ADR-MAP-11 L54/L269；ADR-G0-07 L47-54 | 无入口；无导出实现；无自动门 | 否 | 否 | v0.1 | `not-confirmed` |
| IGES 导入 | 上传文件 → 作业面 | **拒绝** | ADR-MAP-11 L61；ADR-G0-07 L49-54 | 无入口（无文件 I/O） | 否 | 否 | v0.1 | `not-confirmed` |
| Parasolid XT 导入 | 上传文件 → 作业面 | **拒绝** | ADR-MAP-11 L60；ADR-G0-07 L49-54 | 无入口；许可与实现均未关闭 | 否 | 否 | v0.1 | `not-confirmed` |
| ACIS 3D InterOp 文件翻译 | native 内部翻译调用 | **拒绝** | ADR-G0-07 L31/L49-54；ADR-MAP-10 L91/L153 | 未接线；无公开入口；native 入口由运行时握手兜底（未知能力 → `blocked-unknown-capability`） | 否 | 否 | v0.1 | `not-confirmed` |
| 通用 healing / import repair | 任一面删除/替换/导入修复需求转 healing | **拒绝** | ADR-MAP-10 L92/L153/L258；KERNEL-BOUNDARIES L41 | 无独立 heal op/入口；需求不得成为接线理由 | 否 | 否 | v0.1 | `not-confirmed` |
| licensed 局部修复 recipe | 组合 offset/extend/intersect/imprint/sew/cover 的逐案 recipe | **拒绝**（白名单为空；条件允许仅限未来书面批准的具名 recipe） | ADR-MAP-10 L150-163/L259 | 未入白名单一律 fail-closed；无 recipe 进入 conformance | 否 | 否 | v0.1 | `not-confirmed` |
| DWG/DWT | 二进制图纸/模板导入导出；ODA/RealDWG 或等效 SDK | **拒绝** | ADR-G0-07 L28/L45；S4E-WORK-BREAKDOWN L13/L30 | 无入口；需供应商协议与再分发批准 | 否 | 否 | v0.1 | `not-confirmed` |
| HOOPS Exchange / CAD Exchanger 类 | 商业 SDK 翻译服务 | **拒绝**（评估可逆、接线禁止） | ADR-MAP-11 L72-73/L82-83/L212 | 未接线；Legal 批准前不得排期实现/接线/假入口 | 否 | 否 | v0.1 | `not-confirmed` |
| OCCT fallback | 独立翻译服务 | **拒绝**（仅商业路线均失败后的 fallback） | ADR-MAP-11 L74-76/L213/L282 | 未接线；许可兼容性未断言 | 否 | 否 | v0.1 | `not-confirmed` |
| TrueForm IO / 自研 STEP reader | 自研 IO/parser | **拒绝**（当前不接线；仅可逆评估/契约设计） | ADR-G0-07 L53；ADR-MAP-11 L77-79/L82-83 | 无入口；接线须独立 ADR + 许可 + 迁移/回滚 | 否 | 否 | v0.1 | `not-confirmed` |
| NODS 研究仓 | `unknown`（定义/范围未提供） | **拒绝**（候选状态 `prohibited-until-legal`） | registry L8661-8683；MODULE-TECHNICAL-ROUTES L75；LGL-003 | 无自动规则（LGL-003 §4 登记为待实现）；release/packaging 硬拒绝未接线 | 否 | 否 | v0.1 | `not-confirmed` |
| libslvs on-prem/客户端打包 | 将 `slvs.node` 放入客户侧/on-prem 产物 | **拒绝** | EXCEPTIONS X-08 L17；DEVELOPMENT-RULES P0-09 L103；ADR-SOLVERCORE D-SC-05 L123-136 | 政策红线：禁止打包；无自动 artifact 扫描（LGL-004/LGL-006） | 否（客户侧产物） | 否 | v0.1 | `not-confirmed` |
| libslvs 纯云 SaaS（X-08 例外姿态） | 服务端云内求解 | **拒绝作为许可结论**（仅 X-08 登记例外姿态；正式 release/on-prem 前仍需 Legal/Release 复核） | EXCEPTIONS X-08 L17；ADR-SOLVERCORE D-SC-05 L129-136；D10 L42-44 | 无许可门（姿态而非结论）；D10 不豁免 P0-09 | 既有集成（非本矩阵新增；既有事实，不构成本矩阵批准或新接线） | 否 | v0.1 | `not-confirmed` |
| Ansatz（Wasm/JS）分发 | Wasm 产物随产品/客户端分发 | **拒绝**（分发形态未定） | ADR-SOLVERCORE D-SC-04 L114；D-SC-05 L134-135 | 无入口；Wasm 是否构成分发属 Legal 问题 | 否 | 否 | v0.1 | `not-confirmed` |
| 字体/文本 provider | 字体解析/字形 provider/文本工具 | **拒绝** | S4E-WORK-BREAKDOWN L14/L29 | 无 provider/入口；需字体许可登记、ADR、provider 选择 | 否 | 否 | v0.1 | `not-confirmed` |
| DXF 导出 | pin 有效输出 → DXF writer | **拒绝**（许可/范围未闭合） | S4E-WORK-BREAKDOWN L12；ADR-MAP-11 L56 | 无导出实现/入口；DXF 导入切片不等于导出可用 | 否 | 否 | v0.1 | `not-confirmed` |
| 工程图 DXF/DWG/DWT/PDF | Drawing 域导出/交换 | **拒绝**（独立域，未裁决） | ADR-G0-07 L45；S4E-WORK-BREAKDOWN L16 | 不属于本域；独立 ADR/许可 | 否 | 否 | v0.1 | `not-confirmed` |

---

## 3. 未关闭项继续 blocked-license 的执行规则

1. 能力账本与 registry 状态保持 `blocked-license`/`listed-blocked`；不得写 `supported`/`full`/`covered`。
2. 门禁必须在 **native/服务入口**执行，不能只隐藏 UI（ADR-G0-07 L65）；当前已有入口严格按 Register §2.1 门禁列执行。
3. 负向测试属于发布门证据；未执行即写“未执行”，不得以局部 smoke 宣称通过（ADR-G0-07 §2.4 L66）。
4. 任何“条件允许（书面）”必须同时满足：
   - 可引用书面结论（证据编号，受控区）；
   - 独立 ADR/CCB（按需）与逐案白名单；
   - native/服务入口门 + 负向测试 + 发布门证据；
   - 回滚方案（恢复 `blocked-license` 不依赖默认开关）。
5. 违反上述任一条件即视为回退：立即恢复 fail-closed，登记事件与影响范围。

---

## 4. 结论版本化与复审

- 版本：`v0.1`（2026-12-14）。逐行结论与门禁同属版本内容；行级变更须更新总版本并在变更表登记。
- 升版触发：
  1. 任一 Legal 书面结论（`written-allowed/conditional/denied`）登记；
  2. 新能力/新暴露面/稳定错误码变化；
  3. 发布等级变化（预览→工业/生产）；
  4. 分发形态变化（云/on-prem/客户端）；
  5. 新增或撤回翻译器/供应商；
  6. 例外到期或收紧。
- 复审记录模板（当前**空/未执行**）：`日期 | 触发 | 变更条目 | 依据（书面编号） | 门禁/负向测试 | owner 角色 | 结论`。

| 版本 | 日期 | 变更摘要 |
|---|---|---|
| v0.1 | 2026-12-14 | 初始矩阵；19 类能力全部“拒绝（未获书面结论）”（其中 libslvs 纯云 SaaS 行为既有集成事实、非本矩阵新增接线）；无书面 Legal 证据；无新接线/无 conformance |

---

## 5. 不宣称清单

- 不宣称任何列内能力已获授权、已合规、已可用或可对外承诺。
- 不宣称“没有入口”等于“已有合规门禁”；自动扫描/作业门/发布门尚未实现的部分已如实标注。
- 不宣称本矩阵是法律意见、SBOM、发布证据或接口冻结。
- 不宣称 NODS 已处置或其定义已知。
- 不宣称 GPL/LGPL 已合规、on-prem 可用、D10 是许可结论。

---

## 6. 关联任务与验收对照（LGL-002；registry L8637-8659）

| 验收点（registry L8648） | 本文对应 |
|---|---|
| 每项允许/拒绝/条件书面结论 | §2 逐行“结论”列（全部“拒绝”）；三种取值定义见 §1.2 |
| 未关闭继续 blocked-license fail-closed | §1.2 规则 1、§3 |
| 不接线/不进 conformance | §2 两列（全部“否”）+ §1.2 规则 2/3 |
| 结论版本化 | §4（v0.1 + 升版触发 + 变更表） |
| notes：Legal 未闭合；未开始 | 页首状态；§2 Legal 列全部 `not-confirmed` |
