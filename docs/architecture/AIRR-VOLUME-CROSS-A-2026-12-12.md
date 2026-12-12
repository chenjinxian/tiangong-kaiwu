# AIRR 卷 — Cross-A：X registry 4 + 非 registry 8

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **文档类型：完整 AIRR 草案卷（Draft / Proposed），不是 AIRR-lite 目录、不是批准、不是实现、不是证据。**
>
> **状态（2026-12-12）**：**Draft / Proposed。未批准、未冻结、未实现、未运行测试/构建/StandaloneDb/真栈、未 commit/push、未发布。**
> 本卷获 Owner 文档/方向批准（2026-12-12 第二轮）；不是 CCB/ARB/逐项 AIRR 批准，不是接口冻结，不是开工授权，不是验收/发布证据，
> 不改变任何产品默认、版本、Gate、Stage 或 Release。每项开工前仍必须按
> `docs/DEVELOPMENT-RULES.md` P0-04 与 `docs/architecture/AIRR-TEMPLATE.md` 完成独立评审与批准；
> 新契约/schema/native/渲染/求解器/迁移另行 ADR。
>
> **计数（精确）**：**12 项 = X registry 4 + C-C0 非 registry 8**。
> - X registry 4：`PartStudio/variable`、`PartStudio/query_variable`、`PartStudio/tag`、`PartStudio/variable_table`。
> - C-C0 非 registry 8：`EDIT-FEATURE`、`EDIT-BODY`、`VIEW-STATE`、`SELECT-MEASURE`、`CONFIG-PS`、`CONFIG-ASM`、`MATERIAL-APPEARANCE`、`RENDER-ITWIN`。
> - **NO-FINE-TASK：1**（`PartStudio/tag`；无专属 WBS 细任务，见 §0.4、§3.3）。
> - 仅共享父任务、无专属细任务：**6**（`PartStudio/variable_table`、`EDIT-BODY`、`VIEW-STATE`、`SELECT-MEASURE`、`CONFIG-ASM`、`RENDER-ITWIN`）；不计入 NO-FINE-TASK，但必须在 WBS/P-15 细化。
> - 有明确细任务映射：**5**（`PartStudio/variable`、`PartStudio/query_variable`、`EDIT-FEATURE`、`CONFIG-PS`、`MATERIAL-APPEARANCE`）。
> - **FT-READ / FT-EDIT 不在本卷**：二者已有专门 detailed AIRR（`docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`）；本卷不重复、不接管、不以本卷验收其完成。
>
> **Gate 基线（固定，本卷不改变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；
> v1 仍是产品默认写路径；shared `LubanFeatureRpcInterface.interfaceVersion` 工作树 1.92.0
> 仍为 Proposed/未签（CCB-20261211-003 与 `INTERFACE-FREEZE-MATRIX` 存在状态冲突，保守视为未冻结）；
> registry 126 行仍 `unreconciled`（126/122/153 和解未完成）；R2 应用层版本门未实现。
>
> **D12 / D14（本卷采用 `docs/superpowers/specs/2026-12-11-project-replan-design.md` 的 Owner 决策编号）**：
> - **D12**：Render 实现路径 = **iTwin WebGL**；不做离线渲染、DanQing、自定义 PBR 管线或第二渲染平台；材质/PBR 仅在 iTwin 能力内；未来若离线渲染另立 ADR。
> - **D14**：Assembly Standard Content（Onshape 标准件 + 企业/个人自定义库）**排除本期**；不提供标准件库/插入入口；`PartStudio/tag` 的 `customStandardContent` 变体不构成 D14 授权。
> - **编号消歧**：`MAP-AG0-DECISION-PACKET-2026-12.md` 早期 D12/D14 指“特征广度冻结/参数 Query 单位一等”，与当前 D11–D14 不同；本卷只使用上述 replan 口径，避免混用。
>
> **公共仓边界**：只使用仓库相对路径与公开/脱敏事实；不写私有源码、私有绝对路径、密钥、native 构建证据或客户数据。

---

## 0. 卷首：索引、计数、任务粒度与基线

### 0.1 来源与读取口径

| 来源 | 用途 | 口径 |
|---|---|---|
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | 12 项的 scope、contract/kernel/backend/ui/solver 槽位、验收摘要 | C0 JSON 生成 2026-12-11T16:19:23.126Z；147 行 = 126 registry + 21 非 registry；`covered` 只是计划覆盖 |
| `docs/parity/part-studio-interface-registry.json` | 4 个 X 行的 `interfaceId`/`targetDto`/`variant`/`paramsVersion`/`definitionVersion`/`contractHash` | `registryVersion 0.1.0`；126 行；`reconciliation.status="unreconciled"` |
| `docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md` | Cross 目录、任务映射、D12/D14 边界、NO-FINE-TASK 说明 | 2026-12-12 审计后口径；catalog，不是完整 AIRR |
| `docs/architecture/AIRR-TEMPLATE.md` | AIRR 字段模板 | 本卷按其章节组织，但以“逐项紧凑字段”呈现 |
| `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md` | X-001..X-010、版本域、冻结点、兼容方向 | Proposed |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、FeatureOp/evaluator/事务 | Proposed |
| `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md` | 编辑/body/view/select/config/in-context | Proposed |
| `docs/superpowers/specs/2026-12-11-p08-b-material-plan.md` | 材质/外观/iTwin WebGL | Proposed |
| `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md` | C-020..C-070 UI 槽位与真栈证据矩阵 | Proposed |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4、独立 runner、证据 schema | Proposed |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C/Q 细任务归属与证据级 | Proposed；任务 ID 以 WBS 附录 B 与 P-15 为准 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B、任务语义、波次 | Proposed；B/C/N/NS/Q 任务 ID 唯一权威 |
| `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md` | 参数/单位/表达式/变量/查询变量/公差 | Owner approved 契约草案；验收 not-run |
| `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md` | Query/Selection 代数、Query Variable、dirty closure | Owner approved 契约草案；验收 not-run |
| `docs/architecture/ADR-MAP-13-config-definitions-DRAFT.md` | ConfigDefinition/Instance/ConfigContext | Owner approved 契约草案；验收 not-run |
| `docs/architecture/ADR-MAP-14-part-metadata-drawing-and-visualization-DRAFT.md` | PartId/材料引用/外观分离/artifact 显示 | Owner approved 契约草案；验收 not-run |
| `docs/architecture/ADR-MAP-17-query-resolve-rpc-2026-12-07.md` | 只读 `resolveQuerySpec` RPC | 实现级 ADR；默认 off/未产品化 |
| `docs/architecture/ADR-MAP-18-query-persistence-and-schema-2026-12-07.md` | Query 持久化/schema/迁移 | 实现级 ADR；默认 off |
| `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md` | FT-READ/FT-EDIT detailed AIRR（本卷不重复） | 2026-12-12 Owner Approved / 未实现；CCB/ARB 与证据仍待 |

**计数与执行状态**

| 项 | 值 | 说明 |
|---|---:|---|
| 条目总数 | **12** | 本卷逐项覆盖 |
| X registry | **4** | 4 个真实 registry `interfaceId`；行内容未和解 |
| C-C0 非 registry | **8** | EDIT 4 + CONFIG 2 + RENDER 2 |
| **NO-FINE-TASK** | **1** | `PartStudio/tag`；无专属 WBS 细任务 |
| 仅共享父任务 | **6** | variable_table/EDIT-BODY/VIEW-STATE/SELECT-MEASURE/CONFIG-ASM/RENDER-ITWIN |
| 未运行 | **0** | 未运行测试/构建/StandaloneDb/真栈/发布 |
| 产品代码改动 | **0** | 只新增本文件 |
| commit/push | **0** | 未提交、未推送 |

### 0.2 12 项索引

| # | ID | family/domain | 来源类型 | 任务状态 | 证据目标（未执行） |
|---:|---|---|---|---|---|
| 1 | `PartStudio/variable` | X/metadata | registry interfaceId | B-122 + C-045 | E0/E1 + E2 + E3 |
| 2 | `PartStudio/query_variable` | X/metadata | registry interfaceId | N-124 + B-123 + C-045 | E0/E1 + E1/E2 + E2 + E3 |
| 3 | `PartStudio/tag` | X/metadata | registry interfaceId | **NO-FINE-TASK** | 无专属任务，证据路径 TBD |
| 4 | `PartStudio/variable_table` | X/metadata | registry interfaceId | B-122 + C-045（共享父任务；专属交互 TBD） | E0/E1 + E2 + E3 |
| 5 | `EDIT-FEATURE` | EDIT/modeling-edit | C-C0 生成 ID | B-018 + C-028 | E0/E1 + E2 + E3 |
| 6 | `EDIT-BODY` | EDIT/modeling-edit | C-C0 生成 ID | B-018 + C-028（共享父任务） | E0/E1 + E2 + E3 |
| 7 | `VIEW-STATE` | EDIT/modeling-edit | C-C0 生成 ID | B-018（如持久化）+ C-028（共享父任务） | E3；E2 条件 |
| 8 | `SELECT-MEASURE` | EDIT/modeling-edit | C-C0 生成 ID | N-124 + B-018 + C-028（共享父任务） | E0/E1 + E1/E2 + E2 + E3 |
| 9 | `CONFIG-PS` | CONFIG/configuration | C-C0 生成 ID | B-020 + C-036 | E0/E1 + E2 + E3 |
| 10 | `CONFIG-ASM` | CONFIG/configuration | C-C0 生成 ID | B-020 + C-036（共享父任务） | E0/E1 + E2 + E3 |
| 11 | `MATERIAL-APPEARANCE` | RENDER/material | C-C0 生成 ID | B-019 + C-029 | E0/E1 + E2 + E2 artifact + E3 |
| 12 | `RENDER-ITWIN` | RENDER/render | C-C0 生成 ID | C-029（共享父任务；无 backend/kernel） | E2 artifact + E3 |

> `C-C0 covered` 只表示计划覆盖；`evidenceStatus=doc-explicit`/`planned` 只表示来源标注；
> 均不是 `supported`/`full`/已验收/已实现。C-C0 的 `fine` 列对多项为空；本卷的
> B/C/N 任务映射来自 WBS 附录 B 与 P-15，不声称 C-C0 已分配细任务。

### 0.3 状态/证据口径

| 项 | 口径 |
|---|---|
| AIRR 状态 | 12/12 均为 **Draft/Proposed 完整 AIRR 草案**；0 批准、0 实现、0 证据 |
| 能力状态 | 不得写 `supported`/`full`/`已实现`/`已验收`/`已发布`；如引用能力账本，仍 full=0 |
| 证据等级 | E0 单元/契约；E1 契约/组件/StandaloneDb；E2 真栈隔离；E3 端到端 UI/Agent；E4 工业/发布。E1 不能替代 E2/E3；jsdom/mock 不能替代 E2/E3 |
| 签收 | E2/E3 由 Q1 或独立 runner 执行/签收；实现 Owner 不自证；证据记录需 commit/bundle/native digest/compose/ports/logs/trace/redTestIds |
| 测试 | 本卷未运行任何测试/构建/StandaloneDb/真栈/发布；所有验收均为待验证条件 |
| 版本 | v1 仍是产品默认写路径；1.92 工作树 Proposed/未签；R2 应用层门未实现；不宣称冻结 |
| 与模板映射 | 每项“状态/范围、参考/验收”覆盖模板 §1；复用/跨仓/版本/性能见卷级 §2；参数/DTO、契约、身份/历史/ports、事务/undo、权限/审计覆盖模板 §2/§4/§5；测试证据见 §6；回滚/发布见 §7；评审见 §9 |

### 0.4 NO-FINE-TASK 与任务粒度

| 粒度 | 项 | 说明 |
|---|---|---|
| **NO-FINE-TASK（1）** | `PartStudio/tag` | C0 仅映射 B-C1（后端包）/C-C4（UI 包），**无专属 WBS 细任务**；不得用 B-122/C-045 冒充其完成；必须先在 WBS/P-15 归位并登记 Owner/依赖/证据路径 |
| 仅共享父任务（6） | `PartStudio/variable_table`、`EDIT-BODY`、`VIEW-STATE`、`SELECT-MEASURE`、`CONFIG-ASM`、`RENDER-ITWIN` | 有 B-122/B-018/B-020/C-028/C-036/C-029 等共享父任务，但无“本行专属”细任务或专属交互/范围未定；不计入 NO-FINE-TASK，但开工前必须细化，不得把共享父任务完成当成该行完成 |
| 有明确细任务映射（5） | `PartStudio/variable`、`PartStudio/query_variable`、`EDIT-FEATURE`、`CONFIG-PS`、`MATERIAL-APPEARANCE` | B-122/B-123/N-124/B-018/B-020/B-019 + C-045/C-028/C-036/C-029；仍不等于已执行 |

**共享任务边界（必须遵守）**

- `C-024`（历史树/特征树读取）与 `C-027`（树编辑 UI）属于 **FT-READ/FT-EDIT**；本卷的
  `EDIT-FEATURE`/`EDIT-BODY`/`VIEW-STATE`/`SELECT-MEASURE` 不把 C-024/C-027 计入自身完成。
  C-024 只作为 `EDIT-FEATURE` 的上下文依赖（C-028 依赖 C-024/C-040）；C-027 不在本卷。
- `B-124`（Composite part）/`B-125`（Derived）属于 **INCONTEXT**，不在本卷 12 项内；
  不把 B-124/B-125 派给 `variable_table` 或 `MATERIAL-APPEARANCE`。
- `B-020` 的 B-150 装配依赖只对 `CONFIG-ASM` 生效；不把 B-020 当作 CONFIG-PS 的装配能力。
- `C-029` 同时覆盖材质/外观与 iTwin WebGL 渲染/截图；`RENDER-ITWIN` 与
  `MATERIAL-APPEARANCE` 共享该 UI 任务但验收不同：前者验渲染/截图/无第二管线，
  后者验材质赋值/回读/无第二持久状态。

### 0.5 D12 / D14 / 排除边界

| 项 | 处置 | 本卷影响 |
|---|---|---|
| **D12：Render = iTwin WebGL** | **固定边界** | `MATERIAL-APPEARANCE`/`RENDER-ITWIN` 只经 iTwin WebGL；不做离线渲染、DanQing、自定义 PBR 管线、第二渲染平台；材质/PBR 仅在 iTwin 能力内 |
| **D14：Standard Content 排除** | **固定边界** | 不提供标准件库/插入入口；`PartStudio/tag` 的 `customStandardContent` 变体不授权 D14；`CONFIG-ASM`/BOM/装配中的标准件需求不得绕过 |
| `DRAWING` | deferred | 不在本卷；不宣称工程图/HLR/GD&T/图纸导出 |
| `FEATURESCRIPT` | excluded（D11 #6） | 不提供自定义特征入口/第二套建模 API |
| `PDM-RELEASE` | out-of-scope（D2） | 不宣称 PDM/Release；Hub 版本/checkpoint 不等于 PDM/Release |
| Simulation/运动学/动力学 | out-of-scope（D2） | 不提供仿真入口；`SELECT-MEASURE` 的测量不等于仿真；`CONFIG-ASM` 不触发 Mate 求解 |
| Flex PCB | excluded（D13） | 不在本卷 12 项内 |
| Standard Content | excluded（D14） | 不在本卷；Tag/BOM/装配均不得引入 |
| DanQing/离线渲染 | excluded（D12） | 不在本卷；不得作为“可选渲染路径” |

> **不得从排除项“借道”**：本卷任何一项都不得以“配置/材质/标签/测量”为名引入
> Standard Content、Simulation、Drawing、FeatureScript、Flex PCB、DanQing 或第二渲染平台。

### 0.6 固定 Gate / 版本基线（事实引用，不是本卷证据）

| 项 | 状态 |
|---|---|
| G0 | **NO-GO** |
| G1 | **formal 0/15** |
| G2 | **未冻结** |
| G3 | **未开始** |
| Stage 1 | **未启动** |
| W0 | **reviewed=5、accepted=0** |
| 能力账本 | **full=0** |
| 产品默认写路径 | **v1** |
| Release | **无 release** |
| shared 包 semver | **1.0.0** |
| `LubanFeatureRpcInterface.interfaceVersion` | **1.92.0**（工作树；CCB-20261211-003 Proposed/未签；与 freeze matrix 状态冲突，保守视为未冻结） |
| `LubanRpcInterface.interfaceVersion` | **1.1.0** |
| `LUBAN_IPC_INTERFACE_VERSION` | **1.1.0** |
| registry | **0.1.0；126 行；unreconciled；126/122/153 和解未完成** |
| R2 应用层版本门 | **未实现** |
| native PSBRep | **interfaceVersion 2 / 39 ops**；SolidKernel 116 导出（公开基线） |
| SolverCore | **不存在/未冻结**；NS-001..NS-012 未执行；本卷不涉及 SolverCore |

### 0.7 任务 ID 说明

- 本卷只使用 registry `interfaceId`、C-C0 生成 ID 与 WBS/P-15 已有任务 ID；
  **不新造 ID**。无专属任务的项标 **NO-FINE-TASK**，不虚构 B/C/N/NS ID。
- `B-122..B-125` 是 B-C5 的 Variables/Query variables/Composite/Derived 任务；
  本卷只使用 **B-122（Variables/expressions）** 与 **B-123（Query variables）**；
  B-124/B-125 属 INCONTEXT，不在本卷。
- `B-020`（配置/在上下文）、`B-019`（材质）、`B-018`（建模编辑）按 P-07/P-08/P-04 使用。
- `C-024`/`C-027` 属 FT-READ/FT-EDIT；本卷只把它们作为依赖/边界，不作为本卷任务完成依据。
- `C-028`（建模编辑 UI）、`C-029`（材质/外观/渲染 UI/viewer）、`C-036`（配置/在上下文 UI）、
  `C-045`（变量/表达式 UI）按 P-10/P-15 使用；共享父任务不等于专属验收。

---

## 1. 卷级共同不变量（12 项全部适用）

1. **单一写管道（P0-05）**：参数化建模只走 `LubanFeatureRpcInterface` FeatureOp；
   直改只走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；
   AI/Agent 复用同一 `toolId`/事务/审计；禁止第二套建模 API、第二套选择/撤销状态机。
2. **单一事实源（P0-06）**：iModel/BIS + `params` 是模型事实；变量/查询变量/配置/材质/
   视图状态只能作为类型化记录或投影，不写第二份“几何 stream”/“UI 树 JSON”/
   “第二外观状态”。派生显示数据只做投影。
3. **读面零写**：树/选择/测量/配置读取/材质读取/渲染读取不触发 rebuild/写事务、
   不分配 ID、不改 `revision`/`journalSeq`/undo/changeset/ACL。
4. **身份在写入时分配并持久化**：读时零合成；不得把 legacy `id`/`stableId`/数组下标/
   ECInstanceId/面积下标/显示顺序当 canonical 身份；`PartRef != BodyRef`。
5. **事务/undo（P0-10）**：每次用户/Agent 写入在标准事务内；一次用户动作恰好一个
   用户可见 undo 项；preview/commit 同一 validate→plan；失败零写、无半成功、无假成功
   no-op；undo/redo 覆盖整组，冷重建按序重放。
6. **AI/HITL**：AI 只能调用现有工具/FeatureOp/EditTools；破坏性/批量/迁移/
   不可逆操作必须预览→确认→提交 + 审计；HITL 不替代 ACL/undo。
7. **权限/审计**：Hub 是 PDP，MS/worker/storage 每个入口是 PEP；写租约/ACL 由服务端
   绑定；真实 actor 进入 changeset/journal/OpLog/audit；不得服务账号直通用户路径。
8. **许可 fail-closed（P0-09）**：ACIS 只允许 Modeler + Polyhedra；未授权/`blocked-license`
   能力只做 fail-closed/负例；不得接线、不得计入 supported/conformance；不引入未授权
   代码/资产/资料；材料库/标准件/格式/字体许可另行登记。
9. **D12 渲染边界**：只走 iTwin WebGL；不做离线渲染、DanQing、自定义 PBR 管线或
   第二渲染平台；截图/导出仅作为 iTwin 渲染结果（若本期启用，另行决策）。
10. **D14/排除边界**：不提供 Standard Content 标准件库/插入入口；不提供 Simulation/
    运动学入口；不做 Drawing 产品能力；不提供 FeatureScript 自定义特征；不引入 Flex PCB；
    不得以本卷任何一项“借道”上述排除项。
11. **版本/default off**：v1 仍是产品默认；任何新 DTO/schema/RPC/UI 必须版本化、
    默认 off、可回滚；不得把 1.92 工作树当已冻结；不得把 C0 `covered` 当 supported。
12. **证据纪律**：E0/E1 不能替代 E2/E3；jsdom/StandaloneDb/mock 不得单独宣称完成；
    E2/E3 由 Q1/独立 runner 执行并签收；红测试必须登记；不得伪造测试计数/真栈结果。

---

## 2. 卷级复用矩阵、跨仓影响与版本域（P0-03/P0-04）

### 2.0 关联项目能力清单（只读事实，不是本卷证据）

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径（公开基线） | 结论 |
|---|---|---|---|---|
| `itwinjs-core` | 模型/文档/事务/工具/视图/选择 | BIS/iModel、`DefinitionModel`+`PhysicalModel`、`BriefcaseTxns`、`EditTools`、`ViewState`、selection | `link:` 源码消费；构建顺序 shared→editor→viewer→web | **复用**；预期无 fork 变更；如改 fork 必须登记 `docs/ITWINJS_CORE_MODIFICATIONS.md` |
| `luban-cad/packages/editor` | 直改/工具生命周期 | 标准工具基类、`basicManipulationIpc`/`solidModelingIpc` | `lib/` 构建产物 | **复用**；不绕过工具生命周期/不自管状态 |
| `luban-cad/packages/viewer` | iTwin WebGL 视口/选择/显示 | iTwin WebGL、display style、selection | `dist/` 构建产物 | **复用**；D12 唯一渲染路径 |
| `luban-cad/packages/shared` | 契约/DTO/身份/历史/配置/Query | FeatureOp、identity、history、config、query、material 契约 | `dist/`；包 semver 1.0.0；`interfaceVersion 1.92.0`（Proposed/未签） | **扩展**；契约唯一；新 DTO/schema 版本化 + ADR/CCB |
| `luban-backend`/modeling-server | FeatureOp evaluator/编辑/配置/材质 | `LubanFeatureRpcImpl`、IPC handlers、`EditCommandAdmin` | :5401；产物模式/源码模式 | **扩展**；B-018/B-019/B-020/B-122/B-123；不改第二写管道 |
| `imodel-native` | 几何/Query/质量属性 | PSBRep `interfaceVersion 2 / 39 ops`；SolidKernel 116 导出；N-124 Query；N-125 候选 | 公开基线；exact-match 握手 | **扩展/评估**；N-124 已映射；N-125 未确认；新 op 需 ADR/签名/配对 |
| `imodelhub-services` | 文档/版本/checkpoint/ACL | 官方 iTwin REST + `docs/api-specs/*.json` | :5400；本地 Hub 未冻结 | **复用（只读）**；不新建并行 REST DTO |
| `webhook-agent` | 无本卷能力 | 验签/转发/对象存储 | :5402 | **不适用** |
| 官方 clients/BisSchemas | REST 客户端/schema | 官方 clients、BisSchemas | 与 Hub API 对齐 | **复用**；以官方规格为准 |
| DanQing | 独立图形引擎 | 未接入 | — | **不适用**（D12 排除） |
| SolverCore | 2D/3D 约束求解 | 不存在/未冻结 | NS-001..NS-012 | **不适用**（本卷 12 项均不涉及） |

> 上表版本只作为公开基线事实引用；不是本卷测试/验收证据。`covered`/`doc-explicit`/
> `planned` 不等于 `supported`。

### 2.1 复用决策矩阵（跨项）

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建理由/新建理由 | 许可 |
|---|---|---|---|---|---|
| 文档/模型/scope/事务 | iTwin.js / iModel / BIS / `DefinitionModel`+`PhysicalModel` / `BriefcaseTxns` | 高 | **复用** | 已有标准底座；禁止第二套模型库/事务 | iTwin |
| 参数化写 | v1 `LubanFeatureRpcInterface` FeatureOp；v2 信封 shared 契约 | 中 | **扩展** | v2 尚未产品化；不新建第二套写管道 | 自有 |
| 直接编辑 | `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc` | 高 | **复用** | 标准工具生命周期；不自管状态 | iTwin/editor |
| 选择 | iTwin selection + 现有选择 API | 中 | **复用+扩展** | 选择集/Query 需 QuerySpec 持久化；不建第二选择状态机 | 自有/iTwin |
| Query/过滤 | ADR-MAP-06 `QuerySpec`/`SelectionSpec`；`resolveQuerySpec` 只读 RPC | 中 | **扩展** | 已有代数草案；实现默认 off；不另造查询语言 | 自有 |
| Query 内核 | N-124 faces/edges/vertices/point-in-body/ray | 中 | **扩展** | 经授权内核 op；不直接进业务层 | ACIS/授权 |
| 质量属性/测量 | N-125（候选）/内核质量属性 | 低 | **待确认/评估** | C0 未直接映射；需 AIRR 确认；不得依赖渲染网格 | ACIS/授权 |
| 视图状态 | iTwin `ViewState`/display style | 高 | **复用** | session/per-user 显示；不写设计事实源 | iTwin |
| 材质/外观显示 | iTwin display style/appearance；`PartId` 为 owner 的 assignment | 中 | **扩展** | D12 只经 iTwin WebGL；不建第二外观状态 | iTwin/资产许可 |
| 材质引用 | ADR-MAP-14 `MaterialRef{libraryId,version,materialId}` | 中 | **扩展** | 材料不是自由字符串；库/资产许可独立 | 资产许可 |
| 配置 | ADR-MAP-13 `ConfigDefinition`/`ConfigurationInstance`/`ConfigContext` | 中 | **扩展** | 契约草案 Owner approved、验收 not-run；不建 per-config 树 | 自有 |
| 变量/表达式 | ADR-MAP-04 `ParamValue`/`ExprWithUnits`/`VariableDto` | 中 | **扩展** | 已有契约草案；不 `eval`/`new Function`；不静默回退 0 | 自有 |
| 标签/元数据 | BIS 元数据/PartProperties/持久引用 | 低 | **扩展/新建 schema** | Tag schema 未定义；不得建第二元数据 store | 自有 |
| 写事务/undo | `BriefcaseTxns` / CommandJournal / operation group | 高 | **复用** | 标准事务/undo；不自管 | iTwin/自有 |
| 渲染/截图 | iTwin WebGL viewport | 高 | **复用** | D12 唯一路径；不做 DanQing/离线 | iTwin |
| Hub 文档/版本 | 官方 REST clients / Hub API | 高 | **复用** | 不新建并行 REST DTO | iTwin/Hub |
| SolverCore | — | — | **不适用** | 本卷 12 项均不涉及 2D/3D 约束求解；不得把 N-124 当 SolverCore | — |
| DanQing/离线渲染 | — | — | **不适用** | D12 排除；不得作为可选路径 | — |
| Standard Content | — | — | **不适用** | D14 排除；不引入标准件库/入口 | — |

### 2.2 跨仓影响（卷级）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| `luban-cad/apps/web` | C-028/C-029/C-036/C-045 UI 消费 shared 契约；不定义第二参数/身份 | 无直接 schema；UI 状态默认 off | 无 | E3 真栈 UI；C-022/C-023 另加 E2 artifact | 与 shared/backend 同批；无 release |
| `luban-cad/packages/shared` | C-C1/C-C1a、变量/Query/配置/材质 DTO；契约唯一 | 新 DTO/schema 必须版本 bump + ADR/CCB；旧 fixture | 无 | E0/E1 契约/冻结校验 | shared→backend→web 同批 |
| `luban-cad/packages/editor` | 直改/工具生命周期；viewer 依赖 | 无 | 标准 EditTools/IPC | E2 artifact + E3 | 重建 viewer `dist` 后同批 |
| `luban-cad/packages/viewer` | 选择/渲染/视图状态/材质投影 | 无 | iTwin WebGL | E2 artifact + E3 | 重建后同批 |
| `itwinjs-core` | 标准 ViewState/display style/EditTools/selection | 预期无 fork 变更 | 如改 fork 必须登记 `docs/ITWINJS_CORE_MODIFICATIONS.md` | 受影响包重建/回归 | 无 release |
| `imodel-native` | N-124 Query；N-125 候选 | 无新 op 则不涉及；新 op 必须 ADR/签名/握手 | PSBRep 2/39；不得新增第二 native | E1+E2 ctest/握手 | 配对交付；无 release |
| `luban-backend`/modeling-server | B-018/B-019/B-020/B-122/B-123 | 配置/材质/查询 schema 变更需迁移/旧 fixture/回滚 | 不直连开源 solver；不引入第二 kernel | E2 后端；E3 由 UI 签收 | 与 shared/web 同批 |
| `imodelhub-services` | Hub REST（只读文档/版本） | 无新 API | 无 | E1+E2 | 无 release |
| `webhook-agent` | 无 | 无 | 无 | 无 | 无 |
| DanQing | — | — | **不接入** | — | — |

**配对/发布顺序**：shared → backend → web；editor/viewer 变更先重建再消费；native 交付与
addon digest/provenance 配对。**本卷不发布**；发布门未满足（G0 NO-GO/G1 0/15/无 release）。

### 2.3 版本域（不得互相代理）

| 版本域 | 当前值/状态 | 本卷规则 |
|---|---|---|
| shared 包 semver | 1.0.0 | 与 `interfaceVersion` 对齐机制未决；新 DTO/schema 必须 bump |
| `LubanFeatureRpcInterface.interfaceVersion` | 1.92.0（工作树；Proposed/未签；状态冲突） | 不得当已冻结；新 RPC 必须 ADR/CCB + 配对 |
| `LubanRpcInterface.interfaceVersion` | 1.1.0 | 不改；旧 edit-command 三方法已删除 |
| `LUBAN_IPC_INTERFACE_VERSION` | 1.1.0 | additive only；变更 bump + 矩阵登记 + 同批 |
| GS protocol | `gsProtocolVersion 2`；无 GS/MS runtime | 本卷不接 GS runtime；查询走 ADR-MAP-17 只读 RPC（默认 off） |
| contract/modeling/rpc-validator freeze | 1.92 工作树；`source.dirty=true`（release 拒绝） | 不在本卷更新生成物/不手改 hash；冻结待 CCB |
| R2 应用层版本门 | 未实现 | 不得默认视为安全；backend 不得向旧 web 静默下发 v2 |
| native PSBRep | 2/39 + exact-match 握手 | 新 op append-only + ADR + 配对 |
| SolverCore | 不存在/未冻结 | 本卷 0 项依赖；不得把 N-124 当 SolverCore |
| Hub API | 官方 spec + 本地 Hub 未冻结 | 只读消费；不新建并行 REST DTO |
| Onshape registry | 126 行 unreconciled | X 行 0/0；不宣称冻结/和解 |
| MCP schema | manifest 21 entries、frozen 0/21 | 本卷不生成/不冻结；AI 复用现有 toolId |

### 2.4 性能与渲染预算（卷级，未测量）

- **读面**：树/选择/测量/配置/材质读取不触发 rebuild/写事务；不改变 `revision`/`journalSeq`。
- **Query**：复杂度上限/超时/取消按 ADR-MAP-17 §3.8；0/1/>1 解析 fail-closed；无面积/
  下标/质心/nearest fallback；大模型不承诺规模指标。
- **配置**：不同配置不得克隆 per-config 特征树；cache key 必须含 `resolvedConfigDigest`；
  不得只靠 eviction 隔离。
- **材质/渲染**：只经 iTwin WebGL；不新增离线管线/draw call 预算承诺；不建立像素级视觉基线；
  截图/导出非像素金标；材质不得成为几何/质量事实源。
- **测量/质量**：测量/质量金标必须读有效源几何/专门导出求值，**永不依赖渲染网格或
  render tolerance**（ADR-MAP-14 §2.6）。
- **大装配/规模**：本卷不承诺大装配性能；`CONFIG-ASM` 不做 Mate 求解；规模证据另行 P-16。

### 2.5 证据计划（卷级，未执行）

| 层 | 本卷用法 | 规则 |
|---|---|---|
| E0 | shared 契约/parser/表达式/QuerySpec/Config DTO 单测 | 只能支撑契约级结论 |
| E1 | StandaloneDb/组件/契约冻结校验 | 不能替代 E2/E3 |
| E2 | 真实 backend/iModel/IPC/native、editor/viewer artifact-mode | 由 Q1/独立 runner 执行；需 compose/ports/seed/commit/bundle |
| E3 | 真实 UI/Agent/MCP 流程 | 用户可见能力必须 E3；jsdom 不算 |
| E4 | 发布/DR/HA/规模 | 本卷不要求、不宣称 |

---

## 3. 逐项 AIRR（12 项）

> 每项均为 **Draft/Proposed 完整 AIRR 草案**，不是批准/实现/证据。字段中的“验收”
> 均是待验证条件；本卷未运行测试。`covered`/`doc-explicit`/`planned` 不是 supported。

### 3.1 `PartStudio/variable` — 变量（Variable）

- **family/domain**：X/metadata。
- **来源/状态**：registry `interfaceId`（真实存在，但 registry 行内容 `unreconciled`）；
  **Draft/Proposed**；Owner 未签字；本项不是批准/实现/证据。
- **是否需 ADR**：**是（条件性）**：新 shared DTO/schema/表达式语义、`variableId` canonical 化、
  Variable Studio/跨文档引用、CSV 导入契约均需 ADR/CCB；若仅消费 ADR-MAP-04 既有契约，
  仍需完整 AIRR 与 CCB 版本确认。
- **预计影响仓**：`luban-cad/packages/shared`、`luban-cad/apps/web`、`luban-backend`；
  预期无 `itwinjs-core`/native 变更。

**1. 状态与范围**

- **范围**：创建变量用于表达式、尺寸与特征；变量是 Feature list 中的历史行，位置影响
  下游可见性/可用性；支持 Length/Angle/Number/Any 与 Measured；Variable Studio 插入与
  CSV 导入归变量表（3.4）协同。
- **非目标**：不实现非数值 `any` 求值（ADR-MAP-04 标 `unsupported/needs-review`，
  fail-closed）；不实现跨文档变量引用产品化；不实现第二表达式引擎；不实现 SolverCore；
  不把变量表 UI 的完成当本项完成。
- **C0 口径**：`covered` 是计划覆盖；`evidenceStatus=doc-explicit` 是来源标注，不是执行结果。

**2. 参考与验收**

- **参考**：C-C0 `PartStudio/variable` 行；registry 行（targetDto/variant/contractHash）；
  Onshape Help §3.13.1（经 C-C0/registry 引用，未对照 live）；ADR-MAP-04 §2.1/2.3/2.4；
  P-07/P-10/P-15；WBS 附录 B B-122/C-045。
- **验收（待验证，未执行）**：
  - 正常：四种类型（length/angle/number/any）；带单位；描述；Measured。
  - 边界：名称文法 `[A-Za-z_][A-Za-z0-9_]*`、大小写敏感、不以数字开头、scope 内不重复；
    位置/historyPosition 决定下游可见性。
  - 失败：名称非法/重复、类型与值不匹配、循环依赖、未知引用、非有限结果、量纲错误
    → 结构化 fail-closed，不回退 0/默认值。
- **证据目标**：E0+E1 契约；E2 后端 B-122；E3 真栈 UI C-045；当前 0 证据。

**3. 参数/DTO**

- registry：`targetDto=VariableTarget`；`variant=length; angle; number; any`；
  `paramsVersion=0`、`definitionVersion=0`；`contractHash=sha256:dd0a49d37203fb233b7b34f2569556ca5b2c02ccd3fec9a1bea9fc3e18683d3a`。
- 契约草案：`VariableDto { id, name, expression, type, description, measured? }`
  （ADR-MAP-04 §2.4）；`ParamValue`（number/expression/quantity/boolean/enum/string/
  reference/query/array/tolerance）；`ExprWithUnits`/`EvalResult`；`Quantity`/`Unit`/`Dimension`。
- `type:"any"`：本参数代数无法表达非数值 → **unsupported/needs-review + fail-closed**；
  不得当 number 静默求值。
- **注意**：`targetDto` 名**不等于** shared 运行时 DTO 已存在/已冻结；registry `paramsVersion/definitionVersion` 均为 0。

**4. 契约**

- `C-C1`（C0 槽位）；`C-007/C-008/C-010` 为 manifest/tool spec/生成物前置；
  ADR-MAP-04（Owner approved 契约草案，验收 not-run）。
- 名称/单位/表达式/循环/重复名全部 fail-closed；变量是 history 行，不另建变量 store。
- 不新增 RPC；若新增变量 RPC/字段，必须 shared 版本 bump + ADR/CCB + 配对发布。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 kernel 槽位为 `—`；表达式不是内核/SolverCore |
| backend | `B-C5` → **B-122** | Variables/expressions；依赖 B-010；E2 后端 |
| UI | `C-C4` → **C-045** | 变量/表达式 UI；E3 真栈 |
| contract/tooling | `C-007`/`C-008`/`C-010` | manifest/tool spec/生成物前置；不等于变量实现 |
| solver | 无 | 不涉及 SolverCore/NS 任务 |

> `C-024/C-027` 属 FT-READ/FT-EDIT，不是本项任务；不得用树 UI 完成冒充变量完成。

**6. Solver**

- **无**。变量/表达式求值不是 2D/3D 约束求解；不调用 SolverCore（NS-001..NS-012）；
  不把表达式依赖图当求解器。

**7. 身份/历史/ports**

- **身份**：`variableId`；是否升格 canonical 行仍开放（X-33；P-04 Q4/P-07 Q7）。
  变量名是绑定键（大小写敏感、scope 内唯一），但 name 不是持久身份；rename/move 必须
  在同一 command 更新下游绑定。
- **历史**：变量是 history 行；`historyPosition` 决定下游可见性；循环/前向/未知名 fail-closed；
  dirty closure 只重算派生结果，不改写表达式意图。
- **ports**：不新增 FeaturePort/OutputPort；变量不是特征输出端口；不改变既有 ports/OutputRevision。

**8. 事务/undo**

- 创建/编辑/删除变量走 FeatureOp/标准事务；一次用户动作恰好一个 undo 项；失败零写；
  preview/commit 同一 validate→plan；下游 dirty closure 在事务内确定。
- CSV 导入/批量编辑的 undo 粒度（单条 vs 整批）未定；默认必须 preview + 原子或显式
  逐条策略，不得半成功。
- 读变量/表达式不打开写事务、不触发 rebuild。

**9. 权限/审计**

- 写租约/ACL/只读门沿用 FeatureOp；服务端从认证上下文绑定 actor；客户端不决定授权/归因。
- 审计：变量创建/编辑/删除/重命名/CSV 导入；记录 actor/groupId/opId/失败原因；不记录密钥/私有路径。
- AI 操作与人类同一租约/ACL/审计边界。

**10. 测试证据（目标，未执行）**

- E0/E1：`VariableDto` 严格 parser、名称文法、单位/量纲、循环/重复/未知引用、`any` fail-closed。
- E2（B-122）：变量 FeatureOp 提交→下游求值→保存/重开→undo/redo；失败零写。
- E3（C-045）：真栈 UI 创建/编辑/重命名/删除/CSV；不得 jsdom-only。
- 证据记录按 P-12：evidenceId、commitSha、bundleHash、taskId/capabilityId、compose/ports/seed、
  runner/signer、redTestIds；当前 **none**。

**11. AI/HITL**

- MCP/Harness 只调用现有变量 FeatureOp/toolId；读变量可无 HITL；批量/CSV/删除/重命名
  影响下游时需预览→确认→提交 + 审计；AI 不得自造第二变量 API。
- AI 不得把 `any` 当 number 求值；不得静默回退 0。

**12. 许可**

- 无 ACIS/内核能力；表达式求值器为平台代码；不引入 GPL/LGPL solver；无第三方资产。
- 若未来 CSV/变量表引入第三方库/字体/模板，需登记许可；本项当前不涉及。

**13. 版本/default off**

- registry `paramsVersion=0`/`definitionVersion=0`；target DTO 未冻结；shared 1.92 未签；
  R2 未实现；v1 默认。
- 新字段/新 DTO 必须 additive + bump + ADR/CCB；变量/变量表 UI 默认 off；不得改变 v1 默认写路径。
- 不宣称 1.92 已冻结/已启用。

**14. 回滚**

- UI/功能 flag 关闭回 v1；变量行 additive 持久化，旧读者不受影响；不做破坏性迁移；
  旧 fixture 保留；回滚不依赖读时合成/回填。
- 表达式引擎若替换，保留旧解析结果/旧 fixture；失败回退旧实现，不静默改值。
- CSV 导入可回滚到导入前快照/事务；不得留下半导入数据。

**15. 开放决策**

1. `variableId` 是否升格 canonical 行（X-33；P-04 Q4/P-07 Q7）；与变量表/deferred 行的顺序。
2. Variable Studio/跨文档引用的文档/版本 pin/只读语义；断链诊断。
3. CSV 导入格式、校验、回滚、批量 undo 粒度。
4. `type:"any"` 的类型化值模型/是否支持；当前 fail-closed。
5. 变量位置/historyPosition 与 rename/move 的下游闭包；表达式服务归属（shared/backend）。
6. C-045 内变量表与变量表单的 UI 边界；AI 批量操作阈值/HITL。

**16. 不宣称**

- 不宣称变量/表达式已实现、已支持、已验收、已发布；不宣称 registry 行已冻结或 1.92 已签。
- 不宣称 `any` 可求值；不宣称跨文档变量/CSV 导入已产品化。

---

### 3.2 `PartStudio/query_variable` — 查询变量（Query Variable）

- **family/domain**：X/metadata。
- **来源/状态**：registry `interfaceId`（未和解）；**Draft/Proposed**；Owner 未签字；
  不是批准/实现/证据。
- **是否需 ADR**：**是**。QuerySpec 持久化/只读 RPC/N-124 native op/查询 schema 需
  ADR-MAP-06/17/18 + ADR（native/权限/版本）；仅引用契约草案不构成实现授权。
- **预计影响仓**：shared、web、modeling-server、imodel-native（N-124）；预期无 iTwin fork 变更。

**1. 状态与范围**

- **范围**：创建参数化选择组（命名 QuerySpec）供下游动态使用；修改自动反映到所有下游；
  支持 Selection/Criteria/Convexity/UpstreamFeature 与并/差/交；下游按变量名绑定，
  不展开成静态集合。
- **非目标**：不做第二查询语言/第二选择代数；不做静态集合快照冒充动态绑定；不做
  nearest/面积/下标 fallback；不做 SolverCore；不做跨文档查询变量产品化（未决）。
- **C0 口径**：`covered` 计划覆盖；`doc-explicit` 来源标注；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；registry；Onshape Help §3.13.2（经引用，未对照 live）；
  ADR-MAP-04 §2.4、ADR-MAP-06 §2.2/2.6、ADR-MAP-17/18；P-07/P-15；WBS B-123/N-124/C-045。
- **验收（待验证，未执行）**：
  - 正常：selection/criteria/convexity/upstreamFeature；并/差/交；下游动态联动。
  - 边界：selectionType 决定条件必填字段；选择集非空；名称唯一；前向/循环/未知名 fail-closed。
  - 失败：名称为空/重复、选择为空、组合无效、0/1/>1 解析异常、stale/ambiguous/unsupported
    → 结构化错误、零写、不取 first。
- **证据目标**：E0+E1 契约；E1+E2 N-124；E2 B-123；E3 C-045；当前 0 证据。

**3. 参数/DTO**

- registry：`targetDto=QueryVariableTarget`；`variant=selection; criteria; convexity; upstreamFeature`；
  `paramsVersion=0`、`definitionVersion=0`；
  `contractHash=sha256:061ccd6d44c758bc1a315190fdef526285603ff940345bb1b100dd9ef8cf57f9`。
- 契约草案：`QueryVariableRow { kind:"queryVariable"; id; name; description?;
  historyPosition; paramsVersion; query: QuerySpec }`（ADR-MAP-06 §2.6）；
  `QuerySpec` 判别 union（entity/createdBy/modifiedBy/splitBy/ownerBody/adjacent/tangent/
  convexity/pattern/propagate/upstreamFeature/variable/trackThroughMerge/union/intersect/
  subtract/literal）；`PersistentRefV2`；`QueryResolutionV2`；compiled refs 为 cache-only。
- selection/criteria/convexity/upstreamFeature 归一为 literal/entity+predicate/convexity/
  upstreamFeature，再以 union/subtract/intersect 组合；不得静态展开。

**4. 契约**

- `C-C1`；ADR-MAP-04 §2.4；ADR-MAP-06（Owner approved 契约草案；验收 not-run）；
  ADR-MAP-17（`resolveQuerySpec` 只读 RPC，默认 off）；ADR-MAP-18（Query 持久化/schema，默认 off）。
- 下游绑定 `{kind:"variable", name}`；rename 同一 command 更新全部绑定；move 后重新校验
  可见性；config/upstream revision 变化驱动 dirty closure，只重算 compiled refs/artifact。
- 不新增第二选择代数；不把 `FaceRef[]` 当 QuerySpec；不把 ECInstanceId/面积下标写入 QuerySpec。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | `N-C4` → **N-124** | Query：faces/edges/vertices/point-in-body/ray；E1+E2 |
| backend | `B-C5` → **B-123** | Query variables；依赖 B-122；E2 |
| UI | `C-C4` → **C-045** | 变量 UI；query-variable 表单归属需在 C-045 内确认；E3 |
| contract/tooling | `C-007`/`C-008`/`C-010` | manifest/tool spec/生成物前置 |
| solver | 无 | N-124 是几何查询，不是 SolverCore |

> `B-124/B-125`（Composite/Derived）不在本项；不得把查询变量当 Composite/Derived。

**6. Solver**

- **无**。不涉及 2D/3D 约束求解；不调用 SolverCore；N-124 是内核 Query/拓扑解析，
  必须在授权内核能力内，blocked op fail-closed。

**7. 身份/历史/ports**

- **身份**：`QueryVariableId`；name 是绑定键、scope 内唯一、大小写敏感；QuerySpec 内
  使用 `PersistentRefV2`，不存局部 int/ECInstanceId/面积下标；compiled refs 是 cache-only。
- **历史**：query variable 是 history 行；`historyPosition` 决定可见性；rename/move
  在同一 command 更新绑定；前向/未知名/重复/循环/自引用 fail-closed。
- **ports**：不新增 FeaturePort/OutputPort；查询变量不是特征输出端口；不改变既有 ports。

**8. 事务/undo**

- 创建/编辑/重命名/删除 query variable 走 FeatureOp/标准事务；一次动作一个 undo；
  dirty closure 传递 upstreamFeature/literal refs/config/嵌套 variable；失败零写。
- 查询解析 (`resolveQuerySpec`) 为只读：不打开写事务、不分配 ID、不改 revision/journalSeq/
  undo/changeset；preview/compile 零写。
- 不得把 stale compiled refs 写回 QuerySpec；不得用 last-healthy 冒充 current。

**9. 权限/审计**

- 写租约/ACL 沿用 FeatureOp；查询解析需要 session handshake/sourceToken（ADR-MAP-17 §3.3.1/
  §3.8）；按文档 ACL 限制；token 不写日志/不跨会话复用。
- 审计：query variable 创建/编辑/重命名/删除；查询解析失败/越权/超复杂度；actor 归因。
- AI 同一租约/ACL/审计；不得绕过 token/ACL。

**10. 测试证据（目标，未执行）**

- E0/E1：QuerySpec strict JSON round-trip、名称/重复/前向/循环、dirty closure、0/1/>1/
  stale/ambiguous/unsupported、无 fallback。
- E1+E2（N-124）：真实内核 Query faces/edges/vertices/point-in-body/ray；E2 B-123：
  查询变量提交→下游联动→保存/重开→undo。
- E3（C-045）：真栈 UI；不得 jsdom-only；证据记录 none。

**11. AI/HITL**

- MCP/Harness 可读/创建 query variable；AI 必须预览过滤/选择结果，不得静默展开静态集合；
  批量/删除/重命名影响下游时 HITL；AI 复用同一 toolId/FeatureOp。
- AI 不得自造查询语言/绕过 `resolveQuerySpec` 只读门。

**12. 许可**

- N-124 查询 op 必须在 Modeler+Polyhedra 授权内；blocked-license op 只 fail-closed/负例，
  不计入 supported/conformance；不引入 GPL/GPL 派生查询库；无 SolverCore。

**13. 版本/default off**

- registry 0/0；1.92 Proposed/未签；`resolveQuerySpec` 默认 off；1.0.6/1.0.7 投影默认 off；
  R2 未实现；v1 默认。
- Query 持久化新 schema/字段必须版本化 + ADR/CCB + 迁移/旧 fixture/回滚；默认 off。
- 不宣称 query variable 已产品化/已冻结。

**14. 回滚**

- flag 关闭回 v1/静态选择；QuerySpec 持久化 additive，compiled refs 可丢弃；旧 fixture/
  旧 schema 可读；不做读时合成/回填；不把 stale 结果当 current。
- 若 Query schema 升级，保留旧 fixture 与回滚路径；失败回退旧解析器/旧选择路径。

**15. 开放决策**

1. QuerySpec 持久化/过滤语法（P-07 Q4）；query variable 是 canonical 行还是 deferred 行。
2. N-124 kernel query 的持久引用语义/能力边界/许可；与 QueryResolutionV2 的关系。
3. dirty closure 与 upstreamFeature/config/嵌套变量；rename/move 的跨下游事务边界。
4. query variable 与 FT-EDIT/树行的关系；是否进 Feature list；UI 表单归属 C-045。
5. 查询复杂度/超时/取消与 AI 批量；错误码词表。
6. 跨文档查询变量是否本期（当前非目标）。

**16. 不宣称**

- 不宣称 query variable/QuerySpec/N-124/`resolveQuerySpec` 已实现/已支持/已验收/已发布。
- 不宣称 1.92 已冻结、registry 已和解、R2 已实现。

---

### 3.3 `PartStudio/tag` — 标签（Tag）【NO-FINE-TASK】

- **family/domain**：X/metadata。
- **来源/状态**：registry `interfaceId`（未和解）；**Draft/Proposed**；Owner 未签字；
  不是批准/实现/证据。
- **NO-FINE-TASK**：C0 仅映射 B-C1（后端包）/C-C4（UI 包），**无专属 WBS 细任务**；
  不得用 B-122/C-045 冒充完成；必须在 WBS/P-15 归位后才能进入实现评审。
- **是否需 ADR**：**是**。Tag 元数据 schema/属性列/方向引用/持久化位置、与 Feature list/Part
  属性的边界、Frame/Sheet Metal Form/PCB 依赖、D14 边界均需 ADR/CCB。
- **预计影响仓**：shared、web、modeling-server；若涉及 F3 钣金/框架，可能触达 native
  已有 op（不新增）；预期无 iTwin fork 变更。

**1. 状态与范围**

- **范围**：给草图轮廓实体/零件打标签，用于 Frame、Sheet Metal Form、PCB 孔、自定义标准件；
  定义方向与属性列。
- **非目标**：**不授权 D14 Standard Content**；`customStandardContent` 变体仅是 registry
  变体名，不是标准件库/插入入口；不做第二元数据 store；不做 PCB/钣金内核新能力；
  不做 FeatureScript。
- **状态**：C0 `covered` 仅计划覆盖；无专属任务；无证据。

**2. 参考与验收**

- **参考**：C-C0 行；registry；Onshape Help §3.13.3（经引用，未对照 live）；D14；
  P-10 §2；WBS/P-15（无专属任务）；F3 `B-130`/`B-131` 依赖（须核对 sheet_metal_form/PCB
  孔专属任务）。
- **验收（待验证，未执行）**：
  - 正常：Frame 标签、Form 标签、PCB 孔标签、自定义属性列。
  - 边界：属性列唯一；几何类型受 kind 约束；方向/属性列定义完整。
  - 失败：几何无效、属性列重复、方向无效 → fail-closed；不得静默创建/覆盖标签。
- **证据目标**：E0+E1（schema 归位后）；E2/E3（任务归位后）；当前 **无证据路径**。

**3. 参数/DTO**

- registry：`targetDto=TagTarget`；`variant=frame; sheetMetalForm; pcbHole; customStandardContent`；
  `paramsVersion=0`、`definitionVersion=0`；
  `contractHash=sha256:096744939b1f41d4eb027d0f3f5cdaadb85cffb29ab205fb6d0ad311a2fcdf74`。
- **未定义/待 ADR**：Tag 身份、属性列 schema、方向引用（persistent ref）、标签与 Part/
  Body/草图实体的关联、删除/级联、存储位置（BIS element/jsonProperties/独立记录）。
- **注意**：`targetDto` 名不等于 shared 运行时 DTO 已存在；`customStandardContent` 不构成
  D14 授权。

**4. 契约**

- `C-C1`（C0 槽位）；无 `C-003f` 映射；无专属细任务。
- 必须复用持久引用（`PersistentRefV2`/`PartId` 等）与标准元数据；不得把标签存成自由字符串/
  第二 JSON store；不得引入 Standard Content。
- 若新增 shared DTO/schema，必须 bump + ADR/CCB + 配对；不得静默读时合成。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；Frame/Sheet Metal Form/PCB 依赖既有 F3 能力，不新增内核 op |
| backend | `B-C1`（C0 包映射）— **NO-FINE-TASK** | 无专属 WBS 细任务；执行器归属/语义 TBD |
| UI | `C-C4`（C0 包映射）— **NO-FINE-TASK** | 无专属 WBS 细任务；表单/交互 TBD |
| contract/tooling | `C-007`/`C-010`（候选） | 需 WBS 确认；manifest/tool spec 不等于 Tag schema |
| solver | 无 | 不涉及 SolverCore |

> 依赖：F3 `B-130`/`B-131`（Frame/Sheet Metal）覆盖多数变体；`sheet_metal_form`/PCB 孔
> 的专属任务需核对。**不得把 B-130/B-131 当作 Tag 本身完成**。

**6. Solver**

- **无**。标签是元数据；不涉及约束求解/SolverCore；Frame/Sheet Metal 的几何求值由其
  特征行负责，不是 Tag。

**7. 身份/历史/ports**

- **身份**：Tag 身份/属性列/方向引用未定；不得用显示名/数组下标作身份；必须引用持久
  Part/实体；删除/重命名/复制/fork 的 remap 需定义。
- **历史**：Tag 是 metadata 还是 Feature list 历史行未定；若持久赋值，走标准 command/undo；
  读面零合成。
- **ports**：不新增 FeaturePort；不改变既有 outputs；不得把标签当几何输出端口。

**8. 事务/undo**

- 若标签赋值持久化：一次动作一个 undo；失败零写；删除/批量打标签需 preview；
  不得静默覆盖已有标签。
- 若仅显示/临时：不得持久化、不得建立第二状态权威；需明确 session-only 边界。
- 删除被引用标签/属性列的级联策略未定；默认拒绝或显式 preview。

**9. 权限/审计**

- 写租约/ACL 沿用标准元数据/FeatureOp；审计标签创建/修改/删除/批量；actor 归因。
- 标签属性可能含业务数据；日志不写敏感值；标准件/框架库访问受许可与 ACL。

**10. 测试证据（目标，未执行）**

- E0/E1：Tag schema/DTO/属性列唯一/方向引用/删除级联（schema 归位后）。
- E2/E3：**无专属任务 → 无证据路径**；任务归位后按 P-12 登记 E2/E3；当前 none。
- **不得**用 variable/query variable 的 E2/E3 冒充 Tag 证据。

**11. AI/HITL**

- 本项当前无 AI 工具/AIRR；未来如开放，必须复用同一 toolId/事务/审计；批量打标签/
  删除/属性列修改需 HITL；不得通过 Tag 插入 Standard Content。
- AI 不得自造第二元数据 API。

**12. 许可**

- 无 ACIS 新能力；Frame（B-131）/Sheet Metal（B-130）/PCB 依赖既有特征能力；
  **B-130 在 P-15 对应 N-133 `blocked-license`，未授权前 fail-closed、不产品化，
  不得作为 Tag 的 Form 证据**；B-131 的许可按现有登记核对。
- 标准件/框架库/自定义属性资产需许可登记；**D14 排除 Standard Content**；
  `customStandardContent` 不授权。
- 不得引入未授权库/模板/字体/数据。

**13. 版本/default off**

- registry 0/0；target DTO 未冻结；1.92 Proposed；v1 默认。
- 默认 off；无 WBS 归位/无 ADR 不得启用；不得改变产品默认；不得宣称已冻结。

**14. 回滚**

- 若持久化：flag 关闭；标签记录 additive；旧读者忽略；删除/批量操作可回滚；旧 fixture 保留；
  不做破坏性迁移。
- 若 session-only：丢弃会话状态即可回滚；不得写模型。

**15. 开放决策**

1. **NO-FINE-TASK 归位**：Tag backend/UI 的 WBS 细任务 ID、Owner、依赖、证据路径。
2. Tag 元数据 schema/身份/属性列/方向引用/持久化位置；metadata vs Feature list 行。
3. `customStandardContent` 的 D14 边界；是否永久排除/后续立项。
4. Frame/Sheet Metal Form/PCB 孔依赖 B-130/B-131 的缺口与专属任务；
   B-130/N-133 `blocked-license` 处置与 fail-closed 边界。
5. 删除/重命名/复制/fork 的标签 remap/级联；Where Used/delete protection。
6. 批量/AI 打标签的 HITL 级别；属性数据审计。

**16. 不宣称**

- 不宣称 Tag 已实现/已支持/已验收/已发布；不宣称 Standard Content 授权。
- 不宣称 B-130/B-131 或 C-045 的完成等于 Tag 完成；本项 **NO-FINE-TASK**。

---

### 3.4 `PartStudio/variable_table` — 变量表（Variable Table）

- **family/domain**：X/metadata。
- **来源/状态**：registry `interfaceId`（未和解）；**Draft/Proposed**；Owner 未签字；
  不是批准/实现/证据。
- **任务粒度**：有共享父任务 B-122/C-045；**variable_table 专属交互/Assembly scope 未归位**，
  不标 NO-FINE-TASK，但必须细化。
- **是否需 ADR**：**是（条件性）**：Variable Studio/跨文档引用/CSV 导入/Assembly scope
  持久化与权限需 ADR/CCB；变量本身可复用 ADR-MAP-04 草案。
- **预计影响仓**：shared、web、modeling-server；Assembly scope 可能触达 B-020/C-036。

**1. 状态与范围**

- **范围**：在 Part Studio/Assembly 右侧创建、查看、编辑变量；可插入 Variable Studio；
  支持 CSV 导入；变量表是变量的视图/投影。
- **非目标**：不建第二变量 store；不把表行/CSV 行当 canonical 身份；不实现跨文档变量引用
  产品化（未决）；不实现第二表达式引擎；不做 Assembly Mate/Solver。
- **状态**：C0 `covered` 计划覆盖；doc-explicit 来源；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；registry；Onshape Help §3.13.4（经引用，未对照 live）；ADR-MAP-04；
  P-07/P-10/P-15；WBS B-122/C-045；Assembly scope 边界 B-020/C-036。
- **验收（待验证，未执行）**：
  - 正常：新建/编辑变量；类型/值/描述；插入 Variable Studio；CSV 导入。
  - 边界：跨文档引用需版本；变量名不重复；名称文法；Assembly scope 权限。
  - 失败：名称非法/重复、跨文档无版本、类型不匹配、CSV 格式/单位错误 → fail-closed；
    不得部分导入/静默跳过。
- **证据目标**：E0+E1；E2 B-122；E3 C-045；当前 0 证据。

**3. 参数/DTO**

- registry：`targetDto=VariableTableTarget`；`variant=partStudio; assembly`；
  `paramsVersion=0`、`definitionVersion=0`；
  `contractHash=sha256:df7ab0416a630a9ab7d2259ca11ba607b91807f5314274372349ddcfacfd0ef3`。
- 复用 `VariableDto`/`ParamValue`/`ExprWithUnits`（ADR-MAP-04）；CSV 导入 DTO 未定义，
  需 ADR/contract；Variable Studio 引用需 `VersionRef`/文档/工作区 pin。
- 表 UI 行是投影，不是身份；不得把行号/列名当 canonical 引用。

**4. 契约**

- `C-C1`；ADR-MAP-04；Assembly scope 与 `B-020`/`C-036` 的配置/装配上下文边界待定；
  tooling 前置 `C-007`/`C-010`。
- 不新增第二表 store/第二变量 API；CSV/Variable Studio 若新增 schema/RPC 必须 ADR/CCB + 版本化。
- 跨文档引用必须版本 pin；无版本/断链 fail-closed。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—` |
| backend | `B-C5` → **B-122** | Variables/expressions；变量表专属后端语义需细化；E2 |
| UI | `C-C4` → **C-045** | 变量 UI；variable_table 专属交互需在 C-045 内确认；E3 |
| contract/tooling | `C-007`/`C-010` | manifest/tool spec/生成物前置 |
| Assembly scope | `B-020`/`C-036` | 配置/装配上下文边界；不等于 Assembly 配置本身 |
| solver | 无 | 不涉及 SolverCore |

> 本项不是 NO-FINE-TASK（有 B-122/C-045），但专属交互/Assembly scope 未定；不得把
> B-122/C-045 的共享完成当作变量表完成。

**6. Solver**

- **无**。变量表/CSV 不涉及约束求解；不调用 SolverCore；不触发 Assembly Mate。

**7. 身份/历史/ports**

- **身份**：变量行使用 `variableId`；表行/CSV 行不是身份；变量名是绑定键；Assembly scope
  需明确 workspace/Part Studio/Assembly 引用。
- **历史**：变量是 history 行；Variable Studio 是跨文档只读/版本 pin（若启用）；
  表 UI 不产生第二历史序；不改变 `historyPosition`。
- **ports**：不新增 FeaturePort；不改变既有 outputs；表/CSV 不是端口。

**8. 事务/undo**

- 单条创建/编辑走 FeatureOp/标准事务；一次动作一个 undo；失败零写。
- CSV 导入/批量编辑：必须 preview + 原子或显式逐条策略；失败不得半导入；undo 粒度待定。
- Variable Studio 插入/跨文档引用为只读/版本 pin；不得隐式写源文档；读面零写。

**9. 权限/审计**

- Part Studio/Assembly scope 各自的 ACL/写租约；CSV 导入/批量编辑审计；actor 归因。
- 跨文档读取受源文档 ACL；Variable Studio 只读；不得绕过权限/泄露源文档。
- AI 批量导入/编辑需 HITL + 审计。

**10. 测试证据（目标，未执行）**

- E0/E1：变量表 DTO/CSV parser/版本 pin/权限/单位；E2 B-122；E3 C-045。
- 真栈：Part Studio/Assembly 两 scope、CSV 导入、Variable Studio 只读/断链；失败零写。
- 当前 none；不得 jsdom-only；证据记录按 P-12。

**11. AI/HITL**

- AI 可通过同一变量 toolId 编辑/导入；批量 CSV 必须 preview→确认→提交；
  AI 不得越过 Assembly scope 权限；不得自造第二表 API。

**12. 许可**

- 无 ACIS；CSV/表达式为平台代码；Variable Studio 跨文档不引入第三方许可；
  若使用第三方 CSV/表格库，登记许可；无 Standard Content。

**13. 版本/default off**

- registry 0/0；1.92 Proposed；v1 默认；变量表 UI/CSV/Variable Studio 默认 off；
  新 schema/字段版本化 + ADR/CCB；R2 未实现。
- 不宣称已冻结/已产品化。

**14. 回滚**

- flag 关闭回变量表单；变量行 additive；CSV 导入可回滚到导入前事务/快照；Variable Studio
  引用可移除；旧 fixture 保留；不做破坏性迁移；不读时合成。

**15. 开放决策**

1. Part Studio/Assembly 两种 scope 的持久化/权限/ACL；Assembly 配置边界 B-020/C-036。
2. Variable Studio 的文档/版本 pin、只读语义、断链诊断。
3. CSV 导入格式/校验/单位/回滚/批量 undo。
4. 变量表与 canonical variable 行、Config 定义、Material 的关系。
5. 跨文档引用是否本期；版本 pin/权限/失效。
6. C-045 内 variable_table 专属交互与 UI Owner；AI 批量阈值。

**16. 不宣称**

- 不宣称变量表/CSV/Variable Studio 已实现/已支持/已验收/已发布。
- 不宣称 Assembly scope 配置已完成；不宣称 1.92/registry 已冻结。

---

### 3.5 `EDIT-FEATURE` — 编辑特征/重定义/参数编辑/依赖修复

- **family/domain**：EDIT/modeling-edit。
- **来源/状态**：C-C0 生成 ID（不是 registry `interfaceId`）；**Draft/Proposed**；
  Owner 未签字；不是批准/实现/证据。
- **是否需 ADR**：**是（条件性）**：新编辑 RPC/重定义语义/undo 组/依赖修复/in-use 守卫
  超出 v1 时需 ADR/CCB；仅复用 v1 FeatureOp 也需完整 AIRR。
- **预计影响仓**：shared、web、modeling-server；预期无 native/iTwin fork 变更。

**1. 状态与范围**

- **范围**：编辑特征、重定义、参数编辑、依赖修复；走 FeatureOp 标准写管道；与树读取
  C-024 上下文衔接，但**不是** FT-EDIT/C-027。
- **非目标**：不实现树 reorder/rollback/suppress/delete（FT-EDIT）；不实现 copy-paste/
  group/folder；不做第二建模 API；不做 SolverCore；不做 silent dependency repair。
- **状态**：C0 `covered` 计划覆盖；`planned` 来源；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；P-04 B-C8/B-018；P-07；P-10 C-028；WBS/P-15；ADR-MAP-08（ordered
  history/direct edit，Draft）、ADR-MAP-03（身份）、ADR-MAP-06（Query）。
- **验收（待验证，未执行）**：
  - 编辑特征/重定义/参数编辑 → 重建 → undo e2e；下游/树读面一致。
  - 失败零写；无半成功；引用失效可诊断；不得静默删除/重定向。
  - 依赖修复 preflight 列出受影响引用；默认拒绝或显式确认；不得读时猜测。
- **证据目标**：E0/E1 C-C1a；E2 B-018；E3 C-028；当前 0 证据。

**3. 参数/DTO**

- 无 registry targetDto；复用 v1 FeatureOp 参数（`featureId`、params、
  `paramsVersion`/`definitionVersion`）与 v2 信封（`FeatureOpCommandV1`/
  `FeatureOpGroupCommandV1`，当前 internal/非公开 RPC；不是已冻结 v2）。
- `OutputRef`/`OutputRevision`/`FeatureInstanceId`；不新造 DTO；不把显示名/数组下标当身份。
- 重定义请求若需新字段，必须 shared 版本 bump + ADR/CCB；不得并行 DTO。

**4. 契约**

- `C-C1a`（C0 槽位）；依赖 `C-026`（树编辑契约边界）、`C-003a`（FeatureOp 信封）、
  `C-024`（树读取上下文）；v1 FeatureOp 是产品写路径；v2 未启用。
- 直改经 EditTools（若操作属于直改）；FeatureOp 与直改共享租约/权限/审计/undo 边界。
- 不新增第二套参数/身份/schema；不把 C-027 的树编辑当本项。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；几何 op 由既有特征/kernel 提供 |
| backend | `B-C8` → **B-018** | 建模编辑后端；依赖 B-011/B-014/N-124；E2 |
| UI | `C-C6` → **C-028** | 建模编辑 UI；依赖 C-024/C-040；E3 |
| contract | `C-C1a`/`C-026` | 树编辑契约边界；不把 C-026 当本项全部 |
| undo | `B-014` | EditTxn/CommandJournal/undo/receipt |
| solver | 无 | 不涉及 SolverCore |

> **边界**：C-027（树编辑 UI）属 FT-EDIT；本项只做 edit feature/redefine/参数编辑/
> dependency repair。不得用 C-027 完成冒充 EDIT-FEATURE。

**6. Solver**

- **无**。特征是几何/参数求值，不是约束求解；不调用 SolverCore；若特征本身是草图，
  2D 求解归草图行，不是本项。

**7. 身份/历史/ports**

- **身份**：`featureId`/`FeatureInstanceId`；引用持久化；编辑不重新分配既有身份；
  不把 legacy `id`/`stableId` 当 canonical。
- **历史**：`historyPosition` 唯一执行序；编辑在有序历史内；不改写第二执行序；
  DAG 只做依赖/cycle/dirty/失效校验。
- **ports**：编辑不得重排/删除既有 `portId`；`OutputRef`/`OutputRevision` 稳定；
  多输出语义按 evaluator；缺端口 fail-closed，不合成端口。

**8. 事务/undo**

- 一次编辑/重定义/参数编辑一个 undo 组；`BriefcaseTxns` + `EditTxn`；preview/commit
  同一 validate→plan；失败零写；undo/redo 覆盖重建与下游；冷重建按序重放。
- 依赖修复/批量重定义需 preview→确认；不得半成功。
- 读树/读参数不打开写事务、不触发 rebuild。

**9. 权限/审计**

- 写租约/ACL/只读门；服务端绑定 actor/groupId/幂等键；直改与 FeatureOp 共享审计边界。
- 审计：编辑/重定义/参数变更/依赖修复；失败原因；AI actor 归因。
- 破坏性/批量编辑 HITL；不得静默覆盖。

**10. 测试证据（目标，未执行）**

- E0/E1：FeatureOp 参数/重定义 parser、失败零写、引用失效诊断。
- E2（B-018）：编辑→重建→保存/重开→undo/redo；失败零写；无半成功。
- E3（C-028）：真栈 UI；C-024 树读面一致；不得 jsdom-only。
- 证据 none；独立 runner 签收。

**11. AI/HITL**

- MCP/Harness 复用现有 FeatureOp/toolId；重定义/批量/依赖修复必须 preview→确认→提交；
  AI 不得自造第二编辑 API；不得静默修复/删除引用。

**12. 许可**

- 使用授权内 Modeler+Polyhedra 特征 op；blocked-license（如 external_thread/defeaturing/
  healing 等）只 fail-closed；不接线；不计入 supported。
- 无 SolverCore/GPL solver。

**13. 版本/default off**

- v1 默认；v2 信封 internal/test-only；不新增 RPC；1.92 Proposed/未签；R2 未实现。
- 若新增编辑字段/重定义语义，additive + bump + ADR/CCB；默认 off；v1 回退。
- 不宣称 v2/多输出已启用。

**14. 回滚**

- undo/redo 回滚编辑；flag 关闭回 v1；schema additive；旧 fixture；不做破坏性迁移；
  不读时合成；依赖修复失败回滚到原引用，不留悬空。

**15. 开放决策**

1. dependency repair 归属 FT-EDIT 还是 EDIT-FEATURE（AIRR-FT Q14）。
2. redefine/参数编辑的 undo 组语义；与 C-027 树编辑入口的边界。
3. 直改 vs FeatureOp 的操作归属；共享租约/权限/审计的实现边界。
4. in-use 守卫/删除重定向；引用失效诊断/修复策略。
5. 批量/AI 编辑的 HITL 阈值；幂等/重试。
6. canonical vs v1 feature 身份/端口；多输出 evaluator 的产品化时点。

**16. 不宣称**

- 不宣称编辑特征/重定义/依赖修复已实现/已支持/已验收/已发布。
- 不宣称 FT-EDIT/C-027 完成；不宣称 v2 evaluator 已启用。

---

### 3.6 `EDIT-BODY` — delete/copy/move body

- **family/domain**：EDIT/modeling-edit。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **任务粒度**：共享父任务 B-018/C-028；**无本行专属细任务**；不计入 NO-FINE-TASK，
  但必须细化。
- **是否需 ADR**：**是（条件性）**：body 身份/copy/move 新身份/直改 vs FeatureOp/
  HITL 级别需 ADR/CCB。
- **预计影响仓**：shared、web、modeling-server/editor；可能触达 native 既有 body op。

**1. 状态与范围**

- **范围**：body 级删除/复制/移动；走标准编辑管道；共享写租约/事务/审计/undo。
- **非目标**：不做零件/特征树编辑（FT-EDIT）；不做第二建模 API；不做 SolverCore；
  不做不可撤销静默删除；不做 Standard Content。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；P-04 B-C8/B-018；P-07；P-10 C-028；ADR-MAP-03（身份）；
  ADR-MAP-06（引用）；WBS/P-15。
- **验收（待验证，未执行）**：
  - body 删除/复制/移动 e2e；保存/重开/undo 可恢复。
  - 失败零写；无半成功；引用失效可诊断；删除破坏性操作按 HITL 规则。
  - copy/move 的 PartId/BodyId/OutputRef 语义正确，不串件。
- **证据目标**：E0/E1；E2 B-018；E3 C-028；当前 0 证据。

**3. 参数/DTO**

- 无 registry targetDto；复用 `BodyRef`/`PartRef`/`OutputRef`/`PersistentRefV2`；
  `PartRef != BodyRef`；不把 ECInstanceId/存储 handle 当身份。
- 直改命令载荷按 `EditTools`/`basicManipulationIpc`/`solidModelingIpc` 既有契约；
  不新造 DTO；若需新 body 操作 RPC，必须 ADR/CCB + 版本化。

**4. 契约**

- `C-C1a`；直改走标准工具基类/IPC；FeatureOp 与直改共享租约/权限/审计/undo。
- body 身份/copy/move 语义未定；不得把 BodyRef 当 PartId；不得读时合成身份。
- 不新增第二撤销/选择状态机。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；使用既有 body/几何 op |
| backend | `B-C8` → **B-018** | 建模编辑后端；共享父任务；E2 |
| UI | `C-C6` → **C-028** | 建模编辑 UI；共享父任务；E3 |
| contract | `C-C1a` | 身份/引用/历史行边界 |
| solver | 无 | 不涉及 SolverCore |

> 无本行专属细任务；不得用 B-018/C-028 的“共享完成”当 EDIT-BODY 完成。C-027 不在本项。

**6. Solver**

- **无**。body 操作不涉及约束求解/SolverCore；不做装配/Mate。

**7. 身份/历史/ports**

- **身份**：BodyId/PartId/OutputRef；copy 是否新建 BodyId/PartId、move 是否保持身份、
  delete 是否级联引用 — **未定**；不得假定复制共享身份。
- **历史**：body 操作在有序历史/直改事务内；不建立第二历史；读面零合成。
- **ports**：body 操作可能改变 feature output 的 body 集合；不得重排/删除既有 portId；
  `OutputRef`/`OutputRevision` 按 evaluator 规则更新；缺端口 fail-closed。

**8. 事务/undo**

- 一次删除/复制/移动一个 undo 项；失败零写；无半成功；copy/move 原子。
- 删除 body 属破坏性操作：默认 preview→确认→提交 + 审计；AI 同规则。
- 读选择/测量不写；undo 恢复 body 与引用。

**9. 权限/审计**

- 写租约/ACL/标准审计；actor 归因；直改与 FeatureOp 同一权限边界。
- 删除/批量复制/移动审计；HITL 记录；不得静默删除被引用 body。

**10. 测试证据（目标，未执行）**

- E0/E1：body 引用/身份 parser、失败零写。
- E2（B-018）：delete/copy/move→保存/重开→undo/redo；引用诊断。
- E3（C-028）：真栈 UI；不得 jsdom-only；证据 none。

**11. AI/HITL**

- AI 复用同一 body 工具/EditTools；删除/批量复制/移动必须 preview→确认→提交；
  AI 不得静默删除/覆盖；审计 actor。

**12. 许可**

- 使用授权内 body/几何 op；blocked-license 只 fail-closed；不引入未授权 body 转换/
  healing/defeaturing；无 SolverCore。

**13. 版本/default off**

- v1 默认；新 body 语义/copy-move 契约默认 off；1.92 Proposed；R2 未实现；
  新 DTO/RPC 必须版本化 + ADR/CCB。
- 不宣称 body 操作已产品化/已冻结。

**14. 回滚**

- undo 回滚；flag 关闭回 v1；copy/move 新身份可回滚；旧 fixture；不做破坏性迁移；
  不读时合成；删除失败零写。

**15. 开放决策**

1. body 身份与引用：BodyId/PartId/OutputRef；copy/move 是否新建身份/lineage。
2. 直改 vs FeatureOp 的操作归属；copy 是否保留 PartId/属性/材质。
3. 删除的 HITL 级别/被引用 body 的 in-use 守卫。
4. body 操作与装配 occurrence/Part Studio scope 的边界。
5. UI C-028 与 viewer C-023 的选择/显示边界；批量/AI。
6. 许可受限 body op 的 fail-closed 范围。

**16. 不宣称**

- 不宣称 body 删除/复制/移动已实现/已支持/已验收/已发布。
- 不宣称共享 B-018/C-028 完成等于本项完成。

---

### 3.7 `VIEW-STATE` — hide/show/isolate/section

- **family/domain**：EDIT/modeling-edit。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **任务粒度**：共享父任务 B-018（如后端持久化）/C-028；**无本行专属细任务**；
  不计入 NO-FINE-TASK，但必须细化。
- **是否需 ADR**：**是（条件性）**：若视图状态持久化/跨用户/进设计事实源，需 ADR；
  若仅 session-only/iTwin ViewState，则 AIRR + UI 门即可，但仍需明确边界。
- **预计影响仓**：web/viewer；可能 editor；预期无 native/backend 强依赖。

**1. 状态与范围**

- **范围**：隐藏/显示/隔离/剖切；显示状态，不进设计事实源；可 per-user/session。
- **非目标**：不把视图状态写成模型事实/第二棵树；不做 Config/Display State 替代；
  不做第二渲染平台；不做持久“UI 树 JSON”；不做 SolverCore。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；P-07；P-10 C-028；iTwin ViewState/display style；D12；
  D11 纳入范围；WBS/P-15。
- **验收（待验证，未执行）**：
  - 视图状态 e2e：hide/show/isolate/section 正确；不影响设计事实源/几何/参数。
  - 保存/重开：若持久化，按声明范围回读；若 session-only，重开不冒充持久。
  - 失败：无效选择/越权/不支持 section → 诊断；不得静默改模型。
- **证据目标**：E3 C-028；若持久化 E2；当前 0 证据。

**3. 参数/DTO**

- 无 C0 contract；无新 DTO；使用 iTwin `ViewState`/display style/session state。
- 若需持久化/跨用户，必须定义类型化 DisplayState DTO + scope/版本 + ADR；不得存 UI 树 JSON。
- 不新增模型身份/端口。

**4. 契约**

- `—`（C0 无 contract 映射）；P0-01 单一底座；D12 渲染边界。
- 视图状态不是设计事实；不得建立第二套状态权威；与 Config/Display State 的关系待定。
- 若新增持久化契约，必须 ADR/CCB + shared 版本化；默认 off。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—` |
| backend | `B-C8` → **B-018**（仅如持久化/服务端状态） | 若 session-only，则后端 N/A；边界待定 |
| UI | `C-C6` → **C-028** | 共享父任务；E3 |
| contract | 无 | 无 C0 contract；持久化需新建 |
| solver | 无 | 不涉及 SolverCore |

> 共享父任务不等于本项完成；C-027 不在本项。

**6. Solver**

- **无**。视图状态与约束求解无关；不调用 SolverCore。

**7. 身份/历史/ports**

- **身份**：不分配模型 ID；选择/显示状态按 session/per-user；不得用 featureId/BodyId 冒充
  视图状态身份。
- **历史**：默认不进文档 undo/历史；若持久化，需显式事务/版本，不与建模历史混用。
- **ports**：不新增/改变 FeaturePort；不影响 OutputRevision。

**8. 事务/undo**

- session-only：不进入文档事务/undo；用户可撤销/重置视图操作（若 UI 提供）不构成模型 undo。
- 持久化（若决定）：显式事务/undo，失败零写；默认 off；不得静默写模型。
- 读/渲染不触发 rebuild/写事务。

**9. 权限/审计**

- per-user/session 显示状态；不改变 ACL；跨用户共享需权限/策略；若持久化，审计。
- 不得通过视图状态隐藏越权数据；服务端 ACL 仍是唯一门。
- 日志不写敏感选择/数据。

**10. 测试证据（目标，未执行）**

- E3（C-028）：hide/show/isolate/section、保存/重开（按范围）、失败诊断。
- 若持久化：E2 后端/存储 + E3；否则 E3 only。
- 当前 none；不得 jsdom-only。

**11. AI/HITL**

- AI 可改变视图状态（读/显示），不写模型；可逆视图操作无需 HITL；
  批量/持久化/影响他人视图时需确认；AI 不得用视图状态掩盖越权/删除。

**12. 许可**

- 无 ACIS/内核；iTwin WebGL 显示；无第三方渲染；D12。

**13. 版本/default off**

- 无 contract/版本；v1 默认；新持久化/跨用户默认 off；1.92 不涉及。
- 若新增 DisplayState schema/RPC，必须版本化 + ADR/CCB；不得声称已冻结。

**14. 回滚**

- session-only：清除会话/重置视图；无数据迁移。
- 持久化：flag 关闭；DisplayState additive；旧读者忽略；删除/回滚；旧 fixture。

**15. 开放决策**

1. session-only vs 持久显示状态；per-user vs 文档级；与 Config/Display State 关系。
2. 是否真的需要 B-018 后端；C0 映射与 session-only 的冲突。
3. isolate/section 语义；hidden vs suppressed；section 是否影响测量/选择。
4. 多用户隔离/共享视图；保存视图/Named Views 是否本期（当前非目标）。
5. 视图状态的 undo/审计；AI 批量视图操作。
6. 不得另存 UI 树 JSON/第二状态权威的 enforcement。

**16. 不宣称**

- 不宣称视图状态已实现/已支持/已验收/已发布。
- 不宣称 persisted display state/多用户视图已产品化。

---

### 3.8 `SELECT-MEASURE` — selection/query/measure（含质量属性）

- **family/domain**：EDIT/modeling-edit。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **任务粒度**：N-124 + 共享父任务 B-018/C-028；**无本行专属细任务**；不计入
  NO-FINE-TASK，但必须细化。
- **是否需 ADR**：**是**：QuerySpec 持久化/`resolveQuerySpec`/质量属性 N-125/测量语义/
  选择身份需 ADR-MAP-06/17/18 + ADR（native/权限/证据）。
- **预计影响仓**：shared、web/viewer/editor、modeling-server、imodel-native（N-124/N-125）。

**1. 状态与范围**

- **范围**：选择集、Query 过滤器、测量（含质量属性）；读面不写；Query 解析
  fail-closed；测量含距离/角度/面积/体积/质量（具体语义待定）。
- **非目标**：不做第二选择代数/第二测量引擎；不依赖渲染网格/公差出质量金标；
  不做 Simulation；不做 SolverCore；不做静态集合持久化代替 QuerySpec。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；ADR-MAP-06 §2.2/2.3/2.5/6；ADR-MAP-17/18；ADR-MAP-14 §2.6
  （测量/质量不读 render tolerance）；P-07 Q4；P-10 C-028；D11；WBS/P-15。
- **验收（待验证，未执行）**：
  - 选择/测量 e2e；Query 过滤可诊断；读面零写。
  - Query：toggle/range/box-inside/box-crossing、filter/min/max、clear/反选、无序 digest
    稳定；0/1/>1/stale/ambiguous/unsupported fail-closed；无 fallback。
  - 测量：单位/精度/oracle 明确；质量属性读有效源几何，不读 render mesh/tolerance。
  - 失败：无效选择/越权/超复杂/不支持 → 诊断；零写。
- **证据目标**：E0/E1；E1+E2 N-124；E2 B-018；E3 C-028；质量属性 N-125 另行；当前 0 证据。

**3. 参数/DTO**

- 无 C0 contract/targetDto；`QuerySpec`/`SelectionSpec`/`SelectionInput`/
  `QueryResolutionV2`/`PersistentRefV2`（ADR-MAP-06）；`resolveQuerySpec` 请求/响应 DTO
  （ADR-MAP-17 §3.3/§3.4，默认 off）。
- 测量结果 DTO 未定义；质量属性依赖 N-125（候选，C0 未直接映射）需 AIRR 确认；
  不得把渲染网格/公差写进测量 DTO。
- 不新造第二 DTO；新字段/方法必须 ADR/CCB + 版本化。

**4. 契约**

- `—`（C0 无 contract）；ADR-MAP-06（Owner approved 契约草案，验收 not-run）；
  ADR-MAP-17（只读 RPC，默认 off）；ADR-MAP-18（持久化/schema，默认 off）。
- 选择身份/稳定序列化；QuerySpec 持久化；compiled refs cache-only；读时零合成。
- 测量/质量不得依赖 render/artifact tolerance；不得用 last-healthy 冒充 current。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | `N-C4` → **N-124** | Query faces/edges/vertices/point-in-body/ray；E1+E2 |
| kernel（候选） | **N-125** | 质量属性候选；C0 未直接映射；须 AIRR 确认并登记 |
| backend | `B-C8` → **B-018** | 建模编辑后端；共享父任务；E2 |
| UI | `C-C6` → **C-028** | 建模编辑 UI；共享父任务；E3 |
| contract | ADR-MAP-06/17/18 | Query/Selection/解析/持久化；无 C0 contract |
| solver | 无 | 不涉及 SolverCore |

> 无本行专属细任务；不得把 B-018/C-028 的共享完成当 SELECT-MEASURE 完成。
> `C-023`（viewer 选择）与 `C-028`（建模编辑 UI）边界需在 C-028 内确认。

**6. Solver**

- **无**。选择/Query/测量不是约束求解；不调用 SolverCore；N-124/N-125 是内核
  Query/质量属性，不是 SolverCore。质量属性若启用，必须单独登记 native op/许可/证据。

**7. 身份/历史/ports**

- **身份**：`PersistentRefV2` 14-kind；选择稳定序列化；不分配新 ID（读时）；compiled refs
  是 cache；不得用面积/下标/质心/nearest 作身份。
- **历史**：读面不写历史；若持久化 QuerySpec，需版本化记录/事务；不改变 `historyPosition`。
- **ports**：不新增/改变 FeaturePort；Query 解析不分配 OutputRevision；只读。

**8. 事务/undo**

- 选择/测量/Query 解析为只读：不打开写事务、不触发 rebuild、不分配 ID、不改 revision/
  journalSeq/undo/changeset；preview/compile 零写。
- 若 AI/用户保存 Query Variable/Selection 记录，则走对应写事务/undo，不在本行读路径。
- 失败零写；不得把 stale compiled refs 写回。

**9. 权限/审计**

- 读 ACL；`resolveQuerySpec` session token/sourceToken；复杂度/超时限制；不跨文档泄露。
- 测量结果受文档 ACL；不写日志敏感数据；审计解析失败/越权（如需要）。
- AI 同一 ACL；不得通过 query/measure 绕过权限。

**10. 测试证据（目标，未执行）**

- E0/E1：QuerySpec/SelectionSpec strict round-trip、有序/无序 digest、0/1/>1/stale/
  ambiguous/unsupported、无 fallback。
- E1+E2（N-124）：真实内核 Query；E2 B-018；E3 C-028 真栈 UI。
- 质量属性：N-125 单独 E1+E2，oracle/单位/精度；不读 render mesh。
- 当前 none；独立 runner；红测试登记。

**11. AI/HITL**

- AI 可读选择/Query/测量；只读无需 HITL；若保存 Query/Selection 或批量操作，走写事务/
  HITL；AI 不得自造选择/测量 API；不得用渲染结果冒充质量金标。

**12. 许可**

- N-124/N-125 必须在 Modeler+Polyhedra 授权内；N-125 在 P-15 标 **LICENSE-CHECK**，
  启用前需许可裁决；blocked-license 只 fail-closed；不引入 GPL solver；不做 Simulation；
  测量/质量不依赖未授权格式/库。

**13. 版本/default off**

- `resolveQuerySpec` 默认 off；1.0.6/1.0.7 投影默认 off；质量属性开关默认 off；
  1.92 Proposed；R2 未实现；v1 默认。
- 新 Query/测量 DTO/RPC 必须版本化 + ADR/CCB；不得静默启用；不宣称已冻结。

**14. 回滚**

- flag 关闭回 v1 选择/无 Query；compiled refs/cache 可丢弃；QuerySpec 持久化 additive；
  旧 fixture；不做读时合成；质量属性关闭回无质量测量。
- 失败回退只读旧路径；不把 stale 结果当 current。

**15. 开放决策**

1. QuerySpec 持久化/过滤语法（P-07 Q4）；选择身份与稳定序列化。
2. 质量属性 oracle/单位/精度；N-125 是否纳入本行/是否本期。
3. 测量语义（距离/角度/面积/体积/质量）与 UI 呈现；最小选择集。
4. `resolveQuerySpec` 默认 off/启用时点；R2/版本门。
5. C-028 vs C-023 viewer 选择边界；AI 批量/保存 Query 的 HITL。
6. 许可受限 Query/质量 op 的 fail-closed 范围。

**16. 不宣称**

- 不宣称 selection/query/measure/质量属性已实现/已支持/已验收/已发布。
- 不宣称 N-124/N-125 已交付；不宣称查询 RPC 已启用。

---

### 3.9 `CONFIG-PS` — Part Studio configurations/配置表/切换

- **family/domain**：CONFIG/configuration。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **是否需 ADR**：**是**。ConfigDefinition/ConfigInstance schema/版本、规则/可见性/删除清理、
  求值/cache/undo 需 ADR-MAP-13 + ADR/CCB（schema 冻结）。
- **预计影响仓**：shared、web、modeling-server；可能触及 BOM/材质/变量联动；无 SolverCore。

**1. 状态与范围**

- **范围**：Part Studio 配置定义/实例/配置表/切换；可求值、可撤销、可持久化；
  不写几何；不克隆 per-config 树。
- **非目标**：不做 Assembly 配置（3.10）；不做 BOM 服务；不做 Standard Content（D14）；
  不做 Simulation；不做第二配置 store/per-config 树。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；ADR-MAP-13（Owner approved 契约草案；验收 not-run）；
  ADR-MAP-04（ParamValue/表达式）、ADR-MAP-14（PartProperties/材质）；
  P-07；P-10 C-036；WBS/P-15 B-020/C-036。
- **验收（待验证，未执行）**：
  - 配置切换 e2e；不写几何；失败零写；保存/重开/undo 可回读。
  - 同一 VersionRef 下不同配置产生不同 suppression/param/variable 结果；无 active config
    保持单树。
  - 定义升级/旧选择/缺失/未知值无 head fallback；跨配置 resolution/cache 不串。
  - 删除 feature/变量/属性执行 reject 或显式 cascade preview；失败零写、undo 完整恢复。
- **证据目标**：E0/E1 ADR-MAP-13；E2 B-020；E3 C-036；AT-09/AT-16/AT-25 未运行。

**3. 参数/DTO**

- `ConfigDefinition { workspaceRef; configSchemaVersion; configDefinitionVersion;
  properties; rules; visibilityConditions; inputPropagations }`。
- `ConfigPropertyDef`：list（optionId/value/defaultOptionId）、range（number/length/angle,
  min/max/step/default）、checkbox（default）。
- `ConfigRule`：feature.suppression / feature.parameter（fieldKey）/ variable.override /
  part.property。
- `ConfigurationInstance { configDefinitionVersion; selectedValues[] }`；
  `ConfigContext` = unconfigured | configured；`resolvedConfigDigest`；`VersionRef`。
- `VisibilityCondition` 只控制配置输入在配置界面的可见性，**不是** feature suppression；
  feature 字段条件显示归 `FieldMetadata.conditional`。
- 无 registry targetDto；不新造并行 DTO；shared ABI 未冻结。

**4. 契约**

- `C-C1` + `C-003f`（配置契约子任务）+ ADR-MAP-13；Owner approved 契约草案，验收 not-run。
- 配置定义/选择/规则/可见性/传播均为版本化事实；`ConfigContext` 显式携带；禁止进程级
  “当前配置”；禁止 head fallback；禁止 per-config 特征树克隆。
- 配置切换不写几何/base params；只改变有效 ParamValue/suppression/投影。
- 删除清理 reject-if-referenced 或显式 cascade；preview 列出精确 rule IDs；原子/undo。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；配置不是内核能力 |
| backend | `B-C10` → **B-020** | 配置/在上下文后端；依赖 B-001（P-15）；装配侧 B-150；E2 |
| UI | `C-C8` → **C-036** | 配置/在上下文 UI；E3 |
| contract | `C-003f` + ADR-MAP-13 | 配置 schema/规则/实例 |
| solver | 无 | 不涉及 SolverCore |

**6. Solver**

- **无**。配置 overlay 不调用 SolverCore；若配置驱动的特征需要求解，归对应特征/草图行；
  本项不改变求解语义。

**7. 身份/历史/ports**

- **身份**：propertyId/optionId/ruleId 为稳定不透明 ID；name 只是显示名；复制/fork/import
  显式 remap；undo 恢复原 ID。
- **历史**：ConfigDefinition 版本化；ConfigurationInstance 由精确 `VersionRef` 定位；
  定义/选择/规则编辑走标准 command/journal；dirty closure 含配置依赖与 historyPosition。
- **ports**：feature/Output/Part 单套逻辑身份；不同配置产生不同 OutputRevision/artifact，
  不克隆树；`RefScope` 含 `configContext`；ports 不因配置改变身份。

**8. 事务/undo**

- 定义/规则/可见性编辑一次动作一个 undo 组；配置切换是显式命令/记录；不重写 base params；
  preview/commit 同一 validate→plan；失败零写；无半成功。
- 删除清理与规则修改同一原子设计写边界；undo/redo 同时恢复 target 与规则。
- 读配置/投影零写、不 rebuild。

**9. 权限/审计**

- 配置定义/规则/选择编辑沿用写租约/ACL；审计 actor/opId/VersionRef/ConfigContext；
  cascade cleanup HITL；AI 同权限/审计。
- 配置选择可能 per-user/共享；ACL 决定可见性；不得通过配置隐藏越权数据。

**10. 测试证据（目标，未执行）**

- E0/E1：ConfigDefinition/Instance/规则/默认/非法输入/版本 pin/无 head fallback。
- E2（B-020）：配置切换→求值/抑制/参数/可见性→保存/重开→undo；失败零写。
- E3（C-036）：真栈 UI；AT-09/AT-16/AT-25；独立 runner。
- 当前 none；不得 jsdom-only。

**11. AI/HITL**

- AI 定义/规则/选择必须显式携带 ConfigContext；definition 与 selection 分开；
  cascade cleanup/批量/破坏性操作 HITL；不得跨配置复用 receipt/整批假成功。
- AI 不得自造配置 API；同一租约/ACL/审计。

**12. 许可**

- 无 ACIS/内核直接能力；配置驱动的特征继承各自许可；不引入 Standard Content（D14）；
  Simulation 不用配置入口；无 SolverCore。

**13. 版本/default off**

- `configSchemaVersion`/`configDefinitionVersion` 版本化；ADR-MAP-13 契约未冻结；
  UI/配置功能默认 off；1.92 Proposed；R2 未实现；v1 默认。
- 新 schema/字段必须 ADR/CCB + 迁移/旧 fixture/回滚；不得静默启用。

**14. 回滚**

- flag 关闭回 v1/无配置；定义/实例记录版本化，旧实例保留；不 head fallback；
  迁移可回滚；旧 fixture；删除清理可 undo；不做破坏性迁移。
- 配置切换失败回退旧选择；不把 last-healthy 当 current。

**15. 开放决策**

1. ConfigDefinition/Instance schema/版本与 Onshape 对齐深度；shared ABI 冻结时点。
2. 求值/suppression/visibility 语义；默认配置是否必须按规则求值（ADR-MAP-13 要求是）。
3. 与 variable table、materials、BOM 的联动；PartProperties 投影。
4. 配置切换/规则编辑的 undo/审计；cascade cleanup 策略。
5. ADR-MAP-13 全部验收 not-run 的关闭条件；schema freeze ADR/CCB。
6. AI 配置工具/HITL；D14 Standard Content 排除；D12 材质配置边界。

**16. 不宣称**

- 不宣称配置定义/配置表/切换已实现/已支持/已验收/已发布。
- 不宣称 ADR-MAP-13 已验收/已冻结；不宣称 per-config 树/BOM 已产品化。

---

### 3.10 `CONFIG-ASM` — Assembly configurations

- **family/domain**：CONFIG/configuration。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **任务粒度**：共享父任务 B-020/C-036；**无本行专属细任务**；不计入 NO-FINE-TASK，
  但必须细化。
- **是否需 ADR**：**是**。装配配置范围/occurrence/mate 抑制/参数/传播/BOM 联动需
  ADR-MAP-13 + ADR-MAP-12 + ADR/CCB；不涉及 Mate 求解器。
- **预计影响仓**：shared、web、modeling-server；依赖 B-150；无 SolverCore。

**1. 状态与范围**

- **范围**：装配配置；occurrence/mate 的配置化切换与持久化；输入传播；
  与 BOM 的配置键联动（契约草案）。
- **非目标**：不做 Mate 求解/SolverCore 3D；不做 Simulation；不做 Standard Content（D14）；
  不做 BOM 服务/PDM；不做 per-config 树克隆。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；ADR-MAP-13；ADR-MAP-12（Mate/Assembly 边界，Draft）；
  P-06/P-14（装配细任务）；P-07/P-10 C-036；WBS/P-15 B-020/C-036；
  C-002（Assembly 规划矩阵，covered≠supported）。
- **验收（待验证，未执行）**：
  - 装配配置 e2e；occurrence/mate 抑制/参数随配置切换；失败零写。
  - 配置/版本精确 pin；无 head fallback；跨配置不串；BOM 键含 resolvedConfigDigest。
  - Standard Content 不出现；Simulation/Mate 求解不启动；输入传播冲突/循环/类型不符 fail-closed。
- **证据目标**：E0/E1；E2 B-020 + B-150；E3 C-036；当前 0 证据。

**3. 参数/DTO**

- 复用 ADR-MAP-13：ConfigDefinition/ConfigPropertyDef/ConfigRule/ConfigurationInstance/
  ConfigContext/resolvedConfigDigest/VersionRef。
- 装配侧 occurrence/mate 引用使用既有 `OccurrenceId`/Mate 引用契约；输入传播
  `propagationId/sourcePropertyId`、源 Document/Workspace/Version/ConfigDefinition、
  目标 Assembly typed input、类型/量纲/required 策略（ADR-MAP-13 §2.6）。
- 无 registry targetDto；不新造并行 assembly config DTO；P-06/C-002 的 Mate IR 不在本项。

**4. 契约**

- `C-C1` + `C-003f` + ADR-MAP-13 + ADR-MAP-12；配置定义/选择分离；显式 ConfigContext；
  VersionRef pin；禁止 head fallback；禁止名称匹配。
- 输入传播不回写源 Part Studio；只允许显式白名单输入；继承 actor/ACL/lease/audit/HITL。
- 不做 Mate 求解；SolverCore 3D/ASM-MATE 不在本项；Standard Content 排除。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；不做 Mate 求解 |
| backend | `B-C10` → **B-020** | 依赖 B-001/B-150（P-15）；共享父任务；E2 |
| UI | `C-C8` → **C-036** | 共享父任务；E3 |
| contract | `C-003f` + ADR-MAP-13 + ADR-MAP-12 | 装配配置/传播边界 |
| solver | 无 | SolverCore 3D/ASM-MATE 不在本项 |

> 无本行专属细任务；不得把 CONFIG-PS 的完成当 CONFIG-ASM 完成；不得把 B-150 装配
> 实例完成当配置完成。

**6. Solver**

- **无**。配置切换不调用 Mate 求解/SolverCore；ASM-MATE/NS-008..012 不在本项；
  不做 Simulation。

**7. 身份/历史/ports**

- **身份**：Config property/option/rule ID 稳定；occurrence/mate 引用持久；配置不克隆
  per-config 树；`ConfigContext` 进入 RefScope。
- **历史**：ConfigDefinition 版本；ConfigurationInstance VersionRef；occurrence/mate
  抑制/参数随配置；不改变 base 历史序；dirty closure 含配置/装配依赖。
- **ports**：occurrence/mate 端口/引用不因配置重排；OutputRevision/artifact per config；
  不把配置组合数当 occurrence 数量。

**8. 事务/undo**

- 配置定义/规则/选择编辑一次动作一个 undo；occurrence/mate 抑制/参数切换显式命令；
  失败零写；preview/commit 同一 plan。
- 输入传播/配置切换不在源文档写；跨文档写拒绝；原子/可回滚。
- 读配置/BOM 投影零写；不触发 Mate 求解。

**9. 权限/审计**

- 装配/源文档 ACL/写租约；配置/传播编辑审计；cascade cleanup HITL；actor 归因。
- 跨文档传播必须有显式授权；不得借配置写另一文档；AI 同权限/审计。

**10. 测试证据（目标，未执行）**

- E0/E1：装配配置 DTO/版本 pin/传播冲突/类型/循环；E2 B-020+B-150；E3 C-036。
- 真栈：配置切换/occurrence/mate 抑制/参数/BOM 键；失败零写；无 Mate 求解。
- 当前 none；独立 runner；不得 jsdom-only。

**11. AI/HITL**

- AI 配置选择/定义/传播需显式 ConfigContext；破坏性抑制/批量/传播 HITL；
  不得启动 Mate 求解/Simulation；不得引入 Standard Content；同一 toolId/租约/审计。

**12. 许可**

- 无 SolverCore/ACIS 新能力；配置驱动特征继承各自许可；Standard Content 排除（D14）；
  Simulation out-of-scope；无 GPL solver。

**13. 版本/default off**

- ADR-MAP-13 未冻结；Assembly config UI/功能默认 off；1.92 Proposed；R2 未实现；
  v1 默认；新 schema/RPC 必须版本化 + ADR/CCB。
- 不宣称装配配置已产品化/已冻结。

**14. 回滚**

- flag 关闭回无装配配置；定义/实例版本化；旧选择保留；不 head fallback；
  输入传播可撤销/回滚；旧 fixture；无破坏性迁移。

**15. 开放决策**

1. 装配配置范围：occurrence/mate 抑制/参数；与 P-14/B-150 细任务边界。
2. BOM/Config 联动；配置组合数与 occurrence 数量分离。
3. D14 Standard Content 排除；Simulation/Mate 求解不启动。
4. 输入传播（ADR-MAP-13 §2.6）与跨文档权限/循环/多源冲突。
5. 配置切换 undo/审计；AI 配置/HITL。
6. C-036 中 CONFIG-PS/CONFIG-ASM 的 UI 边界与专属任务细化。

**16. 不宣称**

- 不宣称装配配置/传播/BOM 联动已实现/已支持/已验收/已发布。
- 不宣称 Mate 求解/SolverCore 3D/Standard Content 已启用；不宣称 C-002 已验收。

---

### 3.11 `MATERIAL-APPEARANCE` — Material/Appearance

- **family/domain**：RENDER/material。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **是否需 ADR**：**是**。材料/外观 schema、MaterialRef 版本、材料库、PBR 映射、
  面/体优先级、配置联动、资产许可需 ADR/CCB；ADR-MAP-14 仅提供契约草案。
- **预计影响仓**：shared、web/viewer、modeling-server；iTwin WebGL；无 ACIS 材质模块。

**1. 状态与范围**

- **范围**：body/face 材质、外观库、材质属性（颜色/纹理/透明度/粗糙度/金属度等）；
  按 PartId 持久赋值；配置联动；显示投影。
- **非目标**：不做离线渲染/DanQing/第二 PBR 管线（D12）；不把材料存成自由字符串；
  不建第二持久外观状态；不把 session bodyColors 固化；不做 ACIS 材质模块；
  不引入未授权材料库/资产。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；ADR-MAP-14 §2.1/§2.2/§2.6（Owner approved 契约草案；验收 not-run）；
  ADR-MAP-13（配置）；ADR-MAP-04（单位）；P-08；P-10 C-029；D12；WBS/P-15 B-019/C-029。
- **验收（待验证，未执行）**：
  - 材质应用 e2e；保存/重开可回读；body/face 级；配置联动。
  - MaterialRef 完整（libraryId/version/materialId）；拒绝自由字符串；密度/单位/质量
    fail-closed；外观 assignment 不拥有模型事实。
  - 无离线/第二管线；视觉截图非像素级；渲染细化不改变质量/BOM 金标。
- **证据目标**：E0/E1 ADR-MAP-14；E2 B-019；E2 artifact + E3 C-029；当前 0 证据。

**3. 参数/DTO**

- `MaterialRef { libraryId; version; materialId }`（材料物理属性；版本化库）。
- `PartPropertiesRecord { partId; scope; propertySchemaVersion; ...; material?:
  MaterialRef; customProperties }`；外观 assignment 以 `PartId` 为 owner，引用版本化
  appearance 资源（颜色/纹理/透明度/粗糙度/金属度等）；带 scope/revision/config。
- `ArtifactDisplayMetadata { sourceOutputRef; tessellation {chordTolerance, angleTolerance};
  tessellatorVersion }`（显示/网格化元数据；不是 Material/Tolerance）。
- 无 registry targetDto；不新造第二外观 DTO；session-only `bodyColors` 不固化。
- **注意**：材料/外观字段名在 shared 中未冻结；上述为契约草案形状，不是已实现 ABI。

**4. 契约**

- `C-C1`；ADR-MAP-14 §2.2（材料引用与外观分离）；ADR-MAP-13（配置投影）；
  ADR-MAP-04（单位/量纲）。
- 材料/外观是模型元数据/投影，不是几何事实；不进入内核；不由 ACIS 材质模块承担；
  不做第二持久状态；渲染只是 projection plane。
- 质量/BOM 消费同一 MaterialRef；库版本/密度/单位缺失 fail-closed；不得按名称猜材料/
  默认密度；last-healthy 不得冒充 current。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—`；材料不进几何内核 |
| backend | `B-C9` → **B-019** | 材质/外观后端（body/face/库/属性；iTwin WebGL）；E2 |
| UI | `C-C7` → **C-029** | 材质/外观/渲染 UI/viewer；E2 artifact + E3 |
| 配置联动 | `B-C10`/`B-020` + `C-036` | 配置切换材料/外观；与 P-07 协同 |
| solver | 无 | 不涉及 SolverCore |

> `C-029` 与 `RENDER-ITWIN` 共享；本项验材质赋值/回读/无第二状态，不把渲染截图当
> 材质验收。D12 是边界，不是能力项。

**6. Solver**

- **无**。材质/外观不涉及约束求解/SolverCore；不做 Simulation；质量属性归测量/内核，
  不是本项求解。

**7. 身份/历史/ports**

- **身份**：`PartId` 是属性/外观 owner；不得用 BodyRef/BodyId/ECInstanceId 代替；
  MaterialRef 版本化；appearance 资源版本化；Pattern 实例覆盖用 FeatureInstanceId/path，
  不用 instanceIndex。
- **历史**：材料/外观 assignment 版本化/scope/revision/config；不另存第二事实源；
  pattern 复制/覆盖跨 rebuild/reorder/undo/cold-open 稳定。
- **ports**：不新增/改变 FeaturePort；外观是 PartId 投影；不影响 OutputRevision 身份。

**8. 事务/undo**

- 赋材质/清除/切换走标准事务；一次动作一个 undo；失败零写；保存/重开可回读。
- 配置切换材质/外观属于配置命令；不重写 base params；preview/commit 同一 plan。
- 读材质/渲染不触发 rebuild/写事务；session-only 显示不持久化。

**9. 权限/审计**

- 写租约/ACL；材料库访问/赋材质审计；actor 归因；材料资产许可/分发受控。
- 截图/导出可能含受版权材料；按 ACL/许可；日志不写敏感资产/密钥。
- AI 赋材质同一权限/审计；批量/替换 HITL。

**10. 测试证据（目标，未执行）**

- E0/E1：MaterialRef/PartProperties/appearance assignment/配置投影/单位/密度/非法输入。
- E2（B-019）：body/face 赋值→iTwin 显示→保存/重开→undo；无第二状态。
- E2 artifact + E3（C-029）：viewer/UI、材质库、面选择；视觉截图非像素级。
- 质量/BOM：材质引用/密度/单位；不读 render tolerance；独立 runner；当前 none。

**11. AI/HITL**

- AI 可通过同一 toolId 赋材质/外观；批量/替换/配置联动需 preview→确认→提交；
  不得自造第二材质 API；不得引入未授权资产；审计 actor。
- AI 不得把 session bodyColors 当持久事实。

**12. 许可**

- 材料库内容/编辑器/分发/资产许可独立登记；未授权材料/纹理/字体不得引入；
  ACIS 材质模块不使用（平台冲突/非授权）；D12 只经 iTwin WebGL；无离线/DanQing。
- 质量/BOM 的密度/单位数据需可审计许可。

**13. 版本/default off**

- appearance schema/MaterialRef 版本化；材质 UI 默认 off；1.92 Proposed；R2 未实现；
  v1 默认；新 schema/字段必须 ADR/CCB + 迁移/旧 fixture/回滚。
- 不宣称材料库/外观 ABI 已冻结/已产品化。

**14. 回滚**

- flag 关闭回无材质/旧显示；assignment additive；可清除/恢复旧外观；session bodyColors
  不持久；旧 fixture；不做破坏性迁移；不读时合成。

**15. 开放决策**

1. 材料库/外观 schema 与 Onshape 对齐深度（P-08 Q1）。
2. PBR 属性到 iTwin 的映射；纹理/贴图支持范围（Q2）。
3. 面级/体级赋值优先级/继承（Q3）；pattern 覆盖。
4. 配置联动与材质覆盖（Q4）；与 CONFIG-PS/ASM 的边界。
5. 截图/导出是否本期（Q5）；视觉基线范围。
6. 材料资产许可（Q6）；库分发/编辑器是否另行立项。
7. D12 边界；无 ACIS 材质模块；质量/BOM 消费 MaterialRef 的验收。

**16. 不宣称**

- 不宣称材质/外观/材质库已实现/已支持/已验收/已发布。
- 不宣称 PBR/纹理/离线渲染/DanQing 已接入；不宣称材料资产许可已清。

---

### 3.12 `RENDER-ITWIN` — Render（iTwin WebGL 视口渲染/截图）

- **family/domain**：RENDER/render。
- **来源/状态**：C-C0 生成 ID；**Draft/Proposed**；Owner 未签字；不是批准/实现/证据。
- **任务粒度**：共享父任务 C-029；**无本行专属细任务**；不计入 NO-FINE-TASK，
  但必须细化。**无 backend/kernel 任务**。
- **是否需 ADR**：**否（仅 iTwin WebGL 视口）**；若新增截图/导出格式、离线/第二管线、
  自定义 PBR 或存储/分享，**必须 ADR**，且 D12 默认排除离线/DanQing。
- **预计影响仓**：web/viewer；无 backend/native；无 iTwin fork 预期。

**1. 状态与范围**

- **范围**：iTwin WebGL 视口渲染/截图；只作为 iTwin 渲染结果；无第二渲染管线。
- **非目标**：**不做离线渲染、DanQing、自定义 PBR 管线、第二渲染平台**（D12）；
  不做 Drawing/HLR；不做截图云端存储/分享（未决）；不做 Simulation；不做 Standard Content。
- **状态**：C0 `covered` 计划覆盖；`planned`；非 supported。

**2. 参考与验收**

- **参考**：C-C0 行；D12；P-08；P-10 C-029；iTwin WebGL viewport；WBS/P-15；
  无 C0 contract。
- **验收（待验证，未执行）**：
  - 视口渲染/截图 e2e；截图来源为 iTwin WebGL；无第二管线。
  - 保存/重开/视图状态按范围；截图不改变模型事实。
  - 失败：不支持格式/越权/渲染失败 → 诊断；不得假成功。
- **证据目标**：E2 artifact + E3 C-029；视觉截图非像素级；当前 0 证据。

**3. 参数/DTO**

- 无 C0 contract/targetDto；无模型 DTO；使用 iTwin `ViewState`/viewport/screenshot API。
- 截图/导出元数据（格式、分辨率、来源 output revision、view/camera）未定义；若启用
  另行 ADR/contract；不得把截图当几何/测量金标。
- 不新增模型身份/端口。

**4. 契约**

- `—`（C0 无 contract）；D12 唯一渲染路径；P0-01 单一渲染底座。
- 不做第二渲染平台/离线/DanQing/自定义 PBR；截图只是 iTwin 输出；不建立第二状态权威。
- 若新增截图 RPC/存储/分享，必须 ADR/CCB + 版本化 + ACL；默认 off。

**5. 任务（kernel/backend/UI/contract/tooling）**

| 层 | 任务 | 说明 |
|---|---|---|
| kernel | 无 | C0 `—` |
| backend | 无 | C0 `—`；无后端任务 |
| UI | `C-C7` → **C-029** | 材质/外观/渲染 UI/viewer；共享父任务；E2 artifact + E3 |
| contract | 无 | 无 C0 contract；截图/导出需新建 |
| solver | 无 | 不涉及 SolverCore |

> 无本行专属细任务；不得把材质验收当渲染/截图验收；不得用 C-029 的材质部分
> 冒充 RENDER-ITWIN 完成。

**6. Solver**

- **无**。渲染/截图与约束求解无关；不调用 SolverCore。

**7. 身份/历史/ports**

- **身份**：无模型身份；截图来源可引用 `OutputRef`/view revision；不得把截图当身份/
  设计事实。
- **历史**：截图/视图状态不进入设计历史/undo；若保存截图，另行文件/记录 + 版本/ACL。
- **ports**：不新增/改变 FeaturePort；不影响 OutputRevision。

**8. 事务/undo**

- 截图/视口渲染不打开模型写事务、不触发 rebuild/undo；失败零写。
- 截图导出若写文件/存储，按文件/存储事务与 ACL；不回写模型。
- 视图/相机状态 session-only；持久化需 ADR。

**9. 权限/审计**

- 渲染内容受文档 ACL；截图/导出/分享需 ACL + 审计（若启用）；不得泄露越权数据。
- 不写密钥/私有路径；截图元数据不含敏感数据。
- AI 截图同 ACL；导出文件 HITL（若启用）。

**10. 测试证据（目标，未执行）**

- E2 artifact：viewer 构建产物冒烟、iTwin WebGL 渲染。
- E3（C-029）：真栈 UI 视口渲染/截图；视觉截图非像素级；无第二管线。
- 当前 none；不得 jsdom-only；独立 runner。

**11. AI/HITL**

- AI 可读视口/截图；只读无需 HITL；若导出/分享/存储，HITL + ACL；不得用截图
  冒充几何/测量/质量结果；不得引入第二渲染管线。

**12. 许可**

- iTwin WebGL；无 DanQing/离线；截图/资产/字体许可需登记；不引入未授权渲染器/
  材质/贴图；D12 固定。

**13. 版本/default off**

- 无 contract/版本；UI/截图功能默认 off；1.92 不涉及；无 release；
  若新增 RPC/格式/存储，必须版本化 + ADR/CCB。
- 不宣称渲染/截图已产品化/已冻结。

**14. 回滚**

- flag 关闭回 v1 视口；截图功能可关闭；无模型数据迁移；导出文件可删除；
  不读时合成；不做破坏性迁移。

**15. 开放决策**

1. 截图/导出的范围/格式/分辨率/是否本期；是否仅 iTwin 视口。
2. 视图状态与截图的关系；是否保存视图/Named Views（当前非目标）。
3. D12 固定：不做离线/DanQing/第二管线；不得作为“可选”。
4. 截图存储/分享/ACL/审计；资产/字体许可。
5. 性能/视觉基线（非像素级）；大模型不承诺。
6. C-029 内材质/渲染的 UI 边界；RENDER-ITWIN 专属细化任务。

**16. 不宣称**

- 不宣称视口渲染/截图已实现/已支持/已验收/已发布。
- 不宣称离线渲染/DanQing/第二 PBR 管线/导出格式已支持。

---

## 4. 任务映射总表（12 项）

> 任务 ID 只来自 WBS 附录 B / P-15 / C-C0；不新造。`C-024`/`C-027` 属 FT-READ/FT-EDIT，
> 不在本卷；`B-124`/`B-125` 属 INCONTEXT，不在本卷。

| ID | kernel | backend | UI | contract/tooling | solver | 细任务状态 | 证据目标 |
|---|---|---|---|---|---|---|---|
| `PartStudio/variable` | 无 | B-122 | C-045 | C-007/C-008/C-010 | 无 | 明确 | E0/E1 + E2 + E3 |
| `PartStudio/query_variable` | N-124 | B-123 | C-045 | C-007/C-008/C-010 | 无 | 明确 | E0/E1 + E1/E2 + E2 + E3 |
| `PartStudio/tag` | 无 | B-C1（包） | C-C4（包） | C-007/C-010 候选 | 无 | **NO-FINE-TASK** | 无专属路径 |
| `PartStudio/variable_table` | 无 | B-122 | C-045 | C-007/C-010 | 无 | 共享父任务；专属交互 TBD | E0/E1 + E2 + E3 |
| `EDIT-FEATURE` | 无 | B-018 | C-028 | C-C1a/C-026 | 无 | 明确 | E0/E1 + E2 + E3 |
| `EDIT-BODY` | 无 | B-018 | C-028 | C-C1a | 无 | 共享父任务 | E0/E1 + E2 + E3 |
| `VIEW-STATE` | 无 | B-018（条件） | C-028 | 无（持久化需新建） | 无 | 共享父任务 | E3；E2 条件 |
| `SELECT-MEASURE` | N-124；N-125 候选 | B-018 | C-028 | ADR-MAP-06/17/18 | 无 | 共享父任务 | E0/E1 + E1/E2 + E2 + E3 |
| `CONFIG-PS` | 无 | B-020 | C-036 | C-003f + ADR-MAP-13 | 无 | 明确 | E0/E1 + E2 + E3 |
| `CONFIG-ASM` | 无 | B-020（依赖 B-150） | C-036 | C-003f + ADR-MAP-13 + ADR-MAP-12 | 无 | 共享父任务 | E0/E1 + E2 + E3 |
| `MATERIAL-APPEARANCE` | 无 | B-019 | C-029 | C-C1 + ADR-MAP-14 | 无 | 明确 | E0/E1 + E2 + E2 artifact + E3 |
| `RENDER-ITWIN` | 无 | 无 | C-029 | 无 | 无 | 共享父任务 | E2 artifact + E3 |

**边界补充**

- `B-122` 同时服务 `PartStudio/variable` 与 `PartStudio/variable_table`；但两行验收不同，
  不得互相冒充。
- `B-018` 同时服务 EDIT-FEATURE/EDIT-BODY/VIEW-STATE/SELECT-MEASURE；但每行需独立
  E2/E3 证据；不得用一次“编辑 e2e”覆盖四行。
- `B-020` 同时服务 CONFIG-PS/CONFIG-ASM；CONFIG-ASM 另依赖 B-150；不得互相冒充。
- `C-029` 同时服务 MATERIAL-APPEARANCE/RENDER-ITWIN；材质验收不等于渲染/截图验收。
- `C-045` 同时服务变量/查询变量/变量表；变量表专属交互需在 C-045 内确认。
- `C-028` 不包含树编辑 C-027；FT-EDIT 不在本卷。
- `N-124` 是 Query 内核，不是 SolverCore；`N-125` 质量属性候选需独立确认/许可/证据。

---

## 5. 跨项对照：身份/历史/ports、事务/undo、权限/审计

| ID | 身份/历史/ports 要点 | 事务/undo 要点 | 权限/审计要点 |
|---|---|---|---|
| variable | `variableId`（canonical 未决）；history 行；无 port | FeatureOp；一次动作一 undo；CSV 批量策略 TBD；失败零写 | 写租约/ACL；变量/导入审计；AI 同边界 |
| query_variable | `QueryVariableId`；name 绑定；history 行；无 port | FeatureOp；dirty closure；查询解析只读零写 | 写租约/ACL；session token；查询审计 |
| tag | Tag 身份/schema 未定；metadata vs history 行；无 port | 持久化则标准事务/undo；删除/批量 preview；session-only 不写 | 写租约/ACL；标签/属性审计；许可 |
| variable_table | 表行非身份；变量行用 variableId；Assembly scope 未定 | 单条 undo；CSV 原子/preview；Variable Studio 只读 | PS/Assembly scope ACL；导入审计 |
| EDIT-FEATURE | featureId/FeatureInstanceId；ports/OutputRef 稳定；historyPosition | 一次编辑一 undo；preview=commit；失败零写；冷重建 | 写租约/ACL；编辑/依赖修复审计；HITL |
| EDIT-BODY | BodyId/PartId/OutputRef；copy/move 身份未定；ports 影响 | 一动作一 undo；删除 HITL；失败零写 | 写租约/ACL；删除/复制/移动审计 |
| VIEW-STATE | 无模型身份；session/per-user；无 history/ports | 不进模型 undo；持久化需新事务；读零写 | per-user 显示；不改变 ACL；持久化才审计 |
| SELECT-MEASURE | PersistentRefV2/QuerySpec；读时零分配；无 ports | 只读无事务/undo；compile 零写；保存记录另计 | 读 ACL；token/复杂度；测量数据不泄露 |
| CONFIG-PS | property/option/rule ID；ConfigDefinition 版本；ConfigContext | 定义/规则一 undo；切换显式命令；失败零写；cleanup 原子 | 写租约/ACL；配置/cleanup 审计；HITL |
| CONFIG-ASM | occurrence/mate 引用 + ConfigContext；不克隆树 | 配置切换显式命令；失败零写；无 Mate 求解 | 装配/源文档 ACL；传播/配置审计 |
| MATERIAL-APPEARANCE | PartId owner；MaterialRef 版本；appearance 资源版本；无 port | 赋值/清除一 undo；保存/重开；失败零写 | 写租约/ACL；材料赋值/库访问审计；资产许可 |
| RENDER-ITWIN | 无模型身份；OutputRef/view 来源；无 port | 截图不写模型；导出文件另计；失败零写 | 文档 ACL；导出/分享审计（若启用） |

---

## 6. 测试证据计划（全部未执行）

### 6.1 证据层与最低要求

| 能力类型 | 最低证据 | 本卷适用 |
|---|---|---|
| shared 契约/DTO/parser | E0 + E1 | 变量/查询变量/配置/材质/Query |
| native op/kernel | E1 + E2 | N-124；N-125 如启用 |
| backend 特征/evaluator | E2 | B-018/B-019/B-020/B-122/B-123 |
| web UI/工具（用户可见） | E3 | C-028/C-029/C-036/C-045 |
| editor/viewer | E2 artifact + E3 | C-029；VIEW-STATE/RENDER |
| AI/MCP/Harness | E1 schema + E3 | 本卷不生成 schema；AI 复用现有 toolId |
| SolverCore | E1 + E2 | **本卷不适用** |

### 6.2 12 项证据路径（计划）

| ID | E0/E1 | E2 | E3 | 当前 |
|---|---|---|---|---|
| variable | 变量 DTO/parser/名称/单位/循环 | B-122 | C-045 | none |
| query_variable | QuerySpec/QueryVariableRow/parser | N-124 + B-123 | C-045 | none |
| tag | Tag schema（待建） | 无专属任务 | 无专属任务 | none/无路径 |
| variable_table | 表 DTO/CSV parser/pin | B-122 | C-045 | none |
| EDIT-FEATURE | C-C1a/FeatureOp | B-018 | C-028 | none |
| EDIT-BODY | C-C1a/body refs | B-018 | C-028 | none |
| VIEW-STATE | 无 contract | B-018（若持久化） | C-028 | none |
| SELECT-MEASURE | Query/Selection/measurement（待定） | N-124 + B-018 | C-028 | none |
| CONFIG-PS | ADR-MAP-13 DTO/规则 | B-020 | C-036 | none |
| CONFIG-ASM | ADR-MAP-13/12 DTO/传播 | B-020 + B-150 | C-036 | none |
| MATERIAL-APPEARANCE | ADR-MAP-14 MaterialRef/assignment | B-019 | C-029（+E2 artifact） | none |
| RENDER-ITWIN | 无 contract | 无 backend | C-029（+E2 artifact） | none |

### 6.3 证据记录 schema（P-12 §2.2，摘要）

每条 E2/E3 必填：`evidenceId`、`level`、`taskId`/`capabilityId`、`repo`/`package`、
`commitSha`、`bundleHash`、`nativeAddonDigest`（native）、`composeProject`、`ports`、
`volumes`/`seed`、`artifactMode`（条件）、`command`/`testIds`、`redTestIds`、
`logs`/`screenshots`/`trace`、`runner`/`signer`、`timestamp`/`result`、`environment`。

**规则**：E2/E3 由 Q1/独立 runner 执行并签收；实现 Owner 不自证；红测试显式；
无真栈结果不得标记完成；C0 `covered`/registry `doc-explicit`/`planned` 不是证据。

### 6.4 NO-FINE-TASK 证据限制

- `PartStudio/tag` 无专属任务/证据路径；在 WBS/P-15 归位前 **不得** 安排 E2/E3 验收，
  不得借用 B-122/C-045 的 evidenceId。
- 6 项共享父任务（variable_table、EDIT-BODY、VIEW-STATE、SELECT-MEASURE、CONFIG-ASM、
  RENDER-ITWIN）必须各自登记 evidenceId/taskId；共享父任务的 evidence 不能自动覆盖本行。

---

## 7. 版本/default off/回滚总表

| ID | 版本/契约 | default off | 回滚 |
|---|---|---|---|
| variable | C-C1；registry 0/0；1.92 Proposed | 变量/变量表 UI off；v1 默认 | flag off；additive；旧 fixture；CSV 事务回滚 |
| query_variable | C-C1；ADR-MAP-06/17/18；0/0 | `resolveQuerySpec` off；query variable off | flag off；compiled refs 丢弃；旧 schema |
| tag | C-C1；0/0；无 DTO | 无任务/无启用 | 持久化则 flag off/additive；session 不写 |
| variable_table | C-C1；0/0 | 表/CSV/Variable Studio off | flag off；CSV 导入回滚；旧 fixture |
| EDIT-FEATURE | C-C1a；v1 默认；v2 internal | 新编辑语义/批量 off | undo；v1；additive；无迁移 |
| EDIT-BODY | C-C1a；v1 默认 | 新 body 语义 off | undo；v1；additive |
| VIEW-STATE | 无 contract | UI flag off；持久化 off | 清除会话；持久化 flag off |
| SELECT-MEASURE | 无 C0 contract；ADR-MAP-06/17/18 | 查询 RPC/质量属性 off | compiled refs 丢弃；旧路径；无迁移 |
| CONFIG-PS | C-C1+C-003f+ADR-MAP-13 | 配置 UI off | 版本 pin；旧实例；无 head fallback |
| CONFIG-ASM | C-C1+C-003f+ADR-MAP-13/12 | 装配配置 off | 版本 pin；旧选择；传播回滚 |
| MATERIAL-APPEARANCE | C-C1+ADR-MAP-14 | 材质 UI off | 清除赋值；旧外观；无第二状态 |
| RENDER-ITWIN | 无 contract；D12 | 截图/导出 off；视口 v1 | 关闭功能；无模型数据 |

**共同规则**：任何新 schema/字段/RPC 必须版本化 + ADR/CCB + 迁移/旧 fixture/回滚；
不得读时合成/回填/head fallback；不得依赖 eviction 隔离配置/材质；不得把 stale/
last-healthy 当 current；不得默认启用。

---

## 8. 许可与排除边界

### 8.1 许可

- **ACIS**：只允许 Modeler + Polyhedra；未授权/`blocked-license` 能力（含 STEP/IGES/
  healing/defeaturing 等）只 fail-closed/负例，不得接线/不得计入 supported/conformance。
- **SolverCore**：本卷 12 项均不涉及；不得把 N-124/N-125 Query/质量属性当 SolverCore；
  不引入 GPL/LGPL solver；D10 姿态不改变 P0-09。
- **材质/资产**：材料库/外观/纹理/字体/截图资产许可独立登记；未授权资产不得引入；
  不使用 ACIS 材质模块；D12 只 iTwin WebGL。
- **Standard Content**：D14 排除；不提供标准件库/插入入口；Tag 的
  `customStandardContent` 不授权；CONFIG-ASM/BOM 不得借道。
- **渲染**：iTwin WebGL only；无 DanQing/离线/自定义 PBR/第二平台。
- **格式/互操作**：本卷不含 STEP/IGES/healing/图纸导出；不得以截图/材质/配置导出
  借道未授权格式。

### 8.2 排除项

| 项 | 处置 |
|---|---|
| Drawing | deferred；不在本卷 |
| FeatureScript | excluded（D11 #6）；不在本卷 |
| PDM/Release | out-of-scope（D2）；不在本卷 |
| Simulation/运动学/动力学 | out-of-scope（D2）；不在本卷 |
| Standard Content | excluded（D14）；不在本卷 |
| Flex PCB | excluded（D13）；不在本卷 |
| DanQing/离线渲染 | excluded（D12）；不在本卷 |

---

## 9. 评审结论（模板，未批准）

| 评审项 | 结果 |
|---|---|
| 复用矩阵完成 | **卷级 Proposed；逐项完整 AIRR 仍需评审**（不宣称完成） |
| 跨仓影响明确 | **已识别（Proposed）**；shared→backend→web/native 配对待 CCB/发布门 |
| P0 例外已登记 | **无新增例外**；如后续需要，必须登记 `docs/architecture/EXCEPTIONS.md`，不得只写在 AIRR |
| ADR | **需按逐项开放决策执行**；当前 0 个 ADR 因本卷被批准/冻结 |
| Owner 签字 | **空白/无正式签字栏**；卷文档获 Owner 文档/方向批准（第二轮），不代替 ARB/CCB |
| 结论 | **Draft / Proposed — 未批准；不得开工** |

**开工前必须关闭（至少）**

1. `PartStudio/tag`：WBS/P-15 细任务归位、Tag schema/身份/属性列/方向引用 ADR、D14 边界。
2. `PartStudio/query_variable`/`SELECT-MEASURE`：QuerySpec 持久化、`resolveQuerySpec`
   默认 off/启用门、N-124/N-125 许可与证据、1.92/CCB 状态。
3. `CONFIG-PS`/`CONFIG-ASM`：ADR-MAP-13 schema/版本/验收（not-run）、B-020/B-150
   边界、BOM/Standard Content 边界。
4. `MATERIAL-APPEARANCE`：材料/外观 schema、MaterialRef/PBR 映射、资产许可、D12。
5. `EDIT-FEATURE`/`EDIT-BODY`：依赖修复/body 身份/undo/HITL、v1/v2 边界。
6. `VIEW-STATE`：session-only vs 持久化、是否需要 B-018、Config/Display State 边界。
7. `RENDER-ITWIN`：截图/导出范围、D12 固定边界、C-029 专属细化任务。
8. 全部：证据计划（P-12）、独立 runner、版本/default off/回滚、跨仓配对、CCB/ARB。

---

## 10. 开放决策汇总

### 10.1 逐项开放决策索引

| ID | 首要开放决策 |
|---|---|
| variable | `variableId` canonical；Variable Studio/跨文档；CSV；`any`；位置/rename；UI/AI |
| query_variable | QuerySpec 持久化；N-124 语义；canonical/deferred；dirty closure；rename/move；UI |
| tag | **NO-FINE-TASK 归位**；Tag schema/身份；D14；B-130/B-131 依赖；删除/级联；许可 |
| variable_table | PS/Assembly scope；Variable Studio pin；CSV；与 Config/Material；跨文档；C-045 |
| EDIT-FEATURE | dependency repair 归属；undo 组；C-027 边界；直改 vs FeatureOp；in-use；HITL |
| EDIT-BODY | body 身份；copy/move 新身份；直改 vs FeatureOp；删除 HITL；批量；许可 |
| VIEW-STATE | session vs 持久；per-user vs 文档；Config/Display State；B-018；undo；多用户 |
| SELECT-MEASURE | QuerySpec 持久化；选择身份；质量属性 N-125/oracle；测量语义；RPC 门；UI |
| CONFIG-PS | Config schema/版本；求值/抑制/可见性；变量/材质/BOM；undo；ADR 验收；AI |
| CONFIG-ASM | 装配配置范围；BOM；D14；P-14/B-150；传播；undo；UI 边界 |
| MATERIAL-APPEARANCE | 材料库/schema；PBR 映射；面/体优先级；配置联动；截图/导出；资产许可；D12 |
| RENDER-ITWIN | 截图/导出范围/格式；视图状态；D12；存储/分享/ACL；视觉基线；C-029 细化 |

### 10.2 跨项开放决策

1. **1.92/CCB**：CCB-20261211-003 签收与 `INTERFACE-FREEZE-MATRIX` 状态统一；
   在统一前不得宣称冻结。
2. **registry 和解**：126/122/153 + NR-001..010；X-010b；X 行 targetDto 不是冻结 ABI。
3. **R2 应用层版本门**：未实现；不得默认 v2 载荷安全；backend 不得向旧 web 静默下发 v2。
4. **证据执行**：E2/E3 独立 runner/隔离栈/端口/seed/证据 schema；当前 0 执行。
5. **WBS 细化**：Tag NO-FINE-TASK；6 项共享父任务；不得用共享完成冒充本行完成。
6. **许可**：材料资产/标准件/格式/字体/截图；SolverCore 不在本卷；ACIS blocked fail-closed。
7. **D12/D14**：固定边界，不得作为开放项重开；未来离线渲染/Standard Content 另立 ADR/Owner 决策。
8. **AI/HITL**：MCP/Harness 工具清单/权限/审计/HITL 未实现；本卷不生成 schema/不启用。

---

## 11. 不宣称

- 本卷获 Owner 文档/方向批准（2026-12-12 第二轮）；不是 CCB/ARB/逐项 AIRR
  批准；不是接口冻结、不是开工授权、不是实现完成、不是验收证据、不是发布
  记录；**不替代每项开工前的独立完整 AIRR/ADR/CCB**。
- 不宣称任何能力 `supported`/`full`/`已实现`/`已验收`/`已发布`；C-C0 `covered`、
  registry `doc-explicit`、C0 `planned` 均不等于能力完成。
- 不宣称 4 个 X registry 行已冻结或和解；registry 126 行仍 `unreconciled`；
  `targetDto`/`contractHash` 不是已冻结 shared ABI。
- 不宣称 shared 1.92 已签/已冻结/已启用；CCB-20261211-003 仍 Proposed/未签；
  R2 应用层门未实现；v1 仍是产品默认写路径。
- 不宣称 FT-READ/FT-EDIT 在本卷；二者另册 detailed AIRR；不宣称 C-024/C-027 完成。
- 不宣称 B-124/B-125（Composite/Derived）在本卷；INCONTEXT 另册。
- 不宣称 Tag/NO-FINE-TASK 项已完成；不宣称 Standard Content（D14）授权。
- 不宣称 Drawing、PDM/Release、Simulation、Standard Content、Flex PCB、FeatureScript；
  相关项 deferred/excluded/out-of-scope。
- 不宣称离线渲染/DanQing/第二 PBR 管线/第二渲染平台；D12 只 iTwin WebGL。
- 不宣称 SolverCore 已实现/已冻结；本卷 12 项不涉及 SolverCore。
- 不宣称材质库/外观库/资产许可已清；不宣称质量属性 N-125 已交付。
- 未运行测试/构建/StandaloneDb/真栈/发布；未修改产品代码；未 commit/push。
- **Gate 基线保持：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  能力账本 full=0、无 release；W0 reviewed=5 / accepted=0；v1 仍是产品默认写路径。**

---

## 12. 来源（仓库相对路径）

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/AIRR-CATALOG-CROSS-2026-12-12.md`
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`
- `docs/parity/c0-capability-traceability-matrix.json`
- `docs/parity/part-studio-interface-registry.json`
- `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`（FT-READ/FT-EDIT；本卷不重复）
- `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md`
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`
- `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md`
- `docs/superpowers/specs/2026-12-11-p08-b-material-plan.md`
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`
- `docs/superpowers/specs/2026-12-11-project-replan-design.md`（D11–D14 Owner 决策）
- `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-13-config-definitions-DRAFT.md`
- `docs/architecture/ADR-MAP-14-part-metadata-drawing-and-visualization-DRAFT.md`
- `docs/architecture/ADR-MAP-17-query-resolve-rpc-2026-12-07.md`
- `docs/architecture/ADR-MAP-18-query-persistence-and-schema-2026-12-07.md`
- `docs/architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md`
- `docs/architecture/ADR-SOLVERCORE-2026-12-12.md`（仅用于 SolverCore 边界说明；本卷不涉及）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`
- `docs/DEVELOPMENT-RULES.md`

---

*AIRR 卷（Cross-A）；2026-12-12；Draft/Proposed；12 项 = X registry 4 + 非 registry 8；
NO-FINE-TASK 1（PartStudio/tag）；FT-READ/FT-EDIT 不在本卷；D12 仅 iTwin WebGL；
D14 Standard Content 排除；未批准、未冻结、未实现、未运行测试/真栈、未 commit/push；
Gate 基线不变。*
