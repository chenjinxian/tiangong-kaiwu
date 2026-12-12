# AIRR-lite / Tool Spec 目录 — X registry（4）+ C-C0 非 registry（21）

> **审计后状态口径（2026-12-12）**：
> - Cross：detailed 2 为 FT-READ/FT-EDIT（Draft）；Feature Tree 独立评审 Conditional/3 blocking，未批准。
> - shared 1.92：`CONTRACT-CHANGE-BOARD` 记录 CCB-20261211-003 为 Approved default-off，
>   而 `INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突；在正式冻结记录统一前，
>   本文按“状态冲突未统一、保守视为未冻结”处理，不宣称已冻结。
> - C-C0 JSON 的 `generatedAt` 以 `docs/parity/c0-capability-traceability-matrix.json` 为准；
>   MD 头部时间可能有差异。

> **文档类型：AIRR-lite / Tool Spec 目录（catalog），不是完整 AIRR。**
> **状态：Draft / Proposed（2026-12-12）。**
>
> 本文不是 AIRR/ADR/CCB/ARB/Owner 批准，不是接口冻结，不是开工授权，不是
> 实现/验收/发布证据；不改变任何产品默认、版本、Gate、Stage 或 Release。
> 每项开工前仍必须按 P-13 完成完整 AIRR（含复用矩阵、跨仓影响、回滚计划），
> 新契约/schema/native/渲染/求解器/迁移另行 ADR；**本目录不替代开工前的完整
> AIRR**。
>
> **Gate 基线（精确，本文不改变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5、
> accepted=0；v1 仍是产品默认写路径；shared `interfaceVersion 1.92.0` 为
> Proposed（CCB-20261211-003 未签）；registry 126/122/153 仍 `unreconciled`。

---

## 1. 口径、计数与 ID 规则

### 1.1 计数（25 = 4 + 21）

| 口径 | 数量 | 说明 |
|---|---:|---|
| X family registry interfaceId | 4 | `PartStudio/variable`、`PartStudio/query_variable`、`PartStudio/tag`、`PartStudio/variable_table` |
| C-C0 非 registry 行 | 21 | TREE 2、EDIT 4、CONFIG 2、RENDER 2、CONTEXT 1、MBD 3、ASM 4、OTHER 3 |
| **合计** | **25** | **4 + 21** |
| AIRR 状态 detailed | 2 | `FT-READ`、`FT-EDIT`（仅指已有 FT-VS1 专门 AIRR 草案；不等于批准或完整范围） |
| AIRR 状态 catalog-only | 23 | 25 − 2；其中 20 项为可开工候选目录，3 项为 OTHER 非本期（deferred/excluded/out-of-scope） |
| 非本期（在 25 内） | 3 | `DRAWING` deferred、`FEATURESCRIPT` excluded、`PDM-RELEASE` out-of-scope |
| 排除/延期登记（含 25 外） | 6 + D12 边界 | DRAWING、FEATURESCRIPT、PDM-RELEASE、Simulation、Standard Content、Flex PCB；D12 为渲染边界，不是能力行 |

### 1.2 来源与读取方式

- **C0 矩阵/JSON**：`docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与
  `docs/parity/c0-capability-traceability-matrix.json`（生成
  2026-12-11T15:33:54.308Z；147 行 = 126 registry + 21 非 registry）。
- **registry（Node 只读）**：`docs/parity/part-studio-interface-registry.json`
  经 Node `JSON.parse` 只读读取，确认 `registryVersion=0.1.0`、
  `interfaces.length=126`、`reconciliation.status="unreconciled"`、X family
  恰 4 行；本目录引用其 `interfaceId`/`targetDto`/`variant`/`paramsVersion`/
  `definitionVersion`/`contractHash`。未修改 registry。
- **特征树专门 AIRR**：`docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`
  （FT-VS1，Draft/Proposed；覆盖 FT-READ 与 FT-EDIT 首切片）。
- **规划输入**：P-04、P-07、P-08、P-10、P-12、P-13、P-15；任务 ID 以
  `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` 附录 B 与
  P-15 为唯一权威。
- **契约草案**：ADR-MAP-06（Query/Selection）、ADR-MAP-12（Mate/Assembly）、
  ADR-MAP-13（Config）、ADR-MAP-14（Part metadata/Drawing/PMI）；均为
  Owner approved 的契约草案，实现/验收状态 not-run。

### 1.3 ID 规则（防编造、防混淆）

1. **4 个 X ID 是 registry 中真实存在的 `interfaceId`**；其行内容仍
   `unreconciled`，不因本目录而冻结（X-010b 待 C-001 和解）。
2. **21 个非 registry ID 是 C-C0 矩阵生成 ID**，不是 registry
   `interfaceId`，不是冻结标识。
3. **`FT-READ`/`FT-EDIT` 是 C-C0 矩阵生成 ID**。registry 中没有特征树
   `interfaceId`；`FeatureTree/*` 候选名未冻结、未批准、不得当作现有接口。
4. **F1 家族（Extrude/Revolve/Sweep/Loft/Fillet/...）是特征工具，不是树读取/
   编辑行**；本目录不把任何 F1 行计入 TREE/EDIT。S2 草图扩展同样不是实体
   特征。反之，树/编辑行也不得被当作 F1 特征。
5. **不新造 ID**：只使用上述 registry ID、C-C0 ID 与 WBS/P-15 已有 task ID。
   对没有专属细任务的项（如 `PartStudio/tag` 的 UI），写 `TBD / 待 WBS 归位`，
   不虚构 B/C/N/NS ID。
6. **C-C0 `covered` 只是计划覆盖**（gap 0 亦同），不是能力 `supported`/
   `full`、不是任务完成或验收证据；registry `doc-explicit` 与 C0 `planned`
   是来源标注，不是已执行证据。
7. **证据级是目标等级**（P-12），不是已执行结果；`paramsVersion`/
   `definitionVersion` 均为 0/0，X 行无 realStackRef，均未冻结。

### 1.4 证据级（P-12，目标而非结果）

| 级别 | 含义 | 本目录用法 |
|---|---|---|
| E0 | 单元/纯契约/解析器 | shared 契约、jsdom 组件测试 |
| E1 | 契约/组件/StandaloneDb | 组件边界；不能替代真栈 |
| E2 | 真栈隔离（真实服务/iModel/IPC/native） | backend/native/editor artifact |
| E3 | 端到端 UI/Agent/MCP 流程 | 用户可见能力 |
| E4 | 工业/发布（发布产物/DR/HA/规模） | 本期多数不要求，不得伪造 |

> E1 StandaloneDb、jsdom、mock 不能替代 E2/E3；`supported` 必须附不可伪造的
> E2/E3 真栈证据，且由 Q1/独立 runner 签收（P-12）。本目录未运行任何测试。

---

## 2. 总览（25 项）

| family | IDs | 数量 | AIRR 状态 |
|---|---|---|---:|---|
| X | `PartStudio/variable`、`PartStudio/query_variable`、`PartStudio/tag`、`PartStudio/variable_table` | 4 | catalog-only |
| TREE | `FT-READ`、`FT-EDIT` | 2 | **detailed**（FT-VS1；FT-EDIT 仅首切片） |
| EDIT | `EDIT-FEATURE`、`EDIT-BODY`、`VIEW-STATE`、`SELECT-MEASURE` | 4 | catalog-only |
| CONFIG | `CONFIG-PS`、`CONFIG-ASM` | 2 | catalog-only |
| RENDER | `MATERIAL-APPEARANCE`、`RENDER-ITWIN` | 2 | catalog-only |
| CONTEXT | `INCONTEXT` | 1 | catalog-only |
| MBD | `MBD-DIM`、`MBD-TOL`、`MBD-ANNOT` | 3 | catalog-only |
| ASM | `ASM-INSTANCE`、`ASM-MATE`、`ASM-BOM`、`ASM-INTERFERENCE` | 4 | catalog-only |
| OTHER | `DRAWING`、`FEATURESCRIPT`、`PDM-RELEASE` | 3 | catalog-only（非本期） |
| **合计** | — | **25** | detailed 2 / catalog-only 23 |

---

## 3. 跨项共同不变量（全部 25 项适用）

1. **单一写管道（P0-05）**：参数化建模只走 `LubanFeatureRpcInterface`
   FeatureOp；直改只走 `EditTools.startCommand` + `basicManipulationIpc`/
   `solidModelingIpc`；AI/Agent 复用同一 `toolId`/事务/审计，禁止第二套建模 API。
2. **契约唯一（P0-07）**：跨仓契约只认 `@luban-cad/shared`；版本变更必须
   bump + shared→backend→web 同批；不得出现并行 REST DTO 或第二份事实源。
3. **可撤销/HITL（P0-10）**：每个用户/Agent 操作走标准事务；一次用户动作
   恰好一个用户可见 undo 项；破坏性操作预览→确认→提交 + 审计；失败零写，
   禁止假成功 no-op。
4. **读面零写**：树/选择/测量/配置读取不触发 rebuild/写事务，不分配 ID，
   不改 `revision`/`journalSeq`/undo/changeset/ACL。
5. **单一树/单一事实源**：不建第二棵特征树、第二套选择/撤销状态机、第二份
   几何 stream；派生显示数据只作投影。
6. **身份规则**：身份在写入时分配并持久化，读时零合成；引用持久化；
   不得把 legacy `id`/`stableId`/数组下标当 canonical 身份。
7. **D12 渲染边界**：只走 iTwin WebGL；不做离线渲染、DanQing、自定义 PBR
   管线或第二渲染平台。
8. **许可 fail-closed**：未授权 ACIS 能力（含 blocked-license 行）只允许
   fail-closed/负例，不得接线、不得计入 supported/conformance 退出标准。
9. **证据纪律**：本目录的 E 级均为目标；“covered”“doc-explicit”“planned”
   不构成实现/验收/发布证据；不得伪造测试计数、真栈结果或发布状态。

---

## 4. X family（4 项，registry interfaceId）

> 4 行均来自 registry，`evidenceStatus=doc-explicit`，`paramsVersion=0`、
> `definitionVersion=0`；registry 行内容未冻结。任务映射中的 B/C 包来自
> C-C0，细任务来自 WBS/P-15；`C-007`/`C-008`/`C-010` 是 manifest/tool spec
> 生成物前置，不代替逐接口 AIRR。

### X-1 `PartStudio/variable` — 变量 (Variable)

- **family/domain**：X/metadata（registry interfaceId，非 C-C0 生成 ID）。
- **范围**：创建变量用于表达式、尺寸与特征；变量是 Feature list 中的特征，
  位置影响下游可用性；支持 Length/Angle/Number/Any 与 Measured。
- **contract**：`C-C1`（C0 映射）；`VariableTarget`；variant
  `length; angle; number; any`；contractHash
  `sha256:dd0a49d37203fb233b7b34f2569556ca5b2c02ccd3fec9a1bea9fc3e18683d3a`。
- **任务**：kernel：无（C0 `—`）；backend：`B-C5` → `B-122`
  （Variables/expressions）；UI：`C-C4` → `C-045`（变量/表达式 UI）；
  contract/tooling 前置：`C-007`/`C-008`/`C-010`。
- **验收（C0/registry，未执行）**：正常：四种类型、带单位、描述、Measured
  （§3.13.1）；边界：名称仅字母/数字/下划线、区分大小写、不以数字开头、
  不重复；失败：名称非法/重复、类型与值不匹配、循环依赖。
- **证据级（目标，未执行）**：E0+E1 契约；E2 后端（B-122）；E3 真栈 UI
  （C-045）。
- **AIRR 状态**：**catalog-only**（本目录不是 AIRR；开工前需 P-13 完整 AIRR）。
- **开放决策**：`variableId` 是否升格 canonical 行（X-33；P-04 Q4/P-07 Q7）；
  变量位置/历史序与下游可见性；Variable Studio/跨文档引用与版本；CSV 导入、
  单位与循环表达式（ADR-MAP-04）。

### X-2 `PartStudio/query_variable` — 查询变量 (Query Variable)

- **family/domain**：X/metadata（registry interfaceId）。
- **范围**：创建参数化选择组供下游动态使用；修改自动反映到所有下游；支持
  Selection/Criteria/Convexity/UpstreamFeature 与并/差/交。
- **contract**：`C-C1`；`QueryVariableTarget`；variant
  `selection; criteria; convexity; upstreamFeature`；contractHash
  `sha256:061ccd6d44c758bc1a315190fdef526285603ff940345bb1b100dd9ef8cf57f9`；
  Query 代数见 ADR-MAP-06（契约草案，not-run）。
- **任务**：kernel：`N-C4` → `N-124`（Query：faces/edges/vertices/
  point-in-body/ray）；backend：`B-C5` → `B-123`（Query variables）；UI：
  `C-C4` → `C-045`（变量 UI；query-variable 表单归属需在 C-045 内确认）。
- **验收（C0/registry，未执行）**：正常：四种 selectionType、并/差/交、
  下游联动（§3.13.2）；边界：selectionType 决定条件必填字段、选择集非空；
  失败：名称为空/重复、选择为空、组合无效。
- **证据级（目标，未执行）**：E0+E1 契约；E1+E2 kernel/query（N-124）；
  E2 后端（B-123）；E3 真栈 UI（C-045）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：QuerySpec 持久化/过滤语法（P-07 Q4）；`queryVariable` 作为
  deferred canonical 行（AIRR-FEATURE-TREE Q4）；dirty closure 与
  upstreamFeature/config/嵌套变量（ADR-MAP-06 §2.6）；按名绑定与重命名/
  移动后的闭包；N-124 kernel query 的持久引用语义。

### X-3 `PartStudio/tag` — 标签 (Tag)

- **family/domain**：X/metadata（registry interfaceId）。
- **范围**：给草图轮廓实体/零件打标签，用于 Frame、Sheet Metal Form、PCB 孔、
  自定义标准件；定义方向与属性。
- **contract**：`C-C1`；`TagTarget`；variant
  `frame; sheetMetalForm; pcbHole; customStandardContent`；contractHash
  `sha256:096744939b1f41d4eb027d0f3f5cdaadb85cffb29ab205fb6d0ad311a2fcdf74`。
- **任务**：kernel：无（C0 `—`）；backend：`B-C1`（C0 包映射；执行器），
  **无专属 WBS 细任务（TBD，须 WBS 归位；不得用 B-122/C-045 冒充完成）**；
  UI：`C-C4`，**细任务 TBD**；依赖 F3 钣金/框架能力（`B-130`/`B-131` 覆盖
  多数变体；`sheet_metal_form`/PCB 孔的专属任务需核对）。
- **验收（C0/registry，未执行）**：正常：Frame 标签、Form 标签、PCB 孔标签、
  自定义属性列（§3.13.3）；边界：属性列唯一、几何类型受 kind 约束；失败：
  几何无效、属性列重复、方向无效。
- **证据级（目标，未执行）**：E0+E1 契约；E2 后端（任务归位后）；E3 真栈 UI
  （任务归位后）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：Tag 元数据 schema/属性列/方向引用的持久化位置；
  `customStandardContent` 变体**不授权** D14 Standard Content，该变体产品化
  需 Owner/许可与 D14 重新裁决；Frame/Sheet Metal Form/PCB 依赖缺口；
  Tag 是 metadata 还是 Feature list 特征行的边界。

### X-4 `PartStudio/variable_table` — 变量表 (Variable Table)

- **family/domain**：X/metadata（registry interfaceId）。
- **范围**：在 Part Studio/Assembly 右侧创建、查看、编辑变量；可插入
  Variable Studio；支持 CSV 导入。
- **contract**：`C-C1`；`VariableTableTarget`；variant
  `partStudio; assembly`；contractHash
  `sha256:df7ab0416a630a9ab7d2259ca11ba607b91807f5314274372349ddcfacfd0ef3`。
- **任务**：kernel：无（C0 `—`）；backend：`B-C5` → `B-122`（变量/表达式）；
  UI：`C-C4` → `C-045`（变量 UI；variable_table 专属交互需在该任务内确认）；
  Assembly scope 与 `B-020`/`C-036` 的配置/装配上下文边界待定；
  tooling 前置：`C-007`/`C-010`。
- **验收（C0/registry，未执行）**：正常：新建/编辑变量、类型/值/描述、插入
  Variable Studio、CSV 导入（§3.13.4）；边界：跨文档引用需版本、变量名
  不重复；失败：名称非法/重复、跨文档无版本、类型不匹配。
- **证据级（目标，未执行）**：E0+E1 契约；E2 后端（B-122）；E3 真栈 UI
  （C-045）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：Part Studio/Assembly 两种 scope 的持久化与权限；Variable
  Studio 的文档/版本钉定与只读语义；CSV 导入的格式/校验/回滚；变量表与
  canonical variable 行、Config 定义的关系；跨文档引用与断链诊断。

---

## 5. C-C0 非 registry（21 项）

> 本节 21 个 ID 均为 C-C0 矩阵生成 ID，不是 registry interfaceId。
> `covered` 是计划覆盖；`planned` 是来源状态，不是证据。任务 ID 仅引用
> WBS/P-15 已有项。

### 5.1 TREE（2 项，detailed）

#### T-1 `FT-READ` — FeatureTree/history tree 读取与状态

- **family/domain**：TREE/feature-tree（C-C0 生成 ID；registry 无树接口）。
- **范围**：FeatureTree/history tree 读取与状态，含 9 类 row、5 态、ports、
  typed rows；产品树读取继续走 v1 `getFeatureTree`，1.92 `getHistoryTree`
  仅 default-off 只读诊断；不建第二棵树、不接管产品树、不新增 RPC。
- **contract**：`C-C1a`；`C-003d`（历史/特征树契约）；1.92 读 DTO
  （Proposed）；详细 AIRR：
  `AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`（FT-VS1）。
- **任务**：kernel：`N-C1`（C0 包映射；FT-VS1 不新增 native op）；backend：
  `B-C1a` → `B-015`（typed history/projection），读面零写；UI：`C-C2a` →
  `C-024`（历史树/特征树；契约部分归 C1、UI 归 C2）；contract：C1（C-024
  契约部分）。
- **验收（FT-VS1 A1–A4、A8–A10、A12，未执行）**：v1 产品树逐字不回归；
  typed read default off（`history/read-disabled`，web 零 RPC/零渲染）；
  无 canonical base 时 `read-unavailable` 且不返回空树/假 rows；V1/V2 严格
  判别、rowId/position/ports 唯一；读路径零写；不接产品树/不写第二 store；
  flag 回滚回 v1。
- **证据级（目标，未执行）**：E0+E1 shared 契约/单元；E1 StandaloneDb；
  E2/E3 隔离真栈（jsdom/StandaloneDb 不得替代）。
- **AIRR 状态**：**detailed**（FT-VS1 Draft/Proposed；只覆盖读取切片；未批准）。
- **开放决策**：是否为树定义 registry interfaceId（AIRR Q1）；typed read
  是否/何时 cutover（Q17）；legacy-only 文档长期 fail-closed（Q20）；variable
  canonical 行/deferred 行顺序（Q4）；错误码词表（Q5）；大树性能/分页（Q19）。

#### T-2 `FT-EDIT` — 特征树编辑

- **family/domain**：TREE/feature-tree（C-C0 生成 ID）。
- **范围**：C0 全量为 reorder/rollback/suppress/rename/delete/copy-paste/
  group/folder/dependency repair；**FT-VS1 detailed 仅覆盖首切片
  reorder/suppress/delete**；rollback/rename 扩展/copy-paste/group/folder/
  dependency repair 仍 catalog-only/TBD，需后续切片与决策。
- **contract**：`C-C1a`；`C-026`（树编辑契约）；v1 FeatureOp
  （`reorderFeature`/`setFeatureSuppressed`/`deleteFeature`），首切片不新增
  RPC。
- **任务**：kernel：无（C0 `—`）；backend：`B-C1a` → `B-017`；UI：`C-C2a`
  → `C-027`；contract：`C-026`（C1）；undo 依 `B-014`。
- **验收（FT-VS1 A5–A9、A11、A12，未执行）**：reorder 顺序/依赖/一次 undo/
  保存重开稳定；suppress 读面/下游/一次 undo/失败零写；delete 树与读面移除、
  无悬空引用、HITL 策略、一次 undo；读路径零写；无假成功；AI 同管道；
  flag 回滚。全量操作未覆盖，不得以首切片验收宣称 FT-EDIT 完成。
- **证据级（目标，未执行）**：E0+E1 契约；E2 后端/事务；E3 真栈 UI；每操作
  undo/零写 e2e 由独立 runner 签收。
- **AIRR 状态**：**detailed**（FT-VS1；仅首切片；未批准）。
- **开放决策**：reorder 语义/1 基与插入位（Q7）；suppress 级联（Q8）；
  delete HITL（Q9）；undo 权威（Q10）；rollback cursor/D-R6（Q11）；
  copy-paste 身份（Q12）；group/folder 存储模型（Q13）；dependency repair
  归属 FT-EDIT vs EDIT-FEATURE（Q14）；rename canonical 语义（Q15）；
  Agent 自动执行阈值（Q18）。

### 5.2 EDIT（4 项，catalog-only）

#### E-1 `EDIT-FEATURE` — 编辑特征/重定义/参数编辑/依赖修复

- **family/domain**：EDIT/modeling-edit（C-C0 生成 ID）。
- **范围**：编辑特征、重定义、参数编辑、依赖修复；走 FeatureOp 标准写管道。
- **contract**：`C-C1a`（C0）；依赖 `C-026` 树编辑契约边界。
- **任务**：kernel：无（C0 `—`）；backend：`B-C8` → `B-018`（依赖
  B-011/B-014/N-124）；UI：`C-C6` → `C-028`（依赖 C-024/C-040）。
- **验收（C0，planned）**：编辑→重建→undo e2e；失败零写；引用失效可诊断。
- **证据级（目标，未执行）**：E2 后端（B-018）；E3 真栈 UI（C-028）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：dependency repair 归属 FT-EDIT 还是 EDIT-FEATURE（AIRR
  Q14）；redefine/参数编辑的 undo 组语义；与 C-027 树编辑入口的边界；
  直改与 FeatureOp 共享租约/权限/审计的实现边界。

#### E-2 `EDIT-BODY` — delete/copy/move body

- **family/domain**：EDIT/modeling-edit。
- **范围**：body 级删除/复制/移动；走标准编辑管道，共享写租约/事务/审计。
- **contract**：`C-C1a`（C0）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C8` → `B-018`；UI：`C-C6`
  → `C-028`。
- **验收（C0，planned）**：body 操作 e2e；失败零写；undo 可恢复。
- **证据级（目标，未执行）**：E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：body 身份与引用（BodyId/PartId/OutputRef）；copy/move 是否
  新建身份；直改 vs FeatureOp 的操作归属；破坏性操作的 HITL 级别。

#### E-3 `VIEW-STATE` — hide/show/isolate/section

- **family/domain**：EDIT/modeling-edit。
- **范围**：隐藏/显示/隔离/剖切；显示状态，不进设计事实源。
- **contract**：`—`（C0 无 contract 映射）。
- **任务**：kernel：无；backend：`B-C8` → `B-018`；UI：`C-C6` → `C-028`。
- **验收（C0，planned）**：视图状态 e2e（不进设计事实源）。
- **证据级（目标，未执行）**：E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：session-only vs 持久显示状态；per-user vs 文档级；与
  Config/Display State 的关系；不得另存“UI 树 JSON”或第二套状态权威。

#### E-4 `SELECT-MEASURE` — selection/query/measure（含质量属性）

- **family/domain**：EDIT/modeling-edit。
- **范围**：选择集、Query 过滤器、测量（含质量属性）；读面不写。
- **contract**：`—`（C0 无 contract 映射）；Query/Selection 代数见
  ADR-MAP-06（契约草案，not-run）与 ADR-MAP-17/18。
- **任务**：kernel：`N-C4` → `N-124`（Query）；质量属性候选依赖 `N-125`
  （须在 AIRR 确认，C0 未直接映射）；backend：`B-C8` → `B-018`；UI：
  `C-C6` → `C-028`。
- **验收（C0，planned）**：选择/测量 e2e；Query 过滤可诊断；读面零写。
- **证据级（目标，未执行）**：E1+E2 kernel/query；E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：QuerySpec 持久化/过滤语法（P-07 Q4）；选择身份与稳定序列化；
  质量属性 oracle/单位/精度；测量语义；N-125 依赖是否纳入本行 AIRR。

### 5.3 CONFIG（2 项，catalog-only）

#### C-1 `CONFIG-PS` — Part Studio configurations/配置表/切换

- **family/domain**：CONFIG/configuration（C-C0 生成 ID）。
- **范围**：Part Studio 配置定义/实例/配置表/切换；可求值、可撤销、可持久化，
  不写几何。
- **contract**：`C-C1`；`C-003f`（配置契约子任务）；ADR-MAP-13
  （Owner approved 契约草案；验收 not-run）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C10` → `B-020`；UI：`C-C8`
  → `C-036`。
- **验收（C0，planned）**：配置切换 e2e；不写几何；失败零写。
- **证据级（目标，未执行）**：E2 后端（B-020）；E3 真栈 UI（C-036）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：ConfigDefinition/ConfigInstance schema/版本（ADR-MAP-13）；
  求值/抑制/可见性语义；与 variable table、materials、BOM 的联动；
  配置切换的 undo/审计；ADR-MAP-13 全部验收 not-run。

#### C-2 `CONFIG-ASM` — Assembly configurations

- **family/domain**：CONFIG/configuration。
- **范围**：装配配置；occurrence/mate 的配置化切换与持久化。
- **contract**：`C-C1`；`C-003f`；ADR-MAP-13。
- **任务**：kernel：无（C0 `—`）；backend：`B-C10` → `B-020`（依赖
  `B-150`）；UI：`C-C8` → `C-036`。
- **验收（C0，planned）**：装配配置 e2e；失败零写。
- **证据级（目标，未执行）**：E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：装配配置范围（occurrence/mate 抑制/参数）；BOM 与配置联动；
  Standard Content 排除（D14）；与 P-14 装配子任务边界；配置切换 undo。

### 5.4 RENDER（2 项，catalog-only）

#### R-1 `MATERIAL-APPEARANCE` — Material/Appearance

- **family/domain**：RENDER/material。
- **范围**：body/face 材质、外观库、材质属性；只影响显示属性，不进入几何
  内核，不建立第二套持久外观状态。
- **contract**：`C-C1`；材料引用与外观分离见 ADR-MAP-14 §2.2（契约草案，
  not-run）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C9` → `B-019`；UI：`C-C7`
  → `C-029`。
- **验收（C0，planned）**：材质应用 e2e；保存/重开可回读；无离线管线。
- **证据级（目标，未执行）**：E2 后端（B-019）；E2 artifact + E3 真栈 UI
  （C-029）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：材料库/外观 schema 与 Onshape 对齐深度（P-08 Q1）；PBR 到
  iTwin 映射/纹理范围（Q2）；面级/体级优先级/继承（Q3）；配置联动（Q4）；
  截图/导出是否本期（Q5）；材料资产许可（Q6）；D12。

#### R-2 `RENDER-ITWIN` — Render（iTwin WebGL 视口渲染/截图）

- **family/domain**：RENDER/render。
- **范围**：iTwin WebGL 视口渲染/截图；不做离线渲染、DanQing 或第二渲染
  管线。
- **contract**：`—`（C0 无 contract 映射）。
- **任务**：kernel：无；backend：无（C0 `—`）；UI：`C-C7` → `C-029`。
- **验收（C0，planned）**：视口渲染/截图 e2e；无第二管线。
- **证据级（目标，未执行）**：E2 artifact + E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：截图/导出范围与格式；是否属于本期；视口/视图状态边界；
  D12 仅 iTwin WebGL。

### 5.5 CONTEXT（1 项，catalog-only）

#### XC-1 `INCONTEXT` — In-context/Derived/Composite

- **family/domain**：CONTEXT/in-context。
- **范围**：上下文链接、Derived、Composite；不复制事实源，只存引用/参数；
  失效可诊断、可重算。
- **contract**：`C-C1`；`C-003f`；ADR-MAP-12 §2.7（in-context/Derived 边界，
  not-run）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C10` → `B-020`；细任务
  `B-124`（Composite part）/`B-125`（Derived）；UI：`C-C8` → `C-036`。
- **验收（C0，planned）**：派生/复合/在上下文 e2e；断链/失效可诊断。
- **证据级（目标，未执行）**：E2 后端（B-020/B-124/B-125）；E3 真栈 UI
  （C-036）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：in-context 链接语义/失效/重算/是否跨文档（P-07 Q2）；
  Derived/Composite 的事实源与求值边界（Q3）；`B-020` 依赖 `B-150`；
  F1 registry 行 `PartStudio/derived`/`composite_part` 仍是特征工具，不在
  本目录计数。

### 5.6 MBD（3 项，catalog-only）

#### M-1 `MBD-DIM` — MBD 尺寸标注

- **family/domain**：MBD/mbd-pmi。
- **范围**：3D MBD/PMI 尺寸标注；Drawing 不在本期，MBD 不做工程图投影服务。
- **contract**：`C-C1`；ADR-MAP-14 §2.5（PMI 独立、版本化 metadata 锚点；
  契约草案，not-run）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C4` → `B-132`；UI：`C-C4`
  → `C-048`。
- **验收（C0，planned）**：尺寸标注 e2e；annotation 可回读。
- **证据级（目标，未执行）**：E2 后端（B-132）；E3 真栈 UI（C-048）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：annotation 存储/身份/版本；单位/精度；与 Drawing typed tab/
  PMI 锚点的边界；Drawing 暂缓（D2/D11 #7）下的产品呈现；ADR-MAP-14 未运行。

#### M-2 `MBD-TOL` — MBD 公差

- **family/domain**：MBD/mbd-pmi。
- **范围**：3D PMI 公差；不与 Simulation/公差分析混同。
- **contract**：`C-C1`；ADR-MAP-14 §2.5。
- **任务**：kernel：无（C0 `—`）；backend：`B-C4` → `B-132`；UI：`C-C4`
  → `C-048`。
- **验收（C0，planned）**：公差 e2e；annotation 可回读。
- **证据级（目标，未执行）**：E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：公差模型/schema 与单位；GD&T/公差分析边界；Drawing 暂缓
  下的呈现；ADR-MAP-14 未运行。

#### M-3 `MBD-ANNOT` — MBD 注释/符号

- **family/domain**：MBD/mbd-pmi。
- **范围**：3D PMI 注释与符号；标准符号库来源/许可需登记。
- **contract**：`C-C1`；ADR-MAP-14 §2.5。
- **任务**：kernel：无（C0 `—`）；backend：`B-C4` → `B-132`；UI：`C-C4`
  → `C-048`。
- **验收（C0，planned）**：注释/符号 e2e；失败零写。
- **证据级（目标，未执行）**：E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：符号语义/库来源与许可；annotation 身份；与 Drawing/
  Standard Content 的排除边界；ADR-MAP-14 未运行。

### 5.7 ASM（4 项，catalog-only）

> 详细 Assembly 行见 C-002（48 行规划矩阵：41 covered 计划覆盖 + 7
> excluded/out-of-scope；`covered` 不是验收证据）。任务 ID 以 P-14/P-15
> 子任务为准；跨行 `B-157`（装配闭环/性能；依赖 `B-152..B-154`，子任务
> `B-157a` 含大装配规模）只承担闭环/性能证据。

#### A-1 `ASM-INSTANCE` — 装配实例/occurrence/变换

- **family/domain**：ASM/assembly。
- **范围**：装配 Tab/Model/scope、occurrence 树、实例变换/放置/Fix 状态、
  插入/复制/删除/替换、Group/pattern/mirror、显示状态、Named Positions、
  爆炸视图、链接文档引用更新。
- **contract**：`C-C1`；`C-003f`；C-002 明细；ADR-MAP-12 §2.2/§2.6
  （契约草案，not-run）。
- **任务**：kernel：无（C0 `—`）；backend：`B-C6` → `B-150`（子任务
  `B-150a`..`B-150j`）；UI：`C-C5` → `C-050`（子任务 `C-050a`..`C-050e`）。
- **验收（C0/C-002，planned）**：装配实例 e2e；occurrence/path/变换稳定；
  保存/重开/undo 可回读。
- **证据级（目标，未执行）**：E2 后端（B-150 系列）；E3 真栈 UI
  （C-050 系列）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：occurrence 身份/path；变换/Fix 语义；Group/pattern/mirror；
  Named Positions/Display States/爆炸；链接文档版本与 pin；Standard Content
  排除（D14）。

#### A-2 `ASM-MATE` — Mate/relations（10 类 + coupling）

- **family/domain**：ASM/assembly。
- **范围**：Mate/Relations；C0 摘要为 10 类 + coupling；C-002/P-14 进一步
  拆为 10 类 Mate + 4 类 Relations（Gear/Rack and Pinion/Screw/Linear），
  以 C-002/P-14 明细为准。Simulation/运动学/动力学不在本期。
- **contract**：`C-C1`；`C-003f`；C-002；ADR-MAP-12（契约草案，not-run）。
- **任务**：kernel/solver：`N-C6` → `NS-001`/`NS-002`/`NS-005`/`NS-006`/
  `NS-008`（SolverCore 3D）；backend：`B-C6` → `B-151`..`B-154`（子任务
  `B-151a`..`c`、`B-152a/b`、`B-153a/b`、`B-154a/b`）；UI：`C-C5` →
  `C-051`（子任务 `C-051a/b`）。
- **验收（C0/C-002，planned）**：Mate/闭环 e2e；DOF/冗余/冲突可诊断；
  失败零写；10 类 Mate + 4 类 Relations 逐类映射。
- **证据级（目标，未执行）**：E1+E2 SolverCore conformance/真实后端；
  E2 后端；E3 真栈 UI。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：Mate 类型/DOF/limits 语义；SolverCore 3D 后端选择/确定性/
  差分；冲突/冗余诊断；flexible subassembly/碰撞动力学/物理仿真 out-of-scope
  （ADR-MAP-12 §7）；Standard Content 排除；干涉/间隙由 ASM-INTERFERENCE
  单独承接，不等同物理仿真。

#### A-3 `ASM-BOM` — BOM

- **family/domain**：ASM/assembly。
- **范围**：BOM 结构/数量/属性/导出/模板；非几何 items/缺失料号/局部抑制/
  全局排除。
- **contract**：`C-C1`；`C-003f`；C-002。
- **任务**：kernel：无（C0 `—`）；backend：`B-C6` → `B-155`（子任务
  `B-155a/b`）；UI：`C-C5` → `C-052`（子任务 `C-052a`..`C-052d`）。
- **验收（C0/C-002，planned）**：BOM e2e；结构/数量/属性/导出可回读。
- **证据级（目标，未执行）**：E2 后端（B-155 系列）；E3 真栈 UI
  （C-052 系列）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：BOM 列/格式/模板；非几何 item 与料号；局部抑制/全局排除；
  Config/occurrence 联动；Standard Content 排除（D14）。

#### A-4 `ASM-INTERFERENCE` — 干涉/间隙

- **family/domain**：ASM/assembly。
- **范围**：装配干涉/间隙检测与测量；不是动力学/物理仿真。
- **contract**：`—`（C0 无 contract 映射）。
- **任务**：kernel：`N-C4` → `N-124`；backend：`B-C6` → `B-156`（子任务
  `B-156a`）；UI：`C-C5` → `C-050e`（干涉/间隙/测量）。
- **验收（C0/C-002，planned）**：干涉/间隙 e2e；已知案例可复现。
- **证据级（目标，未执行）**：E2 后端（B-156a）；E3 真栈 UI（C-050e）。
- **AIRR 状态**：**catalog-only**。
- **开放决策**：干涉/间隙定义与阈值；大装配性能；测量口径；不提供
  Simulation/动力学入口（D2）；与 ADR-MAP-12 早期 not-in-scope 表述的
  任务级边界待裁决。

### 5.8 OTHER（3 项，catalog-only，非本期）

> 本节 3 项为 deferred/excluded/out-of-scope（DRAWING/FEATURESCRIPT/PDM-RELEASE）；
> 其 kernel/backend/UI 任务显式 **N/A**，不派实现任务，不计入开工候选。

#### O-1 `DRAWING` — Drawing/工程图

- **family/domain**：OTHER/drawing。
- **范围**：Drawing/工程图；C-C0 标记 **deferred**。
- **contract**：`—`。
- **任务**：无（deferred；不派 B/C/N 任务）。
- **验收**：deferred；无 e2e。
- **证据级**：N/A（非本期）。
- **AIRR 状态**：**catalog-only + deferred**（D2/D11 #7；不进入 AIRR 队列）。
- **开放决策**：重新进入条件（D2/D11 #7）；ADR-MAP-14 仅定义有限的 Drawing
  typed tab/PMI 锚点契约（Draft/not-run），不构成产品 Drawing 能力；本轮
  不做 Drawing UI/服务/投影/导出。

#### O-2 `FEATURESCRIPT` — FeatureScript 自定义特征

- **family/domain**：OTHER/featurescript。
- **范围**：FeatureScript 自定义特征；C-C0 标记 **excluded**。
- **contract**：`—`。
- **任务**：无（excluded；不派任务）。
- **验收**：excluded；无 e2e。
- **证据级**：N/A（非本期）。
- **AIRR 状态**：**catalog-only + excluded**（D11 #6；不进入 AIRR 队列）。
- **开放决策**：重新进入需新 ADR/Owner 决策；不得提供自定义特征入口或
  第二套建模 API。

#### O-3 `PDM-RELEASE` — PDM/Release

- **family/domain**：OTHER/pdm。
- **范围**：PDM/Release；C-C0 标记 **out-of-scope**。
- **contract**：`—`。
- **任务**：无（out-of-scope；不派任务）。
- **验收**：out-of-scope；无 e2e。
- **证据级**：N/A（非本期）。
- **AIRR 状态**：**catalog-only + out-of-scope**（D2；不进入 AIRR 队列）。
- **开放决策**：PDM/Release 属未来产品域；本期不实现、不宣称发布工作流；
  Hub 版本/checkpoint 支持不等于 PDM/Release 产品能力。

---

## 6. 排除、延期、out-of-scope 与 D12 边界

| 项 | 处置 | 依据 | 本目录影响 |
|---|---|---|---|
| `DRAWING` | **deferred** | D2/D11 #7；C-C0 `deferred` | 不派任务、不写 AIRR；不宣称工程图能力 |
| `FEATURESCRIPT` | **excluded** | D11 #6；C-C0 `excluded` | 不派任务；不提供自定义特征入口 |
| `PDM-RELEASE` | **out-of-scope** | D2；C-C0 `out-of-scope` | 不派任务；不在本期 |
| Simulation（运动学/动力学/物理仿真） | **out-of-scope** | D2；P-10 §2 明确排除 | 不设入口/spec；ASM 不包含动力学/碰撞仿真 |
| Standard Content（标准件库） | **excluded** | D14；P-10 §2 | 不提供标准件库/插入入口；`PartStudio/tag` 的 `customStandardContent` 变体不构成 D14 授权 |
| Flex PCB | **excluded** | D13；registry F3 两行 excluded | 不在 25 项内；后续单独立项 |
| D12 渲染边界 | **边界（非能力项）** | D12；C0 MATERIAL/RENDER 备注；P-08 | 只走 iTwin WebGL；不做离线/DanQing/自定义 PBR/第二渲染管线 |

**明确要求（逐条）**

- **Drawing deferred**：本轮不提供 Drawing 工程图产品能力；ADR-MAP-14 的
  有限 typed tab/PMI 锚点契约不等于 Drawing 产品实现。
- **PDM/Release out-of-scope**：本轮不实现、不宣称 PDM/Release 工作流；
  Hub 文档/版本/checkpoint 能力不等于 PDM/Release。
- **Simulation out-of-scope**：不提供运动学/动力学/物理仿真入口；
  干涉/间隙（`ASM-INTERFERENCE`）是独立能力，不等同 Simulation。
- **Standard Content excluded**：不提供标准件库/标准件插入入口；Tag 的
  `customStandardContent` 变体、BOM/装配中的标准件需求均不得绕过 D14。
- **D12 iTwin WebGL only**：材质/外观与渲染只经 iTwin WebGL 显示管线；
  不做离线渲染、DanQing、自定义 PBR 管线或第二渲染平台；截图/导出仅作为
  iTwin 渲染结果（若本期启用，另行决策）。

---

## 7. 开工前检查清单（每项 25 项均适用）

1. **完整 AIRR（P-13 十项）**：接口身份、用户语义、参数/DTO、几何/内核/
   许可、身份/历史、事务/undo、权限/审计、测试/证据、AI 工具、发布/回退。
2. **复用矩阵**：逐项核对 iTwin/editor/native/官方 clients/参考实现；
   已有标准 API 时不得自造同类实现。
3. **跨仓影响**：X-001..X-010；shared→backend→web 同批；native 交付配对；
   Hub API 版本；registry 行内容冻结须待 C-001 和解（X-010b）。
4. **回滚计划**：default off、版本门、迁移/回填/回滚；不得依赖读时合成或
   静默降级。
5. **证据计划（P-12）**：E0–E4 分层；E2/E3 由 Q1/独立 runner 执行并签收；
   jsdom/StandaloneDb 不得替代真栈。
6. **任务归位**：先由 WBS/P-15 分配细任务 ID；无专属任务的项（如 Tag UI）
   先补 WBS，不得用相邻任务冒充完成。
7. **许可门**：blocked-license/未授权 ACIS 能力只做 fail-closed/负例；
   不得进入 supported/conformance 退出标准。
8. **HITL**：破坏性操作预览→确认→提交 + 审计；AI 复用同一 `toolId`。
9. **排除项**：不得引入 Drawing/PDM/Simulation/Standard Content 入口；
   不得违反 D12 渲染边界。

---

## 8. 不宣称

- 本文不是 AIRR/ADR/CCB/ARB/Owner 批准，不是接口冻结、不是开工授权、不是
  实现完成、不是验收证据、不是发布记录；**不替代每项开工前的完整 AIRR**。
- 不宣称任何能力 `supported`/`full`/`已实现`/`已验收`/`已发布`；C-C0
  `covered`/registry `doc-explicit`/C0 `planned` 均不等于能力完成。
- 不宣称 4 个 X registry 行已冻结或和解；registry 126/122/153 仍
  `unreconciled`；X-010b 未完成。
- 不宣称 `FT-READ`/`FT-EDIT` 已实现或已批准；FT-VS1 仅为 Draft/Proposed，
  FT-EDIT 首切片不含 rollback/rename 扩展/copy-paste/group/folder/
  dependency repair。
- 不宣称 Drawing、PDM/Release、Simulation、Standard Content、Flex PCB、
  FeatureScript 能力；相关项 deferred/excluded/out-of-scope。
- 不宣称 shared 1.92 已签/已冻结/已启用；CCB-20261211-003 仍
  Proposed/unsigned；R2 应用层门未实现。
- 未运行测试/构建/StandaloneDb/真栈/发布；未修改产品代码；未 commit/push。
- **Gate 基线保持：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、能力账本 full=0、无 release；W0 reviewed=5、accepted=0；
  v1 仍是产品默认写路径。**

---

## 9. 来源（仓库相对路径）

- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（C-C0，147 行）
- `docs/parity/c0-capability-traceability-matrix.json`（生成
  2026-12-11T15:33:54.308Z）
- `docs/parity/part-studio-interface-registry.json`（Node 只读；
  registryVersion 0.1.0；126 行；reconciliation.status=unreconciled）
- `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`
  （FT-VS1，Draft/Proposed）
- `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md`
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`
- `docs/superpowers/specs/2026-12-11-p07-b-edit-config-plan.md`
- `docs/superpowers/specs/2026-12-11-p08-b-material-plan.md`
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
- `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`
  （WBS 附录 B；任务 ID 唯一权威）
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md`
- `docs/architecture/ADR-MAP-13-config-definitions-DRAFT.md`
- `docs/architecture/ADR-MAP-14-part-metadata-drawing-and-visualization-DRAFT.md`
- `docs/architecture/ADR-MAP-17-query-resolve-rpc-2026-12-07.md`
- `docs/architecture/ADR-MAP-18-query-persistence-and-schema-2026-12-07.md`
- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`
- `docs/DEVELOPMENT-RULES.md`

---

*AIRR-lite / Tool Spec 目录（跨 family）；2026-12-12；Draft/Proposed；25 项 =
X 4 + C-C0 非 registry 21；detailed 2（FT-READ/FT-EDIT）/ catalog-only 23；
未批准、未冻结、未实现、未运行测试/真栈、未 commit/push；Gate 不变。*
