/**
 * Executable reference model for ADR-MAP-01/07/08 Feature -> GeometryOp layering.
 *
 * Tooling only. The kernel is synthetic (in-memory body records), and the
 * "kernel guard" is a deliberate runtime trap proving that feature evaluators
 * reach geometry only through registered ops executed by GeometryContext.
 * No real kernel, briefcase, modeling service, network, npm dependency, clock,
 * or randomness is used.
 *
 * Contract anchors:
 *   - FeatureDefinition/Instance composes 1..N registered GeometryOps.
 *   - OpResult: done | partial | failed with created/modified/consumed/
 *     producedPorts/receipts/diagnostics and per-entity provenance.
 *   - partial is non-persistent by default; only an explicit savepoint commit
 *     retains it, marked partial/faulted and blocking downstream consumption.
 *   - direct edit is a direct feature record in the same ordered history.
 *   - feature evaluators cannot call the kernel directly.
 */

import { createHash } from "node:crypto";

const clone = (value) => structuredClone(value);
const refKey = (ref) => `${ref.kind}:${ref.id}`;

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export class OpError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "OpError";
    this.code = code;
    Object.assign(this, details);
  }
}

export const OP_RESULT_STATUSES = Object.freeze(["done", "partial", "failed"]);
export const PARAMETRIC_CHANNEL = "LubanFeatureRpcInterface.FeatureOp";
export const DIRECT_EDIT_CHANNEL = "EditTools.startCommand";
export const DIRECT_EDIT_IPCS = Object.freeze(["basicManipulationIpc", "solidModelingIpc"]);

function normalizeRefs(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new OpError("invalid-op-result", "op result refs must be an array");
  return list.map((ref) => {
    if (!ref || typeof ref.kind !== "string" || typeof ref.id !== "string") {
      throw new OpError("invalid-op-result", "op result ref requires kind and id");
    }
    return { kind: ref.kind, id: ref.id };
  });
}

function normalizePorts(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new OpError("invalid-op-result", "producedPorts must be an array");
  return list.map((port) => {
    if (!port || typeof port.portId !== "string" || typeof port.outputRevision !== "string") {
      throw new OpError("invalid-op-result", "produced port requires portId and outputRevision");
    }
    return clone(port);
  });
}

/* ------------------------------------------------------------------------- */
/* Synthetic kernel + direct-call guard                                      */
/* ------------------------------------------------------------------------- */

export class KernelGuard {
  constructor() {
    this.activeOpId = null;
    this.calls = [];
    this.directCalls = 0;
    this.bodies = new Map();
  }

  apply(opType, payload = {}) {
    if (this.activeOpId === null) {
      this.directCalls += 1;
      this.calls.push({ opId: null, opType, direct: true, payload: clone(payload) });
      throw new OpError(
        "direct-kernel-call",
        `kernel operation ${opType} was invoked outside a registered GeometryOp`,
        { opType },
      );
    }
    this.calls.push({ opId: this.activeOpId, opType, direct: false, payload: clone(payload) });

    if (opType === "create-body") {
      const { bodyId, kind, faces = [] } = payload;
      if (typeof bodyId !== "string" || typeof kind !== "string") {
        throw new OpError("kernel-invalid-input", "create-body requires bodyId and kind");
      }
      if (this.bodies.has(bodyId)) {
        throw new OpError("kernel-duplicate-body", `body already exists: ${bodyId}`, { bodyId });
      }
      this.bodies.set(bodyId, {
        bodyId,
        kind,
        revision: 1,
        state: "active",
        faces: faces.map((faceId) => ({ faceId, offset: 0 })),
      });
      return { bodyId, kind, revision: 1 };
    }

    const body = this.bodies.get(payload.bodyId);
    if (!body) {
      throw new OpError("kernel-missing-body", `unknown kernel body: ${payload.bodyId}`, {
        bodyId: payload.bodyId,
      });
    }
    if (body.state !== "active") {
      throw new OpError("kernel-inactive-body", `body ${payload.bodyId} is ${body.state}`, {
        bodyId: payload.bodyId,
      });
    }

    if (opType === "modify-faces") {
      body.revision += 1;
      for (const faceId of payload.faceIds ?? []) {
        const face = body.faces.find((entry) => entry.faceId === faceId);
        if (face) face.offset += Number(payload.offset ?? 1);
      }
      return { bodyId: body.bodyId, revision: body.revision };
    }
    if (opType === "consume-body") {
      body.state = "consumed";
      body.revision += 1;
      return { bodyId: body.bodyId, state: "consumed", revision: body.revision };
    }
    throw new OpError("kernel-unsupported-operation", `unsupported kernel op: ${opType}`, { opType });
  }

  body(bodyId) {
    const body = this.bodies.get(bodyId);
    return body ? clone(body) : null;
  }

  snapshot() {
    return clone({ bodies: [...this.bodies.entries()] });
  }

  restore(snapshot) {
    this.bodies = new Map(snapshot.bodies);
  }
}

/* ------------------------------------------------------------------------- */
/* Op registry (single source for op definitions)                            */
/* ------------------------------------------------------------------------- */

export class OpRegistry {
  constructor() {
    this._defs = new Map();
    this._consumers = new Map();
    this._registrations = [];
  }

  register(definition) {
    if (!definition || typeof definition.opType !== "string" || definition.opType.length === 0) {
      throw new OpError("invalid-op-definition", "opType is required");
    }
    if (!Number.isSafeInteger(definition.opVersion) || definition.opVersion < 1) {
      throw new OpError("invalid-op-definition", "opVersion must be a positive integer");
    }
    if (typeof definition.handler !== "function") {
      throw new OpError("invalid-op-definition", "op handler is required");
    }
    const key = `${definition.opType}@${definition.opVersion}`;
    if (this._defs.has(key)) {
      throw new OpError("duplicate-op-definition", `op already registered: ${key}`, { key });
    }
    const frozen = Object.freeze({
      opType: definition.opType,
      opVersion: definition.opVersion,
      outputKinds: Object.freeze([...(definition.outputKinds ?? [])]),
      capability: clone(definition.capability ?? {}),
      handler: definition.handler,
    });
    this._defs.set(key, frozen);
    this._registrations.push(key);
    return frozen;
  }

  resolve(opType, opVersion) {
    if (typeof opType !== "string" || !Number.isSafeInteger(opVersion)) {
      throw new OpError("invalid-op-reference", "op reference requires opType and integer opVersion");
    }
    const key = `${opType}@${opVersion}`;
    const definition = this._defs.get(key);
    if (!definition) {
      throw new OpError("unknown-op", `unregistered op: ${key}`, { opType, opVersion, key });
    }
    return definition;
  }

  noteConsumer(opType, opVersion, interfaceId) {
    const key = `${opType}@${opVersion}`;
    this.resolve(opType, opVersion);
    if (!this._consumers.has(key)) this._consumers.set(key, new Set());
    this._consumers.get(key).add(String(interfaceId));
  }

  consumersOf(opType, opVersion) {
    return [...(this._consumers.get(`${opType}@${opVersion}`) ?? new Set())].sort();
  }

  registrations() {
    return [...this._registrations];
  }

  get size() {
    return this._defs.size;
  }
}

/* ------------------------------------------------------------------------- */
/* Ordered history                                                           */
/* ------------------------------------------------------------------------- */

export class OrderedHistory {
  constructor() {
    this.rows = [];
    this.groups = [];
    this._rowSeq = 0;
  }

  append(row) {
    this._rowSeq += 1;
    const record = {
      ...clone(row),
      rowId: row.rowId ?? `row-${this._rowSeq}`,
      historyPosition: this.rows.length + 1,
      status: row.status ?? "active",
      undone: false,
    };
    this.rows.push(record);
    return clone(record);
  }

  commitGroup({ rowId, snapshot, kind, groupId }) {
    this.groups.push({
      groupId: groupId ?? `group-${this.groups.length + 1}`,
      rowIds: [rowId],
      snapshot: clone(snapshot),
      kind,
      undone: false,
    });
    return this.groups[this.groups.length - 1];
  }

  activeRows() {
    return this.rows.filter((row) => row.undone !== true && row.status !== "undone").map(clone);
  }

  undoLast(context) {
    const group = [...this.groups].reverse().find((entry) => entry.undone !== true);
    if (!group) {
      throw new OpError("nothing-to-undo", "no undo group is available");
    }
    context.restore(group.snapshot);
    group.undone = true;
    for (const rowId of group.rowIds) {
      const row = this.rows.find((entry) => entry.rowId === rowId);
      if (row) {
        row.undone = true;
        row.status = "undone";
      }
    }
    return { undone: true, groupId: group.groupId, rowIds: [...group.rowIds] };
  }
}

/* ------------------------------------------------------------------------- */
/* GeometryContext                                                           */
/* ------------------------------------------------------------------------- */

export class GeometryContext {
  constructor({ registry, kernel = new KernelGuard(), documentId = "op-harness-document" } = {}) {
    if (!(registry instanceof OpRegistry)) throw new TypeError("registry is required");
    this.registry = registry;
    this.kernel = kernel;
    this.documentId = documentId;
    this.entities = new Map();
    this.provenance = [];
    this.opResults = [];
    this.history = new OrderedHistory();
    this._opSeq = 0;
    this._featureSeq = 0;
  }

  savepoint() {
    return clone({
      entities: [...this.entities.entries()],
      kernel: this.kernel.snapshot(),
      provenanceLength: this.provenance.length,
    });
  }

  restore(snapshot) {
    this.entities = new Map(snapshot.entities);
    this.kernel.restore(snapshot.kernel);
    // Savepoints roll provenance back with the geometry they describe; the
    // op-result log itself remains as a diagnostic record.
    this.provenance.length = snapshot.provenanceLength ?? this.provenance.length;
  }

  nextFeatureId() {
    this._featureSeq += 1;
    return `feature-${this._featureSeq}`;
  }

  _applyOpResult(opResult) {
    const change = opResult.status === "partial" ? "partial/faulted" : "done";
    for (const ref of opResult.created) {
      const key = refKey(ref);
      if (this.entities.has(key) && this.entities.get(key).state === "active") {
        throw new OpError("duplicate-entity", `created entity already exists: ${key}`, { ref });
      }
      this.entities.set(key, { ref, state: "active" });
      this.provenance.push({
        ref,
        change: "created",
        status: change,
        opId: opResult.opId,
        featureId: opResult.featureId,
        outputRevision: opResult.outputRevision,
      });
    }
    for (const ref of opResult.modified) {
      const key = refKey(ref);
      const existing = this.entities.get(key);
      if (!existing || existing.state !== "active") {
        throw new OpError("missing-entity", `modified entity is not active: ${key}`, { ref });
      }
      this.provenance.push({
        ref,
        change: "modified",
        status: change,
        opId: opResult.opId,
        featureId: opResult.featureId,
        outputRevision: opResult.outputRevision,
      });
    }
    for (const ref of opResult.consumed) {
      const key = refKey(ref);
      const existing = this.entities.get(key);
      if (!existing || existing.state !== "active") {
        throw new OpError("missing-entity", `consumed entity is not active: ${key}`, { ref });
      }
      existing.state = "consumed";
      // Consuming an entity retires the outputs of the op that created it: a
      // consumed body-set can never be read as a current output.
      for (const prior of this.opResults) {
        if (prior.created.some((created) => refKey(created) === key)) {
          prior.validOutput = false;
          prior.downstreamBlocked = true;
        }
      }
      this.provenance.push({
        ref,
        change: "consumed",
        status: change,
        opId: opResult.opId,
        featureId: opResult.featureId,
        outputRevision: opResult.outputRevision,
      });
    }
  }

  invoke({
    opType,
    opVersion,
    args = {},
    opId,
    featureId,
    outputRevision,
    commitPartial = false,
  }) {
    const definition = this.registry.resolve(opType, opVersion);

    this._opSeq += 1;
    const resolvedOpId = opId ?? `op-${String(this._opSeq).padStart(4, "0")}`;
    const savepoint = this.savepoint();
    this.kernel.activeOpId = resolvedOpId;

    let raw;
    try {
      raw = definition.handler({ args: clone(args), kernel: this.kernel });
    } catch (error) {
      this.restore(savepoint);
      throw error instanceof OpError
        ? error
        : new OpError("op-handler-error", error?.message ?? String(error));
    } finally {
      this.kernel.activeOpId = null;
    }

    const status = raw?.status ?? "done";
    if (!OP_RESULT_STATUSES.includes(status)) {
      this.restore(savepoint);
      throw new OpError("invalid-op-status", `unknown op status: ${status}`);
    }

    const opResult = {
      opId: resolvedOpId,
      opType,
      opVersion,
      featureId: featureId ?? null,
      status,
      created: normalizeRefs(raw.created),
      modified: normalizeRefs(raw.modified),
      consumed: normalizeRefs(raw.consumed),
      producedPorts: normalizePorts(raw.producedPorts),
      receipts: clone(raw.receipts ?? []),
      diagnostics: clone(raw.diagnostics ?? []),
      outputRevision: outputRevision ?? raw.outputRevision ?? `${featureId ?? resolvedOpId}:rev1`,
      persisted: false,
      savepoint: "uncommitted",
      validOutput: false,
      downstreamBlocked: false,
    };

    if (status === "done") {
      this._applyOpResult(opResult);
      opResult.persisted = true;
      opResult.savepoint = "committed";
      opResult.validOutput = true;
    } else if (status === "partial") {
      if (commitPartial === true) {
        this._applyOpResult(opResult);
        opResult.persisted = true;
        opResult.savepoint = "committed-partial";
        opResult.validOutput = false;
        opResult.downstreamBlocked = true;
        opResult.diagnostics.push({
          code: "partial-marked-persisted",
          message: "partial result retained by explicit savepoint commit; downstream blocked",
        });
      } else {
        this.restore(savepoint);
        opResult.persisted = false;
        opResult.savepoint = "rolled-back";
        opResult.validOutput = false;
        opResult.diagnostics.push({
          code: "partial-not-persisted",
          message: "partial result without explicit savepoint commit was discarded",
        });
      }
    } else {
      this.restore(savepoint);
      opResult.persisted = false;
      opResult.savepoint = "rolled-back";
      opResult.validOutput = false;
      opResult.diagnostics.push({
        code: "op-failed",
        message: `${opType}@${opVersion} failed; savepoint rolled back`,
      });
    }

    this.opResults.push(opResult);
    return opResult;
  }

  isOutputConsumable({ featureId, portId, outputRevision }) {
    return this.opResults.some((result) =>
      result.featureId === featureId
      && result.persisted === true
      && result.validOutput === true
      && result.downstreamBlocked !== true
      && result.producedPorts.some((port) =>
        port.portId === portId
        && (outputRevision === undefined || port.outputRevision === outputRevision)));
  }

  provenanceFor(ref) {
    const key = refKey(ref);
    return this.provenance.filter((entry) => refKey(entry.ref) === key);
  }

  consumableOutputs() {
    const outputs = [];
    for (const result of this.opResults) {
      if (!result.persisted || !result.validOutput || result.downstreamBlocked) continue;
      for (const port of result.producedPorts) {
        outputs.push({
          featureId: result.featureId,
          opId: result.opId,
          portId: port.portId,
          outputRevision: port.outputRevision,
          kind: port.kind ?? null,
          bodySetId: port.bodySetId ?? null,
        });
      }
    }
    return outputs;
  }
}

/* ------------------------------------------------------------------------- */
/* Feature definitions and evaluation                                        */
/* ------------------------------------------------------------------------- */

export function defineFeature({
  interfaceId,
  family = "F1",
  version = { paramsVersion: 1, definitionVersion: 1 },
  steps = [],
  evaluator = null,
}) {
  if (typeof interfaceId !== "string" || interfaceId.length === 0) {
    throw new TypeError("feature interfaceId is required");
  }
  if ((!Array.isArray(steps) || steps.length === 0) && typeof evaluator !== "function") {
    throw new TypeError("feature requires at least one step or an evaluator");
  }
  return Object.freeze({
    interfaceId,
    family,
    version: clone(version),
    steps: Object.freeze(steps.map((step) => Object.freeze({ ...step }))),
    evaluator,
    direct: false,
  });
}

export function defineDirectEditFeature({
  interfaceId,
  editKind,
  version = { paramsVersion: 1, definitionVersion: 1 },
  steps,
  evaluator = null,
}) {
  if (typeof editKind !== "string" || editKind.length === 0) {
    throw new TypeError("direct edit editKind is required");
  }
  const definition = defineFeature({ interfaceId, family: "F2", version, steps, evaluator });
  return Object.freeze({ ...definition, direct: true, editKind });
}

function stepInputs(step, params) {
  if (typeof step.inputs !== "function") return [];
  const refs = step.inputs(params);
  if (!Array.isArray(refs)) throw new OpError("invalid-feature-step", "step inputs must be an array");
  return refs;
}

function validateChannel(definition, options) {
  if (definition.direct === true) {
    if (options.channel !== DIRECT_EDIT_CHANNEL) {
      throw new OpError(
        "direct-edit-bypass",
        "direct edit must enter through EditTools.startCommand",
        { expectedChannel: DIRECT_EDIT_CHANNEL, actualChannel: options.channel ?? null },
      );
    }
    if (!DIRECT_EDIT_IPCS.includes(options.ipc)) {
      throw new OpError(
        "direct-edit-ipc-bypass",
        "direct edit must use a standard manipulation IPC",
        { allowedIpc: [...DIRECT_EDIT_IPCS], actualIpc: options.ipc ?? null },
      );
    }
    return;
  }
  if (options.channel !== PARAMETRIC_CHANNEL) {
    throw new OpError(
      "feature-channel-bypass",
      "parametric feature must enter through the LubanFeatureRpcInterface FeatureOp envelope",
      { expectedChannel: PARAMETRIC_CHANNEL, actualChannel: options.channel ?? null },
    );
  }
}

export function evaluateFeature(context, definition, instance = {}, options = {}) {
  const featureId = instance.featureId ?? context.nextFeatureId();
  const params = clone(instance.params ?? {});
  const channel = options.channel ?? (definition.direct ? null : PARAMETRIC_CHANNEL);
  const ipc = options.ipc;
  const before = context.savepoint();
  const opResults = [];

  try {
    validateChannel(definition, { channel, ipc });

    for (const step of definition.steps) {
      context.registry.noteConsumer(step.opType, step.opVersion, definition.interfaceId);
    }

    if (typeof definition.evaluator === "function") {
      definition.evaluator({
        featureId,
        params,
        op: (opType, opVersion, args = {}, extra = {}) => {
          const result = context.invoke({
            opType,
            opVersion,
            args,
            opId: extra.opId,
            featureId,
            outputRevision: extra.outputRevision,
            commitPartial: options.commitPartial === true,
          });
          opResults.push(result);
          return result;
        },
      });
    } else {
      for (const step of definition.steps) {
        for (const input of stepInputs(step, params)) {
          if (!context.isOutputConsumable(input)) {
            throw new OpError(
              "downstream-blocked",
              `step ${step.stepId} cannot consume a non-valid output`,
              { input },
            );
          }
        }
        const args = typeof step.build === "function" ? step.build(clone(params), { opResults: clone(opResults) }) : {};
        const result = context.invoke({
          opType: step.opType,
          opVersion: step.opVersion,
          args,
          opId: `${featureId}:${step.stepId}`,
          featureId,
          outputRevision: args.outputRevision ?? `${featureId}:${step.stepId}:rev1`,
          commitPartial: options.commitPartial === true,
        });
        opResults.push(result);
        if (result.status === "failed") {
          throw new OpError("feature-op-failed", `feature ${featureId} op ${step.stepId} failed`, {
            opId: result.opId,
          });
        }
        if (result.status === "partial" && result.persisted !== true) {
          throw new OpError("feature-partial-discarded", `feature ${featureId} produced a non-persistent partial`);
        }
      }
    }

    const partialCommitted = opResults.some((result) => result.status === "partial" && result.persisted === true);
    const outputs = partialCommitted
      ? []
      : opResults.flatMap((result) => result.persisted && result.validOutput
        ? result.producedPorts.map((port) => ({
          featureId,
          opId: result.opId,
          portId: port.portId,
          outputRevision: port.outputRevision,
          kind: port.kind ?? null,
          bodySetId: port.bodySetId ?? null,
        }))
        : []);

    const record = context.history.append({
      featureId,
      interfaceId: definition.interfaceId,
      kind: definition.direct === true ? "direct-edit" : "feature",
      direct: definition.direct === true,
      editKind: definition.editKind ?? null,
      params,
      status: partialCommitted ? "faulted" : "active",
      validOutput: !partialCommitted,
      outputs: clone(outputs),
      opIds: opResults.map((result) => result.opId),
      channel,
      ipc: ipc ?? null,
    });
    context.history.commitGroup({
      rowId: record.rowId,
      snapshot: before,
      kind: definition.direct === true ? "direct-edit" : "feature",
      groupId: options.groupId,
    });

    return {
      status: partialCommitted ? "partial" : "ok",
      featureId,
      interfaceId: definition.interfaceId,
      historyRow: record,
      opResults,
      outputs,
      provenance: context.provenance.filter((entry) => entry.featureId === featureId),
      diagnostics: partialCommitted
        ? [{ code: "feature-partial-persisted", message: "feature output retained as partial and blocked for downstream" }]
        : [],
      restored: false,
    };
  } catch (error) {
    context.restore(before);
    const opError = error instanceof OpError
      ? error
      : new OpError("feature-evaluation-error", error?.message ?? String(error));
    return {
      status: "faulted",
      featureId,
      interfaceId: definition.interfaceId,
      historyRow: null,
      opResults,
      outputs: [],
      provenance: context.provenance.filter((entry) => entry.featureId === featureId),
      diagnostics: [{
        code: opError.code,
        message: opError.message,
        ...(opError.opType === undefined ? {} : { opType: opError.opType }),
      }],
      restored: true,
    };
  }
}

/* ------------------------------------------------------------------------- */
/* Synthetic op library and feature catalog                                  */
/* ------------------------------------------------------------------------- */

function createPrismHandler({ args, kernel }) {
  const bodyId = args.bodyId;
  const kind = args.kind ?? "solid";
  const faces = args.faces ?? ["face-1"];
  kernel.apply("create-body", { bodyId, kind, faces });
  const outputRevision = args.outputRevision ?? "rev-1";
  return {
    status: "done",
    created: [
      { kind: "body", id: bodyId },
      ...faces.map((faceId) => ({ kind: "face", id: `${bodyId}:${faceId}` })),
    ],
    producedPorts: [{
      portId: "body",
      kind,
      bodySetId: args.bodySetId ?? `body-set-${bodyId}`,
      outputRevision,
    }],
    receipts: [{ receiptId: `kernel:${bodyId}:create`, kind: "geometry" }],
  };
}

function modifyFacesHandler({ args, kernel }) {
  const faceIds = args.faceIds ?? ["face-1"];
  kernel.apply("modify-faces", {
    bodyId: args.bodyId,
    faceIds,
    offset: args.offset ?? args.radius ?? 1,
  });
  return {
    status: "done",
    modified: [
      { kind: "body", id: args.bodyId },
      ...faceIds.map((faceId) => ({ kind: "face", id: `${args.bodyId}:${faceId}` })),
    ],
    producedPorts: [{
      portId: "body",
      kind: args.kind ?? "solid",
      bodySetId: `body-set-${args.bodyId}`,
      outputRevision: args.outputRevision ?? "rev-1",
    }],
    receipts: [{ receiptId: `kernel:${args.bodyId}:modify`, kind: "geometry" }],
  };
}

function booleanSubtractHandler({ args, kernel }) {
  kernel.apply("modify-faces", {
    bodyId: args.targetId,
    faceIds: args.faceIds ?? ["face-1"],
    offset: args.offset ?? 0,
  });
  kernel.apply("consume-body", { bodyId: args.toolId });
  const outputRevision = args.outputRevision ?? "rev-1";
  return {
    status: "done",
    modified: [
      { kind: "body", id: args.targetId },
      { kind: "face", id: `${args.targetId}:face-1` },
    ],
    consumed: [{ kind: "body", id: args.toolId }],
    producedPorts: [{
      portId: "body",
      kind: args.kind ?? "solid",
      bodySetId: `body-set-${args.targetId}`,
      outputRevision,
    }],
    receipts: [{ receiptId: `kernel:${args.targetId}:subtract`, kind: "geometry" }],
  };
}

function partialExtrudeHandler({ args, kernel }) {
  const bodyId = args.bodyId;
  kernel.apply("create-body", { bodyId, kind: args.kind ?? "solid", faces: ["face-1"] });
  return {
    status: "partial",
    created: [{ kind: "body", id: bodyId }],
    producedPorts: [{
      portId: "body",
      kind: args.kind ?? "solid",
      bodySetId: `body-set-${bodyId}`,
      outputRevision: args.outputRevision ?? "rev-1",
    }],
    receipts: [{ receiptId: `kernel:${bodyId}:partial`, kind: "geometry" }],
    diagnostics: [{ code: "kernel-partial-result", message: "synthetic op returned a partial result" }],
  };
}

function copyBodyHandler({ args, kernel }) {
  kernel.apply("create-body", { bodyId: args.bodyId, kind: args.kind ?? "solid", faces: ["face-1"] });
  return {
    status: "done",
    created: [
      { kind: "body", id: args.bodyId },
      { kind: "face", id: `${args.bodyId}:face-1` },
    ],
    producedPorts: [{
      portId: "body",
      kind: args.kind ?? "solid",
      bodySetId: `body-set-${args.bodyId}`,
      outputRevision: args.outputRevision ?? "rev-1",
    }],
    receipts: [{ receiptId: `kernel:${args.bodyId}:copy`, kind: "geometry" }],
  };
}

export function createSyntheticOpLibrary() {
  const registry = new OpRegistry();
  registry.register({ opType: "create-prism", opVersion: 1, outputKinds: ["solid"], handler: createPrismHandler });
  registry.register({ opType: "apply-draft", opVersion: 1, outputKinds: ["solid"], handler: modifyFacesHandler });
  registry.register({ opType: "fillet-edges", opVersion: 1, outputKinds: ["solid"], handler: modifyFacesHandler });
  registry.register({ opType: "boolean-subtract", opVersion: 1, outputKinds: ["solid"], handler: booleanSubtractHandler });
  registry.register({ opType: "partial-extrude", opVersion: 1, outputKinds: ["solid"], handler: partialExtrudeHandler });
  registry.register({ opType: "modify-faces", opVersion: 1, outputKinds: ["solid"], handler: modifyFacesHandler });
  registry.register({ opType: "copy-body", opVersion: 1, outputKinds: ["solid"], handler: copyBodyHandler });

  const featureExtrude = defineFeature({
    interfaceId: "PartStudio/extrude",
    family: "F1",
    steps: [
      {
        stepId: "create",
        opType: "create-prism",
        opVersion: 1,
        build: (params) => ({
          bodyId: params.bodyId,
          kind: params.kind ?? "solid",
          outputRevision: `${params.bodyId}:rev1`,
        }),
      },
      {
        stepId: "draft",
        opType: "apply-draft",
        opVersion: 1,
        build: (params) => ({ bodyId: params.bodyId, angle: params.draftAngle ?? 3 }),
      },
      {
        stepId: "fillet",
        opType: "fillet-edges",
        opVersion: 1,
        build: (params) => ({ bodyId: params.bodyId, radius: params.radius ?? 1 }),
      },
    ],
  });

  const featureRib = defineFeature({
    interfaceId: "PartStudio/rib",
    family: "F1",
    steps: [
      {
        stepId: "create",
        opType: "create-prism",
        opVersion: 1,
        build: (params) => ({
          bodyId: params.bodyId,
          kind: params.kind ?? "solid",
          outputRevision: `${params.bodyId}:rev1`,
        }),
      },
      {
        stepId: "fillet",
        opType: "fillet-edges",
        opVersion: 1,
        build: (params) => ({ bodyId: params.bodyId, radius: params.radius ?? 1 }),
      },
    ],
  });

  const featureBoolean = defineFeature({
    interfaceId: "PartStudio/boolean",
    family: "F1",
    steps: [
      {
        stepId: "tool",
        opType: "create-prism",
        opVersion: 1,
        build: (params) => ({
          bodyId: params.toolId,
          kind: "solid",
          outputRevision: `${params.toolId}:rev1`,
        }),
      },
      {
        stepId: "subtract",
        opType: "boolean-subtract",
        opVersion: 1,
        build: (params) => ({
          targetId: params.targetId,
          toolId: params.toolId,
          outputRevision: `${params.targetId}:rev2`,
        }),
      },
    ],
  });

  const featurePartial = defineFeature({
    interfaceId: "PartStudio/partial-extrude",
    family: "F1",
    steps: [{
      stepId: "partial",
      opType: "partial-extrude",
      opVersion: 1,
      build: (params) => ({
        bodyId: params.bodyId,
        outputRevision: `${params.bodyId}:rev1`,
      }),
    }],
  });

  const featureReadPartial = defineFeature({
    interfaceId: "PartStudio/read-output",
    family: "F1",
    steps: [{
      stepId: "read",
      opType: "copy-body",
      opVersion: 1,
      inputs: () => [{
        featureId: "feat-partial",
        portId: "body",
        outputRevision: "body-partial:rev1",
      }],
      build: (params) => ({ bodyId: params.bodyId, outputRevision: `${params.bodyId}:rev1` }),
    }],
  });

  const directMoveFace = defineDirectEditFeature({
    interfaceId: "PartStudio/moveFace",
    editKind: "moveFace",
    steps: [{
      stepId: "move",
      opType: "modify-faces",
      opVersion: 1,
      build: (params) => ({
        bodyId: params.bodyId,
        faceIds: params.faceIds ?? ["face-1"],
        offset: params.offset ?? 2,
        outputRevision: `${params.bodyId}:direct:rev1`,
      }),
    }],
  });

  return {
    registry,
    featureExtrude,
    featureRib,
    featureBoolean,
    featurePartial,
    featureReadPartial,
    directMoveFace,
  };
}
