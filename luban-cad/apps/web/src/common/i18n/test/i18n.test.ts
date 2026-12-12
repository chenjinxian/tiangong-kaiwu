// src/common/i18n/test/i18n.test.ts
import { describe, expect, it } from 'vitest';
import { changeAppLanguage, initI18n } from '../index.js';

/** 展平键集（Task 1 口径）：嵌套对象递归为点路径，供 zh/en 深比较与存在性断言。 */
const flatten = (obj: unknown, prefix = ''): string[] =>
  Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? flatten(v, `${prefix}${k}.`)
      : [`${prefix}${k}`]);

/** 三个路由页 t('auth.*') 实际取用的键集（与 SignInRoute/SignUpRoute/
 * ForgotPasswordRoute 逐条对账；漏任一即渲染裸键名）。 */
const REQUIRED_AUTH_KEYS = {
  // AuthFormField 密码可见切换钮 aria 文案（终审 M-a i18n 化后挂账守卫）。
  form: [
    'form.showPassword', 'form.hidePassword',
  ],
  signIn: [
    'signIn.title', 'signIn.subtitle',
    'signIn.emailLabel', 'signIn.emailRequired', 'signIn.emailInvalid',
    'signIn.passwordLabel', 'signIn.passwordRequired',
    'signIn.rememberMe', 'signIn.forgotPassword',
    'signIn.submit', 'signIn.submitting',
    'signIn.tooManyRequests', 'signIn.noAccount', 'signIn.register',
    'signIn.heroTitle', 'signIn.heroSubtitle',
    'signIn.heroTokenHub', 'signIn.heroTokenReady', 'signIn.heroTokenNote',
  ],
  signUp: [
    'signUp.title', 'signUp.subtitle',
    'signUp.firstNameLabel', 'signUp.firstNameRequired',
    'signUp.lastNameLabel', 'signUp.lastNameRequired',
    'signUp.emailLabel', 'signUp.emailRequired', 'signUp.emailInvalid',
    'signUp.passwordLabel', 'signUp.passwordRequired',
    'signUp.confirmPasswordLabel', 'signUp.confirmPasswordRequired', 'signUp.mismatch',
    'signUp.termsLabel', 'signUp.termsRequired',
    'signUp.submit', 'signUp.submitting',
    'signUp.tooManyRequests', 'signUp.registrationClosed',
    'signUp.haveAccount', 'signUp.signIn',
    'signUp.strength.tooShort', 'signUp.strength.weak', 'signUp.strength.medium',
    'signUp.strength.strong', 'signUp.strength.veryStrong',
    'signUp.heroTitle', 'signUp.heroSubtitle',
    'signUp.heroTokenHub', 'signUp.heroTokenReady', 'signUp.heroTokenNote',
  ],
  forgot: [
    'forgot.title', 'forgot.subtitle',
    'forgot.emailLabel', 'forgot.emailRequired', 'forgot.emailInvalid',
    'forgot.submit', 'forgot.submitting',
    'forgot.success', 'forgot.error', 'forgot.tooManyRequests', 'forgot.backToLogin',
    'forgot.heroTitle', 'forgot.heroSubtitle',
    'forgot.heroTokenHub', 'forgot.heroTokenReady', 'forgot.heroTokenNote',
  ],
} as const;

/** AuthSession / ApiClientError 以 i18nKey 引用的 common.errors 键。 */
const REQUIRED_ERROR_KEYS = [
  'errors.loginFailed',
  'errors.registerFailed',
  'errors.forgotPasswordFailed',
  'errors.sessionExpired',
  'errors.apiRequestFailed',
] as const;

/** DocumentsPage（Task 5）实际取用的 documents.* 键集——与
 * modules/documents 组件逐条对账；漏任一即渲染裸键名。 */
const REQUIRED_DOCUMENT_KEYS = [
  'userMenu.open', 'userMenu.account', 'userMenu.darkMode', 'userMenu.logout',
  'filters.recent', 'filters.favorites', 'filters.my', 'filters.shared', 'filters.public',
  'createMenu.button', 'createMenu.newDocument', 'createMenu.newFolder',
  'createMenu.importFile', 'createMenu.importFrom', 'createMenu.labelTag',
  'capability.title', 'capability.confirm',
  'section.count', 'section.searchResults',
  // B-model P2.1：/documents 双区（B 项目区 + A 旧文档区）与模式徽标。
  'projects.title', 'projects.count', 'projects.empty', 'projects.searchEmpty', 'mode.b',
  'actions.refresh', 'actions.retry', 'actions.clearSearch', 'actions.open', 'actions.details',
  'actions.rename', 'actions.favorite', 'actions.unfavorite', 'actions.share', 'actions.delete',
  'search.placeholder', 'search.noResults', 'search.noResultsHint',
  'empty.myTitle', 'empty.myDescription',
  'states.loading', 'states.errorTitle', 'states.unnamed', 'states.noDate',
  'view.tile', 'view.table',
  'table.name', 'table.owner', 'table.role', 'table.createdAt', 'table.modifiedAt', 'table.rowActions',
  'info.title', 'info.owner', 'info.role', 'info.createdAt', 'info.modifiedAt',
  'info.description', 'info.noDescription', 'info.project',
  'deleteDialog.title', 'deleteDialog.message', 'deleteDialog.cancel', 'deleteDialog.confirm',
  'create.title', 'create.nameLabel', 'create.nameRequired', 'create.submit', 'create.cancel',
  'rename.title', 'rename.nameLabel', 'rename.submit', 'rename.cancel',
  'sort.label', 'sort.name', 'sort.modifiedAt', 'sort.createdAt', 'sort.ascending', 'sort.descending',
  'shareDialog.title', 'shareDialog.close',
  'shareDialog.tabs.members', 'shareDialog.tabs.invite',
  // 品牌改造：开发阶段侧栏说明（全部功能免费；不再有订阅/升级入口）。
  'sidebar.developmentNote',
] as const;

/** DocumentDetailsPage（Task 6）实际取用的 documents.detail.* 键集——与
 * modules/document-details 组件逐条对账；漏任一即渲染裸键名。 */
const REQUIRED_DOCUMENT_DETAIL_KEYS = [
  'detail.breadcrumb.documents',
  'detail.status.active',
  'detail.meta.createdAt', 'detail.meta.updatedAt',
  'detail.imodelCount', 'detail.syncing', 'detail.syncingTitle',
  'detail.actions.createIModel',
  'detail.states.loading', 'detail.states.errorTitle', 'detail.states.errorDescription',
  'detail.states.retry', 'detail.states.back',
  'detail.create.title', 'detail.create.nameLabel', 'detail.create.nameRequired',
  'detail.create.descriptionLabel', 'detail.create.failed',
  // ADR-0001 P0 终审 I3：403（imodels_manage 守卫）专属文案键。
  'detail.create.forbidden',
  // P2.3：B 文档创建后的初始化等待/失败重试 + A 旧文档只读横幅。
  'detail.create.initializing', 'detail.create.initializationFailed',
  'detail.create.missingFiles', 'detail.create.timeout', 'detail.create.statusQueryFailed',
  'detail.create.retry', 'detail.create.checkAgain', 'detail.create.retryHint',
  'detail.create.terminalRetryHint', 'detail.create.close',
  'detail.legacy.bannerTitle', 'detail.legacy.bannerDescription',
  'detail.card.open', 'detail.card.moreActions', 'detail.card.initialized',
  'detail.card.initializing', 'detail.card.noDescription', 'detail.card.untitled',
  'detail.card.deleteTitle', 'detail.card.deleteMessage',
  // P0 Task 2：四态徽标文案键（失败/缺文件/等待重试/未知不得复用「初始化中」）。
  'detail.card.initializationFailed', 'detail.card.missingFiles',
  'detail.card.retryScheduled', 'detail.card.unknownState',
  'detail.empty.title', 'detail.empty.description',
] as const;

/** SettingsPage（M2 Task 7）实际取用的 settings.* 键集——与
 * modules/settings 组件逐条对账；漏任一即渲染裸键名。 */
const REQUIRED_SETTINGS_KEYS = [
  'breadcrumb.back', 'breadcrumb.current',
  'userMenu.open', 'userMenu.account', 'userMenu.darkMode', 'userMenu.logout',
  // 品牌改造：订阅分区/支付项移除（开发阶段全部功能免费），保留帐户+团队。
  'nav.sections.account', 'nav.sections.team',
  'nav.items.profile', 'nav.items.email', 'nav.items.preferences', 'nav.items.notifications',
  'nav.items.security', 'nav.items.devices', 'nav.items.applications', 'nav.items.integrations',
  'nav.items.developer', 'nav.items.team',
  'profile.title', 'profile.avatarHint', 'profile.changeAvatar', 'profile.removeAvatar',
  'profile.firstName', 'profile.lastName', 'profile.username', 'profile.nickname', 'profile.bio',
  'preferences.title', 'preferences.darkMode', 'preferences.language',
  'placeholder.title', 'placeholder.description',
] as const;

/** PartStudioPage（M3 Task 3）实际取用的 partStudio.* 键集——与
 * modules/part-studio 组件逐条对账；漏任一即渲染裸键名。 */
const REQUIRED_PART_STUDIO_KEYS = [
  'topBar.breadcrumb.documents',
  'topBar.branch.main',
  'topBar.share', 'topBar.help',
  'topBar.userMenu.open', 'topBar.userMenu.account',
  'topBar.userMenu.darkMode', 'topBar.userMenu.logout',
  'sidebar.railLabel',
  'sidebar.rail.features', 'sidebar.rail.parts',
  'sidebar.rail.assemblies', 'sidebar.rail.import',
  'sidebar.tree.features', 'sidebar.tree.parts',
  'sidebar.tree.emptyFeatures',
  // M4 Task 6：真数据源接线，壳期「假 Part 1」占位键移除（M3 终审 T5-②③ 收口），
  // 零件段 empty 态键接入；tree 六态/命名映射 + 对话框提交面键（loadFailed/retry/
  // unnamedElement/featureTypes.*/distance*/submitSuccess 由消费组件与测试钉用）。
  'sidebar.tree.emptyParts',
  'tree.loadFailed', 'tree.retry', 'tree.unnamedElement',
  'tree.featureTypes.extrude', 'tree.featureTypes.booleanAdd', 'tree.featureTypes.booleanSubtract',
  'tree.featureTypes.fillet', 'tree.featureTypes.chamfer', 'tree.featureTypes.shell',
  // M6-a T7：草图节点本地化（featureTypes.sketch）+ 树行编辑入口（编辑草图…）。
  'tree.featureTypes.sketch', 'tree.editSketch',
  // M6-b T4：revolve 通道——树类型标签 + 轴下拉/无轴门禁/全方位/角度（度制）。
  'tree.featureTypes.revolve',
  // B2 v1.11：loft 树类型标签 + 双截面选择器（截面草图 1/2、两草图门禁/同草图提示）。
  'tree.featureTypes.loft',
  'featureDialog.loftSectionsLabel', 'featureDialog.loftSectionLabel',
  'featureDialog.loftNeedsTwoSketchesHint', 'featureDialog.loftDuplicateHint',
  'featureDialog.loftSelectionStaleHint', 'featureDialog.loftParallelHint',
  'featureDialog.axisLabel', 'featureDialog.axisOption', 'featureDialog.noAxisHint',
  'featureDialog.fullRevolveLabel', 'featureDialog.angleLabel', 'featureDialog.angleInvalid',
  // M6-b T6：fillet 通道——边标签/半径/切向延伸/添加边拾取/边 chips/门禁 +
  // 拾取工具提示与解析失败 toast（filletPick.*）。
  'featureDialog.filletEdgesLabel', 'featureDialog.radiusLabel', 'featureDialog.radiusInvalid',
  'featureDialog.propagateSmoothLabel', 'featureDialog.addEdge', 'featureDialog.stopPick',
  'featureDialog.pickingHint', 'featureDialog.noEdgesHint', 'featureDialog.noBodyHint',
  'featureDialog.edgeUnpickable',
  'featureDialog.edgeChip', 'featureDialog.removeEdge',
  'filletPick.prompt', 'filletPick.resolveFailed',
  // M-A5.2：面/边选择模式——ribbon 组/工具 + 拾取工具提示/解析失败/面边标签。
  'ribbon.groups.selection', 'ribbon.tools.selectFace.label', 'ribbon.tools.selectEdge.label',
  'subEntitySelect.prompt', 'subEntitySelect.resolveFailed',
  'subEntitySelect.faceLabel', 'subEntitySelect.edgeLabel',
  // M-A5.2 T5：owner-aware 画布菜单——隐藏/选中所属实体、owner 不可用、面/边删除禁用。
  'canvasMenu.hideOwner', 'canvasMenu.selectOwner', 'canvasMenu.selectOwnerUnavailable',
  'canvasMenu.deleteUnsupported', 'canvasMenu.subEntityDeleteStale',
  'canvasMenu.subEntityDeleteSuccess',
  // N3B：面删除入口 blocked-kernel 禁用文案（不可用/隐藏，不打开 HITL）。
  'canvasMenu.deleteFaceBlocked', 'canvasMenu.deleteFaceBlockedReason',
  // B6 M-A3.2a：newBody 复选 + 目标实体选择 + body 读面加载提示；零件段 body 缺省名。
  'featureDialog.newBodyLabel', 'featureDialog.targetBodyLabel',
  'featureDialog.bodiesLoadingHint', 'featureDialog.bodiesUnavailableHint',
  'featureDialog.filletTargetBody', 'featureDialog.filletMixedBodies',
  'featureDialog.filletOwnerInvalid', 'featureDialog.unownedTargetHint',
  'tree.defaultBodyName', 'tree.bodiesReadFailed',
  // R2-WEB（v1.88）：v2 身份只读显示/混合提示/编辑门/稳定错误。
  'tree.propertiesBodyId', 'tree.propertiesPartId',
  'rpcV2.badge', 'rpcV2.mixed', 'rpcV2.invalid', 'rpcV2.writeBlocked',
  'rpcV2.editBlocked', 'rpcV2.edgeRefsMixed', 'rpcV2.faceRefsMixed',
  'rpcV2.sketchIdentity', 'rpcV2.regionIdentity',
  // B6 M-A5 T2：树变异接线 + 逐 body 可见性——eye 隐藏/显示/菜单项文案、
  // 删除/抑制成功失败 toast、无驱动源拒收、只读提示（侧栏 + 画布菜单）。
  'tree.hideBody', 'tree.showBody',
  'tree.deleteSuccess', 'tree.deleteFailed',
  'tree.suppressSuccess', 'tree.suppressFailed',
  'tree.noSourceFeature', 'tree.readonlyHint',
  // F1 终审修复：画布 part 删除未命中 active authored body 的诚实拒收 toast。
  'canvasMenu.deleteUnavailable', 'canvasMenu.readonlyHint',
  // B6 M-A4.2a：body boolean 通道——树标签/新对话框标题 + 字段/门禁/提示/错误。
  'tree.featureTypes.booleanBodies', 'ribbon.tools.booleanBodies.label',
  'featureDialog.booleanBodiesParametersLabel', 'featureDialog.booleanBodiesTargetLabel',
  'featureDialog.booleanBodiesToolsLabel', 'featureDialog.booleanBodiesOperationLabel',
  'featureDialog.booleanBodiesOperationOptions.unite', 'featureDialog.booleanBodiesOperationOptions.subtract',
  'featureDialog.booleanBodiesOperationOptions.intersect',
  'featureDialog.booleanBodiesKeepToolsLabel',
  'featureDialog.booleanBodiesConsumeHint', 'featureDialog.booleanBodiesToolLockHint',
  'featureDialog.booleanBodiesNeedsTwoHint', 'featureDialog.booleanBodiesUnavailableHint',
  'featureDialog.booleanBodiesToolsMissingHint', 'featureDialog.booleanBodiesTargetInToolsError',
  'featureDialog.distanceLabel', 'featureDialog.distanceInvalid', 'featureDialog.submitSuccess',
  // T6 评审 round 1：租约警示（I-2）+ edit 模式提示行（M-1）。
  'featureDialog.leaseBusy', 'featureDialog.editHint',
  // M5 发布窗（B2 只读写门禁）：canEdit=false 的只读提示 + hook 层 readonly 拒收错误。
  'featureDialog.readonlyHint', 'featureSystem.readonlyConnection',
  'dock.tabs.toolSettings', 'dock.tabs.history', 'dock.tabs.display',
  'dock.placeholder',
  // M4 Task 7：dock 版本历史真面板（changesets 六态 + 保存/推送动作钮）。
  'dock.history.listLabel', 'dock.history.empty', 'dock.history.current',
  'dock.history.noDescription', 'dock.history.loadFailed', 'dock.history.retry',
  'dock.history.save', 'dock.history.unpushed', 'dock.history.push',
  // B-model P0 Task 5：版本历史面板命名版本分组标题。
  'dock.history.namedVersions',
  // M4 Task 7：推送对话框（描述必填 + 成功 toast/失败就地；旧应用
  // PushChangesetDialog 形态移植；B-model P0 Task 5 起标题改「推送变更」，
  // 与顶栏「保存版本」→ Named Version 对话框语义分离）。
  'pushChangeset.title', 'pushChangeset.descriptionLabel', 'pushChangeset.required',
  'pushChangeset.descriptionPlaceholder', 'pushChangeset.cancel', 'pushChangeset.confirm',
  'pushChangeset.pushing', 'pushChangeset.success', 'pushChangeset.pushFailed',
  // B-model P0 Task 5：创建 Named Version 对话框（名称必填 + 成功 toast/失败就地）。
  'namedVersion.title', 'namedVersion.nameLabel', 'namedVersion.namePlaceholder',
  'namedVersion.descriptionLabel', 'namedVersion.descriptionPlaceholder',
  'namedVersion.required', 'namedVersion.cancel', 'namedVersion.confirm',
  'namedVersion.saving', 'namedVersion.success', 'namedVersion.failed',
  'tabs.fitView', 'tabs.newTab', 'tabs.partStudio',
  'status.connection', 'status.connecting', 'status.connected', 'status.connectionFailed',
  'status.editMode', 'status.editModePart',
  'status.units', 'status.unitMm',
  'status.viewType', 'status.viewIso',
  // M5 Task 2：连接相位呈现（briefcase isLoading/error 消费）——状态栏打开中
  // 文案 + 画布错误面（标题/诚实重试路径）+ 推送对话框断连兜底 toast。
  'status.openingDocument',
  'connection.errorTitle', 'connection.errorHint',
  'pushChangeset.disconnected',
  // M3 Task 4：ribbon/命令搜索/能力引导对话框 chrome 键——ribbon.tools.* 与
  // ribbon.items.*（27+44 条）由 ribbon-registry.test.ts 数据驱动守卫。
  'ribbon.toolbarLabel', 'ribbon.searchTools', 'ribbon.searchShortcut',
  'palette.title', 'palette.placeholder', 'palette.hint', 'palette.returnHint',
  'palette.close', 'palette.highlight', 'palette.empty',
  'capability.close',
  // M3 Task 6：草图模式变身 + 非模态对话框 chrome 键——ribbon.sketchTools.*
  // 与 sketchGroups.*（12+3 条）由 SketchDialog.test 数据驱动守卫。
  'ribbon.sketchToolbarLabel', 'ribbon.exitSketch',
  // M4 Task 3：工具注册编排失败通知（PartStudioPage 编排层，错误面必须可见）。
  'tools.registrationFailed',
  // M4 Task 4：顶栏右侧撤销/重做/保存三钮组（对齐 os-11）。T4 评审 I-1 演进
  //（M4-T7 承接）：顶栏第三钮改「保存版本」推送入口（saveChanges no-op 收敛
  // 问题根治），save/saving 两键随旧语义除名；saveFailed 仍为保存/推送失败
  // 错误面（Ctrl+S 当前未绑定）。
  'topBar.edit.undo', 'topBar.edit.redo', 'topBar.edit.saveVersion',
  'topBar.edit.saveFailed',
  'featureDialog.confirm', 'featureDialog.cancel',
  'featureDialog.resultTypeTabs', 'featureDialog.booleanScopeTabs',
  // M7 v1.10（B1 复审）：布尔上游门禁 / 相交不支持的诚实提示。
  'featureDialog.booleanNoBodyHint', 'featureDialog.booleanIntersectUnsupported',
  // Tutorial 2 v1.19：特征内 operation（新建/加入）与合并范围回显。
  'featureDialog.booleanOperationUnsupported', 'featureDialog.mergeScopeHint',
  'featureDialog.entitiesLabel', 'featureDialog.fastPick',
  // M6-a T6：拉伸草图通道——草图下拉/面域下拉/无草图无面域门禁/选中回显 chip。
  'featureDialog.sketchLabel', 'featureDialog.sketchPlaceholder',
  'featureDialog.noSketchHint', 'featureDialog.regionLabel',
  'featureDialog.regionOption', 'featureDialog.regionOptionLargest',
  // M6-c T3：复合面域多选 chips——全选/清空轻量操作 + 空选门禁提示。
  'featureDialog.regionSelectAll', 'featureDialog.regionClearAll',
  'featureDialog.noRegionSelectedHint',
  'featureDialog.noRegionHint', 'featureDialog.regionUnreadable',
  'featureDialog.sketchFaceChip', 'featureDialog.sketchFaceChipWithRegion',
  // M6-c T5：旋转轴按几何判型命名（竖直/水平/斜线+同类序号；axisOption 退为
  // 无解算坐标时的回退）+ 底部滑杆对齐采集规格（透明度，替 M3 期回滚滑杆）。
  'featureDialog.axisOptionVertical', 'featureDialog.axisOptionHorizontal',
  'featureDialog.axisOptionSlanted',
  'featureDialog.transparencyLabel', 'featureDialog.finish',
  'featureDialog.help', 'featureDialog.helpText',
  'sketchDialog.defaultTitle', 'sketchDialog.confirm', 'sketchDialog.cancel',
  'sketchDialog.planeLabel', 'sketchDialog.planePlaceholder', 'sketchDialog.fastPick',
  'sketchDialog.optionsGroup', 'sketchDialog.history', 'sketchDialog.help',
  'sketchDialog.helpText',
  // M6-a T4：SketchDialog 只读写门禁提示（canEdit=false 时 ✓ 禁用的诚实呈现）。
  'sketchDialog.readonlyHint',
  'sketch.constraintsOverlay',
  // M6-b T5：约束/尺寸工具×8 + SketchPanel——工具分阶段提示/槽位拒收/toast +
  // 共享词表（实体/约束/尺寸种类名，工具与面板单源）+ 面板 chrome（DOF 徽标
  // 四态/三清单页签/尺寸确认与内联编辑/级联删除/空态/错误）。
  // ribbon.sketchTools.*（18 条）仍由 SketchDialog.test 数据驱动守卫。
  'sketch.constraint.prompts.coincidentFirst', 'sketch.constraint.prompts.coincidentSecond',
  'sketch.constraint.prompts.linearFirst', 'sketch.constraint.prompts.linearPairSecond',
  'sketch.constraint.prompts.pairFirst', 'sketch.constraint.prompts.pairSecond',
  'sketch.constraint.prompts.equalFirst', 'sketch.constraint.prompts.equalSecond',
  'sketch.constraint.reject.coincidentNeedsPoint', 'sketch.constraint.reject.linearNeedsLineOrPoint',
  'sketch.constraint.reject.linearPairNeedsPoint', 'sketch.constraint.reject.parallelNeedsLine',
  'sketch.constraint.reject.equalNeedsLineOrCircle', 'sketch.constraint.reject.equalNoMixing',
  'sketch.constraint.reject.slotMismatch',
  'sketch.dimension.prompts.first', 'sketch.dimension.prompts.next',
  'sketch.dimension.reject.slotMismatch',
  // M6-c T4：偏移工具（Sketch.Offset）——两相提示 + 三拒收文案（ribbon
  // sketchTools.offset.label 由 SketchDialog.test 数据驱动守卫，不在此列）。
  'sketch.offset.prompts.pickChain', 'sketch.offset.prompts.confirmSide',
  'sketch.offset.toasts.unsupportedKind', 'sketch.offset.toasts.degenerateRadius',
  'sketch.offset.toasts.zeroDistance',
  'sketch.toasts.notOpenOrEmpty', 'sketch.toasts.noSolvedCoords',
  'sketch.toasts.alreadyPicked', 'sketch.toasts.updateFailed',
  'sketch.vocabulary.entityKinds.point', 'sketch.vocabulary.entityKinds.line',
  'sketch.vocabulary.entityKinds.circle', 'sketch.vocabulary.entityKinds.arc',
  'sketch.vocabulary.constraintKinds.coincident', 'sketch.vocabulary.constraintKinds.horizontal',
  'sketch.vocabulary.constraintKinds.vertical', 'sketch.vocabulary.constraintKinds.parallel',
  'sketch.vocabulary.constraintKinds.perpendicular', 'sketch.vocabulary.constraintKinds.equal',
  'sketch.vocabulary.constraintKinds.distance', 'sketch.vocabulary.constraintKinds.radius',
  'sketch.vocabulary.dimensionKinds.distance', 'sketch.vocabulary.dimensionKinds.radius', 'sketch.vocabulary.dimensionKinds.diameter',
  'sketch.panel.title', 'sketch.panel.exit', 'sketch.panel.finish',
  'sketch.panel.sketchId', 'sketch.panel.loading',
  'sketch.panel.tabs.elements', 'sketch.panel.tabs.constraints', 'sketch.panel.tabs.dimensions',
  'sketch.panel.solve.dofZero', 'sketch.panel.solve.underconstrained',
  'sketch.panel.solve.conflicting', 'sketch.panel.solve.failed', 'sketch.panel.solve.redundant',
  'sketch.panel.constraintList', 'sketch.panel.existingDimensions',
  'sketch.panel.confirmDimensionTitle', 'sketch.panel.dimensionPlaceholder',
  'sketch.panel.editDimensionTitle', 'sketch.panel.confirm', 'sketch.panel.cancel',
  'sketch.panel.delete',
  'sketch.panel.empty.notOpen', 'sketch.panel.empty.notOpenHint',
  'sketch.panel.empty.noEntities', 'sketch.panel.empty.noEntitiesHint',
  'sketch.panel.empty.noConstraints', 'sketch.panel.empty.noDimensions',
  'sketch.panel.errors.invalidDimension', 'sketch.panel.errors.updateFailed',
  // M4 Task 5：特征系统中枢 hook（useFeatureSystem）applyOp 错误面键——
  // hook 回调内 i18next 直取（非组件 t()），漏键即渲染裸键名。
  'featureSystem.notConnected', 'featureSystem.leaseHeldBy', 'featureSystem.leaseAcquireFailed',
  // M5 Task 1：特征 RPC 超时兜底错误键（useFeatureSystem withOpTimeout）。
  'featureSystem.opTimeout',
  // B-model P2.4：scope 解析/半图恢复/A 只读横幅 + 真页签 chrome 键。
  'tabs.newPartStudio', 'tabs.menu', 'tabs.rename', 'tabs.delete', 'tabs.damaged',
  'tabs.renameTitle', 'tabs.renameNameLabel', 'tabs.renameSubmit', 'tabs.renameFailed',
  'tabs.deleteTitle', 'tabs.deleteConfirm', 'tabs.deleteSubmit', 'tabs.deleteFailed',
  'tabs.createFailed', 'tabs.cancel',
  'scope.notReady', 'scope.loading', 'scope.loadFailed', 'scope.retry',
  'scope.createFailed', 'scope.retryCreate', 'scope.damagedTitle', 'scope.damagedHint',
  'scope.recoveryTitle', 'scope.recoveryHint', 'scope.noStudios',
  // P2.5 fix round 2（R2）：过滤失败非阻断提示条（连接/文档状态不再误报）。
  'scope.modelFilterFailed',
  'aMode.banner',
  'connection.readonlyOpened', 'connection.reload',
  // G-H3：Named Version 会话内只读打开（版本动作/版本身份/只读状态/409 重试）。
  'version.open', 'version.viewing', 'version.opening', 'version.identity',
  'version.checkpointReady', 'version.readonlyBadge', 'version.connectionStatus',
  'version.openFailed', 'version.checkpointNotReady', 'version.unsavedChangesBlocked',
  'version.saveInProgress', 'version.retry', 'version.returnToLatest',
  // M3 Task 7：页签管理器（os-33）+ 汉堡文档菜单（os-24）chrome 键——
  // capabilities.*（20 条）由 capabilities.test.ts 数据驱动守卫。
  // P2.4 起页签管理器数据面=Part Studio 注册表（iModel 列表/筛选/预览键退役）。
  'tabManager.title', 'tabManager.listLabel', 'tabManager.shortcut',
  'tabManager.searchPlaceholder', 'tabManager.clear',
  'tabManager.viewList', 'tabManager.viewGrid', 'tabManager.openAs',
  'tabManager.empty', 'tabManager.noStudios', 'tabManager.loading', 'tabManager.loadFailed', 'tabManager.retry',
  'tabManager.close', 'tabManager.damaged',
  'tabManager.kindLabels.partStudio',
  'documentMenu.open',
  'documentMenu.rename', 'documentMenu.move', 'documentMenu.details',
  'documentMenu.restoreWorkspace', 'documentMenu.copyWorkspace',
  'documentMenu.updateWorkspace', 'documentMenu.units',
  'documentMenu.workspaceProperties', 'documentMenu.viewOnly', 'documentMenu.editMode',
  'documentMenu.print', 'documentMenu.closeDocument',
  'documentMenu.unitsDialog.title', 'documentMenu.unitsDialog.unitsLabel',
  'documentMenu.unitsDialog.hint', 'documentMenu.unitsDialog.close',
  'documentMenu.unitsDialog.options.mm', 'documentMenu.unitsDialog.options.in',
  'documentMenu.unitsDialog.options.cm', 'documentMenu.unitsDialog.options.m',
] as const;

describe('i18n 骨架', () => {
  it('默认 zh-CN，键命中', async () => {
    const i18n = await initI18n();
    expect(i18n.language).toBe('zh-CN');
    expect(i18n.t('common.app.name')).toBe('玄镜CAD');
  });
  it('切换 en 并持久化', async () => {
    const i18n = await initI18n();
    await changeAppLanguage('en');
    expect(i18n.t('common.app.name')).toBe('Xuanjing CAD');
    expect(localStorage.getItem('luban-next-lang')).toBe('en');
  });
  it('common.app 品牌名与公司版权（zh/en）', async () => {
    const zh = (await import('../locales/zh-CN/common.json')).default;
    const en = (await import('../locales/en/common.json')).default;
    expect(zh.app.name).toBe('玄镜CAD');
    expect(en.app.name).toBe('Xuanjing CAD');
    expect(zh.app.copyright).toBe('版权所有 © 云基智慧工程股份有限公司');
    // 英文 locale 不自造英文法人名，沿用中文法定名称。
    expect(en.app.copyright).toBe('Copyright © 云基智慧工程股份有限公司');
  });
  it('en 词库与 zh-CN 键集一致（展平深比较）', async () => {
    const zh = (await import('../locales/zh-CN/common.json')).default;
    const en = (await import('../locales/en/common.json')).default;
    expect(flatten(en).sort()).toEqual(flatten(zh).sort());
  });
  // M1 Task 3 起：auth 最小词库（完整词表 Task 7 补全），键集一致性同口径约束。
  it('auth 词库 en 与 zh-CN 键集一致（展平深比较）', async () => {
    const zh = (await import('../locales/zh-CN/auth.json')).default;
    const en = (await import('../locales/en/auth.json')).default;
    expect(flatten(en).sort()).toEqual(flatten(zh).sort());
  });
  // M1 Task 7：auth 命名空间奇偶 + 三页面块键存在性（路由 t('auth.*') 全量对账）。
  it('auth 命名空间：zh/en 键奇偶且关键键存在', async () => {
    const zh = (await import('../locales/zh-CN/auth.json')).default;
    const en = (await import('../locales/en/auth.json')).default;
    const zhKeys = flatten(zh).sort();
    expect(flatten(en).sort()).toEqual(zhKeys);
    const required = [
      ...REQUIRED_AUTH_KEYS.form,
      ...REQUIRED_AUTH_KEYS.signIn,
      ...REQUIRED_AUTH_KEYS.signUp,
      ...REQUIRED_AUTH_KEYS.forgot,
    ];
    for (const key of required) {
      // auth.json 根即 auth 块（i18n/index.ts 挂 translation.auth 下），
      // 展平键不带 auth. 前缀；路由侧 t('auth.<key>') 对应词库键 <key>。
      expect(zhKeys, `auth.${key} 应在 zh-CN auth.json 中存在`).toContain(key);
    }
    // tooManyRequests 的 {{seconds}} 插值在双语下均可渲染（429 语义验收依赖）。
    const i18n = await initI18n();
    await changeAppLanguage('zh-CN');
    expect(i18n.t('auth.signIn.tooManyRequests', { seconds: 30 })).toContain('30');
    await changeAppLanguage('en');
    expect(i18n.t('auth.signUp.tooManyRequests', { seconds: 30 })).toContain('30');
    await changeAppLanguage('zh-CN');
  });
  // M1 Task 7：AuthSession/ApiClientError 以 i18nKey 引用的 common.errors 键
  // 在双语词库中均存在（T4/T5 评审挂账项）。
  it('common.errors：i18nKey 引用键存在（zh/en）', async () => {
    const zh = (await import('../locales/zh-CN/common.json')).default;
    const en = (await import('../locales/en/common.json')).default;
    const zhKeys = flatten(zh).sort();
    const enKeys = flatten(en).sort();
    for (const key of REQUIRED_ERROR_KEYS) {
      // common.json 根即 common 块，展平键不带 common. 前缀。
      expect(zhKeys, `common.${key} 应在 zh-CN common.json 中存在`).toContain(key);
      expect(enKeys, `common.${key} 应在 en common.json 中存在`).toContain(key);
    }
  });
  // M2 Task 5：documents 词库（中心页）键集一致性 + 页面取用键存在性。
  it('documents 词库：zh/en 键奇偶且页面取用键存在', async () => {
    const zh = (await import('../locales/zh-CN/documents.json')).default;
    const en = (await import('../locales/en/documents.json')).default;
    const zhKeys = flatten(zh).sort();
    expect(flatten(en).sort()).toEqual(zhKeys);
    for (const key of REQUIRED_DOCUMENT_KEYS) {
      // documents.json 根即 documents 块（挂 translation.documents 下），
      // 展平键不带 documents. 前缀；组件侧 t('documents.<key>') 对应词库键 <key>。
      expect(zhKeys, `documents.${key} 应在 zh-CN documents.json 中存在`).toContain(key);
    }
    // section.count 的 {{count}} 插值在双语下均可渲染（分区计数验收依赖）。
    const i18n = await initI18n();
    await changeAppLanguage('zh-CN');
    expect(i18n.t('documents.section.count', { count: 2 })).toContain('2');
  });
  // M2 Task 6：documents.detail 词库（详情页）键集一致性 + 页面取用键存在性。
  it('documents.detail 词库：zh/en 键奇偶且详情页取用键存在', async () => {
    const zh = (await import('../locales/zh-CN/documents.json')).default;
    const en = (await import('../locales/en/documents.json')).default;
    const zhKeys = flatten(zh).sort();
    expect(flatten(en).sort()).toEqual(zhKeys);
    for (const key of REQUIRED_DOCUMENT_DETAIL_KEYS) {
      // documents.json 根即 documents 块（挂 translation.documents 下），
      // 展平键不带 documents. 前缀；组件侧 t('documents.<key>') 对应词库键 <key>。
      expect(zhKeys, `documents.${key} 应在 zh-CN documents.json 中存在`).toContain(key);
    }
    // imodelCount 的 {{count}} 插值在双语下均可渲染（hero 计数验收依赖）。
    const i18n = await initI18n();
    await changeAppLanguage('zh-CN');
    expect(i18n.t('documents.detail.imodelCount', { count: 2 })).toContain('2');
  });
  // M3 Task 3：part-studio 词库（编辑器壳）键集一致性 + 页面取用键存在性。
  it('part-studio 词库：zh/en 键奇偶且编辑器壳取用键存在', async () => {
    const zh = (await import('../locales/zh-CN/part-studio.json')).default;
    const en = (await import('../locales/en/part-studio.json')).default;
    const zhKeys = flatten(zh).sort();
    expect(flatten(en).sort()).toEqual(zhKeys);
    for (const key of REQUIRED_PART_STUDIO_KEYS) {
      // part-studio.json 根即 partStudio 块（挂 translation.partStudio 下），
      // 展平键不带 partStudio. 前缀；组件侧 t('partStudio.<key>') 对应词库键 <key>。
      expect(zhKeys, `partStudio.${key} 应在 zh-CN part-studio.json 中存在`).toContain(key);
    }
  });
  // ADR-0020 S5（表达式错误本地化）：en 词库不得含 CJK 字符（中文直出回归门禁）。
  it('en 词库无 CJK 字符（全命名空间，版权法定名除外）', async () => {
    const CJK = /[　-〿㐀-鿿豈-﫿＀-￯𠀀-𯨟]/u;
    // 品牌改造例外：common.app.copyright 按 owner 要求沿用中文法定公司名，
    // 不自造英文法人名；其余 common 文案仍受 CJK 直出门禁约束。
    const enCommon = (await import('../locales/en/common.json')).default;
    const { copyright: _copyright, ...enCommonAppRest } = enCommon.app;
    const enDocuments = (await import('../locales/en/documents.json')).default;
    const { copyright: _docCopyright, ...enDocumentsFooterRest } = enDocuments.footer;
    const locales = {
      'common.app(misc)': enCommonAppRest,
      'common.errors': enCommon.errors,
      auth: (await import('../locales/en/auth.json')).default,
      'documents(misc)': { ...enDocuments, footer: enDocumentsFooterRest },
      settings: (await import('../locales/en/settings.json')).default,
      'part-studio': (await import('../locales/en/part-studio.json')).default,
    };
    for (const [name, locale] of Object.entries(locales))
      expect(JSON.stringify(locale), `en ${name} 不得包含 CJK`).not.toMatch(CJK);
    expect(enCommon.app.copyright).toBe('Copyright © 云基智慧工程股份有限公司');
  });
  // M2 Task 7：settings 词库（设置页）键集一致性 + 页面取用键存在性。
  it('settings 词库：zh/en 键奇偶且设置页取用键存在', async () => {
    const zh = (await import('../locales/zh-CN/settings.json')).default;
    const en = (await import('../locales/en/settings.json')).default;
    const zhKeys = flatten(zh).sort();
    expect(flatten(en).sort()).toEqual(zhKeys);
    for (const key of REQUIRED_SETTINGS_KEYS) {
      // settings.json 根即 settings 块（挂 translation.settings 下），
      // 展平键不带 settings. 前缀；组件侧 t('settings.<key>') 对应词库键 <key>。
      expect(zhKeys, `settings.${key} 应在 zh-CN settings.json 中存在`).toContain(key);
    }
    // 复位默认语言（本用例的 changeAppLanguage 调用为后续测试保持 zh-CN 基线）。
    const i18n = await initI18n();
    await changeAppLanguage('zh-CN');
    expect(i18n.t('settings.nav.sections.account')).toBe('帐户');
  });
});
