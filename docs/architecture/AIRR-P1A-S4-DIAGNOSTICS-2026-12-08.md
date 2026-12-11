# AIRR — P1-A S4 草图诊断子域（DOF / Constraint manager / Profile inspector / 冲突 / 拖拽 / accept-as-driven）

- 标题：P1-A S4 草图诊断（DOF 颜色、Constraint manager、Profile inspector、
  冲突/冗余/部分冗余、自动推断 UI、拖拽求解、accept-as-driven、会话 undo/
  表达式单位诊断的 1:1）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-G01..G09`（DOF、Constraint manager、Profile inspector、
  冲突/冗余、自动推断、拖拽、accept-as-driven、会话 undo、表达式/单位）；
  `SK-G10` 外部引用归 S4-external；`SK-G11` v2 持久化/输出归 S4-output/
  migration（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（诊断码/状态源、Constraint manager 数据、拖拽求解协议、
  accept-as-driven 策略、会话 undo/恢复、RPC/schema）**。ADR-MAP-05（草图域/
  求解器中立）已冻结方向；本 AIRR 只评审 **S4 诊断子域实现就绪性**；
  诊断码/协议必须另有 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 9 行验收必须包含 W0-A `SK-G01..G09`
> Onshape live 证据；FreeCAD 的 QR/删除-重解/诊断面板仅实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **部分适用** | Conic 非法 rho/退化与 slot relation 再生失败必须可诊断、可定位；具体码归实体/关系 ADR，本 AIRR 只负责呈现/筛选/高亮，不建第二套诊断权威。 |
| D-R2 Text in-scope + glyph/font provider | **部分适用** | Text glyph 缺失/非法需在 Profile inspector/诊断中呈现（消费 `sketch/text-glyph-missing`/`-invalid`）；provider 选型/许可归 S4-ENTITIES。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **部分适用** | 删除/skip 实例、关系重建失败与 undo/会话分组必须可诊断、可回退；Constraint manager 用稳定实例 ID 定位；一次逻辑操作一次 undo。 |
| D-R4 auto-driven + 提示/回执 | **核心适用** | G07 accept-as-driven：新建尺寸过定义时显示提示/回执，显式接受后 driven（浅灰不可编辑），不静默翻转，undo 恢复；回执/审计字段由 S4-DIMENSIONS + 本 AIRR 共同定义。S4G-07/A7 更新。失败码沿用 over/conflict/redundant，不以状态色假绿。 |
| D-R11 Intersection/Quadrant 新 kind | **适用** | Constraint manager 的 Type/Mode/Status、排序、错误定位须覆盖两种新 kind；Quadrant 自动生成 provenance 可见；不兼容选择/歧义 fail-closed 并可定位。S4G-A2/A4 更新。 |
| D-R12 G1 现在 / G2-G3 能力门 | **适用** | G2/G3 未通过能力门时，诊断必须显示“能力不支持/保持 gated”，不得以假约束/假连续通过；DOF/冲突面板消费 S3 能力拒绝诊断。S4G-A1/A4 更新；K error/undo 缺口必须补齐。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | 迁移/snapshot 归 S4-MIGRATION；本 AIRR 不呈现迁移 storage 审计。 |

**证据状态（2026-12-08）**：本 AIRR 的 SK-G01..G09 全部 `not-collected`
（reviewed=0 / not-collected=9）；全局 145 行为 `reviewed=5` /
`not-collected=140` / `accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：**K error/undo**、C13 invalid/high rho、C20 expression/exact font。未 accepted 不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

诊断决定草图可修性/可理解性；当前产品面：

- DOF 仅颜色/status；无 Constraint manager/Profile inspector/DOF 面板（G01 P）；
- Constraint manager 无（G02 M）；Profile inspector 无（G03 M）；
- 冲突/冗余/部分冗余仅 status；无定位/修复（G04 P）；
- 自动推断仅 1.0mm 端点焊接（G05 P，规则归 S4-constraints）；
- 拖拽仅客户端预览 + 一次整表提交；无连续求解（G06 P）；
- accept-as-driven 无（G07 M）；
- 会话分组/undo/cancel 逐工具事务；取消不回滚子工具（G08 P）；
- 草图尺寸表达式未持久（G09 U/P）；
- 能力账本 9 行 P/M/U；无 full；
- G10/G11 归外部/输出/迁移子 AIRR，本 AIRR 只消费其状态。

**目标**：把 G01..G09 推进为 P1-A 可验收诊断能力：

1. **DOF/状态色**：蓝=欠、黑=全、红=过；约束图标黑底灰/白字红底；选择
   优先级（蓝/红先于重叠黑）；颜色仅草图打开时；
2. **Constraint manager**：Type/Mode(Internal/External/In context)/Status
   (Driven/Solved/Errors)、Sort by constraint/entity、Automatically select
   constraints、列表悬停、Delete/Remove selection、右键 Delete entity/Zoom/
   Hide external references/Clear all/Delete all、Show constraints/errors、
   sheet metal flat pattern；
3. **Profile inspector**：未闭合环/缺口列表、点击高亮、Previous/Next、修复后
   消失；
4. **冲突/冗余/部分冗余**：定位/高亮、Errors 筛选、删除/修复、状态不假绿；
5. **自动推断 UI**：wake-up 提示/虚线/橙色/图标/Shift 抑制/provenance（规则
   在 S4-constraints）；
6. **拖拽求解**：连续求解/约束保持/节流/取消/失败回退；preview 零写，提交
   一次；
7. **accept-as-driven**：过定义提示→显式接受→driven（浅灰不可编辑）；不
   静默翻转；undo；
8. **会话分组/undo/cancel**：一次草图逻辑操作=一次 undo；取消回到工具前；
   Restore 气泡；无半成功；
9. **表达式/单位诊断**：`=#`/单位/精度/错误提示/持久化（消费 F-9/S4-
   dimensions）。
10. **证据**：W0-A G01..G09、真栈、DOF/诊断 oracle、5k 性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4G-A1 | DOF/状态色：蓝/黑/红、图标、选择优先级；1:1 | E0/E1/E2/E3 |
| S4G-A2 | Constraint manager：Type/Mode/Status、排序、自动选择、列表/右键/删除/隐藏外部/清空；1:1 | E0/E1/E2/E3 |
| S4G-A3 | Profile inspector：开口环/缺口、点击高亮、Previous/Next、修复消失；1:1 | E0/E1/E2/E3 |
| S4G-A4 | 冲突/冗余/部分冗余：定位/高亮/Errors/删除/修复/不假绿；1:1 | E0/E1/E2/E3 |
| S4G-A5 | 自动推断 UI：虚线/橙色/图标/Shift 抑制/provenance；1:1 | E0/E1/E2/E3 |
| S4G-A6 | 拖拽求解：连续/约束保持/节流/取消/失败回退/提交一次；1:1 | E0/E1/E2/E5 |
| S4G-A7 | accept-as-driven：提示/显式接受/driven/灰色/不静默/undo；1:1 | E0/E1/E2/E3/E5 |
| S4G-A8 | 会话分组/undo/cancel：一次逻辑操作=一次 undo/取消回退/Restore/无半成功；1:1 | E0/E1/E2/E5 |
| S4G-A9 | 表达式/单位诊断：`=#`/单位/精度/错误/持久化；1:1 | E0/E1/E2/E3/E5 |
| S4G-A10 | 持久化/undo/redo/冷开/迁移；诊断/状态可重建 | E0/E1/E2/E5 |
| S4G-A11 | UI 1:1：面板/筛选/排序/高亮/颜色/错误文案 | E2/E3 |
| S4G-A12 | Onshape live：W0-A SK-G01..G09 字段/默认/禁用/诊断/失败 | E3 |
| S4G-A13 | 5k 约束/1k 实体拖拽/诊断/面板 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 诊断边界**：本 AIRR 覆盖 G01..G09 的 UI/状态/诊断/拖拽/会话/表达式；
**约束规则**归 S4-constraints；**尺寸子族**归 S4-dimensions；**外部引用/
投影**归 S4-external（G10）；**v2 持久化/Region 输出**归 S4-output/migration
（G11）；**求解器架构**归 S3；本 AIRR 只消费其结果。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A `SK-G01..G09` 必须 `accepted` 或 `blocked-evidence`：

| 诊断组 | 需要采集的 live 行为 |
|---|---|
| DOF/颜色 | 蓝/黑/红、图标、选择优先级、Show constraints/errors、草图关闭时隐藏 |
| Constraint manager | 入口/Type/Mode/Status/排序/自动选择/列表/右键/删除/隐藏外部/清空/Flat pattern |
| Profile inspector | 开口环/缺口/点击/Previous-Next/修复消失/颜色 |
| 冲突/冗余 | 过定义/冗余/部分冗余定位/高亮/Errors/修复/删除/红标 |
| 拖拽/接受 | 拖拽连续求解/约束/取消/失败/节流；过定义提示→accept-as-driven→driven |
| 会话/表达式 | 取消/Restore/undo 分组；`=#`/单位/精度/错误/持久化 |

> FreeCAD Sketcher 的 QR/SubSystem/删除-重解/诊断面板仅实现参考；其颜色/
> 文案/交互不作规范；Onshape 的字段/默认/诊断/失败以 live 为准。

### 1.4 非目标

- 不实现 G10 外部引用（S4-external）或 G11 v2 持久化/输出（S4-output/
  migration）。
- 不实现约束/尺寸/编辑子域本身（各自子 AIRR）；本 AIRR 只做诊断/状态/UI。
- 不建立第二套状态/诊断权威；诊断来自单一 solve 结果。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 状态/诊断码/表达式 | SketchSolveResult/status；表达式 partial | `packages/shared/src/modeling/sketch-ir.ts` | 复用/扩展 |
| 私有 modeling-server | 求解/诊断/拖拽 | v2 worker；status；无 manager | 仓外私有 | 扩展 |
| luban-cad/apps/web | 诊断 UI/拖拽 | 颜色/status；无面板 | `apps/web/src/modules/part-studio/tools/sketch/` | 新建/扩展 |
| luban-cad/packages/viewer | 高亮/颜色/标签 | 装饰件/选择 | `packages/viewer/` | 复用/扩展 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| FreeCAD planegcs/Sketcher | 诊断参考 | QR/SubSystem/删除-重解 | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-A SK-G01..G09 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| DOF/颜色/status | 现有颜色/status | 中 | **扩展** | 蓝/黑/红/图标/优先级 | MIT/自研 |
| Constraint manager | 无 | 低 | **新建** | 筛选/排序/列表/右键 | 自研 |
| Profile inspector | 无 | 低 | **新建** | 开口环/缺口/定位 | 自研 |
| 冲突/冗余/部分 | 现有 status | 低 | **扩展** | 诊断码/定位/修复 | 自研 |
| 自动推断 UI | 1.0mm 焊接 | 低 | **扩展** | 提示/虚线/Shift/provenance | 自研 |
| 拖拽求解 | 客户端预览 | 低 | **协议/worker** | 连续/节流/取消/失败 | 自研 |
| accept-as-driven | 无/M | 低 | **新建** | 显式/undo/不静默 | 自研 |
| 会话 undo/cancel | 逐工具事务 | 中 | **统一分组** | 一次逻辑操作/Restore | 自研 |
| 表达式/单位 | 部分 | 中 | **扩展** | `=#`/单位/错误/持久化 | 自研 |
| 参考实现 | FreeCAD | 中 | **仅参考** | QR/诊断；不复制 | LGPL/需 Legal |

### 3.2 诊断矩阵（Onshape 1:1 采集/实现清单）

| 行 | 功能/字段 | 数据/来源 | 失败/边界 |
|---|---|---|---|
| G01 | 蓝/黑/红、图标、选择优先级 | solve status/DOF | 无 solve/未知 |
| G02 | Type/Mode/Status/排序/自动选择/列表/右键/清空 | 约束/实体/外部 | 空/外部/Flat pattern |
| G03 | 开口环/缺口/Previous-Next/修复消失 | profile 分析 | 无问题/分析失败 |
| G04 | 冲突/冗余/部分冗余/Errors/修复 | solver diagnosis | 未定位/假绿 |
| G05 | 虚线/橙色/图标/Shift/provenance | 推断规则 | 关闭推断/失败 |
| G06 | 连续拖拽/约束/节流/取消/回退 | S3 worker | 求解失败/取消 |
| G07 | 过定义提示/接受/driven/灰色/undo | 尺寸/约束 | 不静默/undo |
| G08 | 会话分组/undo/cancel/Restore/无半成功 | EditTxn/journal | 取消/失败 |
| G09 | `=#`/单位/精度/错误/持久化 | 表达式/单位 | 非法/未持久 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4G-01 | DOF/颜色/图标/优先级 | S3/S7 | S4G-A1 |
| S4G-02 | Constraint manager 全功能 | S1/S3/S7 | S4G-A2 |
| S4G-03 | Profile inspector | S3/S7 | S4G-A3 |
| S4G-04 | 冲突/冗余/部分/Errors/修复 | S3/S7 | S4G-A4 |
| S4G-05 | 自动推断 UI/Shift/provenance | S3/S4-constraints | S4G-A5 |
| S4G-06 | 拖拽求解协议/worker/取消 | S3 | S4G-A6 |
| S4G-07 | accept-as-driven/undo | S1/S2/S3 | S4G-A7 |
| S4G-08 | 会话分组/undo/cancel/Restore | S2-06 | S4G-A8 |
| S4G-09 | 表达式/单位/诊断/持久化 | S4-dimensions/F-9 | S4G-A9 |
| S4G-10 | W0-A/真栈/DOF oracle/5k | S8 | S4G-A12/A13 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 诊断码/状态/表达式/拖拽协议；RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 诊断面板/筛选/高亮/拖拽/提示 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 颜色/高亮/标签 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | solve 诊断/拖拽/accept/会话 | solver 协议；ADR | 无 native（S3 worker） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；诊断/拖拽新字段旧客户端 fail-closed；旧 fixture；不
  批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/求解器 ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 实体/约束/尺寸；诊断/DOF/颜色是派生；
  单一 solve 结果；不得建立第二套状态/诊断权威；last-healthy 只显示不可消费。
- **诊断码**：冲突/冗余/部分冗余/开口环/表达式错误必须稳定可机读；UI 文案
  live 1:1；不假绿/不隐藏红。
- **拖拽**：预览零写；提交一次 applySketchEdit；取消/失败零变更；节流/取消/
  超时；worker 与事务边界。
- **accept-as-driven**：显式写 driven；不静默翻转；undo 恢复；回执/审计。
- **会话 undo/cancel**：一次逻辑操作=一次 undo；取消回 tool 前；Restore 气泡；
  禁止半成功/两套 undo。
- **表达式/安全**：无任意代码执行；单位/精度/负值；不静默截断。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 5k 约束/1k 实体拖拽/面板；p50/p95/内存/取消；数值待 Owner。
- 颜色/高亮/面板/提示；无视觉基线前先采 Onshape live。
- 诊断/列表/筛选 O(1)/O(log n)；不阻塞事件循环；拖拽可取消。

---

## 7. 测试证据

- **单元/契约**：诊断码/DOF/颜色/冲突/冗余/部分/开口环/表达式；旧 v1 dual-read。
- **StandaloneDb**：面板/筛选/排序/删除/修复/accept/undo/取消/冷开；失败零写；
  旧 fixture。
- **真栈 e2e**：每诊断行至少一条；拖拽/接受/会话分组；W0-A 证据绑定；push/冷开。
- **Onshape live 1:1**：SK-G01..G09 字段/默认/禁用/诊断/失败；E3。
- **DOF/诊断 oracle**：status/冲突/冗余/开口环/颜色/坐标；容差按 STATUS-
  DEFINITIONS。
- **失败注入**：无 solve/未知状态/未定位/取消/失败/表达式非法；零写/fail-closed。
- **known-red/残余**：G01..G09 P/M；无面板/拖拽/accept/会话分组；表达式未持久。

---

## 8. 回滚与发布

- **回滚方式**：诊断/拖拽/接受 flags；v1 只读路径；不删数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；诊断/协议版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle/求解器 ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A SK-G01..G09 全部 not-collected（reviewed=0 / not-collected=9）；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font）
- P0 例外：**无新增**
- ADR：**需要**（诊断码/状态源/拖拽协议/accept-as-driven/会话 undo/RPC/schema）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. Onshape DOF 的准确展示（颜色/图标/是否有计数）与选择优先级。
2. Constraint manager 的列/筛选/排序/自动选择/右键/Flat pattern 细节。
3. Profile inspector 的问题分类/高亮/修复消失的准确行为。
4. 冲突/冗余/部分冗余的诊断码/定位/修复策略/不假绿。
5. 拖拽求解的节流/取消/失败回退/worker 协议/提交边界。
6. accept-as-driven 的触发/提示/undo/审计。
7. 会话分组粒度/取消/Restore/与 S2-06 的关系。
8. 表达式/单位持久化/错误；5k 性能；W0-A 不可采集时 blocked-evidence；
   RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 DOF/Constraint manager/Profile inspector/拖拽/accept-as-driven 完成；
  当前仅颜色/status 与 1.0mm 推断。
- 不宣称 FreeCAD planegcs/Sketcher 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
