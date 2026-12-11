# W0-C Onshape 1:1 树/UI 证据会话计划（2026-12-08）

> 状态：**Proposed planning；不是证据、不是复核、不是 accepted、不是批准、不是实现授权。**
> 范围：覆盖 W0-C **22 行**，即 12 个特征树/历史行（`FT-01`..`FT-12`）+ 10 个 UI
> 框架行（`UI-01`..`UI-10`）。其中 `FT-10`、`UI-08` 为 P1B，本次只采 Onshape UI
> 入口/行为作为规范，不宣称 P1B 能力已完成。
> 依据：`docs/parity/phase1-parity-matrix.json`、
> `docs/parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`。
> **本文件不创建证据、不改变任何矩阵行状态；22 行仍全部 `not-collected`。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 覆盖与计数（只读）

| 分组 | 行 ID | 行数 | 会话 |
|---|---|---:|---|
| 特征树/历史 | `FT-01`、`FT-02`、`FT-03`、`FT-04`、`FT-05`、`FT-06` | 6 | C1 |
| 特征树/历史（依赖/诊断/undo/ports） | `FT-07`、`FT-08`、`FT-09`、`FT-10`、`FT-11`、`FT-12` | 6 | C2 |
| UI 框架（Ribbon/对话框/草图/诊断/树/选择） | `UI-01`、`UI-02`、`UI-03`、`UI-04`、`UI-05`、`UI-06` | 6 | C3 |
| UI 框架（变量/配置/v2/入口覆盖） | `UI-07`、`UI-08`、`UI-09`、`UI-10` | 4 | C4 |
| **合计** | — | **22** | **4 会话** |

- 当前矩阵事实：`reviewed=5`（均在 W0-A）、`not-collected=140`、`accepted=0`。
- 本计划 22 行全部 `not-collected`；排期不等于采集。
- `FT-09` 为 P1A/P1B、`FT-10` 为 P1B、`UI-08` 为 P1B；本计划只采其 Onshape UI
  入口/行为作为规范，P1B 能力/验收不在本次范围。

---

## 2. 角色、前置与标准脚本

### 2.1 角色与记录约定

| 角色 | 职责 | 约束 |
|---|---|---|
| 采集人 | 人工执行 Onshape live 树/UI 脚本，产出私有原始证据 | 不负责最终 accepted；不自动化画布猜测 |
| 第二复核人 | 按行核对入口/快捷键/选择/预览/HITL/失败/undo/i18n | Owner 指定；与采集人不同；同人须登记 `single-person-risk` |
| Owner/ARB | 接受/拒绝、blocked-evidence 裁决、P1B 语义裁定 | 不代替复核记录 |
| 证据管理员 | 私有包归档、脱敏指针、矩阵 JSON 更新 | 不修改原始证据 |

> 表中“复核”列 `第二人*` 表示第二复核人（Owner 指定）；采集人=复核人时登记
> `single-person-risk`，不得默认视为已复核。

### 2.2 每会话固定前置

1. 测试文档 + Part Studio；单位 mm；locale 主采 zh_CN，关键菜单/对话框做 en-US
   抽查；记录 Onshape surface、浏览器/版本、locale、units、操作系统（快捷键差异）。
2. 准备含草图/特征/基准面/变量/配置的树样本；破坏性操作只用可丢弃副本。
3. 私有包占位 `W0C-C<n>-<rowId>-<NN>`（不透明 ID，不是路径）；原始截图/DOM/
   trace/快捷键记录只进私有通道。
4. 每行至少采：入口/菜单/快捷键 → 选择状态 → 主操作 → 预览/HITL → 提交/取消 →
   失败/恢复 → tree/body/状态 → undo/redo → 重开（若可）。
5. HITL：删除/回滚/抑制/配置等破坏性操作必须记录确认对话框、取消路径与失败恢复；
   不在共享/生产文档上执行不可逆操作。
6. i18n：记录 zh_CN 原文与 en-US 抽查原文；不得假设翻译/快捷键一致；快捷键按
   操作系统/浏览器记录。
7. Onshape Help/FreeCAD 只作 secondary/reference；冲突时 live 优先。
8. 无法采集登记 `blocked-evidence` 候选（原因/重试/替代），不得推断。

### 2.3 标准脚本

- **TR（树脚本）**：树入口/上下文菜单/快捷键 → 选择行 → 操作（insert/delete/
  reorder/rollback/suppress/dependency 等）→ 预览/HITL → 确认/取消 → 树/body/
  rebuild 状态 → undo/redo → 重开持久化。
- **UIS（UI 脚本）**：Ribbon/菜单/上下文 → 命令/快捷键/搜索 → 对话框字段顺序/
  默认/单位/禁用/条件显示 → 选择/预选/过滤 → 预览/HITL → 失败/恢复 → i18n 原文。
- **OR（行为 oracle）**：树行类型/顺序/status；对话框字段快照；选择状态/预览颜色/
  透明；快捷键映射；undo/redo 次数；HITL 文案；重开后的持久状态。

> 脚本是采集顺序，不是证据；每步至少一个 `OS-*` 证据。

---

## 3. 会话总览

| 会话 | 行数 | 目标 | 依赖 | 时长（规划） | 主要风险 | 退出标准（未来条件） |
|---|---:|---|---|---|---|---|
| C1 | 6 | 树结构与回滚/抑制：typed rows、insert/delete/reorder、rollback、suppression | W0-B B1–B3 特征树 | 约 1.5 人日 | 破坏性操作；依赖守卫；回滚后编辑；级联抑制 | 6 行 TR 主路径+失败+HITL+undo；私有包+第二人复核 |
| C2 | 6 | 依赖/诊断/变量行/配置行/undo 边界/ports | C1 + W0-A S8 + W0-B B5 | 约 2 人日 | `FT-12` ports 可能是 XJ 概念；`FT-10` P1B；undo 粒度 | 6 行完成或明确 blocked/语义裁定；P1B UI 不宣称能力 |
| C3 | 6 | Ribbon/命令、特征对话框、草图工具条、诊断面板、树交互、选择/预览/HITL | W0-A、W0-B 对话框 | 约 2 人日 | i18n/快捷键差异；HITL 取消；选择过滤 | 6 行均有入口/默认/禁用/选择/预览/HITL/i18n 证据 |
| C4 | 4 | 变量/表达式/单位 UI、配置 UI、v2 草图参照、全量入口覆盖 | C3 + W0-A S8 + W0-B B5 | 约 1.5 人日 | v2 无 Onshape 等价；配置 P1B；全量入口量大 | 4 行完成或明确 blocked/语义裁定；v2 仅参照 |

> 时长是规划估算（含采集与私有包整理，不含 Owner 接受窗口），不是承诺。

---

## 4. 逐会话计划

### 4.1 Session C1 — 树结构/回滚/抑制（6 行）

**目标**：采集 typed rows、任意位置 insert、中间 delete、依赖守卫 reorder、
rollback cursor/Final、suppression 级联的树行为与 HITL/undo。
**依赖**：W0-B B1–B3 的特征树样本。**时长**：约 1.5 人日。
**风险**：删除/回滚/抑制为破坏性操作；依赖守卫条件多；级联/回滚后编辑易漏。
**退出标准**：6 行均有 TR 主路径+失败/HITL+undo、tree oracle、私有包、第二人
复核；无法执行的操作登记 blocked，不得只采成功路径。

| 行 ID | 领域 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 质量/行为 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `FT-01` | 持久有序树 + typed rows | OS-UI / OS-BEH / OS-ERR / OS-GEO | 含草图/特征/基准面/变量/配置的文档 | TR：记录行类型/图标/顺序→创建多类行→重命名/显隐→保存/重开→验证顺序与类型持久；记录上下文菜单/快捷键 | 空树；未知/自定义行；重排；依赖删除 | 行类型/顺序/图标/重开后状态 | `W0C-C1-FT-01-01` | 第二人* | not-collected |
| `FT-02` | 任意位置 insert | OS-UI / OS-BEH / OS-ERR / OS-GEO | 特征树；可 rollback | TR：rollback 到目标位置→创建新特征→观察插入位置→记录 context menu/快捷键（insert before/after 若存在）→回到 Final→记录树顺序 | 非法位置；依赖不满足；rollback 中取消；空选择 | 树顺序/插入位置/rebuild 状态 | `W0C-C1-FT-02-01` | 第二人* | not-collected |
| `FT-03` | 任意中间 delete | OS-UI / OS-BEH / OS-ERR / OS-GEO | 含父子依赖的特征树 | TR：选中中间特征→删除→记录警告/子项/草图/body 影响→确认/取消→undo | 有子依赖；最后特征；与 suppress 差异；取消 | 树行/子项/body/undo | `W0C-C1-FT-03-01` | 第二人* | not-collected |
| `FT-04` | 任意 reorder（依赖守卫） | OS-UI / OS-BEH / OS-ERR / OS-GEO | 有依赖链的特征树 | TR：拖动特征→有效重排→无效重排（移到依赖前）→记录禁用/错误文案/光标→undo；记录快捷键/上下文菜单 | 首/末位置；多选；依赖链；取消 | 顺序/重建成功/错误文案 | `W0C-C1-FT-04-01` | 第二人* | not-collected |
| `FT-05` | Rollback cursor/Final 预览 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 多特征树 | TR：拖动 rollback cursor→记录可见/重建状态→在回滚态编辑→回到 Final→记录预览/重建；记录 HITL/快捷键 | cursor 首/末；回滚中编辑；取消；undo | 可见状态/重建结果/树 cursor 位置 | `W0C-C1-FT-05-01` | 第二人* | not-collected |
| `FT-06` | Suppression 透明跳过/级联 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 含父/子特征 | TR：suppress 父/子/草图→记录级联/透明跳过/状态→dynamic suppress/pause（若存在）→unsuppress→undo | 抑制最后特征；级联重建失败；依赖模式；取消 | 树状态/body/重建结果 | `W0C-C1-FT-06-01` | 第二人* | not-collected |

---

### 4.2 Session C2 — 依赖/诊断/变量/配置/undo/ports（6 行）

**目标**：采集依赖查看、诊断状态、变量/配置行、一组操作的 undo 边界、ports/
多输出消费；重点是状态语义与 HITL。
**依赖**：C1 + W0-A S8（诊断）+ W0-B B5（变量/状态）。**时长**：约 2 人日。
**风险**：`FT-12` 的 ports 可能不是 Onshape 显式 UI；`FT-10` 为 P1B；undo 边界
易与工具内 undo 混淆；依赖图展示条件。
**退出标准**：6 行均有入口/行为/失败/undo（或 blocked/语义裁定）、oracle、私有包、
第二人复核；`FT-10` 只采 UI，不宣称 P1B 能力；`FT-12` 若无显式 port UI，记录
“不存在”的 live 事实。

| 行 ID | 领域 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 质量/行为 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `FT-07` | 查看依赖/依赖边 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 有依赖的特征树 | TR：Show dependencies/右键入口→hover/选择→记录父/子依赖边/高亮/列表→关闭→无依赖对比 | 无依赖；缺失引用；依赖过多 | 依赖列表/边/高亮 | `W0C-C2-FT-07-01` | 第二人* | not-collected |
| `FT-08` | 诊断/warning/fault 状态 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 可构造失败特征 | TR：构造失败特征（如非法 Fillet）→记录图标/颜色/status 文案→修复/抑制/重建→undo | fault/pending/warning 并存；多故障；回滚 | 树 status/icon/rebuild 结果 | `W0C-C2-FT-08-01` | 第二人* | not-collected |
| `FT-09` | Variables/Variable Studio 行 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 文档变量可用 | TR：创建变量→记录树行/位置/类型→Assigned/Measured→编辑/删除/重命名→undo | 未使用变量；表达式错误；跨 scope | 行/值/单位/status | `W0C-C2-FT-09-01` | 第二人* | not-collected |
| `FT-10` | Configurations（P1B） | OS-UI / OS-BEH / OS-ERR / OS-GEO | 文档可开配置 | TR：打开配置→添加行/entry→记录树位置/字段→编辑/删除→undo；仅 UI 规范 | 无配置；配置在用；禁用态 | 行/entry/可见状态 | `W0C-C2-FT-10-01` | 第二人* | not-collected |
| `FT-11` | 一组=一次 undo；push 边界 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 多类树操作 | TR：重命名/编辑/抑制/回滚各执行→Ctrl+Z/Ctrl+Y→记录一次操作 vs 一组、push 边界、redo 失效；记录快捷键/i18n | 多操作叠加；操作中取消；redo 失效 | undo 次数/状态/树 | `W0C-C2-FT-11-01` | 第二人* | not-collected |
| `FT-12` | ports/多输出消费 | OS-UI / OS-BEH / OS-ERR / OS-GEO | 多 body 特征（split/pattern/boolean） | TR：记录 feature 输出/多 body/consumed→下游选择→若存在 port/output UI，记录 portId/kind/cardinality/role；若不存在，记录“不存在”的 live 事实与 body/parts 表达方式；与 `F-14-01` 协调 | 无显式 port UI；consumed；下游选择失败；单输出 | body/parts/输出面组/树行 | `W0C-C2-FT-12-01` | 第二人* | not-collected |

---

### 4.3 Session C3 — UI 框架核心（6 行）

**目标**：采集 Ribbon/命令/禁用态、特征对话框全选项、草图工具条、草图诊断三
面板、树交互、选择/预览/HITL/失败恢复；同步记录 zh_CN 与 en-US 抽查文案。
**依赖**：W0-A（草图画布）、W0-B（特征对话框）。**时长**：约 2 人日。
**风险**：i18n/快捷键差异；HITL 取消路径；选择过滤/预选；禁用原因多样。
**退出标准**：6 行均有入口/字段顺序/默认/禁用/选择/预览/HITL/i18n、私有包、
第二人复核；不得只截正常路径。

| 行 ID | 领域 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 质量/行为 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `UI-01` | Ribbon/命令/能力门禁 | OS-UI / OS-DEF / OS-BEH / OS-ERR | Part Studio 文档 | UIS：枚举 tab/group/command→记录启用/禁用/快捷键/命令搜索/上下文菜单→zh_CN + en-US 抽查；记录 Onshape 自身的禁用原因（非 XJ gating） | 无选择；禁用命令；文档状态；快捷键差异 | Ribbon 结构/启用矩阵/快捷键映射/i18n 原文 | `W0C-C3-UI-01-01` | 第二人* | not-collected |
| `UI-02` | 特征对话框全选项/默认值 | OS-UI / OS-DEF / OS-BEH / OS-ERR | W0-B 可开特征 | UIS：打开 Extrude/Fillet 等→记录字段顺序/默认/单位/禁用/条件显示/OK/Cancel→重开记忆；与 `F-13-01` 协调分工 | 无选择；多 body；非法输入；重开默认 | 对话框字段快照/默认/禁用态 | `W0C-C3-UI-02-01` | 第二人* | not-collected |
| `UI-03` | 草图工具条/约束/尺寸 | OS-UI / OS-DEF / OS-BEH / OS-ERR | 草图编辑中 | UIS：枚举草图工具条分组/约束/尺寸工具→记录快捷键/启用禁用/上下文菜单→zh_CN + en-US 抽查 | 无草图；空选择；不可用工具；快捷键差异 | 工具条结构/快捷键/i18n | `W0C-C3-UI-03-01` | 第二人* | not-collected |
| `UI-04` | 草图诊断三面板 | OS-UI / OS-DEF / OS-BEH / OS-ERR | 草图含欠/全/过样本 | UIS：打开 DOF/约束/Profile 面板→记录布局/颜色/图标/交互/缩放→折叠/重开 | 空草图；全约束；冲突；无 profile | 面板内容/状态/联动 | `W0C-C3-UI-04-01` | 第二人* | not-collected |
| `UI-05` | 特征树交互（insert/delete/reorder/rollback/suppress） | OS-UI / OS-DEF / OS-BEH / OS-ERR | 多特征树 | UIS：通过树 context menu/拖拽/快捷键执行 insert/delete/reorder/rollback/suppress→记录菜单项/确认对话框/取消/undo/HITL | 非法操作；依赖；多选；取消；HITL 拒绝 | 树/顺序/status/HITL 文案 | `W0C-C3-UI-05-01` | 第二人* | not-collected |
| `UI-06` | 选择/预览/HITL/失败恢复 | OS-UI / OS-DEF / OS-BEH / OS-ERR | 含多实体/多面文档 | UIS：记录选择过滤器/预高亮/Shift/Ctrl 多选/预览颜色/透明/操纵器→HITL 确认/取消→错误提示/恢复；采集 trace | 多选；目标歧义；取消确认；失败 | 选择状态/预览截图/错误文案 | `W0C-C3-UI-06-01` | 第二人* | not-collected |

---

### 4.4 Session C4 — 变量/配置/v2/入口覆盖（4 行）

**目标**：采集变量/表达式/单位 UI、配置 UI（P1B）、v2 草图读/编辑参照、全量
入口覆盖（含 Onshape 自身禁用态与 XJ gated 诚实禁用的边界）。
**依赖**：C3 + W0-A S8（变量/诊断）+ W0-B B5（Variable）。**时长**：约 1.5 人日。
**风险**：v2 在 Onshape 无等价；配置为 P1B；全量入口清单量大；i18n/快捷键组合。
**退出标准**：4 行均有入口/字段/默认/禁用/失败/i18n（或 blocked/语义裁定）、
私有包、第二人复核；`UI-08` 不宣称 P1B 能力；`UI-09` 只作参照；`UI-10` 明确
“XJ gated 诚实禁用”是设计要求而非 Onshape 行为。

| 行 ID | 领域 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 质量/行为 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `UI-07` | 变量/表达式/单位 UI | OS-UI / OS-DEF / OS-BEH / OS-ERR | 文档变量/表达式可用 | UIS：Variable Studio UI→表达式编辑器→自动补全→单位下拉→错误提示→zh_CN + en-US 抽查；与 `F-9-02`/`SK-G09` 协调 | 未定义；循环；单位不匹配；禁用 | 字段/行/错误/值/单位 | `W0C-C4-UI-07-01` | 第二人* | not-collected |
| `UI-08` | 配置 UI（P1B） | OS-UI / OS-DEF / OS-BEH / OS-ERR | 文档可开配置 | UIS：配置入口/对话框/表格/列/默认/禁用→记录 UI 规范；仅 UI，不宣称 P1B 能力 | 无配置；配置在用；禁用；列表 vs 变量 | 字段/行/默认/禁用态 | `W0C-C4-UI-08-01` | 第二人* | not-collected |
| `UI-09` | v2 sketch read/edit UI | OS-UI / OS-DEF / OS-BEH / OS-ERR | 草图可读/可编辑 | UIS：Onshape 草图打开/编辑实体/undo/重开行为作为参照→记录读/编辑/持久；XJ v2 切片需后续真栈 E 证据 | Onshape 无 v2；权限只读；不得用 FreeCAD 替代 | 行为 trace/重开状态 | `W0C-C4-UI-09-01` | 第二人* | not-collected |
| `UI-10` | 全量入口覆盖（含 gated 诚实禁用） | OS-UI / OS-DEF / OS-BEH / OS-ERR | Part Studio 全菜单 | UIS：枚举菜单/Ribbon/上下文全部入口→逐项记录启用/禁用/原因/快捷键→与矩阵行映射→zh_CN + en-US 抽查；记录 Onshape 自身禁用原因；“XJ gated 诚实禁用”为设计原则，另行映射，不冒充 Onshape 行为 | 入口缺失；上下文禁用；gated/out-of-scope；i18n 差异 | 入口清单/启用矩阵/快捷键/i18n | `W0C-C4-UI-10-01` | 第二人* | not-collected |

---

## 5. 跨计划协调

1. `UI-02` 与 W0-B `F-1`/`F-13-01`：UI-02 采通用对话框结构；F-1 采框架行为；
   F-13-01 采 21 FeatureType 矩阵。分工记录，不复制同一证据。
2. `UI-03` 与 W0-A 草图工具：UI-03 只采工具条/快捷键/禁用态；具体工具行为由
   W0-A 各行负责。
3. `UI-04` 与 W0-A `SK-G01`/`SK-G02`/`SK-G03`：UI-04 采面板布局/交互；G 行采
   DOF/管理器/Profile 的行为与状态。
4. `UI-05` 与 `FT-02`/`FT-03`/`FT-04`/`FT-05`/`FT-06`：UI-05 采入口/菜单/确认
   对话框；FT 行采树操作行为与结果；交叉引用。
5. `UI-06` 与所有需要选择/预览/HITL 的行：UI-06 只采通用选择/预览/HITL 语义。
6. `UI-07` 与 `F-9-02`/`SK-G09`：变量/表达式/单位三处分工见 W0-B/W0-A 计划。
7. `UI-08` 与 `FT-10`/`F-16-01`：配置 UI 与配置树行为/P1B 能力分开；本计划只采
   UI 规范。
8. `UI-09` 与 `UI-03`：v2 草图参照与草图工具条分开；XJ v2 的读/编辑/持久化必须
   另采玄镜真栈证据，不得用 Onshape 证据替代。
9. `UI-10` 与全矩阵：入口清单用于后续逐行映射；XJ “gated 诚实禁用”是设计要求，
   Onshape live 只提供其自身禁用态，不提供 XJ gating 证据。

---

## 6. i18n、快捷键与 HITL 专项

- **i18n**：C3/C4 所有 UI 行主采 zh_CN，关键菜单/对话框/Ribbon 做 en-US 抽查；
  记录原文，不假设翻译；每个 evidence record 的 `environment.locale` 必须与截图
  一致。
- **快捷键**：记录 Windows/浏览器实际映射；与 en-US/其他平台差异分开记录；
  不把 Help 的快捷键表当作 live 结果。
- **HITL**：删除/回滚/抑制/配置变更必须记录确认对话框、取消路径、失败恢复；
  破坏性操作只在可丢弃副本执行；未确认的操作不得写成已提交。
- **选择/预览**：记录预高亮、点击/Shift/Ctrl 多选、选择过滤器、预览颜色/透明/
  操纵器；选择状态不清时不继续下一步。

---

## 7. 复核、接受与矩阵更新

1. 每行采集后按 `onshape-evidence-record.schema.json` 建私有记录；公共 JSON 只
   更新 `onshapeEvidence`（status/pointer/types；blocked 加 blockedReason）与
   `acceptanceStatus`。
2. 采集 → 第二人复核（`reviewed`）→ Owner/ARB 接受（`accepted`）；`accepted`
   至少一个 `OS-*` 类型；`acceptanceStatus=passed` 不得早于 accepted。
3. 建议证据 ID：`OS-LIVE-FT-01-01`、`OS-LIVE-UI-01-01` 等；多子项追加 `-02`。
4. 无法采集登记 `blocked-evidence`（原因/重试/替代）；不得用 Help/FreeCAD 补洞；
   `FT-12`/`UI-09`/`UI-10` 的语义边界需 Owner 裁定，不得自行改写矩阵行含义。
5. 更新后运行：`verify-onshape-evidence.mjs`、`verify-phase1-parity-matrix.mjs`、
   `build-onshape-w0-queue.mjs`。
6. 状态诚实：本计划 22 行仍全部 `not-collected`；计划存在不等于已采集/已复核/
   已 accepted。

---

## 8. 不宣称

- 本文件不创建证据、不更新矩阵、不改变任何行状态；22 行仍 `not-collected`，
  `accepted=0`。
- 不宣称 W0-C/树/UI 完成、1:1 或已实现；`accepted` 也不等于 `F`。
- 不把 Onshape Help、FreeCAD 或内部惯例当作 live 证据。
- `FT-10`/`UI-08` 的 UI 证据不代表 P1B 配置能力完成；`UI-09` 不代表 XJ v2 完成；
  `UI-10` 的 Onshape 禁用态不代表 XJ gated 诚实禁用已实现。
- 不宣称 Phase 1/Gate/Stage/release 进展。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。**
