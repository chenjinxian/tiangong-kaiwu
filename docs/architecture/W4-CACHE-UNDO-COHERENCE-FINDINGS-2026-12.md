# W4 SPIKE-CACHE-01 — Cache / Undo / Preview 一致性发现（2026-12）

> 状态：**原始 CACHE-01 FAIL；D20 最小切片已合并 main `9c11c0e`（修复 commit `4d4877f`），并在隔离 full-stack UI canary 通过（T1/T2 2/2）；CACHE-01 整体仍因 C3/C7/pull 未完成保持 FAIL。**
> 主用例 10 个：**5 PASS / 5 FAIL / 0 NOT-RUN**；真实运行代码为
> StandaloneDb + native ACIS + 生产 FeatureService/FeatureEngine + 进程内 HubMock。
> §1–§7 是修复前证据；§8 记录 D20 修复（已合并 main、隔离 full-stack UI T1/T2 通过）。
> 不冻结 C1–C4/G2，不宣称 cache/undo parity。

## 1. 方法与边界

- 在仓外临时 harness 中运行真实产品代码：`StandaloneDb`、native ACIS 几何、
  生产 `FeatureService`/`FeatureEngine` 的 `FeatureOutputCache`，以及进程内
  HubMock 的 push/pull。
- 几何数值来自持久化 iModel body 的 mass properties；缓存来自真实 process
  cache，不是合成状态机。
- 没有启动真实 Hub/MS/worker/浏览器；HTTP、认证、worker、焦点、20 秒 wall-clock
  autosave、多用户并发均未覆盖。
- 修复前产品仓库只读；§8 的 D20 修复已合并 backend main `9c11c0e`。私有 backend 既有未提交 lockfile/P28 证据与本 Spike 无关。

## 2. 结果矩阵

| # | 用例 | 状态 | 预期 | 实际 |
|---:|---|---|---|---|
| 1 | 热缓存 updateParams preview | PASS | shadow-only，无 txn/cache 写 | txn id 不变，缓存字节不变 |
| 2 | 冷缓存 preview | FAIL | preview 只读 | 提交 `cold rebuild` txn，缓存被预热 |
| 2b | 冷缓存非法 preview | FAIL | 失败 preview 不写 | 校验失败仍提交 `cold rebuild` txn |
| 3 | push → native undo 栈 | FAIL | autosave 保留 undo | `isUndoPossible` true→false，undo string 清空 |
| 4 | push 后 undo / semantic undo | PASS | 可用路径无 stale cache | native undo 已不可用；FeatureOp semantic undo 会刷新缓存 |
| 5 | pull → cache 失效 | FAIL（service-level） | 按 changeset 失效/重建 | DB 4→32，缓存仍是 pull 前几何；下一次本地编辑得到 4 而非 32 |
| 6 | native undo → 几何/缓存 | FAIL（critical） | 失效缓存，不得返回撤销前几何 | DB 回到 volume 4、params s=2，缓存仍是 s=3；下一次编辑写入 volume 9 |
| 7 | 操作组/多特征 undo | FAIL（gap） | 一个用户操作=一个 undo 单位 | 两个 feature op=两个 undo 步；native undo 跨 Part Studio |
| 8 | 失败 feature/preview 的 cache 提交 | PASS（有 caveat） | 失败 op 不提交缓存 | 热缓存下失败 preview/apply 不改 txn/cache；冷缓存先发生 2b 的写 |
| 9 | 冷重开确定性 | PASS（有容量 gap） | 新会话冷缓存，按持久图重建 | StandaloneDb/BriefcaseDb 每次 open 使用新 `db.key`，旧缓存不可见；显式重建正常 |
| 10 | 并发/会话缓存隔离 | PASS | 不跨文档泄漏 | 不同 `db.key`/map；探测键不可见；几何值独立 |

补充运行子例：`CASE-2b` 冷非法 preview 写、`CASE-5b` pull 后本地编辑消费旧缓存、
`CASE-6b` native undo 后本地编辑消费旧缓存均为 FAIL；`CASE-4` semantic undo 为 PASS。

## 3. 已确认缺陷

### D1（Critical，数据正确性）— native undo 留下 stale FeatureOutputCache，下一次编辑复活已撤销几何

运行序列：insert extrude s=2（volume 4）→ updateParams s=3（volume 9）→ native
`reverseSingleTxn()` → DB volume 回到 4、params/profile 回到 s=2，但缓存仍是 s=3。
随后生产读/写 RPC 的 `ensureInitializedForRead()` + `ensureInitialized()` 不会修复
（redo 仍可用，`ensureWarm` 只检查“存在”不检查“是否过期”）。下一次 1×1×1 add
写入 body volume 9，而持久化 feature 参数仍为 s=2。

- 影响路径：Ctrl+Z/工具栏 Undo 走 native txns（见
  `luban-cad/apps/web/src/modules/part-studio/hooks/useUndoRedo.ts:106-142`）。
- UI 显示层会刷新持久化几何，所以模型“看起来”正确，直到下一次编辑/preview 消费
  旧缓存；这不是单纯的显示问题。
- 现有 #45 设计只覆盖 `applyDelete` 的“缺条目”情形，未覆盖 updateParams undo 的
  “条目存在但过期”情形。

### D2（Critical/High，pull 一旦接线即触发）— pull 不失效 FeatureOutputCache

HubMock A/B：A 把 2×2×1 改为 4×4×2 并 push（changeset 1→2）；B pull 后 DB volume
4→32、distance 2，但 B 的缓存字节仍是 pull 前的 2×2×1；生产 `ensureInitialized()`
不修复；B 的下一次本地 add 得到 volume 4 而非 32。缓存身份只有 `db.key`，没有
changeset/paramsVersion/revision 分量；pull IPC 路径没有缓存失效 hook。当前 UI
`pullChanges` hook 存在但没有 web caller，所以目前是 service-level 潜在缺陷，协作
接线后会变成真实用户缺陷。

### D3（High）— 冷缓存 preview 提交写事务，非法 preview 也写

冷缓存 preview 先 `ensureWarm`→`rebuildAll`，后者开启并保存 EditTxn；preview 本身
随后才用 shadow map。结果是 preview 提交 `cold rebuild` txn，undo string 变化；即使
preview 因 `#missing` 表达式失败，写仍发生。该行为与 `luban-cad/CLAUDE.md:69`
“预览只做影子求值，不写事务、不进 OpLog”及 W4 的 “preview 不写” 通过判据冲突。
当前 preview RPC 是写类调用，并在 `previewOp` 前执行 `ensureInitialized()`。

### D4（High，产品 parity）— autosave push 结束 native undo 会话

push 前 `isUndoPossible=true`、undo string `insert extrude`；push 后 undo/redo 均为
false，undo string 清空。原生 `startCreateChangeset`/`completeCreateChangeset` 使
已 push txn 不可 undo；autosave debounce 约 20 秒。这是已记录的已知 gap，本 Spike
确认其在当前代码路径上仍成立。

### D5（High，undo 模型）— 没有多特征操作组，undo 是文档级

两个 feature op 需要两次 `reverseSingleTxn()`；唯一的多 txn 分组是
`updateVariables`。native undo 是 document-wide，在 Studio A 撤销可能撤掉 Studio B
的后续操作。与“操作组是唯一用户可见撤销单位”及 AI/Agent 批处理不一致。

### D6（Low，容量）— 外层缓存 map 无逐键淘汰

缓存只有 clear-all 测试钩子；StandaloneDb/BriefcaseDb 每次 open 分配新 `db.key`，
旧 map 条目在进程生命周期内不删除。冷重开正确，但长期 open/close 会累积。

## 4. 通过项（真实运行）

- 热缓存 updateParams preview 是 shadow-only：txn id、缓存字节不变。
- FeatureOp/OpLog semantic undo 会刷新缓存；下一次编辑得到撤销后的 volume 4，而
  不是 stale 9。
- 热缓存下失败 preview/apply 不提交缓存（caveat：冷缓存仍先发生 D3 写）。
- StandaloneDb/BriefcaseDb 冷重开使用新 `db.key`，旧缓存不可见，显式重建确定。
- 不同 DB/会话的缓存 map 隔离，探测键不跨 DB 泄漏。

## 5. 未运行 / 前置

- 真实 UI + full-stack e2e（web↔MS↔Hub↔worker）；本轮不启动竞争栈。
- UI pull 路径、redo 侧 stale cache、direct-edit（basicManipulationIpc）undo、
  sketch external-ref undo、多用户并发、20 秒 wall-clock autosave、cache soak。
- 真实 Hub/worker 的 Named Version/checkpoint pull 缓存失效。
- 观察到的 fresh BriefcaseDb 冷重建 “exclusive lock not held” 错误需在真实栈确认；
  当前 HubMock 可能造成锁 seeding 差异。

## 6. 决策含义与最小修复前置

**CACHE-01 不是 PASS。** W4 的“无 stale geometry / preview 不写 / undo 语义与
UI/Agent 一致”三条均被真实运行证据违反；不得据此宣称 cache/undo parity，也不得
冻结 C1–C4/G2。

进入 D20 前至少需要：

1. 在 native reverse/reinstate 与 pull 后失效（drop/epoch）FeatureOutputCache；
   缓存键加入 changeset/params revision，而不是只有 `db.key`。
2. preview 不写：把 warm 变成显式 job，或在冷缓存时 fail-closed；不允许 preview/
   校验路径提交 EditTxn。
3. 明确 autosave/undo 语义（Onshape 保留 undo；当前 native push 不能），并决定
   是否用应用层 undo/operation group 替代。
4. 为多特征/Agent 批处理增加 operation-group envelope；保留 variables 分组。
5. close/session 结束时逐 db 淘汰缓存，补 capacity/soak 证据。

修复后重跑同一 harness：应断言 C5b 的 fresh volume 32、C6b 的 fresh volume 4、
C2 的 txn id 不变，而不是当前缺陷值。

## 7. 证据与不宣称

- 临时 harness/结果在 `<TEMP>/p1-w4-cache/`（仓外）；§1–§7 修复前产品仓库未改。
- 运行证据包含 `CASE-2/2b/3/5/6/6b/7` 等 JSON 行，日志哈希可复核。
- 真实 stack/UI、HTTP/auth/worker、多用户和浏览器行为未覆盖。
- 私有 backend 源路径不进入本文；本文只保留行为/契约级描述。
- 本文 §1–§7 是修复前证据；D20 最小修复状态见 §8。无 C1–C4/G2 冻结、无 Gate 变化。

## 8. D20 最小修复状态（2026-11-30，owner-approved）

已在私有 backend review 分支 `p1-w4-d20-20261130` 提交（`4d4877f`）并合并/推送 main `9c11c0e`；未触碰 live：

- 新增 per-db 缓存失效 helper：同时删除单目标与 multi-body 两张 FeatureOutputCache
  子表；在成功的 native `reverseTxns`/`reverseTxnsAsync`/`reverseAllTxn`/
  `reverseAllTxnsAsync`/`reinstateTxn`/`reinstateTxnAsync` 后调用；在成功的 pull
  后调用。
- `previewOp` 冷缓存改为 fail-closed（稳定 `preview-cache-cold` 错误），不再
  `ensureWarm`/`rebuildAll`；热缓存 preview 仍 shadow-only。
- 新增回归测试 7 条，TDD 先红后绿；独立复跑：新测试 7/7；`src/feature`+`src/ipc`
  全量 117 files / **1084 passed + 1 expected fail + 8 skipped**；tsc 0；临时
  harness 13/13，修复后主矩阵 8 PASS/2 FAIL。
- 修复后：C2/C2b 冷 preview 无 txn；C5/C5b pull 后下一次编辑为 volume 32；
  C6/C6b native undo 后下一次编辑为 volume 4。C3（autosave push 清 undo）与
  C7（无操作组）仍是产品缺口。
- 未覆盖：redo 已做 IPC 测试但无 full-stack UI；direct-edit、多用户、20s
  wall-clock、cache 容量/soak、cold-init 的 UX（undo/pull 后 preview 会 fail-closed
  直到写 op 预热）、直接调用 core 的旁路。
- 该修复不把 CACHE-01 整体改为 PASS；D20 slice 已有 full-stack UI 证据，见 §9；D4/D5/D6 仍需后续。

## 9. D20 full-stack UI canary（2026-11-30）

隔离 `p1-w4-d20-canary`（PG 15832/Redis 15879/Azurite 12450-52/Maildev 12465/12470/Hub 15810/MS 15811/WA 15812/web 15400）真实 Chromium 复跑，run `d20-ui-20261130T075318Z`：

- MS dist 从 D20 branch `4d4877f` 重建；`preview-cache-cold`/`invalidateFeatureOutputCacheFor` greps 命中；public shared/viewer/web 构建，web `VITE_E2E_HOOKS=true`、`VITE_EDITOR_AUTOSAVE=false`；public worktree clean。
- **U0–U6 PASS（T1）**：U0 基础 2×2×1 volume 4；U1 UI 深度 `2.25` 输入读回 2.25、WS payload `distance=2.25`、volume 9；U2 热 preview `ok:true` 且 txn/undoString 不变；U3 native undo → volume 4、redo enabled；U4 冷 preview `ok:false` + `preview-cache-cold:`、txn 前后一致、WS frame 含错误、MS log `svc.preview.coldCacheRejected=1`；U5 contained add（1×1×1，`operation=add`，第二个 extrude）→ **volume/mass 4**、base distance 1（stale 路径会是 9）；U6 写后热 preview 仍 shadow-only。
- **T2 PASS**：update 2.25 → 9，undo → 4，redo → 9，contained add → 9；base params 2.25。
- **2/2 Playwright passed**；sanitizer 12 secrets/2686 replacements/94 text files/0 leftovers；`p1-w4-d20-canary` down -v，容器/卷 0、12 个端口全部空闲，live hash 前后 `c1efb697…` 一致，live 容器 8→8；public worktree clean。
- 前两次失败均为夹具断言错误：第一次用 depth 3（2×2×3=12）却期望 9；第二次把 UI“加入”误当成 `booleanAdd`，实际是第二个 `extrude`（`operation=add`）。最终 2.25 run 证明小数深度端到端生效；12 只属于 depth-3 尝试。
- **NOT-RUN/BLOCKED**：浏览器 pull 路径（无 web caller，enforce 单写者；P1–P3 BLOCKED）、UI 可见 cold-preview 文案（dialog 吞掉 preview 错误，B2 BLOCKED）、pre-D20 negative control（T3 未跑；stale-9 为反事实推理）、direct-edit/多用户/20s autosave/cache soak（X1 out of slice）。
- 该结果证明 D20 slice 的 undo/redo、冷 preview、contained-add 在真实 UI 成立；不证明 pull UI、C3 autosave/undo、C7 操作组或 CACHE-01 整体完成。
