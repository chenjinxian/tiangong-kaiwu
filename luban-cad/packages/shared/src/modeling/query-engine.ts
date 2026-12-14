/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Additive shared pure QueryEngine runtime (Task B-05b).
 *
 * Scope: evaluates the ADR-MAP-06 QuerySpec algebra against a synthetic,
 * caller-supplied `GeometryContext`. It is intentionally NOT product
 * integration:
 * - no iModel/BIS access, no briefcase, no kernel/ACES/GS handle;
 * - no RPC, no persistence, no caches, no network, no clock/randomness;
 * - the context is synthetic data supplied by the caller (tests or the future
 *   GS op-local evaluator adapter).
 *
 * Contract rules enforced here:
 * - strict revision pinning: every resolved ref carries the effective pinned
 *   revision in its `RefScope.versionId`; there is no head fallback, no
 *   first-match, no area/centroid/nearest/bounding-box fallback;
 * - document anchors are resolved only through `resolvedAnchorBindings`
 *   (exact-once, `nodeId` + subtree `queryHash`), never by position;
 * - ambiguous / stale / unsupported states fail closed and are never silently
 *   coerced into partial selections;
 * - ordered inputs keep authored order; consumer sorting is rejected.
 *
 * The module uses only `./query.js` types/helpers, adds no dependencies and is
 * deterministic for identical inputs.
 */
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  type AdjacencyRelation,
  type AnchorBindingValidation,
  cardinalityFor,
  type CompiledQuery,
  type Continuity,
  describeQuerySpec,
  diagnostic,
  type FeatureId,
  type GeometryOpId,
  type OutputRevisionId,
  parseCompiledQuery,
  parsePatternSeedSelection,
  parseQueryPersistentRef,
  parseQuerySpec,
  type PatternSeedSelection,
  type PropagationRule,
  type QueryBodyKind,
  type QueryCardinality,
  QueryContractError,
  type QueryDiagnostic,
  type QueryEntityKind,
  type QueryEvaluation,
  type QueryGeometryKind,
  queryHashFor,
  type QueryNodeId,
  type QueryPersistentRef,
  type QueryRefScope,
  type QueryResolution,
  type QuerySpec,
  reorderOrderedSelection as reorderSelectionOperands,
  type ResolvedAnchorBinding,
  validateBoundarySelectionGroups,
  validateOrderedSelectionGroups,
  validateResolvedAnchorBindings,
} from "./query.js";

/** Resolver/compiled-query compatibility version. Bump on semantic changes. */
export const QUERY_ENGINE_RESOLVER_VERSION = "map-query-engine-shared/1";

/** Only the backend QuerySpec authority may perform propagation. */
export type QueryEngineAuthority = "backend-query-spec" | "frontend-visible-geometry";

export type QueryDomain = "empty" | "geometry" | "feature" | "mixed";

// =============================================================================
// Synthetic GeometryContext (no kernel/BIS)
// =============================================================================

/** Adjacency/tangency neighbor metadata for one topology entity. */
export interface GeometryNeighborRecord {
  faceId?: string;
  edgeId?: string;
  /** G0 is intentionally not a `Continuity` (it never satisfies G1+). */
  continuity?: "G0" | Continuity;
  angle?: number;
}

/**
 * One synthetic geometry entity (P0-06 identity-first). `id` is a persistent
 * id, never an ECInstanceId/kernel handle/array index. `ownerBodyId` is
 * required for face/edge/vertex records so a scoped `PersistentRef` can be
 * constructed without guessing.
 */
export interface GeometryEntityRecord {
  kind: QueryEntityKind;
  id: string;
  ownerBodyId?: string;
  creatorOpId?: GeometryOpId;
  modifierOpIds?: readonly GeometryOpId[];
  splitOpId?: GeometryOpId;
  splitSide?: "front" | "back";
  splitToolId?: GeometryOpId;
  bodyKind?: QueryBodyKind;
  /** Only planar/cylindrical/conical/spherical/other are queryable predicates. */
  geometry?: QueryGeometryKind;
  construction?: boolean;
  /** Edge -> adjacent faces. */
  faceIds?: readonly string[];
  /** Face -> boundary edges. */
  edgeIds?: readonly string[];
  /** Edge/face -> vertices. */
  vertexIds?: readonly string[];
  /** Edge -> edges sharing a vertex (loop propagation). */
  connectedEdgeIds?: readonly string[];
  neighbors?: readonly GeometryNeighborRecord[];
  length?: number;
  radius?: number;
  /** Required for `propagate:parallel`; linear edge direction. */
  direction?: readonly [number, number, number];
  convexity?: "convex" | "concave" | "tangent";
  patternOpId?: GeometryOpId;
  patternSeedId?: string;
  instanceName?: string;
}

/** Identity-only key used by feature ports and merge id-maps. */
export interface GeometryTargetKey {
  kind: QueryEntityKind;
  id: string;
}

export interface GeometryOperationRecord {
  id: GeometryOpId;
  /** "feature" | "extrude" | "split" | "pattern" | "merge" | ... */
  kind: string;
  status: "valid" | "failed" | "skipped";
  outputRevision: OutputRevisionId;
  historyPosition: number;
  /** Split tool ids (op-local, explicitly named). */
  tools?: readonly GeometryOpId[];
  /** Pattern seed ids owned by this pattern op. */
  seedIds?: readonly string[];
  /** Pattern instance names; identity stays with the produced entities. */
  instanceNames?: readonly string[];
  transformCount?: number;
  /** Merge source context revision (trackThroughMerge). */
  sourceRevision?: OutputRevisionId;
  /** Merge source key (`kind:id`) -> target keys at the merge output revision. */
  mergeIdMap?: Readonly<Record<string, readonly GeometryTargetKey[]>>;
}

export interface GeometryFeaturePortRecord {
  created: readonly GeometryTargetKey[];
  modified: readonly GeometryTargetKey[];
}

export interface GeometryFeatureRecord {
  featureId: FeatureId;
  valid: boolean;
  outputRevision: OutputRevisionId;
  historyPosition: number;
  interfaceId?: string;
  ports?: Readonly<Record<string, GeometryFeaturePortRecord>>;
}

export interface GeometryQueryVariableRecord {
  id: string;
  name: string;
  historyPosition: number;
  paramsVersion?: number;
  /** Persisted design intent; evaluated by name, never statically expanded. */
  query: QuerySpec;
}

/**
 * One pinned revision worth of synthetic state. Historical snapshots are only
 * consulted when a node/merge explicitly pins their revision; head is never
 * an implicit fallback.
 */
export interface GeometryContextSnapshot {
  historyPosition: number;
  entities: readonly GeometryEntityRecord[];
  operations: readonly GeometryOperationRecord[];
  features: readonly GeometryFeatureRecord[];
  queryVariables: readonly GeometryQueryVariableRecord[];
  /** Document anchors already resolved by MS, pinned to this revision. */
  anchors: readonly QueryPersistentRef[];
}

/** Primary snapshot + optional explicitly pinned historical snapshots. */
export interface GeometryContext extends GeometryContextSnapshot {
  revision: OutputRevisionId;
  scope: QueryRefScope;
  snapshots?: Readonly<Record<OutputRevisionId, GeometryContextSnapshot>>;
}

// =============================================================================
// Evaluation options and result
// =============================================================================

export interface QueryEvaluateOptions {
  /** Must be an explicitly available snapshot revision; never defaults to head. */
  revision?: OutputRevisionId;
  /** Visibility position; defaults to the context history position. */
  historyPosition?: number;
  /** Explicit per-node revision pins (mixed-revision fail-closed testing). */
  nodeRevisions?: Readonly<Record<QueryNodeId, OutputRevisionId>>;
  /** MS-injected anchor bindings (exact-once per anchor node). */
  resolvedAnchorBindings?: readonly ResolvedAnchorBinding[];
  /** Exactly-one target semantics (anything else is ambiguous, never first). */
  single?: boolean;
  min?: number;
  max?: number | null;
  exactly?: number;
  /** Defaults to the backend QuerySpec authority. */
  authority?: QueryEngineAuthority;
  /** Optional compiled cache entry; validated, never used as a fallback. */
  compiled?: CompiledQuery;
}

export interface PatternInstanceBinding {
  /** Canonical `kind:id` seed key (diagnostic association only). */
  seed: string;
  instanceName: string;
  refs: QueryPersistentRef[];
}

/** Engine result; mirrors `QueryEvaluation` plus deterministic provenance. */
export interface QueryEngineEvaluation extends QueryEvaluation {
  revision: OutputRevisionId;
  domain?: QueryDomain;
  operationId?: GeometryOpId;
  featureId?: FeatureId;
  portId?: string;
  patternOpId?: GeometryOpId;
  seedOrder?: string[];
  instanceBindings?: PatternInstanceBinding[];
  anchorNodeId?: QueryNodeId;
}

export interface OrderedSelectionOptions
  extends Omit<QueryEvaluateOptions, "single" | "min" | "max" | "exactly" | "compiled"> {
  /** Only absent or "authored" is accepted. */
  consumerSort?: string;
  requiredRoles?: readonly string[];
}

export interface OrderedPatternSelectionOptions {
  patternOpId?: GeometryOpId;
  instanceNames?: readonly string[];
  includeSeed: boolean;
  domain?: "face" | "edge";
}

/** Ordered/boundary/pattern-seed result: authored order is the value. */
export interface OrderedQueryEvaluation extends QueryEvaluation {
  revision: OutputRevisionId;
  ordered: boolean;
  groups: Record<string, QueryPersistentRef[]>;
  domain?: QueryDomain;
  seedRefs?: QueryPersistentRef[];
  seedOrder?: string[];
  instanceBindings?: PatternInstanceBinding[];
}

// =============================================================================
// Internal types and helpers
// =============================================================================

interface QueryExtras {
  operationId?: GeometryOpId;
  featureId?: FeatureId;
  portId?: string;
  patternOpId?: GeometryOpId;
  seedOrder?: string[];
  instanceBindings?: PatternInstanceBinding[];
  anchorNodeId?: QueryNodeId;
}

interface InternalFailure {
  status: "stale" | "ambiguous" | "unsupported";
  reason: string;
  diagnostics: QueryDiagnostic[];
  candidates?: QueryPersistentRef[];
}

interface InternalResolved {
  status: "resolved";
  refs: QueryPersistentRef[];
  revision: OutputRevisionId;
  extras?: QueryExtras;
}

type InternalResult = InternalResolved | InternalFailure;

interface EngineState {
  revision: OutputRevisionId;
  historyPosition: number;
  snapshot: GeometryContextSnapshot;
  bindings: readonly ResolvedAnchorBinding[];
  nodeRevisions: Readonly<Record<QueryNodeId, OutputRevisionId>>;
  authority: QueryEngineAuthority;
  variableStack: readonly string[];
}

const GEOMETRY_ENTITY_KINDS: readonly QueryEntityKind[] = [
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
];

const GEOMETRY_REF_KIND_SET: ReadonlySet<string> = new Set<string>([
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
  "mateConnector",
  "region",
]);

/* eslint-disable @typescript-eslint/naming-convention -- G0..G3 are contract continuity names */
const CONTINUITY_RANK: Readonly<Record<string, number>> = { G0: 0, G1: 1, G2: 2, G3: 3 };
/* eslint-enable @typescript-eslint/naming-convention */

const ADJACENCY_TARGET_KIND: Readonly<Record<AdjacencyRelation, QueryEntityKind>> = {
  facesOfEdges: "face",
  edgesOfFaces: "edge",
  verticesOfEdges: "vertex",
  edgesOfVertices: "edge",
  facesOfFaces: "face",
  bodiesOfEntities: "body",
};

const ADJACENCY_SOURCE_KINDS: Readonly<Record<AdjacencyRelation, readonly QueryEntityKind[] | "any">> = {
  facesOfEdges: ["edge"],
  edgesOfFaces: ["face"],
  verticesOfEdges: ["edge"],
  edgesOfVertices: ["vertex"],
  facesOfFaces: ["face"],
  bodiesOfEntities: "any",
};

function isFailure(result: InternalResult): result is InternalFailure {
  return result.status !== "resolved";
}

/** Discriminates `EngineState | InternalFailure` returned by `_createState`. */
function isStateFailure(value: EngineState | InternalFailure): value is InternalFailure {
  return "status" in value;
}

type AnchorBindingFailure = Extract<AnchorBindingValidation, { ok: false }>;

/**
 * Explicit predicate: boolean-literal discriminant narrowing is unreliable
 * under this package's non-strict tsconfig.
 */
function isAnchorBindingFailure(value: AnchorBindingValidation): value is AnchorBindingFailure {
  return value.ok === false;
}

interface CompiledCheckSuccess {
  ok: true;
  compiled?: CompiledQuery;
}

interface CompiledCheckFailure {
  ok: false;
  failure: QueryEngineEvaluation;
}

type CompiledCheck = CompiledCheckSuccess | CompiledCheckFailure;

function isCompiledCheckFailure(value: CompiledCheck): value is CompiledCheckFailure {
  return value.ok === false;
}

/** Discriminates a successful operation record from an InternalFailure. */
function isOperationFailure(
  value: GeometryOperationRecord | InternalFailure,
): value is InternalFailure {
  return "diagnostics" in value;
}

/** Discriminates a resolved anchor list from an InternalFailure. */
function isAnchorFailure(
  value: QueryPersistentRef[] | InternalFailure,
): value is InternalFailure {
  return !Array.isArray(value);
}

function staleFailure(
  reason: "missing" | "revision",
  code: string,
  message: string,
  path?: string,
  details?: Record<string, unknown>,
): InternalFailure {
  return {
    status: "stale",
    reason,
    diagnostics: [diagnostic(code, message, path, details)],
  };
}

function ambiguousFailure(
  code: string,
  message: string,
  candidates?: QueryPersistentRef[],
  path?: string,
): InternalFailure {
  return {
    status: "ambiguous",
    reason: "multipleMatches",
    diagnostics: [
      diagnostic(code, message, path, candidates === undefined ? undefined : {
        candidates: candidates.map(refDisplay),
      }),
    ],
    ...(candidates === undefined ? {} : { candidates }),
  };
}

function unsupportedFailure(
  reason: string,
  code: string,
  message: string,
  path?: string,
): InternalFailure {
  return {
    status: "unsupported",
    reason,
    diagnostics: [diagnostic(code, message, path)],
  };
}

function failureFromError(error: unknown, path: string): InternalFailure {
  if (error instanceof QueryContractError) {
    return {
      status: "unsupported",
      reason: error.code,
      diagnostics: [diagnostic(error.code, error.message, error.path)],
    };
  }
  const message = error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : "Unknown error";
  return unsupportedFailure("invalidQuery", "invalidQuery", message, path);
}

function persistentIdOfRef(ref: QueryPersistentRef): string {
  switch (ref.kind) {
    case "part":
      return ref.partId;
    case "feature":
      return ref.featureId;
    case "sketch":
      return ref.sketchId;
    case "sketchEntity":
      return ref.entityId;
    case "sketchVertex":
      return ref.vertexId;
    case "region":
      return ref.regionId;
    default:
      return ref.id;
  }
}

function refDisplay(ref: QueryPersistentRef): string {
  return `${ref.kind}:${persistentIdOfRef(ref)}`;
}

function refIdentityKey(ref: QueryPersistentRef): string {
  return stableStringifyJson(ref);
}

function dedupeRefs(refs: readonly QueryPersistentRef[]): QueryPersistentRef[] {
  const seen = new Set<string>();
  const result: QueryPersistentRef[] = [];
  for (const ref of refs) {
    const key = refIdentityKey(ref);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(ref);
    }
  }
  return result;
}

function refDomainOf(ref: QueryPersistentRef): "geometry" | "feature" {
  return GEOMETRY_REF_KIND_SET.has(ref.kind) ? "geometry" : "feature";
}

function domainForRefs(refs: readonly QueryPersistentRef[]): QueryDomain {
  if (refs.length === 0) return "empty";
  const domains = new Set(refs.map(refDomainOf));
  if (domains.size > 1) return "mixed";
  return domains.has("geometry") ? "geometry" : "feature";
}

function entityRef(entity: GeometryEntityRecord, scope: QueryRefScope): QueryPersistentRef {
  switch (entity.kind) {
    case "body":
      return { kind: "body", scope, id: entity.id };
    case "face":
    case "edge":
    case "vertex":
      if (entity.ownerBodyId === undefined || entity.ownerBodyId.length === 0) {
        throw new QueryContractError(
          "query/invalid-query",
          `entity.${entity.kind}:${entity.id}`,
          "Topology entity requires an ownerBodyId to build a persistent ref",
        );
      }
      return { kind: entity.kind, scope, bodyId: entity.ownerBodyId, id: entity.id };
    case "plane":
    case "curve":
    case "surface":
      return { kind: entity.kind, scope, id: entity.id };
  }
}

function featureRef(featureId: FeatureId, scope: QueryRefScope): QueryPersistentRef {
  return { kind: "feature", scope, featureId };
}

function selectionRange(options: QueryEvaluateOptions): { min: number; max: number | null } | undefined {
  if (options.exactly !== undefined) {
    if (!Number.isInteger(options.exactly) || options.exactly < 0) return undefined;
    return { min: options.exactly, max: options.exactly };
  }
  const min = options.single ? 1 : options.min ?? 0;
  const max = options.single ? 1 : options.max === undefined ? null : options.max;
  if (!Number.isInteger(min) || min < 0) return undefined;
  if (max !== null && (!Number.isInteger(max) || max < min)) return undefined;
  return { min, max };
}

function errorDigest(failure: InternalFailure, revision: OutputRevisionId): string {
  return sha256Hex(stableStringifyJson({
    engine: QUERY_ENGINE_RESOLVER_VERSION,
    revision,
    code: failure.diagnostics[0]?.code ?? "query/unknown",
  }));
}

function orderedDigest(revision: OutputRevisionId, groups: ReadonlyArray<{
  role: string;
  digests: readonly string[];
}>): string {
  return sha256Hex(stableStringifyJson({
    engine: QUERY_ENGINE_RESOLVER_VERSION,
    ordered: true,
    revision,
    groups,
  }));
}

function isTriple(value: unknown): value is [number, number, number] {
  return Array.isArray(value)
    && value.length === 3
    && value.every((item) => typeof item === "number" && Number.isFinite(item));
}

// =============================================================================
// QueryEngine
// =============================================================================

/**
 * Pure in-memory evaluator for ADR-MAP-06 QuerySpec over a synthetic
 * `GeometryContext`. Instances are stateless apart from the injected context;
 * `evaluate` never mutates the context.
 */
export class QueryEngine {
  /** Version persisted into `CompiledQuery.resolverVersion`. */
  public static readonly resolverVersion = QUERY_ENGINE_RESOLVER_VERSION;

  public readonly context: GeometryContext;

  public constructor(context: GeometryContext) {
    if (!context || typeof context.revision !== "string" || context.revision.length === 0) {
      throw new TypeError("GeometryContext requires a pinned revision");
    }
    if (!context.scope || typeof context.scope.documentId !== "string") {
      throw new TypeError("GeometryContext requires a RefScope");
    }
    this.context = context;
  }

  // ---------------------------------------------------------------------------
  // Root evaluation
  // ---------------------------------------------------------------------------

  public evaluate(specValue: unknown, options: QueryEvaluateOptions = {}): QueryEngineEvaluation {
    const requestedRevision = options.revision ?? this.context.revision;

    let spec: QuerySpec;
    try {
      spec = parseQuerySpec(specValue);
    } catch (error) {
      const failure = failureFromError(error, "spec");
      return this._failureEvaluation(failure, requestedRevision, errorDigest(failure, requestedRevision));
    }

    const compiledCheck = this._checkCompiled(options.compiled, spec, requestedRevision);
    if (isCompiledCheckFailure(compiledCheck)) return compiledCheck.failure;

    let validation: AnchorBindingValidation;
    try {
      validation = validateResolvedAnchorBindings(spec, options.resolvedAnchorBindings ?? []);
    } catch (error) {
      const failure = failureFromError(error, "resolvedAnchorBindings");
      return this._failureEvaluation(failure, requestedRevision, errorDigest(failure, requestedRevision));
    }
    if (isAnchorBindingFailure(validation)) {
      const failure: InternalFailure = {
        status: validation.status,
        reason: validation.status === "ambiguous"
          ? "multipleMatches"
          : validation.status === "stale"
            ? "revision"
            : "invalidAnchorBindings",
        diagnostics: validation.diagnostics,
      };
      return this._failureEvaluation(failure, requestedRevision, errorDigest(failure, requestedRevision));
    }

    const state = this._createState(
      requestedRevision,
      options.historyPosition ?? this.context.historyPosition,
      options,
      validation.bindings,
    );
    if (isStateFailure(state)) {
      return this._failureEvaluation(
        state,
        requestedRevision,
        errorDigest(state, requestedRevision),
      );
    }

    let internal: InternalResult;
    try {
      internal = this._eval(spec, state);
    } catch (error) {
      internal = failureFromError(error, "evaluation");
    }
    const evaluation = this._finalize(internal, state, options, validation.resolutionDigest);

    if (
      compiledCheck.compiled !== undefined
      && evaluation.resolution.status === "resolved"
      && compiledCheck.compiled.resolutionDigest !== evaluation.resolutionDigest
    ) {
      const failure = staleFailure(
        "revision",
        "staleCompiledQuery",
        "Compiled resolutionDigest does not match the current query resolution",
        "compiled.resolutionDigest",
        { expected: evaluation.resolutionDigest, actual: compiledCheck.compiled.resolutionDigest },
      );
      return this._failureEvaluation(failure, evaluation.revision, evaluation.resolutionDigest);
    }

    return evaluation;
  }

  // ---------------------------------------------------------------------------
  // Ordered / boundary / pattern-seed helpers
  // ---------------------------------------------------------------------------

  /**
   * Resolve named ordered groups (Loft profiles, guides, Boundary U/V, ...).
   * Authored order is preserved; flattening and consumer sorting fail closed.
   */
  public resolveOrderedSelection(
    groups: unknown,
    options: OrderedSelectionOptions = {},
  ): OrderedQueryEvaluation {
    const revision = options.revision ?? this.context.revision;

    if (options.consumerSort !== undefined && options.consumerSort !== "authored") {
      const failure = unsupportedFailure(
        "orderedSort",
        "orderedSort",
        `Consumer ${options.consumerSort} sorting would replace authored order`,
      );
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }

    const validation = validateOrderedSelectionGroups(groups, {
      ...(options.requiredRoles === undefined ? {} : { requiredRoles: [...options.requiredRoles] }),
      ...(options.consumerSort === undefined ? {} : { consumerSort: options.consumerSort }),
    });
    if (!validation.ok) {
      const failure: InternalFailure = {
        status: "unsupported",
        reason: validation.diagnostics[0]?.code ?? "invalidOrderedSelection",
        diagnostics: validation.diagnostics,
      };
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }

    const state = this._createState(
      revision,
      options.historyPosition ?? this.context.historyPosition,
      options,
      [],
    );
    if (isStateFailure(state)) {
      return this._orderedFailure(state, revision, errorDigest(state, revision));
    }

    const entries = Object.entries(groups as Record<string, QuerySpec[]>);
    const resolvedGroups: Record<string, QueryPersistentRef[]> = {};
    const allRefs: QueryPersistentRef[] = [];
    const digestGroups: Array<{ role: string; digests: string[] }> = [];

    for (const [role, queries] of entries) {
      resolvedGroups[role] = [];
      const digests: string[] = [];
      for (const [index, query] of queries.entries()) {
        let parsed: QuerySpec;
        try {
          parsed = parseQuerySpec(query);
        } catch (error) {
          const failure = failureFromError(error, `groups.${role}[${index}]`);
          return this._orderedFailure(
            failure,
            revision,
            errorDigest(failure, revision),
          );
        }
        const item = this.evaluate(parsed, {
          ...(options.revision === undefined ? {} : { revision: options.revision }),
          ...(options.historyPosition === undefined ? {} : { historyPosition: options.historyPosition }),
          ...(options.nodeRevisions === undefined ? {} : { nodeRevisions: options.nodeRevisions }),
          ...(options.authority === undefined ? {} : { authority: options.authority }),
          resolvedAnchorBindings: this._bindingsForSpec(parsed, options.resolvedAnchorBindings ?? []),
          single: true,
        });
        digests.push(item.resolutionDigest);
        if (item.resolution.status !== "resolved" || !item.cardinality.ok) {
          const failure: InternalFailure = {
            ...resolutionToFailure(item.resolution),
            diagnostics: [
              ...item.resolution.diagnostics,
              diagnostic(
                "orderedItemFailed",
                `Ordered item in ${role} did not resolve to exactly one ref`,
                `groups.${role}[${index}]`,
              ),
            ],
          };
          return this._orderedFailure(failure, item.revision, item.resolutionDigest);
        }
        resolvedGroups[role].push(...item.resolution.refs);
        allRefs.push(...item.resolution.refs);
      }
      digestGroups.push({ role, digests });
    }

    return {
      resolution: { status: "resolved", refs: allRefs, diagnostics: [] },
      cardinality: cardinalityFor(allRefs.length, 0, null),
      resolutionDigest: orderedDigest(revision, digestGroups),
      revision,
      ordered: true,
      groups: resolvedGroups,
      domain: domainForRefs(allRefs),
    };
  }

  /** Resolve separate U/V boundary groups; roles never flatten or swap. */
  public resolveBoundarySelection(
    groups: unknown,
    options: OrderedSelectionOptions = {},
  ): OrderedQueryEvaluation {
    const revision = options.revision ?? this.context.revision;
    const validation = validateBoundarySelectionGroups(groups);
    if (!validation.ok) {
      const failure: InternalFailure = {
        status: "unsupported",
        reason: "roleLoss",
        diagnostics: validation.diagnostics,
      };
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }
    return this.resolveOrderedSelection(groups, {
      ...options,
      requiredRoles: ["U", "V"],
    });
  }

  /** Resolve pattern seeds in authored order, then their generated instances. */
  public resolveOrderedPatternSelection(
    seedQueries: unknown,
    pattern: OrderedPatternSelectionOptions,
    options: OrderedSelectionOptions = {},
  ): OrderedQueryEvaluation {
    const revision = options.revision ?? this.context.revision;

    if (options.consumerSort !== undefined && options.consumerSort !== "authored") {
      const failure = unsupportedFailure(
        "orderedSort",
        "orderedSort",
        `Consumer ${options.consumerSort} sorting would replace authored seed order`,
      );
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }

    let parsedSelection: PatternSeedSelection;
    try {
      parsedSelection = parsePatternSeedSelection({
        seeds: seedQueries,
        patternOpId: pattern.patternOpId,
        instanceNames: pattern.instanceNames,
        includeSeed: pattern.includeSeed,
      });
    } catch (error) {
      const failure = failureFromError(error, "patternSelection");
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }

    const state = this._createState(
      revision,
      options.historyPosition ?? this.context.historyPosition,
      options,
      [],
    );
    if (isStateFailure(state)) {
      return this._orderedFailure(state, revision, errorDigest(state, revision));
    }

    const seedRefs: QueryPersistentRef[] = [];
    const seedDigests: string[] = [];
    for (const [index, seed] of parsedSelection.seeds.entries()) {
      const item = this.evaluate(seed, {
        ...(options.revision === undefined ? {} : { revision: options.revision }),
        ...(options.historyPosition === undefined ? {} : { historyPosition: options.historyPosition }),
        ...(options.nodeRevisions === undefined ? {} : { nodeRevisions: options.nodeRevisions }),
        ...(options.authority === undefined ? {} : { authority: options.authority }),
        resolvedAnchorBindings: this._bindingsForSpec(seed, options.resolvedAnchorBindings ?? []),
        single: true,
      });
      seedDigests.push(item.resolutionDigest);
      if (item.resolution.status !== "resolved" || !item.cardinality.ok) {
        const failure: InternalFailure = {
          ...resolutionToFailure(item.resolution),
          diagnostics: [
            ...item.resolution.diagnostics,
            diagnostic(
              "orderedItemFailed",
              `Pattern seed ${index} did not resolve to exactly one ref`,
              `patternSelection.seeds[${index}]`,
            ),
          ],
        };
        return this._orderedFailure(failure, item.revision, item.resolutionDigest);
      }
      seedRefs.push(...item.resolution.refs);
    }

    if (pattern.domain !== undefined && seedRefs.some((ref) => ref.kind !== pattern.domain)) {
      const failure = unsupportedFailure(
        "wrongDomain",
        "wrongDomain",
        `Pattern seed domain does not match ${pattern.domain}`,
      );
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }

    let patternResult: InternalResult;
    try {
      patternResult = this._patternFromRefs(seedRefs, state, {
        patternOpId: pattern.patternOpId,
        instanceNames: pattern.instanceNames,
        includeSeed: pattern.includeSeed,
      });
    } catch (error) {
      patternResult = failureFromError(error, "patternSelection");
    }
    if (isFailure(patternResult)) {
      return this._orderedFailure(
        patternResult,
        revision,
        errorDigest(patternResult, revision),
      );
    }

    return {
      resolution: { status: "resolved", refs: patternResult.refs, diagnostics: [] },
      cardinality: cardinalityFor(patternResult.refs.length, 0, null),
      resolutionDigest: sha256Hex(stableStringifyJson({
        engine: QUERY_ENGINE_RESOLVER_VERSION,
        ordered: true,
        revision,
        seeds: seedDigests,
        pattern: {
          patternOpId: pattern.patternOpId,
          instanceNames: pattern.instanceNames,
          includeSeed: pattern.includeSeed,
        },
      })),
      revision,
      ordered: true,
      groups: { seeds: seedRefs },
      domain: domainForRefs(patternResult.refs),
      seedRefs,
      seedOrder: patternResult.extras?.seedOrder ?? [],
      instanceBindings: patternResult.extras?.instanceBindings ?? [],
    };
  }

  /** Complete-permutation reorder; never reselects or rewrites refs. */
  public reorderOrderedSelection(
    queries: readonly QuerySpec[],
    permutation: readonly number[],
    options: OrderedSelectionOptions = {},
  ): OrderedQueryEvaluation {
    const revision = options.revision ?? this.context.revision;
    let reordered: QuerySpec[];
    try {
      reordered = reorderSelectionOperands(queries, permutation);
    } catch (error) {
      const failure = failureFromError(error, "permutation");
      return this._orderedFailure(failure, revision, errorDigest(failure, revision));
    }
    // The harness/API surface is a flat ordered array; keep the explicit
    // `profiles` role rather than re-introducing an unnamed/flattened group.
    return this.resolveOrderedSelection({ profiles: reordered }, options);
  }

  // ---------------------------------------------------------------------------
  // QuerySpec evaluation (all 17 kinds)
  // ---------------------------------------------------------------------------

  private _eval(spec: QuerySpec, state: EngineState): InternalResult {
    const pinnedRevision = state.nodeRevisions[spec.nodeId];
    let effective = state;
    if (pinnedRevision !== undefined && pinnedRevision !== state.revision) {
      const snapshot = this._snapshotFor(pinnedRevision);
      if (snapshot === undefined) {
        return staleFailure(
          "revision",
          "unknownRevision",
          `Unknown pinned node revision ${pinnedRevision}`,
          `nodeId:${spec.nodeId}`,
        );
      }
      effective = { ...state, revision: pinnedRevision, snapshot };
    }

    if (spec.anchor !== undefined) {
      return this._evalAnchor(spec, effective);
    }

    switch (spec.kind) {
      case "entity":
        return this._evalEntity(spec, effective);
      case "createdBy":
      case "modifiedBy":
        return this._evalByOperation(spec, effective);
      case "splitBy":
        return this._evalSplitBy(spec, effective);
      case "ownerBody":
        return this._evalOwnerBody(spec, effective);
      case "adjacent":
        return this._evalAdjacent(spec, effective);
      case "tangent":
        return this._evalTangent(spec, effective);
      case "convexity":
        return this._evalConvexity(spec, effective);
      case "pattern":
        return this._evalPattern(spec, effective);
      case "propagate":
        return this._evalPropagate(spec, effective);
      case "upstreamFeature":
        return this._evalUpstreamFeature(spec, effective);
      case "variable":
        return this._evalVariable(spec, effective);
      case "trackThroughMerge":
        return this._evalTrackThroughMerge(spec, effective);
      case "union":
      case "intersect":
      case "subtract":
        return this._evalSetOperation(spec, effective);
      case "literal":
        return this._resolveRefList(spec.refs, effective);
    }
  }

  private _evalAnchor(
    spec: QuerySpec,
    state: EngineState,
  ): InternalResult {
    const matches = state.bindings.filter((binding) => binding.nodeId === spec.nodeId);
    if (matches.length === 0) {
      return staleFailure(
        "missing",
        "missingAnchorBinding",
        `No resolvedAnchorBinding for anchor ${spec.nodeId}`,
        `nodeId:${spec.nodeId}`,
      );
    }
    if (matches.length > 1) {
      return ambiguousFailure(
        "duplicateAnchorBinding",
        `Multiple bindings for anchor ${spec.nodeId}`,
        undefined,
        `nodeId:${spec.nodeId}`,
      );
    }
    let expectedHash: string;
    try {
      expectedHash = queryHashFor(spec);
    } catch (error) {
      return failureFromError(error, `nodeId:${spec.nodeId}`);
    }
    if (matches[0].queryHash !== expectedHash) {
      return staleFailure(
        "revision",
        "anchorQueryHashMismatch",
        `Binding queryHash does not match anchor ${spec.nodeId}`,
        `nodeId:${spec.nodeId}`,
        { expected: expectedHash, actual: matches[0].queryHash },
      );
    }
    const resolved = this._resolveRefList(matches[0].refs, state);
    if (isFailure(resolved)) return resolved;
    return {
      ...resolved,
      extras: { ...resolved.extras, anchorNodeId: spec.nodeId },
    };
  }

  private _evalEntity(
    spec: Extract<QuerySpec, { kind: "entity" }>,
    state: EngineState,
  ): InternalResult {
    let candidates = state.snapshot.entities.filter((entity) => entity.kind === spec.entity);

    if (spec.within !== undefined) {
      const within = this._eval(spec.within, state);
      if (isFailure(within)) return within;
      if (within.revision !== state.revision) {
        return this._mixedRevisionFailure(within.revision, state.revision);
      }
      const owners = new Set<string>();
      const direct = new Set<string>();
      for (const ref of within.refs) {
        if (ref.kind === "body") owners.add(ref.id);
        else direct.add(`${ref.kind}:${persistentIdOfRef(ref)}`);
      }
      candidates = candidates.filter((entity) =>
        (entity.ownerBodyId !== undefined && owners.has(entity.ownerBodyId))
        || direct.has(`${entity.kind}:${entity.id}`));
    }

    if (spec.where !== undefined) {
      candidates = candidates.filter((entity) => {
        if (spec.where?.bodyKind !== undefined && entity.bodyKind !== spec.where.bodyKind) return false;
        if (spec.where?.geometry !== undefined && entity.geometry !== spec.where.geometry) return false;
        if (spec.where?.construction !== undefined && entity.construction !== spec.where.construction) return false;
        return true;
      });
    }

    return this._resolved(candidates.map((entity) => entityRef(entity, this._scopeFor(state))), state);
  }

  private _evalByOperation(
    spec: Extract<QuerySpec, { kind: "createdBy" | "modifiedBy" }>,
    state: EngineState,
  ): InternalResult {
    const op = this._findOperation(spec.geometryOpId, state);
    if (isOperationFailure(op)) return op;
    const created = spec.kind === "createdBy";
    const entities = state.snapshot.entities.filter((entity) => {
      if (spec.entity !== undefined && entity.kind !== spec.entity) return false;
      return created
        ? entity.creatorOpId === op.id
        : (entity.modifierOpIds ?? []).includes(op.id);
    });
    return this._resolved(
      entities.map((entity) => entityRef(entity, this._scopeFor(state))),
      state,
      { operationId: op.id },
    );
  }

  private _evalSplitBy(
    spec: Extract<QuerySpec, { kind: "splitBy" }>,
    state: EngineState,
  ): InternalResult {
    const op = this._findOperation(spec.geometryOpId, state);
    if (isOperationFailure(op)) return op;

    const tools = op.tools ?? [];
    if (tools.length > 1 && spec.toolId === undefined) {
      const candidates = tools.map((toolId) => featureRef(toolId, this._scopeFor(state)));
      return ambiguousFailure(
        "ambiguousSplitTool",
        `Split ${op.id} has ${tools.length} tools; toolId is required`,
        candidates,
      );
    }
    if (spec.toolId !== undefined && !tools.includes(spec.toolId)) {
      return staleFailure(
        "missing",
        "missingSplitTool",
        `Split tool ${spec.toolId} is absent from ${op.id}`,
      );
    }

    const entities = state.snapshot.entities.filter((entity) => {
      if (spec.entity !== undefined && entity.kind !== spec.entity) return false;
      if (entity.splitOpId !== op.id || entity.splitSide !== spec.side) return false;
      return spec.toolId === undefined || entity.splitToolId === spec.toolId;
    });
    return this._resolved(
      entities.map((entity) => entityRef(entity, this._scopeFor(state))),
      state,
      { operationId: op.id },
    );
  }

  private _evalOwnerBody(
    spec: Extract<QuerySpec, { kind: "ownerBody" }>,
    state: EngineState,
  ): InternalResult {
    const input = this._eval(spec.of, state);
    if (isFailure(input)) return input;
    if (input.revision !== state.revision) {
      return this._mixedRevisionFailure(input.revision, state.revision);
    }

    const owners: QueryPersistentRef[] = [];
    for (const ref of input.refs) {
      if (ref.kind === "body") {
        owners.push(ref);
        continue;
      }
      const matches = this._findEntities(ref.kind, persistentIdOfRef(ref), state);
      if (matches.length === 0) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (matches.length > 1) {
        return ambiguousFailure(
          "duplicatePersistentId",
          `Persistent id ${refDisplay(ref)} is not unique`,
          matches.map((entity) => entityRef(entity, this._scopeFor(state))),
        );
      }
      const ownerBodyId = matches[0].ownerBodyId;
      if (ownerBodyId === undefined) {
        return unsupportedFailure(
          "noOwnerBody",
          "noOwnerBody",
          `${refDisplay(ref)} has no owner body`,
        );
      }
      const bodies = this._findEntities("body", ownerBodyId, state);
      if (bodies.length === 0) {
        return staleFailure("missing", "missingOwnerBody", `Missing owner body ${ownerBodyId}`);
      }
      if (bodies.length > 1) {
        return ambiguousFailure(
          "ambiguousOwnerBody",
          `Owner body ${ownerBodyId} is not unique`,
          bodies.map((entity) => entityRef(entity, this._scopeFor(state))),
        );
      }
      owners.push(entityRef(bodies[0], this._scopeFor(state)));
    }
    return this._resolved(owners, state);
  }

  private _evalAdjacent(
    spec: Extract<QuerySpec, { kind: "adjacent" }>,
    state: EngineState,
  ): InternalResult {
    if (ADJACENCY_TARGET_KIND[spec.relation] !== spec.entity) {
      return unsupportedFailure(
        "invalidAdjacency",
        "invalidAdjacency",
        `Adjacency ${spec.relation} cannot target ${spec.entity}`,
      );
    }
    const input = this._eval(spec.of, state);
    if (isFailure(input)) return input;
    if (input.revision !== state.revision) {
      return this._mixedRevisionFailure(input.revision, state.revision);
    }

    const allowedSources = ADJACENCY_SOURCE_KINDS[spec.relation];
    const adjacent: QueryPersistentRef[] = [];
    for (const ref of input.refs) {
      if (allowedSources !== "any" && !allowedSources.includes(ref.kind as QueryEntityKind)) {
        return unsupportedFailure(
          "invalidAdjacency",
          "invalidAdjacency",
          `Adjacency ${spec.relation} cannot consume ${ref.kind}`,
        );
      }
      const sources = this._findEntities(ref.kind, persistentIdOfRef(ref), state);
      if (sources.length === 0) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (sources.length > 1) {
        return ambiguousFailure(
          "duplicatePersistentId",
          `Persistent id ${refDisplay(ref)} is not unique`,
          sources.map((entity) => entityRef(entity, this._scopeFor(state))),
        );
      }
      const source = sources[0];
      let candidates: GeometryEntityRecord[];
      switch (spec.relation) {
        case "facesOfEdges":
          candidates = this._lookupIds("face", source.faceIds ?? [], state);
          break;
        case "edgesOfFaces":
          candidates = this._lookupIds("edge", source.edgeIds ?? [], state);
          break;
        case "verticesOfEdges":
          candidates = this._lookupIds("vertex", source.vertexIds ?? [], state);
          break;
        case "edgesOfVertices":
          candidates = state.snapshot.entities.filter((entity) =>
            entity.kind === "edge" && (entity.vertexIds ?? []).includes(source.id));
          break;
        case "facesOfFaces":
          candidates = this._lookupIds(
            "face",
            (source.neighbors ?? [])
              .map((neighbor) => neighbor.faceId)
              .filter((id): id is string => id !== undefined),
            state,
          );
          break;
        case "bodiesOfEntities": {
          if (source.ownerBodyId === undefined) {
            return unsupportedFailure(
              "noOwnerBody",
              "noOwnerBody",
              `${refDisplay(ref)} has no owner body`,
            );
          }
          candidates = this._findEntities("body", source.ownerBodyId, state);
          break;
        }
      }
      if (spec.sameBody === true) {
        if (source.ownerBodyId === undefined) {
          return unsupportedFailure(
            "noOwnerBody",
            "noOwnerBody",
            `${refDisplay(ref)} has no owner body for sameBody`,
          );
        }
        candidates = candidates.filter((candidate) => candidate.ownerBodyId === source.ownerBodyId);
      }
      for (const candidate of candidates) {
        adjacent.push(entityRef(candidate, this._scopeFor(state)));
      }
    }
    return this._resolved(adjacent, state);
  }

  private _evalTangent(
    spec: Extract<QuerySpec, { kind: "tangent" }>,
    state: EngineState,
  ): InternalResult {
    const input = this._eval(spec.of, state);
    if (isFailure(input)) return input;
    if (input.revision !== state.revision) {
      return this._mixedRevisionFailure(input.revision, state.revision);
    }
    if (input.refs.some((ref) => ref.kind !== spec.entity)) {
      return unsupportedFailure(
        "wrongDomain",
        "wrongDomain",
        `Tangent domain does not match ${spec.entity} seed refs`,
      );
    }
    return this._tangentRefs(
      input.refs,
      spec.entity,
      spec.continuity ?? "G1",
      spec.tolerance ?? 1e-6,
      state,
    );
  }

  private _evalConvexity(
    spec: Extract<QuerySpec, { kind: "convexity" }>,
    state: EngineState,
  ): InternalResult {
    const input = this._eval(spec.of, state);
    if (isFailure(input)) return input;
    if (input.revision !== state.revision) {
      return this._mixedRevisionFailure(input.revision, state.revision);
    }
    if (input.refs.some((ref) => ref.kind !== "edge")) {
      return unsupportedFailure(
        "wrongDomain",
        "wrongDomain",
        "convexity is implemented only for edges",
      );
    }
    const refs: QueryPersistentRef[] = [];
    for (const ref of input.refs) {
      const matches = this._findEntities("edge", persistentIdOfRef(ref), state);
      if (matches.length === 0) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (matches.length > 1) {
        return ambiguousFailure(
          "duplicatePersistentId",
          `Persistent id ${refDisplay(ref)} is not unique`,
          matches.map((entity) => entityRef(entity, this._scopeFor(state))),
        );
      }
      if (matches[0].convexity === spec.value) {
        refs.push(entityRef(matches[0], this._scopeFor(state)));
      }
    }
    return this._resolved(refs, state);
  }

  private _evalPattern(
    spec: Extract<QuerySpec, { kind: "pattern" }>,
    state: EngineState,
  ): InternalResult {
    const seed = this._eval(spec.seed, state);
    if (isFailure(seed)) return seed;
    if (seed.revision !== state.revision) {
      return this._mixedRevisionFailure(seed.revision, state.revision);
    }
    return this._patternFromRefs(seed.refs, state, {
      patternOpId: spec.patternOpId,
      instanceNames: spec.instanceNames,
      includeSeed: spec.includeSeed,
    });
  }

  private _evalPropagate(
    spec: Extract<QuerySpec, { kind: "propagate" }>,
    state: EngineState,
  ): InternalResult {
    if (state.authority !== "backend-query-spec") {
      return unsupportedFailure(
        "frontendPropagation",
        "frontendPropagation",
        "Frontend geometry expansion is not persistent query authority",
      );
    }
    const seed = this._eval(spec.seed, state);
    if (isFailure(seed)) return seed;
    if (seed.revision !== state.revision) {
      return this._mixedRevisionFailure(seed.revision, state.revision);
    }
    const rule = spec.rule;
    if (seed.refs.some((ref) => ref.kind !== rule.domain)) {
      return unsupportedFailure(
        "wrongDomain",
        "wrongDomain",
        `Propagation domain ${rule.domain} does not match the seed`,
      );
    }
    switch (rule.operator) {
      case "tangent":
        return this._tangentRefs(
          seed.refs,
          rule.domain,
          rule.continuity ?? "G1",
          rule.tolerance ?? 1e-6,
          state,
        );
      case "loop":
        return this._loopPropagation(seed.refs, rule, state);
      case "equal":
        return this._equalPropagation(seed.refs, rule, state);
      case "parallel":
        return this._parallelPropagation(seed.refs, rule, state);
      case "pattern":
        return this._patternFromRefs(seed.refs, state, {
          patternOpId: rule.patternOpId,
          instanceNames: rule.instanceNames,
          includeSeed: true,
        });
      case "protrusion":
      case "pocket":
      case "hole":
      case "fillet":
      case "bounded":
        return unsupportedFailure(
          "unsupportedPropagation",
          "unsupportedPropagation",
          `Propagation ${rule.operator} requires feature/topology provenance that this synthetic GeometryContext does not carry`,
        );
    }
  }

  private _evalUpstreamFeature(
    spec: Extract<QuerySpec, { kind: "upstreamFeature" }>,
    state: EngineState,
  ): InternalResult {
    const matches = state.snapshot.features.filter((candidate) =>
      candidate.featureId === spec.featureId);
    if (matches.length === 0) {
      return staleFailure("missing", "missingFeature", `Feature ${spec.featureId} is absent`);
    }
    if (matches.length > 1) {
      return ambiguousFailure(
        "duplicateFeature",
        `Feature ${spec.featureId} is not unique`,
      );
    }
    const feature = matches[0];
    if (
      !feature.valid
      || feature.outputRevision !== state.revision
      || feature.historyPosition > state.historyPosition
    ) {
      return staleFailure(
        "revision",
        "invalidFeatureOutput",
        `Feature ${spec.featureId} has no valid visible output at ${state.revision}`,
      );
    }

    let ports: GeometryFeaturePortRecord[];
    if (spec.portId !== undefined) {
      const port = feature.ports?.[spec.portId];
      if (port === undefined) {
        return staleFailure("missing", "missingFeaturePort", `Missing port ${spec.portId}`);
      }
      ports = [port];
    } else {
      ports = Object.values(feature.ports ?? {});
    }

    const provenance = spec.provenance ?? "all";
    const keys: Array<"created" | "modified"> = provenance === "all"
      ? ["created", "modified"]
      : [provenance];
    const refs: QueryPersistentRef[] = [];
    for (const port of ports) {
      for (const key of keys) {
        for (const target of port[key]) {
          const resolved = this._resolveTargetKey(target, state, "missingFeatureOutputRef");
          if (isFailure(resolved)) return resolved;
          const entity = resolved.refs[0];
          if (entity === undefined) continue;
          if (spec.entity !== undefined && entity.kind !== spec.entity) continue;
          refs.push(entity);
        }
      }
    }
    return this._resolved(refs, state, {
      featureId: feature.featureId,
      ...(spec.portId === undefined ? {} : { portId: spec.portId }),
    });
  }

  private _evalVariable(
    spec: Extract<QuerySpec, { kind: "variable" }>,
    state: EngineState,
  ): InternalResult {
    const rows = state.snapshot.queryVariables.filter((candidate) =>
      candidate.name === spec.name);
    if (rows.length === 0) {
      return staleFailure("missing", "missingQueryVariable", `Query Variable ${spec.name} is absent`);
    }
    if (rows.length > 1) {
      return ambiguousFailure(
        "duplicateQueryVariable",
        `Query Variable ${spec.name} is not unique`,
      );
    }
    const row = rows[0];
    if (!Number.isFinite(row.historyPosition) || row.historyPosition > state.historyPosition) {
      return staleFailure(
        "revision",
        "futureQueryVariable",
        `Query Variable ${spec.name} is not visible at history position ${state.historyPosition}`,
      );
    }
    if (state.variableStack.includes(row.id) || state.variableStack.length >= 64) {
      return unsupportedFailure(
        "queryVariableCycle",
        "queryVariableCycle",
        `Query Variable cycle at ${spec.name}`,
      );
    }
    let query: QuerySpec;
    try {
      query = parseQuerySpec(row.query);
    } catch (error) {
      return failureFromError(error, `queryVariable:${spec.name}`);
    }
    return this._eval(query, {
      ...state,
      variableStack: [...state.variableStack, row.id],
    });
  }

  private _evalTrackThroughMerge(
    spec: Extract<QuerySpec, { kind: "trackThroughMerge" }>,
    state: EngineState,
  ): InternalResult {
    const op = this._findOperation(spec.mergeOpId, state);
    if (isOperationFailure(op)) return op;
    if (op.kind !== "merge" || op.mergeIdMap === undefined || op.sourceRevision === undefined) {
      return unsupportedFailure(
        "missingMergeMap",
        "missingMergeMap",
        `Merge ${op.id} has no source-to-target id map`,
      );
    }
    const sourceSnapshot = this._snapshotFor(op.sourceRevision);
    if (sourceSnapshot === undefined) {
      return staleFailure(
        "revision",
        "unknownMergeSourceRevision",
        `Merge source revision ${op.sourceRevision} is not available`,
      );
    }
    const sourceState: EngineState = {
      ...state,
      revision: op.sourceRevision,
      snapshot: sourceSnapshot,
    };
    const source = this._eval(spec.source, sourceState);
    if (isFailure(source)) return source;

    const mapped: QueryPersistentRef[] = [];
    for (const ref of source.refs) {
      const key = `${ref.kind}:${persistentIdOfRef(ref)}`;
      const targets = op.mergeIdMap[key];
      if (targets === undefined) {
        return unsupportedFailure(
          "missingMergeCapability",
          "missingMergeCapability",
          `No merge mapping for ${refDisplay(ref)}`,
        );
      }
      if (targets.length === 0) {
        return staleFailure(
          "missing",
          "missingMergeTarget",
          `No merge target for ${refDisplay(ref)}`,
        );
      }
      if (targets.length > 1) {
        const candidates = targets
          .map((target) => this._targetCandidate(target, state))
          .filter((candidate): candidate is QueryPersistentRef => candidate !== undefined);
        return ambiguousFailure(
          "ambiguousMergeTarget",
          `Multiple merge targets for ${refDisplay(ref)}`,
          candidates,
        );
      }
      const resolved = this._resolveTargetKey(targets[0], state, "missingMergeTarget");
      if (isFailure(resolved)) return resolved;
      mapped.push(...resolved.refs);
    }
    return this._resolved(mapped, state, { operationId: op.id });
  }

  private _evalSetOperation(
    spec: Extract<QuerySpec, { kind: "union" | "intersect" | "subtract" }>,
    state: EngineState,
  ): InternalResult {
    const queries: QuerySpec[] = spec.kind === "subtract"
      ? [spec.left, spec.right]
      : [...spec.operands];
    const results: InternalResolved[] = [];
    for (const query of queries) {
      const result = this._eval(query, state);
      if (isFailure(result)) return result;
      if (result.revision !== state.revision) {
        return this._mixedRevisionFailure(result.revision, state.revision);
      }
      results.push(result);
    }

    const domains = new Set(
      results
        .filter((result) => result.refs.length > 0)
        .map((result) => domainForRefs(result.refs)),
    );
    if (domains.size > 1 || domains.has("mixed") || domains.has("feature")) {
      return unsupportedFailure(
        "mixedDomain",
        "mixedDomain",
        "Set operands have incompatible domains; feature-domain algebra requires explicit conversion",
      );
    }

    if (spec.kind === "union") {
      return this._resolved(results.flatMap((result) => result.refs), state);
    }
    if (spec.kind === "intersect") {
      const [first, ...rest] = results;
      const keysets = rest.map((result) => new Set(result.refs.map(refIdentityKey)));
      const refs = first.refs.filter((ref) =>
        keysets.every((keys) => keys.has(refIdentityKey(ref))));
      return this._resolved(refs, state);
    }
    const [left, right] = results;
    const rightKeys = new Set(right.refs.map(refIdentityKey));
    return this._resolved(left.refs.filter((ref) => !rightKeys.has(refIdentityKey(ref))), state);
  }

  // ---------------------------------------------------------------------------
  // Shared sub-algorithms
  // ---------------------------------------------------------------------------

  private _resolveRefList(
    input: readonly QueryPersistentRef[],
    state: EngineState,
  ): InternalResult {
    const refs: QueryPersistentRef[] = [];
    for (const raw of input) {
      let ref: QueryPersistentRef;
      try {
        ref = parseQueryPersistentRef(raw);
      } catch (error) {
        return failureFromError(error, "refs");
      }
      const resolved = this._resolveOneRef(ref, state);
      if (isFailure(resolved)) return resolved;
      refs.push(...resolved.refs);
    }
    return this._resolved(refs, state);
  }

  private _resolveOneRef(ref: QueryPersistentRef, state: EngineState): InternalResult {
    const scope = this.context.scope;
    if (
      ref.scope.documentId !== scope.documentId
      || ref.scope.workspaceId !== scope.workspaceId
    ) {
      return staleFailure(
        "revision",
        "scopeMismatch",
        `Ref ${refDisplay(ref)} belongs to another document/workspace`,
      );
    }
    if (ref.scope.configContextId !== scope.configContextId) {
      return staleFailure(
        "revision",
        "configContextMismatch",
        `Ref ${refDisplay(ref)} was resolved under another config context`,
      );
    }
    if (ref.scope.versionId !== state.revision) {
      return staleFailure(
        "revision",
        "refRevisionMismatch",
        `Ref ${refDisplay(ref)} is pinned to ${ref.scope.versionId}, not ${state.revision}`,
        undefined,
        { expected: state.revision, actual: ref.scope.versionId },
      );
    }

    const entityMatches = this._matchingEntities(ref, state);
    const featureMatches: QueryPersistentRef[] = ref.kind === "feature" && this._featureExists(ref.featureId, state)
      ? [ref]
      : [];
    const anchorMatches = this._matchingAnchors(ref, state);
    if (isAnchorFailure(anchorMatches)) return anchorMatches;

    const total = entityMatches.length + featureMatches.length + anchorMatches.length;
    const candidates: QueryPersistentRef[] = [
      ...entityMatches.map((entity) => entityRef(entity, this._scopeFor(state))),
      ...featureMatches,
      ...anchorMatches,
    ];
    if (total === 0) {
      return staleFailure("missing", "missingRef", `No persistent ref ${refDisplay(ref)}`);
    }
    if (total > 1) {
      return ambiguousFailure(
        "duplicatePersistentId",
        `Persistent id ${refDisplay(ref)} is not unique`,
        candidates,
      );
    }
    return this._resolved(
      [candidates[0]],
      state,
    );
  }

  /**
   * Resolve an identity key from a feature port or merge id-map. The key has no
   * scope/keyword payload; the canonical entity ref is built from context data.
   */
  private _resolveTargetKey(
    target: GeometryTargetKey,
    state: EngineState,
    missingCode: string,
  ): InternalResult {
    const entities = this._findEntities(target.kind, target.id, state);
    if (entities.length === 0) {
      return staleFailure("missing", missingCode, `No target ${target.kind}:${target.id}`);
    }
    if (entities.length > 1) {
      return ambiguousFailure(
        "duplicatePersistentId",
        `Persistent id ${target.kind}:${target.id} is not unique`,
        entities.map((entity) => entityRef(entity, this._scopeFor(state))),
      );
    }
    return this._resolved([entityRef(entities[0], this._scopeFor(state))], state);
  }

  private _targetCandidate(target: GeometryTargetKey, state: EngineState): QueryPersistentRef | undefined {
    const entities = this._findEntities(target.kind, target.id, state);
    return entities.length === 1 ? entityRef(entities[0], this._scopeFor(state)) : undefined;
  }

  private _tangentRefs(
    seedRefs: readonly QueryPersistentRef[],
    entityKind: "face" | "edge",
    continuity: Continuity,
    tolerance: number,
    state: EngineState,
  ): InternalResult {
    if (!(continuity in CONTINUITY_RANK) || !Number.isFinite(tolerance) || tolerance < 0) {
      return unsupportedFailure(
        "invalidContinuity",
        "invalidContinuity",
        "Invalid continuity/tolerance",
      );
    }
    const byId = new Map<string, GeometryEntityRecord>();
    for (const entity of state.snapshot.entities) {
      if (entity.kind === entityKind) byId.set(entity.id, entity);
    }

    const visited = new Set<string>();
    const queued = new Set<string>();
    const queue: GeometryEntityRecord[] = [];
    const refs: QueryPersistentRef[] = [];
    for (const ref of seedRefs) {
      const entity = byId.get(persistentIdOfRef(ref));
      if (entity === undefined) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (!visited.has(entity.id)) {
        visited.add(entity.id);
        refs.push(entityRef(entity, this._scopeFor(state)));
        queue.push(entity);
        queued.add(entity.id);
      }
    }

    for (const entity of queue) {
      for (const neighbor of entity.neighbors ?? []) {
        const neighborId = entityKind === "face" ? neighbor.faceId : neighbor.edgeId;
        if (neighborId === undefined) continue;
        const candidate = byId.get(neighborId);
        if (candidate === undefined) {
          return staleFailure(
            "missing",
            "missingRef",
            `Missing tangent neighbor ${entityKind}:${neighborId}`,
          );
        }
        if (visited.has(candidate.id) || queued.has(candidate.id)) continue;
        const continuityOk = (CONTINUITY_RANK[neighbor.continuity ?? "G0"] ?? 0)
          >= CONTINUITY_RANK[continuity];
        const angleOk = typeof neighbor.angle === "number"
          && Number.isFinite(neighbor.angle)
          && neighbor.angle <= tolerance;
        if (!continuityOk || !angleOk) continue;
        queued.add(candidate.id);
        visited.add(candidate.id);
        refs.push(entityRef(candidate, this._scopeFor(state)));
        queue.push(candidate);
      }
    }
    return this._resolved(refs, state);
  }

  private _loopPropagation(
    seedRefs: readonly QueryPersistentRef[],
    rule: Extract<PropagationRule, { operator: "loop" }>,
    state: EngineState,
  ): InternalResult {
    if (rule.domain !== "edge" || (rule.chain !== "closedLoop" && rule.chain !== "connected")) {
      return unsupportedFailure(
        "invalidLoop",
        "invalidLoop",
        "Loop requires edges and closedLoop/connected",
      );
    }
    const byId = new Map<string, GeometryEntityRecord>();
    for (const entity of state.snapshot.entities) {
      if (entity.kind === "edge") byId.set(entity.id, entity);
    }

    const visited = new Set<string>();
    const queue: GeometryEntityRecord[] = [];
    const refs: QueryPersistentRef[] = [];
    for (const ref of seedRefs) {
      const edge = byId.get(persistentIdOfRef(ref));
      if (edge === undefined) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (!visited.has(edge.id)) {
        visited.add(edge.id);
        refs.push(entityRef(edge, this._scopeFor(state)));
        queue.push(edge);
      }
    }

    for (const edge of queue) {
      const neighbors = edge.connectedEdgeIds ?? [];
      if (neighbors.length > 2) {
        const candidates = [...refs];
        for (const neighborId of neighbors) {
          const neighbor = byId.get(neighborId);
          if (neighbor !== undefined) candidates.push(entityRef(neighbor, this._scopeFor(state)));
        }
        return ambiguousFailure(
          "branchingLoop",
          `Loop branches at ${edge.id}`,
          candidates,
        );
      }
      for (const neighborId of neighbors) {
        const neighbor = byId.get(neighborId);
        if (neighbor === undefined) {
          return staleFailure(
            "missing",
            "missingRef",
            `Missing loop neighbor edge:${neighborId}`,
          );
        }
        if (!visited.has(neighbor.id)) {
          visited.add(neighbor.id);
          refs.push(entityRef(neighbor, this._scopeFor(state)));
          queue.push(neighbor);
        }
      }
    }

    if (rule.chain === "closedLoop") {
      const open = refs.some((ref) =>
        (byId.get(persistentIdOfRef(ref))?.connectedEdgeIds ?? []).length !== 2);
      if (open) {
        return staleFailure(
          "missing",
          "openLoop",
          "closedLoop encountered an open chain",
        );
      }
    }
    return this._resolved(refs, state);
  }

  private _equalPropagation(
    seedRefs: readonly QueryPersistentRef[],
    rule: Extract<PropagationRule, { operator: "equal" }>,
    state: EngineState,
  ): InternalResult {
    if (rule.domain !== "edge" || (rule.measure !== "length" && rule.measure !== "radius")) {
      return unsupportedFailure(
        "invalidEqual",
        "invalidEqual",
        "Equal requires edge length/radius",
      );
    }
    const edges = state.snapshot.entities.filter((entity) => entity.kind === "edge");
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    const seeds: GeometryEntityRecord[] = [];
    for (const ref of seedRefs) {
      const seed = byId.get(persistentIdOfRef(ref));
      if (seed === undefined) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (typeof seed[rule.measure] !== "number") {
        return unsupportedFailure(
          "missingMeasure",
          "missingMeasure",
          `Seed edge ${seed.id} lacks ${rule.measure}`,
        );
      }
      seeds.push(seed);
    }
    const tolerance = rule.tolerance ?? 1e-9;
    const candidates = edges.filter((edge) => {
      const measure = edge[rule.measure];
      return typeof measure === "number"
        && seeds.some((seed) => {
          const seedMeasure = seed[rule.measure];
          return typeof seedMeasure === "number" && Math.abs(measure - seedMeasure) <= tolerance;
        });
    });
    return this._resolved(
      [...seeds, ...candidates].map((edge) => entityRef(edge, this._scopeFor(state))),
      state,
    );
  }

  private _parallelPropagation(
    seedRefs: readonly QueryPersistentRef[],
    rule: Extract<PropagationRule, { operator: "parallel" }>,
    state: EngineState,
  ): InternalResult {
    if (rule.domain !== "edge") {
      return unsupportedFailure("wrongDomain", "wrongDomain", "Parallel requires edges");
    }
    const edges = state.snapshot.entities.filter((entity) => entity.kind === "edge");
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    const seeds: GeometryEntityRecord[] = [];
    for (const ref of seedRefs) {
      const seed = byId.get(persistentIdOfRef(ref));
      if (seed === undefined) {
        return staleFailure("missing", "missingRef", `Missing ${refDisplay(ref)}`);
      }
      if (!isTriple(seed.direction)) {
        return unsupportedFailure(
          "nonlinearParallel",
          "nonlinearParallel",
          `Seed edge ${seed.id} must be linear for parallel propagation`,
        );
      }
      seeds.push(seed);
    }
    const tolerance = rule.tolerance ?? 1e-9;
    const parallel = (left: readonly [number, number, number], right: readonly [number, number, number]): boolean => {
      const cross: [number, number, number] = [
        left[1] * right[2] - left[2] * right[1],
        left[2] * right[0] - left[0] * right[2],
        left[0] * right[1] - left[1] * right[0],
      ];
      return Math.sqrt(cross[0] * cross[0] + cross[1] * cross[1] + cross[2] * cross[2]) <= tolerance;
    };
    const candidates = edges.filter((edge) =>
      isTriple(edge.direction)
      && seeds.some((seed) => isTriple(seed.direction) && parallel(seed.direction, edge.direction)));
    return this._resolved(
      [...seeds, ...candidates].map((edge) => entityRef(edge, this._scopeFor(state))),
      state,
    );
  }

  private _patternFromRefs(
    seedRefs: readonly QueryPersistentRef[],
    state: EngineState,
    options: {
      patternOpId?: GeometryOpId;
      instanceNames?: readonly string[];
      includeSeed: boolean;
    },
  ): InternalResult {
    if (seedRefs.length === 0) {
      return staleFailure("missing", "emptyPatternSeed", "Pattern seed is empty");
    }
    let operations = state.snapshot.operations.filter((candidate) => candidate.kind === "pattern");
    if (options.patternOpId !== undefined) {
      operations = operations.filter((candidate) => candidate.id === options.patternOpId);
    } else {
      operations = operations.filter((candidate) =>
        seedRefs.every((ref) => (candidate.seedIds ?? []).includes(persistentIdOfRef(ref))));
    }
    if (operations.length === 0) {
      return staleFailure("missing", "missingPattern", "No unique pattern owns the seed");
    }
    if (operations.length > 1) {
      return ambiguousFailure(
        "ambiguousPattern",
        "Multiple pattern operations own the seed",
        operations.map((candidate) => featureRef(candidate.id, this._scopeFor(state))),
      );
    }
    const op = operations[0];
    if (
      op.status !== "valid"
      || op.outputRevision !== state.revision
      || op.historyPosition > state.historyPosition
    ) {
      return staleFailure(
        "revision",
        "invalidPatternRevision",
        `Pattern ${op.id} has no valid visible output at ${state.revision}`,
      );
    }

    const names = op.instanceNames ?? [];
    if (
      names.length === 0
      || names.some((name) => typeof name !== "string" || name.length === 0)
      || new Set(names).size !== names.length
      || (op.transformCount !== undefined && op.transformCount !== names.length)
    ) {
      return unsupportedFailure(
        "invalidPatternNames",
        "invalidPatternNames",
        "instanceNames must be distinct, non-empty and match transformCount",
      );
    }
    if (options.instanceNames?.some((name) => !names.includes(name))) {
      return staleFailure(
        "missing",
        "missingPatternInstance",
        `Requested pattern instance is absent from ${op.id}`,
      );
    }
    const selectedNames = options.instanceNames ?? names;
    const refs: QueryPersistentRef[] = options.includeSeed ? [...seedRefs] : [];
    const instanceBindings: PatternInstanceBinding[] = [];

    for (const seedRef of seedRefs) {
      for (const instanceName of selectedNames) {
        const instances = state.snapshot.entities.filter((entity) =>
          entity.patternOpId === op.id
          && entity.patternSeedId === persistentIdOfRef(seedRef)
          && entity.instanceName === instanceName
          && entity.kind === seedRef.kind);
        if (instances.length === 0) {
          return staleFailure(
            "missing",
            "missingPatternInstance",
            `No ${seedRef.kind} instance ${instanceName} for seed ${refDisplay(seedRef)}`,
          );
        }
        if (instances.length > 1) {
          return ambiguousFailure(
            "duplicatePersistentId",
            `Pattern instance ${instanceName} is not unique for ${refDisplay(seedRef)}`,
            instances.map((entity) => entityRef(entity, this._scopeFor(state))),
          );
        }
        refs.push(entityRef(instances[0], this._scopeFor(state)));
        instanceBindings.push({
          seed: refDisplay(seedRef),
          instanceName,
          refs: [entityRef(instances[0], this._scopeFor(state))],
        });
      }
    }

    return this._resolved(refs, state, {
      patternOpId: op.id,
      seedOrder: seedRefs.map(refDisplay),
      instanceBindings,
    });
  }

  // ---------------------------------------------------------------------------
  // Context lookups
  // ---------------------------------------------------------------------------

  private _findOperation(
    opId: GeometryOpId,
    state: EngineState,
  ): GeometryOperationRecord | InternalFailure {
    const matches = state.snapshot.operations.filter((candidate) => candidate.id === opId);
    if (matches.length === 0) {
      return staleFailure(
        "missing",
        "missingOperation",
        `Operation ${opId} is absent at ${state.revision}`,
      );
    }
    if (matches.length > 1) {
      return ambiguousFailure(
        "duplicateOperation",
        `Operation ${opId} is not unique at ${state.revision}`,
      );
    }
    const op = matches[0];
    if (
      op.status !== "valid"
      || op.outputRevision !== state.revision
      || op.historyPosition > state.historyPosition
    ) {
      return staleFailure(
        "revision",
        "invalidOperationRevision",
        `Operation ${opId} has no valid output at ${state.revision}`,
      );
    }
    return op;
  }

  private _findEntities(
    kind: string,
    id: string,
    state: EngineState,
  ): GeometryEntityRecord[] {
    return state.snapshot.entities.filter((entity) => entity.kind === kind && entity.id === id);
  }

  private _lookupIds(
    kind: QueryEntityKind,
    ids: readonly string[],
    state: EngineState,
  ): GeometryEntityRecord[] {
    const result: GeometryEntityRecord[] = [];
    for (const id of ids) {
      const matches = this._findEntities(kind, id, state);
      result.push(...matches);
    }
    return result;
  }

  private _matchingEntities(ref: QueryPersistentRef, state: EngineState): GeometryEntityRecord[] {
    if (!GEOMETRY_ENTITY_KINDS.includes(ref.kind as QueryEntityKind)) return [];
    const matches = this._findEntities(ref.kind, persistentIdOfRef(ref), state);
    if (ref.kind === "face" || ref.kind === "edge" || ref.kind === "vertex") {
      return matches.filter((entity) => entity.ownerBodyId === ref.bodyId);
    }
    return matches;
  }

  private _matchingAnchors(
    ref: QueryPersistentRef,
    state: EngineState,
  ): QueryPersistentRef[] | InternalFailure {
    const key = refIdentityKey(ref);
    const matches: QueryPersistentRef[] = [];
    for (const raw of state.snapshot.anchors) {
      let anchor: QueryPersistentRef;
      try {
        anchor = parseQueryPersistentRef(raw);
      } catch (error) {
        return failureFromError(error, "anchors");
      }
      if (refIdentityKey(anchor) === key) matches.push(anchor);
    }
    return matches;
  }

  private _featureExists(featureId: FeatureId, state: EngineState): boolean {
    return state.snapshot.features.some((feature) => feature.featureId === featureId);
  }

  // ---------------------------------------------------------------------------
  // State, finalization and failure conversion
  // ---------------------------------------------------------------------------

  private _snapshotFor(revision: OutputRevisionId): GeometryContextSnapshot | undefined {
    if (revision === this.context.revision) return this.context;
    return this.context.snapshots?.[revision];
  }

  private _scopeFor(state: EngineState): QueryRefScope {
    return { ...this.context.scope, versionId: state.revision };
  }

  private _createState(
    revision: OutputRevisionId,
    historyPosition: number,
    options: QueryEvaluateOptions,
    bindings: readonly ResolvedAnchorBinding[],
  ): EngineState | InternalFailure {
    if (typeof revision !== "string" || revision.length === 0) {
      return unsupportedFailure("invalidSnapshot", "invalidSnapshot", "A pinned revision is required");
    }
    if (!Number.isInteger(historyPosition) || historyPosition < 0) {
      return unsupportedFailure(
        "invalidSnapshot",
        "invalidSnapshot",
        "historyPosition must be a non-negative integer",
      );
    }
    const snapshot = this._snapshotFor(revision);
    if (snapshot === undefined) {
      return staleFailure(
        "revision",
        "unknownRevision",
        `Unknown pinned revision ${revision}`,
      );
    }
    return {
      revision,
      historyPosition,
      snapshot,
      bindings,
      nodeRevisions: options.nodeRevisions ?? {},
      authority: options.authority ?? "backend-query-spec",
      variableStack: [],
    };
  }

  private _resolved(
    refs: readonly QueryPersistentRef[],
    state: EngineState,
    extras?: QueryExtras,
  ): InternalResolved {
    return {
      status: "resolved",
      refs: [...refs],
      revision: state.revision,
      ...(extras === undefined ? {} : { extras }),
    };
  }

  private _mixedRevisionFailure(
    childRevision: OutputRevisionId,
    stateRevision: OutputRevisionId,
  ): InternalFailure {
    return staleFailure(
      "revision",
      "mixedRevision",
      `Child resolved at ${childRevision}, not the pinned revision ${stateRevision}`,
      undefined,
      { childRevision, revision: stateRevision },
    );
  }

  private _finalize(
    internal: InternalResult,
    state: EngineState,
    options: QueryEvaluateOptions,
    digest: string,
  ): QueryEngineEvaluation {
    if (isFailure(internal)) {
      return this._failureEvaluation(internal, state.revision, digest);
    }
    const revision = internal.revision;
    const refs = dedupeRefs(internal.refs);

    const wrongRevision = refs.find((ref) => ref.scope.versionId !== revision);
    if (wrongRevision !== undefined) {
      return this._failureEvaluation(
        staleFailure(
          "revision",
          "mixedRevision",
          `Ref ${refDisplay(wrongRevision)} is not at pinned revision ${revision}`,
        ),
        revision,
        digest,
      );
    }

    const range = selectionRange(options);
    if (range === undefined) {
      return this._failureEvaluation(
        unsupportedFailure("invalidRange", "invalidRange", "Invalid selection cardinality"),
        revision,
        digest,
      );
    }
    const { min, max } = range;

    if (options.single === true && refs.length > 1) {
      const singleCardinality: QueryCardinality = {
        count: refs.length,
        min,
        max,
        ok: false,
        code: "tooMany",
      };
      const resolution: QueryResolution = {
        status: "ambiguous",
        reason: "multipleMatches",
        diagnostics: [
          diagnostic(
            "multipleMatches",
            `Single-target query matched ${refs.length} refs`,
            undefined,
            { candidates: refs.map(refDisplay) },
          ),
        ],
        candidates: refs,
      };
      return {
        resolution,
        cardinality: singleCardinality,
        resolutionDigest: digest,
        revision,
        domain: domainForRefs(refs),
        ...(internal.extras ?? {}),
      };
    }

    const cardinality = cardinalityFor(refs.length, min, max);
    return {
      resolution: { status: "resolved", refs, diagnostics: [] },
      cardinality,
      resolutionDigest: digest,
      revision,
      domain: domainForRefs(refs),
      ...(internal.extras ?? {}),
    };
  }

  private _failureEvaluation(
    failure: InternalFailure,
    revision: OutputRevisionId,
    digest: string,
  ): QueryEngineEvaluation {
    const count = failure.candidates?.length ?? 0;
    const cardinality: QueryCardinality = {
      count,
      min: 0,
      max: null,
      ok: false,
    };
    let resolution: QueryResolution;
    switch (failure.status) {
      case "stale":
        resolution = {
          status: "stale",
          reason: failure.reason === "missing" ? "missing" : "revision",
          diagnostics: failure.diagnostics,
        };
        break;
      case "ambiguous":
        resolution = {
          status: "ambiguous",
          reason: "multipleMatches",
          diagnostics: failure.diagnostics,
          ...(failure.candidates === undefined ? {} : { candidates: failure.candidates }),
        };
        break;
      case "unsupported":
        resolution = {
          status: "unsupported",
          reason: failure.reason,
          diagnostics: failure.diagnostics,
        };
        break;
    }
    const domainFromCandidates = failure.candidates === undefined
      ? undefined
      : domainForRefs(failure.candidates);
    return {
      resolution,
      cardinality,
      resolutionDigest: digest,
      revision,
      ...(domainFromCandidates === undefined ? {} : { domain: domainFromCandidates }),
    };
  }

  private _orderedFailure(
    failure: InternalFailure,
    revision: OutputRevisionId,
    digest: string,
  ): OrderedQueryEvaluation {
    const evaluation = this._failureEvaluation(failure, revision, digest);
    return {
      resolution: evaluation.resolution,
      cardinality: evaluation.cardinality,
      resolutionDigest: evaluation.resolutionDigest,
      revision: evaluation.revision,
      ordered: false,
      groups: {},
      ...(evaluation.domain === undefined ? {} : { domain: evaluation.domain }),
    };
  }

  private _checkCompiled(
    value: CompiledQuery | undefined,
    spec: QuerySpec,
    revision: OutputRevisionId,
  ): CompiledCheck {
    if (value === undefined) return { ok: true };
    let compiled: CompiledQuery;
    try {
      compiled = parseCompiledQuery(value);
    } catch (error) {
      const failure = failureFromError(error, "compiled");
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    if (compiled.resolverVersion !== QUERY_ENGINE_RESOLVER_VERSION) {
      const failure = unsupportedFailure(
        "resolverVersion",
        "resolverVersion",
        `Compiled resolverVersion ${compiled.resolverVersion} does not match ${QUERY_ENGINE_RESOLVER_VERSION}`,
      );
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    let expectedHash: string;
    try {
      expectedHash = queryHashFor(spec);
    } catch (error) {
      const failure = failureFromError(error, "spec");
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    if (compiled.queryHash !== expectedHash) {
      const failure = staleFailure(
        "revision",
        "staleCompiledQuery",
        "Compiled queryHash does not match the persisted QuerySpec",
        "compiled.queryHash",
      );
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    if (compiled.configContextId !== this.context.scope.configContextId) {
      const failure = unsupportedFailure(
        "invalidCompiledQuery",
        "invalidCompiledQuery",
        "Compiled configContextId must match the evaluation scope",
      );
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    if (compiled.refs.some((ref) => ref.scope.versionId !== revision)) {
      const failure = staleFailure(
        "revision",
        "staleCompiledQuery",
        `Compiled refs are not pinned to ${revision}`,
        "compiled.refs",
      );
      return {
        ok: false,
        failure: this._failureEvaluation(failure, revision, errorDigest(failure, revision)),
      };
    }
    return { ok: true, compiled };
  }

  private _bindingsForSpec(
    spec: QuerySpec,
    bindings: readonly ResolvedAnchorBinding[],
  ): ResolvedAnchorBinding[] {
    try {
      const anchors = new Set(
        describeQuerySpec(spec)
          .filter((node) => node.anchor === "MS")
          .map((node) => node.nodeId),
      );
      return bindings.filter((binding) => anchors.has(binding.nodeId));
    } catch {
      // Let evaluate() surface the structural error with its own diagnostic.
      return [...bindings];
    }
  }
}

function resolutionToFailure(resolution: QueryResolution): InternalFailure {
  switch (resolution.status) {
    case "resolved":
      return {
        status: "unsupported",
        reason: "resolvedItemFailed",
        diagnostics: [diagnostic("orderedItemFailed", "Resolved item failed cardinality")],
      };
    case "stale":
      return {
        status: "stale",
        reason: resolution.reason,
        diagnostics: resolution.diagnostics,
      };
    case "ambiguous":
      return {
        status: "ambiguous",
        reason: "multipleMatches",
        diagnostics: resolution.diagnostics,
        ...(resolution.candidates === undefined ? {} : { candidates: resolution.candidates }),
      };
    case "unsupported":
      return {
        status: "unsupported",
        reason: resolution.reason,
        diagnostics: resolution.diagnostics,
      };
  }
}
