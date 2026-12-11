# C3 v2 Hole Web 路径真栈 UI E2E 证据（2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright 证据；不是产品启用、不是 C3/v2 完成、
> 不是 CCB 批准、不是 1:1、不是 release。** 未 commit / push / publish。
> 真实用户数据未触碰；live 栈未停止/未改动。
>
> **结论（2026-12-10 关闭重跑）：** 首轮记录的三个人工缺陷（A 矩形批次
> `sketch/missing-binding`、B h/v 距离尺寸 unsupported、C 驱动尺寸 line 轮廓
> 0 Region）已在私有工作树**默认 off** 修复（见 §5 与三份修复证据）。spec 已
> **切换到生产标准路径**：`Sketch.Rectangle`（轴对齐）+ 生产
> `Sketch.Constraint.Fixed`（圆心点）+ 生产 `Sketch.Dimension`
> horizontal/vertical 驱动 10/10 → fully constrained；拉伸 5 mm 体积
> **500 mm³（相对误差 0）**，孔（Ø2，throughAll）后体积
> **484.29281710245203/…1 mm³**（解析 500−5π=484.29203673205103；相对误差
> **1.6113632723e-6**）。一次 Undo 回到 500，一次 Redo 与冷开恢复到同一孔体积。
> **关闭重跑 run21/run22/run23 连续三跑全绿（expected 3 / unexpected 0 /
> flaky 0，3/3 passed）**；替代圆板用例保留为回归且同样全绿。
>
> 历史失败记录保留在 §3（修复前 run18/run19/run20：请求矩形用例稳定失败、
> 替代圆板用例通过），作为缺陷 A/B/C 的原始证据链，不删除。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0 accepted=0。**

---

## 1. 工件（仅新增；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-hole.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-hole.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-hole.ps1` |
| 证据输出（仓外、脱敏） | `<temp>/c3-v2-hole-web-20261210/evidence/runN`（JSON、日志、截图、flags） |

Spec 内两个 cell（2026-12-10 关闭重跑后）：
1. `standard Sketch.Rectangle + h/v dimensions -> 500 -> hole -> 500-5pi ->
   undo/redo/cold reopen; under-constrained fail-closed`（**任务要求的矩形
   验收用例；生产标准路径；run21/22/23 通过**，§3/§4/§6）；
2. `SUBSTITUTE (circle plate): ...`（**修复前支撑路径，现保留为回归；通过**，
   §4/§6）。

修复前的第一版 spec 曾用 “AlignedRectangle + point 实体 + point-to-point
minimumDistance + coincident” 绕行（缺陷 A/B 阻塞时的临时路径），该路径已
被生产标准路径替换；其失败/绕行历史保留在 §3/§5。

未修改 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
`docs/README.md` 或其他架构总表。

---

## 2. 环境与命令

- **隔离栈**（与 live 完全隔离，跑完已停止并 `compose down -v`）：
  Hub `29710` / MS `29711` / WA `29712` / Azurite `29700`；Postgres/Redis/
  Maildev 使用独立端口与临时卷（`c3-hole-web-canary` compose 项目）。
  **绝不使用 live 5300/5301/5400/5401/5402/5403/10500-10502/1080**。
- **MS**：私有后端仓 **1.90 工作树源码**经 `tsx` 运行（不是 dist/发布产物）；
  `@luban-cad/shared` 指向本仓 `packages/shared`，其 `dist/` 已按 1.90
  源码构建（含 additive `positionRefsV2` 严格 parser）。关闭重跑
  （run21-23）使用 **2026-12-10 修复后的工作树**（缺陷 A materializer、缺陷 B
  dispatcher、缺陷 C **extractor v4**）。extractor v4 使旧 v3 派生输出记录
  `unsupported-version` fail-closed（派生缓存需重建，不伪造兼容）；每次跑
  新建 fixture/文档，无旧记录。
- **隔离 MS flags（仅测试）**：

  | flag | 值 |
  |---|---|
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` / `SKETCH_V2_SHARED_VERTEX_REGIONS` | `on` / `enforce` |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |

- **Web 测试构建**（Vite `127.0.0.1:15315`，独立 server，
  `reuseExistingServer=false`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑
  Undo/Redo；冷开用显式 flush）。`VITE_RPC_V2_WRITE_MODE` 保持缺省 off：
  孔创建走 legacy `insertFeature` 行、仅携带 additive `positionRefsV2`。
- **Fixture**：真实 LubanCAD **1.0.5** iModel（一个完整 scoped Part Studio +
  init BodySolid + 一张空 v2 草图），经隔离 Hub `fromBaseline` 上传并由 WA
  转 CloudSqlite baseline；每次跑使用新项目名/库名。
- **运行命令**（隔离栈由既有 test-only canary harness 起停；公开仓 runner
  只自起 Vite）：

  ```powershell
  # 隔离栈准备好后（E2E_* 指向 297xx；E2E_SKETCH_V2_FIXTURE/SCOPE_ID 为真实
  # 1.0.5 fixture 与 scope；E2E_TEST_USER_* 为隔离 Hub admin；IMODELHUB_API_KEY
  # 与隔离 WA 一致）
  powershell -NoProfile -File scripts/e2e-sketch-v2-hole.ps1 -OutDir <runN>
  ```

  Runner 拒绝 live 端口；校验 fixture 存在；如提供 `SKETCH_V2_STACK_STATE`
  则强制要求隔离 MS `SKETCH_V2_CREATE=on` 且 `SKETCH_V2_FEATURE_CONSUME=on`。
  workers=1、retries=0；隔离 MS 限流已放大（非产品配置）。
- **清理**：`stack.mjs stop`（宿主 Hub/WA/MS 进程 + `compose down -v`）。
  验证：297xx 无监听；隔离容器/卷已删除；live `tiangong-kaiwu-release-*`
  与 `luban-bff` 容器保持原样；本机另一既有进程占用的 29110 未被触碰。

---

## 3. 运行统计

### 3.1 关闭重跑（修复后工作树；**最终验收跑**：run21 / run22 / run23）

同一代码与 flags；spec 已切换生产标准路径（`Sketch.Rectangle` + Fixed 中心点
+ 生产 h/v 混合尺寸），圆板回归用例同时保留。

| 指标 | run21 | run22 | run23 |
|---|---|---|---|
| setup | PASS（0.6 s） | PASS（1.1 s） | PASS（1.0 s） |
| 请求用例（标准矩形 + h/v 尺寸 + Hole） | **PASS（47.0 s）** | **PASS（44.1 s）** | **PASS（43.6 s）** |
| 圆板回归用例 | **PASS（38.8 s）** | **PASS（38.2 s）** | **PASS（38.3 s）** |
| expected / unexpected / flaky / skipped | 3 / 0 / 0 / 0 | 3 / 0 / 0 / 0 | 3 / 0 / 0 / 0 |

- 连续三跑**全绿**，无 flake；失败历史不再出现。
- 标准矩形用例三跑体积/面积逐项一致（§4.1，孔体积仅在浮点末位相差
  1e-13）；圆板回归数值与修复前逐位一致（§4.2）。
- 冷开导航收尾仍有一次良性 Vite WS `ECONNRESET/ECONNABORTED`（页面关闭连接），
  不影响断言。

### 3.2 修复前历史（保留，不删除）：run18 / run19 / run20

同一旧代码与 flags（缺陷 A/B/C 修复前；第一版 spec 的绕行矩形用例）。

| 指标 | run18 | run19 | run20 |
|---|---|---|---|
| setup | PASS（1.2 s） | PASS（1.0 s） | PASS（1.0 s） |
| 请求用例（10×10 矩形，旧绕行） | **FAIL（39.1 s）** | **FAIL（39.4 s）** | **FAIL（39.4 s）** |
| 替代用例（圆板 + Hole） | **PASS（38.9 s）** | **PASS（38.9 s）** | **PASS（39.0 s）** |
| expected / unexpected / flaky / skipped | 2 / 1 / 0 / 0 | 2 / 1 / 0 / 0 | 2 / 1 / 0 / 0 |

- 「expected=2」= setup + 替代用例；「unexpected=1」= 旧绕行矩形用例。
- 三跑失败点**完全相同**（plate `getSketchV2Output`：`solveStatus=solved`、
  `outputEligible=true`、4 条闭合共享顶点 line 曲线，但 `regions=[]`），
  不是时序 flake；对应缺陷 C（§5）。
- 开发迭代中的红跑（中心矩形/拐角矩形 parser 拒绝、轴对齐尺寸
  unsupported-constraint、零 Region 定位）只用于定位，不计入通过证据；
  加孔直径默认 Ø5 未显式改为 Ø2 的一跑属 spec 缺陷，已修正（不是产品缺陷）。

---

## 4. 实际观测

### 4.1 请求验收用例：生产标准路径（run21 / run22 / run23 实测）

真实 UI 路径：W-03 `SketchDialog`（树 `Top` 自动确认 → `createSketchV2`）
→ 生产 `Sketch.Rectangle` 两点对角画轴对齐矩形（4 line + 可见中心 point +
6 结构约束）→ 生产 `Sketch.Constraint.Fixed` 固定中心点 → 生产
`Sketch.Dimension` horizontal(A→B)=10 + vertical(B→C)=10（两顶点驱动尺寸，
缺陷 B 修复后的精确映射）→ fully constrained → 退出草图 → 生产
`FeatureDialog` 读取 v2 output Region chip、blind 5、确认 → 生产
`HoleDialog`（`VITE_SKETCH_V2_OUTPUT_UI=enforce`）中孔候选**只来自
`getSketchV2Output`**，选圆心 vertex 候选、孔径输入 **2**、终止条件
**完全贯穿**、确认。

| 事实 | 实测（三跑 min=max） |
|---|---|
| 矩形草图 | 5 实体（4 line + 1 point）/ 6 结构约束 + fix + 2 尺寸 = **9 约束**；`solveStatus=solved`；Region **area=100 mm²**（authored 边长实测 `10.07818` → 尺寸驱动 10）；RegionId 为 canonical `lbid_` |
| 板拉伸 5 mm 体积 | **500 mm³**（解析 10×10×5=500；相对误差 **0**；三跑逐位一致） |
| 孔（Ø2，throughAll）后体积 | **484.29281710245203 / 484.2928171024521 mm³**（解析 500−5π=484.29203673205103；相对误差 **1.6113632723e-6**，在 1e-4 容差内；run21 与 run22/23 仅浮点末位相差 1e-13） |
| 孔特征载荷 | BIS `Feature.Params` 含 `positionRefsV2` 恰 1 条 `kind:"vertex"`（canonical `sketchId`/`entityId`/`vertexId` = 圆心），**无** legacy `pointIds`/`vertexRefs` |
| 一次 Undo | 移除孔、体积 **500**（相对误差 0）；拉伸与三张草图 output 保留 |
| 一次 Redo | 恢复孔，体积 **484.29281710245203/…1** |
| 冷开（整页导航 → 新 per-session briefcase） | 体积 **484.29281710245203/…1**（与冷开前逐位一致，rel 1e-9 断言）；孔特征行与 persisted `positionRefsV2`（含 canonical 圆心 vertexId）保留 |
| under-constrained 负例（未约束圆草图） | `HoleDialog` 稳定显示 `data-v2-code=web-sketch-v2-output/output-unavailable`、`data-v2-reason=under-constrained`、确认禁用、零 `applyFeatureOp`、零特征/零体积变化（保持 500） |

实测孔体积略高于解析值（+7.8e-4 mm³，rel 1.6e-6），来自原生 body 质量属性
对圆柱切口的近似求积，不是渲染公差；断言使用记录在案的 **1e-4 相对容差**并
输出实测相对误差。

### 4.2 圆板回归用例（修复前后均通过）

真实 UI 路径：W-03 `SketchDialog`（树 `Top` 自动确认 → `createSketchV2`）
→ 生产 `Sketch.CenterCircle` 画半径 10 → 生产 `Sketch.Constraint.Fixed`
固定圆心 → 生产 `Sketch.Dimension` 直径驱动 20 → 退出草图 → 生产
`FeatureDialog` 读取 v2 output Region chip、blind 5、确认 → 生产
`HoleDialog`（`VITE_SKETCH_V2_OUTPUT_UI=enforce`）中孔候选**只来自
`getSketchV2Output`**，选圆心 vertex 候选、孔径输入 **2**、终止条件
**完全贯穿**、确认。

| 事实 | 实测（修复前后三跑 min=max，逐位一致） |
|---|---|
| 圆板草图 | 直径实测 `19.91922` → 驱动 `20`；`solveStatus=solved`；1 Region；RegionId 为 canonical `lbid_` |
| 板拉伸 5 mm 体积 | **1570.780649489676 mm³**（解析 π·10²·5 = 1570.7963267948967；相对误差 **9.980482480879467e-6**） |
| 孔（φ2，throughAll）后体积 | **1555.0734665921275 mm³**（解析 1570.7963267948967 − 5π = 1555.0883635269477；相对误差 **9.579478034537806e-6**） |
| 孔特征载荷 | BIS `Feature.Params` 含 `positionRefsV2` 恰 1 条 `kind:"vertex"`（canonical `sketchId`/`entityId`/`vertexId` = 圆心），**无** legacy `pointIds`/`vertexRefs` |
| 一次 Undo | 移除孔、体积 **1570.780649489676**；拉伸与两张草图 output 保留 |
| 一次 Redo | 恢复孔，体积 **1555.0734665921275** |
| 冷开 | 体积 **1555.0734665921275**（rel 1e-9 断言）；孔特征行与 persisted `positionRefsV2` 保留 |
| under-constrained 负例 | 同 §4.1 的稳定 fail-closed；保持 1570.780649489676 |

体积读数均为 live MS `getMassProperties` 的原生 body 质量属性；未使用渲染公差
或 mock。

---

## 5. 缺陷 A/B/C：原始失败历史与关闭状态

以下为**修复前**（run18-20 及更早迭代）的原始失败记录，保留作为证据链。
三个人工缺陷已在 2026-12-10 的私有工作树（**默认 off**）修复；本 spec 的
生产标准路径在 run21/22/23 连续三跑全绿（§3.1/§4.1）。

### 缺陷 A：v2 轴对齐矩形批次被严格 parser 拒绝（UI 无法提交矩形）

- 修复前观测：生产 `Sketch.CenterRectangle` 与 `Sketch.Rectangle` 在 UI
  两点提交后稳定返回 `sketch/edit-batch-invalid`（“candidate design fails
  the strict v2 parser”），IPC 诊断帧给出
  `sketch/missing-binding`——“vertex binding `<lbid_…>` does not exist”
  于 `constraints[5].bindings[1].ref.vertexId`；矩形 0 实体落库。
- 根因（类别级）：私有 materializer 的 `resolveNewConstraint` 对
  `draftVertex` 绑定绕过附着链映射，为同批共享角顶点新铸了一个未进入
  materialized design 的 ID。
- **状态：已关闭（2026-12-10，私有工作树，默认 off）。** 修复：
  `resolveNewConstraint` 经 `resolvedRoleVertices` 附着链解析；真正无效的
  draft 引用仍 `sketch/draft-key-unresolved` fail-closed。证据：
  `docs/architecture/C2-W04-V2-RECTANGLE-DRAFT-BINDING-FIX-EVIDENCE-2026-12-10.md`
  （Rectangle/CenterRectangle/AlignedRectangle + 负例 62/62）。
- 本 spec 验证：run21/22/23 的标准 `Sketch.Rectangle` 批次成功落库
  5 实体 / 6 结构约束。

### 缺陷 B：v2 solver worker 的尺寸子族缺口

- 修复前观测：用生产 `Sketch.Dimension` 创建两顶点 **horizontal/vertical**
  驱动尺寸（10/10）时稳定拒绝
  `v2 solver rejected the candidate solve: solver-port/unsupported-constraint`
  （轴对齐距离尺寸当时无精确 legacy 映射）。
- **状态：已关闭（2026-12-10，私有工作树，默认 off）。** 修复：dispatcher
  以派生辅助点 H + 3 条既有方程精确编码 horizontal/vertical 距离（
  `horizontal(H,A)+vertical(H,B)+distance(A,H)=v`，vertical 对称；DOF 净 −1，
  不固定另一轴）。证据：
  `docs/architecture/C3-V2-SOLVER-HV-DIMENSION-FIX-EVIDENCE-2026-12-10.md`
  （真栈 28/28；仅 h/v 驱动 10×10 → solved/regions=1/area=100/拉伸 500）。
- 本 spec 验证：run21/22/23 用生产 `Sketch.Dimension` 的 horizontal(A→B)=10
  + vertical(B→C)=10 驱动矩形；authored 边长实测 10.07818 → 解出 area=100。

### 缺陷 C：尺寸驱动的 line 轮廓输出 0 Region（本用例的直接阻塞点）

- 修复前观测：`getSketchV2Output` 返回 `solveStatus=solved`、
  `outputEligible=true`、4 条闭合共享顶点 line 曲线，但 **`regions=[]`**。
  根因（类别级 + 公共常量）：提取器用 design 的 authored 几何组环，并要求
  其与 solved 顶点位置在 shared
  `SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance = 1e-7` 内一致；
  驱动尺寸使 authored 端点 4.996742671009763 与 solved 端点
  4.9185667752442965（≈0.078 mm）不一致，4 条 line 全部被 near-miss 跳过。
- **状态：已关闭（2026-12-10，私有工作树，默认 off）。** 修复：提取器改为
  solved 语义（line/arc/circle 取 solved 端点/圆心/半径/角度，保留持久身份
  与 1e-7 anchor 不变量），提取器版本 v3 → **v4**；v3 派生记录
  `unsupported-version` fail-closed（每次跑新 fixture，无旧记录）。证据：
  `docs/architecture/C3-V2-SOLVED-PROFILE-EXTRACTION-FIX-EVIDENCE-2026-12-10.md`
  （真栈 27/27；regions=1、area=100、拉伸 500；extrude 70/0、hole 45/0 回归）。
- 本 spec 验证：run21/22/23 的矩形草图 output `regions=1`、area=100、
  拉伸体积 **500**（相对误差 0）。

### 失败证据锚点（保留）

- run18/19/20 的 JSON 与日志：`unexpected=1`，失败信息
  “exactly one closed Region expected; regions=[]”，同一断言三跑一致。
- run1/run2（迭代）日志：缺陷 A 的 `sketch/missing-binding` 诊断；
  run7 日志：缺陷 B 的 `solver-port/unsupported-constraint`；
  run16/18 诊断：design authored 端点 vs solved 端点 + 4 条闭合 line 曲线
  + `regions=[]`。
- 修复前第一版 spec 的绕行（AlignedRectangle + point 实体 +
  point-to-point minimumDistance + coincident）已由生产标准路径替换；
  该绕行在缺陷 C 修复前同样得到 regions=[]（run18-20）。

---

## 6. 负例、Undo/Redo、冷开

### 6.1 标准路径（run21/22/23 实测）

- **负例**：第二个 UI 创建 v2 草图画圆但不 Fix/不尺寸 →
  `getSketchV2Output` 不可用、BIS `SketchOutputRecord.OutputEligible=false`；
  `HoleDialog` 选中该草图后稳定 fail-closed（`web-sketch-v2-output/output-unavailable`
  + `under-constrained`），确认禁用，零 `applyFeatureOp`、零特征/body 变化，
  体积保持 **500**。
- **Undo/Redo**：孔提交后一次标准产品 Undo 移除孔并恢复板体积 **500**
  （相对误差 0），一次 Redo 恢复孔体积 **484.29281710245203/…1**。
  只依赖标准 feature undo，不依赖 sketch output undo 分组。
- **冷开**：显式 flush 后整页导航建立新的 per-session briefcase；体积与冷开前
  逐位一致（**484.29281710245203/…1**，rel 1e-9 断言），孔特征行与 persisted
  `positionRefsV2`（canonical 圆心 vertexId）保留，未丢引用、未回退 legacy。

### 6.2 圆板回归（修复前后一致）

- 负例 / Undo（1570.780649489676）/ Redo（1555.0734665921275）/ 冷开
  （1555.0734665921275，逐位一致）与 §4.2 一致；修复前后数值逐位相同。

---

## 7. 仍开放 / 风险

1. **缺陷 A/B/C：已关闭（工作树，默认 off）**；证据见 §5 的三份修复文档。
   产品默认仍 off；本轮关闭不等于产品启用/CCB。
2. **extractor v4 派生缓存失效**：旧 v3 输出记录 `unsupported-version`
   fail-closed，需要显式重建（派生缓存，不伪造兼容）。
3. **h/v 尺寸退化初值**：若尺寸化轴上两点初值恰好相等（dx=0/dy=0），
   无符号点距方程在初值处梯度为零，求解器可能 failed/conflicting（诚实失败）；
   “拖过零翻转”行为未采集、不宣称。
4. **h/v drag/preview 模式**：solver port 仍拒绝 draggedSet；表达式/负名义值
   由 shared 契约不允许；UI 标注/编辑交互未覆盖。
5. 未覆盖：counterbore/countersink/钻尖/upToNext/blind/多目标 REMOVE 等孔
   变体；孔位画布拾取（本切片只用对话框候选列表）；孔编辑；多 body；
   视觉基线；v2 全量/1:1。
6. 无 CCB/产品启用/能力翻转；无 Gate/Stage/release 变化；无 commit/push/
   publish。
7. E2E 冷开导航收尾时 Vite 代理记录一次良性的 WS
   `ECONNRESET/ECONNABORTED`（页面关闭连接），不影响断言（与既有 v2 extrude
   UI e2e 观察一致）。

---

## 8. 未做 / 边界

- 未修改产品 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
  `docs/README.md`/总表/冻结文件。缺陷 A/B/C 的修复由私有工作树完成
  （默认 off），本切片只重跑 UI e2e 并记录。
- 未提交任何真实数据；隔离栈在两轮运行后均已停止并删卷；live 栈未触碰。
- 证据输出（仓外）：`<temp>/c3-v2-hole-web-20261210/evidence/run18..20`
  （修复前历史）与 `run21..23`（关闭重跑全绿）；JSON 含 EVIDENCE 注释、
  脱敏日志、截图与隔离栈 flags。
- 不宣称 C3/v2 完成、Hole 全变体完成或 Onshape 1:1；无产品启用/CCB/release；
  Gate 不变。
