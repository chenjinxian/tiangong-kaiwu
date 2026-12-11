# v2 草图删除 Web UI 真栈 E2E 证据（`deleteSketchV2`，2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI e2e 证据；不是产品启用、不是 CCB
> 批准、不是能力 full/1:1、不是 C5 开始、不是 release。** 未修改产品
> `src/**`；未 commit / push / publish。真实用户数据未触碰；live 栈未停止/
> 未改动。
>
> 覆盖：Web D3 接线的四个行为面（取消新建 / 清平面、树删除 + HITL、
> 被引用 fail-closed、解引用后删除）；隔离 MS `SKETCH_V2_DELETE=on`、
> `SKETCH_V2_FEATURE_CONSUME=on`；前端 `VITE_SKETCH_V2_MODE=enforce` +
> `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_OUTPUT_UI=enforce`。
> 每个用例在正式运行中跑 **3 次**（另有单用例预跑各 1 次），全部通过，
> **expected 15（含 3 次 setup）/ unexpected 0 / flaky 0**。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0 accepted=0。**

---

## 1. 工件（仅新增；未改产品 `src/**`）

| 工件 | 路径 |
|---|---|
| Spec | `luban-cad/apps/web/e2e/sketch-v2-delete.spec.ts` |
| Playwright config | `luban-cad/apps/web/playwright.sketch-v2-delete.config.ts` |
| Runner（公开仓） | `scripts/e2e-sketch-v2-delete.ps1` |
| 证据输出（仓外、脱敏） | `<temp>/v2-delete-web-runs/{run1,run2,run3}`：JSON、日志、12 张截图/跑、runner 环境与隔离栈 flags |

未修改 `src/**`、shared/RPC/契约、私有后端源码、capability 注册表、
`docs/README.md` 或其他架构总表。

Spec 的四个 cell（与任务用例一一对应）：

1. `cancel pending create / clear plane -> deleteSketchV2 only; no tree/BIS
   residue; cold reopen clean`（用例 1 + 用例 6；清平面同 cell 覆盖）；
2. `tree delete v2 sketch: HITL cancel sends zero RPC, double-click sends one,
   undo/redo/cold reopen`（用例 2 + 用例 5）；
3. `referenced v2 sketch: tree delete fails closed
   (sketch/referenced-by-feature + referrers), zero write`（用例 3）；
4. `dereference (undo extrude) -> v2 sketch delete succeeds; undo/redo/cold
   reopen consistent`（用例 4；解引用采用任务允许的「undo 到无引用状态」）。

---

## 2. 环境与命令

### 2.1 隔离栈（test-only）

- **既有私有 canary harness**：`docs/canary/c3-v2-sweep-uv-web-20261210/
  harness/{docker-compose.yml,stack.mjs}`（私有后端仓）复制到**运行期临时
  目录**后启动；相对既有 harness 只做三处 run-local 改动：
  1. MS env 增加 `SKETCH_V2_DELETE: 'on'`；
  2. `state/stack.json` 的 `flags` 增加同一项（runner 据此硬校验）；
  3. web 端口元数据/隔离端口检查从 15320 改为本次的 **15321**。
  **私有仓源码与 harness 文件均未修改**；临时副本跑完删除。
- 端口（与 live 完全不重叠，启动前/清理后逐一验证 free）：
  Hub `29910` / MS `29911` / WA `29912` / Azurite blob `29900`（queue/table
  `29901/29902`）/ Postgres `29932` / Redis `29979` / Maildev `29925/29980`。
  后端 compose 项目 `v2-delete-web-canary`（独立卷；跑完 `down -v`）。
- **MS**：私有后端 **1.90 工作树源码**经 `tsx` 运行（不是 dist/发布产物）；
  `@luban-cad/shared` 指向本仓 `packages/shared`（`dist/` 含 `deleteSketchV2`
  严格 parser/validator）。
- **隔离 MS flags（仅测试；产品默认全 off）**（runner 落盘
  `isolated-stack-flags.txt`）：

  | flag | 值 |
  |---|---|
  | `SKETCH_V2_DELETE` | **`on`** |
  | `SKETCH_V2_CREATE` / `SKETCH_V2_FEATURE_CONSUME` | `on` / `on` |
  | `RPC_SKETCH_V2_MODE` / `RPC_V2_FIELDS_MODE` | `enforce` / `enforce` |
  | `SKETCH_V2_SOLVER_MODE` | `worker` |
  | `SKETCH_V2_OUTPUT_MODE` / `SKETCH_V2_OUTPUT_RPC` | `enforce` / `on` |
  | `SKETCH_V2_SHARED_VERTEX_REGIONS` | `enforce` |
  | `SKETCH_V2_OUTPUT_UNDO_GROUP` | `off`（标准特征 undo） |
  | `SKETCH_OUTPUT_RECORD_V105_ENABLED` / `NAMING_V2_ENABLED` | `true` / `true` |
  | `SESSION_ISOLATION_MODE` / `SESSION_BRIEFCASE_LAYOUT` / `DIRECT_EDIT_GUARD_MODE` | `enforce` / `per-session` / `enforce` |

- **Web 测试构建**（Vite `127.0.0.1:15321`，独立 server，
  `reuseExistingServer=false`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑
  Undo/Redo；冷开由 helper 显式 flush）。**未新增/未设置**
  `VITE_SKETCH_V2_DELETE`：Web 删除门与创建门是同一组合（D3 设计）。
- **文档**：每个 cell 用 API 新建一个**全新 B-model 文档**（带
  `data.luban.modelMode='B'` 标记），Part Studio 1.0.5 scope 由产品 resolver
  首开创建；无预置 fixture、无 mock、无手改字节。
- **写入纪律**：所有创建/编辑/删除均经**产品 UI**（SketchDialog、草图工具
  画布数据点、FeatureDialog、树右键菜单、HITL 对话框、Ribbon Undo/Redo）；
  测试代码只用页面 RPC 做**读**断言（`listSketches`、`getSketchDesign`、
  `getSketchV2Output`、`getMassProperties`、`getFeatureTree`、`getBodies`）
  和页面 ECSql/BIS 只读快照。传输 spy 只旁听页面自己的 `/ipc` WebSocket。

### 2.2 命令

```powershell
# 隔离栈由既有私有 canary harness（run-local 临时副本 + SKETCH_V2_DELETE=on）
# 起停；以下环境变量显式指向 299xx（禁止 live 默认端口）：
#   E2E_HUB_URL=http://127.0.0.1:29910
#   E2E_MS_URL=http://127.0.0.1:29911
#   E2E_WA_URL=http://127.0.0.1:29912
#   E2E_AZURITE_ENDPOINT=http://127.0.0.1:29900
#   E2E_TEST_USER_EMAIL/PASSWORD=<隔离 Hub admin（harness secrets；显式提供，
#     runner 不再回落 root .env/live admin）>
#   SKETCH_V2_STACK_STATE=<harness state/stack.json>
powershell -NoProfile -File scripts/e2e-sketch-v2-delete.ps1 `
  -OutDir <temp>\v2-delete-web-runs\runN -WebPort 15321
```

Runner 拒绝 live 端口；`SKETCH_V2_STACK_STATE` 存在时硬校验
`SKETCH_V2_DELETE=on`、`SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`、
`SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`。
workers=1、retries=0；每跑备份/恢复生产 e2e session 文件；证据做 JWT/令牌/
绝对路径脱敏。

### 2.3 清理（已执行）

- `stack.mjs cleanup`：杀宿主 Hub/WA/MS 进程 + `compose down -v` + 删除
  env/state/logs/ms-cache/profile（保留 empty evidence 目录）。
- 验证：299xx 与 15321 **全部 free**；`v2-delete-web-canary` 无残留卷；
  live `luban-bff` + `tiangong-kaiwu-release-*` 共 9 个容器列表不变
  （跑前/跑中 runner 快照 `docker-containers-unchanged=True`；清理动作只
  移除隔离项目自己的容器，属预期）；live nginx :5301 仍 HTTP 200；生产 e2e
  session 文件已从跑前备份恢复。

---

## 3. 运行统计

### 3.1 单用例预跑（直接 Playwright，每 cell 1 次；仅用于开发期定位）

| cell | 结果 | 用时 |
|---|---|---|
| 取消新建 / 清平面 | PASS | 17.8 s |
| 树删除 + HITL | PASS | 14.4 s |
| 被引用 fail-closed | PASS | 21.0 s |
| 解引用后删除 | PASS | 25.4 s |

### 3.2 正式运行（checked-in runner；同一代码与 flags）

| 指标 | run1 | run2 | run3 |
|---|---|---|---|
| setup | PASS（0.6 s） | PASS（1.1 s） | PASS（1.0 s） |
| cell 1 取消/清平面 | **PASS（14.3 s）** | **PASS（14.2 s）** | **PASS（14.2 s）** |
| cell 2 树删除 + HITL | **PASS（14.2 s）** | **PASS（14.1 s）** | **PASS（14.1 s）** |
| cell 3 被引用 fail-closed | **PASS（20.6 s）** | **PASS（20.4 s）** | **PASS（20.6 s）** |
| cell 4 解引用后删除 | **PASS（26.8 s）** | **PASS（24.8 s）** | **PASS（24.9 s）** |
| expected / unexpected / flaky / skipped | **5 / 0 / 0 / 0** | **5 / 0 / 0 / 0** | **5 / 0 / 0 / 0** |
| 总时长 | 81.4 s | 79.2 s | 79.6 s |

- 连续三跑全绿，**无 flake、无 retry**。加预跑后每个用例各跑 **4 次**
  （任务要求 ≥2，建议 3）。
- 每跑各生成 12 张截图（4 cell × 3 节点：删后/redo/冷开等），均为运行期
  临时产物；仓内不新增二进制证据。

---

## 4. 断言事实（run1 代表值；三跑逐项一致）

### 4.1 cell 1：取消新建 / 清平面（用例 1、6）

- 全新文档基线：`getFeatureTree` 0 行、BIS `Sketch/SketchDesign/Output` 0 行、
  `getMassProperties` 体积 **0**；`listSketches` 0。
- 产品 UI 选 `Top` 自动创建 v2 草图 `0x20000000007`（1 次
  `createSketchV2`，设计 0 实体）。点 SketchDialog ✗：
  - **恰好 1 次 `deleteSketchV2` 发送帧**，`applyFeatureOp` **0**（无 legacy
    `deleteSketch` 回退）；对话框关闭、`sketchActive=false`；
  - 树行/`listSketches`/BIS Sketch 行全部消失，BIS 指纹与基线**逐项相等**；
  - 体积仍 0；无错误 toast。
- 再创建第二张 v2 草图 `0x20000000011`，点平面字段 ×（清除平面）：
  - **恰好 1 次 `deleteSketchV2`**、`applyFeatureOp` 0；对话框**保持打开**、
    plane chip 清空、`sketchActive=false`；草图行/BIS 行消失、体积不变；
  - 随后点 ✗ 关闭对话框：**0 次新的 `deleteSketchV2`**（receipt 已清理，
    不重复删除）。
- 冷开（flush + 整页导航 + 新 per-session briefcase）：树 0 行、
  `listSketches` 0、BIS 指纹与全新文档基线相等、体积 0。

### 4.2 cell 2：树删除 + HITL（用例 2、5）

- 产品 UI 创建并 ✓ 提交一张未引用 v2 草图（设计 0 实体），树行可见。
- 树右键「删除」→ **HITL 确认框出现**（`v2-sketch-delete-dialog`，
  aria-label 含 "v2"）：
  - 点「取消」：`deleteSketchV2` **0**、`applyFeatureOp` **0**、草图行/设计
    保留、体积不变；
  - 再次右键删除 → HITL → **两次同步 DOM click** 确认按钮：恰好
    **1 次 `deleteSketchV2`**（重入守卫；一次事务）、`applyFeatureOp` 0；
    树行/`listSketches`/BIS Sketch/SketchDesign/Output 行回到基线 0；
    体积不变；成功 toast 不含任何 `sketch/*` 稳定码（无假失败）。
- 一次标准 Undo：草图行恢复、`getSketchDesign` 返回**同一 canonical
  `lbid_`**（run1 `lbid_7a5b8255b549b6da1b3d0ee5de0b298d`；run2/run3 各为
  不同文档的现有 `lbid_`，均与删除前 design 相同）、BIS Sketch 行恢复。
- 一次 Redo：草图行/`listSketches`/BIS 行再次消失。
- 冷开：树 0 行、无草图行、BIS 指纹等于全新文档基线、体积 0。

### 4.3 cell 3：被引用 fail-closed（用例 3）

- 生产 UI 创建 v2 圆草图（中心圆 + `Sketch.Constraint.Fixed` 圆心 + 生产
  `Sketch.Dimension` Ø10），strict `getSketchV2Output` 输出 1 个 Region
  （面积 π·5²，误差 ≤1e-5）；生产 FeatureDialog 拉伸 5 mm，读 v2 Region
  chip 并提交 `applyFeatureOp`。
- 真实 native 体积：`getMassProperties` = **392.6912415860832 mm³**，
  解析 π·5²·5 = **392.69908169872417**，相对误差
  **1.9964682899304427e-05**（容差 1e-4；三跑同值）。extrude feature
  元素 id `0x20000000019`。
- 树右键删除该草图 → HITL → 确认：toast 出现稳定码
  **`sketch/referenced-by-feature`**，并携带 **referrers =
  extrude feature 元素 id `0x20000000019`**（去重列表，去引用特征前拒收）。
- 零写/无假成功：恰好 1 次 `deleteSketchV2`（被后端拒收）、
  `applyFeatureOp` 0；草图行与设计仍可读（同一 canonical `lbid_`）；体
  数量 1、体积不变；BIS 指纹（Sketch/SketchDesign/Feature/BodySolid/
  SketchOutputRecord id 集合）与删除前**逐项相等**。

### 4.4 cell 4：解引用后删除（用例 4）

- 同 cell 3 的圆板；一次标准 Undo 移除**最后提交的 extrude**：
  feature 行消失、体积回 **0**、草图保留（任务显式允许「undo 到无引用
  状态」；避免 M1 `deleteFeature` 会话内不重算的已知语义混入本用例）。
- 树删除该草图 → HITL → 确认：**成功**（无 `sketch/*` 错误 toast），
  恰好 1 次 `deleteSketchV2`、`applyFeatureOp` 0；树行/`listSketches`
  消失、体积保持 0。
- 一次 Undo：草图恢复（同一 canonical `lbid_`），体积仍 0（extrude 的
  undo 不被连带复活）；一次 Redo：草图再次删除。
- 冷开：树 0 行、无草图/BIS Sketch/BIS Feature；BIS BodySolid 数量等于
  全新文档初始基线（1，resolver 的 init BodySolid，无质量），体积 0。

---

## 5. 范围与不宣称

- 不是 AIRR/ADR/CCB 批准或产品启用；后端 `SKETCH_V2_DELETE` 默认仍
  `off`，Web gate 默认仍 off；本次只在隔离栈/测试构建开启。
- gate-off（disabled）负例不在本 e2e 重复：由私有 D1 真栈 82/82
  （`off → restart on`、BIS byte-identical 零写）与 Web jsdom 覆盖。
- 不是 Onshape 被引用草图删除/取消 pending 草图的 1:1 证据；HITL 为
  D3 设计选择。
- 不改变 Gate/Stage/能力账本/冻结矩阵/W0；未编辑 `docs/README.md` 或
  其他总表；未 commit/push/publish。

---

## 6. 仍开放 / 风险

1. **取消路径 pin 来源**：SketchDialog 使用 create receipt 的创建后设计
   head；若 pending 草图在创建后先被编辑再 ✗/清平面，删除会稳定
   `sketch/base-stale`（草图/对话框保留、无 legacy 回退）。本 e2e 未覆盖
   「创建后编辑再取消」。
2. **双击确认的注入形态**：e2e 用同一 JS task 内两次同步 DOM `click()`
   命中产品重入守卫（`deletingV2SketchRef`），三跑稳定；未使用 OS 级
   `dblclick`（首击后 HITL 立即卸载，物理双击在真实浏览器中天然只落一
   次）。若后续要覆盖真实指针双击，可另加但非本切片缺口。
3. **成功 toast 只做否定断言**：成功删除断言树/BIS/体积与「无 `sketch/*`
   错误码」，未绑定成功文案；失败面绑定稳定码 + referrers。
4. **真栈引用类别**：只覆盖 `regionRefs`（extrude）这一真实几何引用；
   `positionRefsV2`/`endVertexRefV2`/`axisRefV2`/`pathRefV2`/`sectionRefs`/
   legacy 载体/suppressed/损坏 params 等由私有 D1 StandaloneDb 矩阵覆盖。
5. **D-5 幂等强度**：Web 每命令新 key；后端 receipt 仍 journal-only（undo
   后旧 key 是新命令）。本 e2e 未做 UI 级重放/跨会话 durable 幂等。
6. **读面已知缺口**：删除后按元素 id 调 `getSketchDesign` 的 unavailable
   信封携带非 canonical `sketchId`（D1 已记录）；本 e2e 删除后改用
   `listSketches`/树/BIS 断言，未静默兼容该缺口。
7. **单用户/单会话**：ACL、写租约竞争、多会话并发、审计/OpLog 未覆盖。
8. **harness 复现性**：隔离栈基于私有既有 canary harness 的 run-local
   临时副本（+1 个测试 flag），未提交；私有 harness 后续若漂移，复现时
   需按 §2.1 的三处改动重新对齐。Vite 端口 15321 与后端 299xx 段为本次
   占用，均为 test-only。

---

*Test-only 隔离真栈 UI e2e 证据；2026-12-10；未 commit/push/publish；
未启用能力；Gate 不变。*
