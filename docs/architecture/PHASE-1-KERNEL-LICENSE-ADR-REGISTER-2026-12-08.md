# Phase 1 内核 / 许可 / ADR 登记表（2026-12-08）

> 状态：**Proposed register；不是批准、不是实现授权、不是 Legal 结论、不是 W0
> 证据、不是 Gate/Stage/release 证据。**
> 适用范围：Phase 1（P1-A/P1-B）的几何内核、许可、显示管线、标准库/标准内容
> 阻塞；逐项映射到 AIRR、矩阵行、公开边界与 fail-closed 行为。
> 依据：`docs/parity/KERNEL-BOUNDARIES.md`、`ADR-MAP-10`（Owner 2026-12-05
> 只批准契约与门禁口径）、`docs/architecture/EXCEPTIONS.md`、
> `docs/parity/capability-ledger.json`、`ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST`、
> 2026-12-08 的 35 份 AIRR（全部 Draft/Pending）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release.**
> **本表不给出任何未经 Legal 的许可结论。** 现有 `blocked-license`/`blocked-kernel`/
> `excluded-import`/GPL 边界保持；`gated`/`not-implemented` 项不得因本表而视为可用。

---

## 1. 目的与使用规则

### 1.1 目的

1. 把 Phase 1 各 AIRR 中的内核/许可/显示/标准内容阻塞集中登记，避免“AIRR 批准”
   被误读为“内核/许可已就绪”。
2. 逐项列出：能力、当前状态、所需 ADR/Legal/内核证据、Owner（建议）、
   fail-closed 行为、依赖 AIRR/行、备注。
3. 作为 Batch 4/Batch 5 评审议程与后续 Owner/ARB/Legal 评审的共同引用表；
   不是替代 AIRR/ADR/EXCEPTIONS/KERNEL-BOUNDARIES 的权威。

### 1.2 状态词汇

| 状态 | 含义 | 产品要求 |
|---|---|---|
| `blocked-license` | 许可/授权范围未解决（现有公开结论或待 Legal） | 入口稳定失败；零 native/零写；不得静默 fallback |
| `blocked-kernel` | 内核能力缺失、仅 edge-only、或通式路径未证明 | 入口稳定失败；不得用近似几何/通用 healing 冒充 |
| `gated` | 入口被禁用/限制，可能有契约但未 full | 显示稳定原因；无占位/假成功；Agent 同门 |
| `not-implemented` | 无 evaluator/UI/FeatureType | 未知类型/方法/参数 fail-closed；不返回假成功 |
| `P2 / out-of-scope` | 不属于 Phase 1 | 不显示可执行入口；未知自定义特征/表只读诊断 |
| `partial` | 已有部分能力，但未达 full | 仅按能力账本标注；不得当 full/示例金标 |
| `pending-evidence` | W0/W0-B/W0-C 未 accepted | 不是许可状态；不得支撑 `F` |

> `blocked-license`/`blocked-kernel` 必须与 `KERNEL-BOUNDARIES.md` 的公开结论
> 一致；本表不新增、不解除任何例外。`reviewed`/`captured` 不等于 `accepted`；
> 当前 W0 `accepted=0`。

### 1.3 硬规则

1. 本表不创建/关闭 `EXCEPTIONS.md` 的 X-07/X-08/X-10 等例外；这些例外继续按
   总册与登记表复核。
2. 本表不批准 ADR/AIRR；只列“需要什么证据/决策”。任何状态变更须 ADR/AIRR +
   Legal（如涉及许可）+ 内核证据 + Owner/ARB，不能由代码/UI 单独改变。
3. 未列入白名单或无法证明的能力一律 fail-closed；不得用
   facets、近似几何、静默降低容差、旧 body、空表/假标准值冒充成功。
4. 公共仓只写脱敏类别/结论/公开行号；不写私有源码路径、密钥、native 构建证据。
5. 任何“可用/full/完成”宣称必须有对应 accepted 证据 + E0–E5（+E6）；本表
   不提供此类证据。
6. 本表不改变 Gate/Stage/release；也不改变 P1B 的 gated/blocked 状态。

---

## 2. 登记表

> “当前状态”按 2026-12-08 公开快照；所有 W0 行均为 `not-collected`（除 W0-A
> 5 行 `reviewed`）。Owner 均为**建议角色**，待 Owner/ARB 指派；Legal 未签字前，
> 所有许可相关项保持 open。

### 2.1 特征与几何内核（K-01..K-12）

| ID | 能力 | 当前状态 | 所需 ADR / Legal / 内核证据 | Owner（建议） | fail-closed 行为 | 依赖 AIRR/行 | 备注 |
|---|---|---|---|---|---|---|---|
| K-01 | Thicken（加厚） | **blocked-license** | ADR：licensed-scope 加厚改道或显式关闭；Legal：ACIS InterOp/ThickenSheet 范围；内核：S-K4 offset+sidewall/intersect/sew 逐案等价，或关闭 | Kernel/GS + Legal（待指派） | public/editor/web 稳定 `blocked-license`；零 native；旧几何保留；不改走 InterOp | `AIRR-P1A-F2`；`F-2-05`；`ui.thicken`；S-K4 | `KERNEL-BOUNDARIES` §3 明确；原生可运行≠可产品化；W0-B `F-2-05` not-collected |
| K-02 | Enclose（封闭面组→实体） | **gated / not-implemented** | ADR：`opEnclose` 变体/封闭性/保留侧；Legal/许可审计（按现有公开口径复核，本表不作结论）；内核：面求交/延伸/sew/closed-region 鲁棒性 | Kernel/GS + 后端（待指派） | gated；无 FeatureType/假实体；失败保留旧几何 | `AIRR-P1A-F2`；`F-2-06`；`opEnclose` | `ADR-MAP-10` 记录 MEDIUM；产品未暴露；W0-B `F-2-06` not-collected |
| K-03 | Face Blend | **gated / not-implemented** | ADR：`opFaceBlend` 变体/attached-detached/hold lines/limits/caps；内核：S-K1；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；未证 variant 稳定 unsupported；不得以基础 blend 代替 | `AIRR-P1A-F3`；`F-3-02`；`ui.faceBlend`；S-K1 | `ADR-MAP-10` 记录 HIGH；S-K1 not-run；W0-B `F-3-02` not-collected |
| K-04 | Body Draft | **gated / not-implemented** | ADR：`opBodyDraft`/parting-line/isocline；内核：S-K2；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；未证 variant 关闭；不得用近似拔模/渲染 draft 冒充 | `AIRR-P1A-F3`；`F-3-05`；S-K2 | `ADR-MAP-10` 记录 HIGH；依赖精确 isocline；W0-B `F-3-05` not-collected |
| K-05 | Rib（筋） | **gated / not-implemented** | ADR：Rib 域/目标/厚度/merge；内核：SweepFaces/OffsetEdges 暴露与测试；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；无 Rib 工具/FeatureType；不得以普通 extrude 冒充 | `AIRR-P1A-F4`；`F-4-01`；`ui.rib` | `KERNEL-BOUNDARIES` §2：SweepFaces/OffsetEdges“待暴露”；W0-B `F-4-01` not-collected |
| K-06 | External Thread | **gated / not-implemented** | ADR：ANSI/ISO 线程数据/装饰螺纹/盲孔终止；Legal：标准数据来源/许可/版本；内核：thread/cosmetic 或明确关闭 | 后端/数据 + Legal（待指派） | gated；无数据即不支持；不静默改螺距/孔径；不假装饰螺纹 | `AIRR-P1A-F4`；`F-4-04`（P1B）；`ui.thread` | 标准线程数据许可未决；W0-B `F-4-04` not-collected |
| K-07 | Curve Pattern | **gated / not-implemented** | ADR：路径/方向/锁定面/skip；内核：`opPattern` conformance（曲线路径）；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；未证路径/方向关闭；不得近似实例 | `AIRR-P1A-F5`；`F-5-03`；`ui.curvePattern` | `ADR-MAP-10` transform/pattern 内核 LOW，但应用身份/BOM 另门；W0-B `F-5-03` not-collected |
| K-08 | Delete Face（Heal/Cap/Leave open） | **blocked-kernel** | ADR：S-K3 局部修复白名单；内核：cap/repair seed 或显式 leave-open；Legal：任何局部 recipe 的许可审计 | Kernel/GS + 后端（待指派） | public/editor/web 稳定 `blocked-kernel`；face 删除拒绝；edge-only 保留；零 native/零写 | `AIRR-P1A-F7`；`F-7-02`；`ui.deleteFace`；S-K3 | `KERNEL-BOUNDARIES` §2 明确；ledger `ui.deleteFace=blocked-kernel`；W0-B `F-7-02` not-collected |
| K-09 | Replace Face | **gated / not-implemented** | ADR：S-K3；内核：replace 子集/offset/oppositeSense/邻面；Legal：局部修复 recipe 审计 | Kernel/GS + 后端（待指派） | gated；只允许逐案白名单；未证变体 unsupported | `AIRR-P1A-F7`；`F-7-04`；`ui.replaceFace`；S-K3 | `ADR-MAP-10` 记录 HIGH；不得用通用 healing；W0-B `F-7-04` not-collected |
| K-10 | Modify Fillet | **gated / not-implemented** | ADR：S-K1；内核：改半径/移除/重倒圆/多圆角交汇；Legal：按现有公开口径复核 | Kernel/GS + 后端（待指派） | gated；未证 variant 关闭；不得静默改半径 | `AIRR-P1A-F7`；`F-7-05`；`ui.modifyFillet`；S-K1 | `ADR-MAP-10` 记录 HIGH；S-K1 not-run；W0-B `F-7-05` not-collected |
| K-11 | Surface 7（Offset/Boundary/Fill/Move Boundary/Ruled/Mutual Trim/Constrained） | **gated / not-implemented** | ADR：7 工具类型/连续性/偏差/Guides；内核：S-K5 + op 能力契约；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；按 continuity 等级关闭；不得 facet/采样折线冒充 | `AIRR-P1B-F10`；`F-10-01`；`ui.surfaces`；S-K5 | `ADR-MAP-10` 记录 HIGH；S-K5 not-run；W0-B `F-10-01` not-collected |
| K-12 | Curve 11（Projected/3D Fit/Bridging/Composite/Intersection/Trim/Isocline/Offset/Isoparametric/Edit/Routing） | **gated / not-implemented** | ADR：11 工具/G0–G3/fit/approximate/routing/CSV；内核：curve create/edit/project 家族 conformance；Legal：FreeCAD 仅参考、不复制 LGPL | Kernel/GS + 后端（待指派） | gated；未证 G2/G3/近似/offset 变体 unsupported；不静默最近解 | `AIRR-P1B-F10`；`F-10-02`；`ui.curves`；S-K5 | `ADR-MAP-10` 记录 MEDIUM（G2/G3 HIGH）；W0-B `F-10-02` not-collected |

### 2.2 专业域（K-13..K-18）

| ID | 能力 | 当前状态 | 所需 ADR / Legal / 内核证据 | Owner（建议） | fail-closed 行为 | 依赖 AIRR/行 | 备注 |
|---|---|---|---|---|---|---|---|
| K-13 | Sheet Metal（14+ 工具/表/展开图） | **gated / not-implemented** | ADR：Sheet Metal 域/父特征/Finish/K/BA/BD/Relief/表；内核：F3 高风险语料；任何 thicken-sheet 依赖按 `blocked-license`；Legal：标准内容/库审计 | Kernel/GS + 后端（待指派） | 无钣金 FeatureType；无假展开/假表；thicken-sheet 依赖 fail-closed | `AIRR-P1B-F11`；`F-11-01`；`ui.sheetMetal` | `ADR-MAP-10` F3 HIGH；W0-B `F-11-01` not-collected |
| K-14 | Frames（profile/path/corner/cut list） | **gated / not-implemented** | ADR：Frame 域/profile 库/path/corner/Cut list；内核：sweep/trim/gusset/end cap；Legal：型材库来源/版本/许可 | Kernel/GS + 后端 + Legal（待指派） | gated；空库/无 version 即不支持；不编造型材；Cut list 不伪造 | `AIRR-P1B-F11`；`F-11-02`；`ui.frames` | 标准型材库许可/版本未决；W0-B `F-11-02` not-collected |
| K-15 | Flex PCB | **gated / not-implemented** | ADR：Flex PCB 域/转换/加厚/Finish Unfold；内核：F3 folded/flat 关系；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；Finish 不删几何以外事实；无假 unfold | `AIRR-P1B-F11`；`F-11-03` | `ADR-MAP-10` F3 HIGH；W0-B `F-11-03` not-collected |
| K-16 | Wrap | **gated / not-implemented** | ADR：`opWrap` Solid/Surface/Split/厚度/trim/anchor；内核：圆柱/圆锥包覆/展开/周期缝/相交；Legal/许可审计（按现有公开口径复核） | Kernel/GS + 后端（待指派） | gated；无假 wrap/纹理压印；目标不支持即拒绝 | `AIRR-P1B-F6`；`F-6-01`；`ui.wrap` | `ADR-MAP-10` 记录 HIGH；W0-B `F-6-01` not-collected |
| K-17 | Emboss | **gated / not-implemented** | ADR：先 Onshape live 语义（仓内 Help 无页面）；再定类型/内核/许可；内核：浮雕/包覆候选；Legal/许可审计 | Kernel/GS + 后端（待指派） | gated；无 live 证据不实现；不得以钣金 Form 的 emboss 冒充 | `AIRR-P1B-F6`；`F-6-02`（`ui.wrap`/`ui.decal` 为相邻能力，Emboss 无独立 ledger ID） | **W0-B `F-6-02` 需 live；可登记 `blocked-evidence`**；不得用 FreeCAD 补洞 |
| K-18 | Decal / 纹理显示管线 | **gated / not-implemented** | ADR：显示/纹理/贴花管线、图片资产/权限/许可、Drawings/Render Studio 边界；架构：iTwin WebGL 唯一；DanQing 独立（X-10） | 前端/显示 + 架构（待指派） | gated；无第二渲染/纹理权威；不改几何；资产未授权/缺失 fail-closed | `AIRR-P1B-F6`；`F-6-03`；`ui.decal`；X-10 | 图片资产许可未决；W0-B `F-6-03` not-collected；PBR/离线另立 ADR |

### 2.3 数据 / 导出 / 标准内容 / 字体（K-19..K-23）

| ID | 能力 | 当前状态 | 所需 ADR / Legal / 内核证据 | Owner（建议） | fail-closed 行为 | 依赖 AIRR/行 | 备注 |
|---|---|---|---|---|---|---|---|
| K-19 | MBD / PMI / GD&T / Inspection 数据层 | **gated / not-implemented** | ADR：公差/标注/Inspection 投影/默认公差库；S1 稳定面引用；Legal：标准库内容/来源/版本；STEP 导出另项 | 后端/数据 + S1 owner（待指派） | gated；无标注假数据；派生只读/Pause 时禁编辑；表是投影 | `AIRR-P1B-F12`；`F-12-01`；S1 | W0-B `F-12-01` not-collected；STEP 边界见 K-20 |
| K-20 | STEP 导出（MBD/制造导出） | **blocked-license** | Legal：ACIS InterOp/STEP/3D InterOp 授权；ADR：导出路线/格式/回滚；内核：未经授权不实现 | 后端/数据 + Legal（待指派） | 导出稳定 `blocked-license`；不生成部分文件；不调 InterOp/healing | `AIRR-P1B-F12`；`F-12-01`；`ADR-G0-07` | `KERNEL-BOUNDARIES` §3 `excluded-import`；`ADR-MAP-10` Foreign import BLOCKED-LICENSE；W0-B not-collected |
| K-21 | Materials / Appearance / 材料库内容 | **gated（部分 partial）** | ADR：外观五级/配置面颜色/PBR 边界/显示；Legal：材料库/官方库/CSV 内容许可；内核：质量属性/密度 oracle | 后端/数据 + 前端/显示 + Legal（待指派） | gated；无假材料/假颜色；零质量如实；不绕过 iTwin WebGL | `AIRR-P1B-F12`；`F-12-02`；`ui.material`/`ui.appearance`；`F-16-01`（配置面颜色） | ledger 两项 gated；W0-B `F-12-02` not-collected；PBR/DanQing 另立 ADR |
| K-22 | Text 字形 / 字体 provider | **gated / not-implemented；字体/解析器 blocked-license（Pending Legal）** | ADR：`ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT`（Draft）；Legal：字体/解析器/分发/嵌入；详细候选与许可分诊见 `PHASE-1-FONT-AND-GLYPH-LICENSE-REGISTER-2026-12-08.md`（本表不选型、不裁决）；内核：glyph 轮廓/布局/缓存；W0-A `SK-C20` live | 草图/后端 + Legal（待指派） | `sketch/text-*` 稳定码；无字体不静默替换；不产生假 profile；资源超限拒绝 | `AIRR-P1A-S4-ENTITIES`；`SK-C20`；`ui.sketchText`；D-R2 | provider 未建；字体/解析器许可未决；W0-A `SK-C20` reviewed 未 accepted；权威字体登记见字体表 |
| K-23 | 标准件 / 钻表 / 螺纹数据 / 标准库内容 | **gated / not-implemented** | ADR：Hole 钻表/标准孔径/Tap/PEM、Thread ANSI/ISO、Frame profile/Form、Material/Tolerance 库的数据契约；Legal：来源/许可/版本/再分发；内核：数据到几何的映射 | 后端/数据 + Legal（待指派） | 无数据/无版本即 gated/unsupported；不编造标准值；不静默改孔径/螺距；不空表冒充 | `AIRR-P1A-F4`（`F-4-03`/`F-4-04`）；`AIRR-P1B-F11`（`F-11-02`）；`AIRR-P1B-F12`（`F-12-01`/WP F12-04） | Hole 几何 partial，但标准数据未完成；W0-B 相关行 not-collected |

### 2.4 求解器与内核边界（K-24..K-27）

| ID | 能力 | 当前状态 | 所需 ADR / Legal / 内核证据 | Owner（建议） | fail-closed 行为 | 依赖 AIRR/行 | 备注 |
|---|---|---|---|---|---|---|---|
| K-24 | libslvs（草图求解器） | **blocked-license（X-08 open）** | ADR/AIRR：`AIRR-P1A-SOLVER-LICENSE`（**尚未起草**）+ artifact ADR；Legal：GPL-3.0-only/SBOM/provenance/纯 SaaS 姿态；内核/solver：13/21 实体、15 约束、10 尺寸行（9 类 + SK-D10） conformance | Solver owner + Legal/合规（待指派） | 不进客户端/on-prem 产物；只在专用 worker；SBOM 门；无 GPL 回落；未 conformance 不换后端 | `AIRR-P1A-SOLVER-WORKER`；S3；`EXCEPTIONS X-08` | GPL 纯 SaaS 边界不变；不得宣称 on-prem/客户端合规；W0 不改变 |
| K-25 | TrueForm（真形） | **gated / not-implemented（M0）** | ADR：`ADR-G0-05` + `ADR-MAP-10` TF0–TF7；内核：SAB/双后端/迁移/回滚/性能/Legal；架构：只经 `SolidKernel.h` | Kernel/架构 + Owner/ARB（待指派） | 不接产品写路径；不双写；未知 tag/版本拒绝；ACIS 单后端诚实 | 全几何；`ADR-MAP-10` §6 | M1 未启动；非可用第二后端；不得宣称 dual PASS |
| K-26 | ACIS 边界（跨切面） | **blocked-license（排除项）/ gated（未证变体）** | ADR：`docs/adr/0021-acis-exposure-expansion.md` 协议；Legal：每 op 许可审计；内核：native ctest + PSBRep op + editor IPC + backend evaluator + 真栈 + 示例批次 | Native/架构 + Legal（待指派） | BRep policy/白名单；未知 op `blocked-unknown-capability`；blocked-license/kernel 稳定；零 native | 全几何；`KERNEL-BOUNDARIES`；`ADR-MAP-10` | 仅 Modeler+Polyhedra；InterOp/healing/STEP/IGES 不接；新暴露须逐 op 审计 |
| K-27 | Native PSBRep 运行时能力门（X-07） | **gated（X-07 open）/ fail-closed for unverified addon** | 证据：X-07 退出项（真栈剩余、发布产物携带/记录、托管 native CI、Linux/ABI、进程内旁路约束）；ADR：无新 ABI；按现有握手契约 | Native/架构 + 发布（待指派） | addon 缺失/版本或 opCount 不匹配 → `blocked-unknown-capability`；零 native；包含 2D 入口按现有公开口径 fail-closed | 所有 native 几何；`EXCEPTIONS X-07`；`PUBLIC-BLOCKED-CAPABILITY-GATE` | X-07 保持 open；不宣称 S-11/运行时冻结；无 release |

---

## 3. 与现有 KERNEL-BOUNDARIES / EXCEPTIONS 的差异

> 本节回答“为什么要另立登记表”，不改变任何既有文档的权威。

### 3.1 与 `KERNEL-BOUNDARIES.md` 的差异

1. **粒度**：`KERNEL-BOUNDARIES.md` 是 **op/ACIS 级许可与产品结论**（公开脱敏，
   2026-11-19 v0），覆盖 Modeler+Polyhedra 已用/待暴露/排除项；本表是
   **Phase 1 能力/AIRR/矩阵行级的阻塞登记**，包含 ADR 前置、Owner、W0 行和
   fail-closed 行为。
2. **范围**：本表额外覆盖 TrueForm、libslvs、Text 字体/字形、标准件/钻表/螺纹
   数据、材料/公差/型材/Form 库、Decal/显示管线、MBD/STEP、X-07 native 门；
   这些不在 `KERNEL-BOUNDARIES.md` 的 op 表内。
3. **P1B 映射**：本表列出 F-6/F-10/F-11/F-12/F-16 等 P1B 行与 W0-B P1B 17 行
   的关系；`KERNEL-BOUNDARIES.md` 不按 P1A/P1B 或 W0 组织。
4. **“待暴露”口径**：`KERNEL-BOUNDARIES.md` 把 SweepFaces/OffsetEdges/Emboss/
   IntersectSheetFaces/TransformSubEntity/BooleanCut 等标为“待暴露/原生已实现/
   产品待接线”；本表不把“待暴露”当可用，统一记为 `gated`/`not-implemented`，
   并要求 AIRR/ADR/真栈证据。
5. **不矛盾项**：Thicken `blocked-license`、Delete Face `blocked-kernel`、
   STEP/healing `excluded-import` 与本表一致；本表不新增/不解除这些结论。

### 3.2 与 `EXCEPTIONS.md` 的差异

1. `EXCEPTIONS.md` 是 **P0 规则例外/债务登记**（X-01..X-34），有 Owner、失效
   日期、退出计划；本表是能力/许可/ADR 阻塞登记，不创建新例外。
2. 本表引用 **X-07**（native 运行时握手/残余）、**X-08**（libslvs GPL 纯 SaaS）、
   **X-10**（DanQing 独立渲染）等；这些例外保持 open，不因本表而关闭。
3. 本表不改变例外计数/失效日期；任何例外关闭须按 `EXCEPTIONS.md` 的退出计划
   与证据执行。
4. 本表比例外表更“产品能力导向”：把 `blocked-license`/`blocked-kernel` 映射到
   AIRR/矩阵行/UI 入口；例外表更“规则/架构债务导向”。

### 3.3 与 AIRR/ADR 的差异

1. AIRR 回答“功能实现就绪性”；ADR 回答“架构/接口/许可决策”；本表回答
   “Phase 1 还有哪些内核/许可/显示/标准内容阻塞、需要什么证据、如何 fail-closed”。
2. AIRR 批准不等于本表任何项关闭；本表任何项关闭也不等于 AIRR 批准。
3. ADR-MAP-10 已 Owner 批准的是**契约与门禁口径**，不是新 op/F2/F3 实现、
   native 接线、发布或 TrueForm cutover；本表按该口径登记，不扩大其效力。

---

## 4. 需要启动的 ADR / Legal / 证据工作（摘要）

> 仅列工作项，不代表已批准/已排期。

| 类别 | 工作项 | 关联项 |
|---|---|---|
| 内核 ADR | S-K1（blend overflow/variable/full-round/face-blend） | K-03/K-10 |
| 内核 ADR | S-K2（parting-line/body draft/isocline split） | K-04 |
| 内核 ADR | S-K3（delete/replace face 局部修复白名单） | K-08/K-09 |
| 内核 ADR | S-K4（offset 鲁棒性/thicken 改道或关闭） | K-01/K-11 |
| 内核 ADR | S-K5（surface continuity/self-shadow/isocline） | K-11/K-12 |
| 内核/域 ADR | Enclose/Trim/Sew、Rib、Curve Pattern、Hole/Thread 的 op/域契约与许可审计 | K-02/K-05/K-06/K-07 |
| 域 ADR | Sheet Metal/Frames/Flex PCB 域契约与标准库 | K-13/K-14/K-15 |
| 域 ADR | Wrap/Emboss 类型/内核/许可 | K-16/K-17 |
| 显示 ADR | Decal/纹理/图片资产 + Appearance/PBR/DanQing 边界 | K-18/K-21 |
| 数据 ADR | MBD 公差/标注/Inspection 投影/默认公差库 | K-19/K-23 |
| 字体 ADR | Text glyph/font provider（已 Draft）+ 字体许可 | K-22 |
| 求解器 AIRR/ADR | `AIRR-P1A-SOLVER-LICENSE`（未起草）+ SBOM/artifact/provenance | K-24 |
| 内核 ADR | ADR-G0-05 + TF0–TF7 TrueForm 阶梯 | K-25 |
| 许可 ADR | ADR-0021 ACIS exposure 协议 + 逐 op 许可审计 | K-26 |
| 证据 | X-07 剩余真栈/发布产物/托管 CI/Linux/ABI | K-27 |
| Legal | ACIS/STEP/InterOp/healing、标准件/钻表/螺纹、型材/Form/材料/公差库、字体、图片资产、libslvs | K-01/K-06/K-13/K-14/K-18/K-19/K-20/K-21/K-22/K-23/K-24 |
| 证据 | W0-B P1B 17 行 + W0-C 22 行 + W0-A/W0-B P1A | 全表 |

> 未列出的能力不得默认“无阻塞”；任何新增内核/许可/标准内容/显示能力都必须
> 先补本表 + ADR/AIRR + Legal（如适用）。

---

## 5. 不宣称

- 不宣称本表已批准/已冻结；它是 Proposed register。
- 不宣称任何 `blocked-license`/`blocked-kernel` 项已解除；Legal 未签字前保持
  blocked/open。
- 不宣称任何 `gated`/`not-implemented` 项已实现/已产品启用。
- 不宣称 Thicken/STEP/InterOp/healing/libslvs/TrueForm/ACIS 边界有任何变化。
- 不宣称 W0 已采集/已接受；`accepted=0`；`reviewed` 不等于 accepted。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 6. 复核与签字（空白）

| 角色 | 姓名/状态 | 复核范围 | 日期 | 结果 |
|---|---|---|---|---|
| Owner/ARB |  | 全部登记项/优先级 |  |  |
| Kernel/GS owner |  | K-01..K-18/K-25..K-27 |  |  |
| Solver owner |  | K-24 |  |  |
| Legal/合规 |  | 全部许可相关项 |  |  |
| 数据/后端 |  | K-06/K-13/K-14/K-19..K-23 |  |  |
| 前端/显示 |  | K-18/K-21 |  |  |
| Native/发布 |  | K-26/K-27 |  |  |

> 当前空白；本表不预填任何签字或许可结论。
