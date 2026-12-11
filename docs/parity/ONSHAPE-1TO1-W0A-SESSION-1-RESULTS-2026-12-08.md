# W0-A Session 1 采集结果（Conic / Text / Normal / Curvature / Flow）

> 状态：**reviewed only（Owner 2026-12-08 确认；无第二人复核）；不是 accepted，不是能力 full，不是 Gate/Stage 进展。**
> 日期：2026-12-08；采集人：`session1-capturer`（opaque）；环境：Onshape
> `cad.onshape.com`、Playwright Chromium、`zh_CN`、mm；文档：用户所有的
> `LubanUIProbe-20261112` Part Studio 2 / Top plane（测试用途）。
> 原始截图/DOM 证据在私有通道 `W0S1-20261208-*`；公共仓不含原始截图/账号/
> 私有路径。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 结果汇总

| 行 | 工具 | 状态 | 证据指针 | 类型 | 复核 |
|---|---|---|---|---|---|
| SK-C13 | Conic（圆锥） | `reviewed` | `OS-LIVE-SK-C13-01` | OS-UI / OS-DEF / OS-BEH / OS-GEO | Owner 2026-12-08 |
| SK-C20 | Text（文本） | `reviewed` | `OS-LIVE-SK-C20-01` | OS-UI / OS-DEF / OS-BEH / OS-GEO | Owner 2026-12-08 |
| SK-K10 | Normal（法向） | `reviewed` | `OS-LIVE-SK-K10-01` | OS-UI / OS-DEF / OS-BEH | Owner 2026-12-08 |
| SK-K14 | Curvature（曲率） | `reviewed` | `OS-LIVE-SK-K14-01` | OS-UI / OS-DEF / OS-BEH | Owner 2026-12-08 |
| SK-K15 | Flow（草图流） | `reviewed` | `OS-LIVE-SK-K15-01` | OS-UI / OS-DEF / OS-BEH | Owner 2026-12-08 |

> 均为 `reviewed`（Owner 2026-12-08 确认，无第二人复核）；**不是 accepted**。
> `acceptanceStatus` 仍 `not-started`；已知缺口（K error/undo、C13 invalid/high rho、
> C20 表达式/精确字体列表）未闭，未 accepted 不得标 `F`。
> **C13 补采**：`OS-LIVE-SK-C13-02`（captured operator trace，非 reviewed/accepted）
> 记录了 rho 范围/静默拒绝/删除+undo/退化；仍缺截图/DOM 与子情况确认。

---

## 2. 观察记录（仅本会话所见；不推断未采项）

### 2.1 Conic（SK-C13）

- 工具搜索：中文名 **圆锥**；描述为“通过定义起点、终点和控制点来绘制椭圆、
  抛物线或双曲线的草图。指定其 rho 值。”
- 创建：人工操作按起点 → 终点 → 控制点创建 conic；画布标签明确显示
  **`Rho 0.5`**，确认本流程**默认 rho=0.5**；曲线在 rho=0.5 时呈抛物线状。
- **rho sweep**：rho=0.3 与 rho=0.7 均被接受，标签更新；0.3 呈较浅的
  椭圆状弧，0.7 呈更弯曲/双曲状弧。截图 `conic-rho-sweep.png`。
- **补采（`OS-LIVE-SK-C13-02`，captured operator trace；非 accepted）**：
  - 仅 **0 < rho < 1** 的值被接受；`1.0`、`2.0`、`2.9`、`3.0`、`10`、`0`、
    负值、空值、非数字均被拒绝。
  - 拒绝是**静默**的：无错误文案/弹窗；绿勾不可点击；曲线不更新。
  - 删除 conic 后 `Ctrl+Z` 能正常恢复。
  - 退化情况也能成功创建；操作者未区分“起点=终点 / 控制点共线 / 起点终点零距离”，
    子情况待确认。
  - 本次未提供截图/DOM；该记录是 operator trace，不是截图证据；无第二人复核，
    **保持 captured、不升 reviewed/accepted**。
- 已捕获截图 `conic-default-rho.png`、`conic-rho-sweep.png`（私有 C13 包）。
- 已补采 operator trace（`OS-LIVE-SK-C13-02`）；仍缺截图/DOM、退化子情况确认、
  第二人复核。新证据不得标 reviewed/accepted；行仍以 `OS-LIVE-SK-C13-01`
  （reviewed）为准。
- 早前 `0.500`/`70°` 标签不作为默认 rho 的依据；默认值以 `Rho 0.5` 为准。
- 后续：确认高值/非法值行为、退化/失败；再评审。

### 2.2 Text（SK-C20）

- 工具搜索：中文名 **文本**；描述“通过绘制界限框来向草图中添加文本。指定
  字体和文本样式。”
- 对话框字段：字体下拉默认 **Open Sans**；Bold/Italic/样式图标；双向翻转
  图标；文本域含本地化默认文本（12/250 字符）；计数 **250** 上限。
- 输入 `W0 Text` 后计数 7/250；绿勾提交后，草图中出现 `W0 Text` 轮廓几何。
- 人工操作报告选择字体 **Test**；提交后的文本内容也为 `Test`，字形呈斜体/倾斜状
  （截图 `manual-text-font-test.png`）。
- 人工操作补充：字体下拉有**很多字体**（未记录精确数量）；大部分字体支持
  **Bold/Italic**，切换后能正常创建文字。该陈述为操作者口述，后续字体下拉
  截图因字体加载超时未取得新原图。
- **不确定**：`Test` 是字体名还是文本内容，或两者相同；当前无法独立区分。
- **表达式**：人工输入 `=1+1` 与 `=#foo` 均被接受并创建文字；但画布上的
  `=#foo` 呈**字面文本**轮廓，未显示数值结果，提示当前上下文可能未求值/字面
  回退。截图 `text-expression-foo.png`。
- **未定论**：表达式求值语义（是否需要已定义变量、`=1+1` 是否字面）需复核/
  live 补采；不在本会话下结论。
- 未采集：精确字体列表/数量、超 250 字符失败、字体缺失/非法字符、阵列/镜像限制。
- 后续：补精确字体列表/真实表达式求值/失败；确认 250 与 70 字符规则。

### 2.3 Normal（SK-K10）

- 工具搜索：**法向**，快捷键 **Shift+K**；描述“使一条曲线和一条直线或者
  一条曲线和一个平面垂直。”
- 已建 line + spline；人工操作成功应用 Normal：直线方向改变、与样条建立法向关系，
  曲线附近出现小型约束 glyph；未观察到错误弹窗。
- 已捕获截图 `normal-applied.png`（私有 K10 包）。
- 未采集：非法选择、冲突/冗余、删除/重解、undo 的精确行为。
- 后续：补 error/undo trace；再评审。

### 2.4 Curvature（SK-K14）

- 工具搜索：**曲率**，快捷键 **Shift+U**；描述“在草图样条或圆锥与周围的
  几何图元之间创建曲率连续的过渡。”
- 人工操作成功应用 Curvature：两条共享端点的 spline 中第二条几何改变，
  接合处出现约束 glyph；未观察到错误弹窗。
- 已捕获截图 `curvature-applied.png`（私有 K14 包）。
- 未采集：非法选择、冲突/冗余、undo 的精确行为。
- 后续：补 error/undo trace；再评审。

### 2.5 Flow（SK-K15）

- 工具搜索：**草图流**；搜索结果未显示快捷键；描述“在草图样条或圆锥与周围
  的几何图元之间，创建流式连续过渡。”
- 人工操作成功应用 Flow：两条 spline 接合处出现新的 flow 约束 glyph；
  未观察到错误弹窗。
- 已捕获截图 `flow-applied.png`（私有 K15 包）。
- 未采集：控制点不足/非法选择、冲突/冗余、undo 的精确行为。
- 后续：补 error/undo trace；确认快捷键/管理器命名。

---

## 2.6 Session 1b 尝试（同日）

- 新建 scratch 草图，创建 line + 两条 spline，尝试 Normal/Curvature/Flow 的选择/应用。
- 结果：**apply/glyph/失败未确认**；画布选择/连接状态导致点击未稳定命中，未捕获
  到约束 glyph 或错误提示。未把任何 K 行升级为 OS-BEH/OS-ERR。
- Conic rho 编辑/分类、Text 字体列表/表达式/失败仍未采集。
- 临时草图已取消（未保留几何）；原始尝试截图在私有 support 目录。
- Session 1c 再次尝试 Shift+K/搜索激活；快捷键未在画布注册，工具激活/多选仍未
  稳定，apply/glyph 仍未确认；临时草图再次取消。
- Session 1d 尝试直接点击工具栏图标失败（命中错误图标并触发撤销），未产生
  可用约束证据；临时草图取消。自动化画布交互不作为可靠采集方式。
- **人工操作成功**：Normal 已应用（line 变为与 spline 法向、glyph 可见），
  K10 升级为 captured（OS-UI/OS-DEF/OS-BEH）；Curvature 已应用（两条 spline
  G2、几何改变、接合处 glyph），K14 升级为 captured（OS-UI/OS-DEF/OS-BEH）。
- Flow 已应用（两条 spline 接合处出现 flow glyph），K15 升级为 captured
  （OS-UI/OS-DEF/OS-BEH）。
- K10/K14/K15 均经 Owner 确认；状态 reviewed，仍不得标 accepted（缺 error/undo）。

---

## 3. 证据与边界

- 原始截图/交互证据存私有通道 `W0S1-20261208-C13/C20/K10/K14/K15`；公共仓
  不放原始截图/DOM/账号/私有路径。
- 本会话只证明“入口/默认/描述/部分创建行为”存在；**不证明**完整 1:1 行为、
  失败语义、求解结果或能力 full。
- 未修改任何产品代码；未改 Gate/Stage/release。
- 测试文档 `LubanUIProbe-20261112` Part Studio 2 中的本轮临时草图已取消；
  未提交/未发布。

---

## 4. 下一步

1. **Owner 已确认** 5 行证据（2026-12-08，无第二人复核）；状态为
   `reviewed`，**不是 accepted**。
2. **2026-12-08 Owner 指示停止补采**：K10/K14/K15/C20 不再逐项采集。Owner
   观察：合理操作均成功；不合理操作直接拒绝、无可读提示。该观察是一般行为
   说明，不是逐行 OS-ERR/字体/表达式证据；相关行保持 `reviewed`，不升 accepted。
   Conic 已有 `OS-LIVE-SK-C13-02` operator trace（0<rho<1、静默拒绝、
   delete+undo、退化成功），仍缺截图/DOM、退化子情况与第二人复核。
3. 按 C1，未 accepted 仍不得标 `F`；若要进入实现，需另行满足 accepted 或显式
   修改条件（Owner 决定）。
4. 运行：
   ```bash
   node scripts/parity/verify-onshape-evidence.mjs
   node scripts/parity/verify-phase1-parity-matrix.mjs
   node scripts/parity/build-onshape-w0a-checklist.mjs
   node scripts/parity/build-onshape-w0-queue.mjs
   ```
   当前：`reviewed=5`、`not-collected=140`、`accepted=0`。

---

## 5. 不宣称

- 不宣称 Session 1 行已 accepted/已实现；仅 Owner-reviewed。
- 不宣称 Conic/Text/Normal/Curvature/Flow 完成或 1:1。
- 不宣称 W0-A/W0 完成；仅 5 行 reviewed。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
