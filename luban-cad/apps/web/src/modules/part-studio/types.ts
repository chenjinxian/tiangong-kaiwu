/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * part-studio 模块契约类型（M3 Task 2）。
 */

import type {
  LubanFeatureType,
  LubanTopologyId,
  PatternParams,
  SketchPlaneDto,
  VariableType,
} from '@luban-cad/shared';
import type {
  BodyIdentityView,
  FeatureIdentityView,
} from './internal/rpc-v2-readsurface.js';

/**
 * body 产出型特征（B6 M-A3.2a 单一真源）：这些特征的 insert 在 N>1 authored active
 * body 时必须显式 targetBodyId（后端 op 边界同口径）。**本常量不驱动 target UI**
 * （R1/Critical 1 后：手动 target 下拉给无拾取耦合的 insert 通道，fillet 按拾取边
 * 父体自动推导，chamfer/shell 禁提交）——仅作为 PartStudioSession `hasBodies`
 * 的 legacy 回退判据（body 读面不可用时树内是否有产体特征）。
 */
export const BODY_PRODUCING_FEATURE_TYPES: readonly LubanFeatureType[] = [
  'extrude',
  'revolve',
  'booleanAdd',
  'booleanSubtract',
  'booleanBodies',
  'loft',
  'sweep',
  'mirror',
  'pattern',
  // 2026-11-08：体修改型新特征同列（消隐回退/插入后取景/无读面时的 hasBodies
  // 判定一致；不是第二套体模型，均为标准 insertFeature 输出）。
  'featurePattern',
  'featureMirror',
  'moveFace',
  'faceExtrude',
  'transform',
  'splitPart',
  'draft',
  // v1.88（ADR-0026 Phase 3）：公共 API/adapter 可落 twistExtrude 行；无直接 UI 映射，
  // 但打开含该特征的模型时仍需参与 legacy hasBodies/取景判据。
  'twistExtrude',
];

/**
 * 画布拾取类型（spec §5 上下文敏感模型：右键菜单按 kind 重构）。
 * 2026-11-12：草图编辑态实体/控制点选择并入同一选择权威（ADR-0018），
 * 但不投影到 connection.selectionSet（非 iModel 元素）。
 */
export type CanvasSelectionKind =
  | 'part'
  | 'face'
  | 'edge'
  | 'vertex'
  | 'feature'
  | 'sketchEntity'
  | 'sketchConstraint'
  // V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 design-nominal 选择。
  // 只带 canonical stable `lbid_`；不填 v1 数字 entityId/constraintId。
  | 'sketchV2Entity'
  | 'sketchV2Vertex'
  | 'sketchV2Constraint';

/**
 * 画布选择集条目——viewport pick → store 回流的寻址单位
 *（选择驱动 UI：ribbon 组重排/高亮、画布右键按 kind 重构的依据）。
 * T5 定宿主（T2 挂账「CanvasSelection 无宿主」收口）：存 store.canvas
 * .selection；label/featureType 为可选显示/路由元数据（featureType 是
 * 「编辑特征」路由 tools.run 的目标 toolId）。
 * M-A5.2 T1：face/edge 条目携带宿主 body + 持久拓扑 id（子实体选择不经
 * SelectionSet，由工具写入）。
 */
export interface CanvasSelection {
  kind: CanvasSelectionKind;
  id: string;
  /** 显示名（菜单标签「删除 {{name}}」插值；缺省回退 id）。 */
  label?: string;
  /** kind=feature 时的特征类型（edit 模式 FeatureDialog 的寻址元数据，如 extrude）。 */
  featureType?: string;
  /** face/edge/vertex 必填：所属 BodySolid 元素 id（=getBodies.bodyKey）。 */
  ownerBodyKey?: string;
  /**
   * R2-WEB：kind=part 时 BodyInfo 的只读 v2 身份（bodyId/partId）。
   * 仅显示元数据；selectionSet 投影与 undo 仍只认 `id`（legacy bodyKey）。
   */
  bodyId?: string;
  partId?: string;
  /** face/edge 持久拓扑 id（edge=ref.edge；face=resolveFaceRef.ref）；vertex 无持久契约。 */
  topologyId?: LubanTopologyId;
  /**
   * face/edge 会话级 cache id（仅拾取工具活跃期间有效；工具退出即失效）。
   * edge 删除菜单以它的在场作为可执行前提；**face 删除是 blocked-kernel**
   *（N3B / ADR-MAP-10 S-K3），即使 cacheId 在场也不得进入删除通道。不得把它
   * 当作持久标识。
   */
  cacheId?: number;
  /** kind=sketchEntity：所属草图特征 id（updateSketch 寻址）。 */
  sketchId?: string;
  /** kind=sketchEntity：草图实体 id（SketchEntityDto.id）。 */
  entityId?: number;
  /** 拾取部位：曲线本体或控制点（控制点后续拖拽差异化用）。 */
  sketchPart?: 'curve' | 'handle';
  /** 控制点序号（sketchPart=handle；端点/圆心/样条控制点统一序号）。 */
  handleIndex?: number;
  /** kind=sketchConstraint：尺寸/约束 id（SketchConstraintDto.id）。 */
  constraintId?: number;
  /**
   * V2-B01 S2：v2 选择条目的 canonical stable ID（`lbid_`）。
   * - sketchV2Entity：`sketchV2EntityId`（= entityId；`id` 与它相同）
   * - sketchV2Vertex：`sketchV2VertexId` + owner `sketchV2EntityId`
   * - sketchV2Constraint：`sketchV2ConstraintId`（只读；无 PersistentRef）
   * 这些字段不参与 selectionSet 投影、undo 载荷或 legacy 写寻址。
   */
  sketchV2EntityId?: string;
  sketchV2VertexId?: string;
  sketchV2ConstraintId?: string;
}

/** 特征条目（双段树特征段视图模型；数据由消费方注入——壳期空集，RPC 接线后走 react-query）。 */
export interface FeatureNode {
  id: string;
  name: string;
  /** 特征类型（:type 筛选依据；ribbon 工具 id 同族命名，如 sketch/extrude/fillet）。 */
  type: string;
  /** 重生成失败（os-11：出错特征红色显示）。 */
  hasError: boolean;
  /** 有警告（:warnings 筛选依据）。 */
  hasWarning?: boolean;
  /** 已抑制（os-11：抑制斜体；:suppressed 筛选依据）。 */
  isSuppressed: boolean;
  /** 已隐藏（:hidden 筛选依据；画布隐藏集 store.canvas.hiddenIds 叠加其上）。 */
  isHidden: boolean;
  /** 使用/更改的变量名（:variable 筛选依据，区分大小写）。 */
  variables?: readonly string[];
  /**
   * W46 S16：落库参数快照（FeatureTreeEntry.params 直通）——树菜单相机项
   * （草图放大/视图垂直于）读 plane+entities；不参与筛选/命名。
   */
  params?: unknown;
  /**
   * R2-WEB（v1.88）：只读 v2 身份投影（featureInstanceId/refVersion/
   * paramsVersion/paramsDigest）。仅显示/诊断/写入门禁用；不是第二事实源，
   * 选择与 FeatureOp 仍用 `id`/`stableId` legacy 定位。
   */
  identity?: FeatureIdentityView;
}

/** 零件条目（双段树零件段视图模型；注入口径同 FeatureNode）。 */
export interface PartNode {
  id: string;
  name: string;
  isHidden: boolean;
  hasError?: boolean;
  /** W1.5b：逐 body 体积（mm³，质量属性读面；缺省=未读取/不可用，不显示）。 */
  volumeMm3?: number;
  /**
   * R2-WEB（v1.88）：BodyInfo.bodyId/partId 的只读显示投影。
   * 选择/视口/删除目标仍用 bodyKey（legacy 定位句柄）。**真实行为**：合法的
   * bodyId/partId 会随 `partSelectionsFromTree` 派生的 part 选择作为只读元数据
   * 进入 store.canvas.selection（`canvasSelectionKey` 参与等值判定），但**不进入**
   * selectionSet 投影、undo 载荷或任何写操作的寻址，不构成第二事实源。
   */
  bodyId?: string;
  partId?: string;
  identity?: BodyIdentityView;
}

/** 双段树活动段（os-11 左栏：特征列表 / 零件列表）。 */
export type TreeTab = 'features' | 'parts';

/**
 * 右侧停靠面板活动页签（沿用旧应用 EditorDockPanel 三类：
 * 工具设置 / 版本历史 / 显示设置）。
 */
export type DockTab = 'toolSettings' | 'history' | 'display';

/** tree 切片——树选中/展开 + 双段活动段（spec §3 编辑器会话态）。 */
export interface PartStudioTreeState {
  activeTab: TreeTab;
  selectedNodeIds: readonly string[];
  expandedNodeIds: readonly string[];
}

/** dock 切片——停靠页签与开合。 */
export interface PartStudioDockState {
  activeTab: DockTab;
  isOpen: boolean;
}

/** tool 切片——当前激活工具（ribbon/画布拾取的会话锚点）。 */
export interface PartStudioToolState {
  activeToolId: string | null;
}

/** 草图阵列/变换会话（AIRR 2026-11-12：Onshape canvas gizmo）。 */
export interface SketchPatternSession {
  /** 'use'=草图「使用」拾取会话（2026-11-13；同一会话槽位，画布由 Use 覆盖层接管）。 */
  kind: 'linear' | 'circular' | 'transform' | 'use';
  /**
   * P1-A 关系管理（default off）：编辑既有 Pattern relation 时的 canonical
   * relationId（`lbid_`）。会话态不是持久身份；缺省=创建新关系。同一 gizmo
   * 会话槽，host 按它解析持久 relation 进入编辑模式；无第二工具/预览通道。
   */
  relationId?: string;
}

/**
 * P1-A Mirror relation 编辑会话（default off）：`Edit mirror` 菜单 →
 * 生产 `Sketch.Mirror` 工具的**一次性** handoff。`IModelApp.tools.run(toolId)`
 * 没有参数注入通道、也不允许第二套工具/全局可变工具参数；宿主在启动工具前
 * 写本会话，工具安装时消费并清零（随后从设计读面重新解析 relation/seed/轴）。
 * 会话不是持久身份：不写 params/BIS、不进 undo；连接/设计换代或工具退出即清。
 */
export interface SketchMirrorEditSession {
  /** canonical `lbid_` relation id（由当前设计账本解析，host 启动前已复验）。 */
  readonly relationId: string;
  /**
   * 会话内一次性 nonce（store 单调分配；**不是**持久身份/StableId）。工具退出
   * 清理只清自己消费的会话，避免前任工具 cleanup 误清后继工具的 handoff。
   */
  readonly sessionId: number;
}

/** sketch 切片——草图模式（ribbon 变身/栅格覆盖层/树红显的开关源）。 */
export interface PartStudioSketchState {
  isActive: boolean;
  activeSketchId: string | null;
  /**
   * M6-a T5：活动草图平面（世界系米制三向量，SketchPlaneDto）。
   * 数据源两条：① SketchDialog 确认链（onConfirm → 宿主 PartStudioCanvas 经
   * sketchPlaneFromOption 映射下发 setActiveSketchPlane）；② 树「编辑草图」入口
   * （M6-b T1：FeatureTree.handleEditSketch 自树行 params.plane 回显——shared v1.7
   * SketchDto.plane 落库回传链）。绘制工具取点投影与 AccuDraw 锁定以此为草图面。
   * null=契约缺省 XY@z=0（insertSketch op 省略 plane 键的同义语义，与后端
   * planeZ v1 一致）。
   */
  activeSketchPlane: SketchPlaneDto | null;
  /** v1.23（ADR-0004）：构造模式——新绘制曲线带 construction=true，不参与面域。 */
  constructionMode?: boolean;
  /** 2026-11-13 Onshape live：进入/退出草图不改相机（无相机意图字段）。 */
  /**
   * ADR-0018 S1g：草图对话框「显示约束」开关（Onshape live 默认勾选）。
   * false 时隐藏约束 glyph 与尺寸标注覆盖层（live 实测两者同时消失），
   * 一并关闭其选中/双击改值拾取；缺省 true。
   */
  showConstraints?: boolean;
  /**
   * ADR-0020 §2.6 D1：草图对话框「显示表达式」开关（live 默认勾选）。
   * true 时 driving 且带 `expression` 的尺寸标签显示表达式原文；false 显示
   * 求值后的数值格式。纯显示投影，不改 params；缺省 true。
   */
  showExpressions?: boolean;
  /**
   * AIRR 2026-11-12：草图阵列会话（Onshape canvas gizmo）。null/缺省=未激活。
   * 激活期间画布由 SketchPatternGizmo 接管指针，SketchEntityPicker 只显示选择。
   */
  pattern?: SketchPatternSession | null;
  /**
   * P1-A Mirror relation 编辑 handoff（default off）：仅在 relations enforce +
   * v2 可写时由宿主写入，`Sketch.Mirror` 安装时消费；null/缺省=无编辑请求
   * （ribbon `Sketch.Mirror` 保持既有创建流程）。与 pattern 会话互斥（启动前
   * 拒绝/取消 pattern 会话），不是第二工具/预览/undo 状态。
   */
  mirrorEdit?: SketchMirrorEditSession | null;
}

/** commandPalette 切片——命令搜索面板（alt+/）开关 + 查询词 + ribbon 亮显。 */
export interface PartStudioCommandPaletteState {
  isOpen: boolean;
  /** 当前查询词（ribbon「亮显工具栏中的工具」的数据源；T4）。 */
  query: string;
  /** 亮显开关（os-23 勾选，默认开）。 */
  highlightEnabled: boolean;
}

/** canvas 切片——画布选择集（viewport pick → store 回流）+ 会话隐藏集。 */
export interface PartStudioCanvasState {
  /** 画布选择集（右键菜单按 primary.kind 重构的依据；T6 viewport pick 接线后写入）。 */
  selection: readonly CanvasSelection[];
  /** 隐藏集（画布菜单「隐藏」的会话记录；FeatureOverrideProvider 消费、:hidden 叠加）。 */
  hiddenIds: readonly string[];
}

/**
 * dialog 切片——画布内联非模态对话框的宿主寻址（T6：FeatureDialog/SketchDialog
 * 由 PartStudioCanvas 按 active 渲染）。feature 段双模式（M4-T6 拉伸闭环）：
 * - mode 'new'：ribbon「拉伸」创建路由（featureType 即提交 op 的特征类型）；
 * - mode 'edit'：树上「编辑…」路由（featureId 为宿主 FeatureDialog 的
 *   重挂 key——M3-T6 台账①根治本地态跨特征残留；featureName/featureType
 *   供标题与后续 updateParams 路由）。
 * sketch=新建草图（ribbon newSketch 激活路由）。
 */
/**
 * 变量对话框切片（ADR-0020 S3b）：一次性非模态面板寻址。
 * - `variables`：变量命令（新建）/树行双击（variableId 编辑）；
 * - `inline-create`：尺寸字段未知 `#name` + Enter / 补全「新建变量…」——
 *   预填名称 token、尺寸当前值文本与单位，anchor 为尺寸对话框右侧 client 坐标。
 * 与 `dialog`（特征/草图）互不替代；同一时刻只有这一个变量面板（宿主去重）。
 */
export type PartStudioVariablesDialogState =
  | { active: null }
  | { active: 'variables'; variableId?: string }
  | {
    active: 'inline-create';
    name: string;
    valueText: string;
    /** 内联创建默认类型（固定 length；live 初始默认未采到，S3b P2-4）。 */
    type?: VariableType;
    anchor?: { x: number; y: number };
  };

/**
 * 变量整表写共享互斥（S3b re-review P2-2）：树删除与对话框提交共用同一
 * in-flight 门，避免两表面各持 busy 时用同一份旧表并发重组（后写覆盖先写）。
 * 纯会话态，不是数据源；提交前同步置位，刷新完成后清位（失败也清）。
 */
export interface PartStudioVariablesWriteState {
  inFlight: boolean;
}

export type PartStudioDialogState =
  | { active: null }
  /** B5：patternKind 为 ribbon 入口的初始阵列类型（LinearPattern→linear、CircularPattern→circular）；
   * 对话框内仍可自由切换（参数化特征载荷 kind 以对话框当前值为准）。 */
  | {
    active: 'feature';
    mode: 'new';
    featureType: LubanFeatureType;
    patternKind?: PatternParams['kind'];
    /** 打开对话框时的预选面快照（抽壳：对话框打开会暂停选择工具并清空选择，
     *  必须在路由时捕获输入面）。 */
    inputFaces?: readonly CanvasSelection[];
  }
  | { active: 'feature'; mode: 'edit'; featureId: string; featureName: string; featureType: string }
  | { active: 'sketch'; sketchId: string | null };

/**
 * viewOnly 切片——仅查看模式（T7 汉堡菜单「切换到仅查看模式」切换；
 * os-24 菜单项 checkmark 数据源，后续消费面：ribbon 只读态/编辑工具禁用）。
 */
export interface PartStudioViewOnlyState {
  isActive: boolean;
}

/** 默认几何图元（Onshape 初始树：Origin + Top/Front/Right 三基准面）。 */
export type DatumId = 'origin' | 'top' | 'front' | 'right';

/**
 * datum 切片——默认几何图元可见性/展开/选中（2026-11-02 Onshape 对齐）。
 * **合成 id 不进入 tree.selectedNodeIds / canvas.hiddenIds**：这些 id 不是 iModel
 * element，误传给 EmphasizeElements/hideElements 会产生无效元素操作。
 */
export interface PartStudioDatumState {
  /** 有效可见性（树/装饰件消费；由 Session 按模型/草图状态实时同步）。 */
  visibility: Record<DatumId, boolean>;
  /** 用户眼睛按钮覆盖（仅 scope 切换时清空；优先于自动规则）。 */
  visibilityOverrides: Partial<Record<DatumId, boolean>>;
  expanded: boolean;
  selectedId: DatumId | null;
}

/**
 * part-studio 编辑器会话态聚合（spec §3 五分法：编辑器会话态唯一归属
 * zustand；服务端态归 react-query、运行时态归 viewer，不进本类型）。
 */
export interface PartStudioState {
  tree: PartStudioTreeState;
  dock: PartStudioDockState;
  tool: PartStudioToolState;
  sketch: PartStudioSketchState;
  commandPalette: PartStudioCommandPaletteState;
  canvas: PartStudioCanvasState;
  dialog: PartStudioDialogState;
  /** ADR-0020 S3b：变量对话框（命令/树编辑/内联创建）一次性寻址。 */
  variablesDialog: PartStudioVariablesDialogState;
  /** ADR-0020 S3b：变量整表写共享互斥（树删除 × 对话框提交）。 */
  variablesWrite: PartStudioVariablesWriteState;
  viewOnly: PartStudioViewOnlyState;
  datum: PartStudioDatumState;
}
