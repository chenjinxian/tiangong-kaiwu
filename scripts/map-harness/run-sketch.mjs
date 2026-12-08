#!/usr/bin/env node
/**
 * Executable MAP-I16 sketch-domain harness slice (tooling only, not product code).
 *
 * Loads the 77 skeleton cases in `corpus/sketch/domain.json` and executes every
 * case ID exactly once against the synthetic reference model in
 * `lib/sketch-domain.mjs`. Fixture text/expectedOutcome/negative fields are not
 * modified; each handler performs behavioural checks and returns the asserted
 * fixture outcome ("exact-target" or "fail-closed").
 *
 * Invariant assertions beyond fixture outcomes:
 *   INV-1 13-kind coverage + identity round-trip + determinism
 *   INV-2 construction exclusion from profiles while participating in solve
 *   INV-3 profile eligibility (text/annotation/image/reference/construction)
 *   INV-4 DOF under/over, accept-as-driven, duplicate detection
 *   INV-5 failed-solve fail-closed and no cached geometry presented as current
 *   INV-6 binding persistence / no nearest-point rebinding
 *   INV-7 §3.5.2 catalog completeness, solver-neutral IR, determinism
 *
 * Deterministic: no clock, randomness, network, kernel, or npm dependency.
 *
 * Usage: node scripts/map-harness/run-sketch.mjs [--json]
 * Exit:  0 only when all 77 cases, both coverage assertions, and all invariants
 *        pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import {
  AREA_TOLERANCE,
  CONSTRAINT_CATALOG,
  CONTINUITY_LEVELS,
  DIMENSION_SUBFAMILIES,
  MANUAL_CONSTRAINT_KINDS,
  PROFILE_TOLERANCES,
  SKETCH_ENTITY_KINDS,
  SOLVER_ENVELOPE,
  SOLVER_TOLERANCES,
  SketchDocument,
  SketchIdentityService,
  SketchSolveSession,
  acceptDimensionAsDriven,
  bindingEntityRef,
  bindingExternalRef,
  bindingTuple,
  bindingVertexRef,
  bindingDigest,
  buildSolverIr,
  createSketchOutput,
  evaluateConstraintResidual,
  evaluateDimensionExpression,
  externalRecordKey,
  extractProfiles,
  point,
  quantity,
  requestSolidProfile,
  resolveConstraintBindings,
  solveSketch,
} from "./lib/sketch-domain.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "sketch", "domain.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

/* ------------------------------------------------------------------------- */
/* Case recorder                                                             */
/* ------------------------------------------------------------------------- */

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    outcome: null,
    executions: 0,
  };
}

function makeApi(rec) {
  return {
    rec,
    check(name, ok, detail) {
      const entry = { name, ok: Boolean(ok) };
      if (detail !== undefined) entry.detail = String(detail);
      rec.checks.push(entry);
      return entry.ok;
    },
    equal(name, actual, expected) {
      return this.check(name, Object.is(actual, expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    },
    deepEqual(name, actual, expected) {
      const left = JSON.stringify(actual);
      const right = JSON.stringify(expected);
      return this.check(name, left === right, `expected ${right}, got ${left}`);
    },
    codes(result) {
      return (result?.diagnostics ?? []).map((entry) => entry.code);
    },
    hasCode(result, code) {
      return (result?.diagnostics ?? []).some((entry) => entry.code === code);
    },
    failClosed(label, result, codes, options = {}) {
      const diagnosticCodes = (result?.diagnostics ?? []).map((entry) => entry.code);
      this.check(`${label}: fail-closed`, result?.status === "fail-closed", String(result?.status));
      this.check(
        `${label}: diagnostic ${codes.join("|")}`,
        codes.some((code) => diagnosticCodes.includes(code)),
        diagnosticCodes.join(","),
      );
      if (options.noEntity !== false && "entity" in (result ?? {})) {
        this.check(`${label}: no entity published`, result.entity === null, String(result.entity));
      }
      return result;
    },
  };
}

/* ------------------------------------------------------------------------- */
/* Synthetic world helpers                                                   */
/* ------------------------------------------------------------------------- */

function newSketch(label) {
  return new SketchDocument({
    identity: new SketchIdentityService({ documentId: `sketch-domain-harness:${label}` }),
    sketchId: "sketch-1",
    revision: "r1",
    unitSystem: "mm",
    plane: "XY",
  });
}

function addEntityOk(api, doc, label, kind, spec, options = {}) {
  const result = doc.addEntity(kind, spec, options);
  api.check(`${label}: entity ${kind} accepted`, result.status === "ok", (result.diagnostics ?? []).map((d) => d.code).join(","));
  return result.status === "ok" ? result.entity : null;
}

function addEntityFail(api, doc, label, kind, spec, codes, options = {}) {
  const beforeEntities = doc.entityCount();
  const beforeVertices = doc.vertices().length;
  const result = doc.addEntity(kind, spec, options);
  api.check(`${label}: entity ${kind} fails closed`, result.status === "fail-closed", String(result.status));
  api.check(
    `${label}: diagnostic ${codes.join("|")}`,
    (result.diagnostics ?? []).some((entry) => codes.includes(entry.code)),
    (result.diagnostics ?? []).map((entry) => entry.code).join(","),
  );
  api.check(`${label}: no entity published`, result.entity === null, String(result.entity));
  api.check(`${label}: entity count unchanged`, doc.entityCount() === beforeEntities, `${beforeEntities} -> ${doc.entityCount()}`);
  api.check(`${label}: no vertex published`, doc.vertices().length === beforeVertices, `${beforeVertices} -> ${doc.vertices().length}`);
  return result;
}

function addConstraintOk(api, doc, label, kind, bindings, options = {}) {
  const result = doc.addConstraint(kind, bindings, options);
  api.check(`${label}: constraint ${kind} accepted`, result.status === "ok", (result.diagnostics ?? []).map((d) => d.code).join(","));
  return result.status === "ok" ? result.constraint : null;
}

function addConstraintFail(api, doc, label, kind, bindings, options, codes) {
  const before = doc.constraints().length;
  const result = doc.addConstraint(kind, bindings, options);
  api.check(`${label}: constraint ${kind} fails closed`, result.status === "fail-closed", String(result.status));
  api.check(
    `${label}: diagnostic ${codes.join("|")}`,
    (result.diagnostics ?? []).some((entry) => codes.includes(entry.code)),
    (result.diagnostics ?? []).map((entry) => entry.code).join(","),
  );
  api.check(`${label}: no constraint published`, result.constraint === null, String(result.constraint));
  api.check(`${label}: constraint count unchanged`, doc.constraints().length === before, `${before} -> ${doc.constraints().length}`);
  return result;
}

function envelopeChecks(api, label, result) {
  api.check(
    `${label}: solver identity envelope`,
    result?.solverId === SOLVER_ENVELOPE.solverId && result?.solverVersion === SOLVER_ENVELOPE.solverVersion,
    `${result?.solverId}@${result?.solverVersion}`,
  );
  api.check(
    `${label}: solver tolerances/seed envelope`,
    result?.lengthTolerance === SOLVER_ENVELOPE.lengthTolerance &&
      result?.angleTolerance === SOLVER_ENVELOPE.angleTolerance &&
      result?.seed === SOLVER_ENVELOPE.seed,
    `${result?.lengthTolerance}/${result?.angleTolerance}/${result?.seed}`,
  );
  api.check(
    `${label}: solvedHash is content-addressed`,
    typeof result?.solvedHash === "string" && result.solvedHash.startsWith("sketch-solved-v1:"),
    String(result?.solvedHash).slice(0, 40),
  );
  api.check(`${label}: validity envelope present`, result?.validity && typeof result.validity.valid === "boolean", JSON.stringify(result?.validity));
  api.check(`${label}: failed/over ids arrays`, Array.isArray(result?.failedConstraintIds) && Array.isArray(result?.redundantConstraintIds));
  api.check(`${label}: conflictRank array`, Array.isArray(result?.conflictRank));
}

function solveUnderOrSolved(api, doc, label, options = {}, maxResidual = 1e-6) {
  const result = solveSketch(doc, options);
  api.check(
    `${label}: solve status under/solved`,
    result.status === "underConstrained" || result.status === "solved",
    `${result.status} residual=${result.residualMax}`,
  );
  api.check(`${label}: solve validity true`, result.validity?.valid === true, JSON.stringify(result.validity));
  api.check(`${label}: ok is true only for solved`, result.ok === (result.status === "solved"), `ok=${result.ok} status=${result.status}`);
  api.check(
    `${label}: residual within solver tolerance`,
    Number.isFinite(result.residualMax) && result.residualMax <= maxResidual,
    String(result.residualMax),
  );
  api.check(`${label}: at least one solver iteration`, Number.isInteger(result.iterations) && result.iterations >= 1, String(result.iterations));
  envelopeChecks(api, label, result);
  return result;
}

function solveFailClosed(api, doc, label, options = {}) {
  const result = solveSketch(doc, options);
  api.check(`${label}: solve not ok`, result.ok === false, String(result.ok));
  api.check(`${label}: solve validity false`, result.validity?.valid === false, JSON.stringify(result.validity));
  envelopeChecks(api, label, result);
  return result;
}

function createOutputOk(api, doc, label, result) {
  const created = createSketchOutput(doc, result, { revision: doc.revision });
  api.check(`${label}: SketchOutput resolved`, created.status === "resolved", (created.diagnostics ?? []).map((d) => d.code).join(","));
  if (created.status === "resolved") {
    api.check(`${label}: output pinned to revision`, created.output.sketchRevision === doc.revision, created.output.sketchRevision);
    api.check(`${label}: output solves hash`, created.output.validity.solvedHash === result.solvedHash, created.output.validity.solvedHash);
  }
  return created;
}

function createOutputFail(api, doc, label, result, codes) {
  const created = createSketchOutput(doc, result, { revision: doc.revision });
  api.check(`${label}: SketchOutput fails closed`, created.status === "fail-closed", String(created.status));
  api.check(
    `${label}: diagnostic ${codes.join("|")}`,
    (created.diagnostics ?? []).some((entry) => codes.includes(entry.code)),
    (created.diagnostics ?? []).map((entry) => entry.code).join(","),
  );
  api.check(`${label}: no output emitted`, created.output === null, String(created.output));
  return created;
}

function roundTripEntity(api, doc, entity, label) {
  const state = doc.serialize();
  const cold = SketchDocument.deserialize(state);
  const coldEntity = cold.getEntity(entity.id);
  api.check(`${label}: entity ID round-trips`, Boolean(coldEntity), entity.id);
  if (!coldEntity) return;
  api.equal(`${label}: kind round-trips`, coldEntity.kind, entity.kind);
  api.deepEqual(
    `${label}: SketchVertexIds/roles round-trip`,
    coldEntity.vertexSpecs.map((vertex) => [vertex.id, vertex.role]),
    entity.vertexSpecs.map((vertex) => [vertex.id, vertex.role]),
  );
  api.deepEqual(`${label}: entity spec round-trips`, coldEntity.spec, entity.spec);
  api.check(`${label}: design hash round-trips`, cold.designHash() === doc.designHash());
}

function vertexIdOf(entity, role) {
  const vertex = entity.vertexSpecs.find((entry) => entry.role === role);
  if (!vertex) throw new Error(`missing vertex role ${role} on ${entity.kind}`);
  return vertex.id;
}

function solvedVertexPosition(result, vertexId) {
  return result?.solved?.vertexPositions?.[vertexId] ?? null;
}

const validGlyphBox = (offsetX = 0) => ({
  closed: true,
  points: [
    point(offsetX, 0),
    point(offsetX + 1, 0),
    point(offsetX + 1, 1),
    point(offsetX, 1),
  ],
});

/* ------------------------------------------------------------------------- */
/* Fixture case handlers (one per case ID, each invoked exactly once)        */
/* ------------------------------------------------------------------------- */

const handlers = {
  /* ----------------------------- entity positives ---------------------- */

  "sketch-entity-point-positive"(api) {
    const doc = newSketch("entity-point-positive");
    const entity = addEntityOk(api, doc, "point", "point", { position: point(3, 4) });
    if (!entity) return "fail-closed";
    api.equal("point: kind", entity.kind, "point");
    api.equal("point: class normal", entity.class, "normal");
    api.equal("point: not profile eligible", entity.profileEligible, false);
    api.deepEqual("point: vertex roles", entity.vertexSpecs.map((v) => v.role), ["point"]);
    api.check("point: vertex id is persistent", typeof entity.vertexSpecs[0].id === "string" && entity.vertexSpecs[0].id.length > 0);
    roundTripEntity(api, doc, entity, "point");
    const solved = solveUnderOrSolved(api, doc, "point");
    const created = createOutputOk(api, doc, "point", solved);
    if (created.status === "resolved") {
      const outputVertex = created.output.vertices.find((vertex) => vertex.id === entity.vertexSpecs[0].id);
      api.check("point: SketchOutput carries the stable vertex", Boolean(outputVertex), entity.vertexSpecs[0].id);
      api.deepEqual("point: output vertex position", outputVertex?.position, point(3, 4));
    }
    return "exact-target";
  },

  "sketch-entity-point-negative"(api) {
    const doc = newSketch("entity-point-negative");
    addEntityFail(api, doc, "point NaN", "point", { position: point(Number.NaN, 0) }, ["nonFiniteCoordinate"]);
    addEntityFail(api, doc, "point infinite", "point", { position: point(0, Number.POSITIVE_INFINITY) }, ["nonFiniteCoordinate"]);
    api.check("point negative: no stable output vertex was published", doc.identity.entityIds.size === 0 && doc.vertices().length === 0);
    return "fail-closed";
  },

  "sketch-entity-line-positive"(api) {
    const doc = newSketch("entity-line-positive");
    const entity = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(4, 2) });
    if (!entity) return "fail-closed";
    api.equal("line: class normal", entity.class, "normal");
    api.equal("line: profile eligible", entity.profileEligible, true);
    api.deepEqual("line: endpoint roles", entity.vertexSpecs.map((v) => v.role), ["start", "end"]);
    api.check("line: endpoints are distinct vertices", entity.vertexSpecs[0].id !== entity.vertexSpecs[1].id);
    roundTripEntity(api, doc, entity, "line");
    const solved = solveUnderOrSolved(api, doc, "line");
    const created = createOutputOk(api, doc, "line", solved);
    if (created.status === "resolved") {
      api.check("line: output has one open wire", created.output.wires.length === 1 && created.output.regions.length === 0);
    }
    return "exact-target";
  },

  "sketch-entity-line-negative"(api) {
    const doc = newSketch("entity-line-negative");
    const entity = addEntityOk(api, doc, "zero line", "line", { start: point(1, 1), end: point(1, 1) });
    if (!entity) return "fail-closed";
    api.equal("zero line: entity exists before profile validation", entity.kind, "line");
    const extraction = extractProfiles(doc);
    api.check(
      "zero line: rejected for profile output",
      extraction.rejected.some((entry) => entry.entityId === entity.id && entry.code === "degenerateLine"),
      JSON.stringify(extraction.rejected),
    );
    api.check(
      "zero line: creates no profile edge",
      !extraction.edges.some((edge) => edge.entityId === entity.id),
      JSON.stringify(extraction.edges.map((edge) => edge.entityId)),
    );
    api.check("zero line: no region emitted", extraction.regions.length === 0, String(extraction.regions.length));
    return "fail-closed";
  },

  "sketch-entity-circle-positive"(api) {
    const doc = newSketch("entity-circle-positive");
    const entity = addEntityOk(api, doc, "circle", "circle", { center: point(1, 2), radius: 5 });
    if (!entity) return "fail-closed";
    api.deepEqual("circle: center role", entity.vertexSpecs.map((v) => v.role), ["center"]);
    api.deepEqual("circle: parameterization", entity.spec.parameterization, { startParameter: 0, sweep: Math.PI * 2 });
    api.equal("circle: closed-loop rule", entity.spec.parameterization.sweep, Math.PI * 2);
    roundTripEntity(api, doc, entity, "circle");
    const extraction = extractProfiles(doc);
    api.equal("circle: one closed loop", extraction.loops.length, 1);
    api.check("circle: loop is closed", extraction.loops[0]?.closed === true);
    api.equal("circle: one region", extraction.regions.length, 1);
    api.equal("circle: region outer role", extraction.regions[0]?.loops?.[0]?.role, "outer");
    solveUnderOrSolved(api, doc, "circle");
    return "exact-target";
  },

  "sketch-entity-circle-negative"(api) {
    const doc = newSketch("entity-circle-negative");
    for (const radius of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      addEntityFail(api, doc, `circle radius ${String(radius)}`, "circle", { center: point(0, 0), radius }, ["invalidRadius"]);
    }
    const extraction = extractProfiles(doc);
    api.equal("circle negative: no circular region", extraction.regions.length, 0);
    api.check("circle negative: no identity published", doc.identity.entityIds.size === 0);
    return "fail-closed";
  },

  "sketch-entity-arc-positive"(api) {
    const doc = newSketch("entity-arc-positive");
    const entity = addEntityOk(api, doc, "arc", "arc", {
      center: point(0, 0),
      radius: 2,
      startAngle: 0,
      endAngle: -Math.PI / 2,
    });
    if (!entity) return "fail-closed";
    api.deepEqual("arc: center/start/end roles", entity.vertexSpecs.map((v) => v.role), ["center", "start", "end"]);
    api.equal("arc: start parameter preserved", entity.spec.startAngle, 0);
    api.equal("arc: end parameter preserved", entity.spec.endAngle, -Math.PI / 2);
    api.check("arc: parameter direction preserved (negative sweep)", entity.spec.sweep < 0, String(entity.spec.sweep));
    api.equal("arc: open closure semantics", entity.profileEligible, true);
    roundTripEntity(api, doc, entity, "arc");
    const solved = solveUnderOrSolved(api, doc, "arc");
    const extraction = extractProfiles(doc);
    api.equal("arc: one open wire", extraction.wires.length, 1);
    api.equal("arc: no closed region", extraction.regions.length, 0);
    api.check("arc: wire not mislabeled closed", extraction.wires[0]?.closed === false);
    createOutputOk(api, doc, "arc", solved);
    return "exact-target";
  },

  "sketch-entity-arc-negative"(api) {
    const doc = newSketch("entity-arc-negative");
    addEntityFail(
      api,
      doc,
      "arc invalid radius",
      "arc",
      { center: point(0, 0), radius: 0, startAngle: 0, endAngle: 1 },
      ["invalidRadius"],
    );
    addEntityFail(
      api,
      doc,
      "arc non-finite parameter",
      "arc",
      { center: point(0, 0), radius: 1, startAngle: 0, endAngle: Number.NaN },
      ["nonFiniteArcParameter"],
    );
    api.check("arc negative: invalid values were not normalized", doc.entityCount() === 0 && doc.vertices().length === 0);
    return "fail-closed";
  },

  "sketch-entity-ellipse-positive"(api) {
    const doc = newSketch("entity-ellipse-positive");
    const entity = addEntityOk(api, doc, "ellipse", "ellipse", {
      center: point(0, 0),
      majorRadius: 3,
      minorRadius: 1.5,
      rotation: 0.3,
    });
    if (!entity) return "fail-closed";
    api.deepEqual("ellipse: center/axis roles", entity.vertexSpecs.map((v) => v.role), ["center", "majorAxis", "minorAxis"]);
    api.deepEqual(
      "ellipse: radii/orientation round-trip",
      [entity.spec.majorRadius, entity.spec.minorRadius, entity.spec.rotation],
      [3, 1.5, 0.3],
    );
    roundTripEntity(api, doc, entity, "ellipse");
    const extraction = extractProfiles(doc);
    api.equal("ellipse: one region", extraction.regions.length, 1);
    solveUnderOrSolved(api, doc, "ellipse");
    return "exact-target";
  },

  "sketch-entity-ellipse-negative"(api) {
    const doc = newSketch("entity-ellipse-negative");
    addEntityFail(
      api,
      doc,
      "ellipse zero major",
      "ellipse",
      { center: point(0, 0), majorRadius: 0, minorRadius: 1 },
      ["invalidEllipseRadii"],
    );
    addEntityFail(
      api,
      doc,
      "ellipse negative minor",
      "ellipse",
      { center: point(0, 0), majorRadius: 2, minorRadius: -1 },
      ["invalidEllipseRadii"],
    );
    const extraction = extractProfiles(doc);
    api.equal("ellipse negative: no region", extraction.regions.length, 0);
    return "fail-closed";
  },

  "sketch-entity-elliptical-arc-positive"(api) {
    const doc = newSketch("entity-elliptical-arc-positive");
    const entity = addEntityOk(api, doc, "elliptical arc", "ellipticalArc", {
      center: point(0, 0),
      majorRadius: 3,
      minorRadius: 2,
      rotation: 0.2,
      startParameter: 0.1,
      endParameter: 0.4,
    });
    if (!entity) return "fail-closed";
    api.deepEqual("elliptical arc: center/start/end roles", entity.vertexSpecs.map((v) => v.role), ["center", "start", "end"]);
    api.check(
      "elliptical arc: ordered parameter domain",
      entity.spec.startParameter < entity.spec.endParameter,
      `${entity.spec.startParameter}..${entity.spec.endParameter}`,
    );
    roundTripEntity(api, doc, entity, "elliptical arc");
    const solved = solveUnderOrSolved(api, doc, "elliptical arc");
    const extraction = extractProfiles(doc);
    api.equal("elliptical arc: one open wire", extraction.wires.length, 1);
    createOutputOk(api, doc, "elliptical arc", solved);
    return "exact-target";
  },

  "sketch-entity-elliptical-arc-negative"(api) {
    const doc = newSketch("entity-elliptical-arc-negative");
    addEntityFail(
      api,
      doc,
      "elliptical arc invalid ellipse",
      "ellipticalArc",
      { center: point(0, 0), majorRadius: -1, minorRadius: 2, rotation: 0, startParameter: 0, endParameter: 0.2 },
      ["invalidEllipseRadii"],
    );
    addEntityFail(
      api,
      doc,
      "elliptical arc non-finite domain",
      "ellipticalArc",
      { center: point(0, 0), majorRadius: 3, minorRadius: 2, rotation: 0, startParameter: 0, endParameter: Number.NaN },
      ["nonFiniteEllipticalArcDomain"],
    );
    api.check(
      "elliptical arc negative: no endpoint binding guessed",
      doc.entityCount() === 0 && doc.vertices().length === 0,
    );
    return "fail-closed";
  },

  "sketch-entity-bezier-positive"(api) {
    const doc = newSketch("entity-bezier-positive");
    const controlPoints = [point(0, 0), point(1, 2), point(3, 2), point(4, 0)];
    const entity = addEntityOk(api, doc, "bezier", "bezier", { controlPoints });
    if (!entity) return "fail-closed";
    api.deepEqual(
      "bezier: control-point roles in order",
      entity.vertexSpecs.map((v) => v.role),
      ["controlPoint[0]", "controlPoint[1]", "controlPoint[2]", "controlPoint[3]"],
    );
    api.equal("bezier: degree", entity.spec.degree, 3);
    api.deepEqual("bezier: control points round-trip", entity.spec.controlPoints, controlPoints);
    roundTripEntity(api, doc, entity, "bezier");
    solveUnderOrSolved(api, doc, "bezier");
    return "exact-target";
  },

  "sketch-entity-bezier-negative"(api) {
    const doc = newSketch("entity-bezier-negative");
    addEntityFail(api, doc, "bezier one control point", "bezier", { controlPoints: [point(0, 0)] }, [
      "insufficientBezierControlPoints",
    ]);
    addEntityFail(
      api,
      doc,
      "bezier non-finite control",
      "bezier",
      { controlPoints: [point(0, 0), point(Number.NaN, 1)] },
      ["nonFiniteBezierControlPoint"],
    );
    addEntityFail(
      api,
      doc,
      "bezier closed",
      "bezier",
      { controlPoints: [point(0, 0), point(1, 1)], closed: true },
      ["closedBezierUnsupported"],
    );
    api.check("bezier negative: no partial control-point list accepted", doc.entityCount() === 0);
    return "fail-closed";
  },

  "sketch-entity-fitspline-positive"(api) {
    const doc = newSketch("entity-fitspline-positive");
    const points = [point(0, 0), point(1, 1), point(2, 0.5), point(3, 1)];
    const entity = addEntityOk(api, doc, "fit spline", "fitSpline", { points, closed: false });
    if (!entity) return "fail-closed";
    api.deepEqual(
      "fit spline: interpolation roles in authored order",
      entity.vertexSpecs.map((v) => v.role),
      ["fitPoint[0]", "fitPoint[1]", "fitPoint[2]", "fitPoint[3]"],
    );
    api.equal("fit spline: declared closure", entity.spec.closed, false);
    api.deepEqual("fit spline: points round-trip", entity.spec.points, points);
    roundTripEntity(api, doc, entity, "fit spline");
    solveUnderOrSolved(api, doc, "fit spline");
    return "exact-target";
  },

  "sketch-entity-fitspline-negative"(api) {
    const doc = newSketch("entity-fitspline-negative");
    addEntityFail(api, doc, "fit spline one point", "fitSpline", { points: [point(0, 0)] }, ["insufficientSplinePoints"]);
    addEntityFail(
      api,
      doc,
      "fit spline non-finite point",
      "fitSpline",
      { points: [point(0, 0), point(1, Number.NaN)] },
      ["nonFiniteSplinePoint"],
    );
    const extraction = extractProfiles(doc);
    api.check("fit spline negative: no fallback line/edge", extraction.edges.length === 0, String(extraction.edges.length));
    return "fail-closed";
  },

  "sketch-entity-regularpolygon-positive"(api) {
    const doc = newSketch("entity-regularpolygon-positive");
    const entity = addEntityOk(api, doc, "regular polygon", "regularPolygon", {
      center: point(0, 0),
      firstVertex: point(2, 0),
      sides: 6,
    });
    if (!entity) return "fail-closed";
    api.equal("polygon: side count", entity.spec.sides, 6);
    api.equal("polygon: center and vertex ids", entity.vertexSpecs.length, 7);
    api.equal("polygon: generated edge count", entity.generatedEdges.length, 6);
    api.check(
      "polygon: generated edges carry constructor provenance",
      entity.generatedEdges.every((edge) => edge.origin === "constructor" && typeof edge.id === "string"),
    );
    api.check(
      "polygon: generated vertices carry constructor provenance",
      entity.vertexSpecs.every((vertex) => vertex.origin === "constructor"),
    );
    roundTripEntity(api, doc, entity, "polygon");
    const extraction = extractProfiles(doc);
    api.equal("polygon: one closed region", extraction.regions.length, 1);
    solveUnderOrSolved(api, doc, "polygon");
    return "exact-target";
  },

  "sketch-entity-regularpolygon-negative"(api) {
    const doc = newSketch("entity-regularpolygon-negative");
    addEntityFail(
      api,
      doc,
      "polygon fewer than three sides",
      "regularPolygon",
      { center: point(0, 0), firstVertex: point(1, 0), sides: 2 },
      ["invalidPolygonSides"],
    );
    addEntityFail(
      api,
      doc,
      "polygon non-positive radius",
      "regularPolygon",
      { center: point(0, 0), firstVertex: point(0, 0), sides: 4 },
      ["invalidPolygonRadius"],
    );
    api.check("polygon negative: no partial polygon", doc.entityCount() === 0 && doc.vertices().length === 0);
    return "fail-closed";
  },

  "sketch-entity-rectangle-positive"(api) {
    const doc = newSketch("entity-rectangle-positive");
    const entity = addEntityOk(api, doc, "rectangle", "rectangle", {
      firstCorner: point(0, 0),
      secondCorner: point(4, 3),
    });
    if (!entity) return "fail-closed";
    api.equal("rectangle: four corner vertices", entity.vertexSpecs.length, 4);
    api.equal("rectangle: four generated edges", entity.generatedEdges.length, 4);
    api.equal("rectangle: four automatic constraints", entity.generatedConstraints.length, 4);
    api.check(
      "rectangle: automatic constraints carry origin:constructor",
      entity.generatedConstraints.every((constraint) => constraint.origin === "constructor" && typeof constraint.id === "string"),
    );
    api.check(
      "rectangle: automatic constraints are horizontal/vertical",
      entity.generatedConstraints.every((constraint) => ["horizontal", "vertical"].includes(constraint.kind)),
    );
    api.check(
      "rectangle: generated edges join persistent corners",
      entity.generatedEdges.every((edge) => edge.vertexIds.length === 2 && edge.vertexIds.every((id) => typeof id === "string")),
    );
    roundTripEntity(api, doc, entity, "rectangle");
    const cold = SketchDocument.deserialize(doc.serialize());
    api.equal(
      "rectangle: automatic constraints survive cold-open",
      cold.getEntity(entity.id)?.generatedConstraints?.length,
      4,
    );
    const extraction = extractProfiles(doc);
    api.equal("rectangle: one closed region", extraction.regions.length, 1);
    solveUnderOrSolved(api, doc, "rectangle");
    return "exact-target";
  },

  "sketch-entity-rectangle-negative"(api) {
    const doc = newSketch("entity-rectangle-negative");
    addEntityFail(
      api,
      doc,
      "rectangle zero width",
      "rectangle",
      { firstCorner: point(1, 0), secondCorner: point(1, 4) },
      ["degenerateRectangle"],
    );
    addEntityFail(
      api,
      doc,
      "rectangle zero height",
      "rectangle",
      { firstCorner: point(0, 2), secondCorner: point(5, 2) },
      ["degenerateRectangle"],
    );
    const extraction = extractProfiles(doc);
    api.equal("rectangle negative: no region", extraction.regions.length, 0);
    return "fail-closed";
  },

  "sketch-entity-text-positive"(api) {
    const doc = newSketch("entity-text-positive");
    const entity = addEntityOk(api, doc, "text", "text", {
      text: "AB",
      fontName: "OpenSans-Regular.ttf",
      fontSize: 10,
      placement: { origin: point(0, 0), width: 4, height: 2, rotation: 0 },
      glyphContours: [validGlyphBox(0), validGlyphBox(2)],
    });
    if (!entity) return "fail-closed";
    api.equal("text: annotation class", entity.class, "annotation");
    api.equal("text: profileEligible by kind", entity.profileEligible, true);
    api.deepEqual(
      "text: anchor/corner roles",
      entity.vertexSpecs.map((v) => v.role),
      ["anchor", "corner[0]", "corner[1]", "corner[2]", "corner[3]"],
    );
    api.deepEqual("text: content round-trips", entity.spec.text, "AB");
    roundTripEntity(api, doc, entity, "text");
    const extraction = extractProfiles(doc);
    api.equal("text: two valid glyph regions", extraction.regions.length, 2);
    api.equal("text: no rejected glyphs", extraction.rejected.length, 0);
    const solved = solveUnderOrSolved(api, doc, "text");
    createOutputOk(api, doc, "text", solved);
    return "exact-target";
  },

  "sketch-entity-text-negative"(api) {
    const doc = newSketch("entity-text-negative");
    addEntityFail(
      api,
      doc,
      "text non-finite font size",
      "text",
      {
        text: "A",
        fontName: "OpenSans-Regular.ttf",
        fontSize: Number.NaN,
        placement: { origin: point(0, 0), width: 2, height: 2, rotation: 0 },
        glyphContours: [validGlyphBox()],
      },
      ["invalidTextFontSize"],
    );
    addEntityFail(
      api,
      doc,
      "text invalid placement",
      "text",
      {
        text: "A",
        fontName: "OpenSans-Regular.ttf",
        fontSize: 10,
        placement: { origin: point(0, 0), width: 0, height: 2, rotation: 0 },
        glyphContours: [validGlyphBox()],
      },
      ["invalidTextPlacement"],
    );
    const extraction = extractProfiles(doc);
    api.equal("text negative: no glyph profile", extraction.regions.length, 0);
    return "fail-closed";
  },

  "sketch-entity-image-positive"(api) {
    const doc = newSketch("entity-image-positive");
    const entity = addEntityOk(api, doc, "image", "image", {
      imageRef: { id: "img-logo-1", status: "resolved" },
      placement: { firstCorner: point(0, 0), secondCorner: point(4, 3) },
    });
    if (!entity) return "fail-closed";
    api.equal("image: annotation class", entity.class, "annotation");
    api.equal("image: imageId round-trips", entity.spec.imageRef.id, "img-logo-1");
    const ids = [entity.id, entity.spec.imageRef.id, ...entity.vertexSpecs.map((v) => v.id)];
    api.check("image: imageId is distinct from entity/corner ids", new Set(ids).size === ids.length, ids.join(","));
    api.equal("image: four generated corner vertices", entity.vertexSpecs.length, 4);
    api.equal("image: not profile eligible without an explicit spec", entity.profileEligible, false);
    roundTripEntity(api, doc, entity, "image");
    const extraction = extractProfiles(doc);
    api.check(
      "image: extraction rejects image profile geometry rather than conflating ids",
      extraction.rejected.some((entry) => entry.entityId === entity.id && entry.code === "imageProfileUnsupported"),
    );
    solveUnderOrSolved(api, doc, "image");
    return "exact-target";
  },

  "sketch-entity-image-negative"(api) {
    const doc = newSketch("entity-image-negative");
    addEntityFail(
      api,
      doc,
      "image unresolved reference",
      "image",
      {
        imageRef: { id: "img-missing", status: "missing" },
        placement: { firstCorner: point(0, 0), secondCorner: point(4, 3) },
      },
      ["unresolvedImageReference"],
    );
    addEntityFail(
      api,
      doc,
      "image non-invertible placement",
      "image",
      {
        imageRef: { id: "img-logo-1", status: "resolved" },
        placement: { firstCorner: point(0, 0), secondCorner: point(0, 3) },
      },
      ["nonInvertibleImagePlacement"],
    );
    api.check(
      "image negative: no arbitrary image or corners substituted",
      doc.entityCount() === 0 && doc.vertices().length === 0,
    );
    return "fail-closed";
  },

  "sketch-entity-polyline-positive"(api) {
    const doc = newSketch("entity-polyline-positive");
    const points = [point(0, 0), point(4, 0), point(4, 3), point(0, 3)];
    const entity = addEntityOk(api, doc, "polyline", "polyline", { points, closed: false });
    if (!entity) return "fail-closed";
    api.deepEqual(
      "polyline: vertex roles in order",
      entity.vertexSpecs.map((v) => v.role),
      ["vertex[0]", "vertex[1]", "vertex[2]", "vertex[3]"],
    );
    api.equal("polyline: generated segment count", entity.generatedEdges.length, 3);
    api.check(
      "polyline: generated segments carry constructor provenance",
      entity.generatedEdges.every((edge) => edge.origin === "constructor"),
    );
    roundTripEntity(api, doc, entity, "polyline");
    const extraction = extractProfiles(doc);
    api.equal("polyline: one open wire", extraction.wires.length, 1);
    api.equal("polyline: no region", extraction.regions.length, 0);
    solveUnderOrSolved(api, doc, "polyline");
    return "exact-target";
  },

  "sketch-entity-polyline-negative"(api) {
    const doc = newSketch("entity-polyline-negative");
    addEntityFail(api, doc, "polyline one point", "polyline", { points: [point(0, 0)] }, [
      "insufficientPolylinePoints",
    ]);
    addEntityFail(
      api,
      doc,
      "polyline all coincident",
      "polyline",
      { points: [point(2, 2), point(2, 2), point(2, 2)] },
      ["insufficientPolylinePoints"],
    );
    const extraction = extractProfiles(doc);
    api.equal("polyline negative: no degenerate profile", extraction.regions.length, 0);
    return "fail-closed";
  },

  /* ----------------------------- construction / text / profiles --------- */

  "sketch-construction-excluded"(api) {
    const doc = newSketch("construction-excluded");
    const rectangle = addEntityOk(api, doc, "normal rectangle", "rectangle", {
      firstCorner: point(0, 0),
      secondCorner: point(10, 10),
    });
    const constructionLine = addEntityOk(api, doc, "construction line", "line", {
      start: point(-5, -5),
      end: point(-5, 15),
      construction: true,
    });
    const constructionLine2 = addEntityOk(api, doc, "construction line 2", "line", {
      start: point(-8, 0),
      end: point(-8, 6),
      construction: true,
    });
    const constructionCircle = addEntityOk(api, doc, "construction circle", "circle", {
      center: point(0, 0),
      radius: 3,
      construction: true,
    });
    if (!rectangle || !constructionLine || !constructionLine2 || !constructionCircle) return "fail-closed";
    addConstraintOk(api, doc, "construction horizontal", "horizontal", [
      bindingEntityRef(constructionLine.id, "line"),
    ]);
    addConstraintOk(api, doc, "construction equal", "equal", [
      bindingEntityRef(constructionLine.id, "lineA"),
      bindingEntityRef(constructionLine2.id, "lineB"),
    ]);
    const solved = solveUnderOrSolved(api, doc, "construction solve");
    api.check(
      "construction: entities participate in solve",
      solved.residuals?.some((entry) => entry.constraintId && entry.residual <= SOLVER_TOLERANCES.length),
    );
    const ir = buildSolverIr(doc);
    api.equal("construction: solver IR carries construction entities", ir.entities.filter((entity) => entity.construction).length, 3);
    const extraction = extractProfiles(doc);
    api.equal("construction: only the normal region is emitted", extraction.regions.length, 1);
    api.check(
      "construction: no construction edge enters profiles",
      extraction.edges.every((edge) => edge.entityId === rectangle.id),
      JSON.stringify(extraction.edges.map((edge) => edge.entityId)),
    );
    api.check(
      "construction: construction eligibility is excluded",
      extraction.profileEligibility
        .filter((entry) => [constructionLine.id, constructionLine2.id, constructionCircle.id].includes(entry.entityId))
        .every((entry) => entry.eligible === false && entry.reason === "constructionExcluded"),
    );
    api.equal("construction: normal rectangle remains eligible", extraction.profileEligibility.find((entry) => entry.entityId === rectangle.id)?.eligible, true);
    const requested = requestSolidProfile(doc, { entityIds: [rectangle.id, constructionLine.id] });
    api.check("construction: mixed selection resolves the normal profile only", requested.status === "resolved" && requested.regions.length === 1, requested.status);
    return "exact-target";
  },

  "sketch-construction-only-profile"(api) {
    const doc = newSketch("construction-only-profile");
    const rectangle = addEntityOk(api, doc, "construction rectangle", "rectangle", {
      firstCorner: point(0, 0),
      secondCorner: point(4, 4),
      construction: true,
    });
    if (!rectangle) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("construction-only: no region from construction geometry", extraction.regions.length, 0);
    const requested = requestSolidProfile(doc, { entityIds: [rectangle.id] });
    api.failClosed("construction-only profile", requested, ["constructionExcluded"]);
    api.equal("construction-only: extrudable region count", requested.regions?.length ?? 0, 0);
    return "fail-closed";
  },

  "sketch-text-profile-eligible"(api) {
    const doc = newSketch("text-profile-eligible");
    const text = addEntityOk(api, doc, "text", "text", {
      text: "A",
      fontName: "OpenSans-Regular.ttf",
      fontSize: 10,
      placement: { origin: point(0, 0), width: 2, height: 2, rotation: 0 },
      glyphContours: [validGlyphBox()],
    });
    if (!text) return "fail-closed";
    api.equal("text profile: annotation class", text.class, "annotation");
    api.equal("text profile: kind eligibility is true", text.profileEligible, true);
    const requested = requestSolidProfile(doc, { entityIds: [text.id] });
    api.check("text profile: selected despite annotation classification", requested.status === "resolved", String(requested.status));
    api.equal("text profile: region resolved", requested.regions?.length, 1);
    api.equal("text profile: extrusion eligible", requested.extrusionEligible, true);
    return "exact-target";
  },

  "sketch-text-profile-invalid-glyph"(api) {
    const doc = newSketch("text-profile-invalid-glyph");
    const validText = addEntityOk(api, doc, "valid text", "text", {
      text: "A",
      fontName: "OpenSans-Regular.ttf",
      fontSize: 10,
      placement: { origin: point(0, 0), width: 2, height: 2, rotation: 0 },
      glyphContours: [validGlyphBox()],
    });
    const invalidText = addEntityOk(api, doc, "invalid text", "text", {
      text: "B",
      fontName: "OpenSans-Regular.ttf",
      fontSize: 10,
      placement: { origin: point(0, 0), width: 2, height: 2, rotation: 0 },
      glyphContours: [
        {
          closed: true,
          points: [point(0, 0), point(2, 2), point(0, 2), point(2, 0)],
        },
        { closed: false, points: [point(3, 0), point(4, 0), point(4, 1)] },
      ],
    });
    if (!validText || !invalidText) return "fail-closed";
    api.equal("invalid glyph: valid text remains kind-eligible", validText.profileEligible, true);
    api.equal("invalid glyph: invalid text is not blanket-excluded by kind", invalidText.profileEligible, true);
    const extraction = extractProfiles(doc);
    api.check(
      "invalid glyph: extraction rejects only the invalid text profile",
      extraction.rejected.some((entry) => entry.entityId === invalidText.id && entry.code === "textGlyphInvalid"),
      JSON.stringify(extraction.rejected),
    );
    api.equal("invalid glyph: valid text region still extracted", extraction.regions.length, 1);
    const validRequest = requestSolidProfile(doc, { entityIds: [validText.id] });
    api.check("invalid glyph: valid text profile still resolves", validRequest.status === "resolved", String(validRequest.status));
    const invalidRequest = requestSolidProfile(doc, { entityIds: [invalidText.id] });
    api.failClosed("invalid glyph profile", invalidRequest, ["textGlyphInvalid"]);
    return "fail-closed";
  },

  "sketch-open-wire"(api) {
    const doc = newSketch("open-wire");
    const polyline = addEntityOk(api, doc, "open polyline", "polyline", {
      points: [point(0, 0), point(4, 0), point(4, 3)],
      closed: false,
    });
    if (!polyline) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("open wire: one wire", extraction.wires.length, 1);
    api.equal("open wire: no closed region", extraction.regions.length, 0);
    api.equal("open wire: not mislabeled closed", extraction.wires[0]?.closed, false);
    api.check(
      "open wire: named endpoints persist",
      extraction.wires[0]?.vertexIds?.length === 2 && extraction.wires[0].vertexIds.every((id) => typeof id === "string"),
      JSON.stringify(extraction.wires[0]?.vertexIds),
    );
    return "exact-target";
  },

  "sketch-open-profile-extrude"(api) {
    const doc = newSketch("open-profile-extrude");
    const polyline = addEntityOk(api, doc, "open polyline", "polyline", {
      points: [point(0, 0), point(4, 0), point(4, 3)],
      closed: false,
    });
    if (!polyline) return "fail-closed";
    const requested = requestSolidProfile(doc, { entityIds: [polyline.id] });
    api.failClosed("open profile extrusion", requested, ["openProfile"]);
    api.equal("open profile: no region auto-closed", requested.regions?.length ?? 0, 0);
    const extraction = extractProfiles(doc);
    api.equal("open profile: regions remain zero", extraction.regions.length, 0);
    return "fail-closed";
  },

  "sketch-closed-loop"(api) {
    const doc = newSketch("closed-loop");
    const polyline = addEntityOk(api, doc, "closed polyline", "polyline", {
      points: [point(0, 0), point(4, 0), point(0, 3)],
      closed: true,
    });
    if (!polyline) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("closed loop: exactly one closed region", extraction.regions.length, 1);
    api.equal("closed loop: boundary role", extraction.regions[0]?.loops?.[0]?.role, "outer");
    api.check(
      "closed loop: deterministic region identity",
      typeof extraction.regions[0]?.regionId === "string" && extraction.regions[0].regionId.length > 0,
    );
    const repeat = extractProfiles(doc);
    api.equal("closed loop: region identity is stable across extraction", repeat.regions[0]?.regionId, extraction.regions[0]?.regionId);
    const requested = requestSolidProfile(doc, { entityIds: [polyline.id] });
    api.check("closed loop: solid profile resolves", requested.status === "resolved" && requested.regions.length === 1, String(requested.status));
    return "exact-target";
  },

  "sketch-closed-loop-broken"(api) {
    const doc = newSketch("closed-loop-broken");
    const corners = [point(0, 0), point(4, 0), point(4, 4), point(0, 4)];
    const lines = [];
    for (let index = 0; index < 4; index += 1) {
      const line = addEntityOk(api, doc, `broken line ${index}`, "line", {
        start: corners[index],
        end: corners[(index + 1) % 4],
      });
      if (line) lines.push(line);
    }
    api.equal("broken loop: four independent lines", lines.length, 4);
    const extraction = extractProfiles(doc);
    api.equal("broken loop: no closed region", extraction.regions.length, 0);
    api.equal("broken loop: four open wires", extraction.wires.length, 4);
    api.check(
      "broken loop: near-miss is diagnostic, not closure",
      extraction.diagnostics.some((entry) => entry.code === "loopNearMiss" && entry.closedByDisplayTolerance === false),
      JSON.stringify(extraction.diagnostics),
    );
    const requested = requestSolidProfile(doc, { entityIds: lines.map((line) => line.id) });
    api.failClosed("broken loop region request", requested, ["loopNotClosed"]);
    api.equal("broken loop: display tolerance did not create a region", extraction.regions.length, 0);
    return "fail-closed";
  },

  "sketch-self-intersecting-loop"(api) {
    const doc = newSketch("self-intersecting-loop");
    const polyline = addEntityOk(api, doc, "bowtie", "polyline", {
      points: [point(0, 0), point(2, 2), point(0, 2), point(2, 0)],
      closed: true,
    });
    if (!polyline) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("self-intersect: no arbitrary enclosed area", extraction.regions.length, 0);
    api.check(
      "self-intersect: extraction reports the crossing",
      extraction.rejected.some((entry) => entry.entityId === polyline.id && entry.code === "selfIntersectingLoop"),
      JSON.stringify(extraction.rejected),
    );
    const requested = requestSolidProfile(doc, { entityIds: [polyline.id] });
    api.failClosed("self-intersecting profile request", requested, ["selfIntersectingLoop"]);
    return "fail-closed";
  },

  "sketch-nested-loops"(api) {
    const doc = newSketch("nested-loops");
    const rectangle = addEntityOk(api, doc, "outer rectangle", "rectangle", {
      firstCorner: point(0, 0),
      secondCorner: point(10, 10),
    });
    const circle = addEntityOk(api, doc, "inner circle", "circle", { center: point(5, 5), radius: 2 });
    if (!rectangle || !circle) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("nested: one region", extraction.regions.length, 1);
    api.deepEqual(
      "nested: outer + hole loop roles",
      extraction.regions[0]?.loops?.map((loop) => loop.role),
      ["outer", "hole"],
    );
    api.check(
      "nested: RegionId is persistent and deterministic",
      typeof extraction.regions[0]?.regionId === "string" && extraction.regions[0].regionId.length > 0,
    );
    api.check(
      "nested: signature excludes area/centroid/ordinal",
      typeof extraction.regions[0]?.signature === "string" &&
        !/area|centroid|ordinal/i.test(extraction.regions[0].signature),
      extraction.regions[0]?.signature,
    );
    const repeat = extractProfiles(doc);
    api.equal("nested: RegionId stable across re-extraction", repeat.regions[0]?.regionId, extraction.regions[0]?.regionId);
    const requested = requestSolidProfile(doc, { entityIds: [rectangle.id] });
    api.check(
      "nested: outer boundary region includes the hole",
      requested.status === "resolved" && requested.regions[0]?.loops?.length === 2,
      String(requested.status),
    );
    return "exact-target";
  },

  "sketch-nested-loops-ambiguous"(api) {
    const doc = newSketch("nested-loops-ambiguous");
    addEntityOk(api, doc, "rectangle A", "rectangle", { firstCorner: point(0, 0), secondCorner: point(4, 4) });
    addEntityOk(api, doc, "rectangle B", "rectangle", { firstCorner: point(2, 2), secondCorner: point(6, 6) });
    const extraction = extractProfiles(doc);
    api.equal("ambiguous nesting: no region assigned by area order", extraction.regions.length, 0);
    api.check(
      "ambiguous nesting: explicit diagnostic",
      extraction.diagnostics.some((entry) => entry.code === "ambiguousNesting"),
      JSON.stringify(extraction.diagnostics),
    );
    const requested = requestSolidProfile(doc, {});
    api.failClosed("ambiguous nesting profile request", requested, ["ambiguousNesting"]);
    return "fail-closed";
  },

  "sketch-degenerate-profile"(api) {
    const doc = newSketch("degenerate-profile");
    const polyline = addEntityOk(api, doc, "zero-area closed polyline", "polyline", {
      points: [point(0, 0), point(4, 0)],
      closed: true,
    });
    if (!polyline) return "fail-closed";
    const extraction = extractProfiles(doc);
    api.equal("degenerate: no region", extraction.regions.length, 0);
    api.check(
      "degenerate: explicit degenerate-loop diagnostic",
      extraction.rejected.some((entry) => entry.entityId === polyline.id && entry.code === "degenerateLoop"),
      JSON.stringify(extraction.rejected),
    );
    const requested = requestSolidProfile(doc, { entityIds: [polyline.id] });
    api.failClosed("degenerate profile request", requested, ["degenerateLoop"]);
    api.check("degenerate: no zero-volume solid reported valid", (requested.regions?.length ?? 0) === 0);
    return "fail-closed";
  },

  /* ----------------------------- solver / DOF --------------------------- */

  "sketch-dof-under"(api) {
    const doc = newSketch("dof-under");
    addEntityOk(api, doc, "free line", "line", { start: point(0, 0), end: point(3, 1) });
    const result = solveSketch(doc, { seed: 4242 });
    api.equal("dof under: under-constrained status", result.status, "underConstrained");
    api.check("dof under: DOF greater than zero", result.dof > 0, String(result.dof));
    api.equal("dof under: not ok:true", result.ok, false);
    api.check("dof under: residual", Number.isFinite(result.residualMax) && result.residualMax <= 1e-7, String(result.residualMax));
    api.check("dof under: iterations", result.iterations >= 1, String(result.iterations));
    api.equal("dof under: solver version", result.solverVersion, SOLVER_ENVELOPE.solverVersion);
    api.equal("dof under: seed echoed", result.seed, 4242);
    api.check("dof under: solvedHash present", typeof result.solvedHash === "string" && result.solvedHash.startsWith("sketch-solved-v1:"));
    api.equal("dof under: validity true", result.validity.valid, true);
    createOutputOk(api, doc, "dof under", result);
    return "exact-target";
  },

  "sketch-dof-under-invalid-output"(api) {
    const doc = newSketch("dof-under-invalid-output");
    addEntityOk(api, doc, "free line", "line", { start: point(0, 0), end: point(3, 1) });
    const result = solveSketch(doc);
    api.equal("dof under invalid: base solve under-constrained", result.status, "underConstrained");
    const tamperedHash = { ...result, solvedHash: "sketch-solved-v1:tampered" };
    createOutputFail(api, doc, "tampered solvedHash", tamperedHash, ["solvedHashMismatch"]);
    const missingEnvelope = { ...result, validity: undefined };
    createOutputFail(api, doc, "missing solve envelope", missingEnvelope, ["invalidSolveEnvelope"]);
    const session = new SketchSolveSession(doc);
    session.ingest(result);
    api.check("dof under invalid: healthy output was current", session.currentOutput().status === "current");
    session.ingest(tamperedHash);
    const current = session.currentOutput();
    api.check("dof under invalid: cached geometry is not current", current.status === "stale" && current.output === null, JSON.stringify(current));
    api.equal("dof under invalid: presentedAsCurrent", current.presentedAsCurrent, false);
    api.check("dof under invalid: last healthy retained but not current", Boolean(current.lastHealthyOutput));
    return "fail-closed";
  },

  "sketch-dof-over-accept-driven"(api) {
    const doc = newSketch("dof-over-accept-driven");
    const circle = addEntityOk(api, doc, "driven circle", "circle", { center: point(0, 0), radius: 5 });
    if (!circle) return "fail-closed";
    addConstraintOk(api, doc, "fix circle", "fix", [bindingEntityRef(circle.id, "entity")]);
    const dimension = addConstraintOk(api, doc, "conflicting radius", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true },
    });
    if (!dimension) return "fail-closed";
    const over = solveSketch(doc);
    api.equal("accept-driven: conflict is detected first", over.status, "overConstrained");
    api.check("accept-driven: conflict ids are present", over.failedConstraintIds.length + over.redundantConstraintIds.length > 0);
    const accepted = acceptDimensionAsDriven(doc, dimension.id);
    api.equal("accept-driven: explicit accept succeeds", accepted.status, "ok");
    api.equal("accept-driven: driving state changes explicitly", doc.getConstraint(dimension.id)?.dimension?.driving, false);
    api.equal("accept-driven: acceptedAsDriven flag", doc.getConstraint(dimension.id)?.acceptedAsDriven, true);
    api.check(
      "accept-driven: conflicting ids preserved at accept time",
      Array.isArray(accepted.acceptedConflictIds) && accepted.acceptedConflictIds.length > 0,
      JSON.stringify(accepted.acceptedConflictIds),
    );
    const solved = solveSketch(doc);
    api.equal("accept-driven: sketch solves after explicit accept", solved.status, "solved");
    api.equal("accept-driven: output is valid", solved.validity.valid, true);
    const diagnostic = solved.diagnostics.find((entry) => entry.code === "acceptedAsDriven");
    api.check("accept-driven: diagnostics preserve conflicting ids", Boolean(diagnostic), JSON.stringify(solved.diagnostics));
    api.check(
      "accept-driven: conflict ids include the dimension and its conflicting constraint",
      (diagnostic?.constraintIds ?? []).includes(dimension.id) && (diagnostic?.constraintIds ?? []).length > 1,
      JSON.stringify(diagnostic?.constraintIds ?? []),
    );
    createOutputOk(api, doc, "accept-driven", solved);
    return "exact-target";
  },

  "sketch-dof-over"(api) {
    const doc = newSketch("dof-over");
    const circle = addEntityOk(api, doc, "over circle", "circle", { center: point(0, 0), radius: 5 });
    if (!circle) return "fail-closed";
    addConstraintOk(api, doc, "fix circle", "fix", [bindingEntityRef(circle.id, "entity")]);
    addConstraintOk(api, doc, "radius 5", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(5, "mm"), driving: true },
    });
    addConstraintOk(api, doc, "radius 7", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true },
    });
    const result = solveFailClosed(api, doc, "dof over");
    api.equal("dof over: over-constrained status", result.status, "overConstrained");
    api.check("dof over: failed or redundant constraint ids", result.failedConstraintIds.length > 0 || result.redundantConstraintIds.length > 0, JSON.stringify({ failed: result.failedConstraintIds, redundant: result.redundantConstraintIds }));
    api.check(
      "dof over: conflictRank is a real deterministic ordering",
      result.conflictRank.length >= 2 && result.conflictRank.every((entry, index) => entry.rank === index + 1),
      JSON.stringify(result.conflictRank),
    );
    api.check("dof over: no valid fully solved profile", result.status !== "solved" && result.validity.valid === false);
    createOutputFail(api, doc, "dof over", result, ["solveNotConsumable"]);
    return "fail-closed";
  },

  "sketch-solve-failed"(api) {
    const doc = newSketch("solve-failed");
    addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(1, 0) });
    const session = new SketchSolveSession(doc);
    const healthy = session.solve({});
    api.check("solve failed: healthy output first", healthy.result.validity.valid === true && session.currentOutput().status === "current");
    const modes = [
      ["iterationBudget", "iterationBudgetExceeded"],
      ["deadline", "deadlineExceeded"],
      ["nonConvergence", "nonConvergence"],
    ];
    for (const [mode, code] of modes) {
      const failed = session.solve({ simulateFailure: { mode }, maxIterations: 12 });
      api.equal(`solve failed ${mode}: status failed`, failed.result.status, "failed");
      api.equal(`solve failed ${mode}: ok is false`, failed.result.ok, false);
      api.equal(`solve failed ${mode}: validity false`, failed.result.validity.valid, false);
      api.check(`solve failed ${mode}: residual above tolerance`, failed.result.residualMax > SOLVER_TOLERANCES.length, String(failed.result.residualMax));
      api.check(`solve failed ${mode}: iteration diagnostics`, failed.result.iterations >= 1 && failed.result.diagnostics.some((entry) => entry.code === code));
      createOutputFail(api, doc, `solve failed ${mode}`, failed.result, ["solveNotConsumable"]);
      const current = session.currentOutput();
      api.check(
        `solve failed ${mode}: last-healthy geometry is not presented as current`,
        current.status === "stale" && current.output === null && current.presentedAsCurrent === false && Boolean(current.lastHealthyOutput),
        JSON.stringify({ status: current.status, presented: current.presentedAsCurrent }),
      );
    }
    return "fail-closed";
  },

  /* ----------------------------- binding persistence -------------------- */

  "sketch-binding-persistence"(api) {
    const doc = newSketch("binding-persistence");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(5, 0) });
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(2, 1) });
    if (!line || !pointEntity) return "fail-closed";
    const pointVertex = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "coincident binding", "coincident", [
      bindingVertexRef(pointVertex, "point", "left"),
      bindingEntityRef(line.id, "lineSupport", "left"),
    ]);
    if (!constraint) return "fail-closed";
    const tuple = JSON.stringify(bindingTuple(constraint));
    const digest = bindingDigest(constraint);
    api.equal("binding: side recorded at creation", constraint.bindings[0].side, "left");
    doc.moveVertex(line.vertexSpecs[0].id, point(-1, 0));
    const solved = solveUnderOrSolved(api, doc, "binding edit/drag/solve", {
      drag: { vertexId: pointVertex, position: point(3, 3) },
    });
    api.check("binding: solve keeps the authored tuple", JSON.stringify(bindingTuple(constraint)) === tuple, JSON.stringify(bindingTuple(constraint)));
    api.equal("binding: digest unchanged after solve", bindingDigest(constraint), digest);
    api.deepEqual("binding: solve projects the bound point onto the line", solvedVertexPosition(solved, pointVertex), point(3, 0));
    const state = doc.serialize();
    const cold = SketchDocument.deserialize(state);
    const coldConstraint = cold.getConstraint(constraint.id);
    api.check("binding: constraint survives cold-open", Boolean(coldConstraint));
    if (coldConstraint) {
      api.equal("binding: cold-open tuple identical", JSON.stringify(bindingTuple(coldConstraint)), tuple);
      api.equal("binding: cold-open digest identical", bindingDigest(coldConstraint), digest);
      const resolution = resolveConstraintBindings(cold.world(), coldConstraint);
      api.equal("binding: cold-open resolves", resolution.status, "resolved");
      const target = resolution.resolved.find((entry) => entry.kind === "vertex");
      api.equal("binding: original vertex target is used", target?.vertex?.id, pointVertex);
    }
    return "exact-target";
  },

  "sketch-nearest-point-rebind"(api) {
    const doc = newSketch("nearest-point-rebind");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(5, 0) });
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(2, 1) });
    if (!line || !pointEntity) return "fail-closed";
    const boundVertex = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "coincident binding", "coincident", [
      bindingVertexRef(boundVertex, "point"),
      bindingEntityRef(line.id, "lineSupport"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("rebind: bound entity removed", doc.removeEntity(pointEntity.id).status, "ok");
    const replacement = addEntityOk(api, doc, "nearest replacement point", "point", { position: point(2, 1) });
    if (!replacement) return "fail-closed";
    const replacementVertex = replacement.vertexSpecs[0].id;
    api.check(
      "rebind: replacement coincides with the original point position",
      replacementVertex !== boundVertex && replacement.spec.position.x === 2 && replacement.spec.position.y === 1,
    );
    const resolution = resolveConstraintBindings(doc.world(), constraint);
    api.equal("rebind: stale binding status", resolution.status, "stale");
    api.equal("rebind: no resolved target", resolution.resolved.length, 0);
    api.check(
      "rebind: diagnostic prevents nearest-point substitution",
      resolution.diagnostics.some(
        (entry) => entry.code === "staleVertexBinding" && entry.preventedRebind === true && entry.expectedVertexId === boundVertex,
      ),
      JSON.stringify(resolution.diagnostics),
    );
    api.check(
      "rebind: replacement vertex is not used",
      !resolution.resolved.some((entry) => entry.vertex?.id === replacementVertex),
    );
    const result = solveFailClosed(api, doc, "rebind solve");
    api.equal("rebind: stale binding fails the solve", result.status, "failed");
    createOutputFail(api, doc, "rebind", result, ["solveNotConsumable"]);
    return "fail-closed";
  },

  /* ----------------------------- manual constraints ---------------------- */

  "sketch-constraint-coincident"(api) {
    const doc = newSketch("constraint-coincident");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(4, 0) });
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(1, 1) });
    if (!line || !pointEntity) return "fail-closed";
    const pointVertex = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "coincident", "coincident", [
      bindingVertexRef(pointVertex, "point"),
      bindingEntityRef(line.id, "lineSupport"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("coincident: infinite underlying line semantics", constraint.semantics.supportsInfiniteLine, true);
    const solved = solveUnderOrSolved(api, doc, "coincident");
    api.deepEqual("coincident: point projected to the line support", solvedVertexPosition(solved, pointVertex), point(1, 0));
    api.equal("coincident: binding roles round-trip", constraint.bindings.map((binding) => binding.role).join(","), "point,lineSupport");
    return "exact-target";
  },

  "sketch-constraint-concentric"(api) {
    const doc = newSketch("constraint-concentric");
    const circle = addEntityOk(api, doc, "circle", "circle", { center: point(1, 2), radius: 3 });
    const arc = addEntityOk(api, doc, "arc", "arc", { center: point(4, 5), radius: 2, startAngle: 0, endAngle: 1 });
    if (!circle || !arc) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "concentric", "concentric", [
      bindingEntityRef(circle.id, "center"),
      bindingEntityRef(arc.id, "center"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("concentric: center roles", constraint.semantics.centerRoles, true);
    const solved = solveUnderOrSolved(api, doc, "concentric");
    api.deepEqual("concentric: arc center moved to the circle center", solved.solved.entities.find((entity) => entity.id === arc.id)?.spec.center, point(1, 2));
    return "exact-target";
  },

  "sketch-constraint-curvature"(api) {
    const doc = newSketch("constraint-curvature");
    const arc1 = addEntityOk(api, doc, "arc 1", "arc", { center: point(0, 0), radius: 5, startAngle: 0, endAngle: Math.PI / 2 });
    const arc2 = addEntityOk(api, doc, "arc 2", "arc", { center: point(0, 0), radius: 5, startAngle: Math.PI / 2, endAngle: Math.PI });
    if (!arc1 || !arc2) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "curvature", "curvature", [
      bindingEntityRef(arc1.id, "arcEnd", "end"),
      bindingEntityRef(arc2.id, "arcStart", "start"),
    ], { continuity: "G2" });
    if (!constraint) return "fail-closed";
    api.equal("curvature: G2 property", constraint.continuity, "G2");
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.equal("curvature: residual evaluable", evaluation.status, "ok");
    api.check("curvature: G2 residual within tolerance", evaluation.residual <= SOLVER_TOLERANCES.curvature, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "curvature", {}, SOLVER_TOLERANCES.curvature);
    return "exact-target";
  },

  "sketch-constraint-equal"(api) {
    const doc = newSketch("constraint-equal");
    const lineA = addEntityOk(api, doc, "line A", "line", { start: point(0, 0), end: point(5, 0) });
    const lineB = addEntityOk(api, doc, "line B", "line", { start: point(0, 2), end: point(2, 2) });
    if (!lineA || !lineB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "equal", "equal", [
      bindingEntityRef(lineA.id, "lineA"),
      bindingEntityRef(lineB.id, "lineB"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("equal: length measure", constraint.semantics.measure, "length");
    const solved = solveUnderOrSolved(api, doc, "equal");
    const solvedLineB = solved.solved.entities.find((entity) => entity.id === lineB.id);
    const length = Math.hypot(solvedLineB.spec.end.x - solvedLineB.spec.start.x, solvedLineB.spec.end.y - solvedLineB.spec.start.y);
    api.check("equal: lengths match after solve", Math.abs(length - 5) <= 1e-7, String(length));
    return "exact-target";
  },

  "sketch-constraint-fix"(api) {
    const doc = newSketch("constraint-fix");
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(1, 2) });
    if (!pointEntity) return "fail-closed";
    const vertexId = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "fix", "fix", [bindingVertexRef(vertexId, "point")]);
    if (!constraint) return "fail-closed";
    api.equal("fix: anchor semantics", constraint.semantics.anchor, "creation-time");
    const solved = solveUnderOrSolved(api, doc, "fix drag", { drag: { vertexId, position: point(9, 9) } });
    api.deepEqual("fix: target remains anchored", solvedVertexPosition(solved, vertexId), point(1, 2));
    return "exact-target";
  },

  "sketch-constraint-flow"(api) {
    const doc = newSketch("constraint-flow");
    const bezierA = addEntityOk(api, doc, "bezier A", "bezier", {
      controlPoints: [point(0, 1), point(1, 0.5), point(2, 0.2), point(3, 0)],
    });
    const bezierB = addEntityOk(api, doc, "bezier B", "bezier", {
      controlPoints: [point(3, 0), point(4, -0.2), point(5, -0.3), point(6, -0.4)],
    });
    if (!bezierA || !bezierB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "flow", "flow", [
      bindingEntityRef(bezierA.id, "curveEnd", "end"),
      bindingEntityRef(bezierB.id, "curveStart", "start"),
    ], { continuity: "G3" });
    if (!constraint) return "fail-closed";
    api.equal("flow: G3 property", constraint.continuity, "G3");
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.equal("flow: residual evaluable", evaluation.status, "ok");
    api.check("flow: G3 residual within tolerance", evaluation.residual <= SOLVER_TOLERANCES.flow, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "flow", {}, SOLVER_TOLERANCES.flow);
    return "exact-target";
  },

  "sketch-constraint-horizontal"(api) {
    const doc = newSketch("constraint-horizontal");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(3, 2) });
    if (!line) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "horizontal", "horizontal", [bindingEntityRef(line.id, "line")]);
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "horizontal");
    const solvedLine = solved.solved.entities.find((entity) => entity.id === line.id);
    api.check("horizontal: line is horizontal in sketch coordinates", Math.abs(solvedLine.spec.end.y - solvedLine.spec.start.y) <= 1e-7);
    api.equal("horizontal: no backend-specific handle in bindings", Object.keys(constraint.bindings[0].ref).some((key) => /handle|slvs|workplane/i.test(key)), false);
    return "exact-target";
  },

  "sketch-constraint-midpoint"(api) {
    const doc = newSketch("constraint-midpoint");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(4, 2) });
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(1, 1) });
    if (!line || !pointEntity) return "fail-closed";
    const pointVertex = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "midpoint", "midpoint", [
      bindingVertexRef(pointVertex, "point"),
      bindingEntityRef(line.id, "line"),
    ]);
    if (!constraint) return "fail-closed";
    doc.moveVertex(line.vertexSpecs[1].id, point(4, 4));
    const solved = solveUnderOrSolved(api, doc, "midpoint");
    api.deepEqual("midpoint: point follows the moved line through its persisted role", solvedVertexPosition(solved, pointVertex), point(2, 2));
    api.equal("midpoint: roles round-trip", constraint.bindings.map((binding) => binding.role).join(","), "point,line");
    return "exact-target";
  },

  "sketch-constraint-normal"(api) {
    const doc = newSketch("constraint-normal");
    const line = addEntityOk(api, doc, "line", "line", { start: point(2, 0), end: point(0, 0) });
    const bezier = addEntityOk(api, doc, "bezier", "bezier", {
      controlPoints: [point(0, 1), point(0, 0.6), point(0, 0.3), point(0, 0)],
    });
    if (!line || !bezier) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "normal", "normal", [
      bindingEntityRef(line.id, "line"),
      bindingEntityRef(bezier.id, "curveEnd", "end"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("normal: line-curve variant is explicit", constraint.semantics.variant, "lineCurve");
    api.check("normal: distinct from perpendicular catalog row", constraint.semantics.kind === "normal");
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.equal("normal: residual evaluable", evaluation.status, "ok");
    api.check("normal: perpendicularity residual within tolerance", evaluation.residual <= SOLVER_TOLERANCES.angle, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "normal");
    return "exact-target";
  },

  "sketch-constraint-parallel"(api) {
    const doc = newSketch("constraint-parallel");
    const lineA = addEntityOk(api, doc, "line A", "line", { start: point(0, 0), end: point(4, 0) });
    const lineB = addEntityOk(api, doc, "line B", "line", { start: point(0, 2), end: point(2, 4) });
    if (!lineA || !lineB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "parallel", "parallel", [
      bindingEntityRef(lineA.id, "lineA"),
      bindingEntityRef(lineB.id, "lineB"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("parallel: two persistent bindings", constraint.bindings.length, 2);
    const solved = solveUnderOrSolved(api, doc, "parallel");
    const solvedLineA = solved.solved.entities.find((entity) => entity.id === lineA.id);
    const solvedLineB = solved.solved.entities.find((entity) => entity.id === lineB.id);
    const directionA = point(solvedLineA.spec.end.x - solvedLineA.spec.start.x, solvedLineA.spec.end.y - solvedLineA.spec.start.y);
    const directionB = point(solvedLineB.spec.end.x - solvedLineB.spec.start.x, solvedLineB.spec.end.y - solvedLineB.spec.start.y);
    const cross = Math.abs(
      (directionA.x * directionB.y - directionA.y * directionB.x) / (Math.hypot(directionA.x, directionA.y) * Math.hypot(directionB.x, directionB.y)),
    );
    api.check("parallel: normalized cross product collapses", cross <= 1e-9, String(cross));
    return "exact-target";
  },

  "sketch-constraint-perpendicular"(api) {
    const doc = newSketch("constraint-perpendicular");
    const lineA = addEntityOk(api, doc, "line A", "line", { start: point(0, 0), end: point(4, 0) });
    const lineB = addEntityOk(api, doc, "line B", "line", { start: point(0, 2), end: point(2, 4) });
    if (!lineA || !lineB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "perpendicular", "perpendicular", [
      bindingEntityRef(lineA.id, "lineA"),
      bindingEntityRef(lineB.id, "lineB"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("perpendicular: angle semantics", constraint.semantics.kind, "perpendicular");
    const solved = solveUnderOrSolved(api, doc, "perpendicular");
    const solvedLineA = solved.solved.entities.find((entity) => entity.id === lineA.id);
    const solvedLineB = solved.solved.entities.find((entity) => entity.id === lineB.id);
    const directionA = point(solvedLineA.spec.end.x - solvedLineA.spec.start.x, solvedLineA.spec.end.y - solvedLineA.spec.start.y);
    const directionB = point(solvedLineB.spec.end.x - solvedLineB.spec.start.x, solvedLineB.spec.end.y - solvedLineB.spec.start.y);
    const dot =
      (directionA.x * directionB.x + directionA.y * directionB.y) /
      (Math.hypot(directionA.x, directionA.y) * Math.hypot(directionB.x, directionB.y));
    api.check("perpendicular: normalized dot product collapses", Math.abs(dot) <= 1e-9, String(dot));
    return "exact-target";
  },

  "sketch-constraint-pierce"(api) {
    const doc = newSketch("constraint-pierce");
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(0, 0) });
    if (!pointEntity) return "fail-closed";
    doc.addExternalRef({
      key: externalRecordKey("curve", "ext-curve-1", "r7"),
      kind: "curve",
      id: "ext-curve-1",
      revision: "r7",
      resolutionState: "resolved",
      externalRefId: "ext-ref-pierce",
      geometry: { piercePoint: point(2, 3) },
    });
    const vertexId = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "pierce", "pierce", [
      bindingVertexRef(vertexId, "point"),
      bindingExternalRef("curve", "ext-curve-1", "r7", "externalCurve"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("pierce: external provenance revision", constraint.semantics.externalRef.revision, "r7");
    const solved = solveUnderOrSolved(api, doc, "pierce");
    api.deepEqual("pierce: point at the pinned external intersection", solvedVertexPosition(solved, vertexId), point(2, 3));
    return "exact-target";
  },

  "sketch-constraint-symmetric"(api) {
    const doc = newSketch("constraint-symmetric");
    const pointA = addEntityOk(api, doc, "point A", "point", { position: point(-2, 3) });
    const pointB = addEntityOk(api, doc, "point B", "point", { position: point(2, 3) });
    const axis = addEntityOk(api, doc, "construction axis", "line", {
      start: point(0, -5),
      end: point(0, 5),
      construction: true,
    });
    if (!pointA || !pointB || !axis) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "symmetric", "symmetric", [
      bindingEntityRef(pointA.id, "entityA"),
      bindingEntityRef(pointB.id, "entityB"),
      bindingEntityRef(axis.id, "axis"),
    ]);
    if (!constraint) return "fail-closed";
    api.equal("symmetric: same entity kind preserved", constraint.semantics.entityKind, "point");
    api.equal("symmetric: axis kind preserved", constraint.semantics.axisKind, "line");
    api.equal("symmetric: persisted symmetry-reference role", constraint.bindings[2].role, "axis");
    api.equal("symmetric: bound entity kinds are identical", bindingTuple(constraint)[0].ref.kind, bindingTuple(constraint)[1].ref.kind);
    const solved = solveUnderOrSolved(api, doc, "symmetric");
    api.equal("symmetric: construction axis excluded from profiles", axis.profileEligible, false);
    const positions = solved.solved.vertexPositions;
    const a = positions[pointA.vertexSpecs[0].id];
    const b = positions[pointB.vertexSpecs[0].id];
    api.check("symmetric: mirrored points remain symmetric", Math.abs(a.x + b.x) <= 1e-9 && Math.abs(a.y - b.y) <= 1e-9, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
    return "exact-target";
  },

  "sketch-constraint-tangent"(api) {
    const doc = newSketch("constraint-tangent");
    const line = addEntityOk(api, doc, "line", "line", { start: point(2, 5), end: point(0, 5) });
    const arc = addEntityOk(api, doc, "arc", "arc", { center: point(0, 0), radius: 5, startAngle: 0, endAngle: Math.PI / 2 });
    if (!line || !arc) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "tangent", "tangent", [
      bindingEntityRef(line.id, "lineEnd", "end"),
      bindingEntityRef(arc.id, "arcEnd", "end"),
    ], { continuity: "G1" });
    if (!constraint) return "fail-closed";
    api.equal("tangent: G1 property", constraint.continuity, "G1");
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.equal("tangent: residual evaluable", evaluation.status, "ok");
    api.check("tangent: residual within tolerance", evaluation.residual <= SOLVER_TOLERANCES.angle, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "tangent");
    return "exact-target";
  },

  "sketch-constraint-vertical"(api) {
    const doc = newSketch("constraint-vertical");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(2, 3) });
    if (!line) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "vertical", "vertical", [bindingEntityRef(line.id, "line")]);
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "vertical");
    const solvedLine = solved.solved.entities.find((entity) => entity.id === line.id);
    api.check("vertical: line is vertical in sketch coordinates", Math.abs(solvedLine.spec.end.x - solvedLine.spec.start.x) <= 1e-7);
    api.equal("vertical: binding round-trips", constraint.bindings[0].ref.id, line.id);
    return "exact-target";
  },

  "sketch-constraint-dimension"(api) {
    const doc = newSketch("constraint-dimension");
    const circle = addEntityOk(api, doc, "circle", "circle", { center: point(0, 0), radius: 3 });
    if (!circle) return "fail-closed";
    const modelingTolerance = { value: 0.01, unit: "mm" };
    const constraint = addConstraintOk(api, doc, "dimension", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: { expression: "5 mm" }, driving: true, tolerance: modelingTolerance },
    });
    if (!constraint) return "fail-closed";
    api.equal("dimension: ExprWithUnits round-trips", constraint.dimension.expr.expression, "5 mm");
    api.equal("dimension: nominal evaluated dimension", constraint.dimension.evaluated.dimension, "length");
    api.equal("dimension: nominal evaluated value", constraint.dimension.evaluated.value, 5);
    api.deepEqual("dimension: modeling Tolerance remains separate metadata", constraint.dimension.tolerance, modelingTolerance);
    const solved = solveUnderOrSolved(api, doc, "dimension");
    api.equal("dimension: nominal quantity drives geometry", solved.solved.entities[0].spec.radius, 5);
    const ir = buildSolverIr(doc);
    const irDimension = ir.constraints[0].dimension;
    api.equal("dimension: solver IR carries nominal value", irDimension.value, 5);
    api.equal("dimension: solver IR carries driving state", irDimension.driving, true);
    api.check("dimension: modeling Tolerance does not enter the solver IR", irDimension.tolerance === undefined && !Object.keys(irDimension).includes("tolerance"));
    return "exact-target";
  },

  "sketch-constraint-manual-negative"(api) {
    const doc = newSketch("constraint-manual-negative");
    const line = addEntityOk(api, doc, "line", "line", { start: point(0, 0), end: point(1, 0) });
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(0, 0) });
    if (!line || !pointEntity) return "fail-closed";
    addConstraintFail(api, doc, "unknown kind", "coincidentX", [bindingVertexRef(pointEntity.vertexSpecs[0].id, "point")], {}, ["unknownConstraintKind"]);
    addConstraintFail(api, doc, "missing role binding", "horizontal", [{ ref: { kind: "entity", id: line.id } }], {}, ["missingRoleBinding"]);
    addConstraintFail(
      api,
      doc,
      "backend-specific handle",
      "horizontal",
      [{ ref: { kind: "entity", id: line.id, slvsHandle: 42 }, role: "line" }],
      {},
      ["backendSpecificHandle"],
    );
    addConstraintFail(
      api,
      doc,
      "non-persistent numeric id",
      "horizontal",
      [{ ref: { kind: "entity", id: 7 }, role: "line" }],
      {},
      ["nonPersistentBindingId"],
    );
    api.equal("manual negative: no constraints silently mapped", doc.constraints().length, 0);
    return "fail-closed";
  },

  /* ----------------------------- dimension subfamilies ------------------- */

  "sketch-dimension-horizontal"(api) {
    const doc = newSketch("dimension-horizontal");
    const pointA = addEntityOk(api, doc, "point A", "point", { position: point(0, 0) });
    const pointB = addEntityOk(api, doc, "point B", "point", { position: point(3, 1) });
    if (!pointA || !pointB) return "fail-closed";
    const vertexA = pointA.vertexSpecs[0].id;
    const vertexB = pointB.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "horizontal distance", "dimension", [
      bindingVertexRef(vertexA, "pointA"),
      bindingVertexRef(vertexB, "pointB"),
    ], { dimension: { subfamily: "horizontal", expr: quantity(5, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "horizontal dimension");
    const solvedB = solvedVertexPosition(solved, vertexB);
    api.check("horizontal dimension: horizontal distance driven", Math.abs(Math.abs(solvedB.x) - 5) <= 1e-7, JSON.stringify(solvedB));
    api.check("horizontal dimension: vertical separation remains unconstrained", Math.abs(solvedB.y - 1) <= 1e-7, JSON.stringify(solvedB));
    return "exact-target";
  },

  "sketch-dimension-vertical"(api) {
    const doc = newSketch("dimension-vertical");
    const pointA = addEntityOk(api, doc, "point A", "point", { position: point(0, 0) });
    const pointB = addEntityOk(api, doc, "point B", "point", { position: point(1, 3) });
    if (!pointA || !pointB) return "fail-closed";
    const vertexA = pointA.vertexSpecs[0].id;
    const vertexB = pointB.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "vertical distance", "dimension", [
      bindingVertexRef(vertexA, "pointA"),
      bindingVertexRef(vertexB, "pointB"),
    ], { dimension: { subfamily: "vertical", expr: quantity(5, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "vertical dimension");
    const solvedB = solvedVertexPosition(solved, vertexB);
    api.check("vertical dimension: vertical distance driven", Math.abs(Math.abs(solvedB.y) - 5) <= 1e-7, JSON.stringify(solvedB));
    api.check("vertical dimension: horizontal separation remains unconstrained", Math.abs(solvedB.x - 1) <= 1e-7, JSON.stringify(solvedB));
    return "exact-target";
  },

  "sketch-dimension-minimum-distance"(api) {
    const doc = newSketch("dimension-minimum-distance");
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(0, 0) });
    const line = addEntityOk(api, doc, "line", "line", { start: point(-5, 3), end: point(5, 3) });
    if (!pointEntity || !line) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "minimum distance", "dimension", [
      bindingEntityRef(pointEntity.id, "point"),
      bindingEntityRef(line.id, "line"),
    ], { dimension: { subfamily: "minimumDistance", expr: quantity(5, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    api.check(
      "minimum distance: no incidental closest-point pair frozen",
      constraint.bindings.every((binding) => binding.ref.kind !== "vertex"),
      JSON.stringify(constraint.bindings),
    );
    const solved = solveUnderOrSolved(api, doc, "minimum distance");
    const solvedPoint = solved.solved.entities.find((entity) => entity.id === pointEntity.id)?.spec.position;
    api.check("minimum distance: driven distance is five", Math.abs(Math.abs(solvedPoint.y - 3) - 5) <= 1e-7, JSON.stringify(solvedPoint));
    return "exact-target";
  },

  "sketch-dimension-angle"(api) {
    const doc = newSketch("dimension-angle");
    const lineA = addEntityOk(api, doc, "line A", "line", { start: point(0, 0), end: point(5, 0) });
    const lineB = addEntityOk(api, doc, "line B", "line", { start: point(0, 0), end: point(2, 3) });
    if (!lineA || !lineB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "angle", "dimension", [
      bindingEntityRef(lineA.id, "lineA"),
      bindingEntityRef(lineB.id, "lineB"),
    ], { dimension: { subfamily: "angle", expr: quantity(90, "deg"), driving: true, branch: "acute" } });
    if (!constraint) return "fail-closed";
    api.equal("angle dimension: branch preserved", constraint.dimension.branch, "acute");
    api.equal("angle dimension: angle Quantity dimension", constraint.dimension.evaluated.dimension, "angle");
    api.check("angle dimension: degree/radian semantics", Math.abs(constraint.dimension.evaluated.value - Math.PI / 2) <= 1e-12, String(constraint.dimension.evaluated.value));
    api.equal("angle dimension: display unit preserved", constraint.dimension.evaluated.displayUnit, "deg");
    api.equal("angle dimension: display value preserved", constraint.dimension.evaluated.displayValue, 90);
    solveUnderOrSolved(api, doc, "angle dimension");
    return "exact-target";
  },

  "sketch-dimension-diameter"(api) {
    const doc = newSketch("dimension-diameter");
    const circle = addEntityOk(api, doc, "circle", "circle", { center: point(0, 0), radius: 2 });
    if (!circle) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "diameter", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "diameter", expr: quantity(10, "mm"), driving: true },
    });
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "diameter dimension");
    api.equal("diameter: driven diameter rather than radius", solved.solved.entities[0].spec.radius, 5);
    api.equal("diameter: length Quantity", constraint.dimension.evaluated.dimension, "length");
    return "exact-target";
  },

  "sketch-dimension-radius"(api) {
    const doc = newSketch("dimension-radius");
    const circle = addEntityOk(api, doc, "circle", "circle", { center: point(0, 0), radius: 2 });
    if (!circle) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "radius", "dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(4, "mm"), driving: true },
    });
    if (!constraint) return "fail-closed";
    const solved = solveUnderOrSolved(api, doc, "radius dimension");
    api.equal("radius: driven radius", solved.solved.entities[0].spec.radius, 4);
    api.equal("radius: center/curve binding role", constraint.bindings[0].role, "entity");
    return "exact-target";
  },

  "sketch-dimension-arc-length"(api) {
    const doc = newSketch("dimension-arc-length");
    const arc = addEntityOk(api, doc, "arc", "arc", { center: point(0, 0), radius: 2, startAngle: 0, endAngle: Math.PI / 2 });
    if (!arc) return "fail-closed";
    const add = doc.addConstraint("dimension", [bindingEntityRef(arc.id, "entity")], {
      dimension: { subfamily: "arcLength", expr: quantity(5, "mm"), driving: true, tolerance: { value: 0.1, unit: "mm" } },
    });
    api.equal("arc length: constraint accepted", add.status, "ok");
    api.check(
      "arc length: inapplicable modeling Tolerance rejected with a warning",
      add.diagnostics.some((entry) => entry.code === "toleranceNotApplicable"),
      (add.diagnostics ?? []).map((entry) => entry.code).join(","),
    );
    api.equal("arc length: Tolerance is not attached", add.constraint?.dimension?.tolerance, undefined);
    const solved = solveUnderOrSolved(api, doc, "arc length");
    const solvedArc = solved.solved.entities[0].spec;
    const measured = solvedArc.radius * Math.abs(solvedArc.sweep);
    api.check("arc length: length measure driven", Math.abs(measured - 5) <= 1e-7, String(measured));
    api.equal("arc length: quantity dimension length", add.constraint.dimension.evaluated.dimension, "length");
    return "exact-target";
  },

  "sketch-dimension-spline-point"(api) {
    const doc = newSketch("dimension-spline-point");
    const bezier = addEntityOk(api, doc, "bezier", "bezier", {
      controlPoints: [point(0, 0), point(1, 1), point(2, 1), point(5, 0)],
    });
    if (!bezier) return "fail-closed";
    const v0 = vertexIdOf(bezier, "controlPoint[0]");
    const v3 = vertexIdOf(bezier, "controlPoint[3]");
    const constraint = addConstraintOk(api, doc, "spline point distance", "dimension", [
      bindingVertexRef(v0, "controlPoint[0]"),
      bindingVertexRef(v3, "controlPoint[3]"),
    ], { dimension: { subfamily: "splinePoint", expr: quantity(5, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    api.check(
      "spline point: binds persistent control-point ids",
      constraint.bindings.every((binding) => binding.ref.kind === "vertex" && [v0, v3].includes(binding.ref.id)),
    );
    const solved1 = solveUnderOrSolved(api, doc, "spline point initial");
    const firstDistance = Math.hypot(
      solvedVertexPosition(solved1, v3).x - solvedVertexPosition(solved1, v0).x,
      solvedVertexPosition(solved1, v3).y - solvedVertexPosition(solved1, v0).y,
    );
    api.check("spline point: initial distance five", Math.abs(firstDistance - 5) <= 1e-7, String(firstDistance));
    doc.moveVertex(v3, point(10, 0));
    const solved2 = solveUnderOrSolved(api, doc, "spline point after edit");
    const solvedBezier = solved2.solved.entities.find((entity) => entity.id === bezier.id);
    api.deepEqual("spline point: dimension follows the named points after edit", solvedBezier.spec.controlPoints[3], point(5, 0));
    api.equal("spline point: binding ids unchanged", JSON.stringify(bindingTuple(constraint)), JSON.stringify([
      { ref: { kind: "vertex", id: v0 }, role: "controlPoint[0]" },
      { ref: { kind: "vertex", id: v3 }, role: "controlPoint[3]" },
    ]));
    return "exact-target";
  },

  "sketch-dimension-sketch-to-plane"(api) {
    const doc = newSketch("dimension-sketch-to-plane");
    const pointEntity = addEntityOk(api, doc, "point", "point", { position: point(0, 0) });
    if (!pointEntity) return "fail-closed";
    doc.addExternalRef({
      key: externalRecordKey("plane", "plane-x-2", "r3"),
      kind: "plane",
      id: "plane-x-2",
      revision: "r3",
      resolutionState: "resolved",
      externalRefId: "ext-ref-plane",
      geometry: { point: point(2, 0), normal: point(1, 0) },
    });
    const vertexId = pointEntity.vertexSpecs[0].id;
    const constraint = addConstraintOk(api, doc, "sketch to plane", "dimension", [
      bindingVertexRef(vertexId, "point"),
      bindingExternalRef("plane", "plane-x-2", "r3", "plane"),
    ], { dimension: { subfamily: "sketchToPlane", expr: quantity(5, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    api.equal("sketch-to-plane: external provenance revision", constraint.bindings[1].ref.ref.revision, "r3");
    const solved = solveUnderOrSolved(api, doc, "sketch to plane");
    api.deepEqual("sketch-to-plane: signed distance uses the pinned plane", solvedVertexPosition(solved, vertexId), point(7, 0));
    return "exact-target";
  },

  "sketch-dimension-centerline"(api) {
    const doc = newSketch("dimension-centerline");
    const circleA = addEntityOk(api, doc, "circle A", "circle", { center: point(-2, 0), radius: 1 });
    const circleB = addEntityOk(api, doc, "circle B", "circle", { center: point(2, 0), radius: 1 });
    const centerline = addEntityOk(api, doc, "centerline", "line", {
      start: point(0, -10),
      end: point(0, 10),
      construction: true,
    });
    if (!circleA || !circleB || !centerline) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "centerline dimension", "dimension", [
      bindingEntityRef(circleA.id, "entityA"),
      bindingEntityRef(circleB.id, "entityB"),
      bindingEntityRef(centerline.id, "centerline"),
    ], { dimension: { subfamily: "centerline", expr: quantity(3, "mm"), driving: true } });
    if (!constraint) return "fail-closed";
    api.equal("centerline: construction axis not profile geometry", centerline.profileEligible, false);
    const solved = solveUnderOrSolved(api, doc, "centerline dimension");
    const solvedA = solved.solved.entities.find((entity) => entity.id === circleA.id)?.spec.center;
    const solvedB = solved.solved.entities.find((entity) => entity.id === circleB.id)?.spec.center;
    api.check(
      "centerline: symmetric roles and half-distance semantics",
      Math.abs(solvedA.x + solvedB.x) <= 1e-7 && Math.abs(Math.abs(solvedA.x) - 3) <= 1e-7,
      `${JSON.stringify(solvedA)} ${JSON.stringify(solvedB)}`,
    );
    const extraction = extractProfiles(doc);
    api.check(
      "centerline: construction centerline excluded from profile edges",
      extraction.edges.every((edge) => edge.entityId !== centerline.id),
    );
    return "exact-target";
  },

  "sketch-dimension-negative"(api) {
    const doc = newSketch("dimension-negative");
    const lineA = addEntityOk(api, doc, "line A", "line", { start: point(0, 0), end: point(2, 0) });
    const lineB = addEntityOk(api, doc, "line B", "line", { start: point(0, 0), end: point(0, 2) });
    const circle = addEntityOk(api, doc, "circle", "circle", { center: point(0, 0), radius: 1 });
    const pointA = addEntityOk(api, doc, "point A", "point", { position: point(0, 0) });
    const pointB = addEntityOk(api, doc, "point B", "point", { position: point(1, 1) });
    if (!lineA || !lineB || !circle || !pointA || !pointB) return "fail-closed";
    addConstraintFail(
      api,
      doc,
      "angle incompatible entity kinds",
      "dimension",
      [bindingEntityRef(circle.id, "entityA"), bindingEntityRef(circle.id, "entityB")],
      { dimension: { subfamily: "angle", expr: quantity(90, "deg"), driving: true, branch: "acute" } },
      ["dimensionEntityKindMismatch"],
    );
    addConstraintFail(
      api,
      doc,
      "angle wrong quantity dimension",
      "dimension",
      [bindingEntityRef(lineA.id, "lineA"), bindingEntityRef(lineB.id, "lineB")],
      { dimension: { subfamily: "angle", expr: quantity(5, "mm"), driving: true, branch: "acute" } },
      ["dimensionQuantityDimensionMismatch"],
    );
    addConstraintFail(
      api,
      doc,
      "missing driving state",
      "dimension",
      [bindingVertexRef(pointA.vertexSpecs[0].id, "pointA"), bindingVertexRef(pointB.vertexSpecs[0].id, "pointB")],
      { dimension: { subfamily: "horizontal", expr: quantity(5, "mm") } },
      ["missingDrivingState"],
    );
    addConstraintFail(
      api,
      doc,
      "ambiguous angle branch",
      "dimension",
      [bindingEntityRef(lineA.id, "lineA"), bindingEntityRef(lineB.id, "lineB")],
      { dimension: { subfamily: "angle", expr: quantity(90, "deg"), driving: true } },
      ["ambiguousAngleBranch"],
    );
    api.equal("dimension negative: no nominal zero/default constraint invented", doc.constraints().length, 0);
    return "fail-closed";
  },

  /* ----------------------------- continuity ---------------------------- */

  "sketch-continuity-g1"(api) {
    const doc = newSketch("continuity-g1");
    const line = addEntityOk(api, doc, "line", "line", { start: point(2, 5), end: point(0, 5) });
    const arc = addEntityOk(api, doc, "arc", "arc", { center: point(0, 0), radius: 5, startAngle: 0, endAngle: Math.PI / 2 });
    if (!line || !arc) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "G1 continuity", "tangent", [
      bindingEntityRef(line.id, "lineEnd", "end"),
      bindingEntityRef(arc.id, "arcEnd", "end"),
    ], { continuity: "G1" });
    if (!constraint) return "fail-closed";
    api.equal("G1: recorded as tangent constraint property", constraint.kind, "tangent");
    api.equal("G1: continuity property", constraint.continuity, "G1");
    api.check("G1: no G1 constraint kind exists in the catalog", !MANUAL_CONSTRAINT_KINDS.includes("G1"));
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.check("G1: tangent continuity residual", evaluation.residual <= SOLVER_TOLERANCES.angle, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "G1 continuity");
    return "exact-target";
  },

  "sketch-continuity-g2"(api) {
    const doc = newSketch("continuity-g2");
    const arc1 = addEntityOk(api, doc, "arc 1", "arc", { center: point(0, 0), radius: 5, startAngle: 0, endAngle: Math.PI / 2 });
    const arc2 = addEntityOk(api, doc, "arc 2", "arc", { center: point(0, 0), radius: 5, startAngle: Math.PI / 2, endAngle: Math.PI });
    if (!arc1 || !arc2) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "G2 continuity", "curvature", [
      bindingEntityRef(arc1.id, "arcEnd", "end"),
      bindingEntityRef(arc2.id, "arcStart", "start"),
    ], { continuity: "G2" });
    if (!constraint) return "fail-closed";
    api.equal("G2: recorded as curvature constraint property", constraint.kind, "curvature");
    api.equal("G2: continuity metadata", constraint.continuity, "G2");
    api.check("G2: no G2 constraint kind exists in the catalog", !MANUAL_CONSTRAINT_KINDS.includes("G2"));
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.check("G2: curvature continuity residual", evaluation.residual <= SOLVER_TOLERANCES.curvature, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "G2 continuity", {}, SOLVER_TOLERANCES.curvature);
    return "exact-target";
  },

  "sketch-continuity-g3"(api) {
    const doc = newSketch("continuity-g3");
    const bezierA = addEntityOk(api, doc, "bezier A", "bezier", {
      controlPoints: [point(0, 1), point(1, 0.5), point(2, 0.2), point(3, 0)],
    });
    const bezierB = addEntityOk(api, doc, "bezier B", "bezier", {
      controlPoints: [point(3, 0), point(4, -0.2), point(5, -0.3), point(6, -0.4)],
    });
    if (!bezierA || !bezierB) return "fail-closed";
    const constraint = addConstraintOk(api, doc, "G3 continuity", "flow", [
      bindingEntityRef(bezierA.id, "curveEnd", "end"),
      bindingEntityRef(bezierB.id, "curveStart", "start"),
    ], { continuity: "G3" });
    if (!constraint) return "fail-closed";
    api.equal("G3: recorded as flow constraint property", constraint.kind, "flow");
    api.equal("G3: continuity metadata", constraint.continuity, "G3");
    api.check("G3: no G3 constraint kind exists in the catalog", !MANUAL_CONSTRAINT_KINDS.includes("G3"));
    const evaluation = evaluateConstraintResidual(doc.world(), constraint);
    api.check("G3: flow continuity residual", evaluation.residual <= SOLVER_TOLERANCES.flow, String(evaluation.residual));
    solveUnderOrSolved(api, doc, "G3 continuity", {}, SOLVER_TOLERANCES.flow);
    return "exact-target";
  },

  "sketch-continuity-g3-insufficient"(api) {
    const doc = newSketch("continuity-g3-insufficient");
    const quadratic = addEntityOk(api, doc, "quadratic bezier", "bezier", {
      controlPoints: [point(0, 0), point(1, 1), point(2, 0)],
    });
    const line = addEntityOk(api, doc, "line", "line", { start: point(2, 0), end: point(4, 0) });
    if (!quadratic || !line) return "fail-closed";
    addConstraintFail(
      api,
      doc,
      "G3 insufficient control points",
      "flow",
      [bindingEntityRef(quadratic.id, "curveEnd", "end"), bindingEntityRef(line.id, "lineStart", "start")],
      { continuity: "G3" },
      ["insufficientFlowControlPoints"],
    );
    api.equal("G3 insufficient: no silent downgrade constraint", doc.constraints().length, 0);
    return "fail-closed";
  },
};

/* ------------------------------------------------------------------------- */
/* Explicit invariant assertions                                             */
/* ------------------------------------------------------------------------- */

function makeInvariantRecord(id) {
  return { id, statement: "", checks: [], ok: false };
}

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
  return entry.ok;
}

function finishInvariant(id, statement, rec) {
  return {
    id,
    statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariant13KindCoverage(fixture) {
  const rec = makeInvariantRecord("INV-1");
  const expectedKinds = [
    "point",
    "line",
    "circle",
    "arc",
    "ellipse",
    "ellipticalArc",
    "bezier",
    "fitSpline",
    "regularPolygon",
    "rectangle",
    "text",
    "image",
    "polyline",
  ];
  invariantCheck(rec, "exactly 13 entity kinds are enumerated", SKETCH_ENTITY_KINDS.length === 13, String(SKETCH_ENTITY_KINDS.length));
  invariantCheck(rec, "entity kinds match ADR-MAP-05 §2.1", JSON.stringify(SKETCH_ENTITY_KINDS) === JSON.stringify(expectedKinds));
  const entityCases = fixture.cases.filter((entry) => entry.kind.startsWith("entity-"));
  invariantCheck(rec, "26 entity fixture cases (13 positive + 13 negative)", entityCases.length === 26, String(entityCases.length));
  for (const kind of expectedKinds) {
    const cases = entityCases.filter((entry) => entry.kind === `entity-${kind}`);
    invariantCheck(
      rec,
      `${kind}: positive+negative fixture coverage`,
      cases.some((entry) => entry.negative === false) && cases.some((entry) => entry.negative === true),
      String(cases.length),
    );
  }

  const specs = {
    point: { position: point(1, 1) },
    line: { start: point(0, 0), end: point(2, 2) },
    circle: { center: point(5, 0), radius: 1 },
    arc: { center: point(8, 0), radius: 1, startAngle: 0, endAngle: 1 },
    ellipse: { center: point(11, 0), majorRadius: 2, minorRadius: 1, rotation: 0.2 },
    ellipticalArc: { center: point(14, 0), majorRadius: 2, minorRadius: 1, rotation: 0, startParameter: 0, endParameter: 0.3 },
    bezier: { controlPoints: [point(17, 0), point(18, 1), point(19, 1), point(20, 0)] },
    fitSpline: { points: [point(23, 0), point(24, 1), point(25, 0)], closed: false },
    regularPolygon: { center: point(28, 0), firstVertex: point(29, 0), sides: 5 },
    rectangle: { firstCorner: point(31, 0), secondCorner: point(33, 2) },
    text: {
      text: "K",
      fontName: "OpenSans-Regular.ttf",
      fontSize: 10,
      placement: { origin: point(36, 0), width: 2, height: 2, rotation: 0 },
      glyphContours: [validGlyphBox(0)],
    },
    image: { imageRef: { id: "img-inv-1", status: "resolved" }, placement: { firstCorner: point(40, 0), secondCorner: point(42, 2) } },
    polyline: { points: [point(45, 0), point(46, 1), point(47, 0)], closed: false },
  };
  const perturbGeometry = (value) => {
    if (Array.isArray(value)) return value.map(perturbGeometry);
    if (value && typeof value === "object") {
      const entries = Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, perturbGeometry(nested)]));
      if (typeof value.x === "number" && typeof value.y === "number") {
        return { ...entries, x: value.x + 7, y: value.y + 7 };
      }
      return entries;
    }
    return value;
  };
  const buildGallery = (perturb = false) => {
    const doc = new SketchDocument({
      identity: new SketchIdentityService({ documentId: "inventory-thirteen-kinds" }),
      sketchId: "sketch-inv",
      revision: "r1",
    });
    const entities = [];
    for (const kind of expectedKinds) {
      const result = doc.addEntity(kind, perturb ? perturbGeometry(specs[kind]) : specs[kind]);
      entities.push(result);
    }
    return { doc, entities };
  };
  const gallery = buildGallery();
  invariantCheck(
    rec,
    "all 13 kinds construct successfully",
    gallery.entities.every((entry) => entry.status === "ok"),
    gallery.entities.map((entry) => entry.status).join(","),
  );
  const allVertexIds = gallery.doc.vertices().map((vertex) => vertex.id);
  invariantCheck(rec, "every kind publishes persistent SketchVertexIds", allVertexIds.length > 0 && allVertexIds.every((id) => typeof id === "string"));
  invariantCheck(rec, "SketchVertexIds are unique across kinds", new Set(allVertexIds).size === allVertexIds.length, `${new Set(allVertexIds).size}/${allVertexIds.length}`);
  const expectedEligibility = { point: false, image: false, text: true };
  invariantCheck(
    rec,
    "profileEligible is kind-dependent",
    gallery.doc.entities().every((entity) => entity.profileEligible === (expectedEligibility[entity.kind] ?? true)),
  );
  const state = gallery.doc.serialize();
  const cold = SketchDocument.deserialize(state);
  invariantCheck(
    rec,
    "13-kind gallery round-trips through cold-open without ID changes",
    JSON.stringify(cold.entities().map((entity) => [entity.id, entity.kind])) ===
      JSON.stringify(gallery.doc.entities().map((entity) => [entity.id, entity.kind])),
  );
  const solvedA = solveSketch(gallery.doc);
  const solvedB = solveSketch(cold);
  invariantCheck(rec, "13-kind gallery solves without failure", solvedA.status === "underConstrained" || solvedA.status === "solved", solvedA.status);
  invariantCheck(rec, "13-kind gallery solve is deterministic across cold-open", solvedA.solvedHash === solvedB.solvedHash, solvedA.solvedHash);

  const gallery2 = buildGallery(true);
  const idPairs = (doc) => doc.entities().flatMap((entity) => [[entity.id, entity.kind], ...entity.vertexSpecs.map((vertex) => [vertex.id, vertex.role])]);
  invariantCheck(
    rec,
    "identities are not derived from coordinates (perturbed geometry => same ids)",
    JSON.stringify(idPairs(gallery.doc)) === JSON.stringify(idPairs(gallery2.doc)),
  );
  invariantCheck(
    rec,
    "geometry perturbation changes design content but not type-level identity",
    gallery.doc.designHash() !== gallery2.doc.designHash() &&
      gallery.doc.entities().every((entity, index) => entity.id === gallery2.doc.entities()[index].id),
  );
  return finishInvariant(
    "INV-1",
    "13 entity kinds are constructible with persistent SketchEntityId/SketchVertexId and deterministic cold-open.",
    rec,
  );
}

function invariantConstructionExclusion() {
  const rec = makeInvariantRecord("INV-2");
  const doc = newSketch("invariant-construction");
  const rectangle = doc.addEntity("rectangle", { firstCorner: point(0, 0), secondCorner: point(10, 10) }).entity;
  const constructionLine = doc.addEntity("line", { start: point(-5, -5), end: point(-5, 15), construction: true }).entity;
  const constructionLine2 = doc.addEntity("line", { start: point(-8, 0), end: point(-8, 6), construction: true }).entity;
  const constructionCircle = doc.addEntity("circle", { center: point(0, 0), radius: 3, construction: true }).entity;
  doc.addConstraint("horizontal", [bindingEntityRef(constructionLine.id, "line")]);
  doc.addConstraint("equal", [bindingEntityRef(constructionLine.id, "lineA"), bindingEntityRef(constructionLine2.id, "lineB")]);
  const solved = solveSketch(doc);
  const extraction = extractProfiles(doc);
  invariantCheck(rec, "construction entities solve with the sketch", solved.validity.valid === true, JSON.stringify(solved.validity));
  invariantCheck(rec, "only the normal closed loop becomes a region", extraction.regions.length === 1, String(extraction.regions.length));
  invariantCheck(
    rec,
    "construction geometry never enters profile edges",
    extraction.edges.every((edge) => edge.entityId === rectangle.id),
    JSON.stringify(extraction.edges.map((edge) => edge.entityId)),
  );
  invariantCheck(
    rec,
    "construction entities are not profile eligible",
    [constructionLine, constructionLine2, constructionCircle].every((entity) => entity.profileEligible === false),
  );
  invariantCheck(
    rec,
    "construction geometry still participates in constraints",
    buildSolverIr(doc).entities.filter((entity) => entity.construction).length === 3,
  );
  const constructionOnly = requestSolidProfile(doc, { entityIds: [constructionLine.id, constructionLine2.id, constructionCircle.id] });
  invariantCheck(
    rec,
    "construction-only selection fails closed",
    constructionOnly.status === "fail-closed" && constructionOnly.diagnostics.some((entry) => entry.code === "constructionExcluded"),
  );
  return finishInvariant(
    "INV-2",
    "Construction geometry participates in solve but is excluded from profiles and never yields an extrudable region.",
    rec,
  );
}

function invariantProfileEligibility() {
  const rec = makeInvariantRecord("INV-3");
  const doc = newSketch("invariant-eligibility");
  const validText = doc.addEntity("text", {
    text: "A",
    fontName: "OpenSans-Regular.ttf",
    fontSize: 10,
    placement: { origin: point(0, 0), width: 2, height: 2, rotation: 0 },
    glyphContours: [validGlyphBox()],
  }).entity;
  const invalidText = doc.addEntity("text", {
    text: "B",
    fontName: "OpenSans-Regular.ttf",
    fontSize: 10,
    placement: { origin: point(5, 0), width: 2, height: 2, rotation: 0 },
    glyphContours: [{ closed: true, points: [point(0, 0), point(2, 2), point(0, 2), point(2, 0)] }],
  }).entity;
  const image = doc.addEntity("image", {
    imageRef: { id: "img-inv-2", status: "resolved" },
    placement: { firstCorner: point(10, 0), secondCorner: point(14, 2) },
  }).entity;
  const construction = doc.addEntity("line", { start: point(0, -5), end: point(0, 5), construction: true }).entity;
  doc.addEntity("line", {
    start: point(20, 0),
    end: point(24, 0),
    reference: { derivation: "project", sourceRevision: "r2", resolutionState: "resolved", sourceRefId: "edge-1" },
  });
  doc.addEntity("line", {
    start: point(30, 0),
    end: point(34, 0),
    reference: { derivation: "project", sourceRevision: "r2", resolutionState: "stale", sourceRefId: "edge-2" },
  });

  invariantCheck(rec, "text is kind-eligible even as an annotation", validText.profileEligible === true && validText.class === "annotation");
  invariantCheck(rec, "invalid text glyphs do not blanket-exclude the kind", invalidText.profileEligible === true);
  invariantCheck(rec, "image is not profile eligible without an explicit spec grant", image.profileEligible === false);
  invariantCheck(rec, "construction is never profile eligible", construction.profileEligible === false);
  const extraction = extractProfiles(doc);
  const eligibilityById = new Map(extraction.profileEligibility.map((entry) => [entry.entityId, entry]));
  invariantCheck(rec, "invalid text glyph fails extraction but eligibility stays kind-based", eligibilityById.get(invalidText.id)?.eligible === true && extraction.rejected.some((entry) => entry.entityId === invalidText.id));
  invariantCheck(rec, "image profile request fails closed", requestSolidProfile(doc, { entityIds: [image.id] }).status === "fail-closed");
  invariantCheck(
    rec,
    "resolved projected ordinary geometry is individually eligible",
    eligibilityById.get(doc.entities().find((entity) => entity.reference?.resolutionState === "resolved").id)?.eligible === true,
  );
  invariantCheck(
    rec,
    "stale projected geometry is individually excluded",
    eligibilityById.get(doc.entities().find((entity) => entity.reference?.resolutionState === "stale").id)?.eligible === false,
  );
  invariantCheck(
    rec,
    "reference classification is separate from class",
    doc.entities().every((entity) => entity.class !== "reference" && ["normal", "construction", "annotation"].includes(entity.class)),
  );
  invariantCheck(
    rec,
    "classification exposes reference without overloading class",
    doc.entities().filter((entity) => entity.reference).every((entity) => entity.classification === "reference"),
  );
  return finishInvariant(
    "INV-3",
    "Profile eligibility is per-kind and per-external-ref: construction excluded, text kind-eligible, image denied without an explicit spec, reference state explicit.",
    rec,
  );
}

function invariantDofUnderOver() {
  const rec = makeInvariantRecord("INV-4");
  {
    const doc = newSketch("invariant-dof-under");
    doc.addEntity("line", { start: point(0, 0), end: point(2, 1) });
    const result = solveSketch(doc);
    invariantCheck(rec, "under-constrained solve reports DOF > 0", result.status === "underConstrained" && result.dof > 0, `${result.status}/${result.dof}`);
    invariantCheck(rec, "under-constrained solve is not ok:true", result.ok === false, String(result.ok));
    invariantCheck(rec, "under-constrained solve has a valid envelope", result.validity.valid === true, JSON.stringify(result.validity));
  }
  {
    const doc = newSketch("invariant-dof-over");
    const circle = doc.addEntity("circle", { center: point(0, 0), radius: 5 }).entity;
    doc.addConstraint("fix", [bindingEntityRef(circle.id, "entity")]);
    doc.addConstraint("dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(5, "mm"), driving: true },
    });
    doc.addConstraint("dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true },
    });
    const result = solveSketch(doc);
    invariantCheck(rec, "over-constrained solve status", result.status === "overConstrained", result.status);
    invariantCheck(rec, "over-constrained solve lists failed/redundant ids", result.failedConstraintIds.length + result.redundantConstraintIds.length > 0, JSON.stringify(result.failedConstraintIds));
    invariantCheck(rec, "over-constrained conflictRank is sorted deterministically", result.conflictRank.every((entry, index) => entry.rank === index + 1));
    invariantCheck(rec, "over-constrained solve has no valid output", result.validity.valid === false && createSketchOutput(doc, result, {}).output === null);
  }
  {
    const doc = newSketch("invariant-dof-accept");
    const circle = doc.addEntity("circle", { center: point(0, 0), radius: 5 }).entity;
    const fix = doc.addConstraint("fix", [bindingEntityRef(circle.id, "entity")]).constraint;
    const dim = doc.addConstraint("dimension", [bindingEntityRef(circle.id, "entity")], {
      dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true },
    }).constraint;
    const before = solveSketch(doc);
    invariantCheck(rec, "accept-as-driven source sketch is over-constrained", before.status === "overConstrained", before.status);
    const accepted = acceptDimensionAsDriven(doc, dim.id);
    invariantCheck(rec, "accept-as-driven changes only the explicit dimension", accepted.status === "ok" && doc.getConstraint(dim.id).dimension.driving === false);
    invariantCheck(rec, "accept-as-driven preserves conflict ids", accepted.acceptedConflictIds.includes(fix.id) && accepted.acceptedConflictIds.length > 0, JSON.stringify(accepted.acceptedConflictIds));
    const solved = solveSketch(doc);
    invariantCheck(rec, "accepted driven dimension solves", solved.status === "solved" && solved.validity.valid === true, solved.status);
    invariantCheck(rec, "accepted driven diagnostic preserves ids", solved.diagnostics.some((entry) => entry.code === "acceptedAsDriven" && (entry.constraintIds ?? []).includes(dim.id)));
  }
  {
    const doc = newSketch("invariant-duplicate");
    const line = doc.addEntity("line", { start: point(0, 0), end: point(4, 0) }).entity;
    doc.addConstraint("horizontal", [bindingEntityRef(line.id, "line")]);
    const duplicate = doc.addConstraint("horizontal", [bindingEntityRef(line.id, "line")]).constraint;
    const result = solveSketch(doc);
    invariantCheck(rec, "duplicate constraints are diagnosed as redundant", result.diagnostics.some((entry) => entry.code === "duplicateConstraint"), JSON.stringify(result.diagnostics));
    invariantCheck(rec, "duplicate constraint id is redundant", result.redundantConstraintIds.includes(duplicate.id), JSON.stringify(result.redundantConstraintIds));
    invariantCheck(rec, "duplicate does not become a valid over-constraint instead of redundancy", result.status === "underConstrained" || result.status === "solved", result.status);
  }
  return finishInvariant(
    "INV-4",
    "DOF under/over, accept-as-driven, and duplicate detection are explicit and never masked by ok:true.",
    rec,
  );
}

function invariantFailedSolve() {
  const rec = makeInvariantRecord("INV-5");
  const doc = newSketch("invariant-failed");
  doc.addEntity("line", { start: point(0, 0), end: point(2, 0) });
  const session = new SketchSolveSession(doc);
  const healthy = session.solve({});
  invariantCheck(rec, "a healthy output exists before failure", healthy.output !== null && session.currentOutput().status === "current");
  for (const [mode, code] of [["iterationBudget", "iterationBudgetExceeded"], ["deadline", "deadlineExceeded"], ["nonConvergence", "nonConvergence"]]) {
    const failed = solveSketch(doc, { simulateFailure: { mode }, maxIterations: 9 });
    invariantCheck(rec, `failed solve (${mode}) is explicit`, failed.status === "failed" && failed.ok === false, `${failed.status}/${failed.ok}`);
    invariantCheck(rec, `failed solve (${mode}) has validity false`, failed.validity.valid === false);
    invariantCheck(rec, `failed solve (${mode}) keeps residual/iteration diagnostics`, failed.residualMax > SOLVER_TOLERANCES.length && failed.iterations >= 1, `${failed.residualMax}/${failed.iterations}`);
    invariantCheck(rec, `failed solve (${mode}) emits the stable code`, failed.diagnostics.some((entry) => entry.code === code));
    invariantCheck(rec, `failed solve (${mode}) yields no SketchOutput`, createSketchOutput(doc, failed, {}).output === null);
    session.ingest(failed);
    const current = session.currentOutput();
    invariantCheck(
      rec,
      `failed solve (${mode}) does not present last-healthy geometry as current`,
      current.status === "stale" && current.output === null && current.presentedAsCurrent === false && Boolean(current.lastHealthyOutput),
    );
  }
  {
    const staleDoc = newSketch("invariant-stale-binding");
    const line = staleDoc.addEntity("line", { start: point(0, 0), end: point(5, 0) }).entity;
    const pointEntity = staleDoc.addEntity("point", { position: point(1, 1) }).entity;
    staleDoc.addConstraint("coincident", [
      bindingVertexRef(pointEntity.vertexSpecs[0].id, "point"),
      bindingEntityRef(line.id, "lineSupport"),
    ]);
    staleDoc.removeEntity(pointEntity.id);
    const failed = solveSketch(staleDoc);
    invariantCheck(rec, "stale bindings fail the solve", failed.status === "failed" && failed.diagnostics.some((entry) => entry.code === "staleVertexBinding"), JSON.stringify(failed.diagnostics));
    invariantCheck(rec, "stale bindings never yield output", createSketchOutput(staleDoc, failed, {}).output === null);
  }
  return finishInvariant(
    "INV-5",
    "Solver failure is explicit with residual/iteration diagnostics; ok:true and cached last-healthy geometry never mask it.",
    rec,
  );
}

function invariantBindingPersistence() {
  const rec = makeInvariantRecord("INV-6");
  const doc = newSketch("invariant-binding");
  const line = doc.addEntity("line", { start: point(0, 0), end: point(5, 0) }).entity;
  const pointEntity = doc.addEntity("point", { position: point(2, 1) }).entity;
  const vertexId = pointEntity.vertexSpecs[0].id;
  const constraint = doc.addConstraint("coincident", [
    bindingVertexRef(vertexId, "point", "left"),
    bindingEntityRef(line.id, "lineSupport", "left"),
  ]).constraint;
  const tuple = JSON.stringify(bindingTuple(constraint));
  const digest = bindingDigest(constraint);
  const scanForCoordinates = (value) => {
    if (Array.isArray(value)) return value.some(scanForCoordinates);
    if (value && typeof value === "object") {
      return Object.entries(value).some(([key, nested]) => ["x", "y"].includes(key) || scanForCoordinates(nested));
    }
    return false;
  };
  invariantCheck(rec, "binding tuple records ids/roles/sides, not coordinates", !scanForCoordinates(constraint.bindings), tuple);

  doc.moveVertex(line.vertexSpecs[1].id, point(5, 3));
  const solved = solveSketch(doc, { drag: { vertexId, position: point(3, 3) } });
  invariantCheck(rec, "solve succeeds after edit/drag", solved.validity.valid === true, solved.status);
  invariantCheck(rec, "binding tuple is unchanged by solve", JSON.stringify(bindingTuple(constraint)) === tuple);
  invariantCheck(rec, "binding digest is unchanged by solve", bindingDigest(constraint) === digest);
  const cold = SketchDocument.deserialize(doc.serialize());
  const coldConstraint = cold.getConstraint(constraint.id);
  invariantCheck(rec, "binding tuple survives serialize/cold-open", JSON.stringify(bindingTuple(coldConstraint)) === tuple);
  invariantCheck(rec, "binding digest survives serialize/cold-open", bindingDigest(coldConstraint) === digest);
  const resolution = resolveConstraintBindings(cold.world(), coldConstraint);
  invariantCheck(rec, "cold-open resolves the original vertex", resolution.status === "resolved" && resolution.resolved.some((entry) => entry.vertex?.id === vertexId));

  const cloned = SketchDocument.deserialize(doc.serialize());
  const clonedPoint = cloned.entities().find((entity) => entity.kind === "point");
  const clonedConstraint = cloned.constraints().find((entry) => entry.id === constraint.id);
  const clonedVertex = clonedPoint.vertexSpecs[0].id;
  cloned.removeEntity(clonedPoint.id);
  const replacement = cloned.addEntity("point", { position: point(2, 1) }).entity;
  const stale = resolveConstraintBindings(cloned.world(), clonedConstraint);
  invariantCheck(rec, "deleted bound vertex resolves stale", stale.status === "stale" && stale.resolved.length === 0, stale.status);
  invariantCheck(
    rec,
    "stale binding records preventedRebind and never targets the nearest point",
    stale.diagnostics.some((entry) => entry.preventedRebind === true) && !stale.resolved.some((entry) => entry.vertex?.id === replacement.vertexSpecs[0].id),
  );
  invariantCheck(rec, "stale binding still points at the original id, not geometry", stale.diagnostics.some((entry) => entry.expectedVertexId === clonedVertex));
  const staleSolve = solveSketch(cloned);
  invariantCheck(rec, "stale binding fails the solve closed", staleSolve.status === "failed" && createSketchOutput(cloned, staleSolve, {}).output === null);
  return finishInvariant(
    "INV-6",
    "Constraint bindings persist at creation through edit/drag/solve/serialize/cold-open; missing targets go stale, never nearest-point rebind.",
    rec,
  );
}

function invariantConstraintCatalog() {
  const rec = makeInvariantRecord("INV-7");
  const expectedManual = [
    "coincident",
    "concentric",
    "curvature",
    "equal",
    "fix",
    "flow",
    "horizontal",
    "midpoint",
    "normal",
    "parallel",
    "perpendicular",
    "pierce",
    "symmetric",
    "tangent",
    "vertical",
    "dimension",
  ];
  invariantCheck(rec, "16 manual constraint rows", MANUAL_CONSTRAINT_KINDS.length === 16, String(MANUAL_CONSTRAINT_KINDS.length));
  invariantCheck(rec, "manual catalog order matches §3.5.2", JSON.stringify(MANUAL_CONSTRAINT_KINDS) === JSON.stringify(expectedManual));
  invariantCheck(rec, "catalog rows are complete", CONSTRAINT_CATALOG.length === 16 && CONSTRAINT_CATALOG.every((row) => row.section.includes("3.5.2")));
  invariantCheck(
    rec,
    "dimension subfamilies are the 10 declared rows",
    JSON.stringify(DIMENSION_SUBFAMILIES) === JSON.stringify([
      "horizontal",
      "vertical",
      "minimumDistance",
      "angle",
      "diameter",
      "radius",
      "arcLength",
      "splinePoint",
      "sketchToPlane",
      "centerline",
    ]),
  );
  invariantCheck(rec, "continuity levels are G1/G2/G3", JSON.stringify(CONTINUITY_LEVELS) === JSON.stringify(["G1", "G2", "G3"]));
  invariantCheck(rec, "continuity is a property, not a constraint kind", CONTINUITY_LEVELS.every((level) => !MANUAL_CONSTRAINT_KINDS.includes(level)));
  const continuityRows = {
    tangent: CONSTRAINT_CATALOG.find((row) => row.kind === "tangent")?.continuity,
    curvature: CONSTRAINT_CATALOG.find((row) => row.kind === "curvature")?.continuity,
    flow: CONSTRAINT_CATALOG.find((row) => row.kind === "flow")?.continuity,
  };
  invariantCheck(rec, "G1/G2/G3 map to tangent/curvature/flow", JSON.stringify(continuityRows) === JSON.stringify({ tangent: "G1", curvature: "G2", flow: "G3" }));

  const fixtureManualCases = fixtureCasesByPrefix("sketch-constraint-");
  invariantCheck(rec, "all 16 manual rows have fixture cases", expectedManual.every((kind) => kind === "dimension" ? fixtureManualCases.some((entry) => entry.id === "sketch-constraint-dimension") : fixtureManualCases.some((entry) => entry.id === `sketch-constraint-${kind}`)));

  const doc = newSketch("invariant-ir");
  const circle = doc.addEntity("circle", { center: point(0, 0), radius: 3 }).entity;
  doc.addConstraint("dimension", [bindingEntityRef(circle.id, "entity")], {
    dimension: { subfamily: "radius", expr: quantity(5, "mm"), driving: true, tolerance: { value: 0.01, unit: "mm" } },
  });
  const ir = buildSolverIr(doc);
  const forbiddenKey = (value) => {
    if (Array.isArray(value)) return value.some(forbiddenKey);
    if (value && typeof value === "object") {
      return Object.entries(value).some(([key, nested]) => /slvs|handle|workplane/i.test(key) || forbiddenKey(nested));
    }
    return false;
  };
  invariantCheck(rec, "solver-neutral IR has no SLVS/handle/workplane keys", !forbiddenKey(ir), JSON.stringify(ir).slice(0, 200));
  invariantCheck(rec, "solver IR dimension is nominal + driving only", ir.constraints[0].dimension.value === 5 && ir.constraints[0].dimension.driving === true && ir.constraints[0].dimension.tolerance === undefined);

  const constructorDoc = newSketch("invariant-constructor");
  const rectangle = constructorDoc.addEntity("rectangle", { firstCorner: point(0, 0), secondCorner: point(4, 3) }).entity;
  invariantCheck(rec, "constructor auto constraints are not manual catalog rows", rectangle.generatedConstraints.every((entry) => entry.origin === "constructor") && constructorDoc.manualConstraintCount() === 0);

  const deterministicA = solveSketch(doc);
  const deterministicB = solveSketch(doc);
  invariantCheck(rec, "identical inputs produce identical solvedHash", deterministicA.solvedHash === deterministicB.solvedHash);
  return finishInvariant(
    "INV-7",
    "The §3.5.2 16-row manual catalog, 10 dimension subfamilies, and G1/G2/G3 properties are complete; solver IR is neutral and deterministic.",
    rec,
  );
}

let currentFixture = null;
function fixtureCasesByPrefix(prefix) {
  return currentFixture ? currentFixture.cases.filter((entry) => entry.id.startsWith(prefix)) : [];
}

/* ------------------------------------------------------------------------- */
/* Runner                                                                    */
/* ------------------------------------------------------------------------- */

function formatCaseLine(record) {
  const state = record.pass ? "PASS" : "FAIL";
  const polarity = record.negative ? "negative" : "positive";
  return `${state} ${record.id} [${record.kind}, ${record.expectedOutcome}, ${polarity}] (${record.checks.length} checks)`;
}

function printCaseFailures(record) {
  for (const check of record.checks.filter((entry) => !entry.ok)) {
    console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
  }
}

function main() {
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`MAP sketch harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  currentFixture = fixture;
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP sketch harness: fixture.cases must be an array");
    process.exit(1);
  }

  const fixtureIds = fixture.cases.map((entry) => entry.id);
  const duplicateFixtureIds = [...new Set(fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index))];
  const handlerIds = Object.keys(handlers);
  const missingHandlers = fixtureIds.filter((id) => typeof handlers[id] !== "function");
  const extraHandlers = handlerIds.filter((id) => !fixtureIds.includes(id));
  const coverageOk =
    duplicateFixtureIds.length === 0 &&
    missingHandlers.length === 0 &&
    extraHandlers.length === 0 &&
    fixtureIds.length === handlerIds.length;

  if (!coverageOk) {
    console.error("MAP sketch harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1; // exactly one handler invocation per fixture case
    try {
      const outcome = handlers[meta.id](api);
      rec.outcome = outcome ?? null;
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    rec.checks.push({
      name: `expectedOutcome asserted (${meta.expectedOutcome})`,
      ok: rec.outcome === meta.expectedOutcome,
      detail: `returned ${rec.outcome}`,
    });
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantFactories = [
    ["INV-1", invariant13KindCoverage, [fixture]],
    ["INV-2", invariantConstructionExclusion, []],
    ["INV-3", invariantProfileEligibility, []],
    ["INV-4", invariantDofUnderOver, []],
    ["INV-5", invariantFailedSolve, []],
    ["INV-6", invariantBindingPersistence, []],
    ["INV-7", invariantConstraintCatalog, []],
  ];
  const invariantRuns = [];
  for (const [id, factory, args] of invariantFactories) {
    try {
      invariantRuns.push(factory(...args));
    } catch (error) {
      invariantRuns.push({
        id,
        statement: "invariant scenario failed to execute",
        checks: [{ name: "invariant completed without exception", ok: false, detail: error?.stack ?? String(error) }],
        ok: false,
      });
    }
  }

  const executedOnce = caseRecords.length === fixtureIds.length && caseRecords.every((record) => record.executions === 1);
  const coverage = {
    fixtureCases: fixtureIds.length,
    handlerCases: handlerIds.length,
    caseRecords: caseRecords.length,
    executedExactlyOnce: executedOnce,
    missingHandlers,
    extraHandlers,
    duplicateFixtureIds,
    exact: coverageOk && executedOnce,
  };
  const casesPassed = caseRecords.filter((record) => record.pass).length;
  const invariantsPassed = invariantRuns.filter((invariant) => invariant.ok).length;
  const summary = {
    casesPassed,
    casesFailed: caseRecords.length - casesPassed,
    invariantsPassed,
    invariantsFailed: invariantRuns.length - invariantsPassed,
    ok: coverage.exact && casesPassed === caseRecords.length && invariantsPassed === invariantRuns.length,
  };

  if (emitJson) {
    console.log(JSON.stringify({
      suite: "sketch",
      harness: "MAP-I16",
      synthetic: true,
      productEvidence: false,
      fixture: fixtureDisplay,
      coverage,
      cases: caseRecords.map((record) => ({
        id: record.id,
        kind: record.kind,
        negative: record.negative,
        expectedOutcome: record.expectedOutcome,
        outcome: record.outcome,
        status: record.pass ? "PASS" : "FAIL",
        checks: record.checks,
      })),
      invariants: invariantRuns.map((invariant) => ({
        id: invariant.id,
        statement: invariant.statement,
        status: invariant.ok ? "PASS" : "FAIL",
        checks: invariant.checks,
      })),
      summary,
    }, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  console.log("MAP sketch-domain harness (MAP-I16 / ADR-MAP-05 / ADR-MAP-03 / ADR-MAP-06) — synthetic tooling, not product evidence");
  console.log(`Fixture: ${fixtureDisplay} (${fixtureIds.length} cases, status=${fixture.status ?? "<none>"})`);
  console.log("");
  for (const record of caseRecords) {
    console.log(formatCaseLine(record));
    if (!record.pass) printCaseFailures(record);
  }
  console.log("");
  console.log(
    `Cases: ${casesPassed}/${caseRecords.length} PASS (${caseRecords.filter((entry) => !entry.negative).length} positive / ${
      caseRecords.filter((entry) => entry.negative).length
    } negative)`,
  );
  console.log(
    `Coverage: fixture IDs == handler IDs: ${coverageOk ? "yes" : "no"}; executed exactly once: ${
      executedOnce ? "yes" : "no"
    }; fixture=${coverage.fixtureCases}, handlers=${coverage.handlerCases}, invoked=${coverage.caseRecords}`,
  );
  console.log("");
  console.log("Invariant assertions:");
  for (const invariant of invariantRuns) {
    console.log(`${invariant.ok ? "PASS" : "FAIL"} ${invariant.id} (${invariant.checks.length} checks)`);
    console.log(`      ${invariant.statement}`);
    for (const check of invariant.checks.filter((entry) => !entry.ok)) {
      console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
  }
  console.log("");
  console.log(
    `Summary: ${summary.ok ? "PASS" : "FAIL"} — cases ${summary.casesPassed}/${caseRecords.length}, invariants ${
      summary.invariantsPassed
    }/${invariantRuns.length}, coverage ${coverage.exact ? "exact" : "mismatch"}`,
  );
  console.log("All contexts are synthetic; this run is harness tooling, not product or Onshape parity evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();
