# W0-A Onshape 1:1 草图证据会话计划（2026-12-08）

> 状态：**Proposed planning；不是证据、不是复核、不是 accepted、不是批准、不是实现授权。**
> 范围：覆盖 W0-A 剩余 **64 行**（`SK-*` 共 70 行，减去 Session 1 已 `reviewed`
> 的 5 行：`SK-C13`、`SK-C20`、`SK-K10`、`SK-K14`、`SK-K15`；另新增 `SK-K18`
> 1 行 not-collected 尚未并入本计划会话，待并入 S5/S6 或新增会话）。这 5 行的缺口
> 由 `ONSHAPE-1TO1-W0A-SESSION-1-GAP-CAPTURE-2026-12-08.md` 单独补采，本文件不
> 重复、也不升级其状态。
> 依据：`docs/parity/phase1-parity-matrix.json`、
> `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`。
> 规范：Onshape live 1:1；Help 只作补充；FreeCAD 只作实现参考。
> **本文件不创建证据、不改变任何矩阵行状态；所有行状态仍为 `not-collected`。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 覆盖与计数（只读）

| 家族 | 矩阵行数 | Session 1 reviewed | 本计划行数 | 会话 |
|---|---:|---:|---:|---|
| 草图创建实体 | 21 | 2（`SK-C13`/`SK-C20`） | 19 | S2、S3 |
| 草图编辑工具 | 10 | 0 | 10 | S4 |
| 草图约束 | 18 | 3（`SK-K10`/`SK-K14`/`SK-K15`） | 14 | S5、S6 |
| 草图尺寸 | 10 | 0 | 10 | S7 |
| 草图诊断/生命周期 | 11 | 0 | 11 | S8 |
| **合计** | **70** | **5** | **64** | **7 会话** |

- 当前矩阵事实：`reviewed=5`、`not-collected=140`、`accepted=0`。
- 本计划 64 行全部 `not-collected`；任何行都不因“已排期”而视为已采集。
- 新增 `SK-K18`（Quadrant）为第 65 个 not-collected 行，尚未排入 S2–S8；
  需并入 S5/S6 或新增会话后再采集。
- 计划完成后仍需逐行第二人复核；只有 Owner/ARB 接受的证据才可支撑 `F`，且
  仍需玄镜 E0–E5。

---

## 2. 角色、前置与标准脚本

### 2.1 角色与记录约定

| 角色 | 职责 | 约束 |
|---|---|---|
| 采集人 | 人工执行 live 脚本，产出私有原始证据 | 不负责最终 accepted；不自动化画布猜测 |
| 第二复核人 | 按行核对字段/默认/禁用/失败/undo | Owner 指定；与采集人不同；同人须登记 `single-person-risk` |
| Owner/ARB | 接受/拒绝、blocked-evidence 裁决 | 不代替复核记录 |
| 证据管理员 | 私有包归档、脱敏指针、矩阵 JSON 更新 | 不修改原始证据 |

> 表中“复核”列 `第二人*` 表示：第二复核人（Owner 指定）；若采集人=复核人，
> 必须在该行记录 `single-person-risk`，不得默认视为已复核。

### 2.2 每会话固定前置

1. 测试文档 + Part Studio + Top plane；单位 mm；locale 主采 zh_CN（关键文案可
   en-US 抽查）；记录 Onshape surface、浏览器/版本、locale、units。
2. 使用可丢弃副本；不操作业务/共享文档；不 commit/push；不上传客户数据。
3. 私有包占位 `W0A-S<n>-<rowId>-<NN>`（不透明 ID，不是路径）；原始截图/DOM/
   trace/DXF 只进私有通道。
4. 每行先记录基线（实体、选择、DOF、约束/尺寸），再执行主路径和至少一个失败/
   边界路径；不得只采成功路径。
5. Onshape Help/FreeCAD 不得替代 live；冲突时 live 优先并登记
   conflict/resolution。
6. 无法采集登记 `blocked-evidence` 候选（原因/重试/替代），不得推断。

### 2.3 标准脚本（每行按所属脚本执行，再叠加行内要点）

- **CR（创建脚本）**：工具入口/快捷键 → 光标/提示/构造模式 → 按 Onshape 点击
  序列创建 → 预览 → 完成/取消 → 重编辑/删除 → 自动约束/尺寸 → DOF/坐标。
- **ED（编辑脚本）**：工具入口 → 选择顺序 → 可接受/拒绝实体 → 预览 → 应用 →
  undo/redo → 不支持类型提示 → 几何/DOF 变化。
- **CS（约束脚本）**：入口/快捷键 → 合法组合与顺序 → glyph → Constraint manager
  行（Type/Status）→ 非法组合提示 → 冲突/冗余 → 删除/重解 → undo/redo。
- **DM（尺寸脚本）**：拾取序列 → 值输入（单位/负值/表达式）→ 放置 → 驱动/从动
  → 公差/精度（若 UI 暴露）→ 过定义 → undo。
- **DG（诊断脚本）**：状态/颜色/图标/面板 → 选择联动 → 修复/转从动 → 冲突定位
  → undo/取消 → 重开。

> 以上脚本是采集顺序，不是证据；每步至少一个 `OS-*` 证据。

---

## 3. 会话总览

| 会话 | 行数 | 目标 | 依赖 | 时长（规划） | 主要风险 | 退出标准（未来条件） |
|---|---:|---|---|---|---|---|
| S2 | 7 | 基础创建：线/矩形/圆 | Runbook 前置；无 | 约 1.5 人日 | 自动推断/吸附干扰；零长度退化 | 7 行按 CR 采集主路径+失败路径+oracle；私有包完整；第二人复核 |
| S3 | 12 | 曲线创建：椭圆/椭圆弧/弧/多边形/样条/Bezier/控制点/点/槽 | S2 基线草图 | 约 2.5 人日（可拆两次 sitting） | 椭圆/椭圆弧选择序列；样条阶数/手柄；多边形默认边数 | 12 行按 CR 采集；退化/失败路径齐全；oracle 可复核 |
| S4 | 10 | 编辑工具：Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/Pattern/Transform/Use-Project | S2–S3 几何 | 约 2 人日 | 破坏性操作；Pattern/Transform 参数化关系；Use/Project 外部引用 | 10 行按 ED；每行 undo + 不支持类型提示；oracle 完整 |
| S5 | 7 | 约束 A：Coincident/Concentric/Parallel/Tangent/Horizontal/Vertical/Perpendicular | S2–S3；Baseline 草图 | 约 1.5 人日 | 选择顺序/冲突构造；glyph 定位 | 7 行按 CS；合法+非法+冲突+undo；manager 行记录 |
| S6 | 7 | 约束 B：Equal/Midpoint/Pierce/Symmetric/Fix/Auto inference/Intersection | S5 + S2–S3 | 约 2 人日 | 自动推断设置/Shift 抑制；Pierce 外部引用；Intersection 无交点 | 7 行按 CS；推断/外部引用/失败路径明确；oracle 完整 |
| S7 | 10 | 尺寸：线性/角度/半径/直径/弧长/样条点距/草图到面/中心线/变体/驱动从动规则 | S2–S3 | 约 2 人日 | 9 类尺寸的负值/单位/表达式规则；过定义自动转从动 | 10 行按 DM；驱动/从动+失败+单位/负值；oracle 完整 |
| S8 | 11 | 诊断：DOF/管理器/Profile inspector/冲突/推断/拖拽/accept-as-driven/会话 undo/变量/外部引用/v2 参照 | S4–S7 | 约 2.5 人日 | 拖拽求解/外部引用/变量 scope；G11 仅 Onshape 参照 | 11 行按 DG；状态/冲突/undo/变量/引用均有 live 证据或 blocked 裁决 |

> 时长是规划估算（含采集与私有包整理，不含 Owner 接受窗口），不是承诺。
> S3 为 12 行（区间上限），建议拆 S3a（椭圆/弧/多边形）与 S3b（样条/Bezier/
> 控制点/点/槽）两次 sitting；S2/S5/S6 为 7 行，按工具族边界不强行合并，仍属
> “约 8–12 行/会话”的近似范围。

---

## 4. 逐会话计划

### 4.1 Session S2 — 基础创建（7 行）

**目标**：采集线族、矩形族、圆族的入口/默认/点击序列/自动约束/退化。
**依赖**：Runbook 前置；可丢弃测试文档。**时长**：约 1.5 人日。
**风险**：自动推断/吸附改变点击序列；零长度退化不易稳定复现；locale 文案差异。
**退出标准**：7 行均有 CR 主路径 + 至少一个失败/退化 + 几何 oracle + 私有包 +
第二人复核记录；或登记 `blocked-evidence` 候选。不得宣称已 accepted。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-C01` | Line | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；mm；无预选 | CR：激活 Line→记录光标/提示/构造模式→点击起点/终点→预览→Esc 取消→再画一条链式线→完成→重编辑端点；记录吸附/自动约束 | 零长度双击；同点重复；取消；贴端点推断；删除/undo | 端点坐标/线长/方向/自动约束数/DOF；DXF（私有） | `W0A-S2-SK-C01-01` | 第二人* | not-collected |
| `SK-C02` | Midpoint line | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活 Midline→第一次点定中点→第二次拉端点→预览对称→完成→重编辑中点/端点；记录与普通线的差异 | 零长度；中点拖到端点；取消 | 中点/端点坐标/对称性/DOF | `W0A-S2-SK-C02-01` | 第二人* | not-collected |
| `SK-C03` | Rectangle (corner) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活→两个对角点→预览→完成→重编辑角点；记录自动 H/V 约束/尺寸 | 同点；负宽高方向；取消 | 4 线/4 角坐标/自动约束/尺寸/DOF | `W0A-S2-SK-C03-01` | 第二人* | not-collected |
| `SK-C04` | Center rectangle | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活→中心点→角点→预览→完成→重编辑；记录中点/对称自动约束 | 零宽/零高；取消 | 4 线+中心点/坐标/自动约束/DOF | `W0A-S2-SK-C04-01` | 第二人* | not-collected |
| `SK-C05` | Aligned rectangle | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活→第一边两点→宽度点→预览→完成→重编辑；记录实际三点序列与角度 | 三点共线；零宽；取消 | 4 线/角坐标/角度/自动约束/DOF | `W0A-S2-SK-C05-01` | 第二人* | not-collected |
| `SK-C06` | Circle (center) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活→圆心→半径点→预览→完成→重编辑半径；记录直径/半径显示 | 零半径；圆心/半径点重合；取消 | 圆心/半径/直径/DOF；DXF | `W0A-S2-SK-C06-01` | 第二人* | not-collected |
| `SK-C07` | Circle (3-point perimeter) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S2 草图；无预选 | CR：激活→圆周三点→预览→完成→重编辑；记录三点顺序与预览 | 三点共线；两点重合；取消 | 圆心/半径/三点坐标/DOF | `W0A-S2-SK-C07-01` | 第二人* | not-collected |

---

### 4.2 Session S3 — 曲线创建（12 行）

**目标**：采集椭圆/椭圆弧/三类弧/多边形/样条/Bezier/控制点/点/槽的选择序列、
默认、退化与编辑；这些是 FreeCAD 无等价或不等价的重点。
**依赖**：S2 基线草图。**时长**：约 2.5 人日（建议拆 S3a 椭圆/弧/多边形、
S3b 样条/Bezier/点/槽）。**风险**：椭圆与椭圆弧序列易混；样条阶数/手柄/闭合；
多边形默认边数与内接/外切差异；槽模式多。
**退出标准**：12 行 CR 主路径 + 退化/失败 + oracle + 私有包 + 第二人复核；无等价
行仍有 live 证据或 blocked 裁决。不得以 FreeCAD 行为替代。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-C08` | Ellipse | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→记录实际序列（中心/长轴端点/短轴点，按 live）→预览→完成→重编辑长/短轴；记录默认轴与约束 | 零轴；焦点重合；长短轴反转；取消 | 中心/长短轴/焦点/DOF；DXF | `W0A-S3-SK-C08-01` | 第二人* | not-collected |
| `SK-C09` | Elliptical arc | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→按 live 记录中心/轴/端点/方向序列→预览→完成→重编辑端点/方向；记录参数范围 | 零轴；端点重合；方向反转；取消 | 端点/轴/方向/角度/DOF | `W0A-S3-SK-C09-01` | 第二人* | not-collected |
| `SK-C10` | Arc (3-point) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→起点→终点→弧上第三点→预览→完成→重编辑；记录方向 | 三点共线；点重合；取消 | 圆心/半径/端点/方向/DOF | `W0A-S3-SK-C10-01` | 第二人* | not-collected |
| `SK-C11` | Center arc | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→圆心→起点→终点→方向→预览→完成→重编辑 | 零半径；起终点重合；取消 | 圆心/半径/端点/角度/DOF | `W0A-S3-SK-C11-01` | 第二人* | not-collected |
| `SK-C12` | Tangent arc | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；已有端点 | CR：从既有端点开始→沿切线拖出→第二点→完成→重编辑；记录切线参考 | 无切线参考；端点未共享；取消 | 切点/端点/半径/相切约束/DOF | `W0A-S3-SK-C12-01` | 第二人* | not-collected |
| `SK-C14` | Polygon (inscribed) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→记录默认边数→中心→顶点→边数/旋转输入→预览→完成→重编辑 | 边数<3；极大边数；零半径；取消 | 边数/顶点坐标/内接构造/DOF | `W0A-S3-SK-C14-01` | 第二人* | not-collected |
| `SK-C15` | Polygon (circumscribed) | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→中心→边中点→边数/旋转→预览→完成→重编辑；记录外切构造 | 边数<3；零半径；取消 | 边数/外切构造/顶点坐标/DOF | `W0A-S3-SK-C15-01` | 第二人* | not-collected |
| `SK-C16` | Spline | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→逐个控制点→预览→完成→拖手柄/重编辑；记录阶数/控制点/闭合选项 | 控制点不足；闭合冲突；自交；取消 | 控制点/阶数/闭合/切线/DOF；DXF | `W0A-S3-SK-C16-01` | 第二人* | not-collected |
| `SK-C17` | Bezier | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→记录 Onshape Bezier 规则（阶/控制点上限）→创建→完成→编辑；与样条对比 | 超阶；闭合限制；控制点不足 | 控制点/阶数/坐标/DOF | `W0A-S3-SK-C17-01` | 第二人* | not-collected |
| `SK-C18` | Spline control point | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：入口→记录与普通样条差异（直接控制点/通过点）→创建→编辑；记录模式切换 | 控制点不足；模式切换失败 | 控制点/阶数/坐标/DOF | `W0A-S3-SK-C18-01` | 第二人* | not-collected |
| `SK-C19` | Point | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→点击→完成→约束/尺寸→重编辑；记录构造/吸附 | 重合点；取消 | 坐标/构造状态/DOF | `W0A-S3-SK-C19-01` | 第二人* | not-collected |
| `SK-C21` | Slot | OS-UI / OS-DEF / OS-BEH / OS-GEO | S3 草图；无预选 | CR：激活→记录模式列表（直线/中心到中心/弧/线链/整圆，按 live）→按模式选择→默认宽度→预览→完成→编辑 | 零宽；退化路径；模式切换；取消 | 轮廓坐标/宽度/圆弧半径/DOF；DXF | `W0A-S3-SK-C21-01` | 第二人* | not-collected |

---

### 4.3 Session S4 — 编辑工具（10 行）

**目标**：采集 10 个编辑工具的选择顺序、可接受/拒绝实体、预览、应用、undo 与
不支持类型提示；重点 Pattern/Transform 是否保持参数化关系、Use/Project 的外部
引用。
**依赖**：S2–S3 生成的几何（线/圆/弧/样条/槽）。**时长**：约 2 人日。
**风险**：破坏性操作；Pattern/Transform 的实例关系易误读；Use/Project 需要
3D 模型边/面；选择顺序严格。
**退出标准**：10 行均有 ED 主路径 + 边界/失败 + undo + oracle + 私有包 + 第二人
复核；Pattern/Transform 明确记录是否为参数化关系，不以 FreeCAD 独立副本替代。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-E01` | Trim | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有交点/边界 | ED：激活→选择被修剪段/边界→预览→点击完成→undo；记录可修剪/不可修剪 | 无交点；闭合环；点/约束；取消 | 实体数/端点/线长/DOF | `W0A-S4-SK-E01-01` | 第二人* | not-collected |
| `SK-E02` | Extend | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有边界 | ED：激活→选择靠近端点的实体→选择/自动最近边界→预览→完成→undo | 无边界；无法延伸；圆弧；取消 | 端点/长度/DOF | `W0A-S4-SK-E02-01` | 第二人* | not-collected |
| `SK-E03` | Split | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有点/线 | ED：激活→选择实体+分割点/线（按 live）→预览→完成→undo | 点不在实体上；闭合实体；取消 | 实体数/端点/DOF | `W0A-S4-SK-E03-01` | 第二人* | not-collected |
| `SK-E04` | Offset | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有链/环 | ED：激活→选择链/环→距离/方向/端帽（按 live）→预览→完成→undo | 零/负距离；自交；开放链；取消 | 偏移距离/实体数/坐标/DOF | `W0A-S4-SK-E04-01` | 第二人* | not-collected |
| `SK-E05` | Fillet | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有相邻实体 | ED：激活→选择两条实体→半径→预览→完成→undo | 平行线；零半径；半径过大；不相邻；取消 | 圆弧半径/切点/实体数/DOF | `W0A-S4-SK-E05-01` | 第二人* | not-collected |
| `SK-E06` | Chamfer | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有相邻实体 | ED：激活→选择两条实体→距离/角度/等距（按 live）→预览→完成→undo | 平行；零距离；过大；不相邻；取消 | 切角长度/角度/实体数/DOF | `W0A-S4-SK-E06-01` | 第二人* | not-collected |
| `SK-E07` | Mirror | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有实体+镜像线 | ED：激活→选择实体→选择镜像线→copy/keep 选项（按 live）→完成→undo | 无镜像线；选到镜像线；约束冲突 | 实体数/坐标对称性/DOF | `W0A-S4-SK-E07-01` | 第二人* | not-collected |
| `SK-E08` | Linear/Circular Pattern | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有实体 | ED：激活→线性/圆周→选择实体/方向/中心→count/spacing/angle/closed→预览→完成→编辑实例→undo；记录 >10 预览规则与实例关系 | count 0；负间距；选到实例；取消 | 实例数/位置/参数化关系/DOF | `W0A-S4-SK-E08-01` | 第二人* | not-collected |
| `SK-E09` | Transform (move/rotate/scale) | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有实体 | ED：激活→move/rotate/scale→选择实体→基点/轴/比例→copy/原对象→完成→undo | 零/负比例；选点；取消 | 坐标/角度/比例/实体数/DOF | `W0A-S4-SK-E09-01` | 第二人* | not-collected |
| `SK-E10` | Use/Project | OS-UI / OS-BEH / OS-ERR / OS-GEO | S4 草图；有 3D 模型边/面 | ED：Use→选模型边/面→转换；Project→选边/面→投影选项→完成→来源更新/缺失；记录引用状态 | 无 3D 参考；不可投影；断链；取消 | 生成实体数/坐标/引用状态/DOF | `W0A-S4-SK-E10-01` | 第二人* | not-collected |

---

### 4.4 Session S5 — 约束 A（7 行）

**目标**：采集 7 个基础约束的合法/非法选择、glyph、manager 行、冲突/冗余、
删除/重解、undo；不涉及 normal/curvature/flow（已由 Session 1 + 缺口脚本覆盖）。
**依赖**：S2–S3 的线/圆/弧/样条/点。**时长**：约 1.5 人日。
**风险**：选择顺序严格；冲突构造需要可控过约束；glyph 位置易被遮挡。
**退出标准**：7 行均有 CS 合法+非法+冲突+undo、manager 行、oracle、私有包、
第二人复核；无法构造冲突的子项登记 blocked 候选，不得编造。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-K01` | Coincident | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；点/线/曲线 | CS：激活→点+点/点+线/点+曲线→glyph→manager→非法组合→冲突→删除/undo | 两点不共面；选曲线自身；已重合 | DOF/glyph/manager Type-Status | `W0A-S5-SK-K01-01` | 第二人* | not-collected |
| `SK-K02` | Concentric | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；圆/弧/椭圆 | CS：激活→圆+圆/弧+弧/椭圆（按 live）→glyph→manager→非法→冲突→undo | 线+圆；点；已同心 | DOF/glyph/manager | `W0A-S5-SK-K02-01` | 第二人* | not-collected |
| `SK-K03` | Parallel | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；两条线 | CS：激活→线+线→glyph→manager→非法→冲突→undo | 曲线/点；同线；已平行 | DOF/glyph/manager | `W0A-S5-SK-K03-01` | 第二人* | not-collected |
| `SK-K04` | Tangent | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；线/圆/弧/样条 | CS：激活→线+圆/圆+圆/弧+线/样条（按 live）→glyph→manager→非法→冲突→undo | 不相交；内部；点；已相切 | DOF/glyph/manager | `W0A-S5-SK-K04-01` | 第二人* | not-collected |
| `SK-K05` | Horizontal | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；线/点 | CS：激活→线/两点/多点→glyph→manager→非法→冲突→undo | 曲线；单点；已水平 | DOF/glyph/manager | `W0A-S5-SK-K05-01` | 第二人* | not-collected |
| `SK-K06` | Vertical | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；线/点 | CS：激活→线/两点/多点→glyph→manager→非法→冲突→undo | 曲线；单点；已垂直 | DOF/glyph/manager | `W0A-S5-SK-K06-01` | 第二人* | not-collected |
| `SK-K07` | Perpendicular | OS-UI / OS-DEF / OS-BEH / OS-ERR | S5 草图；两条线 | CS：激活→线+线→glyph→manager→非法→冲突→undo | 曲线/点；平行；已垂直 | DOF/glyph/manager | `W0A-S5-SK-K07-01` | 第二人* | not-collected |

---

### 4.5 Session S6 — 约束 B（7 行）

**目标**：采集 Equal/Midpoint/Pierce/Symmetric/Fix/Auto inference/Intersection；
重点是外部引用、自动推断设置/Shift 抑制、无交点/控制点不足失败。
**依赖**：S5（约束基础）+ S2–S3（几何/样条）。**时长**：约 2 人日。
**风险**：Auto inference 依赖设置与绘图速度；Pierce 需要外部引用/权限；
Intersection 无交点退化；Shift 抑制不稳定。
**退出标准**：7 行均有 CS 合法+非法+失败、manager/glyph、oracle、私有包、第二人
复核；自动推断需记录设置快照与关闭后的对比。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-K08` | Equal | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；线/圆/弧 | CS：激活→线+线/圆+圆/弧+弧/混合（按 live）→glyph→manager→非法→冲突→undo | 点；样条（按 live）；已等长 | DOF/glyph/manager | `W0A-S6-SK-K08-01` | 第二人* | not-collected |
| `SK-K09` | Midpoint | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；点+线/弧 | CS：激活→点+线/点+弧→glyph→manager→非法→冲突→undo | 点+点；线+线；端点无法移动 | DOF/glyph/manager | `W0A-S6-SK-K09-01` | 第二人* | not-collected |
| `SK-K11` | Pierce | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图+外部引用；点/曲线 | CS：激活→点+草图曲线/外部边→glyph→manager→无外部引用失败→冲突→undo | 无外部引用；两草图曲线；点不在曲线 | DOF/glyph/manager/外部引用状态 | `W0A-S6-SK-K11-01` | 第二人* | not-collected |
| `SK-K12` | Symmetric | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；两实体/点+对称线 | CS：激活→选两实体/两点→选对称线→glyph→manager→非法→冲突→undo | 无对称线；选点；对称线错选 | DOF/glyph/manager | `W0A-S6-SK-K12-01` | 第二人* | not-collected |
| `SK-K13` | Fix | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；实体/点 | CS：激活→实体/点→glyph/颜色→manager→已全约束/曲线→删除/undo | 已固定；曲线；选择过宽 | DOF（Fix 后）/glyph/颜色/manager | `W0A-S6-SK-K13-01` | 第二人* | not-collected |
| `SK-K16` | Auto inference/auto constraints | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；记录设置快照 | CS：设置→画线/弧/圆靠近既有几何→记录 H/V/相切/重合/等长/中点等提示与自动添加→Shift 抑制→关闭设置对比→记录 provenance | 无推断；推断冲突；拖拽推断；Shift 无效 | 自动约束列表/DOF/manager | `W0A-S6-SK-K16-01` | 第二人* | not-collected |
| `SK-K17` | Intersection | OS-UI / OS-DEF / OS-BEH / OS-ERR | S6 草图；两条曲线/边 | CS：激活→两条曲线/边→交点/约束→glyph→manager→无交点/相切→undo | 无交点；相切；外部引用；平行线 | DOF/交点坐标/glyph/manager | `W0A-S6-SK-K17-01` | 第二人* | not-collected |

---

### 4.6 Session S7 — 尺寸（10 行）

**目标**：采集 9 类尺寸的拾取序列、值输入（单位/负值/表达式）、放置、驱动/从动、
公差/精度（若 UI）、过定义行为；D10 汇总跨类规则。
**依赖**：S2–S3 几何。**时长**：约 2 人日（建议拆两次 sitting）。
**风险**：负值/单位规则按尺寸类型不同；过定义自动转从动易漏；公差 UI 可能
条件显示。
**退出标准**：10 行均有 DM 驱动+从动/失败+单位/负值、oracle、私有包、第二人
复核；D10 覆盖 9 类且记录实际规则，不凭 Help 推断。

| 行 ID | 工具 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-D01` | Linear/distance | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；点/线 | DM：拾取两点/线→值输入→单位/负值/表达式→放置→驱动/从动→公差→undo | 零距离；重复尺寸；过定义；负值 | DOF/显示值/单位/放置位置 | `W0A-S7-SK-D01-01` | 第二人* | not-collected |
| `SK-D02` | Angle | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；两条线 | DM：两线→角度/单位/负值/表达式→放置→驱动/从动→undo | 平行线；零角；过定义 | DOF/角度显示/单位 | `W0A-S7-SK-D02-01` | 第二人* | not-collected |
| `SK-D03` | Radius | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；圆/弧 | DM：圆/弧→值→负值/零→放置→驱动/从动→undo | 非圆；重复；负值/零 | DOF/半径显示 | `W0A-S7-SK-D03-01` | 第二人* | not-collected |
| `SK-D04` | Diameter | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；圆/弧 | DM：圆/弧→值→负值/零→放置→驱动/从动→undo | 非圆；重复；负值/零 | DOF/直径显示 | `W0A-S7-SK-D04-01` | 第二人* | not-collected |
| `SK-D05` | Arc length | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；弧 | DM：弧→值/单位/负值→放置→驱动/从动→undo | 非弧；重复；过定义 | DOF/弧长显示 | `W0A-S7-SK-D05-01` | 第二人* | not-collected |
| `SK-D06` | Spline point spacing | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；样条 | DM：两个样条点→值/单位→放置→驱动/从动→undo | 非样条点；同一点；无解 | DOF/间距显示 | `W0A-S7-SK-D06-01` | 第二人* | not-collected |
| `SK-D07` | Sketch-to-plane | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图+平面 | DM：草图实体+平面→值/单位/负值→放置→驱动/从动→undo | 无平面；共面；过定义 | DOF/距离显示 | `W0A-S7-SK-D07-01` | 第二人* | not-collected |
| `SK-D08` | Centerline | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；中心线 | DM：创建中心线→尺寸（线/角/对称）→放置→驱动/从动→删除/undo | 中心线当普通线；删除后引用失效 | DOF/显示值/约束关系 | `W0A-S7-SK-D08-01` | 第二人* | not-collected |
| `SK-D09` | Horizontal/vertical/min-distance variants | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；点/线 | DM：尺寸工具变体→拾取→值/单位→放置→驱动/从动→undo | 变体不可用；选错实体；过定义 | DOF/显示值 | `W0A-S7-SK-D09-01` | 第二人* | not-collected |
| `SK-D10` | Driven/driving + tolerance/units/negative rules | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | S7 草图；9 类尺寸样本 | DM：9 类逐类→驱动/从动切换→公差/精度 UI→负值规则（距离/角度/线长/样条 vs 弧/半径/直径）→过定义自动转从动→undo | 每类负值/0/表达式；公差禁用；自动转从动未出现 | DOF/驱动状态/显示值/公差显示 | `W0A-S7-SK-D10-01` | 第二人* | not-collected |

---

### 4.7 Session S8 — 诊断/生命周期（11 行）

**目标**：采集 DOF 展示、Constraint manager、Profile inspector、冲突/冗余、
自动推断、拖拽求解、accept-as-driven、会话 undo/取消、变量/表达式/单位、外部
引用/投影、v2 参照。
**依赖**：S4–S7（编辑/约束/尺寸/几何）。**时长**：约 2.5 人日。
**风险**：拖拽/推断需要稳定人工交互；外部引用依赖文档/权限；变量 scope 复杂；
G11 v2 仅为 Onshape 参照，XJ v2 需真栈 E 证据。
**退出标准**：11 行均有 DG 状态/冲突/undo（或 blocked 裁决）、oracle、私有包、
第二人复核；G11 明确“仅参照”，不声称 XJ v2 完成。

| 行 ID | 工具/主题 | 必采类型 | 前置 | 步骤（要点） | 边界/失败 | 几何 oracle | 私有包 ID 占位 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|
| `SK-G01` | DOF/Fully/Under/Over 展示 | OS-UI / OS-BEH / OS-ERR | S8 草图；空/欠/全/过样本 | DG：空草图→欠约束→全约束→过定义→记录颜色/状态文字/图标/选择联动/undo | 无解；过定义；状态不更新 | DOF 数/状态/颜色 | `W0A-S8-SK-G01-01` | 第二人* | not-collected |
| `SK-G02` | Constraint manager（Type/Mode/Status） | OS-UI / OS-BEH / OS-ERR | S8 草图；有约束 | DG：打开 manager→列/Type/Mode/Status→过滤→选择/删除/重命名→驱动/从动/虚拟空间→3D 选择联动 | 空表；长列表；过滤无结果 | 行数/Type/Status/联动 | `W0A-S8-SK-G02-01` | 第二人* | not-collected |
| `SK-G03` | Profile inspector / open loops | OS-UI / OS-BEH / OS-ERR | S8 草图；开放环/多环 | DG：构造开放环→inspector→zoom/select→修复→记录与草图区域关系 | 无开放环；多环；嵌套 | 开放环数/顶点/区域 | `W0A-S8-SK-G03-01` | 第二人* | not-collected |
| `SK-G04` | Conflict/redundant/partial redundant 定位 | OS-UI / OS-BEH / OS-ERR | S8 草图；可构造冲突 | DG：构造冲突/冗余/部分冗余→文案/颜色/定位/选择→删除/修复/转从动→过定义整体行为 | 部分冗余；无冲突；修复失败 | 状态/约束列表/DOF | `W0A-S8-SK-G04-01` | 第二人* | not-collected |
| `SK-G05` | Auto-inference/auto-constraint on draw/drag | OS-UI / OS-BEH / OS-ERR | S8 草图；设置快照 | DG：绘制/拖拽触发→接受/拒绝→Shift 抑制→关闭对比→provenance；与 `SK-K16` 协调分工（K16 约束族，G05 绘制/拖拽） | 无推断；推断冲突；Shift 无效 | 自动约束列表/DOF | `W0A-S8-SK-G05-01` | 第二人* | not-collected |
| `SK-G06` | Drag solving（拖拽时连续求解） | OS-UI / OS-BEH / OS-ERR | S8 草图；约束样本 | DG：拖拽点/线/圆/弧→约束保持/预览帧/失败回弹→松开一次 undo→取消 | 过定义；无解；固定实体 | 拖拽前后坐标/DOF/undo 粒度 | `W0A-S8-SK-G06-01` | 第二人* | not-collected |
| `SK-G07` | Accept-as-driven | OS-UI / OS-BEH / OS-ERR | S8 草图；过定义样本 | DG：过定义 UI→接受为从动→驱动/从动切换→删除/修复→负值/单位/表达式 | 不可从动；多解；表达式失败 | 状态/DOF/显示值 | `W0A-S8-SK-G07-01` | 第二人* | not-collected |
| `SK-G08` | Session grouping/undo/cancel | OS-UI / OS-BEH / OS-ERR | S8 草图；连续操作 | DG：连续绘制/约束/尺寸/拖拽→undo 粒度→取消草图是否回滚子工具→完成草图→重开 | 工具内取消 vs 草图取消；undo 边界 | undo 次数/状态/重开 | `W0A-S8-SK-G08-01` | 第二人* | not-collected |
| `SK-G09` | Variables/expressions/units | OS-UI / OS-BEH / OS-ERR | S8 草图；变量表可用 | DG：变量表/Variable Studio→# 引用→单位/函数/幂→错误→跨 scope→配置叠加 | 未定义；循环；单位不匹配 | 变量值/单位/错误/DOF | `W0A-S8-SK-G09-01` | 第二人* | not-collected |
| `SK-G10` | External refs/projection | OS-UI / OS-BEH / OS-ERR | S8 草图；模型边/面/平面 | DG：Use/Project→版本 pin→缺失/重选→方向翻转→更新 | 跨文档权限；断链；更新失败 | 引用实体数/状态/DOF | `W0A-S8-SK-G10-01` | 第二人* | not-collected |
| `SK-G11` | v2 design/persist/edit batch | OS-UI / OS-BEH / OS-ERR | S8；Onshape 编辑/重开/版本行为 | DG：Onshape 编辑→重开→undo→版本行为记录（作为参照）；XJ v2 切片需后续真栈 E 证据 | Onshape 无 v2 概念；FreeCAD 无等价；不得以默认替代 | 行为 trace/版本状态（仅参照） | `W0A-S8-SK-G11-01` | 第二人* | not-collected |

---

## 5. 跨会话协调

1. `SK-K16`（Session S6）与 `SK-G05`（Session S8）都涉及自动推断：S6 采“约束族
   与自动约束类型清单”，S8 采“绘制/拖拽中的推断与设置差异”；不得把一次观察
   复制成两行证据，需分别记录且交叉引用。
2. `SK-G02`（S8）依赖 S5/S6 的约束样本；`SK-G04` 依赖 S5/S6 的冲突构造。
3. `SK-G09`（S8）与 W0-B `F-9-02`（Variable Studio）、UI-07 有重叠；后两者由
   W0-B/W0-C 计划负责，本计划只采草图内尺寸/表达式上下文。
4. `SK-G10`（S8）与 W0-B `F-8-01`（Plane）、`F-9-01`（Derived）有重叠；草图内
   外部引用先在 S8 采，跨文档/派生行为留给 W0-B/W1。
5. `SK-G11` 只采 Onshape 参照行为；XJ v2 的读/编辑/持久化必须另采玄镜真栈证据，
   不得用 Onshape 证据替代。

---

## 6. 复核、接受与矩阵更新

1. 每行采集后按 `onshape-evidence-record.schema.json` 建私有记录；公共 JSON 只
   更新 `onshapeEvidence`（status/pointer/types；blocked 加 blockedReason）与
   `acceptanceStatus`。
2. 采集 → 第二人复核（`reviewed`）→ Owner/ARB 接受（`accepted`）；`accepted`
   必须有至少一个 `OS-*` 类型；`acceptanceStatus=passed` 不得早于 accepted。
3. 每行建议下一个证据 ID：`OS-LIVE-<rowId>-01`（如 `OS-LIVE-SK-C01-01`）；
   多分支行按 `-02`、`-03` 追加，不得复用一个 ID 覆盖不同证据。
4. 无法采集的行登记 `blocked-evidence`（原因/重试/替代），不得用 Help/FreeCAD
   补洞；不得把部分采集写成整行完成。
5. 更新后运行：`verify-onshape-evidence.mjs`、`verify-phase1-parity-matrix.mjs`、
   `build-onshape-w0a-checklist.mjs`、`build-onshape-w0-queue.mjs`。
6. 状态诚实：本计划所有 64 行仍为 `not-collected`；另有新增 `SK-K18` 1 行
   `not-collected` 尚未排入会话；计划存在不等于已采集、已复核或已 accepted。

---

## 7. 不宣称

- 本文件不创建证据、不更新矩阵、不改变任何行状态；本计划 64 行仍 `not-collected`，
  新增 `SK-K18` 1 行仍 `not-collected` 待排期；5 行仍 `reviewed`，`accepted=0`。
- 不宣称 W0-A/草图 1:1 完成；不宣称任何工具已实现或已验收。
- 不把 Onshape Help、FreeCAD 或内部惯例当作 live 证据；不自动化画布猜测。
- 不宣称 Phase 1/Gate/Stage/release 进展。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。**
