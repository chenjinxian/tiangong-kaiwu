# Q1-PF-005：UI / 树 / 交互 benchmark 计划（BM-U01..U04，未实测）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0 计划）；registry `listed-blocked`；**非实测 / 非证据 / 非签收 / 非批准 / 非发布**
> **关联 taskId**：PF-005（`docs/superpowers/specs/phase1-task-registry.json:8853-8875`）
> **证据等级**：E3（目标）；**未执行**

本文件只定义 PF-005 的候选登记、既有探针差异盘点、E3 运行协议与 jsdom 负例规则。
**不填任何性能/基准数值，不宣称 4/4、任何达标、trace/PerformanceObserver 已采集或任何 PASS。**

---

## 0. 验收、依赖与 blocked 状态

| 事实 | 值/口径 | 来源 |
|---|---|---|
| PF-005 标题 | UI/树/交互（BM-U01..U04） | `phase1-task-registry.json:8854` |
| 依赖 | PF-001、C-024/C-027、C-040..C-048、真栈 UI | `phase1-task-registry.json:8863` |
| 验收原文 | 4/4 benchmark；Playwright trace/PerformanceObserver；首屏/滚动/长任务/帧时间；jsdom 不算 | `phase1-task-registry.json:8864` |
| 证据等级 | E3 | `phase1-task-registry.json:8865` |
| 状态 | `listed-blocked` | `phase1-task-registry.json:8866` |
| gate | G2/G4/G6/G7（源 §7.4）；与 `10-ARCHITECTURE-HARDENING-PLAN.md` 的 G0–G5 不同命名体系，不得混用 | `phase1-task-registry.json:8867` |
| notes | 未实测；`TBD-BM`；包级收窄：C-C2a/C-C4→C-024/C-027、C-040..C-048 | `phase1-task-registry.json:8869` |
| PF-001 状态 | `listed-blocked`（基准机/语料未登记：`:8770`、`:8773`） | `phase1-task-registry.json:8770` |
| C-024 / C-027 状态 | 均 `listed-blocked`（`:5602`、`:5674`） | `phase1-task-registry.json:5602`、`:5674` |
| C-040..C-048 状态 | C-040/041/042/043 `listed-blocked`（`:5914`、`:5938`、`:5962`、`:5986`）；C-044 `listed`（`:6010`）；C-045 `listed`（`:6034`）；C-046 `listed-blocked`（`:6058`）；C-047 `listed-blocked`（`:6082`）；C-048 `listed`（`:6106`） | 同左 |
| 真栈 UI 编排 | Q-005 `listed-blocked`（`:7018`）；Q-007 `listed-blocked`（`:7066`） | `phase1-task-registry.json:7018`、`:7066` |
| 现行 harness 边界 | 冷开 harness 不证明完整 UI、FeatureOp 或渲染树 | `docs/operations/COLD-OPEN-BENCHMARK.md:352-366` |
| 树预算提案 | 仅 Proposed/待 Owner 确认，以真栈基线为准（数值门槛不复述） | `docs/architecture/AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md:670-682` |

**当前结论（事实）**：当前树**不存在** BM-U01..U04 的原始定义（除 PF-005 标题外无定义文本）；无 trace/PerformanceObserver 采集；无 E3 真栈运行；无 Owner 批准的 BM-U 阈值。PF-005 依赖未满足，状态保持 `listed-blocked`。

---

## 1. BM-U01..U04 候选登记表（`candidate/pending-owner-confirm`）

> **声明**：registry 只给出 `BM-U01..U04` 区间与验收四维“首屏/滚动/长任务/帧时间”。下表是 Q1 按该四维提出的**候选矩阵**，**不是原定义**，不得自称原定义；逐项语义/场景/指标/门槛均待 Owner/ARB 确认。

| 候选 id | 维度 | 候选场景 | 候选指标 + 方法 | 门槛 | 状态 | 重开/确认条件 |
|---|---|---|---|---|---|---|
| BM-U01 | 首屏 | 编辑器首屏（冷/热分开：新进程/新 dev server vs 温态；fresh browser context）；可选 Documents 首屏 | 导航/资源时序 + rAF 标记（壳可见→已连接→canvas 就绪）；Playwright trace + PerformanceObserver(paint/navigation) | `TBD-BM` | `BLOCKED`（`candidate/pending-owner-confirm`；未实测） | Owner/ARB 确认场景与指标；PF-001 机器/语料登记；真栈 UI 依赖解除 |
| BM-U02 | 滚动 | Documents 列表（多行）与/或 Part Studio 特征树的滚动（驱动方式：真实 wheel/键盘 vs 程序滚动，待确认） | 帧间隔分位（p50/p95，R-7 统一）；Playwright trace + PerformanceObserver + rAF 时间戳序列 | `TBD-BM` | `BLOCKED`（`candidate/pending-owner-confirm`；未实测） | Owner/ARB 确认滚动负载/行数/驱动方式；分位法统一；真栈 UI 依赖解除 |
| BM-U03 | 长任务 | 首屏加载、滚动、树刷新/编辑刷新期间的主线程长任务 | `PerformanceObserver` `longtask` 条数/时长分位（或 trace 中 main-thread task）；不得伪造浏览器不支持的条目 | `TBD-BM` | `BLOCKED`（`candidate/pending-owner-confirm`；未实测） | Owner/ARB 确认长任务定义与采样窗；浏览器/Playwright 版本固定；真栈 UI 依赖解除 |
| BM-U04 | 帧时间 | 视口/树交互（fit/编辑刷新/选中/hover 等，待确认）期间帧时间 | rAF 帧间隔分位（p50/p95，R-7）或 PerformanceObserver 可用条目；含冷/热与多轮重臂 | `TBD-BM` | `BLOCKED`（`candidate/pending-owner-confirm`；未实测） | Owner/ARB 确认交互场景与采样窗；PF-001 机器/语料登记；真栈 UI 依赖解除 |

**登记字段（每项均需补齐）**：`bmId`、`dimension`、`scenario`、`metric`、`method`、`thresholdVersion`（未建立）、`machineId`（`not-registered`）、`corpusVersion`（`not-registered`）、`seed`（`not-registered`）、`status`（`BLOCKED`）、`approval`（`none`）。

- 4 项仅为候选；**0 项已确认、0 项已执行、0 项达标**。
- 候选数与验收“4/4 benchmark”对应关系待 Owner/ARB 确认；本文不把“有 4 个候选”写成“4/4 达成”。

---

## 2. 既有探针盘点与差异

### 2.1 `luban-cad/apps/web/e2e/perf.spec.ts`（常驻旧门禁探针，非 PF-005 证据）

| 项 | 事实 | 来源 |
|---|---|---|
| 定位 | 性能门禁探针（M5-T7），常驻资产 | `perf.spec.ts:1-36` |
| 被测 ① | 编辑器首帧：`goto` → 状态栏“已连接”+ canvas 在场；rAF 粒度 in-page 采样；每跑 fresh browser context；三跑取中位；冷/热分列 | `perf.spec.ts:102-166`、`:180-314` |
| 被测 ② | Documents 百行列表滚动：自建/自清种子、列表视图、rAF 时间戳序列、`mouse.wheel` 驱动、轮次重臂 | `perf.spec.ts:320-520`、`:408-465` |
| 阈值常量 | 文件内硬编码 `SCROLL_P95_MS_MAX`、`EDITOR_FIRST_FRAME_MS_MAX`（数值不复述；**非 Owner 批准的 BM 阈值**） | `perf.spec.ts:46-49` |
| 分位法 | 排序后 `ceil(p/100*n)-1` 序位法 | `perf.spec.ts:82-87` |
| 证据目录 | 写仓外 `.superpowers/sdd/.../perf-samples/run-<时间戳>/`（可用 `PERF_EVIDENCE_DIR` 改向）；**证据目录不入库** | `perf.spec.ts:31-35`、`:55-80` |
| 缺口 | 未使用 Playwright trace；未使用 `PerformanceObserver`，计时以 rAF 为主（`perf.spec.ts:150,157` 另用 `performance.getEntriesByType('navigation'/'resource')`）；不覆盖树交互/长任务/视口帧时间；阈值未按 PF-001/PF-006 校准；**旧文件通过 ≠ PF-005 通过** | 本表对照 `:1-36`、`:150-157`、`:408-438` |

### 2.2 `luban-cad/apps/web/e2e/multibody-perf.spec.ts`（opt-in）

| 项 | 事实 | 来源 |
|---|---|---|
| 定位 | 多体性能探针，opt-in（`PERF_MULTIBODY=1` 且 N 为有限集合），默认 skip；不进入默认 e2e | `multibody-perf.spec.ts:1-11`、`:26-28`、`:37` |
| 阈值常量 | `TREE_READY_MS_MAX`/`FIT_MS_MAX`/`EDIT_REFRESH_MS_MAX`/`FPS_P95_MS_MAX`（数值不复述；行 29-30 含 2026-11-01 本机历史注释，非本轮基线，本文不复述其数值） | `multibody-perf.spec.ts:29-34` |
| 分位法 | 第三套：`slice(1)` 去首样本 + `floor(n*0.95)` 下标 | `multibody-perf.spec.ts:39-42` |
| 指标 | treeReady/fit/editRefresh/FPS p95/tile 统计（tile 只记录不设门） | `multibody-perf.spec.ts:51-172` |
| 证据目录 | `PERF_EVIDENCE_DIR` 或 `.superpowers/.../metrics.json`；原始证据不入库 | `multibody-perf.spec.ts:8-10`、`:157-166` |

### 2.3 分位法与证据路径差异（需统一）

| 位置 | 现行方法 | 差异 |
|---|---|---|
| `scripts/bench/lib/stats.mjs:17` | R-7 线性插值（`r7-linear-interpolation`） | 冷开 harness 口径；有报告字段 `percentileMethod`（`report.mjs:89-94`、`:128`） |
| `perf.spec.ts:82-87` | ceil 序位法 | 与 R-7 结果可不同；未记录 `percentileMethod` 字段名 |
| `multibody-perf.spec.ts:39-42` | 去首样本 + floor 下标 | 与上两者均不同 |

**要求（`proposed`）**：PF-005 E3 证据统一采用 R-7 线性插值并在产出中记录方法名；三种方法在统一前不得横向比较。原始样本/直方图/证据路径按 `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:65-66`、`:91` 与公共/私有边界（`:225-237`）登记；公共仓只写脱敏/类别/受控区引用。

---

## 3. E3 运行协议（`proposed`，未执行）

### 3.1 隔离与基础配置

1. **隔离栈**：按 `TRUE-STACK-RUNBOOK-2026-12-12.md:17-27`、`:74-92`、`:141-158` 与 `COLD-OPEN-BENCHMARK.md:118-152`：独立 compose project（不得用主栈 `tiangong-kaiwu`）、独立端口/卷/seed/Azurite endpoint（显式 `E2E_AZURITE_ENDPOINT`）；不自起/复用未隔离的 live dev server。
2. **Playwright 配置**：`workers=1`、`retries=0`、`fullyParallel=false`（`luban-cad/apps/web/playwright.config.ts:38-46`；`TRUE-STACK-RUNBOOK-2026-12-12.md:68-70`；`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:61`）。
3. **trace**：当前 config 为 `trace: 'retain-on-failure'`（`playwright.config.ts:54`）；PF-005 基准运行须显式采集 trace（成功样本也保留，例如运行级 `--trace on` 或 context 级 trace），并将脱敏引用写入证据 `trace`/`uiArtifacts` 字段（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:66`、`:91`）。
4. **浏览器与视口**：固定 Playwright/Chromium 版本与视口；写入证据 `uiArtifacts`（浏览器版本、视口、截图、视频、trace）。

### 3.2 采集方法（trace + PerformanceObserver）

- **PerformanceObserver**：
  - 长任务：`longtask` 条目（若浏览器不支持该 entryType，须记录“不支持”并标 `BLOCKED`/替换测量方法，不得伪造）。
  - 首屏/绘制：`paint`/`navigation` 等可用条目与 rAF 标记结合。
  - 帧：rAF 时间戳序列（沿用 `perf.spec.ts:408-438` 的采样思路，但须统一分位法并避免空闲稀释，按 BM-U 定义）。
- **Playwright trace**：每个样本独立 trace；记录主线程活动、网络与截图，用于复核长任务/帧时间。
- **样本口径**：
  - 冷/热分开：冷样本须新进程/新 dev server（或隔离栈新起 web）且 fresh browser context；热样本明确标注（参照 `COLD-OPEN-BENCHMARK.md:64-70` 与 `perf.spec.ts:6-20` 的冷值纪律）。
  - 多次样本 + 分位（R-7）；样本数与采样窗 `TBD-BM`（由 Owner/架构在门槛校准中定，本文不写数值）。
  - 首跑热身、轮间驻留/空闲帧过滤规则必须预先声明并在报告中记录；不得事后挑选样本。

### 3.3 环境与版本绑定

- 绑定 PF-001 基准机登记（`machineId`）、语料/种子/场景版本、commit（40 位）/dirty、bundle/freeze hash、`interfaceVersion`、native digest（适用时）、镜像 digest、隔离栈 project/ports/volumes/seed、runner 与时间戳（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:51-74`、`:84-92`）。
- 证据条目必须包含 `evidenceId`、`testIds`、`redTestIds`（无则 `none`）、`uiArtifacts`、`result`、`limitations`、`reproduce`（`:65-74`、`:91`）。

### 3.4 独立性与签收

- 由 Q1 或 Owner 指定的独立 runner 在真栈执行并由 QA/Q1 签收；实现 Owner 不得自证 E3（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:24-26`、`:211-222`；`TRUE-STACK-RUNBOOK-2026-12-12.md:170-189`）。
- 失败/跳过/阻塞立即登记，不得 skip/改断言/重跑至绿（`TRUE-STACK-RUNBOOK-2026-12-12.md:210-220`）。

---

## 4. jsdom / 单测不算的负例规则

1. **jsdom/vitest 单测、契约测试、StandaloneDb、mock、合成微基准一律不算 E3**（`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:23`；`TRUE-STACK-RUNBOOK-2026-12-12.md:17-27`；`AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md:686-703`）。
2. 无真实 frontend + modeling-server + iModel + native 的浏览器运行、无真实 WebGL 视口的运行不算 E3。
3. 仅 Node 侧计时/仅 rAF 空转页面（无真实布局/渲染负载）不算首屏/滚动/帧时间证据。
4. 复用 `perf.spec.ts` 旧文件绿结果不能作为 PF-005 4/4 证据（阈值非 BM 校准、缺 trace/PerformanceObserver、证据目录不入库、上游链路未绑定 PF-001）。
5. 未执行必须写“未执行”；不得用局部 smoke 宣称通过；不得用 skip 把红变绿。

---

## 5. blocked 与重开条件

**当前状态**：`listed-blocked`（`phase1-task-registry.json:8866`）。阻塞原因：
- PF-001 `listed-blocked`（无基准机/语料登记，`:8770`、`:8773`）；
- C-024/C-027、C-040..C-048 多数 `listed-blocked`（§0）；
- 真栈 UI e2e 编排 Q-005/Q-007 `listed-blocked`、独立 runner 未排期（`:7018`、`:7066`；X-009 `:6874`、`:6877`）；
- BM-U01..U04 无确认定义；无 E3 执行；无 Owner 批准阈值。

**重开条件（全部满足才可执行）**：
1. Owner/ARB 确认 BM-U01..U04 候选定义（场景/指标/方法/样本口径）。
2. PF-001 基准机/语料登记完成并可绑定。
3. 依赖任务（C-024/C-027、C-040..C-048）解除 `listed-blocked` 或按 Owner 授予的窄切片执行。
4. 真栈 UI 隔离栈与独立 runner 排期完成（Q-005/Q-007/X-009 相关）。
5. 分位法/采集方法统一并经评审；trace 采集配置就位。
6. 门槛校准（PF-006）另行批准；阈值仍 `TBD-BM` 前只记录不判定达标。

---

## 6. 不宣称

- 不宣称 4/4、任何单项达标、任何首屏/滚动/长任务/帧时间数值或 PASS。
- 不宣称 Playwright trace 或 PerformanceObserver 已采集/可用/已验证。
- 不宣称旧 `perf.spec.ts` / `multibody-perf.spec.ts` 通过即 PF-005 通过。
- 不宣称 BM-U01..U04 已被 Owner/ARB 确认。
- 不宣称 jsdom/单测结果有效为 E3 证据。
- 不宣称任何门槛已定或获批准；不引用本机未跟踪输出数值；不改既有探针/配置。
- 不宣称任何 Gate/Stage/Release 变化或能力 `supported`/`full`。

---

## 7. 关联任务与验收对照（PF-005）

| 验收点（`phase1-task-registry.json:8864`） | 本文对应 | 结论 |
|---|---|---|
| 4/4 benchmark | §1 候选表（4 项候选，`candidate/pending-owner-confirm`） | 候选已列；**0 项确认、0 项执行、未达成** |
| Playwright trace/PerformanceObserver | §3.1/§3.2 采集协议 | 协议草案；**未执行** |
| 首屏/滚动/长任务/帧时间 | §1 四个候选维度；§2 旧探针差异 | 映射已列；**未实测** |
| jsdom 不算 | §4 负例规则 | 规则已定；无 jsdom 结果被采信 |
| 依赖/blocked（`phase1-task-registry.json:8863`、`:8866`） | §0、§5 | 依赖未满足；保持 `listed-blocked` |
