# W0-A Session 1 缺口补采脚本（Conic / Text / Normal / Curvature / Flow）

> 状态：**Proposed capture script；不是证据、不是复核、不是 accepted、不是批准、不是实现授权。**
> 范围：只补 Session 1 已 `reviewed` 的 5 行，即 `SK-C13`、`SK-C20`、`SK-K10`、
> `SK-K14`、`SK-K15` 的已知缺口；不新增矩阵行、不创建证据、不改变任何矩阵状态。
> 执行方式：**操作者人工在 Onshape live 执行；禁止自动化画布点击、选择与“猜测”。**
> Session 1b–1d 已证明自动化画布交互不稳定；浏览器自动化只可对操作者已形成的
> 界面状态做截图/DOM 抓取，不得代替画布操作或用于推断选中/约束状态。
> 依据：`docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`、
> `docs/parity/onshape-evidence-record.schema.json`、
> `docs/parity/phase1-parity-matrix.json`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

> **2026-12-08 Owner 指示（停止补采）**：K10/K14/K15/C20 不再逐项补采。Owner
> 观察：合理操作均成功；不合理操作直接拒绝、无可读提示。该观察是**一般行为
> 说明**，不是逐行 OS-ERR 证据；相关行仍保持 `reviewed`，**不升 accepted**。
> C13 已有 `OS-LIVE-SK-C13-02` operator trace（captured，未 reviewed/accepted）。
> 本文件不再要求 Owner 做进一步人工操作。

---

## 1. 范围与现状（只读）

| 行 ID | 工具 | 现有 reviewed 证据 | 已知缺口（必须补采） | 计划新证据 ID | 需补类型 |
|---|---|---|---|---|---|
| `SK-C13` | Conic（圆锥） | `OS-LIVE-SK-C13-01` | 高值/非法 rho（2.9 未确认）、0/负值/空值/非数字、退化（起点=终点/共线/零长度）、编辑/删除/undo | `OS-LIVE-SK-C13-02` | OS-ERR（+OS-GEO 复验） |
| `SK-C20` | Text（文本） | `OS-LIVE-SK-C20-01` | 精确字体列表/数量、字体名 vs 文本内容歧义、表达式真实求值、250 字符失败、空文本/缺失字体失败 | `OS-LIVE-SK-C20-02` | OS-ERR / OS-DEF |
| `SK-K10` | Normal（法向） | `OS-LIVE-SK-K10-01` | 非法选择、冲突/冗余、删除/重解、undo/redo、Constraint manager 行 | `OS-LIVE-SK-K10-02` | OS-ERR |
| `SK-K14` | Curvature（曲率） | `OS-LIVE-SK-K14-01` | 非法选择、控制点不足、冲突/冗余、delete/重解、undo/redo、manager 行 | `OS-LIVE-SK-K14-02` | OS-ERR |
| `SK-K15` | Flow（草图流） | `OS-LIVE-SK-K15-01` | 非法选择、控制点不足、冲突/冗余、undo/redo、manager 命名、快捷键 | `OS-LIVE-SK-K15-02` | OS-ERR |

当前矩阵事实（只读）：`reviewed=5`、`not-collected=140`、`accepted=0`。
这 5 行仍是 `reviewed`（Owner 2026-12-08 确认、无第二人复核）；补采不会自动
升级为 `accepted`。本文件不声称任何缺口已闭。

---

## 2. 通用前置与角色

1. **环境固定**：测试文档（`LubanUIProbe` 类测试文档）、Part Studio、Top plane、
   单位 mm、locale（主采 zh_CN，关键 UI 文案另做 en-US 抽查）、浏览器/版本、
   Onshape surface。写入每条 evidence record 的 `environment`；未记录环境不得
   标 `captured`。
2. **可丢弃副本**：使用临时草图/测试文档；不操作用户业务文档；不上传客户数据；
   不在共享/生产文档上做删除、抑制、回滚等破坏性操作；不 commit/push 产品仓。
3. **私有通道**：私有包占位 `W0A-S1G-<rowId>-<NN>`（不透明 ID，不是路径）；
   原始截图/DOM/trace/DXF/几何 oracle 只进私有通道。公共仓只写 `OS-LIVE-*`
   指针与脱敏摘要；不得写 URL、绝对路径、账号、token、邮箱。
4. **先基线后操作**：每个子项先记录空草图/已有实体/选择状态基线；每个失败或
   冲突路径单独截图，不得只采成功路径。
5. **复核人**：必须是第二人（Owner 指定）。采集人=复核人时登记
   `single-person-risk`，不得默认视为已复核；`accepted` 必须经第二人复核并由
   Owner/ARB 接受。
6. **规范源**：Onshape live 为准；Help/FreeCAD 只作 secondary/reference；冲突时
   以 live 为准并登记 conflict/resolution。不得用 Help/FreeCAD 补洞。
7. **不确定就登记**：任何无法在 live 稳定复现的结论，登记 `blocked-evidence`
   候选（原因：permission / rate-limit / session / doc-missing / other），不得
   猜测默认值、合法范围或失败语义。
8. **记录粒度**：字段顺序、默认值、单位、禁用/隐藏/只读、错误文案原文
   （zh_CN；en-US 抽查时并列记录）、选择顺序、glyph 位置/颜色、undo 粒度。

---

## 3. 逐行补采脚本

### 3.1 `SK-C13` Conic（高值/非法 rho、退化、编辑/删除）

> **执行状态（2026-12-08）**：Owner 已人工补采，私有证据 `OS-LIVE-SK-C13-02`
> 为 **captured operator trace**（非 reviewed/accepted）。观测：仅 0<rho<1
> 接受；其他值静默拒绝（绿勾禁用、无错误文案）；delete+undo 恢复；退化情况
> 可成功（子情况待确认）；截图/DOM 待补，第二人复核未做。

**缺口**：Session 1 只确认默认 `Rho 0.5` 与 0.3/0.7 可接受；rho 编辑框曾显示
`2.0`（带绿勾/红叉），但 2.9 合法性、0/负值/空值/非数字、退化与编辑/删除行为
未确认。补采只记录 live 行为，不预设合法范围。

**前置**：测试文档新草图；无预选实体；Conic 工具可用；单位 mm；每个子项使用
独立临时草图，避免前一个 rho 值污染下一个基线。

**人工步骤（按顺序）**：
1. 入口：通过草图工具栏/工具搜索激活“圆锥”；记录入口路径、图标、是否有快捷键、
   激活态、光标提示、工具提示文案原文。
2. 基线创建：依次点击起点 → 终点 → 控制点（空画布，不吸附既有几何）；记录
   画布 rho 标签默认值（重新验证 Session 1 的 `Rho 0.5`，不从记忆沿用）与点击序列。
3. 高值探测：对 rho 依次输入 `1.0`、`0.999`、`2.0`、`2.9`、`3.0`、`10`；每次按
   Enter 或点击绿勾；记录：接受/拒绝、字段边框/图标、错误文案原文、曲线是否
   更新、rho 标签文本。被拒绝后除红叉/重新输入外不做其他操作。
4. 低值/零/负值探测：依次输入 `0.001`、`0`、`-0.5`、`-1`、空值、非数字（如
   `abc`）；同上记录。每个值从重新打开的 rho 编辑态开始，避免叠加未提交状态。
5. 退化：(a) 起点=终点（同一点击两次/同一像素）；(b) 控制点与起点/终点共线；
   (c) 起点终点零距离。记录工具是阻止、接受还是报错；错误文案/弹窗原文；是否
   产生实体；必要时撤销后重试。
6. 编辑/删除：提交一条合法 conic；双击/右键进入编辑，修改 rho，记录字段与预览；
   按 Delete 删除，记录树/画布变化；执行 undo/redo，记录恢复状态与 undo 粒度。
7. 取消：重新激活工具，创建部分几何后按 Esc/红叉；确认未产生实体或已回滚；
   记录取消后的草图状态。
8. 持久化（若测试文档允许保存）：保存并重开，记录 rho 与曲线是否持久；若不允许
   保存，登记“未采/环境限制”，不得推断。

**选择状态**：草图编辑模式；Conic 工具激活；无其他工具/无预选；退化项每次从空
草图开始；编辑项先选中已提交 conic。记录预选/后选、点击顺序、是否吸附到既有几何。

**预期观察（只记录，不预设结论）**：每个 rho 值是否被接受；接受时的 rho 标签与
曲线外观；拒绝时的错误文案与字段状态；0/负值/空值/非数字行为；退化组合行为；
编辑/删除/undo 后状态；rho 标签是否随提交/取消更新。**不得在本文件预先声明
“rho 合法范围”**。

**需截图/DOM/trace**：
- 每个 rho 值的字段+画布截图（含标签原文）与拒绝态截图/错误提示。
- rho 输入框 DOM（控件名、type、min/max/step/aria 校验属性，若存在）；工具搜索
  结果 DOM。
- 点击/Enter/绿勾/红叉/Delete/undo 的行为 trace。
- 几何 oracle：控制点坐标/rho/bbox/曲线类型（若 UI 可辨）；可导出 DXF/STEP 时
  导出到私有包并记录导出方式与文件类型。

**失败判据（采集失败，不是产品失败）**：无法稳定复现接受/拒绝（UI 卡顿/误点）；
未截到字段状态或错误原文；值输入后未提交就切走；环境/版本未记录；只能凭记忆
补写。出现任一项 → 该子项登记 `blocked-evidence` 候选，重试后再评，不得推断。

**矩阵字段更新（采集+复核后，且只按实际证据）**：
- 新增私有记录 `OS-LIVE-SK-C13-02`（`rowId=SK-C13`）；`types` 只列实际采集到的
  `OS-*`（预期加入 `OS-ERR`；几何复验则保留 `OS-GEO`）。
- `onshapeEvidence.status`：复核前保持 `reviewed`；第二人复核新记录后再决定，
  不得直接写 `accepted`。
- `onshapeEvidence.pointer`：新记录复核后更新为包含新证据的指针；
  `OS-LIVE-SK-C13-01` 不因补采而静默 `superseded`（除非 live 行为变化）。
- `onshapeEvidence.types`：按实际加入 `OS-ERR`；不加入未采集类型。
- `onshapeEvidence.notes`：脱敏写 rho 接受/拒绝结论与失败语义（若确认）。
- `acceptanceStatus`：保持 `not-started`，直到 Owner/ARB 接受。

---

### 3.2 `SK-C20` Text（精确字体列表、表达式求值、失败）

**缺口**：Session 1 只记录默认 Open Sans、250 字符计数、`=1+1`/`=#foo` 被接受但
`=#foo` 画布呈字面文本；精确字体列表/数量未记录；`Test` 是字体名还是文本内容
未区分；真实表达式求值、超限与失败未确认。

**前置**：测试文档新草图；Text 工具可用；单位 mm；先创建/确认一个文档变量
（如 `#foo` = 25 mm）用于表达式测试；字体下拉首次加载预留足够时间。

**人工步骤（按顺序）**：
1. 入口：激活“文本”；记录入口路径、工具提示、激活态、对话框截图。
2. 默认态：记录字体默认值（Open Sans）、Bold/Italic/双向翻转、文本域默认文本、
   字符计数（12/250 等 live 值）、按钮/字段顺序。
3. 精确字体列表：展开字体下拉并等待加载完成；从顶部滚动到底部，分段截图；
   记录字体总数（live 计数）与全部字体名（原文，私有包）。若下拉有搜索框，
   记录搜索行为；不得以“很多字体”代替精确列表。
4. 字体名 vs 文本内容歧义：若列表中存在名为 `Test` 的字体，选中它，并把文本
   内容设为另一个可区分字符串（如 `W0FONT`）；提交后分别记录画布字形、文本
   内容、字体字段值。若不存在名为 `Test` 的字体，明确记录“无此字体，Session 1
   的 Test 推断为文本内容”的 live 依据；不得凭记忆下结论。
5. Bold/Italic 抽样：选首/中/末各若干字体，记录 Bold/Italic 是否可用（启用/
   禁用态）与切换后的字形；不要声明“所有字体都支持”，除非逐项验证。
6. 表达式真实求值：先创建/确认变量 `#foo=25`；在文本域分别输入 `=#foo`、
   `=1+1`、`=#missing`、单独 `=`、70/71 字符表达式；记录：字段接受/拒绝、
   画布显示值 vs 字面文本、是否出现表达式错误、70 字符显示上限与
   “Show expressions”类控件（若存在）。每个用例用新文本或明确撤销，避免叠加。
7. 250 上限：粘贴/输入 249、250、251 字符（含中英文混排时记录计数规则）；记录
   计数、截断/拒绝、错误提示原文；空文本提交；非法字符/不可用字体（若可构造）；
   删除/undo/重开后的行为。
8. 放置/编辑：拖出边界框、提交、双击编辑、删除、undo；记录轮廓几何与区域资格
   （若 UI 可观察）。

**选择状态**：草图编辑模式；Text 工具激活；文本对话框焦点在文本域 vs 画布边界框；
字体下拉展开/收起；表达式测试前变量已存在；记录是否预选实体/边界框。

**预期观察（只记录，不预设结论）**：字体总数与完整列表；字体名/文本内容的实际
对应；每个表达式的接受/拒绝与画布内容；250/70 限制的实际行为与文案；空文本/
缺失字体的失败方式；轮廓/区域行为。表达式语义若在一次上下文中无法判定，改变
上下文（先定义变量/先提交文本）重复并记录；**不得用 Help 或推断代替 live**。

**需截图/DOM/trace**：
- 字体下拉分段截图（含滚动位置）、字体总数；对话框全字段截图。
- 字体下拉 DOM（option/自定义列表项、disabled 属性）；文本域/计数 DOM；表达式
  字段 DOM；错误提示截图。
- 提交/取消/编辑/删除/undo 的行为 trace；250 超限输入 trace。
- 几何 oracle：文本轮廓 bbox/glyph 数（可导出私有证据）；不同字体/样式对比图。

**失败判据**：字体列表加载超时/不完整（不得声称完整；记录部分列表 + 重试计划）；
表达式行为无法稳定复现或上下文无法固定；未截到计数/错误原文；变量无法创建；
环境/版本未记录。→ 该子项登记 `blocked-evidence` 候选；不得用 Help/FreeCAD 补。

**矩阵字段更新**：
- 新增 `OS-LIVE-SK-C20-02`（`rowId=SK-C20`）；`types` 按实际加入 `OS-ERR`，
  字体/默认态补强可保留 `OS-DEF`/`OS-UI`。
- `onshapeEvidence.status`：复核前保持 `reviewed`；不得直接 `accepted`。
- `onshapeEvidence.pointer`：复核后指向新记录/证据包；`-01` 不静默 supersede。
- `onshapeEvidence.types`：只列实际采集类型。
- `onshapeEvidence.notes`：脱敏写字体总数/表达式求值结论/失败语义（若确认）。
- `acceptanceStatus`：保持 `not-started`。

---

### 3.3 `SK-K10` Normal（非法选择、冲突/冗余、undo）

**缺口**：Session 1 只确认 Shift+K 入口与人工成功应用（line 与 spline 法向、
glyph 可见）；非法选择、冲突/冗余、删除/重解、undo/redo、Constraint manager 行
未采集。

**前置**：新草图；创建 line L1、spline S1、line L2、circle C1、point P1；
记录每个实体的选择优先级；确认 Constraint manager 可打开。

**人工步骤（按顺序）**：
1. 入口：通过约束工具栏/搜索激活“法向”，记录 Shift+K 的实际效果、激活态、
   选择提示文案与光标。
2. 合法组合：L1+S1（记录选择顺序：先线后样条/先样条后线两种）；若 UI 允许，
   曲线+平面（如草图平面/外部平面，记录实际可选对象与选择方式）。每次应用后
   记录 glyph 位置/颜色、几何变化、DOF、Constraint manager 行（Type/Status）。
3. 非法组合：两条线、线+点、点+点、仅一个实体、圆+线（若不允许）、样条+样条；
   记录工具是否拒绝、提示文案原文、是否允许继续选择、是否产生约束。
4. 冲突/冗余：在已应用 Normal 的 L1+S1 对上，施加与之不相容的约束（例如对同
   一对施加 Tangent/Perpendicular，或对 L1 施加 Fix）；构造到 Onshape 给出冲突/
   冗余/部分冗余提示为止。记录提示原文、颜色/定位、可选操作（删除/替换/取消/
   转从动，若出现）、对既有约束的影响。若多次尝试仍无法构造，记录尝试组合与
   原因，冲突子项登记 `blocked-evidence` 候选，不得编造。
5. 删除/重解：选中 Normal glyph 或 manager 行删除；记录几何重解、DOF 变化；
   undo/redo；再次打开 manager 确认行消失/恢复。
6. 取消：激活工具但未完成选择时按 Esc；记录取消是否留下选择状态。

**选择状态**：草图编辑模式；无预选 vs 先选后开工具；选择顺序（线→样条、
样条→线）；单选/多选；选中高亮与工具提示。每个组合单独截图，记录“当前选中
实体列表”。

**预期观察（只记录，不预设结论）**：合法组合与 glyph；非法组合的拒绝/提示；
冲突/冗余文案与操作选项；删除/重解/undo 后的状态；manager 行的 Type/Status。
不得凭 Help 推断“哪些组合合法”。

**需截图/DOM/trace**：
- 合法/非法选择状态截图（含选择列表/提示）；应用后 glyph 截图。
- 冲突/冗余提示截图、manager 截图（含列/行）。
- 选择顺序与点击的行为 trace；undo/redo trace。
- DOM：约束工具 UI、manager 表格行/列、错误提示。
- 几何 oracle：DOF 前后、方向/端点坐标、约束 glyph 数。

**失败判据**：冲突无法稳定构造；选择状态无法固定（误选/画布漂移）；未截到
提示原文；manager 无法打开；环境未记录。→ 子项登记 `blocked-evidence` 候选；
其余子项仍可独立采集，不得以部分结果声称整行已补全。

**矩阵字段更新**：
- 新增 `OS-LIVE-SK-K10-02`；`types` 按实际加入 `OS-ERR`（选择/冲突/undo），
  现有 `OS-UI/OS-DEF/OS-BEH` 保留。
- `onshapeEvidence.status`：复核前保持 `reviewed`；不得直接 `accepted`。
- `onshapeEvidence.pointer`：复核后指向新记录；`-01` 不静默 supersede。
- `onshapeEvidence.types`/`notes`：按实际补 `OS-ERR` 与脱敏结论。
- `acceptanceStatus`：保持 `not-started`。

---

### 3.4 `SK-K14` Curvature（非法选择、控制点不足、冲突、undo）

**缺口**：Session 1 只确认 Shift+U 入口与人工成功应用（两条 spline G2、几何
改变、glyph 可见）；非法选择、控制点不足、冲突/冗余、delete/重解、undo/redo、
manager 行未采集。

**前置**：新草图；创建两条共享端点的 spline（控制点足够）、一条只有 2 个控制
点的 spline（若工具允许）、line、circle、point；确认 manager 可打开。

**人工步骤（按顺序）**：
1. 入口：激活“曲率”，记录 Shift+U 实际效果、激活态、选择提示、光标。
2. 合法组合：两条共享端点且控制点足够的 spline；样条+圆锥（若可选）；记录选择
   顺序、glyph、G2 几何变化、DOF、manager 行。
3. 非法/失败：line+line、point+line、控制点不足的 spline、端点不重合/不相切、
   仅一个实体；逐项记录拒绝/提示/是否产生约束。
4. 冲突/冗余：在已应用 Curvature 的样条对上施加不相容约束（如对共享端点施加
   Fix 或额外 Tangent/Equal），直到出现冲突/冗余提示；记录原文、定位、可选项与
   既有约束影响。无法构造则记录尝试并登记冲突子项 blocked 候选。
5. 删除/重解：删除曲率约束，记录几何回退/DOF；undo/redo；manager 行变化。
6. 取消：激活后 Esc；记录选择状态是否清除。

**选择状态**：草图编辑模式；无预选 vs 先选后开工具；顺序（样条→样条/线→样条）；
记录共享端点高亮与选中实体。每个组合独立截图。

**预期观察**：合法组合、glyph、G2 几何变化；非法/控制点不足的提示；冲突文案/
选项；删除/undo 后的状态；manager Type/Status。不得推断“G2 一定成功”或选择规则。

**需截图/DOM/trace**：合法/非法选择截图、glyph/几何前后截图、冲突提示与 manager
截图、选择/undo trace、DOF/端点坐标/曲线形状 oracle。

**失败判据**：控制点不足场景无法构造；冲突无法复现；选择状态不稳定；提示未截到。
→ 子项 blocked 候选；不得以成功路径代替失败路径。

**矩阵字段更新**：新增 `OS-LIVE-SK-K14-02`；按实际加入 `OS-ERR`；`status` 复核前
保持 `reviewed`；`pointer` 复核后更新；`acceptanceStatus` 保持 `not-started`。

---

### 3.5 `SK-K15` Flow（非法选择、控制点不足、冲突、undo、命名/快捷键）

**缺口**：Session 1 只确认入口（搜索无快捷键显示）与人工成功应用（两条 spline
接合处 flow glyph）；控制点不足/非法选择、冲突/冗余、undo/redo、manager 命名、
实际快捷键未采集。

**前置**：新草图；两条控制点足够的 spline、一条控制点不足 spline（若允许）、
line、circle、外部边（若草图中可选）；确认 manager 可打开。

**人工步骤（按顺序）**：
1. 入口/快捷键：通过约束工具栏/搜索激活“草图流”；记录搜索结果是否显示快捷键，
   尝试常见组合（如 Shift+J 等）只作为探测并记录实际结果；记录激活态/提示。
2. 合法组合：两条共享端点且控制点足够的 spline；样条+圆锥；样条+外部边（若
   支持）；记录选择顺序、glyph、G3 几何变化、DOF、manager 行命名（Flow 1/
   Flow 2…）。
3. 非法/失败：控制点不足、端点不重合、偏移/不相切样条、line+line、仅一个实体、
   外部边不支持时；逐项记录拒绝/提示/是否产生约束。
4. 冲突/冗余：在已应用 Flow 的 spline 对上施加不相容约束（如 Fix 共享端点或
   额外 Tangent/Curvature），直到出现冲突/冗余提示；记录原文、定位、可选项与
   既有约束影响。无法构造则记录尝试并登记冲突子项 blocked 候选。
5. 删除/重解：删除 flow 约束，记录几何/DOF；undo/redo；manager 行变化。
6. 取消：激活后 Esc；记录选择状态。

**选择状态**：草图编辑模式；无预选 vs 先选后开工具；选择顺序；共享端点/外部边
高亮；每个组合独立截图。

**预期观察**：合法组合与 glyph；控制点不足/非法组合的提示；冲突文案/选项；
manager Flow 命名；实际快捷键（有/无）；删除/undo 状态。不得推断 G3 或选择规则。

**需截图/DOM/trace**：入口/搜索结果截图（含快捷键有无）、合法/非法选择截图、
glyph/几何前后截图、冲突提示与 manager 截图、选择/undo trace、DOF/端点 oracle。

**失败判据**：控制点不足场景无法构造；冲突无法复现；外部边选择不可用（记录
环境限制）；提示未截到。→ 子项 blocked 候选；成功路径不得代替失败路径。

**矩阵字段更新**：新增 `OS-LIVE-SK-K15-02`；按实际加入 `OS-ERR`；`status` 复核前
保持 `reviewed`；`pointer` 复核后更新；`acceptanceStatus` 保持 `not-started`。

---

## 4. 会话编排

| 项 | 计划 |
|---|---|
| 会话名 | Session 1G（gap capture；不替代 Session 2+ 计划） |
| 分组 | Sitting A：`SK-C13` + `SK-C20`（字体/表达式/rho 风险）；Sitting B：`SK-K10` + `SK-K14` + `SK-K15`（约束选择/冲突/undo） |
| 顺序 | C13 → C20 → K10 → K14 → K15；C20 字体加载若超时，先记录部分+重试，不阻塞其他行 |
| 时长 | 约 4–6 小时（不含复核），可分两次；每 sitting 结束先做私有包完整性检查 |
| 角色 | 1 名操作者（人工画布）；1 名第二复核人（Owner 指定）；Owner/ARB 只做接受裁决 |
| 依赖 | 可访问的 Onshape live 测试文档；私有证据通道；Runbook 前置；无产品代码改动 |
| 风险 | 画布自动化不可靠（改用人工）；字体加载超时；冲突难以构造；locale/版本变化；误操作业务文档（改用副本） |
| 退出标准 | 每个缺口子项在 live 中被稳定观察并留下所需截图/DOM/trace/oracle，或登记 `blocked-evidence` 候选（含原因与重试计划）；第二人复核记录；矩阵只按实际证据更新；`accepted=0` 不变，除非 Owner 另行接受 |

> 退出标准是“可以结束补采会话”的条件，不是“已 accepted/已实现”的声明。

---

## 5. 收尾与校验

1. 每条新证据按 `onshape-evidence-record.schema.json` 建记录：`evidenceId`、
   `rowId`、`status`、`types`、`capturedAt`、`capturedBy`、`environment`、
   `privateArtifactRef`、`summary`；`reviewed` 需 `reviewedBy/reviewedAt`；
   `blocked-evidence` 需 `blockedReason`。
2. 私有包完整性：每个子项至少 1 张关键截图 + DOM 或 trace + 失败路径截图；
   几何 oracle 按可用性记录；脱敏后再归档。
3. 公共矩阵更新只改对应 5 行的 `onshapeEvidence`（status/pointer/types/notes）
   与 `acceptanceStatus`；不写原始证据、不写私有路径。
4. 更新后运行（由 Owner/证据管理员执行）：
   ```bash
   node scripts/parity/verify-onshape-evidence.mjs
   node scripts/parity/verify-phase1-parity-matrix.mjs
   node scripts/parity/build-onshape-w0a-checklist.mjs
   node scripts/parity/build-onshape-w0-queue.mjs
   ```
5. `reviewed` 不等于 `accepted`；`accepted` 需第二人复核 + Owner/ARB 接受；
   `accepted` 也不等于 `F`（仍需玄镜 E0–E5）。
6. 本文件不修改 README/索引；如需登记新文档入链，由 Owner 在文档治理任务中处理。

---

## 6. 不宣称

- 本文件**不创建证据、不改变矩阵状态**；5 行仍为 `reviewed`，`accepted=0`。
- 不宣称 `SK-C13`/`SK-C20`/`SK-K10`/`SK-K14`/`SK-K15` 的缺口已闭、已 accepted、
  已实现或已 1:1。
- 不把 Onshape Help、FreeCAD 或内部惯例当作 live 证据；不以自动化画布点击替代
  人工操作。
- 不宣称 W0-A/W0 完成；不改变 Gate/Stage/release。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。**
