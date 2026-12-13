# S4b test-only 规划器 E2 集成证据（2026-12-13）

> **状态：E2 test-only 规划器集成 PASS（2026-12-13）；不是产品 E2/UI 证据、**
> **不是 live 证据、不是 1:1、不是工具启用、不是接口冻结、不是发布、不是人类 QA。**
> **`Sketch.Midline` / `sketchTransform` 仍禁用且未接线；测试页面适配器只在**
> **test-only 页面内动态导入规划器/计划层/编辑器模块，走真实**
> **`createSketchEditBatch` → shared 严格 `build()` → `commitSketchV2Edit` →**
> **`applySketchEdit` 写管道。S4b 未完成；E3/live/QA 未执行。**
>
> 依据：`../architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md`
> （Owner 2026-12-13 按 D-S4B-01 B 授权 E1；v1-equivalent、非 1:1 caveat）；
> `../architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md`；
> `../evidence/S4-S5-GATE-MATRIX-2026-12-12.md`；
> `../evidence/S4B-WEB-PLANNERS-STATIC-2026-12-13.md`（E1 静态证据）。

## 1. 任务与范围

| 项 | 值 |
|---|---|
| Task | `FT-08 / S4b` E2 test-only 规划器集成（Midline + translation-only Transform） |
| 提交 | `9455ebaed9` `test(web): add S4b test-only planner E2 integration`（2026-12-13；仅 spec/config/runner 三个测试文件） |
| 范围 | 独立 Playwright spec（仅测试选择/端口隔离）+ 独立 config + runner；test-only 页面适配器动态导入规划器/计划层/编辑器模块 |
| 写管道 | 真实 `createSketchEditBatch` → shared 严格 `SketchEditBatchBuilder.build()` → `commitSketchV2Edit` → `applySketchEdit` |
| 未修改 | shared/RPC/schema、私有 backend/native、产品工具/Ribbon/store/disabled set/capability 账本 |
| 非目标 | 产品 UI/工具启用、SK-C02/SK-E09 live 采集、1:1、output/Region 产品证据、E3、发布/QA |

- 环境：既有 `tiangong-kaiwu-release` Hub/WA/Azurite，经代理 `:29100`/`:29102`/`:29105`
  访问；modeling-server 是 candidate artifact-layout 宿主进程（local, non-release），
  经代理 `:29101` 访问（候选进程本身监听 `:5401`）。只有 Vite test server（`:15316`）
  与本次新建 Hub 项目隔离；**不是隔离 compose 栈、不是 fresh DB**。
- 不使用 live :5300/:5400/:5401/:5402/10500 直连端口；E2E 端点只走上述代理。
- 被测文档仍是真实 1.0.5 greenfield v2-sketch fixture，经既有 release Hub 打开为真实
  MS briefcase；每次 runner 调用创建新 Hub 项目。
- **不是产品 E2**：没有工具注册、Ribbon 入口或 UI 手势；规划器只在 test-only 页面
  适配器中调用。页面会话 `sessionId` 是 helper 合成的
  `s4b-e2e-page-session`（`borrowed=true`），**不是真实租约/会话身份**；真实 briefcase
  连接由页面自身持有。

## 2. 交付物

| 文件 | 作用 |
|---|---|
| `luban-cad/apps/web/e2e/sketch-v2-s4b-planners.spec.ts` | 独立 test-only E2 spec：真实 fixture + 页面适配器；5 个正常批次（A–E）+ undo/redo + 本地失败探针 + push + 冷重开 |
| `luban-cad/apps/web/playwright.sketch-v2-s4b.config.ts` | 独立 Playwright config：自起 Vite（默认 :15316，`reuseExistingServer:false`）；拒绝 live/已知 e2e 端口；test-build 自动保存 debounce 600000 ms；JSON/list reporter；截屏/trace off |
| `scripts/e2e-sketch-v2-s4b.ps1` | 仓内 runner：校验端点/stack state/候选树；起停自身 Vite；证据脱敏；恢复 auth session；检查端口释放与 Docker 容器不变 |

页面适配器（spec 内）动态导入：

- `internal/sketch-v2-readsurface.ts`（严格读面解析）；
- `internal/sketch-v2-editor.ts`（`createSketchEditBatch` / `commitSketchV2Edit`）；
- `internal/sketch-v2-edit-plan.ts`（S4a 计划步骤映射/提交助手）；
- `internal/sketch-v2-midline-plan.ts`、`internal/sketch-v2-transform-plan.ts`。

适配器构造页面本地 `SketchV2EditCommitSystem`，经页面已认证的 `/ipc` 会话调用
`window.__lubanE2EApp.callFeatureRpc('applySketchEdit', ...)`；不新增产品代码路径。
`Sketch.Midline` / `sketchTransform` 未在 `SKETCH_V2_DISABLED_COMMANDS` 中移除，
spec 也不注册/点击任何工具。

## 3. 测试环境与门禁

| 项 | 值 |
|---|---|
| 浏览器 | 真实 Chromium（Playwright），独立 Vite test server |
| Web 端口 | 默认/本次 `15316`；runner 拒绝 live 与已知 e2e 端口，并确认运行后释放 |
| Stack | 既有 release Hub/WA/Azurite（经 291xx 代理）+ candidate MS 宿主进程（local, non-release，经 `:29101` 代理）；非隔离 compose 栈、非 fresh DB |
| Fixture | 1.0.5 greenfield v2-sketch `.bim` + Part Studio scope；运行期临时产物，不提交 |
| Output | `SKETCH_V2_OUTPUT_MODE=off`；spec 断言零 `SketchOutputRecord` |
| Stack state | `SKETCH_V2_STACK_STATE` 必填：可读 JSON，11 个精确 flags + `highWaterDir` 必须是空目录；**flags 为 operator 声明，runner/spec 不做进程内省**，不是 artifact/provider 证明 |
| 预检 | Node 侧在任何 Hub/MS 写之前校验 stack state；runner 侧同样校验（双保险） |

11 个精确 flags（runner 与 spec 同步）：

```
RPC_SKETCH_V2_MODE=enforce
RPC_V2_FIELDS_MODE=enforce
SKETCH_V2_CREATE=on
SKETCH_V2_DELETE=on
SKETCH_V2_SOLVER_MODE=worker
SKETCH_V2_SHARED_VERTEX_REGIONS=enforce
NAMING_V2_ENABLED=true
SKETCH_OUTPUT_RECORD_V105_ENABLED=true
SKETCH_V2_OUTPUT_MODE=off
LUBAN_SOLVER_PROFILE=local-lan
LUBAN_SOLVER_MODE=worker
```

其他 runner 门禁：

- 拒绝把 `E2E_HUB_URL`/`E2E_MS_URL`/`E2E_WA_URL`/`E2E_AZURITE_ENDPOINT` 指向 live
  直连默认端口；四个 URL 与 fixture/scope 必填；manifest 可选但启用时对 scopeId/
  sha256 失败即拒跑。
- 候选 MS 的 `dist/main.js` 与 solver addon 必须存在（可用 `-SkipCandidateCheck`
  显式跳过，本运行未跳过）；存在性检查不等于 gates 内省。runner 的健康探测走
  `E2E_MS_URL/health`（代理），不直连 `:5401`。
- 运行后在 `finally` 恢复 Playwright auth session 原始字节；证据文本脱敏
  JWT/bearer/token/password/UUID/briefcase session/绝对路径；成功时删除 run-local
  Playwright artifacts；记录 Docker 容器名/镜像前后不变；确认 Web 端口释放。
- 未执行项一律写“未执行”，不得写 PASS。

## 4. 最终运行

- 入口：`powershell -NoProfile -File scripts/e2e-sketch-v2-s4b.ps1`（既有 release stack、
  291xx 代理与 candidate MS 已运行，候选 MS 由 operator 按上述 gates 启动；测试未自起栈）。
- 结果：**2 passed（1 auth setup + 1 spec）/ 0 skipped / 0 unexpected / 0 flaky**，
  总时长 **20.0s**（JSON `duration=19976.839 ms`），**无 NOT RUN**。
- 证据目录：`%TEMP%\sketch-v2-s4b-e2e-20261213-112621`（已脱敏；含 runner 环境/
  stack flags/teardown/JSON/log）。原始 token、私有路径与 native 证据不提交。
- spec 总耗时 14.5s；其余为 auth setup 与服务启动。

## 5. 覆盖细胞与持久化断言

| 细胞 | 计划/操作 | 真栈结果 |
|---|---|---|
| **A** | S4a 计划：createEntity L1 `(0,0)→(10,0)` + L3 `(20,0)→(30,0)` | **rev2/seq2**；2 个 entity idMap；L1/L3 顶点几何精确；零约束；legacy params 不变；一个 aspect/Sketch 行/journal event+projection |
| **B** | createEntity L2，`vertexAttachments` 把 L2/start 附到已持久化 L1/end（SK-C13 共享顶点） | **rev3/seq3**；L2 1 个 entity idMap；L1/end 成为共享顶点（owner L1/end，`sharedOwners=[L2/start]`），顶点身份保持；L2 end `(10,10)`；HEAD +1 |
| **C** | Midline 规划器固定 3 op（line → point → midpoint）经同一 seam 提交 | **rev4/seq4**；line `(8,-1)→(-4,7)`，point `(2,3)`，midpoint 约束 bindings 精确为 point-vertex + line-entity；CommandJournal/projection solve `underConstrained`、`dof=12`；**不**断言 `outputEligible` |
| **D** | translation-only Transform：只选 L3，delta `(2,-3)` | **rev5/seq5**；`updateEntity` 恰 1 条且仅 L3；L3 `(22,-3)→(32,-3)`；`idMap` 为空；其它实体/顶点/约束逐字不变 |
| **E** | translation-only Transform：只选 L1，delta `(1,2)`；按共享顶点 all-owner 展开 | **rev6/seq6**；`updateEntity` 只在 L1+L2 上、按 canonical entity-ID 顺序；共享顶点身份保持、nominal `(11,2)`；L2 end `(10,10)` 不变；`idMap` 为空；无新实体/约束/身份 |
| **Undo/Redo** | 产品 Ribbon undo/redo（test-build 长 debounce 内；仅用于提交后事务验证，不是 Midline/Transform 产品工具/UI 路径） | 一次 undo 精确回到 post-D **rev5** 头/几何；一次 redo 精确回到 E **rev6** 头/几何；前后 `applySketchEdit` 计数均为 **5**（A–E），零其它设计写 RPC；undo/redo 本身零发送 |
| **本地失败探针** | 零长 Midline 输入（`mid==end`） | 本地 `ok:false`、`web-sketch-v2-edit/midline-unsupported`、reason `duplicate-input`、`zeroWrite:true`；**零请求构建、零 RPC 发送**；设计头与 BIS 快照逐字不变 |
| **Push** | 显式 flush 到 Hub | 产生 ≥1 个 changeset，head index 前进，Hub 记录显式 push 描述 |
| **冷重开** | 关闭原页面，新页面/WS 会话，attempt 1 | **rev6/seq6**；5 个实体/1 个约束；L1/L2/L3/Midline line/Midline point 身份与几何、共享顶点 owner/role、midpoint bindings 全部保持；一个 Sketch 行/一个 SketchDesign aspect/一个 journal head；**零 output 记录**；重开（含失败页面尝试）**零设计写 RPC** |

每个提交后都做 Node 侧断言：shared 严格 `parseSketchDesignReadResultV2` 解析成功、
revision/designHash/journalSeq 与写结果相等；ECSql 快照确认该 seq 恰一个 aspect/
Sketch 行/journal event+projection；legacy `Sketch.params` 逐字不变；output off 下
零 `SketchOutputRecord`。

## 6. 与 E1/产品路径的边界

- **规划器真实性**：A–E 使用仓库内真实规划器（Midline/Transform）与 S4a 计划步骤
  映射/提交助手，不是模拟 plan；`build()` 是 shared 严格解析器；提交走
  `commitSketchV2Edit` + 真实 `applySketchEdit`。
- **test-only 适配器**：动态导入与页面本地 commit system 只存在于 spec；不是产品
  工具接线，也不改变 `v2CommitKind`、禁用集、Ribbon、store 或 `toolId` 注册。
- **合成 session**：`borrowWriteLease` 在活动页面存在时返回
  `s4b-e2e-page-session`（`borrowed=true`），不真正调用 `acquireWriteLease`；真实
  briefcase 连接由页面 WS 会话持有。**不能把该合成 session 当成真实租约/会话隔离
  证据。**
- **output off**：本次不产生也不消费 output/Region；不构成 S4f 或 output 产品证据。

## 7. 已知残余与未执行

1. **非产品 E2/UI**：无工具/Ribbon/store/UI 手势路径；工具仍禁用/未接线，
   `Sketch.Midline`/`sketchTransform` 仍 fail-closed。
2. **E3 未执行**：无产品 UI create→constrain→output→extrude 路径；本切片不涉及。
3. **live 未采集**：SK-C02/SK-E09 仍 `not-collected`；无 1:1 宣称。
4. **求解映射范围有限**：只覆盖本 fixture 的 midpoint point+line binding 与
   translation-only shared-vertex `updateEntity`；其它约束/几何/旋转/缩放未证。
5. **单 fixture/单类型**：一个 1.0.5 greenfield v2 sketch；B 依赖 SK-C13 attach
   路径（本次通过）；未覆盖外部引用/projected/relation/annotation 等实体。
6. **output/Region 未证**：output off；`outputEligible` 未断言；无 output/Region
   产品证据。
7. **环境非隔离**：Hub/WA/Azurite 为既有 release stack，MS 为 candidate 宿主（非发布）；
   gates 为 operator 声明；无 fresh DB/artifact-mode 证明。
8. **冷重开只到 attempt 1**：本次首次新页面/WS 会话即成功；不宣称多次重试或产品
   重连行为。
9. **test-only 设置**：自动保存 debounce 600000 ms 仅 test build；不是产品配置。
10. **人类 QA 未签**：runner/自动化运行不等于 Q1/QA 签字；发布/回滚未执行。

## 8. 不宣称

- 不宣称 S4b 完成、Midline/Transform 可用、工具/入口启用、能力 `supported/full`、
  接口/schema 冻结、Onshape 1:1、产品 E2/UI 或 E3/live/QA 通过、Gate 变化或发布。
- 不宣称 output/Region 产品证据或 S4f 任何结论。
- 不把合成页面 session 当作真实租约/会话隔离；不把 test-only 适配器当作产品路径。
- 不包含私有源码、私有路径、token、native 构建证据或客户数据；无伪造 PASS。

## 9. 参考

- [S4b 切片 AIRR](../architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md)
- [S4b E1 静态证据](./S4B-WEB-PLANNERS-STATIC-2026-12-13.md)
- [S4/S5 剩余门禁状态矩阵](./S4-S5-GATE-MATRIX-2026-12-12.md)
- [S4 v2 补齐计划](../architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md)
- [S4a Web 规划器 AIRR](../architecture/AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)
- [状态定义](../parity/STATUS-DEFINITIONS.md)、[能力账本](../parity/CAPABILITY-LEDGER.md)
