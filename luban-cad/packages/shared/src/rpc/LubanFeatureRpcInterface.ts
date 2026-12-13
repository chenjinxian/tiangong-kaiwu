/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 鲁班CAD 特征系统 RPC 接口（M1 roadmap T5.8；M3-a 升 v1.1：fillet + suppress/reorder/preview/表单模型；
 * M3-b 升 v1.2：insertSketch/updateSketch op + getSketch/listSketches 读面；
 * RW2-T3 升 v1.3：deleteSketch op（守卫：被任一特征引用即拒收）；
 * RW2-T6 升 v1.4：chamfer 特征类型（ChamferMode 0..4 + 双值倒角参数）；
 * RW2-T7 升 v1.5：shell 特征类型（HollowFaces 抽壳：defaultDistance + 面拓扑 id 集 + distances）
 * + resolveFaceRef 面寻址 RPC（拾取面缓存子实体 id → 持久拓扑 id））。
 * M6-a 升 v1.6：arc 实体 + regions 面域下发 + regionIndex + insertSketch plane。
 * M6-b 升 v1.7：SketchDto +plane（getSketch 回传落库平面——M6-a T7 挂账清偿；
 * 树草图行 params 内 plane 随 JSON 同步下发）。revolve/symmetric 等扩展与本次共用
 * v1.7 版本号（M6-b 计划 T2/T3 分批落字段）。
 * M6-b T2 落 revolve：LubanFeatureType +RevolveParams（草图面域绕草图内轴线旋转）。
 * M6-b T3 落 symmetric：ExtrudeParams +symmetric（对称拉伸，depth 为总深）。
 * M6-c 升 v1.8：ExtrudeParams +regions（多面域选择——Onshape「要拉伸的面和草图面域」多选语义，
 * Tutorial 2 E3 双面域组合拉伸的体积缺口主因修复）；regionIndex 降级 deprecated（单面域简写，
 * 兼容保留一版，服务端 zod 与 regions 互斥拒收）。
 * M6-d 升 v1.9：FilletEdgeRef 纯换为边自身持久 id 单引用 `{edge}`（面对对退役）——M6-d T1 起
 * 内核边创建即赋号（AcisFaceIdAttrib 同款机制，布尔分裂子边继承），op31 对边回自身 id、op36
 * edgesFromOwnId 按 id 直寻（分裂片集合多持）；resolveEdgeRef 产 `{edge}`，求值端
 * edgesFromOwnId 直寻 blend（裂片随形全倒角）。旧面对引用 `{faceA,faceB}` 不兼容：服务端 zod
 * 显式拒收（诚实文案），旧库 fillet/chamfer 特征重算走 status=1 诚实级联（dev 阶段先例同口径）。
 * M7 升 v1.10：布尔草图驱动——BooleanParams（sketchId + regionIndex/regions + distance +
 * operation）单列接口（不塞进 ExtrudeParams：布尔是「以草画面域为工具体、与上游布尔」的独立
 * 语义，掺进拉伸参数会把两条形态的互斥裁决挤进同一接口）。内联 profile 布尔旧路径（M1 起，
 * 语料 REMOVE 映射依赖）逐字保留：BooleanParams 以 sketchId 在场为判别，服务端 zod 与
 * 内联 profile 互斥拒收（同给即拒）。特征类型名不变（booleanAdd/booleanSubtract），
 * operation 与类型名互为真源（booleanAdd⇔unite、booleanSubtract⇔subtract，服务端 zod 一致性拒收）。
 * B2 升 v1.11：loft 放样——LoftParams（两张截面草图 sketchIds 二元组 + 可选 sections +
 * bodyType:'SOLID'）。首版只做**两个平行草图截面**（无 guides/端条件；sections 为保留键，
 * 求值不消费）；求值走 BRepGeometryOperation.Loft=9 的 entryArray（两截面外环 Loop），
 * 单 body 写回。特征类型名 `loft`。
 * B3 升 v1.12：sweep 扫掠——SweepParams（轮廓草图 profileSketchId + 路径草图 pathSketchId +
 * bodyType:'SOLID'）。首版只做**单闭合轮廓沿单条直线路径**（无 twist/scale/lock/guides；
 * 路径草图须恰为一条直线且长度非零，op 边界 txn 之前诚实拒收）；求值走
 * BRepGeometryOperation.Sweep=8 的 entryArray（[剖面外环 Loop, 路径 LineSegment3d]），
 * 单 body 写回。特征类型名 `sweep`。
 * B4 升 v1.13：mirror 平面镜像——MirrorParams（世界平面 XY/YZ/XZ + keepOriginal:true）。
 * 首版仅世界平面（过原点，无任意面/基准面引用）；整条上游体按平面反射后与上游 Unite
 *（保留原体），单 body / 多 lump 写回。特征类型名 `mirror`。
 * B5 升 v1.14：pattern PART/body 级阵列——PatternParams（kind/count/spacing?/angle?/axis）。
 * 首版只做 **PART/body pattern**（FEATURE pattern / 任意轴引用 / 曲线阵列明确不支持）：
 * 整个上游体复制 count 份（**含原件**）并 Union 成单一 body；linear 沿世界 X/Y/Z 位移
 * k*spacing，circular 绕世界 Z 过原点转 k*step（整周 360：step=angle/count 无重叠；
 * 部分角：step=angle/(count-1)，首末实例夹住总角）。特征类型名 `pattern`。
 * B6 M-A3.1 升 v1.15：NEW-body 契约就绪（body 生命周期 + 显式目标 + body 读面）——
 *  - `ExtrudeParams.newBody?`（仅 extrude 消费：true=新建独立 body，不与上游 Unite；
 *    缺省 false=既有 ADD 语义逐字不变）；
 *  - `BodyRef`/`BodyInfo`：body 身份/读面形状（bodyKey=body 元素 id；active/sourceFeatureId/
 *    authored/name 为生命周期读面）；
 *  - `LubanFeatureRpcInterface.getBodies`（只读；authored body，含 consumed 的 active=false）；
 *  - `FeatureOp.insertFeature.targetBodyId?`（N>1 模型 regular insert 的显式目标 body；
 *    `newBody:true` 时它是**锚定链** body，不是新建体；缺省保持 N≤1 legacy 路径）；
 *  - `FeatureOp.deleteFeature.targetBodyId?`（B6 M-A3.2a 增：N>1 模型删除特征显式目标 body，
 *    与 insertFeature 同锚；缺省保持 N≤1 legacy 路径。服务端 planDelete 自 M-A3.1 R1 起
 *    已按真实 FeatureDrives 目标推导并接受本字段——共享面补齐后类型可达，版本不二次升）。
 *  - M-A3.2a 起 web 消费上述新字段：getBodies 零件树/目标实体选择、insertFeature.newBody、
 *    insert + delete 的 targetBodyId（删除入口宿主接线仍归 M3.2b）。
 * B6 M-A4.1 升 v1.16：body boolean 契约就绪（backend/contract only，UI/ribbon 归 M4.2）——
 *  - `LubanFeatureType` + `booleanBodies`；`BooleanBodiesParams`
 *    （`targets`/`tools` BodyRef 数组 + `operation: "unite"|"subtract"|"intersect"` + `keepTools`）；
 *  - v1 收窄（服务端 zod/op 边界诚实拒收，契约类型面保留全形）：`targets` 恰 1、`tools` ≥1、
 *    两集互斥、无重复；unite/subtract/intersect 三操作均由内核执行
 *    （intersect 于 2026-11-07 解锁；UI 相交页签仍按产品节奏启用）；
 *  - 求值语义（服务端）：target ∪/− tools 写回 target（单 BRep）；成功且 `keepTools=false` 时
 *    tools 软删除（active=false，元素/几何保留，可撤销）；失败不消费、target 保留最后几何。
 *  - 无新 RPC 方法（沿用 insertFeature/updateParams/deleteFeature/getBodies；bodyKey 即
 *    `getBodies[].bodyKey`）。**注意**：booleanBodies 的 params 是结构语义键——`updateParams`
 *    不改变 targets/tools/operation（服务端诚实拒收；换 body 请删除特征后重建）。
 * B-model P1 spike 升 v1.17：可选 Part Studio scope——`getFeatureTree`/`applyFeatureOp`/
 * `previewFeatureOp`/`getSketch`/`listSketches`/`getBodies` 末尾增可选 `partStudioId`。
 * 缺省（legacy 路由/旧调用）= 原单工作室行为逐字不变；在场时服务端按该 studio 的
 * def/phys model 分区解析（B-model ADR-0001）。**旧客户端兼容**：参数可选，省略即旧调用；
 * legacy 客户端在含 scoped 分区的库上写 op 会被服务端诚实拒收（防止跨 studio 重排/串链），
 * 错误文案指引携带 partStudioId 重试。
 * B-model P2.2 升 v1.18：Part Studio 注册表——`PartStudioInfo` +
 * `listPartStudios`/`createPartStudio`/`renamePartStudio`/`deletePartStudio`（P2.3/P2.4 消费）。
 * `listPartStudios` 是纯读（不初始化、不建分区、空文档=[]；P1 spike 的无元数据 scoped 标签
 * 以 name=id 列出）；`createPartStudio` 是唯一创建者（空/scoped 文档可建，legacy/mixed/unknown
 * 诚实拒收）；`renamePartStudio` 只改元数据；`deletePartStudio` 拒绝删除最后一个**完整** scope。
 * **写方法 sessionId 必填**（1.18 尚未发布，不保留旧两/三参调用面）：注册表 create/rename/delete
 * 与 applyFeatureOp 同受写租约约束——调用方须先 acquireWriteLease，服务端 assertHeld 通过才写。
 * **删除持久性（P2.2 修复轮 Critical）**：delete 在同一事务写持久 tombstone；该 scope 的惰性
 * 初始化与后续读/写一律拒收，绝不复活已删 scope（`listPartStudios` 也不列 tombstone）。
 * 上面的六个可选 scope 方法逐字不变——注册表不改变旧调用面。
 * v1.19（Tutorial 2 过程级复刻）：草图结构化子实体引用 + 精确样条 + 新约束种类 + 特征 operation
 * 语义 + 质量属性只读面——
 *  - `SketchRef`：数字（显式实体 id，旧形态逐字有效）或结构化子实体引用
 *    `{entity, part:"start"|"end"|"point"|"handle", index?}` / `{origin:true}`。Onshape 的线端点、
 *    圆心、样条拟合点/控制点都是**隐式子元素**，不会膨胀可见实体计数（Tutorial 2 字面 18 实体）；
 *    服务端求解前归一化为内部点实体，写回后仍落 18 实体形态。
 *  - `SketchEntityDto` 增 `spline`（精确三次贝塞尔 controlPoints + fitPoints），line/arc/circle
 *    的端点/圆心可为内联 `{x,y}`。
 *  - `SketchConstraintDto` 增 `length`/`midpoint`/`tangent`/`offset`/`fixed`；distance 支持
 *    point+point / point+line / line+line（后者按初值侧取有符号垂距）。
 *  - `ExtrudeParams`/`RevolveParams` 增 `operation: "new"|"add"|"remove"` + `mergeScope`
 *    （Onshape ADD/REMOVE 是同一特征的内部操作，不再拆独立 booleanAdd 特征行；
 *    `booleanAdd`/`booleanSubtract` 保留给显式布尔工具）。
 *  - `getMassProperties` 只读 RPC（body 体积/质心/表面积），Tutorial 2 几何金标验收用。
 * v1.25（ADR-0004 第二切片）：`SketchConstraintDto.kind` + `angle`（两线夹角，value 弧度）。
 * v1.24（ADR-0005 Phase 2）：`ExtrudeParams.secondDirection`（blind/throughAll）落地。
 * v1.26（ADR-0006 切片 A）：`HoleParams` 简单平底钻孔（位置=草图 point，轴线=草图法向）。
 * v1.29（ADR-0006 切片 B1）：`cPlane` 基准面特征（参考 Top/Front/Right + 偏移 + 反转法线）
 * + `SketchPlaneDto.sourceFeatureId`（草图平面来源）。cPlane 是引用几何特征：求值直通上游
 * 条目、不产生/修改 body 几何；草图平面三向量仍是派生快照，sourceFeatureId 只作来源展示与
 * 引用守卫（本切片不改参传播）。
 * v1.30（ADR-0005 Phase 3）：`RevolveParams.regions` 多面域旋转——与 `ExtrudeParams.regions`
 * 同锚（SketchDto.regions 面积降序下标数组；Onshape「实体/草图面域」多选语义）。逐域旋转体
 * Unite 为单一工具实体后再参与特征内 new/add/remove。`regionIndex` 降级为单面域简写
 * （deprecated，服务端 zod 与 regions 互斥拒收）。旧单面域载荷逐字兼容（缺省 [0]=最大面域）。
 * v1.31（ADR-0006 切片 B2a）：`CPlaneParams.origin` 平面点——世界参考法线 + 自定义世界原点；
 * 首版不支持任意面/边参考（B2b）；旧世界基准面/偏移载荷逐字兼容。
 * v1.32（ADR-0006 切片 A4）：`HoleParams.holeStyle` 增 `countersink`（倒角孔）——
 * `countersinkDiameterMm`（起始面侧锥口直径）+ `countersinkAngleDeg`（包含角，deg，0<angle<180）；
 * 主孔仍由 `diameterMm`/`endBound` 定义，锥台从起始面切到主孔柱面（深度按几何自动求得）。
 * 旧 simple/counterbore 载荷逐字兼容；counterbore/countersink 参数互斥且只在对应 holeStyle 生效。
 * v1.57（ADR-0004 草图约束补齐）：`SketchConstraintDto.kind + "mirror"`——镜像约束，
 * refs 恰 3 个：两个同型 line（整线镜像）或两个 point（端点点对镜像）+ 1 条 axis line
 * （镜像轴）；无 value。求解层按端点/线对展开为关于轴线的对称方程。
 * v1.58（ADR-0011 切片 4）：`FeatureMirrorParams.sourceFeatureIds` 多源特征镜像
 * （与 sourceFeatureId 恰一；逐源差集反射）。
 * v1.59（ADR-0007 切片 9）：`FeaturePatternParams.sourceFeatureIds` 多源特征阵列
 * （与 sourceFeatureId 恰一；逐源差集按同一实例变换）。
 * v1.62（ADR-0007 切片 13）：`PatternParams.secondDirection`——PART/body 线性阵列
 * 第二方向网格（世界轴枚举；总实例 count×secondDirection.count ≤1000；circular 不支持）。
 * v1.51（ADR-0005 Phase 4）：`ExtrudeParams.draftAngleDeg`/`draftPullDirection`——侧壁拔模
 * （中性面=草图平面；仅 sketchId+blind，与 symmetric/secondDirection/throughAll 互斥）。
 * v1.50（ADR-0006 切片 A5）：`HoleParams.tipAngleDeg` 接受 (0,180]——钻尖锥（Onshape
 * 默认 118°）在盲孔圆柱深度之后追加；缺省或 180=平底（旧库逐字兼容），throughAll 忽略钻尖。
 * v1.45（ADR-0010 切片 3）：`TransformParams.scaleAxes`——非均匀缩放（各轴因子，
 * 与 scale 互斥；先缩放→旋转→平移顺序不变）。
 * v1.44（ADR-0013 切片 3）：`CPlaneParams.threePoints`——THREE_POINT 基准面
 * （三点唯一平面；与其余模式互斥，前端派生平面快照）。
 * v1.43（ADR-0013 切片 2）：`CPlaneParams.point`——LINE_POINT 基准面（线与过线点
 * 定义平面；与 LINE_ANGLE 互斥，前端派生平面快照）。
 * v1.49（ADR-0007 切片 6）：`FeaturePatternParams.centered` 与 `PatternParams.centered`——
 * 居中线性阵列，count 仍为总实例数（含原件，centered 时须奇数），实例按
 * (k-(count-1)/2)·spacing 对称。body pattern 的 UI 输入沿用 Onshape「每侧含 seed」
 * 语义（显示 N，payload count=2N−1）。
 * v1.48（ADR-0011 切片 2c）：`MirrorParams.operation`——镜像体与上游体的布尔组合
 * unite（缺省）/subtract/intersect；「新建」独立体依赖多体输出（ADR-0015）不在此切片。
 * v1.47（ADR-0011 切片 3）：`LubanFeatureType + "featureMirror"` 与
 * `FeatureMirrorParams`——镜像单个上游特征的几何增量（任意世界平面；源 add/remove）。
 * v1.46（ADR-0014 切片 2）：`MoveFaceParams.distancesMm`——逐面不同距离（与
 * distanceMm 恰一；faces 顺序对应）。
 * v1.42（ADR-0014 切片 1）：`LubanFeatureType + "moveFace"` 与 `MoveFaceParams`——
 * 目标体持久面沿外法向偏移（内核 OffsetFaces；首版单一距离广播，UI/converter 未接）。
 * v1.41（ADR-0011 切片 2）：`MirrorParams.faceRef`——按目标体持久面所在平面镜像
 * （plane/planeLine/faceRef 恰一；面必须是上游平面面）。
 * v1.40（ADR-0013 切片 1）：`CPlaneParams.line/angleDeg`——LINE_ANGLE 基准面（线为轴，
 * 参考面法线绕线旋转；前端派生平面快照，同 B1/B2a）。
 * v1.39（ADR-0012 切片 1）：`LubanFeatureType + "splitPart"` 与 `SplitPartParams`——世界平面
 * 单侧切割（XY/YZ/XZ + offsetMm + keepSide；大盒半空间 Intersect）。双侧/面驱动/UI 未做。
 * v1.38（ADR-0010 切片 2）：`TransformParams.scale/scaleOrigin` 均匀缩放（固定点可配；
 * 先缩放→旋转→平移）；非均匀/剪切与 UI/converter 仍待。
 * v1.37（ADR-0011 切片 1）：`MirrorParams.planeLine` 任意世界平面（plane 改为可选；
 * plane/planeLine 恰一）；面/基准面引用与 UI/converter 留切片 2。
 * v1.36（ADR-0010 切片 1）：`LubanFeatureType + "transform"` 与 `TransformParams`——目标 body
 * 刚体变换（translation / 绕任意世界轴 rotation，先旋转后平移；copy=true 原件+副本 Unite）。
 * 首版无缩放/剪切、无 UI/converter 映射（能力 gated）。
 * v1.35（ADR-0009 切片 1a）：草图外部引用——`insertSketch.projections` 请求把同 Part Studio
 * 内另一张草图的实体（line/circle/arc/point）投影到本草图平面；合成实体带 `projected`
 * 标记、不参与求解器 DOF，读取时按源草图当前解实时重投影（源改尺寸→下游特征联动）。
 * 切片 1a 仅草图→草图；实体边/面引用与 PIERCE/INTERSECTED/SILHOUETTED 属后续切片。
 * v1.34（ADR-0007 第一切片）：`LubanFeatureType + "featurePattern"` 与
 * `FeaturePatternParams`——FEATURE pattern：源特征（extrude/revolve/hole add/remove）的
 * 几何增量按 linear/circular 任意轴线段阵列，增量=源前/后缓存差集；PART `pattern` 契约
 * 逐字保留。首版无 UI 入口、无 per-instance skip/第二方向。
 * v1.33（ADR-0006 切片 D）：`LubanFeatureType + "faceExtrude"` 与 `FaceExtrudeParams`——
 * 以既有 body 的持久面引用为轮廓，沿面法向拉伸并参与特征内布尔。首版 add/remove/intersect
 * + blind/throughAll；NEW/secondDirection throughAll/非平面面诚实拒收。UI 暂无入口（backend/
 * contract 先行，UI 需 live 面拉伸对话框证据）。
 * v1.71（ADR-0020）：SketchConstraintDto.expression + VariableDto/updateVariables/getVariables。
 * v1.72（ADR-0020 S3）：`VariableDto.type?/description?`（缺省 type=length；后端按尺寸量纲校验）。
 * v1.73（ADR-0020 S4a）：`ExtrudeParams.distanceExpression?`——仅拉伸盲孔深度接受表达式；
 * `distance` 保持必填并作为后端物化的求值快照（写入/变量变更时覆盖），非 blind 终止条件
 * 带表达式显式拒收。首切片不引入通用 expressions 映射（其他特征字段后续切片复用求值器）。
 * v1.74（ADR-0020 S4c）：其他特征数值字段表达式（typed additive keys）——`FilletParams.
 * radiusExpression?`、`ShellParams.defaultDistanceExpression?`、`HoleParams.diameterExpression?/
 * depthExpression?`、`ExtrudeParams.secondDirectionDistanceExpression?/startOffsetExpression?/
 * thinThicknessExpression?/draftAngleExpression?`、`RevolveParams.angleExpression?`。所有数值
 * 目标字段保持必填（物化快照）；后端泛化 field-spec 解析（length/signedLength/angleDeg/
 * angleRadFromDeg），写/预览/变量传播统一物化；适用性（blind/THIN/draft/secondDirection/
 * 非全周）不满足时显式拒收。
 * v1.76（ADR-0020 S6）：阵列间距表达式——`PatternParams.spacingExpression?`（PART/body
 * 线性阵列）与 `FeaturePatternParams.spacingExpression?`（FEATURE 线性阵列）。均物化各自
 * `spacing`（保持必填快照）；仅 `kind="linear"` 适用，circular 携带显式拒收（零变更）；
 * kind=`length`、>0，变量类型门 length/number/any，长度上限同其他表达式键；无表达式不读
 * 变量表。第二方向间距/circular angle/count 表达式不在本切片。
 * v1.77（ADR-0020 S7）：倒角值 1/2 表达式（mode 相关 kind；详见 ChamferParams）。
 * v1.78（ADR-0020 S8）：孔沉头/锥口字段表达式——`HoleParams.counterboreDiameterExpression?/
 * counterboreDepthExpression?`（仅 `holeStyle="counterbore"`，物化 `counterboreDiameterMm`/
 * `counterboreDepthMm`，length>0）与 `countersinkDiameterExpression?/
 * countersinkAngleExpression?`（仅 `holeStyle="countersink"`，物化 `countersinkDiameterMm`
 * 与 `countersinkAngleDeg`——**角度按度书写/物化**，kind=`angleDeg`，域 0<deg<180）。
 * 数值目标保持必填物化快照；写/预览载荷须携带**已满足跨字段规则的数值占位键**（registry
 * zod 先于表达式求值；表达式合成缺失目标仅 `updateVariables` stored-row 修复路径允许）；
 * 非适用样式携带对应表达式显式拒收（零变更）；变量类型门 length/number/any（直径/深度）
 * 与 angle/number/any（锥口角度）；物化后 registry schema 复验覆盖「锥口/沉头直径 > 主孔径」
 * 与角度域。`tipAngleDeg` 不接表达式（UI 为下拉）。
 * v1.79（ADR-0020 S9）：阵列**第二方向**间距表达式——`PatternSecondDirection.spacingExpression?`
 * 与 `FeaturePatternSecondDirection.spacingExpression?`（嵌套键；与 S6 顶层
 * `spacingExpression`（第一方向）同名但**不同对象层级**）。目标 `secondDirection.spacing`
 * （保持必填物化快照）；写/预览载荷须在 `secondDirection` 内携带数值 `spacing` 占位；
 * 物化保留 `count`/`centered`/`axis` 并复验两方向总实例数 ≤1000；`secondDirection`
 * 不存在不合成（无表达式即无该键）。变量变更时两层分别物化、互不覆盖。
 * v1.81（ADR-0022 S1）：草图约束 kind 增加 `"symmetric"`——refs 恰 3：[实体A, 实体B,
 * 轴线(line)]；A/B 同型 point/line/arc/spline，与 `mirror` 同槽形，不携带 value。
 * 后端复用 `SLVS_C_SYMMETRIC_LINE`；旧后端遇到未知 kind 必须明确拒收且零变更。
 * v1.83（ADR-0023）：草图槽宽约束 `slotWidth`——`SketchConstraintDto.kind + "slotWidth"`
 * 与 `slotMode: "concentric"|"ring"`；concentric refs=[中线圆/弧,内,外]（value=径向宽度），
 * ring refs=[N 中线(line),N 外边界,N 内边界]（value=槽宽）。一个可见约束同时驱动两侧；
 * 旧后端遇到未知 kind 必须明确拒收且零变更。
 * v1.84（ADR-0022 §2.12 / ADR-0023 增补）：`slotMode="ring"` 中线扩展为 **line/arc**
 * （N≥2，闭合混合环最小两段）；每条边界须与对应中线同型且在环的同一侧。线对 =
 * parallel + 有符号垂距 ±w/2；弧对 = 同心 + 径向间距 w/2（隐藏径向构造，与
 * concentric 同构）。旧载荷（全 line、N≥3）不变。同批（S2r）：`slotWidth` 纳入草图
 * 尺寸表达式白名单（长度类，物化 value 后求解）；web 表达式尺寸标签按 live（`state-183`
 * `ƒ Ø10`）改为 `ƒ ` 前缀 + 求值格式（`显示表达式` 关闭时仅数值格式）。
 * v1.80（ADR-0020 S12）：圆周阵列**总角度**表达式——`PatternParams.angleExpression?` 与
 * `FeaturePatternParams.angleExpression?`。目标 `angle`（**度**，契约字段本就是度制；
 * `kind=angleDeg` 度值直接物化，不做弧度换算）；仅 `kind="circular"` 适用，linear 携带
 * 显式拒收（零变更）；`angle` 保持必填物化快照且写/预览载荷须携带数值占位（registry zod
 * 先验；stored-row 不合成）；沿用 schema 0<angle≤360，物化后 registry 复验。变量类型门
 * angle/number/any（length 变量拒收）、长度上限 `MAX_EXPRESSION_LENGTH`；错误零变更、
 * 无表达式不读变量表。**实例数（count）表达式不支持**（live 对 number 输入失焦标红）——
 * count 保持整数字面量。
 * v1.85（草图外部引用 S1；AIRR `2026-11-21-sketch-external-references-airr.md`）：
 * `SketchExternalRef` 扩为三分支判别联合（`sketchEntity`/`bodyEdge`/`bodyFace`）；
 * 新增 `SketchExternalRefKind`、`SketchExternalReferenceDto`（持久外部引用行）、
 * `SketchProjectionErrorCode`/`SketchProjectionErrorDto`/`SketchProjectionStatusDto`
 * （读面投影状态，失败封闭）；`SketchDto.externalRefs/projection`；
 * `insertSketch/updateSketch.externalRefs`（持久引用表，updateSketch omission guard 归后端）；
 * `SketchProjectedMarker.refId/derivation`；`SketchProjectionRequest` 接受旧
 * `{sourceSketchId,sourceEntityId}` 分支与 `{source}` 新分支。
 * **TS 源码级不兼容**（单形态 interface → 判别联合），消费者同批窄化；JSON/运行时 additive。
 * S1 仅 bodyEdge 走 externalRefs 通道；bodyFace/PIERCE/INTERSECTED/SILHOUETTED 在 op 边界
 * `projection-unsupported`（S2+/S4 条件性，未实现前不提供假入口）。
 * v1.88（ADR-MAP-16 DRAFT，R1；additive optional v2 字段，不新增/不改方法）：
 * 现有 DTO 增加可选 v2 字段，供逐步接线的 backend/web 表达 canonical v2 身份：
 *  - `FeatureTreeEntry.featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?`；
 *  - `FeatureOp.insertFeature/updateParams.paramsVersion?/paramsDigest?`（写者声明）；
 *  - `BodyRef/BodyInfo.bodyId?/partId?/refVersion?`；
 *  - `SketchDto.paramsVersion?/sketchRevision?/designHash?`、
 *    `SketchSummaryDto.paramsVersion?/sketchRevision?`、
 *    `SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`；
 *  - 拓扑 v2 引用 `edgeRefV2`/`faceRefV2`/`faceRefsV2`/`neutralFaceRefV2`
 *    （canonical `EdgeRefV2`/`FaceRefV2`，ID-only + fully-pinned scope）。
 * 旧字段逐字保留（dual-read）；缺省=旧载荷。v1.88 时点**未新增 `resolveQuerySpec`**
 * （Q-7 未批；v1.89 由 ADR-MAP-17 Q7-A 追加，见下）、
 * 不改 `LubanRpcInterface` 1.1.0 / IPC 1.1.0、不做第二套 DTO。
 * 版本握手语义按 iTwin `RpcInterface.isVersionCompatible(backend, frontend)`（同 major、
 * backend minor >= frontend minor）：**1.87 backend 不能服务 1.88 web**；但
 * **1.88 backend 可以服务 1.87 web**（旧客户端）。因此握手不能拦截“新 backend 向旧 web
 * 下发 v2 载荷”，backend 接线时必须增加应用层显式版本能力门/等值 pin（R2 门，本切片
 * 未实现、不宣称已保护）。backend 消费 v2 字段前必须调用 shared
 * `src/rpc/v2-fields.ts` 的 `validate*V2Fields` 入口（canonical ID/refVersion/
 * paramsVersion/digest 配对、faceRefsV2 对齐）；shared → backend → web 仍须同批发布。
 * 消费方：modeling-server FeatureRpcImpl（服务端）、web part-studio（树/对话框）。
 * v1.86（ADR-2026-12-04-loft-sweep-new-body，Phase 1 loft）：`LoftParams.operation?`——
 * `"new" | "add" | "remove"`，缺省 `"add"`（旧载荷逐字兼容）。`"new"`=放样体写入新建的独立
 * body（不读/不并入上游，可由 booleanBodies 消费）；`"add"`=有上游时 Unite（既有行为）；
 * `"remove"`=从上游 Subtract（须有上游；op 边界拒收无上游，冷重建/求值 status=1）。
 * loft **不接受** `mergeScope`/`newBody`/旧别名——后端 zod 严格原始键守卫拒收一切未知键
 * （不依赖 zod strip），shared 为类型级契约、无运行时 zod。`operation` 是结构键，
 * `updateParams` 不得翻转。本版仅 loft；`SweepParams.operation` 属 Phase 2（1.87.0）。
 * v1.87（同一 ADR，Phase 2）：`SweepParams.operation?`（缺省 `add`；new/add/remove 同
 * loft 口径）+ `SweepParams.path`（世界系 polyline/spline3d/helix；与旧 `pathSketchId`
 * 类型级 XOR）+ `SweepParams.isFrenet?`（缺省 true）。
 * v1.88（ADR-0026 Phase 3）：`LubanFeatureType + "twistExtrude"` 与 `TwistExtrudeParams`——
 * 草图面域沿草图平面法向的直线路径拉伸并绕 **草图平面原点轴** 扭转（op29 `SweepPath`
 * 承载度制 `twistAngleDeg`）；`combine` 缺省 **`"new"`**（首体独立，add/remove 须有上游）。
 * 仅 additive：旧类型/旧载荷逐字不变。
 * v1.89（D-2026-12-08-06 / ADR-MAP-21；default-off，公共方法默认关闭）：
 * 新增 additive **`getSketchDesign`**（严格 v2 设计读面）与 **`applySketchEdit`**
 * （有序 all-or-nothing 编辑批次 + base pins + service 分配 ID/idMap）；`FeatureOpResult.ok`
 * 增 optional `sketch`（sketchRevision/designHash/idMap）。DTO 只用 shared 既有
 * `SketchDefinitionV2`/`SketchEntityGeometry`/`SketchConstraint` 语义，不复制设计 DTO；
 * 不新增第二草图写 API、不提供 drag、不接受 solved/region/externalRefs 变更。
 * legacy `getSketch`/`updateSketch` 逐字不变。Q-7 `resolveQuerySpec` 与本批同属
 * **1.89.0 版本列车**（ADR-MAP-17 Q7-A；2026-12-08 追加）：唯一 additive 只读方法，
 * 复用 `modeling/query-resolve.ts` DTO/严格 parser，不二次 bump、无 MS handler、
 * 默认 off；方法面落地不等于接线/冻结/发布。
 * v1.90（Owner 2026-12-09 最优路线；SK-C13 additive + C4 migration RPC，
 * default-off；CCB 未签字）：SK-C13 批不新增 RPC 方法，在同批 `applySketchEdit`
 * 的 v2 op/DTO 上做 additive 扩展（C4 migration 批在同一**未发布** 1.90.0 列车
 * 追加 `getSketchV2MigrationReport`/`applySketchV2Migration`/
 * `verifySketchV2Migration` 三个 additive 方法；C3 下游消费批又在同一列车追加
 * 只读 `getSketchV2Output`（读取已持久化 1.0.5 `SketchOutputRecord`，不生成/
 * 不重建/不求解/不写），见文件下方 C3 section；不二次 bump、不改变握手语义；
 * CCB 需签收扩大的 1.90.0 scope）：
 *  - `SketchEditOpV2.createEntity` 增 optional `vertexAttachments`（创建期把新实体结构
 *    角色附着到既有顶点或同批更早 draft 顶点；target/survivor 身份与 owner role 不变，
 *    新实体成为 co-owner；缺省=现状全部新建单 owner 顶点）；
 *  - 新增 `SketchEditOpV2.mergeVertices`（`survivingVertexId` + 非空/唯一/不含 survivor
 *    的 `sourceVertexIds`；survivor ID/lineage owner/role 不变，source tombstone 不复用，
 *    不建 alias 表；同实体双 role/自闭合 conic 拒绝）；
 *  - 新增 `SketchEditOpV2.transferVertexLineage`（显式 lineage root 转移；`vertexId`
 *    必须是 shared vertex，`newOwnerEntityId` 必须是既有 co-owner；旧 root 变 co-owner
 *    并按 entityId code-unit 重排；不移动几何/nominal；不得隐式接任）；
 *  - `v2-fields.ts` 可写 entity kind 增 `conic`（严格几何 parser；旧 backend 未配对时
 *    稳定 `rpc-v2/unsupported-entity-kind` 零写拒收）；
 *  - 新增硬上限 `SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2=32`、
 *    `SKETCH_EDIT_MAX_MERGE_SOURCES_V2=256`；
 *  - **D-C13-5 additive（default off）**：`SketchDimensionConstraint.subfamily` 增
 *    dimensionless `conicRho`（binding 恰 1 个 conic entity；`0<rho<1`；nominal 必须与
 *    `conic.geometry.rho` 单一事实一致；驱动尺寸由 backend 设计路径写 rho，不是 solver
 *    vertex/DOF；表达式未接）。conic entity-level 约束仍以 `sketch/unsupported-binding`
 *    稳定 fail-closed。CCB 需在同一 1.90.0 未发布列车内签收该 scope。
 *  - **C3 revolve additive（default off）**：`RevolveParams.axisRefV2` 可选稳定 v2 轴引用
 *    （`{sketchId, entityId}`，canonical `lbid_`）；与 legacy `axis` **恰一**（都缺/都给 =
 *    稳定失败）。仅 `paramsVersion=2` 草图行合法（legacy 草图拒收该字段）；legacy `axis`
 *    语义逐字不变。严格 unknown-key/ID 校验在 `v2-fields.ts`
 *    （`parseRevolveAxisRefV2`/`validateRevolveAxisFieldsV2`）；不新增 RPC 方法。后端消费
 *    仍受 `SKETCH_V2_FEATURE_CONSUME=off` 默认门控，CCB 需签收该扩大 scope。
 *  - **C3 regionRefs additive（default off）**：`ExtrudeParams.regionRefs`/
 *    `RevolveParams.regionRefs`/`BooleanParams.regionRefs` 可选持久面域选择（唯一
 *    `RegionRefV2` DTO，不新增第二 Region 引用形状）；每项必须全 pin
 *    `scope`/`sketchId`/`regionId`/`signature`/`sketchRevision`/`designHash`/
 *    `paramsVersion:2`（`RegionRefV2.designHash` 为同一未发布列车内的 additive 可选字段）。
 *    非空、上限 256、regionId 唯一、全部 ref 同一 sketch pins；与 legacy
 *    `regions`/`regionIndex` 互斥；仅 `paramsVersion=2` 草图行合法（legacy 行携带 = 后端稳定
 *    拒收）。缺省=全部 stored regions（不改变既有 v2 默认）；legacy 下标语义逐字不变。三种
 *    草图驱动轮廓特征共用同一 profile materializer/失败码。严格 parser/validator 在
 *    `v2-fields.ts`（`parseFeatureRegionRefsV2`/`validateExtrudeRegionRefsV2`/
 *    `validateRevolveRegionRefsV2`/`validateBooleanRegionRefsV2`）；后端消费仍受
 *    `SKETCH_V2_FEATURE_CONSUME=off` 门控，CCB 需签收该扩大 scope。不新增 RPC 方法。
 *  - **C3 hole positionRefs additive（default off）**：`HoleParams.positionRefsV2` 可选
 *    稳定 v2 孔位引用（`HolePositionRefV2`：显式 `kind:"point"|"vertex"`、canonical
 *    `sketchId`/`entityId`、vertex 行必填 canonical `vertexId`、可选 `role` 结构匹配）。
 *    与 legacy `pointIds`/`vertexRefs` **互斥**（v2 行仅用本字段；legacy 行携带 = 后端稳定
 *    拒收）；非空、上限 256、位置身份唯一、全部 ref 同一 sketchId。仅 `paramsVersion=2`
 *    草图行合法；孔样式/深度/端条件/表达式/merge/operation 语义逐字复用 v1。严格
 *    parser/validator 在 `v2-fields.ts`（`parseHolePositionRefsV2`/
 *    `validateHolePositionRefsV2`）；后端消费仍受 `SKETCH_V2_FEATURE_CONSUME=off` 门控，
 *    CCB 需签收该扩大 scope。不新增 RPC 方法。
 *  - **C3 loft sectionRefs additive（default off）**：`LoftParams.sectionRefs` 可选
 *    **有序** v2 截面选择（≥2、≤256，唯一 `RegionRefV2` DTO；逐项全 pin
 *    `scope`/`sketchId`/`regionId`/`signature`/`sketchRevision`/`designHash`/
 *    `paramsVersion:2`）。与 legacy `sketchIds` **恰一**（`sketchIds` 变为可选但不改变
 *    legacy 语义）；`(sketchId, regionId)` 唯一、全部 ref 同一 fully-pinned scope，
 *    允许同一草图多个 region 作为不同截面（顺序=数组序）。缺省 `sketchIds` 仍走 legacy
 *    最大面域。严格 parser/validator 在 `v2-fields.ts`
 *    （`parseLoftSectionRefsV2`/`validateLoftSectionFieldsV2`）；后端消费仍受
 *    `SKETCH_V2_FEATURE_CONSUME=off` 门控，CCB 需签收该扩大 scope。不新增 RPC 方法。
 *  - **C3 sweep profile/path additive（default off）**：`SweepParams.profileRegionRefs`
 *    可选**恰 1 项** `RegionRefV2`（仅 v2 轮廓草图；单闭合面域语义）；`SweepParams.pathRefV2`
 *    可选稳定路径线引用 `{sketchId, entityId}`（canonical `lbid_`；仅 v2 路径草图；与
 *    legacy `pathSketchId` 一致由后端/数据检查）。两者可同场（双 v2）或单侧（混合代际）；
 *    legacy `profileSketchId`/`pathSketchId` 语义逐字不变。严格 parser/validator 在
 *    `v2-fields.ts`（`validateSweepProfileRegionRefsV2`/`parseSweepPathRefV2`/
 *    `validateSweepPathRefFieldsV2`）；后端消费仍受 `SKETCH_V2_FEATURE_CONSUME=off`
 *    门控，CCB 需签收该扩大 scope。不新增 RPC 方法。
 *  - **C3 extrude upToVertex additive（default off）**：`ExtrudeParams.endVertexRefV2`
 *    可选稳定 v2 目标顶点引用（`ExtrudeVertexRefV2`：显式 `kind:"point"|"vertex"`、
 *    canonical `sketchId`/`entityId`、vertex 行必填 canonical `vertexId`、可选 `role`
 *    结构匹配；恰一目标）。与 legacy `endVertexRef` **互斥**，仅
 *    `endBound="upToVertex"` 合法；仅 `paramsVersion=2` 目标草图行合法（legacy 目标行
 *    被 legacy ref 引用 / v2 目标行携带 legacy ref 由后端稳定拒收）。深度语义逐字沿用
 *    v1（目标顶点世界坐标沿拉伸方向投影）。严格 parser/validator 在 `v2-fields.ts`
 *    （`parseExtrudeEndVertexRefV2`/`validateExtrudeEndVertexRefFieldsV2`）；后端消费仍受
 *    `SKETCH_V2_FEATURE_CONSUME=off` 门控，CCB 需签收该扩大 scope。不新增 RPC 方法。
 * K10 fitSpline A1 求值/conformance 为 shared 包根导出（纯函数，默认 off/gated），
 * 不改 RPC 方法面；包根导出（conic/fitSpline sampler）仍无独立 freeze（D2 待 CCB）。
 * 1.90 不启用任何产品能力；legacy `getSketch`/`updateSketch`/`insertSketch` 逐字不变；
 * 握手仍按 `isVersionCompatible(backend, frontend)`：**1.89 backend 不能服务 1.90 web**，
 * **1.90 backend 可服务 1.89 web**（应用层 R2 精确门仍未实现）。
 * v1.91（AF-2 W1；2026-12-11 Owner 已批准方向；**CCB/ARB 正式登记待签**；default off，
 * 未接 backend/web、未发布、未启用）：新增唯一 additive 只读方法 `getHistoryTree`，
 * 返回 `HistoryTreeReadResultV1`（canonical rows + deferredRows + legacyRows +
 * 只读 base + display + diagnostics + source；共享 `modeling/history-tree-read.ts`
 * 读面，内部 parser/投影实现不导出）。**旧 `getFeatureTree` 返回形状/语义逐字不变**；
 * 读路径零 rebuild/零写。握手：**1.90 backend 不能服务 1.91 web**；**1.91 backend
 * 可服务 1.90 web**（旧方法逐字兼容；R2 应用层精确门仍未实现）。1.91 未发布、
 * 未冻结、不改变 v1 默认、不启用任何 v2 能力。
 * v1.92（AF-2 1.92 sketch owner 导出；2026-12-11 Owner 已批准 D-EX-1..5；
 * **CCB-20261211-003 受理/未签**；default off，未接 backend/web、未发布、未启用）：
 * 把 shared 内部 1.92 sketch owner 切片导出为公共 additive 契约——
 * `HistoryRowV192`/`SketchOutputRefV1`/`HistoryPortV192`/`HistoryRowInputRefV192`/
 * V2 读结果类型、严格 parser/validator、独立 `SketchOutputRevision`、
 * `history/sketch-*` 错误码命名空间（最终词表待 CCB）与
 * `history-tree-read/2` + `map-history-sketch-owner/1`。**不新增 RPC 方法**；
 * `getHistoryTree` 返回类型扩宽为
 * `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`（旧数据仍为
 * `history-tree-read/1`）；旧 `getFeatureTree` 形状/语义逐字不变。握手：
 * **1.91 backend 不能服务 1.92 web**；**1.92 backend 可服务 1.91 web**
 * （旧方法/旧数据逐字兼容；R2 应用层精确门仍未实现）。1.92 未冻结、未发布、
 * 未启用任何 v2 能力。
 * v1.93（S4F-06 outputState additive；Owner 2026-12-13 授权实现；**CCB-20261213-001
 * 受理/未签**；default off，仅 shared 契约，未接 backend/web、未发布、未启用）：
 * `SketchEditSuccessV2`/`CreateSketchV2SuccessV1` 增 optional `outputState`——
 * 严格三分支判别联合 `SketchOutputStateV1`（produced=`outputRevision` 正整数 +
 * `outputEligible` 布尔；failed 带稳定 reason 且不得为 `output-disabled`；
 * disabled 仅 `output-disabled`），稳定词表 `SketchOutputStateReason`。失败分支
 * DTO 不含该字段；字段缺省=旧载荷逐字兼容。`v2-fields.ts` 增严格
 * `parseSketchOutputStateV1` 并接入 `parseSketchEditResultV2`/
 * `parseCreateSketchV2ResultV1`：未知 state/reason/key、produced 带 reason、
 * failed/disabled 带 revision/eligible 一律拒收。不新增 RPC 方法、不改 legacy
 * 方法；配对 backend 必须同批消费并回传该 receipt 后才可宣称产品可见。握手：
 * **1.92 backend 不能服务 1.93 web**；**1.93 backend 可服务 1.92 web**
 * （旧方法/旧载荷逐字兼容；R2 应用层精确门仍未实现）。1.93 未冻结、未发布、
 * 未启用任何 v2 能力。
 * v1.94（S4c-1 `updateEntity.entityClass` additive；Owner 2026-12-13 授权实现；
 * **CCB-20261213-002 受理/未签**；default off，仅 shared 契约，未接 backend/web、
 * 未发布、未启用）：既有 `updateEntity` op 增 optional `entityClass`（类型
 * `SketchEntityClass`；缺省=class 不变）。运行时只允许 `normal`/`construction`
 * 显式互切；`reference`/`annotation`/未知值一律 fail-closed——`annotation` 属
 * text/image 域（S4e），`reference` 不是持久 class。`geometry` 仍必填（仅切 class
 * 时客户端回传当前 nominal，服务端校验几何未变）；不新增 op/RPC 方法、不产生
 * idMap；legacy 方法/旧 op 载荷逐字兼容。`v2-fields.ts` 的
 * `SKETCH_EDIT_OP_KEYS.updateEntity` 增 key，并在 updateEntity 分支以与
 * createEntity 相同的稳定码（`rpc-v2/invalid-sketch-edit-op`）严格解析。配对
 * backend 必须同批消费并受 `SKETCH_V2_ENTITY_CLASS`（default off）门控后才可
 * 宣称产品可见。握手：**1.93 backend 不能服务 1.94 web**；**1.94 backend 可服务
 * 1.93 web**（旧载荷缺省字段逐字兼容；R2 应用层精确门仍未实现）。1.94 未冻结、
 * 未发布、未启用任何 v2 能力。
 */
import {
  type ElementGeometryDataEntry, type Placement3dProps, RpcInterface, RpcManager,
} from "@itwin/core-common";
import type {
  BodyId,
  FeatureInstanceId,
  PartId,
  RegionId,
  SketchEntityId,
  SketchId,
  SketchVertexId,
  StableId,
} from "../modeling/identity.js";
import type { EdgeRefV2, FaceRefV2, RegionRefV2 } from "../modeling/identity-v2.js";
import type { PersistedExpression, Quantity } from "../modeling/params.js";
import type {
  QueryResolveRequestV2,
  QueryResolveResponseV2,
} from "../modeling/query-resolve.js";
import type {
  ManualConstraintKind,
  SketchBindingSide,
  SketchConstraintId,
  SketchContinuity,
  SketchDefinitionV2,
  SketchDiagnostic,
  SketchDimensionConstraint,
  SketchEntityClass,
  SketchEntityGeometry,
  SketchOutput,
  SketchPlaneFrame,
  SketchRevision,
  SketchSolveStatus,
  SketchVertexRole,
} from "../modeling/sketch-ir.js";
import type {
  SketchCircularPatternParametersV1,
  SketchLinearPatternParametersV1,
  SketchMirrorParametersV1,
  SketchRelationId,
  SketchRelationKind,
  SketchSlotParametersV1,
} from "../modeling/sketch-relations.js";
// AF-2 W1/1.92: read-only history tree DTOs from the public modeling read
// surface (`src/modeling/index.ts`). Type-only; no runtime edge.
import type {
  HistorySketchTreeReadResultV192,
  HistoryTreeReadResultV1,
} from "../modeling/index.js";

/** 特征类型（M1：拉伸 + 布尔；M3-a 增 fillet；RW2-T6 增 chamfer；RW2-T7 增 shell；M6-b T2 增 revolve；
 * B2 v1.11 增 loft；B3 v1.12 增 sweep；B4 v1.13 增 mirror；B5 v1.14 增 pattern；
 * B6 M-A4.1 v1.16 增 booleanBodies（body boolean）） */
export type LubanFeatureType = "extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude";

/** 拉伸/布尔共用参数：XY 平面闭合多边形轮廓 + Z 向距离。
 * `sketchId`（M2 T4.5）：轮廓改由草图元素几何流供给（已解算轮廓）；存在时 `profile` 须为空数组
 * （互斥语义，Registry 层 zod 校验锁死）。本接口的 sketchId 仅 extrude 语义；布尔草图驱动在
 * M7 v1.10 起走独立的 BooleanParams（不共用本接口——见其注），服务端按类型字段集校验。
 */
/** v1.19：特征内布尔操作（Onshape 同一拉伸/旋转特征的「新建/加入/去除/相交」页签）。
 * v1.22：remove/intersect 后端落地（remove=Subtract，intersect=内核 Intersect）。 */
export type FeatureBooleanOperation = "new" | "add" | "remove" | "intersect";

/** v1.22（ADR-0005）：拉伸终止条件。upTo* 在 schema 层暂未实现，服务端诚实拒收；
 * blind/throughAll 已实现。 */
export type ExtrudeEndBound = "blind" | "throughAll" | "upToNext" | "upToSurface" | "upToVertex";

/** v1.22（ADR-0005）：拉伸方向；backward 等价于沿草图法向反向扫掠。 */
export type ExtrudeDirection = "forward" | "backward";

/** v1.24（ADR-0005 Phase 2）：第二方向拉伸。缺省方向=主方向的相反侧；
 * 与 `symmetric` 互斥；throughAll 需要上游实体。首版不支持第二方向 draft/偏移。 */
export interface ExtrudeSecondDirection {
  endBound: "blind" | "throughAll";
  /** blind 必填且 >0；throughAll 忽略。 */
  distanceMm?: number;
  direction?: ExtrudeDirection;
}

/**
 * v1.26（ADR-0006 切片 A）：简单钻孔。位置取草图内的 point 实体（每点一孔），
 * 轴线=草图平面法向；无螺纹孔；v1.50 起 tipAngleDeg 支持 (0,180]（缺省/180=平底）。
 * 沉头/埋头/螺纹/按面引用等 Onshape 高级形态明确拒收，不做静默降级。
 */
/** v1.27（ADR-0006 切片 A2）：孔位也可引用草图曲线顶点（Onshape 常见形态）。 */
export interface HoleVertexRef {
  /** 草图实体 id（line/arc/circle/point）。 */
  entityId: number;
  /** line/arc：start/end；circle/arc/封闭样条：center；point：center。 */
  part: "start" | "end" | "center";
}
/**
 * v1.90（C3 hole additive，default off）：v2 草图孔的稳定位置引用。
 * `sketchId` 是 v2 设计的 canonical `lbid_` 草图身份；`entityId` 是该草图内实体的
 * canonical 身份。`kind:"point"` 取该 point 实体的 solved 位置；`kind:"vertex"` 取
 * `entityId` 所拥有、身份为 `vertexId` 的稳定顶点 solved 位置（如圆心）。`role` 只是
 * 结构一致性匹配，`vertexId` 为权威身份。只允许用于 `paramsVersion=2` 草图行，且与
 * legacy `pointIds`/`vertexRefs` 互斥。
 */
export interface HolePositionRefV2 {
  readonly kind: "point" | "vertex";
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
  /** `kind:"vertex"` 必填；`kind:"point"` 禁止携带。 */
  readonly vertexId?: SketchVertexId;
  /** `kind:"vertex"` 可选的结构角色匹配（`vertexId` 权威）；`kind:"point"` 禁止携带。 */
  readonly role?: SketchVertexRole;
}
export interface HoleParams {
  sketchId: string;
  /** 选中的草图 point 实体 id；缺省=草图内全部 point。
   *  v1.27：与 vertexRefs 同给时只取显式 pointIds（不再默认全选）。 */
  pointIds?: number[];
  /** v1.27：草图曲线顶点孔位。至少 pointIds 或 vertexRefs 之一非空。 */
  vertexRefs?: HoleVertexRef[];
  /** v1.90（C3 hole additive，default off）：v2 草图行的稳定孔位引用；与 legacy
   * `pointIds`/`vertexRefs` **互斥**（v2 行仅用本字段）。非空、上限 256、位置身份唯一、
   * 全部 ref 同一 `sketchId`；仅 `paramsVersion=2` 草图行合法。严格解析见 shared
   * `validateHolePositionRefsV2`。缺省=legacy 语义（默认全部 point）。 */
  positionRefsV2?: readonly HolePositionRefV2[];
  /** v1.28（ADR-0006 切片 A3）：simple（缺省）| counterbore（沉头孔）。
   *  v1.32（切片 A4）：countersink（倒角孔/锥口）。 */
  holeStyle?: "simple" | "counterbore" | "countersink";
  /** counterbore 必填：沉头孔直径/深度（孔轴线从草图平面起算）。 */
  counterboreDiameterMm?: number;
  counterboreDepthMm?: number;
  /** v1.78（ADR-0020 S8）：沉头孔直径/深度表达式（设计意图；如 `"#holeDia * 2"`）。
   *  - **仅 `holeStyle="counterbore"` 适用**；其余样式携带 → 显式拒收（零变更，不静默忽略）。
   *  - 写入/预览载荷**必须同时携带 `counterboreDiameterMm`/`counterboreDepthMm` 数值占位键**
   *    （缺省时服务端 registry zod 直接拒收，不会进入表达式求值），且占位值须已满足样式必填
   *    与「沉头直径 > 主孔径」跨字段规则；物化后仍由 registry schema 复验（求值越界零变更）。
   *    **仅 `updateVariables` 的 stored-row 修复路径允许用表达式补全缺失的目标键**（不改写
   *    写入门禁）——与 S6 `spacingExpression` 同口径。
   *  - length 语义（>0）；变量类型门 length/number/any（angle 变量拒收）；表达式长度上限
   *    `MAX_EXPRESSION_LENGTH`；无本键时后端不读变量表。 */
  counterboreDiameterExpression?: string;
  counterboreDepthExpression?: string;
  /** countersink 必填：起始面侧锥口直径（> diameterMm）。 */
  countersinkDiameterMm?: number;
  /** countersink 必填：包含角（deg，0<angle<180；90=标准沉头）。锥口深度由
   *  (countersinkDiameterMm−diameterMm)/2 / tan(angle/2) 自动求得。 */
  countersinkAngleDeg?: number;
  /** v1.78（ADR-0020 S8）：锥口直径/角度表达式（物化 `countersinkDiameterMm`/
   *  `countersinkAngleDeg`）。
   *  - **仅 `holeStyle="countersink"` 适用**；其余样式携带 → 显式拒收（零变更，不静默忽略）。
   *  - 写入/预览载荷**必须同时携带 `countersinkDiameterMm`/`countersinkAngleDeg` 数值占位键**
   *    （缺省时 registry zod 直接拒收，不进入表达式求值），且占位值须已满足「锥口直径 >
   *    主孔径」与角度域 **(0,180)**；物化后仍由 registry schema 复验。**仅 `updateVariables`
   *    的 stored-row 修复路径允许用表达式补全缺失的目标键**。
   *  - 直径 length（>0）；角度**按度书写**、物化到 `countersinkAngleDeg`（kind=angleDeg，
   *    不换算弧度），变量类型门 angle/number/any；表达式长度上限 `MAX_EXPRESSION_LENGTH`；
   *    无本键时后端不读变量表。 */
  countersinkDiameterExpression?: string;
  countersinkAngleExpression?: string;
  diameterMm: number;
  /** v1.74（ADR-0020 S4c）：孔径表达式（设计意图；如 `"#holeDia"`）。
   *  - 后端在写/预览边界用变量表 + shared 求值器求值并物化 `diameterMm`；
   *    `diameterMm` 保持必填物化快照（冷重建只消费数值）。
   *  - 仅 length/number/any 类型变量可用于本字段；错误零变更。 */
  diameterExpression?: string;
  /** v1.56（ADR-0006 终止条件增补）：upToNext=沿孔轴到最近的平行面（目标面动态解析）。 */
  endBound: "blind" | "throughAll" | "upToNext";
  /** blind 必填且 >0；throughAll/upToNext 忽略。 */
  depthMm?: number;
  /** v1.74（ADR-0020 S4c）：孔深表达式（物化 `depthMm`）。
   *  - 仅 **blind** 合法；throughAll/upToNext 携带表达式由后端显式拒收（不静默忽略）。
   *  - `depthMm` 在 blind 下保持必填物化快照；求值结果必须为有限正数。 */
  depthExpression?: string;
  direction?: ExtrudeDirection;
  /** 钻尖角（deg，(0,180]）：118=标准钻尖锥（锥高=r/tan(angle/2)，在 depthMm 圆柱之后追加）；
   *  180 或缺省=平底（旧库语义逐字兼容），throughAll/upToNext 忽略钻尖。 */
  tipAngleDeg?: number;
}

/** v1.60（ADR-0005 Phase 7）：extrude upToVertex 的草图顶点引用。 */
export interface ExtrudeVertexRef {
  /** 顶点所属草图特征 id。 */
  sketchId: string;
  /** 草图实体 id（line/arc/circle/point；spline 端点/点实体的 start/end/center 语义同孔位）。 */
  entityId: number;
  part: "start" | "end" | "center";
}

/**
 * v1.90（C3 extrude upToVertex additive，default off）：v2 草图目标顶点的稳定引用。
 * `sketchId` 是 v2 设计的 canonical `lbid_` 草图身份；`entityId` 是该草图内实体的
 * canonical 身份。`kind:"point"` 取该 point 实体的 solved 位置；`kind:"vertex"` 取
 * `entityId` 所拥有、身份为 `vertexId` 的稳定顶点 solved 位置（如端点/圆心）。`role`
 * 只是结构一致性匹配，`vertexId` 为权威身份。仅用于 `endBound="upToVertex"` 且
 * 目标草图是 `paramsVersion=2` 行；与 legacy `endVertexRef` **互斥**。
 */
export interface ExtrudeVertexRefV2 {
  readonly kind: "point" | "vertex";
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
  /** `kind:"vertex"` 必填；`kind:"point"` 禁止携带。 */
  readonly vertexId?: SketchVertexId;
  /** `kind:"vertex"` 可选的结构角色匹配（`vertexId` 权威）；`kind:"point"` 禁止携带。 */
  readonly role?: SketchVertexRole;
}

export interface ExtrudeParams {
  profile: Array<{ x: number; y: number }>;
  /** 深度（mm）。**必填**：无 `distanceExpression` 时即设计值；有表达式时是后端在写入/
   *  变量变更时求值后的**物化快照**（求解/重建只消费本数值，冷重开无需再解析表达式）。 */
  distance: number;
  /** v1.73（ADR-0020 S4a）：深度表达式（设计意图；如 `"25.4 / 2"`、`"#width * 2"`）。
   *  - 仅 **blind**（缺省 endBound 或 `"blind"`）合法；throughAll/upToNext/upToSurface/
   *    upToVertex 携带表达式由后端显式拒收（无静默降级）。
   *  - 后端在 FeatureService 写边界（insert/update/preview）用 Part Studio 变量表 + shared
   *    求值器权威求值并物化 `distance`；表达式保留落库（设计意图），求值结果不单独落库。
   *  - 变量变更（`updateVariables`）会传播重算含本键的特征并物化新 `distance`；任一错误整
   *    op 零变更。仅 length/number/any 类型的变量可用于深度字段。
   *  - web 提交形态：`{ distance: 求值, distanceExpression: 原文 }`；纯数值提交删除本键。 */
  distanceExpression?: string;
  sketchId?: string;
  /** v1.19：特征内布尔操作（缺省按 legacy：newBody=true→"new"，否则 "add"）。
   * `mergeScope` 为显式合并目标（Tutorial 2 E2/E3 = 单 Part 1）；空/缺省=自动（全部上游体）。
   * v1.22：remove/intersect 已落地；new 仍走独立 body 规划。 */
  operation?: FeatureBooleanOperation;
  /** v1.22（ADR-0005）：终止条件。缺省 blind（既有行为）；throughAll 由服务端按上游
   * 实体范围计算扫掠距离。v1.52（ADR-0005 Phase 5）：upToSurface 首切片——与
   * `endFaceRef` 成对，目标面须为上游 body 的平面面且与草图平面平行；扫掠终点按
   * 目标面平面动态解析，`distance` 仅形态占位。v1.56/v1.60：upToNext（自动选最近
   * 平行面）与 upToVertex（`endVertexRef` 草图顶点投影）已支持，`distance` 同样仅占位。 */
  endBound?: ExtrudeEndBound;
  /** v1.52（ADR-0005 Phase 5）：upToSurface 的目标面持久引用（resolveFaceRef 产物）。
   * 仅 `endBound="upToSurface"` 合法；每次求值周期由后端重新解析为世界平面（不落库），
   * 面移动/上游重建后重建即重算。非平面/非平行/多面片/失效引用诚实 status=1。 */
  endFaceRef?: LubanTopologyId;
  /** v1.88（ADR-MAP-16）：upToSurface 目标面的 v2 身份（canonical `FaceRefV2`：
   *  ID-only + fully-pinned scope）。与 `endFaceRef` 双读；v2 在场时服务端不得回退
   *  legacy 元组（失效 fail-closed）。仅 `endBound="upToSurface"` 合法。 */
  endFaceRefV2?: FaceRefV2;
  /** v1.60（ADR-0005 Phase 7）：upToVertex 的目标顶点（草图实体顶点/点实体）。
   * 仅 `endBound="upToVertex"` 合法；后端按该顶点世界坐标在拉伸方向上的投影
   * 动态求深度（草图改参后重建即重算）。目标顶点可在另一张草图；不支持
   * symmetric/draft/THIN/secondDirection 组合，失效引用/深度非正诚实 status=1。 */
  endVertexRef?: ExtrudeVertexRef;
  /** v1.90（C3 extrude upToVertex additive，default off）：v2 草图行的稳定目标顶点
   * 引用（`ExtrudeVertexRefV2`：canonical `sketchId`/`entityId`、point/vertex kind、
   * vertex 行必填 `vertexId`、可选 `role` 结构匹配；恰一目标）。
   *  - 与 legacy `endVertexRef` **互斥**（键在场即互斥，无静默优先级）；
   *  - 仅 `endBound="upToVertex"` 合法；
   *  - 仅 `paramsVersion=2` 目标草图行合法（legacy 目标行被 legacy ref 引用 / v2 目标行
   *    携带 legacy ref 由后端稳定拒收，无跨代际回退）；
   *  - 深度语义逐字沿用 v1：目标顶点世界坐标沿拉伸方向投影（草图改参后重建即重算）；
   *  - 严格解析在 shared `v2-fields.ts`（`parseExtrudeEndVertexRefV2`/
   *    `validateExtrudeEndVertexRefFieldsV2`）；后端消费受
   *    `SKETCH_V2_FEATURE_CONSUME=off` 门控。 */
  endVertexRefV2?: ExtrudeVertexRefV2;
  /** v1.54（ADR-0005 Phase 5 增补）：upToSurface 偏移距离（mm，>0）——终点平面沿
   * 拉伸方向再偏移该距离（Onshape「偏移距离」+「反向」）。仅 upToSurface 合法；
   * 与 `endOffsetOppositeDirection` 成对（缺省 false=沿拉伸方向继续，true=朝起始端回退）。
   * 目标面仍须为平行平面；偏移后距离非正 → status=1。 */
  endOffsetMm?: number;
  /** v1.54：upToSurface 偏移反向；仅在 `endOffsetMm` 在场时合法。 */
  endOffsetOppositeDirection?: boolean;
  /** v1.22（ADR-0005）：方向。缺省 forward；backward 沿草图法向反向扫掠。 */
  direction?: ExtrudeDirection;
  /** v1.22（ADR-0005）：起始偏移（mm，沿草图法向；可为负）。缺省 0。 */
  startOffsetMm?: number;
  /** v1.74（ADR-0020 S4c）：起始偏移表达式（物化 `startOffsetMm`）。
   *  - 有符号长度（求值结果可为负/0，与 `startOffsetMm` 既有 schema 一致）；
   *  - 后端写/预览/变量传播时权威求值；`startOffsetMm` 保持物化快照。 */
  startOffsetExpression?: string;
  /** v1.24（ADR-0005 Phase 2）：第二方向拉伸；与 symmetric 互斥。 */
  secondDirection?: ExtrudeSecondDirection;
  /** v1.74（ADR-0020 S4c）：第二方向深度表达式（物化 `secondDirection.distanceMm`）。
   *  - 仅 `secondDirection.endBound="blind"` 合法（与主方向 `distanceExpression` 同口径；
   *    throughAll 携带表达式由后端显式拒收，不静默忽略）；嵌套目标只替换 distanceMm，
   *    保留 endBound/direction；
   *  - length（求值结果必须为有限正数）；`distanceMm` 保持物化快照。 */
  secondDirectionDistanceExpression?: string;
  /** v1.19：合并范围（body 引用）。v1 只支持 0 或 1 个（单 active body）；多目标延后。 */
  mergeScope?: BodyRef[];
  /** @deprecated M6-c v1.8 起被 `regions` 取代（单面域简写）；兼容保留一版——服务端 zod
   * superRefine 与 `regions` 互斥拒收（同给两键即拒，不做静默优先级）。
   * 原 v1.6 语义：sketchId 模式下选面域（SketchDto.regions 下标，面积降序）；缺省 0=最大面域。 */
  regionIndex?: number;
  /** M6-c v1.8：多面域选择——SketchDto.regions 下标数组（sketchRegionsFrom 面积降序，下标
   * 语义与 regionIndex 同锚），Onshape「要拉伸的面和草图面域」多选语义（Tutorial 2 E3 双面域
   * 组合拉伸）。仅 extrude + sketchId 模式语义（内联 profile 模式无面域可指）；数组元素同为
   * 非负整数（形态校验），越界裁决在服务端 op 边界/求值层（面域数是库态语义，与 regionIndex
   * 同口径）；重复下标按集语义去重（并集幂等）。缺省（与 regionIndex 皆不在场）=[0]=最大面域。 */
  regions?: number[];
  /** v1.90（C3 regionRefs additive，default off）：v2 草图行的持久面域选择。
   *  - 每项是严格 `RegionRefV2`（唯一 Region 引用 DTO）：canonical `sketchId`/`regionId`、
   *    fully-pinned `scope`、`sketchRevision`/`signature`/`designHash` 全 pin、`paramsVersion:2`；
   *  - 与 legacy `regions`/`regionIndex` **互斥**（同给稳定拒收，无静默优先级）；
   *  - 非空、上限 256、regionId 唯一、全部 ref 同一 sketch/scope/revision/designHash；
   *  - 仅 `paramsVersion=2` 草图行合法（legacy 行携带由后端稳定拒收）；
   *  - 缺省=全部 stored regions（v2 既有语义）；legacy `regions`/`regionIndex` 语义逐字不变。
   *  - 严格解析在 shared `v2-fields.ts`（`parseFeatureRegionRefsV2`/
   *    `validateExtrudeRegionRefsV2`）；后端消费受 `SKETCH_V2_FEATURE_CONSUME=off` 门控。 */
  regionRefs?: readonly RegionRefV2[];
  /** M6-b v1.7（T3）：对称拉伸——`distance` 为总深，实体沿拉伸方向两侧各半（跨 [−d/2, +d/2]，
   * 中面=草图平面）；sketchId 模式语义与内联 profile 模式同效。缺省 false=单向拉伸（既有行为）。 */
  symmetric?: boolean;
  /** B6 M-A3.1 v1.15：NEW-body——true 时拉伸结果写入**新建的独立 body**（求值器返回工具几何本身，
   * 不与上游 Unite；旧 body 的原边/几何保持不变，新特征仍以既有链尾为依赖/排序锚点）。
   * 缺省 false=既有 ADD 语义（有上游=Unite，逐字不变）。仅 extrude 消费；`updateParams` 不得
   * 翻转本键（服务端诚实拒收——请删除特征后重建）。 */
  newBody?: boolean;
  /** v1.51（ADR-0005 Phase 4）：侧壁拔模角（度制，有限数，0<|angle|<89）。中性面=草图平面：
   * 有效角为正时远端截面沿材料外侧扩大（带锥度），为负时缩小。与 `draftPullDirection` 成对
   * 语义：`draftPullDirection=true` 翻转有效角符号（Onshape「反向」）。本切片仅支持
   * sketchId 模式 + endBound=blind，且与 symmetric/secondDirection 互斥（诚实拒收）。 */
  draftAngleDeg?: number;
  /** v1.51：拔模反向（Onshape「反向」复选）；仅在 `draftAngleDeg` 在场时合法。 */
  draftPullDirection?: boolean;
  /** v1.74（ADR-0020 S4c）：拔模角表达式（**度**制；物化 `draftAngleDeg`）。
   *  - 仅 draft 适用组合合法（sketchId 模式 + blind/缺省终止；非 symmetric/secondDirection/
   *    THIN——与 `draftAngleDeg` 的 schema 规则一致）；
   *  - 求值结果按度直接物化，随后由 schema 复验（有限非零、|angle|<89）；
   *  - 仅 angle/number/any 类型变量可用于本字段（长度变量按量纲拒收）。 */
  draftAngleExpression?: string;
  /** v1.53（ADR-0005 Phase 6）：结果体类型。缺省 SOLID（旧载荷逐字兼容）；
   * THIN=薄壁拉伸——沿闭合轮廓边界建等壁厚带（含孔面域=外环带+孔壁带）；
   * 单侧向内壁厚（v1.54 增 `thinMidPlane` 双侧居中）。SURFACE 未实现。 */
  bodyType?: "SOLID" | "THIN";
  /** v1.53：薄壁厚度（mm，>0，须小于轮廓可偏置范围）；仅 bodyType=THIN 合法。
   * 第二厚度/非对称双侧仍未实现。 */
  thinThicknessMm?: number;
  /** v1.74（ADR-0020 S4c）：薄壁厚度表达式（物化 `thinThicknessMm`）。
   *  - 仅 bodyType=THIN 合法（不适用时显式拒收）；
   *  - length（求值结果必须为有限正数）；`thinThicknessMm` 保持物化快照。 */
  thinThicknessExpression?: string;
  /** v1.55（ADR-0005 Phase 6 增补）：薄壁中间平面——厚度以草图边界为中心向两侧各
   * `thinThicknessMm/2`；缺省 false=单侧向内。仅 bodyType=THIN 合法；与 symmetric
   * （深度对称）无关且可共存，但本切片仍禁止 THIN+symmetric 的其他语义组合。
   * 孔壁带同构（孔边界向孔内/材料各半），偏置退化诚实 status=1。 */
  thinMidPlane?: boolean;
}

/**
 * body 引用（B6 M-A3.1 v1.15）：bodyKey = body 元素（LubanCAD.BodySolid）的 ECInstanceId。
 * 元素 id 在冷重开/原生 undo/redo 下稳定；硬删除后不复用（生命周期走软删除保 id）。
 * 本版只作为契约形状（body boolean/显式 bodyRef 输入在后续里程碑接线）。
 */
export interface BodyRef {
  bodyKey: string;
  /** v1.88（ADR-MAP-16）：v2 持久 body 身份（canonical `BodyId`）。
   *  `refVersion:2` 时 `bodyId` 是权威身份；`bodyKey` 只作过渡期 legacy 定位句柄，
   *  不得再当持久身份。缺省两者 = 旧载荷，逐字兼容。 */
  bodyId?: BodyId;
  /** v1.88：v2 身份判别；与 `bodyId` 成对出现（服务端校验）。 */
  refVersion?: 2;
}

/**
 * body 读面（B6 M-A3.1 v1.15，`getBodies` 条目）：
 * - `bodyKey`：body 元素 id（同 BodyRef）；
 * - `name`：生命周期名称（服务端 marker；旧库缺省=元素 userLabel）；
 * - `active`：false = 已被消费/软删除（元素与 id 保留，几何保留；不可作写目标）；
 * - `sourceFeatureId`：驱动该 body 的唯一特征（无源/消费态省略）；
 * - `authored`：生命周期托管 body（直改副本/orphan 不在读面）。
 */
/** v1.19：body 质量属性（只读；Tutorial 2 几何金标验收）。
 * 单位随 iModel 世界系（当前栈内部=mm 口径由调用方/显示层换算）；volume=体积，
 * centroid=体积质心，surfaceArea 可选（内核面面积和）。 */
export interface MassPropertiesDto {
  bodyKey: string;
  volume: number;
  centroid: { x: number; y: number; z: number };
  surfaceArea?: number;
}
export interface BodyInfo {
  bodyKey: string;
  /** v1.88（ADR-MAP-16）：v2 持久 body 身份；缺省=旧后端/旧文档（legacy bodyKey 读面）。 */
  bodyId?: BodyId;
  /** v1.88：v2 零件身份（composite part 也用它；`PartRef` ≠ `BodyRef`）。 */
  partId?: PartId;
  /** v1.88：v2 身份判别；与 `bodyId` 成对出现。 */
  refVersion?: 2;
  name?: string;
  active: boolean;
  sourceFeatureId?: string;
  authored?: boolean;
}

/**
 * Part Studio 注册表条目（B-model P2.2 v1.18；P2.3/P2.4 页签消费）。
 * - `id`：注册表创建的 scope id 是 UUID；P1 spike 遗留的 metadata-less 分区沿用其标签后缀
 *   （如 `ps-1`），列表以 `name=id` 呈现，保证旧 e2e/直连 RPC 可继续寻址。
 * - `name`：用户可见名称（创建/重命名时 trim，非空且 ≤120 字符）。
 * - `order`：创建序（注册表创建从 1 递增；无元数据的 P1 标签按 0 呈现）。
 * - `defModelId`/`physModelId`：该 scope 的 def/phys model 的 ECInstanceId（字符串）。
 *   **B-model P2.4 半图扩展**：`listPartStudios` 对「只有 def 分区、缺 phys model」的
 *   degraded scope 返回 `physModelId === ''`（name=id、order 0；其余字段照常）——UI 以空
 *   phys 为唯一判据显示「损坏的 Part Studio」恢复/删除入口，**绝不可当作可打开 scope**
 *   （open 需完整 scope；rename 对该 scope 服务端拒收；删除不受最后一个完整 scope 守卫阻断）。
 */
export interface PartStudioInfo {
  id: string;
  name: string;
  order: number;
  defModelId: string;
  physModelId: string;
}

/**
 * body boolean 参数（B6 M-A4.1 v1.16）：以 body（而非上游链）为操作对象——target 体与 tool 体
 * 经 `BodyRef`（bodyKey=`getBodies[].bodyKey`）寻址，运算结果写回 target（目标链尾）。
 * - `targets`：v1 **恰 1 个**（语料也只有 0/1 target；多 target 服务端诚实拒收）。
 * - `tools`：≥1；v1 全部按 bodyKey 升序作为 kernel tools（target 恒在前）。
 * - `operation`：`unite | subtract | intersect`；三操作均由内核执行
 *   （`intersect` = 内核 Intersect；2026-11-07 起不再拒收）
 *   （与 B1「相交页签禁用」同口径，不做静默降级）。
 * - `keepTools`：false=成功后 tools 软删除（`active=false`，元素/几何/id 保留，可撤销）；
 *   true=tools 保留为独立 body。**失败（内核/空结果/缓存缺失）一律不消费**，target 保留最后几何。
 * - 结构语义键：`updateParams` 不得改本 params（targets/tools/operation 变更需删除特征后重建）；
 *   服务端 apply+preview 同文案拒收。
 * - v1 约束：targets∩tools=∅、无重复 bodyKey、全部 body 必须 authored/active/有唯一源特征。
 */
export interface BooleanBodiesParams {
  targets: BodyRef[];
  tools: BodyRef[];
  operation: "unite" | "subtract" | "intersect";
  keepTools: boolean;
}

/**
 * 布尔草图驱动参数（M7 v1.10）：草图面域作工具体，与上游特征输出布尔。
 * - `sketchId`：草图元素 id；`profile` 键**不得同时出现**（内联 profile 旧路径与草图驱动
 *   两形态互斥——Registry zod superRefine 拒收，无静默优先级）。
 * - `regions`/`regionIndex`：面域选择（SketchDto.regions 下标，面积降序；语义与
 *   ExtrudeParams 同锚：regions 多选优先、regionIndex 为单面域简写，两键同给拒收；
 *   两键皆缺省=[0]=最大面域）。
 * - `distance`：工具体拉伸距离（正值）；工具体=草画面域沿草图法向扫掠 distance。
 * - `operation`：布尔运算——必须与特征类型名一致（booleanAdd⇔`unite`、
 *   booleanSubtract⇔`subtract`；服务端 zod 一致性拒收，类型名即真源）。
 * 求值通道与 extrude 草图驱动同源（FeatureEngine sketchId 消费口），差异只在末步
 * operation=Unite/Subtract（注册表 booleanOp）。UI 的布尔作用域页签映射：加入→booleanAdd、
 * 移除→booleanSubtract（相交无后端类型，M7 首版不支持）。
 */
export interface BooleanParams {
  sketchId: string;
  /** @deprecated M7 v1.10 起降级为单面域简写（与 ExtrudeParams.regionIndex 同口径）：多面域用
   * `regions`，两键同给由 zod 拒收（无静默优先级）。 */
  regionIndex?: number;
  regions?: number[];
  /** v1.90（C3 regionRefs additive，default off）：v2 草图行的持久面域选择。
   * 草图驱动布尔与 extrude/revolve 共用同一 profile materializer，语义完全一致：
   * 严格 `RegionRefV2`（scope/sketchId/regionId/signature/sketchRevision/designHash/
   * paramsVersion:2 全 pin）、与 legacy `regions`/`regionIndex` 互斥、非空/上限 256/
   * regionId 唯一/同一 sketch pins；仅 `paramsVersion=2` 草图行合法；缺省=全部
   * stored regions。严格解析见 shared `validateBooleanRegionRefsV2`。 */
  regionRefs?: readonly RegionRefV2[];
  distance: number;
  operation: "unite" | "subtract";
}

/**
 * loft 放样参数（B2 v1.11；v1.69 多截面切片）：≥2 个草图截面沿世界系放样成单一实体。
 * - `sketchIds`：**至少两张**草图元素 id 的有序数组（数组序=截面顺序；单草图/同草图重复
 *   由服务端 zod 拒收——放样至少需要两个截面）。内核 BRepGeometryOperation.Loft 原生接收
 *   N 个 profile（entryArray 逐节），多截面无需新内核通道。
 * - `sections`：保留键（分段数）——求值不消费（无 guides/端条件，见下）；形态校验
 *   只做正整数，未来扩「多段插值」时启用。
 * - `bodyType`：首版只产实体（`'SOLID'`；曲面/薄壁放样不在此契约内）。
 * 求值语义（服务端）：每张草图取最大面域（regions[0]）外环，经草图 plane 变换到世界系，
 * 全部 Loop 按序作 entryArray 送 BRepGeometryOperation.Loft；有上游时与上游 Unite（ADD
 * 语义，同 revolve），单 body 写回。截面须平行（守卫，内核裁决兜底）。
 */
export interface LoftParams {
  /** Legacy 有序截面草图元素 id（≥2；与 `sectionRefs` **恰一**）。缺省=走既有
   *  最大面域 legacy 路径，语义逐字不变。v1.90 C3 起变为可选（仅为了让 v2 恰一
   *  形状可表达；legacy 载荷仍必须携带本键）。 */
  sketchIds?: string[];
  /** v1.90（C3 loft additive，default off）：**有序** v2 截面选择。
   *  - 每项严格 `RegionRefV2`（唯一 Region 引用 DTO）：canonical `sketchId`/`regionId`、
   *    fully-pinned `scope`、`sketchRevision`/`signature`/`designHash` 全 pin、
   *    `paramsVersion:2`；
   *  - ≥2、上限 `FEATURE_REGION_REFS_MAX_V2=256`、无稀疏数组；
   *  - `(sketchId, regionId)` 唯一；全部 ref 同一 fully-pinned scope（同一 Part Studio）；
   *    允许同一草图多个 region 作为不同截面（数组序=截面顺序）；
   *  - 与 legacy `sketchIds` 恰一（同给/都不给 = 稳定失败）；
   *  - 仅 `paramsVersion=2` 草图行合法（legacy 行引用由后端稳定拒收）；
   *  - 严格解析在 shared `v2-fields.ts`（`parseLoftSectionRefsV2`/
   *    `validateLoftSectionFieldsV2`）；后端消费受 `SKETCH_V2_FEATURE_CONSUME=off` 门控。 */
  sectionRefs?: readonly RegionRefV2[];
  sections?: number;
  bodyType: "SOLID";
  /** v1.86（ADR-2026-12-04-loft-sweep-new-body）：特征内布尔操作，缺省 `"add"`（旧载荷逐字兼容）。
   * - `"new"`：放样体写入**新建的独立 body**——不读/不并入上游，按 bodyKey/body count 可寻址，
   *   可作 booleanBodies 的目标/工具；无上游时直接建体（首体场景）。
   * - `"add"`：有上游时与上游 Unite（既有行为）；无上游时放样体直出。
   * - `"remove"`：从上游 Subtract（须有非空上游；无上游由 op 边界在 txn 前拒收，冷重建/
   *   绕过 op 边界的求值以 status=1 诚实失败，不静默回退 add/new）。
   * 结构键：`updateParams` 不得翻转本键（改操作需删除特征后重建）。
   * loft 不接受 `mergeScope`/`newBody`/旧别名；后端 zod 严格原始键守卫拒收一切未知键。
   * shared 仅类型级契约（无运行时 zod）；后端 zod 为运行时权威。 */
  operation?: "new" | "add" | "remove";
}

/**
 * sweep 世界系路径点（v1.87，ADR-2026-12-04-sweep-path-frenet §2.2）：毫米。
 * 三坐标均为有限数（NaN/Infinity 由后端 zod 运行时拒收）。
 */
/**
 * v1.90（C3 sweep additive，default off）：v2 路径直线实体的稳定引用。
 * `sketchId` 是 v2 设计的 canonical `lbid_` 草图身份；`entityId` 是该草图内
 * canonical line 实体身份。只允许用于 `paramsVersion=2` 路径草图行，且
 * `sketchId` 必须与 legacy `pathSketchId`（草图元素 id）解析出的严格设计
 * sketchId 一致；legacy 行携带由后端稳定拒收。
 */
export interface SweepPathRefV2 {
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
}

export interface SweepPathPoint {
  x: number;
  y: number;
  z: number;
}

/**
 * sweep 世界系路径（v1.87，ADR-2026-12-04-sweep-path-frenet §2.2）——与旧 `pathSketchId`
 * 恰一（类型级 XOR 见 `SweepParams`；后端 zod superRefine 为运行时权威）。
 * 三 kind 判别：
 * - `polyline`：显式折线（近似路径，须走独立 fidelity gate）——2..4096 点；`closed` 缺省 false。
 * - `spline3d`：3D 样条——4..4096 点；`pointMode` 缺省 `"interpolate"`（CadQuery
 *   `Workplane.spline` 拟合点语义），`"control"` 表示点即控制点；无法构造时失败闭合，
 *   绝不静默降级为 polyline。
 * - `helix`：螺旋——`origin` 为第一站点（轴向起点）；`axis` 为非零轴向（服务端归一化）；
 *   `radius`/`pitch` > 0，`turns` (0, 4096]（pitch=每整圈轴向推进，turns 可小数，
 *   总高=pitch×turns）；`handedness` 右/左旋；`startDirection` 可选（非零且垂直于轴向，
 *   覆盖起始相位）。螺旋恒为开放路径（不接受 `closed`）。
 * 坐标为世界系毫米；点数/圈数上界（4096）是后端 zod 运行时强制的安全/性能边界
 * （ADR §7.1；shared 类型无法表达数值范围），真实语料线圈约 100 点、螺旋数十圈。
 * 路径解析/连续性/退化校验属 Phase 2 Task 2.4-2.6 的解析器，本契约只承载载荷形态。
 */
export type SweepPathSpec =
  | { kind: "polyline"; points: SweepPathPoint[]; closed?: boolean }
  | { kind: "spline3d"; points: SweepPathPoint[]; pointMode?: "interpolate" | "control"; closed?: boolean }
  | {
    kind: "helix"; origin: SweepPathPoint; axis: SweepPathPoint;
    radius: number; pitch: number; turns: number;
    handedness: "right" | "left"; startDirection?: SweepPathPoint;
  };

/** sweep 旧路径形态：`pathSketchId`（路径草图）——与 `path` 恰一（v1.87 类型级 XOR）。 */
export interface SweepParamsBySketch {
  /** 轮廓草图元素 id（结构引用；首版 legacy 取最大面域外环）。 */
  profileSketchId: string;
  /** 路径草图元素 id（结构引用；首版 legacy 路径草图须恰为一条直线）。 */
  pathSketchId: string;
  /** v1.90（C3 sweep additive，default off）：v2 轮廓草图的单闭合面域选择。
   *  - **恰 1 项**严格 `RegionRefV2`（全 pin + `paramsVersion:2`；单闭合面域语义）；
   *  - 仅 v2 轮廓草图合法；legacy 轮廓草图携带由后端稳定拒收（legacy 无面域选择键，
   *    不存在与 legacy 字段的互斥对）；
   *  - 缺省且轮廓为 v2 行 = 后端稳定拒收（v2 sweep 不能默认最大面域）；
   *  - 严格解析在 shared `v2-fields.ts`（`validateSweepProfileRegionRefsV2`）。 */
  profileRegionRefs?: readonly RegionRefV2[];
  /** v1.90（C3 sweep additive，default off）：v2 路径草图内的稳定 line 实体引用
   *  （`{sketchId, entityId}` canonical `lbid_`）。仅 v2 路径草图合法；legacy 路径
   *  草图或 v2 行缺本键 = 后端稳定拒收。与 legacy `pathSketchId` 的一致性/代际为
   *  后端/数据检查（wire-shape 只校验 ID 形状）。严格解析在 shared `v2-fields.ts`
   *  （`parseSweepPathRefV2`/`validateSweepPathRefFieldsV2`）。 */
  pathRefV2?: SweepPathRefV2;
  /** 本形态不得携带 `path`（编译期禁止；后端 zod superRefine 运行时拒收 both-present）。 */
  path?: never;
  bodyType: "SOLID";
  /** v1.87（ADR-2026-12-04-loft-sweep-new-body）：特征内布尔操作，缺省 `"add"`（旧载荷逐字兼容）。
   * 语义见 `SweepParams` 共同注（new/add/remove；结构键不可经 updateParams 翻转）。 */
  operation?: "new" | "add" | "remove";
  /** v1.87 Task 2.6（ADR-2026-12-04-sweep-path-frenet §2.5）：Frenet 帧请求；
   * 缺省 `true`（旧载荷按 true 解释）。`false`=CadQuery/OCCT 的修正 Frenet（固定参考）
   * 帧。两种模式均由产品侧帧保真门（`tolFrameAngleRad=1e-3`、
   * `tolLateralMm=max(1e-3,epsilon)`）校验，超限诚实失败闭合
   * （`residual:frenet_approximation_rejected`），绝不静默忽略；值参数，可经
   * `updateParams` 切换。 */
  isFrenet?: boolean;
}

/** sweep 新路径形态：世界系 `path`——与 `pathSketchId` 恰一（v1.87 类型级 XOR）。 */
export interface SweepParamsByPath {
  profileSketchId: string;
  /** 本形态不得携带 `pathSketchId`（编译期禁止；后端 zod superRefine 运行时拒收 both-present）。 */
  pathSketchId?: never;
  /** v1.90（C3 sweep additive，default off）：v2 轮廓草图的单闭合面域选择；
   * 语义与 `SweepParamsBySketch.profileRegionRefs` 相同，两种路径形态通用。 */
  profileRegionRefs?: readonly RegionRefV2[];
  /** 世界系路径形态不携带 sketch 路径引用（编译期禁止）。 */
  pathRefV2?: never;
  path: SweepPathSpec;
  bodyType: "SOLID";
  /** v1.87（ADR-2026-12-04-loft-sweep-new-body）：特征内布尔操作，缺省 `"add"`（旧载荷逐字兼容）。
   * 语义见 `SweepParams` 共同注（new/add/remove；结构键不可经 updateParams 翻转）。 */
  operation?: "new" | "add" | "remove";
  /** v1.87 Task 2.6（ADR-2026-12-04-sweep-path-frenet §2.5）：Frenet 帧请求；
   * 缺省 `true`（旧载荷按 true 解释）。`false`=CadQuery/OCCT 的修正 Frenet（固定参考）
   * 帧。两种模式均由产品侧帧保真门（`tolFrameAngleRad=1e-3`、
   * `tolLateralMm=max(1e-3,epsilon)`）校验，超限诚实失败闭合
   * （`residual:frenet_approximation_rejected`），绝不静默忽略；值参数，可经
   * `updateParams` 切换。 */
  isFrenet?: boolean;
}

/**
 * sweep 扫掠参数（B3 v1.12；v1.87 path 契约）：单闭合轮廓沿单条路径扫掠成单一实体。
 * - `profileSketchId`：轮廓草图——首版取该草图最大面域（regions[0]）外环；含孔截面
 *   诚实拒收（同 loft 首版口径，不做静默丢孔降级）。
 * - 路径二形态**恰一**（v1.87，ADR-2026-12-04-sweep-path-frenet）：
 *   - 旧 `pathSketchId`：路径草图——首版**曲线实体恰为一条直线**（含圆/弧/多段/闭合均拒收）
 *     且长度非零、**方向须沿轮廓平面法向有非零投影**（路径落于轮廓平面内=退化扫掠，内核
 *     会退化出零体积 sheet）——服务端 op 边界 txn 之前拒收，文案见
 *     SketchRegions.resolveSweepPathForProfile；一般倾斜/斜交直线路径合法。旧载荷逐字兼容。
 *   - 新 `path`：世界系 `SweepPathSpec`（polyline/spline3d/helix）——3D 路径（164 spline3d /
 *     45 helix）与显式 polyline 回退形态；解析器属 Phase 2 Task 2.4-2.6。
 *   `pathSketchId` 与 `path` 同时携带/同时缺席均由**后端 zod superRefine**在 txn 之前拒收；
 *   shared 只提供类型级 XOR（`SweepParamsBySketch | SweepParamsByPath`），不声称运行时校验。
 * - `bodyType`：首版只产实体（`'SOLID'`；曲面/薄壁扫掠不在此契约内）。
 * - `isFrenet`：v1.87 Task 2.6 帧模式（缺省 true；两形态通用）；见两形态接口注。
 * 求值语义（服务端）：轮廓外环经草图 plane 变换到世界系、路径经其草图 plane（旧形态）或
 * 世界系 `path`（新形态）解析，作条目送 BRepGeometryOperation.Sweep=8；随后按 `operation`
 * （v1.87 起，缺省 add）并入/去除上游：new=独立新体（不并上游），add=有上游时 Unite
 * （既有行为），remove=从上游 Subtract（须有上游）。
 * 结构引用：`profileSketchId`/`pathSketchId`/`path` 均不可经 `updateParams` 更换（含跨形态
 * 切换；变更唯一入口=删除特征后重建）。首版范围裁决（B3 控制器）：无 twist/scale/lock/guides；
 * 旧形态 profile 与 path 不得是同一草图（同 id 由 zod 拒收；不同草图但同/平行平面的面内路径
 * 另由方向守卫拒收，两处文案不混用）。
 * sweep 不接受 `mergeScope`/`newBody`/旧别名；后端 zod 严格原始键守卫拒收一切未知键。
 */
export type SweepParams = SweepParamsBySketch | SweepParamsByPath;

/**
 * twistExtrude 扭转拉伸参数（v1.88，ADR-0026 §2.2-2.3；Phase 3 Task 3.2）。
 * 单个草图面域（可含孔）沿 **草图平面原点沿法向的直线路径** 拉伸 `distance`，并在拉伸
 * 过程中绕该轴按 `twistAngleDeg` 扭转（CadQuery `twistExtrude` 语义；右手正向、符号保留、
 * `|angle|` 可超 360°，产品上限 2160°=720 个 3° 站位，超限 fail closed）。
 * - `sketchId`：轮廓草图元素 id（面域经 `regions`/`regionIndex` 选择，缺省 `[0]` 最大面域）。
 * - `regions`：多面域下标数组；`regionIndex`：单面域简写（deprecated，与 `regions` 互斥，
 *   后端 zod superRefine 运行时拒收同给）。
 * - `distance`：沿草图平面法向的拉伸长度（mm，>0；不支持反向/双向/sheet）。
 * - `twistAngleDeg`：扭转角（**度**；有限数，符号保留，0=无扭转）。后端换算为弧度经
 *   op29 `SweepPath.twistAngle` 传入；不静默 clamp 到 ±360。
 * - `combine`：`"new" | "add" | "remove"`，**缺省 `"new"`**（156 首体语义）：
 *   `new`=独立新 body（不读/不并入上游）；`add`=与上游 Unite（须有上游）；`remove`=从
 *   上游 Subtract（须有上游）。结构键：`updateParams` 不得翻转（删除特征后重建）。
 * 本类型仅产 SOLID；不做 sheet/thin/双向/scale/lockDirection/alignParallel，不接受
 * `mergeScope`/`newBody`/旧别名（后端 zod 严格原始键守卫拒收一切未知键）。
 */
export interface TwistExtrudeParams {
  sketchId: string;
  /** 多面域选择（SketchDto.regions 下标，面积降序）；与 `regionIndex` 互斥，缺省 `[0]`。 */
  regions?: number[];
  /** @deprecated 单面域简写（与 `regions` 互斥；缺省 `[0]`=最大面域）。 */
  regionIndex?: number;
  /** 沿草图平面法向的拉伸长度（mm，>0）。 */
  distance: number;
  /** 扭转角（**度**制，有限数，符号保留；0=无扭转；产品上限 |angle| ≤ 2160=720 个 3° 站位，超限由后端 fail closed，不静默 clamp 到 ±360）。 */
  twistAngleDeg: number;
  /** 特征内布尔操作，缺省 `"new"`（独立新体）；add/remove 须有上游。 */
  combine?: "new" | "add" | "remove";
}

/**
 * mirror 平面镜像参数（B4 v1.13）：整条上游体按**世界平面**反射后与上游 Unite（保留原体）。
 * - `plane`：`'XY' | 'YZ' | 'XZ'`——过世界原点的三个主平面（XY: z=0、YZ: x=0、XZ: y=0）。
 *   首版**不支持任意面/基准面引用**（不做草图面/面拾取寻址）。
 * - `keepOriginal`：字面量 `true`——镜像体与上游原体 Unite（保留原体）。首版不提供
 *   「仅镜像体」形态（镜像体自身带负体积/内翻法向，必须与正向前体并集由内核归正——
 *   求值层次序钉死「原体在前、镜像体在后」，反序会使并集体整体内翻）。
 * 求值语义（服务端）：上游 entryArray 的每个 BRep 条目以反射变换（负行列式）重写
 * entityTransform（ElementGeometry.toBRep → 组合反射 → fromBRep），再
 * `BRepGeometryOperation.Unite=0` 与上游并集；无上游/含非 BRep displayable 几何由
 * 服务端诚实拒收（不做静默降级）。特征名 `mirror`。
 */
/** v1.37（ADR-0011 切片 1）：任意世界平面（origin 在平面上；normal 非零，服务端归一化）。 */
export interface MirrorPlaneLine {
  origin: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

/**
 * 镜像参数。`plane`（世界基准面）、`planeLine`（任意世界平面）与
 * `faceRef`（v1.41 持久面引用，按该面所在平面反射）**恰一**：
 * v1.37 起 plane 可缺省；三者同给/都不给由服务端 zod 拒收（无静默优先级）。
 * `faceRef` 的面必须是上游目标体上的平面面；非平面/多面片/解析失败诚实拒收。
 * `keepOriginal` 首版恒 true（保留原体并与镜像体 Unite）。
 */
export interface MirrorParams {
  plane?: "XY" | "YZ" | "XZ";
  planeLine?: MirrorPlaneLine;
  faceRef?: LubanTopologyId;
  /** v1.88（ADR-MAP-16）：镜像平面的 v2 面身份（canonical `FaceRefV2`）。与
   *  plane/planeLine/faceRef 同属「恰一」来源；`faceRefV2` 在场时不得同时给 legacy
   *  `faceRef`（服务端拒收，不静默优先级）。 */
  faceRefV2?: FaceRefV2;
  keepOriginal: true;
  /** v1.48（ADR-0011 切片 2c）：镜像体与上游体的布尔组合——unite（缺省，加入）/
   * subtract（移除）/ intersect（相交）。「新建」（独立体）需多体输出（ADR-0015），
   * 不在本切片；operation 缺省=unite 旧载荷逐字兼容。 */
  operation?: "unite" | "subtract" | "intersect";
}

/**
 * pattern PART/body 级阵列参数（B5 v1.14）：**整个上游体**复制 count 份（含原件）并
 * Union 成单一 body。
 * - `kind`：`'linear' | 'circular'`。
 * - `count`：实例总数（**含原件**），整数 2..1000（上限防误输入/裸 RPC 构造海量实例）。
 * - `spacing`：仅 linear（必填）——沿 `axis` 的实例间距（>0）；实例 k 位移 k*spacing。
 * - `angle`：仅 circular（必填）——度制总角 (0,360]；绕**世界 Z 过原点**，实例 k 角度
 *   k*step：**整周 360 → step=angle/count**（无重叠闭合）；**部分角 < 360 →
 *   step=angle/(count-1)**（首末实例夹住「总角度」；count=2 即 0 与 angle——与 Onshape
 *   PART circular pattern 的 count-includes-seed 语义对齐）。
 * - `axis`：世界轴 `'X'|'Y'|'Z'`；linear 三轴可选，circular 首版只 `'Z'`（**须显式
 *   'Z'**，其它值服务端 zod 拒收——不静默忽略）。
 * 两形态键集互斥：linear 不得携带 angle、circular 不得携带 spacing（同给即拒，无静默
 * 优先级）。首版**不支持 FEATURE pattern / 任意轴引用 / 曲线阵列 / per-instance 变换**；
 * 非 BRep/非实体上游由服务端诚实拒收。互不接触的实例并集为多 lump 单 body（合法产物）。
 */
export interface PatternParams {
  kind: "linear" | "circular";
  count: number;
  spacing?: number;
  angle?: number;
  axis: "X" | "Y" | "Z";
  /** v1.49（ADR-0007 切片 6）：居中线性阵列——count 为总实例数（含原件，须奇数），
   * 实例以 (k−(count−1)/2)·spacing 对称分布；circular 不支持 centered。 */
  centered?: boolean;
  /** v1.62（ADR-0007 切片 13）：线性阵列第二方向网格。count 含原件；
   *  仅 kind=linear 合法；两方向总实例 count×secondDirection.count ≤1000；
   *  centered 时第二方向 count 须奇数（与第一方向同语义）。 */
  secondDirection?: PatternSecondDirection;
  /** v1.63（ADR-0007 切片 14）：第一方向反向（仅 linear；沿 axis 负向平移）。 */
  oppositeDirection?: boolean;
  /** v1.76（ADR-0020 S6）：线性阵列第一方向间距表达式。
   *
   * - **仅 `kind="linear"` 适用**。写入/预览载荷**必须同时携带 `spacing` 占位键**（缺省时
   *   服务端 registry zod 直接拒收，不会进入表达式求值）；`spacing` 保持必填快照——无
   *   表达式时即设计值，有表达式时是后端在写入/变量变更时权威求值物化的值，冷重建/求值
   *   只消费它。**仅 `updateVariables` 的 stored-row 修复路径允许用表达式补全缺失的
   *   `spacing`**（不改写写入门禁）。circular 携带本键显式拒收（零变更，不静默忽略）。
   * - kind=`length`、结果须为有限正数（沿用 `spacing` 的 >0 schema）；变量类型门
   *   length/number/any（angle 变量拒收）；表达式长度上限 `MAX_EXPRESSION_LENGTH`。
   * - 求值/类型/上限错误 → 整 op 拒收零变更；无本键时后端不读变量表（既有行为不变）。
   * - 第二方向间距见 `PatternSecondDirection.spacingExpression`（S9 起为嵌套键而非本顶层键）；
   *   circular 总角度表达式见 `PatternParams.angleExpression`（v1.80 / S12）。
   * - web 提交形态：`{ spacing: 求值, spacingExpression: 原文 }`；纯数值提交删除本键。 */
  spacingExpression?: string;
  /** v1.80（ADR-0020 S12）：圆周阵列**总角度**表达式（设计意图；如 `"#ang"`）。
   *
   * - **仅 `kind="circular"` 适用**。写入/预览载荷**必须同时携带数值 `angle` 占位键**
   *   （circular 的 `angle` 本就由 registry zod 要求，缺省直接拒收，不会进入表达式求值）；
   *   `angle` 保持必填快照——无表达式时即设计值，有表达式时是后端在写入/变量变更时权威求值
   *   物化的值；冷重建/求值只消费它。linear 携带本键显式拒收（零变更，不静默忽略）。
   * - 目标 `angle` 是**度**（契约字段度制，`kind=angleDeg` 度值直接物化，不做弧度换算）；
   *   沿用 schema `0<angle≤360`，物化后 registry schema 复验（角度域/居中不适用等）。
   * - 变量类型门 angle/number/any（length 变量拒收）；结果须为有限数；表达式长度上限
   *   `MAX_EXPRESSION_LENGTH`；求值/类型/上限/域错误 → 整 op 拒收零变更；无本键时后端不读
   *   变量表。
   * - **实例数（count）表达式不在本契约**（live 对实例数输入失焦标红）——count 保持整数字面量。
   * - web 提交形态：`{ angle: 求值, angleExpression: 原文 }`；纯数值提交删除本键。 */
  angleExpression?: string;
}

/** v1.62：PART/body 线性阵列的第二方向（世界轴枚举，与第一方向同轴口径）。 */
export interface PatternSecondDirection {
  count: number;
  spacing?: number;
  centered?: boolean;
  axis: "X" | "Y" | "Z";
  /** v1.79（ADR-0020 S9）：第二方向间距表达式（设计意图；如 `"#width"`）。
   *
   * - **嵌套键**：与 `PatternParams.spacingExpression`（第一方向）同名但位于不同对象层级；
   *   后端按路径分别扫描/物化，两层可同时存在、互不覆盖。
   * - 目标 `secondDirection.spacing`（number，>0）；仅当 `secondDirection` 存在且 `spacing`
   *   为数值占位时适用——写入/预览载荷**必须在 `secondDirection` 内携带数值 `spacing`**
   *   （缺省时服务端 registry zod 直接拒收，不会进入表达式求值）；**stored-row 修复路径
   *   亦不合成 `secondDirection` 或 `spacing`**（`secondDirection` 不存在即无本键）。
   * - `spacing` 保持必填物化快照：无表达式时即设计值，有表达式时是后端在写入/变量变更时
   *   权威求值物化的值；冷重建/求值只消费它。物化保留 `count`/`centered`/`axis` 并走
   *   registry schema 复验（两方向总实例数 ≤1000 等）。
   * - kind=`length`、有限正数；变量类型门 length/number/any；表达式长度上限
   *   `MAX_EXPRESSION_LENGTH`；错误零变更；无表达式不读变量表。
   * - web 提交形态：`{ count, axis, spacing: 求值, spacingExpression: 原文, ... }`；
   *   关闭第二方向时整个 `secondDirection` 键（含本键）一并移除。 */
  spacingExpression?: string;
}

/** v1.34：featurePattern 的轴线段（世界坐标；方向须非零，服务端归一化）。 */
export interface PatternAxisLine {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
}

/**
 * v1.34（ADR-0007 第一切片）：**FEATURE pattern**——阵列某个上游特征产生的几何增量，
 * 而不是整个 body（区别于 `PatternParams` 的 PART/body 阵列）。
 *
 * - `sourceFeatureId`：同链上游特征（本地 featureId）。首版仅支持
 *   `extrude`/`revolve`/`hole` 且 operation 为 add/remove；NEW 源、fillet/chamfer 源、
 *   shell/mirror 源诚实拒收（增量语义不成立）。
 * - 增量 = 源特征求值前后缓存差集（add：after−before；remove：before−after），
 *   逐实例变换后按源操作 Unite/Subtract 回当前体——不重新求值源特征参数。
 * - `count`：实例总数（含原件），2..1000；`spacing` 仅 linear、`angle` 仅 circular
 *   （度制 (0,360]；整周 angle/count，部分角 angle/(count-1)，与 PatternParams 同口径）。
 * - `axis`：任意世界轴线段；linear 沿 direction 平移，circular 绕该轴旋转（右手定则）。
 * - v1.61（ADR-0007 切片 10）：`secondDirection`——linear 阵列第二方向网格；
 *   与第一方向同口径（count/spacing/axis/centered），两方向平移叠加；总实例数
 *   count×secondDirection.count ≤ 1000；circular 不支持第二方向。
 * - UI 无第二方向入口、无 per-instance skip；发布需 shared/后端双端同批。
 */
export interface FeaturePatternSecondDirection {
  /** 第二方向实例总数（含原件），2..1000；centered 时须为奇数。 */
  count: number;
  /** 第二方向间距（mm，>0）；linear 第二方向必填。 */
  spacing?: number;
  /** 第二方向世界轴线段；沿其 direction 平移（方向翻转由调用方取反 direction 表达）。 */
  axis: PatternAxisLine;
  /** 第二方向居中（偏移 (k-(count-1)/2)·spacing；count 须奇数）。 */
  centered?: boolean;
  /** v1.79（ADR-0020 S9）：第二方向间距表达式（物化 `secondDirection.spacing`）。
   *
   * 与 `PatternSecondDirection.spacingExpression` 同口径：嵌套键（与
   * `FeaturePatternParams.spacingExpression`（第一方向）不同层级，后端按路径分别物化）；
   * 目标 `secondDirection.spacing`（number，>0）；写入/预览载荷须在 `secondDirection`
   * 内携带数值 `spacing` 占位（缺省 registry zod 拒收），stored-row 不合成
   * `secondDirection`/`spacing`；物化保留 `count`/`centered`/`axis` 并复验两方向总实例数
   * ≤1000；kind=`length`、有限正数；变量类型门 length/number/any；长度上限
   * `MAX_EXPRESSION_LENGTH`；错误零变更；无表达式不读变量表。 */
  spacingExpression?: string;
}

export interface FeaturePatternParams {
  /** 单源（与 sourceFeatureIds 恰一；旧载荷兼容）。v1.59 起改可选。 */
  sourceFeatureId?: string;
  /** v1.59（ADR-0007 切片 9）：多源特征阵列——与 sourceFeatureId 恰一；
   * 逐源取几何增量、按同一实例变换阵列并按源操作应用（源限
   * extrude/revolve/hole 的 add/remove；NEW/intersect 诚实拒收）。 */
  sourceFeatureIds?: string[];
  kind: "linear" | "circular";
  count: number;
  spacing?: number;
  angle?: number;
  axis: PatternAxisLine;
  /** v1.49（ADR-0007 切片 6）：居中阵列。`count` 仍是**总实例数（含原件）**，
   * 实例沿轴以 `(k - (count-1)/2) · spacing` 对称分布；centered 时 count 必须为奇数。
   * Onshape 的「居中」实例数 N 为每侧含 seed，转换器按 `count = 2N-1` 映射。 */
  centered?: boolean;
  /** v1.61（ADR-0007 切片 10）：linear 第二方向；仅 kind=linear 合法。 */
  secondDirection?: FeaturePatternSecondDirection;
  /** v1.76（ADR-0020 S6）：FEATURE 线性阵列第一方向间距表达式。
   *
   * 与 `PatternParams.spacingExpression` 同口径：仅 `kind="linear"` 适用；写入/预览载荷
   * **必须同时携带 `spacing` 占位键**（缺省时 registry zod 直接拒收，不进入表达式求值；
   * **仅 `updateVariables` 的 stored-row 修复路径**允许表达式补全缺失的 `spacing`）；
   * 物化 `spacing` 必填快照；kind=`length`、>0；变量类型门 length/number/any；长度上限
   * `MAX_EXPRESSION_LENGTH`；circular 携带显式拒收、错误零变更；无表达式不读变量表。
   * 第二方向间距为嵌套键 `FeaturePatternSecondDirection.spacingExpression`（S9 起，
   * 与顶层同名但不同层级）；circular 总角度表达式见 `angleExpression`（v1.80 / S12）。 */
  spacingExpression?: string;
  /** v1.80（ADR-0020 S12）：FEATURE 圆周阵列**总角度**表达式。
   *
   * 与 `PatternParams.angleExpression` 同口径：仅 `kind="circular"` 适用（linear 携带显式
   * 拒收、错误零变更）；写入/预览载荷**必须同时携带数值 `angle` 占位键**（circular 的
   * `angle` 由 registry zod 要求，缺省先拒收；**stored-row 不合成**）；物化 `angle` 必填
   * 快照（度制，`kind=angleDeg` 度值直接物化）；沿用 schema `0<angle≤360`，物化后 registry
   * schema 复验；变量类型门 angle/number/any（length 变量拒收）；长度上限
   * `MAX_EXPRESSION_LENGTH`；无表达式不读变量表。**count 表达式不支持**（整数字面量）。 */
  angleExpression?: string;
}

/**
 * v1.47（ADR-0011 切片 3）：FEATURE mirror——镜像一个上游特征产生的几何增量，
 * 而不是整 body。语义与 featurePattern 的源增量一致（源须 extrude/revolve/hole 的
 * add/remove），镜像变换为任意世界平面反射（I − 2n̂n̂ᵀ + 2(o·n̂)n̂）。
 * `planeLine` 的 normal 须非零；面/基准面引用留后续切片。
 * v1.58（ADR-0011 切片 4）：`sourceFeatureIds` 多源——与 `sourceFeatureId` 恰一；
 * 逐源按顺序取几何增量、反射并应用源操作（add=Unite / remove=Subtract），
 * 等价于 Onshape 一个 FEATURE mirror 选中多个源特征（源集合仍限
 * extrude/revolve/hole 的 add/remove；NEW/intersect 诚实拒收）。
 */
export interface FeatureMirrorParams {
  /** 单源（与 sourceFeatureIds 恰一；旧载荷兼容）。 */
  sourceFeatureId?: string;
  /** v1.58：多源（非空、去重；与 sourceFeatureId 恰一）。 */
  sourceFeatureIds?: string[];
  planeLine: MirrorPlaneLine;
}

/**
 * v1.36（ADR-0010 切片 1）：**Transform**——目标 body 的刚体变换（平移/绕任意世界轴旋转）。
 * - `translation`/`rotation`/`scale` 至少提供一项；`rotation.angleDeg` 度制、右手定则，
 *   轴过 `axisOrigin`（缺省世界原点）；`scale` 均匀缩放（>0），以 `scaleOrigin`
 *   （缺省世界原点）为不动点；固定顺序：先缩放、再旋转、最后平移。
 * - `scaleOrigin` 仅在 `scale` 存在时合法；`scale=1` 单独出现=无操作拒收。
 * - `copy=true`：原件 + 变换副本 Unite（重叠合并；不接触=多 lump 单体）。
 * - v1.36 不做非均匀缩放/剪切、草图/面级变换；converter 映射/UI 未接（能力保持 gated）。
 */
export interface TransformParams {
  translation?: { x: number; y: number; z: number };
  rotation?: {
    axisOrigin?: { x: number; y: number; z: number };
    axisDirection: { x: number; y: number; z: number };
    angleDeg: number;
  };
  /** v1.38（ADR-0010 切片 2）：均匀缩放因子（>0；1=无缩放）。 */
  scale?: number;
  /** v1.45（ADR-0010 切片 3）：非均匀缩放各轴因子（均 >0；全域 1=无缩放）。
   * 与 `scale` 互斥；固定点仍用 `scaleOrigin`（缺省原点）。 */
  scaleAxes?: { x: number; y: number; z: number };
  /** v1.38：缩放的固定点（世界坐标；缺省原点）。scale/scaleAxes 存在时合法。 */
  scaleOrigin?: { x: number; y: number; z: number };
  copy?: boolean;
}

/**
 * v1.39（ADR-0012 切片 1）：**SplitPart 单侧世界平面切割**。
 * - `plane: "XY"|"YZ"|"XZ"`（法向 Z/Y/X）；`offsetMm` 沿法向偏移（缺省 0）；
 * - `keepSide: "positive"|"negative"` 保留平面正/负侧（Onshape keepBothSides=false 的
 *   单侧形态）；双侧（双 body 输出）不在本切片，服务端诚实拒收。
 * - 首版无 UI/converter 映射；能力 gated。
 */
export interface SplitPartParams {
  plane: "XY" | "YZ" | "XZ";
  offsetMm?: number;
  keepSide: "positive" | "negative";
}

/**
 * v1.42（ADR-0014 切片 1）：moveFace 面偏移参数。
 * - `faces`：目标体持久面引用（`resolveFaceRef` 产物；≥1，服务端逐引用解析，
 *   面分裂碎片全部入集）；
 * - `distanceMm`：沿各面外法向的偏移距离（正=外扩、负=内缩，0 拒收）；
 *   首版单一距离广播到全部选中面，逐面不同距离留切片 2。
 * 非平面面/封闭实体/内核拒绝等由内核裁决，失败诚实转 status=1（不假成功）。
 */
/**
 * v1.82（ADR-0021 / AX-01）：独立拔模特征（TaperFaces）。
 *
 * 面集相对 `neutralFace` 沿 `pullDirection` 轴拔模 `angleDeg` 度；中性面必须
 * 是上游目标体上的平面面。`faces`/`neutralFace` 为持久拓扑 id；`bodyId` 用于
 * 作用域校验。角度域 0<|angle|<89（ACIS -90°..+90° 契约）；`addStep` 缺省 true。
 * 失败（失效面/非平面中性面/零角度/内核无回包）status=1 且零变更。
 */
export interface DraftParams {
  bodyId: string;
  faces: LubanTopologyId[];
  /** v1.88（ADR-MAP-16）：与 `faces` 等长、同序的 v2 面身份（canonical `FaceRefV2`）。 */
  faceRefsV2?: FaceRefV2[];
  neutralFace: LubanTopologyId;
  /** v1.88：中性面的 v2 面身份（canonical `FaceRefV2`）；与 `neutralFace` 双读。 */
  neutralFaceRefV2?: FaceRefV2;
  pullDirection: "X" | "Y" | "Z";
  angleDeg: number;
  addStep?: boolean;
}

export interface MoveFaceParams {
  faces: LubanTopologyId[];
  /** v1.88（ADR-MAP-16）：与 `faces` 等长、同序的 v2 面身份（canonical `FaceRefV2`）。
   *  与 legacy `faces` 双读；v2 在场时以 v2 为准，长度不匹配/失效 fail-closed。 */
  faceRefsV2?: FaceRefV2[];
  /** 单一距离广播到全部选中面（与 distancesMm 互斥）。 */
  distanceMm?: number;
  /** v1.46：逐面距离（长度必须等于 faces；与 distanceMm 互斥；各值非零有限）。 */
  distancesMm?: number[];
}

/** 内核持久拓扑 id（面语义；op31-34 的 TS 形状，EditBuiltInCommand.ts:418-424） */
export interface LubanTopologyId { nodeId: number; entityId: number }

/**
 * v1.33（ADR-0006 切片 D）：face-extrude/imprint-face 参数。
 *
 * 与 `ExtrudeParams` 的差异仅在轮廓来源：本类型取既有 body 的**持久面引用**
 * （`resolveFaceRef` 产物）作为轮廓环，沿该面法向拉伸；面边界环由后端
 * SolidModeling 命令 `getSubEntityGeometry` 读取（spike 2026-11-06：返回
 * Loop/ParityRegion 世界坐标曲线）。不回写 native geometry stream。
 *
 * - `bodyId`：面所属 body 的 BIS 元素 id（`getBodies.bodyKey`）；
 * - `faceRef`：跨重建稳定的面拓扑 id；
 * - `operation`：首版 add/remove/intersect（NEW 面源自既有体，诚实拒收）；
 * - `endBound`：blind（须 `depthMm>0`）/ throughAll（按上游体范围）；
 * - `direction`：相对面法向；缺省 forward；
 * - `secondDirection`：复用 extrude 同形，首版仅 blind；
 * - `mergeScope`：多体目标（与 ExtrudeParams.mergeScope 同语义）。
 *
 * v1.64（ADR-0016 切片 A1）：新增可选 `startOffsetMm` / `draftAngleDeg` /
 * `draftPullDirection`——轮廓仍取**起始面边界**，偏移以面为基准（不是草图平面），
 * 拔模中性面=选中的起始/profile 面。A1 是语义接线（面轮廓/偏移/拔模参数），
 * 拔模构造复用既有“远端整环偏置 + Loft”，**不宣称**解析线/弧锥面边或 oracle 20/20；
 * 旧载荷（无新键）逐字兼容。
 *
 * 非平面面、零/多环歧义、面引用失效由服务端在 txn 前诚实拒收，不静默降级。
 */
/**
 * v1.66（ADR-0006 切片 D2）：实体面单线 imprint 切分。
 *
 * 语义：将一个**开放直线段**（模型世界 mm）投影到所选平面面，沿该直线把面
 * 边界切成两侧，取 `keepSide` 一侧作为 `faceExtrude` 的起始轮廓。直线必须
 * 落在面平面上（求值容差 0.05 mm）；首切片仅直线、面环仅直线段，且切分线
 * 穿过孔环时诚实失败。`left`/`right` 是**面参数平面**内有向线的左/右侧
 * （面法向为 +Z）。
 */
export interface FaceExtrudeSplitLine {
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
  keepSide: "left" | "right";
  /** v1.66：**世界模型坐标**中位于所需一侧的参考点（可选）。提供时服务端以该点
   *  相对有向线的符号决定保留侧，避免面参数平面 xDir/法向朝向未知导致 left/right
   *  翻转歧义；缺省时才用 keepSide（面参数平面内）。 */
  keepPoint?: { x: number; y: number; z: number };
  /** v1.66：切分区域语义。`material`=所选面被直线切出的材料侧（缺省，旧载荷
   *  逐字兼容）；`void`=所选面凸包内、面之外的**空腔**侧（Intro Part 5 Extrude 3
   *  用单线补凹口：线在面外、两端落在面边界，切出凹口三角）。 */
  region?: "material" | "void";
}

export interface FaceExtrudeParams {
  bodyId: string;
  /** 面引用；`noOpEvidence`（源已验证零几何变化）时可为空，求值器不解析。 */
  faceRef?: LubanTopologyId;
  /** v1.88（ADR-MAP-16）：轮廓面的 v2 身份（canonical `FaceRefV2`）。与 `faceRef`
   *  双读；v2 在场时以 v2 为准，失效 fail-closed。 */
  faceRefV2?: FaceRefV2;
  operation: "add" | "remove" | "intersect";
  endBound: Extract<ExtrudeEndBound, "blind" | "throughAll">;
  depthMm?: number;
  direction?: ExtrudeDirection;
  secondDirection?: ExtrudeSecondDirection;
  mergeScope?: BodyRef[];
  /** v1.64（ADR-0016）：起始轮廓沿**有效拉伸方向**相对起始面的平移（mm，有限；
   *  缺省 0 = 面原位）。正=沿 direction 前进，负=反向；`depthMm` 从平移后的
   *  起始平面起算。Bumper S11：startOffset=0（25 mm 默认未使用；面 z=40、
   *  depth 40 → 顶面 z=80）。首版与 secondDirection 互斥。 */
  startOffsetMm?: number;
  /** v1.64（ADR-0016）：侧壁拔模角（度制，有限，0<|angle|<89）。S9：中性面=
   *  选中的起始/profile 面；10° 从 pull direction 量起；`draftPullDirection=true`
   *  收窄；δ=depth·tan(angle)。首版仅 endBound=blind，且与 secondDirection 互斥。 */
  draftAngleDeg?: number;
  /** v1.64（ADR-0016）：翻转拔模符号（Onshape「反向」）；仅与 draftAngleDeg 成对。 */
  draftPullDirection?: boolean;
  /** v1.66（ADR-0006 D2）：开放直线把平面面切成两侧后取一侧作为起始轮廓。
   *  缺省=整面（旧载荷逐字不变）。 */
  splitByLine?: FaceExtrudeSplitLine;
  /** v1.67（ADR-0006 D2 扩展）：**源已验证零几何变化**的 no-op remove。
   *  仅 `operation="remove"` 合法；非空证据串说明来源（如 bodydetails
   *  before/after 完全一致）。求值器只做 body 作用域校验并原样透传上游，
   *  不构造工具、不调用内核；不是失败兜底，也不能用于未验证的静默 no-op。 */
  noOpEvidence?: string;
}

/**
 * 边引用 = 边自身持久拓扑 id 单引用（M6-d v1.9 纯换，面对对退役）。
 * `edge` = op31 topologyIdFromSubEntity 对**边子实体**回的边自身 id（创建即赋号，布尔分裂
 * 子边继承同 id）；求值端 op36 edgesFromOwnId 按 id 直寻缓存边子实体——分裂片同 id 集合
 * 多持，全部入 blend 集（裂片随形全倒角语义，M6-d T1 裁决）。旧面对形态 `{faceA,faceB}`
 * 自 v1.9 起不兼容（服务端 zod 诚实拒收，不做静默转换）。
 */
export interface FilletEdgeRef {
  edge: LubanTopologyId;
  /** v1.65（ADR-0015 B6.1）：多目标 fillet/chamfer 的边归属 bodyKey（getBodies[].bodyKey）。
   *  单目标旧载荷省略；多目标载荷必须逐边给出，禁止按边 id 在多个 body 间猜。 */
  bodyKey?: string;
  /** v1.88（ADR-MAP-16）：边的 v2 身份（canonical `EdgeRefV2`；ID-only + pinned scope，
   *  bodyId 已含在其中）。与 `edge` 双读；v2 在场时以 v2 为准，失效 fail-closed。 */
  edgeRefV2?: EdgeRefV2;
}

export interface FilletParams {
  radius: number;
  /** v1.74（ADR-0020 S4c）：圆角半径表达式（设计意图；如 `"#r * 2"`）。
   *  - 后端写/预览/变量传播用变量表 + shared 求值器求值并物化 `radius`；
   *  - length（求值结果必须为有限正数）；`radius` 保持必填物化快照；
   *  - 仅 length/number/any 类型变量可用于本字段；错误零变更。 */
  radiusExpression?: string;
  propagateSmooth: boolean;
  edges: FilletEdgeRef[];
}

/**
 * chamfer 参数（RW2-T6）：倒角模式 + 一/双倒角值 + 邻面对边引用集。
 * mode = 内核 ChamferMode 枚举（editor/common EditorBuiltInIpc.ts）：0=Ranges / 1=Length /
 * 2=Distances / 3=DistanceAngle / 4=AngleDistance；值语义随 mode（Length 只用 values1；
 * Distances=values1/values2 双距离；DistanceAngle=values1 距离+values2 弧度角；
 * AngleDistance 反之）。values 允许标量（全部边同值）或等长于边集的数组（逐边值）——
 * 服务端求值器一律展开为等长数组喂内核（native 标量广播契约经 blendEdges 探针证伪不可信）。
 * edges 寻址与 fillet 完全同构（M6-d v1.9 起 FilletEdgeRef=边自身持久 id 单引用，同批纯换）。
 */
export interface ChamferParams {
  mode: number;
  propagateSmooth: boolean;
  edges: FilletEdgeRef[];
  values1: number | number[];
  /** v1.77（ADR-0020 S7）：倒角值 1 表达式（设计意图；如 `"#width / 2"`）。
   *  - 仅 mode 1（Length）/2（Distances，含 UI 等距离）/3（DistanceAngle）合法；mode 0（Ranges）/
   *    4（AngleDistance）携带**显式拒收**（零变更），不静默忽略；
   *  - kind `length`（求值结果必须为有限正数，沿用 schema 正值域）；
   *  - **目标 `values1` 仅支持标量 number**——逐边数组目标显式拒收（本切片不接逐边数组表达式）；
   *  - 后端写/预览/变量传播用变量表 + shared 求值器求值并物化 `values1`；`values1` 保持必填
   *    物化快照；仅 length/number/any 类型变量可用；错误零变更。 */
  values1Expression?: string;
  /** 第二个倒角值（mode 1 不适用）：mode 2 = 第二距离；mode 3 = 角度（弧度契约）。
   *  mode 3 标量值域为 **(0, π) 弧度**（对应 UI 度制 (0, 180)）；数组为逐边角度（内核域，
   *  不接逐边数组表达式）。 */
  values2?: number | number[];
  /** v1.77（ADR-0020 S7）：倒角值 2 表达式（`values2` 的物化规则**随 mode**）。
   *  - 仅 mode 2（Distances）/3（DistanceAngle）合法；mode 0/1/4 携带**显式拒收**；
   *  - mode 2 → kind `length`（有限正数）；mode 3 → kind `angleRadFromDeg`（UI/表达式按**度**
   *    书写，求值后换算 `value * π / 180` 物化 `values2`，与 UI mode=3 载荷弧度一致）；
   *  - **目标 `values2` 仅支持标量 number**——逐边数组目标显式拒收；
   *  - UI 等距离（mode 2 且 values1==values2）由 Web 同时发送 `values1Expression`/
   *    `values2Expression`（原文相同），后端按各自值独立物化，不额外推断“等距离”；
   *  - `values2` 保持物化快照；mode 2 仅 length/number/any 变量可用，mode 3 仅
   *    angle/number/any 变量可用；错误零变更。 */
  values2Expression?: string;
}

/**
 * shell 参数（RW2-T7）：内核 HollowFaces=19 的消费形态（editor/common EditorBuiltInIpc.ts）。
 * defaultDistance = 未列入 faces 的其余面的统一偏置距离；faces = 需单独定距的面持久拓扑 id 集
 * （min 1；op32 facesFromId 求值期解析，面分裂时多片全入）；distances 标量（全部指定面同距）
 * 或等长于 faces 的数组（逐面定距）——服务端求值器一律展开等长数组喂内核（blendEdges 探针
 * 证伪的标量广播纪律，RW2-T6 起全异步类型遵守）。
 * 【距离符号语义（内核注记）】正 = 沿面法向外扩、负 = 内缩、0 = 穿孔移除该面——故 defaultDistance
 * 与 distances 值域为全体实数（含 0），形态校验不做正数约束（与 chamfer 正值域刻意不同）；
 * 组合最终合法性由内核裁决（同 fillet/chamfer 引用失效的求值层裁决口径）。
 */
export interface ShellParams {
  defaultDistance: number;
  /** v1.74（ADR-0020 S4c）：默认距离表达式（物化 `defaultDistance`）。
   *  - **有符号 length**：求值结果可为负（内缩）/0（穿孔），与 `defaultDistance` 的内核
   *    距离语义一致；后端写/预览/变量传播时权威求值；
   *  - `defaultDistance` 保持必填物化快照；仅 length/number/any 类型变量可用；错误零变更。 */
  defaultDistanceExpression?: string;
  faces: LubanTopologyId[];
  /** v1.88（ADR-MAP-16）：与 `faces` 等长、同序的 v2 面身份（canonical `FaceRefV2`）。
   *  与 legacy `faces` 双读；v2 在场时以 v2 为准，长度不匹配/失效 fail-closed。 */
  faceRefsV2?: FaceRefV2[];
  distances: number | number[];
}

/**
 * v1.90（C3 revolve additive，default off）：v2 草图内旋转轴的稳定引用。
 * `sketchId` 是 v2 设计的 canonical `lbid_` 草图身份（不是 legacy 元素 id），`entityId`
 * 是该草图内 line 实体的 canonical `lbid_` 身份。方向按 line start→end；轴必须与轮廓
 * 同草图。与 legacy `axis` 恰一；只允许用于 `paramsVersion=2` 草图行。
 */
export interface RevolveAxisRefV2 {
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
}

/** M6-b v1.7（T2）：旋转参数——草图面域绕草图内轴线旋转成体。
 * `axis` = 草图内 line 实体 id（须与面域共面——结构上草图线恒在草图面内，服务端求值期
 * 守卫兜底）；`fullRevolve=true` 走 360° 全周（`angle` 忽略），否则 `angle` 弧度制必填。
 * `regions` 语义与 extrude 同（SketchDto.regions 下标数组，面积降序；多选逐域旋转并 Unite）。
 * M6-c T2 起语义=ADD（Onshape Add 同语义：有上游=与上游布尔并为单一并集体——离群两体为
 * 多 lump 单体，合法；无上游=新建体直出）。v1 的「只 NEW」挂账已清偿——服务端裁决见
 * modeling-server AsyncFeatureEval.evaluateRevolveAsync 头注。
 * v1.90（C3 revolve additive）：`axis`/`axisRefV2` **恰一**——v2 草图行必须用
 * `axisRefV2`（legacy 数字 id 对 v2 无稳定含义），legacy 草图行必须用 `axis`。
 * 两者都缺/都给由服务端 zod 与 shared `validateRevolveAxisFieldsV2` 稳定拒收。 */
export interface RevolveParams {
  sketchId: string;
  /** @deprecated v1.30 起被 `regions` 取代（单面域简写，兼容保留）；服务端 zod
   * superRefine 与 `regions` 互斥拒收（同给两键即拒，不做静默优先级）。
   * 原 v1.7 语义：选面域（SketchDto.regions 下标，面积降序）；缺省 0=最大面域。 */
  regionIndex?: number;
  /** v1.30：多面域选择——SketchDto.regions 下标数组（面积降序，语义与 regionIndex 同锚）。
   * 逐域旋转（含孔域沿用域内 CSG）后 Unite 为单一工具实体；重复下标按集语义去重。
   * 缺省（与 regionIndex 皆不在场）=[0]=最大面域。 */
  regions?: number[];
  /** v1.90（C3 regionRefs additive，default off）：v2 草图行的持久面域选择；语义与
   * `ExtrudeParams.regionRefs` 完全一致（同一严格 parser/materializer/失败码）：
   * 严格 `RegionRefV2`（scope/sketchId/regionId/signature/sketchRevision/designHash/
   * paramsVersion:2 全 pin）、与 legacy `regions`/`regionIndex` 互斥、非空/上限 256/
   * regionId 唯一/同一 sketch pins；仅 `paramsVersion=2` 草图行合法；缺省=全部
   * stored regions。严格解析见 shared `validateRevolveRegionRefsV2`。 */
  regionRefs?: readonly RegionRefV2[];
  /** Legacy 草图行（`paramsVersion` 缺失/1）的轴：草图内 line 实体数字 id。语义逐字不变。
   * v1.90 起与 `axisRefV2` 恰一；v2 草图行拒收本字段。 */
  axis?: { sketchEntityId: number };
  /** v1.90（C3 revolve additive）：v2 草图行的稳定轴引用；与 `axis` 恰一。
   * 仅 `paramsVersion=2` 草图行可用；后端默认 off（`SKETCH_V2_FEATURE_CONSUME`）。 */
  axisRefV2?: RevolveAxisRefV2;
  fullRevolve: boolean;
  angle?: number;
  /** v1.74（ADR-0020 S4c）：旋转角表达式（UI/表达式按**度**书写；物化 `angle` 为弧度）。
   *  - 仅非全周旋转合法（`fullRevolve=true` 携带表达式显式拒收）；
   *  - 后端求值度值后换算 `value * π / 180` 写入 `angle`（弧度契约）；随后 schema 复验
   *    (0, 2π]；`angle` 保持物化快照；仅 angle/number/any 类型变量可用（长度变量按量纲
   *    拒收）；错误零变更。 */
  angleExpression?: string;
  /** v1.19：特征内布尔操作（缺省 "add"=既有 ADD 语义逐字不变）。 */
  operation?: FeatureBooleanOperation;
  /** v1.19：合并范围（同 ExtrudeParams.mergeScope；v1 只支持 0/1 个）。 */
  mergeScope?: BodyRef[];
}

/**
 * v1.29（ADR-0006 切片 B1）：基准面参考图元。首版只支持三世界基准面；面/边/其他 cPlane
 * 作为参考归 B2。偏移沿参考面法向（可负），`flipNormal` 同时反转法线与 xDir 手性。
 */
export type CPlaneReference = "top" | "front" | "right";
export interface CPlaneParams {
  reference: CPlaneReference;
  /** 沿参考面法向的偏移距离（mm，有限数；缺省 0）。与 `origin` 互斥。 */
  offsetMm?: number;
  /** v1.31（B2a）：平面点——世界坐标原点（mm）。给定时忽略 `offsetMm`，
   * 平面过该点、法线取 `reference` 世界基准面法线（`flipNormal` 可反转）。 */
  origin?: { x: number; y: number; z: number };
  /** true=法线与 xDir 反向（草图正面朝另一侧）。 */
  flipNormal?: boolean;
  /** v1.40（ADR-0013 切片 1）：LINE_ANGLE 旋转轴（世界系线；direction 须非零）。
   * 与 angleDeg 成对出现；与 offsetMm/origin 互斥。平面过该线，法线由参考面法线
   * 绕该线旋转 angleDeg（右手定则），xDir=线方向。 */
  line?: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } };
  /** v1.40：绕 `line` 的旋转角（度制，有限数；0=参考面方向）。
   * v1.43（ADR-0013 切片 2）：LINE_POINT 与 angleDeg 互斥。 */
  angleDeg?: number;
  /** v1.43：LINE_POINT 的过线点（世界坐标；与 line 成对、与 angleDeg 互斥）。
   * 平面 = 过 `line` 与 `point` 的唯一平面；point 在线上时退化（前端返回 undefined）。 */
  point?: { x: number; y: number; z: number };
  /** v1.44：THREE_POINT——三点唯一平面（p1=原点，normal=(p2−p1)×(p3−p1)，xDir=p2−p1）。
   * 与其余模式字段全部互斥；三点共线退化（前端返回 undefined）。 */
  threePoints?: [
    { x: number; y: number; z: number },
    { x: number; y: number; z: number },
    { x: number; y: number; z: number },
  ];
}

export type FeatureParams = ExtrudeParams | FilletParams | ChamferParams | ShellParams | RevolveParams | BooleanParams | LoftParams | SweepParams | MirrorParams | PatternParams | BooleanBodiesParams | HoleParams | CPlaneParams | FaceExtrudeParams | FeaturePatternParams | TransformParams | SplitPartParams | MoveFaceParams | FeatureMirrorParams | DraftParams | TwistExtrudeParams;

/** v1.72（ADR-0020 S3）：变量类型（Onshape 变量对话框四类型）。
 * 缺省（旧变量/旧载荷无 `type`）= `length`；后端按消费尺寸量纲校验兼容性：
 * 长度类尺寸（length/distance/radius/diameter）接受 length/number/any；
 * 角度尺寸接受 angle/number/any。 */
export type VariableType = "length" | "angle" | "number" | "any";

/** v1.71（ADR-0020）：Part Studio 变量（名称在 scope 内唯一）。
 * `expression` 是设计意图（纯表达式文本，求值器见 `src/expressions/`）；求值结果不落库。
 * 名称规则 `[A-Za-z_][A-Za-z0-9_]*`、大小写敏感；读取面=`getVariables`。
 * v1.72（S3）：additive `type?`（缺省 length）与 `description?`（变量说明）。 */
export interface VariableDto {
  id: string;
  name: string;
  expression: string;
  type?: VariableType;
  description?: string;
}

export type FeatureOp =
  /** `targetBodyId`（B6 M-A3.1 v1.15）：N>1 模型 regular insert 的显式目标 body
   * （authored/active；缺省在 N≤1 走 legacy 默认体）。`params.newBody===true` 时它是**锚定链**
   * body（新体由本 op 创建，不写入该 body）；无 target 时锚定全局链尾。 */
  | {
    kind: "insertFeature";
    featureType: LubanFeatureType;
    params: FeatureParams;
    /** 旧单目标（N>1 regular insert 显式目标；N≤1 可缺省）。 */
    targetBodyId?: string;
    /** v1.65（ADR-0015 B6.1）：多目标 fillet 首切片；与 targetBodyId 互斥。
     *  getBodies[].bodyKey，非空去重；每边 FilletEdgeRef.bodyKey 必须落在该集合。
     *  v1.68（ADR-0015 B6.2）：扩展至 throughAll REMOVE extrude / REMOVE hole——
     *  单特征行逐 target 独立求值，任一 target 失败整特征失败（all-or-nothing）。 */
    targetBodyIds?: string[];
    /** v1.88（ADR-MAP-16）：写者声明的行级 params 代际；缺省=旧载荷（v1 内联）。
     *  2 = ParamsEnvelope v2；backend 写入时须复验 `paramsDigest`（若提供）。 */
    paramsVersion?: 1 | 2;
    /** v1.88：canonical ParamsEnvelope digest（`sha256:<64 lowercase hex>`）。
     *  仅 `paramsVersion=2` 时合法；缺省=由 backend 计算。 */
    paramsDigest?: string;
  }
  | {
    kind: "updateParams"; featureId: string; params: FeatureParams;
    /** v1.88（ADR-MAP-16）：同 insertFeature 的 paramsVersion/paramsDigest 写者声明。 */
    paramsVersion?: 1 | 2;
    paramsDigest?: string;
  }
  /** `targetBodyId`（B6 M-A3.2a v1.15）：N>1 模型删除特征的显式目标 body（authored/active；
   * 缺省在 N≤1 走 legacy 路径）。服务端只把它作**门禁令牌**并校验与特征真实 body 边一致；
   * 绝不消费该字段指向的 body（软删除资格只认特征自己的 FeatureDrives 目标）。 */
  | { kind: "deleteFeature"; featureId: string; targetBodyId?: string }
  | { kind: "setFeatureSuppressed"; featureId: string; suppressed: boolean }
  | { kind: "reorderFeature"; featureId: string; to: number }  // to=目标序位（1 基）
  /** M2 T4.5：改草图约束尺寸（仅 distance/radius 类约束）→ 重解算 → 草图 params+几何流重写 → EDE 传播 */
  | { kind: "updateSketchConstraint"; sketchId: string; constraintId: number; value: number }
  /** v1.35（ADR-0009 切片 1a）：`projections` 指定从**其它草图实体**投影到本草图平面。
   * 后端在求解前从源草图当前解合成曲线（line/circle/arc/point），合成实体带 `projected`
   * 标记且不参与求解器 DOF；读取时按源实时重投影（改源草图→下游特征联动）。
   * 切片 1a 不支持实体边/面引用（后续切片）。
   * v1.85（S1）：模型边/面源走 `externalRefs` 通道（持久引用表）；`projections`
   * 新 `{source}` 分支在 S1 后端 op 边界 `projection-unsupported`（模型边请用
   * externalRefs），旧 `{sourceSketchId,sourceEntityId}` 分支逐字兼容。 */
  | {
    kind: "insertSketch"; entities: SketchEntityDto[]; constraints: SketchConstraintDto[];
    plane?: SketchPlaneDto; projections?: SketchProjectionRequest[];
    /** v1.85（S1）：持久外部引用表（派生根实体由后端按块分配合成）。 */
    externalRefs?: SketchExternalReferenceDto[];
  }
  | {
    kind: "updateSketch"; sketchId: string; entities: SketchEntityDto[];
    constraints: SketchConstraintDto[];
    /** v1.85（S1）：整表覆写；库内已有非空 externalRefs 而本键缺失时服务端拒收
     * `projection-external-refs-omitted`（零变更）。 */
    externalRefs?: SketchExternalReferenceDto[];
  }
  /** RW2-T3 v1.3：删草图（守卫：被任一特征引用即拒收——服务端按 sketch→feature 边检查） */
  | { kind: "deleteSketch"; sketchId: string }
  /** v1.71（ADR-0020）：整表覆写 Part Studio 变量（可逆 op；后端权威求值/重算）。 */
  | { kind: "updateVariables"; variables: VariableDto[] }
  | { kind: "undo" } | { kind: "redo" };

export interface FeatureTreeEntry {
  id: string;
  featureType: string;
  orderKey: number;
  suppressed: boolean;
  status: number;
  params: unknown;
  /** v1.70：用户自定义特征名（Onshape 行内重命名；缺省=前端按「类型 + 序号」派生）。
   * 存储于特征元素 jsonProperties（`luban.feature.name`），不改 schema/params。 */
  name?: string;
  /** v1.87/P1：稳定目标 id（跨保存/重开不变）。1.0.3 文档使用显式
   * `LubanCAD.Feature.stableId`；旧 1.0.2 只读回退 BIS FederationGuid。值为不透明
   * GUID 字符串。缺省=旧后端或草图行（草图不是 Feature/config 目标）；客户端必须
   * 回退到 `id`。 */
  stableId?: string;
  /** v1.87：active config 生效可见性；缺省=true（旧后端/无 active config 投影）。 */
  visible?: boolean;
  /** v1.87：active config 生效后的非保留属性（已过滤 `luban.*`）；缺省=无 active
   * config 投影（旧后端逐字输出，不暴露原始 jsonProperties）。 */
  properties?: Record<string, unknown>;
  /** v1.88（ADR-MAP-16）：v2 持久特征身份（canonical `FeatureInstanceId`）。
   *  缺省=旧后端/草图行（草图不是 feature target；客户端继续用 `stableId`/`id` 只读回退）。
   *  **不是** `FeatureTreeEntry.id`/`stableId` 的别名：copy/fork/pattern 后不得复用。 */
  featureInstanceId?: FeatureInstanceId;
  /** v1.88：v2 身份判别；与 `featureInstanceId` 成对出现（服务端校验）。
   *  缺省=legacy 读面。 */
  refVersion?: 2;
  /** v1.88：行级 params 代际；缺省=旧内联 v1，2=ParamsEnvelope v2。 */
  paramsVersion?: 1 | 2;
  /** v1.88：canonical ParamsEnvelope digest（`sha256:<64 lowercase hex>`）；
   *  仅 `paramsVersion=2` 时出现，覆盖 `params`。缺省=无 envelope（legacy v1）。 */
  paramsDigest?: string;
}

/** v1.70：特征/零件重命名结果（写 RPC 统一形态；失败给服务端原因，不抛裸错误）。 */
export type RenameResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

/**
 * v1.89（D-2026-12-08-06 / ADR-MAP-21）：sketch 写成功时附加在
 * `FeatureOpResult.ok` 上的 additive 结果。`sketchRevision` 是 per-sketch 内容
 * revision（非负整数，opaque）；`designHash` 是 `sha256:<64 lowercase hex>`；
 * `idMap` 仅在本 op 分配了新身份时出现（draftKey → stableId，draftKey 不持久、
 * 不跨批次复用）。legacy 结果省略本键，逐字兼容。
 */
export interface SketchFeatureOpResultV2 {
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly idMap?: readonly SketchEditIdMapEntryV2[];
}

export type FeatureOpResult =
  | { ok: true; featureId?: string; sketch?: SketchFeatureOpResultV2 }
  | { ok: false; error: string };

/**
 * C7 operation-group result: all members share one native undo operation.
 * A failed group is rolled back atomically; `results` preserves per-op
 * outcomes for diagnostics but `ok=false` means the group did not commit.
 */
export interface FeatureOpGroupResult {
  ok: boolean;
  results: FeatureOpResult[];
  error?: string;
}

/**
 * v1.21：预览几何（新特征影子求值结果）。前端把 `entries` 原样作为
 * `DynamicGraphicsRequest3dProps.geometry = { format: 'flatbuffer', data }`
 * 交给 TileRpc `requestElementGraphics`，由后端 Visualization 生成 iMdl，
 * 前端 `readElementGraphics` 显示——瞬态预览，不进 tile cache/不落库。
 */
export interface FeaturePreviewGeometryDto {
  /** BRep/flatbuffer 几何流（`ElementGeometryDataEntry[]`）。 */
  entries: ElementGeometryDataEntry[];
  /** 3D 类别（后端取目标 body 的 category；动态请求契约要求持久类别）。 */
  categoryId: string;
  /** 几何流局部坐标系 → 世界（目标 body 的 placement，已去 bbox）。 */
  placement: Omit<Placement3dProps, "bbox">;
  /** 关联模型（可选；可为 transient id）。 */
  modelId?: string;
  /** 关联元素（可选；目标 body，供选中/高亮语义）。 */
  elementId?: string;
}

/** M3-a：预览结果（HITL 预览→确认→提交；不落库，仅回报受影响特征及内核状态码）。
 * v1.21：fillet 首切片附带 `preview`（影子求值的真实结果几何），供 TileRpc 动态预览。 */
export interface PreviewResult {
  ok: boolean;
  error?: string;
  affected: Array<{ featureId: string; status: number }>;
  preview?: FeaturePreviewGeometryDto;
  /** 预览几何计算失败的诚实信息（不影响 ok/affected 的校验结论）。 */
  previewError?: string;
}

/** M3-a：表单字段种类（前端按 kind 渲染；edgeRefs 由 resolveEdgeRef 寻址；RW2-T7 增 faceRefs——由 resolveFaceRef 寻址） */
export type FeatureFormFieldKind = "number" | "json" | "boolean" | "edgeRefs" | "faceRefs" | "readonlyText";

export interface FeatureFormField { name: string; label: string; kind: FeatureFormFieldKind; readOnly?: boolean }
export interface FeatureFormModelEntry { fields: FeatureFormField[] }
export type FeatureFormModel = Record<string, FeatureFormModelEntry>;

/**
 * M3-b v1.2：草图实体/约束（solver-neutral，与后端 SolverTypes.ts 同形——两端同源维护，
 * 改一处必须同步另一处）。实体 id/引用为草图内局部编号（非 iModel ElementId）。
 * M6-a v1.6 增 arc：center 引用 point id（与 circle 同）；startAngle/sweepAngle 为弧度制；
 * radius/startAngle/sweepAngle 缺省 = 待后端解算；三点弧工具由前端换算为本形态后提交。
 */
/** v1.19：草图内联几何（隐式子元素；不占可见实体计数）。 */
export interface SketchPointDto { x: number; y: number }

/** v1.19：结构化子实体引用。数字 = 显式实体 id（旧形态，逐字有效）。
 * - `start`/`end`：line 端点；arc 起/止端点；spline 首/末控制点（曲线端点）；point 自身。
 * - `center`：circle/arc 圆心（内联圆心不占可见实体；约束寻址用）。
 * - `point` + `index`：spline 拟合点 index（T2 = 端点拟合点 0/1）。
 * - `handle` + `index`：spline 控制点（0..3，三次贝塞尔句柄）。
 * - `origin`：草图原点（服务端归一化为隐藏锁定点，不占可见实体）。 */
export type SketchRef =
  | number
  | { entity: number; part: "start" | "end" | "center" }
  | { entity: number; part: "point"; index: number }
  | { entity: number; part: "handle"; index: number }
  | { origin: true };

/**
 * v1.35（ADR-0009 切片 1a）：草图外部引用源（同一 Part Studio）。
 * v1.85（S1）：单形态 interface → **判别联合**（TS 源码级不兼容；旧 `sketchEntity`
 * JSON 形态逐字保留）。
 * - `sketchEntity`：另一张草图的实体（源实体类型决定投影结果：line/circle/arc/point）；
 * - `bodyEdge`：模型边（持久拓扑 id；S1 唯一走 externalRefs 通道的模型源）；
 * - `bodyFace`：模型面（S2+ gated；S1 op 边界 `projection-unsupported`）。
 */
export type SketchExternalRef =
  | {
    kind: "sketchEntity"; sketchId: string; entityId: number;
    /** 子元素语义：curve（缺省根曲线）/start/end/center（端点/圆心投影）。 */
    part?: "curve" | "start" | "end" | "center";
  }
  | {
    kind: "bodyEdge"; bodyId: string; topologyRef: LubanTopologyId;
    /** curve（缺省）/start/end（边端点投影）。 */
    part?: "curve" | "start" | "end";
  }
  | {
    kind: "bodyFace"; bodyId: string; topologyRef: LubanTopologyId;
    /** 面边界环选择（S2+ gated）。 */
    loops?: "outer" | "all";
  };

/** v1.85（S1）：外部引用语义种类。S1 仅 project/projectEndpoint 落地；pierce 归 S3，
 * intersect/silhouette 归 S4（条件性，精确 API 未证明前 blocked-design/kernel）。 */
export type SketchExternalRefKind =
  | "project" | "projectEndpoint" | "pierce" | "intersect" | "silhouette";

/** v1.85（S1）：持久外部引用行；`params.externalRefs` 与 `SketchDto.externalRefs` 同形。
 * `externalRefs` 是唯一持久引用列表（实体 `projected.source` 是兼容/显示冗余）。 */
export interface SketchExternalReferenceDto {
  /** 草图内稳定引用 id（不是实体 id）。 */
  id: number;
  kind: SketchExternalRefKind;
  source: SketchExternalRef;
  /** 派生根实体 id 块（按块分配；PIERCE 可为空）。 */
  entityIds: number[];
  /** PIERCE：被约束的本地点/端点引用 id（S3）。 */
  localEntityId?: number;
  /** INTERSECTED/SILHOUETTED/面源选项（S2+ gated）。 */
  options?: { silhouette?: "aligned" | "antiAligned" | "outer" | "inner" };
  /** 来源构造性；缺省 false。 */
  construction?: boolean;
}

/** v1.35：投影实体标记（后端合成并落 params）。携带该标记的实体不参与求解器 DOF；
 * 每次读取按 `source` 的当前解实时重投影（源草图改尺寸→引用草图/下游特征联动）。
 * 派生点实体与曲线实体携带同一标记（source 指向源曲线实体）。
 * v1.85（S1）：`refId`/`derivation` 关联 externalRefs 表（旧标记两键省略，逐字兼容）。 */
export interface SketchProjectedMarker {
  kind: "projected";
  source: SketchExternalRef;
  /** v1.85：关联 `externalRefs[].id`（旧 1a 标记省略）。 */
  refId?: number;
  /** v1.85：引用语义种类（旧 1a 标记省略）。 */
  derivation?: SketchExternalRefKind;
  /** true=派生点（端点/圆心；由所属曲线统一刷新与求解排除）。根实体省略。 */
  derived?: boolean;
}

/** v1.85（S1）：投影失败错误码（locale-neutral；前端做 zh/en 映射）。
 * 失败一律 fail closed：不返回旧坐标/最近边/折线近似。 */
export type SketchProjectionErrorCode =
  | "projection-source-missing" | "projection-source-ambiguous"
  | "projection-non-exact" | "projection-degenerate"
  | "projection-unsupported" | "projection-forward-reference"
  | "projection-cross-project" | "projection-cycle"
  | "projection-snapshot-missing" | "projection-snapshot-stale"
  | "projection-pierce-miss" | "projection-pierce-ambiguous"
  | "projection-source-changed-type" | "projection-external-refs-omitted";

/** v1.85（S1）：单条外部引用失败信息（读面状态 / op 拒收 detail 同形）。 */
export interface SketchProjectionErrorDto {
  refId?: number;
  source?: SketchExternalRef;
  code: SketchProjectionErrorCode;
  detail?: string;
}

/** v1.85（S1）：读面投影状态（`SketchDto.projection`）。`status="failed"` 时失败引用
 * 曲线不下发、面域不计算；消费特征诚实 status=1。 */
export interface SketchProjectionStatusDto {
  status: "ok" | "failed";
  failedRefIds: number[];
  errors: SketchProjectionErrorDto[];
}

/** v1.35：insertSketch 投影请求。`entityId`=合成曲线实体 id（后端保留 id+1/+2 给
 * 派生端点/圆心点）；与既有实体 id 冲突即拒收。
 * v1.85（S1）：兼容旧 `{sourceSketchId,sourceEntityId}` 分支；新请求走 `{source}`
 * （bodyEdge/bodyFace 等模型源）。两分支互斥。 */
export type SketchProjectionRequest =
  | { entityId: number; sourceSketchId: string; sourceEntityId: number }
  | { entityId: number; source: SketchExternalRef };

export type SketchEntityDto =
  | { kind: "point"; id: number; x?: number; y?: number; projected?: SketchProjectedMarker }
  | { kind: "line"; id: number; p1: number | SketchPointDto; p2: number | SketchPointDto; construction?: boolean; projected?: SketchProjectedMarker }
  | { kind: "circle"; id: number; center: number | SketchPointDto; radius?: number; construction?: boolean; projected?: SketchProjectedMarker }
  | { kind: "arc"; id: number; center: number | SketchPointDto; radius?: number; startAngle?: number; sweepAngle?: number; construction?: boolean; projected?: SketchProjectedMarker }
  /** v1.19：精确三次贝塞尔样条（Tutorial 2 为单条三次曲线；controlPoints 恰 4 个）。
   * fitPoints 为 Onshape 拟合点语义（端点与 curve start/end 重合）；服务端求解以 controlPoints
   * 为真源，fitPoints 仅用于结构化引用对齐与读面保真。N>2 拟合点/周期样条延后。 */
  | { kind: "spline"; id: number; fitPoints?: SketchPointDto[]; controlPoints: SketchPointDto[]; periodic?: boolean; construction?: boolean; projected?: SketchProjectedMarker };
export interface SketchConstraintDto {
  /** v1.25（ADR-0004）：angle=两线夹角（value 弧度，direction-vector 语义）；diameter/concentric；
   * driven=参考尺寸（不送求解器）。v1.83（ADR-0023）：slotWidth。 */
  kind: "coincident" | "horizontal" | "vertical" | "parallel" | "perpendicular" | "equal" | "distance" | "radius" | "diameter" | "concentric" | "angle" | "length" | "midpoint" | "tangent" | "offset" | "fixed" | "mirror" | "symmetric" | "slotWidth";
  /**
   * v1.83（ADR-0023）：仅 `kind="slotWidth"` 必填。
   * - `concentric`：refs=[中线圆/弧, 内圆/弧, 外圆/弧]；value=两轮廓径向宽度。
   * - `ring`：refs=[N 条中线, N 条一侧边界, N 条另一侧边界]；value=宽度。
   *   v1.84：中线可为 line/arc（N≥2）；每条边界与对应中线同型（line+line 或
   *   arc+arc：线=平行 ±w/2，弧=同心径向间距 w/2）。
   */
  slotMode?: "concentric" | "ring";
  id: number; refs: SketchRef[]; value?: number; driven?: boolean;
  /** v1.71（ADR-0020）：表达式（设计意图）；存在时后端求值并覆盖 value（求解输入）。
   * 仅可编辑尺寸种类 length/distance/radius/diameter/angle/slotWidth 允许（v1.84 增
   * slotWidth，长度类）；旧载荷无此键。 */
  expression?: string;
}
export type SketchSolveStatusDto = "ok" | "underconstrained" | "conflicting" | "failed";
export interface SketchSolveStateDto { status: SketchSolveStatusDto; dof: number; failedConstraintIds: number[]; conflictingRank: number[]; redundant?: boolean }
/** M6-a v1.6：草图面域（几何流写回后经 sketchRegionsFrom 识别下发，面积降序）。
 * regionIndex 语义 = 本数组下标。outerEntityIds=外环构成实体 id 集；holeEntityIds=孔环（可缺省）。
 * v1.20：outerBoundary/holeBoundaries = 后端**有序环采样点**（草图局部 2D，闭合、首尾不重复）——
 * 预览橙色面填充消费；实体 id 集不足以重建带交点/孔环的面域边界。 */
export interface SketchRegionDto {
  area: number;
  outerEntityIds: number[];
  holeEntityIds?: number[];
  outerBoundary?: SketchPointDto[];
  holeBoundaries?: SketchPointDto[][];
  /** v1.88（ADR-MAP-16）：v2 持久 region 身份（canonical `RegionId`）。
   *  缺省=legacy 读面（area 降序下标 `regionIndex`/`regions` 仍可用）。 */
  regionId?: RegionId;
  /** v1.88：region 签名，仅作 ID 命中后的 matcher；不得单独当身份或候选搜索键。 */
  signature?: string;
  /** v1.88：本 region 所属草图设计 revision（非负整数）；与 ID 命中后的校验 pin。 */
  sketchRevision?: number;
  /** v1.88：region params 代际；缺省=旧文档 v1，2=v2 设计行。 */
  paramsVersion?: 1 | 2;
}
export interface SketchDto {
  id: string;
  entities: SketchEntityDto[];
  constraints: SketchConstraintDto[];
  solve: SketchSolveStateDto;
  /** M6-a v1.6：草图面域集（可选——旧后端不下发时前端按无面域处理）。 */
  regions?: SketchRegionDto[];
  /** M6-b v1.7（T1）：落库草图平面回传（insertSketch op 携带的 plane 原样存取）。
   * 可选——旧库/旧后端无 plane 时省略键，前端按缺省 XY@z=0 语义处理（与 insertSketch
   * op 省略 plane 键同义）。 */
  plane?: SketchPlaneDto;
  /** v1.85（S1）：持久外部引用表（旧库/旧后端省略键=无外部引用）。 */
  externalRefs?: SketchExternalReferenceDto[];
  /** v1.85（S1）：外部引用投影状态（可选——旧后端不下发时前端不显示状态）。
   * `status="failed"` 为 fail closed：失败引用曲线不下发、面域不计算。 */
  projection?: SketchProjectionStatusDto;
  /** v1.88（ADR-MAP-16）：行级 params 代际；缺省=旧内联 v1，2=SketchDefinitionV2 设计行。 */
  paramsVersion?: 1 | 2;
  /** v1.88：草图设计 revision（非负整数；opaque，不是 changeset id）。 */
  sketchRevision?: number;
  /** v1.88：草图设计 hash（`sha256(canonicalJson(SketchDefinitionV2))`，MS 产出）。
   *  v1.89 起 shared validator 要求 canonical `^sha256:[0-9a-f]{64}$`；与
   *  `sketchRevision` 一起做 stale 校验。 */
  designHash?: string;
}
export interface SketchSummaryDto {
  id: string;
  entityCount: number;
  constraintCount: number;
  /** v1.88（ADR-MAP-16）：列表读面的 v2 代际/revision；缺省=旧后端。 */
  paramsVersion?: 1 | 2;
  sketchRevision?: number;
}

/** M6-a v1.6：草图平面（世界系米制；缺省=XY@z=0 保持 M3-b 语义）。
 * 草图实体/解算仍在局部 2D（u,v）；特征求值时经本变换到世界系。
 * v1.29：`sourceFeatureId` 记录派生来源（cPlane 特征 id）。三向量仍是插入时快照；
 * 本切片 sourceFeatureId 只用于来源展示与「被引用时禁止改参/删除」守卫。 */
export interface SketchPlaneDto {
  origin: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
  xDir: { x: number; y: number; z: number };
  /** v1.29：平面来源特征（cPlane）。旧库/基准面无此键。 */
  sourceFeatureId?: string;
}

// =============================================================================
// v1.89: sketch v2 design RPC (D-2026-12-08-06 / ADR-MAP-21)
// =============================================================================

/**
 * v1.89：`applySketchEdit` 返回的 draftKey → stableId 映射条目。
 * `draftKey` 只是客户端/批次内关联名，不是身份、不持久、不跨批次复用；
 * `stableId` 必须是 canonical `lbid_`（只由服务端 NamingService 在写事务内分配，
 * 客户端不得铸造）。`kind` 区分实体/顶点/约束三类新身份。
 * v1.90 additive（Draft ADR 2026-12-10，default off）：`relation` 表示
 * `createRelation.draftKey → relationId`；实例键 `instanceKey` 不是 StableId，
 * 不进入 idMap（生成实体/顶点/约束身份走设计读面）。
 */
export interface SketchEditIdMapEntryV2 {
  readonly draftKey: string;
  readonly stableId: StableId;
  readonly kind: "entity" | "vertex" | "constraint" | "relation";
}

/**
 * v1.89：`getSketchDesign` 无法返回 v2 设计时的稳定错误码（locale-neutral）。
 * - `sketch/not-v2`：legacy v1 行（legacy `getSketch` 读面不变；本方法不降级返回 v2）；
 * - `sketch/migration-required`：legacy params 非空但无迁移证据；
 * - `sketch/format-unavailable`：pre-M3 1.0.4 / schema 格式门不满足；
 * - `PARAMS_VERSION_UNSUPPORTED`：paramsVersion > 2（不降级、不猜）；
 * - `sketch/invalid-design`：SketchDesign 缺失/重复/定义严格解析失败/行-aspect 不一致；
 * - `sketch/not-authorized` / `sketch/internal`：ACL 拒绝 / 服务端内部错误（不泄露细节）。
 */
export type SketchDesignReadErrorCode =
  | "sketch/not-v2"
  | "sketch/migration-required"
  | "sketch/format-unavailable"
  | "PARAMS_VERSION_UNSUPPORTED"
  | "sketch/invalid-design"
  | "sketch/not-authorized"
  | "sketch/internal";

/**
 * v1.89：v2 设计只读结果。`definition` 直接复用 shared `SketchDefinitionV2`
 * （唯一设计事实；含名义参数/持久 ID/约束/externalRefs），不是第二套设计 DTO。
 * `sketchRevision`/`designHash`/`journalSeq` 是 ADR-MAP-09 `CommandJournal` head 的
 * 只读投影（同一 journal 序列，不是第二 high-water）；`designHash` 为
 * `sha256:<64 lowercase hex>`。读路径零写、不迁移、不分配 ID、不 rebuild。
 */
export interface SketchDesignV2Read {
  readonly kind: "v2";
  readonly sketchId: SketchId;
  readonly paramsVersion: 2;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly definition: SketchDefinitionV2;
}

/**
 * v1.89：`getSketchDesign` 的不可用分支（不含 definition，不返回部分设计）。
 *
 * v1.90 additive（2026-12-10，default off）：请求身份可以是 canonical
 * `lbid_` 设计身份，也可以是既有 legacy 读面暴露的 BIS `LubanCAD.Sketch`
 * 元素 id（bootstrap 路径）。因此不可用信封必须能合法表达“非身份请求
 * 引用”，同时**不放宽** canonical 校验：
 *
 * - `sketchId?: SketchId`：目标解析到 v2 设计身份（行/定义已知 canonical）
 *   时给出；仍是严格 `^lbid_[0-9a-f]{32}$`；
 * - `sketchElementId?: string`：目标只能按存储身份寻址（legacy 行、不存在
 *   或已删除草图）时回显 BIS 元素 id；形状为 `^0x[0-9a-f]{1,16}$`；
 * - **二者恰有其一**（shared 严格 parser 强制）；都缺/双给/形状非法一律
 *   fail-closed，绝不伪造 canonical。
 */
export interface SketchDesignReadUnavailable {
  readonly kind: "unavailable";
  readonly sketchId?: SketchId;
  readonly sketchElementId?: string;
  readonly code: SketchDesignReadErrorCode;
  readonly diagnostics?: readonly SketchDiagnostic[];
}

/** v1.89：`getSketchDesign` 响应（v2 设计或稳定不可用码；legacy 读面仍走 `getSketch`）。 */
export type SketchDesignReadResultV2 = SketchDesignV2Read | SketchDesignReadUnavailable;

/**
 * v1.89：编辑批次内的约束绑定目标。
 * - `entity`/`vertex`/`origin`：既有设计身份的稳定引用（ID-only）；
 * - `draftEntity`/`draftVertex`：只能引用**同一有序批次中更早**的 `createEntity`
 *   （服务端解析为已分配的 entityId/vertexId）；draftKey 不持久、不跨批次。
 * external 绑定不在本切片（externalRefs 只读/空，D-21.3）；solved/region/局部 int
 * 一律不是合法绑定目标。
 */
export type SketchEditBindingRefV2 =
  | { readonly kind: "entity"; readonly entityId: SketchEntityId }
  | {
      readonly kind: "vertex";
      readonly entityId: SketchEntityId;
      readonly vertexId: SketchVertexId;
      /** 创建时结构角色；vertexId 才是权威身份。 */
      readonly role: SketchVertexRole;
    }
  | { readonly kind: "origin" }
  | { readonly kind: "draftEntity"; readonly draftKey: string }
  | { readonly kind: "draftVertex"; readonly draftKey: string; readonly role: SketchVertexRole };

export interface SketchEditBindingV2 {
  readonly ref: SketchEditBindingRefV2;
  readonly role: string;
  readonly side?: SketchBindingSide;
}

/**
 * SK-C13 additive（默认 off；ADR-P1A shared-vertex/merge）：`createEntity`
 * 的创建期顶点附着目标。
 * - `vertex`：既有设计顶点（稳定身份）；`role` 必须是 target entity 对该顶点的
 *   owner role；
 * - `draftVertex`：只能引用**同一有序批次中更早**的 `createEntity` 顶点。
 * 目标顶点保留原 `SketchVertexId`/lineage owner/role；新实体成为 co-owner。
 * 不得用于跨草图引用或自动 weld。
 */
export type SketchEditVertexAttachmentTargetV2 =
  | {
      readonly kind: "vertex";
      readonly entityId: SketchEntityId;
      readonly vertexId: SketchVertexId;
      /** target entity 对该顶点的 owner role；必须与持久 owner role 一致。 */
      readonly role: SketchVertexRole;
    }
  | {
      readonly kind: "draftVertex";
      /** 仅引用同批次更早的 createEntity。 */
      readonly draftKey: string;
      readonly role: SketchVertexRole;
    };

/**
 * SK-C13 additive（默认 off）：新实体的某个结构角色附着到既有/同批顶点。
 * `role` 必须是新实体 kind/geometry 的合法结构角色；同一 op 内不得重复。
 * 位置必须与 target nominal 在 `geometricClosureTolerance` 内一致；服务端不会
 * 为通过校验而移动既有顶点/几何。缺省该字段 = 现状（全部新建单 owner 顶点）。
 */
export interface SketchEditVertexAttachmentV2 {
  readonly role: SketchVertexRole;
  readonly target: SketchEditVertexAttachmentTargetV2;
}

/**
 * v1.94 S4c-1：`updateEntity.entityClass` 的可写值（normal↔construction 显式切换）。
 * `SketchEntityClass` 仍含 `annotation`（text/image 域，S4e），但本 op 不可写；
 * `reference` 从不是持久 class。编译期允许集与 shared parser 的运行时允许集
 * 保持一致（均为 `normal`|`construction`）。
 */
export type SketchEditableEntityClass = Extract<SketchEntityClass, "normal" | "construction">;

/**
 * v1.89 有序 sketch 编辑 op（ADR-MAP-21 D-21.6 已批准 op 集）；v1.90 在其上做
 * SK-C13 additive（`vertexAttachments`/`mergeVertices`，默认 off）。
 * - `createEntity`：首切片仅 point/line/circle/arc/fitSpline（其余 kind 稳定码零写）；
 *   `entityClass` 显式，不出现 `class:"reference"`；几何直接复用 shared
 *   `SketchEntityGeometry`，不接受 solved/region/index/局部 int。
 *   SK-C13 additive（默认 off）：可选 `vertexAttachments` 在创建期把结构角色附着到
 *   既有/同批顶点（共享顶点身份；survivor ID 不变）。
 * - `updateEntity`：首切片只允许名义几何更新；kind/顶点角色结构变化走 delete+create；
 *   v1.94 additive：可选 `entityClass` 显式切换 normal↔construction（annotation/
 *   reference/未知值仍拒收；`geometry` 仍必填）；移动 shared vertex 必须走显式
 *   顶点移动语义（本契约切片不含该 op），否则零写拒绝。
 * - `mergeVertices`：SK-C13 additive（默认 off）显式合并既有顶点；survivor 保留
 *   ID/lineage owner/role，source ID tombstone 且永不复用（无 alias 表）；同批重写
 *   `vertexIds` 与约束/尺寸绑定；不允许同实体 start/end 合并（含 conic 自闭合）。
 * - `transferVertexLineage`：SK-C13 additive（默认 off）显式转移 shared vertex 的
 *   lineage root；target 必须是既有 co-owner（精确 role 查表）；旧 root 变 co-owner；
 *   不移动几何/nominal，无 implicit 接任；同批须先 transfer 再 delete 旧 root。
 * - `createConstraint`：手工约束/尺寸；`dimension` 仅 `constraintKind="dimension"` 合法，
 *   driving 显式；Tolerance 适用性由 shared 校验。约束 origin 由服务端记为 user，
 *   projected/imported 约束不在本切片。
 * - `updateConstraintDimension`：尺寸 nominal 与显式 driving 变更（求解器不得自动翻转）。
 * - `deleteEntity`：被约束/外部实体映射引用时拒绝（`sketch/entity-in-use`），无隐式级联；
 *   `deleteConstraint` 显式删除约束。
 * `opId` 是调用方关联/审计 id（批次内唯一），不是幂等键。
 */
/**
 * SK-C13 additive（默认 off）：shared vertex 的 lineage root 显式转移。
 * - `vertexId` 必须是当前设计中的 shared vertex（lineage root + 至少一个 co-owner）；
 * - `newOwnerEntityId` 必须是该顶点**既有 co-owner**；新 root 的 role 取该 entity
 *   在持久 owner 表中的精确 role；
 * - 旧 root 变为 co-owner，并按 `entityId` code-unit 升序重排；
 * - 不移动几何/`nominal`，不产生新 ID；不得隐式接任或转移给非 owner；
 * - 转移给当前 root → 稳定拒绝（`sketch/invalid-value`，reason
 *   `lineageAlreadyOwnedByEntity`），不是静默 no-op；
 * - 同一批次须先 transfer 再 `deleteEntity` 旧 root；批次全有或全无，一次 undo。
 */
export interface SketchEditTransferVertexLineageOpV2 {
  readonly kind: "transferVertexLineage";
  readonly opId: string;
  readonly vertexId: SketchVertexId;
  /** 必须是该顶点的既有 co-owner（其 owner role 取精确持久 role）。 */
  readonly newOwnerEntityId: SketchEntityId;
}

/**
 * v1.90 additive（Draft ADR `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10` §3.2/§4，
 * default off；CCB 未签收）：relation 参数判别联合。几何/身份形状直接复用 shared
 * `sketch-relations` 设计类型，避免第二套 relation DTO。
 *
 * Phase 1 shared 切片接受 `mirror`（同草图 line 轴）、`linearPattern`（同草图
 * line / angle 方向，可选第二方向）与 `circularPattern`（同草图 point 或 nominal
 * 圆心）；`slot` 仍是**类型预留**，严格 parser 以
 * `rpc-v2/unsupported-relation-kind` fail-closed。`transform` 不是 relation
 * （一次性 op，ADR M-03/R-10），不在本 union。
 */
export type SketchRelationKindV2 = SketchRelationKind;
export type SketchMirrorRelationParametersV2 = SketchMirrorParametersV1;
export type SketchLinearPatternRelationParametersV2 = SketchLinearPatternParametersV1;
export type SketchCircularPatternRelationParametersV2 = SketchCircularPatternParametersV1;
export type SketchSlotRelationParametersV2 = SketchSlotParametersV1;
export type SketchRelationParametersV2 =
  | SketchMirrorRelationParametersV2
  | SketchLinearPatternRelationParametersV2
  | SketchCircularPatternRelationParametersV2
  | SketchSlotRelationParametersV2;

/**
 * v1.90 additive relation op（默认 off）。`createRelation` 一次 op 生成整组实例；
 * 服务端在事务内分配 relationId 与生成实体/顶点/约束身份，`idMap` 只回填
 * `draftKey → relationId`（`kind:"relation"`），生成身份从设计读面读取。
 * seed 只接受稳定 `SketchEntityId`（同批 draft 不在本切片）；kind/seed 集在
 * `updateRelation` 中不可变（Phase 1），参数全量替换。
 */
export type SketchEditRelationOpV2 =
  | {
      readonly kind: "createRelation";
      readonly opId: string;
      /** 仅批次内关联；不是身份、不持久，成功后映射为 relationId。 */
      readonly draftKey: string;
      readonly relationKind: SketchRelationKindV2;
      readonly seedEntityIds: readonly SketchEntityId[];
      readonly parameters: SketchRelationParametersV2;
    }
  | {
      readonly kind: "updateRelation";
      readonly opId: string;
      readonly relationId: SketchRelationId;
      /** 全量参数替换；kind/seed 集不可变（Phase 1）。 */
      readonly parameters: SketchRelationParametersV2;
    }
  | {
      readonly kind: "deleteRelation";
      readonly opId: string;
      readonly relationId: SketchRelationId;
    }
  | {
      readonly kind: "skipRelationInstance";
      readonly opId: string;
      readonly relationId: SketchRelationId;
      /**
       * 必须是既有生成实例（`index >= 1`；index 0 是 seed 槽，不可 skip）。
       * Pattern 首批语义；其它 kind 看 live。
       */
      readonly instanceIndex: number;
    };

export type SketchEditOpV2 =
  | {
      readonly kind: "createEntity";
      readonly opId: string;
      readonly draftKey: string;
      readonly entityClass: SketchEntityClass;
      readonly geometry: SketchEntityGeometry;
      /** SK-C13 additive：创建期顶点附着（默认缺省=全部新建顶点）。 */
      readonly vertexAttachments?: readonly SketchEditVertexAttachmentV2[];
    }
  | {
      readonly kind: "mergeVertices";
      readonly opId: string;
      /** 显式 survivor；id/lineage owner/role 不变。 */
      readonly survivingVertexId: SketchVertexId;
      /** 被合并的既有顶点；非空、唯一、不得包含 survivor。 */
      readonly sourceVertexIds: readonly SketchVertexId[];
    }
  | SketchEditTransferVertexLineageOpV2
  | {
      readonly kind: "updateEntity";
      readonly opId: string;
      readonly entityId: SketchEntityId;
      /**
       * v1.94 additive（可省略；省略=class 不变）：normal↔construction 显式切换。
       * 类型与运行时一致只允许 `normal`/`construction`；`annotation`（text/image
       * 域，S4e）/`reference`（非持久 class）/未知值由 shared parser fail-closed。
       * `geometry` 仍必填；仅切 class 时回传当前 nominal geometry，服务端校验
       * 几何未变后才按 class 变更处理。
       */
      readonly entityClass?: SketchEditableEntityClass;
      readonly geometry: SketchEntityGeometry;
    }
  | {
      readonly kind: "deleteEntity";
      readonly opId: string;
      readonly entityId: SketchEntityId;
    }
  | {
      readonly kind: "createConstraint";
      readonly opId: string;
      readonly draftKey: string;
      readonly constraintKind: ManualConstraintKind;
      readonly bindings: readonly SketchEditBindingV2[];
      readonly dimension?: SketchDimensionConstraint;
      readonly continuity?: SketchContinuity;
      readonly groupId?: string;
    }
  | {
      readonly kind: "updateConstraintDimension";
      readonly opId: string;
      readonly constraintId: SketchConstraintId;
      readonly nominal?: Quantity;
      /** 显式 driving 变更；求解器不得自动翻转。 */
      readonly driving?: boolean;
      /**
       * v1.90 additive（Phase A，默认 off）：设计表达式三态——
       * 缺省=保持现有 expression；`null`=显式清除；对象=设置新表达式
       * （同一 op 必须携带 nominal 求值快照）。driving=false 禁止设置表达式。
       */
      readonly expression?: PersistedExpression | null;
    }
  | {
      readonly kind: "deleteConstraint";
      readonly opId: string;
      readonly constraintId: SketchConstraintId;
    }
  | SketchEditRelationOpV2;

/**
 * v1.89：`applySketchEdit` 严格请求。三个 base pin 全部必填，必须同时等于当前行
 * revision/designHash 与 ADR-MAP-09 `CommandJournal` 的当前 head；任一不匹配 →
 * `sketch/base-stale` 且零写（旧 base 在 undo 后不得复活）。`ops` 有序、全有或全无；
 * 批次上限由 shared `SKETCH_EDIT_MAX_OPS_V2` 约束（无 unbounded payload）。
 */
export interface SketchEditRequestV2 {
  readonly requestVersion: 2;
  readonly sketchId: SketchId;
  readonly baseRevision: SketchRevision;
  readonly baseDesignHash: string;
  readonly baseJournalSeq: number;
  readonly ops: readonly SketchEditOpV2[];
}

/**
 * v1.89：`applySketchEdit` 产品级稳定失败码（DTO 语法错误由 shared `rpc-v2/*` 码拒收）。
 * v1.90 additive（Draft ADR 2026-12-10，default off）：`sketch/relation-*` /
 * `sketch/unsupported-relation-kind` 是关系切片的草案失败码，CCB 需在实现/发布
 * 前签收；本切片只冻结形状，不启用任何产品路径。
 */
export type SketchEditErrorCode =
  | "sketch/invalid-request"
  | "sketch/not-v2"
  | "sketch/migration-required"
  | "sketch/format-unavailable"
  | "PARAMS_VERSION_UNSUPPORTED"
  | "sketch/base-stale"
  | "sketch/edit-batch-invalid"
  | "sketch/entity-kind-unsupported"
  | "sketch/entity-in-use"
  | "sketch/solver-unavailable"
  | "sketch/output-unavailable"
  | "sketch/not-authorized"
  | "sketch/lease-required"
  | "sketch/internal"
  // P1-A relations (Draft; CCB pending).
  | "sketch/relation-seed-missing"
  | "sketch/relation-seed-unsupported"
  | "sketch/relation-cycle"
  | "sketch/relation-limit"
  | "sketch/relation-invalid"
  | "sketch/relation-regeneration-failed"
  | "sketch/relation-owned-edit"
  | "sketch/relation-skipped-reference"
  | "sketch/relation-disabled"
  | "sketch/unsupported-relation-kind";

/**
 * v1.93（S4F-06 additive；Owner 2026-12-13 授权；CCB-20261213-001 受理/未签）：
 * 草图输出 receipt 的稳定原因词表。设计提交与输出生成是两个内部事务；设计成功后
 * 输出失败/禁用必须可观察，不得静默「设计成功、输出 pending」。
 */
export type SketchOutputStateReason =
  | "output-disabled"
  | "output-schema-unavailable"
  | "output-solver-unavailable"
  | "output-base-stale"
  | "output-generation-failed";

/**
 * v1.93 additive：`applySketchEdit`/`createSketchV2` 成功 receipt 上的可选输出状态。
 * 严格三分支判别联合（不是可选宽松形状）：
 * - `produced`：输出已持久化；`outputRevision` 为正整数，`outputEligible` 为布尔；
 * - `failed`：设计头已提交但输出内部事务失败；`reason` 不得为 `output-disabled`；
 * - `disabled`：输出生成被产品 gate 关闭；`reason` 只能是 `output-disabled`。
 * 字段缺省（省略）=旧后端/旧载荷，仍被接受；失败分支 DTO 不得携带本字段。
 * shared `parseSketchOutputStateV1` 执行 own-data/unknown-key/state-reason 交叉校验。
 */
export type SketchOutputStateV1 =
  | {
      readonly state: "produced";
      readonly outputRevision: number;
      readonly outputEligible: boolean;
    }
  | {
      readonly state: "failed";
      readonly reason: Exclude<SketchOutputStateReason, "output-disabled">;
    }
  | {
      readonly state: "disabled";
      readonly reason: "output-disabled";
    };

/**
 * v1.89：成功结果。`idMap` 必填（无新建身份时为空数组）；`sketchRevision`/
 * `designHash`/`journalSeq` 是本次提交后的新 head 投影。失败分支不得携带
 * revision/idMap（不得部分成功）；`opIndex`/`opId`/`path` 定位首个失败 op。
 */
export interface SketchEditSuccessV2 {
  readonly ok: true;
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly idMap: readonly SketchEditIdMapEntryV2[];
  /**
   * v1.93 additive（可省略；省略=旧后端/旧载荷）：本次编辑后的输出 receipt。
   * 设计提交成功但输出未产出时必须显式 failed/disabled，不得静默 pending。
   */
  readonly outputState?: SketchOutputStateV1;
}

export interface SketchEditFailureV2 {
  readonly ok: false;
  readonly error: string;
  readonly code: SketchEditErrorCode;
  readonly opIndex?: number;
  readonly opId?: string;
  readonly path?: string;
  readonly diagnostics?: readonly SketchDiagnostic[];
}

export type SketchEditResultV2 = SketchEditSuccessV2 | SketchEditFailureV2;

// =============================================================================
// v1.90 additive: C4 v1→v2 sketch migration RPC (default off)
// =============================================================================
//
// Owner 2026-12-09 decision (docs/architecture/OWNER-DECISION-OPTIMAL-PATH-
// 2026-12-09.md): implement mappable migration + X-30 recreate-only, with
// inventory/dry-run/report first and HITL migration after. The private
// migration service (`SketchV2Migration.ts`) existed default-off before this
// slice; these three additive methods exposed it over the SAME 1.90.0 train
// which was unpublished at that time, so that train stayed 1.90.0 — the scope
// was widened, not re-versioned (the later AF-2 W1 `getHistoryTree`
// declaration is the separate 1.91.0 additive train). CCB must sign the
// widened 1.90.0 scope; until then the methods are default-off and this is not
// a product enablement, release or Gate/Stage change.
//
// Methods:
// - `getSketchV2MigrationReport`: read-only dry-run (zero write, no ID
//   allocation, no solver/output, no EditTxn); returns the classification
//   counts, stable per-sketch items and a content-derived `reportHash`.
// - `applySketchV2Migration`: HITL commit. The request must carry the exact
//   dry-run `reportHash` and `confirm:true`; only `mappable` sketches are
//   written (one EditTxn per sketch), `needs-review`/`recreate-only` stay
//   legacy read-only. The caller is responsible for the pre-migration
//   backup; the CLI/file backup + rollback remains the supported restore
//   path (failures are reported per sketch, never as whole-batch success).
// - `verifySketchV2Migration`: read-only read-back verification (design
//   hash/revision, migration evidence, output record consistency); zero
//   write. It does not generate output/Region — C3 owns that.

/** Stable code vocabulary for the C4 migration RPC slice (default off). */
export type SketchMigrationErrorCode =
  | "sketch/migration-disabled"
  | "sketch/not-authorized"
  | "sketch/lease-required"
  | "sketch/invalid-request"
  | "sketch/format-unavailable"
  | "sketch/migration-required"
  | "sketch/base-stale"
  | "sketch/invalid-design"
  | "sketch/internal";

/** Per-sketch C4 classification (C4 inventory §3.2). */
export type SketchMigrationClassification =
  | "mappable"
  | "needs-review"
  | "recreate-only"
  | "already-v2";

/** Document-level worst-of classification (`empty` = no sketch rows). */
export type SketchMigrationDocumentClassification = SketchMigrationClassification | "empty";

/** ADR-MAP-15 §4.5 resolution states, exposed as stable per-item results. */
export type SketchMigrationReportResolution =
  | "mapped"
  | "ambiguous"
  | "missing"
  | "unsupported"
  | "legacy-unresolved";

export type SketchMigrationReportItemKind =
  | "entity"
  | "vertex"
  | "constraint"
  | "dimension"
  | "plane"
  | "externalRef"
  | "region"
  | "featureRef"
  | "document"
  | "sketch";

/** Apply scope. `recreate-only` is explicit and always zero-write. */
export type SketchMigrationScope = "mappable" | "recreate-only";

/**
 * One stable diagnostic item. `reason` is a locale-neutral kebab code
 * (C4 inventory §3.3); free-form internal messages are not part of the
 * public DTO.
 */
export interface SketchMigrationReportItem {
  readonly itemKind: SketchMigrationReportItemKind;
  readonly legacyKey?: number | string;
  readonly legacyKind?: string;
  readonly resolution: SketchMigrationReportResolution;
  readonly reason: string;
  readonly reselectRequired: boolean;
}

export interface SketchMigrationReportCounts {
  readonly total: number;
  readonly mappable: number;
  readonly needsReview: number;
  readonly recreateOnly: number;
  readonly alreadyV2: number;
  readonly legacy: number;
  readonly blocked: number;
  readonly entities: number;
  readonly vertices: number;
  readonly constraints: number;
  readonly dimensions: number;
  readonly externalRefs: number;
  readonly regions: number;
  readonly unresolvedItems: number;
}

export interface SketchMigrationSketchCounts {
  readonly entities: number;
  readonly vertices: number;
  readonly constraints: number;
  readonly dimensions: number;
  readonly externalRefs: number;
  readonly regions: number;
  readonly unresolved: number;
  readonly entitiesByKind: Readonly<Record<string, number>>;
  readonly constraintsByKind: Readonly<Record<string, number>>;
}

export interface SketchMigrationSketchReport {
  readonly sketchElementId: string;
  readonly workspaceId: string;
  readonly workspaceKind: string;
  readonly paramsVersion: 1 | 2 | null;
  readonly classification: SketchMigrationClassification;
  readonly designResolution: "mapped" | "legacy-unresolved" | "missing" | "unsupported" | "already-v2";
  readonly reason?: string;
  readonly reselectRequired: boolean;
  /** True only for mappable sketches on a writable, unblocked 1.0.4/1.0.5 document. */
  readonly commitAllowed: boolean;
  readonly planeKind: "explicit" | "defaultXY" | "unresolved";
  /** `legacy-params-v1:sha256:<hex>` over the frozen legacy snapshot. */
  readonly sourceParamsHash?: string;
  /** `sha256:<hex>` over the exact stored legacy `Sketch.params` bytes. */
  readonly preMigrationHash?: string;
  /**
   * Deterministic probe hash of the would-be design (placeholder IDs/scope);
   * not the persisted designHash. The commit result carries the real one.
   */
  readonly plannedDesignHash?: string;
  /** Existing persisted design hash (already-v2 rows only). */
  readonly designHash?: string;
  /** Migration batch id recorded in the design evidence (already-v2 rows only). */
  readonly migrationId?: string;
  readonly counts: SketchMigrationSketchCounts;
  readonly items: readonly SketchMigrationReportItem[];
}

export interface SketchMigrationReportIssue {
  readonly code: string;
  readonly message: string;
  readonly sketchElementId?: string;
  readonly count?: number;
}

/**
 * Read-only C4 dry-run report. `reportHash` is content-derived (excludes
 * `generatedAt`/`reportId`) and is the HITL confirmation token an apply
 * request must present. It is NOT a security/anti-tamper proof (SHA-256 is
 * a migration/rollback pin only).
 */
export interface SketchMigrationReport {
  readonly reportVersion: 1;
  readonly tool: string;
  readonly mode: "dry-run";
  readonly zeroWrite: true;
  readonly reportId: string;
  readonly generatedAt: string;
  /** Opaque document token (never a private path). */
  readonly documentToken: string;
  readonly schemaVersion?: string;
  readonly formatReady: boolean;
  readonly documentStatus: "disabled" | "ready" | "blocked" | "up-to-date" | "unsupported";
  readonly classification: SketchMigrationDocumentClassification;
  readonly counts: SketchMigrationReportCounts;
  readonly sketches: readonly SketchMigrationSketchReport[];
  readonly issues: readonly SketchMigrationReportIssue[];
  readonly reportHash: string;
}

export interface SketchMigrationReportSuccess {
  readonly ok: true;
  readonly report: SketchMigrationReport;
}

/** Stable failure envelope shared by the three migration methods. */
export interface SketchMigrationFailure {
  readonly ok: false;
  readonly code: SketchMigrationErrorCode;
  readonly error: string;
  readonly diagnostics?: readonly string[];
  readonly path?: string;
}

export type SketchMigrationReportResult = SketchMigrationReportSuccess | SketchMigrationFailure;

/**
 * HITL apply request. Exact shape (strict parser, no unknown keys):
 * - `reportHash`: the dry-run report's token; must equal the CURRENT dry-run
 *   report hash before anything is written (`sketch/base-stale` otherwise);
 * - `confirm: true`: explicit human confirmation; missing/false is rejected
 *   as `sketch/invalid-request`;
 * - `scope`: `"mappable"` (default, migrates report-mappable sketches) or
 *   `"recreate-only"` (explicitly acknowledges X-30 recreate-only items and
 *   performs zero writes). Recreate-only/needs-review are never written.
 *
 * A successful apply is per-sketch atomic, not document-level all-or-nothing.
 * Callers must create a backup before calling (CLI/file backup + rollback is
 * the supported restore path); this RPC cannot create or restore a file
 * backup. Idempotency: retrying the SAME confirmed `reportHash` after a
 * successful apply returns a verified no-op (no writes). If the migrated
 * design was edited, retry fails closed (`sketch/base-stale`).
 */
export interface SketchV2MigrationApplyRequest {
  readonly reportHash: string;
  readonly confirm: true;
  readonly scope?: SketchMigrationScope;
}

export type SketchMigrationApplyStatus =
  | "migrated"
  | "already-migrated"
  | "skipped-not-mappable"
  | "recreate-only";

export interface SketchMigrationApplySketch {
  readonly sketchElementId: string;
  readonly classification: SketchMigrationClassification;
  readonly status: SketchMigrationApplyStatus;
  readonly sourceParamsHash?: string;
  readonly designHash?: string;
  readonly sketchStableId?: string;
  readonly migrationIdMatches?: boolean;
  readonly reason?: string;
}

export interface SketchMigrationApplySuccess {
  readonly ok: true;
  /** True only when this call wrote at least one sketch. */
  readonly applied: boolean;
  /** True when the confirmed batch was already fully migrated (verified no-op). */
  readonly alreadyMigrated: boolean;
  readonly reportHash: string;
  /** Deterministic idempotency/batch id derived from `reportHash`. */
  readonly migrationId: string;
  readonly scope: SketchMigrationScope;
  readonly sketches: readonly SketchMigrationApplySketch[];
  /** Post-commit read-back verification succeeded (false never accompanies applied writes). */
  readonly verified: boolean;
  readonly errors: readonly string[];
}

export type SketchMigrationApplyResult = SketchMigrationApplySuccess | SketchMigrationFailure;

/** Read-only verify request: binds the check to the confirmed dry-run report. */
export interface SketchV2MigrationVerifyRequest {
  readonly reportHash: string;
}

export interface SketchMigrationVerifyCheck {
  readonly name: string;
  readonly ok: boolean;
  readonly detail?: string;
}

export interface SketchMigrationVerifySketch {
  readonly sketchElementId: string;
  readonly classification: SketchMigrationClassification;
  readonly paramsVersion: 1 | 2 | null;
  readonly sketchRevision?: number;
  readonly designHash?: string;
  readonly migrationId?: string;
  /** True when the design evidence carries the batch id derived from `reportHash`. */
  readonly migrationIdMatches: boolean;
}

/** Read-only projection of an existing `SketchOutputRecord` (no Region extraction). */
export interface SketchMigrationVerifyOutput {
  readonly sketchElementId: string;
  readonly ownerId?: string;
  readonly sketchRevision?: number;
  readonly designHash?: string;
  readonly outputRevision?: number;
  readonly extractorVersion?: string;
  readonly regionCount?: number;
}

export interface SketchMigrationVerifySuccess {
  readonly ok: true;
  /** Overall verification result (operation completed even when false). */
  readonly verified: boolean;
  readonly reportHash: string;
  /** Current dry-run hash (differs after a commit). */
  readonly currentReportHash: string;
  /** Batch id derived deterministically from `reportHash`. */
  readonly migrationId: string;
  readonly checks: readonly SketchMigrationVerifyCheck[];
  readonly errors: readonly string[];
  readonly sketches: readonly SketchMigrationVerifySketch[];
  readonly outputs: readonly SketchMigrationVerifyOutput[];
}

export type SketchMigrationVerifyResult = SketchMigrationVerifySuccess | SketchMigrationFailure;

// =============================================================================
// v1.90 additive: read-only v2 SketchOutput RPC (default off)
// =============================================================================
//
// C3 downstream consumption (W-15) requires the persisted v2 `SketchOutput`
// (RegionId/signature/loops/curves/validity) to be readable by feature/UI
// consumers. `getSketchV2Output` exposes the ALREADY persisted 1.0.5
// `SketchOutputRecord` as strict shared DTOs. It is a **read-only** method:
// it never generates/rebuilds output, never solves, never writes, never
// allocates IDs and never falls back to legacy `Sketch.params`. The backend
// handler is default-off (`SKETCH_V2_OUTPUT_RPC=off`) and returns the stable
// `sketch/output-unavailable` envelope with reason `rpc-disabled` before any
// request parsing or document read. This is not a product enablement, release,
// Gate/Stage change or 1:1 claim.

/**
 * Stable reason vocabulary for `getSketchV2Output` unavailability
 * (locale-neutral). The reason is diagnostic; every failure withholds the
 * output entirely (no partial `SketchOutput`).
 *
 * - `rpc-disabled`: `SKETCH_V2_OUTPUT_RPC` is off (default);
 * - `not-authorized`: the doc.read ACL/session gate denied the call;
 * - `not-v2` / `format-unavailable`: legacy row or document format gate;
 * - `missing` / `ambiguous`: no / more than one stored output record;
 * - `unsupported-version` / `invalid-envelope`: record version/payload fails
 *   the strict 1.0.5 envelope validation (including a 1.0.4 legacy stub);
 * - `scope-mismatch` / `stale-revision` / `stale-design-hash`: stored pins do
 *   not match the current design head;
 * - `not-solved` / `under-constrained` / `output-ineligible` / `solve-mismatch`:
 *   solve/output gate rejection;
 * - `internal`: unexpected backend failure (details stay in diagnostics logs).
 */
export type SketchV2OutputUnavailableReason =
  | "rpc-disabled"
  | "not-authorized"
  | "not-v2"
  | "format-unavailable"
  | "missing"
  | "ambiguous"
  | "unsupported-version"
  | "invalid-envelope"
  | "scope-mismatch"
  | "stale-revision"
  | "stale-design-hash"
  | "not-solved"
  | "under-constrained"
  | "output-ineligible"
  | "solve-mismatch"
  | "internal";

/**
 * v1.90 C3 additive: strict ready branch. `output` is the shared persisted
 * `SketchOutput` (the same value the 1.0.5 record embeds; no second output
 * DTO). Envelope pins mirror the record/design head; `outputRevision` is the
 * advisory per-sketch output generation (positive integer).
 */
export interface SketchV2OutputReadReady {
  readonly kind: "ready";
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly outputRevision: number;
  readonly output: SketchOutput;
}

/** v1.90 C3 additive: stable unavailable branch (never carries a partial output). */
export interface SketchV2OutputReadUnavailable {
  readonly kind: "unavailable";
  readonly code: "sketch/output-unavailable";
  readonly reason: SketchV2OutputUnavailableReason;
  readonly diagnostics?: readonly SketchDiagnostic[];
}

/** v1.90 C3 additive: `getSketchV2Output` response. */
export type SketchV2OutputReadResultV1 =
  | SketchV2OutputReadReady
  | SketchV2OutputReadUnavailable;

// =============================================================================
// v1.90 additive: default-off v2 sketch CREATION RPC (W-03)
// =============================================================================
//
// Cutover W-03: the legacy `insertSketch` FeatureOp creates an empty legacy
// row that has no v2 design, so a new document cannot enter the v2 editor.
// This additive method creates the sketch element AND the empty v2 design in
// ONE server-side `EditTxn` (one undo removes both). It does NOT change the
// legacy `insertSketch` contract/behavior and does NOT write the v2 design
// into legacy `params`.
//
// The backend method is default-off (`SKETCH_V2_CREATE=off`): an off/invalid
// gate returns the stable `sketch/create-v2-disabled` envelope before parsing
// the request, with zero writes. `on` still requires the standard session/ACL
// /write-lease/document-version/format/CommandJournal gates. Same unpublished
// 1.90.0 train as the other additive methods; CCB must sign the widened
// scope. This is not a product enablement, release or Gate/Stage change.

/** Stable create-v2 failure vocabulary (locale-neutral). */
export type CreateSketchV2ErrorCode =
  | "sketch/create-v2-disabled"
  | "sketch/invalid-request"
  | "sketch/not-authorized"
  | "sketch/lease-required"
  | "sketch/format-unavailable"
  | "sketch/workspace-mismatch"
  | "sketch/solver-unavailable"
  | "sketch/idempotency-conflict"
  | "sketch/idempotency-corrupt"
  | "sketch/internal";

/**
 * Strict creation request (unknown keys are rejected):
 * - `plane`: complete finite orthonormal right-handed `SketchPlaneFrame`
 *   (the persisted v2 design plane snapshot);
 * - `name?`: optional sketch display name (trimmed, 1..120 chars);
 * - `workspaceId?`/`workspaceKind?`: optional scope declaration. When
 *   `partStudioId` is supplied, `workspaceId` must equal it when present;
 *   `workspaceKind` currently accepts only `partStudio`;
 * - `idempotencyKey?`: retry key; same key + same request returns the original
 *   committed receipt with zero writes, a different payload fails closed;
 * - `seed?`: test/embedding seed hint. A production solver port may override
 *   it with a server-derived seed; clients cannot force solver determinism.
 */
export interface CreateSketchV2RequestV1 {
  readonly requestVersion: 1;
  readonly plane: SketchPlaneFrame;
  readonly name?: string;
  readonly workspaceId?: string;
  readonly workspaceKind?: "partStudio";
  readonly idempotencyKey?: string;
  readonly seed?: number;
}

/** Solver summary on the create success branch (mirrors the write-success shape). */
export interface CreateSketchV2SolveSummary {
  readonly status: SketchSolveStatus;
  readonly dof: number;
  readonly outputEligible: boolean;
  readonly diagnostics: readonly SketchDiagnostic[];
}

/**
 * Success branch. `sketchElementId` is the BIS `LubanCAD.Sketch` element id
 * used by the existing sketch open/read path; `sketchId` is the canonical
 * `lbid_` design identity. `baseRevision` is always 0 (a create has no prior
 * revision). `idMap` is always empty for a create and is reserved so callers
 * can share the write-success shape.
 */
export interface CreateSketchV2SuccessV1 {
  readonly ok: true;
  readonly kind: "v2";
  readonly sketchElementId: string;
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly baseRevision: 0;
  readonly idMap: readonly SketchEditIdMapEntryV2[];
  readonly solve: CreateSketchV2SolveSummary;
  /**
   * v1.93 additive（可省略；省略=旧后端/旧载荷）：创建后输出 receipt。
   * 创建成功但输出未产出时必须显式 failed/disabled，不得静默 pending。
   */
  readonly outputState?: SketchOutputStateV1;
}

/** Failure branch: never carries a design/revision (no partial success). */
export interface CreateSketchV2FailureV1 {
  readonly ok: false;
  readonly code: CreateSketchV2ErrorCode;
  readonly error: string;
  readonly path?: string;
  readonly opIndex?: number;
  readonly diagnostics?: readonly SketchDiagnostic[];
}

export type CreateSketchV2ResultV1 = CreateSketchV2SuccessV1 | CreateSketchV2FailureV1;

// =============================================================================
// v1.90 additive: default-off v2 sketch DELETION RPC (D1)
// =============================================================================
//
// The v2 sketch lifecycle already has create (W-03) and ordered edit
// (`applySketchEdit`) but no deletion. The legacy `deleteSketch` FeatureOp has
// no design pin, no stable error vocabulary, no idempotency and no v2 design/
// output/identity cleanup; it must not be the v2 deletion path. This additive
// method is the ONLY v2 deletion transport:
//
// - strict request (canonical `lbid_` sketchId, optional element-id
//   consistency, mandatory revision/designHash pins, mandatory retry key);
// - fail-closed reference guard (any persisted feature row that structurally
//   references the sketch rejects the delete with stable referrers);
// - one server-side `EditTxn` (drive edges + solved cache + identity tombstones
//   + element/aspect cascade + CommandJournal delete event + one save);
// - replay of the same key + payload returns the original receipt with zero
//   writes; a different payload fails closed;
// - legacy `deleteSketch` keeps serving legacy rows; when the backend
//   `SKETCH_V2_DELETE` gate is on it must reject v2 rows with
//   `sketch/delete-v2-required` instead of deleting them.
//
// Same unpublished 1.90.0 train at that time (no interfaceVersion bump in that
// train); CCB must sign the widened scope. Backend default is off; this is not
// a product enablement, release or Gate/Stage change.

/** Stable delete-v2 failure vocabulary (locale-neutral). */
export type DeleteSketchV2ErrorCode =
  | "sketch/delete-v2-disabled"
  | "sketch/invalid-request"
  | "sketch/not-authorized"
  | "sketch/lease-required"
  | "sketch/format-unavailable"
  | "sketch/not-v2"
  | "sketch/not-found"
  | "sketch/sketch-id-mismatch"
  | "sketch/base-stale"
  | "sketch/referenced-by-feature"
  | "sketch/delete-reference-scan-failed"
  | "sketch/workspace-mismatch"
  | "sketch/idempotency-conflict"
  | "sketch/idempotency-corrupt"
  | "sketch/journal-unavailable"
  | "sketch/invalid-design"
  | "sketch/internal";

/**
 * Strict deletion request (unknown keys are rejected):
 * - `sketchId`: canonical `lbid_` design identity (never a legacy element id);
 * - `sketchElementId?`: optional consistency check; when present it must
 *   resolve to the same row;
 * - `baseRevision`/`baseDesignHash`: the design head the user is deleting;
 *   either mismatch is `sketch/base-stale` with zero writes;
 * - `idempotencyKey`: required retry key; same key + same canonical payload
 *   returns the original receipt, a different payload fails closed;
 * - `workspaceId?`/`workspaceKind?`: optional scope declaration (only
 *   `partStudio`), must agree with the call's `partStudioId` when both exist.
 */
export interface DeleteSketchV2RequestV1 {
  readonly requestVersion: 1;
  readonly sketchId: SketchId;
  readonly sketchElementId?: string;
  readonly baseRevision: SketchRevision;
  readonly baseDesignHash: string;
  readonly idempotencyKey: string;
  readonly workspaceId?: string;
  readonly workspaceKind?: "partStudio";
}

/**
 * Success receipt. `deletedRevision`/`deletedDesignHash` are the design head
 * that was actually deleted (never a fabricated post-delete revision).
 * `journalSeq` is the ADR-MAP-09 CommandJournal delete-event seq (not a design
 * revision). `tombstonedIdentityCount` is the number of naming records moved
 * to `tombstoned` by this command (top-level sketch + owned plane/feature/
 * entity/vertex/constraint/region closure).
 */
export interface DeleteSketchV2SuccessV1 {
  readonly ok: true;
  readonly kind: "v2";
  readonly sketchId: SketchId;
  readonly deletedRevision: SketchRevision;
  readonly deletedDesignHash: string;
  readonly journalSeq: number;
  readonly tombstonedIdentityCount: number;
}

/**
 * Failure branch: never carries a deleted revision/hash/journal seq (no
 * partial success). `referrers` is present only for
 * `sketch/referenced-by-feature`: deduplicated, bounded feature/sketch ids
 * (no free-text design data).
 */
export interface DeleteSketchV2FailureV1 {
  readonly ok: false;
  readonly code: DeleteSketchV2ErrorCode;
  readonly error: string;
  readonly path?: string;
  readonly referrers?: readonly string[];
  readonly diagnostics?: readonly SketchDiagnostic[];
}

export type DeleteSketchV2ResultV1 = DeleteSketchV2SuccessV1 | DeleteSketchV2FailureV1;

export abstract class LubanFeatureRpcInterface extends RpcInterface {
  /**
   * 接口名必须是干净标识符：BentleyCloudRpcProtocol 的 URL 操作路径按 "-" 与 "/"
   * 切分解析（itwinjs-core BentleyCloudRpcProtocol.getOperationFromPath），
   * "luban-cad/features-v1" 这类带 "/" "-" 的名字永远无法被 HTTP RPC 寻址
   * （T6.6 连通冒烟实证：解析退化为接口名 "features"）。同 LubanRpcInterface 惯例。
   */
  public static interfaceName = "LubanFeatureRpcInterface";
  public static interfaceVersion = "1.94.0";

  /** 前端消费方入口（同 LubanRpcInterface.getClient 模式） */
  public static getClient(): LubanFeatureRpcInterface {
    return RpcManager.getClientForInterface(LubanFeatureRpcInterface);
  }

  /**
   * B-model P2.2 v1.18：列 Part Studio 注册表（纯读——不初始化、不建分区；空文档=[]）。
   * 顺序=metadata.order 升序、同序按分区 ECInstanceId；无元数据的 P1 标签 name=id/order=0。
   */
  public async listPartStudios(_iModelKey: string): Promise<PartStudioInfo[]> { return this.forward(arguments); }
  /**
   * B-model P2.2 v1.18：创建 Part Studio（唯一创建者）——显式初始化 def/phys model + init
   * BodySolid，并在 def 分区 JsonProperties.luban.partStudio 写注册表元数据。
   * 空/scoped 文档可建；legacy/mixed/unknown 文档诚实拒收；名称 trim 后非空且 ≤120 字符。
   * `sessionId` 必填且须持有该 iModel 的写租约（assertHeld 失败→拒收，不建任何东西）。
   */
  public async createPartStudio(_iModelKey: string, _name: string, _sessionId: string): Promise<PartStudioInfo> { return this.forward(arguments); }
  /**
   * B-model P2.2 v1.18：重命名 Part Studio（仅改元数据；id/order/createdAt 保持）。
   * 不存在/legacy scope 诚实拒收；名称校验同 createPartStudio；`sessionId` 必填且须持写租约。
   */
  public async renamePartStudio(_iModelKey: string, _partStudioId: string, _name: string, _sessionId: string): Promise<PartStudioInfo> { return this.forward(arguments); }
  /**
   * B-model P2.2 v1.18：删除 Part Studio（只删本 scope 的 features/sketches/bodies/OpLog/
   * def+phys models/分区；共享 SpatialCategory 与其它 scope 不受影响）。**最后一个完整 scope
   * 拒删**（抛错）；**同一事务写持久 tombstone**——已删 scope 的惰性初始化/读写不得复活。
   * `sessionId` 必填且须持写租约。
   */
  public async deletePartStudio(_iModelKey: string, _partStudioId: string, _sessionId: string): Promise<void> { return this.forward(arguments); }

  /** B-model v1.17：可选 `partStudioId`——缺省=legacy 单工作室读面（旧行为逐字）。 */
  public async getFeatureTree(_iModelKey: string, _partStudioId?: string): Promise<FeatureTreeEntry[]> { return this.forward(arguments); }

  /**
   * v1.91/v1.92（AF-2 W1 + 1.92 sketch owner 导出；Owner 已批准方向；
   * **CCB-20261211-003 受理/未签**；additive 只读，default off）：历史树 typed
   * 只读面。**方法名/参数不变，不新增 RPC 方法**。
   *
   * 返回共享读面的 additive union：
   * - 旧数据（纯 feature/legacy、无 canonical sketch 行）→
   *   `HistoryTreeReadResultV1`（`history-tree-read/1`；`base` 只读快照 pin +
   *   canonical `rows` + 显式 `deferredRows` + `legacyRows` + display-only
   *   `order`/`display` + 非致命 `diagnostics` + 诚实 `source`）；
   * - 含 canonical sketch 行 → `HistorySketchTreeReadResultV192`
   *   （`history-tree-read/2` + `contractVersion 'map-history-sketch-owner/1'`；
   *   canonical `HistoryRowV192` + feature/sketch 端口 union）。
   * 两种结果不会混版本；`history-tree-read/1` 的语义逐字不变（D-EX-5）。
   *
   * **只读/零写**：不触发 rebuild/几何求值，不分配 ID，不写 params/BIS/journal/
   * cache/undo/push/ACL，不获取写租约。**旧 `getFeatureTree` 逐字不变**，本方法
   * 不替换它；scope 参数语义与 `getFeatureTree` 相同（缺省=legacy 单工作室读面）。
   * 未启用/无 canonical base 时必须是显式不可用（稳定码，建议
   * `history/read-disabled`），不得返回空树或伪造 canonical rows/base。
   *
   * 方法面落地不等于 backend handler、能力启用、冻结或发布；backend 实现与
   * web 接线按 AF-2 后续波次另行授权。
   */
  public async getHistoryTree(_iModelKey: string, _partStudioId?: string): Promise<HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192> { return this.forward(arguments); }
  /** B-model v1.17：可选 `partStudioId`——缺省=legacy 写路径（含 legacy 写保护：库内有 scoped 分区即拒收）。 */
  public async applyFeatureOp(_iModelKey: string, _op: FeatureOp, _sessionId: string, _partStudioId?: string): Promise<FeatureOpResult> { return this.forward(arguments); }
  /**
   * C7 v1.86：把同一用户命令的多个 FeatureOp 作为一个 native operation group 提交。
   * 一次 undo 回退整组；成员失败整组回滚；空组 no-op；组内不 push。
   * `results` 为逐项结果（诊断/审计）；`ok=false` 表示整组未提交。
   */
  public async applyFeatureOps(_iModelKey: string, _ops: FeatureOp[], _sessionId: string, _partStudioId?: string): Promise<FeatureOpGroupResult> { return this.forward(arguments); }
  public async acquireWriteLease(_iModelKey: string, _sessionId: string, _user?: string): Promise<{ ok: boolean; holder?: string }> { return this.forward(arguments); }
  public async releaseWriteLease(_iModelKey: string, _sessionId: string): Promise<void> { return this.forward(arguments); }

  /** M3-a v1.1：op 预览（不提交事务，回报受影响特征）；B-model v1.17 可选 `partStudioId`（缺省=legacy 读面） */
  public async previewFeatureOp(_iModelKey: string, _op: FeatureOp, _sessionId: string, _partStudioId?: string): Promise<PreviewResult> { return this.forward(arguments); }
  /** M3-a v1.1：拾取元素子实体 → 边引用（edgeRefs 表单值的寻址端点；M6-d v1.9 起
   * ref=边自身持久 id 单引用——邻接通道门禁 + op31 边语义换号，面对对已退役）。 */
  public async resolveEdgeRef(_iModelKey: string, _elementId: string, _subEntityId: number): Promise<{ ok: boolean; ref?: FilletEdgeRef; error?: string }> { return this.forward(arguments); }
  /** RW2-T7 v1.5：拾取元素面 → 持久拓扑 id（faceRefs/shell faces 表单值的寻址端点；op31 topologyIdFromSubEntity） */
  public async resolveFaceRef(_iModelKey: string, _elementId: string, _subEntityId: number): Promise<{ ok: boolean; ref?: LubanTopologyId; error?: string }> { return this.forward(arguments); }

  /**
   * v1.89（ADR-MAP-17 Q7-A；default-off，公共方法默认关闭）：Q-7 QuerySpec 只读解析。
   *
   * **只读/零写**：不获取写租约、不写 BIS/EC/`params`/cache/receipt/journal、
   * 不分配持久 ID、不建 `TopologyBinding`/undo group、不推进 `journalSeq`、
   * 不物化 artifact、不调用 GeometryService。返回既有 `QueryResolveResponseV2`
   * （四态 `QueryResolutionV2` 信封或稳定错误码 blocked 信封），不是第二套 Query DTO。
   *
   * **严格解析（接收端义务）**：handler 必须用 shared `modeling/query-resolve.ts` 的
   * `parseQueryResolveRequestV2` / `parseQueryResolveResponseV2` 做 own-data 严格校验
   * （未知 key/accessor/非 plain/head pin/跨 revision token 等 fail-closed）；本方法
   * 只声明 RPC 面，不含 handler、resolver 或额度实现。
   *
   * **preview/compile**：`request.previewOnly=true` 是零写预检；缺省为 compile 只读解析。
   * 两者共用同一 resolver/validate/digest 路径；任何结果（含 preview）不得持久化，
   * commit 必须在 FeatureOp 写事务内重新 parse/resolve。
   *
   * **全有或全无**：一个请求只回答一个 QuerySpec；失败态不返回可拼接 partial refs，
   * `anchorBindings` 仅 `status="resolved"` 时出现。`sessionId` 是认证会话绑定
   * （须与 `request.sourceToken`/服务端 session 权威一致），不是 `partStudioId`；
   * canonical scope 为 `request.scope.workspaceRef`（Q7-P1 本切片裁决）。
   */
  public async resolveQuerySpec(
    _iModelKey: string,
    _request: QueryResolveRequestV2,
    _sessionId: string,
  ): Promise<QueryResolveResponseV2> { return this.forward(arguments); }

  /** M3-a v1.1：按特征类型取参数表单模型（前端动态渲染） */
  public async getFeatureFormModel(_iModelKey: string): Promise<FeatureFormModel> { return this.forward(arguments); }

  /** M3-b v1.2：读单张草图（实体+约束+解算状态；不存在返回 undefined）；B-model v1.17 可选 `partStudioId` */
  public async getSketch(_iModelKey: string, _sketchId: string, _partStudioId?: string): Promise<SketchDto | undefined> { return this.forward(arguments); }
  /** M3-b v1.2：列 iModel 内全部草图（摘要读面）；B-model v1.17 可选 `partStudioId`（缺省=legacy 全库读面） */
  public async listSketches(_iModelKey: string, _partStudioId?: string): Promise<SketchSummaryDto[]> { return this.forward(arguments); }

  /**
   * v1.89（D-2026-12-08-06 / ADR-MAP-21；default-off）：v2 设计只读面。
   * 返回 `SketchDefinitionV2` + `sketchRevision`/`designHash`/`journalSeq`；
   * 不可用时返回稳定码（不返回部分设计、不降级 legacy）。零写：不迁移、不分配 ID、
   * 不 rebuild、不生成 region/output、不写 cache/journal。legacy `getSketch` 不变。
   * `partStudioId` 为可选 scope 提示（语义同既有读面）；`sessionId` 不适用（只读）。
   */
  public async getSketchDesign(_iModelKey: string, _sketchId: string, _partStudioId?: string): Promise<SketchDesignReadResultV2> { return this.forward(arguments); }

  /**
   * v1.89（D-2026-12-08-06 / ADR-MAP-21；default-off）：有序 sketch v2 编辑批次。
   * 一次调用 = 一个 EditTxn/undo group：全有或全无；首个 op 失败整批零写并返回
   * `opIndex`/`opId`/稳定 code。写路径仍须经 FeatureOp/写租约/ACL/事务/审计边界
   * （`sessionId` 必填且须持写租约）；ID 只由服务端 NamingService 在事务内分配并回传
   * `idMap`。不提供 drag、不提供第二草图写 API、不写 legacy `updateSketch` 通道。
   * v1.90 additive（Draft ADR `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10`，
   * default off）：同一有序批次可含 `createRelation`/`updateRelation`/
   * `deleteRelation`/`skipRelationInstance`（Mirror 首切片；其它 kind 稳定
   * `rpc-v2/unsupported-relation-kind`）与 `idMap.kind:"relation"`；不新增
   * 第二写方法、不接产品入口。
   */
  public async applySketchEdit(_iModelKey: string, _request: SketchEditRequestV2, _sessionId: string, _partStudioId?: string): Promise<SketchEditResultV2> { return this.forward(arguments); }

  /**
   * v1.90 additive（W-03 cutover；default-off，CCB 未签收）：新建 v2 草图。
   *
   * 单一服务端 `EditTxn` 内创建草图元素 + 空 v2 design（entities/vertices/
   * constraints/externalRefs 为空；plane 为请求的完整有限正交右手架；revision=1；
   * designHash/journalSeq 由服务端写入）——一次标准 undo 删除整张草图。
   * 设计提交后按既有 WithOutput 语义尝试生成 output（独立内部事务；失败不
   * 回滚已提交设计，也不把创建变成失败）。
   *
   * 门：`SKETCH_V2_CREATE=off`（默认/非法 fail-closed）直接返回稳定
   * `sketch/create-v2-disabled`（不解析请求、零写）；`on` 仍须 session/ACL/
   * 写租约/文档版本门/格式门/CommandJournal authority。请求与响应都必须经
   * 接收端 shared 严格 parser 校验（unknown key/非 plain 对象/非正交右手架/
   * 非法 name 一律 fail-closed）。
   *
   * 不修改 legacy `insertSketch` 契约/行为；不把 v2 design 写入 legacy `params`
   * （元素仅保留空 bootstrap params）；不提供第二套写 API。
   * `partStudioId` 为可选 scope；缺省=legacy 单工作室读写面（逐字旧行为）。
   */
  public async createSketchV2(
    _iModelKey: string,
    _request: CreateSketchV2RequestV1,
    _sessionId: string,
    _partStudioId?: string,
  ): Promise<CreateSketchV2ResultV1> { return this.forward(arguments); }

  /**
   * v1.90 additive（D1 v2 sketch delete lifecycle；default-off，CCB 未签收）：
   * 删除一张 v2 草图（唯一 v2 删除语义）。
   *
   * 门：`SKETCH_V2_DELETE=off`（默认/非法 fail-closed）在解析请求、寻址/读文档
   * 之前返回稳定 `sketch/delete-v2-disabled`，零写；`on` 仍须 session/ACL/
   * 写租约/文档版本门/格式门/CommandJournal authority。
   *
   * 请求与响应都必须由接收端 shared 严格 parser 校验（unknown key/非 plain/
   * 非 canonical id/非法 pins/非法 retry key 一律 fail-closed）。服务端语义：
   * 引用守卫（任一 feature 行结构引用该草图 -> `sketch/referenced-by-feature`
   * + referrers，零写）→ 单一 `EditTxn`（清 drive/投影边、删 solved cache、
   * 身份账本 tombstone、`deleteElement` 随元素级联 design/solve/output
   * aspects、追加 CommandJournal 删除事件、一次 save）。一次删除 = 一次标准
   * undo；失败零部分成功。幂等：同 key + 同 payload 返回原 receipt（零写），
   * 不同 payload `sketch/idempotency-conflict`；receipt 与当前文档矛盾时
   * `sketch/idempotency-corrupt`（绝不二次删除）。
   *
   * legacy `deleteSketch` 不变；`SKETCH_V2_DELETE=on` 时 legacy 对 v2 行稳定
   * 拒收 `sketch/delete-v2-required`（错误文本承载稳定码）。不新增第二套
   * 通用元素删除入口；不写 legacy `Sketch.params`。
   */
  public async deleteSketchV2(
    _iModelKey: string,
    _request: DeleteSketchV2RequestV1,
    _sessionId: string,
    _partStudioId?: string,
  ): Promise<DeleteSketchV2ResultV1> { return this.forward(arguments); }

  /**
   * v1.90 additive（Owner 2026-12-09 C4 decision；default-off，CCB 未签收）：
   * C4 v1→v2 草图迁移只读 dry-run 报告。
   *
   * 零写：不分配 ID、不 solver/output、不发事务、不写 journal/cache；报告只
   * 分类现有草图行为 mappable / needs-review / recreate-only / already-v2，
   * 返回逐树形计数、稳定 items 与内容派生的 `reportHash`（HITL 确认令牌）。
   * 报告是文档级的（覆盖全部草图行）；`partStudioId` 只作 scope 提示，必须
   * 指向存在的 Part Studio，当前不缩小报告范围。`sessionId` 只读可省略。
   * 方法门：`SKETCH_V2_MIGRATION_RPC=off`（默认）返回稳定
   * `sketch/migration-disabled`，不解析参数、不读设计。
   */
  public async getSketchV2MigrationReport(
    _iModelKey: string,
    _partStudioId?: string,
    _sessionId?: string,
  ): Promise<SketchMigrationReportResult> { return this.forward(arguments); }

  /**
   * v1.90 additive（Owner 2026-12-09 C4 decision；default-off，CCB 未签收）：
   * HITL 确认后的 C4 迁移提交。
   *
   * `request.reportHash` 必须等于调用时重新计算的 dry-run `reportHash`，
   * 且 `confirm:true`；每个 mappable 草图一个 EditTxn，needs-review/
   * recreate-only 一律不写。逐项报告，绝不整批假成功；失败/部分应用由调用方
   * 用迁移前备份回滚（本方法不创建/恢复文件备份）。幂等：同一 `reportHash`
   * 成功后重试返回已验证 no-op；迁移后用户已编辑（nominalSource 已清除）时
   * 重试 `sketch/base-stale` 零写。写路径沿用写租约/ACL/session/审计
   * （`sessionId` 必填且须持写租约）。
   */
  public async applySketchV2Migration(
    _iModelKey: string,
    _request: SketchV2MigrationApplyRequest,
    _sessionId: string,
    _partStudioId?: string,
  ): Promise<SketchMigrationApplyResult> { return this.forward(arguments); }

  /**
   * v1.90 additive（Owner 2026-12-09 C4 decision；default-off，CCB 未签收）：
   * C4 迁移只读回读校验。
   *
   * 校验当前 v2 行的设计 hash/revision、迁移证据（migrationId/sourceParamsHash）、
   * NamedRecord 身份与已存在的 SketchOutputRecord 的 designHash/revision 一致性；
   * `reportHash` 绑定被确认的 dry-run 批次（提交后当前报告 hash 变化，因此按
   * 派生 batch id 查找迁移证据）。零写：不重算 output/Region、不重建、不迁移。
   */
  public async verifySketchV2Migration(
    _iModelKey: string,
    _request: SketchV2MigrationVerifyRequest,
    _sessionId: string,
    _partStudioId?: string,
  ): Promise<SketchMigrationVerifyResult> { return this.forward(arguments); }

  /**
   * v1.90 additive（Owner 2026-12-09 C3 read slice；default-off，CCB 未签收）：
   * 只读读取已持久化的 v2 `SketchOutput`（1.0.5 `SketchOutputRecord`）。
   *
   * 返回 ready（sketchId / sketchRevision / designHash / outputRevision +
   * 共享 `SketchOutput`，含 RegionId/signature/loops/curves/validity）或稳定
   * `sketch/output-unavailable`（reason 见 `SketchV2OutputUnavailableReason`）。
   * 响应必须由接收端用 shared `validateSketchV2OutputReadResultV1` 严格校验
   * （unknown key、canonical ID、Region/loop 形状、outputRevision 正整数；
   * 不合法 fail-closed）。
   *
   * **只读/零写**：不生成/重建 output、不 solve、不写 BIS/journal/cache、
   * 不分配 RegionId、不迁移、不回退 legacy `Sketch.params`。stored record 必须
   * 与当前 design head（revision/designHash/scope）严格一致且通过
   * `consumeSketchOutput` 门；否则不返回任何部分输出。方法门：
   * `SKETCH_V2_OUTPUT_RPC=off`（默认）返回 `rpc-disabled`，不解析 sketchId、
   * 不打开/读取文档。`partStudioId` 为可选 scope 提示（语义同既有读面）；
   * `sessionId` 不适用（只读）。
   */
  public async getSketchV2Output(
    _iModelKey: string,
    _sketchId: string,
    _partStudioId?: string,
  ): Promise<SketchV2OutputReadResultV1> { return this.forward(arguments); }

  /** v1.71（ADR-0020）：读当前 Part Studio 变量表（缺省=legacy scope 读面）。纯读，无租约门禁；
   * 变量表元素按需创建，旧库无该元素时返回空数组。 */
  public async getVariables(_iModelKey: string, _partStudioId?: string): Promise<VariableDto[]> { return this.forward(arguments); }

  /** B6 M-A3.1 v1.15：body 读面（只读，无租约门禁）——authored body（含 consumed 的 active=false），
   * 按 bodyKey 升序；直改副本/orphan 不在读面。M3.2 的树/参数面板消费。 */
  public async getBodies(_iModelKey: string, _partStudioId?: string): Promise<BodyInfo[]> { return this.forward(arguments); }

  /** v1.19：body 质量属性只读面（无租约门禁；authored/active body 逐个体积/质心/表面积）。
   * 缺省 Part Studio=legacy 单工作室读面（与 getBodies 同锚）。 */
  public async getMassProperties(_iModelKey: string, _partStudioId?: string): Promise<MassPropertiesDto[]> { return this.forward(arguments); }

  /** v1.70（Onshape 树内联重命名）：只改特征/草图行显示名
   * （jsonProperties.luban.feature.name；草图行同在树内、同一 RPC），不动
   * params/orderKey/依赖图；名称 trim 后非空且 ≤120 字符。
   * `sessionId` 必填且须持写租约；只接受本 studio 内的特征/草图（跨 studio 拒收）。
   * 不创建历史特征、不写 OpLog；保存为普通 briefcase 事务（可撤销）。 */
  public async renameFeature(_iModelKey: string, _featureId: string, _name: string, _sessionId: string, _partStudioId?: string): Promise<RenameResult> { return this.forward(arguments); }

  /** v1.70：只改 authored body 显示名（userLabel + jsonProperties.luban.body.name ——
   * `getBodies[].name` 读面来源），不动几何/特征图；校验/租约/scope 同 renameFeature。 */
  public async renameBody(_iModelKey: string, _bodyId: string, _name: string, _sessionId: string, _partStudioId?: string): Promise<RenameResult> { return this.forward(arguments); }
}
