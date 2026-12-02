# ADR-G2-10：N9 全路径草图求解预认证（禁止 params 回退）

> 状态：**Proposed；Owner 2026-12-01 D25 决策：同步求值采用全路径预认证，
> 不接受未认证 miss 的 params 回退；接受大重构。未 ARB 签字，不是发布授权。**
> 日期：2026-12-01
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §3.5、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D25、ADR-G2-06/07/08、
> `INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`
> 影响面：SketchSolve/SketchProjection/SketchExternalRefWrite、FeatureEngine
> EDE 与 rebuild、FeatureService 全部写/预览/rebuild 路径、group、pull/import。
>
> **实现进展（2026-12-01；第一批已提交 `a72bb2e…`/`2d740b5…`，D27 第二批已提交（public `339d7824` / private `f9a097e`））**：认证核心 `SketchSolvePrecertification`
> （批量去重/顺序/overlay/seed/稳定失败）与闭包收集（sketchId/sketchIds/
> profile/path/endVertex/vertexRefs/projections）已实现；全写/preview/warm/
> rebuild/group 预检已接入；**strict readers 已翻转**：同步读 miss 抛
> `SKETCH_SOLVE_NOT_CERTIFIED`，params/投影回退与 fallback trace 删除，源码
> 扫描门禁通过。**post-op body/projection 预测已实现**：写/预览在事务前
> shadow 求值 dirty 源链，抽取 predicted body entries，经 `bodyEntriesOverride`
> 与 effective sketch params 认证 externalRefs/PIERCE 草图；updateParams/
> updateSketchConstraint/updateSketch/updateVariables 的 PIERCE/边/面投影消费
> 已按新几何成功（零 in-txn solve）。**仍 fail-closed**（`SKETCH_SOLVE_PRECERT_
> UNPREDICTABLE_INPUT`）：直接源 suppress、delete/reorder order-flip/undo-redo
> 改体、被编辑草图本身即引用草图、多源 body/多目标/booleanBodies、无预测
> 1-BRep、冷缓存上游缺失等。**EDE guard 已覆盖所有写 op 的 save**：save 前
> 全量预求值 dirty 闭包、体终端显式写回、预期回调跳过、意外回调记录且绝不
> 求值。**rebuild 两阶段已实现**：Phase A 事务外认证+shadow 求值收集状态/体
> 终端，Phase B 单事务写状态/体并在 guard 下零特征求值（PIERCE 冷重建 solver
> 调用均在无事务期、几何与一阶段结果一致）。**group 累积预检、pull/import
> neutral EDE guard、stale-certification TOCTOU 已实现**：group 成员按累积
> shadow 状态认证，pull/import apply 窗口零求值并失效缓存，preflight 前后
> txn/changeset 校验失败即 `SKETCH_SOLVE_PRECERT_STALE` 零写。**预测/实算一致性 guard 已实现**：
> 提交前对每个 predicted body 比对 source/terminal/规范化 entries 哈希，偏差
> 即 `SKETCH_SOLVE_PRECERT_PREDICTION_MISMATCH` 零写。**group 成员提交逐个预测/实算比对、缓存原子发布、跨 scope ready
> real-cache 终端、group 回滚误撤修复已实现**。**group `updateVariables`/
> suppress-with-body 已改为显式永久限制**（`GROUP_UNSUPPORTED`，在任何成员
> 预计算/求解前拒绝，零 solver/零写；`updateVariables` 无草图时也不再进入嵌套
> undo-group 死锁）；**group 预检微窗口已加强**（group 起始认证 epoch + 每成员
> 提交前 changeset/txn 连续性校验，外部 txn 注入即 `PRECERT_STALE` 零写）；
> **pull/push/import neutral-guard 对 FeatureService 与 direct-edit 写入口已闭合**
> （external apply window 内 FeatureService 写/预览/rename/reparam/write-init 稳定
> 拒绝，warm 冷重建 defer；`DirectEditWriteGate` 在命令体前以
> `SKETCH_SOLVE_PRECERT_STALE` 拒绝 direct-edit transform/boolean/subentity；
> `EditorAppHandler.callMethod` 是直改写方法唯一 choke point）；**跨 scope 源无
> ready cache 改为显式 fail-closed**：rebuild 前以
> `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` 拒绝（零 solver/零 txn/零写），不再
> 静默跳过；ready-cache 复用路径不变；**IPC `saveChanges` 与 editor lifecycle
> `saveChanges`/`endEdits` 已纳入窗口守卫**（`ExternalApplyWindowError`/
> `SKETCH_SOLVE_PRECERT_STALE`，零写；editor 由 `N9EditorAppHandler` 拒绝活动
> 命令 txn）；**undo/redo 七个 IPC 入口与 save-on-close 已纳入窗口策略**
> （undo/redo 稳定拒绝零写；`closeIModel` 保持可关闭，但窗口内
> abandon-before-close，绝不把 pending 工作保存进被重写文档）；**跨 briefcase
> memo 审计未发现泄漏**（overlay/envelope/cache key 均含 `db.key`）；**第二条
> 写管道 `LubanIpcHandler.createAssembly` 与 editor `startCommand` 的
> `requestFinish` override 也已纳入窗口守卫**（未知 override 无法证明只 abandon，
> 窗口内 fail-closed；基类 abandon-only 路径放行）。**D27（2026-12-02）方向已批
> 并已实现/钉住**：N9-01 read-miss 保持零写 + `readMissSeedsDiscarded`/
> metrics；N9-02 冷重建跨 scope 多源 body 在认证/求值/txn 前
> `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail-closed，同 scope 多源保持 T4
> warn-and-skip、EDE 热路径 no-throw；N9-03 接受成员边界+组尾检测；N9-04
> 接受 pull/import 窗口内非快照一致读。**ARB 确认与以下残余仍 OPEN**：其他
> native/in-process finish 路径、group 单成员 apply 内 txn 交错仅部分可检、
> 跨 scope hard-fail 不变量的 ARB 确认、N9 整体关闭。跨 scope **单源** 无
> ready cache 的 hard fail 是当前实现默认。
> 全 suite 286 files/3312 pass/1 expected/24 skip（含 Windows 上跳过的
> Linux-only tests 及其余环境条件 skip）、tsc 0 错。S6 真实栈 E2E 的
> FeatureOp/preview/group 路径已通过版本门负例与 current 控制组，但不构成
> N9 全路径预认证的真实栈证据；N9 仍 OPEN。

## 1. 背景

N9 solved-cache 已接入产品，但同步求值在 overlay/envelope miss 时仍按持久
params/投影快照回退（`readResolvedSketch`）。这会让未认证的旧几何进入后续
特征求值，无法证明“ok 且几何新鲜”。Owner 已明确不接受该回退。

## 2. 决策（不变量）

1. **任何同步草图读者不得自行求解或静默消费未认证结果**。overlay+envelope
   miss 必须抛出稳定 `SKETCH_SOLVE_NOT_CERTIFIED`（区分 missing/in-txn），
   不返回 params/投影快照。
2. **所有写、预览、rebuild、warm 在进入 EditTxn/求值前，必须对 post-op 完整
   草图闭包做预认证**：收集目标操作后的有效 sketch ids（含 profile/path/
   endVertex/vertexRefs/projections/external refs），按消费顺序通过
   `SolverClient` 顺序认证；结果发布到请求级 overlay，并把 miss 的 envelope
   seed 交回写事务持久化。
3. **EDE 在 `txn.end("save")` 期间不得执行特征求值**。所有 save 走计划/保存
   guard：预期特征回调跳过、意外回调记录违规且绝不求值；体回调只允许从缓存
   写体（不读草图）。写路径在 save 前完成 dirty closure 全量求值与体终端写回。
4. **禁止在事务内求解**。`SolverClient` 的活动事务前置检查与
   `ensureSketchSolved` 的 `SKETCH_SOLVE_PREPARE_REQUIRED` 保留。
5. 基础设施失败（worker/tenant/queue/超时）→ 拒绝操作、零写、稳定
   `SOLVER_*` 码；不得回退进程内求解，不得把失败伪装成 status=1。

## 3. 最小完整实现（分片）

| 分片 | 内容 | 状态 |
|---|---|---|
| 0 | 失败契约测试：strict miss、闭包覆盖、EDE guard、rebuild、group、pull | 已做（strict/闭包/rebuild/group 核心；pull 待补） |
| 1 | strict readers + `SKETCH_SOLVE_NOT_CERTIFIED`；删除 fallback trace | 已做（源码扫描门禁） |
| 2 | `SketchSolvePrecertification` 批处理 + 闭包收集 + seeds | 已做（10+10 tests） |
| 3 | preview/updateParams/suppress/sketchConstraint 预检接入 | 已做 |
| 4 | 其余写 op（insert/delete/reorder/undo/redo/updateSketch/variables）预检接入、
全 save guard、显式体终端 | 预检 + post-op 预测 + 全 save EDE guard 已接入 |
| 5 | rebuildAll/ensureWarm/ensureInitialized/PartStudioMigration 两阶段或预检包裹 | 两阶段已实现（Phase A shadow、Phase B 单事务写状态/体） |
| 6 | group 累积预检、pull/import 失效与不评估策略、epoch/TOCTOU | 已做（累积 walk、neutral guard、stale check）；不支持成员 fail-closed |

## 4. 关键接缝

- `SketchSolvePrecertification.certifySketchSolveTargets`：唯一批量认证入口，
  去重/顺序/overlay/seed/稳定失败；`certifySketchSolvesForRead` 退化为薄包装。
- `FeatureEvalPreflight`：post-op 虚拟状态（虚拟行、params/body overrides、
  投影 shadow）→ 按拓扑顺序的认证+shadow 求值 → 预测体终端/affected。
- `PredictedSketchState`：请求级有效 sketch params/body entries override，
  供 `resolveSketchSolveInput`/投影加载在预检窗口内消费。
- `SKETCH_SOLVE_PRECERT_UNPREDICTABLE_INPUT`：无法预测 post-op 输入时
  fail-closed 拒绝，绝不回退。

## 5. 备选（拒绝）

- 保留 params 回退：Owner 已拒绝。
- 只在读 RPC 前认证、求值仍回退：不能满足“ok 且新鲜”。
- 在 EDE 回调内异步求解：事务边界不允许，且会导致部分提交。

## 6. 后果/风险

- 冷旧文档写/重建可能需逐 sketch worker solve；需 quota/性能预算与 seed 持久化。
- 现有 flow 测试中依赖回退的断言必须改为稳定拒绝或先认证。
- EDE 抛错是否中止 native save 仍 UNKNOWN；在证明前只记录违规并按失败返回，
  不依赖抛错回滚。
- group 累积预检/外部引用预测是最大复杂度；未闭合前不得宣称 N9 关闭。
- 不解决 N7/GPL/legal、N8 Job Object、config/BIS 冻结；不宣称 Stage 1。

## 7. 证据与验收

- 源码扫描禁止 `noteSketchSolveParamsFallback`/回退分支残留。
- 每个写/预览/rebuild/read 路径的 strict-miss 零写测试（envelope 删除 +
  solver 失败）。
- EDE guard 测试：所有 save 期间特征回调零求值。
- 全量 suite、tsc；真实 worker/slvs 冒烟；group/pull 负例。
- 未完成上述证据前，N9 保持 OPEN，Stage 1 NO-GO。
