# ADR-G2-11：会话级 cursor/Final 规划视图（首切片）

> 状态：**Proposed；Owner 2026-12-01 D25 决策：S3 cursor/Final 采用会话级、
> 内部 API 先行（不落库、不冻结 RPC）。未 ARB 签字，不是发布授权。**
> 日期：2026-12-01
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §3.5、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D25、
> `INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`、
> AIRR gate-only implementation
> 影响面：FeatureService（写/preview/rename/group 门）、getTree 会话视图、
> session 生命周期；不涉及 shared/schema/BIS。
>
> **实现进展（2026-12-01；第一批已提交 `a72bb2e…`/`2d740b5…`，D27 第二批已提交（public `339d7824` / private `f9a097e`））**：首切片已实现——`FeaturePlannerView`
> 纯核 11/11、StandaloneDb 服务 12/12、session cleanup 6/6；cursor 期间
> apply/group/preview/rename/reparameterize 稳定 `FEATURE_VIEW_ROLLED_BACK`
> 且零写/零 txn/零 warm/零缓存；无 cursor 行为不变。RPC/持久化/edit-at-cursor/
> 几何回滚未做。全 suite 286 files/3303 pass/1 expected/24 skip（含 Windows 上
> 跳过的 Linux-only tests 及其余环境条件 skip）、tsc 0 错。

## 1. 问题

产品当前没有 rollback cursor / Final 视图：历史为 append-only 尾部操作，
`getTree` 返回全部特征与合成草图行；写操作直接作用于全图。需要在保持现有
Final 行为不变的前提下，引入会话级规划视图，为后续 paused regeneration/
任意位置编辑打基础。

## 2. 决策（首切片）

- 视图是**会话级内存状态**，按 canonical db key + PartStudio scope + sessionId
  隔离；不持久化、不新增 schema/OpLog/共享 RPC 类型。
- 视图为 tag union：`{kind:"final"}` 或 `{kind:"cursor", featureId}`。
  Final 是“当前历史末端”的哨兵，不是最后一个 feature id；cursor 以 feature
  id 表示，跟随 reorder，不使用 index/orderKey 快照。
- `getTree()` 保持 Final 不变；新增内部 `getTreeForSession(sessionId, {view?})`：
  cursor 时按显示树条目截断到该 feature（含），Final 视图返回全树。
- **cursor 设置期间拒绝所有写与 preview**（稳定 `FEATURE_VIEW_ROLLED_BACK`），
  在 version/lease 之后、graph/warm/shadow/txn 之前拒绝，零写；`applyOpGroup`、
  rename、reparameterize 同样拒绝。无 cursor 时逐字旧行为。
- 视图 set/get/roll-to-end 不取写租约、不建事务、不 warm/rebuild、不碰
  FeatureOutputCache；会话结束时清理。
- 明确边界：这是**树/规划视图**，不是几何回滚。物理 BodySolid 与特征输出
  缓存始终为 Final；`getBodies`/`getSketch` 读面不变，文档必须标注。

## 3. 后续（不在首切片）

- 任意位置编辑/在 cursor 插入/roll-forward 重建、prefix plan/dirty closure/
  body terminal/EDE guard 过滤。
- preview-at-cursor、隐藏 vs ghost 行语义、几何会话级 overlay。
- `setPlannerView` RPC/shared 类型、持久化 Named View、config overlay 集成。
- direct edit/native undo/pull/import 的 cursor 交互（当前绕过 FeatureService，
  首切片不承诺“rolled back 即完全只读”）。

## 4. 备选（拒绝）

- 持久化 cursor/Final：需 schema/BIS/ARB 与迁移，首切片风险过高。
- 以 index/orderKey 作为 cursor：reorder/插入会静默指向不同 feature。
- 在首切片过滤计划/求值：会与全局物理体和缓存冲突，产生跨会话不一致。

## 5. 后果/风险

- 视图只隐藏未来树行，物理几何仍为 Final；UI 不得把它描述为几何回退。
- stale cursor（外部删除/撤销/pull）fail-closed；Final 视图/roll-to-end 是
  逃生口，不自动 clamp。
- RPC 暴露前必须把 cursor 预检前移到 `ensureInitialized` 之前，否则 deny 仍
  可能触发初始化写。
- 草图合成顺序不稳定；首切片 cursor 只允许 feature，不允 sketch/index。
- 不解决 config/BIS 冻结、N8/N9、N7/GPL；不宣称 Stage 1。

## 6. 验收

- 无 cursor：getTree/全写/预览与现有行为逐字一致（回归）。
- cursor：会话树为前缀；Final 视图/roll-to-end 返回全树；写/preview/group/
  rename/reparameterize 全部稳定拒绝且零写、零 txn、零 warm、零缓存变更。
- 会话/scope 隔离；stale cursor fail-closed；视图操作零事务、零缓存变更；
  会话结束清理。
- tsc + 全量 suite；未完成前 S3/cursor OPEN，Stage 1 NO-GO。
