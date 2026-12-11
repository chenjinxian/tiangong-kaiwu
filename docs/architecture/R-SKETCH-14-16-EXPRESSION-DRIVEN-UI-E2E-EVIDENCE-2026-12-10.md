# R-SKETCH-14/16 + R-SKETCH-19 表达式/从动/画布拾取真栈 UI e2e 证据（2026-12-10）

- 日期：2026-12-10
- 状态：**test-only / isolated 真栈 UI e2e 完成；2 次干净运行（5/5 each）。未改产品
  源码、未 commit、未 push、未发布、未启用。**
- 依据（工作树证据）：
  - `docs/architecture/V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`
  - `docs/architecture/V2-SKETCH-DIMENSION-EXPRESSIONS-WEB-EVIDENCE-2026-12-10.md`
  - `docs/architecture/C2-W02-DRIVEN-DIMENSION-UI-EVIDENCE-2026-12-10.md`
  - `docs/architecture/R-SKETCH-16-DRIVEN-SOLVED-RUNTIME-EVIDENCE-2026-12-10.md`
  - `docs/architecture/R-SKETCH-19-20-WEB-UX-EVIDENCE-2026-12-10.md`
- 不宣称：不是 AIRR 批准、不是 CCB 签收、不是产品启用、不是 release、不是 Onshape
  1:1、不是视觉基线；G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release 均不变。
  **产品缺省仍为 off；只有隔离测试栈与测试 Vite 构建开启相关 flag。**

---

## 0. 结论摘要

| 项 | 结果 |
|---|---|
| 运行 | 2 次经 checked-in runner 的完整运行；每次 5 tests（auth setup + 4 cells），**5 passed / 0 failed / 0 skipped / 0 flaky**；workers=1、retries=0（基础 `playwright.config.ts` 固定） |
| Cell 1 表达式 | **PASS**：生产工具创建 `10*1` 表达式尺寸 + 数值尺寸；双击标签把水平尺寸改为 `10*2`；一条 `applySketchEdit` / 单 `updateConstraintDimension`；nominal=20 mm；rev 5→6；designHash 改变；worker solve；输出 1 Region = **200 mm²**；标签 `ƒ` + 气泡 `(10*2) mm`；非法/未知变量/越界三类稳定 `expression/*` 零写；undo→10/100 mm²；redo→20/200 mm²；冷重开保持表达式/nominal/designHash/面积 |
| Cell 2 从动 | **PASS**：右键菜单 driving→driven 单 op 且同批 `expression:null`；driven 不携带表达式；欠约束输出 unavailable，标签 `10.08 (ref)`；driven 双击 no-op 零写；切回 driving solve 200 mm²；再切 driven + 对边新增 driving 尺寸后输出 solved，driven 标签显示 **solved `20`**（无 `(ref)`）；undo replacement 回 `(ref)`、redo 恢复 solved；冷重开保持驱动状态/solved 显示/面积 |
| Cell 3 孔位拾取 | **PASS**：空白点击 miss（`web-sketch-v2-canvas-pick/miss @ canvas.pick`）零写、设计头/输出/特征/体/体积不变；有效画布拾取与列表候选**同一 key**；提交 `positionRefsV2` 的 sketchId/entityId/vertexId 等于列表候选；体积 **484.2928171024518**（解析值 500−5π=484.29203673205103，相对误差 ≈1.6e-6，容差 1e-4） |
| Cell 4 upToVertex 拾取 | **PASS（含 stale 复现）**：空白点击 miss 零写、体积/特征/体不变；拾取会话中通过标准 Undo 改变目标草图输出头，真实复现 **`web-sketch-v2-canvas-pick/stale-output`**（路径 `sketchV2Output:<sketchId>`），拾取本身零 `applyFeatureOp`/`applySketchEdit`；Redo 恢复；有效画布拾取与列表下拉**同一 key**（`v2|<sketchElementId>|vertex:<vertexId>`），零 FeatureOp |
| 产品缺陷修复 | **无**：本切片未发现必须修改产品源码才能通过生产路径的阻塞缺陷；所有开发期失败均为测试自身断言/设置问题或产品既有（已登记）语义，未改 `src/**`、未重建 dist/lib |

两次运行的测试时长分别约 **229.0 s / 228.9 s**（Playwright stats；仅测试执行，
不含起栈）。

---

## 1. 环境与隔离（test-only）

- **私有 test-only harness clone**（仓外私有仓，不记录绝对路径）：独立 compose
  project/volumes 与独立 299xx 端口；Hub/WA 用既有 dist，**MS 用当前私有工作树
  源码经 tsx 运行**（不是 dist/发布产物），shared `dist` 由同一公共工作树源码构建。
- 隔离端口（与 live 5300/5301/5400/5401/5402/5403/10500–10502/1080 及其它
  canary 291xx/292xx/295xx/297xx/29900–29952/29989/29995 均不重叠）：
  - Hub 29934 / MS 29935 / WA 29936
  - Azurite blob/queue/table 29960/29961/29962
  - Postgres 29972 / Redis 29969 / Maildev SMTP/UI 29965/29970
  - **Web Vite 15328**（15325 Mirror、15326 Pattern、15327 Pattern manage 均拒绝复用）
- Runner 拒绝 live 端口；`docker ps` 快照在运行前后一致（live
  `tiangong-kaiwu-release-*` 容器未被停止/重启/触碰）。

### 1.1 MS flags（隔离栈实测；state/stack.json 记录）

| flag | 值 |
|---|---|
| `RPC_SKETCH_V2_MODE` | `enforce` |
| `RPC_V2_FIELDS_MODE` | `enforce` |
| `SKETCH_V2_SOLVER_MODE` | `worker` |
| `SKETCH_V2_OUTPUT_MODE` | `enforce` |
| `SKETCH_V2_OUTPUT_RPC` | `on` |
| `SKETCH_V2_CREATE` | `on` |
| `SKETCH_V2_FEATURE_CONSUME` | `on` |
| `SKETCH_V2_DIMENSION_EXPRESSION` | `enforce`（Phase A 精确私有门；缺省/非法=off） |
| `SKETCH_OUTPUT_RECORD_V105_ENABLED` | `true` |
| `NAMING_V2_ENABLED` | `true` |
| `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
| `SKETCH_V2_OUTPUT_UNDO_GROUP` | `on`（一次 undo 移除 design+output） |
| `SKETCH_V2_RELATIONS` | `off`（本切片不使用；显式保持产品缺省） |
| `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` | `enforce` / `per-session` |
| `DIRECT_EDIT_GUARD_MODE` | `enforce` |

**driven 维度没有私有 env**：`updateConstraintDimension.driving` 已是 shared/私有
既有契约；driven 切换与显示是 Web-only（`VITE_SKETCH_V2_DRIVEN_DIMENSIONS`）。
本次已核对私有工作树源码，未发现 `SKETCH_V2_DRIVEN*` 门。

### 1.2 Web 测试构建 flags（config 内显式；产品缺省不变）

| flag | 值 |
|---|---|
| `VITE_SKETCH_V2_MODE` | `enforce` |
| `VITE_SKETCH_V2_EDITOR` | `enforce` |
| `VITE_SKETCH_V2_OUTPUT_UI` | `enforce` |
| `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` | `enforce` |
| `VITE_SKETCH_V2_DRIVEN_DIMENSIONS` | `enforce` |
| `VITE_SKETCH_V2_CANVAS_PICK` | `enforce` |
| `VITE_E2E_HOOKS` | `true` |
| `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS` | `600000`（仅测试构建；冷重开前 helper 显式 flush） |

`VITE_RPC_V2_WRITE_MODE` 未设置：本切片不创建/写 v2 feature 行（孔位提交仍是
产品既有 feature 写路径携带 additive `positionRefsV2`）。

---

## 2. 交付文件（本切片）

新增（公共仓）：

- `luban-cad/apps/web/e2e/sketch-v2-expression-driven.spec.ts`（4 cells）
- `luban-cad/apps/web/playwright.sketch-v2-expression-driven.config.ts`
- `scripts/e2e-sketch-v2-expression-driven.ps1`
- `docs/architecture/R-SKETCH-14-16-EXPRESSION-DRIVEN-UI-E2E-EVIDENCE-2026-12-10.md`（本文档）

修改（最小）：

- `luban-cad/apps/web/tsconfig.e2e.json`（把新 config 加入 `include`；spec 已被
  `e2e` 目录覆盖）

仓外私有（test-only，不记录路径）：

- 新 canary harness clone（`docker-compose.yml` + `stack.mjs`）：独立 compose
  project/volumes/端口；MS 当前工作树源码经 tsx；flags 见 §1.1。

未修改：`luban-cad/packages/**`、私有 `luban-backend/**` 源码、其它 e2e spec /
runner、`docs/README.md`、checkpoint/board/backlog、接口冻结矩阵、contracts、
`docs/parity/**`。未 commit/push/publish。

---

## 3. Cells 与两次运行结果（精确值）

两次运行各自创建全新 B-model 文档（产品 resolver 首次打开创建 1.0.5 scope +
init BodySolid）；每次运行的项目名带时间戳。以下为两次运行均复现的关键事实
（除注明“run1/run2”的定量差异）。

### 3.1 Cell 1 — 尺寸表达式（创建 + 编辑 + 求解 + 显示 + 负例 + undo/redo/冷开）

流程：生产 `草图`→Top→`Sketch.Rectangle` 10×10（−5..5）→ Fixed 角点 →
垂直尺寸以表达式 `10*1` 创建 → 水平尺寸数值 `10` 创建 → 双击水平标签 →
生产值弹层输入 `10*2` → Enter。

| 事实 | Run 1 | Run 2 |
|---|---|---|
| 创建表达式 | `10*1`（vertical） persisted，nominal 10 mm | 同 |
| 初始输出 | 1 Region，area 100 | 同 |
| 编辑表达式 | `10*2`（horizontal, updateConstraintDimension） | 同 |
| 传输 | 该编辑恰好 **1** 个 `applySketchEdit`；单 op `updateConstraintDimension`；`driving:true`；`expression.{text,parserVersion=1,sourceHash=sha256:…,expectedDimension={length:1},defaultUnit=mm}`；`nominal={value:20,unit:mm}`；零 `updateSketch` | 同 |
| 设计头 | rev **5→6**；designHash 改变（如 `sha256:198f9012…` / `sha256:fd68a993…`） | 同结构 |
| 求解/输出 | solved + eligible；1 Region；area **200.00000000000003** / **200.00000000000006**（解析 20×10=200；容差 1e-4） | 同 |
| 标签 | 水平/垂直均 `data-text="ƒ 10.08"`（`ƒ` 前缀 + 设计名义几何测量） | 同 |
| 表达式气泡 | `(10*2) mm`（production builder `expressionText`） | 同 |
| 设计名义几何宽 | **10.078175895765469**（≠ dimension.nominal 20；见 §5.3） | 同 |
| 非法表达式 `10*` | 弹层保留；`expression/syntax @ expression.text`；0 applySketchEdit；rev/hash 不变 | 同 |
| 未知变量 `#missing+1` | `expression/unknownVariable @ expression.variables.#missing`；0 写；rev/hash 不变 | 同 |
| 越界 `0*10` | `expression/valueOutOfRange @ expression.value`；0 写；rev/hash 不变 | 同 |
| Undo | 水平表达式清除，nominal 10，输出 area **100** | 同 |
| Redo | 表达式恢复，nominal 20，area **200**；designHash 与编辑后一致 | 同 |
| 冷重开 | 表达式/`10*1`/nominal 20/10/designHash 保持；area **200**；BIS design JSON 持久 expression；BIS output record 1 Region | 同 |

补充：`#missing` 单独输入 + Enter 会进入既有 S3b「内联创建变量」面板（产品既有
语义），不会提交表达式；因此未知变量负例使用嵌入形式 `#missing+1`，稳定路径为
`expression.variables.#missing`。

### 3.2 Cell 2 — driving ↔ driven（切换、`(ref)`、solved 显示、undo/redo/冷开）

流程：矩形 + Fixed 角点 + 垂直 10 + 水平 `10*2`（driving）→ 右键水平标签
「更改为从动尺寸」→ 切回驱动 → 再切从动 → 在顶边新增 driving 水平 20 →
undo/redo → 冷重开并双击树进入草图观察标签。

| 事实 | Run 1 | Run 2 |
|---|---|---|
| driving 初始 | area 200（solved）；标签 `ƒ` | 同 |
| driving→driven | rev 5→6（如 `sha256:52d6700b…` / `sha256:2a60fa74…`）；driving=false；expression **清除**（同 op `expression:null`，帧内断言 property=null）；nominal 保留 20 | 同结构 |
| driven 输出 | `kind=unavailable`（欠约束） | 同 |
| driven 标签 | `10.08 (ref)`（设计名义几何 + ` (ref)`；无 `ƒ`/无气泡） | 同 |
| driven 双击 | 不打开值弹层；0 applySketchEdit（driven 无表达式编辑入口） | 同 |
| 切回 driving | solve 恢复；area 200 | 同 |
| 再切 driven + 顶边 driving 20 | 2 条水平尺寸（1 driven + 1 driving）；输出 solved/eligible；area 200 | 同 |
| driven solved 显示 | 标签 **`20`**（无 `(ref)`；宿主严格 output head 就绪后从 solved 几何测量） | 同 |
| Undo replacement | 水平尺寸回到 1；输出 unavailable；标签回 `(ref)` | 同 |
| Redo | 恢复 2 条；solved `20` | 同 |
| 冷重开 | rev 9（两次均）；driven 仍 driving=false 且无 expression；replacement driving=true；输出 solved；area 200；进入草图后 driven 标签 `20`（无 `(ref)`） | 同 |

### 3.3 Cell 3 — HoleDialog 画布拾取（miss + 有效拾取/提交同一身份）

流程：10×10 板拉伸 5 mm（500 mm³）→ 圆草图（r=1 @ 板中心，Fixed 圆心 +
直径 2）→ HoleDialog 选择该草图 → 画布拾取按钮。

| 事实 | Run 1 | Run 2 |
|---|---|---|
| 板体积 | 499.99999999999994 / 500（容差 1e-4） | 同 |
| 空白点击 miss | `web-sketch-v2-canvas-pick/miss @ canvas.pick`；0 applyFeatureOp；0 applySketchEdit；草图 rev/designHash/output Regions 不变；BIS feature/body/design aspect/output record 不变；体积不变 | 同 |
| 有效拾取 | 列表候选 checkbox 选中；同一 key；提交 enable | 同 |
| 提交载荷 | 单 `applyFeatureOp`；`positionRefsV2` 恰 1；sketchId/entityId/vertexId 等于列表候选属性；无 legacy `pointIds`/`vertexRefs` | 同 |
| 体积 | **484.2928171024518**（解析 500−5π=484.29203673205103；相对误差 ≈1.6e-6 ≤1e-4） | 同 |

### 3.4 Cell 4 — ExtrudeDialog upToVertex 画布拾取（miss + stale 复现 + 有效拾取）

流程：板草图 + 基础拉伸 1 mm（100 mm³）→ cPlane（top+5）→ **最后创建**目标
线草图（两端 Fixed，输出端点 world z=5）→ 拉伸对话框「加入」→ `upToVertex`
→ 画布拾取。目标草图为最后创建，故其最后一次 Fix 是 undo 栈顶；拾取会话中
标准 Undo 改变目标输出头。

| 事实 | Run 1 | Run 2 |
|---|---|---|
| 基础体积 | 100 / 100.00000000000001 | 同 |
| 目标输出 | 1 line + 2 vertices；z=5；rev 4 | 同 |
| 空白点击 miss | `web-sketch-v2-canvas-pick/miss @ canvas.pick`；0 applyFeatureOp/applySketchEdit；体积/特征/体不变；选择为空 | 同 |
| **Stale** | **复现**：`web-sketch-v2-canvas-pick/stale-output`，path `sketchV2Output:<sketchId>`；拾取本身 0 applyFeatureOp/applySketchEdit；诊断后会话解除 | **复现**（同 code） |
| 恢复 | 标准 Redo 后目标输出重新 eligible（poll） | 同 |
| 有效拾取 | select value == 列表 `<option>` 的 `v2|<sketchElementId>|vertex:<vertexId>` 键；0 FeatureOp；拾取自身不提交 | 同 |
| 提交 | 本 cell 不提交：目标最后创建 ⇒ ExtrudeDialog 自动选中的 profile 是线草图（无 Region），确认按钮保持 disabled。同一 key 的提交/载荷等价由既有 C3 Sweep/upToVertex 真栈 spec 覆盖 | 同 |

两次运行均打印 `stale attempt result=stale code=web-sketch-v2-canvas-pick/stale-output`。

---

## 4. 零写与失败面（断言口径）

所有负例在真实 UI 事件后等待稳定文案/属性，再断言：

- **无写 RPC**：`applyFeatureOp` / `applySketchEdit` / legacy `updateSketch` 计数
  增量为 0（传输层 WebSocket 帧计数，非推断）。
- **设计头不变**：草图 `sketchRevision` / `designHash` 不变；输出 `regionIds` /
  `regionAreas` 不变；BIS `Feature`/`BodySolid`/`SketchDesign`/`SketchOutputRecord`
  快照不变；native `getMassProperties` 体积不变（相对 1e-9）。
- **稳定码**：miss/stale 来自对话框 `data-v2-code`/`data-v2-path`（产品 toast
  观测面）；表达式失败来自生产值弹层 `sketch-value-error` 文本（`code @ path`）。
- **无假成功**：表达式失败弹层保持打开可重试；拾取失败不选中、不提交。

---

## 5. 开发期失败与诚实登记

1. **IPC 帧双重编码（测试断言问题）**：`applySketchEdit` 帧是
   `["<json string>",0]`，字符串子串断言不可靠。改为解析外层 JSON → 内层
   JSON-RPC message → `applySketchEdit` parameters，直接断言单 op 的
   `kind/constraintId/driving/expression/nominal`。**未改产品。**
2. **`#missing` 单独 Enter 打开 S3b 变量创建面板（产品既有语义）**：未知
   `#name` 整段 + Enter（宿主接线内联创建）不提交表达式。负例改用
   `#missing+1`，验证 shared 求值器稳定 `expression.variables.#missing`。
   **未改产品。**
3. **表达式标签文本 = 设计名义几何测量，而非 dimension.nominal（产品既有
   显示契约）**：真实栈中 `10*2` 标签显示 **`ƒ 10.08`**，而 dimension.nominal=20
   且输出 Region=200 mm²；实测设计名义几何宽 **10.078175895765469**。这与
   v2 显示切片头注（“数值由 design nominal 几何测量，不读 dimension.nominal”）
   及 Phase A jsdom 契约（`#len * 2` 几何 10 → 标签 `ƒ 10`）一致；与 Onshape
   标签显示求值尺寸值的语义存在差距。本切片**未改**该语义（改动会与既有
   Phase A 契约冲突，需另行设计裁决/证据）；作为显示 gap 登记。`ƒ` 前缀与
   `(<expr>) mm` 气泡均在真实栈验证通过。
4. **v2 树双击进入草图不挂载 legacy SketchDialog（W-16 既有设计）**：FeatureTree
   对 v2 行走 `enterSketch` + v2 design 平面，**不打开 legacy SketchDialog**
   （其 ✓ 会走 legacy updateSketch）。原 Cell 4 计划“重进目标草图加固定点制造
   最后一次 undo”；在真实栈中重进后无 SketchDialog 确认出口，无法在 UI 内
   退出。改为**目标草图最后创建**（不重进任何草图），其最后一次 Fix 即 undo
   栈顶；stale 负例用标准 Undo 复现。**未改产品。** 该 v2 直接编辑入口的
   退出 UX 未在本切片评审，登记为观察项。
5. **孔位在板外（测试设置问题）**：孔圆最初在 (30,0)（板为 ±5），拉伸后体积
   仍 500。改为板中心 (0,0) 后 500−5π。**未改产品。**

**无产品源码缺陷需要修复；因此没有 `src/**` 改动、没有 dist/lib 重建。** 工作树
其余未提交改动不属于本切片。

---

## 6. 仍开放 / 未运行（不伪造）

1. **变量传播 / auto-driven**：Phase D 变量传播未实现（私有 `updateVariables`
   当前整 op 拒收受影响变量）；Phase C auto-driven/`acceptAsDriven`/
   `overConstrainedPolicy` 未实现。本 e2e 不伪造这些能力。
2. **变量引用表达式**：本运行只验证纯算术 `10*1` / `10*2`（shared v1 parser：
   `+ - * /`、括号、一元、`#name`）。`#name` 变量引用表达式仅由 jsdom/StandaloneDb
   证据覆盖，未在真栈创建 Part Studio 变量并引用。
3. **表达式子族覆盖**：真栈只覆盖 length（horizontal/vertical）；angle/ratio
   （conicRho）表达式由 shared/私有单测覆盖，未跑真栈 UI。
4. **not-candidate 真栈路径**：HoleDialog/FeatureDialog 的 `allowedKeys` 都直接
   由同一 output 视图候选派生，正常 UI 不可产生“命中但非候选”的身份；该分支
   仅由 jsdom 单测覆盖（`sketch-v2-canvas-pick.test.ts`）。本 e2e 未伪造第二套
   拾取管线去触发。
5. **HoleDialog stale-output 真栈路径**：HoleDialog 的 output 视图只在
   sketch/connection 依赖变化时重读，而换草图入口显式复位拾取会话；当前 UI
   无可达的“同一草图输出头在 armed 期间变化”路径。该分支仅 jsdom 覆盖。
   FeatureDialog 的 stale 路径已在 Cell 4 真栈复现（§3.4）。
6. **upToVertex 提交**：本 spec 为触发 stale 采用“目标草图最后创建”，profile
   为空、不提交；同一列表 key 的提交/`endVertexRefV2` 身份/体积 oracle 由既有
   `sketch-v2-sweep-uptovertex.spec.ts` 真栈覆盖。
7. **视觉基线**：无截图 diff/像素基线；driven 样式仍只有 ` (ref)` 文本标记
   （viewer 无 driven 样式位）。
8. **多用户/ACL/并发**：未覆盖；单写租约、隔离 stack、单会话。
9. **发布/Gate**：shared 1.90.0 未发布、CCB 未签收；本切片不改接口冻结/能力
   账本/文档索引；G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。

---

## 7. 清理与非干扰验证

- 私有 harness `cleanup`：停止 Hub/WA/MS 宿主进程 → `docker compose down -v`
  → 删除 env/state/logs/ms-cache/profile（保留 evidence 目录）。
- 清理后验证：
  - compose project `r-sketch-expression-driven-ui-canary` 容器 **0**、卷 **0**；
  - 端口 29934/29935/29936/29960/29961/29962/29972/29969/29965/29970/15328
    **全部 free**；
  - live `tiangong-kaiwu-release-*` 容器仍在运行（未被停止/重启）；
  - runner 每次运行记录 `docker-containers-unchanged=True`；
  - 未启动/停止其它 canary（291xx/295xx/297xx/29900–29912 pattern 等）栈。
- 证据（sanitized log/JSON/screenshots）保留在运行输出目录（`<OutDir>`，仓外
  %TEMP%，已脱敏 JWT/token/绝对路径）；不在公共仓提交原始日志。

---

## 8. 复现命令（摘要）

```powershell
# 1) shared dist 从当前公共工作树源码构建（MS/Web 同源消费）
corepack pnpm@10 --filter @luban-cad/shared run build   # cwd=luban-cad

# 2) 私有 test-only harness（仓外；独立 project/volumes/299xx 端口）
node <private-harness>/stack.mjs start

# 3) 指向隔离栈（绝不指向 live 5400/5401/5402/10500）
E2E_HUB_URL=http://127.0.0.1:29934
E2E_MS_URL=http://127.0.0.1:29935
E2E_WA_URL=http://127.0.0.1:29936
E2E_AZURITE_ENDPOINT=http://127.0.0.1:29960/devstoreaccount1
E2E_TEST_USER_EMAIL=<isolated admin>
E2E_TEST_USER_PASSWORD=<isolated admin password>
SKETCH_V2_STACK_STATE=<private-harness>/state/stack.json

# 4) checked-in runner（自带 Vite:15328；workers=1/retries=0 由基础 config 固定）
powershell -File scripts/e2e-sketch-v2-expression-driven.ps1 -OutDir <temp> -WebPort 15328

# 5) 清理
node <private-harness>/stack.mjs cleanup
```

类型检查：`luban-cad/apps/web` 内 `corepack pnpm@10 run typecheck:e2e` **PASS**
（含新 config 的 `tsconfig.e2e.json`）；新 spec 单独 ESLint 无错误（config 文件
无匹配 eslint 配置的 warning 为仓储既有 eslint 范围所致）。

---

## 9. 非宣称

本证据仅证明：在上述隔离真栈与 test-only flag 组合下，生产 SketchDialog/
Sketch.* 工具/值弹层/标签右键菜单/HoleDialog/FeatureDialog 路径可完成表达式
尺寸、driven 切换与画布拾取负例/有效路径，且失败零写、undo/redo/冷重开一致。
**不**证明产品默认启用、不替代 CCB/发布证据、不证明 Onshape 1:1、不改变任何
Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。
