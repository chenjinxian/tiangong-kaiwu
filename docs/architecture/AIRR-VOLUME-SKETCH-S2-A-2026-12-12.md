# AIRR 卷 — 草图 S2-A 后续扩展（13 项）

> Owner 批准（2026-12-12 第二轮“全部批准”）；CCB/ARB/逐项证据仍按各自门执行；未实现、未验证。

> **状态：Draft / Proposed（2026-12-12）。未批准、未实现、未验证、未冻结、
> 未对齐、不是证据、不是产品启用。**
>
> 本卷按 `docs/architecture/AIRR-TEMPLATE.md` 的紧凑完整模板，为 registry
> S2 中的 13 个草图扩展 interface 逐项给出 AIRR 草案。**“完整模板已填写”
> 不等于批准、不等于可开工、不等于实现或证据。** Owner 目前批准的是
> `AIRR-CATALOG-SKETCH-2026-12-12.md` 的目录/方向与首切片
> `AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`（首切片 Track A；按本次任务
> 口径；目录文本本身仍标 Draft/Proposed），**不是本卷
> 每项**；本卷每项开工前仍须按 P0-04/P-13 取得本项正式批准、复用矩阵、
> 跨仓影响、回滚计划与 P-12 证据计划签收。
>
> **AIRR ID**：`S2-A-01` .. `S2-A-13`（本卷编号，不是 registry interfaceId）。
> **interfaceId**：13 个全部逐字取自
> `docs/parity/part-studio-interface-registry.json`（family=S2）；
> 未新增、未改名、未编造任何 interfaceId。
>
> **S2 首切片边界**：本卷语境是 S2 草图扩展；S2 家族首切片只有
> `Sketch/rectangle`；本卷 13 项 **全部为 post-first-slice**（首切片之后），
> 不重写首切片，也不把本卷任何一项写成首切片内容。S1 首切片
> （line/circle/arc 等）不在本卷，也不因本卷改变状态。
>
> **family 边界**：S2 是草图扩展 interface，不是 F1 实体特征。本卷不定义/
> 不实现 extrude/revolve 等 F1 行为，也不把任何 S2 行写成 F1 特征。
>
> **Gate 基线（不变）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、能力账本 full=0、无 release**；W0 reviewed=5 / accepted=0；
> v1 仍是产品默认写路径；shared `LubanFeatureRpcInterface` 工作树 1.92.0
> 的冻结状态在 CCB 记录与冻结矩阵间存在冲突，本卷按“未统一、保守视为
> 未冻结”处理，不宣称已冻结。
>
> **只写文档**：本卷为本次任务唯一新增文件；未修改产品代码/测试/配置/
> 冻结记录；未 commit/push/publish；未运行测试/构建/真栈/发布。

---

## 0. 速览与计数

### 0.1 本卷是什么

- 是 **13 项 S2 草图扩展 interface 的紧凑完整 AIRR 草案**：每项覆盖状态/
  范围、Onshape 参考/验收、参数/DTO、契约任务、kernel、backend、UI、solver、
  身份/历史/ports、事务/undo、权限/审计、E0–E3 证据、AI/HITL、许可、
  版本/default off、回滚、开放决策。
- 不是 ADR、不是 CCB/ARB 批准、不是接口冻结、不是实现授权、不是测试证据、
  不是产品启用、不是 Gate/Stage/release 变化，也不代表与 Onshape 已对齐。
- 不替代每项开工前的正式 AIRR 批准与 P-12 证据执行；本卷只是把完整模板
  所需的文档问题一次展开，供 Owner/CCB/ARB/Q1 逐项裁决。

### 0.2 计数核对（只读 registry + C-C0 JSON）

| 检查项 | 数值 |
|---|---:|
| 本卷 interface 数 | **13** |
| registry S2 总数 | 26 |
| 本卷覆盖 S2 行 | 13 |
| 未纳入本卷的 S2 行 | 13（rectangle + 其余 12 项） |
| C-C0 对应行 | 13 |
| registry ↔ C-C0 差集（双向） | 0 / 0 |
| `paramsVersion = 0` | 13 / 13 |
| `definitionVersion = 0` | 13 / 13 |
| `ports = []` | 13 / 13 |
| `evidenceStatus = doc-explicit` | 13 / 13 |
| 首切片项 | 0 |
| `post-first-slice` 项 | **13** |
| F1 实体特征行 | 0 |
| 编造 interfaceId | 0 |
| 已执行 E0–E3 证据 | **0（未执行）** |
| 接口级 `NO-FINE-TASK` | **4**（elliptical-arc / midpoint-line / spline_control_point / construction） |
| 层级别 `NO-FINE-TASK` | **29**（kernel 13 + backend 12 + UI 4） |
| 仍待决策（S2A-OD） | **23**（全部 OPEN） |
| 本卷已批准开工项 | **0** |
| 本卷 `supported` / 已验证项 | **0** |

> 计数口径：`NO-FINE-TASK` 表示 WBS 附录 B / P-15 没有**逐字命名该 interface
> 或其直接操作**的专属细任务；通用任务（C-C1/C-C1a、C-004、B-140/B-141、
> N-C4、N-C6、NS-001/002/003/004/007）不视为专属细任务。接口级计数指
> “UI 与 backend 两侧都没有任何逐字命名专属细任务”；层级别计数按 kernel/
> backend/UI 分别统计。详见 §3.3。

### 0.3 与既有文档的状态关系

| 文档 | 状态 | 与本卷关系 |
|---|---|---|
| `AIRR-CATALOG-SKETCH-2026-12-12.md` | Draft / Proposed | 本卷是其中 13 个 catalog-only 行的完整 AIRR 草案；获批并登记前，目录仍按 `catalog-only; full AIRR before start` 保守处理 |
| `AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md` | Owner Approved / 未实现（首切片 Track A） | 首切片范围/决策的输入；**不覆盖本卷 13 项**，也不构成本卷批准 |
| `C0-CAPABILITY-TRACEABILITY-MATRIX` / registry | 计划追踪 / 未冻结 | 提供 C-C0 行、interfaceId、targetDto、验收摘要；`covered`/`doc-explicit` 不是实现或证据 |
| shared 1.92 | CCB 记录与冻结矩阵冲突 | 本卷保守视为未冻结；不 bump、不 freeze、不产品化 |

---

## 1. 目标、范围与验收口径

### 1.1 目标

回答 13 个 S2 草图扩展 interface 在**首切片之后**进入实现前必须回答的问题：
每项是谁、Onshape 参考语义与规划验收是什么、目标 DTO/参数是什么、对应哪些
contract/kernel/backend/UI/solver 任务、身份/历史/ports 如何处理、事务/undo/
权限/审计边界是什么、E0–E3 证据如何计划、AI/HITL 与许可/版本/回滚如何约束、
还有哪些开放决策。**目标是文档完备性与决策追踪，不是实现。**

### 1.2 范围

**纳入（13）**：`Sketch/ellipse`、`Sketch/elliptical-arc`、`Sketch/conic`、
`Sketch/polygon`、`Sketch/bezier`、`Sketch/text`、`Sketch/midpoint-line`、
`Sketch/spline_control_point`、`Sketch/construction`、`Sketch/trim`、
`Sketch/extend`、`Sketch/sketch-split`、`Sketch/offset`。

**不纳入（S2 其余 13）**：`Sketch/rectangle`（S2 首切片）+ `Sketch/slot`、
`Sketch/sketch_fillet`、`Sketch/sketch_chamfer`、`Sketch/mirror`、
`Sketch/pattern_linear`、`Sketch/pattern_circular`、`Sketch/transform`、
`Sketch/use`、`Sketch/intersection`、`Sketch/insert_dwg_or_dxf`、
`Sketch/insert_image`、`Sketch/wrap`。

**明确排除**：S1 草图 23 行、F1 实体特征 33 行、F2 曲面/曲线、F3 钣金/
框架、装配/材质/配置、DXF/DWG/图片/Wrap、外部引用、AI/MCP 写工具、
任何特征消费（extrude/revolve/sweep/loft 等）。

### 1.3 验收口径

- 本卷的“验收”全部是 **registry/C-C0 的规划摘要**（normal/boundary/failure），
  不是 live 结果、不是 E2/E3 证据、不是 Onshape 对齐声明。
- 每项目标证据为 E0（单元/契约/曲线数学）、E1（契约/StandaloneDb）、
  E2（隔离真栈：create/edit/undo/save/reopen/cold rebuild/旧 fixture
  fail-closed）、E3（真实 UI 工具流程）；E4 本期不要求。
- 当前 13 项证据均为 **none（未执行）**；任何 `supported`/`full` 声明必须
  另有 E2/E3 真栈证据 + Q1 签收 + 能力账本行，不能用本卷代替。
- 首切片 AIRR 的 Track A 验收只覆盖首切片；本卷 post-first-slice 项不得
  引用首切片验收作为自身证据。

### 1.4 非目标（明确不做）

1. 不实现任何一项；不新增 RPC 方法、第二套草图写 API、第二套工具族、
   第二套 undo/选择/身份。
2. 不把 registry `targetDto` 当成 shared 现有运行时 DTO；不冻结字段/
   `paramsVersion`/registry。
3. 不消费草图 region 到特征；不定义 F1 行为。
4. 不迁移/回填旧草图；不翻转任何 default、不接产品入口、不发布。
5. 不启用 AI/MCP/Harness 写工具；不宣称 HITL 已实现。
6. 不宣称任何 Onshape live 对照、`supported`、已实现或已对齐。

---

## 2. 来源与基线

### 2.1 必读输入（本卷实际使用）

- `docs/architecture/AIRR-TEMPLATE.md`（完整模板字段）。
- `docs/architecture/AIRR-CATALOG-SKETCH-2026-12-12.md`（49 行目录、
  S2 范围、OD-01..OD-28、任务词典）。
- `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 与
  `docs/parity/c0-capability-traceability-matrix.json`（S2 行、槽位、验收）。
- `docs/parity/part-studio-interface-registry.json`（interfaceId/targetDto/
  variant/fieldMetadata/evidenceStatus/acceptance/contractHash，只读）。
- `docs/architecture/AIRR-SKETCH-VERTICAL-SLICE-2026-12-11.md`（首切片范围/
  Track A/证据口径/开放决策；不覆盖本卷）。
- `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`（B-C5；
  B-140..B-144、B-142a、B-122；NS-001/002/003/004/007）。
- `docs/superpowers/specs/2026-12-11-p10-c-ui-plan.md`（C-C3；C-030..C-035；
  逐任务真栈证据矩阵）。
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`（E0–E4、
  supported 判据、独立 runner/QA 签收、证据 schema）。
- `docs/superpowers/specs/2026-12-11-p15-fine-task-assignment.md`（任务归位、
  证据级、B-142a 子任务、C-C3 槽位）。
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（WBS 附录 A/B：
  B-140..B-144、B-142a、B-122、C-030..C-035、NS-001..012、N-C4/N-C6）。
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/CONTRACT-CHANGE-BOARD.md`、
  `docs/architecture/EXCEPTIONS.md`（版本/冻结/例外口径，只读）。

### 2.2 基线口径（不变）

- **v1 产品默认不变**：`getSketch`/`listSketches`、
  `insertSketch`/`updateSketch`/`deleteSketch` 逐字不变。
- **v2/default-off 不变**：既有 v2 草图契约、1.92 sketch owner/ports、
  私有投影、R2、web 诊断入口均 default off；本卷不改变任何默认。
- **版本不变**：不改变 `LubanFeatureRpcInterface.interfaceVersion`（工作树
  1.92.0）、包 semver、冻结/bundle、能力账本、Gate/Stage/release。
- **CCB 事实**：1.91.0 由 CCB-20261211-001 批准（default-off）；1.92.0
  sketch owner/ports 由 CCB-20261211-003 批准（default-off）；1.89 无已登记
  CCB 签署；1.90 列车 CCB-20261209-001..004 仍 Proposed/未签。
  `INTERFACE-FREEZE-MATRIX` 的 1.92 条目存在旧文案冲突；本卷按保守未冻结
  处理，不改写原文。
- **首切片边界**：S2 首切片只有 `Sketch/rectangle`；本卷全部 post-first-slice。

---

## 3. 13 项索引与任务核对

### 3.1 身份/索引表

| # | AIRR ID | interfaceId | 名称 | C-C0 行 | targetDto | variant |
|---:|---|---|---|---|---|---|
| 1 | `S2-A-01` | `Sketch/ellipse` | 椭圆 (Ellipse) | `Sketch/ellipse` | `EllipseTarget` | 无 |
| 2 | `S2-A-02` | `Sketch/elliptical-arc` | 椭圆弧 (Elliptical Arc) | `Sketch/elliptical-arc` | `EllipticalArcTarget` | 无 |
| 3 | `S2-A-03` | `Sketch/conic` | 圆锥曲线 (Conic) | `Sketch/conic` | `ConicTarget` | 无 |
| 4 | `S2-A-04` | `Sketch/polygon` | 多边形 (Polygon) | `Sketch/polygon` | `PolygonTarget` | `inscribed; circumscribed` |
| 5 | `S2-A-05` | `Sketch/bezier` | Bezier | `Sketch/bezier` | `BezierTarget` | 无 |
| 6 | `S2-A-06` | `Sketch/text` | 文本 (Text) | `Sketch/text` | `TextTarget` | 无 |
| 7 | `S2-A-07` | `Sketch/midpoint-line` | 中点线 (Midpoint Line) | `Sketch/midpoint-line` | `MidpointLineTarget` | 无 |
| 8 | `S2-A-08` | `Sketch/spline_control_point` | 样条控制点 (Spline Point) | `Sketch/spline_control_point` | `SplineControlPointTarget` | 无 |
| 9 | `S2-A-09` | `Sketch/construction` | 构造几何 (Construction) | `Sketch/construction` | `ConstructionTarget` | 无 |
| 10 | `S2-A-10` | `Sketch/trim` | 修剪 (Trim) | `Sketch/trim` | `TrimTarget` | 无 |
| 11 | `S2-A-11` | `Sketch/extend` | 延伸 (Extend) | `Sketch/extend` | `ExtendTarget` | 无 |
| 12 | `S2-A-12` | `Sketch/sketch-split` | 草图分割 (Sketch Split) | `Sketch/sketch-split` | `SketchSplitTarget` | 无 |
| 13 | `S2-A-13` | `Sketch/offset` | 偏移 (Offset) | `Sketch/offset` | `SketchOffsetTarget` | 无 |

> C-C0 行均为 family S2 / domain sketch / scope covered，槽位
> contract=`C-C1,C-C1a`、kernel=`N-C4`、backend=`B-C5`、ui=`C-C3`、
> solver=`N-C6`、`fine=[]`；`paramsVersion=0`、`definitionVersion=0`、
> `ports=[]`、`evidenceStatus=doc-explicit`、`migration.fromLegacy=none`。
> `targetDto` 是 registry 目标名，**不是** shared 现有运行时 DTO；字段元数据
> 不是冻结 schema。

### 3.2 任务矩阵（只使用 WBS/P-05/P-10/P-15 已定义 ID）

> 所有 13 项的 tool spec 流水线均挂 `C-007`/`C-008`/`C-010`（全局，不逐行重复）；
> `C-003b/c/d/e` 为身份/端口/历史/manifest 的 shared 细任务。`B-142`
> （约束/尺寸）在需要约束/尺寸时适用，本卷除 `spline_control_point` 的控制点
> 约束与 `text` 的 box 约束外不逐行重复；`B-143` 不适用（本卷 13 项均无外部
> 引用）；`B-144` 只逐字点名 `text`；`B-122` 只对 `text` 的表达式后续适用。

| interfaceId | contract | kernel | backend | UI | solver | 接口级 NO-FINE-TASK |
|---|---|---|---|---|---|---|
| `Sketch/ellipse` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4（C0；N-124/125/130/131 通用映射） | B-C5；B-140/B-141；B-142a（闭合 region） | C-C3；C-031 | N-C6；NS-001/002/003/004/007 | 否（UI C-031 逐字点名 ellipse） |
| `Sketch/elliptical-arc` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141；B-142a（与线组合成环） | C-C3；C-031 未逐字点名 → **NO-FINE-TASK** | N-C6；NS-001/002/003/004/007 | **是** |
| `Sketch/conic` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141；B-142a | C-C3；C-031 | N-C6；NS-001/002/003/004/007 | 否（UI C-031 逐字点名 conic） |
| `Sketch/polygon` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141；B-142a | C-C3；C-030 | N-C6；NS-001/002/003/004/007 | 否（UI C-030 逐字点名 polygon） |
| `Sketch/bezier` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141；B-142a（与其它曲线成环） | C-C3；C-031 | N-C6；NS-001/002/003/004/007 | 否（UI C-031 逐字点名 bezier） |
| `Sketch/text` | C-C1/C-C1a；C-004；C-003b/c/d/e；表达式后续 C-003b | N-C4（字形轮廓另计） | B-C5；B-140/B-141；**B-144（逐字点名 text）**；B-122（表达式）；B-142a（字形 region 如适用） | C-C3；C-031 + C-035（重叠） | N-C6；NS-001/002/003/004/007 | 否（B-144/C-031/C-035 逐字点名 text） |
| `Sketch/midpoint-line` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141 | C-C3；C-030 未逐字点名 → **NO-FINE-TASK** | N-C6；NS-001/002/003/004/007 | **是** |
| `Sketch/spline_control_point` | C-C1/C-C1a；C-004；C-003b/c/d/e | N-C4 | B-C5；B-140/B-141；B-142（控制点约束） | C-C3；C-031 未逐字点名 → **NO-FINE-TASK** | N-C6；NS-001/002/003/004/007 | **是** |
| `Sketch/construction` | C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c（region 排除） | N-C4 | B-C5；B-140/B-141 | C-C3；C-030 目录映射但 WBS 未逐字点名 → **NO-FINE-TASK** | N-C6；NS-001/002/003/004/007 | **是** |
| `Sketch/trim` | C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c（region 重算） | N-C4 | B-C5；B-140/B-141；B-142a；B-144 未点名 → **NO-FINE-TASK** | C-C3；C-032 | N-C6；NS-001/002/003/004/007 | 否（UI C-032 逐字点名 trim） |
| `Sketch/extend` | C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c（region 重算） | N-C4 | B-C5；B-140/B-141；B-142a；B-144 未点名 → **NO-FINE-TASK** | C-C3；C-032 | N-C6；NS-001/002/003/004/007 | 否（UI C-032 逐字点名 extend） |
| `Sketch/sketch-split` | C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c（region 重算） | N-C4 | B-C5；B-140/B-141；B-142a；B-144 未点名 → **NO-FINE-TASK** | C-C3；C-032 | N-C6；NS-001/002/003/004/007 | 否（UI C-032 逐字点名 split） |
| `Sketch/offset` | C-C1/C-C1a；C-004；C-003b/c/d/e；C-003c（环/多外环） | N-C4 | B-C5；B-140/B-141；B-142a；B-144 未点名 → **NO-FINE-TASK** | C-C3；C-032 | N-C6；NS-001/002/003/004/007 | 否（UI C-032 逐字点名 offset） |

### 3.3 NO-FINE-TASK 核对

| 类型 | 数量 | 明细 |
|---|---:|---|
| 接口级（UI 与 backend 均无逐字命名专属细任务） | **4** | `Sketch/elliptical-arc`、`Sketch/midpoint-line`、`Sketch/spline_control_point`、`Sketch/construction` |
| kernel 层（无逐 interface N 细任务） | **13** | 全部 13 项；N-C4 是 C0 工作包映射，不是 2D 曲线/编辑专属 op |
| backend 层（无专属 B-14x 细任务） | **12** | 除 `Sketch/text`（B-144 逐字点名）外的 12 项；B-140/B-141 为通用 IR/求解集成 |
| UI 层（无逐字命名 C-03x 细任务） | **4** | `Sketch/elliptical-arc`、`Sketch/midpoint-line`、`Sketch/spline_control_point`、`Sketch/construction` |
| solver 逐 interface 用例 | 13（不另造 ID） | 统一挂 `NS-007` 2D 语料/benchmark/conformance；本卷不新增 NS 细任务 |

> 结论：**没有为任何一项自造任务 ID**。缺口本身登记为开放决策
> `S2A-OD-02`（backend/kernel）与 `S2A-OD-03`（UI）；WBS/P-05/P-02/P-15
> Owner 需在开工前给出正式归属。`S2A-OD-01` 负责范围/顺序裁决。

---

## 4. 跨切面 AIRR（模板 §2–§8 的卷级回答）

> 本节为 13 项共用回答；§5 每项只写差异与专属处置。未在 §5 特别说明的，
> 一律沿用本节。**本节同样是草案，不是批准/证据。**

### 4.1 关联能力清单与复用决策矩阵（模板 §2/§3）

| 需求能力 | 候选复用（只读事实） | 覆盖度 | 决策 | 不新建/新建的理由 | 许可 |
|---|---|---|---|---|---|
| 草图设计/编辑 DTO（产品路径） | v1 `SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/`SketchRegionDto`；v1 FeatureOp | 首切片产品路径可用性以 v1 为准 | **复用** | 不新增第二套 DTO/写 API；不绕过 v1 FeatureOp | MIT（shared 声明） |
| 草图设计/编辑 DTO（v2 shadow） | `sketch-ir.ts`（`SketchDefinitionV2`/`SketchEntity`/`SketchConstraint`/`SketchDimensionConstraint` 等）、`LubanFeatureRpcInterface.ts` v2 类型 | 形状基本齐全但 default-off/CCB 状态冲突 | **复用（仅 shadow/test）** | 不因本卷产品化 v2；不新增字段；1.89/1.90 列车未签 | MIT（shared 声明） |
| 2D 曲线/编辑数学 | shared 纯函数、现有曲线/区域分类、solver-neutral IR | 基础曲线/区域有基础；复杂曲线（ellipse/conic/bezier 等）需扩展 | **复用 + 扩展** | 不新建第二套几何库；扩展先过本卷 AIRR 与实现批准 | MIT |
| 2D 求解 | `SolverNeutralSketchIR`；N-C6；NS-001/002/003/004/007 | SolverCore 尚不存在/未接线 | **复用契约 + 新建 native** | 统一 SolverCore 2D；需 ADR/X-006；候选后端许可 | 见 §4.8 |
| 区域/轮廓/端口 | v1 regions；v2 `SketchOutputRegion`；B-142a | 首切片单外环；多外环/孔洞/共享边后续 | **复用/扩展** | 本卷 post-first-slice；不宣称端口/身份 | MIT |
| 事务/undo | `EditTxn`、`BriefcaseTxns`、CommandJournal | 现有权威 | **复用** | 一次用户动作一个 undo；不建第二套 | iTwin/自有 |
| UI 工具/选择/预览 | `Sketch.*` toolId、`SketchDialog`、现有工具生命周期 | 现有 default-off/产品混合 | **复用/扩展** | 不新增第二工具族；不绕过工具生命周期 | MIT |
| 历史/ports | 1.92 `history-sketch-owner-v192`/`history-ports`/`history-tree-read` | default-off | **可选 shadow** | 不建第二棵树；不产品化 1.92 读面 | MIT |
| 文本字形 | 当前未识别现成 glyph provider | 未知 | **新建/外购待决** | 字体许可/语言支持未知；不得复制 Onshape 字体/素材 | 待 Legal |
| AI/MCP | 现有 toolId/FeatureOp；X-007 manifest/schema | manifest 未冻结 | **复用管道；schema TBD** | 不新增第二建模 API；HITL 另立 | 见 §4.8 |
| Viewer/渲染 | iTwin WebGL、装饰件、现有选择/视图 | 现有 | **复用** | 不新增第二渲染管线/自定义 shader | iTwin |

**规则遵守**：优先复用；新建仅限明确缺口（SolverCore 2D、复杂曲线数学扩展、
文本字形 provider）；参考实现（Onshape/开源求解器）只作规格/对照，不作素材。

### 4.2 跨仓影响（模板 §4）

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 复用 `Sketch.*`/`SketchDialog`；不新增第二棵树/store | 无 | 无 | E0/E3；gate off 回归；逐工具 e2e 计划 | 不发布 |
| shared | 拟不新增字段/错误码/版本；如新增必须 additive + CCB + bump | 无 | 无 | E0 契约/冻结校验 | 不发布 |
| viewer | 复用渲染/装饰件；不改导出 | 无 | 无 | 构建/显示回归 | 不发布 |
| editor | 复用标准工具/IPC；本卷主路径不是直改 | 无 | 无 | 构建顺序/API surface | 不发布 |
| itwinjs-core | 预期无改动；如改必须登记 `ITWINJS_CORE_MODIFICATIONS` | 无 | 无 | 对应包构建 | 不发布 |
| imodel-native | **SolverCore 2D 规划**；不改现有生成物 | 无 | `ConstraintSolver.h`/`SketchSolver.h`；版本/能力握手（规划） | ctest/conformance/NS-007 | 不发布 |
| modeling-server | 复用 v1 草图路径；v2 default-off 仅 shadow；SolverCore 适配规划 | 无新增迁移；沿用私有 additive schema 边界 | native adapter | E1/E2 契约/真栈 | 不发布 |
| webhook-agent | 不适用 | 无 | 无 | — | — |
| Hub | 复用 changeset/checkpoint/storage/ACL；不改 DTO/ACL | 无 | 无 | 既有 Hub 测试 | 不发布 |
| DanQing | 不适用 | 无 | 无 | — | — |

- **版本兼容矩阵**：不改变 `interfaceVersion`（工作树 1.92.0）、包 semver、
  1.91/1.92 兼容语义；旧文档 fail-closed；1.91 客户端不得收 V2。
- **配对 PR**：无。若后续 shared 变更，必须 shared → backend → web 同批次
  配对，并先过 CCB/ARB。
- **发布顺序**：本卷不发布；任何发布另立 release 决策（X-008/X-009）。

### 4.3 数据/事务/安全（模板 §5）

- **数据事实源**：BIS/iModel + 设计 `params` 是草图设计事实；求解坐标、
  曲线/region 投影、tessellation/cache 是派生，不得反写设计；不得双持久化
  同一语义；不得写第二份 native geometry stream。
- **schema/params 变化与迁移**：本卷拟不新增 schema/params；不迁移/回填旧
  草图；旧文档保持 fail-closed。如实现中发现缺口，必须先 ADR/CCB，再按
  shared additive + 私有 schema additive 处理，并提供旧库 fixture 与回滚。
- **事务边界**：一次用户动作（创建/编辑/切换/修剪等）= 一个 `EditTxn`/
  一个用户可见 undo；preview/内部迁移/rebuild 不进用户 undo；region/output
  是派生读面，不另立产品写事务；v2 design+output 的 undo group 语义未决
  （AP-03）。
- **Undo/redo**：标准事务；失败/取消零写；不建第二套 undo 权威；破坏性
  但可 undo 的编辑工具不得静默不可逆；AI 写操作另立 HITL。
- **写权限**：认证上下文、写租约、ACL、文档版本门、格式门、CommandJournal
  authority；缺一即稳定拒收；actor 由服务端派生；不用服务账号直通用户路径。
- **审计**：每次写追加 CommandJournal 事件；receipt 可追溯；失败/取消零写；
  不伪造 revision/journalSeq/base；日志只保留稳定码/关联 id/脱敏上下文。
- **读路径**：`getSketch`/`listSketches`、v2 设计/输出读面、历史树读均零写、
  零 rebuild、零 ID 分配、零 cache 持久写；本卷不改变其 default-off 状态。
- **限流/密钥**：沿用既有 RPC 限流/并发控制；不新增绕过限流入口；公共仓
  不写私有源码/路径/密钥/native 构建证据/客户数据；文本内容不整段入日志。

### 4.4 性能与渲染（模板 §6）

- **渲染路径**：iTwin WebGL 是唯一交互渲染底座；草图曲线/尺寸/文本只做
  装饰件/投影显示，不参与拾取/数据事实，不持久化；不新增自定义 shader/
  第二套材质管线；DanQing/离线渲染不在本卷。
- **性能预算（TBD，不得伪造数字）**：创建/打开、hover/pick、求解
  （iterations/时间/内存/DOF/残差）、曲线/region 提取、大草图规模
  （100 实体/200 约束级）由 NS-007/P-16 与 CCB 定；本卷不写“已达标”。
- **复杂曲线风险**：ellipse/elliptical-arc/conic/bezier/spline 控制点的
  曲线求值、自交检测、region 分类可能显著增加成本；实现前必须用 NS-007
  语料与 P-16 方法测量，失败/退化必须 fail-closed。
- **文本风险**：字形轮廓生成/缓存/多语言字体可能引入显存与许可风险；
  未决前不得接产品入口。

### 4.5 测试证据 E0–E3（模板 §7）

| 层 | 本卷必须覆盖（计划） | 说明 |
|---|---|---|
| **E0 单元** | shared 严格 parser/validator、v2 IR（shadow）、曲线/编辑纯函数、region 分类、错误码；每项 normal/boundary/failure 纯函数用例 | 非法输入 fail-closed；不产生部分结果 |
| **E1 契约/组件** | FeatureOp/RPC 契约、StandaloneDb 创建/编辑/undo/重开；native SolverCore 单测/conformance（规划） | E1 不是真栈，不能替代 E2/E3 |
| **E2 真栈隔离** | 打开文档 → 创建/编辑对应 interface → 求解/region（如适用）→ undo/redo → 保存/重开 → 冷重建；ACL/lease/非法输入负例；**旧库 fixture fail-closed/兼容回归** | 独立 compose project/端口/数据卷；workers=1；不共享 briefcase；Q1/独立 runner 执行 |
| **E3 端到端** | 真实 UI 工具流程、选择/预览/提交/错误提示/一次 undo；文本需 glyph provider | jsdom 不算；实现 Owner 不能自证 |
| **E4** | 不要求，不宣称 | 无 release |

- **证据 schema（P-12 §2.2）**：`evidenceId`、`level`、`taskId`/`capabilityId`、
  `repo`/`package`、`commitSha`（dirty=false）、`bundleHash`、
  `nativeAddonDigest`（native 相关）、`composeProject`、`ports`、
  `volumes`/`seed`、`artifactMode`、`command`/`testIds`、`redTestIds`、
  `logs`/`screenshots`/`trace`、`runner`/`signer`、`timestamp`/`result`、
  `environment`。
- **当前状态**：13 项 E0–E3 均为 **none（未执行）**；本卷没有测试结果、
  没有通过计数、没有证据 ID。
- **计划 evidenceId 前缀**：`S2A-E0-NN` .. `S2A-E3-NN`（NN 为 §5 序号，
  仅计划，不是已执行证据）；E2/E3 由 Q1/独立 runner 执行并签收。
- **paramsVersion 推进**：registry 每行 `defaultsEvidence` 均要求 live UI
  capture 后才可推进 `paramsVersion`；本卷不做 live 对照、不推进任何行。
- **Onshape 对照**：registry 的 normal/boundary/failure 只是规格摘要；
  live 对照须在合规环境进行；未测不得写“已对齐”。

### 4.6 回滚与发布（模板 §8）

- **功能回滚**：保持所有 `SKETCH_V2_*`、`RPC_SKETCH_V2_MODE`、
  `SKETCH_V2_OUTPUT_MODE`、`HISTORY_*` 等为 off；产品回到 v1 默认路径；
  本卷 13 项均无产品入口，回滚即“不启用”。
- **数据回滚**：本卷不执行迁移/回填；不创建生产数据迁移批次；隔离栈测试
  文档随环境丢弃；若后续引入迁移，必须独立 ADR/CCB/HITL + 备份/恢复演练 +
  dry-run + 校验和/manifest + 失败零写 + 旧 fixture + 回滚脚本。
- **native 回滚**：SolverCore 与 native 交付必须与 backend 配对（X-002/
  X-008）；保留上一版产物/版本握手；不支持单独替换 native 或单独回退
  backend；能力不匹配 fail-closed。
- **契约回滚**：本卷不新增契约；若新增，按版本化 additive 处理，旧客户端
  不受影响；不得回写/伪造 hash 或冻结记录。
- **发布回滚**：无 release；恢复默认 off 即回到基线；不得声称已发布。

### 4.7 AI/HITL（模板 §5/§7 的补充）

- **本卷不含 AI/MCP/Harness 写工具**；不启用 Harness，不做 AI 预览/确认；
  AI 写操作不属于本卷验收。
- 后续 AI 接入必须：复用同一 `toolId`/FeatureOp/`EditTxn`；禁止第二套建模
  API；禁止直接写 BIS/params；不得铸造持久 ID；必须带 `opId`/
  `idempotencyKey`/base pins；失败/零写可见。
- **HITL 候选**：trim/extend/sketch-split/offset（破坏性/批量）、
  construction 批量 toggle、text 内容/表达式修改、任何 AI 生成的曲线/编辑；
  必须预览→确认→提交 + 审计；不可逆操作不得静默执行。
- **工具 schema**：目标由 manifest 生成 MCP tool schema（X-007），当前
  manifest 未冻结；本卷不宣称 AI schema 已可用。
- **文本安全**：AI 输入的文本按数据对待，不得作为指令执行；不得静默联网
  取字体/表达式；日志不记录完整文本。

### 4.8 许可（模板 §3/§8）

| 对象 | 许可/姿态 | 本卷结论 |
|---|---|---|
| `@luban-cad/shared` / iTwin.js | MIT（仓库内声明） | 复用；遵守上游许可与 fork 登记 |
| ACIS Modeler + Polyhedra | 商业授权；仅授权范围 | 草图 2D 不直接调用；N-C4 仅下游映射；未授权能力 fail-closed |
| SolveSpace/libslvs（2D 过渡） | GPL-3.0-only | 仅纯云 SaaS 姿态；不对外分发含 GPL 产物；发布/on-prem 前 Legal 重评 |
| PlaneGCS（2D 候选） | LGPL-2.1-or-later | 候选后端；adapter 隔离；发布/on-prem 前评估链接义务 |
| 自研 SolverCore | 自有 | 长期替换目标；同接口 |
| 文本字体/字形 provider | **未知/待 Legal** | 不得打包/复制未授权字体；不得用 Onshape 字体/素材；provider 选择与许可另决 |
| Onshape Help/registry | 规格参考/公开文档 | 只作规格/对照；不复制代码/素材；live 抓取须合规 |

> 本卷不做许可结论；GPL/LGPL 分发、on-prem、商业授权门变更、字体/字形
> provider 选择必须 Legal + CCB/ARB + Owner 正式决定（S2A-OD-09）。

### 4.9 版本、default off 与兼容（模板 §8 补充）

- `LubanFeatureRpcInterface.interfaceVersion` 工作树 **1.92.0**；包 semver
  仍 `1.0.0`；本卷**不 bump、不 freeze、不发布**。
- **default off 清单（只读事实）**：`HISTORY_TREE_READ_MODE=off`、
  `VITE_HISTORY_TREE_READ_MODE=off`、`HISTORY_PROJECTION_MODE=off`、
  `HISTORY_SKETCH_OWNER_READ_MODE=off`、`SKETCH_V2_CREATE=off`、
  `SKETCH_V2_DELETE=off`、`SKETCH_V2_OUTPUT_RPC=off`、
  `SKETCH_V2_MIGRATION_RPC=off`、`RPC_SKETCH_V2_MODE=off`、
  `SKETCH_V2_OUTPUT_MODE=off`、`VITE_SKETCH_V2_MODE=off`、
  `VITE_SKETCH_V2_EDITOR=off`、`SKETCH_V2_OUTPUT_UNDO_GROUP=off`、
  `RPC_VERSION_GATE_MODE=off`。
- 本卷 13 项**没有专属开关**，也不新增开关；未来实现必须 default off、
  走 CCB/版本列车、双端配对与回滚演练。default-off 不等于已实现/产品可用。
- v1 产品路径逐字不变；旧文档 fail-closed；不读时回填、不迁移、不升格
  legacy 行；不要求旧客户端理解新 DTO；不静默 strip 后写 v1。

---

## 5. 逐 interface AIRR（S2-A-01..S2-A-13）

> 每项是完整 AIRR 的紧凑实例：§4 提供复用矩阵/跨仓/数据/性能/证据/回滚/
> 许可/版本的卷级回答；下表给出本 interface 的差异与专属处置。未列差异即
> 沿用 §4。**所有项均为 Draft/Proposed、post-first-slice、未实现、无证据。**
> 每节的“任务 ID”由“契约任务 / kernel（N） / backend（B） / UI（C） /
> solver（NS）”五行共同给出；无专属细任务的行内标 `NO-FINE-TASK` 并链接
> 开放决策。
>
> 开放决策引用规则：所有 13 行默认适用 `S2A-OD-01/02/04/06/07/08/09/10/12/14/15`；
> 曲线/闭合/区域相关行另加 `05/11`；编辑/批量操作行另加 `13/22`；
> UI 标签缺口行另加 `03`；各行专属项见每节末行。默认项仍全部 OPEN。

### S2-A-01 `Sketch/ellipse` — 椭圆 (Ellipse)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。S2 家族首切片只有 `Sketch/rectangle`；本项不在首切片。未实现/未验证/无证据；不是 F1。 |
| Onshape 参考/验收 | registry `Sketch/ellipse` §3.6.2，`doc-explicit`。正常：主/次轴绘制、即时直径、主轴旋转；边界：半径>0、主/次轴重合退化为圆时应引导用圆工具、规格未给数值上限（live 待测）；失败：半径≤0、主/次轴退化。**这是 registry 规划摘要，不是 live/证据，未执行。** |
| 参数/DTO | targetDto `EllipseTarget`（registry 目标名，非 shared 运行时 DTO）；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`center`(ref)、`primaryRadius`(length)、`secondaryRadius`(length)、`rotation`(angle)、`construction`(bool)。字段元数据不是冻结 schema。 |
| C-C0 行 | `Sketch/ellipse`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`（工作包）；`C-004`（shared 草图 IR）；`C-003b`（身份/引用）、`C-003c`（端口/输出，闭合 region）、`C-003d`（历史）、`C-003e`（manifest/registry）。tool spec 全局挂 `C-007/C-008/C-010`。 |
| kernel（N） | C0 映射 `N-C4`（`N-124/125/130/131` 为通用查询/曲线/拓扑支撑映射，不是 2D 椭圆 op）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。草图 2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`（IR 消费/序列化）、`B-141`（SolverCore 2D 集成）；闭合椭圆 region 依赖 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 ellipse；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-031`（WBS 逐字点名 ellipse）。首切片 `C-030` 四工具子集不含 ellipse；本项 post-first-slice。 |
| solver（NS） | `N-C6`；`NS-001`（接口架构）、`NS-002`（op 协议/版本/gate/握手）、`NS-003`/`NS-004`（2D 候选后端）、`NS-007`（2D 语料/benchmark/conformance）。逐 interface 用例挂 `NS-007`，不另造 ID。 |
| 身份/历史/ports | registry `ports=[]`。center vertex 身份；主/次轴/rotation 是参数不是身份；闭合椭圆若形成 region，`RegionId`/`signature` 只在 B-142a/Track B 目标形状；1.92 sketch owner/ports default-off；本卷不宣称产品身份。 |
| 事务/undo | 一次创建 + 即时轴/旋转输入 = 一个 `EditTxn`/一个用户可见 undo；失败/取消零写；region 为派生读面，不另立产品写事务；v2 output undo group 未决（AP-03）。 |
| 权限/审计 | 认证上下文 + 写租约/ACL/版本门/格式门 + CommandJournal；actor 服务端派生；读路径零写/不 rebuild；限流沿用既有 RPC；不写密钥/客户数据；AI 与人工同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（IR/parser/椭圆数学）、E1（契约/StandaloneDb）、E2（真栈：创建/参数/求解/region/undo/重开/冷重建/旧 fixture）、E3（UI 工具）；当前 **none（未执行）**；计划前缀 `S2A-E*-01`；E2/E3 由 Q1/独立 runner 签收。负例：半径≤0、轴退化。 |
| AI/HITL | 本卷不启用 AI 写工具；未来 AI 必须复用同一 `toolId`/FeatureOp/`EditTxn`，不得铸造 ID；破坏性/批量操作另立 HITL 预览→确认→提交。 |
| 许可 | shared MIT；草图 2D 不经 ACIS；2D 求解按 NS-003/NS-004 许可姿态（GPL/LGPL；发布/on-prem 前 Legal）；无字体/第三方素材。 |
| 版本/default off | 不 bump `interfaceVersion`（工作树 1.92.0）、不改包 semver；不新增 RPC；本项无专属开关；shared 1.92 状态冲突按未冻结保守处理；v1 产品默认不变。 |
| 回滚 | 保持相关 flag off；本项无数据迁移/回填；回退到无 ellipse 路径；若未来实现，按 shared→backend→web 顺序回退并保留证据；native/backend 配对。 |
| 开放决策 | 默认项（见 §5 引言，关键：02/05/06/11）；专属：`S2A-OD-16`（轴退化阈值/旋转语义/引导圆工具）。 |

### S2-A-02 `Sketch/elliptical-arc` — 椭圆弧 (Elliptical Arc)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。 |
| Onshape 参考/验收 | registry §3.6.3，`doc-explicit`。正常：起止点定椭圆弧、轴/象限吸附、即时主/次轴直径；边界：起止点必须不同且位于构造椭圆上；失败：起止点相同、点不在构造椭圆上、半径非法。**规划摘要，未执行。** |
| 参数/DTO | targetDto `EllipticalArcTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`center`(ref)、`primaryRadius`(length)、`secondaryRadius`(length)、`start`(ref)、`end`(ref)、`rotation`(angle)、`construction`(bool)。 |
| C-C0 行 | `Sketch/elliptical-arc`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（起止顶点身份）、`C-003c`（与线组合端口/region）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线/查询支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；与线组合成环时依赖 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 elliptical-arc；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-031` 未逐字点名 elliptical-arc（相邻：C-031）→ **专属 UI 细任务 `NO-FINE-TASK`**（S2A-OD-03）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`，不另造 ID。 |
| 身份/历史/ports | registry `ports=[]`。start/end vertex 身份；临时构造椭圆必须是临时对象，**不得持久化/进入 history**；只有与其它曲线组合成环才可能形成 region；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建（含临时构造椭圆清理）= 一个 `EditTxn`/undo；临时对象不得产生独立 undo/history 痕迹；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；临时构造对象清理不写第二事实；读路径零写；文本/密钥不适用；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（椭圆弧数学/parser）、E1（契约/StandaloneDb）、E2（真栈创建/组合 region/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-02`。负例：起止相同、点不在构造椭圆、半径非法；临时对象泄漏检查。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；临时构造对象不得被 AI 当作可持久实体；破坏性操作 HITL。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无字体/第三方素材。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；临时构造椭圆不落盘，回滚无需数据清理；未来实现按 shared→backend→web 回退；native/backend 配对。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-16`（临时构造椭圆生命周期/起止点吸附）；region `S2A-OD-11`；UI 标签 `S2A-OD-03`。 |

### S2-A-03 `Sketch/conic` — 圆锥曲线 (Conic)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。`conic/conicRho` 门当前 **pending**（AIRR-Sketch §12 已知门），未关闭前不得开工。 |
| Onshape 参考/验收 | registry §3.6.4，`doc-explicit`。正常：rho<0.5、=0.5、>0.5；即时 rho 输入；边界：rho∈[0,1]，越界拒绝；失败：控制点与起终点共线/重合、rho 越界。**规划摘要，未执行。** |
| 参数/DTO | targetDto `ConicTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`start`(ref)、`end`(ref)、`control`(ref)、`rho`(number, min 0, max 1)、`construction`(bool)。 |
| C-C0 行 | `Sketch/conic`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（起终点/控制点身份）、`C-003c`（与其它曲线成环）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；`B-142a`（与其它曲线成环时）；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 conic；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-031`（WBS 逐字点名 conic）。`Sketch/dimension` 的 `conicRho` 子族属后续，受 conic gate 约束。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`，不另造 ID。候选后端对圆锥曲线的支持能力未验证（S2A-OD-05）。 |
| 身份/历史/ports | registry `ports=[]`。start/end/control point 身份；rho 是参数；不单独闭合；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建 + rho 输入 = 一个 `EditTxn`/undo；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；actor 服务端派生；读零写；限流既有；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（圆锥曲线数学/parser）、E1（契约/StandaloneDb）、E2（真栈创建/rho/region/undo/重开/冷重建/旧 fixture）、E3（UI）；**conic/conicRho gate 关闭前不得把 E0/E1 计为实现证据**；当前 **none**；计划前缀 `S2A-E*-03`。负例：rho 越界、控制点共线/重合。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；conic gate 未关闭前不得暴露 AI 工具；破坏性操作 HITL。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；**conic/conicRho gate 保持 pending/off**；v1 默认不变。 |
| 回滚 | 保持 conic/conicRho gate off；无数据迁移；未来实现按 shared→backend→web 回退；native/backend 配对。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-17`（conic gate/rho 边界/控制点退化/conicRho 尺寸）；solver IR `S2A-OD-05`；region `S2A-OD-11`。 |

### S2-A-04 `Sketch/polygon` — 多边形 (Polygon)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。C-030 在 WBS 中逐字点名 polygon，但 AIRR-Sketch 首切片四工具子集明确不含 polygon；本项按 post-first-slice 处理。未实现/未验证/无证据；不是 F1。 |
| Onshape 参考/验收 | registry §3.6.5，`doc-explicit`。正常：inscribed/circumscribed 两模式、边数 3/50、即时直径、拖拽调整边数；边界：边数 3–50，超出拒绝；失败：中心/圆周点重合、半径≤0、边数越界。**规划摘要，未执行。** |
| 参数/DTO | targetDto `PolygonTarget`；variant `inscribed; circumscribed`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`。字段：`mode`(enum)、`center`(ref)、`circumferencePoint`(ref)、`sides`(number, 3–50)、`constructionCircle`(bool, default true)、`diameter`(length)。 |
| C-C0 行 | `Sketch/polygon`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（派生顶点/线身份）、`C-003c`（闭合 region/端口）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线/查询支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；闭合 polygon region 依赖 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 polygon；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-030`（WBS 逐字点名 polygon）。AIRR-Sketch 首切片不含 polygon 的范围差异由 S2A-OD-01/OD-02 处理。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`。多边形边/直径是否作为尺寸/约束参与求解未决（S2A-OD-18）。 |
| 身份/历史/ports | registry `ports=[]`。派生 vertices/lines 身份；center/circumference 引用；构造圆自动 `construction` 标记；region 资格依赖 B-142a；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建 + sides/diameter 输入 = 一个 `EditTxn`/undo；构造圆同事务创建；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；构造圆为同事务派生实体；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（多边形/派生实体数学/parser）、E1（契约/StandaloneDb）、E2（真栈两模式/边数 3/50/region/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-04`。负例：中心/圆周点重合、半径≤0、边数越界。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；批量/参数修改候选 HITL；不得铸造派生实体 ID。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；无数据迁移；未来实现按 shared→backend→web 回退；构造圆随多边形同事务撤销。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-18`（边数/模式/构造圆/派生身份/region）；范围 `S2A-OD-01`；region `S2A-OD-11`。 |

### S2-A-05 `Sketch/bezier` — Bezier

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。不单独闭合（registry `closed=false`）。 |
| Onshape 参考/验收 | registry §3.6.6，`doc-explicit`。正常：多点 Bezier、修改 degree、修剪/分割、控制点约束；边界：degree≤15、closed=false、控制点数量必须满足次数要求；失败：closed=true、degree>15、控制点不足。**规划摘要，未执行。** |
| 参数/DTO | targetDto `BezierTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`controlPoints`(ordered array, min 2)、`degree`(number, 1–15)、`closed`(bool, default false)、`construction`(bool)。 |
| C-C0 行 | `Sketch/bezier`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（控制点身份）、`C-003c`（与其它曲线成环）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；与其它曲线成环时 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 bezier；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-031`（WBS 逐字点名 bezier）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`。控制点约束与候选后端的 Bezier 支持未验证（S2A-OD-05/OD-19）。 |
| 身份/历史/ports | registry `ports=[]`。control point 列表顺序/degree 是语义；控制点持久身份待 `C-003b`；closed=false，不单独成 region；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建/degree/控制点编辑 = 一个 `EditTxn`/undo；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；控制点编辑审计；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（Bezier 数学/parser）、E1（契约/StandaloneDb）、E2（真栈 degree/控制点/与其它曲线组合/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-05`。负例：closed=true、degree>15、控制点不足；trim/split 保次数另测。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；控制点批量编辑/degree 修改候选 HITL；不得铸造控制点 ID。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；无数据迁移；未来实现按 shared→backend→web 回退；trim/split 产生的 Bezier 由 undo 恢复。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-19`（degree/closed/控制点身份/insertion）；编辑保次数 `S2A-OD-22`；solver IR `S2A-OD-05`；region/环 `S2A-OD-11`。 |

### S2-A-06 `Sketch/text` — 文本 (Text)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。表达式/变量为后续 B-122；字形 provider 未决。 |
| Onshape 参考/验收 | registry §3.6.7，`doc-explicit`。正常：文本输入、字体/粗斜体、双向翻转、表达式变量、拉伸/标注/约束；边界：≤250 字符、框必须非退化、默认下边水平约束；失败：>250 字符、字体不支持语言、框退化。**规划摘要，未执行；不宣称 glyph/字体能力可用。** |
| 参数/DTO | targetDto `TextTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`text`(string, max 250)、`font`(string)、`bold`/`italic`/`flipHorizontal`/`flipVertical`(bool)、`box.origin`(ref)、`box.width`/`box.height`(length)、`horizontalConstraint`(bool, default true)、`expression`(string)、`construction`(bool)。 |
| C-C0 行 | `Sketch/text`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（文本/box 身份、表达式 variableId 未决）、`C-003c`（字形 region/端口如适用）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。字形轮廓由 glyph provider，不归 ACIS；2D 求解走 `N-C6`/NS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；**`B-144`（WBS 逐字点名 text）**；表达式/变量后续 `B-122`；字形 region 如适用依赖 `B-142a`。 |
| UI（C） | `C-C3`；`C-031`（WBS 逐字点名 text）与 `C-035`（text 补充工具）重叠，归属 C3；不新增第二工具族。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；文本 box/水平约束如参与求解需登记 `NS-007`；字形几何本身不参与求解。 |
| 身份/历史/ports | registry `ports=[]`。text entity/box origin/width/height 身份；glyph outlines 派生；`expression` 是参数；region 资格待决（S2A-OD-11/OD-20）；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建/编辑 = 一个 `EditTxn`/undo；表达式后续 B-122 不改变本事务边界；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；**日志不记录完整文本**；字体/字形解析审计；不静默联网取字体；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（文本/box/parser）、E1（契约/StandaloneDb）、E2（真栈 + **glyph provider**：创建/字体/翻转/region/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-06`。负例：>250、字体不支持语言、框退化；表达式 B-122 另计。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；文本内容按数据处理，不作为指令；表达式/文本修改候选 HITL；不得静默取字体或铸造 ID。 |
| 许可 | shared MIT；**字体/字形 provider 许可未知，禁止打包/复制未授权字体**；不得使用 Onshape 字体/素材；2D 不经 ACIS；solver 许可同 §4.8。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；**表达式 B-122 后续/default off**；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；不打包字体；回退到无 text/无表达式路径；无数据迁移；未来实现按 shared→backend→web 回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-20`（字体/表达式/region/250 限制/UI 归属）；许可 `S2A-OD-09`；region 资格 `S2A-OD-11`。 |

### S2-A-07 `Sketch/midpoint-line` — 中点线 (Midpoint Line)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。移动端只读为 registry 语义，产品策略未决。 |
| Onshape 参考/验收 | registry §3.6.8，`doc-explicit`。正常：中点+方向+长度创建线、桌面创建、移动端只读；边界：长度>0、方向必须有效、规格无数值上限（live 待测）；失败：长度≤0、方向无效。**规划摘要，未执行。** |
| 参数/DTO | targetDto `MidpointLineTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`center`(ref)、`direction`(ref)、`length`(length)、`construction`(bool)。 |
| C-C0 行 | `Sketch/midpoint-line`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（center/端点身份）、`C-003c`（若参与闭合链）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线/查询支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`；线若参与闭合链则 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 midpoint-line；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-030` 未逐字点名 midpoint-line（相邻：C-030）→ **专属 UI 细任务 `NO-FINE-TASK`**（S2A-OD-03）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`。中点关系是否作为约束/派生几何未决（S2A-OD-23）。 |
| 身份/历史/ports | registry `ports=[]`。center/midpoint 与 endpoints；direction 派生；line 实体身份；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次创建 = 一个 `EditTxn`/undo；移动端只读不写；失败/取消零写；region 派生；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；移动端只读不申请写租约；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（中点线数学/parser）、E1（契约/StandaloneDb）、E2（真栈桌面创建/长度/方向/undo/重开/冷重建/旧 fixture）、E3（桌面 UI + 移动端只读行为）；当前 **none**；计划前缀 `S2A-E*-07`。负例：长度≤0、方向无效。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；移动端只读策略同样约束 AI；破坏性操作 HITL。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；无数据迁移；未来实现按 shared→backend→web 回退；移动端只读策略可独立回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-23`（移动端只读/中点语义/方向来源）；UI 标签 `S2A-OD-03`；region（仅闭合链）`S2A-OD-11`。 |

### S2-A-08 `Sketch/spline_control_point` — 样条控制点 (Spline Point)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。依赖 `Sketch/spline`（S1-05，post-first-slice）或 `Sketch/bezier`（本卷 S2-A-05）。 |
| Onshape 参考/验收 | registry §3.6.9，`doc-explicit`。正常：样条加点、Bezier 加点、按位置插入；边界：`insertionIndex` 必须在现有控制点范围内、规格无数值上限（live 待测）；失败：目标不是样条/Bezier、位置无效。**规划摘要，未执行。** |
| 参数/DTO | targetDto `SplineControlPointTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`spline`(ref)、`position`(ref)、`insertionIndex`(number, min 0)。 |
| C-C0 行 | `Sketch/spline_control_point`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（控制点身份/父样条引用）、`C-003c`（若样条成环）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（控制点编辑）；`B-142`（控制点约束）；若样条成环则 `B-142a`；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名此 interface；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-031` 未逐字点名 spline_control_point（相邻：C-031）→ **专属 UI 细任务 `NO-FINE-TASK`**（S2A-OD-03）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；逐 interface 用例挂 `NS-007`。控制点约束/插入后重解未验证（S2A-OD-05/OD-19）。 |
| 身份/历史/ports | registry `ports=[]`。control point ID/insertionIndex；父 spline/Bezier 引用；读时零合成；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次插入 = 一个 `EditTxn`/undo；undo 恢复控制点列表/约束；失败/取消零写；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计父样条/insertionIndex；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（控制点插入数学/parser）、E1（契约/StandaloneDb）、E2（真栈插入/约束/undo/重开/冷重建/旧 fixture；依赖 spline/bezier 已存在）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-08`。负例：目标不是样条/Bezier、insertionIndex 越界、位置无效。 |
| AI/HITL | 本卷无 AI 写；未来 AI 同管道；控制点批量插入候选 HITL；不得铸造控制点 ID。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；无数据迁移；未来实现按 shared→backend→web 回退；插入由 undo 恢复。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-19`（控制点身份/insertionIndex）；UI 标签 `S2A-OD-03`；依赖顺序 `S2A-OD-01`；solver IR `S2A-OD-05`；region `S2A-OD-11`。 |

### S2-A-09 `Sketch/construction` — 构造几何 (Construction)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice（仅指独立 Construction 工具/切换工作流）**。首切片 AIRR 已包含实体的 `construction` **数据标记**；本卷不重复/不扩大首切片。独立新建构造实体、批量切换、q 键为 post-first-slice。不是 F1。 |
| Onshape 参考/验收 | registry §3.6.10，`doc-explicit`。正常：新建构造实体、已有实体切换、q 键切换；边界：至少 1 个实体、规格未给数量上限；失败：实体不存在、引用悬空。**规划摘要，未执行。** |
| 参数/DTO | targetDto `ConstructionTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`entities`(array, min 1)、`construction`(bool)。 |
| C-C0 行 | `Sketch/construction`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（实体身份）、`C-003c`（region 排除/端口）、`C-003d`（历史 toggle）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 映射；通用曲线/查询支撑）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。2D 求解走 `N-C6`/NS，不经 ACIS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（construction 标记）；`B-142a`（region 排除）；**无专属 backend 细任务 → `NO-FINE-TASK`**（S2A-OD-02）。`B-144` 未点名 construction；`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-030` 被目录映射为 construction 的 UI 任务，但 WBS C-030 未逐字点名 construction 的独立切换/q 工作流 → **专属 UI 细任务 `NO-FINE-TASK`**（S2A-OD-03）。首切片 `construction` 数据标记不构成此工具完成。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；构造实体是否参与求解但排除 region 未决（S2A-OD-21）；逐 interface 用例挂 `NS-007`。 |
| 身份/历史/ports | registry `ports=[]`。实体身份不因 construction 切换改变；flag 是 params 事实；region 排除；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 多实体 toggle/q = 一个用户动作/一个 `EditTxn`/undo；失败零部分切换；首切片数据标记行为不在本项扩大；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计 toggle 实体数；读零写；AI 同权同审计。 |
| 测试证据 E0–E3 | 目标 E0（flag/region 排除纯函数）、E1（契约/StandaloneDb）、E2（真栈 toggle/q/region 排除/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-09`。负例：实体不存在/引用悬空；批量切换无部分成功。 |
| AI/HITL | 本卷无 AI 写；未来 AI 批量 toggle 必须 HITL；不得把 construction 标记当作删除；不得铸造 ID。 |
| 许可 | shared MIT；2D 不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；首切片数据标记与 v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；toggle 由 undo 恢复；无数据迁移；未来实现按 shared→backend→web 回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-21`（flag vs 约束/toggle/region 排除/首切片边界）；UI 标签 `S2A-OD-03`；范围 `S2A-OD-01`；region `S2A-OD-11`。 |

### S2-A-10 `Sketch/trim` — 修剪 (Trim)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。破坏性但应可 undo。 |
| Onshape 参考/验收 | registry §3.7.1，`doc-explicit`。正常：修剪到交点、无交点整条删除、拖过多条、Bezier 保留次数；边界：无边界时整条删除、targets 至少 1 条曲线；失败：目标不是曲线、边界无效。**规划摘要，未执行。** |
| 参数/DTO | targetDto `TrimTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`targets`(array, min 1)、`boundary`(ref, optional)、`deleteIsolatedPoints`(bool)。 |
| C-C0 行 | `Sketch/trim`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（保留段/新顶点/约束引用身份）、`C-003c`（region 重算）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 口径；2D 编辑不直接走 ACIS）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。编辑后求解走 `N-C6`/NS；不得引入内核 trim op 替代 2D 编辑。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（编辑 op）；`B-142a`（region 重算）；**`B-144` 未点名 trim → 无专属 backend 细任务 `NO-FINE-TASK`**（S2A-OD-02；catalog OD-22 邻近）。`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-032`（WBS 逐字点名 trim）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；编辑后重解；约束保留/迁移语义未决（S2A-OD-22）；逐 interface 用例挂 `NS-007`。 |
| 身份/历史/ports | registry `ports=[]`。保留段/删除段/新顶点身份；约束引用迁移/tombstone；split 派生 ID 不得由位置派生；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次 trim 手势（可拖过多条）= 一个 `EditTxn`/undo；无边界整条删除同事务；失败/取消零写、无部分删除；多重 target 分组未决（S2A-OD-13）；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计操作类型/target 数量；破坏性但可 undo；不得静默删除；AI 写必须 HITL。 |
| 测试证据 E0–E3 | 目标 E0（trim 纯函数/边界/交点）、E1（契约/StandaloneDb）、E2（真栈交点/无交点整条删除/多条/Bezier 保次数/region 重算/undo/重开/冷重建/旧 fixture）、E3（UI 拖拽）；当前 **none**；计划前缀 `S2A-E*-10`。负例：目标不是曲线、边界无效、自交/退化。 |
| AI/HITL | **AI 写必须预览→确认→提交**；不得静默删除；不得整批假成功；复用同一 `toolId`/FeatureOp/`EditTxn`。 |
| 许可 | shared MIT；2D 编辑不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；trim 由 undo 恢复；无数据迁移；未来实现按 shared→backend→web 回退；native/backend 配对。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-22`（身份/约束/Bezier 保次数/无边界删除）；事务分组 `S2A-OD-13`；身份 `S2A-OD-06`；错误/零写 `S2A-OD-14`；region `S2A-OD-11`。 |

### S2-A-11 `Sketch/extend` — 延伸 (Extend)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。破坏性但应可 undo。 |
| Onshape 参考/验收 | registry §3.7.2，`doc-explicit`。正常：延伸到边界、无边界止于释放点、弧自动补全；边界：target 必须为线/弧、`to` 可省略；失败：目标不是线/弧、边界无效。**规划摘要，未执行。** |
| 参数/DTO | targetDto `ExtendTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`target`(ref)、`to`(ref, optional)、`autoComplete`(bool)。 |
| C-C0 行 | `Sketch/extend`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（端点/顶点身份）、`C-003c`（region 重算）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 口径；2D 编辑不直接走 ACIS）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。编辑后求解走 `N-C6`/NS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（编辑 op）；`B-142a`（region 重算）；**`B-144` 未点名 extend → 无专属 backend 细任务 `NO-FINE-TASK`**（S2A-OD-02；catalog OD-22 邻近）。`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-032`（WBS 逐字点名 extend）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；编辑后重解；端点/约束语义未决（S2A-OD-22）；逐 interface 用例挂 `NS-007`。 |
| 身份/历史/ports | registry `ports=[]`。端点移动、实体身份保留；顶点身份/约束引用需决定；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次 extend = 一个 `EditTxn`/undo；弧补全同事务；失败/取消零写；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计 target/边界；破坏性但可 undo；AI 写必须 HITL。 |
| 测试证据 E0–E3 | 目标 E0（extend 纯函数/端点/弧补全）、E1（契约/StandaloneDb）、E2（真栈边界/无边界释放点/弧补全/region 重算/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-11`。负例：目标不是线/弧、边界无效。 |
| AI/HITL | AI 写必须预览→确认→提交；不得静默移动端点；复用同一 `toolId`/FeatureOp/`EditTxn`。 |
| 许可 | shared MIT；2D 编辑不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；extend 由 undo 恢复；无数据迁移；未来实现按 shared→backend→web 回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-22`（端点/约束/弧补全）；事务分组 `S2A-OD-13`；身份 `S2A-OD-06`；region `S2A-OD-11`。 |

### S2-A-12 `Sketch/sketch-split` — 草图分割 (Sketch Split)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。破坏性但应可 undo。 |
| Onshape 参考/验收 | registry §3.7.3，`doc-explicit`。正常：开放曲线 1 点、闭合曲线 2 点、Bezier 分割；边界：开放曲线 ≥1 点、闭合曲线 ≥2 点；失败：点数不足、点不在曲线上。**规划摘要，未执行。** |
| 参数/DTO | targetDto `SketchSplitTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`target`(ref)、`points`(ordered array, min 1)。 |
| C-C0 行 | `Sketch/sketch-split`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（新实体/顶点 ID/原实体 tombstone）、`C-003c`（region 重算）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 口径；2D 编辑不直接走 ACIS）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。编辑后求解走 `N-C6`/NS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（编辑 op）；`B-142a`（region 重算）；**`B-144` 未点名 sketch-split → 无专属 backend 细任务 `NO-FINE-TASK`**（S2A-OD-02；catalog OD-22 邻近）。`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-032`（WBS 逐字点名 split）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；编辑后重解；约束在分割段的保留/迁移未决（S2A-OD-22）；逐 interface 用例挂 `NS-007`。 |
| 身份/历史/ports | registry `ports=[]`。新实体/顶点 ID；原实体 tombstone；约束引用迁移；确定性顺序，不得由位置派生 ID；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 多分割点 = 一个 `EditTxn`/undo（S2A-OD-13）；失败/取消零写、无部分分割；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计 target/点数；破坏性但可 undo；AI 写必须 HITL。 |
| 测试证据 E0–E3 | 目标 E0（split 纯函数/点参数化/Bezier 保次数）、E1（契约/StandaloneDb）、E2（真栈开放/闭合/Bezier/region 重算/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-12`。负例：点数不足、点不在曲线上。 |
| AI/HITL | AI 写必须预览→确认→提交；不得静默分割；不得铸造新实体 ID；复用同一 `toolId`/FeatureOp/`EditTxn`。 |
| 许可 | shared MIT；2D 编辑不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；split 由 undo 恢复；无数据迁移；未来实现按 shared→backend→web 回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-22`（ID/约束/Bezier 保次数）；事务分组 `S2A-OD-13`；身份 `S2A-OD-06`；Bezier `S2A-OD-19`；region `S2A-OD-11`。 |

### S2-A-13 `Sketch/offset` — 偏移 (Offset)

| 字段 | 值 |
|---|---|
| 状态/范围 | **Draft / Proposed；post-first-slice**。不在 S2 首切片；未实现/未验证/无证据；不是 F1。自交/退化必须 fail-closed。 |
| Onshape 参考/验收 | registry §3.7.4，`doc-explicit`。正常：单曲线、环、负距离反向、多曲线等距；边界：负距离允许、规格未给数值上限（live 待测）；失败：曲线无效、偏移后自交/退化。**规划摘要，未执行。** |
| 参数/DTO | targetDto `SketchOffsetTarget`；`paramsVersion=0`、`definitionVersion=0`、`ports=[]`、`migration.fromLegacy=none`；variant 无。字段：`curves`(array, min 1)、`distance`(length)、`direction`(enum)、`continueEqualDistance`(bool)。 |
| C-C0 行 | `Sketch/offset`（family S2 / domain sketch / scope covered；contract `C-C1,C-C1a`；kernel `N-C4`；backend `B-C5`；ui `C-C3`；solver `N-C6`；`fine=[]`）。 |
| 契约任务 | `C-C1`/`C-C1a`；`C-004`；`C-003b`（新实体/源曲线引用身份）、`C-003c`（环/多外环/region）、`C-003d`（历史）、`C-003e`（manifest）。tool spec 全局 `C-007/C-008/C-010`。 |
| kernel（N） | `N-C4`（C0 口径；2D 编辑不直接走 ACIS）；**无逐 interface N 细任务 → `NO-FINE-TASK`**（S2A-OD-02；catalog OD-24）。编辑后求解走 `N-C6`/NS。 |
| backend（B） | `B-C5`；`B-140`/`B-141`（编辑 op）；`B-142a`（环/多外环 region）；**`B-144` 未点名 offset → 无专属 backend 细任务 `NO-FINE-TASK`**（S2A-OD-02；catalog OD-22 邻近）。`B-122` 不适用。 |
| UI（C） | `C-C3`；`C-032`（WBS 逐字点名 offset）。 |
| solver（NS） | `N-C6`；`NS-001/002/003/004/007`；offset 几何本身不直接进求解；offset 实体上的约束后续；逐 interface 用例挂 `NS-007`。 |
| 身份/历史/ports | registry `ports=[]`。新 offset 实体身份；与源曲线是否持久引用未决；环/自交；1.92 读面 default-off；不宣称产品身份。 |
| 事务/undo | 一次 offset accept = 一个 `EditTxn`/undo；`continueEqualDistance` 的多次 accept 是一次 undo 还是逐次 undo 未决（S2A-OD-13）；失败/取消零写、无部分结果；AP-03。 |
| 权限/审计 | 标准写租约/ACL/版本/格式/CommandJournal；审计曲线数/距离/方向；自交/退化 fail-closed；AI 写必须 HITL。 |
| 测试证据 E0–E3 | 目标 E0（offset 数学/自交/环检测）、E1（契约/StandaloneDb）、E2（真栈单曲线/环/负距离/多曲线/region/undo/重开/冷重建/旧 fixture）、E3（UI）；当前 **none**；计划前缀 `S2A-E*-13`。负例：曲线无效、偏移后自交/退化。 |
| AI/HITL | AI 写必须预览→确认→提交；多曲线/批量 offset 候选 HITL；不得静默产生自交几何；复用同一 `toolId`/FeatureOp/`EditTxn`。 |
| 许可 | shared MIT；2D 编辑不经 ACIS；solver 许可同 §4.8；无额外第三方。 |
| 版本/default off | 不 bump/不新增 RPC；无专属开关；v1 默认不变；shared 1.92 冲突按未冻结。 |
| 回滚 | 保持 flag off；offset 由 undo 恢复；无数据迁移；未来实现按 shared→backend→web 回退。 |
| 开放决策 | 默认项 + 专属 `S2A-OD-22`（源引用/自交/环）；事务分组 `S2A-OD-13`；region 资格 `S2A-OD-11`；身份 `S2A-OD-06`。 |

---

## 6. 开放决策登记（S2A-OD-01..23，全部 OPEN）

> 下列决策均未决；未决前不得选型、冻结、实现或宣称完成。`关联 catalog OD`
> 指向 `AIRR-CATALOG-SKETCH-2026-12-12.md` 的 OD 编号；`S2A-OD` 是本卷新增
> 的细化/补充，不替代 catalog OD。Owner/CCB/ARB 需逐项给出正式结论。

| ID | 决策问题 | 影响 interface | 关联 catalog OD | Owner | 状态 |
|---|---|---|---|---|---|
| `S2A-OD-01` | 13 项 post-first-slice 的范围、优先级、批次与依赖顺序（尤其 spline/bezier 先于 spline_control_point；曲线先于编辑工具）是否确认；是否有项应移出本卷。 | 全部 13 | OD-02/OD-04/OD-21 | Owner/ARB | **OPEN** |
| `S2A-OD-02` | 专属细任务缺口（backend/kernel）：除 text（B-144）外，12 项没有逐字命名的 B-14x backend 细任务；13 项均无逐 interface 的 N 细任务（N-C4 只是工作包映射）。需 WBS/P-05/P-02 明确归属（新 B-14x/N 细任务或 B-144 扩围），不得实现时自造 ID。 | 全部 13（backend 12；kernel 13） | OD-22（部分）/OD-24 | B3/N4/WBS Owner | **OPEN** |
| `S2A-OD-03` | UI 标签缺口：elliptical-arc、midpoint-line、spline_control_point、construction 未被 C-030/C-031 逐字点名；C-031/C-035 对 text 有重叠。需 UI 任务级归属与唯一 Owner。 | 02/07/08/09/06 | OD-23 | C3/UI Owner | **OPEN** |
| `S2A-OD-04` | 2D 主后端选 NS-003（SolveSpace/libslvs）还是 NS-004（PlaneGCS）；X-006 ADR、版本/能力握手、回退策略、例外登记由谁批准。 | 全部 13 | OD-05/OD-06 | A0/N4/ARB | **OPEN** |
| `S2A-OD-05` | 复杂曲线（ellipse/elliptical-arc/conic/bezier/spline 控制点）在 solver-neutral IR 与候选后端中的表示、约束支持、退化/不支持时的 fail-closed 语义。 | 曲线/控制点相关 | OD-07/OD-26 | N4/ARB | **OPEN** |
| `S2A-OD-06` | 实体/顶点/控制点/编辑派生实体（trim/extend/split/offset）的身份分配、读时零合成、tombstone、约束引用迁移与确定性顺序。 | 全部 13 | OD-09 | C1/ARB | **OPEN** |
| `S2A-OD-07` | 1.92 typed history/ports 是否成为这些 interface 的产品读回要求；registry `ports=[]` 与未来输出端口的关系；default-off 是否长期可接受。 | 全部 13 | OD-11 | C1/ARB | **OPEN** |
| `S2A-OD-08` | 版本/冻结：是否维持 `interfaceVersion 1.92.0` 不动；shared 1.92 状态冲突如何统一；何时 bump/bundle/freeze；Track B 产品化是否启动。 | 全部 13 | OD-08/OD-18 | CCB/ARB/Owner | **OPEN** |
| `S2A-OD-09` | 许可：GPL/LGPL 2D 后端的短期姿态是否适用；文本字体/字形 provider 的许可与分发；发布/on-prem 前 Legal 责任与门。 | 全部（text 重点） | OD-17 | Legal/CCB/ARB | **OPEN** |
| `S2A-OD-10` | 证据/live：E2/E3 最低标准、E2/E3 独立 runner/QA 签收、Onshape live 对照的合规环境；registry `defaultsEvidence` 要求 live capture 后才推进 `paramsVersion`。 | 全部 13 | OD-16/OD-26/OD-27 | Q1/A0/Owner | **OPEN** |
| `S2A-OD-11` | Region/port 资格：哪些 interface 可形成草区域/轮廓（闭合 ellipse、polygon、text glyphs、offset 环、construction 排除、开放曲线需闭合几何），B-142a 对自交/多外环/孔洞/共享边的算法与端口由谁 freeze。 | 区域相关 11 项 | OD-03/OD-12 | B3/ARB | **OPEN** |
| `S2A-OD-12` | AI/HITL：本卷不含 AI 写；未来哪些操作必须预览→确认→提交；X-007 manifest/MCP schema 何时冻结；AI 评测集与拒绝路径。 | 全部 13 | OD-19 | Owner/CCB | **OPEN** |
| `S2A-OD-13` | 事务/undo 分组：trim 拖过多条、split 多点、offset continue-equal-distance、construction 批量 toggle 是一个用户可见 undo 还是逐项 undo；失败/取消零写如何验收。 | 编辑/批量 6 项 | OD-13 | Owner/ARB | **OPEN** |
| `S2A-OD-14` | 错误码/幂等/失败零写：退化曲线、自交、无边界整条删除、insertionIndex 越界、rho 越界、字体不支持等稳定错误码；与 legacy 错误文本并存。 | 全部 13 | OD-14 | B3/C1 | **OPEN** |
| `S2A-OD-15` | 回滚/迁移：确认无回填/迁移；旧文档长期 fail-closed 是否接受；native/backend 配对回滚的执行/验证责任。 | 全部 13 | OD-20 | Owner/ARB | **OPEN** |
| `S2A-OD-16` | ellipse/elliptical-arc 几何语义：主/次轴退化阈值与引导圆工具、rotation 单位/branch、象限吸附、临时构造椭圆的创建/删除/历史/undo 生命周期。 | 01/02 | OD-09/OD-24（邻近） | C1/N4/C3 | **OPEN** |
| `S2A-OD-17` | conic gate：`conic/conicRho` pending 的关闭条件；rho∈[0,1] 边界、控制点共线/重合退化、`conicRho` 尺寸子族的单位/公差/驱动语义。 | 03 | OD-26 | ARB/C1 | **OPEN** |
| `S2A-OD-18` | polygon：sides 3–50、inscribed/circumscribed 默认、构造圆自动 construction 标记、派生 vertices/lines 身份、是否作为尺寸/约束参与求解、region 资格。 | 04 | OD-02/OD-24（邻近） | C3/B3 | **OPEN** |
| `S2A-OD-19` | bezier/spline_control_point：degree≤15、closed=false、控制点数量/插入索引语义、控制点持久 ID、与 S1 `Sketch/spline` 的依赖/顺序、trim/split 保次数。 | 05/08 | OD-04/OD-09/OD-26 | C1/B3/N4 | **OPEN** |
| `S2A-OD-20` | text：字体/字形 provider 与许可、表达式变量（B-122）、region 资格、250 字符上限、默认下边水平约束、C-031 vs C-035 归属。 | 06 | OD-04/OD-08/OD-19 | C3/B3/Legal | **OPEN** |
| `S2A-OD-21` | construction：实体 flag vs 约束表达、独立工具/q 切换、首切片数据标记与本卷工具边界、region 排除、批量 toggle undo。 | 09 | OD-02/OD-24（邻近） | C1/C3 | **OPEN** |
| `S2A-OD-22` | 编辑工具语义：trim/extend/split/offset 的边界选择、保留/删除段身份、约束保留/迁移、Bezier 保次数、无边界整条删除 UX、自交/退化 fail-closed、编辑后重解。 | 10/11/12/13（+05） | OD-22/OD-09/OD-13 | C1/B3/ARB | **OPEN** |
| `S2A-OD-23` | midpoint-line：移动端只读产品策略、中点语义（约束 vs 派生）、方向来源/有效性、创建线身份、与桌面/移动端权限边界。 | 07 | OD-23（邻近） | C3/Owner | **OPEN** |

**计数**：`S2A-OD-01..23` 共 **23** 项，全部 **OPEN**；本卷没有已关闭项，
也没有把 catalog OD 写成已决。

---

## 7. 评审结论（AIRR 模板 §9，Draft）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | **是（Draft 级）**；覆盖 itwinjs-core/editor/viewer/shared/backend/native/Hub/文本 provider，见 §4.1 |
| 跨仓影响明确 | **是（Draft 级）**；shared/backend/web/viewer/editor/native 边界见 §4.2 |
| P0 例外已登记 | **否**；SolverCore 2D native 计算模块需 ADR/X-006 与例外登记，当前未登记（AP-04/AP-05 同类） |
| ADR | **需要**：SolverCore 2D native 接口/版本握手/许可姿态；文本字体/字形 provider；如新增 shared 契约另需 CCB/ADR |
| Owner 签字 | **无正式签字栏**；Owner 文档/方向批准（第二轮）不覆盖本卷每项逐项 AIRR |
| CCB/ARB 签收 | **未受理/未签署**；本卷不伪造签字 |
| 结论（模板词汇） | **Draft / Proposed**；不是“批准/修改后批准/拒绝”的最终结论；不可作为 P0-04 开工依据 |

**诚实边界**：

- 本卷没有实现代码、没有测试结果、没有真栈证据、没有 Onshape live 证据。
- 本卷没有改变 v1 默认、Gate、Stage、release、能力账本、冻结/bundle。
- 本卷不把 C-C0 `covered`、registry `doc-explicit`、现有 default-off 路径
  当作能力可用/已对齐。
- 本卷不宣称 `supported`、已实现、已验证或已对齐；任何此类声明必须另有
  E2/E3 证据 + Q1 签收 + 能力账本行 + CCB/ARB 批准。

---

## 8. 非宣称与最终核对

### 8.1 最终核对

| 项 | 结果 |
|---|---|
| 文件 | `docs/architecture/AIRR-VOLUME-SKETCH-S2-A-2026-12-12.md` |
| AIRR 条目 | **13**（`S2-A-01..13`） |
| interfaceId | 13/13 逐字来自 registry；0 编造；0 重复 |
| C-C0 行 | 13/13 对应；0 缺失 |
| 每项必需字段 | 状态/范围、Onshape 参考/验收、参数/DTO、契约任务、kernel、backend、UI、solver、身份/历史/ports、事务/undo、权限/审计、E0–E3、AI/HITL、许可、版本/default off、回滚、开放决策：**13/13** |
| 首切片项 | 0；post-first-slice 13 |
| F1 项 | 0 |
| 证据 | 0 已执行；0 `supported` |
| NO-FINE-TASK | 接口级 **4**；层级别 **29**（kernel 13 + backend 12 + UI 4）；solver 用例挂 NS-007，不另造 ID |
| 开放决策 | **23**（`S2A-OD-01..23`，全部 OPEN） |
| 已批准开工 | **0** |
| Gate 基线 | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、full=0、无 release**（未改变） |

### 8.2 不宣称

1. 不宣称任何 interface `supported`、已实现、已验证、已冻结、已对齐。
2. 不宣称 S2 草图扩展已完成；首切片仍只有 `Sketch/rectangle`（S2 家族）。
3. 不宣称 registry `targetDto`/`paramsVersion`/`fieldMetadata` 已冻结或可
   直接作为 shared 运行时 DTO。
4. 不宣称 SolverCore 2D 存在/可调用、NS-003/NS-004 已选型、文本 glyph
   provider 已选型、字体许可已解决。
5. 不宣称 Gate/Stage/release/能力账本/freeze/bundle 有任何变化。
6. 不宣称任何 AI/MCP/Harness 写工具或 HITL 已实现。
7. 本卷只新增一个文档；未修改产品代码/测试/配置/冻结记录；未
   commit/push/publish；未运行测试/构建/真栈/发布。

---

*AIRR 卷 — 草图 S2-A 后续扩展（13 项）；Draft / Proposed，2026-12-12。
不是批准、不是实现、不是冻结、不是证据、不是产品启用；不改变 v1 默认、
Gate、Stage、release 或能力账本。未修改任何产品代码/测试/配置/冻结记录；
未运行测试/构建/真栈/发布；未 commit/push/publish。*
