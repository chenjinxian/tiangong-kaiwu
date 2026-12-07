#!/usr/bin/env node
/**
 * Executable MAP-I22 sketch-interaction harness slice (tooling only, not
 * product code).
 *
 * Loads the 7 skeleton cases in corpus/interaction/session.json and executes each
 * case ID exactly once against the synthetic reference model in
 * lib/interaction-service.mjs (composing lib/sketch-domain.mjs):
 *   - incremental drag sessions with warm start, dragged-set, zero-write frames,
 *     one undo group on release, cancel/deadline fail-closed;
 *   - over-constraint diagnosis with failed/redundant ids, real conflict ranks,
 *     and explicit accept-as-driven;
 *   - inference created once with constructor provenance that round-trips
 *     through cold open and is not re-guessed;
 *   - bindings persisted at creation with no nearest-point rebinding.
 *
 * No real solver, libslvs, network, clock, randomness, or npm dependency is used.
 *
 * Usage: node scripts/map-harness/run-interaction.mjs [--json]
 * Exit:  0 only when all fixture cases, case-ID coverage, and invariant
 *        assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { deepStrictEqual } from "node:assert";
import {
  DragSolveSession,
  InferenceEngine,
  InteractionError,
  InteractionUndoJournal,
  SketchDiagnosisService,
  SketchDocument,
  SketchIdentityService,
  bindingEntityRef,
  bindingState,
  bindingVertexRef,
  point,
  quantity,
  resolveBindings,
  solveOutput,
} from "./lib/interaction-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "interaction", "session.json");
const fixtureDisplay = relative(here, fixturePath).split(/[\\/]/).join("/");
const clone = (value) => JSON.parse(JSON.stringify(value));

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
      detail = String(error.message).split("\n").slice(0, 8).join("\n");
    }
    return this.check(ok, message, detail);
  }

  get failures() {
    return this.assertions.filter((assertion) => !assertion.ok);
  }

  get passed() {
    return this.failures.length === 0;
  }
}

const ledger = {
  frames: [],
  commits: [],
  cancels: [],
  diagnoses: [],
  inferences: [],
  bindings: [],
  rejections: [],
};

function expectError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

function newSketch(label) {
  return new SketchDocument({
    identity: new SketchIdentityService({ documentId: `interaction-harness:${label}` }),
    sketchId: "sketch-1",
    revision: "r1",
    unitSystem: "mm",
    plane: "XY",
  });
}

function addLine(sketch, start, end) {
  const result = sketch.addEntity("line", { start, end });
  if (result.status !== "ok") throw new Error(`line setup failed: ${result.diagnostics?.[0]?.code}`);
  return result.entity;
}

function addPoint(sketch, position) {
  const result = sketch.addEntity("point", { position });
  if (result.status !== "ok") throw new Error(`point setup failed: ${result.diagnostics?.[0]?.code}`);
  return result.entity;
}

/* ------------------------------------------------------------------------- */
/* Case handlers                                                             */
/* ------------------------------------------------------------------------- */

function caseDragSession(rec) {
  const sketch = newSketch("drag-session");
  const line = addLine(sketch, point(0, 0), point(5, 0));
  const horizontal = sketch.addConstraint("horizontal", [bindingEntityRef(line.id, "line")], {
    name: "drag-horizontal",
  });
  rec.equal(horizontal.status, "ok", "horizontal constraint is applied to the drag line");
  const dragVertex = line.vertexSpecs.find((vertex) => vertex.role === "end").id;
  const journal = new InteractionUndoJournal();
  const session = new DragSolveSession(sketch, { journal, seed: 4242 });
  const opened = session.begin({ vertexId: dragVertex });
  rec.equal(opened.status, "opened", "drag session opened");
  rec.equal(opened.writes, 0, "opening the drag session writes nothing");
  rec.equal(opened.draggedSet, [dragVertex], "dragged-set is captured at begin");
  rec.equal(Object.keys(opened.initialParams).length, line.vertexSpecs.length,
    "initialParams capture every vertex position");
  const baselineHash = sketch.designHash();
  const baselineState = sketch.serialize();

  const positions = [point(6, 1), point(7, -1), point(8, 0.5), point(9, -0.25)];
  const frames = positions.map((position) => session.frame(position));
  for (const [index, frame] of frames.entries()) {
    ledger.frames.push({
      frameIndex: frame.frameIndex,
      warmStart: frame.warmStart,
      valid: frame.valid,
      writes: frame.writes,
      orientation: frame.orientation,
    });
    rec.equal(frame.frameIndex, index, `frame ${index} has the expected index`);
    rec.equal(frame.writes, 0, `frame ${index} performs zero writes`);
    rec.equal(frame.warmStart, index > 0, `frame ${index} warm-start state is ${index > 0}`);
    rec.equal(frame.valid, true, `frame ${index} is a valid incremental solve`);
    rec.check(frame.iterations >= 1 && Number.isFinite(frame.residualMax),
      `frame ${index} reports solver iterations and residual`);
    rec.check(frame.orientation && frame.orientation.length > 0,
      `frame ${index} reports a geometric orientation`);
  }
  rec.equal(new Set(frames.map((frame) => frame.orientation.xSign)).size, 1,
    "line x-orientation does not flip across drag frames");
  rec.equal(new Set(frames.map((frame) => frame.orientation.ySign)).size, 1,
    "line y-orientation does not flip across drag frames");
  rec.equal(sketch.designHash(), baselineHash, "frames do not mutate the committed sketch");
  rec.equal(sketch.serialize(), baselineState, "committed sketch state is byte-identical before release");

  const committed = session.commit();
  ledger.commits.push({
    frames: committed.frames,
    undoGroups: committed.undoGroups,
    appliedVertices: committed.appliedVertices,
    writes: committed.writes,
    designHashChanged: committed.designHashBefore !== committed.designHashAfter,
  });
  rec.equal(committed.committed, true, "mouse-up commits the drag");
  rec.equal(committed.undoGroups, 1, "mouse-up produces exactly one undo group");
  rec.equal(committed.journalSize, 1, "the interaction journal contains one group");
  rec.equal(committed.frames, positions.length, "commit records all frames");
  rec.check(committed.appliedVertices > 0, "solved positions were applied to the sketch");
  rec.check(committed.designHashAfter !== committed.designHashBefore, "commit changes the sketch design hash");
  const draggedPosition = sketch.findVertex(dragVertex).position;
  const startVertexId = line.vertexSpecs.find((vertex) => vertex.role === "start").id;
  const startPosition = sketch.findVertex(startVertexId).position;
  rec.check(Math.abs(draggedPosition.y - startPosition.y) <= 1e-7,
    "the horizontal constraint keeps the dragged endpoint on the line's support");
  rec.check(Math.abs(draggedPosition.x - 9) <= 1e-6,
    "the dragged endpoint lands at the last frame x position");
  rec.equal(journal.size, 1, "journal exposes exactly one undo group");
  const undone = session.undoLastCommit();
  rec.equal(undone.undone, true, "the drag undo group can be undone");
  rec.equal(undone.restoredSketch.designHash(), baselineHash,
    "undo restores the pre-drag design hash");
  return "exact-target";
}

function caseDragCancel(rec) {
  const sketch = newSketch("drag-cancel");
  const line = addLine(sketch, point(0, 0), point(5, 0));
  sketch.addConstraint("horizontal", [bindingEntityRef(line.id, "line")]);
  const dragVertex = line.vertexSpecs.find((vertex) => vertex.role === "end").id;
  const baselineHash = sketch.designHash();
  const journal = new InteractionUndoJournal();
  const session = new DragSolveSession(sketch, { journal, seed: 99 });
  session.begin({ vertexId: dragVertex });
  session.frame(point(6, 1));
  session.frame(point(7, 1));
  const cancelled = session.cancel();
  ledger.cancels.push(cancelled);
  rec.equal(cancelled.committed, false, "cancel does not commit");
  rec.equal(cancelled.undoGroups, 0, "cancel creates no undo group");
  rec.equal(cancelled.journalSize, 0, "cancel leaves the journal empty");
  rec.equal(cancelled.writes, 0, "cancel writes nothing");
  rec.equal(sketch.designHash(), baselineHash, "cancel leaves the sketch design hash unchanged");
  const frameAfterCancel = expectError(() => session.frame(point(8, 0)));
  rec.check(frameAfterCancel instanceof InteractionError && frameAfterCancel.code === "drag-session-closed",
    "a cancelled session cannot accept more frames");

  const failing = new DragSolveSession(sketch, { journal: new InteractionUndoJournal(), seed: 7 });
  failing.begin({ vertexId: dragVertex });
  const failedFrame = failing.frame(point(8, 2), { simulateFailure: { mode: "deadline" } });
  rec.equal(failedFrame.valid, false, "a deadline frame is invalid");
  rec.equal(failedFrame.status, "failed", "a deadline frame reports failed status");
  const failedCommit = expectError(() => failing.commit());
  ledger.rejections.push({ case: "drag-session", code: failedCommit?.code ?? null });
  rec.check(failedCommit instanceof InteractionError && failedCommit.code === "drag-not-solved",
    "mouse-up on an invalid frame fails closed");
  rec.equal(sketch.designHash(), baselineHash, "failed frame + failed commit leave the sketch unchanged");
  rec.equal(failing.journal.size, 0, "failed frame + failed commit create no undo group");
  return "exact-target";
}

function caseNoDrag(rec) {
  const sketch = newSketch("no-drag");
  const line = addLine(sketch, point(0, 0), point(5, 0));
  const dragVertex = line.vertexSpecs.find((vertex) => vertex.role === "end").id;
  const baselineHash = sketch.designHash();

  const noIncremental = new DragSolveSession(sketch, {
    incremental: false,
    journal: new InteractionUndoJournal(),
  });
  const beginError = expectError(() => noIncremental.begin({ vertexId: dragVertex }));
  ledger.rejections.push({ case: "no-drag", code: beginError?.code ?? null });
  rec.check(beginError instanceof InteractionError && beginError.code === "no-incremental-drag",
    "a backend without incremental drag refuses to begin");
  rec.equal(sketch.designHash(), baselineHash, "refused begin leaves the sketch unchanged");

  const noCapability = new DragSolveSession(sketch, {
    capabilities: { incremental: false },
    journal: new InteractionUndoJournal(),
  });
  const capabilityError = expectError(() => noCapability.begin({ vertexId: dragVertex }));
  ledger.rejections.push({ case: "no-drag", code: capabilityError?.code ?? null });
  rec.check(capabilityError instanceof InteractionError && capabilityError.code === "no-incremental-drag",
    "missing incremental capability refuses to begin");

  const normal = new DragSolveSession(sketch, { journal: new InteractionUndoJournal() });
  const frameError = expectError(() => normal.frame(point(6, 1)));
  const commitError = expectError(() => normal.commit());
  ledger.rejections.push({ case: "no-drag", code: frameError?.code ?? null });
  ledger.rejections.push({ case: "no-drag", code: commitError?.code ?? null });
  rec.check(frameError instanceof InteractionError && frameError.code === "drag-session-not-open",
    "a frame without an opened session fails closed");
  rec.check(commitError instanceof InteractionError && commitError.code === "drag-session-not-open",
    "a commit without an opened session fails closed");
  rec.equal(normal.frames.length, 0, "no frame was solved as a fallback");
  rec.equal(normal.journal.size, 0, "no undo group was created");
  rec.equal(sketch.designHash(), baselineHash, "no fallback mutation occurred");
  return "fail-closed";
}

function caseOverConstraintDiagnosis(rec) {
  const sketch = newSketch("over-constraint-diagnosis");
  const circle = sketch.addEntity("circle", { center: point(0, 0), radius: 5 });
  rec.equal(circle.status, "ok", "circle created");
  const fix = sketch.addConstraint("fix", [bindingEntityRef(circle.entity.id, "entity")]);
  rec.equal(fix.status, "ok", "circle is fixed");
  const dimension = sketch.addConstraint(
    "dimension",
    [bindingEntityRef(circle.entity.id, "entity")],
    { dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true } },
  );
  rec.equal(dimension.status, "ok", "conflicting driving radius dimension is added");
  rec.equal(dimension.constraint.dimension.driving, true, "dimension is driving before any diagnosis");

  const service = new SketchDiagnosisService(sketch);
  const diagnosis = service.diagnose();
  ledger.diagnoses.push({
    status: diagnosis.status,
    failed: diagnosis.failedConstraintIds.length,
    redundant: diagnosis.redundantConstraintIds.length,
    conflictRank: clone(diagnosis.conflictRank),
  });
  rec.equal(diagnosis.status, "overConstrained", "conflict is diagnosed as over-constrained");
  rec.equal(diagnosis.validity.valid, false, "over-constrained solve is not valid");
  rec.equal(diagnosis.iterations, 0, "diagnosis happens before any numeric solve iterations");
  rec.check(diagnosis.failedConstraintIds.length + diagnosis.redundantConstraintIds.length > 0,
    "failed/redundant constraint ids are reported");
  rec.check(diagnosis.conflictRank.length >= 2
    && diagnosis.conflictRank.every((entry, index) => entry.rank === index + 1),
  "conflictRank is a real deterministic ordering from 1..N");
  rec.check(diagnosis.diagnostics.some((entry) => entry.code === "conflictingConstraints"),
    "diagnostic names the conflicting constraints");
  rec.equal(sketch.getConstraint(dimension.constraint.id).dimension.driving, true,
    "solve/diagnose never silently flips the driving flag");

  const accepted = service.acceptAsDriven(dimension.constraint.id);
  rec.equal(accepted.status, "ok", "explicit accept-as-driven succeeds");
  rec.equal(sketch.getConstraint(dimension.constraint.id).dimension.driving, false,
    "driving flag flips only on explicit acceptance");
  rec.equal(sketch.getConstraint(dimension.constraint.id).acceptedAsDriven, true,
    "accepted-as-driven flag is persisted");
  rec.check(accepted.acceptedConflictIds.length > 0
    && accepted.acceptedConflictIds.includes(fix.constraint.id),
  "acceptance preserves the conflicting constraint ids");

  const resolved = service.diagnose();
  ledger.diagnoses.push({ status: resolved.status, acceptedAsDrivenIds: clone(resolved.acceptedAsDrivenIds) });
  rec.equal(resolved.status, "solved", "sketch solves after explicit acceptance");
  rec.equal(resolved.validity.valid, true, "accepted sketch solve is valid");
  rec.check(resolved.diagnostics.some((entry) => entry.code === "acceptedAsDriven"),
    "solve diagnostics preserve accepted-as-driven provenance");
  const output = solveOutput(sketch);
  rec.equal(output.result.status, "solved", "output solve is solved");
  rec.equal(output.output.status, "resolved", "valid SketchOutput is produced");
  return "exact-target";
}

function caseOverConstraintRefusal(rec) {
  const sketch = newSketch("over-constraint-refusal");
  const circle = sketch.addEntity("circle", { center: point(0, 0), radius: 5 });
  rec.equal(circle.status, "ok", "circle created");
  const fix = sketch.addConstraint("fix", [bindingEntityRef(circle.entity.id, "entity")]);
  const dimension = sketch.addConstraint(
    "dimension",
    [bindingEntityRef(circle.entity.id, "entity")],
    { dimension: { subfamily: "radius", expr: quantity(7, "mm"), driving: true } },
  );
  rec.equal(fix.status, "ok", "circle is fixed");
  rec.equal(dimension.status, "ok", "conflicting driving radius dimension is added");

  const service = new SketchDiagnosisService(sketch);
  const diagnosis = service.diagnose();
  rec.equal(diagnosis.status, "overConstrained", "conflict is diagnosed as over-constrained");
  rec.equal(diagnosis.validity.valid, false, "over-constrained solve is not valid");
  rec.check(diagnosis.failedConstraintIds.length + diagnosis.redundantConstraintIds.length > 0,
    "conflict diagnosis is explicit");
  rec.check(diagnosis.conflictRank.length >= 2, "conflict rank is populated");
  const designHash = sketch.designHash();

  const output = solveOutput(sketch);
  ledger.rejections.push({
    case: "diagnosis",
    kind: "output",
    code: output.output.diagnostics?.[0]?.code ?? null,
  });
  rec.equal(output.result.status, "overConstrained", "solve remains over-constrained");
  rec.equal(output.output.status, "fail-closed", "over-constrained solve yields no SketchOutput");
  rec.check(output.output.diagnostics.some((entry) => entry.code === "solveNotConsumable"),
    "output rejection names the non-consumable solve");

  const wrongAccept = service.acceptAsDriven(fix.constraint.id);
  ledger.rejections.push({
    case: "diagnosis",
    kind: "accept",
    code: wrongAccept.diagnostics?.[0]?.code ?? null,
  });
  rec.equal(wrongAccept.status, "fail-closed", "a non-dimension cannot be accepted as driven");
  rec.check(wrongAccept.diagnostics.some((entry) => entry.code === "notADimension"),
    "wrong-accept rejection names the constraint kind");

  const dimensionAfter = sketch.getConstraint(dimension.constraint.id);
  rec.equal(dimensionAfter.dimension.driving, true, "dimension stays driving after refused shortcuts");
  rec.check(dimensionAfter.acceptedAsDriven !== true, "no accepted-as-driven flag was set silently");
  rec.equal(dimensionAfter.inferenceProvenance, undefined, "no unrelated provenance was fabricated");
  rec.equal(sketch.designHash(), designHash, "refused output/accept paths leave the design unchanged");
  rec.equal(diagnosis.acceptedAsDrivenIds.length, 0, "diagnosis reports no silently accepted dimensions");
  return "fail-closed";
}

function caseInferenceRoundtrip(rec) {
  const sketch = newSketch("inference-roundtrip");
  const line = addLine(sketch, point(0, 0), point(5, 1e-9));
  const engine = new InferenceEngine({ lengthTolerance: 1e-6 });
  const inference = engine.inferHorizontal(sketch, line.id, {
    groupId: "group-inference-1",
    sourceOpId: "op-inference-1",
  });
  ledger.inferences.push({
    status: inference.status,
    provenance: clone(inference.provenance),
  });
  rec.equal(inference.status, "inferred", "near-horizontal line produces one inferred constraint");
  rec.equal(inference.inferred, true, "the inference reports a creation");
  rec.equal(inference.provenance.origin, "constructor", "inference origin is constructor");
  rec.equal(inference.provenance.groupId, "group-inference-1", "inference provenance stores groupId");
  rec.equal(inference.provenance.sourceOpId, "op-inference-1", "inference provenance stores sourceOpId");
  rec.equal(inference.provenance.key, `inference:horizontal:${line.id}`, "inference key is deterministic");
  rec.check(inference.provenance.lengthTolerance === 1e-6
    && inference.provenance.observedDy <= inference.provenance.lengthTolerance * 5,
  "inference provenance records the tolerance and observed deviation");
  const constraint = sketch.getConstraint(inference.constraintId);
  rec.equal(constraint.origin, "constructor", "persisted constraint is constructor-origin");
  rec.equal(constraint.inferenceProvenance, inference.provenance, "constraint persists its provenance");
  rec.equal(sketch.constraints().length, 1, "exactly one inferred constraint exists");

  const again = engine.inferHorizontal(sketch, line.id);
  rec.equal(again.status, "existing", "re-running inference returns the existing constraint");
  rec.equal(again.inferred, false, "re-running inference does not create another constraint");
  rec.equal(again.constraintId, inference.constraintId, "re-run resolves the same persistent constraint id");
  rec.equal(sketch.constraints().length, 1, "constraint count stays one");

  const cold = SketchDocument.deserialize(sketch.serialize());
  const coldConstraint = cold.getConstraint(inference.constraintId);
  rec.check(Boolean(coldConstraint), "inferred constraint survives cold open");
  rec.equal(coldConstraint?.inferenceProvenance, inference.provenance, "provenance survives cold open");
  const coldEngine = new InferenceEngine({ lengthTolerance: 1e-6 });
  coldEngine.rehydrate(cold);
  const coldAgain = coldEngine.inferHorizontal(cold, line.id);
  rec.equal(coldAgain.status, "existing", "cold-open inference is not re-guessed");
  rec.equal(cold.constraints().length, 1, "cold-open inference does not duplicate the constraint");

  const otherLine = addLine(cold, point(0, 2), point(5, 2 + 1e-9));
  const otherKey = InferenceEngine.keyFor(otherLine.id);
  coldEngine.suppress(otherKey);
  const suppressed = coldEngine.inferHorizontal(cold, otherLine.id);
  rec.equal(suppressed.status, "suppressed", "suppression key blocks new inference");
  rec.equal(suppressed.inferred, false, "suppressed inference creates nothing");
  rec.equal(cold.constraints().length, 1, "suppression leaves the persisted constraint count unchanged");
  rec.check(Boolean(cold.getConstraint(inference.constraintId)),
    "suppression never deletes the already-persisted inferred constraint");
  return "exact-target";
}

function caseInferenceProvenanceMissing(rec) {
  const sketch = newSketch("inference-provenance-missing");
  const line = addLine(sketch, point(0, 0), point(5, 1e-9));
  const otherLine = addLine(sketch, point(0, 3), point(5, 3 + 1e-9));
  const manual = sketch.addConstraint(
    "horizontal",
    [bindingEntityRef(line.id, "line")],
    { origin: "constructor", name: "legacy-constructor-horizontal" },
  );
  rec.equal(manual.status, "ok", "legacy constructor-origin horizontal constraint exists");
  rec.check(manual.constraint.inferenceProvenance === undefined,
    "legacy constraint carries no inference provenance");
  rec.equal(sketch.constraints().length, 1, "one constructor constraint exists before inference");

  const engine = new InferenceEngine({ lengthTolerance: 1e-6 });
  const missing = engine.inferHorizontal(sketch, line.id);
  ledger.rejections.push({
    case: "inference",
    kind: "missing",
    code: missing.diagnostics?.[0]?.code ?? null,
  });
  rec.equal(missing.status, "fail-closed", "inference fails closed on missing provenance");
  rec.check(missing.diagnostics.some((entry) => entry.code === "inference-provenance-missing"),
    "diagnostic names the missing inference provenance");
  rec.equal(missing.inferred, false, "no inference was invented");
  rec.equal(missing.constraintId, null, "no constraint id is claimed");
  rec.equal(sketch.constraints().length, 1, "no duplicate constraint was created");
  rec.check(sketch.getConstraint(manual.constraint.id).inferenceProvenance === undefined,
    "the engine did not synthesize provenance for the legacy constraint");

  manual.constraint.inferenceProvenance = {
    origin: "constructor",
    inference: "horizontal",
    key: InferenceEngine.keyFor(otherLine.id),
    groupId: "group-tampered",
    sourceOpId: "op-tampered",
    reason: "tampered-key",
  };
  const mismatch = engine.inferHorizontal(sketch, line.id);
  ledger.rejections.push({
    case: "inference",
    kind: "mismatch",
    code: mismatch.diagnostics?.[0]?.code ?? null,
  });
  rec.equal(mismatch.status, "fail-closed", "inference fails closed on mismatched provenance");
  rec.check(mismatch.diagnostics.some((entry) => entry.code === "inference-provenance-mismatch"),
    "diagnostic names the provenance key mismatch");
  rec.equal(mismatch.inferred, false, "mismatched provenance does not trigger re-guess");
  rec.equal(mismatch.constraintId, null, "mismatched provenance claims no constraint");
  rec.equal(sketch.constraints().length, 1, "mismatch also creates no duplicate");

  delete manual.constraint.inferenceProvenance;
  const cold = SketchDocument.deserialize(sketch.serialize());
  const coldEngine = new InferenceEngine({ lengthTolerance: 1e-6 });
  const rehydrated = coldEngine.rehydrate(cold);
  rec.equal(rehydrated.entries, 0, "no provenance entries are recoverable from the legacy sketch");
  rec.equal(rehydrated.ambiguous.length, 0, "no ambiguous provenance is reported");
  const coldInfer = coldEngine.inferHorizontal(cold, line.id);
  ledger.rejections.push({
    case: "inference",
    kind: "cold-missing",
    code: coldInfer.diagnostics?.[0]?.code ?? null,
  });
  rec.equal(coldInfer.status, "fail-closed", "cold-open inference also fails closed");
  rec.check(coldInfer.diagnostics.some((entry) => entry.code === "inference-provenance-missing"),
    "cold-open diagnostic preserves the missing-provenance refusal");
  rec.equal(cold.constraints().length, 1, "cold open creates no duplicate constraint");
  rec.check(cold.getConstraint(manual.constraint.id).inferenceProvenance === undefined,
    "cold open did not invent provenance");
  return "fail-closed";
}

function caseBindingPersistence(rec) {
  const sketch = newSketch("binding-persistence");
  const line = addLine(sketch, point(0, 0), point(5, 0));
  const pointEntity = addPoint(sketch, point(2, 1));
  const boundVertex = pointEntity.vertexSpecs[0].id;
  const constraintResult = sketch.addConstraint("coincident", [
    bindingVertexRef(boundVertex, "point", "left"),
    bindingEntityRef(line.id, "lineSupport", "left"),
  ]);
  rec.equal(constraintResult.status, "ok", "coincident binding is created");
  const constraint = constraintResult.constraint;
  rec.equal(constraint.bindings[0].side, "left", "vertex side is persisted at creation");
  rec.equal(constraint.bindings[1].side, "left", "line support side is persisted at creation");
  const state = bindingState(constraint);
  ledger.bindings.push({ stage: "creation", digest: state.digest, tuple: clone(state.tuple) });

  sketch.moveVertex(line.vertexSpecs[0].id, point(-1, 0));
  const journal = new InteractionUndoJournal();
  const session = new DragSolveSession(sketch, { journal, seed: 1234 });
  session.begin({ vertexId: boundVertex });
  const frame1 = session.frame(point(3, 3));
  const frame2 = session.frame(point(4, 2));
  rec.equal(frame1.valid && frame2.valid, true, "drag frames solve with the persisted binding");
  const committed = session.commit();
  rec.equal(committed.undoGroups, 1, "binding drag commits one undo group");
  rec.equal(bindingState(constraint).digest, state.digest,
    "binding digest is unchanged after edit/drag/solve");
  rec.equal(JSON.stringify(bindingState(constraint).tuple), JSON.stringify(state.tuple),
    "binding tuple is unchanged after edit/drag/solve");
  rec.check(sketch.findVertex(boundVertex).position.y === undefined
    || Math.abs(sketch.findVertex(boundVertex).position.y) <= 1e-7,
  "the bound point is projected onto the line support, not moved by nearest point");

  const resolution = resolveBindings(sketch, constraint);
  rec.equal(resolution.status, "resolved", "binding resolves after edits");
  const vertexTargets = resolution.resolved.filter((entry) => entry.kind === "vertex");
  rec.equal(vertexTargets.length, 1, "exactly one vertex target resolves");
  rec.equal(vertexTargets[0].vertex.id, boundVertex, "resolution targets the authored vertex id");

  const cold = SketchDocument.deserialize(sketch.serialize());
  const coldConstraint = cold.getConstraint(constraint.id);
  rec.check(Boolean(coldConstraint), "bound constraint survives cold open");
  rec.equal(bindingState(coldConstraint).digest, state.digest,
    "cold-open binding digest is identical");
  const coldResolution = resolveBindings(cold, coldConstraint);
  rec.equal(coldResolution.status, "resolved", "cold-open binding resolves");
  const coldVertexTarget = coldResolution.resolved.find((entry) => entry.kind === "vertex");
  rec.equal(coldVertexTarget?.vertex?.id, boundVertex,
    "cold-open resolution uses the original vertex, not a spatial neighbor");
  return "exact-target";
}

function caseNearestPointRebind(rec) {
  const sketch = newSketch("nearest-point-rebind");
  const line = addLine(sketch, point(0, 0), point(5, 0));
  const pointEntity = addPoint(sketch, point(2, 1));
  const boundVertex = pointEntity.vertexSpecs[0].id;
  const constraintResult = sketch.addConstraint("coincident", [
    bindingVertexRef(boundVertex, "point"),
    bindingEntityRef(line.id, "lineSupport"),
  ]);
  rec.equal(constraintResult.status, "ok", "coincident binding is created");
  const constraint = constraintResult.constraint;
  const state = bindingState(constraint);

  rec.equal(sketch.removeEntity(pointEntity.id).status, "ok", "bound point entity is deleted");
  const replacement = addPoint(sketch, point(2, 1));
  const replacementVertex = replacement.vertexSpecs[0].id;
  rec.check(replacementVertex !== boundVertex,
    "replacement point has a different SketchVertexId at identical coordinates");

  const resolution = resolveBindings(sketch, constraint);
  ledger.rejections.push({ case: "nearest-point-rebind", resolution: resolution.status });
  rec.equal(resolution.status, "stale", "binding to the deleted vertex resolves stale");
  rec.equal(resolution.resolved.length, 0, "no target is resolved");
  rec.check(resolution.diagnostics.some((entry) =>
    entry.code === "staleVertexBinding"
    && entry.preventedRebind === true
    && entry.expectedVertexId === boundVertex),
  "diagnostic explicitly prevents nearest-point substitution");
  rec.check(!resolution.resolved.some((entry) => entry.vertex?.id === replacementVertex),
    "the replacement vertex is never used");
  rec.equal(bindingState(constraint).digest, state.digest,
    "failed resolution does not rewrite the persisted binding");

  const solved = solveOutput(sketch);
  rec.equal(solved.result.status, "failed", "solve fails on the stale binding");
  rec.equal(solved.result.validity.valid, false, "failed solve is not valid");
  rec.equal(solved.output.status, "fail-closed", "no SketchOutput is published");
  rec.check(solved.output.diagnostics.some((entry) => entry.code === "solveNotConsumable"),
    "output rejection names the non-consumable solve");
  return "fail-closed";
}

/* ------------------------------------------------------------------------- */
/* Case registry and execution                                               */
/* ------------------------------------------------------------------------- */

const handlers = new Map([
  ["interaction-drag-session", caseDragSession],
  ["interaction-drag-cancel", caseDragCancel],
  ["interaction-no-drag", caseNoDrag],
  ["interaction-over-constraint-diagnosis", caseOverConstraintDiagnosis],
  ["interaction-over-constraint-refusal", caseOverConstraintRefusal],
  ["interaction-inference-roundtrip", caseInferenceRoundtrip],
  ["interaction-inference-provenance-missing", caseInferenceProvenanceMissing],
  ["interaction-binding-persistence", caseBindingPersistence],
  ["interaction-nearest-point-rebind", caseNearestPointRebind],
]);

function executeCase(caseDef) {
  const recorder = new Recorder(caseDef);
  const handler = handlers.get(caseDef.id);
  let outcome = "missing-handler";

  if (!handler) {
    recorder.check(false, `no executable handler for fixture case ${caseDef.id}`);
  } else {
    try {
      outcome = handler(recorder);
    } catch (error) {
      recorder.check(false, `uncaught error: ${error?.stack ?? error?.message ?? String(error)}`);
      outcome = "crashed";
    }
  }

  if (outcome !== caseDef.expectedOutcome) {
    recorder.check(false,
      `observed outcome ${outcome} differs from fixture expectedOutcome ${caseDef.expectedOutcome}`);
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

/* ------------------------------------------------------------------------- */
/* Invariant assertions                                                      */
/* ------------------------------------------------------------------------- */

function evaluateInvariants() {
  const inv1 = ledger.frames.length >= 3
    && ledger.frames.every((frame) => frame.writes === 0 && frame.valid)
    && ledger.frames.some((frame) => frame.warmStart === true)
    && ledger.frames.some((frame) => frame.warmStart === false)
    && ledger.commits.length > 0
    && ledger.commits.every((commit) => commit.undoGroups === 1 && commit.writes === 1)
    && ledger.cancels.length > 0
    && ledger.cancels.every((cancel) => cancel.writes === 0 && cancel.undoGroups === 0);
  const inv2 = ledger.diagnoses.length >= 2
    && ledger.diagnoses[0].status === "overConstrained"
    && ledger.diagnoses[0].conflictRank.length >= 2
    && ledger.diagnoses[0].conflictRank.every((entry, index) => entry.rank === index + 1)
    && ledger.diagnoses.some((entry) => entry.status === "solved"
      && Array.isArray(entry.acceptedAsDrivenIds) && entry.acceptedAsDrivenIds.length > 0)
    && ledger.rejections.some((entry) => entry.case === "diagnosis" && entry.kind === "output"
      && entry.code === "solveNotConsumable")
    && ledger.rejections.some((entry) => entry.case === "diagnosis" && entry.kind === "accept"
      && entry.code === "notADimension");
  const inv3 = ledger.inferences.length > 0
    && ledger.inferences[0].status === "inferred"
    && ledger.inferences[0].provenance?.origin === "constructor"
    && typeof ledger.inferences[0].provenance?.groupId === "string"
    && typeof ledger.inferences[0].provenance?.sourceOpId === "string"
    && ledger.rejections.some((entry) => entry.case === "inference"
      && entry.code === "inference-provenance-missing")
    && ledger.rejections.some((entry) => entry.case === "inference"
      && entry.code === "inference-provenance-mismatch")
    && ledger.rejections.some((entry) => entry.case === "no-drag")
    && ledger.rejections.some((entry) => entry.case === "nearest-point-rebind"
      && entry.resolution === "stale");
  const inv4 = ledger.bindings.length > 0
    && ledger.bindings.every((entry) => typeof entry.digest === "string" && entry.tuple.length === 2)
    && ledger.rejections.some((entry) => entry.case === "drag-session"
      && entry.code === "drag-not-solved")
    && ledger.rejections.some((entry) => entry.case === "no-drag"
      && entry.code === "no-incremental-drag");

  return [
    {
      id: "INV-1",
      statement: "drag is incremental with warm start, zero-write frames, and one undo group on release",
      passed: inv1,
      evidence: {
        frames: ledger.frames,
        commits: ledger.commits,
        cancels: ledger.cancels,
      },
    },
    {
      id: "INV-2",
      statement: "over-constraint diagnosis is explicit, non-consumable, and accept-as-driven is never silent",
      passed: inv2,
      evidence: {
        diagnoses: ledger.diagnoses,
        rejections: ledger.rejections.filter((entry) => entry.case === "diagnosis"),
      },
    },
    {
      id: "INV-3",
      statement: "inference provenance is created once, round-trips, and missing/mismatched provenance fails closed",
      passed: inv3,
      evidence: {
        inferences: ledger.inferences,
        rejections: ledger.rejections.filter((entry) => entry.case === "inference"),
      },
    },
    {
      id: "INV-4",
      statement: "bindings are persisted at creation and never nearest-point rebound",
      passed: inv4,
      evidence: {
        bindings: ledger.bindings,
        rejections: ledger.rejections,
      },
    },
  ];
}

/* ------------------------------------------------------------------------- */
/* Entry point                                                               */
/* ------------------------------------------------------------------------- */

const jsonOutput = process.argv.includes("--json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const fixtureSanity = {
  suite: fixture.suite === "interaction",
  schemaVersion: fixture.schemaVersion === 1,
  statusSkeleton: fixture.status === "skeleton",
  casesArray: Array.isArray(fixture.cases),
  caseStatusesSkeleton: fixture.cases.every((caseDef) => caseDef.status === "skeleton"),
  requiredCaseFields: fixture.cases.every((caseDef) =>
    ["id", "kind", "given", "when", "then", "expectedOutcome", "negative", "status"]
      .every((key) => caseDef[key] !== undefined && caseDef[key] !== null && caseDef[key] !== "")),
  allowedOutcomes: fixture.cases.every((caseDef) =>
    ["exact-target", "fail-closed", "unsupported"].includes(caseDef.expectedOutcome)),
  polarity: fixture.cases.every((caseDef) => caseDef.negative === true
    ? caseDef.expectedOutcome === "fail-closed"
    : caseDef.expectedOutcome === "exact-target"),
};
const fixtureOk = Object.values(fixtureSanity).every(Boolean);

const fixtureIds = fixture.cases.map((caseDef) => caseDef.id);
const results = fixture.cases.map(executeCase);
const executedIds = results.map((result) => result.id);
const coveragePass = fixtureOk
  && executedIds.length === fixture.cases.length
  && new Set(executedIds).size === executedIds.length
  && fixtureIds.every((id) => executedIds.includes(id))
  && executedIds.every((id) => fixtureIds.includes(id))
  && [...handlers.keys()].length === fixtureIds.length
  && [...handlers.keys()].every((id) => fixtureIds.includes(id));

const invariants = evaluateInvariants();
const casePassCount = results.filter((result) => result.passed).length;
const invariantPassCount = invariants.filter((invariant) => invariant.passed).length;
const finalPass = coveragePass
  && casePassCount === results.length
  && invariantPassCount === invariants.length;

if (jsonOutput) {
  const report = {
    suite: fixture.suite,
    fixture: `scripts/map-harness/${fixtureDisplay}`,
    fixtureStatus: fixture.status,
    executable: "scripts/map-harness/run-interaction.mjs",
    coverage: {
      expected: fixture.cases.length,
      executed: executedIds.length,
      unique: new Set(executedIds).size,
      fixtureSanity,
      passed: coveragePass,
      ids: executedIds,
    },
    cases: results,
    invariants,
    summary: {
      cases: results.length,
      casesPassed: casePassCount,
      casesFailed: results.length - casePassCount,
      invariants: invariants.length,
      invariantsPassed: invariantPassCount,
      coverage: coveragePass ? "PASS" : "FAIL",
      status: finalPass ? "PASS" : "FAIL",
    },
    limitation:
      "Synthetic sketch-interaction model only; not real solver/p95/interaction-stack evidence.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I22 sketch-interaction executable harness (synthetic reference model; tooling only)");
  console.log(`fixture: ${fixtureDisplay} (${fixture.cases.length} cases, status=${fixture.status})`);
  if (!fixtureOk) console.log(`FAIL fixture-sanity: ${JSON.stringify(fixtureSanity)}`);
  console.log("");
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id} [${result.outcome}] ` +
      `expected=${result.expectedOutcome} negative=${result.negative} checks=${result.assertionCount}`);
    if (!result.passed) {
      for (const assertion of result.assertions.filter((entry) => !entry.ok)) {
        const detail = assertion.detail ? ` :: ${String(assertion.detail).split("\n")[0]}` : "";
        console.log(`  - ${assertion.message}${detail}`);
      }
    }
  }
  console.log("");
  console.log(`Coverage: ${coveragePass ? "PASS" : "FAIL"} ` +
    `(${executedIds.length}/${fixture.cases.length} fixture case IDs executed exactly once)`);
  console.log("Invariant assertions:");
  for (const invariant of invariants) {
    console.log(`  ${invariant.passed ? "PASS" : "FAIL"} ${invariant.id} ${invariant.statement}`);
  }
  console.log("");
  console.log(`Summary: ${casePassCount}/${results.length} cases PASS; ` +
    `${invariantPassCount}/${invariants.length} invariants PASS; coverage ${coveragePass ? "PASS" : "FAIL"}.`);
  console.log("Note: synthetic sketch-interaction model only; not real solver/p95/interaction evidence.");
}

process.exit(finalPass ? 0 : 1);
