# AIRR Volume — F1-C（10 项）：直接编辑面 / 构造几何 / 上下文与复用 / 自定义特征排除

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed。未批准、未实现、未冻结、未验证、未运行测试/构建/StandaloneDb/真栈、未 commit/push、未发布。**
>
> 本卷是 **AIRR 文本**，不是 AIRR/ADR/CCB/ARB 批准，不是接口冻结，不是实现授权，不是证据验收，
> 不是产品启用。每个 interface 开工前仍必须按其自身完整 AIRR 获得评审/批准（P0-04）。
>
> **Gate 快照（固定，不因本卷改变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、accepted=0；
> v1 仍是产品默认写路径；shared `LubanFeatureRpcInterface` 工作树 1.92.0 仍按保守口径
> 视为未冻结（`CONTRACT-CHANGE-BOARD` 与 `INTERFACE-FREEZE-MATRIX` 状态冲突未统一）；
> manifest 仍 shadow、0/21 frozen；`getHistoryTree` 等 1.92 读面 default off。
>
> **本卷计数（文件头）**：条目 **10**；**Disposition AIRR 1**（`add_custom_features`，
> FeatureScript/D11 #6 排除，非产品功能）；**NO-FINE-TASK 3**（`move_boundary`、
> `mate_connector`、`add_custom_features`）；有 WBS/P-15 细任务 **7**；整行 blocked-license **0**；
> blocked-kernel **1**；LICENSE-CHECK **5**；无 ACIS **4**；excluded **1**。索引见 §0.2。

---

## 0. 计数、索引与读法

### 0.1 本卷计数

| 项 | 数量 | 说明 |
|---|---:|---|
| 条目 | **10** | 本卷逐项覆盖的 F1 interfaceId；不含首切片 Extrude，不含 F2/F3/X/TREE/EDIT |
| 有 WBS/P-15 细任务 | **7** | `delete_face` B-120、`move_face` B-118、`replace_face` B-119、`plane` B-146、`helix` B-147、`derived` B-125、`composite_part` B-124 |
| **NO-FINE-TASK** | **3** | `move_boundary`（无专属 B/N/C）、`mate_connector`（B-C10 包级、无专属 B-1xx）、`add_custom_features`（excluded / Disposition，无任务） |
| **Disposition AIRR** | **1** | `add_custom_features`：FeatureScript 排除（D11 #6）；**不是产品功能、不是任务、不排期** |
| 整行 blocked-license | **0** | 本卷 10 项中没有整行 `LICENSE-GAP` |
| blocked-kernel | **1** | `delete_face`（`DeleteFaces` face 路径当前 blocked-kernel，**不是 blocked-license**） |
| LICENSE-CHECK | **5** | `delete_face`、`move_face`、`move_boundary`、`replace_face`、`helix` |
| 无 ACIS（无内核 op） | **4** | `plane`、`mate_connector`、`derived`、`composite_part` |
| excluded | **1** | `add_custom_features`（C-C0 scope=excluded） |
| 本卷 AIRR 状态 | 10 Draft | 全部 Draft/Proposed；不改变 catalog 的 `catalog-only` 记录 |

> 计数校验：7 有细任务 + 3 NO-FINE-TASK = 10；1 Disposition 包含在 3 NO-FINE-TASK 内。
> `LICENSE-CHECK` 5 + 无 ACIS 4 + excluded 1 = 10；blocked-kernel 是 `delete_face` 的附加路径标记，
> 不单独占一行。`Disposition 1` 与 `NO-FINE-TASK 3` 不是“已批准排除”或“已排期”，
> 只是本卷字段状态。

### 0.2 索引（10 项，逐项）

| # | interfaceId | 名称 | C0 scope | C0 backend | C0 kernel | C0 ui | C0 solver | 细任务 | 许可/Disposition | 本卷状态 |
|---:|---|---|---|---|---|---|---|---|---|---|
| 1 | `PartStudio/delete_face` | 删除面 (Delete Face) | covered | B-C3 | N-C3 / N-117 | C-C4（相邻 C-044） | — | **B-120** | LICENSE-CHECK + blocked-kernel | Draft AIRR |
| 2 | `PartStudio/move_face` | 移动面 (Move Face) | covered | B-C3 | N-C3 / N-117（+N-115 条件） | C-C4（相邻 C-044） | — | **B-118** | LICENSE-CHECK | Draft AIRR |
| 3 | `PartStudio/move_boundary` | 移动边界 (Move Boundary) | covered | B-C2 | N-C3；候选 N-117 extend | C-C4（相邻 C-044） | — | **NO-FINE-TASK** | LICENSE-CHECK（随 N-117） | Draft AIRR |
| 4 | `PartStudio/replace_face` | 替换面 (Replace Face) | covered | B-C3 | N-C3 / N-117 | C-C4（相邻 C-044） | — | **B-119** | LICENSE-CHECK | Draft AIRR |
| 5 | `PartStudio/plane` | 基准面 (Plane) | covered | B-C2 | 无 | C-C4（无专属 C-04x） | — | **B-146** | 无 ACIS | Draft AIRR |
| 6 | `PartStudio/helix` | 螺旋 (Helix) | covered | B-C2 | N-C4 / N-130 | C-C4（无专属 C-04x） | — | **B-147** | LICENSE-CHECK（`SPAcs` 路径未授权即 blocked-license） | Draft AIRR |
| 7 | `PartStudio/mate_connector` | Mate Connector | covered | B-C10（无专属 B-1xx） | 无 | C-C8 / C-036 | — | **NO-FINE-TASK** | 无 ACIS | Draft AIRR |
| 8 | `PartStudio/derived` | 派生 (Derived) | covered | B-C5 + B-125（B-C10 包范围重叠） | 无 | C-C8 / C-036 | — | **B-125** | 无 ACIS | Draft AIRR |
| 9 | `PartStudio/composite_part` | 复合零件 (Composite Part) | covered | B-C5 + B-124（B-C10 包范围重叠） | 无 | C-C8 / C-036 | — | **B-124** | 无 ACIS | Draft AIRR |
| 10 | `PartStudio/add_custom_features` | 添加自定义特征 (Add Custom Features) | **excluded** | B-C2（登记槽位，不实现） | 无 | C-C4（登记槽位，不暴露） | — | **NO-FINE-TASK（Disposition）** | **n/a；FeatureScript 排除（D11 #6）** | **Draft Disposition AIRR；非产品功能** |

> 说明：C-C0 的 `covered` 是**规划覆盖/任务映射**，不是实现、不是 supported、不是 full。
> 本卷不新增、不改名任何 interfaceId；B/N/C 只使用 WBS/P-15 已定义 ID。没有专属 ID 的项
> 明确写 **NO-FINE-TASK**，不虚构 ID。

### 0.3 权威来源与读取口径

| 来源 | 用途 | 版本/口径 |
|---|---|---|
| `docs/architecture/AIRR-TEMPLATE.md` | 完整 AIRR 字段与开工门禁 | 模板；本卷按字段展开 |
| `docs/architecture/AIRR-CATALOG-FEATURES-2026-12-12.md` | F1 33 项目录、槽位、许可口径、开放决策 | Draft/Proposed；catalog-only；不是完整 AIRR |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | 10 行 scope、contract/kernel/backend/ui/solver 槽位 | C0 JSON `generatedAt` `2026-12-11T16:19:23.126Z`；MD 头部 `2026-12-11T16:19:23.127Z`；F1 total 33 / covered 32 / excluded 1 |
| `docs/parity/part-studio-interface-registry.json` | interfaceId、targetDto、variant、paramsVersion、definitionVersion、evidenceStatus、migration、acceptance、contractHash、fieldMetadata | `registryVersion 0.1.0`、`schemaVersion 1`；126 行仍 `unreconciled` |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C1..N-C5、N-101..N-136、License/Disposition 语义 | Proposed；不实现 |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、FeatureOp、ordered evaluator、事务/undo | Proposed；不实现 |
| `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md` | B-C8/B-C10、派生/复合/在上下文、UI 编辑入口 | Proposed；不实现 |
| `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md` | 逐特征 AIRR/Tool Spec 必填项与流程 | Proposed |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C 细任务、依赖、证据级、槽位 | Proposed |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3/B-C5/B-C10、B-101..B-149 | Proposed |
| `docs/research/onshape-help-analysis/sections/ps-core.md` | Onshape 语义参考（§4.7 直接编辑、§4.8 构造几何、§4.9 参数化/复用、§5 工作流/失败） | 只读规范；不作为素材复制 |
| `docs/parity/CAPABILITY-LEDGER.md` / `capability-ledger.json` | 当前能力状态（partial/gated/blocked-kernel；full=0） | 只读；不是本卷验收证据 |

> **C0 与 catalog 的时间差**：`AIRR-CATALOG-FEATURES` 头部的 C0 时间为
> `2026-12-11T15:33:54.307Z`；当前 C0 JSON 为 `2026-12-11T16:19:23.126Z`。
> 本卷以**当前 C0 JSON/MD** 的槽位为准，并记录 catalog 的旧标注/冲突（§0.5）。

### 0.4 字段口径（本卷必填 17 字段）

每个条目都包含：**状态/范围、参考/验收、参数/DTO、契约、kernel、backend、UI、solver、
身份/历史/ports、事务/undo、权限/审计、测试证据、AI/HITL、许可/Disposition、版本/default off、
回滚、开放决策**。字段与 `AIRR-TEMPLATE.md` 的映射：

| 本卷字段 | AIRR 模板对应 |
|---|---|
| 状态/范围 | §1 目标与验收（范围/非目标）+ 文首身份 |
| 参考/验收 | §1 目标与验收 + 参考证据 |
| 参数/DTO | §1/§3 契约与复用（Tool Spec 摘要） |
| 契约 | §3 复用决策 + §4 跨仓影响 |
| kernel | §2/§3 内核复用与许可 |
| backend | §2/§4 后端影响 |
| UI | §2/§4 前端影响 |
| solver | §2/§3 求解器边界 |
| 身份/历史/ports | §5 数据/事务/安全（身份/历史/端口） |
| 事务/undo | §5 事务边界与 undo |
| 权限/审计 | §5 权限/安全/审计 |
| 测试证据 | §7 测试证据（E0–E4） |
| AI/HITL | §5/§7 AI 与 HITL |
| 许可/Disposition | §3/§8 许可与发布门 |
| 版本/default off | §8 回滚与发布 |
| 回滚 | §8 回滚与发布 |
| 开放决策 | §9 评审结论与未决问题 |

### 0.5 catalog / C0 / WBS 的已知不一致（本卷处理口径）

1. **delete/move/replace face 的 C0 backend 槽位**：
   - 当前 C0 JSON/MD：`delete_face` **B-C3**、`move_face` **B-C3**、`replace_face` **B-C3**；
   - `AIRR-CATALOG-FEATURES` §24–§27 写 C-C0 为 **B-C2**，并标“C-C0 与 WBS 槽位待对齐”；
   - WBS/P-15：B-118/B-119/B-120 属 **B-C3**。
   **本卷按当前 C0 + WBS/P-15 取 B-C3**；catalog 的 B-C2 旧标注视为**目录待勘误**，
   不在本卷修改 catalog/C0/WBS。
2. **derived / composite_part 的 backend 槽位**：
   - 当前 C0 JSON/MD：`derived` **B-C5**、`composite_part` **B-C5**；WBS/P-15 的
     B-125/B-124 也在 **B-C5**；
   - `AIRR-CATALOG-FEATURES` §31–§32 写 C-C0 为 **B-C10**，并称 WBS/P-15 为 B3/B-C5；
   - WBS 附录 A 的 **B-C10** 包范围又包含“Derived/Composite/在上下文”。
   这是**未解决的包归属冲突**（B-C5 有细任务，B-C10 有包名，C0 取 B-C5）。本卷同时标注
   **B-C5 + B-125/B-124** 与 **B-C10 包范围重叠**，把裁决放进开放决策，不擅自选一边。
3. **C0 `fine` 列为空**：本卷的细任务来自 WBS/P-15，不是 C0 已分配；不声称 C0 已派生细任务。
4. **catalog-only 记录不变**：本卷新增的是逐项 AIRR 文本（Draft），不修改
   `AIRR-CATALOG-FEATURES` 的 `catalog-only` 记录；目录/台账同 PR 更新是后续动作，本卷不代做。
5. **targetDto 不是运行时 DTO**：registry 的 `DeleteFaceTarget`/`MoveFaceTarget`/… 是目标名；
   shared 现有运行时类型只覆盖 `CPlaneParams`、`MoveFaceParams` 等少数，且形态不完全一致。
   本卷不凭 targetDto 名造 DTO（§1.3）。

### 0.6 本卷不是什么

- 不是 10 项已批准/已实现/已测试/已支持/已产品启用；不是能力账本升级。
- 不是 `covered`、`USE`、`doc-explicit`、目标 E2/E3 的实现或验收证据。
- 不是许可结论；`LICENSE-CHECK` 未关闭前不计入 conformance；`blocked-kernel` 不等于
  `blocked-license`，但两者都不得用应用层近似实现绕过。
- 不是接口冻结；1.92 仍按保守口径未冻结，manifest 仍 shadow、0/21 frozen。
- 不是排期/人员承诺；NO-FINE-TASK 项不得开工。

---

## 1. 卷级基线（10 项共用，逐项有差异时在条目中覆盖）

### 1.1 单一写管道与 P0 红线

| 规则 | 本卷落点 | 禁止 |
|---|---|---|
| **P0-05 单一建模/编辑管道** | 参数化特征走 `LubanFeatureRpcInterface` FeatureOp；直接编辑走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；AI 复用同一 toolId | 第二套建模 API；旧 `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand`；自定义事件替代 `onCommitted`/`onModelGeometryChanged` |
| **P0-06 单一数据源** | `params` 是设计事实源；几何/显示是求值产物；直改记录 source/target refs + provenance | 同一语义同时写 params 与 native geometry stream；读时回填；另建第二模型库 |
| **P0-04 先论证后编码** | 本卷只是 AIRR 文本；每项开工前仍需批准；新 DTO/schema/native/RPC 迁移另立 ADR | 未批准直接编码；“先做出来再说” |
| **P0-09 内核/许可** | 只经 `SolidKernel.h`/PSBRep；N-117/N-130 按 License/Disposition；未授权 fail-closed | 绕过 `SolidKernel.h`；把 blocked-license 用近似实现替代；把 blocked-kernel 当已支持 |
| **P0-10 可撤销/HITL** | 标准事务；一次用户动作一个 undo 组；破坏性直改 preview→confirm→commit + 审计 | 静默不可逆；假成功 no-op；半写/部分持久化 |

> 本卷不设计第二条写路径。若某接口最终选择“直改行”还是“参数化 feature 行”，
> 必须在该 interface 的批准 AIRR 中二选一（见各条开放决策），不得双写。

### 1.2 卷级复用决策

| 需求 | 候选复用 | 覆盖度 | 决策 | 理由/许可 |
|---|---|---|---|---|
| iModel/BIS、事务、标准事件、undo | `itwinjs-core`（fork，`link:`） | 现有 | **复用**；预期不改源码 | 平台唯一底座 |
| 直接编辑工具基类/IPC | `luban-cad/packages/editor` 的 `EditTools`、`basicManipulationIpc`/`solidModelingIpc` | 现有；delete/replace face 未证明 | **复用/扩展；不新建工具生命周期** | P0-05；不是第二套 API |
| 渲染/预览/选择 | `luban-cad/packages/viewer` + iTwin WebGL | 现有 | **复用**；不自建渲染/预览管线 | D12；iTwin WebGL 唯一 |
| 共享契约 | `packages/shared` 的 FeatureOp、`CPlaneParams`、`MoveFaceParams`、`direct-edit.ts`、`history-*`、`identity*` | 部分；多数 targetDto 无运行时 DTO | **复用/扩展；新增字段必须 ADR/CCB** | 1.92 未冻结；本卷不写契约 |
| 后端执行 | 私有 `modeling-server` 的 FeatureOp/ordered evaluator/EditTxn（仓外） | v1 产品路径；多输出未实现 | **扩展**；本卷不写代码 | B-011/B-012/B-014；仓外产物 |
| 内核 | 私有 `imodel-native` 的 N-117/N-130（仓外） | deleteFace blocked-kernel；N-130 LICENSE-CHECK | **扩展/查核**；未授权 fail-closed | N-001 Register；P-02 |
| Hub/版本/存储 | `imodelhub-services`（仓外） | 现有 REST/镜像 | **复用**；derived 的跨文档版本/权限依赖 Hub | 不改 Hub |
| DanQing / 第二渲染 | 未接入 | — | **不适用** | D12 |

**明确不新建**：不新增第二套 `DeleteFaceTarget`/`MoveFaceTarget`/`HelixTarget` 运行时 DTO；
不新增第二套选择/预览/undo；不新增原生 geometry stream 与 params 双持久化；不为
FeatureScript 新增脚本执行器/建模 API。

### 1.3 契约、版本与 manifest 基线

- **C-C1**：registry / shared 契约 / manifest / 生成 / tool spec / MCP schema；本卷 9 个 covered 项
  均为 `C-C1`；`add_custom_features` 只有 `C-C1` 登记槽位、不实现。
- **C-C1a**：历史行/端口/typed rows/投影依赖；本卷 9 个 covered 项都依赖 C-C1a；
  `add_custom_features` 的 C-C1a 为 **N/A**。
- **registry**：`registryVersion 0.1.0`、`schemaVersion 1`；10 个 interfaceId 逐字来自 registry；
  `paramsVersion=0`、`definitionVersion=0`（10 项全部）；`contractHash` 见各条。
- **shared 工作树**：`LubanFeatureRpcInterface.interfaceVersion=1.92.0`，但
  `CONTRACT-CHANGE-BOARD` 的 CCB-20261211-003 与 `INTERFACE-FREEZE-MATRIX` 状态冲突未统一；
  **本卷保守视为未冻结**，不宣称 1.92 已冻结/已发布。
- **manifest**：`packages/shared/src/generated/feature-manifest.json` 共 **21 entries**、
  `mode=shadow`、`frozen.count=0/total=21`、`manifestVersion=0.1.0`、`manifestHash=sha256:c68e8320…`、
  `contractAnchor.interfaceVersion=1.92.0`、`sharedPackageVersion=1.0.0`。本卷 10 项中只有
  **cPlane** 与 **moveFace** 有 manifest entry；其余 8 项无 manifest entry。
- **targetDto ≠ runtime DTO**：plane 的 registry target `CPlaneTarget` 与运行时
  `CPlaneParams`、manifest `cPlane` 名称不一致；move_face 的 `MoveFaceTarget` 与
  `MoveFaceParams`/manifest `moveFace` 也不一致。其余 8 项没有运行时 DTO。
- **版本变更规则**：本卷不 bump 任何版本；若实现需要新增 RPC 方法/字段/DTO/schema/native op，
  必须 ADR + CCB/ARB + 版本 bump + 双端同发布（X-001/C-003）；不得手写第二套契约。

### 1.4 身份/历史/ports 共用模型

- 参数化 feature 行：`FeatureInstanceId`（持久身份）、`rowId`（文档作用域不透明行身份）、
  `historyPosition`（写入时分配、唯一执行序）；行状态 9 类/5 态按 C-C1a；读取不合成 ID、
  不分配 ID、不写 journal/cache。
- 输出：只有定义/manifest 明确声明的端口才存在；本卷只有 `cPlane`（`main`，kind `plane`，one）
  与 `moveFace`（`main`，kind `body`，one）有 manifest 端口；其余项的 registry `ports:[]`
  **不是**“无输出”的证明，而是端口/定义尚未冻结。
- `OutputRef`/`OutputRevision`：按 C-C1a；revision 不冒充身份；失败行不得伪装 active；
  `row.outputs[]` 与 port 1:1；不得由位置派生 portId。
- 直接编辑行（delete/move/replace/move boundary 若走直改）：使用 shared
  `direct-edit.ts` 的 `DirectEditRecord`（`map-direct-edit/1`，pure contract/reference model，
  非真实 `EditTools` 接线）；字段含 `rowId`/`featureId`/`historyPosition`/`editKind`/
  `sourceRefs`/`targetRefs`/`provenance`/`outputRevision`/`transaction`/`receipt`/`undo`；
  破坏性 `deleteFace`/`replaceFace` 必须有已确认 HITL。该合同不是实现/证据。
- 引用：面/边/顶点必须带 body/scope + 持久 ID（legacy `LubanTopologyId` 与 v2 `FaceRefV2`/
  `EdgeRefV2` 双读规则按既有代码）；失效必须 fail-closed，不静默命中错误拓扑或按 area/index/
  nearest 猜测。
- 读面：`getFeatureTree` 仍是产品唯一树源；`getHistoryTree` 1.92 default off；
  不得把 typed rows 塞进 `getFeatureTree`，不得形成第二棵树/store；不做 canonical 回填。

### 1.5 事务/undo 共用基线

- 参数化：FeatureOp insert/update 在 `BriefcaseTxns`/`saveChanges` 内；`EditTxn`/`CommandJournal`/
  receipt 按 B-014；一次用户动作 = 一个用户可见 undo 项；preview 与 commit 共享
  `validateFeatureOp -> plan`；preview 零写、不进 undo。
- 直接编辑：只走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`；
  `BriefcaseTxns.saveChanges` 是唯一事务边界；一次直改 = 一个 undo 项；破坏性操作
  preview→confirm→commit + 审计。
- 失败：校验拒绝/内核失败/引用失效/许可门/能力门 → typed 错误、零特征行、零 body、零几何写；
  禁止 `ok:true + status=1` 假成功、静默 no-op、半成功后重试猜测。
- 已知限制：service-side `insertFeature` undo 尚不完整（归 B-014/B-018，不是 B-017）；
  任何“整次插入可 undo”的宣称必须带该限制。B-017 是特征树编辑，不是本卷的写事务实现。

### 1.6 权限/审计共用基线

- 沿用既有租户/项目/文档 ACL、写租约、rate limit；直改与 FeatureOp 共享同一租约/权限边界。
- 服务端派生 actor/groupId，不信任客户端伪造；receipt/audit 记录真实用户归因；
  Agent 与人工同权、同事务、同审计。
- 破坏性操作必须有 HITL 记录（preview revision、confirmationId、confirmedBy、audit）；
  无确认 fail-closed。
- 跨文档（derived）必须校验源文档/版本读权限与链接权限；不得借 service account 绕过；
  公开仓不写私有路径/密钥/native 证据。

### 1.7 solver 边界

- C-C0 对本卷 10 项的 `solver` 槽位**全部为空**（`—`/`[]`）。
- 本卷 10 项都不调用 SolverCore 2D/3D；约束/尺寸求解属于草图域（NS-001..NS-012、B-141/B-142），
  装配 Mate 求解属于 3D 求解器/装配域（NS-005..NS-008、B-151），不在本卷接口内。
- 不得把 `Plane` 的参考几何派生、`Mate Connector` 的局部坐标系、`Derived`/`Composite`
  的成员关系写成“求解器”能力；也不得借 Mate 求解门绕过本卷的契约/端口/许可门。

### 1.8 AI/HITL 共用基线

- 只有 `cPlane`/`moveFace` 在 shadow manifest 中有 `aiSpec`（`luban.feature.cPlane`/
  `luban.feature.moveFace`，`dslEligible:false`）；其余 8 项没有 manifest/AI 工具。
- AI/Agent 必须复用现有 toolId/FeatureOp/直改/事务/审计；不得新增第二套 MCP 建模 API；
  `dslEligible:false` 保持，除非 manifest freeze + 另立批准。
- 破坏性：`deleteFace`/`replaceFace` 强制 HITL；`closed composite`、`derived` 外部版本更新、
  `moveFace` 自交/重应用圆角等风险操作至少 preview→confirm；不得自动提交。
- FeatureScript/自定义特征不提供 AI 脚本执行入口；`add_custom_features` 排除包括 AI 工具。

### 1.9 许可/Disposition 共用口径

| 值 | 本卷含义 | 禁止 |
|---|---|---|
| **USE** | P-02 工程处置：Modeler+Polyhedra 授权记录范围内，按 N-001 逐 API 登记 | 不是 Legal 书面确认；不得扩张到新模块/新符号 |
| **LICENSE-CHECK** | 部分授权/分类冲突；只做查核、负例、已登记基线内工作 | 书面结论/Register 关闭前不计入 conformance/退出标准 |
| **LICENSE-GAP / blocked-license** | 未授权/未确认；只允许 fail-closed/负例 | 产品接线；近似实现；进入 baseline v1 |
| **blocked-kernel** | 内核对所需路径无已证明能力（不等于 license 未授权） | 用 Heal/近似修复冒充；宣称 supported |
| **无 ACIS** | 无内核 op | 不得借此绕开其他许可门 |

- 本卷**没有整行 blocked-license**；`delete_face` 的 `DeleteFaces` face 是 **blocked-kernel**；
  `helix` 的 `SPAcs` 路径未授权即 **blocked-license**；`N-121 Heal`/`N-136 External Thread`
  不在本卷接口内，不得借用。
- `LICENSE-CHECK` 的 5 项只有在 License Register/书面结论关闭后才可计入 conformance；
  当前一律只做查核/负例/已登记基线内工作。

### 1.10 版本/default off 共用基线

- 10 项全部 **default off**：本卷不新增产品入口、不翻转现有默认、不改变 v1 行为。
- 现有 v1 有限路径（`cPlane`、`moveFace` offset）保持现状；本卷扩展的完整语义 default off；
  不得把现有 partial 写成接口 full。
- `delete_face` 保持 UI gated/blocked；`replace_face`/`derived`/`composite_part`/
  `mate_connector` 保持 gated；`move_boundary`/`helix` 无入口；`add_custom_features` 不暴露。
- 具体 flag 名称由实现 AIRR/CCB 决定；本卷不新造 flag/版本号。任何 shared 变更按
  additive + 双端同发布；本卷不 bump 1.92。

### 1.11 证据级共用基线（P-12 E0–E4）

| 级别 | 含义 | 本卷目标 | 当前 |
|---|---|---|---|
| E0 | 单元/契约/解析器 | 每项契约/DTO/负例 | **无** |
| E1 | 契约/组件/StandaloneDb | 每项至少 E1；native op 需 ctest/op conformance | **无** |
| E2 | 真栈隔离（真实服务/iModel/native） | 有内核/后端的项目标 E2；直改需真实工具/IPC | **无** |
| E3 | 真实 UI/Agent/MCP | 启用 UI/AI 时目标 E3 | **无** |
| E4 | 工业/发布（DR/HA/规模） | **不要求、不宣称** | 不适用 |

> E1 StandaloneDb 不是真栈；jsdom/mock 不是 E2/E3。现有 v1 partial 功能的单测/组件测试
> 不能作为本卷接口的 E2/E3 证据；本卷未运行任何测试。

### 1.12 性能/渲染共用基线

- 不承诺数值性能预算；若实现，必须记录 preview/commit/rebuild/undo/cold reopen 的 p50/p95、
  内存、超时/取消；大模型/多特征不作承诺。
- 渲染唯一 iTwin WebGL；不自建 shader/第二渲染管线；DanQing 未接入，不适用。
- 不建立“与 Onshape 视觉一致”的基线；live 证据未采集前不宣称 1:1。
- `delete_face`/`replace_face` 的预览、`helix`/`derived` 的重建、`composite` 的 BOM/导出
  都可能超预算；实现 AIRR 必须补性能验收，本卷不承诺。

### 1.13 回滚共用基线

- 所有新增路径 behind flags；off = 现网 v1 行为逐字不变；删除代码路径即可回滚。
- **不迁移、不回填、不重写旧文档**（P-18 裁决 A）；旧数据 fixture 保持只读；无 schema downgrade。
- 若未来新增 additive 字段/row：旧客户端/旧文档保持可读；写入门控可关；不得批量改写旧 params；
  不得把“投影/typed rows”当回填。
- 直改的 undo 覆盖用户动作；特征/直改行可通过既有删除/抑制/回滚编辑处理；失败插入 + undo/redo
  不得产生幽灵行/半写。
- derived 删除链接不得修改源文档；composite 删除/解散不得丢失成员 body（由历史重放/undo 证明）；
  plane/helix 删除特征不影响上游；add_custom 无代码/数据可回滚。

### 1.14 跨仓影响（卷级）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 复用/新增对话框（default off）；不新增第二选择/预览 | 无 | 无 | E3（若启用）；本卷不跑 | 不发布 |
| shared | 现有 `CPlaneParams`/`MoveFaceParams`/direct-edit/history；新增 DTO/字段需 ADR/CCB | 无 | 无 | E0/E1；本卷不跑 | 不发布 |
| viewer | 不适用（渲染复用） | 无 | 无 | 回归 | 不涉及 |
| editor | 直改工具/IPC 复用；delete/replace 未证明 | 无 | 无 | E2/E3（若实现） | 不发布 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native（私有） | N-117/N-130 扩展/查核 | 无 iModel schema | op/version/append-only/gate | ctest/E1/E2（若实现） | 不发布 |
| modeling-server（私有） | B-118/119/120/124/125/146/147；FeatureOp/evaluator | 无迁移 | 消费 native op | E1/E2/E3（若实现） | 不发布 |
| webhook-agent | 无 | 无 | 无 | 不适用 | 不涉及 |
| hub/DanQing | derived 依赖 Hub 文档/版本/ACL；DanQing 不适用 | 无 | 无 | 权限/跨文档（若实现） | 不涉及 |

---

## 2. 逐项 AIRR（10 项）

> 以下每项均为 **Draft/Proposed**；17 字段齐全；验收均为规划，未执行；不宣称 supported/已实现。
> 无专属任务的项在标题后显式标 **NO-FINE-TASK**；`add_custom_features` 为 **Disposition AIRR**。

### 2.1 `PartStudio/delete_face` — 删除面（Delete Face）

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=B-C3；kernel=N-C3/N-117；
UI=C-C4（相邻 C-044）；solver=—；细任务 **B-120**；许可 **LICENSE-CHECK + blocked-kernel**；
catalog 记录的 `catalog-only` 不变；本卷为 Draft AIRR。
registry：targetDto=`DeleteFaceTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（非首切片，P2）；目标语义=删除选定面并修复相邻几何。**本卷不提供正例开工**：`DeleteFaces` face 路径当前 blocked-kernel，只有 fail-closed/负例可做；正例范围（Heal/Cap/Leave open 中哪些允许）待内核查清。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.7 Delete Face（Heal=延伸周围面至相交 / Cap=补面 / Leave open=留开口，实体可转曲面；Delete fillet faces；Create Selection）；registry `onshapeSemantics`“删除面并修复（§3.10 表，无独立详细条款）”；C0 行。验收（规划，未执行）：**正常**=单 body、选定面、允许的修复模式、body 数/类型/闭合性/体积/bbox oracle 一致；**边界**=多面、相邻圆角面、Leave open 实体→曲面、选项记忆；**失败**=面无效、非流形、修复不可行、blocked-kernel、尝试 Heal 替代 → typed 错误、零特征行/零几何写。 |
| **参数/DTO** | registry target `DeleteFaceTarget`；字段 `faces`（selection,array,min 1）、`heal`（toggle,boolean）；**无运行时 DTO**、**无 manifest entry**；`heal` 单布尔无法表达 Heal/Cap/Leave open 三态，也无 `deleteFilletFaces`/body scope；若新增 typed DTO 必须 ADR/CCB。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:0e338c27c7968a7b91735e95332898cfd1cf3d53852e0ecbc1e642aa94827510`；targetDto 不是运行时 DTO；无 manifest/freeze；shared `direct-edit.ts`（`map-direct-edit/1`）已含 `deleteFace` kind 与破坏性 HITL 规则，但它是 pure contract/reference model，不是实现/证据。 |
| **kernel** | N-C3；**N-117** local ops（moveFace/replaceFace/deleteFace/extend），LICENSE-CHECK；`DeleteFaces` face 当前 **blocked-kernel**；可能依赖 N-120（repair body self-intersections，LICENSE-CHECK）/N-122（stitch，LICENSE-CHECK）。**禁止**借用 N-121 Heal（blocked-license）、N-119 feature removal（blocked-license）、N-118 warp（blocked-license）或应用层近似补洞。正例前必须解除 blocked-kernel 并登记 License Register。 |
| **backend** | C0 B-C3；**B-120**（DeleteFace），依赖 B-011/B-012/N-117；当前无 feature type、无实现、UI blocked；B-120 在 blocked-kernel 解除前只能验收 fail-closed/零写。B-018 提供编辑基础设施，但不得代替 B-120 的特征验收。 |
| **UI** | C-C4；相邻 C-044 直接编辑 UI；当前画布右键删除面被 blocked（`ui.deleteFace=blocked-kernel`），无可用对话框。任何 UI 必须是 preview→confirm→commit；不得以“提示不可用”冒充功能。 |
| **solver** | 无；C0 solver=[]；不调用 SolverCore；不把修复/补洞写成求解器能力。 |
| **身份/历史/ports** | 若走直改：`DirectEditRecord` 行，`editKind=deleteFace`，`rowId`/`featureId`/`historyPosition`；`sourceRefs`=body+faces，`targetRefs`=结果 body；`provenance` 记录 created/modified/consumed + `outputRevision`；破坏性操作必须有已确认 HITL。**端口未定义**（registry `ports:[]`）；若产品树要求端口，建议 `main`/body/one，但必须新定义，不能凭 registry 空数组假设。不得合成 ID、读时分配、失败行伪装 active。 |
| **事务/undo** | 只走 `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc` + `BriefcaseTxns.saveChanges`；一次用户动作一个 undo 项；undo 必须恢复 created/modified/consumed；失败零写；不得半修复/半持久化；preview/rebuild 不进 undo。 |
| **权限/审计** | 标准 ACL/租约；服务端派生 actor；receipt + HITL confirmation（previewRevision/confirmationId/confirmedBy/audit）必须入账；无服务账号直通；日志不出现私有路径/密钥/native 证据。 |
| **测试证据** | 目标：E0（DTO/负例/错误码）；E1（StandaloneDb 直改记录/undo/失败零写）；E2（真实栈 + native cap/extend/leave-open + body 类型/闭合性/质量属性 oracle）；E3（UI HITL）。当前：**无**；正例 E2 被 blocked-kernel 阻断，只允许负例；现有 `ui.deleteFace` blocked 测试不是本接口 E2/E3。 |
| **AI/HITL** | 无 manifest/AI 工具；AI 复用同一 toolId/直改/事务/审计，不得新建 MCP 建模 API；**破坏性 HITL 强制**（shared direct-edit 合同）；AI 不得绕过 blocked-kernel 或自动“heal”。 |
| **许可/Disposition** | **LICENSE-CHECK**（N-117）+ **blocked-kernel**（DeleteFaces face）；**不是 blocked-license**；Heal（N-121）是 blocked-license，禁止借用；repair/stitch 若使用 N-120/N-122 仍为 LICENSE-CHECK；未关闭前只做查核/负例，fail-closed 稳定错误。 |
| **版本/default off** | 无产品入口；保持 gated/blocked；任何扩展 default off；不改 v1 行为；本卷不 bump 1.92；新增 DTO/字段需 ADR/CCB + 版本列车。 |
| **回滚** | 删除代码路径/关闭 flag 即回滚；无迁移/无回填/不改旧文档；若已写直改行，旧客户端 fail-closed/忽略；undo 恢复；不得反向迁移。 |
| **开放决策** | 见 2.1.1。 |

#### 2.1.1 delete_face 开放决策（文档局部 ID，不是全局 OD/任务 ID）

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-DF-01 | 表示法：直改行（`map-direct-edit/1`）还是参数化 feature 行？不得双写 | ARB/后端 Owner | 身份/端口/undo/验收 |
| OD-DF-02 | blocked-kernel 解除条件：cap/extend/leave-open 哪条路径、需要哪些 native ctest/真栈证据；Heal（blocked-license）明确禁用 | 内核 Owner + ARB/QA | 能否正例开工 |
| OD-DF-03 | 实体→曲面（Leave open）后的 body 类型/端口/下游引用语义 | ARB/后端 Owner | ports/下游兼容 |
| OD-DF-04 | 多面/fillet faces/共面分裂种子/选择集；HITL 预览范围 | 前端 + ARB | UI/E3/HITL |
| OD-DF-05 | DTO/schema：`heal` 单布尔是否升级为模式枚举；是否新增 body scope/`FaceRefV2` 字段；需 ADR/CCB | CCB + shared Owner | 契约/版本 |
| OD-DF-06 | B-120 的验收范围与证据级；B-018 仅基础设施，不得替代 | 后端 Owner + QA | E2/E3 门 |

**TASK STATUS**：有细任务 **B-120**（B-C3；依赖 B-011/B-012/N-117）；不是 NO-FINE-TASK。
`B-121` 是 Modify Fillet，属相邻 WBS 任务但**不在本卷 10 项内**，不得把 B-121 当 delete face 任务。

---

### 2.2 `PartStudio/move_face` — 移动面（Move Face）

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=B-C3；kernel=N-C3/N-117；
UI=C-C4（相邻 C-044）；solver=—；细任务 **B-118**；许可 **LICENSE-CHECK**；
当前 v1 `moveFace` FeatureOp + MoveFaceDialog 仅 offset 有限切片（partial）；
catalog `catalog-only` 不变；本卷为 Draft AIRR。
registry：targetDto=`MoveFaceTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`moveFace`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P2）；目标语义=偏移/平移/旋转面（registry：按距离偏移或按旋转参数转动面；Onshape：Offset/Translate/Rotate + Reapply fillet）。**现有 v1 只实现 Offset/Blind 的有限子集**（MoveFaceDialog；逐面距离只读；Reapply fillet 禁用），不构成本接口完成。完整范围（Translate、Rotate、Up to entity、Offset distance、多面、reapply fillet）未实现。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.7 Move Face（Offset：Blind/Up to entity；Translate：方向 MC/轴/边/面法向，Blind/Up to entity，可选 Offset distance；Rotate：轴/MC + 角度 + 反向；Reapply fillet）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=单 body、Offset/Blind、Translate/Blind、Rotate、Up to entity、Reapply fillet；**边界**=多面、逐面距离、反转、相邻圆角；**失败**=面无效、自交、目标未达、距离/角度非法、引用失效 → typed 错误、零写。 |
| **参数/DTO** | registry `MoveFaceTarget`：`faces`（array,min 1）、`distance`（quantity,length）、`rotation`（reference）；**运行时 `MoveFaceParams`**：`faces`、`faceRefsV2?`、`distanceMm?`、`distancesMm?`（互斥；逐面距离 v1.46）；**无** mode/translate direction/up-to entity/reapply fillet/bodyId；manifest `moveFace` params：`faces`/`distance`/`rotation`，form 仅 distance；structural keys `faces`/`rotation`；manifest 与 wire 不同形。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:9ab664acd5ae0b6d9b6dd72fbe883ad1a590c51a86f4a0ca77cd3aa130befd4d`；manifest entry `moveFace`（paramVersion 0、shadow、output `main`/body/one、preview none、risk safe、hitl none、aiSpec `luban.feature.moveFace`/`dslEligible:false`）；**未冻结**；shared `direct-edit.ts` 也含 `moveFace` kind → 表示法冲突（见 OD-MF-01）。 |
| **kernel** | N-C3；**N-117**（moveFace），LICENSE-CHECK；若 offset 路径使用 N-115/`SPAoff`，N-115 也是 LICENSE-CHECK；无整行 blocked-license；自交/相邻圆角修复若用 N-120 仍 LICENSE-CHECK；禁止 Heal（N-121 blocked-license）。现有 v1 使用 `OffsetFaces` 是类别级事实，不是完整许可/接口结论。 |
| **backend** | C0 B-C3；**B-118**（MoveFace），依赖 B-011/B-012/N-117；现有 v1 `moveFace` FeatureOp partial；B-118 的完整验收（Translate/Rotate/Up to entity/Reapply fillet）未实现；不得用现有 offset 切片替代 B-118 全量。 |
| **UI** | C-C4；相邻 C-044；现有 MoveFaceDialog 仅 Offset/Blind（faces + 单距离；逐面距离 edit 只读；Reapply fillet 禁用）；无 Translate/Rotate/Up to entity；新 UI 必须 default off 并走同一选择/预览/undo 权威。 |
| **solver** | 无；C0 solver=[]；偏移/旋转/自交检测是几何操作，不是约束求解。 |
| **身份/历史/ports** | **关键冲突**：现有参数化 `LubanFeatureType="moveFace"`/`MoveFaceParams` feature 行（manifest main/body/one）与 shared 直改 `editKind=moveFace` 是两种表示；必须二选一，不得同一用户动作双行/双写。若参数化：`FeatureInstanceId`/`rowId`/`historyPosition` + `main` body；若直改：`DirectEditRecord` + `sourceRefs`/`targetRefs` + `outputRevision`，端口未定义。面引用用 `FaceRefV2` + legacy `LubanTopologyId` 双读；失效 fail-closed；读时不合成 ID。 |
| **事务/undo** | 标准事务；一次动作一个 undo 组；preview=commit 校验；失败零写；自交/目标未达不得假成功；现存参数化路径走 EditTxn，直改路径走 BriefcaseTxns；不得两套 undo 并存。HITL 级别见 OD-MF-05。 |
| **权限/审计** | 标准 ACL/租约；服务端 actor；receipt 入账；HITL（若风险审查要求）记录；无服务账号直通；日志脱敏。 |
| **测试证据** | 目标：E0（DTO/负例）；E1（StandaloneDb offset/translate/rotate/up-to/undo/失败零写）；E2（真实栈 + N-117 + 质量属性/自交负例）；E3（UI/预览/取消）。当前：仅 v1 offset 有限切片的既有测试，**不是**本接口全量 E2/E3；本卷未运行测试。 |
| **AI/HITL** | manifest `aiSpec` 存在但 shadow、`dslEligible:false`；AI 必须复用同一 toolId/FeatureOp；不得新建 MCP API。manifest `risk=safe`/`hitl=none` 是 shadow 信息，不因它豁免自交/重应用圆角风险审查；AI 写入口前至少 preview→confirm。 |
| **许可/Disposition** | **LICENSE-CHECK**（N-117；N-115/`SPAoff` 条件）；无 blocked-license；禁止 Heal 近似；未关闭前不计入 conformance。 |
| **版本/default off** | 现有 v1 offset 路径保持；Translate/Rotate/Up to entity/Reapply fillet 等扩展 default off；不改 v1；新增字段/DTO 需 ADR/CCB + 版本 bump；manifest 保持 shadow。 |
| **回滚** | 关闭扩展 flag/删除代码；无迁移/无回填；现有 moveFace 行保持可读；undo 覆盖；不得改写旧参数或反向迁移。 |
| **开放决策** | 见 2.2.1。 |

#### 2.2.1 move_face 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-MF-01 | 表示法：保留参数化 `moveFace` FeatureOp，还是迁移到直改 `DirectEditRecord`？不得双写 | ARB/后端 Owner | 身份/undo/契约 |
| OD-MF-02 | 最小切片：Offset/Blind only（现有）还是同时 Translate/Rotate/Up to entity？ | 后端 + 前端 + QA | 范围/E2 |
| OD-MF-03 | Up to entity/Offset distance/Reapply fillet 的内核路径与 N-117/N-120 许可 | 内核 Owner | kernel/license |
| OD-MF-04 | 自交检测、相邻 blend 修复、失败原子性；是否引入 N-120 | 内核 + 后端 | 失败语义 |
| OD-MF-05 | HITL/risk：manifest `safe/none` 是否仍适用；哪些模式需 preview→confirm | CCB/ARB + AI Owner | AI/HITL |
| OD-MF-06 | manifest/wire 对齐：`rotation`/mode/up-to 字段由谁定义、何时 freeze | CCB + shared Owner | 契约/版本 |

**TASK STATUS**：有细任务 **B-118**（B-C3；依赖 B-011/B-012/N-117）；不是 NO-FINE-TASK。
`B-121` 是 Modify Fillet，不在本卷。

---

### 2.3 `PartStudio/move_boundary` — 移动边界（Move Boundary） — NO-FINE-TASK

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=**B-C2**；kernel=N-C3（候选 N-117 extend）；
UI=C-C4（相邻 C-044）；solver=—；**无专属 B-1xx/N/C 细任务**；许可 **LICENSE-CHECK（随 N-117）**；
无现有 UI/实现；catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`MoveBoundaryTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

> **TASK STATUS：NO-FINE-TASK。** 当前 WBS/P-15 没有 moveBoundary 专属 B/N/C 任务；
> 不得借用 B-118（MoveFace）冒充，也不得在本文新造 ID。开工前必须先在 WBS/P-02/P-15
> 归位（见 OD-MB-01）；未归位前不得进入实现 AIRR 批准/编码。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P2）；目标语义=沿目标方向移动面边界。规格只有 registry 的 compact 语义（no dedicated detailed Onshape clause）；边界类型/距离范围/选择集均需 live/规格补证。**无任务、无实现、无 UI、无 DTO**；Gate 不变。 |
| **参考/验收** | 参考：registry `onshapeSemantics`“移动面边界（§3.10 表，无独立详细条款）”；Onshape `ps-core.md` §4.7 的 Move Face 不包含独立 Move Boundary 条款（不得把 Move Face 条款直接当 Move Boundary 规格）；C0 行。验收（规划，未执行，范围待任务归位后细化）：**正常**=沿目标方向移动面边界；**边界**=可移动边界类型/距离范围 live；**失败**=边界边无效或移动后几何无效 → fail closed、零写。 |
| **参数/DTO** | registry target `MoveBoundaryTarget`；字段 `edge`（reference）、`distance`（quantity,length）；**无运行时 DTO**、**无 manifest entry**；无方向/模式/边界类型字段；若实现需新契约（ADR/CCB）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:557d57a4357ea0c4c19f89eeaa7670dd1f32e03499c95649ed3b52bfc8b6561c`；无 DTO/manifest/freeze；shared `direct-edit.ts` 的 `DIRECT_EDIT_KINDS` **不包含** moveBoundary（只有 moveFace/deleteFace/replaceFace/modifyFillet/offsetFace/flip）；若走直改必须先扩展契约（ADR/CCB），不得静默映射到 moveFace。 |
| **kernel** | C0 N-C3；**候选 N-117（local ops extend）**；**无专属 N 任务**；LICENSE-CHECK（随 N-117）；无内核证据；不得把“extend 在 N-117 内”当作 moveBoundary 已覆盖的证明。 |
| **backend** | C0 B-C2；**无专属 B-1xx**；不得借用 B-118 或 B-020；当前无实现。开工前必须在 WBS/P-15 指派 B 任务（或明确并入某个已存在任务并改 WBS，不在本卷造 ID）。 |
| **UI** | C-C4；相邻 C-044；无专属 C-04x；无入口；若实现，需先定义选择/预览/HITL/undo。 |
| **solver** | 无；C0 solver=[]；不是约束求解。 |
| **身份/历史/ports** | **未定义**；需先决定直改行还是参数化 feature 行。直改合同当前没有 moveBoundary kind，需扩展（ADR/CCB）；参数化则需新 FeatureType/DTO。无论哪种，都必须有持久面/边引用、row/history、失败零写；不得无契约先写行。 |
| **事务/undo** | 未定义；若实现，走标准事务/one-undo/失败零写；HITL 由风险审查决定；不得先做“不可撤销”的边界移动。 |
| **权限/审计** | 未定义；若实现，沿用 ACL/租约/actor/receipt/审计；不得绕过。 |
| **测试证据** | 目标（待任务归位后）：E0/E1/E2/E3；当前**无**；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI；无 toolId；不得为未定义语义注册 AI 工具；若实现，HITL 由风险审查决定。 |
| **许可/Disposition** | **LICENSE-CHECK**（随 N-117）；无 blocked-license；无许可结论；未关闭前不计入 conformance。 |
| **版本/default off** | 无入口；若实现 default off；不改 v1；新契约需版本 bump/ADR/CCB。 |
| **回滚** | 无代码/无数据；若未来实现，按卷级回滚；不迁移/不回填。 |
| **开放决策** | 见 2.3.1。 |

#### 2.3.1 move_boundary 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-MB-01 | **NO-FINE-TASK 归位**：在 WBS/P-02/P-15 指派专属 B/N/C 任务，或书面并入某个已存在任务并改 WBS；本卷不造 ID | WBS/P-02/P-15 Owner | 能否开工 |
| OD-MB-02 | 语义：什么是“边界”（face boundary loop / edge loop / extend）；与 Move Face/Extend 的边界 | ARB/内核 Owner | 规格/验收 |
| OD-MB-03 | 表示法：直改行（需扩展 `DIRECT_EDIT_KINDS`）还是参数化 feature；不得静默映射 moveFace | ARB/契约 Owner | 身份/契约 |
| OD-MB-04 | 内核：N-117 extend 是否足够；是否需新 N 任务/许可查核 | 内核 Owner | kernel/license |
| OD-MB-05 | UI/选择/预览/HITL/undo 的最小范围 | 前端 + ARB | E3/HITL |
| OD-MB-06 | 证据级与失败语义（自交/无效边/零写） | QA + 后端 | E2/E3 |

**TASK STATUS**：**NO-FINE-TASK**（无专属 B/N/C；未归位前不得开工）。

---

### 2.4 `PartStudio/replace_face` — 替换面（Replace Face）

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=B-C3；kernel=N-C3/N-117；
UI=C-C4（相邻 C-044）；solver=—；细任务 **B-119**；许可 **LICENSE-CHECK**；
当前 UI gated、editor IPC 未暴露；catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`ReplaceFaceTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P2）；目标语义=用面或曲面替换选定面（修剪/延伸旧面；支持多面、Offset distance、Flip alignment）。当前无 feature type、无运行时 DTO、UI gated；shared 直改合同含 `replaceFace` kind（destructive HITL），但未接线。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.7 Replace Face（Faces to replace / Faces to replace with；Offset distance；Flip alignment；默认为最近面；可多面；曲面可在 Parts list 隐藏/显示）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=单 body、一个/多个目标面 + 一个面/曲面工具、修剪/延伸、Offset/Flip；**边界**=多目标、多工具、曲面工具、方向翻转；**失败**=目标/工具无效、替换后几何无效、不可达/自交 → typed 错误、零写、HITL 取消零写。 |
| **参数/DTO** | registry `ReplaceFaceTarget`：`faces`（array,min 1）、`tool`（reference）；**无** offset/flip/multiple tools 字段；无运行时 DTO/manifest；shared `direct-edit.ts` 的 `replaceFace` 是通用 record kind，没有 typed params schema；若实现需新 DTO/schema（ADR/CCB）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:d841ffb111e5e3ab4036ebba95c67961d1386a435289c533a5d1b6981036de3c`；无 manifest/freeze；shared 直改合同 `map-direct-edit/1` 将 `replaceFace` 列为 **destructive**，强制 HITL；但该合同不是实现/证据。 |
| **kernel** | N-C3；**N-117**（replaceFace），LICENSE-CHECK；可能依赖 N-120 repair（LICENSE-CHECK）/N-122 stitch（LICENSE-CHECK）；**禁止** Heal（N-121 blocked-license）或应用层近似补面；替换面的拓扑修复路径必须逐 API 查核。 |
| **backend** | C0 B-C3；**B-119**（ReplaceFace），依赖 B-011/B-012/N-117；当前无实现；editor IPC 未暴露、UI gated；B-119 不得用 B-018 替代，不得在许可/修复路径未清前宣称 E2。 |
| **UI** | C-C4；相邻 C-044；当前 `ui.replaceFace=gated`；无可用工具；实现时必须 preview→confirm→commit、支持取消、错误呈现；不得静默降级为删除面。 |
| **solver** | 无；C0 solver=[]；不是约束求解。 |
| **身份/历史/ports** | 建议直改行：`DirectEditRecord`（`editKind=replaceFace`，destructive）；`sourceRefs`=body+被替换面+工具面，`targetRefs`=结果 body/面；provenance created/modified/consumed + `outputRevision`；端口未定义（registry ports=[]）；若产品树要求端口，需新定义；不得合成/回退 identity。 |
| **事务/undo** | `BriefcaseTxns.saveChanges`；一次动作一个 undo；**强制** preview→confirm→commit HITL；undo 恢复被替换面/相邻拓扑；失败零写；不得半替换/半持久化；preview 不进 undo。 |
| **权限/审计** | 标准 ACL/租约/actor/receipt + HITL 记录；破坏性替换必须审计；无服务账号直通；日志脱敏。 |
| **测试证据** | 目标：E0（DTO/负例）；E1（StandaloneDb 直改 HITL/undo/失败零写）；E2（真实栈 + N-117 replaceFace + 质量属性/闭合性）；E3（UI HITL/取消）。当前：**无**；只有 gated 状态，不构成证据；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI 工具；AI 不得新建 replace API；**破坏性 HITL 强制**；AI 不得自动确认；不得用“替换面”名义做 delete face 或 Heal 近似。 |
| **许可/Disposition** | **LICENSE-CHECK**（N-117）；无整行 blocked-license；Heal blocked-license 禁用；repair/stitch 如使用按 N-120/N-122 LICENSE-CHECK；未关闭前不计入 conformance。 |
| **版本/default off** | 无产品入口；保持 gated/default off；不改 v1；新 DTO/schema 需 ADR/CCB + 版本 bump。 |
| **回滚** | 关闭 flag/删除代码；无迁移/回填；若写行，旧客户端 fail-closed；undo 恢复；不得反向迁移。 |
| **开放决策** | 见 2.4.1。 |

#### 2.4.1 replace_face 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-RF-01 | 表示法：直改行（destructive）还是参数化 feature；不得双写 | ARB/后端 Owner | 身份/undo |
| OD-RF-02 | 内核修复路径：N-117 replaceFace + N-120/N-122 的允许范围；Heal 禁用 | 内核 Owner | 许可/正例 |
| OD-RF-03 | 多目标/多工具/Offset/Flip alignment 的 DTO 与语义 | CCB + shared Owner | 契约/版本 |
| OD-RF-04 | HITL 预览内容（替换面高亮/结果体/失败）与取消零写 | 前端 + QA | E3 |
| OD-RF-05 | 拓扑修复后的面/体身份与下游引用；端口是否定义 | ARB | identity/ports |
| OD-RF-06 | B-119 的验收范围/证据级；不得用 B-018 替代 | 后端 + QA | E2/E3 |

**TASK STATUS**：有细任务 **B-119**（B-C3；依赖 B-011/B-012/N-117）；不是 NO-FINE-TASK。

---

### 2.5 `PartStudio/plane` — 基准面（Plane）

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=B-C2；kernel=无；
UI=C-C4（无专属 C-04x）；solver=—；细任务 **B-146**；许可 **无 ACIS**；
当前 v1 `cPlane` FeatureOp + CPlaneDialog 为有限子集（partial）；manifest entry 存在；
catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`CPlaneTarget`；evidenceStatus=`doc-explicit`；
paramsVersion/definitionVersion=`0/0`；variant=`offset; planePoint; lineAngle; pointNormal; threePoint; midPlane; curvePoint; tangent`；
migration.fromLegacy=`cPlane`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P2）；目标语义=Onshape 8 种构造类型（Offset / Plane point / Line angle / Point normal / Three point / Mid plane / Curve point / Tangent）+ Flip normal/alignment。**现有 v1 cPlane 只覆盖 reference+offset/world origin 与 advanced lineAngle/linePoint/threePoints 的有限/只读子集**；缺少面/MC/圆边/曲线/圆柱面引用、Mid plane、Curve point、Tangent；能力账本 `feature.cPlane=partial`、`ui.cPlane=partial`。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.8 Plane（8 类型；基础实体 Plane/Point/Line；Flip normal；预选面默认 Offset、预选线+点默认 Point normal；右键 Size to Part Studio/Section view）；registry `doc-explicit` 与 normal/boundary/failure。验收（规划，未执行）：**正常**=8 类型逐一构造且平面姿态/法向/原点正确；**边界**=Flip normal/Flip alignment/Opposite；预选默认；**失败**=参考几何无效、三点共线、Mid plane 两平面不平行且不相交、Tangent 非圆柱面 → typed 错误、零写。 |
| **参数/DTO** | registry `CPlaneTarget`：`type` enum + `base`/`distance`/`opposite`/`flipNormal`/`plane`/`point`/`line`/`reference`/`angle`/`axis`/`points[3]`/`plane1`/`plane2`/`flipAlignment`/`curve`/`cylinderFace`。**运行时 `CPlaneParams`**：`reference`（世界基准面）、`offsetMm`、`origin`、`flipNormal`、`line`、`angleDeg`、`point`、`threePoints`；**无** type discriminator/face/MC/圆边/curve/cylinderFace/plane1/plane2/flipAlignment/opposite；manifest `cPlane` params 含 registry 字段但运行时并不全部消费；form 仅 type/distance/opposite/flipNormal/angle/flipAlignment。**manifest ≠ wire ≠ UI**，见 2.5.1。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:81b9a69f9382228071e0432c63c52eaa26c236595b13403e642b3a77dc75bc31`；manifest entry `cPlane`（paramVersion 0、shadow、output `main`/plane/one、preview none、risk safe、hitl none、aiSpec `luban.feature.cPlane`/`dslEligible:false`）；**未冻结**；新增 8 类型字段/引用需要 ADR/CCB + 版本 bump。 |
| **kernel** | **无内核 op**（C0 kernel=[]）；基准面是解析几何/引用派生，不进入 ACIS；不得为 Plane 新增 ACIS op 或伪装 native 能力；若参考几何来自 body 面/边，只做引用解析和持久身份，不做几何修补。 |
| **backend** | C0 B-C2；**B-146**（Datum Plane；无内核 op），依赖 B-011；现有 v1 cPlane FeatureOp partial；B-146 的 8 类型/引用完整验收未实现；B-146 不得以“cPlane 已存在”当作完成。 |
| **UI** | C-C4；无专属 C-04x；现有 CPlaneDialog 支持 reference/point/offset，advanced lineAngle/linePoint/threePoints 只读；无面/MC/圆边/曲线/圆柱面/ Mid plane/Tangent；扩展 UI 必须 default off，复用同一选择/预览/undo；不得新造第二套平面工具。 |
| **solver** | 无；C0 solver=[]；平面构造不是约束求解；参考草图点/线仍受草图求解结果约束，但本接口不调用 SolverCore。 |
| **身份/历史/ports** | 参数化 feature 行：`FeatureInstanceId`/`rowId`/`historyPosition`；输出 `main`/plane/one（manifest 已声明）；平面需持久 `PlaneRef`/引用身份供草图/特征消费；参考对象（base plane/face/MC/edge/line/point/curve/cylinder face）必须持久引用，失效 fail-closed；失败行不得伪装 active；读时零分配。 |
| **事务/undo** | FeatureOp insert/update 在 `BriefcaseTxns`/`EditTxn` 内；一次动作一个 undo；preview none（manifest）；失败零写；引用失效/退化不得半写；更新平面参数导致下游引用失效必须显式诊断，不得静默重定向。 |
| **权限/审计** | 标准 ACL/租约/actor/receipt；参考对象在同一文档时沿用文档权限；不得借 Plane 读取越权 body/文档；日志脱敏。 |
| **测试证据** | 目标：E0（8 类型 DTO/负例/退化）；E1（StandaloneDb insert/update/undo/重开）；E2（真实栈 + 平面姿态/法向/下游草图引用）；E3（UI）；当前：v1 cPlane 有限测试不是 8 类型接口的 E2/E3；本卷未运行测试。 |
| **AI/HITL** | manifest `aiSpec` `luban.feature.cPlane` shadow/`dslEligible:false`；AI 复用同一 FeatureOp/toolId；不得新建 MCP 平面 API；非破坏性，HITL none，除非引用跨文档/风险审查要求；AI 不得自动创建引用失效的平面。 |
| **许可/Disposition** | **无 ACIS**；无 blocked-license；平面解析不需要内核授权；不得借此绕开其他内核/许可门。 |
| **版本/default off** | 现有 v1 cPlane 有限路径保持；8 类型扩展 default off；不改 v1；新增字段/引用需 ADR/CCB + 版本 bump；manifest 保持 shadow。 |
| **回滚** | 关闭扩展 flag/删除代码；无迁移/回填；现有 cPlane 行保持可读；下游引用失效显式诊断；不得改写旧平面参数。 |
| **开放决策** | 见 2.5.1。 |

#### 2.5.1 plane 参数/DTO 对照（registry → 现状 → 缺口）

| 能力 | registry | 运行时 `CPlaneParams` | 现有 UI | 缺口 |
|---|---|---|---|---|
| Offset（平面/面/MC/圆边） | `type=offset`，`base`，`distance`，`opposite` | `reference`（仅世界基准面）+ `offsetMm` | reference + offset | 面/MC/圆边引用；`opposite`；type 判别 |
| Plane point | `type=planePoint`，`plane`，`point` | `origin`（世界点）+ reference 法线 | point/世界原点 | 任意平面引用 + 点 |
| Line angle | `type=lineAngle`，`line`，`reference`，`angle`，`opposite` | `line` + `angleDeg`（世界线） | advanced 只读 | 任意参考/线来源；可编辑 |
| Point normal | `type=pointNormal`，`point`，`axis` | 无 | 无 | 点 + 轴线/圆柱轴 |
| Three point | `type=threePoint`，`points[3]` | `threePoints[3]` | advanced 只读 | 可编辑；共线退化诊断 |
| Mid plane | `type=midPlane`，`plane1`，`plane2`，`flipAlignment`，`flipNormal` | 无 | 无 | 两平面引用；交线/平行中间；flip |
| Curve point | `type=curvePoint`，`curve`，`point` | 无 | 无 | 曲线引用；法向/原点 |
| Tangent | `type=tangent`，`cylinderFace`，`point`/`plane`，`flipNormal` | 无 | 无 | 圆柱面/点/平面；相切 |
| Flip normal/alignment | `flipNormal`、`flipAlignment`、`opposite` | 仅 `flipNormal` | flipNormal | 组合语义/命名统一 |

#### 2.5.2 plane 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-PL-01 | 契约命名/形态：`CPlaneTarget` vs `CPlaneParams` vs manifest `cPlane`；是否加 `type` 判别与 8 类型字段 | CCB + shared Owner | 契约/版本 |
| OD-PL-02 | 引用类型：面/MC/圆边/曲线/圆柱面/两平面的持久引用与失效语义 | ARB + 内核/草图 Owner | identity/下游 |
| OD-PL-03 | Mid plane/Curve point/Tangent 的几何/引用规则与失败边界 | 内核/几何 Owner | 验收 |
| OD-PL-04 | `opposite`/`flipNormal`/`flipAlignment` 的映射与 UI 命名 | 前端 + CCB | UI/契约 |
| OD-PL-05 | 现有 cPlane 有限路径如何迁移/扩展；是否 default off；旧行兼容 | 后端 + CCB | 回滚/版本 |
| OD-PL-06 | 输出 `main` plane 身份/`PlaneRef` 与下游草图/特征的引用规则 | ARB | ports/identity |

**TASK STATUS**：有细任务 **B-146**（B-C2；无内核 op；依赖 B-011）；不是 NO-FINE-TASK。

---

### 2.6 `PartStudio/helix` — 螺旋（Helix）

**身份/索引**：F1；C0 scope=covered；阶段 P2；C0 backend=B-C2；kernel=N-C4/N-130；
UI=C-C4（无专属 C-04x）；solver=—；细任务 **B-147**；许可 **LICENSE-CHECK**
（`SPAcs` 未授权路径即 blocked-license）；无现有 feature/DTO/UI；catalog `catalog-only` 不变；
本卷 Draft AIRR。
registry：targetDto=`HelixTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P2）；目标语义=以轴/螺距/圈数/锥度创建螺旋（registry）；Onshape 还包括 Cylinder/Cone、Axis、Circle 三类、Input type（Turns/Pitch/Turns and pitch）、Start angle/point、Height/End point、Computed revolutions、旋向、Show start/end profiles、不消耗源零件。**本卷不把它等同于 External Thread**（N-136/B-149 blocked-license，不在本卷）。无实现、无 UI、无运行时 DTO。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.8 Helix（三类输入；Turns/Pitch/Turns and pitch；Start angle/point；Height/End point；Computed revolutions 取舍；Clockwise/Counterclockwise；Show start/end profiles；不消耗源零件；spring 工作流）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=轴/螺距/圈数/锥度；**边界**=revolutions>=1、旋向、start/end、computed rounding、open path；**失败**=轴无效、螺距/圈数/锥度非法、退化（Circle 同平面端点零高度）→ fail closed、零写。 |
| **参数/DTO** | registry `HelixTarget`：`axis`（reference）、`pitch`（quantity,length）、`revolutions`（number,min 1）、`taper`（quantity,angle）；**无运行时 DTO**、**无 manifest entry**。shared 仅有 `SweepPathSpec` 的 helix 变体（`origin`/`axis`/`radius`/`pitch`/`turns`/`handedness`/`startDirection`；无 taper；是 sweep 路径载荷，不是 standalone Helix feature），**不能替代本接口**（见 2.6.1）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:6f10841578a2978fe2a069717dfcd50992e4c6cc0254581550353c2c67417ad1`；无 manifest/freeze；targetDto 不是运行时 DTO；若新增 Helix DTO/FeatureType/端口，必须 ADR/CCB + 版本 bump。 |
| **kernel** | C0 N-C4；**N-130**（曲线：3D spline/bridging/composite/edit），LICENSE-CHECK；`SPAcs` 未授权路径即 blocked-license；N-131 依赖 N-130 但更偏曲线求交/投影，不能默认覆盖 Helix；**N-136 External Thread 是 blocked-license，禁止借用**。N-130 是否真的能提供 Cylinder/Cone/Axis/Circle 三类 Helix、taper、computed revolutions，必须单独 conformance，不能凭“曲线模块存在”推断。 |
| **backend** | C0 B-C2；**B-147**（Helix：轴/螺距/圈数/锥度），依赖 B-140..144/N-130；当前无实现；thread 语义归 B-149（blocked-license），不得混入 B-147；B-147 不得以 sweep path helix 代替。 |
| **UI** | C-C4；无专属 C-04x；无入口；实现时必须定义三类输入、字段校验、预览（可选）、失败显式；不得用 External Thread 的 UI 入口冒充 Helix。 |
| **solver** | 无；C0 solver=[]；Helix 是几何曲线/构造，不调用 SolverCore；不把螺旋参数求解写成约束求解。 |
| **身份/历史/ports** | 参数化 feature 行（若选此表示）：`FeatureInstanceId`/`rowId`/`historyPosition`；输出端口**未定义**（registry `ports:[]`）；需先决定输出是 curve、body 还是无 body 的构造（开放决策）；若 curve，建议 `main`/curve/one；若 body，`main`/body/one；不得凭 registry 空数组假定无输出。轴引用持久；失败行不伪装 active；读时零分配。 |
| **事务/undo** | FeatureOp insert/update 在 `BriefcaseTxns`/`EditTxn`；一次动作一个 undo；失败零写；不消耗源零件（Onshape 语义）；preview 可选/待定；不得半建曲线/半建 body。 |
| **权限/审计** | 标准 ACL/租约/actor/receipt；轴/参考 body 同文档权限；日志脱敏；无服务账号。 |
| **测试证据** | 目标：E0（DTO/负例）；E1（StandaloneDb）；E1+E2（N-130 ctest/op conformance/握手）；E2（backend 特征）；E3（UI）。当前：**无**；sweep path helix 的既有测试不是 Helix feature 证据；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI；无 toolId；不得注册 AI 工具；非破坏性，HITL none/可选；若未来 AI 入口，复用同一 FeatureOp/事务/审计。 |
| **许可/Disposition** | **LICENSE-CHECK**（N-130）；`SPAcs` 未授权路径 blocked-license；无整行 blocked-license；**不得**把 Helix 自动等同 External Thread（N-136/B-149 blocked）；未关闭前只做查核/负例。 |
| **版本/default off** | 无入口；default off；不改 v1；新 DTO/FeatureType 需 ADR/CCB + 版本 bump。 |
| **回滚** | 关闭 flag/删除代码；无迁移/回填；旧文档不受影响；若写行，旧客户端 fail-closed；不反向迁移。 |
| **开放决策** | 见 2.6.2。 |

#### 2.6.1 helix 参数/DTO 对照

| 能力 | registry `HelixTarget` | shared 现状 | 缺口 |
|---|---|---|---|
| 轴 | `axis` reference | `SweepPathSpec.helix.axis`（世界向量） | 轴来源（线/边/MC Z）/持久引用；standalone |
| 螺距 | `pitch` length | `SweepPathSpec.helix.pitch` | 语义一致但仅 sweep path |
| 圈数 | `revolutions` min 1 | `SweepPathSpec.helix.turns` | 名称/边界/小数/computed rounding |
| 锥度 | `taper` angle | 无 | 新增；Cylinder/Cone 语义 |
| 半径/起点/旋向 | registry 未列 | `origin`/`radius`/`startDirection`/`handedness` | registry 与 Onshape 字段更丰富；需统一 |
| 输出 | 无 ports | sweep path 不是 feature | 输出 kind/port 未定义 |

#### 2.6.2 helix 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-HX-01 | Helix 是曲线特征、实体特征还是仅螺纹支撑；与 N-136/B-149 的硬边界 | ARB/内核 Owner | 范围/许可 |
| OD-HX-02 | N-130 是否覆盖 Cylinder/Cone/Axis/Circle、taper、computed rounding；是否需新 N 任务/ADR | 内核 Owner | kernel/E2 |
| OD-HX-03 | 输出 kind/port（curve/body/none）与下游消费（sweep/thread） | ARB | identity/ports |
| OD-HX-04 | DTO 字段：axis/pitch/revolutions/taper/radius/start/handedness；是否复用 `SweepPathSpec` 形态 | CCB + shared Owner | 契约/版本 |
| OD-HX-05 | B-147 的验收范围/证据级；B-149 明确不混入 | 后端 + QA | E2/E3 |
| OD-HX-06 | UI 三类输入与失败呈现；是否 preview | 前端 + ARB | E3 |

**TASK STATUS**：有细任务 **B-147**（B-C2；依赖 B-140..144/N-130；thread 语义归 B-149）；不是 NO-FINE-TASK。

---

### 2.7 `PartStudio/mate_connector` — Mate Connector — NO-FINE-TASK

**身份/索引**：F1；C0 scope=covered；阶段 P3；C0 backend=**B-C10**（无专属 B-1xx）；
kernel=无；UI=C-C8/C-036；solver=—；**无专属 B-1xx/N/C 细任务**；许可 **无 ACIS**；
当前 UI gated；shared 有 assembly/mate 身份类型但不是 Part Studio feature；
catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`MateConnectorTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

> **TASK STATUS：NO-FINE-TASK。** B-C10 是包级槽位；B-020（配置/在上下文）是相邻任务，
> 不是 Mate Connector 实现；WBS/P-15 没有专属 B-1xx/C-04x。开工前必须先在 WBS/P-15 归位
> （OD-MC-01）；不得借用 B-020 冒充，也不得在本文造 ID。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P3）；目标语义=由原点、Z 轴、X 轴创建 Mate connector（registry）；Onshape 还包括 On entity/Between entities、推理点、Realign、Move、Flip primary/Reorient secondary、Owner Entity/Attachment、显示隐藏、Part Studio/Assembly 复用。当前无 Part Studio feature、无 DTO、无 UI（gated）；shared `MateConnectorId`/assembly mate 类型不是本接口实现。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.8 Mate Connector（On entity/Between entities；推理点；Shift 锁定；Realign；Move；Flip primary/Reorient secondary；Owner/Attachment；Part Studio 与 Assembly 可见性独立；Part Studio MC 可被装配实例复用）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=原点+Z+X 创建有效局部坐标系；**边界**=On entity/Between entities、推理点、翻转/重定向、owner entity；**失败**=原点/轴无效、坐标系退化/共线 → fail closed、零写。 |
| **参数/DTO** | registry `MateConnectorTarget`：`origin`（reference）、`zAxis`（reference）、`xAxis`（reference）；**无** type（On entity/Between）、realign/move/flip/owner/attachment/name/visibility；无运行时 DTO/manifest；若实现需新 DTO/schema（ADR/CCB）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:b2ae18c6c2ba56e23cf68969e6309c5ee8819d713322c3f10e4d48cc6a63bb0f`；无 manifest/freeze；shared 的 `MateConnectorId`/assembly 身份是装配域契约，不等于 Part Studio feature DTO；不得凭名字造 DTO。 |
| **kernel** | **无**；C0 kernel=[]；局部坐标系是解析/引用，不进入 ACIS；不得为 MC 新增内核 op。 |
| **backend** | C0 B-C10（包级）；**无专属 B-1xx**；B-020 是配置/在上下文相邻任务，不是 MC 实现；当前无实现；开工前必须归位任务（OD-MC-01），不得用“B-C10 包存在”当作已覆盖。 |
| **UI** | C-C8；C-036（配置/在上下文 UI）；当前 `ui.mateConnector=gated`；无工具；实现时需定义 Part Studio vs Assembly 的入口/可见性；不得把装配 Mate 对话框直接当 Part Studio MC。 |
| **solver** | 无；C0 solver=[]；创建局部坐标系不调用求解器；装配 Mate 求解（NS-005..NS-008、B-151）是装配域，不在本接口；不得因 MC 与 Mate 相关就引入 3D solver。 |
| **身份/历史/ports** | **未定义**。需决定：Part Studio feature 行还是装配/上下文实体；输出是 coordinate frame/MC ref 还是没有 port；owner entity/attachment；`MateConnectorId` 持久身份与可见性；是否进入树/端口。无论哪种，都必须持久 identity、失败零写、读时零分配；不得用 assembly occurrence 身份冒充 Part Studio MC。 |
| **事务/undo** | 若作为 feature：FeatureOp/EditTxn，一次动作一个 undo；失败零写；非破坏性；HITL none（除非跨文档/风险审查）。若作为装配实体：走装配域标准事务；不得两套。 |
| **权限/审计** | 标准 ACL/租约/actor/receipt；owner entity 同文档权限；Assembly 复用需装配权限；日志脱敏；无服务账号。 |
| **测试证据** | 目标：E0/E1（DTO/负例/身份）；E2（backend）；E3（UI/Part Studio vs Assembly）；当前**无**；`ui.mateConnector=gated` 不是 E2/E3；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI；无 toolId；不得注册 AI 工具；非破坏性 HITL none；若未来 AI，复用同一 feature/事务/审计。 |
| **许可/Disposition** | **无 ACIS**；无 blocked-license；不得借 MC 绕开装配/Mate 求解或数据权限门。 |
| **版本/default off** | 无入口；保持 gated；default off；不改 v1；新 DTO/FeatureType 需 ADR/CCB + 版本 bump。 |
| **回滚** | 无代码/无数据；若实现，关闭 flag/删除 feature；无迁移/回填；不修改装配源。 |
| **开放决策** | 见 2.7.1。 |

#### 2.7.1 mate_connector 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-MC-01 | **NO-FINE-TASK 归位**：在 WBS/P-15 指派专属 B/C 任务（B-C10 包内细化或新 ID 走 WBS 修订） | WBS/P-15 Owner | 能否开工 |
| OD-MC-02 | Part Studio MC vs Assembly Mate Connector 的边界/复用/可见性 | ARB + 装配 Owner | 范围/身份 |
| OD-MC-03 | 输出：feature row/port 还是纯引用；`MateConnectorId` 持久化与 owner entity | ARB/契约 Owner | identity/ports |
| OD-MC-04 | On entity/Between entities、推理点、Realign/Move/Flip 的最小切片 | 前端 + ARB | UI/E3 |
| OD-MC-05 | 与装配 Mate 求解的边界；本接口不调用 SolverCore | 装配/求解 Owner | solver/范围 |
| OD-MC-06 | UI C-C8/C-036 的入口与 gated 状态 | 前端 | E3 |

**TASK STATUS**：**NO-FINE-TASK**（无专属 B-1xx/C-04x；未归位前不得开工）。

---

### 2.8 `PartStudio/derived` — 派生（Derived）

**身份/索引**：F1；C0 scope=covered；阶段 P3；C0 backend=**B-C5**（与 **B-C10** 包范围重叠）；
kernel=无；UI=C-C8/C-036；solver=—；细任务 **B-125**（B-C5）；许可 **无 ACIS**；
当前 UI gated；shared assembly 有 derived part kind/lineage，但不是 Part Studio Derived feature；
catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`DerivedTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P3）；目标语义=从源零件/特征派生并随源更新；Onshape 包括同文档/其他文档/同文档其他版本、Part Studio/零件/曲面/曲线/草图/平面/活动钣金/MC、单向链接、Location/Placement、Include properties/MC、子特征列表、版本更新、无环引用。当前无 Part Studio feature、无 DTO、无 UI（gated）；shared assembly derived 不是本接口实现。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.9 Derived（插入对象；同/其他文档/版本；Preserve active sheet metal；Locations/Base origin/Base mate connector；Include MC/properties；子特征列表；版本链接/更新；单向/无环；同一 Part Studio/配置不可重复派生；派生 MC 刚性；性能建议）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=从有效源/版本派生并随源更新；**边界**=同/其他文档、版本 pin、多 Location、Include properties/MC、sheet metal；**失败**=源无效、循环引用、同一源重复派生、无版本/无权限 → fail closed、零写。 |
| **参数/DTO** | registry `DerivedTarget`：`source`（reference）、`options`（list,array）；**无** document/version/element/feature/placement/include/update policy；无运行时 DTO/manifest；若实现需新 DTO/schema（ADR/CCB）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:f9c52c3de35b94af8d349a6b2ee22fcd848bb7f7bd032bd2550220ad09424971`；无 manifest/freeze；跨文档身份/版本 pin 需要新契约；不得凭 targetDto 造 DTO。 |
| **kernel** | **无**；C0 kernel=[]；派生是数据/上下文引用与求值，不是内核 op；不得把派生几何复制成第二事实源。 |
| **backend** | C0 **B-C5**；**B-125**（Derived），依赖 B-001/X-001；**B-C10 包范围也包含 Derived/Composite/在上下文** → 包归属冲突（见 OD-DV-01）；当前无实现；不得用 B-020 代替 B-125 验收。 |
| **UI** | C-C8；C-036（配置/在上下文 UI）；当前 `ui.derived=gated`；无工具；实现时需文档选择/版本/放置/更新 UI；不得把装配插入当 Derived。 |
| **solver** | 无；C0 solver=[]；派生不调用 SolverCore；若派生件后续进入装配，装配定位/求解属装配域，不在本接口。 |
| **身份/历史/ports** | 需要：源文档/元素/特征/版本的持久引用 + `derivedFrom` lineage；单向、无环；同一源/配置不可重复派生；输出 body/part set 或 derived feature 的身份；端口未定义（registry ports=[]）；版本 pin 必须是具体版本，不能 float head；不得复制源 facts 当本地 params；读时零分配。 |
| **事务/undo** | FeatureOp/EditTxn；一次动作一个 undo；外部版本更新必须 preview→confirm；失败零写；源版本 pin 不变；不得静默更新；不得半派生/半链接。 |
| **权限/审计** | 源文档/版本读权限 + 链接权限；跨文档 ACL；actor/receipt；更新/重链审计；不得借 service account 读越权源；公开仓不写私有路径。 |
| **测试证据** | 目标：E0（DTO/版本/负例）；E1（StandaloneDb 链接/更新/undo）；E2（backend + 跨文档）；E3（UI）；当前**无**；`ui.derived=gated` 不是证据；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI；AI 不得自动链接/更新外部文档；写入口需 HITL（至少外部版本更新）；复用同一 feature/事务/审计。 |
| **许可/Disposition** | **无 ACIS**；无 blocked-license；受 Hub ACL/版本权限约束；不得绕过文档权限。 |
| **版本/default off** | 无入口；保持 gated；default off；不改 v1；新 DTO/跨文档契约需 ADR/CCB + 版本 bump。 |
| **回滚** | 删除派生链接/feature 不修改源；无迁移/回填；目标文档旧行可读；不得反向写源；撤销更新回到 pin 版本。 |
| **开放决策** | 见 2.8.1。 |

#### 2.8.1 derived 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-DV-01 | **包归属**：C0/WBS 的 B-C5+B-125 与 B-C10 包范围的 Derived 重叠；谁拥有实现/验收 | WBS/C0 Owner + ARB | 任务/槽位 |
| OD-DV-02 | 源范围：同文档/其他文档/版本；是否支持 Part Studio/零件/曲面/曲线/草图/平面/MC/钣金 | ARB + Hub Owner | 范围/契约 |
| OD-DV-03 | 身份/端口：derived feature vs derived part/body set；`derivedFrom` lineage；输出 | ARB/契约 Owner | identity/ports |
| OD-DV-04 | 版本 pin/更新策略；head vs concrete；更新 all/selective；HITL | Hub/后端 Owner | 事务/审计 |
| OD-DV-05 | 循环/重复派生/不可见性/MC 刚性的规则与错误码 | 后端 + QA | 验收 |
| OD-DV-06 | DTO/跨文档引用 schema 与版本 bump；不得凭 targetDto 造 DTO | CCB + shared Owner | 契约/版本 |

**TASK STATUS**：有细任务 **B-125**（B-C5；依赖 B-001/X-001）；不是 NO-FINE-TASK；
但存在 B-C5/B-C10 包归属冲突，须先裁决（OD-DV-01）。

---

### 2.9 `PartStudio/composite_part` — 复合零件（Composite Part）

**身份/索引**：F1；C0 scope=covered；阶段 P3；C0 backend=**B-C5**（与 **B-C10** 包范围重叠）；
kernel=无；UI=C-C8/C-036；solver=—；细任务 **B-124**（B-C5）；许可 **无 ACIS**；
当前 UI gated；shared assembly 有 composite part kind，但不是 Part Studio Composite Part feature；
catalog `catalog-only` 不变；本卷 Draft AIRR。
registry：targetDto=`CompositePartTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`。

| 字段 | 内容 |
|---|---|
| **状态/范围** | Draft/Proposed；后续（P3）；目标语义=把多个实体合并为一个复合零件；Onshape 包括 closed/open、成员消耗/保留、特征/装配/发布/工程图/BOM/元数据、Dissolve/Ignore、导出拆成独立零件、复合不拥有 MC。当前无 Part Studio feature、无 DTO、无 UI（gated）；shared assembly composite 不是本接口实现。Gate 不变。 |
| **参考/验收** | 参考：Onshape `ps-core.md` §4.9 Composite Part（输入零件/曲面/曲线/点；Closed 消耗成员；Open 不消耗；可施加特征/装配/发布/工程图/BOM/元数据；Dissolve/Ignore；导出拆成独立零件；复合不拥有 MC；closed 消耗其他组合、open 引用不消耗；两个 open 可重叠）；registry normal/boundary/failure。验收（规划，未执行）：**正常**=多实体合并为复合件；**边界**=closed/open、成员消耗、单 body、多类型、嵌入组合；**失败**=实体集合为空/含无效实体、闭合成员冲突 → fail closed、零写、成员不丢失。 |
| **参数/DTO** | registry `CompositePartTarget`：`bodies`（selection,array,min 1）；**无** closed/open、名称、成员类型、下游元数据；无运行时 DTO/manifest；若实现需新 DTO/schema（ADR/CCB）。 |
| **契约** | C-C1 + C-C1a；registry `contractHash=sha256:0c69909d933dc535251b925eae850d44544fbfc9dfbaa1a3f58a5cb88fea6a1d`；无 manifest/freeze；新 DTO/body set 契约需 ADR/CCB。 |
| **kernel** | **无**；C0 kernel=[]；复合件是 body set/成员语义，不是几何 op；不得为 Composite 新增内核布尔/合并 op 来伪造 close；不得改变成员几何。 |
| **backend** | C0 **B-C5**；**B-124**（Composite part），依赖 B-105；**B-C10 包范围也包含 Derived/Composite** → 包归属冲突（OD-CP-01）；当前无实现；不得用 B-020 代替 B-124 验收。 |
| **UI** | C-C8；C-036；当前 `ui.compositePart=gated`；无工具；实现时需 closed/open/成员选择/命名/Dissolve/Ignore；不得把装配组合/Delete Part 当 Composite。 |
| **solver** | 无；C0 solver=[]；不调用 SolverCore；成员定位/装配求解不在本接口。 |
| **身份/历史/ports** | 需要：composite part/body set 的持久身份；成员 refs（body/part）；closed 消耗成员 / open 不消耗；复合不拥有 MC；成员 MC 仍属成员；输出 port 未定义（registry ports=[]）；下游 BOM/装配/发布按成员/复合身份；不得用成员身份合成复合身份；读时零分配。 |
| **事务/undo** | FeatureOp/EditTxn；一次动作一个 undo；closed 模式消耗成员 → 建议 HITL preview→confirm；失败零写；不得半合并/成员丢失；Dissolve/撤销必须恢复成员。 |
| **权限/审计** | 标准 ACL/租约/actor/receipt；成员 body 同文档权限；closed 消耗/元数据变更审计；无服务账号；日志脱敏。 |
| **测试证据** | 目标：E0（DTO/负例）；E1（StandaloneDb closed/open/undo/重开）；E2（backend/成员身份/下游 BOM）；E3（UI）；当前**无**；`ui.compositePart=gated` 不是证据；本卷未运行测试。 |
| **AI/HITL** | 无 manifest/AI；AI 不得自动 closed（消耗成员）；写入口至少 preview→confirm；复用同一 feature/事务/审计；不得新建“组合零件”MCP API。 |
| **许可/Disposition** | **无 ACIS**；无 blocked-license；受文档 ACL 约束；不得借 Composite 绕过 body/装配权限。 |
| **版本/default off** | 无入口；保持 gated；default off；不改 v1；新 DTO/body set 契约需 ADR/CCB + 版本 bump。 |
| **回滚** | 删除复合 feature/关闭 flag；无迁移/回填；成员 body 必须保留/恢复；旧文档可读；不得反向改写成员几何。 |
| **开放决策** | 见 2.9.1。 |

#### 2.9.1 composite_part 开放决策

| ID | 决策 | 建议裁决方 | 影响 |
|---|---|---|---|
| OD-CP-01 | **包归属**：C0/WBS 的 B-C5+B-124 与 B-C10 包范围的 Composite 重叠；谁拥有实现/验收 | WBS/C0 Owner + ARB | 任务/槽位 |
| OD-CP-02 | 语义：composite part vs body set vs 装配组合；closed/open 消耗规则 | ARB + 后端/装配 Owner | 范围/身份 |
| OD-CP-03 | 身份/端口：复合 part/body set 持久身份；成员 refs；下游 BOM/发布 | ARB/契约 Owner | identity/ports |
| OD-CP-04 | HITL：closed/ dissolve 的 preview→confirm；成员恢复 | 前端 + QA | 事务/HITL |
| OD-CP-05 | DTO：closed/open/名称/成员/元数据 schema | CCB + shared Owner | 契约/版本 |
| OD-CP-06 | 与 Delete Part（`delete_part`，B-C8/B-018）Dissolve/Ignore 的边界 | 后端 + ARB | 范围/失败 |

**TASK STATUS**：有细任务 **B-124**（B-C5；依赖 B-105）；不是 NO-FINE-TASK；
但存在 B-C5/B-C10 包归属冲突，须先裁决（OD-CP-01）。

---

### 2.10 `PartStudio/add_custom_features` — 添加自定义特征（Add Custom Features） — Disposition AIRR

> **Disposition AIRR（非产品功能）。**
>
> **TASK STATUS：NO-FINE-TASK（Disposition）。** 本项是 **FeatureScript 排除（D11 #6）**，
> 不是产品功能、不是任务、不是排期、不是 capability；不提供入口/API/脚本执行器。
> 本卷把它列为 10 项之一仅为 C-C0 F1 的完整性，**不得当作可开工功能**。
> **Disposition 数 = 1。**

**排除理由（Disposition rationale）**：D11 #6 明确“FeatureScript 继续排除”；C-C0 将本项标为
`excluded`。本项不是 capability gap，而是**范围排除**：它会引入脚本/自定义特征执行面
（第二套建模/脚本 API、沙箱、版本/依赖、安全与许可边界），与 P0-05 单一建模管道、
P0-07 契约唯一/公私边界冲突；当前没有经 Owner 批准的产品需求与任务，也没有可验收的
产品语义。**不得以“添加自定义特征”名义引入 FeatureScript 解释器、脚本编辑器或第二套
建模 API。**

**身份/索引**：F1；C0 scope=**excluded**；阶段=非本期；C0 backend=B-C2（登记槽位，不实现）；
kernel=无；UI=C-C4（登记槽位，不暴露）；solver=—；**无任务**；许可 n/a；
catalog `catalog-only / excluded`；本卷 Draft Disposition AIRR。
registry：targetDto=`CustomFeatureTarget`；evidenceStatus=`doc-implied`；
paramsVersion/definitionVersion=`0/0`；variant 无；migration.fromLegacy=`none`；
registry notes 明确自定义特征产品化在 registry 之外、没有脚本/参数 schema。

| 字段 | 内容 |
|---|---|
| **状态/范围** | **excluded / non-product**。D11 #6“FeatureScript 继续排除”；C-C0 scope=excluded；不是首切片、不是后续排期、不是任务。**不实现、不接线、不暴露、不验收、不提供脚本执行。** Gate 不变。 |
| **参考/验收** | 参考仅用于说明排除边界：Onshape `ps-core.md` §4.9 Add Custom Features（FeatureScript/Feature Studio/发布/沙箱/版本/安全边界）；registry `CustomFeatureTarget`（`script`/`params`，无 schema）。**这些不是产品规格**；本项无验收、无 e2e、无证据级。 |
| **参数/DTO** | 无产品 DTO、无 manifest、无 schema；registry 的 `script`/`params` 只是目标名摘要，**不实现**；不得凭 registry 造脚本 DTO/执行器。 |
| **契约** | 仅 C-C1 的 registry 登记槽位；registry `contractHash=sha256:91270f6f005d4e2102cc9a9d206ab30cc1de2014aba0cbf9c8f3b7a7e7210165`（登记值，不是实现契约）；**C-C1a N/A**；无运行时契约、无版本 bump、无 freeze；不得引入 FeatureScript/自定义特征的第二套建模 API。 |
| **kernel** | 无（FeatureScript 解释器排除）；不进入 `SolidKernel.h`/PSBRep；不得借“自定义特征”名义接内核/脚本。 |
| **backend** | C0 B-C2 仅登记槽位；**不实现、不接线**；不得新增 RPC/feature type/脚本求值。 |
| **UI** | C-C4 仅登记槽位；**不暴露**；不提供“添加自定义特征”入口、工具栏、Feature Studio、脚本编辑器。 |
| **solver** | 无；不调用 SolverCore；不提供脚本求解入口。 |
| **身份/历史/ports** | N/A；不产生 feature row/port/identity；不得把 FeatureScript 自定义特征注册为 `LubanFeatureType`。 |
| **事务/undo** | N/A；无写入；不得提供绕过 `BriefcaseTxns` 的脚本写路径。 |
| **权限/审计** | N/A；无脚本执行/沙箱；若未来重开，必须重新定义沙箱/权限/审计（见重开条件）。 |
| **测试证据** | 无；excluded，不进入 E0–E4；不得用 Onshape 文档/示例当验收证据。 |
| **AI/HITL** | 无 AI 工具；不提供脚本/自定义特征生成/执行；AI 不得以“自定义特征”名义生成第二套建模 API；若未来重开，必须 HITL + 沙箱 + 审计。 |
| **许可/Disposition** | **n/a；FeatureScript 排除（D11 #6）**。不是 license 已清，而是**不纳入本期产品范围**；不得把 Custom Feature 产品化。 |
| **版本/default off** | 无版本、无 default、无入口；不 bump 任何版本；不得以“实验/预览”名义默认开启。 |
| **回滚** | 无代码/无数据；无需回滚；不得留下脚本执行/注册残片。 |
| **开放决策** | 仅重开条件；见 2.10.1。 |

#### 2.10.1 add_custom_features 的重开条件（Disposition）

| ID | 条件 | 建议裁决方 | 说明 |
|---|---|---|---|
| OD-AC-01 | **撤销 D11 #6**：Owner 明确书面决定把 FeatureScript/自定义特征重新纳入范围 | Owner | 仅 Owner 决策，不由工程/目录代决 |
| OD-AC-02 | **ADR + 完整 AIRR**：定义自定义特征模型、脚本沙箱、版本/依赖、失败语义、审计 | ARB/CCB + Owner | 新契约/执行器必须 ADR |
| OD-AC-03 | **安全/许可**：沙箱隔离、资源限制、代码来源/签名/权限、许可审查；不得引入第二套建模 API | 安全 + Legal + ARB | 重开前必须关闭 |
| OD-AC-04 | **任务/验收**：重新在 WBS/P-02/P-15 指派任务与 E0–E4 证据；当前无任务 | WBS/QA Owner | 未完成前保持 excluded |
| OD-AC-05 | **AI/HITL**：若允许 AI 生成/调用自定义特征，必须 HITL + 审计 + 禁止越权/回传 | AI Owner + 安全 | 不得自动化脚本执行 |

**Disposition 结论**：`add_custom_features` 当前**排除**；无任务；不是产品功能；
不得宣称 supported/已实现/已排期。只有 OD-AC-01..05 全部满足后才可重新进入 AIRR/任务流程。

---

## 3. 任务/归属总表（不新增 ID）

| interfaceId | 细任务 | 槽位 | 依赖/备注 | 状态 |
|---|---|---|---|---|
| `PartStudio/delete_face` | **B-120** | B-C3 | B-011/B-012/N-117；DeleteFaces face blocked-kernel | 有任务；正例 blocked |
| `PartStudio/move_face` | **B-118** | B-C3 | B-011/B-012/N-117；现有 v1 offset partial | 有任务；完整范围未实现 |
| `PartStudio/move_boundary` | **NO-FINE-TASK** | B-C2 | 无专属 B/N/C；候选 N-117 extend；不得借 B-118 | 无任务；不得开工 |
| `PartStudio/replace_face` | **B-119** | B-C3 | B-011/B-012/N-117；UI gated | 有任务；未实现 |
| `PartStudio/plane` | **B-146** | B-C2 | 无内核 op；依赖 B-011；现有 cPlane partial | 有任务；8 类型未实现 |
| `PartStudio/helix` | **B-147** | B-C2 | B-140..144/N-130；thread 语义 B-149（不混入） | 有任务；未实现 |
| `PartStudio/mate_connector` | **NO-FINE-TASK** | B-C10 | 无专属 B-1xx；B-020 不是实现；C-C8/C-036 | 无任务；不得开工 |
| `PartStudio/derived` | **B-125** | B-C5 | B-001/X-001；B-C10 包范围重叠 | 有任务；包归属待裁决 |
| `PartStudio/composite_part` | **B-124** | B-C5 | B-105；B-C10 包范围重叠 | 有任务；包归属待裁决 |
| `PartStudio/add_custom_features` | **NO-FINE-TASK（Disposition）** | B-C2 登记槽位 | excluded；D11 #6；不实现 | 无任务；非产品功能 |

> B-121（Modify Fillet）是 B-C3 的相邻任务，但**不在本卷 10 项**；不得把它当
> delete/move/replace face 的任务。B-149（External Thread）不在本卷；不得把它当 Helix。
> B-020（配置/在上下文）不是 Mate Connector/Derived/Composite 的实现任务；其是否与
> B-C10 的 Derived/Composite 包重叠由 OD-DV-01/OD-CP-01 裁决。

---

## 4. 许可/Disposition 汇总

| 类别 | 项 | 口径 |
|---|---|---|
| **LICENSE-CHECK（5）** | delete_face、move_face、move_boundary、replace_face、helix | 只做查核/负例/已登记基线内工作；书面结论/Register 关闭前不计入 conformance |
| **blocked-kernel（1，附加）** | delete_face（`DeleteFaces` face） | 不是 blocked-license；但无已证明 cap/repair 路径；禁止 Heal/近似 |
| **无 ACIS（4）** | plane、mate_connector、derived、composite_part | 无内核 op；不得借此绕开其他许可/权限门 |
| **excluded（1）** | add_custom_features | FeatureScript 排除（D11 #6）；Disposition；非产品功能 |
| **整行 blocked-license（0）** | 无 | 本卷没有整行 LICENSE-GAP |
| **路径性 blocked-license** | helix 的 `SPAcs` 未授权路径 | 未授权即 blocked-license；不等于整行 blocked |
| **明确不借用** | Heal（N-121）、External Thread（N-136/B-149）、Feature removal（N-119）、Warp（N-118） | 均为 blocked-license；不在本卷接口内；不得当替代实现 |

> `LICENSE-CHECK` 不等于“已授权”，也不等于“可产品化”；`blocked-kernel` 不等于
> “license 已清”；`无 ACIS` 不等于“无其他门”。所有未授权/未查清路径 fail-closed，
> 不得以应用层近似实现替代。

---

## 5. 开放决策汇总（按条目）

> 以下 ID 是**文档局部 ID**（OD-DF/MF/MB/RF/PL/HX/MC/DV/CP/AC），不是 WBS/C-C0 的全局
> OD/任务 ID；进入正式评审时由对应 Owner 转正式编号/登记。本卷不新造 B/N/C 任务。

| 条目 | 开放决策数 | 关键决策 |
|---|---:|---|
| delete_face | 6 | 表示法；blocked-kernel 解除；实体→曲面/端口；选择/HITL；DTO；B-120 验收 |
| move_face | 6 | 现有 FeatureOp vs 直改；最小切片；N-117/N-120 许可；自交；HITL；manifest/wire |
| move_boundary | 6 | **NO-FINE-TASK 归位**；边界语义；表示法；内核；UI；证据 |
| replace_face | 6 | 直改 vs 参数化；修复路径/Heal 禁用；DTO；HITL；身份；B-119 |
| plane | 6 | 契约命名/8 类型；引用；Mid plane/Tangent；flip 命名；旧 cPlane 扩展；PlaneRef/端口 |
| helix | 6 | 曲线 vs 实体/螺纹；N-130 覆盖；输出；DTO；B-147；UI |
| mate_connector | 6 | **NO-FINE-TASK 归位**；Part Studio vs Assembly；身份/端口；推理/Realign；solver 边界；UI |
| derived | 6 | **B-C5/B-C10 归属**；源范围；身份/端口；版本 pin/更新；循环/重复；DTO |
| composite_part | 6 | **B-C5/B-C10 归属**；composite vs body set；身份/端口；HITL；DTO；Dissolve 边界 |
| add_custom_features | 5 | 重开条件（Owner/ADR/安全许可/任务/AI-HITL） |

> 本卷**没有**为任何开放决策声称已裁决；Owner 2026-12-12 的“全部批准”只覆盖既有
> 文档/方向（`OWNER-APPROVAL-2026-12-12.md`），不覆盖本卷新增的 10 项 AIRR，也不关闭
> 上述局部决策。本卷保持 Draft/Proposed。

### 5.1 评审结论（Draft，非批准）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **Draft 已有**（§1.2 + 各条参数/DTO）；未评审、未签收 |
| 跨仓影响明确 | **Draft 已识别**（§1.14）；未评审、未签收 |
| P0 例外 | **无新增**（本卷不启用功能、不写代码；未来若需例外，另行登记 `EXCEPTIONS.md`） |
| ADR | **条件性需要**：新增 DTO/字段/FeatureType/直改 kind/跨文档引用契约/脚本重开/新 native op 均必须 ADR；本卷不代替 ADR |
| 评审状态 | **未评审**；Owner 未签本卷；10 项均为 Draft/Proposed |
| Owner 签字 | **无正式签字栏**（卷文档已获 `OWNER-APPROVAL-2026-12-12` 第二轮 Owner 批准；逐项 AIRR/CCB/ARB 仍开放） |
| 结论 | **Draft / Proposed；不是批准、不是实现、不是证据** |

**建议评审顺序**：ARB（身份/端口/直改表示法/跨文档）→ 内核 Owner（N-117/N-130 许可与
blocked-kernel）→ 后端（B-118/119/120/124/125/146/147）→ 前端（C-C4/C-C8、HITL/预览）→
QA（E0–E3 证据）→ CCB（DTO/schema/版本/错误码）。NO-FINE-TASK 项必须在任务归位后
才可进入该评审队列。

---

## 6. 不宣称

- 不宣称本卷是 10 项的批准 AIRR、接口冻结、实现授权、测试/验收证据、产品启用或发布。
- 不宣称任何一项已实现、已测试、已接真栈、已支持、已 full、已 1:1 对齐；能力账本仍
  **full=0**；`feature.cPlane`/`feature.moveFace` 仍是 **partial**（即使 UI 入口有 “full”
  内部标记，也不是接口 full 声明）；`ui.deleteFace` 仍 blocked-kernel；`ui.replaceFace`/
  `ui.derived`/`ui.compositePart`/`ui.mateConnector` 仍 gated。
- 不宣称 `covered`、`doc-explicit`、`doc-implied`、目标 E2/E3 是能力/许可/实现证据。
- 不宣称 registry targetDto 是运行时 DTO；不宣称 manifest 已 freeze/enforce；
  cPlane/moveFace 的 manifest 仍 shadow、paramVersion 0。
- 不宣称 1.92 已冻结/已发布/已启用；`CONTRACT-CHANGE-BOARD` 与 freeze matrix 的冲突未统一。
- 不宣称 `delete_face` 正例可用；它仍 blocked-kernel。不宣称 Heal/External Thread 可用；
  二者 blocked-license，不在本卷。
- 不宣称 helix 可用或等同 External Thread；N-130 仍 LICENSE-CHECK，`SPAcs` 未授权路径
  blocked-license。
- 不宣称 derived/composite/mate_connector 的 B-C5/B-C10 归属已裁决；该冲突仍开放。
- 不宣称 `add_custom_features` 是产品功能；它是 excluded/Disposition，无任务、无排期。
- **Gate 基线保持不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  能力账本 full=0、无 release；W0 reviewed=5/accepted=0；v1 仍是产品默认写路径。**
- 本卷未运行测试/构建/StandaloneDb/Playwright/真栈/发布命令；未修改产品代码、契约、schema、
  native、测试、冻结记录；除本文件外未写任何文件；未 commit/push。

---

## 7. 来源清单（只读）

| 文档 | 本卷使用点 |
|---|---|
| `docs/architecture/AIRR-TEMPLATE.md` | 17 字段/开工门禁 |
| `docs/architecture/AIRR-CATALOG-FEATURES-2026-12-12.md` | 10 项目录、槽位、许可口径、开放决策 |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | 10 行 scope、contract/kernel/backend/ui/solver、generatedAt |
| `docs/parity/part-studio-interface-registry.json` | interfaceId/targetDto/fields/acceptance/contractHash |
| `docs/parity/CAPABILITY-LEDGER.md` / `capability-ledger.json` | partial/gated/blocked-kernel/full=0 |
| `docs/parity/KERNEL-BOUNDARIES.md` | DeleteFaces blocked-kernel；Thicken/External Thread blocked-license |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-117/N-130/N-115/N-120/N-121/N-136、License/Disposition |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | FeatureOp/ordered evaluator/事务/undo |
| `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md` | B-C8/B-C10、派生/复合/在上下文 |
| `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md` | 逐特征 AIRR 必填项/流程 |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B-118/119/120、B-124/125、B-146/147、槽位 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3/B-C5/B-C10 |
| `docs/superpowers/specs/2026-12-11-project-replan-design.md` | D11：FeatureScript 排除（#6） |
| `docs/architecture/OWNER-APPROVAL-2026-12-12.md` | 既有批准范围/边界；不覆盖本卷 |
| `docs/research/onshape-help-analysis/sections/ps-core.md` | §4.7/§4.8/§4.9/§5 语义参考 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | `CPlaneParams`/`MoveFaceParams`/`LubanFeatureType`/`FeatureParams` |
| `luban-cad/packages/shared/src/generated/feature-manifest.json` | 21 entries、shadow、0/21 frozen、cPlane/moveFace |
| `luban-cad/packages/shared/src/modeling/direct-edit.ts` | `map-direct-edit/1`、direct-edit kinds/HITL（pure contract） |
| `luban-cad/packages/shared/src/modeling/{identity,history-ports,history-contract}.ts` | 身份/历史/端口共用模型 |
| `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts` | 当前 UI gated/full 标记与 cPlane scope note |
| `luban-cad/apps/web/src/modules/part-studio/dialogs/{CPlaneDialog,MoveFaceDialog}.tsx` | 当前 cPlane/moveFace 有限 UI 范围 |

---

**文档结束。**
