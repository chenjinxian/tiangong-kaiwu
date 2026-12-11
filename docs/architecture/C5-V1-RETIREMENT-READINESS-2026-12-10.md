# C5 v1 退役就绪审计（2026-12-10）

> **状态：Proposed read-only audit；不是 C5 开始/批准/实现授权，不是删除执行，
> 不是迁移执行，不是完成、不是能力 full、不是 1:1、不是 Gate/Stage/release 证据。**
> 本文件只做只读审计并新增一份文档；不修改产品代码/契约/默认值/flags/能力账本，
> 不删除/移动任何既有文档，不 commit/push/publish，不读取或写入任何用户文档。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：C5 已开始/已批准/可执行；v1 已退役/已只读/可删除；v2 已全量/对等/
> full/1:1；任何删除/迁移/能力翻转/配对发布已发生；任何 Gate/Stage/release 变化。
>
> 依据（相对路径）：
> - `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（C0–C5、
>   W-02..W-19、§11 进展补遗）
> - `docs/architecture/V2-PROGRESS-CHECKPOINT-2026-12-09.md`
> - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`
> - `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
> - `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
> - `docs/architecture/C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
> - `docs/architecture/V2-ONLY-PUBLIC-CLEANUP-REGISTER-2026-12-08.md`
> - `docs/architecture/EXCEPTIONS.md`（X-05、X-30、X-32 等）
> - 公共源码（只读）：`luban-cad/packages/shared`、`luban-cad/apps/web`、
>   `luban-cad/packages/viewer`、`luban-cad/packages/editor`
> - 私有 backend 只按**能力类别**引用（`luban-backend` 仓外，只读参考）；本文件
>   不写私有路径、源码、日志、用户数据或 native 证据。
>
> 说明：本审计**没有复跑**测试，也没有访问真实用户数据。文中的测试数字/能力状态
> 均来自既有文档/代码事实，只能作为审计线索，不是本次验证或 release 证据。文档
> 工作面存在未提交改动（C2/C3/C4/C5 相关），C5 判断必须以当时**合并后基线**为准。
>
> **状态口径（重要）**：本审计没有任何一项 v1 面在**产品默认**下被 v2 替代。
> 表中“已替代（v2-active）”仅表示在 v2 active 路径中 v1 不再参与；产品默认仍走 v1。

---

## 0. 摘要与判定

### 0.1 一句话结论

**C5 未就绪，今日不能开始任何删除。** v1 仍是产品默认写路径；C0–C4 的退出条件均未
满足；C5 的进入门（C0–C4 全绿 + 对等 + 迁移/重建 + 备份/HITL + Owner 签署）未开。
任何“先删 v1 再补 v2”的顺序都会直接造成功能、数据、下游特征与契约断裂。

### 0.2 C0–C5 就绪记分卡

| 波次 | 出口条件（摘要） | 当前审计判断 | 主要缺口 | 证据 |
|---|---|---|---|---|
| **C0 冻结** | 无新增 v1 能力；机械化 freeze 检查；D-07 后端配对零写；`sketchSlot` 口径修正 | **未过** | 机械 guard 已做（9/9）；D-07 StandaloneDb 10/10 + 真栈裸 RPC 2 跑 65/65（零写/冷开）已配对；仍缺 `sketchSlot` full→ledger partial 口径（CCB/能力修正）、v1 ADR 横幅、web/UI 组合与 CCB | `C0-V1-FREEZE-GUARD-EVIDENCE-2026-12-10.md`；`C0-D07-LEGACY-WRITE-V2-FAILCLOSED-EVIDENCE-2026-12-10.md`；`C0-D07-LEGACY-WRITE-V2-TRUE-STACK-EVIDENCE-2026-12-10.md`；cutover §4 C0；`EXCEPTIONS.md` X-05 |
| **C1 显示/拾取** | v2 kind 可见可拾取、v1 overlay 不挂载、零写 | **部分** | S0/S1/S2 完成；约束 glyph/尺寸/Region/DOF 残余；fitSpline 曲线求值显示未定 | `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`；`C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md`；`C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md` |
| **C2 工具/尺寸/约束/编辑/关系** | 每个 v1 产品工具都有 v2 等价、默认 off、真栈证据 | **未过** | 关系仅 Mirror 全栈 + Pattern shared 默认 off（Slot/Transform 未做）；external、Offset/Fillet/Chamfer、Bezier/Midline、DXF/剪贴板/auto-weld、表达式 B/C/D 未对等；多数切片仅 unit/jsdom | cutover §4 C2；`V2-PROGRESS-CHECKPOINT-2026-12-09.md` §1/§4 |
| **C3 solver/output/Region/下游** | v2 设计可 solve、生成 output/Region、被真实特征消费、undo/cold/失败零写 | **未过** | 下游仅 extrude/revolve/boolean/hole/loft/sweep/upToVertex 的默认 off 切片；真栈 feature UI 只有 extrude 全链；solver/output 未产品化；Region 闭合仍有门 | `C3-V2-*` 证据；`V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE-2026-12-09.md`；`V2-PROGRESS-CHECKPOINT-2026-12-09.md` §2 |
| **C4 迁移/重建/归档** | 100% v1 文档分类；mappable 迁移；其余 recreate-only；回滚演练 | **未过** | 分类器/commit/rollback CLI 仅 default-off 私有切片 + synthetic fixtures；无真实盘点/迁移；X-30 扩展未正式登记；无回滚演练 | `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`；`C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md` |
| **C5 一次性删除** | C0–C4 全绿、无产品依赖、契约主版本、HITL/备份、单一架构 | **未开始；P0 进入门未开，P1–P6 删除阶段 0/6 可进入** | 全部 B0 阻塞未关闭 | 本文件 §2/§3 |

### 0.3 阻塞等级与 v1 面状态定义

| 等级 | 含义 | 对 C5 的含义 |
|---|---|---|
| **B0 硬阻塞** | 删除会立即造成产品能力、用户数据、下游特征重建或契约断裂；或安全门未闭 | 任何 C5 删除阶段都不得启动，必须先关闭 |
| **B1 阶段阻塞** | 只阻塞某一删除阶段；前置证据/策略未定 | 关闭对应阶段前置后可删除该面 |
| **B2 保留/非阻塞** | 历史证据、legacy 只读、持久化版本、非 v1/v2 语义；或 v2-only 新能力 | 不进入删除清单；显式保留/归档；或只影响 v2 full/1:1 声明 |

| v1 面状态 | 含义 |
|---|---|
| **已替代（v2-active）** | 在 v2 active 路径中 v1 已不参与；**产品默认仍 v1** |
| **受门控** | v2 对等实现存在，但默认 off / 未注册 / 未产品启用 / CCB 未签 |
| **部分** | v2 只覆盖子集，或只读/写面/显示/求解不完整 |
| **缺失** | 没有 v2 对等实现 |
| **保留/不可删** | legacy 只读、迁移、历史证据或持久化版本，不得按 C5 删除 |

### 0.4 审计边界

- 只读：未运行测试、未跑真栈、未读取/写入用户文档、未改代码/契约/默认值/flags。
- 私有 backend 只到“能力类别”粒度；公共仓不能独立证明私有 v1 求值/持久化状态。
- 不把历史测试计数、未提交工作树、`default-off` 测试切片当作已合并/已发布/accepted 证据。
- 本文档不替代 AIRR/ADR/CCB/真栈证据；任何删除动作必须另行走 AIRR/ADR/HITL/CCB。

### 0.5 关键审计发现（新增，供 C5 前置修正）

1. **v2 草图删除生命周期缺失**：`SketchDialog` 取消新建与 `PartStudioSidebar` 删除仍走
   legacy `deleteSketch`；v2 创建成功后取消也会落到该路（`SketchDialog.tsx`
   `handleCancel`/`handleClearPlane`）。公共证据未定义 v2 行的删除/设计清理/Journal
   语义；C5 前必须补 v2 生命周期真栈证据（B1-01）。
2. **下游 feature region 引用是 C5 比 C3 更强的门**：C3 只要求“至少一个真实特征消费
   v2 output”，但 C5 删除 v1 `regions`/`regionIndex` 前，所有引用旧草图的特征行
   都必须已迁移为 `RegionRefV2` 或被用户重选/文档 recreate-only；不能按 area/index
   兜底。需要逐 feature 族/逐文档矩阵（B0-08/FEAT-07）。
3. **文档状态口径漂移**：cutover §11 末尾仍写“W-02/W-03/W-05/W-07..W-17 待”，而
   checkpoint/证据显示其中多片已 default-off 实现；`DIMENSION_SUBFAMILIES` 已 11
   （含 conicRho）而部分文档仍写 10。C5 必须以合并后代码/测试/最新证据为准，不能
   引用旧计数或旧“仍待”列表（§1.3 口径事实）。
4. **“删 v1”必须拆分读/写**：`getSketch`/`listSketches` 是 legacy 旧文档的只读入口；
   若 O-08 决定保留冻结 decoder，P3 不能把它们与 v1 写方法同批删除（KEEP-10）。
5. **能力口径未修正**：`sketchSlot` capability=`full` 但 ledger=`partial`；`sketchSlot`
   scope note 无 UI 消费方；C0/C5 前必须先统一口径/CCB，不能以 full 宣告关系语义
   （B0-11/B1-07）。
6. **发布卫生未就绪**：1.90.0 未发布/CCB 未签；`dist-backend` packaged shared 仍
   1.86.0；C5 的主版本删除不能搭在未发布列车上，必须独立版本列车 + 配对发布
   （B0-12）。

---

## 1. v1 面清单

> 本清单覆盖：shared 草图读写 DTO/RPC、create/update/delete 生命周期、web v1 工具族、
> v1 特征 params/求值、v1 UI 对话框/显示/选择、v1 测试/fixture、标签/文案/flags。
> 所有行均为**当前工作树事实**；删除前置是该面**最早**可删除条件，不是当前动作。

### 1.1 草图读/写 RPC（shared）

| ID | v1 面（相对路径/符号） | v1 当前产品依赖 | v2 替代 | 状态 | C5 删除前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **RPC-01** | `getSketch`（单草图读：entities/constraints/solve/regions/plane/externalRefs/projection）`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | **D1**：v1 工具/画布/树/特征对话框/显示默认读面 | `getSketchDesign`（只读设计）+ `getSketchV2Output`（只读已持久化 1.0.5 output）；**无单调用 solved/regions 等价读** | **部分 / 受门控** | 所有默认读面切 v2 + 旧文档迁移/重建 + 旧客户端读策略（O-08）；**B0** | `LubanFeatureRpcInterface.ts`；`C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`；cutover S-05 |
| **RPC-02** | `listSketches`（摘要列表） | **D1**：树/侧栏/对话框草图列表 | 无 v2 列表读面；`SketchSummaryDto.paramsVersion` 仅 additive 字段 | **缺失** | v2 列表/树投影或确认列表可由设计读派生；**B0**（树断链） | `LubanFeatureRpcInterface.ts`；cutover S-05 |
| **RPC-03** | `insertSketch` FeatureOp（创建空草图 + plane/projections/externalRefs） | **D1**：`SketchDialog` 默认创建路径 | `createSketchV2`（元素 + 空 v2 design 单 EditTxn；默认 off） | **受门控** | v2 创建产品启用 + 取消/删除生命周期 + 迁移/重建；**B0** | `V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md`；cutover S-04/W-03 |
| **RPC-04** | `updateSketch`（整表覆写；X-05） | **D1**：所有 v1 草图工具唯一写通道 | `applySketchEdit` 逐 op 批次（默认 off；`applyV2Edit` 仅测试/未产品工具消费） | **部分 / 受门控** | 全部工具/尺寸/约束切 v2 + 一次 undo + 冷开 + 迁移；**B0（X-05）** | `useSketchSystem.ts`；`EXCEPTIONS.md` X-05；cutover W-01 |
| **RPC-05** | `updateSketchConstraint`（改值重解算） | **D1**：v1 尺寸编辑唯一通道 | `applySketchEdit` 内 `updateConstraintDimension`（C2-W02 内联编辑；C2-W07 创建；默认 off） | **部分 / 受门控** | v2 尺寸 UI + solver + driven/表达式 + 迁移；**B0** | `C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md`；cutover W-02 |
| **RPC-06** | `deleteSketch` FeatureOp（删草图；被特征引用拒收） | **D1**：树/侧栏/取消 pending 草图 | **无 v2 草图删除生命周期**；v2 设计行/取消新建仍走 legacy `deleteSketch`（公共证据未定义 v2 行语义） | **缺失 / 待验证** | v2 删除生命周期 + v2 行清理/零残留真栈证据；**B0/B1** | `FeatureTree.tsx`/`PartStudioSidebar.tsx`/`SketchDialog.tsx`；cutover S-04/P-09 |
| **RPC-07** | v1 sketch DTO 族：`SketchDto`/`SketchEntityDto`/`SketchConstraintDto`/`SketchRegionDto`/`SketchSummaryDto`/`SketchPlaneDto`/`SketchExternalReferenceDto`/`SketchProjectedMarker` | **D1**：v1 读/写/显示/特征输入/Agent | `SketchDefinitionV2`/`SketchOutput`/`SketchDesignReadResultV2`；**无 v1→v2 双写** | **部分（映射子集）** | 所有旧文档 migrated/recreated/只读；冻结 decoder 决策（O-08）；**B0** | `LubanFeatureRpcInterface.ts`；ADR-MAP-21/ADR-MAP-15；cutover S-01/S-03 |
| **RPC-08** | `Sketch.params` 持久化 + 双读/兼容层：`readSketchParams`/`createLegacySolvedSnapshot`/`classifyLegacySketchRef`/`planSketchV2Write`（`luban-cad/packages/shared/src/modeling/sketch-ir.ts`） | **D1/D2**：v1 文档事实源 + 迁移/兼容读取 | v2 `SketchDesign`（`paramsVersion:2`）；M3 迁移（私有 default-off） | **部分 / 保留候选** | C4 全量分类/迁移/回滚 + 旧 params 只读保留；冻结 decoder 另立 ADR；**B0/B2** | `sketch-ir.ts`；`C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md` §2/§4；cutover S-06 |
| **RPC-09** | v1 FeatureOps/DSL/Agent：`opDsl` 的 `insertSketch`/`updateSketch`/`updateSketchConstraint`/`deleteSketch`；`agent.ts` 旧 toolId 白名单（含 `Sketch.Slot`/`Sketch.Mirror`/旧尺寸 trio） | **D1**：自动化/Agent 可创建/编辑 v1 数据 | v2 edit ops 未进入 opDsl；Agent 无 v2 路由/toolId 迁移 | **缺失 / 部分** | v2 DSL 或与 v1 同批删除；Agent 旧 ID 迁移走 shared 契约列车；**B1** | `luban-cad/packages/shared/src/opDsl.ts`；`.../modeling/agent.ts`；cutover S-08/S-09 |
| **RPC-10** | `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`（v1/v2 additive 共存，CCB 未签） | **D1/D2**：跨仓契约 | v2 方法已落地；v1 方法逐字不变 | **受门控（未发布）** | C5 主版本 bump + 双端同发布 + 旧客户端 fail-closed；**B0** | `INTERFACE-FREEZE-MATRIX.md`；`V2-PROGRESS-CHECKPOINT-2026-12-09.md` §2/§3；cutover S-11 |
| **RPC-11** | 非草图旧 RPC 面 `LubanRpcInterface`（旧编辑方法已删除） | **D3 候选**：web 无直接调用 | 与草图 v2 无关 | **待独立审计** | 静态/运行证明无调用 + 契约版本列车；**B1（不属本条 C5 草图删除范围）** | `luban-cad/packages/shared/src/rpc/LubanRpcInterface.ts`；cutover S-10 |

### 1.2 草图 create/update 生命周期（web）

| ID | v1 面 | v1 当前产品依赖 | v2 替代 | 状态 | C5 删除前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **LC-01** | `SketchDialog` 新建：默认 `{kind:'insertSketch'}` 空壳 + plane；✓ 后才可画 | **D1**：唯一创建入口 | `createSketchV2` 分支（`VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`；默认 off） | **受门控** | v2 创建产品启用 + 迁移/重建 + 取消/删除语义；**B0** | `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx`；`V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md` |
| **LC-02** | `useSketchSystem.applyUpdate` → wholesale `updateSketch` | **D1**：v1 工具唯一提交通道 | `applyV2Edit`（三基点 + 严格解析 + 单 RPC；默认 off） | **部分 / 受门控** | 全部工具/尺寸/约束切 v2；失败零写/undo/冷开；**B0（X-05）** | `.../hooks/useSketchSystem.ts`；cutover W-01 |
| **LC-03** | `useSketchSystem.applyConstraintValue` → `updateSketchConstraint` | **D1**：尺寸值弹窗/内联编辑 | `applyV2Edit` 的 `updateConstraintDimension`（默认 off） | **部分 / 受门控** | v2 尺寸 UI/solver/driven/表达式；**B0** | `.../hooks/useSketchSystem.ts`；`C2-W02-*` |
| **LC-04** | 取消 pending 草图 / 树删除：`deleteSketch` | **D1**：`SketchDialog` ✗/Esc、`PartStudioSidebar` 删除 | **无 v2 删除**；v2 创建后取消仍走 legacy `deleteSketch` | **缺失 / 待验证** | v2 删除生命周期 + 设计/快照/Journal 清理 + 真栈；**B0/B1** | `SketchDialog.tsx`（`handleCancel`/`handleClearPlane`）；`PartStudioSidebar.tsx`；cutover S-04 |
| **LC-05** | `FeatureTree`/`PartStudioSidebar` 草图行编辑入口（默认顺序 `enterSketch` → `openSketchDialog`） | **D1**：进入草图编辑 | W-16 v2 直达入口（默认 off；v2 行禁入 legacy 对话框；探针 `getSketchDesign`） | **受门控** | v2 入口产品启用 + 真栈 UI/undo/冷开；**B0** | `.../tree/FeatureTree.tsx`；`W16-V2-SKETCH-EDIT-ENTRY-EVIDENCE-2026-12-09.md` |

### 1.3 v1 工具族（web）

> 说明：v2 写路径均使用既有 `Sketch.*` toolId，不新增 `V2` 后缀；默认 off，进入条件
> 为 active v2 design + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`。
> v1 路径在未进入 v2 面时逐字不变。

| ID | v1 工具/入口 | v2 替代 | 状态 | C5 删除前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|
| **TOOL-01** | 创建：`Sketch.Line` | v2 Line（链式共享端点） | **受门控** | v2 产品默认 + 真栈 UI/undo/冷开/失败零写；**B0** | `C2-W04-LINE-V2-EVIDENCE-2026-12-09.md` |
| **TOOL-02** | 创建：`Sketch.Rectangle`/`CenterRectangle`/`AlignedRectangle` | v2 三变体（共享四角 + 中心/中点） | **受门控** | 同 TOOL-01 | `C2-W04-PRIMITIVES-V2-EVIDENCE-2026-12-09.md` |
| **TOOL-03** | 创建：`Sketch.CenterCircle`/`PerimeterCircle` | v2 两变体 | **受门控** | 同 TOOL-01 | 同上 |
| **TOOL-04** | 创建：`Sketch.Point` | v2 Point | **受门控** | 同 TOOL-01 | 同上 |
| **TOOL-05** | 创建：`Sketch.Arc3Point`/`CenterArc`/`TangentArc` | v2 三变体 | **受门控** | 同 TOOL-01 | `C2-W04-ARC-POLYGON-V2-EVIDENCE-2026-12-09.md` |
| **TOOL-06** | 创建：内切/外切 Polygon | v2 polygon 批次（共享顶点/角度） | **受门控** | 同 TOOL-01 | 同上 |
| **TOOL-07** | 创建：`Sketch.Spline`（v1 4 点三次样条） | v2 fitSpline（多点、open/natural；K10 A1/A2 默认 off） | **受门控** | K02 求值语义/CCB + 真栈 UI/undo/冷开；**B0** | `C2-W04-SPLINE-V2-EVIDENCE-2026-12-09.md`；`K10-A1/A2-*` |
| **TOOL-08** | 创建：`Sketch.Bezier` / `Sketch.Midline` | **无 v2 写路径**（bezier 不在 `applySketchEdit` 可写白名单；midline 依赖 mirror relation） | **缺失** | v2 bezier/midline 或 recreate-only 决策；**B0** | `.../tools/sketch/SketchCreateTool.ts`；`v2-fields.ts`（可写 kind 白名单）；cutover W-04 |
| **TOOL-09** | 创建：`Sketch.Conic`（C13 W1；**v2-only 新工具，非 v1 面**） | v2 conic（build-time gated registration；默认不注册；capability `gated`） | **受门控（v2-only）** | **不阻塞 v1 删除**；产品启用 + CCB + 真栈另按 C13；**B2** | `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md` |
| **TOOL-10** | 编辑：`Sketch.Trim`/`Extend`/`Split` | v2 Trim/Extend/Split（复用 `applyV2Edit`；默认 off） | **受门控** | 产品默认 + 真栈 UI/undo/冷开/失败零写；**B0** | `C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md` |
| **TOOL-11** | 编辑：`Sketch.Offset`/`Fillet`/`Chamfer` | **无 v2 写路径**（ADR Draft；SK-E01..E06 not-collected） | **缺失** | v2 ADR 批准 + 实现 + 真栈；**B0** | `ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`；cutover W-05 |
| **TOOL-12** | 编辑：Delete / 顶点拖拽（v1 canvas 路径） | v2 Delete/拖拽（默认 off；共享顶点 all-owner） | **受门控** | 产品默认 + 真栈 UI/undo/冷开；**B0** | `C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md` |
| **TOOL-13** | 数据入口：DXF import、剪贴板复制/粘贴、auto-weld | **无 v2 等价** | **缺失** | v2 edit ops 或显式 recreate-only；**B1** | cutover W-12；`internal/sketch-dxf-import.ts`/`sketch-clipboard.ts`/`sketch-auto-weld.ts` |
| **TOOL-14** | 约束：Coincident/Horizontal/Vertical/Parallel/Perpendicular/Equal/Midpoint/Tangent/Concentric/Symmetric/Fixed | v2 写路径（默认 off；glyph 只读投影默认 off） | **受门控** | 产品默认 + 真栈 UI/undo/冷开 + solver oracle；**B0** | `C2-W06-ELEMENTARY-CONSTRAINTS-V2-EVIDENCE-2026-12-09.md`；`C2-W06-CONSTRAINTS-COMPLETION-V2-EVIDENCE-2026-12-09.md`；`C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md` |
| **TOOL-15** | 约束：`Sketch.Constraint.Pierce` | **无 v2 写路径**（v2 external binding 只读/空） | **缺失** | v2 external refs/Pierce + 迁移/重建；**B0** | `SketchPierceTool.ts`；cutover W-11/C2.5 |
| **TOOL-16** | 约束：`Sketch.Constraint.Normal`（K10 v2；**v2-only 新工具，非 v1 面**） | v2 Normal 工具（**默认不注册**；capability `gated`；K10 未产品化） | **受门控（v2-only；未注册）** | **不阻塞 v1 删除**；K02/Normal 语义 + CCB + 真栈另按 K10；**B2** | `SketchNormalConstraintTool.ts`；`K10-WEB-TOOLS-GLYPH-EVIDENCE-2026-12-09.md` |
| **TOOL-17** | 尺寸：统一 `Sketch.Dimension` + 旧 trio `Sketch.Dimension.Distance/Radius/Length` + 值弹窗/编辑器 | v2 尺寸显示/创建 7 子族 + 内联编辑（默认 off）；**旧 trio 无 v2** | **部分 / 受门控** | v2 尺寸 UI/solver/driven/表达式 + 旧 trio 合并/删除；**B0** | `C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`；`C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`；`C2-W02-*` |
| **TOOL-18** | 关系：`Sketch.Slot`（独立几何副本 + v1 `slotWidth`） | **无 v2 relation**（ADR Draft；Slot blocked） | **缺失** | v2 Slot relation + width binding + 迁移/重建；**B0** | `SketchSlotTool.ts`；`ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`；cutover W-08 |
| **TOOL-19** | 关系：`Sketch.Mirror`（独立副本 + v1 `mirror`） | **无 v2 relation** | **缺失** | v2 Mirror relation + 稳定 ID/skip + 迁移；**B0** | `SketchMirrorTool.ts`；`sketch-mirror-logic.ts`；cutover W-09 |
| **TOOL-20** | 关系：Pattern / Transform（canvas gizmo，独立副本、不联动） | **无 v2 relation** | **缺失** | v2 editRelations + 实例账本 + 迁移；**B0** | `SketchPatternGizmo.tsx`；`internal/sketch-pattern.ts`；cutover W-10 |
| **TOOL-21** | 外部引用：Use/Pierce overlay + `sketch-use*` | **无 v2 写/显示通道**（v2 externalRefs 编辑首切片只读/空） | **缺失** | v2 external binding/readiness + ADR + 迁移；**B0** | `SketchUseOverlay.tsx`；`internal/sketch-use.ts`；cutover W-11 |
| **TOOL-22** | 显示/拾取：`sketch-curves.ts`、`useSketchAnnotations`、约束 glyph、尺寸装饰、Region fill、DOF/状态读数 | v2 曲线/顶点/约束 glyph/尺寸显示（默认 off）；无 Region fill/DOF/约束/尺寸拾取全量 | **部分 / 受门控** | v2 显示对等 + 真栈；**B1** | `C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md`；`C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`；cutover W-13 |
| **TOOL-22a** | v1 曲线/顶点/标注/约束 glyph/尺寸/Region/状态 overlay（v2 active 时） | **已替代（v2-active）**：S0/S1/S2 下 v1 overlay 不挂载 | **已替代（仅 v2-active；默认 v1）** | v2 全 kind/全显示 + 真栈；**B1** | `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`；cutover §4 C1 |
| **TOOL-23** | 拾取：`SketchEntityPicker`、dimension picker | `SketchV2EntityPicker`（曲线/顶点）；约束/尺寸拾取部分 | **部分 / 受门控** | v2 pick 对等 + 工具接线；**B1** | cutover W-14；`SketchV2EntityPicker.tsx` |
| **TOOL-24** | Ribbon/registry/Agent toolId + capability：12 约束 + 尺寸 trio + Slot/Mirror/旧副本语义 | v2 工具复用 toolId；capability 未翻转；Agent 白名单未迁移 | **部分 / 受门控** | 能力 descriptor + toolId/Agent 迁移 + CCB；**B1** | `ribbon/sketch-tools.ts`；`internal/capabilities.ts`；`shared/src/modeling/agent.ts`；cutover W-17 |

**已封闭护栏（审计未发现违规；C5 不得回退）**：

- v1 不接受 conic：`paramsVersion:1` 行带 conic 以 `sketch/unsupported-legacy-kind`
  拒绝；conic 只在 v2 kind/可写白名单。
- 未新增 v1 `normal` DTO：K10 v1 路线已 REJECTED；Normal 只在 v2。
- editor vendored `SketchTools` 六件在产品中 `{ registerSketchTools:false }` 关闭；
  不得因清理误复活第二套草图工具族。
- 选择/undo/预览唯一权威未发现第二套；C5 清理不得引入第二权威。

**目录口径事实（C5 证据应以代码为准）**：

- v2 `SKETCH_ENTITY_KINDS` 为 **14** kind；`applySketchEdit` 可写白名单当前为
  **point/line/circle/arc/fitSpline/conic 6 类**（bezier 不可写，但迁移可写
  `SketchDefinitionV2` 的 bezier，取决于 C4 裁决）。
- v2 `MANUAL_CONSTRAINT_KINDS` 16 行 + `DIMENSION_SUBFAMILIES` **11** 子族（含
  C13 `conicRho`；部分历史文档仍写 10，C5 证据不得沿用旧计数）。
- v1 `SketchConstraintDto.kind` 为 19 kind；v1 `SketchEntityDto` 为 5 kind。
- 上述口径差本身不阻塞 C5，但会误导“对等/full”判断，C4/C5 文档与能力账本必须
  以当前代码/测试为准。

### 1.4 v1 特征 params / 求值（shared + 私有类别级）

| ID | v1 面（公共字段/能力类别） | v1 当前产品依赖 | v2 替代 | 状态 | C5 删除前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **FEAT-01** | `ExtrudeParams.sketchId` + `regionIndex`/`regions`（`SketchDto.regions` 面积降序下标）+ `endVertexRef` | **D1**：v1 草图驱动拉伸/编辑/upToVertex | `ExtrudeParams.regionRefs` + `endVertexRefV2`（默认 off）；Web FeatureDialog v2 读（默认 off） | **部分 / 受门控** | 全部文档迁移/重选 + v2 output 消费 + 真栈 feature UI；**B0** | `LubanFeatureRpcInterface.ts`；`C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md`；`C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md` |
| **FEAT-02** | `RevolveParams.sketchId` + `regionIndex`/`regions` + `axis`（数字实体 id） | **D1**：v1 旋转 | `regionRefs` + `axisRefV2`（默认 off）；Web v2 revolve 默认 off | **部分 / 受门控** | 同 FEAT-01 + 稳定轴真栈 UI；**B0** | `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`；`C3-V2-REVOLVE-WEB-EVIDENCE-2026-12-09.md` |
| **FEAT-03** | `BooleanParams.sketchId` + `regions`/`regionIndex` | **D1**：草图驱动布尔 | `BooleanParams.regionRefs`（默认 off；私有 v2 写安全套件（loft/sweep/草图驱动 boolean）71 passed；Web 经同一 `v2RegionRefsPayload`） | **部分 / 受门控** | v2 output + 真栈 UI + 全部文档；**B0** | `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`；`C3-V2-WRITE-SAFETY-LOFT-SWEEP-EVIDENCE-2026-12-10.md`；`FeatureDialog.tsx` |
| **FEAT-04** | `HoleParams.pointIds`/`vertexRefs`（v1 孔位） | **D1**：v1 孔 | `HoleParams.positionRefsV2`（默认 off；私有真栈 45/45；Web HoleDialog 默认 off） | **部分 / 受门控** | v2 孔位真栈 UI/undo/冷开；**B0** | `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`；`C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md` |
| **FEAT-05** | `LoftParams.sketchIds`（有序截面） | **D1**：v1 放样 | `LoftParams.sectionRefs`（默认 off；私有 63/63；Web jsdom） | **部分 / 受门控** | 真栈 UI + 有序截面/undo/cold；**B0** | `C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`；`C3-V2-LOFT-SWEEP-WEB-EVIDENCE-2026-12-10.md` |
| **FEAT-06** | `SweepParams.profileSketchId`/`pathSketchId` | **D1**：v1 扫掠 | `profileRegionRefs` + `pathRefV2`（默认 off；私有 63/63；Web jsdom） | **部分 / 受门控** | 真栈 UI + 路径身份/undo/cold；**B0** | 同上 |
| **FEAT-07** | v1 `SketchRegionDto` 面积降序 + `regions`/`regionIndex` 语义（下游特征选择） | **D1**：所有 v1 下游特征 | v2 `RegionRefV2`（regionId/signature/revision/designHash 全 pin；output 重算） | **部分 / 受门控** | 全部下游 feature region 引用迁移/重选；**禁止 area/index 兜底**；**B0** | `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md` §1.7/§2.5；cutover C4 |
| **FEAT-08** | v1 草图求解/归一化/solved cache/profile 提取/投影/外部引用/FeatureOp handler（私有类别） | **D1**：v1 求解、regions、预览、特征重建 | 私有 v2 solver port/output/Region/design persistence（默认 off） | **部分 / 受门控** | v2 solver/output 对等 + 下游消费 + 私有负责人证据；**B0** | 类别级：`AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`；`C13-*`/`K10-*`；cutover P-01..P-08 |
| **FEAT-09** | `FeatureTreeEntry.stableId`/`id`、feature 身份、`paramsVersion`（ParamsEnvelope） | **D1/D2**：树/编辑寻址 | FeatureInstanceId/S5（非草图 C5） | **保留/非 v1-v2 标签** | **不属草图 C5 删除范围**；保留到 S5/feature 平台 cutover；**B2** | `LubanFeatureRpcInterface.ts`；cutover §3.1 S-07/§6.1 |

### 1.5 v1 UI 对话框 / 显示 / 选择

| ID | v1 面 | v1 当前产品依赖 | v2 替代 | 状态 | C5 删除前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **UI-01** | `SketchDialog`（创建/编辑壳；✓ 走 insertSketch/updateSketch） | **D1**：草图创建/编辑入口 | v2 创建分支（默认 off）；v2 编辑入口 W-16（默认 off，不开 legacy 对话框） | **部分 / 受门控** | v2 产品默认 + 旧文档迁移 + 取消/删除语义；**B0** | `SketchDialog.tsx`；`W16-*`；`V2-SKETCH-CREATION-*` |
| **UI-02** | `SketchDimensionEditor`/`SketchValuePopup`（v1 改值/表达式） | **D1**：尺寸编辑 | `SketchV2DimensionEditor`/值弹层 v2（默认 off；无 driven/表达式） | **部分 / 受门控** | v2 尺寸编辑对等 + 真栈；**B0** | `C2-W02-*`；`C2-W07-*` |
| **UI-03** | `SketchEntityPicker`、dimension picker（v1） | **D1**：工具拾取 | `SketchV2EntityPicker`/v2 约束/尺寸 pick（默认 off） | **部分 / 受门控** | v2 pick 全量 + 真栈；**B1** | `SketchV2EntityPicker.tsx`；cutover W-14 |
| **UI-04** | `SketchUseOverlay`/Use 覆盖层 | **D1**：投影/外部引用 | 无 v2 external 覆盖层 | **缺失** | v2 external refs；**B0** | `SketchUseOverlay.tsx`；cutover W-11 |
| **UI-05** | `SketchPatternGizmo`（阵列/变换） | **D1**：v1 阵列/变换 | 无 v2 relation gizmo | **缺失** | v2 relation；**B0** | `SketchPatternGizmo.tsx`；cutover W-10 |
| **UI-06** | `FeatureDialog`（extrude/revolve/boolean/loft/sweep/upToVertex 等）v1 `getSketch` 读 | **D1**：特征创建/编辑 | v2 output 读（`VITE_SKETCH_V2_OUTPUT_UI=enforce`；默认 off）+ 私有 `SKETCH_V2_FEATURE_CONSUME`（默认 off） | **部分 / 受门控** | v2 output 全下游 + 真栈 feature UI；**B0** | `FeatureDialog.tsx`；`C3-V2-*`；cutover W-15 |
| **UI-07** | `HoleDialog` v1 孔位读/提交 | **D1**：v1 孔 | v2 `positionRefsV2`（默认 off；真栈后端 45/45；Web jsdom） | **部分 / 受门控** | v2 孔位真栈 UI；**B0** | `HoleDialog.tsx`；`C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md` |
| **UI-08** | `FeatureTree`/`PartStudioSidebar` 草图行读/删除/编辑路由 | **D1**：树入口 | W-16 v2 直达（默认 off）；v2 行禁 legacy | **部分 / 受门控** | v2 入口产品默认 + 真栈；**B0** | `FeatureTree.tsx`；`PartStudioSidebar.tsx`；`W16-*` |
| **UI-09** | `SketchStatusReadout`/`useSketchAnnotations`/v1 glyph/dimension/region/status 装饰 | **D1**：v1 草图可见/可诊断 | v2 显示/glyph/dimension（默认 off；无 Region fill/DOF 全量） | **部分 / 受门控** | v2 显示对等 + 真栈；**B1** | `SketchStatusReadout.tsx`；cutover W-13 |
| **UI-10** | Ribbon 草图组、菜单/快捷键、能力提示、i18n 文案 | **D1**：UI 入口/用户误导风险 | v2 工具复用 toolId；scope note/capability 投影未完成 | **部分 / 受门控** | 能力/文案/入口统一；**B1** | `ribbon/sketch-tools.ts`；`internal/capabilities.ts`；cutover W-17 |

### 1.6 v1 测试 / fixture

| ID | v1 面 | 当前用途 | C5 处置 | 状态 | 前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **TEST-01** | shared 契约测试：`LubanFeatureRpcInterface.test.ts`、`sketch-ir.test.ts`、`sketch-v2.test.ts`、`sketch-v2-rpc.test.ts`、`v2-fields.test.ts`、`agent.test.ts`、`params*` | 钉住 v1/v2 DTO、双读、迁移 helper、旧引用分类 | **保留**；仅当对应符号删除时同步更新/归档；迁移/decoder 测试必须保留 | **保留/不可删** | C4/C5 阶段；**B2** | `luban-cad/packages/shared/src/**` |
| **TEST-02** | web v1 工具测试：`SketchCreateTool.test.ts`、`SketchAddConstraintTool.test.ts`、`SketchAddDimensionTool.test.ts`、`SketchSlotTool.test.ts`、`SketchOffsetTool.test.ts`、`SketchFilletTool.test.ts`、`sketch-dxf-import.test.ts`、`sketch-clipboard.test.ts`、`sketch-delete.test.ts`、`sketch-drag.test.ts` 等 | 钉住 v1 工具行为/回归 | 对应 v1 工具删除时才删除；删除前需 v2 等价覆盖 | **阶段保留** | P2/P6；**B1** | `luban-cad/apps/web/src/modules/part-studio/test/**` |
| **TEST-03** | web v1 e2e：`e2e/sketch-slot.spec.ts` 等真栈用例 | v1 能力真栈证据 | 保留为历史/回归，直到 v1 工具删除；不得用其证明 v2 | **保留** | P2/P6；**B2** | `luban-cad/apps/web/e2e/**` |
| **TEST-04** | 私有 v1 草图 flow/solve/region/projection/feature 测试（类别级） | 钉住 v1 求解/持久化/下游 | v1 路径删除前必须由私有 v2 等价测试 + 真栈覆盖；保留迁移/回滚 fixture | **保留/阶段删除** | P5/P6；**B1** | 私有仓负责人证据（类别级） |
| **TEST-05** | 旧 CAD 文档 fixture/corpus/gold（v1 参数、Tutorial2 等） | 迁移/回归/几何 oracle | **保留**；迁移后仍作 legacy/回归证据；不进入普通删除 | **保留/不可删** | C4/C5；**B2** | `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md` §5.3 |
| **TEST-06** | v2 证据文档（C2/C3/C13/K10/C4/B01/W16） | 审计/证据 | **保留**；C5 后加历史导航注，不删 | **保留/不可删** | 永久；**B2** | `docs/architecture/**` |

### 1.7 标签 / 文案 / flags

| ID | 面 | 迁移期用途 | C5 后处置 | 状态 | 前置 / 等级 | 证据/文档 |
|---|---|---|---|---|---|---|
| **LBL-01** | 文档标题/状态中的 v1/v2、legacy/迁移横幅 | 区分 legacy 与目标架构 | 活跃文档去标签；历史 ADR/AIRR/证据保留 | **清理候选（仅文档）** | C4 文档归档后；**B1** | cutover §6.1/§6.3 |
| **LBL-02** | 代码模块后缀 `sketch-v2-*`、类型 `SketchDesignV2Read`/`SketchEditRequestV2`、错误码 `web-sketch-v2/*` | 迁移期区分 | 主版本契约变更中改中性名；保留 `requestVersion`/`paramsVersion` | **清理候选（代码）** | P3/P6；**B1** | cutover §6.3 |
| **LBL-03** | UI 文案：v2/legacy/只读提示、`part-studio.json` 的 v2 键 | 防误用/诊断 | C5 后移除；迁移期提示只留迁移向导/历史 | **受门控/待清理** | P2/P6；**B1** | `luban-cad/apps/web/src/common/i18n/locales/**` |
| **LBL-04** | cutover flags：`VITE_SKETCH_V2_MODE`/`EDITOR`/`OUTPUT_UI`/`MIGRATION_UI`；`RPC_SKETCH_V2_MODE`；`SKETCH_V2_SOLVER_MODE`/`OUTPUT_MODE`/`OUTPUT_RPC`/`MIGRATION_RPC`/`CREATE`/`FEATURE_CONSUME`/`OUTPUT_UNDO_GROUP` | 默认 off、证据/回滚 | C5 删除；如需 emergency kill switch 须无 v2 标签并另批 CCB | **不可删（现在）** | P6；**B1** | cutover §6.1；`useSketchSystem.ts`/`sketch-v2-editor.ts`/`FeatureDialog.tsx`；私有 config（类别级） |
| **LBL-05** | 持久化版本号：`paramsVersion:1/2`、`SketchEditRequestV2.requestVersion:2`、output record 1.0.4/1.0.5 | schema/history 语义 | **保留**；不是 v1/v2 架构标签 | **保留/不可删** | 永久；**B2** | cutover §6.1；ADR-MAP-21/22 |
| **LBL-06** | 能力名 `sketchConic`/`sketchNormal`/`sketchSlot` | 能力状态 | **保留**；按真实状态修正（如 `sketchSlot` legacy 独立副本不得标 full 关系语义） | **保留/修正** | C0/C4；**B1** | `internal/capabilities.ts`；`docs/parity/capability-ledger.json`；cleanup register D-04/E-10 |

---

## 2. 剩余阻塞（诚实清单）

> 等级定义见 §0.3。今日没有任何一项达到“可删”。C5 进入门要求 **B0=0 且 B1 均有
> 明确的阶段关闭计划/证据**。

### 2.1 B0 硬阻塞

| ID | 阻塞 | 当前事实 | 为什么阻塞 C5 | 关闭门/证据 |
|---|---|---|---|---|
| **B0-01** | v1 仍是默认产品写路径；v2 行编辑门默认 off | 创建/编辑/约束/尺寸/Slot/Mirror/Pattern/Transform/external/特征输入均默认 v1；v2 工具需 `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`，后端 `RPC_SKETCH_V2_MODE`/`SKETCH_V2_SOLVER_MODE`/`SKETCH_V2_OUTPUT_MODE` 等均默认 off | 删除 v1 立即失去建模能力 | C2 产品写翻转（按族）+ CCB + 真栈；cutover §4 C2/§6.1 |
| **B0-02** | 关系 Slot/Mirror/Pattern/Transform 无 v2 | relation ADR 仍 Draft；v1 是独立几何副本；`sketchSlot` capability=`full` 而 ledger=`partial` | 无 v2 等价；迁移不可无损；删除即丢设计意图/能力口径 | relation ADR 批准 + SK-C21/E07/E08/E09 + 实现 + 迁移/重建 + CCB |
| **B0-03** | Pierce/Use/external refs 无 v2 | v2 externalRefs 编辑首切片只读/空；B-15-11 未开；含 external 草图迁移 recreate-only | 删除 v1 external 即无法投影/穿透/引用模型边面 | v2 external binding/readiness + ADR + 真栈 + 迁移政策 |
| **B0-04** | Offset/Fillet/Chamfer 无 v2 | ADR Draft；SK-E01..E06 not-collected；无 v2 写路径 | 删除即失去三项编辑工具 | ADR 批准 + 实现 + 真栈 + undo/冷开/失败零写 |
| **B0-05** | Bezier/Midline/DXF/剪贴板/auto-weld 无 v2 | `Sketch.Bezier`/`Sketch.Midline` 保持 v1-only；DXF/clipboard/auto-weld 无 v2 | 删除即失去创建/数据入口 | v2 实现或 Owner 接受的 recreate-only + 用户沟通 |
| **B0-06** | 尺寸表达式/driven 无 v2；`distance`/`length` 映射未决 | v2 契约无 expression 字段；driven 双击 no-op；表达式在 v2 值弹层本地拒绝；v1 `distance` 符号语义与 v2 unsigned `minimumDistance` 未证明无损；`length` 无精确子族；Draft ADR | 含表达式/驱动/这些尺寸的草图无法无损迁移；删除 v1 即丢设计意图 | v2 表达式/driven/尺寸子族设计裁决（O-06/C4-OD-02/03）+ 实现 + 迁移 |
| **B0-07** | v2 solver/output/Region 未产品化；one-undo 默认值未决 | solver port 默认 off；output/Region 1.0.5 默认 off；闭环 Region/shared-vertex 仍有门；conic 退化/rho 未裁决；`SKETCH_V2_OUTPUT_UNDO_GROUP` 默认 off（O-05） | v2 不能独立承载设计→求解→输出→特征；一次 undo 语义未产品化 | C3 exit：solver conformance + output/Region + one-undo 默认/CCB + cold/undo + CCB |
| **B0-08** | 下游特征 v2 消费不完整 | 仅 extrude/revolve/boolean/hole/loft/sweep/upToVertex 的默认 off 切片；真栈 feature UI 只有 extrude 全链；多数为 jsdom/isolated | 删除 v1 `regions`/`getSketch` 会断所有仍读 v1 的特征 | 全特征族 v2 output/Region + 真栈重建 + 每文档 region 重选/迁移 |
| **B0-09** | Web 真栈 UI 证据不足 | C2 多数切片 unit/jsdom；C3 revolve/hole/loft/sweep/upToVertex Web 仅 jsdom；只有 B01/C13/一条 extrude 全链有隔离真栈 UI | 不能证明 v2 产品可用，不能删 v1 UI | 每工具族真栈 UI：create/edit/undo/redo/冷开/失败零写 |
| **B0-10** | 迁移/重建未执行，X-30 扩展未登记 | C4 classifier/report/commit/rollback 仅 default-off 私有 + synthetic；无真实盘点/迁移；X-30 扩展正式登记未做 | 删除 v1 会使用户文档不可读/不可编辑 | C4 exit：100% 分类 + mappable 迁移 + recreate-only 指引 + 回滚演练 + X-30 登记 |
| **B0-11** | C0 未过：freeze guard/D-07/能力口径 | 机械 v1 freeze guard 已做（9/9）；v2 行 legacy `updateSketch` StandaloneDb 10/10 + 真栈裸 RPC 2 跑 65/65（8/8 expected、零写/冷开）已配对；**仍缺** `sketchSlot` full/partial 口径修正、v1 ADR 横幅、web/UI 组合、CCB | 删除前仍无法证明能力口径与 web 组合、未获 CCB | C0 exit 全部条件；`sketchSlot` 能力修正（CCB）；v1 ADR 横幅；web/UI 组合 |
| **B0-12** | 契约/发布/CCB 未闭 | 1.90.0 未发布、CCB 未签；`dist-backend` packaged shared 仍 1.86.0；无配对 release；无 2.0 主版本计划；R2 应用层门未实现 | C5 是破坏性 shared 变更；单边删除/未配对发布违反 P0-07 | CCB 签收 + shared 主版本 + shared→backend→web 同批 + 旧客户端 fail-closed + verify-stack |
| **B0-13** | X-05 未关闭 | `insertSketch`/`updateSketch` 整表覆写非 invertible；失效日期 2026-12-31 | v1 写在退役前仍不满足 P0-10；删除前必须证明可撤销或正式 HITL/审计 | 补可逆 op 或 HITL/审计 + 更新能力声明；X-05 关闭/退役 |
| **B0-14** | 私有 v1 求值/持久化不可公共验证 | v1 solver/regions/cache/projection/handler 在私有 modeling-server；公共仓只有类别级记录 | C5 删除必须由私有负责人证明无残留、无回归、可回滚 | 私有仓 AIRR/证据 + 真栈 + 迁移/回滚 + 配对发布 |

### 2.2 B1 阶段阻塞

| ID | 阻塞 | 影响阶段 | 关闭门/证据 |
|---|---|---|---|
| **B1-01** | v2 草图删除生命周期缺失/待验证（`deleteSketch` 仍 v1；v2 创建取消走 legacy；v2 行删除/设计清理无公共证据） | P2/P3 | 私有 v2 删除/取消/清理真栈 + 零残留 + 一次 undo |
| **B1-02** | v1 显示/picker/glyph/dimension/Region/DOF 仍默认 v1；v2 显示仅为子集/默认 off | P2 | v2 显示对等 + 真栈；不得产生不可见写入 |
| **B1-03** | v1 UI 对话框/树入口/菜单/快捷键仍默认 | P2 | v2 入口产品默认 + 旧文档只读/迁移路径 |
| **B1-04** | v1 RPC 读/写方法/冻结 decoder 策略未定（O-08） | P3/P4 | 旧客户端/旧文档读策略 + 契约主版本 + 旧库只读 |
| **B1-05** | Agent/DSL/toolId/capability 未迁移；旧 trio 双入口 | P2/P3/P6 | shared 契约版本列车 + Agent 回放/负例 + 能力 descriptor |
| **B1-06** | v1 测试/fixture 删除范围未定；迁移/decoder 测试必须保留 | P6 | 测试清单/证据归档 + C4 迁移证据保留 |
| **B1-07** | `sketchSlot` full/ledger partial 口径差；conic/normal 能力文案滞后 | P1/P6 | capability/ledger 一致性 + CCB；不静默翻 full |
| **B1-08** | editor vendored SketchTools 六件（默认 `registerSketchTools:false` 关闭）与上游 subtree 关系 | P6 | editor API/上游同步 AIRR + 真栈工具清单；不得误复活第二族 |

### 2.3 B2 保留 / 非阻塞（但影响“v2 full/1:1”声明）

| ID | 项 | 判定 | 说明 |
|---|---|---|---|
| **B2-01** | Text / image / ellipse / ellipticalArc / polyline 等 v2-only 新 kind；`Sketch.Conic`/`Sketch.Constraint.Normal`（v2-only 工具） | **不是 v1 删除阻塞** | v1 DTO 没有这些 kind/工具；cutover §C2 明确 v1 没有的新 kind/工具不作为删除 v1 的前置。但它们未实现/未 provider（Text 无字体 provider；ellipse 不可写）或未注册/未 CCB（conic/Normal）会阻塞 “v2 全量/1:1”声明。 |
| **B2-02** | v1 ADR/AIRR/证据/历史文档 | **不可删除** | 保留并归档/横幅；不得按清理文档删除（见 §4） |
| **B2-03** | `paramsVersion`/`requestVersion`/output record 版本、能力名 | **保留** | 持久化/schema/能力语义，不是 v1/v2 架构标签 |
| **B2-04** | 非草图旧 RPC `LubanRpcInterface` | **独立审计** | 与草图 C5 无关；不得混删 |
| **B2-05** | feature identity `stableId`/`FeatureInstanceId`/`paramsVersion` | **保留** | 属 S5/feature 平台 cutover，不在草图 C5 范围 |

### 2.4 阻塞与 C5 阶段映射（摘要）

| C5 阶段 | 不能启动的 B0 阻塞 |
|---|---|
| P1 文档/标签 | B0-10（C4 未归档/未分类）；仅文档动作，不需要契约/发布 CCB，但需 Owner 知会 |
| P2 v1 UI 入口 | B0-01/02/03/04/05/06/07/08/09，B1-01/02/03/05 |
| P3 v1 RPC 方法 | B0-01..B0-14（全部），尤其 B0-10/12/13/14 |
| P4 v1 params/兼容层 | B0-06/07/08/10/12/14，B1-04 |
| P5 v1 求值/持久化 | B0-01/07/08/10/12/14 |
| P6 测试/fixture/labels/flags | B0-10/12，B1-02/05/06/07/08 |

---

## 3. C5 删除顺序与回滚（提案；不执行）

> **本节的任何顺序都不是执行授权。** C5 只在 C0–C4 全部退出条件满足、Owner 批准
> C5 删除清单与备份/HITL 方案后才能启动。任何 v1 删除都必须等 C2–C4 对等 + 迁移
> 完成 + 证据齐全；不得按日期、不得“先删后补”、不得以本文档提前删除。

### 3.1 总原则

1. **先写后删**：v1 **写**路径最后删；v1 **读**面在旧文档仍需要时保留为冻结只读
   decoder（O-08），不按“v1”一刀切。
2. **一次一刀、按族**：UI 工具按工具族删除，不以“全部 v1”一个开关硬切。
3. **契约先行**：破坏性 shared 删除必须主版本 bump + 双端同发布 + 旧客户端
   fail-closed；不得单边发布。
4. **数据不降级**：v2 设计不得回退 v1；已迁移文档保留 legacy snapshot；禁止 schema
   downgrade。
5. **证据门**：每阶段必须有 shared/web/viewer/私有/真栈/冷开/undo/失败零写证据；
   jsdom-only、StandaloneDb-only、历史计数、未合并工作树都不能作为 C5 证据。
6. **HITL/CCB**：删除清单、备份、Owner 签署、CCB/ARB、release owner 全部到位；
   不可逆数据动作走预览→确认→提交+审计。

### 3.2 阶段表（P0–P6）

| 阶段 | 删除/清理对象 | 前置证据（最早） | 双端版本策略 | 旧客户端/旧库 | fixture/回滚 | HITL/CCB | 测试/证据门 |
|---|---|---|---|---|---|---|---|
| **P0 进入门**（不是删除） | 无 | C0–C4 exit 全绿；C5 删除清单；备份；引用扫描基线 | 无 | 无 | 备份/恢复演练 | Owner 签署 + HITL 计划 | 清单/备份/引用扫描报告 |
| **P1 文档/标签** | v1-only 计划的“当前”状态、legacy 横幅、索引收口；**不删** ADR/AIRR/证据 | C4 文档归档完成；无活跃 v1-only 计划；索引单一当前架构 | 无 | 无 | 仅文档，git revert | 普通 PR + Owner 知会 | 链接检查/引用检查；无代码测试 |
| **P2 v1 UI 入口** | v1 工具注册、Ribbon 入口、SketchDialog v1 创建/编辑、v1 picker/dialogs、FeatureTree legacy 路由、Agent v1 路由 | 对应族 v2 工具产品默认启用 + 真栈 UI/undo/redo/冷开/失败零写；C4 迁移/重建就绪 | 无 shared 破坏（v2 方法已存在）；web build/flag 可回滚 | 旧 web 版本仍可连旧 backend；新 web 必须 fail-closed 到 v2 | 保留 v1 UI 回滚分支一个 release；v2 数据只读不降级 | CCB（产品写翻转/能力）+ UI HITL | web 单测 + 每族真栈 UI + v1 入口负例 |
| **P3 v1 RPC 方法** | `insertSketch`/`updateSketch`/`updateSketchConstraint`/`deleteSketch` 等 v1 写方法/DTO；`getSketch`/`listSketches` 仅按 O-08 决定是否保留 | P2 完成；全仓无 v1 写调用；C4 全量迁移/重建；旧客户端策略批准 | **shared 主版本 bump** + backend/web 同批；`paramsVersion` 保留；旧客户端 fail-closed | 旧客户端最小版本门；旧库只读；不得静默降级 | 保留上一 release 可回滚；契约回滚只能配对 release | Owner + CCB/ARB + release owner | shared contract/freeze/bundle + RPC validator freeze + 旧/新客户端负例 + 真栈 |
| **P4 v1 params/兼容层** | v1 `Sketch.params` 写路径、双写/兼容写；`readSketchParams`/`createLegacySolvedSnapshot`/`classifyLegacySketchRef` 改为冻结 decoder 或删除（O-08） | P3 完成；C4 分类/迁移/重建 100%；所有旧文档只读/可访问；回滚演练通过 | 无新增破坏（若 shared 删除已在 P3 完成）；decoder 若保留走 minor | 旧文档只读 decoder；旧 params 字节保留；`paramsVersion` 保留 | 迁移前备份/恢复；legacy snapshot 保留；禁止 downgrade | Owner + CCB + 数据 HITL/审计 | shared 纯函数/迁移 fixture + 私有 verify/rollback + 冷开 |
| **P5 v1 求值/持久化（私有）** | v1 solver 类型/归一化/求解映射、v1 regions/profile、solved cache、projection、v1 FeatureOp handler、v1 output 消费 | P4 完成；v2 solver/output/Region 对等 + 全下游特征重建 + 真栈；私有负责人证据；配对发布 | backend 版本列车/主版本；shared 不再依赖 v1 类型；web 只读 v2 | 旧文档只读；v2 文档只读/可写按 C2；旧客户端 fail-closed | 保留上一 backend 镜像/产物；v2 数据不降级；legacy 快照保留 | Owner + CCB + release owner + 私有 HITL | 私有全量 + solver conformance + output/Region + 真栈 rebuild/cold/undo/failure 零写 |
| **P6 测试/fixture/labels/flags** | v1-only 测试/fixture、代码 v2 后缀/错误码、cutover flags、UI 文案、能力口径 | P1–P5 完成；引用扫描零 v1 产品引用；测试基线更新；verify-stack 全绿 | 无契约变化（除非 P3/P4 遗留的命名随主版本已完成） | 旧客户端已退役/最小版本门；历史证据保留 | VCS/备份恢复；归档测试与 fixture 不删 | Owner + release owner | 完整单测/契约/StandaloneDb/真栈/verify-stack；证据归档 |

### 3.3 阶段细化（关键点）

#### P1 — 文档/标签

- 对象：v1-only ADR/AIRR/旧计划加 legacy 横幅；`docs/README.md` 索引收口（**本审计不
  修改该索引**）；v1-only “当前”文档归档；能力状态文案。
- 禁止：删除 ADR/AIRR/证据/历史记录；改写历史结论；在 C5 前把 v2 写成 full。
- 回滚：文档 revert；无数据影响。

#### P2 — v1 UI 入口

- 按族开关：创建（line/rect/circle/arc/polygon/point/spline）→ 编辑（trim/extend/
  split/delete/drag；offset/fillet/chamfer）→ 约束（12 工具 + Normal）→ 尺寸（统一 +
  旧 trio）→ 关系（slot/mirror/pattern/transform）→ external（use/pierce）→ 数据入口
  （DXF/剪贴板/auto-weld）。
- 每族必须：v2 产品默认 + 真栈 UI + 一次 undo + 冷开 + 失败零写；v1 入口负例证明
  不可再启用；旧文档仍可只读/迁移。
- 不得：只把 build flag 翻掉而保留 v1 代码作为“暗路径”长期存在；应在 P2/P6 删除
  或明确归档。

#### P3 — v1 RPC 方法

- 删除前引用扫描：shared/web/viewer/editor/私有（类别级）无 v1 写调用；`getSketch`
  若 O-08 保留为冻结只读 decoder，则不是“删除”而是“冻结”。
- 旧客户端：需要最小版本门/能力协商（X-11/R2 未完成）；不得假设 “1.90 backend
  可服务 1.89 web” 自动等于 2.0 兼容。旧客户端调用已删方法必须收到稳定错误，不得
  静默降级。
- 版本：shared 主版本（如 2.0.0）破坏性删除；`interfaceVersion` 与 contract freeze/
  bundle 同 PR；backend/web 同批发布；release manifest/SBOM 不宣称 Gate。
- 回滚：上一 release 可回滚；契约回滚只能随配对 release；数据不降级。

#### P4 — v1 params/兼容层

- `Sketch.params` 写路径删除前：C4 全量文档分类；mappable 迁移；不可映射 recreate-only；
  旧文档只读 decoder；`paramsVersion` 保留；legacy bytes 不删。
- `readSketchParams`/`createLegacySolvedSnapshot`/`classifyLegacySketchRef`：若 C5 后
  仍有未迁移归档文档，按 O-08 改为**冻结只读 decoder**（另立 ADR），不进入普通删除。
- 回滚：迁移前备份/manifest；恢复迁移前副本；v2 行只读；禁止 schema downgrade。

#### P5 — v1 求值/持久化（私有）

- 私有 v1 solver/regions/cache/projection/handler 的删除必须由私有负责人提供与公共
  同等级的 AIRR/测试/真栈/回滚证据；公共仓不写私有路径/日志/native 证据。
- 删除前必须证明：所有下游特征消费 v2 output/Region（或对应文档 recreate-only）；
  cold reopen/undo/失败零写；v1 行不再被产品读取（除冻结 decoder）。
- 回滚：上一 backend 镜像/产物可恢复；v2 设计/输出只读；不做 downgrade。

#### P6 — 测试/fixture/labels/flags

- 删除 v1-only 测试前更新测试基线；保留迁移/decoder/fixture/证据。
- 代码标签：`sketch-v2-*` 模块改中性名；`SketchDesignV2Read`/`SketchEditRequestV2`
  等在主版本契约变更中改名；保留 `requestVersion`/`paramsVersion`。
- flags：删除 cutover flags；如需 emergency kill switch，必须无 v2 标签、另批 CCB。
- 能力：以单一实现状态为准；修正 `sketchSlot` 伪 full；不再维护 legacy full/v2 partial
  双口径。

### 3.4 回滚矩阵

| 阶段 | 回滚动作 | 数据风险 | 契约风险 | 备注 |
|---|---|---|---|---|
| P1 | git revert 文档 | 无 | 无 | 不删证据 |
| P2 | 重新注册 v1 工具/入口；关闭 v2 产品开关 | 无（v2 数据只读） | 无（v2 方法已存在） | 一次 release 回滚窗口 |
| P3 | 回滚上一 release；恢复 shared/backend/web 配对版本 | 无 schema downgrade | 高：只能随配对 release 回滚 | 旧客户端最小版本门 |
| P4 | 恢复迁移前备份；v2 行只读；保留 legacy bytes | 高：必须备份 | 中 | 禁止把 v2 展开为 v1 |
| P5 | 恢复上一 backend 镜像/产物；v2 设计/输出只读 | 高：私有数据 | 中 | 私有回滚演练 |
| P6 | git revert 代码/测试/flags | 无 | 低 | 历史证据不删 |

### 3.5 旧客户端 / 旧库兼容策略（C5 前必须定稿）

1. **旧客户端**：shared 主版本删除 v1 方法后，旧 web 不得收到 2.0 字段而崩溃；需要
   最小版本门/能力协商（X-11/R2 未实现）或明确“旧客户端必须升级”。无论哪种，旧
   客户端对已删方法的调用必须 fail-closed，不得静默降级/伪成功。
2. **旧库**：`paramsVersion:1` 行（迁移前）只读 decoder；`paramsVersion:2` 行只读 v2；
   不可映射旧版按 X-30 recreate-only；`pre-M3 1.0.4` 保持 `SCHEMA_PRE_M3_104_UNSUPPORTED`
   fail-closed；不构建 in-place repair；不删 legacy snapshot。
3. **旧 fixture**：迁移前后 fixture、legacy params、migration report/receipt/audit、
   hash/revision 证据必须保留；用于回滚/审计/回归。
4. **旧 backend/web 产物**：paired release 之前的旧产物仍可回滚；C5 后的发布必须
   记录 commit/digest/provenance；`verify-stack` 全绿。

### 3.6 不得提前删除清单（重申）

- 不得在 C2 工具/尺寸/约束/关系/external 对等前删除 v1 工具/UI/RPC。
- 不得在 C3 solver/output/Region 下游消费、undo/冷开/失败零写前删除 v1 特征输入/求值。
- 不得在 C4 全量分类/迁移/重建/回滚演练前删除 v1 params/兼容层/旧文档读取。
- 不得在 CCB/主版本/配对发布/旧客户端门就绪前删除 shared v1 DTO/RPC 方法。
- 不得删除 ADR/AIRR/证据/历史/迁移 fixture/持久化版本/能力名。
- 不得用日期（包括 X-05 的 2026-12-31 到期）替代证据门；到期应升级为正式决策或
  停止相关功能，而不是静默删除。

---

## 4. 不可删除项

| ID | 项 | 原因 | C5 处置 |
|---|---|---|---|
| **KEEP-01** | v1 ADR/AIRR/证据/历史文档（DOC-01..DOC-17 的历史类） | 历史决策/审计/证据；Owner 指令与文档治理禁止删除 | 保留；加 legacy/历史横幅；索引归档；**不删** |
| **KEEP-02** | `docs/HISTORY.md` 与既有 HISTORY 记录 | 删除索引/历史 | 保留；只追加 |
| **KEEP-03** | `paramsVersion:1/2`、`requestVersion:2`、output record 1.0.4/1.0.5 | schema/history 代际，不是 v1/v2 架构标签 | **保留**；C5 后仍由 decoder/迁移使用 |
| **KEEP-04** | `readSketchParams`/`createLegacySolvedSnapshot`/`classifyLegacySketchRef`（冻结只读 decoder） | 未迁移/归档旧文档仍需只读访问；O-08 未决 | 若保留：另立 ADR、冻结、不接写；若删除：必须证明无旧文档访问 |
| **KEEP-05** | 已迁移/归档文档中的 legacy `Sketch.params` 字节、legacy snapshot | 回滚/审计/证据；禁止数据降级 | 保留；设上限/压缩/GC 需 Owner/Legal（D-R13/B-15-12） |
| **KEEP-06** | 迁移报告/回执/审计：`migrationId`/`sourceParamsHash`/`preMigrationHash`/`designHash`/`reportHash` | 迁移可核验/幂等/回滚 | 保留；GC 只允许按批准策略，不删证据 |
| **KEEP-07** | 旧 fixture/corpus/gold/迁移 fixture | 回滚/回归/几何 oracle | 保留；不进入普通测试清理 |
| **KEEP-08** | X-30 `SCHEMA_PRE_M3_104_UNSUPPORTED` 稳定码与 fail-closed 行为 | 已决定的 recreate-only 格式门 | 保留；不构建 in-place repair；不宣称兼容已修复 |
| **KEEP-09** | `SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`（v1.88 additive 证据字段） | 迁移证据/matcher；不是设计事实 | 保留在 legacy/证据路径；不作为 v2 设计字段 |
| **KEEP-10** | `getSketch`/`listSketches`（若 O-08 决定保留冻结只读） | 旧文档只读/旧客户端访问 | 冻结只读；不接写；不在 P3 删除 |
| **KEEP-11** | 能力名 `sketchConic`/`sketchNormal`/`sketchSlot` | 能力名不是 v1/v2 代际标签 | 保留并修正真实状态；不新增 `...V2` 能力键 |
| **KEEP-12** | `FeatureTreeEntry.stableId`/`featureInstanceId`/`paramsVersion`（ParamsEnvelope）等 feature 身份 | S5/feature 平台 cutover 范围 | 保留；不在草图 C5 删除 |
| **KEEP-13** | `LubanRpcInterface` 非草图旧 RPC 面 | 与草图 C5 无关 | 另行静态/运行审计；不在本条 C5 删除 |
| **KEEP-14** | 私有/native 证据与 provenance | 公共仓不能写私有细节；发布/审计需要 | 保留在受控私有证据位置；公共仓只写不透明引用 |
| **KEEP-15** | `docs/README.md` 及其他总表/索引 | 文档治理；本审计不修改 | 保留；由对应 owner 在 C4/C5 按流程更新 |

---

## 5. 测试 / 证据门

### 5.1 每阶段证据矩阵

| 阶段 | shared | web/viewer | 私有 backend | 真栈 | 冷开/undo/失败零写 | 证据类型 |
|---|---|---|---|---|---|---|
| **P1** | 无代码 | 无代码 | 无 | 无 | n/a | 文档 diff、引用/链接检查、索引单一当前架构检查 |
| **P2** | 无（v2 方法已存在） | 每工具族单测 + 真栈 UI；v1 入口负例 | v2 写入/求解/output 支持 | 每族 create/edit/delete/undo/redo/cold；旧文档只读 | **必须**：一次用户操作=一个 undo；失败零写；冷开 | 真栈 e2e 日志 + 证据文档 + CCB |
| **P3** | 契约/freeze/bundle；v1 符号扫描；旧/新客户端协商 | 无 v1 调用；旧客户端负例 | 无 v1 handler 调用；配对版本 | 旧文档打开/只读；新客户端 v2；旧客户端 fail-closed | 事务/undo/冷开回归 | contract freeze/bundle、RPC validator freeze、release manifest、兼容矩阵 |
| **P4** | legacy decoder 纯函数/迁移 fixture；无写 | 无 v1 params 写；只读 decoder | 迁移 verify/rollback；旧 params 字节不变 | 迁移报告/回放/审计；冷开；回滚演练 | **必须**：失败零写；无 schema downgrade；迁移不进用户 undo | 迁移报告/reportHash/回放/回滚日志 + 旧 fixture |
| **P5** | 可无（shared 已先删） | v2 消费/读面 | 私有全量 + solver conformance + output/Region + handler 删除 | 全下游特征重建；create/edit/cold/undo | **必须**：失败零写；一次 undo；solver identity；冷开 | 私有证据（类别级指针）+ 真栈日志 + 配对发布 |
| **P6** | 全量 shared 测试/冻结 | 全量 web/viewer 测试；工具注册面 | 私有全量回归 | 全栈 verify-stack；旧文档只读；发布冒烟 | 全链路 undo/冷开/失败 | 测试基线 + verify-stack + release/SBOM/provenance |

### 5.2 必须拒绝的“证据”

- jsdom-only 或 Storybook-only 代替真栈 e2e。
- 私有 StandaloneDb-only 代替真实 briefcase/真栈。
- 未提交工作树、历史测试计数、单次运行、未冷开/未 undo 的结果。
- 只测成功路径、不测失败零写/冲突/非法输入/租约/ACL。
- 只证明“能画一笔”，不证明显示/求解/输出/特征重建/undo/冷开。
- 未配对发布、未 CCB、未 freeze/bundle 的“已删除/已退役”声明。
- 用测试放宽/断言删减/跳过失败来制造绿色。

### 5.3 C5 最终门清单（建议）

1. C0–C4 全部退出条件逐条勾选；无 B0 阻塞；B1 均有批准的计划/证据。
2. 引用扫描：shared/web/viewer/editor/私有（类别级）无 v1 写调用；无第二套选择/
   undo/预览权威；无 v1-only v2-active 混写。
3. 契约：主版本 bump；旧客户端 fail-closed；`paramsVersion` 保留；freeze/bundle/
   release manifest 通过；双端同批。
4. 数据：100% 文档分类；mappable 迁移/verify/回滚；recreate-only 指引；旧库只读；
   无 schema downgrade；backup/manifest/演练。
5. 测试：shared/web/viewer/私有全量 + 真栈 + cold + undo + failure zero write +
   migration/rollback + verify-stack。
6. 文档：ADR/AIRR/证据保留并归档；活跃索引单一当前架构；legacy 横幅；C5 删除清单/
   恢复来源/备份引用可核验。
7. HITL：Owner 签署；CCB/ARB；release owner；删除预演→确认→提交+审计；备份在
   仓库外私有位置（公共仓只写不透明引用）。
8. 不宣称 release/Gate/Stage；release 由 release owner 独立执行。

---

## 6. 建议下一可执行步骤（只读/不启用；不是 C5 开始）

1. **关闭 C0（部分已完成）**：机械化 v1 freeze guard 已做（9/9，CI 已接线）；
   D-07 StandaloneDb 10/10 + 真栈裸 RPC 2 跑 65/65 已配对（web/UI 组合仍缺）；
   剩余：把 `sketchSlot` full 与 ledger partial 的口径差提交 CCB/能力修正；
   给 v1 ADR/AIRR 加 legacy 横幅（仅文档）；取得 CCB。
2. **补 C2 前置决策**：Owner/ARB 批准 relation ADR（Slot/Mirror/Pattern/Transform）、
   external refs 范围、Offset/Fillet/Chamfer ADR；裁决 Bezier/Midline 与表达式/
   driven 的迁移策略（recreate-only vs v2 实现）。
3. **补 C3 证据**：为 hole/loft/sweep/upToVertex/revolve 增加真栈 UI e2e（create/
   edit/undo/redo/cold/failure zero write）；建立下游特征族矩阵（哪些 feature 行
   已能用 `RegionRefV2`，哪些必须重选/重建）；关闭 solver conformance 与闭环
   Region/shared-vertex 剩余门。
4. **C4 只读盘点**：由私有负责人对真实文档做只读分类报告（不迁移）；确定 mappable/
   needs-review/recreate-only 数量与阻断原因；Owner 决定并正式登记 X-30 扩展到
   不可映射 v1；设计迁移回滚演练。
5. **契约/发布准备**：CCB 签收或拆分 1.90.0 未发布列车；产出配对 backend artifact
   （当前 packaged shared 1.86.0 与源码 1.90.0 不一致必须先修复）；预研 2.0 破坏性
   契约/旧客户端最小版本门（X-11/R2）。
6. **C5 进入准备（不执行）**：编制删除清单（原路径/类别/引用检查/恢复来源）、
   备份方案、HITL 演练、文档归档清单；在合并后的 clean 基线上重新跑全部测试与
   引用扫描。

### 6.1 2026-12-10 进展补遗（不改变 C5 未就绪结论）

- v2 删除生命周期已按 Draft 设计实现：`deleteSketchV2`（shared additive +
  私有单事务，默认 off；隔离真栈 82/82）+ Web 取消新建/树删除接线（jsdom）。
  审计 §2 的“v2 草图删除生命周期缺失”由“缺失”更新为“默认 off 实现、未启用、
  未 CCB”；C5 仍不开始、v1 仍不可删。
- `getSketchDesign` unavailable 信封已扩展为 canonical/元素 id 恰一并修复 W-16
  legacy 分类；C4 迁移清单的尺寸子族口径已由 10 修正为 11（新增 conicRho）。
- 上述均不改变 §0 判定：C5 未就绪；且新增 RPC 方法/信封 widening 仍待 CCB。

---

## 7. 不宣称

- 本文件不是 C5 开始/批准/实现授权/删除执行/迁移执行/完成，也不是 AIRR/ADR/CCB/
  Gate/Stage/release 证据。
- 不宣称 v1 已退役/已只读/可删除；v1 当前仍是产品默认写路径。
- 不宣称 v2 已全量/对等/full/1:1；C2/C3/C4 均未过，accepted=0。
- 不宣称任何文档已归档/删除；除既有清理寄存器已执行项外，本文件不移动任何文件。
- 不宣称任何私有 backend 状态可公共验证；私有内容只按能力类别引用。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
  不改变 W0 reviewed=5/accepted=0、能力账本、冻结矩阵或任何 Gate 结论。
- 不编辑 `docs/README.md` 或其他总表；本文件只新增自身。

---

## 8. 参考（相对路径）

- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`
- `docs/architecture/V2-PROGRESS-CHECKPOINT-2026-12-09.md`
- `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`
- `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
- `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
- `docs/architecture/C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`
- `docs/architecture/C4-MIGRATION-WEB-UI-EVIDENCE-2026-12-09.md`
- `docs/architecture/V2-ONLY-PUBLIC-CLEANUP-REGISTER-2026-12-08.md`
- `docs/architecture/EXCEPTIONS.md`（X-05、X-11、X-30、X-32）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`
- `docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
- `docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`
- `docs/architecture/C2-W02-DIMENSION-INLINE-EDIT-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W04-LINE-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W04-PRIMITIVES-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W04-ARC-POLYGON-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W04-SPLINE-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W06-ELEMENTARY-CONSTRAINTS-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W06-CONSTRAINTS-COMPLETION-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W06-CONSTRAINT-GLYPHS-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W07-DIMENSION-TOOLS-V2-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W07-V2-DIMENSION-DISPLAY-EVIDENCE-2026-12-09.md`
- `docs/architecture/C2-W08-TRIM-EXTEND-SPLIT-V2-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-REVOLVE-WEB-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-LOFT-SWEEP-WEB-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-WRITE-SAFETY-LOFT-SWEEP-EVIDENCE-2026-12-10.md`
- `docs/architecture/V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`
- `docs/architecture/K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/K10-A2-FITSPLINE-PARAMETERIZATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/W16-V2-SKETCH-EDIT-ENTRY-EVIDENCE-2026-12-09.md`
- `docs/architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
- `docs/adr/0004-sketch-contract-onshape-parity.md`
- `docs/adr/0020-sketch-expressions-and-variables.md`
- `docs/adr/0022-sketch-symmetric-slot.md`
- `docs/adr/0023-sketch-slot-width.md`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/agent.ts`
- `luban-cad/packages/shared/src/opDsl.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/HoleDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`
- `luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-readsurface.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`

---

*Proposed C5 readiness audit；2026-12-10；只读审计 + 新文档；未修改产品代码/契约/默认值/
flags，未删除/移动文档，未执行迁移/删除/发布，未 commit/push。*
