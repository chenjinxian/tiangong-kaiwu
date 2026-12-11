# P1 AIRR Batch 4（P1-B 规划）评审议程（2026-12-08）

> 状态：**Proposed review agenda；不是 AIRR 批准、不是实现授权、不是 W0 证据、
> 不是 Gate/Stage/release 结论。**
> 依据：`AIRR-P1-REVIEW-PACKET-2026-12-08.md`、Batch 0/1 决策记录、Owner
> 2026-12-08 `D-P1-01` 选项 A（两环 Phase 1）、Onshape live 1:1、FreeCAD 仅作
> 实现参考。
> 证据快照：矩阵 145 行；W0 `reviewed=5`、`not-collected=140`、`accepted=0`；
> **W0-B P1B 17 行全部 `not-collected`**；W0-C 22 行全部 `not-collected`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release.**
> D-R7 仍 **open**；本议程只提供选项与建议，不代替 Owner 裁决；本议程不是
> P1-B 开工授权。

---

## 1. 批次目标

1. 对 5 份 P1-B AIRR（F-6/F-10/F-11/F-12/F-16）做**规划与 ADR 就绪性**评审，
   不是实现评审、不是证据验收。
2. 逐份确认矩阵覆盖行、跨 AIRR 依赖、内核/许可/显示管线/标准库阻塞、W0 证据门。
3. 由 Owner **一次性**裁决 **D-R7：P1B 排期与 gated 诚实**（Batch 0 指定
   Batch 4；Batch 3 议程也可记录；不得双批重复裁决）。
4. 形成 ADR/Legal/内核 Spike/标准库/显示管线的行动清单与责任人建议。
5. 明确：**P1B 规划不阻塞 P1A 实现节奏**（建议，须 D-R7 裁决）；未实现的
   P1B 能力保持 `gated`/`blocked`，不得占位、不得假成功。

> **本议程的排期立场（建议，非裁决）**：P1B 不进入 P1-A 实现波次；P1B AIRR
> 只做规划/条件批准；未实现能力保持 gated/blocked，不占位、不假成功。该立场
> 须 Owner 在 D-R7 正式确认；确认前不构成任何实现授权。

**非目标**：

- 不在本议程批准 P1B 实现、不新开 FeatureType、不铺 UI、不改 schema/RPC。
- 不以 AIRR 评审替代 W0-B/W0-C 证据；`accepted=0` 不变。
- 不改变 Thicken/STEP/libslvs 等许可阻塞，不代替 Legal。
- 不改变 Gate/Stage/release，不构成排期承诺。

---

## 2. AIRR 清单与状态（5 份，全部 Draft/Pending）

| # | AIRR | 范围 | 矩阵行 | 状态 | 需 ADR | 关键阻塞 |
|---|---|---|---|---|---|---|
| 1 | `AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08` | Wrap/Emboss/Decal | `F-6-01..03`（3 行，P1B） | Draft/Pending | 是：Wrap/Emboss 新类型/内核/许可；Decal 显示/纹理/图片资产 | Emboss 仓内 Help 无页面，必须 live；Wrap 仅圆柱/圆锥目标；Decal 显示管线与图片许可 |
| 2 | `AIRR-P1B-F10-SURFACES-CURVES-2026-12-08` | Surface 7 + Curve 11 | `F-10-01/02`（2 行，P1B） | Draft/Pending | 是：18 工具类型、曲面/曲线内核、连续性/偏差、list | 曲面/曲线内核与 G2/G3、offset 鲁棒性、Constrained Surface、Curves/Surfaces list |
| 3 | `AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08` | Sheet Metal/Frames/Flex PCB | `F-11-01..03`（3 行，P1B） | Draft/Pending | 是：钣金父特征/表/展开、折弯计算、Form/Profile 库、Flex PCB | 钣金/展开/折弯内核；profile/Form 库许可/版本；Cut list；Flex PCB 域状态 |
| 4 | `AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08` | MBD/Materials/Appearance/Tables | `F-12-01..03`（3 行，P1B） | Draft/Pending | 是：公差/标注/Inspection 投影、默认公差库、材料库、表、STEP 许可 | STEP 导出 `blocked-license`；MBD 依赖 S1 面引用；标准内容许可；Custom Tables 依赖 F-17 P2 |
| 5 | `AIRR-P1B-F16-CONFIGURATIONS-2026-12-08` | Part Studio/Variable Studio 配置 | `F-16-01`（1 行，P1B）；关联 `FT-10`/`UI-08` | Draft/Pending | 是：Config 身份/输入/覆盖/可见性/抑制/插入/schema | S6 config 身份；S2-04 动态抑制；Assembly 配置不在本 AIRR；F-17 配置 P2；`FT-10`/`UI-08` 证据未采 |

> 5 份均为 **Draft / Pending；未签字**。本议程不预填任何批准。

---

## 3. 覆盖矩阵行与证据状态

### 3.1 Batch 4 直接覆盖行（12 行）

> 来源：`docs/parity/phase1-parity-matrix.json` 与
> `docs/parity/ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`。

| AIRR | 矩阵行 | Onshape 基准 | phase | W0 证据 | 验收 |
|---|---|---|---|---|---|
| F-6 | `F-6-01` | Wrap | P1B | `not-collected` | `not-started` |
| F-6 | `F-6-02` | Emboss | P1B | `not-collected` | `not-started` |
| F-6 | `F-6-03` | Decal | P1B | `not-collected` | `not-started` |
| F-10 | `F-10-01` | Surface 7 tools | P1B | `not-collected` | `not-started` |
| F-10 | `F-10-02` | Curve 11 tools | P1B | `not-collected` | `not-started` |
| F-11 | `F-11-01` | Sheet Metal | P1B | `not-collected` | `not-started` |
| F-11 | `F-11-02` | Frames | P1B | `not-collected` | `not-started` |
| F-11 | `F-11-03` | Flex PCB | P1B | `not-collected` | `not-started` |
| F-12 | `F-12-01` | MBD/PMI/GD&T/Inspection | P1B | `not-collected` | `not-started` |
| F-12 | `F-12-02` | Materials/Appearance | P1B | `not-collected` | `not-started` |
| F-12 | `F-12-03` | Tables（Hole/Variable/Inspection/Custom） | P1B | `not-collected` | `not-started` |
| F-16 | `F-16-01` | Configurations | P1B | `not-collected` | `not-started` |

> 12 行全部 `not-collected`；没有任何一行可标 `F`，也没有 `accepted` 证据。

### 3.2 W0-B P1B 17 行：Batch 4 只覆盖 12 行

> W0-B P1B 17 行来自 `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`「P1B 后续（17 行）」。
> 其中 12 行由 Batch 4 的 5 份 AIRR 直接覆盖；另 5 行由 Batch 3 的 F-4/F-9
> AIRR 覆盖。**Batch 4 不得宣称 17 行关闭，也不得替 F-4/F-9 作批准。**

| 矩阵行 | Onshape 基准 | 归属 AIRR | 归属批次 | W0 证据 |
|---|---|---|---|---|
| `F-4-04` | External Thread | `AIRR-P1A-F4-WALL-HOLE-THREAD` | Batch 3 | `not-collected` |
| `F-6-01` | Wrap | `AIRR-P1B-F6` | **Batch 4** | `not-collected` |
| `F-6-02` | Emboss | `AIRR-P1B-F6` | **Batch 4** | `not-collected` |
| `F-6-03` | Decal | `AIRR-P1B-F6` | **Batch 4** | `not-collected` |
| `F-9-01` | Derived | `AIRR-P1A-F9-PARAMETRIC-REUSE` | Batch 3 | `not-collected` |
| `F-9-03` | Query Variable | `AIRR-P1A-F9` | Batch 3 | `not-collected` |
| `F-9-04` | Composite Part | `AIRR-P1A-F9` | Batch 3 | `not-collected` |
| `F-9-05` | Tag | `AIRR-P1A-F9` | Batch 3 | `not-collected` |
| `F-10-01` | Surface 7 tools | `AIRR-P1B-F10` | **Batch 4** | `not-collected` |
| `F-10-02` | Curve 11 tools | `AIRR-P1B-F10` | **Batch 4** | `not-collected` |
| `F-11-01` | Sheet Metal | `AIRR-P1B-F11` | **Batch 4** | `not-collected` |
| `F-11-02` | Frames | `AIRR-P1B-F11` | **Batch 4** | `not-collected` |
| `F-11-03` | Flex PCB | `AIRR-P1B-F11` | **Batch 4** | `not-collected` |
| `F-12-01` | MBD/PMI/GD&T/Inspection | `AIRR-P1B-F12` | **Batch 4** | `not-collected` |
| `F-12-02` | Materials/Appearance | `AIRR-P1B-F12` | **Batch 4** | `not-collected` |
| `F-12-03` | Tables | `AIRR-P1B-F12` | **Batch 4** | `not-collected` |
| `F-16-01` | Configurations | `AIRR-P1B-F16` | **Batch 4** | `not-collected` |

### 3.3 W0-C 的 P1B/混合行

W0-C 共 22 行（`FT-01..FT-12` + `UI-01..UI-10`），全部 `not-collected`。与
Batch 4 直接相关的是：

| 矩阵行 | 内容 | phase | W0 证据 | 归属/依赖 |
|---|---|---|---|---|
| `FT-10` | Configurations 树行 | P1B | `not-collected` | F-16 消费；证据由 S6/S7 计划 |
| `UI-08` | 配置 UI | P1B | `not-collected` | F-16/S7；不得由 F-16 AIRR 单独关闭 |
| `FT-09` | Variables/Variable Studio 行 | P1A/P1B | `not-collected` | S6/S7；F-16 的 Variable Studio 配置依赖 |

> Batch 4 的 5 份 AIRR 都依赖 UI 框架（`UI-01/02/06/07` 等）与
> `FT-01..FT-12` 树/状态行；这些由 Batch 5 的 S7/S6 负责，不在本批重复实现或
> 重复批准。

### 3.4 矩阵总量口径

- 矩阵 145 行；`P1A` 123 行、`P1B` 19 行、`P1A/P1B` 混合 1 行、`P2` 2 行
  （按 phase 分组；JSON 头部 `byPhase` 把混合行同时计入 P1A/P1B）。
- W0 未 accepted 队列 143 行（含 5 reviewed）+ out-of-scope 2 行
  （`F-9-06`、`F-17-01`）；**in-scope 未采集 138 行**。
- 状态：`reviewed=5`、`not-collected=140`、`accepted=0`。
- **口径说明**：队列“未 accepted 143”= 145 − 2 out-of-scope，包含 5 个
  `reviewed`（未 `accepted`）；矩阵 raw `not-collected=140` 含 2 个 out-of-scope。
  按 raw 状态，in-scope 未采集 = 140 − 2 = **138**。该差异是计数口径，不改变
  证据状态；Batch 3 议程已记录同一差异。
- 能力账本 `full=0`；Batch 4 不改变任何能力状态。

---

## 4. D-R7：P1B 排期与 gated 诚实（Owner 裁决）

### 4.1 现状

- D-R7 自 Batch 0 起保持 **open**；Batch 0 记录指定“Batch 4 裁决 D-R7”。
- Batch 3 评审议程（2026-12-08）也把 D-R7 纳入 Batch 3，并允许延到 Batch 4；
  为避免双批各自裁决，本议程建议：**D-R7 只裁决一次**，优先按 Batch 0 在
  Batch 4 裁决；若 Batch 3 已记录，Batch 4 直接消费并在签字表登记“已由
  Batch 3 裁决”，不重复裁决。决定覆盖 W0-B P1B 17 行（Batch 3 的 5 行 +
  Batch 4 的 12 行）与 W0-C 相关行。
- 本议程不预填裁决；以下为选项与影响，供 Owner/ARB 决定。

### 4.2 选项

| 选项 | 内容 | 优点 | 风险 |
|---|---|---|---|
| **A（建议）** | P1B 不阻塞 P1A；P1B AIRR 可先做“规划/条件批准”，实现必须等 P1A 前置门、W0 accepted、对应 ADR/Legal/内核/显示/标准库门与 Owner 开工指令 | 保住 P1A 关键路径；给 F-10/F-11 长周期 ADR/Spike 留时间；不占位 | 需要持续维护 gated 诚实；P1B 团队可能被误解为已开工 |
| B | P1B 与 P1A 并行实现，按行独立门控 | 提前暴露集成问题 | 抢占内核/UI/证据资源；容易用占位/假 partial 填 UI；违背“P1B 不阻塞 P1A”的初衷 |
| C | P1B 全部推迟到 P1A 完成后再评审 | 管理简单 | F-10/F-11 内核/许可/标准库长周期工作无法提前启动；后期风险集中 |

### 4.3 建议（A）的完整语义

1. **排期**：P1B 不进入 P1-A 实现波次；P1B AIRR 评审可先做“规划就绪/条件批准”，
   不等于实现授权。
2. **实现前置**（逐能力，全部满足才可开工）：
   - 对应 W0-B P1B 行 `accepted`（或 Owner 裁决的 `blocked-evidence`，且不影响
     该能力实现判断）；
   - P1A 前置 S1/S2/S5/S6/S7 对应门通过（尤其 S1 身份、S2 history/ports、
     S5 manifest、S6 config/version 身份、S7 UI 框架）；
   - 对应内核/许可/显示/标准库 ADR/Legal/证据关闭（见 §5 与
     `PHASE-1-KERNEL-LICENSE-ADR-REGISTER-2026-12-08.md`）；
   - Owner 明确开启 P1B 波次并记录发布/证据门。
3. **gated 诚实**：
   - 未实现能力的入口 `gated`/`disabled`，显示稳定原因；不得静默 no-op、
     不得“点得进去但假成功”、不得用 placeholder 几何/材质/表格冒充。
   - `blocked-license`/`blocked-kernel` 必须在 public/editor/web 入口 fail-closed；
     backend/native 不得被触达。
   - 不得把 P1B 能力标为 `partial`/`full` 以占位；能力账本保持
     `gated`/`blocked`/`not-implemented`。
   - 不得用 FreeCAD/Help/内部惯例补 W0 证据；不得以近似几何、
     假表格、假标准件、假字体通过演示。
   - Agent/自动化入口与 UI 同门；不得由 Agent 绕过 gated。
4. **不改变**：D-R7 裁决不改变任何 AIRR 状态、不改变 W0 证据、不改变
   Legal 结论、不改变 Gate/Stage/release。

### 4.4 裁决记录（空白）

| 决策 | 决定（A/B/C/修改后批准） | 条件 | 签字人 | 日期 |
|---|---|---|---|---|
| D-R7 |  |  |  |  |

> 若 Batch 3 已记录 D-R7，本行登记“已由 Batch 3 裁决”并附引用，不重复裁决；
> 若两批均未决，保持 open，P1B 继续 gated/blocked。

---

## 5. 内核 / 许可 / 显示管线 / 标准库阻塞

> 本表只登记“实现前必须关闭什么”，**不作任何许可结论**。逐项详情与 Owner/
> fail-closed 见 `PHASE-1-KERNEL-LICENSE-ADR-REGISTER-2026-12-08.md`。
> 现有公开边界：`docs/parity/KERNEL-BOUNDARIES.md`（ACIS 仅 Modeler+Polyhedra；
> ThickenSheet `blocked-license`；DeleteFaces `blocked-kernel`；STEP/healing/InterOp
> `excluded-import`）与 `ADR-MAP-10`（op 级契约/高风险 Spike；本批不替代）。

| 领域 | AIRR/行 | 阻塞 | 当前状态 | 实现前必须 | fail-closed |
|---|---|---|---|---|---|
| Wrap | F-6-01 | 圆柱/圆锥包覆/展开内核与许可；目标限制 | `gated`/`not-implemented` | 专用 op/Spike（Wrap/Emboss 不在 S-K1..S-K5 清单，需另立）+ 许可审计 + live W0 | gated；不进入 native；无假 wrap |
| Emboss | F-6-02 | 语义未采集；仓内 Help 无页面；内核/许可 | `gated`/`not-implemented`；`blocked-evidence` 候选 | Onshape live 先采集；再定 FeatureType/内核/许可 ADR | gated；无证据不实现 |
| Decal/显示 | F-6-03 | 图片资产、纹理/贴花显示管线；iTwin WebGL 唯一底座 | `gated`/`not-implemented` | 显示/纹理管线 ADR；图片资产许可/存储/权限；Drawings/Render Studio 边界 | gated；无第二渲染器；不改几何 |
| 曲面 7 | F-10-01 | 曲面内核/连续性/偏差；offset/constrained 鲁棒性 | `gated`/`not-implemented` | ADR-MAP-10 S-K5 + op 能力契约 + 几何 oracle | 按连续性/变体关闭；不得 facet 冒充 |
| 曲线 11 | F-10-02 | G0–G3/Bridging/fit/approximate/routing；曲线身份 | `gated`/`not-implemented` | 内核 ADR/Spike + 容差/偏差 oracle；FreeCAD 仅参考不复制 | 未证变体 unsupported；不得近似拟合冒充 |
| 钣金 | F-11-01 | 折弯/展开/K/BA/BD/表/父特征；thicken-sheet 依赖 | `gated`/`not-implemented` | 域 ADR + F3 高风险 Spike；任何 thicken-sheet 依赖按 `blocked-license` | 无钣金入口；无假展开/表 |
| 框架 | F-11-02 | profile/path/corner/cut list；标准型材库 | `gated`/`not-implemented` | 域 ADR + 库许可/版本/内容 + 几何 oracle | gated；空库不假造型材 |
| Flex PCB | F-11-03 | Flex 域/展开/Finish；PCB Studio 集成 | `gated`/`not-implemented` | 域 ADR + 内核/证据 + 与 Part Studio 边界 | gated；Finish 不删几何以外事实 |
| MBD/PMI | F-12-01 | 公差/标注数据层；面引用依赖 S1 | `gated`/`not-implemented` | 数据层 ADR + S1 稳定面引用 + 公差库内容许可 | gated；无标注假数据 |
| STEP 导出 | F-12-01 | ACIS InterOp/STEP 未授权 | `blocked-license` | Legal/授权；否则保持 fail-closed | 导出 `blocked-license`；不生成文件；不调 InterOp |
| 材料/外观 | F-12-02 | 材料库内容/许可；PBR/显示管线 | `gated`/`partial` | 材料库/内容许可 + 显示 ADR + 质量属性 oracle | gated；不假造材料/外观 |
| 默认公差库/标准内容 | F-12-01（WP F12-04） | ISO 2768 等标准内容/来源/版本/许可 | `gated`/`not-implemented` | Legal/来源/版本；库结构与权限；不得自造标准值 | 空库/未授权即 gated |
| Tables | F-12-03 | Hole/Variable/Inspection 投影；Custom P2 | `gated`/`not-implemented`；Custom `P2/out-of-scope` | 表投影 ADR/schema；F-17 P2 重新准入 | Custom 不实现、不占位；未知表 fail-closed |
| Configurations | F-16-01 | S6 config 身份/schema；动态抑制；Assembly 配置另域 | `gated`/`not-implemented` | S6 ADR/schema + S2-04 + S7；`FT-10`/`UI-08` 证据 | gated；无配置假切换 |
| 标准件/钻表/螺纹数据 | F-4-03/F-4-04（Batch 3 关联） | 标准孔径/钻表/Tap/PEM/ANSI-ISO 螺纹数据来源/许可/版本 | `gated`（数据未完成） | Legal/来源/版本；数据契约；不得编造标准值 | 无数据即 gated/不支持；不静默改孔径 |
| 求解器/libslvs | S3/S4（横切） | GPL-3.0-only；纯 SaaS 姿态；SBOM/provenance | `blocked-license`（X-08 open） | `AIRR-P1A-SOLVER-LICENSE`（尚未起草）+ Legal/SBOM/artifact | 不进客户端/on-prem；专用 worker；无 GPL 回落 |
| TrueForm | 全几何（横切） | M0 脚手架；只经 `SolidKernel.h` | `gated`/`not-implemented` | ADR-G0-05 + ADR-MAP-10 TF0–TF7；M1 准入/双后端/迁移/回滚 | 不接产品写路径；不双写；未知 tag 拒绝 |
| ACIS 边界 | 全几何（横切） | 仅 Modeler+Polyhedra；InterOp/healing/STEP/IGES 排除 | `blocked-license`（排除项）/`gated`（未证变体） | ADR-0021 协议 + license audit + native ctest + PSBRep/editor/backend/真栈 | 稳定 `blocked-license`/`blocked-kernel`/`blocked-unknown-capability`；零 native |

> 本表**不**宣称任何 `blocked-license` 项可获得授权，也不宣称任何 `gated` 项
> 已具备内核/许可证据。Legal 未签字前，全部保持 blocked/open。

---

## 6. 证据门

### 6.1 计数快照

| 证据集 | 行数 | 状态 | 备注 |
|---|---:|---|---|
| W0-A 草图 | 70 | 5 `reviewed`（Conic/Text/Normal/Curvature/Flow）+ 65 `not-collected`；`accepted=0` | 不因 `reviewed` 视为接受 |
| W0-B P1A 特征 | 34 | 全部 `not-collected` | 含 Thicken/Enclose/Face Blend/Body Draft/Rib 等 P1A 行 |
| W0-B P1B 特征 | 17 | 全部 `not-collected` | Batch 4 直接 12；Batch 3 归属 5 |
| W0-C 树/UI | 22 | 全部 `not-collected` | 含 `FT-10`、`UI-08`、混合 `FT-09` |
| out-of-scope | 2 | `not-collected` | `F-9-06`、`F-17-01`；不采为实现门 |
| 合计 | 145 | `reviewed=5`、`not-collected=140`、`accepted=0` | 未 accepted 143 + out-of-scope 2；未采集 138 |

> 计数口径同上：143 含 5 个 `reviewed`（未 accepted）；raw `not-collected=140`
> 含 2 个 out-of-scope；in-scope 未采集 = 138。任何口径都**不**表示证据已关闭。

### 6.2 规则

1. 只有 `accepted` 证据可支撑 `F`；`reviewed`/`captured` 不够。
2. `accepted` 需 Onshape live 原始证据 + 第二人复核；原始 DOM/截图/trace/
   oracle 留私有通道，公共仓只放脱敏指针。
3. 无法采集登记 `blocked-evidence` + 原因 + Owner 裁决；**不得用 Help/FreeCAD/
   内部惯例补洞**。
4. `accepted` 不等于 `F`：仍需玄镜 E0–E5（E2 真栈、E3 UI、E4 几何、E5 失败/
   undo/冷开）；性能行需 E6，且数值/机器/fixture/seed 待 Owner 批准。
5. Batch 4 的证据门是 **W0-B P1B 17 行 + W0-C 相关行**；其中 5 行属 Batch 3
   （F-4-04、F-9-01/03/04/05），Batch 4 只能记录依赖，不能代批。
6. 不允许以“AIRR 已评审/条件批准”宣称证据已采集；当前 `accepted=0`。

---

## 7. 跨 AIRR 依赖

### 7.1 上游依赖（Batch 4 消费）

| AIRR | 上游 | 依赖内容 | 说明 |
|---|---|---|---|
| F-6 | S5、S2-02/06、S7、S8；`AIRR-P1A-F2` | 新 FeatureType/manifest/params；ports/undo；UI/预览；W0/真栈证据；Wrap solid Result 语义 | 若目标为曲面，另需 F-10 曲面输出；Decal 与 F-12 外观共用显示 ADR |
| F-10 | S1、S2、S5、S7、S8；`AIRR-P1A-F8` | 边/面/曲线持久引用；FeatureOp/ports/undo；manifest；UI/曲线-曲面 list；证据 | F-10 输出被 F-2/F-5/F-6 消费；F-8 提供 plane/axis/MC |
| F-11 | S1、S2、S5、S7、S8；F-2/F-5/F-10；F-12（材料/外观可选） | 面/边/体引用；history/ports；manifest；UI/表/展开图；基础造体/pattern/split/曲线曲面；材料/外观 | 标准型材/Form 库独立许可；thicken-sheet 依赖按 blocked-license |
| F-12 | S1、S2、S5、S6、S7、S8；F-4（Hole）、F-9-02（Variable）、F-16（配置）、F-17（Custom P2） | 稳定面引用；事务/undo；manifest；config/version 身份；UI/表；W0；孔/变量/配置/自定义表边界 | STEP 导出 `blocked-license`；MBD 不依赖 STEP 才能做标注数据层 |
| F-16 | S1、S2-04、S5、S6、S7；F-9-02；F-17（P2） | 实例/pattern seed 引用；抑制级联；manifest/params；ConfigId/ConfigContext；UI/树 | Assembly 配置归装配域、不在本 AIRR；FeatureScript 配置 P2 |

### 7.2 下游/同批边界

- F-6 与 F-10 的曲面/曲线目标、F-12 外观与 F-6 Decal 共用显示管线 ADR；不得各自
  新建第二套渲染/纹理权威。
- F-10 的曲线/曲面可作为 F-2 Sweep/Loft、F-5 Pattern、F-6 Wrap 的输入；这些消费
  关系必须在各 AIRR 的输入端口/引用契约中显式，不得隐式共享几何。
- F-11 的 Cut list 与装配/BOM 域的边界：本 AIRR 只做 Part Studio 内数据，
  装配/BOM 另域。
- F-12 的 Inspection/Hole/Variable 表是 params 投影，不是第三数据源；Custom
  Tables 严格依赖 F-17 P2。
- F-16 的 `FT-10`/`UI-08` 证据由 S6/S7 计划；F-16 不能单独关闭 W0-C 行。

### 7.3 跨批次依赖

- Batch 1/2/3 输出是 Batch 4 的实现前置：S1 身份、S2 history/ports/undo、
  S5 Feature Platform、S6 数据最小集、S7 UI 框架、S8 证据。
- Batch 3 的 5 个 P1B 行（`F-4-04`、`F-9-01/03/04/05`）与本批共同组成
  W0-B P1B 17 行；P1B 证据关闭必须两批协同。
- Batch 5 的 S6/S7/S8 为 F-16/F-12/F-6 等提供数据/UI/证据门；Batch 4 的 5 份
  AIRR 不得替代 Batch 5 的批准。

---

## 8. 每份 AIRR 的评审问题

### F-6（Wrap/Emboss/Decal）

- Wrap 目标仅圆柱/圆锥的 live 边界；Solid/Surface/Split 的 Result/厚度/trim/
  anchor/Merge 是否完整？
- Emboss 仓内 Help 无页面：是否先做 live 采集并允许 `blocked-evidence`？
- Decal 图片资产来源/格式/4096/透明/放置/9 点/操纵器的 live 语义；显示管线 ADR
  与 iTwin WebGL 边界是否明确？
- Decal 是否严格非几何、不进 BOM/质量？图片资产许可/权限/冷开是否覆盖？

### F-10（Surfaces/Curves）

- Surface 7 的连续性/边界条件/Guides/Corner/Constrained 偏差是否有可验收
  oracle？G2/G3 是否按能力门关闭？
- Curve 11 的 G0–G3/Bridging/Approximate/Planarize/Routing 表/CSV/总长变量
  语义是否明确？曲线身份/源保留是否稳定？
- Curves/Surfaces list 与 Feature list 的显隐/选择/下游消费/ports 是否明确？
- FreeCAD Surface/Curves WB 仅作参考；是否明确禁止复制 LGPL 代码与以其默认
  行为补洞？

### F-11（Sheet Metal/Frames/Flex PCB）

- Sheet Metal 父特征/Finish/14 工具/表/展开的 live 语义与失败边界？
- K/BA/BD/Rolled K/Corner relief 6 型/Bend relief 3 型/表编辑生成 Modify joint
  是否有可复现计算与 oracle？
- Frames profile 库来源/版本/许可/权限；Cut list 与复合零件/BOM 边界？
- Flex PCB 三模式/K 0–0.5/Finish Unfold/PCB Studio 边界？

### F-12（MBD/Materials/Tables）

- 公差 11 类型/Fit/ANSI-ISO/可公差化字段/默认公差库来源与许可？
- MBD 面-only/同零件/复合/派生只读/Pause regeneration 与 S1 面引用是否闭合？
- STEP 导出是否在未授权时稳定 fail-closed，且不生成部分文件？
- Material/Appearance 五级/CSV/质量/零质量/共享；PBR/DanQing 是否另立 ADR？
- Hole/Variable/Inspection 表是投影还是事实源？Custom Tables 是否严格 P2？

### F-16（Configurations）

- ConfigId/ConfigContext/overrides 与 S6 的接口；config-aware cache key/冷开？
- List/Checkbox/Config variable 5 类型/Default/Min-Max/表达式/Text 语义？
- Configured features/properties/Exclude/part number/BOM/Release 边界？
- 可见性/选项规则/Input propagation/自动修复/权限？
- 动态抑制/checkbox↔expression 与 S2-04 的状态优先级？
- 插入/实例/pattern seed/Select same/Variable Studio 配置/不可发布？
- `FT-10`/`UI-08` 证据由谁采集/复核？

---

## 9. 建议评审顺序

> 评审顺序不等于实现排期；P1B 实现须等 D-R7 与 §4.3 前置。

1. **D-R7 先裁决**：否则 5 份 AIRR 的“条件批准”语义不清。
2. **F-16**：内核/许可依赖最少；先确认 S6 Config 身份/schema 边界与 P1B 诚实。
3. **F-6**：先定 Emboss live 采集与 Decal 显示管线 ADR；Wrap 目标限制。
4. **F-12**：先定 STEP `blocked-license` 边界、MBD 面引用与标准内容许可。
5. **F-11**：先定钣金域/展开与标准型材/Form 库许可，再评 14 工具。
6. **F-10**：曲面/曲线内核与 S-K5 风险最高；评审可最后，但内核 ADR/Spike 应在
    Batch 4 一开始并行启动（长周期），不与评审顺序绑定。

---

## 10. 退出标准

Batch 4 结束需产出：

1. 5 份 AIRR 的逐份决定（批准 / 条件批准 / 拒绝 / 仅确认边界）与条件；
   未批准项保持 Draft。
2. D-R7 裁决与 gated 诚实规则记录（P1B 不阻塞 P1A 是否采纳）。
3. 内核/许可/显示管线/标准库行动清单：每项有 Owner（建议）、所需
   ADR/Legal/内核证据、fail-closed 行为；**不含未经 Legal 的许可结论**。
4. W0-B P1B 17 行 + W0-C 相关行的证据采集计划/负责人；承认全部
   `not-collected`、`accepted=0`；不得宣称证据关闭。
5. 跨批次依赖记录：Batch 3 的 F-4/F-9 5 个 P1B 行、Batch 5 的 S6/S7/S8。
6. ADR 起草清单：Wrap/Emboss、Decal 显示、曲面/曲线、钣金/框架/Flex PCB、
   MBD/STEP、Config schema（或并入 S6）。
7. 未批准 AIRR 不进入实现；无新 FeatureType/UI/schema/RPC/native 接线。
8. Gate 不变；无 release；不宣称 P1B/Phase 1 完成。

---

## 11. 签字记录（空白）

| 批次 | AIRR/组 | 决定（批准/条件批准/拒绝/仅确认边界） | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 4 | D-R7（P1B 排期/gated 诚实） |  |  |  |  |
| Batch 4 | `AIRR-P1B-F6` |  |  |  |  |
| Batch 4 | `AIRR-P1B-F10` |  |  |  |  |
| Batch 4 | `AIRR-P1B-F11` |  |  |  |  |
| Batch 4 | `AIRR-P1B-F12` |  |  |  |  |
| Batch 4 | `AIRR-P1B-F16` |  |  |  |  |

> 当前全部空白；本议程不预填任何批准。

---

## 12. 不宣称

- 不宣称 5 份 AIRR 已批准/已实现/已产品启用；全部仍 Draft/Pending。
- 不宣称 P1B 已开工或 P1B 不阻塞 P1A 已裁决；D-R7 仍 open。
- 不宣称 W0-B P1B/W0-C 已采集/已接受；`accepted=0`。
- 不宣称 Thicken/Delete Face/STEP/libslvs/TrueForm 等许可或内核状态有任何变化；
  Legal 未签字前保持 blocked/open。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
