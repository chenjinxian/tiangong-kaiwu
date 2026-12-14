/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unified modeling-contract export (B-06a).
 *
 * Canonical boundary choices:
 * - `PersistedRefScope` / `PersistentRef` / `PersistentRefKind` are the
 *   identity contract (`identity.ts`). `unpinned-identity.ts` carries the
 *   historical ID-only v1 read surface and `legacy-identity.ts` the read-only
 *   storage decode. Query-owned shapes keep their own `Query*` names
 *   (`QueryRefScope`, `QueryPersistentRef`, `QueryPersistentRefKind`).
 * - The identity-domain sketch-vertex role is `SketchVertexRefRole`; the
 *   sketch-IR `SketchVertexRole` is a separate vocabulary and is re-exported
 *   explicitly below (RT-16).
 * - `Dimension` / `Unit` / `Quantity` are the params contract. The
 *   parser-local expression-v2 `dimensionEquals` is exported as
 *   `expressionV2DimensionEquals`.
 * - `ParamValue` is the params parameter-value union; the feature container
 *   value is exported as `FeatureParamValue`.
 * - Ref/unit conversions and persisted-expression evaluation live in
 *   `adapters.ts`; no RPC/backend wiring is implied by this module.
 *
 * Re-exports are explicit (no wildcard) so duplicate names cannot silently
 * shadow one another and every boundary symbol is visible to consumers.
 */

// =============================================================================
// identity — canonical persistent identity
// =============================================================================

export type {
  StableId,
  DocumentToken,
  BodyId,
  PartId,
  FaceId,
  EdgeId,
  VertexId,
  PlaneId,
  CurveId,
  SurfaceId,
  RegionId,
  SketchId,
  SketchEntityId,
  SketchVertexId,
  FeatureInstanceId,
  MateConnectorId,
  DocumentRef,
  WorkspaceKind,
  WorkspaceRef,
  PinnedVersionRef,
  VersionRef,
  ConfigContext,
  SketchVertexRefRole,
  PersistedWorkspaceRef,
  PersistedRefScope,
  InheritRefScope,
  BodyIdRef,
  FaceRef,
  EdgeRef,
  VertexRef,
  PlaneRef,
  CurveRef,
  SurfaceRef,
  RegionRef,
  PartRef,
  FeatureRef,
  SketchRef,
  SketchEntityRef,
  SketchVertexRef,
  MateConnectorRef,
  PersistentRef,
  PersistentRefKind,
  PersistentRefErrorCode,
  TopologyKind,
  TopologyBindingState,
  TopologyBindingCandidate,
  TopologyBinding,
  TopologyBindingQuery,
  TopologyBindingResolution,
  CardinalitySpec,
  CardinalityEvaluation,
} from "./identity.js";
export {
  FORBIDDEN_LEGACY_IDENTITY_FIELDS,
  PERSISTENT_REF_KINDS,
  RESERVED_IDENTITY_NAMES,
  WORKSPACE_KINDS,
  SINGULAR_CARDINALITY,
  CANONICAL_STABLE_ID_PREFIX,
  CANONICAL_STABLE_ID_PATTERN,
  PersistentRefError,
  isOpaquePersistentId,
  isReservedIdentityName,
  isCanonicalStableId,
  isPersistedRefScope,
  isPersistentRef,
  isTopologyBinding,
  evaluateCardinality,
  parseStableId,
  parseDocumentToken,
  parseWorkspaceId,
  parseBodyId,
  parsePartId,
  parseFeatureInstanceId,
  parseFaceId,
  parseEdgeId,
  parseVertexId,
  parsePlaneId,
  parseCurveId,
  parseSurfaceId,
  parseRegionId,
  parseSketchId,
  parseSketchEntityId,
  parseSketchVertexId,
  parseMateConnectorId,
  parsePersistedRefScope,
  materializeInheritScope,
  assertRefScopeCompatible,
  parsePersistentRef,
  parseRegionRef,
  serializePersistentRef,
  deserializePersistentRef,
  parseTopologyBindingCandidate,
  parseTopologyBinding,
  resolveTopologyBinding,
} from "./identity.js";

// =============================================================================
// unpinned-identity — historical ID-only v1 read surface (no silent upgrade)
// =============================================================================

export type {
  UnpinnedRefScope,
  UnpinnedRefScopeErrorReason,
  UnpinnedBodyIdRef,
  UnpinnedFaceRef,
  UnpinnedEdgeRef,
  UnpinnedVertexRef,
  UnpinnedPlaneRef,
  UnpinnedCurveRef,
  UnpinnedSurfaceRef,
  UnpinnedRegionRef,
  UnpinnedPartRef,
  UnpinnedFeatureRef,
  UnpinnedSketchIdRef,
  UnpinnedSketchEntityRef,
  UnpinnedSketchVertexRef,
  UnpinnedMateConnectorRef,
  UnpinnedPersistentRef,
  UnpinnedPersistentRefKind,
  NamingErrorCode,
  ResolutionDiagnostic,
  ResolvedTarget,
  ResolvedResolution,
  StaleResolution,
  AmbiguousResolution,
  UnsupportedRefReason,
  UnsupportedResolution,
  RefResolution,
  IdentityRecordState,
  StableIdLifecycleRecord,
  StableIdAllocationCheck,
} from "./unpinned-identity.js";
export {
  UNPINNED_PERSISTENT_REF_KINDS,
  UnpinnedRefScopeContractError,
  isUnpinnedRefScope,
  parseStrictUnpinnedRefScope,
  isStrictUnpinnedRefScope,
  isUnpinnedPersistentRef,
  assertUnpinnedPersistentRef,
  makeResolvedResolution,
  makeStaleResolution,
  makeAmbiguousResolution,
  makeUnsupportedResolution,
  isResolvedResolution,
  checkStableIdAllocation,
} from "./unpinned-identity.js";

// =============================================================================
// legacy-identity — read-only legacy storage decode (X-41; never writes)
// =============================================================================

export type {
  LegacyBodyRef,
  LegacyRegionRef,
  LegacySketchEntityRef,
  LegacyTopologyRef,
  LegacyLubanTopologyIdRef,
  LegacyFilletEdgeRef,
  LegacyFeatureStableIdRef,
  LegacyFeatureFederationGuidRef,
  LegacyFeatureTreeIdRef,
  LegacyRef,
  LegacyRefKind,
  LegacyPersistentRef,
  VerifiedLegacyProvenanceSource,
  LegacyProvenanceSource,
  LegacyMappingEvidence,
  LegacyRefProvenance,
  LegacyUnresolvedReason,
  LegacyClassification,
} from "./legacy-identity.js";
export { classifyLegacyRef } from "./legacy-identity.js";

// =============================================================================
// sketch-ir — explicit sketch-IR role export (RT-16)
// =============================================================================
//
// `SketchVertexRole` is the sketch-IR vocabulary and is distinct from the
// identity-domain `SketchVertexRefRole` above. The explicit re-export names
// the same symbol as the `export * from "./sketch-ir.js"` below, so it wins
// over the wildcard without a duplicate-export error.

export type { SketchVertexRole } from "./sketch-ir.js";

// =============================================================================
// params — canonical dimension/unit/quantity/expression contract
// =============================================================================

export type {
  ParamErrorCode,
  ParamErrorDetail,
  ParamError,
  ParamSuccess,
  ParamFailure,
  ParamResult,
  Dimension,
  Unit,
  UnitInfo,
  Quantity,
  ToleranceType,
  ToleranceFitStandard,
  ToleranceFitType,
  TolerancePrecision,
  SimpleTolerance,
  SymmetricalTolerance,
  DeviationTolerance,
  FitTolerance,
  Tolerance,
  ToleranceDimensionKind,
  ConvergenceToleranceKind,
  ConvergenceToleranceUnit,
  ConvergenceTolerance,
  ToleranceKeyComponents,
  ToleranceKeyInput,
  PersistedExpression,
  EvalValidity,
  EvalWarning,
  EvalSuccess,
  EvalFailure,
  EvalResult,
  EvalSuccessOptions,
  EvalFailureOptions,
  LegacyReadOnlyProjection,
  AnyReadonlyValue,
  VariableRowTombstoneState,
  OpaquePersistentRef,
  OpaqueQuerySpec,
  QuerySpecRefLike,
  ParamValue,
  LegacyVariableType,
  ParamVariableType,
  ParamVariableRow,
  PersistedParamVariableRow,
  AuthoredVariableRow,
  LegacyReadOnlyVariableRowProjection,
  QueryVariableRow,
  InputKind,
  ValueKind,
  FieldCondition,
  FieldToleranceSpec,
  FieldSpec,
  FieldValidationResult,
  FieldValidationOptions,
} from "./params.js";
export {
  DIMENSIONLESS,
  LENGTH_DIMENSION,
  ANGLE_DIMENSION,
  normalizeDimension,
  validateDimension,
  dimensionEquals,
  combineDimensions,
  dimensionLabel,
  dimensionIsSupported,
  UNIT_SYMBOLS,
  UNIT_REGISTRY,
  getUnitInfo,
  normalizeUnitSymbol,
  createQuantity,
  validateQuantity,
  isQuantity,
  convertQuantity,
  checkResultDimension,
  addQuantities,
  subtractQuantities,
  multiplyQuantities,
  divideQuantities,
  moduloQuantities,
  powerQuantity,
  stableDigest,
  TOLERANCE_TYPES,
  TOLERANCE_FIT_STANDARDS,
  TOLERANCE_FIT_TYPES,
  validateTolerance,
  TOLERANCE_DIMENSION_APPLICABILITY,
  validateToleranceApplicability,
  CONVERGENCE_TOLERANCE_UNITS,
  validateConvergenceTolerance,
  buildToleranceKeyComponents,
  MAX_EXPRESSION_LENGTH as PARAM_MAX_EXPRESSION_LENGTH,
  validatePersistedExpression,
  makeEvalSuccess,
  makeEvalFailure,
  validateEvalResult,
  createAnyReadonlyValue,
  isAnyReadonlyValue,
  anyNotNumericError,
  VARIABLE_ROW_TOMBSTONE_STATES,
  validateVariableRowTombstoneState,
  numericValueOrNull,
  validateOpaquePersistentRef,
  validateOpaqueQuerySpec,
  validateParamValue,
  VARIABLE_NAME_PATTERN,
  validateVariableName,
  normalizeVariableType,
  validateNumericVariableType,
  isNumericVariableType,
  variableTypeDimension,
  toPersistedVariableType,
  toPersistedVariableRow,
  parsePersistedVariableRow,
  validateVariableRow,
  validateVariableRowForWrite,
  projectLegacyAnyRowForRead,
  validateQueryVariableRow,
  INPUT_KINDS,
  VALUE_KINDS,
  validateFieldSpecs,
} from "./params.js";

// =============================================================================
// expression-v2 — versioned unit-aware expression parser/evaluator
// =============================================================================

export type {
  ParserVersion,
  V2LengthUnit,
  V2AngleUnit,
  V2Unit,
  V2Dimension,
  V2Quantity,
  V2UnitInfo,
  V2ExpressionInput,
  V2Expression,
  V2ErrorCode,
  V2EvalErrorDetail,
  V2EvalError,
  V2EvalWarning,
  V2EvalSuccess,
  V2EvalFailure,
  V2EvalResult,
  V2CreateExpressionOptions,
  V2FunctionName,
  V2BinaryOperator,
  V2AstNode,
  V2ParseResult,
  V2VariableDefinition,
  V2VariableBinding,
  V2EvaluateOptions,
} from "./expression-v2.js";
export {
  V2_PARSER_VERSION,
  V1_PARSER_VERSION,
  V2_MAX_EXPRESSION_LENGTH,
  V2_MAX_PARSE_DEPTH,
  V2_UNIT_SYMBOLS,
  getV2UnitInfo,
  normalizeV2Dimension,
  dimensionEquals as expressionV2DimensionEquals,
  isSupportedDimension,
  dimensionLabelOf,
  sourceHashOf,
  canonicalJsonOf,
  expressionDigestOf,
  createExpressionV2,
  parseExpressionV2,
  evaluateExpressionV2,
  makeV2Quantity,
} from "./expression-v2.js";

// =============================================================================
// query — compiled query/selection contract (query-owned Query* ref names)
// =============================================================================

export type {
  PersistentId,
  DocumentId,
  WorkspaceId,
  VersionId,
  ConfigContextId,
  FeatureId,
  GeometryOpId,
  QueryNodeId,
  OutputRevisionId,
  QueryRefScope,
  SnapshotToken,
  BodyPersistentRef,
  TopologyPersistentRef,
  GeometryEntityPersistentRef,
  RegionPersistentRef,
  PartPersistentRef,
  FeaturePersistentRef,
  SketchPersistentRef,
  SketchEntityPersistentRef,
  SketchVertexPersistentRef,
  QueryPersistentRef,
  QueryPersistentRefKind,
  QueryEntityKind,
  QueryBodyKind,
  QueryGeometryKind,
  Continuity,
  AdjacencyRelation,
  EntityPredicate,
  PropagationOperator,
  PropagationRule,
  QueryNodeMeta,
  QueryNodeIdAllocator,
  EntityQuerySpec,
  CreatedByQuerySpec,
  ModifiedByQuerySpec,
  SplitByQuerySpec,
  OwnerBodyQuerySpec,
  AdjacentQuerySpec,
  TangentQuerySpec,
  ConvexityQuerySpec,
  PatternQuerySpec,
  PropagateQuerySpec,
  UpstreamFeatureQuerySpec,
  VariableQuerySpec,
  TrackThroughMergeQuerySpec,
  UnionQuerySpec,
  IntersectQuerySpec,
  SubtractQuerySpec,
  LiteralQuerySpec,
  QuerySpec,
  QuerySpecKind,
  QuerySpecOfKind,
  QueryContractErrorCode,
  QueryDiagnosticSeverity,
  QueryDiagnostic,
  QueryNodeDescription,
  ResolvedAnchorBinding,
  QueryResolutionFailureStatus,
  AnchorBindingValidation,
  SelectionMode,
  SelectionEntityKind,
  SelectionFilterKind,
  SelectionFilter,
  SelectionSpec,
  CompiledQuery,
  SelectionInput,
  QueryResolutionContextDomain,
  QueryResolutionContext,
  QueryResolution,
  QueryCardinality,
  QueryEvaluation,
  OrderedSelectionGroups,
  BoundarySelectionGroups,
  PatternSeedSelection,
  SelectionContractResult,
  OrderedSelectionValidationOptions,
} from "./query.js";
export {
  QueryContractError,
  diagnostic,
  parseQueryRefScope,
  parseQueryPersistentRef,
  parseEntityPredicate,
  parsePropagationRule,
  parseQuerySpec,
  canonicalizeQueryValue,
  stableStringify,
  assertUniqueQueryNodeIds,
  queryHashFor,
  describeQuerySpec,
  parseQueryDiagnostic,
  parseResolvedAnchorBinding,
  computeQueryResolutionDigest,
  validateResolvedAnchorBindings,
  SELECTION_FILTER_DIMENSIONS,
  parseSelectionFilter,
  parseSelectionSpec,
  parseSnapshotToken,
  parseCompiledQuery,
  parseSelectionInput,
  validateOrderedSelectionGroups,
  validateBoundarySelectionGroups,
  parsePatternSeedSelection,
  validatePatternSeedSelection,
  reorderOrderedSelection,
  cardinalityFor,
  isConsumableQueryResolution,
} from "./query.js";
export { sha256Hex } from "./sha256.js";

// =============================================================================
// query-v2 — Q-1/Q-2 hardened QuerySpecV2, selection v2 and anchor bindings
// =============================================================================

export type {
  QueryV2ContractErrorCode,
  QueryNodeIdV2,
  QueryNodeIdAllocatorV2,
  QueryAnchorKindV2,
  QueryNodeMetaV2,
  EntityQuerySpecV2,
  CreatedByQuerySpecV2,
  ModifiedByQuerySpecV2,
  SplitByQuerySpecV2,
  OwnerBodyQuerySpecV2,
  AdjacentQuerySpecV2,
  TangentQuerySpecV2,
  ConvexityQuerySpecV2,
  PatternQuerySpecV2,
  PropagateQuerySpecV2,
  UpstreamFeatureQuerySpecV2,
  VariableQuerySpecV2,
  TrackThroughMergeQuerySpecV2,
  UnionQuerySpecV2,
  IntersectQuerySpecV2,
  SubtractQuerySpecV2,
  LiteralQuerySpecV2,
  QuerySpecV2Node,
  QuerySpecV2,
  PropagationRuleV2,
  QueryNodeDescriptionV2,
  ResolvedAnchorBindingV2,
  ResolvedOutputAnchorBindingV2,
  QueryResolutionFailureStatusV2,
  AnchorBindingValidationV2,
  AnchorBindingsV2Input,
  AnchorMatchResolutionV2,
  TopologyAnchorMatchResolutionV2,
  OutputAnchorMatchResolutionV2,
  SelectionFilterEntityV2,
  SelectionFilterBodyKindV2,
  SelectionFilterGeometryV2,
  SelectionFilterRegionV2,
  SelectionFilterFeatureV2,
  SelectionFilterV2,
  SelectionEntityKindV2,
  SelectionSpecV2,
  CompiledQueryV2,
  SelectionInputV2,
  QueryResolutionBaseV2,
  QueryResolutionV2,
  QueryVariableRowV2,
  QueryDomainV2,
  QueryDomainSupportV2,
  QuerySpecWriteGateV2Input,
  QuerySpecWritePlanV2,
  QuerySpecReadGateV2Input,
  QuerySpecReadDecisionV2,
} from "./query-v2.js";
export {
  QUERY_SPEC_VERSION_V2,
  QUERY_NODE_VERSION_V2,
  QueryV2ContractError,
  QUERY_NODE_ID_V2_PREFIX,
  QUERY_NODE_ID_V2_PATTERN,
  isQueryNodeIdV2,
  parseQueryNodeIdV2,
  createQueryNodeIdAllocatorV2,
  parsePropagationRuleV2,
  parseQuerySpecNodeV2,
  parseQuerySpecV2,
  serializeQuerySpecV2,
  deserializeQuerySpecV2,
  querySubtreeHashV2,
  queryHashForV2,
  describeQuerySpecV2,
  assertQuerySpecScopeV2,
  reassignQuerySpecNodeIds,
  reorderQuerySpecOperandsV2,
  parseResolvedAnchorBindingV2,
  parseResolvedOutputAnchorBindingV2,
  computeQueryResolutionDigestV2,
  validateResolvedAnchorBindingsV2,
  matchNamedAnchorRefV2,
  matchTopologyAnchorRefV2,
  matchOutputAnchorRefV2,
  parseSelectionFilterV2,
  parseSelectionSpecV2,
  parseCompiledQueryV2,
  parseSelectionInputV2,
  parseQueryResolutionV2,
  parseQueryVariableRowV2,
  classifyQueryDomainV2,
  queryDomainSupportV2,
  planQuerySpecWriteV2,
  checkCanReadQuerySpecV2,
} from "./query-v2.js";

// =============================================================================
// query-resolve — Q-7 resolveQuerySpec shared contract (ADR-MAP-17; default-off)
// =============================================================================
//
// Shared DTO/pure-helper slice only. The single Q-7 RPC method is declared in
// `src/rpc/LubanFeatureRpcInterface.ts` (ADR-MAP-17 Q7-A, same 1.89.0 train);
// this module only exports these DTOs/helpers and registers no MS handler.
// Every export is read-only/zero-write.

export type {
  QueryResolveErrorCode,
  QuerySourceTokenErrorCode,
  QueryResolveLimitsV2,
  QueryResolveLimitsAppliedV2,
  QueryResolveRequestV2,
  QuerySourceTokenRequestV2,
  QuerySourceTokenV2,
  QuerySourceTokenResponseV2,
  QueryResolveOutcomeV2,
  QueryResolveBlockedV2,
  QueryResolveResponseV2,
  QueryResolveAuthorityV2,
  QueryResolveValidationV2,
  QueryResolveAssemblyInputV2,
  QueryResolveModeV2,
} from "./query-resolve.js";
export {
  QUERY_RESOLVE_REQUEST_VERSION_V2,
  QUERY_SOURCE_TOKEN_VERSION_V2,
  QueryResolveContractError,
  parseQueryResolveLimitsV2,
  parseQueryResolveLimitsAppliedV2,
  clampQueryResolveLimitsV2,
  parseQueryResolveRequestV2,
  parseQuerySourceTokenRequestV2,
  parseQuerySourceTokenV2,
  parseQuerySourceTokenResponseV2,
  parseQueryResolveOutcomeV2,
  parseQueryResolveBlockedV2,
  parseQueryResolveResponseV2,
  parseQueryResolveAuthorityV2,
  validateQuerySourceTokenBindingV2,
  validateQueryResolveRequestBindingV2,
  validateQueryResolveResponseAgainstRequestV2,
  assembleQueryResolveResponseV2,
  queryResolveModeV2,
  queryResolveRequestHashV2,
  queryResolveResponseHashV2,
} from "./query-resolve.js";

// =============================================================================
// feature — feature/op contract
// =============================================================================

export type {
  BodyKind,
  InterfaceId,
  InputId,
  PortId,
  BodySetId,
  ContractHash,
  OpType,
  ParamValue as FeatureParamValue,
  FeatureVersionPin,
  ActorKind,
  ActorRef,
  SignatureRef,
  DefinitionOrigin,
  TrustLevel,
  DefinitionProvenance,
  RecipeVersionPin,
  QueryProvenanceKind,
  QueryCapabilitySpec,
  SelectionConstraintSpec,
  FeatureInputMultiplicity,
  FeatureInputSpec,
  OutputRevisionRule,
  BodySetSpec,
  FeatureOutputPort,
  PortSpec,
  VersionedStrictSchemaRef,
  FeatureEvaluatorRef,
  FeatureMigrationRef,
  ConformanceStatus,
  ConformanceRef,
  FeatureDefinition,
  FeatureInstance,
  OpInputValueKind,
  OpInputFieldSpec,
  OpFailurePolicy,
  VersionedCapabilityRequirement,
  OpDefinition,
  OpStatus,
  OpEntityChanges,
  ProducedPort,
  OpReceipt,
  OpPartialDisposition,
  OpProvenance,
  OpResult,
  EntityProvenance,
  FeatureContractErrorCode,
} from "./feature.js";
export {
  FeatureContractError,
  parseFeatureVersionPin,
  parseActorRef,
  parseSignatureRef,
  parseDefinitionProvenance,
  parseRecipeVersionPin,
  parseConformanceRef,
  parseQueryCapabilitySpec,
  parseSelectionConstraintSpec,
  parseFeatureInputMultiplicity,
  parseFeatureInputSpec,
  parseBodySetSpec,
  parseFeatureOutputPort,
  parseFeatureMigrationRef,
  parseFeatureDefinition,
  parseFeatureInstance,
  parseOpInputFieldSpec,
  parseOpDefinition,
  opRegistryKey,
  parseOpRegistry,
  parseOpProvenance,
  parseOpResult,
  parseEntityProvenance,
} from "./feature.js";

// =============================================================================
// adapters — the only cross-contract conversion surface
// =============================================================================

export type {
  LossyRefCode,
  QuantityMappingCode,
  EvaluatePersistedExpressionV2Options,
} from "./adapters.js";
export {
  DEFAULT_QUERY_CONFIG_CONTEXT_ID,
  LossyRefError,
  QuantityMappingError,
  documentRefFromQueryDocumentId,
  queryDocumentIdFromDocumentRef,
  workspaceRefFromQueryWorkspaceId,
  queryWorkspaceIdFromWorkspaceRef,
  pinnedVersionRefFromVersionId,
  versionIdFromPinnedVersionRef,
  configContextFromQueryConfigContextId,
  queryConfigContextIdFromConfigContext,
  unpinnedRefScopeFromQueryScope,
  queryScopeFromUnpinnedRefScope,
  queryRoleFromIdentityRole,
  identityRoleFromQueryRole,
  toUnpinnedPersistentRef,
  fromUnpinnedPersistentRef,
  toParamsQuantity,
  fromParamsQuantity,
  evaluatePersistedExpressionV2,
} from "./adapters.js";

// =============================================================================
// reference-target — explicit PersistentRef | OutputRef boundary (D-08 B)
// =============================================================================

export type {
  ReferenceTargetErrorCode,
  ReferenceTargetKind,
  PersistentRefTarget,
  OutputRefTarget,
  ReferenceTarget,
  ReferenceTargetValidationResult,
  OutputRevisionWireCodec,
  MateOutputRefConversionOptions,
  MateOutputRefProjection,
  MetadataPathOmittedField,
  MetadataFeaturePathProjection,
  GsOutputRefConversionOptions,
  GsOutputRefProjection,
  InteropOutputRefConversionOptions,
  QueryFeatureRefConversionOptions,
  QueryFeatureRefProjection,
} from "./reference-target.js";
export {
  REFERENCE_TARGET_KINDS,
  METADATA_PATH_OMITTED_FIELDS,
  DEFAULT_OUTPUT_REVISION_WIRE_CODEC,
  ReferenceTargetError,
  parseReferenceTarget,
  parseStrictPersistentRef,
  isReferenceTarget,
  validateReferenceTarget,
  assertReferenceTarget,
  referenceTargetFromPersistentRef,
  referenceTargetFromOutputRef,
  canonicalOutputRefFromMateOutputRef,
  mateOutputRefFromCanonicalOutputRef,
  featureInstancePathFromMetadataFeaturePath,
  projectFeatureInstancePathToMetadata,
  canonicalOutputRefFromGsOutputRef,
  gsOutputRefFromCanonicalOutputRef,
  canonicalOutputRefFromInteropOutputRef,
  interopOutputRefFromCanonicalOutputRef,
  canonicalOutputRefFromQueryFeatureRef,
  queryFeatureRefFromCanonicalOutputRef,
} from "./reference-target.js";

// =============================================================================
// history-storage-mapping — F-03 logical rowKind -> BIS storage discriminator
// =============================================================================

export type {
  BisFeatureRowKind,
  BisRowAnchor,
  HistoryRowStorageMapping,
} from "./history-storage-mapping.js";
export {
  BIS_FEATURE_ROW_KINDS,
  BIS_ROW_ANCHORS,
  HISTORY_ROW_STORAGE_MAPPINGS,
  BIS_HISTORY_ROW_STATUS_ALIASES,
  bisStorageOf,
  bisFeatureRowKindOf,
  variableKindOf,
  historyRowKindFromBisFeatureRowKind,
  assertDirectEditConsistency,
  assertVariableRowConsistency,
  historyRowStatusFromBis,
} from "./history-storage-mapping.js";

// =============================================================================
// history-tree-read — AF-2 WP-02 read-only history tree DTO (1.91 proposal)
// =============================================================================
//
// Additive read surface only. The Owner approved the AF-2 W1 direction on
// 2026-12-11 (docs/architecture/AF-2-W1-OWNER-DECISION-2026-12-11.md); CCB/ARB
// contract registration is still pending. No product default/flag changes and
// no backend/web wiring are implied. Internal parsers/projection helpers stay
// unexported; only the result shapes, the minimal pass-through type closure,
// the pure builder and the result-style validator are public.

export type {
  HistoryTreeReadResultV1,
  HistoryTreeReadBaseV1,
  DeferredHistoryTreeRowV1,
  HistoryTreeReadDeferredRowV1,
  HistoryTreeDisplayV1,
  HistoryTreeReadSourceV1,
  HistoryTreeReadResultEnvelopeV1,
  HistoryTreeReadBuildInputV1,
  HistoryTreeReadErrorCode,
  HistoryTreeReadIssueCode,
  HistoryTreeReadVersionCode,
} from "./history-tree-read.js";
export {
  HISTORY_TREE_READ_SCHEMA_VERSION,
  HISTORY_TREE_READ_BASE_SCHEMA_VERSION,
  buildHistoryTreeReadResultV1,
  validateHistoryTreeReadResultV1,
} from "./history-tree-read.js";
export type {
  S2HistoryRow,
  S2HistoryRowKind,
  DeferredHistoryRowKind,
  HistoryTreeRowV1,
  HistoryPortV1,
  HistoryPortCardinalityV1,
  HistoryPortRole,
  HistoryPortFeatureIdKind,
  LegacyHistoryRowV1,
  LegacyHistoryFeatureOwner,
  HistorySchemaIssueCode,
  HistorySchemaErrorCode,
} from "./history-schema.js";
export type {
  HistoryPortSchemaIssueCode,
  HistoryPortSchemaErrorCode,
} from "./history-ports.js";

// =============================================================================
// history-sketch-owner-v192 — AF-2 1.92 additive sketch owner/ports/input
// =============================================================================
//
// Public additive 1.92 slice authorized by
// `AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md` (D-EX-1..5).
// Named exports only: this is the minimal public surface (row/owner/ports/
// output ref/input ref, V2 read result, strict parsers/validators, necessary
// constants). Internal helpers stay unexported. No `export *` here. The
// 1.91 history-tree-read exports above and their semantics are unchanged;
// `getHistoryTree` widens to `HistoryTreeReadResultV1 |
// HistorySketchTreeReadResultV192` while old data still reads as
// `history-tree-read/1`. Default off; no product enablement, no backend/web
// wiring implied.

export type {
  HistorySketchOwnerIssueCode,
  HistorySketchOwnerErrorCode,
  HistorySketchRowValidationResultV192,
  HistorySketchRowsValidationResultV192,
  HistorySketchTreeRowValidationResultV192,
  HistorySketchTreeReadResultEnvelopeV192,
  SketchOutputRevision,
  SketchOutputPortKind,
  SketchOutputPortId,
  SketchOutputRefV1,
  HistoryOutputRefV192,
  HistoryRowOutputRefV192,
  SketchSourceRegionRefV1,
  HistoryRowInputRefV192,
  HistoryRowV192,
  HistoryPortV192,
  HistoryTreePortV192,
  HistorySketchTreeRowV192,
  HistorySketchTreeReadResultV192,
  HistorySketchTreeReadBuildInputV192,
} from "./history-sketch-owner-v192.js";
export {
  HISTORY_SKETCH_OWNER_SCHEMA_VERSION,
  HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
  SKETCH_OUTPUT_PORT_KINDS,
  SKETCH_OUTPUT_PORT_IDS,
  SKETCH_PORT_CARDINALITY,
  SKETCH_PORT_ROLE,
  HistorySketchOwnerContractError,
  isSketchOutputRevision,
  parseSketchOutputRevision,
  parseSketchOutputRefV1,
  isSketchOutputRefV1,
  outputRefOwnerKindV192,
  parseHistoryPortV192,
  isHistoryPortV192,
  parseHistoryRowV192,
  validateHistoryRowV192,
  validateHistoryRowsV192,
  parseHistoryRowsV192,
  parseHistorySketchTreeRowV192,
  validateHistorySketchTreeRowV192,
  parseHistorySketchTreeReadResultV192,
  validateHistorySketchTreeReadResultV192,
  buildHistorySketchTreeReadResultV192,
} from "./history-sketch-owner-v192.js";

// =============================================================================
// Runtime contracts（pure, in-memory; no RPC/BIS/backend wiring）
// =============================================================================

export * from "./version-gate.js";
export * from "./naming-service.js";
export * from "./query-engine.js";
export * from "./param-eval.js";
export * from "./feature-executor.js";
export * from "./sketch-ir.js";
export * from "./sketch-relations.js";
export * from "./sketch-dimension-expression.js";
export * as gsContract from "./gs-protocol.js";
export * as gsFeatureSpi from "./gs-feature-spi.js";
export * as mateContract from "./mate.js";
export * from "./config.js";
export * from "./interop.js";
export * from "./metadata.js";
export * as securityContract from "./security.js";
export * as commandContract from "./command.js";
export * from "./recipe.js";
export * from "./agent.js";
export * from "./assembly.js";
export * from "./direct-edit.js";
export * from "./history-contract.js";
export * from "./params-envelope.js";
export * from "./collaboration.js";
export * from "./pdm.js";

// =============================================================================
// workspace — typed workspace/tab/selection contract (T1-Y; descriptor only)
// =============================================================================

export type {
  WorkspaceContractErrorCode,
  WorkspaceDiagnostic,
  WorkspaceSuccess,
  WorkspaceFailure,
  WorkspaceResult,
  DocumentLocator,
  WorkspaceRoute,
  NormalizedWorkspaceRoute,
  TypedWorkspaceRef,
  LegacyWorkspaceRef,
  SelectionOccurrencePathStep,
  SelectionOccurrencePath,
  LubanTabModelSet,
  LubanTabCapabilities,
  LubanTabHealth,
  LubanTabSourceRef,
  LubanTab,
  ListTabsResult,
  WorkspaceResolution,
  TabDirectory,
  WorkspaceModuleCapabilities,
  WorkspaceMountDescriptor,
  WorkspaceSessionKeyPart,
  WorkspaceSessionDescriptor,
  WorkspaceStoreDescriptor,
  WorkspaceToolsetDescriptor,
  SelectionSchema,
  WorkspaceModule,
  WorkspaceModuleDescriptor,
  SelectionKind,
  SelectionDomainMode,
  BodyKey,
  TopologyRef,
  SelectionVertexRef,
  SelectionSketchRef,
  SelectionRegionRef,
  SelectionRef,
  SelectionDomain,
  SelectionDomainInput,
  SelectionDomainCheck,
  SelectionScopeOptions,
  LegacyCanvasSelection,
  ResolvedLegacySelectionIdentity,
  LegacySelectionAdapterResult,
} from "./workspace.js";
export {
  TYPED_WORKSPACE_CONTRACT_VERSION,
  TYPED_WORKSPACE_SCHEMA_VERSION,
  TYPED_WORKSPACE_KINDS,
  SELECTION_KINDS,
  SELECTION_DOMAIN_MODES,
  LEGACY_CANVAS_SELECTION_IDENTITY_FIELDS,
  SELECTION_NON_PERSISTENT_FIELDS,
  WorkspaceContractError,
  parseVersionRef,
  parseConfigContext,
  parseDocumentRef,
  parseDocumentLocator,
  documentLocatorFromDocumentRef,
  normalizeWorkspaceRoute,
  parseTypedWorkspaceRef,
  normalizeWorkspaceRef,
  isTypedWorkspaceRef,
  workspaceKindOf,
  toIdentityWorkspaceRef,
  splitWorkspaceRef,
  parseOccurrencePath,
  selectionOccurrencePathFromMateOccurrencePath,
  mateOccurrencePathFromSelectionOccurrencePath,
  parseLubanTab,
  validateLubanTabCollection,
  parseSelectionSchema,
  parseWorkspaceModule,
  parseSelectionRef,
  isSelectionRef,
  serializeSelectionRef,
  deserializeSelectionRef,
  makeSelectionDomain,
  checkSelectionRefDomain,
  selectionRefToRefScope,
  selectionRefToPersistentRef,
  persistentRefToSelectionRef,
  adaptLegacyCanvasSelection,
} from "./workspace.js";
