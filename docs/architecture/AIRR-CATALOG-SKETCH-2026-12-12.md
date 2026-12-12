# 草图家族 AIRR-lite / Tool Spec 目录（S1 23 + S2 26 = 49）

> **审计后状态口径（2026-12-12）**：
> - Sketch：detailed 24 来自 AIRR-Sketch（Draft）；独立评审 Conditional/7 blocking，未批准。
> - shared 1.92：`CONTRACT-CHANGE-BOARD` 记录 CCB-20261211-003 为 Approved default-off，
>   而 `INTERFACE-FREEZE-MATRIX` 存在 Proposed/未签条目冲突；在正式冻结记录统一前，
>   本文按“状态冲突未统一、保守视为未冻结”处理，不宣称已冻结。
> - C-C0 JSON 的 `generatedAt` 以 `docs/parity/c0-capability-traceability-matrix.json` 为准；
>   MD 头部时间可能有差异。

> **表头声明：这是 AIRR-lite / Tool Spec 目录，不是完整 AIRR；不替代每特征开工前的
> 完整 AIRR/AIRR 批准。状态：Draft / Proposed（2026-12-12）。**
>
> 本目录逐项登记 `docs/parity/part-studio-interface-registry.json` 中 S1（23）与
> S2（26）共 **49 个草图 interface**，用于后续逐特征 AIRR/Tool Spec 的范围、
> 任务、验收、证据级与开放决策追溯。它不是 AIRR/ADR/CCB/ARB 批准，不是接口
> 冻结，不是实现，不是证据，不是产品启用，不是 Gate/Stage/release 变化，也
> 不代表与 Onshape 已对齐。本文不宣称任何能力 `supported`、已实现、已批准或
> 已验证。
>
> - **AIRR-lite 边界**：本目录只回答“这一行是谁、首切片/后续怎么分、关联哪些
>   任务、目标证据级是什么、还缺什么决策”。完整 AIRR 所需的复用矩阵、跨仓
>   影响、版本/配对、回滚、权限/审计、性能/渲染、旧数据 fixture 等，必须在
>   每行开工前按 `docs/architecture/AIRR-TEMPLATE.md` 单独补齐并获批准。
> - **AIRR 状态口径**：S1 23 行 + `Sketch/rectangle` 共 **24 行**被
>   `docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` 详细草案覆盖，
>   标 `detailed: AIRR-SKETCH`；其余 **25 行**只有本目录行级登记，标
>   `catalog-only; full AIRR before start`。`detailed` 只表示 AIRR-Sketch 对该行
>   有处置（首切片/可选扩展/后续之一），不等于首切片纳入，也不等于批准；
>   AIRR-Sketch 本身仍是 Draft / Proposed。
> - **Gate 基线（不变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
>   Stage 1 未启动、能力账本 `full=0`、无 release**；W0 reviewed=5 / accepted=0；
>   v1 仍是产品默认写路径；shared 1.92 为 Proposed（CCB-20261211-003 未签）。
> - **只写文档**：本文件是本次任务唯一新增文件；未修改产品代码/测试/配置/
>   冻结记录，未 commit/push/publish，未运行测试/构建/真栈/发布命令。
> - **索引说明**：按本次任务授权，本文件不修改 `docs/README.md` 或其他索引；
>   索引登记另行处理。

---

## 2026-12-12 并表后注记

> 本节为 2026-12-12 并表后的追加注记，不重写、不删除上文历史内容。

- **当前权威计数（并表后）**：WBS/P-15 已为 **46 包 / 295 基础 ID + 35 子任务
  = 330 行**；12 个产品级补充包/86 个任务已并入（86 个任务按“1 任务 = 1
  基础 ID”登记，209 + 86 = 295；35 个子任务不变）。本文的 **49 行 = 23 + 26**
  （detailed 24 + catalog-only 25）与 C-C0 **147 行**（120 + detailed 27）
  不因并表改变；并表不升级 C-C0、不产生 AIRR 批准或证据。
- **Owner 第二轮文档/方向批准**：11 份 AIRR 草案卷/索引与 12 包/86 任务已获
  Owner 2026-12-12 第二轮“全部批准”（文档/方向；记录入口
  `docs/architecture/OWNER-APPROVAL-2026-12-12.md` §8）；本文与各 AIRR 原文
  状态仍 Draft/Proposed；不是 CCB/ARB 会签、不是接口冻结、不是 Gate 通过。
- **历史快照**：上文中 **209 基础 ID / 244 行（原 P-15 计数）** 为并表前口径，
  **不是当前状态**；当前基础 ID 总数为 295（含 86 个补充任务），子任务 35，
  合计 330 行。`B-142a 不计入 209 基础 ID` 按“B-142a 是子任务，不计入基础 ID；
  并表后基础 ID 总数为 295”理解。
- **仍未实现/未排期/无证据**：49 行草图 interface（含 24 detailed、25
  catalog-only）与 86 个补充任务均未实现、未排期、无 E2/E3/live 证据；
  `detailed` 只是草案覆盖，不是批准或可开工。
- **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
  能力账本 full=0；无 release；v1 仍是产品默认写路径；新能力 default off。

---

## 0. 计数核对与阅读方法

### 0.1 计数核对（Node 只读 registry + C0 JSON）

核对命令（只读，不写任何生成物）：

```bash
node -e "const r=require('./docs/parity/part-studio-interface-registry.json'); const c=require('./docs/parity/c0-capability-traceability-matrix.json'); const s1=r.interfaces.filter(x=>x.family==='S1'); const s2=r.interfaces.filter(x=>x.family==='S2'); const ids=new Set([...s1,...s2].map(x=>x.interfaceId)); const c0=new Set(c.rows.filter(x=>['S1','S2'].includes(x.family)).map(x=>x.id)); console.log({s1:s1.length,s2:s2.length,total:ids.size,c0total:c0.size,detailed:s1.length+1,catalogOnly:s2.length-1,missingC0:[...ids].filter(x=>!c0.has(x)),missingReg:[...c0].filter(x=>!ids.has(x))});"
```

核对结果：

| 项 | 数值 |
|---|---:|
| S1 interfaceId（registry family=S1） | 23 |
| S2 interfaceId（registry family=S2） | 26 |
| 合计 | **49** |
| C0 矩阵 S1+S2 行 | 49 |
| registry 与 C0 差集（双向） | 0 / 0 |
| `detailed: AIRR-SKETCH` | 24（S1 23 + `Sketch/rectangle`） |
| `catalog-only; full AIRR before start` | 25（S2 26 − `Sketch/rectangle`） |
| 无 detailed 草案、仍待完整 AIRR 的行 | **25** |
| 全部 49 行开工前仍待正式 AIRR/批准 | **49**（`detailed` 只是草案） |

> 结论：**49 = 23 + 26**，全部 interfaceId 均来自 registry，未新增/编造任何
> interfaceId；S1/S2 行与 C0 矩阵一一对应，无缺行、无多行。

### 0.2 字段说明（每节字段的权威口径）

| 字段 | 口径 |
|---|---|
| `interfaceId` | registry 的页面级追踪身份；**不是** RPC 方法、`toolId`、BIS 元素身份或能力状态。不得据此编造不存在的草图页面 ID（创建/提交等内部动作不是 registry 行）。 |
| `family` | `S1` = 23 个草图基础 interface；`S2` = 26 个草图扩展 interface。**S1/S2 不是 F1 实体特征**；F1（33 个实体特征）不在本目录范围。 |
| `name` | 来自 registry 的中文/英文名称；每节标题同时给出序号、interfaceId 与 name，`identity` 行给出 family/registry/status/targetDto/variant。 |
| `首切片/后续` | 来自 AIRR-Sketch 的拟议处置；首切片范围见 §2。 |
| `contract` | C-C1/C-C1a 为工作包级追踪；C-004 为 shared 草图 IR 细任务；C-003b/c/d/e 分别对应身份/端口/历史/manifest；tool spec 流水线为 C-007/C-008/C-010。 |
| `kernel` | C-C0 的 kernel 列：实体/曲线类多为 N-C4，Wrap 为 N-C3，约束/尺寸类为“—”。**草图 2D 求解不经 ACIS**；N-C4 是下游曲线/查询/几何消费映射，2D 求解归 N-C6/NS。 |
| `backend` | B-C5（草图/变量后端 + SolverCore 2D）下的细任务：B-140 IR、B-141 SolverCore 2D 集成、B-142 约束/尺寸、B-142a 区域/端口、B-143 外部引用、B-144 草图补充后端、B-122 变量/表达式。 |
| `UI` | C-C3（草图 UI）下的细任务：C-030 创建、C-031 曲线、C-032 编辑、C-033 约束/尺寸、C-034 外部引用、C-035 补充工具。 |
| `solver` | N-C6（SolverCore 接口与后端）及其 NS-001/002/003/004/007；NS-003（SolveSpace/libslvs）与 NS-004（PlaneGCS）是候选 2D 后端，NS-007 是 2D 语料/benchmark/conformance。 |
| `验收` | registry 的 normal/boundary/failure 摘要；**不是** live 验证结果，也不是 E2/E3 证据。 |
| `证据级` | P-12 的 E0–E3 目标等级（E0 单元、E1 契约/组件、E2 真栈隔离、E3 端到端；E4 本期不要求）。**当前未执行、无证据**；registry 的 `doc-explicit`/`doc-implied`/`needs-review` 不是 E 级。 |
| `AIRR 状态` | `detailed: AIRR-SKETCH` 或 `catalog-only; full AIRR before start`；两者都不是批准。 |
| `开放决策` | 引用 §4 的 OD-01..OD-28，并附行内未决点；OD 是待 Owner/CCB/ARB 结论，不是已选型。 |

> **任务展开说明**：C0 矩阵的 contract/kernel/backend/ui/solver 列是工作包级
> （C-C1/C-C1a、N-C4/N-C3、B-C5、C-C3、N-C6；C0 的 `fine` 列为空）。本目录
> 按 WBS 附录 B/P-05/P-15 展开到细任务（C-004、C-003b/c/d/e、B-140..B-144/
> B-142a/B-122、C-030..C-035、NS-001/002/003/004/007），**不改变 C0 的
> family/scope/验收**，也不新增 WBS 基础任务 ID。若展开与 C0 的工作包口径
> 冲突，以 C0 的工作包和 WBS 的细任务原文为准，并登记为 OD-22/OD-23。

## 1. 基线与来源

### 1.1 必读输入（只读）

- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与
  `docs/parity/c0-capability-traceability-matrix.json`（S1/S2 任务列与验收）。
- `docs/parity/part-studio-interface-registry.json`（49 行 interfaceId/名称/
  evidenceStatus/acceptance/targetDto/variant；Node 只读）。
- `docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`（S1 23 +
  `Sketch/rectangle` 的详细草案；首切片范围/验收/DTO/证据/开放决策）。
- `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`（B-C5；
  B-140..B-144 + B-142a + B-122；SolverCore 2D 依赖 NS-001/002/003/004/007）。
- `docs/superpowers/specs/2026-12-11-p13-feature-airr-program.md`（逐特征
  AIRR/Tool Spec 流程；每 interface 独立 AIRR 行）。
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`（并表后
  295+35 = 330 任务归位；本文写作时为 209+35 = 244；B-142a 子任务；C-C3 槽位）。
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（WBS 附录 A/B：
  B-140..B-144、B-142a、B-122、C-030..C-035、NS-001..012、N-C4/N-C6）。
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E0–E3 定义、
  supported 判据、独立 runner/QA 签收、证据记录 schema）。

### 1.2 不改变的基线

- v1 产品默认草图路径（`getSketch`/`listSketches`、
  `insertSketch`/`updateSketch`/`deleteSketch`）逐字不变；v2 草图契约/
  1.92 sketch owner/ports/投影/R2/web 诊断入口均 default off。
- 不改变 `LubanFeatureRpcInterface.interfaceVersion`（工作树 1.92.0）、
  包 semver、冻结/bundle、能力账本、Gate/Stage/release。
- 不新增 RPC 方法、不新增第二套草图写 API、不新增第二套 undo/选择/工具族。

## 2. 范围边界：首切片、后续与 S1/S2/F1 区分

### 2.1 首切片（拟议，D-VS1-08 未决）

首切片只做：

| 能力 | 首切片范围 | 明确不做 |
|---|---|---|
| 基础实体 | `line`、`rectangle`、`circle`、`arc` 四工具；`point` 作为顶点身份结构必需（独立 Point 工具可选、不计入 C-030 四工具）；实体支持 construction 标记 | 样条/Bezier/椭圆/椭圆弧/圆锥/多边形/槽/文本/图片/DXF/Wrap |
| 基础约束（6 类必需） | `coincident`、`horizontal`、`vertical`、`equal`、`fix`、`tangent` | 可选扩展（concentric/midpoint/parallel/perpendicular）不计入出口；curvature/flow/normal/pierce/symmetric/automatic_inferencing/quadrant 后续 |
| 尺寸 | 4 工具语义 / 5 子族：`horizontal`、`vertical`、`radius`、`diameter`、`angle`；仅字面 nominal | `minimumDistance`、`arcLength`、`splinePoint`、`sketchToPlane`、`centerline`、`conicRho` 后续；表达式/变量后续 |
| 区域 | 单外环（矩形或圆）必需；单孔洞仅边界测试、不阻塞 | 多外环/共享边/自交处理后续 |
| 事务/读回 | 一次编辑批次 = 一个 `EditTxn`/一个用户可见 undo；保存/重开/冷重建一致 | 迁移/回填、产品入口/default 翻转、发布 |
| 外部引用 | 不做 | `Sketch/use`、`Sketch/intersection`、`Sketch/pierce` 及 bodyEdge/bodyFace 投影后续 |
| 复杂曲线/文本/DXF | 不做 | `spline`、`bezier`、`ellipse`、`elliptical-arc`、`conic`、`polygon`、`slot`、`text`、`image`、DXF/DWG、`wrap` 后续 |
| 草图编辑工具 | 不做 | trim/extend/split/offset/mirror/pattern/fillet/chamfer/transform 后续 |
| 表达式/变量 | 最小/否 | 完整表达式、变量表、`variableId`、驱动/从动策略后续 |
| 特征消费 | 不做 | extrude/revolve/sweep/loft 等另立 AIRR；本目录只定义 region/身份边界 |

### 2.2 S1/S2 与 F1 的边界

- **S1 = 23 个草图基础 interface**：5 个实体（point/line/circle/arc/spline）+
  16 个 §3.5.2 约束 + automatic inferencing + quadrant。
- **S2 = 26 个草图扩展 interface**：rectangle/ellipse/elliptical-arc/conic/
  polygon/bezier/text/midpoint-line/spline_control_point/construction +
  trim/extend/sketch-split/offset/slot/sketch_fillet/sketch_chamfer/mirror/
  pattern_linear/pattern_circular/transform + use/intersection/
  insert_dwg_or_dxf/insert_image/wrap。
- **F1 = 33 个实体特征 interface**（extrude/revolve/sweep/loft/fillet/shell
  等）是独立 family，不在本目录；不得把 S2 草图扩展误当 F1 实体特征，也不得
  把 F1 行混入本目录的 49 行计数。
- `Sketch/wrap` 在 registry 中归 S2（§3.7.14 页面合并 `sketchWrap`/`deboss`/
  `emboss` variant），不是 F1 行；`§3.10` 的 Part Studio Wrap 目标不重复计数。

## 3. 任务 ID 词典（只使用 WBS/P-05/P-15 已定义 ID）

| ID | 层级 | 含义 | 来源 |
|---|---|---|---|
| C-C1 | 工作包 | registry/契约/manifest/MCP schema | WBS 附录 A |
| C-C1a | 工作包 | 特征树契约架构（非本目录主体） | WBS 附录 A |
| C-004 | 细任务 | shared 契约：草图 IR | WBS 附录 B |
| C-003b | 细任务 | 身份/引用：FeatureInstanceId/SketchId/RegionId/TopologyRef/OutputRef | WBS 附录 B |
| C-003c | 细任务 | 端口/输出/OutputRevision/多输出契约 | WBS 附录 B |
| C-003d | 细任务 | 历史/特征树：9 类/5 态/typed rows/deferred/undo | WBS 附录 B |
| C-003e | 细任务 | manifest/registry：126 行和解/freeze/tool spec/MCP schema | WBS 附录 B |
| C-007/C-008/C-010 | 细任务 | manifest/tool spec schema、生成类型/parser/表单/DSL、PS tool spec 流水线 | WBS 附录 B |
| B-C5 | 工作包 | 草图/变量后端 + SolverCore 2D | WBS 附录 A |
| B-140 | 细任务 | Sketch IR 消费/序列化 | WBS 附录 B |
| B-141 | 细任务 | SolverCore 2D 集成（草图） | WBS 附录 B |
| B-142 | 细任务 | 约束/尺寸 | WBS 附录 B |
| B-142a | 子任务 | 区域/轮廓求值与端口（P-05 子任务，不计入基础 ID；并表前 209、并表后 295） | WBS/P-15 |
| B-143 | 细任务 | 外部引用 bodyEdge/bodyFace/PIERCE/INTERSECTED | WBS 附录 B |
| B-144 | 细任务 | 草图补充后端（sketch fillet/chamfer/Use/Intersection/Insert Image/Wrap/pattern variants/text） | WBS 附录 B |
| B-122 | 细任务 | Variables/expressions | WBS 附录 B |
| C-C3 | 工作包 | 草图 UI | WBS 附录 A |
| C-030 | 细任务 | 草图创建工具（line/rect/circle/arc/polygon） | WBS 附录 B |
| C-031 | 细任务 | 草图 spline/bezier/slot/text/ellipse/conic | WBS 附录 B |
| C-032 | 细任务 | 草图编辑工具（trim/extend/split/offset/mirror/pattern/transform/DXF） | WBS 附录 B |
| C-033 | 细任务 | 草图约束/尺寸 UI | WBS 附录 B |
| C-034 | 细任务 | 草图外部引用 UI | WBS 附录 B |
| C-035 | 细任务 | 草图补充工具（sketch fillet/chamfer/Use/Intersection/Insert Image/Wrap/pattern variants/text） | WBS 附录 B |
| N-C4 | 工作包 | 查询/网格/拓扑/曲线/钣金支撑 | WBS 附录 A |
| N-C3 | 工作包 | 混合/抽壳/偏置/局部编辑/变形/修复（含 HLC wrap） | WBS 附录 A |
| N-C6 | 工作包 | SolverCore 接口与后端（`ConstraintSolver.h` + `SketchSolver.h`/`MateSolver.h`） | WBS 附录 A |
| N-C7 | 工作包 | SolverCore 一致性/自研/交付 | WBS 附录 A |
| NS-001 | 细任务 | SolverCore 接口架构 | WBS 附录 B |
| NS-002 | 细任务 | Solver op 协议/版本/gate/握手 | WBS 附录 B |
| NS-003 | 细任务 | 2D 后端 SolveSpace/libslvs（候选） | WBS 附录 B |
| NS-004 | 细任务 | 2D 后端 PlaneGCS（候选） | WBS 附录 B |
| NS-007 | 细任务 | 2D solver 语料/benchmark/conformance | WBS 附录 B |

> 本目录不新增基础任务 ID；B-142a 是 P-05 子任务，C-003b/c/d/e 与 C-007/
> C-008/C-010 是 WBS 已定义细任务。若发现 B-144/UI 标签未覆盖某项，登记为
> OD-22/OD-23，不得在实现时自造新 ID。

## 4. 证据级、状态与开放决策登记

### 4.1 证据级（P-12）

| 级别 | 含义 | 本目录用法 |
|---|---|---|
| E0 | 单元/纯函数/契约 | shared 严格 parser/validator、IR、region 纯函数 |
| E1 | 契约/组件/StandaloneDb | FeatureOp/RPC 契约、native op 单测、StandaloneDb |
| E2 | 真栈隔离 | 真实服务/iModel/IPC/native；SolverCore conformance/真实后端 |
| E3 | 端到端 | 真实 UI/工具/Agent 流程；jsdom 不算 |
| E4 | 工业/发布 | 本期不要求；无 release |

**规则**：E1 StandaloneDb 不是真栈，不能替代 E2/E3；`supported` 必须附不可
伪造的 E2/E3 真栈证据；缺 E2/E3 最高只能 `partial`/`draft`/`gated`；E2/E3
由 Q1 或独立 runner 执行并签收，实现 Owner 不能自证。本目录所有行**当前
证据均为 none（未执行）**。

### 4.2 开放决策登记（OD-01..OD-28，均未决）

| ID | 开放决策 | 关联 |
|---|---|---|
| OD-01 | 产品路径 D-VS1-01：首切片按“v1 产品路径 + v2 影子”还是 v2 产品化；v1 是否仍唯一产品默认。 | AIRR-Sketch §18.1 |
| OD-02 | 首切片范围 D-VS1-08：line/rectangle/circle/arc + 6 必需约束 + 尺寸 + 单外环是否为最终清单；point 独立工具、polygon、4 类可选约束是否纳入。 | AIRR-Sketch §18.2 |
| OD-03 | Region 边界：只做单外环，还是必须包含孔洞/多外环/共享边；区域算法与特征端口由谁 freeze。 | AIRR-Sketch §18.3 |
| OD-04 | 延后项确认：外部引用、复杂样条/Bezier/圆锥/椭圆、表达式/变量、编辑工具是否接受延后；最小表达式是否只允许字面 nominal。 | AIRR-Sketch §18.4 |
| OD-05 | SolverCore 2D 主后端选 NS-003（SolveSpace/libslvs）还是 NS-004（PlaneGCS）；选择标准/benchmark/回退策略由谁批准。 | AIRR-Sketch §18.5 |
| OD-06 | SolverCore 治理：X-006 native 接口 ADR、版本握手、op count 绑定、例外登记与 Owner。 | AIRR-Sketch §18.6 |
| OD-07 | 约束语义：NR-008/NR-009（ConstraintType/绑定）未决时，6 必需约束与 4 可选约束能否进入首切片；registry `paramsVersion: 0` 如何推进。 | AIRR-Sketch §18.7 |
| OD-08 | 契约新增：首切片是否确实不需要新增 shared 字段/错误码；若需要，哪些 additive、由哪个 CCB 受理、版本如何 bump。 | AIRR-Sketch §18.8 |
| OD-09 | 身份分配：`sketchId`/entity/vertex/constraint/`RegionId` 的 Naming 时机、冲突处理、tombstone、读时零合成规则是否冻结。 | AIRR-Sketch §18.9 |
| OD-10 | 尺寸策略：5 子族单位/公差/驱动/从动语义；`angle` 的 branch（acute/obtuse/directed）与 tolerance 适用性。 | AIRR-Sketch §18.10 |
| OD-11 | 历史/ports 读回：首切片是否要求 1.92 typed history/ports 读回，还是只要求 Track A/B 读面；`getHistoryTree` 保持 default-off 是否可接受。 | AIRR-Sketch §18.11 |
| OD-12 | 特征消费边界：extrude 等是否另立 AIRR；`RegionRefV2`/`OutputRef` 在首切片只定义形状、不实现消费是否接受。 | AIRR-Sketch §18.12 |
| OD-13 | undo 语义：设计提交与 output 生成是否必须同事务/同一 undo；`SKETCH_V2_OUTPUT_UNDO_GROUP` 与 `SKETCH_V2_OUTPUT_MODE` 同批 on 是否作为验收前提。 | AIRR-Sketch §18.13 |
| OD-14 | 错误码/幂等：首切片冻结哪些稳定码（`sketch/base-stale`、`sketch/solver-unavailable`、`sketch/idempotency-*` 等）；与 legacy 错误文本如何并存。 | AIRR-Sketch §18.14 |
| OD-15 | 权限模型：写租约/ACL/session 边界；AI actor 与人工 actor 的 HITL 阈值；哪些操作必须二次确认。 | AIRR-Sketch §18.15 |
| OD-16 | 证据门槛：E2/E3 最低通过标准；registry `paramsVersion` 推进所需证据；Onshape live 对照的合规环境与采集范围。 | AIRR-Sketch §18.16 |
| OD-17 | 许可：D10 短期 GPL/LGPL 姿态是否适用于本切片；正式发布/on-prem 前谁负责 Legal；是否允许继续用 libslvs 做 2D 过渡。 | AIRR-Sketch §18.17 |
| OD-18 | 版本/冻结：首切片是否维持 `interfaceVersion 1.92.0` 不动；何时 bump/bundle/freeze；release 是否仍为零。 | AIRR-Sketch §18.18 |
| OD-19 | AI 工具 D-VS1-13：确认首切片不含 AI 写工具；最小只读包装边界/是否计入验收；X-007 manifest/MCP schema 何时冻结。 | AIRR-Sketch §18.19 |
| OD-20 | 回滚/迁移：确认首切片无回填/迁移；旧文档长期 fail-closed 是否接受；native/backend 配对回滚由谁执行、如何验证。 | AIRR-Sketch §18.20 |
| OD-21 | catalog-only 行的完整 AIRR 前置：每行开工前必须完成 `AIRR-TEMPLATE.md` 全节 + 复用矩阵 + 跨仓影响 + 回滚 + P-12 证据计划；本目录不是 AIRR。 | P-13/P0-04 |
| OD-22 | 任务范围缺口：B-144 的 WBS 括号未点名 trim/extend/split/offset/mirror/transform/slot/DXF；需 WBS/P-05 明确归属，不得实现时自造任务 ID。 | WBS B-144/P-05 |
| OD-23 | UI 任务标签缺口：C-030 未逐字点名 point/midpoint-line；C-031 未逐字点名 elliptical-arc/spline_control_point；C-032/C-035 对 DXF/text/pattern 有重叠；需 UI 任务级确认。 | WBS C-030..C-035 |
| OD-24 | kernel 列语义：C0 的 N-C4 是下游曲线/查询/几何消费映射，不是“草图 2D 用 ACIS”；需在 C0 生成器/说明中确认，避免误读。 | C0/AIRR-Sketch §6 |
| OD-25 | family 边界：S1/S2 与 F1 不混用；`Sketch/wrap` 作为 S2 页面合并，不新增 F1 行；需 registry freeze 时确认。 | registry/C0 |
| OD-26 | `doc-implied`/`needs-review` 行：auto inferencing/quadrant/sketch fillet/chamfer 等需 live 证据；NR-004/005/006/008/009/010 决议前不得冻结语义或推进 `paramsVersion`。 | registry/P-12 |
| OD-27 | 证据映射：`doc-explicit`/`doc-implied`/`needs-review` 不是 E0–E3；C0/CAPABILITY-LEDGER 行级 crosswalk 未完成，需 P-12 §5 补齐。 | P-12 §5 |
| OD-28 | Gate/release 不变：本目录不改变 G0 NO-GO/G1 0/15/full=0/无 release；任何 `supported` 声明必须另行证据与批准。 | 全局 |

## 5. 49 接口索引（计数核对表）

> `AIRR` 列的 `detailed` = `detailed: AIRR-SKETCH`；`catalog-only` =
> `catalog-only; full AIRR before start`。每行的完整字段见 §6/§7。

| # | interfaceId | family | name | 首切片/后续 | AIRR |
|---:|---|---|---|---|---|
| 1 | `Sketch/point` | S1 | 点 (Point) | 首切片：结构顶点；工具可选 | detailed |
| 2 | `Sketch/line` | S1 | 线 (Line) | 首切片：四工具之一 | detailed |
| 3 | `Sketch/circle` | S1 | 圆 (Circle) | 首切片：四工具之一 | detailed |
| 4 | `Sketch/arc` | S1 | 弧 (Arc) | 首切片：四工具之一 | detailed |
| 5 | `Sketch/spline` | S1 | 样条 (Spline) | 后续：复杂曲线 | detailed |
| 6 | `Sketch/coincident` | S1 | 重合 (Coincident) | 首切片：6 约束之一 | detailed |
| 7 | `Sketch/concentric` | S1 | 同心 (Concentric) | 可选扩展；不计出口 | detailed |
| 8 | `Sketch/curvature` | S1 | 曲率 (Curvature) | 后续：G2 连续性 | detailed |
| 9 | `Sketch/equal` | S1 | 相等 (Equal) | 首切片：6 约束之一 | detailed |
| 10 | `Sketch/fix` | S1 | 固定 (Fix) | 首切片：6 约束之一 | detailed |
| 11 | `Sketch/flow` | S1 | 流连续 (Flow) | 后续：G3 连续性 | detailed |
| 12 | `Sketch/horizontal` | S1 | 水平 (Horizontal) | 首切片：6 约束之一 | detailed |
| 13 | `Sketch/midpoint` | S1 | 中点 (Midpoint) | 可选扩展；不计出口 | detailed |
| 14 | `Sketch/normal` | S1 | 法向 (Normal) | 后续 | detailed |
| 15 | `Sketch/parallel` | S1 | 平行 (Parallel) | 可选扩展；不计出口 | detailed |
| 16 | `Sketch/perpendicular` | S1 | 垂直 (Perpendicular) | 可选扩展；不计出口 | detailed |
| 17 | `Sketch/pierce` | S1 | 穿透 (Pierce) | 后续：外部引用 | detailed |
| 18 | `Sketch/symmetric` | S1 | 对称 (Symmetric) | 后续 | detailed |
| 19 | `Sketch/tangent` | S1 | 相切 (Tangent) | 首切片：6 约束之一 | detailed |
| 20 | `Sketch/vertical` | S1 | 竖直 (Vertical) | 首切片：6 约束之一 | detailed |
| 21 | `Sketch/dimension` | S1 | 尺寸 (Dimension) | 首切片：4 工具/5 子族 | detailed |
| 22 | `Sketch/automatic_inferencing` | S1 | 自动推断约束 | 后续 | detailed |
| 23 | `Sketch/quadrant` | S1 | 象限 (Quadrant) | 后续 | detailed |
| 24 | `Sketch/rectangle` | S2 | 矩形 (Rectangle) | 首切片：四工具之一 | detailed |
| 25 | `Sketch/ellipse` | S2 | 椭圆 (Ellipse) | 后续：复杂曲线 | catalog-only |
| 26 | `Sketch/elliptical-arc` | S2 | 椭圆弧 (Elliptical Arc) | 后续：复杂曲线 | catalog-only |
| 27 | `Sketch/conic` | S2 | 圆锥曲线 (Conic) | 后续：复杂曲线 | catalog-only |
| 28 | `Sketch/polygon` | S2 | 多边形 (Polygon) | 后续：复杂曲线 | catalog-only |
| 29 | `Sketch/bezier` | S2 | Bezier | 后续：复杂曲线 | catalog-only |
| 30 | `Sketch/text` | S2 | 文本 (Text) | 后续：文本 | catalog-only |
| 31 | `Sketch/midpoint-line` | S2 | 中点线 (Midpoint Line) | 后续 | catalog-only |
| 32 | `Sketch/spline_control_point` | S2 | 样条控制点 (Spline Point) | 后续 | catalog-only |
| 33 | `Sketch/construction` | S2 | 构造几何 (Construction) | 后续；首切片仅实体标记 | catalog-only |
| 34 | `Sketch/trim` | S2 | 修剪 (Trim) | 后续：编辑工具 | catalog-only |
| 35 | `Sketch/extend` | S2 | 延伸 (Extend) | 后续：编辑工具 | catalog-only |
| 36 | `Sketch/sketch-split` | S2 | 草图分割 (Sketch Split) | 后续：编辑工具 | catalog-only |
| 37 | `Sketch/offset` | S2 | 偏移 (Offset) | 后续：编辑工具 | catalog-only |
| 38 | `Sketch/slot` | S2 | 槽 (Slot) | 后续：复杂曲线 | catalog-only |
| 39 | `Sketch/sketch_fillet` | S2 | 草图圆角 (Sketch Fillet) | 后续：编辑工具 | catalog-only |
| 40 | `Sketch/sketch_chamfer` | S2 | 草图倒角 (Sketch Chamfer) | 后续：编辑工具 | catalog-only |
| 41 | `Sketch/mirror` | S2 | 草图镜像 (Sketch Mirror) | 后续：编辑工具 | catalog-only |
| 42 | `Sketch/pattern_linear` | S2 | 线性草图阵列 | 后续：编辑工具 | catalog-only |
| 43 | `Sketch/pattern_circular` | S2 | 圆周草图阵列 | 后续：编辑工具 | catalog-only |
| 44 | `Sketch/transform` | S2 | 变换草图 (Transform Sketch) | 后续：编辑工具 | catalog-only |
| 45 | `Sketch/use` | S2 | Use | 后续：外部引用 | catalog-only |
| 46 | `Sketch/intersection` | S2 | 交线 (Intersection) | 后续：外部引用 | catalog-only |
| 47 | `Sketch/insert_dwg_or_dxf` | S2 | 插入 DXF/DWG | 后续 | catalog-only |
| 48 | `Sketch/insert_image` | S2 | 插入图片 (Insert Image) | 后续 | catalog-only |
| 49 | `Sketch/wrap` | S2 | 包覆 (Wrap) | 后续 | catalog-only |

## 6. S1 基础草图（23 行）

### S1-01 `Sketch/point` — 点 (Point)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchPointTarget`；variant —。
- **首切片/后续**: 首切片：顶点身份结构必需；独立 `Sketch.Point` 工具可选、不属 C-030 四工具、不计入出口。后续：独立 Point 工具与更多定位方式。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e（身份/端口/历史/manifest）。tool spec：C-007/C-008/C-010（全局）。
- **kernel**: N-C4（C0 口径；N-124/125/130/131 曲线/查询）；草图 2D 不经 ACIS，求解走 N-C6。
- **backend**: B-C5 → B-140（IR）/B-141（求解引用）；region 关联 B-142a。
- **UI**: C-C3 → C-030（点作为顶点/工具辅助；独立 Point 工具不属 C-030 四工具）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：创建 `{id:1,x:0,y:0}` 并被线/圆/弧引用（§3.1）；边界：无初值 `{id:1}`，求解器补初始猜测；失败：重复 id、悬空引用、或约束引用了非点实体必须拒绝。
- **证据级**: 目标 E0/E1（契约）+ E2（真栈后端/SolverCore）+ E3（UI）；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（`docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` §2.2；Draft/Proposed，不是批准）。
- **开放决策**: OD-02/OD-09/OD-23；行内：独立 Point 工具是否纳入出口；无初值时的 seed/初始猜测策略。

### S1-02 `Sketch/line` — 线 (Line)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchLineTarget`；variant —。
- **首切片/后续**: 首切片：四工具之一（必需；单段/链式）。后续：切线弧切换等完整变体。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；区域端口 C-003c。
- **kernel**: N-C4（C0；N-124/125/130/131）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合链 region B-142a。
- **UI**: C-C3 → C-030。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两点创建线；输入长度后求解（§3.4.1）；边界：连续 3 段链；构造线；失败：端点悬空/非 point 引用。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-02/OD-09/OD-24；行内：链式创建与切线弧切换是否首切片；即时长度输入默认。

### S1-03 `Sketch/circle` — 圆 (Circle)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchCircleTarget`；variant `centerPoint; threePoint`。
- **首切片/后续**: 首切片：四工具之一（圆心+半径）。后续：三点圆及更多变体。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a。
- **UI**: C-C3 → C-030。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：圆心+半径创建圆；三点圆创建（§3.4.2）；边界：半径待解算；直径输入；失败：圆心悬空/非 point；半径 ≤0。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-02/OD-09；行内：三点圆变体是否首切片；直径输入优先级。

### S1-04 `Sketch/arc` — 弧 (Arc)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchArcTarget`；variant `centerPoint; threePoint; tangent`。
- **首切片/后续**: 首切片：四工具之一（圆心弧/三点弧）。后续：相切弧切换等完整变体。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；与线组合的 region 端口 C-003c。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；与线组合闭合 B-142a。
- **UI**: C-C3 → C-030。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：四分之一弧；负扫掠；三点弧；相切弧（§3.4.3）；边界：半径/角度待解算；失败：圆心非 point；sweep=0。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-02/OD-09；行内：相切弧切换与负扫掠符号约定。

### S1-05 `Sketch/spline` — 样条 (Spline)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchSplineTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：复杂曲线；闭合/周期样条、控制点/手柄约束。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；区域端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-031。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：4 点 Bezier；多点样条；闭合样条（§3.4.4）；边界：拖动手柄；Spline point 增加控制点；失败：点数不足；控制点悬空；周期样条未支持时必须显式拒收。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-21/OD-24；行内：周期/闭合样条边界；控制点身份与 degree 上限。

### S1-06 `Sketch/coincident` — 重合 (Coincident)
- **identity**: family S1；registry **`needs-review`**；targetDto `CoincidentTarget`；variant —；NR-006/008/009。
- **首切片/后续**: 首切片：6 约束之一（必需）。后续：多选“每对实体”配对规则与平面用例。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0 无 kernel 列；2D 求解 N-C6/NS；无 ACIS op）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两点重合、点在线上、点在圆/弧上（§3.2）；边界：3 个点连续重合；点+平面；失败：arc+arc 直接重合（端点配对歧义）；悬空引用。
- **证据级**: 目标 E0/E1+E2+E3；E0/E1 前需 NR-008/009 决议；当前 none。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed；绑定语义未锁定）。
- **开放决策**: OD-07/OD-02/OD-26；行内：NR-008/009 绑定规则；arc+arc 端点配对歧义。

### S1-07 `Sketch/concentric` — 同心 (Concentric)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 可选扩展；不计入首切片出口。后续：按 Owner 扩围。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两个圆共享圆心后求解保持同心；边界：选择集恰好 2 个圆/弧，其它数量不满足；规格无数值上限，live 验证待做；失败：非圆/弧实体或悬空引用。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为可选扩展；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：2 个圆/弧的绑定；与 equal 的组合语义。

### S1-08 `Sketch/curvature` — 曲率 (Curvature)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：G2 连续性约束。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142（后续）。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条曲线建立 G2 曲率连续约束并求解；边界：恰好 2 条曲线；连续性固定 G2；无数值上限/live 验证待做；失败：曲线类型不支持 G2 或引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-07/OD-21；行内：G2 判定与数值容差；曲线类型支持边界。

### S1-09 `Sketch/equal` — 相等 (Equal)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：6 约束之一（必需）。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条线等长；两个弧/圆等半径；边界：恰好 2 个同型实体，混合类型不满足定义；失败：实体类型不匹配或引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：同型实体判定；与 dimension 驱动冲突。

### S1-10 `Sketch/fix` — 固定 (Fix)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：6 约束之一（必需）。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：固定一条线后其自由度被移除；边界：恰好 1 个实体，多选不满足定义；失败：悬空引用或非草图实体。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：Fix 的持久表达（约束 vs 状态）；多选拒绝。

### S1-11 `Sketch/flow` — 流连续 (Flow)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：G3 流连续约束。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142（后续）。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条满足控制点条件的曲线建立 G3 流连续约束；边界：恰好 2 条曲线；控制点不足时不得建立；失败：控制点不足、曲线类型不支持或引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-07/OD-21；行内：G3 控制点条件；与 curvature 的叠加。

### S1-12 `Sketch/horizontal` — 水平 (Horizontal)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：6 约束之一（必需）。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：一条线变为水平；两个点变为水平；边界：仅接受 1 条线或 2 个点，其它组合不满足定义；失败：非线/点引用或悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：点集水平的 2 点绑定；与垂直/平行冲突诊断。

### S1-13 `Sketch/midpoint` — 中点 (Midpoint)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 可选扩展；不计入首切片出口。后续：按 Owner 扩围。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：点+线建立中点约束；3 点建立中点关系；边界：仅接受 2 或 3 个引用；失败：实体类型不匹配或引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为可选扩展；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：2 vs 3 引用语义；与 symmetric 的组合。

### S1-14 `Sketch/normal` — 法向 (Normal)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：曲线/平面法向语义。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；外部引用相关加 C-003b（TopologyRef）。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142；外部引用依赖 B-143（后续）。
- **UI**: C-C3 → C-033；外部引用相关 C-034（后续）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：线与曲线建立法向约束；曲线与平面建立法向约束；边界：恰好 2 个实体/平面引用；失败：引用类型不支持法向关系或悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-07/OD-21；行内：曲线/平面法向的引用类型；外部引用依赖。

### S1-15 `Sketch/parallel` — 平行 (Parallel)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 可选扩展；不计入首切片出口。后续：按 Owner 扩围。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条线平行；三条线同时平行；边界：至少 2 条线；规格未给数量上限，live 验证待做；失败：非线实体或悬空引用。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为可选扩展；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：3 条以上线的约束图；冗余诊断。

### S1-16 `Sketch/perpendicular` — 垂直 (Perpendicular)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 可选扩展；不计入首切片出口。后续：按 Owner 扩围。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条线建立垂直约束；边界：恰好 2 条线；失败：非线实体或悬空引用。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为可选扩展；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：两线绑定；与 parallel 互斥诊断。

### S1-17 `Sketch/pierce` — 穿透 (Pierce)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：依赖外部引用。
- **contract**: C-C1/C-C1a；C-004；C-003b（TopologyRef）；C-003b/c/d/e。
- **kernel**: —（C0 无 kernel 列；外部引用依赖 N-103/N-124，经 B-143）。
- **backend**: B-C5 → B-141/B-142/B-143。
- **UI**: C-C3 → C-033/C-034。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：草图点与外部曲线交点建立穿透约束；边界：点/曲线 + 外部曲线，外部曲线必须存在；无数值上限/live 验证待做；失败：外部曲线缺失、不可求交或引用悬空。
- **证据级**: 目标 E0/E1+E2（外部引用真栈）+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-07/OD-21；行内：外部曲线存在性/求交；TopologyRef 持久化。

### S1-18 `Sketch/symmetric` — 对称 (Symmetric)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：依赖轴对称工作流。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142（后续）。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条线关于草图线对称；两个圆关于平面/边对称；边界：恰好 3 个引用（2 实体 + 轴）；失败：实体不同型、轴无效或引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-04/OD-07/OD-21；行内：轴选择（线/平面/边）；3 引用绑定。

### S1-19 `Sketch/tangent` — 相切 (Tangent)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：6 约束之一（必需）。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两条曲线建立相切约束；曲线与平面建立相切约束；边界：恰好 2 个实体/平面引用；失败：引用类型不支持相切或悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：相切点选择/端点配对；曲线-平面语义。

### S1-20 `Sketch/vertical` — 竖直 (Vertical)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：6 约束之一（必需）。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：一条线变为竖直；两个点变为竖直；边界：仅接受 1 条线或 2 个点，其它组合不满足定义；失败：非线/点引用或悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-07/OD-02；行内：点集垂直的 2 点绑定；与水平冲突诊断。

### S1-21 `Sketch/dimension` — 尺寸 (Dimension)
- **identity**: family S1；registry `doc-explicit`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：4 工具语义 / 5 子族（horizontal/vertical/radius/diameter/angle）；仅字面 nominal。后续：minimumDistance/arcLength/splinePoint/sketchToPlane/centerline/conicRho、表达式/变量。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；表达式后续 C-003b（variableId 未决）。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142；表达式/变量后续 B-122。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两点间水平距离；圆直径；两线夹角（§3.5.2）；边界：1–2 个实体/平面；单线距离与弧长尺寸不得携带 Tolerance（§2.5.6）；完整类型×Tolerance 矩阵未冻结；失败：引用数量/类型不匹配、尺寸类型不支持，或对不可容差类型设置 Tolerance。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）；B-122 表达式另计。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2；Draft/Proposed）。
- **开放决策**: OD-10/OD-08/OD-04；行内：5 子族单位/公差/驱动；angle branch；表达式后续。

### S1-22 `Sketch/automatic_inferencing` — 自动推断约束 (Automatic Inferencing)
- **identity**: family S1；registry `doc-implied`；targetDto `SketchConstraintTarget`（auto-inferred；无专用 DTO）；variant —。
- **首切片/后续**: 首切片：不做。后续：推断策略/开关/阈值。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142（后续）。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：绘制一条接近水平的线后，求解草图中出现对应的自动水平约束；边界：自动推断的开关/阈值在规格中未给出，live 验证待做；失败：自动推断产生不可求解约束时必须显式报求解失败，不得静默丢弃约束。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-26/OD-07/OD-21；行内：推断开关/阈值；不得静默丢弃；doc-implied live 证据。

### S1-23 `Sketch/quadrant` — 象限 (Quadrant)
- **identity**: family S1；registry `doc-implied`；targetDto `SketchConstraintTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：自动关系/触发规则。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: —（C0；2D 求解 N-C6/NS）。
- **backend**: B-C5 → B-141/B-142（后续）。
- **UI**: C-C3 → C-033。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：绘制/约束圆或弧后，象限关系被自动维护并在求解结果中可见；边界：Quadrant 的精确选择/触发规则未在规格中给出，live 验证待做；失败：圆/弧引用失效或象限关系不可求解时必须 fail closed。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 标为后续；Draft/Proposed）。
- **开放决策**: OD-26/OD-07/OD-21；行内：触发规则；自动关系持久化；doc-implied live 证据。

## 7. S2 草图扩展（26 行）

### S2-01 `Sketch/rectangle` — 矩形 (Rectangle)
- **identity**: family S2；registry `doc-explicit`；targetDto `RectangleTarget`；variant `corner; centerPoint; aligned`。
- **首切片/后续**: 首切片：四工具之一（由 D-VS1-08 引入）。后续：三种模式/ALT 正方形等变体完整冻结。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a。
- **UI**: C-C3 → C-030。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：三种模式分别创建矩形；即时输入长/宽；ALT 约束为正方形（§3.6.1）；边界：aligned 模式必须提供垂直距离；square 与不等长/宽输入不得同时生效；失败：角点重合、边退化、或 aligned 缺垂直距离必须拒绝。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `detailed: AIRR-SKETCH`（§2.2 跨 family 追加表；Draft/Proposed）。
- **开放决策**: OD-02/OD-09/OD-10；行内：三模式/ALT 正方形变体是否首切片；corner/center/aligned 默认。

### S2-02 `Sketch/ellipse` — 椭圆 (Ellipse)
- **identity**: family S2；registry `doc-explicit`；targetDto `EllipseTarget`；variant —。
- **首切片/后续**: 首切片：不做（复杂曲线）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-031。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：主/次轴绘制；即时直径；主轴旋转（§3.6.2）；边界：半径 >0；主/次轴重合退化为圆，应引导使用圆工具；无数值上限/live 验证待做；失败：半径 ≤0；主/次轴退化。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-09/OD-24；行内：长短轴退化/旋转；与 circle 工具引导；live 证据。

### S2-03 `Sketch/elliptical-arc` — 椭圆弧 (Elliptical Arc)
- **identity**: family S2；registry `doc-explicit`；targetDto `EllipticalArcTarget`；variant —。
- **首切片/后续**: 首切片：不做（复杂曲线）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；与线组合 region B-142a（后续）。
- **UI**: C-C3 → C-031（WBS 未逐字点名；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：起止点定椭圆弧；轴/象限吸附；即时主/次轴直径（§3.6.3）；边界：起止点必须不同且位于构造椭圆上；失败：起止点相同、点不在构造椭圆上、半径非法。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-23/OD-24；行内：构造椭圆临时对象与删除；起止点吸附；UI 任务标签。

### S2-04 `Sketch/conic` — 圆锥曲线 (Conic)
- **identity**: family S2；registry `doc-explicit`；targetDto `ConicTarget`；variant —。
- **首切片/后续**: 首切片：不做（复杂曲线；conic/conicRho gate pending）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-031。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：rho <0.5 / =0.5 / >0.5；即时 rho 输入（§3.6.4）；边界：rho ∈ [0,1]；越界拒绝；失败：控制点与起终点共线/重合；rho 越界。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-26；行内：rho 边界与 conic/conicRho gate pending；控制点退化。

### S2-05 `Sketch/polygon` — 多边形 (Polygon)
- **identity**: family S2；registry `doc-explicit`；targetDto `PolygonTarget`；variant `inscribed; circumscribed`。
- **首切片/后续**: 首切片：不做（复杂曲线；AIRR-Sketch 未纳入）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-030（WBS 将 polygon 列入 C-030；但 AIRR-Sketch 首切片未纳入）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：两种模式；边数 3/50；即时直径；拖拽调整边数（§3.6.5）；边界：边数 3–50；超出范围拒绝；失败：中心/圆周点重合；半径 ≤0；边数越界。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-02/OD-24；行内：边数 3–50；inscribed/circumscribed 默认；UI 任务标签与首切片范围冲突需 Owner 确认。

### S2-06 `Sketch/bezier` — Bezier
- **identity**: family S2；registry `doc-explicit`；targetDto `BezierTarget`；variant —。
- **首切片/后续**: 首切片：不做（复杂曲线）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-031。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：多点 Bezier；修改 degree；修剪/分割；控制点约束（§3.6.6）；边界：degree ≤15；closed=false；控制点数量必须满足次数要求；失败：closed=true；degree >15；控制点不足。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-24；行内：degree ≤15/不可闭合；修剪/分割保次数；控制点身份。

### S2-07 `Sketch/text` — 文本 (Text)
- **identity**: family S2；registry `doc-explicit`；targetDto `TextTarget`；variant —。
- **首切片/后续**: 首切片：不做（文本/表达式后续）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；表达式后续 C-003b（variableId 未决）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6；字形轮廓另计。
- **backend**: B-C5 → B-140/B-141/B-144（text）；表达式/变量后续 B-122。
- **UI**: C-C3 → C-031（C-035 的 text 编辑另有重叠；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007；文本尺寸/约束参与求解时适用。
- **验收（registry 摘要）**: 正常：文本输入；字体/粗斜体；双向翻转；表达式变量；拉伸/标注/约束（§3.6.7）；边界：≤250 字符；框必须非退化；默认下边水平约束；失败：>250 字符；字体不支持语言；框退化。
- **证据级**: 目标 E0/E1+E2（含 glyph provider）+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-19；行内：字形 provider/字体许可；表达式变量；区域资格；B-144/B-122 边界。

### S2-08 `Sketch/midpoint-line` — 中点线 (Midpoint Line)
- **identity**: family S2；registry `doc-explicit`；targetDto `MidpointLineTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）。
- **UI**: C-C3 → C-030（WBS 未逐字点名；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：中点+方向+长度创建线；桌面创建；移动端只读（§3.6.8）；边界：长度 >0；方向必须有效；无数值上限/live 验证待做；失败：长度 ≤0；方向无效。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-23/OD-24；行内：方向/长度默认；移动端只读；UI 任务标签。

### S2-09 `Sketch/spline_control_point` — 样条控制点 (Spline Point)
- **identity**: family S2；registry `doc-explicit`；targetDto `SplineControlPointTarget`；variant —。
- **首切片/后续**: 首切片：不做。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141（控制点编辑）；约束 B-142。
- **UI**: C-C3 → C-031（WBS 未逐字点名；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：样条加点；Bezier 加点；按位置插入（§3.6.9）；边界：insertionIndex 必须在现有控制点范围内；无数值上限/live 验证待做；失败：目标不是样条/Bezier；位置无效。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-24；行内：insertionIndex 语义；控制点身份；与 spline 编辑边界。

### S2-10 `Sketch/construction` — 构造几何 (Construction)
- **identity**: family S2；registry `doc-explicit`；targetDto `ConstructionTarget`；variant —。
- **首切片/后续**: 首切片：实体 construction 标记（数据支持）；独立 Construction 工具/切换后续。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 排除规则与 C-003c 相关。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141（construction 标记）。
- **UI**: C-C3 → C-030。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：新建构造实体；已有实体切换；q 键切换（§3.6.10）；边界：至少 1 个实体；规格未给数量上限；失败：实体不存在；引用悬空。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-02/OD-21/OD-24；行内：construction 标记与首切片实体；q 键/切换 UI；region 排除规则。

### S2-11 `Sketch/trim` — 修剪 (Trim)
- **identity**: family S2；registry `doc-explicit`；targetDto `TrimTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：修剪到交点；无交点整条删除；拖过多条；Bezier 保留次数（§3.7.1）；边界：无边界时整条删除；targets 至少 1 条曲线；失败：目标不是曲线；边界无效。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：交点/边界选择；Bezier 保次数；B-144 范围缺口。

### S2-12 `Sketch/extend` — 延伸 (Extend)
- **identity**: family S2；registry `doc-explicit`；targetDto `ExtendTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：延伸到边界；无边界止于释放点；弧自动补全（§3.7.2）；边界：target 必须为线/弧；to 可省略；失败：目标不是线/弧；边界无效。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：无边界止于释放点；弧补全；B-144 范围缺口。

### S2-13 `Sketch/sketch-split` — 草图分割 (Sketch Split)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchSplitTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：开放曲线 1 点；闭合曲线 2 点；Bezier 分割（§3.7.3）；边界：开放曲线 ≥1 点；闭合曲线 ≥2 点；失败：点数不足；点不在曲线上。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：开放≥1/闭合≥2 点；Bezier 两段次数；B-144 范围缺口。

### S2-14 `Sketch/offset` — 偏移 (Offset)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchOffsetTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；环/多外环 region 后续 C-003c。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：单曲线；环；负距离反向；多曲线等距（§3.7.4）；边界：负距离允许；规格未给数值上限，live 验证待做；失败：曲线无效；偏移后自交/退化。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：负距离反向；自交/退化；环/多曲线等距；B-144 范围缺口。

### S2-15 `Sketch/slot` — 槽 (Slot)
- **identity**: family S2；registry **`needs-review`**；targetDto `SketchSlotTarget`；variant —；NR-004。
- **首切片/后续**: 首切片：不做（复杂曲线）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；region 端口 C-003c（后续）。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6，不经 ACIS。
- **backend**: B-C5 → B-140/B-141；闭合 region B-142a（后续）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-031。
- **solver**: N-C6 → NS-001/002/003/004/007。
- **验收（registry 摘要）**: 正常：线/弧/样条/闭合轮廓；链选；多曲线共享尺寸（§3.7.5）；边界：槽宽 >0；链必须连续；尺寸是否链接存在文档冲突（NR-004），不得据文档猜测；失败：曲线无效；槽宽 ≤0；链不连续。
- **证据级**: 目标 E0/E1+E2+E3；E0/E1 前需 NR-004 决议；当前 none。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-26/OD-22；行内：NR-004 尺寸链接冲突；槽宽/链连续；B-144 范围缺口。

### S2-16 `Sketch/sketch_fillet` — 草图圆角 (Sketch Fillet)
- **identity**: family S2；registry `doc-implied`；targetDto `SketchFilletTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-144（明确点名）/B-140/B-141。
- **UI**: C-C3 → C-035。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：两条草图曲线间创建指定半径圆角，并留下虚拟尖点与半径尺寸；边界：radius >0；规格未给数值上限，live 验证待做；失败：引用不是可圆角的点/曲线，或 radius ≤0，必须 fail closed。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-26/OD-22；行内：doc-implied；虚拟尖点/半径尺寸；B-144 明确点名。

### S2-17 `Sketch/sketch_chamfer` — 草图倒角 (Sketch Chamfer)
- **identity**: family S2；registry `doc-implied`；targetDto `SketchChamferTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-144（明确点名）/B-140/B-141。
- **UI**: C-C3 → C-035。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：对顶点/两边缘创建倒角；默认 45°；两个距离字段可编辑；边界：两个距离字段；规格未给数值上限，live 验证待做；失败：顶点/边缘无效或距离缺失时必须 fail closed。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-26/OD-22；行内：doc-implied；默认 45°/两距离；B-144 明确点名。

### S2-18 `Sketch/mirror` — 草图镜像 (Sketch Mirror)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchMirrorTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：线/平面/面/边作轴；预选/后选两种流程（§3.7.6）；边界：轴必须是草图线/平面/零件面/边之一；失败：轴无效；实体无效。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：轴类型/预选流程；镜像实体身份；B-144 范围缺口。

### S2-19 `Sketch/pattern_linear` — 线性草图阵列 (Sketch Linear Pattern)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchLinearPatternTarget`；variant `linear`。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-144（pattern variants）/B-140/B-141。
- **UI**: C-C3 → C-032（C-035 的 pattern variants 另有重叠；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：单方向；两方向；角度；编辑数量/间距；删除实例（§3.7.7）；边界：count ≥1；间距 >0；超过 10 个实例时只预览前 10（UI 行为）；失败：方向无效；count <1；间距 ≤0。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：count/间距/角度；>10 实例预览；B-144 pattern variants。

### S2-20 `Sketch/pattern_circular` — 圆周草图阵列 (Sketch Circular Pattern)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchCircularPatternTarget`；variant `circular`。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-144（pattern variants）/B-140/B-141。
- **UI**: C-C3 → C-032（C-035 的 pattern variants 另有重叠；OD-23）。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：闭合 360°；张开角度；绕轴/Mate connector；编辑数量/角度（§3.7.8）；边界：默认角度 360°；count ≥1；角度越界拒绝；失败：轴无效；count <1；角度越界。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：360°/张开角；轴/Mate connector；B-144 pattern variants。

### S2-21 `Sketch/transform` — 变换草图 (Transform Sketch)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchTransformTarget`；variant —。
- **首切片/后续**: 首切片：不做（编辑工具）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0 口径；2D 编辑不直接走 ACIS）。
- **backend**: B-C5 → B-140/B-141（编辑 op）；B-144 范围未点名 → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（编辑后求解时适用）。
- **验收（registry 摘要）**: 正常：平移；旋转+角度；缩放；球点吸附；图像/文本/DXF 变换（§3.7.9）；边界：90°/270° 旋转交换水平/垂直约束；无旋转/180° 保持约束；失败：实体无效；缩放 ≤0。
- **证据级**: 目标 E0/E1+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-24；行内：90/270 约束交换；缩放 >0；DXF/image/text 变换；B-144 范围缺口。

### S2-22 `Sketch/use` — Use
- **identity**: family S2；registry `doc-explicit`；targetDto `UseTarget`；variant `edge; silhouette`。
- **首切片/后续**: 首切片：不做（外部引用）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b（TopologyRef）；C-003b/c/d/e。
- **kernel**: N-C4（C0）；外部引用依赖 N-103/N-124，经 B-143。
- **backend**: B-C5 → B-143（外部引用）/B-144（Use）/B-140/B-141。
- **UI**: C-C3 → C-034/C-035。
- **solver**: N-C6 → NS-001/002/003/004/007（投影几何参与求解时适用）。
- **验收（registry 摘要）**: 正常：边投影；轮廓边投影；面选全部轮廓边；随几何更新；边界：silhouette 模式必须悬停面且不得预选；失败：不可追踪轮廓边；投影自交；源几何类型变化。
- **证据级**: 目标 E0/E1+E2（外部引用真栈）+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-09；行内：TopologyRef/失效；silhouette 悬停；B-143/B-144 边界。

### S2-23 `Sketch/intersection` — 交线 (Intersection)
- **identity**: family S2；registry `doc-explicit`；targetDto `IntersectionTarget`；variant —。
- **首切片/后续**: 首切片：不做（外部引用）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b（TopologyRef）；C-003b/c/d/e。
- **kernel**: N-C4（C0）；外部引用依赖 N-103/N-124，经 B-143。
- **backend**: B-C5 → B-143（外部引用）/B-144（Intersection）/B-140/B-141。
- **UI**: C-C3 → C-034/C-035。
- **solver**: N-C6 → NS-001/002/003/004/007（交线几何参与求解时适用）。
- **验收（registry 摘要）**: 正常：曲面交线；面交线；随几何更新；边界：源必须与草图平面相交；失败：无交线；源无效。
- **证据级**: 目标 E0/E1+E2（外部引用真栈）+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-04/OD-09；行内：面/曲面交线；随几何更新；B-143/B-144 边界。

### S2-24 `Sketch/insert_dwg_or_dxf` — 插入 DXF/DWG (Insert DXF or DWG)
- **identity**: family S2；registry `doc-explicit`；targetDto `InsertDxfTarget`；variant —。
- **首切片/后续**: 首切片：不做（DXF/DWG 后续）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e；导入实体身份相关 C-003b。
- **kernel**: N-C4（C0）；草图 2D 求解走 N-C6。
- **backend**: B-C5 → B-140/B-141（导入实体进 IR）；B-144 范围未点名 DXF → OD-22。
- **UI**: C-C3 → C-032。
- **solver**: N-C6 → NS-001/002/003/004/007（导入几何参与求解时适用）。
- **验收（registry 摘要）**: 正常：当前文档/其它文档/Import；单位选择；文件原点；首次标注缩放；边界：文件必须先导入；单位必选；失败：文件未导入；单位缺失；文件格式/完整性错误。
- **证据级**: 目标 E0/E1+E2（导入/身份）+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-22/OD-09；行内：导入/单位/文件原点；DXF 实体身份；B-144 范围缺口。

### S2-25 `Sketch/insert_image` — 插入图片 (Insert Image)
- **identity**: family S2；registry **`needs-review`**；targetDto `InsertImageTarget`；variant —；NR-005/NR-010。
- **首切片/后续**: 首切片：不做（图片后续）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C4（C0）；图片本身不参与 2D 约束求值。
- **backend**: B-C5 → B-144（Insert Image）/B-140（图像引用）。
- **UI**: C-C3 → C-035。
- **solver**: N-C6（C0 口径）；NS-001/002 接口；NS-003/004/007 仅当图片尺寸/约束参与求解。
- **验收（registry 摘要）**: 正常：当前文档/其它文档/图片库；拖放定位；保持纵横比；首尺寸缩放；旋转（§3.7.13）；边界：格式支持存在冲突（NR-005）；角点 ID 返回存在冲突（NR-010）；均不得据文档冻结；失败：不支持的格式；图片缺失。
- **证据级**: 目标 E0/E1+E2+E3；E0/E1 前需 NR-005/NR-010 决议；当前 none。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-26/OD-24；行内：NR-005 格式/NR-010 角点 ID；纵横比/旋转；B-144 明确点名。

### S2-26 `Sketch/wrap` — 包覆 (Wrap)
- **identity**: family S2；registry `doc-explicit`；targetDto `SketchWrapTarget` / `WrapTarget`；variant `sketchWrap; deboss; emboss`。
- **首切片/后续**: 首切片：不做（Wrap 后续）。后续：完整 AIRR 后实施。
- **contract**: C-C1/C-C1a；C-004；C-003b/c/d/e。
- **kernel**: N-C3（C0；N-123 HLC unfold/wrap/snap/compare）；草图 2D 求解走 N-C6。
- **backend**: B-C5 → B-144（Wrap）/B-140/B-141。
- **UI**: C-C3 → C-035。
- **solver**: N-C6（C0 口径）；NS-001/002 接口；NS-003/004/007 仅用于包覆前草图求解。
- **验收（registry 摘要）**: 正常：圆柱包覆；圆锥包覆；Angle/U/V shift；实体 New/Add/Remove/Intersect；Trim to target；Anchor points（§3.7.14）；边界：目标必须是圆柱/圆锥；Deboss/Emboss 模式来自 §3.10 表；模式组合限制未逐项冻结；失败：目标不是圆柱/圆锥；工具无效；包覆后自交。
- **证据级**: 目标 E1（native N-C3 HLC）+E2+E3；当前 none（未执行）。
- **AIRR 状态**: `catalog-only; full AIRR before start`（P-13；本轮无详细 AIRR）。
- **开放决策**: OD-21/OD-17/OD-24；行内：圆柱/圆锥；Deboss/Emboss；N-C3 HLC/许可；B-144 明确点名。

## 8. 跨行汇总与核对

### 8.1 按 family / AIRR 状态

| family | 行数 | detailed | catalog-only |
|---|---:|---:|---:|
| S1 | 23 | 23 | 0 |
| S2 | 26 | 1（rectangle） | 25 |
| **合计** | **49** | **24** | **25** |

### 8.2 首切片覆盖（仅拟议，不是实现）

| 首切片项 | 对应 interfaceId | 备注 |
|---|---|---|
| 基础实体 | `Sketch/line`、`Sketch/rectangle`、`Sketch/circle`、`Sketch/arc` | `Sketch/point` 为顶点结构必需；独立 Point 工具可选 |
| 6 类必需约束 | `Sketch/coincident`、`Sketch/horizontal`、`Sketch/vertical`、`Sketch/equal`、`Sketch/fix`、`Sketch/tangent` | coincident 受 NR-008/009 约束 |
| 尺寸 | `Sketch/dimension` | 5 子族：horizontal/vertical/radius/diameter/angle；字面 nominal |
| 区域 | line/rectangle/circle/arc 闭合链 | 单外环；单孔洞仅边界测试 |
| 可选扩展（不计出口） | `Sketch/concentric`、`Sketch/midpoint`、`Sketch/parallel`、`Sketch/perpendicular` | 只有 Owner 扩围才纳入验收 |
| 后续 | 其余 S1 + S2 25 行 | 外部引用/复杂曲线/文本/DXF/编辑工具/Wrap 等 |

### 8.3 任务覆盖核对

| 任务 | 行级落点 | 备注 |
|---|---|---|
| C-C1/C-C1a | 49 行全部 | 工作包级追踪，不是已冻结接口 |
| C-004 | 49 行全部 | shared 草图 IR |
| B-140/B-141 | 实体/约束/尺寸/编辑行 | IR + SolverCore 2D 集成 |
| B-142 | 16 约束 + dimension + auto/quadrant | 约束/尺寸/DOF 诊断 |
| B-142a | 可闭合 region 的行（line/rectangle/circle/arc 等） | 单外环首切片；多外环/孔洞后续 |
| B-143 | `Sketch/pierce`、`Sketch/use`、`Sketch/intersection` | 外部引用 |
| B-144 | `Sketch/sketch_fillet`、`Sketch/sketch_chamfer`、`Sketch/use`、`Sketch/intersection`、`Sketch/insert_image`、`Sketch/wrap`、pattern variants、text | WBS 括号明确点名；trim/extend/split/offset/mirror/transform/slot/DXF 见 OD-22 |
| B-122 | `Sketch/dimension`、`Sketch/text`（后续） | 变量/表达式 |
| C-030 | point/line/rectangle/circle/arc/polygon/construction/midpoint-line | point/midpoint-line 未逐字点名，见 OD-23 |
| C-031 | spline/bezier/ellipse/elliptical-arc/conic/slot/text/spline_control_point | elliptical-arc/spline_control_point 未逐字点名，见 OD-23 |
| C-032 | trim/extend/sketch-split/offset/mirror/pattern_linear/pattern_circular/transform/insert_dwg_or_dxf | 编辑工具/DXF |
| C-033 | 16 约束 + dimension + auto/quadrant + pierce（约束侧） | 约束/尺寸 UI |
| C-034 | pierce/use/intersection | 外部引用 UI |
| C-035 | sketch_fillet/sketch_chamfer/use/intersection/insert_image/wrap/pattern variants/text | 补充工具 |
| NS-001/002/003/004/007 | 全部可求解行 | NS-003/004 候选后端；NS-007 语料/conformance |
| N-C4 | 实体/曲线/编辑类（C0 口径） | 下游曲线/查询映射；2D 求解不是 ACIS |
| N-C3 | `Sketch/wrap` | HLC wrap |
| N-C6 | 全部行（C0 口径） | SolverCore 接口与后端 |

## 9. 非宣称与诚实边界

1. 本目录不是 AIRR/ADR/CCB/ARB 记录，不是接口冻结，不是 Owner 批准，不是
   人员任命或排期承诺。
2. 本目录不宣称任何能力 `supported`/`full`/已实现/已验证/已对齐；C-C0 的
   `covered`、registry 的 `doc-explicit`/`doc-implied`、现有 default-off 路径
   都不是能力可用证据。
3. 本目录没有实现代码、没有测试结果、没有真栈证据、没有 Onshape live 证据；
   所有行的证据级均为目标等级，当前为 none。
4. 本目录不改变 v1 默认、`LubanFeatureRpcInterface.interfaceVersion`、
   shared 契约、schema、Gate、Stage、release、能力账本或冻结/bundle。
5. 本目录的 49 行是 registry 页面级追踪身份，不是 49 个 RPC 方法或 49 个
   `toolId`；不得据此新增第二套草图写 API、第二套工具族或第二套身份。
6. S1/S2 是草图 interface family，不是 F1 实体特征；`Sketch/wrap` 不因
   §3.10 的 Part Studio 语义而变成 F1 行。
7. 任何一行进入实现前，必须按 P0-04/P-13 完成完整 AIRR（含复用矩阵、跨仓
   影响、版本/配对、回滚、P-12 证据计划）并获批准；`detailed: AIRR-SKETCH`
   只表示有详细草案，不表示可开工。
8. Gate 基线保持：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
   Stage 1 未启动、能力账本 `full=0`、无 release**。

## 10. 后续动作（不在本次授权范围）

1. 按 §4 OD-01..OD-28 由 Owner/CCB/ARB 给出正式结论；未决议前不选型、不冻结。
2. 对 25 个 `catalog-only` 行逐行完成完整 AIRR/Tool Spec；对 24 个
   `detailed: AIRR-SKETCH` 行补齐批准所需的复用矩阵、跨仓/回滚/证据细节。
3. 由 WBS/P-05 澄清 OD-22（B-144 范围）与 OD-23（UI 任务标签），不得在实现
   时自造任务 ID。
4. 由 P-12 建立 C0/CAPABILITY-LEDGER 行级 crosswalk（OD-27），并登记
   evidenceId；无 E2/E3 不得标 `supported`。
5. 文档索引登记（`docs/README.md` 等）与冻结/bundle 更新另行处理；本次任务
   只新增本文件，未修改索引、未 commit/push。

---

*草图家族 AIRR-lite / Tool Spec 目录；Draft / Proposed，2026-12-12。不是完整
AIRR、不是批准、不是实现、不是冻结、不是证据、不是产品启用；不改变 v1 默认、
Gate、Stage、release 或能力账本。未修改任何产品代码/测试/配置/冻结记录；
未运行测试/构建/真栈/发布；未 commit/push/publish。*
