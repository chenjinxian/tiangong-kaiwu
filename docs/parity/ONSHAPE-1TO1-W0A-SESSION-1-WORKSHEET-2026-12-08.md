# W0-A Session 1 Worksheet（Conic / Text / Normal / Curvature / Flow）

> 状态：**Session 1 已执行；结果为 Owner-reviewed（非 accepted）；本 worksheet
> 不是证据、不是批准、不是实现授权。**
> 用途：在 Owner 已确认可执行 W0（D-R8）后，执行 W0-A 最高不确定度的 5 行；
> 原始证据留私有通道，公共矩阵只写脱敏状态/指针。
> 规则：禁止伪造/推断/用 FreeCAD 或 Help 补洞；无法采集登记 `blocked-evidence`。
> 相关：`ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`、
> `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、`onshape-evidence-record.schema.json`。

---

## 0. 会话元数据（填写）

| 字段 | 值 |
|---|---|
| 日期/时间（UTC） | 2026-12-08 |
| 采集人（opaque） | session1-capturer |
| 复核人（opaque） | owner（Owner 确认；无第二人复核） |
| Onshape surface/版本 | cad.onshape.com（版本未记录） |
| 浏览器/版本 | Playwright Chromium（版本未记录） |
| 语言/区域 | zh_CN |
| 单位 | mm |
| 文档/Part Studio（脱敏 ID） | LubanUIProbe-20261112 / Part Studio 2 / Top plane |
| 私有证据包 ID | W0S1-20261208-C13/C20/K10/K14/K15 |
| 备注 | 自动化画布交互不稳定，K 行改为人工操作采集；原始截图在私有通道 |

> `privateArtifactRef` 只填不透明 ID（字母数字/._-），不得写 URL/绝对路径/账号/
> token/邮箱。本 worksheet 留在公共仓，不附原始截图/DOM。

---

## 1. 采集前检查

- [ ] 已固定文档、单位、body/零件状态、选择状态、权限、语言。
- [ ] 已打开矩阵行与 Onshape Help 对应页（Help 只作 secondary）。
- [ ] 已准备私有目录 `<rowId>/<evidenceId>/`。
- [ ] 已知失败路径（非法选择/退化/不支持模式），不只采成功路径。
- [ ] 已记录 Onshape 版本/环境；未记录不得标 captured。

---

## 2. 逐行脚本

### 2.1 `SK-C13` Conic

- 必采类型：`OS-UI` / `OS-DEF` / `OS-BEH` / `OS-ERR` / `OS-GEO`
- 建议证据 ID：`OS-LIVE-SK-C13-01`
- 入口：Sketch Tools → Conic；记录图标/快捷键/工具提示/激活态。
- 默认态：rho 字段默认/单位/是否先输入；起点/终点/控制点选择顺序。
- 行为：
  - [ ] 起点→终点→控制点；rho 未提前输入时是否自动弹字段。
  - [ ] rho >0.5（双曲）、=0.5（抛物）、<0.5（椭圆）各一条预览/结果。
  - [ ] 拖动控制点/rho 的预览变化；取消/重进编辑。
  - [ ] 退化（共线/重合点）、rho 非法、无解时的错误提示。
  - [ ] 完成后的约束/尺寸自动生成（若有）；删除/undo。
- 几何 oracle：控制点/rho/曲线类型/bbox；导出私有证据。
- FreeCAD 缺口：FreeCAD 无等价 conic kind；**不得用 FreeCAD 补**。
- 复核字段：默认 rho/分类阈值/字段顺序/失败文案。

### 2.2 `SK-C20` Text

- 必采类型：`OS-UI` / `OS-DEF` / `OS-BEH` / `OS-ERR` / `OS-GEO`
- 建议证据 ID：`OS-LIVE-SK-C20-01`
- 入口：Sketch Tools → Text；记录工具提示/激活态。
- 默认态：字体/大小/粗体/斜体/双向翻转/预览/Convert to expression/
  Convert to text；文本框拖出方式。
- 行为：
  - [ ] 单行/多行文本；250 字符上限与超限提示。
  - [ ] 字体切换、粗体/斜体、双向翻转的几何/预览。
  - [ ] `=#`/表达式拼接；表达式显示 70 字符上限/Show expressions 复位。
  - [ ] 文本作为草图实体：标注/约束/拉伸；草图内不可阵列/镜像（验证）。
  - [ ] 字体缺失/非法字符/空文本的失败。
  - [ ] 删除/undo/重开；轮廓/Region eligibility（若可观察）。
- 几何 oracle：文本轮廓/bbox/glyph 数（可导出私有证据）。
- 依赖：字体/字形引擎尚未选型；本行只采 Onshape live，不承诺实现。
- 复核字段：字体/字符限制/表达式限制/失败文案。

### 2.3 `SK-K10` Normal

- 必采类型：`OS-UI` / `OS-DEF` / `OS-BEH` / `OS-ERR`
- 建议证据 ID：`OS-LIVE-SK-K10-01`
- 入口：约束菜单 Normal（Shift+k）；记录图标/快捷键/激活态。
- 选择输入：线+曲线；曲线+平面；记录可选/不可选实体、顺序、预选/后选。
- 行为：
  - [ ] 合法线+曲线；合法曲线+平面；glyph/位置/颜色。
  - [ ] 非法选择（两条线/点等）的拒绝/提示。
  - [ ] 与已有约束冲突/冗余的提示；删除/重解。
  - [ ] undo/redo；Constraint manager 中的 Type/Status 表现。
- 复核字段：选择规则/快捷键/glyph/冲突文案。

### 2.4 `SK-K14` Curvature

- 必采类型：`OS-UI` / `OS-DEF` / `OS-BEH` / `OS-ERR`
- 建议证据 ID：`OS-LIVE-SK-K14-01`
- 入口：约束菜单 Curvature（Shift+u）；记录激活态。
- 选择输入：样条/圆锥 + 周边几何；合法/非法组合。
- 行为：
  - [ ] G2 连续建立后的 glyph/曲线形状/DOF。
  - [ ] 非样条/控制点不足/不连续时的失败。
  - [ ] 删除/重解/undo；Constraint manager 表现。
- 复核字段：G2 语义/选择限制/失败文案。

### 2.5 `SK-K15` Flow

- 必采类型：`OS-UI` / `OS-DEF` / `OS-BEH` / `OS-ERR`
- 建议证据 ID：`OS-LIVE-SK-K15-01`
- 入口：约束菜单 Flow（文档无快捷键）；记录实际快捷键/激活态。
- 选择输入：两曲线；草图曲线+外部边；一条须控制点足够的样条/圆锥。
- 行为：
  - [ ] G3 建立后的 glyph/形状/DOF。
  - [ ] 控制点不足/偏移样条/外部边不支持时的失败。
  - [ ] Constraint manager 中 Flow 1/Flow 2… 命名。
  - [ ] 删除/重解/undo。
- 复核字段：G3 语义/选择限制/管理器命名/失败文案。

---

## 3. 采集结果（每行填写；未采集保持空）

| 行 | 证据 ID | status | types | 关键结论 | 失败/边界 | 私有包 ID | 复核人 | 复核日期 |
|---|---|---|---|---|---|---|---|---|
| SK-C13 | OS-LIVE-SK-C13-01 | reviewed | OS-UI/OS-DEF/OS-BEH/OS-GEO | 圆锥工具；人工 3 点击创建；默认 rho=0.5；0.3/0.7 接受且形状不同 | 高值/非法 rho（2.9）未确认；degenerate/undo 未采 | W0S1-20261208-C13 | Owner | 2026-12-08 |
| SK-C20 | OS-LIVE-SK-C20-01 | reviewed | OS-UI/OS-DEF/OS-BEH/OS-GEO | 文本默认 Open Sans/250；多字体、多数支持 Bold/Italic；`=1+1`/`=#foo` 接受但 `=#foo` 画布字面 | 精确字体列表/真实表达式求值/失败未采 | W0S1-20261208-C20 | Owner | 2026-12-08 |
| SK-K10 | OS-LIVE-SK-K10-01 | reviewed | OS-UI/OS-DEF/OS-BEH | 法向 Shift+K；人工应用成功：line 变法向、glyph 可见 | 非法选择/冲突/undo 未采 | W0S1-20261208-K10 | Owner | 2026-12-08 |
| SK-K14 | OS-LIVE-SK-K14-01 | reviewed | OS-UI/OS-DEF/OS-BEH | 曲率 Shift+U；人工应用成功：两条 spline G2、几何改变、glyph 可见 | 非法选择/冲突/undo 未采 | W0S1-20261208-K14 | Owner | 2026-12-08 |
| SK-K15 | OS-LIVE-SK-K15-01 | reviewed | OS-UI/OS-DEF/OS-BEH | 草图流；人工应用成功：接合处出现 flow glyph；搜索无快捷键显示 | 控制点不足/非法选择/冲突/undo/快捷键未采 | W0S1-20261208-K15 | Owner | 2026-12-08 |

> 2026-12-08 Session 1 实际结果：5 行 `reviewed`（Owner 确认，无第二人复核）、
> **0 accepted**；已知缺口未闭（K error/undo、C13 invalid/high rho、C20
> 表达式语义/精确字体列表）。详细观察/缺口见
> `ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`。
> status 只能填 `captured/reviewed/accepted/blocked-evidence`；`accepted` 需第二人
> 复核；`blocked-evidence` 需原因（permission/rate-limit/session/mobile-only/
> doc-missing/other）。不得填 `accepted` 而无复核。

---

## 4. 会话收尾

- [ ] 每行私有包完整（DOM/截图/trace/oracle/导出，脱敏）。
- [ ] 证据记录符合 `onshape-evidence-record.schema.json`。
- [ ] 公共矩阵只更新对应行的 `onshapeEvidence`（status/pointer/types；
      blocked 加 blockedReason）与 `acceptanceStatus`。
- [ ] 运行：
  ```bash
  node scripts/parity/verify-onshape-evidence.mjs
  node scripts/parity/verify-phase1-parity-matrix.mjs
  node scripts/parity/build-onshape-w0a-checklist.mjs
  node scripts/parity/build-onshape-w0-queue.mjs
  ```
- [ ] 未复核行不标 `accepted`；未 accepted 不标 `F`。
- [ ] 更新本 worksheet 的 §3；不把原始证据复制到公共仓。

---

## 5. 不宣称

- 本 worksheet 不创建证据；Session 1 结果已写回矩阵，5 行为 `reviewed`、
  **0 accepted**。
- 不宣称 Conic/Text/Normal/Curvature/Flow 已实现或已验收。
- 不宣称 W0-A 完成；这是 Session 1 的 5 行。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。
