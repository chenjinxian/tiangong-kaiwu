# AIRR-lite / Tool Spec 目录 — F1 实体特征（33 interface）

> **审计后状态口径（2026-12-12）**：
> - Features：detailed 1 为 Extrude（Draft）；独立评审 Conditional/4 blocking，未批准。
> - shared 1.92：`CONTRACT-CHANGE-BOARD` 记录 CCB-20261211-003 为 Approved default-off，
>   而 `INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突；在正式冻结记录统一前，
>   本文按“状态冲突未统一、保守视为未冻结”处理，不宣称已冻结。
> - C-C0 JSON 的 `generatedAt` 以 `docs/parity/c0-capability-traceability-matrix.json` 为准；
>   MD 头部时间可能有差异。

> **状态：Draft / Proposed。未批准、未冻结、未实现、未运行测试/构建/真栈、未 commit/push、未发布。**
>
> 本文是 **AIRR-lite / Tool Spec 目录**，不是完整 AIRR，不是 AIRR/ADR/CCB/ARB 批准，
> 不是实现授权，不是接口冻结，不是证据验收，不是产品启用。**每一 interface 开工前
> 仍必须按 `docs/architecture/AIRR-TEMPLATE.md` 完成独立完整 AIRR 并经评审/批准
> （P0-04）。本目录不替代开工前完整 AIRR。**
>
> **范围**：`docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 的 **F1/feature
> 33 行**（registry `family=F1`）。全部 33 项逐项出现；不含 S1/S2 草图、F2 曲面/曲线、
> F3 钣金/框架、X 变量/标签、TREE/EDIT 非 registry 行。
>
> **AIRR 状态**：**Extrude = detailed**（引用
> `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md`，Draft/Proposed；
> 独立评审 `docs/superpowers/specs/2026-12-11-airr-extrude-review.md` 结论
> **Conditional / 4 blocking**，未批准）；**其余 32 项 = catalog-only**（含 1 项
> `excluded` 的 `add_custom_features`）。
>
> **Gate 基线（固定，2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 /
> accepted=0；v1 仍是产品默认写路径；shared `LubanFeatureRpcInterface`
> 工作树 1.92.0 仍为 Proposed（CCB-20261211-003 未签）。本文不改变上述任何状态。

---

## 0. 速览与计数

### 0.1 权威来源

| 来源 | 用途 | 版本/口径 |
|---|---|---|
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json` | C-C0 行、scope、contract/kernel/backend/ui 槽位、验收摘要 | 生成于 2026-12-11T15:33:54.307Z；F1 total 33 |
| `docs/parity/part-studio-interface-registry.json` | interfaceId、family、name、targetDto、variant、evidenceStatus、migration、acceptance、contractHash | `registryVersion 0.1.0`、`schemaVersion 1`；F1 33 行 |
| `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` | Extrude detailed AIRR / Tool Spec | Draft/Proposed；未批准 |
| `docs/superpowers/specs/2026-12-11-airr-extrude-review.md` | Extrude 独立评审 | Conditional；BLK-01..BLK-04 |
| `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md` | X-001/002 等接口与版本域 | Proposed |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C1..N-C5、N-101..N-136、License/Disposition | Proposed |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、evaluator | Proposed |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4 证据等级、能力账本口径 | Proposed |
| `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md` | 逐特征 AIRR/Tool Spec 程序 | Proposed |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C 细任务归属、证据级 | Proposed |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3、B-101..121、B-145..149 | Proposed |
| `docs/superpowers/specs/2026-12-11-master-plan.md` | 阶段 P0–P6、G0–G8 | Proposed |
| `docs/parity/KERNEL-BOUNDARIES.md` | 公开内核许可边界（Modeler+Polyhedra；Thicken blocked-license；DeleteFaces blocked-kernel） | v0，2026-11-19 |

> registry 126 行仍为 `unreconciled`（C-001/X-010b 未冻结）。本目录的 interfaceId
> 只取自该 registry；**不新增、不改名、不造第二 ID**。行内容冻结前，任何 ID 变更
> 只能走 C-001/X-010b 流程。

### 0.2 33 项核对

| 检查 | 结果 |
|---|---|
| C-C0 F1 总数 | **33**（`byFamily.F1.total=33`） |
| C-C0 F1 scope 分布 | **covered 32 / excluded 1 / gap 0 / deferred 0 / out-of-scope 0** |
| registry F1 行数 | **33**；interfaceId 唯一 **33/33**；`contractHash` 存在 **33/33** |
| registry evidenceStatus 分布 | `live-required` **1**（Extrude）；`doc-explicit` **20**；`doc-implied` **12** |
| C-C0 `fine` 列 | F1 全部为空；本目录的 N/B 细任务映射来自 WBS/P-15，不声称 C-C0 已分配 |
| AIRR 状态 | **detailed 1**（Extrude）；**catalog-only 32**（其中 `excluded` 1：`add_custom_features`） |
| blocked-license（整行） | **2**：`PartStudio/thicken`（B-116/N-116）、`PartStudio/external_thread`（B-149/N-136） |
| 含 blocked-license 子项/路径 | **1**：`PartStudio/enclose`（N-109 Advanced Covering 子项）；整行按 LICENSE-CHECK 处理 |
| S1/S2 是否混入 | **否**。S1=23、S2=26 均为草图域，不是 F1；本目录 0 行草图 |
| 是否编造 ID | **否**。33 个 interfaceId 均与 registry 逐字一致；B/N/C 只用 WBS/P-02/P-15 已定义 ID；无专属 ID 时写“无专属 ID/候选”，不新造 |

### 0.3 本目录不是什么

- 不是“F1 已完成/已支持/已对齐”；C-C0 的 `covered` 只是**规划覆盖**。
- 不是 33 篇 AIRR；除 Extrude 外没有逐特征完整 AIRR 文本。
- 不是许可结论；`USE` 是 P-02 的**工程处置**（Modeler+Polyhedra 范围内，按
  N-001 Register 逐 API 登记），**不是 Legal 已确认**。
- 不是接口冻结；registry/manifest/1.92 均未冻结，`targetDto` 名不等于 shared
  运行时 DTO 已存在。
- 不是测试证据；所有“验收”均为 registry/C-C0 的**规划验收**，未执行。

---

## 1. 读法：字段与口径

### 1.1 每个目录行的字段

| 字段 | 含义 |
|---|---|
| `interfaceId` | registry 唯一 ID；本目录不改写 |
| `family` / `名称` | registry 行；F1 = 实体特征 |
| `范围` | 首切片 / 后续（阶段）/ excluded；**首切片只有 Extrude，且只做最小子集** |
| `contract` | C-C0 槽位为 `C-C1`；`C-C1a` 为历史行/端口/typed rows/投影的跨切面依赖，不替代 C-C1 |
| `kernel` | C-C0 槽位 N-C2/N-C3/N-C4 + WBS/P-02 的 N-101..N-136 具体任务；无内核 op 时写“无” |
| `backend` | C-C0 槽位 B-C2/B-C3（个别为 B-C8/B-C9/B-C10）+ B-101..B-121/B-145..B-149 具体任务 |
| `UI` | C-C0 槽位 C-C4（个别为 C-C6/C-C7/C-C8）+ P-15 的 C-0xx 细任务（如有） |
| `Tool Spec 摘要` | registry 的 targetDto/variant/paramsVersion/definitionVersion/evidenceStatus/migration；**不是冻结 schema** |
| `验收` | registry/C-C0 的正常/边界/失败验收摘要；未执行 |
| `证据级` | P-12 的 E0–E4 目标与当前状态；当前一律无证据（Extrude 亦无） |
| `AIRR 状态` | `detailed`（仅 Extrude）或 `catalog-only` |
| `许可 / blocked-license` | USE / LICENSE-CHECK / LICENSE-GAP（blocked-license）/ 无 ACIS / n/a |
| `开放决策` | 该 interface 开工前仍需裁决的事项；不新造决策 ID |

### 1.2 contract：C-C1 与 C-C1a

- **C-C1**（WBS 工作包，luban-cad）：registry / shared 契约 / manifest / 生成 /
  tool spec / MCP schema。C-C0 的 F1 33 行 contract 槽位**全部是 C-C1**。
- **C-C1a**（WBS 工作包，luban-cad）：特征树契约（canonical HistoryRow 9 类/5 态、
  historyPosition/rowId、ports/definition ports、OutputRevision、typed rows、
  FeatureTree read DTO、版本/兼容、编辑操作）。
- 本目录每行写 `C-C1 + C-C1a` 的含义：**C-C1 是 C-C0 槽位；C-C1a 是任何 feature
  行进入树/端口/投影时的依赖**。这不是把 F1 改成特征树，也不是把 C-C1a 当作
  额外冻结来源。

### 1.3 kernel：N-C2/N-C3/N-C4 与 N-101..N-136

| 工作包 | 范围 | 任务 |
|---|---|---|
| **N-C2** | 构造/布尔/扫掠/蒙皮/曲面 | N-101..N-109、N-126、N-132 |
| **N-C3** | 混合/抽壳/偏置/局部编辑/变形/修复/螺纹 | N-110..N-123、N-127..N-129、N-134、N-136 |
| **N-C4** | 查询/网格/拓扑/曲线/钣金支撑 | N-124/125、N-130/131、N-133/135 |

- 所有 N 任务的“验收/证据”均为 P-02 的**计划条件**，未执行。
- License/Disposition：`USE`（授权记录范围内的工程处置） /
  `LICENSE-CHECK`（未查清，不计入 conformance 退出标准） /
  `LICENSE-GAP`（一律 `blocked-license`，只允许 fail-closed/负例） /
  `PLATFORM-CONFLICT`（不进内核门面）。
- `blocked-license` 不得以应用层近似实现替代；不得因“模块存在/编译通过/ctest
  通过”推断为已授权或 supported。
- **未在 F1 行单独映射的 N 任务**（不得为凑 33 项把它们塞进 F1）：N-104
  （Euler/拓扑合法性）、N-118（warp/deform）、N-119（feature removal）、
  N-120（repair body self-intersections）、N-121（Heal，blocked-license）、
  N-122（stitch）、N-123（HLC）、N-125（facet/mass/topology ID；可作为 F1
  验收的质量属性/拓扑 oracle）、N-131（curve 系列）、N-133（钣金 HLC）、
  N-134（imprint/emboss）、N-135（Polyhedral modeling）。它们是跨域依赖、
  其他家族任务或验收支撑，不是 F1 interface；Heal 更不在本目录 33 项内。

### 1.4 backend：B-C2/B-C3 与 B-101..B-121、B-145..B-149

| 工作包 | 范围 | 任务 |
|---|---|---|
| **B-C2** | 实体特征后端 | B-101..B-110、B-145..B-147 |
| **B-C3** | 混合/抽壳/直改后端 | B-111..B-121、B-148..B-149 |
| **B-C8** | 建模编辑后端 | B-018（delete/copy/move body 等） |
| **B-C9** | 材质/外观后端 | B-019（无专属 Decal B ID） |
| **B-C10** | 配置/在上下文后端 | B-020（无专属 Mate Connector/Derived/Composite B ID） |

- 对 C-C0 槽位不在 B-C2/B-C3 的 F1 行（Decal/Delete Part/Mate Connector/Derived/
  Composite Part），本目录**保留 C-C0 实际槽位并明确“无专属 B-1xx ID”**，不把
  它们硬塞进 B-101..B-121 造成假映射。
- `B-149` = External Thread（blocked-license）；`B-116` = Thicken（blocked-license）；
  `B-145` = Enclose（依赖 N-109/N-132）；`B-148` = Body Draft。均来自 WBS 附录 B。

### 1.5 UI：C-C4 与其他 UI 槽位

- **C-C4**（luban-cad）：特征/曲面/钣金/MBD UI，细任务 C-040..C-048。
  - C-040 实体特征对话框（extrude/revolve/sweep/loft）
  - C-041 Boolean/split/hole
  - C-042 Pattern/mirror/transform
  - C-043 Fillet/chamfer/shell/draft/rib
  - C-044 直接编辑 UI
  - C-046 曲面/曲线 UI；C-047 钣金/框架 UI；C-048 MBD/PMI UI
- **C-C6**：建模编辑 UI（C-028），Delete Part 使用。
- **C-C7**：材质/外观/渲染 UI（C-029），Decal 使用。
- **C-C8**：配置/在上下文 UI（C-036），Mate Connector/Derived/Composite Part 使用。
- 多个 F1 特征（Thicken/Enclose/Body Draft/Face Blend/External Thread/Modify Fillet/
  Move Boundary/Plane/Helix 等）在 P-15 的 C-040..C-048 中**没有专属子任务**；本目录
  只写“C-C4（包级，无专属 C-04x）”，不虚构 C 任务。

### 1.6 证据级：P-12 E0–E4

| 级别 | 含义 | 最低适用 |
|---|---|---|
| **E0** | 单元/契约/解析器 | 契约/DTO |
| **E1** | 契约/组件/StandaloneDb | shared 契约、native op 单测 |
| **E2** | 真栈隔离（真实服务/iModel/native） | native op（E1+E2）、backend 特征（E2） |
| **E3** | 真实 UI/Agent/MCP 流程 | 用户可见 UI（E3） |
| **E4** | 工业/发布（DR/HA/规模） | 本期多数不要求；不宣称 |

- **E1 StandaloneDb 不是真栈**，不能替代 E2/E3；jsdom/mock 也不是 E2/E3。
- 本目录每行“证据级”都是**目标**；当前无任何 E2/E3 证据。Extrude 的 A1–A6
  按 P-12 收敛为 **backend E2 + UI 若启用 E3**，不写“E2/E3 二选一”。
- registry 的 `evidenceStatus`（`live-required`/`doc-explicit`/`doc-implied`）是
  **语义证据置信度**，不是 P-12 的 E0–E4，二者不得互相代理。

### 1.7 许可口径与 blocked-license

| 值 | 本目录含义 | 禁止 |
|---|---|---|
| **USE** | P-02 工程处置：在 Modeler+Polyhedra 授权记录范围内，并按 N-001 逐 API 登记 | 不得扩张到新模块/新符号；不得写成 Legal 已确认或 supported |
| **LICENSE-CHECK** | 部分授权/分类冲突；查核、负例、已登记基线内工作 | 书面结论/Register 关闭前不计入 conformance 退出标准 |
| **LICENSE-GAP / blocked-license** | 未授权/未确认；只允许 fail-closed/负例 | 不得开工产品接线；不得进入 conformance 退出标准/baseline v1；不得以近似实现替代 |
| **无 ACIS** | 无内核 op（Plane/Mate Connector/Decal/Delete Part/Derived/Composite Part 等） | 不得借此绕开其他许可门 |

- **整行 blocked-license：2 行** —— `PartStudio/thicken`（N-116/B-116）、
  `PartStudio/external_thread`（N-136/B-149）。
- **含 blocked-license 子项/路径：1 行** —— `PartStudio/enclose`（N-109
  Advanced Covering 子项；整行不是 LICENSE-GAP）。
- `PartStudio/delete_face` 的 `DeleteFaces` 面路径当前是 **blocked-kernel**，
  不是 `blocked-license`；其内核任务 N-117 仍是 LICENSE-CHECK。
- **Heal（N-121）不在 F1 33 interface 中**：它是 N-C3 内核任务，blocked-license，
  但本目录不新增 Heal 行，也不把 Heal 当作任何 F1 interface 的替身。

### 1.8 范围与阶段

- **首切片（G3）只有 Extrude**，且只做 Solid + New + Blind + 单闭合 Region +
  默认 forward + 有限正深度；其余参数族一律后续。
- 其余 32 项为**后续（非首切片）**：多数在 P2/G4 实体核心（B-C2/B-C3/B-C8），
  Decal/Mate Connector/Derived/Composite Part 在 P3（B-C9/B-C10）。
- `add_custom_features` 为 **excluded**（D11 #6），既非首切片也非后续排期。

### 1.9 非宣称

本目录的任何 `covered`、`USE`、`doc-explicit`、`目标 E2`、`detailed` 都**不是**
supported/已实现/已批准/已发布证据。Gate 基线保持不变：**G0 NO-GO、G1 formal
0/15、G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**。

---

## 2. F1 33 项总表

> 本表是索引，不是验收证据。`contract` 列均含 `C-C1 + C-C1a`（含义见 §1.2）。
> 无专属 B/N 任务时写“无专属 ID”，不新造。

| # | interfaceId | 名称 | 范围 | contract | kernel | backend | UI | 许可 | AIRR |
|---:|---|---|---|---|---|---|---|---|---|
| 1 | `PartStudio/extrude` | 拉伸 (Extrude) | **首切片（最小）** | C-C1 + C-C1a | N-C2；N-105（+N-101；N-102 条件） | B-C2；B-101 | C-C4；C-040 | USE（Modeler） | **detailed** |
| 2 | `PartStudio/revolve` | 旋转 (Revolve) | 后续 P2 | C-C1 + C-C1a | N-C2；N-106 | B-C2；B-102 | C-C4；C-040 | USE | catalog-only |
| 3 | `PartStudio/sweep` | 扫掠 (Sweep) | 后续 P2 | C-C1 + C-C1a | N-C2；N-107 | B-C2；B-103 | C-C4；C-040 | USE | catalog-only |
| 4 | `PartStudio/loft` | 放样 (Loft) | 后续 P2 | C-C1 + C-C1a | N-C2；N-108 | B-C2；B-104 | C-C4；C-040 | USE | catalog-only |
| 5 | `PartStudio/thicken` | 加厚 (Thicken) | 后续 P2 | C-C1 + C-C1a | N-C3；N-116（blocked）+ N-115 | B-C3；B-116 | C-C4（无专属 C-04x） | **blocked-license** | catalog-only |
| 6 | `PartStudio/enclose` | 封闭 (Enclose) | 后续 P2 | C-C1 + C-C1a | N-C2/N-C3；N-109/N-132/N-102 | B-C2；B-145 | C-C4（无专属 C-04x） | LICENSE-CHECK + 子项 blocked | catalog-only |
| 7 | `PartStudio/fillet` | 圆角 (Fillet) | 后续 P2 | C-C1 + C-C1a | N-C3；N-110/N-111 | B-C3；B-111 | C-C4；C-043 | USE | catalog-only |
| 8 | `PartStudio/hole` | 孔 (Hole) | 后续 P2 | C-C1 + C-C1a | N-C3；N-129（+N-101/N-102） | B-C2；B-107 | C-C4；C-041 | USE | catalog-only |
| 9 | `PartStudio/chamfer` | 倒角 (Chamfer) | 后续 P2 | C-C1 + C-C1a | N-C3；N-113 | B-C3；B-112 | C-C4；C-043 | USE | catalog-only |
| 10 | `PartStudio/shell` | 抽壳 (Shell) | 后续 P2 | C-C1 + C-C1a | N-C3；N-114 | B-C3；B-113 | C-C4；C-043 | LICENSE-CHECK | catalog-only |
| 11 | `PartStudio/draft` | 拔模 (Draft) | 后续 P2 | C-C1 + C-C1a | N-C3；N-127 | B-C3；B-114 | C-C4；C-043 | USE | catalog-only |
| 12 | `PartStudio/body_draft` | 整体拔模 (Body Draft) | 后续 P2 | C-C1 + C-C1a | N-C3；N-127（无专属 N） | B-C3；B-148 | C-C4（无专属 C-04x） | USE | catalog-only |
| 13 | `PartStudio/rib` | 加强筋 (Rib) | 后续 P2 | C-C1 + C-C1a | N-C3；N-128 | B-C3；B-115 | C-C4；C-043 | USE | catalog-only |
| 14 | `PartStudio/face_blend` | 面过渡 (Face Blend) | 后续 P2 | C-C1 + C-C1a | N-C3；N-112 | B-C3；B-117 | C-C4（无专属 C-04x） | USE | catalog-only |
| 15 | `PartStudio/external_thread` | 外螺纹 (External Thread) | 后续 P2 | C-C1 + C-C1a | N-C3；N-136（blocked） | B-C3；B-149 | C-C4（无专属 C-04x） | **blocked-license** | catalog-only |
| 16 | `PartStudio/pattern` | 阵列 (Pattern) | 后续 P2 | C-C1 + C-C1a | N-C4（C-C0）；B-108 依赖 N-105 | B-C2；B-108 | C-C4；C-042 | USE/平台 | catalog-only |
| 17 | `PartStudio/mirror` | 镜像 (Mirror) | 后续 P2 | C-C1 + C-C1a | N-C4（C-C0）；P-15 无 N 依赖 | B-C2；B-109 | C-C4；C-042 | USE/平台 | catalog-only |
| 18 | `PartStudio/boolean` | 布尔 (Boolean) | 后续 P2 | C-C1 + C-C1a | N-C2；N-102 | B-C2；B-105 | C-C4；C-041 | USE | catalog-only |
| 19 | `PartStudio/split` | 分割 (Split) | 后续 P2 | C-C1 + C-C1a | N-C2；N-126（+N-102/N-103） | B-C2；B-106 | C-C4；C-041 | USE | catalog-only |
| 20 | `PartStudio/transform` | 变换 (Transform) | 后续 P2 | C-C1 + C-C1a | N-C4（C-C0）；P-15 无 N 依赖 | B-C2；B-110 | C-C4；C-042 | USE/平台 | catalog-only |
| 21 | `PartStudio/decal` | 贴图 (Decal) | 后续 P3 | C-C1 + C-C1a | 无 | B-C9（无专属 B ID） | C-C7；C-029 | 无 ACIS | catalog-only |
| 22 | `PartStudio/delete_part` | 删除零件 (Delete Part) | 后续 P2 | C-C1 + C-C1a | 无 | B-C8；B-018 | C-C6；C-028 | 无 ACIS | catalog-only |
| 23 | `PartStudio/modify_fillet` | 修改圆角 (Modify Fillet) | 后续 P2 | C-C1 + C-C1a | N-C3；N-110 | B-C2（C-C0）/ B-C3（B-121）待对齐 | C-C4（无专属 C-04x） | USE | catalog-only |
| 24 | `PartStudio/delete_face` | 删除面 (Delete Face) | 后续 P2 | C-C1 + C-C1a | N-C3；N-117 | B-C2（C-C0）/ B-C3（B-120）待对齐 | C-C4（相邻 C-044） | LICENSE-CHECK；另 blocked-kernel | catalog-only |
| 25 | `PartStudio/move_face` | 移动面 (Move Face) | 后续 P2 | C-C1 + C-C1a | N-C3；N-117 | B-C2（C-C0）/ B-C3（B-118）待对齐 | C-C4（相邻 C-044） | LICENSE-CHECK | catalog-only |
| 26 | `PartStudio/move_boundary` | 移动边界 (Move Boundary) | 后续 P2 | C-C1 + C-C1a | N-C3；候选 N-117（无专属 N） | B-C2（无专属 B-1xx） | C-C4（相邻 C-044） | LICENSE-CHECK | catalog-only |
| 27 | `PartStudio/replace_face` | 替换面 (Replace Face) | 后续 P2 | C-C1 + C-C1a | N-C3；N-117 | B-C2（C-C0）/ B-C3（B-119）待对齐 | C-C4（相邻 C-044） | LICENSE-CHECK | catalog-only |
| 28 | `PartStudio/plane` | 基准面 (Plane) | 后续 P2 | C-C1 + C-C1a | 无 | B-C2；B-146 | C-C4（无专属 C-04x） | 无 ACIS | catalog-only |
| 29 | `PartStudio/helix` | 螺旋 (Helix) | 后续 P2 | C-C1 + C-C1a | N-C4；N-130 | B-C2；B-147 | C-C4（无专属 C-04x） | LICENSE-CHECK | catalog-only |
| 30 | `PartStudio/mate_connector` | Mate Connector | 后续 P3 | C-C1 + C-C1a | 无 | B-C10（无专属 B ID） | C-C8；C-036 | 无 ACIS | catalog-only |
| 31 | `PartStudio/derived` | 派生 (Derived) | 后续 P3 | C-C1 + C-C1a | 无 | B-C10（WBS B-125/B3 冲突） | C-C8；C-036 | 无 ACIS | catalog-only |
| 32 | `PartStudio/composite_part` | 复合零件 (Composite Part) | 后续 P3 | C-C1 + C-C1a | 无 | B-C10（WBS B-124/B3 冲突） | C-C8；C-036 | 无 ACIS | catalog-only |
| 33 | `PartStudio/add_custom_features` | 添加自定义特征 (Add Custom Features) | **excluded** | C-C1（登记槽位，不实现） | 无 | B-C2（登记槽位，不实现） | C-C4（登记槽位，不暴露） | n/a（FeatureScript 排除） | catalog-only / excluded |

**总计：33 行；首切片 1（Extrude）；后续 31；excluded 1。**

---

## 3. 逐项 AIRR-lite / Tool Spec 目录

> 以下每项都包含：interfaceId、family、name、范围、contract、kernel、backend、UI、
> Tool Spec 摘要、验收、证据级、AIRR 状态、许可/blocked-license、开放决策。
> 除 Extrude 外均为 catalog-only；不替代每项开工前的完整 AIRR。

### 01. `PartStudio/extrude` — 拉伸（Extrude）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/extrude` |
| family | `F1`（实体特征） |
| 名称 | 拉伸（Extrude） |
| 范围 | **首切片（最小子集）**：Creation type=Solid；Result=New；End=Blind；恰好 1 个闭合 Region；Direction=默认 forward；深度为有限正数；输出 1 个 `main` body。**不做** Add/Remove/Intersect、Through all/Up to next/Up to face/Up to part/Up to vertex、second end、symmetric、start offset、draft、thin、surface、merge scope、tolerance、表达式、多 Region/多草图、face profile/imprint。其余参数族均为后续。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-105**（首切片的 Blind/New 子集）；N-101 为基础构造依赖；N-102 仅在实现选择 sweep+unite 路径时成为依赖。 |
| backend | `B-C2`；**B-101**；依赖 B-011/B-012（P-15）、B-014（undo/receipt）、B-016（错误/失败零写）。 |
| UI | `C-C4`；C-040（实体特征对话框）；复用 `commandId:"extrude"`，首切片默认 off。 |
| Tool Spec 摘要（registry） | targetDto=`ExtrudeTarget`（registry 目标名，**不是** shared 现有运行时 DTO；OD-03）；variant=`solid; surface; thin`；paramsVersion=0；definitionVersion=0；evidenceStatus=`live-required`；migration.fromLegacy=`extrude, faceExtrude`（仅迁移来源）。 |
| 验收（规划，未执行） | 首切片 A1–A7：体积=面积×深度解析 oracle；depth/Region 更新重建；保存/重开+冷重建+undo/redo；失败零写；读面零写；默认 off 与 v1 逐字一致；能力账本保持 `partial`。全量 registry：正常 Solid+Blind+New、Surface+Blind+New、Up to part/face+offset/vertex+offset、轴/Mate connector、start offset Entity；边界 Symmetric+Through all、second end 独立深度+draft；失败 New+Through all、Up to next 未终止、Add/Remove/Intersect 无上游、NR-007 未决组合不得猜测。 |
| 证据级（目标 / 当前） | 目标：E0+E1（契约）；N-105 E1 ctest/op conformance + E2 真实 addon（2/39 握手）；backend E2；UI 若启用 E3；E4 不要求/不宣称。当前：**无证据**（仅有 Draft AIRR，未实现/未测试）。 |
| AIRR 状态 | **detailed**：`AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md`；Draft/Proposed；独立评审 **Conditional / BLK-01..BLK-04**；未批准，不可作为 P0-04 开工依据。 |
| 许可 / blocked-license | 首切片 USE（3D ACIS Modeler 工程处置，按 N-001 登记；Polyhedra 不在首切片路径）；thin/draft/surface 后续必须逐 API 核查；首切片无 blocked-license。 |
| 开放决策 | OD-02 profile 身份（RegionRefV2 vs legacy test-only 桥）；OD-03/04 `ExtrudeTarget` vs wire `ExtrudeParams` 与 manifest 对齐；OD-06 复用现有通道 vs 新 N-105 op；OD-09 FeatureOp v1/v2；OD-14 live 证据门；OD-16 undo 层；BLK-01 切片 gate profile；BLK-02 live 证据门；BLK-03 undo 验收；BLK-04 批准前置分类。 |

### 02. `PartStudio/revolve` — 旋转（Revolve）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/revolve` |
| family | `F1`（实体特征） |
| 名称 | 旋转（Revolve） |
| 范围 | **后续（非首切片；P2/G4 实体核心，B-C2）**。首切片不实现 Revolve；本行仅目录映射。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-106**；Add/Remove/Intersect 变体依赖 N-102；primitive/wire 基础依赖 N-101。 |
| backend | `B-C2`；**B-102**；依赖 B-011/B-012/N-106（P-15）。 |
| UI | `C-C4`；C-040。 |
| Tool Spec 摘要（registry） | targetDto=`RevolveTarget`；variant=`solid; surface; thin`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`revolve`。 |
| 验收（规划，未执行） | 正常：Full revolve+New；Blind 90°+Add；Symmetric；Up to face+offset；Second end；Thin+Mid plane；Surface。边界：Full revolve 默认 360°；Blind 必须提供角度。失败：轴无效/非线；Blind 无角度；Up to next 未完全终止；未选实体。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-106）；E2 backend；UI 若启用 E3。当前：无证据（catalog-only）。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写；开工前必须另写并经评审/批准。 |
| 许可 / blocked-license | USE（Modeler 旋转/构造能力；thin/surface 逐 API 后续核查）；无 blocked-license。 |
| 开放决策 | 轴来源（草图线/基准轴/实体边）；Full vs Blind vs Symmetric 的参数组合；Second end 与 thin 的 wire 缺口；N-106 参数族与 DS oracle；Surface/Thin × Result 组合是否受 NR-007 类似限制。 |

### 03. `PartStudio/sweep` — 扫掠（Sweep）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/sweep` |
| family | `F1`（实体特征） |
| 名称 | 扫掠（Sweep） |
| 范围 | **后续（非首切片；P2/G4，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-107**；路径/轮廓基础依赖 N-101；Add/Remove/Intersect 依赖 N-102。 |
| backend | `B-C2`；**B-103**；依赖 B-011/B-012/N-107（P-15）。 |
| UI | `C-C4`；C-040。 |
| Tool Spec 摘要（registry） | targetDto=`SweepTarget`；variant=`solid; surface; thin`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`sweep`。 |
| 验收（规划，未执行） | 正常：闭合轮廓 Solid/Thin；开放轮廓 Surface/Thin；Path 为多段草图/模型边；Profile control 四种；Twist Turns/Angle/Pitch；Extend to full path；Scale；Midplane。边界：开放轮廓不得生成 Solid；Path extent 决定双向扫掠。失败：无轮廓/路径；开放轮廓生成 Solid；路径与轮廓不相交；扫掠自交。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-107）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写；开工前必须另写。 |
| 许可 / blocked-license | USE（`SPAswp`/Modeler 工程处置）；Advanced Covering 不在 Sweep 路径；无 blocked-license。 |
| 开放决策 | Path extent 的双向/延伸语义；Twist/Scale/Profile control 的参数组合；开放轮廓仅 Surface/Thin；N-107 与 N-101/N-102 的边界；DS oracle/容差。 |

### 04. `PartStudio/loft` — 放样（Loft）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/loft` |
| family | `F1`（实体特征） |
| 名称 | 放样（Loft） |
| 范围 | **后续（非首切片；P2/G4，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-108**（skin/loft）；截面/路径基础依赖 N-101。 |
| backend | `B-C2`；**B-104**；依赖 B-011/B-012/N-108（P-15）。 |
| UI | `C-C4`；C-040。 |
| Tool Spec 摘要（registry） | targetDto=`LoftTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`loft`。 |
| 验收（规划，未执行） | 正常：两截面 Solid；多截面；Surface/Thin；起止条件；Guides；Path+Section count。边界：Reorder；Match tangent/curvature+Adjacent faces；Guide continuity。失败：截面顺序错误；多轮廓截面；Guide 不连续/不与边界相交；起止条件与几何不匹配。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-108）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（`SPAskin`/Modeler 工程处置）；无 blocked-license。 |
| 开放决策 | 截面顺序/单轮廓约束；Guides 与 Path+Section count 的交互；起止条件；Surface/Thin 组合；N-108 参数族/DS oracle。 |

### 05. `PartStudio/thicken` — 加厚（Thicken）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/thicken` |
| family | `F1`（实体特征） |
| 名称 | 加厚（Thicken） |
| 范围 | **后续（非首切片；P2，B-C3）**；许可关闭期只允许 fail-closed/负例，不进入产品排期。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-116（LICENSE-GAP / blocked-license）**；N-115（offset）为 LICENSE-CHECK 依赖。 |
| backend | `B-C3`；**B-116**（blocked-license）；依赖 B-011/B-012/N-116（P-15）。 |
| UI | `C-C4`（包级；P-15 无专属 Thicken C-04x）；许可前不得暴露产品入口。 |
| Tool Spec 摘要（registry） | targetDto=`ThickenTarget`；variant=`midPlane; twoThickness`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：曲面 New；零件面 Add；Remove/Intersect；Mid plane；Thickness1+2。边界：Keep tools；面/曲面混合选择。失败：无有效曲面/面；厚度非法；方向缺失。**blocked-license 期间只验证 fail-closed/负例，不进入 conformance 退出标准/baseline v1。** |
| 证据级（目标 / 当前） | 若许可开放：E0+E1 契约、E1+E2 native（N-116）、E2 backend、UI E3；当前：仅允许 fail-closed 负例，**无产品证据**。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写；许可关闭期不得开工产品接线。 |
| 许可 / blocked-license | **LICENSE-GAP / blocked-license**（N-116/B-116）：ThickenSheet 属未授权 InterOp 路径；不得因原生可运行而产品化；不得以应用层近似替代。 |
| 开放决策 | Legal 是否/何时开放 Thicken；T1/T2、mid-plane、Keep tools 参数；N-115 offset 的 LICENSE-CHECK；B-116 是否仅保留负例；N-116 不进 N-C3 conformance/baseline 的登记。 |

### 06. `PartStudio/enclose` — 封闭（Enclose）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/enclose` |
| family | `F1`（实体特征） |
| 名称 | 封闭（Enclose） |
| 范围 | **后续（非首切片；P2，B-C2）**；未授权子路径 fail-closed。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2/N-C3`；**N-109**（cover/fill；Advanced Covering 子项 LICENSE-GAP）+ **N-132**（曲面；offset 子项 LICENSE-CHECK）+ **N-102**（布尔）；无专属 Enclose N 任务。 |
| backend | `B-C2`；**B-145**；依赖 B-101..104/N-109/N-132（P-15）。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`EncloseTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：曲面+平面封闭；多面封闭；New/Add/Remove/Intersect。边界：Keep tools。失败：边界不封闭；边界不相交；无边界。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；已查清 license 子路径 E1+E2 native；E2 backend；UI E3。当前：无证据；未授权子路径仅负例。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 整行 **LICENSE-CHECK**；**N-109 Advanced Covering 子项 LICENSE-GAP（blocked-license）**；N-132 offset 子项 LICENSE-CHECK。未授权路径不得产品化，不得以近似实现替代。 |
| 开放决策 | Enclose 是否必须 Advanced Covering，还是 basic cover+trim 足够；N-109/N-132 的许可逐子项结论；B-145 是否新增/复用 op；无专属 N 任务是否补 N ID（须先改 WBS/P-02，不在本目录新造）。 |

### 07. `PartStudio/fillet` — 圆角（Fillet）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/fillet` |
| family | `F1`（实体特征） |
| 名称 | 圆角（Fillet） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-110**（恒定半径）、**N-111**（变半径/full-round）；face blend 与 N-112 分界。 |
| backend | `B-C3`；**B-111**；依赖 B-011/B-012/N-110/N-111（P-15）。 |
| UI | `C-C4`；C-043。 |
| Tool Spec 摘要（registry） | targetDto=`FilletTarget`；variant=`edge; fullRound`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`fillet`。 |
| 验收（规划，未执行） | 正常：等半径 Edge fillet；Tangent propagation；Asymmetric；Conic（rho 0.25/0.5/0.999）；Curvature；Partial（Position/Entity/Offset）；Variable+Add point；Full round；Smooth corners。边界：radius/width 有效；rho 集合；curvature 0–0.999。失败：边/面无效；半径/宽度越界；Partial 不可达；Variable 顶点不在边上。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-110/N-111）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写；不得把本行当作已批准。 |
| 许可 / blocked-license | USE（`SPAblend`/Modeler 工程处置；变半径/面圆角逐 API 后续核查）；无 blocked-license。 |
| 开放决策 | N-110/N-111 的切分与 conformance；Conic/Curvature/Partial/Variable/Full round 组合矩阵；Smooth corners/Asymmetric；圆角退化/相切/容差；与 Modify Fillet（B-121）的编辑关系。 |

### 08. `PartStudio/hole` — 孔（Hole）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/hole` |
| family | `F1`（实体特征） |
| 名称 | 孔（Hole） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-129**（cylinder/boolean/tip 内核支撑）；N-101/N-102 为基础依赖。 |
| backend | `B-C2`；**B-107**；依赖 B-011/B-012/N-129（P-15）。 |
| UI | `C-C4`；C-041。 |
| Tool Spec 摘要（registry） | targetDto=`HoleTarget`；variant=`simple; counterbore; countersink; drilled; clearance; tapped; pem`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`hole`。 |
| 验收（规划，未执行） | 正常：Simple+Drilled+Blind；Through all；Up to next+offset；Up to entity+from tip；Counterbore；Countersink；Tapped+Straight/Straight pipe/Tapered；Clearance+Fastener fit；PEM；Start from part/sketch plane/selected plane；Mate connector 定位。边界：Blind 必须深度；Counterbore/Countersink 额外容差可选；终止枚举。失败：无孔位；盲孔无深度；Counterbore/Countersink 参数缺失；Start plane 无效。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-129）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（Modeler cylinder/boolean 工程处置）；无 blocked-license。 |
| 开放决策 | Tapped/Clearance/PEM 的标准件/尺寸库来源；D14 Standard Content 本期排除后孔标准如何提供（不得默认引入）；N-129 钻尖/终止语义；多孔位/多边；与 Mate Connector 定位的身份。 |

### 09. `PartStudio/chamfer` — 倒角（Chamfer）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/chamfer` |
| family | `F1`（实体特征） |
| 名称 | 倒角（Chamfer） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-113**。 |
| backend | `B-C3`；**B-112**；依赖 B-011/B-012/N-113（P-15）。 |
| UI | `C-C4`；C-043。 |
| Tool Spec 摘要（registry） | targetDto=`ChamferTarget`；variant=`equalDistance; twoDistances; distanceAngle`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`chamfer`。 |
| 验收（规划，未执行） | 正常：Equal distance；Two distances；Distance and angle；Offset/Tangent；Cylindrical chamfer。边界：逐边翻转；Tangent propagation；Two distances 必须第二距离；默认 45°。失败：无有效边；距离/角度非法；Two distances 缺第二距离。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-113）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（`SPAblend`/Modeler 工程处置）；无 blocked-license。 |
| 开放决策 | Cylindrical chamfer 的内核路径；Offset/Tangent 语义；逐边翻转；N-113 与 N-110 的共享实现边界；DS oracle/容差。 |

### 10. `PartStudio/shell` — 抽壳（Shell）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/shell` |
| family | `F1`（实体特征） |
| 名称 | 抽壳（Shell） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-114**（Shell/hollow）；含 offset 路径需按 N-115 核查。 |
| backend | `B-C3`；**B-113**；依赖 B-011/B-012/N-114（P-15）。 |
| UI | `C-C4`；C-043。 |
| Tool Spec 摘要（registry） | targetDto=`ShellTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`shell`。 |
| 验收（规划，未执行） | 正常：移除一面抽壳；移除多面；Hollow；Opposite direction。边界：removeFaces 可为空（Hollow）；壁厚必须有效。失败：面无效；壁厚非法；抽壳后自交。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-114，许可查清后）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（Shell 已用；含 offset 路径 N-115 需核）；**不是 blocked-license**。查清前不计入 conformance 退出标准。 |
| 开放决策 | Shell 的 offset 子路径是否在 Modeler 授权内；Hollow/多面移除；壁厚/自交；N-114 与 N-115 的切分；是否与 N-116 Thicken 共用实现（但不得因此开放 Thicken）。 |

### 11. `PartStudio/draft` — 拔模（Draft）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/draft` |
| family | `F1`（实体特征） |
| 名称 | 拔模（Draft） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-127**（Draft/taper）。 |
| backend | `B-C3`；**B-114**；依赖 B-011/B-012/N-127（P-15）。 |
| UI | `C-C4`；C-043。 |
| Tool Spec 摘要（registry） | targetDto=`DraftTarget`；variant=`neutralPlane; partingLine`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`draft`。 |
| 验收（规划，未执行） | 正常：中性面拔模；分型线 One sided/Symmetric/Two sided；Tangent propagation；Reapply fillets。边界：分型线 sides 枚举；角度范围未给出，需 live。失败：中性面无效；分型边无效；角度越界；分型线未预分割。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-127）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（`TaperFaces` 已用，AX-01；工程处置）；无 blocked-license。 |
| 开放决策 | 角度范围/符号；分型线预分割；Reapply fillets；中性面拾取 live 深度；N-127 与 B-148 Body Draft 的共享实现。 |

### 12. `PartStudio/body_draft` — 整体拔模（Body Draft）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/body_draft` |
| family | `F1`（实体特征） |
| 名称 | 整体拔模（Body Draft） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-127**（P-15 B-148 依赖 B-114/N-127）；**无专属 N 任务**。 |
| backend | `B-C3`；**B-148**（WBS 2026-12-11 新增）。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`BodyDraftTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：Parts/Faces/Edges to hold；Draft on self；Symmetric；Match faces。边界：Concave repair/Corner type；Keep material。失败：无分型实体；Pull direction 无效；角度越界。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（复用 N-127 路径需先确认）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（N-127/TaperFaces 工程处置）；无 blocked-license。 |
| 开放决策 | 是否复用 N-127 或需要新 N 任务（须先改 WBS/P-02）；Concave repair/Corner type/Keep material 的内核边界；与 Draft 的 B-114 共享；B-148 的 conformance 归属。 |

### 13. `PartStudio/rib` — 加强筋（Rib）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/rib` |
| family | `F1`（实体特征） |
| 名称 | 加强筋（Rib） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-128**（依赖 N-105/N-102）。 |
| backend | `B-C3`；**B-115**；依赖 B-011/B-012/N-128（P-15）。 |
| UI | `C-C4`；C-043。 |
| Tool Spec 摘要（registry） | targetDto=`RibTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：法向筋；平行筋；Merge ribs；Draft；Extend profiles。边界：厚度>0；数值上限未给出，需 live。失败：筋不在零件边界内；草图无效；厚度非法。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-128）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（N-128/N-105/N-102 工程处置）；无 blocked-license。 |
| 开放决策 | 法向/平行筋的中心线语义；Merge ribs/Draft/Extend profiles；厚度上限；N-128 与 N-105 的依赖；DS oracle。 |

### 14. `PartStudio/face_blend` — 面过渡（Face Blend）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/face_blend` |
| family | `F1`（实体特征） |
| 名称 | 面过渡（Face Blend） |
| 范围 | **后续（非首切片；P2，B-C3）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-112**（依赖 N-110）。 |
| backend | `B-C3`；**B-117**；依赖 B-011/B-012/N-112（P-15）。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`FaceBlendTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：Rolling ball；Swept profile+Spine；Conic/Curvature/Chamfer；Walls/Short/Long/No trim。边界：Asymmetric；Detached；Show isocurves；Caps/Limits/Help point。失败：Side 1/2 无效；Spine 无效；测量值非法。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-112）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（`SPAblend`/Modeler 工程处置）；无 blocked-license。 |
| 开放决策 | Rolling ball vs swept profile 的内核路径；Conic/Curvature/Chamfer 截面；Walls/Short/Long/No trim 的拓扑语义；N-112 与 N-110 共享；无专属 UI 子任务的归属。 |

### 15. `PartStudio/external_thread` — 外螺纹（External Thread）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/external_thread` |
| family | `F1`（实体特征） |
| 名称 | 外螺纹（External Thread） |
| 范围 | **后续（非首切片；P2，B-C3）**；许可关闭期只允许 fail-closed/负例。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-136（LICENSE-GAP / blocked-license）**；依赖 N-101/N-102/N-105。 |
| backend | `B-C3`；**B-149（blocked-license）**；依赖 B-101/B-105/N-136。 |
| UI | `C-C4`（包级；无专属 C-04x）；Legal 前不得暴露产品入口。 |
| Tool Spec 摘要（registry） | targetDto=`ExternalThreadTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：ANSI/ISO；Blind/Up to next；Chamfer；Undercut。边界：同尺寸可多边；Split face；Undercut 与 Split face 互斥。失败：非凸圆柱边；不同尺寸混选；Undercut+Split face 同用。**blocked-license 期间只验证 fail-closed/负例，不进入 conformance/baseline。** |
| 证据级（目标 / 当前） | 若 Legal 开放：E0+E1 契约、E1+E2 native（N-136）、E2 backend、UI E3；当前：仅 fail-closed 负例，**无产品证据**。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写；Legal 前不得开工产品接线。 |
| 许可 / blocked-license | **LICENSE-GAP / blocked-license**（N-136/B-149）：外部螺纹属未授权子系统；KERNEL-BOUNDARIES §3 明确为独立 ADR/能力；不得以近似实现替代。 |
| 开放决策 | registry 语义写“装饰螺纹、不影响几何”，而 N-136 是 helix/sweep/boolean 的实体螺纹支撑——**装饰 vs 实体螺纹必须裁决**；ANSI/ISO 标准数据来源；Undercut/Split face；Legal；B-149 是否仅保留负例。 |

### 16. `PartStudio/pattern` — 阵列（Pattern）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/pattern` |
| family | `F1`（实体特征） |
| 名称 | 阵列（Pattern） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | C-C0 槽位 **N-C4**；P-15 的 **B-108 依赖 N-105**；无独立 Pattern 内核任务。 |
| backend | `B-C2`；**B-108**（线性/环形）；依赖 B-011/B-012/N-105（P-15）。 |
| UI | `C-C4`；C-042。 |
| Tool Spec 摘要（registry） | targetDto=`PatternTarget`；variant=`linear; circular; part; feature; face`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`pattern, featurePattern`。 |
| 验收（规划，未执行） | 正常：线性单方向；线性第二方向；居中；圆周 360°；圆周部分角+Equal spacing；Opposite direction；Part/Feature/Face scope；Skip instances；Reapply features。边界：instanceCount≥1；第二方向需距离；圆周需角度。失败：Direction/Axis 无效；count<1；第二方向缺距离；圆周缺角度。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（按 N-C4/N-105 路径确认）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE/平台（无独立 Pattern 许可项）；无 blocked-license。 |
| 开放决策 | N-C4 槽位与 P-15 B-108→N-105 的差异；Feature/Face pattern 的求值/重放；多 body/端口；Skip/Reapply；B-108 的 kernel 依赖最终归属。 |

### 17. `PartStudio/mirror` — 镜像（Mirror）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/mirror` |
| family | `F1`（实体特征） |
| 名称 | 镜像（Mirror） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | C-C0 槽位 **N-C4**；P-15 的 B-109 **无 N 依赖**；可能由 transform/boolean 组合实现，待确认。 |
| backend | `B-C2`；**B-109**；依赖 B-011/B-012（P-15）。 |
| UI | `C-C4`；C-042。 |
| Tool Spec 摘要（registry） | targetDto=`MirrorTarget`；variant=`part; feature; face`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`mirror, featureMirror`。 |
| 验收（规划，未执行） | 正常：Part 镜像+Add；Feature 镜像+Reapply；Face 镜像；Mate connector 平面。边界：New/Remove/Intersect；Merge with all。失败：无镜像平面；Feature 类型选到钣金；实体无效。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（路径确认后）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE/平台；无 blocked-license。 |
| 开放决策 | 镜像的 native 路径（transform/boolean/专用 op）；Feature mirror 的 Reapply；New/Remove/Intersect 与 multi-body；N-C4 槽位与无 N 依赖的差异。 |

### 18. `PartStudio/boolean` — 布尔（Boolean）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/boolean` |
| family | `F1`（实体特征） |
| 名称 | 布尔（Boolean） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-102**（unite/subtract/intersect）。 |
| backend | `B-C2`；**B-105**；依赖 B-011/B-012/N-102（P-15）。 |
| UI | `C-C4`；C-041。 |
| Tool Spec 摘要（registry） | targetDto=`BooleanTarget`；variant=`union; subtract; intersect`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`booleanAdd, booleanSubtract, booleanBodies`。 |
| 验收（规划，未执行） | 正常：Union；Subtract+Target；Intersect；Keep tools。边界：Subtract+Offset/Offset all+Faces to offset；Opposite direction；Reapply fillet。失败：无相交几何；Subtract 无 Target；工具/目标无效。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-102）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（Modeler 布尔工程处置）；无 blocked-license。 |
| 开放决策 | 共面/相切/空交用例；Keep tools/多 body；Subtract Offset 路径（N-115 核查）；与 Extrude Add/Remove/Intersect 的共享布尔依赖。 |

### 19. `PartStudio/split` — 分割（Split）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/split` |
| family | `F1`（实体特征） |
| 名称 | 分割（Split） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C2`；**N-126**（split/split face）；依赖 N-102/N-103。 |
| backend | `B-C2`；**B-106**；依赖 B-011/B-012/N-126（P-15）。 |
| UI | `C-C4`；C-041。 |
| Tool Spec 摘要（registry） | targetDto=`SplitTarget`；variant=`part; face`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`splitPart`。 |
| 验收（规划，未执行） | 正常：Part+平面；Part+曲面；Face+平面；Face+曲线。边界：Keep tools；Trim to face boundaries；Keep both sides/Opposite；Split Face 三种方向。失败：工具无效；多工具；面工具与 Trim 组合不合法。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-126）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（split/boolean 工程处置）；无 blocked-license。 |
| 开放决策 | Split Face 与 DeleteFaces 的边界（后者 blocked-kernel）；工具类型/多工具；Keep both sides；N-126 与 N-102/N-103 的分工。 |

### 20. `PartStudio/transform` — 变换（Transform）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/transform` |
| family | `F1`（实体特征） |
| 名称 | 变换（Transform） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | C-C0 槽位 **N-C4**；P-15 的 B-110 **无 N 依赖**。KERNEL-BOUNDARIES 记录 `TransformSubEntity` 原生/编辑器已通、产品待接线（类别级事实，不是接口冻结）。 |
| backend | `B-C2`；**B-110**；依赖 B-011/B-012（P-15）。 |
| UI | `C-C4`；C-042。 |
| Tool Spec 摘要（registry） | targetDto=`TransformTarget`；variant=`line; points; distance; xyz; mateConnectors; rotate; copyInPlace; scale`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`transform`。 |
| 验收（规划，未执行） | 正常：Translate by line/distance/XYZ；Transform by Mate connectors；Rotate；Copy in place；Scale uniform/non-uniform。边界：Copy part；绕 Mate connector/轴缩放。失败：无变换目标；距离/角度非法；Mate connector 无效。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（按实际路径）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE/平台；无 blocked-license。 |
| 开放决策 | 是否复用 `TransformSubEntity` 或新 op；N-C4 槽位 vs 无 N 依赖；非均匀缩放/旋转中心的身份；Copy in place 的 body 身份/端口；与 Pattern/Mirror 的共享实现。 |

### 21. `PartStudio/decal` — 贴图（Decal）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/decal` |
| family | `F1`（实体特征） |
| 名称 | 贴图（Decal） |
| 范围 | **后续（非首切片；P3，B-C9 材质/外观）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖，如进入树）。 |
| kernel | **无**（不在几何内核；iTwin WebGL 显示）。 |
| backend | `B-C9`（C-C0 槽位；**无专属 B-1xx ID**；B-019 为材质/外观相邻任务，不是 Decal 实现）。 |
| UI | `C-C7`（C-C0 槽位）；C-029。 |
| Tool Spec 摘要（registry） | targetDto=`DecalTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：在有效平面上放置图片贴图并可见。边界：目标面/投影限制未在规格中给出，需 live。失败：图片缺失或面无效时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend（材质/外观）；UI E3；无 native 内核证据。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；项目自有材质/纹理路径；D12 iTwin WebGL；无 blocked-license。 |
| 开放决策 | 图片资产存储/格式/UV；贴图投影/目标面限制；材质/外观数据模型；无专属 B/C 任务的归位；是否属于 B-C9 或独立 feature。 |

### 22. `PartStudio/delete_part` — 删除零件（Delete Part）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/delete_part` |
| family | `F1`（实体特征） |
| 名称 | 删除零件（Delete Part） |
| 范围 | **后续（非首切片；P2，B-C8 建模编辑）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | **无**（body 生命周期/编辑，不是几何 op）。 |
| backend | `B-C8`（C-C0 槽位）；**B-018**（建模编辑后端；无专属 Delete Part B-1xx）。 |
| UI | `C-C6`（C-C0 槽位）；C-028。 |
| Tool Spec 摘要（registry） | targetDto=`DeletePartTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：删除选定的一个或多个实体。边界：至少 1 个实体；数量上限未给出，需 live。失败：实体无效/不存在；删除被引用的实体必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend（B-018）；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；无 blocked-license。 |
| 开放决策 | 被引用 body 的删除策略/依赖修复；删除的 undo/失败零写；typed tab/scope 语义；B-018 中的 body 操作边界；是否与 Feature 删除区分。 |

### 23. `PartStudio/modify_fillet` — 修改圆角（Modify Fillet）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/modify_fillet` |
| family | `F1`（实体特征） |
| 名称 | 修改圆角（Modify Fillet） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-110**（P-15 B-121 依赖 N-110）。 |
| backend | `B-C2`（C-C0 槽位）；**B-121**（WBS/P-15 把 B-121 归 B-C3/B2 槽位——**C-C0 与 WBS 槽位待对齐**）；依赖 B-011/B-012/N-110。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`ModifyFilletTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：选择已有圆角特征并修改其参数。边界：可修改参数集合未在规格中给出，需 live。失败：目标不是圆角特征或引用失效时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-110）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | USE（N-110/SPAblend 工程处置）；无 blocked-license。 |
| 开放决策 | **C-C0 写 B-C2，WBS/P-15 把 B-121 归 B-C3**——开工前对齐；与 Feature 编辑/重定义（B-018）的边界；历史 fillet 的持久身份；可修改参数集合；N-110 的复用；是否需要独立 feature type 或编辑操作。 |

### 24. `PartStudio/delete_face` — 删除面（Delete Face）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/delete_face` |
| family | `F1`（实体特征） |
| 名称 | 删除面（Delete Face） |
| 范围 | **后续（非首切片；P2，B-C2）**；修复不可行时 fail-closed。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-117**（local ops moveFace/replaceFace/deleteFace/extend）；`DeleteFaces` 面路径当前 **blocked-kernel**。 |
| backend | `B-C2`（C-C0 槽位）；**B-120**（WBS/P-15 把 B-120 归 B-C3/B2 槽位——**C-C0 与 WBS 槽位待对齐**）；依赖 B-011/B-012/N-117。 |
| UI | `C-C4`（C-C0 槽位；相邻 C-044 直接编辑 UI）。 |
| Tool Spec 摘要（registry） | targetDto=`DeleteFaceTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：删除选定面并修复相邻几何。边界：修复能力/面选择限制未在规格中给出，需 live。失败：面无效或修复不可行时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-117，许可/内核查清后）；E2 backend；UI E3。当前：无证据；`DeleteFaces` 面路径仅 negative。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（N-117）；另 **blocked-kernel**（`DeleteFaces` face 当前不能补洞）；**不是 blocked-license**。不得用 healing/近似实现替代。 |
| 开放决策 | **C-C0 写 B-C2，WBS/P-15 把 B-120 归 B-C3**——开工前对齐；`DeleteFaces` 面路径何时解除 blocked-kernel；何种修复允许（Heal N-121 是 blocked-license，不得借用）；面选择/共面分裂种子；与 Split/Sew 的关系；B-120 的验收只能是 fail-closed 直到内核查清。 |

### 25. `PartStudio/move_face` — 移动面（Move Face）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/move_face` |
| family | `F1`（实体特征） |
| 名称 | 移动面（Move Face） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-117**（local ops；含 moveFace）。 |
| backend | `B-C2`（C-C0 槽位）；**B-118**（WBS/P-15 把 B-118 归 B-C3/B2 槽位——**C-C0 与 WBS 槽位待对齐**）；依赖 B-011/B-012/N-117。 |
| UI | `C-C4`（C-C0 槽位；相邻 C-044）。 |
| Tool Spec 摘要（registry） | targetDto=`MoveFaceTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`moveFace`。 |
| 验收（规划，未执行） | 正常：按距离偏移面或按旋转参数转动面。边界：距离/旋转范围未在规格中给出，需 live。失败：面无效或移动导致自交时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-117）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（N-117/`SPAoff` 相关路径）；无整行 blocked-license。 |
| 开放决策 | **C-C0 写 B-C2，WBS/P-15 把 B-118 归 B-C3**——开工前对齐；N-117 的 moveFace 授权/实现；偏移/旋转的自交检测；延伸相邻面；`TransformSubEntity` 是否可作为路径；与 Move Boundary/Replace Face 的共享。 |

### 26. `PartStudio/move_boundary` — 移动边界（Move Boundary）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/move_boundary` |
| family | `F1`（实体特征） |
| 名称 | 移动边界（Move Boundary） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`（C-C0 槽位）；**候选 N-117（local ops extend）**；**无专属 N 任务**。 |
| backend | `B-C2`（C-C0 槽位）；**无专属 B-1xx ID**；不得借用 B-118 冒充。 |
| UI | `C-C4`（C-C0 槽位；相邻 C-044）。 |
| Tool Spec 摘要（registry） | targetDto=`MoveBoundaryTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：沿目标方向移动面边界。边界：可移动边界类型/距离范围未在规格中给出，需 live。失败：边界边无效或移动后几何无效时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-117 路径确认后）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（随 N-117）；无整行 blocked-license。 |
| 开放决策 | **缺少专属 N/B 细任务**：开工前必须先在 WBS/P-02/P-15 归位（不得在本目录新造 ID）；是否并入 N-117 moveFace/extend；边界边选择语义；与 Delete Face/Split 的关系。 |

### 27. `PartStudio/replace_face` — 替换面（Replace Face）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/replace_face` |
| family | `F1`（实体特征） |
| 名称 | 替换面（Replace Face） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | `N-C3`；**N-117**（local ops，含 replaceFace）。 |
| backend | `B-C2`（C-C0 槽位）；**B-119**（WBS/P-15 把 B-119 归 B-C3/B2 槽位——**C-C0 与 WBS 槽位待对齐**）；依赖 B-011/B-012/N-117。 |
| UI | `C-C4`（C-C0 槽位；相邻 C-044）。 |
| Tool Spec 摘要（registry） | targetDto=`ReplaceFaceTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：用面或曲面替换选定面。边界：替换工具必须是面或曲面；数值范围未给出，需 live。失败：目标/工具无效或替换后几何无效时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-117）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（N-117）；无整行 blocked-license。 |
| 开放决策 | **C-C0 写 B-C2，WBS/P-15 把 B-119 归 B-C3**——开工前对齐；替换面/曲面的授权与拓扑修复；与 Delete Face（blocked-kernel 修复）的边界；N-117 的替换路径；替换后身份/下游引用。 |

### 28. `PartStudio/plane` — 基准面（Plane）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/plane` |
| family | `F1`（实体特征） |
| 名称 | 基准面（Plane） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | **无**（C-C0 明确无内核 op）。 |
| backend | `B-C2`（C-C0 槽位）；**B-146**（Datum Plane；无内核 op）。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`CPlaneTarget`；variant=`offset; planePoint; lineAngle; pointNormal; threePoint; midPlane; curvePoint; tangent`；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-explicit`；migration.fromLegacy=`cPlane`。 |
| 验收（规划，未执行） | 正常：Offset（平面/面/Mate connector/圆形边）；Plane point；Line angle；Point normal；Three point；Mid plane；Curve point；Tangent。边界：Flip normal/alignment/Opposite；预选面默认 Offset、预选线+点默认 Point normal。失败：参考几何无效；三点共线；Mid plane 两平面不平行且不相交；Tangent 非圆柱面。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend（B-146）；UI E3；无 native 内核证据。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；无 blocked-license。 |
| 开放决策 | 平面的持久身份/引用（FeatureInstanceId/PlaneRef）；八种构造类型的参数模型；参考几何失效处理；无内核 op 的后端实现；无专属 C UI 子任务。 |

### 29. `PartStudio/helix` — 螺旋（Helix）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/helix` |
| family | `F1`（实体特征） |
| 名称 | 螺旋（Helix） |
| 范围 | **后续（非首切片；P2，B-C2）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | C-C0 槽位 **N-C4**；**N-130**（曲线：3D spline/bridging/composite/edit；P-15 B-147 依赖 N-130）。 |
| backend | `B-C2`（C-C0 槽位）；**B-147**；依赖 B-140..144/N-130（P-15）。 |
| UI | `C-C4`（包级；无专属 C-04x）。 |
| Tool Spec 摘要（registry） | targetDto=`HelixTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：以轴、螺距、圈数创建螺旋；可设置锥度。边界：revolutions≥1；螺距/锥度范围未给出，需 live。失败：轴无效；螺距/圈数非法时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E1+E2 native（N-130）；E2 backend；UI E3。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | **LICENSE-CHECK**（N-130；`SPAcs` 路径未授权即 blocked-license）；无整行 blocked-license。 |
| 开放决策 | 螺旋是曲线特征还是实体/螺纹支撑；N-130 `SPAcs` 路径许可；锥度/圈数参数；与 External Thread（B-149/N-136）的边界；B-147 的 conformance。 |

### 30. `PartStudio/mate_connector` — Mate Connector

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/mate_connector` |
| family | `F1`（实体特征） |
| 名称 | Mate Connector |
| 范围 | **后续（非首切片；P3，B-C10 配置/在上下文）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | **无**。 |
| backend | `B-C10`（C-C0 槽位；**无专属 B ID**；B-020 是配置/在上下文相邻任务，不是 Mate Connector 实现）。 |
| UI | `C-C8`（C-C0 槽位）；C-036。 |
| Tool Spec 摘要（registry） | targetDto=`MateConnectorTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：由原点、Z 轴、X 轴创建 Mate connector。边界：点/方向/坐标系的合法组合未逐项给出，需 live。失败：原点/轴无效或坐标系退化时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend（B-C10）；UI E3；无 native 内核证据。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；无 blocked-license。 |
| 开放决策 | Part Studio 输出 vs Assembly Mate Connector 的边界；原点/轴/坐标系身份与持久化；是否作为 Feature 行/端口；B-C10 中的任务归位；UI C-C8 的表单。 |

### 31. `PartStudio/derived` — 派生（Derived）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/derived` |
| family | `F1`（实体特征） |
| 名称 | 派生（Derived） |
| 范围 | **后续（非首切片；P3，B-C10 配置/在上下文）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | **无**（在上下文/派生，不是内核 op）。 |
| backend | C-C0 槽位 **B-C10**；WBS/P-15 的 **B-125（Derived）归 B3/B-C5** —— **跨文档冲突**，开工前必须裁决。 |
| UI | `C-C8`（C-C0 槽位）；C-036。 |
| Tool Spec 摘要（registry） | targetDto=`DerivedTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：从源零件/特征派生并随源更新。边界：派生选项/更新规则未在规格中给出，需 live。失败：源无效或形成循环引用时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend；UI E3；无 native 内核证据。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；无 blocked-license。 |
| 开放决策 | **B-C10（C-C0） vs B-125/B3/B-C5（WBS/P-15）冲突**；版本 pin/更新策略；循环引用检测；跨文档身份；D11 在上下文范围；UI C-C8。 |

### 32. `PartStudio/composite_part` — 复合零件（Composite Part）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/composite_part` |
| family | `F1`（实体特征） |
| 名称 | 复合零件（Composite Part） |
| 范围 | **后续（非首切片；P3，B-C10 配置/在上下文）**。 |
| contract | `C-C1`（C-C0 槽位）；`C-C1a`（历史行/端口/投影依赖）。 |
| kernel | **无**（body set/复合件语义，不是内核 op）。 |
| backend | C-C0 槽位 **B-C10**；WBS/P-15 的 **B-124（Composite part）归 B3/B-C5** —— **跨文档冲突**，开工前必须裁决。 |
| UI | `C-C8`（C-C0 槽位）；C-036。 |
| Tool Spec 摘要（registry） | targetDto=`CompositePartTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`。 |
| 验收（规划，未执行） | 正常：把多个实体合并为一个复合零件。边界：至少 1 个实体；数量上限未给出，需 live。失败：实体集合为空或包含无效实体时必须 fail-closed。 |
| 证据级（目标 / 当前） | 目标：E0+E1 契约；E2 backend；UI E3；无 native 内核证据。当前：无证据。 |
| AIRR 状态 | **catalog-only**；完整 AIRR 未写。 |
| 许可 / blocked-license | 无 ACIS；无 blocked-license。 |
| 开放决策 | **B-C10（C-C0） vs B-124/B3/B-C5（WBS/P-15）冲突**；复合件 vs body set/实例的语义；成员身份/端口；下游引用/爆炸；UI C-C8。 |

### 33. `PartStudio/add_custom_features` — 添加自定义特征（Add Custom Features）

| 字段 | 值 |
|---|---|
| interfaceId | `PartStudio/add_custom_features` |
| family | `F1`（实体特征） |
| 名称 | 添加自定义特征（Add Custom Features） |
| 范围 | **excluded**（C-C0 scope=excluded；D11 #6 FeatureScript 排除）。**不是首切片，也不是后续排期**；本行只为 33 项完整性保留。 |
| contract | `C-C1`（registry/C-C0 登记槽位；**不实现**）；`C-C1a` 不适用。 |
| kernel | **无**（FeatureScript 解释器排除）。 |
| backend | `B-C2`（registry/C-C0 登记槽位；**不实现、不接线**）。 |
| UI | `C-C4`（registry/C-C0 登记槽位；**不暴露**）。 |
| Tool Spec 摘要（registry） | targetDto=`CustomFeatureTarget`；variant=空；paramsVersion=0；definitionVersion=0；evidenceStatus=`doc-implied`；migration.fromLegacy=`none`；registry 明确无脚本/参数 schema。 |
| 验收（规划，未执行） | registry 正常：以 FeatureScript 自定义特征及参数实例化。**但 C-C0 scope=excluded（D11 #6），不执行、不验收、不排期。** |
| 证据级（目标 / 当前） | **无**（excluded，不进入证据门）。 |
| AIRR 状态 | **catalog-only / excluded**；无 AIRR；不得开工。 |
| 许可 / blocked-license | n/a；FeatureScript 自定义特征继续排除（D11 #6）；不得以“添加自定义特征”名义引入第二套脚本/建模 API。 |
| 开放决策 | D11 #6 是否/何时改变（须 Owner 决策 + ADR + AIRR，不在本目录）；若未来纳入，须先定义 FeatureScript/自定义特征的安全、许可、版本和沙箱边界；当前保持 excluded。 |

---

## 4. 许可 / blocked-license 汇总

### 4.1 计数

| 类别 | 行数 | interface |
|---|---:|---|
| USE（工程处置，Modeler/Polyhedra 范围内，按 N-001 登记） | 17 | extrude、revolve、sweep、loft、fillet、hole、chamfer、draft、body_draft、rib、face_blend、pattern、mirror、boolean、split、transform、modify_fillet |
| LICENSE-CHECK | 7 | enclose（含 blocked 子项）、shell、delete_face（另 blocked-kernel）、move_face、move_boundary、replace_face、helix |
| **blocked-license（整行）** | **2** | **thicken（B-116/N-116）、external_thread（B-149/N-136）** |
| 无 ACIS（无内核 op/材质/编辑/在上下文） | 6 | decal、delete_part、plane、mate_connector、derived、composite_part |
| excluded（FeatureScript） | 1 | add_custom_features |
| **合计** | **33** | — |

> 计数校验：17 + 7 + 2 + 6 + 1 = 33。`USE` 不等于 Legal 已确认，也不等于
> supported；`LICENSE-CHECK` 在书面结论/Register 关闭前不计入 conformance
> 退出标准；`blocked-license` 只允许 fail-closed/负例。

### 4.2 特别说明

1. **Thicken**：`KERNEL-BOUNDARIES.md` §3 明确 `ThickenSheet` 是未授权 InterOp
   路径，维持 `blocked-license`；不得因原生可运行而产品化。
2. **External Thread**：`KERNEL-BOUNDARIES.md` §3 将外部螺纹列为独立 ADR/能力；
   P-02 的 N-136 是 LICENSE-GAP；B-149 在 Legal 前只允许 fail-closed/负例。
3. **Enclose**：整行不是 LICENSE-GAP；但 N-109 的 Advanced Covering 子项是
   LICENSE-GAP（blocked-license 子项），N-132 的 offset 子项是 LICENSE-CHECK。
   未查清路径必须 fail-closed，不得以基础 cover 冒充 Advanced Covering。
4. **Shell / Delete Face / Move Face / Move Boundary / Replace Face**：N-114/N-117
   为 LICENSE-CHECK；`DeleteFaces` face 当前是 **blocked-kernel**（不是
   blocked-license），不得用 Heal（N-121，blocked-license）或近似修复替代。
5. **Helix**：N-130 为 LICENSE-CHECK；`SPAcs` 路径未授权即 blocked-license；
   不得把 Helix 自动等同于 External Thread（后者 B-149/N-136 blocked）。
6. **Heal**：N-121 是 blocked-license，但**不是 F1 interface**；本目录不新增
   Heal 行，也不把它计入 33 项。
7. **Standard Content（D14）**：本期排除；Hole 的 tapped/clearance/PEM 与
   External Thread 的标准尺寸来源不得默认引入标准件库；需单独立项/决策。

---

## 5. 跨项目开放决策（汇总）

> 以下为**目录级**跨切面问题；每项开工前仍需在该 interface 的完整 AIRR 中
> 关闭或显式风险接受。不新造任务/决策 ID。

1. **registry 未和解**：126 行 `unreconciled`，X-010b 未冻结；本目录 33 个
   interfaceId 只对当前 registry 版本有效。任何 ID/行内容变更走 C-001/X-010b。
2. **C-C0 fine 列为空**：F1 的 B/N 细任务映射来自 WBS/P-15，不是 C-C0 已分配；
   任何新增/更正必须先改 WBS（及 P-02/P-15），不得在本目录造 ID。
3. **targetDto 不是运行时 DTO**：registry 的 `ExtrudeTarget`/`RevolveTarget`/…
   是目标名；shared 当前只有 `ExtrudeParams` 等 wire 类型（至少 Extrude 已确认）。
   33 项的 manifest/paramsSchema 对齐/冻结均未完成（Extrude 的 OD-03/OD-04 只是
   已识别差距）。不得凭 targetDto 名新造 DTO。
4. **缺少专属 B/C 细任务**：Decal（B-C9）、Delete Part（B-C8/B-018）、
   Mate Connector/Derived/Composite Part（B-C10）、Move Boundary（B-C2）无专属
   B-1xx；Thicken/Enclose/Body Draft/Face Blend/External Thread/Modify Fillet/
   Move Boundary/Plane/Helix 无专属 C-04x。开工前必须在 WBS/P-15 归位。
5. **Derived/Composite Part 跨文档冲突**：C-C0 写 B-C10，WBS/P-15 写
   B-125/B-124 归 B3/B-C5。必须在 WBS/C-C0 间裁决；本目录不擅自选择。
6. **Pattern/Mirror/Transform 的内核归属**：C-C0 写 N-C4；P-15 的 B-108 依赖
   N-105，B-109/B-110 无 N 依赖。需在 P-02/P-15 对齐“变换/阵列/镜像”的内核
   op 与许可路径，不能以“平台功能”跳过内核门。
7. **NR-007 / live 证据**：Extrude 的 Surface/Thin × Result 组合限制未决；
   其余 F1 的 `doc-implied` 12 项、`live-required` 1 项均缺 live UI/行为证据。
   在 live/证据门关闭前，不得冻结参数组合矩阵，不得宣称 1:1/aligned。
8. **许可**：Thicken/External Thread 整行 blocked-license；Enclose 子项；
   Shell/DeleteFace/MoveFace/MoveBoundary/ReplaceFace/Helix 为 LICENSE-CHECK；
   Heal 不在 F1。所有未授权路径 fail-closed，禁止应用层近似实现。
9. **标准件/标准内容**：D14 Standard Content 本期排除；Hole 的 tapped/clearance/
   PEM 与 External Thread 的标准数据来源需独立决策，不得默认打包。
10. **UI 与端口**：C-C4 是包级槽位；多个 F1 无 C-04x 子任务。多输出/ports 产品
    evaluator 未实现（B-012），首切片只允许 Extrude 单 `main` body；其余 F1 的
    keep tools/multi-body/feature pattern 端口语义未定。
11. **证据**：所有 33 项目前无 E2/E3；E1 StandaloneDb 不能替代真栈；E4 不要求/
    不宣称。能力账本 `full=0` 不变。
12. **批准栈**：P-01..P-18 均 Proposed；3 份首切片 AIRR 均 Conditional（Extrude
    4 blocking）；S1–S4 当前 NO-GO（Master Plan §11.5）。本目录不改变开工门。
13. **B-C2/B-C3 槽位不一致**：C-C0 对 `modify_fillet`/`delete_face`/`move_face`/
    `replace_face` 写 backend B-C2，但 WBS/P-15 的 B-121/B-120/B-118/B-119 归
    B-C3/B2 槽位。四行已在目录中显式标注“待对齐”；开工前须由 WBS/C-C0 Owner
    统一，不得两边各自实现。

---

## 6. 不宣称

- 不宣称本目录是完整 AIRR、已评审、已批准、已冻结或可作为 P0-04 开工依据；
  每项仍须独立完整 AIRR。
- 不宣称 33 项中任何一项已实现、已测试、已接真栈、已产品启用、supported 或 full；
  Extrude 也只有 Draft AIRR，且评审 Conditional/4 blocking。
- 不宣称 C-C0 `covered`、registry `doc-explicit`、P-02 `USE`、目标证据级
  E2/E3 是能力/许可/实现证据。
- 不宣称 `ExtrudeTarget`/`RevolveTarget`/… 是 shared 运行时 DTO，或 manifest
  已 freeze/enforce。
- 不宣称 Thicken/External Thread 已可用；二者 blocked-license，仅 fail-closed/负例。
- 不宣称 Enclose/Shell/Delete Face/Move Face/Move Boundary/Replace Face/Helix
  的许可已清；均为 LICENSE-CHECK 或含 blocked 子项。
- 不宣称 Heal 是 F1 interface；Heal（N-121）不在本目录 33 项内。
- 不宣称 Gate/Stage/Release 有任何变化：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、能力账本 full=0、无 release**。
- 未运行测试/构建/StandaloneDb/Playwright/真栈/发布命令；未修改产品代码、
  契约、schema、native、测试或冻结记录；除本文件外未写任何文件；未 commit/push。

---

## 7. 来源清单（只读）

| 文档 | 本目录使用点 |
|---|---|
| `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` | F1 33 行、scope、槽位、验收摘要 |
| `docs/parity/c0-capability-traceability-matrix.json` | 机器可读 F1 33 行、byFamily |
| `docs/parity/part-studio-interface-registry.json` | interfaceId/name/targetDto/variant/evidenceStatus/migration/acceptance/contractHash |
| `docs/parity/CAPABILITY-LEDGER.md` | `full=0` 与状态口径（经 P-12 引用） |
| `docs/parity/KERNEL-BOUNDARIES.md` | Modeler+Polyhedra 边界；Thicken blocked-license；DeleteFaces blocked-kernel；外部螺纹独立能力 |
| `docs/architecture/AIRR-TEMPLATE.md` | 完整 AIRR 开工门禁 |
| `docs/architecture/AIRR-EXTRUDE-VERTICAL-SLICE-2026-12-11.md` | Extrude detailed AIRR/Tool Spec |
| `docs/superpowers/specs/2026-12-11-airr-extrude-review.md` | Extrude 独立评审（Conditional/4 blocking） |
| `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md` | X-001/X-002、版本域、R2 |
| `docs/superpowers/specs/2026-12-11-p02-n-kernel-plan.md` | N-C1..N-C5、N-101..N-136、License/Disposition |
| `docs/superpowers/specs/2026-12-11-p04-b-evaluator-plan.md` | B-C1/B-C1a/B-C8、evaluator/undo |
| `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md` | E0–E4、证据门、full=0 |
| `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md` | 逐特征 AIRR 程序/template |
| `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md` | B/N/C 细任务与证据级 |
| `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md` | WBS 附录 A/B：B-C2/B-C3、B-101..B-149 |
| `docs/superpowers/specs/2026-12-11-master-plan.md` | P0–P6、G0–G8、开工就绪 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 版本/冻结口径（经 P-01/P-02 引用） |
| `docs/architecture/EXCEPTIONS.md` | 例外登记口径（本文未新增例外） |

---

**文档结束。**
