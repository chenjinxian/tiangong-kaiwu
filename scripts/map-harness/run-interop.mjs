#!/usr/bin/env node
/**
 * MAP-I23 / ADR-MAP-11 executable interop harness slice (tooling only).
 *
 * Executes all 15 skeleton cases in `corpus/interop/import-export.json`
 * exactly once against the synthetic reference model in
 * `lib/interop-service.mjs`. Every case is a behavioural check, not a product
 * capability claim:
 *   - import = one ordered-history feature + origin:"imported" + regenerated IDs,
 *   - undo/rollback are atomic and leave no partial valid output,
 *   - re-import remaps only through explicit source lineage (no geometry fallback),
 *   - mesh geometryKind/payload fidelity is preserved,
 *   - export reads only valid pinned revisions and records full OutputRef(s),
 *   - translation runs in the job plane, never in the MS event loop; blocked
 *     formats and ACIS/OCCT translators fail closed before queueing.
 *
 * No real briefcase, kernel, translator, network, clock or randomness is used.
 *
 * Usage: node scripts/map-harness/run-interop.mjs [--json]
 * Exit:  0 only when all fixture cases, case-ID coverage and all explicit
 *        invariant assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { deepStrictEqual } from "node:assert";
import {
  SPI_VERSION,
  InteropError,
  IoRegistry,
  JobPlane,
  ImportFeatureService,
  PlatformIdService,
  ModelingServiceEventLoop,
  ModelingServiceSession,
  OutputRevisionStore,
  ExportService,
  validateTranslationBoundary,
  validateImportOutputProvenance,
  validateGeneratedIdentity,
  validateMaterializedOutputs,
  validateImportUndoAtomicity,
  validateOutputRef,
  validateSnapshotContext,
  queryBrep,
  createTranslatorBackend,
  digestOf,
  stableStringify,
  platformIdPrefix,
} from "./lib/interop-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "interop", "import-export.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;

const DOC_ID = "doc-interop";
const WORKSPACE = "tab-partstudio-1";
const VERSION = "version-7";
const CONFIG = "config-default";
const BRANCH = "branch-main";
const SESSION = "session-interop";

const SNAPSHOT_7 = Object.freeze({
  documentRef: DOC_ID,
  workspaceRef: WORKSPACE,
  versionRef: VERSION,
  configContext: CONFIG,
  changesetId: "cs-7",
  journalSeq: 7,
  sessionId: SESSION,
  branchId: BRANCH,
});
const SNAPSHOT_8 = Object.freeze({
  ...SNAPSHOT_7,
  changesetId: "cs-8",
  journalSeq: 8,
});

const SOURCE_HASH_A = digestOf({ source: "interop-source-a", revision: "SRC-REV-1" });
const SOURCE_HASH_B = digestOf({ source: "interop-source-b", revision: "SRC-REV-2" });
const SOURCE_HASH_C = digestOf({ source: "interop-source-c", revision: "SRC-REV-3" });
const SOURCE_HASH_IDS = digestOf({ source: "interop-source-ids", revision: "SRC-REV-IDS" });
const SOURCE_HASH_MESH = digestOf({ source: "interop-source-mesh", revision: "SRC-REV-MESH" });
const SOURCE_HASH_ORIGIN = digestOf({ source: "interop-source-origin", revision: "SRC-REV-ORIGIN" });
const SOURCE_HASH_PROV = digestOf({ source: "interop-source-prov", revision: "SRC-REV-PROV" });
const SOURCE_HASH_RM1 = digestOf({ source: "interop-source-rm1", revision: "SRC-REV-RM1" });
const SOURCE_HASH_RM2 = digestOf({ source: "interop-source-rm2", revision: "SRC-REV-RM2" });
const SOURCE_HASH_JOB = digestOf({ source: "interop-source-job", revision: "SRC-REV-JOB" });
const SOURCE_HASH_INV = digestOf({ source: "interop-source-inv", revision: "SRC-REV-INV" });
const SOURCE_HASH_LATE = digestOf({ source: "interop-source-late", revision: "SRC-REV-LATE" });

const BACKEND_FORMATS = Object.freeze([
  { format: "synthetic-exact-v1", directions: ["import", "export"], exactness: "exact" },
  { format: "synthetic-mesh-v1", directions: ["import", "export"], exactness: "mesh" },
  { format: "synthetic-export-v1", directions: ["export"], exactness: "mesh" },
]);

const clone = (value) => structuredClone(value);
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/* ------------------------------------------------------------------ */
/* Assertion recorder                                                 */
/* ------------------------------------------------------------------ */

class Recorder {
  constructor(caseDef) {
    this.caseDef = caseDef;
    this.assertions = [];
  }

  check(condition, message, detail) {
    this.assertions.push({
      ok: Boolean(condition),
      message,
      ...(detail === undefined ? {} : { detail: typeof detail === "string" ? detail : clone(detail) }),
    });
    return Boolean(condition);
  }

  equal(actual, expected, message) {
    let ok = true;
    let detail;
    try {
      deepStrictEqual(actual, expected);
    } catch (error) {
      ok = false;
      detail = String(error.message).split("\n").slice(0, 6).join("\n");
    }
    return this.check(ok, message, detail);
  }

  fail(message, detail) {
    return this.check(false, message, detail);
  }

  get failures() {
    return this.assertions.filter((assertion) => !assertion.ok);
  }

  get passed() {
    return this.failures.length === 0;
  }
}

/* ------------------------------------------------------------------ */
/* Deterministic synthetic fixtures                                   */
/* ------------------------------------------------------------------ */

function translatorEnvelope(backendVersion = "1.0.0", backendId = "synthetic-translator") {
  return { backendId, backendVersion, spiVersion: SPI_VERSION };
}

function exactTranslation({
  keys = ["SRC-BODY-A", "SRC-BODY-B"],
  sourceRevision = "SRC-REV-1",
  sourceHash = SOURCE_HASH_A,
  backendVersion = "1.0.0",
  workUnits = 3,
  payloadTag = "brep/synthetic-exact-v1",
} = {}) {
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
    resultArtifacts: [{ locator: digestOf({ kind: "translation-result", sourceRevision, sourceHash, keys, exactness: "exact" }) }],
    warnings: [],
    diagnostics: [],
    workUnits,
    translator: translatorEnvelope(backendVersion),
  };
}

function meshTranslation({
  keys = ["SRC-MESH-A", "SRC-MESH-B"],
  sourceRevision = "SRC-REV-MESH",
  sourceHash = SOURCE_HASH_MESH,
  backendVersion = "1.0.0",
  workUnits = 3,
} = {}) {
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
    resultArtifacts: [{ locator: digestOf({ kind: "translation-result", sourceRevision, sourceHash, keys, exactness: "mesh" }) }],
    warnings: [],
    diagnostics: [],
    workUnits,
    translator: translatorEnvelope(backendVersion),
  };
}

function failedTranslation({
  sourceRevision = "SRC-REV-FAIL",
  sourceHash = SOURCE_HASH_JOB,
  backendVersion = "1.0.0",
  workUnits = 1,
} = {}) {
  return {
    status: "failed",
    exactness: "exact",
    sourceRevision,
    sourceHash,
    sourceEntities: [],
    sourceLineage: [],
    resultArtifacts: [{ locator: digestOf({ kind: "partial-translation", sourceRevision, sourceHash }) }],
    warnings: [],
    diagnostics: ["translator failed after producing an intermediate artifact"],
    workUnits,
    translator: translatorEnvelope(backendVersion),
  };
}

function makeBackend({
  backendId = "synthetic-translator",
  backendVersion = "1.0.0",
  formats = BACKEND_FORMATS,
  translationFactory,
} = {}) {
  return createTranslatorBackend({
    backendId,
    backendVersion,
    formats,
    translate(request, context) {
      const result = typeof translationFactory === "function"
        ? translationFactory(request, context)
        : clone(translationFactory);
      const workUnits = Number.isSafeInteger(result.workUnits) ? result.workUnits : 1;
      if (result.status === "succeeded") {
        for (let index = 0; index < workUnits; index += 1) context?.heartbeat?.();
      }
      return {
        ...result,
        workUnits,
        translator: result.translator ?? translatorEnvelope(backendVersion, backendId),
      };
    },
  });
}

function makeHarness({
  documentId = DOC_ID,
  quota = { maxSourceBytes: 1_000_000, maxWorkUnits: 1_000 },
  deployment = { translationPlacement: "job-plane" },
  backendId = "synthetic-translator",
  backendVersion = "1.0.0",
  formats = BACKEND_FORMATS,
  translationFactory = null,
} = {}) {
  const registry = new IoRegistry();
  const factory = translationFactory ?? ((request) => exactTranslation({
    sourceRevision: request.sourceRevision,
    sourceHash: request.sourceHash,
    backendVersion,
    workUnits: 4,
  }));
  registry.register(makeBackend({ backendId, backendVersion, formats, translationFactory: factory }));
  const naming = new PlatformIdService({ documentId });
  const importer = new ImportFeatureService({ documentId, naming });
  const revisions = new OutputRevisionStore();
  const exporter = new ExportService({ registry, revisions });
  const plane = new JobPlane({ registry, quota, deployment });
  const eventLoop = new ModelingServiceEventLoop();
  const session = new ModelingServiceSession({ importService: importer, eventLoop });
  return { registry, naming, importer, revisions, exporter, plane, eventLoop, session, documentId };
}

function commitImportDirect(harness, {
  translation,
  sourceHash = SOURCE_HASH_A,
  sourceArtifactRef = "artifact-src-1",
  format = "synthetic-exact-v1",
  sourceRevision = translation?.sourceRevision,
  unitPolicy = { unitSystem: "mm" },
  coordinatePolicy = { mode: "as-authored" },
  assemblyPolicy = { mode: "preserve" },
  ...extra
} = {}) {
  return harness.importer.commitImport({
    translation,
    format,
    sourceHash,
    sourceArtifactRef,
    sourceRevision,
    unitPolicy,
    coordinatePolicy,
    assemblyPolicy,
    ...extra,
  });
}

function submitImportJob(harness, {
  idempotencyKey = "import-idem-1",
  actor = "actor-import",
  tenant = "tenant-a",
  format = "synthetic-exact-v1",
  sourceRevision = "SRC-REV-1",
  sourceHash = SOURCE_HASH_A,
  byteLength = 4096,
  sourceArtifactId = "artifact-src-1",
  backendVersion = undefined,
  executionPlane = undefined,
  unitPolicy = { unitSystem: "mm" },
  coordinatePolicy = { mode: "as-authored" },
  assemblyPolicy = { mode: "preserve" },
} = {}) {
  return harness.plane.submit({
    idempotencyKey,
    actor,
    tenant,
    direction: "import",
    format,
    sourceArtifact: { artifactId: sourceArtifactId, sourceHash, byteLength },
    sourceRevision,
    targetWorkspaceRef: WORKSPACE,
    unitPolicy,
    coordinatePolicy,
    assemblyPolicy,
    ...(backendVersion === undefined ? {} : { backendVersion }),
    ...(executionPlane === undefined ? {} : { executionPlane }),
  });
}

function runImportJob(harness, jobId) {
  return harness.plane.run(jobId, { eventLoop: harness.eventLoop });
}

function outputRef(featureId, portId = "body", outputRevision = "rev-7") {
  return {
    scope: {
      documentRef: DOC_ID,
      workspaceRef: WORKSPACE,
      versionRef: VERSION,
      configContext: CONFIG,
    },
    featureId,
    portId,
    outputRevision,
    kind: "body",
  };
}

function seedRevision(store, {
  ref,
  state = "valid",
  artifact = digestOf({ artifact: ref, state }),
  snapshot = SNAPSHOT_7,
  geometryKind = "solid",
  exactness = "exact",
  payloadTag = "brep/synthetic-exact-v1",
} = {}) {
  return store.putRevision({
    outputRef: ref,
    state,
    artifactLocator: artifact,
    snapshotContext: snapshot,
    geometryKind,
    exactness,
    payloadTag,
    provenance: { origin: "feature-op" },
  });
}

function exportRequest({
  refs,
  snapshot = SNAPSHOT_7,
  format = "synthetic-export-v1",
  idempotencyKey = "export-idem-1",
  fallbackPolicy = undefined,
  actor = "actor-export",
  tenant = "tenant-a",
  targetDocumentRef = DOC_ID,
} = {}) {
  return {
    sourceOutputRefs: refs,
    snapshotContext: clone(snapshot),
    format,
    targetDocumentRef,
    actor,
    tenant,
    idempotencyKey,
    ...(fallbackPolicy === undefined ? {} : { fallbackPolicy }),
  };
}

/* ------------------------------------------------------------------ */
/* Cross-case evidence ledger                                         */
/* ------------------------------------------------------------------ */

const ledger = {
  imports: [],
  reimports: [],
  undos: [],
  rollbacks: [],
  mesh: [],
  exports: [],
  jobPlane: [],
  blocked: [],
};

/* ------------------------------------------------------------------ */
/* Fixture case handlers (one per case ID, executed exactly once)     */
/* ------------------------------------------------------------------ */

function caseImportUndo(rec) {
  const h = makeHarness();
  const firstTranslation = exactTranslation({ keys: ["SRC-A1"], sourceRevision: "SRC-REV-1", sourceHash: SOURCE_HASH_A });
  const first = commitImportDirect(h, { translation: firstTranslation, sourceHash: SOURCE_HASH_A, sourceArtifactRef: "artifact-a1" });
  const secondTranslation = exactTranslation({ keys: ["SRC-B1"], sourceRevision: "SRC-REV-2", sourceHash: SOURCE_HASH_B });
  const second = commitImportDirect(h, { translation: secondTranslation, sourceHash: SOURCE_HASH_B, sourceArtifactRef: "artifact-b1" });

  rec.equal(h.importer.features.length, 2, "two import features are in ordered history");
  const highWaterMark = h.naming.highWaterMark;
  const secondIds = second.outputs.map((output) => output.platformId);

  const undone = h.importer.undoImport(second.undoGroupId);
  rec.equal(undone.status, "undone", "one import undo action succeeds");
  rec.equal(undone.atomic.ok, true, "undo leaves one atomic boundary: neither feature nor outputs remain");
  rec.equal(undone.orphanedValidOutputs, 0, "no orphaned valid output survives undo");
  rec.equal(h.importer.features.length, 1, "only the earlier import feature remains");
  rec.equal(h.importer.features[0].featureId, first.feature.featureId, "earlier history is untouched");
  rec.equal(
    [...h.importer.outputs.values()].filter((output) => output.featureId === second.feature.featureId).length,
    0,
    "all generated outputs of the undone import are removed",
  );
  rec.equal(
    [...h.importer.outputs.values()].filter((output) => output.featureId === first.feature.featureId).length,
    first.outputs.length,
    "the earlier import keeps its generated outputs",
  );
  rec.equal(h.naming.highWaterMark, highWaterMark, "undo never rewinds the ID allocator high-water mark");
  rec.check(secondIds.every((id) => h.naming.getActive(id) === null),
    "undone platform IDs are retired, not reactivated");

  const thirdTranslation = exactTranslation({ keys: ["SRC-C1"], sourceRevision: "SRC-REV-3", sourceHash: SOURCE_HASH_C });
  const third = commitImportDirect(h, { translation: thirdTranslation, sourceHash: SOURCE_HASH_C, sourceArtifactRef: "artifact-c1" });
  rec.check(third.outputs.every((output) => !secondIds.includes(output.platformId)),
    "retired IDs are never reused by later imports");

  ledger.undos.push({ case: "import-undo", featuresBefore: 2, featuresAfter: 1, highWaterPreserved: true });
  return "exact-target";
}

function caseImportPartialUndo(rec) {
  const h = makeHarness();
  const translation = exactTranslation({ keys: ["SRC-U1", "SRC-U2"] });
  const imported = commitImportDirect(h, { translation });
  const state = h.importer.snapshotModel();
  const expected = {
    featureId: imported.feature.featureId,
    outputPlatformIds: imported.outputs.map((output) => output.platformId),
  };

  const featureWithoutOutputs = {
    ...clone(state),
    outputs: state.outputs.filter((output) => output.featureId !== expected.featureId),
  };
  const outputsWithoutFeature = {
    ...clone(state),
    features: state.features.filter((feature) => feature.featureId !== expected.featureId),
  };
  const partialFeatureCheck = validateImportUndoAtomicity(featureWithoutOutputs, expected);
  const partialOutputsCheck = validateImportUndoAtomicity(outputsWithoutFeature, expected);
  rec.equal(partialFeatureCheck.ok, false, "feature-only partial undo is rejected");
  rec.equal(partialFeatureCheck.reason, "feature-without-outputs", "feature-only partial undo names the orphaned feature");
  rec.equal(partialOutputsCheck.ok, false, "output-only partial undo is rejected");
  rec.equal(partialOutputsCheck.reason, "orphan-outputs", "output-only partial undo names the orphaned outputs");

  const rejected = h.importer.undoImport(imported.undoGroupId, { mode: "geometry-only" });
  rec.equal(rejected.status, "rejected", "non-atomic undo mode is rejected");
  rec.equal(rejected.code, "ERR_PARTIAL_UNDO", "rejection uses the stable partial-undo code");
  rec.equal(rejected.writes, 0, "rejected partial undo performs zero writes");
  rec.equal(h.importer.snapshotModel(), state, "rejected partial undo leaves model state unchanged");
  rec.equal(h.importer.features.length, 1, "the import feature is still present");
  rec.equal([...h.importer.outputs.values()].length, imported.outputs.length, "generated outputs are still present");

  const atomic = validateImportUndoAtomicity(state, expected);
  rec.equal(atomic.ok, true, "the intact import state passes the atomic-undo validator");
  return "fail-closed";
}

function caseImportRollback(rec) {
  // Evaluation failure after a successful job-plane translation.
  const lateTranslation = exactTranslation({
    keys: ["SRC-LATE-A", "SRC-LATE-B"],
    sourceRevision: "SRC-REV-LATE",
    sourceHash: SOURCE_HASH_LATE,
    workUnits: 3,
  });
  lateTranslation.sourceEntities[1].sourceEntityKind = "voxel"; // passes translation validation, fails import identity allocation
  const h = makeHarness({ translationFactory: () => lateTranslation });
  const healthy = commitImportDirect(h, {
    translation: exactTranslation({ keys: ["SRC-HEALTHY"], sourceRevision: "SRC-REV-1", sourceHash: SOURCE_HASH_A }),
    sourceHash: SOURCE_HASH_A,
    sourceArtifactRef: "artifact-healthy",
  });
  const beforeModel = h.importer.snapshotModel();
  const beforeNaming = h.naming.exportState();
  const beforeLastHealthy = h.importer.lastHealthyHash;

  const submitted = submitImportJob(h, {
    idempotencyKey: "rollback-eval",
    sourceRevision: "SRC-REV-LATE",
    sourceHash: SOURCE_HASH_LATE,
    sourceArtifactId: "artifact-late",
  });
  const run = runImportJob(h, submitted.job.jobId);
  rec.equal(run.state, "succeeded", "translation completed and produced an intermediate artifact");
  rec.check(run.job.resultCasLocators.length > 0, "job-plane CAS locator exists before evaluation");
  let evaluationError = null;
  try {
    h.session.evaluateImport(run, {
      format: "synthetic-exact-v1",
      sourceHash: SOURCE_HASH_LATE,
      sourceArtifactRef: "artifact-late",
      sourceRevision: "SRC-REV-LATE",
    });
  } catch (error) {
    evaluationError = error;
  }
  rec.equal(evaluationError?.code, "ERR_IDENTITY", "import-feature evaluation fails closed");
  rec.equal(h.importer.snapshotModel(), beforeModel, "no partial feature/output/provenance is committed");
  rec.equal(h.naming.exportState(), beforeNaming, "identity allocation is rolled back exactly");
  rec.equal(h.importer.lastHealthyHash, beforeLastHealthy, "last-healthy history is unchanged");
  rec.equal(h.importer.features.length, 1, "the previously healthy import remains the only feature");
  rec.equal(h.importer.features[0].featureId, healthy.feature.featureId, "last-healthy feature identity is untouched");
  rec.check([...h.importer.outputs.values()].every((output) => output.provenance.sourceRevision !== "SRC-REV-LATE"),
    "no late output becomes valid model truth");

  // Translation failure: intermediate artifacts are not promoted and cannot enter evaluation.
  const hFailed = makeHarness({ translationFactory: () => failedTranslation() });
  const failedSubmit = submitImportJob(hFailed, {
    idempotencyKey: "rollback-translation",
    sourceRevision: "SRC-REV-FAIL",
    sourceHash: SOURCE_HASH_JOB,
  });
  const failedRun = runImportJob(hFailed, failedSubmit.job.jobId);
  rec.equal(failedRun.state, "failed", "failed translation marks the job failed");
  rec.equal(failedRun.translation, null, "failed translation exposes no translation result");
  rec.equal(failedRun.job.resultCasLocators.length, 0, "failed translation artifacts are not promoted to job results");
  let translationError = null;
  try {
    hFailed.session.evaluateImport(failedRun);
  } catch (error) {
    translationError = error;
  }
  rec.equal(translationError?.code, "ERR_TRANSLATION_NOT_COMPLETE", "failed translation cannot enter import evaluation");
  rec.equal(hFailed.importer.features.length, 0, "failed translation writes no import feature");
  rec.equal(hFailed.naming.listActive().length, 0, "failed translation allocates no platform identity");

  ledger.rollbacks.push({
    case: "import-rollback",
    evaluationFailedClosed: true,
    translationFailedClosed: true,
    modelUnchanged: true,
  });
  return "fail-closed";
}

function caseOriginImported(rec) {
  const h = makeHarness();
  const translation = exactTranslation({
    keys: ["SRC-ORIGIN-A", "SRC-ORIGIN-B", "SRC-ORIGIN-C"],
    sourceRevision: "SRC-REV-ORIGIN",
    sourceHash: SOURCE_HASH_ORIGIN,
  });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_ORIGIN,
    sourceArtifactRef: "artifact-origin",
  });
  const feature = imported.feature;

  rec.equal(feature.type, "import", "the import is represented as an import feature");
  rec.equal(feature.origin, "imported", "the import feature itself carries origin:imported");
  rec.equal(feature.params.importRevision, 1, "the feature records its import revision");
  rec.equal(feature.params.translator.backendId, "synthetic-translator", "the feature records the translator envelope");
  rec.equal(feature.params.translator.spiVersion, SPI_VERSION, "the feature records the versioned IO SPI");
  rec.equal(feature.params.sourceRevision, "SRC-REV-ORIGIN", "the feature records source-revision metadata");
  rec.equal(imported.outputs.length, 3, "all translated entities became generated outputs");

  for (const output of imported.outputs) {
    rec.equal(output.origin, "imported", `output ${output.platformId} carries origin:imported`);
    rec.equal(output.provenance.origin, "imported", `output ${output.platformId} provenance carries origin:imported`);
    rec.equal(output.provenance.importFeatureId, feature.featureId, `output ${output.platformId} links to the import feature`);
    rec.equal(output.provenance.importRevision, 1, `output ${output.platformId} links to import revision 1`);
    rec.equal(output.provenance.translator.backendVersion, "1.0.0", `output ${output.platformId} records the translator version`);
    rec.equal(output.provenance.sourceRevision, "SRC-REV-ORIGIN", `output ${output.platformId} records the source revision`);
    rec.equal(output.provenance.sourceHash, SOURCE_HASH_ORIGIN, `output ${output.platformId} records the source hash`);
    rec.check(translation.sourceEntities.some((entity) => entity.sourceEntityKey === output.provenance.sourceEntityKey),
      `output ${output.platformId} keeps its source lineage key`);
  }
  const validation = validateImportOutputProvenance(imported.outputs, feature);
  rec.equal(validation.ok, true, "the provenance validator accepts every generated entity");

  ledger.imports.push({
    case: "origin-imported",
    featureId: feature.featureId,
    outputCount: imported.outputs.length,
    provenanceOk: validation.ok,
  });
  return "exact-target";
}

function caseImportNoProvenance(rec) {
  const h = makeHarness();
  let commitError = null;
  try {
    commitImportDirect(h, {
      translation: exactTranslation({ keys: ["SRC-NOPROV"], sourceHash: SOURCE_HASH_A }),
      sourceHash: SOURCE_HASH_A,
      provenanceMode: "native",
    });
  } catch (error) {
    commitError = error;
  }
  rec.equal(commitError?.code, "ERR_IMPORT_PROVENANCE_REQUIRED", "an import that would be treated as native-authored is rejected");
  rec.equal(h.importer.features.length, 0, "no import feature is committed");
  rec.equal(h.importer.outputs.size, 0, "no generated output is committed");
  rec.equal(h.naming.listActive().length, 0, "no platform identity is allocated");

  const hControl = makeHarness();
  const translation = exactTranslation({ keys: ["SRC-PROV-A", "SRC-PROV-B"], sourceHash: SOURCE_HASH_PROV, sourceRevision: "SRC-REV-PROV" });
  const valid = commitImportDirect(hControl, { translation, sourceHash: SOURCE_HASH_PROV, sourceArtifactRef: "artifact-prov" });
  const tampered = clone(valid.outputs);
  delete tampered[0].origin;
  tampered[1].provenance.importFeatureId = "feature-somewhere-else";
  const validation = validateImportOutputProvenance(tampered, valid.feature);
  const codes = validation.failures.map((failure) => failure.code);
  rec.equal(validation.ok, false, "outputs without complete import provenance are rejected");
  rec.check(codes.includes("ERR_IMPORT_PROVENANCE_REQUIRED"), "missing origin:imported is named");
  rec.check(codes.includes("ERR_PROVENANCE_LINK_MISMATCH"), "missing import-feature lineage is named");
  rec.check([...hControl.importer.outputs.values()].every((output) => output.origin === "imported"),
    "no stored output is native-authored");
  return "fail-closed";
}

function caseRegeneratedIds(rec) {
  const h = makeHarness();
  const native = h.naming.allocate({ entityKind: "body", origin: "native" });
  const collidingSourceId = native.platformId;
  const translation = exactTranslation({
    keys: [collidingSourceId, "external-source-body-2"],
    sourceRevision: "SRC-REV-IDS",
    sourceHash: SOURCE_HASH_IDS,
  });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_IDS,
    sourceArtifactRef: "artifact-ids",
  });
  const ids = imported.outputs.map((output) => output.platformId);
  const prefix = platformIdPrefix(DOC_ID);

  rec.equal(new Set(ids).size, ids.length, "every imported entity receives a unique platform ID");
  rec.check(ids.every((id) => id.startsWith(prefix)), "every generated ID is document-scoped");
  rec.check(ids.every((id) => id !== collidingSourceId && id !== "external-source-body-2"),
    "source identifiers are not reused as persistent target identities");
  rec.check(imported.outputs.every((output) => output.platformId !== output.provenance.sourceEntityKey),
    "platform identity differs from the source entity key");
  rec.check(imported.outputs.some((output) => output.provenance.sourceEntityKey === collidingSourceId),
    "the colliding external ID is retained only as provenance");
  const identityValidation = validateGeneratedIdentity(imported.outputs, translation.sourceEntities, DOC_ID);
  rec.equal(identityValidation.ok, true, "the generated-identity validator accepts the fresh mapping");
  rec.equal(identityValidation.failures.length, 0, "no identity violation is reported");

  const otherDocument = makeHarness({ documentId: "doc-interop-other" });
  const otherTranslation = exactTranslation({
    keys: [collidingSourceId, "external-source-body-2"],
    sourceRevision: "SRC-REV-IDS",
    sourceHash: SOURCE_HASH_IDS,
  });
  const otherImported = commitImportDirect(otherDocument, {
    translation: otherTranslation,
    sourceHash: SOURCE_HASH_IDS,
    sourceArtifactRef: "artifact-ids",
  });
  rec.check(otherImported.outputs.every((output) => !ids.includes(output.platformId)),
    "the same source keys in another document receive distinct platform IDs");
  ledger.imports.push({ case: "regenerated-ids", outputCount: ids.length, documentScoped: true });
  return "exact-target";
}

function caseSourceIdReuse(rec) {
  const h = makeHarness();
  let commitError = null;
  try {
    commitImportDirect(h, {
      translation: exactTranslation({ keys: ["source-id-a", "source-id-b"], sourceHash: SOURCE_HASH_A }),
      sourceHash: SOURCE_HASH_A,
      identityMode: "reuse-source",
    });
  } catch (error) {
    commitError = error;
  }
  rec.equal(commitError?.code, "ERR_SOURCE_IDENTITY_REUSE", "an importer that reuses source IDs as platform IDs is rejected");
  rec.equal(h.importer.features.length, 0, "the collision-prone import writes no feature");
  rec.equal(h.naming.listActive().length, 0, "the collision-prone import allocates no identity");

  const hControl = makeHarness();
  const translation = exactTranslation({ keys: ["source-id-c", "source-id-d"], sourceHash: SOURCE_HASH_IDS, sourceRevision: "SRC-REV-IDS" });
  const valid = commitImportDirect(hControl, { translation, sourceHash: SOURCE_HASH_IDS, sourceArtifactRef: "artifact-ids" });
  const tampered = clone(valid.outputs);
  tampered[0].platformId = translation.sourceEntities[0].sourceEntityKey;
  const validation = validateGeneratedIdentity(tampered, translation.sourceEntities, DOC_ID);
  const codes = validation.failures.map((failure) => failure.code);
  rec.equal(validation.ok, false, "a source-ID identity mapping is rejected");
  rec.check(codes.includes("ERR_SOURCE_IDENTITY_REUSE"), "source-ID reuse is named explicitly");
  return "fail-closed";
}

function caseReimportRemap(rec) {
  const h = makeHarness();
  const rev1 = exactTranslation({
    keys: ["SRC-A", "SRC-B", "SRC-C"],
    sourceRevision: "SRC-REV-1",
    sourceHash: SOURCE_HASH_A,
    backendVersion: "1.0.0",
  });
  const imported = commitImportDirect(h, {
    translation: rev1,
    sourceHash: SOURCE_HASH_A,
    sourceArtifactRef: "artifact-rev-1",
  });
  const idByKey = new Map(imported.outputs.map((output) => [output.provenance.sourceEntityKey, output.platformId]));
  h.importer.addDownstreamRef({ refId: "downstream-A", platformId: idByKey.get("SRC-A") });
  h.importer.addDownstreamRef({ refId: "downstream-B", platformId: idByKey.get("SRC-B") });
  h.importer.addDownstreamRef({ refId: "downstream-C", platformId: idByKey.get("SRC-C") });

  const rev2 = exactTranslation({
    keys: ["SRC-A", "SRC-B-RENAMED", "SRC-D"],
    sourceRevision: "SRC-REV-2",
    sourceHash: SOURCE_HASH_B,
    backendVersion: "2.0.0",
    workUnits: 4,
  });
  const remapped = h.importer.commitReimport({
    featureId: imported.feature.featureId,
    translation: rev2,
    sourceHash: SOURCE_HASH_B,
    sourceArtifactRef: "artifact-rev-2",
    format: "synthetic-exact-v1",
    sourceKeyMap: [{ oldSourceKey: "SRC-B", newSourceKeys: ["SRC-B-RENAMED"] }],
    allowExplicitStale: true,
  });

  rec.equal(remapped.status, "committed", "re-import commits as a new import revision");
  rec.equal(remapped.importRevision, 2, "the import feature advances to revision 2");
  rec.equal(remapped.oldRevisionRetained, true, "the old revision remains in the feature history");
  const feature = h.importer.features.find((entry) => entry.featureId === imported.feature.featureId);
  rec.equal(feature.revisions.length, 2, "both import revisions are retained");
  rec.equal(feature.revisions[0].sourceHash, SOURCE_HASH_A, "revision 1 keeps its source artifact hash");
  rec.equal(feature.revisions[0].translator.backendVersion, "1.0.0", "revision 1 keeps its translator envelope");
  rec.equal(feature.revisions[1].sourceHash, SOURCE_HASH_B, "revision 2 binds the new source artifact hash");
  rec.equal(feature.revisions[1].translator.backendVersion, "2.0.0", "revision 2 binds the replacement translator version");

  const idA = idByKey.get("SRC-A");
  const idB = idByKey.get("SRC-B");
  const idC = idByKey.get("SRC-C");
  const idD = remapped.added[0];
  rec.check(remapped.retained.includes(idA), "stable source key SRC-A retains its platform ID");
  rec.check(remapped.retained.includes(idB), "explicit map SRC-B -> SRC-B-RENAMED retains its platform ID");
  rec.equal(remapped.added.length, 1, "the genuinely new source key receives one fresh platform ID");
  rec.check(remapped.tombstoned.includes(idC), "the removed source key is tombstoned");

  const refA = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-A");
  const refB = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-B");
  const refC = remapped.downstreamRefs.find((ref) => ref.refId === "downstream-C");
  rec.equal(refA.status, "resolved", "downstream A resolves through the stable source key");
  rec.equal(refA.resolvedPlatformId, idA, "downstream A keeps its platform identity");
  rec.equal(refB.status, "resolved", "downstream B resolves through the explicit old-to-new map");
  rec.equal(refB.resolvedPlatformId, idB, "downstream B keeps its platform identity through the map");
  rec.equal(refC.status, "stale", "downstream C becomes an explicit stale reference");
  rec.equal(refC.resolvedPlatformId, null, "downstream C is not silently retargeted");
  rec.equal(refC.reason, "missing-mapping", "downstream C names the missing explicit mapping");
  rec.check(remapped.downstreamRefs.every((ref) => ref.resolvedPlatformId !== idD),
    "no downstream reference is silently moved to the new entity");
  rec.check(remapped.idMap.some((entry) =>
    entry.oldSourceKey === "SRC-B" && entry.newSourceKey === "SRC-B-RENAMED" && entry.newPlatformId === idB),
  "the explicit map is recorded in the id-map evidence");
  rec.check(remapped.idMap.some((entry) => entry.oldSourceKey === "SRC-C" && entry.newPlatformId === null),
    "the removed key is recorded as stale in the id-map evidence");

  ledger.reimports.push({
    case: "reimport-remap",
    retained: remapped.retained.length,
    added: remapped.added.length,
    tombstoned: remapped.tombstoned.length,
    stale: remapped.staleCount,
    ambiguous: remapped.ambiguousCount,
  });
  return "exact-target";
}

function caseReimportSilentRetarget(rec) {
  const h = makeHarness();
  const rev1 = exactTranslation({
    keys: ["SRC-BODY-B", "SRC-OTHER"],
    sourceRevision: "SRC-REV-RM1",
    sourceHash: SOURCE_HASH_RM1,
  });
  const imported = commitImportDirect(h, {
    translation: rev1,
    sourceHash: SOURCE_HASH_RM1,
    sourceArtifactRef: "artifact-rm1",
  });
  const idB = imported.outputs.find((output) => output.provenance.sourceEntityKey === "SRC-BODY-B").platformId;
  h.importer.addDownstreamRef({ refId: "downstream-B", platformId: idB });
  const beforeModel = h.importer.snapshotModel();

  const rev2 = exactTranslation({
    keys: ["SRC-BODY-B-PRIME", "SRC-OTHER"],
    sourceRevision: "SRC-REV-RM2",
    sourceHash: SOURCE_HASH_RM2,
    backendVersion: "2.0.0",
  });
  // Similar geometry must never be consulted for identity.
  rev2.sourceEntities[0].geometrySignature = "signature-identical-to-SRC-BODY-B";
  rev2.sourceEntities[0].centroid = [0, 0, 0];

  let unresolvedError = null;
  try {
    h.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      allowExplicitStale: false,
    });
  } catch (error) {
    unresolvedError = error;
  }
  rec.equal(unresolvedError?.code, "ERR_UNRESOLVED_DOWNSTREAM_REF", "commit fails closed when a downstream reference has no explicit mapping");
  rec.equal(h.importer.snapshotModel(), beforeModel, "failed silent-retarget commit leaves state unchanged");

  let fallbackError = null;
  try {
    h.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: rev2,
      sourceHash: SOURCE_HASH_RM2,
      sourceArtifactRef: "artifact-rm2",
      format: "synthetic-exact-v1",
      sourceKeyMap: [],
      geometryFallback: { mode: "nearest", candidateSourceKeys: ["SRC-BODY-B-PRIME"] },
      allowExplicitStale: true,
    });
  } catch (error) {
    fallbackError = error;
  }
  rec.equal(fallbackError?.code, "ERR_GEOMETRY_FALLBACK_FORBIDDEN", "nearest-geometry retargeting is rejected outright");
  rec.equal(h.importer.snapshotModel(), beforeModel, "fallback attempt leaves state unchanged");

  const committed = h.importer.commitReimport({
    featureId: imported.feature.featureId,
    translation: rev2,
    sourceHash: SOURCE_HASH_RM2,
    sourceArtifactRef: "artifact-rm2",
    format: "synthetic-exact-v1",
    sourceKeyMap: [],
    allowExplicitStale: true,
  });
  rec.equal(committed.status, "committed", "explicit stale acknowledgement allows the reimport to commit");
  const ref = committed.downstreamRefs.find((entry) => entry.refId === "downstream-B");
  rec.equal(ref.status, "stale", "the unmapped downstream reference is explicitly stale");
  rec.equal(ref.resolvedPlatformId, null, "the unmapped reference is not retargeted");
  rec.equal(ref.reason, "missing-mapping", "the stale reference names the missing mapping");
  rec.check(committed.added.length === 1 && ref.resolvedPlatformId !== committed.added[0],
    "the similar-geometry new entity is never used as the retarget");
  rec.equal(ref.candidates.length, 0, "no geometry candidate list is produced");
  rec.check(committed.idMap.some((entry) => entry.oldSourceKey === "SRC-BODY-B" && entry.newPlatformId === null),
    "the id map records the removed key as stale");

  ledger.reimports.push({ case: "reimport-silent-retarget", stale: 1, retargeted: false });
  return "fail-closed";
}

function caseMeshFidelity(rec) {
  const h = makeHarness();
  const translation = meshTranslation({
    keys: ["SRC-MESH-A", "SRC-MESH-B"],
    sourceRevision: "SRC-REV-MESH",
    sourceHash: SOURCE_HASH_MESH,
  });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_MESH,
    sourceArtifactRef: "artifact-mesh",
    format: "synthetic-mesh-v1",
  });
  rec.equal(imported.feature.params.exactness, "mesh", "the import feature records mesh exactness");
  rec.equal(imported.outputs.length, 2, "both mesh bodies are materialized");
  for (const output of imported.outputs) {
    const source = translation.sourceEntities.find((entity) => entity.sourceEntityKey === output.provenance.sourceEntityKey);
    rec.equal(output.geometryKind, "mesh", `output ${output.platformId} remains geometryKind:mesh`);
    rec.equal(output.payloadTag, "mesh/synthetic-triangle-soup-v1", `output ${output.platformId} keeps its mesh payload tag`);
    rec.equal(output.payload.kind, "mesh", `output ${output.platformId} keeps a mesh payload`);
    rec.equal(stableStringify(output.payload), stableStringify(source.payload), `output ${output.platformId} keeps the exact mesh payload`);
    rec.equal(output.exactness, "mesh", `output ${output.platformId} keeps mesh exactness`);
    rec.equal(output.origin, "imported", `output ${output.platformId} carries import provenance`);
  }
  rec.equal(imported.outputs.filter((output) => output.geometryKind === "solid" || output.geometryKind === "sheet").length, 0,
    "no analytic solid or sheet kind is fabricated");
  const brep = queryBrep(imported.outputs);
  rec.equal(brep.status, "unsupported", "BRep-only queries fail closed on mesh outputs");
  rec.equal(brep.code, "ERR_MESH_BREP_UNSUPPORTED", "the mesh BRep query limitation is explicit");
  rec.equal(brep.refs.length, 0, "no BRep refs are fabricated");

  ledger.mesh.push({ case: "mesh-fidelity", outputs: imported.outputs.length, kind: "mesh", brep: "unsupported" });
  return "exact-target";
}

function caseMeshKindLoss(rec) {
  const h = makeHarness();
  const translation = meshTranslation({ keys: ["SRC-M1", "SRC-M2"] });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_MESH,
    sourceArtifactRef: "artifact-mesh",
    format: "synthetic-mesh-v1",
  });
  const valid = imported.outputs;

  const upgraded = clone(valid);
  upgraded[0].geometryKind = "solid";
  const upgrade = validateMaterializedOutputs(translation, upgraded);
  rec.equal(upgrade.ok, false, "relabeling mesh as solid is rejected");
  rec.check(upgrade.failures.some((failure) => failure.code === "ERR_GEOMETRY_KIND_MISMATCH"),
    "the kind upgrade is named");

  const downgraded = clone(valid);
  downgraded[0].payloadTag = "display/tessellation";
  downgraded[0].payload = { kind: "display", displayOnly: true };
  downgraded[0].displayOnly = true;
  const downgrade = validateMaterializedOutputs(translation, downgraded);
  rec.equal(downgrade.ok, false, "reducing mesh to undeclared display-only tessellation is rejected");
  rec.check(downgrade.failures.some((failure) =>
    ["ERR_PAYLOAD_LOSS", "ERR_MESH_PAYLOAD_LOSS", "ERR_MESH_DISPLAY_ONLY"].includes(failure.code)),
  "the display-only downgrade is named");

  const stripped = clone(valid);
  delete stripped[0].payload;
  const payloadLoss = validateMaterializedOutputs(translation, stripped);
  rec.equal(payloadLoss.ok, false, "dropping the mesh payload is rejected");
  rec.check(payloadLoss.failures.some((failure) => failure.code === "ERR_MESH_PAYLOAD_LOSS"),
    "the payload loss is named");

  const forcedExact = clone(valid);
  forcedExact[0].exactness = "exact";
  const exactnessLoss = validateMaterializedOutputs(translation, forcedExact);
  rec.equal(exactnessLoss.ok, false, "forcing mesh to exact is rejected");
  rec.check(exactnessLoss.failures.some((failure) => failure.code === "ERR_EXACTNESS_MISMATCH"),
    "the exactness upgrade is named");

  const hCommit = makeHarness();
  let commitError = null;
  try {
    commitImportDirect(hCommit, {
      translation,
      sourceHash: SOURCE_HASH_MESH,
      sourceArtifactRef: "artifact-mesh",
      format: "synthetic-mesh-v1",
      geometryKindOverride: "solid",
    });
  } catch (error) {
    commitError = error;
  }
  rec.equal(commitError?.code, "ERR_KIND_FABRICATION", "an import that would fabricate a solid kind is rejected");
  rec.equal(hCommit.importer.features.length, 0, "the fabricating import writes no feature");
  rec.equal(hCommit.importer.outputs.size, 0, "the fabricating import writes no output");
  return "fail-closed";
}

function caseExportValidRevision(rec) {
  const h = makeHarness();
  const pinnedRef = outputRef("feature-native-export", "body", "rev-7");
  const artifact = digestOf({ artifact: "valid-rev-7" });
  seedRevision(h.revisions, { ref: pinnedRef, artifact, snapshot: SNAPSHOT_7 });
  seedRevision(h.revisions, {
    ref: outputRef("feature-native-export", "body", "rev-8"),
    artifact: digestOf({ artifact: "head-rev-8" }),
    snapshot: SNAPSHOT_8,
  });

  const request = exportRequest({
    refs: [pinnedRef],
    snapshot: SNAPSHOT_7,
    idempotencyKey: "export-valid-1",
  });
  const result = h.exporter.export(request);
  rec.equal(result.status, "exported", "a valid pinned revision exports");
  rec.equal(result.job.state, "succeeded", "the export job succeeds in the job plane");
  rec.equal(result.job.direction, "export", "the job records its export direction");
  rec.equal(result.readLog.length, 1, "the export reads exactly one revision");
  rec.equal(result.readLog[0].outputRevision, "rev-7", "the export reads the pinned revision");
  rec.equal(result.readLog[0].state, "valid", "the export reads a valid revision");
  rec.check(result.readLog.every((entry) => entry.outputRevision !== "rev-8"),
    "the newer head revision is never consulted");
  rec.equal(result.manifest.sourceOutputRefs.length, 1, "the manifest records the complete source OutputRef");
  rec.equal(result.manifest.sourceOutputRefs[0], pinnedRef, "the manifest preserves the full scope/feature/port/revision ref");
  rec.equal(result.manifest.sourceOutputRefs[0].scope.versionRef, VERSION, "the manifest preserves the exact version pin");
  rec.check(!has(result.manifest, "sourceOutputRevision"), "the manifest never degrades to a bare outputRevision");
  rec.equal(result.manifest.sourceArtifactLocators, [artifact], "the manifest records the source artifact identity");
  rec.equal(result.manifest.provenance.sourceOutputRefs, [pinnedRef], "export provenance carries the full source ref(s)");
  rec.equal(result.manifest.provenance.createdByJobId, result.job.jobId, "export provenance records the job identity");
  rec.equal(result.artifact.locator, result.manifest.artifactLocator, "the export artifact locator is recorded");
  rec.equal(result.modelWrites, 0, "export is a read-only operation");

  const repeated = h.exporter.export(request);
  rec.equal(repeated.deduplicated, true, "repeating the same export request is idempotent");
  rec.equal(repeated.job.jobId, result.job.jobId, "the idempotent repeat reuses the same job");
  rec.equal(repeated.artifact.locator, result.artifact.locator, "the idempotent repeat reuses the same artifact");

  ledger.exports.push({ case: "export-valid-revision", revisionsRead: 1, fullRefs: 1, headRead: false });
  return "exact-target";
}

function caseExportFaultedRevision(rec) {
  const h = makeHarness();
  seedRevision(h.revisions, {
    ref: outputRef("feature-native-export", "body", "rev-head"),
    artifact: digestOf({ artifact: "head-valid" }),
    snapshot: SNAPSHOT_8,
  });
  seedRevision(h.revisions, {
    ref: outputRef("feature-native-export", "body", "rev-last-healthy"),
    artifact: digestOf({ artifact: "last-healthy-valid" }),
    snapshot: SNAPSHOT_7,
  });

  const states = [
    ["faulted", "rev-faulted"],
    ["stale", "rev-stale"],
    ["partial", "rev-partial"],
  ];
  for (const [state, revision] of states) {
    seedRevision(h.revisions, {
      ref: outputRef("feature-native-export", "body", revision),
      state,
      artifact: digestOf({ artifact: revision }),
      snapshot: SNAPSHOT_7,
    });
    const result = h.exporter.export(exportRequest({
      refs: [outputRef("feature-native-export", "body", revision)],
      snapshot: SNAPSHOT_7,
      idempotencyKey: `export-${state}`,
    }));
    rec.equal(result.status, "rejected", `${state} revision export fails closed`);
    rec.equal(result.code, "ERR_OUTPUT_NOT_VALID", `${state} revision is rejected as not valid`);
    rec.equal(result.manifest, null, `${state} revision produces no manifest`);
    rec.equal(result.artifact, null, `${state} revision produces no artifact`);
    rec.equal(result.modelWrites, 0, `${state} revision writes nothing`);
    rec.equal(result.job.state, "failed", `${state} revision export job is audited as failed`);
    rec.check(result.readLog.every((entry) =>
      entry.outputRevision !== "rev-head" && entry.outputRevision !== "rev-last-healthy"),
    `${state} revision never reads head or last-healthy output`);
  }

  const missing = h.exporter.export(exportRequest({
    refs: [outputRef("feature-native-export", "body", "rev-missing")],
    snapshot: SNAPSHOT_7,
    idempotencyKey: "export-missing",
  }));
  rec.equal(missing.status, "rejected", "a missing revision export fails closed");
  rec.equal(missing.code, "ERR_OUTPUT_REVISION_MISSING", "a missing revision is named explicitly");
  rec.check(missing.readLog.every((entry) => entry.outputRevision !== "rev-head" && entry.outputRevision !== "rev-last-healthy"),
    "a missing revision does not fall back to head or last-healthy");

  const faultedRef = outputRef("feature-native-export", "body", "rev-faulted");
  for (const fallbackPolicy of ["head", "last-healthy"]) {
    const fallback = h.exporter.export(exportRequest({
      refs: [faultedRef],
      snapshot: SNAPSHOT_7,
      fallbackPolicy,
      idempotencyKey: `export-fallback-${fallbackPolicy}`,
    }));
    rec.equal(fallback.status, "rejected", `explicit ${fallbackPolicy} fallback is rejected`);
    rec.equal(fallback.code, "ERR_EXPORT_FALLBACK_FORBIDDEN", `${fallbackPolicy} fallback has a stable rejection code`);
    rec.equal(fallback.readLog.length, 0, `${fallbackPolicy} fallback performs no revision read`);
    rec.equal(fallback.artifact, null, `${fallbackPolicy} fallback produces no artifact`);
  }

  const control = h.exporter.export(exportRequest({
    refs: [outputRef("feature-native-export", "body", "rev-last-healthy")],
    snapshot: SNAPSHOT_7,
    idempotencyKey: "export-control-valid",
  }));
  rec.equal(control.status, "exported", "the explicit last-healthy revision exports only when directly pinned and valid");
  rec.equal(control.manifest.sourceOutputRefs[0].outputRevision, "rev-last-healthy", "the control export pins the chosen revision");

  ledger.exports.push({ case: "export-faulted-revision", rejectedStates: 4, fallbacksRejected: 2, headRead: false });
  return "fail-closed";
}

function caseTranslationJobPlane(rec) {
  const h = makeHarness({
    translationFactory: (request) => exactTranslation({
      keys: ["SRC-JOB-A", "SRC-JOB-B"],
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      workUnits: 7,
    }),
  });
  const submitted = submitImportJob(h, {
    idempotencyKey: "job-plane-1",
    sourceRevision: "SRC-REV-JOB",
    sourceHash: SOURCE_HASH_JOB,
    byteLength: 8192,
    sourceArtifactId: "artifact-job",
  });
  rec.equal(submitted.job.state, "queued", "the translation job is queued in the job plane");
  rec.equal(submitted.job.direction, "import", "the job records its import direction");
  rec.equal(submitted.job.translator.spiVersion, SPI_VERSION, "the job records the versioned IO SPI");
  rec.equal(submitted.job.limits.maxSourceBytes, 1_000_000, "the job records its byte quota");
  rec.equal(submitted.job.limits.maxWorkUnits, 1_000, "the job records its work-unit quota");
  rec.equal(submitted.queuedCount, 1, "exactly one job is queued");
  rec.equal(h.importer.features.length, 0, "the model is untouched before translation completes");

  const repeated = submitImportJob(h, {
    idempotencyKey: "job-plane-1",
    sourceRevision: "SRC-REV-JOB",
    sourceHash: SOURCE_HASH_JOB,
    byteLength: 8192,
    sourceArtifactId: "artifact-job",
  });
  rec.equal(repeated.deduplicated, true, "submitting the same idempotency key is deduplicated");
  rec.equal(repeated.job.jobId, submitted.job.jobId, "the duplicate submit returns the same job");
  rec.equal(h.plane.queuedCount, 1, "deduplicated submit does not enqueue a second job");

  let conflict = null;
  try {
    submitImportJob(h, {
      idempotencyKey: "job-plane-1",
      sourceRevision: "SRC-REV-JOB",
      sourceHash: SOURCE_HASH_JOB,
      byteLength: 8193,
      sourceArtifactId: "artifact-job",
    });
  } catch (error) {
    conflict = error;
  }
  rec.equal(conflict?.code, "ERR_IDEMPOTENCY_CONFLICT", "conflicting reuse of an idempotency key is rejected");

  const ticksBefore = h.eventLoop.ticks;
  const run = runImportJob(h, submitted.job.jobId);
  rec.equal(run.state, "succeeded", "the job-plane translation completes");
  rec.equal(run.msEventLoopBlocked, false, "the modeling-service event loop is not blocked");
  rec.check(run.eventLoopTicks.after > run.eventLoopTicks.before, "the MS event loop continued ticking during translation");
  rec.check(run.eventLoopTicks.after > ticksBefore, "the event loop advanced from the pre-job tick count");
  rec.check(run.interleavedTicks >= 7, "all seven translation work units interleave with MS loop ticks");
  rec.equal(run.modelWrites, 0, "the translation job itself writes no model state");
  rec.equal(run.job.state, "succeeded", "the job state is audited as succeeded");
  rec.check(run.job.resultCasLocators.length > 0, "the completed translation publishes CAS result locators");
  rec.equal(run.translation.status, "succeeded", "only a completed translation is handed to the next stage");
  rec.equal(h.plane.queuedCount, 0, "the job leaves the queue only after completion");
  rec.check(!h.session.events.includes("import-evaluation-started"), "import evaluation has not started before the job completes");

  const imported = h.session.evaluateImport(run, {
    format: "synthetic-exact-v1",
    sourceHash: SOURCE_HASH_JOB,
    sourceArtifactRef: "artifact-job",
    sourceRevision: "SRC-REV-JOB",
  });
  rec.equal(imported.status, "committed", "the completed translation enters import-feature evaluation");
  rec.equal(h.importer.features.length, 1, "exactly one import feature is committed");
  const startedIndex = h.session.events.indexOf("import-evaluation-started");
  rec.check(startedIndex > h.session.events.indexOf("import-evaluation-requested"),
    "evaluation records its request before its start");
  rec.check(h.session.events.indexOf("import-feature-committed") > startedIndex,
    "evaluation commits after it starts");
  rec.equal(h.session.modelWrites, imported.writes, "the session attributes its model writes to the import");

  const hFailed = makeHarness({ translationFactory: () => failedTranslation() });
  const failedSubmit = submitImportJob(hFailed, {
    idempotencyKey: "job-plane-failed",
    sourceRevision: "SRC-REV-FAIL",
    sourceHash: SOURCE_HASH_JOB,
  });
  const failedRun = runImportJob(hFailed, failedSubmit.job.jobId);
  rec.equal(failedRun.state, "failed", "a failed translation never becomes a completed job");
  let sessionError = null;
  try {
    hFailed.session.evaluateImport(failedRun);
  } catch (error) {
    sessionError = error;
  }
  rec.equal(sessionError?.code, "ERR_TRANSLATION_NOT_COMPLETE", "failed translation cannot enter import evaluation");
  rec.equal(hFailed.importer.features.length, 0, "failed translation writes no import feature");

  const hQuota = makeHarness({
    quota: { maxSourceBytes: 1_000_000, maxWorkUnits: 3 },
    translationFactory: (request) => exactTranslation({
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      workUnits: 7,
    }),
  });
  const quotaSubmit = submitImportJob(hQuota, {
    idempotencyKey: "job-plane-quota",
    sourceRevision: "SRC-REV-JOB",
    sourceHash: SOURCE_HASH_JOB,
  });
  const quotaRun = runImportJob(hQuota, quotaSubmit.job.jobId);
  rec.equal(quotaRun.state, "failed", "a translation exceeding the work-unit quota fails closed");
  rec.equal(quotaRun.code, "ERR_QUOTA_WORK_UNITS", "work-unit quota failure has a stable code");
  rec.equal(quotaRun.job.resultCasLocators.length, 0, "quota-failed translations promote no result artifacts");
  rec.equal(hQuota.importer.features.length, 0, "quota failure writes no model state");

  const hCancel = makeHarness({
    translationFactory: (request) => exactTranslation({
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      workUnits: 2,
    }),
  });
  const cancelSubmit = submitImportJob(hCancel, {
    idempotencyKey: "job-plane-cancel",
    sourceRevision: "SRC-REV-JOB",
    sourceHash: SOURCE_HASH_JOB,
  });
  hCancel.plane.cancel(cancelSubmit.job.jobId);
  const cancelRun = runImportJob(hCancel, cancelSubmit.job.jobId);
  rec.equal(cancelRun.state, "cancelled", "a cancelled job never executes translation");
  rec.equal(hCancel.importer.features.length, 0, "cancellation writes no model state");

  ledger.jobPlane.push({
    case: "translation-job-plane",
    state: run.state,
    msEventLoopBlocked: run.msEventLoopBlocked,
    interleavedTicks: run.interleavedTicks,
    resultArtifacts: run.job.resultCasLocators.length,
    quotaFailed: true,
    cancelled: true,
  });
  return "exact-target";
}

function caseTranslationInMsLoop(rec) {
  const boundary = validateTranslationBoundary({ translationPlacement: "ms-event-loop" });
  rec.equal(boundary.ok, false, "an MS-event-loop translation deployment is rejected");
  rec.equal(boundary.code, "ERR_MS_LOOP_TRANSLATION", "the process-topology violation has a stable code");

  const h = makeHarness();
  let deploymentError = null;
  try {
    new JobPlane({ registry: h.registry, deployment: { translationPlacement: "ms-event-loop" } });
  } catch (error) {
    deploymentError = error;
  }
  rec.equal(deploymentError?.code, "ERR_MS_LOOP_TRANSLATION", "constructing a job plane with in-loop translation is rejected");

  let submitError = null;
  try {
    submitImportJob(h, {
      idempotencyKey: "ms-loop-job",
      sourceRevision: "SRC-REV-1",
      sourceHash: SOURCE_HASH_A,
      executionPlane: "ms-event-loop",
    });
  } catch (error) {
    submitError = error;
  }
  rec.equal(submitError?.code, "ERR_MS_LOOP_TRANSLATION", "a job requesting MS-loop execution is rejected");
  rec.equal(h.plane.size, 0, "no rejected job is created");
  rec.equal(h.plane.queuedCount, 0, "no rejected job enters the queue");
  rec.equal(h.plane.auditLog().length, 0, "no rejected job produces an audit entry");

  let backendError = null;
  try {
    h.registry.register({
      capability: {
        spiVersion: SPI_VERSION,
        backendId: "synchronous-in-loop-backend",
        backendVersion: "1.0.0",
        formats: [{ format: "synthetic-exact-v1", directions: ["import"], exactness: "exact" }],
      },
      translate: () => ({}),
      runsInMsEventLoop: true,
    });
  } catch (error) {
    backendError = error;
  }
  rec.equal(backendError?.code, "ERR_MS_LOOP_TRANSLATION", "a translator that declares MS-loop execution is rejected");

  let acisError = null;
  try {
    h.registry.register(createTranslatorBackend({
      backendId: "acis-interop",
      backendVersion: "1.0.0",
      formats: BACKEND_FORMATS,
      translate: () => ({}),
    }));
  } catch (error) {
    acisError = error;
  }
  rec.equal(acisError?.code, "ERR_TRANSLATOR_NOT_WIRED", "ACIS translator wiring is rejected (no ACIS wiring)");

  let occtError = null;
  try {
    h.registry.register(createTranslatorBackend({
      backendId: "occt-translator",
      backendVersion: "1.0.0",
      formats: BACKEND_FORMATS,
      translate: () => ({}),
    }));
  } catch (error) {
    occtError = error;
  }
  rec.equal(occtError?.code, "ERR_TRANSLATOR_NOT_WIRED", "OCCT translator wiring is rejected (no OCCT wiring)");

  rec.equal(h.importer.features.length, 0, "the rejected topology writes no import feature");
  rec.equal(h.naming.listActive().length, 0, "the rejected topology allocates no identity");
  ledger.blocked.push({ case: "translation-in-ms-loop", jobsQueued: 0, acisWired: false, occtWired: false });
  return "fail-closed";
}

/* ------------------------------------------------------------------ */
/* Explicit invariant scenarios                                       */
/* ------------------------------------------------------------------ */

function invariantImportProvenance() {
  const rec = new Recorder({ id: "INV-1" });
  const statement = "Every imported entity carries origin:imported provenance linked to its import feature, translator and source revision.";
  const h = makeHarness();
  const translation = exactTranslation({
    keys: ["SRC-INV-P1", "SRC-INV-P2", "SRC-INV-P3"],
    sourceRevision: "SRC-REV-PROV",
    sourceHash: SOURCE_HASH_PROV,
  });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_PROV,
    sourceArtifactRef: "artifact-prov",
  });
  const validation = validateImportOutputProvenance(imported.outputs, imported.feature);
  rec.check(validation.ok, "provenance validator accepts a completed import", validation.failures);
  rec.equal(imported.outputs.length, 3, "all translated entities are materialized");
  for (const output of imported.outputs) {
    rec.equal(output.origin, "imported", "entity origin is imported");
    rec.equal(output.provenance.origin, "imported", "provenance origin is imported");
    rec.equal(output.provenance.importFeatureId, imported.feature.featureId, "entity links to the import feature");
    rec.equal(output.provenance.sourceRevision, "SRC-REV-PROV", "entity records the source revision");
    rec.equal(output.provenance.translator.spiVersion, SPI_VERSION, "entity records the SPI version");
  }
  const hBad = makeHarness();
  let error = null;
  try {
    commitImportDirect(hBad, {
      translation: exactTranslation({ keys: ["SRC-INV-BAD"], sourceHash: SOURCE_HASH_A }),
      sourceHash: SOURCE_HASH_A,
      provenanceMode: "native",
    });
  } catch (caught) {
    error = caught;
  }
  rec.equal(error?.code, "ERR_IMPORT_PROVENANCE_REQUIRED", "native provenance is rejected");
  rec.equal(hBad.importer.features.length, 0, "rejected provenance writes no feature");
  rec.equal(hBad.importer.outputs.size, 0, "rejected provenance writes no output");
  rec.check(ledger.imports.every((entry) => entry.provenanceOk !== false),
    "all cross-case imports recorded complete provenance");
  return { id: "INV-1", statement, passed: rec.passed, checks: rec.assertions, evidence: { outputs: imported.outputs.length } };
}

function invariantIdentityRemap() {
  const rec = new Recorder({ id: "INV-2" });
  const statement = "Imported IDs are fresh and document-scoped; re-import preserves IDs only through explicit source lineage and never by geometry.";
  const h = makeHarness();
  const native = h.naming.allocate({ entityKind: "body", origin: "native" });
  const rev1 = exactTranslation({
    keys: [native.platformId, "SRC-INV-RM-B", "SRC-INV-RM-C"],
    sourceRevision: "SRC-REV-RM1",
    sourceHash: SOURCE_HASH_RM1,
  });
  const imported = commitImportDirect(h, {
    translation: rev1,
    sourceHash: SOURCE_HASH_RM1,
    sourceArtifactRef: "artifact-rm1",
  });
  const identity = validateGeneratedIdentity(imported.outputs, rev1.sourceEntities, DOC_ID);
  rec.check(identity.ok, "fresh imported identities pass the identity validator", identity.failures);
  rec.check(imported.outputs.every((output) => output.platformId !== output.provenance.sourceEntityKey),
    "source keys never become platform IDs");
  const idByKey = new Map(imported.outputs.map((output) => [output.provenance.sourceEntityKey, output.platformId]));
  h.importer.addDownstreamRef({ refId: "inv-down-B", platformId: idByKey.get("SRC-INV-RM-B") });
  h.importer.addDownstreamRef({ refId: "inv-down-C", platformId: idByKey.get("SRC-INV-RM-C") });

  const rev2 = exactTranslation({
    keys: [native.platformId, "SRC-INV-RM-B-RENAMED", "SRC-INV-RM-D"],
    sourceRevision: "SRC-REV-RM2",
    sourceHash: SOURCE_HASH_RM2,
    backendVersion: "2.0.0",
  });
  const remap = h.importer.commitReimport({
    featureId: imported.feature.featureId,
    translation: rev2,
    sourceHash: SOURCE_HASH_RM2,
    sourceArtifactRef: "artifact-rm2",
    format: "synthetic-exact-v1",
    sourceKeyMap: [{ oldSourceKey: "SRC-INV-RM-B", newSourceKeys: ["SRC-INV-RM-B-RENAMED"] }],
    allowExplicitStale: true,
  });
  const idA = idByKey.get(native.platformId);
  const idB = idByKey.get("SRC-INV-RM-B");
  const idC = idByKey.get("SRC-INV-RM-C");
  rec.check(remap.retained.includes(idA) && remap.retained.includes(idB),
    "stable and explicitly mapped source keys retain their platform IDs");
  rec.check(remap.tombstoned.includes(idC), "a removed source key is tombstoned");
  rec.equal(remap.added.length, 1, "one genuinely new source key gets one fresh ID");
  const refB = remap.downstreamRefs.find((ref) => ref.refId === "inv-down-B");
  const refC = remap.downstreamRefs.find((ref) => ref.refId === "inv-down-C");
  rec.equal(refB.status, "resolved", "the explicitly mapped downstream ref resolves");
  rec.equal(refB.resolvedPlatformId, idB, "the mapped ref keeps the same persistent ID");
  rec.equal(refC.status, "stale", "the unmapped downstream ref is explicitly stale");
  rec.equal(refC.resolvedPlatformId, null, "the unmapped ref is not retargeted");
  rec.check(remap.downstreamRefs.every((ref) => ref.resolvedPlatformId !== remap.added[0]),
    "the new entity is never chosen by geometry similarity");

  const beforeFallback = h.importer.snapshotModel();
  let fallbackError = null;
  try {
    h.importer.commitReimport({
      featureId: imported.feature.featureId,
      translation: exactTranslation({
        keys: [native.platformId, "SRC-INV-RM-B-LOOKALIKE", "SRC-INV-RM-D"],
        sourceRevision: "SRC-REV-RM3",
        sourceHash: digestOf({ source: "rm3" }),
      }),
      sourceHash: digestOf({ source: "rm3" }),
      sourceArtifactRef: "artifact-rm3",
      format: "synthetic-exact-v1",
      retargetBy: "nearest-geometry",
      allowExplicitStale: true,
    });
  } catch (caught) {
    fallbackError = caught;
  }
  rec.equal(fallbackError?.code, "ERR_GEOMETRY_FALLBACK_FORBIDDEN", "geometry-based retargeting is rejected");
  rec.equal(h.importer.snapshotModel(), beforeFallback, "rejected geometry retarget leaves state unchanged");

  const undone = h.importer.undoReimport(remap.undoGroupId);
  rec.equal(undone.status, "undone", "re-import undo restores the prior revision");
  const feature = h.importer.features.find((entry) => entry.featureId === imported.feature.featureId);
  rec.equal(feature.importRevision, 1, "undo restores import revision 1");
  rec.check(feature.outputPlatformIds.includes(idC), "undo restores the tombstoned original ID");
  rec.check(undone.retiredPlatformIds.includes(remap.added[0]), "undo retires the new revision's added ID");
  rec.check(h.naming.getActive(idC) !== null, "the restored ID is active again");
  rec.check(h.naming.highWaterMark >= undone.namingHighWaterMark, "undo never rewinds the allocator");
  return { id: "INV-2", statement, passed: rec.passed, checks: rec.assertions, evidence: { remapRetained: remap.retained.length } };
}

function invariantUndoAtomicity() {
  const rec = new Recorder({ id: "INV-3" });
  const statement = "Import undo removes feature, outputs and provenance as one group; partial undo and failed rollback leave no valid fragments.";
  const h = makeHarness();
  const healthy = commitImportDirect(h, {
    translation: exactTranslation({ keys: ["SRC-INV-H"], sourceHash: SOURCE_HASH_A }),
    sourceHash: SOURCE_HASH_A,
    sourceArtifactRef: "artifact-h",
  });
  const imported = commitImportDirect(h, {
    translation: exactTranslation({ keys: ["SRC-INV-U1", "SRC-INV-U2"], sourceHash: SOURCE_HASH_B }),
    sourceHash: SOURCE_HASH_B,
    sourceArtifactRef: "artifact-u",
  });
  const expected = {
    featureId: imported.feature.featureId,
    outputPlatformIds: imported.outputs.map((output) => output.platformId),
  };
  const state = h.importer.snapshotModel();
  const featureOnly = { ...clone(state), outputs: state.outputs.filter((output) => output.featureId !== expected.featureId) };
  const outputOnly = { ...clone(state), features: state.features.filter((feature) => feature.featureId !== expected.featureId) };
  rec.equal(validateImportUndoAtomicity(featureOnly, expected).reason, "feature-without-outputs",
    "feature-only state is rejected");
  rec.equal(validateImportUndoAtomicity(outputOnly, expected).reason, "orphan-outputs",
    "output-only state is rejected");
  rec.equal(validateImportUndoAtomicity(state, expected).ok, true, "intact state passes the atomicity check");

  const rejected = h.importer.undoImport(imported.undoGroupId, { mode: "geometry-only" });
  rec.equal(rejected.status, "rejected", "partial undo mode is rejected");
  rec.equal(rejected.writes, 0, "partial undo performs zero writes");
  rec.equal(h.importer.snapshotModel(), state, "partial undo leaves the model unchanged");

  const highWater = h.naming.highWaterMark;
  const undone = h.importer.undoImport(imported.undoGroupId);
  rec.equal(undone.status, "undone", "atomic undo succeeds");
  rec.equal(undone.atomic.ok, true, "atomic undo validation passes");
  rec.equal(undone.orphanedValidOutputs, 0, "no orphan valid output remains");
  rec.equal(h.importer.features.length, 1, "only the earlier feature remains");
  rec.equal(h.importer.features[0].featureId, healthy.feature.featureId, "the earlier feature is untouched");
  rec.equal(h.naming.highWaterMark, highWater, "undo preserves the allocator high-water mark");

  const beforeRollback = h.importer.snapshotState();
  const beforeLastHealthy = h.importer.lastHealthyHash;
  const badTranslation = exactTranslation({ keys: ["SRC-INV-BAD1", "SRC-INV-BAD2"], sourceHash: SOURCE_HASH_C });
  badTranslation.sourceEntities[1].sourceEntityKind = "voxel";
  let rollbackError = null;
  try {
    commitImportDirect(h, {
      translation: badTranslation,
      sourceHash: SOURCE_HASH_C,
      sourceArtifactRef: "artifact-bad",
    });
  } catch (caught) {
    rollbackError = caught;
  }
  rec.equal(rollbackError?.code, "ERR_IDENTITY", "failed import allocation fails closed");
  rec.equal(h.importer.snapshotState(), beforeRollback, "failed rollback restores model and naming state exactly");
  rec.equal(h.importer.lastHealthyHash, beforeLastHealthy, "failed rollback leaves last-healthy unchanged");
  rec.equal(h.importer.features.length, 1, "failed rollback keeps the healthy feature count");
  return { id: "INV-3", statement, passed: rec.passed, checks: rec.assertions, evidence: { undoneOutputs: undone.outputsRemoved } };
}

function invariantMeshFidelity() {
  const rec = new Recorder({ id: "INV-4" });
  const statement = "Mesh imports remain mesh with their payload and provenance; no silent upgrade, downgrade or display-only loss is accepted.";
  const h = makeHarness();
  const translation = meshTranslation({ keys: ["SRC-INV-M1", "SRC-INV-M2"] });
  const imported = commitImportDirect(h, {
    translation,
    sourceHash: SOURCE_HASH_MESH,
    sourceArtifactRef: "artifact-mesh",
    format: "synthetic-mesh-v1",
  });
  for (const output of imported.outputs) {
    const source = translation.sourceEntities.find((entity) => entity.sourceEntityKey === output.provenance.sourceEntityKey);
    rec.equal(output.geometryKind, "mesh", "mesh kind is preserved");
    rec.equal(output.payloadTag, source.payloadTag, "mesh payload tag is preserved");
    rec.equal(stableStringify(output.payload), stableStringify(source.payload), "mesh payload is preserved");
    rec.equal(output.exactness, "mesh", "mesh exactness is preserved");
  }
  rec.equal(queryBrep(imported.outputs).status, "unsupported", "BRep queries are unsupported for mesh");
  const upgraded = clone(imported.outputs);
  upgraded[0].geometryKind = "solid";
  rec.check(!validateMaterializedOutputs(translation, upgraded).ok, "mesh -> solid is rejected");
  const downgraded = clone(imported.outputs);
  downgraded[0].payloadTag = "display/tessellation";
  downgraded[0].payload = { kind: "display", displayOnly: true };
  downgraded[0].displayOnly = true;
  rec.check(!validateMaterializedOutputs(translation, downgraded).ok, "mesh -> display-only tessellation is rejected");
  const lost = clone(imported.outputs);
  delete lost[0].payload;
  rec.check(!validateMaterializedOutputs(translation, lost).ok, "mesh payload loss is rejected");

  const hExact = makeHarness();
  const exact = commitImportDirect(hExact, {
    translation: exactTranslation({ keys: ["SRC-INV-E1"] }),
    sourceHash: SOURCE_HASH_A,
    sourceArtifactRef: "artifact-e",
  });
  rec.equal(exact.outputs.every((output) => output.geometryKind !== "mesh"), true, "exact imports are not downgraded to mesh");
  rec.equal(queryBrep(exact.outputs).status, "resolved", "BRep queries remain supported for exact outputs");
  return { id: "INV-4", statement, passed: rec.passed, checks: rec.assertions, evidence: { meshOutputs: imported.outputs.length } };
}

function invariantExportValidity() {
  const rec = new Recorder({ id: "INV-5" });
  const statement = "Export reads only valid pinned revisions, records full sourceOutputRef(s), and never falls back to head or last-healthy output.";
  const h = makeHarness();
  const validA = outputRef("feature-inv-export", "body", "rev-1");
  const validB = outputRef("feature-inv-export", "mesh", "rev-2");
  const head = outputRef("feature-inv-export", "body", "rev-3");
  seedRevision(h.revisions, { ref: validA, snapshot: SNAPSHOT_7 });
  seedRevision(h.revisions, { ref: validB, snapshot: SNAPSHOT_7, geometryKind: "mesh", exactness: "mesh", payloadTag: "mesh/synthetic" });
  seedRevision(h.revisions, { ref: head, snapshot: SNAPSHOT_8 });

  const exported = h.exporter.export(exportRequest({
    refs: [validA, validB],
    snapshot: SNAPSHOT_7,
    idempotencyKey: "inv-export-1",
  }));
  rec.equal(exported.status, "exported", "valid multi-output export succeeds");
  rec.equal(exported.manifest.sourceOutputRefs.length, 2, "all full source refs are recorded");
  rec.equal(exported.manifest.sourceOutputRefs, [validA, validB], "the manifest preserves both complete OutputRefs");
  rec.check(!has(exported.manifest, "sourceOutputRevision"), "the manifest never contains a bare revision");
  rec.check(exported.readLog.length === 2 && exported.readLog.every((entry) => entry.state === "valid"),
    "both pinned revisions were read as valid");
  rec.check(exported.readLog.every((entry) => entry.outputRevision !== "rev-3"),
    "the head revision was never read");

  for (const [state, revision] of [["faulted", "rev-faulted"], ["stale", "rev-stale"], ["partial", "rev-partial"]]) {
    const ref = outputRef("feature-inv-export", "body", revision);
    seedRevision(h.revisions, { ref, state, snapshot: SNAPSHOT_7 });
    const result = h.exporter.export(exportRequest({
      refs: [ref],
      snapshot: SNAPSHOT_7,
      idempotencyKey: `inv-export-${state}`,
    }));
    rec.equal(result.status, "rejected", `${state} export is rejected`);
    rec.equal(result.code, "ERR_OUTPUT_NOT_VALID", `${state} revision is not valid`);
    rec.equal(result.artifact, null, `${state} export produces no artifact`);
    rec.check(result.readLog.every((entry) => entry.outputRevision !== "rev-3"), `${state} export does not read head`);
  }

  const missing = h.exporter.export(exportRequest({
    refs: [outputRef("feature-inv-export", "body", "rev-missing")],
    snapshot: SNAPSHOT_7,
    idempotencyKey: "inv-export-missing",
  }));
  rec.equal(missing.code, "ERR_OUTPUT_REVISION_MISSING", "missing revision is rejected");

  const bare = h.exporter.export({
    sourceOutputRevision: "rev-1",
    sourceOutputRefs: undefined,
    snapshotContext: clone(SNAPSHOT_7),
    format: "synthetic-export-v1",
    targetDocumentRef: DOC_ID,
    actor: "actor-export",
    tenant: "tenant-a",
    idempotencyKey: "inv-export-bare",
  });
  rec.equal(bare.status, "rejected", "a bare source revision is rejected");
  rec.equal(bare.code, "ERR_BARE_SOURCE_REVISION", "bare revision has a stable code");
  rec.equal(bare.readLog.length, 0, "bare revision performs no read");

  const fallback = h.exporter.export(exportRequest({
    refs: [outputRef("feature-inv-export", "body", "rev-faulted")],
    snapshot: SNAPSHOT_7,
    fallbackPolicy: "head",
    idempotencyKey: "inv-export-fallback",
  }));
  rec.equal(fallback.status, "rejected", "head fallback is rejected");
  rec.equal(fallback.code, "ERR_EXPORT_FALLBACK_FORBIDDEN", "head fallback has a stable code");
  rec.equal(fallback.readLog.length, 0, "head fallback performs no read");

  const staleContext = h.exporter.export(exportRequest({
    refs: [validA],
    snapshot: SNAPSHOT_8,
    idempotencyKey: "inv-export-stale-context",
  }));
  rec.equal(staleContext.status, "rejected", "a mismatched snapshot context is rejected");
  rec.equal(staleContext.code, "ERR_STALE_SNAPSHOT_CONTEXT", "snapshot mismatch has a stable code");
  rec.equal(staleContext.artifact, null, "snapshot mismatch produces no artifact");
  return { id: "INV-5", statement, passed: rec.passed, checks: rec.assertions, evidence: { exports: ledger.exports.length } };
}

function invariantTranslatorBoundary() {
  const rec = new Recorder({ id: "INV-6" });
  const statement = "Translation is versioned and job-plane isolated: blocked formats/backends fail before queueing, quotas and idempotency are enforced, and only completed translations reach the model.";
  const h = makeHarness();

  for (const [format, code] of [
    ["STEP", "ERR_FORMAT_BLOCKED_LICENSE"],
    ["IGES", "ERR_FORMAT_NOT_IMPLEMENTED"],
    ["STL", "ERR_FORMAT_NOT_IMPLEMENTED"],
    ["DXF", "ERR_FORMAT_NOT_IMPLEMENTED"],
  ]) {
    let error = null;
    try {
      submitImportJob(h, {
        idempotencyKey: `blocked-${format}`,
        format,
        sourceRevision: "SRC-REV-1",
        sourceHash: SOURCE_HASH_A,
      });
    } catch (caught) {
      error = caught;
    }
    rec.equal(error?.code, code, `${format} fails closed with ${code}`);
    rec.equal(h.plane.size, 0, `${format} creates no job`);
    rec.equal(h.plane.queuedCount, 0, `${format} enters no queue`);
    ledger.blocked.push({ format, code, queued: false });
  }

  const boundary = validateTranslationBoundary({ translationPlacement: "ms-event-loop" });
  rec.equal(boundary.ok, false, "MS-loop translation placement is rejected");
  rec.equal(boundary.code, "ERR_MS_LOOP_TRANSLATION", "the topology rejection has a stable code");

  let backendError = null;
  try {
    h.registry.register({
      capability: {
        spiVersion: SPI_VERSION,
        backendId: "in-loop-backend",
        backendVersion: "1.0.0",
        formats: [{ format: "synthetic-exact-v1", directions: ["import"], exactness: "exact" }],
      },
      translate: () => ({}),
      runsInMsEventLoop: true,
    });
  } catch (caught) {
    backendError = caught;
  }
  rec.equal(backendError?.code, "ERR_MS_LOOP_TRANSLATION", "an in-loop translator registration is rejected");

  const hJob = makeHarness({
    translationFactory: (request) => exactTranslation({
      keys: ["SRC-INV-J1", "SRC-INV-J2"],
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      workUnits: 5,
    }),
  });
  const submitted = submitImportJob(hJob, {
    idempotencyKey: "inv-job-1",
    sourceRevision: "SRC-REV-INV",
    sourceHash: SOURCE_HASH_INV,
    byteLength: 2048,
    sourceArtifactId: "artifact-inv",
  });
  const duplicate = submitImportJob(hJob, {
    idempotencyKey: "inv-job-1",
    sourceRevision: "SRC-REV-INV",
    sourceHash: SOURCE_HASH_INV,
    byteLength: 2048,
    sourceArtifactId: "artifact-inv",
  });
  rec.equal(duplicate.deduplicated, true, "idempotent job submission is deduplicated");
  rec.equal(duplicate.job.jobId, submitted.job.jobId, "the deduplicated submit reuses the job");
  rec.equal(hJob.plane.size, 1, "only one job exists for the idempotency key");
  let conflict = null;
  try {
    submitImportJob(hJob, {
      idempotencyKey: "inv-job-1",
      sourceRevision: "SRC-REV-INV",
      sourceHash: SOURCE_HASH_INV,
      byteLength: 4096,
      sourceArtifactId: "artifact-inv",
    });
  } catch (caught) {
    conflict = caught;
  }
  rec.equal(conflict?.code, "ERR_IDEMPOTENCY_CONFLICT", "a conflicting idempotency key is rejected");

  const run = runImportJob(hJob, submitted.job.jobId);
  rec.equal(run.state, "succeeded", "the job-plane translation succeeds");
  rec.equal(run.msEventLoopBlocked, false, "the MS event loop is not blocked");
  rec.check(run.eventLoopTicks.after > run.eventLoopTicks.before, "the event loop keeps ticking");
  rec.check(run.interleavedTicks >= 5, "translation work units interleave with event-loop ticks");
  rec.equal(run.modelWrites, 0, "the job plane performs zero model writes");
  rec.equal(run.job.translator.spiVersion, SPI_VERSION, "the job binds the versioned SPI envelope");
  rec.check(run.job.audit.some((entry) => entry.event === "state:queued") &&
    run.job.audit.some((entry) => entry.event === "state:running") &&
    run.job.audit.some((entry) => entry.event === "state:succeeded"),
  "the job audit records queued/running/succeeded");
  rec.check(run.job.audit.every((entry, index) => entry.seq === index + 1), "audit sequence is append-only and monotonic");
  rec.check(Number.isSafeInteger(run.job.limits.maxSourceBytes) && Number.isSafeInteger(run.job.limits.maxWorkUnits),
    "quota fields are present on the job");
  rec.equal(hJob.importer.features.length, 0, "the job plane never writes the model directly");
  hJob.session.evaluateImport(run, {
    format: "synthetic-exact-v1",
    sourceHash: SOURCE_HASH_INV,
    sourceArtifactRef: "artifact-inv",
    sourceRevision: "SRC-REV-INV",
  });
  rec.equal(hJob.importer.features.length, 1, "only the completed translation enters import evaluation");

  const hQuota = makeHarness({
    quota: { maxSourceBytes: 1_000_000, maxWorkUnits: 2 },
    translationFactory: (request) => exactTranslation({
      sourceRevision: request.sourceRevision,
      sourceHash: request.sourceHash,
      workUnits: 5,
    }),
  });
  const quotaSubmit = submitImportJob(hQuota, {
    idempotencyKey: "inv-job-quota",
    sourceRevision: "SRC-REV-INV",
    sourceHash: SOURCE_HASH_INV,
  });
  const quotaRun = runImportJob(hQuota, quotaSubmit.job.jobId);
  rec.equal(quotaRun.state, "failed", "work-unit quota failure fails the job");
  rec.equal(quotaRun.code, "ERR_QUOTA_WORK_UNITS", "quota failure has a stable code");
  rec.equal(quotaRun.job.resultCasLocators.length, 0, "quota failure promotes no artifact");
  rec.equal(hQuota.importer.features.length, 0, "quota failure writes no model state");

  const hBytes = makeHarness({ quota: { maxSourceBytes: 10, maxWorkUnits: 100 } });
  let byteError = null;
  try {
    submitImportJob(hBytes, {
      idempotencyKey: "inv-job-bytes",
      sourceRevision: "SRC-REV-INV",
      sourceHash: SOURCE_HASH_INV,
      byteLength: 1024,
    });
  } catch (caught) {
    byteError = caught;
  }
  rec.equal(byteError?.code, "ERR_QUOTA_SOURCE_BYTES", "source-byte quota is enforced before queueing");
  rec.equal(hBytes.plane.size, 0, "source-byte quota creates no job");

  const hFailed = makeHarness({ translationFactory: () => failedTranslation() });
  const failedSubmit = submitImportJob(hFailed, {
    idempotencyKey: "inv-job-failed",
    sourceRevision: "SRC-REV-FAIL",
    sourceHash: SOURCE_HASH_JOB,
  });
  const failedRun = runImportJob(hFailed, failedSubmit.job.jobId);
  rec.equal(failedRun.state, "failed", "failed translation is a failed job");
  rec.equal(failedRun.translation, null, "failed translation result is never exposed");
  let sessionError = null;
  try {
    hFailed.session.evaluateImport(failedRun);
  } catch (caught) {
    sessionError = caught;
  }
  rec.equal(sessionError?.code, "ERR_TRANSLATION_NOT_COMPLETE", "failed translation cannot enter evaluation");
  rec.equal(hFailed.importer.features.length, 0, "failed translation writes no model state");

  const hCancel = makeHarness();
  const cancelSubmit = submitImportJob(hCancel, {
    idempotencyKey: "inv-job-cancel",
    sourceRevision: "SRC-REV-1",
    sourceHash: SOURCE_HASH_A,
  });
  hCancel.plane.cancel(cancelSubmit.job.jobId);
  const cancelRun = runImportJob(hCancel, cancelSubmit.job.jobId);
  rec.equal(cancelRun.state, "cancelled", "cancelled job never translates");
  rec.equal(hCancel.importer.features.length, 0, "cancelled job writes no model state");

  return {
    id: "INV-6",
    statement,
    passed: rec.passed,
    checks: rec.assertions,
    evidence: {
      blockedFormats: ledger.blocked.length,
      jobState: run.state,
      interleavedTicks: run.interleavedTicks,
      quotaFailures: 2,
      cancelled: cancelRun.state,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Case registry and runner                                          */
/* ------------------------------------------------------------------ */

const handlers = new Map([
  ["interop-import-undo", caseImportUndo],
  ["interop-import-partial-undo", caseImportPartialUndo],
  ["interop-import-rollback", caseImportRollback],
  ["interop-origin-imported", caseOriginImported],
  ["interop-import-no-provenance", caseImportNoProvenance],
  ["interop-regenerated-ids", caseRegeneratedIds],
  ["interop-source-id-reuse", caseSourceIdReuse],
  ["interop-reimport-remap", caseReimportRemap],
  ["interop-reimport-silent-retarget", caseReimportSilentRetarget],
  ["interop-mesh-fidelity", caseMeshFidelity],
  ["interop-mesh-kind-loss", caseMeshKindLoss],
  ["interop-export-valid-revision", caseExportValidRevision],
  ["interop-export-faulted-revision", caseExportFaultedRevision],
  ["interop-translation-job-plane", caseTranslationJobPlane],
  ["interop-translation-in-ms-loop", caseTranslationInMsLoop],
]);

function executeCase(caseDef) {
  const recorder = new Recorder(caseDef);
  const handler = handlers.get(caseDef.id);
  let outcome = "missing-handler";

  if (!handler) {
    recorder.fail(`no executable handler for fixture case ${caseDef.id}`);
  } else {
    try {
      outcome = handler(recorder);
    } catch (error) {
      recorder.fail(`uncaught error: ${error?.stack ?? error?.message ?? String(error)}`);
      outcome = "crashed";
    }
  }

  if (outcome !== caseDef.expectedOutcome) {
    recorder.fail(`observed outcome ${outcome} differs from fixture expectedOutcome ${caseDef.expectedOutcome}`);
  }

  return {
    id: caseDef.id,
    kind: caseDef.kind,
    negative: caseDef.negative,
    expectedOutcome: caseDef.expectedOutcome,
    outcome,
    passed: recorder.passed,
    assertionCount: recorder.assertions.length,
    assertions: recorder.assertions,
  };
}

/* ------------------------------------------------------------------ */
/* Entry point                                                       */
/* ------------------------------------------------------------------ */

const jsonOutput = process.argv.includes("--json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const fixtureIds = fixture.cases.map((caseDef) => caseDef.id);

const results = fixture.cases.map(executeCase);
const executedIds = results.map((result) => result.id);
const coveragePass =
  executedIds.length === fixture.cases.length &&
  new Set(executedIds).size === executedIds.length &&
  fixtureIds.every((id) => executedIds.includes(id)) &&
  executedIds.every((id) => fixtureIds.includes(id));

const invariantRuns = [];
for (const factory of [
  invariantImportProvenance,
  invariantIdentityRemap,
  invariantUndoAtomicity,
  invariantMeshFidelity,
  invariantExportValidity,
  invariantTranslatorBoundary,
]) {
  try {
    invariantRuns.push(factory());
  } catch (error) {
    const id = factory.name.replace(/^invariant/, "INV-");
    invariantRuns.push({
      id,
      statement: "invariant scenario failed to execute",
      passed: false,
      checks: [{ ok: false, message: `uncaught error: ${error?.stack ?? error?.message ?? String(error)}` }],
    });
  }
}

const casePassCount = results.filter((result) => result.passed).length;
const invariantPassCount = invariantRuns.filter((invariant) => invariant.passed).length;
const finalPass = coveragePass && casePassCount === results.length && invariantPassCount === invariantRuns.length;

if (jsonOutput) {
  const report = {
    suite: fixture.suite,
    harness: "MAP-I23",
    fixture: fixtureDisplay,
    fixtureStatus: fixture.status,
    executable: "scripts/map-harness/run-interop.mjs",
    synthetic: true,
    productEvidence: false,
    coverage: {
      expected: fixture.cases.length,
      executed: executedIds.length,
      unique: new Set(executedIds).size,
      passed: coveragePass,
      ids: executedIds,
    },
    cases: results,
    invariants: invariantRuns,
    summary: {
      cases: results.length,
      casesPassed: casePassCount,
      casesFailed: results.length - casePassCount,
      invariants: invariantRuns.length,
      invariantsPassed: invariantPassCount,
      coverage: coveragePass ? "PASS" : "FAIL",
      status: finalPass ? "PASS" : "FAIL",
    },
    limitation:
      "Synthetic interop harness only; no real translator, briefcase, kernel, MS loop, network or format/licence capability is exercised or claimed.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I23 interop executable harness (synthetic job plane / import identity; tooling only)");
  console.log(`fixture: ${fixtureDisplay} (${fixture.cases.length} cases, status=${fixture.status})`);
  console.log("");
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id} [${result.outcome}] ` +
      `expected=${result.expectedOutcome} negative=${result.negative} checks=${result.assertionCount}`);
    if (!result.passed) {
      for (const assertion of result.assertions.filter((entry) => !entry.ok)) {
        const detail = assertion.detail
          ? ` :: ${String(assertion.detail).split("\n")[0]}`
          : "";
        console.log(`  - ${assertion.message}${detail}`);
      }
    }
  }
  console.log("");
  console.log(`Coverage: ${coveragePass ? "PASS" : "FAIL"} ` +
    `(${executedIds.length}/${fixture.cases.length} fixture case IDs executed exactly once)`);
  console.log("Invariant assertions:");
  for (const invariant of invariantRuns) {
    console.log(`  ${invariant.passed ? "PASS" : "FAIL"} ${invariant.id} ${invariant.statement}`);
    if (!invariant.passed) {
      for (const check of invariant.checks.filter((entry) => !entry.ok)) {
        console.log(`    - ${check.message}${check.detail ? `: ${check.detail}` : ""}`);
      }
    }
  }
  console.log("");
  console.log(`Summary: ${casePassCount}/${results.length} cases PASS; ` +
    `${invariantPassCount}/${invariantRuns.length} invariants PASS; coverage ${coveragePass ? "PASS" : "FAIL"}.`);
  console.log("Note: synthetic interop harness only; not a real translator, briefcase, kernel or product capability.");
}

process.exit(finalPass ? 0 : 1);
