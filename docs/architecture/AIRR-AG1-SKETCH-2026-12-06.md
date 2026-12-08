# AIRR — AG1 草图域与求解器中立契约（Owner approved 2026-12-06）

> 状态：**Owner approved 2026-12-06**（签字人 chenjinxian；scope 为本 AIRR §1/§9
> 范围；非附条件批准，见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-05）。
> 实现授权在 scope 内有效，但仍受实现级 schema/迁移评审（B0 设计 **PENDING OWNER**）、
> X-05/X-11 处置、私有仓评审、S-4/AT-12 配额与 paired release 等实施门约束；
> ADR-MAP-15 §0.4 文档修订已于 2026-12-06 完成（见文首修订记录）。
> **不等于独立 ARB/Security/Legal 意见；不等于格式冻结；不等于实现完成；
> 不等于 release；不改变 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动。**
> 待决/阻塞项保留，转**实施待解项**，不因批准关闭。
> 日期：2026-12-06
> Owner：chenjinxian（owner-acting；非独立 ARB/Security/Legal）
> 关联 Issue/需求：MAP v2.1 AG1/WP-02、WP-02A–02E、WP-03、WP-05；
> `AG1-EXECUTION-PLAN-2026-12-06.md` W3/W7；ADR-MAP-05（草图域/求解器中立）、
> ADR-MAP-03（身份）、ADR-MAP-04（参数/单位/公差）、ADR-MAP-02（GS 与 Slvs 边界）、
> ADR-MAP-01（四平面与 EDE 角色）。
> 预计影响仓：`luban-cad/packages/{shared,viewer,editor}`、`luban-cad/apps/web`；
> 私有 `luban-backend`/modeling-server（类别级）；Hub 无 schema 变更。
> 是否需要 ADR：**需要实现级 ADR：ADR-MAP-15**（Owner 2026-12-06 批准，作为
> ADR-MAP-05 实现级附录；其 §3–§10 为实现规则）。ADR-MAP-05/03/04/02/01 覆盖
> 契约方向；ADR-MAP-15 已覆盖草图 v2 schema/params 与旧数据迁移方向。超出
> ADR-MAP-15 范围的新 schema/native/求解器接口/数据迁移仍必须另立 ADR。
> **实施前文档门（2026-12-06 B0-SKETCH 已完成本修订）**：本 AIRR 已按
> ADR-MAP-15 §0.4 修订（删除“不需要新增 ADR”、引用 ADR-MAP-15、重写迁移规则、
> A8/A10 标注 `blocked on X-05`、补 image/conflict/under/Tolerance/reference 负例
> 与证据边界）。该修订是**实施前文档条件**，不改变 Owner 2026-12-06 的批准记录与
> scope。**实现级 schema/迁移设计**见
> `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（**DRAFT/PENDING OWNER**）；
> 其 Owner 批准是实施门，AIRR/ADR-MAP-15 的批准**不等同于**该 schema/迁移设计、
> native 或许可已批准。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。
> **B0-SKETCH 修订（2026-12-06）**：本 AIRR 已按 ADR-MAP-15 §0.4 完成实施前文档
> 修订（详见 §9 修订记录）；Owner 2026-12-06 批准记录与 scope 保持不变。本修订
> 不构成实现、S-11 关闭、Gate 或 release 证据。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

- 当前草图只有 **5 类实体 / 19 类约束**（`SketchEntityDto`/`SketchConstraintDto`，
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`），实体/约束用
  per-sketch 局部整数，前端 `max(id)+1` 分配；求解坐标写回 `Sketch.params`，
  没有 `SketchSolveResult`/`SketchOutput`/`sketchRevision`。
- 子元素绑定（弧端点、切点侧、偏移侧）在求解时按 nearest-point 选择而非创建时
  持久，存在与 W4 同族的静默改指风险（ADR-MAP-05 §1.2/§2.1）。
- 过约束一律拒绝，没有 accept-as-driven、逐约束诊断和真实 `conflictRank`；
  当前 `SketchSolveStateDto.status="ok"` 可以与 `dof>0` 并存（见
  `luban-cad/apps/web/src/modules/part-studio/test/sketch-entity-picker.test.ts`
  等 fixture），会掩盖欠定。
- 拖动是**客户端整表预览**：`internal/sketch-drag.ts` 在拖拽期间零 RPC，释放后
  一次 `updateSketch` 整体覆写；没有后端增量求解、warm start、cancel/deadline。
- 自动推断只有 `sketch-auto-weld.ts` 的客户端端点 coincident 扫描，没有
  origin/groupId/sourceOpId provenance，不能保证每版不重猜。
- 业务目标：把草图从“5 实体 retrofit”升级为可实现的 13 实体草图域 + 求解器中立
  IR + 可消费的求解结果 + 专业交互，作为区域提取、特征求值和未来绳墨替换的地基。

### 1.2 可观察验收标准（实现后必须逐项有证据）

| # | 验收 |
|---|---|
| A1 | 13 类实体逐类 schema 正/负例；`point/line/circle/arc/ellipse/ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/polyline` 的几何、参数域、闭合规则与 `profileEligible` 往返一致。 |
| A2 | 端点/圆心/角点/正多边形顶点/Bezier 控制点/拟合样条插值点均有稳定 `SketchVertexId`；`void` 构造函数（rectangle/polygon/polyline 等）也分配。 |
| A3 | `normal / construction / annotation` 分类与 profile 资格分离；construction 不入 region；text 按 kind 可 `profileEligible=true`；投影/导入普通几何逐条判定，不 blanket 排除。**负例**：image 默认 `profileEligible=false`（`sketch/profile-image-not-eligible`），不得用位图边界/占位/近似轮廓冒充 profile；禁止持久 `class:"reference"`（来源只用 `origin`+`externalRefs`）；投影/导入未解析即拒收。 |
| A4 | 手工约束全表 16 行（coincident/concentric/curvature/equal/fix/flow/horizontal/midpoint/normal/parallel/perpendicular/pierce/symmetric/tangent/vertical/dimension）+ 尺寸子族（水平/竖直/最小距/角度/直径/半径/弧长/样条点距/草图到平面/中心线）+ continuity G1/G2/G3 逐行 round-trip；工具派生复合（offset/mirror/slotWidth 等）单独分层，不混入手工表。 |
| A5 | `SketchSolveResult` 显式 `solved/underConstrained/overConstrained/failed`、DOF、residual、iterations、solverId/version、length/angle tolerance、seed、diagnostics、failed/redundant、真实排序的 `conflictRank`、`solvedHash`、`validity`；无有效结果不得被下游消费，`ok:true` 不得掩盖 under/over/failed。**负例**：不新增 `conflict` status（冲突只能是 `overConstrained` + diagnostics + `conflictRank`，`ok:false`；出现 `status:"conflict"` 契约拒绝）；v2 design params 出现 solved/solve 键必须零写拒绝。 |
| A6 | `SketchOutput` 按 `sketchRevision` 暴露 entities/vertices/curves/regions；下游绑定 revision，不读可变 `Sketch.params` 的 solved 坐标；region 语义错误时不得用稳定 ID 指向错误 profile。**负例**：under-constrained 默认 `validity.outputEligible=false`，特征/BOM/导出/装配/AI 消费必须返回 `sketch/solve-not-consumable`；image 不进入 region；禁止 area/index/centroid/nearest 回退。 |
| A7 | 约束绑定创建时持久 endpoint/side/role；编辑、拖动、求解、序列化、冷开、undo、copy/mirror/import 全程 0 silent retarget；删除/悬空绑定 fail-closed，不重绑最近点。 |
| A8 | 拖动求解会话：warm start、initialParams + dragged-set、欠定锚定/最小运动/反翻转、cancel/deadline、松开一次 undo、帧内 p95 实测；拖拽期间零持久写。**blocked on X-05 resolution**：X-05 关闭（可逆 op 或正式 HITL+审计）前不得记 PASS/完成。 |
| A9 | accept-as-driven 显式改变 driving 状态；failed/redundant 可逐条定位；`conflictRank` 是真实确定性排序，不是未排序 diagnostics 的副产品；DOF 与求解状态一致。 |
| A10 | 推断约束（H/V/midpoint/parallel/coincident/tangent、quadrant、Use/Intersection）带 `origin:"constructor"` + groupId/sourceOpId 持久；每版不重猜；抑制键可关。**blocked on X-05 resolution**：X-05 关闭前不得记 PASS/完成。 |
| A11 | 旧 5 实体/19 约束文档 dual-read；只有唯一映射才迁移；旧 nearest-point 绑定一次性重放且仅接受恰好一个候选，否则 `legacy-unresolved` + 重选；未知高版本 fail-closed。 |
| A12 | 同一 design/config/solver 版本/seed 可复现；建模 `Tolerance` 不作为数值求解输入；Slvs 专有物不越过 backend 边界；GPL 边界与专用 worker 不变。**负例**：弧长/单线距离（退化）携带 Tolerance → `sketch/tolerance-not-applicable`；量纲不符 → `sketch/tolerance-semantics-mismatch`；同一绑定不得同时持久 `SketchBindingRef` 与等价 `PersistentRef`（单一 canonical 转换）。 |

### 1.3 规范/参考证据

- **SK v0.6**：`ONSHAPE-SK-LAYER-SPEC.md` 15 个 `sk*` 函数（13 实体 +
  `skConstraint` + `skSolve`）§A.1–A.13、§B.1–B.2；它是 authoring 语义参考，
  不是后端 API。
- **Part Studio v1.1**：`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §3.4（line/circle/
  arc/spline）、§3.5（约束全表 §3.5.2）、§3.6–§3.7（草图工具/构造/Use/Intersection/
  Text/Image/Wrap）。
- **ADR-MAP-05** §2.1（域模型）、§2.2（约束 catalog）、§2.3（IR）、§2.4
  （SketchSolveResult/SketchOutput）、§2.5（拖动/诊断/推断）、§2.6（region/profile）、
  §5（迁移）、§6（验收）。
- **ADR-MAP-03** §2.2（SketchVertexId/SketchConstraintId/RegionId）、§2.4（解析
  四态/fail-closed）、§2.5（RegionId + signature）。
- **ADR-MAP-04** §2.5/§2.6（Tolerance 与 solver/kernel 容差分离、cache key）。
- **当前代码事实**：`LubanFeatureRpcInterface.ts`（`SketchEntityDto`/`SketchConstraintDto`/
  `SketchSolveStateDto`/`SketchExternalReferenceDto`）、`SketchCreateTool.ts`
  （`maxId+1`、`updateSketch` 整体覆写）、`useSketchSystem.ts`、`internal/sketch-drag.ts`、
  `sketch-auto-weld.ts`；私有 MS 求解器仅在公开契约/ADR 中做类别级引用。
- **实现级 schema/迁移设计**：`AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
  （**DRAFT/PENDING OWNER**，2026-12-06）；其批准是实施门，不等于已冻结。
- **needs-review**：`docs/parity/part-studio-interface-needs-review.json` NR-008
  （skConstraint 绑定）、NR-009（ConstraintType 全集）、NR-010（skImage 返回值）；
  裁决前不得冻结对应字段。

### 1.4 非目标（明确不做）

- 不做 3D 装配 mate solver；不用草图求解器做装配约束（ADR-MAP-05 §3、ADR-MAP-12）。
- 不在本 AIRR 内写实现代码、不启动 live 栈、不改 shared/backend/editor/viewer 产品代码。
- 不宣称 13 实体/约束全表/拖动/诊断/推断已实现；不宣称绳墨可用或任意几何 parity。
- 不替换求解器后端（AG5 才做可替换后端）；不改变 libslvs 仅 SaaS 的姿态。
- 不做完整 122 接口/UI 像素对齐；不做多用户/协同。
- 不改变 Gate、Stage 1、G0/G1/G2 状态。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | BIS/EC 存储、事务/undo、标准工具基类、`core-geometry`、元素依赖通知 | `BriefcaseTxns`/`saveChanges`；`PrimitiveTool`/`ElementSetTool`；`@itwin/core-geometry` 曲线/变换原语；`ElementDrivesElement` 仅元素依赖回调 | `itwinjs-core/core/backend/src/Relationship.ts`、`core/frontend/src/BriefcaseTxns.ts`、`core/frontend/src/tools/{PrimitiveTool,ElementSetTool}.ts`、`core/geometry/src` | **复用**存储/事务/几何/工具生命周期；EDE 仅为可选 storage/notification adapter（ADR-MAP-01 §2.1），**没有**草图约束/求解能力，不当作草图执行器 |
| luban-cad/packages/editor | 3D 曲线元素创建工具（`CreateLineString/CreateArc/CreateCircle/CreateEllipse/CreateRectangle/CreateBCurve`）；`LocateSubEntityTool`；`EditTools.startCommand`/`basicManipulationIpc` | `frontend/src/SketchTools.ts`、`frontend/src/ElementGeometryTool.ts`、`common/src/EditorBuiltInIpc.ts` | 复用 `core-geometry` 构造、标准工具生命周期与拾取；**不注册** vendored `SketchTools`（X-02 已关闭）；它们不是 2D 约束草图域 |
| luban-cad/packages/viewer | 草图曲线/尺寸/约束 glyph 装饰件；连接与工具注册 | `src/viewport/decorations/sketch-curves-decoration.ts`、`sketch-dimensions-decoration.ts`、`sketch-constraint-glyphs-decoration.ts` | **复用**显示投影；装饰件只做显示，不参与拾取/持久化 |
| luban-cad/packages/shared | `SketchEntityDto`（5 类）、`SketchConstraintDto`（19 kind）、`SketchSolveStateDto`、`SketchExternalReferenceDto`、`SketchDto`；`LubanFeatureRpcInterface` 1.87.0 | `src/rpc/LubanFeatureRpcInterface.ts` | **扩展 + 迁移**；新增 `SketchDefinition`/`SketchVertex`/`SketchConstraint`/`SketchSolveResult`/`SketchOutput`；不建并行 DTO |
| luban-cad/apps/web | `Sketch.*` 工具族、`useSketchSystem`、`sketch-drag`、`sketch-auto-weld`、尺寸/约束 UI；真栈 e2e | `src/modules/part-studio/tools/sketch/`、`hooks/useSketchSystem.ts`、`internal/sketch-drag.ts`、`e2e/sketch-*.spec.ts` | **复用**工具/描画/拾取/预览骨架；替换客户端整表拖拽为求解会话；补 stable ID/provenance |
| 私有 backend `modeling-server` | solver-neutral `SolverTypes`；worker-backed `SolverClient` + `LubanSolvedCache`；legacy 同步 libslvs；无通用 in-flight cancel | 私有仓源码（公开仓只做类别级引用；不写路径/密钥/native 证据） | **扩展** solver-neutral IR/专用 worker；legacy 路径迁移为只读/退役；GPL 边界不变 |
| 私有 `webhook-agent` | 无草图/求解职责 | — | **不适用** |
| `imodel-native` | 2D 约束求解不在 native kernel；region/投影由 MS 侧几何路径消费 | — | **不适用**；本 AIRR 不新增 native 改动 |
| `imodelhub-services` | params/JSON 为 opaque；无草图域 schema | Hub REST/DB 现有契约 | **不适用**；Hub 不改 schema |
| 官方 clients/BisSchemas | BIS/EC 规则、`core-geometry` 原语 | `itwinjs-core` 源码/link | **复用** BIS/EC；没有草图域 schema 可直接复用 |
| DanQing/参考项目 | SolveSpace/Onshape 行为参考 | Onshape Help/SK/Part Studio 规格 | **只读行为参考**；GPL/研究代码不复制、不链接、不分发 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策（复用/扩展/fork/新建） | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 13 实体域 schema | SK v0.6 语义、Part Studio §3.4–3.7、`@itwin/core-geometry` 曲线原语 | 规格语义完整；iTwin 无草图域 schema | **新建 shared 契约**（ADR-MAP-05 §2.1），几何求值复用 core-geometry | 现有 5 实体 DTO 不够；不建第二套几何库 | MIT（iTwin/editor） |
| 实体/顶点/约束/Region 身份 | ADR-MAP-03 命名服务、现有 per-sketch int 映射 | 命名服务契约已批准、实现未开始 | **复用命名服务契约 + 扩展**；禁止新造第二套 ID | 局部 int/area 下标不能作持久身份；`SketchVertexId` 是 13 实体和绑定持久化的前提 | MIT/项目自有 |
| 约束 catalog 与求解器中立 IR | 现有 19 kind、SK `skConstraint`、ADR-MAP-05 §2.2/§2.3 | 19 kind ≠ Onshape 全表；无 role/cardinality/origin | **扩展**：保留语义相同 kind，新增 normal/curvature/flow/pierce 等；工具派生复合单独分层 | 不照搬 `sk*` API；不让 libslvs handle/常量越过 backend 边界 | MIT/项目自有 |
| 求解执行与确定性 | 私有 worker `SolverClient` + solved-cache；legacy libslvs | 增量/拖动/诊断未覆盖；legacy 并存 | **扩展** worker/solver-neutral；legacy 迁移/退役 | 不新建第三套求解器；绳墨未来可替换 | libslvs **GPL-3.0-only，仅 SaaS 专用 worker**（X-08） |
| 拖动增量求解 | `internal/sketch-drag.ts` 的屏幕→局部换算/预览；现有 `PrimitiveTool` 生命周期 | 客户端整表预览；无后端增量 | **替换执行通道、复用交互骨架** | 现有拖拽零 RPC，无法满足帧内求解；不新建第二套 undo | MIT/项目自有 |
| DOF/约束诊断 | `SketchSolveStateDto`（status/dof/failedConstraintIds/conflictingRank/redundant） | 字段存在；`ok` 可掩盖欠定、rank 非真实排序、redundant 未被 UI 消费 | **扩展**为 `SketchSolveResult` + accept-as-driven | 不新建第二套诊断/状态机 | MIT/项目自有 |
| 自动推断 | `sketch-auto-weld.ts` 的客户端 coincident 扫描 | 仅端点、无 provenance、每版重算 | **扩展/持久化**：推断约束带 origin/group/sourceOpId | 不把前端推断当求解事实；不建第二套推断引擎 | MIT/项目自有 |
| Region/profile 提取 | 现有确定性 extractor + `SketchRegionDto`；`profile-area-select.ts`/`imprint-region.ts` 是测试/oracle 工具 | 语义缺 construction/reference/annotation、开闭/自交/嵌套/text/image；region 是面积排序下标 | **复用 extractor + 新建 RegionId/signature 契约**（ADR-MAP-03/05） | `profile-area-select.ts` **不得**作产品 query resolver，只能测试/oracle；禁止面积/质心回退 | MIT/项目自有 |
| 外部引用/投影 | `SketchExternalReferenceDto`（sketchEntity/bodyEdge/bodyFace、project/pierce）、`SketchProjectedMarker` | 数字 `entityIds`/局部 id；无 `resolutionState`/`sourceRevision` | **扩展并迁移**到 ADR-MAP-06 的 `QuerySpec/PersistentRef` + `entityToSource` | 复用 bodyEdge/bodyFace/pierce 精确通道；不新建第二套投影 | MIT/项目自有 |
| 草图工具族/拾取 | app `Sketch.*`、`PrimitiveTool`、`AccuSnap`、`sketch-pick.ts` | 产品工具族已唯一（X-02） | **复用**；不注册 editor vendored `SketchTools` | 禁止第二套草图工具族/选择权威（X-03/P1-01） | MIT |
| 存储/事务/undo | BIS/`params`、`BriefcaseTxns`/`saveChanges`、FeatureOp | 现有事实源；草图整体覆写非 invertible（X-05） | **复用**；以可逆 op/操作组补足 undo 边界 | 不建第二套草图数据库/几何流；不把 solved 坐标当设计事实 | MIT/项目自有 |
| 测试/证据 | 现有 unit/e2e、`scripts/map-harness/corpus/sketch/domain.json`（77 skeleton cases） | 参考 fixture/runner 已存在并通过（合成参考模型） | **复用并扩展**；不得把 skeleton/runner 当产品证据 | 不新建第二套测试框架 | MIT/项目自有 |

**规则**：优先复用；新建必须证明现有 API/工具/参考实现不满足。参考实现是规格，不是素材。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | `Sketch.*` 工具、拖动/诊断/推断 UI、`CanvasSelection` 草图条目、错误码本地化 | 旧草图 DTO dual-read；新 UI 只在契约可用时启用 | 无 native；走 shared RPC | 单测 + 真栈 e2e（拖拽/undo/冷开） | shared→backend→web 同批 |
| shared | `SketchDefinition`/`SketchVertex`/`SketchConstraint`/`SketchSolveResult`/`SketchOutput`、`SketchDto` 演进、IR DTO、错误码 | `paramsVersion`/迁移注册（B0 schema/迁移设计待 Owner 批准）；interfaceVersion bump | RPC 方法/参数 additive（`insertSketch`/`updateSketch`/drag session） | shared 契约测试、opDsl、类型检查 | P0 契约冻结清单更新；先 shared |
| viewer | 草图曲线/尺寸/glyph 装饰件消费 revision/output | 无 | 无 | 装饰件单测 + 视觉 | 随 shared 重建（shared→editor→viewer→web） |
| editor | 不新增产品能力；复用 `core-geometry`/标准工具基类 | 无 | 不改 vendored `SketchTools` 注册 | 现有 editor 测试 | 若 shared 导出变化按顺序重建 |
| itwinjs-core | 预期不改；仅复用 BIS/EC/事务/几何/工具基类 | 无 | 若必须改：登记 `docs/ITWINJS_CORE_MODIFICATIONS.md` + Rush 重建 | 上游同步回归 | 不在本 AIRR 范围 |
| imodel-native | 不改 | 无 | 无 | — | 无 |
| modeling-server | solver-neutral IR、结果信封、worker/queue、solved-cache、迁移/dual-read、preflight | 旧 params fixture、`paramsVersion`、19→全表映射、legacy-unresolved | 专用 Slvs worker；不并入通用 GS worker | StandaloneDb + 真栈 + 求解 conformance | 私有仓与 shared 配对发布 |
| webhook-agent | 不改 | 无 | 无 | — | 无 |
| hub/DanQing | Hub 不改 schema（params opaque）；DanQing 未接入 | 无 | 无 | — | 无 |

- **版本/写者门（ADR-MAP-15 §3、§10.3）**：文档级 `contractVersion`/
  `minWriterContractVersion`/`minReaderContractVersion` + 行级
  `FeatureTreeEntry.paramsVersion`/`SketchDto.paramsVersion`/`FeatureOp.paramsVersion`
  （1=legacy，2=v2）；新写只写 2，reader 支持 1/2，未知高版本 fail-closed 零写；
  旧 writer 对 v2 文档只读/拒绝（`CONTRACT_WRITER_TOO_OLD`），不得 `zod strip`；
  params 信封层未知键 `passthrough`，语义子对象 strict。
- **版本列车**：批准时点 `LubanFeatureRpcInterface` 1.87.0（2026-12-07 R1 后
  当前 1.88.0，ADR-MAP-16 DRAFT）；草图契约变更必须由 CCB
  统一版本列车 bump 并同 PR 更新
  `docs/architecture/contract-freeze.json`（J1.2）；禁止单独 `--update`。
- **Schema/迁移评审门**：`SketchDefinitionV2`/`SketchVertex`/`SketchConstraint`/
  `SketchSolveResult`/`SketchOutput`/IR DTO 与 `paramsVersion=2`、旧数据迁移设计见
  `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（**DRAFT/PENDING OWNER**）；
  该设计获 Owner 批准、私有仓 schema/迁移评审通过前，不得写 v2 params/迁移/产品代码。
- **配对 PR**：shared + 私有 modeling-server + web 同一发布列车；私有仓 PR 链接本
  AIRR/ADR；公共仓不出现私有路径/密钥/native 证据。
- **发布顺序**：shared → editor → viewer → web；MS 私有产物与 shared 版本对齐；
  本 AIRR 不产生发布，Phase B 前不冻结 manifest/schema/ports。

---

## 5. 数据/事务/安全

### 5.1 数据事实源

- 设计事实源仍是 BIS/iModel + `params`；`SketchDefinitionV2` 是设计记录，
  solved 坐标/曲线/region 是派生 artifact（content-addressed、带 revision/validity）。
- 当前 `Sketch.params` 同时存定义与 solved 坐标（MAP SD-2）。本 AIRR 要求新增写路径
  分离二者：定义进 `SketchDefinitionV2`（`paramsVersion=2`），求解结果进
  `SketchSolveResult`/`SketchOutput`/solved-cache envelope；**不把 solved 坐标写回
  设计 params**，也不新增 native geometry stream（P0-06）。
- **旧 `Sketch.params`（`paramsVersion=1`）= 只读 `legacySolvedSnapshot`**：同一字段
  混存 authored/solved，整体不追溯区分；不得嵌入 v2 design params、不得声称为用户
  设计值；迁移记录只用 `sourceParamsHash` + `migrationId` 指向，可回放、可回滚；
  迁移期旧下游可只读，但不得当新事实（ADR-MAP-15 §4.1）。
- **v2 design params 禁含**：`solved`/`solve`/`__solved`/`solvedPosition`/
  `solvedParams`、整表求解坐标、solved-cache/worker 状态、`regions:number[]`/
  `regionIndex`/面积下标、libslvs handle/workplane、内核 FaceId/EdgeId/ECInstanceId/
  `bodyKey`/`localEntityId` 等（ADR-MAP-15 §3.3）；v2 writer 见到即零写
  （`sketch/legacy-solved-field`/`sketch/backend-specific-handle`/
  `sketch/positional-reference`）。
- **未知高版本零写**：`paramsVersion>2` → `PARAMS_VERSION_UNSUPPORTED`；v2 文档 +
  旧 reader 只读/拒绝；不得降级解释、不得静默丢字段。
- 下游特征绑定 `sketchRevision`/`RegionRef`，不读可变 `Sketch.params`；无有效
  `SketchSolveResult` 的草图不得被消费；under 默认 `outputEligible=false`
  （ADR-MAP-05 §2.4、ADR-MAP-15 §8.3）。

### 5.2 从 5 实体/19 约束迁移（按 ADR-MAP-15 §4 重写）

**读取语义**：旧 `Sketch.params` 的几何数值整体是只读 `legacySolvedSnapshot`
（不追溯 authored/solved）；迁移记录用 `sourceParamsHash` + `migrationId` 指向它，
可回放、可回滚；不得复制进 v2 design params，不得把旧坐标声称为用户设计值。

**迁移证据规则（默认 fail-closed）**：任何旧引用/旧参数映射到 v2 必须同时满足：
(1) 可验证 provenance（OpLog/history、已持久 `stableId`、`regionId`+signature、命名
记录、拓扑/命名 ledger 等）；(2) 迁移前 `preMigrationHash`/`preMigrationRevision`
证明，且自创建以来无破坏性编辑。缺一 → `legacy-unresolved` + 要求重选；**禁止**按
“当前唯一 ID”、area/index/centroid/nearest/bbox 兜底（ADR-MAP-15 §4.2）。

| 旧事实 | 新契约 | 迁移规则 |
|---|---|---|
| `point/line/circle/arc/spline` + 内联 `SketchPointDto` | 13 类 `SketchEntityV2` + 稳定 `SketchVertexId` | 旧实体/内联点唯一映射到稳定 ID；无法唯一映射 => `legacy-unresolved` + 重选 |
| 旧 `spline`（4 controlPoints） | `bezier` | 控制点 → `controlPoint[i]`；端点 start/end；degree=3 |
| 旧 `spline`（fitPoints 可证明为真源） | `fitSpline` | 仅当可证明；periodic/点数不支持/拟合点与控制点冲突 => unresolved |
| `SketchRef` 数字 / `(entity, part)` / `{origin:true}` | `SketchBindingRef`（entity/curve/vertex/origin/external） | 创建时持久 role/side；禁止求解时 nearest-point 重绑；旧 `{origin:true}` 归一为 `{kind:"origin"}` |
| 19 kind（含 offset/mirror/slotWidth/length） | 16 行手工 catalog + 尺寸子族 + 工具派生复合 | 逐 kind 显式映射；语义不等价/不支持的 fail-closed；offset/mirror/slotWidth 只可建 `origin:"constructor"` group 或 unresolved；旧 `length` 无显式子族，仅能唯一表达为 minimumDistance 时迁移 |
| 求解时 nearest-point 弧端点/切点侧/偏移侧 | 持久 endpoint/side/role | **一次性**用迁移前存储几何重放候选；恰好一个候选才固化；不唯一/缺失 => 未解析 + 重选；**禁止每次重建重跑**（见本节末重放规则） |
| solved 坐标回写 `params` | `SketchSolveResult`/`SketchOutput`/solved-cache | 旧值 = `legacySolvedSnapshot` 只读；**drop 规则**：无法表示为名义设计字段的 solved-only 状态（整表解/worker/缓存/分支簿记）直接丢弃、不迁移；旧值只留在旧 params/legacy 引用 |
| `SketchSolveStateDto`（ok/under/conflicting/failed） | `SketchSolveResult`（solved/under/over/failed + 诊断/版本/容差/seed/hash） | `ok` 仅在 `dof===0` 且残差合格时映射 solved；`ok`+`dof>0` 必须映射 under（`ok:false`）；`conflicting` → over；不得反向塞回旧 `ok` |
| `SketchRegionDto.area/outerEntityIds` | `RegionRef{regionId, signature}` + `SketchOutput.regions` | 唯一映射才迁移；仅 area index 不构成 evidence；W4 对称/多交叉 spline 等签名碰撞 fail-closed；不用面积/下标兜底 |
| `SketchExternalReferenceDto`（数字 entityIds/LubanTopologyId） | `SketchExternalReferenceV2`（QuerySpec/PersistentRef、sourceRevision/sourceConfig/resolutionState/entityToSource） | 唯一映射才更新；歧义/缺失保留旧投影状态并 fail-closed；不把局部 id 冒充模型引用 |
| 旧 `driven` | `dimension.driving=false` | 求解器不消费；UI 只读值 |
| 旧 `expression` | `ExprWithUnits` + `EvalResult` | 不支持表达式 => unresolved；不回退 0 |
| 旧 `value` | `Quantity`（mm/rad canonical） | 非有限/量纲不符 => unresolved |

- **迁移状态**：只有 `mapped`/`ambiguous`/`missing`/`unsupported`；只有 `mapped`
  写 v2，其余保留 legacy 只读并要求重选；迁移/重建不进用户 undo 栈；失败零写；
  不批量改写旧文档；迁移报告记录未解析项/候选/重选动作并可回放。
- **一次性 nearest-point 重放（关键安全规则）**：加载**迁移前**存储几何快照（非迁移
  后重建）；枚举旧 nearest-point 规则下全部候选；恰好一个在旧容差内才持久
  `(vertexId, role, side)`；否则 `legacy-unresolved` + 重选。负例必须覆盖
  coincident/tangent/offset 的两候选/零候选/候选随版本变化；禁止冷开/重建重跑。
- **迁移记录**（CH-N1-02）：至少含 `legacyKind`、`legacyKey`、`sketchId`、
  `sketchRevision`、`paramsVersion`、`preMigrationHash`/`preMigrationRevision`、
  `extractorVersion`（region）、`resolution`、`evidenceHash`、`migrationId`、`createdAt`。
- **版本**：sketch params 使用 `paramsVersion`（1=legacy，2=新域）；未知高版本
  fail-closed **零写**；旧 reader 只读降级；旧 writer 不得写 v2；旧 fixture 至少覆盖
  简单草图、弧/切点/偏移绑定、样条、external refs、旧 solved 坐标和负例。
- **旧 fixture/回滚**：迁移前后几何/拓扑/region/solve 结果对比；负例必须证明不会
  silent retarget；迁移报告结构化（含未解析项/重选动作），不批量改写旧文档。旧
  `params` 字段保留、新字段 additive；v2 记录只读；不做 schema downgrade；无法无损
  down-migration 时只读冻结，禁止把 v2 展开回旧 int/area 索引冒充等价回滚。

### 5.3 求解确定性、容差与许可

- 同一 design/config/solver 版本/seed ⇒ 同一解；envelope 记录 solverId/version、
  `solverLengthTolerance`、`solverAngleTolerance`、seed；`conflictRank` 与
  failed/redundant 列表必须确定性排序（ADR-MAP-05 §2.4）。
- **建模 `Tolerance` 不是数值求解输入**：fit/deviation/limits 等只作建模/标注
  元数据；cache key 分开 `modelingToleranceDigest`、`solverLengthTolerance`、
  `solverAngleTolerance`、kernel tolerance（ADR-MAP-04 §2.5/§2.6）。
- **Tolerance 适用性（ADR-MAP-15 §8.4）**：10 尺寸子族适用性矩阵已裁决；弧长与
  单线距离（退化）不适用 → `sketch/tolerance-not-applicable`；量纲不符 →
  `sketch/tolerance-semantics-mismatch`；不得“接受但不使用”或静默剥离。
  `precision:"workspace"` 按字面值持久；单线距离的精确定义仍待 Owner/规格冻结。
- **确定性与可复现**不得依赖 Map 迭代顺序/浮点未定义行为；tolerance 单位（mm/rad）
  和收敛判据在契约中明确。
- **许可证**：libslvs 为 **GPL-3.0-only，仅纯云 SaaS 专用 worker**（X-08）；
  on-prem/客户端交付前必须替换为绳墨或取得独立 Legal 结论。Slvs 常量/handle/
  workplane/首点锚定语义不得越过 backend 边界；专用 worker 不并入通用 GS worker
  （ADR-MAP-05 §2.3、ADR-MAP-02 §2.1）。SBOM/许可清单同 PR。
- **绳墨**：只经 solver-neutral 契约接入；本 AIRR 不宣称绳墨可用（CANONICAL-SOURCES
  草图/约束求解接口行）。

### 5.4 交互行为

- **拖动会话（WP-02C）**：鼠标帧率增量求解通道；warm start；initialParams +
  dragged-set；欠定时锚定/最小运动/反翻转；cancel/deadline；**松开才 commit（一次
  undo group）**；拖拽期间零持久写；明确 p95 预算（Owner 定，ADR-MAP-05 §2.5）。
  现有 `sketch-drag.ts` 的屏幕→局部换算和 `PrimitiveTool` 动态预览可复用，但
  “客户端移动几何、释放后整表 updateSketch”不是目标实现。
- **accept-as-driven（WP-02D）**：过约束不再一律拒绝；用户显式接受后改变
  `dimension.driving`；failed/redundant 逐条定位；`conflictRank` 真实排序；DOF
  可视化与求解状态一致；UI 状态由 `SketchSolveResult` 驱动，不只进日志。
- **自动推断（WP-02E）**：绘制期推断 H/V/midpoint/parallel/coincident/tangent、
  quadrant、Use/Intersection；抑制键可关；推断约束持久化为
  `origin:"constructor"` + groupId/sourceOpId；不得每版重猜。现有
  `sketch-auto-weld.ts` 只实现端点 coincident 子集且无 provenance，必须扩展而非
  另起第二套推断。

### 5.5 事务、undo、权限与审计

- 写路径仍走 `BriefcaseTxns`/`saveChanges` + FeatureOp（`insertSketch`/
  `updateSketch`/新 drag commit op）；草图整体覆写 op 的非 invertible 问题（X-05）
  必须在实现前补可逆 op 或正式 HITL+审计，不能把现状当可撤销已完成。
- 一次用户动作=一个 undo group：拖动释放、accept-as-driven、推断约束创建、
  尺寸编辑均在各自命令组内；preview/求解会话零写；迁移/重建不得上用户 undo 栈。
- 写租约/ACL/限流沿用现有入口；求解读/诊断不得隐式触发 rebuild 或写事务；
  Agent/MCP 与人类共用同一 FeatureOp/事务/审计管道。
- 日志/诊断使用 locale-neutral 稳定错误码；不输出私有路径、密钥、native 构建证据；
  提交带真实 actor 归因与 OpLog/审计记录。

---

## 6. 性能与渲染

- **性能预算（S-4/AT-12 门）**：拖动帧内 p95、单次增量求解迭代/deadline、
  会话/帧率/队列/payload/空闲超时配额均无 Owner 定量结论；未获书面数值前
  AT-12 记 **Not Runnable/No Pass**，只记录机制，不宣称交互达标。1k 草图实体/
  5k 约束基准（MAP-I11）；求解 cache key 命中/失效可解释；不得每帧全表覆写或
  重排约束。
- **规模测试**：13 实体组合、约束密集草图、长链 spline/Bezier、嵌套 region、
  大 externalRefs 集；记录 solve/iterations/region 提取 p50/p95。
- **渲染路径**：iTwin 默认渲染 + 现有 decorations（曲线/尺寸/glyph）显示投影；
  不新增自定义 shader/渲染管线；装饰件不参与拾取/持久化（P1-05）。
- **视觉基线**：活动草图欠约束蓝/全约束黑/错误红、构造虚线、尺寸/glyph 样式以
  Onshape live 截图为准；本 AIRR 不宣称像素 parity，只要求现有样式不回退。
- 求解/region 提取若引入帧内后端调用，必须量化 IPC 次数与时延；不允许阻塞
  事件循环或用同步 native 大调用。

---

## 7. 测试证据

| 层级 | 计划/现有证据 | 状态 |
|---|---|---|
| 单元 | 13 实体 schema/顶点/约束/IR round-trip、确定性、绑定持久、推断 provenance、迁移映射；`shared` 契约测试、web `sketch-*.test.ts` | 计划；现有测试只覆盖 5/19 子集 |
| 参考 harness | `scripts/map-harness/corpus/sketch/domain.json` 77 cases（含 13 实体/约束/DOF/绑定/continuity 负例）；runner `run-sketch.mjs` 已存在并通过 | fixture 存在；runner 是**合成参考模型**；PASS 不是产品/真栈/Onshape parity/Gate 证据；产品 S/E 未运行 |
| StandaloneDb | 私有 MS：旧 params fixture、dual-read、迁移、solve result、undo/cold-open、external refs、region/profile | 计划；私有仓证据，不写路径 |
| 真栈 e2e | 13 实体创建/编辑、拖动、accept-as-driven、推断、undo/redo、冷重开；现有 `apps/web/e2e/sketch-*.spec.ts` 子集 | 计划；现有 e2e 可作为回归基础 |
| 视觉/性能 | 拖拽 p95、求解/region 基准、草图装饰件视觉 | 计划；需 Owner 定预算 |
| 失败注入/负路径 | nearest-point 重绑、未知 kind/高版本、非法几何、under/over/failed、G3 控制点不足、solver worker crash、stale base | 计划；负例必须 fail-closed，不得放宽 |
| known-red | 本 AIRR 不新增 known-red；既有基线以 `docs/README.md`/专题证据为准，本次未运行 | 未运行 |

- 触碰 iModel/RPC/schema/工具事务的改动必须有**真栈**证据；jsdom-only 不宣称完成
  （DEVELOPMENT-RULES P1-06）。
- **证据边界（2026-12-06 B0-SKETCH 更新）**：`run-sketch.mjs` 77 cases 通过只证明
  参考语义自洽；AIRR/ADR-MAP-15 的 Owner 批准**不等于** schema/迁移设计、native、
  许可或实现已批准；`AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` 仍
  **DRAFT/PENDING OWNER**，未批准前不得写 v2 params/迁移/产品代码。
- **新增负例**：image 默认无 profile（`sketch/profile-image-not-eligible`）；
  `status:"conflict"` 契约拒绝；under 输出被下游消费 → `sketch/solve-not-consumable`；
  弧长/单线距离携 Tolerance → `sketch/tolerance-not-applicable`；持久
  `class:"reference"` 与绑定双存被拒收；未知高版本/旧 writer 写 v2 零写。
- 未执行的 case 不得写 PASS/full；`needs-review` 项（NR-008/009/010、conic）在裁决前
  不得冻结字段或记 full。

---

## 8. 回滚与发布

- **回滚方式**：保留 legacy 求解路径为只读；新 IR/拖动/诊断/推断按 feature family
  灰度；关闭新写路径即回到旧读取/旧求解行为；迁移期不冻结 manifest/schema/ports。
- **数据迁移回滚**：旧 `params` 字段保留、新字段 additive；不批量改写；迁移报告
  可回放；无法无损 down-migration 时执行 read-only 写冻结，禁止把新域展开成旧
  int/area 索引后宣称等价回滚。
- **产物/provenance**：solved-cache/artifact 带 design hash + solver/kernel/version/
  tolerance/seed 与 content hash；BIS 逻辑身份不被 hash 替代；发布产物记录 commit/
  digest/provenance。
- **兼容窗口**：旧文档/旧后端 dual-read；未知高版本 fail-closed；旧客户端在不理解
  新 DTO 时只读/拒绝，不静默 strip。
- **发布门**：本 AIRR Owner approved 2026-12-06（保留）+ ADR-MAP-15/05/03/04/02
  已批准 + **AIRR §0.4 修订完成（2026-12-06 B0-SKETCH）** +
  **schema/迁移设计 `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` Owner 批准 +
  私有仓 schema/迁移评审通过** + X-05/X-11 处置完成 + S-4/AT-12 数值批准（或明确
  Not Runnable）+ NR-008/009/010 与 conic 裁决（冻结字段前）+ 许可项仍按 blocked
  处理 + 真栈/StandaloneDb 证据 + 接口冻结/契约测试 + 回滚演练；未满足不发布、
  不宣称 AG1/Stage 1/Gate 关闭。
- 明确：AIRR/ADR-MAP-15 的批准**不等于** schema/迁移设计、native、许可或实现已
  批准；本修订完成（§0.4）也不等于上述实施门已关闭。

---

## 9. 评审结论

- 复用矩阵完成：**是**（含 iTwin EDE/sketch、editor 工具、当前 solver 集成、
  私有 backend 边界；open items 见下）。
- 跨仓影响明确：**是**（shared/web/viewer/editor/MS/Hub 边界已列出）。
- P0 例外已登记：**沿用 X-05（草图整体覆写 undo）、X-08（libslvs GPL）、
  X-11（shared strict/握手）**；本 AIRR 不新增 P0 例外。若实现新增例外，先登记
  `docs/architecture/EXCEPTIONS.md`。
- ADR：**需要实现级 ADR：ADR-MAP-15**（Owner approved 2026-12-06，作为
  ADR-MAP-05 实现级附录；MAP15-D01..D15、§3–§10 为实现规则）。ADR-MAP-05/03/04/02/01
  覆盖契约方向；超出 ADR-MAP-15 范围的新 schema/native/求解器接口/数据迁移仍须
  另立 ADR。**实现级 schema/迁移设计见
  `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`（DRAFT/PENDING OWNER），仍需
  Owner 批准。**
- Owner 签字：**chenjinxian / Approved 2026-12-06（owner-acting；非附条件批准）**
- 修订记录：**2026-12-06 B0-SKETCH 按 ADR-MAP-15 §0.4 完成实施前文档修订**——
  删除“不需要新增 ADR”、引用 ADR-MAP-15、重写迁移规则、A8/A10 标注
  `blocked on X-05`、补 image/conflict/under/Tolerance/reference 负例、更新
  `run-sketch.mjs` 证据边界。本修订**不改变 Owner 批准记录/scope**，是实现前
  文档条件；完成修订不等于实现就绪。AIRR/ADR-MAP-15 批准**不等于** schema/迁移
  设计、native、许可或实现已批准。
- 结论：**Approved 2026-12-06**（实现就绪基线；不等于实现完成/release/Gate）
- ARB/Security/Legal：未独立签字；许可项保持 blocked；schema/迁移设计仍
  **PENDING OWNER**。

### 待决/阻塞（批准后保持 open，转实施待解项；实现前必须收敛）

> ADR-MAP-15 §8.1–§8.5 已裁决 image 默认无 profile、无独立 `conflict` status、
> under 默认不可消费、Tolerance 适用性矩阵与 reference 单一转换；以下不重开已
> 裁决项，只保留残余规格/数值/实施门，并逐项引用 ADR-MAP-15 §12 的 B-15 编号。

1. **许可（B-15-01/X-08）**：libslvs GPL-3.0-only 仍 blocked；绳墨替换/合规方案
   未落地；Slvs 专用 worker 的进程隔离/GPL 边界不得放松。
2. **needs-review（B-15-05）**：NR-008（skConstraint 绑定）、NR-009
   （ConstraintType 全集）、NR-010（skImage 返回值）未裁决前不得冻结对应字段；
   Part Studio §3.6.4 conic 不在 SK 13 函数内，须明确实体类型/工具派生/后置，
   不能静默遗漏。
3. **求解器现状（B-15-04）**：worker-backed SolverClient/solved-cache 已存在但生产
   默认/containment 未关闭，legacy in-process libslvs 并存，无通用 in-flight cancel
   （ADR-MAP-05 §1.3）；迁移必须替换 legacy 而非假设全部异步。
4. **FeatureOp/undo（B-15-06/B-15-07/X-05）**：当前 FeatureOp 无
   `opId/baseRevision` 幂等信封，草图整体覆写不可逆；AG4 前不得把新拖动/推断提交
   伪装成完整 undo；X-05 关闭前 A8/A10 不得记 PASS。
5. **绑定迁移（ADR-MAP-15 §4.4）**：旧 nearest-point side/role 必须一次性重放且
   仅接受唯一候选；需要 coincident/tangent/offset 负例 fixture，禁止周期性重跑。
6. **参数/公差（ADR-MAP-15 §8.4、ADR-MAP-04）**：10 子族 Tolerance 适用性矩阵已
   裁决（弧长/单线距离拒收）；“单线距离”的精确定义仍待 Owner/规格冻结；建模公差
   不得进入数值求解；`type:"any"` 等未定义值模型 fail-closed。
7. **Region（ADR-MAP-15 §7、ADR-MAP-03 §2.5）**：RegionId 由命名服务分配，签名仅
   matcher；对称/多交叉 spline 的签名碰撞仍需确定性归属或 fail-closed（W4 发现）。
8. **交互预算（B-15-03/S-4/AT-12）**：拖动 p95、求解 deadline、会话/帧率/队列/
   payload/空闲超时配额尚无 Owner 定量结论；未批准前 AT-12 记
   **Not Runnable/No Pass**，不得宣称交互达标。
9. **范围（B-15-02/B-15-09/B-15-14）**：13 实体中 text/image/Bezier/fitSpline 的
   字体、位图、闭合/周期语义与 region 资格需逐类 fixture；SK/Part Studio 规格副本
   不在公开仓，schema 冻结前须以 Owner 副本逐项核对；不把“枚举契约”当成完整语义
   parity。
10. **X-11 写者门（B-15-08）**：`shared strict:false`/无运行时握手，旧 writer 可
    strip v2 字段；实施前关闭或书面续期（失效 2026-12-31），并实现 capability
    handshake + unknown-key passthrough。
11. **Schema/迁移批准（本 B0 门）**：`AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
    仍 **DRAFT/PENDING OWNER**；Owner 批准 + 私有仓 schema/迁移评审前不得写 v2
    params/迁移/产品代码。
12. **曲线引用（B-15-10/OPEN-05）**：`PersistentRef{kind:"sketchCurve"}` 未批准前，
    curve 绑定只能退化为 owning entity + role；不得引入第二套曲线引用。
13. **保留/规模（B-15-12/B-15-13）**：`legacySolvedSnapshot` 保留/GC 与迁移
    per-reference 报告规模未定；需 dry-run 基准与 Owner 接受成本。

- **不宣称**：本 AIRR 不是批准/实现/Gate 证据；修订完成不等于实现/S-11/Gate；
  不宣称 13 实体、约束全表、拖动、诊断、推断、绳墨或 region 语义已实现；
  不宣称 AG1/Stage 1/G0/G1 关闭；不宣称 schema/迁移设计、native 或许可已批准。
