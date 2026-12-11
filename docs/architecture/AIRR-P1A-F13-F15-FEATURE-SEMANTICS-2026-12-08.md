# AIRR — P1-A F-13/F-14/F-15 特征语义横切（创建/结果/端条件、输出/ports、状态/重建）

- 标题：P1-A 特征语义横切（F-13 创建类型/结果/端条件矩阵、F-14 输出/ports/
  多 body/consumed、F-15 状态/重建/rollback/suppression）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-13/F-14/F-15；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-13-01` Creation/result/end 矩阵、`F-14-01` Outputs/ports/
  多输出/多 body/merge scope、`F-15-01` Feature state/rebuild/rollback/
  suppression；矩阵 phase 均为 **P1A**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（FeatureSemantics 契约、outputs/ports 注册、状态机/重建
  观测、RPC/schema）**。S2-02（ports）、S2-03（history edit）、S2-04
  （suppression/fault）、S2-06（undo）已起草；本 AIRR 不重复实现，只把它们与
  F-2/F-3/F-4/F-5 的 21 FeatureType 对齐为**横切验收**。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 验收必须包含 Onshape live（W0-B F-13-01/
> F-14-01/F-15-01）与跨工具 oracle；FreeCAD 仅实现参考。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-13/F-14/F-15 不是单个工具，而是 21 个 FeatureType 的共用语义：

- **F-13**：Creation type（Solid/Surface/Thin）、Result operation（New/Add/
  Remove/Intersect）、端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/
  ThroughAll）、Second end/Thin/Merge scope 的矩阵；
- **F-14**：outputs/ports/多输出/多 body/consumed/downstream selection；
- **F-15**：rollback/suppression/dynamic suppress/pause/Final/失败/重建时间。

当前产品面：

- F-13 `P`：部分 FeatureType 有 creation/result/end，但语义不统一、缺矩阵/失败码；
- F-14 `P（无 ports）`：单输出/单 body，无 ports/实例/consumed 身份；S2-02 只
  起草 Split 双侧/Mirror new-body 两个垂直切片；
- F-15 `P`：扁平 append/尾部 rollback 装饰、无动态抑制/paused/fault/pending；
  S2-03/S2-04 已起草，但未与 21 FeatureType/UI/证据绑定；
- 能力账本 3 行 partial；无 full；
- 矩阵将 F-13/14/15 定为 P1-A（横切）。

**目标**：把 F-13/14/15 变成可验收的**横切语义**，不新增第二套实现：

1. **F-13**：统一 `FeatureSemantics`（creation/result/end/second/thin/merge）
   契约/表单/校验/失败码；21 FeatureType 逐项覆盖；
2. **F-14**：feature-owned outputs/ports（portId/kind/cardinality/role）、
   multi-body/consumed/merge scope、下游引用；Split/Mirror/Pattern/Boolean
   的端口与身份；
3. **F-15**：history-ordered evaluator、rollback/pause/Final、suppression/
   dynamic suppress/fault/pending、状态优先级、树/UI、重建时间；
4. **1:1**：Onshape 的字段/默认/禁用/失败/树/端口行为；
5. **证据**：W0-B 三行 live、跨工具矩阵/oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| F13-A1 | Creation type Solid/Surface/Thin 在适用 FeatureType 的可用/禁用/默认/结果；1:1 | E0/E1/E2/E3/E4/E5 |
| F13-A2 | Result New/Add/Remove/Intersect 的可用/禁用/merge/consumed；1:1 | E0/E1/E2/E3/E4/E5 |
| F13-A3 | 六端条件 + Second end/Thin/Merge scope 的矩阵/失败码；1:1 | E0/E1/E2/E3/E4/E5 |
| F13-A4 | 21 FeatureType 的表单/校验/UI/失败一致性；无特例静默 | E2/E3 |
| F14-A1 | outputs/ports：portId/kind/cardinality/role、单生产者、下游引用；1:1 | E0/E1/E2/E3/E4/E5 |
| F14-A2 | multi-body/consumed/merge scope：Split 双侧、Mirror new-body、Pattern 实例、Boolean consumed；1:1 | E0/E1/E2/E3/E4/E5 |
| F14-A3 | 下游选择/树/body/ports；旧单输出兼容；冷开/迁移 | E0/E2/E5 |
| F15-A1 | rollback/pause/Final：任意游标/暂停/最终预览；1:1 | E0/E1/E2/E3/E4/E5 |
| F15-A2 | suppression/dynamic suppress/fault/pending/恢复；优先级；1:1 | E0/E1/E2/E3/E4/E5 |
| F15-A3 | 重建时间/树/诊断/失败零写/undo/冷开；1:1 | E0/E2/E3/E5 |
| F15-A4 | 21 FeatureType 的状态/失败一致性；无假成功/last-healthy 消费 | E0/E2/E5 |
| CV1 | Onshape live：W0-B F-13-01/14-01/15-01 字段/默认/禁用/失败/树 | E3 |
| CV2 | 200/1000 特征、rollback/suppress/rebuild 性能；不阻塞事件循环 | E6（数值待批） |

**横切边界**：F-13/14/15 不新增工具实现；工具几何归 F-2..F-9；历史编辑归
S2-03；suppression/fault 归 S2-04；ports 归 S2-02；undo 归 S2-06。本 AIRR 负责
**契约一致性、跨工具矩阵、UI/证据**，并关闭“单输出/装饰 rollback/无 ports”
缺口。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-13-01/14-01/15-01` 必须 `accepted` 或 `blocked-evidence`：

| 行 | 需要采集的 live 行为 |
|---|---|
| F-13-01 | 创建类型/结果/六端条件/第二端/Thin/Merge 在适用工具的字段/默认/禁用/失败 |
| F-14-01 | 输出/ports/多 body/consumed/merge scope/下游选择（Split/Mirror/Pattern/Boolean） |
| F-15-01 | rollback/pause/Final/suppression/dynamic suppress/fault/pending/重建时间/树 |

> FreeCAD 无 ports/configs/同一状态机；FreeCAD A/B/C 仅工具算法参考；不得把
> FreeCAD 的单输出/无 suppression 语义当规范。

### 1.4 非目标

- 不实现 F-2..F-9 的几何/新工具；不实现 F-16 Configurations/F-17 FeatureScript。
- 不建立第二套历史/状态/输出权威；不绕过 history-ordered evaluator。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | FeatureSemantics/ports/状态 | 部分类型；无 ports | `packages/shared/src/rpc/`、`modeling/` | 复用/扩展（ADR） |
| 私有 modeling-server | 21 FeatureType evaluator | partial；单输出/单 body | 仓外私有 | 统一语义/端口/状态 |
| 私有 modeling-server | 历史/求值 | 扁平 append；无 ports | 仓外私有 | S2-03/S2-04 消费 |
| luban-cad/apps/web | 表单/树/状态/端口 | partial；rollback 装饰 | `apps/web/src/modules/part-studio/` | 扩展 |
| luban-cad/packages/viewer | 显示/选择 | body/face 显示 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/事件 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 参考 | PartDesign | `D:\Github\FreeCAD` | **仅工具参考** |
| Onshape live | 1:1 规范 | W0-B F-13/14/15 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| FeatureSemantics（F-13） | 现有分散字段 | 中 | **统一契约** | 21 类型一致/失败码/表单 | MIT/自研 |
| Outputs/ports（F-14） | S2-02 草案 | 中 | **消费/落地** | Split/Mirror 切片；扩展 multi-body | MIT/自研 |
| 状态/重建（F-15） | S2-03/S2-04 草案 | 中 | **消费/落地** | rollback/suppress/fault/pending | MIT/自研 |
| 树/UI | 现有树 | 低 | **扩展** | typed rows/ports/status | 自研 |
| 参考实现 | FreeCAD | 低 | **仅工具参考** | 无 ports/同状态机 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 矩阵（Onshape 1:1 采集/实现清单）

| 行 | 主要维度 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| F-13 | Solid/Surface/Thin；New/Add/Remove/Intersect；六端条件；Second/Thin/Merge | 草图/面/体/顶点/merge scope | 不可用/缺 scope/端条件失败 |
| F-14 | outputs/ports/cardinality/role；multi-body/consumed；merge；下游 | 端口/body/实例/工具体 | 端口缺失/循环/consumed 歧义 |
| F-15 | rollback/pause/Final；suppress/dynamic/fault/pending；重建时间 | 树行/游标/诊断 | 优先级/失败/不可消费 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F13-01 | FeatureSemantics 契约/表单/校验/失败码；21 类型矩阵 | S5/S7 | F13-A1..A4 |
| F14-01 | outputs/ports 注册/单生产者/下游；Split/Mirror/Pattern/Boolean | S1/S2-02/S5 | F14-A1..A3 |
| F14-02 | multi-body/consumed/merge scope；实例身份 | S1/S2-02 | F14-A2 |
| F15-01 | rollback/pause/Final；history-ordered evaluator | S2-03 | F15-A1 |
| F15-02 | suppression/dynamic/fault/pending；状态优先级/树 | S2-04/S7 | F15-A2 |
| F15-03 | 重建时间/诊断/失败/undo/冷开 | S2-06/S8 | F15-A3 |
| F13-02 | 跨工具 UI/证据/性能 | S7/S8 | F13-A4/CV1/CV2 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | FeatureSemantics/ports/state 类型；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 表单/树/状态/端口/诊断/rollback | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | body/ports/状态显示/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 21 类型语义/ports/状态/重建时间 | params v2；ports/state schema；ADR | 无 native | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧单输出/旧参数兼容；ports/新状态 additive；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；outputs/ports/状态是派生/元数据；
  不得建立第二套历史/状态/输出权威；last-healthy 仅显示不可消费。
- **schema/迁移**：FeatureSemantics/ports/state 字段需 manifest/schema/ADR；
  旧单输出/旧 rollback 迁移；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：一次逻辑操作=一次 undo（S2-06）；失败零变更；preview 零写；
  rollback/pause/Final 不写设计事实。
- **许可/安全**：无新增内核/许可；不得假成功/静默 fallback；日志不含私有路径。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- rollback/suppress/rebuild/ports/200/1000；p50/p95/内存/取消；重建时间口径待
  Owner；数值待批。
- 树/状态/端口/诊断显示；预览灰/透明/橙色；无视觉基线前先采 Onshape live。
- 端口/状态查询 O(1)/O(log n)；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：21 FeatureType 的 F-13 矩阵/失败码；ports/consumed；状态优先级；
  旧参数兼容。
- **StandaloneDb**：rollback/pause/Final/suppress/dynamic/fault/pending；ports；
  失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：Split 双侧/Mirror new-body/Pattern/Boolean；rollback/suppress；
  W0-B 证据绑定；push/冷开；跨工具 oracle。
- **Onshape live 1:1**：F-13-01/14-01/15-01 字段/默认/禁用/失败/树；E3。
- **几何/oracle**：端口/body/实例/consumed/状态/重建时间；容差按 STATUS-DEFINITIONS。
- **失败注入**：缺 merge scope/端条件/端口/循环/状态/求值失败；零写/fail-closed。
- **known-red/残余**：F-13/14/15 partial；无 ports/状态机；rollback 装饰；
  S2-02/03/04 未批准。

---

## 8. 回滚与发布

- **回滚方式**：F-13/14/15 flags/旧参数/单输出路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧状态只读；ports/state 版本化；不批量
  改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-13-01/14-01/15-01 待采集/复核**
- P0 例外：**无新增**
- ADR：**需要**（FeatureSemantics、ports/outputs、state/rebuild、RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. FeatureSemantics 的准确适用矩阵/失败码/表单默认；21 类型逐项差异。
2. ports 的 cardinality/role/单生产者/旧单输出兼容；Pattern 实例/Body 身份。
3. multi-body/consumed/merge scope 与 Split/Mirror/Pattern/Boolean 的接口。
4. rollback/pause/Final/suppression/dynamic/fault/pending 的 live 优先级/UI；
   重建时间口径。
5. 树/端口/状态/诊断 UI 1:1；200/1000 性能。
6. S2-02/03/04/06 的批准依赖；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-13/14/15 完成；仍 partial，无 ports/状态机。
- 不宣称 FreeCAD 有 ports/同状态机或可作规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
