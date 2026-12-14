# 接口冻结矩阵（公开版）

- 日期：2026-11-04（2026-12-06 增补 Native PSBRep 2/38 baseline + runtime handshake、editor capability policy、core public op gate 行；N7-FIX 增补 core 非 op BRep 四入口握手与 19:28 workspace/dist-backend 替换事实；N8 关闭 X-29 并重生成 core-backend api report；N9C 仅 N3B narrow 真栈 PASS；2026-12-07 N7-FIX3 增补剩余 public core 非 op BRep 入口握手；X-07 仍 open；2026-12-07 R1 增补 `LubanFeatureRpcInterface` **1.88.0** additive v2 字段（ADR-MAP-16 DRAFT；不改方法/不新增 `resolveQuerySpec`；backend/web 未接线、未发布）；2026-12-07 R1-FIX 更正握手语义（1.88 backend 可服务 1.87 web，不声称精确匹配；记录 R2 应用层门）、新增 `src/rpc/v2-fields.ts` shared 校验入口与 opDsl/projectFeatureOp 修复；2026-12-07 DOCS-FINAL2 复核：branch HEAD=origin=06cb818307、已 push，契约门 ci/release 复跑 PASS，仍未 release；2026-12-07 增补持久拓扑 id cardinality（ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07：native op32/33/36 默认 Unique、`allowMultiple` 显式 Any，editor/backend 下游迁移已实现，未真栈/未发布）；2026-12-07 DOCS-X31 增补独立 RPC v2 validator freeze gate（冻结 `v2-fields.ts` 完整模块 token 流；X-31 关闭；不改本矩阵 contract-freeze/bundle 语义）；2026-12-08 SKETCH-V2-RPC 增补 `LubanFeatureRpcInterface` **1.89.0**（D-2026-12-08-06 / ADR-MAP-21 §10：additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`，严格 v2 DTO/validator，designHash 收紧；shared + backend handler + web 只读/编辑路径已落地，default-off；隔离真栈 e2e PASS；未配对发布/未 release；Q-7 `resolveQuerySpec` 同 1.89.0 列车待其切片）；2026-12-08 Q-7-RPC 增补 `resolveQuerySpec` 已随同一 **1.89.0** 列车落地（ADR-MAP-17 Q7-A：唯一 additive 只读方法 `(iModelKey, request, sessionId)`，复用 Q-7 DTO/严格 parser，无第二 Query DTO、无 handler；shared-only/default-off、未接 backend/web/真栈、未冻结/未发布）；2026-12-09 SKETCH-V2-C13/K10 增补 `LubanFeatureRpcInterface` **1.90.0**（Owner 2026-12-09 最优路线；**CCB 未签字、未 commit/push、未发布、未启用**）：SK-C13 批不新增 RPC 方法，仅 additive `SketchEditOpV2.createEntity.vertexAttachments` + `mergeVertices` + v2 `conic` 可写白名单 + caps 32/256；2026-12-09 C4-MIGRATION-RPC 同列车追加 `getSketchV2MigrationReport`/`applySketchV2Migration`/`verifySketchV2Migration`（default-off；隔离真栈 75 checks/0 fail；无 Web UI/真实数据迁移）；K10 fitSpline A1 为 shared 包根导出（纯函数，不改 RPC 方法面；包根导出仍无独立 freeze，D2 待 CCB）。`contract-freeze.json` Feature `1.90.0` / `sha256:1532c2a4b5f8…`（含 transferVertexLineage/conicRho、C4 migration 与 C3 只读 output 方法）；`rpc-validator-freeze.json` `sha256:b0abdfaefcc4…`；modeling freeze 35 modules 未变（`sha256:31ee40ec4a84…`）；contract bundle `--mode ci` PASS（dirty 警告）、`--mode release` 仍 FAIL（`source.dirty`）；2026-12-09 C3-OUTPUT-READ-RPC 同列车追加只读 `getSketchV2Output`（`SketchV2OutputReadResultV1`：ready=`sketchId/sketchRevision/designHash/outputRevision`+共享 `SketchOutput`；unavailable=`sketch/output-unavailable`+精确 reason；default-off `SKETCH_V2_OUTPUT_RPC`；只读已持久化 1.0.5 记录，不生成/不 solve/不写；隔离真栈证据；无 Web 消费、未发布）；2026-12-09 C3-REVOLVE 同列车追加 additive `RevolveParams.axisRefV2`（与 legacy `axis` 恰一、仅 v2 草图行、strict parser、default-off 私有消费、legacy 语义不变、无新 RPC 方法；隔离真栈 45/45；contract-freeze `sha256:1532c2a4b5f8…`、rpc-validator-freeze `sha256:b0abdfaefcc4…`）。握手术语：1.89 backend 不能服务 1.90 web；1.90 backend 可服务 1.89 web；R2 应用层门仍未实现；2026-12-10 增补 Native PSBRep baseline 2/38→2/39（additive op 38 `MeasureFaceMassProperties`；interfaceVersion 仍 2；旧 2/38 addon 被 exact-match 操作数握手拒绝；重建 2/39 addon 与公开 core 测试执行待下游回归）；2026-12-11 AF-2 1.91/1.92 条目见下）
- 2026-12-12：ADR-FREEZE-PACK 7 个 ADR 已获 Owner/ARB/CCB 条件批准（§2.4；**architecture conditional；interface/schema 未冻结**）。
- 性质：平台级接口治理基线；与 `docs/DEVELOPMENT-RULES.md`（待定稿）配套。
- 隐私/许可边界：**本文只列公开契约与冻结规则**。后端/原生/求解器的逐文件证据在私有
  backend 仓（仓外；文件路径不写入公开仓）；imodel-native 相关细节不得复制回公开仓。
- **清理注（2026-12-12）**：已删除历史过程稿的引用改为“历史引用：`文件名`”纯文本；原文从 Git 或仓库外备份恢复。当前冻结入口以本矩阵、`ADR-FREEZE-PACK-2026-12-12.md` 与当前签字的 CCB/ARB 记录为准。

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
| `LubanFeatureRpcInterface` | 平台/后端 | **1.95.0（R1-1a identity/refs 单一规范命名；Owner 2026-12-14 批准 D-R1A-1..11；CCB/ARB signed 2026-12-14（X-43；QA/Legal excluded）；配对 backend 与真栈 smoke 已完成；wire 值不变；已 push `main` 并发布公开预览候选 `backend-20261214-r1a`（GitHub Pre-release；四镜像同 tag；无 SBOM/签名/独立 QA、无 1.92 回滚对，非生产）；产品开关未启用）**；**1.94.0（S4c-1 `updateEntity.entityClass` additive；Owner 2026-12-13 授权实现；CCB-20261213-002 signed 2026-12-14（X-43；QA/Legal excluded）；仅 shared，配对 backend default-off；`SKETCH_V2_ENTITY_CLASS` default off；未发布/未启用）**；**1.93.0（S4F-06 outputState additive；Owner 2026-12-13 授权实现；CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal excluded）；仅 shared，配对 backend required；未发布/未启用）**；**1.92.0（AF-2 1.92 sketch-owner additive；1.91 AF-2 读面；CCB/ARB signed X-35/X-37；未发布/未启用）**；**1.91.0（AF-2 W1；工作树；additive 只读 `getHistoryTree`，default off；旧 `getFeatureTree` 逐字不变；**CCB/ARB 2026-12-11 签署为 Approved（solo-project exception X-35）**；未 commit/push、未发布、未启用、未 Shipped）**；上一未发布列车 **1.90.0**（Owner 2026-12-09 最优路线；**CCB 未签字、未 commit/push、未发布、未启用**）：**v1.90（2026-12-09 SK-C13 additive，default-off；SK-C13 批不新增 RPC 方法；2026-12-09 C4 批在同一未发布列车追加 `getSketchV2MigrationReport`/`applySketchV2Migration`/`verifySketchV2Migration` 三个 additive 方法，default-off、CCB 未签收、无 Web UI/真实数据迁移）；2026-12-09 C3 批同列车追加只读 `getSketchV2Output`（`SketchV2OutputReadResultV1`：ready=`sketchId/sketchRevision/designHash/outputRevision`+共享 `SketchOutput`（RegionId/signature/loops/curves/validity）；unavailable=`sketch/output-unavailable`+精确 reason；default-off `SKETCH_V2_OUTPUT_RPC`；只读已持久化 1.0.5 记录，不生成/不 solve/不写；无 Web 消费）；2026-12-09 C3 revolve 同列车追加 additive `RevolveParams.axisRefV2`（与 legacy `axis` 恰一、仅 v2 草图行、strict parser、default-off 私有消费）** `SketchEditOpV2.createEntity.vertexAttachments`（既有/同批 draft 顶点附着；survivor ID/owner/role 不变）、`mergeVertices`（`survivingVertexId` + 非空/唯一来源；source tombstone 不复用；同实体双 role/自闭合 conic 拒绝）与 `transferVertexLineage`（显式 lineage root 转移给既有 co-owner；`lineageAlreadyOwnedByEntity` 等 fail-closed）；`v2-fields.ts` 可写 entity kind 增 `conic`；`conicRho` dimensionless ratio 尺寸（0<rho<1，每 conic 一个，nominal 与 geometry.rho 单一事实一致）；caps `SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2=32`/`SKETCH_EDIT_MAX_MERGE_SOURCES_V2=256`；K10 fitSpline A1 为 shared 包根导出（纯函数，不改 RPC 方法面；根导出仍无独立 freeze，D2 待 CCB）；legacy `getSketch`/`updateSketch`/`insertSketch` 逐字不变；1.89 backend 不能服务 1.90 web，1.90 backend 可服务 1.89 web（R2 应用层门未实现）。此前 **v1.89（2026-12-08 D-2026-12-08-06 / ADR-MAP-21 §10；shared-only contract，default-off，未接 backend/web/真栈/未发布）additive `getSketchDesign`/`applySketchEdit` + `FeatureOpResult.sketch`**（严格 v2 DTO/validator；`designHash` 收紧 `^sha256:[0-9a-f]{64}$`；legacy `getSketch`/`updateSketch` 不变；**Q-7 `resolveQuerySpec` 已随同一 1.89.0 列车落地**（ADR-MAP-17 Q7-A：唯一 additive 只读方法 `(iModelKey, request, sessionId)`；复用 Q-7 DTO/严格 parser；无第二 Query DTO、无 handler；default-off、未接 backend/web/真栈/未发布））；`FeatureOp` 12 种；Feature 类型 22 种（含 `draft`/`twistExtrude`；2026-11-26 勘误：D2 已补 `opDsl` 21/21，原记 20 种）（+featurePattern/featureMirror/transform/splitPart/moveFace；faceExtrude/cPlane/hole 沿用）；v1.35 `insertSketch.projections` 草图→草图投影（ADR-0009 切片 1a）、v1.36 transform（ADR-0010 切片 1）、v1.37 `MirrorParams.planeLine` 任意平面（ADR-0011 切片 1）、v1.38 `TransformParams.scale/scaleOrigin` 均匀缩放（ADR-0010 切片 2）、v1.39 splitPart 单侧世界平面（ADR-0012 切片 1）、v1.40 `CPlaneParams.line/angleDeg` LINE_ANGLE（ADR-0013 切片 1）、v1.41 `MirrorParams.faceRef` 面镜像（ADR-0011 切片 2）、v1.42 moveFace 面偏移（ADR-0014 切片 1）、v1.43 `CPlaneParams.point` LINE_POINT（ADR-0013 切片 2）、v1.44 `CPlaneParams.threePoints` THREE_POINT（ADR-0013 切片 3）、v1.45 `TransformParams.scaleAxes` 非均匀缩放（ADR-0010 切片 3）、v1.46 `MoveFaceParams.distancesMm` 逐面距离（ADR-0014 切片 2）、v1.47 `FeatureMirrorParams` 特征级镜像（ADR-0011 切片 3）、v1.48 `MirrorParams.operation` 加入/移除/相交（ADR-0011 切片 2c）、v1.49 `FeaturePatternParams.centered` 居中线性阵列（ADR-0007 切片 6）、v1.50 `HoleParams.tipAngleDeg` 钻尖角 (0,180]（ADR-0006 切片 A5；缺省/180=平底）、v1.51 `ExtrudeParams.draftAngleDeg/draftPullDirection` 拔模（ADR-0005 Phase 4；仅 sketchId+blind）、v1.52 `ExtrudeParams.endFaceRef` + `endBound=upToSurface` 平行平面目标面（ADR-0005 Phase 5；后端动态解析面平面，非参数快照）、v1.53 `ExtrudeParams.bodyType/THIN + thinThicknessMm` 薄壁单侧（ADR-0005 Phase 6）＋同批实现 `endBound=upToNext` 最近平行面（无新字段）、v1.54 `ExtrudeParams.endOffsetMm/endOffsetOppositeDirection` upToSurface 偏移距离（ADR-0005 Phase 5 增补；仅 upToSurface）、v1.55 `ExtrudeParams.thinMidPlane` 薄壁中间平面（ADR-0005 Phase 6 增补；仅 THIN）、v1.56 `HoleParams.endBound=upToNext`（ADR-0006 切片 A6；孔轴最近平行面，支持多孔位逐位深度）、v1.57 `SketchConstraintDto.kind + "mirror"`（ADR-0004 增量；端点对/整线关于轴线镜像）、v1.58 `FeatureMirrorParams.sourceFeatureIds` 多源特征镜像（ADR-0011 切片 4；与单源恰一）、v1.59 `FeaturePatternParams.sourceFeatureIds` 多源特征阵列（ADR-0007 切片 9；与单源恰一）、v1.60 `ExtrudeParams.endVertexRef` + `endBound=upToVertex`（ADR-0005 Phase 7；草图顶点动态深度）、v1.61 `FeaturePatternParams.secondDirection` linear 第二方向网格（ADR-0007 切片 10；两方向总实例 ≤1000）、v1.62 `PatternParams.secondDirection` PART/body 线性第二方向（ADR-0007 切片 13；世界轴枚举，总实例 ≤1000）、v1.63 `PatternParams.oppositeDirection` 线性第一方向反向（ADR-0007 切片 14）、v1.64 `FaceExtrudeParams.startOffsetMm/draftAngleDeg/draftPullDirection` 起始面偏移/拔模（ADR-0016 A1/A2/A3/A4：A1 语义接线；A2 逐边解析壳体 tool 12/12 line、最终 Unite **20/20 line**、Bumper pre-fillet **657,764.787185 mm³**；A3 S10 `capFaceProfile` → faceExtrude + 起始面唯一匹配（ADD-only）；A4 Fillet 1 rb=3 oracle **16/16 = 实际选择**（底面 4 条 z=0 loop 尖边未选）、最终 **636,731.650 vs 636,731.499（+0.000024%）**、全 status=0/1 body/push+冷重开；旧 −0.374% 为审计 20 边回退多选底面 loop，已退役；A1/A2 已随 `backend-20261110`（shared 1.64.0）发布，私有 evidence 已固化；示例索引 Bumper 为第 18 例（私有 18 / 公开 strict 19）；generic resolver 12 边仍为独立 blocked-kernel）；v1.65 `FilletParams.targetBodyIds` + `FilletEdgeRef.bodyKey` 多目标 fillet 首切片（ADR-0015 B6.1）；v1.66 `FaceExtrudeParams.splitByLine` 单线 imprint 面切分 material/void + keepPoint（ADR-0006 D2）；v1.67 `FaceExtrudeParams.noOpEvidence` 源证据零变化 remove（仅 remove + 非空证据，非失败回退；ADR-0006 D2）、v1.68 `FeatureOp.insertFeature.targetBodyIds` 扩展 throughAll REMOVE extrude/hole 多目标（单特征行逐体求值 all-or-nothing；ADR-0015 B6.2）、v1.69 `LoftParams.sketchIds` 二元组→≥2 有序数组（多截面放样；BRepCore Loft 原生 N-profile，ADR-0019）、v1.70 `renameFeature`/`renameBody` RPC + `FeatureTreeEntry.name` + `RenameResult`（Onshape 树内联重命名；jsonProperties 元数据，无 schema 变更）、v1.71 `SketchConstraintDto.expression?` + `VariableDto`/`updateVariables`/`getVariables` + shared 纯表达式求值器（ADR-0020 草图表达式/Part Studio 变量 S1；schema additive 01.00.01）、v1.72 `VariableDto.type?/description?` + `collectVariableReferences`（ADR-0020 S3；缺省 type=length，后端按尺寸量纲校验变量类型；additive 兼容旧三字段载荷）、v1.73 `ExtrudeParams.distanceExpression?`（ADR-0020 S4a；仅 blind 深度，`distance` 保持必填物化快照；后端写/预览/updateVariables 物化，表达式随 params 持久化；shared→backend→web 同批，S4b 回显未触碰表达式）、v1.74 其他特征数值字段表达式（ADR-0020 S4c：`FilletParams.radiusExpression?`、`ShellParams.defaultDistanceExpression?`、`HoleParams.diameterExpression?/depthExpression?`（孔深仅 blind）、`ExtrudeParams.secondDirectionDistanceExpression?`（仅第二方向 blind）/`startOffsetExpression?`/`thinThicknessExpression?`/`draftAngleExpression?`、`RevolveParams.angleExpression?`（度书写→弧度物化，仅非 fullRevolve）；数值目标保持必填物化快照，后端 field-spec 泛化求值 + 物化后 schema 复验 + `updateVariables` 全键扫描；shell 表达式为有符号距离）、v1.75 表达式求值错误结构化（`ExpressionFailure.detail?: ExpressionErrorDetail` 17 种 locale-neutral 细节 + `attributedVariable`/`referenceChain`；`message` 逐字兼容；web 全部表达式错误点 zh/en 本地化，无 detail 时本地化兜底）、v1.76 线性阵列间距表达式（`PatternParams.spacingExpression?` 与 `FeaturePatternParams.spacingExpression?`；仅 kind=linear，`spacing` 保持必填物化快照且写/预览载荷须携带占位键，circular 显式拒收；第二方向/角度/count 表达式不在列）、v1.77 倒角数值字段表达式（`ChamferParams.values1Expression?/values2Expression?`；仅标量目标、mode 1/2/3；mode 2 values2 为 length、mode 3 为 angleRadFromDeg（度→弧度）；mode 0/4 与数组目标显式拒收）、v1.78 孔特殊样式表达式（`HoleParams.counterboreDiameterExpression?/counterboreDepthExpression?`（仅 counterbore，length）、`countersinkDiameterExpression?`（仅 countersink，length）、`countersinkAngleExpression?`（仅 countersink，angleDeg 度）；数值目标保持物化快照，样式不适用显式拒收；tipAngle 不接）、v1.79 阵列第二方向间距表达式（嵌套 `PatternSecondDirection.spacingExpression?`/`FeaturePatternSecondDirection.spacingExpression?`；目标 secondDirection.spacing，length，占位必需；与顶层第一方向同名键按路径区分；物化保留 count/centered/axis）、v1.80 环形阵列角度表达式（`PatternParams.angleExpression?`/`FeaturePatternParams.angleExpression?`；仅 circular、kind angleDeg 度、angle 占位必需；linear 携带拒收；count 表达式不支持）、v1.81 `SketchConstraintDto.kind + "symmetric"`（ADR-0022 S1；refs 恰 3=[实体A,实体B,轴线 line]，A/B 同型 point/line/arc/spline；后端复用 SLVS_C_SYMMETRIC_LINE）、v1.82 独立拔模特征 `draft`（ADR-0021 / AX-01，TaperFaces；`DraftParams` 面集+中性面+拉方向+角度，面集相对中性面沿轴拔模，中性面须为上游平面面）、v1.83 `SketchConstraintDto.kind + "slotWidth"` + `slotMode: "concentric"|"ring"`（ADR-0023；concentric refs=[中线圆/弧,内,外]、value=径向宽度；ring refs=[N 中线(line),N 外边界,N 内边界]、value=槽宽；一个可见尺寸同时驱动两侧；后端 solver-neutral 补内部 parallel/有符号垂距/隐藏径向构造；旧后端遇未知 kind 明确拒收零变更）、v1.84 `slotWidth` ring 中线扩展 **line/arc、N≥2**（ADR-0022 §2.12 / ADR-0023 §2.4：线中线 parallel+有符号垂距 ±w/2；弧中线同心+隐藏径向构造径向间距 w/2（10 条内部方程）；闭合 line+arc 混合环槽与单毂分支链槽；旧全 line/N≥3 载荷不变；弧型 ring 被旧后端按类型门拒收零变更）、v1.85 草图外部引用 S1（AIRR `2026-11-21-sketch-external-references-airr.md`）：`SketchExternalRef` 单形态 interface → **三分支判别联合**（`sketchEntity` 旧形态逐字保留 / `bodyEdge` / `bodyFace`）、`SketchExternalRefKind`（project/projectEndpoint/pierce/intersect/silhouette）、`SketchExternalReferenceDto`（持久引用行：id/kind/source/entityIds/localEntityId/options/construction）、`SketchProjectionErrorCode`（14 码）+ `SketchProjectionErrorDto`/`SketchProjectionStatusDto`（读面 fail closed）、`SketchDto.externalRefs/projection`、`FeatureOp.insertSketch/updateSketch.externalRefs`（updateSketch 省略库内已有引用 → `projection-external-refs-omitted` 零变更）、`SketchProjectedMarker.refId/derivation`、`SketchProjectionRequest` 旧 `{sourceSketchId,sourceEntityId}` 与新 `{source}` 双分支。**TS 源码级不兼容**（联合窄化，消费者同批；JSON/运行时 additive）。S1 **bodyEdge**、S2 **PIERCE**、S3 **bodyFace**（平面面边界 `loops=outer|all`，外环/孔环逐边精确 line/arc/整圆，曲面/样条/椭圆整面拒收）通道已落地并真栈验收；INTERSECTED（S4a：精确面×平面切片 API 未暴露 → blocked-kernel）与 SILHOUETTED（S4b：无产品级精确轮廓接口 → blocked-design）及约束引用投影曲线仍 op 边界 `projection-unsupported` 拒收，不提供假入口；v1.86 新增 `applyFeatureOps`/`FeatureOpGroupResult`（C7 operation group，服务层+公共 RPC+UI/Agent 入口）、v1.87 `FeatureTreeEntry.stableId?/visible?/properties?`（P0/P1 stable feature identity + active-config tree projection：stableId=显式 `LubanCAD.Feature.stableId`（1.0.3），旧 1.0.2 只读回退 BIS FederationGuid，缺省回退 `id`；visible 缺省 true；properties 缺省=无 active config 投影且过滤 `luban.*`；旧客户端/旧后端载荷逐字兼容）；**v1.88（2026-12-07 R1，ADR-MAP-16 DRAFT）Feature RPC additive optional v2 字段**（不改方法签名/不新增方法；**不新增 `resolveQuerySpec`**——Q-7 未批）：`FeatureTreeEntry.featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?`、`FeatureOp.insertFeature/updateParams.paramsVersion?/paramsDigest?`、`BodyRef/BodyInfo.bodyId?/partId?/refVersion?`、`SketchDto.paramsVersion?/sketchRevision?/designHash?`、`SketchSummaryDto.paramsVersion?/sketchRevision?`、`SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`、拓扑 v2 字段 `FilletEdgeRef.edgeRefV2?`/`ShellParams.faceRefsV2?`/`MoveFaceParams.faceRefsV2?`/`DraftParams.faceRefsV2?/neutralFaceRefV2?`/`MirrorParams.faceRefV2?`/`ExtrudeParams.endFaceRefV2?`/`FaceExtrudeParams.faceRefV2?`（canonical `EdgeRefV2`/`FaceRefV2`）；旧字段逐字保留、v2 在场以 v2 为准且失效 fail-closed（无 legacy 静默回退）；shared→backend→web 配对；**1.87 backend 不能服务 1.88 web，但 1.88 backend 可服务 1.87 web**（不得声称精确握手保护；v2 下发须应用层版本能力门/等值 pin=**R2 门**）；R1-FIX 新增 `src/rpc/v2-fields.ts` shared 校验入口（canonical ID/refVersion/paramsVersion/digest 配对、`faceRefsV2` 等长/同序/重复/scope；backend 必须调用）；backend/web 未接线、未发布 ；**并行并入 wave（同 1.89.0 接口面；v1.86–1.88）**：`LoftParams.operation`/`SweepParams.operation`、`SweepParams.path`/`isFrenet`（`SweepParams` 为 `SweepParamsBySketch | SweepParamsByPath` 联合）、`twistExtrude`/`TwistExtrudeParams`；旧字段/旧载荷逐字兼容，消费者同批窄化 | P0 | ADR + shared 版本 bump + 双端 PR + 兼容矩阵；`contract-freeze.json`/contract bundle 同 PR；发布前 clean bundle | shared 单测（1.90 工作树 shared full PASS（见最新证据文档）；含 SK-C13 attach/merge/transfer、conic/conicRho、C4 migration DTO、v2-fields 负例与版本握手）、web capability-ledger 6/6、shared build/lint PASS；freeze 1.90.0 `sha256:1532c2a4b5f8…`；backend 契约测试/真栈 e2e 见 C13 Region 240/240 与 C4 migration 75/75 证据 |
| `FeatureOp` / `FeatureParams` | 平台/后端 | 12 种 op、21 个参数联合（+FeaturePatternParams/TransformParams/SplitPartParams/MoveFaceParams/FeatureMirrorParams/DraftParams/TwistExtrudeParams） | P0 | 单源生成 schema/白名单；禁止手工双写 | shared 契约测试、`opDsl` 白名单一致性 |
| `LubanRpcInterface` | 平台 | **1.1.0**；15 方法；旧 edit-command 三方法已删除（X-01） | P0 | 变更需 bump + 双端同发布；编辑一律走 `EditTools`/FeatureOp | 调用图检查（旧三方法 0 调用）、真栈 e2e |
| `LubanIpcInterface` | 平台 | **1.1.0**（`LUBAN_IPC_INTERFACE_VERSION`）；`downloadBriefcase`（latest-head，1.0.0 行为/签名不变）+ `downloadVersionBriefcase`（G1 D5 additive：`VersionOpenRequest{changesetId|changesetIndex|namedVersionId}` → `VersionOpenResult`，`briefcaseId:0`、`mode=readonly`、服务端目标键缓存、无写租约/head 变更；无会话/未 ready/shared 布局 fail closed）+ `createAssembly`/`listAssemblies` | P1 | additive only；bump `LUBAN_IPC_INTERFACE_VERSION` + shared → backend → web 同批；禁止修改既有方法/DTO（改动须 major + 兼容矩阵） | shared `LubanIpcInterface.test.ts`、MS version-open/日志脱敏单测（4 files/42 tests）、真栈版本打开（blocked until canary，X-25） |
| `@luban-cad/shared` 总契约 | 平台 | 1.91.0（Feature RPC `interfaceVersion`，工作树 AF-2 W1；additive 只读 `getHistoryTree`、default off；**CCB/ARB 2026-12-11 签署为 Approved（solo-project exception X-35）**；未 commit/push/未发布/未 Shipped；包 semver 仍 1.0.0；上一未发布列车 1.90.0 = SK-C13 vertexAttachments/mergeVertices + conic v2 写读 + C4 migration RPC + C3 只读 output RPC + C3 revolve `RevolveParams.axisRefV2`（与 legacy axis 恰一；default-off 后端消费）+ C3 regionRefs 持久面域选择 + C3 hole `HoleParams.positionRefsV2`（v2 稳定孔位；与 legacy pointIds/vertexRefs 互斥；default-off 后端消费）+ K10 根导出列车；1.89.0 = sketch v2 RPC contract slice + Q-7 列车）；`strict:false` 待修 | P0 | 契约先行；运行时版本握手；禁止并行 REST DTO | shared tsc/单测、双端兼容测试 |
| GS shared protocol（`gsContract`: `EvalRequest`/`ArtifactManifest`/`GsQueryNodeV2`/`GsFeatureOpV2`；`gsFeatureSpi`: 21 特征 SPI，ADR-MAP-19） | 平台/架构（shared-only 契约；MS↔GS wire） | **gsProtocolVersion 2 = 唯一 product family**（v1 legacy read-only conformance）；`resolverVersion` request/manifest echo + 写回重查；op-local query 只接受严格 `GsQueryNodeV2{nodeVersion:2,kind,spec:QuerySpecV2}`（闭集/未知键拒绝/跨 plan 唯一 nodeId/重算 queryHash）；`queryResolutionDigest` 覆盖实际 QuerySpec 子树 + V2 anchor/output bindings；`materializedParams` op-owned `ParamsEnvelope`（顶层禁止）；**GSP-P0（2026-12-08 shared 契约已实现）**：`GsOpPlanV2` additive `feature` op（`GsFeatureOpV2`），21/21 per-feature named+typed field table + `paramsVersion`/`paramsSchemaId` pins、显式 21 supported/57 unsupported registry interfaces、unknown feature/op/field/pin 稳定码；无第二协议/DTO family、无 untyped field kind。**无 GS/MS runtime、无 backend/web 接线、无真栈/发布** | P0（MS↔GS wire） | ADR-MAP-19 + shared additive 契约 + `modeling-contract-freeze.json`/contract bundle 同 PR；GSP-P0/GSP-P1 shared 已落地；runtime 接线前须完成 GSP-P0Q/P1 conformance 与 GSP-P0 runtime（in-MS）；不得恢复 v1-only GS 或静默重解释 v1 | shared **52 files/1822 tests**；modeling freeze 35 modules `sha256:765da562…`（manifest `daed8070…`）；contract freeze/validator freeze 未变；contract bundle `--mode ci` PASS（`78763afe…`，dirty；非发布证据） |
| 编辑器流程默认值 / autosave / 版本（ADR-0017，2026-11-12） | 平台/后端 | `shared/src/render/render-defaults.ts`（additive 常量，无 RPC 方法）；autosave 复用现有 `connection.pushChanges`；版本复用现有 Named Version/changesets；无 schema/REST DTO 变更 | P0 | ADR-0017 + AIRR `2026-11-12-editor-flow-parity-airr.md`；shared → backend → web 同批；旧 iModel 不迁移 | shared/viewer 单测、真栈 `editor-first-frame`/`new-part-studio`/`sketch-face-plane`/`autosave-version`、`verify-stack` |
| `LubanCAD` schema / `params` | 后端 | 当前 schema 版本与 `params` JSON 形态 | P0 | ADR + 迁移 + 旧数据 fixture | schema/migration 测试、真栈旧库回归 |
| Native addon 合同 | Native/平台 | `NativeLibrary.ts` + addon ABI；P1 exact-helix（2026-12-06）：core-common `BRepGeometryCreate.parameters` 追加 `BRepSweepProps.sweepHelix`（`@alpha`，product metres），私有 native op 8 `parameters.sweepHelix` 严格解析/内部 `AcisCreate` 导出（AIRR `2026-12-06-exact-helix` 已批准；两冻结 hash `solidKernel`/`psbRepOperation` 不变，不作新冻结项）；P2/Frenet frame（2026-12-08）：core-common `BRepSweepProps.sweepFrame?: BRepGeometrySweepFrameParameters { mode: "frenet"; helix: BRepGeometrySweepHelixParameters; chordBound: number }`（`@alpha`，product metres；`sweepFrame`/`sweepHelix` mutual exclusion 由 native 严格解析器 fail closed），私有 native op 8 `parameters.sweepFrame` 严格解析 + 内部 frame helper（post-kernel actual-output gate；私有符号不在公共仓登记）（AIRR `2026-12-07-frenet-frame-airr` 已批准；两冻结 hash `solidKernel`/`psbRepOperation` 不变，不作新冻结项；无新 op，op 29 不扩展） | P0 | C++ 接口与 `NativeLibrary.ts` 同 PR；公共 core-common 与私有 native/backend 同批；下游回归；stale-addon pin（pinned native commit/Delivery + `using dev build from` 横幅 + `sweep.frameRouteUsed` route 值；无 pin 不声明 target） | ctest + addon 测试 + 下游替换回归；core-common 单测/build + `check-interface-freeze.mjs`；backend 资格/route/fallback 测试 |
| Native addon PSBRep 操作基线 + 运行时握手 | Native/架构（公开仓消费者：editor/core） | **interfaceVersion 2 / 39 ops checked-in baseline + 运行时握手**（2026-12-10 additive op 38 `MeasureFaceMassProperties`；既有 op id/语义不变；旧 2/38 addon 被精确操作数握手拒绝）：addon 导出 `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`（只读 `BRepInterface` getter，无 ABI 变化；仅 PSBRep 构建存在，缺失即 fail-closed）；`NativeLibrary.ts` 同步声明；editor `NativeInterfaceContract` 做 enum↔baseline 编译期校验 + onStart/首 dispatch 运行时握手；core 用同一 baseline + 共享运行时校验对 public op fail-closed，并（N7-FIX/N7-FIX2）对 `IModelDb.getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics` 四个非 op BRep 入口在 native 前握手（`elementGeometryRequest` 先一次性 plain-data 快照；仅快照中的 own enumerable data `skipBReps=true` 非 BRep 路径除外；accessor/Proxy/未知 key 在 native 前拒绝）；N7-FIX3（2026-12-07）继续把 `IModelDb.requestSnap`/`getGeometryContainment`/`exportGraphics`/`exportGraphicsAsync`/`exportPartGraphics`/`exportPartGraphicsAsync`/`simplifyElementGeometry`/`tiles.requestTileContent`、RPC-only `IModelReadRpcImpl.generateElementMeshes` 与导出的 `ElementGraphics.ts` helper 前置同一握手（helper 为单一 native choke point；失败零 native；含 2D 整体 fail-closed；`tiles.getTileContent`/`requestTileTreeProps` 为纯读取不设门）；2026-12-06 19:28 workspace 与 `dist-backend` 已换 rebuilt addon `5E8E58…` 2/38（dist-backend 为 dev-build overlay，非发布产物；X-07 退出项实现，例外仍 open 待真栈/发布） | P0（公开边界） | 基线/握手变更须重新生成 `NativeInterfaceContract.generated.ts`/core baseline，补 ADR、native ctest 与下游回归；不得用 TS 侧基线冒充 native 运行时版本 | native `tools/smoke-psbrep-handshake.js` PASS（manifest 2/38 + exact-match + 非法入参）；ctest Freeze/Manifest/BRepCore/PSBRepGeometry PASS；core guards **194 passing**（71 + 42 N7-FIX2 + 81 N7-FIX3 剩余非 op 入口）；standalone 真实 addon **6 passing**（N7-FIX 2 + N7-FIX3 4）；editor 4 files/65 tests；真实 addon 对 core/editor 编译产物校验 PASS；真栈 e2e：N9C N3B narrow + G3 N3C 握手正向/缺失与 N3E editor IPC 门 PASS（证据 `docs/architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`）；进程内 `_nativeDb`/`IModelNative.platform` 旁路、N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈、发布产物与托管 native CI 仍为残余；2026-12-10 op38 基线配对：native 116 exports / 39 ops ctest PASS（PSBRepGeometryTest 43/43、BRepCoreTest 358/358），public core baseline 已更新为 2/39（mocha/tsc 执行待下游 2/39 addon 重建回归） |
| Editor capability policy | 编辑器/平台 | `EDIT_IPC_METHOD_POLICY`（exhaustive；新增 IPC 方法必须分类）+ `OperationCapability`；`thickenSheets: blocked-license`、`deleteSubEntities: edge-only`；稳定错误 `blocked-license`/`blocked-kernel`/`blocked-unknown-capability` | P0（编辑写边界） | 新增/改名 IPC 方法必须同 PR 分类；blocked 能力解禁须 Legal/ADR + 证据 | `@itwin/editor-backend` 4 files/65 tests；`@itwin/editor-frontend` 5 files/33 tests；build/lint PASS |
| Persistent topology id cardinality（PSBRep op32/33/36，ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07） | 编辑器/平台（公开 editor 契约；私有 backend 消费） | Native 缺省 `Cardinality::Unique`（`missing-topology-id`/`ambiguous-topology-id` fail-closed）；`allowMultiple:true` = Any，回调附 `matchCount`/`cardinality`。`@itwin/editor-common` 新增 `TopologyIdQueryOptions`/`TopologyIdMatch`/`TopologyIdResolution`/`resolveTopologyIds` 与稳定码 `ambiguous-topology-id`；`facesFromId`/`edgesFromId` 默认 strict，`edgesFromOwnId` 默认保留分裂片集（可显式收紧）；top-level `elementGeometryCacheOperation` 请求键不变（新字段仅在 `params` 内），core snapshot/unknown-key 拒绝不改 | P1（editor backend IPC） | 语义/默认变更须补 ADR + 下游调用点 strict/set 分类 + native/backend 回归；不得把 strict 默认改成静默取一片；下游迁移已按 ADR §2.3 分类 | `@itwin/editor-backend` 5 files/81 tests（含 cardinality true/false/error/metadata）；私有 backend 目标 3 suites 19/19、定向 14 suites 140/140、全量 311/312 files（3717 passed / 1 expected fail / 24 skipped）、`tsc --noEmit` PASS（未真栈/未发布） |
| Core public BRep/geometry-cache op gate | Native/架构（core） | `BRepGeometryOperation` 移除 Thicken/`BRepThickenProps`；`BREP_GEOMETRY_OPERATION_POLICY` exhaustive；`IModelDb.createBRepGeometry` op6 → `blocked-license`；`IModelDb.elementGeometryCacheOperation` op16 → `blocked-license`、op22 edge-only（face → `blocked-kernel`）、baseline 外 → `blocked-unknown-capability`；一次性 null-prototype snapshot；两项在 native 前调用 loaded addon 运行时握手（`internal/NativePlatform.ts`），失败 → `blocked-unknown-capability` 零 native op；N7-FIX/N7-FIX2 将同一握手前置到 `getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics`（`elementGeometryRequest` 先一次性 plain-data 快照；仅快照中的 own enumerable data `skipBReps=true` 非 BRep 路径除外；accessor/Proxy/未知 key 在 native 前拒绝） | P0（public core 边界） | 解禁/新增 op 须 ADR-MAP-10 + Legal + native ctest + 真栈；不得只改 UI/editor 包装；X-29 已由 N8 关闭（2026-12-06）；新增 `@internal` 导出须重跑 `extract-api` 进入 api report | core-common API report；core-common vitest 1/3；core-backend guards **113**（含 runtime mismatch/missing/throwing + 非 op 四入口）+ thicken 1；真实 addon 对编译产物校验 PASS |
| 玄机几何内核公共 API | 玄机几何内核/平台 | **0.1.0（M0，未接入）**；私有仓 `trueform`（仓外） | P0（接入前冻结） | ADR + SemVer + `SolidKernel.h` 适配层 + 一致性套件 | trueform ctest + 下游真栈回归 |
| Solver-neutral 合同 | 后端/求解器 | `SolverTypes` 接口 | P0 | ADR + 双跑一致性语料 | 求解器 conformance + 矛盾/欠定/弧/样条 |
| Hub REST | Hub/平台 | 官方 clients + `docs/api-specs/*.json` + hub Swagger | P0 | 官方契约优先；本地实现不得私改语义 | 官方 client 契约测试、hub e2e |
| Hub internal checkpoint agent API | Hub/平台 | `/internal/imodels/:iModelId/checkpoints/{:checkpointId/claim,heartbeat,complete,failed}` 与 `GET /internal/imodels/:iModelId/changesets/:id/chain`；**G1 B6 P0 双模 `ServiceAuthGuard`**：优先签名 service token（scope `checkpoint.agent`，签名服务名=`CHECKPOINT_WORKER_SERVICE_NAME`；`Authorization: Bearer` 或 `X-Service-Token`），legacy `X-API-Key`+pinned `X-Service-Name` 仅在服务客户端 off（默认）或显式 `AUTH_SERVICE_LEGACY_API_KEY=allow` 时接受；`:checkpointId` = outbox job id；不接受容器/URL/SAS；`complete` 必须携带 worker readback | P1（内部作业面） | 只服务 checkpoint worker；变更需更新 AIRR `2026-11-23-D4-CHECKPOINT-CONTROL-PLANE`/`2026-11-23-B6-SERVICE-IDENTITY-P0` 与 hub 单测；不得复用为公共 API | 路由/守卫元数据单测；隔离 relational e2e（无凭据/错 profile/正确 worker/legacy）；真实 worker 联调为后续门 |
| Hub service-token endpoint | Hub/平台 | `POST /auth/token/service`（`AUTH_SERVICE_CLIENTS_ENABLED=shadow`；默认 404）；body `serviceName|clientId`+`clientSecret`；返回 300–900s（默认 600s）HS256 JWT，claims `typ=service/ver=1/iss/aud/sub=service:<name>/scopes/jti/secretVersion/iat/exp`；无 refresh/session；`authz.decide`、`auth.delegation`、`auth.obo`、`audit.read`、`checkpoint.agent`、`session.status` 封闭 allowlist，无用户数据 scope；无公共创建端点（CLI provisioning）；B6 P2 以 additive 迁移 `20261124000003` 追加 `session.status` | P1（内部身份面） | 变更需更新 ADR-G0-16 附录 A + AIRR `2026-11-23-B6-SERVICE-IDENTITY-P0` + hub 测试；不得用于用户数据面或 OIDC 客户端混用 | hub 单测 P0 46 + P2 route/scope-migration 用例（受影响 11 suites / 64 tests）；隔离 relational e2e P0 3 suites / 30 tests + P2 session-status 用例（本轮未执行） |
| Hub internal session-status probe | Hub/平台 | `GET /internal/auth/sessions/:sessionId/status?userId=<id>`；**B6 P2 `ServiceAuthGuard` 双模**：优先签名 service token（scope `session.status`，签名服务名=`AUTH_OBO_SERVICE_NAME`，`X-Service-Token` 或 `Authorization: Bearer`），legacy `X-API-Key`+pinned `X-Service-Name` 仅在服务客户端 off 或显式 `AUTH_SERVICE_LEGACY_API_KEY=allow` 时接受；只返回 `{active:boolean}`；不接受/返回 token 或 PII；不是用户认证路径；用户 JWT 拒绝 | P1（内部身份面） | 只服务 modeling-server WS 周期复验；变更需更新 AIRR `2026-11-23-B1.2b-WS-REVALIDATION` / `2026-11-23-B6-SERVICE-IDENTITY-P0` 与 hub/MS 单测；不得复用为公共 API 或用户鉴权 | hub `session-status.controller.spec.ts` + `service-session-status-route-auth`/route-wiring/scope-migration 单测；隔离 relational Hub e2e（原 probe active/mismatch/revoked + P2 service-token/错服务/用户 JWT/缺 scope/legacy pin/disable/rotate，本轮未执行）；MS `hubSessionStatus`/`serviceToken`/`internalAuth` fake-Hub 单测；MS 真栈 WS 撤销与 canary 为后续门 |
| Webhook events/signature | WA/平台 | 官方 samples + `docs/WEBHOOK_CONFIG.md` | P0 | 双仓同 PR；版本化事件名/头 | validator/forwarder 测试、真栈 e2e |
| IPC channels | 平台 | `luban-ipc` / `ipc-app` | P0 | 名称冻结；双端发布门 | 真栈 IPC e2e |
| 端口/环境键 | 平台 | `docs/PORTS.md` | P1 | 先登记后使用 | verify-stack |

---

### 2.4 ADR freeze pack intake（2026-12-12，Conditionally Approved；interface/schema 未冻结）

> 本节登记 7 个 ADR/冻结包的**条件架构批准**（X-39），**不是接口/schema 冻结**。实现前仍需各 schema/RPC/版本 CCB；条件见评审包。

| ADR | 冻结范围 | Owner | 当前状态 | 冻结条件 |
|---|---|---|---|---|
| `ADR-FT-01` | 有序历史、DAG、rollback/suppress/delete/reorder、同步求值、一个 undo | ARB/Owner | Conditional Approve | 错误码/事务/undo 矩阵与实现 schema 需 CCB |
| `ADR-FT-02` | row/feature/sketch/region/topology/body/bodySet/output 身份、NamingLedger、lineage | ARB/CCB | Conditional Approve | BIS NamingLedger schema/迁移另立 CCB |
| `ADR-FT-03` | 端口、单/多输出、body set、outputRevision、行投影持久化 | ARB/CCB | Conditional Approve | 行投影 ports 字段/outputRevision 实现 schema 另立 CCB；FeaturePort 后置 |
| `ADR-FT-04` | Feature layer/q*/Manifest、草图 v2 权威/可消费性、第一闭环 Extrude | ARB/CCB | Conditional Approve | 框架+Extrude 冻结；其余特征逐项 AIRR |
| `ADR-FT-05` | 命令 V2、preview=commit、undo/journal、checkpoint 绑定、写租约 | ARB/CCB | Conditional Approve | V2 RPC/版本 bump/双端发布另立 CCB |
| `ADR-FT-06` | iTwin/BIS 底座、映射、VS-BIS spike S-01..S-06 | ARB/Owner/Hub | Conditional Approve | S-01..S-06 Go/No-Go；No-Go 不得绕第二套文档库；Legal 待 |
| `ADR-FT-07` | SolidKernel/PSBRep/BRepCore/ACIS 边界、native v3、SolverCore | ARB/Native/Legal | Conditional Approve | 边界+v2 兼容冻结；v3/SolverCore 接口另立 ADR；Legal 待 |

> 本节是条件架构批准，不等于 wire/schema 冻结或实现授权；未完成对应 CCB/Legal/证据门前不得宣称接口/schema 已冻结。

> **2026-12-12 单轨收敛（FT-08，CCB-20261212-002/X-40）**：Owner 指令确定
> **SketchDesign v2-only 产品路线 + RPC 1.92 下限**。FT-04 的“v1 产品默认/双轨”
> 与 FT-05 的“V1 内部信封保留”在**产品路线/内部测试件**层面被
> `ADR-FT-08` 修订；**不改**旧 v1 文档只读兼容（X-41）、wire V1 保留与
> breaking/major 删除门（S5）、VS-BIS/VS-PS 门。interface/schema 仍未冻结；
> 1.92 仍按保守口径不宣称已冻结/已发布。

### 2.5 A0 登记：R1 决策状态（非冻结，2026-12-14）

> **本节是 A0 状态登记，不是版本行、不是冻结行、不是批准。** R1-2/R1-3/R1-4 的 26 条决策
> （D-R12-1..8、D-R13-1..8、D-R14-1..10）**全部待决**；`1.96.0`/`1.97.0` 仅为 AIRR 提案，
> **无对应矩阵版本行、非冻结、未实施**；本矩阵 `LubanFeatureRpcInterface` 当前仍为 **1.95.0**（§2）。
> 逐条状态、签字依据与版本提案见 [`R1-DECISION-STATUS-REGISTER-2026-12-14.md`](./R1-DECISION-STATUS-REGISTER-2026-12-14.md)。

| 切片 | 提案版本（未实施/未进矩阵/未冻结） | 决策状态 | CCB 条目（Proposed，A0 建议号） |
|---|---|---|---|
| R1-2 History/Command/Read 底座 | `1.96.0`（AIRR-R1-2 §5.2 建议；工作树） | 待决（8/8） | `CCB-20261214-002` |
| R1-3 草图语义 | `1.97.0`（AIRR-R1-3 §5.3 建议；工作树） | 待决（8/8） | `CCB-20261214-003` |
| R1-4 FeatureDefinition 单一源 | 不单独 bump（随当时 train：1.96.0 或 1.97.0） | 待决（10/10） | `CCB-20261214-004` |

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
   **2026-12-09 1.90.0 沿用同一握手语义**：1.89 backend 不能服务 1.90 web；1.90
   backend 可服务 1.89 web；R2 应用层门仍未实现。
   **2026-12-11 AF-2 W1 1.91.0（CCB/ARB 已签）沿用同一握手语义**：1.90 backend 不能服务
   1.91 web；1.91 backend 可服务 1.90 web（旧 `getFeatureTree` 逐字兼容；旧 web
   不调用新方法）；R2 应用层门仍未实现。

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

- 清单：`docs/architecture/contract-freeze.json`（本工作树冻结（未 commit）
  `LubanFeatureRpcInterface` **1.90.0** 与 `LubanRpcInterface` **1.1.0**）。
  1.90.0 为 2026-12-09 SK-C13 additive + C4 migration RPC 列车（Owner 2026-12-09
  最优路线；**CCB 未签字、未 commit/push、未发布**；default-off）：SK-C13 批不新增
  RPC 方法（`createEntity.vertexAttachments`/`mergeVertices` + v2 `conic` 可写白名单）；
  C4 批在同一未发布列车追加 `getSketchV2MigrationReport`/`applySketchV2Migration`/
  `verifySketchV2Migration`（`SKETCH_V2_MIGRATION_RPC` 默认 off；无 Web UI/真实数据迁移）；
  C3 批同列车追加只读 `getSketchV2Output`（`SKETCH_V2_OUTPUT_RPC` 默认 off；读取已持久化
  1.0.5 `SketchOutputRecord`，不生成/不 solve/不写；无 Web 消费）；
  Feature sourceHash `sha256:1532c2a4b5f8…`；legacy RPC sourceHash
  `sha256:f0992a0c79ed…` 未变。此前 1.89.0 为 2026-12-08 sketch v2 RPC contract slice +
  Q-7 同列车（最终 Feature sourceHash `sha256:641034601791…`；初切片 `bbdd96419177…`）；
  1.88.0 为 2026-12-07 R1 additive v2 字段（ADR-MAP-16 DRAFT；Feature sourceHash
  `sha256:b284cad9e259…`）。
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

- **2026-12-09 SK-C13/K10/C4 1.90.0 additive 列车（Owner 最优路线；工作树未
  commit/push；CCB 未签字；未发布/未启用）**：Feature RPC **1.90.0**（SK-C13 批
  新增 `vertexAttachments`/`mergeVertices`/`transferVertexLineage` op 与
  `conic`/`conicRho` 可写面；C4 批追加三个 migration 方法）；K10 fitSpline A1
  为 shared 包根导出（纯函数，默认 off/gated）。当前工作树
  `contract-freeze.json` Feature sourceHash `sha256:1532c2a4b5f8…`；
  `rpc-validator-freeze.json` v2-fields `sha256:b0abdfaefcc4…`；modeling freeze
  未回归（35 modules `sha256:31ee40ec4a84…`）；capability ledger 未因本列车
  变更（无能力翻转）；contract bundle `source.commit=9cef2fd9…`、
  `source.dirty=true`。`check-contract-freeze`/`check-modeling-freeze`/
  `check-rpc-validator-freeze`/`check-contract-bundle --mode ci` **PASS**；
  `--mode release` **FAIL（`source.dirty`）**。
  shared **54 files/1877 tests PASS**、build/lint PASS；web capability-ledger **6/6**；
  contract tooling node tests **76/76**。**本公共切片未新增 backend/web 接线；私有
  backend C13 default-off 状态不变（仓外，未复跑）；未真栈、未 commit/push/release；
  能力 default-off/不注册；Gate/Stage 不变。** conic/fitSpline 包根导出仍无独立
  freeze（D2 待 CCB）。

- **2026-12-09 C4 v1→v2 迁移 RPC additive（Owner C4 决策；工作树未 commit/push；
  CCB 未签字；未发布/未启用；无 Web UI/真实数据迁移）**：Feature RPC **1.90.0
  同列车扩大 scope，不二次 bump、不改变握手**；新增
  `getSketchV2MigrationReport`（只读 dry-run 报告）/`applySketchV2Migration`
  （reportHash + confirm:true + 可选 scope；每草图 EditTxn，只写 mappable；
  `scope:"recreate-only"` 显式零写；幂等基于 reportHash 派生 migrationId；
  needs-review/recreate-only/already-v2 一律不写）/`verifySketchV2Migration`
  （只读回读校验）三个 additive 方法，方法门 `SKETCH_V2_MIGRATION_RPC=off|on`
  默认 off（off 稳定 `sketch/migration-disabled` 零写）。严格 shared parser：
  own-data/unknown-key 拒绝、canonical `sha256:<64hex>` reportHash、`confirm:true`
  必填、report 计数一致性校验。`contract-freeze.json` Feature sourceHash
  `sha256:d275e1718be6640bbf297b3edbbb4c03cdc913db98bff5fcb2a3a12a1204ebdd`
  （文件 LF `ad6ee9d1…`）；`rpc-validator-freeze.json` v2-fields
  `sha256:d68853bb456d55363e96dab69c41501bffcdc59df021318239b780b4d5c32a0b`
  （文件 LF `1b58c939…`）；modeling freeze 35 modules `sha256:31ee40ec4a84…`
  （本切片未改 modeling）；contract bundle 文件 `05038c21…`
  （`source.commit=9cef2fd9…`、`source.dirty=true`、`dirtyEntryCount=283`）。
  `check-contract-freeze`/`check-rpc-validator-freeze`/`check-modeling-freeze`/
  `check-contract-bundle --mode ci` **PASS**；`--mode release` **FAIL（`source.dirty`）**。
  shared 59 files/**2026 tests** PASS；private focused **141/141**（含新增 9/9）；
  隔离真栈（291xx）**75 checks / 0 fail**（off/on、HITL、幂等、verify、
  迁移后编辑生成 output/Region、cold reopen、CLI plan/apply/verify/rollback）。
  **无 Web UI、无真实用户数据迁移、无 commit/push/release；Gate/Stage 不变。**
  capability ledger/feature manifest 未改。

- **2026-12-09 C3 只读 v2 SketchOutput RPC additive（Owner 2026-12-09 最优路线；工作树
  未 commit/push；CCB 未签字；未发布/未启用；无 Web 消费）**：Feature RPC **1.90.0
  同列车扩大 scope，不二次 bump、不改变握手**；新增只读
  `getSketchV2Output(iModelKey, sketchId, partStudioId?)`，返回
  `SketchV2OutputReadResultV1`：ready=`kind/sketchId/sketchRevision/designHash/
  outputRevision`+共享 `SketchOutput`（RegionId/signature/loops/curves/validity），
  unavailable=`kind/code:"sketch/output-unavailable"/reason/diagnostics?`。严格 shared
  parser（`parse/validateSketchV2OutputReadResultV1`）拒绝 unknown key、非 canonical
  sketchId/RegionId/edge token ID、非法 Region/loop 形状、非正整数 outputRevision，
  且 `output` 必须通过 shared `validateSketchOutput` 并与信封 pins 一致。方法门
  `SKETCH_V2_OUTPUT_RPC=off|on` 默认 off（off 稳定 `sketch/output-unavailable` +
  `rpc-disabled`，不解析 sketchId、不打开/读取文档）；on 路径 = 读 ACL/读屏障/
  v2 格式门/目标解析/当前 design head + 唯一 1.0.5 `SketchOutputRecord` 严格校验
  （recordJson byte-canonical + pin 列镜像 + stale/missing/ambiguous/invalid/
  under/ineligible 精确 reason）+ shared `consumeSketchOutput` 门；零生成/零 solve/
  零写/零 legacy fallback。`contract-freeze.json` Feature sourceHash
  `sha256:1532c2a4b5f8…`；`rpc-validator-freeze.json` v2-fields `sha256:b0abdfaefcc4…`；
  modeling freeze 35 modules 未变；contract bundle `--mode ci` PASS、
  `--mode release` 仅 `source.dirty` FAIL。证据见
  `docs/architecture/C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`（shared/private
  单测 + 隔离真栈 291xx checks）。**无 Web FeatureDialog 接线、无 capability 翻转、
  无产品启用、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-09 C3 revolve v2 轴 additive（默认 off；工作树未 commit/push；CCB 未签字；
  未发布/未启用；无 Web UI）**：Feature RPC **1.90.0** 同列车扩大 scope，不二次 bump、
  不改握手；`RevolveParams` 增 optional `axisRefV2`（canonical `lbid_` sketchId+entityId
  稳定 line 轴引用），与 legacy `axis` **恰一**（都缺/都给稳定拒收；`axis` 变为可选只为
  可表达恰一形状，legacy 语义逐字不变）；只对 `paramsVersion=2` 草图行合法；`v2-fields.ts`
  增严格 `parseRevolveAxisRefV2`/`validateRevolveAxisFieldsV2`（own-data/unknown-key、
  canonical ID、恰一）。私有后端复用 C3 extrude 的单一 v2 profile resolver（strict
  design/output/extractor/plane）+ v2 line 轴（solved start→end、同一 plane 变换），
  `SKETCH_V2_FEATURE_CONSUME=off` 默认关；失败零写/零 body、无 legacy/数字 id 回退。
  `contract-freeze.json` Feature sourceHash `sha256:1532c2a4b5f8…`；
  `rpc-validator-freeze.json` v2-fields `sha256:b0abdfaefcc4…`；modeling freeze 未变
  （`sha256:31ee40ec4a84…`）；contract bundle `--mode ci` PASS、`--mode release` 仅
  `source.dirty` FAIL。shared **61 files/2141 tests PASS**（+6）；私有新 suite **14/14**、
  全量 **4608 pass +1 expected +24 skipped**（1 次既有 IPC 测试并发超时，单文件复跑 3/3）；
  隔离真栈 291xx **45 checks/0 fail**（全周 3141.5613 mm³≈1000π、π/2 785.3877 mm³≈250π、
  cold reopen 精确；off/under/legacy-axis 零写负例）。证据见
  `docs/architecture/C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`。**无 Web UI、
  无 loft/sweep/hole、无 capability 翻转、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-09 C3 v2 RegionRef 持久面域选择 additive（默认 off；工作树未 commit/push；
  CCB 未签字；未发布/未启用）**：Feature RPC **1.90.0** 同列车扩大 scope，不二次 bump、
  不改握手；`ExtrudeParams`/`RevolveParams`/`BooleanParams` 增 optional `regionRefs`
  （唯一 `RegionRefV2` DTO；每项全 pin `scope`/`sketchId`/`regionId`/`signature`/
  `sketchRevision`/`designHash`/`paramsVersion:2`）；`RegionRefV2` 增 additive optional
  canonical `designHash`；非空/上限 256/regionId 唯一/同一 sketch pins；与 legacy
  `regions`/`regionIndex` 互斥；仅 `paramsVersion=2` 草图行合法；`v2-fields.ts` 增
  `parseFeatureRegionRefsV2`/`validateExtrudeRegionRefsV2`/`validateRevolveRegionRefsV2`/
  `validateBooleanRegionRefsV2`。私有后端在同一严格 design head + 持久 1.0.5 output 上
  做 ID-first 选择（signature 一致性、stored order），`SKETCH_V2_FEATURE_CONSUME=off`
  默认关；失败零写/零 body、无 area/index/legacy 回退。Web `VITE_SKETCH_V2_OUTPUT_UI=
  enforce` 下 v2 区域默认全选、多选提交 `regionRefs`（scope 来自 output）、pin 变化清空
  选择并提示；v1/off 逐字不变。`contract-freeze.json` Feature sourceHash
  `sha256:1532c2a4b5f8…`；`rpc-validator-freeze.json` v2-fields `sha256:b0abdfaefcc4…`；
  modeling freeze 35 modules `sha256:31ee40ec4a84…`；contract bundle `--mode ci` PASS、
  `--mode release` 仅 `source.dirty` FAIL。shared **61 files/2152 tests PASS**；web
  **242 files/4303 tests PASS**；私有全量 **4617 pass +1 expected +24 skipped**；隔离真栈
  291xx **70 checks/0 fail**（默认全选 10π vs 单 RegionRef 5π、stale/未知 ID 零写、
  cold reopen + 原始特征冷依赖重建精确复现）。证据见
  `docs/architecture/C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`。**v2 revolve/edit
  Web 仍 fail-closed；无视觉/live、无 capability 翻转、无 commit/push/release；
  Gate/Stage 不变。**

- **2026-12-09 C3 hole positionRefsV2 additive（默认 off；工作树未 commit/push；CCB 未签字；
  未发布/未启用；Web 默认 off 接线已做（jsdom））**：Feature RPC **1.90.0** 同列车扩大 scope，
  不二次 bump、不改握手；`HoleParams` 增 optional `positionRefsV2`（`HolePositionRefV2`：
  显式 `kind:"point"|"vertex"`、canonical `sketchId`/`entityId`、vertex 行必填 canonical
  `vertexId`、可选 `role` 结构匹配）；与 legacy `pointIds`/`vertexRefs` **互斥**（legacy
  行携带 = 后端稳定拒收）；非空、上限 256、位置身份唯一、全部 ref 同一 sketchId；仅
  `paramsVersion=2` 草图行合法；孔样式/深度/端条件/表达式/merge/operation 语义逐字复用
  v1；`v2-fields.ts` 增严格 `parseHolePositionRefsV2`/`validateHolePositionRefsV2`。私有
  后端在同一严格 design head + 持久 1.0.5 output 上解析 point 实体/稳定顶点 solved
  位置（同一 plane 变换；缺/歧义/非有限/under/stale/off 稳定
  `sketch/output-unavailable` 或 `hole/position-invalid|unavailable`），
  `SKETCH_V2_FEATURE_CONSUME=off` 默认关；cold rebuild 预认证把 hole 输入纳入 output
  消费过滤（hole-only 草图走 output pins/validity + 严格平面预检，无 profile 需求）。
  `contract-freeze.json` Feature sourceHash
  `sha256:1532c2a4b5f8…`；`rpc-validator-freeze.json` v2-fields `sha256:b0abdfaefcc4…`；
  modeling freeze 35 modules `sha256:31ee40ec4a84…`；contract bundle `--mode ci` PASS、
  `--mode release` 仅 `source.dirty` FAIL。shared **61 files/2161 tests PASS**（+9）；
  Web HoleDialog 定向 **93/93 PASS**、web 全量 **242 files/4330 tests PASS**（2026-12-10
  Web 接线切片；jsdom）；私有
  定向 **128/128 PASS**；私有全量 **4625 pass +1 expected +24 skipped**（基线 4617，
  +8）；隔离真栈 291xx **45 checks/0 fail**（板 500 mm³、3 孔 throughAll
  452.8784513≈500−15π、updateParams d2.5 426.3725802≈500−23.4375π、cold reopen +
  冷依赖重建精确复现；off/under/unknown/stale/legacy-ref 零写负例）。证据见
  `docs/architecture/C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`、
  `C3-V2-HOLE-WEB-EVIDENCE-2026-12-10.md`（Web 默认 off 接线；jsdom，无真栈 UI）。
  **无 v2 revolve/edit 开启、无 capability 翻转、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-10 C3 loft/sweep v2 消费 additive（默认 off；工作树未 commit/push；CCB 未签字；
  未发布/未启用；无 Web UI）**：Feature RPC **1.90.0** 同列车扩大 scope，不二次 bump、
  不改握手；`LoftParams.sketchIds` 变为 optional 且与 `sectionRefs?: readonly
  RegionRefV2[]` **恰一**（≥2、≤256、无稀疏数组、`(sketchId, regionId)` 唯一、全部
  fully-pinned 同一 scope、允许同一草图多 region 作为有序截面；缺省 `sketchIds` 走
  legacy 每草图最大面域）；`SweepParams` 增 optional `profileRegionRefs`（恰 1 项全
  pin RegionRefV2，仅 v2 轮廓行）与 `pathRefV2?: SweepPathRefV2`
  （`{sketchId, entityId}` canonical line，仅 v2 路径行；legacy `pathSketchId` 不变）；
  严格 parser/validator 在 `v2-fields.ts`（`parseLoftSectionRefsV2`/
  `validateLoftSectionFieldsV2`/`validateSweepProfileRegionRefsV2`/
  `parseSweepPathRefV2`/`validateSweepPathRefFieldsV2`；新增
  `rpc-v2/loft-section-refs-legacy-overlap`）；不新增 RPC 方法、不新增 modeling schema；
  私有同一 materializer ID-first 解析，错误码 `loft/section-*`、`sweep/profile-*`、
  `sweep/path-*`，`SKETCH_V2_FEATURE_CONSUME=off` 默认关；cold rebuild 预认证按角色
  区分 profile/输出消费。freeze：contract `sha256:1532c2a4b5f8…`、rpc-validator
  `sha256:b0abdfaefcc4…`、modeling 未变 `sha256:31ee40ec4a84…`；bundle `--mode ci`
  PASS、`--mode release` 仅 `source.dirty` FAIL。shared **61 files/2173 tests PASS**；
  私有定向 **95/95 PASS**（含新增 consumption/revolve/registry）；私有全量 **4634
  pass +1 expected fail +24 skipped，0 failed**（基线 4625，+9）；隔离真栈 295xx/296xx
  **63 checks/0 fail**（sweep 499.99999999999994≈500 mm³、two-section loft
  583.3333333333334≈1750/3、改顶面 region 999.9999999999999≈1000、stale/未知 pin
  零写、cold reopen 精确）。证据 `C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`、
  Draft AIRR `AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`。**无 Web
  loft/sweep UI、无 v2 行编辑开启、无 capability 翻转、无 commit/push/release；
  Gate/Stage 不变。**

- **2026-12-10 C3 extrude upToVertex v2 additive（默认 off；工作树未 commit/push；
  CCB 未签字；未发布/未启用；无 Web 拾取）**：Feature RPC **1.90.0** 同列车扩大
  scope，不二次 bump、不改握手；`ExtrudeParams.endVertexRefV2?: ExtrudeVertexRefV2`
  （`kind:"point"|"vertex"`、canonical `sketchId`/`entityId`、vertex 行必填 canonical
  `vertexId`、可选 `role`；point 行禁止 `vertexId`/`role`）；仅
  `endBound:"upToVertex"` 合法；与 legacy `endVertexRef` 键级互斥；仅 v2 目标草图行；
  严格 `parseExtrudeEndVertexRefV2`/`validateExtrudeEndVertexRefFieldsV2`；新码
  `rpc-v2/extrude-end-vertex-pin-incomplete`、`rpc-v2/extrude-end-vertex-legacy-overlap`；
  不新增 RPC 方法、不新增 modeling schema。私有同一 hole 身份解析（class/ownership/
  role/duplicate/non-finite fail-closed）+ 严格 `resolvedFrame` 投影求深度，专用
  `extrude/end-vertex-unavailable|invalid` 零写，gate `SKETCH_V2_FEATURE_CONSUME=off`；
  cold rebuild 按 output-only 角色过滤目标草图。freeze：contract
  `sha256:1532c2a4b5f8…`、rpc-validator `sha256:b0abdfaefcc4…`、modeling 未变
  `sha256:31ee40ec4a84…`；bundle `--mode ci` PASS、`--mode release` 仅 `source.dirty`
  FAIL。shared **62 files/2202 tests PASS**；私有定向 **83/83 PASS**（consumption +
  sketchV2 RPC）、全量 **4639 pass +1 expected +24 skipped，0 failed**；隔离真栈
  297xx **65 checks/0 fail**（10×10 轮廓到 z=5 → 499.99999999999994≈500、
  updateParams 重定向到 z=8 point → 800.0000000000001、负例零写、cold reopen 精确）。
  证据 `C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`、Draft AIRR
  `AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`。**无 Web 目标拾取、
  无 v2 行编辑开启、无 capability 翻转、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-10 v2 删除生命周期 `deleteSketchV2` additive（默认 off；工作树未 commit/push；
  CCB 未签字；未发布/未启用；无 Web 接线）**：Feature RPC **1.90.0** 同列车新增单一
  方法 `deleteSketchV2`（不二次 bump、不改握手）。请求严格：canonical `sketchId`、
  可选 `sketchElementId` 一致性、必填 `baseRevision`/`baseDesignHash`/
  `idempotencyKey`、可选 `workspaceId`/`workspaceKind=partStudio`；unknown key/
  accessor/非 plain/非法 ID/长度拒收。gate `SKETCH_V2_DELETE=off|on`（仅精确 `on`
  启用）；私有单 `EditTxn`：引用守卫（结构化扫描 feature params 的 `regionRefs`/
  `positionRefsV2`/`endVertexRefV2`/`axisRefV2`/`pathRefV2`/`sectionRefs`/
  `profileRegionRefs` + legacy sketch 引用/投影，`sketch/referenced-by-feature` +
  referrers 零写）→ 清 drive 边 → 删 solved cache → 身份 owned-closure tombstone →
  `deleteElement`（design/solve-receipt/output aspects 级联）→ CommandJournal 事件 →
  一次 save；失败零写、一次删除=一次 undo；journal-only 幂等（D-5）。legacy
  `deleteSketch` gate-on 对 v2 行稳定拒收 `sketch/delete-v2-required`，gate-off 逐字
  不变。freeze：contract `sha256:1532c2a4b5f8…`、rpc-validator
  `sha256:b0abdfaefcc4…`、modeling 未变 `sha256:31ee40ec4a84…`；bundle `--mode ci`
  PASS、`--mode release` 仅 `source.dirty` FAIL。shared **63 files/2213 tests PASS**；
  私有定向 **30/30 PASS**；私有全量 **4709 pass +1 expected fail +24 skipped，0 failed**；
  隔离真栈 291xx **82 checks/0 fail**（off 零写、create→delete 零残留、幂等 replay、
  undo 恢复、cold reopen、extrude regionRefs 引用负例、legacy gate 拒收）。证据
  `V2-SKETCH-DELETE-IMPLEMENTATION-EVIDENCE-2026-12-10.md`。**无 Web 删除接线、
  无 capability 翻转、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-10 design unavailable 信封 additive 扩展（默认 off；工作树未 commit/push；
  CCB 未签字；未发布/未启用）**：Feature RPC **1.90.0** 同列车，
  `SketchDesignReadUnavailable` 由必填 `sketchId` 改为 **`sketchId?` + 新
  `sketchElementId?` 恰一**（canonical 仍严格 `^lbid_`；元素 id 走 BIS 形状
  `^0x[0-9a-f]{1,16}$`；双给/都缺/非法 → `rpc-v2/invalid-id`）；新增
  `isSketchElementIdRef`/`makeSketchDesignReadUnavailable`；私有 unavailable 分支
  删除 `as SketchId` 强转，已知 canonical 写 canonical、否则回显元素 id，且
  unavailable 自校验；Web 消费点适配，W-16 对 legacy 行（元素 id + `sketch/not-v2`）
  分类为 legacy（修复误判 invalid），已删除 v2 canonical 仍 fail-closed。freeze：
  contract `sha256:1532c2a4b5f8…`、rpc-validator `sha256:b0abdfaefcc4…`、modeling
  未变 `sha256:31ee40ec4a84…`；bundle `--mode ci` PASS。shared **63 files/2218
  tests PASS**；私有定向 **49/49 PASS**；Web 定向 **196 PASS**、全量 **244 files/
  4446 tests PASS**。证据 `V2-SKETCH-DESIGN-UNAVAILABLE-ENVELOPE-FIX-EVIDENCE-2026-12-10.md`。
  无真栈 e2e、无 capability 翻转、无 commit/push/release；Gate/Stage 不变。

- **2026-12-10 v2 尺寸表达式 Phase A（默认 off；工作树未 commit/push；CCB 未签字；
  未发布/未启用；无 Web 输入）**：Feature RPC **1.90.0** 同列车；shared
  `SketchDimensionConstraint.expression?: PersistedExpression`（`nominal` 仍为求值
  快照；expression 进 designHash；11 子族 `SKETCH_DIMENSION_EXPRESSION_SPECS`
  域门）；`updateConstraintDimension.expression` 三态（缺省保持/null 清除/对象设置；
  设置需 driving 且同 op nominal）；新纯 helper `sketch-dimension-expression.ts`
  复用 v1 表达式求值；私有 gate `SKETCH_V2_DIMENSION_EXPRESSION=off|shadow|enforce`
  权威求值（覆盖客户端 nominal；未知变量/循环/类型/单位/非有限/超限/漂移稳定零写；
  `expressionStale`/`expressionNominalRequiresClear`/`expressionClearRequiredForDriven`）；
  `updateVariables` Phase A 整体拒收可能漂移的 v2 表达式（不传播）。freeze：contract
  `sha256:1532c2a4b5f8…`、rpc-validator `sha256:b0abdfaefcc4…`、modeling
  `sha256:31ee40ec4a84…`（36 modules）；bundle `--mode ci` PASS。shared **64 files/
  2241 tests PASS**；私有定向 **394 PASS**（Phase A StandaloneDb 8 + real-worker 1 +
  RPC/持久化/变量组）；真实 worker 证据 `#len=10` 驱动 10×10 矩形 → 1 Region/
  area≈100、IR nominal [10,10] 无 expression。证据
  `V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`。**无 Web 输入/
  driven/auto-driven/传播、无真栈 Hub/MS、无 capability 翻转、无 commit/push/release；
  Gate/Stage 不变。**

- **2026-12-10 relations shared 契约骨架 + Mirror 展开（默认 off；工作树未 commit/push；
  CCB 未签字；未发布/未启用；仅 shared）**：Feature RPC **1.90.0** 同列车；
  `SketchDefinitionV2.editRelations?` additive（本切片仅 mirror 实现；
  linearPattern/circularPattern 当时类型预留 fail-closed，随后由下方
  2026-12-10 pattern 扩展条目实现；slot 仍类型预留 fail-closed）；
  `SketchRelationInstanceRecordV1{index,instanceKey,state,seedEntityIds,entityIds,
  vertexIds,constraintIds}`（active/skipped/tombstoned；`relationId:index`）；
  `origin:"relation"` additive；账本不变量（canonical/唯一、无孤儿、非嵌套 seed、
  Mirror 轴为同草图 line 且不在 seed 集）；`expandSketchRelationPlan` 确定性反射
  point/line/circle/arc（arc unwrapped 角度）、仅 seed 内部约束复制、失败零计划；
  RPC additive `createRelation/updateRelation/deleteRelation/skipRelationInstance`
  + `idMap.kind:"relation"`（严格 parser；不新增 RPC 方法）。freeze：contract
  `sha256:1532c2a4b5f8…`、rpc-validator `sha256:b0abdfaefcc4…`、modeling
  `sha256:31ee40ec4a84…`（37 modules）；bundle `--mode ci` PASS。shared **70 files/
  2407 tests PASS**（+37）。证据 `R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`。
  **无私有 materializer/持久化/solver-IR 过滤/Region、无 Web 工具、无 RPC handler、
  无 capability 翻转、无 commit/push/release；Gate/Stage 不变。**

- **2026-12-10 relations pattern shared 扩展（默认 off；仅 shared；未 commit/push；
  CCB 未签）**：`linearPattern`（direction line/angle、distance/count 2..100、
  可选 second、centered 暂拒绝）/`circularPattern`（center point/angle/count/
  equalSpacing/reverse）schema + 实例账本（index 从 1、gridTotal、
  缺槽/越界/count 缩小语义）+ `expandSketchRelationPlan` 多实例平移/旋转
  （顶点共享/约束复制/active 过滤）+ RPC create/update parser；slot 仍
  fail-closed；interfaceVersion 1.90.0；freeze modeling `sha256:31ee40ec4a84…`、
  rpc-validator `sha256:b0abdfaefcc4…`、contract 未变 `sha256:1532c2a4b5f8…`；
  bundle `--mode ci` PASS。shared **70 files/2428 tests PASS**（+21）。证据
  `R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`。**无私有/Web/真栈、
  无 capability 翻转、无 release；Gate/Stage 不变。**

- **2026-12-11 AF-2 W1 1.91.0（`getHistoryTree` additive、只读、default off；
  工作树未 commit/push；**CCB/ARB 2026-12-11 签署为 Approved（solo-project
  exception X-35）**；未发布/未启用/未 Shipped）**：
  `LubanFeatureRpcInterface` 从 1.90.0 工作树 bump 为 **1.91.0**（AF-2 W1 Owner
  方向已于 2026-12-11 记录；本条目是契约登记，CCB/ARB 签署不改变实现/证据
  状态，**不构成 G2 契约冻结、不是实现完成/证据、不是产品启用**）。唯一新增方法为
  additive 只读 `getHistoryTree(iModelKey, partStudioId?)`，返回共享
  `modeling/history-tree-read.ts` 的 `HistoryTreeReadResultV1`：canonical
  `rows`（S2-01 feature/sketch/plane/variable）+ 显式 `deferredRows`（五类
  deferred canonical 行保留完整 `HistoryRow`，不静默丢弃）+ `legacyRows`
  （legacy 只读投影，不升格 canonical）+ 只读 `base`
  （`map-history-preview-base/1`，与命令 base 同形同版本，不是写权限/租约/命令
  token，也不是 rebuild 触发器）+ display-only `order`/`display` + 非致命
  `diagnostics` + 诚实 `source` 分类。shared 公共读面只显式导出结果形状、
  最小传递类型闭包（`HistoryTreeRowV1`/`HistoryPortV1`/`LegacyHistoryRowV1`/
  `HistoryPortRole`/`HistoryPortCardinalityV1`/`HistoryPortFeatureIdKind` 等）、
  纯 builder `buildHistoryTreeReadResultV1` 与结果式 validator
  `validateHistoryTreeReadResultV1`；**不 `export *`、不导出内部 parser/legacy
  投影实现**；`feature-port-read.ts`/`feature-op-command.ts` 继续保持
  internal。**旧 `getFeatureTree` 返回形状/字段/语义逐字不变**。读路径零
  rebuild/几何求值/ID 分配/params/BIS/journal/cache/undo/push/ACL 写。
  default off：backend 尚未注册 handler；未启用/无 canonical base 时必须返回
  显式不可用（稳定码 `history/read-disabled`；CCB/ARB 2026-12-11 签署三码词表，见 CCB-20261211-001 决策记录），不得返回
  空树、假 canonical rows 或伪造 base。未接 backend/web、无真栈、未发布、
  未 commit/push；1.90 backend 不能服务 1.91 web，1.91 backend 可服务 1.90 web
  （R2 应用层精确门仍未实现）。冻结面：`contract-freeze.json` Feature
  **1.91.0** + 新 sourceHash；modeling freeze 增 `history-tree-read.ts`（及按
  图收录的传递 `history-schema.ts`/`history-ports.ts`）；`rpc-validator-freeze.json`
  未变（`v2-fields.ts` 无改动）；contract bundle 由生成器重算（工作树 dirty，
  非发布证据）。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；
  v1 仍是产品默认写路径。** AF-2 后续 backend/web 波次须另行授权与取证。
  2026-12-11 工作树后续（CCB/ARB 已签；未 Shipped/未启用）：私有 backend
  default-off 外壳与 web default-off hook 已存在；CCB 条目
  [`CCB-20261211-001`](./CONTRACT-CHANGE-BOARD.md)；Owner 2026-12-11 批准
  六项方向与 W4 诊断/真栈范围
  （`AF-2-W4-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-W4-OWNER-DECISION-2026-12-11.md`）），
  **CCB/ARB 2026-12-11 签署为 Approved（单人项目例外，EXCEPTIONS X-35）**；
  W3 隔离真栈 PASS（40 checks；disabled/零写/
  授权/旧方法兼容；typed rows 未证明）；W4 隔离真栈 e2e PASS
  （off/shadow/on；disabled/unavailable、零写、产品树单源；typed rows 未
  证明）；证据见
  `AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`）。

- **2026-12-11 AF-2 1.92.0（sketch owner/ports/input additive；default off；
  工作树未 commit/push；CCB-20261211-003 signed 2026-12-11（X-37）；未发布/未启用/
  未迁移/未回填）**：`LubanFeatureRpcInterface` 从工作树 1.91.0 bump 为
  **1.92.0**；`getHistoryTree` 返回类型扩宽为
  `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`；新增 shared
  模块 `history-sketch-owner-v192.ts` 显式导出 V192 行/owner（`SketchId`）、
  `SketchOutputRefV1`、`HistoryPortV192`（owner kind `'sketchId'`、kind
  region/curve/wire/point、无 `main`）、sketch input 边、独立
  `SketchOutputRevision`、`history/sketch-*` 错误码（待 CCB）、
  `history-tree-read/2` 与严格 parser/validator；**不修改** 1.91
  `HistoryRow`/`HistoryPortV1`/`HistoryTreeReadResultV1`。冻结面：
  contract freeze **1.92.0** `sha256:e12ab768dd65…`；modeling freeze
  **41 modules** `sha256:43a0aa53f8ca…`；rpc-validator/v1 freeze 不变；
  bundle 1.92.0 `source.dirty=true`（release 拒绝）。证据：shared 全量
  75/2625、1.91 数据/V1 结果逐字兼容、五 checker exit 0；私有 backend
  1.92 映射与 web union 适配进行中，未跑 1.92 真栈。1.92 web 必须配
  1.92 backend；未重建 live 栈前不得用新 web 对旧 1.91 backend；无回填/
  迁移、无产品启用。CCB 条目
  [`CCB-20261211-003`](./CONTRACT-CHANGE-BOARD.md)；证据
  `AF-2-SKETCH-OWNER-1.92-EXPORT-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-SKETCH-OWNER-1.92-EXPORT-EVIDENCE-2026-12-11.md`）。
  Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

- **2026-12-13 S4F-06 1.93.0（`outputState` additive；default off；工作树
  未 commit/push；CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal excluded）；
  仅 shared，未接 backend/web、未发布/未启用）**：`LubanFeatureRpcInterface` 从 1.92.0
  bump 为 **1.93.0**（Owner 2026-12-13 授权实现；2026-12-14 CCB/ARB signed）。
  `SketchEditSuccessV2`/`CreateSketchV2SuccessV1` 增 optional `outputState`：
  严格三分支判别联合 `SketchOutputStateV1`——
  `produced`（正整数 `outputRevision` + 布尔 `outputEligible`）/
  `failed`（稳定 `reason`，不得为 `output-disabled`）/
  `disabled`（`reason` 仅 `output-disabled`）；稳定词表
  `SketchOutputStateReason`。失败分支 DTO 不含该字段；字段缺省=旧载荷
  逐字兼容。`v2-fields.ts` 增严格 `parseSketchOutputStateV1`/
  `validateSketchOutputStateV1` 与 `SKETCH_OUTPUT_STATE_REASONS`，接入
  `parseSketchEditResultV2`/`parseCreateSketchV2ResultV1`（未知 state/
  reason/key、produced 带 reason、failed/disabled 带 revision/eligible
  一律拒收）。**不新增 RPC 方法**；legacy 方法/载荷逐字不变。冻结面：
  contract freeze **1.93.0** `sha256:3ed52336d692…`；rpc-validator
  `sha256:54400b9b9321…`；modeling 41 modules / v1 freeze 未变；bundle
  `--mode ci` 预期 FAIL（bundle 仍 1.92.0），须在本分支 commit 后从 clean
  tree 重生成 `docs/contracts/contract-bundle.json` 与
  `docs/api-specs/luban-rpc.json` 并随 PR 提交。证据：shared build PASS、
  shared 全量 **74 files/2604 tests PASS**、定向 outputState 负例 PASS；
  feature manifest `--update`/`--check` PASS（1.93.0，
  `sha256:65caf59a9073…`）、capability ledger `build`/`verify` PASS
  （`sourceHash 2944ce83bb32…`）、`verify-feature-platform-consistency`
  PASS；真实 backend/web 消费与真栈 e2e **未执行**。1.92 backend 不能服务 1.93
  web；1.93 backend 可服务 1.92 web（旧载荷缺省字段兼容；R2 应用层门仍未
  实现）。CCB 条目 [`CCB-20261213-001`](./CONTRACT-CHANGE-BOARD.md)。
  Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

- **2026-12-13 S4c-1 1.94.0（`updateEntity.entityClass` additive；default off；工作树
  未 commit/push；CCB-20261213-002 signed 2026-12-14（X-43；QA/Legal excluded）；
  仅 shared，未接 backend/web、未发布/未启用）**：`LubanFeatureRpcInterface` 从 1.93.0
  bump 为 **1.94.0**（Owner 2026-12-13 授权实现；2026-12-14 CCB/ARB signed）。
  既有 `updateEntity` op 增 optional `entityClass`（类型
  `SketchEditableEntityClass` = `normal`|`construction`，编译期排除
  annotation/reference；缺省=class 不变）；运行时只允许 `normal`/`construction`
  显式互切（与类型允许集一致），
  `reference`/`annotation`/未知值一律 fail-closed（annotation 属 text/image
  域，S4e；reference 不是持久 class）；`geometry` 仍必填；**不新增 op/RPC
  方法、不产生 idMap**；legacy 方法/旧 op 载荷逐字兼容。`v2-fields.ts` 的
  `SKETCH_EDIT_OP_KEYS.updateEntity` 增 `entityClass` key，并在 updateEntity
  分支以与 createEntity 相同稳定码 `rpc-v2/invalid-sketch-edit-op` 严格解析
  （缺省不合成默认值；失败请求零 sanitized value；失败结果信封仍无
  revision/idMap）。配对 backend 消费受建议 gate `SKETCH_V2_ENTITY_CLASS=off`
  门控（名称/值待 CCB）。冻结面：contract freeze **1.94.0**
  `sha256:889bbd2b67a0…`；rpc-validator `sha256:c65175e67803…`；modeling
  41 modules / v1 freeze 未变；bundle `--mode ci` 预期 FAIL（bundle 仍
  1.93.0），须在本分支 commit 后从 clean tree 重生成
  `docs/contracts/contract-bundle.json` 与 `docs/api-specs/luban-rpc.json`
  并随 PR 提交。证据：shared build PASS、shared 全量 **74 files/2608 tests
  PASS**、定向 6 个 RPC 测试文件 **302 tests PASS**；feature manifest
  `--update`/`--check` PASS（1.94.0，`sha256:9146be127a47…`）、capability
  ledger `build`/`verify` PASS（136 rows，`sourceHash 71638378e259…`）、
  `verify-feature-platform-consistency` PASS；真实 backend/web 消费与真栈
  e2e **未执行**。1.93 backend 不能服务 1.94 web；1.94 backend 可服务 1.93
  web（旧载荷缺省字段兼容；R2 应用层门仍未实现）。CCB 条目
  [`CCB-20261213-002`](./CONTRACT-CHANGE-BOARD.md)、AIRR
  [`AIRR-S4C-1-ENTITYCLASS-2026-12-13.md`](./AIRR-S4C-1-ENTITYCLASS-2026-12-13.md)。
  Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

- **2026-12-14 R1-1a 1.95.0（identity/refs 单一规范命名；wire 值不变；已 push
  公开 `main` 并发布公开预览候选 `backend-20261214-r1a`（Pre-release；
  CCB/ARB signed 2026-12-14（X-43；QA/Legal excluded）；私有配对与真栈
  smoke 已完成（类别级/脱敏）；非生产/未启用）**：
  `LubanFeatureRpcInterface` 从 1.94.0 bump 为 **1.95.0**（Owner 2026-12-14 批准
  D-R1A-1..11 并授权实现）。变更面：`identity-v2.ts`→canonical `identity.ts`
  （去 V2 名）、v1 拆 `unpinned-identity.ts`（`Unpinned*`）/`legacy-identity.ts`
  （`Legacy*`）、query 源声明 `QueryRefScope`/`QueryPersistentRef`/
  `QueryPersistentRefKind`/`parseQueryPersistentRef`/`parseQueryRefScope`、RPC
  `SketchRef`→`SketchSubEntityRef`、identity 角色 `SketchVertexRefRole` 与
  sketch-ir `SketchVertexRole` 顶层显式导出（RT-16）、canonical JSON/SHA-256
  中性原语。**wire 冻结**：`refVersion:2`、`paramsVersion`、`designHash`、kind/
  error code 字符串、JSON 属性名逐字不变；`PersistentRefError.name` 与
  `SketchRef` 类型名为非 wire 变化。冻结面：contract freeze 1.95.0
  `sha256:32e8c296cb8c…`；rpc-validator `sha256:4c9842684679…`；modeling
  **43 modules** `sha256:427a321887f4…`（复核修复后导入序刷新，导出面未变）；v1 freeze
  不变；bundle 从 clean main（`cd96b93f`）重生成（source 见 `contract-bundle.json`）；
  naming baseline
  **27,293→26,707 tokens**（V2 −584、V1 −2）。证据：shared build + **75 files/
  2611 tests PASS**；viewer build + **20 files/220 tests PASS**；web build +
  **277 files/5087 tests PASS**；web/e2e tsc PASS；capability ledger 136 rows
  `build`/`verify` PASS；feature manifest `--update`/`--check` PASS；lint 4 个
  新增错误已修、8 个 main 既有错误登记（无新增）；**X-41 旧文档只读行为已在真实
  1.95 栈验证**（v1 横幅/legacy 解码/零写帧/零 changeset；一次性临时 fixture，
  检查入 `.bim` fixture 缺口登记 R1-3）。**私有 backend 配对（类别级）**：配对分支构建 0 错误；定向
  **502/502**；全量 **7152/7183**（5 个既有 native/kernel 失败，与本改名无关）；
  未 push、未写私有路径/SHA。**真栈 smoke（2026-12-14）**：source-mode MS
  `/rpc/metadata` **1.95.0**；web 重建（构建内 1.95.0）并重建容器；`verify-stack`
  **17/18**（唯一 WARN：Hub 镜像陈旧）；`n3b-zero-write` **2 passed/30.4s**，
  真实打开文档 + `getFeatureTree`，基线后零写帧。D-R1A-7 gate 已满足；Owner
  授权合并并已 push 公开 `main`；已发布公开预览候选 `backend-20261214-r1a`
  （Pre-release；CCB/ARB signed 2026-12-14，X-43；QA/Legal excluded）；仍非工业
  冻结/生产发布。AIRR
  [`AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md`](./AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md)；
  CCB 条目 CCB-20261214-001。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无工业 release（仅 Pre-release 候选）；能力账本 full=0。**

**未决（Owner）**：`@luban-cad/shared` `package.json` 当前为 **1.0.0**，Feature RPC
`interfaceVersion` 工作树为 **1.95.0**（R1-1a identity/refs；1.94.0 为 S4c-1 entityClass，
1.93.0 为上一未签列车，
见 CCB-20261213-001；1.92.0 为已签列车，
CCB/ARB 2026-12-11 签署，见 CCB-20261211-003 决策记录）。本矩阵表中的
“1.88.0/1.89.0/1.90.0/1.91.0”指 interfaceVersion，不是包 semver。两者是否对齐、包 semver
采用何种 bump 规则属版本语义决策；bundle 只同时记录两者，不强制相等，也不擅自改
`package.json`。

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
- **原生/求解器**：接口变更必须 ctest/addon/下游回归；玄机几何内核/玄机约束求解器替换必须有双后端一致性证据。
- **安全/许可**：GPL/研究代码不得进入产品路径；ACIS 授权范围外能力不得接线；SBOM/许可证清单同 PR。

---

## 6. 相关文档

- 开发规则 v1.0（2026-11-04 生效）：`docs/DEVELOPMENT-RULES.md`
- 本轮债务清理 AIRR：`docs/superpowers/specs/2026-11-04-debt-cleanup-x01-x03-airr.md`
- ADR-0002（旧编辑通道退役 + 选择权威）：`docs/adr/0002-retire-legacy-edit-channel-and-unify-selection.md`
- 架构基线：`docs/architecture/TECHNICAL-ARCHITECTURE-2026-12-12.md`；冻结入口 `docs/architecture/ADR-FREEZE-PACK-2026-12-12.md`
- 上游/iTwin fork 规则：`docs/UPSTREAM_SYNC.md`、`docs/ITWINJS_CORE_MODIFICATIONS.md`
- 发布门：`docs/RELEASE-CHECKLIST.md`、`docs/PORTS.md`
- 私有逐文件证据：私有 backend 仓（仓外；路径不写入公开仓）

---

*本文是公开契约层；原生/后端源码级证据留在私有仓。*
