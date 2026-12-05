# Stage 0b N9 残余政策决策包（本地/LAN，2026-12）

> 状态：**Owner 2026-12-02 D27 已批准四项推荐方向（本地/LAN）；N9-01/N9-02 已实现并验证，N9-03/N9-04 行为已由负例钉住；ARB 确认/正式 N9 关闭仍未完成，未进入 Stage 1、不是发布授权。**
> 日期：2026-12-02
> 性质：供 Owner/ARB 裁决的输入材料。本文本身 docs-only；D27 后的产品实现已按
> gate-only 授权提交并记录于决策册/受控证据库，本文不替 ARB 作出签字决定。
> 环境口径：**D26（2026-12-02）：Stage 1 目标 = 本地 + 局域网；Phase 1 单写者/多只读。**
> 生产云/公网/生产 OAuth/OIDC/registry/K8s/多架构/远端 CI/签名 SBOM/attestation 等按 D26
> 转未来发布里程碑，本文不裁决、也不作为 Stage 1 入口证据。
> 依据：D25、ADR-G2-10、`STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md`、
> `STAGE-0-DECISION-REGISTER-2026-12.md`、私有仓 Stage 0b gate-only 设计文档（2026-12-01，
> 只读证据）、私有仓 `modeling-server` N9 模块/测试（只读证据）。
> 证据边界：只使用公开/脱敏事实；**不复制私有仓源码、绝对路径、密钥、native 构建证据或
> 客户数据**；模块名/测试名只作脱敏引用。D27 已批准四项推荐方向；ARB 对不变量的
> 确认前，不得写成 N9 关闭、Stage 1 入口、schema/port/ABI 冻结或发布记录。

---

## 0. 本包怎么用

1. **只整理，不裁决。** 本文把 N9 剩余的四项政策残余变成逐项决策卡：问题、当前行为/证据、
   本地/LAN 影响、选项、推荐、失败判据、回滚、owner、关闭证据与 Stage 1 影响。
2. **不重开已批准方向。** D25（N9 全路径预认证、不接受未认证 miss 的 params 回退）与
   D26（本地/LAN、单写多读）是本文前提；本文不重开 ADR-G2-10 的 strict readers、EDE save
   guard、两阶段 rebuild、group 累积预检、pull/import neutral guard、跨 scope 单源
   fail-closed 等已实现方向，也不把它们升级为“已冻结/已发布”。
3. **区分 Owner 方向与 ARB 签字。** D27（2026-12-02）已批准四项推荐方向并可
   按 `S0B-N9R-01..04` 追踪；ARB 对不变量的确认与正式 N9 关闭仍 OPEN，不得把
   “方向已批”写成“N9 已关闭”。
4. **不宣称 N9 关闭或 Stage 1。** 本文只覆盖请求的四项残余；N9 OPEN 列表中的
   “其他 native/in-process finish 路径”等不在本包范围。四项任一关闭都不单独构成 N9 关闭
   或 Stage 1 入口。

### 0.1 当前事实基线（只读摘要）

- **N9 已实现方向（不重开）**：读面 overlay + solved-cache envelope、strict readers
  （`SKETCH_SOLVE_NOT_CERTIFIED`，无 params/投影回退）、写/预览/rebuild 全路径预认证、
  post-op body/projection 预测、EDE save guard、两阶段 rebuild、group 累积预检与
  `SKETCH_SOLVE_PRECERT_STALE` 微窗口、pull/import neutral guard 与派生缓存失效、
  预测/实算一致性 guard、缓存原子发布、跨 scope **单源** 无 ready cache 的
  `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail-closed。
- **仍 OPEN 的四项 N9 政策残余（本包范围）**：
  1. **read-miss 持久化**：读面 miss 的 solve seeds 被故意丢弃，零写；owner 未决。
  2. **cross-scope 多源 body**：~~逐 body warn-and-skip（T4 钉住）~~ **D27 后已改**：
     跨 scope 且任一源在 scope 外的多源 body 在认证/求值/txn 前
     `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail-closed；同 scope 多源仍保持
     T4 warn-and-skip，EDE 热路径保持 no-throw。
  3. **group 单成员 apply 内 txn 交错**：只在成员边界/组尾检查；部分可检。
  4. **pull/import 读路径瞬态一致性**：读 RPC 不排队/不拒绝；`ensureWarm` 冷重建 defer；
     strict readers 在 overlay/envelope miss 时 fail closed；warm read 可观察 pre/mid-apply。
- **Gate 状态不变**：N9 仍 OPEN；Stage 0b 仍 NO-GO；Stage 1 未启动；
  schema/port/ABI 未冻结；不发布、不云部署、不 on-prem/default。

### 0.2 编号与状态

| ID | 决策 | D27 推荐方向（Owner 已批；ARB 确认 open） | 主 owner | 状态 |
|---|---|---|---|---|
| S0B-N9R-01 | read-miss 持久化 | 本地/LAN 保持零写；读面不落 envelope；将读 miss 作为瞬时性能成本并观测 | Owner + ARB（N9） | **Owner D27 方向已批；已实现（`readMissSeedsDiscarded` + metrics，零写）；ARB 确认 OPEN** |
| S0B-N9R-02 | cross-scope 多源 body | 冷重建对跨 scope 多源 body fail-closed；EDE 热路径保持逐 body skip 且不抛错；补结构化诊断 | Owner + ARB（N9/body） | **Owner D27 方向已批；已实现（fail-closed + 结构化诊断）；ARB 确认 OPEN** |
| S0B-N9R-03 | group 单成员 apply txn 交错 | 本地/LAN 单写者接受“成员边界 + 组尾”最优努力检测；不宣称完全独占 | Owner + ARB（N9） | **Owner D27 已接受方向；行为已由边界/微窗口负例钉住；ARB 确认 OPEN** |
| S0B-N9R-04 | pull/import 读路径瞬态一致性 | 本地/LAN 接受“读非快照一致”语义；不阻塞读；strict readers 仅在 miss 时 fail closed | Owner + ARB（N9） | **Owner D27 已接受方向；行为已由负例钉住；ARB 确认 OPEN** |

### 0.3 证据引用约定（脱敏）

| 证据 | 模块/测试（私有仓只读） | 本文引用的事实 |
|---|---|---|
| 读面 seed 丢弃 | `SketchSolveCertification.certifySketchSolvesForRead` | 故意不返回 seeds、零 EditTxn/零 envelope 写；诊断 `readMissSeedsDiscarded` |
| 读面零写 | `FeatureService.getSketchReadAsync` / `getSketchAsync` | miss 可有一次 worker solve；DTO 组装零 DB 写、不落 envelope |
| 读面契约测试 | `SketchSolveReadCertification.test.ts` | miss 恰好一次 worker、txn id 不变、envelope absent；同步读 miss 为 `SKETCH_SOLVE_NOT_PREPARED`；`readResolvedSketch` miss 抛 `SKETCH_SOLVE_NOT_CERTIFIED` |
| 多源 body 写回 | `FeatureEngine.writeBodyFromCache` | EDE 热路径 >1 源 → warn + skip，保留旧几何且 no-throw |
| 冷重建多源 | `FeatureEngine.collectRebuildBodyTerminals` | 同 scope >1 源 → warn + skip；跨 scope 且任一源在 scope 外 → hard fail |
| 多源策略钉 | `MultiBodyFoundation.test.ts` T4 | 同 scope 双源 body：writeBody 跳过、旧几何保留、warn 留痕 |
| 跨 scope 单源 | `FeatureEngine.assertCrossScopeBodyTerminalsCertified` | 单源跨 scope：ready real-cache（status=0/恰 1 BRep）可复用；否则 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` 零 solver/零 txn/零写 |
| 跨 scope 多源（D27 后） | `FeatureEngine` + `N9CachePublication.test.ts` | 冷重建跨 scope 多源在认证/求值/txn 前 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED`；ready cache 不豁免（无唯一 terminal）；同 scope 仍 T4；EDE 仍 no-throw |
| 跨 scope 证据 | `N9CachePublication.test.ts` | ready cache 重用；未就绪/多源 hard fail（零求解/零事务/零写入） |
| group 成员边界 | `FeatureService.applyOpGroupLocked` | 每个成员前查外部窗口 + 组 epoch；成员提交后记录 expected txn；组尾复查 |
| group 微窗口 | `N9GroupCumulativePreflight.test.ts` | 成员 1→成员 2 之间外部 txn/changeset 变化 → `SKETCH_SOLVE_PRECERT_STALE` 零写；不证明成员内交错 |
| 嵌套 guard | `FeatureEngine.enterFeaturePlanGuard` | 已有 guard 时抛 `FEATURE_PLAN_CALLBACK_VIOLATION`（内部码），不是稳定窗口码 |
| pull/push 窗口 | `AppFunctionIpcHandler.pullChanges/pushChanges` | neutral guard 覆盖 native apply；代码注释说明读路径不受该窗口拒绝（不承诺一致） |
| warm defer | `FeatureService.ensureWarm` | 外部 apply 窗口内冷重建直接 return（诊断 `svc.ensureWarm.externalApplyDeferred`） |
| strict reader | `SketchProjection.readResolvedSketch` | overlay/envelope miss → `SKETCH_SOLVE_NOT_CERTIFIED`（missing/in-txn） |
| 诚实 OPEN | `N9ExternalApplyExclusivity.test.ts` 头注 | 读路径本身不覆盖：认证不持久化，读可能看到窗口内瞬时态；需 owner/ARB 政策 |
| 设计文档 OPEN | 私有 Stage 0b gate-only 设计文档 | 四项 OPEN 的脱敏摘要与“部分可检”说明（不复制原文/路径） |

### 0.4 D27 后实现状态（2026-12-02）

- **N9-01 已实现**：每次丢弃读 miss seeds 发 `svc.sketchCertify.readMissSeedsDiscarded`
  （discardedSeeds/solveCalls/persisted=false/usedExistingScope），并增进程内
  `readMissSeedDiscardMetrics()`；真实 StandaloneDb 多读者测试证明各自求解、零
  EditTxn/envelope/lease 变化、无跨会话 overlay 泄漏。
- **N9-02 已实现**：冷重建跨 scope 多源 body 在任何认证/求值/txn 前 fail-closed；
  结构化诊断 `engine.rebuildAll.crossScopeMultiSourceUncertified`；同 scope 多源
  `engine.rebuildAll.multiSourceSkipped`、EDE `engine.writeBody.multiSourceSkip`
  保持 no-throw；RED/GREEN 真 StandaloneDb 覆盖 fail-closed、ready-cache、同 scope、
  EDE no-throw。
- **N9-03 已结构加强 / N9-04 已升级**：R14 增加文档级 `write-group` 独占窗口与
  `DOC_WRITE_IN_PROGRESS`；R15 增加读租约/drain 屏障，外部 apply 窗口内新读以
  `DOC_READ_APPLY_WINDOW_BLOCKED` 拒绝，窗口前排队的读先 drain。组窗口不阻塞读。
- **验证**：D27 targeted 10 files / 213 tests PASS（含 N9 4 files / 34 tests）；全量
  final10 288 files / 3337 passed / 1 expected / 24 skipped，tsc 0。证据见受控 store
  `refresh-20261202`（INDEX 72/72，SHA-256 `7A383414…CF09`）。
- **残余 writer 收口（2026-12-02）**：R1 PartStudioRegistry create/rename/remove
  在写前拒绝窗口内变更；R2 `maybePush`/`pushQuietly` 在窗口内不触发 native push
  （保留本地 committed 变更）；R3 editor `callMethod("requestFinish")` 保存型
  override 纳入同一窗口/配置拒绝；R5 post-warm 无条件复查窗口/changeset；R6
  init-lock 二次检查；R7 config create/setActive/delete/setValue/removeValue 全入口
  零写拒绝；R8 `PartStudioMigration` 入口/complete-marker 零写拒绝（真实
  StandaloneDb）；R9 `rebuildAll`/`rebuildAllInScope`/`rebuildBody` direct rebuild
  入口拒绝；R10 `terminate` 先 finalize 当前会话、仍有 live session 时拒绝
  shutdown。新增 4 个窗口测试文件共 17 tests（含 residual 6）。**后续结构闭合
  （2026-12-02）**：R14 `write-group` 独占窗口 + 同步 commit fence；R4
  `EditCommandTxn` commit/finish guard 覆盖直接 finish/endEdits/saveChanges；
  R13 服务端本地版本预检使 inbound `DOC_VERSION_MISMATCH` 可达；R15 读租约/
  drain 屏障。final10 全量 288/3337、tsc 0。
- **core hook 已实现（2026-12-05）**：core-backend 新增 inert commit/read hooks；raw `EditTxn`/`db.saveChanges`/close/checkpoint 与中心 ECSql/SQL/元素读取均经 host 策略。**仍 OPEN（新 API 边界）**：geometry/tile/native-direct 读、多语句真快照、cross-process/durable lease；R13 client-declared protocol；ARB 对不变量的确认与 N9 整体关闭；Stage 1 仍 NO-GO。

---

## 1. S0B-N9R-01：read-miss 持久化

### 1.1 问题

读请求在 overlay + solved-cache envelope 双 miss 时，认证会经 worker 求解并把解发布到
**请求级 overlay**；该次求解产生的 `SolvedCacheEnvelopeSeed` 当前被**故意丢弃**，读路径
不建 EditTxn、不写 envelope、不做任何修复写。于是：

- 读 miss 是“瞬时解”，请求结束即丢；同一草图的下一次读若仍无 envelope，会再次求解；
- 只有写事务/预览/rebuild/warm 路径才持久化 seeds；
- owner 尚未裁决“读请求是否应把新解持久化为 envelope”，代码以零写保守处理。

### 1.2 当前行为与证据

1. **认证核产出 seeds，读面包装丢弃。**
   `SketchSolvePrecertification.certifySketchSolveTargets` 生成 `SolvedCacheEnvelopeSeed`；
   `SketchSolveCertification.certifySketchSolvesForRead` 为读面薄包装，返回形态**不含
   seeds**，并在诊断中报告 `readMissSeedsDiscarded`；实现策略是零 EditTxn、零 envelope 写、
   零修复写，owner 裁决前不新增读侧写路径。
2. **`getSketchAsync` miss 恰好一次 worker、零 DB 写、不落 envelope。**
   `SketchSolveReadCertification.test.ts` 直接断言：删除 envelope 后 `getSketchAsync` 一次
   求解、txn id 不变、`readSolvedCacheEnvelope` 仍为 `absent`；缓存命中时零 worker。
3. **同步读更严格。**
   同步 `getSketch` 只消费 overlay/envelope；未认证 miss → `solve.status=failed`
   （内部 `SKETCH_SOLVE_NOT_PREPARED`），零求解/零写。求值读者 `readResolvedSketch` 在
   overlay/envelope miss（事务外 `missing` / 活动 EditTxn 内 `in-txn`）抛
   `SKETCH_SOLVE_NOT_CERTIFIED`，绝不回退 params/投影快照；均有零写测试。
4. **本地/LAN 影响（Phase 1 单写多读）**：
   - 只读会话/多读者对同一冷文档读同一草图时，每个读请求都可能各付一次 worker solve；
     无持久化、无跨请求/跨会话共享，读 miss 成本随读者数放大。
   - 不涉及写租约、ACL、undo、EDE，故**没有正确性/隔离性破坏**；是性能与可预期性问题。
   - 冷旧文档在首次写/rebuild 持久化 seeds 之前，read-miss 是预期态，不是错误。

### 1.3 选项

| 方案 | 内容 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐方向）** | 保持零写：读 miss 只进请求 overlay，seeds 一律丢弃；补诊断/指标 | 与读路径零写、S6/读初始化、单写租约、undo/ACL 完全一致；无 schema/RPC；不会把未授权几何持久化 | 重复读重复求解；冷文档/多读者成本高；无跨请求加速 |
| B | 由**写者会话/显式维护 op**在正常写事务中持久化读 miss seeds（读 RPC 仍不写） | 能摊销求解成本；写路径有租约/ACL/审计/undo 边界 | 需要新内部 API/触发策略；读 miss 与写者耦合；group/editor 窗口需守卫；可能把“读到的解”写成文档事实，需 owner 明确语义 |
| C | 在 `getSketchAsync` 内直接建 EditTxn 落 envelope | 实现最直接 | 违反读路径零写；可能无写租约/无 ACL/无审计；产生 undo 历史；与 pull/import 窗口交错；**拒绝** |
| D | 进程内非持久 memo（按 db+sketch solve-input 哈希 + TTL/容量上限） | 不写库即可跨请求复用；对多读者有加速 | 跨会话内存共享需防泄漏/淘汰；无持久化；缓存失效与 changeset 绑定复杂；不是 Stage 1 必需 |

### 1.4 推荐（D27 已批方向；ARB 确认 open）

**A：Stage 1 本地/LAN 保持 read-miss 零写。** 读面继续“请求级 overlay + 不落 envelope”，
把 read-miss 作为显式性能成本记录（`readMissSeedsDiscarded`、solve 次数/时延），并在
Stage 1 说明中写明“读不保证第一次即命中持久缓存；写/rebuild 后才持久化”。

**不推荐**在本阶段引入读路径写回（C）。若实测 read-miss 成本不可接受，优先评估 **B**
（由写者会话/显式 warm 维护 op 在正常写事务内持久化），而不是 D；B 需要另立小 ADR/AIRR
并明确租约/ACL/审计/窗口守卫，不能借读 RPC 绕过。

### 1.5 失败判据

出现下列任一即判决策/实现失败：

- 任一读 RPC（`getSketch`/`getSketchAsync`/`readResolvedSketch`/树/体读）在 read-miss 时
  建 EditTxn、写 envelope、获取写租约、触发 push 或改变 txn id；
- 读 miss 的 seed 在无诊断、无 owner 批准的情况下落库，或把未授权/跨会话几何持久化；
- 读 RPC 因持久化尝试而失败（读应返回失败态或认证结果，不应因写回失败而拒绝）；
- 多读者读取同一草图时出现跨会话 overlay/memo 泄漏；
- read-miss 成本没有观测或没有 owner 接受的预算。

### 1.6 回滚

- 方案 A 无代码回滚；关闭/删除读面诊断即可回到更早观测面。
- 若未来采用 B：以独立 feature flag 关闭写回；保留已写 envelope（它们是正常 solved-cache
  事实，不删除）；不执行 schema 变更；读面恢复零写。
- 若采用 D：清空进程内 memo；不影响持久事实；回滚无 schema 迁移。

### 1.7 Owner 与关闭证据

- **Owner/ARB**：Owner 决定“read-miss 是否持久化/是否允许写者侧 warm”；ARB 确认不破坏
  ADR-G2-10 的“同步读者不求解、不回退”不变量。solver/performance owner 提供成本数据。
- **关闭证据**：
  1. 既有零写测试保持绿：`SketchSolveReadCertification.test.ts` 的 miss 一次 worker / txn
     不变 / envelope absent / strict reader 抛 `SKETCH_SOLVE_NOT_CERTIFIED`；
  2. 新增多会话测试：写者 + 两个只读会话对同一草图连续 `getSketchAsync`，零 EditTxn、
     零 envelope、零租约、无跨会话 overlay 泄漏；
  3. read-miss 指标（次数/耗时/丢弃 seed 数）可观测；
  4. owner/ARB 签字的语义声明（“读 miss 不持久化”或批准的 B 方案）。

### 1.8 是否阻塞 Stage 1（本地/LAN）

- **方案 A：不阻塞。** 读 miss 无写、无正确性破坏；只要 Owner 接受“首次读可能重复求解”的
  性能语义，即可作为 Stage 1 政策关闭。
- **方案 B/D：若被设为 Stage 1 性能门槛，则阻塞**，需先完成实现/证据；本文不建议把它作为
  Stage 1 入口条件。
- **注意**：即使 A 被接受，N9 仍需其他 OPEN 项关闭；本项关闭不构成 N9 关闭。

### 1.9 最小代码/测试计划（若采纳 A）

| 项 | 内容 |
|---|---|
| 产品代码 | 无行为变更（可选：把 `readMissSeedsDiscarded`/solve 次数接入现有诊断/指标） |
| 测试 | 新增多会话 read-miss 零写/无泄漏测试；保留既有 `SketchSolveReadCertification.test.ts` 断言 |
| 契约/schema | 无 |
| 回滚 | 删除新增诊断即可；无数据迁移 |

---

## 2. S0B-N9R-02：cross-scope 多源 body

### 2.1 问题

当前 body 的再生写回要求“每 body 恰一个源特征”。当 `queryFeatureSources(body)` 返回
**多于一个源**时，单源不变量已被破坏；系统采取**逐 body warn-and-skip**：不写该 body、
保留最后良好几何，并在控制台留痕。该策略由 `MultiBodyFoundation.test.ts` T4 钉住
（同 scope 双源夹具）。

跨 scope 场景存在不一致：

- **单源跨 scope 且真实缓存无就绪终端**：`assertCrossScopeBodyTerminalsCertified` 在草图
  认证/求值/事务之前以 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` **整体 fail closed**
  （零 solver/零 txn/零写）；真实缓存有 status=0 + 恰 1 BRep 的就绪终端时保守复用。
- **多源跨 scope**：该预检只处理 `sources.length === 1`，0/>1 源直接 `continue`；随后
  `collectRebuildBodyTerminals`/`writeBodyFromCache` 按多源 path **warn-and-skip**。
  因此“单源跨 scope 无缓存=硬失败；多源跨 scope=静默保留旧几何”并存。

### 2.2 当前行为与证据

1. **`writeBodyFromCache`（EDE 热路径/rebuildBody 共用）**：0 源→不写；>1 源→
   `console.warn` 留痕（多源/单源不变量被破坏），返回 false（不写）；1 源→检查 status/
   缓存/恰 1 条 BRep。
2. **`collectRebuildBodyTerminals`（冷重建 phase A→B）**：0 源跳过；>1 源
   `console.warn` 留痕（rebuildAll 多源跳过）；不产生 body 终端。
3. **`MultiBodyFoundation.test.ts` T4**：同 scope 双源 body，`writeBody` 跳过，body 保留
   单源旧几何（体积按 fa 形态），断言 warn 含 body 跳过/多源语义。这是
   **同 scope** 的策略钉，不是跨 scope 专项测试。
4. **`assertCrossScopeBodyTerminalsCertified`**：仅对单源跨 scope 做 ready-cache 复用/
   hard fail。该函数只把单源跨 scope 纳入预检；0/>1 源、D7 overridden、持久失败 status≠0
   维持既有语义，不属于该预检职责。跨 scope 多源 body 当前按 T4 的逐 body 留痕跳过处理，
   改成整 scope 中止被视为 owner/ARB 政策变更，且 EDE 热路径不得抛错。
5. **`N9CachePublication.test.ts`**：跨 scope **单源** ready cache 重用（body 改写成另一
   形状、source 缓存不被本 scope 改写）；缺失/非 1 BRep → `CrossScopeSourceUncertifiedError`，
   零 solver/零 txn/零写。**没有跨 scope 多源用例。**
6. **本地/LAN 影响（单写多读）**：多源 body 不是正常产品入口可产生的状态，但可来自旧文档、
   导入/病理数据或缺陷。当前行为对读者呈现**旧几何且无客户端故障信号**；跨 scope 时该
   body 可能属于另一个 Part Studio，更难被当前工作区发现。单写者不消除该状态——它是文档
   内容，不是并发写造成的。

### 2.3 选项

| 方案 | 内容 | 优点 | 缺点/风险 |
|---|---|---|---|
| A | 全部多源 body 维持逐 body warn-and-skip（含跨 scope） | 与 T4 一致；EDE 热路径不抛错；单 body 隔离、不整库失败 | 静默保留旧几何；无客户端故障可见；跨 scope 与单源 hard fail 不一致 |
| **B（推荐方向）** | **冷重建**对跨 scope 多源 body 以 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` fail closed；EDE/热路径仍 warn-and-skip 且不抛错；补结构化诊断 | 消除跨 scope 多源“静默旧几何”；与单源跨 scope 的“未认证不消费”一致；热路径仍安全 | 文档在该状态下不可冷重建，直到修复；需要新测试；如果 owner 认为纯病理态可忽略，则成本不必要 |
| C | EDE 热路径也整 scope 抛错 | 最强一致性 | EDE 回调抛错会破坏 save/级联；T4 钉住 skip；**拒绝** |
| D | fault/quarantine：标记 body 多源 fault、暂停再生、在 `getBodies`/树读面暴露 fault，阻止需要权威几何的写 | 无静默陈旧；可修复/可解释；不改 EDE 不抛错原则 | 需要 body fault 语义/读面字段/可能的 schema 或 DTO 变更；Stage 1 工作量较大 |

### 2.4 推荐（D27 已批方向；ARB 确认 open）

**B + 结构化诊断（最小）**：

- **冷重建**（`rebuildAll` 预检）对“`sources.length > 1` 且至少一个源不在本 scope 行集”
  的 body，在草图认证/求值/事务之前抛 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED`（或为多源
  追加同族稳定子码，但不应改已有单源码的含义）；零 solver/零 txn/零写。
- **EDE 热路径**保持 `writeBodyFromCache` 的逐 body warn-and-skip（不抛错）；错误只作为
  诊断/审计，不把 save 变成失败。
- **同 scope 多源**维持 T4 行为不变；不把 T4 的钉改成整 scope 中止。
- 若 Owner 认为多源 body 纯属不可达病理态并接受现状，则 **A 也可关闭政策**，但必须书面
  接受“保留旧几何、无客户端故障信号”的语义；本文仍把 B 列为推荐，因为它与现有跨 scope
  单源 hard fail 的一致性更好。

**不推荐 C。** D 可作为 Stage 2 的 fault/repair 方向，不建议在 Stage 1 引入新 schema/DTO。

### 2.5 失败判据

- 跨 scope 多源 body 被当作已认证终端写回/发布（把旧几何或近似输出冒充 post-op 终端）；
- 冷重建在多源跨 scope 状态下静默成功且 body 保留旧几何、无诊断/无失败；
- EDE 热路径因多源 body 抛错导致 save 失败/半写；
- 同 scope T4 行为被无意改变（除非 owner 明确批准）；
- 多源 body 的 warn 只存在于控制台且无法被验收/诊断读取。

### 2.6 回滚

- B 是稳定码/预检增强：回滚为 A（恢复 warn-and-skip）只需删除该预检分支；无 schema/
  数据迁移；已保留的旧 body 几何不删除。
- 不删除多源 body 或源边；不执行“自动修复”；修复必须另立 fault/repair 决策。
- 不把 fail-closed 改成静默写回。

### 2.7 Owner 与关闭证据

- **Owner/ARB**：Owner/ARB 选择 A 或 B；ARB 确认 EDE 不抛错/单源不变量边界；data/repair
  owner 确认病理态来源与修复路径。
- **关闭证据**：
  1. 新增跨 scope 多源 fixture：冷重建在认证/求值/事务前拒绝，稳定
     `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED`，零 solver/零 txn/零写；
  2. 同 scope 多源 T4 保持绿（warn+skip、旧几何保留）；
  3. EDE 热路径多源 body 仍不抛错、不写、留痕；
  4. 单源跨 scope 的 ready-cache 复用/未就绪 hard fail 既有测试保持绿；
  5. 诊断/验收可读取多源 skip/fail 记录；
  6. owner/ARB 签字（A 或 B）。

### 2.8 是否阻塞 Stage 1（本地/LAN）

- **B：不构成单写多读的即时功能阻塞**，但它是 N9 政策关闭前的一个小实现/测试项；
  如果 Owner 要求“任何 scope 都不得静默保留未认证几何”，B 是关闭前必须项。
- **A：不阻塞功能**，但 N9 政策关闭需要 Owner 书面接受“多源 body 保留旧几何且无客户端
  故障信号”；否则本项保持 OPEN。
- 无论 A/B，多源 body 的修复/隔离（D）不应被当作 Stage 1 入口条件；它是后续 fault/repair
  能力。

### 2.9 最小代码/测试计划（若采纳 B）

| 项 | 内容 |
|---|---|
| 产品代码 | 仅 `assertCrossScopeBodyTerminalsCertified`：对 `sources.length > 1` 且存在跨 scope 源 → 抛 `CrossScopeSourceUncertifiedError`（或在同族下追加多源子码）；不改 EDE `writeBodyFromCache` |
| 测试 | `N9CachePublication.test.ts` 增加“跨 scope 多源 + 无 ready cache → hard fail 零写”；保留 T4/T5/T5b；增加“EDE 热路径多源不抛错”回归 |
| 契约/schema | 无 shared/schema 变更；稳定码已存在 |
| 回滚 | 删除预检分支即回到 A；无数据迁移 |

---

## 3. S0B-N9R-03：group 单成员 apply 内 txn 交错

### 3.1 问题

`applyOpGroup` 在 `beginMultiTxnOperation` 之前做组累计预检，并在**每个成员 apply 之前**
和**组尾**检查外部 apply 窗口、changeset 身份与成员提交后的 txn 连续性。检查粒度是
**成员边界**，不是单个成员内部：

- 成员 1 提交后、成员 2 开始前的窗口：已被测试证明可检（外部提交推进 txn / changeset
  身份变化 → `SKETCH_SOLVE_PRECERT_STALE` 零写，整组回滚）。
- 单个成员自己的 apply 内：若外部事务在成员内提交，或外部 neutral 窗口在成员内打开，
  当前无法在成员内部完整观测/归因；只能依赖下一次边界检查、组尾检查或成员自身的 save
  guard。设计文档明确此残余“仅部分可检”。

### 3.2 当前行为与证据

1. **成员边界检查**：`FeatureService.applyOpGroupLocked` 在每个成员前调用
   `externalApplyWindowError()` 与 `precertStaleError({...groupWindowEpoch, txnId:
   expectedGroupTxnId}, "group:member:N", expectedGroupTxnId !== undefined)`；成员成功后
   记录 `expectedGroupTxnId = capturePrecertEpoch().txnId`；组尾再做一次窗口 + stale 检查。
2. **边界测试已钉住**：`N9GroupCumulativePreflight.test.ts` 的“成员 1 提交后、成员 2 前
   窗口内另一提交推进 txn”与“成员窗口内 changeset 身份变化”均得到
   `SKETCH_SOLVE_PRECERT_STALE`，组回滚、txn 不变、探针元素不存在、零写入。
3. **成员内窗口的归因缺口**：若 neutral 外部 apply 窗口在成员内已被安装，成员 save 时
   `FeatureEngine.enterFeaturePlanGuard` 发现已有活动 guard，抛
   `FEATURE_PLAN_CALLBACK_VIOLATION`（内部 plan 码），而不是稳定
   `SKETCH_SOLVE_PRECERT_STALE`。行为是 fail closed（save 不执行、组回滚），但错误归因
   不是窗口稳定码；私有设计文档把该现象描述为：成员内打开的窗口要到 save 时由嵌套
   guard 以 plan 错误放弃，而不是归因为稳定窗口码。
4. **成员内 txn 推进**：若外部提交发生在成员自己的 apply 内，且落在该成员最后一次 save
   之后、`expectedGroupTxnId` 捕获之前，边界检查可能把它当作“本成员的合法提交”而吸收；
   若发生在两次边界之间，下一次边界检查会看到。现有测试**只证明边界窗口**，没有证明
   成员内交错不会发生。私有设计文档把该现象描述为：成员内推进的 txn 只在下一边界被
   观察到。
5. **本地/LAN 影响（Phase 1 单写多读）**：
   - 单写者排除“第二个用户写者”，但**同一进程**的 pull/push/import、autosave、direct-edit
     和 native/in-process finish 路径仍可能与 group 的 await 窗口交错；单写者不等于单操作。
   - 若外部 changeset apply/提交在成员内进入组事务，组回滚可能连带回退该外部变更（pull
     可重下，但不是零成本）；若窗口在成员内打开，用户看到的是 plan 码而非窗口码，归因
     不准确。
   - 没有证据表明正常单写路径会触发；这是**残余风险/可观测性**问题，不是已证实的日常
     失败。

### 3.3 选项

| 方案 | 内容 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐方向）** | 本地/LAN 单写者接受成员边界 + 组尾检查为 Stage 1 政策；明确“成员内交错仅部分可检”，不宣称完全独占 | 无新代码；现有边界测试覆盖主要窗口；单写者降低概率 | 成员内窗口/ txn 推进仍可能只在下一边界或 save 时才暴露；错误归因可能是内部 plan 码；若外部变更被组回滚，恢复语义需说明 |
| B | 成员 save 前再做窗口/epoch 检查；把嵌套 guard 的 `FEATURE_PLAN_CALLBACK_VIOLATION` 在外部窗口存在时映射为 `SKETCH_SOLVE_PRECERT_STALE`；必要时对成员内 txn 推进做更细采样 | 关闭归因缺口；边界更靠近成员内部；不改组语义 | 仍不能覆盖 native save 调用内部的交错；多路径 save guard 需统一；增加每成员检查成本/复杂度 |
| C | 全文档写互斥：group、pull、push、import、direct-edit、autosave 共享同一写锁/写者令牌 | 结构性消除交错；最强 | 需要跨所有写入口的统一锁/租约；可能改变 pull/push 并发与 UX；超出本地/LAN Stage 1 最小范围；应留到多写者/Stage 2 |
| D | 延迟到多写者架构再解决 | 不增加当前复杂度 | N9 OPEN 仍在；不能声称已关闭；对单写者不是致命，但不满足“诚实关闭” |

### 3.4 推荐（D27 已批方向；ARB 确认 open）

**A：在 D26 本地/LAN Phase 1 单写者口径下，接受“成员边界 + 组尾”检查为 Stage 1 政策。**
明确写入 Stage 1 语义：

- group 的独占性保证是**成员边界级**，不是单成员内部级；
- 成员内窗口打开时，save guard 会 fail closed（可能以内部
  `FEATURE_PLAN_CALLBACK_VIOLATION` 呈现）；成员内 txn 推进最迟在下一边界/组尾暴露；
- 若 owner/ARB 不接受“部分可检/归因不精确”，则在 N9 关闭前采用 **B**（最小增强），
  而不是 C；C 留到多写者/Stage 2。
- **不宣称** group 在任何交错下都完全独占；不把现有边界测试当作成员内证据。

### 3.5 失败判据

- group 在外部 changeset apply/提交已进入组事务的情况下返回成功，且没有任何检测/回滚；
- 成员内窗口打开导致成员 save 实际执行（半写）或组成功提交；
- 成员内 txn 推进后组仍成功，且 `expectedGroupTxnId` 把它当作本成员合法提交而无任何
  诊断/审计；
- 错误被静默吞掉（no-op/假成功），或只留控制台 warn 而不可验收；
- 宣称“group 完全独占”但没有成员内证据。

### 3.6 回滚

- A 无代码回滚；只需在文档/入口声明中撤回“完全独占”措辞（如有）。
- B 以独立检查/映射实现：关闭即恢复到 A；不改 schema/数据；已回滚的组按既有
  `reverseTxns(1)` 语义处理。
- C 若未来实现：关闭共享锁/写者令牌即回到当前语义；不删除既有事务/组事实。

### 3.7 Owner 与关闭证据

- **Owner/ARB**：Owner 决定是否接受边界级独占；ARB 确认 group/undo/pull 语义；
  backend/editor owner 确认 save guard 路径。
- **关闭证据**：
  1. 既有边界测试保持绿（成员间 txn/changeset → `SKETCH_SOLVE_PRECERT_STALE` 零写）；
  2. 若选 A：书面 Stage 1 语义声明 + 失败归因说明（内部 plan 码/窗口码）；
  3. 若选 B：新增成员内注入测试（窗口在成员内打开、txn 在成员内推进）→ 稳定窗口码/
     零写/组回滚；并证明不误伤成员自身合法提交；
  4. 不把 `FEATURE_PLAN_CALLBACK_VIOLATION` 当作窗口稳定码对外宣称（除非 B 显式映射）。

### 3.8 是否阻塞 Stage 1（本地/LAN）

- **A：不阻塞单写多读功能**（单写者已消除跨用户写者；残余是进程内交错与归因）；
  但 N9 政策关闭需要 Owner 明确接受“部分可检”语义。
- **若 Owner 要求成员内完全可检/稳定归因：B 是关闭前的小实现项；C 是 Stage 2/多写者项。**
- 不把 A 作为“N9 已关闭”的充分条件。

### 3.9 最小代码/测试计划（若采纳 B）

| 项 | 内容 |
|---|---|
| 产品代码 | 在成员 apply 的 save 前统一检查 `externalApplyWindowError`/`precertStaleError`；在 `withSavePlanGuard`/相关 save 包装捕获嵌套 guard 的 plan 码，若外部窗口存在则映射为 `SKETCH_SOLVE_PRECERT_STALE`；不改组回滚语义 |
| 测试 | `N9GroupCumulativePreflight.test.ts` 增加成员内窗口/成员内 txn 注入；断言稳定码、零写/回滚；保留成员间既有测试 |
| 契约/schema | 无 shared/schema 变更；稳定码已存在 |
| 回滚 | 关闭新增检查/映射即回到 A |

---

## 4. S0B-N9R-04：pull/import 读路径瞬态一致性

### 4.1 问题

pull/push/import 的 native apply 期间会安装 neutral EDE 守卫，阻止 EDE 求值并跳过特征/
body 回调；窗口结束后统一失效派生缓存。但**读 RPC 本身不排队、不拒绝**：

- `getTree`/`getBodies`/同步 `getSketch` 等读面可以在 native apply 运行期间读取库；
- `getSketchAsync` 在 read miss 时可以进行一次 worker solve（事务外）并组装 DTO；
- `ensureWarm` 的冷重建在窗口内被**defer**（返回，不重建）；
- strict reader 只在 overlay/envelope miss 时 fail closed（`SKETCH_SOLVE_NOT_CERTIFIED`）；
- 因此 warm read 可以观察 **pre-apply 或 mid-apply** 的库/派生状态；系统**不承诺**读的
  快照一致性。

### 4.2 当前行为与证据

1. **neutral 窗口只约束写/EDE，不约束读。**
   `AppFunctionIpcHandler.pullChanges/pushChanges` 用 `withFeaturePlanGuardAsync(...,
   createNeutralFeatureGuard(...))` 包住 native apply；代码注释说明读路径不受该窗口拒绝
   影响（读不被拒绝，但不承诺一致性）。`N9ExternalApplyExclusivity.test.ts` 头注把读路径
   本身（认证不持久化，读可能看到窗口内的瞬时态）列为**不覆盖、需 owner/ARB 政策**。
2. **warm 冷重建 defer。**
   `FeatureService.ensureWarm` 在 `externalApplyWindowFor(db)` 非空时记录
   `svc.ensureWarm.externalApplyDeferred` 并直接返回；不建重建事务。窗口结束后下一次
   读写再按持久状态重建。
3. **strict reader 只在 miss 时 fail closed。**
   `SketchProjection.readResolvedSketch` 在 overlay/envelope miss 时抛
   `SKETCH_SOLVE_NOT_CERTIFIED`（missing/in-txn），绝不回退 params；命中时返回认证几何。
   同步 `getSketch` 未认证 miss 报 `SKETCH_SOLVE_NOT_PREPARED` 失败态；`getSketchAsync`
   miss 可求解并返回请求 overlay。
4. **窗口结束后缓存失效。**
   pull/push 成功后 `invalidateFeatureCachesAfterExternalChange` 清 FeatureOutputCache/
   草图投影快照；下一次读/写按新 changeset 重新认证。也就是说，瞬态窗口是**有限时长**的，
   不是永久旧值。
5. **本地/LAN 影响（单写多读）**：
   - 多个只读会话在写者 pull/import 期间读同一文档，可能看到 pre-apply 的树/体/草图，
     或同一 UI 刷新中不同 RPC 跨窗口的混合视图；
   - strict sketch 读者可能得到 `SKETCH_SOLVE_NOT_CERTIFIED`/`SKETCH_SOLVE_NOT_PREPARED`
     的失败态（fail closed，不是旧值回退）；
   - 没有数据损坏/静默写；是不一致视图与 UX 重试问题。单写者不能消除读者的瞬态观察。

### 4.3 选项

| 方案 | 内容 | 优点 | 缺点/风险 |
|---|---|---|---|
| **A（推荐方向）** | 接受窗口内读非快照一致；读不阻塞；strict reader 仅在 miss 时 fail closed；UI 显示“文档更新中/重试”，窗口结束后缓存失效保证收敛 | 无读锁/无死锁；不改变读可用性；与现有零写/只读初始化一致 | 读者可见 pre/mid 状态；不同 RPC 可能混合；需要在 UI/文档明确不承诺快照 |
| B | 窗口内拒绝读（稳定“文档变化中，重试”码） | 读者不会看到混合视图 | 读在 pull 期间不可用；需覆盖所有读 RPC；UX 差；与“读路径不写”无冲突但可能误伤只读会话 |
| C | 读屏障：等待窗口结束再有界超时后读 | 读一致；无需客户端重试逻辑 | 增加延迟；若 apply 等待读/锁，可能死锁；需要读侧并发控制 |
| D | 读响应携带 apply epoch/版本；客户端在 epoch 变化时重试/刷新 | 非阻塞且可检测混合；对多读者友好 | 需要读 DTO/契约（可能 shared/RPC）或内部字段；客户端改动；Stage 1 工作量 |

### 4.4 推荐（D27 已批方向；ARB 确认 open）

**A：本地/LAN Stage 1 接受“pull/import 窗口内读非快照一致”的语义。** 明确：

- 读 RPC 不被 apply 窗口阻塞/拒绝；warm read 可观察 pre/mid-apply；
- `ensureWarm` 冷重建 defer；窗口结束后派生缓存失效，读最终收敛；
- strict sketch reader 在 overlay/envelope miss 时 fail closed，绝不回退 params；
- UI/文档不得宣称“pull 期间读一致”或“读已回滚”；
- 若 Owner 要求读一致性，优先 **D（apply epoch + 客户端重试）**，其次 C（读屏障）；
  B（拒绝读）最不推荐，因为它把一致性成本转成可用性损失。

### 4.5 失败判据

- 读 RPC 在窗口内返回“已提交/一致”的语义而没有 epoch/版本标识，或文档/UI 宣称快照一致；
- 读在窗口内阻塞 writer/pull 导致死锁，或无界等待；
- strict reader 在 miss 时回退 params/旧投影，或返回未认证几何；
- 窗口结束后派生缓存未失效，读者持续看到旧几何；
- 读路径因窗口处理产生 EditTxn/写/租约/推送。

### 4.6 回滚

- A 无代码回滚；只需撤回“快照一致”措辞。
- B/C/D 若未来实现：以 flag/契约版本关闭；D 的字段/additive RPC 需按 shared 版本配对
  回退；不删除已失效缓存/不迁移数据。
- 不把读屏障变成永久锁；窗口结束必须释放。

### 4.7 Owner 与关闭证据

- **Owner/ARB**：Owner 决定 Stage 1 是否接受瞬态读；ARB 确认不违反“读不隐式写/不隐式
  rebuild”与 strict reader 不变量；backend/UI owner 提供重试/刷新语义。
- **关闭证据**：
  1. 模拟 neutral 窗口下的读测试（树/体/草图）：读零写、无死锁、strict reader 在 miss
     时稳定 fail closed；
  2. 窗口结束后缓存失效/下一次读收敛的验证；
  3. 若选 D：apply epoch/重试语义测试；若选 C：有界等待/无死锁测试；
  4. Stage 1 语义声明：pull/import 期间不承诺快照一致，UI 有“更新中/重试”提示。

### 4.8 是否阻塞 Stage 1（本地/LAN）

- **A：不阻塞功能**（无数据损坏；读可用性保留），但 N9 政策关闭需要 Owner 明确接受
  “非快照一致”的语义并在 UI/文档体现。
- **若 Owner 要求读一致性：D 或 C 成为关闭前实现项；B 不建议。**
- 多读者下的瞬态视图本身不构成 Stage 1 阻塞；但“静默宣称一致”会构成验收失败。

### 4.9 最小代码/测试计划（若采纳 A）

| 项 | 内容 |
|---|---|
| 产品代码 | 无读路径写/锁变更；可选：在 UI 对 `SKETCH_SOLVE_NOT_CERTIFIED`/失败态显示重试提示 |
| 测试 | 新增 neutral 窗口内 `getTree`/`getBodies`/`getSketch(Async)` 测试：零 EditTxn/零写/无死锁；strict reader miss 抛稳定码；窗口结束收敛 |
| 契约/schema | 无；若选 D 才需 additive epoch/契约评审 |
| 回滚 | 无数据迁移；删除提示/字段即可 |

---

## 5. 决策矩阵（compact）

| ID | 残余 | 当前行为（稳定码） | D27 推荐（Owner 已批；ARB open） | 本地/LAN Stage 1 影响 | 主 owner |
|---|---|---|---|---|---|
| S0B-N9R-01 | read-miss 持久化 | seeds 丢弃、零写；`readMissSeedsDiscarded`；strict reader `SKETCH_SOLVE_NOT_CERTIFIED` | A：保持零写，补指标/多会话证据 | 不阻塞（若接受首次读重复求解）；B/D 才可能阻塞 | Owner + ARB |
| S0B-N9R-02 | cross-scope 多源 body | 逐 body warn-and-skip；跨 scope 单源无缓存 `FEATURE_CROSS_SCOPE_SOURCE_UNCERTIFIED` | B：冷重建对跨 scope 多源 hard fail；EDE 仍 skip；A 为可接受备选 | 不构成即时功能阻塞；N9 关闭需 A 书面接受或 B 小实现 | Owner + ARB |
| S0B-N9R-03 | group 单成员 txn 交错 | 成员边界/组尾检查；成员内窗口可能报 `FEATURE_PLAN_CALLBACK_VIOLATION`；成员内 txn 推进延迟暴露 | A：单写者接受边界级独占，不宣称完全独占；B 为可选增强 | 不阻塞单写；若要求完全可检则 B 阻塞关闭 | Owner + ARB |
| S0B-N9R-04 | pull/import 读瞬态 | 读不排队/不拒绝；`ensureWarm` defer；strict reader miss fail closed | A：接受非快照一致；D 为未来 epoch 方案 | 不阻塞功能；若要求快照一致则 D/C 阻塞 | Owner + ARB |

**矩阵外的事实**：四项都**不能单独关闭 N9**；N9 OPEN 还有“其他 native/in-process finish
路径”等未在本包范围。Stage 1 仍需 D26 本地/LAN 的会话隔离/ACL/单写租约/审计/checkpoint/
备份恢复等，以及本登记册其他决策。

---

## 6. 最小代码/测试计划汇总（D27 A/B 实现状态）

| ID | 推荐 | 最小代码面 | 最小测试面 | 契约/schema | 回滚 |
|---|---|---|---|---|---|
| 01 | A 零写 | 无行为变更（可选指标） | 多会话 read-miss 零写/无泄漏；保留既有 strict reader 测试 | 无 | 删除指标 |
| 02 | B 冷重建 fail closed | `assertCrossScopeBodyTerminalsCertified` 增加跨 scope 多源分支；EDE 不动 | 跨 scope 多源 hard fail 零写；T4 同 scope 保持；EDE 多源不抛错 | 无（稳定码已有） | 删除分支回 A |
| 03 | A 边界级 | 无 | 保留边界测试；补“成员内交错仅在下一边界/save 暴露”的诚实测试（证明现状，不声称修复） | 无 | 无 |
| 04 | A 非快照一致 | 无读路径写/锁变更（可选 UI 重试提示） | neutral 窗口内读零写/无死锁；strict reader miss 稳定码；窗口后收敛 | 无 | 删除提示 |

> N9-01（A）与 N9-02（B）已按 D27 实现并验证；N9-03/04 保持 A，行为由负例钉住。
> 若未来改为 03-B 或 04-D，应先补 AIRR/ADR 级边界与测试，再进入实现；不得把
> docs-only 决策写成已实现。

---

## 7. 发现的矛盾/歧义与证据缺口（供 Owner 裁决）

1. **登记册 Stage 1 入口文本与 D26 环境口径不一致。**
   `STAGE-0-DECISION-REGISTER-2026-12.md` §5 仍保留 2026-12-01 的严格入口文字（要求生产
   OAuth/真实 Hub/lease 等“全部关闭”），而 D26（2026-12-02）明确 Stage 1 = 本地/LAN，
   生产云/OAuth 等转未来发布里程碑。本文按 D26 起草；建议 Owner 在入口判定时明确以 D26
   为准，避免两套口径并存。
2. **跨 scope 单源“hard fail”是已批准政策还是实现默认，证据不一致。**
   公开包/ADR 写成“已改为显式 fail-closed”，但私有 Stage 0b 设计文档把“degrade 到保留
   旧几何 vs hard fail”列为仍待 owner/ARB 的政策选择，并注明当前只是 fail-closed。
   本文把跨 scope 单源 hard fail 当作现状行为，不作为已签字政策；Owner 应同时确认该默认。
3. **读路径“不被影响”与“诚实 OPEN”并非同一句话。**
   `saveChanges` 注释说明读路径不受该窗口拒绝影响（指不拒绝读）；
   `N9ExternalApplyExclusivity` 头注说读路径不覆盖、需 owner/ARB 政策（指可看到瞬态）。
   两者不矛盾，但容易被读成“读路径已保证一致”。本文按“读不拒绝、但不承诺快照一致”
   理解；需 Owner 确认。
4. **T4 的“多源 warn-and-skip”只钉了同 scope。**
   `MultiBodyFoundation.test.ts` T4 是同 scope 双源；跨 scope 多源没有专测。公开包中
   “cross-scope 多源 body 仍 warn-and-skip”是行为推定（由代码 path 推出），不是专项测试
   证据。若 Owner 选 A，应补一个跨 scope 多源测试来钉住现状；若选 B，则该测试变成 hard
   fail 测试。
5. **ADR-G2-10 的“seed 交回写事务持久化”不覆盖读路径。**
   ADR 的不变量只列写/预览/rebuild/warm；读面 `certifySketchSolvesForRead` 故意丢弃
   seeds。两者不冲突，但读 miss 的持久化 policy 没有在 ADR 中定稿，本文的 01 决策即为
   补这个空位。
6. **N9 OPEN 列表比本包四项更宽。**
   ADR-G2-10/设计文档的 OPEN 还包含“其他 native/in-process finish 路径”；本包不覆盖。
   若 Owner 以“本包关闭”推断“N9 关闭”，会漏项。

---

## 8. Owner 裁决状态（D27）与 ARB 确认

> D27（2026-12-02）已批准四项推荐方向（勾选项）。以下 ARB 确认仍缺；缺任一，
> 本包不构成 N9 残余政策关闭，也不构成 Stage 1 入口。本文不能替代 ARB 签字；
> “Owner 已批准方向”不等于“N9 已关闭”。

- [x] **S0B-N9R-01**（D27 2026-12-02 批准 A）：read-miss 保持零写；接受“首次读
      可能重复求解”的 Stage 1 性能语义；已补指标 `readMissSeedsDiscarded`。
- [x] **S0B-N9R-02**（D27 2026-12-02 批准 B）：跨 scope 多源 body 冷重建
      fail-closed；跨 scope 单源 hard fail 保持正式政策；EDE 热路径 no-throw。
- [x] **S0B-N9R-03**（D27 2026-12-02 接受 A）：group 单成员内 txn 交错接受
      “边界级 + 组尾”最优努力；不宣称完全独占；B/C 留后续。
- [x] **S0B-N9R-04**（D27 2026-12-02 接受 A）：pull/import 窗口内读接受“非快照
      一致”；不阻塞读；strict readers 仅在 miss 时 fail closed。
- [x] **元决策**（D27 2026-12-02）：四项作为 D26 本地/LAN Stage 1 入口的已知残余，
      已在决策册/证据中显式登记；不得静默跳过。
- [ ] **ARB 确认**：四项推荐不破坏 ADR-G2-10 的 strict reader/无 params 回退、EDE 不抛错、
      group 一次 undo、pull/import 窗口零 EDE 求值等不变量；N9 整体关闭仍 OPEN。

**附加确认（非签字但必需）**：不把本文写成“N9 已关闭”/“Stage 1 已进入”/“schema 已冻结”；
不发布、不云部署、不 on-prem/default。

---

## 9. 不宣称

- 本文是 **决策输入**，不是 ARB 签字、不是 ADR、不是冻结、不是 Stage 1 入口判定
  或发布授权；D27 批准的是四项推荐方向，不是 N9 关闭；
- 不宣称 read-miss/cross-scope 多源/group 单成员交错/读瞬态任一项作为 N9 整体
  已关闭；ARB 对不变量的确认仍 OPEN；
- 不宣称 N9 已关闭、Stage 1 已启动、schema/port/ABI 已冻结、生产 Hub/OAuth/lease 已
  通过；
- 不改变 G0/G1/G2/G3；Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**；
- 不包含私有仓源码/绝对路径/密钥/native 构建证据；所有私有证据仅脱敏引用。
