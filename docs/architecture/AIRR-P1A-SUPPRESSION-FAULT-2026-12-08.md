# AIRR — P1-A Suppression 级联 / Fault / Pending（S2-04）

- 标题：P1-A 抑制级联、fault/pending、last-healthy 不可消费、失败诊断（S2-04）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-04；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`FT-06`、`FT-08`、`F-1`、`F-15-01`、`SK-G04/G10`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（状态/schema/RPC）**。ADR-MAP-08（Owner 2026-12-05 批准）已冻结
  suppression/fault/pending/rollback-clipped 5 态方向；`history-contract.ts` 已有
  `HistoryRowSuppressionState`/`HistoryRowFaultState`/`HistoryRowPendingState`；
  本 AIRR 只评审 **P1-A 产品化就绪性**。新增持久字段/RPC/诊断码需实现级 ADR/
  schema 附录。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的抑制/fault/待处理验收必须包含 Onshape live 证据；
> FreeCAD 的 `Suppressed`=BaseFeature 形状、“部分抑制冻结旧几何”只作实现参考，
> 不是规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 特征树需要可诊断、可恢复的状态；当前产品面：

- `Suppressed` 只是 boolean；普通特征传上游缓存；NEW-body/boolean 抑制冻结旧几何，
  不按 Onshape 语义重算下游；
- 无 cascade 原因/状态；无 fault/pending 持久状态；
- `commit` 可在插入后求值失败时返回 `ok:true` 且 feature status=1、保留旧 body；
- 无 output/body receipt、warnings 数组、结构化诊断；
- 树只有 `status != 0` 红显；warning filter 无生产者；无 last-healthy 区分；
- `history-contract.ts` 已定义 5 态优先级 `rollback-clipped > suppressed >
  faulted > pending > active`、`user|cascade` 抑制、fault cause
  `reference|evaluation|writeback|upstream-blocked`、pending dirty rows、last-healthy
  不可消费，但仅是参考契约，未产品化。

**目标**：把抑制/失败/待处理从 boolean/隐藏行为推进为 P1-A 一等状态：

1. **Suppression**：`user` 与 `cascade` 两种 cause；级联到声明消费者；resume 重算
   级联；用户抑制不被 resume 覆盖；
2. **Fault**：reference/evaluation/writeback/upstream-blocked；持久 fault/诊断/
   release blocker；失败零变更；last-healthy 只显示、不可消费；
3. **Pending**：dirty 未执行/等待重建的显式状态与 dirty row 列表；
4. **状态优先级/投影**：5 态优先级；非 active 行不暴露 valid output；树/诊断/筛选
   与 Onshape 1:1；
5. **失败语义**：不再接受“ok:true 但 status=1/旧几何”作为成功；commit 失败零变更/
   持久 fault；warning/error 结构化。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S1 | 用户抑制：行状态 `suppressed`（cause=user）；下游按依赖重算/跳过；树/图标/过滤与 Onshape 1:1 | E0/E1/E2/E3 |
| S2 | 级联抑制：抑制源→声明消费者级联（cause=cascade, causedByRowId）；无声明消费者不误伤 | E0/E1/E2 |
| S3 | 取消抑制/resume：级联恢复，只重算受影响子树；用户抑制不被 resume 覆盖 | E0/E1/E2/E5 |
| S4 | Fault：reference/evaluation/writeback/upstream-blocked 持久 fault.code/cause/failedRevision/diagnostics/releaseBlocked；失败零变更 | E0/E1/E2/E5 |
| S5 | Pending：dirty/重建等待显式 `pending` + sinceRevision/dirtyRowIds；恢复后清除；可审计 | E0/E1/E2/E5 |
| S6 | last-healthy 只作显示；非 active 行不得暴露 valid output；last-healthy 不可作为 current 被下游消费 | E0/E1/E2 |
| S7 | 5 态优先级正确：rollback-clipped > suppressed > faulted > pending > active；内层状态保留 | E0/E1/E2 |
| S8 | 一次抑制/恢复/失败处理=一个 undo；push/冷开/重开后状态/输出一致 | E0/E2/E5 |
| S9 | 树/诊断 UI：抑制/级联/fault/pending/last-healthy 的 Onshape 1:1 文案/颜色/筛选/修复 | E3 |
| S10 | 200/1000 特征 suppression/fault/pending 的 dirty closure/read 基线 | E6（数值待批） |

**S2-04 边界**：本 AIRR 覆盖 suppression/fault/pending 的状态与产品化；preview=
commit 共享 plan 由 S2-05 实现；undo 组由 S2-06 实现；本 AIRR 定义所需接口/依赖，
不重复实现。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 抑制 | 右键/菜单/树 UI；抑制后显示、下游结果、依赖提示；取消抑制/恢复 |
| 级联 | 抑制源对 pattern/mirror/consumer 的影响；级联显示/原因；resume 行为 |
| 失败 | 特征失败/上游失败/写回失败的树状态、图标、错误文案、重试/修复/删除；release 阻断 |
| Pending | 重建等待/暂停/恢复的显示、dirty 指示、编辑/预览限制 |
| last-healthy | 失败后旧几何显示、不可作为 current 的提示；导出/BOM/装配是否消费 |
| Undo/持久化 | 抑制/恢复/失败处理/undo/redo/push/冷开后的状态一致 |

> FreeCAD 的 `Suppressed`=BaseFeature 形状、树删除线、`SuppressedShape` 只作**实现
> 参考**；其“NEW-body/boolean 抑制冻结旧几何/不重算下游”不是 Onshape 规范。
> Onshape 的树状态/级联/失败/恢复以 live 为准。

### 1.4 非目标

- 不实现 preview=commit 共享 plan（S2-05）或 undo 组（S2-06）；只定义接口依赖。
- 不实现配置抑制（config-specific suppression）或 assembly/PDM；后续。
- 不把 EDE 当执行器（D-02 A）；不建第二状态源。
- 不批量改写旧数据；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。
- 不把“status=1 + 旧几何 + ok:true”继续当成功；本 AIRR 目标关闭该行为。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 状态契约 | `HistoryRowSuppressionState`（user/cascade/causedByRowId）、`HistoryRowFaultState`（code/cause/failedRevision/diagnostics/lastHealthy/releaseBlocked）、`HistoryRowPendingState`、5 态优先级 | `packages/shared/src/modeling/history-contract.ts` | 复用语义；RPC 投影扩展 |
| luban-cad/packages/shared | 参考执行器 | `feature-executor.ts` 级联抑制/恢复/fault/partial/last-healthy | `packages/shared/src/modeling/feature-executor.ts` | **仅参考**；不得生产依赖 |
| 私有 modeling-server | 抑制/求值/失败 | `Suppressed` boolean、NEW-body/boolean 冻结、commit ok+status=1、FeatureDrives | 仓外私有 | 扩展：5 态/fault/pending/cascade |
| 私有 modeling-server | 事务/OpLog/CommandJournal | EditTxn、OpLog、C7 操作组 | 仓外私有 | 复用/扩展；一组一 undo 依赖 S2-06 |
| luban-cad/apps/web | 树/诊断 UI | `FeatureTree`、`TreeRow`、`TreeFilter`、`useFeatureTree` | `apps/web/src/modules/part-studio/` | 扩展：抑制/fault/pending 状态/筛选/修复 |
| luban-cad/packages/viewer | 显示/选择 | 装饰件/body 显示 | `packages/viewer/` | 复用；不持有状态事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | Suppressed/失败显示参考 | `Suppressed`、`SuppressedShape`、树删除线、错误过滤 | `D:\Github\FreeCAD` | **仅实现参考**；不借冻结旧几何语义 |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 5 态/优先级 | `history-contract` | 高 | **复用语义 + 产品投影** | 已有 suppressed/faulted/pending/rollback-clipped 优先级/内层保留 | MIT/自研 |
| suppression cause/cascade | `HistoryRowSuppressionState` | 高 | **复用 + 执行实现** | user/cascade/causedByRowId；resume 不覆盖 user | MIT/自研 |
| fault 状态/诊断 | `HistoryRowFaultState` | 高 | **复用 + 产品化** | code/cause/failedRevision/diagnostics/releaseBlocked/lastHealthy | MIT/自研 |
| pending 状态 | `HistoryRowPendingState` | 高 | **复用 + 产品化** | sinceRevision/dirtyRowIds；可审计 | MIT/自研 |
| 级联/恢复执行 | `feature-executor` 参考 + 私有 FeatureDrives | 中-高 | **参考 + 实现** | 级联只沿声明 consumer 边；恢复只算脏闭包 | 参考/自研 |
| 旧 Suppressed boolean | 现有 `Suppressed` 属性 | 高（旧） | **映射/兼容** | 旧文档 boolean → user suppression；不批量改写 | MIT |
| 树/诊断 UI | 现有 FeatureTree/TreeFilter | 高（旧） | **扩展** | 状态/图标/筛选/修复；不新增选择权威 | MIT |
| 参考实现 | FreeCAD Suppressed/SuppressedShape | 中 | **仅参考** | 借“透明跳过/删除线/错误过滤”；不借冻结旧几何 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A；执行权威仍是 ordered evaluator | MIT |

**状态语义要点**：

- 5 态优先级 `rollback-clipped > suppressed > faulted > pending > active`；内层状态
  保留（例如 suppressed 行保留 fault 诊断）；非 active 行不得暴露 valid output。
- suppression cause：`user` 不由 resume 覆盖；`cascade` 必须带 `causedByRowId`；
  只沿声明 consumer 边级联，不误伤无声明依赖。
- fault cause：`reference | evaluation | writeback | upstream-blocked`；
  `faulted` 必须带 code/failedRevision/diagnostics/releaseBlocked；
  last-healthy 只显示、不可消费。
- pending：`sinceRevision`/`dirtyRowIds`；恢复后清除；不得把 pending 当活跃输出。
- 失败零变更：命令校验失败/失败写回不得留下半写；已保存特征 rebuild 失败必须持久
  fault/诊断/release blocker，不能用“零变更”掩盖 fault。
- 一组操作=一次 undo（S2-06）；push/autosave 边界显式；冷开一致。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive 状态/诊断/过滤 DTO；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 树/诊断/筛选/修复 UI；状态/last-healthy 显示 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | body 显示/选择；不持有状态事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | suppression/fault/pending 执行/持久/诊断 | 持久状态/诊断字段/关系；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧 `Suppressed` boolean 映射 user suppression；
  旧“冻结旧几何”只读兼容；不批量改写。
- **发布**：本 AIRR 不发布；状态/诊断启用需 CCB/release owner + 真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；状态/诊断/ fault/pending 是持久投影；
  几何/cache 是派生；树是 projection。
- **schema/迁移**：新增状态/诊断字段/关系；旧 `Suppressed` boolean → user
  suppression；旧冻结旧几何只读兼容；未知版本 fail-closed；旧 fixture；不批量改写。
- **事务边界**：一次抑制/恢复/失败处理与状态/输出在同一 EditTxn；失败零变更；
  preview 零写；fault 持久；pending 只改状态不写几何；undo 恢复状态/输出。
- **缓存/失效**：source edit/pull/native undo 失效；faulted/pending 不返回陈旧几何；
  last-healthy 只显示；禁止隐藏 cache 读。
- **权限/租约/审计**：沿用写租约/ACL/限流；真实用户归因进入 changeset/OpLog/
  audit；日志不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 状态投影 O(rows+edges)；级联只沿声明 consumer 边；恢复只算脏闭包；pending 不
  触发全量 rebuild。
- 200/1000 特征 suppression/fault/pending 的 dirty closure/树读取基线；数值/机器/
  fixture 待 Owner 批准；本 AIRR 不写数字。
- 渲染：状态只影响树/显示遮罩；viewer 不持有状态事实；无视觉基线变更。

---

## 7. 测试证据

- **单元/契约**：5 态优先级/内层保留；user/cascade/causedByRowId；fault cause/
  failedRevision/diagnostics/releaseBlocked；pending/sinceRevision/dirtyRowIds；
  last-healthy 不可消费；非 active 输出。
- **StandaloneDb**：用户抑制/取消；级联抑制/恢复；fault 持久/零写；pending/恢复；
  旧 boolean fixture；push/冷开；undo/redo。
- **真栈 e2e**：树 UI 抑制/fault/pending/修复；下游结果；一组=一次 undo；worker/
  native；零写负例。
- **Onshape live 1:1**：抑制/级联/取消、失败/错误/重试/删除、pending/暂停、last-
  healthy 显示、树/筛选/undo；E3。
- **失败注入**：reference/evaluation/writeback/upstream-blocked；半写；stale cache；
  非 active 消费；级联误伤；pause 中 edit。
- **known-red/残余**：boolean 抑制冻结旧几何；commit ok+status=1；warning 无生产者；
  config suppression 未完成。

---

## 8. 回滚与发布

- **回滚方式**：状态/fault/pending flags 恢复 off；旧 `Suppressed` boolean 路径保留；
  不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；旧 boolean/冻结行为只读；不批量改写；
  无 schema downgrade；失败 fail-closed。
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
- ADR：**需要**（状态/schema/RPC；ADR-MAP-08 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. 抑制语义：Onshape 的“特征不存在”vs“透明跳过”精确定义；下游重算范围。
2. cascade 策略：只沿声明 consumer 边；pattern/mirror/reapply 的消费者定义。
3. fault 持久化/诊断码/release blocker；错误重试/修复/删除的 UI。
4. last-healthy 的显示/TTL/导出/BOM/装配不可消费边界。
5. pending 的 dirty 表示/恢复/暂停/undo；与 autosave/push 的边界。
6. 旧 boolean/freeze 行为的兼容窗口与迁移。
7. config-specific suppression（后续）与 P1-A 的边界。
8. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 suppression 级联/fault/pending/last-healthy 已完成；只请求实现。
- 不宣称 FreeCAD 的 Suppressed/冻结旧几何是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
