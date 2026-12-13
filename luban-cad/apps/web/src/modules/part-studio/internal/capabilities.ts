/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * part-studio 能力注册表（M3 Task 2）——完整 UI 面的落地机制（spec §5）：
 * 每工具/菜单项登记 `full | gated`；gated 项照常渲染可点，点击开能力引导
 * 对话框（不灰化不删减）。翻转 gated→full = 本文件数据变更 + 后端工作，
 * UI 零改动。初始 gated 集合钉死 spec §5：拔模/抽壳/外部螺纹/钣金系/
 * 框架系/曲面/曲线/渲染/工程图/材料/外观/通知/打印/装配体编辑。
 * full 不等于“全部子域可用”：受限 full 能力的作用域注记登记在
 * CAPABILITY_SCOPE_NOTES（审计 D3，2026-11-16）。
 */

/** 能力档位：full=可用；gated=UI 全量呈现、点击走能力引导。 */
export type Capability = 'full' | 'gated';

/** 能力引导文案 i18n 键（文案本体由 locale 词表供给，引导对话框 T5+ 消费）。 */
export interface CapabilityGuidance {
  titleKey: string;
  messageKey: string;
}

/**
 * full 档位的能力作用域注记（i18n 键）：`full` 只表示入口可用，不代表
 * Onshape live 的全部子域都可用。与 `gated` 的分工：gated=点击走能力引导；
 * 作用域注记=入口可用、部分子域只读/未实现（由对话框逐控件诚实禁用）。
 * 本表是能力矩阵/注册表的作用域记录（供审计与后续矩阵消费），**当前没有 UI
 * 消费方**——用户可见提示在 `partStudio.cPlaneDialog.onlyDatumHint` 及
 * `CPlaneDialog` 的逐控件禁用 title 中。新增受限 full 能力时在此登记，不要
 * 只写在行内注释里。
 */
export interface CapabilityScopeNote {
  /** 已可用子域（能力矩阵“支持”列）。 */
  availableKey: string;
  /** 只读/未实现子域（能力矩阵“限制”列）。 */
  notImplementedKey: string;
}

/**
 * 工具/菜单项 → 能力档位。未登记默认 full（完整 UI 面：只有显式 gated
 * 才走能力引导）。T4 ribbon 校准收口：27 工具 + 44 下拉子项引用的
 * capability 键已全量入册本表（ribbon-registry 测试钉死该不变式）。
 */
export const TOOL_CAPABILITIES: Record<string, Capability> = {
  // —— full 锚点（已有真实工具面；T4 ribbon 校准全量入册）——
  selection: 'full', // M-A5.2：面/边子实体选择模式（full no-op 探针，不触发能力引导）
  sketch: 'full',
  extrude: 'full',
  fillet: 'full',
  // W26（live 2026-11-17）：面混合=圆角飞菜单变体，无工具/后端通道（圆角族的
  // 曲面混合路径未接）——gated 诚实引导，主钮切到该变体后不再静默 no-op。
  faceBlend: 'gated',
  chamfer: 'full',
  revolve: 'full', // 旋转
  sweep: 'full', // 扫掠
  loft: 'full', // 放样
  thicken: 'gated', // 加厚（无实体 FeatureOp/曲面体管道——W1.2b 诚实 gated）
  // ADR-0006 切片 A（2026-11-05）：孔走后端 hole op + HoleDialog，能力翻 full。
  hole: 'full', // 孔
  linearPattern: 'full', // 线性阵列（B5 起参数化 PART 级入口）
  circularPattern: 'full', // 环形阵列（B5 起参数化 PART 级入口）
  curvePattern: 'gated', // 曲线阵列（B5：无工具/后端面——首版 pattern 仅线性/圆周，翻 gated 诚实引导）
  mirror: 'full', // 镜像
  boolean: 'full', // 布尔运算
  splitPart: 'full', // 分割（ADR-0012 UI 面：单侧世界平面 + 偏移 + 保留侧；面/双侧/converter 未接）
  transform: 'full', // 变换（ADR-0010 UI 面：XYZ 平动/世界轴旋转/均匀缩放 + 复制；converter 未接）
  wrap: 'gated', // 包覆（无工具/后端面——W1.2b 续审计诚实 gated）
  decal: 'gated', // 印花（非几何显示特征，无工具面——W1.2b 续审计）
  // 2026-12-08：Text 仍 gated（字体 provider/许可未闭）；Conic 的 v2 schema 已
  // 存在且 default off，backend 求解/显示/证据仍 pending；点击开引导而非静默 no-op。
  sketchText: 'gated', // 草图文本（字体 provider/许可未闭）
  sketchConic: 'gated', // 草图圆锥曲线（v2 schema default off；求解/显示/证据 pending）
  // 2026-11-13 live 飞菜单盘点（136-flyout-*）：Onshape 草图下拉变体全量登记。
  // S4b Stage-2（2026-12-13，本分支）：Midline 已完成 v2 接线并解除入口禁用；
  // 仅 v1-equivalent，作用域/证据 caveat 见 CAPABILITY_SCOPE_NOTES。
  sketchMidline: 'full',
  sketchEllipse: 'gated', // 椭圆（新实体类型/求解器/后端未实现）
  sketchEllipseArc: 'gated', // 椭圆弧（同上）
  sketchSplineControlPoints: 'gated', // 样条控制点（控制点创建模式未实现）
  sketchIntersection: 'gated', // 交点（点-弧约束/交点工具未实现）
  // ADR-0022 S2 首切片（2026-11-19 live）：偏移 ▾ 第二项，单条直线槽 + 默认
  // Ø20/Ø 尺寸参数化；多段连续链、圆弧/整圆中线、闭合环槽尚未采到交互证据，
  // 工具内诚实拒收（见 CAPABILITY_SCOPE_NOTES.sketchSlot）。
  sketchSlot: 'gated',
  sketchChamfer: 'gated', // ADR-FT-08 S3：v2 写路径未实现（S4），产品入口禁用/引导。
  sketchInsertImage: 'gated', // 插入图像（图像实体/渲染未实现）
  // ADR-FT-08 S3 逐命令残项（R2，2026-12-12）：以下命令均有真实 ribbon
  // 入口且 v1 逻辑/单测存在，但 v2 写路径未实现（S4），产品入口由
  // SKETCH_V2_DISABLED_COMMANDS 禁用并 fail-closed。这里为每个命令登记独立
  // capability 键（不借用共享 `sketch`）供能力账本/引导文案消费；账本状态按
  // STATUS-DEFINITIONS 记 partial（实现存在、产品禁用），不得宣称 full。
  sketchOffset: 'gated', // 偏移（v1 Sketch.Offset 已实现；v2 写路径 S4）
  sketchFillet: 'gated', // 草图圆角（v1 Sketch.Fillet 已实现；v2 写路径 S4）
  sketchBezier: 'gated', // 贝塞尔（v1 Sketch.Bezier 四点逻辑已实现；v2 写路径 S4）
  sketchUse: 'gated', // 使用/投影（v1 Use 叠加已实现；v2 编辑路径 S4）
  // S4b Stage-2（2026-12-13，本分支）：Transform 已完成 v2 translation-only
  // 接线并解除入口禁用；无 rotate/scale/copy，作用域 caveat 见
  // CAPABILITY_SCOPE_NOTES。
  sketchTransform: 'full',
  sketchInsertDxf: 'gated', // 插入 DXF 或 DWG（v1 导入已实现；v2 写路径 S4）
  sketchConstruction: 'gated', // 构造切换（v1 切换已实现；v2 无 entityClass 写路径，S4）
  // 2026-11-13 工具栏 live 全量对拍：草图约束飞菜单补齐 live 全 14 变体；
  // 求解器/拾取未接的六项登记 gated（诚实引导，不静默 no-op）。
  sketchConcentric: 'full', // 同心（2026-11-13：两圆拾取工具接通；arc/混合待解析器）
  sketchNormal: 'gated', // 法向
  // S2 UI（2026-11-21）：穿透约束工具已接（点 + 模型边两步拾取，externalRefs
  // `kind="pierce"`）；line/arc 精确、样条/椭圆边与非法选择失败封闭（通用
  // 「一些图元无法使用。」提示）。成功 glyph 未采 live → 仅阶段提示，无假对话框。
  sketchPierce: 'gated', // ADR-FT-08 S3：v2 写路径未实现（S4），产品入口禁用/引导。
  sketchSymmetric: 'full', // 对称（2026-11-19 ADR-0022 S1：point/line/arc/spline 对 + 轴线，SLVS_C_SYMMETRIC_LINE；整圆对称待扩展）
  sketchCurvature: 'gated', // 曲率
  sketchFlow: 'gated', // 草图流
  // 平面▾ 飞菜单里的装配/参考工具（live 同列）：
  mateConnector: 'gated', // 配合连接器（ctrl+m）
  derived: 'gated', // 派生
  variable: 'gated', // 变量
  queryVariable: 'gated', // 查询变量
  compositePart: 'gated', // 复合零件
  tag: 'gated', // 标记
  // 2026-11-13 右键菜单状态对齐（Onshape live context-menus-20261113）：
  // 菜单项在 live 中真实存在、动作未实现——gated 诚实引导，不静默 no-op。
  selectionFilters: 'gated', // 选择▸（面类型/环链过滤器）
  createSelection: 'gated', // 创建选定内容…
  selectOther: 'gated', // 选择其他…
  deleteBodies: 'gated', // 删除零件（无后端 FeatureOp——W1.2b 诚实 gated）
  modifyFillet: 'gated', // 修改圆角（无工具/后端面——W1.2b 续审计诚实 gated）
  deleteFace: 'gated', // 删除面（N3B：通用 delete-face 无 cap/repair 种子——blocked-kernel，UI 恒不可用）
  moveFace: 'full', // 移动面（ADR-0014 切片 1/2 + MoveFaceDialog：面 + 偏移/给定深度距离；逐面距离编辑/converter 未接）
  replaceFace: 'gated', // 替换面（editor IPC 未暴露——blocked）
  // 平面（作用域受限：仅基准面/偏移/世界原点可编辑；LINE_ANGLE/LINE_POINT/
  // THREE_POINT 落库定义只读回显。入口保持 full，作用域注记见
  // CAPABILITY_SCOPE_NOTES.cPlane——审计 D3，2026-11-16）。
  cPlane: 'full',
  userFeatures: 'gated', // 添加自定义特征（FeatureScript 自定义特征不在本版本——W1.2b 续审计）

  // —— 初始 gated 集合（spec §5；材料/外观、曲面/曲线各拆两条）——
  draft: 'full', // 拔模（2026-11-19 ADR-0021 AX-01：DraftDialog + TaperFaces；中性面从所选面指定，独立拾取 UX 待后续）
  rib: 'gated', // 筋（Onshape 工具栏补齐；无后端面，能力引导）
  shell: 'full', // 抽壳（T3 参数化 ShellDialog：移除面 + 壁厚 + 方向；Hollow 未支持）
  thread: 'gated', // 外部螺纹
  sheetMetal: 'gated', // 钣金系
  frames: 'gated', // 框架系
  surfaces: 'gated', // 曲面系
  curves: 'gated', // 曲线系
  render: 'gated', // 渲染
  drawing: 'gated', // 工程图
  material: 'gated', // 材料
  appearance: 'gated', // 外观
  notifications: 'gated', // 通知
  print: 'gated', // 打印
  assemblyEdit: 'gated', // 装配体编辑
  // T5 画布右键「显示依赖项…」登记：依赖项查看器无后端面，gated 引导（集合 14→15，
  // capabilities.test.ts EXPECTED_GATED_IDS 已同步）。
  dependencies: 'gated', // 依赖项查看
  // T7 汉堡文档菜单（os-24）gated 项登记：移动/工作区还原/复制/更新/属性均无
  // 后端面（集合 15→20，capabilities.test.ts EXPECTED_GATED_IDS 已同步）；打印
  // 沿用既有 print 登记。
  moveDocument: 'gated', // 移至…
  restoreWorkspace: 'gated', // 还原已删除的工作区…
  copyWorkspace: 'gated', // 复制工作区…
  updateWorkspace: 'gated', // 更新工作区…
  workspaceProperties: 'gated', // 工作区属性…
  // M4-T8 D3 特征段头三钮（os-11 段头形态）登记：插入元素（跨 Part Studio
  // 元素插入）/暂停重建/特征历史（重生成时间）均无后端面，gated 引导
  // （集合 20→23，capabilities.test.ts EXPECTED_GATED_IDS 已同步）。
  insertElement: 'gated', // 插入元素
  pauseRebuild: 'gated', // 暂停重建
  featureHistory: 'gated', // 特征历史
};

/** 查询工具能力档位（缺省 full）。 */
export function capabilityOf(toolId: string): Capability {
  return TOOL_CAPABILITIES[toolId] ?? 'full';
}

/** gated 判定：UI 点击路由——true 开能力引导对话框，false 正常激活工具。 */
export function isGated(toolId: string): boolean {
  return capabilityOf(toolId) === 'gated';
}

function guidanceFor(toolId: string): CapabilityGuidance {
  return {
    titleKey: `partStudio.capabilities.${toolId}.title`,
    messageKey: `partStudio.capabilities.${toolId}.message`,
  };
}

/**
 * 能力引导文案键表：键集与 gated 集合严格同步（caps.test.ts 钉死不变式），
 * 翻转 gated→full 时同步删/改本表条目。
 */
export const CAPABILITY_GUIDANCE: Record<string, CapabilityGuidance> = {
  rib: guidanceFor('rib'),
  thread: guidanceFor('thread'),
  sheetMetal: guidanceFor('sheetMetal'),
  frames: guidanceFor('frames'),
  surfaces: guidanceFor('surfaces'),
  curves: guidanceFor('curves'),
  render: guidanceFor('render'),
  drawing: guidanceFor('drawing'),
  material: guidanceFor('material'),
  appearance: guidanceFor('appearance'),
  notifications: guidanceFor('notifications'),
  print: guidanceFor('print'),
  assemblyEdit: guidanceFor('assemblyEdit'),
  dependencies: guidanceFor('dependencies'),
  moveDocument: guidanceFor('moveDocument'),
  restoreWorkspace: guidanceFor('restoreWorkspace'),
  copyWorkspace: guidanceFor('copyWorkspace'),
  updateWorkspace: guidanceFor('updateWorkspace'),
  workspaceProperties: guidanceFor('workspaceProperties'),
  insertElement: guidanceFor('insertElement'),
  pauseRebuild: guidanceFor('pauseRebuild'),
  featureHistory: guidanceFor('featureHistory'),
  curvePattern: guidanceFor('curvePattern'),
  // W26：面混合变体无工具/后端通道（圆角族曲面混合路径未接）。
  faceBlend: guidanceFor('faceBlend'),
  // W1.2b 能力真相审计（2026-11-07）：以下六项无真实 UI 面（部分后端已落），先 gated；
  // moveFace 已于 2026-11-08 接 MoveFaceDialog 翻 full。
  thicken: guidanceFor('thicken'),
  deleteBodies: guidanceFor('deleteBodies'),
  deleteFace: guidanceFor('deleteFace'),
  replaceFace: guidanceFor('replaceFace'),
  // W1.2b 续审计（2026-11-07）：其余 four full 项无真实工具面。
  wrap: guidanceFor('wrap'),
  decal: guidanceFor('decal'),
  modifyFillet: guidanceFor('modifyFillet'),
  userFeatures: guidanceFor('userFeatures'),
  // 2026-11-13：草图占位改 gated 引导。
  sketchText: guidanceFor('sketchText'),
  sketchConic: guidanceFor('sketchConic'),
  // 2026-11-13 live 飞菜单变体盘点。
  sketchEllipse: guidanceFor('sketchEllipse'),
  sketchEllipseArc: guidanceFor('sketchEllipseArc'),
  sketchSplineControlPoints: guidanceFor('sketchSplineControlPoints'),
  sketchIntersection: guidanceFor('sketchIntersection'),
  sketchInsertImage: guidanceFor('sketchInsertImage'),
  // ADR-FT-08 S3 逐命令残项（R2，2026-12-12）：有真实 ribbon 入口但产品入口
  // 被 disabled set 禁用；v1 实现存在、v2 写路径待 S4（账本记 partial）。
  sketchOffset: guidanceFor('sketchOffset'),
  sketchFillet: guidanceFor('sketchFillet'),
  sketchBezier: guidanceFor('sketchBezier'),
  sketchUse: guidanceFor('sketchUse'),
  sketchInsertDxf: guidanceFor('sketchInsertDxf'),
  sketchConstruction: guidanceFor('sketchConstruction'),
  // ADR-FT-08 S3：无 v2 写路径的工具产品禁用（v1 逻辑保留，S4 补 v2）。
  sketchSlot: guidanceFor('sketchSlot'),
  sketchChamfer: guidanceFor('sketchChamfer'),
  sketchPierce: guidanceFor('sketchPierce'),
  // 2026-11-13 工具栏 live 全量对拍新增 gated。
  sketchNormal: guidanceFor('sketchNormal'),
  sketchCurvature: guidanceFor('sketchCurvature'),
  sketchFlow: guidanceFor('sketchFlow'),
  mateConnector: guidanceFor('mateConnector'),
  derived: guidanceFor('derived'),
  variable: guidanceFor('variable'),
  queryVariable: guidanceFor('queryVariable'),
  compositePart: guidanceFor('compositePart'),
  tag: guidanceFor('tag'),
  // 2026-11-13 右键菜单状态对齐。
  selectionFilters: guidanceFor('selectionFilters'),
  createSelection: guidanceFor('createSelection'),
  selectOther: guidanceFor('selectOther'),
};

/**
 * full 能力的作用域注记（审计 D3，2026-11-16）：cPlane 入口为 full，但
 * 高级定义（线角度/线点/三点）只读、且只有基准面/偏移/世界原点可编辑。
 * 键集不要求与 gated 集合同步——gated 已有 CAPABILITY_GUIDANCE；
 * capabilities.test.ts 钉死：注记键必须是已登记的 full 能力。
 */
export const CAPABILITY_SCOPE_NOTES: Record<string, CapabilityScopeNote> = {
  cPlane: {
    availableKey: 'partStudio.capabilities.scope.cPlane.available',
    notImplementedKey: 'partStudio.capabilities.scope.cPlane.notImplemented',
  },
  // ADR-0022 S2 首切片：入口/单直线槽可用；多段链、弧/圆中线、闭合环槽未采证。
  // 工具内对不支持的拾取 toast 明确原因（不是静默 no-op）。
  sketchSlot: {
    availableKey: 'partStudio.capabilities.scope.sketchSlot.available',
    notImplementedKey: 'partStudio.capabilities.scope.sketchSlot.notImplemented',
  },
  // S4b Stage-2（2026-12-13，本分支）：入口已启用以运行产品 E2/E3；仅
  // v1-equivalent，SK-C02 live/1:1 未采集，自动焊接（auto-weld）未复制。
  sketchMidline: {
    availableKey: 'partStudio.capabilities.scope.sketchMidline.available',
    notImplementedKey: 'partStudio.capabilities.scope.sketchMidline.notImplemented',
  },
  // S4b Stage-2（2026-12-13，本分支）：入口已启用以运行产品 E2/E3；仅
  // translation-only，无 rotate/scale/copy，SK-E09 live/1:1 未采集。
  sketchTransform: {
    availableKey: 'partStudio.capabilities.scope.sketchTransform.available',
    notImplementedKey: 'partStudio.capabilities.scope.sketchTransform.notImplemented',
  },
};

/** 查询能力作用域注记（缺省 undefined：无注记或 gated 走能力引导）。 */
export function capabilityScopeNoteOf(toolId: string): CapabilityScopeNote | undefined {
  return CAPABILITY_SCOPE_NOTES[toolId];
}
