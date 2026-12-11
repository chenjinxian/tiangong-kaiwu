# 接口冻结矩阵（公开版）

- 日期：2026-11-04（2026-12-06 增补 Native PSBRep 2/38 baseline + runtime handshake、editor capability policy、core public op gate 行；N7-FIX 增补 core 非 op BRep 四入口握手与 19:28 workspace/dist-backend 替换事实；N8 关闭 X-29 并重生成 core-backend api report；N9C 仅 N3B narrow 真栈 PASS；2026-12-07 N7-FIX3 增补剩余 public core 非 op BRep 入口握手；X-07 仍 open；2026-12-07 R1 增补 `LubanFeatureRpcInterface` **1.88.0** additive v2 字段（ADR-MAP-16 DRAFT；不改方法/不新增 `resolveQuerySpec`；backend/web 未接线、未发布）；2026-12-07 R1-FIX 更正握手语义（1.88 backend 可服务 1.87 web，不声称精确匹配；记录 R2 应用层门）、新增 `src/rpc/v2-fields.ts` shared 校验入口与 opDsl/projectFeatureOp 修复；2026-12-07 DOCS-FINAL2 复核：branch HEAD=origin=06cb818307、已 push，契约门 ci/release 复跑 PASS，仍未 release；2026-12-07 增补持久拓扑 id cardinality（ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07：native op32/33/36 默认 Unique、`allowMultiple` 显式 Any，editor/backend 下游迁移已实现，未真栈/未发布）；2026-12-07 DOCS-X31 增补独立 RPC v2 validator freeze gate（冻结 `v2-fields.ts` 完整模块 token 流；X-31 关闭；不改本矩阵 contract-freeze/bundle 语义）；2026-12-08 SKETCH-V2-RPC 增补 `LubanFeatureRpcInterface` **1.89.0**（D-2026-12-08-06 / ADR-MAP-21 §10：additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`，严格 v2 DTO/validator，designHash 收紧；shared-only、default-off、未接 backend/web/真栈、未发布；Q-7 `resolveQuerySpec` 同 1.89.0 列车待其切片）；2026-12-08 Q-7-RPC 增补 `resolveQuerySpec` 已随同一 **1.89.0** 列车落地（ADR-MAP-17 Q7-A：唯一 additive 只读方法 `(iModelKey, request, sessionId)`，复用 Q-7 DTO/严格 parser，无第二 Query DTO、无 handler；shared-only/default-off、未接 backend/web/真栈、未冻结/未发布）；2026-12-10 增补 Native PSBRep baseline 2/38→2/39（additive op 38 `MeasureFaceMassProperties`；interfaceVersion 仍 2；旧 2/38 addon 被 exact-match 操作数握手拒绝；重建 2/39 addon 与公开 core 测试执行待下游回归））
- 性质：平台级接口治理基线；与 `docs/DEVELOPMENT-RULES.md`（待定稿）配套。
- 隐私/许可边界：**本文只列公开契约与冻结规则**。后端/原生/求解器的逐文件证据在私有
  backend 仓（仓外；文件路径不写入公开仓）；imodel-native 相关细节不得复制回公开仓。

---

## 1. 为什么要冻结

平台是多仓 + `link:` + 私有产物 + 原生内核/求解器的组合。以下任一漂移都会让“可撤销编辑、可重建几何、可发布栈”同时失效：

- 前端 `shared` 与后端 FeatureService 的 `FeatureOp`/DTO 不同步；
- `LubanCAD` schema / `params` JSON 形态变化但没有迁移；
- 原生 addon 的 `NativeLibrary.ts` 与 C++ 接口不同步；
- solver-neutral 接口只被单一实现验证；
- Hub REST 契约被本地简化实现带偏；
- IPC channel 名称冻结；RPC interfaceVersion 由 iTwin RPC 层做前后端版本兼容校验（`RpcInvocation` 兼容检查，见 §3 第 2 条 / 勘误 E8），双端发布门由 shared → backend → web 同批发布流程承担。

规则：**P0 接口未冻结/未版本化，不得新增依赖它的功能。**

---

## 2. 公开接口冻结矩阵

| 接口 | Owner | 当前版本/形态 | 冻结级别 | 变更流程 | 验收证据 |
|---|---|---|---|---|---|
| `LubanFeatureRpcInterface` | 平台/后端 | **1.89.0**；**v1.89（2026-12-08 D-2026-12-08-06 / ADR-MAP-21 §10；shared-only contract，default-off，未接 backend/web/真栈/未发布）additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`**（严格 v2 DTO/validator；`designHash` 收紧 `^sha256:[0-9a-f]{64}$`；legacy `getSketch`/`updateSketch` 不变；**Q-7 `resolveQuerySpec` 已随同一 1.89.0 列车落地**（ADR-MAP-17 Q7-A：唯一 additive 只读方法 `(iModelKey, request, sessionId)`；复用 Q-7 DTO/严格 parser；无第二 Query DTO、无 handler；default-off、未接 backend/web/真栈/未发布））；`FeatureOp` 12 种；Feature 类型 22 种（含 `draft`/`twistExtrude`；2026-11-26 勘误：D2 已补 `opDsl` 21/21，原记 20 种；wave 并入 `twistExtrude` 后 22 种）（+featurePattern/featureMirror/transform/splitPart/moveFace；faceExtrude/cPlane/hole 沿用）；v1.35 `insertSketch.projections` 草图→草图投影（ADR-0009 切片 1a）、v1.36 transform（ADR-0010 切片 1）、v1.37 `MirrorParams.planeLine` 任意平面（ADR-0011 切片 1）、v1.38 `TransformParams.scale/scaleOrigin` 均匀缩放（ADR-0010 切片 2）、v1.39 splitPart 单侧世界平面（ADR-0012 切片 1）、v1.40 `CPlaneParams.line/angleDeg` LINE_ANGLE（ADR-0013 切片 1）、v1.41 `MirrorParams.faceRef` 面镜像（ADR-0011 切片 2）、v1.42 moveFace 面偏移（ADR-0014 切片 1）、v1.43 `CPlaneParams.point` LINE_POINT（ADR-0013 切片 2）、v1.44 `CPlaneParams.threePoints` THREE_POINT（ADR-0013 切片 3）、v1.45 `TransformParams.scaleAxes` 非均匀缩放（ADR-0010 切片 3）、v1.46 `MoveFaceParams.distancesMm` 逐面距离（ADR-0014 切片 2）、v1.47 `FeatureMirrorParams` 特征级镜像（ADR-0011 切片 3）、v1.48 `MirrorParams.operation` 加入/移除/相交（ADR-0011 切片 2c）、v1.49 `FeaturePatternParams.centered` 居中线性阵列（ADR-0007 切片 6）、v1.50 `HoleParams.tipAngleDeg` 钻尖角 (0,180]（ADR-0006 切片 A5；缺省/180=平底）、v1.51 `ExtrudeParams.draftAngleDeg/draftPullDirection` 拔模（ADR-0005 Phase 4；仅 sketchId+blind）、v1.52 `ExtrudeParams.endFaceRef` + `endBound=upToSurface` 平行平面目标面（ADR-0005 Phase 5；后端动态解析面平面，非参数快照）、v1.53 `ExtrudeParams.bodyType/THIN + thinThicknessMm` 薄壁单侧（ADR-0005 Phase 6）＋同批实现 `endBound=upToNext` 最近平行面（无新字段）、v1.54 `ExtrudeParams.endOffsetMm/endOffsetOppositeDirection` upToSurface 偏移距离（ADR-0005 Phase 5 增补；仅 upToSurface）、v1.55 `ExtrudeParams.thinMidPlane` 薄壁中间平面（ADR-0005 Phase 6 增补；仅 THIN）、v1.56 `HoleParams.endBound=upToNext`（ADR-0006 切片 A6；孔轴最近平行面，支持多孔位逐位深度）、v1.57 `SketchConstraintDto.kind + "mirror"`（ADR-0004 增量；端点对/整线关于轴线镜像）、v1.58 `FeatureMirrorParams.sourceFeatureIds` 多源特征镜像（ADR-0011 切片 4；与单源恰一）、v1.59 `FeaturePatternParams.sourceFeatureIds` 多源特征阵列（ADR-0007 切片 9；与单源恰一）、v1.60 `ExtrudeParams.endVertexRef` + `endBound=upToVertex`（ADR-0005 Phase 7；草图顶点动态深度）、v1.61 `FeaturePatternParams.secondDirection` linear 第二方向网格（ADR-0007 切片 10；两方向总实例 ≤1000）、v1.62 `PatternParams.secondDirection` PART/body 线性第二方向（ADR-0007 切片 13；世界轴枚举，总实例 ≤1000）、v1.63 `PatternParams.oppositeDirection` 线性第一方向反向（ADR-0007 切片 14）、v1.64 `FaceExtrudeParams.startOffsetMm/draftAngleDeg/draftPullDirection` 起始面偏移/拔模（ADR-0016 A1/A2/A3/A4：A1 语义接线；A2 逐边解析壳体 tool 12/12 line、最终 Unite **20/20 line**、Bumper pre-fillet **657,764.787185 mm³**；A3 S10 `capFaceProfile` → faceExtrude + 起始面唯一匹配（ADD-only）；A4 Fillet 1 rb=3 oracle **16/16 = 实际选择**（底面 4 条 z=0 loop 尖边未选）、最终 **636,731.650 vs 636,731.499（+0.000024%）**、全 status=0/1 body/push+冷重开；旧 −0.374% 为审计 20 边回退多选底面 loop，已退役；A1/A2 已随 `backend-20261110`（shared 1.64.0）发布，私有 evidence 已固化；示例索引 Bumper 为第 18 例（私有 18 / 公开 strict 19）；generic resolver 12 边仍为独立 blocked-kernel）；v1.65 `FilletParams.targetBodyIds` + `FilletEdgeRef.bodyKey` 多目标 fillet 首切片（ADR-0015 B6.1）；v1.66 `FaceExtrudeParams.splitByLine` 单线 imprint 面切分 material/void + keepPoint（ADR-0006 D2）；v1.67 `FaceExtrudeParams.noOpEvidence` 源证据零变化 remove（仅 remove + 非空证据，非失败回退；ADR-0006 D2）、v1.68 `FeatureOp.insertFeature.targetBodyIds` 扩展 throughAll REMOVE extrude/hole 多目标（单特征行逐体求值 all-or-nothing；ADR-0015 B6.2）、v1.69 `LoftParams.sketchIds` 二元组→≥2 有序数组（多截面放样；BRepCore Loft 原生 N-profile，ADR-0019）、v1.70 `renameFeature`/`renameBody` RPC + `FeatureTreeEntry.name` + `RenameResult`（Onshape 树内联重命名；jsonProperties 元数据，无 schema 变更）、v1.71 `SketchConstraintDto.expression?` + `VariableDto`/`updateVariables`/`getVariables` + shared 纯表达式求值器（ADR-0020 草图表达式/Part Studio 变量 S1；schema additive 01.00.01）、v1.72 `VariableDto.type?/description?` + `collectVariableReferences`（ADR-0020 S3；缺省 type=length，后端按尺寸量纲校验变量类型；additive 兼容旧三字段载荷）、v1.73 `ExtrudeParams.distanceExpression?`（ADR-0020 S4a；仅 blind 深度，`distance` 保持必填物化快照；后端写/预览/updateVariables 物化，表达式随 params 持久化；shared→backend→web 同批，S4b 回显未触碰表达式）、v1.74 其他特征数值字段表达式（ADR-0020 S4c：`FilletParams.radiusExpression?`、`ShellParams.defaultDistanceExpression?`、`HoleParams.diameterExpression?/depthExpression?`（孔深仅 blind）、`ExtrudeParams.secondDirectionDistanceExpression?`（仅第二方向 blind）/`startOffsetExpression?`/`thinThicknessExpression?`/`draftAngleExpression?`、`RevolveParams.angleExpression?`（度书写→弧度物化，仅非 fullRevolve）；数值目标保持必填物化快照，后端 field-spec 泛化求值 + 物化后 schema 复验 + `updateVariables` 全键扫描；shell 表达式为有符号距离）、v1.75 表达式求值错误结构化（`ExpressionFailure.detail?: ExpressionErrorDetail` 17 种 locale-neutral 细节 + `attributedVariable`/`referenceChain`；`message` 逐字兼容；web 全部表达式错误点 zh/en 本地化，无 detail 时本地化兜底）、v1.76 线性阵列间距表达式（`PatternParams.spacingExpression?` 与 `FeaturePatternParams.spacingExpression?`；仅 kind=linear，`spacing` 保持必填物化快照且写/预览载荷须携带占位键，circular 显式拒收；第二方向/角度/count 表达式不在列）、v1.77 倒角数值字段表达式（`ChamferParams.values1Expression?/values2Expression?`；仅标量目标、mode 1/2/3；mode 2 values2 为 length、mode 3 为 angleRadFromDeg（度→弧度）；mode 0/4 与数组目标显式拒收）、v1.78 孔特殊样式表达式（`HoleParams.counterboreDiameterExpression?/counterboreDepthExpression?`（仅 counterbore，length）、`countersinkDiameterExpression?`（仅 countersink，length）、`countersinkAngleExpression?`（仅 countersink，angleDeg 度）；数值目标保持物化快照，样式不适用显式拒收；tipAngle 不接）、v1.79 阵列第二方向间距表达式（嵌套 `PatternSecondDirection.spacingExpression?`/`FeaturePatternSecondDirection.spacingExpression?`；目标 secondDirection.spacing，length，占位必需；与顶层第一方向同名键按路径区分；物化保留 count/centered/axis）、v1.80 环形阵列角度表达式（`PatternParams.angleExpression?`/`FeaturePatternParams.angleExpression?`；仅 circular、kind angleDeg 度、angle 占位必需；linear 携带拒收；count 表达式不支持）、v1.81 `SketchConstraintDto.kind + "symmetric"`（ADR-0022 S1；refs 恰 3=[实体A,实体B,轴线 line]，A/B 同型 point/line/arc/spline；后端复用 SLVS_C_SYMMETRIC_LINE）、v1.82 独立拔模特征 `draft`（ADR-0021 / AX-01，TaperFaces；`DraftParams` 面集+中性面+拉方向+角度，面集相对中性面沿轴拔模，中性面须为上游平面面）、v1.83 `SketchConstraintDto.kind + "slotWidth"` + `slotMode: "concentric"|"ring"`（ADR-0023；concentric refs=[中线圆/弧,内,外]、value=径向宽度；ring refs=[N 中线(line),N 外边界,N 内边界]、value=槽宽；一个可见尺寸同时驱动两侧；后端 solver-neutral 补内部 parallel/有符号垂距/隐藏径向构造；旧后端遇未知 kind 明确拒收零变更）、v1.84 `slotWidth` ring 中线扩展 **line/arc、N≥2**（ADR-0022 §2.12 / ADR-0023 §2.4：线中线 parallel+有符号垂距 ±w/2；弧中线同心+隐藏径向构造径向间距 w/2（10 条内部方程）；闭合 line+arc 混合环槽与单毂分支链槽；旧全 line/N≥3 载荷不变；弧型 ring 被旧后端按类型门拒收零变更）、v1.85 草图外部引用 S1（AIRR `2026-11-21-sketch-external-references-airr.md`）：`SketchExternalRef` 单形态 interface → **三分支判别联合**（`sketchEntity` 旧形态逐字保留 / `bodyEdge` / `bodyFace`）、`SketchExternalRefKind`（project/projectEndpoint/pierce/intersect/silhouette）、`SketchExternalReferenceDto`（持久引用行：id/kind/source/entityIds/localEntityId/options/construction）、`SketchProjectionErrorCode`（14 码）+ `SketchProjectionErrorDto`/`SketchProjectionStatusDto`（读面 fail closed）、`SketchDto.externalRefs/projection`、`FeatureOp.insertSketch/updateSketch.externalRefs`（updateSketch 省略库内已有引用 → `projection-external-refs-omitted` 零变更）、`SketchProjectedMarker.refId/derivation`、`SketchProjectionRequest` 旧 `{sourceSketchId,sourceEntityId}` 与新 `{source}` 双分支。**TS 源码级不兼容**（联合窄化，消费者同批；JSON/运行时 additive）。S1 **bodyEdge**、S2 **PIERCE**、S3 **bodyFace**（平面面边界 `loops=outer|all`，外环/孔环逐边精确 line/arc/整圆，曲面/样条/椭圆整面拒收）通道已落地并真栈验收；INTERSECTED（S4a：精确面×平面切片 API 未暴露 → blocked-kernel）与 SILHOUETTED（S4b：无产品级精确轮廓接口 → blocked-design）及约束引用投影曲线仍 op 边界 `projection-unsupported` 拒收，不提供假入口；**并行并入的 wave 契约（同 1.89.0 接口面；历史版本号与上游 1.86–1.88 列车并列）**：v1.86 `LoftParams.operation?: "new"|"add"|"remove"`（ADR-2026-12-04-loft-sweep-new-body；缺省 `add` 旧载荷兼容；`new`=独立新体、不并入上游，`add`=Unite 上游（既有行为），`remove`=Subtract 上游且须有上游；loft 无 `mergeScope`/`newBody`/旧别名，后端 zod 严格原始键守卫拒收一切未知键；`operation` 结构键不可经 `updateParams` 翻转；shared 仅类型级契约、后端 zod 为运行时权威；`SweepParams.operation` 属 Phase 2/1.87.0）、v1.87 `SweepParams.operation?: "new"|"add"|"remove"`（同一 ADR 的 Phase 2 落地；缺省 `add` 旧载荷兼容；`new`=独立新体、不并入上游，`add`=Unite 上游（既有行为），`remove`=Subtract 上游且须有上游；sweep 无 `mergeScope`/`newBody`/旧别名，后端 zod `.strict()` + 严格原始键守卫拒收一切未知键；`operation` 结构键不可经 `updateParams` 翻转；shared 仅类型级契约、后端 zod 为运行时权威；`SweepParams.path` 契约随 Task 2.3 同版落地（`pathSketchId` XOR `path`；path=polyline/spline3d/helix 世界系毫米；shared 仅类型级 XOR、后端 zod `superRefine` 运行时恰一，旧 `pathSketchId`-only 载荷逐字兼容；points/turns 上界 4096 由后端 zod 强制，ADR §7.1；路径解析器属 Task 2.4-2.6，本版未实现）；`SweepParams.isFrenet?: boolean` 随 Task 2.6 同版落地（**两种形态** `SweepParamsBySketch`/`SweepParamsByPath` 均携带，缺省 **true**=旧载荷按 true 解释，`false`=修正 Frenet 帧；值参数可经 `updateParams` 切换；两模式均受产品侧帧保真门校验、超限 fail closed）；**TS 源码级不兼容**：`SweepParams` 由单 interface 改为 `SweepParamsBySketch | SweepParamsByPath` 判别联合（`pathSketchId` XOR `path`；消费者直接字段访问须先按形态窄化，消费者同批更新；JSON/运行时 additive））、v1.88 `LubanFeatureType + "twistExtrude"` 与 `TwistExtrudeParams`（ADR-0026 Phase 3 Task 3.2；`sketchId`/`regions`/`regionIndex`/`distance`/`twistAngleDeg`/`combine`；`combine` 缺省 **`new`**=独立新体，add/remove 须有上游；仅 additive——旧类型/旧载荷逐字不变；evaluator 经 op29 `SweepPath` 的直线路径 + 度→弧度 `twistAngle` 承载，旋转中心=草图平面原点沿法向轴，产品上限 |angle| ≤ 2160°；v1.87 的 `SweepParams` 联合（`SweepParamsBySketch | SweepParamsByPath`，两形态均含 `isFrenet`，缺省 true）原样延续；adapter 映射属 Task 3.3，不在本版）；上游列车同版本号的 v1.86 新增 `applyFeatureOps`/`FeatureOpGroupResult`（C7 operation group，服务层+公共 RPC+UI/Agent 入口）、v1.87 `FeatureTreeEntry.stableId?/visible?/properties?`（P0/P1 stable feature identity + active-config tree projection：stableId=显式 `LubanCAD.Feature.stableId`（1.0.3），旧 1.0.2 只读回退 BIS FederationGuid，缺省回退 `id`；visible 缺省 true；properties 缺省=无 active config 投影且过滤 `luban.*`；旧客户端/旧后端载荷逐字兼容）；**v1.88（2026-12-07 R1，ADR-MAP-16 DRAFT）Feature RPC additive optional v2 字段**（不改方法签名/不新增方法；**不新增 `resolveQuerySpec`**——Q-7 未批）：`FeatureTreeEntry.featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?`、`FeatureOp.insertFeature/updateParams.paramsVersion?/paramsDigest?`、`BodyRef/BodyInfo.bodyId?/partId?/refVersion?`、`SketchDto.paramsVersion?/sketchRevision?/designHash?`、`SketchSummaryDto.paramsVersion?/sketchRevision?`、`SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`、拓扑 v2 字段 `FilletEdgeRef.edgeRefV2?`/`ShellParams.faceRefsV2?`/`MoveFaceParams.faceRefsV2?`/`DraftParams.faceRefsV2?/neutralFaceRefV2?`/`MirrorParams.faceRefV2?`/`ExtrudeParams.endFaceRefV2?`/`FaceExtrudeParams.faceRefV2?`（canonical `EdgeRefV2`/`FaceRefV2`）；旧字段逐字保留、v2 在场以 v2 为准且失效 fail-closed（无 legacy 静默回退）；shared→backend→web 配对；**1.87 backend 不能服务 1.88 web，但 1.88 backend 可服务 1.87 web**（不得声称精确握手保护；v2 下发须应用层版本能力门/等值 pin=**R2 门**）；R1-FIX 新增 `src/rpc/v2-fields.ts` shared 校验入口（canonical ID/refVersion/paramsVersion/digest 配对、`faceRefsV2` 等长/同序/重复/scope；backend 必须调用）；backend/web 未接线、未发布 | P0 | ADR + shared 版本 bump + 双端 PR + 兼容矩阵；`contract-freeze.json`/contract bundle 同 PR；发布前 clean bundle | shared 单测（R1-FIX 后 47 files/1619 tests；含 opDsl/projectFeatureOp/v2-fields 负例）、web tsc、backend 契约测试、真栈 e2e（均未由本切片执行 backend/web/真栈） |
| `FeatureOp` / `FeatureParams` | 平台/后端 | 12 种 op、21 个参数联合（+FeaturePatternParams/TransformParams/SplitPartParams/MoveFaceParams/FeatureMirrorParams/DraftParams/TwistExtrudeParams） | P0 | 单源生成 schema/白名单；禁止手工双写 | shared 契约测试、`opDsl` 白名单一致性 |
| `LubanRpcInterface` | 平台 | **1.1.0**；15 方法；旧 edit-command 三方法已删除（X-01） | P0 | 变更需 bump + 双端同发布；编辑一律走 `EditTools`/FeatureOp | 调用图检查（旧三方法 0 调用）、真栈 e2e |
| `LubanIpcInterface` | 平台 | **1.1.0**（`LUBAN_IPC_INTERFACE_VERSION`）；`downloadBriefcase`（latest-head，1.0.0 行为/签名不变）+ `downloadVersionBriefcase`（G1 D5 additive：`VersionOpenRequest{changesetId|changesetIndex|namedVersionId}` → `VersionOpenResult`，`briefcaseId:0`、`mode=readonly`、服务端目标键缓存、无写租约/head 变更；无会话/未 ready/shared 布局 fail closed）+ `createAssembly`/`listAssemblies` | P1 | additive only；bump `LUBAN_IPC_INTERFACE_VERSION` + shared → backend → web 同批；禁止修改既有方法/DTO（改动须 major + 兼容矩阵） | shared `LubanIpcInterface.test.ts`、MS version-open/日志脱敏单测（4 files/42 tests）、真栈版本打开（blocked until canary，X-25） |
| `@luban-cad/shared` 总契约 | 平台 | 1.89.0（Feature RPC `interfaceVersion`；包 semver 仍 1.0.0；1.89.0 = sketch v2 RPC contract slice + Q-7 列车）；`strict:false` 待修 | P0 | 契约先行；运行时版本握手；禁止并行 REST DTO | shared tsc/单测、双端兼容测试 |
| GS shared protocol（`gsContract`: `EvalRequest`/`ArtifactManifest`/`GsQueryNodeV2`/`GsFeatureOpV2`；`gsFeatureSpi`: 21 特征 SPI，ADR-MAP-19） | 平台/架构（shared-only 契约；MS↔GS wire） | **gsProtocolVersion 2 = 唯一 product family**（v1 legacy read-only conformance）；`resolverVersion` request/manifest echo + 写回重查；op-local query 只接受严格 `GsQueryNodeV2{nodeVersion:2,kind,spec:QuerySpecV2}`（闭集/未知键拒绝/跨 plan 唯一 nodeId/重算 queryHash）；`queryResolutionDigest` 覆盖实际 QuerySpec 子树 + V2 anchor/output bindings；`materializedParams` op-owned `ParamsEnvelope`（顶层禁止）；**GSP-P0（2026-12-08 shared 契约已实现）**：`GsOpPlanV2` additive `feature` op（`GsFeatureOpV2`），21/21 per-feature named+typed field table + `paramsVersion`/`paramsSchemaId` pins、显式 21 supported/57 unsupported registry interfaces、unknown feature/op/field/pin 稳定码；无第二协议/DTO family、无 untyped field kind。**无 GS/MS runtime、无 backend/web 接线、无真栈/发布** | P0（MS↔GS wire） | ADR-MAP-19 + shared additive 契约 + `modeling-contract-freeze.json`/contract bundle 同 PR；GSP-P0/GSP-P1 shared 已落地；runtime 接线前须完成 GSP-P0Q/P1 conformance 与 GSP-P0 runtime（in-MS）；不得恢复 v1-only GS 或静默重解释 v1 | shared **52 files/1822 tests**；modeling freeze 35 modules `sha256:765da562…`（manifest `daed8070…`）；contract freeze/validator freeze 未变；contract bundle `--mode ci` PASS（`78763afe…`，dirty；非发布证据） |
| 编辑器流程默认值 / autosave / 版本（ADR-0017，2026-11-12） | 平台/后端 | `shared/src/render/render-defaults.ts`（additive 常量，无 RPC 方法）；autosave 复用现有 `connection.pushChanges`；版本复用现有 Named Version/changesets；无 schema/REST DTO 变更 | P0 | ADR-0017 + AIRR `2026-11-12-editor-flow-parity-airr.md`；shared → backend → web 同批；旧 iModel 不迁移 | shared/viewer 单测、真栈 `editor-first-frame`/`new-part-studio`/`sketch-face-plane`/`autosave-version`、`verify-stack` |
| `LubanCAD` schema / `params` | 后端 | 当前 schema 版本与 `params` JSON 形态 | P0 | ADR + 迁移 + 旧数据 fixture | schema/migration 测试、真栈旧库回归 |
| Native addon 合同 | Native/平台 | `NativeLibrary.ts` + addon ABI；P1 exact-helix（2026-12-06）：core-common `BRepGeometryCreate.parameters` 追加 `BRepSweepProps.sweepHelix`（`@alpha`，product metres），私有 native op 8 `parameters.sweepHelix` 严格解析/内部 `AcisCreate` 导出（AIRR `2026-12-06-exact-helix` 已批准；两冻结 hash `solidKernel`/`psbRepOperation` 不变，不作新冻结项）；P2/Frenet frame（2026-12-08）：core-common `BRepSweepProps.sweepFrame?: BRepGeometrySweepFrameParameters { mode: "frenet"; helix: BRepGeometrySweepHelixParameters; chordBound: number }`（`@alpha`，product metres；`sweepFrame`/`sweepHelix` mutual exclusion 由 native 严格解析器 fail closed），私有 native op 8 `parameters.sweepFrame` 严格解析 + 内部 frame helper（post-kernel actual-output gate；私有符号不在公共仓登记）（AIRR `2026-12-07-frenet-frame-airr` 已批准；两冻结 hash `solidKernel`/`psbRepOperation` 不变，不作新冻结项；无新 op，op 29 不扩展） | P0 | C++ 接口与 `NativeLibrary.ts` 同 PR；公共 core-common 与私有 native/backend 同批；下游回归；stale-addon pin（pinned native commit/Delivery + `using dev build from` 横幅 + `sweep.frameRouteUsed` route 值；无 pin 不声明 target） | ctest + addon 测试 + 下游替换回归；core-common 单测/build + `check-interface-freeze.mjs`；backend 资格/route/fallback 测试 |
| Native addon PSBRep 操作基线 + 运行时握手 | Native/架构（公开仓消费者：editor/core） | **interfaceVersion 2 / 39 ops checked-in baseline + 运行时握手**（2026-12-10 additive op 38 `MeasureFaceMassProperties`；既有 op id/语义不变；旧 2/38 addon 被精确操作数握手拒绝）：addon 导出 `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`（只读 `BRepInterface` getter，无 ABI 变化；仅 PSBRep 构建存在，缺失即 fail-closed）；`NativeLibrary.ts` 同步声明；editor `NativeInterfaceContract` 做 enum↔baseline 编译期校验 + onStart/首 dispatch 运行时握手；core 用同一 baseline + 共享运行时校验对 public op fail-closed，并（N7-FIX/N7-FIX2）对 `IModelDb.getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics` 四个非 op BRep 入口在 native 前握手（`elementGeometryRequest` 先一次性 plain-data 快照；仅快照中的 own enumerable data `skipBReps=true` 非 BRep 路径除外；accessor/Proxy/未知 key 在 native 前拒绝）；N7-FIX3（2026-12-07）继续把 `IModelDb.requestSnap`/`getGeometryContainment`/`exportGraphics`/`exportGraphicsAsync`/`exportPartGraphics`/`exportPartGraphicsAsync`/`simplifyElementGeometry`/`tiles.requestTileContent`、RPC-only `IModelReadRpcImpl.generateElementMeshes` 与导出的 `ElementGraphics.ts` helper 前置同一握手（helper 为单一 native choke point；失败零 native；含 2D 整体 fail-closed；`tiles.getTileContent`/`requestTileTreeProps` 为纯读取不设门）；2026-12-06 19:28 workspace 与 `dist-backend` 已换 rebuilt addon `5E8E58…` 2/38（dist-backend 为 dev-build overlay，非发布产物；X-07 退出项实现，例外仍 open 待真栈/发布） | P0（公开边界） | 基线/握手变更须重新生成 `NativeInterfaceContract.generated.ts`/core baseline，补 ADR、native ctest 与下游回归；不得用 TS 侧基线冒充 native 运行时版本 | native `tools/smoke-psbrep-handshake.js` PASS（manifest 2/38 + exact-match + 非法入参）；ctest Freeze/Manifest/BRepCore/PSBRepGeometry PASS；core guards **194 passing**（71 + 42 N7-FIX2 + 81 N7-FIX3 剩余非 op 入口）；standalone 真实 addon **6 passing**（N7-FIX 2 + N7-FIX3 4）；editor 4 files/65 tests；真实 addon 对 core/editor 编译产物校验 PASS；真栈 e2e：N9C N3B narrow + G3 N3C 握手正向/缺失与 N3E editor IPC 门 PASS（证据 `docs/architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`）；进程内 `_nativeDb`/`IModelNative.platform` 旁路、N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈、发布产物与托管 native CI 仍为残余；2026-12-10 op38 基线配对：native 116 exports / 39 ops ctest PASS（PSBRepGeometryTest 43/43、BRepCoreTest 358/358），public core baseline 已更新为 2/39（mocha/tsc 执行待下游 2/39 addon 重建回归） |
| Editor capability policy | 编辑器/平台 | `EDIT_IPC_METHOD_POLICY`（exhaustive；新增 IPC 方法必须分类）+ `OperationCapability`；`thickenSheets: blocked-license`、`deleteSubEntities: edge-only`；稳定错误 `blocked-license`/`blocked-kernel`/`blocked-unknown-capability` | P0（编辑写边界） | 新增/改名 IPC 方法必须同 PR 分类；blocked 能力解禁须 Legal/ADR + 证据 | `@itwin/editor-backend` 4 files/65 tests；`@itwin/editor-frontend` 5 files/33 tests；build/lint PASS |
| Persistent topology id cardinality（PSBRep op32/33/36，ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07） | 编辑器/平台（公开 editor 契约；私有 backend 消费） | Native 缺省 `Cardinality::Unique`（`missing-topology-id`/`ambiguous-topology-id` fail-closed）；`allowMultiple:true` = Any，回调附 `matchCount`/`cardinality`。`@itwin/editor-common` 新增 `TopologyIdQueryOptions`/`TopologyIdMatch`/`TopologyIdResolution`/`resolveTopologyIds` 与稳定码 `ambiguous-topology-id`；`facesFromId`/`edgesFromId` 默认 strict，`edgesFromOwnId` 默认保留分裂片集（可显式收紧）；top-level `elementGeometryCacheOperation` 请求键不变（新字段仅在 `params` 内），core snapshot/unknown-key 拒绝不改 | P1（editor backend IPC） | 语义/默认变更须补 ADR + 下游调用点 strict/set 分类 + native/backend 回归；不得把 strict 默认改成静默取一片；下游迁移已按 ADR §2.3 分类 | `@itwin/editor-backend` 5 files/81 tests（含 cardinality true/false/error/metadata）；私有 backend 目标 3 suites 19/19、定向 14 suites 140/140、全量 311/312 files（3717 passed / 1 expected fail / 24 skipped）、`tsc --noEmit` PASS（未真栈/未发布） |
| Core public BRep/geometry-cache op gate | Native/架构（core） | `BRepGeometryOperation` 移除 Thicken/`BRepThickenProps`；`BREP_GEOMETRY_OPERATION_POLICY` exhaustive；`IModelDb.createBRepGeometry` op6 → `blocked-license`；`IModelDb.elementGeometryCacheOperation` op16 → `blocked-license`、op22 edge-only（face → `blocked-kernel`）、baseline 外 → `blocked-unknown-capability`；一次性 null-prototype snapshot；两项在 native 前调用 loaded addon 运行时握手（`internal/NativePlatform.ts`），失败 → `blocked-unknown-capability` 零 native op；N7-FIX/N7-FIX2 将同一握手前置到 `getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics`（`elementGeometryRequest` 先一次性 plain-data 快照；仅快照中的 own enumerable data `skipBReps=true` 非 BRep 路径除外；accessor/Proxy/未知 key 在 native 前拒绝） | P0（public core 边界） | 解禁/新增 op 须 ADR-MAP-10 + Legal + native ctest + 真栈；不得只改 UI/editor 包装；X-29 已由 N8 关闭（2026-12-06）；新增 `@internal` 导出须重跑 `extract-api` 进入 api report | core-common API report；core-common vitest 1/3；core-backend guards **113**（含 runtime mismatch/missing/throwing + 非 op 四入口）+ thicken 1；真实 addon 对编译产物校验 PASS |
| 真形（TrueForm）公共 API | TrueForm/平台 | **0.1.0（M0，未接入）**；私有仓 `trueform`（仓外） | P0（接入前冻结） | ADR + SemVer + `SolidKernel.h` 适配层 + 一致性套件 | trueform ctest + 下游真栈回归 |
| Solver-neutral 合同 | 后端/求解器 | `SolverTypes` 接口 | P0 | ADR + 双跑一致性语料 | 求解器 conformance + 矛盾/欠定/弧/样条 |
| Hub REST | Hub/平台 | 官方 clients + `docs/api-specs/*.json` + hub Swagger | P0 | 官方契约优先；本地实现不得私改语义 | 官方 client 契约测试、hub e2e |
| Hub internal checkpoint agent API | Hub/平台 | `/internal/imodels/:iModelId/checkpoints/{:checkpointId/claim,heartbeat,complete,failed}` 与 `GET /internal/imodels/:iModelId/changesets/:id/chain`；**G1 B6 P0 双模 `ServiceAuthGuard`**：优先签名 service token（scope `checkpoint.agent`，签名服务名=`CHECKPOINT_WORKER_SERVICE_NAME`；`Authorization: Bearer` 或 `X-Service-Token`），legacy `X-API-Key`+pinned `X-Service-Name` 仅在服务客户端 off（默认）或显式 `AUTH_SERVICE_LEGACY_API_KEY=allow` 时接受；`:checkpointId` = outbox job id；不接受容器/URL/SAS；`complete` 必须携带 worker readback | P1（内部作业面） | 只服务 checkpoint worker；变更需更新 AIRR `2026-11-23-D4-CHECKPOINT-CONTROL-PLANE`/`2026-11-23-B6-SERVICE-IDENTITY-P0` 与 hub 单测；不得复用为公共 API | 路由/守卫元数据单测；隔离 relational e2e（无凭据/错 profile/正确 worker/legacy）；真实 worker 联调为后续门 |
| Hub service-token endpoint | Hub/平台 | `POST /auth/token/service`（`AUTH_SERVICE_CLIENTS_ENABLED=shadow`；默认 404）；body `serviceName|clientId`+`clientSecret`；返回 300–900s（默认 600s）HS256 JWT，claims `typ=service/ver=1/iss/aud/sub=service:<name>/scopes/jti/secretVersion/iat/exp`；无 refresh/session；`authz.decide`、`auth.delegation`、`auth.obo`、`audit.read`、`checkpoint.agent`、`session.status` 封闭 allowlist，无用户数据 scope；无公共创建端点（CLI provisioning）；B6 P2 以 additive 迁移 `20261124000003` 追加 `session.status` | P1（内部身份面） | 变更需更新 ADR-G0-16 附录 A + AIRR `2026-11-23-B6-SERVICE-IDENTITY-P0` + hub 测试；不得用于用户数据面或 OIDC 客户端混用 | hub 单测 P0 46 + P2 route/scope-migration 用例（受影响 11 suites / 64 tests）；隔离 relational e2e P0 3 suites / 30 tests + P2 session-status 用例（本轮未执行） |
| Hub internal session-status probe | Hub/平台 | `GET /internal/auth/sessions/:sessionId/status?userId=<id>`；**B6 P2 `ServiceAuthGuard` 双模**：优先签名 service token（scope `session.status`，签名服务名=`AUTH_OBO_SERVICE_NAME`，`X-Service-Token` 或 `Authorization: Bearer`），legacy `X-API-Key`+pinned `X-Service-Name` 仅在服务客户端 off 或显式 `AUTH_SERVICE_LEGACY_API_KEY=allow` 时接受；只返回 `{active:boolean}`；不接受/返回 token 或 PII；不是用户认证路径；用户 JWT 拒绝 | P1（内部身份面） | 只服务 modeling-server WS 周期复验；变更需更新 AIRR `2026-11-23-B1.2b-WS-REVALIDATION` / `2026-11-23-B6-SERVICE-IDENTITY-P0` 与 hub/MS 单测；不得复用为公共 API 或用户鉴权 | hub `session-status.controller.spec.ts` + `service-session-status-route-auth`/route-wiring/scope-migration 单测；隔离 relational Hub e2e（原 probe active/mismatch/revoked + P2 service-token/错服务/用户 JWT/缺 scope/legacy pin/disable/rotate，本轮未执行）；MS `hubSessionStatus`/`serviceToken`/`internalAuth` fake-Hub 单测；MS 真栈 WS 撤销与 canary 为后续门 |
| Webhook events/signature | WA/平台 | 官方 samples + `docs/WEBHOOK_CONFIG.md` | P0 | 双仓同 PR；版本化事件名/头 | validator/forwarder 测试、真栈 e2e |
| IPC channels | 平台 | `luban-ipc` / `ipc-app` | P0 | 名称冻结；双端发布门 | 真栈 IPC e2e |
| 端口/环境键 | 平台 | `docs/PORTS.md` | P1 | 先登记后使用 | verify-stack |

---

## 3. 已知公开契约风险

1. ~~`opDsl.ts` 的 `FEATURE_TYPES` 缺 `booleanBodies`~~ **已关闭（2026-11-07）**：`FEATURE_TYPES` 已与 `LubanFeatureType` 全量对齐，`opDsl.test.ts` 的编译期穷举对象 + DSL 往返测试防再次漏同步。
2. `shared` `strict:false` 待修；~~`interfaceVersion` 无运行时协商~~ **已更正（E8，2026-12-05）**：iTwin RPC 层在前后端调用时比较 `interfaceVersion` 的兼容性（`RpcInvocation` compatibility check），版本不匹配即拒绝调用；不存在也不新增第二套运行时协商机制，发布仍要求 shared → backend → web 同批。Native PSBRep addon 现有
   checked-in interfaceVersion 2 / 39 ops baseline **加运行时握手**（2026-12-10
   追加 additive op 38 `MeasureFaceMassProperties`；既有 op id/语义不变，操作数
   精确匹配握手拒绝旧 2/38 addon；重建 2/39 addon 与公开 core 测试执行待下游回归；editor/core 在
   native 前校验 loaded binary，缺失/漂移 → `blocked-unknown-capability` 零 op；
   N7-FIX/N7-FIX2 后 core 四个非 op BRep 入口亦覆盖；`elementGeometryRequest` 先
   一次性 plain-data 快照，仅快照中的 own enumerable data `skipBReps=true` 走非
   BRep 路径）。2026-12-06 19:28 workspace 与
   `dist-backend` 已换 rebuilt addon `5E8E58…` 2/38；`dist-backend` 是 dev-build
   overlay，不是发布产物。**X-07 例外仍 open**：真栈 e2e、发布产物与托管 native CI
   未完成；官方 Linux addon 无握手导出（新 core 下四个非 op 入口整体 fail-closed
   （含 2D），仅显式 own enumerable data `skipBReps=true` 快照路径除外）；
   snap/containment/export/generateElementMeshes/simplifyElementGeometry/native tile
   content/`ElementGraphics.ts` internal helper 进程内绕过 等非 op BRep 路径尚未
   前置握手。**2026-12-07 DOCS-FINAL3 最终复核追加**：public Element/GeometryPart
   BRep write/restore（convert/write 边界）未门控、native build wiring 3 个可提交
   hunk 未提交（`iTwinBRepCore.cmake`/`BRepCore.mke` + root node interface
   checks）、`BRepData` tag 可经 public TS round-trip 降级、既有 native
   static-gate drift；X-07 仍 open，无 release/artifact 1.88/真栈/Gate/Stage。
   **2026-12-07 X-07 write/restore 最小切片**：标准 public 路径
   （`EditTxn.insertElement`/`updateElement` + `GeometricElement3d`/
   `GeometricElement2d`/`GeometryPart` serialize/deserialize native convert 边界）
   已前置同一运行时握手；仅可能含 BRep 的 payload 要求握手，非 BRep 写入在
   pre-handshake addon 上不受影响；binary `geometryStream` 按设计跳过。**仍未关闭**：
   handler mutation/TOCTOU（guard 不做 props 快照）、binary stream、`BRepData` tag
   降级、native build wiring 未提交、`_nativeDb` 旁路、发布/Linux/CI/真栈残余。
3. ~~`LubanRpcInterface` 仍带旧编辑三方法~~ **已关闭（2026-11-04，1.1.0）**：方法删除，MirrorElements 迁移到标准编辑管道；MS 产物需重建后生效。
4. `shared` 内存在与官方 REST clients 平行的 DTO；官方 clients 才是 Hub REST 语义基准。
5. 文档与代码漂移：架构文档仍称 RPC 路由无鉴权，但代码已有 `rpcGuard`；测试/发布基线数字存在多套。
6. 原生/求解器接口的冻结与验收证据在私有仓；公开仓不得出现源码级证据。
7. `LubanRpcInterface` 1.0.0 → 1.1.0 是**破坏性删除**；旧 web 客户端连接新 MS 会在 RPC 版本校验期失败，需 web/MS 同发布列车。
8. `LubanFeatureRpcInterface` 1.87.0 → **1.88.0** 虽为 additive optional 字段，但握手
   语义按 iTwin `RpcInterface.isVersionCompatible(backend, frontend)`（同 major、
   backend minor >= frontend minor）：**1.87 backend 不能服务 1.88 web**；但
   **1.88 backend 可以服务 1.87 web**（旧客户端）。本地 dev artifact（1.86）与已发布
   artifact（1.85）等旧 backend 不能服务要求 1.88 的新 web；重建产物到 1.88 仍是发布
   硬前提。**不得声称精确握手保护**：新 1.88 backend 向旧 web 下发 v2 载荷不会被握手
   拦截，必须在 backend 接线时增加应用层显式版本能力门/等值 pin（**R2 门**，未实现、
   不宣称已保护）。backend 不得对 v2 字段静默 strip（CC-1）；shared → backend → web
   仍须同批发布，配对发布不能替代该应用层门。

---

## 4. CI 执行现状（2026-11-04；2026-11-23 更新 public 契约门）

| 范围 | 已接入 | 仍是缺口 |
|---|---|---|
| Public | `CI (public)`：shared/editor/viewer/web 单测 + lint + tsc；`LubanFeatureType` 穷举 DSL 测试（防 `FEATURE_TYPES` 漏同步）；**2026-11-23 起**：`scripts/check-contract-freeze.mjs` 冻结 Feature RPC/`LubanRpcInterface` 版本与导出表面 hash、`@luban-cad/web` 生产 build、BFF typecheck/单测、scripts `node:test`；**2026-12-06 起**：`check-modeling-freeze.mjs` 与 `check-contract-bundle.mjs --mode ci` 进入 `unit` job；**2026-12-07 起**：`check-rpc-validator-freeze.mjs`（X-31）进入 `unit` job | 真栈 e2e 仍归发布/手工门 |
| Backend | `CI (backend)`：tsc + middleware 单测；`.github/workflows/interface-freeze.yml`（SolverTypes/LubanCAD schema hash 冻结） | feature 全量、native ctest 未进托管 CI（X-09） |
| Native | `.github/workflows/interface-freeze.yml`（SolidKernel/PSBRep op surface hash 冻结） | CMake/ctest 需 ACIS/BisSchemas/Windows，尚未进 CI（X-09） |
| 发布 | `docs/RELEASE-CHECKLIST.md` + `verify-stack` + `scripts/release-manifest.mjs`（清单结构/策略/文件字节） | 真栈 e2e 基线需发布候选实跑生成；镜像 registry/label/SBOM/attestation 需外部环境 |

> 上表是**工作流接线状态**，不等于已通过：2026-11-23 的 G1 分支 public CI 尚未实际运行；
> 真栈 e2e/`verify-stack` 也未复跑（审计基线 15/17）。发布前必须附实际 CI/验收证据。

冻结 hash 清单在私有 native/backend 仓（仓外；文件路径不写入公开仓）。改动接口必须同 PR 更新清单并 bump 版本/ADR。

### 4.1 Public 契约冻结清单（J1.2，2026-11-23）

- 清单：`docs/architecture/contract-freeze.json`（committed；当前冻结
  `LubanFeatureRpcInterface` **1.89.0** 与 `LubanRpcInterface` **1.1.0**）。
  1.89.0 为 2026-12-08 sketch v2 RPC contract slice（D-2026-12-08-06 / ADR-MAP-21 §10；
  additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`；default-off、
  未接 backend/web、未发布）；Feature sourceHash `sha256:bbdd96419177…`；legacy RPC
  sourceHash `sha256:f0992a0c79ed…` 未变。此前 1.88.0 为 2026-12-07 R1 additive v2 字段
  （ADR-MAP-16 DRAFT；Feature sourceHash `sha256:b284cad9e259…`）。
  R1-FIX（2026-12-07）只改注释/测试并新增 `src/rpc/v2-fields.ts` 校验入口，
  未改导出面，Feature sourceHash/版本不变；backend 消费 v2 字段必须调用该入口。
  **X-31 已关闭（2026-12-07 DOCS-X31）**：该入口的校验语义由独立
  `scripts/check-rpc-validator-freeze.mjs` +
  `docs/architecture/rpc-validator-freeze.json` 覆盖（§4.3），冻结
  `v2-fields.ts` 的完整模块 token 流（导出声明 + 内部函数体）；未扩展本清单的
  schema/recipe，`contract-freeze.json` 仍只冻结上述两个接口文件的导出面。
- 工具：`scripts/check-contract-freeze.mjs`（只读、无网络）。CI `unit` job 在
  workspace install 后执行；单测 `scripts/check-contract-freeze.test.mjs`。
- 哈希定义（`typescript-exported-declarations-token-stream/v1`）：对接口源文件
  **顶层 export 声明**的 token 流（TypeScript scanner，跳过注释/空白，token 用
  U+001F 连接）取 SHA-256。只改注释/缩进/换行不改变 hash；字段、类型、方法签名、
  导出常量/集合变化会改变 hash。
- 变更流程：bump `interfaceVersion` → `node scripts/check-contract-freeze.mjs
  --update` → 与 backend/web 配对 PR 同批提交。`--update` 不在 CI 运行；单独改
  清单掩盖未配对变更视为 P0-07 违规。
- 私有仓 `interface-freeze.json` 与本清单互补：前者覆盖后端/原生内部接口，后者
  覆盖 shared 跨仓公开契约。
- **覆盖边界（G1 D5）**：`LubanIpcInterface` **不在** `contract-freeze.json` 中——该
  工具只冻结带 `static interfaceVersion` 的 RPC 类，IPC 接口没有类静态版本。IPC
  契约版本由源码常量 `LUBAN_IPC_INTERFACE_VERSION`（当前 **1.1.0**）与本矩阵登记；
  1.1.0 的 `downloadVersionBriefcase` 为 additive，未修改既有方法/DTO。不要用
  `--update` 把未覆盖接口伪装成已冻结；扩展冻结工具支持 IPC 时须在独立 PR 处理。

### 4.2 Public 契约 bundle（T1-A，2026-12-06）

契约版本面此前分散在 shared 包 semver、Feature/legacy RPC `interfaceVersion`、
IPC 常量、modeling freeze hash 与 capability/schema 清单中，且没有单一机器可读快照。
T1-A 新增 bundle 门禁（只记录版本/哈希，不 bump 版本、不改产品行为）：

- Bundle：`docs/contracts/contract-bundle.json`；格式：
  `docs/contracts/contract-bundle.schema.json`（JSON Schema 2020-12）。
- 生成器：`scripts/generate-contract-bundle.mjs`（只读源码；无网络/npm registry/
  docker/native；不改 `link:`）。
- 校验器：`scripts/check-contract-bundle.mjs`（重算全部事实）。
- 单测：`scripts/check-contract-bundle.test.mjs`（`node:test`；版本不一致、缺字段、
  hash 不匹配、未知高版本 fail-closed、脏源 release 拒绝、artifact 版本漂移）。
- CI：`CI (public)` 的 `unit` job 在 workspace install 后执行
  `node scripts/check-contract-bundle.mjs --mode ci`；相关路径已加入 workflow
  `paths` 触发器。
- 内容：shared 包 semver；`LubanFeatureRpcInterface` 与 `LubanRpcInterface` 的
  `interfaceVersion` + 导出表面 hash；`LUBAN_IPC_INTERFACE_VERSION` + `luban-ipc`
  channel；modeling freeze `contractVersion`/entry/modules/sourceHash；
  contract/modeling freeze 文件、capability ledger、Part Studio interface registry
  schema 的 SHA-256；真实 `generatedAt` 与 git source commit/dirty 状态。
- 生成器**拒绝**在 freeze manifest 与源码不一致时写 bundle；不得用 `--update`
  掩盖未配对变更。校验器对未知更高 `schemaVersion`/`bundleVersion`/
  `modeling.contractVersion` 一律 fail-closed（exit 2），版本/hash/清单漂移
  exit 1。
- `--artifact <provenance.json>` 可把本地/已发布 MS 产物的
  `rpc.interface`/`rpc.version` 与源码对拍；当前本地产物 `backend-20261202-local`
  记录 RPC 1.86.0，源码 **1.88.0**，因此该模式会按预期报 drift（exit 1）。**重建产物到
  1.88.0 并在 provenance 记录同一 bundle 是发布硬前提；不得用 1.86/1.85 产物宣称
  1.88 契约已验证。**
- `verify-stack.ps1` Step G 默认 `-ContractGateMode Release`：无法核验 web/MS
  契约（docker 缺失、metadata 无版本、bundle 无版本）或版本不兼容均 FAIL；
  仅本地开发可**显式**传 `-ContractGateMode Dev` 降级为 WARN。不兼容在任何模式
  都是 FAIL。`release-gate.ps1` 显式传 Release。
- **历史状态（2026-12-07 DOCS-CLEAN / DOCS-CLEAN2 / R1 / R1-FIX）**：DOCS-CLEAN
  clean commit `728ae63aab` 上 bundle 为 `a59829b6…`（`source.dirty=false`、
  `dirtyEntryCount=0`）；DOCS-CLEAN2/R1 clean `36df28a2…` 上为 `745410db…`；
  R1-FIX 工作树 bundle 为 `37a9504c…`（`source=df1a8c8c…`、`dirty=true`、
  `dirtyEntryCount=25`；`--mode ci` PASS、release 预期 FAIL）；R1 历史
  `8c59ff7e…`/5；旧 `773fa42f…`/dirty 记录为历史。
- **当前状态（2026-12-07 DOCS-CLEAN3 clean bundle；2026-12-07 DOCS-FINAL2 复核：已 push、未 release）**：`contract-freeze.json` 文件
  SHA-256 `e8379fed…`；Feature RPC **1.88.0** sourceHash `sha256:b284cad9e259…`；
  modeling freeze **33 modules `sha256:35b19c432008…`**（manifest 文件
  `24875080…`）；capability ledger 文件 `7a2e856a…`（sourceHash `8145bb57…`，
  126 行）；contract bundle 文件 SHA-256
  **`15c234d96a0e3375cc9351ab97aab3703b1279f2dff5718ca13da17b9cd8e10b`**，
  `source.commit=0e04e95d…`、`source.dirty=false`、`dirtyEntryCount=0`；
  `--mode ci`/`--mode release` 均 PASS。**clean bundle 仍不是发布证据（已 push、
  未 release）；发布前须由产物 provenance 记录同一 bundle。** 2026-12-07
  DOCS-FINAL2 复跑：`0e04e95d…` 已在 origin 历史，branch HEAD=origin=
  `06cb818307…`；release 模式 PASS。R2-BACKEND（私有 backend，StandaloneDb-only，
  默认 off）与 R2-WEB（apps/web 只读消费，v2 编辑禁提交）为局部切片，不改变
  上述冻结/版本门，也未配对发布/真栈。Gate 不变。
- **2026-12-08 shared-vertex amendment（D-2026-12-08-04；shared-only，工作树未提交）**：
  modeling freeze 33 modules **`sha256:1715ee45adaa…`**（manifest 文件
  `db924ad5…`；`sketch-ir.ts` 新增 `sharedOwners`/`SketchVertexSharedOwner`/
  `assembleSketchProfileChains` 导出面）；contract bundle 文件 SHA-256
  **`9846443d979b1d98668e3045810c06298bbbf9cba7114f974df8117cba8ca370`**，
  `source.commit=3a6a9c5d…`、`source.dirty=true`、`dirtyEntryCount=11`；
  `--mode ci` PASS、release 预期 FAIL（dirty）。**旧 clean bundle `15c234d9…`
  仍是上一个已 push 时点；本次未 commit/push/release，Gate/Stage 不变。**
  `contract-freeze.json`/Feature RPC 1.88.0/LubanRpcInterface 1.1.0 未变。
- **2026-12-08 sketch v2 RPC contract slice（D-2026-12-08-06；shared-only，工作树未提交）**：
  Feature RPC **1.89.0** additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`
  （严格 v2 DTO；`v2-fields.ts` 新增 strict request/response/idMap/base-pin validator，并把
  `designHash` 收紧为 `^sha256:[0-9a-f]{64}$`）。`contract-freeze.json` 文件 SHA-256
  `497e8768…`、Feature sourceHash `sha256:bbdd96419177…`；`rpc-validator-freeze.json`
  文件 `c0e35648…`、`v2-fields.ts` token-stream `sha256:f11adf218a96…`；modeling freeze
  **未回归**（34 modules `sha256:9d0ed436a378…`）；contract bundle 文件
  `7a8fbbb6…`（`source.dirty=true`，`--mode ci` PASS、release 预期 FAIL）。**未接
  backend/web、未真栈、未 commit/push/release；公共方法 default-off；Gate/Stage 不变。**
  Q-7 `resolveQuerySpec` 仍属同一 1.89.0 列车，方法体待其切片（见下一条 2026-12-08 Q-7-RPC 增补）。
- **2026-12-08 Q-7 resolveQuerySpec RPC slice（ADR-MAP-17 Q7-A；shared-only，工作树未提交）**：
  `LubanFeatureRpcInterface` 增唯一 additive 只读方法
  `resolveQuerySpec(iModelKey, request: QueryResolveRequestV2, sessionId: string): Promise<QueryResolveResponseV2>`；
  `interfaceVersion` 仍 **1.89.0**（同一列车，不二次 bump）；复用
  `src/modeling/query-resolve.ts` 既有 DTO/严格 parser（`parseQueryResolveRequestV2`/
  `parseQueryResolveResponseV2`），无第二 Query DTO；无 MS handler/backend/web/真栈。
  `contract-freeze.json` 文件 SHA-256
  `e39913833818e8d0ba3b03ee704044921f480e20c5c70d115ee9dfccd6e81424`、Feature sourceHash
  `sha256:64103460179180000fd5dde8b07688da2789fc8a3b42bbce3800b0e9b38ce5ea`；
  modeling freeze **未回归**（34 modules `sha256:9d0ed436a378…`）；rpc-validator freeze
  **不变**（`sha256:f11adf21…`）；contract bundle 文件
  `a0d862107771cb0e005c933b7c4fb5ac20d8dfa80819e6d02d3d681204e8aeae`
  （`source.commit=16de93a0…`、`source.dirty=true`；`--mode ci` PASS、`--mode release`
  预期 FAIL）。shared **50 files/1717 tests PASS**（`src/rpc/query-resolve-rpc.test.ts`
  14 cases）；build/lint PASS。**未接 backend/web、未真栈、未 commit/push/release；
  公共方法 default-off；Gate/Stage 不变。**
- **2026-12-08 GS protocol v2 hardening slice（ADR-MAP-19 GSP-P0Q/GSP-P1/GSP-P2；
  shared-only，工作树未提交）**：`gs-protocol.ts` 新增 `gsProtocolVersion`（v2 product；
  v1 仅 legacy conformance，需显式 opt-in）、`resolverVersion` request/manifest echo 与
  写回重查、严格 `GsQueryNodeV2`/`QuerySpecV2`（未知键/未知 kind/重复 node/跨 spec nodeId
  唯一/重算 queryHash/op-local 前序 op 校验）、digest-over-actual-payload（
  `computeGsQueryResolutionDigestV2` + V2 anchor/output bindings）、op-owned
  `ParamsEnvelope` `materializedParams`（顶层禁止）。`gsProtocolVersion`/family 缺失/
  未知/混用 fail-closed；product 入口默认拒绝 v1。**modeling freeze 34 modules
  `sha256:532e108835965791dc16d3d8762b0e2e8302f1055a1eed1825988f3c70e9a59d`**
  （intentional additive；manifest 文件
  `cba4a10a9234cd58c4fffde51d381ade0fc3b46f006cad1f1d8e02f0069550b6`）；contract
  freeze/validator freeze **未变**；contract bundle 文件
  `1d269f94398a01ca040d1bc8bd71031c4c387fd9df909c0a589e688239e3f518`
  （`source.commit=07ba759c…`、`source.dirty=true`、`dirtyEntryCount=4`；`--mode ci`
  PASS、`--mode release` 预期 FAIL）。shared **51 files/1750 tests PASS**
  （`gs-protocol-v2.test.ts` 33 cases + legacy 47 cases）；build/lint/tsc PASS。
  **无 GS/MS runtime、无 backend/web 接线、无真栈、无 commit/push/release；Gate/Stage
  不变。**

**未决（Owner）**：`@luban-cad/shared` `package.json` 当前为 **1.0.0**，Feature RPC
`interfaceVersion` 为 **1.89.0**。本矩阵表中的“1.88.0/1.89.0”指 interfaceVersion，不是
包 semver。两者是否对齐、包 semver 采用何种 bump 规则属版本语义决策；bundle 只
同时记录两者，不强制相等，也不擅自改 `package.json`。

### 4.3 RPC v2 validator freeze（X-31，2026-12-07）

- 背景：`contract-freeze.json` 只冻结 RPC 接口源文件的导出面；R1-FIX 新增的
  `src/rpc/v2-fields.ts` 校验语义在函数体内，可能在“RPC 导出面哈希不变”的情况下
  回归（例如放宽 `paramsVersion` 接受值）。
- 不复用 `contract-freeze.json`：其 schema/checker 只接受带
  `static interfaceVersion` 的 RPC 类，contract bundle 也按该固定字段记录；
  为 validator 模块扩展会改变既有 freeze/bundle 语义，故采用独立 additive gate。
- 清单：`docs/architecture/rpc-validator-freeze.json`（独立 manifest；当前冻结
  `@luban-cad/shared:src/rpc/v2-fields` 1 个模块，token-stream
  `sha256:f11adf218a96…`，manifest 文件 `a5685215…`；2026-12-08 Q-7 切片未改该模块）。
- 平台注记：该整文件 token 流的当前 recipe 对 CRLF/LF 敏感（模板字面量 token 之间的
  文本会进入 token 流）；Windows `core.autocrlf=true` 工作树可能显示 false drift，
  需以 LF 规范化树复核；CI（ubuntu LF）为权威。Q-7 切片复核时已按 LF 树验证 PASS，
  manifest 值未变。
- 工具：`scripts/check-rpc-validator-freeze.mjs`（只读；复用 workspace
  TypeScript parser；无网络）。
- 哈希定义（`typescript-module-token-stream/v1`）：对模块**整个文件**的 token 流
  （TypeScript scanner；跳过注释/空白；token 用 U+001F 连接，并前置
  repo-relative 路径）取 SHA-256。导出声明、内部 helper、函数体变化会 drift；
  注释/缩进/换行不改变 hash（但删除 union 前导 `|` 等 token 变化会改变）。
- 单测：`scripts/check-rpc-validator-freeze.test.mjs`（内部函数体语义回归负例、
  导出面变化、manifest 篡改、缺文件、未知字段、真实仓校验）。
- CI：`CI (public)` 的 `unit` job 在 workspace install 后运行
  `node scripts/check-rpc-validator-freeze.mjs`；Ops script tests 含对应
  `node:test`；manifest 路径已加入 workflow `paths` 触发器。
- 边界：不是 RPC 版本号冻结、不并入 contract bundle、不覆盖委托依赖模块
  （`identity-v2`/`params-envelope` 等）的函数体；不得用 `--update` 掩盖未评审
  的 validator 语义变更；不构成 release/Gate 证据。

## 5. 冻结验收规则

- **版本化**：P0 接口每次变更 bump 版本；`shared` 与后端声明兼容范围；web 启动/连接时做运行时校验。公开契约变更必须同 PR 更新 `docs/architecture/contract-freeze.json`（J1.2 门禁）及 `docs/contracts/contract-bundle.json`（T1-A 门禁）；bundle 校验器重算源码事实，单独改 bundle 不能掩盖未配对变更。
- **单源生成**：`FeatureOp`、`FEATURE_TYPES`、表单 schema、opDsl 白名单由单一 schema 生成；禁止手写多份。
- **双端发布**：RPC/契约/IPC/schema 变更必须 shared → backend → web 同批次；PR 互相链接。
- **旧数据**：schema/params 变更必须带迁移与旧数据 fixture；没有迁移数据不得合并。
- **原生/求解器**：接口变更必须 ctest/addon/下游回归；真形（TrueForm）几何内核/绳墨替换必须有双后端一致性证据。
- **安全/许可**：GPL/研究代码不得进入产品路径；ACIS 授权范围外能力不得接线；SBOM/许可证清单同 PR。

---

## 6. 相关文档

- 开发规则 v1.0（2026-11-04 生效）：`docs/DEVELOPMENT-RULES.md`
- 本轮债务清理 AIRR：`docs/superpowers/specs/2026-11-04-debt-cleanup-x01-x03-airr.md`
- ADR-0002（旧编辑通道退役 + 选择权威）：`docs/adr/0002-retire-legacy-edit-channel-and-unify-selection.md`
- 架构基线：`docs/Architecture.md`
- 上游/iTwin fork 规则：`docs/UPSTREAM_SYNC.md`、`docs/ITWINJS_CORE_MODIFICATIONS.md`
- 发布门：`docs/RELEASE-CHECKLIST.md`、`docs/PORTS.md`
- 私有逐文件证据：私有 backend 仓（仓外；路径不写入公开仓）

---

*本文是公开契约层；原生/后端源码级证据留在私有仓。*
