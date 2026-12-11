# Phase 1A SK-C13 Conic / SK-K10 Normal 最小实现切片计划（2026-12-08）

> 状态：**Proposed implementation plan；不是 ADR/AIRR、不是批准、不是实现授权、不是完成、
> 不是能力 full、不是 1:1、不是 Gate/Stage/release 证据。**
> 默认 **off**；产品启用需 CCB/release owner + 配对 shared → backend → web。
> 本文件不修改产品代码、不 commit/push、不改变能力账本。
>
> 依据：
> - `docs/architecture/ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
> - `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
> - `docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`
> - `docs/architecture/AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`
> - `docs/architecture/AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`
> - `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`
>
> 范围：`SK-C13` Conic（仅 Conic；Slot 仍 blocked）与 `SK-K10` Normal（仅 Normal/G1
> 交付范围；G2/G3 仍 gated）。Text/Relations/Intersection/Quadrant/Slot 不在本计划。
> **C2 字体许可、C3 G2/G3 conformance 不豁免**；本计划不触碰 Text/G2/G3。
>
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 证据 reviewed=5 / accepted=0。**

---

## 0. 立项时结论摘要（2026-12-08；现状见 §8.5）

| 问题 | 结论 |
|---|---|
| `SK-K10` shared 是否已有 kind/绑定/IR？ | **有**。`MANUAL_CONSTRAINT_KINDS` 含 `normal`，catalog 行 `2..2`，`SolverNeutralSketchConstraint.kind` 已可携带 `normal`；但**无 normal 专用目标类型校验**，也**没有求解器支持**。 |
| `SK-K10` web 是否有入口/gating？ | **有入口但未实现**：ribbon 有 `Sketch.Constraint.Normal`（Shift+K），能力表 `sketchNormal: 'gated'`；**无 `NormalAddTool`、无 normal glyph、无 i18n 选择/失败文案**。 |
| `SK-K10` backend 是否支持 normal？ | **v1 与 v2 都不支持**。v1 求解约束 kind 枚举无 `normal`；v2 worker 派发显式对 `normal` 返回 unsupported。且 v2 worker 连 `fitSpline` 实体都拒绝，所以 W0 live 的 **line + spline Normal 在 v2 当前不可解**。 |
| `SK-K10` 当前为什么 gated？ | 无 DTO kind（v1）、无工具/glyph、无求解映射、无 error/undo/conflict 证据；默认 off + 诚实 gating。 |
| `SK-C13` shared 是否已有 conic？ | **没有**。13 entity kinds 无 `conic`；无 conic geometry/validator；`SKETCH_B1_IMPLEMENTATION_GATES.conic = "pending"`；solver-neutral IR 只按 entity kind 白名单接受（加 kind 后才会接受）。 |
| `SK-C13` web 是否 gated？ | **是**。`Sketch.Conic` 菜单项存在，`sketchConic: 'gated'`；无工具、无 conic 显示/预览；v2 设计读面目前只有只读摘要，**没有 v2 曲线显示/拾取**。 |
| `SK-C13` backend 缺什么？ | 设计编辑首切片实体白名单无 conic；v2 solver 无 conic 实体/求解映射；profile/Region 提取只支持 point/line/circle/arc；设计服务仍有显式 `NR/conic` 门；输出 producer 要求 solved receipt 精确覆盖设计。 |
| 是否必须改 backend 才能端到端？ | **是，两者都必须**。公共侧可先做默认 off 的契约/工具/测试与 fail-closed，但不能宣称 apply 成功。 |
| 能否先做 public-side + fail-closed？ | **能**：`SK-K10` 可先做 shared DTO/目标策略 + web 默认 off 工具逻辑/glyph（不注册）；`SK-C13` 可先做 shared kind/schema/sampler/validator。后端保持稳定拒收、零写。 |
| 建议顺序 | **先 K10，后 C13；K10 只走 v2（Owner 2026-12-08 决定）**。K10 先做 shared 契约，再做 K10-V2（v2 fitSpline/normal/显示/拾取/descriptor）；**v1 路线不执行**。C13 shared schema 可在 K10 触及 `sketch-ir.ts` 后并行；C13 端到端还需 v2 显示/拾取与 conic 求解能力，不能与 Slot 一起做。 |

> **2026-12-09 现状（覆盖上表对应行，详见 §8.3/§8.5）**：C13 shared conic、
> 私有 backend 开放 wire、v2 显示/拾取 S0/S1/S2（B01，真栈 2/2 ×3）、
> C13-W1 `Sketch.Conic` 工具均已实现且默认 off；W1 已按 Owner 2026-12-09
> D-C13-1 B 在 **build-time `VITE_SKETCH_V2_EDITOR=enforce` 且
> `VITE_SKETCH_V2_MODE≠off`** 门内条件注册（默认构建不注册；gated
> registration，**不是产品启用**）、`sketchConic` capability 仍 `gated`、
> 无真栈产品 UI/CCB。K10 仍受 fitSpline 求值语义 ADR 阻塞；产出顺序实际为
> C13 先行，不代表 K10 已解锁或 C13 已产品启用。

---

## 1. 现状证据（公共源码 file:line；私有仅模块类别）

### 1.1 shared

| 事实 | 公共证据 | 影响 |
|---|---|---|
| 13 entity kinds，无 conic | `luban-cad/packages/shared/src/modeling/sketch-ir.ts:333-347` | 加 conic 是 kind/geometry/keys/kind-info/validator 的系统性变更 |
| conic 无 geometry map/keys/validator | `sketch-ir.ts:680-696`、`:1620-1643`、`:1988-2206` | 必须逐点增加 `"conic"`；否则 parser 以 `sketch/unknown-kind`/`sketch/invalid-envelope` 拒绝 |
| kind info 13 行 | `sketch-ir.ts:742-787` | conic 需 `{ annotationClass:false, profileEligibleByKind:true, profileReason:"normalCurve", closedByKind:false }` |
| 16 手动约束含 normal | `sketch-ir.ts:872-889`、`:934-951`（normal 在 `:943`） | kind 已存在；**normal 不是 G1/G2/G3 level**（`sketchConstraintEffectiveContinuity` 对 normal 返回 undefined，`:1047-1061`） |
| normal 无目标类型策略 | `sketch-ir.ts:2879-3023`（仅通用 cardinality/binding 校验） | 需增加 line + curve 目标策略；否则 line+line 也会被接受 |
| solver-neutral IR 接受任意 catalog kind | `sketch-ir.ts:7806-7874`、`:8098-8233` | `normal` 已可进入 IR；IR 不校验求解器能力 |
| v2 可写实体白名单无 conic | `luban-cad/packages/shared/src/rpc/v2-fields.ts:605-612`、`:904-943` | 必须把 conic 加入 `SKETCH_EDIT_WRITABLE_ENTITY_KINDS`，并保持严格几何 parser |
| v2 `createConstraint` 接受 catalog kind | `v2-fields.ts:1228-1250` | `normal` 已被 RPC parser 接受；当前失败点在后端求解，不在 shared v2 parser |
| v1 结构校验与 v2 共用 `validateSketchEntity` | `sketch-ir.ts:3269-3370`（v1 dual-read）、`:3947+`（v2 strict） | 加 conic 后必须做 **v1 拒绝 / v2 接受** 的代际门；否则 v1 行会静默接受 conic |
| `SketchDefinitionV2` 严格 parser | `sketch-ir.ts:3598-3609`、`:3947` | conic 是 v2 内 additive kind；`paramsVersion` 仍固定 2，不新增 v3 |
| profile eligibility 由 kind info 派生 | `sketch-ir.ts:4715-4740` | conic 可作为 profile-eligible 开放曲线；闭合/Region 不由 kind 断言 |
| B1 conic 门仍 pending | `sketch-ir.ts:8590-8600` | 公共 schema 落地后仍保持 pending/gated，直到私有 backend/证据完成；不得在本切片改成成功值 |
| diagnostic code 闭集 | `sketch-ir.ts:115-172` | 新失败码（如 `sketch/continuity-unsupported`）是 additive 契约变更，需测试与版本列车 |

### 1.2 web / viewer

| 事实 | 公共证据 | 影响 |
|---|---|---|
| `sketchNormal` gated | `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts:88`、`:222` | 默认 off 已成立；翻转需 CCB + 配对发布 |
| `sketchConic` gated | `capabilities.ts:72`、`:214` | 默认 off 已成立；Conic 工具不得静默可点 |
| ribbon 有 Normal/Conic 入口 | `ribbon/sketch-tools.ts:119`（Conic）、`:169`（Normal） | 入口与 capability 解析已存在，缺工具实现 |
| 12 个约束工具，无 Normal | `tools/sketch/SketchAddConstraintTool.ts:222-307`、`:316-331` | 加 `NormalAddTool` 需同时加 web kind/槽形/文案/glyph；默认不注册 |
| 约束槽形无 normal | `tools/sketch/sketch-constraint-logic.ts:26-37`、`:64-93` | 加 line+spline 槽形；当前 `resolveNearestPick` 已可拾取 line/spline（`:296-377`） |
| 约束 glyph 映射无 normal | `internal/sketch-constraint-glyphs.ts:24-37` | normal 需新增 glyph kind 与锚点规则 |
| viewer glyph kind 无 normal | `luban-cad/packages/viewer/src/viewport/decorations/sketch-constraint-glyphs-decoration.ts:28-40`、`:118-195` | 需新增 `'normal'` 与绘制；不得直接复用 perpendicular 冒充 |
| v1 曲线显示只覆盖 v1 DTO 的 kind | `internal/sketch-curves.ts:130-160` | conic 不在 v1 DTO；v2 conic 无显示通道 |
| v2 编辑器只读摘要 | `components/SketchV2DesignReadout.tsx:1-11`；`internal/sketch-v2-readsurface.ts:161-194` | v2 没有曲线显示/拾取；只有 entity/constraint 计数 |
| v2 写 builder 已存在但无工具消费 | `internal/sketch-v2-editor.ts:346-363`、`:543-666`；`hooks/useSketchSystem.ts:484-574` | v2 createConstraint 已可构造；但约束/创建工具仍走 v1 `applyUpdate` |
| v2 legacy 写阻断 | `internal/sketch-v2-readsurface.ts:230-237`；`hooks/useSketchSystem.ts:576+` | v2 草图不得回退 legacy `updateSketch`；Normal/Conic 不得借 v1 写入 v2 行 |
| `SketchConstraintDto.kind` 无 normal | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1542` | K10 v1 端到端的最小 shared 契约改动点 |
| RPC interfaceVersion 1.90.0（工作树；2026-12-09 bump） | `LubanFeatureRpcInterface.ts` | 任何 DTO/语义变更需版本列车 + freeze/bundle + 配对发布 |

### 1.3 私有 backend（仓外；仅模块类别，不写路径/源码/native 证据）

| 模块类别 | 现状 | 影响 |
|---|---|---|
| v1 求解类型/求解映射 | 约束 kind 闭集无 `normal`；映射无 normal 分支；已有 spline 实体与 curve-line tangent 辅助 | K10 v1 端到端需加 kind + normal 映射（最小跨仓切片） |
| v2 solver worker 派发 | 显式把 `normal`/`curvature`/`flow`/`pierce` 判为 unsupported；实体仅 point/line/circle/arc，拒绝 `fitSpline`/conic | K10 v2 需先支持 fitSpline 实体 + normal；C13 需 conic 实体 + 求解 |
| v2 设计编辑批次/持久化 | `createConstraint` 按 shared catalog 接受；`createEntity` 首切片白名单 point/line/circle/arc/fitSpline；`applySketchEdit` 在事务外调用 solver，失败零写 | normal 约束会走到 solver 才失败；conic 在编辑批次即 `sketch/entity-kind-unsupported` |
| v2 profile / Region 提取 | 仅 point/line/circle/arc；fitSpline/conic/ellipse/bezier 等稳定判 unsupported，不静默丢 | C13 需 conic 采样、链闭合、面积/嵌套/自交失败语义 |
| v2 输出 producer | 要求 solved receipt 的 ids/kinds/roles 精确覆盖设计；输出失败不反转设计提交 | C13 设计即使可写，无 solved conic 就无 output/Region |
| v2 设计服务/迁移门 | 仍有 conic 显式 `NR/conic` 门与 `SKETCH_CONIC_PENDING`；迁移 gates 中 conic=pending | C13 私有切片需显式移除/改写门并测试；不得静默绕过 |
| v2 RPC 映射 | conic 顶点推导无分支（point/line/circle/arc/fitSpline） | C13 需 start/end/control 三个顶点推导与 idMap |
| capability/flags | v2 RPC 与 solver 默认 off；无 per-normal/per-conic descriptor 投影 | K10/C13 默认 off 可用现有 flags/静态 gated；descriptor 能力门是后续实现 |

### 1.4 证据状态与 native

- `SK-K10`：W0 `reviewed`（pointer `OS-LIVE-SK-K10-01`），仅 line+spline 人工应用成功 + 小 glyph；
  **error/undo/conflict/非法选择未采集**；C1 已豁免，但 C5 ADR 条件已由 Owner 条件批准满足；
  仍不得标 accepted/F（`docs/parity/phase1-parity-matrix.json`）。
- `SK-C13`：W0 `reviewed`（pointer `OS-LIVE-SK-C13-01`）；默认 rho=0.5、0.3/0.7 接受；
  `OS-LIVE-SK-C13-02` 为 captured operator trace（非 reviewed/accepted）：仅 0<rho<1 接受、
  非法值静默拒绝、删除+undo 可恢复、退化创建成功但子情况未区分。
- 两者 `acceptanceStatus=not-started`；不得宣称 1:1 或 F。
- `imodel-native`：本次审计未发现 `SketchDefinitionV2`/conic/sketch normal 引用；**预期不改**。
  求解 native artifact 在私有 backend worker；公共仓不写 native 证据。

---

## 2. SK-K10 Normal 最小实现切片

### 2.1 语义与选择规则（第一切片）

| 项 | 规则 | 证据/状态 |
|---|---|---|
| 约束语义 | 直线与曲线在共享点处垂直（曲线法向） | Onshape Help：线+曲线/曲线+平面；live：line+spline 成功 |
| 第一切片选择 | **line (entity) + fitSpline (entity)**，顺序不限；两点必须已在同一位置共享端点（现有 coincidence/共享顶点）；否则 fail-closed | live 只证 line+spline；不臆造 arc/circle/bezier |
| 不实现 | line+plane（v2 外部/平面 binding 在编辑切片只读/拒绝；v1 无平面 ref）；曲线+曲线；offset spline | 需 external/plane binding ADR 与 live；不静默近似 |
| 约束方向 | 求解器把曲线在该端点的切向旋转 90° 与直线方向对齐；不得把 Normal 映射成 G1 Tangent 后仍标 Normal | ADR K-17 |
| 连续性属性 | Normal **不是** G1/G2/G3；`continuity` 字段不得写入 | shared catalog 已如此 |
| glyph | 新增 `normal` glyph kind；锚点为 line/spline 共享端点；视觉以 SK-K10 live 为准，未采前只做确定性占位，不冒充 perpendicular | live glyph 形状未采集 |
| undo | 一次 Normal 创建 = 一个 FeatureOp/EditTxn；一次 undo 完全移除约束与 glyph | P0-10 |
| 诊断 | 非法选择/无共享点/类型不符 → 明确失败零写；冲突/过约束 → 既有 solver 诊断；不得 fake solved/DOF | ADR K-08/K-09 |
| 失败码（最小） | 复用 `sketch/unsupported-binding`、`sketch/missing-binding`、`sketch/stale-binding`、`sketch/constraint-cardinality`、`sketch/invalid-value`；v2 capability 门后续再议 additive `sketch/continuity-*` | 不新增未批准草案码 |

### 2.2 切片表

> 原则：公共侧先做、默认 off、可独立单测；私有侧端到端必须在私有仓完成并与 shared/web 配对。
> **K10-V1 与 K10-V2 是二选一的端到端路线。** K10-S1 的 v2 目标策略两者共用；
> K10-W1 的 v1 工具只服务 K10-V1。K10-V2 需要另一条 v2 工具/显示/拾取切片，不能复用
> v1 `applyUpdate` 写入 v2 行。

| 切片 | 仓 | 文件/模块（公共精确；私有类别） | 改动 | 测试 | 风险/依赖 |
|---|---|---|---|---|---|
| **K10-S1** shared 契约（默认 off） | public shared | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（v1 `SketchConstraintDto.kind`，`:1542`；版本历史与 `interfaceVersion`，`:1837`）；`modeling/sketch-ir.ts`（normal 目标策略，`:2879-3023`） | v1 kind 加 `"normal"`（仅 K10-V1 路线需要；K10-V2 可只做 v2 目标策略）；v2 校验：normal 恰 2 个 entity binding，且为 line + fitSpline；拒绝 vertex/origin/external/line+line；拒绝 continuity 字段（已有逻辑） | `packages/shared` 单测：catalog/cardinality/目标策略/continuity 拒收；`tsc`；freeze/bundle | 契约 bump 与 freeze：`docs/architecture/contract-freeze.json`、`modeling-contract-freeze.json`、`docs/contracts/contract-bundle.json`；需 CCB 决定版本列车（建议 1.90.0） |
| **K10-W1** web/viewer 默认 off | public web/viewer | `apps/web/src/modules/part-studio/tools/sketch/sketch-constraint-logic.ts`（kind union `:26-37`、槽形 `:64-93`、reject/prompt `:96-187`）；`tools/sketch/SketchAddConstraintTool.ts`（新增 `NormalAddTool`，走 v1 `applyUpdate`/`updateSketch` FeatureOp，**不加入 `registerSketchConstraintTools`**，`:316-331`）；`internal/sketch-constraint-glyphs.ts`（`:24-37`）；`packages/viewer/src/viewport/decorations/sketch-constraint-glyphs-decoration.ts`（`:28-40`、`:118-195`）；`common/i18n/locales/{zh-CN,en}/part-studio.json`（`constraintKinds.normal`、prompt/reject） | 加 normal 槽形（line+spline 两序）、文案、glyph kind/绘制/锚点；工具类存在但默认不可达；capability 保持 gated；**不得写 v2 行** | web：`SketchAddConstraintTool.test.ts`、`sketch-constraint-glyphs.test.ts`；viewer glyph test；能力表仍 gated | 不注册避免 `IModelApp.tools.run` 绕过 gating；glyph 视觉 pending live；若 Owner 选 K10-V2，工具仍需 v2 显示/拾取 |
| ~~**K10-B1** 私有 backend v1（最小端到端）~~ **[REJECTED：Owner 2026-12-08 选择 K10-V2；不执行]** | private backend（历史方案，不执行） | v1 求解类型 + 求解映射 + 既有 FeatureOp 写路径（模块类别） | 加 `normal` kind；映射 line+spline：要求共享端点，构造“内部切向 helper 线 + 与 user line 垂直 + 与 spline 端点相切 + 锁定 helper 长度”的等价约束组（净 DOF −1；不得用拟合/近似切线）；无共享端点/类型不符 fail-closed；测试 zero write | 私有：solver 单测（几何垂直/DOF/失败/确定性）+ StandaloneDb/FeatureOp 写-undo-冷开 + 全量回归 | **v1 legacy 路线**；求解公式需私有 solver review/conformance；GPL artifact/许可边界（X-08/C4）不变；不新增 native 文件 |
| **K10-E1** 启用（不在默认 off 切片） | web + private | 注册 `NormalAddTool`；`capabilities.ts` 翻 full（或能力投影）；e2e | 产品启用；真实 UI 选择/应用/删除/undo/冲突 | 真栈 e2e：line+spline 成功 + glyph；非法选择/无共享点零写；一次 undo；冷开；gated 引导不再出现 | 需 SK-K10 error/undo/conflict live（或 Owner 批准 blocked-evidence）+ CCB；未满足保持 gated |
| **K10-V2** 目标 v2（**Owner 2026-12-08 唯一路线**） | shared/web/private | v2 worker 实体/约束映射；v2 显示/拾取；capability descriptor/projection（ADR Draft） | 先支持 fitSpline 实体（当前 worker 拒绝），再映射 normal；v2 UI 显示/选择；CAP/N-V01..V04 conformance | solver conformance、v2 e2e、descriptor/projection、UI gating | 比 v1 大：缺 v2 曲线显示/拾取与 fitSpline 求解；G2/G3 不得顺带；复杂性不改变路线 |

### 2.3 K10 是否必须 backend / 能否 public-only

- **public-only 可做**：K10-S1 + K10-W1（仅 K10-V1 路线；工具不注册、capability gated），
  可单测、可编译、可回滚；不会产生产品行为。apply 仍会被 backend 稳定拒收：
  v1 unknown kind / v2 `normal` unsupported → 零写。
- **端到端必须 backend**：按 **K10-V2** 路线做 v2 fitSpline 实体 + normal 映射 + v2 显示/拾取；
  **v1 最小端到端不作为路线**（Owner 2026-12-08 决定）。
- **默认 off 的实现形态**：capability 静态 `gated` + 工具不注册 + 后端现有默认 off flags；
  不新增“用户可绕过”的第二开关。

### 2.4 K10 验收（公共）

- shared：normal catalog 仍 16 行；normal 目标策略正/负例；v2 `createConstraint` normal 通过
  parser；continuity 误用 `sketch/continuity-kind-mismatch`。
- web：槽形 line+spline 两序通过、line+line 拒收；Normal 工具类 toolId；**注册表仍 12 个**；
  glyph 锚点共享端点；capability gated。
- 端到端（K10-E1）：真栈 UI apply + 一次 undo + 失败零写 + 冷开；不得用 jsdom-only 宣称。

---

## 3. SK-C13 Conic 最小实现切片

### 3.1 语义与 rho 规则

| 项 | 规则 | 证据/状态 |
|---|---|---|
| 几何 | rational quadratic Bézier：start / control / end + rho；`w = rho/(1-rho)`；采样公式固定、确定性 | ADR C-02/C-05；Help/live |
| rho 范围 | `Number.isFinite(rho)` 且 **0 < rho < 1**；**默认 0.5**；不 clamp、不静默替换 | live 默认 `Rho 0.5`；非法值拒绝 |
| 分类 | rho<0.5 椭圆、=0.5 抛物线、>0.5 双曲；只影响显示/诊断，不改身份 | Help/live |
| 顶点身份 | 3 个持久顶点：`start`、`end`、`{controlPoint:0}`；`vertexIds` 顺序=start,end,control；不由坐标反推 | ADR 2.2 |
| 闭合 | conic 第一切片不自动闭合；`closedByKind:false`；闭合 Region 只能由其他曲线按顶点身份成链 | ADR C-06 |
| 退化 | **ADR C-03 要求 fail-closed（start≠end、control finite、退化/共线拒绝）**；但 `OS-LIVE-SK-C13-02` 记录 Onshape 退化创建成功且未区分“起点=终点/共线/零距离”。当前 C13-W1 实现**已按更严格 fail-closed 拒绝 control 重合/共线/start=end/非有限/非法 rho**（真栈零写验证）；该 stricter 行为与 live trace 的偏差、以及是否改为创建允许/profile 期 fail-closed，仍由 Owner 在 V2-C06/SK-C13 acceptance 裁决；不得静默产 Region | 证据冲突，未闭合；决策包 D-C13-2 建议保持 fail-closed |
| 失败码 | 复用 `sketch/invalid-value`（rho/退化）；profile 用 `sketch/profile-open`/`sketch/profile-degenerate`；后端未接线期用 `sketch/entity-kind-unsupported`；不发明 `sketch/conic-degenerate` | ADR 2.3 |
| Slot 边界 | **不新增 Slot relation、不新增 `slotWidth` 尺寸/binding、不生成槽实体**；conic 只是未来 Slot 的可能输入曲线 | Owner 条件批准 |

### 3.2 切片表

| 切片 | 仓 | 文件/模块（公共精确；私有类别） | 改动 | 测试 | 风险/依赖 |
|---|---|---|---|---|---|
| **C13-S1** shared schema/sampler（默认 off） | public shared | `modeling/sketch-ir.ts`：header `:14-16`；kinds `:333-347`；`ConicEntityGeometry` + map `:680-696`；kind info `:742-787`；geometry keys `:1620-1643`；geometry validator `:1988-2206`；entity validator `:2354-2455`；v1/v2 代际门 `:3269-3370`；`parseSketchDefinitionV2` `:3947`；profile eligibility `:4715-4740`；B1 gates `:8590-8600`；`rpc/v2-fields.ts` 可写 kind `:605-612`；新增 `packages/shared/src/sketch/conic.ts` + `src/index.ts` 导出 | 加 `"conic"` kind/geometry/keys/kind-info/validator；v2 parser 接受、v1 (`paramsVersion:1`) 以 `sketch/unsupported-legacy-kind` 拒绝；v2 可写白名单加 conic（后端仍拒收=零写）；新增确定性采样/分类/rho 校验纯函数；B1 conic 保持 pending | shared：14 kinds 断言/全 kind round-trip、rho 边界/非有限/start=end、v1 拒收、v2 接受、IR 接受 conic、profile eligibility、sampler 已知点/rho=0.5 抛物线/对称/确定性；RPC parser conic 通过 | 契约变更：`modeling-contract-freeze.json`、`rpc-validator-freeze.json`、contract bundle；若同批 bump `interfaceVersion` 还需 `contract-freeze.json`；v2 写白名单加 conic 后，旧/未配对 backend 必须稳定拒收（已具备 `sketch/entity-kind-unsupported`）；不得把 Slot 一起加 |
| **C13-W1** web 工具（**已实现；默认构建不注册；build-time enforce 条件注册**） | public web | `tools/sketch/SketchConicTool.ts`（toolId `Sketch.Conic`）、`tools/sketch/sketch-conic-logic.ts`、`SketchCreateTool.registerSketchTools` 条件分支、两份单测；i18n zh/en；`ribbon/sketch-tools.ts`/`capabilities.ts` 仅含 A-01 清理/注释，capability 未翻 | 3 点 start→end→control + rho 默认 0.5；**第三击进入 confirming**（保留三点、预览锁候选 rho、Enter 提交；非法 rho 保留锚点并本地化报错）；PrimitiveTool 标准 Dynamics 预览（shared `sampleConic`）+ 虚线控制多边形；一次 v2 `applyV2Edit` 单 `createEntity`；服务端 idMap；start=end/control 重合/共线/非有限 fail-closed 零写；取消零写；需 `VITE_SKETCH_V2_MODE≠off` + `VITE_SKETCH_V2_EDITOR=enforce` + 活动 v2 design；`registerSketchTools` **仅**在 build-time `VITE_SKETCH_V2_EDITOR=enforce` 且 `VITE_SKETCH_V2_MODE≠off` 时注册，默认构建不注册；capability gated | 目标 74/74；web 216 files / 3652 tests PASS；`tsc --noEmit`/`typecheck:e2e`/eslint PASS；**隔离真栈 UI 2/2 × flag-off/flag-on（确认流程、写目标切换、右键退出、两步/one-undo）**；2026-12-09 gated registration：目标 37/37、相邻 116/116、页面 110/110、web 全量/构建见证据 | **待**：产品启用/CCB（gated registration 已完成，非启用）；one-undo 默认 off；post-create rho 编辑/regenerate 仍后置；不得用 v1 DTO/legacy 写 conic；不得宣称产品启用或 C13 完成 |
| **C13-B1** 私有 backend 设计接线 | private backend | v2 设计编辑批次、设计服务/迁移门、v2 RPC 映射（模块类别） | 编辑白名单加 conic；start/end/control 顶点推导与 idMap；改/删/被引用保护；移除 `SKETCH_CONIC_PENDING`/`NR/conic` 门（仅在私有 C13 切片、默认 off）；migration gates 更新 | 私有：设计编辑/持久化/ID/删除保护/迁移门/Abort 零写；solver 未支持时仍零写 | 只在私有 C13 切片做；不得与 Slot 一起；日志/证据不入公共仓 |
| **C13-B2** 私有 backend conic 求解（长杆） | private backend | v2 solver worker 实体/约束映射、solved geometry（模块类别） | 支持 conic 实体；solved conic geometry=同一 rational quadratic（或确定性采样表示）；DOF/status/失败；**必须新增 solver capability/spike/conformance**，不得用 cubic/折线冒充 | 私有：conic 分类/端点/rho/确定性/DOF/失败/取消；conformance 向量；与 profile 采样一致 | 当前 worker 仅 point/line/circle/arc；这是 C13 端到端的真正阻塞；GPL/许可边界不变 |
| **C13-B3** 私有 backend profile/Region/output | private backend | profile 提取、Region/输出 producer（模块类别） | conic 采样入 profile；开放不成 Region；闭合链/自交/嵌套/面积失败语义；输出 receipt 精确覆盖 conic；RegionId 稳定；冷开 | 私有：profile 提取/Region/输出/冷开/迁移 fixture；公共共享 sampler 对拍 | 与 B2 顺序依赖；输出失败不得反转设计提交 |
| **C13-E1** 端到端/证据（不在默认 off 切片） | all | v2 e2e + 几何 oracle + CCB | 创建/编辑/求解/输出/冷开/undo/invalid rho 零写；v1 旧客户端 fail-closed | 真栈 `sketch-v2` e2e + E4 oracle + E5 失败/undo/冷开 | 需 SK-C13 error/非法 rho/退化裁决；无 accepted 不得 F；无 v2 显示不得宣称 UI 完成 |

### 3.3 C13 profile / Region / 下游

- conic `profileEligibleByKind=true`、`profileReason="normalCurve"`、`closedByKind=false`；
  只有与其他曲线按顶点身份闭合成链才参与 Region；不得按显示容差猜测闭合。
- Region 选择仍 ID-first；无 area/index/nearest fallback。
- 下游 feature/BOM/export/assembly/AI 消费 `consumeSketchOutput`；conic 未 solved 或 output
  unsupported 时 fail-closed，不静默降级为 bezier/polyline。
- 删除保护：被约束/尺寸/RegionRef 引用的 conic 不得静默删除；`sketch/entity-in-use`。

### 3.4 Slot 边界（硬）

本计划**不**新增：
`SketchSlotRelation`、`editRelations`、`slotWidth` dimension/binding、relation-owned 生成实体、
`centerlineGroups`、`widthMode`、`cap`；不把 conic 当 Slot primitive。任何 Slot 工作需
`ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT` + `SK-C21` live + 单独 ADR/CCB。

---

## 4. 实施顺序、并行与文件冲突

### 4.1 建议顺序

```text
K10-S1 shared 契约（normal 目标策略；已完成，默认 off）
  └─► K10-V2（Owner 2026-12-08 唯一路线）
        ├─► v2 fitSpline 实体 + normal 映射（私有 backend）
        ├─► v2 显示/拾取 + 工具（public；不用 v1 updateSketch）
        └─► K10-E1 启用 + 真栈 e2e + CCB
      （K10-B1 v1 / K10-W1 v1 工具：REJECTED，不执行）
        （可与 C13 共享 v2 显示前置）

C13-S1 shared conic schema/sampler（在 K10-S1 触及 sketch-ir.ts 之后）
  ├─► C13-W1 web 工具（阻塞：v2 显示/拾取）
  ├─► C13-B1 私有 backend 设计接线（solver 未支持时仍零写）
  │     ├─► C13-B2 私有 solver conic capability/conformance（长杆）
  │     └─► C13-B3 私有 profile/Region/output
  └─► C13-E1 端到端/证据/CCB
```

### 4.2 并行性

| 可并行 | 条件 |
|---|---|
| K10-V2 的 v2 显示/拾取与私有 backend | K10-S1 合并后；web 与私有仓独立 |
| C13-S1 与 K10-V2 的 shared 改动 | **不**与 K10-S1 同分支并行改 `sketch-ir.ts`；K10-S1 先落地 |
| C13-B2/B3 与 C13-S1 | 私有 solver 工作可先做 prototype/spike，但产品接线依赖 shared conic schema |
| K10 与 C13 的 web 测试/文案 | 会同时改 `capabilities.ts`、`sketch-tools.ts`、i18n；建议顺序合入，避免冲突 |

### 4.3 冲突热点

- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`：K10 目标策略与 C13 kind/validator 同文件。
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`：C13 可写 kind；K10 若加 v2 失败码也会触及。
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`、`ribbon/sketch-tools.ts`、
  `common/i18n/locales/*/part-studio.json`：两者都会改。
- freeze manifests：`contract-freeze.json`、`modeling-contract-freeze.json`、
  `rpc-validator-freeze.json`、`docs/contracts/contract-bundle.json` 必须同批更新，不能部分合并。
- 私有 backend：K10 normal 映射与 C13 conic 实体/求解会同时触及 solver worker 与求解映射；
  顺序实现并共享 conformance 基建。

---

## 5. 现在可写 vs 必须等待

| 现在可写（公共、默认 off） | 必须等私有仓/ADR/证据 |
|---|---|
| **K10-S1**：v1 `SketchConstraintDto.kind` + v2 normal 目标策略 + 单测 + freeze/bundle | K10 端到端求解（v1/v2）；K10 error/undo/conflict live；产品启用/CCB |
| **K10-W1**：normal 槽形/文案/glyph 映射/工具类（不注册）+ 单测 | 工具注册与 capability 翻转（K10-E1） |
| **C13-S1**：conic kind/geometry/validator/v1 代际门/v2 可写白名单/sampler + 单测 + freeze/bundle | C13 私有设计接线（B1）、solver（B2）、profile/output（B3）；v2 显示/拾取（W1 前置）；SK-C13 退化裁决；CCB |
| 文档：本计划、能力账本/冻结矩阵的状态注记（只在实现 PR 同批） | 任何 `F`/accepted/full 声明；Slot/G2/G3/Text |

**关键判断**：K10 的公共侧可独立合并但“不可用”；C13 的公共侧只能完成 schema/sampler，
**没有 v2 显示/拾取前不能实现诚实可用的 UI**，没有 solver conic 前不能实现端到端。

实现 PR 同批必须更新：`docs/architecture/INTERFACE-FREEZE-MATRIX.md`（版本列车）、
能力账本/Parity 矩阵（仅在实际启用/证据变化时，不得把 gated 写成 full）、
`docs/README.md` 索引与本计划状态回写；本计划本身不更新这些文件。

---

## 6. 测试与验收命令

### 6.1 公共单测/构建（按依赖顺序）

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @luban-cad/shared run test
corepack pnpm@10 --filter @luban-cad/viewer run build
corepack pnpm@10 --filter @luban-cad/viewer run test
corepack pnpm@10 --filter @luban-cad/web run test
corepack pnpm@10 --filter @luban-cad/web run build
```

定向：

```bash
cd luban-cad/packages/shared && corepack pnpm@10 vitest run src/modeling/sketch-ir.test.ts src/modeling/sketch-v2.test.ts src/rpc/sketch-v2-rpc.test.ts
cd luban-cad/apps/web && corepack pnpm@10 vitest run src/modules/part-studio/test/SketchAddConstraintTool.test.ts src/modules/part-studio/test/sketch-constraint-glyphs.test.ts
cd luban-cad/packages/viewer && corepack pnpm@10 vitest run src/viewport/test/sketch-constraint-glyphs-decoration.test.ts
```

### 6.2 契约冻结/bundle 门

```bash
node scripts/check-contract-freeze.mjs
node scripts/check-modeling-freeze.mjs
node scripts/check-rpc-validator-freeze.mjs
node scripts/check-contract-bundle.mjs --mode ci
```

K10-S1（K10-V1 路线）会改 RPC 接口导出面（需 bump/更新 `contract-freeze.json` + bundle）；
C13-S1 会改 `sketch-ir.ts` 导出面与 `v2-fields.ts` 实现（需更新 modeling/rpc-validator freeze + bundle；
若同批 bump `interfaceVersion` 还需 `contract-freeze.json`）。
不得只改 manifest 掩盖未配对变更。

### 6.3 真栈 e2e

- K10（v1 启用后）：`cd luban-cad/apps/web && npx playwright test e2e/sketch-normal.spec.ts`
  （需真实栈；成功/非法选择/无共享点/一次 undo/冷开/ capability gated 负例）。
- C13（v2，需私有 fixture/栈）：
  `powershell -NoProfile -File scripts/e2e-sketch-v2.ps1 -OutputMode enforce`
  或扩展 `e2e/sketch-v2-rpc.spec.ts` 的 conic 批次；必须包含 rho 默认 0.5、非法 rho 零写、
  create/edit/delete/undo/冷开、solved receipt、output/Region（若 B2/B3 完成）。
- 不得以 jsdom-only/单测宣称端到端。

### 6.4 私有 backend（仓外；由私有仓脚本执行）

- v1：solver 单测 + StandaloneDb/FeatureOp 写-undo-冷开 + 全量 backend 回归。
- v2：solver worker/port 单测、设计批次/持久化、profile/output、migration gate、
  RPC sketchV2、隔离真栈 e2e；结果只回传脱敏结论/指针，不写入公共仓。

---

## 7. 回滚

| 场景 | 回滚 |
|---|---|
| K10/C13 默认 off | capability 保持 gated、工具不注册；v2 flags 默认 off；零产品行为 |
| K10 已启用出问题 | 先翻回 `sketchNormal: 'gated'` 并取消注册；已持久 normal 约束**保留**，新 backend 仍可读/求解；旧 backend 不支持时该草图 fail-closed（`sketch/unknown-constraint-kind`/unsupported），**不得删除数据或静默移除约束** |
| C13 已启用出问题 | 关闭 conic 写/工具/能力；已持久 conic 保留只读；新 shared 可读，旧客户端按 unknown kind fail-closed；**不降级为 bezier/polyline、不删数据、不 schema downgrade** |
| Slot | 本计划无 Slot 代码；如未来实现，按 relation ADR 的 flag/回滚，不把 relation 展开为独立几何副本 |
| 契约 freeze | 版本、manifest、bundle 同批回滚；不得单改 hash。旧客户端 fail-closed 跨代读取。 |

---

## 8. 风险与开放问题

### 8.1 主要风险

1. **K10 v1 vs v2 路线**：v1 是当前唯一可端到端的最小切片，但属 legacy 管道；v2 是目标架构，
   但当前 worker 不支持 fitSpline 实体且 v2 无曲线显示/拾取。必须由 Owner/ARB 选路线，
   不能两套同时写。
2. **K10 求解语义未证**：line+spline 的“共享端点/法向点”选择语义未采集；helper 约束组需
   solver review/conformance；不得用 fake tangent/近似。
3. **C13 solver 是长杆**：当前 worker 只支持 point/line/circle/arc；conic 求解是新能力，
   不能靠 cubic/折线冒充；需要 capability/spike/conformance。
4. **C13 UI 前置缺失**：v2 设计无曲线显示/拾取；Conic 工具即使写成功也不可见；ADR 影响面
   未列此项，必须在实现前补。
5. **rho/退化裁决冲突**：ADR 要求退化 fail-closed；live 记录退化创建成功但子情况未区分；
   未裁决前不得宣称 1:1/full。
6. **契约/版本/配对**：K10 v1 DTO、C13 kind/可写白名单会触发 contract/modeling/rpc-validator
   freeze 与 bundle；必须 bump + 双端同发布，默认 off。
7. **许可**：solver artifact/GPL 边界（X-08/C4）不变；本计划不构成许可结论。
8. **Slot 混入**：C13 与 Slot 必须在 schema/relation/测试上隔离，测试需显式断言无 slot 字段/行为。

### 8.2 开放问题（需 Owner/ARB/私有 solver 评审）

1. K10 第一切片是否只做 line+fitSpline，还是同时支持 line+arc/circle？line+plane 的
   external/平面 binding 何时解冻？
2. K10 是否接受“必须有共享端点/coincidence”作为第一切片硬规则？Onshape 是否自动创建？
3. ~~K10 v1 是否作为正式 interim（当前产品面）还是只做 v2（目标架构）？~~
   **已决（Owner 2026-12-08）：只做 K10-V2；v1 DTO/路线不执行。**
4. C13 退化/共线在创建期 fail-closed，还是创建允许、profile/Region 期 fail-closed？
5. C13 rho 是否允许尺寸/表达式？第一切片按普通数值（默认 0.5）处理。
6. C13 solver 表示：solved geometry 保存 rational quadratic 参数，还是确定性采样？
   必须与 profile/Region 和设计 hash 一致。
7. K10/C13 的 capability descriptor/projection 是否进入第一切片，还是先用静态 gated +
   现有 flags？ADR 的 descriptor 是后续实现。
8. 版本列车：1.90.0 是否同时承载 K10 与 C13，还是各自 bump？

---

## 8.3 实施状态（2026-12-08，追加）

- **C13-S1 / K10-S1 已实现（shared，默认 off）**：
  - `SKETCH_ENTITY_KINDS` 13→14，新增 `conic`；v2 parser 接受、v1 拒绝；
    `SKETCH_B1_IMPLEMENTATION_GATES.conic` 仍 `pending`；v2 可写白名单加 conic。
  - 新增 `packages/shared/src/sketch/conic.ts`：rational quadratic sampler、
    rho 校验（0<rho<1，默认 0.5）、分类、退化标记。
  - Normal 目标策略（v2 only）：恰 2 个 entity binding，line + fitSpline，顺序不限；
    拒绝 line+line/vertex/origin/external；未改 v1 `SketchConstraintDto`。
  - shared 测试：53 files / 1843 tests PASS；build/lint PASS。
  - freeze/bundle 已按仓库脚本更新；注意：改动前 HEAD 上 `modeling-freeze` 与
    `contract-bundle` 已存在既有漂移，本次更新同时吸收该漂移，需评审确认。
- **K10 路线**：Owner 2026-12-08 选择 **v2 目标路线**（K10-V2）；不做 v1 DTO normal。
- **C13-B2a/B1/B3a 已实现（私有 backend，默认 off）**：conic 三 point 求解 +
  shared sampler 重建；设计白名单/顶点推导/idMap/删除保护；开放 wire profile +
  提取器 v2（conic 采样 65 点；闭环/退化 fail-closed）。私有 12 files / 317 tests
  PASS；native worker smoke（rho=0.5）PASS；`tsc --noEmit`/eslint changed files PASS。
- **仍未实现（截至 2026-12-08 本节）**：v2 web 显示/拾取、C13-W1 工具、真栈产品
  e2e/CCB；闭环 Region 仍 fail-closed（shared-vertex/merge 编辑 op 缺失）；
  conic 实体级约束/rho 尺寸/表达式仍 unsupported。**2026-12-09 更新见 §8.5**：
  B01 显示/拾取与 C13-W1 工具已实现（默认构建不注册；build-time enforce
  条件注册已实现，非产品启用），其余项仍开放。
- **下一步**：C13 产品启用/CCB；K10 fitSpline A/B/C + A1/A2 Owner 决策；
  C20/K14/K15 仍受 C2/C3/C5 阻塞。

## 8.4 私有 backend 可行性审计结论（2026-12-08，脱敏）

- **K10-V2 fitSpline：当前不可精确映射（spike 后修订）**。shared `fitSpline`
  只存拟合点/closed/可选端点导数，不存控制点/阶次/节点；legacy solver 唯一
  spline 是四句柄三次 Bézier。通用 N 点 fitSpline 无精确映射；4 点也不能解决
  问题。**2026-12-09 test-only spike 证明**：B（2 端点+双导数 Hermite）可精确
  用 conic 式 derived-curve 映射（只解 fitPoint 顶点，再重建 Hermite），不需要
  legacy CUBIC 的移动 handle；A（通用 N 点）可精确但需 shared 语义冻结，且
  natural Normal 需 v2-native 解析导数方程。K10 仍 gated，A/B/C 待 Owner/ARB；
  证据 `K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`。**不得用 cubic/
  折线/chord 切向冒充**。
- **C13 conic：第一切片可行**。conic 由 start/control/end + rho 唯一确定、无内部
  DOF；dispatcher 可映射为三个 point，solved geometry 由解后三点 + rho 重建，
  boundary 由 shared `sampleConic` 派生。第一切片只允许绑定 conic 顶点；绑定
  conic 实体的约束 fail-closed。
- **C13 设计/profile/output：部分可行**。白名单/顶点推导/结构门/profile 开放
  wire/output coverage 可先做；**闭环 Region 生产仍 fail-closed**：v2 编辑 op
  无共享顶点/合并能力，且生产 dispatcher 对共享 vertex ID 会产生重复 solved
  vertex 行。**2026-12-09 test-only spike 细化**：现有 schema 已能表达
  attach/merge 终态；本地 planner/共享 assembler 可形成闭环；生产缺口是
  allocator collision、5 行/3 ID duplicate-id、port last-wins 与 shared-aware
  delete/update。需 shared-vertex/merge op + IR/result lineage + CCB；单 conic
  开放 wire 不受影响。证据
  `C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`。
- **最小可开工**：C13-B2a（dispatcher conic 顶点派生曲线）→ C13-B1（设计接线）→
  C13-B3a（开放 wire profile/output）→ C13-E1（隔离真栈）。全部默认 off。
- **必须等 spike/ADR/CCB**：K10 fitSpline 求值语义与 Normal conformance；
  shared-vertex/merge 编辑 op；v2 显示/拾取扩展与产品启用（B01 S0/S1/S2 已完成，
  默认 off）；产品启用/配对发布。
- **C13 隔离真栈 e2e（2026-12-08）**：**193/193 checks PASS**（create/update/
  rho=0.3/0.7、非法 rho/start=end 零写、conic 实体约束 unsupported 零写、共线
  退化不产 Region、删除保护、delete+undo、冷开/重开、output 开放 conic wire、
  顶点 fix）。关键阻塞：
  1. ~~enforce output 模式下每次设计写产生第二个 output 事务，一次 undo 只撤
     output、设计需第二次 undo；需 undo 组/事务分组决策。~~
     **2026-12-09 已实现（默认 off）**：新 flag `SKETCH_V2_OUTPUT_UNDO_GROUP`
     （off/on，缺省 off；非法值 fail-closed）仅在 output enforce 时把 design
     commit + output 包进一个 `beginMultiTxnOperation`/`endMultiTxnOperation`；
     flag off 保持原两事务且零 begin/end。隔离真栈：on **195 checks PASS，
     undoCount=1**；off baseline **194 checks PASS，undoCount=2**；W1 UI 真栈
     flag-on 一次 undo/redo 同步覆盖 design+output。产品默认 off，启用/CCB
     另决。证据：`V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md`。
  2. ~~生产默认 `LUBAN_SOLVER_MODE=worker` 下 v1 运行时 solver 身份与 v2 conic
     端口校验不一致，`applySketchEdit` 返回 `sketch/solver-unavailable`；e2e 在
     隔离栈用 in-process 执行，产品启用前须修复身份契约或正式决策。~~
     **2026-12-09 已修**：根因是 v1 缓存身份后缀 `+worker-v1` 被误用作 v2
     握手期望；已剥离精确后缀用于 v2 端口/回执/seed，v1 缓存键不变。私有回归
     9/9 + 全量 4229 pass；隔离真栈改为 `LUBAN_SOLVER_MODE=worker` 后
     **193/193 checks PASS，0 solver-unavailable**。仍待 Owner/CCB 确认 v2
     回执是否记录基础身份（当前实现）还是保留进程边界标记。
  3. `RPC_V2_FIELDS_MODE=enforce` 是 v2 草图发现必要条件；环境清单需补。
  4. 闭环 conic Region 仍受 shared-vertex/merge ADR 阻塞。
  5. 产品未启用；默认 off/CCB/配对发布未做。

## 8.5 B01 显示/拾取与 C13-W1 工具状态（2026-12-09，追加）

- **B01 v2 显示/拾取 S0/S1/S2 已实现（默认 off）**：严格消费 v2
  `getSketchDesign`，不读 v1 DTO；只读、零写；曲线/顶点显示与稳定 `lbid_`
  拾取；v1 overlay 不挂载。隔离真栈 `sketch-v2-display.spec.ts` **2/2 PASS ×3**
  （line/circle/arc/conic 可见、稳定拾取、conic vertex PersistentRef、失败路径、
  零写）；web 214 files / 3575 tests、viewer 20 files / 217 tests PASS；证据
  `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`。范围仅 S0/S1/S2；
  solved/Region/glyph/tools 另算。
- **C13-W1 `Sketch.Conic` 工具已实现（默认构建不注册；build-time enforce 条件注册）**：
  - 3 点击 start→end→control；**第三击进入 confirming**（锚点保留、预览锁定、
    Enter 提交），rho 默认 0.5，确认阶段仍可十进制输入/Backspace，非法值不
    clamp/不替换；PrimitiveTool 标准 Dynamics 预览（shared `sampleConic`）+
    虚线控制多边形；取点统一 `pickSketchPlaneLocal`。
  - 提交只经 v2 `applyV2Edit` **一次** `createEntity` conic 批次；持久
    entity/start/end/control 顶点与 idMap 只来自服务端；无 v1
    `applyUpdate`/`updateSketch` 回退。
  - fail-closed（零写）：非法 rho 确认时保留三点并本地化报错；非有限点、
    start=end、control 重合/共线退化取消本轮；取消（右键/Esc/双击）只清本地
    锚点。
  - 前置门：`VITE_SKETCH_V2_MODE≠off`、`VITE_SKETCH_V2_EDITOR=enforce`、活动
    v2 design 在场；post-install 不满足即退出。
  - `registerSketchTools` **只在 build-time `VITE_SKETCH_V2_EDITOR=enforce` 且
    `VITE_SKETCH_V2_MODE≠off` 时注册**（Owner 2026-12-09 D-C13-1 B 条件注册；
    默认构建不注册）；`sketchConic` capability 仍 `gated`；注册≠能力启用。
    证据 `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md`。
  - 测试：目标 74/74 PASS；web 216 files / 3652 tests PASS；shared 1844 PASS；
    `tsc --noEmit`、`typecheck:e2e`、eslint changed files PASS。
  - **隔离真栈 UI e2e（test-only 注册）2/2 × flag-off/flag-on PASS**：
    3 点击→confirming（anchors=3、rho 0.3）、Enter 一次 `createEntity`、4 条
    idMap、生产显示；非法 rho 保留三点、start=end/取消/右键退出/写目标切换零写；
    flag-off 2 undo/2 redo、flag-on 1 undo/redo；v1 overlay 0。
  - **UI one-undo（隔离 flag on）PASS**：一次 Ctrl+Z 同撤 design+output、一次
    Ctrl+Y 同恢复；flag-off UI **两步 undo baseline PASS**（2 undo/2 redo）。
    证据 `V2-C13-W1-UI-E2E-EVIDENCE-2026-12-09.md`。**不是产品注册/capability
    翻转。**
- **独立审查发现的注册前阻塞（2026-12-09）**：
  1. `useSketchSystem.applyV2Edit` 把 canonical `design.sketchId`（`lbid_`）与
     store `activeSketchId`（元素 id `0x…`）直接比较，真实提交恒为
     `web-sketch-v2-editor/design-not-v2`；W1 单测 fake 绕过该 seam，故未暴露。
     **已修复并真栈验证**：改比 `designView.activeSketchId`，保留 undefined
     fail-closed；RPC 寻址/idMap 不变；回归 25 PASS；W1 真栈 2/2 PASS。
  2. ~~工具启动后切换草图未 pin 起始 sketch/plane，存在把旧平面坐标写入新草图
     的风险。~~ **已修复**：post-install pin 草图元素 id，提交只用 pinned id；
     切换即 fail-closed 零写并退出；单测 + 隔离真栈 store 切换零写 PASS。
  3. ~~v2 模式没有右键“退出工具”入口。~~ **已修复**：`CanvasContextMenu` 在
     v2 active tool 时前置「退出 <工具>」（复用 live 文案/toolAdmin exitTool；
     不复活 v1 picker）；菜单单测 PASS；真栈右键菜单项未单独验证。
  4. rho 后置编辑/退化创建语义仍待 Owner V2-C06；当前实现按已批准切片在第三次
     点击提交，非法 rho 失败会丢失已选三点，不得宣称 1:1。
- **仍未完成（W1/C13）**：产品启用与 capability 翻转（gated registration 已
  实现，仍非产品启用；需产品启用门/CCB）；
  one-undo flag 已实现但**默认 off**，产品启用待 CCB（§8.4 阻塞 1）；闭环 conic
  Region（shared-vertex/merge ADR）；conic 实体级约束/rho 尺寸/表达式；
  真栈产品 UI/CCB/配对发布。**不得宣称 C13 完成、UI 完成、1:1 或产品启用。**

## 8.6 K10 fitSpline spike + A1 实现状态（2026-12-09，追加）

- **Owner 选 A1**；test-only spike 证明 B Hermite 精确/derived-curve、A 通用
  N 点可精确（A1 solver 友好）；natural N>2 Normal 需 v2-native 解析导数方程。
- **A1 第一实现切片（默认 off）**：shared cubic C2/uniform/natural/clamped/
  open evaluator/sampler/descriptor；私有 fitPoint derived-curve mapping、每
  vertex 一行、deterministic lineage；clamped、natural N=2 与 **natural N>2
  exact 解析方程/Jacobian** 精确；方向/位置耦合 line fail-closed；shared
  vertex 拒绝。shared 1877、web 3660 PASS；私有 targeted 90 PASS（stale spike
  tests 清理中）；无 RPC/schema/IR/native 变更。
- 生产 factory/dispatcher 未启用；K10 仍 gated。证据：
  `K10-FITSPLINE-CAPABILITY-SPIKE-EVIDENCE-2026-12-09.md`、
  `K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。
- **v2 web 工具/glyph（默认 off/未注册）**：`Sketch.FitSpline` 多点创建、
  `Sketch.Constraint.Normal` 显式端点关系 + A1 analytic tangent（含 natural
  N>2）、viewer 独立 `normal` glyph；web targeted 88、viewer 218、web full
  3748 PASS；真栈 pointer/undo/冷开未跑。
- **仍待**：natural N>2 web follow-up、A2、worker conformance/真栈、
  shared-vertex、耦合 line 系统、ADR/CCB。**不得宣称 K10 产品实现。**

## 8.7 C13 closed Region/shared-vertex spike + default-off 切片（2026-12-09）

- test-only spike：`createEntity.vertexAttachments` + `mergeVertices` 终态可由
  现有 schema 表达；planner/binding/tombstone/closed assembler 可行；生产缺口
  精确定位（allocator collision、5 行/3 ID、port last-wins、shared-aware
  delete/update）。
- **default-off 生产切片已实现**：shared attach/merge strict ops；私有
  planner/merge/delete/update/lineage restamp/port owner-set/extractor v3/
  `SKETCH_V2_SHARED_VERTEX_REGIONS` 默认 off 的 closed conic+line gate。
  shared 1877、关键私有 151、web 3660 PASS；生产默认仍 fail-closed。
- **2026-12-09 工作树已闭合**：`interfaceVersion` **1.90.0**（SK-C13 additive；
  CCB 未签字/未发布）、`contract-freeze`/`rpc-validator-freeze`/capability
  ledger/bundle 已按生成器重生成（`--mode ci` PASS；`--mode release` 仍因 dirty
  FAIL）。
- **2026-12-09 完成门切片**：显式 `transferVertexLineage` + 批次级共享顶点
  移动已实现（默认 off）；隔离真栈 **240/240**（closed Region/merge/move/
  transfer/undo+redo/cold reopen/零写），产品注册 UI e2e undo-on/baseline
  各 2/2；`interfaceVersion` 仍 1.90.0，freeze/bundle `--mode ci` PASS。
- **未闭合**：conic/fitSpline 包根导出独立 freeze（D2）、splitVertex（ADR 后置）、
  cross-feature PersistentRef preflight、shared-vertex drag/UI、capability/
  CCB/发布；O-14 提案未签字。
- 证据：`C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`、
  `C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。ADR 仍
  Draft。**不得宣称 Region 已产品实现。**

---

## 8.8 C13 conicRho 尺寸/实体约束状态（2026-12-09，追加）

- **rho 尺寸 default-off 已实现**：rho 仍是 geometry 单事实；dimension 为
  unitless ratio（0<rho<1、每 conic 一个、strict equality）；driving/driven；
  私有 solver 映射零 legacy 方程、零 DOF，由控制点+rho 重建 solved conic；
  web 只有未接线字段逻辑；entity-level conic 约束仍
  `sketch/unsupported-binding` fail-closed。
- 验证：shared 1882、web 3756、私有 targeted 182 PASS；freeze PASS；1.90.0
  scope 被 widen，CCB 必须签字或单独 bump；真栈未跑。
- 仍待：rho expressions/variable、entity-level 约束 live/ADR/solver、
  post-create rho UX、产品注册/CCB/发布。
- 证据：`C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md`。

---

## 9. 不宣称

- 不宣称本计划已全部批准/全部实现/已产品启用；不宣称 K10 或 C13 完成、full、1:1。
- 不宣称 conic/Normal 已端到端实现或已产品启用；shared 已加 conic v2 kind 且
  default off，Normal 只有目标策略，均未求解。
- 不宣称 Slot/Text/Relations/Intersection/Quadrant/G2/G3 已解锁或已实现。
- 不宣称 v2 显示/拾取/C13-W1 已产品启用、用户可达或已 full；B01 仅 S0/S1/S2
  默认 off；W1 仅 build-time enforce+v2≠off 的 gated registration（默认构建
  不注册、capability 仍 gated），不是产品启用；不宣称 W0 SK-K10/SK-C13 已
  accepted；accepted=0。
- 不把已通过的单测/真栈证据当作 accepted、完成或产品启用；本文件仍是 Proposed
  implementation plan。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。**
