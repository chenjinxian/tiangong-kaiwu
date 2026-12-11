# ADR（Draft）— P1-A v2 草图编辑工具（Trim / Extend / Split / Offset / Fillet / Chamfer）

- 标题：v2 草图编辑工具 Trim / Extend / Split / Offset / Fillet / Chamfer 的
  交互语义、编辑 op/schema（就地修改 vs 新实体、端点共享、约束继承/移除）、
  几何算法归属、预览/确认/撤销组、失败零写与分批切片
- 日期：2026-12-10
- 状态：**Draft / Pending Owner/ARB。不是批准、不是实现授权、不是证据、不是
  Onshape 1:1、不是实现完成；不改变 Gate/Stage/release；所有 v2 工具默认 off。**
  - **2026-12-10 addendum**：Offset/Fillet/Chamfer 已由
    `ADR-P1A-SKETCH-OFFSET-FILLET-CHAMFER-DRAFT-2026-12-10.md` 细化复核；
    本文件关于 fillet/chamfer `updateEntity`×2 保留源 ID、offset 桥接用
    coincident、v1 offset 约束可移植、`minimumDistance` 映射就绪的假设已被
    修正/收紧：共享角点需 `splitVertex`、链/环与端点需 `vertexAttachments`、
    v1 offset 约束不可移植、solver 映射按子形态门。评审与实现以细化 ADR §11
    分歧表为准，不得选择性引用本文件；Trim/Extend/Split 部分不受影响。
- 关联：
  - `AIRR-P1A-S4-EDIT-2026-12-08.md`（Approved (conditional)，条件 C1–C6；
    不是实现授权）
  - `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R3 relation；D-R4 auto-driven；
    D-R12 G2/G3 能力门）
  - `ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（Owner 2026-12-05
    批准）
  - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`、
    `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（D-21.6 批次语义；
    Owner-acting ARB 2026-12-08）
  - `C2-W05-DELETE-DRAG-V2-EVIDENCE-2026-12-09.md`（v2 Delete/顶点拖拽切片；
    本 ADR 与其 gate/身份/零写口径保持一致）
  - `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（W-05/C2.2 编辑工具）
  - `ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`（slot/mirror/pattern/
    transform 关系；不在本 ADR 范围）
  - `ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md`（solver 能力路径参考）
  - `docs/research/onshape-help-analysis/sections/ps-sketch.md`（Help 语料；
    不是 live 验收）
- 影响仓：`luban-cad/packages/shared`（几何纯函数/编辑 schema/IR 消费）、
  `luban-cad/apps/web`（工具/预览/批次构建）、`luban-cad/packages/viewer`
  （显示增强）、私有 `luban-backend/modeling-server`（仓外；严格 parse/事务/
  求解）。`editor`/`itwinjs-core`/`imodel-native` 预期不改；若某些曲线类型
  需要内核布尔/偏移/圆角，另按 P0-08/P0-09 走能力门。
- 公共仓边界：本文件只使用公开、脱敏事实；不包含私有源码、私有绝对路径、native
  构建证据、密钥或客户数据。

> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 本 ADR 不宣称六工具已实现 v2、已启用、已 1:1、已通过 CCB 或已获得 Owner/ARB
> 批准。`SK-E01..E06` 仍 `not-collected`；未 accepted 不得标 `F`。

---

## 0. 摘要与决定索引

### 0.1 决策问题

在 v2 唯一写路径（`applySketchEdit` + solver-neutral IR + 严格 parser）下，为
Trim / Extend / Split / Offset / Fillet / Chamfer 定义：

1. 每个工具的 Onshape 交互语义（Help 证据边界，不伪造 live）；
2. 每条操作是“就地修改”还是“新实体”，以及 entity/vertex 身份与端点共享规则；
3. 约束/尺寸的继承、删除、重建规则（不得静默改指/静默复制）；
4. 几何算法应放在 shared 纯函数、内核还是求解器门；
5. 预览/确认/撤销组与失败零写；
6. 分批切片（Trim/Extend/Split 先行；Offset/Fillet/Chamfer 依赖能力门）。

### 0.2 摘要（非批准）

1. **v2 只允许一套写路径**：工具使用既有 `Sketch.*` toolId，默认 off；只有
   `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动草图是
   严格解析的 v2 design 时才走 v2；否则保留 v1 `applyUpdate` 路径逐字不变。
2. **编辑工具不新增 RPC op**：首批全部用既有 op 组合表达
   （`createEntity`/`updateEntity`/`deleteEntity`/`createConstraint`/
   `deleteConstraint`）。ADR-MAP-21 D-21.6 已定“kind/顶点结构变化走
   delete+create”；本 ADR 遵循该规则，不提供工具专属“trimAt/splitAt”语义 op。
3. **身份规则**：
   - **拓扑保持**（线/弧单段修剪、延伸）：entity ID 保留；端点 vertex ID 保留
     （移动即身份不变），约束/尺寸随绑定继续；
   - **拓扑/kind 变化**（圆→弧、单曲线→两段、分割）：原 entity 退役，新
     entity 由服务端铸造；**原端点尽量保留原 vertex ID**（attach 到新 entity；
     必要时先 transfer lineage），仅新断口/分割点由服务端铸造；受影响
     约束/尺寸显式删除，不静默复制/改指；
   - **分割点**建议用共享顶点（`createEntity.vertexAttachments` 同批建立）或
     coincident 约束；两者需 live 证据裁决，本 ADR 不冻结。
4. **约束继承**：
   - Trim/Extend 的拓扑保持路径保留约束，交给 solver 重解；over/failed → 零写；
   - 拓扑变化路径先显式 `deleteConstraint` 绑定原 entity 或**其任何 vertex**
     的约束/尺寸（owner entity 退役后绑定失效；shared vertex 身份保留但
     约束绑定仍会 stale），报告删除 ID；shared vertex 身份仍保证 profile
     闭合；仅靠 coincident 连接（非共享身份）的端点 → fail-closed 或显式
     merge；再 `deleteEntity`；不把悬空绑定留给后端；
   - Fillet/Chamfer 仅移除被替换的角点 coincident，新增 coincident/tangent/
     radius/distance；Offset 新增 parallel/distance 或 concentric/radius 与链桥
     coincident；不使用 v1 的 `offset`/`mirror`/`slotWidth` 约束。
5. **几何算法**：line/arc/circle 的 2D 编辑数学放 shared 纯函数（确定性、可
   web 预览 + 后端复核）；Bezier/椭圆/样条/投影外部曲线的偏移/圆角需要内核或
   新 kind 能力门，首批 fail-closed。求解器只消费最终设计的 solver-neutral IR，
   不执行编辑几何。
6. **求解门**：每批提交仍走“物化候选设计 → 严格 parse → solver-neutral IR →
   事务外求解 → 事务内提交”。solver over/failed → 零写；under → 写设计但
   `outputEligible=false`；solver 不自动翻转 driving。
7. **预览/撤销**：预览只在本地显示，不写 store/params/BIS、不发 RPC；
   一次用户确认 = 一个 `applyV2Edit` 批次 = 一次 undo；拖过多实体的 Trim =
   松开时一个批次（all-or-nothing）；多选 Fillet/Chamfer 首批建议一个批次。
8. **切片**：B1 Trim/Extend/Split（line/arc/circle）→ B2 Offset（line/arc/
   circle 链）→ B3 Fillet/Chamfer（line-line、line-arc）→ B4 Bezier/椭圆/
   样条及多选/虚拟尖点/操纵器细化；每片默认 off + 真栈 e2e + undo/冷开。
9. **与 C2 现有工具/Delete/drag 一致**：同一 gate、同一活动设计 pin、同一
   选择权威、同一共享顶点 all-owner 移动规则、同一“先删约束再删实体”级联、
   同一“服务端 idMap/不铸造 lbid_”规则；不新增第二套选择/预览/undo。

### 0.3 本 ADR 内部决定索引（草案；不是 Owner 决策）

| 编号 | 主题 | 建议 |
|---|---|---|
| E-01 | v2 分派门 | 同 C2：editor enforce + v2 mode≠off + 活动 v2 design；否则 v1 逐字不变 |
| E-02 | 算法归属 | line/arc/circle 2D 数学放 shared 纯函数；web 预览；后端严格 parse+solve，不信任客户端 |
| E-03 | op 集 | 首批不新增 op；拓扑保持 updateEntity；拓扑/kind 变化 delete+create |
| E-04 | entity 身份 | 拓扑保持保留 entity ID；拓扑变化旧 entity ID 退役、新 entity ID 铸造；不复用（vertex ID 见 E-05） |
| E-05 | vertex/端点 | 端点移动保留 vertex ID；新边界新 vertex；共享端点 all-owner 同批；分割点共享/coincident 待 live |
| E-06 | 约束继承 | Trim/Extend 保留；拓扑变化显式删除受影响约束；Fillet/Chamfer 仅换角点；Offset 新增；不静默复制 |
| E-07 | Offset 表达 | 不用 v1 `offset` kind/relation；新实体 + parallel/distance 或 concentric/radius + 链桥 coincident；源不动 |
| E-08 | Fillet/Chamfer 表达 | 更新源线/弧 + 新 arc/line + coincident/tangent/radius/distance；虚拟尖点/45°/两距离按 live |
| E-09 | solver-neutral | 每批严格 parse + IR + 事务外 solve；under 写/over-failed 零写；不泄漏后端 |
| E-10 | 预览/确认/撤销 | 预览零写；一次提交=一批=一 undo；拖扫/多选 all-or-nothing |
| E-11 | 失败 | 稳定码 + 零写；不 v1 fallback（已进入 v2 面）；不假成功 |
| E-12 | 切片 | B1 Trim/Extend/Split → B2 Offset → B3 Fillet/Chamfer → B4 高级曲线/交互 |
| E-13 | 与 C2 一致性 | 同 gate/pin/选择/共享顶点/Delete 级联/idMap；不新增第二套状态 |
| E-14 | 迁移/回滚 | v1 文档不受影响；v2 只读回滚；不降级；C4 另管旧数据 |

---

## 1. 背景与当前事实

### 1.1 Onshape 行为（Help 语料；证据边界）

> 来源：`docs/research/onshape-help-analysis/sections/ps-sketch.md` §4.5/§5.3。
> Help 语料不是 live；UI 选择顺序、预览、undo、错误文案、约束是否生成等仍需
> `SK-E01..E06` live 采集。

| 工具 | Help 记录 | 本 ADR 的 v2 首批范围 |
|---|---|---|
| Trim（`m`） | 点击要修剪的实体，修剪至第一个交点/边界；无交点/边界则整条删除；可按住拖过多个实体；可删除独立草图点；Bezier 修剪后保留原次数/控制点数 | line/arc 单段拓扑保持；circle→arc 与中间段删除走 delete+create；多实体拖扫后续；Bezier 受 v2 writable 门 |
| Extend（`x`） | 点线或弧，再点新端点或边界几何；无边界则止于释放点；弧可双击/拖拽自动补全到边界 | line/arc；边界 line/circle/arc；无边界止于释放点；circle/样条源 fail-closed |
| Split | 点曲线并在曲线上点一个或多个位置；开放曲线 ≥1 点、闭合曲线 ≥2 点；Bezier 分割后两段次数/控制点相同、形状/长度不变、分割点重合；动一段另一段跟随，两段控制点独立 | line/arc/circle（circle 需两点）；Bezier/fitSpline 受 v2 writable/精确性门 |
| Offset（`o`） | 选一条或多条曲线；点方向箭头并输入距离；负距离反向；回车；继续点其它曲线做等距偏移；支持单实体与链选环 | line/arc/circle + 链；负值/方向；源不动；Bezier/椭圆/样条 offset 需内核/新 kind |
| Fillet（`Shift+f`） | 选一个点或两条草图曲线（线/弧/样条）；半径对话框；虚拟尖点（小空心圆）+ 半径尺寸；多选同尺寸；过大红色；可拖操纵器/改数值 | line-line、line-arc；radius 尺寸；虚拟尖点/多选/样条受后续门 |
| Chamfer | 选顶点或两条边；两个距离字段；默认 45°；多选时首个尺寸驱动其余；过大红色；无法生成黄色警告；可拖操纵器 | line-line；两距离/45°/多选/虚拟角点；弧/样条/高级警告后续 |

**证据状态（2026-12-10）**：`SK-E01..E06` 全部 `not-collected` /
`not-started`；`accepted=0`。FreeCAD Sketcher 仅实现参考，不是规范。

### 1.2 当前 v1 实现事实（只读核对）

| 工具 | v1 入口/纯逻辑 | v1 支持 | v1 约束/身份口径 | 主要缺口 |
|---|---|---|---|---|
| Trim | `Sketch.Trim` / `internal/sketch-trim.ts` `trimSketchAt` | line/circle/arc/三次 Bezier；点击处最近交点区间；无交点整删 | 第一段沿用原 entity id、后续段新 id；删除所有引用目标 entity 的约束；整删时删除实体 | 客户端整表覆写（`updateSketch`）；circle→arc 用同 id 改 kind（v2 不允许）；无 v2 身份/pin |
| Extend | `Sketch.Extend` / `internal/sketch-extend.ts` | line/arc；边界 line/circle/arc；自由点 | 端点移动；显式 point 端点移动点实体；不新增约束 | 无 v2 共享顶点 all-owner 规则；circle/样条 unsupported |
| Split | `Sketch.Split` / `splitSketchAt` | line/arc/circle（两点）/三次 Bezier；Bezier 精确 de Casteljau | 一段原 id、另一段新 id；删除所有引用原 entity 的约束 | 无 v2 结构变化 op；Bezier 在 v2 非 writable |
| Offset | `Sketch.Offset` / `sketch-offset-logic.ts` | line/arc/circle；链选；负值；预览 | 平行 + distance；同心 + radius；链桥 coincident；v1 **`offset` 约束 kind**（v2 无） | v1 一次性快照；v2 无 offset relation/kind；线-线/弧-弧距离映射不足 |
| Fillet | `Sketch.Fillet` / `internal/sketch-fillet.ts` | line-line、line-arc；共享端点/coincident/显式点端点 | 更新源几何；新 arc；删旧角点 coincident；加 coincident×2/tangent×2/radius | 单角点击、固定默认半径（无对话框）；无 v2 多选/虚拟尖点 |
| Chamfer | `Sketch.Chamfer` / `internal/sketch-fillet.ts` `chamferSketchCorner` | line-line 角点 | 新 line + 显式角点 point + coincident×2 + 两条 distance（等距） | 无两距离/45° 输入；v2 `minimumDistance` 绑定形态不匹配 |

**关键事实**：v1 工具全部通过 `useSketchSystem.applyUpdate` → legacy
`updateSketch` **整表覆写**提交；v2 设计行禁止 legacy 写，必须走
`applySketchEdit`。v1 的 `offset`/`distance`/数字 id/块布局不是 v2 契约。

**复用结论（先只读核对）**：复用 v1 的 line/arc/circle 几何数学与测试用例作为
shared 纯函数起点（移植，不直接从 web import）；复用 v2 的 gate/pin/op/idMap、
C2-W05 Delete 级联与 shared-vertex 拖拽规则；不复用 v1 整表覆写、数字 id、
`offset`/`distance`/`mirror`/`slotWidth` 约束、无约束裸几何或采样近似。

### 1.3 v2 写路径当前事实（只读核对）

| 项 | 当前事实 | 对编辑工具的影响 |
|---|---|---|
| `SketchEditOpV2` | `createEntity`/`updateEntity`/`deleteEntity`/`createConstraint`/`updateConstraintDimension`/`deleteConstraint`（+ C13 `mergeVertices`/`transferVertexLineage`） | 六工具首批均可用既有 op 组合表达；不新增 op |
| writable kinds | point/line/circle/arc/fitSpline/conic（conic 默认 off） | Trim/Split/Offset/Fillet/Chamfer 首批限 line/arc/circle；Bezier/ellipse 未 writable |
| `updateEntity` | shared 仅 `geometry`；后端还接受可选 `vertices`（nominal）；kind/顶点结构变化走 delete+create | 拓扑保持的修剪/延伸/圆角/倒角可用 geometry 更新；结构变化用 delete+create |
| 约束 | `createConstraint` 支持 catalog 手工约束/尺寸；`dimension` 仅 `constraintKind:"dimension"`；driving 显式；external binding 拒绝 | 可用 coincident/tangent/radius/distance；外部引用无关 |
| 批次 | 有序、全有或全无；一次调用=一个 EditTxn/undo 目标；失败零写；`SKETCH_EDIT_MAX_OPS_V2=1000`、`SKETCH_EDIT_MAX_BINDINGS_V2=256` | 多选/拖扫可一批准入；超限拒绝 |
| solver | 事务外 solve；failed/over 零写；under 写但 `outputEligible=false`；`solver-port/unsupported-*` fail-closed | 尺寸/约束映射不全时不得提交假成功 |
| C2-W05 Delete/drag | 同一 gate/pin；Delete 先级联删约束再删实体；共享顶点拖拽要求所有 owner 同批同位置；失败零写 | 本 ADR 必须复用同一身份/级联/共享移动规则 |

### 1.4 v2 尺寸/约束能力门（与六工具直接相关）

| 工具需要的表达 | 当前 v2 能力 | 结论 |
|---|---|---|
| coincident/tangent（Fillet） | catalog 有；v2 dispatcher 支持 point-point/point-line/circle/arc 与 tangent 曲线对 | Fillet line-line/line-arc 可表达 |
| radius 尺寸（Fillet） | `radius` 子族，circle/arc entity；dispatcher 支持 | 可表达 |
| minimumDistance（Offset/Chamfer） | 契约要求 **两个 entity**；dispatcher 当前只支持 point-like 到 point-like 的精确映射；line-line/point-line 距离未覆盖 | **首批需要求解器/维度映射扩展或改用点实体组合**；不得把不支持载荷发给后端 |
| angle 尺寸（Chamfer 45°） | `angle` 子族；dispatcher 当前 deferred | 45° 是否用 angle 需要 live + solver 能力 |
| tangent/coincident（Offset 链桥） | 支持 | 可表达 |
| concentric（Offset arc/circle） | 支持 | 可表达 |
| circle/arc offset 的半径差 | 无“差值”约束；只能写成新半径尺寸或将 offset 做快照 | 首批可快照；参数化 offset 另立能力 |
| Bezier/fitSpline/椭圆/样条编辑 | 非 writable 或 solver 不支持 | 首批 fail-closed；B4 门 |

> **裁决点**：Offset/Chamfer 是否允许首批“快照几何 + 现有可表达约束”，还是
> 等待 `minimumDistance`/`angle` 的 v2 solver 扩展。本 ADR 建议：Trim/Extend/
> Split 先走；Offset/Fillet/Chamfer 在尺寸映射评审后开启，未通过的子形态
> fail-closed，不用假约束凑。

---

## 2. 决策

### 2.1 E-01 v2 分派门（与 C2 一致）

- 同一 `Sketch.Trim`/`Extend`/`Split`/`Offset`/`Fillet`/`Chamfer` toolId；不新增
  `V2` 后缀工具。
- 仅当 `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_MODE≠off`、活动草图有
  严格解析的 v2 design 且写目标 pin 一致时走 v2；否则调用 v1 `applyUpdate`
  逐字不变。
- 进入 v2 面后写目标/帧/设计身份变化 → 零写 + 稳定错误 + 退出；不回退 v1。
- 选择权威仍是 `store.canvas.selection`；不新增第二套选择/预览/undo。

### 2.2 E-02 几何算法归属

- **shared 纯函数**：line/arc/circle 的交点、参数化、修剪区间、弧延伸、offset、
  line-line/line-arc fillet、line-line chamfer 的 2D 数学；输入是 v2 design
  nominal 几何 + 工具参数，输出候选几何 + 约束意图（draft）；确定性、有限数、
  无 RPC/无 store。
- **web**：用同一 shared 纯函数做 Dynamics 预览与批次构建；预览与提交共享同一
  计算路径（避免预览/提交不一致）。新增 shared 导出面/命名需接口冻结评审，
  不得把 web 私有实现复制成第二套。
- **后端**：不重复编辑几何；对提交的候选设计做严格 parse + 物化 + solver。
  它不重算“trim/fillet 的意图正确性”，但会拒绝非法/不可解设计（零写）；若
  未来需要服务端意图 op（工具参数由服务端重算），另立 ADR；首批不做。
- **内核**：只用于 shared 无法精确表达的曲线（Bezier/椭圆/样条/外部投影曲线
  的 offset/fillet 等）；未就绪时 fail-closed，不用采样近似。
- **求解器**：只验证/求解最终设计，不执行编辑几何；尺寸/约束映射不全会
  fail-closed。

### 2.3 E-03 op 组合与“就地 vs 新实体”

| 工具 | 拓扑/kind | 身份策略 | op 组合（提案） |
|---|---|---|---|
| Trim（line/arc 单段） | 保持 | entity ID 保留；被移动端点 vertex ID 保留；另一端不变 | `updateEntity`（新 geometry） |
| Trim（circle→arc） | kind 变化 | 原 circle 退役；center 尽量保留（attach+transfer）；新 arc ID | `deleteConstraint` → `createEntity`（arc，attach center）→ `transferVertexLineage`（如需）→ `deleteEntity`（circle） |
| Trim（中间段，一分为二） | 拓扑变化 | 原 entity 退役；两段新 ID；原 S/E 尽量保留（attach+transfer）；断口各自新顶点（不共享） | `deleteConstraint` → `createEntity`×2（attach S/E）→ `transferVertexLineage`（如需）→ `deleteEntity` |
| Trim（无交点整删） | 删除 | 原 entity 退役；shared 顶点归存活 owner（必要时 transfer） | `deleteConstraint`（受影响）→ `transferVertexLineage`（如需）→ `deleteEntity` |
| Extend（line/arc） | 保持 | entity ID 保留；移动端点 vertex ID 保留 | `updateEntity`；若端点共享 → 所有 owner 同批 `updateEntity` |
| Split（line/arc/circle） | 拓扑变化 | 原 entity 退役；两段新 ID；原端点尽量保留（attach+transfer）；分割点共享新顶点 | `deleteConstraint` → `createEntity`×2（attach 原端点 + 分割点 draftVertex）→ `transferVertexLineage`（如需）→ `deleteEntity` |
| Offset（line/arc/circle 链） | 新实体 | 源不变；新 entity/vertices 铸造 | `createEntity`×N + `createConstraint`（parallel/distance 或 concentric/radius + 链桥 coincident） |
| Fillet（line-line/line-arc） | 源几何修改 + 新 arc | 源 entity/vertex ID 保留；新 arc/vertices 铸造 | `updateEntity`×2 + `createEntity`（arc）+ `deleteConstraint`（角点）+ `createConstraint`×5（coincident×2/tangent×2/radius） |
| Chamfer（line-line） | 源几何修改 + 新 line/point | 源 entity/vertex ID 保留；新 line/角点铸造 | `updateEntity`×2 + `createEntity`（line，可选 construction 角点 point）+ `deleteConstraint`（角点）+ `createConstraint`×4（coincident×2/distance×2） |

> **不选**：为 Trim/Split 新增 `trimAt`/`splitAt` 意图 op。ADR-MAP-21 D-21.6
> 已规定结构变化走 delete+create；首批遵循该规则。若 live 证据证明 Onshape
> 在某场景保留原 entity/下游引用且必须 1:1，再评估通用 `reshapeEntity` op。

> **共享端点红线**：拓扑变化/整删若涉及 shared vertex，必须按上表 attach 既有
> 顶点并在删除前 transfer lineage（如旧 entity 是 root）；无法保持共享身份或
> 几何闭合 → 整批 fail-closed。不得用“新坐标接近”代替共享 vertex，也不得
> 静默打开原本闭合的 profile。

> **C13 依赖**：本方案依赖 SK-C13 additive `vertexAttachments` /
> `transferVertexLineage`（默认 off）与 C13 批次级共享移动规则；启用随
> C13/CCB，不得自造顶点转移/共享状态。

### 2.4 E-04/E-05 端点共享与身份

1. **端点移动 ≠ 身份改变**：Extend 与单段 Trim 移动端点时保留 vertex ID；约束/
   尺寸仍绑定该 ID，语义变成“到新端点位置”。这是有意的编辑语义，不是静默
   改指。
2. **共享端点**：若被移动端点是 shared vertex（多 owner），必须对**所有**
   co-owner 同批 `updateEntity`，并保证各 role 派生 nominal 在
   `geometricClosureTolerance` 内一致；否则后端拒绝/前端预检零写。复用
   C2-W05 drag 的 all-owner 规则。
3. **新边界/分割点**：新 vertex 由服务端铸造；不得复用旧 ID；不得用坐标接近
   代替共享身份。
4. **Split 分割点**：首选一个 shared `SketchVertexId`（第一段 create 产生
   draftVertex，第二段 `vertexAttachments` 指向它）；这样“动一段另一段跟随”
   由身份保证。备选是两条新顶点 + coincident 约束。Onshape Help 只说“重合/
   跟随”，未说约束管理器是否出现 coincident；**该选择待 live**，未采集前不
   宣称 1:1。
5. **原端点/共享端点**：拓扑变化路径中，**原端点优先保留 vertex ID**：
   新 entity 用 `vertexAttachments` attach 到既有顶点；若旧 entity 是该顶点的
   lineage root，先对新 co-owner `transferVertexLineage`，再 `deleteEntity`。
   共享端点必须保留；非共享端点也优先保留（同一机制）；仅当结构不允许/无法
   闭合时才退役，并让下游引用 fail-closed。即使 vertex ID 保留，绑定到原
   entity/vertex 的约束仍因 owner 退役而失效，必须显式删除/报告（首批不做
   `rebindConstraint`）；仅靠 coincident 而非共享身份连接的端点 → fail-closed
   或显式 merge。若无法保持顶点身份（transfer/role 不一致/几何不闭合）→
   整批 fail-closed，不得静默打开 profile。新 entity ID 仍会替换原 entity ID，
   下游对原 entity 的引用 fail-closed；若必须保留原 entity 身份，另立
   `reshapeEntity` op/ADR。

### 2.5 E-06 约束继承/移除

| 场景 | 规则 |
|---|---|
| Trim/Extend 拓扑保持 | 保留所有绑定到该 entity/顶点的约束/尺寸；solver 重解；over/failed → 零写；不自动删除“冲突”约束 |
| Trim 无交点整删 / 圆→弧 / 中间段 | 先显式 `deleteConstraint` 所有绑定**原 entity（entity-ref）或其任何 vertex** 的约束/尺寸；报告删除 ID；shared vertex 身份仍保证几何闭合，但约束绑定不自动保留；不静默重映射到新段 |
| Split | 同上；原 entity 及其 vertices 上的约束必须显式删除并报告；新段只带显式创建的 split 共享/coincident；不复制原约束 |
| Offset | 源约束/尺寸不动；新实体带新 parallel/distance 或 concentric/radius + 链桥 coincident；不建 v1 `offset` 约束 |
| Fillet | 仅删除连接两条源线/弧的旧角点 coincident；其余约束保留；新增 coincident×2/tangent×2/radius |
| Chamfer | 仅删除旧角点 coincident；新增 coincident×2 + 距离/角度表达；虚拟角点按 live |
| 任何工具 | 不得把约束静默复制到新段并声称等价；不得把失败约束降级/删除后假成功 |

> **与 v1 的差异**：v1 Trim/Split 首切片会删除所有引用目标 entity 的约束；
> 本 ADR 的 v2 暂按“拓扑保持保留、结构变化显式删除”设计。该差异需 live/W0
> 证据与 Owner 裁决，不得宣称与 v1 行为相同；未裁决前只按本 ADR 的规则实现。

> **约束保留的门**：拓扑变化后若要保留原约束，必须把 binding 的 `entityId/role`
> 重绑到新 owner（`rebindConstraint`）或保留原 entity ID（`reshapeEntity`）；
> 首批均未实现，因此统一显式删除并报告。仅靠 coincident 约束（非共享 vertex
> 身份）连接的端点，删除约束会开环 → 首批 fail-closed（或要求显式 merge），
> 不得静默开环。

> **驱动尺寸与移动端点（关键）**：拓扑保持 Trim/Extend 若保留直接约束移动
> 端点的 driving 尺寸/距离/重合，solver 可能把端点拉回原位置或判 over。
> 首批**不自动删除/不自动翻转 driving**：保留约束并提交求解，over/failed →
> 零写 + `constraintId` 诊断；是否改为 driven/删除必须由用户显式操作或由 live
> 裁决。这样避免静默丢失设计意图与假成功，但可能使部分带尺寸的修剪被拒绝；
> 该 UX 差异必须登记，不得宣称 1:1。

### 2.6 E-07 Offset 表达

- **不引入 v2 `offset` kind/relation**：v1 的 `offset` 约束是 4-ref 组，v2
  catalog 无该 kind；迁移也把 v1 offset 归 recreate-only。
- 首批用**快照几何 + 现有约束**：
  - line → 新 line + `parallel`（源/新）+ `minimumDistance`（源/新，若 solver
    支持 line-line 距离）；
  - arc/circle → 新 arc/circle + `concentric`（同心）+ `radius`（新半径 =
    源半径 ± d）；若要求“改源半径偏移跟随”，需要 relation/表达式能力，首批
    不承诺；
  - 链桥 → 新链段相邻端点 `coincident`（line-line；line-arc 端点是否可发
    coincident 需按 v2 vertex 身份实现，不再用 v1 弧端点非实体的旧限制）。
- **负距离/方向**：由工具参数决定几何侧；几何落库不含“方向”状态。
- **失败**：自交、退化半径、链断裂、非有限 → 零写；不在提交后改小距离。
- **参数化**：Onshape Offset 是否保持参数联动未在 Help 证明；本 ADR 不宣称
  参数化 relation，live 后再决定是否升级为 relation。

### 2.7 E-08 Fillet / Chamfer 表达

**Fillet（line-line/line-arc）**

- 更新两条源曲线几何（切点处收窄；端点 vertex ID 保留）；
- 新建 arc（切点间短弧，朝向角点侧）；
- 删除旧角点 coincident；新增：
  - `coincident`（arc.start ↔ lineA 端点）、`coincident`（arc.end ↔ lineB）；
  - `tangent`（arc ↔ lineA）、`tangent`（arc ↔ lineB）；
  - `radius` 尺寸（arc）。
- **虚拟尖点**：Onshape 显示小空心圆并可作参考；首批建议用 construction point
  或纯显示标记，是否持久化为 point 实体需 live/后续；不得把显示标记当几何。
- **多选同尺寸**：首批建议一个批次（所有角点同一半径），all-or-nothing；若
  Onshape 允许部分成功，另按 live 调整；不静默部分写。
- **过大**：预览红色；提交前拒绝（`radius-too-large` 本地稳定码），零写。

**Chamfer（line-line）**

- 更新两条源线几何（沿各自方向回缩 distance1/distance2）；
- 新建连接 line；可选 construction 虚拟角点 point；
- 删除旧角点 coincident；新增 coincident×2 + 距离/角度表达。
- **两距离/45°**：Onshape 默认 45°，两距离字段；首批支持相等距离（45°）与
  两距离（若 v2 维度映射支持）；角度是否用 `angle` 约束待 solver/live。
- **尺寸映射缺口**：当前 v2 `minimumDistance` 只接受 entity+entity，line 端点
  是 vertex；首批可用“显式 point 实体（虚拟角点/倒角端点）+ coincident”让距离
  绑定 point 实体，或等待维度子族扩展；未通过前 Chamfer 保持 gated。不得用
  假 dimension 或裸坐标冒充约束。
- **过大/不可生成**：预览红/黄；提交前拒绝（`distance-too-large`/
  `invalid-distance`），零写。

> Fillet/Chamfer 保留的 driving 尺寸若与切点/回缩端点冲突，同样由 solver
> 判定；over/failed → 零写并返回 `constraintId`，不静默删尺寸/翻转 driving。

### 2.8 E-09 solver-neutral 求值

- 每批：物化候选设计 → shared 严格 parse → `SolverNeutralSketchIR` → 事务外
  solve → 事务内写。工具不直接改 solver/params。
- 编辑产生的新几何/约束必须是 v2 parser 可表达的；不产生 solved 键、area/
  index、局部 int、`class:"reference"`、双形态 binding。
- solver over/failed → 零写 + 诊断；under → 写设计但 `outputEligible=false`；
  下游消费 `sketch/output-unavailable`；不自动加约束凑 solved。
- 尺寸/约束映射不支持（如 line-line minimumDistance）→ 工具在本地预检拒绝，
  不把批次发到后端；若后端拒绝，透出稳定码并零写。
- 不泄漏后端：工具/web 不出现 libslvs 常量/handle/隐藏 fixed 点；共享顶点/
  coincident 等只用 shared 语义。

### 2.9 E-10 预览/确认/撤销

| 工具 | 预览 | 确认/提交 | undo |
|---|---|---|---|
| Trim | 悬停高亮待删区间；拖扫时高亮多个 | 单击/松开提交一个批次；工具保持活动可继续 | 一次提交=一次 undo；拖扫=一个批次 |
| Extend | 橡皮筋延伸线/弧 | 第二击确认；一次批次 | 一次 undo |
| Split | 悬停分割点/预览两段 | 单击（圆第二点）提交；一次批次 | 一次 undo |
| Offset | 方向箭头+距离橡皮筋（v1 同款） | 面板输入精确距离确认；一次批次；可连续操作（Onshape 回车后继续，v1 退出；按 live 决定） | 一次确认=一次 undo |
| Fillet | 相切弧预览 + 半径值 | 半径确认；多选一个批次 | 一次 undo |
| Chamfer | 倒角线预览 + 两距离 | 距离确认；多选一个批次 | 一次 undo |

- 预览不得写 store/params/BIS、不得发 RPC、不得进入 undo 历史；失败清预览
  恢复设计显示。
- 工具不新增 undo 状态机；成功/失败由 `applyV2Edit` 与 store 刷新驱动。
- 多选/拖扫 all-or-nothing 是首批建议；若 live 证明 Onshape 部分成功，需
  Owner 裁决并记录差异，不先假设。

### 2.10 E-11 失败与零写

| 场景 | 行为 |
|---|---|
| 无交点 Trim | 整条删除（Onshape Help）；先删依赖约束；不是错误 |
| Trim 无变化/退化 | 本地拒绝，零写，提示 |
| Extend 无边界 | 止于释放点；不报错；不符合 Onshape 的曲线类型 unsupported |
| Split 同点/退化/点数不足 | 本地拒绝（`needs-second-point`/`no-change`/`unsupported`），零写 |
| Offset 零距离/退化半径/自交/链断 | 本地拒绝，零写 |
| Fillet 半径非法/过大/无角点 | 本地拒绝，零写；预览红/黄 |
| Chamfer 距离非法/过大/无角点 | 本地拒绝，零写 |
| 服务器/网络失败 | 零写；保留工具/输入可重试；不本地伪成功 |
| solver over/failed | 零写 + 诊断；不自动删约束/改尺寸凑解 |
| solver under | 设计可写，`outputEligible=false`；UI 显示欠约束 |
| 已进入 v2 面但设计/写目标失效 | 零写 + 稳定错误 + 退出；不回退 v1 |
| 旧客户端/未知 op | fail-closed |

### 2.11 E-12 切片

| 片 | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| B1 | Trim（line/arc 单段、整删）、Extend（line/arc）、Split（line/arc/circle） | 既有 op + line/arc/circle writable | 单元/真栈/undo/冷开/失败零写 |
| B2 | Trim 拖扫/中间段、Split 多段；共享端点规则 | B1 + 共享顶点规则 | 真栈多实体；all-or-nothing |
| B3a | Offset line/arc/circle + 链 | 维度/约束映射（parallel/minimumDistance/concentric/radius） | 真栈；负值/链断/自交 |
| B3b | Fillet line-line/line-arc | radius/tangent/coincident 映射 | 真栈；过大/多选 |
| B3c | Chamfer line-line | minimumDistance/angle 映射或 point 实体方案 | 真栈；两距离/45°/过大 |
| B4 | Bezier/椭圆/样条/投影外部曲线的编辑、虚拟尖点/操纵器/多选细节 | v2 writable + 内核/求解器能力 + live | 逐项证据；未过保持 gated |

### 2.12 E-13 与 C2/Delete/drag 的一致性

- **gate/pin**：与 C2-W05 相同的 active design/写目标 pin/帧校验；不在工具内
  直读 v1 数字 id。
- **选择**：只用 v2 稳定 `lbid_` entity/vertex；不按坐标/下标反推身份。
- **Delete 级联**：复用 C2-W05 规则：先 `deleteConstraint` 所有直接绑定被删
  entity/vertex 的约束/尺寸，再 `deleteEntity`；shared vertex lineage root 删除
  需显式 transfer，不隐式接任。
- **Drag/共享顶点**：端点移动若涉及 shared vertex，所有 co-owner 同批一致；
  否则零写（复用 C2-W05 预检）。
- **idMap**：新 entity/vertex/constraint 由服务端铸造并回传；工具不铸造
  `lbid_`，不持久化 `draftKey`。
- **显示先于写入**：创建的 arc/line/point 必须已有 v2 display/pick；不产生
  不可见写。
- **约束 role**：沿用 v2 constraint 工具的角色约定（point/curve/start/end/
  center/a/b/axis 等）；不引入 solver 未验证的自造 role。

---

## 3. 逐工具设计要点

### 3.1 Trim

- **输入**：点击处草图局部坐标 + 目标 entity；边界来自其它实体交点。
- **算法**（shared 纯函数）：line 参数区间、arc 扫角区间、circle 扫角；
  交点参数过滤端点；取点击所在区间；保留剩余段。
- **首批形态**：
  - line 单段保留 → `updateEntity`（同 kind，端点 ID 保留）；
  - arc 单段保留 → `updateEntity`（同 kind）；
  - circle → arc（kind 变化）→ delete+create；
  - line/arc 中间段 → 两段 delete+create（断口不共享顶点）；
  - 无交点 → 整删（先删约束）。
- **约束**：拓扑保持保留；其余删除受影响约束；不复制。
- **端点身份**：拓扑变化时原 S/E 优先 attach 到新段，并在删除原 entity 前
  transfer lineage（如原 entity 是 root）；共享端点必须保留；无法保持 → 零写，
  不静默开环。
- **Bezier**：v2 `bezier` 非 writable；B4 前 fail-closed（不把 v1 三次样条
  DTO 塞进 v2）。
- **多实体拖扫**：B2；一个批次；失败全回退。

### 3.2 Extend

- **输入**：第一步选线/弧，第二步边界或自由点。
- **算法**：line 射线与边界求交；arc 扫角延伸与边界求交；自由点投影到延伸
  射线/圆周；无边界用释放点。
- **op**：`updateEntity`；端点 vertex ID 保留；shared 端点 all-owner 同批。
- **约束**：保留；不自动加 coincident/point-on；若 Onshape live 证明自动加，
  另裁决（不先猜）。
- **失败**：circle/样条源、边界类型不支持、退化 → 零写。

### 3.3 Split

- **输入**：开放曲线 ≥1 点、闭合曲线 ≥2 点（Help）。
- **算法**：line/arc 参数分割；circle 两点分割成两 arc；Bezier de Casteljau
  精确（B4，需 v2 bezier writable）；fitSpline 分割精确性未证（B4/blocked）。
- **op**：原 entity 退役，两段新 entity；分割点共享顶点（或 coincident，待
  live）；原 S/E 优先 attach 到新段并 transfer lineage；共享端点必须保留；
  同批。
- **约束**：删除原约束；新段只带显式 split 约束；不复制。
- **失败**：同点、点数不足、退化、unsupported kind、共享端点无法保持 → 零写。

### 3.4 Offset

- **输入**：一条/多条曲线/链；方向；距离（可负）。
- **算法**：line 法向平移；arc/circle 半径 ±d；链按切向扩展（v1 tangentOnly
  语义）；自交/退化检测。
- **op**：新实体 + 新约束；源不动；不写 v1 `offset` kind。
- **约束**：parallel/minimumDistance（line）、concentric/radius（arc/circle）、
  链桥 coincident；尺寸表达受 §1.4 门限制。
- **首批**：单实体/链 line/arc/circle；Bezier/椭圆/样条 B4。
- **失败**：d≈0、退化半径、自交、链断、非有限 → 零写。

### 3.5 Fillet

- **输入**：角点/两条曲线；半径；多选。
- **算法**：line-line 角平分线；line-arc 切点/圆心；过大检测；short arc。
- **op**：更新两条源曲线 + 新 arc + 删除旧角点 coincident + 新约束/半径。
- **约束**：coincident×2/tangent×2/radius；旧角点仅删对应 coincident。
- **虚拟尖点**：construction point 或显示标记；待 live；不写假几何。
- **多选**：首批一个批次同半径；all-or-nothing。
- **失败**：无角点/退化/半径过大/类型不支持 → 零写。

### 3.6 Chamfer

- **输入**：顶点或两条边；距离1/距离2（默认 45° = 相等）；多选。
- **算法**：两线方向回缩；连接线；虚拟角点；过大/共线检测。
- **op**：更新两线 + 新 line（+可选 construction 虚拟角点；若走 point 实体
  距离方案，还需倒角端点 point 实体）+ 删除旧角点 coincident + 新约束/尺寸。
- **约束**：coincident×2 + 距离/角度；受 §1.4 维度映射门。
- **多选/两距离/45°**：首批简化为相等距离（45°）；两距离/多选在维度映射
  通过后开启；不宣称完整 1:1。
- **失败**：无角点/距离非法/过大/类型不支持 → 零写。

---

## 4. 几何算法归属与门

| 能力 | 归属 | 首批 | 未就绪时 |
|---|---|---|---|
| line/arc/circle 交点/区间/延伸 | shared 纯函数 | 是 | — |
| line/arc/circle 修剪/分割 | shared 纯函数 | 是 | — |
| line/arc/circle offset | shared 纯函数 | 是（几何）；尺寸映射另门 | 尺寸不支持则快照/拒收 |
| line-line/line-arc fillet | shared 纯函数 | 是 | — |
| line-line chamfer | shared 纯函数 | 是（几何）；尺寸映射另门 | 维度不支持则 gated |
| Bezier 修剪/分割 | shared de Casteljau | 否（v2 bezier 非 writable） | B4/blocked |
| fitSpline 修剪/分割 | 需精确表示/重拟合 | 否 | B4/blocked，不采样 |
| 椭圆/椭圆弧编辑 | 需 v2 writable/求解/显示 | 否 | B4/blocked |
| 投影/外部曲线 offset/fillet | 内核精确曲线能力 | 否 | 内核 ADR/许可门 |
| 尺寸/约束求解映射 | 后端 solver adapter | 按 §1.4 | `solver-port/unsupported-*` 零写 |

**不选**：用折线/采样近似 Bezier/椭圆/样条编辑；用裸坐标改几何后不建约束；
把 v1 `offset`/`distance` 约束原样写入 v2。

> **切片门槛**：Trim/Extend/Split 只依赖 shared 2D 数学 + 既有 op；Offset/
> Fillet/Chamfer 除 2D 数学外还依赖**内核/求解器能力门**（精确曲线 offset/
> fillet、radius/tangent/minimumDistance/angle 的 v2 映射）。未过门时对应
> 子形态保持 gated/fail-closed，不以客户端几何或假约束绕过。

---

## 5. 失败码与诊断（草案）

**现有可复用**：`sketch/base-stale`、`sketch/edit-batch-invalid`、
`sketch/entity-kind-unsupported`、`sketch/entity-in-use`、
`sketch/missing-binding`、`sketch/stale-binding`、`sketch/unsupported-binding`、
`sketch/solver-unavailable`、`sketch/output-unavailable`、
`sketch/not-authorized`、`sketch/lease-required`、
`solver-port/unsupported-entity`/`unsupported-constraint`（内部）。

**复用 C2-W05 已有码**（不重复定义）：
`web-sketch-v2-edit/design-not-active`、`write-target-changed`、
`unsupported-entity`、`unsupported-selection`、`missing-entity`、
`missing-vertex`、`vertex-not-owned`、`non-finite-target`、
`incomplete-shared-move`、`position-mismatch`、
`lineage-root-delete-requires-transfer`、`degenerate-target`。

**本 ADR 新增工具码（提案；不是已存在）**：

| 码 | 触发 |
|---|---|
| `web-sketch-v2-edit/no-intersection` | 需要交点但无交点（Trim 整删除外） |
| `web-sketch-v2-edit/trim-unsupported` | Trim 类型/周期/投影源/非四次 Bezier 不支持 |
| `web-sketch-v2-edit/extend-unsupported` | Extend 源/边界类型不支持 |
| `web-sketch-v2-edit/split-needs-second-point` | 闭合曲线 Split 第一点后等待第二点 |
| `web-sketch-v2-edit/split-no-change` | Split 同点/零长度 |
| `web-sketch-v2-edit/radius-too-large` | Fillet 半径超线段 |
| `web-sketch-v2-edit/distance-too-large` | Chamfer 距离超线段 |
| `web-sketch-v2-edit/offset-self-intersect` | Offset 自交/退化 |
| `web-sketch-v2-edit/unsupported-dimension` | 尺寸/约束映射不在 v2 solver 能力 |
| `web-sketch-v2-edit/coincident-endpoint-unsupported` | 拓扑变化端点仅靠 coincident 连接（非共享 vertex 身份），删除会开环 |

失败必须定位 `opIndex/opId/path`；失败分支不携带 revision/idMap；不得空
catch/静默 no-op。新增码需与 shared 稳定码表/文案同批评审；现有 C2-W05 码
保持逐字不变。

---

## 6. 测试 oracle 与证据门

| 门 | 内容 | 当前状态 |
|---|---|---|
| E0 契约/单元 | shared 纯函数正/负例；op 批次结构；约束角色/cardinality；旧 fixture；无 nearest/坐标反推 | 无实现 |
| E1 StandaloneDb | 每工具 create/edit/delete/solve/persist/undo/冷开；失败零写 | 无 |
| E2 真栈 e2e | 每工具至少一条；Trim/Extend/Split/Offset/Fillet/Chamfer 的几何 oracle、undo/redo、冷开、失败注入 | 无（不得 jsdom-only 宣称完成） |
| E3 Onshape live | `SK-E01..E06` UI/行为/失败/undo；未 accepted 不得 F；不可采集时 blocked-evidence | `not-collected` |
| E4 几何 oracle | 坐标/半径/角度/bbox/实体数/约束数；容差按既有 STATUS-DEFINITIONS；不用采样当金标 | 无 |
| E5 失败/事务 | 失败零写、一 undo、push/冷开、跨 scope、旧客户端 fail-closed | 无 |
| E6 性能 | 1k 实体/5k 约束/大链 offset/fillet 预览 p50/p95、取消、不阻塞事件循环；数值待 Owner | 待定 |

**关键真栈用例（提案）**：

- Trim：line 被两条线穿过，点击中间段 → 两段；undo 一次；冷开一致；
  circle 被一条线穿过 → 单 arc；无交点线 → 整删；
- Extend：line 到边界；无边界到释放点；arc 到边界；shared 端点 all-owner；
- Split：line 一点/两点；circle 两点；分割点共享身份；undo/冷开；
- Offset：line 链/arc/circle；负值；链断；自交失败零写；
- Fillet：line-line/line-arc；半径过大；undo/冷开；
- Chamfer：相等距离（45°）；过大；unsupported 维度映射时 gated；
- 所有工具：v2 面写目标切换/帧变化 → 零写；v1 路径回归不变。

---

## 7. 迁移、回滚与发布

- **v1 文档**：本 ADR 不迁移任何 v1 草图；v1 工具路径在未进入 v2 面时逐字
  不变；C4 迁移另管（当前 external/offset/mirror/slotWidth 等 recreate-only）。
- **v2 新写**：只在 v2 设计上；不把 v2 设计降级回 v1 DTO；旧客户端 fail-closed。
- **回滚**：关闭工具 v2 分支/flag；v2 设计只读；不回退为 v1 编辑；不删数据；
  不做 schema downgrade。
- **发布**：本 ADR 不发布；启用需 CCB/release owner + W0-A/真栈/oracle +
  能力账本/冻结矩阵更新。shared→backend→web 同批。

---

## 8. 备选方案

| 方案 | 结论 |
|---|---|
| 工具级 `trimAt`/`splitAt`/`filletAt` RPC op | 首批不选；D-21.6 已定结构变化 delete+create；意图 op 需新增 schema/CCB，留待 live 证明身份必须保留 |
| 复用 v1 数字 id/整表覆写 | **拒绝**：v2 行禁止 legacy 写；第二事实 |
| Trim 保留原 entity 但改变顶点结构 | 当前 `updateEntity` 不支持；首批用 delete+create；不静默改结构 |
| 在客户端直接改坐标、不建约束 | **拒绝**：失去参数化/求解；半吊子几何 |
| 用 v1 `offset`/`distance`/`mirror` 约束 | **拒绝**：v2 catalog 无；版本列车不允许 |
| 采样/折线近似 Bezier/椭圆/样条 | **拒绝**：假精度；下游不一致 |
| 本 ADR（既有 op + shared 纯函数 + solver 门 + 分批） | **提议** |

---

## 9. 开放问题

1. `SK-E01..E06` live：选择顺序、预览、错误文案、undo、约束继承/复制、
   多选行为、拖扫边界；未 accepted 不得 F。
2. Split 分割点：共享 vertex vs coincident；是否保留原 entity/下游引用；
   中间 Trim 的身份策略。
3. 驱动尺寸与移动端点的冲突：保留 driving → solver 重解/零写，还是显式
   转 driven/删除；Onshape live 行为未知；不得静默丢失设计意图。
4. Trim 圆→弧、中间段：delete+create 是否可接受，还是必须新增 `reshapeEntity`
   op 保留原 entity 身份；约束保留是否新增 `rebindConstraint`；coincident-only
   端点是否允许显式 merge；attach+transfer 后 `deleteEntity` 的后端语义需实现
   级验证（若拒绝则回退 reshapeEntity/单独切片）。
5. Offset 的参数化语义（Onshape 是否源变跟随）；line-line/arc 距离维度映射；
   是否引入 offset relation（本 ADR 建议不）。
6. Chamfer 的 45°/两距离/虚拟角点的 v2 表达；`minimumDistance`/`angle` solver
   扩展或 point 实体方案。
7. Fillet 虚拟尖点是否持久化；多选部分失败语义；样条/椭圆 fillet 的内核门。
8. Bezier/fitSpline/椭圆/椭圆弧的 v2 writable/显示/求解时间线。
9. 多选/拖扫 all-or-nothing 与 Onshape 的差异；性能/取消。
10. RPC/CCB/版本列车；工具本地码的正式编号；能力账本/冻结矩阵更新。
11. 与 C2.4 relation、C3 output/Region、C4 迁移的交叉影响。

### 9.1 批准条件（草案；未满足前保持 Draft）

1. `SK-E01..E06` 至少 `accepted` 或 Owner 批准的 `blocked-evidence`；没有
   accepted 不得标 `F`/1:1。
2. 身份/约束规则定案：拓扑保持 vs delete+create；Split 共享/coincident；
   Trim 中间段；Delete 级联/共享端点规则。
3. 尺寸/约束能力定案：Fillet radius/tangent/coincident；Chamfer 距离/角度；
   Offset 距离/半径差；不支持时 gated，不假约束。
4. 几何算法 shared 纯函数契约/测试；Bezier/椭圆/样条内核门另立 ADR。
5. 真栈 e2e + undo/redo/冷开/失败零写；不得 jsdom-only 宣称完成。
6. 与 C2-W05 Delete/drag、C2 创建工具、C2.3 约束/尺寸的 gate/identity/
   role/显示一致；不产生第二套状态。
7. 回滚演练：关闭 flag → v2 设计只读 → v1 不受影响 → 再开启不复活旧 base。

---

## 10. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称六工具已 v2 实现或 1:1；当前 v1 工具仍是产品写路径，且 v1 实现有
  已知边界（circle→arc、Bezier、多选、两距离/45° 等）。
- 不宣称 `SK-E01..E06` 已采集/已接受；六行 `not-collected`、accepted=0。
- 不宣称 Bezier/椭圆/样条/内核 offset/fillet 可用；未通过能力门时 fail-closed。
- 不宣称 solver-neutral IR/worker 已支持全部尺寸/约束；不支持时零写。
- 不宣称本 ADR 改变 Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
