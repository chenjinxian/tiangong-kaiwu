/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the interop / import-identity module (B-06d).
 *
 * These mirror the 15 executable cases in
 * `scripts/map-harness/corpus/interop/import-export.json` against the shared
 * reference model. They are pure unit tests: no RPC, backend, translator,
 * kernel, briefcase or live stack is involved, and no product capability is
 * claimed.
 */

import { describe, expect, it } from "vitest";
import {
  createTranslatorBackend,
  evaluateBrepQuery,
  type ExportRequest,
  ExportService,
  type ImportCommitRequest,
  type ImportCommitResult,
  ImportFeatureService,
  type ImportJobRunResult,
  type ImportJobSubmitResult,
  type ImportJobSubmitSpec,
  importLegacyInteropOutputRef,
  type ImportModelSnapshot,
  InteropContractError,
  interopDigestOf,
  type InteropExactness,
  type InteropImportOutput,
  InteropJobPlane,
  type InteropOutputRef,
  type InteropRefScope,
  type InteropRevisionState,
  type InteropSnapshotContext,
  type IoCapabilityFormat,
  IoRegistry,
  OutputRevisionStore,
  PlatformIdAllocator,
  platformIdPrefix,
  type TranslateRequest,
  type TranslateResult,
  type TranslationSourceEntity,
  type TranslatorBackend,
  validateArtifactProvenance,
  validateGeneratedIdentity,
  validateImportOutputProvenance,
  validateImportUndoAtomicity,
  validateInteropOutputRef,
  validateMaterializedOutputs,
  validateTranslateResult,
  validateTranslationBoundary,
} from "./interop.js";
import { OUTPUT_REVISION_MAX } from "./history-contract.js";
import type {
  ConfigContext,
  DocumentRef,
  DocumentToken,
  FeatureInstanceId,
  StableId,
  WorkspaceRef,
} from "./identity.js";

// =============================================================================
// Deterministic fixtures
// =============================================================================

const DOCUMENT_TOKEN = "doc-interop";
const WORKSPACE_ID = "tab-partstudio-1";

const sid = (value: string): StableId => value as StableId;
const documentToken = (value: string): DocumentToken => value as DocumentToken;
const featureInstanceId = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const DOCUMENT_REF: DocumentRef = { documentToken: documentToken(DOCUMENT_TOKEN) };
const WORKSPACE_REF: WorkspaceRef = { workspaceId: sid(WORKSPACE_ID), workspaceKind: "partStudio" };
const CONFIG_DEFAULT: ConfigContext = { mode: "default" };

function interopScope(changesetId = "cs-7"): InteropRefScope {
  return {
    documentRef: DOCUMENT_REF,
    workspaceRef: WORKSPACE_REF,
    versionRef: { kind: "pinned", changesetId },
    configContext: CONFIG_DEFAULT,
  };
}

function snapshotContext(options: {
  changesetId?: string;
  journalSeq?: number;
  sessionId?: string;
  branchId?: string;
} = {}): InteropSnapshotContext {
  const changesetId = options.changesetId ?? "cs-7";
  return {
    ...interopScope(changesetId),
    changesetId,
    journalSeq: options.journalSeq ?? 7,
    sessionId: options.sessionId ?? "session-interop",
    branchId: options.branchId ?? "branch-main",
  };
}

const SNAPSHOT_7 = snapshotContext();
const SNAPSHOT_8 = snapshotContext({ changesetId: "cs-8", journalSeq: 8 });

const SOURCE_HASH_A = interopDigestOf({ source: "interop-source-a", revision: "SRC-REV-1" });
const SOURCE_HASH_B = interopDigestOf({ source: "interop-source-b", revision: "SRC-REV-2" });
const SOURCE_HASH_C = interopDigestOf({ source: "interop-source-c", revision: "SRC-REV-3" });
const SOURCE_HASH_IDS = interopDigestOf({ source: "interop-source-ids", revision: "SRC-REV-IDS" });
const SOURCE_HASH_MESH = interopDigestOf({ source: "interop-source-mesh", revision: "SRC-REV-MESH" });
const SOURCE_HASH_ORIGIN = interopDigestOf({ source: "interop-source-origin", revision: "SRC-REV-ORIGIN" });
const SOURCE_HASH_PROV = interopDigestOf({ source: "interop-source-prov", revision: "SRC-REV-PROV" });
const SOURCE_HASH_RM1 = interopDigestOf({ source: "interop-source-rm1", revision: "SRC-REV-RM1" });
const SOURCE_HASH_RM2 = interopDigestOf({ source: "interop-source-rm2", revision: "SRC-REV-RM2" });
const SOURCE_HASH_JOB = interopDigestOf({ source: "interop-source-job", revision: "SRC-REV-JOB" });
const SOURCE_HASH_LATE = interopDigestOf({ source: "interop-source-late", revision: "SRC-REV-LATE" });

const BACKEND_FORMATS: IoCapabilityFormat[] = [
  { format: "synthetic-exact-v1", directions: ["import", "export"], exactness: "exact" },
  { format: "synthetic-mesh-v1", directions: ["import", "export"], exactness: "mesh" },
  { format: "synthetic-export-v1", directions: ["export"], exactness: "mesh" },
];

function translatorEnvelope(
  backendVersion = "1.0.0",
  backendId = "synthetic-translator",
): TranslateResult["translator"] {
  return { backendId, backendVersion, spiVersion: "io-spi-1" };
}

function exactTranslation(options: {
  keys?: string[];
  sourceRevision?: string;
  sourceHash?: string;
  backendVersion?: string;
  workUnits?: number;
  payloadTag?: string;
} = {}): TranslateResult {
  const keys = options.keys ?? ["SRC-BODY-A", "SRC-BODY-B"];
  const sourceRevision = options.sourceRevision ?? "SRC-REV-1";
  const sourceHash = options.sourceHash ?? SOURCE_HASH_A;
  const backendVersion = options.backendVersion ?? "1.0.0";
  const workUnits = options.workUnits ?? 3;
  const payloadTag = options.payloadTag ?? "brep/synthetic-exact-v1";
  return {
    status: "succeeded",
    exactness: "exact",
    sourceRevision,
    sourceHash,
    sourceEntities: keys.map((key, index) => ({
      sourceEntityKey: key,
      sourceEntityKind: "body",
      geometryKind: "solid",
      payloadTag,
      payload: { kind: "brep", encoding: "synthetic-exact-v1", ordinal: index },
      sourceLineage: [{ sourceEntityKey: key, sourceRevision, ordinal: index }],
    })),
    sourceLineage: [],
    resultArtifacts: [{
      locator: interopDigestOf({
        kind: "translation-result",
        sourceRevision,
        sourceHash,
        keys,
        exactness: "exact",
      }),
    }],
    warnings: [],
    diagnostics: [],
    workUnits,
    translator: translatorEnvelope(backendVersion),
  };
}

function meshTranslation(options: {
  keys?: string[];
  sourceRevision?: string;
  sourceHash?: string;
  backendVersion?: string;
  workUnits?: number;
} = {}): TranslateResult {
  const keys = options.keys ?? ["SRC-MESH-A", "SRC-MESH-B"];
  const sourceRevision = options.sourceRevision ?? "SRC-REV-MESH";
  const sourceHash = options.sourceHash ?? SOURCE_HASH_MESH;
  const backendVersion = options.backendVersion ?? "1.0.0";
  const workUnits = options.workUnits ?? 3;
  const payloadTag = "mesh/synthetic-triangle-soup-v1";
  return {
    status: "succeeded",
    exactness: "mesh",
    sourceRevision,
    sourceHash,
    sourceEntities: keys.map((key, index) => ({
      sourceEntityKey: key,
      sourceEntityKind: "body",
      geometryKind: "mesh",
      payloadTag,
      payload: {
        kind: "mesh",
        encoding: "synthetic-triangle-soup",
        triangles: 24 + index,
        vertices: 12 + index,
        displayOnly: false,
      },
      sourceLineage: [{ sourceEntityKey: key, sourceRevision, ordinal: index }],
    })),
    sourceLineage: [],
    resultArtifacts: [{
      locator: interopDigestOf({
        kind: "translation-result",
        sourceRevision,
        sourceHash,
        keys,
        exactness: "mesh",
      }),
    }],
    warnings: [],
    diagnostics: [],
    workUnits,
    translator: translatorEnvelope(backendVersion),
  };
}

function failedTranslation(options: {
  sourceRevision?: string;
  sourceHash?: string;
  workUnits?: number;
} = {}): TranslateResult {
  const sourceRevision = options.sourceRevision ?? "SRC-REV-FAIL";
  const sourceHash = options.sourceHash ?? SOURCE_HASH_JOB;
  const workUnits = options.workUnits ?? 1;
  return {
    status: "failed",
    exactness: "exact",
    sourceRevision,
    sourceHash,
    sourceEntities: [],
    sourceLineage: [],
    resultArtifacts: [{
      locator: interopDigestOf({ kind: "partial-translation", sourceRevision, sourceHash }),
    }],
    warnings: [],
    diagnostics: ["translator failed after producing an intermediate artifact"],
    workUnits,
    translator: translatorEnvelope(),
  };
}

function makeBackend(options: {
  backendId?: string;
  backendVersion?: string;
  formats?: IoCapabilityFormat[];
  translationFactory: (request: TranslateRequest) => TranslateResult;
}): TranslatorBackend {
  const backendId = options.backendId ?? "synthetic-translator";
  const backendVersion = options.backendVersion ?? "1.0.0";
  return createTranslatorBackend({
    backendId,
    backendVersion,
    formats: options.formats ?? BACKEND_FORMATS,
    translate(request, context) {
      const result = options.translationFactory(request);
      const workUnits = Number.isSafeInteger(result.workUnits) ? result.workUnits : 1;
      if (result.status === "succeeded") {
        for (let index = 0; index < workUnits; index += 1) context?.heartbeat();
      }
      return {
        ...result,
        workUnits,
        translator: result.translator ?? translatorEnvelope(backendVersion, backendId),
      };
    },
  });
}

interface Harness {
  registry: IoRegistry;
  importer: ImportFeatureService;
  naming: PlatformIdAllocator;
  revisions: OutputRevisionStore;
  exporter: ExportService;
  plane: InteropJobPlane;
}

function makeHarness(options: {
  documentToken?: string;
  quota?: { maxSourceBytes: number; maxWorkUnits: number };
  deployment?: { translationPlacement?: string; translationPlane?: string; msEventLoopBlocking?: boolean; synchronousInMs?: boolean };
  backendId?: string;
  backendVersion?: string;
  formats?: IoCapabilityFormat[];
  translationFactory?: (request: TranslateRequest) => TranslateResult;
} = {}): Harness {
  const documentTokenValue = options.documentToken ?? DOCUMENT_TOKEN;
  const backendVersion = options.backendVersion ?? "1.0.0";
  const registry = new IoRegistry();
  const translationFactory = options.translationFactory ?? ((request: TranslateRequest) =>
    exactTranslation({
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      backendVersion,
      workUnits: 4,
    }));
  registry.register(makeBackend({
    backendId: options.backendId ?? "synthetic-translator",
    backendVersion,
    formats: options.formats ?? BACKEND_FORMATS,
    translationFactory,
  }));
  const importer = new ImportFeatureService({ documentToken: documentTokenValue });
  const revisions = new OutputRevisionStore();
  const exporter = new ExportService({ registry, revisions });
  const plane = new InteropJobPlane({
    registry,
    quota: options.quota,
    deployment: options.deployment,
  });
  return { registry, importer, naming: importer.naming, revisions, exporter, plane };
}

function commit(
  harness: Harness,
  translation: TranslateResult,
  overrides: Partial<ImportCommitRequest> = {},
): ImportCommitResult {
  return harness.importer.commitImport({
    translation,
    sourceHash: translation.sourceHash ?? SOURCE_HASH_A,
    sourceArtifactRef: "artifact-src-1",
    format: "synthetic-exact-v1",
    ...overrides,
  });
}

function submitImportJob(
  harness: Harness,
  options: Partial<Omit<ImportJobSubmitSpec, "sourceArtifact">> & {
    sourceArtifact?: ImportJobSubmitSpec["sourceArtifact"];
    sourceHash?: string;
    byteLength?: number;
    sourceArtifactId?: string;
  } = {},
): ImportJobSubmitResult {
  const { sourceArtifact, sourceHash, byteLength, sourceArtifactId, ...rest } = options;
  return harness.plane.submit({
    idempotencyKey: "import-idem-1",
    actor: "actor-import",
    tenant: "tenant-a",
    format: "synthetic-exact-v1",
    sourceRevision: "SRC-REV-1",
    sourceArtifact: sourceArtifact ?? {
      artifactId: sourceArtifactId ?? "artifact-src-1",
      sourceHash: sourceHash ?? SOURCE_HASH_A,
      byteLength: byteLength ?? 4096,
    },
    targetWorkspaceRef: WORKSPACE_REF,
    unitPolicy: { unitSystem: "mm" },
    coordinatePolicy: { mode: "as-authored" },
    assemblyPolicy: { mode: "preserve" },
    ...rest,
  });
}

function runImportJob(harness: Harness, jobId: string): ImportJobRunResult {
  return harness.plane.run(jobId);
}

function outputRef(
  featureId = "feature-native-export",
  portId = "body",
  outputRevision = "7",
  changesetId = "cs-7",
): InteropOutputRef {
  return {
    scope: interopScope(changesetId),
    featureId: featureInstanceId(featureId),
    portId,
    outputRevision,
    outputKind: "body",
  };
}

function seedRevision(
  store: OutputRevisionStore,
  options: {
    ref: InteropOutputRef;
    state?: InteropRevisionState;
    artifact?: string;
    snapshot?: InteropSnapshotContext;
    geometryKind?: InteropImportOutput["geometryKind"];
    exactness?: InteropExactness;
    payloadTag?: string;
  },
): void {
  const state = options.state ?? "valid";
  store.putRevision({
    outputRef: options.ref,
    state,
    artifactLocator: options.artifact ?? interopDigestOf({ artifact: options.ref, state }),
    snapshotContext: options.snapshot ?? SNAPSHOT_7,
    geometryKind: options.geometryKind ?? "solid",
    exactness: options.exactness ?? "exact",
    payloadTag: options.payloadTag ?? "brep/synthetic-exact-v1",
    provenance: { origin: "feature-op" },
  });
}

function exportRequest(options: {
  refs: InteropOutputRef[];
  snapshot?: InteropSnapshotContext;
  format?: string;
  idempotencyKey?: string;
  fallbackPolicy?: string;
  actor?: string;
  tenant?: string;
}): ExportRequest {
  return {
    sourceOutputRefs: options.refs,
    snapshotContext: clone(options.snapshot ?? SNAPSHOT_7),
    format: options.format ?? "synthetic-export-v1",
    targetDocumentRef: DOCUMENT_REF,
    actor: options.actor ?? "actor-export",
    tenant: options.tenant ?? "tenant-a",
    idempotencyKey: options.idempotencyKey ?? "export-idem-1",
    ...(options.fallbackPolicy === undefined ? {} : { fallbackPolicy: options.fallbackPolicy }),
  };
}

function catchInteropError(fn: () => unknown): InteropContractError {
  try {
    fn();
  } catch (error) {
    if (error instanceof InteropContractError) return error;
    throw error;
  }
  throw new Error("expected an InteropContractError");
}

function expectCode(fn: () => unknown, code: string): InteropContractError {
  const error = catchInteropError(fn);
  expect(error.code).toBe(code);
  return error;
}

// =============================================================================
// interop-import-undo
// =============================================================================

describe("interop-import-undo", () => {
  it("removes feature, generated outputs and provenance as one atomic undo group", () => {
    const harness = makeHarness();
    const first = commit(harness, exactTranslation({ keys: ["SRC-A1"] }));
    const second = commit(harness, exactTranslation({
      keys: ["SRC-B1"],
      sourceRevision: "SRC-REV-2",
      sourceHash: SOURCE_HASH_B,
    }));

    expect(harness.importer.featuresCount).toBe(2);
    expect(second.feature.historyPosition).toBe(2);
    const highWaterMark = harness.naming.highWaterMark;
    const secondIds = second.outputs.map((output) => output.platformId);

    const undone = harness.importer.undoImport(second.undoGroupId);
    expect(undone.status).toBe("undone");
    expect(undone.atomic?.ok).toBe(true);
    expect(undone.orphanedValidOutputs).toBe(0);
    expect(harness.importer.featuresCount).toBe(1);
    expect(harness.importer.getFeature(first.feature.featureId)).not.toBeNull();
    expect(
      harness.importer.listOutputs().filter((output) => output.featureId === second.feature.featureId),
    ).toHaveLength(0);
    expect(
      harness.importer.listOutputs().filter((output) => output.featureId === first.feature.featureId),
    ).toHaveLength(first.outputs.length);
    expect(harness.naming.highWaterMark).toBe(highWaterMark);
    for (const platformId of secondIds) {
      expect(harness.naming.getActive(platformId)).toBeNull();
    }

    const third = commit(harness, exactTranslation({
      keys: ["SRC-C1"],
      sourceRevision: "SRC-REV-3",
      sourceHash: SOURCE_HASH_C,
    }));
    expect(third.outputs.every((output) => !secondIds.includes(output.platformId))).toBe(true);
  });
});

// =============================================================================
// interop-import-partial-undo
// =============================================================================

describe("interop-import-partial-undo", () => {
  it("rejects feature-only, output-only and non-atomic undo with zero writes", () => {
    const harness = makeHarness();
    const imported = commit(harness, exactTranslation({ keys: ["SRC-U1", "SRC-U2"] }));
    const state = harness.importer.snapshotModel();
    const expected = {
      featureId: imported.feature.featureId,
      outputPlatformIds: imported.outputs.map((output) => output.platformId),
    };

    const featureWithoutOutputs: ImportModelSnapshot = {
      ...clone(state),
      outputs: state.outputs.filter((output) => output.featureId !== expected.featureId),
    };
    const outputsWithoutFeature: ImportModelSnapshot = {
      ...clone(state),
      features: state.features.filter((feature) => feature.featureId !== expected.featureId),
    };
    const featureOnly = validateImportUndoAtomicity(featureWithoutOutputs, expected);
    const outputsOnly = validateImportUndoAtomicity(outputsWithoutFeature, expected);
    expect(featureOnly.ok).toBe(false);
    expect(featureOnly.reason).toBe("feature-without-outputs");
    expect(outputsOnly.ok).toBe(false);
    expect(outputsOnly.reason).toBe("orphan-outputs");
    expect(validateImportUndoAtomicity(state, expected).ok).toBe(true);

    const rejected = harness.importer.undoImport(imported.undoGroupId, { mode: "geometry-only" });
    expect(rejected.status).toBe("rejected");
    expect(rejected.code).toBe("ERR_PARTIAL_UNDO");
    expect(rejected.writes).toBe(0);
    expect(harness.importer.snapshotModel()).toEqual(state);
    expect(harness.importer.featuresCount).toBe(1);
    expect(harness.importer.outputsCount).toBe(imported.outputs.length);
  });
});

// =============================================================================
// interop-import-rollback
// =============================================================================

describe("interop-import-rollback", () => {
  it("restores model and identity state exactly when evaluation fails", () => {
    const lateTranslation = exactTranslation({
      keys: ["SRC-LATE-A", "SRC-LATE-B"],
      sourceRevision: "SRC-REV-LATE",
      sourceHash: SOURCE_HASH_LATE,
      workUnits: 3,
    });
    lateTranslation.sourceEntities[1].sourceEntityKind = "voxel";
    const harness = makeHarness({ translationFactory: () => lateTranslation });
    const healthy = commit(harness, exactTranslation({
      keys: ["SRC-HEALTHY"],
      sourceRevision: "SRC-REV-1",
      sourceHash: SOURCE_HASH_A,
    }), { sourceArtifactRef: "artifact-healthy" });

    const beforeModel = harness.importer.snapshotModel();
    const beforeNaming = harness.naming.exportState();
    const beforeLastHealthy = harness.importer.lastHealthyHash;

    const submitted = submitImportJob(harness, {
      idempotencyKey: "rollback-eval",
      sourceRevision: "SRC-REV-LATE",
      sourceHash: SOURCE_HASH_LATE,
      sourceArtifact: { artifactId: "artifact-late", sourceHash: SOURCE_HASH_LATE, byteLength: 4096 },
    });
    const run = runImportJob(harness, submitted.job.jobId);
    expect(run.state).toBe("succeeded");
    expect(run.job?.resultCasLocators.length).toBeGreaterThan(0);

    const evaluationError = catchInteropError(() =>
      harness.importer.commitFromJobRun(run, {
        format: "synthetic-exact-v1",
        sourceHash: SOURCE_HASH_LATE,
        sourceArtifactRef: "artifact-late",
        sourceRevision: "SRC-REV-LATE",
      }));
    expect(evaluationError.code).toBe("ERR_IDENTITY");
    expect(harness.importer.snapshotModel()).toEqual(beforeModel);
    expect(harness.naming.exportState()).toEqual(beforeNaming);
    expect(harness.importer.lastHealthyHash).toBe(beforeLastHealthy);
    expect(harness.importer.featuresCount).toBe(1);
    expect(harness.importer.getFeature(healthy.feature.featureId)).not.toBeNull();
    expect(
      harness.importer.listOutputs().every(
        (output) => output.provenance.sourceRevision !== "SRC-REV-LATE",
      ),
    ).toBe(true);
  });

  it("never promotes failed translation artifacts into import evaluation", () => {
    const harness = makeHarness({ translationFactory: () => failedTranslation() });
    const submitted = submitImportJob(harness, {
      idempotencyKey: "rollback-translation",
      sourceRevision: "SRC-REV-FAIL",
      sourceHash: SOURCE_HASH_JOB,
    });
    const run = runImportJob(harness, submitted.job.jobId);
    expect(run.state).toBe("failed");
    expect(run.translation).toBeNull();
    expect(run.job?.resultCasLocators).toHaveLength(0);

    expectCode(() => harness.importer.commitFromJobRun(run, {
      format: "synthetic-exact-v1",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifactRef: "artifact-failed",
    }), "ERR_TRANSLATION_NOT_COMPLETE");
    expect(harness.importer.featuresCount).toBe(0);
    expect(harness.naming.listActive()).toHaveLength(0);
  });
});

// =============================================================================
// interop-origin-imported
// =============================================================================

describe("interop-origin-imported", () => {
  it("links every generated entity to the import feature, translator and source revision", () => {
    const harness = makeHarness();
    const translation = exactTranslation({
      keys: ["SRC-ORIGIN-A", "SRC-ORIGIN-B", "SRC-ORIGIN-C"],
      sourceRevision: "SRC-REV-ORIGIN",
      sourceHash: SOURCE_HASH_ORIGIN,
    });
    const imported = commit(harness, translation, {
      sourceHash: SOURCE_HASH_ORIGIN,
      sourceArtifactRef: "artifact-origin",
    });
    const feature = imported.feature;

    expect(feature.type).toBe("import");
    expect(feature.origin).toBe("imported");
    expect(feature.params.importRevision).toBe(1);
    expect(feature.params.translator.backendId).toBe("synthetic-translator");
    expect(feature.params.translator.spiVersion).toBe("io-spi-1");
    expect(feature.params.sourceRevision).toBe("SRC-REV-ORIGIN");
    expect(imported.outputs).toHaveLength(3);

    for (const output of imported.outputs) {
      expect(output.origin).toBe("imported");
      expect(output.provenance.origin).toBe("imported");
      expect(output.provenance.importFeatureId).toBe(feature.featureId);
      expect(output.provenance.importRevision).toBe(1);
      expect(output.provenance.translator.backendVersion).toBe("1.0.0");
      expect(output.provenance.sourceRevision).toBe("SRC-REV-ORIGIN");
      expect(output.provenance.sourceHash).toBe(SOURCE_HASH_ORIGIN);
      expect(
        translation.sourceEntities.some(
          (entity) => entity.sourceEntityKey === output.provenance.sourceEntityKey,
        ),
      ).toBe(true);
    }
    expect(validateImportOutputProvenance(imported.outputs, feature).ok).toBe(true);
  });
});

// =============================================================================
// interop-import-no-provenance
// =============================================================================

describe("interop-import-no-provenance", () => {
  it("rejects native-authored import results and detects missing lineage", () => {
    const harness = makeHarness();
    const translation = exactTranslation({ keys: ["SRC-NOPROV"], sourceHash: SOURCE_HASH_A });
    expectCode(() => harness.importer.commitImport({
      translation,
      sourceHash: SOURCE_HASH_A,
      sourceArtifactRef: "artifact-noprov",
      format: "synthetic-exact-v1",
      provenanceMode: "native",
    } as unknown as ImportCommitRequest), "ERR_IMPORT_PROVENANCE_REQUIRED");
    expect(harness.importer.featuresCount).toBe(0);
    expect(harness.importer.outputsCount).toBe(0);
    expect(harness.naming.listActive()).toHaveLength(0);

    const control = makeHarness();
    const valid = commit(control, exactTranslation({
      keys: ["SRC-PROV-A", "SRC-PROV-B"],
      sourceHash: SOURCE_HASH_PROV,
      sourceRevision: "SRC-REV-PROV",
    }), { sourceHash: SOURCE_HASH_PROV, sourceArtifactRef: "artifact-prov" });

    const tampered = clone(valid.outputs) as unknown as Array<Record<string, unknown>>;
    delete tampered[0].origin;
    (tampered[1].provenance as Record<string, unknown>).importFeatureId = "feature-somewhere-else";
    const validation = validateImportOutputProvenance(
      tampered as unknown as InteropImportOutput[],
      valid.feature,
    );
    expect(validation.ok).toBe(false);
    const codes = validation.failures.map((failure) => failure.code);
    expect(codes).toContain("ERR_IMPORT_PROVENANCE_REQUIRED");
    expect(codes).toContain("ERR_PROVENANCE_LINK_MISMATCH");
    expect(control.importer.listOutputs().every((output) => output.origin === "imported")).toBe(true);
  });
});

// =============================================================================
// interop-regenerated-ids
// =============================================================================

describe("interop-regenerated-ids", () => {
  it("mints fresh document-scoped IDs and keeps source IDs as provenance only", () => {
    const harness = makeHarness();
    const native = harness.naming.allocate({ entityKind: "body", origin: "native" });
    const collidingSourceId = native.platformId;
    const translation = exactTranslation({
      keys: [collidingSourceId, "external-source-body-2"],
      sourceRevision: "SRC-REV-IDS",
      sourceHash: SOURCE_HASH_IDS,
    });
    const imported = commit(harness, translation, {
      sourceHash: SOURCE_HASH_IDS,
      sourceArtifactRef: "artifact-ids",
    });
    const ids = imported.outputs.map((output) => output.platformId);
    const prefix = platformIdPrefix(DOCUMENT_TOKEN);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((platformId) => platformId.startsWith(prefix))).toBe(true);
    expect(ids.every((platformId) => platformId !== collidingSourceId && platformId !== "external-source-body-2")).toBe(true);
    expect(
      imported.outputs.every((output) => output.platformId !== output.provenance.sourceEntityKey),
    ).toBe(true);
    expect(
      imported.outputs.some((output) => output.provenance.sourceEntityKey === collidingSourceId),
    ).toBe(true);
    expect(validateGeneratedIdentity(imported.outputs, translation.sourceEntities, DOCUMENT_TOKEN).ok).toBe(true);

    const otherDocument = makeHarness({ documentToken: "doc-interop-other" });
    const otherImported = commit(otherDocument, exactTranslation({
      keys: [collidingSourceId, "external-source-body-2"],
      sourceRevision: "SRC-REV-IDS",
      sourceHash: SOURCE_HASH_IDS,
    }), { sourceHash: SOURCE_HASH_IDS, sourceArtifactRef: "artifact-ids" });
    expect(
      otherImported.outputs.every((output) => !ids.includes(output.platformId)),
    ).toBe(true);
  });
});

// =============================================================================
// interop-source-id-reuse
// =============================================================================

describe("interop-source-id-reuse", () => {
  it("rejects importing source identifiers as persistent target identities", () => {
    const harness = makeHarness();
    const translation = exactTranslation({ keys: ["source-id-a", "source-id-b"], sourceHash: SOURCE_HASH_A });
    expectCode(() => harness.importer.commitImport({
      translation,
      sourceHash: SOURCE_HASH_A,
      sourceArtifactRef: "artifact-ids",
      format: "synthetic-exact-v1",
      identityMode: "reuse-source",
    } as unknown as ImportCommitRequest), "ERR_SOURCE_IDENTITY_REUSE");
    expect(harness.importer.featuresCount).toBe(0);
    expect(harness.naming.listActive()).toHaveLength(0);

    const control = makeHarness();
    const valid = commit(control, exactTranslation({
      keys: ["source-id-c", "source-id-d"],
      sourceHash: SOURCE_HASH_IDS,
      sourceRevision: "SRC-REV-IDS",
    }), { sourceHash: SOURCE_HASH_IDS, sourceArtifactRef: "artifact-ids" });
    const tampered = clone(valid.outputs);
    tampered[0].platformId = translation.sourceEntities[0].sourceEntityKey;
    const validation = validateGeneratedIdentity(
      tampered,
      translation.sourceEntities,
      DOCUMENT_TOKEN,
    );
    expect(validation.ok).toBe(false);
    expect(validation.failures.map((failure) => failure.code)).toContain("ERR_SOURCE_IDENTITY_REUSE");
  });
});

// =============================================================================
// interop-reimport-remap
// =============================================================================

describe("interop-reimport-remap", () => {
  it("remaps only through the explicit old-to-new source-key map", () => {
    const harness = makeHarness();
    const rev1 = exactTranslation({
      keys: ["SRC-A", "SRC-B", "SRC-C"],
      sourceRevision: "SRC-REV-1",
      sourceHash: SOURCE_HASH_A,
      backendVersion: "1.0.0",
    });
    const imported = commit(harness, rev1, {
      sourceHash: SOURCE_HASH_A,
      sourceArtifactRef: "artifact-rev-1",
    });
    const idByKey = new Map(
      imported.outputs.map((output) => [output.provenance.sourceEntityKey, output.platformId]),
    );
    harness.importer.addDownstreamRef({ refId: "downstream-A", platformId: idByKey.get("SRC-A") });
    harness.importer.addDownstreamRef({ refId: "downstream-B", platformId: idByKey.get("SRC-B") });
    harness.importer.addDownstreamRef({ refId: "downstream-C", platformId: idByKey.get("SRC-C") });

    const rev2 = exactTranslation({
      keys: ["SRC-A", "SRC-B-RENAMED", "SRC-D"],
      sourceRevision: "SRC-REV-2",
      sourceHash: SOURCE_HASH_B,
      backendVersion: "2.0.0",
      workUnits: 4,
    });
    const remapped = harness.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_B,
      sourceArtifactRef: "artifact-rev-2",
      format: "synthetic-exact-v1",
      sourceKeyMap: [{ oldSourceKey: "SRC-B", newSourceKeys: ["SRC-B-RENAMED"] }],
      allowExplicitStale: true,
    });

    expect(remapped.status).toBe("committed");
    expect(remapped.importRevision).toBe(2);
    expect(remapped.oldRevisionRetained).toBe(true);
    const feature = harness.importer.getFeature(imported.feature.featureId);
    expect(feature).not.toBeNull();
    expect(feature?.revisions).toHaveLength(2);
    expect(feature?.revisions[0].sourceHash).toBe(SOURCE_HASH_A);
    expect(feature?.revisions[0].translator.backendVersion).toBe("1.0.0");
    expect(feature?.revisions[1].sourceHash).toBe(SOURCE_HASH_B);
    expect(feature?.revisions[1].translator.backendVersion).toBe("2.0.0");

    const idA = idByKey.get("SRC-A");
    const idB = idByKey.get("SRC-B");
    const idC = idByKey.get("SRC-C");
    const idD = remapped.added[0];
    expect(remapped.retained).toContain(idA);
    expect(remapped.retained).toContain(idB);
    expect(remapped.added).toHaveLength(1);
    expect(remapped.tombstoned).toContain(idC);

    const refA = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-A");
    const refB = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-B");
    const refC = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-C");
    expect(refA).toMatchObject({ status: "resolved", resolvedPlatformId: idA });
    expect(refB).toMatchObject({ status: "resolved", resolvedPlatformId: idB });
    expect(refC).toMatchObject({
      status: "stale",
      resolvedPlatformId: null,
      reason: "missing-mapping",
    });
    expect(remapped.downstreamRefs.every((ref) => ref.resolvedPlatformId !== idD)).toBe(true);
    expect(remapped.idMap.some((entry) =>
      entry.oldSourceKey === "SRC-B" &&
      entry.newSourceKey === "SRC-B-RENAMED" &&
      entry.newPlatformId === idB)).toBe(true);
    expect(remapped.idMap.some((entry) =>
      entry.oldSourceKey === "SRC-C" && entry.newPlatformId === null && entry.status === "stale")).toBe(true);
  });
});

// =============================================================================
// interop-reimport-silent-retarget
// =============================================================================

describe("interop-reimport-silent-retarget", () => {
  it("fails closed and never retargets by geometry similarity", () => {
    const harness = makeHarness();
    const rev1 = exactTranslation({
      keys: ["SRC-BODY-B", "SRC-OTHER"],
      sourceRevision: "SRC-REV-RM1",
      sourceHash: SOURCE_HASH_RM1,
    });
    const imported = commit(harness, rev1, {
      sourceHash: SOURCE_HASH_RM1,
      sourceArtifactRef: "artifact-rm1",
    });
    const idB = imported.outputs.find(
      (output) => output.provenance.sourceEntityKey === "SRC-BODY-B",
    )?.platformId;
    harness.importer.addDownstreamRef({ refId: "downstream-B", platformId: idB });
    const beforeModel = harness.importer.snapshotModel();

    const rev2 = exactTranslation({
      keys: ["SRC-BODY-B-PRIME", "SRC-OTHER"],
      sourceRevision: "SRC-REV-RM2",
      sourceHash: SOURCE_HASH_RM2,
      backendVersion: "2.0.0",
    });
    (rev2.sourceEntities[0] as TranslationSourceEntity & {
      geometrySignature: string;
      centroid: number[];
    }).geometrySignature = "signature-identical-to-SRC-BODY-B";
    (rev2.sourceEntities[0] as TranslationSourceEntity & {
      geometrySignature: string;
      centroid: number[];
    }).centroid = [0, 0, 0];

    expectCode(() => harness.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      allowExplicitStale: false,
    }), "ERR_UNRESOLVED_DOWNSTREAM_REF");
    expect(harness.importer.snapshotModel()).toEqual(beforeModel);

    expectCode(() => harness.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      sourceKeyMap: [],
      geometryFallback: { mode: "nearest", candidateSourceKeys: ["SRC-BODY-B-PRIME"] },
      allowExplicitStale: true,
    }), "ERR_GEOMETRY_FALLBACK_FORBIDDEN");
    expect(harness.importer.snapshotModel()).toEqual(beforeModel);

    const committed = harness.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      sourceKeyMap: [],
      allowExplicitStale: true,
    });
    expect(committed.status).toBe("committed");
    const ref = committed.downstreamRefs.find((entry) => entry.refId === "downstream-B");
    expect(ref).toMatchObject({
      status: "stale",
      resolvedPlatformId: null,
      reason: "missing-mapping",
      candidates: [],
    });
    expect(committed.added).toHaveLength(1);
    expect(ref?.resolvedPlatformId).not.toBe(committed.added[0]);
    expect(committed.idMap.some((entry) =>
      entry.oldSourceKey === "SRC-BODY-B" && entry.newPlatformId === null)).toBe(true);
  });
});

// =============================================================================
// interop-mesh-fidelity
// =============================================================================

describe("interop-mesh-fidelity", () => {
  it("keeps mesh geometryKind, payload, exactness and provenance", () => {
    const harness = makeHarness();
    const translation = meshTranslation({ keys: ["SRC-MESH-A", "SRC-MESH-B"] });
    const imported = commit(harness, translation, {
      sourceHash: SOURCE_HASH_MESH,
      sourceArtifactRef: "artifact-mesh",
      format: "synthetic-mesh-v1",
    });

    expect(imported.feature.params.exactness).toBe("mesh");
    expect(imported.outputs).toHaveLength(2);
    for (const output of imported.outputs) {
      const source = translation.sourceEntities.find(
        (entity) => entity.sourceEntityKey === output.provenance.sourceEntityKey,
      );
      expect(output.geometryKind).toBe("mesh");
      expect(output.payloadTag).toBe("mesh/synthetic-triangle-soup-v1");
      expect(output.payload).toEqual(source?.payload);
      expect(output.exactness).toBe("mesh");
      expect(output.origin).toBe("imported");
    }
    expect(
      imported.outputs.filter(
        (output) => output.geometryKind === "solid" || output.geometryKind === "sheet",
      ),
    ).toHaveLength(0);
    const brep = evaluateBrepQuery(imported.outputs);
    expect(brep.status).toBe("unsupported");
    expect(brep.code).toBe("ERR_MESH_BREP_UNSUPPORTED");
    expect(brep.refs).toHaveLength(0);
  });
});

// =============================================================================
// interop-mesh-kind-loss
// =============================================================================

describe("interop-mesh-kind-loss", () => {
  it("rejects kind upgrades, display-only downgrades and payload/exactness loss", () => {
    const harness = makeHarness();
    const translation = meshTranslation({ keys: ["SRC-M1", "SRC-M2"] });
    const imported = commit(harness, translation, {
      sourceHash: SOURCE_HASH_MESH,
      sourceArtifactRef: "artifact-mesh",
      format: "synthetic-mesh-v1",
    });
    const valid = imported.outputs;

    const upgraded = clone(valid);
    upgraded[0].geometryKind = "solid";
    const upgrade = validateMaterializedOutputs(translation, upgraded);
    expect(upgrade.ok).toBe(false);
    expect(upgrade.failures.some((failure) => failure.code === "ERR_GEOMETRY_KIND_MISMATCH")).toBe(true);

    const downgraded = clone(valid);
    downgraded[0].payloadTag = "display/tessellation";
    downgraded[0].payload = { kind: "display", displayOnly: true };
    downgraded[0].declaredDisplayOnly = true;
    const downgrade = validateMaterializedOutputs(translation, downgraded);
    expect(downgrade.ok).toBe(false);
    expect(downgrade.failures.some((failure) =>
      ["ERR_PAYLOAD_LOSS", "ERR_MESH_PAYLOAD_LOSS", "ERR_MESH_DISPLAY_ONLY"].includes(failure.code))).toBe(true);

    const stripped = clone(valid);
    delete (stripped[0] as { payload?: unknown }).payload;
    const payloadLoss = validateMaterializedOutputs(translation, stripped);
    expect(payloadLoss.ok).toBe(false);
    expect(payloadLoss.failures.some((failure) => failure.code === "ERR_MESH_PAYLOAD_LOSS")).toBe(true);

    const forcedExact = clone(valid);
    forcedExact[0].exactness = "exact";
    const exactnessLoss = validateMaterializedOutputs(translation, forcedExact);
    expect(exactnessLoss.ok).toBe(false);
    expect(exactnessLoss.failures.some((failure) => failure.code === "ERR_EXACTNESS_MISMATCH")).toBe(true);

    const hCommit = makeHarness();
    expectCode(() => commit(hCommit, translation, {
      sourceHash: SOURCE_HASH_MESH,
      sourceArtifactRef: "artifact-mesh",
      format: "synthetic-mesh-v1",
      geometryKindOverride: "solid",
    }), "ERR_KIND_FABRICATION");
    expect(hCommit.importer.featuresCount).toBe(0);
    expect(hCommit.importer.outputsCount).toBe(0);
  });
});

// =============================================================================
// interop-output-revision-wire (F-01)
// =============================================================================

describe("interop-output-revision-wire", () => {
  const canonicalRef = (): InteropOutputRef =>
    outputRef("feature-native-export", "body", "7");

  it("accepts only canonical decimal wire revisions in range", () => {
    expect(validateInteropOutputRef(canonicalRef()).ok).toBe(true);
    expect(validateInteropOutputRef(
      outputRef("feature-native-export", "body", String(OUTPUT_REVISION_MAX)),
    ).ok).toBe(true);

    for (const outputRevision of [
      "0",
      "01",
      "1.0",
      "1e3",
      "+1",
      "-1",
      " 1 ",
      "rev-7",
      "",
      String(OUTPUT_REVISION_MAX + 1),
      String(2 ** 53),
      7,
    ]) {
      const result = validateInteropOutputRef(
        outputRef("feature-native-export", "body", outputRevision as never),
      );
      expect(result.ok, String(outputRevision)).toBe(false);
      if (!result.ok) {
        expect(result.failures.some((failure) => failure.code === "ERR_OUTPUT_REF_INVALID")).toBe(true);
      }
    }

    for (const outputRevision of ["head", "latest"]) {
      const result = validateInteropOutputRef(
        outputRef("feature-native-export", "body", outputRevision),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.failures.some((failure) => failure.code === "ERR_HEAD_FALLBACK")).toBe(true);
      }
    }
  });

  it("keys OutputRevisionStore by canonical wire so 1 and 01 cannot be two keys", () => {
    const store = new OutputRevisionStore();
    const ref = canonicalRef();
    seedRevision(store, { ref });

    expect(OutputRevisionStore.keyOf(ref)).toBe(
      OutputRevisionStore.keyOf({ ...ref, outputRevision: "7" }),
    );
    expect(store.list()).toHaveLength(1);
    expect(store.list()[0].outputRef.outputRevision).toBe("7");

    expectCode(
      () => store.get({ ...ref, outputRevision: "07" }),
      "ERR_OUTPUT_REF_INVALID",
    );
    expectCode(
      () => store.putRevision({
        outputRef: { ...ref, outputRevision: "007" },
        artifactLocator: interopDigestOf({ artifact: "legacy-alias" }),
        snapshotContext: SNAPSHOT_7,
      }),
      "ERR_OUTPUT_REF_INVALID",
    );
    expect(store.list()).toHaveLength(1);
  });

  it("rejects JSON-number revisions at keyOf and putRevision", () => {
    const store = new OutputRevisionStore();
    const ref = canonicalRef();
    const numericRef = { ...ref, outputRevision: 7 as unknown as string };

    expectCode(
      () => OutputRevisionStore.keyOf(numericRef),
      "ERR_OUTPUT_REF_INVALID",
    );
    expectCode(
      () => store.putRevision({
        outputRef: numericRef,
        artifactLocator: interopDigestOf({ artifact: "numeric-revision" }),
        snapshotContext: SNAPSHOT_7,
      }),
      "ERR_OUTPUT_REF_INVALID",
    );
    expect(store.list()).toHaveLength(0);
  });

  it("provides an explicit named legacy import adapter; the standard parser stays strict", () => {
    const legacy: InteropOutputRef = {
      ...canonicalRef(),
      outputRevision: "rev-7",
    };
    expect(validateInteropOutputRef(legacy).ok).toBe(false);

    const migrated = importLegacyInteropOutputRef(legacy, {
      revisionAliases: { "rev-7": "7" },
    });
    expect(migrated.outputRevision).toBe("7");
    expect(validateInteropOutputRef(migrated).ok).toBe(true);
    expect(migrated.scope).toEqual(legacy.scope);

    expect(importLegacyInteropOutputRef(canonicalRef(), {
      revisionAliases: {},
    }).outputRevision).toBe("7");

    expectCode(
      () => importLegacyInteropOutputRef(legacy, { revisionAliases: {} }),
      "ERR_OUTPUT_REF_INVALID",
    );
    for (const target of ["0", "01", "1.0", "head", String(OUTPUT_REVISION_MAX + 1)]) {
      expectCode(
        () => importLegacyInteropOutputRef(legacy, {
          revisionAliases: { "rev-7": target },
        }),
        "ERR_OUTPUT_REF_INVALID",
      );
    }
  });
});

// =============================================================================
// interop-export-valid-revision
// =============================================================================

describe("interop-export-valid-revision", () => {
  it("exports only the pinned valid revision and records full OutputRef(s)", () => {
    const harness = makeHarness();
    const pinnedRef = outputRef("feature-native-export", "body", "7");
    const artifact = interopDigestOf({ artifact: "valid-rev-7" });
    seedRevision(harness.revisions, { ref: pinnedRef, artifact, snapshot: SNAPSHOT_7 });
    seedRevision(harness.revisions, {
      ref: outputRef("feature-native-export", "body", "8"),
      artifact: interopDigestOf({ artifact: "head-rev-8" }),
      snapshot: SNAPSHOT_8,
    });

    const request = exportRequest({ refs: [pinnedRef], snapshot: SNAPSHOT_7, idempotencyKey: "export-valid-1" });
    const result = harness.exporter.export(request);
    expect(result.status).toBe("exported");
    expect(result.job?.state).toBe("succeeded");
    expect(result.job?.direction).toBe("export");
    expect(result.readLog).toHaveLength(1);
    expect(result.readLog[0].outputRevision).toBe("7");
    expect(result.readLog[0].state).toBe("valid");
    expect(result.readLog.every((entry) => entry.outputRevision !== "8")).toBe(true);
    expect(result.manifest?.sourceOutputRefs).toHaveLength(1);
    expect(result.manifest?.sourceOutputRefs[0]).toEqual(pinnedRef);
    expect(result.manifest?.sourceOutputRefs[0].scope.versionRef).toEqual({ kind: "pinned", changesetId: "cs-7" });
    expect(result.manifest && "sourceOutputRevision" in result.manifest).toBe(false);
    expect(result.manifest?.sourceArtifactLocators).toEqual([artifact]);
    expect(result.manifest?.provenance.sourceOutputRefs).toEqual([pinnedRef]);
    expect(result.manifest?.provenance.createdByJobId).toBe(result.job?.jobId);
    expect(result.artifact?.locator).toBe(result.manifest?.artifactLocator);
    expect(result.modelWrites).toBe(0);

    const provenanceOk = validateArtifactProvenance({
      artifactId: "artifact-export",
      kind: "exported",
      sourceFormat: "synthetic-export-v1",
      sourceHash: result.artifact?.locator,
      byteLength: result.artifact?.byteLength,
      exactness: "exact",
      translator: result.manifest?.translator,
      sourceOutputRef: result.manifest?.sourceOutputRefs,
      createdByJobId: result.job?.jobId,
    });
    expect(provenanceOk.ok).toBe(true);
    const bareProvenance = validateArtifactProvenance({
      artifactId: "artifact-export",
      kind: "exported",
      sourceFormat: "synthetic-export-v1",
      sourceHash: result.artifact?.locator,
      byteLength: result.artifact?.byteLength,
      exactness: "exact",
      sourceOutputRevision: "7",
    });
    expect(bareProvenance.failures.map((failure) => failure.code)).toContain("ERR_BARE_SOURCE_REVISION");

    const repeated = harness.exporter.export(request);
    expect(repeated.deduplicated).toBe(true);
    expect(repeated.job?.jobId).toBe(result.job?.jobId);
    expect(repeated.artifact?.locator).toBe(result.artifact?.locator);
  });
});

// =============================================================================
// interop-export-faulted-revision
// =============================================================================

describe("interop-export-faulted-revision", () => {
  it("fails closed for invalid, missing and fallback export requests", () => {
    const harness = makeHarness();

    // Head/last-healthy labels and non-canonical decimal forms never become
    // revisions: the standard store boundary rejects them before any lookup.
    expectCode(
      () => seedRevision(harness.revisions, {
        ref: outputRef("feature-native-export", "body", "head"),
        snapshot: SNAPSHOT_8,
      }),
      "ERR_HEAD_FALLBACK",
    );
    for (const revision of ["rev-head", "rev-last-healthy", "01", "1.0"]) {
      expectCode(
        () => seedRevision(harness.revisions, {
          ref: outputRef("feature-native-export", "body", revision),
          snapshot: SNAPSHOT_7,
        }),
        "ERR_OUTPUT_REF_INVALID",
      );
    }

    for (const [state, revision] of [
      ["faulted", "10"],
      ["stale", "11"],
      ["partial", "12"],
    ] as const) {
      const ref = outputRef("feature-native-export", "body", revision);
      seedRevision(harness.revisions, { ref, state, snapshot: SNAPSHOT_7 });
      const result = harness.exporter.export(exportRequest({
        refs: [ref],
        snapshot: SNAPSHOT_7,
        idempotencyKey: `export-${state}`,
      }));
      expect(result.status).toBe("rejected");
      expect(result.code).toBe("ERR_OUTPUT_NOT_VALID");
      expect(result.manifest).toBeNull();
      expect(result.artifact).toBeNull();
      expect(result.modelWrites).toBe(0);
      expect(result.job?.state).toBe("failed");
      expect(result.readLog.every((entry) => /^[1-9][0-9]*$/.test(entry.outputRevision))).toBe(true);
    }

    const missing = harness.exporter.export(exportRequest({
      refs: [outputRef("feature-native-export", "body", "13")],
      snapshot: SNAPSHOT_7,
      idempotencyKey: "export-missing",
    }));
    expect(missing.status).toBe("rejected");
    expect(missing.code).toBe("ERR_OUTPUT_REVISION_MISSING");
    expect(missing.readLog.every((entry) => /^[1-9][0-9]*$/.test(entry.outputRevision))).toBe(true);

    const faultedRef = outputRef("feature-native-export", "body", "10");
    for (const fallbackPolicy of ["head", "last-healthy"]) {
      const fallback = harness.exporter.export(exportRequest({
        refs: [faultedRef],
        snapshot: SNAPSHOT_7,
        fallbackPolicy,
        idempotencyKey: `export-fallback-${fallbackPolicy}`,
      }));
      expect(fallback.status).toBe("rejected");
      expect(fallback.code).toBe("ERR_EXPORT_FALLBACK_FORBIDDEN");
      expect(fallback.readLog).toHaveLength(0);
      expect(fallback.artifact).toBeNull();
    }

    const bare = harness.exporter.export({
      ...exportRequest({ refs: [], snapshot: SNAPSHOT_7, idempotencyKey: "export-bare" }),
      sourceOutputRevision: "1",
    });
    expect(bare.status).toBe("rejected");
    expect(bare.code).toBe("ERR_BARE_SOURCE_REVISION");
    expect(bare.readLog).toHaveLength(0);

    const controlRef = outputRef("feature-native-export", "body", "20");
    seedRevision(harness.revisions, {
      ref: controlRef,
      artifact: interopDigestOf({ artifact: "control-valid" }),
      snapshot: SNAPSHOT_7,
    });
    const control = harness.exporter.export(exportRequest({
      refs: [controlRef],
      snapshot: SNAPSHOT_7,
      idempotencyKey: "export-control-valid",
    }));
    expect(control.status).toBe("exported");
    expect(control.manifest?.sourceOutputRefs[0].outputRevision).toBe("20");

    const staleContext = harness.exporter.export(exportRequest({
      refs: [controlRef],
      snapshot: SNAPSHOT_8,
      idempotencyKey: "export-stale-context",
    }));
    expect(staleContext.status).toBe("rejected");
    expect(staleContext.code).toBe("ERR_STALE_SNAPSHOT_CONTEXT");
    expect(staleContext.artifact).toBeNull();
  });
});

// =============================================================================
// interop-translation-job-plane
// =============================================================================

describe("interop-translation-job-plane", () => {
  it("queues, deduplicates, audits, runs and gates import evaluation", () => {
    const harness = makeHarness({
      translationFactory: (request) => exactTranslation({
        keys: ["SRC-JOB-A", "SRC-JOB-B"],
        sourceRevision: request.sourceRevision,
        sourceHash: request.sourceHash,
        workUnits: 7,
      }),
    });
    const submitted = submitImportJob(harness, {
      idempotencyKey: "job-plane-1",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifact: { artifactId: "artifact-job", sourceHash: SOURCE_HASH_JOB, byteLength: 8192 },
    });
    expect(submitted.job.state).toBe("queued");
    expect(submitted.job.direction).toBe("import");
    expect(submitted.job.translator.spiVersion).toBe("io-spi-1");
    expect(submitted.job.limits.maxSourceBytes).toBe(1_000_000);
    expect(submitted.job.limits.maxWorkUnits).toBe(1_000);
    expect(submitted.queuedCount).toBe(1);
    expect(harness.importer.featuresCount).toBe(0);

    const repeated = submitImportJob(harness, {
      idempotencyKey: "job-plane-1",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifact: { artifactId: "artifact-job", sourceHash: SOURCE_HASH_JOB, byteLength: 8192 },
    });
    expect(repeated.deduplicated).toBe(true);
    expect(repeated.job.jobId).toBe(submitted.job.jobId);
    expect(harness.plane.queuedCount).toBe(1);
    expectCode(() => submitImportJob(harness, {
      idempotencyKey: "job-plane-1",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifact: { artifactId: "artifact-job", sourceHash: SOURCE_HASH_JOB, byteLength: 8193 },
    }), "ERR_IDEMPOTENCY_CONFLICT");

    const run = runImportJob(harness, submitted.job.jobId);
    expect(run.state).toBe("succeeded");
    expect(run.msEventLoopBlocked).toBe(false);
    expect(run.interleavedTicks).toBeGreaterThanOrEqual(7);
    expect(run.modelWrites).toBe(0);
    expect(run.job?.state).toBe("succeeded");
    expect(run.job?.resultCasLocators.length).toBeGreaterThan(0);
    expect(run.translation?.status).toBe("succeeded");
    expect(harness.plane.queuedCount).toBe(0);
    const audit = run.job?.audit ?? [];
    expect(audit.some((entry) => entry.event === "state:queued")).toBe(true);
    expect(audit.some((entry) => entry.event === "state:running")).toBe(true);
    expect(audit.some((entry) => entry.event === "state:succeeded")).toBe(true);
    expect(audit.every((entry, index) => entry.seq === index + 1)).toBe(true);

    const imported = harness.importer.commitFromJobRun(run, {
      format: "synthetic-exact-v1",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifactRef: "artifact-job",
      sourceRevision: "SRC-REV-JOB",
    });
    expect(imported.status).toBe("committed");
    expect(harness.importer.featuresCount).toBe(1);

    const failedHarness = makeHarness({ translationFactory: () => failedTranslation() });
    const failedSubmit = submitImportJob(failedHarness, {
      idempotencyKey: "job-plane-failed",
      sourceRevision: "SRC-REV-FAIL",
      sourceHash: SOURCE_HASH_JOB,
    });
    const failedRun = runImportJob(failedHarness, failedSubmit.job.jobId);
    expect(failedRun.state).toBe("failed");
    expect(failedRun.translation).toBeNull();
    expect(failedRun.job?.resultCasLocators).toHaveLength(0);
    expectCode(() => failedHarness.importer.commitFromJobRun(failedRun, {
      format: "synthetic-exact-v1",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifactRef: "artifact-failed",
    }), "ERR_TRANSLATION_NOT_COMPLETE");
    expect(failedHarness.importer.featuresCount).toBe(0);

    const quotaHarness = makeHarness({
      quota: { maxSourceBytes: 1_000_000, maxWorkUnits: 3 },
      translationFactory: (request) => exactTranslation({
        sourceRevision: request.sourceRevision,
        sourceHash: request.sourceHash,
        workUnits: 7,
      }),
    });
    const quotaSubmit = submitImportJob(quotaHarness, {
      idempotencyKey: "job-plane-quota",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
    });
    const quotaRun = runImportJob(quotaHarness, quotaSubmit.job.jobId);
    expect(quotaRun.state).toBe("failed");
    expect(quotaRun.code).toBe("ERR_QUOTA_WORK_UNITS");
    expect(quotaRun.job?.resultCasLocators).toHaveLength(0);
    expect(quotaHarness.importer.featuresCount).toBe(0);

    const bytesHarness = makeHarness({ quota: { maxSourceBytes: 10, maxWorkUnits: 100 } });
    expectCode(() => submitImportJob(bytesHarness, {
      idempotencyKey: "job-plane-bytes",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
      sourceArtifact: { artifactId: "artifact-job", sourceHash: SOURCE_HASH_JOB, byteLength: 1024 },
    }), "ERR_QUOTA_SOURCE_BYTES");
    expect(bytesHarness.plane.size).toBe(0);

    const cancelHarness = makeHarness({
      translationFactory: () => {
        throw new Error("cancelled jobs must never translate");
      },
    });
    const cancelSubmit = submitImportJob(cancelHarness, {
      idempotencyKey: "job-plane-cancel",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
    });
    cancelHarness.plane.cancel(cancelSubmit.job.jobId);
    const cancelRun = runImportJob(cancelHarness, cancelSubmit.job.jobId);
    expect(cancelRun.state).toBe("cancelled");
    expect(cancelHarness.importer.featuresCount).toBe(0);
  });
});

// =============================================================================
// interop-translation-in-ms-loop
// =============================================================================

describe("interop-translation-in-ms-loop", () => {
  it("rejects MS-loop translation and blocked formats/backends before queueing", () => {
    const boundary = validateTranslationBoundary({ translationPlacement: "ms-event-loop" });
    expect(boundary.ok).toBe(false);
    expect(boundary.code).toBe("ERR_MS_LOOP_TRANSLATION");

    const harness = makeHarness();
    expectCode(() => new InteropJobPlane({
      registry: harness.registry,
      deployment: { translationPlacement: "ms-event-loop" },
    }), "ERR_MS_LOOP_TRANSLATION");
    expectCode(() => submitImportJob(harness, {
      idempotencyKey: "ms-loop-job",
      executionPlane: "ms-event-loop",
    }), "ERR_MS_LOOP_TRANSLATION");
    expect(harness.plane.size).toBe(0);
    expect(harness.plane.queuedCount).toBe(0);
    expect(harness.plane.auditLog()).toHaveLength(0);

    expectCode(() => harness.registry.register({
      capability: {
        spiVersion: "io-spi-1",
        backendId: "synchronous-in-loop-backend",
        backendVersion: "1.0.0",
        formats: [{ format: "synthetic-exact-v1", directions: ["import"], exactness: "exact" }],
        assemblySupport: false,
        unitSupport: true,
        sourceIdentitySupport: true,
      },
      translate: () => failedTranslation(),
      runsInMsEventLoop: true,
    }), "ERR_MS_LOOP_TRANSLATION");

    for (const backendId of ["acis-interop", "occt-translator"]) {
      expectCode(() => harness.registry.register(createTranslatorBackend({
        backendId,
        backendVersion: "1.0.0",
        formats: BACKEND_FORMATS,
        translate: () => failedTranslation(),
      })), "ERR_TRANSLATOR_NOT_WIRED");
    }

    const blockedFormats: Array<[string, string]> = [
      ["STEP", "ERR_FORMAT_BLOCKED_LICENSE"],
      ["IGES", "ERR_FORMAT_NOT_IMPLEMENTED"],
      ["STL", "ERR_FORMAT_NOT_IMPLEMENTED"],
      ["DXF", "ERR_FORMAT_NOT_IMPLEMENTED"],
    ];
    for (const [format, code] of blockedFormats) {
      expectCode(() => submitImportJob(harness, { idempotencyKey: `blocked-${format}`, format }),
        code);
      expect(harness.plane.size).toBe(0);
      expect(harness.plane.queuedCount).toBe(0);
    }
    expect(harness.importer.featuresCount).toBe(0);
    expect(harness.naming.listActive()).toHaveLength(0);
  });
});

// =============================================================================
// Re-import undo (contract invariant exercised alongside the remap cases)
// =============================================================================

describe("interop-reimport-undo", () => {
  it("restores the prior revision and retires newly added IDs without rewinding the allocator", () => {
    const harness = makeHarness();
    const imported = commit(harness, exactTranslation({
      keys: ["SRC-A", "SRC-B", "SRC-C"],
      sourceRevision: "SRC-REV-RM1",
      sourceHash: SOURCE_HASH_RM1,
    }), { sourceHash: SOURCE_HASH_RM1, sourceArtifactRef: "artifact-rm1" });
    const idByKey = new Map(
      imported.outputs.map((output) => [output.provenance.sourceEntityKey, output.platformId]),
    );
    const idC = idByKey.get("SRC-C");
    harness.importer.addDownstreamRef({ refId: "downstream-C", platformId: idC });

    const remap = harness.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: exactTranslation({
        keys: ["SRC-A", "SRC-B", "SRC-D"],
        sourceRevision: "SRC-REV-RM2",
        sourceHash: SOURCE_HASH_RM2,
        backendVersion: "2.0.0",
      }),
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      sourceKeyMap: [],
      allowExplicitStale: true,
    });
    expect(remap.added).toHaveLength(1);
    const addedId = remap.added[0];
    expect(harness.naming.getActive(idC)).toBeNull();

    const undone = harness.importer.undoReimport(remap.undoGroupId);
    expect(undone.status).toBe("undone");
    const feature = harness.importer.getFeature(imported.feature.featureId);
    expect(feature?.importRevision).toBe(1);
    expect(feature?.outputPlatformIds).toContain(idC);
    expect(undone.retiredPlatformIds).toContain(addedId);
    expect(harness.naming.getActive(idC)).not.toBeNull();
    expect(harness.naming.getActive(addedId)).toBeNull();
    expect(harness.naming.highWaterMark).toBeGreaterThanOrEqual(undone.namingHighWaterMark);
  });
});

// =============================================================================
// Translation validation guardrails
// =============================================================================

describe("translation result guardrails", () => {
  it("rejects duplicate keys, invalid kinds, kernel leaks and exactness confusion", () => {
    const duplicate = exactTranslation({ keys: ["SRC-SAME", "SRC-SAME"] });
    expect(validateTranslateResult(duplicate).failures.map((failure) => failure.code))
      .toContain("ERR_DUPLICATE_SOURCE_KEY");

    const badKind = exactTranslation();
    (badKind.sourceEntities[0] as { geometryKind: string }).geometryKind = "voxel";
    expect(validateTranslateResult(badKind).failures.map((failure) => failure.code))
      .toContain("ERR_GEOMETRY_KIND_INVALID");

    const leak = exactTranslation();
    (leak.sourceEntities[0] as { kernelHandle?: string }).kernelHandle = "0xDEAD";
    expect(validateTranslateResult(leak).failures.map((failure) => failure.code))
      .toContain("ERR_SPI_KERNEL_LEAK");

    const meshAsExact = meshTranslation();
    meshAsExact.exactness = "exact";
    expect(validateTranslateResult(meshAsExact).failures.map((failure) => failure.code))
      .toContain("ERR_EXACTNESS_MISMATCH");
  });

  it("resolves only test-only formats and reports blocked/unimplemented statuses", () => {
    for (const [format, code, status] of [
      ["STEP", "ERR_FORMAT_BLOCKED_LICENSE", "blocked"],
      ["IGES", "ERR_FORMAT_NOT_IMPLEMENTED", "unsupported"],
      ["STL", "ERR_FORMAT_NOT_IMPLEMENTED", "unsupported"],
      ["DXF", "ERR_FORMAT_NOT_IMPLEMENTED", "unsupported"],
    ] as const) {
      const harness = makeHarness();
      const error = expectCode(() => harness.registry.resolve({ format, direction: "import" }), code);
      expect(error.status).toBe(status);
    }
    const resolvedHarness = makeHarness();
    expect(
      resolvedHarness.registry.resolve({ format: "synthetic-exact-v1", direction: "import" }).format.exactness,
    ).toBe("exact");
  });
});
