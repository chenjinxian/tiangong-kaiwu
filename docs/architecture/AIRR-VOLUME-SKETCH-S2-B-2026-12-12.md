# AIRR 卷 — 草图 S2-B（Sketch S2-B，12 项）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed（2026-12-12）。**
>
> 本卷是草图 S2-B 的逐 interface AIRR/Tool Spec 卷，按
> `docs/architecture/AIRR-TEMPLATE.md` 的卷级字段与 P-13 的逐 interface
> 字段组织。**它不是批准、不是实现、不是证据、不是接口冻结、不是产品
> 启用、不是 Gate/Stage/release 变化，也不代表与 Onshape 已对齐。**
> 按任务口径，Owner 2026-12-12 第二轮已批准本卷文档/方向（不覆盖逐项
> AIRR 正式批准）；本卷不据此宣称任何项已实现或已验证。本卷所有条目均为
> **post-first-slice**。
>
> **日期**：2026-12-12。
>
> **Owner**：Owner 文档/方向批准（2026-12-12 第二轮）；无正式签字栏；
> 逐项 AIRR 批准与 CCB/ARB 仍开放。
>
> **关联任务/输入（只读）**：
> - `docs/architecture/AIRR-TEMPLATE.md`
> - `docs/architecture/AIRR-CATALOG-SKETCH-2026-12-12.md`
> - `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与
>   `docs/parity/c0-capability-traceability-matrix.json`
> - `docs/parity/part-studio-interface-registry.json`（只读）
> - `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`
> - `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`
> - `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
> - `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`
> - `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`
> - `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（WBS 附录 A/B）
> - `docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`（首切片边界，只读）
>
> **计数（本文件头部口径）**：
> - S2 registry 行：**26**；其中 `Sketch/rectangle` 1 行为首切片跨 family 追加，
>   由 AIRR-Sketch 详细草案覆盖；其余 **25** 行为 catalog-only。
> - S2-A（另一卷，不在本文件）：按任务给定 **13** 项；按 registry 顺序
>   推定覆盖 `Sketch/ellipse` 至 `Sketch/offset`（以 S2-A 实际卷为准）。
> - 本卷 S2-B：**12** 项（`Sketch/slot` 至 `Sketch/wrap`）。
> - 合计：**13 + 12 = 25** catalog-only；加 `Sketch/rectangle` 共 **26** S2。
> - 任务书列举了 11 项（`Sketch/sketch_fillet` 至 `Sketch/wrap`），并声明
>   范围是 12 项。经 C-C0/registry 只读核对，S2 catalog-only 列表中未被
>   该 11 项与 S2-A 13 项覆盖的项是 **`Sketch/slot`（S2-15）**；本卷将其
>   纳入为第 12 项。**若 S2-A 实际边界与本头部推定不同，以 C-C0/registry
>   与 S2-A 卷为准；本卷不重复计入任何 interface。**
> - 本卷 `NO-FINE-TASK`：**4 个 interface 的后端专项**（`Sketch/slot`、
>   `Sketch/mirror`、`Sketch/transform`、`Sketch/insert_dwg_or_dxf`），原因
>   见 §3.1 与各行；均登记 OD-22/OD-23。
> - 本卷首切片条目：**0**；F1 实体特征条目：**0**；已实现/已支持/已验证
>   条目：**0**；已分配 evidenceId：**0**。
>
> **与 S2-A 的边界**：
> - 按 registry 顺序推定，S2-A 覆盖 S2-02..S2-14：ellipse、elliptical-arc、
>   conic、polygon、bezier、text、midpoint-line、spline_control_point、
>   construction、trim、extend、sketch-split、offset，共 13 项；以 S2-A
>   实际卷为准。
> - 本卷覆盖 S2-15..S2-26：slot、sketch_fillet、sketch_chamfer、mirror、
>   pattern_linear、pattern_circular、transform、use、intersection、
>   insert_dwg_or_dxf、insert_image、wrap，共 12 项。
> - `Sketch/rectangle`（S2-01）为首切片 cross-family 追加，不属 S2-A/S2-B，
>   由 `AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` 覆盖。
> - 本卷不修改、不覆盖、不合并 S2-A 的任何条目；S2-A 的缺口与开放决策
>   由 S2-A 自行登记。
>
> **Gate 基线（不变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、能力账本 `full=0`、无 release**；W0 reviewed=5 /
> accepted=0；v1 仍是产品默认写路径；shared 1.92 的 CCB 记录与
> `INTERFACE-FREEZE-MATRIX` 存在状态冲突，本卷**保守视为未冻结**，
> 不依赖任何“已冻结/已签”结论。
>
> **本次只写文档**：未修改产品代码/测试/配置/冻结记录；未运行测试/构建/
> 真栈/发布命令；未 commit/push/publish。

---

## 0. 阅读方法、计数与字段口径

### 0.1 只读计数核对

| 项 | 数值 | 口径 |
|---|---:|---|
| registry family=S2 | 26 | `part-studio-interface-registry.json` |
| C-C0 family=S2 | 26 | `C0-CAPABILITY-TRACEABILITY-MATRIX.md` |
| registry/C0 双向差集 | 0 / 0 | 只读核对；不新增/不删行 |
| S2 `detailed: AIRR-SKETCH` | 1 | `Sketch/rectangle`（首切片，不是本卷） |
| S2 `catalog-only` | 25 | 26 − rectangle |
| S2-A | 13 | 另一卷；本文件不复述其内容 |
| S2-B（本卷） | **12** | slot 至 wrap |
| 13 + 12 | **25** | 等于 catalog-only |
| 本卷 `NO-FINE-TASK` | **4** | 后端专项无 WBS 细任务，见 §3.1 |
| 本卷 F1 行 | 0 | S2 草图扩展不是 F1 实体特征 |
| 本卷首切片行 | 0 | 全部 post-first-slice |
| 本卷已执行证据 | 0 | 所有 E0–E3 均为目标等级，当前 none |

> 计数结论：S2 共 **26 = 1（rectangle）+ 13（S2-A）+ 12（S2-B）**；
> catalog-only 共 **25 = 13 + 12**。任务书的 11 项枚举漏掉了
> `Sketch/slot`；本卷按 C-C0/registry 补齐，不新增任何 interfaceId。

### 0.1.1 S2-B 索引（12 项）

| # | S2 序号 | interfaceId | name | registry evidenceStatus | targetDto | variant | NO-FINE-TASK |
|---:|---|---|---|---|---|---|---|
| 1 | S2-15 | `Sketch/slot` | 槽 (Slot) | `needs-review`（NR-004） | `SketchSlotTarget` | — | **是（后端）** |
| 2 | S2-16 | `Sketch/sketch_fillet` | 草图圆角 | `doc-implied` | `SketchFilletTarget` | — | 否 |
| 3 | S2-17 | `Sketch/sketch_chamfer` | 草图倒角 | `doc-implied` | `SketchChamferTarget` | — | 否 |
| 4 | S2-18 | `Sketch/mirror` | 草图镜像 | `doc-explicit` | `SketchMirrorTarget` | — | **是（后端）** |
| 5 | S2-19 | `Sketch/pattern_linear` | 线性草图阵列 | `doc-explicit` | `SketchLinearPatternTarget` | `linear` | 否 |
| 6 | S2-20 | `Sketch/pattern_circular` | 圆周草图阵列 | `doc-explicit` | `SketchCircularPatternTarget` | `circular` | 否 |
| 7 | S2-21 | `Sketch/transform` | 变换草图 | `doc-explicit` | `SketchTransformTarget` | — | **是（后端）** |
| 8 | S2-22 | `Sketch/use` | Use | `doc-explicit` | `UseTarget` | `edge; silhouette` | 否 |
| 9 | S2-23 | `Sketch/intersection` | 交线 | `doc-explicit` | `IntersectionTarget` | — | 否 |
| 10 | S2-24 | `Sketch/insert_dwg_or_dxf` | 插入 DXF/DWG | `doc-explicit` | `InsertDxfTarget` | — | **是（后端）** |
| 11 | S2-25 | `Sketch/insert_image` | 插入图片 | `needs-review`（NR-005/NR-010） | `InsertImageTarget` | — | 否 |
| 12 | S2-26 | `Sketch/wrap` | 包覆 | `doc-explicit` | `SketchWrapTarget` / `WrapTarget` | `sketchWrap; deboss; emboss` | 否 |

> 索引只用于阅读与计数；`evidenceStatus` 是 registry 文档证据状态，不是
> E0–E3；`targetDto` 是 registry 目标字段名，不是已冻结 wire DTO；
> `NO-FINE-TASK` 只指后端专项任务未在 WBS/P-15 定义，不是“无需工作”。

### 0.2 字段口径（每行统一）

| 字段 | 口径 |
|---|---|
| `状态/范围` | 该 interface 的拟议范围、post-first-slice 边界、明确不做项；不是实现状态。 |
| `参考/验收` | Onshape Help 条款与 registry 的 normal/boundary/failure 摘要；不是 live 验证结果。 |
| `参数/DTO` | registry 的 `targetDto` 与 `fieldMetadata`；不是最终 wire DTO，也不是已冻结 schema。 |
| `任务映射` | 只使用 WBS/P-15 已定义任务 ID；缺专项任务时标 `NO-FINE-TASK`，不自造 ID。 |
| `契约` | C-C1/C-C1a、C-004、C-003b/c/d/e、C-003c 等已定义任务；不是已冻结接口。 |
| `kernel` | C-C0 的 kernel 列；按 OD-24 解释，N-C4 不等于草图 2D 使用 ACIS。 |
| `backend` | B-C5 下的 B-140..B-144、B-142a、B-122；私有 modeling-server 只按接口消费。 |
| `UI` | C-C3 下的 C-030..C-035；不新增第二套工具族；toolId 未核定即写 TBD。 |
| `solver` | N-C6/NS-001/002/003/004/007；候选后端未选型。 |
| `身份/历史/ports` | registry `paramsVersion`/`definitionVersion`/`ports` 事实；不得编造 ID 或端口。 |
| `事务/undo` | 标准 `EditTxn`/`BriefcaseTxns`/CommandJournal；一次用户动作一个用户可见 undo。 |
| `权限/审计` | 认证、写租约、ACL、版本门、CommandJournal、actor 归因；读路径零写。 |
| `测试证据 E0–E3` | P-12 目标等级；当前全部 none；E4 本期不要求；无 evidenceId。 |
| `AI/HITL` | 本卷不启用 AI 写工具；未来必须复用同一管道，破坏性/批量操作走 HITL。 |
| `许可` | shared/iTwin MIT；ACIS 仅 Modeler+Polyhedra；求解器/文件/图像依赖另行核查。 |
| `版本/default off` | `interfaceVersion` 1.92.0、包 semver 1.0.0 不动；default off；无 release。 |
| `回滚` | 保持/恢复 gate off；无迁移/回填；旧文档 fail-closed；native 配对回滚。 |
| `开放决策` | 引用已登记的 OD-01..OD-28、AP-01..AP-13、NR-004/005/010；行内问题不另造全局 ID。 |

### 0.3 证据规则（P-12）

- **E0**：单元/纯函数/契约解析器；**E1**：契约/组件/StandaloneDb；
  **E2**：真栈隔离（真实服务/iModel/IPC/native）；**E3**：真实 UI/Agent
  端到端；**E4**：工业/发布，本期不要求。
- **E1 StandaloneDb 不是真栈**，不能替代 E2/E3；jsdom/mock 不是 E2/E3。
- `supported` 必须附不可伪造的 E2/E3 证据；缺 E2/E3 最高只能
  `partial`/`draft`/`gated`。本卷所有行当前 **none**，不宣称任何
  `supported`/`full`/已实现/已验证。
- E2/E3 由 Q1 或独立 runner 在隔离栈执行并签收；实现 Owner 不能自证。
- 本卷**不预分配 evidenceId**；最终由 Q1 按 P-12 §2.2 分配。红测试必须
  登记 ID 与日志/trace，不得静默跳过。
- E2 必须包含**旧库 fixture** 的 fail-closed/兼容回归；不得只在文档中声明。
- registry 的 `doc-explicit`/`doc-implied`/`needs-review` 不是 E0–E3，
  只是文档证据状态。

### 0.4 S2 / S2-A / S2-B / F1 边界

| 类别 | 范围 | 数量 | 说明 |
|---|---|---:|---|
| S2 首切片追加 | `Sketch/rectangle` | 1 | 首切片角点矩形；由 AIRR-Sketch 覆盖；不是本卷 |
| S2-A | S2-02..S2-14（推定；以 S2-A 卷为准） | 13 | 另一卷；本文件不覆盖 |
| S2-B（本卷） | S2-15..S2-26（slot..wrap） | 12 | 全部 catalog-only、post-first-slice |
| S2 合计 | — | 26 | 1 + 13 + 12 |
| F1 实体特征 | extrude/revolve/sweep/loft/fillet/shell 等 | 33 | 独立 family；**不得混入本卷** |

> `Sketch/wrap` 的 registry 页面合并 `sketchWrap`/`deboss`/`emboss`
> variant；`§3.10` 的 Part Studio Wrap 目标不重复计数，也不把该行变成 F1。
> 本卷所有条目都是 **S2 草图扩展**，不是 F1 实体特征。

### 0.5 不编造 ID

- 12 个 `interfaceId` 全部来自 registry，未新增、未改名、未编造页面 ID。
- 任务 ID 只用 WBS 附录 B/P-15 已定义的 `C-004`、`C-003b/c/d/e`、
  `C-030..C-035`、`B-140..B-144`、`B-142a`、`B-122`、`NS-001/002/003/004/007`、
  `N-C3/N-C4/N-C6` 等。
- 本卷不新增 RPC 方法、`toolId`、错误码、端口、identity、evidenceId 或
  `RegionId`；凡未核定处写 TBD/未决，不据 interfaceId 推导实现身份。
- 本卷不把 registry `interfaceId` 当作 RPC 方法或 `toolId`。
- 节号 `2.1`/`S2B-01` 等只是本文件的阅读序号，不是 interfaceId、任务 ID、
  toolId 或 evidenceId。

---

## 1. 卷级基线、复用与跨仓影响

### 1.1 不变量

1. **v1 产品默认路径逐字不变**：`getSketch`/`listSketches`、
   `insertSketch`/`updateSketch`/`deleteSketch` FeatureOp 不改语义。
2. **v2/default-off 边界不变**：既有 v2 草图契约、1.92 sketch owner/ports、
   R2、web 诊断入口均 default off；本卷不翻转任何开关。
3. **单一写管道**：参数化草图写走既有 FeatureOp；不新增第二套草图写 API，
   不绕过工具生命周期、事务、ACL、审计。
4. **单一事实源**：BIS/iModel + `params` 是设计事实；求解坐标/区域/几何是
   派生输出；不写第二份 native geometry stream。
5. **单一 undo 权威**：一次用户动作 = 一个用户可见 undo；不建第二套
   undo/选择/工具族。
6. **全部 post-first-slice**：本卷 12 项均不是首切片、不在首切片验收内、
   不在 Extrude/特征消费的首切片验收内。

### 1.2 版本与冻结口径

- `LubanFeatureRpcInterface.interfaceVersion` 工作树为 **1.92.0**；包 semver
  仍 `1.0.0`（未对齐）；本卷**不 bump、不新增 RPC 方法、不改冻结/bundle**。
- shared 1.92：`CONTRACT-CHANGE-BOARD` 与 `INTERFACE-FREEZE-MATRIX` 存在
  状态冲突；本卷保守按**未冻结**处理，不把任何 1.89/1.90/1.91/1.92 条目
  当作本卷开工依据。
- 若实现需要新增 shared 字段/错误码/schema，必须先走 ADR/CCB，按
  additive + 版本 bump + 双端配对处理；本卷不预判其必要性。
- registry 所有 S2-B 行均为 `paramsVersion: 0`、`definitionVersion: 0`、
  `ports: []`；本卷不推进任何行的版本或能力状态。

### 1.3 卷级复用矩阵（AIRR 模板 §3）

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建/新建理由 | 许可证 |
|---|---|---|---|---|---|
| 草图设计/编辑 DTO | `sketch-ir.ts`、`LubanFeatureRpcInterface.ts` 的既有 v1/v2 类型 | 部分；S2-B 字段未 freeze | **复用；缺字段先 CCB/ADR** | 不新建第二套 DTO；不许读时合成 | MIT（shared 声明） |
| 草图写事务 | v1 `insertSketch`/`updateSketch`/`deleteSketch` FeatureOp；v2 `applySketchEdit` default-off | v1 产品默认；v2 仅 shadow | **复用 v1；v2 仅 Track B 批准后** | 不新增第二写 API；不绕过 EditTxn | MIT/自有 |
| 草图画布/工具 | 既有 `Sketch.*` toolId 族、`SketchDialog`、选择/预览 | 部分；S2-B 工具未逐一核定 | **复用/扩展；toolId TBD** | 不新建第二工具族；不新造 toolId | MIT |
| 求解 | `SolverNeutralSketchIR`、N-C6/NS 接口 | 接口规划；SolverCore 2D 未接线 | **复用接口 + 新建 SolverCore（规划）** | 上层只依赖 solver-neutral；需 ADR/X-006 | 见 §1.5 |
| 2D 编辑几何 | 既有曲线/变换/分类纯函数 | 部分；S2-B 算法未证实 | **复用；缺算法按 C-004/B-144** | 不新建第二套曲线库 | MIT（shared） |
| 外部引用 | `TopologyRef`、N-103/N-124、B-143 | 规划；未冻结 | **复用/扩展（B-143）** | 不新建第二套引用身份 | 自有/授权范围内 |
| Wrap/HLC | N-C3、N-123 HLC | 规划；许可受限 | **复用/扩展；许可门 fail-closed** | 不新增未授权 ACIS 路径 | LICENSE-GAP/blocked-license 方向 |
| 文件导入（DXF/DWG） | 现有文档/存储/导入管道（未核定专用解析器） | 未知 | **待定；不得假设已有** | 解析器/格式/许可需单独决策 | 待 Legal/许可核查 |
| 图片底图 | 现有文档/对象存储（未核定专用 image 模块） | 未知 | **待定；不得假设已有** | 格式/角点 ID 受 NR-005/NR-010 约束 | 待核查 |
| 渲染/预览 | iTwin WebGL、viewer 装饰件 | 可用底座 | **复用** | 不做第二渲染管线/DanQing | MIT/上游 |
| 历史/ports | `history-sketch-owner-v192`、`history-ports`、`history-tree-read` | default-off | **可选 shadow；不接产品树** | 不建第二棵树 | MIT |
| Onshape Help | 公开文档/registry | 规格 | **只作规格/对照** | 不复制代码/素材 | 公开文档合规 |

**规则**：优先复用；新建仅限已识别的 SolverCore 2D 缺口与许可受控的
Wrap/HLC 路径；参考实现是规格，不是素材。凡“待定”项必须先完成选型、
许可与跨仓影响评审，不得在实现时默认已有依赖。

### 1.4 卷级跨仓影响（AIRR 模板 §4）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | C-030..C-035 工具/表单/选择/预览；不新增第二棵树/store | 无 | 无 | 目标 E0/E3；真栈 UI | 不发布 |
| shared | C-004/C-003b/c/d/e；可能需 additive 字段，未决 | 无 | 无 | 目标 E0/E1 契约/冻结校验 | 不发布 |
| viewer | iTwin WebGL/装饰件/预览 | 无 | 无 | 构建/显示回归 | 不发布 |
| editor | 标准工具/IPC/事务；不新增直改写路径 | 无 | 无 | 构建顺序/API surface | 不发布 |
| itwinjs-core | 预期无改动；若改须登记 `ITWINJS_CORE_MODIFICATIONS.md` | 无 | 无 | 对应包构建 | 不发布 |
| imodel-native | SolverCore 2D（规划）；N-103/N-124；N-123 HLC（许可受限） | 无 | `ConstraintSolver.h`/`SketchSolver.h` 规划；版本/能力握手 | 目标 E1+E2；真实 addon | 不发布 |
| modeling-server | B-C5：B-140..B-144、B-142a、B-122；复用 v1；v2 default-off | 无新增迁移 | native adapter（规划） | 目标 E1/E2 | 不发布 |
| webhook-agent | 不适用 | 无 | 无 | — | — |
| Hub | changeset/checkpoint/storage/ACL；DXF/图片文件存储待定 | 无 | 无 | 目标 E1/E2；隔离环境 | 不发布 |
| DanQing | 不适用 | 无 | 无 | — | — |

- **版本兼容矩阵**：本卷不改 `interfaceVersion 1.92.0`、不改包 semver、
  不新增 RPC；1.91/1.92 兼容语义不因本卷改变；旧文档 fail-closed。
- **配对 PR**：无。若后续 shared 变更，必须 shared → backend → web 同批次，
  先过 CCB/ARB；native 变更按 X-002/X-008 配对。
- **发布顺序**：本卷不发布；任何发布须另立 release 决策（X-008/X-009），
  不在本文授权范围。

### 1.5 性能、渲染与文件依赖（卷级）

- **性能预算未校准**：P-16 的基准机/预算尚未测量；本卷不写数值门槛，
  只登记目标：编辑预览与提交可交互、批量实例预览受 UI 限制、DXF/图片
  导入有大小/数量上限、Wrap 在圆柱/圆锥上可预览并 fail-closed。
- **渲染**：只走 iTwin WebGL/viewer 装饰件；不做离线/DanQing/第二渲染管线。
- **文件/图片**：DXF/DWG 解析器与图片格式/编解码依赖未选定，许可证与
  格式支持必须单独核查；NR-005 未决前不得冻结图片格式。不得引入未经
  合法授权的代码或资料。
- **许可姿态**：SolveSpace/libslvs（GPL）仅纯云 SaaS 姿态；PlaneGCS（LGPL）
  候选；N-123 HLC 为 LICENSE-GAP/blocked-license 方向；ACIS 仅
  Modeler + Polyhedra。发布/on-prem 前必须 Legal 复核（AP-09）。

### 1.6 卷级事务、权限与回滚公共规则

1. **事务**：所有写操作走标准 `EditTxn`/`BriefcaseTxns`/CommandJournal；
   一次用户动作/一个 accept/cancel 恰好一个用户可见 undo；preview 零持久写；
   失败/取消零写；不建第二套 undo。
2. **权限**：认证上下文、写租约、ACL、文档版本门、格式门、CommandJournal
   authority；缺一即稳定拒收；actor 由服务端派生；AI 与人工同权。
3. **审计**：每次写追加 CommandJournal；receipt 可追溯；不伪造 revision/
   journalSeq/base；读路径零写、零 rebuild、零 ID 分配、零 cache 持久写。
4. **卷级回滚**：保持/恢复所有相关 gate 为 off；无迁移/回填；旧文档 fail-closed；
   native 与 backend 配对回滚，保留上一版产物/握手；不删除证据/旧 fixture；
   无 release，恢复默认 off 即回到基线。
5. **卷级 AI/HITL**：本卷不启用 AI 写工具；未来 AI 只能复用现有 toolId/FeatureOp/
   事务/审计边界；批量/破坏性操作必须预览→确认→提交；AI 不得铸造持久 ID。

---

## 2. 逐 interface AIRR（12 项）

> 每节均按 §0.2 的 18 个字段组织；所有条目的共同状态是：
> **S2 草图扩展、catalog-only、post-first-slice、Draft/Proposed、未实现、
> 未验证、无证据、不是 F1**。共同默认是：**default off、无新 RPC、
> `interfaceVersion 1.92.0` 不动、无 release**。以下不再逐节重复这些
> 共同默认的全部文字，但每节仍给出“版本/default off”和“回滚”字段。

### 2.1 S2B-01 `Sketch/slot` — 槽 (Slot)

- **状态/范围**：S2-15；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `needs-review`，NR-004。范围：围绕选中草图曲线（线/弧/样条/链/闭合轮廓）
  生成槽，宽度尺寸控制槽宽，多曲线可共享/链接尺寸；链选。明确不做：
  首切片、F1 Part Studio Slot 特征、未决的 linkDimensions 语义、无
  live 证据的数值上限冻结。
- **参考/验收**：Onshape §3.7.5；registry normal：线/弧/样条/闭合轮廓、
  链选、多曲线共享尺寸；boundary：槽宽 >0、链必须连续、规格无数值上限
  （live 验证待做）、尺寸是否链接存在文档冲突（NR-004，不得据文档猜测）；
  failure：曲线无效、槽宽 ≤0、链不连续。上述均为规格/验收摘要，不是
  live 结果。
- **参数/DTO**：`SketchSlotTarget`；registry `fieldMetadata`：`curves`
  （selection, array, min 1）、`width`（keyboard, quantity, length）、
  `linkDimensions`（toggle, boolean）、`chainSelection`（toggle, boolean）。
  `paramsVersion: 0`、`definitionVersion: 0`；默认值/单位/公差未冻结；
  这是 registry 目标字段，不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-140/B-141（通用
  IR/求解消费）与 B-142（宽度尺寸）；**NO-FINE-TASK：后端专项未定义**——
  WBS B-144 括号未点名 slot，C-031 只覆盖 UI；登记 OD-22/OD-23，不得
  自造后端任务 ID。UI C-031。solver NS-001/002/003/004/007。
- **契约**：C-C1/C-C1a；C-004 草图 IR；C-003b/c/d/e（身份/端口/历史/
  manifest）；若槽轮廓被下游消费，区域端口归 C-003c/B-142a。不新增 RPC；
  v1 写路径复用既有 FeatureOp；v2 仅 default-off；shared 1.92 保守视为
  未冻结。
- **kernel**：C-C0 kernel 列为 N-C4；按 OD-24，N-C4 是下游曲线/查询/
  几何消费映射，**不等于草图 2D 使用 ACIS**；2D 求解走 N-C6/NS。槽的
  2D 编辑不直接调用 ACIS；若未来消费轮廓走特征 AIRR，不在本行。
- **backend**：B-C5；B-140（IR 序列化）、B-141（SolverCore 2D 集成）、
  B-142（宽度尺寸/DOF 诊断）；B-142a 仅在闭合槽轮廓被消费时适用。
  **B-144 未点名 slot → 后端专项 NO-FINE-TASK（OD-22）**；通用
  B-140/B-141 不是 slot 专项验收。私有 modeling-server 只按接口消费，
  公共仓不写私有源码/路径。
- **UI**：C-C3 → C-031；复用既有 `Sketch.*` 工具族/选择/预览；toolId
  未在本卷核定（TBD），**不得据 interfaceId 编造 `Sketch.Slot` 之类
  toolId**；链选高亮、宽度预览、失败提示；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；候选后端未选（NS-003
  SolveSpace/libslvs vs NS-004 PlaneGCS）；宽度作为尺寸约束；链连续性/
  退化/自交需诊断；`underConstrained` 输出默认不可消费；求解失败
  fail-closed，不返回 last-healthy。NR-004 未决前不冻结链接尺寸语义。
- **身份/历史/ports**：registry `ports: []`；`paramsVersion: 0`；无
  `sketchId`/entity/vertex/constraint/RegionId 的新身份设计；无 history
  row/ports；无读时合成。若实现需要身份/端口，必须先走 C-003b/c/d/e
  与 ARB；本卷不编造 ID。链接尺寸的 dimension identity 未决（NR-004）。
- **事务/undo**：一次槽创建/编辑 = 一个标准 `EditTxn`/用户可见 undo；
  preview 零持久写；失败/取消零写；不新增第二 undo 权威；多曲线/链式
  创建仍按一个用户动作分组；保存/重开/冷重建一致。
- **权限/审计**：认证上下文 + 写租约 + ACL + 文档版本/格式门 +
  CommandJournal；actor 服务端派生；每次写追加审计；读路径零写；
  不使用服务账号直通用户路径；错误日志只保留稳定码/关联 id/脱敏上下文。
- **测试证据 E0–E3**：目标 E0（DTO/IR 校验、width>0、链连续、NR-004
  负例）、E1（契约/StandaloneDb）、E2（真栈：线/弧/样条/闭合轮廓、
  链选、共享宽度、undo/重开/冷重建、失败零写）、E3（C-031 真实 UI）。
  当前 **none**；未分配 evidenceId；E2/E3 须 Q1/独立 runner 签收。
  NR-004 未决前 E0/E1 语义不得冻结。
- **AI/HITL**：本卷不启用 AI 写工具；未来 AI 只能复用同一 toolId/
  FeatureOp/事务/审计；批量链式/多曲线槽创建属批量写，必须预览→确认→
  提交 + 审计；AI 不得铸造 ID，不得绕过 HITL。
- **许可**：shared/iTwin MIT；2D 编辑不直接走 ACIS；求解器过渡后端
  GPL/LGPL 姿态见 §1.5；无新增许可对象；发布前 Legal 复核。
- **版本/default off**：`interfaceVersion 1.92.0`、包 semver 1.0.0 不动；
  registry `paramsVersion: 0`；default off；无新 RPC；无产品暴露；
  无 release；不宣称 supported。
- **回滚**：保持/恢复相关 gate 为 off；无迁移/回填；旧文档 fail-closed；
  会话内用 undo/删除回退；native/backend 配对回滚；不删除证据。
- **开放决策**：OD-21（开工前完整 AIRR）、OD-22/OD-23（后端/UI 任务
  缺口）、OD-24（kernel 列语义）、OD-26（needs-review 语义）、
  OD-27（证据 crosswalk）；NR-004（linkDimensions 冲突）；行内：
  槽宽单位/公差、链选与闭合轮廓、共享尺寸是约束还是值、单次操作
  还是多步、预览/提交边界、UI 工具归属（C-031）。

### 2.2 S2B-02 `Sketch/sketch_fillet` — 草图圆角 (Sketch Fillet)

- **状态/范围**：S2-16；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-implied`。范围：两条草图曲线间创建指定半径圆角，留下虚拟尖点
  与半径尺寸（Shift+f）。明确不做：首切片、F1 Fillet/Chamfer 实体特征、
  未冻结的默认半径/上限、无 live 证据的字段语义。
- **参考/验收**：Onshape §3.7 表（无独立详细条款）；registry normal：
  两条草图曲线间指定半径圆角 + 虚拟尖点 + 半径尺寸；boundary：radius >0、
  规格无数值上限（live 验证待做）；failure：引用不是可圆角的点/曲线或
  radius ≤0，必须 fail-closed。
- **参数/DTO**：`SketchFilletTarget`；`entities`（selection, array, min 1）、
  `radius`（keyboard, quantity, length）；`paramsVersion: 0`、
  `definitionVersion: 0`；默认半径/上限未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-144（明确点名）
  + B-140/B-141 + B-142（半径尺寸）；UI C-035（明确点名）；solver NS。
  **无 NO-FINE-TASK**：WBS B-144 与 C-035 均点名 sketch fillet。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；若圆角轮廓被下游消费，
  C-003c/B-142a。不新增 RPC；复用既有草图写管道；v2 default-off；
  shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不是 2D 草图走 ACIS；2D 圆角
  几何为草图编辑，求解走 N-C6/NS；若未来作为实体特征，另立 F1 AIRR，
  不在本行。
- **backend**：B-C5；B-144（明确点名）、B-140（IR）、B-141（求解集成）、
  B-142（半径尺寸/DOF 诊断）；B-142a 仅在被消费时。私有 modeling-server
  只按接口消费；公共仓不写私有源码/路径。
- **UI**：C-C3 → C-035；复用既有 `Sketch.*` 工具/选择/预览；toolId
  未核定（TBD），不得编造；选择点/两曲线、半径输入、虚拟尖点/半径尺寸
  预览；失败提示；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；半径尺寸驱动求解；相切/
  端点条件；退化/奇异/over-constrained 诊断；失败 fail-closed；候选
  2D 后端未选；确定性 seed/容差。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；新圆角
  弧/顶点/虚拟尖点的身份未定义；半径尺寸 identity 未定义；无 history
  row/ports；不得读时合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次圆角创建 = 一个 `EditTxn`/用户可见 undo；预览
  零写；失败/取消零写；几何 + 半径尺寸是否同 undo 分组需行内决策；
  不建第二 undo。
- **权限/审计**：认证/写租约/ACL/版本门/CommandJournal；actor 服务端；
  写审计；读路径零写；错误脱敏；AI 与人工同权。
- **测试证据 E0–E3**：目标 E0（entities/radius 校验、radius>0、可圆角
  判定、doc-implied 负例）、E1（契约/StandaloneDb）、E2（真栈：两曲线
  圆角、虚拟尖点、半径尺寸、undo/重开/冷重建、失败零写）、E3（C-035
  真实 UI）。当前 **none**；无 evidenceId；doc-implied 需 live 证据。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；圆角修改拓扑，
  属破坏性编辑，AI 必须预览→确认→提交 + 审计；不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 编辑不直接走 ACIS；求解器姿态见
  §1.5；无新增许可对象；发布前 Legal 复核。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无产品暴露；无 release；不宣称 supported。
- **回滚**：gate off；无迁移/回填；旧文档 fail-closed；undo/删除；
  native/backend 配对；无 release。
- **开放决策**：OD-21、OD-26（doc-implied/live 证据）、OD-24、
  OD-27；行内：默认半径/最大值、虚拟尖点是否持久、半径尺寸驱动/
  从动、可圆角曲线类型、点/两曲线选择、与 B-142 的尺寸归属。

### 2.3 S2B-03 `Sketch/sketch_chamfer` — 草图倒角 (Sketch Chamfer)

- **状态/范围**：S2-17；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-implied`。范围：对顶点/两边缘创建倒角，默认 45°，两个距离字段
  可编辑。明确不做：首切片、F1 Chamfer 实体特征、未冻结的默认/上限、
  无 live 证据的字段语义。
- **参考/验收**：Onshape §3.7 表（无独立详细条款）；registry normal：
  顶点/两边缘倒角、默认 45°、两个距离字段可编辑；boundary：两个距离
  字段、规格无数值上限（live 验证待做）；failure：顶点/边缘无效或距离
  缺失，必须 fail-closed。
- **参数/DTO**：`SketchChamferTarget`；`entities`（selection, array,
  min 1）、`distance1`（quantity, length）、`distance2`（quantity,
  length）、`angle`（quantity, angle, default 45）；`paramsVersion: 0`、
  `definitionVersion: 0`；默认/上限未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-144（明确点名）
  + B-140/B-141 + B-142（距离/角度尺寸）；UI C-035（明确点名）；solver
  NS。**无 NO-FINE-TASK**：B-144/C-035 均点名 chamfer。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c/B-142a 仅在被
  消费时。不新增 RPC；复用既有写管道；v2 default-off；shared 1.92
  保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不等于 2D 草图走 ACIS；2D 倒角
  编辑 + N-C6/NS 求解；实体 Chamfer 不在本行。
- **backend**：B-C5；B-144（明确点名）、B-140、B-141、B-142；B-142a
  仅在被消费时。私有 modeling-server 只按接口消费；公共仓不写私有路径。
- **UI**：C-C3 → C-035；复用既有工具/选择/预览；toolId 未核定（TBD）；
  顶点/两边缘选择、两个距离/角度字段、默认 45° 显示；失败提示；不新增
  第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；距离/角度尺寸驱动求解；
  退化/过约束/奇异诊断；失败 fail-closed；候选后端未选；确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；倒角
  新边/顶点 identity、两个距离尺寸 identity 未定义；无 history/ports；
  不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次倒角 = 一个 `EditTxn`/用户可见 undo；preview 零写；
  失败/取消零写；几何 + 尺寸分组未决；不建第二 undo。
- **权限/审计**：同 §1.6；写审计、读零写、actor 服务端、错误脱敏。
- **测试证据 E0–E3**：目标 E0（entities/distance1/distance2/angle 校验、
  distance 缺失/非法负例、默认 45°）、E1、E2（真栈：顶点/两边缘倒角、
  两距离编辑、undo/重开/冷重建）、E3（C-035）。当前 **none**；无
  evidenceId；doc-implied 需 live 证据。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；倒角拓扑修改属
  破坏性编辑，HITL 预览/确认/审计；不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 不直接 ACIS；求解器见 §1.5；无新增
  许可对象；发布前 Legal 复核。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除；native/
  backend 配对；无 release。
- **开放决策**：OD-21、OD-26、OD-24、OD-27；行内：两个距离 vs 角度
  的驱动关系（默认 45° 是否等同 distance1=distance2）、距离缺失/零值、
  默认/上限、虚拟尖点、尺寸 identity、C-035 表单。

### 2.4 S2B-04 `Sketch/mirror` — 草图镜像 (Sketch Mirror)

- **状态/范围**：S2-18；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`。范围：关于草图线、平面、零件面或边镜像草图实体；
  支持先选实体后点工具，或先点工具再选。明确不做：首切片、F1 Mirror
  实体特征、未冻结的镜像实体身份/约束复制语义。
- **参考/验收**：Onshape §3.7.6；registry normal：线/平面/面/边作轴、
  预选/后选两种流程；boundary：轴必须是草图线/平面/零件面/边之一；
  failure：轴无效、实体无效。
- **参数/DTO**：`SketchMirrorTarget`；`entities`（selection, array,
  min 1）、`axis`（selection, reference）；`paramsVersion: 0`、
  `definitionVersion: 0`；默认/轴类型细节未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-140/B-141
  （通用编辑/求解消费）与 C-003b（若轴为外部面/边）；**NO-FINE-TASK：
  后端专项未定义**——WBS B-144 未点名 mirror，B-143 也未点名 mirror；
  登记 OD-22/OD-23，不得自造后端任务 ID。UI C-032（明确点名 mirror）；
  solver NS。
- **契约**：C-C1/C-C1a；C-004；C-003b（外部轴 TopologyRef，若需要）；
  C-003b/c/d/e；C-003c 若镜像结果被消费。不新增 RPC；v1 写路径复用
  既有 FeatureOp；v2 default-off；shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不是 2D 草图走 ACIS；2D 镜像
  变换 + N-C6/NS 求解；若轴为零件面/边，外部引用精确几何依赖
  N-103/N-124，但该依赖在本行的任务归属未定（OD-22），不得默认接线。
- **backend**：B-C5；B-140（IR）、B-141（求解集成）；**B-144 未点名
  mirror → 后端专项 NO-FINE-TASK**；若外部轴需要 B-143，是否归属需
  OD-22/OD-23 澄清。私有 modeling-server 只按接口消费。
- **UI**：C-C3 → C-032；复用既有工具/选择/预览；toolId 未核定（TBD）；
  预选/后选两种流程、轴高亮、镜像预览；失败提示；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；镜像实体的约束复制/重写、
  外部轴、退化/过约束诊断；失败 fail-closed；候选后端未选；确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；镜像
  生成实体的 identity/lineage、约束复制关系、外部轴 TopologyRef 均
  未定义；无 history/ports；不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次镜像 = 一个 `EditTxn`/用户可见 undo；preview 零写；
  失败/取消零写；外部轴失效必须可见；不建第二 undo。
- **权限/审计**：同 §1.6；若轴为外部面/边，读取源几何需 ACL/可见性；
  写审计；读零写；actor 服务端；错误脱敏。
- **测试证据 E0–E3**：目标 E0（entities/axis 校验、轴类型负例、镜像
  变换）、E1、E2（真栈：草图线/平面/面/边轴、预选/后选、undo/重开/
  冷重建、外部轴失效）、E3（C-032）。当前 **none**；无 evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；批量镜像/破坏性
  编辑需 HITL；不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 不直接 ACIS；外部轴若走 N-103/N-124
  在授权范围内；求解器见 §1.5；无新增许可对象。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除；外部轴
  失效 fail-closed；native/backend 配对；无 release。
- **开放决策**：OD-21、OD-22（后端任务缺口）、OD-24、OD-27；行内：
  外部轴（面/边）是否在本行支持、镜像实体新 ID 还是引用、约束复制
  语义、预选/后选流程、轴持久化、与 B-143 的边界。

### 2.5 S2B-05 `Sketch/pattern_linear` — 线性草图阵列 (Sketch Linear Pattern)

- **状态/范围**：S2-19；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`，variant `linear`。范围：沿一或两个方向线性阵列草图
  实体；编辑数量/间距/角度；删除实例；超过 10 个实例只预览前 10。
  明确不做：首切片、F1 Linear Pattern 实体特征、未冻结的实例身份/
  约束复制语义。
- **参考/验收**：Onshape §3.7.7；registry normal：单方向、两方向、角度、
  编辑数量/间距、删除实例；boundary：count ≥1、间距 >0、超过 10 个
  实例时只预览前 10（UI 行为）；failure：方向无效、count <1、间距 ≤0。
- **参数/DTO**：`SketchLinearPatternTarget`；variant `linear`；
  `entities`（selection, array, min 1, ordered）、`directions`
  （list, array, min 1, max 2, ordered）、`directions[].direction`
  （reference）、`directions[].distance`（quantity, length）、
  `directions[].count`（number, min 1）、`directions[].angle`
  （quantity, angle）、`skipInstances`（array）；`paramsVersion: 0`、
  `definitionVersion: 0`；默认/上限未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-144
  （pattern variants 明确点名）+ B-140/B-141 + B-142（间距/角度尺寸）；
  UI C-032（pattern）与 C-035（pattern variants）有重叠（OD-23）；
  solver NS。**无 NO-FINE-TASK**：B-144 的 “pattern variants” 覆盖
  linear/circular。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c/B-142a 若阵列
  结果形成被消费轮廓。不新增 RPC；复用既有写管道；v2 default-off；
  shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不是 2D 草图走 ACIS；2D 阵列
  变换 + N-C6/NS 求解；实体 Pattern 不在本行。
- **backend**：B-C5；B-144（pattern variants）、B-140、B-141、B-142；
  B-142a 仅在被消费时。私有 modeling-server 只按接口消费；公共仓不写
  私有路径。
- **UI**：C-C3 → C-032/C-035（重叠，OD-23）；复用既有工具/选择/预览；
  toolId 未核定（TBD）；方向/数量/间距/角度表单、前 10 预览、删除实例；
  不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；实例约束复制/位置求解、
  两方向约束、退化/过约束诊断；失败 fail-closed；候选后端未选；确定性；
  大规模实例的性能/预览策略需 P-16。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；实例
  identity/lineage、skipInstances 语义、方向引用 identity 未定义；无
  history/ports；不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次阵列 = 一个 `EditTxn`/用户可见 undo；preview 零写；
  commit 创建全部实例；失败/取消零写；删除实例是否独立 undo 未决；
  不建第二 undo。
- **权限/审计**：同 §1.6；批量实例创建写审计；读零写；actor 服务端；
  错误脱敏；AI 与人工同权。
- **测试证据 E0–E3**：目标 E0（directions/count/distance/angle 校验、
  count≥1、间距>0、前 10 预览规则）、E1、E2（真栈：单/两方向、角度、
  编辑数量/间距、删除实例、undo/重开/冷重建）、E3（C-032）。当前
  **none**；无 evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；批量实例属批量写，
  AI 必须预览数量/范围→确认→提交 + 审计；不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 不直接 ACIS；求解器见 §1.5；无新增
  许可对象。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除；native/
  backend 配对；无 release。
- **开放决策**：OD-21、OD-22（B-144 范围/实例语义）、OD-23（C-032/
  C-035 重叠）、OD-24、OD-27；行内：count 上限、skipInstances 语义、
  两方向角度、前 10 预览 vs commit、实例 identity/约束复制、删除实例
  的 undo 分组。

### 2.6 S2B-06 `Sketch/pattern_circular` — 圆周草图阵列 (Sketch Circular Pattern)

- **状态/范围**：S2-20；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`，variant `circular`。范围：绕轴或 Mate connector 圆周
  阵列；默认闭合 360°；可拖动张开；初始绕原点但不约束于原点。明确不做：
  首切片、F1 Circular Pattern 实体特征、装配 Mate 语义、未冻结的实例
  身份/等距语义。
- **参考/验收**：Onshape §3.7.8；registry normal：闭合 360°、张开角度、
  绕轴/Mate connector、编辑数量/角度；boundary：默认角度 360°、
  count ≥1、角度越界拒绝；failure：轴无效、count <1、角度越界。
- **参数/DTO**：`SketchCircularPatternTarget`；variant `circular`；
  `entities`（selection, array, min 1, ordered）、`axis`（reference）、
  `angle`（quantity, angle, default 360）、`count`（number, min 1）、
  `equalSpacing`（toggle, boolean）、`skipInstances`（array）；
  `paramsVersion: 0`、`definitionVersion: 0`；默认/角度范围未冻结；
  不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-144
  （pattern variants）+ B-140/B-141 + B-142；UI C-032/C-035（重叠，
  OD-23）；solver NS。**无 NO-FINE-TASK**：B-144 pattern variants 覆盖
  circular。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；若轴为 Mate connector/
  外部引用，需 C-003b/TopologyRef 与 B-143 的边界澄清；不得把本行写成
  装配 Mate 功能。C-003c/B-142a 若结果被消费。不新增 RPC；v2 default-off。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不是 2D 草图走 ACIS；2D 圆周
  阵列 + N-C6/NS 求解；实体 Pattern 不在本行。
- **backend**：B-C5；B-144（pattern variants）、B-140、B-141、B-142；
  B-142a 仅在被消费时；Mate connector 解析若需要外部引用，其任务归属
  未定（OD-22/OD-23）。私有 modeling-server 只按接口消费。
- **UI**：C-C3 → C-032/C-035（重叠）；复用既有工具/选择/预览；toolId
  未核定（TBD）；轴/Mate connector 选择、角度/数量/等距表单、前 10
  预览；不新增第二工具族，不新增装配 UI。
- **solver**：N-C6 → NS-001/002/003/004/007；角度/数量/等距求解；
  退化/过约束诊断；失败 fail-closed；候选后端未选；确定性；大型阵列
  性能需 P-16。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；实例
  identity/lineage、轴 identity、skipInstances 未定义；无 history/ports；
  不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次圆周阵列 = 一个 `EditTxn`/用户可见 undo；preview
  零写；commit 创建全部实例；失败/取消零写；不建第二 undo。
- **权限/审计**：同 §1.6；批量实例写审计；若引用装配 Mate connector，
  需相应 ACL/可见性；读零写；actor 服务端；错误脱敏。
- **测试证据 E0–E3**：目标 E0（angle/count/equalSpacing 校验、默认 360、
  角度越界负例）、E1、E2（真栈：闭合/张开角度、轴/Mate connector、
  编辑数量/角度、undo/重开/冷重建）、E3（C-032）。当前 **none**；无
  evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；批量实例 HITL；
  不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 不直接 ACIS；求解器见 §1.5；无新增
  许可对象。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除；native/
  backend 配对；无 release。
- **开放决策**：OD-21、OD-22、OD-23、OD-24、OD-27；行内：Mate
  connector 是否在本行支持、角度范围/方向、equalSpacing 与 count 的
  关系、初始原点不约束的持久表达、实例 identity、前 10 预览。

### 2.7 S2B-07 `Sketch/transform` — 变换草图 (Transform Sketch)

- **状态/范围**：S2-21；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`。范围：用三轴操纵器平移/旋转/缩放草图及图像/文本/
  DWG/DXF；球点吸附；Enter/点空白提交，Esc 取消；90°/270° 旋转交换
  水平/垂直约束，无旋转/180° 保持约束。明确不做：首切片、F1 Transform
  实体特征、未冻结的约束重写/实体身份语义。
- **参考/验收**：Onshape §3.7.9；registry normal：平移、旋转+角度、
  缩放、球点吸附、图像/文本/DXF 变换；boundary：90°/270° 旋转交换
  水平/垂直约束，无旋转/180° 保持约束；failure：实体无效、缩放 ≤0。
- **参数/DTO**：`SketchTransformTarget`；`entities`（selection, array,
  min 1）、`translation.x`/`translation.y`（quantity, length）、
  `rotation.angle`（quantity, angle）、`rotation.snapPoint`（reference）、
  `scale`（quantity, number）、`scaleAbout`（reference）；
  `paramsVersion: 0`、`definitionVersion: 0`；默认/范围未冻结；不是
  最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-140/B-141
  （通用编辑/求解消费）；**NO-FINE-TASK：后端专项未定义**——WBS B-144
  未点名 transform；登记 OD-22/OD-23，不得自造后端任务 ID。UI C-032
  （明确点名 transform）；solver NS。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c 若变换结果被
  消费。不新增 RPC；复用既有写管道；v2 default-off；shared 1.92 保守
  视为未冻结。
- **kernel**：C-C0 N-C4 映射；按 OD-24 不是 2D 草图走 ACIS；2D 变换 +
  N-C6/NS 求解；图像/文本/DXF 的几何消费依赖其各自能力，不在本行
  默认接线。
- **backend**：B-C5；B-140、B-141；**B-144 未点名 transform → 后端
  专项 NO-FINE-TASK**；若变换涉及图像/文本/DXF，相关后端任务归属需
  OD-22/OD-23 澄清。私有 modeling-server 只按接口消费。
- **UI**：C-C3 → C-032；复用既有工具/选择/预览；toolId 未核定（TBD）；
  三轴操纵器、球点吸附、Enter/空白提交、Esc 取消；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；90°/270° 水平/垂直约束
  交换、0/180 保持、缩放对尺寸/约束的影响、退化/过约束诊断；失败
  fail-closed；候选后端未选；确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；变换
  后实体 identity 是否保持、约束 identity/重写、图像/文本/DXF 实体
  identity 未定义；无 history/ports；不得合成；若需持久身份走
  C-003b/c/d/e。
- **事务/undo**：Enter 提交 = 一个 `EditTxn`/用户可见 undo；Esc 取消
  零写；preview 零写；失败零写；不建第二 undo。
- **权限/审计**：同 §1.6；批量变换写审计；若变换图像/文本/DXF，需
  相应文件/对象 ACL；读零写；actor 服务端；错误脱敏。
- **测试证据 E0–E3**：目标 E0（平移/旋转/缩放参数校验、scale>0、
  90/270 约束交换规则）、E1、E2（真栈：平移/旋转/缩放、球点吸附、
  提交/取消、undo/重开/冷重建、图像/文本/DXF 变换的适用边界）、
  E3（C-032）。当前 **none**；无 evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；批量变换/破坏性
  编辑需 HITL；不得铸造 ID。
- **许可**：shared/iTwin MIT；2D 不直接 ACIS；图像/文本/DXF 依赖
  另行许可核查；求解器见 §1.5。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除；native/
  backend 配对；无 release。
- **开放决策**：OD-21、OD-22（后端任务缺口）、OD-23（图像/文本/DXF
  的 UI 归属）、OD-24、OD-27；行内：90/270 约束交换的持久表达、
  变换后 identity、scaleAbout 语义、负缩放/零缩放、图像/文本/DXF
  是否在本行纳入、球点吸附。

### 2.8 S2B-08 `Sketch/use` — Use

- **状态/范围**：S2-22；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`，variant `edge; silhouette`。范围：把零件/草图的边或
  可追踪轮廓边投影到当前草图平面；silhouette 无预选、需悬停面；投影
  随几何更新。明确不做：首切片、F1 特征、未冻结的 TopologyRef 失效/
  跨文档语义。
- **参考/验收**：Onshape §3.7.10；registry normal：边投影、轮廓边投影、
  面选全部轮廓边、随几何更新；boundary：silhouette 模式必须悬停面且
  不得预选；failure：不可追踪轮廓边、投影自交、源几何类型变化。
- **参数/DTO**：`UseTarget`；variant `edge; silhouette`；`source`
  （selection, reference）、`kind`（list, enum）、`selectAllOnFace`
  （toggle, boolean）；`paramsVersion: 0`、`definitionVersion: 0`；
  默认/枚举值未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b（TopologyRef）、C-003b/c/d/e；
  backend B-143（外部引用）+ B-144（Use 明确点名）+ B-140/B-141；
  UI C-034/C-035；solver NS。**无 NO-FINE-TASK**：B-143/B-144 与
  C-034/C-035 均覆盖。
- **契约**：C-C1/C-C1a；C-004；C-003b TopologyRef；C-003c 若投影
  生成输出端口；C-003b/c/d/e。不新增 RPC；复用既有写管道；v2 default-off；
  shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；外部引用依赖 N-103/N-124，经 B-143；
  2D 求解走 N-C6/NS；精确边/轮廓投影若需内核，仅在授权模块内，不得
  新增未授权 STEP/IGES/healing。
- **backend**：B-C5；B-143（外部引用 bodyEdge/bodyFace）、B-144（Use）、
  B-140/B-141；持久 TopologyRef、失效/重算、源几何变化诊断；私有
  modeling-server 只按接口消费；公共仓不写私有路径。
- **UI**：C-C3 → C-034/C-035；复用既有工具/选择/预览；toolId 未核定
  （TBD）；边/面/轮廓选择、silhouette 悬停面、预览；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；投影几何参与求解时的
  约束/DOF 诊断；源几何更新后的重算；失败 fail-closed；候选后端未选；
  确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；
  TopologyRef 持久身份未实现/未冻结；投影生成实体的 identity、失效/
  重算关系未定义；无 history/ports；不得合成；若需持久身份走
  C-003b/c/d/e。
- **事务/undo**：一次 Use 投影 = 一个 `EditTxn`/用户可见 undo；preview
  零写；失败/取消零写；源几何更新是派生重算，不是用户 undo；不建第二
  undo。
- **权限/审计**：同 §1.6；读取源几何/跨文档需 ACL/可见性；写草图审计；
  读零写；actor 服务端；错误脱敏；不得泄露源文档私有路径。
- **测试证据 E0–E3**：目标 E0（source/kind/selectAllOnFace 校验、
  TopologyRef 负例、silhouette 预选负例）、E1、E2（真栈：真实边/
  轮廓投影、面选全部轮廓边、源几何更新、失效/自交/类型变化）、
  E3（C-034/C-035）。当前 **none**；无 evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；外部引用/跨文档
  操作需 HITL 与权限说明；不得铸造 ID/TopologyRef。
- **许可**：shared/iTwin MIT；N-103/N-124 在授权范围内；2D 不直接
  ACIS；求解器见 §1.5；无新增未授权几何路径。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；源引用失效
  fail-closed；undo/删除；native/backend 配对；无 release。
- **开放决策**：OD-21、OD-04（外部引用延后确认）、OD-09（身份）、
  OD-24、OD-27；行内：TopologyRef 生命周期/失效、silhouette 支持、
  跨文档引用、投影身份、B-143/B-144 边界、更新重算触发。

### 2.9 S2B-09 `Sketch/intersection` — 交线 (Intersection)

- **状态/范围**：S2-23；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`。范围：把曲面/面与当前草图平面的交线投影到草图；
  随几何更新；交点处由 Intersection/Pierce 约束固定。明确不做：首切片、
  F1 特征、未冻结的曲面类型/容差/身份语义。
- **参考/验收**：Onshape §3.7.11；registry normal：曲面交线、面交线、
  随几何更新；boundary：源必须与草图平面相交；failure：无交线、源无效。
- **参数/DTO**：`IntersectionTarget`；`source`（selection, reference）；
  `paramsVersion: 0`、`definitionVersion: 0`；默认/容差未冻结；不是
  最终 wire DTO。
- **任务映射**：contract C-004、C-003b（TopologyRef）、C-003b/c/d/e；
  backend B-143（外部引用）+ B-144（Intersection 明确点名）+
  B-140/B-141；UI C-034/C-035；solver NS。**无 NO-FINE-TASK**：
  B-143/B-144 与 C-034/C-035 均覆盖。
- **契约**：C-C1/C-C1a；C-004；C-003b TopologyRef；C-003c 若交线
  生成输出端口；C-003b/c/d/e。不新增 RPC；复用既有写管道；v2
  default-off；shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；外部引用依赖 N-103（intersection/trim）/
  N-124（query），经 B-143；2D 求解走 N-C6/NS；曲面×平面精确切片仅
  在 ACIS Modeler 授权范围内，不得接线未授权 STEP/IGES/healing。
- **backend**：B-C5；B-143、B-144、B-140/B-141；持久 TopologyRef、
  交线重算、无交线/源无效 fail-closed；私有 modeling-server 只按接口
  消费。
- **UI**：C-C3 → C-034/C-035；复用既有工具/选择/预览；toolId 未核定
  （TBD）；曲面/面选择、交线预览、失败提示；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；交线几何参与求解时的
  约束/DOF 诊断；源几何更新后的重算；失败 fail-closed；候选后端未选；
  确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；
  交线实体 identity、TopologyRef 持久、更新 lineage 未定义；无
  history/ports；不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次 Intersection = 一个 `EditTxn`/用户可见 undo；
  preview 零写；失败/取消零写；源更新是派生重算；不建第二 undo。
- **权限/审计**：同 §1.6；源曲面/面的读取 ACL；写草图审计；读零写；
  actor 服务端；错误脱敏。
- **测试证据 E0–E3**：目标 E0（source 校验、无交线负例）、E1、E2
  （真栈：真实曲面/面交线、随几何更新、无交线/源无效）、E3
  （C-034/C-035）。当前 **none**；无 evidenceId。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；外部引用/HITL；
  不得铸造 ID/TopologyRef。
- **许可**：shared/iTwin MIT；曲面交线仅授权 ACIS 模块；2D 不直接
  ACIS；求解器见 §1.5；不得新增未授权几何路径。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；源失效 fail-closed；
  undo/删除；native/backend 配对；无 release。
- **开放决策**：OD-21、OD-04、OD-09、OD-24、OD-27；行内：支持的曲面/
  面类型、交线容差、更新重算、持久引用、与 Pierce 的边界、B-143/
  B-144 分工。

### 2.10 S2B-10 `Sketch/insert_dwg_or_dxf` — 插入 DXF/DWG (Insert DXF or DWG)

- **状态/范围**：S2-24；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`。范围：把已导入文档的 DXF/DWG 作为草图实体插入；
  选单位；可选 Use file origin position；首次标注自动缩放；Insert 进
  Undo 栈。明确不做：首切片、文件格式/解析器选型、未冻结的导入实体
  身份/单位语义。
- **参考/验收**：Onshape §3.7.12；registry normal：当前文档/其它文档/
  Import、单位选择、文件原点、首次标注缩放；boundary：文件必须先导入、
  单位必选；failure：文件未导入、单位缺失、文件格式/完整性错误。
- **参数/DTO**：`InsertDxfTarget`；`documentId`（keyboard, string）、
  `fileId`（keyboard, string）、`units`（keyboard, string）、
  `useFileOrigin`（toggle, boolean）；`paramsVersion: 0`、
  `definitionVersion: 0`；默认单位/格式未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b（导入实体身份）、C-003b/c/d/e；
  backend B-140/B-141（导入实体进 IR）；**NO-FINE-TASK：后端专项
  未定义**——WBS B-144 未点名 DXF；C-032 只覆盖 UI。登记 OD-22/
  OD-23；不得自造导入任务 ID。UI C-032（明确点名 DXF）。
- **契约**：C-C1/C-C1a；C-004；C-003b 导入实体身份；C-003b/c/d/e；
  若需要新的文件/导入契约，必须另走 ADR/CCB；不新增 RPC 是本卷的
  保守假设，实际所需文件 API 未核定。v2 default-off；shared 1.92
  保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；DXF/DWG 解析不是内核几何 op；导入后的
  曲线/实体仅经既有曲线/查询接口消费；2D 求解走 N-C6/NS；不得为
  导入另建第二套几何库。
- **backend**：B-C5；B-140（IR）、B-141（求解消费）；**B-144 未点名
  DXF → 后端专项 NO-FINE-TASK**；文件存储/导入服务、单位转换、实体
  映射的后端归属未定义，需 OD-22/OD-23 与 P-05 澄清。私有
  modeling-server 只按接口消费。
- **UI**：C-C3 → C-032；复用既有文件选择/导入 UI（若存在）；toolId
  未核定（TBD）；文档/文件/单位/文件原点选择、首次标注缩放、预览；
  Insert 进 undo 栈；不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007；导入实体参与求解时的
  单位/缩放/约束/DOF 诊断；初始求解失败 fail-closed；候选后端未选；
  确定性；大量实体的性能/预览需 P-16。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；导入
  实体 identity、源文件引用、重复导入去重、单位/原点 lineage 未定义；
  无 history/ports；不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次 Insert = 一个 `EditTxn`/用户可见 undo（Onshape
  语义：Insert 进 Undo 栈）；preview 零写；失败/取消零写；部分导入
  不允许；不建第二 undo。
- **权限/审计**：同 §1.6；文件/文档读取 ACL、租户、跨文档可见性、
  文件格式/完整性校验、大小限制；写审计；读零写；actor 服务端；
  不记录私有路径/密钥；AI 与人工同权。
- **测试证据 E0–E3**：目标 E0（documentId/fileId/units 校验、文件
  未导入/单位缺失负例、实体映射）、E1（导入/IR 契约）、E2（真栈：
  真实文件导入、单位/原点、首次标注缩放、undo/重开/冷重建、失败
  零写）、E3（C-032）。当前 **none**；无 evidenceId；解析器/live
  证据未建立。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；导入大量实体属
  批量写，AI 必须预览数量/单位/范围→确认→提交 + 审计；不得铸造 ID。
- **许可**：DXF/DWG 解析器/库的许可证与 DWG 格式支持未决；不得引入
  未经合法授权的代码；shared/iTwin MIT；2D 不直接 ACIS；求解器见
  §1.5；发布前 Legal 复核。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC（保守假设）；无产品暴露；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除导入实体；
  文件保留策略未决；native/backend 配对；无 release。
- **开放决策**：OD-21、OD-22（后端/导入任务缺口）、OD-23（UI 归属）、
  OD-09（导入身份）、OD-24、OD-27；行内：解析器/许可/DWG 支持、
  文件来源与存储、单位/原点、首次标注缩放、导入实体 identity、
  部分失败/大小限制、undo 分组。

### 2.11 S2B-11 `Sketch/insert_image` — 插入图片 (Insert Image)

- **状态/范围**：S2-25；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `needs-review`，NR-005/NR-010。范围：把图片作为草图底图；默认下边
  水平约束；保持纵横比；首尺寸缩图；可旋转（先删水平约束）。明确不做：
  首切片、未决的图片格式（NR-005）、未决的角点 ID（NR-010）、F1 特征。
- **参考/验收**：Onshape §3.7.13；registry normal：当前文档/其它文档/
  图片库、拖放定位、保持纵横比、首尺寸缩放、旋转；boundary：格式支持
  存在冲突（NR-005）、角点 ID 返回存在冲突（NR-010），均不得据文档
  冻结；failure：不支持的格式、图片缺失。
- **参数/DTO**：`InsertImageTarget`；`documentId`（string）、`imageId`
  （string）、`position.x`/`position.y`/`position.width`（quantity,
  length）、`maintainAspectRatio`（toggle, boolean, default true）、
  `horizontalConstraint`（toggle, boolean, default true）；
  `paramsVersion: 0`、`definitionVersion: 0`；格式/角点 ID 未决；不是
  最终 wire DTO。
- **任务映射**：contract C-004、C-003b、C-003b/c/d/e；backend B-144
  （Insert Image 明确点名）+ B-140（图像引用）；UI C-035（明确点名）；
  solver NS 仅在图片尺寸/约束参与求解时。**无 NO-FINE-TASK**：
  B-144/C-035 均点名。
- **契约**：C-C1/C-C1a；C-004；C-003b（image/corner identity）；
  C-003b/c/d/e；若图片存储/格式需要新契约，另走 ADR/CCB；不新增 RPC
  是保守假设。v2 default-off；shared 1.92 保守视为未冻结。
- **kernel**：C-C0 N-C4 映射；图片本身不参与 2D 约束求值；若图片
  尺寸/约束参与求解，走 N-C6/NS；不得为图片另建几何/渲染库。
- **backend**：B-C5；B-144（Insert Image）、B-140（图像引用）；图片
  存储/格式/角点 ID 的后端归属未定义，受 NR-005/NR-010 约束；私有
  modeling-server 只按接口消费。
- **UI**：C-C3 → C-035；复用既有图片库/文件选择（若存在）；toolId
  未核定（TBD）；拖放定位、纵横比、首尺寸缩放、旋转（先删水平约束）；
  不新增第二工具族。
- **solver**：N-C6 → NS-001/002/003/004/007（仅当图片尺寸/约束参与）；
  默认下边水平约束；保持纵横比；旋转前删除水平约束；NR-010 角点 ID
  未决前不冻结；失败 fail-closed。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；
  imageId/角点 ID（NR-010）/图片引用 identity 未定义；无 history/ports；
  不得合成；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次 Insert Image = 一个 `EditTxn`/用户可见 undo；
  preview 零写；失败/取消零写；旋转/删约束是否同 undo 未决；不建
  第二 undo。
- **权限/审计**：同 §1.6；图片/文档读取 ACL、租户、跨文档可见性、
  格式/大小校验；写审计；读零写；actor 服务端；不记录私有路径/密钥。
- **测试证据 E0–E3**：目标 E0（documentId/imageId/position 校验、
  纵横比/水平约束默认、NR-005/NR-010 负例）、E1、E2（真栈：图片库/
  当前/其它文档、拖放、纵横比、首尺寸缩放、旋转、undo/重开/冷重建）、
  E3（C-035）。当前 **none**；无 evidenceId；NR-005/NR-010 未决前
  E0/E1 语义不得冻结。
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；图片引用/批量
  插入需 HITL；不得铸造 ID/角点 ID。
- **许可**：图片编解码/格式支持未决（NR-005）；不得引入未授权资产/
  编解码；shared/iTwin MIT；2D 不直接 ACIS；求解器见 §1.5。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无 release；不宣称 supported。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除图片；
  图片文件保留策略未决；native/backend 配对；无 release。
- **开放决策**：OD-21、OD-26（needs-review）、OD-24、OD-27；NR-005
  （格式）、NR-010（角点 ID）；行内：支持格式、角点 ID、水平约束
  删除/旋转、纵横比/首尺寸、图片存储/许可、UI 工具归属（C-035）。

### 2.12 S2B-12 `Sketch/wrap` — 包覆 (Wrap)

- **状态/范围**：S2-26；catalog-only；**post-first-slice**；Draft/Proposed；registry
  `doc-explicit`，variant `sketchWrap; deboss; emboss`。范围：把曲面/
  草图实体包覆到圆柱或圆锥；仅支持圆柱/圆锥；可调整 Angle/U/V shift；
  可生成实体/曲面；实体 New/Add/Remove/Intersect；Trim to target；
  Anchor points。§3.10 的 Part Studio Wrap 的 Deboss/Emboss 模式按同一
  页面合并为 variant，不重复计数。**本行是 S2 草图扩展，不是 F1 实体
  特征**；不得把 §3.10 语义另立 F1 行或把本行写成 F1。
- **参考/验收**：Onshape §3.7.14 + §3.10（页面合并）；registry normal：
  圆柱包覆、圆锥包覆、Angle/U/V shift、实体 New/Add/Remove/Intersect、
  Trim to target、Anchor points；boundary：目标必须是圆柱/圆锥、
  Deboss/Emboss 模式来自 §3.10 表、模式组合限制未逐项冻结；failure：
  目标不是圆柱/圆锥、工具无效、包覆后自交。
- **参数/DTO**：`SketchWrapTarget | WrapTarget`；variant
  `sketchWrap; deboss; emboss`；`tools`（selection, array, min 1）、
  `target`（reference）、`angle`（quantity, angle）、`uShift`/`vShift`
  （quantity, length）、`result`（list, enum）、`operation`（list, enum,
  conditional result == solid）、`thickness`（quantity, length,
  conditional result == solid）、`trimToTarget`（toggle, boolean）、
  `anchorPoints`（reference）、`mergeScope`（selection, array）、
  `mode`（list, enum）；`paramsVersion: 0`、`definitionVersion: 0`；
  默认/模式组合未冻结；不是最终 wire DTO。
- **任务映射**：contract C-004、C-003b/c/d/e；backend B-144（Wrap
  明确点名）+ B-140/B-141；kernel N-C3（N-123 HLC）；UI C-035；
  solver NS（仅包覆前草图求解）。**无 NO-FINE-TASK**：B-144/C-035/
  N-123 均覆盖。若 result=solid 的 New/Add/Remove/Intersect 需要
  boolean/feature 任务，其归属未在本行定义，必须另立决策，**不得静默
  借用 F1 任务或把行改成 F1**。
- **契约**：C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c 若输出端口；
  不新增 RPC；v2 default-off；shared 1.92 保守视为未冻结。`Sketch/wrap`
  的页面合并身份来自 registry，不新增 F1 interfaceId；§3.10 不重复计数。
- **kernel**：C-C0 kernel 列为 **N-C3**；N-123 HLC（unfold/wrap/snap/
  compare）为 LICENSE-GAP/blocked-license 方向；2D 草图求解仍走
  N-C6/NS；ACIS 仅 Modeler+Polyhedra，未授权能力 fail-closed；不得
  新增未授权 STEP/IGES/healing 或第二几何库。
- **backend**：B-C5；B-144（Wrap）、B-140/B-141；若 result=solid 的
  boolean/feature 需要 B-C2/B-C3 类任务，本行没有分配，登记为开放
  决策；私有 modeling-server 只按接口消费；公共仓不写私有源码/路径/
  native 构建证据。
- **UI**：C-C3 → C-035；复用既有工具/选择/预览；toolId 未核定（TBD）；
  目标圆柱/圆锥选择、Angle/U/V、result/mode、Anchor points、预览/
  失败提示；**不新增 Part Studio 特征树行或第二工具族**。
- **solver**：N-C6 → NS-001/002/003/004/007，仅用于包覆前草图求解；
  Wrap 本身不是 2D 约束求解；N-C3 HLC 计算不向业务层泄漏后端类型；
  包覆后自交/退化 fail-closed；候选 2D 后端未选；确定性。
- **身份/历史/ports**：registry `ports: []`、`paramsVersion: 0`；
  Wrap 输出（solid/surface）identity、feature/output 端口、result/
  operation 与 anchor 的 lineage 未定义；无 history/ports；不得合成；
  不得把 §3.10 语义变成 F1 identity；若需持久身份走 C-003b/c/d/e。
- **事务/undo**：一次 Wrap = 一个 `EditTxn`/用户可见 undo；preview
  零写；失败/取消零写；若 result=solid 并做 boolean，是否与 Wrap
  同 undo group 未决；不建第二 undo。
- **权限/审计**：同 §1.6；写目标 body/sketch 需 ACL/租约；boolean/
  wrap 修改实体属破坏性操作，写审计；读零写；actor 服务端；不允许
  合并到无权限 body；不记录私有 native 路径。
- **测试证据 E0–E3**：目标 E1（native N-C3 HLC 单测/conformance，
  许可门 fail-closed）+ E2（真栈：圆柱/圆锥、Angle/U/V、New/Add/
  Remove/Intersect、Trim、Anchor、自交负例）+ E3（C-035）。当前
  **none**；无 evidenceId。**许可未关前只允许 E0/E1 负例/fail-closed，
  不得计为 E2 conformance 或 supported。**
- **AI/HITL**：本卷不启用 AI 写工具；未来同一管道；Wrap 修改实体/
  boolean 属破坏性操作，AI 必须预览→确认→提交 + 审计；不得铸造 ID；
  不得绕过许可门。
- **许可**：N-C3/N-123 HLC 为 LICENSE-GAP/blocked-license 方向；
  未获 Legal/CCB/ARB 前 fail-closed，只做负例；ACIS 仅 Modeler+
  Polyhedra；shared/iTwin MIT；求解器见 §1.5；发布/on-prem 前 Legal
  复核（AP-09）。
- **版本/default off**：1.92.0 不动；`paramsVersion: 0`；default off；
  无新 RPC；无产品暴露；无 release；不宣称 supported；不改变 N-C3
  许可状态。
- **回滚**：gate off；无迁移；旧文档 fail-closed；undo/删除 Wrap 结果；
  native/backend 配对回滚；许可门保持 blocked；无 release。
- **开放决策**：OD-21、OD-17（许可）、OD-24（kernel 列语义）、
  OD-25（S2/F1 边界）、OD-27；AP-09/AP-13；行内：圆柱/圆锥限制、
  Deboss/Emboss 组合、result=solid 的 boolean 任务归属、输出 identity/
  端口、thickness/trim/anchor、mergeScope、许可与 E2 退出标准。

---

## 3. 跨行汇总

### 3.1 任务覆盖与 `NO-FINE-TASK`

| # | interfaceId | 后端专项任务（WBS/P-15） | UI 任务（WBS/P-15） | NO-FINE-TASK | 主要阻塞/OD |
|---:|---|---|---|---|---|
| 1 | `Sketch/slot` | B-140/B-141 通用；**无 slot 专项** | C-031 | **是（后端）** | NR-004；OD-22/OD-23/OD-26 |
| 2 | `Sketch/sketch_fillet` | B-144（点名） | C-035 | 否 | doc-implied；OD-26 |
| 3 | `Sketch/sketch_chamfer` | B-144（点名） | C-035 | 否 | doc-implied；OD-26 |
| 4 | `Sketch/mirror` | B-140/B-141 通用；**无 mirror 专项** | C-032 | **是（后端）** | OD-22/OD-23 |
| 5 | `Sketch/pattern_linear` | B-144（pattern variants） | C-032/C-035 | 否 | OD-23 重叠 |
| 6 | `Sketch/pattern_circular` | B-144（pattern variants） | C-032/C-035 | 否 | OD-23 重叠 |
| 7 | `Sketch/transform` | B-140/B-141 通用；**无 transform 专项** | C-032 | **是（后端）** | OD-22/OD-23 |
| 8 | `Sketch/use` | B-143/B-144 | C-034/C-035 | 否 | TopologyRef/OD-09 |
| 9 | `Sketch/intersection` | B-143/B-144 | C-034/C-035 | 否 | TopologyRef/OD-09 |
| 10 | `Sketch/insert_dwg_or_dxf` | B-140/B-141 通用；**无 DXF 专项** | C-032 | **是（后端）** | OD-22/OD-23；解析器/许可未决 |
| 11 | `Sketch/insert_image` | B-144（点名） | C-035 | 否 | NR-005/NR-010；OD-26 |
| 12 | `Sketch/wrap` | B-144（点名） | C-035 | 否 | N-123 许可；OD-17/OD-25 |

> `NO-FINE-TASK` 计数：**4 个 interface 的后端专项**。这不是“无需工作”，
> 而是 WBS/P-15 未定义专项细任务；在 OD-22/OD-23 澄清前，不得自造任务
> ID，也不得把通用 B-140/B-141 当作专项验收。其余 8 项的 backend/UI
> 至少各有一个点名任务；这不代表任务已批准、已排期或已完成。

### 3.2 证据目标汇总

| 证据级 | 本卷用法 | 当前状态 |
|---|---|---|
| E0 | DTO/IR/字段校验、2D 变换/投影/阵列/圆角/倒角纯函数、负例 | 未执行；none |
| E1 | FeatureOp/RPC 契约、StandaloneDb、导入契约、native 单测（Wrap） | 未执行；none |
| E2 | 真栈：iModel/IPC/native、真实几何/文件/图片、undo/重开/冷重建、失败注入 | 未执行；none |
| E3 | 真实 UI 工具流程（C-031/C-032/C-034/C-035） | 未执行；none |
| E4 | 工业/发布 | 本期不要求；无 release |

- 所有 12 项目标均为 **E0/E1 + E2 + E3**；Wrap 额外要求 **E1 native
  N-C3 HLC**，且许可未关前只能负例/fail-closed。
- 当前 **没有** evidenceId、没有 PASS/FAIL/BLOCKED 记录、没有真栈结果。
- E2/E3 必须由 Q1/独立 runner 在隔离栈执行并签收；实现 Owner 不能自证。

### 3.3 阻断与开放决策汇总

| 类型 | 条目 | 影响 |
|---|---|---|
| 语义未决 | `Sketch/slot` NR-004 | 槽宽尺寸链接/共享语义不得冻结；阻塞 E0/E1 语义 |
| 语义未决 | `Sketch/insert_image` NR-005/NR-010 | 图片格式、角点 ID 不得据文档冻结；阻塞 E0/E1 语义 |
| 文档证据不足 | `Sketch/sketch_fillet`、`Sketch/sketch_chamfer` doc-implied | 需 live 证据后才可推进字段/默认；OD-26 |
| 任务缺口 | slot/mirror/transform/insert_dwg_or_dxf 后端专项 | NO-FINE-TASK；OD-22/OD-23；不得自造 ID |
| 身份/端口 | 全部 12 项 registry `ports: []`、`paramsVersion: 0` | 无持久 ID/历史/端口；C-003b/c/d/e 未完成 |
| 外部引用 | use/intersection | TopologyRef/失效/重算未定义；B-143 未完成 |
| 许可/格式 | wrap N-123 HLC；DXF/DWG 解析器；图片格式（NR-005） | 许可/格式未关前 fail-closed/负例；AP-09 |
| 契约 | 全部 | shared 1.92 状态冲突；本卷保守视为未冻结；无新 RPC/字段 |
| 证据 | 全部 | 无 E0–E3 执行/签收；OD-27 crosswalk 未完成 |
| Gate | 全局 | OD-28：G0 NO-GO/G1 0/15/full=0/无 release 不变 |

### 3.4 计数结论

- 本卷条目：**12**。
- S2-A 13 + S2-B 12 = **25** catalog-only；加 `Sketch/rectangle` 1 行 =
  **26** S2；与 C-C0/registry 一致。
- 任务书枚举 11 项；缺项 `Sketch/slot` 已按 C-C0/registry 纳入本卷；
  未发现其他未分配的 S2 catalog-only 项。
- 本卷 `NO-FINE-TASK`：**4**（slot/mirror/transform/insert_dwg_or_dxf
  的后端专项）。
- 本卷首切片：**0**；F1：**0**；已实现/已支持/已验证：**0**；
  evidenceId：**0**。

---

## 4. 评审结论与非宣称

### 4.1 评审结论（AIRR 模板 §9 口径）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **卷级 Draft**；逐 interface 仍需开工前补齐/评审 |
| 跨仓影响明确 | **卷级 Draft**；逐 interface 的 shared/backend/native 细节仍需补齐 |
| P0 例外已登记 | **否**；SolverCore 2D（X-006）与 N-123 HLC 需 ADR/例外登记 |
| ADR | **需要**：SolverCore 2D、N-123 HLC 许可、DXF/DWG/图片依赖、任何 shared 契约新增 |
| Owner 签字 | **无正式签字栏**；Owner 文档/方向批准（第二轮）不覆盖本卷逐项 AIRR |
| CCB/ARB | **未受理/未签** |
| QA（Q1） | **无证据/未签收** |
| 结论（模板词汇） | **Draft / Proposed — 未批准**；不得开工、实现、产品启用或宣称 `supported` |

### 4.2 非宣称

1. 本卷不是 AIRR/ADR/CCB/ARB 批准，不是接口冻结，不是 Owner 对本卷
   逐项 AIRR 的批准，不是人员任命/排期承诺。
2. 本卷不宣称任何能力 `supported`/`full`/已实现/已验证/已对齐；
   registry `doc-explicit`/`doc-implied`/`needs-review` 与 C-C0 `covered`
   都不是能力可用证据。
3. 本卷没有实现代码、没有测试结果、没有真栈证据、没有 Onshape live
   证据；所有 E0–E3 均为目标等级，当前 none。
4. 本卷不改变 v1 默认、`LubanFeatureRpcInterface.interfaceVersion`、
   shared 契约、schema、Gate、Stage、release、能力账本或冻结/bundle。
5. 本卷 12 个 `interfaceId` 全部来自 registry；不是 12 个 RPC 方法、
   不是 12 个 toolId、不是 12 个 F1 特征、不是 12 个已批准能力。
6. `Sketch/wrap` 是 S2 页面合并（sketchWrap/deboss/emboss），不是 F1；
   §3.10 不重复计数，也不把本卷扩展成 Part Studio 特征卷。
7. 任何一行进入实现前，必须按 P0-04/P-13 完成完整 AIRR（含复用矩阵、
   跨仓影响、版本/配对、回滚、P-12 证据计划）并获批准；本卷只提供
   逐 interface 的 Draft/Proposed 口径，不是开工许可。
8. Gate 基线保持：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、能力账本 `full=0`、无 release**；OD-28 不变。

---

*草图 S2-B AIRR 卷（12 项：slot / sketch_fillet / sketch_chamfer / mirror /
pattern_linear / pattern_circular / transform / use / intersection /
insert_dwg_or_dxf / insert_image / wrap）；Draft / Proposed，2026-12-12。
不是批准、不是实现、不是冻结、不是证据、不是产品启用；不改变 v1 默认、
Gate、Stage、release 或能力账本。未修改产品代码/测试/配置/冻结记录；
未运行测试/构建/真栈/发布；未 commit/push/publish。*
