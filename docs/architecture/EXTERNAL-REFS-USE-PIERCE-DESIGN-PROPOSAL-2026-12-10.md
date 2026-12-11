# 设计提案（Draft）— 外部几何引用（Use/Project/Copy）、Pierce 与 Intersection/Quadrant

- 标题：外部几何引用（Use/Project/Copy 草图实体）、Pierce 约束、Intersection/Quadrant
  新 kind 的 v2 设计提案：引用形态、持久身份（S1）、求解器中立能力、SolidKernel
  投影 API 需求与许可门、失败退化、迁移与分批切片
- 日期：2026-12-10
- 状态：**Draft / Pending Owner/ARB。不是批准、不是实现授权、不是证据、不是
  Onshape 1:1、不是实现完成；不改变 Gate/Stage/release；所有新能力默认 off。**
- 关联：
  - `AIRR-P1A-S4-EXTERNAL-2026-12-08.md`（Approved (conditional)，条件 C1–C6；
    不是实现授权）
  - `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R11：Intersection/Quadrant 新 kind；
    D-R12：G2/G3 能力门；D-R13：legacy snapshot 保留）
  - `ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md`（现有 Draft；
    本提案不重新定义其 schema，只补外部引用/求解器/内核接口裁决点）
  - `ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（Owner 2026-12-05
    批准）、`ADR-MAP-15`（实现/迁移）、`ADR-MAP-21`（v2 持久化，Owner-acting ARB
    2026-12-08）、`ADR-MAP-22`（输出/Region）
  - `docs/adr/0024-sketch-external-refs-model-topology.md`（v1 历史设计；不是 v2
    现行契约）
  - `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`（external/projected/pierce/use
    当前 recreate-only）
  - `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（C2.5 external/Use/Pierce）
  - `SKETCH-EXTERNAL-REFS-S0-PROBES.md`（公共脱敏 S0 探针结论）
  - `docs/research/onshape-help-analysis/sections/ps-sketch.md`（Help 语料；
    不是 live 验收）
- 影响仓：`luban-cad/packages/shared`（externalRefs/绑定/新 kind/catalog/IR/validator）、
  私有 `luban-backend/modeling-server`（仓外；外部解析 provider/求解映射/持久化）、
  `luban-cad/apps/web`（Use/Intersection/Pierce/Quadrant UI/显示/拾取）、
  `luban-cad/packages/viewer`（显示增强）。`editor`/`itwinjs-core`/`imodel-native`
  预期不改；若新增内核投影 API，另按 P0-08/P0-09 走独立 ADR/ctest/许可。
- 公共仓边界：本文件只使用公开、脱敏事实；不包含私有源码、私有绝对路径、native
  构建证据、密钥或客户数据。私有 backend 仅作类别级描述，不可由本文件独立验证。

> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 本提案不宣称 Use/Project/Copy/Pierce/Intersection/Quadrant 已实现、已启用、
> 已采集、已 accepted 或已 1:1。相关 W0-A 行仍 `not-collected`（见 §1.4）。

---

## 0. 摘要、决定索引与证据边界

### 0.1 摘要（非批准）

1. **v2 是唯一前进路线**：v1 的 `externalRefs`/`projected`/`pierce` 仍可作为历史
   数据只读；v2 新写必须走 `SketchDefinitionV2` + `applySketchEdit`。当前 v2
   编辑批次**明确拒绝** external binding 与 projected/imported 实体
   （`sketch/external-refs-readonly`），v2 显示也**拒绝**带 `externalRefId` 的
   实体；因此本提案首先是 **C2.5 readiness**，不是产品启用。
2. **外部引用是单一持久事实**：`externalRefs` 行是 source/sourceRevision/
   sourceConfig/resolutionState/entityToSource 的唯一权威；投影实体只是派生设计
   行（`origin:"projected"` + `externalRefId`），不得把投影几何写入第二事实源。
3. **Use/Project 是“有链接投影”**；**Copy 是“无链接复制”**，不是 externalRefs；
   **Derived（链接草图）**属于后续切片，不混入 Copy。Onshape Help 中没有独立的
   “Project 草图工具”；Help 的草图入口是 Use（含下拉 Intersection）与 Pierce，
   “Projected curve” 属 Feature Tools。本提案把 “Project” 定义为通用投影机制，
   不宣称存在同名 Onshape 草图工具。
4. **Pierce 需要“外部边 × 草图平面”精确交点**。v1 用隐藏 fixed 点 + coincident
   在求解请求内表达，**不落库**；v2 应保留这个语义（solver-neutral 只看到解析后的
   固定目标/等价的固定点对），但不得把 libslvs 常量、handle、workplane 或隐藏
   ID 语义泄漏到 shared/IR。
5. **Intersection 是“外部面/曲面 × 草图平面交线 + 自动约束”**：开放曲线端点用
   Pierce，闭合曲线用 Intersection 新 kind（D-R11）；投影曲线由 externalRef
   `derivation:"intersect"` 生成。投影输出必须能由 v2 实体 kind 精确表达，否则
   fail-closed；不得采样/折线化。
6. **Quadrant 是局部约束，不是外部引用**：点与椭圆主/次轴交点重合；必须持久化
   `quadrantIndex`，不得按当前位置就近吸附（避免拖过 45° 静默换象限）。
7. **内核门**：S0 已证明精确平面切片算法存在但未暴露为产品接口；既有面-面求交
   对柱/锥/环/拉伸面失败；轮廓接口未暴露且许可/语义未证。因此 Use/Pierce
   （line/arc、边/面环）可先用现有读面/TS 几何推进；Intersection 的曲面交线需要
   新内核包装 API（独立 ADR/ctest/许可）；SILHOUETTED 保持 blocked-design/kernel。
8. **迁移**：当前 C4 分类把 external/projected/pierce/use 一律归 `recreate-only`；
   本提案只定义“变成可迁移”的前提（v2 external binding/readiness + 证据），
   不改变当前分类、不做自动转换、不新增 v1 DTO 能力。

### 0.2 建议决定索引（本提案内部草案；不是 Owner 决策）

| 编号 | 主题 | 本提案建议 |
|---|---|---|
| A-01 | 术语与范围 | Use/Project=链接投影；Copy=无链接复制；Derived=链接草图后续；Pierce/Intersection/Quadrant 按 §1.3 定义 |
| A-02 | 单一事实源 | `externalRefs` 行唯一承载 pin/config/state；投影实体只带 `externalRefId` |
| A-03 | externalRefs 形态 | 沿用 v2 `SketchExternalRefV2`（persistentRef/querySpec、sourceRevision、sourceConfig、resolutionState、entityToSource）；不回退到 v1 `SketchExternalReferenceDto` 形态 |
| A-04 | Copy | 新建实体/顶点/约束（服务端铸造新 ID），不建 externalRef、不链接源；跨草图/Part Studio 显式复制 |
| A-05 | Derived/链接草图 | 后续切片；使用 sketch/region 持久引用 + pinned revision；不在本提案首批 |
| A-06 | v2 外部编辑 op | additive `createExternalRef`/`deleteExternalRef`/`updateExternalRefSource`；`createEntity` 允许 projected + externalRefDraftKey；约束 external binding 的 pin 归属按 §2.4 路线 A/B 二选一（本提案倾向 A：只引用 externalRef 行） |
| A-07 | Pierce | 已有 `pierce` kind；绑定 point/vertex + external 边；边×平面精确交点；line/arc 首批；spline/ellipse/coplanar/tangent/多重交点 fail-closed |
| A-08 | Intersection | externalRef `derivation:"intersect"` + 投影实体 + 开放 Pierce/闭合 Intersection 约束；输出 kind 受 v2 能力门限制 |
| A-09 | Quadrant | 新 kind `quadrant`；绑定 ellipse + point/vertex；持久化 0/1/2/3；自动生成用 constructor provenance |
| A-10 | 求解器中立 | provider 先解析外部目标，再构造 IR；IR 只含 resolved 目标/固定参考；不泄漏后端常量/handle/隐藏 ID |
| A-11 | 内核 API | 精确 section/project/silhouette 接口需求；无采样；新接口独立 ADR/ctest/许可；当前 blocked 状态保持 |
| A-12 | 失败退化 | 缺源/歧义/stale/type change/unsupported → 显式失败；不 nearest/bbox 重绑；不降级为 coincident；零写 |
| A-13 | 迁移 | 当前 recreate-only；v1 只读；不做自动转换；旧客户端 fail-closed |
| A-14 | 切片/证据 | A0 readiness → A1 Copy → A2 Use/Project → A3 Pierce → A4 Intersection → A5 silhouette/ellipse → A6 Quadrant/Derived；每片真栈/oracle |

### 0.3 不替 Owner/ARB 决定的事

- Intersection/Quadrant 的最终 binding role、`quadrantIndex` 编码、自动生成/删除/
  冲突语义（现有 ADR Draft 仍未决）。
- external binding 是“引用 externalRef 行”还是“直接携带 PersistentRefV2 + 在
  约束上复制 pin”；两条路线都需 CCB，不能双事实。
- 投影输出是否允许非圆椭圆/椭圆弧进入首批；若允许，需要 v2 实体 writable/
  显示/拾取/求解能力同步。
- 是否把 SILHOUETTED 的精确轮廓接口纳入许可；未纳入则保持 blocked。
- Copy/Derived 的跨文档/版本语义、是否保留约束/尺寸/构造性。
- 所有 W0-A live 语义；未 accepted 不得标 `F`。

---

## 1. 背景与当前事实

### 1.1 Onshape 行为（Help 语料；不是 live 验收）

> 证据来源：`docs/research/onshape-help-analysis/sections/ps-sketch.md` 与
> `docs/research/onshape-help-analysis/02-CAPABILITY-GAP.md`。Help 语料是
> **二手规范**；具体字段/默认/失败文案/undo
> 仍由 W0-A live 采集决定。

| 主题 | Help 语料记录 | 本提案的处理 |
|---|---|---|
| Use | `u`；同一 Part Studio 的零件/草图边、边集、轮廓边（silhouette）；悬停有投影预览；silhouette 无预选、须悬停面；可点面选全部轮廓边；used 边随底层几何更新；对“几何类型改变（圆变线等）”不友好；不约束轮廓边端点；不区分轮廓边分段；不对整面自动抽边/缝合；只使用可追踪轮廓边；支持圆柱/圆锥/圆环/球/拉伸曲面/单轮廓边曲面；投影后自交的轮廓边不可用 | Use=链接投影；本提案先做真实边/平面面环，silhouette 另立内核/许可门；不把“更新”实现为 head 跟随 |
| Intersection | 从 Use 图标下拉进入；草图平面须与目标面/曲面相交；选择面/曲面生成交线；随几何更新；开放曲线端点用 Pierce，闭合曲线用 Intersection 约束固定 | externalRef `derivation:"intersect"` + 投影实体 + 自动约束；输出 kind 受能力门 |
| Pierce | `Shift+g`；草图点/曲线 + 草图外穿过草图平面的边；约束到“平面与外部曲线的交点”；关键是边必须穿过平面 | 该 kind 已在 catalog（16 行）中；v2 缺 external binding/求解映射 |
| Quadrant | 自动生成、不在工具栏；点重合到椭圆与主/次轴交点；由推断、拖到或放到椭圆点产生；Constraint manager 可见 | 新 kind `quadrant`；持久 `quadrantIndex`；自动生成 provenance |
| Copy | Feature list 右键 Copy sketch；打开的草图右键 `Paste into sketch`，或在目标草图右键 `Paste into sketch`；跨 Part Studio 用 `Paste sketch entities`；粘贴后可拖动定位（移动端） | Copy=无链接复制；新 ID；不建 externalRef |
| Derived | Derived 草图放在源草图平面；源草图修改会反映到派生草图；不要求当前 Part Studio 已有草图 | Derived=链接草图；后续切片；不混同 Copy |
| 自动约束 | Use（跨草图实体约束）、Intersection（开放 Pierce/闭合 Intersection）与 Quadrant 是自动生成约束；可显示/筛选/删除 | 自动生成约束必须持久化 provenance，不隐藏 |

**证据状态（2026-12-10）**：`SK-E10`（Use/Project）、`SK-K11`（Pierce）、
`SK-K17`（Intersection）、`SK-G10`（External refs/projection）均
`not-collected` / `not-started`；`SK-K16` 是 Auto inference，**不是 Quadrant**；
Quadrant 在 `phase1-parity-matrix.json` 中**没有独立行**。全局 `accepted=0`。
本提案不把 Help 语料当 live 1:1 证据，也不把任何行标 `F`。

### 1.2 当前代码/产品事实（只读核对）

| 层 | 当前事实 | 对外部引用能力的含义 |
|---|---|---|
| shared v2 externalRefs | `SketchExternalRefV2` 已有 `id/derivation/source/sourceRevision/sourceConfig/resolutionState/entityToSource`；`derivation` 仅 `project/intersect/use/import`；`source` 为 `PersistentRefV2` 或 `QuerySpecV2`；`resolutionState` 仅 `resolved/stale/ambiguous/unsupported` | 形态可承载 Use/Project/Intersection；Pierce 的“无投影实体”需要额外约定 |
| shared 实体/资格 | 投影/导入实体必须带 `externalRefId`；`origin:"projected"`；未解析 external 的 projected 实体 profile 不合格 | 投影实体是派生设计行，不是第二几何事实 |
| shared v2 编辑批次 | `SketchEditBindingRefV2` 仅 `entity/vertex/origin/draftEntity/draftVertex`；后端对 external binding 返回 `sketch/external-refs-readonly`；projected/imported 实体被拒 | 当前 v2 **无法创建** Use/Pierce/Intersection；需要 A-06 |
| shared v2 显示/拾取 | v2 display 对 `externalRefId` 返回 `web-sketch-v2-display/unsupported-entity`；v2 pick 只覆盖 design nominal 曲线/顶点 | 外部引用即使写入也不可见/不可选；C2.5 必须同步显示/拾取 |
| 约束 catalog | `MANUAL_CONSTRAINT_KINDS` 16 行（含 `pierce`）；无 `intersection`/`quadrant`；`validateSketchConstraintCatalog` 硬编码 16 | 新 kind 需 catalog 16→18 并去硬编码（现有 Draft ADR） |
| v2 solver worker | 显式把 `pierce`/`curvature`/`flow` 判为 `solver-port/unsupported-constraint`；实体仅 point/line/circle/arc/fitSpline（fitSpline 默认 off）+ conic 派生；无 ellipse/ellipticalArc/bezier 实体 | Pierce/Intersection/Quadrant 在 v2 求解器侧目前 **fail-closed**；不能宣称已支持 |
| v1 外部引用 | v1 `SketchExternalReferenceDto` 有 `kind: project/projectEndpoint/pierce/intersect/silhouette`、`source: sketchEntity/bodyEdge/bodyFace`、`entityIds/localEntityId`；v1 PIERCE 用 `point` + hidden `fixed` + `coincident` 求解展开；line/arc 精确；0/多/相切/共面失败 | v1 是历史实现；v2 不能复用其数字 ID/块布局，但可复用语义与探针结论 |
| v1 Use | bodyEdge（line/arc）与 bodyFace（后端支持 outer/all loops；当前 UI 覆盖层只构造 outer）可用；非平行圆/弧拒收；silhouette/intersect 在 op 边界 `projection-unsupported`；无部分成功 | v2 Use/Project 首批可覆盖边/平面面环；silhouette/曲面交线另走内核门 |
| v1 PIERCE | `localEntityId` 必须是持久 point 实体；边必须穿平面；相切/共面/多重交点/弧扫掠外 fail-closed；失败时省略旧交点坐标 | v2 应保留同样的失败封闭；不得把失败坐标当解 |
| S0 探针（公共摘要） | 精确面×平面切片算法存在但未暴露；既有面-面求交对柱/锥/环/拉伸面失败；轮廓接口未暴露且许可/语义未证；edge×plane 用 TS 几何 line/arc 精确 | Intersection 曲面交线 blocked-kernel；SILHOUETTED blocked-design；Use/Pierce line/arc 可先行 |
| C4 迁移 | external/projected/pierce/use 当前一律 `recreate-only`；v1 `pierce` 是外部引用派生，不是 v2 `pierce` 约束 | 本提案不改变分类；readiness 完成后另立迁移 runbook |

**复用结论（先只读核对）**：复用 v1 external refs 的 derivation/state/失败语义、
S0 探针结论、`PersistentRefV2`、v1 edge/face 投影读面与 PIERCE line/arc 的
精确交点语义；不复用 v1 `SketchExternalReferenceDto`/数字 id/`entityIds` 块/
`localEntityId`/`externalRefId` 绑定形态，也不把 v1 hidden fixed 点语义写进
shared。Intersection 曲面交线与 silhouette 需要新内核包装 API，不能复用既有
面-面求交当精确切片。

### 1.3 术语与本提案边界

- **Use**：把同文档模型边/面环投影到当前草图；带链接，源更新后重解析。
- **Project**：本提案中的通用“投影语义”（externalRef `derivation:"project"`）；
  Onshape Help 未记录独立 “Project 草图工具”，因此不宣称同名工具 1:1。
- **Copy**：Onshape `Copy sketch`/`Paste into sketch`/`Paste sketch entities`；
  无链接快照；可跨草图/Part Studio；不是 externalRef。
- **Derived**：链接源草图的派生；源修改传播；后续切片，不在首批。
- **Pierce**：草图点/顶点与外部边穿过草图平面的精确交点重合；v2 手工
  约束 kind `pierce`。
- **Intersection**：外部面/曲面与草图平面的交线投影为草图实体；开放端点用
  Pierce、闭合曲线用 Intersection 约束；v2 新 kind `intersection`。
- **Quadrant**：草图点与椭圆主/次轴交点的自动约束；v2 新 kind `quadrant`。
- **Out**：linked document/version/config、DXF/DWG/Image 导入、3D 曲线特征、
  SILHOUETTED 近似、跨文档 Copy 的完整语义均不在本提案首批。

### 1.4 W0-A 证据门（必须保持诚实）

| 行 | 内容 | 当前状态 | 本提案允许的说法 |
|---|---|---|---|
| `SK-E10` | Use/Project | not-collected | 只能引用 Help 语料，不得称 1:1 |
| `SK-K11` | Pierce | not-collected | 只能称 v1 line/arc 实现事实 |
| `SK-K17` | Intersection | not-collected | 只能称 gated/blocked-kernel |
| `SK-G10` | External refs/projection | not-collected | 只能称 partial/fail-closed |
| `SK-K16` | Auto inference | not-collected（非 accepted） | 不得当 Quadrant 证据 |
| Quadrant | 矩阵无独立行 | 缺失 | 需新增行或 blocked-evidence |

**没有 accepted 不得标 `F`；本提案批准不等于证据通过。**

---

## 2. 领域模型与 v2 schema 提案

### 2.1 `externalRefs` 是唯一持久来源（沿用 v2）

```ts
// 现有 shared v2 形态（不重新定义；仅列相关字段）
interface SketchExternalRefV2 {
  id: SketchExternalRefId;
  derivation: "project" | "intersect" | "use" | "import";
  source: PersistentRefV2 | QuerySpecV2;   // 完全 pin 的 v2 引用
  sourceRevision: number | { kind: "pinned"; changesetId?: string; changesetIndex?: number; namedVersionId?: string };
  sourceConfig: ConfigContext;             // 必填，不允许隐式 head
  resolutionState: "resolved" | "stale" | "ambiguous" | "unsupported";
  entityToSource: Array<{ entityId; sourceRef }>;
}
```

规则：

1. **单一事实**：一个被投影实体只能通过 `externalRefId` 指向一行 externalRef；
   实体的 `origin:"projected"` 与 `externalRefId` 必须一致；禁止再写 v1
   `projected` 标记或数字块布局作为事实。
2. **pin**：`sourceRevision` 必须精确 pin；禁止 head/latest fallback；source
   配置变化必须换 `sourceConfig` 或进入 `stale`。
3. **状态**：`resolutionState` 是设计事实的一部分（读面权威）；解析失败不得
   删行、不得改 kind、不得保留旧投影几何作为当前解。
4. **entityToSource**：每个投影实体一条；`sourceRef` 是该实体具体来源（面环
   的某条边、某条边、某个 sketch entity）；行级 `source` 是选择/查询来源。
5. **profile 资格**：projected 实体只有在 externalRef `resolved` 时才可能入
   profile；未解析/unsupported 一律 `profileEligible=false`（现有 parser 规则）。
6. **无第二几何**：解析后的投影曲线/交线/交点是派生 cache/read result，不写
   `SketchDefinitionV2`；solved/area/index 也不得写入。

### 2.2 Use / Project 引用形态

| 字段/场景 | 建议 |
|---|---|
| 源 | `PersistentRefV2`：`edge`/`face`/`plane`/`surface`（按 live 语义）；`QuerySpecV2` 仅用于选择集/查询来源，解析由服务层负责 |
| derivation | `use`（Use 边/轮廓边/面环）或 `project`（通用投影；不宣称 Onshape 同名工具） |
| 投影实体 | `origin:"projected"` + `externalRefId`；`entityToSource` 逐实体记录具体 edge/sketchEntity 源 |
| 构造性 | 源构造性必须传到实体 `class:"construction"`；不得丢失 |
| 支持 kinds（首批） | `line`/`circle`/`arc`/`point`；非平行圆/弧→椭圆：先 fail-closed，除非 v2 ellipse 写/显示/求解同批就绪 |
| 失败 | 源缺失/类型变化/自交/不可追踪/非平面面/非精确 → `stale`/`unsupported` + 诊断；不部分成功 |
| 更新 | 源 revision 变化 → 重解析；失败时读面失败、下游 `sketch/output-unavailable`；不返回旧曲线 |
| 删除 | 删除 externalRef 前必须先显式删除投影实体与依赖约束，或行级删除按 live 语义级联；不得留孤儿 |

### 2.3 Copy（无链接复制）

Copy 不是 externalRef。建议：

- **同一草图内粘贴**：新实体/顶点/约束由服务端命名服务铸造新 ID；内部约束
  只在所有目标都被复制时重映射，否则显式丢弃并报告；不得保留旧 ID 指向。
- **跨草图/Part Studio 粘贴**：投影/派生实体不自动复制为链接投影；若源是
  projected/imported，Copy 结果是普通快照实体（新 ID），不建 externalRef；
  需要链接请用 Use/Derived（后续）。
- **不支持 kinds**：image/text/DXF 等按 v2 writable/display 能力门；未就绪
  fail-closed，不静默丢弃。
- **事务**：一次粘贴 = 一个 `applySketchEdit` 批次 = 一次 undo；失败零写。
- **证据**：Onshape Copy 的约束/尺寸/构造性复制规则需 live；本提案只定
  “无链接 + 新 ID + 不复制 external 链接”的底线。

### 2.4 Pierce 约束形态

现有 shared catalog 已有 `pierce`（min/max 2）。建议 v2 形态：

```ts
// 提案（非冻结）
{
  kind: "pierce";
  bindings: [
    { ref: { kind: "vertex", entityId, vertexId, role }, role: "point" }
      | { ref: { kind: "entity", entityId }, role: "curve" },
    { ref: { kind: "externalRef", externalRefId }, role: "pierceTarget" }
      // 或 { kind:"external", ref: PersistentRefV2 }（当前 ADR-MAP-05 形状）
  ];
}
```

裁决点：

- **pin/config 归属**：当前 v2 约束 bindings 没有 `sourceRevision/sourceConfig`。
  路线 A（推荐）：新增 v2 binding `externalRef`（`externalRefId`）并只引用
  externalRefs 行；路线 B：保留 `PersistentRefV2` binding，并在约束或 binding
  上增加 pin/config 字段。两条路线都必须保持“单一 pin”，不能既在行上又在约束
  上复制。
- **Pierce 是否需要 externalRef 行**：建议需要。行可以是 `derivation:"project"`
  且 `entityToSource: []`（无投影实体）或新增受控 derivation；不得把“无实体”
  当作无 pin。若 Owner 选择不建行，则约束必须自带 pin 并有唯一性约束。
- **目标类型**：首批只允许 point/vertex 本地绑定；Onshape 也说“草图点/曲线”，
  曲线级 Pierce（点到曲线所在的外部交点）需要 live 后再扩，不先猜。
- **边类型**：line/arc 精确；spline 的 TS 求根简单根可精确，但 `point-on-spline`
  与 v2 solver 映射未就绪 → 首批 fail-closed；ellipse 边同理。
- **失败**：边不穿平面、共面、相切、多交点、弧扫掠外、源缺失、source type
  change → `stale`/`unsupported` 或现有 `sketch/external-reference-unresolved`；
  零写；不得降级为 coincident，不得保留旧交点坐标。
- **失败时坐标**：读面必须省略本地点坐标（v1 已有此语义）；不允许“用旧交点
  冒充当前解”。

### 2.5 Intersection 派生 + 约束

- **投影曲线**：externalRef `derivation:"intersect"`，`entityToSource` 映射
  每条交线实体到具体 face/surface ref；实体 `origin:"projected"`。
- **闭合/开放**：
  - 开放曲线端点 → `pierce`（§2.4）；
  - 闭合曲线 → `intersection` 新 kind（现有 Draft ADR Q-01/Q-05/Q-06）。
- **输出 kinds**：内核精确输出 line/circle/arc/ellipse/ellipticalArc；首批只
  允许 v2 writable/display/solver 能承载的 kind。若内核返回非圆椭圆/椭圆弧而
  v2 尚未支持，则整条 Intersection fail-closed（不得只取部分曲线）。
- **更新**：源面/体变化 → 重解析；失败 → 读面失败/下游不可消费；不保留旧
  曲线。方向翻转/歧义 → `ambiguous`/`unsupported`，不静默重选。
- **约束绑定**：`intersection` 绑定闭合曲线实体 + externalRef；role 以 live
  证据/现有 Draft ADR 为准（`sketchCurve`/`intersectionTarget` 未冻结）。
- **与 Use 的区别**：Use 投影边/面环；Intersection 投影面×平面交线。两者都
  走 externalRefs，但 derivation/source/解析器不同。

### 2.6 Quadrant（新约束 kind）

- 与外部引用无关：`kind:"quadrant"`，绑定 ellipse entity + point/vertex；
  `quadrantIndex ∈ {0,1,2,3}` **必须持久化**（现有 Draft ADR 已提出）。
- 自动生成：`origin:"constructor"`、`inference.rule:"quadrant"`；提交时写行，
  不只存在 UI 状态；可删除/可冲突，按 live 诊断。
- 求解映射：点到椭圆参数 0/π/2/3π/2 的轴点；按持久化 index 选分支；不得按
  当前位置就近吸附。
- 依赖：v2 首先需要 ellipse 实体 writable/display/pick/solver 能力；当前
  v2 worker 不支持 ellipse，因此 Quadrant 首批保持 gated，直到能力门通过。
- 失败：非 ellipse、无点、退化、index 非法、重复/冲突 → 现有码
  `sketch/unsupported-binding`/`sketch/missing-binding`/`sketch/invalid-value`；
  零写。

### 2.7 v2 外部编辑 op 与 schema 变更清单

当前 `applySketchEdit` 无法创建 externalRef，也无法创建 projected 实体或
external binding。建议 additive（需 CCB）：

| 变更 | 形态（提案） | 说明 |
|---|---|---|
| `createExternalRef` | `{ opId, draftKey, derivation, source, sourceRevision, sourceConfig }` | 服务端分配 `SketchExternalRefId`；初态由解析结果决定，不允许客户端伪造 `resolved` |
| `deleteExternalRef` | `{ opId, externalRefId }` | 若仍有实体/约束引用则拒绝（`sketch/entity-in-use` 语义），先显式删依赖 |
| `updateExternalRefSource` | `{ opId, externalRefId, source, sourceRevision, sourceConfig }` | 只允许同 derivation/同 source kind 的受控重选；旧行/旧 revision 不得复活 |
| `createEntity` 扩展 | `origin:"projected"` + `externalRefDraftKey` + `externalSourceRef?` | 只允许引用同批更早的 `createExternalRef`；服务端填 `externalRefId`/`entityToSource` |
| binding 扩展 | `externalRef`（`externalRefId`）或带 pin 的 `external` | 见 §2.4 路线 A/B；二选一，不能双事实 |
| 读面 | `getSketchDesign` 保持纯设计；新增只读外部解析结果（投影曲线/状态/诊断）或独立方法 | 派生数据不得写入 design；RPC 方法/版本列车需 ADR/CCB |
| 显示/拾取 | v2 display/pick 必须支持 `externalRefId` 实体与外部引用状态 | 否则“能写不可见”，违反 C2 退出条件 |

> **不新增 `paramsVersion:3`**：上述均为 v2 additive；旧 v2 parser 遇到未知
> op/key 必须 fail-closed。v1 DTO 不新增这些 op/kind。

### 2.8 ID / 持久化 / 规范化

- externalRef/entity/vertex/constraint ID 由命名服务在写事务内分配；客户端只
  使用 `draftKey`，不得铸造 `lbid_`。
- `entityToSource` 按 entityId 排序/唯一；sourceRevision/sourceConfig 必须
  canonical；未知键拒绝。
- 投影实体不复制源几何到设计（几何参数是派生投影结果，允许作为 nominal
  设计行存在；但必须与 externalRef 绑定，读面以重解析为准）。
- Copy 新 ID；不保留源 ID；跨草图/文档不得伪装同一身份。
- 删除 externalRef 的行/实体/约束必须 tombstone，永不复用；下游引用
  fail-closed。

---

## 3. 求解器中立能力需求

### 3.1 原则

1. **解析在 solver 之外**：external 面/边/曲线 × 平面/投影由服务层 provider
   解析为精确几何；solver 只消费解析后的目标。solver 不读 BRep、不解析
   PersistentRef、不访问内核。
2. **不泄漏后端**：shared/IR 不出现 libslvs 常量、handle、workplane、隐藏
   fixed 点 ID 或后端专用状态；过渡后端可以把 resolved 目标展开为内部固定点/
   方程，但该展开不得越过 backend 边界。
3. **确定性**：同一 designHash + sourceRevision + solver version/seed → 同一
   输入/输出；外部解析结果必须可重现；失败即失败，不缓存假解。
4. **G 级**：Pierce/Intersection/Quadrant 不携带 continuity（G1/G2/G3）；请求
   continuity → `sketch/continuity-kind-mismatch`（既有校验）。

### 3.2 各 kind 的求解能力需求

| kind | 求解输入（解析后） | solver-neutral 需求 | 失败语义 |
|---|---|---|---|
| `pierce` | 本地 point/vertex + 外部边×平面精确交点 `{x,y}` | 已有 kind；需 resolved 目标字段或等价固定点对；不得让 worker 重新解析边 | 无交点/共面/相切/多交点/弧外/源缺失 → 零写诊断 |
| `intersection`（闭合曲线） | 闭合投影曲线（固定参考） + 外部行 pin | 新 kind；solver 视投影曲线为固定参考，约束局部实体/顶点到该曲线；曲线本身不产生 DOF | 非闭合/不可表达 kind/源缺失 → 零写 |
| `quadrant` | ellipse entity + point/vertex + quadrantIndex | 新 kind；solver 需椭圆轴点方程与持久分支；ellipse 实体求解能力是前置 | 非 ellipse/退化/index 非法 → 零写 |
| Use 自动约束 | 投影实体/边（固定参考） | IR 需表达“外部固定参考几何”（见 §3.3），不得把投影实体当自由变量 | 未解析/unsupported → 不入 IR，上游失败 |
| Intersection 开放端点 | 同 Pierce | 同 `pierce` | 同 Pierce |

### 3.3 IR 建议（additive；非冻结）

- `SolverNeutralSketchConstraint`：
  - `pierce`：保留 kind，新增 resolved 目标（如 `resolved?: { point: SketchPoint2 }`）
    或由服务层物化为固定点 + coincident 后再进 IR；两种都必须 deterministic、
    可归因，失败不得归因到隐藏 ID。
  - `intersection`/`quadrant`：加入 `ManualConstraintKind` 联合/catalog；IR
    新增 `quadrantIndex?: 0|1|2|3` 或受控字段；不得把 index 塞进 role 字符串
    猜。
- **固定参考几何**：新增 IR 区段（如 `externalGeometry: [{ ref, kind, params, vertices? }]`）
  表达 resolved 投影曲线/交点；solver 适配器可将它展开为内部固定点/固定曲线，
  但 shared IR 只描述“外部固定参考”，不描述 libslvs 机制。
- **隐藏 ID**：若过渡后端用隐藏 fixed 点/约束，ID 仅存在于 worker/backend
  请求内，必须从可见 ID 之上分配、求解后过滤；不得进入 designHash、失败列表
  或读面。
- **unresolved 不入 IR**：外部引用未解析时，设计读面已失败；不得构造“无外部
  约束”的 IR 冒充可解。
- **under/over/failed**：沿用 ADR-MAP-21：failed/over 零写；under 写设计但
  `outputEligible=false`；solver 不可用 `sketch/solver-unavailable`。

### 3.4 绳墨/过渡后端

- 目标：绳墨可直接消费 resolved 目标/固定参考；不要求 libslvs 的扩展语义。
- 过渡：允许在 backend 内把 resolved 目标展开为现有 solver 可表达的固定点/
  coincident（v1 PIERCE 已验证可行性）；但该展开必须是 backend 适配细节，
  不得成为 shared 语义，也不得让 UI/设计依赖隐藏 ID。
- 能力门：G1 先；G2/G3 不因本提案启用；solver conformance/CCB 后才可标能力。
- 不宣称绳墨已实现/可替换；不宣称 libslvs GPL 边界变化。

---

## 4. SolidKernel 投影 API 需求与许可/内核门

### 4.1 需求（提案；不是现有 API）

| 编号 | API 需求 | 输出/精确性 | 首批用途 |
|---|---|---|---|
| K-01 | body/face/surface × plane 精确切片 | 精确 line/circle/arc/ellipse/ellipticalArc + 变换；不采样 | Intersection |
| K-02 | edge → sketch plane 精确投影 | line/circle/arc；非平行圆/弧→椭圆（是否允许另定）；样条边 fail-closed | Use/Project |
| K-03 | face loops → sketch plane 精确投影 | 逐边环；外环/孔环；非平面/非精确整面拒收 | Use/Project 面环 |
| K-04 | silhouette/outline（按草图法向视向） | 精确轮廓线/弧；不得折线化；支持面类型受限 | Use silhouette（blocked 直到许可/语义） |
| K-05 | edge × plane 精确交点 | line/arc 解析；spline 简单根精确；相切/共面/多重根 fail-closed | Pierce |
| K-06 | 变换合成 | 内核返回线体可能带自身变换；包装层合成到世界/草图局部，禁止重复变换 | 全部投影 |
| K-07 | 身份映射 | 输出必须可映射到 `PersistentRefV2`（edge/face/plane/surface）；不得把 kernel handle 写入草图 | 全部 |
| K-08 | 确定性与诊断 | 稳定失败码/空结果/退化/多解；不得“折线近似转绿” | 全部 |

### 4.2 许可与内核门

- **现有事实（公共 S0 摘要）**：精确面×平面切片算法存在但未暴露为产品接口；
  既有面-面求交对柱/锥/环/拉伸面失败；轮廓接口未暴露、许可/语义未证。
- **P0-08/P0-09**：任何新 native API 必须独立 ADR + ctest + 下游回归 +
  provenance + 许可结论；不得手改生成产物/多份 native 并行。
- **ACIS 边界**：只允许 Modeler + Polyhedra；3D InterOp/STEP/IGES/healing 未
  授权，不得因投影/交线需求接线。
- **TrueForm**：第二后端只经 `SolidKernel.h`/契约；M1/TF4 前不得写入/切换；
  本提案不把任何实现绑定到 TrueForm。
- **公共仓**：不写私有头文件/路径/构建符号；只写 API 需求与门。
- **当前状态**：Intersection 曲面交线保持 **blocked-kernel**；SILHOUETTED
  保持 **blocked-design/kernel**；Use 边/平面面环与 Pierce line/arc 可先行走
  现有读面 + TS 几何，不因本提案自动解除。

---

## 5. 失败退化与 fail-closed

| 场景 | 行为 | 结果/码（优先复用） |
|---|---|---|
| 源缺失/删除 | 读面 failed；不返回旧曲线/旧交点；下游不可消费 | `sketch/external-reference-unresolved`、`sketch/stale-binding` |
| sourceRevision 变化 | 重解析；失败即 failed；不 head 跟随 | `stale`/`sketch/stale-binding` |
| 多个候选/歧义 | 不 nearest/bbox 重选；要求用户重选 | `ambiguous`/`sketch/ambiguous-binding` |
| 源 type change（圆→线等） | fail-closed；不把旧投影改 kind | `sketch/unsupported-binding`/`sketch/external-reference-unresolved` |
| 边不穿平面/共面/相切/多交点 | Pierce/Intersection 失败；零写 | `sketch/external-reference-unresolved`、`sketch/unsupported-binding` |
| 投影自交/不可追踪 silhouette | 不使用；整条失败 | 外部阶段 `sketch/unsupported-binding`；profile 阶段才用 `sketch/profile-self-intersect` |
| 内核不可用/unsupported kind | fail-closed；不部分成功 | `sketch/unsupported-binding`/`solver-port/unsupported-*`（类别级） |
| solver failed/over | 设计零写；诊断 | 既有 solve 码 |
| solver under | 设计可写，`outputEligible=false`；下游 `sketch/output-unavailable` | 既有 |
| 预览 | 零写、零 RPC/零持久 | — |
| 旧客户端/旧 parser | 未知 external/kind/op fail-closed；不降级 | `sketch/unknown-constraint-kind`/`sketch/invalid-envelope` |

**禁止**：nearest/bbox 重绑；把失败约束改成 coincident；用 head 当 pin；返回
旧投影/旧交点；部分成功；采样/折线化；假 `resolved`。

---

## 6. 数据、事务、迁移与回滚

### 6.1 事实源与事务

- externalRefs/投影实体/约束是设计事实；解析曲线/交点/Region 是派生。
- 一次创建/更新/删除/重选 = 一个 `applySketchEdit` 批次 = 一个 EditTxn/
  undo 组；失败零写；preview 零写。
- 外部解析必须在事务外（或只读快照）完成；事务内只做严格 parse/身份分配/
  一致性写；不得在事务内调用内核/worker。
- 审计：source/sourceRevision/refId/actor 入审计；日志不含私有路径/BRep 细节。

### 6.2 迁移（当前分类不变）

- **当前**：`C4-V1-TO-V2-MIGRATION-INVENTORY` 把 external/projected/pierce/use
  归 `recreate-only`；v1 草图只读，用户在 v2 重建。本提案不改变该分类。
- **v1 双读**：v1 外部引用/projection 状态只读；不得从旧 solved 坐标推断 v2
  投影；不得把 v1 `pierce` 外部引用自动改成 v2 `pierce` 约束。
- **v2 新写**：只有新 parser + 新 op 才可写 externalRefs/projected/新 kind；
  旧 v2 parser 遇到未知 op/key/kind fail-closed。
- **readiness 后**：需单独迁移 runbook（可映射/需重选/recreate-only）与证据；
  本提案不授权自动转换。
- **回滚**：关闭 external/new-kind 写入口；已有 v2 行只读；不降级/不删除；
  旧客户端 fail-closed。

---

## 7. 分批切片与测试 oracle

### 7.1 切片

| 片 | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| A0 | shared 外部编辑 op/binding/catalog 去硬编码 + v2 显示/拾取 readiness + provider seam | 本提案/CCB | 契约测试/round-trip/旧 fixture；无产品启用 |
| A1 | Copy（同草图/跨草图，无链接、新 ID） | A0 | 单测/真栈粘贴/undo/冷开 |
| A2 | Use/Project 边/平面面环（line/circle/arc） | A0 + 现有读面 | 真栈投影/求解/更新/失败/冷开 |
| A3 | Pierce line/arc（resolved 目标 + 求解） | A0 + S0 结论 | 真栈交点点/DOF/更新/失败/冷开 |
| A4 | Intersection line/circle/arc（内核 K-01 包装） | K-01 ADR/ctest/许可 | 真栈面/曲面交线、开放/闭合、失败 |
| A5 | silhouette/椭圆/椭圆弧输出 | K-04/K-01 + v2 writable/display/solver | 只能 blocked-evidence 或完整门 |
| A6 | Quadrant + Intersection 约束（ellipse solver 门） | ellipse 实体能力 + solver conformance | 真栈自动生成/分支/冲突/删除 |
| A7 | Derived/链接草图 | sketch/region 持久引用 + pin | 后续；不在首批 |

### 7.2 测试 oracle

| 级别 | 内容 |
|---|---|
| E0 契约/单元 | externalRefs round-trip、derivation/state、sourceRevision/config、entityToSource、旧 fixture、catalog 18、binding 语义、Copy ID 重映射、无 nearest 回退 |
| E1 StandaloneDb | Use 边/面环、Copy、Pierce、Intersection、Quadrant 的创建/更新/删除/重选/失败；零写；undo/冷开 |
| E2 真栈 e2e | 投影/求解/输出/Region/undo/redo/冷开；源变化/源删除/type change/歧义；必须真栈，不得 jsdom-only |
| E3 Onshape live | `SK-E10/K11/K17/G10` + Quadrant（新增行/blocked-evidence）；未 accepted 不得 F |
| E4 几何 oracle | 投影曲线/交线/交点/闭合/Region 的精确坐标/形状；容差按既有 STATUS-DEFINITIONS；不得用采样结果当金标 |
| E5 失败/事务 | 失败零写、一 undo、push/冷开、跨 scope、旧客户端 fail-closed |
| E6 性能 | 5k 约束/1k 投影实体/更新 p50/p95、取消、不阻塞事件循环；数值待 Owner |

### 7.3 与 C2 其他工具的一致性

- 同一 `Sketch.*` 工具身份/选择权威/预览/undo；不新增第二套外部选择器。
- Use/Intersection/Pierce 的 UI 入口以 live 为准；未采集前不新增假入口
  （v1 的 Intersection 保持 gated）。
- 约束 glyph/Constraint manager External/In context/蓝色背景按现有显示门；
  未实现前不画假 glyph。
- 外部引用未解析/unsupported 时，消费特征返回 `sketch/output-unavailable`；
  不 legacy fallback。

---

## 8. 备选方案

| 方案 | 结论 |
|---|---|
| 把投影几何写进 design 作为普通实体，不建 externalRefs | **拒绝**：失去链接/更新/pin，变成第二事实 |
| 只在求解时解析外部边，设计不持久 pin | **拒绝**：冷开/undo/诊断不可重放，非确定 |
| Pierce 降级为 coincident 到旧交点 | **拒绝**：源变化即错，静默改指 |
| Intersection 用采样/折线 | **拒绝**：假精度，下游 Region/特征不一致 |
| Quadrant 按位置就近吸附 | **拒绝**：拖过 45° 静默换象限 |
| Copy 保留源 ID/链接 | **拒绝**：跨草图身份冲突；Copy 应无链接 |
| 外部 binding 在约束上复制 pin 且行也有 pin | **拒绝为默认**：双事实；除非单一校验/唯一性证明 |
| 本提案（externalRefs 单一来源 + resolved 目标 + 新 kind + 内核门） | **提议** |

---

## 9. 开放问题

1. `SK-E10/K11/K17/G10` live 语义（选择顺序/字段/默认/失败/undo/更新/重选）；
   Quadrant 矩阵行新增或 blocked-evidence。
2. external binding 路线 A（externalRefId）vs B（PersistentRefV2 + pin 字段）；
   Pierce 是否强制建 externalRef 行；重复/冲突/删除语义。
3. Intersection 输出是否允许 ellipse/ellipticalArc；v2 实体 writable/display/
   solver/Region 的同批能力门。
4. Quadrant 的 ellipse 求解能力、index 持久化格式、自动生成/抑制/删除/
   accept-as-driven。
5. Use 的 silhouette/面环约束语义：是否自动加 coincident/tangent；端点是否
   约束；轮廓边分段/自交/类型变化。
6. Copy 复制哪些约束/尺寸/构造性/文本/图片；跨文档/版本；失败部分报告。
7. Derived 的 pin（sketchRevision vs changeset vs designHash）、循环/跨 scope。
8. Kernel K-01/K-04 的许可、ctest、provenance、面类型支持清单；SILHOUETTED
   语义。
9. 5k/1k 性能与取消；外部解析缓存键；RPC/CCB/版本列车。
10. 迁移 readiness 的判定与 runbook；当前 recreate-only 何时可升级。

### 9.1 批准条件（草案；未满足前保持 Draft）

1. W0-A 相关行至少 `accepted` 或 Owner 批准的 `blocked-evidence`；没有 accepted
   不得标 `F`/1:1。
2. externalRefs/binding/pin 路线定案（A-06），并完成 CCB/版本列车；旧客户端
   fail-closed 有 fixture。
3. catalog 16→18、validator 去硬编码、per-kind 语义校验（不能只靠 min/max）、
   IR 扩展与 conformance 同批评审。
4. Kernel K-01/K-04 的独立 ADR/许可/ctest；未批准前 Intersection/silhouette
   保持 blocked。
5. 失败零写/不重绑/不降级/不返回旧投影有真栈测试；迁移仍 recreate-only。
6. 显示/拾取/Constraint manager/蓝色背景/外部状态与写入同批就绪。
7. 回滚演练：关闭写入口→v2 行只读→旧客户端 fail-closed→再开启不复活旧 base。

---

## 10. 不宣称

- 不宣称本提案已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称 Use/Project/Copy/Pierce/Intersection/Quadrant 完成或 1:1；当前
  v1 Intersection gated、Pierce line/arc only、external refs partial、
  v2 external binding 只读/空。
- 不宣称 `SK-E10/K11/K17/G10` 已采集/已接受；四行 `not-collected`；
  `SK-K16` 不是 Quadrant；Quadrant 无矩阵行；accepted=0。
- 不宣称 kernel/TrueForm/绳墨/求解器扩展已批准或可用；许可项保持 blocked。
- 不宣称本提案改变 Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
- 不宣称 Copy/Derived 与 Onshape 完全一致；字段/默认/约束复制仍需 live。
