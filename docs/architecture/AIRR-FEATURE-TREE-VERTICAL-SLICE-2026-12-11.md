# AIRR — 特征树纵向切片（FT-VS1：v1 树读取 + 基础抑制/重命名/删除）修订

> **状态：Owner Approved / 未实现（原文 Draft / Proposed：2026-12-11 初稿；2026-12-12 按独立评审修订；2026-12-12 Owner 批准）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> - 本版按独立评审 `docs/superpowers/specs/2026-12-11-airr-feature-tree-review.md`
>   修订，关闭 B-01/B-02/B-03 并处理 H-01..H-04；逐项记录见
>   `docs/architecture/AIRR-FEATURE-TREE-BLOCKER-RESOLUTION-2026-12-12.md`。
>   **修订本身在 Owner 批准前不是批准；2026-12-12 Owner 已批准本文（Owner
>   Approved / 未实现）；CCB/ARB 独立签收与开工授权仍待。**
> - 本文件只登记范围、复用决策、契约边界、跨仓影响、证据要求与开放决策；
>   **不改变 v1 默认、不改变 Gate/Stage/Release、不改变能力账本、不启用任何能力**。
> - **不宣称任何能力已实现、已支持、已验收、已发布或已产品启用**；
>   本文引用的现有实现只作为“公开基线事实”，不是本切片的证据。
> - 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有
>   绝对路径、密钥、native 构建证据或客户数据。
> - 所有验收项必须由后续真栈/隔离栈证据关闭；workspace 单测或 jsdom 测试
>   不得单独宣称切片完成。
> - **1.92 状态口径（2026-12-12 更新）**：`LubanFeatureRpcInterface.interfaceVersion
>   = 1.92.0` 已提交并合入 main；checked-in `contract-bundle.json`
>   `source.dirty=false`（2026-12-12 只读基线），但 **G2 仍未冻结**。
>   CCB-20261211-003 在 `CONTRACT-CHANGE-BOARD.md` 记录为 Approved
>   default-off，而 `INTERFACE-FREEZE-MATRIX.md` 当前条目为 Proposed/未签；
>   **跨文档状态冲突未统一**。本文不使用“已冻结”作为免 ADR 依据，也不宣称
>   已签；所有“1.92 读面”均指 **default-off 读面**，不是 G2 通过、不是
>   产品启用。

- 标题：特征树（Feature Tree）首个纵向切片：v1 树读取 + 基础抑制/重命名/删除
  （VS1 S3 子集）
- 日期：2026-12-11（2026-12-12 修订）
- Owner：**Owner Approved（2026-12-12，指令“全部批准”）**；原“未指派/未
  签字”为批准前状态；不得以本文代替 CCB/ARB 正式记录
- 关联需求：C-C0 `FT-READ`/`FT-EDIT`（TREE/feature-tree）；
  `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md` S3
  （rollback/suppress/rename/delete）；WBS `C-024`（树 UI/读取）、
  `C-026`（树编辑契约）、`C-027`（树编辑 UI）、`B-015`（typed
  history/projection）、`B-017`（树编辑后端）、`C-C1a`/`B-C1a`/`C-C2a`；
  P-04 `B-C1a`；C-003d（历史/特征树契约）；LATEST §4/§6
- 预计影响仓：`luban-cad`（`apps/web` 仅验证既有入口与 default-off 诊断；
  `packages/shared` **首切片零改动**）、`luban-backend`（私有，仓外；
  验证 v1 FeatureOp 行为）；`itwinjs-core`/`imodel-native`/
  `imodelhub-services`/`webhook-agent` 预期无变更
- 是否需要 ADR：**首切片否（条件性）**——理由**仅为**“零新增 RPC 方法、
  零新增 DTO/schema、零迁移、零渲染管线，仅消费既有 default-off 读面与
  v1 FeatureOp”，**不以“已冻结”为依据**（1.92.0 已合入 main、bundle
  `source.dirty=false`，但 G2 未冻结且 CCB 状态跨文档冲突）。一旦评审要求新增 canonical
  树编辑 RPC、把内部 `history-edit`/`history-state`/`history-undo-group`
  计划升格为公共契约、修改 undo/HITL 语义、把 typed read 产品化或改变
  产品树读源，则**必须 ADR + CCB**，并列为批准前置（§9.1、§10）。

---

## 0. 结论摘要与状态快照

### 0.1 一句话结论

FT-VS1 是特征树能力（C-C0 `FT-READ` + `FT-EDIT`）的**第一个纵向切片**，
范围与 `2026-12-11-vertical-slice-1-plan.md`（VS1）S3 **对齐并取子集**：

- 产品树读取继续走 v1 `getFeatureTree`（唯一产品树源）；
- 类型化树读取只在 `getHistoryTree` default-off 通道内作
  **shadow/test-only 契约验证**，不接产品树、不计入 `FT-READ` 产品验收；
- 基础编辑只做 **抑制（suppress）/ 重命名（rename）/ 删除（delete）**，
  全部复用 v1 FeatureOp / v1.70 rename，不新增 RPC；
- **reorder 不在本切片**（VS1 S3 明确 reorder 不在切片、G4 再做；本文
  不修订 VS1、不引入两处不一致）；
- **rollback/roll-forward 不在本 AIRR 验收内**：它仍是 VS1 S3 的阶段目标，
  但本 AIRR 明确选择其子集 {suppress, rename, delete}；rollback 需
  S2-04/D-R6 持久 cursor、产品 UX 与 ADR，另行 AIRR/ADR；
- **AI/Agent 不在首切片**（VS1 §2.4）；任何后续 AI 写入另立 AIRR/ADR；
- copy-paste、group、folder、dependency repair、canonical `rowId` 寻址、
  typed row 写面、变量 canonical 行、多输出 evaluator 均明确后置。

### 0.2 固定 Gate 快照（本文件不改变）

| 项 | 状态 |
|---|---|
| G0 | **NO-GO** |
| G1 | **formal 0/15** |
| G2 | **未冻结** |
| G3 | **未开始** |
| Stage 1 | **未启动** |
| Release | **无 release** |
| W0 | **reviewed=5、accepted=0** |
| 能力账本 | **full=0** |
| 产品默认写路径 | **v1** |

### 0.3 版本与默认值快照（事实引用，不是本切片证据）

| 对象 | 当前状态 |
|---|---|
| `LubanFeatureRpcInterface.interfaceVersion` | **1.92.0（工作树 / Proposed）**；1.91.0 为已签未发布列车 |
| `@luban-cad/shared` 包 semver | **1.0.0**（与 interfaceVersion 不对齐；Owner 决策未建立对齐列车） |
| `getFeatureTree` | 产品唯一树读；形状/字段/语义逐字兼容 |
| `getHistoryTree` | 1.92 返回 `HistoryTreeReadResultV1 \| HistorySketchTreeReadResultV192`；**default off**；success-only + typed RPC error |
| `HISTORY_TREE_READ_MODE`（backend） | **off**（关闭返回 `history/read-disabled`） |
| `VITE_HISTORY_TREE_READ_MODE`（web） | **off**（off 零 RPC/零渲染） |
| `HISTORY_PROJECTION_MODE` / `HISTORY_SKETCH_OWNER_READ_MODE` | **off**（1.0.6/1.0.7 投影 default off、无回填） |
| `RPC_VERSION_GATE_MODE`（R2） | **off**（shadow 可观测；enforce 未产品启用） |
| freeze/bundle | 1.92.0 **机械登记/更新**；checked-in bundle `source.dirty=false`（2026-12-12 基线），但 **G2 未冻结**、CCB 状态跨文档冲突；**不是冻结、不是发布证据** |
| CCB-20261211-001 | Approved（X-35，单人项目例外）；仅 default-off 范围；未发布/未启用 |
| CCB-20261211-002 | board/LATEST 登记 Approved（X-36）；私有 default-off；未发布/未启用/无回填 |
| **CCB-20261211-003** | **以 `INTERFACE-FREEZE-MATRIX.md` 当前登记为准：Proposed / 未签**；`CONTRACT-CHANGE-BOARD.md` 记为 Approved（X-37），存在**跨文档不一致**，待 CCB 对账。本 AIRR **不以“已签/已冻结”为依据**，也不据此免 ADR |
| CCB-20261211-004 | board/LATEST 登记 Approved（X-38）；R2 default off/可观测；未发布/未启用 |

> **冻结口径（B-01 修正）**：`contract-freeze.json`/`modeling-contract-freeze.json`
> 在 1.92.0 的机械登记只说明“源码面被记录”，**不等于 G2 冻结、
> 不等于 CCB-20261211-003 已签、不等于产品启用**。首切片免 ADR 的正当理由
> 是“零新增契约”，不是“消费冻结面”。本文件不重算任何冻结 hash/测试计数；
> 数值以 `LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md` 与
> `INTERFACE-FREEZE-MATRIX.md` 的当前登记为准。

---

## 1. 目标与验收

### 1.1 用户问题 / 业务目标

1. 用户需要一个**可信、稳定、可撤销**的 v1 特征树读取面：条目、显示顺序
   （`orderKey`）、抑制、状态、名称、身份在保存/重开/undo/redo/冷重建后
   不漂移。
2. 用户需要**最小可用的树内编辑**：抑制/取消抑制、重命名、删除特征；
   每个动作恰好产生一个用户可见 undo 项，失败零写、无假成功。
3. 平台需要在**不形成第二棵树、不改变 v1 默认**的前提下，为后续 canonical
   typed rows / ports / rollback / reorder / folder / group / dependency
   repair 建立可演进接缝；本切片只做 v1 行为验证与 typed shadow。
4. （平台规则，非本切片实现）AI/Agent 若后续启用，必须复用同一
   FeatureOp/toolId/事务/审计边界；**首切片不包含 AI 入口**（VS1 §2.4）。

### 1.2 可观察验收标准（FT-VS1，提案级）

> 以下为“验收定义”，不是已有证据。每条必须由 §7 的对应层证据关闭；
> 未关闭前不得宣称 supported。
>
> **B-03 修正**：v1 产品路径只有 `FeatureTreeEntry.id`/`orderKey`/
> `status`/`suppressed`/`name` 等字段，**没有 canonical
> `historyPosition`/`rowsHash`/history `revision`**。因此 A5–A8 只做
> **v1 可观测验收**；canonical 量只在 typed read 显式开启且存在 canonical
> base 时作 **shadow/test-only** 断言（A4/A8b），不得作为 FT-READ 产品验收。

| ID | 验收项 | 判定（可观察） | 证据层 |
|---|---|---|---|
| A1 | v1 产品树读取不回归 | 同一文档/同一 scope 下，`getFeatureTree` 条目集合、`orderKey` 顺序、`id`、`status`/`suppressed`/`name`/`stableId`/`visible`/`properties` 语义与切片前逐字一致；web 产品刷新链（`useFeatureSystem.refresh` → `useFeatureTree`）行为不变 | E0 + E2 |
| A2 | typed read default off（shadow） | `HISTORY_TREE_READ_MODE=off` 时后端以 **success-only + typed RPC error** 返回稳定 `history/read-disabled`，**无 rows/deferredRows/legacyRows/base**；web `VITE_HISTORY_TREE_READ_MODE=off` 时零 RPC、零渲染、零 store 写入。该条只支撑 typed 契约验证，**不是 `FT-READ` 产品验收** | E2（隔离真栈，shadow） |
| A3 | typed read 不可用（shadow） | 后端 on 但无持久 canonical base/旧文档时以 typed RPC error 返回 `history/read-unavailable` + `canonical-history-base-unavailable`；**不返回空树/假 rows/伪造 base**；客户端按 `read-disabled`/`read-unavailable` 分类，不合成树 | E2（隔离真栈，shadow） |
| A4 | typed read 严格性（隔离 on，shadow） | 仅在 `HISTORY_TREE_READ_MODE` 与 projection 均显式 on、且有 canonical base 时：V1/V2 按 `schemaVersion` 互斥判别；`rowId` 不透明且全树唯一；`historyPosition` 唯一正整数；ports 与 `row.outputs[]` 1:1；deferred 行保留完整 `HistoryRow` 并产生 `history-schema/deferred-row-kind` 非致命诊断；`source` 分类诚实。**不计入 `FT-READ` 产品验收，不升级能力账本** | E0 + E2（隔离真栈，shadow） |
| A5 | v1 抑制（suppress） | 抑制/取消抑制后：v1 `FeatureTreeEntry.suppressed`/`status` 读面正确；下游几何/显示按 v1 既有语义更新；一次动作一个 undo 项并可恢复；保存/重开/冷重建后状态稳定；失败零写。**不断言 canonical `historyPosition`/`rowsHash`/revision** | E2 + 真栈 wire（undo）；E3 仅当 UI 路径变更 |
| A6 | v1 重命名（rename） | 复用 v1.70 `renameFeature`（jsonProperties `luban.feature.name`）：提交后 v1 树 `name` 正确；保存/重开/冷重建后持久；一次动作一个 undo 项；失败零写；**不新增 canonical name 语义、不改 params/schema** | E2 + 真栈 wire（undo） |
| A7 | v1 删除（delete） | 删除后特征从 v1 树/读面移除；一次动作一个 undo 项并恢复；失败零写；无半成功。**“被引用行 fail-closed”不在 v1 公开契约内（`deleteFeature` 没有公开 in-use 守卫）；首切片只验证 v1 实际行为，`OWNER/ARB DECISION REQUIRED`，不得宣称已 fail-closed** | E2 + 真栈 wire（undo）；in-use 行为 E2 取证 |
| A8 | v1 读路径零写（可观测） | 重复调用 `getFeatureTree`（以及 `getHistoryTree` off 路径）前后：**无新 changeset/pending 事务、无 rebuild、body/几何不变、undo 栈不变、无 ID 分配、无 cache/journal/push/ACL 变更**；错误路径无部分写入。**不在 v1 上断言 revision/journalSeq/rowsHash** | E2（隔离真栈） |
| A8b | canonical 隔离零写（shadow） | 仅在 typed read 显式 on + canonical base 存在时：同一读面前后 `revision`/`journalSeq`/`rowsHash` 不变；不触发 rebuild/`ensureWarm`。**shadow/test-only，不是产品验收** | E2（隔离真栈，shadow） |
| A9 | 无假成功 | 任何失败不得返回 `ok:true` 且几何/树未变（禁止 `ok:true + status=1` 式假成功）；错误码稳定、可诊断、path 定位 | E0 + E2 |
| A10 | 单树/单 store | web 不写第二棵树、不把 `getHistoryTree` 接入 `useFeatureSystem.refresh`/`FeatureTree`/`store.tree`；隐藏诊断面板只在显式 `?historyTreeDiagnostics=1` 且 mode 非 off 时挂载 | E0 + E2 |
| A11 | AI/Agent | **首切片不包含 AI**（VS1 §2.4）；不新增 MCP 写工具、不启用 Harness、不做 AI 预览/确认。若后续启用，另立 AIRR/ADR 并复用同管道/HITL | 不适用（非本切片） |
| A12 | 回滚 | 关闭相关 flag/移除诊断入口后回到 v1 行为；无数据迁移、无 schema 变更；旧文档行为不变 | E2（隔离真栈） |

### 1.3 interfaceId 判定（C-C0 / registry，只读检索）

> 要求：从 C-C0/registry 找特征树相关 interfaceId；不能确定则列候选/TBD，
> 不得编造。以下为本草案的只读检索结论。

**结论 1：registry 中没有特征树 interfaceId。**
`docs/parity/part-studio-interface-registry.json` 共 126 行（S1=23、S2=26、
F1=33、F2=18、F3=22、X=4），`interfaceId` 全部是 `Sketch/*`、`PartStudio/*`、
X 元数据等**工具接口**。按 `interfaceId` 检索
`tree|history|reorder|suppress|rollback|folder|group` **无命中**；整行 JSON
文本命中仅为 `PartStudio/loft`（boundary 文本 “Reorder”）、
`PartStudio/frame_trim`（“Ordered groups”）、`PartStudio/intersection_curve`
（`group1` 字段），均是参数/字段文本，不构成树接口。
registry 的 `reconciliation.status` 仍为 `unreconciled`。
（M-02 修正：此前示例写成 `sheet_metal_table` 不准确；结论不变。）

**结论 2：特征树能力在 C-C0 中是非注册表行。**
`docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 用 family `TREE` 登记：

| C-C0 ID | family/domain | 能力 | contract | kernel | backend | ui | acceptance | 性质 |
|---|---|---|---|---|---|---|---|---|
| `FT-READ` | TREE/feature-tree | FeatureTree/history tree 读取与状态（9 类/5 态、ports、typed rows） | C-C1a | N-C1 | B-C1a | C-C2a | 行/端口/身份/状态只读 e2e / planned | **矩阵生成 ID，不是 registry interfaceId** |
| `FT-EDIT` | TREE/feature-tree | 特征树编辑（reorder/rollback/suppress/rename/delete/copy-paste/group/folder/dependency repair） | C-C1a | — | B-C1a | C-C2a | 每操作 undo/零写 e2e / planned | **矩阵生成 ID，不是 registry interfaceId** |

另有 `EDIT-FEATURE`（EDIT/modeling-edit：编辑特征/重定义/参数编辑/依赖修复，
B-C8/C-C6）与树编辑存在职责重叠，归属另行裁决（§10.2）。

**结论 3：F1 家族是“特征工具”，不是“树接口”。**
F1 的 33 行全部是 Part Studio 特征接口：
`PartStudio/extrude`、`revolve`、`sweep`、`loft`、`thicken`、`enclose`、
`fillet`、`hole`、`chamfer`、`shell`、`draft`、`body_draft`、`rib`、
`face_blend`、`external_thread`、`pattern`、`mirror`、`boolean`、`split`、
`transform`、`decal`、`delete_part`、`modify_fillet`、`delete_face`、
`move_face`、`move_boundary`、`replace_face`、`plane`、`helix`、
`mate_connector`、`derived`、`composite_part`、`add_custom_features`
（最后一项 excluded）。特征树行是这些特征的**读取投影/编辑目标**，
不是 F1 行本身。

**结论 4：候选 interfaceId（TBD，未冻结、未批准、不得视为已存在）。**
若要把树能力正式纳入 registry/冻结矩阵，本草案只列**候选名**，命名与是否
新增由 C-C0/NR-001..010 和解与 X-C1 冻结决定：

- `FeatureTree/read`（候选，对应 FT-READ）
- `FeatureTree/suppress`、`FeatureTree/rename`、`FeatureTree/delete`
  （候选，首切片验证的 v1 行为）
- `FeatureTree/rollback`、`FeatureTree/reorder`、`FeatureTree/copyPaste`、
  `FeatureTree/group`、`FeatureTree/folder`、`FeatureTree/dependencyRepair`
  （候选，后续切片；**reorder 不在本切片**）

> 上述候选名**不是**现有 registry 行、不是冻结 interfaceId、不是 RPC 方法名；
> 本切片不新增任何 RPC 方法。评审如不接受该命名，应回到 `FT-READ`/`FT-EDIT`
> 矩阵 ID 或另行命名（§10.1）。

### 1.4 参考证据（只引用，不伪造）

| 证据 | 用途 | 边界 |
|---|---|---|
| `docs/superpowers/specs/2026-12-11-airr-feature-tree-review.md` | 独立评审（B-01..B-03、H-01..H-04）与修订依据 | 评审结论为 conditional；不是批准 |
| `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md` | VS1 S3 范围（rollback/suppress/rename/delete；reorder 不在切片；AI 不在切片；typed rows 影子） | Proposed；本 AIRR 不修改 VS1 |
| `docs/research/onshape-help-analysis/sections/ps-core.md` | Feature list/回滚条/编辑回滚+Final/删除可撤销/抑制隐藏删除/右键菜单等文档级语义 | doc-derived/文档明确；不是 live 截图；不替代 live 验收 |
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（FT-READ/FT-EDIT） | 能力覆盖、任务映射、验收语句 | covered 是规划覆盖，不是实现/证据 |
| `docs/parity/part-studio-interface-registry.json` | 126 行工具接口与 F1 家族 | 只读；无树接口 |
| `docs/parity/CAPABILITY-LEDGER.md` | 能力状态唯一权威 | 当前无 FT-READ/FT-EDIT 行；本 AIRR 登记 `not-yet-in-ledger`（§7.4） |
| `luban-cad/packages/shared/src/modeling/history-*.ts` | 行/状态/端口/读 DTO/编辑计划的单一契约来源 | 代码锚点；其中 `history-edit`/`history-state`/`history-undo-group` 为 internal，未导出/未产品化 |
| `docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md` | 当前实现/default-off/版本/状态仲裁；§4.4 success-only + typed RPC error | 状态引用；不是本切片证据 |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4 证据等级、独立 runner/QA 签收、证据记录 schema | Proposed 规划；不是证据 |

**本草案不新采集 live 证据、不运行测试、不截图。**
首切片**不新增 reorder UI**，因此不需要 reorder 交互 live 证据；若后续加入
reorder/rollback bar 等新 UI，实现前必须补 live 证据（§9.2 P-08）。

### 1.5 非目标（明确不做）

1. 不新增 RPC 方法、不新增 DTO/schema、不 bump `interfaceVersion`；
   不把内部历史编辑计划直接暴露为公共契约。
2. **不做 reorder**：VS1 S3 明确 reorder 不在切片（G4 再做），本 AIRR
   不认领、不接 UI、不验收；不得以 v1 `reorderFeature` 的存在推导
   reorder 已满足本切片语义。
3. **不做 rollback 回滚条/Final/paused 语义、不做 cursor 持久化**
   （D-R6 未决）：rollback 仍是 VS1 S3 的阶段目标，但**不在本 AIRR
   验收范围**；需 S2-04/D-R6 + 产品 UX + ADR，另行 AIRR/ADR。
4. 不做 copy-paste、tree group、folder、dependency repair、insert 树内建特征。
5. 不做 rename 扩展：v1.70 `renameFeature`/`renameBody` 已存在
   （jsonProperties 元数据）；首切片只验证其持久/undo/读回，不新增
   canonical name 语义。
6. 不把 typed rows 接入产品树、不做第二棵树、不改 `store.tree`/`FeatureTree`；
   typed read 仅 shadow/test-only。
7. 不做 variable canonical 行、不做多输出 evaluator/per-port 编辑。
8. 不做 1.0.6/1.0.7 投影回填/迁移、不打开旧文档回填。
9. 不做装配树/多工作区/多文档树；不做视图状态（hide/show/isolate/section）
   进入设计事实源。
10. **不做 AI/Agent 入口**（VS1 §2.4）；不新增 MCP 写工具、不启用 Harness。
11. 不改 Hub/checkpoint/版本语义；不改变发布状态。

### 1.6 需求覆盖索引（本 AIRR 必读项 → 章节）

| 要求 | 章节 |
|---|---|
| 树读取（v1 产品默认；`getHistoryTree` default off/shadow） | §5.2 |
| 行类型/状态（typed 契约，只读） | §5.2.2 |
| `historyPosition` / `rowId` / `orderKey` 分域 | §5.2.3 |
| ports / `OutputRevision`（只读） | §5.2.4 |
| 编辑操作子集（suppress/rename/delete；reorder/rollback 不做） | §5.3 |
| 身份 | §5.4 |
| undo / 事务 | §5.5 |
| 错误 / 诊断（typed RPC error） | §5.7 |
| 读路径零写（v1 可观测 + canonical shadow） | §5.8 |
| 测试 / 证据（E0–E3、独立签收） | §7 |
| AI / HITL（首切片无 AI；delete 统一规则） | §5.9 |
| 版本 / default off | §0.3、§8 |
| 回滚 | §8 |
| 任务映射 C-024/C-026/C-027/B-015/B-017 | §1.7 |
| 批准前置 | §9.1 |

### 1.7 VS1 任务映射（B-02 修正）

> 本 AIRR 认领 VS1 S3 的**子集**：读取 + suppress/rename/delete。
> 不修改 VS1；差异在此显式登记，保证两处不冲突。

| 任务 | 内容 | 本 AIRR 认领范围 | 不在本切片 |
|---|---|---|---|
| **C-024** | 历史树/特征树 UI | v1 `FeatureTree` 读取/显示与 E3 验证（使用既有入口） | 新树 UI、typed 树、第二棵树 |
| **C-026** | 特征树编辑契约 | 子集 {suppress, rename, delete} 的 v1 契约验证；**shared 首切片零改动**，不新增 canonical 编辑契约 | 完整 C-026（reorder/rollback/copy-paste/group/folder/dependency repair）；canonical 契约落点另行 CCB |
| **C-027** | 特征树编辑 UI | 既有 suppress/delete/rename 入口的 E3 验证（若 UI 路径被使用） | drag-drop/reorder、rollback bar、folder/group/dependency、新 context menu 扩展 |
| **B-015** | Typed history/projection | v1 产品投影读取验证 + typed shadow 契约验证（default off） | typed rows 产品化、1.0.6/1.0.7 回填、产品树 cutover |
| **B-017** | 特征树编辑后端 | 子集 {suppress, rename, delete} 的 v1 后端行为验证与 undo/零写证据 | reorder/rollback/copy-paste/group/folder/dependency repair 后端 |
| **B-014** | undo/receipt | 复用；首切片三个编辑操作必须在真栈 wire 证明 undo | 第二 undo 权威、internal undo-group 产品化 |

**明确口径**：本 AIRR 是 **C-026 子集**（且仅 v1 行为验证、不认领 shared
契约落点），不是完整 C-026；`FT-EDIT` 的契约闭合仍需后续 C-026/CCB。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | 事务/undo 物理通道；标准事件 | `BriefcaseTxns`、`TxnManager.onBeforeUndoRedo/onAfterUndoRedo`、`saveChanges`、`onCommitted`/`onModelGeometryChanged` | fork，`link:` 消费 | **复用**；本切片不改 fork |
| luban-cad/packages/editor | 直改工具基座 | `EditTools`/`basicManipulationIpc`/`solidModelingIpc` | workspace 包 | **不适用**（树编辑走 FeatureOp，不是直改） |
| luban-cad/packages/viewer | 视图/选择/渲染基座 | iTwin 视口、工具注册 | workspace 包 | **不适用**（无渲染/选择变更） |
| luban-cad/packages/shared | 树/行/端口/身份/读 DTO/编辑计划 | `history-contract.ts`（9 类/5 态、`rowId`、`historyPosition`、ports、`reorderHistoryRows`）；`history-tree-read.ts`（**V1** 读面）；`history-sketch-owner-v192.ts`（**V2** `HistorySketchTreeReadResultV192`/`map-history-sketch-owner/1`/sketch owner）；`history-edit.ts`/`history-state.ts`/`history-undo-group.ts`（internal 纯计划，未导出）；`history-ports.ts`；`output-revision.ts`；`identity.ts`/`identity-v2.ts`；`LubanFeatureRpcInterface.ts`（1.92.0 工作树/Proposed） | `luban-cad/packages/shared/src/modeling/`、`src/rpc/` | **复用（已导出工作树，G2 未冻结）**；internal 计划只作语义参考，不新增导出；V2 读面归属以 `history-sketch-owner-v192.ts` 为准（M-01 修正） |
| 私有 backend / modeling-server | FeatureOp 执行、ordered evaluator、`EditTxn`、CommandJournal、`getFeatureTree` handler、`getHistoryTree` default-off 外壳、v1 tree ops | 私有仓源码/产物（仓外） | 仓外；本切片只按公开契约与产物消费 | **复用/验证**；不新建第二执行器/树/undo |
| 私有 backend / webhook-agent | webhook/checkpoint | 仓外 | — | **不适用** |
| imodel-native | 几何/拓扑身份 `TopologyRef` | `SolidKernel.h`/PSBRep（仓外/公开消费面） | — | **不适用**（树读取/基础编辑不涉及新 native op） |
| imodelhub-services | 文档/版本/checkpoint/storage/ACL | 官方 REST 契约 | — | **不适用**（只用既有文档/权限，无 API 变更） |
| 官方 clients/BisSchemas | Hub REST/iModel schema | `docs/api-specs/*.json` | — | **不适用** |
| DanQing/参考项目 | 渲染 | 未接入 | — | **不适用** |

---

## 3. 复用决策矩阵

> 规则：优先复用；新建必须证明现有 API/工具/参考实现不满足。首切片的
> 总体策略是**零新增 RPC、零新增 DTO、零 schema 变更**。

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 产品树读取 | v1 `getFeatureTree` + web `useFeatureSystem.refresh`/`useFeatureTree` | 当前产品唯一树源；字段/顺序/状态已满足读取 | **复用，不改形状** | 新建第二读源会违反“单一树/单一事实源” | MIT/仓内 |
| 类型化树读取 | 1.92 `getHistoryTree` + `HistoryTreeReadResultV1/V192` + `history-tree-read.ts`/`history-sketch-owner-v192.ts` 严格 parser | 行/端口/身份/状态/deferred/base 齐全；default off | **复用，默认关闭**；仅隐藏诊断/shadow 验证 | 自造 typed rows 会形成第二 canonical row 权威 | MIT/仓内 |
| 行/状态模型 | `history-contract.ts`：9 类 row、5 态、优先级、跨行校验 | 契约完整 | **复用** | `history-contract.ts` 是唯一 canonical row 权威 | MIT/仓内 |
| 端口/输出 | `history-ports.ts`、`output-revision.ts`、`history-schema.ts` | 单/多输出端口、`OutputRevision` 有契约 | **复用；首切片只读** | 多输出 evaluator 未实现，不在本切片 | MIT/仓内 |
| 编辑计划 | `history-edit.ts`（insert/delete/reorder/rollback clip 纯计划，internal） | 语义覆盖但未导出、未产品化；AIRR Draft/Pending | **参考语义，不导出、不产品化** | 升格公共契约需 ADR/CCB（§10.1） | MIT/仓内 |
| 抑制/故障/挂起状态计划 | `history-state.ts`（internal） | 抑制级联/resume/fault/pending 语义有纯计划 | **参考语义，不导出** | 状态持久化/S2-04 未产品化 | MIT/仓内 |
| undo 组 | `history-undo-group.ts`（S2-06 internal）+ v1.86 `applyOps`/CommandJournal | 组信封契约存在；v1 操作组已产品化 | **v1 操作组复用；internal 组只作参考** | 第二 undo 权威禁止 | MIT/仓内 |
| 抑制 | v1 `FeatureOp.setFeatureSuppressed` + web 既有入口 | 产品路径已接线 | **复用 v1 op**；首切片验证读回/undo/零写 | 新建 typed 抑制写面会形成第二写路径 | MIT/仓内 |
| 重命名 | v1.70 `renameFeature`/`renameBody`（jsonProperties） | 已有产品入口 | **复用 v1 op；只验证持久/undo/读回** | canonical name 语义未定，另行决策 | MIT/仓内 |
| 删除 | v1 `FeatureOp.deleteFeature`（可选 `targetBodyId`）+ web 既有入口 | 产品路径已接线；**公开契约无 in-use 守卫** | **复用 v1 op**；in-use 行为取证并标 `OWNER/ARB DECISION REQUIRED` | 新建删除通道违反单一写管道 | MIT/仓内 |
| 重排 | v1 `FeatureOp.reorderFeature`（`to` 1 基） | 公开契约声明；**不在 VS1 S3、不在本切片** | **不做（后续独立切片；VS1 记为 G4 再做）** | 避免与 VS1 冲突；UI/依赖/失败语义未定 | MIT/仓内 |
| 回滚条 | 无产品实现；`history-edit.ts` 只有 clip 位置计划 | 契约不足（cursor 持久化/状态重写/Final 未决） | **不做（不在本 AIRR）** | 需 S2-04/D-R6 + 产品决策 + ADR | — |
| copy-paste / group / folder / dependency repair | 无公开树契约；`applyOps` 仅多 op 组 | 不足 | **不做** | 身份/引用/存储模型未定 | — |
| 树 UI | 现有 `FeatureTree.tsx`/`PartStudioSidebar.tsx`；`useHistoryTreeRead` 隐藏诊断 | 读取/抑制/删除/重命名已有；无需新入口 | **复用现有单树；不建第二 store** | 第二棵树/第二选择状态机禁止 | MIT/仓内 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web（`apps/web`） | 消费 `getFeatureTree` 不变；`getHistoryTree` 仅 default-off 诊断；**无新增产品 UI**（suppress/delete/rename 使用既有入口） | 无 | 无 | 单测 + E2/E3（既有入口的 suppress/rename/delete 读回与 undo） | 随 shared→backend→web 配对验证；首切片不发布 |
| shared（`packages/shared`） | 首切片**零改动**（1.92.0 工作树已含读面；内部计划不导出） | 无 | 无 | 现有契约测试作回归；若新增导出则必须 CCB/版本 | 不 bump；若 bump 走 CCB |
| viewer（`packages/viewer`） | 无 | 无 | 无 | 无新增 | 无 |
| editor（`packages/editor/*`） | 无 | 无 | 无 | 无新增 | 无 |
| itwinjs-core | 无 fork 改动 | 无 | 无 | 现有事务/undo 测试 | 无 |
| imodel-native | 无 | 无 | 无 | 无新增 | 无 |
| modeling-server（私有） | 复用 FeatureOp handler；`getHistoryTree` default-off；验证 `setFeatureSuppressed`/`renameFeature`/`deleteFeature` 行为与 undo | 无 schema 变更；不得新增投影/回填 | 无 | StandaloneDb + 隔离真栈；失败零写/read 零写 | 不发布；产物配对由 Release Owner 决定 |
| webhook-agent | 无 | 无 | 无 | 无 | 无 |
| Hub/DanQing | 无（只用既有文档/版本/ACL） | 无 | 无 | 无 | 无 |

- **版本兼容矩阵**：1.92 web 必须配 1.92 backend；1.92 backend 可服务 1.91 web
  的旧方法；1.92 不向 1.91 客户端下发 V2（135168）。R2 精确门 default off，
  不得宣称旧客户端受精确保护。
- **配对 PR**：若首切片只改 web + 私有 backend（无 shared 变更），仍需
  shared→backend→web 同批验证；shared 若出现任何导出/类型变化，必须同批
  bump 并更新 freeze/bundle。
- **发布顺序**：shared → backend → web；native 无变更；Hub 无变更。
  首切片不触发 release，也不改变 G2。

---

## 5. 数据、事务、安全与契约设计

### 5.1 数据事实源与 schema 边界

- **设计事实源**：feature/sketch `params`；`HistoryRow`/ports/refs 是持久
  **投影/身份**；几何/BRep/cache/tessellation 是派生。
- 首切片**不新增持久数据、不改 schema、不做迁移/回填**；不写 1.0.6/1.0.7
  投影；不把 v1 `FeatureTreeEntry` 持久化。
- `getFeatureTree` 的 `name` 来自特征元素 `jsonProperties`
  （`luban.feature.name`）；`stableId` 来自 `玄镜CAD.Feature.stableId`
  （旧 1.0.2 只读回退 BIS FederationGuid）；这些是 legacy 读投影，不是
  canonical 身份。
- 同一语义不得双持久化；树显示状态（suppressed/rollback）不得另存一份
  “UI 树 JSON”。

### 5.2 树读取契约（现状与首切片要求）

#### 5.2.1 双轨读取

**轨道 A：v1 `getFeatureTree`（产品唯一树源，默认）**

- 方法：`getFeatureTree(iModelKey, partStudioId?)` → `FeatureTreeEntry[]`。
- `FeatureTreeEntry` 现有字段：`id`、`featureType`、`orderKey`、`suppressed`、
  `status`、`params`、`name`、`stableId`、`visible`、`properties`，以及
  1.88 additive `featureInstanceId`/`refVersion`/`paramsVersion`/`paramsDigest`。
- `FeatureTreeEntry.id` **从不是 canonical 身份**；`orderKey` 是 legacy 显示
  顺序；`status`/`suppressed` 是 v1 读面；web 由 `useFeatureTree` 映射
  `FeatureNode`，依赖 `id`/`featureType`/`orderKey`/`status`/`suppressed`/
  `params`/`name`。
- **v1 路径没有 canonical `historyPosition`/`rowsHash`/history revision**；
  验收只用上述 v1 字段（A1/A5–A8）。
- 首切片要求：**形状、字段、顺序语义逐字不变**；不得把 typed rows 塞进该
  通道；不得用包装对象替换；不得新增必填字段。

**轨道 B：1.92 `getHistoryTree`（typed，default off，shadow/test-only）**

- 方法：`getHistoryTree(iModelKey, partStudioId?)` →
  `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`。
- V1（`history-tree-read/1`，`history-tree-read.ts`）：canonical `rows`
  （S2-01 读投影仅 feature/sketch/plane/variable）+ 显式 `deferredRows`
  （五类 deferred canonical 行保留完整 `HistoryRow`，不静默丢弃）+
  `legacyRows`（legacy 只读投影，不升格 canonical）+ 只读 `base`
  （`map-history-preview-base/1`，`{revision, journalSeq, rowsHash}`）+
  display-only `order`/`display` + 非致命 `diagnostics` + 诚实 `source`
  （`canonical`/`legacy`/`mixed`）。
- V2（`history-tree-read/2`，`history-sketch-owner-v192.ts`）：V1 envelope +
  1.92 canonical sketch 行/sketch ports/sketch input 边；由 `schemaVersion`
  判别，V1/V2 互斥；1.91 类型/结果形状逐字不变。
- **失败表达（B-03 修正）**：与 LATEST §4.4 一致，方法保持
  **success-only + typed RPC error**；default off 返回稳定
  `history/read-disabled`；不可用返回 `history/read-unavailable` +
  `canonical-history-base-unavailable`；不得返回空树/假 rows/伪造 base。
  web `useHistoryTreeRead` 按错误分类，不合成树。
- web：`VITE_HISTORY_TREE_READ_MODE=off|shadow|enforce`（缺省/非法 = off）；
  off 零 RPC/零渲染；shadow/enforce 且显式 `enabled:true` 才按需调用；
  **不挂 `useFeatureSystem.refresh`、不订阅 `onCommitted`/`onAfterUndoRedo`、
  不写 `store.tree`、不改 `FeatureTree`**；隐藏诊断面板只在
  `?historyTreeDiagnostics=1` 时挂载；不形成第二棵树。
- 首切片要求：typed read 只作**shadow/test-only 契约验证**通道；不产品化、
  不接管产品树、不升级能力账本；A2–A4/A8b 必须由隔离真栈关闭，且明确标注
  不是 `FT-READ` 产品验收。

#### 5.2.2 行类型与状态（canonical 契约，只读）

- **9 类 row kind**：`feature`、`sketch`、`plane`、`variable`、
  `queryVariable`、`compositePart`、`derived`、`mateConnector`、
  `directEdit`。
- **5 态**：`active`、`pending`、`faulted`、`suppressed`、`rollback-clipped`；
  有效状态优先级固定为
  `rollback-clipped > suppressed > faulted > pending > active`；
  外层状态胜出时内层状态保留（如 suppressed 行保留 fault 诊断）。
- **deferred 行**：`queryVariable`/`compositePart`/`derived`/`mateConnector`/
  `directEdit` 五类进入 `deferredRows`，产生
  `history-schema/deferred-row-kind` 非致命诊断，并出现在 `order`/`display`；
  不得整树失败或静默丢弃。
- **owner 规则**：feature/directEdit/mateConnector/compositePart 行强制
  `featureInstanceId`；有 outputs 的行必须有且仅有一个匹配 owner；
  1.92 canonical sketch 行以 `sketchId` 为 owner；`featureInstanceId`/`sketchId`
  恰一；variable 行 owner-less、`outputs: []`/`ports: []`（当前无 canonical
  variable 行，变量仍是 JSON 表）。
- **非 active 行不得暴露 `valid` 输出**；`lastHealthyOutputRevision` 只能
  小于当前 revision，且永不当 current。
- 本切片不实现状态持久化写面；抑制状态读面以 v1 为准，typed 状态只作为
  契约验证（隔离 on，shadow/test-only）。

#### 5.2.3 `orderKey` / `historyPosition` / `rowId` / `treeIndex`

- **v1 `orderKey`**：legacy 显示顺序，产品树按它排序；仅当有限且互不相同
  （唯一全序）时才能映射到 canonical `historyPosition`，否则
  `legacy-unresolved`；本切片不做映射、不做读时归一化、不写回。
- `historyPosition`：唯一正整数执行序；文档/工作区作用域唯一；插入/删除/
  reorder 在同一 `EditTxn` 内重编号；canonical 校验拒绝重复
  （`history/duplicate-position`）。**该量只在 typed read on 时可见，
  v1 产品路径不可观测；本切片不用它做 v1 验收。**
- `rowId`：文档作用域**不透明行身份**；不得由 `historyPosition`、
  `treeIndex`、`FeatureTreeEntry.id`、`ECInstanceId` 或数组下标派生；
  `history-contract.ts` 拒绝数字/原型冲突 id。**本切片不做 canonical
  `rowId` 寻址**；编辑仍用 v1 `featureId`。
- `treeIndex`：显示序，可重复，不决定执行；UI 分组/排序不得派生第二执行序。
- 首切片要求：suppress/rename/delete 只改 v1 读面/params/元数据；
  `rowId`/身份/outputs 不动；**reorder 不在本切片**，故不需要定义
  v1 `reorderFeature.to` 与 `historyPosition` 的映射。

#### 5.2.4 ports 与 `OutputRevision`

- `HistoryPortV1`/`HistoryPortV192` 与 `row.outputs[]` 1:1；单输出必须恰一个
  `main`；多输出显式端口、零或一个 `main`；sketch 端口（1.92）owner kind
  `sketchId`、kind `region/curve/wire/point`、cardinality `{0,null}`、无 `main`；
  `portId` 不得由数组位置/序号派生。
- `OutputRef`：`{scope, featureId, portId, outputRevision, kind, bodySetId?,
  instancePath?}`；身份不含 revision；`featureId` 不回退 `id`/`stableId`/
  `bodyKey`/ECInstanceId。
- `OutputRevision`：每个逻辑输出正整数，按策略**非递减**
  （`increment-per-evaluation`/`stable-per-version`/`content-addressed`）；
  不是身份/内容哈希/历史 revision；feature `OutputRevision` 与 1.92
  `SketchOutputRevision` 是独立品牌，不得混用。
- **X-33 interim**：`TopologyBinding.outputRevision` 仍寄存
  `DocumentIdentity.jsonProperties.luban.outputRevision`（文档级单调 sequence +
  每 Feature 最近成功 revision），尚无 `FeaturePort` element；迁移窗口未开。
  本切片不依赖、不迁移该状态。
- 首切片只读 ports（typed shadow），不做多输出求值、不做 per-port 写；
  历史读面缺端口时 fail-closed，不合成端口。

### 5.3 编辑操作最小切片

#### 5.3.0 范围声明（B-02）

按 Owner 2026-12-12 指令与 VS1 S3 对齐，本 AIRR 在
**rollback/suppress/rename/delete** 中明确选择子集：

- **认领：suppress、rename、delete**（连同 v1 读取）；
- **不认领：rollback/roll-forward**——仍属 VS1 S3 的阶段目标，但本 AIRR
  不验收；前置为 S2-04/D-R6 持久 cursor、产品 UX 与 ADR，另行 AIRR/ADR；
- **不做：reorder**——VS1 S3 明确不在切片（G4 再做），本 AIRR 不做、不接
  UI、不验收；
- **不做：AI**——VS1 §2.4 明确首切片不含 AI；
- **不做：copy-paste/group/folder/dependency repair/canonical 行寻址**。

以上子集选择与 VS1 的关系在此显式登记；本 AIRR 不修改 VS1，也不需要
VS1 修订（因为不引入 reorder）。两份文档不再冲突。

#### 5.3.1 操作矩阵（VS1 S3 子集 vs 后续）

| 操作 | 现有公开基线（事实，不是本切片证据） | 本切片 | 后续/前置 |
|---|---|---|---|
| **suppress（抑制）** | v1 `{kind:"setFeatureSuppressed", featureId, suppressed}`；web 已有入口；canonical `HistoryRow.status=suppressed`、cascade 语义在 internal `history-state.ts`（未导出） | **是**：复用 v1 op；验证 v1 读面/undo/失败零写；不做 typed 状态持久化 | 级联/resume 与 v1 行为对齐另行裁决；typed 状态持久化后续 |
| **rename（重命名）** | v1.70 `renameFeature`/`renameBody`（jsonProperties `luban.feature.name`，无 schema/params 变更）；web 已有入口 | **是**：复用 v1 op；验证持久/undo/失败零写/读回 | canonical name/display 元数据后续 |
| **delete（删除）** | v1 `{kind:"deleteFeature", featureId, targetBodyId?}`；web 已有入口；**公开契约无 in-use 守卫** | **是**：复用 v1 op；验证 v1 实际行为/undo/零写；in-use fail-closed 标 `OWNER/ARB DECISION REQUIRED` | canonical in-use/引用重定向后续；若需新 fail-closed 行为则 ADR/CCB |
| **rollback（回滚条）** | 无产品实现；internal `planHistoryRollbackClip` 仅位置计划，不重写状态/不持久化 cursor；D-R6 未决 | **否（不在本 AIRR）**；仍是 VS1 S3 阶段目标 | 需 S2-04/D-R6 + 产品 UX + ADR，另行 AIRR |
| **reorder（重排）** | v1 `{kind:"reorderFeature", featureId, to}`（`to` 1 基）声明；web 未发现入口；internal `planReorderHistoryRow/Group` 未导出 | **否**（VS1 S3 明确不在切片；G4 再做） | UI/依赖/失败语义 + live 证据 + ADR/CCB（如需） |
| **copy-paste** | 无公开树契约；无实现证据 | **否** | 身份/引用/instance 语义后续 |
| **group（树分组）** | 无树级契约；v1.86 `applyFeatureOps` 操作组（一次 undo）已产品化；internal `history-undo-group.ts` 组信封未导出 | **否**（树分组不做；多 op 组已有） | 存储模型后续 |
| **folder（文件夹）** | 无契约；显示分组 vs 历史行未定 | **否** | 同上 |
| **dependency repair（依赖修复）** | canonical inputs 边、`TopologyRef`/`RegionRefV2` 身份存在；编辑特征/重定义归 B-C8/C-C6（`EDIT-FEATURE`）；无修复 UI/契约 | **否** | 归属另行裁决 |

#### 5.3.2 首切片操作语义（提案）

1. **suppress**
   - 输入：v1 `featureId` + `suppressed:boolean`。
   - 语义：用户抑制/取消抑制；v1 读面 `suppressed`/`status` 正确；下游按
     v1 既有求值语义更新；不得出现“树显示抑制但几何仍按未抑制”或相反。
   - 级联：v1 是否级联、typed `cascade` cause 是否与产品一致，另行裁决；
     首切片不得引入第二套级联状态。
   - 事务：同一 `EditTxn`；一次用户动作一个 undo 项；失败零写；
     保存/重开/冷重建稳定。
2. **rename**
   - 输入：v1 `featureId` + 新名称（v1.70 `renameFeature`）。
   - 语义：只写 `jsonProperties.luban.feature.name`；v1 树 `name` 读回正确；
     不改 params/schema/身份；保存/重开/冷重建持久。
   - 事务/undo/失败零写同上；不新增 canonical name。
3. **delete**
   - 输入：v1 `featureId`（+ 可选 `targetBodyId`，按 v1 语义）。
   - 语义：删除特征；v1 树/读面移除；一次动作一个 undo 项可恢复；
     失败零写、无半成功。
   - **in-use 行为**：v1 公开契约（`LubanFeatureRpcInterface`）只有
     `deleteSketch` 明确“被任一特征引用即拒收”；`deleteFeature` **没有公开
     in-use 守卫**。因此“被引用行 fail-closed”**不是可复用的 v1 契约**，
     标 **`OWNER/ARB DECISION REQUIRED`**：首切片先在 E2 取证 v1 实际
     行为（是否留下悬空引用/是否拒绝），**不得宣称已 fail-closed**；
     若决定要求 fail-closed，属于新后端行为 → ADR/CCB，并列为批准前置。
   - HITL：见 §5.6/§5.9 的统一规则（可撤销 v1 编辑不强制预览确认）。

#### 5.3.3 首切片明确不做

- 不做 insert（树内新建特征；既有 v1 `insertFeature` 不属于本切片）。
- 不做 reorder、rollback/Final、copy-paste、group/folder、dependency repair。
- 不做 v2 typed row 写面、不做 1.0.6/1.0.7 投影写、不做变量 canonical 行。
- 不做“树内联编辑所有字段”；只做上述三个基础操作。
- 不做 AI/Agent 入口。

### 5.4 身份、顺序与版本分域

| 身份/域 | 规则（复用现有契约） | 首切片 |
|---|---|---|
| `rowId` | 文档作用域不透明；不由位置/下标/`FeatureTreeEntry.id`/ECInstanceId 派生 | 只读（typed shadow）；**不做 canonical 寻址** |
| `featureInstanceId` | canonical owner；写入时经 Naming 分配并持久；既有行零分配/不回填；读时零合成 | 读取/显示；不新分配 |
| `stableId` | v1.87+ 显式 `玄镜CAD.Feature.stableId`；旧 1.0.2 只读回退 BIS FederationGuid；不当作 canonical owner | legacy 读投影/回退 |
| `sketchId` | v2 已持久 `lbid_`；1.92 canonical sketch owner；不映射 `stableId` | 只读（typed shadow） |
| `RegionId`/`RegionRefV2` | `(scope, sketchId, regionId)` ID-first；signature 只在 ID 命中后匹配 | 本切片不涉及 |
| `historyPosition` | 唯一正整数执行序；reorder 只改它 | **不在 v1 产品路径可见；不作 v1 验收** |
| `treeIndex` | display-only；可重复；不决定执行 | 只读 |
| `revision`/`journalSeq`/`rowsHash` | 三个不同域；undo/redo revision 单调追加；`rowsHash` 覆盖按 `historyPosition` 的 canonical rows；`journalSeq` 是 CommandJournal 高水位 | 只在 typed on + canonical base 时作 shadow 断言（A8b）；**v1 不断言** |
| `OutputRevision` | 每逻辑输出正整数、非递减；不是身份/hash/history revision | 只读（typed shadow） |
| `paramsVersion`/`paramsDigest` | 参数代次/摘要；不是历史/输出 revision | legacy 读面 |
| `orderKey` | legacy 显示顺序；仅唯一全序时映射到 `historyPosition`，否则 `legacy-unresolved` | v1 树产品读/验收 |

规则：**身份在写入时分配并持久化，读时零合成**；缺身份/歧义/lineage 不唯一
一律 fail-closed；不得把 last-healthy/最后成功 output 当 current output。

### 5.5 事务、undo 与单写权威

- **写管道**：参数化编辑只走 `LubanFeatureRpcInterface` FeatureOp；
  suppress/rename/delete 在首切片复用 v1 FeatureOp（`setFeatureSuppressed`/
  `renameFeature`/`deleteFeature`），**不新增第二套写路径**。
- **事务**：`EditTxn` + native `BriefcaseTxns` 是物理通道；投影/params/journal
  同一事务边界；失败/取消/校验拒绝零写。
- **undo 权威**：一次用户动作/accept/cancel 恰好一个用户可见 undo 项；
  operation group/CommandJournal 是用户可见 undo 协调权威；preview/Final/
  内部迁移/rebuild 不进用户 undo。`applyOps`（v1.86）多 op 组已提供单 undo
  语义；`history-undo-group.ts` 是 internal 参考，不产品化。
- **已知限制（来自公开状态，不是本切片证据）**：service undo 仍不支持
  `insertFeature`；feature 插入 undo/redo 的 revision 单调只在 StandaloneDb
  验证，未单独在真栈 wire 证明。首切片的 **suppress/rename/delete** undo
  必须在真栈单独证明，**不得把 StandaloneDb 序列当作隔离真栈/真栈 wire
  证据**。
- **读路径**：不打开写事务、不获取写租约、不触发 saveChanges/rebuild。

### 5.6 写租约、权限与审计

- FeatureOp 写入沿用写租约/ACL/只读门；服务端从认证上下文派生 actor，
  客户端不得决定授权/归因。
- 直改与 FeatureOp 共享同一租约/权限/审计边界；本切片不涉及直改。
- **HITL 统一规则（H-01 修正）**：
  1. 人类/Agent/批量使用**同一规则**；
  2. v1 suppress/rename/delete 是**可撤销**的 FeatureOp 编辑 → 不强制
     “预览→确认→提交”确认框；以 undo + 既有事务/审计为安全边界
     （与 VS1 §2.4 的“用户主动操作 + undo”、现有产品行为一致）；
  3. **不可逆/非 undo 路径、批量破坏性操作、迁移/回填** → P0-10 要求
     HITL（预览→确认→提交 + 审计）；
  4. 若 Owner/ARB 决定对 delete **强制**确认（改变现有产品行为），
     必须另立 ADR/CCB 行为变更并作为批准前置；**本 AIRR 不预设、不伪称
     已强制 HITL**；
  5. 任何 HITL 规则不得由实现阶段“顺带决定”。
- 日志/诊断不得包含密钥/私有路径/客户数据；错误码 locale-neutral。

### 5.7 错误与诊断

**稳定错误码（现有/冻结方向）**：

- `history/read-disabled`（default off）
- `history/read-unavailable`（读面不可用）
- `canonical-history-base-unavailable`（无持久 canonical base/旧文档）
- `history/*` canonical 校验码：`history/duplicate-row-id`、
  `history/duplicate-position`、`history/invalid-row`、`history/invalid-row-id`、
  `history/invalid-position`、`history/duplicate-feature-instance-id`、
  `history/forward-reference`、`history/unknown-source-row`、
  `history/unknown-source-port`、`history/port-type-mismatch`、
  `history/output-revision-mismatch`、`history/source-not-active`、
  `history/source-output-invalid`、`history/status-mismatch` 等
- `history-schema/deferred-row-kind`（非致命）
- `legacy-unresolved`（legacy `orderKey` 非唯一全序）
- `history-edit/*`（internal 计划码：`history-edit/delete-row-in-use`、
  `history-edit/reorder-crosses-dependency`、`history-edit/invalid-reorder-target`、
  `history-edit/invalid-rollback-cursor` 等；**不在 wire 词表**，除非 CCB 批准）

**要求**：

- **typed read 失败 = success-only + typed RPC error + 稳定 code + reason**
  （LATEST §4.4、CCB-20261211-001 记录）；不得返回带 code 的 success 对象、
  不得返回空树/假 rows/假 base。
- deferred 行必须保留完整 `HistoryRow` + 诊断，不得静默丢弃或整树失败。
- 不得 `ok:true + status=1` 假成功；不得“成功 + 旧几何”。
- 新错误码/字面量进入 wire 前必须 CCB（§10.1）。

### 5.8 读路径零写要求

**v1 可观测（A8）**：所有 v1 树读取必须满足：

1. 不触发 feature/几何求值、不 `ensureWarm`、不读 last-healthy 冒充 current。
2. 不写设计/params/BIS/几何/cache/tessellation。
3. 不分配 ID（`featureInstanceId`/`rowId`/`OutputRevision` 等）。
4. 不追加 journal、不产生 receipt、不进 undo/push、不改 ACL。
5. 不产生新 changeset、不留下 pending 事务、不改变 body/几何、不改变
   undo 栈。
6. `getHistoryTree` off 时零 RPC（web）或稳定 `history/read-disabled`
   （backend typed RPC error）。

**canonical shadow（A8b，仅在 typed read on + canonical base 存在时）**：
在上述基础上，`revision`/`journalSeq`/`rowsHash` 不变。

验收：读取前后对比上述**可观察量**；任何变化即 fail。不得把 v1 不可见量
写成 v1 验收。

### 5.9 AI / HITL

- **首切片不包含 AI**（VS1 §2.4）：不新增 MCP 写工具、不启用 Harness、
  不做 AI 预览/确认；A11 不适用。
- **平台规则（后续启用时适用）**：Agent/自动化必须复用同一
  `commandId`/`toolId`/FeatureOp/EditTools 事务/审计边界；**禁止第二套建模
  API**；树读取默认用 `getFeatureTree`；`getHistoryTree` 只在显式启用时作为
  只读诊断，不能据此写树。
- **delete HITL**：按 §5.6 统一规则——可撤销 v1 删除不强制确认；不可逆/
  批量/迁移必须 HITL；“强制 delete 确认”若被要求，则登记为行为变更并
  触发 ADR/CCB（批准前置），不得在实现中静默改变。
- 批量：`applyOps` 一组一 undo；逐项报告结果；禁止整批假成功/部分静默。
- Agent 不得伪造 actor/groupId/幂等键；服务端派生。

---

## 6. 性能与渲染

- **渲染路径**：iTwin WebGL 唯一；本切片无材质/渲染管线/着色器变更；
  树 UI 只做 DOM/React 显示，不新增第二视口/第二选择状态机。
- **性能预算（Proposed，待 Owner 确认；本草案不编造实测值）**：
  - off 模式：typed read 0 RPC、0 渲染。
  - v1 树读取：每次产品刷新至多 1 次 `getFeatureTree` + 1 次 `getBodies`
    （沿用现有刷新链）；读取不触发 rebuild。
  - 200 行树：读取 IPC p95 目标 ≤ 500 ms、UI 首屏渲染 ≤ 100 ms（提案阈值，
    以真栈基线为准）。
  - suppress/rename/delete：单动作后刷新与现有 FeatureOp 同口径；
    不允许因树 UI 引入额外全量重读循环。
- **规模测试**：≥200/≥1000 特征树的读取与编辑后刷新；记录 IPC 次数、
  重建次数、内存/渲染帧；大树分页/增量读取不在首切片。
- **视觉基线**：仅记录树行顺序/状态/选中/滚动位置；无新视觉材质。
  首切片无新 UI 交互（reorder/rollback bar 不在切片）；若后续新增，
  实现前必须补 live 证据。

---

## 7. 测试证据（E0–E3、独立签收、能力账本）

> 证据分层按 P-12；workspace 单测、jsdom、StandaloneDb 不构成产品栈证据。
> 每层证据需登记 evidenceId；E2/E3 由**独立 runner**执行、**QA 签收**，
> 实现 Owner 不自证；known-red 必须显式。

### 7.1 证据等级与最低要求（P-12）

| 级别 | 含义 | 本切片用途 |
|---|---|---|
| **E0 单元** | 纯函数/契约/解析器/jsdom | shared 契约回归、web 既有入口单测 |
| **E1 契约/组件** | 组件边界/StandaloneDb | 私有 backend FeatureOp 事务/undo 组件级 |
| **E2 真栈隔离** | 真实服务/iModel/IPC/native（独立 compose project） | v1 读取零写、suppress/rename/delete 读回、save/reopen/冷重建、失败零写、typed shadow |
| **E3 端到端** | 真实 UI/Agent/MCP 流程 | 既有 suppress/rename/delete UI 入口（若使用）；jsdom 不算 |
| **E4 工业/发布** | 发布产物/DR/HA/规模 | 本切片不要求、不宣称 |

规则：backend 特征/evaluator 最低 E2；用户可见 UI 最低 E3；E1
StandaloneDb 不能替代 E2/E3；没有 E2/E3 不得写 supported/full。

### 7.2 证据记录 schema（每条 E2/E3 必填，P-12 §2.2）

`evidenceId`、`level`、`taskId`/`capabilityId`（C-024/C-026/C-027/
B-015/B-017/FT-READ/FT-EDIT）、`repo`/`package`、`commitSha`（dirty 必须
显式且不得作 supported 证据）、`bundleHash`（+适用的 freeze hash）、
`composeProject`、`ports`（与 `docs/PORTS.md` 一致）、`volumes`/`seed`、
`artifactMode`（条件；backend/editor 变更时）、`command`/`testIds`、
`redTestIds`（无则 `none`）、`logs`/`screenshots`/`trace`（公共仓只写
类别/相对路径）、`runner`/`signer`（独立 runner + QA）、`timestamp`、
`result`（PASS/FAIL/BLOCKED）、`environment`（OS/浏览器/镜像 digest）。

### 7.3 证据层与必测内容

| 层 | 必测内容 | 对应验收 |
|---|---|---|
| shared 契约/单元（E0） | `history-contract`/`history-tree-read`/`history-ports`/`history-edit`/`history-state` 现有测试回归；严格 parser 负例；V1/V2 判别；`rowId`/position/ports 唯一性；deferred 诊断 | A4/A9 |
| web 单元（E0/jsdom） | `useHistoryTreeRead` off 零 RPC/零渲染；诊断面板挂载条件；既有 suppress/delete/rename UI 调用载荷与错误提示；不写 `store.tree` | A1/A2/A9/A10 |
| StandaloneDb（E1，私有 backend） | FeatureOp 事务/undo；suppress/rename/delete 读回；失败零写；读路径零写 | A5–A8 |
| 隔离真栈 E2 | off：`history/read-disabled` typed RPC error；on 无 base：`read-unavailable` + reason；隔离 on：V1/V2 严格结果、A8b 零写、产品树单源；suppress/rename/delete：新建→编辑→读面→保存/重开→undo/redo→冷重建；失败注入（stale/越权/只读/断线）零写；R2/握手（旧 backend + 新 web）显式失败；delete in-use 行为取证 | A2–A9、A12 |
| 真栈 wire（E2，单独证据） | suppress/rename/delete 的 revision/undo/redo 语义（v1 可观察：undo 栈/持久变更恢复）；不得只引用 StandaloneDb | A5–A7 |
| E3 UI（真栈） | 既有 suppress/rename/delete 入口的 UI 全链（若 UI 路径被使用）；无 jsdom 替代 | A5–A7、A10 |
| artifact-mode（条件） | 若 backend/editor 产物变更：用发布产物重建/启动后冒烟读取与三操作；记录 provenance；bundle release 模式必须 clean | A12 |

**失败注入/负路径（必须）**：

- 后端 default off / 无 canonical base / 方法未注册 / 握手不兼容 / 超时。
- stale base / 重复 rowId / 重复 position / 未知 source row/port / 端口类型或
  revision 不匹配 / 非 active 行暴露 valid（typed shadow 负例）。
- 越权/只读文档/无写租约/网络断开/超时；每个用例断言零写与稳定码。
- delete 被引用/悬空引用行为：取证并记录 v1 实际结果；若未定义，登记
  `OWNER/ARB DECISION REQUIRED`，不得当作已通过。
- 不得只跑 jsdom 宣称完成；不得隐藏红测试或放宽断言。

### 7.4 能力账本 crosswalk（H-02）

`docs/parity/CAPABILITY-LEDGER.md` 是能力状态唯一权威；当前**没有**
`FT-READ`/`FT-EDIT` 行。本 AIRR 登记：

| C-C0 ID | 账本状态 | 关联任务 | 当前允许状态 | 升级规则 |
|---|---|---|---|---|
| `FT-READ` | **`not-yet-in-ledger`** | C-024/B-015 | `planned`（最多 `gated`） | 必须有 E2/E3 + `evidenceId` 才能升级；typed shadow 不计入产品验收 |
| `FT-EDIT` | **`not-yet-in-ledger`** | C-026/C-027/B-017 | `planned`（最多 `gated`） | 仅 {suppress,rename,delete} 子集可评估；每操作 undo/零写 E2/E3 + `evidenceId` |

- **C-C0 `covered` 不是实现/验收证据**，不得映射为 supported/full。
- 账本扩展（新增行或 `not-yet-in-ledger` 列）与 CI 一致性校验仍开放
  （§9.1 P-06），未完成前不得声称 crosswalk 已落地。
- 本 AIRR 不改变 `full=0`。

### 7.5 known-red 登记

本草案不新增 known-red；若实现阶段出现，必须在证据台账登记，并在完成
声明前列出未关闭项。既有已知限制（feature 插入 undo revision 单调未在
真栈 wire 证明、service undo 不支持 `insertFeature`）**不因本切片消失**，
不得引用 StandaloneDb 冒充 E3。

---

## 8. 回滚与发布

### 8.1 回滚方式

- **无数据迁移**：首切片不改 schema、不写新持久数据、不做回填。
- **flag 回滚**：关闭 `VITE_HISTORY_TREE_READ_MODE` / `HISTORY_TREE_READ_MODE`
  等回到 v1；typed read 不可用即回退产品树读取（产品树本身不依赖它）。
- **UI 回滚**：首切片不新增 reorder/rollback UI 入口；既有 suppress/delete/
  rename 产品面不变；无需移除新入口。
- **数据回滚**：suppress/rename/delete 是 FeatureOp 变更，按 v1 undo/版本
  （Named Version/changeset）回滚；本切片不新增“树快照”。
- **旧文档**：无 canonical base 的旧文档继续 `read-unavailable` fail-closed；
  回填/迁移未立项、无工具/数据（D-TR-8），本切片不打开。

### 8.2 产物/provenance/兼容窗口

- 不发布、不配对新版本；若未来发布：shared → backend → web 同批，
  freeze/bundle 必须 clean，release 模式不得 `source.dirty`。
- 兼容窗口：1.92 backend 可服务 1.91 web 旧方法；1.92 web 必须配 1.92 backend；
  R2 精确门未启用前不得宣称旧客户端受精确保护。
- `interfaceVersion` 首切片不 bump；若新增 RPC/DTO/导出，必须 bump + CCB +
  双端同发布，并更新 `contract-freeze.json`/`contract-bundle.json`。

### 8.3 发布门

- 首切片本身**不触发 release**；Gate 不变（G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release）。
- 若后续进入发布候选：需 release manifest/digest/provenance/SBOM/签名/
  attestation 与 `verify-stack` 全绿；本切片不宣称具备。

---

## 9. 评审结论与批准前置

### 9.1 评审结论（模板）

- 复用矩阵完成：**是（草案级）**——读取/编辑/undo/身份均优先复用现有契约与
  v1 FeatureOp；无第二棵树/第二写路径。
- 跨仓影响明确：**是（草案级）**——web + 私有 backend 为主，shared 首切片
  零改动；native/Hub/viewer/editor 无变更。
- P0 例外已登记：**无新增例外**。现有 CCB-20261211-001..004 / X-35..38 不因
  本草案扩展；若首切片启用 typed read 产品面或新增 RPC，须另立 CCB/Gate。
- ADR：**首切片否（条件性）**；理由为“零新增契约”，不是“已冻结”。条件
  命中（新增 RPC/公共契约/undo/HITL/读源变更/typed 产品化）时为**需要**。
- Owner 签字：**Owner Approved（2026-12-12，指令“全部批准”）**；原 Draft/Proposed
  阶段未签。
- 结论：**Owner Approved / 未实现**（原文 Proposed）；CCB/ARB 评审与批准前置
  仍待；Owner 批准不等于实现授权或开工门关闭。

### 9.2 批准前置（必须关闭；对应评审 §5）

> 以下各项是 “conditional → ready” 的条件；未关闭前，本 AIRR 不得作为
> 开工依据。状态列区分“文档级已修订”与“正式确认仍开放”。

| ID | 前置项 | 本版处理 | 状态 |
|---|---|---|---|
| P-01 | Owner 指派/签字；CCB/ARB 评审记录 | Owner 已批准（2026-12-12）；CCB/ARB 评审记录仍开放；本文件不代签 | **部分关闭（Owner）/开放（CCB/ARB）** |
| P-02 | 1.92 冻结/CCB 状态收口 | 已改为“1.92 工作树/Proposed；G2 未冻结；bundle dirty；CCB-003 以冻结矩阵为准（Proposed/未签）”；board 与矩阵差异待 CCB 对账 | 文档级已改；**跨文档对账开放** |
| P-03 | 首切片范围裁决 | 已与 VS1 S3 对齐为子集 {suppress,rename,delete}+read；移除 reorder；rollback 不认领并登记差异 | 文档级已改；**Owner/CCB 确认开放** |
| P-04 | 验收重写 | A5–A8 改为 v1 可观测；typed 断言降为 A4/A8b shadow；A2/A3 写为 typed RPC error；delete in-use 标 `OWNER/ARB DECISION REQUIRED` | 文档级已改；**delete in-use 决策开放** |
| P-05 | delete HITL 统一规则 | 已在 §5.6/§5.9 给出一条覆盖人类/Agent/批量的规则；强制确认需 ADR/CCB | 文档级已改；**如强制确认则开放 ADR/CCB** |
| P-06 | 能力账本 crosswalk | §7.4 标 `FT-READ`/`FT-EDIT` = `not-yet-in-ledger`；evidenceId 绑定规则已写 | 文档级已写；**ledger 扩展/CI 校验开放** |
| P-07 | 证据计划补齐 | §7 使用 E0–E3、P-12 schema、独立 runner/QA、undo 真栈 wire、artifact-mode 条件、known-red | 文档级已写；**实际执行/签收开放** |
| P-08 | reorder 交互与前端入口 | reorder 已不在切片；不再需要 reorder live/UI 证据 | 本切片关闭；若后续 reorder 则新前置开放 |
| P-09 | 契约边界复核 | 零新增 RPC/DTO/schema/迁移/渲染管线；shared 零改动 | 待 CCB/ARB 确认（开放） |
| P-10 | Gate/Release 复核 | Gate/Release 不变；无产品启用；v1 仍默认；账本不变 | 文档级已写；正式复核开放 |

---

## 10. 开放决策 / CCB / ARB 问题

> 以下问题分为“批准前置”与“后续（不在本切片）”。未决项不得以实现
> “顺带决定”；原评审 Q 编号保留映射以便追溯。

### 10.1 批准前置（开工前必须有结论或明确风险接受）

| ID | 问题 | 责任 | 默认姿态 |
|---|---|---|---|
| Q1 | 树能力是否定义正式 registry interfaceId（候选 `FeatureTree/*`），还是继续用 `FT-READ`/`FT-EDIT` 矩阵 ID？ | CCB/ARB | 继续矩阵 ID；不新增 registry 行 |
| Q2 | “零新增 RPC”边界确认：只复用 v1 `setFeatureSuppressed`/`renameFeature`/`deleteFeature`？ | CCB/ARB | 是；新增 canonical 寻址 RPC 即 ADR + bump |
| Q3 | internal `history-edit`/`history-state`/`history-undo-group` 的契约地位与导出时机 | CCB/ARB | 不导出、不产品化 |
| Q5 | 错误码词表：`history-edit/*` 是否进入 wire；typed RPC error 字面量 | CCB | 不进入 wire；稳定码沿用三码+现有 |
| Q9/Q18 | **delete in-use fail-closed 是否要求**；delete 是否强制 HITL（改变现有行为） | **Owner/ARB DECISION REQUIRED** | 不强制确认；in-use 只取证不宣称；如要求则 ADR/CCB |
| Q17 | typed read 是否永远只做诊断（不 cutover 产品树） | Owner | 本切片只做 shadow；cutover 独立决策 |
| — | FT-READ/FT-EDIT 账本扩展或 `not-yet-in-ledger` 落地 | owner/QA | 当前 `not-yet-in-ledger`；E2/E3 后才可升级 |

### 10.2 后续（不在本切片；不得因此阻塞本切片以外的其他 VS1 阶段）

| 原 Q | 主题 | 处置 |
|---|---|---|
| Q7/Q11 | reorder 语义、目标位置、跨依赖、UI 入口；rollback cursor/Final/paused | **不在本切片**；reorder 按 VS1 G4 再做；rollback 需 S2-04/D-R6 + ADR |
| Q8 | suppress 级联/typed cascade/resume | 首切片按 v1 行为验证；canonical 级联后续 |
| Q10 | undo 权威（真栈证明、insertFeature 缺口、internal undo-group） | 首切片证明三操作 undo；其余后续 |
| Q12 | copy-paste 身份 | 后续 |
| Q13 | group/folder 存储模型 | 后续 |
| Q14 | dependency repair 边界（B-C1a vs B-C8/C-C6） | 后续裁决 |
| Q15 | rename 的 canonical name/display 元数据 | 首切片只验证 v1.70；canonical 后续 |
| Q16 | 读取 scope/层级（partStudioId 缺省、多工作区） | 后续；本切片沿用 v1 语义 |
| Q19 | 大树分页/增量读取与性能阈值 | 后续；首切片只用提案阈值 |
| Q20 | legacy-only 文档长期 fail-closed、回填/迁移（D-TR-8） | 后续；本切片不打开 |

---

## 11. 不宣称

- 本文件在 2026-12-12 前为 Draft/Proposed；Owner 已于 2026-12-12 批准
  （Owner Approved / 未实现）。Owner 批准不替代 CCB/ARB 独立会签；本文件
  仍不是接口冻结、实现完成、证据验收或产品启用。
- **不宣称 1.92 已冻结**：1.92.0 是工作树/Proposed；G2 未冻结；
  bundle `source.dirty=true`；CCB-20261211-003 以冻结矩阵为准为
  Proposed/未签（board 与矩阵差异待对账）。
- 不宣称 v1 `getFeatureTree`、`getHistoryTree`、typed rows、1.0.6/1.0.7、
  R2 已产品可用、已发布、已配对、已 Shipped 或已受生产保护。
- 不宣称 suppress/rename/delete 已“supported”：v1 入口/op 的存在不等于
  本切片验收通过；无 E2/E3 与独立 QA 签收不得升级能力账本。
- **不宣称 delete 已 fail-closed**：`deleteFeature` 的 in-use 行为在 v1
  公开契约中未定义，标 `OWNER/ARB DECISION REQUIRED`。
- 不宣称 reorder/rollback/copy-paste/group/folder/dependency repair 已实现、
  已批准或在本切片内；**reorder/rollback 明确不在本 AIRR**。
- 不宣称 AI/Agent、MCP、Harness 在本切片内；首切片不含 AI。
- 不宣称 feature 插入 undo/redo revision 单调已在真栈 wire 证明；
  不宣称 shadow R2 真栈已证明；不宣称 1.90 完整 web 应用已验证。
- 不宣称 variable canonical 行、多输出 evaluator、per-port 编辑已实现或
  已批准。
- 不宣称任何测试计数、真栈结果、性能数据或发布产物；本文未运行测试/
  构建/真栈/发布命令。
- **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 仍是产品默认写路径。**

---

## 12. 依据（仓库相对路径）

### 12.1 必读输入

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/architecture/LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`（CCB-20261211-001..004）
- `docs/superpowers/specs/2026-12-11-airr-feature-tree-review.md`
  （独立评审；B-01..B-03、H-01..H-04）
- `docs/superpowers/specs/2026-12-11-vertical-slice-1-plan.md`
  （VS1 S3：rollback/suppress/rename/delete；reorder/AI 不在切片）
- `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md`（B-C1a）
- `docs/superpowers/specs/2026-12-11-c003-shared-contract-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
  （E0–E4、独立 runner/QA、证据 schema）
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
  （C-024/C-026/C-027/B-015/B-017 槽位）
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`
  （C-C1a/B-C1a/C-C2a）
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md`（FT-READ/FT-EDIT）
- `docs/parity/CAPABILITY-LEDGER.md`（能力状态唯一权威；无 FT 行）
- `docs/parity/part-studio-interface-registry.json`（只读；126 行）
- `docs/research/onshape-help-analysis/sections/ps-core.md`
  （Feature list/回滚条/编辑回滚/Final/删除可撤销等 doc-derived 语义）
- `docs/architecture/AIRR-FEATURE-TREE-BLOCKER-RESOLUTION-2026-12-12.md`
  （本版修订的逐项处理记录）

### 12.2 只读代码锚点（不是本切片证据）

- `luban-cad/packages/shared/src/modeling/history-contract.ts`
- `luban-cad/packages/shared/src/modeling/history-tree-read.ts`（V1 读面）
- `luban-cad/packages/shared/src/modeling/history-sketch-owner-v192.ts`
  （V2 读面/`history-tree-read/2`/sketch owner）
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-preview.ts`
- `luban-cad/packages/shared/src/modeling/history-edit.ts`（internal，未导出）
- `luban-cad/packages/shared/src/modeling/history-state.ts`（internal，未导出）
- `luban-cad/packages/shared/src/modeling/history-undo-group.ts`（internal，未导出）
- `luban-cad/packages/shared/src/modeling/output-revision.ts`
- `luban-cad/packages/shared/src/modeling/identity.ts`、`identity-v2.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（1.92.0 工作树/Proposed）
- `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureTree.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useHistoryTreeRead.ts`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/HistoryTreeReadDiagnostics.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`

### 12.3 相关治理文档

- `docs/architecture/EXCEPTIONS.md`（X-33/X-34/X-35..38）
- `docs/architecture/CANONICAL-SOURCES.md`
- `docs/DEVELOPMENT-RULES.md`、根 `CLAUDE.md`、`luban-cad/CLAUDE.md`

> 上述代码锚点只作事实核对，不是证据/冻结清单/实现声明；任何导出/版本/
> 行为变更必须按 CCB/ARB 正式记录与 freeze/bundle 流程执行。

---

*特征树纵向切片 AIRR（FT-VS1）；2026-12-11 初稿，2026-12-12 按独立评审修订；
Owner Approved / 未实现（原文 Draft/Proposed，2026-12-12 Owner 批准）；
CCB/ARB 独立会签与证据门仍待；未改 v1 默认/Gate/Release；未运行测试/构建/
真栈/发布；未 commit/push；所有新能力 default off，v1 仍是产品默认。*
