# D-I 性能预算提案（Typed Workspace/Selection 首切片 → 建模链 → 大装配/多用户）

> **状态：Proposal（提案）v1，2026-12-06；2026-12-06 Owner 部分批准 B0 硬不变量。**
> **2026-12-06 Owner 批准记录：OD-06 仅部分批准——§4.1 的 B0 硬不变量（flags-off
> 零额外 RPC/IPC/WS/tile/写/draw/listener；pick/hover 零服务端调用；取消 ≤100 ms 且
> 零半写；冷开 target/head 不变）批准为首切片门。原“未在本次批准中签署、保持
> PENDING”记录保留为历史；绝对候选预算数值（§0.3/§4.2 等）待首个生产构建基线后
> 确认，数值部分仍 PENDING；其余 PB-D 决策未批准；E-01..E-07 决策时点 not-run
> （N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL；D-I 性能测量仍未跑）。**
> 本文不是已批准预算、不是实测报告、不是 Gate 0/SLO 结论、不是发布依据。
> 批准的 B0 硬不变量可作为首切片门禁执行；所有绝对阈值仍为候选，不构成门禁；
> AIRR D-I 的“性能预算后补”仅部分闭合（B0 不变量层）；OQ-11 的数值部分仍开放。
> 本文未运行任何测量、未创建任何 fixture、未修改代码/harness/契约、未 commit。
> （2026-12-07 DOCS-CLEAN：本文件已包含在 clean commit `728ae63aab` 中；该 commit
> 未 push/未 release；D-I 性能测量仍 not-run。）
> **2026-12-07 DOCS-FINAL 状态更新**：N9C 隔离栈 e2e 已运行 E-01..E-07：
> E-01/E-02/E-03/E-05 PASS、E-04/E-06/E-07 PARTIAL；N3B narrow PASS；本文
> **D-I 性能测量本身仍 not-run**，不得据此宣称性能达标/SLO。文内“E-01..E-07
> 仍 not-run”均为 2026-12-06 批准时点，已由 N9C 超越。
> **2026-12-07 G9 回归（正确性/覆盖计数，非性能）**：shared 46/1574（G6-FIX 后
> 46/1578）、web 195/3107、viewer 35、editor-backend 65、editor-frontend 33，
> build/lint 与契约/账本检查 exit 0；性能测量仍未运行。
> 现行 Gate 不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。
>
> 关联：`AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME`（D-I/§7.4/OQ-11/
> §14.3）、`docs/DEVELOPMENT-RULES.md` P1-08、`09-INDUSTRIAL-TARGET-ARCHITECTURE`
> §6.4/§6.5、`10-ARCHITECTURE-HARDENING-PLAN` G2/G3/G4/G5、
> `ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06` §7/§8 S-8、`ADR-G2-02` §2.4、
> `ADR-MAP-02` §6、`ADR-MAP-05` §2.5、`AIRR-AG1-SKETCH` §6、`AIRR-AG1-QUERY` §6、
> `docs/operations/COLD-OPEN-BENCHMARK.md`、`docs/web-realstack-probes.md` §6。
> Owner：chenjinxian；评审：待 Owner/ARB；本文不替代 AIRR/ADR 的批准程序。

> **Owner 批准记录（2026-12-06，chenjinxian）— 仅 B0 硬不变量**
>
> | 不变量 | Owner 2026-12-06 |
> |---|---|
> | flags-off 额外 RPC/IPC/WS/tile/写/draw/listener = 0 | **批准（首切片硬门）** |
> | pick/hover 服务端调用 = 0（未来批量解析 ≤1 次/批，不得逐面） | **批准（首切片硬门）** |
> | 取消 ≤100 ms 且零半写 | **批准（首切片硬门）** |
> | 冷开 target/head 不变 | **批准（首切片硬门）** |
>
> **未批准/待后续**：绝对候选预算数值（PB-WS-01..09、PB-SK-01..03、PB-FB-01..02、
> PB-QY-01..03、PB-SV-01 等）、相对回归 +5%/+10%、参考硬件/runner/基线、fixture
> 规模、E-01..E-07 的排期/通过结论。待首个生产构建基线后由 Owner 确认；此前所有
> 绝对数值只记录、不判 PASS。
> **OD-06 因此为部分批准，不是全部批准；E-01..E-07 决策时点 not-run
> （N9C 后续结果见文首；D-I 性能测量仍未跑）。**
>
> **批准边界**：不等于实测/达标/生产 SLO；不替代独立 ARB/Security/Legal；不改变
> AIRR D-I 的其它未决项；OQ-11 的数值部分仍开放；不改变 Gate/release；本地 commit
> 未授权；contract bundle 状态以下方更新为准。B0 不变量的可执行测量工具/基线仍未建立，
> 批准本身不产生测量证据。
> **2026-12-07 DOCS-CLEAN3 clean bundle 更新**：clean commit `0e04e95d…` 已创建
> 并 push（HEAD=origin=06cb818307）、未 release；bundle 已在该 commit 上重生成
> `15c234d9…`（clean，ci/release PASS）；DOCS-CLEAN2/R1 clean `36df28a2…`/
> `745410db…`、R1-FIX 工作树 `37a9504c…`（`df1a8c8c…`、25）、DOCS-CLEAN
> `a59829b6…` 与上方 2026-12-06 时点 dirty 表述均为历史。
> **2026-12-07 DOCS-FINAL2 复核**：shared 47/1620、modeling 34/1236、web
> 200/3223 tests PASS；**D-I 绝对数值仍 Pending、性能测量仍 not-run**；
> 批准边界与 Gate 不变。**2026-12-07 DOCS-FINAL3**：web 最终 202/3272 tests
> PASS（WEB-FIX-2；build/lint/typecheck:e2e PASS；200/3223 为历史）；
> D-I 数值仍 Pending、性能测量仍 not-run；无 release/真栈/Gate/Stage 变化。

---

## 0. 摘要

### 0.1 一句话

把 D-I 的性能预算拆成 **B0 硬不变量**、**B1 首切片交互/内存**、**B2 建模链**、
**B3/B4 大装配与多用户阶段性目标**；先统一测量口径与 fixture，再让 Owner 决定哪些
候选阈值升级为门禁。任何绝对数值在 Owner 批准前都只记录、不判 PASS。

### 0.2 本文的立场

1. **先有不变量，再有阈值。** flags-off 零额外 RPC/IPC/tile/写/装饰件、pick/hover
   不增加服务端调用、测不到不宣称，这些是 AIRR 已要求的行为边界，应优先作为硬门。
2. **绝对阈值需要参考基线。** 现有仓库只有本地 harness/探针记录，没有参考硬件、
   生产构建、固定 fixture 的基线；直接批准绝对毫秒数会把环境噪声当成产品结论。
3. **p95 不能拿 3 个样本当门。** 冷开等重场景先以 p50/max 和分布为主；p95 门要求
   足够样本或 bootstrap 区间，统计口径必须写进报告。
4. **正确性优先。** 任何性能结果若伴随几何/求解/身份/数据错误，直接判 FAIL，
   不得用“更快”抵消正确性回归。
5. **分阶段。** 首切片 → 建模链（AG3/G4）→ 装配（G5）→ 多用户（G1/Stage 1 之后）。
   后阶段阈值不反向阻塞当前切片，但当前设计不得封死测量接缝。

### 0.3 预算总表（候选，全部待批准）

> 下表是索引，不是批准记录。`H` = 硬不变量（建议立即作为门禁）；`A` = 绝对候选
> （批准后成为阶段门禁）；`R` = 相对回归门禁；`M` = 仅测量。所有数值均为候选，
> 不是实测结论；fixture/方法见 §7。

| 编号 | 场景 | 候选预算（延迟为 p95） | 门禁类 | 阶段 |
|---|---|---|---|---|
| PB-WS-01 | gated Assembly tab 解析+渲染（无连接） | ≤ 50 ms | A | 首切片 |
| PB-WS-02 | 沙箱 fixture host 创建+激活（无真实连接） | ≤ 100 ms | A | 首切片 |
| PB-WS-03 | 沙箱 tab 切换（warm，同一 fixture host） | ≤ 100 ms | A | 首切片 |
| PB-WS-04 | 未来产品 Part Studio tab 切换（本切片不授权） | ≤ 250 ms 首帧 | M | 后续 SESSION_HOST |
| PB-WS-05 | 单条 CanvasSelection→SelectionRef 适配 | ≤ 1 ms（p99 ≤ 2 ms） | A | 首切片 |
| PB-WS-06 | 单次 SelectionDomain 校验 | ≤ 1 ms | A | 首切片 |
| PB-WS-07 | 100 条选择批量适配+校验 | ≤ 20 ms | A | 首切片 |
| PB-WS-08 | 100 个 tab 的只读目录构建 | ≤ 5 ms | A | 首切片 |
| PB-WS-09 | 单 idle host 增量堆 ≤ 2 MB；dispose 后残留 ≤ 0.5 MB；100 轮增长 ≤ 2 MB | 见左 | A | 首切片 |
| PB-WS-10 | flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener；首帧/滚动 p95 回归 ≤ +5% | 见左 | H/R | 首切片 |
| PB-WS-11 | pick/hover 服务端调用 0；未来批量解析 ≤ 1 次/批 | ≤ 1 次/批 | H | 首切片 |
| PB-SK-01 | 草图拖动增量求解（S：≤50 实体/100 约束） | ≤ 16.7 ms（M：≤33.3 ms） | A | G4/AG3 |
| PB-SK-02 | 草图首次完整求解（S/M） | ≤ 500 ms / ≤ 2 s | A | G4/AG3 |
| PB-SK-03 | 外部引用投影（≤100 边/环） | ≤ 100 ms | A | G4/AG3 |
| PB-SK-04 | 求解取消（queued cancel 生效/无半写） | ≤ 100 ms | H | G4/AG3 |
| PB-FB-01 | 单特征重建（S/M） | ≤ 300 ms / ≤ 1.5 s | A | G4/AG3 |
| PB-FB-02 | 全链重建（10/100 特征） | ≤ 3 s / ≤ 30 s | A | G4/AG3 |
| PB-FB-03 | 重建期间 MS 事件循环 lag | ≤ 100 ms（max ≤ 1 s） | M | G4/AG3 |
| PB-QY-01 | QuerySpec 编译/digest（100/1k 项） | ≤ 5 ms / ≤ 20 ms | A | G4 |
| PB-QY-02 | document-anchor 解析（典型/10k 实体） | ≤ 50 ms / ≤ 200 ms | A/M | G4 |
| PB-QY-03 | 500 面 hover/选择（批量、1 次 IPC） | ≤ 100 ms | A | G2/G4 |
| PB-QY-04 | 10k 面查询+去重 | ≤ 500 ms | M | G4 |
| PB-QY-05 | hover/pick 不做全文档遍历、0 次逐面 RPC | 见左 | H | G2/G4 |
| PB-SV-01 | 本地提交（单编辑/100 特征批） | ≤ 500 ms / ≤ 5 s | A | G3/G4 |
| PB-SV-02 | Hub push（1/100 changeset） | ≤ 5 s / ≤ 30 s | M | G3 |
| PB-SV-03 | bytes/changeset | 记录 p50/p95；p95 > 1 MB 告警 | M | G3/AG3 |
| PB-CO-01 | 200 changeset 冷开 | 规划目标 ≤ 30 s | M（校准后 A） | G3 |
| PB-CO-02 | 1000 changeset 冷开 | 规划目标 ≤ 90 s | M（校准后 A） | G3 |
| PB-CO-03 | 200/1000 feature、1k/5k constraint p50/p95 | 强制测量，无绝对阈值 | M | AG3/S-8 |
| PB-AS-01 | 500 occurrence 只读装配打开 | ≤ 10 s | M（G5 后 A） | G5 |
| PB-AS-02 | 500 occurrence 轨道帧（100 occurrence 目标 60 fps） | ≤ 33.3 ms（≤16.7 ms） | M（G5 后 A） | G5 |
| PB-AS-03 | 跨 occurrence 500 面选择 | ≤ 100 ms | M（G5 后 A） | G5 |
| PB-AS-04 | 500 occurrence 浏览器堆 | ≤ 1 GB | M | G5 |
| PB-AS-05 | 10k occurrence 打开/轨道/堆 | ≤ 60 s / ≤ 33.3 ms / ≤ 2 GB | M | G5 |
| PB-MU-01 | 5 只读观察者加入 | ≤ 2 s | M（门禁化前需隔离） | G1/Stage 1 后 |
| PB-MU-02 | presence 更新 | ≤ 200 ms | M | G1/Stage 1 后 |
| PB-MU-03 | 2 写者冲突检测（零静默覆盖） | ≤ 500 ms | M | 未授权（D-09 A） |
| PB-MU-04 | 逐用户 undo 隔离 | 100% 隔离 | H（若启用） | 未授权 |
| PB-CAP-01 | 24h soak（5 会话） | 堆增长 ≤ 10%，无泄漏 | M | G3 后 |

**说明：** 表中 `A` 的毫秒数是“候选绝对门禁”，只有在 Owner 按下文 §9 批准、
且参考基线/环境/样本量达标后才生效；`M` 永远不因一次数值好就写成 PASS。

---

## 1. 依据与现有事实

### 1.1 上游要求（已有文档，不是本文新造）

| 来源 | 已有要求 | 本文如何承接 |
|---|---|---|
| `09-INDUSTRIAL-TARGET-ARCHITECTURE` §6.5 | SLO 用 p95/p99；编辑交互、打开、保存/推送、长作业目标待 Gate 0 定；失败处理为性能预算/回滚、checkpoint/缓存、队列/重试 | 本文只提供候选预算，不替 Gate 0 定值 |
| `09` §6.4 | 当前只有“单 Part Studio/百余 body/单写者”证据，不能外推多用户/大历史/装配；20s 自动保存约 720 changeset/日/文档、1.5 万/月；checkpoint 每 100–500 条 | 大装配/冷开场景与容量场景按此设 fixture，不把当前单 PS 外推 |
| `DEVELOPMENT-RULES` P1-08 | hover/pick、tile、特征重建、IPC 次数、装饰件 draw call 设预算；大模型路径必须规模测试 | 预算表覆盖这些维度 |
| AIRR D-I / §7.4 | D-I 批准 §7.3 必跑项，**性能预算由 Owner 后补**；flags-off 零额外 RPC/IPC/tile/重建/save/draw call/装饰件；pick/hover 不增加服务端调用；SelectionRef 映射纯 CPU，建议单条 < 1 ms、仅测不设门 | 本文是“后补”的候选；PB-WS-05 沿用 <1 ms 建议；批准前仍只测 |
| AIRR OQ-11 | 性能预算由谁定未决；本切片不设硬门、只测不宣称 | 本文请 Owner 按 §9 决策；OQ-11 在签字前仍开放 |
| `ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06` S-8 | 性能/取消 Spike：**200/1000 feature、1k/5k constraint、10k occurrence**；**Owner 批准 p50/p95**；**cancel ≤100 ms**；**MS 不阻塞** | PB-CO-03/PB-FB-02/PB-AS-05/PB-SK-04/PB-FB-03 直接对齐 |
| `ADR-G2-02` §2.4 | 批量 `TopologySnapshot`/`PickBatch`：**500 面 hover/选择在目标预算内**（具体 p50/p95 由 G2 Spike 记录）；旧逐面路径保留 fallback | PB-QY-03；逐面 IPC 不可用于 500 面 |
| `ADR-MAP-02` §6 | AG3 验收：**1k feature/5k constraint 的 p50/p95 与 bytes/changeset 预算实测**；进程边界 p95 预算在 AG3 实测后才放 family | PB-CO-03/PB-SV-03/PB-FB-02 |
| `ADR-MAP-05` §2.5 | 拖动求解会话：鼠标帧率增量、warm start、cancel/deadline、松开才 commit（一次 undo group）、明确交互延迟预算 | PB-SK-01/PB-SK-04 |
| `AIRR-AG1-SKETCH` §6 | 拖动帧内 p95（Owner 定并实测）；1k 草图实体/5k 约束基准；不得每帧全表覆写 | PB-SK-01..03 |
| `AIRR-AG1-QUERY` §6 | document-anchor 解析、QuerySpec 编译/digest、传播/cardinality、大选择集去重的 p95；hover/pick 不得触发全文档遍历 | PB-QY-01..05 |
| `10-ARCHITECTURE-HARDENING-PLAN` G2/G3/G4/G5 | G2：500 面 pick 预算；G3：负载/soak、200/1000 changeset 冷开 p95；G4：大草图/多 body/大模型预算；G5：装配 | 阶段映射见 §3 |

### 1.2 现有 harness/benchmark（可复用，但都不是完整性能门）

| 资产 | 已测内容 | 对本提案的价值 | 不能证明 |
|---|---|---|---|
| `scripts/bench/prepare.mjs`、`run.mjs`、`cold-open-runner.mjs` | 真实 changeset 冷开：Hub resolve、native download、pull/apply、只读打开、first tree/bodies/sketch；200/1000 两档；baseline/checkpoint 两臂；cold/warm 两模式 | 冷开基线、fixture 生成、fail-closed 报告 schema、R-7 p50/p95 的现成参考 | UI/FeatureOp/渲染/选择；不是 Gate 0 阈值；不是硬件基线 |
| `docs/operations/COLD-OPEN-BENCHMARK.md` | 上述 harness 的运行手册、正确性门、报告契约、blocker 码、已知限制 | 直接复用其 fixture/correctness/报告纪律 | 同左；其 2026-11-24 数字仅为本地证据 |
| `luban-cad/apps/web/e2e/perf.spec.ts` | ①编辑器首帧 <5s（fresh context、三跑取中位）②Documents 百行滚动 p95 帧间隔 ≤18.2 ms | 已有浏览器侧门禁探针与证据目录纪律 | 默认/门禁轮使用 dev server；不覆盖 typed tab/选择/建模链/内存；分位数算法与 cold-open 的 R-7 不同 |
| `luban-cad/apps/web/e2e/multibody-perf.spec.ts` | 20/50/90 body 的树就绪、fit、编辑刷新、FPS、tile 统计；opt-in `PERF_MULTIBODY=1` | 多 body 场景与 tile 统计的现有写法 | 默认不跑；tile 只记录不设门；未到 100/500/10k occurrence |
| `luban-cad/apps/web/e2e/editor-first-frame.spec.ts` | 首帧无全黑（截图采样） | 视口切换/挂载的视觉门参考 | 不是延迟门；不测几何首帧 |
| `scripts/map-harness/*` | 23 suites/311 cases 的合成参考模型、契约/负例 | query/sketch/selection 的输入词汇与负例来源 | **明确不是产品实现、不连接真实 iModel/briefcase/内核/求解器，不能作为性能证据** |
| `scripts/bench/lib/stats.mjs` | R-7 线性插值 p50/p95、summarize | 统一统计口径 | 不解决样本量不足；不定义阈值 |

### 1.3 现有已知计数（仅引用；标注来源/时点；不是目标）

> 以下均为仓库中已记录的事实或本地 harness 输出。本文**没有**重新运行或复测；
> 不得把它们当作参考硬件基线、Gate 0 目标或“性能已验证”。

| 已知值 | 来源/时点 | 说明 |
|---|---|---|
| 200 个真实 sealed changeset，3 个 cold 样本：`hub.resolve.ms` p50 4,419.9 / p95 4,640.8；`native.download.ms` p50 56,498.1 / p95 63,594.4；`native.pullApply.ms` p50 7,347.1 / p95 9,011.4；`openReadonly` p50 39.1 / p95 41.0；`firstTree` p50 2.4 / p95 2.5；`firstBodies` p50 2.0 / p95 2.1 | `docs/operations/COLD-OPEN-BENCHMARK.md` §11，2026-11-24；Node v24.20.0，win32/x64，16 vCPU，31.5 GiB，commit `b080f0e6…` | 本地 Docker/Azurite 证据；下载路径占主导；不是硬件/发布基线；fixture 已清理 |
| 编辑器首帧中位 3,932 ms（<5 s），Documents 百行滚动 p95 16.8 ms（366 样本） | `docs/web-realstack-probes.md` §6，2026-10-22 门禁轮 | 本地 dev server + fresh context；既有门禁证据，不是生产构建/跨机器基线 |
| 多体 N=20 树就绪 6,433 ms | `luban-cad/apps/web/e2e/multibody-perf.spec.ts` 注释，2026-11-01 | opt-in 本地探针；不是门禁基线 |
| 逐面 `getClosestPoint` RPC：27 面约 50 ms | `ADR-G2-02` §1.5（引用 `08`），记录时点见该 ADR | 说明 500 面逐面路径不可用；不是 500 面预算 |
| 无 100+ body / 10k 面级基线 | `07-KERNEL-AND-NATIVE` §约 122 行；`02-READINESS-MATRIX` 5f | 现状缺口，不是数字 |
| 100 body tile 冷构建、500 实例内存 spike 为计划项 | `08-ARCHITECTURE-EXTENSIBILITY` §约 350/493 行；`10` H5 | 计划中的基线，不是已完成测量 |
| 20s 自动保存约 720 changeset/日/文档、1.5 万/月；checkpoint 每 100–500 条 | `09` §6.4 | 容量模型输入，不是性能实测 |
| web 195 files / 3087 tests（INT 时点；2026-12-07 G9 回归 195/3107）；shared 46 files/1578 tests（G6-FIX 后；INT 时点 43/1363）；map-harness 23 suites/311 cases | AIRR INT 2026-12-06、G9 回归 2026-12-07；`scripts/map-harness/README.md`（记录时点） | 正确性/覆盖计数，不是性能数字 |

---

## 2. 术语、口径与证据等级

### 2.1 预算、目标、门禁的区别

| 术语 | 含义 | 未批准时的处理 |
|---|---|---|
| **硬不变量（H）** | 行为/资源边界，例如 flags-off 零额外网络/写/tile/装饰件；hover/pick 不逐面请求；取消零半写 | AIRR 已要求；本提案建议作为门禁执行，待 Owner 确认 |
| **绝对候选（A）** | 以毫秒/字节/内存表示的预算，需 Owner 批准并绑定参考基线 | 只记录，不判 PASS；不得对外宣称达标 |
| **相对回归（R）** | 同一参考 runner、同一 fixture、同一构建下相对基线的变化上限 | 需要先有基线；无基线时只记录 |
| **仅测量（M）** | 早期探索/大场景/未授权场景，只报告分布 | 永不作为发布门禁；不得用一次好结果宣称完成 |

### 2.2 cold/warm 定义（分层，不混用）

| 层 | cold | warm | 备注 |
|---|---|---|---|
| 浏览器交互 | fresh browser context + fresh page + 无 HTTP 缓存 + 新起 dev/prod 构建；如测冷开，MS 侧也需 cold（见下） | 同一 browser context/page 复访，或复用已加载模块/连接 | 现有 `perf.spec.ts` 用 fresh context 三跑；新 UI 门禁默认 cold context、warm 复访分列 |
| MS/Hub 冷开 | fresh Node 进程 + fresh local briefcase cache + Hub 下载/应用 | fresh 进程但复用首个 briefcase（`--mode warm`） | 严格按 `COLD-OPEN-BENCHMARK.md` §2；OS page cache/DNS 不清 |
| 建模求值 | 无 artifact/cache，完整 rebuild | 命中输出缓存/上次 artifact；必须记录 cache key 与 dirty 集合 | 缓存命中率是结果的一部分，不得只报 warm |
| 装配 | 文档首次打开、tile 全冷 | 复用 tile/几何缓存 | 大装配场景必须同时报 tile 请求/字节 |

**测试构建**：任何“产品级/发布级”性能声明必须用 **生产构建**（`pnpm build`
产物/nginx 部署），不得只用 Vite dev server；dev server 数字只作诊断。现有
`perf.spec.ts` 的默认/门禁轮使用 dev server，因此其历史值只作为本地回归参考，
不作生产结论。
若需要 `VITE_E2E_HOOKS` 读取 tile 统计，必须记录“test-hooks build”并说明与生产
镜像的差异；不得把 test-hooks 构建写成生产产物。

### 2.3 统计口径

1. **分位数统一用 R-7 线性插值**（与 `scripts/bench/lib/stats.mjs` 一致）：
   `rank = (n-1)*p/100`，线性插值；报告中记录 `percentileMethod`。
   现有 `perf.spec.ts`/`multibody-perf.spec.ts` 使用 ceil/floor 索引法，
   **不同方法产生的 p95 不可直接比较**；新 harness 采用 R-7，旧探针在纳入门禁前
   必须按 R-7 重新基线化，或明确标注方法不同、只作趋势。
2. **报告必须包含**：样本数、min、p50、p95、max、mean；重尾场景加 p99；
   原始样本（或可重算的分布）必须保留在同轮证据中。
3. **样本量**：
   - 纯 CPU 微基准：≥ 100 次 warmup + ≥ 1,000 次测量；3 次独立进程运行取中位。
   - 浏览器交互：每次运行 ≥ 30 个有效样本；门禁用 3 次独立运行的中位 p95。
   - 冷开/重场景：≥ 5 个 cold 样本；**n<30 时 p95 只作指示**，门禁优先看 p50/max、
     并要求 bootstrap 95% 区间；不得用 3 个样本的 p95 宣布达标。
   - soak：≥ 1 小时（阶段 A）或 24 小时（G3 后），按时间序列报告堆/句柄/错误率。
4. **异常值**：warmup 必须在运行前声明并剔除；除已声明的 idle-gap 过滤
   （如现有滚动探针的 <200 ms 空档）外，不得事后删除慢样本。删除规则和原始数据
   必须同报告提交。
5. **环境**：记录 CPU 型号/核数、RAM、OS build、GPU/驱动、Chromium/Node 版本、
   commit、构建模式、stack 镜像 digest、Hub URL 类型、MS 版本、是否 isolated stack。
   缺环境块的结果标 `INVALID`，不得 PASS。
6. **置信区间**：对 p50/p95 做 bootstrap（≥10,000 次重采样）并报告 95% CI；
   CI 宽度 > 点估计 20% 时标 `INCONCLUSIVE`，不得升级为门禁证据。

### 2.4 证据等级

| 等级 | 允许的载体 | 可以宣称 | 不可以宣称 |
|---|---|---|---|
| L1 纯 CPU 微基准 | Node/vitest bench，导入 shared 纯函数 | 纯函数/适配器的映射成本 | 产品交互、真实栈、渲染、持久化 |
| L2 浏览器真栈 | Playwright + 真实 MS/Hub/Postgres/Azurite，独立 web | 交互延迟、视口、内存、网络计数 | 生产硬件/SLO |
| L3 服务端 | 真实 MS/GS/solver worker，记录阶段耗时 | FeatureOp/求解/持久化阶段分布 | UI 感知；私有实现细节不得入公开仓 |
| L4 规模/soak | 隔离栈 + 生成 fixture + OS 进程指标 | 容量/泄漏趋势 | 生产 HA/多租户 |
| L5 容量/负载 | 多实例/多会话压测（G3 后） | 配额/扩展结论 | 当前阶段不具备 |

本文的所有行目前均为 **not-run**；L1/L2 都未执行。即使未来 L1 PASS，也不得替代
L2；即使 L2 PASS，也不得宣称生产 SLO。

---

## 3. 预算分层与阶段门

| 层 | 范围 | 主要 fixture | 何时生效 | 与既有 Gate 的关系 |
|---|---|---|---|---|
| **B0 不变量** | flags-off 零额外网络/写/tile/draw/listener；pick/hover 不逐面 RPC；取消零半写；fixture 不被写 | 真实栈 + 计数探针 | 首切片（建议立即） | 不改变 G0/G1；是 AIRR A-01/A-08/§7.4 的量化 |
| **B1 首切片交互/内存** | typed tab、SelectionRef、sandbox host、视口切换、内存 | 100 tabs、1/10/100 sessions、1/100/1k/10k refs | 首切片 sandbox 证据后 | 不打开 Phase B；只服务 D-I 后补 |
| **B2 建模链** | 草图求解、特征重建、query、save/push、冷开、取消 | 200/1000 feature、1k/5k constraint、500/10k 面、200/1000 changeset | AG3/G4 前校准，G4 门禁化 | 对齐 S-8、ADR-MAP-02/05、G4 |
| **B3 装配** | 500/10k occurrence、tile、选择、BOM、内存 | 生成装配 + 重复 body | G5 前测量，G5 后门禁化 | 对齐 G5/F5；当前不承诺 Assembly 功能 |
| **B4 多用户/容量** | 观察者/写者、presence、冲突、undo 隔离、soak | 2 browser contexts、5/10 会话 | 会话隔离（G1/Stage 1）之后 | 不由 D-09 A 授权；不得先于隔离承诺 |

**阶段规则：**
- B0/B1 的失败可以阻断首切片合并，但不得被解释为 Gate/Phase B 结论。
- B2 的绝对阈值只有在至少 3 次参考基线、Owner 批准后才成为 G3/G4 门禁；
  未批准前只记录，且不得阻塞语义正确性工作。
- B3/B4 的任何数字都不得用于宣称“大装配/多用户性能已验证”；它们只是测量计划。

---

## 4. 首切片预算（typed workspace/Selection）

### 4.1 硬不变量（B0；Owner 2026-12-06 已批准作为首切片门禁）

| 编号 | 不变量 | 测量方式 | 失败处理 |
|---|---|---|---|
| PB-WS-10a | flags-off 额外 RPC/IPC/WS **0** | 代理/WS 计数、MS 日志计数；与同 commit flags-off 基线比 | 阻断合并；不得以“只多一次读取”放行 |
| PB-WS-10b | flags-off 额外 tile 请求 **0**、额外 draw call/装饰件 **0** | `IModelApp.tileAdmin.statistics`（test-hooks build）+ 渲染统计 | 阻断合并 |
| PB-WS-10c | flags-off 额外 rebuild/save/push **0** | 事务/OpLog/请求计数 | 阻断合并 |
| PB-WS-10d | flags-off 首帧/滚动 p95 回归 ≤ **+5%** | 同 runner 同日基线；现有绝对门 5s/18.2ms 不变 | 阻断合并；环境不符记 BLOCKED |
| PB-WS-10e | flags-off 不新增每次 hover/pick/listener 工作；无新增 long task > 50 ms 可归因 | PerformanceObserver longtask + 监听器计数 | 阻断合并 |
| PB-WS-11 | pick/hover 服务端调用 **0**（本地命中）；未来需解析时 ≤ **1 次/批**，不得逐面 | 网络/WS 计数 + 选择路径标记 | 阻断；逐面 RPC 一律拒绝 |
| PB-WS-12 | 沙箱 host 创建/销毁不改变产品 store、不申请写租约、不写模型 | 事务/租约/日志断言 | 阻断；修 host 生命周期 |

这些不变量来自 AIRR §7.4/A-01/A-02，不需要等绝对预算批准。**2026-12-06 Owner 已批准
把本节的 B0 硬不变量作为首切片门禁**（具体批准项见文首批准记录：flags-off 零额外
网络/写/tile/draw/listener；pick/hover 零服务端调用；取消 ≤100 ms 且零半写；冷开
target/head 不变）。PB-WS-10d 的 +5% 相对回归、PB-WS-12 等未在批准记录中逐项列出的
行仍按候选/仅测处理，除非 Owner 后续明确纳入。门禁的测量工具与基线尚未建立，
“批准为门”不等于已测量/已达标。

### 4.2 候选绝对预算（B1，批准后生效）

| 编号 | 场景与锚点 | fixture | cold/warm | 候选 p95 | 备注 |
|---|---|---|---|---|---|
| PB-WS-01 | 沙箱 gated Assembly tab：从点击到 tab UI 可见/可交互，无连接、无 host | 2 个 tab（Part Studio 只读 + gated Assembly） | cold context / warm 复访 | ≤ 50 ms | 纯客户端；不触发网络 |
| PB-WS-02 | 沙箱 fixture `DocumentSessionHost` 创建+激活：store/domain 建立到 active | 1 document、1 workspace、2 session | cold/warm | ≤ 100 ms | 不 attach 真实 connection |
| PB-WS-03 | 沙箱 tab 切换：active host 切换 + 视图重挂 | 10 tabs、2 hosts | warm（同一页面） | ≤ 100 ms | 不含 tile 下载 |
| PB-WS-04 | 未来产品 Part Studio tab 切换（本切片不授权） | 真实文档、已有 connection | warm | ≤ 250 ms 首帧 | 仅记录；需 SESSION_HOST AIRR |
| PB-WS-05 | 单条 `CanvasSelection → SelectionRef` 适配+校验（含 resolved/未 resolved 两条） | 1 条选择，覆盖 body/face/edge/vertex/feature/sketchEntity/region | L1 + L2 | ≤ 1 ms（p99 ≤ 2 ms） | AIRR 建议 <1 ms；批准前只测 |
| PB-WS-06 | 单次 `checkSelectionRefDomain` | 1 条 ref × 10 个 domain 变体 | L1 | ≤ 1 ms | domainKey 不匹配须 fail-closed |
| PB-WS-07 | 100 条选择批量适配+domain 校验 | 100 条混合 kind | L1 | ≤ 20 ms | 线性外推不得超 0.2 ms/条 |
| PB-WS-08 | `PartStudioInfo → LubanTab` 目录构建（100 tabs） | 100 个 fixture tabs，重复 order/damaged 各 1 | L1 | ≤ 5 ms | 纯 CPU；不做 UserLabel 解析 |
| PB-WS-09 | 单 idle host 增量 JS 堆；dispose 后残留；100 轮创建/销毁增长 | 1/10/100 session | L2（CDP GC 后） | ≤ 2 MB / ≤ 0.5 MB / ≤ 2 MB | 报告 GC 方式与堆快照 |
| PB-WS-13 | 10k SelectionRef 内存（measure-only） | 10k refs | L2 | 记录；候选 ≤ 20 MB | 不作门禁；与 PB-WS-09 分开 |
| PB-WS-14 | 沙箱 `ViewportHost` attach/detach（无真实 connection） | 1 host、2 次 attach | L2 | ≤ 50 ms | 只测生命周期；不含渲染/连接 |

**首切片通过条件（建议）：**
1. B0 全部满足（硬门）。
2. PB-WS-01..09 在 **生产构建 + 真实栈** 下按表口径达标（延迟为 3 次独立运行
   的中位 p95；内存为 GC 后口径）；DOM/视觉无回归；无新增 console error。
3. 内存轮次在 GC 后无单调增长；dispose 后旧 host 不能投影/提交。
4. 若真实栈不可得：记 `blocked-not-run`，不得用 jsdom/L1 结果代替；
   AIRR E-08 继续适用。

### 4.3 本切片不承诺

- PB-WS-04 不属于首切片；Part Studio 的路由/store/选择/undo/对话框/视口零行为
  变化，不能因为沙箱达标而宣称产品 tab 切换达标。
- 首切片不承诺多 tab、多视口、多文档、多用户、Assembly 功能或大模型性能。
- 不把“gated tab 快”写成“Assembly 可用”或“typed workspace 产品化完成”。

---

## 5. 建模链预算

### 5.1 场景与 fixture

| Fixture | 规模 | 用途 | 生成方式 | 备注 |
|---|---|---|---|---|
| F-SK-S | ≤ 50 实体 / ≤ 100 约束 | 拖动帧预算 | 通过公开 sketch/FeatureOp 契约生成 | 交互最小档 |
| F-SK-M | ≤ 200 实体 / ≤ 500 约束 | 中等草图 | 同上 | 交互/求解折中 |
| F-SK-L | 1,000 实体 / 5,000 约束 | S-8/ADR-MAP-02 强制测量 | 同上；确定性 seed | 只测，暂不设绝对门 |
| F-FB-S | 10 特征 / ≤ 1,000 面 | 全链重建 S | 通过公共 FeatureOp 生成 | 体积 oracle 校验 |
| F-FB-M | 100 特征 / ≤ 10,000 面 | 全链重建 M | 同上 | 记录 body/face 数 |
| F-FB-L | 200 / 1,000 特征 + 5,000 约束 / 10k 面 | S-8/ADR-MAP-02 强制 p50/p95 | 同上；复用几何 corpus（公开/脱敏） | 生成 200 特征档与 1,000 特征 + 5,000 约束档；不宣称大装配 |
| F-QY-A | 1,000 实体、500 面 | query/选择批量 | 合成实体集 + 真实 sketch/特征 | 与 ADR-G2-02 500 面对齐 |
| F-QY-B | 10,000 面 | 大查询/去重 | 生成多 body/prism | 只测 |
| F-SV | 1/100/1,000 changeset | save/push/bytes | 真实 BriefcaseDb 写入 + Hub 隔离栈 | 沿用 cold-open 纪律，不造假 changeset |
| F-CO | 200/1,000 sealed changeset | 冷开 | `scripts/bench/prepare.mjs` | fixture 不入库；隔离栈生成 |
| F-AS-500 | 500 occurrence / ≤ 5,000 body | 装配阶段 A | 重复 body + occurrence 生成 | 只读，不写 |
| F-AS-10k | 10,000 occurrence | S-8/G5 阶段 | 同上；LOD/实例化后 | 只测，不承诺当前可用 |

**fixture 原则：**
1. 全部确定性生成（固定 seed、固定参数），manifest 记录数量/hash/版本；
2. 真实 changeset/几何只在隔离栈生成，产物不入公开仓；报告只放计数、hash、
   非敏感指标；
3. 不得用假 changeset 行、假体积、假 tile 字节或合成“成功”；
4. 每个 fixture 必须有正确性 oracle：body/face/sketch 数、求解状态、体积（如适用）、
   target/head 不变（冷开）；性能结果与 oracle 同轮记录；
5. fixture 变更必须 bump `fixtureVersion`，旧基线不得跨版本直接比较。

### 5.2 草图求解

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-SK-01 | 拖动增量求解：S 档每帧 p95 | ≤ 16.7 ms（60 fps） | A（G4/AG3） | M 档 ≤ 33.3 ms（30 fps）；L 档只测 |
| PB-SK-01b | 拖动帧 p99 | S ≤ 33.3 ms；M ≤ 50 ms | A | 超过即视为掉帧；记录掉帧率 |
| PB-SK-02 | 首次/完整求解：S / M | ≤ 500 ms / ≤ 2 s | A | L 档（1k/5k）只测，p50/p95 强制报告 |
| PB-SK-03 | 外部引用投影：≤100 边/环 | ≤ 100 ms | A | 沿用 ADR-0024/AIRR 已有目标；需真栈 |
| PB-SK-04 | queued cancel：用户取消到 worker 停止/无半写 | ≤ 100 ms | H | 对齐 S-8；零持久写、松开才 commit |
| PB-SK-05 | 每帧不得全表覆写/重排约束 | 0 次全表写 | H | 代码/计数证据；与性能同轮记录 |

**测量方法：** 真实栈浏览器拖动（CDP/Playwright 鼠标事件）取 in-page rAF 帧间隔；
同时采集 solver 结果状态、iterations、residual、IPC 次数。L1 微基准只能测 IR
序列化/反序列化，不得替代拖动帧结论。warm start 必须记录 seed/上一次解状态。

### 5.3 特征重建

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-FB-01 | 单特征重建：S / M | ≤ 300 ms / ≤ 1.5 s | A（G4） | 从参数变更到新输出可用；含 IPC/geometry 更新 |
| PB-FB-02 | 全链重建：10 / 100 特征 | ≤ 3 s / ≤ 30 s | A（G4） | 200/1,000 特征按 S-8 强制 p50/p95，绝对阈值后定；必须记录特征混合，不得用平均掩盖重特征 |
| PB-FB-03 | 重建期间 MS 事件循环 lag | p95 ≤ 100 ms；max ≤ 1 s | M | 对齐“MS 不阻塞”；另记 health p95 |
| PB-FB-04 | 重建失败保持 fault/last-healthy，不半成功 | 100% 可诊断 | H | 正确性门；性能结果不得掩盖 fault |
| PB-FB-05 | 增量重建只重算 dirty 子树 | 记录 dirty 集合与命中率 | M | 不能只报 warm 总时间；需证明未全量重算 |

**测量方法：** 用公共 FeatureOp 接口发起参数变更；MS 私有侧实测阶段可放在私有
harness，但公开报告只给脱敏聚合（p50/p95、阶段名、次数），不得写入私有路径/
源码/native 证据。若需要新增 RPC 字段返回耗时，必须另立 ADR；本提案不授权。

### 5.4 Query 与选择

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-QY-01 | QuerySpec 编译+digest：100 / 1k 项 | ≤ 5 ms / ≤ 20 ms | A（G4） | 纯 CPU；L1 可测；产品路径需 L2 |
| PB-QY-02 | document-anchor 解析：典型 / 10k 实体 | ≤ 50 ms / ≤ 200 ms | A/M | 与 AIRR-AG1-QUERY §6 对齐 |
| PB-QY-03 | 500 面 hover/选择（批量） | ≤ 100 ms | A（G2/G4） | 必须 1 次 IPC 批量；逐面 RPC 直接失败 |
| PB-QY-04 | 10k 面查询+去重 | ≤ 500 ms | M | 只测；记录结果 cardinality |
| PB-QY-05 | hover/pick 不做全文档遍历、0 次逐面 RPC | 见左 | H | 计数/代码证据；与 AIRR-AG1-QUERY 一致 |
| PB-QY-06 | 大选择集去重/传播 | 记录 p50/p95 与去重前后数量 | M | 失败不得静默截断 |

**注意：** 当前生产仍是逐面 `getClosestPoint`（27 面约 50 ms，源见 §1.3），
500 面路径尚不存在；PB-QY-03 是目标预算，不是现状。批量 `PickBatch` 未实现前，
不得用旧逐面路径的少量面结果外推 500 面。

### 5.5 保存、push 与冷开

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-SV-01 | 本地提交：单编辑 / 100 特征批 | ≤ 500 ms / ≤ 5 s | A（G3/G4） | 从确认到可撤销事务完成；零写失败单独判定 |
| PB-SV-02 | Hub push：1 / 100 changeset | ≤ 5 s / ≤ 30 s | M | 网络依赖；先记录，校准后再定 |
| PB-SV-03 | bytes/changeset | 记录 p50/p95；p95 > 1 MB 告警 | M | AT-12/ADR-MAP-02 要求；阈值后定 |
| PB-CO-01 | 200 changeset 冷开 | 规划目标 ≤ 30 s | M（校准后 A） | 现有 2026-11-24 本地证据不能判定；先查下载路径 |
| PB-CO-02 | 1,000 changeset 冷开 | 规划目标 ≤ 90 s | M（校准后 A） | 同上；Hub 分页/下载是主因 |
| PB-CO-03 | 200/1,000 feature、1k/5k constraint p50/p95 | 强制测量 | M | S-8/ADR-MAP-02 验收；现有 changeset harness 不覆盖，需 modeling fixture；Owner 定绝对阈值 |
| PB-CO-04 | checkpoint 臂相对 baseline 的改进 | 记录倍数/差值 | M | checkpoint 生成由外部 worker 提供；不得伪造 |
| PB-CO-05 | 冷开 correctness：target/head 不变、fixture 身份一致 | 100% | H | 复用 cold-open 正确性门 |

**冷开说明：** `COLD-OPEN-BENCHMARK.md` §11 记录 `native.download.ms` 对 4 MiB
checkpoint 为 47–64 s，而 200 changeset 的 pull/apply 为 7–9 s；在下载路径
（host rewrite/Azure SDK retry/Docker 网络）查清前，任何 `≤30 s/≤90 s` 只能
是规划目标，不能作为门禁或发布结论。Owner 批准 PB-CO-01/02 时建议同时要求
先完成 3 次参考基线并单独登记下载路径根因。

---

## 6. 大装配与多用户阶段性预算

> 本节全部为 **measure-only**。当前产品边界是 D-09 A：单写者 Part Studio + 基本
> 装配（gated stub）；本文不把“可测量”写成“已实现/已批准”。G5 前不设发布门。

### 6.1 装配阶段

| 阶段 | 规模 | 目的 | 何时 |
|---|---|---|---|
| AS-A | 100 occurrence / ≤ 1,000 body | 建立基线、验证 tile/选择通道 | G2/G4 后 |
| AS-B | 500 occurrence / ≤ 5,000 body | S-8/08 的 500 实例内存 spike 与批量 pick | G5 前 |
| AS-C | 10,000 occurrence（S-8 口径） | 大装配容量/LOD/内存 | G5 前测量，G5 后门禁化 |

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-AS-01 | 500 occurrence 只读打开（到可交互） | p95 ≤ 10 s | M→A | 不含首次 tile 全部？记录 tile 完成时间 |
| PB-AS-02 | 500 occurrence 轨道 10 s | 帧 p95 ≤ 33.3 ms（30 fps） | M→A | 100 occurrence 目标 16.7 ms |
| PB-AS-03 | 跨 occurrence 500 面选择 | p95 ≤ 100 ms | M→A | 与 PB-QY-03 同通道 |
| PB-AS-04 | 500 occurrence 浏览器堆（GC 后） | ≤ 1 GB | M | 记录 tile 字节/实例数据 |
| PB-AS-05 | 10,000 occurrence：打开/轨道/堆 | ≤ 60 s / ≤ 33.3 ms / ≤ 2 GB | M | S-8 目标；不承诺当前可用 |
| PB-AS-06 | BOM/Where Used（10k occurrence） | p95 ≤ 10 s | M | 服务层职责；不塞入内核 |
| PB-AS-07 | 100 body tile 冷构建 | p95 ≤ 10 s（候选） | M | 08/10 计划基线；先测后定 |

**测量场景（每次）**：打开 → 等可交互 → 连续 orbit/zoom 10 s → 框选 500 面 →
隐藏/隔离 → 记录 tile 请求数/字节、GPU/CPU 帧时间、堆、错误。重复 3 次取中位；
装配 fixture 必须记录 occurrence/body/face/tile 数量与生成参数。

### 6.2 多用户阶段

| 阶段 | 场景 | 前置 |
|---|---|---|
| MU-A | 5 只读观察者 + 1 写者（presence/只读同步） | 会话隔离（G1/Stage 1）；当前不承诺 |
| MU-B | 10 只读观察者 + 1 写者（soak） | MU-A 通过；外部化租约/限流 |
| MU-C | 2 写者（冲突检测/逐用户 undo） | **未授权**；需独立 ADR/AIRR，D-09 A 不含 |

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-MU-01 | 5 观察者加入同一文档 | p95 ≤ 2 s | M | 加入→可见模型/树 |
| PB-MU-02 | presence/选择指示更新 | p95 ≤ 200 ms | M | 不得影响本地编辑帧 |
| PB-MU-03 | 2 写者冲突检测（未来） | p95 ≤ 500 ms；零静默覆盖 | M | 未授权；仅场景设计 |
| PB-MU-04 | 逐用户 undo 隔离（未来） | 100% 隔离 | H（若启用） | 需 session/undo 所有权 ADR |
| PB-MU-05 | 5 观察者 1h soak | 堆增长 ≤ 10%；零会话泄漏 | M | 与 PB-CAP-01 共用 |

**明确：** 多用户预算不能用于当前发布，也不能绕过 P0-01/P0-05/P0-10 或会话隔离；
在 G1/Stage 1 未关闭前，MU 只作为场景登记。

### 6.3 容量/soak

| 编号 | 场景 | 候选预算 | 门禁类 | 说明 |
|---|---|---|---|---|
| PB-CAP-01 | 24h soak：5 会话、1 文档、周期编辑/读/切换 | 堆/RSS 增长 ≤ 10%；零会话/句柄泄漏；health 可用 | M | G3 后；与 PB-MU-05 共用观察面 |
| PB-CAP-02 | 200/1000 changeset 重复冷开曲线 | 记录 p50/p95 趋势与 checkpoint 影响 | M | 复用 `scripts/bench`；不作 Gate 0 |

**soak 场景：** 每 5 分钟一次打开/选择/切换/保存（按阶段允许的可写能力），
记录进程 RSS、浏览器堆、句柄、tile 请求、错误率；出现单调增长即登记，
不得用重启掩盖。容量/配额模型仍按 `09` §6.6，本文不替代 Gate 0 容量目标。

---

## 7. 测量方法、fixture 与 harness 计划

### 7.1 分层测量

| 层 | 工具/位置（建议） | 测什么 | 证据 |
|---|---|---|---|
| L1 纯 CPU | Node 24 + `performance.now()`（独立脚本）或 vitest bench；导入 shared 纯函数 | SelectionRef 适配、domain 校验、tab 目录、QuerySpec 编译 | report JSON + 原始样本 |
| L2 浏览器 | Playwright + Chromium；生产构建；真实栈；test-hooks build 读 tile 统计 | tab/host/视口、帧、内存、网络计数、UI 交互 | report JSON + trace/截图（按需） |
| L3 服务端 | 私有 MS/GS harness（公开仓只消费聚合） | FeatureOp 阶段、求解、持久化、取消、事件循环 | 脱敏聚合；私有细节不入公开仓 |
| L4 规模/soak | 隔离栈 + OS 进程指标 + 现有 `scripts/bench` | 冷开、堆/RSS、句柄、tile 请求、泄漏 | `bench.*` 报告 + 趋势 |
| L5 容量 | G3 后另行选择负载工具（k6/vegeta 等） | 多会话/多实例/配额 | 容量报告；需独立 AIRR/ADR（若引入依赖） |

### 7.2 复用与新增（提案，不实现）

**复用：**
- `scripts/bench/*` 的 fixture/正确性/报告/blocker 纪律；
- `scripts/bench/lib/stats.mjs` 的 R-7 分位数；
- `perf.spec.ts` 的 fresh-context/三跑中位/证据目录纪律；
- `multibody-perf.spec.ts` 的 body 播种、tile 统计、FPS 采样写法；
- `playwright.config.ts` 的 workers=1、retries=0、真实栈前置。

**建议新增（后续独立 AIRR/实现，不在本提案内写代码）：**
1. `scripts/bench/ui/run.mjs` + 报告 schema `bench.ui-perf.report.v1`：
   environment/config/fixture/samples/metrics/correctness/blockers/limitations，
   与 `bench.cold-open.report.v1` 同风格，复用 `scripts/bench/lib/stats.mjs`；
   报告写入 `bench-out/` 或 `PERF_EVIDENCE_DIR`，每轮独立子目录，不覆盖。
2. `scripts/bench/ui/fixtures/*.json`：100 tabs、1/10/100 sessions、1/100/1k/10k refs、
   query/sketch/feature 计数清单；真实 changeset/几何不提交。
3. Playwright `e2e/perf-workspace-runtime.spec.ts`（或等价 spec）：
   gated tab/host/选择/内存/网络计数；只在 opt-in 环境跑，避免默认限流。
4. 冷开扩展：在 `scripts/bench` 增加 200/1000 feature、1k/5k constraint 的
   MS 侧阶段计时（通过私有 harness；公开报告只聚合），或独立 `bench.modeling`。
5. 装配 fixture 生成器：通过公共 API 创建重复 body/occurrence；禁止伪造几何。
6. 多用户场景：2 browser contexts + 会话隔离；在 G1 前只做设计，不实现。

**边界：** 新增 harness 不得新增产品依赖、不得改 shared 导出、不得改 RPC/schema、
不得把私有源码/路径写入公开仓；若需 RPC 字段返回阶段耗时，先立 ADR。

### 7.3 具体测量协议

**A. 浏览器交互（tab/host/视口）**
1. 生产构建 + 真实栈；每次 cold context 新 page；warm 复访同 page。
2. `page.goto` 后注入 `performance.mark`；以“路由壳可见 / host active / canvas
   挂载或首帧 / tab UI 可交互”为锚点；用 rAF 双 tick 确认首帧。
3. 每个场景 ≥ 30 次有效样本；3 次独立运行；记录 p50/p95/p99/max。
4. 网络计数：Playwright `page.on('request')` + WS 消息计数 + MS 日志；三层对齐。
5. 内存：CDP `HeapProfiler.collectGarbage` 后 `Runtime.getHeapUsage`；记录
   usedSize/totalSize；100 轮创建/销毁；报告斜率与最大残留。
6. 视口切换：记录“切换前最后一帧→切换后首个 rAF→tile 完成”三段时间；
   若 tile 异步，必须分别报“首帧”和“tile settled”。

**B. 拖动/求解**
1. 用真实鼠标事件拖动；采集 rAF 间隔、solver 返回耗时、IPC 次数、iterations、
   residual、status；松开后确认一次 undo group、零持久写在拖动期间。
2. 分 S/M/L；每档 ≥ 100 帧（S/M）或 ≥ 30 次完整求解（L）。
3. 取消注入：拖动中 cancel，测到 worker 停止/无进一步写/下一次操作可用。

**C. 特征重建/query**
1. 参数变更经公共 FeatureOp；记录提交→新输出可用→视口更新三段时间。
2. 查询用固定 QuerySpec 集合（literal/传播/集合运算/大选择集），记录编译、
   digest、解析、去重、cardinality；禁止用 UI 结果代替引擎耗时。
3. 500 面 pick：批量请求 1 次 IPC；记录请求/响应字节与命中排序；逐面 RPC
   路径直接判失败（不满足 PB-QY-05）。

**D. 保存/冷开**
1. 保存：本地提交与 Hub push 分开；记录 changeset 数/字节/重试；
2. 冷开：严格按 `COLD-OPEN-BENCHMARK.md`；每个样本 fresh 进程/cache；
   correctness gate 先于性能判定；target/head 被写即整轮无效；
3. 200/1000 feature、1k/5k constraint：单独 fixture，记录 p50/p95、bytes/
   changeset、MS 事件循环 lag、cancel。

**E. 装配/多用户**
1. 装配：打开、orbit/zoom、框选、隐藏/隔离、BOM；记录 occurrence/body/face/tile；
2. 多用户：2 contexts、5/10 observers；记录 join、presence、冲突、undo 隔离；
   在会话隔离前只做设计，不跑“生产多用户”声明。

### 7.4 报告契约（建议）

```json
{
  "schema": "bench.ui-perf.report.v1",
  "runId": "...",
  "status": "pass|fail|blocked|inconclusive",
  "environment": { "cpu": "...", "ram": "...", "os": "...", "gpu": "...",
                   "chromium": "...", "node": "...", "commit": "...",
                   "build": "prod|dev|test-hooks", "stackDigest": "...",
                   "hubUrlClass": "isolated|live-readonly", "msVersion": "..." },
  "config": { "fixtureId": "...", "fixtureVersion": "...", "mode": "cold|warm",
              "samples": 30, "percentileMethod": "r7-linear-interpolation" },
  "fixture": { "counts": {}, "manifestHash": "..." },
  "samples": [ { "index": 1, "cold": true, "metrics": {}, "checks": [] } ],
  "metrics": { "<name>": { "count": 30, "min": 0, "p50": 0, "p95": 0,
                           "max": 0, "mean": 0, "ci95P50": [], "ci95P95": [] } },
  "correctness": { "pass": true, "failures": [] },
  "gates": [ { "id": "PB-WS-05", "class": "A", "threshold": 1,
               "actual": 0.7, "verdict": "pass|fail|inconclusive" } ],
  "blockers": [ { "code": "STACK_UNAVAILABLE", "message": "..." } ],
  "limitations": [ "..." ]
}
```

规则：schema 校验失败不出报告（或标 `REPORT_INVALID`）；错误/阻塞用稳定 code；
报告不得含 token/密钥/SAS/私有路径；证据目录每轮独立、永不覆盖。

### 7.5 统计与报告纪律

- 统一 R-7；报告记录方法；旧探针数值在换算法前只作趋势，不作门禁比较。
- 每个门禁行必须同时报告“样本量/CI/环境/构建模式”，缺一即 `INCONCLUSIVE`。
- 冷开 n=3/5 的 p95 只作参考；门禁用 p50/max 或增加到 n≥30 后重跑。
- 不得在同一 PR 改阈值凑绿；不得删除慢样本；不得把 `blocked` 写成 `pass`。
- 性能结果与 correctness oracle 同轮；oracle 失败则整轮无效。

---

## 8. 门禁阈值与失败处理

### 8.1 门禁类与默认动作

| 类 | 触发条件 | 默认动作 | 例外 |
|---|---|---|---|
| H 硬不变量 | 任一零容忍项不为 0，或正确性失败 | 阻断合并；不得发布 | 仅 P1 例外流程 + Owner 书面批准 + 期限 |
| A 绝对候选 | Owner 已批准且参考基线达标后，p95/内存超预算 | 阻断该阶段发布；语义工作可继续 | 同上；不得口头豁免 |
| R 相对回归 | 同 runner/同 fixture/同构建，p95 > 基线 × 1.10 或 p50 > × 1.05 | 阻断合并；先修或证明基线漂移 | 基线刷新需 Owner 批准并留旧基线 |
| M 仅测量 | 只记录 | 不阻断；报告写 `not-gated` | 不得用“趋势好”宣称达标 |

**建议默认值（待 Owner 批准）：** R 类 p95 +10%、p50 +5%；A 类按 §0.3 表；
H 类零容忍。若 Owner 认为 +10% 过宽/过严，可在批准时调整；本文不自行生效。

### 8.2 失败处理流程

1. **先判正确性**：fixture 身份、target/head、体积/求解 oracle、零写、undo 语义；
   任一失败 → `FAIL(correctness)`，性能数字作废。
2. **判环境**：缺环境块、非隔离栈、构建模式不符、同机其他负载 → `BLOCKED`/
   `INVALID`，不是性能回归；修环境后重跑。
3. **判样本**：样本不足/CI 过宽 → `INCONCLUSIVE`；不得 PASS，也不得直接 FAIL
   产品；补样本或缩小场景。
4. **判门禁**：H/A/R 按 §8.1；M 只记录。
5. **修复**：优先修实现/回归；不得先改阈值。若确需调整预算，提交本提案修订，
   Owner 重新批准，并保留旧阈值/旧基线。
6. **重复失败**：同一门禁连续 2 轮失败且无根因 → 登记 P1 例外（scope/owner/
   期限/回滚），不得静默跳过或注释掉。
7. **flaky**：3 次运行中 ≥1 次环境/结果不一致 → 标 harness unstable；先修
   fixture/隔离/噪声，再恢复门禁；不得用 retry 直到绿。

### 8.3 门禁与阶段映射（建议）

| 阶段 | 门禁 |
|---|---|
| 首切片（sandbox） | B0 H + PB-WS-01..09 A（批准后）+ PB-WS-10/11/12 H |
| Part Studio 产品化（未来 SESSION_HOST） | 首切片门禁 + PB-WS-04 + 真实文档 flags-off 回归 |
| AG3/G4 建模链 | PB-SK/FB/QY/SV 的 A（批准后）+ S-8 p50/p95 + cancel |
| G3 规模 | PB-CO-01/02（校准后 A）+ PB-CAP-01 + 200/1000 冷开曲线 |
| G5 装配 | PB-AS-01..07（G5 后 A）+ 500/10k occurrence |
| 多用户 | 仅 MU-A/B M；MU-C 未授权；任何门禁化需独立 ADR/AIRR |

---

## 9. 待 Owner 决策项（建议）

> 以下决策不改变 AIRR 的批准状态；只决定“性能预算是否/何时成为门禁”。
> 推荐值仅为建议；Owner 可逐项修改或只批准部分。
> 本文不批准 S-8 的 p50/p95 数值；S-8 的最终数值仍需 Owner 按该 Spike 的门禁
> 单独签字，本文只提供候选框架与测量计划。

| ID | 决策 | 推荐 | 不批准的后果 |
|---|---|---|---|
| PB-D-01 | 是否采用本文的分层结构（B0–B4）与 H/A/R/M 分类 | **批准** | 预算无法分层，首切片继续只测 |
| PB-D-02 | 是否把 B0 硬不变量（PB-WS-10/11/12）立即作为首切片门禁 | **批准**（与 AIRR §7.4 一致） | 只能事后观察，无法阻断回归 |
| PB-D-03 | 首切片绝对预算 PB-WS-01..09 是否按 §0.3 候选值批准 | **原则批准；首个参考基线后确认数值** | 数值仍是候选，不判 PASS |
| PB-D-04 | 是否要求任何产品级性能声明必须使用生产构建（dev server 仅诊断） | **批准** | 现有 dev 探针可能被误当生产结论 |
| PB-D-05 | fixture 分层（100 tabs / 1-100 sessions / 1-10k refs / 50-1k sketch / 200-1000 feature / 200-1000 changeset）是否接受 | **批准** | 无统一 fixture，结果不可比 |
| PB-D-06 | 建模链 PB-SK/FB/QY/SV 候选值是否作为 G4 门禁目标 | **原则批准；G4 前用基线校准** | 只能记录，无法门禁化 |
| PB-D-07 | 冷开 PB-CO-01/02 的 30 s/90 s 是否仅作为规划目标，待下载路径根因后校准 | **批准（不作当前门禁）** | 可能把本地下载噪声误判为产品回归 |
| PB-D-08 | S-8 的 200/1000 feature、1k/5k constraint、10k occurrence、cancel ≤100 ms 是否作为强制测量项 | **批准** | AG3/G5 验收缺证据 |
| PB-D-09 | 装配预算在 G5 前是否只测量、不设发布门 | **批准** | 可能过早承诺大装配性能 |
| PB-D-10 | 多用户 MU 场景是否仅在会话隔离后评估；MU-C（2 写者）是否明确未授权 | **批准** | 可能绕过 D-09 A/隔离门 |
| PB-D-11 | 是否批准相对回归默认 p95 +10% / p50 +5%，以及“同 PR 不改阈值”的纪律 | **批准** | 回归门缺失或可被调阈值规避 |
| PB-D-12 | 是否指定参考 runner/硬件与基线刷新周期（建议每季度或 Chromium/native 大版本变更时） | **批准并指定** | 基线漂移无法判断 |
| PB-D-13 | 是否确认本文不改变 AIRR D-I 未决状态、不打开 Phase B、不改变 G0/G1/Stage 1 | **确认** | 文档可能被误读为已批准预算/已实现 |

**Owner 2026-12-06 部分批准记录：**

- **PB-D-02：批准** —— B0 硬不变量（PB-WS-10a/b/c、PB-WS-11、PB-SK-04、PB-CO-05
  的对应语义）作为首切片门禁。
- **PB-D-03：仅原则同意“首个生产构建基线后确认数值”** —— 绝对候选值（PB-WS-01..09
  等）**未批准**。
- **PB-D-01、PB-D-04..PB-D-12：未批准**，继续待 Owner 决策。
- **PB-D-13：确认** —— 本提案不改变 AIRR D-I 的其它未决项、不打开 Phase B、
  不改变 Gate。
- OD-06 为**部分批准**；E-01..E-07 已由 N9C 隔离栈运行（E-01/02/03/05 PASS、
  E-04/06/07 PARTIAL）；D-I 性能测量仍 not-run；性能不变量门批准 ≠ 实测/达标。

**签字建议（历史）：** Owner 批准后，本文状态改为 `Owner-approved budget proposal`，
但仍不是实测报告；只有在对应证据轮次完成后，才能把具体行标为 PASS/FAIL。
D-I 的“性能预算后补”在 Owner 签字后闭合；OQ-11 可同步关闭或转为“基线校准中”。
**2026-12-06 更新**：仅 B0 硬不变量层部分闭合；绝对数值与 OQ-11 数值部分仍未闭合。

---

## 10. 与 AIRR D-I 未决状态的一致性核对

| AIRR 条目 | 当前状态 | 本文关系 | 是否改变 AIRR |
|---|---|---|---|
| D-I（§11） | “批准 §7.3 必跑项；性能预算由 Owner 后补”；性能部分未闭合 | 本文是“后补”的候选输入 | **不改变**；待 Owner 对本文签字后才闭合。**2026-12-06 部分闭合：B0 硬不变量已批准为首切片门；绝对数值仍待基线。** |
| §7.4 性能预算（TBD-OWNER） | flags-off 零额外；SelectionRef <1 ms 仅测不设门 | PB-WS-05 沿用建议；PB-WS-10/11/12 量化不变量；其余为候选 | **不改变**；批准前仍只测。**2026-12-06 更新：flags-off 零额外与 pick/hover 零服务端调用已批准为硬门；SelectionRef <1 ms 与其余候选数值未批准。** |
| OQ-11（谁定性能预算） | 开放 | 本文建议由 Owner 按 §9 决策 | **不关闭**；Owner 签字后才处理。**2026-12-06 更新：B0 不变量层已由 Owner 决定；绝对数值部分仍开放。** |
| §14.3（D-I 未测/未定） | 仍开放；E-01..E-07 已由 N9C 隔离栈运行（E-01/02/03/05 PASS、E-04/06/07 PARTIAL）；D-I 性能测量未跑 | 本文不跑测量、不产生 PASS | **不改变** |
| A-08/E-08（jsdom 不得宣称完成） | 仍有效 | §7 证据等级明确 L1 不替代 L2 | **不改变** |
| Gate/Phase B（§9） | G0 NO-GO、G1 0/15、Stage 1 未启动、Phase B 未打开 | 本文不构成 Gate/Phase B/发布证据 | **不改变** |

**结论：** 本文与 AIRR 的 D-I 未决状态一致；它只提供候选预算和测量计划，
不修改 AIRR 批准状态、不把 `not-run` 写成 PASS、不更新 Gate。

---

## 11. 不宣称

- 不宣称本文预算已批准、已生效、已实测或已达标；所有数值是候选提案。
- 不宣称性能已验证、SLO 已达成、Gate 0 已定义、发布已就绪。
- 不宣称 typed workspace/Selection、per-session store、SelectionDomain、
  CommandRegistry、Assembly tab 已产品化或已接生产。
- 不宣称 500 面批量 pick、1k feature/5k constraint、10k occurrence、冷开
  30/90 s、多用户/HA/DR 已实现或已证明。
- 不宣称现有 `perf.spec.ts`/`multibody-perf`/cold-open 数字是硬件基线或
  生产结论；它们只是本地/隔离环境的记录。
- 不宣称本文改变 AIRR D-I、OQ-11、G0/G1/Stage 1、Phase B、Gate、Legal 或发布状态。
- 不宣称 `scripts/map-harness` 的 PASS 是性能证据；它只是合成参考模型。

---

## 12. 参考（公开）

- `docs/architecture/AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md`
- `docs/DEVELOPMENT-RULES.md`（P1-06/P1-08）
- `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`
- `docs/research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md`
- `docs/research/lubancad-architecture-assessment/07-KERNEL-AND-NATIVE.md`
- `docs/research/lubancad-architecture-assessment/08-ARCHITECTURE-EXTENSIBILITY.md`
- `docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md`（S-8）
- `docs/architecture/ADR-G2-02-output-topology-selection.md`（§2.4）
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`（§6）
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（§2.5）
- `docs/adr/0024-sketch-external-refs-model-topology.md`
- `docs/architecture/AIRR-AG1-SKETCH-2026-12-06.md`（§6）
- `docs/architecture/AIRR-AG1-QUERY-2026-12-06.md`（§6）
- `docs/operations/COLD-OPEN-BENCHMARK.md`
- `docs/web-realstack-probes.md`（§6）
- `scripts/bench/run.mjs`、`scripts/bench/prepare.mjs`、`scripts/bench/cold-open-runner.mjs`、
  `scripts/bench/lib/stats.mjs`、`scripts/bench/lib/report.mjs`
- `luban-cad/apps/web/e2e/perf.spec.ts`
- `luban-cad/apps/web/e2e/multibody-perf.spec.ts`
- `luban-cad/apps/web/e2e/editor-first-frame.spec.ts`
- `luban-cad/apps/web/playwright.config.ts`
- `scripts/map-harness/README.md`

---

*本文为 Proposal v1（2026-12-06）。2026-12-06 Owner 部分批准 B0 硬不变量作为首切片
门禁；绝对候选预算数值待首个生产构建基线后确认。未运行测量、未创建 fixture、未修改
代码/harness/契约。B0 不变量批准不构成实测/性能验证/Gate 0/SLO 结论或发布依据；
AIRR D-I 的性能部分仅部分闭合（不变量层），OQ-11 数值部分仍开放；E-01..E-07 已由
N9C 隔离栈运行（E-01/02/03/05 PASS、E-04/06/07 PARTIAL），D-I 性能测量仍 not-run。*
