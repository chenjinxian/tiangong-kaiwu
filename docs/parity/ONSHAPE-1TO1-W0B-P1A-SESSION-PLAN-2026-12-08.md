# W0-B Onshape 1:1 P1A 特征证据会话计划（2026-12-08）

> 状态：**Proposed planning；不是证据、不是复核、不是 accepted、不是批准、不是实现授权。**
> 范围：覆盖 W0-B **P1A 34 行**（从 `ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`
> 的 53 个 `F-*` 行中按矩阵 `phase=P1A` 筛选）。P1B 17 行（`F-4-04`、`F-6-01..03`、
> `F-9-01`、`F-9-03..05`、`F-10-01..02`、`F-11-01..03`、`F-12-01..03`、`F-16-01`）
> 留给 W1；P2 2 行（`F-9-06`、`F-17-01`）为 out-of-scope，不采集。
> 依据：`docs/parity/phase1-parity-matrix.json`、
> `docs/parity/ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`、
> `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`。
> **本文件不创建证据、不改变任何矩阵行状态；34 行仍全部 `not-collected`。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 覆盖与计数（只读）

| 特征族 | P1A 行 ID | 行数 | 会话 |
|---|---|---:|---|
| F-1 特征框架/树 | `F-1` | 1 | B1 |
| F-2 基础造体 | `F-2-01`、`F-2-02`、`F-2-03`、`F-2-04`、`F-2-05`、`F-2-06` | 6 | B1 |
| F-3 Blend/Draft | `F-3-01`、`F-3-02`、`F-3-03`、`F-3-04`、`F-3-05` | 5 | B2 |
| F-4 壁/孔/螺纹（P1A 部分） | `F-4-01`、`F-4-02`、`F-4-03` | 3 | B2 |
| F-5 Pattern/Mirror/Boolean/Split/Transform | `F-5-01`、`F-5-02`、`F-5-03`、`F-5-04`、`F-5-05`、`F-5-06`、`F-5-07` | 7 | B3 |
| F-7 直接编辑 | `F-7-01`、`F-7-02`、`F-7-03`、`F-7-04`、`F-7-05` | 5 | B4 |
| F-8 构造/参考 | `F-8-01`、`F-8-02`、`F-8-03` | 3 | B4 |
| F-9 参数化复用（P1A 部分） | `F-9-02` | 1 | B5 |
| F-13 选项/端条件 | `F-13-01` | 1 | B5 |
| F-14 输出/ports/多 body | `F-14-01` | 1 | B5 |
| F-15 特征状态/重建 | `F-15-01` | 1 | B5 |
| **合计** | — | **34** | **5 会话** |

- 当前矩阵事实：`reviewed=5`（均在 W0-A）、`not-collected=140`、`accepted=0`。
- 本计划 34 行全部 `not-collected`；排期不等于采集。
- P1B/P2 行不在本计划内；不得用本计划的结果宣称 P1B/P2 已覆盖。

---

## 2. 角色、前置与标准脚本

### 2.1 角色与记录约定

| 角色 | 职责 | 约束 |
|---|---|---|
| 采集人 | 人工执行 Onshape live 特征脚本，产出私有原始证据 | 不负责最终 accepted；不自动化画布猜测 |
| 第二复核人 | 按行核对入口/字段顺序/默认/禁用/预览/失败/树/body | Owner 指定；与采集人不同；同人须登记 `single-person-risk` |
| Owner/ARB | 接受/拒绝、blocked-evidence 裁决、能力声明边界 | 不代替复核记录 |
| 证据管理员 | 私有包归档、脱敏指针、矩阵 JSON 更新 | 不修改原始证据 |

> 表中“复核”列 `第二人*` 表示第二复核人（Owner 指定）；采集人=复核人时登记
> `single-person-risk`，不得默认视为已复核。

### 2.2 每会话固定前置

1. 测试文档 + Part Studio；单位 mm；locale 主采 zh_CN（关键对话框可 en-US 抽查）；
   记录 Onshape surface、浏览器/版本、locale、units。
2. 准备可丢弃的实体/曲面/草图样本（来自 W0-A 或测试文档）；记录 body/零件状态、
   选择状态、用户权限；破坏性操作只用副本。
3. 私有包占位 `W0B-B<n>-<rowId>-<NN>`（不透明 ID，不是路径）；原始截图/DOM/
   trace/质量属性/导出只进私有通道。
4. 每行至少采：入口 → 对话框字段顺序/默认值/单位/禁用/条件显示 → 主路径 →
   至少一个失败/边界 → 预览 → OK/Cancel → 树/body → undo/redo → 持久化（若可）。
5. 质量 oracle 以 Onshape 质量属性页/测量/导出为准；不得用 FreeCAD 或内部计算
   伪造。无法导出时记录质量属性页截图并标注证据等级。
6. Onshape Help/FreeCAD 只作 secondary/reference；冲突时 live 优先。
7. 无法采集登记 `blocked-evidence` 候选（原因/重试/替代），不得推断。

### 2.3 标准脚本

- **FB（框架脚本）**：特征入口/命令搜索/快捷键 → 对话框结构 → 字段顺序/默认/
  单位/禁用/条件显示 → 预览 → OK/Cancel → 树行/名称/status → 重编辑/删除/undo。
- **FS（造体特征脚本）**：选择 profile/面/边/轴 → creation type（Solid/Surface/
  Thin）→ result operation（New/Add/Remove/Intersect）→ 端条件/方向/薄壁/拔模/
  merge scope/target body → 预览 → 提交/取消 → 失败/恢复 → 树/body → 质量属性 →
  undo/redo → 冷开/持久化（若可）。
- **FE（直接编辑脚本）**：选择面/体/特征 → 模式（offset/translate/rotate/heal/
  cap/keep open 等）→ 参数/方向 → 预览 → 提交/取消 → 失败 → undo → 树/body。
- **FQ（质量 oracle）**：质量属性页记录体积/质心/bbox/质量（若可用）；记录 body
  数/面数/边数/实体数；记录树行名称/顺序/status；必要时导出 STEP/STL 到私有包。

> 脚本是采集顺序，不是证据；每步至少一个 `OS-*` 证据。

### 2.4 UI 可采与能力声明边界（重要）

- **UI 可采**：所有 34 行都可以在 Onshape live 采集 UI/行为/失败/质量属性，包括
  XJ 当前 blocked/gated 的特征。
- **能力不宣称**：Onshape 证据只证明“规范行为”；不等于玄镜已实现、已 gated
  通过或已 full。`accepted` 也不等于 `F`（仍需玄镜 E0–E5）。
- **明确 blocked 行**：
  - `F-2-05` Thicken：XJ `blocked-license`；可采 UI，但不得宣称 XJ 能力。
  - `F-7-02` Delete Face：XJ `blocked-kernel`（edge-only）；可采 UI，但不得宣称
    XJ 能力。
- 其余 `M`（gated）行（如 `F-2-06`、`F-3-02`、`F-3-05`、`F-4-01`、`F-5-03`、
  `F-7-01`、`F-7-04`、`F-7-05`、`F-8-03`）可采 UI，但不得把 gated 写成 full。

---

## 3. 会话总览

| 会话 | 行数 | 目标 | 依赖 | 时长（规划） | 主要风险 | 退出标准（未来条件） |
|---|---:|---|---|---|---|---|
| B1 | 7 | 框架 + 基础造体：Extrude/Revolve/Sweep/Loft/Thicken/Enclose | W0-A S2–S3 草图；测试实体 | 约 2 人日 | 端条件/薄壁/merge scope 分支多；Thicken 许可边界 | 7 行 FS/FB 主路径+失败+质量属性+树/body；私有包+第二人复核 |
| B2 | 8 | Fillet/Face Blend/Chamfer/Draft/Body Draft/Rib/Shell/Hole | B1 实体；W0-A 草图 | 约 3 人日 | Fillet/Face Blend 复杂分支；Hole 标准/钻表；Draft 传播 | 8 行主路径+失败+质量属性；Fillet/Hole 选项矩阵齐全 |
| B3 | 7 | Pattern/Mirror/Boolean/Split/Transform | B1–B2 实体 | 约 2.5 人日 | 实例/body 关系；merge scope；Split/Transform 模式 | 7 行主路径+失败+body/parts 质量属性；实例关系明确 |
| B4 | 8 | Delete Part/Face、Move/Replace Face、Modify Fillet、Plane/Helix/Mate Connector | B1–B3 实体 | 约 2.5 人日 | blocked-kernel/license；直接编辑失败语义；Mate Connector gated | 8 行 UI/行为/失败可采；blocked 行能力不宣称；质量属性完整 |
| B5 | 4 | Variable、Creation/Result/End 矩阵、Outputs/ports、Feature state | B1/B3；W0-A S7–S8；W0-C | 约 2 人日 | 21 FeatureType 矩阵量大；ports 可能是 XJ 概念；状态语义复杂 | 4 行完成（或明确 blocked/语义裁定）；多证据 ID 与矩阵更新规则明确 |

> 时长是规划估算（含采集与私有包整理，不含 Owner 接受窗口），不是承诺。

---

## 4. 逐会话计划

### 4.1 Session B1 — 框架 + 基础造体（7 行）

**目标**：采集特征框架/对话框/树的通用行为，以及 6 个基础造体特征的 creation
type/result operation/端条件/薄壁/merge scope/失败/质量属性。
**依赖**：W0-A S2–S3 的草图 profile；测试实体。**时长**：约 2 人日。
**风险**：端条件与薄壁组合多；Thicken 受 XJ 许可边界影响但 Onshape UI 可采；
Enclose 闭合面组构造复杂。
**退出标准**：7 行均有入口/默认/主路径/失败/树/质量属性/undo（或 blocked 裁决）、
私有包、第二人复核；`F-2-05`/`F-2-06` 只记录 UI 规范，不宣称 XJ 能力。

| 行 ID | 特征 | 必采类型 | 前置 | 主路径（要点） | 失败/边界 | 质量 oracle | 私有包 ID 占位 | XJ 状态/能力声明 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|---|
| `F-1` | Feature framework/dialog/tree | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 草图 profile；可打开任意特征 | FB：打开 Extrude 等特征→记录对话框结构/字段顺序/默认/禁用/条件显示→预览→OK/Cancel→树行/名称/status→重编辑/删除/undo | 空选择；对话框中途取消；非法输入；多特征树 | 树行名称/顺序/status；对话框字段快照 | `W0B-B1-F-1-01` | P；仅规范，不宣称实现 | 第二人* | not-collected |
| `F-2-01` | Extrude | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 闭合草图 profile；实体 | FS：选 profile→Solid/Surface/Thin→New/Add/Remove/Intersect→六端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll）→第二方向/薄壁/拔模/merge scope/target body→预览→提交 | 空/开放 profile；UpTo 目标缺失；自交；零深度 | 体积/质心/bbox/body/面边数/树行 | `W0B-B1-F-2-01-01` | P；仅规范 | 第二人* | not-collected |
| `F-2-02` | Revolve | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 草图 profile+轴 | FS：选 profile/轴→Solid/Surface/Thin→角度/端条件→两侧→merge scope→预览→提交 | 轴穿 profile；零角度；开放轮廓 | 体积/质心/bbox/body/面边数 | `W0B-B1-F-2-02-01` | P；仅规范 | 第二人* | not-collected |
| `F-2-03` | Sweep | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | profile+path | FS：选 profile/path→四类 profile control→twist/scale→guide→端条件→薄壁/曲面→预览→提交 | 路径不连续；自交；profile 不交 path | 体积/bbox/body/面边数 | `W0B-B1-F-2-03-01` | P；仅规范 | 第二人* | not-collected |
| `F-2-04` | Loft | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 多截面 | FS：多截面顺序/连接→guides/path→端条件→thin/surface→closed/ruled→预览→提交 | 截面对应失败；开放/自交；顺序错误 | 体积/bbox/body/面边数 | `W0B-B1-F-2-04-01` | P；仅规范 | 第二人* | not-collected |
| `F-2-05` | Thicken | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 曲面/面 | FS：选曲面/面→厚度/方向/两侧→结果→预览→提交 | 零厚度；不可偏移；自交 | 体积/bbox/body/面边数 | `W0B-B1-F-2-05-01` | **B（blocked-license）**；UI 可采，能力不宣称 | 第二人* | not-collected |
| `F-2-06` | Enclose | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 封闭面组 | FS：选封闭面组→结果→预览→提交 | 面组不闭合；间隙；重叠 | 体积/bbox/body/面边数 | `W0B-B1-F-2-06-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |

---

### 4.2 Session B2 — Blend/Draft + 壁/孔（8 行）

**目标**：采集 Fillet/Face Blend/Chamfer/Draft/Body Draft/Rib/Shell/Hole 的选项
矩阵、失败/边界、质量属性；Hole 的标准/钻表/螺纹 UI 是重点。
**依赖**：B1 实体；W0-A 草图（Rib 需要草图线）。**时长**：约 3 人日。
**风险**：Fillet/Face Blend 分支复杂；Draft 传播/分型线；Hole 标准库/钻表；
Shell 逐面厚度；Rib 的 merge/extend 选项。
**退出标准**：8 行均有主路径+失败/边界+质量属性+树/body、私有包、第二人复核；
gated 行不宣称 full；无法采集的选项登记 blocked/未采，不得省略。

| 行 ID | 特征 | 必采类型 | 前置 | 主路径（要点） | 失败/边界 | 质量 oracle | 私有包 ID 占位 | XJ 状态/能力声明 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|---|
| `F-3-01` | Fillet（含 variable/partial/full round） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；可选中边/面 | FS：选边/面→半径/宽度→Conic Rho/Curvature Magnitude→Variable/Partial/Full round→非对称→溢出/smooth corners→预览→提交 | 半径过大；相邻圆角冲突；边链断裂；非流形 | 体积/bbox/面边数/圆角面数 | `W0B-B2-F-3-01-01` | P；仅规范 | 第二人* | not-collected |
| `F-3-02` | Face Blend | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；两面/边 | FS：Rolling ball/Swept profile→hold lines→cliff edges→caps→limits→预览→提交 | 面不相邻；hold line 无效；caps 冲突 | 体积/bbox/面边数 | `W0B-B2-F-3-02-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-3-03` | Chamfer（含 distance-angle 等） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；边 | FS：等距/双距离/距离-角度→面/边混合→逐边 UI→partner coedge→预览→提交 | 零/过大距离；边不相邻；partner 缺失 | 体积/bbox/面边数 | `W0B-B2-F-3-03-01` | P；仅规范 | 第二人* | not-collected |
| `F-3-04` | Draft | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；中性面 | FS：中性面/分型线→方向→角度→tangent propagation→添加台阶面→预览→提交 | 零角度；中性面无效；传播冲突 | 体积/bbox/面边数/拔模角（若可测） | `W0B-B2-F-3-04-01` | P；仅规范 | 第二人* | not-collected |
| `F-3-05` | Body Draft | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体 | FS：整体拔模→中性面/等倾线→预览→提交 | 无中性面；整体失败；自交 | 体积/bbox/面边数 | `W0B-B2-F-3-05-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-4-01` | Rib | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 草图线+目标实体 | FS：选草图线/目标→Normal/Parallel→厚度→Draft→Extend profiles→Merge ribs→预览→提交 | 线不在目标上；厚度 0；方向无效；合并失败 | 体积/bbox/body/面边数 | `W0B-B2-F-4-01-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-4-02` | Shell（含 hollow） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；移除面 | FS：选移除面→厚度/方向/hollow→逐面厚度→预览→提交 | 0 距离；面无法移除；自交；多面冲突 | 体积/bbox/body/面边数 | `W0B-B2-F-4-02-01` | P；仅规范 | 第二人* | not-collected |
| `F-4-03` | Hole（含标准孔径/钻表/螺纹） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体；起始面 | FS：Simple/Counterbore/Countersink→Drilled/Clearance/Tapped/PEM→钻表/标准孔径→Tip angle→start plane→深/through→多孔→预览→提交 | 非平面起始面；孔径非法；深度过大；多孔部分失败 | 体积/bbox/孔数/面边数 | `W0B-B2-F-4-03-01` | P；仅规范 | 第二人* | not-collected |

---

### 4.3 Session B3 — Pattern/Mirror/Boolean/Split/Transform（7 行）

**目标**：采集 7 个复用/组合特征的 Part/Feature/Face × Result 矩阵、实例/body
关系、merge scope、失败与 undo。
**依赖**：B1–B2 的实体/特征。**时长**：约 2.5 人日。
**风险**：实例关系/参数化行为易误读；Pattern skip/reapply；Boolean consumed；
Split 工具/keep both sides；Transform 模式多。
**退出标准**：7 行均有主路径+失败+质量属性（body/parts/实例数）、私有包、第二人
复核；实例关系/consumed 语义明确；不得用 FreeCAD 独立副本替代。

| 行 ID | 特征 | 必采类型 | 前置 | 主路径（要点） | 失败/边界 | 质量 oracle | 私有包 ID 占位 | XJ 状态/能力声明 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|---|
| `F-5-01` | Linear Pattern | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 实体/特征 | FS：Part/Feature/Face × New/Add/Remove/Intersect→方向/Distance/Count/Centered→第二方向→Skip/Reapply→merge scope→预览→提交 | count 0/1；负/零间距；skip 全部；merge 冲突 | 实例数/body/面边数/bbox | `W0B-B3-F-5-01-01` | P；仅规范 | 第二人* | not-collected |
| `F-5-02` | Circular Pattern | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 实体/特征 | FS：Part/Feature/Face × Result→轴/Angle/Count/Equal spacing/Centered/反向/Skip/Reapply→预览→提交 | 轴无效；0 角度；count 0；skip 全部 | 实例数/body/面边数 | `W0B-B3-F-5-02-01` | P；仅规范 | 第二人* | not-collected |
| `F-5-03` | Curve Pattern | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 路径（草图/边/wire）+实体 | FS：路径→Equal spacing/Distance→Orientation Tangent/Normal/Locked→Lock faces→Count/Skip→预览→提交 | 路径不连续；方向翻转；lock 冲突 | 实例数/body/面边数 | `W0B-B3-F-5-03-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-5-04` | Mirror（part/feature/face/new body） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 实体/特征+平面 | FS：Part/Feature/Face × Result→plane/标准平面/Plane/MC→Reapply/Merge→预览→提交 | 无平面；merge 冲突；镜像后 self-intersect | body/parts/面边数/bbox | `W0B-B3-F-5-04-01` | P；仅规范 | 第二人* | not-collected |
| `F-5-05` | Boolean（Union/Subtract/Intersect/Bodies） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 至少两体 | FS：Union/Subtract/Intersect→Tools/Targets→Keep tools→Subtract Offset/Offset all/Faces/Opposite/Reapply fillet→预览→提交；记录 consumed | 空 target；同体；keep tools 冲突；offset 失败 | body/parts/体积/面边数/consumed | `W0B-B3-F-5-05-01` | P；仅规范 | 第二人* | not-collected |
| `F-5-06` | Split（both sides/surface/keep tools） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 实体+工具 | FS：Part/Surface/Face→平面/圆柱/MC/曲面/面工具→Keep tools/Trim boundary/Keep both sides/投影方向→预览→提交 | 工具不相交；keep both sides 冲突；投影失败 | body/ports/体积/面边数 | `W0B-B3-F-5-06-01` | P；仅规范 | 第二人* | not-collected |
| `F-5-07` | Transform（7 modes） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B2 实体 | FS：Translate line/distance/XYZ→MC→Rotate→Copy in place→Scale uniform/XYZ→copy→预览→提交 | 0/负缩放；无方向；copy 冲突 | body/bbox/质心/坐标 | `W0B-B3-F-5-07-01` | P；仅规范 | 第二人* | not-collected |

---

### 4.4 Session B4 — 直接编辑 + 构造/参考（8 行）

**目标**：采集 Delete Part/Face、Move/Replace Face、Modify Fillet、Plane/Helix/
Mate Connector 的入口/选项/失败/undo；明确 blocked-kernel/license 与 gated 边界。
**依赖**：B1–B3 的实体/特征。**时长**：约 2.5 人日。
**风险**：`F-7-02` blocked-kernel、`F-7-01/04/05` gated；直接编辑失败语义复杂；
Mate Connector 推理点/Shift 锁定；Plane 8 类型。
**退出标准**：8 行均有 UI/行为/失败/undo、质量属性、私有包、第二人复核；
`F-7-02` 只记录 Onshape 规范，不宣称 XJ 能力；gated 行不写 full。

| 行 ID | 特征 | 必采类型 | 前置 | 主路径（要点） | 失败/边界 | 质量 oracle | 私有包 ID 占位 | XJ 状态/能力声明 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|---|
| `F-7-01` | Delete Part | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1/B3 多体 | FE：入口→多选→复合件 Dissolve/Ignore→Feature list/Parts/颜色→提交→undo | 删除最后实体；复合件成员；依赖特征 | body/parts/树行/面边数 | `W0B-B4-F-7-01-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-7-02` | Delete Face（Heal/Cap/Leave open） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体 | FE：选面→Heal/Cap/Leave open→Delete fillet faces→Create Selection→曲面化→提交→undo | 面无法愈合；cap 失败；开放面；多面依赖 | body/面边数/曲面状态 | `W0B-B4-F-7-02-01` | **B（blocked-kernel；edge-only）**；UI 可采，能力不宣称 | 第二人* | not-collected |
| `F-7-03` | Move Face（offset/translate/rotate） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体 | FE：Offset/Translate/Rotate→Blind/UpToEntity→方向 MC/轴/边/面法向→Offset distance→Reapply fillet→提交→undo | 面不可移动；offset 自交；fillet 重应用失败 | 体积/bbox/面边数/坐标 | `W0B-B4-F-7-03-01` | P（仅 offset）；UI 可采，不宣称全模式 | 第二人* | not-collected |
| `F-7-04` | Replace Face | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体+替换面/曲面 | FE：replace/with→Offset distance→Flip alignment→多面/曲面→提交→undo | 替换面不相交；多面冲突；alignment 失败 | 体积/bbox/面边数 | `W0B-B4-F-7-04-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-7-05` | Modify Fillet | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1/B2 带圆角实体 | FE：Change radius/Remove fillet/Reapply fillet→多圆角交汇→提交→undo | 交汇失败；半径非法；移除后拓扑变化 | 体积/bbox/面边数/圆角面 | `W0B-B4-F-7-05-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-8-01` | Plane（任意面/边参考） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体/基准 | FS：8 类型（Offset/Plane point/Line angle/Point normal/Three point/Mid plane/Curve point/Tangent）→基础实体 Plane/Point/Line→Flip normal/类型记忆/Size/Section/显隐→提交 | 参考无效；三个点共线；Tangent 面不支持 | 平面类型/位置/法向/树行 | `W0B-B4-F-8-01-01` | P（cPlane 基准面/偏移）；UI 可采 | 第二人* | not-collected |
| `F-8-02` | Helix | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 圆柱/圆锥/轴/圆 | FS：Cylinder-Cone/Axis/Circle→Turns/Pitch/Turns and pitch→Start angle-point→Height/End point→Computed revolutions/Rounding→Target→CW/CCW→Start/End radius→提交；记录不消耗 | 0 turns/pitch；目标无效；半径非法 | 螺旋线参数/bbox/树行 | `W0B-B4-F-8-02-01` | M；UI 可采，不宣称 full | 第二人* | not-collected |
| `F-8-03` | Mate Connector | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1 实体/面/边 | FS：On entity/Between entities→推理点/Shift 锁定→Primary/Secondary axis→Realign/Move/Rotate/Flip/Reorient→Owner/Attachment→显隐/快捷键→复用/消费 | 无有效实体；推理点错误；Owner 冲突；消费失败 | MC 位置/轴向/树行/复用状态 | `W0B-B4-F-8-03-01` | M（gated）；UI 可采，不宣称 full | 第二人* | not-collected |

---

### 4.5 Session B5 — 参数化复用 + 矩阵/ports/状态（4 行）

**目标**：采集 Variable 的 Variable Studio/文档级行为、21 FeatureType 的 creation
type/result/end-condition 矩阵、outputs/ports/多 body/merge scope、以及 feature
state/rebuild/rollback/suppression。
**依赖**：B1/B3；W0-A S7–S8（尺寸/变量/诊断）；W0-C（树/UI）。**时长**：约 2 人日。
**风险**：`F-13-01` 覆盖 21 FeatureType，需多个证据 ID；`F-14-01` 的 ports 可能
不是 Onshape Part Studio 的显式 UI，需记录“存在/不存在”的 live 事实；`F-15-01`
状态/回滚/抑制组合多。
**退出标准**：4 行均有主路径/失败/质量属性（或 blocked/语义裁定）、私有包、第二人
复核；`F-13-01/14-01/15-01` 的子证据 ID 编号规则明确；不得用 Help 推断端口语义。

| 行 ID | 特征 | 必采类型 | 前置 | 主路径（要点） | 失败/边界 | 质量 oracle | 私有包 ID 占位 | XJ 状态/能力声明 | 复核 | 状态 |
|---|---|---|---|---|---|---|---|---|---|---|
| `F-9-02` | Variable（Variable Studio/文档级） | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | 文档/PS；可打开 Variable Studio | FS：Variable Studio/文档级 vs per-PS→Assigned/Measured→CSV→#/表达式/自动补全/数组/即时创建/Update all/Feature 位置→失败 | 未定义引用；循环；CSV 失败；跨 scope 冲突 | 变量值/单位/类型/引用/表格行 | `W0B-B5-F-9-02-01` | P（per-PS 变量表）；UI 可采 | 第二人* | not-collected |
| `F-13-01` | Creation type / result operation / end conditions 矩阵 | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1/B3 特征 | FS：21 FeatureType 逐类记录 Solid/Surface/Thin、New/Add/Remove/Intersect、六端条件、第二端/薄壁/merge、表单/默认/失败码；建议每 FeatureType 一组子证据 | 每类非法组合；端条件不支持；merge 冲突 | 表单字段/默认/body 结果/失败码 | `W0B-B5-F-13-01-01`（多子 ID：`-02..-NN`） | P；仅规范 | 第二人* | not-collected |
| `F-14-01` | Outputs/ports/多输出/多 body/merge scope | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1/B3 多 body 特征 | FS：记录 feature output/多 body/merge scope/consumed；若存在 port 类 UI，记录 portId/kind/cardinality/role/单生产者；split/mirror/pattern/boolean 下游选择；若不存在显式 port UI，记录“不存在”的 live 事实与 Onshape 以 body/parts 表达输出的方式 | 单输出 vs 多输出；consumed；下游选择失败；无显式 port UI | body/parts/输出面组/树行 | `W0B-B5-F-14-01-01`（多子 ID） | P（无 ports）；UI 可采；端口语义需 Owner 裁定 | 第二人* | not-collected |
| `F-15-01` | Feature state/rebuild/rollback/suppression | OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO | B1–B4 特征树 | FS：rollback→suppression/dynamic suppress/pause→Final→fault/pending→状态优先级→失败→重建时间→树 | 失败特征；级联抑制；回滚后编辑；Final 状态 | 树行状态/重建结果/时间（OS-PERF 可选） | `W0B-B5-F-15-01-01`（多子 ID） | P；UI 可采 | 第二人* | not-collected |

---

## 5. 跨计划协调与已知差异

1. **F-1 rowId 与 schema**：`onshape-evidence-record.schema.json` 的 `rowId`
   pattern 为 `F-<n>-<nn>`，而矩阵行 `F-1` 不带二级序号，无法直接通过该
   pattern。采集前需 Owner/证据管理员裁定 rowId 写法（或更新 schema）；本计划
   不擅自改矩阵行 ID，也不伪造 evidence record。
2. **P1A 行数口径**：`ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md` §8 写“约 48 行”，
   但矩阵/队列/checklist 的 P1A 实际为 **34 行**；本计划以矩阵 `phase=P1A`
   的 34 行为准，差异登记给 Owner。
3. **F-13-01 与 UI-02**：两者都涉及特征对话框全选项/默认；F-13-01 负责 21
   FeatureType 矩阵，UI-02 负责通用 UI 结构。协调分工，不复制同一证据。
4. **F-14-01 与 FT-12**：都涉及 ports/多输出消费；Onshape live 若无显式 port
   UI，记录“不存在”作为事实，XJ 的 port 契约设计另行处理，不得把 XJ 概念当成
   Onshape 行为。
5. **F-15-01 与 FT-05/FT-06/FT-08**：状态/回滚/抑制/诊断有重叠；F-15-01 负责
   特征状态矩阵，FT 行负责树 UI 交互；交叉引用但不重复采集。
6. **F-9-02 与 W0-A `SK-G09`、W0-C `UI-07`**：变量/表达式/单位三处重叠；
   F-9-02 负责 Variable Studio/文档级，SK-G09 负责草图尺寸上下文，UI-07 负责
   UI 结构；分别记录。
7. **blocked/gated 声明**：`F-2-05`（blocked-license）与 `F-7-02`（blocked-kernel）
   的 Onshape UI 证据可采，但不得据此宣称 XJ 能力；`M` 行不得写成 full。

---

## 6. 复核、接受与矩阵更新

1. 每行采集后按 `onshape-evidence-record.schema.json` 建私有记录；公共 JSON 只
   更新 `onshapeEvidence`（status/pointer/types；blocked 加 blockedReason）与
   `acceptanceStatus`。
2. 采集 → 第二人复核（`reviewed`）→ Owner/ARB 接受（`accepted`）；`accepted`
   至少一个 `OS-*` 类型；`acceptanceStatus=passed` 不得早于 accepted。
3. 建议证据 ID：`OS-LIVE-F-2-01-01`（对应行 `F-2-01`）；多分支行追加 `-02` 等；
   `F-13-01`/`F-14-01`/`F-15-01` 用子证据序列并在私有包中建立索引。
4. 无法采集登记 `blocked-evidence`（原因/重试/替代）；不得用 Help/FreeCAD 补洞；
   不得把 UI 证据当作内核/许可解除。
5. 更新后运行：`verify-onshape-evidence.mjs`、`verify-phase1-parity-matrix.mjs`、
   `build-onshape-w0b-checklist.mjs`、`build-onshape-w0-queue.mjs`。
6. 状态诚实：本计划 34 行仍全部 `not-collected`；计划存在不等于已采集/已复核/
   已 accepted。

---

## 7. 不宣称

- 本文件不创建证据、不更新矩阵、不改变任何行状态；34 行仍 `not-collected`，
  `accepted=0`。
- 不宣称 W0-B/P1A 特征完成、1:1 或已实现；`accepted` 也不等于 `F`。
- 不把 Onshape Help、FreeCAD 或内部惯例当作 live 证据。
- `F-2-05`/`F-7-02` 的 UI 证据不解除 XJ 的许可/内核阻塞；不宣称任何 blocked/gated
  能力已通过。
- 不宣称 Phase 1/Gate/Stage/release 进展。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。**
