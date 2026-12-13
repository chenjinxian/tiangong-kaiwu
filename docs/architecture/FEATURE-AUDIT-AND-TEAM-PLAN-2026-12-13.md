# 建模功能全面审计与团队开发工作包（2026-12-13）

> **状态：Proposed（Owner 2026-12-13 指令下的审计/派工草案）。**
> 依据 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)、
> 四份架构评审（[登记册](ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md)）与 [团队派工](PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)、[任务字典](../superpowers/specs/phase1-task-registry.json)。
> **不是实现授权、不是 CCB/ARB/QA 签字、不是发布**；未改产品代码、未 merge/push。
> 具体人员姓名由 Owner 填入；本文件只给槽位（19 slots）与工作包。

## 1. 审计口径

每个建模功能必须按 A–F 六项检查并重做，不得以“已有实现”免检：

| 项 | 内容 |
|---|---|
| **A 定义** | 单一 `FeatureDefinition`：params schema（条件/互斥/单位/表达式）、inputs（类型/过滤/基数/有序/optional/onMissingInput）、outputs（port/kind/cardinality/role/revision/bodySet）、evaluatorRef+version、form、AI spec、migrations、rowKind；**17 canonical definitions 与 22 legacy 名称读映射一致**（22/22 legacy 名称均有映射，canonical 定义 17/17） |
| **B 身份/引用** | bodyId/FaceRef/EdgeRef/RegionRef 等 canonical 持久引用；禁止 bodyKey/topologyId/regionIndex 进入新设计事实；旧形状只进 Legacy read |
| **C 历史/求值** | 一条 ordered history；InputEdge/OutputPort 持久化；base/idempotency/planDigest/receipt；preview=commit；一次事务；failure/disabled 零写；undo/journal/cursor 一致 |
| **D 内核/许可** | SolidKernel/求解器只经冻结接口；ACIS 仅 Modeler+Polyhedra；blocked-license fail-closed；native op/版本/证据 |
| **E Web/UI** | 一个 manifest-driven form/一个入口；无 v1/v2 分支；选择/预览/输出走 canonical refs；可写性来自 document capability |
| **F 证据** | 单测 + 契约/StandaloneDb + 真栈 E2/E3（触碰 iModel/RPC/native/schema/事务时）+ 独立 QA + 能力账本；未执行写“未执行” |

**当前事实**：22 个 `LubanFeatureType`（16 个已映射 F1 定义 + 6 个附加名称：5 个重复/变体名称 + `twistExtrude`）；manifest 21 条（缺 `twistExtrude`，字段为 `paramVersion:0`）；能力账本 136 行中 22 个特征族为 21 `partial` + 1 `planned`，无 `full`；FeatureDialog 约 9,245 行，主编辑仅 8 类；所有 manifest 条目单 `main` 输出、`risk:safe`。

**覆盖对账**：F1 33 = 16 个已映射定义 + 17 个未建模接口；22 个 legacy FeatureType = 16 + 6 个附加名称（5 个重复/变体 + twistExtrude）；按 DR-5 合并 5 个重复名称后为 **17 个 canonical definitions**（16 + twistExtrude），22 个 legacy 名称通过只读映射保留。

## 2. 22 个 FeatureType 审计/重做表

| # | Type | 路由结论 | 主要缺陷 | 重做类别 | 主/依赖槽位 |
|---:|---|---|---|---|---|
| 1 | extrude | 方向可复用；目标 op 未实现 | 多区域单 main、upTo* 部分、thin/surface/draft/第二方向受限、无 ports/bodySet | 复用+补全+多输出 | B2/B-101, N2/N-105, C4/C-040 |
| 2 | revolve | 方向可复用 | thin/surface/intersect、非世界轴 UI、多区域、axis 双代 | 复用+补全 | B2/B-102, N2/N-106, C4/C-040 |
| 3 | sweep | 方向可复用 | 路径连通/guide/twist/scale、多 profile、pathRef 双代 | 复用+补全 | B2/B-103, N2/N-107, C4/C-040 |
| 4 | loft | 方向可复用 | guide/端条件/连续性、多 contour、sectionRefs | 复用+补全 | B2/B-104, N2/N-108, C4/C-040 |
| 5 | booleanAdd | profile boolean 可组合 | operation 编码在类型；无 bodySet/ports；与 Subtract/Bodies 重复 | 合并+补全 | B2/B-105, N2/N-102, C4/C-041 |
| 6 | booleanSubtract | 同上 | 同上 | 合并+补全 | 同上 |
| 7 | booleanBodies | body 目标/工具 | 无 created/modified/consumed 映射、keep tools、bodySet 输出、consumption 血缘 | 重设计（bodySet） | B2/B-105, N2, C4/C-041, B1 |
| 8 | splitPart | 本质多 body 单 main | dual-side/face-driven、keep tools、无双输出/lineage | 重设计（多输出） | B2/B-106, N2/N-126, C4/C-041 |
| 9 | hole | 组合实现可用 | 螺纹/钻表、upToSurface/Vertex、起始面、mate axis、position QuerySpec、失败孔列表 | 复用+补全 | B2/B-107, N3/N-129, C4/C-041 |
| 10 | pattern | body 级 union | 无 instance identity/ports、skip/curve pattern、count 表达式、与 featurePattern 重复 | 重设计/合并 | B2/B-108, N2/N-105（如 native）, C4/C-042 |
| 11 | featurePattern | cache diff | 无持久 instance identity/树内插入/源增删/skip | 合并/重设计 | B2/B-108, C4/C-042, B1 |
| 12 | mirror | body 级 union 混 boolean | 无 new-body/多输出、instance identity、与 featureMirror 重复 | 重设计/合并 | B2/B-109, N3/N-C4（如 native）, C4/C-042 |
| 13 | featureMirror | cache diff | 无 instance path/源链状态/axis | 合并/重设计 | B2, C4/C-042, B1（无 native） |
| 14 | transform | native body transform 可用 | 7 模式、base point、component edit、shear、无 output identity | 复用+补全 | B2/B-110, N2/N-C4（如 native）, C4/C-042 |
| 15 | fillet | 内核 blend 可用 | full-round/variable/face blend/modifyFillet、12-edge 边界、per-edge 诊断、EdgeRefV2 | 复用+补全 | B2/B-111, N3/N-110-111, C4/C-043 |
| 16 | chamfer | 内核可用 | mode 0/4、face/edge 混合、per-edge UI、表达式 | 复用+补全 | B2/B-112, N3/N-113, C4/C-043 |
| 17 | shell | HollowFaces 可用 | closed hollow、per-face thickness、zero-punch、FaceRefV2 | 复用+补全 | B2/B-113, N3/N-114, C4/C-043 |
| 18 | draft | TaperFaces 单 body | 多 body/跨 body neutral、linear/midplane/parting line、MoveFace/Draft/directEdit 边界 | 复用+边界 ADR | B2/B-114, N3/N-127, C4/C-043 |
| 19 | moveFace | OffsetFaces 可用 | rotation/replace、reapply fillet、per-face UI、deleteFace 边界 | 复用+边界 ADR | B2/B-118, N3/N-117, C4/C-044 |
| 20 | faceExtrude | 应为 Extrude 变体 | 多 face/offset/draft、无入口、与 extrude 重复 | 并入 Extrude | B2/B-101, N2/N-105, C4/C-040 |
| 21 | cPlane | 无 ACIS，rowKind 应为 plane | 任意 face/edge ref、frame 编辑、表达式、无 plane port | 复用+rowKind | B2/B-146, C4, B1 |
| 22 | twistExtrude | **无产品链路**（manifest 缺失；shared 已有 `TwistExtrudeParams`） | 无 definition/B row/UI/evaluator/native op29；复用既有 params，不新建第二套 shared 契约 | 补 definition/B row/UI/evaluator/native | B2, N2, C4, C1 |

**合并建议**：faceExtrude → Extrude profile-source；mirror/featureMirror → mirror；pattern/featurePattern → pattern；booleanAdd/Subtract/Bodies → 一个 boolean definition + operation/scope 变体（共享 evaluator）。旧文档通过 Legacy read 映射，不保留旧写定义。

> **槽位口径**：表头“主/依赖槽位”同时列主槽位与 native 依赖；WP 主槽位以 §4 为准（pattern/mirror/transform 主 B2+C4，native 依赖 N3/N-C4 如需要；pattern 可用 N2/N-105；featureMirror 无 native；hole 的 N-129 属 N3）。

## 3. 17 个尚无 FeatureType 的 F1 接口（覆盖缺口；其中 5 个非 FeatureOp、1 个排除，11 个候选特征缺口）

| Interface | B/N | 许可/内核 | 决策 |
|---|---|---|---|
| thicken | B-116/N-116 | blocked-license | fail-closed；若立项需 type/manifest |
| enclose | B-145/N-109/132 | LICENSE-CHECK | 需 type/manifest 决策 |
| body_draft | B-148/N-127 | USE | 并入 draft 变体或新 type |
| rib | B-115/N-128 | USE | 新 type + manifest |
| face_blend | B-117/N-112 | USE | 新 type + manifest |
| external_thread | B-149/N-136 | blocked-license | fail-closed only |
| decal | B-C9 | 无 ACIS | 材质/外观，不是 FeatureOp |
| delete_part | B-018/B-C8 | 无 ACIS | 建模编辑，不是 FeatureOp |
| modify_fillet | B-121/N-110 | USE | 编辑 op vs 新 feature 决策 |
| delete_face | B-120/N-117 | LICENSE-CHECK/blocked-kernel | fail-closed；不建 type |
| move_boundary | 无 B id / N-117 候选 | LICENSE-CHECK | 登记缺口 |
| replace_face | B-119/N-117 | LICENSE-CHECK | 若立项加 type |
| helix | B-147/N-130 | LICENSE-CHECK | 若立项加 type |
| mate_connector | B-C10 | 无 ACIS | 配置/上下文对象，不是 FeatureOp |
| derived | B-125/B-C10 | 无 ACIS | 配置/派生工作流，不是 FeatureOp |
| composite_part | B-124/B-C10 | 无 ACIS | 配置/派生工作流 |
| add_custom_features | excluded | n/a | FeatureScript 排除，不暴露 |

## 4. 工作包（WP-FA）

| WP | 范围 | 主槽位 | 退出标准 |
|---|---|---|---|
| **WP-FA-0 特征平台** | 单一 FeatureDefinition + 生成链；**17/17 canonical definitions + 22 legacy 名称读映射**；definitionVersion/paramsSchemaVersion；output ports；form/AI/GS/opDsl 生成；命名/版本 | C1 + B1（跨 R1/R2） | 17/17 定义与 legacy 映射一致；无手写第二源 |
| **WP-FA-1 实体基础特征** | extrude/revolve/sweep/loft/boolean/split/hole | B2 + N2/N3 + C4 | 每特征 A–F；E2/E3；多输出/bodySet 正确 |
| **WP-FA-2 阵列/镜像/变换** | pattern/featurePattern/mirror/featureMirror/transform | B2 + N3（N-C4，如 native）/ C4 | 每特征 A–F；instance identity；变体合并 |
| **WP-FA-3 细节特征** | fillet/chamfer/shell/draft/rib/face blend/moveFace/replaceFace/deleteFace/modifyFillet/bodyDraft/thicken/externalThread | B2 + N3 + C4 | 每特征 A–F；许可 fail-closed |
| **WP-FA-4 基准/工具** | cPlane/helix/enclose | B2 + N2/N3 + C4 | 每特征 A–F；rowKind |
| **WP-FA-5 Face/Twist Extrude** | faceExtrude 并入 Extrude、twistExtrude 补链路（复用 TwistExtrudeParams） | B2 + N2 + C4 + C1 | 17/17 canonical；native op29；E2/E3 |
| **WP-FA-6 消费/undo** | canonical RegionRef/OutputPort、one undo、零写失败 | B1 + B3 + C4 + Q1 | E2/E3；无第二 undo |
| **WP-FA-7 Legacy 读/迁移** | 旧文档只读、无迁移、DTO 作用域 | B3 + C1 + C2 + H1 | X-41 读回归矩阵 |
| **WP-FA-8 证据/QA** | 每特征 E1/E2/E3、账本、独立签收 | Q1 | 无证据不升级 `partial/full` |

## 5. 19 槽位工作流（姓名由 Owner 填）

| 槽位 | 命名/重构工作流 | 功能审计/重做工作流 | 阶段 |
|---|---|---|---|
| A0 | 本 ADR/CCB breaking/外部消费者/回滚对/公私边界 | 架构门/功能审计签字（不写产品代码） | R0/R5 |
| N1 | native/SolidKernel 命名无版本后缀；provenance/账本 | 内核基线/许可/N-105 等证据 | R2 |
| N2 | native 契约语义名 | extrude/revolve/sweep/loft/boolean/enclose 内核证据 | R2 |
| N3 | 同上 | fillet/chamfer/shell/draft/rib/blend/moveFace/deleteFace/thread | R2 |
| N4 | solver-neutral/query 命名 | solver/query 输出消费 | R2 |
| B1 | backend 消费新 HistoryRow/query/expression/manifest；删 V2 别名 | WP-FA-0；history/undo | R2 |
| B2 | feature DTO 重命名；删 legacy selector 接受 | 26 个 feature row；WP-FA-1..5；补 twist/faceExtrude | R2 |
| B3 | sketch backend canonical；迁移决策；legacy 读 | WP-FA-7；sketch output/region 消费 | R2 |
| B4 | assembly 命名 | assembly 输出消费 | R2 |
| B5 | AI 工具由 manifest 生成、无 V2 | WP-FA-0 AI spec；HITL/FeatureOp | R2 |
| B6 | material backend 命名 | 无 feature type；decal B-019 | R2 |
| C1 | shared 重命名/拆 v2-fields/freeze/bundle/OpenAPI/naming lint | 17/17 canonical + 22 legacy 名称映射；删别名/legacy write selectors | R1/R5 |
| C2 | tree/read hooks 重命名；typed tabs；legacy-tabs 作用域 | WP-FA-7 UI；tree rows | R3 |
| C3 | SketchV2* 组件/文件/碰撞合并；删 mode flags | sketch UI；一个工具路径 | R3 |
| C4 | FeatureDialog/HoleDialog 去双代；每特征一个 dialog | 每特征 E2E/UI；WP-FA-1..5 | R3 |
| C5 | assembly/AI UI 命名 | 输出/AI UX | R3 |
| C6 | material/config UI 命名 | 无 | R3 |
| H1 | Hub typed tabs/read-only；X-41 回归；official iTwin v2 specs 保留 | WP-FA-7 文档生命周期 | R3/R4 |
| Q1 | naming lint；per-spec table；真栈 E2/E3；独立签收 | WP-FA-8；不自证 | R4/R5 |

**执行规则**：R0(A0/C1 决策/allowlist) → R1(C1 shared) → R2(B/N backend) → R3(C web) → R4(Q1+实现) → R5(A0/C1/Q1)；WP-FA-0 跨 R1/R2（C1 生成链 + B1 消费）；后端先于 web；同一文件单写者；跨仓 X 项配对；每阶段独立分支/评审/回滚。

## 6. 旧文档与兼容边界

- 允许：`LegacyDocumentRead`/`ReadOnlyDocument` 只读解码（旧 `getSketch`/`getFeatureTree`/DTO/area regions），X-41 回归矩阵。
- 禁止：旧写路径、旧求值器、迁移写 RPC/UI（除非 Owner 另批离线迁移）、双读/双写、V1/V2 命名。
- 旧文档显示若依赖已删求值器：采用冻结几何/cache 或多版本只读快照；不得恢复旧 evaluator 作为第二实现。

## 7. 验收与证据

- 每特征：A–F 六项证据、owner 签字、独立 QA；触碰 iModel/RPC/native/schema/事务必须真栈 E2/E3。
- 能力账本仅按证据升级；`partial` 不写成 `full`；`planned`/blocked 保持 fail-closed。
- 未执行/未采集必须写“未执行”；不得伪造 digest/SBOM/QA/签字。

## 8. 不宣称

- 不宣称任何 feature 已完成/full、架构已冻结、CCB/ARB/QA/Legal 已签或已发布。
- 不宣称旧文档迁移已批准、1.92 回滚对存在、2.0 配对产物已发布。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
