/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Read-only decode of legacy stored identity shapes (X-41 compatibility).
 *
 * Every `Legacy*` shape is an explicit legacy/migration input. None is
 * assignable to the canonical `PersistentRef` or to `UnpinnedPersistentRef`,
 * and `classifyLegacyRef` never allocates, writes,
 * migrates or resolves geometry. It fails closed unless verified provenance
 * proves the reference was captured against the current identity set without a
 * destructive edit.
 */

import {
  isNonEmptyString,
  isNonNegativeInteger,
  isOpaquePersistentId,
  isRecord,
  type StableId,
} from "./identity.js";
import type {
  ResolutionDiagnostic,
  UnpinnedPersistentRef,
} from "./unpinned-identity.js";

/**
 * Legacy BIS body handle. `bodyKey` is an ECInstanceId and is read-only legacy.
 * Never assignable to `UnpinnedPersistentRef`; migrate through `classifyLegacyRef` or
 * require reselection.
 */
export interface LegacyBodyRef {
  readonly kind: "legacyBody";
  readonly bodyKey: string;
}

/** Legacy area-rank region reference. Never an identity. */
export interface LegacyRegionRef {
  readonly kind: "legacyRegion";
  readonly sketchId: string;
  readonly regionIndex: number;
  readonly sketchRevision?: number;
}

/** Legacy per-sketch local integer id (`max(id)+1`, reusable after deletion). */
export interface LegacySketchEntityRef {
  readonly kind: "legacySketchEntity";
  readonly sketchId: string;
  readonly localId: number;
}

/** Legacy bare `{nodeId, entityId}` topology handle with its storage body handle. */
export interface LegacyTopologyRef {
  readonly kind: "legacyTopology";
  readonly bodyKey: string;
  readonly nodeId: number;
  readonly entityId: number;
}

/**
 * Legacy bare `LubanTopologyId {nodeId, entityId}` exactly as the RPC carries
 * it. It has no body scope, so it can never be mapped; the caller must first
 * recover a `bodyKey` and reselect.
 */
export interface LegacyLubanTopologyIdRef {
  readonly kind: "legacyLubanTopologyId";
  readonly nodeId: number;
  readonly entityId: number;
}

/** Legacy `FilletEdgeRef` handle (`bodyKey` + bare topology tuple). */
export interface LegacyFilletEdgeRef {
  readonly kind: "legacyFilletEdge";
  readonly bodyKey: string;
  readonly nodeId: number;
  readonly entityId: number;
}

/**
 * Legacy explicit `LubanCAD.Feature.stableId` (1.0.3). It is a migration
 * source only: it must map uniquely to a `FeatureInstanceId` record.
 */
export interface LegacyFeatureStableIdRef {
  readonly kind: "legacyFeatureStableId";
  readonly featureElementKey: string;
  readonly stableId: string;
}

/**
 * Legacy 1.0.2 feature with no explicit stableId, only a BIS FederationGuid.
 * Migration requires unique provenance plus a non-destructive edit proof.
 */
export interface LegacyFeatureFederationGuidRef {
  readonly kind: "legacyFeatureFederationGuid";
  readonly featureElementKey: string;
  readonly federationGuid: string;
}

/**
 * Legacy `FeatureTreeEntry.id` (tree row id). It is never identity evidence;
 * classification always fails closed even when provenance is supplied.
 */
export interface LegacyFeatureTreeIdRef {
  readonly kind: "legacyFeatureTreeId";
  readonly featureTreeId: string;
}

/**
 * Every legacy identity shape. These are explicit read-only migration inputs;
 * none is assignable to `UnpinnedPersistentRef` and none is a new-write identity.
 */
export type LegacyRef =
  | LegacyBodyRef
  | LegacyRegionRef
  | LegacySketchEntityRef
  | LegacyTopologyRef
  | LegacyLubanTopologyIdRef
  | LegacyFilletEdgeRef
  | LegacyFeatureStableIdRef
  | LegacyFeatureFederationGuidRef
  | LegacyFeatureTreeIdRef;

export type LegacyRefKind = LegacyRef["kind"];

/**
 * Provenance sources that may testify about identity continuity.
 *
 * - `oplog`, `history-snapshot`, `naming-ledger`: verified evidence.
 * - `current-inventory`: explicitly **not** identity evidence. It only proves
 *   that a key is unique in the current state, which cannot distinguish a
 *   deleted-and-recreated local ID or a reordered area index.
 * - `none`: no evidence; fail-closed.
 */
export type VerifiedLegacyProvenanceSource = "oplog" | "history-snapshot" | "naming-ledger";

export type LegacyProvenanceSource =
  | VerifiedLegacyProvenanceSource
  | "current-inventory"
  | "none";

export interface LegacyMappingEvidence {
  readonly stableId: StableId;
  readonly unique: boolean;
  /**
   * `provenance` when the mapping was derived from immutable history;
   * `current-inventory` when it was guessed from today's unique key. The
   * latter is rejected.
   */
  readonly basis: "provenance" | "current-inventory";
  readonly signature?: string;
  readonly evidenceHash?: string;
}

/**
 * Provenance supplied by MS (and, at most, evidence maps produced by GS).
 * `destructiveEditSinceReference` must be explicitly `false` to migrate;
 * `undefined` is not proof and fails closed.
 */
export interface LegacyRefProvenance {
  readonly source: LegacyProvenanceSource;
  /** Revision at which the legacy reference was authored. */
  readonly referenceRevision?: number;
  /** Revision against which migration is being evaluated. */
  readonly currentRevision?: number;
  /** Must be explicitly false (verified no destructive edit) to migrate. */
  readonly destructiveEditSinceReference?: boolean;
  readonly mapping?: LegacyMappingEvidence;
  readonly evidenceHash?: string;
}

export type LegacyUnresolvedReason =
  | "invalid-legacy-ref"
  | "unsupported-legacy-kind"
  | "missing-provenance"
  | "unverified-provenance"
  | "current-unique-id-not-identity"
  | "missing-revision-evidence"
  | "destructive-edit"
  | "missing-non-destructive-proof"
  | "revision-evidence-mismatch"
  | "revision-changed-for-positional-reference"
  | "missing-mapping"
  | "ambiguous-mapping"
  | "non-provenance-mapping"
  | "feature-tree-id-not-identity"
  | "missing-legacy-body-key";

export type LegacyClassification =
  | {
      readonly status: "migrated";
      readonly legacyKind: LegacyRefKind;
      readonly stableId: StableId;
      readonly provenanceSource: VerifiedLegacyProvenanceSource;
      readonly evidenceHash?: string;
    }
  | {
      readonly status: "legacy-unresolved";
      readonly reason: LegacyUnresolvedReason;
      readonly legacyKind?: LegacyRefKind;
      readonly diagnostics: readonly ResolutionDiagnostic[];
    };

const VERIFIED_LEGACY_SOURCES: readonly VerifiedLegacyProvenanceSource[] = Object.freeze([
  "oplog",
  "history-snapshot",
  "naming-ledger",
]);

function isVerifiedLegacySource(value: unknown): value is VerifiedLegacyProvenanceSource {
  return VERIFIED_LEGACY_SOURCES.includes(value as VerifiedLegacyProvenanceSource);
}

function parseLegacyRef(value: unknown): LegacyRef | undefined {
  if (!isRecord(value) || typeof value.kind !== "string") return undefined;

  switch (value.kind) {
    case "legacyBody":
      return isNonEmptyString(value.bodyKey)
        ? { kind: "legacyBody", bodyKey: value.bodyKey }
        : undefined;

    case "legacyRegion": {
      if (!isNonEmptyString(value.sketchId) || !isNonNegativeInteger(value.regionIndex)) {
        return undefined;
      }
      const sketchRevision = value.sketchRevision;
      if (sketchRevision === undefined) {
        return {
          kind: "legacyRegion",
          sketchId: value.sketchId,
          regionIndex: value.regionIndex,
        };
      }
      if (!isNonNegativeInteger(sketchRevision)) {
        return undefined;
      }
      return {
        kind: "legacyRegion",
        sketchId: value.sketchId,
        regionIndex: value.regionIndex,
        sketchRevision,
      };
    }

    case "legacySketchEntity":
      return isNonEmptyString(value.sketchId) && isNonNegativeInteger(value.localId)
        ? { kind: "legacySketchEntity", sketchId: value.sketchId, localId: value.localId }
        : undefined;

    case "legacyTopology":
      return isNonEmptyString(value.bodyKey) &&
        isNonNegativeInteger(value.nodeId) &&
        isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyTopology",
            bodyKey: value.bodyKey,
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyLubanTopologyId":
      return isNonNegativeInteger(value.nodeId) && isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyLubanTopologyId",
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyFilletEdge":
      return isNonEmptyString(value.bodyKey) &&
        isNonNegativeInteger(value.nodeId) &&
        isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyFilletEdge",
            bodyKey: value.bodyKey,
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyFeatureStableId":
      return isNonEmptyString(value.featureElementKey) && isNonEmptyString(value.stableId)
        ? {
            kind: "legacyFeatureStableId",
            featureElementKey: value.featureElementKey,
            stableId: value.stableId,
          }
        : undefined;

    case "legacyFeatureFederationGuid":
      return isNonEmptyString(value.featureElementKey) && isNonEmptyString(value.federationGuid)
        ? {
            kind: "legacyFeatureFederationGuid",
            featureElementKey: value.featureElementKey,
            federationGuid: value.federationGuid,
          }
        : undefined;

    case "legacyFeatureTreeId":
      return isNonEmptyString(value.featureTreeId)
        ? { kind: "legacyFeatureTreeId", featureTreeId: value.featureTreeId }
        : undefined;

    default:
      return undefined;
  }
}

function isKnownLegacyKind(value: Record<string, unknown>): value is { kind: LegacyRefKind } {
  return (
    value.kind === "legacyBody" ||
    value.kind === "legacyRegion" ||
    value.kind === "legacySketchEntity" ||
    value.kind === "legacyTopology" ||
    value.kind === "legacyLubanTopologyId" ||
    value.kind === "legacyFilletEdge" ||
    value.kind === "legacyFeatureStableId" ||
    value.kind === "legacyFeatureFederationGuid" ||
    value.kind === "legacyFeatureTreeId"
  );
}

function unresolvedLegacy(
  reason: LegacyUnresolvedReason,
  message: string,
  legacyKind?: LegacyRefKind,
): LegacyClassification {
  const result: {
    status: "legacy-unresolved";
    reason: LegacyUnresolvedReason;
    legacyKind?: LegacyRefKind;
    diagnostics: readonly ResolutionDiagnostic[];
  } = {
    status: "legacy-unresolved",
    reason,
    diagnostics: [
      {
        code: "NAME_LEGACY_UNRESOLVED",
        message,
        details: { reason, ...(legacyKind === undefined ? {} : { legacyKind }) },
      },
    ],
  };
  if (legacyKind !== undefined) result.legacyKind = legacyKind;
  return result;
}

/**
 * Pure, fail-closed classifier for legacy references (redteam N-1 / Q-1).
 *
 * Migration is allowed only when **all** of the following hold:
 * 1. the legacy ref parses;
 * 2. provenance comes from `oplog`, `history-snapshot` or `naming-ledger`
 *    (`current-inventory` / `none` / unknown are rejected);
 * 3. `destructiveEditSinceReference === false` (explicit proof, not absence);
 * 4. both reference and current revisions are present;
 * 5. for positional legacy refs (`legacyRegion` area rank) the reference and
 *    current revisions are identical, so an area reorder cannot slip through;
 * 6. a mapping exists, is unique, and was derived from provenance (not from
 *    today's unique key).
 *
 * `classifyLegacyRef` never allocates, writes or resolves. On any doubt it
 * returns `legacy-unresolved`; callers must require reselection.
 */
export function classifyLegacyRef(
  ref: unknown,
  provenance?: LegacyRefProvenance | null,
): LegacyClassification {
  if (!isRecord(ref) || !isKnownLegacyKind(ref)) {
    if (isRecord(ref) && typeof ref.kind === "string") {
      return unresolvedLegacy(
        "unsupported-legacy-kind",
        `unsupported legacy reference kind "${ref.kind}"`,
      );
    }
    return unresolvedLegacy(
      "invalid-legacy-ref",
      "legacy reference is malformed; reselect is required",
    );
  }

  const legacyKind = ref.kind;
  const parsed = parseLegacyRef(ref);
  if (parsed === undefined) {
    return unresolvedLegacy(
      "invalid-legacy-ref",
      `malformed ${legacyKind} legacy reference; reselect is required`,
      legacyKind,
    );
  }

  // These legacy shapes are never identity evidence, even with provenance:
  // a tree row id is a UI position and a bare topology tuple has no body
  // scope. Reject before the generic provenance path so callers cannot
  // accidentally "upgrade" them.
  if (parsed.kind === "legacyFeatureTreeId") {
    return unresolvedLegacy(
      "feature-tree-id-not-identity",
      "FeatureTreeEntry.id is a tree row id, never identity evidence; reselect is required",
      legacyKind,
    );
  }
  if (parsed.kind === "legacyLubanTopologyId") {
    return unresolvedLegacy(
      "missing-legacy-body-key",
      "a bare {nodeId,entityId} topology handle has no body scope; reselect is required",
      legacyKind,
    );
  }

  if (provenance === undefined || provenance === null || !isRecord(provenance)) {
    return unresolvedLegacy(
      "missing-provenance",
      "no provenance was supplied; legacy migration fails closed",
      legacyKind,
    );
  }

  if (provenance.source === "current-inventory") {
    return unresolvedLegacy(
      "current-unique-id-not-identity",
      "current-inventory uniqueness is not identity evidence; reselect is required",
      legacyKind,
    );
  }

  if (!isVerifiedLegacySource(provenance.source)) {
    return unresolvedLegacy(
      "unverified-provenance",
      `provenance source "${String(provenance.source)}" is not verified history`,
      legacyKind,
    );
  }

  if (provenance.destructiveEditSinceReference === true) {
    return unresolvedLegacy(
      "destructive-edit",
      "a destructive edit occurred since the legacy reference was captured",
      legacyKind,
    );
  }
  if (provenance.destructiveEditSinceReference !== false) {
    return unresolvedLegacy(
      "missing-non-destructive-proof",
      "provenance must explicitly certify destructiveEditSinceReference=false",
      legacyKind,
    );
  }

  if (
    !isNonNegativeInteger(provenance.referenceRevision) ||
    !isNonNegativeInteger(provenance.currentRevision)
  ) {
    return unresolvedLegacy(
      "missing-revision-evidence",
      "referenceRevision and currentRevision must both be recorded",
      legacyKind,
    );
  }

  // A positional legacy key (area-descending region rank) is only meaningful at
  // the exact revision where it was captured. Any revision change may flip the
  // area order even without an explicit destructive flag.
  if (parsed.kind === "legacyRegion") {
    if (
      parsed.sketchRevision !== undefined &&
      parsed.sketchRevision !== provenance.referenceRevision
    ) {
      return unresolvedLegacy(
        "revision-evidence-mismatch",
        "the region reference revision does not match the provenance revision",
        legacyKind,
      );
    }
    if (provenance.referenceRevision !== provenance.currentRevision) {
      return unresolvedLegacy(
        "revision-changed-for-positional-reference",
        "region area index cannot migrate across revisions; reselect is required",
        legacyKind,
      );
    }
  }

  const mapping = provenance.mapping;
  if (mapping === undefined || mapping === null || !isRecord(mapping)) {
    return unresolvedLegacy(
      "missing-mapping",
      "no provenance-derived stable ID mapping was supplied",
      legacyKind,
    );
  }
  if (mapping.unique !== true || !isOpaquePersistentId(mapping.stableId)) {
    return unresolvedLegacy(
      "ambiguous-mapping",
      "the legacy key does not map to exactly one opaque stable ID",
      legacyKind,
    );
  }
  if (mapping.basis !== "provenance") {
    return unresolvedLegacy(
      "non-provenance-mapping",
      "the mapping is not provenance-derived; current unique IDs are not identity",
      legacyKind,
    );
  }

  const evidenceHash =
    provenance.evidenceHash !== undefined ? provenance.evidenceHash : mapping.evidenceHash;
  return {
    status: "migrated",
    legacyKind,
    stableId: mapping.stableId,
    provenanceSource: provenance.source,
    ...(evidenceHash === undefined ? {} : { evidenceHash }),
  };
}

/**
 * Read-only alias of the historical ID-only union. New writes must use the
 * canonical `PersistentRef`; v1 refs are migration/read inputs only.
 */
export type LegacyPersistentRef = UnpinnedPersistentRef;
