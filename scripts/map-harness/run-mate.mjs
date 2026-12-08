#!/usr/bin/env node
/**
 * Executable mate/assembly identity harness slice for MAP-I24.
 *
 * Tooling only: this drives the synthetic reference model in
 * `lib/mate-service.mjs`. It is not product code, not kernel evidence, and not
 * a substitute for the real stack. Deterministic: no timers, randomness,
 * network, or live services.
 *
 * Every one of the 12 skeleton fixture cases in `corpus/mate/identity.json` is
 * mapped 1:1 to a behavioral scenario and executed exactly once; the observed
 * outcome is compared with the fixture's expectedOutcome. In addition, seven
 * explicit invariant assertion groups execute beyond the fixture outcomes:
 * connector first-class identity, the 10-type DOF catalog, Width = 2 residual
 * DOF, Tangent/Width Relations exclusion, assembly insertion preserving
 * PartId, the independent solver-neutral 3D contract, and the no-bare-id /
 * no-nearest fallback policy.
 *
 * Usage:
 *   node scripts/map-harness/run-mate.mjs
 *   node scripts/map-harness/run-mate.mjs --json
 *
 * Exit code: 0 when every case, the exact case-ID coverage, and every
 * invariant assertion pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  IDENTITY_FRAME,
  MATE_CATALOG,
  MATE_TYPES,
  MateError,
  MateModel,
  MateSolver3D,
  MateSolver3DContract,
  RESOLVER_POLICY,
  SketchSolver2DContract,
  SOLVER_BOUNDARY,
  mateDofSet,
  parseMateConnectorReference,
  validateSolveRequest,
} from "./lib/mate-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "mate", "identity.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const invariantRelative = "invariants.json";

const ALLOWED_OUTCOMES = new Set(["exact-target", "fail-closed", "unsupported"]);
const FAIL_CLOSED_STATUSES = Object.freeze(["stale", "ambiguous", "unsupported"]);
const POSITIONAL_REASON = "positional-reference-unsupported";
const IDENTITY_ROTATION = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

class CheckFailure extends Error {}

class CheckContext {
  constructor(label) {
    this.label = label;
    this.checks = 0;
    this.notes = [];
  }

  check(label, condition, detail) {
    this.checks += 1;
    if (!condition) {
      throw new CheckFailure(detail ? `${label}: ${detail}` : label);
    }
  }

  equal(label, actual, expected) {
    this.check(label, Object.is(actual, expected), `expected ${formatValue(expected)}, got ${formatValue(actual)}`);
  }

  deepEqual(label, actual, expected) {
    const actualJson = JSON.stringify(actual);
    const expectedJson = JSON.stringify(expected);
    this.check(label, actualJson === expectedJson, `expected ${expectedJson}, got ${actualJson}`);
  }

  note(message) {
    this.notes.push(message);
  }
}

function formatValue(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === undefined) return "undefined";
  return JSON.stringify(value);
}

// ---------------------------------------------------------------------------
// Synthetic world builders
// ---------------------------------------------------------------------------

function identityFrame(origin = [0, 0, 0]) {
  return {
    origin: [...origin],
    xAxis: [...IDENTITY_FRAME.xAxis],
    yAxis: [...IDENTITY_FRAME.yAxis],
    zAxis: [...IDENTITY_FRAME.zAxis],
  };
}

function ownerLineage(bodyId, geometryOpId = "op-extrude-base") {
  return {
    queryKind: "ownerBody",
    nodeId: `owner:${bodyId}`,
    ownerBodyId: bodyId,
    resolvedOwnerCount: 1,
    geometryOpIds: [geometryOpId],
  };
}

function attachToLineage(planeId, geometryOpId = "op-plane-base") {
  return {
    queryKind: "entity",
    entityKind: "plane",
    nodeId: `attach:${planeId}`,
    resolvedEntityIds: [planeId],
    geometryOpIds: [geometryOpId],
  };
}

function pinnedScope(documentId, versionRef = "v1", extra = {}) {
  return {
    documentRef: documentId,
    workspaceRef: "ps-main",
    versionRef,
    configContext: "default",
    ...extra,
  };
}

function createConnector(model, overrides = {}) {
  const bodyId = overrides.bodyId ?? "body-base";
  return model.createConnector({
    featureId: "feature-plane-a",
    portId: "mateConnector",
    outputRevision: 1,
    bodyId,
    name: "plane-connector",
    owner: ownerLineage(bodyId),
    attachTo: attachToLineage("plane-face-a"),
    frame: identityFrame(),
    ...overrides,
  });
}

function createBodyConnector(model, { bodyId, featureId, frame }) {
  return model.createConnector({
    featureId,
    portId: "mateConnector",
    outputRevision: 1,
    bodyId,
    name: `${featureId}:connector`,
    owner: ownerLineage(bodyId, featureId),
    attachTo: null,
    frame: frame ?? identityFrame(),
  });
}

function identityPlacement(translation) {
  return { rotation: [...IDENTITY_ROTATION], translation: [...translation] };
}

function buildConsumedModel(documentId, { versionRef = "v7" } = {}) {
  const model = new MateModel({ documentId, versionRef });
  const direction = createConnector(model, {
    featureId: "feature-plane-direction",
    name: "extrude-direction",
    frame: identityFrame([1, 0, 0]),
  });
  model.createExtrude({
    featureId: "feature-extrude-1",
    directionConnectorId: direction.connectorId,
    outputRevision: 2,
  });
  const mirrorSource = createConnector(model, {
    featureId: "feature-plane-mirror",
    name: "mirror-plane-connector",
    frame: identityFrame([2, 0, 0]),
  });
  const mirror = model.evaluateMirror({
    featureId: "feature-mirror-1",
    sourceConnectorId: mirrorSource.connectorId,
    outputRevision: 3,
  });
  const axis = createConnector(model, {
    featureId: "feature-plane-pattern",
    name: "pattern-axis",
    frame: identityFrame([3, 0, 0]),
  });
  const pattern = model.evaluatePattern({
    featureId: "feature-pattern-1",
    axisConnectorId: axis.connectorId,
    instanceNames: ["p0", "p1"],
    outputRevision: 4,
  });
  return { model, direction, mirrorSource, mirror, axis, pattern };
}

function buildMateFixture(documentId, type, {
  grounded = true,
  tabs = 0,
  offsets = [],
  limits,
} = {}) {
  const model = new MateModel({ documentId, versionRef: "v5" });
  const baseOccurrence = model.insertInstance({
    partId: "part-base",
    bodyIds: ["body-base"],
    sourceScope: pinnedScope("doc-parts", "v2"),
    initialPlacement: identityPlacement([0, 0, 0]),
    grounded,
  });
  const movingOccurrence = model.insertInstance({
    partId: "part-moving",
    bodyIds: ["body-moving"],
    sourceScope: pinnedScope("doc-parts", "v2"),
    initialPlacement: identityPlacement([5, 0, 0]),
    grounded: false,
  });
  const baseConnector = createBodyConnector(model, {
    bodyId: "body-base",
    featureId: "feature-mc-base",
    frame: identityFrame([0, 0, 0]),
  });
  const movingConnector = createBodyConnector(model, {
    bodyId: "body-moving",
    featureId: "feature-mc-moving",
    frame: identityFrame([5, 0, 0]),
  });

  let endpoints;
  if (type === "Tangent") {
    endpoints = {
      a: {
        occurrencePath: baseOccurrence.occurrencePath,
        geometry: {
          nodeId: "contact-face-a",
          resolvedEntityIds: ["face-a"],
          geometryOpIds: ["op-face-a"],
        },
      },
      b: {
        occurrencePath: movingOccurrence.occurrencePath,
        geometry: {
          nodeId: "contact-face-b",
          resolvedEntityIds: ["face-b"],
          geometryOpIds: ["op-face-b"],
        },
      },
    };
  } else {
    endpoints = {
      a: {
        occurrencePath: baseOccurrence.occurrencePath,
        connector: model.reference(baseConnector.connectorId),
        expectedOutputRevision: 1,
      },
      b: {
        occurrencePath: movingOccurrence.occurrencePath,
        connector: model.reference(movingConnector.connectorId),
        expectedOutputRevision: 1,
      },
    };
    if (tabs > 0) {
      endpoints.auxiliary = [];
      for (let index = 0; index < tabs; index += 1) {
        const tabConnector = createBodyConnector(model, {
          bodyId: "body-base",
          featureId: `feature-mc-tab-${index}`,
          frame: identityFrame([index + 1, 0, 0]),
        });
        endpoints.auxiliary.push({
          role: "tab",
          occurrencePath: baseOccurrence.occurrencePath,
          connector: model.reference(tabConnector.connectorId),
          expectedOutputRevision: 1,
        });
      }
    }
  }

  const mate = model.createMate({
    assemblyScope: "asm-main",
    type,
    endpoints,
    offsets,
    limits: limits ?? { limitsState: "disabled", entries: [] },
  });
  return { model, baseOccurrence, movingOccurrence, baseConnector, movingConnector, mate };
}

function buildTwoRevoluteFixture(documentId) {
  const model = new MateModel({ documentId, versionRef: "v5" });
  const occurrenceA = model.insertInstance({
    partId: "part-a",
    bodyIds: ["body-a"],
    sourceScope: pinnedScope("doc-parts", "v2"),
    initialPlacement: identityPlacement([0, 0, 0]),
    grounded: true,
  });
  const occurrenceB = model.insertInstance({
    partId: "part-b",
    bodyIds: ["body-b"],
    sourceScope: pinnedScope("doc-parts", "v2"),
    initialPlacement: identityPlacement([10, 0, 0]),
    grounded: false,
  });
  const occurrenceC = model.insertInstance({
    partId: "part-c",
    bodyIds: ["body-c"],
    sourceScope: pinnedScope("doc-parts", "v2"),
    initialPlacement: identityPlacement([20, 0, 0]),
    grounded: false,
  });
  const connectorA = createBodyConnector(model, { bodyId: "body-a", featureId: "feature-mc-a" });
  const connectorB = createBodyConnector(model, { bodyId: "body-b", featureId: "feature-mc-b" });
  const connectorC = createBodyConnector(model, { bodyId: "body-c", featureId: "feature-mc-c" });
  const mateAB = model.createMate({
    assemblyScope: "asm-main",
    type: "Revolute",
    endpoints: {
      a: { occurrencePath: occurrenceA.occurrencePath, connector: model.reference(connectorA.connectorId), expectedOutputRevision: 1 },
      b: { occurrencePath: occurrenceB.occurrencePath, connector: model.reference(connectorB.connectorId), expectedOutputRevision: 1 },
    },
  });
  const mateBC = model.createMate({
    assemblyScope: "asm-main",
    type: "Revolute",
    endpoints: {
      a: { occurrencePath: occurrenceB.occurrencePath, connector: model.reference(connectorB.connectorId), expectedOutputRevision: 1 },
      b: { occurrencePath: occurrenceC.occurrencePath, connector: model.reference(connectorC.connectorId), expectedOutputRevision: 1 },
    },
  });
  return { model, occurrenceA, occurrenceB, occurrenceC, mateAB, mateBC };
}

function seedFor(fixture, translation = [5, 0, 0]) {
  return [{
    occurrencePath: fixture.movingOccurrence.occurrencePath,
    placement: identityPlacement(translation),
  }];
}

// ---------------------------------------------------------------------------
// Assertion helpers
// ---------------------------------------------------------------------------

function resolvedTo(ctx, result, expectedId, label) {
  ctx.equal(`${label}: status`, result.status, "resolved");
  ctx.equal(`${label}: targetId`, result.targetId, expectedId);
  return result;
}

function failClosed(ctx, result, label, options = {}) {
  const allowed = options.allowed ?? FAIL_CLOSED_STATUSES;
  ctx.check(
    `${label}: fail-closed status`,
    allowed.includes(result.status),
    `expected one of ${allowed.join("|")}, got ${result.status}`,
  );
  ctx.equal(`${label}: targetId`, result.targetId, null);
  for (const forbiddenId of options.forbidden ?? []) {
    ctx.check(`${label}: not retargeted to ${forbiddenId}`, result.targetId !== forbiddenId);
  }
  if (options.reason !== undefined) ctx.equal(`${label}: reason`, result.reason, options.reason);
  if (options.detail !== undefined) ctx.equal(`${label}: detail`, result.detail, options.detail);
  return result;
}

function mateError(ctx, fn, label, options = {}) {
  let error = null;
  try {
    fn();
  } catch (caught) {
    if (!(caught instanceof MateError)) throw caught;
    error = caught;
  }
  ctx.check(`${label}: throws MateError`, error !== null, "call returned normally");
  if (!error) return null;
  if (options.status !== undefined) ctx.equal(`${label}: status`, error.status, options.status);
  if (options.reason !== undefined) ctx.equal(`${label}: reason`, error.reason, options.reason);
  for (const connectorId of options.missingConnectorIds ?? []) {
    ctx.check(
      `${label}: missing includes ${connectorId}`,
      (error.missing ?? []).some((entry) => (entry?.connectorId ?? entry) === connectorId),
      JSON.stringify(error.missing ?? []),
    );
  }
  return error;
}

// ---------------------------------------------------------------------------
// 12 fixture scenarios. Each key is a fixture case ID; the return value is the
// observed outcome compared against the fixture's expectedOutcome.
// ---------------------------------------------------------------------------

const scenarios = {
  "mate-roundtrip-mirror": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-roundtrip-mirror", versionRef: "v3" });
    const source = createConnector(model, {
      name: "mirror-plane-connector",
      featureId: "feature-plane-mirror",
      frame: identityFrame([1, 2, 3]),
    });
    const mirror = model.evaluateMirror({
      featureId: "feature-mirror-1",
      sourceConnectorId: source.connectorId,
      outputRevision: 2,
    });
    const sourceRef = model.reference(source.connectorId);
    const mirroredRef = model.reference(mirror.mirroredConnectorId);

    ctx.equal("source is a mateConnector output entity", sourceRef.outputRef.kind, "mateConnector");
    ctx.equal("source carries the owning BodyId", sourceRef.bodyId, "body-base");
    ctx.equal("source owner query resolved uniquely", sourceRef.owner.resolvedOwnerCount, 1);
    ctx.deepEqual("source attachTo lineage points at the mirror plane", sourceRef.attachTo.resolvedEntityIds, ["plane-face-a"]);

    const serialized = model.serialize();
    const reopened = MateModel.fromJSON(serialized);
    ctx.equal("cold open state is byte-stable", reopened.serialize(), serialized);

    const resolvedSource = resolvedTo(
      ctx,
      reopened.resolveConnector(sourceRef),
      source.connectorId,
      "source mirror-plane connector after cold open",
    );
    ctx.deepEqual("source owner lineage round-trips", resolvedSource.connector.owner, source.owner);
    ctx.deepEqual("source attachTo lineage round-trips", resolvedSource.connector.attachTo, source.attachTo);
    ctx.deepEqual("source frame round-trips", resolvedSource.connector.frame, source.frame);
    ctx.equal(
      "source declared output revision round-trips",
      resolvedSource.connector.outputRef.outputRevision,
      1,
    );

    const resolvedMirror = resolvedTo(
      ctx,
      reopened.resolveConnector(mirroredRef),
      mirror.mirroredConnectorId,
      "mirror-derived connector after cold open",
    );
    ctx.equal("mirror lineage records the source identity", resolvedMirror.connector.lineage.mirroredFrom, source.connectorId);
    ctx.equal("mirror lineage records the mirror feature", resolvedMirror.connector.lineage.mirrorFeatureId, "feature-mirror-1");
    ctx.equal("mirrored output revision is declared", resolvedMirror.connector.outputRef.outputRevision, 2);
    ctx.deepEqual("mirrored frame is the explicit reflection", resolvedMirror.connector.frame, {
      origin: [1, 2, 3],
      xAxis: [-1, 0, 0],
      yAxis: [0, 1, 0],
      zAxis: [0, 0, -1],
    });
    ctx.check(
      "mirrored identity is distinct from the source identity",
      mirroredRef.connectorId !== source.connectorId,
    );
    ctx.check(
      "mirror evaluation did not displace the source connector",
      resolvedSource.targetId === source.connectorId,
    );

    ctx.note("mirror-plane connector identity/owner/frame and explicit mirror lineage survive serialize+resolve");
    return "exact-target";
  },

  "mate-mirror-nearest-plane": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-mirror-nearest", versionRef: "v3" });
    const source = createConnector(model, {
      name: "mirror-plane-connector",
      featureId: "feature-plane-mirror",
      frame: identityFrame([1, 2, 3]),
    });
    const staleReference = model.reference(source.connectorId);
    model.retireConnector(source.connectorId, { reason: "stale-connector-name" });

    const coincident = createConnector(model, {
      name: "coincident-plane-connector",
      featureId: "feature-plane-coincident",
      frame: identityFrame([1, 2, 3]),
    });
    ctx.deepEqual("coincident connector shares the stale frame", coincident.frame, source.frame);

    const stale = failClosed(ctx, model.resolveConnector(staleReference), "stale mirror-plane connector", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [coincident.connectorId],
    });
    ctx.equal("stale connector resolution returns no target", stale.targetId, null);

    failClosed(
      ctx,
      model.resolveConnector({ ...staleReference, nearest: { origin: [1, 2, 3] } }),
      "nearest-plane hint",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    failClosed(
      ctx,
      model.resolveConnector({ nearestPlane: { origin: [1, 2, 3], zAxis: [0, 0, 1] }, name: "mirror-plane-connector" }),
      "bare nearest-plane query",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    resolvedTo(
      ctx,
      model.resolveConnector(model.reference(coincident.connectorId)),
      coincident.connectorId,
      "coincident connector control",
    );

    ctx.note("retired mirror-plane name stays stale; the coincident connector is never selected as a fallback");
    return "fail-closed";
  },

  "mate-roundtrip-pattern-axis": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-roundtrip-pattern", versionRef: "v4" });
    const axis = createConnector(model, {
      name: "pattern-axis",
      featureId: "feature-plane-pattern",
      frame: identityFrame([2, 0, 0]),
    });
    const pattern = model.evaluatePattern({
      featureId: "feature-pattern-1",
      axisConnectorId: axis.connectorId,
      instanceNames: ["inst-a", "inst-b", "inst-c"],
      outputRevision: 5,
    });

    ctx.equal("pattern keeps the axis connector identity", pattern.axisConnectorId, axis.connectorId);
    ctx.equal("pattern produced the requested instance count", pattern.instances.length, 3);
    ctx.equal(
      "pattern instance identities are distinct",
      new Set(pattern.instances.map((instance) => instance.connectorId)).size,
      3,
    );
    ctx.check(
      "every pattern instance has an explicit FeatureInstanceId",
      pattern.instances.every((instance) => typeof instance.featureInstanceId === "string" && instance.featureInstanceId.length > 0),
    );

    const axisReference = model.reference(axis.connectorId);
    const instanceReferences = pattern.instances.map((instance) => model.reference(instance.connectorId));
    const serialized = model.serialize();
    const reopened = MateModel.fromJSON(serialized);
    ctx.equal("pattern history state is byte-stable", reopened.serialize(), serialized);

    resolvedTo(ctx, reopened.resolveConnector(axisReference), axis.connectorId, "pattern axis after cold open");
    for (const [index, reference] of instanceReferences.entries()) {
      const instance = pattern.instances[index];
      const resolved = resolvedTo(
        ctx,
        reopened.resolveConnector(reference),
        instance.connectorId,
        `pattern instance ${index}`,
      );
      ctx.equal(`instance ${index}: explicit pattern lineage`, resolved.connector.lineage.patternOf, axis.connectorId);
      ctx.equal(
        `instance ${index}: FeatureInstanceId is persistent`,
        resolved.connector.lineage.featureInstanceId,
        instance.featureInstanceId,
      );
      ctx.equal(`instance ${index}: instanceName is lineage metadata`, resolved.connector.lineage.instanceName, instance.instanceName);
      ctx.equal(`instance ${index}: instanceIndex is metadata`, resolved.connector.lineage.instanceIndex, index);
    }
    ctx.check(
      "axis connector remains active after pattern history",
      reopened.exportState().connectors.some((record) => record.connectorId === axis.connectorId),
    );

    ctx.note("pattern axis keeps identity; every copied instance carries explicit FeatureInstanceId lineage across reopen");
    return "exact-target";
  },

  "mate-pattern-axis-index": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-pattern-axis-index", versionRef: "v4" });
    const axis = createConnector(model, {
      name: "pattern-axis",
      featureId: "feature-plane-pattern",
    });
    const first = model.evaluatePattern({
      featureId: "feature-pattern-1",
      axisConnectorId: axis.connectorId,
      instanceNames: ["a", "b"],
      outputRevision: 1,
    });
    const removedReference = model.reference(first.instances[1].connectorId);
    const second = model.evaluatePattern({
      featureId: "feature-pattern-1",
      axisConnectorId: axis.connectorId,
      instanceNames: ["a", "c"],
      outputRevision: 2,
    });
    ctx.equal(
      "surviving instance keeps its persistent identity",
      second.instances[0].connectorId,
      first.instances[0].connectorId,
    );
    ctx.check(
      "removed instance identity is not reused for the replacement",
      second.instances[1].connectorId !== first.instances[1].connectorId,
    );
    ctx.deepEqual("removed instance names are recorded", second.removed, ["b"]);

    const activeIds = [axis.connectorId, ...second.instances.map((instance) => instance.connectorId)];
    const stale = failClosed(ctx, model.resolveConnector(removedReference), "removed pattern instance reference", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: activeIds,
    });
    ctx.check(
      "removed instance never silently resolves to another axis instance",
      stale.targetId === null && !activeIds.includes(stale.targetId),
    );
    failClosed(
      ctx,
      model.resolveConnector({ instanceIndex: 1, axisConnectorId: axis.connectorId }),
      "bare instance-array index",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    failClosed(
      ctx,
      model.resolveConnector({ ...removedReference, instanceIndex: 1 }),
      "stale instance reference plus index hint",
      { allowed: ["stale", "unsupported"], forbidden: activeIds },
    );

    ctx.note("pattern membership change retires the removed instance; bare array indexes are not references");
    return "fail-closed";
  },

  "mate-roundtrip-extrude-direction": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-roundtrip-extrude", versionRef: "v8" });
    const direction = createConnector(model, {
      name: "extrude-direction",
      featureId: "feature-plane-extrude",
      frame: identityFrame([0, 0, 0]),
    });
    const feature = model.createExtrude({
      featureId: "feature-extrude-1",
      directionConnectorId: direction.connectorId,
      outputRevision: 3,
    });
    ctx.equal(
      "extrude direction reference pins the connector output revision",
      feature.directionRef.expectedOutputRevision,
      1,
    );
    const built = model.rebuildExtrude("feature-extrude-1");
    ctx.equal("extrude rebuild succeeds", built.status, "built");
    ctx.equal("direction connector identity is the named connector", built.directionConnectorId, direction.connectorId);
    ctx.deepEqual("direction is the connector frame z axis", built.direction, direction.frame.zAxis);
    ctx.equal("build selected by persistent reference", built.selectedBy, "reference");
    ctx.equal("no geometric fallback was used", built.fallbackUsed, false);

    const reopened = MateModel.fromJSON(model.serialize());
    const rebuilt = reopened.rebuildExtrude("feature-extrude-1");
    ctx.equal("reopened rebuild keeps the connector identity", rebuilt.directionConnectorId, built.directionConnectorId);
    ctx.deepEqual("reopened rebuild keeps the direction", rebuilt.direction, built.direction);
    ctx.equal("reopened rebuild keeps the output revision", rebuilt.outputRevision, built.outputRevision);

    ctx.note("extrude direction resolves from the same named connector and output revision without geometric guessing");
    return "exact-target";
  },

  "mate-extrude-direction-closest": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-extrude-closest", versionRef: "v8" });
    const direction = createConnector(model, {
      name: "extrude-direction",
      featureId: "feature-plane-extrude",
      frame: identityFrame([0, 0, 0]),
    });
    const similar = createConnector(model, {
      name: "similar-direction-connector",
      featureId: "feature-plane-similar",
      frame: identityFrame([0.001, 0, 0]),
    });
    ctx.deepEqual(
      "similar connector has the same frame direction",
      similar.frame.zAxis,
      direction.frame.zAxis,
    );
    const feature = model.createExtrude({
      featureId: "feature-extrude-1",
      directionConnectorId: direction.connectorId,
      outputRevision: 3,
    });
    const storedReference = feature.directionRef;

    model.retireConnector(direction.connectorId, { reason: "direction-connector-removed" });
    const built = model.rebuildExtrude("feature-extrude-1");
    ctx.equal("rebuild fails closed", built.status, "failed");
    ctx.equal("failed rebuild selects no connector", built.directionConnectorId, null);
    ctx.equal("failed rebuild returns no direction", built.direction, null);
    ctx.equal("failed rebuild reports the stale reference", built.reason, "deleted");
    ctx.check("the similar connector was not selected", built.directionConnectorId !== similar.connectorId);

    failClosed(
      ctx,
      model.resolveConnector({ ...storedReference, nearestDirection: similar.frame.zAxis }),
      "closest-direction hint",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    ctx.deepEqual(
      "resolver policy exposes no geometric fallbacks",
      MateModel.RESOLVER_POLICY.geometricFallbacks,
      [],
    );

    ctx.note("missing direction connector fails closed; the similar-direction connector is never chosen");
    return "fail-closed";
  },

  "mate-copy-remap": (ctx) => {
    const { model, direction, mirror, axis, pattern } = buildConsumedModel("doc-mate-copy-source");
    const before = model.exportState();
    const sourceIds = before.connectors.map((record) => record.connectorId).sort();

    const result = model.copyTo({ documentId: "doc-mate-copy-target" });
    ctx.equal("copy mode is recorded", result.mode, "copy");
    ctx.equal("copy uses a new document namespace", result.model.documentId, "doc-mate-copy-target");
    ctx.deepEqual("remap covers every source connector", Object.keys(result.idMap).sort(), sourceIds);

    const newIds = Object.values(result.idMap);
    ctx.equal("remapped identities are unique", new Set(newIds).size, newIds.length);
    ctx.check("no source identity is reused", newIds.every((id) => !sourceIds.includes(id)));

    const targetState = result.model.exportState();
    const targetConnectors = new Map(targetState.connectors.map((record) => [record.connectorId, record]));
    for (const sourceId of sourceIds) {
      const target = targetConnectors.get(result.idMap[sourceId]);
      ctx.check(`copy: connector ${sourceId} is present`, target !== undefined);
      if (!target) continue;
      ctx.equal(`copy: ${sourceId} scope is retargeted`, target.scope.documentRef, "doc-mate-copy-target");
      ctx.equal(`copy: ${sourceId} provenance mode`, target.provenance?.mode, "copy");
      ctx.equal(`copy: ${sourceId} provenance source`, target.provenance?.sourceConnectorId, sourceId);
    }

    const extrude = targetState.features.find((feature) => feature.featureType === "extrude");
    ctx.equal("copy: extrude direction is retargeted", extrude.directionRef.connectorId, result.idMap[direction.connectorId]);
    ctx.equal("copy: extrude reference scope is retargeted", extrude.directionRef.scope.documentRef, "doc-mate-copy-target");
    const mirrorFeature = targetState.features.find((feature) => feature.featureType === "mirror");
    ctx.equal("copy: mirror source is retargeted", mirrorFeature.sourceConnectorId, result.idMap[mirror.sourceConnectorId]);
    ctx.equal("copy: mirror output is retargeted", mirrorFeature.mirroredConnectorId, result.idMap[mirror.mirroredConnectorId]);
    const patternFeature = targetState.features.find((feature) => feature.featureType === "pattern");
    ctx.equal("copy: pattern axis is retargeted", patternFeature.axisConnectorId, result.idMap[axis.connectorId]);
    ctx.deepEqual(
      "copy: pattern instances are retargeted",
      patternFeature.instanceIds,
      pattern.instances.map((instance) => result.idMap[instance.connectorId]),
    );

    const sourceIdSet = new Set(sourceIds);
    const consumerIds = [
      extrude.directionRef.connectorId,
      mirrorFeature.sourceConnectorId,
      mirrorFeature.mirroredConnectorId,
      patternFeature.axisConnectorId,
      ...patternFeature.instanceIds,
    ];
    ctx.check(
      "copy: no internal consumer targets the source object",
      consumerIds.every((id) => !sourceIdSet.has(id) && newIds.includes(id)),
      JSON.stringify(consumerIds),
    );
    ctx.deepEqual("copy: source object is unchanged", model.exportState(), before);

    ctx.note("copy regenerates connector identities and explicitly retargets extrude/mirror/pattern consumers");
    return "exact-target";
  },

  "mate-fork-remap": (ctx) => {
    const { model, direction, mirror, axis, pattern } = buildConsumedModel("doc-mate-fork-source");
    const before = model.exportState();
    const sourceIds = before.connectors.map((record) => record.connectorId).sort();
    const sourceReference = model.reference(direction.connectorId);

    const result = model.forkTo({ documentId: "doc-mate-fork-target" });
    ctx.equal("fork mode is recorded", result.mode, "fork");
    ctx.equal("fork creates a new DocumentRef", result.model.documentId, "doc-mate-fork-target");
    ctx.deepEqual("fork remaps every source connector", Object.keys(result.idMap).sort(), sourceIds);
    ctx.check(
      "fork generates new identities",
      Object.values(result.idMap).every((id) => !sourceIds.includes(id)),
    );

    const targetState = result.model.exportState();
    ctx.check(
      "fork: every connector carries the new document scope",
      targetState.connectors.every((record) => record.scope.documentRef === "doc-mate-fork-target"),
    );
    ctx.check(
      "fork: every internal consumer is document-scoped",
      targetState.features.filter((feature) => feature.directionRef)
        .every((feature) => feature.directionRef.scope.documentRef === "doc-mate-fork-target"),
    );
    const mirrorFeature = targetState.features.find((feature) => feature.featureType === "mirror");
    ctx.equal("fork: mirror source is remapped", mirrorFeature.sourceConnectorId, result.idMap[mirror.sourceConnectorId]);
    ctx.equal("fork: mirror output is remapped", mirrorFeature.mirroredConnectorId, result.idMap[mirror.mirroredConnectorId]);
    const patternFeature = targetState.features.find((feature) => feature.featureType === "pattern");
    ctx.equal("fork: pattern axis is remapped", patternFeature.axisConnectorId, result.idMap[axis.connectorId]);
    ctx.deepEqual(
      "fork: pattern instances are remapped",
      patternFeature.instanceIds,
      pattern.instances.map((instance) => result.idMap[instance.connectorId]),
    );

    failClosed(
      ctx,
      result.model.resolveConnector(sourceReference),
      "source-scope reference inside the fork",
      { allowed: ["stale"], reason: "scope", forbidden: Object.values(result.idMap) },
    );
    ctx.deepEqual("fork: source document is unchanged", model.exportState(), before);

    ctx.note("fork remaps document-scoped connector identities explicitly; no cross-document bare names are retained");
    return "exact-target";
  },

  "mate-restore-remap": (ctx) => {
    const { model, direction } = buildConsumedModel("doc-mate-restore");
    const snapshot = model.snapshot();
    const snapshotConnectorIds = snapshot.connectors.map((record) => record.connectorId).sort();
    const snapshotExtrude = snapshot.features.find((feature) => feature.featureType === "extrude");
    const extra = createConnector(model, {
      featureId: "feature-plane-extra",
      name: "post-snapshot-connector",
    });
    const extraReference = model.reference(extra.connectorId);
    model.retireConnector(direction.connectorId, { reason: "post-snapshot-removal" });

    const restored = model.restoreInPlace(snapshot);
    ctx.equal("in-place restore reports success", restored.restored, true);
    ctx.deepEqual(
      "in-place restore recovers the historical connector IDs",
      model.exportState().connectors.map((record) => record.connectorId).sort(),
      snapshotConnectorIds,
    );
    ctx.check(
      "in-place restore retires identities introduced after the snapshot",
      restored.retiredConnectorIds.includes(extra.connectorId),
    );
    failClosed(ctx, model.resolveConnector(extraReference), "post-snapshot identity after in-place restore", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: snapshotConnectorIds,
    });
    resolvedTo(
      ctx,
      model.resolveConnector(snapshotExtrude.directionRef),
      direction.connectorId,
      "historical extrude binding after in-place restore",
    );
    const rebuilt = model.rebuildExtrude("feature-extrude-1");
    ctx.equal("restored binding rebuilds", rebuilt.status, "built");
    ctx.equal("restored binding uses the historical connector", rebuilt.directionConnectorId, direction.connectorId);

    const copy = model.restoreAsCopy(snapshot, { documentId: "doc-mate-restore-copy" });
    ctx.equal("restore-as-copy mode is recorded", copy.mode, "restore-as-copy");
    ctx.deepEqual(
      "restore-as-copy remaps every historical connector",
      Object.keys(copy.idMap).sort(),
      snapshotConnectorIds,
    );
    ctx.check(
      "restore-as-copy generates new identities",
      Object.values(copy.idMap).every((id) => !snapshotConnectorIds.includes(id)),
    );
    const copyExtrude = copy.model.exportState().features.find((feature) => feature.featureType === "extrude");
    ctx.equal(
      "restore-as-copy retargets the extrude binding",
      copyExtrude.directionRef.connectorId,
      copy.idMap[direction.connectorId],
    );
    ctx.equal(
      "restore-as-copy consumer scope is the new document",
      copyExtrude.directionRef.scope.documentRef,
      "doc-mate-restore-copy",
    );
    const copiedDirection = copy.model.exportState().connectors
      .find((record) => record.connectorId === copy.idMap[direction.connectorId]);
    ctx.equal("restore-as-copy provenance mode", copiedDirection.provenance?.mode, "restore-as-copy");

    ctx.note("in-place restore keeps historical names/bindings; restore-as-copy uses explicit regenerated-id mapping");
    return "exact-target";
  },

  "mate-remap-missing-entry": (ctx) => {
    const { model } = buildConsumedModel("doc-mate-remap-missing");
    const before = model.exportState();
    const sourceIds = model.connectorIds();
    const consumers = model.consumerRequirements();
    const requiredConsumer = consumers.find((consumer) => consumer.kind === "extrude.direction");
    ctx.check("fixture has an extrude direction consumer", requiredConsumer !== undefined);
    const requiredId = requiredConsumer.connectorIds[0];

    const incompleteMap = {};
    sourceIds.forEach((connectorId, index) => {
      if (connectorId === requiredId) return;
      incompleteMap[connectorId] = `remap-target-${index}`;
    });

    const validation = MateModel.validateRemapMap({ connectors: sourceIds, consumers, idMap: incompleteMap });
    ctx.equal("remap validation fails closed", validation.ok, false);
    ctx.equal("exactly the consumer-required entry is missing", validation.missing.length, 1);
    ctx.equal("the missing entry is the required connector", validation.missing[0].connectorId, requiredId);
    ctx.check(
      "the missing entry names the internal consumer",
      validation.missing[0].consumerIds.includes(requiredConsumer.consumerId),
      JSON.stringify(validation.missing[0].consumerIds),
    );

    const operations = {
      copy: () => model.copyTo({ documentId: "doc-mate-missing-copy", idMap: incompleteMap }),
      fork: () => model.forkTo({ documentId: "doc-mate-missing-fork", idMap: incompleteMap }),
      "restore-as-copy": () => model.restoreAsCopy(before, {
        documentId: "doc-mate-missing-restore-copy",
        idMap: incompleteMap,
      }),
    };
    for (const [mode, operation] of Object.entries(operations)) {
      const error = mateError(ctx, operation, `${mode} with a missing remap entry`, {
        status: "stale",
        reason: "missing-remap-entry",
        missingConnectorIds: [requiredId],
      });
      ctx.check(
        `${mode}: no partially remapped consumer or model is produced`,
        error !== null && error.model === undefined && error.idMap === undefined,
      );
    }
    ctx.deepEqual("source history is untouched after the rejected remaps", model.exportState(), before);

    ctx.note("incomplete copy/fork/restore-as-copy maps fail closed before any consumer is retargeted");
    return "fail-closed";
  },

  "mate-bare-id": (ctx) => {
    const model = new MateModel({ documentId: "doc-mate-bare-id", versionRef: "v1" });
    const connector = createConnector(model, {
      name: "bare-id-control",
      featureId: "feature-plane-bare",
    });
    const fullReference = model.reference(connector.connectorId);

    const bareCandidates = [
      { id: connector.connectorId },
      { connectorId: connector.connectorId },
      { ref: connector.connectorId },
      { name: connector.name },
    ];
    for (const [index, candidate] of bareCandidates.entries()) {
      const parsed = parseMateConnectorReference(candidate);
      ctx.equal(`bare candidate ${index}: parse rejected`, parsed.ok, false);
      ctx.equal(`bare candidate ${index}: status`, parsed.status, "unsupported");
      ctx.equal(`bare candidate ${index}: reason`, parsed.reason, "invalid-mate-connector-reference");
      for (const missingField of ["scope", "outputRef", "bodyId", "ownerLineage"]) {
        ctx.check(
          `bare candidate ${index}: missing ${missingField}`,
          parsed.missing.includes(missingField),
          JSON.stringify(parsed.missing),
        );
      }
      failClosed(ctx, model.resolveConnector(candidate), `bare candidate ${index} resolution`, {
        allowed: ["unsupported"],
        reason: "invalid-mate-connector-reference",
      });
      mateError(
        ctx,
        () => model.persistConnectorReference(candidate),
        `persist bare candidate ${index}`,
        { status: "unsupported", reason: "invalid-mate-connector-reference" },
      );
    }

    failClosed(
      ctx,
      model.resolveConnector({ nearest: { point: [0, 0, 0] }, entityKind: "plane" }),
      "nearest geometry reference",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    failClosed(
      ctx,
      model.resolveConnector({ ...fullReference, coordinates: [0, 0, 0] }),
      "full reference with coordinate hints",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    resolvedTo(ctx, model.resolveConnector(fullReference), connector.connectorId, "full persistent reference control");
    ctx.deepEqual("resolver policy has no fallback list", MateModel.RESOLVER_POLICY.fallbacks, []);

    ctx.note("bare ids/names and coordinate hints are rejected; only the full persistent reference resolves");
    return "fail-closed";
  },

  "mate-2d-solver-rejected": (ctx) => {
    const fixture = buildMateFixture("doc-mate-2d-rejected", "Revolute");
    const request = fixture.model.buildSolveRequest({
      assemblyScope: "asm-main",
      seedPlacements: [{
        occurrencePath: fixture.movingOccurrence.occurrencePath,
        placement: identityPlacement([6, 0, 0]),
      }],
    });
    ctx.equal("request declares the 3D mate contract", request.contractKind, "mate-solver-3d");
    ctx.equal("request carries occurrences, not sketch entities", Array.isArray(request.occurrences), true);
    ctx.equal("request carries no 2D sketch payload", Object.prototype.hasOwnProperty.call(request, "sketchEntities"), false);

    const rejected = validateSolveRequest(request, SketchSolver2DContract);
    ctx.equal("assembly mate problem is rejected by the 2D contract", rejected.ok, false);
    ctx.equal("2D rejection status", rejected.status, "unsupported");
    ctx.equal("2D rejection reason", rejected.reason, "assembly-mate-requires-3d-solver");
    ctx.equal("2D rejection is not a valid solution", rejected.valid, false);

    const accepted = validateSolveRequest(request, MateSolver3DContract);
    ctx.equal("the same request is accepted by the 3D contract", accepted.ok, true);
    ctx.equal("3D contract kind", accepted.contractKind, "mate-solver-3d");
    ctx.check(
      "2D and 3D contracts are independent",
      SketchSolver2DContract.contractKind !== MateSolver3DContract.contractKind
        && SketchSolver2DContract.irVersion !== MateSolver3DContract.irVersion,
    );

    const solved = MateSolver3D.solve(request);
    ctx.equal("independent 3D solve status", solved.status, "underConstrained");
    ctx.equal("independent 3D solve is valid", solved.valid, true);
    ctx.equal("one Revolute mate leaves one DOF", solved.remainingDof, 1);

    ctx.note("submitting an assembly mate problem to the 2D sketch solver contract is rejected; the 3D contract is separate");
    return "fail-closed";
  },
};

// ---------------------------------------------------------------------------
// Explicit invariants beyond the fixture outcomes.
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-MATE-IDENTITY",
    statement: "MateConnector identity = OutputRef + BodyId + owner/attachTo query lineage with pinned RefScope/revision; bare ids and nearest geometry never resolve.",
    run(ctx) {
      const model = new MateModel({ documentId: "inv-mate-identity", versionRef: "v9" });
      const connector = createConnector(model, { name: "identity-connector", featureId: "feature-plane-identity" });
      const reference = model.reference(connector.connectorId);

      ctx.equal("identity is a mateConnector output entity", reference.outputRef.kind, "mateConnector");
      ctx.equal("identity carries the owning BodyId", reference.bodyId, "body-base");
      ctx.equal("identity carries the unique owner query", reference.owner.ownerBodyId, "body-base");
      ctx.equal("identity carries the attachTo lineage", reference.attachTo.resolvedEntityIds[0], "plane-face-a");
      ctx.equal("identity pins the output revision", reference.expectedOutputRevision, 1);

      const serialized = model.serialize();
      const reopened = MateModel.fromJSON(serialized);
      ctx.equal("serialize round-trip is byte-stable", reopened.serialize(), serialized);
      resolvedTo(ctx, reopened.resolveConnector(reference), connector.connectorId, "full persistent reference");

      reopened.bumpOutputRevision(connector.connectorId, 2);
      failClosed(ctx, reopened.resolveConnector(reference), "reference pinned to the old output revision", {
        allowed: ["stale"],
        reason: "revision",
      });
      const freshReference = reopened.reference(connector.connectorId);
      resolvedTo(ctx, reopened.resolveConnector(freshReference), connector.connectorId, "reference pinned to the new output revision");

      failClosed(
        ctx,
        reopened.resolveConnector({ ...freshReference, scope: { ...freshReference.scope, versionRef: "head" } }),
        "head version fallback",
        { allowed: ["stale"], reason: "head-fallback-forbidden" },
      );
      failClosed(
        ctx,
        reopened.resolveConnector({ ...freshReference, scope: { ...freshReference.scope, versionRef: "v8" } }),
        "wrong pinned version",
        { allowed: ["stale"], reason: "revision" },
      );
      failClosed(
        ctx,
        reopened.resolveConnector({ ...freshReference, scope: { ...freshReference.scope, documentRef: "doc-other" } }),
        "wrong document scope",
        { allowed: ["stale"], reason: "scope" },
      );
      failClosed(
        ctx,
        reopened.resolveConnector({ ...freshReference, owner: { ...freshReference.owner, ownerBodyId: "body-other" } }),
        "owner lineage mismatch",
        { allowed: ["stale"], reason: "owner-lineage-mismatch" },
      );
      failClosed(
        ctx,
        reopened.resolveConnector({
          ...freshReference,
          attachTo: { ...freshReference.attachTo, resolvedEntityIds: ["plane-face-other"] },
        }),
        "attachTo lineage mismatch",
        { allowed: ["stale"], reason: "attachTo-lineage-mismatch" },
      );
      failClosed(ctx, reopened.resolveConnector({ id: connector.connectorId }), "bare id reference", {
        allowed: ["unsupported"],
        reason: "invalid-mate-connector-reference",
      });
      failClosed(
        ctx,
        reopened.resolveConnector({ connectorId: connector.connectorId, nearest: { origin: [0, 0, 0] } }),
        "nearest geometry hint",
        { allowed: ["unsupported"], reason: POSITIONAL_REASON },
      );

      mateError(
        ctx,
        () => reopened.createConnector({
          featureId: "feature-plane-ambiguous-owner",
          portId: "mateConnector",
          outputRevision: 1,
          bodyId: "body-base",
          owner: {
            queryKind: "ownerBody",
            nodeId: "owner:multi",
            ownerBodyId: "body-base",
            resolvedOwnerCount: 2,
            geometryOpIds: ["op-extrude-base"],
          },
          attachTo: null,
          frame: identityFrame(),
        }),
        "ambiguous owner query",
        { status: "ambiguous", reason: "owner-not-unique" },
      );

      ctx.deepEqual("resolver exposes no geometric fallbacks", MateModel.RESOLVER_POLICY.geometricFallbacks, []);
      ctx.equal("resolver is ID-first", MateModel.RESOLVER_POLICY.idFirst, true);
      ctx.note("full identity round-trips and revision/scope/owner changes fail closed; bare/nearest inputs are never references");
    },
  },
  {
    id: "INV-MATE-DOF-CATALOG",
    statement: "Exactly ten mate types expose the ADR-MAP-12 relative DOF catalog; dofSet is service-derived and offsets/limits validate against it.",
    run(ctx) {
      const expected = {
        Fastened: { dofs: [], count: 0 },
        Revolute: { dofs: ["Rz"], count: 1 },
        Slider: { dofs: ["Tz"], count: 1 },
        Planar: { dofs: ["Tx", "Ty", "Rz"], count: 3 },
        Cylindrical: { dofs: ["Tz", "Rz"], count: 2 },
        PinSlot: { dofs: ["Tx", "Rz"], count: 2 },
        Ball: { dofs: ["Rx", "Ry", "Rz"], count: 3 },
        Parallel: { dofs: ["Tx", "Ty", "Tz", "Rz"], count: 4 },
      };
      ctx.equal("exactly ten mate types are registered", MATE_TYPES.length, 10);
      ctx.deepEqual(
        "the catalog lists the declared ten types",
        [...MATE_TYPES].sort(),
        [...Object.keys(expected), "Tangent", "Width"].sort(),
      );

      for (const [type, spec] of Object.entries(expected)) {
        const entry = MATE_CATALOG[type];
        ctx.deepEqual(`${type}: relative DOF set`, [...entry.dofs], spec.dofs);
        ctx.equal(`${type}: relative DOF count`, entry.dofs.length, spec.count);
        ctx.equal(`${type}: Relations eligible`, entry.relationEligible, true);
        const dofSet = mateDofSet(type);
        ctx.deepEqual(`${type}: service-derived dofSet`, dofSet.dofs, spec.dofs);
        ctx.equal(`${type}: service-derived dofSet count`, dofSet.dofCount, spec.count);
      }

      ctx.equal("Tangent is a conditional contact family", MATE_CATALOG.Tangent.conditional, true);
      ctx.equal("Tangent nominal DOF is informational only", MATE_CATALOG.Tangent.nominalDofCount, 5);
      ctx.equal("Tangent uses geometry endpoints", MATE_CATALOG.Tangent.usesGeometryEndpoints, true);
      ctx.equal("Tangent is not Relations eligible", MATE_CATALOG.Tangent.relationEligible, false);
      ctx.equal("Width is a residual DOF mate", MATE_CATALOG.Width.residual, true);
      ctx.equal("Width declares two residual DOF", MATE_CATALOG.Width.residualDofCount, 2);
      ctx.equal("Width is not Relations eligible", MATE_CATALOG.Width.relationEligible, false);
      ctx.equal(
        "every catalog entry declares relationEligible",
        MATE_TYPES.every((type) => typeof MATE_CATALOG[type].relationEligible === "boolean"),
        true,
      );

      const fixture = buildMateFixture("inv-mate-dof-revolute", "Revolute");
      ctx.deepEqual("Revolute mate dofSet is catalog-derived", fixture.mate.dofSet.dofs, ["Rz"]);
      mateError(
        ctx,
        () => fixture.model.createMate({
          assemblyScope: "asm-main",
          type: "Revolute",
          endpoints: fixture.mate.endpoints,
          dofSet: { kind: "relative", dofs: ["Tx"], dofCount: 1 },
        }),
        "caller-declared dofSet",
        { status: "unsupported", reason: "dof-set-caller-override" },
      );

      const offsetFixture = buildMateFixture("inv-mate-dof-offset-ok", "Revolute", {
        offsets: [{ dof: "Rz", value: { value: 15, unit: "angle" } }],
      });
      ctx.equal("valid angle offset is accepted", offsetFixture.mate.offsets[0].dof, "Rz");
      mateError(
        ctx,
        () => buildMateFixture("inv-mate-dof-offset-dof", "Revolute", {
          offsets: [{ dof: "Tx", value: { value: 1, unit: "length" } }],
        }),
        "offset on a non-existent DOF",
        { status: "unsupported", reason: "offset-dof-not-supported" },
      );
      mateError(
        ctx,
        () => buildMateFixture("inv-mate-dof-offset-unit", "Revolute", {
          offsets: [{ dof: "Rz", value: { value: 1, unit: "length" } }],
        }),
        "offset with the wrong unit",
        { status: "unsupported", reason: "unit-mismatch" },
      );
      mateError(
        ctx,
        () => buildMateFixture("inv-mate-dof-limit-range", "Revolute", {
          limits: {
            limitsState: "enabled",
            entries: [{ dof: "Rz", min: { value: 10, unit: "angle" }, max: { value: 0, unit: "angle" } }],
          },
        }),
        "limit with min > max",
        { status: "unsupported", reason: "limit-range-invalid" },
      );
      ctx.note("ten types, exact relative DOF sets, service-derived dofSet, and offset/limit unit/DOF checks");
    },
  },
  {
    id: "INV-MATE-WIDTH-2DOF",
    statement: "Width is exactly two residual tangential DOF (not a generic 5-DOF contact joint); Tab roles are <= 2 and non-parallel boundaries fail closed.",
    run(ctx) {
      const fixture = buildMateFixture("inv-mate-width", "Width");
      ctx.equal("Width dofSet is residual", fixture.mate.dofSet.residual, true);
      ctx.deepEqual("Width residual DOFs are the two tangential translations", fixture.mate.dofSet.dofs, ["Tx", "Ty"]);
      ctx.equal("Width residual count is 2", fixture.mate.dofSet.residualDofCount, 2);
      ctx.check("Width is not a 5-DOF generic contact joint", fixture.mate.dofSet.residualDofCount !== 5);
      ctx.equal("Width is not Relations eligible", fixture.mate.relationEligible, false);

      const request = fixture.model.buildSolveRequest({
        assemblyScope: "asm-main",
        seedPlacements: seedFor(fixture),
      });
      const solution = MateSolver3D.solve(request);
      ctx.equal("Width with a grounded occurrence is a valid interaction solution", solution.status, "underConstrained");
      ctx.equal("Width solution is valid", solution.valid, true);
      ctx.equal("Width leaves exactly two residual DOF", solution.remainingDof, 2);
      const perMate = solution.perMate.find((entry) => entry.mateId === fixture.mate.mateId);
      ctx.deepEqual(
        "Width removes normal translation and all rotations",
        perMate.constrainedDofs,
        ["Tz", "Rx", "Ry", "Rz"],
      );

      const twoTabs = buildMateFixture("inv-mate-width-tabs", "Width", { tabs: 2 });
      ctx.equal("two role-labelled Tab connectors are accepted", twoTabs.mate.endpoints.auxiliary.length, 2);
      ctx.check(
        "Tab connectors are role-labelled",
        twoTabs.mate.endpoints.auxiliary.every((tab) => tab.role === "tab"),
      );
      mateError(
        ctx,
        () => buildMateFixture("inv-mate-width-too-many-tabs", "Width", { tabs: 3 }),
        "three Tab connectors",
        { status: "unsupported", reason: "too-many-tab-connectors" },
      );

      const nonParallelRequest = fixture.model.buildSolveRequest({
        assemblyScope: "asm-main",
        seedPlacements: seedFor(fixture),
        contactGeometry: [{ mateId: fixture.mate.mateId, widthBoundaryParallel: false }],
      });
      const nonParallel = MateSolver3D.solve(nonParallelRequest);
      ctx.equal("non-parallel Width boundary is unsupported", nonParallel.status, "unsupported");
      ctx.equal("non-parallel Width boundary reason", nonParallel.reason, "non-parallel-width-boundary");
      ctx.equal("non-parallel Width boundary is not valid", nonParallel.valid, false);

      const tangentFixture = buildMateFixture("inv-mate-tangent-dof", "Tangent");
      const tangentWithoutContact = tangentFixture.model.buildSolveRequest({ assemblyScope: "asm-main" });
      const tangentUnsupported = MateSolver3D.solve(tangentWithoutContact);
      ctx.equal("Tangent without contact geometry is unsupported", tangentUnsupported.status, "unsupported");
      ctx.equal("Tangent contact geometry is required", tangentUnsupported.reason, "contact-geometry-required");
      const tangentRequest = tangentFixture.model.buildSolveRequest({
        assemblyScope: "asm-main",
        contactGeometry: [{ mateId: tangentFixture.mate.mateId, constrainedDofs: ["Tz", "Rx"] }],
      });
      const tangentSolution = MateSolver3D.solve(tangentRequest);
      ctx.equal("Tangent DOF comes from resolved contact geometry, not a hardcoded 5", tangentSolution.remainingDof, 4);

      ctx.note("Width = 2 residual DOF, Tab cardinality/role enforced, Tangent mobility derived from contact geometry");
    },
  },
  {
    id: "INV-MATE-RELATIONS-EXCLUSION",
    statement: "Tangent and Width mates reject Relations with relationEligible:false; eligible mates accept typed gear/rack/screw/linear relations.",
    run(ctx) {
      const widthFixture = buildMateFixture("inv-mate-rel-width", "Width");
      const widthError = mateError(
        ctx,
        () => widthFixture.model.createRelation({
          assemblyScope: "asm-main",
          kind: "gear",
          terms: [
            { mateId: widthFixture.mate.mateId, dof: "Rz", direction: 1 },
            { mateId: widthFixture.mate.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 2, unit: "dimensionless" },
        }),
        "Width relation request",
        { status: "unsupported", reason: "relation-not-eligible" },
      );
      ctx.equal("Width relation error identifies the mate type", widthError?.mateType, "Width");

      const tangentFixture = buildMateFixture("inv-mate-rel-tangent", "Tangent");
      const tangentError = mateError(
        ctx,
        () => tangentFixture.model.createRelation({
          assemblyScope: "asm-main",
          kind: "linear",
          terms: [
            { mateId: tangentFixture.mate.mateId, dof: "Tx", direction: 1 },
            { mateId: tangentFixture.mate.mateId, dof: "Ty", direction: -1 },
          ],
          ratio: { value: 1, unit: "dimensionless" },
        }),
        "Tangent relation request",
        { status: "unsupported", reason: "relation-not-eligible" },
      );
      ctx.equal("Tangent relation error identifies the mate type", tangentError?.mateType, "Tangent");
      ctx.equal(
        "excluded mate relations were not persisted",
        widthFixture.model.exportState().relations.length + tangentFixture.model.exportState().relations.length,
        0,
      );

      const chain = buildTwoRevoluteFixture("inv-mate-rel-gear");
      const gear = chain.model.createRelation({
        assemblyScope: "asm-main",
        kind: "gear",
        terms: [
          { mateId: chain.mateAB.mateId, dof: "Rz", direction: 1 },
          { mateId: chain.mateBC.mateId, dof: "Rz", direction: -1 },
        ],
        ratio: { value: 2, unit: "dimensionless" },
      });
      ctx.equal("gear relation is accepted between eligible mates", gear.kind, "gear");
      ctx.equal("gear relation is persisted", chain.model.exportState().relations.length, 1);
      mateError(
        ctx,
        () => chain.model.createRelation({
          assemblyScope: "asm-main",
          kind: "linear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Tx", direction: 1 },
            { mateId: chain.mateBC.mateId, dof: "Ty", direction: 1 },
          ],
          ratio: { value: 1, unit: "dimensionless" },
        }),
        "relation term using a non-existent DOF",
        { status: "unsupported", reason: "relation-dof-not-supported" },
      );
      ctx.note("Tangent/Width relations are structurally rejected; eligible Revolute mates accept a gear relation");
    },
  },
  {
    id: "INV-MATE-INSERT-PARTID",
    statement: "Assembly insertion preserves the source PartId and only allocates OccurrenceId/OccurrencePath; Derived uses an explicit merge-id map.",
    run(ctx) {
      const model = new MateModel({ documentId: "inv-mate-insert", versionRef: "v2" });
      const sourceScope = pinnedScope("doc-parts", "v3");
      const first = model.insertInstance({
        partId: "part-base",
        bodyIds: ["body-a", "body-b"],
        sourceScope,
        initialPlacement: identityPlacement([0, 0, 0]),
        grounded: true,
      });
      const second = model.insertInstance({
        partId: "part-base",
        bodyIds: ["body-a", "body-b"],
        sourceScope,
        initialPlacement: identityPlacement([20, 0, 0]),
      });
      ctx.equal("first insertion preserves PartId", first.partId, "part-base");
      ctx.equal("second insertion preserves the same PartId", second.partId, "part-base");
      ctx.check("occurrence identities are distinct", first.occurrenceId !== second.occurrenceId);
      ctx.check(
        "occurrence paths are distinct",
        first.occurrencePath.join("/") !== second.occurrencePath.join("/"),
      );
      ctx.deepEqual("body ids are preserved, not remapped", second.bodyIds, ["body-a", "body-b"]);
      ctx.equal("insertion has no Part remap", first.partRemap, null);
      ctx.equal("insertion has no Body remap", second.bodyRemap, null);
      ctx.equal("insertion does not use an id map", first.idMap, null);
      ctx.equal("insertion does not use opMergeContexts", second.mergeOpId, null);
      ctx.equal("insertion identity operation is insert", first.identityOperation, "insert");
      ctx.equal("insertion SourceScope stays pinned", first.sourceScope.versionRef, "v3");

      const connector = createConnector(model, { featureId: "feature-mc-source" });
      const derived = model.deriveContext({
        sourceConnectorIds: [connector.connectorId],
        targetDocumentRef: "doc-derived",
        mergeOpId: "op-merge-1",
      });
      ctx.equal("derived identity operation", derived.identityOperation, "derived");
      ctx.equal("derived uses trackThroughMerge", derived.trackThroughMerge, true);
      ctx.equal("derived carries an explicit merge op", derived.mergeOpId, "op-merge-1");
      ctx.check(
        "derived maps every source connector explicitly",
        Object.prototype.hasOwnProperty.call(derived.idMap, connector.connectorId),
      );
      ctx.check(
        "derived target identity differs from the source identity",
        derived.idMap[connector.connectorId] !== connector.connectorId,
      );

      mateError(
        ctx,
        () => model.insertInstance({
          partId: "part-head",
          bodyIds: [],
          sourceScope: { ...sourceScope, versionRef: "head" },
        }),
        "head-pinned insertion",
        { status: "stale", reason: "head-fallback-forbidden" },
      );
      ctx.note("insertion preserves PartId/BodyIds and never applies Derived merge remapping; Derived carries trackThroughMerge");
    },
  },
  {
    id: "INV-MATE-3D-SOLVER-BOUNDARY",
    statement: "Assembly mates use an independent solver-neutral 3D IR: the 2D sketch contract rejects them, 2D IR fields/kernel handles are rejected, and replay is deterministic.",
    run(ctx) {
      const fixture = buildMateFixture("inv-mate-solver", "Revolute");
      const request = fixture.model.buildSolveRequest({
        assemblyScope: "asm-main",
        seedPlacements: seedFor(fixture),
      });

      const rejected2d = validateSolveRequest(request, SketchSolver2DContract);
      ctx.equal("2D sketch contract rejects an assembly mate problem", rejected2d.ok, false);
      ctx.equal("2D rejection status", rejected2d.status, "unsupported");
      ctx.equal("2D rejection reason", rejected2d.reason, "assembly-mate-requires-3d-solver");
      ctx.equal("2D rejection is not a valid solution", rejected2d.valid, false);
      ctx.equal("solver boundary does not reuse the 2D sketch solver", SOLVER_BOUNDARY.reusesSketchSolver2d, false);
      ctx.equal("solver boundary forbids kernel handles", SOLVER_BOUNDARY.kernelHandlesAllowed, false);
      ctx.check(
        "2D and 3D IR versions differ",
        SketchSolver2DContract.irVersion !== MateSolver3D.IR_VERSION,
      );

      const accepted = validateSolveRequest(request, MateSolver3DContract);
      ctx.equal("3D contract accepts the same request", accepted.ok, true);
      const solution = MateSolver3D.solve(request);
      ctx.equal("Revolute solve status", solution.status, "underConstrained");
      ctx.equal("Revolute solution is valid interaction state", solution.valid, true);
      ctx.equal("one Revolute mate leaves one DOF", solution.remainingDof, 1);
      const perMate = solution.perMate.find((entry) => entry.mateId === fixture.mate.mateId);
      ctx.deepEqual(
        "Revolute constrains five relative DOF",
        perMate.constrainedDofs,
        ["Tx", "Ty", "Tz", "Rx", "Ry"],
      );

      const replayRequest = JSON.parse(JSON.stringify(request));
      const replay = MateSolver3D.solve(replayRequest);
      ctx.equal("deterministic replay produces the same solvedHash", replay.solvedHash, solution.solvedHash);
      ctx.deepEqual("deterministic replay produces the same placements", replay.placements, solution.placements);

      const with2dField = { ...request, sketchId: "sketch-1" };
      ctx.equal(
        "3D IR rejects 2D sketch fields",
        MateSolver3D.validateRequest(with2dField).reason,
        "2d-ir-field-in-assembly-request",
      );
      const withKernelHandle = { ...request, kernelHandle: { id: "handle-1" } };
      ctx.equal(
        "3D IR rejects kernel handles",
        MateSolver3D.validateRequest(withKernelHandle).reason,
        "kernel-handle-not-allowed",
      );

      const ungroundedFixture = buildMateFixture("inv-mate-solver-ungrounded", "Revolute", { grounded: false });
      const ungroundedRequest = ungroundedFixture.model.buildSolveRequest({ assemblyScope: "asm-main" });
      const ungrounded = MateSolver3D.solve(ungroundedRequest);
      ctx.equal("no grounded occurrence reports rigid-body under-determination", ungrounded.status, "underConstrained");
      ctx.equal("rigid-body under-determination is invalid", ungrounded.valid, false);
      ctx.equal("rigid-body under-determination reason", ungrounded.reason, "rigid-body-underdetermined");
      ctx.check(
        "the solver does not fabricate a solved result by pinning the first instance",
        ungrounded.valid !== true && ungrounded.reason === "rigid-body-underdetermined",
      );

      const fastenedFixture = buildMateFixture("inv-mate-solver-fastened", "Fastened");
      const fastenedSolution = MateSolver3D.solve(fastenedFixture.model.buildSolveRequest({ assemblyScope: "asm-main" }));
      ctx.equal("Fastened closes all relative DOF", fastenedSolution.status, "solved");
      ctx.equal("Fastened remaining DOF is zero", fastenedSolution.remainingDof, 0);

      ctx.note("independent 3D IR/contract, deterministic replay, kernel/2D payload rejection, grounded-island rule");
    },
  },
  {
    id: "INV-MATE-NO-BARE-ID",
    statement: "Bare local ids/names, instance indexes and nearest/coincident geometry are never accepted as mate connector references.",
    run(ctx) {
      const model = new MateModel({ documentId: "inv-mate-no-bare-id" });
      const connector = createConnector(model, { name: "no-bare-id-control", featureId: "feature-plane-control" });
      const fullReference = model.reference(connector.connectorId);

      const candidates = [
        { id: connector.connectorId },
        { connectorId: connector.connectorId },
        { name: connector.name },
        { ref: connector.connectorId },
      ];
      for (const candidate of candidates) {
        const parsed = parseMateConnectorReference(candidate);
        ctx.equal("candidate parse is rejected", parsed.ok, false);
        ctx.equal("candidate reason is invalid reference", parsed.reason, "invalid-mate-connector-reference");
        ctx.check("candidate lists missing scope", parsed.missing.includes("scope"), JSON.stringify(parsed.missing));
        ctx.check("candidate lists missing outputRef", parsed.missing.includes("outputRef"), JSON.stringify(parsed.missing));
        ctx.check("candidate lists missing bodyId", parsed.missing.includes("bodyId"), JSON.stringify(parsed.missing));
        ctx.check("candidate lists missing owner lineage", parsed.missing.includes("ownerLineage"), JSON.stringify(parsed.missing));
        failClosed(ctx, model.resolveConnector(candidate), "candidate resolution", {
          allowed: ["unsupported"],
          reason: "invalid-mate-connector-reference",
        });
      }

      const positionalHints = [
        { nearest: { origin: [0, 0, 0] }, entity: "plane" },
        { coincidentPlane: { origin: [0, 0, 0] } },
        { instanceIndex: 0 },
        { coordinates: [0, 0, 0] },
      ];
      for (const hint of positionalHints) {
        failClosed(ctx, model.resolveConnector(hint), "positional hint", {
          allowed: ["unsupported"],
          reason: POSITIONAL_REASON,
        });
      }
      failClosed(ctx, model.resolveConnector({ ...fullReference, nearestPlane: { origin: [0, 0, 0] } }), "full ref with nearest hint", {
        allowed: ["unsupported"],
        reason: POSITIONAL_REASON,
      });

      ctx.deepEqual("resolver fallback list is empty", RESOLVER_POLICY.fallbacks, []);
      ctx.deepEqual("resolver geometric fallback list is empty", RESOLVER_POLICY.geometricFallbacks, []);
      resolvedTo(ctx, model.resolveConnector(fullReference), connector.connectorId, "full reference control");
      ctx.note("bare names/ids and positional/nearest hints are rejected; there is no fallback branch to select");
    },
  },
];

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function readJson(relativePath) {
  return JSON.parse(readFileSync(join(here, relativePath), "utf8"));
}

function runCase(caseDefinition, handler) {
  const ctx = new CheckContext(caseDefinition.id);
  let observedOutcome = null;
  let status = "fail";
  let message = null;
  try {
    observedOutcome = handler(ctx, caseDefinition);
    ctx.check(
      "observed outcome is one of the declared outcomes",
      ALLOWED_OUTCOMES.has(observedOutcome),
      String(observedOutcome),
    );
    ctx.equal(
      "observed outcome matches fixture expectedOutcome",
      observedOutcome,
      caseDefinition.expectedOutcome,
    );
    status = "pass";
  } catch (error) {
    message = error instanceof CheckFailure
      ? error.message
      : `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
  }
  return {
    id: caseDefinition.id,
    kind: caseDefinition.kind,
    negative: caseDefinition.negative,
    expectedOutcome: caseDefinition.expectedOutcome,
    observedOutcome,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

function runInvariant(definition) {
  const ctx = new CheckContext(definition.id);
  let status = "pass";
  let message = null;
  try {
    definition.run(ctx);
    if (ctx.checks === 0) {
      status = "fail";
      message = "invariant executed zero assertions";
    }
  } catch (error) {
    status = "fail";
    message = error instanceof CheckFailure
      ? error.message
      : `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
  }
  return {
    id: definition.id,
    statement: definition.statement,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

function main() {
  const jsonMode = process.argv.includes("--json");

  let fixture;
  let invariantMap;
  try {
    fixture = readJson(fixtureDisplay.replace(/^scripts\/map-harness\//, ""));
    invariantMap = readJson(invariantRelative);
  } catch (error) {
    console.error(`MAP mate harness setup failure: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const fixtureCases = Array.isArray(fixture.cases) ? fixture.cases : [];
  const fixtureIds = fixtureCases.map((caseDefinition) => caseDefinition.id);
  const fixtureIdSet = new Set(fixtureIds);
  const handlerIds = Object.keys(scenarios);
  const handlerIdSet = new Set(handlerIds);
  const duplicateFixtureIds = fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index);
  const missing = [...fixtureIdSet].filter((id) => !handlerIdSet.has(id));
  const extra = handlerIds.filter((id) => !fixtureIdSet.has(id));
  const mapI24 = Array.isArray(invariantMap.invariants)
    ? invariantMap.invariants.find((invariant) => invariant.id === "MAP-I24")
    : undefined;

  const fixtureSanity = {
    suite: fixture.suite === "mate",
    schemaVersion: fixture.schemaVersion === 1,
    fixtureStatusSkeleton: fixture.status === "skeleton",
    casesArray: Array.isArray(fixture.cases),
    caseCountTwelve: fixtureCases.length === 12,
    allCaseStatusesSkeleton: fixtureCases.every((caseDefinition) => caseDefinition.status === "skeleton"),
    outcomesMatchPolarity: fixtureCases.every((caseDefinition) => (
      caseDefinition.negative === true
        ? caseDefinition.expectedOutcome === "fail-closed"
        : caseDefinition.expectedOutcome === "exact-target"
    )),
    mapI24Present: mapI24 !== undefined,
    mapI24NotRun: mapI24?.status === "not-run",
    mapI24HarnessPath: mapI24?.harnessPath === "scripts/map-harness/corpus/mate",
  };
  const fixtureOk = Object.values(fixtureSanity).every(Boolean);

  const executionCounts = new Map();
  const caseResults = [];
  for (const caseDefinition of fixtureCases) {
    if (handlerIdSet.has(caseDefinition.id)) {
      executionCounts.set(caseDefinition.id, (executionCounts.get(caseDefinition.id) ?? 0) + 1);
      caseResults.push(runCase(caseDefinition, scenarios[caseDefinition.id]));
    } else {
      caseResults.push({
        id: caseDefinition.id,
        kind: caseDefinition.kind,
        negative: caseDefinition.negative,
        expectedOutcome: caseDefinition.expectedOutcome,
        observedOutcome: null,
        status: "fail",
        checks: 0,
        notes: [],
        message: "no scenario handler is mapped for this fixture ID",
      });
    }
  }

  const executedExactlyOnce = fixtureCases.length > 0
    && fixtureCases.every((caseDefinition) => executionCounts.get(caseDefinition.id) === 1)
    && executionCounts.size === fixtureIdSet.size;

  const coverage = {
    fixtureCases: fixtureIds.length,
    mappedHandlers: handlerIds.length,
    missing,
    extra,
    duplicateFixtureIds,
    executedExactlyOnce,
    fixtureSanity,
    ok: missing.length === 0
      && extra.length === 0
      && duplicateFixtureIds.length === 0
      && executedExactlyOnce
      && fixtureOk,
  };

  const invariantResults = invariants.map((definition) => runInvariant(definition));
  const invariantCheckCount = invariantResults.reduce((total, result) => total + result.checks, 0);

  const casePass = caseResults.filter((result) => result.status === "pass").length;
  const caseFail = caseResults.length - casePass;
  const invariantPass = invariantResults.filter((result) => result.status === "pass").length;
  const invariantFail = invariantResults.length - invariantPass;
  const allPass = coverage.ok && caseFail === 0 && invariantFail === 0;

  const summary = {
    fixture: fixtureDisplay,
    fixtureStatus: fixture.status,
    execution: "synthetic-reference-model",
    productEvidence: false,
    cases: {
      total: caseResults.length,
      pass: casePass,
      fail: caseFail,
    },
    invariants: {
      groups: invariantResults.length,
      pass: invariantPass,
      fail: invariantFail,
      assertions: invariantCheckCount,
    },
    coverage: coverage.ok ? "pass" : "fail",
    result: allPass ? "pass" : "fail",
  };

  if (jsonMode) {
    const payload = {
      suite: "mate",
      invariantAnchor: mapI24 ?? null,
      coverage,
      cases: caseResults,
      invariants: invariantResults,
      summary,
    };
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    process.exitCode = allPass ? 0 : 1;
    return;
  }

  console.log("MAP mate harness execution (synthetic reference model; tooling only, not product evidence)");
  console.log(
    `Fixture: ${fixtureDisplay} (suite=${fixture.suite}, status=${fixture.status}, ${fixtureCases.length} cases, `
    + `${fixtureCases.filter((caseDefinition) => caseDefinition.negative === true).length} negative)`,
  );
  if (mapI24) {
    console.log(`Invariant anchor: ${mapI24.id} - ${mapI24.statement} (status=${mapI24.status}; unchanged)`);
  }
  console.log(
    `Case-ID coverage: fixture=${coverage.fixtureCases}, handlers=${coverage.mappedHandlers}, `
    + `missing=${missing.length}, extra=${extra.length}, duplicates=${duplicateFixtureIds.length}, `
    + `each-executed-once=${executedExactlyOnce}`,
  );
  if (!fixtureOk) {
    const failedSanity = Object.entries(fixtureSanity)
      .filter(([, ok]) => !ok)
      .map(([name]) => name);
    console.log(`FAIL fixture-sanity: ${failedSanity.join(", ")}`);
  }
  if (!coverage.ok) {
    console.log(
      `FAIL case-id-coverage: ${JSON.stringify({ missing, extra, duplicateFixtureIds, executedExactlyOnce })}`,
    );
  }
  console.log("");

  for (const result of caseResults) {
    const outcomePart = result.observedOutcome === null
      ? `expected=${result.expectedOutcome} observed=<none>`
      : `expected=${result.expectedOutcome} observed=${result.observedOutcome}`;
    if (result.status === "pass") {
      console.log(`PASS ${result.id} [${outcomePart}] checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} [${outcomePart}] checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log("Invariant assertions (MAP-I24: mate connector first-class identity; independent 3D mate contract):");
  for (const result of invariantResults) {
    if (result.status === "pass") {
      console.log(`PASS ${result.id} - ${result.statement} checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} - ${result.statement} checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log(`Cases: ${casePass}/${caseResults.length} pass, ${caseFail} fail.`);
  console.log(
    `Invariants: ${invariantPass}/${invariantResults.length} groups pass, ${invariantFail} fail; `
    + `${invariantCheckCount} assertions executed.`,
  );
  console.log(`Coverage: ${coverage.ok ? "PASS" : "FAIL"}.`);
  console.log(`Result: ${allPass ? "PASS" : "FAIL"}`);

  process.exitCode = allPass ? 0 : 1;
}

main();
