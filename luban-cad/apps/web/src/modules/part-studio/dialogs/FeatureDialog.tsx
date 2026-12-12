/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * FeatureDialog（M3 Task 6；M4 Task 6 提交接线）：特征编辑非模态内联面板
 * （对齐 os-31）——
 * - 非模态：role=dialog + aria-modal=false + 无 backdrop 遮罩，画布区左上角
 *   内联定位（PartStudioCanvas 宿主）；对话框打开期间画布可持续拾取、
 *   视图可旋转缩放（os-31 采集对齐）；
 * - 顶置 ✓确认/✗取消（标题行首，绿✓/红✗）；
 * - 布尔作用域双页签：结果类型（实体|曲面|薄壁）× 布尔作用域（新建|加入|
 *   移除|相交），role=tablist + aria-selected；
 * - 芯片式实体选择框：初始实体（props 注入）渲染 chips + ×移除；快速拾取
 *   经 useCanvasSelection 把 store.canvas.selection 回流成 chips（按 id
 *   去重）——T5 选择驱动 hooks 的 T6 消费面（progress.md T5↔T6 一致）；
 * - 距离 + 折叠段：距离（M4-T6 新增——insertFeature extrude 的唯一可编辑
 *   量，默认 10）/方向（默认展开，正向/反向下拉）/起始偏移/对称（勾选）/
 *   拔模，aria-expanded 开合语义；
 * - 底部（M6-c T5 对齐采集规格 12-dialog-extrude-1.png：底部=透明度滑杆 +
 *   成品 + ?）：透明度滑杆（0-100，缺省 0=不透明）+ 成品按钮（=✓ 确认出口，
 *   M3 期即成品文案）+ ? 帮助（展开文案）。**透明度语义=实时预览透明度**
 *（2026-11-02 接线：0→Onshape 默认灰体 alpha 0.42；100→0.06）——见下方实时预览段。
 *   M3 期的回滚滑杆撤出对话框（采集权威：Onshape 回滚条在特征树底部非对话框
 *   内——树回滚条归 backlog 单裁，不在本对话框复活）。
 *
 * 实时几何预览（2026-11-02，按 Onshape live 规则重做——禁止自由配色/叠影）：
 * - Onshape 证据：`.superpowers/sdd/onshape-tutorial2-analysis/recapture-2026-11-01/
 *   feature-extrude-1/2/3.png`、`feature-revolve-1.png`、`feature-fillet-1.png`：
 *   新增体积 = **半透明灰色实体**（受光、与既有实体互相深度遮挡）；选中草图
 *   面域 = **橙色半透明填充 + 橙色描边**；圆角已选边 = 橙色加粗；取消即消失。
 * - 数据源 = 同一 getSketch 响应的 entities + plane + regions；参数（面域/
 *   距离/对称/方向；旋转=面域/轴/角度）→ internal/feature-preview 纯函数生成
 *   世界几何（extrude=双副本+侧面四边形+端盖+选中面环；revolve=绕轴四边形/
 *   稀疏环线+选中面环）→ FeaturePreviewOverlay 注册 **WorldDecoration**
 *   （GraphicType.WorldDecoration：深度测试开启，在 3D 场景内渲染）。
 * - 仅 UI 近似：不写库、不调内核；提交仍走 applyOp 真实求值。当前仅
 *   extrude/revolve 有可精确由草图构造的预览；fillet/loft/sweep/mirror/pattern/
 *   boolean 的结果几何需要内核预览通道，未实现前**不伪造**（Onshape 均有预览，
 *   属已知差距；圆角仅先把已选边高亮对齐为橙色）。
 * - 单测锚：feature-preview.test（几何/过滤/旋转/闭环）；e2e tutorial2
 *   T2_SHOWCASE=1 在三个拉伸与旋转对话框断言预览几何计数 >0 并截图。
 *
 * 提交接线（M4-T6 拉伸闭环）：mode='new' 且 applyOp 在场时，✓/成品 →
 * `applyOp({ kind: 'insertFeature', featureType, params })`；成功 → toast
 *（IModelApp.notifications 标准通道，与保存错误面同管道）+ onConfirm（宿主
 * closeDialog——组件不自销，受控口径）；失败 → 就地 Alert（六态 error），
 * 对话框不关闭；提交中禁重入（两出口禁用）。非法距离校验先行（不发起 op）。
 *
 * 拉伸草图通道（M6-a T6，解「空 profile 死结」的前端最后一环）：extrude 的
 * 新建提交改走草图寻址——`params: { profile: [], distance, sketchId,
 * regionIndex }`（shared v1.6 互斥语义：sketchId 在场时 profile 须空数组，
 * 后端 zod 拒收裸空 profile；M6-c T3 起面域寻址升级为 regions 多选数组，
 * regionIndex 不再发——见下方 M6-c T3 段）。数据源裁决（两路取内聚者）：
 * - 草图列表 = 宿主（Session）自 useFeatureSystem.tree 过滤 featureType===
 *   'sketch' 经 mapFeatureEntries 命名后 props 下传——树已在 onCommitted/
 *   onAfterUndoRedo 双订刷新（建/删草图自动跟随、orderKey 有序、命名与特征
 *   树同源），不另开 listSketches 第二数据通道（useSketchSystem 移植时同款
 *   裁决：listSketches 摘要表无序无名，消费面未挂载不补）；
 * - 面域 = 选中草图后对话框直调 getSketch(connectionKey, sketchId) 读
 *   SketchRegionDto[]（面积降序，regionIndex=数组下标）——useSketchSystem
 *   的读面钉死 store.sketch.activeSketchId（草图模式身份），对话框拾取任意
 *   草图不属该通道（复用须劫持活动身份，误触草图模式变身语义），直调 RPC
 *   即最小内聚面（读操作不涉写租约；代际守卫防慢响应覆写）。
 * 交互（M6-a 最小形态，视口点击拾取归 M6-c；面域选择形态 M6-c T3 起分叉，
 * v1.30 起 extrude/revolve 统一为多选集，见下方 M6-c T3 段）：草图下拉
 *（多选一）；选中回显 chip「{草图名} 的面」，×移除=清选择。门禁（对齐 T3 zod 语义，不再空 profile 裸奔）：无草图 → 「先创建
 * 草图」提示 + 提交禁用；regions 缺省/空 → 「草图无可拉伸面域」 + 禁用；
 * 面域读取中/失败 → 禁用（失败经 role=alert 就地呈现）。布尔类型 M7 v1.10 起
 * 同样走草图通道（见下方 v1.10 段），其余特征类型走原 payload 不动。
 *
 * 布尔草图驱动（M7 v1.10，shared BooleanParams——首个里程碑）：布尔作用域页签
 * 映射 featureType（`booleanScopeFeatureType`：加入→booleanAdd、移除→
 * booleanSubtract；新建=基础类型）。映射仅作用于基础类型为 extrude/boolean* 的
 * 对话框（revolve/fillet 无草画面域工具体语义）。布尔通道复用拉伸通道的草图/
 * 面域拾取 UI（本次不做任意面拾取——保留下拉/多选 chips），载荷
 * `{sketchId, distance, regions, operation}`（无 profile 键——与内联 profile
 * 旧路径互斥，服务端 zod 拒收 mixed 形态）；symmetric 对布尔不适用（隐藏+不进载荷）。
 * 上游门禁（B1 复审 Important）：布尔特征 requiresUpstream=true，无实体（hasBodies=false）
 * 时加入/移除页签禁用 + 提交禁用 + 诚实提示（后端 op 边界同口径拒收，双层防御）；
 * 相交：v1.22（ADR-0005）extrude 通道已落地；显式 booleanAdd/Subtract 仍无
 * 后端相交类型，提交态页签禁用 + 提示（不可静默降级为并集）。
 *
 * revolve 通道（M6-b T4，照 M6-a T6 拉伸通道同构复刻）：sketchChannel 扩
 * revolve——草图/面域拾取两下拉全复用，revolve 分支增：
 * - 轴选择：getSketch entities 过滤 kind==='line'（RevolveParams.axis 的
 *   sketchEntityId 语义=草图内 line 实体 id）→ 下拉按几何判型命名（M6-c T5：
 *   端点解算坐标判向——竖直线/水平线/斜线+同类 1 基序号，对齐 Onshape 采集
 *   「线 3」美化语义；端点坐标缺失（未解算/旧后端）回退「线 {id}」——id 与
 *   载荷同值可对账不丢），缺省选第一条；无 line 实体 →
 *   「草图无可用旋转轴」提示 + 提交禁用；
 * - 全方位复选：fullRevolve 缺省 true（360° 满周）；取消勾选现角度输入——
 *   **UI 度制（用户面单位裁决），载荷前 ×π/180 转弧度**（shared
 *   RevolveParams.angle 契约 (0, 2π]，度制域 (0, 360]；180° → Math.PI 精度
 *   由单测钉死）；
 * - 载荷 `{sketchId, regions, axis: {sketchEntityId}, fullRevolve, angle?}`
 *   （v1.30 起多面域 regions；angle 仅 !fullRevolve 携带）；距离量对 revolve
 *   不适用——距离输入隐藏、距离校验跳过（revolve 分支独立构造器，extrude
 *   通道载荷不动）。
 *
 * C3 v2 revolve（v1.90 additive，default off；`VITE_SKETCH_V2_OUTPUT_UI=enforce`
 * + v2 草图行）：轴候选来自同一 `SketchOutput` 的 line 实体（含 construction），
 * **身份=canonical `lbid_` entityId、默认无（必选）**；提交
 * `{sketchId, axisRefV2:{sketchId: canonical output sketchId, entityId},
 * regionRefs, fullRevolve, angle?}`——不发 legacy `axis`/`regions` 数字下标；
 * 面域默认全选 output regions；pin 变化清空面域/轴。v1 草图路径逐字不变。
 *
 * C3 v2 loft/sweep（v1.90 additive，default off；同一 VITE_SKETCH_V2_OUTPUT_UI=
 * enforce）：loft 每个选中截面草图按 UI 行序严格读 design→getSketchV2Output，
 * 行内可多选 output 区域（同一草图多 region = 连续截面）→ 全 pin 有序
 * `sectionRefs`（≥2；提交**不带** legacy sketchIds；混合代际 fail-closed）；
 * sweep 的 v2 轮廓草图必须显式选恰 1 个 output 区域（profileRegionRefs），v2
 * 路径草图必须显式选恰 1 条 output line（pathRefV2）；混合代际只给 v2 侧带
 * refs、legacy profileSketchId/pathSketchId 过渡句柄保留。探测失败/缺 refs/
 * 身份矛盾 fail-closed 零提交；pin 变化按草图清空选择；编辑模式 stored refs
 * 只读回显（不提供非法编辑、不静默改写结构引用）。
 *
 * 复合面域多选（M6-c T3，shared v1.8 ExtrudeParams.regions——Onshape「面和
 * 草图面域」多选语义，接替 M6-a T6 的面域单选下拉）：extrude 通道 regions>1
 * 时渲染面域多选 chips（点选切换选中态 aria-pressed，样式对齐既有 chip 家族）
 * +「全选/清空」轻量操作；缺省选中 [0]（=最大面域，v1.6 regionIndex 缺省 0
 * 的语义锚同源）；单面域保持自动 [0]（无 UI）。选中态 `selectedRegions`
 *（SketchDto.regions 面积降序下标，升序存储=载荷集语义确定性），载荷
 * `{profile: [], distance, sketchId, regions: selectedRegions,
 * ...(symmetric?{symmetric}:{})}`——**不再发 regionIndex**（shared v1.8 起
 * @deprecated，服务端 zod 与 regions 互斥拒收）。门禁追加：selectedRegions
 * 空（用户清空）→「选择至少一个面域」提示 + ✓ 禁用；regions 读取中/失败/空
 * 既有门禁不动。v1.30（shared 1.30.0）起 revolve 复用同一多选集（逐域旋转并
 * Unite），载荷发 `regions` 不再发 deprecated `regionIndex`；编辑回显兼容旧库
 * `regionIndex`。面域选中态由 chips 自身 data-region-index 呈现。
 *
 * 对称复选（M6-b T4，extrude 通道）：Onshape 采集形态「对称」在折叠区外平铺
 *（sketchChannel 下折叠段 symmetric 隐藏，平铺复选顶替）——state 即既有
 * symmetric，随 FeatureDialogResult.symmetric 回传不变；**载荷接线已收口**
 *（T3 契约 shared v1.7 ExtrudeParams.symmetric 落地后控制器接线：勾选才带
 * symmetric:true 键，缺省省略=载荷向后兼容）。
 *
 * fillet 通道（M6-b T6，F8——**不走草图通道**：输入是体边非草画面域）：半径
 * 输入（缺省 5）+切向延伸复选（缺省 true，=FilletParams.propagateSmooth）+
 * 边 chips 列表（「边 N」1 基序号+×移除，按 filletEdgeRefKey 无关键去重——
 * 边自身 id 单键，M6-d v1.9 纯换）+「添加边」钮。**对话框驱动拾取裁决**：
 * 「添加边」启动 FilletEdgePickTool（直构+run，动态 import——工具模块静态依赖
 * editor 基座链，静态引入会强加给全部对话框消费方的 mock 面），工具每拾一条边
 * （已即时 resolveEdgeRef 换边自身持久 id 单引用）回调 chips 增行，右键/Esc/
 * 再点钮结束拾取回对话框。门禁：边集空→「选择要圆角的边」+✓禁用；半径≤0→
 * 就地 Alert（同距离校验口径）；**无 body 诚实降级**——宿主 hasBodies=false
 * （库里无实体）时「添加边」禁用+提示先建实体。载荷
 * `{radius, propagateSmooth, edges:[{edge:{nodeId,entityId}}...]}`（边自身 id
 * 透传，shared v1.9 契约；求值端 edgesFromOwnId 分裂片集合多持全入 blend）；
 * 距离量对 fillet 不适用（隐藏+校验跳过，revolve 同口径）。
 *
 * applyOp 未接线（壳期/纯展示）时确认回退纯 onConfirm（M3 语义保持）；
 * mode='edit' 且 applyOp 在场（宿主已接提交面）时 ✓/成品 禁用 + 提示行
 *「该特征类型的参数编辑即将推出」（T6 评审 M-1：updateParams 归特征对话框
 * 增强 backlog，消除「假成功」观感）。租约警示（T6 评审 I-2）：leaseOk=false
 * 时可视警示「提交将等待租约」，不硬禁用（保留陈旧租约 35s 自愈路；仅
 * canEdit 时呈现——只读权限下禁用 ✓ 后该警示是谎报，只读提示顶位）。
 * 只读写门禁（B2 发布窗实锤的前端根因，接替 T6 评审 I-1 的 store.viewOnly
 * 直读）：宿主单点下传 canEdit（!viewOnly ∧ 权限 editable，PartStudioPage
 * 合流），!canEdit 时 ✓/成品 禁用 + 诚实提示「当前为只读权限，无法提交特征」
 *——提交入口不发起 applyOp，自然不进租约获取等待环（hub 权限缺陷下只读
 * briefcase 仍可被放行写 op，卡 aria-busy 40-65s 的现场即此门缺位；hook 层
 * 另有 useFeatureSystem readonly 前置拒收兜底，两层防御纵深）。方向/对称/拔模随载荷回传
 * 但本版不进 op（shared ExtrudeParams 的 symmetric 等扩展未定稿——映射
 * 归特征对话框增强单裁，见 useFeatureSystem 头注延后项）。
 * sweep 通道（B3 v1.12）：**双草图选择器 + 语义分叉**——轮廓草图（闭合截面，服务端
 * 取最大面域外环）与路径草图（须恰为一条直线，服务端 op 边界 txn 之前拒收非线/零长）
 * 两个独立下拉（aria 文案「轮廓草图 / 路径草图」明确区分，不用几何序号）；载荷
 * `{profileSketchId, pathSketchId, bodyType:'SOLID'}`（无 distance/profile/regions 键）。
 * 门禁：两张草图均已选、互不相同、且仍存在于实时草图选项（删草图后不得留陈旧 id 放行）；
 * 草图不足两张 → 诚实提示 + 提交禁用。首版无 twist/scale/lock/guides UI（范围裁决）。
 * ribbon 入口：SweepFaces 虽是真实直改工具 id，但参数化特征链入口改道本对话框
 *（与 extrude/revolve/loft/fillet 同姿态，见 Ribbon.tsx 注）。
 * mirror 通道（B4 v1.13）：世界平面下拉（XY/YZ/XZ——**过世界原点**，首版无任意面/
 * 基准面引用）+ 范围提示；载荷 `{plane, keepOriginal:true}`（字面量真值——首版恒保留
 * 原体并与镜像体 Unite，由服务端「原体在前、镜像体在后」的并集次序归正法向）。
 * 无上游实体（hasBodies=false）→ 诚实提示 + 提交禁用（requiresUpstream；后端 op
 * 边界同口径拒收）。距离/草图/chips 输入一律隐藏（镜像无这些量）；ribbon 的
 * MirrorElements 为真实直改工具 id，参数化特征链入口特例改道本对话框。
 * pattern 通道（B5 v1.14）：**PART/body 级阵列**——kind（linear/circular）下拉 +
 * count（含原件，≥2）+ spacing（仅 linear，>0）/ angle（仅 circular，(0,360] 度）+
 * axis（linear 世界 X/Y/Z；circular 锁定世界 Z——与服务端 zod 同口径）。
 * 载荷 `{kind, count, spacing?|angle?, axis}`（PatternParams；两形态键互斥，不发送
 * 对方形态的键）。圆周实例角度=k*step：整周 360 → step=angle/count（无重叠闭合）；
 * 部分角 → step=angle/(count-1)（首末实例夹住「总角度」）。无上游实体
 *（hasBodies=false）→ 诚实提示 + 提交禁用（requiresUpstream；
 * 后端 op 边界同口径拒收）。距离/草图/chips 输入一律隐藏；首版无 FEATURE pattern /
 * 任意轴引用 / 曲线阵列（范围裁决）。
 * ADR-0020 S6（shared 1.76）：linear 间距改用 `ExpressionNumberField`（kind length；
 * 表达式仅 linear 适用）——载荷 `{spacing: 求值/数值, spacingExpression?: 原文}`，
 * spacing 保持必填物化快照；circular 不渲染该行、载荷不带两个键；编辑未触碰的
 * 落库表达式原样保留（变量表未就绪时按物化快照放行），数值编辑/切圆周删除本键；
 * 本地求值无效 → 红态 + 提交/预览阻断（`#` 未定义走 S5 本地化错误）。
 * ADR-0020 S9（shared 1.79）：第二方向「间距」同样改用 `ExpressionNumberField`
 * （kind length，仅第二方向激活时适用）——表达式**嵌套在**
 * `secondDirection.spacingExpression`（与第一方向顶层同名键分层，状态/载荷互不
 * 覆盖）；未触碰保留、数值编辑清除、取消第二方向/切圆周清除、无效阻断提交/预览。
 * ADR-0020 S12（shared 1.80）：circular 总角度改用 `ExpressionNumberField`
 * （kind angleDeg；表达式仅 circular 适用）——载荷 `{angle: 求值/数值,
 * angleExpression?: 原文}`，angle 保持必填物化快照（度制直接物化）；linear
 * 不渲染该行、载荷不带两键；未触碰保留、数值编辑/切 linear 清除、无效阻断提交/预览。
 * 显示命名对齐（S12）：circular body pattern 的标题/树行为「环形阵列 N」
 * （显示伪类型 `patternCircular`，底层 featureType 仍是 `pattern`）。
 *
 * newBody / 目标实体（B6 M-A3.2a，shared v1.15）：
 * - extrude 通道「新建实体」复选（new 模式）：勾选才在 params 带 `newBody:true`
 *   （缺省省略=既有 ADD 语义）；edit 模式自 initialParams 回显落库值且**禁用**——
 *   结构键不可经 updateParams 翻转（服务端诚实拒收）；FeatureDialogResult.newBody
 *   仅在 true 时回传，未来 updateParams 接线必须原样保留；
 * - 目标实体下拉：**所有可提交的 insertFeature 通道**（I2：extrude/revolve/boolean/
 *   loft/sweep/mirror/pattern + fillet/chamfer/shell 等依附型——后端 planInsert 对
 *   每个非 newBody insert 在 N>1 时同口径要求 targetBodyId）且 getBodies 读面已就绪、
 *   active authored body>1 时渲染（consumed/orphan 不入选项）；值进 **op.targetBodyId**
 *   （不在 params）。newBody 勾选时隐藏且不发 target（新体由本 op 创建；无 target
 *   的 newBody 由后端锚定全局链尾）。单 body/读面不可用不发 target（legacy）；
 * - 读面刷新中（bodiesLoading）或读面不可用（bodiesError）→ insert 提交禁用 + 诚实
 *   提示——N 未知时不得发无 target 的 regular insert（后端 op 边界同口径拒收）；
 *   例外：勾选 newBody 无需 target，读面失败时仍可提交（Minor 2）。
 * - **Critical 1（fillet target 与拾取边耦合）**：fillet/chamfer/shell 不再显示手动
 *   target 下拉。fillet 的 `targetBodyId` 由**拾取边的父元素 id**（=getBodies.bodyKey）
 *   自动推导：所有边必须属于同一个 active authored body；跨体、孤儿/消费态 owner 或
 *   缺少 owner → 显式错误 + 禁提交（绝不回落默认 body1）。N≤1 保持 legacy 不发 target。
 *   chamfer/shell 的工具体/owner 通道未接线（gated）→ 一律禁提交（不默认）。
 *   手动 target 下拉保留给无拾取耦合的 insert 通道（extrude/revolve/boolean/loft/
 *   sweep/mirror/pattern）。
 *
 * body boolean 通道（B6 M-A4.2a，shared 1.16 BooleanBodiesParams）：
 * - 输入 = getBodies 读面（宿主下传 bodies 的 active authored 子集，consumed/
 *   orphan 不入选项）：**target 单选**（缺省首个）+ **tools 多选**（目标行常态禁用；
 *   若目标后来被改成已选工具，冲突行保持可点以便解选）+ operation（unite/subtract；
 *   intersect 自 T12（2026-11-07）后端解锁后同步启用，不再禁用/降级）+ keepTools
 *   （缺省 false=成功后消费工具；true=保留并给出 I3 源链锁提示——编辑被引用的
 *   工具须先删除该布尔特征）。
 * - 载荷 `{targets:[{bodyKey}], tools:[{bodyKey}...], operation, keepTools}`；目标
 *   只经 params.targets（M4.1 planBooleanInsert 的唯一真源）——op 层**不发**
 *   targetBodyId（通用手动目标下拉对本通道关闭），避免双来源/不一致拒收。
 * - 门禁：<2 active authored body / bodiesLoading / 读面不可用（含无连接）/
 *   tools 空 / target 在 tools → 禁提交 + 字段级/整面提示；canEdit/lease 沿用
 *   既有门；失败就地 alert、成功 toast 与既有提交面同管道。草图布尔
 *   （booleanAdd/booleanSubtract）通道不受影响。
 *
 * Escape 关闭（M5-T1 D-T9-5）：非 iTwinUI Dialog 的自研面板吃不到官方
 * dismissal 处方——document keydown（Escape→onCancel）挂载期一次注册，
 * 对齐 canvas/CanvasContextMenu.tsx:226-234 模式（onCancel 经 ref 取用，
 * 不随 props 变化重挂）；IModelApp Escape 工具语义共存由 P1 波次放行传播
 *（viewer keyboard-shortcuts Escape 分支不拦断，浮层收合与工具取消
 * 两层语义并存）。M6-b T6：拾取态下 Escape 分叉=只结束拾取（stopPick）不关
 * 对话框——「Esc 结束拾取回对话框」语义优先于面板关闭。
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  type BriefcaseConnection,
  type ScreenViewport,
} from '@itwin/core-frontend';
import { SvgClose } from '@itwin/itwinui-icons-react';
import { DialogHeaderButtons } from './DialogHeaderButtons.js';
import type {
  BodyInfo,
  BooleanBodiesParams,
  ExtrudeVertexRef,
  ExtrudeVertexRefV2,
  FeatureMirrorParams,
  BodyRef,
  FeatureOp,
  FeatureOpResult,
  FeatureParams,
  FeaturePreviewGeometryDto,
  FilletEdgeRef,
  LubanFeatureType,
  LubanTopologyId,
  MirrorParams,
  PatternParams,
  PreviewResult,
  RegionRefV2,
  RevolveAxisRefV2,
  SketchDto,
  SweepPathRefV2,
  SketchEntityDto,
  SketchPlaneDto,
  SketchRegionDto,
  VariableDto,
} from '@luban-cad/shared';
import { LubanFeatureRpcInterface, validateExtrudeEndVertexRefFieldsV2 } from '@luban-cad/shared';
import { useWorkspaceRef } from '@common/workspace/use-workspace-ref.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { useCanvasSelection } from '../hooks/useCanvasSelection.js';
import type { CanvasSelection } from '../types.js';
import { filletEdgeRefKey } from '../tools/modeling/fillet-edge-ref.js';
import { FeaturePreviewOverlay } from '../canvas/FeaturePreviewOverlay.js';
import { FeatureProfilePicker } from '../components/FeatureProfilePicker.js';
import type { ProfilePick, ProfileSketch } from '../internal/profile-picker.js';
import {
  formatRpcV2Issue,
  readFeatureParamsV2,
  readFilletEdgeRefIdentity,
  readSketchIdentity,
  readSketchOrThrow,
  RpcV2ReadError,
  summarizeRegionIdentities,
  type SketchIdentityView,
} from '../internal/rpc-v2-readsurface.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';
import { readTrustedBodies, trustedBodyKeySet } from '../internal/body-display.js';
import {
  canonicalBodyTargetRef,
  canonicalBodyTargetRefs,
  canonicalEdgeTargetRefs,
  currentRpcV2WriteMode,
  firstWriteSeedEdgeTargets,
  evaluateRpcV2CreateGate,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
  payloadUnsafeIssue,
  planRpcV2CreatePreview,
  planRpcV2CreateWrite,
  planRpcV2Preview,
  planRpcV2Write,
  type RpcV2CreateTopologyPlan,
  topologyTargetsUnavailableIssue,
} from '../internal/rpc-v2-write-gate.js';
import { V2CreateDeclarationHint, V2WriteDeclarationHint } from './V2WriteDeclarationHint.js';
import {
  buildExtrudePreview,
  buildRevolvePreview,
} from '../internal/feature-preview.js';
import {
  buildSketchV2OutputView,
  classifySketchV2DesignRead,
  currentSketchV2OutputUiMode,
  parseSketchV2OutputRead,
  sketchV2AxisRefFromView,
  sketchV2EndVertexRefV2FromView,
  sketchV2EndVertexSelectedKeyFromStoredRef,
  sketchV2EndVertexTargets,
  sketchV2LoftSectionRefsFromViews,
  sketchV2LoftSectionsFromStoredRefs,
  sketchV2RegionRefsFromView,
  sketchV2SelectionPins,
  sketchV2SelectionPinsChanged,
  sketchV2SweepPathEntityFromStoredRefs,
  sketchV2SweepPathRefFromView,
  sketchV2SweepProfileRegionFromStoredRefs,
  sketchV2SweepProfileRegionRefsFromView,
  type SketchV2AxisLineView,
  type SketchV2EndVertexRefV2BuildResult,
  type SketchV2HolePositionView,
  type SketchV2OutputUiIssue,
  type SketchV2OutputView,
  type SketchV2SelectionPins,
  type SketchV2StoredLoftSection,
} from '../internal/sketch-v2-output-ui.js';
import {
  currentSketchV2CanvasPickMode,
  sketchV2CanvasPickIssueMessage,
  useSketchV2CanvasPick,
  type SketchV2CanvasPickIssue,
} from '../internal/sketch-v2-canvas-pick.js';
// ADR-0020 S4b/S4c：特征数值字段表达式复用 S2/S3 设施（单一求值/补全/内联创建）。
import {
  expressionFieldMessage,
  numericTextOr,
  readStoredExpression,
  type ExpressionFieldKind,
} from '../internal/feature-expression-field.js';
import { formatDimensionPopupValue } from '../internal/sketch-dimension-value.js';
import type { VariableCreateRequest } from '../internal/variables.js';
import {
  ExpressionNumberField,
  useExpressionField,
} from '../components/ExpressionNumberField.js';
import './FeatureDialog.css';

/** 倒角角度字段领域校验（度；与既有数值输入同域 0 < deg < 180）。 */
function isChamferAngleDegrees(value: number): boolean {
  return value > 0 && value < 180;
}

/**
 * W42 S11：存量倒角 values 的只读展示文本（标量 / 逐边数组均安全）。
 * 不可读（非有限数/非数组项）→ `—`；整体缺失 → 空串（不伪造默认值）。
 * 仅供「不支持编辑」模式的禁用字段只读回显，绝不进入载荷。
 */
function storedChamferValueText(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    const parts = value.map((item) =>
      typeof item === 'number' && Number.isFinite(item) ? String(item) : '—');
    return parts.length > 0 ? parts.join(', ') : '';
  }
  return '';
}

/** 结果类型页签（os-31：实体|曲面|薄壁）。 */
export type FeatureResultType = 'solid' | 'surface' | 'thinWall';

/** 布尔作用域页签（os-31：新建|加入|移除|相交）。 */
export type FeatureBooleanScope = 'new' | 'add' | 'remove' | 'intersect';

/** 方向（折叠段「方向」下拉值域）。 */
export type FeatureDirection = 'forward' | 'backward';

/** 实体芯片（面和草图区域的寻址单位）。 */
export interface FeatureDialogEntity {
  id: string;
  label: string;
}

/** 草图选项（M6-a T6 拉伸草图通道的下拉寻址单位——宿主自特征树 sketch 节点映射）。 */
export interface FeatureDialogSketchOption {
  id: string;
  label: string;
}

/** 特征选项（featureMirror 源特征选择——2026-11-08 live 证据“要镜像的特征”）：
 * 宿主自特征树过滤 extrude/revolve/hole（后端首版允许的源类型）后下传。 */
export interface FeatureDialogFeatureOption {
  id: string;
  label: string;
  featureType: string;
}

/** 确认载荷：面板全量本地态的一次性回传（变异层接线口）。 */
export interface FeatureDialogResult {
  resultType: FeatureResultType;
  booleanScope: FeatureBooleanScope;
  entities: readonly FeatureDialogEntity[];
  direction: FeatureDirection;
  startOffset: string;
  symmetric: boolean;
  draft: string;
  /**
   * 透明度滑杆读数（M6-c T5，0-100，缺省 0=不透明）——2026-11-02 起直接驱动
   * 实时预览灰体 alpha（0→0.42，100→0.06）；无预览通道时仅回传。
   *（M3 期同位的 rollback 滑杆已撤出——采集权威钉底栏=透明度，见文件头注。）
   */
  transparency: number;
  /** M6-b T6（fillet 通道）：已拾边集（边自身持久 id 单引用，shared v1.9；仅 fillet 通道携带）。 */
  filletEdges?: readonly FilletEdgeRef[];
  /**
   * B6 M-A3.2a（extrude）：新建实体结构键回传（仅 true 时携带）。new 模式=复选
   * 当前值；edit 模式=落库 params.newBody 的回显值（结构键不可翻转，复选框禁用）。
   * updateParams 若在本结果基础上构造载荷，必须原样保留该键（否则服务端诚实拒收）。
   */
  newBody?: boolean;
}

export interface FeatureDialogProps {
  /** 特征名（标题=对话框可访问名，os-31「Extrude 1」；new 模式=类型标签+序号）。 */
  featureName: string;
  /**
   * F2（2026-11-16）：new 模式标题/成功 toast 的类型名解析器（宿主注入
   * `newFeatureName`）。对话框可能提交与 `featureType` 不同的类型（镜像特征
   * 作用域→featureMirror；布尔作用域→booleanAdd/booleanSubtract），标题必须
   * 跟随实际提交类型，否则与树派生名（特征镜像 N/并集 N/差集 N）不一致。
   * 只影响显示；载荷类型权威仍是提交路径内的 submittedFeatureType。编辑模式
   * 保持落库特征名。
   */
  featureNameForType?: (featureType: string) => string;
  /** 编辑模式特征 id（updateParams 寻址；new 模式缺省）。 */
  featureId?: string;
  /**
   * 提交模式（M4-T6）：'new'=创建（applyOp 在场即走 insertFeature 直提交）；
   * 'edit'=既有特征（本版不提交，updateParams 归特征对话框增强 backlog）。
   * 缺省 'edit'（纯展示壳期语义）。
   */
  mode?: 'new' | 'edit';
  /** 特征类型（mode='new' 时 insertFeature 的 featureType）。 */
  featureType?: LubanFeatureType;
  /**
   * B5 pattern 通道初始阵列类型（ribbon 入口寻址：LinearPattern→'linear'、
   * CircularPattern→'circular'；缺省 'linear'）。对话框内 kind 下拉仍可自由切换。
   */
  initialPatternKind?: PatternParams['kind'];
  /** op 提交面（Session useFeatureSystem.applyOp 直通；缺省=纯回调壳期语义）。 */
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /**
   * v1.21 预览 op（Session useFeatureSystem.previewOp 直通）：fillet 首切片返回
   * 后端影子求值的真实结果几何 → 前端 TileRpc requestElementGraphics 动态显示。
   */
  previewOp?: (op: FeatureOp) => Promise<PreviewResult>;
  /** briefcase 连接（TileRpc requestElementGraphics 的 iModel 载体；缺省不出后端预览）。 */
  connection?: BriefcaseConnection | null;
  /**
   * 写租约在持（Session useFeatureSystem.leaseOk 直通；T6 评审 I-2）——
   * false 且提交面在场时给可视警示「提交将等待租约」，**不硬禁用**（保留
   * applyOp 陈旧租约 35s 自愈路）；缺省（未接线/壳期）不警示。canEdit=false
   * 时不呈现（只读权限下提交已禁用，「等待租约」是谎报——只读提示顶位）。
   */
  leaseOk?: boolean;
  /**
   * 编辑面总门（B2 只读写门禁，M5-T3 单点合流的下游消费）：宿主
   *（PartStudioSession→Canvas）单点下传 !viewOnly ∧ 权限 editable——false 时
   * ✓/成品 禁用 + 只读提示，提交入口不发起 applyOp（不进租约获取等待环）。
   * 缺省 true（壳期/纯展示语义保持——无写路径可关；生产宿主恒显式传参）。
   */
  canEdit?: boolean;
  /** ADR-FT-08 S3：产品 v2-only 路径；legacy 草图为只读（不提交 v1 refs）。 */
  v2OnlyProductRoute?: boolean;
  /** 初始实体 chips（RPC 接线前由宿主注入；缺省空集）。 */
  entities?: readonly FeatureDialogEntity[];
  /**
   * 可选草图集（M6-a T6 拉伸草图通道）：宿主（Session）自 useFeatureSystem.tree
   * 过滤 featureType==='sketch' 经 mapFeatureEntries 命名下传（「草图 N」与
   * 特征树同源同名，树刷新自动跟随）。缺省空集 → 「先创建草图」提示 + 提交
   * 禁用（T3 zod 语义：无 sketchId 的空 profile 裸奔被拒收，不再发放行）。
   */
  sketches?: readonly FeatureDialogSketchOption[];
  /**
   * v1.47 featureMirror 源特征选项（2026-11-08 UI 证据）：宿主自特征树过滤
   * extrude/revolve/hole 后下传；mirror 对话框切“特征镜像”作用域时消费。
   * 缺省空集 → 特征来源下拉为空 + 提交禁用（不伪造源 id）。
   */
  features?: readonly FeatureDialogFeatureOption[];
  /**
   * iModel key（M6-a T6 面域读面 / M6-b T6 边拾取寻址）：选中草图后经 getSketch
   * 拉 SketchRegionDto[]（面积降序，regionIndex=数组下标）；fillet 通道直通
   * FilletEdgePickTool（resolveEdgeRef 寻址键）。缺省 undefined = 面域不可读
   * / 边不可拾（提交禁用 + 就地提示，不发起 RPC）。
   */
  connectionKey?: string;
  /**
   * 库内已有实体（M6-b T6 fillet 通道诚实降级门）：宿主自特征树判
   * （body 产出型条目在场：extrude/revolve/booleanAdd/booleanSubtract/loft/sweep/
   * mirror/pattern）——false 时「添加边」禁用 + 提示先建实体（无体可拾边，不发工具）；
   * mirror/pattern 通道同门（无上游实体可镜像/阵列）。缺省 true（壳期/测试语义保持；
   * 生产宿主恒显式传参）。
   */
  hasBodies?: boolean;
  /**
   * B6 M-A3.2a：body 读面（Session useFeatureSystem.bodies 直通，仅在该连接成功
   * 读过 getBodies 时下传；undefined=读面不可用 → 不做 target 选择，保持 legacy
   * 载荷）。>1 个 active authored body 时对所有 insertFeature 通道（含 fillet/chamfer/
   * shell）显示目标实体下拉；值以 `targetBodyId` 进 insertFeature op（不是 params）。
   */
  bodies?: readonly BodyInfo[];
  /** body 读面刷新中（提交禁用 + 诚实提示——N 未知时不得发无 target 的 regular insert）。 */
  bodiesLoading?: boolean;
  /**
   * body 读面失败（I1）：读面不可用（bodies undefined）时 insert 的 target 无从确定
   * ——提交禁用 + 诚实提示（零件段错误条提供重试出口）。
   */
  bodiesError?: string;
  /**
   * 路由时快照的画布选择（对话框打开会暂停选择工具/清空选择）：当前仅 mirror
   * 使用——恰一个面时作为「镜像平面 = 选中的面」（MirrorParams.faceRef）。
   * 缺省 undefined（无面快照 → 仍用世界平面下拉）。
   */
  initialFaces?: readonly CanvasSelection[];
  /**
   * B6 M-A3.2a：既有特征落库 params（mode='edit' 由宿主自特征树行下传）。
   * 仅消费结构键 `newBody`：回显复选框且禁用（翻转=语义变更，服务端拒收）；
   * updateParams 接线时必须原样保留该键（本版 edit 提交仍禁用）。
   */
  initialParams?: unknown;
  /**
   * R2-WEB：特征树行的 params 代际声明（`FeatureTreeEntry.paramsVersion/
   * paramsDigest`）。`paramsVersion:2` 是 ParamsEnvelope v2 → web 未接线 v2 写，
   * 编辑门禁写；`paramsVersion:1` 只作为 updateParams 的代际声明透传（不显示
   * v2 徽标、不升 v2）。
   */
  paramsVersion?: 1 | 2;
  paramsDigest?: string;
  /** 非法 v2 特征身份稳定错误（`code @ path`）；非空 → 编辑门禁写。 */
  paramsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  refVersion?: 2;
  /**
   * ADR-0020 S4b：Part Studio 变量表（Session `usePartStudioVariables` 单点持有，
   * 经 PartStudioCanvas 直通）——拉伸深度字段的 `#` 补全与本地求值预校验。
   * 缺省空集（壳期/单测）：纯数字行为逐字不变。
   */
  variables?: readonly VariableDto[];
  /** 变量表读取中（S4b 复核 P2：未触碰的落库表达式按物化 distance 放行；新输入
   *  表达式则给「变量表加载中」的独立错误，绝不误报未知变量）。 */
  variablesLoading?: boolean;
  /** 变量表读取失败消息（同上；独立「不可用」文案）。 */
  variablesError?: string;
  /** 当前 scope 变量表已成功落位且无错误（缺省 true=测试/壳期）。 */
  variablesReady?: boolean;
  /**
   * ADR-0020 S4b：内联创建变量请求（PartStudioCanvas `openInlineCreateVariable`
   * 直通，S3b 同一面板）。缺省不接线——补全菜单不渲染「新建变量…」，Enter
   * 不打开创建面板（不造假控件）。
   */
  onCreateVariable?: (request: VariableCreateRequest) => void;
  /**
   * 实时预览视口（2026-11-02）：宿主 PartStudioCanvas 的 ScreenViewport。
   * 在场且 extrude/revolve 草图通道就绪时，对话框把参数 → 世界几何 → 画布
   * Onshape 同款预览（灰体 + 橙色选中面域，WorldDecoration 深度测试）。缺省不预览
   *（单测/壳期无视口，几何纯函数另测）。
   */
  viewport?: ScreenViewport | null;
  /** ✓/成品 确认出口（回传全量载荷；提交成功后由宿主 closeDialog）。 */
  onConfirm?: (result: FeatureDialogResult) => void;
  /** ✗ 取消出口。 */
  onCancel?: () => void;
}

/** 结果类型页签序（os-31）。 */
const RESULT_TYPES: readonly FeatureResultType[] = ['solid', 'surface', 'thinWall'];

/** 布尔作用域页签序（os-31）。 */
const BOOLEAN_SCOPES: readonly FeatureBooleanScope[] = ['new', 'add', 'remove', 'intersect'];

/**
 * 布尔作用域 → 特征类型（M7 v1.10）：加入→booleanAdd、移除→booleanSubtract
 *（shared BooleanParams 草图驱动——operation 由类型名映射，unite/subtract）。
 * 新建=基础特征类型（无映射）；相交无后端特征类型（M7 首版不支持）——提交态
 * 对话框里该页签**禁用**（B1 复审：不可静默降级为并集；纯展示/壳期仍可回传元数据）。
 */
export function booleanScopeFeatureType(scope: FeatureBooleanScope): LubanFeatureType | undefined {
  if (scope === 'add') return 'booleanAdd';
  if (scope === 'remove') return 'booleanSubtract';
  return undefined;
}

/** 折叠段定义（Onshape live：所有折叠段默认收起）。 */
interface CollapsibleSection {
  id: 'direction' | 'startOffset' | 'symmetric' | 'draft' | 'secondEnd';
  defaultExpanded: boolean;
}

const SECTIONS: readonly CollapsibleSection[] = [
  { id: 'direction', defaultExpanded: false },
  { id: 'startOffset', defaultExpanded: false },
  { id: 'symmetric', defaultExpanded: false },
  { id: 'draft', defaultExpanded: false },
  { id: 'secondEnd', defaultExpanded: false },
];

/**
 * 旋转轴判型描述（M6-c T5）：线段按端点解算坐标判向 + 同类判型内 1 基序号——
 * 下拉文案「竖直线/水平线/斜线 N」（对齐 Onshape 采集的轴命名语义，替代
 * M6-b T4 的「线 {id}」裸 id 形态）。
 */
export interface AxisLineDescriptor {
  /** 草图内 line 实体 id（=载荷 axis.sketchEntityId，同值可对账）。 */
  id: number;
  /** 判型：竖直（x 相等）/水平（y 相等）/斜线；端点坐标缺失=unknown。 */
  kind: 'vertical' | 'horizontal' | 'slanted' | 'unknown';
  /** 同类判型内的 1 基序号（unknown 不编号，UI 回退「线 {id}」）。 */
  ordinal: number;
}

/** 判向容差（草图局部坐标，内部米制；sketch-offset-logic 链扩展同款 1e-6 纪律）。 */
const AXIS_COORD_EPSILON = 1e-6;

/**
 * 旋转轴判型（M6-c T5，纯函数——FeatureDialog.test 直测）：按线段两端点的
 * 解算坐标判竖直/水平/斜线。端点坐标任一缺失（未解算/旧后端不下发坐标）→
 * unknown（UI 回退「线 {id}」，载荷寻址不受影响）。序号按实体集出现顺序计。
 */
export function classifyAxisLines(entities: readonly SketchEntityDto[]): AxisLineDescriptor[] {
  const points = new Map<number, { x: number; y: number }>();
  for (const entity of entities) {
    if (entity.kind === 'point' && entity.x !== undefined && entity.y !== undefined) {
      points.set(entity.id, { x: entity.x, y: entity.y });
    }
  }
  const counters: Record<AxisLineDescriptor['kind'], number> = {
    vertical: 0,
    horizontal: 0,
    slanted: 0,
    unknown: 0,
  };
  const descriptors: AxisLineDescriptor[] = [];
  for (const entity of entities) {
    if (entity.kind !== 'line') continue;
    // v1.19：内联端点直接取坐标；数字 ref 查显式 point。
    const p1 = typeof entity.p1 === 'number' ? points.get(entity.p1) : entity.p1;
    const p2 = typeof entity.p2 === 'number' ? points.get(entity.p2) : entity.p2;
    let kind: AxisLineDescriptor['kind'] = 'unknown';
    if (p1 !== undefined && p2 !== undefined) {
      if (Math.abs(p1.x - p2.x) <= AXIS_COORD_EPSILON) kind = 'vertical';
      else if (Math.abs(p1.y - p2.y) <= AXIS_COORD_EPSILON) kind = 'horizontal';
      else kind = 'slanted';
    }
    counters[kind] += 1;
    descriptors.push({ id: entity.id, kind, ordinal: counters[kind] });
  }
  return descriptors;
}

/**
 * 可经 updateParams 二次编辑的特征类型（2026-11-03）：loft/sweep 换草图被服务端
 * 结构守卫拒收、booleanBodies 参数整体不可变——对话框对这些类型只读展示。
 */
const EDITABLE_EDIT_FEATURE_TYPES: ReadonlySet<string> = new Set([
  'extrude', 'revolve', 'fillet', 'chamfer', 'mirror', 'pattern', 'booleanAdd', 'booleanSubtract',
]);

/** 草图选项缺省（M6-a T6：props 未接线/壳期空集——「先创建草图」门禁数据源；模块级常量防引用抖动）。 */
const EMPTY_SKETCHES: readonly FeatureDialogSketchOption[] = [];

/** featureMirror 源特征选项缺省（未接线/无源——特征作用域提交禁用）。 */
const EMPTY_FEATURES: readonly FeatureDialogFeatureOption[] = [];

/** body 读面缺省（M-A3.2a：未接线/不可用时不做 target 选择）。 */
const EMPTY_BODIES: readonly BodyInfo[] = [];

/** ADR-0017 Stage G1：extrude「成形到顶点」候选（草图点/线端点/弧端点/圆心）。 */
export interface ExtrudeVertexOption {
  /** 选项值编码：legacy `sketchId|entityId|part`；v2 `v2|sketchElementId|positionKey`。 */
  key: string;
  label: string;
  /** legacy（v1 目标草图行）载荷引用；v2 目标行恒 undefined（身份来自 output）。 */
  ref?: ExtrudeVertexRef;
  /**
   * C3 v1.90 extrude upToVertex（enforce + v2 目标草图行）：目标身份只来自同一
   * 严格 output 的候选（`view.holePositions`）。`sketchElementId` 只是探针缓存
   * 键（过渡定位句柄，不进入写载荷）。
   */
  v2?: {
    readonly sketchElementId: string;
    readonly positionKey: string;
    readonly kind: 'point' | 'vertex';
    readonly entityId: string;
    readonly vertexId?: string;
    readonly role?: SketchV2HolePositionView['role'];
  };
}

/** v2 目标草图探针：严格 design→output 成功后的视图 / legacy 行。 */
type SketchV2EndVertexTargetProbe =
  | { readonly kind: 'v2'; readonly view: SketchV2OutputView }
  | { readonly kind: 'legacy' };

/** 编辑回显的 v2 upToVertex 目标引用（严格 shared validator；缺省=无 v2 引用）。 */
type InitialEndVertexRefV2 =
  | { readonly kind: 'absent' }
  | { readonly kind: 'v2'; readonly ref: ExtrudeVertexRefV2 }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 落库 params 的 `endVertexRefV2` 读取（编辑回显）：
 * - 缺键 → absent（legacy upToVertex 语义不动）；
 * - shared `validateExtrudeEndVertexRefFieldsV2` 是唯一形状/互斥/endBound 配对
 *   权威（unknown key、数字 id、vertexId 缺失、与 legacy 同给、endBound 非
 *   upToVertex 全部 fail-closed，原样透出 shared code/path）。
 */
function readInitialEndVertexRefV2(value: unknown): InitialEndVertexRefV2 {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { kind: 'absent' };
  if ((value as { endVertexRefV2?: unknown }).endVertexRefV2 === undefined) return { kind: 'absent' };
  const validated = validateExtrudeEndVertexRefFieldsV2(value, 'params');
  if (!validated.ok) {
    const first = validated.diagnostics[0];
    return {
      kind: 'invalid',
      issue: {
        code: first?.code ?? 'rpc-v2/invalid-envelope',
        path: first?.path === undefined || first.path === '' ? 'params.endVertexRefV2' : first.path,
        message: first?.message ?? 'invalid endVertexRefV2',
      },
    };
  }
  const ref = validated.value?.endVertexRefV2;
  return ref === undefined ? { kind: 'absent' } : { kind: 'v2', ref };
}

/** 顶点选项值编码/解码（渲染选择 ↔ 契约载荷的唯一映射）。 */
export function encodeVertexRef(ref: ExtrudeVertexRef): string {
  return `${ref.sketchId}|${ref.entityId}|${ref.part}`;
}

export function decodeVertexRef(key: string): ExtrudeVertexRef | undefined {
  const [sketchId, entityIdText, part] = key.split('|');
  const entityId = Number(entityIdText);
  if (!sketchId || !Number.isInteger(entityId) || (part !== 'start' && part !== 'end' && part !== 'center'))
    return undefined;
  return { sketchId, entityId, part };
}

/**
 * 单草图实体 → 顶点候选（kind/端点的可寻址组合；与后端
 * `sketchVertexPositionsFrom` 的支持面一致：point/line/arc/circle/spline）。
 * 标签由调用方本地化（entityLabel(entityId)）。
 */
export function vertexCandidatesFromSketch(
  sketchId: string,
  sketchLabel: string,
  entities: readonly SketchEntityDto[],
  entityLabel: (entityId: number, kind: string, part: 'start' | 'end' | 'center') => string,
): ExtrudeVertexOption[] {
  const out: ExtrudeVertexOption[] = [];
  for (const entity of entities) {
    let parts: Array<'start' | 'end' | 'center'> = [];
    if (entity.kind === 'point') parts = ['start'];
    else if (entity.kind === 'line') parts = ['start', 'end'];
    else if (entity.kind === 'arc') parts = ['center', 'start', 'end'];
    else if (entity.kind === 'circle') parts = ['center'];
    for (const part of parts) {
      const ref: ExtrudeVertexRef = { sketchId, entityId: entity.id, part };
      out.push({
        key: encodeVertexRef(ref),
        label: `${sketchLabel} · ${entityLabel(entity.id, entity.kind, part)}`,
        ref,
      });
    }
  }
  return out;
}

/**
 * 落库 params 的 newBody 结构键读取（B6 M-A3.2a）：只有显式 true 才算勾选；
 * 非对象/缺键/false 均 false（不伪造、不静默翻转）。
 */
export function readStoredNewBody(params: unknown): boolean {
  return typeof params === 'object' && params !== null && (params as { newBody?: unknown }).newBody === true;
}

/** 世界平面 → featureMirror planeLine（过原点；法向与 body mirror 的 plane 同口径）。 */
function mirrorPlaneLineForWorldPlane(plane: 'XY' | 'YZ' | 'XZ'): FeatureMirrorParams['planeLine'] {
  const normal = plane === 'XY'
    ? { x: 0, y: 0, z: 1 }
    : plane === 'YZ' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  return { origin: { x: 0, y: 0, z: 0 }, normal };
}

/**
 * C3 v2 loft/sweep：单张辅助草图（截面/轮廓/路径）的严格 output 探针。
 * map 无条目 = pending（尚未读取）；issue = fail-closed（不回落 legacy）。
 */
type SketchV2AuxProbe =
  | { readonly kind: 'v2'; readonly view: SketchV2OutputView }
  | { readonly kind: 'legacy' }
  | { readonly kind: 'issue'; readonly issue: SketchV2OutputUiIssue };

/** 新 loft 提交计划：legacy sketchIds 或 v2 sectionRefs，二者绝不同发。 */
type LoftV2SubmitPlan =
  | { readonly kind: 'legacy' }
  | { readonly kind: 'v2'; readonly sectionRefs: readonly RegionRefV2[] }
  | { readonly kind: 'blocked'; readonly issue: SketchV2OutputUiIssue }
  | { readonly kind: 'pending' };

/**
 * 新 sweep 提交计划：legacy（双 v1 草图）或 v2 片段（任一侧 v2；v1 侧仍保留
 * legacy profileSketchId/pathSketchId 过渡句柄，v2 侧绝不回退 legacy 语义）。
 */
type SweepV2SubmitPlan =
  | { readonly kind: 'legacy' }
  | {
    readonly kind: 'v2';
    readonly profileRegionRefs?: readonly RegionRefV2[];
    readonly pathRefV2?: SweepPathRefV2;
  }
  | { readonly kind: 'blocked'; readonly issue: SketchV2OutputUiIssue }
  | { readonly kind: 'pending' };

type StoredV2EchoEntry =
  | { readonly kind: 'loft'; readonly section: SketchV2StoredLoftSection }
  | {
    readonly kind: 'sweep-profile';
    readonly sketchId: string;
    readonly regionId: string;
    readonly sketchRevision: number;
  }
  | { readonly kind: 'sweep-path'; readonly sketchId: string; readonly entityId: string };

/** 编辑模式 v2 结构引用只读回显（不提供非法编辑；stale/非法 fail-closed）。 */
type StoredV2Echo =
  | { readonly kind: 'none' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'ready'; readonly entries: readonly StoredV2EchoEntry[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 特征编辑对话框（非模态内联面板）。宿主经 onConfirm/onCancel 收合——
 * 组件不自销（受控口径，与 CapabilityDialog 一致）；宿主挂
 * `key={mode==='edit' ? featureId : 'new-'+featureType}`（M3-T6 台账①：
 * 本地态跨特征复用残留的根治）。
 */
export function FeatureDialog({
  featureName,
  featureNameForType,
  featureId,
  mode = 'edit',
  featureType,
  initialPatternKind,
  applyOp,
  previewOp,
  connection,
  leaseOk,
  canEdit = true,
  v2OnlyProductRoute = false,
  entities,
  sketches,
  features = EMPTY_FEATURES,
  connectionKey,
  hasBodies = true,
  bodies,
  bodiesLoading,
  bodiesError,
  initialFaces,
  initialParams,
  paramsVersion,
  paramsDigest,
  paramsIdentityError,
  featureInstanceId,
  refVersion,
  variables,
  variablesLoading = false,
  variablesError,
  variablesReady = true,
  onCreateVariable,
  viewport,
  onConfirm,
  onCancel,
}: FeatureDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const { selection } = useCanvasSelection();
  // S4b 复核 P2(b)：内联创建面板关闭（提交或取消）→ 取消未完成的深度回填请求。
  const variablesDialogActive = usePartStudioStore((s) => s.variablesDialog.active);
  // B-model v1.17：活动 Part Studio id（文档路由 `?model=`）——面域读面 getSketch 的可选 scope。
  // 缺省（legacy 路由/壳期）不传参数（旧 arity 与后端 legacy 读面逐字不变）。
  const partStudioId = useWorkspaceRef()?.modelId;
  // 环境门诊断（非法 VITE_SKETCH_V2_OUTPUT_UI → off + 稳定诊断）；每次渲染读 env。
  // C3 v2 目标顶点接线复用这唯一门控（不新增第二套开关/读面）。
  const v2OutputUiMode = currentSketchV2OutputUiMode();

  // 编辑既有特征（双击树/右键「编辑…」）：updateParams 在原 params 上合并
  // 可编辑量，保留 operation/mergeScope/newBody 等结构键（服务端 updateParams
  // 对这些键有不可翻转守卫）。loft/sweep/booleanBodies 的结构引用或语义键
  // 不可改，编辑框只读。
  const editParams = React.useMemo<Record<string, unknown> | undefined>(() => {
    if (mode !== 'edit' || typeof initialParams !== 'object' || initialParams === null) return undefined;
    return initialParams as Record<string, unknown>;
  }, [mode, initialParams]);
  // R2-WEB：已落库 params 上的 v1.88 v2 字段只读校验。v2 在场（含非法）时
  // web 尚未接线 v2 编辑——禁提交，避免 stale v2 转发或静默 strip 成 v1 写。
  const paramsV2 = React.useMemo(
    () => (mode === 'edit'
      ? readFeatureParamsV2(featureType, initialParams, 'params')
      : { hasV2: false, diagnostics: [] as const }),
    [mode, featureType, initialParams],
  );
  // R2-WEB-WRITE：三态 v2 写门（off=旧禁写；shadow=校验/预览零写；enforce=v2 写）。
  // payloadSafe 在下方按通道计算（边/合并范围等 v2 引用能否保真）。
  const v2WriteRow = mode === 'edit'
    && (paramsVersion === 2 || paramsDigest !== undefined || paramsV2.hasV2);
  // R2-WEB-WRITE-TOPOLOGY：创建路径在 shadow/enforce 下也要把选择数据里的
  // canonical v2 refs（edgeRefV2 / BodyRef v2）写进载荷；off 逐字保持 legacy。
  // 是否真正放行由 createGate 决定（refs 缺失/混排/无法 canonical 化即禁写）。
  const v2CreateRefsActive = mode === 'new' && currentRpcV2WriteMode() !== 'off';
  const editParamsSupported = mode === 'edit' && EDITABLE_EDIT_FEATURE_TYPES.has(featureType ?? '');
  // 真编辑（宿主接了 applyOp）才锁结构键；壳期 edit 纯回调语义保持可交互。
  const structuralLocked = mode === 'edit' && applyOp !== undefined;
  const editReadOnly = structuralLocked && !editParamsSupported;
  const storedNumberString = (value: unknown): string | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? String(value) : undefined;
  const storedRegionsForEdit = React.useMemo<number[] | undefined>(() => {
    if (!editParams) return mode === 'edit' ? [] : undefined;
    if (Array.isArray(editParams.regions))
      return editParams.regions.filter((v): v is number => typeof v === 'number' && v >= 0);
    if (typeof editParams.regionIndex === 'number') return [editParams.regionIndex];
    return [];
  }, [editParams, mode]);

  const [resultType, setResultType] = React.useState<FeatureResultType>(() =>
    editParams?.bodyType === 'THIN' ? 'thinWall' : 'solid');
  // v1.53（ADR-0005 Phase 6）：薄壁厚度（mm）；v1.55 增中间平面（厚度以边界为中心）。
  // 默认 5 mm 对齐旧 mm 文档 live 证据（extrude-upto2-thin.png）。
  // 第二厚度未实现（live 证据有此行，但产品无对应通道 → 禁用值行，不参与载荷）。
  const [thinThickness, setThinThickness] = React.useState(
    () => storedNumberString((editParams as { thinThicknessMm?: unknown } | undefined)?.thinThicknessMm) ?? '5');
  const [thinMidPlane, setThinMidPlane] = React.useState(
    () => (editParams as { thinMidPlane?: unknown } | undefined)?.thinMidPlane === true);
  // ADR-0020 S4c：薄壁厚度表达式（仅 THIN；length > 0）。
  const storedThinThicknessExpression = React.useMemo(
    () => readStoredExpression(editParams, 'thinThicknessExpression'),
    [editParams],
  );
  const thinThicknessField = useExpressionField(storedThinThicknessExpression);
  const storedMaterializedThinThickness = React.useMemo<number | undefined>(() => {
    const raw = (editParams as { thinThicknessMm?: unknown } | undefined)?.thinThicknessMm;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  const [booleanScope, setBooleanScope] = React.useState<FeatureBooleanScope>(() => {
    if (mode !== 'edit') return 'new';
    const operation = editParams?.operation;
    if (operation === 'new' || operation === 'add' || operation === 'remove' || operation === 'intersect')
      return operation;
    return editParams?.newBody === true ? 'new' : featureType === 'revolve' || featureType === 'booleanAdd' ? 'add' : 'new';
  });
  const [chips, setChips] = React.useState<FeatureDialogEntity[]>([...(entities ?? [])]);
  // ADR-0020 S4b：落库深度表达式（编辑既有；shared 1.73 `distanceExpression`）。
  const storedDistanceExpression = React.useMemo(
    () => readStoredExpression(editParams, 'distanceExpression'),
    [editParams],
  );
  // 审计 B1 裁决（2026-11-16）：新建拉伸深度缺省 10 mm 是面向 mm 文档的
  // 产品单位决策（不随 live 副本的 1 in / 旧证据 25 mm 改动）——刻意保留。
  // S4a 物化快照（变量表读取失败/加载中时，未触碰的落库表达式用它放行提交）。
  const storedMaterializedDistance = React.useMemo<number | undefined>(() => {
    const raw = editParams?.distance;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  // S4b：有表达式时失焦显示后端物化的求值快照（`distance` 数值），不是表达式原文。
  const [distance, setDistance] = React.useState(() => {
    if (storedDistanceExpression !== undefined) {
      const materialized = storedNumberString(editParams?.distance);
      return materialized !== undefined
        ? formatDimensionPopupValue('length', Number(materialized))
        : storedDistanceExpression;
    }
    return storedNumberString(editParams?.distance) ?? '10';
  });
  // ADR-0020 S4c：S4b 深度字段迁移到通用 ExpressionNumberField（同一求值/
  // 补全/内联创建引擎；data-depth-* 观测面保持不变）。
  const depthField = useExpressionField(storedDistanceExpression);
  const [depthFocused, setDepthFocused] = React.useState(false);
  /** 本对话框设置的深度错误原文（只清除自己设置的错误，不吞后端/其它错误）。 */
  const depthSubmitErrorRef = React.useRef<string | undefined>(undefined);
  // ADR-0020 S4c：旋转角表达式（按度书写；非全周；求值 deg → 契约弧度）。
  const storedRevolveAngleExpression = React.useMemo(
    () => readStoredExpression(editParams, 'angleExpression'),
    [editParams],
  );
  const revolveAngleField = useExpressionField(storedRevolveAngleExpression);
  const storedMaterializedRevolveAngle = React.useMemo<number | undefined>(() => {
    const raw = editParams?.angle;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  // v1.52（ADR-0005 Phase 5）：upToSurface 目标面快照（路由时选中面；对话框打开即清选择）
  // / 落库 faceRef（edit 只读回显）。与 mirror 面快照同源但独立命名，避免两通道耦合。
  // 打开对话框后画布拾取被 useOnshapeSelection 的 paused 策略禁用并清选择——
  // live 点选目标面登记 blocked-capability（ADR-0005 Phase 5 增补），不伪造通道。
  const upToFaceSnapshot = React.useMemo(() => (initialFaces ?? []).flatMap((entry) => {
    if (entry.kind !== 'face' || entry.topologyId === undefined) return [];
    return [{ topologyId: entry.topologyId, ownerBodyKey: entry.ownerBodyKey }];
  }), [initialFaces]);
  const storedEndFaceRef = React.useMemo<LubanTopologyId | undefined>(() => {
    if (mode !== 'edit') return undefined;
    const raw = (editParams as { endFaceRef?: unknown } | undefined)?.endFaceRef;
    if (typeof raw !== 'object' || raw === null) return undefined;
    const face = raw as { nodeId?: unknown; entityId?: unknown };
    return typeof face.nodeId === 'number' && typeof face.entityId === 'number'
      ? { nodeId: face.nodeId, entityId: face.entityId }
      : undefined;
  }, [mode, editParams]);
  // R2-WEB-WRITE：upToSurface 的落库 faceRefV2 只在 faceRef 未变时保真；终止
  // 条件改走其它模式时与 legacy endFaceRef 一并清除（避免 stale v2 绑定）。
  const storedEndFaceRefV2 = React.useMemo<unknown>(() => {
    if (mode !== 'edit') return undefined;
    return (editParams as { endFaceRefV2?: unknown } | undefined)?.endFaceRefV2;
  }, [mode, editParams]);
  const upToSurfaceFaceRef = storedEndFaceRef
    ?? (upToFaceSnapshot.length === 1 ? upToFaceSnapshot[0]!.topologyId : undefined);
  const upToSurfaceFaceMultiple = mode === 'new' && upToFaceSnapshot.length > 1;
  // v1.54（ADR-0005 Phase 5 增补）：upToSurface「偏移距离」+ 反向（live 证据
  // extrude-endbound-surface.json 行 hasOffset=偏移距离）。缺省关闭；仅成形到面可用。
  const storedEndOffsetMm = (editParams as { endOffsetMm?: unknown } | undefined)?.endOffsetMm;
  const [endOffsetEnabled, setEndOffsetEnabled] = React.useState(
    () => typeof storedEndOffsetMm === 'number' && storedEndOffsetMm > 0);
  const [endOffset, setEndOffset] = React.useState(
    () => storedNumberString(storedEndOffsetMm) ?? '1');
  const [endOffsetOpposite, setEndOffsetOpposite] = React.useState(
    () => (editParams as { endOffsetOppositeDirection?: unknown } | undefined)?.endOffsetOppositeDirection === true);
  // v1.22 ADR-0005 已支持 extrude endBound=blind/throughAll；v1.52 增 upToSurface
  // （目标面=路由快照；打开后点选 blocked）；v1.54 增「偏移距离」+ 反向。
  const [endBound, setEndBound] = React.useState<'blind' | 'throughAll' | 'upToSurface' | 'upToNext' | 'upToVertex'>(() => {
    const stored = (editParams as { endBound?: unknown } | undefined)?.endBound;
    if (stored === 'throughAll') return 'throughAll';
    if (stored === 'upToSurface') return 'upToSurface';
    if (stored === 'upToNext') return 'upToNext';
    if (stored === 'upToVertex') return 'upToVertex';
    return 'blind';
  });
  // ADR-0017 Stage G1：extrude「成形到顶点」——目标顶点候选来自全部草图实体
  // （点/线端点/弧端点/圆心；与后端 sketchVertexPositionsFrom 的支持面一致）。
  const storedEndVertexRef = React.useMemo<ExtrudeVertexRef | undefined>(() => {
    const raw = (editParams as { endVertexRef?: unknown } | undefined)?.endVertexRef;
    if (typeof raw !== 'object' || raw === null) return undefined;
    const ref = raw as { sketchId?: unknown; entityId?: unknown; part?: unknown };
    if (typeof ref.sketchId !== 'string' || typeof ref.entityId !== 'number') return undefined;
    if (ref.part !== 'start' && ref.part !== 'end' && ref.part !== 'center') return undefined;
    return { sketchId: ref.sketchId, entityId: ref.entityId, part: ref.part };
  }, [editParams]);
  const [endVertexKey, setEndVertexKey] = React.useState<string>(() =>
    storedEndVertexRef ? encodeVertexRef(storedEndVertexRef) : '');
  const [vertexOptions, setVertexOptions] = React.useState<ExtrudeVertexOption[]>([]);
  const [vertexOptionsLoading, setVertexOptionsLoading] = React.useState(false);
  // C3 v1.90 extrude upToVertex（enforce + v2 目标草图行）：目标候选只来自同一
  // 严格 output；探针缓存 key = 草图元素 id（过渡定位句柄，不是载荷身份）。
  const [v2EndVertexTargets, setV2EndVertexTargets] = React.useState<
    ReadonlyMap<string, SketchV2EndVertexTargetProbe>
  >(new Map());
  const [v2EndVertexIssue, setV2EndVertexIssue] = React.useState<SketchV2OutputUiIssue | undefined>(undefined);
  const [v2EndVertexPinsChanged, setV2EndVertexPinsChanged] = React.useState<
    {
      readonly previous: SketchV2SelectionPins;
      readonly next: SketchV2SelectionPins;
      readonly sketchLabel: string;
    } | undefined
  >(undefined);
  const v2EndVertexPinsRef = React.useRef<ReadonlyMap<string, SketchV2SelectionPins>>(new Map());
  const v2EndVertexKeyRef = React.useRef(endVertexKey);
  const selectedVertexOption = vertexOptions.find((option) => option.key === endVertexKey);
  // R-SKETCH-19（默认 off）：upToVertex 目标的受控画布拾取状态。命中只复用既有
  // v2 候选键（v2|sketchElementId|positionKey）→ 与下拉同一 setEndVertexKey。
  const canvasPickMode = currentSketchV2CanvasPickMode();
  const [canvasPickActive, setCanvasPickActive] = React.useState(false);
  const [canvasPickIssue, setCanvasPickIssue] = React.useState<SketchV2CanvasPickIssue | undefined>(undefined);
  // legacy 目标只在「未选/选择键不在候选中」时回落落库 legacy ref（编辑回显）。
  // v2 选项在场时绝不回落 legacy ref（两代际引用互斥，不混发）。
  const resolvedEndVertexRef = selectedVertexOption !== undefined
    ? selectedVertexOption.ref
    : (mode === 'edit' ? storedEndVertexRef : undefined);
  const initialEndVertexV2 = React.useMemo(() => readInitialEndVertexRefV2(editParams), [editParams]);
  // 探针 effect 只消费挂载时的落库引用（editParams 身份不稳定时不重复触发读取）。
  const initialEndVertexV2Ref = React.useRef(initialEndVertexV2);
  // v2 回显只在编辑模式且落库引用为 v2 时启用一次（当前 output 上重解析）。
  const initialEndVertexV2EchoRef = React.useRef(
    mode === 'edit' && initialEndVertexV2.kind === 'v2',
  );
  React.useEffect(() => {
    v2EndVertexKeyRef.current = endVertexKey;
  }, [endVertexKey]);
  // ADR-0017 Stage E：方向/起始偏移按 Onshape 真实复选框表达；edit 模式回显
  // 落库值（direction=backward / startOffsetMm≠0）。起始偏移勾选才随载荷下发。
  const [direction, setDirection] = React.useState<FeatureDirection>(
    () => editParams?.direction === 'backward' ? 'backward' : 'forward');
  const [startOffset, setStartOffset] = React.useState(
    () => storedNumberString(editParams?.startOffsetMm) ?? '');
  const [startOffsetEnabled, setStartOffsetEnabled] = React.useState(
    () => typeof editParams?.startOffsetMm === 'number');
  // ADR-0020 S4c：起始偏移表达式（仅勾选时适用；有符号长度，允许负/零）。
  const storedStartOffsetExpression = React.useMemo(
    () => readStoredExpression(editParams, 'startOffsetExpression'),
    [editParams],
  );
  const startOffsetField = useExpressionField(storedStartOffsetExpression);
  const storedMaterializedStartOffset = React.useMemo<number | undefined>(() => {
    const raw = editParams?.startOffsetMm;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
  }, [editParams]);
  // 2026-11-16 W14（Onshape live 拉伸 2）：起始偏移=折叠组。未勾选=收起（内容
  // 不渲染）；勾选自动展开；箭头独立开合——折叠只改可见性，载荷仍由
  // startOffsetEnabled + 值行决定（收起绝不静默丢 startOffsetMm）。
  const [startOffsetExpanded, setStartOffsetExpanded] = React.useState(true);
  const startOffsetVisible = startOffsetEnabled && startOffsetExpanded;
  const [symmetric, setSymmetric] = React.useState(() => editParams?.symmetric === true);
  // v1.24 secondDirection（extrude）：Onshape「第二个终止位置」平铺复选 + 距离/
  // 终止条件。契约缺省=主方向相反侧；首切片 UI 不暴露方向翻转（方向由
  // scenario/合同显式携带时仍按落库回显）。
  const storedSecondDirection = React.useMemo(() => {
    const value = (editParams as { secondDirection?: unknown } | undefined)?.secondDirection;
    return value && typeof value === 'object' ? value as Record<string, unknown> : undefined;
  }, [editParams]);
  const [secondDirectionEnabled, setSecondDirectionEnabled] = React.useState(
    () => storedSecondDirection !== undefined,
  );
  const [secondDirectionDepth, setSecondDirectionDepth] = React.useState(
    () => storedNumberString(storedSecondDirection?.distanceMm) ?? '5',
  );
  const [secondDirectionEndBound, setSecondDirectionEndBound] = React.useState<'blind' | 'throughAll'>(
    () => storedSecondDirection?.endBound === 'throughAll' ? 'throughAll' : 'blind',
  );
  // ADR-0020 S4c：第二方向深度表达式（后端复核后仅 blind 合法；throughAll 清除）。
  const storedSecondDirectionExpression = React.useMemo(
    () => readStoredExpression(editParams, 'secondDirectionDistanceExpression'),
    [editParams],
  );
  const secondDirectionField = useExpressionField(storedSecondDirectionExpression);
  const storedMaterializedSecondDirection = React.useMemo<number | undefined>(() => {
    const raw = storedSecondDirection?.distanceMm;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [storedSecondDirection]);
  // v1.51（ADR-0005 Phase 4）：拔模角（度制）+ 反向。缺省关闭；有效角为正=材料外扩。
  const [draftEnabled, setDraftEnabled] = React.useState(() =>
    typeof editParams?.draftAngleDeg === 'number' && editParams.draftAngleDeg !== 0);
  const [draft, setDraft] = React.useState(() => storedNumberString(editParams?.draftAngleDeg) ?? '');
  const [draftPullDirection, setDraftPullDirection] = React.useState(() => editParams?.draftPullDirection === true);
  // ADR-0020 S4c：拔模角表达式（度制；非零且 |deg|<89）。
  const storedDraftAngleExpression = React.useMemo(
    () => readStoredExpression(editParams, 'draftAngleExpression'),
    [editParams],
  );
  const draftField = useExpressionField(storedDraftAngleExpression);
  const storedMaterializedDraftAngle = React.useMemo<number | undefined>(() => {
    const raw = editParams?.draftAngleDeg;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
  }, [editParams]);
  // revolve fullRevolve（S4c 表达式适用性在派生段前需要；角度数值态仍在下方）。
  const [fullRevolve, setFullRevolve] = React.useState(() => editParams?.fullRevolve !== false);
  // 2026-11-15 live（合并范围）：全部合并=省略 mergeScope（契约缺省=自动合并全部
  // 上游体）；取消勾选仅在可解析到目标体时发 [{bodyKey}]。缺省未勾选（live 同态）。
  const [mergeAll, setMergeAll] = React.useState(false);
  // 透明度滑杆（M6-c T5 对齐采集底栏；0=不透明。语义挂账见文件头注）。
  const [transparency, setTransparency] = React.useState(0);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [expanded, setExpanded] = React.useState<Record<CollapsibleSection['id'], boolean>>(() =>
    Object.fromEntries(SECTIONS.map((s) => [s.id, s.defaultExpanded])) as Record<
      CollapsibleSection['id'],
      boolean
    >,
  );
  // 提交态（M4-T6）：提交中禁重入；错误就地 Alert（六态 error，对话框不关）。
  const [submitting, setSubmitting] = React.useState(false);
  const [legacySketchReadOnly, setLegacySketchReadOnly] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);
  // 卸载守卫：pending 期间宿主关闭（✗）后的迟到回包不得再 setState。
  // StrictMode 正确形态（T8 真栈冒烟修正，同 SketchDialog——原形态 dev 双挂载后
  // 恒 false，提交回包永远早退：aria-busy 永挂、onConfirm 永不执行）。
  const aliveRef = React.useRef(true);
  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  // Escape 关闭（M5-T1 D-T9-5）：自研非模态面板（非 iTwinUI Dialog）无官方
  // dismissal——document keydown 挂载期一次注册（Escape→onCancel），回调经
  // ref 取用，不随 props/重渲染重挂（CanvasContextMenu.tsx:226-234 同款模式；
  // IModelApp Escape 工具语义共存——P1 波次已放行传播，两层语义并存）。
  const onCancelRef = React.useRef(onCancel);
  onCancelRef.current = onCancel;
  // M6-b T6：Escape 出口经 ref 间接——拾取态下分叉为「只结束拾取」（回对话框
  // 不关面板），分叉逻辑在 stopPick 定义后回填（渲染体内同步完成，先于任何
  // 事件可达；缺省回落 onCancel 保持 M5-T1 语义）。
  const onEscapeRef = React.useRef<() => void>(() => onCancelRef.current?.());
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscapeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
    // 监听终身一次挂载；闭包内一律走 ref（意图在此注记，非遗漏依赖）。
  }, []);

  // 布尔作用域 → 提交语义：
  // - v1.19（Tutorial 2）：extrude/revolve 的「新建/加入」是**同一特征内**的 operation
  //   （不再拆 booleanAdd 特征行）。
  // - v1.22（ADR-0005）：extrude 的 remove/intersect 后端已落地；revolve 仍仅 add。
  // - 显式 booleanAdd/booleanSubtract 对话框保留旧映射（加入→booleanAdd、移除→booleanSubtract）。
  const nativeOperationScope = featureType === 'extrude' || featureType === 'revolve';
  const booleanScopeCapable =
    mode === 'new' &&
    (featureType === 'extrude' || featureType === 'revolve' || featureType === 'booleanAdd' || featureType === 'booleanSubtract') &&
    applyOp !== undefined;
  const booleanScopeMapped = booleanScopeCapable && !nativeOperationScope ? booleanScopeFeatureType(booleanScope) : undefined;
  const effectiveFeatureType = booleanScopeMapped ?? featureType;
  // Onshape live + 审计（2026-11-15）：通用布尔作用域页签只对真正消费该状态的
  // 特征类型渲染（extrude/revolve 走原生 operation，booleanAdd/Subtract 走
  // booleanScopeFeatureType 映射）。pattern/mirror 的载荷不读取 booleanScope，
  // 旧通用页签是可点击 no-op——不得再渲染。
  const booleanScopeTabsVisible =
    featureType === undefined
    || featureType === 'extrude'
    || featureType === 'revolve'
    || featureType === 'booleanAdd'
    || featureType === 'booleanSubtract';
  // 特征内 operation：extrude 的 new/add/remove/intersect 均已实现；
  // revolve 为 new/add/remove（v1.23 ADR-0005 Phase 2；intersect 仍无后端路径，页签禁用）。
  const nativeOperation = nativeOperationScope
    ? (featureType === 'revolve' && booleanScope === 'intersect' ? undefined : booleanScope)
    : undefined;
  // 草图通道（M6-a T6 extrude / M6-b T4 revolve；M7 v1.10 扩布尔）：新建提交走 sketchId 寻址
  //（数据源/门禁裁决见文件头注）；其余特征类型与 edit/壳期路径一概不进本通道。
  const booleanChannel =
    (mode === 'new' || mode === 'edit')
    && (effectiveFeatureType === 'booleanAdd' || effectiveFeatureType === 'booleanSubtract')
    && applyOp !== undefined;
  // 编辑既有 extrude/revolve/boolean* 也复用形态/面域拾取与实时预览。
  const editSketchFeature = mode === 'edit'
    && (effectiveFeatureType === 'extrude' || effectiveFeatureType === 'revolve' || booleanChannel);
  const sketchChannel =
    ((mode === 'new'
      && (effectiveFeatureType === 'extrude' || effectiveFeatureType === 'revolve' || booleanChannel))
      || editSketchFeature)
    && applyOp !== undefined;
  const revolveChannel = sketchChannel && effectiveFeatureType === 'revolve';
  const extrudeChannel = sketchChannel && effectiveFeatureType === 'extrude';
  // ── ADR-0020 S4b/S4c：拉伸深度表达式（迁移到 ExpressionNumberField）──
  // 组件持有 `#` 补全/内联创建/聚焦失焦语义；宿主只消费回报的求值。
  const depthExpressionActive = effectiveFeatureType === 'extrude';
  const depthVariableList = React.useMemo(() => variables ?? [], [variables]);
  /** P3a：表达式存在时预览只用求值数；无效表达式不得回落数值草稿。 */
  const depthEvaluation = depthField.evaluation;
  // P2a：本地求值由无效转有效（如变量表刷新/内联创建成功）→ 清除自身错误。
  // 只清除本对话框设置的深度错误（不吞后端/其它提交错误）。
  React.useEffect(() => {
    if (!depthEvaluation?.ok) return;
    const message = depthSubmitErrorRef.current;
    if (message === undefined) return;
    depthSubmitErrorRef.current = undefined;
    setError((current) => (current === message ? undefined : current));
  }, [depthEvaluation]);
  // 布尔上游门禁（B1 复审 Important）：布尔特征 requiresUpstream=true，无上游时后端
  // 只会把失败吞成 status=1 死节点（op 仍 ok:true）——UI 侧先挡：无实体时禁用
  // 加入/移除页签与提交（诚实提示），后端 op 边界另有同口径拒收（双层防御）。
  const booleanScopeNoBody = booleanScopeCapable && !hasBodies;
  const booleanUpstreamMissing = booleanChannel && !hasBodies;
  // fillet 通道（M6-b T6）：体边拾取非草画面域——不进草图通道；输入集=体上
  // 拾得的边（持久拓扑 id 对），提交面同 applyOp。
  const filletChannel = (mode === 'new' || mode === 'edit') && featureType === 'fillet' && applyOp !== undefined;
  // 2026-11-05（能力补齐 Slice 1）：chamfer 复用 fillet 的边拾取/owner/target 通道。
  // 后端 ChamferParams 已发布；本片只接 UI（首版 equal distance：mode=2，values1=values2=d）。
  const chamferChannel = (mode === 'new' || mode === 'edit') && featureType === 'chamfer' && applyOp !== undefined;
  const edgePickChannel = filletChannel || chamferChannel;
  // B2 loft 通道（首版两平行截面）：**双截面草图**选择器——不走 sketchChannel
  //（loft 无面域读取：服务端每草图取最大面域；载荷 {sketchIds, bodyType:'SOLID'}）。
  // ribbon 现有 'loft' 条目无注册工具（伪 toolId，见 Ribbon.tsx 注记），入口改道
  // 本对话框；guides/端条件/sections UI 首版不做。
  const loftChannel = mode === 'new' && featureType === 'loft' && applyOp !== undefined;
  // B3 sweep 通道（首版单闭合轮廓沿单直线路径）：**双草图选择器**——不走 sketchChannel
  //（sweep 无面域读取：服务端轮廓取最大面域、路径须恰一条直线；载荷
  // {profileSketchId, pathSketchId, bodyType:'SOLID'}）。ribbon 的 SweepFaces 为真实直改
  // 工具 id，但参数化特征链入口特例改道本对话框（见 Ribbon.tsx 注）；twist/scale/lock/
  // guides UI 首版不做。
  const sweepChannel = mode === 'new' && featureType === 'sweep' && applyOp !== undefined;
  // B4 v1.13 mirror 通道：世界平面三选一（XY/YZ/XZ）+ keepOriginal 恒 true（首版保留原体
  // 并与镜像体 Unite）。无草图/面域/边拾取输入——参数只有平面；上游体由服务端特征链供给
  //（requiresUpstream——无实体时 UI 先挡 + 后端 op 边界同口径拒收）。ribbon 的 MirrorElements
  // 是真实直改工具 id，但参数化特征链入口特例改道本对话框（见 Ribbon.tsx 注）。
  const mirrorChannel = (mode === 'new' || mode === 'edit') && featureType === 'mirror' && applyOp !== undefined;
  const mirrorUpstreamMissing = mirrorChannel && !hasBodies;
  // v1.37（ADR-0011）：任意平面镜像（planeLine）暂无 UI 编辑——禁止用世界平面下拉静默覆盖。
  const mirrorPlaneLineReadOnly = mirrorChannel && mode === 'edit' && editParams?.planeLine !== undefined;
  // B5 v1.14 pattern 通道：PART/body 级阵列（kind=linear/circular；count 含原件）。
  // 无草图/面域/边拾取输入——参数只有 kind/count/spacing?/angle?/axis；上游体由服务端
  // 特征链供给（requiresUpstream——无实体时 UI 先挡 + 后端 op 边界同口径拒收）。
  const patternChannel = (mode === 'new' || mode === 'edit') && featureType === 'pattern' && applyOp !== undefined;
  const patternUpstreamMissing = patternChannel && !hasBodies;
  // B6 M-A4.2a body boolean 通道（shared 1.16 BooleanBodiesParams）：以 body 为
  // 操作对象——target 单选 + tools 多选（均取 getBodies 的 active authored 读面），
  // operation unite/subtract/intersect（T12 起全支持），keepTools 决定成功后是否
  // 消费工具。载荷目标只经 params.targets（M4.1 planBooleanInsert：params 是唯一
  // 真源；op 层 targetBodyId 可选且不一致会被拒——本通道不发）。**与 M7 的草图
  // 布尔（booleanAdd/booleanSubtract 页签/通道）互不相干，后者保持原样。**
  const booleanBodiesChannel =
    mode === 'new' && featureType === 'booleanBodies' && applyOp !== undefined;
  // ── B6 M-A3.2a：newBody / target body（body-producing 特征）─────────────────
  // extrude 新建实体结构键（new 模式=用户勾选；edit 模式由落库 params 回显且
  // 禁用——结构键不可翻转）；N>1 的目标实体选择（值进 op.targetBodyId）。
  const [newBody, setNewBody] = React.useState<boolean>(() => readStoredNewBody(initialParams));
  const [targetBodyKey, setTargetBodyKey] = React.useState(() => {
    // B4 mirror faceRef：路由时快照的单个面所属 body 作为 N>1 目标实体默认值，
    // 与镜像面保持同体（后续用户改目标下拉会被 ownerMismatch 守卫拦下）。
    if (featureType !== 'mirror' || mode !== 'new') return '';
    const faces = (initialFaces ?? []).filter(
      (entry) => entry.kind === 'face' && entry.ownerBodyKey !== undefined,
    );
    return faces.length === 1 ? faces[0]!.ownerBodyKey! : '';
  });
  // v1.19：extrude/revolve 的「新建」由布尔作用域页签表达（Onshape 同构）；旧 newBody 复选
  // 仅 edit 模式作只读回显（结构键不可翻转）。
  const operationNewBody = mode === 'new' && nativeOperationScope && booleanScope === 'new';
  const effectiveNewBody = mode === 'edit' ? readStoredNewBody(initialParams) : (newBody || operationNewBody);
  // throughAll 需要上游实体（后端 zod superRefine 同口径）。new/newBody 时禁用选项；
  // 操作页签切到 new 后本地态回落到 blind，避免「UI 显示贯穿、载荷实际盲孔」错位。
  const endBoundAllowed = extrudeChannel && nativeOperation !== 'new' && !effectiveNewBody;
  // v1.53：薄壁单侧厚度；首版与 upToSurface/symmetric/draft/第二方向互斥（后端 zod 同口径）。
  const thinWallActive = extrudeChannel && resultType === 'thinWall';
  // ADR-0020 S4c：表达式适用性（不满足即清除/不发送；绝不发后端会拒收的组合）。
  const thinThicknessExpressionActive = thinWallActive && thinThicknessField.expression !== undefined;
  const startOffsetExpressionApplicable = extrudeChannel && startOffsetEnabled;
  const secondDirectionExpressionApplicable = extrudeChannel && secondDirectionEnabled
    && !symmetric && secondDirectionEndBound === 'blind';
  const revolveAngleExpressionApplicable = revolveChannel && !fullRevolve;
  const radiusExpressionApplicable = filletChannel && !chamferChannel;
  const thinThicknessNumber = thinThicknessExpressionActive && thinThicknessField.evaluation?.ok
    ? thinThicknessField.evaluation.value
    : Number(thinThickness);
  const thinThicknessValid = !thinWallActive
    || (thinThicknessExpressionActive
      ? thinThicknessField.evaluation?.ok === true
      : (thinThickness.trim() !== '' && Number.isFinite(thinThicknessNumber) && thinThicknessNumber > 0));
  // v1.52：upToSurface 需要上游 + 恰一个面快照（多选/无面不猜）；new/newBody 同 throughAll 禁用。
  // v1.53：薄壁不做 upToSurface/upToNext（首版仅 blind/throughAll）。
  const upToSurfaceAllowed = endBoundAllowed && !thinWallActive
    && upToSurfaceFaceRef !== undefined && !upToSurfaceFaceMultiple;
  const upToNextAllowed = endBoundAllowed && !thinWallActive;
  // ADR-0017 Stage G1：upToVertex 选中后先加载候选顶点；未选顶点时 UI 保持该
  // 终止类型（提示 + 禁提交），不回跳「给定深度」（upToSurface 的目标面在打开时
  // 已快照，故其无可选面时禁用选项；这里候选是异步加载的，语义不同）。
  const upToVertexSelectable = endBoundAllowed && !thinWallActive;
  const effectiveEndBound: 'blind' | 'throughAll' | 'upToSurface' | 'upToNext' | 'upToVertex' =
    endBound === 'throughAll' && endBoundAllowed ? 'throughAll'
      : endBound === 'upToSurface' && upToSurfaceAllowed ? 'upToSurface'
        : endBound === 'upToNext' && upToNextAllowed ? 'upToNext'
          : endBound === 'upToVertex' && upToVertexSelectable ? 'upToVertex'
            : 'blind';
  const upToVertexActive = extrudeChannel && effectiveEndBound === 'upToVertex';
  // C3 v1.90 extrude upToVertex（default off）：唯一门控 VITE_SKETCH_V2_OUTPUT_UI=
  // enforce + upToVertex 生效；目标草图行 v2 才走新路径（v1 行仍 legacy）。
  const v2EndVertexMode = extrudeChannel && v2OutputUiMode.mode === 'enforce';
  const v2EndVertexActive = v2EndVertexMode && upToVertexActive;
  // v2 提交计划：选择键 → 恰一 endVertexRefV2（形状权威=shared parser；身份只来自
  // 当前严格 output）。v1 选择/未选 → undefined（legacy 路径逐字不变）。
  const v2EndVertexPlan: SketchV2EndVertexRefV2BuildResult | undefined = React.useMemo(() => {
    if (!v2EndVertexActive) return undefined;
    const v2Selection = selectedVertexOption?.v2;
    if (v2Selection === undefined) return undefined;
    const probe = v2EndVertexTargets.get(v2Selection.sketchElementId);
    if (probe === undefined || probe.kind !== 'v2') {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/end-vertex-selection-invalid',
          path: 'endVertexKey',
          message: 'the selected v2 target output is not available; re-select the target vertex',
        },
      };
    }
    return sketchV2EndVertexRefV2FromView(probe.view, v2Selection.positionKey);
  }, [v2EndVertexActive, selectedVertexOption, v2EndVertexTargets]);
  const v2EndVertexRefPayload = v2EndVertexPlan?.kind === 'ready'
    ? v2EndVertexPlan.endVertexRefV2
    : undefined;
  // 编辑行落库 endVertexRefV2 结构非法（shared 严格 validator：unknown key/数字
  // id/vertexId 缺失/与 legacy 同给/endBound 配对不符）→ 禁写（fail-closed）。
  const storedV2EndVertexIssue = React.useMemo<SketchV2OutputUiIssue | undefined>(() => {
    if (mode !== 'edit' || !extrudeChannel || v2OutputUiMode.mode !== 'enforce') return undefined;
    return initialEndVertexV2.kind === 'invalid' ? initialEndVertexV2.issue : undefined;
  }, [mode, extrudeChannel, v2OutputUiMode.mode, initialEndVertexV2]);
  const upToVertexAllowed = upToVertexSelectable
    && v2EndVertexIssue === undefined
    && storedV2EndVertexIssue === undefined
    && (resolvedEndVertexRef !== undefined || v2EndVertexPlan?.kind === 'ready');
  // v1.54：偏移距离仅在有效 upToSurface 下启用；输入须为有限正数（与 zod 同域）。
  const endOffsetActive = extrudeChannel && effectiveEndBound === 'upToSurface'
    && upToSurfaceFaceRef !== undefined;
  const endOffsetNumber = Number(endOffset);
  const endOffsetValid = !(endOffsetActive && endOffsetEnabled)
    || (endOffset.trim() !== '' && Number.isFinite(endOffsetNumber) && endOffsetNumber > 0);
  React.useEffect(() => {
    if (endBound === 'throughAll' && !endBoundAllowed) setEndBound('blind');
    if (endBound === 'upToSurface' && !upToSurfaceAllowed) setEndBound('blind');
    if (endBound === 'upToNext' && !upToNextAllowed) setEndBound('blind');
    if (endBound === 'upToVertex' && !upToVertexSelectable) setEndBound('blind');
  }, [endBound, endBoundAllowed, upToSurfaceAllowed, upToNextAllowed, upToVertexSelectable]);
  // v1.53：薄壁与 symmetric/draft/第二方向/upToSurface 互斥——切入薄壁时主动复位，
  // 避免「UI 显示拔模/对称、载荷实际被后端拒收」的错位。
  React.useEffect(() => {
    if (!thinWallActive) return;
    if (symmetric) setSymmetric(false);
    if (draftEnabled) setDraftEnabled(false);
    if (secondDirectionEnabled) setSecondDirectionEnabled(false);
    if (endBound === 'upToSurface' || endBound === 'upToNext') setEndBound('blind');
  }, [thinWallActive, symmetric, draftEnabled, secondDirectionEnabled, endBound]);
  // ADR-0020 S4c：表达式组件的“不适用清除”只在组件挂载时生效；第二方向/薄壁/
  // 拔模/起始偏移/旋转角的行可能随模式切换卸载——宿主补同口径清除，保证编辑
  // 回写/载荷绝不携带后端会拒收的表达式键。
  React.useEffect(() => {
    // 表达式不适用即清除，并把残留的表达式草稿归位为可解析数值（否则重新
    // 勾选/切回 blind 时输入框仍显示 `#expr`，数值路径 Number() → NaN）。
    if (!secondDirectionExpressionApplicable && secondDirectionField.expression !== undefined) {
      secondDirectionField.setExpression(undefined);
      setSecondDirectionDepth((prev) => numericTextOr(prev, '5'));
    }
    if (!startOffsetExpressionApplicable && startOffsetField.expression !== undefined) {
      startOffsetField.setExpression(undefined);
      setStartOffset((prev) => numericTextOr(prev, '0'));
    }
    if (!thinWallActive && thinThicknessField.expression !== undefined) {
      thinThicknessField.setExpression(undefined);
      setThinThickness((prev) => numericTextOr(prev, '5'));
    }
    if (!draftEnabled && draftField.expression !== undefined) {
      draftField.setExpression(undefined);
      setDraft((prev) => numericTextOr(prev, ''));
    }
    if (!revolveAngleExpressionApplicable && revolveAngleField.expression !== undefined) {
      revolveAngleField.setExpression(undefined);
      setAngleDegrees((prev) => numericTextOr(prev, '360'));
    }
  }, [
    secondDirectionExpressionApplicable, secondDirectionField,
    startOffsetExpressionApplicable, startOffsetField,
    thinWallActive, thinThicknessField,
    draftEnabled, draftField,
    revolveAngleExpressionApplicable, revolveAngleField,
  ]);
  const newBodyVisible = mode === 'edit' && (featureType === 'extrude' || featureType === 'revolve');
  // active authored body（consumed/orphan 不作写目标；服务端 getBodies 亦只回 authored）。
  const activeBodies = React.useMemo(
    () => (readTrustedBodies(bodies ?? EMPTY_BODIES)?.bodies ?? [])
      .filter((body) => body.active && body.authored !== false),
    [bodies],
  );
  // R2-WEB-WRITE / R2-WEB-WRITE-TOPOLOGY：v2 行编辑与 shadow/enforce 创建时，
  // BodyRef 经唯一 helper 携带 trusted body 的 canonical bodyId（bodyKey 仅
  // 过渡期定位句柄）；off/legacy 路径逐字不变（helper 失败时保持 legacy →
  // 创建/编辑门以稳定码禁写，绝不合成 bodyId）。
  const v2BodyRef = React.useCallback((bodyKey: string): BodyRef => {
    if (!v2WriteRow && !v2CreateRefsActive) return { bodyKey };
    const result = canonicalBodyTargetRef(bodyKey, activeBodies);
    return result.ok ? result.value : { bodyKey };
  }, [activeBodies, v2WriteRow, v2CreateRefsActive]);
  // R2-WEB（review2 P1）：边拾取工具的信任谓词（undefined=读面不可用 →
  // legacy 放行；读面在场时非法 v2 body 永不成为 fillet 写目标）。
  const pickTrustedBodyKeys = React.useMemo(() => trustedBodyKeySet(bodies), [bodies]);
  // I2：**所有**可提交的 insertFeature 通道都需要 target 能力——后端 planInsert 对
  // 每个非 newBody insert 在 N>1 时同口径要求 targetBodyId（fillet/chamfer/shell 等
  // 依附型特征也不例外，只是它们不产新体）。newBody 唯一的例外（新体由本 op 创建）。
  const insertTargetChannel =
    mode === 'new' &&
    applyOp !== undefined &&
    effectiveFeatureType !== undefined;
  // ── Critical 1：fillet/chamfer/shell 的 target 不能手动选 ──────────────────
  // fillet：target 由**拾取边的父体**自动推导（owner=拾取元素 id=getBodies.bodyKey）。
  // 混合体/孤儿/消费态 owner → 显式错误 + 禁提交，绝不回落默认 target。
  // chamfer/shell：工具体/picker 未接线，无法提供 owner → 禁提交（不默认）。
  // 拾取边 + 父体 elementId 原子成对（Critical 1）：去重键含 owner——两 body 的边
  // 即使 refKey（边自身 id）碰撞也不会互相覆盖；跨体即混合错误，绝不错体提交。
  const [filletPicks, setFilletPicks] = React.useState<Array<{ ref: FilletEdgeRef; ownerElementId: string }>>(() => {
    // 编辑既有 fillet：回显落库边集（params.edges 即 FilletEdgeRef[]）。
    // R2-WEB：保留只读 bodyKey/edgeRefV2 供显示与校验；写载荷仍只发 legacy
    // `{ edge }`（web 不是 v2 writer，下方 buildParams 显式窄化）。
    if (mode !== 'edit' || !Array.isArray(editParams?.edges)) return [];
    return (editParams.edges as unknown[]).flatMap((item) => {
      const edge = (item as { edge?: unknown } | null)?.edge;
      if (!edge || typeof edge !== 'object') return [];
      const source = item as { bodyKey?: unknown; edgeRefV2?: unknown };
      return [{
        ref: {
          edge: edge as FilletEdgeRef['edge'],
          ...(typeof source.bodyKey === 'string' ? { bodyKey: source.bodyKey } : {}),
          ...(source.edgeRefV2 === undefined
            ? {}
            : { edgeRefV2: source.edgeRefV2 as FilletEdgeRef['edgeRefV2'] }),
        },
        ownerElementId: '',
      }];
    });
  });
  const filletEdges = React.useMemo(() => filletPicks.map((pick) => pick.ref), [filletPicks]);
  // R2-WEB-WRITE / R2-WEB-WRITE-TOPOLOGY：边 ref 序列化。
  // - off/legacy 路径逐字保持旧载荷 `{edge}`（不携带 bodyKey/edgeRefV2）；
  // - 编辑 v2 行与 shadow/enforce 创建保真 canonical `edgeRefV2`（bodyKey 来自
  //   落库 ref 或本次拾取的 owner body；它是过渡期定位句柄，不是身份）。
  const serializeFilletEdge = React.useCallback((
    ref: FilletEdgeRef,
    ownerElementId?: string,
  ): FilletEdgeRef => {
    if (!v2WriteRow && !v2CreateRefsActive) return { edge: ref.edge };
    const bodyKey = ref.bodyKey !== undefined && ref.bodyKey !== ''
      ? ref.bodyKey
      : (ownerElementId !== undefined && ownerElementId !== '' ? ownerElementId : undefined);
    return {
      edge: ref.edge,
      ...(bodyKey === undefined ? {} : { bodyKey }),
      ...(ref.edgeRefV2 === undefined ? {} : { edgeRefV2: ref.edgeRefV2 }),
    };
  }, [v2WriteRow, v2CreateRefsActive]);
  /** 保留 v2 身份的原始序列化（含缺少 edgeRefV2 的 legacy 条目）。 */
  const rawSerializedFilletEdges = React.useMemo(
    () => filletPicks.map((pick) => serializeFilletEdge(pick.ref, pick.ownerElementId)),
    [filletPicks, serializeFilletEdge],
  );
  // 整体 canonical 化条件：
  // - 创建 shadow/enforce：必须整体 v2（否则创建门以 ref-missing/mixed 禁写）；
  // - v2 行编辑：只要落库或本次输出出现 v2，就必须整体 v2（防混排）。
  const storedEdgeRefsHaveV2 = paramsV2.edgeRefs !== undefined && paramsV2.edgeRefs.v2 > 0;
  const rawEdgesHaveV2 = rawSerializedFilletEdges.some((edge) => edge.edgeRefV2 !== undefined);
  const editEdgeSetRequiresV2 = mode === 'edit' && v2WriteRow
    && (storedEdgeRefsHaveV2 || rawEdgesHaveV2);
  const edgeTargetsRequireCanonical = edgePickChannel
    && (v2CreateRefsActive || editEdgeSetRequiresV2);
  const edgeTargetPlan = React.useMemo(
    () => (edgeTargetsRequireCanonical
      ? canonicalEdgeTargetRefs(rawSerializedFilletEdges, { path: 'params.edges' })
      : undefined),
    [edgeTargetsRequireCanonical, rawSerializedFilletEdges],
  );
  // OD-IP-3 first-write seed gate (creation only): when the selection carries
  // no canonical refs yet, the backend producer may allocate them inside the
  // FeatureOp transaction. The seed payload (legacy edge + owning bodyKey)
  // stays explicit; no ID is synthesized on the client.
  const edgeSeedPlan = React.useMemo(
    () => (mode === 'new' && v2CreateRefsActive && edgeTargetPlan?.ok === false
      && edgeTargetPlan.issue.code === 'web-v2/ref-missing'
      ? firstWriteSeedEdgeTargets(rawSerializedFilletEdges, 'params.edges')
      : undefined),
    [mode, v2CreateRefsActive, edgeTargetPlan, rawSerializedFilletEdges],
  );
  const edgeSeedReady = edgeSeedPlan?.ok === true;
  /** 实际进入载荷的边集：canonical 通过时使用 canonical 副本；首写 seed
   *  （或门禁已禁写）保留 legacy 种子原样，后端在同事务分配身份。 */
  const serializedFilletEdges: FilletEdgeRef[] = edgeTargetPlan?.ok === true
    ? [...edgeTargetPlan.value]
    : rawSerializedFilletEdges;
  // R2-WEB：边 v2 只读投影（chips 显示/混合提示）；不参与写载荷。
  const edgeIdentityViews = React.useMemo(
    () => filletPicks.map((pick, index) => readFilletEdgeRefIdentity(pick.ref, `edges[${index}]`)),
    [filletPicks],
  );
  const edgeIdentityCounts = React.useMemo(() => {
    let v2 = 0;
    let legacy = 0;
    let invalid = 0;
    for (const identity of edgeIdentityViews) {
      if (identity.kind === 'v2') v2 += 1;
      else if (identity.kind === 'legacy') legacy += 1;
      else invalid += 1;
    }
    return { v2, legacy, invalid, mixed: v2 > 0 && legacy > 0 };
  }, [edgeIdentityViews]);
  const activeBodyKeys = React.useMemo(
    () => new Set(activeBodies.map((body) => body.bodyKey)),
    [activeBodies],
  );
  // 编辑既有 fillet 时落库边集无 ownerElementId（''）——不可据此推断 body；
  // 只有**本次新拾**的边携带 owner（拾取工具回调）。R2-WEB（review2 P1）：
  // 新建与编辑都按 trusted body 集复验新拾 owner（编辑模式此前完全未校验，
  // 非法 v2 body 的边可随 updateParams 写入）；空 owner 的历史边不参与校验。
  const filletPickedOwnerIds = React.useMemo(
    () => filletPicks
      .map((pick) => pick.ownerElementId)
      .filter((owner) => owner !== ''),
    [filletPicks],
  );
  const filletOwnersValidated = edgePickChannel && bodies !== undefined
    && (mode === 'new' ? filletEdges.length > 0 : filletPickedOwnerIds.length > 0);
  const filletUntrustedOwner = filletOwnersValidated
    ? filletPickedOwnerIds.find((owner) => !activeBodyKeys.has(owner))
    : undefined;
  const filletDistinctOwners = React.useMemo(
    () => [...new Set(filletPickedOwnerIds)],
    [filletPickedOwnerIds],
  );
  // 跨体 target 推导仅新建模式（updateParams 不携带 targetBodyId；编辑时新拾
  // 边允许跨体——后端按特征原有 body 关联校验）。
  const filletMixedOwners = filletOwnersValidated && mode === 'new'
    && filletDistinctOwners.length > 1;
  const filletDerivedTargetBodyId =
    filletOwnersValidated && mode === 'new' && filletUntrustedOwner === undefined
      && !filletMixedOwners && filletDistinctOwners.length === 1
      ? filletDistinctOwners[0]
      : undefined;
  const filletTargetError = !filletOwnersValidated
    ? undefined
    : filletUntrustedOwner !== undefined
      ? t('partStudio.featureDialog.filletOwnerInvalid', { bodyKey: filletUntrustedOwner })
      : filletMixedOwners
        ? t('partStudio.featureDialog.filletMixedBodies')
        : undefined;
  const filletDerivedBody = filletDerivedTargetBodyId === undefined
    ? undefined
    : activeBodies.find((body) => body.bodyKey === filletDerivedTargetBodyId);
  // N>1 时 fillet 必须发自动推导的 target；N≤1 保持 legacy（不发 target）。
  const filletAutomaticTargetId =
    mode === 'new' && edgePickChannel && bodies !== undefined && activeBodies.length > 1
      && filletTargetError === undefined
      ? filletDerivedTargetBodyId
      : undefined;
  // shell：owner 通道未接线 → 一律禁提交（gated；不落默认 target）。chamfer 已接边拾取。
  const unownedTargetChannel =
    mode === 'new' &&
    applyOp !== undefined &&
    effectiveFeatureType === 'shell';
  // 手动 target 下拉只保留给「无拾取耦合」的 insert 通道；fillet/chamfer/shell 排除。
  // B6 M-A4.2a：booleanBodies 的 target 走通道内自管选择并进 params.targets
  //（不是 op.targetBodyId）——排除通用下拉，避免双选择器/错载荷面。
  const manualTargetChannel =
    insertTargetChannel &&
    effectiveFeatureType !== 'fillet' &&
    effectiveFeatureType !== 'chamfer' &&
    effectiveFeatureType !== 'shell' &&
    effectiveFeatureType !== 'booleanBodies';
  // newBody 时无需 target（无 target 的 newBody 后端允许——锚定全局链尾）。
  const targetSelectorVisible =
    manualTargetChannel && bodies !== undefined && activeBodies.length > 1 && !effectiveNewBody;
  const effectiveTargetBodyKey = activeBodies.some((body) => body.bodyKey === targetBodyKey)
    ? targetBodyKey
    : (activeBodies[0]?.bodyKey ?? '');
  // v1.19 mergeScope（Onshape「合并范围 Part 1」）：ADD 时显式携带合并目标。
  // 单 body 自动 Part 1；N>1 取显式目标选择；new/remove 无合并目标。
  const mergeScopeBodies = nativeOperation === 'add' && effectiveTargetBodyKey !== ''
    ? [v2BodyRef(effectiveTargetBodyKey)]
    : undefined;
  // 2026-11-15 live（extrude 合并范围）：单 body 可直接解析；多 body 必须显式
  // 目标（targetBodyKey——目标下拉的默认首项不算显式选择）。解析不到 → 字段留空
  // + 诚实提示，不提交伪作用域（revolution 沿用上面的 legacy 值，不在本切片）。
  const explicitTargetBody = activeBodies.some((body) => body.bodyKey === targetBodyKey)
    ? activeBodies.find((body) => body.bodyKey === targetBodyKey)
    : undefined;
  const mergeScopeBody = activeBodies.length === 1 ? activeBodies[0] : explicitTargetBody;
  const extrudeMergeScopeBodies = nativeOperation === 'add' && !mergeAll && mergeScopeBody !== undefined
    ? [v2BodyRef(mergeScopeBody.bodyKey)]
    : undefined;
  // R2-WEB-WRITE：stored mergeScope 含 v2 BodyRef 时，编辑后的 mergeScope 必须
  // 每个 ref 仍携带 bodyId（或「全部合并」显式删除旧键）；body 读面缺 v2 身份
  // → 稳定诊断禁写，绝不把 v2 作用域静默降级为 legacy。
  const mergeScopeV2Source = paramsV2.mergeScope !== undefined && paramsV2.mergeScope.v2 > 0;
  const outputMergeScopeForSafety = featureType === 'extrude'
    ? (mergeAll ? undefined : extrudeMergeScopeBodies)
    : mergeScopeBodies;
  const mergeScopeV2Safe = !mergeScopeV2Source || mergeAll
    || outputMergeScopeForSafety === undefined
    || outputMergeScopeForSafety.every((ref) => ref.bodyId !== undefined);
  // R2-WEB-WRITE-TOPOLOGY：stored/输出边集含 v2 时必须整体 canonical（helper
  // 的稳定诊断为 payloadIssue，优先于 mergeScope 的通用诊断）。OD-IP-3 创建
  // 首写 seed 集（legacy edge + bodyKey，无 canonical）不再视为 payload 错误。
  const edgePayloadIssue = edgeTargetPlan?.ok === false && !edgeSeedReady
    ? edgeTargetPlan.issue
    : undefined;
  const v2PayloadSafe = mergeScopeV2Safe && edgePayloadIssue === undefined;
  const v2Gate = React.useMemo(
    () => evaluateRpcV2EditGate({
      mode: currentRpcV2WriteMode(),
      editMode: mode === 'edit',
      paramsVersion,
      paramsDigest,
      paramsIdentityError,
      featureInstanceId,
      refVersion,
      paramsV2,
      payloadSafe: v2PayloadSafe,
      payloadIssue: edgePayloadIssue ?? payloadUnsafeIssue('params.mergeScope'),
    }),
    [mode, paramsVersion, paramsDigest, paramsIdentityError, featureInstanceId, refVersion, paramsV2, v2PayloadSafe, edgePayloadIssue],
  );
  const v2EditBlocked = v2Gate.kind === 'blocked';
  const v2EditIssue = v2Gate.kind === 'blocked' ? v2Gate.issue : undefined;
  // 读面刷新中：N 未知 → insert 提交挂起（不得发无 target 的 regular insert）。
  const bodiesPending = insertTargetChannel && bodiesLoading === true;
  // I1：读面不可用（初次失败且未在刷新）→ target 无从确定，insert 提交禁用 + 可见提示。
  // Minor 2：勾选 newBody 时无需 target（后端允许无 target 的新体）——豁免本门。
  // B6 M-A4.2a：booleanBodies 自带通道级读面门（booleanBodiesUnavailable，含
  // 无连接/无 bodiesError 的不可用态）——通用门让位，避免同一禁提交因双报。
  const newBodyReadExempt = extrudeChannel && effectiveNewBody;
  const bodiesReadFailed =
    insertTargetChannel && effectiveFeatureType !== 'booleanBodies'
    && bodies === undefined && bodiesLoading !== true
    && bodiesError !== undefined && !newBodyReadExempt;
  const sketchOptions = sketches ?? EMPTY_SKETCHES;
  // 编辑模式：优先回显落库 sketchId（不存在时下方效应才回落最近草图）。
  const [selectedSketchId, setSelectedSketchId] = React.useState(() =>
    mode === 'edit' && typeof editParams?.sketchId === 'string' ? editParams.sketchId : '',
  );
  // Onshape：Extrude/Revolve 打开即选中最近草图（无需先选草图下拉）；面域
  // 通过画布点击增删，默认取最大面域。切草图/打开时自动落最后一张草图。
  React.useEffect(() => {
    if (!sketchChannel || sketchOptions.length === 0) {
      if (selectedSketchId !== '') setSelectedSketchId('');
      return;
    }
    if (!sketchOptions.some((option) => option.id === selectedSketchId))
      setSelectedSketchId(sketchOptions[sketchOptions.length - 1]!.id);
  }, [sketchChannel, sketchOptions, selectedSketchId]);
  // M6-c T3 / v1.30：extrude 与 revolve 共用多面域选中集——SketchDto.regions
  // 面积降序下标，升序存储（载荷集语义确定性；后端重复下标按集去重幂等）。
  // 缺省 [0]=最大面域（v1.6 regionIndex 缺省 0 的语义锚同源），随面域读取落定回填。
  // revolve v1.30 起不再消费单选 regionIndex（契约保留一版兼容旧库编辑回显）。
  const [selectedRegions, setSelectedRegions] = React.useState<number[]>([]);
  // 面域读面（getSketch.regions——面积降序数组；undefined=未选/读取中）。
  const [regions, setRegions] = React.useState<SketchRegionDto[] | undefined>(undefined);
  const [regionsLoading, setRegionsLoading] = React.useState(false);
  const [regionsError, setRegionsError] = React.useState<string | undefined>(undefined);
  // R2-WEB：getSketch 的只读 v2 投影（revision/designHash/regionId）；非法即拒收。
  const [sketchV2, setSketchV2] = React.useState<SketchIdentityView | undefined>(undefined);
  // C3-W15（build-time 默认 off）：enforce 下 v2 草图的严格 output 视图
  // （区域列表/边界只来自 `getSketchV2Output`；不可用即 fail-closed，不回退）。
  const [sketchV2Output, setSketchV2Output] = React.useState<SketchV2OutputView | undefined>(undefined);
  const [v2OutputIssue, setV2OutputIssue] = React.useState<SketchV2OutputUiIssue | undefined>(undefined);
  // v2 output 在场 = 当前草图按 enforce 严格消费（v1 行/off 构建恒 undefined）。
  const v2OutputActive = sketchV2Output !== undefined;
  // v1.90 C3 revolve：v2 轴候选（canonical entityId 身份；空=无可用轴）。
  const v2AxisLines = React.useMemo<readonly SketchV2AxisLineView[]>(
    () => sketchV2Output?.axisLines ?? [],
    [sketchV2Output],
  );
  // v1.90 C3：v2 面域选择绑定 design/output pins。重读头（revision/designHash/
  // outputRevision）变化 → 清空旧选择并提示，不提交 stale RegionRef。
  const v2SelectionPinsRef = React.useRef<SketchV2SelectionPins | undefined>(undefined);
  const [v2PinsChanged, setV2PinsChanged] = React.useState<
    { readonly previous: SketchV2SelectionPins; readonly next: SketchV2SelectionPins } | undefined
  >(undefined);
  // M6-b T4（revolve 通道）：getSketch.entities 原样留存（与 regions 同一
  // 响应落定，无独立读取窗）；undefined=未选草图/读取中。
  const [sketchEntities, setSketchEntities] = React.useState<SketchEntityDto[] | undefined>(undefined);
  // 2026-11-02 实时预览：草图平面（同一 getSketch 响应；局部 (u,v) → 世界）。
  const [sketchPlane, setSketchPlane] = React.useState<SketchPlaneDto | undefined>(undefined);
  // M6-b T4（revolve 通道）：旋转轴选择——fullRevolve 缺省 true（满周）；
  // 角度 UI 度制（用户面单位裁决），载荷前转弧度（见 handleConfirm 注记）。
  const [selectedAxisId, setSelectedAxisId] = React.useState<number | undefined>(() => {
    const axis = editParams?.axis as { sketchEntityId?: unknown } | undefined;
    return typeof axis?.sketchEntityId === 'number' ? axis.sketchEntityId : undefined;
  });
  // v1.90 C3 v2 revolve：稳定轴实体（canonical `lbid_` entityId，来自 output
  // line 候选）。默认无、必须显式选择——不把 v1 数字 id 或几何下标铸造成轴。
  const [selectedV2AxisEntityId, setSelectedV2AxisEntityId] = React.useState<string | undefined>(undefined);
  const [angleDegrees, setAngleDegrees] = React.useState(() =>
    typeof editParams?.angle === 'number'
      ? String(Number(((editParams.angle * 180) / Math.PI).toFixed(6)))
      : '360',
  );
  // 面域读取代际：换草图/换连接时 +1，慢响应过期即丢弃（useSketchSystem
  // activeEpochRef 同款纪律——stale-clobber 防旧草图面域覆写新选择）。
  const regionsEpochRef = React.useRef(0);
  // B2 loft 通道（v1.69 多截面）：≥2 截面草图有序选择（数组序=截面顺序）；
  // 全部选满且互不相同才可提交——同草图重复是退化放样，服务端 zod 同口径拒收。
  const [loftSketchIds, setLoftSketchIds] = React.useState<string[]>(['', '']);
  // 2026-11-15 live：`终止形态` 是可折叠组（仅展示；内部下拉无产品通道）。
  const [loftTerminationExpanded, setLoftTerminationExpanded] = React.useState(true);
  // P1（review）：预览 effect 的依赖含这三个回调；必须是稳定身份，否则每次
  // 渲染（含 previewOp 回包后的 setState）都会重新武装 150ms 预览请求 → 反馈环。
  const setLoftSection = React.useCallback((index: number, value: string): void => {
    setLoftSketchIds((ids) => ids.map((id, i) => (i === index ? value : id)));
  }, []);
  const addLoftSection = React.useCallback((): void => {
    setLoftSketchIds((ids) => [...ids, '']);
  }, []);
  const removeLoftSection = React.useCallback((index: number): void => {
    setLoftSketchIds((ids) => (ids.length <= 2 ? ids : ids.filter((_, i) => i !== index)));
  }, []);
  const loftSectionIds = React.useMemo(() => loftSketchIds.filter((id) => id !== ''), [loftSketchIds]);
  // B3 sweep 通道：轮廓草图 + 路径草图（两键均选且互不相同才可提交——同草图是退化
  // 扫掠/同平面路径，服务端 zod 同口径拒收）。
  const [sweepProfileSketchId, setSweepProfileSketchId] = React.useState('');
  const [sweepPathSketchId, setSweepPathSketchId] = React.useState('');
  // v1.90 C3 loft/sweep：编辑模式合法 stored refs 只读回显（enforce 才探测；
  // off 构建零新 RPC、零 UI，行为逐字不变）。loft 的 v2 载荷没有 legacy
  // sketchIds，只能经草图列表探测 canonical sketchId；sweep 的两张草图元素 id
  // 始终在落库 params 上。
  const storedV2LoftRefsPresent = mode === 'edit' && featureType === 'loft'
    && editParams?.sectionRefs !== undefined;
  const storedV2SweepRefsPresent = mode === 'edit' && featureType === 'sweep'
    && (editParams?.profileRegionRefs !== undefined || editParams?.pathRefV2 !== undefined);
  const v2AuxEchoActive = v2OutputUiMode.mode === 'enforce'
    && (storedV2LoftRefsPresent || storedV2SweepRefsPresent);
  // 新通道（loft/sweep create）与编辑回显共用同一严格 design→output 探测面。
  const v2AuxActive = v2OutputUiMode.mode === 'enforce'
    && (loftChannel || sweepChannel || v2AuxEchoActive);
  const v2AuxSketchIds = React.useMemo<string[]>(() => {
    if (!v2AuxActive) return [];
    if (loftChannel) return loftSketchIds.filter((id) => id !== '');
    if (sweepChannel) {
      return [...new Set([sweepProfileSketchId, sweepPathSketchId].filter((id) => id !== ''))];
    }
    if (v2AuxEchoActive) {
      if (featureType === 'sweep') {
        const ids = [editParams?.profileSketchId, editParams?.pathSketchId]
          .filter((id): id is string => typeof id === 'string' && id !== '');
        return [...new Set(ids)];
      }
      return sketchOptions.map((option) => option.id);
    }
    return [];
  }, [
    v2AuxActive, loftChannel, loftSketchIds, sweepChannel,
    sweepProfileSketchId, sweepPathSketchId, v2AuxEchoActive, featureType, editParams, sketchOptions,
  ]);
  const v2AuxKey = v2AuxSketchIds.join('|');
  // 探针结果缓存（map 缺键 = pending）；stale pin 变化逐草图清空选择。
  const [v2AuxProbes, setV2AuxProbes] = React.useState<ReadonlyMap<string, SketchV2AuxProbe>>(
    () => new Map(),
  );
  const [v2AuxLoading, setV2AuxLoading] = React.useState(false);
  const [v2AuxFatalIssue, setV2AuxFatalIssue] = React.useState<SketchV2OutputUiIssue | undefined>(undefined);
  const [v2AuxPinsChanged, setV2AuxPinsChanged] = React.useState<readonly {
    readonly sketchId: string;
    readonly previous: SketchV2SelectionPins;
    readonly next: SketchV2SelectionPins;
  }[]>([]);
  // loft：按草图元素 id 保存该截面行选中的 output 区域下标（行序由 loftSketchIds
  // 决定，行内按 output 序展开）；sweep：恰 1 个轮廓区域 + 恰 1 条路径 line。
  const [loftSectionRegions, setLoftSectionRegions] = React.useState<Record<string, readonly number[]>>({});
  const [sweepProfileRegionIndex, setSweepProfileRegionIndex] = React.useState<number | undefined>(undefined);
  const [sweepPathEntityId, setSweepPathEntityId] = React.useState<string | undefined>(undefined);
  const v2AuxEpochRef = React.useRef(0);
  const v2AuxPinsRef = React.useRef<ReadonlyMap<string, SketchV2SelectionPins>>(new Map());
  // v1.90 C3（v2 截面）：同一草图行的 output 区域多选（行内按 output 序展开为
  // 连续截面）；空选=该截面未就绪（提交门拦下），不自动默认最大面域。
  const toggleLoftSectionRegion = React.useCallback((sketchId: string, regionIndex: number): void => {
    setLoftSectionRegions((current) => {
      const selected = current[sketchId] ?? [];
      const next = selected.includes(regionIndex)
        ? selected.filter((index) => index !== regionIndex)
        : [...selected, regionIndex].sort((left, right) => left - right);
      const copy: Record<string, readonly number[]> = { ...current };
      if (next.length === 0) delete copy[sketchId];
      else copy[sketchId] = next;
      return copy;
    });
  }, []);
  // B4 mirror 通道：镜像平面 = 世界系三平面（缺省 XZ）或**选中的面**（v1.41 faceRef）。
  // 面来自路由时快照（对话框打开会 pause 选择工具/清空选择）；恰一个面时直接作为
  // 「镜像平面 = 选中的面」；多选面不猜（提示 + FACE 选项不可选），无面快照仍用
  // 世界平面下拉。edit 落库 faceRef 只读回显。
  const initialMirrorFaces = React.useMemo(() => (initialFaces ?? []).flatMap((entry) => {
    if (entry.kind !== 'face' || entry.topologyId === undefined) return [];
    return [{ topologyId: entry.topologyId, ownerBodyKey: entry.ownerBodyKey }];
  }), [initialFaces]);
  const storedMirrorFaceRef = React.useMemo<LubanTopologyId | undefined>(() => {
    if (mode !== 'edit') return undefined;
    const raw = (editParams as { faceRef?: unknown } | undefined)?.faceRef;
    if (typeof raw !== 'object' || raw === null) return undefined;
    const face = raw as { nodeId?: unknown; entityId?: unknown };
    return typeof face.nodeId === 'number' && typeof face.entityId === 'number'
      ? { nodeId: face.nodeId, entityId: face.entityId }
      : undefined;
  }, [mode, editParams]);
  // R2-WEB-WRITE：mirror 编辑以完整新载荷重建；落库 faceRefV2 必须随未变的
  // faceRef 原样保真（当前 UI 无换面通道，edit=只读回显）。
  const storedMirrorFaceRefV2 = React.useMemo<MirrorParams['faceRefV2']>(() => {
    if (mode !== 'edit') return undefined;
    return (editParams as { faceRefV2?: MirrorParams['faceRefV2'] } | undefined)?.faceRefV2;
  }, [mode, editParams]);
  const mirrorFaceRef = mode === 'edit'
    ? storedMirrorFaceRef
    : initialMirrorFaces.length === 1 ? initialMirrorFaces[0]!.topologyId : undefined;
  const initialMirrorFaceOwnerKey = initialMirrorFaces.length === 1
    ? initialMirrorFaces[0]!.ownerBodyKey
    : undefined;
  const [mirrorPlaneChoice, setMirrorPlaneChoice] = React.useState<MirrorParams['plane'] | 'FACE'>(() => {
    if (mode === 'edit') {
      if (storedMirrorFaceRef !== undefined) return 'FACE';
      if (editParams?.plane === 'XY' || editParams?.plane === 'YZ' || editParams?.plane === 'XZ')
        return editParams.plane;
      return 'XZ';
    }
    return initialMirrorFaces.length === 1 ? 'FACE' : 'XZ';
  });
  const mirrorFaceReadOnly = mirrorChannel && mode === 'edit' && storedMirrorFaceRef !== undefined;
  const mirrorFaceMissing = mirrorChannel && mirrorPlaneChoice === 'FACE' && mirrorFaceRef === undefined;
  const mirrorFaceMultiple = mirrorChannel && mode === 'new' && initialMirrorFaces.length > 1;
  // v1.48（ADR-0011 切片 2c）：镜像体与上游体的布尔组合（缺省 unite=加入）。
  const [mirrorOperation, setMirrorOperation] = React.useState<NonNullable<MirrorParams['operation']>>(() => {
    const stored = (editParams as { operation?: unknown } | undefined)?.operation;
    return stored === 'subtract' || stored === 'intersect' || stored === 'unite' ? stored : 'unite';
  });
  // 2026-11-08（live 证据 mirror-feature-scope-20261108）：镜像作用域
  // 零件（body，现有 mirror）/ 特征（featureMirror，single source + world plane）。
  // 面镜像作用域产品契约尚无法表达（featureMirror planeLine 需要面平面解析），
  // 不在 UI 造假；特征作用域首版仅世界平面。
  const [mirrorScope, setMirrorScope] = React.useState<'body' | 'feature'>('body');
  const [mirrorSourceFeatureId, setMirrorSourceFeatureId] = React.useState('');
  const mirrorFeatureReady = mirrorScope === 'body'
    || (mirrorSourceFeatureId !== '' && mirrorPlaneChoice !== 'FACE');
  // B5 pattern 通道：kind（ribbon 入口可指定初始值）+ count（含原件，缺省 2——
  // 2026-11-15 live 默认）+ spacing（linear 缺省 10）/ angle（circular 缺省 360°）
  // + axis（linear 缺省 X；circular 锁定 Z，见下方载荷/渲染）。
  const [patternKind, setPatternKind] = React.useState<PatternParams['kind']>(() =>
    mode === 'edit' && (editParams?.kind === 'linear' || editParams?.kind === 'circular')
      ? editParams.kind
      : (initialPatternKind ?? 'linear'),
  );
  // F2（2026-11-16）：新建标题/成功 toast 必须跟随实际提交类型——镜像特征
  // 作用域提交 featureMirror，布尔作用域提交 booleanAdd/booleanSubtract；
  // 否则标题显示「镜像 N/布尔运算 N」而树行是「特征镜像 N/并集 N/差集 N」。
  // 仅显示层派生，不改载荷；提交类型权威仍是 handleConfirm 内的
  // submittedFeatureType。编辑模式保持落库名。
  // ADR-0020 S12：circular body pattern 用显示伪类型 `patternCircular` 解析
  // 标题/序号（环形阵列 N，与树派生名同源）；linear 仍 `pattern`（阵列 N）。
  // 只影响显示，提交类型权威仍是 submittedFeatureType / effectiveFeatureType。
  const submittedForName = mirrorChannel && mirrorScope === 'feature'
    ? 'featureMirror'
    : patternChannel && patternKind === 'circular'
      ? 'patternCircular'
      : effectiveFeatureType;
  const displayFeatureName = mode === 'edit' || !featureNameForType || submittedForName === undefined
    ? featureName
    : featureNameForType(submittedForName);
  // R2-WEB-WRITE-CREATE：创建路径三态门（off=v1 逐字不变；shadow=校验/预览零写；
  // enforce=安全类型携带 paramsVersion:2 + canonical digest，身份由后端分配）。
  // 实际提交类型与 submittedFeatureType 同源（featureMirror 覆盖 / boolean 映射）。
  const createGateFeatureType = mirrorChannel && mirrorScope === 'feature'
    ? 'featureMirror'
    : effectiveFeatureType;
  // R2-WEB-WRITE-TOPOLOGY：创建目标 refs 的 canonical 能力（唯一 helper 产出）。
  // - fillet/chamfer：本次拾取的边集；任一边缺 canonical edgeRefV2 → blocked；
  // - shell：当前 web 面选择读面不产 canonical FaceRefV2 → 诚实 blocked；
  // - extrude/revolve：mergeScope 若进入载荷，每个 BodyRef 必须 v2（bodyKey 非空）；
  // - 其余（无拓扑/体引用）：not-required。
  const createTopologyPlan = React.useMemo<RpcV2CreateTopologyPlan>(() => {
    if (mode !== 'new' || currentRpcV2WriteMode() === 'off') return { kind: 'not-required' };
    if (edgePickChannel) {
      if (edgeTargetPlan?.ok === true || edgeSeedReady) return { kind: 'ready' };
      return {
        kind: 'blocked',
        issue: edgeTargetPlan?.ok === false
          ? (edgeSeedPlan?.ok === false ? edgeSeedPlan.issue : edgeTargetPlan.issue)
          : topologyTargetsUnavailableIssue(featureType ?? 'fillet'),
      };
    }
    if (createGateFeatureType === 'shell')
      return { kind: 'blocked', issue: topologyTargetsUnavailableIssue('shell') };
    if (createGateFeatureType === 'extrude' || createGateFeatureType === 'revolve') {
      if (outputMergeScopeForSafety === undefined) return { kind: 'not-required' };
      const result = canonicalBodyTargetRefs(outputMergeScopeForSafety, 'params.mergeScope');
      return result.ok ? { kind: 'ready' } : { kind: 'blocked', issue: result.issue };
    }
    return { kind: 'not-required' };
  }, [mode, edgePickChannel, edgeTargetPlan, edgeSeedPlan, edgeSeedReady, createGateFeatureType, featureType, outputMergeScopeForSafety]);
  const createGate = React.useMemo(
    () => (mode === 'new'
      ? evaluateRpcV2CreateGate({
        mode: currentRpcV2WriteMode(),
        featureType: createGateFeatureType,
        topology: createTopologyPlan,
      })
      : undefined),
    [mode, createGateFeatureType, createTopologyPlan],
  );
  const createBlocked = createGate?.kind === 'blocked';
  const createIssue = createGate?.kind === 'blocked' ? createGate.issue : undefined;
  const createShadow = createGate?.kind === 'v2-shadow';
  // v1.49（ADR-0007 切片 6）：居中线性阵列——落库 count 是总实例数 2N−1，
  // 编辑回显换算回每侧 N（脏/偶数原样显示，交给提交校验诚实拒收）。
  const patternStoredCentered = editParams?.centered === true;
  const [patternCentered, setPatternCentered] = React.useState(() => patternStoredCentered);
  const [patternCount, setPatternCount] = React.useState(() => {
    const storedCount = editParams?.count;
    if (
      patternStoredCentered
      && typeof storedCount === 'number'
      && Number.isInteger(storedCount)
      && storedCount > 0
      && storedCount % 2 === 1
    )
      return String((storedCount + 1) / 2);
    return storedNumberString(storedCount) ?? '2';
  });
  const [patternSpacing, setPatternSpacing] = React.useState(() => storedNumberString(editParams?.spacing) ?? '10');
  // ADR-0020 S6（shared 1.76）：线性阵列第一方向间距表达式——spacing 保持必填
  // 物化快照（编辑回显/变量表未就绪放行都用它）；circular 不适用。
  const storedPatternSpacingExpression = React.useMemo(
    () => readStoredExpression(editParams, 'spacingExpression'),
    [editParams],
  );
  const patternSpacingField = useExpressionField(storedPatternSpacingExpression);
  const storedMaterializedPatternSpacing = React.useMemo<number | undefined>(() => {
    const raw = editParams?.spacing;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  const [patternAngle, setPatternAngle] = React.useState(() => storedNumberString(editParams?.angle) ?? '360');
  // ADR-0020 S12（shared 1.80）：circular 总角度表达式——angle 保持必填物化
  // 快照（度制；kind angleDeg 直接物化，不做弧度换算）；仅 circular 适用。
  const storedPatternAngleExpression = React.useMemo(
    // 仅 pattern 通道读取：revolve 也有同名 `angleExpression` 键（度→弧度），
    // 非 pattern 载入时不得把 revolve 的表达式误读为阵列角度。
    () => readStoredExpression(patternChannel ? editParams : undefined, 'angleExpression'),
    [editParams, patternChannel],
  );
  const patternAngleField = useExpressionField(storedPatternAngleExpression);
  const storedMaterializedPatternAngle = React.useMemo<number | undefined>(() => {
    const raw = editParams?.angle;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  const [patternAxis, setPatternAxis] = React.useState<PatternParams['axis']>(() =>
    editParams?.axis === 'X' || editParams?.axis === 'Y' || editParams?.axis === 'Z' ? editParams.axis : 'X',
  );
  // v1.63（ADR-0007 切片 14）：第一方向反向（仅 linear）。
  const [patternOppositeDirection, setPatternOppositeDirection] =
    React.useState(() => editParams?.oppositeDirection === true);
  // v1.62（ADR-0007 切片 13）：body 线性阵列第二方向。落库 centered 时 count 为
  // 总实例数，回显换算每侧 N（同第一方向）。
  const patternStoredSecond = React.useMemo(() => {
    const raw = (editParams as { secondDirection?: unknown } | undefined)?.secondDirection;
    if (typeof raw !== 'object' || raw === null) return undefined;
    const r = raw as Record<string, unknown>;
    if (typeof r.count !== 'number' || !Number.isFinite(r.count)) return undefined;
    const axis = r.axis === 'X' || r.axis === 'Y' || r.axis === 'Z' ? r.axis : undefined;
    if (axis === undefined) return undefined;
    return {
      count: r.count,
      spacing: typeof r.spacing === 'number' && Number.isFinite(r.spacing) ? r.spacing : undefined,
      axis,
      centered: r.centered === true,
      // ADR-0020 S9（shared 1.79）：嵌套第二方向间距表达式——与第一方向顶层
      // `spacingExpression` **同名但不同层**，状态/载荷分层保存，互不覆盖。
      spacingExpression: readStoredExpression(r, 'spacingExpression'),
    };
  }, [editParams]);
  const storedPatternSecondSpacingExpression = patternStoredSecond?.spacingExpression;
  const patternSecondSpacingField = useExpressionField(storedPatternSecondSpacingExpression);
  const storedMaterializedPatternSecondSpacing = React.useMemo<number | undefined>(() => {
    const raw = patternStoredSecond?.spacing;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [patternStoredSecond]);
  const [patternSecondEnabled, setPatternSecondEnabled] = React.useState(patternStoredSecond !== undefined);
  const [patternSecondCentered, setPatternSecondCentered] = React.useState(patternStoredSecond?.centered === true);
  const [patternSecondCount, setPatternSecondCount] = React.useState(() => {
    if (patternStoredSecond === undefined) return '2';
    return String(patternStoredSecond.centered
      ? Math.round((patternStoredSecond.count + 1) / 2)
      : patternStoredSecond.count);
  });
  const [patternSecondSpacing, setPatternSecondSpacing] = React.useState(
    () => storedNumberString(patternStoredSecond?.spacing) ?? '10');
  const [patternSecondAxis, setPatternSecondAxis] = React.useState<PatternParams['axis']>(
    () => (patternStoredSecond?.axis
      ?? (editParams?.axis === 'Y' || editParams?.axis === 'Z' ? 'X' : 'Y')) as PatternParams['axis']);
  // B6 M-A4.2a booleanBodies 通道：target 键 + tools 键集 + operation + keepTools。
  // target 缺省 ''（生效值回落首个 active authored body）；tools 以键集维护
  //（点选切换天然去重——载荷再按 activeBodies 序归一，无重复项）。
  const [booleanTargetKey, setBooleanTargetKey] = React.useState('');
  const [booleanToolKeys, setBooleanToolKeys] = React.useState<string[]>([]);
  const [booleanOperation, setBooleanOperation] =
    React.useState<BooleanBodiesParams['operation']>('unite');
  const [booleanKeepTools, setBooleanKeepTools] = React.useState(false);
  // 生效目标：选中键仍在读面则用它，否则回落首个 active authored body。
  const booleanEffectiveTargetKey = activeBodies.some((body) => body.bodyKey === booleanTargetKey)
    ? booleanTargetKey
    : (activeBodies[0]?.bodyKey ?? '');
  // 生效工具：只保留仍在读面中的键，按 activeBodies 序归一（载荷确定/无重复）。
  const booleanEffectiveToolKeys = React.useMemo(
    () => activeBodies
      .filter((body) => booleanToolKeys.includes(body.bodyKey))
      .map((body) => body.bodyKey),
    [activeBodies, booleanToolKeys],
  );
  // 门禁（对齐 M4.1 planBooleanInsert 的 op 边界语义，UI 先挡 + 后端同口径拒收）：
  // <2 active authored body / 读面刷新中 / 读面不可用 / tools 空 / target 在 tools。
  const booleanBodiesNeedsTwo =
    booleanBodiesChannel && bodies !== undefined && bodiesLoading !== true && activeBodies.length < 2;
  const booleanBodiesUnavailable =
    booleanBodiesChannel && bodies === undefined && bodiesLoading !== true;
  const booleanBodiesToolsMissing =
    booleanBodiesChannel && booleanEffectiveToolKeys.length === 0;
  const booleanBodiesTargetInTools =
    booleanBodiesChannel && booleanEffectiveTargetKey !== ''
    && booleanEffectiveToolKeys.includes(booleanEffectiveTargetKey);
  const booleanBodiesReady =
    !booleanBodiesChannel
    || (bodies !== undefined
      && bodiesLoading !== true
      && activeBodies.length >= 2
      && booleanEffectiveTargetKey !== ''
      && booleanEffectiveToolKeys.length >= 1
      && !booleanBodiesTargetInTools);
  const handleBooleanTargetChange = React.useCallback((bodyKey: string) => {
    setBooleanTargetKey(bodyKey);
  }, []);
  // 点选切换（目标行常态禁用——冲突态保持可点以便解选，见渲染注记）。
  const handleToggleBooleanTool = React.useCallback((bodyKey: string) => {
    setBooleanToolKeys((prev) =>
      prev.includes(bodyKey) ? prev.filter((key) => key !== bodyKey) : [...prev, bodyKey],
    );
  }, []);

  // ── fillet 通道（M6-b T6）：半径/切向延伸/边 chips + 对话框驱动拾取会话 ──
  // 2026-11-05（Slice 1b）：chamfer 增加双距离/距离-角度模式；半径状态在
  // chamfer 编辑态回显 values1，而不是 fillet 的 radius。
  type ChamferVariant = 'equal' | 'twoDistances' | 'distanceAngle';
  // ADR-0020 S7（shared 1.77）：倒角 values1/values2 表达式。编辑态回显推断
  // 先读落库原文——两个相等原文→等距离；两个不同原文→两个距离；单侧表达式
  // 不推断等距离（等距离由 Web 双键同原文落库）；mode 3/4 恒距离-角度。
  const storedChamferValues1Expression = React.useMemo(
    () => (featureType === 'chamfer'
      ? readStoredExpression(editParams, 'values1Expression')
      : undefined),
    [featureType, editParams],
  );
  const storedChamferValues2Expression = React.useMemo(
    () => (featureType === 'chamfer'
      ? readStoredExpression(editParams, 'values2Expression')
      : undefined),
    [featureType, editParams],
  );
  // W42 S11（S7 复核残）：存量倒角 mode 0（Ranges）/1（Length）/4（AngleDistance）
  // 及未知 mode 与本产品 UI（只创建 mode 2/3）语义不同——旧回显把 mode 4 的
  // values1=角度 / values2=距离重读成 mode 3（距离/角度互换），可能提交错误
  // mode 3。本产品不提供这些模式的编辑通道：诚实只读守卫（横幅 + 字段/确认
  // 禁用 + 取消可用），绝不重映射后提交；新建流程（恒 mode 2/3）不受影响。
  const storedChamferMode = React.useMemo<number | undefined>(() => {
    if (featureType !== 'chamfer' || editParams === undefined) return undefined;
    const raw = editParams.mode;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
  }, [featureType, editParams]);
  const chamferModeUnsupported = featureType === 'chamfer' && editParams !== undefined
    && storedChamferMode !== 2 && storedChamferMode !== 3;
  /** 只读展示用模式名：0/1/4 有产品名称；未知 mode 显示原始数字/文本；缺失 → —。 */
  const chamferModeLabel = React.useMemo(() => {
    if (!chamferModeUnsupported) return undefined;
    switch (storedChamferMode) {
      case 0: return t('partStudio.featureDialog.chamferModeRanges');
      case 1: return t('partStudio.featureDialog.chamferModeLength');
      case 4: return t('partStudio.featureDialog.chamferModeAngleDistance');
      default: {
        const raw = editParams?.mode;
        return typeof raw === 'number' || typeof raw === 'string' ? String(raw) : '—';
      }
    }
  }, [chamferModeUnsupported, storedChamferMode, editParams, t]);
  const [chamferVariant, setChamferVariant] = React.useState<ChamferVariant>(() => {
    if (featureType !== 'chamfer' || editParams === undefined) return 'equal';
    // S11：不支持的存量模式不参与语义推断——仅按落库值的形状选一个只读容器
    // （两值在场 → 两个字段；否则单字段），值按原文展示、不做距离/角度换算。
    if (chamferModeUnsupported) {
      return typeof editParams.values2 === 'number' || Array.isArray(editParams.values2)
        ? 'twoDistances'
        : 'equal';
    }
    if (storedChamferMode === 3) return 'distanceAngle';
    if (storedChamferMode === 2) {
      if (storedChamferValues1Expression !== undefined
        && storedChamferValues2Expression !== undefined) {
        return storedChamferValues1Expression === storedChamferValues2Expression
          ? 'equal'
          : 'twoDistances';
      }
      if (storedChamferValues1Expression !== undefined
        || storedChamferValues2Expression !== undefined) return 'twoDistances';
      if (typeof editParams.values1 === 'number'
        && typeof editParams.values2 === 'number'
        && editParams.values2 !== editParams.values1) return 'twoDistances';
    }
    return 'equal';
  });
  const [radius, setRadius] = React.useState(() => {
    if (featureType === 'chamfer' && editParams !== undefined) {
      // S11：不支持模式的字段只读展示落库原文（数组/标量安全，不伪造 5）。
      return chamferModeUnsupported
        ? storedChamferValueText(editParams.values1)
        : (storedNumberString(editParams.values1) ?? '5');
    }
    return storedNumberString(editParams?.radius) ?? '5';
  });
  // ADR-0020 S4c：圆角半径表达式（仅 fillet；length > 0；chamfer 不接）。
  const storedRadiusExpression = React.useMemo(
    () => readStoredExpression(editParams, 'radiusExpression'),
    [editParams],
  );
  const radiusField = useExpressionField(storedRadiusExpression);
  const storedMaterializedRadius = React.useMemo<number | undefined>(() => {
    const raw = editParams?.radius;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  // ADR-0020 S7：倒角值 1/2 表达式宿主控制器（与 fillet 半径同构，复用
  // ExpressionNumberField 单一状态机；求值/补全/内联创建/本地化错误同源）。
  const chamferValue1Field = useExpressionField(storedChamferValues1Expression);
  const chamferValue2Field = useExpressionField(storedChamferValues2Expression);
  const storedMaterializedChamferValue1 = React.useMemo<number | undefined>(() => {
    const raw = editParams?.values1;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  const storedMaterializedChamferValue2 = React.useMemo<number | undefined>(() => {
    const raw = editParams?.values2;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  }, [editParams]);
  const [chamferDistance2, setChamferDistance2] = React.useState(() => {
    if (chamferVariant !== 'twoDistances') return '5';
    // S11：不支持模式只读展示落库原文，不回落默认 5（不伪造）。
    if (chamferModeUnsupported) return storedChamferValueText(editParams?.values2);
    return storedNumberString(editParams?.values2) ?? '5';
  });
  const [chamferAngleDeg, setChamferAngleDeg] = React.useState(() => {
    if (chamferVariant !== 'distanceAngle') return '45';
    // S11：不支持模式不得做弧度→度换算（mode 4 的 values2 是距离，不是角度）。
    if (chamferModeUnsupported) return storedChamferValueText(editParams?.values2);
    const stored = editParams?.values2;
    return typeof stored === 'number' && Number.isFinite(stored)
      ? String(Number(((stored * 180) / Math.PI).toFixed(6)))
      : '45';
  });
  // ADR-0020 S7：倒角表达式求值态（预览 / 载荷 / ✓ 门三处同源）。值 1 恒为
  // length（mm）；值 2 随模式：两个距离→length，距离和角度→angleRadFromDeg
  // （UI 书写度、求值返回契约弧度）；等距离只有单字段，载荷双键同原文。
  const chamferValue2ExpressionKind: ExpressionFieldKind =
    chamferVariant === 'distanceAngle' ? 'angleRadFromDeg' : 'length';
  const chamferValue1ExpressionActive = chamferChannel
    && chamferValue1Field.expression !== undefined;
  const chamferValue2ExpressionApplicable = chamferChannel && chamferVariant !== 'equal';
  const chamferValue2ExpressionActive = chamferValue2ExpressionApplicable
    && chamferValue2Field.expression !== undefined;
  const chamferValue1Number = chamferValue1ExpressionActive
    && chamferValue1Field.evaluation?.ok
    ? chamferValue1Field.evaluation.value
    : Number(radius);
  const chamferValue1Valid = !chamferChannel
    || (chamferValue1ExpressionActive
      ? chamferValue1Field.evaluation?.ok === true
      : (radius.trim() !== ''
        && Number.isFinite(chamferValue1Number)
        && chamferValue1Number > 0));
  const chamferAngleDegreesNumber = Number(chamferAngleDeg);
  const chamferValue2Number = chamferVariant === 'distanceAngle'
    ? (chamferValue2ExpressionActive && chamferValue2Field.evaluation?.ok
      ? chamferValue2Field.evaluation.value
      : (chamferAngleDegreesNumber * Math.PI) / 180)
    : (chamferValue2ExpressionActive && chamferValue2Field.evaluation?.ok
      ? chamferValue2Field.evaluation.value
      : Number(chamferDistance2));
  const chamferValue2Valid = !chamferValue2ExpressionApplicable
    || (chamferValue2ExpressionActive
      ? chamferValue2Field.evaluation?.ok === true
      : chamferVariant === 'distanceAngle'
        ? (chamferAngleDeg.trim() !== ''
          && Number.isFinite(chamferAngleDegreesNumber)
          && chamferAngleDegreesNumber > 0
          && chamferAngleDegreesNumber < 180)
        : (chamferDistance2.trim() !== ''
          && Number.isFinite(chamferValue2Number)
          && chamferValue2Number > 0));
  const chamferValue1ExpressionSource = chamferValue1ExpressionActive
    && chamferValue1Field.evaluation?.ok
    ? chamferValue1Field.evaluation.expression
    : undefined;
  const chamferValue2ExpressionSource = chamferValue2ExpressionActive
    && chamferValue2Field.evaluation?.ok
    ? chamferValue2Field.evaluation.expression
    : undefined;
  // 切换倒角类型：第二字段在新模式不适用（等距离）或量纲改变（距离↔角度）
  // 时清除其表达式并把草稿归位为可解析数值——非适用表达式不跨模式携带；
  // 值 1 在三个模式语义一致（距离），保留用户表达式不静默覆盖。
  const handleChamferVariantChange = React.useCallback((next: ChamferVariant): void => {
    if (next === chamferVariant) return;
    const previousKind: ExpressionFieldKind =
      chamferVariant === 'distanceAngle' ? 'angleRadFromDeg' : 'length';
    const nextKind: ExpressionFieldKind =
      next === 'distanceAngle' ? 'angleRadFromDeg' : 'length';
    if (next === 'equal' || previousKind !== nextKind) {
      chamferValue2Field.setExpression(undefined);
      setChamferDistance2((prev) => numericTextOr(prev, '5'));
      setChamferAngleDeg((prev) => numericTextOr(prev, '45'));
    }
    setChamferVariant(next);
  }, [chamferVariant, chamferValue2Field]);
  const [propagateSmooth, setPropagateSmooth] = React.useState(() => editParams?.propagateSmooth !== false);
  // 拾取态：picking 供渲染（按钮切换/✓禁用），ref 镜像供 Escape 分叉（监听
  // 终身一次挂载，不吃闭包旧态——与 onCancelRef 同纪律）；工具实例经 ref 持有
  //（stop/卸载守卫时 exitTool，实例类型来自动态 import，不静态引入工具模块）。
  const [picking, setPicking] = React.useState(false);
  const pickingRef = React.useRef(false);
  type PickToolHandle = {
    exitTool(): Promise<void>;
    suspendPicking(): void;
    resumePicking(): void;
  };
  const pickToolRef = React.useRef<PickToolHandle | null>(null);

  /** 拾取挂起（右键/结束拾取钮）：工具驻留，已选边高亮保留到对话框关闭。 */
  const handlePickingSuspended = React.useCallback(() => {
    pickingRef.current = false;
    setPicking(false);
  }, []);

  /** 恢复拾取（再次点「添加边」）。 */
  const handlePickingResumed = React.useCallback(() => {
    pickingRef.current = true;
    setPicking(true);
  }, []);

  /** 工具真正销毁（宿主 stop 等）：清空句柄并回非拾取态。 */
  const handlePickingEnded = React.useCallback(() => {
    pickingRef.current = false;
    pickToolRef.current = null;
    setPicking(false);
  }, []);

  /** 结束拾取：只挂起，不销毁——Onshape 在参数对话框打开期间保持已选边高亮。 */
  const stopPick = React.useCallback(() => {
    if (!pickingRef.current) return;
    pickingRef.current = false;
    setPicking(false);
    pickToolRef.current?.suspendPicking();
  }, []);

  /** 添加边（M6-b T6）：动态 import 启动 FilletEdgePickTool（工具模块静态依赖
   * editor 基座链，动态拆包见文件头注 fillet 通道裁决）；回调直改 chips。
   * 已存在挂起工具时优先 resume，保留既有高亮与元素几何缓存。 */
  const startPick = React.useCallback(() => {
    if (pickingRef.current || !connectionKey || chamferModeUnsupported) return;
    const existing = pickToolRef.current;
    if (existing) {
      existing.resumePicking();
      pickingRef.current = true;
      setPicking(true);
      return;
    }
    pickingRef.current = true;
    setPicking(true);
    void (async () => {
      let tool: PickToolHandle | undefined = undefined;
      try {
        const { startFilletEdgePick } = await import('../tools/modeling/FilletEdgePickTool.js');
        tool = await startFilletEdgePick({
          connectionKey,
          ...(pickTrustedBodyKeys === undefined
            ? {}
            : { isTrustedElement: (elementId: string) => pickTrustedBodyKeys.has(elementId) }),
          onEdgeAdded: (ref, ownerElementId) => {
            // Critical 1：owner=拾取元素 id（=getBodies.bodyKey）；去重键含 owner，
            // 跨体同 refKey 不折叠（否则会丢失混合体错误、造成错体 target）。
            const key = `${ownerElementId}:${filletEdgeRefKey(ref)}`;
            setFilletPicks((prev) =>
              prev.some((pick) => `${pick.ownerElementId}:${filletEdgeRefKey(pick.ref)}` === key)
                ? prev
                : [...prev, { ref, ownerElementId }],
            );
          },
          onEdgeRemoved: (ref, ownerElementId) => {
            const key = `${ownerElementId}:${filletEdgeRefKey(ref)}`;
            setFilletPicks((prev) =>
              prev.filter((pick) => `${pick.ownerElementId}:${filletEdgeRefKey(pick.ref)}` !== key),
            );
          },
          onError: (message) =>
            IModelApp.notifications.outputMessage(
              new NotifyMessageDetails(OutputMessagePriority.Error, message),
            ),
          onPickingSuspended: handlePickingSuspended,
          onPickingResumed: handlePickingResumed,
          onEnded: handlePickingEnded,
        });
      } catch {
        tool = undefined; // 动态加载/安装异常与启动失败同面——回非拾取态不悬挂
      }
      pickToolRef.current = tool ?? null;
      if (!tool) {
        // 启动失败（视口不适配/宿主未就绪）——回非拾取态（诚实不悬挂）。
        pickingRef.current = false;
        setPicking(false);
      } else if (!pickingRef.current) {
        // 启动在途时用户已点结束拾取——工具已装好但应立即挂起（保留高亮）。
        tool.suspendPicking();
      }
    })();
  }, [connectionKey, chamferModeUnsupported, handlePickingSuspended, handlePickingResumed, handlePickingEnded, pickTrustedBodyKeys]);

  // 卸载守卫：对话框关闭/确认成功才真正销毁拾取工具（清除已选边高亮）。
  React.useEffect(() => {
    return () => {
      const tool = pickToolRef.current;
      if (tool) {
        pickingRef.current = false;
        pickToolRef.current = null;
        void tool.exitTool();
      }
    };
  }, []);

  // Escape 分叉回填（见上方 onEscapeRef 注记）：拾取态=只结束拾取回对话框。
  onEscapeRef.current = () => {
    if (pickingRef.current) stopPick();
    else onCancelRef.current?.();
  };


  // 面域读面（对话框直调 getSketch RPC——裁决见文件头注）：读操作不涉写租约；
  // 未选草图/连接缺失时清态（后者以就地提示诚实禁提交，不发起 RPC）。
  //
  // C3-W15（VITE_SKETCH_V2_OUTPUT_UI=enforce）：先经 `getSketchDesign` 严格判定
  // v2；v2 只读 `getSketchV2Output`（shared 严格解析，区域/边界只来自 output），
  // 不可用/非法即 fail-closed——**不回落 legacy getSketch**。v1 行仍只走既有
  // getSketch 路径（默认 off 构建零新 RPC，逐字不变）。
  React.useEffect(() => {
    const epoch = ++regionsEpochRef.current;
    const clearSketchReadState = (): void => {
      setRegions(undefined);
      setSketchEntities(undefined);
      setSketchPlane(undefined);
      setSelectedRegions([]); // M6-c T3：多选集随身份清空（不跨草图残留）
      setSelectedV2AxisEntityId(undefined); // v2 轴随身份清空（绝不跨草图残留）
      setSketchV2(undefined);
      setSketchV2Output(undefined);
      setV2OutputIssue(undefined);
      v2SelectionPinsRef.current = undefined;
      setV2PinsChanged(undefined);
    };
    if (!sketchChannel || selectedSketchId === '') {
      clearSketchReadState();
      setRegionsLoading(false);
      setRegionsError(undefined);
      return;
    }
    if (!connectionKey) {
      clearSketchReadState();
      setRegionsLoading(false);
      setRegionsError(t('partStudio.featureDialog.regionUnreadable'));
      return;
    }
    setRegionsLoading(true);
    setRegionsError(undefined);
    setLegacySketchReadOnly(false);
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const client = LubanFeatureRpcInterface.getClient();
    const failV2Output = (issue: SketchV2OutputUiIssue): void => {
      clearSketchReadState();
      setV2OutputIssue(issue);
      setRegionsError(issue.reason === undefined
        ? t('partStudio.featureDialog.v2OutputUnavailable', {
          code: issue.code,
          path: issue.path,
        })
        : t('partStudio.featureDialog.v2OutputMissingReason', {
          code: issue.code,
          path: issue.path,
          reason: issue.reason,
        }));
      setRegionsLoading(false);
    };
    const applyLegacySketch = (sketch: SketchDto | undefined, enforceV2: boolean): void => {
      // 行代际切回 legacy：v2 选择 pins/提示/轴不得残留。
      v2SelectionPinsRef.current = undefined;
      setV2PinsChanged(undefined);
      setSelectedV2AxisEntityId(undefined);
      // legacy：草图不存在 = 无面域（不是 v2 非法），保持既有空态。
      if (sketch === undefined) {
        setRegions([]);
        setSketchEntities([]);
        setSketchPlane(undefined);
        setSelectedRegions([]);
        setSketchV2(undefined);
        setSketchV2Output(undefined);
        setV2OutputIssue(undefined);
        setRegionsError(undefined);
        setRegionsLoading(false);
        return;
      }
      // R2-WEB：v2 字段在场但非法 → 拒绝整张草图读面（面域/坐标/轴都不消费），
      // 不按面积下标静默回退；稳定错误经既有 regionsError 呈现并禁提交。
      const identity = readSketchIdentity(sketch, `sketch:${selectedSketchId}`);
      // C3-W15：enforce 下 design 判定 legacy 但 getSketch 报 v2 身份（版本/
      // serving 配置不一致）→ fail-closed，绝不按 legacy 坐标伪造面域。
      if (enforceV2 && identity.kind === 'v2') {
        failV2Output({
          code: 'web-sketch-v2-output/design-invalid',
          path: `sketch:${selectedSketchId}`,
          message: 'getSketch reports v2 fields while the v2 design read reported a legacy row',
        });
        return;
      }
      setSketchV2(identity);
      setSketchV2Output(undefined);
      setV2OutputIssue(undefined);
      if (identity.kind === 'invalid') {
        setRegions([]);
        setSketchEntities([]);
        setSketchPlane(undefined);
        setSelectedRegions([]);
        setRegionsError(identity.issue === undefined ? 'rpc-v2/invalid-envelope' : formatRpcV2Issue(identity.issue));
        setRegionsLoading(false);
        return;
      }
      setRegions(sketch?.regions ?? []); // regions 缺省（旧后端不下发）=无面域，禁提交
      setSketchEntities(sketch?.entities ?? []); // M6-b T4：revolve 轴候选源（同响应落定）
      setSketchPlane(sketch?.plane); // 实时预览：平面缺省=XY@z=0 契约语义
      // 新建：单面域自动选中、多面域不预选（Onshape 视口点选）；
      // 编辑：回显落库 regions/regionIndex（缺省回落 [0]）。
      const count = sketch?.regions?.length ?? 0;
      if (mode === 'edit') {
        const stored = (storedRegionsForEdit ?? []).filter((index) => index < count);
        const next = stored.length > 0 ? stored : count > 0 ? [0] : [];
        setSelectedRegions(next);
      } else {
        setSelectedRegions(count === 1 ? [0] : []);
      }
      setRegionsLoading(false);
    };
    const applyLegacyError = (err: unknown): void => {
      clearSketchReadState();
      setRegionsError(err instanceof Error ? err.message : String(err));
      setRegionsLoading(false);
    };
    const fetchLegacy = (enforceV2: boolean): void => {
      if (enforceV2 && v2OnlyProductRoute) {
        setLegacySketchReadOnly(true);
        setRegionsError(
          `web-sketch-v2-output/legacy-sketch-read-only @ sketch:${selectedSketchId}`,
        );
      } else {
        setLegacySketchReadOnly(false);
      }
      client.getSketch(connectionKey, selectedSketchId, ...scopeArgs).then(
        (sketch) => {
          if (regionsEpochRef.current !== epoch) return; // 迟写丢弃（身份已切换）
          applyLegacySketch(sketch, enforceV2);
        },
        (err: unknown) => {
          if (regionsEpochRef.current !== epoch) return;
          applyLegacyError(err);
        },
      );
    };
    const outputUiMode = currentSketchV2OutputUiMode();
    if (outputUiMode.mode !== 'enforce') {
      fetchLegacy(false);
      return;
    }
    void (async () => {
      let rawDesign: unknown;
      try {
        rawDesign = await client.getSketchDesign(connectionKey, selectedSketchId, ...scopeArgs);
      } catch (err) {
        if (regionsEpochRef.current !== epoch) return;
        failV2Output({
          code: 'web-sketch-v2-output/design-read-failed',
          path: `sketchDesign:${selectedSketchId}`,
          message: err instanceof Error ? err.message : String(err),
        });
        return;
      }
      if (regionsEpochRef.current !== epoch) return;
      const design = classifySketchV2DesignRead(rawDesign, `sketchDesign:${selectedSketchId}`);
      if (design.kind === 'legacy') {
        // v1 行：既有 getSketch 路径（enforce 下唯一允许的 legacy 回退面）。
        fetchLegacy(true);
        return;
      }
      if (design.kind === 'invalid' || design.kind === 'unavailable') {
        failV2Output(design.issue);
        return;
      }
      let rawOutput: unknown;
      try {
        rawOutput = await client.getSketchV2Output(connectionKey, selectedSketchId, ...scopeArgs);
      } catch (err) {
        if (regionsEpochRef.current !== epoch) return;
        failV2Output({
          code: 'web-sketch-v2-output/output-read-failed',
          path: `sketchV2Output:${selectedSketchId}`,
          message: err instanceof Error ? err.message : String(err),
        });
        return;
      }
      if (regionsEpochRef.current !== epoch) return;
      const output = parseSketchV2OutputRead(rawOutput, `sketchV2Output:${selectedSketchId}`);
      if (output.kind === 'unavailable') {
        failV2Output(output.issue);
        return;
      }
      if (output.kind === 'invalid') {
        failV2Output(output.issue);
        return;
      }
      const built = buildSketchV2OutputView(design.outcome.design, output.result, `sketchV2Output:${selectedSketchId}`);
      if (built.kind === 'invalid') {
        failV2Output(built.issue);
        return;
      }
      if (regionsEpochRef.current !== epoch) return;
      const view = built.view;
      setSketchV2Output(view);
      setV2OutputIssue(view.issues[0]);
      setSketchV2({
        kind: 'v2',
        paramsVersion: 2,
        sketchRevision: view.sketchRevision,
        designHash: view.designHash,
        regions: view.regions.map((region) => ({
          kind: 'v2' as const,
          regionIndex: region.regionIndex,
          regionId: region.regionId,
          signature: region.signature,
          sketchRevision: view.sketchRevision,
          paramsVersion: 2 as const,
        })),
      });
      setRegions([...view.previewRegions]);
      setSketchEntities([...view.previewEntities]);
      setSketchPlane(view.plane);
      setRegionsError(undefined);
      // v1.90 C3：默认全选 output regions（Onshape 全区域语义）；RegionRefV2
      // 只在提交时按当前 output pins 生成，不用 legacy 数字下标。
      const nextPins = sketchV2SelectionPins(view);
      const previousPins = v2SelectionPinsRef.current;
      const sameSketch = previousPins !== undefined && previousPins.sketchId === nextPins.sketchId;
      const pinsChanged = sameSketch && sketchV2SelectionPinsChanged(previousPins, nextPins);
      v2SelectionPinsRef.current = nextPins;
      if (pinsChanged) {
        // design/output 头已变化：旧选择指向 stale pins → 面域/轴都清空并要求重选。
        setV2PinsChanged({ previous: previousPins!, next: nextPins });
        setSelectedRegions([]);
        setSelectedV2AxisEntityId(undefined);
      } else if (sameSketch) {
        // 同一 sketch 的重读（同 pins）：保持提示直到用户显式重选；选择回填全选。
        // 轴选择保留（有效性由下方 effect 校验；同 pins 下 entityId 仍稳定）。
        setSelectedRegions(view.regions.map((region) => region.regionIndex));
      } else {
        // 首次装载 / 切换草图：不是 stale pin 事件（v2 轴默认无、需显式选择）。
        setV2PinsChanged(undefined);
        setSelectedRegions(view.regions.map((region) => region.regionIndex));
        setSelectedV2AxisEntityId(undefined);
      }
      setRegionsLoading(false);
    })();
  }, [sketchChannel, selectedSketchId, connectionKey, partStudioId, t, mode, storedRegionsForEdit]);

  // v1.90 C3 loft/sweep：按 UI 顺序逐草图严格读 design→getSketchV2Output（复用
  // C3-W15 同一分派/严格 parser；不新增第二套读面）。off/非 enforce 零 RPC；
  // v2 探针失败/不可用 → fail-closed（不回落 getSketch、不伪造区域/路径）。
  // 同一草图设计/输出头变化 → 清空该草图的面域/路径选择并提示重选。
  React.useEffect(() => {
    const epoch = ++v2AuxEpochRef.current;
    const ids = v2AuxKey === '' ? [] : v2AuxKey.split('|');
    if (!v2AuxActive || ids.length === 0) {
      setV2AuxProbes(new Map());
      setV2AuxLoading(false);
      setV2AuxFatalIssue(undefined);
      setV2AuxPinsChanged([]);
      v2AuxPinsRef.current = new Map();
      setLoftSectionRegions({});
      setSweepProfileRegionIndex(undefined);
      setSweepPathEntityId(undefined);
      return;
    }
    if (!connectionKey) {
      const issue: SketchV2OutputUiIssue = {
        code: 'web-sketch-v2-output/design-read-failed',
        path: 'connectionKey',
        message: 'v2 loft/sweep sketches require a connection to read their strict designs',
      };
      setV2AuxProbes(new Map(ids.map((sketchId) => [sketchId, { kind: 'issue', issue }])));
      setV2AuxLoading(false);
      setV2AuxFatalIssue(issue);
      return;
    }
    setV2AuxLoading(true);
    setV2AuxFatalIssue(undefined);
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const client = LubanFeatureRpcInterface.getClient();
    void (async () => {
      const next = new Map<string, SketchV2AuxProbe>();
      for (const sketchId of ids) {
        try {
          const rawDesign = await client.getSketchDesign(connectionKey, sketchId, ...scopeArgs);
          if (v2AuxEpochRef.current !== epoch) return;
          const design = classifySketchV2DesignRead(rawDesign, `sketchDesign:${sketchId}`);
          if (design.kind === 'legacy') {
            next.set(sketchId, { kind: 'legacy' });
            continue;
          }
          if (design.kind !== 'v2') {
            next.set(sketchId, { kind: 'issue', issue: design.issue });
            continue;
          }
          const rawOutput = await client.getSketchV2Output(connectionKey, sketchId, ...scopeArgs);
          if (v2AuxEpochRef.current !== epoch) return;
          const output = parseSketchV2OutputRead(rawOutput, `sketchV2Output:${sketchId}`);
          if (output.kind !== 'ready') {
            next.set(sketchId, { kind: 'issue', issue: output.issue });
            continue;
          }
          const built = buildSketchV2OutputView(
            design.outcome.design,
            output.result,
            `sketchV2Output:${sketchId}`,
          );
          if (built.kind !== 'ready') {
            next.set(sketchId, { kind: 'issue', issue: built.issue });
            continue;
          }
          next.set(sketchId, { kind: 'v2', view: built.view });
        } catch (err) {
          if (v2AuxEpochRef.current !== epoch) return;
          next.set(sketchId, {
            kind: 'issue',
            issue: {
              code: 'web-sketch-v2-output/design-read-failed',
              path: `sketchDesign:${sketchId}`,
              message: err instanceof Error ? err.message : String(err),
            },
          });
        }
      }
      if (v2AuxEpochRef.current !== epoch) return;
      setV2AuxProbes(next);
      const changed: {
        sketchId: string;
        previous: SketchV2SelectionPins;
        next: SketchV2SelectionPins;
      }[] = [];
      const previousPins = v2AuxPinsRef.current;
      const nextPins = new Map<string, SketchV2SelectionPins>();
      for (const [sketchId, probe] of next) {
        if (probe.kind !== 'v2') continue;
        const pins = sketchV2SelectionPins(probe.view);
        nextPins.set(sketchId, pins);
        const previous = previousPins.get(sketchId);
        if (previous !== undefined && sketchV2SelectionPinsChanged(previous, pins)) {
          changed.push({ sketchId, previous, next: pins });
        }
      }
      v2AuxPinsRef.current = nextPins;
      setV2AuxPinsChanged(changed);
      // 选择清理：离开当前 ids/非 v2 → 删；pin 变化 → 清空该草图选择；同 pins
      // 只裁剪越界下标。v2 截面区域/轮廓/路径必须显式选择（无默认最大面域）。
      setLoftSectionRegions((current) => {
        const copy: Record<string, readonly number[]> = {};
        for (const [sketchId, indices] of Object.entries(current)) {
          if (!ids.includes(sketchId)) continue;
          const probe = next.get(sketchId);
          if (probe === undefined || probe.kind !== 'v2') continue;
          if (changed.some((change) => change.sketchId === sketchId)) continue;
          const pruned = indices.filter((index) =>
            Number.isSafeInteger(index) && index >= 0 && index < probe.view.regions.length);
          if (pruned.length > 0) copy[sketchId] = pruned;
        }
        return copy;
      });
      setSweepProfileRegionIndex((current) => {
        if (current === undefined) return current;
        const probe = next.get(sweepProfileSketchId);
        if (probe === undefined || probe.kind !== 'v2') return undefined;
        if (changed.some((change) => change.sketchId === sweepProfileSketchId)) return undefined;
        return probe.view.regions.some((region) => region.regionIndex === current) ? current : undefined;
      });
      setSweepPathEntityId((current) => {
        if (current === undefined) return current;
        const probe = next.get(sweepPathSketchId);
        if (probe === undefined || probe.kind !== 'v2') return undefined;
        if (changed.some((change) => change.sketchId === sweepPathSketchId)) return undefined;
        return probe.view.axisLines.some((line) => line.entityId === current) ? current : undefined;
      });
      setV2AuxLoading(false);
    })();
  }, [
    v2AuxActive, v2AuxKey, connectionKey, partStudioId,
    loftChannel, sweepChannel, sweepProfileSketchId, sweepPathSketchId,
  ]);

  // C3 v1.90 extrude upToVertex：v2 目标候选的可读标签 + canonical 身份
  // （只用于显示；写载荷身份由同一 output 视图在提交时生成）。
  const v2EndVertexRoleLabel = React.useCallback(
    (role: NonNullable<SketchV2HolePositionView['role']>): string => {
      if (typeof role === 'string') {
        switch (role) {
          case 'start': return t('partStudio.featureDialog.v2TargetRoleStart');
          case 'end': return t('partStudio.featureDialog.v2TargetRoleEnd');
          case 'center': return t('partStudio.featureDialog.v2TargetRoleCenter');
          case 'point': return t('partStudio.featureDialog.v2TargetRolePoint');
          case 'anchor': return t('partStudio.featureDialog.v2TargetRoleAnchor');
          case 'majorAxis': return t('partStudio.featureDialog.v2TargetRoleMajorAxis');
          default: return t('partStudio.featureDialog.v2TargetRoleMinorAxis');
        }
      }
      if ('vertex' in role)
        return t('partStudio.featureDialog.v2TargetRoleVertex', { index: String(role.vertex) });
      if ('corner' in role)
        return t('partStudio.featureDialog.v2TargetRoleCorner', { index: String(role.corner) });
      if ('controlPoint' in role)
        return t('partStudio.featureDialog.v2TargetRoleControlPoint', { index: String(role.controlPoint) });
      return t('partStudio.featureDialog.v2TargetRoleFitPoint', { index: String(role.fitPoint) });
    },
    [t],
  );
  const v2EndVertexTargetLabel = React.useCallback((position: SketchV2HolePositionView): string => {
    if (position.kind === 'point') {
      return t('partStudio.featureDialog.v2TargetIdentityLabel', {
        label: t('partStudio.featureDialog.v2TargetPointLabel', { index: position.entityOrdinal }),
        id: position.entityId,
      });
    }
    const entityName = position.entityKind === 'line'
      ? t('partStudio.featureDialog.v2TargetLineName', { id: position.entityId })
      : position.entityKind === 'arc'
        ? t('partStudio.featureDialog.v2TargetArcName', { id: position.entityId })
        : position.entityKind === 'circle'
          ? t('partStudio.featureDialog.v2TargetCircleName', { id: position.entityId })
          : t('partStudio.featureDialog.v2TargetSplineName', { id: position.entityId });
    const roleName = position.role === undefined ? '' : v2EndVertexRoleLabel(position.role);
    return t('partStudio.featureDialog.v2TargetIdentityLabel', {
      label: `${entityName} ${roleName}`.trim(),
      id: position.vertexId ?? position.entityId,
    });
  }, [t, v2EndVertexRoleLabel]);
  // ADR-0017 Stage G1：选中「成形到顶点」时加载全部草图的可寻址顶点（点/线端点/
  // 弧端点/圆心）。惰性加载（不选不读）；连接缺失/无草图 → 空候选 + 诚实提示。
  //
  // C3 v1.90 extrude upToVertex（VITE_SKETCH_V2_OUTPUT_UI=enforce）：每张草图先经
  // `getSketchDesign` 严格判代际——v1 行仍走既有 `getSketch`（绝不读 output）；
  // v2 行只读 `getSketchV2Output`（shared 严格解析），目标候选只来自同一 output
  // 的位置实体（canonical `entityId`/`vertexId`/`role`），绝不使用 legacy 数字 id。
  // design/output 不可用/stale/under/身份矛盾/pin 矛盾 → 整次候选 fail-closed
  //（清空目标 + 稳定 issue；不回退 legacy 坐标）。off 构建零新 RPC，逐字不变。
  const vertexEpochRef = React.useRef(0);
  React.useEffect(() => {
    const epoch = ++vertexEpochRef.current;
    const clearV2TargetState = (): void => {
      setV2EndVertexTargets(new Map());
      setV2EndVertexIssue(undefined);
      setV2EndVertexPinsChanged(undefined);
      v2EndVertexPinsRef.current = new Map();
    };
    if (!upToVertexActive) {
      setVertexOptions([]);
      setVertexOptionsLoading(false);
      clearV2TargetState();
      return;
    }
    const outputUiMode = currentSketchV2OutputUiMode();
    if (outputUiMode.mode !== 'enforce') {
      // ── 既有 v1 路径（off 构建）逐字不变：零 getSketchDesign/getSketchV2Output ──
      clearV2TargetState();
      if (!connectionKey || sketchOptions.length === 0) {
        setVertexOptions([]);
        setVertexOptionsLoading(false);
        return;
      }
      setVertexOptionsLoading(true);
      const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
      const client = LubanFeatureRpcInterface.getClient();
      const labelFor = (kind: string, part: 'start' | 'end' | 'center', entityId: number): string => {
        if (kind === 'point') return t('partStudio.featureDialog.vertexPoint', { id: entityId });
        if (kind === 'line') {
          return part === 'start'
            ? t('partStudio.featureDialog.vertexLineStart', { id: entityId })
            : t('partStudio.featureDialog.vertexLineEnd', { id: entityId });
        }
        if (kind === 'circle') return t('partStudio.featureDialog.vertexCircleCenter', { id: entityId });
        if (part === 'center') return t('partStudio.featureDialog.vertexArcCenter', { id: entityId });
        return part === 'start'
          ? t('partStudio.featureDialog.vertexArcStart', { id: entityId })
          : t('partStudio.featureDialog.vertexArcEnd', { id: entityId });
      };
      void (async () => {
        const collected: ExtrudeVertexOption[] = [];
        for (const sketch of sketchOptions) {
          try {
            const dto = await client.getSketch(connectionKey, sketch.id, ...scopeArgs);
            if (epoch !== vertexEpochRef.current) return;
            // R2-WEB：upToVertex 候选草图统一走 v2 读入口；非法 v2 → 整次候选
            // fail-closed（清空候选 + 稳定错误），不按 legacy 实体下标回退。
            const readSketch = dto === undefined
              ? undefined
              : readSketchOrThrow(dto, `sketch:${sketch.id}`).sketch;
            collected.push(...vertexCandidatesFromSketch(
              sketch.id,
              sketch.label,
              readSketch?.entities ?? [],
              (entityId, kind, part) => labelFor(kind, part, entityId),
            ));
          } catch (err) {
            if (err instanceof RpcV2ReadError) {
              if (epoch !== vertexEpochRef.current) return;
              setVertexOptions([]);
              setError(err.message);
              setVertexOptionsLoading(false);
              return;
            }
            // 单草图读取失败（非 v2）：跳过该草图候选（其余照常；不伪造）。
          }
        }
        if (epoch !== vertexEpochRef.current) return;
        setVertexOptions(collected);
        setVertexOptionsLoading(false);
      })();
      return;
    }
    // ── enforce：严格 design→output 目标探针（v2 行）；v1 行仍 getSketch ──
    const failClosedV2Targets = (issue: SketchV2OutputUiIssue): void => {
      setVertexOptions([]);
      setVertexOptionsLoading(false);
      setV2EndVertexTargets(new Map());
      setV2EndVertexPinsChanged(undefined);
      v2EndVertexPinsRef.current = new Map();
      setV2EndVertexIssue(issue);
      setEndVertexKey('');
    };
    if (initialEndVertexV2Ref.current.kind === 'invalid') {
      failClosedV2Targets(initialEndVertexV2Ref.current.issue);
      return;
    }
    if (!connectionKey || sketchOptions.length === 0) {
      setVertexOptions([]);
      setVertexOptionsLoading(false);
      if (initialEndVertexV2Ref.current.kind === 'v2') {
        failClosedV2Targets({
          code: 'web-sketch-v2-output/end-vertex-selection-invalid',
          path: 'params.endVertexRefV2.sketchId',
          message: 'stored upToVertex target cannot be resolved: no sketch rows are available',
        });
        return;
      }
      clearV2TargetState();
      return;
    }
    setVertexOptionsLoading(true);
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const client = LubanFeatureRpcInterface.getClient();
    const labelFor = (kind: string, part: 'start' | 'end' | 'center', entityId: number): string => {
      if (kind === 'point') return t('partStudio.featureDialog.vertexPoint', { id: entityId });
      if (kind === 'line') {
        return part === 'start'
          ? t('partStudio.featureDialog.vertexLineStart', { id: entityId })
          : t('partStudio.featureDialog.vertexLineEnd', { id: entityId });
      }
      if (kind === 'circle') return t('partStudio.featureDialog.vertexCircleCenter', { id: entityId });
      if (part === 'center') return t('partStudio.featureDialog.vertexArcCenter', { id: entityId });
      return part === 'start'
        ? t('partStudio.featureDialog.vertexArcStart', { id: entityId })
        : t('partStudio.featureDialog.vertexArcEnd', { id: entityId });
    };
    void (async () => {
      const collected: ExtrudeVertexOption[] = [];
      const probes = new Map<string, SketchV2EndVertexTargetProbe>();
      for (const sketch of sketchOptions) {
        try {
          let rawDesign: unknown;
          try {
            rawDesign = await client.getSketchDesign(connectionKey, sketch.id, ...scopeArgs);
          } catch (err) {
            if (epoch !== vertexEpochRef.current) return;
            failClosedV2Targets({
              code: 'web-sketch-v2-output/design-read-failed',
              path: `sketchDesign:${sketch.id}`,
              message: err instanceof Error ? err.message : String(err),
            });
            return;
          }
          if (epoch !== vertexEpochRef.current) return;
          const design = classifySketchV2DesignRead(rawDesign, `sketchDesign:${sketch.id}`);
          if (design.kind === 'legacy') {
            // enforce v1 行：仍走既有 getSketch；绝不读取该草图的 v2 output。
            const dto = await client.getSketch(connectionKey, sketch.id, ...scopeArgs);
            if (epoch !== vertexEpochRef.current) return;
            const read = dto === undefined
              ? undefined
              : readSketchOrThrow(dto, `sketch:${sketch.id}`);
            if (read?.identity.kind === 'v2') {
              failClosedV2Targets({
                code: 'web-sketch-v2-output/design-invalid',
                path: `sketch:${sketch.id}`,
                message: 'getSketch reports v2 fields while the v2 design read reported a legacy row',
              });
              return;
            }
            probes.set(sketch.id, { kind: 'legacy' });
            collected.push(...vertexCandidatesFromSketch(
              sketch.id,
              sketch.label,
              read?.sketch?.entities ?? [],
              (entityId, kind, part) => labelFor(kind, part, entityId),
            ));
            continue;
          }
          if (design.kind !== 'v2') {
            failClosedV2Targets(design.issue);
            return;
          }
          // v2 目标草图行：候选只来自 getSketchV2Output（shared 严格 parser）。
          let rawOutput: unknown;
          try {
            rawOutput = await client.getSketchV2Output(connectionKey, sketch.id, ...scopeArgs);
          } catch (err) {
            if (epoch !== vertexEpochRef.current) return;
            failClosedV2Targets({
              code: 'web-sketch-v2-output/output-read-failed',
              path: `sketchV2Output:${sketch.id}`,
              message: err instanceof Error ? err.message : String(err),
            });
            return;
          }
          if (epoch !== vertexEpochRef.current) return;
          const output = parseSketchV2OutputRead(rawOutput, `sketchV2Output:${sketch.id}`);
          if (output.kind !== 'ready') {
            failClosedV2Targets(output.issue);
            return;
          }
          // 防御（非权威）：即便响应自称 ready，也只接受 downstream-consumable
          // 的 solved/eligible output；under-constrained/ineligible → fail-closed。
          const validity = output.result.output.validity;
          if (validity.outputEligible !== true || validity.solveStatus !== 'solved') {
            failClosedV2Targets({
              code: 'web-sketch-v2-output/output-unavailable',
              path: `sketchV2Output:${sketch.id}.output.validity`,
              reason: validity.solveStatus === 'underConstrained' ? 'under-constrained' : 'output-ineligible',
              message: 'sketch v2 output is not downstream consumable as an upToVertex target',
            });
            return;
          }
          const built = buildSketchV2OutputView(
            design.outcome.design,
            output.result,
            `sketchV2Output:${sketch.id}`,
          );
          if (built.kind !== 'ready') {
            failClosedV2Targets(built.issue);
            return;
          }
          probes.set(sketch.id, { kind: 'v2', view: built.view });
          for (const position of sketchV2EndVertexTargets(built.view)) {
            collected.push({
              key: `v2|${sketch.id}|${position.key}`,
              label: `${sketch.label} · ${v2EndVertexTargetLabel(position)}`,
              v2: {
                sketchElementId: sketch.id,
                positionKey: position.key,
                kind: position.kind,
                entityId: position.entityId,
                ...(position.vertexId === undefined ? {} : { vertexId: position.vertexId }),
                ...(position.role === undefined ? {} : { role: position.role }),
              },
            });
          }
        } catch (err) {
          if (epoch !== vertexEpochRef.current) return;
          if (err instanceof RpcV2ReadError) {
            failClosedV2Targets({
              code: err.issue.code,
              path: err.issue.path,
              message: err.issue.message,
            });
            return;
          }
          // 单草图 getSketch 读取失败（非 v2）：沿用既有「跳过该草图」语义。
        }
      }
      if (epoch !== vertexEpochRef.current) return;
      // pins：v2 目标选择绑定该 output 的 design/output 头；重读变化 → 清空目标。
      const previousPins = v2EndVertexPinsRef.current;
      const nextPins = new Map<string, SketchV2SelectionPins>();
      const changed: { sketchElementId: string; previous: SketchV2SelectionPins; next: SketchV2SelectionPins }[] = [];
      for (const [sketchElementId, probe] of probes) {
        if (probe.kind !== 'v2') continue;
        const pins = sketchV2SelectionPins(probe.view);
        nextPins.set(sketchElementId, pins);
        const previous = previousPins.get(sketchElementId);
        if (previous !== undefined && sketchV2SelectionPinsChanged(previous, pins)) {
          changed.push({ sketchElementId, previous, next: pins });
        }
      }
      v2EndVertexPinsRef.current = nextPins;
      // 编辑回显（一次）：stored endVertexRefV2 只在当前严格 output 上按身份重解析；
      // stale/身份矛盾/目标草图无 v2 output → fail-closed（不提供非法编辑）。
      let echoKey: string | undefined;
      let echoIssue: SketchV2OutputUiIssue | undefined;
      if (initialEndVertexV2EchoRef.current) {
        initialEndVertexV2EchoRef.current = false;
        if (initialEndVertexV2Ref.current.kind === 'v2') {
          const storedRef = initialEndVertexV2Ref.current.ref;
          const entry = [...probes.entries()].find(
            ([, probe]) => probe.kind === 'v2' && probe.view.sketchId === String(storedRef.sketchId),
          );
          if (entry === undefined) {
            echoIssue = {
              code: 'web-sketch-v2-output/end-vertex-selection-invalid',
              path: 'params.endVertexRefV2.sketchId',
              message: 'stored upToVertex target sketch has no current v2 output read; re-create the feature',
            };
          } else {
            const [sketchElementId, probe] = entry;
            if (probe.kind === 'v2') {
              const matched = sketchV2EndVertexSelectedKeyFromStoredRef(
                probe.view,
                storedRef,
                'params.endVertexRefV2',
              );
              if (matched.kind !== 'ready') echoIssue = matched.issue;
              else echoKey = `v2|${sketchElementId}|${matched.selectedKey}`;
            }
          }
        }
      }
      // 编辑行：legacy endVertexRef 命名的目标草图是 v2 行 → 代际矛盾拒收
      //（数字 id 对 v2 无稳定含义；不做跨代际回退）。
      if (echoIssue === undefined
        && mode === 'edit'
        && initialEndVertexV2Ref.current.kind === 'absent'
        && storedEndVertexRef !== undefined) {
        const probe = probes.get(storedEndVertexRef.sketchId);
        if (probe?.kind === 'v2') {
          echoIssue = {
            code: 'web-sketch-v2-output/end-vertex-selection-invalid',
            path: 'params.endVertexRef',
            message: 'legacy endVertexRef has no stable meaning on a v2 target sketch row; select a v2 output point or vertex',
          };
        }
      }
      if (echoIssue !== undefined) {
        failClosedV2Targets(echoIssue);
        return;
      }
      // 当前选择维护：v2 目标的 output pins 变化 → 清空并要求重选；选中项消失
      //（output 身份变化）→ 清空。绝不提交 stale refs。
      const currentKey = v2EndVertexKeyRef.current;
      let pinsNotice: {
        previous: SketchV2SelectionPins;
        next: SketchV2SelectionPins;
        sketchLabel: string;
      } | undefined;
      if (currentKey.startsWith('v2|')) {
        const currentSketchElementId = currentKey.split('|')[1];
        const change = changed.find((entry) => entry.sketchElementId === currentSketchElementId);
        if (change !== undefined) {
          setEndVertexKey('');
          pinsNotice = {
            previous: change.previous,
            next: change.next,
            sketchLabel: sketchOptions.find((option) => option.id === currentSketchElementId)?.label ?? '',
          };
        } else if (!collected.some((option) => option.key === currentKey)) {
          setEndVertexKey('');
        }
      } else if (currentKey !== '' && !collected.some((option) => option.key === currentKey)) {
        setEndVertexKey('');
      }
      if (echoKey !== undefined) setEndVertexKey(echoKey);
      setV2EndVertexPinsChanged(pinsNotice);
      setV2EndVertexIssue(undefined);
      setV2EndVertexTargets(probes);
      setVertexOptions(collected);
      setVertexOptionsLoading(false);
    })();
  }, [
    upToVertexActive, connectionKey, sketchOptions, partStudioId, t,
    v2EndVertexTargetLabel,
  ]);

  // 轴候选（M6-b T4 revolve 通道；M6-c T5 判型升级）：草图内 line 实体按端点
  // 解算坐标判型（classifyAxisLines——竖直/水平/斜线+同类序号；id 即载荷
  // axis.sketchEntityId，同值可对账）。非 revolve 通道不消费（extrude 无轴语义）。
  const axisLines = React.useMemo<AxisLineDescriptor[]>(
    // 仅 v1 草图：数字 axis.sketchEntityId 契约逐字不变。v2 轴走
    // `sketchV2Output.axisLines`（canonical entityId；见下方 v2 轴 effect），
    // 绝不把 output 的 canonical entityId 伪造成数字轴候选。
    () => (revolveChannel && sketchV2Output === undefined ? classifyAxisLines(sketchEntities ?? []) : []),
    [revolveChannel, sketchEntities, sketchV2Output],
  );

  // 轴缺省选第一条（任务规格）；换草图/实体集变化致选中失效时回落首条，无
  // line（空数组）即清选（提交随 sketchReady 禁用 + 无轴提示呈现）。
  React.useEffect(() => {
    if (axisLines.length === 0) {
      if (selectedAxisId !== undefined) setSelectedAxisId(undefined);
      return;
    }
    if (selectedAxisId === undefined || !axisLines.some((line) => line.id === selectedAxisId)) {
      setSelectedAxisId(axisLines[0]!.id);
    }
  }, [axisLines, selectedAxisId]);

  // v1.90 C3 v2 revolve：轴默认无（必选）——切换草图/离开 v2/re-read 后实体
  // 不在候选集即清空；不做 v1 式「缺省首条」自动选择。
  React.useEffect(() => {
    if (!revolveChannel || !v2OutputActive) {
      if (selectedV2AxisEntityId !== undefined) setSelectedV2AxisEntityId(undefined);
      return;
    }
    if (selectedV2AxisEntityId !== undefined
      && !v2AxisLines.some((line) => line.entityId === selectedV2AxisEntityId)) {
      setSelectedV2AxisEntityId(undefined);
    }
  }, [revolveChannel, v2OutputActive, v2AxisLines, selectedV2AxisEntityId]);

  // v1.51 extrude 拔模门禁：角度有限、非零、|angle|<89（与服务端 zod 同域）。
  // ADR-0020 S4c：表达式在场时以本地求值 + 同一度域为准（invalid 阻断提交/预览）。
  const draftExpressionActive = draftEnabled && draftField.expression !== undefined;
  const draftAngleNumber = draftExpressionActive && draftField.evaluation?.ok
    ? draftField.evaluation.value
    : Number(draft);
  const draftReady = !draftEnabled
    || (extrudeChannel && (draftExpressionActive
      ? draftField.evaluation?.ok === true
      : (draft.trim() !== '' && Number.isFinite(draftAngleNumber)
        && draftAngleNumber !== 0 && Math.abs(draftAngleNumber) < 89)));

  // ── 实时几何预览（2026-11-02）────────────────────────────────────────────
  // 参数（面域选集/距离/对称/轴/角度）→ 世界几何（internal/feature-preview 纯
  // 函数）→ FeaturePreviewOverlay 的 WorldDecoration（灰体+橙色选中面域，
  // 深度测试）。不动内核/不写库；提交仍走 applyOp 真实求值。非 extrude/revolve
  // 通道（fillet/loft/...）暂无内核预览几何，返回 undefined 不画（不伪造）。
  const previewGeometry = React.useMemo(() => {
    if (!viewport || sketchChannel === false || !sketchEntities || !regions || regions.length === 0)
      return undefined;
    if (extrudeChannel) {
      if (draftEnabled && !draftReady) return undefined;
      // P2.3（review）：第二方向表达式无效时**整个**幽灵预览必须消失——旧逻辑
      // `secondDepth=NaN → secondSigned=0` 会画出「仅主方向」的部分幽灵，误导
      // 用户以为表达式被接受。与 depth/startOffset 同口径直接返回 undefined。
      if (secondDirectionExpressionApplicable
        && secondDirectionField.expression !== undefined
        && secondDirectionField.evaluation?.ok !== true) {
        return undefined;
      }
      // ADR-0020 S4b/S4c：预览使用表达式求值数（与后端 preview 归一化后一致）。
      // P3a：表达式在场时**只**用求值数——无效表达式不得回落到数值草稿更新
      // 幽灵几何（例如 `#depth*2` 是 NaN，但 `10+` 之类的旧草稿可能凑出数）。
      const magnitude = depthField.expression !== undefined
        ? (depthEvaluation?.ok ? depthEvaluation.value : Number.NaN)
        : Number(distance);
      if (!Number.isFinite(magnitude) || magnitude <= 0) return undefined;
      const selected = regions.filter((_, index) => selectedRegions.includes(index));
      const mainSigned = direction === 'backward' ? -magnitude : magnitude;
      const secondDepth = secondDirectionField.expression !== undefined
        ? (secondDirectionField.evaluation?.ok ? secondDirectionField.evaluation.value : Number.NaN)
        : Number(secondDirectionDepth);
      const secondSigned = secondDirectionEnabled && !symmetric
        && secondDirectionEndBound === 'blind'
        && Number.isFinite(secondDepth) && secondDepth > 0
        ? (mainSigned >= 0 ? -secondDepth : secondDepth)
        : 0;
      const startOffsetSigned = startOffsetEnabled
        ? (startOffsetField.expression !== undefined
          ? (startOffsetField.evaluation?.ok ? startOffsetField.evaluation.value : Number.NaN)
          : Number(startOffset) || 0)
        : 0;
      if (!Number.isFinite(startOffsetSigned)) return undefined;
      return buildExtrudePreview(
        sketchEntities,
        sketchPlane,
        selected,
        mainSigned,
        symmetric,
        startOffsetSigned,
        secondSigned,
        draftEnabled ? { angleDeg: draftAngleNumber, pullDirection: draftPullDirection } : undefined,
      );
    }
    if (revolveChannel) {
      const angle = fullRevolve
        ? Math.PI * 2
        : (revolveAngleField.expression !== undefined
          ? (revolveAngleField.evaluation?.ok ? revolveAngleField.evaluation.value : Number.NaN)
          : (Number(angleDegrees) * Math.PI) / 180);
      if (!Number.isFinite(angle) || angle <= 0) return undefined;
      const selected = regions.filter((_, index) => selectedRegions.includes(index));
      if (v2OutputActive && sketchV2Output !== undefined) {
        // v1.90 C3 v2 revolve：轴身份是 canonical entityId；预览只用视图给出的
        // 显示层合成数字 id + 轴适配实体（绝不回写 params）。未选轴 → 无预览。
        const axisLine = sketchV2Output.axisLines.find(
          (line) => line.entityId === selectedV2AxisEntityId,
        );
        if (axisLine === undefined) return undefined;
        return buildRevolvePreview(
          [...sketchEntities, ...sketchV2Output.axisPreviewEntities],
          sketchPlane,
          selected,
          axisLine.previewEntityId,
          angle,
        );
      }
      return buildRevolvePreview(
        sketchEntities,
        sketchPlane,
        selected,
        selectedAxisId,
        angle,
      );
    }
    return undefined;
  }, [
    viewport,
    sketchChannel,
    sketchEntities,
    sketchPlane,
    regions,
    extrudeChannel,
    revolveChannel,
    selectedRegions,
    selectedAxisId,
    // v1.90 C3 v2 revolve 预览：轴候选/显示层适配来自同一 output 视图。
    v2OutputActive,
    sketchV2Output,
    selectedV2AxisEntityId,
    distance,
    depthField,
    depthEvaluation,
    direction,
    startOffset,
    startOffsetField,
    startOffsetEnabled,
    symmetric,
    secondDirectionEnabled,
    secondDirectionField,
    secondDirectionDepth,
    secondDirectionEndBound,
    fullRevolve,
    revolveAngleField,
    angleDegrees,
    draftEnabled,
    draftAngleNumber,
    draftPullDirection,
    draftReady,
  ]);
  // 预览透明度：底部滑杆 0=Onshape 默认灰体（0.42）→100=近隐形（0.06）。
  const previewOpacity = 0.42 - (Math.max(0, Math.min(100, transparency)) / 100) * 0.36;
  // 橙色选中面/边画布需覆盖整个 3D 视口——portal 到最近的 .part-studio-canvas。
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  // R-SKETCH-19（默认 off）：upToVertex 目标画布拾取。仅 v2 目标草图 output
  // 候选（点/顶点）可拾；命中映射回既有 `v2|sketchElementId|positionKey` 下拉
  // 选项键，载荷语义（恰一 endVertexRefV2）不因拾取改变。
  const applyEndVertexKey = React.useCallback((key: string): void => {
    setEndVertexKey(key);
    setCanvasPickActive(false);
    setCanvasPickIssue(undefined);
    if (key !== '') {
      setSymmetric(false);
      setDraftEnabled(false);
      setSecondDirectionEnabled(false);
      setResultType('solid');
    }
  }, []);
  const canvasPickTargets = React.useMemo(
    () => Array.from(v2EndVertexTargets.entries()).flatMap(([sketchElementId, probe]) =>
      probe.kind === 'v2' && probe.view.plane !== undefined
        ? [{ sketchElementId, view: probe.view }]
        : []),
    [v2EndVertexTargets],
  );
  const canvasPickViews = React.useMemo(
    () => canvasPickTargets.map((target) => target.view),
    [canvasPickTargets],
  );
  const canvasPickAllowedKeys = React.useMemo(
    () => new Set(vertexOptions.filter((option) => option.v2 !== undefined).map((option) => option.key)),
    [vertexOptions],
  );
  const canvasPickAvailable = canvasPickMode.mode === 'enforce'
    && v2EndVertexActive
    && canEdit
    && viewport != null
    && v2EndVertexIssue === undefined
    && storedV2EndVertexIssue === undefined
    && !submitting
    && !vertexOptionsLoading
    && canvasPickTargets.length > 0
    && canvasPickAllowedKeys.size > 0;
  React.useEffect(() => {
    setCanvasPickActive(false);
    setCanvasPickIssue(undefined);
  }, [v2EndVertexActive]);
  useSketchV2CanvasPick({
    // 会话存活以显式武装为准；目标 output 换代由 hook 的 pins 比对给 stale
    // 诊断（与 availability AND 会在新 output 同帧先卸载监听而吞掉 stale）。
    active: canvasPickActive,
    viewport,
    views: canvasPickViews,
    keyFor: (view, position) => {
      const target = canvasPickTargets.find((entry) => entry.view === view);
      return target === undefined ? '' : `v2|${target.sketchElementId}|${position.key}`;
    },
    allowedKeys: canvasPickAllowedKeys,
    ignoreRef: rootRef,
    onPick: (key) => {
      applyEndVertexKey(key);
    },
    onIssue: (issue) => {
      setCanvasPickIssue(issue);
      setCanvasPickActive(false);
    },
    onCancel: () => setCanvasPickActive(false),
  });
  const [previewHost, setPreviewHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setPreviewHost((rootRef.current?.closest('.part-studio-canvas') as HTMLElement | null) ?? null);
  }, []);


  // 提交门（M6-a T6；M6-c T3 面域判据分叉；v1.30 revolve 多集合同口径）：草图
  // 通道就绪 = 已选草图 ∧ 面域已载且非空 ∧ 选集非空、下标未越界（revolve 另需
  // 轴线已选）。不就绪 → ✓/成品 禁用——T3 zod 拒收语义前置到 UI（无 sketchId 的
  // 空 profile 裸奔不再发放行）。
  const regionCount = regions?.length ?? 0;
  // C3-W15 / v1.90 C3：v2 extrude/revolve 提交精确 regionRefs；v2 revolve 另需
  // 显式选中的稳定轴（axisRefV2）。v2 编辑（updateParams 会重写面域语义）仍
  // fail-closed。
  const v2OutputBlocksSketchSubmit = v2OutputActive && mode === 'edit';
  // v2 轴必选：仅 v2 revolve 要求；v1 revolve 走既有 selectedAxisId 判据。
  const v2RevolveAxisReady = !(v2OutputActive && revolveChannel)
    || (selectedV2AxisEntityId !== undefined
      && v2AxisLines.some((line) => line.entityId === selectedV2AxisEntityId));
  const sketchReady =
    !sketchChannel ||
    (selectedSketchId !== '' &&
      !regionsLoading &&
      regionsError === undefined &&
      regionCount > 0 &&
      (v2OutputActive
        // v1.90 C3：v2 提交精确 regionRefs；空选择/pin 变化清空后本地拒绝；
        // v2 revolve 另需稳定轴选择。
        ? !v2OutputBlocksSketchSubmit
          && selectedRegions.length > 0
          && selectedRegions.every((index) => index >= 0 && index < regionCount)
          && v2RevolveAxisReady
        : revolveChannel
          ? selectedRegions.length > 0
            && selectedRegions.every((index) => index < regionCount)
            && selectedAxisId !== undefined
          : selectedRegions.length > 0));
  // 提交门（M6-b T6 fillet 追加）：已拾至少一条边（空边集禁提交——shared
  // FilletParams.edges 非空语义前置）∧ 拾取会话已结束（会话在场时禁提交）。
  const filletReady = !edgePickChannel || (filletEdges.length > 0 && !picking);
  // ── v1.90 C3：loft/sweep 的 v2 提交计划（唯一载荷来源）───────────────────
  // loft：UI 行序 → 行内 output 区域序 → 全 pin sectionRefs；任一选中草图是
  // v2 时整个 loft 必须 v2（混合代际不回落 legacy sketchIds）。sweep：任一侧
  // v2 时只给该侧的 profileRegionRefs/pathRefV2；v1 侧保留 legacy id 过渡句柄。
  // pending（探测中）/ blocked（失败/缺选择）都禁提交；off 构建恒 legacy。
  const loftV2Plan = React.useMemo<LoftV2SubmitPlan>(() => {
    if (!loftChannel || v2OutputUiMode.mode !== 'enforce') return { kind: 'legacy' };
    const ids = loftSketchIds.filter((id) => id !== '');
    if (ids.length === 0) return { kind: 'legacy' };
    if (v2AuxFatalIssue !== undefined) return { kind: 'blocked', issue: v2AuxFatalIssue };
    if (v2AuxLoading) return { kind: 'pending' };
    const selections: { view: SketchV2OutputView; selectedRegionIndices: readonly number[] }[] = [];
    let v2Count = 0;
    let legacyCount = 0;
    for (const sketchId of ids) {
      const probe = v2AuxProbes.get(sketchId);
      if (probe === undefined) return { kind: 'pending' };
      if (probe.kind === 'issue') return { kind: 'blocked', issue: probe.issue };
      if (probe.kind === 'legacy') {
        legacyCount += 1;
        continue;
      }
      v2Count += 1;
      selections.push({
        view: probe.view,
        selectedRegionIndices: loftSectionRegions[sketchId] ?? [],
      });
    }
    if (v2Count === 0) return { kind: 'legacy' };
    if (legacyCount > 0) {
      return {
        kind: 'blocked',
        issue: {
          code: 'web-sketch-v2-output/loft-section-selection-invalid',
          path: 'sectionRefs',
          message: 'loft section sketches mix legacy and v2 rows; a v2 loft cannot fall back to legacy sketchIds',
        },
      };
    }
    const built = sketchV2LoftSectionRefsFromViews(selections, 'sectionRefs');
    return built.kind === 'ready'
      ? { kind: 'v2', sectionRefs: built.sectionRefs }
      : { kind: 'blocked', issue: built.issue };
  }, [
    loftChannel, v2OutputUiMode.mode, loftSketchIds, v2AuxFatalIssue, v2AuxLoading,
    v2AuxProbes, loftSectionRegions,
  ]);
  const sweepV2Plan = React.useMemo<SweepV2SubmitPlan>(() => {
    if (!sweepChannel || v2OutputUiMode.mode !== 'enforce') return { kind: 'legacy' };
    if (sweepProfileSketchId === '' || sweepPathSketchId === '') return { kind: 'legacy' };
    if (v2AuxFatalIssue !== undefined) return { kind: 'blocked', issue: v2AuxFatalIssue };
    if (v2AuxLoading) return { kind: 'pending' };
    const profileProbe = v2AuxProbes.get(sweepProfileSketchId);
    const pathProbe = v2AuxProbes.get(sweepPathSketchId);
    if (profileProbe === undefined || pathProbe === undefined) return { kind: 'pending' };
    if (profileProbe.kind === 'issue') return { kind: 'blocked', issue: profileProbe.issue };
    if (pathProbe.kind === 'issue') return { kind: 'blocked', issue: pathProbe.issue };
    const profileV2 = profileProbe.kind === 'v2';
    const pathV2 = pathProbe.kind === 'v2';
    if (!profileV2 && !pathV2) return { kind: 'legacy' };
    let profileRegionRefs: readonly RegionRefV2[] | undefined;
    if (profileV2) {
      const built = sketchV2SweepProfileRegionRefsFromView(
        profileProbe.view,
        sweepProfileRegionIndex,
      );
      if (built.kind !== 'ready') return { kind: 'blocked', issue: built.issue };
      profileRegionRefs = built.profileRegionRefs;
    }
    let pathRefV2: SweepPathRefV2 | undefined;
    if (pathV2) {
      const built = sketchV2SweepPathRefFromView(pathProbe.view, sweepPathEntityId);
      if (built.kind !== 'ready') return { kind: 'blocked', issue: built.issue };
      pathRefV2 = built.pathRef;
    }
    return {
      kind: 'v2',
      ...(profileRegionRefs === undefined ? {} : { profileRegionRefs }),
      ...(pathRefV2 === undefined ? {} : { pathRefV2 }),
    };
  }, [
    sweepChannel, v2OutputUiMode.mode, sweepProfileSketchId, sweepPathSketchId,
    v2AuxFatalIssue, v2AuxLoading, v2AuxProbes, sweepProfileRegionIndex, sweepPathEntityId,
  ]);
  // 编辑模式 stored refs 只读回显（合法 → 逐项；stale/非法 → fail-closed）。
  const storedV2Echo = React.useMemo<StoredV2Echo>(() => {
    if (!v2AuxEchoActive) return { kind: 'none' };
    if (featureType === 'sweep') {
      const profileRefs = editParams?.profileRegionRefs;
      const pathRef = editParams?.pathRefV2;
      if (profileRefs === undefined && pathRef === undefined) return { kind: 'none' };
      if (v2AuxLoading) return { kind: 'pending' };
      const profileSketchId = typeof editParams?.profileSketchId === 'string'
        ? editParams.profileSketchId
        : '';
      const pathSketchId = typeof editParams?.pathSketchId === 'string'
        ? editParams.pathSketchId
        : '';
      if (profileSketchId === '' || pathSketchId === '') {
        return {
          kind: 'invalid',
          issue: {
            code: 'web-sketch-v2-output/stored-refs-invalid',
            path: profileSketchId === '' ? 'params.profileSketchId' : 'params.pathSketchId',
            message: 'stored sweep v2 refs require both legacy profileSketchId/pathSketchId handles',
          },
        };
      }
      const profileProbe = v2AuxProbes.get(profileSketchId);
      const pathProbe = v2AuxProbes.get(pathSketchId);
      if (profileProbe === undefined || pathProbe === undefined) return { kind: 'pending' };
      // v2 侧缺 refs 是非法存储形态（后端会稳定拒收）——编辑回显同样 fail-closed。
      if (profileRefs === undefined && profileProbe.kind === 'v2') {
        return {
          kind: 'invalid',
          issue: {
            code: 'web-sketch-v2-output/stored-refs-invalid',
            path: 'params.profileRegionRefs',
            message: 'a v2 sweep profile sketch requires stored profileRegionRefs',
          },
        };
      }
      if (pathRef === undefined && pathProbe.kind === 'v2') {
        return {
          kind: 'invalid',
          issue: {
            code: 'web-sketch-v2-output/stored-refs-invalid',
            path: 'params.pathRefV2',
            message: 'a v2 sweep path sketch requires a stored pathRefV2',
          },
        };
      }
      const entries: StoredV2EchoEntry[] = [];
      if (profileRefs !== undefined) {
        if (profileProbe.kind !== 'v2') {
          return {
            kind: 'invalid',
            issue: {
              code: 'web-sketch-v2-output/stored-refs-invalid',
              path: 'params.profileRegionRefs',
              message: 'stored sweep profileRegionRefs target a sketch that is not a current v2 output',
            },
          };
        }
        const matched = sketchV2SweepProfileRegionFromStoredRefs(
          profileProbe.view,
          profileRefs,
          'params.profileRegionRefs',
        );
        if (matched.kind !== 'ready') return { kind: 'invalid', issue: matched.issue };
        entries.push({
          kind: 'sweep-profile',
          sketchId: profileProbe.view.sketchId,
          regionId: matched.region.regionId,
          sketchRevision: profileProbe.view.sketchRevision,
        });
      }
      if (pathRef !== undefined) {
        if (pathProbe.kind !== 'v2') {
          return {
            kind: 'invalid',
            issue: {
              code: 'web-sketch-v2-output/stored-refs-invalid',
              path: 'params.pathRefV2',
              message: 'stored sweep pathRefV2 targets a sketch that is not a current v2 output',
            },
          };
        }
        const matched = sketchV2SweepPathEntityFromStoredRefs(
          pathProbe.view,
          pathRef,
          'params.pathRefV2',
        );
        if (matched.kind !== 'ready') return { kind: 'invalid', issue: matched.issue };
        entries.push({ kind: 'sweep-path', sketchId: pathProbe.view.sketchId, entityId: matched.entityId });
      }
      return { kind: 'ready', entries };
    }
    if (featureType === 'loft') {
      const refs = editParams?.sectionRefs;
      if (refs === undefined) return { kind: 'none' };
      if (v2AuxLoading) return { kind: 'pending' };
      const viewsBySketchId = new Map<string, SketchV2OutputView>();
      for (const probe of v2AuxProbes.values()) {
        if (probe.kind === 'v2') viewsBySketchId.set(probe.view.sketchId, probe.view);
      }
      const matched = sketchV2LoftSectionsFromStoredRefs(
        viewsBySketchId,
        refs,
        'params.sectionRefs',
      );
      if (matched.kind !== 'ready') return { kind: 'invalid', issue: matched.issue };
      return {
        kind: 'ready',
        entries: matched.sections.map((section) => ({ kind: 'loft' as const, section })),
      };
    }
    return { kind: 'none' };
  }, [v2AuxEchoActive, featureType, editParams, v2AuxLoading, v2AuxProbes]);
  const sweepV2ProfileProbe = sweepChannel ? v2AuxProbes.get(sweepProfileSketchId) : undefined;
  const sweepV2PathProbe = sweepChannel ? v2AuxProbes.get(sweepPathSketchId) : undefined;
  const loftV2PinsChanged = v2AuxPinsChanged.filter((change) =>
    loftChannel && loftSketchIds.includes(change.sketchId));
  const sweepV2PinsChanged = v2AuxPinsChanged.filter((change) =>
    sweepChannel && (change.sketchId === sweepProfileSketchId || change.sketchId === sweepPathSketchId));
  const sketchLabelById = (sketchId: string): string =>
    sketchOptions.find((option) => option.id === sketchId)?.label ?? sketchId;
  // 提交门（B2 loft）：两截面均已选、互不相同、**且仍存在于实时草图选项**——
  // 非模态对话框打开期间删除已选草图（sketches 缩水）不得留下陈旧 id 放行提交
  //（loftNeedsTwo/loftSelectionStale 均入就绪判据；服务端 zod/存在性检查兜底）。
  const loftNeedsTwo = loftChannel && sketchOptions.length < 2;
  const loftDuplicate = loftChannel && new Set(loftSectionIds).size !== loftSectionIds.length;
  const loftSelectionStale = loftChannel && loftSectionIds.length > 0
    && !loftSectionIds.every((id) => sketchOptions.some((option) => option.id === id));
  const loftReady = !loftChannel
    || (!loftNeedsTwo && !loftDuplicate && !loftSelectionStale && loftSectionIds.length >= 2
      && (loftV2Plan.kind === 'legacy' || loftV2Plan.kind === 'v2'));
  // 提交门（B3 sweep）：轮廓与路径均已选、互不相同、**且仍存在于实时草图选项**——
  // 非模态对话框打开期间删除已选草图（sketches 缩水）不得留下陈旧 id 放行提交
  //（服务端 zod/存在性检查兜底）。
  const sweepNeedsTwo = sweepChannel && sketchOptions.length < 2;
  const sweepDuplicate = sweepChannel && sweepProfileSketchId !== '' && sweepProfileSketchId === sweepPathSketchId;
  const sweepSelectionStale = sweepChannel && sweepProfileSketchId !== '' && sweepPathSketchId !== ''
    && (!sketchOptions.some((option) => option.id === sweepProfileSketchId)
      || !sketchOptions.some((option) => option.id === sweepPathSketchId));
  // v2 侧缺 refs（未选轮廓面域/路径线）、探测中、读取失败 → 计划 blocked/pending。
  const sweepReady = !sweepChannel
    || (!sweepNeedsTwo && !sweepDuplicate && !sweepSelectionStale
      && sweepProfileSketchId !== '' && sweepPathSketchId !== ''
      && (sweepV2Plan.kind === 'legacy' || sweepV2Plan.kind === 'v2'));
  // 提交门（B5 pattern）：count 须为 ≥2 的整数；linear spacing >0；circular angle
  // (0,360] 度——与服务端 zod 同域（UI 先挡 + 后端 txn 前拒收双层防御）。
  const patternCountNumber = Number(patternCount);
  // v1.49：居中时输入 N 为每侧实例数（含原件），载荷 count=2N−1（总实例数，
  // 必为奇数）；N 上限 500 保证总实例数 ≤999（与 zod 域 2..1000 同口径）。
  const patternCenteredActive = patternChannel && patternKind === 'linear' && patternCentered;
  const patternEffectiveCount = patternCenteredActive ? patternCountNumber * 2 - 1 : patternCountNumber;
  const patternCountValid = Number.isInteger(patternCountNumber) && patternCountNumber >= 2
    && patternCountNumber <= (patternCenteredActive ? 500 : 1000); // M1：与 zod 同域 2..1000（居中折算后）
  // ADR-0020 S6：间距表达式仅 linear 适用（circular 行不渲染、载荷不带该键）。
  // 表达式在场时数值态忽略草稿，只用求值（预览/载荷同源）。
  const patternSpacingExpressionApplicable = patternChannel && patternKind === 'linear';
  const patternSpacingExpressionActive = patternSpacingExpressionApplicable
    && patternSpacingField.expression !== undefined;
  const patternSpacingNumber = patternSpacingExpressionActive && patternSpacingField.evaluation?.ok
    ? patternSpacingField.evaluation.value
    : Number(patternSpacing);
  const patternSpacingValid = !patternSpacingExpressionApplicable
    || (patternSpacingExpressionActive
      ? patternSpacingField.evaluation?.ok === true
      : (patternSpacing.trim() !== '' && Number.isFinite(patternSpacingNumber) && patternSpacingNumber > 0));
  const patternSpacingExpressionSource = patternSpacingExpressionActive
    && patternSpacingField.evaluation?.ok
    ? patternSpacingField.evaluation.expression
    : undefined;
  // 切圆周后 linear 行卸载（组件自身的“不适用清除”不再运行）——宿主补同口径
  // 清除并把草稿归位为可解析数值，保证切回 linear 不留旧 `#expr`。
  React.useEffect(() => {
    if (!patternSpacingExpressionApplicable && patternSpacingField.expression !== undefined) {
      patternSpacingField.setExpression(undefined);
      setPatternSpacing((prev) => numericTextOr(prev, '10'));
    }
  }, [patternSpacingExpressionApplicable, patternSpacingField]);
  // ADR-0020 S12：总角度表达式仅 circular 适用（linear 行不渲染、载荷不带该键）。
  // 表达式在场时数值态忽略草稿，预览/载荷共用同一求值（无效 → 提交与预览同时阻断）。
  const patternAngleExpressionApplicable = patternChannel && patternKind === 'circular';
  const patternAngleExpressionActive = patternAngleExpressionApplicable
    && patternAngleField.expression !== undefined;
  const patternAngleNumber = patternAngleExpressionActive && patternAngleField.evaluation?.ok
    ? patternAngleField.evaluation.value
    : Number(patternAngle);
  const patternAngleValid = !patternAngleExpressionApplicable
    || (patternAngleExpressionActive
      ? patternAngleField.evaluation?.ok === true
        && Number.isFinite(patternAngleNumber) && patternAngleNumber > 0 && patternAngleNumber <= 360
      : (Number.isFinite(patternAngleNumber) && patternAngleNumber > 0 && patternAngleNumber <= 360));
  const patternAngleExpressionSource = patternAngleExpressionActive
    && patternAngleField.evaluation?.ok
    ? patternAngleField.evaluation.expression
    : undefined;
  // 切 linear 后 circular 行卸载（组件自身的“不适用清除”不再运行）——宿主补
  // 同口径清除并把草稿归位为可解析数值（切回 circular 不留旧 `#expr`）。
  React.useEffect(() => {
    if (!patternAngleExpressionApplicable && patternAngleField.expression !== undefined) {
      patternAngleField.setExpression(undefined);
      setPatternAngle((prev) => numericTextOr(prev, '360'));
    }
  }, [patternAngleExpressionApplicable, patternAngleField]);
  // v1.62：第二方向仅 linear 生效；centered 输入为每侧 N（载荷 2N−1）。
  const patternSecondActive = patternChannel && patternKind === 'linear' && patternSecondEnabled;
  const patternSecondCenteredActive = patternSecondActive && patternSecondCentered;
  const patternSecondCountNumber = Number(patternSecondCount);
  const patternSecondEffectiveCount = patternSecondCenteredActive
    ? patternSecondCountNumber * 2 - 1
    : patternSecondCountNumber;
  const patternSecondCountValid = Number.isInteger(patternSecondCountNumber) && patternSecondCountNumber >= 2
    && patternSecondCountNumber <= (patternSecondCenteredActive ? 500 : 1000);
  // ADR-0020 S9：第二方向间距表达式仅第二方向生效（线性且勾选）；表达式在场时
  // 数值态忽略草稿，预览/载荷共用同一求值（无效 → 提交与预览同时阻断）。
  const patternSecondSpacingExpressionApplicable = patternSecondActive;
  const patternSecondSpacingExpressionActive = patternSecondSpacingExpressionApplicable
    && patternSecondSpacingField.expression !== undefined;
  const patternSecondSpacingNumber = patternSecondSpacingExpressionActive
    && patternSecondSpacingField.evaluation?.ok
    ? patternSecondSpacingField.evaluation.value
    : Number(patternSecondSpacing);
  const patternSecondSpacingValid = !patternSecondSpacingExpressionApplicable
    || (patternSecondSpacingExpressionActive
      ? patternSecondSpacingField.evaluation?.ok === true
      : (patternSecondSpacing.trim() !== '' && Number.isFinite(patternSecondSpacingNumber)
        && patternSecondSpacingNumber > 0));
  const patternSecondSpacingExpressionSource = patternSecondSpacingExpressionActive
    && patternSecondSpacingField.evaluation?.ok
    ? patternSecondSpacingField.evaluation.expression
    : undefined;
  // 取消勾选第二方向/切圆周后第二方向行卸载（组件自身的“不适用清除”不再运行）
  // ——宿主补同口径清除并把草稿归位为可解析数值（重新勾选不留旧 `#expr`）。
  React.useEffect(() => {
    if (!patternSecondSpacingExpressionApplicable
      && patternSecondSpacingField.expression !== undefined) {
      patternSecondSpacingField.setExpression(undefined);
      setPatternSecondSpacing((prev) => numericTextOr(prev, '10'));
    }
  }, [patternSecondSpacingExpressionApplicable, patternSecondSpacingField]);
  const patternTotalCount = patternEffectiveCount * patternSecondEffectiveCount;
  const patternTotalCountValid = !patternSecondActive || !patternCountValid || !patternSecondCountValid
    || patternTotalCount <= 1000;
  // ✓/成品统一禁用面（各通道门禁 + 上游门禁；两处按钮同源防漂移）。pattern 的数值
  // 非法不在此禁用——提交时给字段级诚实文案（同 extrude distance 的既有手感：
  // 数字域错误在确认出口报，而非静默灰化）。
  // mirror faceRef：所选面必须属于当前目标 body（N>1 时用户可改目标下拉；跨体
  // 面引用必须诚实拒收，绝不把别的 body 的面镜像到目标体上）。
  const mirrorFaceOwnerMismatch = mirrorChannel
    && mirrorPlaneChoice === 'FACE'
    && mirrorFaceRef !== undefined
    && targetSelectorVisible
    && initialMirrorFaceOwnerKey !== undefined
    && initialMirrorFaceOwnerKey !== effectiveTargetBodyKey;
  // ADR-0020 S4c：S4c 字段的无效表达式**直接禁用提交**（brief §3/§4）；
  // S4b 深度字段保持既有“点击确认后就地报错”手感（其校验在 handleConfirm 内）。
  const expressionFieldsInvalid = (radiusExpressionApplicable && radiusField.invalid)
    || (chamferChannel && chamferValue1Field.invalid)
    || (chamferValue2ExpressionApplicable && chamferValue2Field.invalid)
    || (secondDirectionExpressionApplicable && secondDirectionField.invalid)
    || (startOffsetExpressionApplicable && startOffsetField.invalid)
    || (thinWallActive && thinThicknessField.invalid)
    || (draftEnabled && draftField.invalid)
    || (revolveAngleExpressionApplicable && revolveAngleField.invalid)
    || (patternSpacingExpressionApplicable && patternSpacingField.invalid)
    || (patternAngleExpressionApplicable && patternAngleField.invalid)
    || (patternSecondSpacingExpressionApplicable && patternSecondSpacingField.invalid);
  // W42 S11：存量倒角 mode 0/1/4（及未知）为诚实只读——✓/成品一律禁用，
  // 关闭出口只留取消。
  const submitDisabled = submitting || editReadOnly || !canEdit || chamferModeUnsupported
    || legacySketchReadOnly
    || v2EditBlocked || createBlocked
    || !sketchReady || !filletReady
    || !draftReady || !thinThicknessValid || !endOffsetValid || expressionFieldsInvalid
    || !loftReady || !sweepReady || booleanUpstreamMissing || mirrorUpstreamMissing
    || (mirrorChannel && mirrorScope === 'feature' && !mirrorFeatureReady)
    || (extrudeChannel && endBound === 'upToSurface' && !upToSurfaceAllowed)
    || (extrudeChannel && endBound === 'upToNext' && !upToNextAllowed)
    || (extrudeChannel && endBound === 'upToVertex' && !upToVertexAllowed)
    || mirrorPlaneLineReadOnly || mirrorFaceReadOnly || mirrorFaceMissing || mirrorFaceOwnerMismatch
    || patternUpstreamMissing
    // B6 M-A3.2a：读面刷新中（N 未知）/读面不可用（target 无从确定）禁提交；
    // 目标下拉在场时必须已有有效目标；Critical 1：边跨体/孤儿 owner 或无 owner
    // 通道（chamfer/shell）一律禁提交，绝不回落默认 target。
    || bodiesPending || bodiesReadFailed
    || filletTargetError !== undefined || unownedTargetChannel
    || (targetSelectorVisible && effectiveTargetBodyKey === '')
    // B6 M-A4.2a：body boolean 通道门禁（体不足/读面不可用/工具空/目标在工具）。
    || !booleanBodiesReady;

  // 2026-11-15 live：Onshape 标题健康态 #333，带 has-regen-error（特征不可求值/
  // 未选必填输入）时 #AA252D。空态探针对话框全为红、已选轮廓/边/面后转 #333
  // （feature-extrude-filled / chamfer-edges / shell-face / move-face-face）。
  // 我们的等价口径：可编辑但当前不可提交，或已有提交错误 → 红。
  const titleHasError = error !== undefined
    || (submitDisabled && !submitting && !editReadOnly && canEdit);

  // 预览（v1.21 起；2026-11-08 扩到 chamfer/loft/sweep/mirror/pattern）：后端影子
  // 求值（不落库）→ 前端 TileRpc 动态图形。150ms debounce + 序列号守卫；短租约
  // 预算失败只静默不出预览，不阻塞参数编辑。effect 放在派生就绪量之后，直接复用
  // 提交门口径（避免 TDZ 与两套校验漂移）。
  const [backendPreview, setBackendPreview] = React.useState<FeaturePreviewGeometryDto | undefined>(undefined);
  const previewSeqRef = React.useRef(0);
  React.useEffect(() => {
    if (previewOp === undefined) {
      setBackendPreview(undefined);
      return;
    }
    // W42 S11：不支持编辑的存量倒角模式绝不发影子预览——预览载荷按 UI 模式
    // 重建 mode 2/3，等于把原 values 静默重解释后送后端。
    if (chamferModeUnsupported) {
      setBackendPreview(undefined);
      return;
    }
    // R2-WEB：v2 编辑门在场时不得发影子预览——预览载荷同样会 strip/转发 v2。
    // R2-WEB-WRITE-CREATE：创建门 blocked（不支持类型/需要 v2 拓扑引用）时
    // 同样不出影子预览，避免对不可创建的载荷做伪预览。
    if (v2EditBlocked || createBlocked) {
      setBackendPreview(undefined);
      return;
    }
    let previewParams: FeatureParams | undefined;
    let previewFeatureType: 'fillet' | 'chamfer' | 'loft' | 'sweep' | 'mirror' | 'featureMirror' | 'pattern' | 'booleanBodies' | undefined;
    if (edgePickChannel) {
      if (filletEdges.length === 0) {
        setBackendPreview(undefined);
        return;
      }
      // ADR-0020 S4c/S7：fillet 半径 / chamfer 两值表达式求值参与后端影子
      // 预览（任一表达式无效 → 不出预览）；预览数与载荷同源。
      const radiusExpressionInUse = !chamferChannel && radiusField.expression !== undefined;
      const parsedValue = chamferChannel
        ? chamferValue1Number
        : radiusExpressionInUse
          ? (radiusField.evaluation?.ok ? radiusField.evaluation.value : Number.NaN)
          : Number(radius);
      const radiusPreviewExpression = radiusExpressionInUse && radiusField.evaluation?.ok
        ? radiusField.evaluation.expression
        : undefined;
      let parsedValue2 = parsedValue;
      let valuesValid = chamferChannel
        ? chamferValue1Valid
        : radiusExpressionInUse
          ? radiusField.evaluation?.ok === true
          : (radius.trim() !== '' && Number.isFinite(parsedValue) && parsedValue > 0);
      if (chamferChannel && chamferVariant !== 'equal') {
        parsedValue2 = chamferValue2Number;
        valuesValid = valuesValid && chamferValue2Valid;
      }
      if (!valuesValid) {
        setBackendPreview(undefined);
        return;
      }
      const edges = serializedFilletEdges;
      const storedExtra = mode === 'edit' ? (editParams ?? {}) : {};
      if (chamferChannel) {
        const chamferPreviewParams = {
          ...storedExtra,
          mode: chamferVariant === 'distanceAngle' ? 3 : 2,
          propagateSmooth,
          edges,
          values1: parsedValue,
          values2: parsedValue2,
        } as FeatureParams & { values1Expression?: string; values2Expression?: string };
        // 编辑态落库表达式不得在数值编辑后随 spread 静默残留（后端会按旧
        // 表达式重新物化，等于覆盖用户输入）。
        delete chamferPreviewParams.values1Expression;
        delete chamferPreviewParams.values2Expression;
        if (chamferVariant === 'equal') {
          // 等距离：单字段语义 → 两个键原文相同（shared 1.77 契约）。
          if (chamferValue1ExpressionSource !== undefined) {
            chamferPreviewParams.values1Expression = chamferValue1ExpressionSource;
            chamferPreviewParams.values2Expression = chamferValue1ExpressionSource;
          }
        } else {
          if (chamferValue1ExpressionSource !== undefined)
            chamferPreviewParams.values1Expression = chamferValue1ExpressionSource;
          if (chamferValue2ExpressionSource !== undefined)
            chamferPreviewParams.values2Expression = chamferValue2ExpressionSource;
        }
        previewParams = chamferPreviewParams;
      } else {
        const filletParams = {
          ...storedExtra,
          radius: parsedValue,
          propagateSmooth,
          edges,
        } as FeatureParams & { radiusExpression?: string };
        if (radiusPreviewExpression !== undefined)
          filletParams.radiusExpression = radiusPreviewExpression;
        else
          delete filletParams.radiusExpression;
        previewParams = filletParams;
      }
      previewFeatureType = chamferChannel ? 'chamfer' : 'fillet';
    } else if (loftChannel) {
      if (!loftReady) {
        setBackendPreview(undefined);
        return;
      }
      // v1.90 C3：v2 loft 预览与提交同载荷（sectionRefs，无 legacy sketchIds）；
      // v1 双草图路径逐字不变。
      previewParams = (loftV2Plan.kind === 'v2'
        ? { sectionRefs: [...loftV2Plan.sectionRefs], bodyType: 'SOLID' }
        : { sketchIds: loftSectionIds, bodyType: 'SOLID' }) as FeatureParams;
      previewFeatureType = 'loft';
    } else if (sweepChannel) {
      if (!sweepReady) {
        setBackendPreview(undefined);
        return;
      }
      // v1.90 C3：v2 侧带 profileRegionRefs/pathRefV2；v1 侧保留 legacy id 句柄
      //（混合代际合法；v2 侧绝不回退 legacy 语义）。
      previewParams = {
        profileSketchId: sweepProfileSketchId,
        pathSketchId: sweepPathSketchId,
        bodyType: 'SOLID',
        ...(sweepV2Plan.kind === 'v2'
          ? {
              ...(sweepV2Plan.profileRegionRefs === undefined
                ? {}
                : { profileRegionRefs: [...sweepV2Plan.profileRegionRefs] }),
              ...(sweepV2Plan.pathRefV2 === undefined ? {} : { pathRefV2: sweepV2Plan.pathRefV2 }),
            }
          : {}),
      } as FeatureParams;
      previewFeatureType = 'sweep';
    } else if (mirrorChannel) {
      if (mirrorScope === 'feature') {
        if (mirrorUpstreamMissing || !mirrorFeatureReady) {
          setBackendPreview(undefined);
          return;
        }
        previewParams = {
          sourceFeatureId: mirrorSourceFeatureId,
          planeLine: mirrorPlaneLineForWorldPlane(mirrorPlaneChoice as 'XY' | 'YZ' | 'XZ'),
        } as FeatureParams;
        previewFeatureType = 'featureMirror';
      } else if (mirrorUpstreamMissing || mirrorFaceReadOnly || mirrorPlaneLineReadOnly
        || mirrorFaceMissing || mirrorFaceOwnerMismatch) {
        setBackendPreview(undefined);
        return;
      } else {
        previewParams = (mirrorPlaneChoice === 'FACE'
          ? {
              faceRef: mirrorFaceRef,
              ...(v2WriteRow && storedMirrorFaceRefV2 !== undefined
                ? { faceRefV2: storedMirrorFaceRefV2 }
                : {}),
              keepOriginal: true,
            }
          : { plane: mirrorPlaneChoice, keepOriginal: true }) as FeatureParams;
        if (mirrorOperation !== 'unite') {
          (previewParams as { operation?: string }).operation = mirrorOperation;
        }
        previewFeatureType = 'mirror';
      }
    } else if (patternChannel) {
      if (patternUpstreamMissing || !patternCountValid
        || (patternKind === 'linear' ? !patternSpacingValid : !patternAngleValid)
        || (patternSecondActive && (!patternSecondCountValid || !patternSecondSpacingValid || !patternTotalCountValid))) {
        setBackendPreview(undefined);
        return;
      }
      previewParams = (patternKind === 'linear'
        ? {
            kind: 'linear',
            count: patternEffectiveCount,
            spacing: patternSpacingNumber,
            // ADR-0020 S6：表达式原文随影子求值载荷提交（后端物化同源）。
            ...(patternSpacingExpressionSource !== undefined
              ? { spacingExpression: patternSpacingExpressionSource }
              : {}),
            axis: patternAxis,
            ...(patternCenteredActive ? { centered: true } : {}),
            ...(patternOppositeDirection ? { oppositeDirection: true } : {}),
            ...(patternSecondActive
              ? {
                  secondDirection: {
                    count: patternSecondEffectiveCount,
                    spacing: patternSecondSpacingNumber,
                    axis: patternSecondAxis,
                    ...(patternSecondCenteredActive ? { centered: true } : {}),
                    // ADR-0020 S9：嵌套层表达式原文（物化 spacing 同源求值）。
                    ...(patternSecondSpacingExpressionSource !== undefined
                      ? { spacingExpression: patternSecondSpacingExpressionSource }
                      : {}),
                  },
                }
              : {}),
          }
        : {
            kind: 'circular',
            count: patternCountNumber,
            // ADR-0020 S12：angle 恒为必填物化快照（度）；表达式原文随载荷提交。
            angle: patternAngleNumber,
            ...(patternAngleExpressionSource !== undefined
              ? { angleExpression: patternAngleExpressionSource }
              : {}),
            axis: 'Z',
          }) as FeatureParams;
      previewFeatureType = 'pattern';
    } else if (booleanBodiesChannel) {
      if (!booleanBodiesReady) {
        setBackendPreview(undefined);
        return;
      }
      previewParams = {
        targets: [{ bodyKey: booleanEffectiveTargetKey }],
        tools: booleanEffectiveToolKeys.map((bodyKey) => ({ bodyKey })),
        operation: booleanOperation,
        keepTools: booleanKeepTools,
      } as FeatureParams;
      previewFeatureType = 'booleanBodies';
    } else {
      setBackendPreview(undefined);
      return;
    }
    const previewTargetBodyId = edgePickChannel
      ? filletAutomaticTargetId
      : targetSelectorVisible && effectiveTargetBodyKey !== ''
        ? effectiveTargetBodyKey
        : undefined;
    const seq = ++previewSeqRef.current;
    const timer = window.setTimeout(() => {
      // R2-WEB-WRITE / R2-WEB-WRITE-TOPOLOGY：shadow 允许 v2 影子预览（声明带
      // 新载荷 canonical digest）；enforce 同提交声明；legacy 逐字不变。
      // 创建路径同样经创建 plan（shadow 提交仍零写，仅预览可用）。
      const previewPlan = mode === 'edit' && featureId !== undefined
        ? planRpcV2Preview(
            v2Gate,
            previewParams,
            { paramsVersion, paramsDigest },
            previewFeatureType,
          )
        : createGate !== undefined
          ? planRpcV2CreatePreview(createGate, previewParams, previewFeatureType)
          : undefined;
      if (previewPlan?.kind === 'no-write') {
        setBackendPreview(undefined);
        return;
      }
      const op: FeatureOp = mode === 'edit' && featureId !== undefined
        ? {
          kind: 'updateParams',
          featureId,
          params: previewParams as FeatureParams,
          ...(previewPlan?.kind === 'legacy' || previewPlan?.kind === 'v2'
            ? previewPlan.declaration
            : {}),
        }
        : {
            kind: 'insertFeature',
            featureType: previewFeatureType as Exclude<typeof previewFeatureType, undefined>,
            params: previewParams as FeatureParams,
            ...(previewPlan?.kind === 'legacy' || previewPlan?.kind === 'v2'
              ? previewPlan.declaration
              : {}),
            ...(previewTargetBodyId !== undefined ? { targetBodyId: previewTargetBodyId } : {}),
          };
      void previewOp(op).then(
        (result) => {
          if (previewSeqRef.current !== seq) return;
          setBackendPreview(result.ok ? result.preview : undefined);
        },
        () => {
          if (previewSeqRef.current === seq) setBackendPreview(undefined);
        },
      );
    }, 150);
    return () => {
      window.clearTimeout(timer);
      if (previewSeqRef.current === seq) previewSeqRef.current += 1;
    };
  }, [v2EditBlocked, createBlocked, edgePickChannel, chamferChannel, chamferModeUnsupported, chamferVariant, chamferDistance2, chamferAngleDeg,
    loftChannel, loftReady, loftSectionIds, loftSketchIds, loftV2Plan, addLoftSection, removeLoftSection, setLoftSection,
    sweepChannel, sweepReady, sweepV2Plan, sweepProfileSketchId, sweepPathSketchId,
    mirrorChannel, mirrorScope, mirrorSourceFeatureId, mirrorFeatureReady,
    mirrorPlaneChoice, mirrorFaceRef, mirrorOperation, mirrorUpstreamMissing,
    mirrorFaceReadOnly, mirrorPlaneLineReadOnly, mirrorFaceMissing, mirrorFaceOwnerMismatch,
    patternChannel, patternKind, patternEffectiveCount, patternCountValid,
    patternSpacingNumber, patternSpacingValid, patternAngleNumber, patternAngleValid,
    patternSpacingExpressionActive, patternSpacingField, patternSpacingExpressionSource,
    patternAngleExpressionActive, patternAngleField, patternAngleExpressionSource,
    patternCenteredActive, patternAxis, patternUpstreamMissing,
    patternOppositeDirection,
    patternSecondActive, patternSecondCountValid, patternSecondSpacingValid, patternTotalCountValid,
    patternSecondEffectiveCount, patternSecondSpacingNumber, patternSecondAxis, patternSecondCenteredActive,
    patternSecondSpacingExpressionActive, patternSecondSpacingField, patternSecondSpacingExpressionSource,
    booleanBodiesChannel, booleanBodiesReady, booleanEffectiveTargetKey,
    booleanEffectiveToolKeys, booleanOperation, booleanKeepTools,
    targetSelectorVisible, effectiveTargetBodyKey,
    previewOp, filletEdges, serializedFilletEdges, radius, radiusField, chamferChannel, chamferVariant, chamferDistance2,
    chamferAngleDeg, chamferValue1Number, chamferValue1Valid, chamferValue2Number,
    chamferValue2Valid, chamferValue1ExpressionSource, chamferValue2ExpressionSource,
    propagateSmooth, filletAutomaticTargetId, mode, featureId, editParams, paramsVersion, paramsDigest,
    v2Gate, v2WriteRow, createGate, storedMirrorFaceRefV2]);

  // 快速拾取：画布选择集 → chips（按 id 去重；label 缺省回退 id）。
  const handleFastPick = React.useCallback(() => {
    if (selection.length === 0) return;
    setChips((prev) => {
      const known = new Set(prev.map((chip) => chip.id));
      const incoming = selection
        .filter((item) => !known.has(item.id))
        .map((item) => ({ id: item.id, label: item.label ?? item.id }));
      return incoming.length > 0 ? [...prev, ...incoming] : prev;
    });
  }, [selection]);

  const handleRemoveChip = React.useCallback((id: string) => {
    setChips((prev) => prev.filter((chip) => chip.id !== id));
  }, []);

  const buildResult = React.useCallback((): FeatureDialogResult => ({
    resultType,
    booleanScope,
    entities: chips,
    direction,
    startOffset,
    symmetric,
    draft,
    // M6-c T5：底部滑杆=透明度（采集对齐；预览消费挂账见文件头注）。
    transparency,
    // M6-b T6：仅 fillet 通道携带已拾边集（其余通道键缺省——既有钉形载荷不破）。
    ...(edgePickChannel ? { filletEdges } : {}),
    // B6 M-A3.2a：extrude 结构键回传（仅 true 时携带；edit 模式=落库落值回显）。
    ...(newBodyVisible && effectiveNewBody ? { newBody: true } : {}),
  }), [resultType, booleanScope, chips, direction, startOffset, startOffsetEnabled, symmetric, draft, transparency, edgePickChannel, filletEdges, newBodyVisible, effectiveNewBody]);

  /**
   * 确认出口：new + applyOp 在场 → insertFeature 直提交（拉伸闭环）；否则
   * 纯 onConfirm 回传（壳期/edit 模式语义）。成功 → toast + onConfirm（宿主
   * closeDialog）；失败/校验不过 → 就地 Alert，对话框不关闭。
   */
  const handleConfirm = React.useCallback(() => {
    // R2-WEB P0：v2 编辑门必须位于**所有确认出口**（✓、字段 Enter/onEnter、
    // useDialogCommandHandler 画布右键确认）的第一道守卫——否则 fillet/chamfer/
    // mirror 会静默 strip v2、extrude/revolve 会转发 stale v2。命中即稳定错误、
    // 零 applyOp/零写，绝不继续构造载荷。
    if (v2EditBlocked) {
      setError(paramsIdentityError ?? (v2EditIssue === undefined
        ? t('partStudio.rpcV2.editBlocked')
        : t('partStudio.rpcV2.invalid', { code: v2EditIssue.code, path: v2EditIssue.path })));
      return;
    }
    // R2-WEB-WRITE-CREATE：创建门 blocked（不支持类型/需要 v2 拓扑引用）必须
    // 位于所有确认出口（✓/Enter/右键命令）的第一道守卫——稳定诊断、零 applyOp。
    if (createBlocked) {
      setError(createIssue === undefined
        ? t('partStudio.rpcV2.createBlocked')
        : formatRpcV2WriteIssue(createIssue));
      return;
    }
    // shadow：v2 校验/预览可用，但提交为显式 no-op（稳定诊断、零 applyOp）。
    if (v2Gate.kind === 'v2-shadow' || createShadow) {
      setError(t('partStudio.rpcV2.shadowNoWrite'));
      return;
    }
    if (submitting || !canEdit) return; // 禁重入 + 只读写门禁（B2：readonly 不进租约环）
    if (editReadOnly) return; // 结构键不可变类型只读（✓ 已禁用，防御兜底）
    // W42 S11：存量倒角 mode 0/1/4（及未知）只读——绝不把 values 重映射成
    // mode 2/3 提交（✓ 已禁用，此为防御兜底）。
    if (chamferModeUnsupported) return;
    // featureMirror 特征作用域覆盖提交类型；其余保持 effectiveFeatureType
    // （booleanAdd/Subtract 的 booleanScope 映射在此生效）。
    const submittedFeatureType = mirrorChannel && mirrorScope === 'feature' ? 'featureMirror' : effectiveFeatureType;
    const canSubmit = applyOp !== undefined && submittedFeatureType !== undefined && !legacySketchReadOnly
      && (mode === 'new' || (mode === 'edit' && featureId !== undefined));
    if (!canSubmit) {
      onConfirm?.(buildResult());
      return;
    }
    // C3 v1.90 extrude upToVertex（default off）：落库 v2 引用非法/stale/身份
    // 矛盾，或当前 v2 目标选择不可解析 → fail-closed 零 applyOp（精确稳定码）。
    if (storedV2EndVertexIssue !== undefined) {
      setError(`${storedV2EndVertexIssue.code}: ${storedV2EndVertexIssue.message}`);
      return;
    }
    if (upToVertexActive && v2EndVertexIssue !== undefined) {
      setError(`${v2EndVertexIssue.code}: ${v2EndVertexIssue.message}`);
      return;
    }
    if (v2EndVertexActive && v2EndVertexPlan?.kind === 'invalid') {
      setError(`${v2EndVertexPlan.issue.code}: ${v2EndVertexPlan.issue.message}`);
      return;
    }
    if (sketchChannel && !sketchReady) return; // 草图通道门禁（✓ 已禁用，此为防御兜底）
    // v1.90 C3：v2 面域选择 → 精确 RegionRefV2 载荷（全部 pin 取自当前 output
    // 视图的 scope/revision/designHash/signature；绝不用 legacy 数字下标）。
    // 选择为空/越界/pin 变化后清空 → 本地稳定拒绝，零 applyOp。
    let v2RegionRefsPayload: readonly RegionRefV2[] | undefined;
    let v2AxisRefPayload: RevolveAxisRefV2 | undefined;
    if (v2OutputActive && sketchV2Output !== undefined && !v2OutputBlocksSketchSubmit) {
      const builtRefs = sketchV2RegionRefsFromView(sketchV2Output, selectedRegions);
      if (builtRefs.kind !== 'ready') {
        setError(`${builtRefs.issue.code}: ${builtRefs.issue.message}`);
        return;
      }
      v2RegionRefsPayload = builtRefs.regionRefs;
      // v1.90 C3 revolve：v2 轴 → `{sketchId: canonical output sketchId,
      // entityId: 选中的稳定 line entityId}`；未选/未知/数字 id 本地拒绝。
      if (revolveChannel) {
        const builtAxis = sketchV2AxisRefFromView(sketchV2Output, selectedV2AxisEntityId);
        if (builtAxis.kind !== 'ready') {
          setError(`${builtAxis.issue.code}: ${builtAxis.issue.message}`);
          return;
        }
        v2AxisRefPayload = builtAxis.axisRef;
      }
    }
    // 防御兜底：v2 revolve 的轴/面域载荷任一缺失绝不发 op（sketchReady 已前置）。
    if (v2OutputActive && revolveChannel
      && (v2RegionRefsPayload === undefined || v2AxisRefPayload === undefined)) {
      setError(t('partStudio.featureDialog.axisRequired'));
      return;
    }
    if (draftEnabled && !draftReady) return; // 拔模角门禁（✓ 已禁用，防御兜底）
    if (thinWallActive && !thinThicknessValid) {
      setError(t('partStudio.featureDialog.thinThicknessInvalid'));
      return;
    }
    if (edgePickChannel && !filletReady) return; // 边拾取通道门禁（空边集/拾取中——防御兜底）
    if (loftChannel && !loftReady) {
      // v2 放样：探测失败/混合代际/缺面域选择 → 稳定诊断就地呈现、零 applyOp。
      if (loftV2Plan.kind === 'blocked') {
        setError(`${loftV2Plan.issue.code}: ${loftV2Plan.issue.message}`);
      }
      return;
    }
    if (sweepChannel && !sweepReady) {
      if (sweepV2Plan.kind === 'blocked') {
        setError(`${sweepV2Plan.issue.code}: ${sweepV2Plan.issue.message}`);
      }
      return;
    }
    if (booleanUpstreamMissing) return; // 布尔上游门禁（无实体——✓ 已禁用，防御兜底）
    if (mirrorUpstreamMissing) return; // mirror 上游门禁（无实体可镜像——✓ 已禁用，防御兜底）
    if (mirrorChannel && mirrorScope === 'feature' && !mirrorFeatureReady) return; // 特征镜像缺源/面平面
    if (extrudeChannel && endBound === 'upToSurface' && !upToSurfaceAllowed) return; // upToSurface 缺目标面/多选面
    if (extrudeChannel && endBound === 'upToNext' && !upToNextAllowed) return; // upToNext 无上游/薄壁互斥
    if (extrudeChannel && endBound === 'upToVertex' && !upToVertexAllowed) {
      setError(t('partStudio.featureDialog.endVertexRequired'));
      return;
    }
    if (extrudeChannel && effectiveEndBound === 'upToSurface' && endOffsetEnabled
      && (endOffset.trim() === '' || !Number.isFinite(endOffsetNumber) || endOffsetNumber <= 0)) {
      setError(t('partStudio.featureDialog.endOffsetInvalid'));
      return;
    }
    if (patternUpstreamMissing) return; // pattern 上游门禁（无实体可阵列——✓ 已禁用，防御兜底）
    if (booleanBodiesChannel && !booleanBodiesReady) return; // 体布尔通道门禁（体不足/工具空/目标在工具——防御兜底）
    // B6 M-A3.2a：读面刷新中（N 未知）不派发；N>1 目标必选（禁止无 target 的 regular insert）。
    if (bodiesPending || bodiesReadFailed) return;
    if (filletTargetError !== undefined || unownedTargetChannel) return;
    if (targetSelectorVisible && effectiveTargetBodyKey === '') return;
    // ADR-0020 S4c：S4c 表达式字段无效时 ✓ 已禁用；Enter 等程序化出口仍防御兜底。
    // P2.1（review）：错误面取**首个无效字段**的具体求值错误（变量量纲/角度域/
    // shared 消息），不再一律落到通用文案；字段侧另有 aria-describedby 可见 note。
    if (expressionFieldsInvalid) {
      const message = (() => {
        if (radiusExpressionApplicable && radiusField.invalid)
          return radiusField.evaluation !== undefined && !radiusField.evaluation.ok
            ? expressionFieldMessage(radiusField.evaluation.error, 'length', t)
            : undefined;
        if (secondDirectionExpressionApplicable && secondDirectionField.invalid)
          return secondDirectionField.evaluation !== undefined && !secondDirectionField.evaluation.ok
            ? expressionFieldMessage(secondDirectionField.evaluation.error, 'length', t)
            : undefined;
        if (startOffsetExpressionApplicable && startOffsetField.invalid)
          return startOffsetField.evaluation !== undefined && !startOffsetField.evaluation.ok
            ? expressionFieldMessage(startOffsetField.evaluation.error, 'signedLength', t)
            : undefined;
        if (thinWallActive && thinThicknessField.invalid)
          return thinThicknessField.evaluation !== undefined && !thinThicknessField.evaluation.ok
            ? expressionFieldMessage(thinThicknessField.evaluation.error, 'length', t)
            : undefined;
        if (draftEnabled && draftField.invalid)
          return draftField.evaluation !== undefined && !draftField.evaluation.ok
            ? expressionFieldMessage(draftField.evaluation.error, 'angleDeg', t)
            : undefined;
        if (revolveAngleExpressionApplicable && revolveAngleField.invalid)
          return revolveAngleField.evaluation !== undefined && !revolveAngleField.evaluation.ok
            ? expressionFieldMessage(revolveAngleField.evaluation.error, 'angleRadFromDeg', t)
            : undefined;
        if (patternSpacingExpressionApplicable && patternSpacingField.invalid)
          return patternSpacingField.evaluation !== undefined && !patternSpacingField.evaluation.ok
            ? expressionFieldMessage(patternSpacingField.evaluation.error, 'length', t, {
              variableTypeField: t('partStudio.featureDialog.patternSpacingField'),
            })
            : undefined;
        if (patternAngleExpressionApplicable && patternAngleField.invalid)
          return patternAngleField.evaluation !== undefined && !patternAngleField.evaluation.ok
            ? expressionFieldMessage(patternAngleField.evaluation.error, 'angleDeg', t, {
              variableTypeField: t('partStudio.featureDialog.patternAngleField'),
            })
            : undefined;
        if (patternSecondSpacingExpressionApplicable && patternSecondSpacingField.invalid)
          return patternSecondSpacingField.evaluation !== undefined && !patternSecondSpacingField.evaluation.ok
            ? expressionFieldMessage(patternSecondSpacingField.evaluation.error, 'length', t, {
              variableTypeField: t('partStudio.featureDialog.patternSecondSpacingField'),
            })
            : undefined;
        return undefined;
      })();
      setError(message ?? t('partStudio.featureDialog.expressionInvalidValue'));
      return;
    }
    // B5 pattern 参数校验：按当前形态给具体文案（count/spacing/angle——与服务端 zod 同域）。
    if (patternChannel) {
      if (!patternCountValid) {
        setError(t(patternCenteredActive
          ? 'partStudio.featureDialog.patternCountCenteredInvalid'
          : 'partStudio.featureDialog.patternCountInvalid'));
        return;
      }
      if (patternKind === 'linear' && !patternSpacingValid) {
        setError(t('partStudio.featureDialog.patternSpacingInvalid'));
        return;
      }
      if (patternKind === 'circular' && !patternAngleValid) {
        setError(t('partStudio.featureDialog.patternAngleInvalid'));
        return;
      }
      if (patternSecondActive) {
        if (!patternSecondCountValid) {
          setError(t(patternSecondCenteredActive
            ? 'partStudio.featureDialog.patternSecondCountCenteredInvalid'
            : 'partStudio.featureDialog.patternSecondCountInvalid'));
          return;
        }
        if (!patternSecondSpacingValid) {
          setError(t('partStudio.featureDialog.patternSecondSpacingInvalid'));
          return;
        }
        if (patternCountValid && patternTotalCount > 1000) {
          setError(t('partStudio.featureDialog.patternTotalCountInvalid'));
          return;
        }
      }
    }
    // 距离校验（extrude/通用路径；revolve/fillet/loft/sweep/mirror/pattern 无距离量——旋转角即参数/
    // 半径即参数/放样无扫掠距离/扫掠无扫掠距离/镜像无距离/阵列无距离，输入已隐藏）。
    // ADR-0020 S4b：拉伸深度支持表达式（仅 blind）——表达式错误就地呈现 + 不提交
    // （产品一体化提交：一次 ✓ 校验并提交，不引入 live 的两击归一化中间态）。
    let parsedDistance = 0;
    let parsedDistanceExpression: string | undefined;
    if (!revolveChannel && !edgePickChannel && !loftChannel && !sweepChannel && !mirrorChannel
      && !patternChannel && !booleanBodiesChannel) {
      if (depthExpressionActive) {
        if (effectiveEndBound !== 'blind') {
          // 非 blind 终止条件：清除/拒收表达式（shared 1.73 后端同样显式拒收）；
          // 深度框已禁用，数值仅满足形态校验（服务端忽略）。
          parsedDistance = Number(distance);
          if (!Number.isFinite(parsedDistance) || parsedDistance <= 0) parsedDistance = 1;
        } else if (depthEvaluation === undefined || !depthEvaluation.ok) {
          const code = depthEvaluation?.error.code;
          // S4b 既有手感：空/非正数/非有限仍是「拉伸距离」文案；表达式/量纲/
          // 变量表错误走表达式错误面（shared 消息或 i18n 模板）。
          const message = depthEvaluation === undefined
            || code === 'empty' || code === 'invalidValue' || code === 'invalidAngle'
            ? t('partStudio.featureDialog.distanceInvalid')
            : expressionFieldMessage(depthEvaluation.error, 'length', t, {
              variableTypeField: t('partStudio.featureDialog.depthField'),
            });
          depthSubmitErrorRef.current = message;
          setError(message);
          return;
        } else {
          parsedDistance = depthEvaluation.value;
          // 表达式原文（设计意图）随载荷提交；纯数字不携带本键。
          parsedDistanceExpression = depthEvaluation.expression;
        }
      } else {
        parsedDistance = Number(distance);
        if (effectiveEndBound === 'throughAll' || effectiveEndBound === 'upToSurface'
          || effectiveEndBound === 'upToNext') {
          // ExtrudeParams.distance 契约仍要求正数（throughAll/upToSurface/upToNext 服务端忽略该值）；
          // 输入框已禁用，保留当前有效值，缺省回落到 1（仅满足形态校验）。
          if (!Number.isFinite(parsedDistance) || parsedDistance <= 0) parsedDistance = 1;
        } else if (distance.trim() === '' || !Number.isFinite(parsedDistance) || parsedDistance <= 0) {
          setError(t('partStudio.featureDialog.distanceInvalid'));
          return;
        }
      }
    }
    // 半径校验（M6-b T6 fillet 通道）：内部米制直传（单位换算在显示层——
    // architecture.md §四；缺省 5 与 Onshape 采集默认同量级）。
    let parsedRadius = 0;
    let parsedRadiusExpression: string | undefined;
    let parsedChamferValue2 = 0;
    let parsedChamferValue1Expression: string | undefined;
    let parsedChamferValue2Expression: string | undefined;
    if (edgePickChannel) {
      // ADR-0020 S7：倒角值 1（三模式均为 length）表达式——求值数进 values1；
      // 原文进 values1Expression（等距离同时写 values2Expression，原文相同）。
      // 无效表达式已由 ✓ 禁用前置拦截，这里防御兜底。
      if (chamferChannel && chamferValue1ExpressionActive) {
        if (!chamferValue1Field.evaluation?.ok) {
          setError(chamferValue1Field.evaluation === undefined
            ? t('partStudio.featureDialog.chamferDistanceInvalid')
            : expressionFieldMessage(chamferValue1Field.evaluation.error, 'length', t, {
              variableTypeField: t('partStudio.featureDialog.chamferDistance1Field'),
            }));
          return;
        }
        parsedRadius = chamferValue1Field.evaluation.value;
        parsedChamferValue1Expression = chamferValue1Field.evaluation.expression;
      } else if (radiusExpressionApplicable && radiusField.expression !== undefined) {
        // ADR-0020 S4c：fillet 半径表达式——求值数进 radius，原文进 radiusExpression。
        if (!radiusField.evaluation?.ok) {
          setError(radiusField.evaluation === undefined
            ? t('partStudio.featureDialog.radiusInvalid')
            : expressionFieldMessage(radiusField.evaluation.error, 'length', t));
          return;
        }
        parsedRadius = radiusField.evaluation.value;
        parsedRadiusExpression = radiusField.evaluation.expression;
      } else {
        parsedRadius = Number(radius);
        if (radius.trim() === '' || !Number.isFinite(parsedRadius) || parsedRadius <= 0) {
          setError(t(chamferChannel
            ? 'partStudio.featureDialog.chamferDistanceInvalid'
            : 'partStudio.featureDialog.radiusInvalid'));
          return;
        }
      }
      if (chamferChannel) {
        if (chamferVariant === 'twoDistances' || chamferVariant === 'distanceAngle') {
          if (chamferValue2ExpressionActive) {
            if (!chamferValue2Field.evaluation?.ok) {
              const fallback = chamferVariant === 'distanceAngle'
                ? t('partStudio.featureDialog.chamferAngleInvalid')
                : t('partStudio.featureDialog.chamferDistance2Invalid');
              setError(chamferValue2Field.evaluation === undefined
                ? fallback
                : expressionFieldMessage(
                  chamferValue2Field.evaluation.error,
                  chamferValue2ExpressionKind,
                  t,
                  {
                    variableTypeField: t(chamferVariant === 'distanceAngle'
                      ? 'partStudio.featureDialog.chamferAngleField'
                      : 'partStudio.featureDialog.chamferDistance2Field'),
                  },
                ));
              return;
            }
            // mode 2 → mm；mode 3 → 求值器已把度换算为契约弧度。
            parsedChamferValue2 = chamferValue2Field.evaluation.value;
            parsedChamferValue2Expression = chamferValue2Field.evaluation.expression;
          } else if (chamferVariant === 'twoDistances') {
            parsedChamferValue2 = Number(chamferDistance2);
            if (chamferDistance2.trim() === ''
              || !Number.isFinite(parsedChamferValue2)
              || parsedChamferValue2 <= 0) {
              setError(t('partStudio.featureDialog.chamferDistance2Invalid'));
              return;
            }
          } else {
            const degrees = Number(chamferAngleDeg);
            if (chamferAngleDeg.trim() === ''
              || !Number.isFinite(degrees)
              || degrees <= 0
              || degrees >= 180) {
              setError(t('partStudio.featureDialog.chamferAngleInvalid'));
              return;
            }
            parsedChamferValue2 = (degrees * Math.PI) / 180;
          }
        } else {
          // 等距离：单字段语义——两个值求值相同，两个 expression 原文相同。
          parsedChamferValue2 = parsedRadius;
          parsedChamferValue2Expression = parsedChamferValue1Expression;
        }
      }
    }
    // 角度校验与换算（M6-b T4 revolve 且非全周）：UI 度制（用户面单位裁决）→
    // 载荷弧度制（shared RevolveParams.angle 契约 (0, 2π]，度制域 (0, 360]）；
    // 180° → Math.PI 的 π 精度由单测钉死。fullRevolve=true 时不带 angle 键。
    let angleRadians: number | undefined;
    let parsedAngleExpression: string | undefined;
    if (revolveChannel && !fullRevolve) {
      // ADR-0020 S4c：旋转角表达式按度求值，载荷 angle 仍为契约弧度。
      if (revolveAngleField.expression !== undefined) {
        if (!revolveAngleField.evaluation?.ok) {
          setError(revolveAngleField.evaluation === undefined
            ? t('partStudio.featureDialog.angleInvalid')
            : expressionFieldMessage(revolveAngleField.evaluation.error, 'angleRadFromDeg', t));
          return;
        }
        angleRadians = revolveAngleField.evaluation.value;
        parsedAngleExpression = revolveAngleField.evaluation.expression;
      } else {
        const degrees = Number(angleDegrees);
        if (angleDegrees.trim() === '' || !Number.isFinite(degrees) || degrees <= 0 || degrees > 360) {
          setError(t('partStudio.featureDialog.angleInvalid'));
          return;
        }
        angleRadians = (degrees * Math.PI) / 180;
      }
    }
    // v1.24 secondDirection：blind 必须有正距离；symmetric 与第二方向互斥
    //（UI 勾选对称时自动关掉第二方向，这里防御兜底）。
    // ADR-0020 S4c：第二方向深度表达式仅 blind 合法（后端复核后收紧）；
    // throughAll 时组件已被判不适用并清除表达式，载荷也不携带该键。
    let parsedSecondDistance = 0;
    let parsedSecondDirectionExpression: string | undefined;
    if (extrudeChannel && secondDirectionEnabled && !symmetric) {
      if (secondDirectionEndBound === 'blind') {
        if (secondDirectionField.expression !== undefined) {
          if (!secondDirectionField.evaluation?.ok) {
            setError(secondDirectionField.evaluation === undefined
              ? t('partStudio.featureDialog.secondDirectionDepthInvalid')
              : expressionFieldMessage(secondDirectionField.evaluation.error, 'length', t));
            return;
          }
          parsedSecondDistance = secondDirectionField.evaluation.value;
          parsedSecondDirectionExpression = secondDirectionField.evaluation.expression;
        } else {
          parsedSecondDistance = Number(secondDirectionDepth);
          if (secondDirectionDepth.trim() === ''
            || !Number.isFinite(parsedSecondDistance)
            || parsedSecondDistance <= 0) {
            setError(t('partStudio.featureDialog.secondDirectionDepthInvalid'));
            return;
          }
        }
      }
    }
    // ADR-0020 S4c：其余表达式字段的值（无效已被 submitDisabled 前置拦截）。
    const startOffsetExpressionValue = startOffsetExpressionApplicable
      && startOffsetField.expression !== undefined
      && startOffsetField.evaluation?.ok
      ? startOffsetField.evaluation.value
      : undefined;
    const startOffsetExpressionSource = startOffsetExpressionApplicable
      && startOffsetField.expression !== undefined
      && startOffsetField.evaluation?.ok
      ? startOffsetField.evaluation.expression
      : undefined;
    const thinThicknessExpressionSource = thinThicknessExpressionActive
      && thinThicknessField.evaluation?.ok
      ? thinThicknessField.evaluation.expression
      : undefined;
    const draftAngleExpressionSource = draftExpressionActive && draftField.evaluation?.ok
      ? draftField.evaluation.expression
      : undefined;
    // Critical 1：fillet 的 target 只来自拾取边父体（N>1）；其余通道来自手动下拉。
    const opTargetBodyId = edgePickChannel
      ? filletAutomaticTargetId
      : targetSelectorVisible && effectiveTargetBodyKey !== ''
        ? effectiveTargetBodyKey
        : undefined;
    // v1.90 C3：v2 计划未落定（探测中/blocked）绝不构造载荷（ready 门已前置；
    // 防御兜底保证 pending 永不按 legacy sketchIds/legacy 语义发 op）。
    if (loftChannel && (loftV2Plan.kind === 'pending' || loftV2Plan.kind === 'blocked')) return;
    if (sweepChannel && (sweepV2Plan.kind === 'pending' || sweepV2Plan.kind === 'blocked')) return;
    setError(undefined);
    setSubmitting(true);
    void (async () => {
      let result: FeatureOpResult;
      // 新建/编辑共用参数构造（编辑时下方再与落库 params 合并）。
      const paramsPayload: FeatureParams = (
          // M6-a T6：extrude 走草图通道——{sketchId} 草图寻址 + 空 profile
          //（shared 互斥语义：sketchId 在场时 profile 须空数组，后端
          // sketchRegionsFrom 按面域数组产轮廓）。M7 v1.10：布尔草图驱动独立
          // 分支见下方 booleanChannel（{sketchId, distance, regions, operation}，
          // 无 profile 键）；revolve/fillet 各有独立构造器。
          // M6-c T3：面域寻址升级——regions 多选数组直出（缺省 [0]=最大面域；
          // 不再发 regionIndex——shared v1.8 起该键 @deprecated，服务端 zod 与
          // regions 互斥拒收，同给两键即拒）。
          // M6-b T4 / v1.30：revolve 分支独立构造器——{sketchId, regions,
          // axis, fullRevolve, angle?}（shared 1.30.0 RevolveParams；逐域旋转并
          // Unite；不再发 deprecated regionIndex；symmetric 等 extrude 扩展不适用）。
          // M6-b T6：fillet 分支独立构造器——{radius, propagateSmooth,
          // edges:[{edge:{nodeId,entityId}}...]}（边自身持久 id 透传，shared v1.9
          // M6-d 纯换契约；无 profile/distance 语义）。
          patternChannel
            ? (patternKind === 'linear'
                ? {
                    // B5 pattern（shared v1.14 PatternParams）：PART/body 线性阵列——
                    // count 含原件 + spacing>0 + 世界轴。无 angle 键（两形态键集互斥）。
                    kind: 'linear' as const,
                    count: patternEffectiveCount,
                    // ADR-0020 S6：spacing 恒为必填物化快照；表达式原文随载荷
                    // 提交（纯数值/未触碰的纯数值路径不带本键）。
                    spacing: patternSpacingNumber,
                    ...(patternSpacingExpressionSource !== undefined
                      ? { spacingExpression: patternSpacingExpressionSource }
                      : {}),
                    axis: patternAxis,
                    // v1.49（ADR-0007 切片 6）：居中线性阵列——count 为总实例数
                    // 2N−1（奇数、seed 居中）；非居中不发该键（旧载荷兼容）。
                    ...(patternCentered ? { centered: true } : {}),
                    // v1.63（ADR-0007 切片 14）：第一方向反向（仅 linear）。
                    ...(patternOppositeDirection ? { oppositeDirection: true } : {}),
                    // v1.62（ADR-0007 切片 13）：第二方向网格（仅 linear）。
                    ...(patternSecondActive
                      ? {
                          secondDirection: {
                            count: patternSecondEffectiveCount,
                            spacing: patternSecondSpacingNumber,
                            axis: patternSecondAxis,
                            ...(patternSecondCentered ? { centered: true } : {}),
                            // ADR-0020 S9：仅第二方向对象内携带表达式原文
                            // （与第一方向顶层同名键分层，不串层）。
                            ...(patternSecondSpacingExpressionSource !== undefined
                              ? { spacingExpression: patternSecondSpacingExpressionSource }
                              : {}),
                          },
                        }
                      : {}),
                  }
                : {
                    // 环形阵列：绕世界 Z 过原点；axis 恒 'Z'（UI 锁定 + 服务端 zod 同口径）。
                    // angle 度制 (0,360]；实例角度=k*step（360→angle/count；部分角→
                    // angle/(count-1)，首末夹总角）。无 spacing 键。
                    kind: 'circular' as const,
                    count: patternCountNumber,
                    // ADR-0020 S12：angle 恒为必填物化快照（度制，angleDeg 直接
                    // 物化）；表达式原文随载荷提交（仅 circular）。
                    angle: patternAngleNumber,
                    ...(patternAngleExpressionSource !== undefined
                      ? { angleExpression: patternAngleExpressionSource }
                      : {}),
                    axis: 'Z' as const,
                  })
            : mirrorChannel
            ? {
                // B4 mirror（shared v1.13/v1.41/v1.48 MirrorParams）：世界平面三选一或
                // faceRef（选中的面），keepOriginal 恒 true；v1.48 起 operation 表达
                // 加入(缺省)/移除/相交（新建=独立体依赖多体输出，不在本切片）。
                // 2026-11-08：特征作用域 → featureMirror（源特征增量 + 世界 planeLine）；
                // 面镜像作用域产品尚无 face→planeLine 解析，UI 不提供。
                ...(mirrorScope === 'feature'
                  ? {
                      sourceFeatureId: mirrorSourceFeatureId,
                      planeLine: mirrorPlaneLineForWorldPlane(mirrorPlaneChoice as 'XY' | 'YZ' | 'XZ'),
                    }
                  : mirrorPlaneChoice === 'FACE'
                    ? {
                        faceRef: mirrorFaceRef!,
                        ...(v2WriteRow && storedMirrorFaceRefV2 !== undefined
                          ? { faceRefV2: storedMirrorFaceRefV2 }
                          : {}),
                        keepOriginal: true,
                      }
                    : { plane: mirrorPlaneChoice, keepOriginal: true }),
                ...(mirrorScope === 'body' && mirrorOperation !== 'unite'
                  ? { operation: mirrorOperation }
                  : {}),
              }
            : sweepChannel
            ? {
                // B3 sweep（shared v1.12 SweepParams）：轮廓草图 + 路径草图 + 实体类型。
                // 无 distance/profile/twist/scale/lock/guides 键（首版范围裁决）。
                // v1.90 C3：任一侧 v2 → 该侧带 profileRegionRefs/pathRefV2（v2 侧
                // 绝不回退 legacy 解算）；legacy profileSketchId/pathSketchId 仍是
                // 共享 validator 要求的过渡句柄。
                profileSketchId: sweepProfileSketchId,
                pathSketchId: sweepPathSketchId,
                bodyType: 'SOLID',
                ...(sweepV2Plan.kind === 'v2'
                  ? {
                      ...(sweepV2Plan.profileRegionRefs === undefined
                        ? {}
                        : { profileRegionRefs: [...sweepV2Plan.profileRegionRefs] }),
                      ...(sweepV2Plan.pathRefV2 === undefined
                        ? {}
                        : { pathRefV2: sweepV2Plan.pathRefV2 }),
                    }
                  : {}),
              }
            : loftChannel
            ? (loftV2Plan.kind === 'v2'
                ? {
                    // v1.90 C3 loft：有序全 pin sectionRefs；**不携带 legacy
                    // sketchIds**（shared 恰一/互斥；绝不混发）。
                    sectionRefs: [...loftV2Plan.sectionRefs],
                    bodyType: 'SOLID' as const,
                  }
                : {
                    // B2 loft（shared v1.69 LoftParams）：≥2 截面草图有序数组 +
                    // 实体类型。v1 双草图路径逐字不变。
                    sketchIds: loftSectionIds,
                    bodyType: 'SOLID' as const,
                  })
            : chamferChannel
            ? {
                // RW2-T6 后端 ChamferParams；Slice 1b：等距/双距离用 mode=2，
                // 距离-角度用 mode=3（values2 为弧度）。
                mode: chamferVariant === 'distanceAngle' ? 3 : 2,
                propagateSmooth,
                edges: serializedFilletEdges,
                values1: parsedRadius,
                values2: parsedChamferValue2,
                // ADR-0020 S7：表达式设计意图（纯数值不携带本键；等距离由
                // 上方把同一原文写入两个键）。
                ...(parsedChamferValue1Expression !== undefined
                  ? { values1Expression: parsedChamferValue1Expression }
                  : {}),
                ...(parsedChamferValue2Expression !== undefined
                  ? { values2Expression: parsedChamferValue2Expression }
                  : {}),
              }
            : filletChannel
            ? {
                radius: parsedRadius,
                // ADR-0020 S4c：表达式设计意图（纯数值不携带本键）。
                ...(parsedRadiusExpression !== undefined
                  ? { radiusExpression: parsedRadiusExpression }
                  : {}),
                propagateSmooth,
                edges: serializedFilletEdges,
              }
            : revolveChannel
            ? {
                // 注：不带 profile 键（RevolveParams 契约无此字段；后端 zod 会剥离——
                // B5 起 PatternParams 也带 axis，三元上下文按 axis 收窄后该冗余键触发
                // 过配检查，顺带对齐契约）。
                sketchId: selectedSketchId,
                // v1.90 C3：v2 行只发 RegionRefV2 + axisRefV2（canonical
                // sketchId/entityId；与 legacy axis/regions 恰一，绝不混发）。
                // v1 行逐字不变：regions 多面域 + 数字 axis.sketchEntityId。
                ...(v2OutputActive
                  ? {
                      regionRefs: [...v2RegionRefsPayload!],
                      axisRefV2: v2AxisRefPayload!,
                    }
                  : {
                      regions: [...selectedRegions],
                      axis: { sketchEntityId: selectedAxisId! },
                    }),
                fullRevolve,
                ...(angleRadians !== undefined ? { angle: angleRadians } : {}),
                // ADR-0020 S4c：角度表达式（度书写；物化 angle 保持弧度）。
                ...(parsedAngleExpression !== undefined
                  ? { angleExpression: parsedAngleExpression }
                  : {}),
                // v1.19：特征内 ADD（同一旋转特征，不拆 booleanAdd 行）+ 显式合并范围。
                ...(nativeOperation ? { operation: nativeOperation } : {}),
                ...(mergeScopeBodies ? { mergeScope: mergeScopeBodies } : {}),
              }
            // B6 M-A4.2a：body boolean（shared 1.16 BooleanBodiesParams）——
            // target/tools 均为 BodyRef（bodyKey=getBodies[].bodyKey）；target 恰 1、
            // tools ≥1 且与 target 互斥（booleanBodiesReady 已前置）；keepTools 显式
            // 布尔（false=成功后工具被消费）。目标只经 params.targets——op 层不带
            // targetBodyId（M4.1 planBooleanInsert：params 唯一真源，不一致值被拒）。
            : booleanBodiesChannel
            ? {
                targets: [{ bodyKey: booleanEffectiveTargetKey }],
                tools: booleanEffectiveToolKeys.map((bodyKey) => ({ bodyKey })),
                operation: booleanOperation,
                keepTools: booleanKeepTools,
              }
            // M7 v1.10：草图驱动布尔（shared BooleanParams）——operation 由映射后的类型名
            // 唯一决定（booleanAdd⇔unite / booleanSubtract⇔subtract，服务端 zod 一致性拒收）；
            // 无 profile 键（与内联 profile 旧路径互斥）；面域多选语义与 extrude 同锚。
            // symmetric 不适用（BooleanParams 无该键，工具体沿草图法向单向扫掠）。
            : booleanChannel
            ? {
                sketchId: selectedSketchId,
                distance: parsedDistance,
                // C3-W15：v2 面域选择不走 legacy 下标；v1.90 C3 起草图驱动布尔与
                // extrude 共用同一 RegionRefV2 契约（同一 materializer/失败码）。
                ...(v2OutputActive ? {} : { regions: [...selectedRegions] }),
                ...(v2RegionRefsPayload !== undefined
                  ? { regionRefs: [...v2RegionRefsPayload] }
                  : {}),
                operation: effectiveFeatureType === 'booleanAdd' ? 'unite' : 'subtract',
              }
            : sketchChannel
              ? {
                  profile: [],
                  distance: parsedDistance,
                  sketchId: selectedSketchId,
                  // C3-W15：v2 面域选择不走 legacy 面积下标（不把 output 的
                  // signature 顺序伪造成 legacy 下标）。
                  ...(v2OutputActive ? {} : { regions: [...selectedRegions] }),
                  // v1.90 C3：v2 行提交精确 RegionRefV2（output.scope + 全 pins；
                  // 与 legacy regions/regionIndex 互斥；缺省语义不变=全选）。
                  ...(v2RegionRefsPayload !== undefined
                    ? { regionRefs: [...v2RegionRefsPayload] }
                    : {}),
                  // M6-b T3 契约（shared v1.7 ExtrudeParams.symmetric）落地后的
                  // T4-minor 接线收口：对称复选勾选才带键（缺省省略=载荷向后
                  // 兼容，既有钉形测试不破）。
                  ...(symmetric ? { symmetric: true } : {}),
                  // ADR-0020 S4b：表达式 → {distance: 求值, distanceExpression: 原文}
                  // （后端在写边界权威求值并物化 distance；纯数字不携带本键）。
                  ...(parsedDistanceExpression !== undefined
                    ? { distanceExpression: parsedDistanceExpression }
                    : {}),
                  // v1.51（ADR-0005 Phase 4）：拔模角/反向。仅 sketchId 模式（本通道），
                  // 与服务端盲孔+非对称互斥规则一致。
                  ...(draftEnabled
                    ? {
                      draftAngleDeg: draftAngleNumber,
                      // ADR-0020 S4c：拔模角表达式（度书写）。
                      ...(draftAngleExpressionSource !== undefined
                        ? { draftAngleExpression: draftAngleExpressionSource }
                        : {}),
                      ...(draftPullDirection ? { draftPullDirection: true } : {}),
                    }
                    : {}),
                  // v1.53：薄壁结果体 + 厚度；v1.55：中间平面（厚度向两侧各半）。
                  ...(thinWallActive
                    ? {
                      bodyType: 'THIN' as const,
                      thinThicknessMm: thinThicknessNumber,
                      // ADR-0020 S4c：薄壁厚度表达式（length >0）。
                      ...(thinThicknessExpressionSource !== undefined
                        ? { thinThicknessExpression: thinThicknessExpressionSource }
                        : {}),
                      ...(thinMidPlane ? { thinMidPlane: true } : {}),
                    }
                    : {}),
                  // v1.19：operation 为 Onshape「新建/加入/移除/相交」页签真源；newBody 不再作为
                  // 提交键（服务端 isNewBody 同时认 operation="new"），避免双真源。
                  ...(nativeOperation ? { operation: nativeOperation } : {}),
                  // v1.22（ADR-0005）：方向/起始偏移从本地 UI 状态变为真实参数。
                  ...(direction === 'backward' ? { direction: 'backward' as const } : {}),
                  // ADR-0020 S4c：起始偏移表达式（有符号长度）——表达式在场时
                  // startOffsetMm 用求值数；纯数值路径保持既有行为。
                  ...(startOffsetExpressionValue !== undefined
                    ? {
                      startOffsetMm: startOffsetExpressionValue,
                      ...(startOffsetExpressionSource !== undefined
                        ? { startOffsetExpression: startOffsetExpressionSource }
                        : {}),
                    }
                    : startOffsetEnabled && startOffset.trim() !== '' && Number.isFinite(Number(startOffset))
                      ? { startOffsetMm: Number(startOffset) }
                      : {}),
                  ...(extrudeMergeScopeBodies ? { mergeScope: extrudeMergeScopeBodies } : {}),
                  // v1.22 ADR-0005：终止条件（缺省 blind=legacy 不携带该键）。
                  ...(extrudeChannel && effectiveEndBound === 'throughAll'
                    ? { endBound: 'throughAll' as const }
                    : {}),
                  // v1.52：upToSurface = 目标面持久引用（面快照来自路由时选中面）。
                  // v1.54：偏移距离/反向（仅复选启用时携带）。
                  ...(extrudeChannel && effectiveEndBound === 'upToSurface' && upToSurfaceFaceRef !== undefined
                    ? {
                      endBound: 'upToSurface' as const,
                      endFaceRef: upToSurfaceFaceRef,
                      ...(endOffsetEnabled ? { endOffsetMm: endOffsetNumber } : {}),
                      ...(endOffsetEnabled && endOffsetOpposite ? { endOffsetOppositeDirection: true } : {}),
                    }
                    : {}),
                  ...(extrudeChannel && effectiveEndBound === 'upToNext'
                    ? { endBound: 'upToNext' as const }
                    : {}),
                  // ADR-0017 Stage G1：upToVertex = 草图顶点引用（动态深度由后端
                  // 按顶点世界坐标投影计算；distance 仅形态占位）。
                  // C3 v1.90：v2 目标行只发恰一 `endVertexRefV2`（canonical
                  // sketchId/entityId[/vertexId/role]）；与 legacy `endVertexRef`
                  // 键级互斥，绝不混发。v1 目标行逐字不变。
                  ...(extrudeChannel && effectiveEndBound === 'upToVertex'
                    ? v2EndVertexRefPayload !== undefined
                      ? {
                        endBound: 'upToVertex' as const,
                        endVertexRefV2: v2EndVertexRefPayload,
                      }
                      : resolvedEndVertexRef !== undefined
                        ? {
                          endBound: 'upToVertex' as const,
                          endVertexRef: resolvedEndVertexRef,
                        }
                        : {}
                    : {}),
                  // v1.24：第二方向（缺省=主方向相反侧；方向键由 scenario/落库携带）。
                  ...(extrudeChannel && secondDirectionEnabled && !symmetric
                    ? {
                      secondDirection: {
                        endBound: secondDirectionEndBound,
                        ...(secondDirectionEndBound === 'blind'
                          ? { distanceMm: parsedSecondDistance }
                          : {}),
                      },
                    }
                    : {}),
                  // ADR-0020 S4c：第二方向深度表达式（后端收紧为仅 blind；throughAll
                  // 清键不发送）。放顶层键（契约形状），嵌套目标只替换 distanceMm。
                  ...(secondDirectionExpressionApplicable && parsedSecondDirectionExpression !== undefined
                    ? { secondDirectionDistanceExpression: parsedSecondDirectionExpression }
                    : {}),
                }
              : { profile: [], distance: parsedDistance });
      // 编辑：在落库 params 上合并可编辑量，保留 operation/mergeScope/newBody 等
      // 结构键（updateParams 不得翻转它们）。pattern/mirror 两形态键集互斥，
      // 用完整新载荷而非合并旧键。
      let params: FeatureParams = paramsPayload;
      if (mode === 'edit') {
        const stored = (editParams ?? {}) as Record<string, unknown>;
        if (featureType === 'extrude' || featureType === 'booleanAdd' || featureType === 'booleanSubtract') {
          params = { ...stored, ...paramsPayload, symmetric } as FeatureParams;
          // regions 与 deprecated regionIndex 互斥（服务端 zod 同拒）。
          delete (params as unknown as Record<string, unknown>).regionIndex;
          // C3-W15：v2 编辑已 fail-closed（sketchReady）；防御性删除任何 legacy
          // 面域下标，确保不会把 output 顺序冒充落库面域。
          if (v2OutputActive) {
            delete (params as unknown as Record<string, unknown>).regions;
            delete (params as unknown as Record<string, unknown>).regionIndex;
          }
          // endBound 可编辑：blind 时删除落库键（payload 不携带 blind，避免旧值残留）。
          if (featureType === 'extrude') {
            const editable = params as unknown as Record<string, unknown>;
            if (effectiveEndBound === 'upToVertex' && v2EndVertexRefPayload !== undefined) {
              // C3 v1.90：v2 目标行只落 endVertexRefV2（与 legacy 键互斥）；
              // 同一行此前若残留 legacy endVertexRef 一并清除（不混发）。
              editable.endBound = 'upToVertex';
              delete editable.endFaceRef;
              delete editable.endFaceRefV2;
              delete editable.endVertexRef;
              editable.endVertexRefV2 = v2EndVertexRefPayload;
            } else if (effectiveEndBound === 'throughAll') {
              editable.endBound = 'throughAll';
              delete editable.endFaceRef;
              delete editable.endFaceRefV2;
            } else if (effectiveEndBound === 'upToSurface' && upToSurfaceFaceRef !== undefined) {
              editable.endBound = 'upToSurface';
              editable.endFaceRef = upToSurfaceFaceRef;
              // R2-WEB-WRITE：faceRef 未变（edit=只读回显）→ 保真落库 faceRefV2；
              // 否则不得伪造/转发 stale v2。
              if (v2WriteRow && storedEndFaceRefV2 !== undefined
                && storedEndFaceRef !== undefined
                && storedEndFaceRef.nodeId === upToSurfaceFaceRef.nodeId
                && storedEndFaceRef.entityId === upToSurfaceFaceRef.entityId) {
                editable.endFaceRefV2 = storedEndFaceRefV2;
              } else {
                delete editable.endFaceRefV2;
              }
            } else if (effectiveEndBound === 'upToNext') {
              editable.endBound = 'upToNext';
              delete editable.endFaceRef;
              delete editable.endFaceRefV2;
            } else {
              // C3 v1.90：终止条件离开 upToVertex（或 v2 目标未生成）时不得把
              // 落库 endVertexRefV2 静默转发为 stale 绑定（enforce 路径才清理；
              // off/legacy 行逐字不变）。
              if (v2EndVertexMode) delete editable.endVertexRefV2;
              delete editable.endBound;
              delete editable.endFaceRef;
              delete editable.endFaceRefV2;
            }
            if (effectiveEndBound === 'upToSurface' && endOffsetEnabled) {
              editable.endOffsetMm = endOffsetNumber;
              if (endOffsetOpposite) editable.endOffsetOppositeDirection = true;
              else delete editable.endOffsetOppositeDirection;
            } else {
              delete editable.endOffsetMm;
              delete editable.endOffsetOppositeDirection;
            }
            // v1.53/v1.55：薄壁结果体/厚度/中间平面可编辑；切回实体即删除旧键。
            if (thinWallActive) {
              editable.bodyType = 'THIN';
              editable.thinThicknessMm = thinThicknessNumber;
              // ADR-0020 S4c：薄壁厚度表达式（未触碰保留/纯数值删除）。
              if (thinThicknessExpressionSource !== undefined)
                editable.thinThicknessExpression = thinThicknessExpressionSource;
              else
                delete editable.thinThicknessExpression;
              if (thinMidPlane) editable.thinMidPlane = true;
              else delete editable.thinMidPlane;
            } else {
              delete editable.bodyType;
              delete editable.thinThicknessMm;
              delete editable.thinThicknessExpression;
              delete editable.thinMidPlane;
            }
            // v1.51：拔模键可编辑——关闭即删除旧键（避免落库残留继续生效）。
            if (draftEnabled) {
              (params as unknown as Record<string, unknown>).draftAngleDeg = draftAngleNumber;
              // ADR-0020 S4c：拔模角表达式（度书写）。
              if (draftAngleExpressionSource !== undefined)
                (params as unknown as Record<string, unknown>).draftAngleExpression = draftAngleExpressionSource;
              else
                delete (params as unknown as Record<string, unknown>).draftAngleExpression;
              if (draftPullDirection)
                (params as unknown as Record<string, unknown>).draftPullDirection = true;
              else
                delete (params as unknown as Record<string, unknown>).draftPullDirection;
            } else {
              delete (params as unknown as Record<string, unknown>).draftAngleDeg;
              delete (params as unknown as Record<string, unknown>).draftAngleExpression;
              delete (params as unknown as Record<string, unknown>).draftPullDirection;
            }
            // ADR-0020 S4b：表达式设计意图可编辑——未触碰的表达式必须保留
            //（显式写回归并值；纯数值/非 blind 终止条件删除旧键，不得静默残留）。
            if (parsedDistanceExpression !== undefined)
              editable.distanceExpression = parsedDistanceExpression;
            else
              delete editable.distanceExpression;
            // ADR-0020 S4c：起始偏移表达式（勾选未触碰保留；取消勾选/纯数值删除）。
            if (startOffsetExpressionSource !== undefined)
              editable.startOffsetExpression = startOffsetExpressionSource;
            else
              delete editable.startOffsetExpression;
            // 第二方向与 symmetric 互斥：关闭/对称时删除落库键，避免旧值残留。
            if (!secondDirectionEnabled || symmetric) {
              delete (params as unknown as Record<string, unknown>).secondDirection;
              delete (params as unknown as Record<string, unknown>).secondDirectionDistanceExpression;
            } else if (secondDirectionExpressionApplicable && parsedSecondDirectionExpression !== undefined) {
              (params as unknown as Record<string, unknown>).secondDirectionDistanceExpression =
                parsedSecondDirectionExpression;
            } else {
              // throughAll / 纯数值：删除旧表达式键（后端 blind-only 显式拒收）。
              delete (params as unknown as Record<string, unknown>).secondDirectionDistanceExpression;
            }
            // 2026-11-15：合并范围可编辑——全部合并=删除旧键（缺省=自动合并全部
            // 上游体）；未勾选且可解析=显式单 body；解析不到时保留落库值（不改写为
            // 伪作用域，也不误删既有合并配置）。
            if (nativeOperation === 'add') {
              if (mergeAll) delete editable.mergeScope;
              else if (extrudeMergeScopeBodies !== undefined) editable.mergeScope = extrudeMergeScopeBodies;
            }
          }
        } else if (featureType === 'revolve') {
          params = { ...stored, ...paramsPayload } as FeatureParams;
          if (fullRevolve) {
            delete (params as unknown as Record<string, unknown>).angle;
            delete (params as unknown as Record<string, unknown>).angleExpression;
          } else if (parsedAngleExpression !== undefined) {
            (params as unknown as Record<string, unknown>).angleExpression = parsedAngleExpression;
          } else {
            delete (params as unknown as Record<string, unknown>).angleExpression;
          }
        }
      }
      // R2-WEB-WRITE / R2-WEB-WRITE-CREATE：声明唯一构造口径——
      // 编辑 enforce 与创建 enforce 都对新载荷重算 canonical digest；legacy v1
      // 逐字不变；shadow 已在 handleConfirm 入口 no-op。创建不可携带身份
      // （featureInstanceId）——由后端分配。
      const writePlan = mode === 'edit' && featureId !== undefined
        ? planRpcV2Write(v2Gate, params, { paramsVersion, paramsDigest }, submittedFeatureType)
        : createGate !== undefined
          ? planRpcV2CreateWrite(createGate, params, submittedFeatureType)
          : undefined;
      if (writePlan?.kind === 'no-write') {
        setSubmitting(false);
        setError(formatRpcV2WriteIssue(writePlan.issue));
        return;
      }
      const paramsDeclaration = writePlan?.kind === 'legacy' || writePlan?.kind === 'v2'
        ? writePlan.declaration
        : undefined;
      const op: FeatureOp = mode === 'edit'
        ? { kind: 'updateParams', featureId: featureId!, params, ...(paramsDeclaration ?? {}) }
        : {
            kind: 'insertFeature',
            featureType: submittedFeatureType!,
            params,
            ...(paramsDeclaration ?? {}),
            // B6 M-A3.2a：N>1 的显式目标 body 在 op 层（不在 params）；N≤1/newBody
            // 缺省不发（legacy/全局链尾语义由后端裁决）。Critical 1：fillet 的值=
            // 拾取边父体（filletAutomaticTargetId），不是任何默认值。
            ...(opTargetBodyId === undefined ? {} : { targetBodyId: opTargetBodyId }),
          };
      try {
        result = await applyOp(op);
      } catch (err) {
        // rpc-over-ipc 异常（连接断开等）——与拒收同面呈现，不静默。
        result = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      if (!aliveRef.current) return;
      setSubmitting(false);
      if (result.ok) {
        // 成功 toast（notifications 标准通道）+ onConfirm（宿主 closeDialog）。
        IModelApp.notifications.outputMessage(
          new NotifyMessageDetails(
            OutputMessagePriority.Success,
            t('partStudio.featureDialog.submitSuccess', { name: displayFeatureName }),
          ),
        );
        onConfirm?.(buildResult());
      } else {
        setError(result.error);
      }
    })();
  }, [
    v2EditBlocked,
    v2EditIssue,
    v2Gate,
    createGate,
    createBlocked,
    createIssue,
    createShadow,
    paramsIdentityError,
    paramsVersion,
    paramsDigest,
    t,
    submitting,
    canEdit,
    editReadOnly,
    chamferModeUnsupported,
    featureId,
    editParams,
    mode,
    applyOp,
    featureType,
    effectiveFeatureType,
    sketchChannel,
    booleanChannel,
    booleanUpstreamMissing,
    mirrorChannel,
    mirrorUpstreamMissing,
    mirrorPlaneChoice,
    mirrorFaceRef,
    mirrorOperation,
    mirrorScope,
    mirrorSourceFeatureId,
    mirrorFeatureReady,
    patternChannel,
    patternUpstreamMissing,
    patternKind,
    patternCentered,
    patternCenteredActive,
    patternCountNumber,
    patternEffectiveCount,
    patternCountValid,
    patternSpacingNumber,
    patternSpacingValid,
    patternSpacingExpressionApplicable,
    patternSpacingExpressionSource,
    patternSpacingField,
    patternAngleNumber,
    patternAngleValid,
    patternAxis,
    patternOppositeDirection,
    patternSecondActive,
    patternSecondCountValid,
    patternSecondSpacingValid,
    patternTotalCountValid,
    patternSecondEffectiveCount,
    patternSecondSpacingNumber,
    patternSecondAxis,
    patternSecondCenteredActive,
    patternSecondSpacingExpressionSource,
    patternSecondSpacingField,
    // B6 M-A4.2a：booleanBodies 载荷面。
    booleanBodiesChannel,
    booleanBodiesReady,
    booleanEffectiveTargetKey,
    booleanEffectiveToolKeys,
    booleanOperation,
    booleanKeepTools,
    revolveChannel,
    sketchReady,
    filletChannel,
    filletReady,
    filletEdges,
    serializedFilletEdges,
    radius,
    chamferVariant,
    chamferDistance2,
    chamferAngleDeg,
    propagateSmooth,
    loftChannel,
    loftReady,
    loftV2Plan,
    loftSectionIds,
    loftSketchIds,
    addLoftSection,
    removeLoftSection,
    setLoftSection,
    sweepChannel,
    sweepReady,
    sweepV2Plan,
    sweepProfileSketchId,
    sweepPathSketchId,
    selectedSketchId,
    selectedRegions,
    selectedAxisId,
    // C3-W15 / v1.90 C3：v2 output 激活时提交载荷不写 legacy 面域下标；
    // v2 revolve 轴选择参与 axisRefV2 构造。
    v2OutputActive,
    selectedV2AxisEntityId,
    fullRevolve,
    angleDegrees,
    distance,
    // ADR-0020 S4b/S4c：表达式字段（提交载荷/校验/错误面）。
    depthExpressionActive,
    depthEvaluation,
    depthField,
    expressionFieldsInvalid,
    radiusExpressionApplicable,
    radiusField,
    chamferChannel,
    chamferValue1Field,
    chamferValue1ExpressionActive,
    chamferValue2Field,
    chamferValue2ExpressionActive,
    chamferValue2ExpressionKind,
    secondDirectionExpressionApplicable,
    secondDirectionField,
    startOffsetExpressionApplicable,
    startOffsetField,
    thinThicknessExpressionActive,
    thinThicknessField,
    draftExpressionActive,
    draftField,
    revolveAngleField,
    // 2026-11-05：终止条件（throughAll 载荷 + 距离校验分支）。
    endBound,
    endBoundAllowed,
    effectiveEndBound,
    upToSurfaceAllowed,
    upToSurfaceFaceRef,
    upToNextAllowed,
    upToVertexAllowed,
    resolvedEndVertexRef,
    // v1.54：upToSurface 偏移距离/反向载荷与校验。
    endOffset,
    endOffsetEnabled,
    endOffsetNumber,
    endOffsetOpposite,
    secondDirectionEnabled,
    secondDirectionDepth,
    secondDirectionEndBound,
    // v1.51：extrude 拔模载荷/门禁。
    draftEnabled,
    draftAngleNumber,
    draftPullDirection,
    draftReady,
    // v1.53：薄壁载荷/门禁。
    thinWallActive,
    thinThicknessValid,
    thinThicknessNumber,
    thinMidPlane,
    // B6 M-A3.2a：newBody/target 载荷面。
    effectiveNewBody,
    nativeOperation,
    mergeScopeBodies,
    mergeAll,
    extrudeMergeScopeBodies,
    targetSelectorVisible,
    effectiveTargetBodyKey,
    bodiesPending,
    bodiesReadFailed,
    filletAutomaticTargetId,
    filletTargetError,
    unownedTargetChannel,
    // v1.90 C3：v2 面域选择 → RegionRefV2 载荷（output 视图/pins 参与构造）。
    sketchV2Output,
    v2OutputBlocksSketchSubmit,
    t,
    onConfirm,
    buildResult,
    displayFeatureName,
  ]);

  // 2026-11-13：画布右键菜单前置的「确认 / 取消」与对话框 ✓/✗ 同源
  //（Onshape live：特征对话框打开时右键菜单首两项为 确认 <特征> / 取消）。
  useDialogCommandHandler({ onConfirm: handleConfirm, onCancel: () => onCancel?.(), confirmLabel: displayFeatureName });

  // 选中草图（Onshape：最近一张草图自动激活，面域在视口拾取）。
  const selectedSketch = sketchOptions.find((option) => option.id === selectedSketchId);
  // Onshape 面/草图面域拾取：当前草图面域投影为可点击区域（同屏悬停高亮）。
  const profileSketches = React.useMemo<ProfileSketch[]>(() => {
    if (!selectedSketch || !regions || regions.length === 0) return [];
    return [{
      id: selectedSketch.id,
      label: selectedSketch.label,
      plane: sketchPlane,
      regions,
      ...(sketchV2?.kind === 'v2' && sketchV2.sketchRevision !== undefined
        ? { sketchRevision: sketchV2.sketchRevision }
        : {}),
    }];
  }, [selectedSketch, regions, sketchPlane, sketchV2]);
  const selectedProfilePicks = React.useMemo<ProfilePick[]>(
    () => selectedRegions.map((regionIndex) => ({ sketchId: selectedSketchId, regionIndex })),
    [selectedRegions, selectedSketchId],
  );
  // R2-WEB：面域 v2 身份投影（只读；选择/载荷仍是 regions 下标）。
  const regionIdentityByIndex = React.useMemo(
    () => new Map((sketchV2?.regions ?? []).map((identity) => [identity.regionIndex, identity])),
    [sketchV2],
  );
  const regionIdentityCounts = React.useMemo(
    () => (regions === undefined ? undefined : summarizeRegionIdentities(regions)),
    [regions],
  );
  const handleToggleProfile = React.useCallback((pick: ProfilePick) => {
    if (pick.sketchId !== selectedSketchId) return; // 单草图活动通道（多草图拾取待扩展）
    // 用户显式重选面域：pin 变化提示已处理完毕。
    setV2PinsChanged(undefined);
    // v1.30：extrude/revolve 统一多选集（revolve 逐域旋转并 Unite）。
    setSelectedRegions((prev) => (
      prev.includes(pick.regionIndex)
        ? prev.filter((index) => index !== pick.regionIndex)
        : [...prev, pick.regionIndex].sort((a, b) => a - b)
    ));
  }, [selectedSketchId]);
  const handleRemoveProfileChip = React.useCallback((regionIndex: number) => {
    setV2PinsChanged(undefined);
    setSelectedRegions((prev) => prev.filter((index) => index !== regionIndex));
  }, []);
  // 轴下拉项（M6-c T5 判型命名）：竖直线/水平线/斜线+同类序号；unknown（端点
  // 无解算坐标）回退「线 {id}」——载荷寻址（axis.sketchEntityId=id）不受影响。
  const axisOptionLabel = (line: AxisLineDescriptor): string => {
    switch (line.kind) {
      case 'vertical':
        return t('partStudio.featureDialog.axisOptionVertical', { index: line.ordinal });
      case 'horizontal':
        return t('partStudio.featureDialog.axisOptionHorizontal', { index: line.ordinal });
      case 'slanted':
        return t('partStudio.featureDialog.axisOptionSlanted', { index: line.ordinal });
      default:
        return t('partStudio.featureDialog.axisOption', { id: line.id });
    }
  };
  // v1.90 C3 v2 轴下拉文案：与 v1 同款判型命名；身份仍是 option value 的
  // canonical entityId（序号只用于同类去重，不参与寻址）。
  const v2AxisOptionLabel = (line: SketchV2AxisLineView): string => {
    switch (line.kind) {
      case 'vertical':
        return t('partStudio.featureDialog.axisOptionVertical', { index: line.ordinal });
      case 'horizontal':
        return t('partStudio.featureDialog.axisOptionHorizontal', { index: line.ordinal });
      case 'slanted':
        return t('partStudio.featureDialog.axisOptionSlanted', { index: line.ordinal });
    }
  };

  // body 选项名（getBodies.name；缺省「实体 N」——目标下拉/零件段同款命名）。
  const bodyOptionLabel = (body: BodyInfo, index: number): string =>
    body.name && body.name.trim() !== ''
      ? body.name
      : t('partStudio.tree.defaultBodyName', { index: index + 1 });

  // Onshape live：折叠段只属于 extrude（方向/起始偏移/拔模/第二个终止位置）。
  // fillet/chamfer/revolve/pattern/mirror/boolean 等对话框没有这些通用段；
  // 草图通道的「对称」以平铺复选顶替，折叠段 symmetric 隐藏防双复选。
  const visibleSections = React.useMemo(() => {
    // 壳期无 featureType（纯回调对话框）保留全部折叠段作展示骨架。
    // ADR-0017 Stage E：真实特征面按 Onshape live 证据（f6-extrude-dialog）
    // 全部改为平铺行——方向/起始偏移是真复选框（勾选展开值行），对称/拔模/
    // 第二个终止位置也是平铺复选；不再有伪折叠段（避免同一参数双入口）。
    if (!featureType) return SECTIONS;
    return [];
  }, [featureType]);

  const toggleSection = React.useCallback((id: CollapsibleSection['id']) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  // Onshape f6/fillet live 行序：切向延伸位于「要设置圆角的图元」之后、测量之前
  // （fillet）；倒角通道沿用原序（测量/类型/值之后）。只渲染一次，按通道择位。
  const propagateSmoothRow = (
    <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-propagate-smooth">
      <input
        type="checkbox"
        checked={propagateSmooth}
        disabled={submitting || chamferModeUnsupported}
        title={chamferModeUnsupported
          ? t('partStudio.featureDialog.chamferModeUnsupportedHint', { mode: chamferModeLabel ?? '—' })
          : undefined}
        onChange={(event) => setPropagateSmooth(event.target.checked)}
      />
      <span>{t('partStudio.featureDialog.propagateSmoothLabel')}</span>
    </label>
  );

  // W42 S11：存量倒角 mode 0/1/4（及未知）无编辑通道的**可见**诚实横幅
  // （不只 title tooltip）——紧贴倒角类型行渲染（CSS order 同排、DOM 在前）；
  // 当通道未渲染（壳期无 applyOp）时仍在对话框主体可见（有实体字段时排其后）。
  // 字段/✓ 禁用，取消可关闭。
  const chamferModeWarning = chamferModeUnsupported ? (
    <p
      role="note"
      className="part-studio-feature-dialog__hint"
      data-testid="part-studio-feature-dialog-chamfer-mode-unsupported-hint"
    >
      {t('partStudio.featureDialog.chamferModeUnsupportedHint', { mode: chamferModeLabel ?? '—' })}
    </p>
  ) : undefined;

  // 边查询字段的拾取触发器（空态=字段覆盖层；已选态=值行尾部「添加边」）。
  // 空态可见文案由 query label 承担；拾取中显示「结束拾取」（测试锚点）。
  const edgePickTrigger = (
    <button
      type="button"
      className={filletEdges.length === 0
        ? 'part-studio-feature-dialog__edge-field-trigger'
        : 'part-studio-feature-dialog__edge-field-add'}
      data-testid="part-studio-feature-dialog-add-edge"
      aria-pressed={picking}
      aria-label={picking
        ? t('partStudio.featureDialog.stopPick')
        : t('partStudio.featureDialog.addEdge')}
      // W42 S11：不支持编辑的存量倒角模式不提供边拾取（只读守卫）。
      disabled={submitting || chamferModeUnsupported}
      title={chamferModeUnsupported
        ? t('partStudio.featureDialog.chamferModeUnsupportedHint', { mode: chamferModeLabel ?? '—' })
        : undefined}
      onClick={picking ? stopPick : startPick}
    >
      <span aria-hidden="true">
        {picking
          ? t('partStudio.featureDialog.stopPick')
          : filletEdges.length > 0
            ? t('partStudio.featureDialog.addEdge')
            : ''}
      </span>
    </button>
  );

  // 2026-11-15 live：loft/sweep 与 extrude/revolve 共用两行页签壳，但 LoftParams/
  // SweepParams 没有 resultType/operation 字段——全部页签只作信息展示（实体/新建
  // 选中），一律 disabled + 未实现 title，绝不提供可点击 no-op。aria 名带特征前缀
  // 与 extrude 的「结果类型/布尔作用域」区分。
  const informationalTabRows = (loftChannel || sweepChannel) && (
    <React.Fragment>
      <div
        role="tablist"
        aria-label={t(loftChannel
          ? 'partStudio.featureDialog.loftResultTypeTabs'
          : 'partStudio.featureDialog.sweepResultTypeTabs')}
        className="part-studio-feature-dialog__tablist"
        data-testid="part-studio-feature-dialog-informational-result-tabs"
      >
        {RESULT_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            role="tab"
            aria-selected={type === 'solid'}
            aria-disabled="true"
            disabled
            title={t('partStudio.featureDialog.notImplemented')}
            className={[
              'part-studio-feature-dialog__tab',
              type === 'solid' ? 'part-studio-feature-dialog__tab--active' : '',
              'part-studio-feature-dialog__tab--disabled',
            ].filter(Boolean).join(' ')}
          >
            {t(`partStudio.featureDialog.resultTypes.${type}`)}
          </button>
        ))}
      </div>
      <div
        role="tablist"
        aria-label={t(loftChannel
          ? 'partStudio.featureDialog.loftBooleanScopeTabs'
          : 'partStudio.featureDialog.sweepBooleanScopeTabs')}
        className="part-studio-feature-dialog__tablist"
        data-testid="part-studio-feature-dialog-informational-boolean-tabs"
      >
        {BOOLEAN_SCOPES.map((scope) => (
          <button
            key={scope}
            type="button"
            role="tab"
            aria-selected={scope === 'new'}
            aria-disabled="true"
            disabled
            title={t('partStudio.featureDialog.notImplemented')}
            className={[
              'part-studio-feature-dialog__tab',
              scope === 'new' ? 'part-studio-feature-dialog__tab--active' : '',
              'part-studio-feature-dialog__tab--disabled',
            ].filter(Boolean).join(' ')}
          >
            {t(`partStudio.featureDialog.booleanScopes.${scope}`)}
          </button>
        ))}
      </div>
    </React.Fragment>
  );

  // 2026-11-16 W13（live 薄壁页签）：根节点暴露结果类型给样式层——extrude 的
  // 实体/薄壁行序不同，CSS 以 [data-result-type='thinWall'] 作用域覆盖。
  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="false"
      aria-label={displayFeatureName}
      aria-busy={submitting || undefined}
      className="part-studio-feature-dialog"
      data-testid="part-studio-feature-dialog"
      data-feature={featureType ?? 'unknown'}
      data-result-type={resultType}
    >
      {/* 顶置标题行：特征名 + ✓确认/✗取消（os-31）。 */}
      <header className="part-studio-feature-dialog__header">
        <h2
          className={
            titleHasError
              ? 'part-studio-feature-dialog__title part-studio-feature-dialog__title--error'
              : 'part-studio-feature-dialog__title'
          }
        >
          {displayFeatureName}
        </h2>
        <DialogHeaderButtons disabled={submitDisabled} onConfirm={handleConfirm} onCancel={() => onCancel?.()} />
      </header>

      {/* Onshape live 页签面：extrude/revolve = 结果类型 + 布尔作用域；
          pattern = 模式字段；mirror = 作用域下拉（零件/特征/面镜像）+ 镜像操作
          页签（零件作用域；不渲染布尔作用域，Onshape live + 审计 2026-11-15：
          其载荷不读取 scope）；booleanBodies = 并集/差集/相交；
          fillet = 边/全圆角；chamfer 无页签。 */}
      {((patternChannel && !patternUpstreamMissing) || mirrorChannel) && (
        <div className="part-studio-feature-dialog__mode-row">
          {featureType === 'pattern' ? (
            // 2026-11-15 live：模式行 = 作用域下拉（零件阵列/特征阵列/面阵列）。
            // 后端 PatternParams 只有 body 作用域（featurePattern 是独立特征）——
            // 特征/面作用域诚实禁用并标注未实现，不造假切换。
            <select
              aria-label={t('partStudio.featureDialog.patternScopeLabel')}
              className="part-studio-feature-dialog__select part-studio-feature-dialog__mode-select"
              defaultValue="body"
              disabled={submitting}
              data-testid="part-studio-feature-dialog-pattern-scope"
            >
              <option value="body">{t('partStudio.featureDialog.patternScopeOptions.body')}</option>
              <option value="feature" disabled title={t('partStudio.featureDialog.notImplemented')}>
                {t('partStudio.featureDialog.patternScopeOptions.feature')}
              </option>
              <option value="face" disabled title={t('partStudio.featureDialog.notImplemented')}>
                {t('partStudio.featureDialog.patternScopeOptions.face')}
              </option>
            </select>
          ) : (
            // 2026-11-15 live：模式行即真实作用域选择器（零件镜像/特征镜像/
            // 面镜像）；面镜像无面→平面通道，禁用并给出未实现理由。
            <select
              aria-label={t('partStudio.featureDialog.mirrorModeLabel')}
              className="part-studio-feature-dialog__select part-studio-feature-dialog__mode-select"
              value={mirrorScope}
              disabled={submitting || mode === 'edit'}
              onChange={(event) => {
                const next = event.target.value as 'body' | 'feature';
                setMirrorScope(next);
                if (next === 'feature' && mirrorPlaneChoice === 'FACE')
                  setMirrorPlaneChoice('XZ');
                if (next === 'body')
                  setMirrorSourceFeatureId('');
              }}
              data-testid="part-studio-feature-dialog-mirror-scope"
            >
              <option value="body">{t('partStudio.featureDialog.mirrorScopeOptions.body')}</option>
              <option value="feature">{t('partStudio.featureDialog.mirrorScopeOptions.feature')}</option>
              <option value="face" disabled title={t('partStudio.featureDialog.notImplemented')}>
                {t('partStudio.featureDialog.mirrorScopeOptions.face')}
              </option>
            </select>
          )}
        </div>
      )}
      {/* 2026-11-15 live：阵列类型（线性/圆周）是作用域下拉下方的带标签行；
          可访问名仍为「阵列类型」（测试/e2e 选择器沿用）。 */}
      {patternChannel && !patternUpstreamMissing && (
        <div className="part-studio-feature-dialog__kind-row">
          <label
            className="part-studio-feature-dialog__distance-label"
            htmlFor="part-studio-feature-dialog-pattern-kind"
          >
            {t('partStudio.featureDialog.patternKindLabel')}
          </label>
          <select
            id="part-studio-feature-dialog-pattern-kind"
            aria-label={t('partStudio.featureDialog.patternKindLabel')}
            className="part-studio-feature-dialog__select"
            value={patternKind}
            disabled={submitting}
            onChange={(event) => {
              const kind = event.target.value as PatternParams['kind'];
              setPatternKind(kind);
              if (kind === 'circular') {
                setPatternAxis('Z');
                // v1.49：圆周阵列不支持居中（服务端 zod 同口径拒收），切换即复位。
                setPatternCentered(false);
                // v1.62：圆周不支持第二方向；可见地取消，切回线性需重新勾选。
                setPatternSecondEnabled(false);
                setPatternSecondCentered(false);
                // v1.63：圆周暂不支持反向。
                setPatternOppositeDirection(false);
              }
            }}
          >
            <option value="linear">{t('partStudio.featureDialog.patternKindOptions.linear')}</option>
            <option value="circular">{t('partStudio.featureDialog.patternKindOptions.circular')}</option>
          </select>
        </div>
      )}
      {/* 2026-11-15 live：镜像操作页签紧随作用域下拉、位于实体字段之前
          （零件作用域唯一操作权威；新建=独立镜像体无通道，禁用并给出理由）。 */}
      {mirrorChannel && mirrorScope === 'body' && !mirrorUpstreamMissing && (
        <React.Fragment>
          <div
            role="tablist"
            aria-label={t('partStudio.featureDialog.mirrorOperationTabs')}
            className="part-studio-feature-dialog__tablist part-studio-feature-dialog__tablist--top"
          >
            <button
              type="button"
              role="tab"
              aria-selected={false}
              disabled
              title={t('partStudio.featureDialog.mirrorOperationHint')}
              className="part-studio-feature-dialog__tab part-studio-feature-dialog__tab--disabled"
            >
              {t('partStudio.featureDialog.booleanScopes.new')}
            </button>
            {(['unite', 'subtract', 'intersect'] as const).map((operation) => {
              const labelKey = operation === 'unite' ? 'add' : operation === 'subtract' ? 'remove' : 'intersect';
              return (
                <button
                  key={operation}
                  type="button"
                  role="tab"
                  aria-selected={mirrorOperation === operation}
                  disabled={submitting}
                  className={[
                    'part-studio-feature-dialog__tab',
                    mirrorOperation === operation ? 'part-studio-feature-dialog__tab--active' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => setMirrorOperation(operation)}
                >
                  {t(`partStudio.featureDialog.booleanScopes.${labelKey}`)}
                </button>
              );
            })}
          </div>
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-mirror-operation-hint"
          >
            {t('partStudio.featureDialog.mirrorOperationHint')}
          </p>
        </React.Fragment>
      )}
      {featureType === 'fillet' && (
        <div role="tablist" aria-label={t('partStudio.featureDialog.filletTabsLabel')}
          className="part-studio-feature-dialog__tablist part-studio-feature-dialog__tablist--top">
          <button type="button" role="tab" aria-selected className="part-studio-feature-dialog__tab part-studio-feature-dialog__tab--active">
            {t('partStudio.featureDialog.filletTabEdge')}
          </button>
          <button type="button" role="tab" aria-selected={false} disabled
            title={t('partStudio.featureDialog.notImplemented')} className="part-studio-feature-dialog__tab part-studio-feature-dialog__tab--disabled">
            {t('partStudio.featureDialog.filletTabFullRound')}
          </button>
        </div>
      )}
      {featureType !== 'booleanBodies' && featureType !== 'fillet' && featureType !== 'chamfer' && (
        <div className="part-studio-feature-dialog__tabs">
          {(featureType === undefined || featureType === 'extrude' || featureType === 'revolve') && (
            <div
              role="tablist"
              aria-label={t('partStudio.featureDialog.resultTypeTabs')}
              className="part-studio-feature-dialog__tablist"
            >
              {RESULT_TYPES.map((type) => {
                // v1.53：实体/薄壁已接；曲面（SURFACE）无后端通道，不提供假入口。
                // revolve 仅实体；壳期（featureType undefined）保持三页签本地态（既有测试语义）。
                const unsupported = featureType === 'extrude'
                  ? type === 'surface'
                  : featureType === 'revolve' ? type !== 'solid' : false;
                return (
                  <button
                    key={type}
                    type="button"
                    role="tab"
                    aria-selected={resultType === type}
                    disabled={structuralLocked || unsupported}
                    title={unsupported ? t('partStudio.featureDialog.resultTypeUnsupported') : undefined}
                    className={[
                      'part-studio-feature-dialog__tab',
                      resultType === type ? 'part-studio-feature-dialog__tab--active' : '',
                      unsupported ? 'part-studio-feature-dialog__tab--disabled' : '',
                    ].filter(Boolean).join(' ')}
                    onClick={() => setResultType(type)}
                  >
                    {t(`partStudio.featureDialog.resultTypes.${type}`)}
                  </button>
                );
              })}
            </div>
          )}
          {/* Onshape live + 审计（2026-11-15）：pattern/mirror 不消费布尔作用域，
              旧通用页签是可点击 no-op——按消费方集合渲染（见 booleanScopeTabsVisible）。 */}
          {booleanScopeTabsVisible && (
            <div
              role="tablist"
              aria-label={t('partStudio.featureDialog.booleanScopeTabs')}
              className="part-studio-feature-dialog__tablist"
            >
              {BOOLEAN_SCOPES.map((scope) => {
                // 提交态禁用（B1 复审 + v1.22/v1.23 ADR-0005）：
                // ①布尔特征类型的相交仍无后端路径（extrude 已支持，revolve 未实现）；
                // ②无实体时加入/移除/相交无上游，禁用防「成功 toast + status=1 死特征」；
                // ③revolve new/add/remove 均已实现，不再禁用 new。
                const intersectUnsupported = scope === 'intersect'
                  && !(nativeOperationScope && featureType === 'extrude');
                const scopeDisabled =
                  structuralLocked
                  || (booleanScopeCapable
                    && (intersectUnsupported
                      || (booleanScopeNoBody && (scope === 'add' || scope === 'remove' || scope === 'intersect'))));
                const scopeDisabledHint =
                  structuralLocked
                    ? t('partStudio.featureDialog.editOperationLocked')
                    : intersectUnsupported
                    ? t('partStudio.featureDialog.booleanIntersectUnsupported')
                    : t('partStudio.featureDialog.booleanNoBodyHint');
                return (
                  <button
                    key={scope}
                    type="button"
                    role="tab"
                    aria-selected={booleanScope === scope}
                    disabled={scopeDisabled}
                    title={scopeDisabled ? scopeDisabledHint : undefined}
                    className={[
                      'part-studio-feature-dialog__tab',
                      booleanScope === scope ? 'part-studio-feature-dialog__tab--active' : '',
                    ].filter(Boolean).join(' ')}
                    onClick={() => setBooleanScope(scope)}
                  >
                    {t(`partStudio.featureDialog.booleanScopes.${scope}`)}
                  </button>
                );
              })}
            </div>
          )}
          {informationalTabRows}
        </div>
      )}
      {featureType === 'booleanBodies' && (
        <div role="tablist" aria-label={t('partStudio.featureDialog.booleanBodiesOperationLabel')}
          className="part-studio-feature-dialog__tablist part-studio-feature-dialog__tablist--top">
          {(['unite', 'subtract', 'intersect'] as const).map((operation) => (
            <button
              key={operation}
              type="button"
              role="tab"
              aria-selected={booleanOperation === operation}
              disabled={submitting}
              className={[
                'part-studio-feature-dialog__tab',
                booleanOperation === operation ? 'part-studio-feature-dialog__tab--active' : '',
              ].filter(Boolean).join(' ')}
              onClick={() => setBooleanOperation(operation)}
            >
              {t(`partStudio.featureDialog.booleanBodiesOperationOptions.${operation}`)}
            </button>
          ))}
        </div>
      )}

      <div className="part-studio-feature-dialog__body">
        {/* 提交错误就地 Alert（六态 error；失败不关闭可改参重试）。 */}
        {error && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-feature-dialog-error">
            {error}
          </p>
        )}

        {/* C3-W15：非法 VITE_SKETCH_V2_OUTPUT_UI → fail-closed 到 off 的稳定诊断
            （仅在消费草图的通道显示，避免污染 fillet/mirror 等无草图对话框）。 */}
        {sketchChannel && v2OutputUiMode.issue !== undefined && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-v2-output-mode-error"
            data-v2-code={v2OutputUiMode.issue.code}
            data-v2-path={v2OutputUiMode.issue.path}
          >
            {t('partStudio.featureDialog.v2OutputModeInvalid', {
              code: v2OutputUiMode.issue.code,
              path: v2OutputUiMode.issue.path,
            })}
          </p>
        )}

        {/* 租约警示（T6 评审 I-2）：活租约被他人持有时可视提示，不硬禁用——
            applyOp 内置陈旧租约 35s 有限重试自愈路，禁用即堵死。只读权限
           （!canEdit）下不呈现：提交已被门禁禁用，「等待租约」成谎报。 */}
        {applyOp !== undefined && mode === 'new' && leaseOk === false && canEdit && (
          <p
            role="note"
            className="part-studio-feature-dialog__lease-warning"
            data-testid="part-studio-feature-dialog-lease-warning"
          >
            {t('partStudio.featureDialog.leaseBusy')}
          </p>
        )}

        {/* B6 M-A3.2a：body 读面刷新中——N 未知，body-producing 提交挂起（不得发
            无 target 的 regular insert）；读面就绪即自动解除。 */}
        {bodiesPending && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-bodies-loading-hint"
          >
            {t('partStudio.featureDialog.bodiesLoadingHint')}
          </p>
        )}
        {/* I1：读面不可用（初次失败）——target 无从确定，提交禁用；零件段错误条可重试。 */}
        {bodiesReadFailed && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-bodies-unavailable-hint"
          >
            {t('partStudio.featureDialog.bodiesUnavailableHint', { message: bodiesError })}
          </p>
        )}

        {/* 只读权限提示（B2 只读写门禁）：✓/成品 已禁用时的诚实呈现——
            「只读」是比 editHint 更根本的不可提交因，顶位优先。 */}
        {!canEdit && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-readonly-hint"
          >
            {t('partStudio.featureDialog.readonlyHint')}
          </p>
        )}

        {/* R2-WEB：编辑回显 params 含 v2 身份字段 → v2 编辑未接线，禁提交。
            非法 v2 给稳定 code/path；合法 v2 给「未接线」诚实提示（不静默 strip）。 */}
        {v2EditBlocked && (
          <p
            role={v2EditIssue === undefined && paramsIdentityError === undefined ? 'note' : 'alert'}
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-v2-edit-hint"
            data-v2-error={v2EditIssue?.code}
            data-v2-error-path={v2EditIssue?.path}
            data-v2-identity-error={paramsIdentityError}
          >
            {paramsIdentityError ?? (v2EditIssue === undefined
              ? t('partStudio.rpcV2.editBlocked')
              : formatRpcV2WriteIssue(v2EditIssue))}
          </p>
        )}
        <V2WriteDeclarationHint gate={v2Gate} testId="part-studio-feature-dialog-v2-write-hint" />
        <V2CreateDeclarationHint gate={createGate} testId="part-studio-feature-dialog-v2-create-hint" />

        {/* W42 S11：存量倒角 mode 0/1/4（及未知）无编辑通道的可见诚实横幅。
            常规编辑路径紧贴倒角类型行（参数区）；仅在通道整体未渲染（壳期无
            applyOp）时回退到顶部，避免同一提示重复两处。 */}
        {!edgePickChannel && chamferModeWarning}

        {/* 布尔上游门禁 / 相交不支持提示（B1 复审 Important/Minor）——禁用页签的可见原因，
            不静默降级：无实体时布尔无上游，相交无后端特征类型。 */}
        {booleanScopeNoBody && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-boolean-no-body-hint"
          >
            {t('partStudio.featureDialog.booleanNoBodyHint')}
          </p>
        )}
        {booleanScopeCapable && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-intersect-unsupported-hint"
          >
            {t('partStudio.featureDialog.booleanIntersectUnsupported')}
          </p>
        )}
        {/* 编辑只读提示：loft/sweep 的草图结构引用、booleanBodies 的语义参数
            由服务端 updateParams 守卫拒收（换参数须删除特征后重建）。 */}
        {canEdit && editReadOnly && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-edit-hint"
          >
            {t('partStudio.featureDialog.editUnsupportedHint')}
          </p>
        )}
        {/* v1.90 C3：loft/sweep 编辑模式的 v2 结构引用只读回显。合法 stored refs
            逐项显示（不提供编辑入口）；stale/非法 → fail-closed 稳定诊断，绝不
            静默改写结构引用。off 构建恒不渲染。 */}
        {mode === 'edit' && v2AuxEchoActive && storedV2Echo.kind === 'pending' && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-feature-dialog-v2-stored-refs-pending"
          >
            {t('partStudio.featureDialog.v2AuxPending')}
          </p>
        )}
        {mode === 'edit' && v2AuxEchoActive && storedV2Echo.kind === 'invalid' && (
          <p
            role="alert"
            className="part-studio-feature-dialog__alert"
            data-testid="part-studio-feature-dialog-v2-stored-refs-invalid"
            data-v2-code={storedV2Echo.issue.code}
            data-v2-path={storedV2Echo.issue.path}
          >
            {t('partStudio.featureDialog.v2StoredRefsInvalid', {
              code: storedV2Echo.issue.code,
              path: storedV2Echo.issue.path,
            })}
          </p>
        )}
        {mode === 'edit' && v2AuxEchoActive && storedV2Echo.kind === 'ready' && (
          <div
            className="part-studio-feature-dialog__v2-section-regions"
            data-testid="part-studio-feature-dialog-v2-stored-refs"
          >
            <span className="part-studio-feature-dialog__query-label">
              {t('partStudio.featureDialog.v2StoredRefsLabel')}
            </span>
            <ul className="part-studio-feature-dialog__chips">
              {storedV2Echo.entries.map((entry, index) => (
                <li
                  key={`stored-v2-${index}`}
                  data-entry-kind={entry.kind}
                  data-sketch-id={entry.kind === 'loft' ? entry.section.view.sketchId : entry.sketchId}
                  data-region-id={entry.kind === 'loft'
                    ? entry.section.regionId
                    : entry.kind === 'sweep-profile' ? entry.regionId : undefined}
                  data-entity-id={entry.kind === 'sweep-path' ? entry.entityId : undefined}
                >
                  {entry.kind === 'loft'
                    ? t('partStudio.featureDialog.v2StoredRefsLoftEntry', {
                      index: index + 1,
                      sketch: entry.section.view.sketchId,
                      regionId: entry.section.regionId,
                    })
                    : entry.kind === 'sweep-profile'
                      ? t('partStudio.featureDialog.v2StoredRefsSweepProfile', {
                        regionId: entry.regionId,
                      })
                      : t('partStudio.featureDialog.v2StoredRefsSweepPath', {
                        entityId: entry.entityId,
                      })}
                </li>
              ))}
            </ul>
            <span className="part-studio-feature-dialog__profile-empty">
              {t('partStudio.featureDialog.v2EditReadOnlyRefs')}
            </span>
          </div>
        )}

        {/* 距离（M4-T6：insertFeature extrude 的唯一可编辑量；常驻不折叠）。
            M6-b T4：revolve 通道不适用（无距离量——全周/角度即参数），输入
            隐藏、handleConfirm 跳过距离校验。M6-b T6：fillet 通道同口径
            （无距离量——半径即参数）。 */}
        {extrudeChannel && (
          <section className="part-studio-feature-dialog__end-bound" data-testid="part-studio-feature-dialog-end-bound">
            {/* Onshape live（f6）：这一行本身就是终止类型组合框（当前值即标签），
                没有额外的「终止条件」可见文字；可访问名保留 aria-label。
                2026-11-15 live：行尾双向翻转钮=反向（「方向」复选不再承担反向）。 */}
            <div className="part-studio-feature-dialog__end-bound-row">
            <select
              id="part-studio-feature-dialog-end-bound"
              aria-label={t('partStudio.featureDialog.endBoundLabel')}
              className="part-studio-feature-dialog__select"
              value={effectiveEndBound}
              disabled={submitting}
              onChange={(event) => {
                const next = event.target.value;
                const nextBound = next === 'throughAll' ? 'throughAll'
                  : next === 'upToSurface' ? 'upToSurface'
                    : next === 'upToNext' ? 'upToNext'
                      : next === 'upToVertex' ? 'upToVertex'
                        : 'blind';
                setEndBound(nextBound);
                // upToVertex 与 symmetric/draft/第二方向/薄壁互斥（后端 zod 同口径）。
                if (nextBound === 'upToVertex') {
                  setSymmetric(false);
                  setDraftEnabled(false);
                  setSecondDirectionEnabled(false);
                  setResultType('solid');
                }
              }}
            >
              <option value="blind">{t('partStudio.featureDialog.endBoundBlind')}</option>
              {/* v1.53：成形到下一个面——自动选最近平行面（无需面快照）。 */}
              <option
                value="upToNext"
                disabled={!upToNextAllowed}
                title={endBoundAllowed ? undefined : t('partStudio.featureDialog.endBoundRequiresUpstream')}
              >
                {t('partStudio.featureDialog.endBoundUpToNext')}
              </option>
              {/* v1.52（ADR-0005 Phase 5，live 证据 extrude-endbound-menu.json）：
                  Onshape 终止类型 = 给定深度/成形到下一个面/成形到面/成形到零件/成形到顶点/
                  完全贯穿；本切片仅接 成形到面（面快照；无面/多选禁用，不猜）。 */}
              <option
                value="upToSurface"
                disabled={!upToSurfaceAllowed}
                title={!endBoundAllowed
                  ? t('partStudio.featureDialog.endBoundUpToSurfaceRequiresUpstream')
                  : upToSurfaceFaceMultiple
                    ? t('partStudio.featureDialog.endBoundUpToSurfaceMultipleFaces', { count: upToFaceSnapshot.length })
                    : upToSurfaceFaceRef === undefined
                      ? t('partStudio.featureDialog.endBoundUpToSurfaceNeedsFace')
                      : undefined}
              >
                {t('partStudio.featureDialog.endBoundUpToSurface')}
              </option>
              {/* 「成形到零件」在 Onshape 终止菜单中存在（live 证据
                  extrude-endbound-menu.json），但产品/内核无 up-to-part 通道——
                  诚实禁用并标注未支持（不选、不构造第二真源）。 */}
              <option value="upToPart" disabled title={t('partStudio.featureDialog.notSupported')}>
                {t('partStudio.featureDialog.endBoundUpToPart')}
              </option>
              {/* ADR-0017 Stage G1：成形到顶点（草图点/线端点/弧端点/圆心）；
                  候选异步加载，未选顶点时保持该终止类型并禁提交。 */}
              <option
                value="upToVertex"
                disabled={!upToVertexSelectable}
                title={upToVertexSelectable ? undefined : t('partStudio.featureDialog.endBoundRequiresUpstream')}
              >
                {t('partStudio.featureDialog.endBoundUpToVertex')}
              </option>
              <option
                value="throughAll"
                disabled={!endBoundAllowed}
                title={endBoundAllowed ? undefined : t('partStudio.featureDialog.endBoundRequiresUpstream')}
              >
                {t('partStudio.featureDialog.endBoundThroughAll')}
              </option>
            </select>
            {/* Onshape live（2026-11-15）：终止行右侧的双向翻转图标=反向。翻转即
                ExtrudeParams.direction（forward/backward）；aria-pressed 表达反向态。 */}
            <button
              type="button"
              className="part-studio-feature-dialog__direction-flip"
              aria-label={t('partStudio.featureDialog.directionOptions.backward')}
              aria-pressed={direction === 'backward'}
              title={t('partStudio.featureDialog.directionOptions.backward')}
              disabled={submitting}
              onClick={() => setDirection((prev) => (prev === 'backward' ? 'forward' : 'backward'))}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path
                  d="M2 5h9M8 2l3 3-3 3M14 11H5M8 8l-3 3 3 3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            </div>
            {/* 目标顶点选择（仅 upToVertex）：候选=全部草图的点/线端点/弧端点/圆心。 */}
            {upToVertexActive && (
              <section
                className="part-studio-feature-dialog__end-vertex"
                data-testid="part-studio-feature-dialog-end-vertex"
              >
                <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-end-vertex">
                  {t('partStudio.featureDialog.endVertexLabel')}
                </label>
                <select
                  id="part-studio-feature-dialog-end-vertex"
                  aria-label={t('partStudio.featureDialog.endVertexLabel')}
                  className="part-studio-feature-dialog__select"
                  value={endVertexKey}
                  disabled={submitting || vertexOptionsLoading}
                  onChange={(event) => applyEndVertexKey(event.target.value)}
                >
                  <option value="">
                    {vertexOptionsLoading
                      ? t('partStudio.featureDialog.endVertexLoading')
                      : t('partStudio.featureDialog.endVertexPlaceholder')}
                  </option>
                  {vertexOptions.map((option) => (
                    <option
                      key={option.key}
                      value={option.key}
                      data-v2-kind={option.v2?.kind}
                      data-v2-entity-id={option.v2?.entityId}
                      data-v2-vertex-id={option.v2?.vertexId}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                {/* R-SKETCH-19（default off）：从画布拾取 v2 目标点/顶点。 */}
                {canvasPickMode.mode === 'enforce' && canvasPickTargets.length > 0 && (
                  <button
                    type="button"
                    className={`part-studio-feature-dialog__canvas-pick${canvasPickActive ? ' is-active' : ''}`}
                    data-testid="part-studio-feature-dialog-end-vertex-canvas-pick"
                    aria-pressed={canvasPickActive}
                    disabled={!canvasPickAvailable}
                    title={t('partStudio.sketchV2CanvasPick.prompt')}
                    onClick={() => {
                      if (canvasPickActive) {
                        setCanvasPickActive(false);
                        return;
                      }
                      setCanvasPickIssue(undefined);
                      setCanvasPickActive(true);
                    }}
                  >
                    {canvasPickActive
                      ? t('partStudio.sketchV2CanvasPick.prompt')
                      : t('partStudio.sketchV2CanvasPick.button')}
                  </button>
                )}
                {canvasPickMode.issue !== undefined && (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-canvas-pick-mode-error"
                    data-v2-code={canvasPickMode.issue.code}
                    data-v2-path={canvasPickMode.issue.path}
                  >
                    {sketchV2CanvasPickIssueMessage(canvasPickMode.issue)}
                  </p>
                )}
                {canvasPickIssue !== undefined && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-end-vertex-canvas-pick-error"
                    data-v2-code={canvasPickIssue.code}
                    data-v2-path={canvasPickIssue.path}
                  >
                    {sketchV2CanvasPickIssueMessage(canvasPickIssue)}
                  </p>
                )}
                {!vertexOptionsLoading && vertexOptions.length === 0 && v2EndVertexIssue === undefined && (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-end-vertex-empty"
                  >
                    {t('partStudio.featureDialog.endVertexEmpty')}
                  </p>
                )}
                {v2EndVertexIssue !== undefined && (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-end-vertex-v2-error"
                    data-v2-code={v2EndVertexIssue.code}
                    data-v2-path={v2EndVertexIssue.path}
                    data-v2-reason={v2EndVertexIssue.reason}
                  >
                    {v2EndVertexIssue.reason === undefined
                      ? t('partStudio.featureDialog.v2EndVertexUnavailable', {
                        code: v2EndVertexIssue.code,
                        path: v2EndVertexIssue.path,
                      })
                      : t('partStudio.featureDialog.v2EndVertexMissingReason', {
                        code: v2EndVertexIssue.code,
                        path: v2EndVertexIssue.path,
                        reason: v2EndVertexIssue.reason,
                      })}
                  </p>
                )}
                {v2EndVertexPinsChanged !== undefined && (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-end-vertex-pins-changed"
                    data-v2-previous-revision={v2EndVertexPinsChanged.previous.sketchRevision}
                    data-v2-next-revision={v2EndVertexPinsChanged.next.sketchRevision}
                    data-v2-previous-design-hash={v2EndVertexPinsChanged.previous.designHash}
                    data-v2-next-design-hash={v2EndVertexPinsChanged.next.designHash}
                  >
                    {t('partStudio.featureDialog.v2EndVertexPinsChanged', {
                      sketch: v2EndVertexPinsChanged.sketchLabel,
                      previousRevision: v2EndVertexPinsChanged.previous.sketchRevision,
                      nextRevision: v2EndVertexPinsChanged.next.sketchRevision,
                    })}
                  </p>
                )}
              </section>
            )}
            {effectiveEndBound === 'upToSurface' && upToSurfaceFaceRef !== undefined && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-up-to-surface-face-hint"
              >
                {mode === 'edit'
                  ? t('partStudio.featureDialog.endBoundUpToSurfaceFaceReadOnly', {
                    face: `${upToSurfaceFaceRef.nodeId}:${upToSurfaceFaceRef.entityId}`,
                  })
                  : t('partStudio.featureDialog.endBoundUpToSurfaceFaceHint', {
                    face: `${upToSurfaceFaceRef.nodeId}:${upToSurfaceFaceRef.entityId}`,
                  })}
              </p>
            )}
            {extrudeChannel && upToSurfaceFaceMultiple && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-up-to-surface-face-multiple-hint"
              >
                {t('partStudio.featureDialog.endBoundUpToSurfaceMultipleFaces', { count: upToFaceSnapshot.length })}
              </p>
            )}
            {/* v1.54（ADR-0005 Phase 5 增补，live 证据 hasOffset=「偏移距离」）：
                成形到面可再偏移目标平面；反向=朝起始端回退。 */}
            {endOffsetActive && (
              <section
                className="part-studio-feature-dialog__end-offset"
                data-field="end-offset"
                data-testid="part-studio-feature-dialog-end-offset"
              >
                <label className="part-studio-feature-dialog__checkbox">
                  <input
                    type="checkbox"
                    aria-label={t('partStudio.featureDialog.endOffsetEnableLabel')}
                    checked={endOffsetEnabled}
                    disabled={submitting}
                    onChange={(event) => setEndOffsetEnabled(event.target.checked)}
                  />
                  {t('partStudio.featureDialog.endOffsetEnableLabel')}
                </label>
                {endOffsetEnabled && (
                  <>
                    <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-end-offset">
                      {t('partStudio.featureDialog.endOffsetLabel')}
                    </label>
                    <input
                      id="part-studio-feature-dialog-end-offset"
                      type="text"
                      inputMode="decimal"
                      aria-label={t('partStudio.featureDialog.endOffsetLabel')}
                      className="part-studio-feature-dialog__input"
                      value={endOffset}
                      disabled={submitting}
                      onChange={(event) => setEndOffset(event.target.value)}
                    />
                    <label className="part-studio-feature-dialog__checkbox">
                      <input
                        type="checkbox"
                        aria-label={t('partStudio.featureDialog.endOffsetOppositeLabel')}
                        checked={endOffsetOpposite}
                        disabled={submitting}
                        onChange={(event) => setEndOffsetOpposite(event.target.checked)}
                      />
                      {t('partStudio.featureDialog.endOffsetOppositeLabel')}
                    </label>
                  </>
                )}
              </section>
            )}
            {extrudeChannel && upToFaceSnapshot.length === 0 && mode === 'new' && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-up-to-surface-face-missing-hint"
              >
                {t('partStudio.featureDialog.endBoundUpToSurfaceNeedsFace')}
              </p>
            )}
          </section>
        )}
        {!revolveChannel && !edgePickChannel && !loftChannel && !sweepChannel && !mirrorChannel
          && !patternChannel && !booleanBodiesChannel && (
          <section
            className="part-studio-feature-dialog__distance part-studio-feature-dialog__depth-row"
            data-testid="part-studio-feature-dialog-depth-row"
            data-depth-expression={depthExpressionActive ? (depthField.expression ?? '') : ''}
            data-depth-value={depthExpressionActive && depthEvaluation?.ok ? String(depthEvaluation.value) : ''}
            data-depth-focused={depthExpressionActive && depthFocused ? 'true' : 'false'}
          >
            <ExpressionNumberField
              id="part-studio-feature-dialog-distance"
              label={t(featureType === 'extrude'
                ? 'partStudio.featureDialog.depthLabel'
                : 'partStudio.featureDialog.distanceLabel')}
              numberText={distance}
              setNumberText={setDistance}
              expression={depthField.expression}
              setExpression={depthField.setExpression}
              kind="length"
              unitLabel={featureType === 'extrude' ? 'mm' : ''}
              applicable={depthExpressionActive}
              disabled={submitting || effectiveEndBound !== 'blind'}
              variables={depthVariableList}
              variablesLoading={variablesLoading}
              variablesError={variablesError}
              variablesReady={variablesReady}
              onCreateVariable={onCreateVariable}
              variablesDialogActive={variablesDialogActive}
              storedExpression={depthExpressionActive ? storedDistanceExpression : undefined}
              storedExpressionUntouchedValue={depthExpressionActive ? storedMaterializedDistance : undefined}
              // S4b 失焦显示口径保持不变：物化值 5 位小数（S4c 默认 4 位仅用于
              // 其他字段；depth 迁移不得改变既有显示/测试期待）。
              formatValue={(value) => formatDimensionPopupValue('length', value)}
              variableTypeField={t('partStudio.featureDialog.depthField')}
              onValidity={depthField.onValidity}
              onFocusChange={setDepthFocused}
              onEnter={handleConfirm}
              expressionLabel={depthExpressionActive
                ? t('partStudio.featureDialog.depthExpressionLabel')
                : undefined}
            />
            {featureType === 'extrude' && (
              // Onshape live（2026-11-15）：数值行右侧计算器图标；本产品尚未
              // 实现计算器弹层——诚实禁用并标注，不伪造可点。
              <button
                type="button"
                className="part-studio-feature-dialog__calculator"
                aria-label={t('partStudio.featureDialog.calculatorLabel')}
                disabled
                title={t('partStudio.featureDialog.notImplemented')}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                  <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                  <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                </svg>
              </button>
            )}
          </section>
        )}

        {/* ADR-0017 Stage E（Onshape f6-extrude-dialog 行序）：方向/起始偏移
            是**真复选框**；起始偏移值行勾选后出现。2026-11-15 live 修正：方向
            行是可展开的「拉伸方向」图元选择器——自定义方向无后端通道（契约仅
            forward/backward），故复选与字段诚实禁用；反向由终止行翻转钮承担。 */}
        {extrudeChannel && (
          <React.Fragment>
            {/* 2026-11-16 W13（live 薄壁页签）：THIN 页签没有「方向」组（实体页签
                有）；仅显示层隐藏——方向缺省/载荷语义不变（反向仍由终止行翻转钮
                承担，两页签一致）。 */}
            {!thinWallActive && (
              <div
                className="part-studio-feature-dialog__direction-group"
                data-testid="part-studio-feature-dialog-direction-group"
              >
                <label
                  className="part-studio-feature-dialog__checkbox"
                  data-testid="part-studio-feature-dialog-direction"
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <input
                    type="checkbox"
                    aria-label={t('partStudio.featureDialog.sections.direction')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  />
                  <span>{t('partStudio.featureDialog.sections.direction')}</span>
                </label>
                {/* 展开区的「拉伸方向」query field（空态样式）：无拾取通道不伪造。 */}
                <div
                  className="part-studio-feature-dialog__profile-field is-empty"
                  data-testid="part-studio-feature-dialog-direction-field"
                  aria-disabled="true"
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <label className="part-studio-feature-dialog__query-label">
                    {t('partStudio.featureDialog.directionFieldLabel')}
                  </label>
                </div>
              </div>
            )}
            {/* 2026-11-16 W14（live 拉伸 2）：起始偏移=折叠组——头部=20×27 箭头
                + 驱动复选框 + 标签；未勾选=收起（内容不渲染）且箭头禁用灰
                #d7d7d7；勾选自动展开；箭头独立开合只改可见性，不改载荷。 */}
            <section
              className="part-studio-feature-dialog__group"
              data-field="start-offset"
              data-testid="part-studio-feature-dialog-start-offset-group"
            >
              <div className="part-studio-feature-dialog__group-header">
                <button
                  type="button"
                  className="part-studio-feature-dialog__expander"
                  aria-expanded={startOffsetVisible}
                  aria-label={t('partStudio.featureDialog.startOffsetExpand')}
                  disabled={submitting || !startOffsetEnabled}
                  data-testid="part-studio-feature-dialog-start-offset-expander"
                  onClick={() => setStartOffsetExpanded((expanded) => !expanded)}
                >
                  <span className="part-studio-feature-dialog__chevron" aria-hidden="true">
                    {startOffsetVisible ? '▾' : '▸'}
                  </span>
                </button>
                <label
                  className="part-studio-feature-dialog__checkbox"
                  data-testid="part-studio-feature-dialog-start-offset"
                >
                  <input
                    type="checkbox"
                    aria-label={t('partStudio.featureDialog.sections.startOffset')}
                    checked={startOffsetEnabled}
                    disabled={submitting}
                    onChange={(event) => {
                      setStartOffsetEnabled(event.target.checked);
                      if (event.target.checked) {
                        setStartOffset((prev) => prev.trim() === '' ? '0' : prev);
                        // live：勾选驱动复选框即自动展开该组。
                        setStartOffsetExpanded(true);
                      }
                    }}
                  />
                  <span>{t('partStudio.featureDialog.sections.startOffset')}</span>
                </label>
              </div>
              {startOffsetVisible && (
                <div
                  className="part-studio-feature-dialog__group-body"
                  data-testid="part-studio-feature-dialog-start-offset-body"
                >
                  {/* 审计 B2（2026-11-16）：live 起始偏移展开组 = 终止条件 + 数值行。
                      替代终止条件无产品通道 → 单选禁用占位 + 诚实理由。 */}
                  <section
                    className="part-studio-feature-dialog__distance"
                    data-field="start-offset-termination"
                    data-testid="part-studio-feature-dialog-start-offset-termination"
                  >
                    <label
                      className="part-studio-feature-dialog__distance-label"
                      htmlFor="part-studio-feature-dialog-start-offset-termination"
                    >
                      {t('partStudio.featureDialog.startOffsetTerminationLabel')}
                    </label>
                    <select
                      id="part-studio-feature-dialog-start-offset-termination"
                      aria-label={t('partStudio.featureDialog.startOffsetTerminationLabel')}
                      className="part-studio-feature-dialog__select"
                      value="blind"
                      disabled
                      title={t('partStudio.featureDialog.startOffsetTerminationUnsupported')}
                    >
                      <option value="blind">{t('partStudio.featureDialog.endBoundBlind')}</option>
                    </select>
                  </section>
                  {/* 数值行复用深度/薄壁/倒角行惯用法：12px 标签 + 右对齐值 +
                      mm 单位 + 禁用计算器 + 下划线；载荷仍只发 startOffsetMm。 */}
                  <section
                    className="part-studio-feature-dialog__distance"
                    data-field="start-offset-value"
                    data-testid="part-studio-feature-dialog-start-offset-value"
                  >
                    <ExpressionNumberField
                      id="part-studio-feature-dialog-start-offset-value"
                      label={t('partStudio.featureDialog.sections.startOffset')}
                      numberText={startOffset}
                      setNumberText={setStartOffset}
                      expression={startOffsetField.expression}
                      setExpression={startOffsetField.setExpression}
                      kind="signedLength"
                      unitLabel="mm"
                      applicable={startOffsetExpressionApplicable}
                      disabled={submitting}
                      variables={depthVariableList}
                      variablesLoading={variablesLoading}
                      variablesError={variablesError}
                      variablesReady={variablesReady}
                      onCreateVariable={onCreateVariable}
                      variablesDialogActive={variablesDialogActive}
                      storedExpression={storedStartOffsetExpression}
                      storedExpressionUntouchedValue={storedMaterializedStartOffset}
                      onValidity={startOffsetField.onValidity}
                      onEnter={handleConfirm}
                      expressionLabel={t('partStudio.featureDialog.startOffsetExpressionLabel')}
                    />
                    <button
                      type="button"
                      className="part-studio-feature-dialog__calculator"
                      aria-label={t('partStudio.featureDialog.calculatorLabel')}
                      disabled
                      title={t('partStudio.featureDialog.notImplemented')}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                        <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                        <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                        <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                        <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                        <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                        <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                        <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                      </svg>
                    </button>
                  </section>
                </div>
              )}
            </section>
          </React.Fragment>
        )}

        {/* v1.53（ADR-0005 Phase 6）：薄壁厚度；v1.55 中间平面。live 证据
            extrude-upto2-thin.png 行序：中间平面 / 厚度 1 / 厚度 2 / 给定深度；
            第二厚度无产品通道 → 诚实禁用值行（0 mm，不参与提交）。 */}
        {thinWallActive && (
          <section
            className="part-studio-feature-dialog__distance part-studio-feature-dialog__thin-wall"
            data-field="thin-thickness"
          >
            <label className="part-studio-feature-dialog__checkbox" data-field="thin-mid-plane">
              <input
                type="checkbox"
                aria-label={t('partStudio.featureDialog.thinMidPlaneLabel')}
                checked={thinMidPlane}
                disabled={submitting}
                onChange={(event) => setThinMidPlane(event.target.checked)}
              />
              <span>{t('partStudio.featureDialog.thinMidPlaneLabel')}</span>
            </label>
            <div className="part-studio-feature-dialog__distance" data-field="thin-thickness-1">
              <ExpressionNumberField
                id="part-studio-feature-dialog-thin-thickness"
                label={t('partStudio.featureDialog.thinThicknessLabel')}
                numberText={thinThickness}
                setNumberText={setThinThickness}
                expression={thinThicknessField.expression}
                setExpression={thinThicknessField.setExpression}
                kind="length"
                unitLabel="mm"
                applicable={thinWallActive}
                disabled={submitting}
                variables={depthVariableList}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={storedThinThicknessExpression}
                storedExpressionUntouchedValue={storedMaterializedThinThickness}
                onValidity={thinThicknessField.onValidity}
                onEnter={handleConfirm}
                expressionLabel={t('partStudio.featureDialog.thinThicknessExpressionLabel')}
              />
              <button
                type="button"
                className="part-studio-feature-dialog__calculator"
                aria-label={t('partStudio.featureDialog.calculatorLabel')}
                disabled
                title={t('partStudio.featureDialog.notImplemented')}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                  <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                  <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                </svg>
              </button>
            </div>
            <div
              className="part-studio-feature-dialog__distance"
              data-field="thin-thickness-2"
              title={t('partStudio.featureDialog.thinThickness2Unsupported')}
            >
              <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-thin-thickness-2">
                {t('partStudio.featureDialog.thinThickness2Label')}
              </label>
              <input
                id="part-studio-feature-dialog-thin-thickness-2"
                type="text"
                inputMode="decimal"
                aria-label={t('partStudio.featureDialog.thinThickness2Label')}
                className="part-studio-feature-dialog__input"
                value="0"
                disabled
              />
              <span className="part-studio-feature-dialog__value-unit">mm</span>
              <button
                type="button"
                className="part-studio-feature-dialog__calculator"
                aria-label={t('partStudio.featureDialog.calculatorLabel')}
                disabled
                title={t('partStudio.featureDialog.thinThickness2Unsupported')}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                  <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                  <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                  <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                  <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                </svg>
              </button>
            </div>
            <p
              role="note"
              className="part-studio-feature-dialog__hint"
              data-testid="part-studio-feature-dialog-thin-wall-hint"
            >
              {t('partStudio.featureDialog.thinWallHint')}
            </p>
          </section>
        )}
        {/* 对称平铺复选（M6-b T4，extrude 通道）：Onshape 采集形态——「对称」
            在折叠区外平铺（sketchChannel 下折叠段 symmetric 隐藏，见下方
            visibleSections）。本版仅渲染+本地态（state 即既有 symmetric，随
            onConfirm 载荷回传不变）；op 载荷不含 symmetric——ExtrudeParams
            .symmetric 契约由并行 T3 落，落地后此处接线（T4-minor 挂账）。 */}
        {extrudeChannel && (
          <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-symmetric-flat">
            <input
              type="checkbox"
              checked={symmetric}
              disabled={submitting || draftEnabled || thinWallActive || upToVertexActive}
              onChange={(event) => {
                setSymmetric(event.target.checked);
                if (event.target.checked) {
                  setSecondDirectionEnabled(false);
                  setDraftEnabled(false);
                }
              }}
            />
            <span>{t('partStudio.featureDialog.sections.symmetric')}</span>
          </label>
        )}

        {/* Onshape live 2026-11-08：拔模=平铺复选；勾选后出现「拔模角度」输入与
            「反向」复选（中性面=草图平面）。与对称/第二方向互斥（服务端同规则）。 */}
        {extrudeChannel && (
          <React.Fragment>
            <label
              className="part-studio-feature-dialog__checkbox"
              data-testid="part-studio-feature-dialog-draft"
            >
              <input
                type="checkbox"
                checked={draftEnabled}
                disabled={submitting || symmetric || secondDirectionEnabled || thinWallActive || upToVertexActive}
                onChange={(event) => {
                  setDraftEnabled(event.target.checked);
                  if (event.target.checked) {
                    setSymmetric(false);
                    setSecondDirectionEnabled(false);
                    // Onshape 默认 3°；仅在本会话尚无角度时填入。
                    setDraft((prev) => prev.trim() === '' ? '3' : prev);
                  }
                }}
              />
              <span>{t('partStudio.featureDialog.sections.draft')}</span>
            </label>
            {draftEnabled && (
              <React.Fragment>
                {/* 审计 B3（2026-11-16）：角度数值行统一为值行惯用法——° 单位 +
                    禁用计算器（载荷口径不变）。 */}
                <section className="part-studio-feature-dialog__distance" data-field="draft-angle">
                  <ExpressionNumberField
                    id="part-studio-feature-dialog-draft-angle"
                    label={t('partStudio.featureDialog.draftAngleLabel')}
                    numberText={draft}
                    setNumberText={setDraft}
                    expression={draftField.expression}
                    setExpression={draftField.setExpression}
                    kind="angleDeg"
                    unitLabel="°"
                    applicable={draftEnabled}
                    disabled={submitting}
                    validate={(value) => Number.isFinite(value)
                      && value !== 0 && Math.abs(value) < 89}
                    variables={depthVariableList}
                    variablesLoading={variablesLoading}
                    variablesError={variablesError}
                    variablesReady={variablesReady}
                    onCreateVariable={onCreateVariable}
                    variablesDialogActive={variablesDialogActive}
                    storedExpression={storedDraftAngleExpression}
                    storedExpressionUntouchedValue={storedMaterializedDraftAngle}
                    onValidity={draftField.onValidity}
                    onEnter={handleConfirm}
                    inputTestId="part-studio-feature-dialog-draft-angle"
                    expressionLabel={t('partStudio.featureDialog.draftAngleExpressionLabel')}
                  />
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                </section>
                <label
                  className="part-studio-feature-dialog__checkbox"
                  data-testid="part-studio-feature-dialog-draft-reverse"
                >
                  <input
                    type="checkbox"
                    checked={draftPullDirection}
                    onChange={(event) => setDraftPullDirection(event.target.checked)}
                  />
                  <span>{t('partStudio.featureDialog.draftReverseLabel')}</span>
                </label>
              </React.Fragment>
            )}
          </React.Fragment>
        )}

        {/* v1.24 secondDirection（Onshape「第二个终止位置」）：对称已覆盖双向，
            勾选时禁用；首切片方向=契约缺省（主方向相反侧）。 */}
        {extrudeChannel && (
          <React.Fragment>
            <label
              className="part-studio-feature-dialog__checkbox"
              data-testid="part-studio-feature-dialog-second-direction"
            >
              <input
                type="checkbox"
                checked={secondDirectionEnabled}
                disabled={submitting || symmetric || draftEnabled || thinWallActive || upToVertexActive}
                onChange={(event) => {
                  setSecondDirectionEnabled(event.target.checked);
                  if (event.target.checked) setDraftEnabled(false);
                }}
              />
              {/* Onshape live（2026-11-15 extrude-secondEnd-open）：该行标签为
                  「第二个终止位置」，展开后含终止条件 + 深度 + 拔模。拔模后端
                  无第二方向通道 → 诚实禁用。 */}
              <span>{t('partStudio.featureDialog.secondEndLabel')}</span>
            </label>
            {secondDirectionEnabled && !symmetric && (
              <section className="part-studio-feature-dialog__distance" data-field="second-direction">
                {/* Onshape live（2026-11-15 extrude-secondEnd-open）：展开组行序 =
                    终止下拉 → 深度值行 → 拔模（禁用）。深度输入 aria 名保持
                    「第二方向深度」（测试锚点），可见行标签为「深度」。 */}
                <select
                  aria-label={t('partStudio.featureDialog.secondDirectionEndLabel')}
                  className="part-studio-feature-dialog__select"
                  data-testid="part-studio-feature-dialog-second-end"
                  value={secondDirectionEndBound}
                  disabled={submitting}
                  onChange={(event) =>
                    setSecondDirectionEndBound(event.target.value as 'blind' | 'throughAll')}
                >
                  <option value="blind">{t('partStudio.featureDialog.blindLabel')}</option>
                  <option value="throughAll">{t('partStudio.featureDialog.throughAllLabel')}</option>
                </select>
                <label
                  htmlFor="part-studio-feature-dialog-second-depth"
                  className="part-studio-feature-dialog__distance-label"
                >
                  {t('partStudio.featureDialog.depthLabel')}
                </label>
                <ExpressionNumberField
                  id="part-studio-feature-dialog-second-depth"
                  label={t('partStudio.featureDialog.secondDirectionDepthLabel')}
                  numberText={secondDirectionDepth}
                  setNumberText={setSecondDirectionDepth}
                  expression={secondDirectionField.expression}
                  setExpression={secondDirectionField.setExpression}
                  kind="length"
                  unitLabel="mm"
                  applicable={secondDirectionEndBound === 'blind'}
                  disabled={submitting || secondDirectionEndBound === 'throughAll'}
                  variables={depthVariableList}
                  variablesLoading={variablesLoading}
                  variablesError={variablesError}
                  variablesReady={variablesReady}
                  onCreateVariable={onCreateVariable}
                  variablesDialogActive={variablesDialogActive}
                  storedExpression={storedSecondDirectionExpression}
                  storedExpressionUntouchedValue={storedMaterializedSecondDirection}
                  onValidity={secondDirectionField.onValidity}
                  onEnter={handleConfirm}
                  inputTestId="part-studio-feature-dialog-second-depth"
                  expressionLabel={t('partStudio.featureDialog.secondDirectionDepthExpressionLabel')}
                />
                <button
                  type="button"
                  className="part-studio-feature-dialog__calculator"
                  aria-label={t('partStudio.featureDialog.calculatorLabel')}
                  disabled
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                    <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                    <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                    <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                    <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                  </svg>
                </button>
                <label
                  className="part-studio-feature-dialog__checkbox"
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <input type="checkbox" disabled aria-label={t('partStudio.featureDialog.draftLabel')} />
                  <span>{t('partStudio.featureDialog.draftLabel')}</span>
                </label>
              </section>
            )}
          </React.Fragment>
        )}

        {/* 2026-11-15 live（合并范围，仅「加入」）：全部合并（缺省未勾选）→
            省略 mergeScope（契约缺省=自动合并全部上游体）；未勾选 → 有边框
            query field + 目标体 chip。单 body 可直接解析；多 body 须显式目标
            （目标实体下拉）——解析不到则字段留空 + 诚实提示，不发伪作用域。 */}
        {extrudeChannel && nativeOperation === 'add' && (
          <div
            className="part-studio-feature-dialog__merge-scope-group"
            data-testid="part-studio-feature-dialog-merge-scope-group"
          >
            <label
              className="part-studio-feature-dialog__checkbox"
              data-testid="part-studio-feature-dialog-merge-all"
            >
              <input
                type="checkbox"
                aria-label={t('partStudio.featureDialog.mergeAllLabel')}
                checked={mergeAll}
                disabled={submitting}
                onChange={(event) => setMergeAll(event.target.checked)}
              />
              <span>{t('partStudio.featureDialog.mergeAllLabel')}</span>
            </label>
            {!mergeAll && (
              <React.Fragment>
                <div
                  className={`part-studio-feature-dialog__profile-field${mergeScopeBody !== undefined ? '' : ' is-empty'}`}
                  data-testid="part-studio-feature-dialog-merge-scope-field"
                >
                  <label className="part-studio-feature-dialog__query-label">
                    {t('partStudio.featureDialog.mergeScopeLabel')}
                  </label>
                  {mergeScopeBody !== undefined && (
                    <ul className="part-studio-feature-dialog__chips">
                      <li>
                        {/* testid 沿用旧 hint 锚点（真栈 tutorial2 依赖可见性）。 */}
                        <span
                          className="part-studio-feature-dialog__profile-chip"
                          data-testid="part-studio-feature-dialog-merge-scope-hint"
                        >
                          {mergeScopeBody.name && mergeScopeBody.name.trim() !== ''
                            ? mergeScopeBody.name
                            : mergeScopeBody.bodyKey}
                        </span>
                      </li>
                    </ul>
                  )}
                </div>
                {mergeScopeBody === undefined && (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-merge-scope-unresolved-hint"
                  >
                    {t('partStudio.featureDialog.mergeScopeUnresolvedHint')}
                  </p>
                )}
              </React.Fragment>
            )}
          </div>
        )}

        {/* B6 M-A3.2a：extrude「新建实体」复选（结构键）——勾选才在 params 带
            newBody:true；edit 模式回显落库值且禁用（翻转=语义变更，服务端拒收）。 */}
        {newBodyVisible && (
          <label
            className="part-studio-feature-dialog__checkbox"
            data-testid="part-studio-feature-dialog-new-body"
          >
            <input
              type="checkbox"
              checked={effectiveNewBody}
              disabled={mode === 'edit' || submitting}
              onChange={(event) => setNewBody(event.target.checked)}
            />
            <span>{t('partStudio.featureDialog.newBodyLabel')}</span>
          </label>
        )}

        {/* revolve 参数区（M6-b T4）：全方位复选（fullRevolve 缺省 true）+
            角度输入（取消勾选才现；UI 度制，载荷前转弧度——见 handleConfirm）。
            独立于 extrude 距离区（revolve 分支独立构造器）。 */}
        {revolveChannel && (
          <React.Fragment>
            <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-full-revolve">
              <input
                type="checkbox"
                checked={fullRevolve}
                onChange={(event) => setFullRevolve(event.target.checked)}
              />
              <span>{t('partStudio.featureDialog.fullRevolveLabel')}</span>
            </label>
            {!fullRevolve && (
              <section className="part-studio-feature-dialog__angle" data-field="revolve-angle">
                <ExpressionNumberField
                  id="part-studio-feature-dialog-angle"
                  label={t('partStudio.featureDialog.angleLabel')}
                  numberText={angleDegrees}
                  setNumberText={setAngleDegrees}
                  expression={revolveAngleField.expression}
                  setExpression={revolveAngleField.setExpression}
                  kind="angleRadFromDeg"
                  unitLabel="°"
                  applicable={revolveAngleExpressionApplicable}
                  disabled={submitting}
                  validate={(value) => Number.isFinite(value) && value > 0 && value <= 360}
                  variables={depthVariableList}
                  variablesLoading={variablesLoading}
                  variablesError={variablesError}
                  variablesReady={variablesReady}
                  onCreateVariable={onCreateVariable}
                  variablesDialogActive={variablesDialogActive}
                  storedExpression={storedRevolveAngleExpression}
                  storedExpressionUntouchedValue={storedMaterializedRevolveAngle}
                  onValidity={revolveAngleField.onValidity}
                  onEnter={handleConfirm}
                  expressionLabel={t('partStudio.featureDialog.revolveAngleExpressionLabel')}
                />
                <button
                  type="button"
                  className="part-studio-feature-dialog__calculator"
                  aria-label={t('partStudio.featureDialog.calculatorLabel')}
                  disabled
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                    <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                    <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                    <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                    <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                    <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                  </svg>
                </button>
              </section>
            )}
          </React.Fragment>
        )}

        {/* fillet/chamfer 边查询字段（2026-11-15 Onshape live）：单一 query field
            ——空态 26px 蓝底单行（字段本体内点击启动边拾取）/已选态 42px 白底
            （12px 标签 + 13.3333px chips 值行 + ×移除）。DOM 顺序置于参数行之前，
            与 live 行序一致（行序另有 CSS order 兜底）。 */}
        {edgePickChannel && (
          <section
            className="part-studio-feature-dialog__edge-query"
            data-field="edge-query"
            data-testid="part-studio-feature-dialog-edge-query"
          >
            {!hasBodies ? (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-no-body-hint"
              >
                {t('partStudio.featureDialog.noBodyHint')}
              </p>
            ) : !connectionKey ? (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-edge-unpickable"
              >
                {t('partStudio.featureDialog.edgeUnpickable')}
              </p>
            ) : (
              <div
                className={[
                  'part-studio-feature-dialog__profile-field',
                  'part-studio-feature-dialog__edge-field',
                  filletEdges.length === 0 ? 'is-empty' : '',
                  picking ? 'is-picking' : '',
                ].filter(Boolean).join(' ')}
                data-testid="part-studio-feature-dialog-edge-field"
                onClick={(event) => {
                  if (submitting || chamferModeUnsupported) return;
                  if ((event.target as HTMLElement).closest('button') !== null) return;
                  if (picking) stopPick();
                  else startPick();
                }}
              >
                <span className="part-studio-feature-dialog__query-label">
                  {t(chamferChannel
                    ? 'partStudio.featureDialog.chamferEdgesLabel'
                    : 'partStudio.featureDialog.filletEdgesLabel')}
                </span>
                {filletEdges.length > 0 && (
                  <div className="part-studio-feature-dialog__edge-field-value">
                    <ul
                      className="part-studio-feature-dialog__chips"
                      data-testid="part-studio-feature-dialog-edge-chips"
                    >
                      {filletPicks.map((pick, index) => {
                        const edgeIdentity = edgeIdentityViews[index];
                        return (
                        <li
                          key={`${pick.ownerElementId}:${filletEdgeRefKey(pick.ref)}`}
                          className="part-studio-feature-dialog__chip"
                          data-edge-ref-v2={edgeIdentity?.kind === 'v2' ? edgeIdentity.edgeId : undefined}
                          data-edge-ref-body-id={edgeIdentity?.kind === 'v2' ? edgeIdentity.bodyId : undefined}
                        >
                          <span className="part-studio-feature-dialog__chip-label">
                            {t('partStudio.featureDialog.edgeChip', { index: index + 1 })}
                          </span>
                          {edgeIdentity?.kind === 'v2' && (
                            <span
                              className="part-studio-tree-row__v2-badge"
                              data-testid={`feature-dialog-edge-v2-${index}`}
                              title={`${edgeIdentity.bodyId} · ${edgeIdentity.edgeId}`}
                            >
                              {t('partStudio.rpcV2.badge')}
                            </span>
                          )}
                          <button
                            type="button"
                            aria-label={t('partStudio.featureDialog.removeEdge', { index: index + 1 })}
                            className="part-studio-feature-dialog__chip-remove"
                            disabled={submitting || chamferModeUnsupported}
                            onClick={() => {
                              setFilletPicks((prev) => prev.filter((_, i) => i !== index));
                            }}
                          >
                            <SvgClose />
                          </button>
                        </li>
                        );
                      })}
                    </ul>
                    {edgeIdentityCounts.mixed && (
                      <p
                        role="note"
                        className="part-studio-feature-dialog__hint"
                        data-testid="part-studio-feature-dialog-edge-v2-mixed"
                        data-v2-count={edgeIdentityCounts.v2}
                        data-legacy-count={edgeIdentityCounts.legacy}
                      >
                        {t('partStudio.rpcV2.edgeRefsMixed', {
                          v2: edgeIdentityCounts.v2,
                          legacy: edgeIdentityCounts.legacy,
                        })}
                      </p>
                    )}
                    {edgePickTrigger}
                  </div>
                )}
                {filletEdges.length === 0 && edgePickTrigger}
              </div>
            )}
            {/* 审计 A3（2026-11-16）：Onshape live 倒角图元字段接受“面”（面→边
                自动分解），产品拾取器只有边通道、无面分解。常驻诚实提示，避免
                用户选了面却静默无法加入。仅倒角通道（圆角 live 只有边）。 */}
            {chamferChannel && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-chamfer-face-hint"
              >
                {t('partStudio.featureDialog.chamferFaceHint')}
              </p>
            )}
            {edgePickChannel && picking && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-picking-hint"
              >
                {t('partStudio.featureDialog.pickingHint')}
              </p>
            )}

            {/* Critical 1：fillet 的 target 按拾取边父体自动确定（只读显示）；跨体/
                孤儿/消费态 owner → 显式错误 + 禁提交，绝不回落默认 body。
                R2-WEB（review2 P1）：非法 v2/未信任 owner 即使 N≤1 也必须显示
                可见原因（不因单 body 把错误行藏掉）。 */}
            {bodies !== undefined && (activeBodies.length > 1 || filletTargetError !== undefined) && (
              filletTargetError !== undefined ? (
                <p
                  role="alert"
                  className="part-studio-feature-dialog__alert"
                  data-testid="part-studio-feature-dialog-fillet-target-error"
                >
                  {filletTargetError}
                </p>
              ) : filletDerivedBody ? (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-fillet-target-body"
                >
                  {t('partStudio.featureDialog.filletTargetBody', {
                    name: filletDerivedBody.name && filletDerivedBody.name.trim() !== ''
                      ? filletDerivedBody.name
                      : t('partStudio.tree.defaultBodyName', {
                          index: activeBodies.indexOf(filletDerivedBody) + 1,
                        }),
                  })}
                </p>
              ) : null
            )}

            {/* 空边集门禁（M6-b T6）：「选择要圆角的边」+ ✓禁用（filletReady
                判据；无 body 提示在场时让位——同一禁提交因，不双报）。 */}
            {hasBodies && filletEdges.length === 0 && (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-no-edges-hint"
              >
                {t(chamferChannel
                  ? 'partStudio.featureDialog.chamferNoEdgesHint'
                  : 'partStudio.featureDialog.noEdgesHint')}
              </p>
            )}
          </section>
        )}

        {/* fillet/chamfer 参数区（M6-b T6；Slice 1b 增倒角模式）：半径/倒角距离
            +切向延伸复选。倒角按类型显示第二距离或角度；fillet 保持单半径。 */}
        {edgePickChannel && (
          <React.Fragment>
            {/* Onshape live 行序：实体字段 → 切向延伸 → 测量/控制（或倒角测量
                +类型）→ 数值 → 不对称/选项。测量/控制首版只读，禁用不伪造。 */}
            {!chamferChannel && propagateSmoothRow}
            <section className="part-studio-feature-dialog__distance" data-field="measurement">
              <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-measurement">
                {t(chamferChannel ? 'partStudio.featureDialog.chamferMeasurementLabel' : 'partStudio.featureDialog.measurementLabel')}
              </label>
              <select
                id="part-studio-feature-dialog-measurement"
                aria-label={t(chamferChannel ? 'partStudio.featureDialog.chamferMeasurementLabel' : 'partStudio.featureDialog.measurementLabel')}
                className="part-studio-feature-dialog__select"
                value="default"
                disabled
                title={t('partStudio.featureDialog.notImplemented')}
              >
                <option value="default">
                  {t(chamferChannel
                    ? 'partStudio.featureDialog.chamferMeasurementOffset'
                    : 'partStudio.featureDialog.measurementOptions.radius')}
                </option>
              </select>
            </section>
            {!chamferChannel && (
              <section className="part-studio-feature-dialog__distance" data-field="control">
                <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-control">
                  {t('partStudio.featureDialog.controlLabel')}
                </label>
                <select
                  id="part-studio-feature-dialog-control"
                  aria-label={t('partStudio.featureDialog.controlLabel')}
                  className="part-studio-feature-dialog__select"
                  value="default"
                  disabled
                  title={t('partStudio.featureDialog.notImplemented')}
                >
                  <option value="default">{t('partStudio.featureDialog.controlOptions.distance')}</option>
                </select>
              </section>
            )}
            {/* W42 S11：可见横幅紧贴倒角类型行（CSS order 与类型行同排、DOM 在前）。 */}
            {chamferModeWarning}
            {chamferChannel && (
              <section className="part-studio-feature-dialog__distance" data-field="chamfer-type">
                <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-chamfer-type">
                  {t('partStudio.featureDialog.chamferTypeLabel')}
                </label>
                <select
                  id="part-studio-feature-dialog-chamfer-type"
                  aria-label={t('partStudio.featureDialog.chamferTypeLabel')}
                  className="part-studio-feature-dialog__select"
                  // W42 S11：不支持的存量模式不映射成产品模式——下拉只读展示
                  // 落库模式名（0=范围/1=长度/4=角度和距离；未知显示数字）。
                  value={chamferModeUnsupported ? '__storedMode__' : chamferVariant}
                  disabled={submitting || chamferModeUnsupported}
                  onChange={(event) => handleChamferVariantChange(event.target.value as ChamferVariant)}
                >
                  {chamferModeUnsupported && (
                    <option value="__storedMode__">{chamferModeLabel ?? '—'}</option>
                  )}
                  <option value="equal">{t('partStudio.featureDialog.chamferTypeEqual')}</option>
                  <option value="twoDistances">{t('partStudio.featureDialog.chamferTypeTwoDistances')}</option>
                  <option value="distanceAngle">{t('partStudio.featureDialog.chamferTypeDistanceAngle')}</option>
                </select>
              </section>
            )}
            <section className="part-studio-feature-dialog__distance" data-field="radius">
              <ExpressionNumberField
                id="part-studio-feature-dialog-radius"
                label={t(chamferChannel
                  ? (chamferModeUnsupported
                    ? 'partStudio.featureDialog.chamferStoredValue1Label'
                    : chamferVariant === 'twoDistances'
                      ? 'partStudio.featureDialog.chamferDistance1Label'
                      : 'partStudio.featureDialog.chamferDistanceLabel')
                  : 'partStudio.featureDialog.radiusLabel')}
                numberText={radius}
                setNumberText={setRadius}
                expression={chamferChannel ? chamferValue1Field.expression : radiusField.expression}
                setExpression={chamferChannel
                  ? chamferValue1Field.setExpression
                  : radiusField.setExpression}
                kind="length"
                // S11：不支持模式的只读原文不做单位投影（mode 4 的值 1 是角度）。
                unitLabel={chamferModeUnsupported ? '' : 'mm'}
                applicable={chamferChannel || radiusExpressionApplicable}
                disabled={submitting || chamferModeUnsupported}
                variables={depthVariableList}
                variablesLoading={variablesLoading}
                variablesError={variablesError}
                variablesReady={variablesReady}
                onCreateVariable={onCreateVariable}
                variablesDialogActive={variablesDialogActive}
                storedExpression={chamferChannel
                  ? storedChamferValues1Expression
                  : (radiusExpressionApplicable ? storedRadiusExpression : undefined)}
                storedExpressionUntouchedValue={chamferChannel
                  ? storedMaterializedChamferValue1
                  : (radiusExpressionApplicable ? storedMaterializedRadius : undefined)}
                onValidity={chamferChannel
                  ? chamferValue1Field.onValidity
                  : radiusField.onValidity}
                onEnter={handleConfirm}
                expressionLabel={chamferChannel
                  ? t(chamferVariant === 'twoDistances'
                    ? 'partStudio.featureDialog.chamferDistance1ExpressionLabel'
                    : 'partStudio.featureDialog.chamferDistanceExpressionLabel')
                  : (radiusExpressionApplicable
                    ? t('partStudio.featureDialog.radiusExpressionLabel')
                    : undefined)}
                variableTypeField={chamferChannel
                  ? t('partStudio.featureDialog.chamferDistance1Field')
                  : undefined}
              />
              {/* Onshape live（2026-11-15）：数值行右侧参数状态 ± 图标；本产品
                  无参数状态通道——诚实禁用并标注，不伪造可点。 */}
              <button
                type="button"
                className="part-studio-feature-dialog__calculator part-studio-feature-dialog__parameter-state"
                data-testid="part-studio-feature-dialog-radius-state"
                aria-label={t('partStudio.featureDialog.notImplemented')}
                disabled
                title={t('partStudio.featureDialog.notImplemented')}
              >
                <span aria-hidden="true">±</span>
              </button>
            </section>
            {chamferChannel && chamferVariant === 'twoDistances' && (
              <section className="part-studio-feature-dialog__distance" data-field="chamfer-distance2">
                <ExpressionNumberField
                  id="part-studio-feature-dialog-distance2"
                  label={t(chamferModeUnsupported
                    ? 'partStudio.featureDialog.chamferStoredValue2Label'
                    : 'partStudio.featureDialog.chamferDistance2Label')}
                  numberText={chamferDistance2}
                  setNumberText={setChamferDistance2}
                  expression={chamferValue2Field.expression}
                  setExpression={chamferValue2Field.setExpression}
                  kind="length"
                  unitLabel={chamferModeUnsupported ? '' : 'mm'}
                  applicable={chamferValue2ExpressionApplicable}
                  disabled={submitting || chamferModeUnsupported}
                  variables={depthVariableList}
                  variablesLoading={variablesLoading}
                  variablesError={variablesError}
                  variablesReady={variablesReady}
                  onCreateVariable={onCreateVariable}
                  variablesDialogActive={variablesDialogActive}
                  storedExpression={storedChamferValues2Expression}
                  storedExpressionUntouchedValue={storedMaterializedChamferValue2}
                  onValidity={chamferValue2Field.onValidity}
                  onEnter={handleConfirm}
                  expressionLabel={t('partStudio.featureDialog.chamferDistance2ExpressionLabel')}
                  variableTypeField={t('partStudio.featureDialog.chamferDistance2Field')}
                  trailing={(
                    <button
                      type="button"
                      className="part-studio-feature-dialog__calculator part-studio-feature-dialog__parameter-state"
                      data-testid="part-studio-feature-dialog-distance2-state"
                      aria-label={t('partStudio.featureDialog.notImplemented')}
                      disabled
                      title={t('partStudio.featureDialog.notImplemented')}
                    >
                      <span aria-hidden="true">±</span>
                    </button>
                  )}
                />
              </section>
            )}
            {chamferChannel && chamferVariant === 'distanceAngle' && (
              <section className="part-studio-feature-dialog__angle" data-field="chamfer-angle">
                <ExpressionNumberField
                  id="part-studio-feature-dialog-chamfer-angle"
                  label={t(chamferModeUnsupported
                    ? 'partStudio.featureDialog.chamferStoredValue2Label'
                    : 'partStudio.featureDialog.chamferAngleLabel')}
                  numberText={chamferAngleDeg}
                  setNumberText={setChamferAngleDeg}
                  expression={chamferValue2Field.expression}
                  setExpression={chamferValue2Field.setExpression}
                  kind="angleRadFromDeg"
                  unitLabel=""
                  // review P2：角度字段内联创建必须请求 deg（宿主映射 angle）；
                  // 缺省 unitLabel='' 会建 length 变量并被角度量纲门立即拒收。
                  inlineCreateUnit="deg"
                  applicable={chamferValue2ExpressionApplicable}
                  disabled={submitting || chamferModeUnsupported}
                  validate={isChamferAngleDegrees}
                  variables={depthVariableList}
                  variablesLoading={variablesLoading}
                  variablesError={variablesError}
                  variablesReady={variablesReady}
                  onCreateVariable={onCreateVariable}
                  variablesDialogActive={variablesDialogActive}
                  storedExpression={storedChamferValues2Expression}
                  storedExpressionUntouchedValue={storedMaterializedChamferValue2}
                  onValidity={chamferValue2Field.onValidity}
                  onEnter={handleConfirm}
                  expressionLabel={t('partStudio.featureDialog.chamferAngleExpressionLabel')}
                  variableTypeField={t('partStudio.featureDialog.chamferAngleField')}
                  trailing={(
                    <button
                      type="button"
                      className="part-studio-feature-dialog__calculator part-studio-feature-dialog__parameter-state"
                      data-testid="part-studio-feature-dialog-chamfer-angle-state"
                      aria-label={t('partStudio.featureDialog.notImplemented')}
                      disabled
                      title={t('partStudio.featureDialog.notImplemented')}
                    >
                      <span aria-hidden="true">±</span>
                    </button>
                  )}
                />
              </section>
            )}
            {chamferChannel && propagateSmoothRow}
            {!chamferChannel && (
              <React.Fragment>
                {/* 审计 A1（2026-11-16）：不对称/部分圆角/可变圆角/平滑圆角均无实现
                    通道——一律禁用未勾选占位 + 未实现提示（不留无理由的灰控件）。 */}
                <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-asymmetric">
                  <input
                    type="checkbox"
                    checked={false}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                    onChange={() => undefined}
                  />
                  <span>{t('partStudio.featureDialog.asymmetricLabel')}</span>
                </label>
                {[
                  ['partial', 'partStudio.featureDialog.partialFilletLabel', false, false],
                  ['variable', 'partStudio.featureDialog.variableFilletLabel', false, false],
                  // Onshape live + 审计（2026-11-15）：允许边溢出无实现通道——
                  // 禁用未勾选占位 + 未实现提示（旧 enabled+checked 是无 onChange 的假控件）。
                  ['overflow', 'partStudio.featureDialog.allowOverflowLabel', false, false],
                  ['smooth', 'partStudio.featureDialog.smoothFilletLabel', false, false],
                ].map(([key, labelKey, checked, toggle]) => (
                  <label
                    key={String(key)}
                    className="part-studio-feature-dialog__section-toggle part-studio-feature-dialog__section-toggle--flat"
                    data-testid={`part-studio-feature-dialog-fillet-${key}`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checked)}
                      disabled={!toggle}
                      title={t('partStudio.featureDialog.notImplemented')}
                      onChange={key === 'overflow' ? undefined : () => undefined}
                    />
                    <span>{t(String(labelKey))}</span>
                  </label>
                ))}
              </React.Fragment>
            )}
          </React.Fragment>
        )}

        {/* 芯片式实体选择框（os-31）。M6-a T6 分叉：拉伸新建 = 草图通道——
            草图下拉 + 面域下拉（regions>1 才现）+ 选中回显 chip（采集规格
            「Sketch 1 的 面」形态）；无草图/无面域 → 诚实提示 + 提交禁用。
            M6-b T6 分叉：fillet 新建 = 边 chips + 添加边（对话框驱动拾取）。
            其余（edit/非通道特征/壳期）保持通用 chips + 快速拾取不动。 */}
        {!edgePickChannel && (
        <section
          className="part-studio-feature-dialog__entities"
          data-channel={sketchChannel ? 'sketch' : undefined}
        >
          {/* mirror/pattern：实体字段单独渲染为 live query field（标签在字段内），
              booleanBodies：工具字段自带「工具」标签——都不渲染旧表头。 */}
          {!mirrorChannel && !booleanBodiesChannel && !patternChannel
            && !loftChannel && !sweepChannel && (
            <div className="part-studio-feature-dialog__entities-header">
              {/* 草图通道（拉伸/旋转）：标签移入字段内部（Onshape query field
                  形态，空态 26px 蓝底 / 已选态 42px 白底）。 */}
              {!sketchChannel && (
                <span className="part-studio-feature-dialog__entities-label">
                  {chamferChannel
                    ? t('partStudio.featureDialog.chamferEdgesLabel')
                    : filletChannel
                      ? t('partStudio.featureDialog.filletEdgesLabel')
                      : sweepChannel
                          ? t('partStudio.featureDialog.sweepSketchesLabel')
                          : loftChannel
                            ? t('partStudio.featureDialog.loftSectionsLabel')
                            : t('partStudio.featureDialog.entitiesLabel')}
                </span>
              )}
              {!sketchChannel && !edgePickChannel && !loftChannel && !sweepChannel
                && !patternChannel && (
                <button
                  type="button"
                  className="part-studio-feature-dialog__fast-pick"
                  onClick={handleFastPick}
                >
                  {t('partStudio.featureDialog.fastPick')}
                </button>
              )}
            </div>
          )}

          {/* pattern（2026-11-15 live）：`要阵列化的图元` query field——空态 26px
              蓝底单行，已选态 42px 白底 label + chips。整件阵列无逐体子集通道，
              chips 只读（无假 ×）——title 说明作用范围（同 mirror 口径）。 */}
          {patternChannel && (
            <div
              className={`part-studio-feature-dialog__profile-field${activeBodies.length === 0 ? ' is-empty' : ''}`}
              data-testid="part-studio-feature-dialog-pattern-entities"
              title={t('partStudio.featureDialog.patternEntitiesReadOnlyHint')}
            >
              <span className="part-studio-feature-dialog__query-label">
                {t('partStudio.featureDialog.patternParametersLabel')}
              </span>
              {activeBodies.length > 0 && (
                <ul className="part-studio-feature-dialog__chips">
                  {activeBodies.map((body, index) => (
                    <li key={body.bodyKey} className="part-studio-feature-dialog__chip">
                      <span className="part-studio-feature-dialog__chip-label">{bodyOptionLabel(body, index)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Onshape live（2026-11-15）：mirror 实体字段 = `要镜像的图元` query
              field（12px 标签 + 42px 选中 chips；无体=26px 浅蓝空态）。整件镜像
              无逐体子集通道，chips 只读（无假 ×）——title 说明作用范围。 */}
          {mirrorChannel && (
            <div
              className={`part-studio-feature-dialog__profile-field${activeBodies.length === 0 ? ' is-empty' : ''}`}
              data-testid="part-studio-feature-dialog-mirror-entities"
              title={t('partStudio.featureDialog.mirrorEntitiesReadOnlyHint')}
            >
              <span className="part-studio-feature-dialog__query-label">
                {t('partStudio.featureDialog.mirrorEntitiesLabel')}
              </span>
              {activeBodies.length > 0 && (
                <ul className="part-studio-feature-dialog__chips">
                  {activeBodies.map((body, index) => (
                    <li key={body.bodyKey} className="part-studio-feature-dialog__chip">
                      <span className="part-studio-feature-dialog__chip-label">{bodyOptionLabel(body, index)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* B6 M-A3.2a：目标实体（N>1 active authored body 的显式写目标）——
              值进 op.targetBodyId（不是 params）；newBody 时隐藏（新体由本 op 创建）。
              手动选择仅给无拾取耦合的 insert 通道；fillet/chamfer/shell 走下方
              自动推导/禁用（Critical 1）。单 body/读面不可用保持 legacy 载荷。 */}
          {targetSelectorVisible && (
            <section
              className="part-studio-feature-dialog__distance"
              data-testid="part-studio-feature-dialog-target-body"
            >
              <label
                className="part-studio-feature-dialog__distance-label"
                htmlFor="part-studio-feature-dialog-target-body"
              >
                {t('partStudio.featureDialog.targetBodyLabel')}
              </label>
              <select
                id="part-studio-feature-dialog-target-body"
                aria-label={t('partStudio.featureDialog.targetBodyLabel')}
                className="part-studio-feature-dialog__select"
                value={effectiveTargetBodyKey}
                disabled={submitting}
                onChange={(event) => setTargetBodyKey(event.target.value)}
              >
                {activeBodies.map((body, index) => (
                  <option key={body.bodyKey} value={body.bodyKey}>
                    {bodyOptionLabel(body, index)}
                  </option>
                ))}
              </select>
            </section>
          )}

          {/* chamfer/shell：工具体/owner 通道未接线（gated）——显式禁提交，不默认 target。 */}
          {unownedTargetChannel && (
            <p
              role="note"
              className="part-studio-feature-dialog__hint"
              data-testid="part-studio-feature-dialog-unowned-target-hint"
            >
              {t('partStudio.featureDialog.unownedTargetHint')}
            </p>
          )}

          {/* B6 M-A4.2a：body boolean 通道——target 单选（active authored，缺省首个）+
              tools 多选（active authored；目标行常态禁用；冲突态保持可点以便解选）+
              operation（unite/subtract；intersect 禁用+提示）+ keepTools（缺省 false；
              消费提示 / true → I3 工具链锁提示）。读面不可用/体不足为整面门禁，
              不渲染半残字段。 */}
          {booleanBodiesChannel && (
            booleanBodiesUnavailable ? (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-boolean-bodies-unavailable"
              >
                {bodiesError !== undefined
                  ? t('partStudio.featureDialog.bodiesUnavailableHint', { message: bodiesError })
                  : t('partStudio.featureDialog.booleanBodiesUnavailableHint')}
              </p>
            ) : booleanBodiesNeedsTwo ? (
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-boolean-needs-two-hint"
              >
                {t('partStudio.featureDialog.booleanBodiesNeedsTwoHint')}
              </p>
            ) : bodies === undefined ? (
              // 读面刷新中（bodies 尚未落定）——全局 bodiesLoading 提示已呈现，
              // 此处不渲染半残字段（N 未知）。
              null
            ) : (
              <React.Fragment>
                <section className="part-studio-feature-dialog__distance">
                  <label
                    className="part-studio-feature-dialog__distance-label"
                    htmlFor="part-studio-feature-dialog-boolean-target"
                  >
                    {t('partStudio.featureDialog.booleanBodiesTargetLabel')}
                  </label>
                  <select
                    id="part-studio-feature-dialog-boolean-target"
                    aria-label={t('partStudio.featureDialog.booleanBodiesTargetLabel')}
                    className="part-studio-feature-dialog__select"
                    value={booleanEffectiveTargetKey}
                    disabled={submitting}
                    onChange={(event) => handleBooleanTargetChange(event.target.value)}
                  >
                    {activeBodies.map((body, index) => (
                      <option key={body.bodyKey} value={body.bodyKey}>
                        {bodyOptionLabel(body, index)}
                      </option>
                    ))}
                  </select>
                </section>

                {/* 2026-11-15 live：工具字段 = 12px「工具」标签 + 逐体复选
                    （无 query picker 证据，不造多选拾取）。操作唯一权威在顶部
                    并集/差集/相交页签（旧「运算」下拉已删除）。 */}
                <div
                  role="group"
                  aria-label={t('partStudio.featureDialog.booleanBodiesToolsLabel')}
                  data-testid="part-studio-feature-dialog-boolean-tools"
                  className="part-studio-feature-dialog__boolean-tools-field"
                >
                  <span className="part-studio-feature-dialog__query-label">
                    {t('partStudio.featureDialog.booleanBodiesToolsLabel')}
                  </span>
                  {activeBodies.map((body, index) => {
                    const isTarget = body.bodyKey === booleanEffectiveTargetKey;
                    const checked = booleanEffectiveToolKeys.includes(body.bodyKey);
                    return (
                      <label
                        key={body.bodyKey}
                        className="part-studio-feature-dialog__checkbox"
                        data-testid={`part-studio-feature-dialog-boolean-tool-${body.bodyKey}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          // 目标行不可再选为工具；但已是工具时（无 pruned 的冲突态）
                          // 保持可点，否则用户无法解选（错误面见下方 alert）。
                          disabled={submitting || (isTarget && !checked)}
                          onChange={() => handleToggleBooleanTool(body.bodyKey)}
                        />
                        <span>{bodyOptionLabel(body, index)}</span>
                      </label>
                    );
                  })}
                </div>

                <label
                  className="part-studio-feature-dialog__checkbox"
                  data-testid="part-studio-feature-dialog-boolean-keep-tools"
                >
                  <input
                    type="checkbox"
                    checked={booleanKeepTools}
                    disabled={submitting}
                    onChange={(event) => setBooleanKeepTools(event.target.checked)}
                  />
                  <span>{t('partStudio.featureDialog.booleanBodiesKeepToolsLabel')}</span>
                </label>

                {/* live 行序：工具组 → 保留工具 → 目标/工具体提示行收尾。
                    目标在工具（alert）/未选工具（hint）不静默。 */}
                {booleanBodiesTargetInTools ? (
                  <p
                    role="alert"
                    className="part-studio-feature-dialog__alert"
                    data-testid="part-studio-feature-dialog-boolean-target-in-tools"
                  >
                    {t('partStudio.featureDialog.booleanBodiesTargetInToolsError')}
                  </p>
                ) : booleanBodiesToolsMissing ? (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-boolean-tools-missing-hint"
                  >
                    {t('partStudio.featureDialog.booleanBodiesToolsMissingHint')}
                  </p>
                ) : null}
                {/* 消费语义（false）/ I3 工具链锁（true）二选一提示——不静默。 */}
                {booleanKeepTools ? (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-boolean-tool-lock-hint"
                  >
                    {t('partStudio.featureDialog.booleanBodiesToolLockHint')}
                  </p>
                ) : (
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-boolean-consume-hint"
                  >
                    {t('partStudio.featureDialog.booleanBodiesConsumeHint')}
                  </p>
                )}
              </React.Fragment>
            )
          )}

          {/* B4 mirror 通道：世界平面下拉（XY/YZ/XZ——过世界原点；首版无任意面/基准面引用）。
              无上游实体 → 诚实提示 + 提交禁用（requiresUpstream；后端 op 边界同口径拒收）。
              keepOriginal 恒 true（首版保留原体并与镜像体 Unite），无额外输入。 */}
          {mirrorChannel && (
            <React.Fragment>
              {mirrorUpstreamMissing ? (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-mirror-needs-body-hint"
                >
                  {t('partStudio.featureDialog.mirrorNeedsBodyHint')}
                </p>
              ) : (
                <React.Fragment>
                  {/* 2026-11-08 live 证据 mirror-feature-scope-20261108：作用域
                      零件镜像/特征镜像/面镜像——选择器已上移到 live 模式行
                      （页面顶部），此处不再重复「镜像范围」行。 */}
                  {mirrorScope === 'feature' && (
                    <React.Fragment>
                      <section className="part-studio-feature-dialog__distance" data-field="mirror-source-feature">
                        <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-mirror-source">
                          {t('partStudio.featureDialog.mirrorSourceFeatureLabel')}
                        </label>
                        <select
                          id="part-studio-feature-dialog-mirror-source"
                          aria-label={t('partStudio.featureDialog.mirrorSourceFeatureLabel')}
                          className="part-studio-feature-dialog__select"
                          value={mirrorSourceFeatureId}
                          disabled={submitting}
                          onChange={(event) => setMirrorSourceFeatureId(event.target.value)}
                          data-testid="part-studio-feature-dialog-mirror-source"
                        >
                          <option value="">{t('partStudio.featureDialog.mirrorSourceFeaturePlaceholder')}</option>
                          {features.map((feature) => (
                            <option key={feature.id} value={feature.id}>{feature.label}</option>
                          ))}
                        </select>
                      </section>
                      {features.length === 0 && (
                        <p
                          role="note"
                          className="part-studio-feature-dialog__hint"
                          data-testid="part-studio-feature-dialog-mirror-source-empty-hint"
                        >
                          {t('partStudio.featureDialog.mirrorSourceFeatureEmptyHint')}
                        </p>
                      )}
                      <p
                        role="note"
                        className="part-studio-feature-dialog__hint"
                        data-testid="part-studio-feature-dialog-mirror-feature-hint"
                      >
                        {t('partStudio.featureDialog.mirrorFeatureHint')}
                      </p>
                    </React.Fragment>
                  )}
                  {mirrorScope === 'body' && mirrorPlaneLineReadOnly && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-plane-line-readonly-hint"
                    >
                      {t('partStudio.featureDialog.mirrorPlaneLineReadOnlyHint')}
                    </p>
                  )}
                  {mirrorFaceReadOnly && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-face-readonly-hint"
                    >
                      {t('partStudio.featureDialog.mirrorFaceReadOnlyHint')}
                    </p>
                  )}
                  {mirrorFaceMultiple && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-face-multiple-hint"
                    >
                      {t('partStudio.featureDialog.mirrorFaceMultipleHint', { count: initialMirrorFaces.length })}
                    </p>
                  )}
                  {mirrorFaceMissing && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-face-missing-hint"
                    >
                      {t('partStudio.featureDialog.mirrorFaceMissingHint')}
                    </p>
                  )}
                  {mirrorFaceOwnerMismatch && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-face-owner-mismatch-hint"
                    >
                      {t('partStudio.featureDialog.mirrorFaceOwnerMismatchHint')}
                    </p>
                  )}
                  {/* 镜像平面 = live query field 外壳（12px 标签 + 无边框世界
                      平面下拉 + 装饰时钟）。planeLine/faceRef 只读语义不变。 */}
                  <section className="part-studio-feature-dialog__axis-field" data-field="mirror-plane">
                    <span className="part-studio-feature-dialog__query-label">
                      {t('partStudio.featureDialog.mirrorPlaneLabel')}
                    </span>
                    <select
                      id="part-studio-feature-dialog-mirror-plane"
                      aria-label={t('partStudio.featureDialog.mirrorPlaneLabel')}
                      className="part-studio-feature-dialog__select part-studio-feature-dialog__mirror-plane"
                      value={mirrorPlaneChoice}
                      disabled={submitting || mirrorPlaneLineReadOnly || mirrorFaceReadOnly}
                      onChange={(event) => setMirrorPlaneChoice(event.target.value as MirrorParams['plane'] | 'FACE')}
                    >
                      <option value="XY">{t('partStudio.featureDialog.mirrorPlaneOptions.XY')}</option>
                      <option value="YZ">{t('partStudio.featureDialog.mirrorPlaneOptions.YZ')}</option>
                      <option value="XZ">{t('partStudio.featureDialog.mirrorPlaneOptions.XZ')}</option>
                      {mirrorScope === 'body' && (
                        <option value="FACE" disabled={mirrorFaceRef === undefined}>
                          {t('partStudio.featureDialog.mirrorPlaneOptions.face')}
                        </option>
                      )}
                    </select>
                    <span className="part-studio-feature-dialog__axis-clock" aria-hidden="true">
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" />
                        <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeLinecap="round" />
                      </svg>
                    </span>
                  </section>
                  {/* 特征镜像 live 行（SCOPE08）：镜像平面之后 = 重新应用特征；
                      后端无该通道——禁用未勾选 + 未实现理由。 */}
                  {mirrorScope === 'feature' && (
                    <label
                      className="part-studio-feature-dialog__checkbox"
                      data-testid="part-studio-feature-dialog-mirror-reapply-features"
                      title={t('partStudio.featureDialog.notImplemented')}
                    >
                      <input type="checkbox" checked={false} disabled />
                      <span>{t('partStudio.featureDialog.mirrorReapplyFeaturesLabel')}</span>
                    </label>
                  )}
                  {mirrorPlaneChoice === 'FACE' && mirrorFaceRef !== undefined && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-mirror-face-hint"
                    >
                      {t('partStudio.featureDialog.mirrorFaceHint', {
                        face: `${mirrorFaceRef.nodeId}:${mirrorFaceRef.entityId}`,
                      })}
                    </p>
                  )}
                  {/* 范围提示（世界平面/选中面 + 保留原体；服务端保持同一语义）。 */}
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-mirror-scope-hint"
                  >
                    {mirrorScope === 'body'
                      ? t('partStudio.featureDialog.mirrorScopeHint')
                      : t('partStudio.featureDialog.mirrorFeatureScopeHint')}
                  </p>
                </React.Fragment>
              )}
            </React.Fragment>
          )}

          {/* B5 pattern 通道：PART/body 级阵列参数——kind（linear/circular）+ count
              （含原件，≥2）+ spacing（linear，>0）/ angle（circular，(0,360] 度）+
              axis（linear 世界 X/Y/Z；circular 锁定 Z）。无上游实体 → 诚实提示 +
              提交禁用（requiresUpstream；后端 op 边界同口径拒收）。 */}
          {patternChannel && (
            <React.Fragment>
              {patternUpstreamMissing ? (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-pattern-needs-body-hint"
                >
                  {t('partStudio.featureDialog.patternNeedsBodyHint')}
                </p>
              ) : (
                <React.Fragment>
                  <section
                    className="part-studio-feature-dialog__distance"
                    data-field="pattern-count"
                    title={t('partStudio.featureDialog.patternCountHint')}
                  >
                    <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-pattern-count">
                      {t(patternCenteredActive
                        ? 'partStudio.featureDialog.patternCountLabelCentered'
                        : 'partStudio.featureDialog.patternCountLabel')}
                    </label>
                    <input
                      id="part-studio-feature-dialog-pattern-count"
                      type="text"
                      inputMode="numeric"
                      aria-label={t(patternCenteredActive
                        ? 'partStudio.featureDialog.patternCountLabelCentered'
                        : 'partStudio.featureDialog.patternCountLabel')}
                      className="part-studio-feature-dialog__input"
                      value={patternCount}
                      disabled={submitting}
                      onChange={(event) => setPatternCount(event.target.value)}
                    />
                  </section>
                  {patternKind === 'linear' ? (
                    <section className="part-studio-feature-dialog__distance" data-field="pattern-spacing">
                      {/* ADR-0020 S6：线性间距 = 通用表达式数值字段（S4c 同一
                          聚焦/失焦、`#` 补全/内联创建、错误本地化引擎）。 */}
                      <ExpressionNumberField
                        id="part-studio-feature-dialog-pattern-spacing"
                        label={t('partStudio.featureDialog.patternSpacingLabel')}
                        numberText={patternSpacing}
                        setNumberText={setPatternSpacing}
                        expression={patternSpacingField.expression}
                        setExpression={patternSpacingField.setExpression}
                        kind="length"
                        unitLabel=""
                        applicable={patternSpacingExpressionApplicable}
                        disabled={submitting}
                        variables={depthVariableList}
                        variablesLoading={variablesLoading}
                        variablesError={variablesError}
                        variablesReady={variablesReady}
                        onCreateVariable={onCreateVariable}
                        variablesDialogActive={variablesDialogActive}
                        storedExpression={storedPatternSpacingExpression}
                        storedExpressionUntouchedValue={storedMaterializedPatternSpacing}
                        onValidity={patternSpacingField.onValidity}
                        onEnter={handleConfirm}
                        expressionLabel={t('partStudio.featureDialog.patternSpacingExpressionLabel')}
                        variableTypeField={t('partStudio.featureDialog.patternSpacingField')}
                      />
                    </section>
                  ) : (
                    <section className="part-studio-feature-dialog__angle" data-field="pattern-angle">
                      {/* ADR-0020 S12：总角度 = 通用表达式数值字段（kind angleDeg，
                          度制直出；`#` 补全/内联创建按 deg 建 angle 变量）。 */}
                      <ExpressionNumberField
                        id="part-studio-feature-dialog-pattern-angle"
                        label={t('partStudio.featureDialog.patternAngleLabel')}
                        numberText={patternAngle}
                        setNumberText={setPatternAngle}
                        expression={patternAngleField.expression}
                        setExpression={patternAngleField.setExpression}
                        kind="angleDeg"
                        unitLabel=""
                        applicable={patternAngleExpressionApplicable}
                        disabled={submitting}
                        validate={(value) => Number.isFinite(value) && value > 0 && value <= 360}
                        inlineCreateUnit="deg"
                        variables={depthVariableList}
                        variablesLoading={variablesLoading}
                        variablesError={variablesError}
                        variablesReady={variablesReady}
                        onCreateVariable={onCreateVariable}
                        variablesDialogActive={variablesDialogActive}
                        storedExpression={storedPatternAngleExpression}
                        storedExpressionUntouchedValue={storedMaterializedPatternAngle}
                        onValidity={patternAngleField.onValidity}
                        onEnter={handleConfirm}
                        inputTestId="part-studio-feature-dialog-pattern-angle"
                        expressionLabel={t('partStudio.featureDialog.patternAngleExpressionLabel')}
                        variableTypeField={t('partStudio.featureDialog.patternAngleField')}
                      />
                    </section>
                  )}
                  {/* 2026-11-15 live：方向 = query field 外壳（标签 + 世界轴下拉
                      + 行尾双向翻转钮=反向）。后端 PatternParams.axis 只有世界
                      X/Y/Z，不支持任意边/面方向——下拉保留既有可访问名「方向轴」，
                      反向从独立复选框移入本字段（aria-pressed 表达反向态）。 */}
                  <section
                    className="part-studio-feature-dialog__axis-field"
                    data-field="pattern-direction"
                    data-testid="part-studio-feature-dialog-pattern-direction"
                  >
                    <span className="part-studio-feature-dialog__query-label">
                      {t('partStudio.featureDialog.patternDirectionLabel')}
                    </span>
                    <select
                      aria-label={t('partStudio.featureDialog.patternAxisLabel')}
                      className="part-studio-feature-dialog__select part-studio-feature-dialog__pattern-axis"
                      value={patternKind === 'circular' ? 'Z' : patternAxis}
                      disabled={submitting || patternKind === 'circular'}
                      onChange={(event) => setPatternAxis(event.target.value as PatternParams['axis'])}
                    >
                      <option value="X">{t('partStudio.featureDialog.patternAxisOptions.X')}</option>
                      <option value="Y">{t('partStudio.featureDialog.patternAxisOptions.Y')}</option>
                      <option value="Z">{t('partStudio.featureDialog.patternAxisOptions.Z')}</option>
                    </select>
                    {patternKind === 'linear' && (
                      <button
                        type="button"
                        className="part-studio-feature-dialog__direction-flip"
                        aria-label={t('partStudio.featureDialog.directionOptions.backward')}
                        aria-pressed={patternOppositeDirection}
                        title={t('partStudio.featureDialog.directionOptions.backward')}
                        disabled={submitting}
                        onClick={() => setPatternOppositeDirection((prev) => !prev)}
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                          <path
                            d="M2 5h9M8 2l3 3-3 3M14 11H5M8 8l-3 3 3 3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    )}
                  </section>
                  {/* v1.49（ADR-0007 切片 6）：居中线性阵列——N 为每侧实例数（含原件），
                      总实例数 2N−1；圆周不支持居中（服务端 zod 同口径拒收）。 */}
                  <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-pattern-centered">
                    <input
                      type="checkbox"
                      checked={patternCenteredActive}
                      disabled={submitting || patternKind === 'circular'}
                      onChange={(event) => setPatternCentered(event.target.checked)}
                    />
                    <span>{t('partStudio.featureDialog.centerLabel')}</span>
                  </label>
                  {patternCenteredActive && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-pattern-centered-hint"
                    >
                      {t('partStudio.featureDialog.patternCenteredHint')}
                    </p>
                  )}
                  <label className="part-studio-feature-dialog__section-toggle part-studio-feature-dialog__section-toggle--flat" data-testid="part-studio-feature-dialog-pattern-second-direction">
                    <input
                      type="checkbox"
                      checked={patternKind === 'linear' && patternSecondEnabled}
                      disabled={submitting || patternKind === 'circular'}
                      onChange={(event) => setPatternSecondEnabled(event.target.checked)}
                    />
                    <span>{t('partStudio.featureDialog.secondDirectionLabel')}</span>
                  </label>
                  {patternSecondActive && (
                    <React.Fragment>
                      <section className="part-studio-feature-dialog__distance" data-field="pattern-second-count">
                        <label className="part-studio-feature-dialog__distance-label" htmlFor="part-studio-feature-dialog-pattern-second-count">
                          {t(patternSecondCenteredActive
                            ? 'partStudio.featureDialog.patternSecondCountLabelCentered'
                            : 'partStudio.featureDialog.patternSecondCountLabel')}
                        </label>
                        <input
                          id="part-studio-feature-dialog-pattern-second-count"
                          type="text"
                          inputMode="numeric"
                          aria-label={t(patternSecondCenteredActive
                            ? 'partStudio.featureDialog.patternSecondCountLabelCentered'
                            : 'partStudio.featureDialog.patternSecondCountLabel')}
                          className="part-studio-feature-dialog__input"
                          value={patternSecondCount}
                          disabled={submitting}
                          onChange={(event) => setPatternSecondCount(event.target.value)}
                          data-testid="part-studio-feature-dialog-pattern-second-count"
                        />
                      </section>
                      <section className="part-studio-feature-dialog__distance" data-field="pattern-second-spacing">
                        {/* ADR-0020 S9：第二方向间距 = 通用表达式数值字段（与第一
                            方向同引擎；表达式只在嵌套 secondDirection 对象内提交）。 */}
                        <ExpressionNumberField
                          id="part-studio-feature-dialog-pattern-second-spacing"
                          label={t('partStudio.featureDialog.patternSecondSpacingLabel')}
                          numberText={patternSecondSpacing}
                          setNumberText={setPatternSecondSpacing}
                          expression={patternSecondSpacingField.expression}
                          setExpression={patternSecondSpacingField.setExpression}
                          kind="length"
                          unitLabel=""
                          applicable={patternSecondSpacingExpressionApplicable}
                          disabled={submitting}
                          variables={depthVariableList}
                          variablesLoading={variablesLoading}
                          variablesError={variablesError}
                          variablesReady={variablesReady}
                          onCreateVariable={onCreateVariable}
                          variablesDialogActive={variablesDialogActive}
                          storedExpression={storedPatternSecondSpacingExpression}
                          storedExpressionUntouchedValue={storedMaterializedPatternSecondSpacing}
                          onValidity={patternSecondSpacingField.onValidity}
                          onEnter={handleConfirm}
                          inputTestId="part-studio-feature-dialog-pattern-second-spacing"
                          expressionLabel={t('partStudio.featureDialog.patternSecondSpacingExpressionLabel')}
                          variableTypeField={t('partStudio.featureDialog.patternSecondSpacingField')}
                        />
                      </section>
                      <select
                        aria-label={t('partStudio.featureDialog.patternSecondAxisLabel')}
                        className="part-studio-feature-dialog__select part-studio-feature-dialog__pattern-axis"
                        value={patternSecondAxis}
                        disabled={submitting}
                        onChange={(event) => setPatternSecondAxis(event.target.value as PatternParams['axis'])}
                        data-testid="part-studio-feature-dialog-pattern-second-axis"
                      >
                        <option value="X">{t('partStudio.featureDialog.patternAxisOptions.X')}</option>
                        <option value="Y">{t('partStudio.featureDialog.patternAxisOptions.Y')}</option>
                        <option value="Z">{t('partStudio.featureDialog.patternAxisOptions.Z')}</option>
                      </select>
                      <label className="part-studio-feature-dialog__checkbox" data-testid="part-studio-feature-dialog-pattern-second-centered">
                        <input
                          type="checkbox"
                          aria-label={t('partStudio.featureDialog.patternSecondCenteredLabel')}
                          checked={patternSecondCenteredActive}
                          disabled={submitting}
                          onChange={(event) => setPatternSecondCentered(event.target.checked)}
                        />
                        <span>{t('partStudio.featureDialog.centerLabel')}</span>
                      </label>
                      <p
                        role="note"
                        className="part-studio-feature-dialog__hint"
                        data-testid="part-studio-feature-dialog-pattern-second-hint"
                      >
                        {t('partStudio.featureDialog.patternSecondHint')}
                      </p>
                    </React.Fragment>
                  )}
                  {/* 2026-11-15 live：跳过实例行在 live 可用；后端无逐实例点选/
                      跳过通道——禁用占位 + 未实现提示（诚实，不造假勾选）。 */}
                  <label
                    className="part-studio-feature-dialog__section-toggle part-studio-feature-dialog__section-toggle--flat"
                    data-testid="part-studio-feature-dialog-pattern-skip-instances"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.skipInstancesLabel')}</span>
                  </label>
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint"
                    data-testid="part-studio-feature-dialog-pattern-scope-hint"
                  >
                    {t('partStudio.featureDialog.patternScopeHint')}
                  </p>
                </React.Fragment>
              )}
            </React.Fragment>
          )}

          {/* B2 loft 通道（v1.69 多截面）：≥2 截面草图按序选择（每草图取最大面域）。
              不足两张 → 诚实提示 + 提交禁用；截面互不相同（同草图重复=退化放样，
              服务端 zod 同口径拒收）。
              2026-11-15 live 对齐：有序截面 = `轮廓` query field（42px 选中皮肤）；
              其下 `终止形态` 可折叠组 + 引导线/路径/连接/等参线禁用行——LoftParams
              无这些字段，全部诚实禁用（title=未实现），不提供假通道。 */}
          {loftChannel && (
            <React.Fragment>
              {sketchOptions.length < 2 ? (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-loft-needs-two-hint"
                >
                  {t('partStudio.featureDialog.loftNeedsTwoSketchesHint')}
                </p>
              ) : (
                <React.Fragment>
                  <div
                    className="part-studio-feature-dialog__profile-field part-studio-feature-dialog__profile-field--query is-selected"
                    data-testid="part-studio-feature-dialog-loft-profile-field"
                  >
                    <span className="part-studio-feature-dialog__query-label">
                      {t('partStudio.featureDialog.loftProfileFieldLabel')}
                    </span>
                    {loftSketchIds.map((sectionId, index) => (
                      <div key={index} className="part-studio-feature-dialog__loft-section-row">
                        <select
                          aria-label={t('partStudio.featureDialog.loftSectionLabel', { index: index + 1 })}
                          className="part-studio-feature-dialog__select"
                          value={sectionId}
                          disabled={submitting}
                          onChange={(event) => setLoftSection(index, event.target.value)}
                        >
                          <option value="" disabled>
                            {t('partStudio.featureDialog.sketchPlaceholder')}
                          </option>
                          {sketchOptions.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {loftSketchIds.length > 2 && (
                          <button
                            type="button"
                            className="part-studio-feature-dialog__loft-remove"
                            aria-label={t('partStudio.featureDialog.loftRemoveSection', { index: index + 1 })}
                            title={t('partStudio.featureDialog.loftRemoveSection', { index: index + 1 })}
                            disabled={submitting}
                            onClick={() => removeLoftSection(index)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      className="part-studio-feature-dialog__loft-add"
                      data-testid="part-studio-feature-dialog-loft-add-section"
                      disabled={submitting || loftSketchIds.length >= sketchOptions.length}
                      onClick={addLoftSection}
                    >
                      {t('partStudio.featureDialog.loftAddSection')}
                    </button>
                  </div>
                  {/* v1.90 C3：v2 截面行 → 该 output 的有序面域多选（同一草图多个
                      region = 连续截面）；候选只来自严格 output，空选禁提交。 */}
                  {loftSketchIds.map((sectionId, index) => {
                    if (sectionId === '') return null;
                    const probe = v2AuxProbes.get(sectionId);
                    if (probe === undefined) {
                      return v2AuxActive ? (
                        <p
                          key={`loft-v2-pending-${index}`}
                          role="note"
                          className="part-studio-feature-dialog__hint"
                          data-testid={`part-studio-feature-dialog-loft-section-v2-pending-${index}`}
                        >
                          {t('partStudio.featureDialog.v2AuxPending')}
                        </p>
                      ) : null;
                    }
                    if (probe.kind === 'issue') {
                      return (
                        <p
                          key={`loft-v2-error-${index}`}
                          role="alert"
                          className="part-studio-feature-dialog__alert"
                          data-testid={`part-studio-feature-dialog-loft-section-v2-error-${index}`}
                          data-v2-code={probe.issue.code}
                          data-v2-path={probe.issue.path}
                        >
                          {t('partStudio.featureDialog.v2OutputUnavailable', {
                            code: probe.issue.code,
                            path: probe.issue.path,
                          })}
                        </p>
                      );
                    }
                    if (probe.kind !== 'v2') return null;
                    const selectedRegionIndices = loftSectionRegions[sectionId] ?? [];
                    return (
                      <div
                        key={`loft-v2-regions-${index}`}
                        className="part-studio-feature-dialog__v2-section-regions"
                        data-testid={`part-studio-feature-dialog-loft-section-regions-${index}`}
                        data-sketch-id={sectionId}
                        data-region-count={probe.view.regions.length}
                      >
                        <span className="part-studio-feature-dialog__query-label">
                          {t('partStudio.featureDialog.v2LoftSectionRegionsLabel', { index: index + 1 })}
                        </span>
                        {probe.view.regions.length === 0 ? (
                          <span
                            className="part-studio-feature-dialog__profile-empty"
                            data-testid={`part-studio-feature-dialog-loft-section-no-regions-${index}`}
                          >
                            {t('partStudio.featureDialog.v2SweepNoRegionHint')}
                          </span>
                        ) : (
                          <ul className="part-studio-feature-dialog__chips">
                            {probe.view.regions.map((region) => (
                              <li key={region.regionId}>
                                <button
                                  type="button"
                                  className="part-studio-feature-dialog__profile-chip"
                                  aria-pressed={selectedRegionIndices.includes(region.regionIndex)}
                                  data-region-id={region.regionId}
                                  data-region-index={region.regionIndex}
                                  disabled={submitting}
                                  onClick={() => toggleLoftSectionRegion(sectionId, region.regionIndex)}
                                >
                                  {t('partStudio.featureDialog.regionOption', {
                                    index: region.regionIndex + 1,
                                    area: region.area,
                                  })}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {selectedRegionIndices.length === 0 && probe.view.regions.length > 0 && (
                          <span
                            className="part-studio-feature-dialog__profile-empty"
                            data-testid={`part-studio-feature-dialog-loft-section-regions-required-${index}`}
                          >
                            {t('partStudio.featureDialog.v2LoftSectionRegionsRequired')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {loftDuplicate && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-loft-duplicate-hint"
                    >
                      {t('partStudio.featureDialog.loftDuplicateHint')}
                    </p>
                  )}
                  {loftSelectionStale && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-loft-stale-hint"
                    >
                      {t('partStudio.featureDialog.loftSelectionStaleHint')}
                    </p>
                  )}
                  {/* v1.90 C3：v2 截面计划 blocked（混合代际/读取失败/缺面域/重复
                      引用）→ 稳定诊断 + 禁提交；不回落 legacy sketchIds。 */}
                  {loftV2Plan.kind === 'blocked' && (
                    <p
                      role="alert"
                      className="part-studio-feature-dialog__alert"
                      data-testid="part-studio-feature-dialog-loft-v2-error"
                      data-v2-code={loftV2Plan.issue.code}
                      data-v2-path={loftV2Plan.issue.path}
                    >
                      {`${loftV2Plan.issue.code}: ${loftV2Plan.issue.message}`}
                    </p>
                  )}
                  {loftV2PinsChanged.length > 0 && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-v2-aux-pins-changed"
                      data-changed-sketch-ids={loftV2PinsChanged.map((change) => change.sketchId).join(',')}
                    >
                      {t('partStudio.featureDialog.v2AuxPinsChanged', {
                        sketch: loftV2PinsChanged.map((change) => sketchLabelById(change.sketchId)).join(', '),
                      })}
                    </p>
                  )}
                  {/* 范围提示（服务端 op 边界对不平行截面同口径拒收）——Onshape
                      不显示范围说明：视觉隐藏（sr-only），测试/可访问锚点保留。 */}
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint part-studio-feature-dialog__sr-hint"
                    data-testid="part-studio-feature-dialog-loft-parallel-hint"
                  >
                    {t('partStudio.featureDialog.loftParallelHint')}
                  </p>

                  {/* live `终止形态` 折叠组（chevron + label）；内含两个禁用形态
                      下拉（值 `无`）——后端无端条件通道。折叠/展开是本组唯一行为。 */}
                  <div className="part-studio-feature-dialog__loft-termination">
                    <button
                      type="button"
                      aria-expanded={loftTerminationExpanded}
                      className="part-studio-feature-dialog__loft-termination-toggle"
                      data-testid="part-studio-feature-dialog-loft-termination-toggle"
                      onClick={() => setLoftTerminationExpanded((expanded) => !expanded)}
                    >
                      <span>{t('partStudio.featureDialog.loftTerminationGroupLabel')}</span>
                    </button>
                    {loftTerminationExpanded && (
                      <div className="part-studio-feature-dialog__loft-termination-body">
                        {(['loftStartProfileFormLabel', 'loftEndProfileFormLabel'] as const).map((labelKey) => {
                          const label = t(`partStudio.featureDialog.${labelKey}`);
                          return (
                            <label
                              key={labelKey}
                              className="part-studio-feature-dialog__select-row"
                              data-testid={`part-studio-feature-dialog-${labelKey === 'loftStartProfileFormLabel' ? 'loft-start' : 'loft-end'}-profile-form`}
                            >
                              <span>{label}</span>
                              <select
                                aria-label={label}
                                className="part-studio-feature-dialog__select"
                                value="none"
                                disabled
                                title={t('partStudio.featureDialog.notImplemented')}
                              >
                                <option value="none">{t('partStudio.featureDialog.noneOption')}</option>
                              </select>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* live 四行禁用占位（无 guides/connectors/isoparametric 通道）。 */}
                  <label
                    className="part-studio-feature-dialog__checkbox"
                    data-testid="part-studio-feature-dialog-loft-guides"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.loftGuidesLabel')}</span>
                  </label>
                  <label
                    className="part-studio-feature-dialog__checkbox"
                    data-testid="part-studio-feature-dialog-loft-path"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.loftPathLabel')}</span>
                  </label>
                  <label
                    className="part-studio-feature-dialog__section-toggle part-studio-feature-dialog__section-toggle--flat"
                    data-testid="part-studio-feature-dialog-loft-connections"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.loftConnectionLabel')}</span>
                  </label>
                  <label
                    className="part-studio-feature-dialog__checkbox"
                    data-testid="part-studio-feature-dialog-loft-show-isoparametric"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.loftShowIsoparametricLabel')}</span>
                  </label>
                </React.Fragment>
              )}
            </React.Fragment>
          )}

          {/* B3 sweep 通道：轮廓草图 + 路径草图双选择器（首版单闭合轮廓沿单直线路径）。
              草图不足两张 → 诚实提示 + 提交禁用；两键互不相同（同草图=退化扫掠/同平面
              路径，服务端 zod 同口径拒收）。路径直线语义由服务端 op 边界守卫兜底，
              前端只做范围提示（不做草图几何读取——路径合法性不需要面域读面）。
              2026-11-15 live 对齐：两个 query field（`要扫掠的面和草图面域` /
              红框必填 `扫掠路径`）+ 延伸/轮廓控制/扭曲/缩放禁用行（无后端通道）。 */}
          {sweepChannel && (
            <React.Fragment>
              {sketchOptions.length < 2 ? (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-sweep-needs-two-hint"
                >
                  {t('partStudio.featureDialog.sweepNeedsTwoSketchesHint')}
                </p>
              ) : (
                <React.Fragment>
                  <div
                    className="part-studio-feature-dialog__profile-field part-studio-feature-dialog__profile-field--query is-selected"
                    data-testid="part-studio-feature-dialog-sweep-profile-field"
                  >
                    <label className="part-studio-feature-dialog__query-label" htmlFor="part-studio-feature-dialog-sweep-profile">
                      {t('partStudio.featureDialog.sweepProfileFieldLabel')}
                    </label>
                    <select
                      id="part-studio-feature-dialog-sweep-profile"
                      aria-label={t('partStudio.featureDialog.sweepProfileLabel')}
                      className="part-studio-feature-dialog__select"
                      value={sweepProfileSketchId}
                      disabled={submitting}
                      onChange={(event) => setSweepProfileSketchId(event.target.value)}
                    >
                      <option value="" disabled>
                        {t('partStudio.featureDialog.sketchPlaceholder')}
                      </option>
                      {sketchOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/* v1.90 C3：v2 轮廓草图 → 必须显式选恰 1 个 output 面域；
                      legacy 轮廓草图不渲染本行（legacy 最大面域语义逐字不变）。 */}
                  {sweepV2ProfileProbe?.kind === 'v2' && (
                    <div
                      className={[
                        'part-studio-feature-dialog__axis-field',
                        sweepProfileRegionIndex === undefined
                          ? 'part-studio-feature-dialog__profile-field--required'
                          : '',
                      ].filter(Boolean).join(' ')}
                      data-testid="part-studio-feature-dialog-sweep-v2-profile-region-field"
                      data-sketch-id={sweepProfileSketchId}
                      data-region-count={sweepV2ProfileProbe.view.regions.length}
                    >
                      <label
                        className="part-studio-feature-dialog__query-label"
                        htmlFor="part-studio-feature-dialog-sweep-v2-profile-region"
                      >
                        {t('partStudio.featureDialog.v2SweepProfileRegionLabel')}
                      </label>
                      <select
                        id="part-studio-feature-dialog-sweep-v2-profile-region"
                        aria-label={t('partStudio.featureDialog.v2SweepProfileRegionLabel')}
                        className="part-studio-feature-dialog__select"
                        value={sweepProfileRegionIndex === undefined ? '' : String(sweepProfileRegionIndex)}
                        disabled={submitting || sweepV2ProfileProbe.view.regions.length === 0}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setSweepProfileRegionIndex(Number.isSafeInteger(next) ? next : undefined);
                        }}
                      >
                        <option value="" disabled>
                          {t('partStudio.featureDialog.v2SweepProfileRegionPlaceholder')}
                        </option>
                        {sweepV2ProfileProbe.view.regions.map((region) => (
                          <option
                            key={region.regionId}
                            value={region.regionIndex}
                            data-region-id={region.regionId}
                          >
                            {t('partStudio.featureDialog.regionOption', {
                              index: region.regionIndex + 1,
                              area: region.area,
                            })}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {sweepV2ProfileProbe?.kind === 'v2' && sweepV2ProfileProbe.view.regions.length === 0 && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-sweep-v2-no-profile-region"
                    >
                      {t('partStudio.featureDialog.v2SweepNoRegionHint')}
                    </p>
                  )}
                  {sweepV2ProfileProbe?.kind === 'issue' && (
                    <p
                      role="alert"
                      className="part-studio-feature-dialog__alert"
                      data-testid="part-studio-feature-dialog-sweep-v2-profile-error"
                      data-v2-code={sweepV2ProfileProbe.issue.code}
                      data-v2-path={sweepV2ProfileProbe.issue.path}
                    >
                      {t('partStudio.featureDialog.v2OutputUnavailable', {
                        code: sweepV2ProfileProbe.issue.code,
                        path: sweepV2ProfileProbe.issue.path,
                      })}
                    </p>
                  )}
                  <div
                    className={[
                      'part-studio-feature-dialog__profile-field',
                      'part-studio-feature-dialog__profile-field--query',
                      'is-selected',
                      sweepPathSketchId === '' ? 'part-studio-feature-dialog__profile-field--required' : '',
                    ].filter(Boolean).join(' ')}
                    data-testid="part-studio-feature-dialog-sweep-path-field"
                  >
                    <label className="part-studio-feature-dialog__query-label" htmlFor="part-studio-feature-dialog-sweep-path">
                      {t('partStudio.featureDialog.sweepPathFieldLabel')}
                    </label>
                    <select
                      id="part-studio-feature-dialog-sweep-path"
                      aria-label={t('partStudio.featureDialog.sweepPathLabel')}
                      className="part-studio-feature-dialog__select"
                      value={sweepPathSketchId}
                      disabled={submitting}
                      onChange={(event) => setSweepPathSketchId(event.target.value)}
                    >
                      <option value="" disabled>
                        {t('partStudio.featureDialog.sketchPlaceholder')}
                      </option>
                      {sketchOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/* v1.90 C3：v2 路径草图 → 必须显式选恰 1 条 output line
                      （实体身份 canonical entityId；不做几何裁决，方向/退化
                      守卫仍由后端拒收）。 */}
                  {sweepV2PathProbe?.kind === 'v2' && (
                    <div
                      className={[
                        'part-studio-feature-dialog__axis-field',
                        sweepPathEntityId === undefined
                          ? 'part-studio-feature-dialog__profile-field--required'
                          : '',
                      ].filter(Boolean).join(' ')}
                      data-testid="part-studio-feature-dialog-sweep-v2-path-line-field"
                      data-sketch-id={sweepPathSketchId}
                      data-line-count={sweepV2PathProbe.view.axisLines.length}
                    >
                      <label
                        className="part-studio-feature-dialog__query-label"
                        htmlFor="part-studio-feature-dialog-sweep-v2-path-line"
                      >
                        {t('partStudio.featureDialog.v2SweepPathLineLabel')}
                      </label>
                      <select
                        id="part-studio-feature-dialog-sweep-v2-path-line"
                        aria-label={t('partStudio.featureDialog.v2SweepPathLineLabel')}
                        className="part-studio-feature-dialog__select"
                        value={sweepPathEntityId ?? ''}
                        disabled={submitting || sweepV2PathProbe.view.axisLines.length === 0}
                        onChange={(event) => {
                          setSweepPathEntityId(event.target.value === '' ? undefined : event.target.value);
                        }}
                      >
                        <option value="" disabled>
                          {t('partStudio.featureDialog.v2SweepPathLinePlaceholder')}
                        </option>
                        {sweepV2PathProbe.view.axisLines.map((line) => (
                          <option
                            key={line.entityId}
                            value={line.entityId}
                            data-axis-entity-id={line.entityId}
                          >
                            {v2AxisOptionLabel(line)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {sweepV2PathProbe?.kind === 'v2' && sweepV2PathProbe.view.axisLines.length === 0 && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-sweep-v2-no-path-line"
                    >
                      {t('partStudio.featureDialog.v2SweepNoLineHint')}
                    </p>
                  )}
                  {sweepV2PathProbe?.kind === 'issue' && (
                    <p
                      role="alert"
                      className="part-studio-feature-dialog__alert"
                      data-testid="part-studio-feature-dialog-sweep-v2-path-error"
                      data-v2-code={sweepV2PathProbe.issue.code}
                      data-v2-path={sweepV2PathProbe.issue.path}
                    >
                      {t('partStudio.featureDialog.v2OutputUnavailable', {
                        code: sweepV2PathProbe.issue.code,
                        path: sweepV2PathProbe.issue.path,
                      })}
                    </p>
                  )}
                  {sweepV2Plan.kind === 'blocked' && (
                    <p
                      role="alert"
                      className="part-studio-feature-dialog__alert"
                      data-testid="part-studio-feature-dialog-sweep-v2-error"
                      data-v2-code={sweepV2Plan.issue.code}
                      data-v2-path={sweepV2Plan.issue.path}
                    >
                      {`${sweepV2Plan.issue.code}: ${sweepV2Plan.issue.message}`}
                    </p>
                  )}
                  {sweepV2PinsChanged.length > 0 && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-v2-aux-pins-changed"
                      data-changed-sketch-ids={sweepV2PinsChanged.map((change) => change.sketchId).join(',')}
                    >
                      {t('partStudio.featureDialog.v2AuxPinsChanged', {
                        sketch: sweepV2PinsChanged.map((change) => sketchLabelById(change.sketchId)).join(', '),
                      })}
                    </p>
                  )}
                  {sweepDuplicate && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-sweep-duplicate-hint"
                    >
                      {t('partStudio.featureDialog.sweepDuplicateHint')}
                    </p>
                  )}
                  {sweepSelectionStale && (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-sweep-stale-hint"
                    >
                      {t('partStudio.featureDialog.sweepSelectionStaleHint')}
                    </p>
                  )}
                  {/* 首版范围提示（服务端 op 边界对非直线/零长路径同口径拒收）——
                      Onshape 不显示范围说明：视觉隐藏（sr-only），锚点保留。 */}
                  <p
                    role="note"
                    className="part-studio-feature-dialog__hint part-studio-feature-dialog__sr-hint"
                    data-testid="part-studio-feature-dialog-sweep-path-hint"
                  >
                    {t('partStudio.featureDialog.sweepPathHint')}
                  </p>

                  {/* live 行序：延伸至完整路径 → 轮廓控制 → 扭曲 → 缩放。
                      均无后端通道：禁用 + title，不提供假入口。 */}
                  <label
                    className="part-studio-feature-dialog__checkbox"
                    data-testid="part-studio-feature-dialog-sweep-extend-full-path"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.sweepExtendToFullPathLabel')}</span>
                  </label>
                  <label
                    className="part-studio-feature-dialog__select-row"
                    data-testid="part-studio-feature-dialog-sweep-profile-control"
                  >
                    <span>{t('partStudio.featureDialog.sweepProfileControlLabel')}</span>
                    <select
                      aria-label={t('partStudio.featureDialog.sweepProfileControlLabel')}
                      className="part-studio-feature-dialog__select"
                      value="none"
                      disabled
                      title={t('partStudio.featureDialog.notImplemented')}
                    >
                      <option value="none">{t('partStudio.featureDialog.noneOption')}</option>
                    </select>
                  </label>
                  <label
                    className="part-studio-feature-dialog__section-toggle part-studio-feature-dialog__section-toggle--flat"
                    data-testid="part-studio-feature-dialog-sweep-twist"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.sweepTwistLabel')}</span>
                  </label>
                  <label
                    className="part-studio-feature-dialog__checkbox"
                    data-testid="part-studio-feature-dialog-sweep-scale"
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <input type="checkbox" checked={false} disabled onChange={() => undefined} />
                    <span>{t('partStudio.featureDialog.sweepScaleLabel')}</span>
                  </label>
                </React.Fragment>
              )}
            </React.Fragment>
          )}

          {sketchChannel && sketchOptions.length === 0 ? (
            /* 无草图门禁（M6-a T6）：先创建草图（不再发空 profile 裸奔）。
               Onshape live：字段本身仍在（空态），标签可见——不因无草图而消失。 */
            <React.Fragment>
              <div
                className="part-studio-feature-dialog__profile-field is-empty"
                data-testid="part-studio-feature-dialog-profile-field"
              >
                <label className="part-studio-feature-dialog__query-label">
                  {revolveChannel
                    ? t('partStudio.featureDialog.revolveEntitiesLabel')
                    : t('partStudio.featureDialog.entitiesLabel')}
                </label>
              </div>
              <p
                role="note"
                className="part-studio-feature-dialog__hint"
                data-testid="part-studio-feature-dialog-no-sketch-hint"
              >
                {t('partStudio.featureDialog.noSketchHint')}
              </p>
            </React.Fragment>
          ) : null}

          {sketchChannel && sketchOptions.length > 0 && (
            <React.Fragment>
              {/* Onshape「要拉伸的面和草图面域」：没有草图下拉/面域列表按钮；
                  草图自动取最近一张，面域在视口中点击增删，每个选中面域显示
                  一个「草图 N 的面」chip（可 X 移除）。 */}
              <div
                className={`part-studio-feature-dialog__profile-field${selectedRegions.length > 0 ? ' is-selected' : ' is-empty'}`}
                data-testid="part-studio-feature-dialog-profile-field"
              >
                {/* Onshape live（2026-11-15）：字段内小标签 + 值行；空态只显示
                    标签（26px 蓝底），提示文案保留为视觉隐藏（可访问/测试锚点）。 */}
                <label className="part-studio-feature-dialog__query-label">
                  {revolveChannel
                    ? t('partStudio.featureDialog.revolveEntitiesLabel')
                    : t('partStudio.featureDialog.entitiesLabel')}
                </label>
                {selectedRegions.length > 0 ? (
                  <ul className="part-studio-feature-dialog__chips">
                    {selectedRegions.map((index) => {
                      const regionIdentity = regionIdentityByIndex.get(index);
                      return (
                      <li key={`profile-${index}`}>
                        <button
                          type="button"
                          className="part-studio-feature-dialog__profile-chip"
                          data-region-index={index}
                          data-region-id={regionIdentity?.kind === 'v2' ? regionIdentity.regionId : undefined}
                          data-region-sketch-revision={regionIdentity?.kind === 'v2' && regionIdentity.sketchRevision !== undefined ? String(regionIdentity.sketchRevision) : undefined}
                          disabled={submitting}
                          title={regionIdentity?.kind === 'v2'
                            ? t('partStudio.rpcV2.regionIdentity', { index, regionId: regionIdentity.regionId })
                            : t('partStudio.featureDialog.removeProfileHint')}
                          onClick={() => handleRemoveProfileChip(index)}
                        >
                          <span>{t('partStudio.featureDialog.profileChip', {
                            sketch: selectedSketch?.label ?? selectedSketchId,
                          })}</span>
                          <span aria-hidden="true"> ×</span>
                        </button>
                      </li>
                      );
                    })}
                  </ul>
                ) : (
                  <span
                    className="part-studio-feature-dialog__profile-empty"
                    data-testid="part-studio-feature-dialog-no-region-selected-hint"
                  >
                    {t('partStudio.featureDialog.noProfileSelectedHint')}
                  </span>
                )}
              </div>

              {/* R2-WEB：草图/面域 v2 只读身份（revision/designHash/regionId）。 */}
              {sketchV2?.kind === 'v2' && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-region-v2"
                  data-sketch-revision={sketchV2.sketchRevision === undefined ? undefined : String(sketchV2.sketchRevision)}
                  data-design-hash={sketchV2.designHash}
                >
                  {t('partStudio.rpcV2.sketchIdentity', {
                    revision: sketchV2.sketchRevision ?? '—',
                    hash: sketchV2.designHash ?? '—',
                  })}
                </p>
              )}
              {regionIdentityCounts?.mixed === true && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-region-v2-mixed"
                  data-v2-count={regionIdentityCounts.v2}
                  data-legacy-count={regionIdentityCounts.legacy}
                >
                  {t('partStudio.rpcV2.mixed', {
                    v2: regionIdentityCounts.v2,
                    legacy: regionIdentityCounts.legacy,
                  })}
                </p>
              )}

              {/* v1.90 C3：v2 design/output 头变化 → 旧面域选择已清空，必须重选
                  （不提交 stale RegionRef）。 */}
              {v2PinsChanged !== undefined && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-v2-pins-changed"
                  data-previous-revision={String(v2PinsChanged.previous.sketchRevision)}
                  data-next-revision={String(v2PinsChanged.next.sketchRevision)}
                  data-previous-design-hash={v2PinsChanged.previous.designHash}
                  data-next-design-hash={v2PinsChanged.next.designHash}
                >
                  {t('partStudio.featureDialog.v2PinsChanged', {
                    previousRevision: v2PinsChanged.previous.sketchRevision,
                    nextRevision: v2PinsChanged.next.sketchRevision,
                  })}
                </p>
              )}
              {/* v1.90 C3 v2 revolve：轴候选来自同一 output 的 line 实体；
                  身份=canonical entityId（option value），默认无（必选）。 */}
              {v2OutputActive && revolveChannel && (
                <React.Fragment>
                  {v2AxisLines.length > 0 ? (
                    <div
                      className={[
                        'part-studio-feature-dialog__axis-field',
                        selectedV2AxisEntityId === undefined
                          ? 'part-studio-feature-dialog__profile-field--required'
                          : '',
                      ].filter(Boolean).join(' ')}
                      data-testid="part-studio-feature-dialog-v2-axis-field"
                    >
                      <label
                        className="part-studio-feature-dialog__query-label"
                        htmlFor="part-studio-feature-dialog-v2-axis"
                      >
                        {t('partStudio.featureDialog.axisLabel')}
                      </label>
                      <select
                        id="part-studio-feature-dialog-v2-axis"
                        aria-label={t('partStudio.featureDialog.axisLabel')}
                        className="part-studio-feature-dialog__select"
                        value={selectedV2AxisEntityId ?? ''}
                        disabled={submitting}
                        onChange={(event) => {
                          const next = event.target.value;
                          setSelectedV2AxisEntityId(next === '' ? undefined : next);
                        }}
                      >
                        <option value="" disabled>
                          {t('partStudio.featureDialog.v2AxisPlaceholder')}
                        </option>
                        {v2AxisLines.map((line) => (
                          <option
                            key={`v2-axis-${line.entityId}`}
                            value={line.entityId}
                            data-axis-entity-id={line.entityId}
                          >
                            {v2AxisOptionLabel(line)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="part-studio-feature-dialog__axis-clock"
                        aria-hidden="true"
                        disabled
                        tabIndex={-1}
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" />
                          <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <p
                      role="note"
                      className="part-studio-feature-dialog__hint"
                      data-testid="part-studio-feature-dialog-v2-no-axis-hint"
                    >
                      {t('partStudio.featureDialog.noAxisHint')}
                    </p>
                  )}
                </React.Fragment>
              )}
              {v2OutputActive && mode === 'edit' && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-v2-edit-sketch-hint"
                >
                  {t('partStudio.featureDialog.v2EditUnsupported')}
                </p>
              )}
              {/* v2 output 可用但边界/平面降级（区域列表仍在身份来源；预览关闭）。 */}
              {v2OutputActive && v2OutputIssue !== undefined && regionsError === undefined && (
                <p
                  role="alert"
                  className="part-studio-feature-dialog__alert"
                  data-testid="part-studio-feature-dialog-v2-output-hint"
                  data-v2-code={v2OutputIssue.code}
                  data-v2-path={v2OutputIssue.path}
                >
                  {t('partStudio.featureDialog.v2OutputDegraded', {
                    code: v2OutputIssue.code,
                    path: v2OutputIssue.path,
                  })}
                </p>
              )}

              {/* 旋转轴下拉（M6-b T4 revolve 通道；M6-c T5 判型命名）：Onshape
                  live（2026-11-15 feature-revolve-empty）= 白色 26px 边框字段，
                  内含 12px 标签「旋转轴」+ 边框内联下拉 + 右侧装饰时钟（无弹层
                  通道 → 禁用/aria-hidden）。select 的可访问名仍为「旋转轴」。 */}
              {revolveChannel && !v2OutputActive && axisLines.length > 0 && (
                <div
                  className="part-studio-feature-dialog__axis-field"
                  data-testid="part-studio-feature-dialog-axis-field"
                >
                  <label
                    className="part-studio-feature-dialog__query-label"
                    htmlFor="part-studio-feature-dialog-axis"
                  >
                    {t('partStudio.featureDialog.axisLabel')}
                  </label>
                  <select
                    id="part-studio-feature-dialog-axis"
                    aria-label={t('partStudio.featureDialog.axisLabel')}
                    className="part-studio-feature-dialog__select"
                    value={selectedAxisId ?? ''} /* ?? ''=恒受控（缺省 effect 落定前的过渡帧防 uncontrolled 警告；未选态提交由 sketchReady 拦） */
                    disabled={submitting}
                    onChange={(event) => setSelectedAxisId(Number(event.target.value))}
                  >
                    {axisLines.map((line) => (
                      <option key={`axis-${line.id}`} value={line.id}>
                        {axisOptionLabel(line)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="part-studio-feature-dialog__axis-clock"
                    aria-hidden="true"
                    disabled
                    tabIndex={-1}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" />
                      <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              )}

              {/* 无旋转轴门禁（M6-b T4）：选中草图读得实体集但无 line →
                  「草图无可用旋转轴」提示 + 提交禁用（sketchReady 轴判据）。
                  读取失败（regionsError）时让位错误 alert，不双报。 */}
              {revolveChannel && !v2OutputActive && !regionsError && sketchEntities !== undefined && axisLines.length === 0 && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-no-axis-hint"
                >
                  {t('partStudio.featureDialog.noAxisHint')}
                </p>
              )}

              {/* 面域读取失败（RPC 异常/连接缺失）：就地 alert + 提交禁用。 */}
              {regionsError && (
                <p
                  role="alert"
                  className="part-studio-feature-dialog__alert"
                  data-testid="part-studio-feature-dialog-region-error"
                  data-v2-code={v2OutputIssue?.code}
                  data-v2-path={v2OutputIssue?.path}
                  data-v2-reason={v2OutputIssue?.reason}
                >
                  {regionsError}
                </p>
              )}

              {/* 无面域门禁（M6-a T6）：regions 缺省/空 → 草图无可拉伸面域。 */}
              {!regionsError && regions !== undefined && regionCount === 0 && (
                <p
                  role="note"
                  className="part-studio-feature-dialog__hint"
                  data-testid="part-studio-feature-dialog-no-region-hint"
                >
                  {t('partStudio.featureDialog.noRegionHint')}
                </p>
              )}
            </React.Fragment>
          )}

          {!sketchChannel && !loftChannel && !sweepChannel && !mirrorChannel && !patternChannel
            && !booleanBodiesChannel && (
            <ul className="part-studio-feature-dialog__chips">
              {chips.map((chip) => (
                <li key={chip.id} className="part-studio-feature-dialog__chip">
                  <span className="part-studio-feature-dialog__chip-label">{chip.label}</span>
                  <button
                    type="button"
                    aria-label={t('partStudio.featureDialog.removeEntity', { label: chip.label })}
                    className="part-studio-feature-dialog__chip-remove"
                    onClick={() => handleRemoveChip(chip.id)}
                  >
                    <SvgClose />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {/* 折叠段：方向/起始偏移/对称/拔模（os-31）。草图通道对称段隐藏
            （M6-b T4：平铺复选顶替，见 visibleSections 注记）。 */}
        <div className="part-studio-feature-dialog__sections">
          {visibleSections.map((section) => {
            const isOpen = expanded[section.id];
            const label = t(`partStudio.featureDialog.sections.${section.id}`);
            return (
              <section key={section.id} className="part-studio-feature-dialog__section" data-section={section.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className="part-studio-feature-dialog__section-toggle"
                  onClick={() => toggleSection(section.id)}
                >
                  <span className="part-studio-feature-dialog__section-checkbox" aria-hidden="true" />
                  <span>{label}</span>
                </button>
                {isOpen && (
                  <div className="part-studio-feature-dialog__section-body">
                    {section.id === 'direction' && (
                      <select
                        aria-label={label}
                        className="part-studio-feature-dialog__select"
                        value={direction}
                        onChange={(event) => setDirection(event.target.value as FeatureDirection)}
                      >
                        <option value="forward">
                          {t('partStudio.featureDialog.directionOptions.forward')}
                        </option>
                        <option value="backward">
                          {t('partStudio.featureDialog.directionOptions.backward')}
                        </option>
                      </select>
                    )}
                    {section.id === 'startOffset' && (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={label}
                        className="part-studio-feature-dialog__input"
                        value={startOffset}
                        onChange={(event) => setStartOffset(event.target.value)}
                      />
                    )}
                    {section.id === 'symmetric' && (
                      <label className="part-studio-feature-dialog__checkbox">
                        <input
                          type="checkbox"
                          checked={symmetric}
                          onChange={(event) => setSymmetric(event.target.checked)}
                        />
                        <span>{label}</span>
                      </label>
                    )}
                    {section.id === 'draft' && (
                      // v1.23：draft 尚无后端几何求值（ADR-0005 后续）；禁用而不是
                      // 接受输入后静默丢弃（P0-10 禁止假成功）。
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={label}
                        className="part-studio-feature-dialog__input"
                        value={draft}
                        disabled
                        title={t('partStudio.featureDialog.draftUnsupported')}
                        onChange={(event) => setDraft(event.target.value)}
                      />
                    )}
                    {section.id === 'secondEnd' && (
                      <input
                        type="text"
                        aria-label={label}
                        className="part-studio-feature-dialog__input"
                        disabled
                        title={t('partStudio.featureDialog.secondEndUnsupported')}
                      />
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {/* 底部（M6-c T5 采集对齐 12-dialog-extrude-1.png）：透明度滑杆（无可见
          标签，aria 供名）+ 成品 + ?。透明度直接驱动实时预览叠影 alpha（见文件
          头注「实时几何预览」）；M3 期回滚滑杆撤出（Onshape 回滚条在特征树底部，
          归树 backlog 单裁）。 */}
      <footer className="part-studio-feature-dialog__footer">
        <div className="part-studio-feature-dialog__transparency">
          <input
            type="range"
            aria-label={t('partStudio.featureDialog.transparencyLabel')}
            data-testid="part-studio-feature-dialog-transparency"
            className="part-studio-feature-dialog__transparency-slider"
            min={0}
            max={100}
            value={transparency}
            onChange={(event) => setTransparency(Number(event.target.value))}
          />
        </div>
        <div className="part-studio-feature-dialog__footer-actions">
          {/* Onshape live（f6）：特征对话框底栏只有滑杆 + ?（无「成品」按钮；
              确认唯一入口是标题行 ✓）。 */}
          <button
            type="button"
            aria-label={t('partStudio.featureDialog.help')}
            aria-expanded={helpOpen}
            className="part-studio-feature-dialog__help"
            onClick={() => setHelpOpen((prev) => !prev)}
          >
            ?
          </button>
        </div>
      </footer>
      {helpOpen && (
        <p role="note" className="part-studio-feature-dialog__help-text">
          {t('partStudio.featureDialog.helpText')}
        </p>
      )}
      {/* Onshape 同款「在视口中点击草图面域」：悬停/点击高亮画在画布覆盖层，
          选中状态回写 chips。portal 到 .part-studio-canvas。 */}
      {previewHost !== null && viewport && sketchChannel && !submitting && profileSketches.length > 0 && createPortal(
        <FeatureProfilePicker
          viewport={viewport}
          profiles={profileSketches}
          selected={selectedProfilePicks}
          onToggle={handleToggleProfile}
        />,
        previewHost,
      )}
      {/* 实时预览：extrude/revolve 客户端几何叠层 + fillet 后端影子求值几何
          （v1.21，TileRpc 动态图形）。portal 到 .part-studio-canvas。 */}
      {previewHost !== null && (previewGeometry !== undefined || backendPreview !== undefined) && createPortal(
        <FeaturePreviewOverlay
          viewport={viewport}
          connection={connection}
          geometry={previewGeometry}
          dynamicPreview={backendPreview}
          opacity={previewOpacity}
          hideSource={backendPreview !== undefined}
          solid={backendPreview !== undefined}
        />,
        previewHost,
      )}
    </div>
  );
}
