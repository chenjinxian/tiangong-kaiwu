/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * selection 模块 barrel（Task B-07h）：公开 `modeling-selection-adapter` 的
 * 纯函数映射 API（Task B-07c 实现）。
 *
 * ## 权威边界（不变）
 *
 * 本 barrel 只做既有导出的**加法式**转发，不改变任何映射行为。选择权威仍是
 * apps/web 的 `store.canvas.selection`，`BriefcaseConnection.selectionSet` 只是
 * 它的单向投影；适配层不读写选择状态、不注册工具/RPC。
 * `projectSelectionRefForDisplay` / `projectLiteralSelectionForDisplay` 的产物只
 * 是 `displayOnly: true` 的 UI 描述符，不得回灌 `store.canvas.selection` 或
 * `selectionSet`。
 *
 * ## 消费路径
 *
 * - 跨包消费：`import { mapSelectionRef } from '@luban-cad/viewer'`
 *   （viewer 根 barrel 显式再导出本文件，见 `src/index.ts`）。
 * - 包内相对消费：`from './selection/index.js'`。
 */

export {
  EXISTING_SUB_ENTITY_TYPE,
  MODELING_SELECTION_DIAGNOSTIC_CODES,
  checkSelectionCardinality,
  literalSelectionQuery,
  mapBoundarySelectionGroups,
  mapOrderedSelectionGroups,
  mapPatternSeedSelection,
  mapResolvedSelectionToPersistentRef,
  mapSelectionOperand,
  mapSelectionRef,
  mapSubEntitySelectionToPersistentRef,
  projectLiteralSelectionForDisplay,
  projectSelectionRefForDisplay,
  selectionKindFromSubEntityType,
  selectionSpecFromExistingSelection,
  toExistingSelectionFromSubEntity,
} from './modeling-selection-adapter.js';

export type {
  BoundarySelectionMappingResult,
  BoundarySelectionMappingSuccess,
  DisplayOnlySelectionItem,
  DisplayOnlySelectionKind,
  DisplaySelectionListProjection,
  DisplaySelectionListSuccess,
  DisplaySelectionProjection,
  DisplaySelectionSuccess,
  ExistingCanvasSelectionLike,
  ExistingSelectionKind,
  ExistingSubEntityPropsLike,
  ExistingSubEntitySelectionInput,
  LegacyLubanTopologyIdLike,
  LiteralSelectionQueryInput,
  LiteralSelectionQueryResult,
  LiteralSelectionQuerySuccess,
  ModelingSelectionRefInput,
  OrderedSelectionMappingResult,
  OrderedSelectionMappingSuccess,
  PatternSeedMappingInput,
  PatternSeedMappingResult,
  PatternSeedMappingSuccess,
  ResolvedSelectionIdentity,
  ResolvedSelectionKind,
  SelectionCardinalityFailure,
  SelectionCardinalityResult,
  SelectionCardinalitySuccess,
  SelectionMappingFailure,
  SelectionOperandInput,
  SelectionOperandResult,
  SelectionOperandSuccess,
  SelectionRefMappingResult,
  SelectionRefSuccess,
  SelectionSpecMappingOptions,
  SelectionSpecMappingResult,
  SelectionSpecSuccess,
} from './modeling-selection-adapter.js';
