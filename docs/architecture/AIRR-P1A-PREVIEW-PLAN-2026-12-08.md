# AIRR — P1-A Preview / Commit 共享 Plan 与失败 Receipt（S2-05）

- 标题：P1-A preview=commit 同一 validate→plan、plan digest、零副作用、失败 receipt
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-05；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-1`、`F-15-01`、`UI-02`、`UI-06`、`F-2/F-3/F-5` 相关预览
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（preview plan/receipt/RPC/schema）**。ADR-MAP-08（Owner
  2026-12-05 批准）已冻结 preview=commit plan/digest 方向；ADR-MAP-09 约束命令/
  undo；本 AIRR 只评审 **P1-A preview/commit 产品化就绪性**。新增 preview plan/
  receipt/诊断字段/RPC 需实现级 ADR/schema 附录。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的预览/OK/Cancel/失败验收必须包含 Onshape live
> 证据；FreeCAD 的 PreviewShape/AddSubShape/TaskPreviewParameters/同步 recompute
> 只作实现参考，不是规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的特征/草图/树 UI 需要可靠的预览与提交；当前产品面：

- preview 复制校验逻辑，未与 commit 共享同一 validate→plan；
- warm preview 是 shadow；冷缓存 preview 可能 `ensureWarm` 写几何（D20 已部分修复
  为 fail-closed）；
- commit 可在插入后求值失败时返回 `ok:true` 且 feature status=1、保留旧 body；
- 无 output/body receipt、warnings 数组、结构化诊断、计划 digest；
- 预览与提交的参数/身份/cache 可能不一致；stale cache 可能返回旧几何；
- `feature-executor.ts` 参考模型已定义“preview 与 commit 构建同一不可变 plan/
  plan digest；preview 零写；stale expected digest 拒绝；fault/partial 不可作为
  valid output”，但仅是参考契约，未产品化。

**目标**：把 preview/commit 统一为 **同一 validate→plan**：

1. 共享 plan 构建/校验；返回 canonical `planDigest`；
2. preview 零副作用（不写设计/几何/cache/ID/OpLog/undo/push）；
3. commit 携带 expected plan digest；stale/不同 plan 在**执行前**拒绝、零写；
4. preview/commit 返回一致的 outputs/affected/warnings/receipt；
5. 失败返回结构化错误/receipt；已保存特征 rebuild 失败持久 fault（S2-04），
   不用 `ok:true + status=1` 掩盖；
6. 冷缓存 preview fail-closed；不隐式 warm/写几何；
7. 一组操作=一次 undo（S2-06 实现）。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| V1 | preview 与 commit 调用同一 validate→plan；返回同一 `planDigest`（同 params/refs/config/kernel/solver） | E0/E1/E2 |
| V2 | preview 零副作用：无设计写、无几何写、无 cache 持久写、无 ID 分配、无 OpLog/undo/push | E0/E1/E2/E5 |
| V3 | commit 携带 expected plan digest；stale/不同 plan 在执行前拒绝、零写 | E0/E1/E2/E5 |
| V4 | preview/commit 返回一致的 outputs/affected/warnings/receipt（有差异必须显式） | E0/E1/E2 |
| V5 | 失败 receipt：错误码/原因/affected/诊断；已保存特征 rebuild 失败持久 fault；禁止 ok+status=1 | E0/E1/E2/E5 |
| V6 | 冷缓存 preview fail-closed；不 ensureWarm/写几何；不返回 stale 结果 | E0/E1/E2 |
| V7 | pin/缓存键：paramsHash/paramsVersion/config/kernel/solver/revision；跨 scope/config 失败关闭 | E0/E1 |
| V8 | 一次 preview/commit 的用户动作=一次 undo（S2-06）；push/autosave 边界显式 | E0/E2/E5 |
| V9 | Onshape 1:1 预览：新体灰/透明、选中面/边橙色、Show final/previous、失败/取消 | E3 |
| V10 | 200/1000 特征 preview/commit 的延迟/内存/取消；不阻塞事件循环 | E6（数值待批） |

**S2-05 边界**：本 AIRR 覆盖 preview/commit plan/digest/零写/receipt；undo 组由
S2-06 实现；suppression/fault 状态由 S2-04 实现；本 AIRR 复用其契约，不重复实现。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 预览外观 | 新体/修改体的灰/透明/橙色面域/边高亮；不同特征（Extrude/Fillet/Hole/Loft）的预览差异 |
| Show final/previous | 切换当前特征/前一特征/最终结果；透明度/可见性；编辑回滚到创建状态 |
| 失败 | 非法参数/无法求解/布尔失败/上游失败时的提示/红显/保留/重试/取消 |
| OK/Cancel | 确认/取消的事务边界；取消后模型/树/选择/undo 状态 |
| 选择/拾取 | 预览期间的选择过滤、拾取反馈、HITL 确认 |
| 性能 | 预览延迟/大模型/取消（可采集时） |

> FreeCAD 的 `PreviewShape`/`AddSubShape`/`TaskPreviewParameters`/同步 recompute
> 只作**实现参考**；其预览颜色/默认/失败文案不得直接当 Onshape 规范。
> Onshape 的 preview/commit 行为以 live 为准。

### 1.4 非目标

- 不实现 undo 组（S2-06）、suppression/fault 状态（S2-04）；只定义接口依赖。
- 不实现完整 ordered evaluator/ports（S2-01..03）；本 AIRR 复用其 plan/输出。
- 不新增 FeatureType/草图家族/全量 UI；不实现 config/assembly/PDM。
- 不把 EDE 当执行器（D-02 A）；不建第二 plan/校验/预览权威。
- 不批量改写旧数据；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | preview/plan/receipt 契约 | `PreviewResult`、`FeatureOpResult`、`HistoryRow`、ports/refs；无 canonical plan digest | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`modeling/history-contract.ts` | 扩展 additive |
| luban-cad/packages/shared | 参考执行器 | `feature-executor.ts` preview=commit plan digest/零写/fault | `packages/shared/src/modeling/feature-executor.ts` | **仅参考** |
| 私有 modeling-server | FeatureService/preview/commit | `validate/plan`、`previewOp`、`preEvaluateDirty`、commit `ok+status=1` | 仓外私有 | 扩展：共享 plan/digest/receipt |
| 私有 modeling-server | 缓存/失效 | D20 native undo/pull 失效、冷 preview fail-closed | 仓外私有 | 复用/扩展 |
| luban-cad/apps/web | 对话框/预览 | `FeatureDialog`、`previewOp`、专用对话框、`useFeatureSystem` | `apps/web/src/modules/part-studio/` | 扩展：plan digest/receipt/预览状态 |
| luban-cad/packages/viewer | 预览渲染 | 预览形状/透明度/选择反馈 | `packages/viewer/` | 复用；不持有 plan 事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 预览/任务面板参考 | `PreviewShape`、`AddSubShape`、`TaskPreviewParameters` | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| validate/plan | 私有 FeatureService validate/plan | 中-高 | **复用 + 统一** | 已有校验/plan；需 preview/commit 共享同一不可变 plan | 私有/自研 |
| plan digest | `feature-executor` canonical digest 参考 | 中 | **新实现** | 参考模型有 digest 语义；产品需 canonical JSON/hash | MIT/自研 |
| preview 零写 | D20 冷 preview fail-closed | 高（部分） | **复用 + 硬化** | 已 fail-closed；需全路径零副作用断言 | 自研 |
| commit stale digest | 无产品等价 | 低 | **新实现** | 执行前拒绝 stale/不同 plan | 自研 |
| receipt/outputs/warnings | 无产品等价（仅 preview result） | 低-中 | **新实现** | 结构化 receipt/affected/诊断 | 自研 |
| previewOp RPC | 现有 `previewFeatureOp` | 高 | **扩展** | additive plan digest/receipt/warnings | MIT/自研 |
| 预览渲染/对话框 | 现有 FeatureDialog/专用对话框 | 高（旧 UI） | **扩展** | Onshape 1:1 颜色/透明/Show final/previous | MIT |
| 缓存键 | D20/dbKey | 中 | **扩展** | paramsHash/paramsVersion/config/kernel/solver/revision | 自研 |
| 参考实现 | FreeCAD PreviewShape/AddSubShape/TaskPreviewParameters | 中 | **仅参考** | 借预览/任务面板模式；不以同步 recompute/默认/文案为规范 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

**Preview/plan 语义要点**：

- 同一 validate→plan：preview/commit 输入相同（params/refs/config/kernel/solver/
  revision）→同一 canonical plan/digest；不同输入不得复用 digest。
- preview 零副作用：不写设计/几何/cache 持久/ID/OpLog/undo/push；冷缓存 fail-closed，
  不 ensureWarm/写几何。
- commit：expected plan digest 必填/可比；stale/不同 plan 在执行前拒绝、零写；
  失败返回结构化 receipt；已保存特征 rebuild 失败持久 fault（S2-04）。
- receipt：outputs/affected/warnings/errors/planDigest/execution evidence；preview/
  commit 一致；差异显式（例如 preview 不写 ID）。
- 缓存键：paramsHash/paramsVersion/configId/kernelId/version/solverId/version/
  revision；跨 scope/config 失败关闭；不得返回 stale。
- 一组操作=一次 undo（S2-06）；push/autosave 边界显式；冷开一致。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive PreviewPlan/Receipt/planDigest/warnings；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 对话框 preview/commit 传 digest；显示 receipt/warnings/失败；Show final/previous | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览渲染/选择/透明；不持有 plan 事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | 共享 plan/digest/receipt/零写/commit 拒绝 | plan/receipt 字段；schema ADR（若持久） | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧 preview/commit 路径保留；新写入要求新 backend；
  不批量改写。
- **发布**：本 AIRR 不发布；preview/commit 启用需 CCB/release owner + 真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；plan/receipt 是派生/审计；
  几何/cache 是派生；preview 不产生事实。
- **schema/迁移**：preview plan/receipt 不持久或按审计策略持久；不改变设计 schema；
  旧 preview/commit 兼容；未知版本 fail-closed。
- **事务边界**：preview 零写；commit 在 EditTxn 内执行；失败零变更/持久 fault；
  stale digest 在执行前拒绝；ID 分配只在 commit 事务内。
- **缓存/失效**：preview 冷缓存 fail-closed；commit/pull/native undo 失效；
  planDigest/cacheKey 一致；不得返回 stale。
- **权限/租约/审计**：沿用写租约/ACL/限流；receipt/影响对象/错误可审计；日志不含
  几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- preview 延迟/commit 延迟/取消；不阻塞事件循环；大模型/200/1000 特征基线；
  数值/机器/fixture 待 Owner 批准；本 AIRR 不写数字。
- 预览渲染：新体灰/透明、选中面/边橙色、Show final/previous；iTwin 显示；无视觉
  基线变更前先采 Onshape live。
- 缓存：preview 结果不持久；commit 输出按 port/revision 缓存。

---

## 7. 测试证据

- **单元/契约**：同一 plan/digest；不同输入不同 digest；preview 零写；stale digest
  拒绝；receipt/outputs/affected/warnings；错误码。
- **StandaloneDb**：preview/commit 同 plan；冷缓存 fail-closed；commit 失败零写/
  fault；旧 preview 兼容；push/冷开；undo（S2-06）。
- **真栈 e2e**：FeatureDialog preview/OK/Cancel；stale digest 负例；失败 receipt；
  零写负例；worker/native；大模型。
- **Onshape live 1:1**：预览颜色/透明、Show final/previous、失败/取消、选择/HITL、
  OK/Cancel 事务边界；E3。
- **失败注入**：plan 校验失败、stale digest、冷缓存、上游 fault、布尔失败、取消/
  超时、cache 陈旧；零写/fail-closed。
- **known-red/残余**：preview 复制校验、commit ok+status=1、无 receipt/warnings、
  冷 preview 写几何历史（D20 已部分修）。

---

## 8. 回滚与发布

- **回滚方式**：preview/plan flags 恢复 off；旧 preview/commit 路径保留；不删数据。
- **数据迁移回滚**：无设计 schema 变更；receipt/plan 可丢弃；不批量改写。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；产品启用需 CCB/release owner + 真栈 + live 证据。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（见 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（preview plan/receipt/RPC；ADR-MAP-08 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. plan digest 的 canonicalization/hash 算法/版本；与 shared canonical JSON 的关系。
2. preview 是否允许临时缓存（非持久）？冷缓存 fail-closed 的边界。
3. receipt 字段：outputs/affected/warnings/errors/planDigest/执行证据；是否持久/审计。
4. commit stale digest 的 API 形态（expected vs base revision）。
5. preview 与 S2-04 fault/S2-06 undo 的交互；preview 失败是否写诊断。
6. Show final/previous、透明/颜色、取消/OK 的 Onshape 1:1 细节。
7. 性能/取消/大模型；不阻塞事件循环。
8. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 preview=commit plan/digest/零写/receipt 已完成；只请求实现。
- 不宣称 FreeCAD 的 PreviewShape/同步 recompute/默认/文案是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
