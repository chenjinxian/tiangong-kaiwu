/**
 * Executable reference model for ADR-MAP-05 sketch interaction (MAP-I22).
 *
 * Tooling only. It composes the existing synthetic sketch-domain reference
 * model (SketchDocument/solveSketch/acceptDimensionAsDriven) and adds:
 *   - an incremental drag session (warm start, dragged-set, per-frame zero
 *     writes, mouse-up commit as exactly one undo group, cancel/deadline);
 *   - over-constraint diagnosis with accept-as-driven and real conflict ranks;
 *   - inference with one-time provenance that round-trips through cold open;
 *   - persisted constraint bindings that never nearest-point rebind.
 *
 * No real solver, libslvs, rope/TrueForm solver, network, clock, randomness, or
 * npm dependency is used.
 */

import {
  SketchDocument,
  SketchIdentityService,
  acceptDimensionAsDriven,
  bindingDigest,
  bindingEntityRef,
  bindingTuple,
  bindingVertexRef,
  createSketchOutput,
  point,
  quantity,
  resolveConstraintBindings,
  solveSketch,
} from "./sketch-domain.mjs";

const clone = (value) => JSON.parse(JSON.stringify(value));

export class InteractionError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "InteractionError";
    this.code = code;
    Object.assign(this, details);
  }
}

/* ------------------------------------------------------------------------- */
/* Undo journal and position helpers                                         */
/* ------------------------------------------------------------------------- */

export class InteractionUndoJournal {
  constructor() {
    this.groups = [];
  }

  push(group) {
    const record = clone(group);
    this.groups.push(record);
    return record;
  }

  undo() {
    if (this.groups.length === 0) return null;
    return this.groups.pop();
  }

  get size() {
    return this.groups.length;
  }
}

export function collectVertexPositions(sketch) {
  const positions = {};
  for (const vertex of sketch.vertices()) positions[vertex.id] = clone(vertex.position);
  return positions;
}

export function applySolvedPositions(sketch, positions) {
  const applied = [];
  const skipped = [];
  for (const [vertexId, position] of Object.entries(positions ?? {})) {
    const result = sketch.moveVertex(vertexId, position);
    if (result.status === "ok") applied.push(vertexId);
    else skipped.push({ vertexId, reason: result.diagnostics?.[0]?.code ?? "immutable-or-missing" });
  }
  return { applied, skipped };
}

export function orientationSignature(result) {
  const entities = result?.solved?.entities ?? [];
  const line = entities.find((entity) => entity.kind === "line");
  if (!line) return null;
  const dx = line.spec.end.x - line.spec.start.x;
  const dy = line.spec.end.y - line.spec.start.y;
  return {
    xSign: Math.sign(dx),
    ySign: Math.sign(dy),
    length: Math.hypot(dx, dy),
    start: clone(line.spec.start),
    end: clone(line.spec.end),
  };
}

/* ------------------------------------------------------------------------- */
/* Incremental drag solve session                                            */
/* ------------------------------------------------------------------------- */

export class DragSolveSession {
  constructor(sketch, {
    journal = new InteractionUndoJournal(),
    incremental = true,
    capabilities = { incremental: true },
    seed = 4242,
    maxIterations = 24,
  } = {}) {
    if (!(sketch instanceof SketchDocument)) throw new TypeError("a SketchDocument is required");
    this.sketch = sketch;
    this.journal = journal;
    this.incremental = incremental === true && capabilities?.incremental !== false;
    this.seed = seed;
    this.maxIterations = maxIterations;
    this.opened = false;
    this.committed = false;
    this.cancelled = false;
    this.draggedSet = [];
    this.initialParams = null;
    this.baseline = null;
    this.workingState = null;
    this.frames = [];
    this.lastResult = null;
    this.lastOrientation = null;
  }

  begin({ vertexId } = {}) {
    if (!this.incremental) {
      throw new InteractionError(
        "no-incremental-drag",
        "drag requires an incremental solve session; full-table overwrite is not accepted",
        { status: "fail-closed" },
      );
    }
    if (this.opened) throw new InteractionError("drag-already-open", "this drag session is already open");
    if (!this.sketch.findVertex(vertexId)) {
      throw new InteractionError("missing-drag-vertex", `unknown drag vertex ${vertexId}`, {
        status: "fail-closed",
        vertexId,
      });
    }
    this.opened = true;
    this.draggedSet = [vertexId];
    this.baseline = this.sketch.serialize();
    this.initialParams = collectVertexPositions(this.sketch);
    this.workingState = this.baseline;
    return {
      status: "opened",
      vertexId,
      draggedSet: [...this.draggedSet],
      initialParams: clone(this.initialParams),
      frameIndex: 0,
      writes: 0,
    };
  }

  frame(position, options = {}) {
    if (!this.opened) {
      throw new InteractionError(
        "drag-session-not-open",
        "dragging without an opened incremental session is rejected",
        { status: "fail-closed" },
      );
    }
    if (this.committed || this.cancelled) {
      throw new InteractionError("drag-session-closed", "the drag session is already closed");
    }
    const frameIndex = this.frames.length;
    const warmStart = frameIndex > 0;
    const working = SketchDocument.deserialize(clone(this.workingState));
    if (warmStart && this.lastResult?.validity?.valid === true) {
      applySolvedPositions(working, this.lastResult.solved.vertexPositions);
    }
    const move = working.moveVertex(this.draggedSet[0], point(position.x, position.y));
    if (move.status !== "ok") {
      throw new InteractionError("drag-move-failed", "drag position could not be applied to the working copy", {
        status: "fail-closed",
        diagnostics: move.diagnostics,
      });
    }

    const result = solveSketch(working, {
      drag: { vertexId: this.draggedSet[0], position: point(position.x, position.y) },
      seed: this.seed,
      maxIterations: this.maxIterations,
      ...options,
    });
    const valid = result.validity?.valid === true;
    const orientation = orientationSignature(result);
    const record = {
      frameIndex,
      position: clone(position),
      warmStart,
      status: result.status,
      valid,
      iterations: result.iterations,
      residualMax: result.residualMax,
      solverId: result.solverId,
      solverVersion: result.solverVersion,
      seed: result.seed,
      draggedSet: [...this.draggedSet],
      orientation,
      writes: 0,
    };
    this.frames.push(record);
    this.lastResult = result;
    if (valid) {
      this.lastOrientation = orientation;
      this.workingState = working.serialize();
    }
    return {
      status: result.status,
      valid,
      warmStart,
      frameIndex,
      iterations: result.iterations,
      residualMax: result.residualMax,
      orientation,
      writes: 0,
      result,
    };
  }

  commit() {
    if (!this.opened) {
      throw new InteractionError("drag-session-not-open", "cannot commit a drag that was never opened", {
        status: "fail-closed",
      });
    }
    if (this.committed || this.cancelled) {
      throw new InteractionError("drag-session-closed", "the drag session is already closed");
    }
    if (!this.lastResult || this.lastResult.validity?.valid !== true) {
      throw new InteractionError(
        "drag-not-solved",
        "mouse-up cannot commit a failed or over-constrained drag frame",
        { status: "fail-closed", lastStatus: this.lastResult?.status ?? "no-frame" },
      );
    }
    const designHashBefore = this.sketch.designHash();
    const beforeState = this.sketch.serialize();
    const applied = applySolvedPositions(this.sketch, this.lastResult.solved.vertexPositions);
    const designHashAfter = this.sketch.designHash();
    const group = this.journal.push({
      kind: "drag",
      vertexId: this.draggedSet[0],
      draggedSet: [...this.draggedSet],
      frames: this.frames.length,
      designHashBefore,
      designHashAfter,
      before: beforeState,
      after: this.sketch.serialize(),
      solver: {
        solverId: this.lastResult.solverId,
        solverVersion: this.lastResult.solverVersion,
        seed: this.lastResult.seed,
      },
    });
    this.committed = true;
    return {
      status: "committed",
      committed: true,
      undoGroups: 1,
      journalSize: this.journal.size,
      frames: this.frames.length,
      appliedVertices: applied.applied.length,
      skippedVertices: applied.skipped,
      designHashBefore,
      designHashAfter,
      groupId: `drag-group-${this.journal.size}`,
      writes: 1,
      group,
    };
  }

  cancel() {
    if (!this.opened) {
      throw new InteractionError("drag-session-not-open", "cannot cancel a drag that was never opened");
    }
    if (this.committed) {
      throw new InteractionError("drag-session-closed", "a committed drag cannot be cancelled");
    }
    this.cancelled = true;
    return {
      status: "cancelled",
      committed: false,
      undoGroups: 0,
      journalSize: this.journal.size,
      frames: this.frames.length,
      designHash: this.sketch.designHash(),
      writes: 0,
    };
  }

  undoLastCommit() {
    const group = this.journal.undo();
    if (!group) {
      throw new InteractionError("nothing-to-undo", "the interaction journal is empty");
    }
    const restored = SketchDocument.deserialize(clone(group.before));
    return { undone: true, groupId: group.groupId ?? null, restoredSketch: restored };
  }
}

/* ------------------------------------------------------------------------- */
/* Diagnosis and accept-as-driven                                            */
/* ------------------------------------------------------------------------- */

export class SketchDiagnosisService {
  constructor(sketch) {
    if (!(sketch instanceof SketchDocument)) throw new TypeError("a SketchDocument is required");
    this.sketch = sketch;
  }

  diagnose(options = {}) {
    const result = solveSketch(this.sketch, options);
    return {
      status: result.status,
      ok: result.ok,
      dof: result.dof,
      validity: clone(result.validity),
      residualMax: result.residualMax,
      iterations: result.iterations,
      failedConstraintIds: [...result.failedConstraintIds],
      redundantConstraintIds: [...result.redundantConstraintIds],
      conflictRank: clone(result.conflictRank),
      acceptedAsDrivenIds: [...result.acceptedAsDrivenIds],
      diagnostics: clone(result.diagnostics),
      result,
    };
  }

  acceptAsDriven(constraintId) {
    return acceptDimensionAsDriven(this.sketch, constraintId);
  }
}

/* ------------------------------------------------------------------------- */
/* One-time inference with persistent provenance                             */
/* ------------------------------------------------------------------------- */

export class InferenceEngine {
  static keyFor(entityId, inference = "horizontal") {
    return `inference:${inference}:${entityId}`;
  }

  constructor({ lengthTolerance = 1e-6, enabled = true } = {}) {
    this.lengthTolerance = lengthTolerance;
    this.enabled = enabled;
    this.ledger = new Map();
    this.ambiguous = new Set();
    this.suppressed = new Set();
  }

  rehydrate(sketch) {
    this.ledger.clear();
    this.ambiguous.clear();
    const seen = new Set();
    for (const constraint of sketch.constraints()) {
      const provenance = constraint.inferenceProvenance;
      if (!provenance || typeof provenance.key !== "string") continue;
      if (seen.has(provenance.key)) {
        // Duplicate provenance is not resolved by "last one wins": the key is
        // ambiguous and must fail closed until the duplication is repaired.
        this.ambiguous.add(provenance.key);
        this.ledger.delete(provenance.key);
        continue;
      }
      seen.add(provenance.key);
      this.ledger.set(provenance.key, {
        constraintId: constraint.id,
        provenance: clone(provenance),
      });
    }
    return { status: "ok", entries: this.ledger.size, ambiguous: [...this.ambiguous].sort() };
  }

  suppress(key) {
    this.suppressed.add(String(key));
    return { status: "suppressed", key: String(key) };
  }

  unsuppress(key) {
    this.suppressed.delete(String(key));
    return { status: "unsuppressed", key: String(key) };
  }

  inferHorizontal(sketch, entityId, {
    groupId = "group-inference-1",
    sourceOpId = "op-inference-1",
  } = {}) {
    if (!this.enabled) return { status: "disabled", constraintId: null, inferred: false };
    const entity = sketch.getEntity(entityId);
    if (!entity || entity.kind !== "line") {
      return { status: "none", reason: "not-a-line", constraintId: null, inferred: false };
    }
    const length = Math.hypot(
      entity.spec.end.x - entity.spec.start.x,
      entity.spec.end.y - entity.spec.start.y,
    );
    if (!(length > 0)) return { status: "none", reason: "degenerate-line", constraintId: null };
    const dy = Math.abs(entity.spec.end.y - entity.spec.start.y);
    const tolerance = this.lengthTolerance * Math.max(1, length);
    if (dy > tolerance) {
      return {
        status: "none",
        reason: "outside-tolerance",
        constraintId: null,
        observedDy: dy,
        tolerance,
      };
    }
    const key = InferenceEngine.keyFor(entityId);
    if (this.ambiguous.has(key)) {
      return {
        status: "fail-closed",
        key,
        constraintId: null,
        inferred: false,
        diagnostics: [{
          code: "inference-provenance-ambiguous",
          message: "multiple persisted inferences claim the same key; no constraint is selected",
        }],
      };
    }
    if (this.suppressed.has(key)) {
      return { status: "suppressed", key, constraintId: null, inferred: false };
    }
    const existing = this.ledger.get(key);
    if (existing) {
      return {
        status: "existing",
        key,
        constraintId: existing.constraintId,
        provenance: clone(existing.provenance),
        inferred: false,
      };
    }

    // A constructor-origin equivalent without matching provenance is legacy or
    // tampered data. Re-guessing it would silently create a duplicate or invent
    // provenance, so fail closed instead.
    const equivalents = sketch.constraints().filter((candidate) =>
      candidate.kind === "horizontal"
      && candidate.origin === "constructor"
      && (candidate.bindings ?? []).some((binding) =>
        binding?.ref?.kind === "entity" && binding.ref.id === entityId));
    if (equivalents.length > 1) {
      return {
        status: "fail-closed",
        key,
        constraintId: null,
        inferred: false,
        diagnostics: [{
          code: "inference-provenance-ambiguous",
          message: "multiple constructor-origin equivalents exist; inference does not pick one",
          constraintIds: equivalents.map((constraint) => constraint.id),
        }],
      };
    }
    if (equivalents.length === 1) {
      const [equivalent] = equivalents;
      const provenance = equivalent.inferenceProvenance;
      if (!provenance || typeof provenance.key !== "string") {
        return {
          status: "fail-closed",
          key,
          constraintId: null,
          inferred: false,
          diagnostics: [{
            code: "inference-provenance-missing",
            message: "constructor-origin constraint has no provenance; refusing to re-guess it",
            constraintId: equivalent.id,
          }],
        };
      }
      if (provenance.key !== key) {
        return {
          status: "fail-closed",
          key,
          constraintId: null,
          inferred: false,
          diagnostics: [{
            code: "inference-provenance-mismatch",
            message: "persisted inference provenance does not match this entity",
            constraintId: equivalent.id,
            persistedKey: provenance.key,
          }],
        };
      }
      this.ledger.set(key, { constraintId: equivalent.id, provenance: clone(provenance) });
      return {
        status: "existing",
        key,
        constraintId: equivalent.id,
        provenance: clone(provenance),
        inferred: false,
      };
    }

    const added = sketch.addConstraint(
      "horizontal",
      [bindingEntityRef(entityId, "line")],
      { origin: "constructor", name: "inferred-horizontal" },
    );
    if (added.status !== "ok") {
      return { status: "fail-closed", diagnostics: clone(added.diagnostics), constraintId: null };
    }
    const provenance = {
      origin: "constructor",
      inference: "horizontal",
      key,
      groupId,
      sourceOpId,
      lengthTolerance: this.lengthTolerance,
      observedDy: dy,
      reason: "within-tolerance-at-creation",
    };
    added.constraint.inferenceProvenance = clone(provenance);
    this.ledger.set(key, { constraintId: added.constraint.id, provenance });
    return {
      status: "inferred",
      key,
      constraintId: added.constraint.id,
      provenance: clone(provenance),
      inferred: true,
    };
  }
}

/* ------------------------------------------------------------------------- */
/* Binding helpers                                                           */
/* ------------------------------------------------------------------------- */

export function bindingState(constraint) {
  return {
    tuple: bindingTuple(constraint),
    digest: bindingDigest(constraint),
    serialized: JSON.stringify(bindingTuple(constraint)),
  };
}

export function resolveBindings(sketch, constraint) {
  return resolveConstraintBindings(sketch.world(), constraint);
}

export function solveOutput(sketch, options = {}) {
  const result = solveSketch(sketch, options);
  const output = createSketchOutput(sketch, result);
  return { result, output };
}

export { SketchDocument, SketchIdentityService, bindingEntityRef, bindingVertexRef, point, quantity };
