# V2 草图创建 → 画几何 → 约束/尺寸 → output → 拉伸 UI 真栈 E2E 证据（2026-12-09）

> 状态：**Default-off 测试切片 + 隔离真栈 UI E2E 证据；不是 ADR/CCB 批准、
> 不是 C2/C3/v2 完成、不是产品启用、不是 1:1。** W-03（`createSketchV2`）、
> C2 v2 画图/约束/尺寸、C3 v2 `SketchOutput` 拉伸消费、output enforce、
> shared-vertex Regions 与 undo group 仅在本隔离测试栈/测试构建开启；产品默认
> 全部保持 off。未 commit/push/publish/release；真实用户数据未触碰。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 目标与范围

证明已交付的 W-03 / C2 / C3 切片能在**真实浏览器 + 真实 Vite + 隔离 Hub/MS/WA/
Azurite + 真实 1.0.5 briefcase** 上协同完成一条完整用户链：

1. UI 新建 v2 草图（生产 `SketchDialog` enforce 分支 → `createSketchV2`）；
2. UI 画圆（生产 `Sketch.CenterCircle` v2 写路径）；
3. UI Fix 圆心 + 直径驱动尺寸（生产 `Sketch.Constraint.Fixed` /
   `Sketch.Dimension` v2 写路径，值弹层）；
4. 通过产品读面确认 `outputEligible=true` 与唯一闭合 Region；
5. UI 退出草图，生产 `FeatureDialog` 选中 v2 输出、输入 blind 距离并提交；
6. 解析体积 oracle（圆 πr²h）验证真实 body；
7. under-constrained 负例：生产对话框 fail-closed、零 feature/body/体积变化；
8. 一次标准产品 Undo 移除特征/几何（草图保留），一次 Redo 恢复；
9. 全页导航冷开（新 per-session briefcase）后体积与 Region 身份一致。

不在本切片：其他草图工具/尺寸子族、Region 选择 UI、拉伸编辑、多 body、跨多特征
undo、v1 退役、产品启用；**不宣称 C2/C3/v2 全量或 1:1**。

---

## 2. 工件与运行环境

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-create-extrude.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-create-extrude.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-create-extrude.ps1` |
| 证据输出（仓外、脱敏） | `<temp>/v2-sketch-extrude-ui-e2e-run7|run8|run9`：JSON、日志、截图、flags |

隔离拓扑：Hub `29110` / MS `29111` / WA `29112` / Azurite `29100`；Vite
`127.0.0.1:15314`（独立测试 server，`reuseExistingServer=false`）。**绝不使用
live 5300/5301/5400/5401/5402/10500**；跑完停止隔离栈并验证上述端口全部空闲
（live 端口保持原样）。

Fixture：真实 LubanCAD **1.0.5** v2-sketch iModel（一个 scoped Part Studio +
一张空 v2 草图），经隔离 Hub `fromBaseline` 上传并由 WA 转为 CloudSqlite
baseline；每次跑使用新的项目名与库名，不复用上一轮数据。

### 2.1 测试栈 flags（仅隔离测试；产品默认 off）

| 位置 | flag | 运行值 |
|---|---|---|
| MS | `RPC_SKETCH_V2_MODE` | `enforce` |
| MS | `RPC_V2_FIELDS_MODE` | `enforce` |
| MS | `SKETCH_V2_SOLVER_MODE` | `worker` |
| MS | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
| MS | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
| MS | `SKETCH_V2_OUTPUT_UNDO_GROUP` | `on` |
| MS | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
| MS | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
| Web 测试构建 | `VITE_SKETCH_V2_MODE` / `VITE_SKETCH_V2_EDITOR` | `enforce` / `enforce` |
| Web 测试构建 | `VITE_SKETCH_V2_OUTPUT_UI` | `enforce` |
| Web 测试构建 | `VITE_E2E_HOOKS` / `VITE_B_MODEL_ENABLED` | `true` / `true` |
| Web 测试构建 | `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS` | `600000`（只为在 push 边界前跑 undo/redo；冷开用显式 flush；产品默认不变） |

无 shared/RPC 契约字段变更；无 capability/manifest/产品注册变更；默认构建不能
注册/启用本 v2 UI 路径。

---

## 3. 实际 cells

| # | Cell（真实 UI 路径） | 结果 | 观测 |
|---|---|---|---|
| 0 | auth setup | PASS | 3.1–3.4 s |
| 1 | Ribbon「草图」→ SketchDialog enforce → 树 `Top` 基准面自动确认 → `createSketchV2` | PASS | 传输恰 1 次 `createSketchV2`；新草图 paramsVersion=2、空 v2 design；`sketch.isActive=true`；v2 readout `data-mode=enforce` |
| 2 | `Sketch.CenterCircle` 两次真实画布数据点 | PASS | 恰 1 次 `applySketchEdit`；1 个 circle 实体 + 持久 center vertex（server `lbid_`）；绘制半径 ≈10.0189 mm |
| 3 | `Sketch.Constraint.Fixed` 点击圆心 | PASS | 恰 1 次 `applySketchEdit`；design 持久 1 个 `fix` 约束 |
| 4 | `Sketch.Dimension` 点圆 + 放置 → 值弹层输入 `20` | PASS | 弹层实测 20.03779 → 驱动 diameter=20；恰 1 次 `applySketchEdit`；rev=4 |
| 5 | 产品读面 `getSketchV2Output` + BIS `SketchOutputRecord` | PASS | `ready`、solveStatus=`solved`、`outputEligible=true`、恰 1 个闭合 Region；BIS `OutputEligible=true` |
| 6 | 退出草图 → 树行出现 → `FeatureDialog` v2 输出 chip + blind 距离 5 + 确认 | PASS | chip `data-region-id` 与 output Region 一致、`data-region-sketch-revision`=4；恰 1 次 `applyFeatureOp`；BIS 1 个 extrude feature + BodySolid；体素体积见 §4 |
| 7 | 一次标准产品 Undo → 一次 Redo | PASS | undo 后 feature 行回到初始(0)、体积=0、草图 rev/designHash/实体/output 保留；redo 后 feature/体积恢复 |
| 8 | under-constrained 负例（第二个 UI 创建 v2 草图 + 未 Fix/未尺寸的圆） | PASS | `getSketchV2Output` 不可用（`under-constrained`）；FeatureDialog 提交前 fail-closed：稳定 `region-error` `data-v2-code=web-sketch-v2-output/output-unavailable`、`data-v2-reason=under-constrained`、确认禁用；零 `applyFeatureOp`、零 feature/body/体积变化 |
| 9 | 冷开（全页导航 → 新 per-session briefcase） | PASS | 体积与冷开前一致；1 feature、1 body；`outputEligible=true`；RegionId/signature 与冷开前一致 |

**三跑统计**（run7 / run8 / run9，同一代码与 flags）：

| 指标 | run7 | run8 | run9 |
|---|---|---|---|
| expected / unexpected / flaky / skipped | 2 / 0 / 0 / 0 | 2 / 0 / 0 / 0 | 2 / 0 / 0 / 0 |
| 主用例耗时 | 49.5 s | 50.2 s | 50.1 s |
| 传输 `createSketchV2` / `applySketchEdit` / `applyFeatureOp` | 2 / 4 / 1 | 2 / 4 / 1 | 2 / 4 / 1 |

说明：`createSketchV2=2` = 正例草图 + 负例草图；`applySketchEdit=4` = 圆 +
Fix + 直径 + 负例圆；`applyFeatureOp=1` = 唯一成功的拉伸提交。

开发迭代中的红跑（等待语义、按钮/弹层 testid、体积断言精度、init body undo
语义、1.0.5 树投影缺口）只用于定位，不计入通过证据；最终 **run7/run8/run9
连续三次全绿**，上面记录的是这三跑的实际观测。

---

## 4. 体积与 Region 事实

- 解析 oracle：半径 10 mm（直径驱动 20）× blind 5 mm → **π·10²·5 =
  1570.7963267948967 mm³**。
- 三跑真实 `getMassProperties` 体积均为 **1570.7806494896756 mm³**
  （min=max；相对误差 **9.98048248116897e-6**）。断言使用**记录在案的 1e-4
  相对容差**，并在日志/证据中输出实际相对误差；没有用绝对 epsilon 或宽松断言
  掩盖差异。该差异来自真实 body 的质量属性读取（体素/多面体求积），不是渲染
  公差或伪造值。
- 正例 Region：每跑恰 1 个 Region；`RegionId` 为 canonical `lbid_`，
  `signature` 为 `sketch-region-signature-v1:{...}`；冷开后同跑内 RegionId/
  signature 不变。**跨跑 RegionId 不同是预期**（每跑新建 fixture 文档/设计身份）。
- 设计身份：正例草图 rev=4，designHash 为 `sha256:` 规范值；undo 后 rev/
  designHash 不变，输出仍 eligible。

---

## 5. Undo / 冷开语义（实际观测）

- **一次** 标准产品 Undo：移除 extrude 特征与拉伸几何（质量体积=0，feature
  行回到初始 0）；草图 design head（rev=4/designHash/实体）与
  `SketchOutputRecord` 保留且仍 `outputEligible=true`。
- Fixture 自带 document-init `BodySolid`：本轮首次 NEW extrude 复用该 body 元素；
  undo 后该空 body 元素仍存在（BIS body 行=1，体积 0），没有新增 body 元素。
  因此“移除 body”按**特征+几何/体积**断言，不把 init body 元素误当新增实体。
- **一次** 标准产品 Redo：恢复 extrude feature 与 1570.78 mm³ 体积。
- 冷开：全页导航建立新的 per-session briefcase；推送前的显式 flush 保持变更；
  冷开后 1 extrude feature、1 body、体积 1570.7806494896756 mm³，输出仍
  eligible，RegionId/signature 与冷开前一致。

---

## 6. 发现并最小修复的集成缺口

1. **测试等待语义（spec-only）**：SketchDialog 打开时草图工具条已可见（工具
   按钮仍禁用）；“工具条可见”不等于创建完成。Spec 改为显式轮询
   `store.sketch.isActive/activeSketchId`，并区分创建错误 alert。无产品改动。
2. **尺寸值弹层 testid（spec-only）**：v2 尺寸候选使用生产
   `SketchValuePopup`，输入 testid 是 `sketch-value-input`（非 v1 的
   `sketch-dimension-input`）。Spec 使用实际 v2 读面。无产品改动。
3. **1.0.5 `getFeatureTree` v2 参数投影缺口（私有后端最小只读修复）**：
   在 `RPC_V2_FIELDS_MODE=enforce` 的 1.0.5 文档上，拉伸提交后树刷新对
   legacy-inline 特征行调用严格 ParamsEnvelope 读取（该 reader 按设计上限
   1.0.4），整棵树返回 `PARAMS_SCHEMA_UNSUPPORTED`，UI 显示“加载失败”，阻塞
   树/body 验证。最小修复：投影前先解析行权威——**legacy-inline 行不发布
   v2 参数声明**（基础树已用同一权威解析器物化相同 legacy params）；
   `paramsVersion=2` 权威行仍走严格 reader 并在不支持 schema 上 fail-closed。
   私有回归：投影单测 **13/13 PASS**（新增 1.0.5 legacy-inline 用例），既有
   v2 fields 套件 **46/46 PASS**，`tsc --noEmit` clean。默认 off/≤1.0.4 行为
   不变；无 v1 行为变更；无 shared/RPC 契约变更；不是产品启用。
4. **草图层无 v2 badge**：树 v2 徽标只针对 feature/body 身份；草图行不带该
   徽标。Spec 不把徽标作为草图层断言（草图身份由 `listSketches`
   paramsVersion=2 + `getSketchDesign` 证明）。非阻塞。
5. **init BodySolid 的 undo 语义**：见 §5；按体积/特征断言，不假设 body 元素
   随 undo 删除。

---

## 7. 未决风险 / 诚实边界

- 负例本轮实际走的是**产品提交前门**（确认禁用 + 稳定 region-error + 零
  `applyFeatureOp`）；后端自身的 `sketch/output-unavailable` fail-closed 已由
  C3 隔离真栈证据覆盖，本 spec 未重复提交被 UI 禁止的载荷。若未来 UI 门回退
  为允许提交，spec 的备用分支会断言后端拒绝，但本轮未执行该分支。
- 只覆盖 circle + Fix + diameter + blind ADD 一条链；矩形/其他尺寸子族/其他
  约束、Region 选择 UI、拉伸编辑、多 body、跨多特征 undo 未覆盖。
- 体积断言为真实质量属性 vs 解析公式，容差 1e-4 相对（实测 1.0e-5）；不构成
  对超出该精度的 native 体积声明。
- 测试构建使用长 autosave debounce 以保留 undo 窗口；冷开依赖显式 flush。
  这只是测试构建配置，产品默认 20 s 防抖不变。
- 冷开导航收尾时 Vite 代理记录一次良性的 WS `ECONNABORTED`（页面关闭连接），
  不影响断言/结果。
- 无 CCB/产品启用/能力翻转；无 Gate/Stage/release 变化；无 v2 全量/1:1 声明。

---

## 8. 证据路径（仓外）

- `<temp>/v2-sketch-extrude-ui-e2e-run7/`
- `<temp>/v2-sketch-extrude-ui-e2e-run8/`
- `<temp>/v2-sketch-extrude-ui-e2e-run9/`

每个目录包含：脱敏 Playwright JSON（含 EVIDENCE/NOT RUN annotations）、脱敏
stdout 日志、`runner-environment.txt`、`isolated-stack-flags.txt`、5 张脱敏
截图（创建/全约束/拉伸成体/负例 fail-closed/冷开）。Token 与绝对路径已脱敏；
生产 auth session 文件在 runner 结束时恢复原字节。隔离栈已停止，29100/
29110/29111/29112/15314 无监听；live 端口未被触碰。
