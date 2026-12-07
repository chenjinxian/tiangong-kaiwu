/**
 * Executable reference model for ADR-MAP-11 (interop / import identity),
 * ADR-MAP-03 (persistent identity) and ADR-MAP-02 (job plane vs MS loop).
 *
 * Tooling only: no product code, no real translators, no ACIS/OCCT/STEP
 * wiring, no network, no clock, no randomness. Every identifier, hash and
 * audit sequence is deterministic.
 *
 * Format and licence statuses mirror ADR-MAP-11 §2.1 only. The two
 * `synthetic-*` formats are deterministic IO-SPI conformance fixtures, not
 * product formats and not claims that any real format is implemented.
 */

import { createHash } from "node:crypto";

export const SPI_VERSION = "io-spi-1";
export const SPATIAL_PLANE = "job-plane";

export const GEOMETRY_KINDS = Object.freeze(["solid", "sheet", "wire", "curve", "point", "mesh"]);
export const EXACTNESS_VALUES = Object.freeze(["exact", "mesh", "raster", "variables", "mixed"]);
export const REVISION_STATES = Object.freeze(["valid", "faulted", "stale", "partial"]);

/**
 * ADR-MAP-11 §2.1 status vocabulary. `synthetic-*` entries are harness-only
 * conformance formats and explicitly are not product capabilities.
 */
export const FORMAT_POLICY = Object.freeze({
  "synthetic-exact-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["import", "export"]),
    exactness: "exact",
    note: "deterministic IO SPI conformance format; not a product format claim",
  }),
  "synthetic-mesh-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["import", "export"]),
    exactness: "mesh",
    note: "synthetic mesh payload for fidelity checks; not STL/OBJ/3MF/GLTF support",
  }),
  "synthetic-export-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["export"]),
    exactness: "mesh",
    note: "synthetic pinned-export fixture; not a product export writer",
  }),
  STEP: Object.freeze({
    status: "blocked-license",
    directions: Object.freeze([]),
    exactness: "exact",
    note: "ADR-MAP-11: product direction approved; implementation/licence still blocked",
  }),
  IGES: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "exact",
    note: "ADR-MAP-11: no file I/O and no wired translator",
  }),
  PARASOLID: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "exact",
    note: "ADR-MAP-11: no file I/O and licence not closed",
  }),
  STL: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "mesh",
    note: "ADR-MAP-11: no product reader/writer; mesh is not exact exchange",
  }),
  DXF: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "exact",
    note: "legacy ASCII sketch import slice is out of this harness; no Drawing/DWG/PDF claim",
  }),
  IMAGE: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "raster",
    note: "ADR-MAP-11: target image import chain not implemented",
  }),
  CSV: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([]),
    exactness: "variables",
    note: "ADR-MAP-11: CSV variable import not implemented",
  }),
});

const FORBIDDEN_SPI_KEYS = new Set([
  "kernelHandle",
  "kernelSession",
  "kernelId",
  "kernelType",
  "solverHandle",
  "nativePointer",
  "nativeAddress",
  "acis",
  "acisSession",
  "occt",
  "occtHandle",
  "vendorSession",
  "briefcaseHandle",
  "callbackUrl",
  "msCallback",
]);

const OUTPUT_REF_SCOPE_FIELDS = ["documentRef", "workspaceRef", "versionRef", "configContext"];
const SNAPSHOT_CONTEXT_FIELDS = [
  "documentRef",
  "workspaceRef",
  "versionRef",
  "configContext",
  "changesetId",
  "journalSeq",
  "sessionId",
  "branchId",
];

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function digestOf(value) {
  return `sha256:${createHash("sha256").update(stableStringify(value)).digest("hex")}`;
}

function documentTag(documentId) {
  // Deterministic document namespace only; carries no geometry or ordering.
  let hash = 2166136261;
  for (const character of String(documentId)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

export function platformIdPrefix(documentId) {
  return `p_${documentTag(documentId)}_`;
}

export class InteropError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = "InteropError";
    this.code = code;
    this.status = options.status ?? "fail-closed";
    if (options.details !== undefined) this.details = clone(options.details);
  }
}

function fail(code, message, status = "fail-closed", details = undefined) {
  throw new InteropError(code, message, { status, details });
}

/* ------------------------------------------------------------------------- */
/* SPI neutrality and translation boundary                                   */
/* ------------------------------------------------------------------------- */

export function assertSpiNeutral(value, path = "request") {
  if (value === null || typeof value !== "object") return value;
  if (typeof value === "function") {
    fail("ERR_SPI_FUNCTION", `${path} must not contain functions in the IO SPI control plane`, "unsupported");
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertSpiNeutral(entry, `${path}[${index}]`));
    return value;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_SPI_KEYS.has(key)) {
      fail("ERR_SPI_KERNEL_LEAK", `${path}.${key} leaks kernel/session/native detail into the IO SPI`, "unsupported");
    }
    assertSpiNeutral(entry, `${path}.${key}`);
  }
  return value;
}

/**
 * ADR-MAP-11 §2.3 / §2.6: translation is a job-plane operation and must never
 * run inside the modeling-service session event loop.
 */
export function validateTranslationBoundary(deployment = {}) {
  const placement = deployment.translationPlacement ?? deployment.translationPlane ?? SPATIAL_PLANE;
  if (placement !== SPATIAL_PLANE) {
    return {
      ok: false,
      status: "unsupported",
      code: "ERR_MS_LOOP_TRANSLATION",
      message: "translation must execute in the job plane, not the modeling-service event loop",
      placement,
    };
  }
  if (deployment.msEventLoopBlocking === true || deployment.synchronousInMs === true) {
    return {
      ok: false,
      status: "unsupported",
      code: "ERR_MS_LOOP_TRANSLATION",
      message: "synchronous translation in the MS event loop is forbidden",
      placement,
    };
  }
  return { ok: true, status: "ok", code: null, message: null, placement };
}

function assertTranslationBoundary(deployment) {
  const result = validateTranslationBoundary(deployment);
  if (!result.ok) throw new InteropError(result.code, result.message, { status: result.status });
  return result;
}

/* ------------------------------------------------------------------------- */
/* Versioned, replaceable IO SPI registry                                    */
/* ------------------------------------------------------------------------- */

export class IoRegistry {
  constructor({ formatPolicy = FORMAT_POLICY } = {}) {
    this._formatPolicy = formatPolicy;
    this._backends = new Map();
  }

  static FORBIDDEN_BACKEND_ID = /acis|occt/i;

  register(backend) {
    if (!backend || typeof backend !== "object" || typeof backend.translate !== "function") {
      fail("ERR_SPI_BACKEND", "translator backend requires a translate function", "unsupported");
    }
    const capability = backend.capability;
    if (!capability || typeof capability !== "object") {
      fail("ERR_SPI_BACKEND", "translator backend requires a capability declaration", "unsupported");
    }
    assertSpiNeutral(capability, "capability");
    if (capability.spiVersion !== SPI_VERSION) {
      fail("ERR_SPI_VERSION", `unsupported SPI version: ${capability.spiVersion}`, "unsupported");
    }
    for (const field of ["backendId", "backendVersion"]) {
      if (typeof capability[field] !== "string" || capability[field].length === 0) {
        fail("ERR_SPI_BACKEND", `capability.${field} is required`, "unsupported");
      }
    }
    if (IoRegistry.FORBIDDEN_BACKEND_ID.test(capability.backendId)) {
      fail(
        "ERR_TRANSLATOR_NOT_WIRED",
        `translator ${capability.backendId} is not wired in this harness (no ACIS/OCCT wiring)`,
        "blocked",
      );
    }
    if (backend.runsInMsEventLoop === true || capability.executionPlane === "ms-event-loop") {
      fail("ERR_MS_LOOP_TRANSLATION", "translator backend declares MS event-loop execution", "unsupported");
    }
    if (!Array.isArray(capability.formats) || capability.formats.length === 0) {
      fail("ERR_SPI_BACKEND", "capability.formats must be a non-empty array", "unsupported");
    }
    const formats = capability.formats.map((entry) => {
      if (!entry || typeof entry.format !== "string" || entry.format.length === 0) {
        fail("ERR_SPI_BACKEND", "capability format entry requires a format name", "unsupported");
      }
      const policy = this._formatPolicy[entry.format];
      if (!policy) fail("ERR_FORMAT_UNKNOWN", `unknown format: ${entry.format}`, "unsupported");
      if (policy.status !== "test-only") {
        fail(
          "ERR_TRANSLATOR_NOT_WIRED",
          `format ${entry.format} is ${policy.status}; blocked/unimplemented formats cannot be wired`,
          "blocked",
        );
      }
      if (!Array.isArray(entry.directions) || entry.directions.length === 0) {
        fail("ERR_SPI_BACKEND", `format ${entry.format} requires directions`, "unsupported");
      }
      if (!EXACTNESS_VALUES.includes(entry.exactness)) {
        fail("ERR_SPI_BACKEND", `format ${entry.format} has invalid exactness`, "unsupported");
      }
      return {
        format: entry.format,
        directions: [...entry.directions],
        exactness: entry.exactness,
      };
    });

    const existing = this._backends.get(capability.backendId);
    if (existing && existing.capability.backendVersion === capability.backendVersion) {
      fail("ERR_DUPLICATE_BACKEND", `backend ${capability.backendId}@${capability.backendVersion} is already registered`, "unsupported");
    }
    const normalized = {
      capability: {
        spiVersion: SPI_VERSION,
        backendId: capability.backendId,
        backendVersion: capability.backendVersion,
        formats,
        assemblySupport: capability.assemblySupport === true,
        unitSupport: capability.unitSupport === true,
        sourceIdentitySupport: capability.sourceIdentitySupport === true,
      },
      translate: backend.translate,
    };
    this._backends.set(capability.backendId, normalized);
    return clone(normalized.capability);
  }

  listBackends() {
    return [...this._backends.values()].map((backend) => clone(backend.capability));
  }

  assertNeutral(value, path) {
    return assertSpiNeutral(value, path);
  }

  resolve({ format, direction, backendId, backendVersion, spiVersion } = {}) {
    const policy = this._formatPolicy[format];
    if (!policy) fail("ERR_FORMAT_UNKNOWN", `unknown format: ${format}`, "unsupported");
    if (policy.status === "blocked-license") {
      fail("ERR_FORMAT_BLOCKED_LICENSE", `format ${format} is blocked-license per ADR-MAP-11`, "blocked");
    }
    if (policy.status !== "test-only") {
      fail("ERR_FORMAT_NOT_IMPLEMENTED", `format ${format} is ${policy.status}`, "unsupported");
    }
    if (!policy.directions.includes(direction)) {
      fail("ERR_FORMAT_DIRECTION_UNSUPPORTED", `format ${format} has no ${direction} direction`, "unsupported");
    }
    if (spiVersion !== undefined && spiVersion !== SPI_VERSION) {
      fail("ERR_SPI_VERSION", `unsupported SPI version: ${spiVersion}`, "unsupported");
    }

    const candidates = [...this._backends.values()].filter((backend) =>
      backend.capability.formats.some((entry) =>
        entry.format === format && entry.directions.includes(direction)));
    const selected = backendId === undefined
      ? candidates
      : candidates.filter((backend) => backend.capability.backendId === backendId);
    if (selected.length === 0) {
      fail("ERR_TRANSLATOR_NOT_AVAILABLE", `no ${direction} translator is registered for ${format}`, "unsupported");
    }
    if (selected.length > 1) {
      fail("ERR_AMBIGUOUS_TRANSLATOR", `multiple translators claim ${format}/${direction}`, "ambiguous");
    }
    const backend = selected[0];
    if (backendVersion !== undefined && backend.capability.backendVersion !== backendVersion) {
      fail(
        "ERR_TRANSLATOR_VERSION_MISMATCH",
        `pinned translator version ${backendVersion} != ${backend.capability.backendVersion}`,
        "stale",
      );
    }
    const formatCapability = backend.capability.formats.find((entry) =>
      entry.format === format && entry.directions.includes(direction));
    return { backend, capability: clone(backend.capability), format: clone(formatCapability), formatPolicy: policy };
  }
}

/* ------------------------------------------------------------------------- */
/* ImportExportJob and job plane                                             */
/* ------------------------------------------------------------------------- */

const JOB_STATES = Object.freeze(["created", "queued", "running", "succeeded", "failed", "cancelled"]);
const JOB_TRANSITIONS = Object.freeze({
  created: Object.freeze(["queued", "cancelled"]),
  queued: Object.freeze(["running", "cancelled"]),
  running: Object.freeze(["succeeded", "failed", "cancelled"]),
  succeeded: Object.freeze([]),
  failed: Object.freeze([]),
  cancelled: Object.freeze([]),
});

export class ImportExportJob {
  constructor(fields) {
    for (const field of ["jobId", "idempotencyKey", "actor", "tenant", "direction", "format"]) {
      if (typeof fields[field] !== "string" || fields[field].length === 0) {
        fail("ERR_JOB_REQUEST", `job.${field} is required`, "unsupported");
      }
    }
    if (!fields.translator || typeof fields.translator !== "object") {
      fail("ERR_JOB_REQUEST", "job.translator envelope is required", "unsupported");
    }
    this.jobId = fields.jobId;
    this.idempotencyKey = fields.idempotencyKey;
    this.actor = fields.actor;
    this.tenant = fields.tenant;
    this.direction = fields.direction;
    this.format = fields.format;
    this.sourceArtifact = clone(fields.sourceArtifact ?? null);
    this.sourceOutputRefs = clone(fields.sourceOutputRefs ?? null);
    this.sourceRevision = fields.sourceRevision ?? null;
    this.targetWorkspaceRef = fields.targetWorkspaceRef ?? null;
    this.targetDocumentRef = fields.targetDocumentRef ?? null;
    this.snapshotContext = clone(fields.snapshotContext ?? null);
    this.unitPolicy = clone(fields.unitPolicy ?? { unitSystem: "mm" });
    this.coordinatePolicy = clone(fields.coordinatePolicy ?? { mode: "as-authored" });
    this.assemblyPolicy = clone(fields.assemblyPolicy ?? { mode: "preserve" });
    this.translator = clone(fields.translator);
    this.limits = clone(fields.limits ?? { maxSourceBytes: 0, maxWorkUnits: 0 });
    this.state = "created";
    this.cancelRequested = false;
    this.resultCasLocators = [];
    this.diagnostics = [];
    this.audit = [];
    this._auditSeq = 0;
    this._recordAudit("created", { plane: SPATIAL_PLANE });
  }

  _recordAudit(event, detail = {}) {
    this._auditSeq += 1;
    this.audit.push({ seq: this._auditSeq, event, state: this.state, detail: clone(detail) });
  }

  transition(next, detail = {}) {
    if (!JOB_STATES.includes(next)) fail("ERR_JOB_STATE", `unknown job state: ${next}`, "unsupported");
    if (!JOB_TRANSITIONS[this.state].includes(next)) {
      fail("ERR_JOB_STATE", `illegal job transition ${this.state} -> ${next}`, "unsupported");
    }
    this.state = next;
    this._recordAudit(`state:${next}`, detail);
    return this.snapshot();
  }

  requestCancel() {
    this.cancelRequested = true;
    this._recordAudit("cancel-requested", {});
  }

  auditLog() {
    return clone(this.audit);
  }

  snapshot() {
    return clone({
      jobId: this.jobId,
      idempotencyKey: this.idempotencyKey,
      actor: this.actor,
      tenant: this.tenant,
      direction: this.direction,
      format: this.format,
      sourceArtifact: this.sourceArtifact,
      sourceOutputRefs: this.sourceOutputRefs,
      sourceRevision: this.sourceRevision,
      targetWorkspaceRef: this.targetWorkspaceRef,
      targetDocumentRef: this.targetDocumentRef,
      snapshotContext: this.snapshotContext,
      unitPolicy: this.unitPolicy,
      coordinatePolicy: this.coordinatePolicy,
      assemblyPolicy: this.assemblyPolicy,
      translator: this.translator,
      limits: this.limits,
      state: this.state,
      cancelRequested: this.cancelRequested,
      resultCasLocators: this.resultCasLocators,
      diagnostics: this.diagnostics,
      audit: this.audit,
    });
  }
}

function validateSourceArtifact(sourceArtifact) {
  if (!sourceArtifact || typeof sourceArtifact !== "object") {
    fail("ERR_JOB_REQUEST", "import jobs require a source artifact", "unsupported");
  }
  if (typeof sourceArtifact.artifactId !== "string" || sourceArtifact.artifactId.length === 0) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.artifactId is required", "unsupported");
  }
  if (typeof sourceArtifact.sourceHash !== "string" || !/^sha256:[0-9a-f]+$/.test(sourceArtifact.sourceHash)) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.sourceHash must be sha256-prefixed hex", "unsupported");
  }
  if (!Number.isSafeInteger(sourceArtifact.byteLength) || sourceArtifact.byteLength < 0) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.byteLength must be a non-negative integer", "unsupported");
  }
}

/**
 * Deterministic job plane. It owns idempotency, quota, state and audit, and
 * performs translation outside the MS event loop. It never writes model state.
 */
export class JobPlane {
  constructor({
    registry,
    quota = { maxSourceBytes: 1_000_000, maxWorkUnits: 1_000 },
    deployment = { translationPlacement: SPATIAL_PLANE },
    idPrefix = "job",
  } = {}) {
    if (!(registry instanceof IoRegistry)) fail("ERR_JOB_REQUEST", "JobPlane requires an IoRegistry", "unsupported");
    assertTranslationBoundary(deployment);
    for (const field of ["maxSourceBytes", "maxWorkUnits"]) {
      if (!Number.isSafeInteger(quota[field]) || quota[field] < 0) {
        fail("ERR_JOB_REQUEST", `quota.${field} must be a non-negative integer`, "unsupported");
      }
    }
    this.registry = registry;
    this.quota = { maxSourceBytes: quota.maxSourceBytes, maxWorkUnits: quota.maxWorkUnits };
    this._jobs = new Map();
    this._idempotency = new Map();
    this._runs = new Map();
    this._serial = 0;
    this._idPrefix = idPrefix;
  }

  get size() {
    return this._jobs.size;
  }

  get queuedCount() {
    let count = 0;
    for (const entry of this._jobs.values()) if (entry.job.state === "queued") count += 1;
    return count;
  }

  submit(spec) {
    if (spec.executionPlane !== undefined) {
      assertTranslationBoundary({ translationPlacement: spec.executionPlane });
    }
    if (spec.deployment !== undefined) assertTranslationBoundary(spec.deployment);
    this.registry.assertNeutral(spec, "jobSpec");

    if (!(spec.direction === "import")) {
      fail("ERR_JOB_DIRECTION", "JobPlane handles import translation jobs; exports use ExportService", "unsupported");
    }
    const resolved = this.registry.resolve({
      format: spec.format,
      direction: "import",
      backendId: spec.backendId,
      backendVersion: spec.backendVersion,
      spiVersion: spec.spiVersion,
    });
    validateSourceArtifact(spec.sourceArtifact);
    if (typeof spec.sourceRevision !== "string" || spec.sourceRevision.length === 0) {
      fail("ERR_JOB_REQUEST", "import job requires explicit sourceRevision metadata", "unsupported");
    }
    if (typeof spec.idempotencyKey !== "string" || spec.idempotencyKey.length === 0) {
      fail("ERR_JOB_REQUEST", "idempotencyKey is required", "unsupported");
    }
    if (spec.sourceArtifact.byteLength > this.quota.maxSourceBytes) {
      fail(
        "ERR_QUOTA_SOURCE_BYTES",
        `source bytes ${spec.sourceArtifact.byteLength} exceed quota ${this.quota.maxSourceBytes}`,
        "blocked",
      );
    }

    const canonical = stableStringify({
      actor: spec.actor,
      tenant: spec.tenant,
      direction: spec.direction,
      format: spec.format,
      sourceArtifact: spec.sourceArtifact,
      sourceRevision: spec.sourceRevision,
      targetWorkspaceRef: spec.targetWorkspaceRef ?? null,
      unitPolicy: spec.unitPolicy ?? null,
      coordinatePolicy: spec.coordinatePolicy ?? null,
      assemblyPolicy: spec.assemblyPolicy ?? null,
      backendId: spec.backendId ?? null,
      backendVersion: spec.backendVersion ?? null,
      spiVersion: spec.spiVersion ?? null,
    });
    const existingId = this._idempotency.get(spec.idempotencyKey);
    if (existingId !== undefined) {
      const existing = this._jobs.get(existingId);
      if (existing.canonical !== canonical) {
        fail("ERR_IDEMPOTENCY_CONFLICT", "idempotencyKey was reused with a different payload", "blocked");
      }
      return { job: existing.job.snapshot(), deduplicated: true, queuedCount: this.queuedCount };
    }

    this._serial += 1;
    const job = new ImportExportJob({
      jobId: `${this._idPrefix}-${String(this._serial).padStart(4, "0")}`,
      idempotencyKey: spec.idempotencyKey,
      actor: spec.actor,
      tenant: spec.tenant,
      direction: "import",
      format: spec.format,
      sourceArtifact: spec.sourceArtifact,
      sourceRevision: spec.sourceRevision,
      targetWorkspaceRef: spec.targetWorkspaceRef,
      unitPolicy: spec.unitPolicy,
      coordinatePolicy: spec.coordinatePolicy,
      assemblyPolicy: spec.assemblyPolicy,
      translator: {
        backendId: resolved.capability.backendId,
        backendVersion: resolved.capability.backendVersion,
        spiVersion: resolved.capability.spiVersion,
        exactness: resolved.format.exactness,
      },
      limits: { maxSourceBytes: this.quota.maxSourceBytes, maxWorkUnits: this.quota.maxWorkUnits },
    });
    job.transition("queued", { queue: SPATIAL_PLANE });
    this._jobs.set(job.jobId, { job, resolved, canonical });
    this._idempotency.set(spec.idempotencyKey, job.jobId);
    return { job: job.snapshot(), deduplicated: false, queuedCount: this.queuedCount };
  }

  run(jobId, { eventLoop = null, onWorkUnit = null } = {}) {
    const entry = this._jobs.get(jobId);
    if (!entry) fail("ERR_UNKNOWN_JOB", `unknown job: ${jobId}`, "stale");
    const { job, resolved } = entry;
    if (this._runs.has(jobId)) {
      return { ...clone(this._runs.get(jobId)), deduplicated: true };
    }
    if (job.state === "cancelled" || job.state === "failed" || job.state === "succeeded") {
      return {
        status: job.state,
        state: job.state,
        job: job.snapshot(),
        translation: null,
        modelWrites: 0,
        msEventLoopBlocked: false,
        queuedCount: this.queuedCount,
        deduplicated: true,
      };
    }
    if (job.state !== "queued") fail("ERR_JOB_STATE", `job ${jobId} is ${job.state}`, "unsupported");

    const beforeTicks = eventLoop ? eventLoop.ticks : 0;
    if (job.cancelRequested) {
      job.transition("cancelled", { reason: "cancel-requested" });
      return this._finishRun(jobId, {
        status: "cancelled",
        state: "cancelled",
        translation: null,
        diagnostics: ["cancel-requested"],
        modelWrites: 0,
        msEventLoopBlocked: false,
        eventLoopTicks: { before: beforeTicks, after: eventLoop ? eventLoop.ticks : 0 },
        interleavedTicks: 0,
      });
    }

    job.transition("running", { plane: SPATIAL_PLANE });
    if (eventLoop) eventLoop.tick();
    let interleavedTicks = 0;
    const heartbeat = () => {
      interleavedTicks += 1;
      if (eventLoop) eventLoop.tick();
      if (typeof onWorkUnit === "function") onWorkUnit();
    };

    let translation;
    try {
      translation = resolved.backend.translate({
        spiVersion: SPI_VERSION,
        backendId: job.translator.backendId,
        backendVersion: job.translator.backendVersion,
        direction: "import",
        format: job.format,
        sourceArtifactLocator: job.sourceArtifact.artifactId,
        sourceHash: job.sourceArtifact.sourceHash,
        sourceRevision: job.sourceRevision,
        units: clone(job.unitPolicy),
        coordinatePolicy: clone(job.coordinatePolicy),
        assemblyPolicy: clone(job.assemblyPolicy),
        limits: clone(job.limits),
        diagnosticsPolicy: "structured",
      }, { heartbeat });
    } catch (error) {
      job.transition("failed", { reason: "translator-error" });
      job.diagnostics.push(String(error?.message ?? error));
      return this._finishRun(jobId, {
        status: "failed",
        state: "failed",
        translation: null,
        diagnostics: clone(job.diagnostics),
        modelWrites: 0,
        msEventLoopBlocked: false,
        eventLoopTicks: { before: beforeTicks, after: eventLoop ? eventLoop.ticks : 0 },
        interleavedTicks,
      });
    }
    if (eventLoop) eventLoop.tick();

    const afterTicks = eventLoop ? eventLoop.ticks : 0;
    const normalized = this._validateJobTranslation(translation, job);
    if (!normalized.ok) {
      job.transition("failed", { reason: normalized.code });
      job.diagnostics.push(normalized.message);
      return this._finishRun(jobId, {
        status: "failed",
        state: "failed",
        translation: null,
        diagnostics: clone(job.diagnostics),
        modelWrites: 0,
        msEventLoopBlocked: false,
        eventLoopTicks: { before: beforeTicks, after: afterTicks },
        interleavedTicks,
      });
    }
    if (translation.workUnits > job.limits.maxWorkUnits) {
      job.transition("failed", { reason: "quota-exceeded" });
      job.diagnostics.push(`translation workUnits ${translation.workUnits} exceed quota ${job.limits.maxWorkUnits}`);
      return this._finishRun(jobId, {
        status: "failed",
        state: "failed",
        translation: null,
        code: "ERR_QUOTA_WORK_UNITS",
        diagnostics: clone(job.diagnostics),
        modelWrites: 0,
        msEventLoopBlocked: false,
        eventLoopTicks: { before: beforeTicks, after: afterTicks },
        interleavedTicks,
      });
    }
    if (translation.status !== "succeeded") {
      job.diagnostics.push(...(translation.diagnostics ?? []));
      job.transition("failed", { reason: "translation-failed" });
      return this._finishRun(jobId, {
        status: "failed",
        state: "failed",
        translation: null,
        diagnostics: clone(job.diagnostics),
        modelWrites: 0,
        msEventLoopBlocked: false,
        eventLoopTicks: { before: beforeTicks, after: afterTicks },
        interleavedTicks,
      });
    }

    job.resultCasLocators = translation.resultArtifacts.map((artifact) => artifact.locator);
    job.transition("succeeded", { artifacts: job.resultCasLocators.length });
    return this._finishRun(jobId, {
      status: "succeeded",
      state: "succeeded",
      translation: clone(translation),
      diagnostics: clone(job.diagnostics),
      modelWrites: 0,
      msEventLoopBlocked: false,
      eventLoopTicks: { before: beforeTicks, after: afterTicks },
      interleavedTicks,
    });
  }

  _validateJobTranslation(translation, job) {
    if (!translation || typeof translation !== "object") {
      return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "translator returned no result" };
    }
    if (!["succeeded", "failed"].includes(translation.status)) {
      return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "translation.status must be succeeded|failed" };
    }
    const envelope = translation.translator;
    if (!envelope || envelope.backendId !== job.translator.backendId ||
        envelope.backendVersion !== job.translator.backendVersion ||
        envelope.spiVersion !== job.translator.spiVersion) {
      return { ok: false, code: "ERR_TRANSLATOR_ENVELOPE_MISMATCH", message: "translation envelope does not match the job envelope" };
    }
    if (!Number.isSafeInteger(translation.workUnits) || translation.workUnits < 0) {
      return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "translation.workUnits must be a non-negative integer" };
    }
    if (Array.isArray(translation.resultArtifacts)) {
      for (const artifact of translation.resultArtifacts) {
        if (!artifact || typeof artifact.locator !== "string" || !/^sha256:[0-9a-f]+$/.test(artifact.locator)) {
          return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "result artifact locators must be sha256-prefixed" };
        }
      }
    }
    if (translation.status === "succeeded") {
      const validation = validateTranslation(translation);
      if (!validation.ok) return { ok: false, code: validation.failures[0].code, message: validation.failures[0].message };
      if ((translation.resultArtifacts ?? []).length === 0) {
        return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "successful translation must publish a result artifact" };
      }
    }
    return { ok: true, code: null, message: null };
  }

  _finishRun(jobId, result) {
    const entry = this._jobs.get(jobId);
    const payload = {
      jobId,
      status: result.status,
      state: result.state,
      job: entry.job.snapshot(),
      translation: result.translation ?? null,
      code: result.code ?? null,
      diagnostics: clone(result.diagnostics ?? []),
      modelWrites: result.modelWrites ?? 0,
      msEventLoopBlocked: result.msEventLoopBlocked === true,
      eventLoopTicks: clone(result.eventLoopTicks),
      interleavedTicks: result.interleavedTicks ?? 0,
      queuedCount: this.queuedCount,
      deduplicated: false,
    };
    this._runs.set(jobId, payload);
    return clone(payload);
  }

  cancel(jobId) {
    const entry = this._jobs.get(jobId);
    if (!entry) fail("ERR_UNKNOWN_JOB", `unknown job: ${jobId}`, "stale");
    const { job } = entry;
    if (job.state === "queued") {
      job.requestCancel();
      job.transition("cancelled", { reason: "cancel-requested" });
    } else if (job.state === "created") {
      job.requestCancel();
      job.transition("cancelled", { reason: "cancel-requested" });
    } else if (job.state === "running") {
      job.requestCancel();
    }
    return job.snapshot();
  }

  auditLog() {
    const entries = [];
    for (const { job } of this._jobs.values()) {
      for (const entry of job.audit) entries.push({ jobId: job.jobId, ...clone(entry) });
    }
    return entries;
  }
}

/* ------------------------------------------------------------------------- */
/* MS event loop and session boundary                                        */
/* ------------------------------------------------------------------------- */

export class ModelingServiceEventLoop {
  constructor() {
    this.ticks = 0;
    this.translationRunsInLoop = 0;
  }

  tick() {
    this.ticks += 1;
  }

  runTranslationInLoop() {
    this.translationRunsInLoop += 1;
    fail("ERR_MS_LOOP_TRANSLATION", "translation cannot run inside the MS event loop", "unsupported");
  }
}

/**
 * Models the MS session as a consumer of completed job-plane translations only.
 * A queued/running/failed/cancelled job can never enter import evaluation.
 */
export class ModelingServiceSession {
  constructor({ importService, eventLoop = null } = {}) {
    if (!(importService instanceof ImportFeatureService)) {
      fail("ERR_SESSION", "ModelingServiceSession requires an ImportFeatureService", "unsupported");
    }
    this.importService = importService;
    this.eventLoop = eventLoop;
    this.events = [];
    this.modelWrites = 0;
  }

  evaluateImport(runResult, request = {}) {
    this.events.push("import-evaluation-requested");
    if (!runResult || runResult.msEventLoopBlocked !== false ||
        runResult.state !== "succeeded" || runResult.status !== "succeeded" ||
        !runResult.job || runResult.job.state !== "succeeded" ||
        !runResult.translation || runResult.translation.status !== "succeeded") {
      this.events.push("import-evaluation-rejected");
      fail(
        "ERR_TRANSLATION_NOT_COMPLETE",
        "only a completed job-plane translation may enter import-feature evaluation",
        "fail-closed",
        { state: runResult?.state ?? null },
      );
    }
    this.events.push("import-evaluation-started");
    const result = this.importService.commitImport({
      ...request,
      translation: runResult.translation,
    });
    this.modelWrites += result.writes;
    this.events.push("import-feature-committed");
    return result;
  }
}

/* ------------------------------------------------------------------------- */
/* Persistent platform identity                                             */
/* ------------------------------------------------------------------------- */

const ENTITY_KINDS = Object.freeze(["body", "face", "edge", "vertex", "output", "part"]);

export class PlatformIdService {
  static SCHEMA_VERSION = 1;

  constructor({ documentId = "doc-interop" } = {}) {
    this.documentId = String(documentId);
    this.prefix = platformIdPrefix(this.documentId);
    this._nextId = 1;
    this._records = new Map();
    this._tombstones = new Map();
    this._sourceIndex = new Map();
  }

  get highWaterMark() {
    return this._nextId;
  }

  _newId() {
    const platformId = `${this.prefix}${this._nextId.toString(36).padStart(8, "0")}`;
    this._nextId += 1;
    return platformId;
  }

  _reindex() {
    this._sourceIndex = new Map();
    for (const record of this._records.values()) {
      if (record.sourceEntityKey && record.importFeatureId !== null && record.importRevision !== null) {
        this._sourceIndex.set(`${record.importFeatureId}|${record.sourceEntityKey}`, record.platformId);
      }
    }
  }

  allocate({
    entityKind = "body",
    origin = "native",
    sourceEntityKey = null,
    importFeatureId = null,
    importRevision = null,
  } = {}) {
    if (!ENTITY_KINDS.includes(entityKind)) fail("ERR_IDENTITY", `unsupported entity kind: ${entityKind}`, "unsupported");
    if (sourceEntityKey !== null && (typeof sourceEntityKey !== "string" || sourceEntityKey.length === 0)) {
      fail("ERR_IDENTITY", "sourceEntityKey must be a non-empty string", "unsupported");
    }
    const platformId = this._newId();
    const record = {
      platformId,
      entityKind,
      origin,
      sourceEntityKey,
      importFeatureId,
      importRevision,
      status: "active",
    };
    this._records.set(platformId, record);
    this._reindex();
    return clone(record);
  }

  allocateImported({ entityKind, sourceEntityKey, importFeatureId, importRevision }) {
    if (typeof sourceEntityKey !== "string" || sourceEntityKey.length === 0) {
      fail("ERR_IDENTITY", "imported entities require a sourceEntityKey", "unsupported");
    }
    return this.allocate({
      entityKind,
      origin: "imported",
      sourceEntityKey,
      importFeatureId,
      importRevision,
    });
  }

  getActive(platformId) {
    const record = this._records.get(platformId);
    return record ? clone(record) : null;
  }

  findActiveBySourceKey(importFeatureId, sourceEntityKey) {
    const platformId = this._sourceIndex.get(`${importFeatureId}|${sourceEntityKey}`);
    return platformId ? this.getActive(platformId) : null;
  }

  listActive(filter = {}) {
    return [...this._records.values()]
      .filter((record) => filter.importFeatureId === undefined || record.importFeatureId === filter.importFeatureId)
      .map(clone);
  }

  remapActive(platformId, { sourceEntityKey, importRevision }) {
    const record = this._records.get(platformId);
    if (!record) fail("ERR_IDENTITY", `unknown platformId: ${platformId}`, "stale");
    record.sourceEntityKey = sourceEntityKey;
    record.importRevision = importRevision;
    this._reindex();
    return clone(record);
  }

  tombstone(platformId, reason = "tombstoned") {
    const record = this._records.get(platformId);
    if (!record) return null;
    this._records.delete(platformId);
    const tombstone = { ...record, status: "tombstoned", deleteReason: reason };
    this._tombstones.set(platformId, tombstone);
    this._reindex();
    return clone(tombstone);
  }

  retireForUndo(platformIds) {
    return [...new Set(platformIds ?? [])]
      .filter((platformId) => this._records.has(platformId))
      .map((platformId) => this.tombstone(platformId, "undo-retired"));
  }

  exportState() {
    return clone({
      schemaVersion: PlatformIdService.SCHEMA_VERSION,
      documentId: this.documentId,
      nextId: this._nextId,
      records: [...this._records.values()],
      tombstones: [...this._tombstones.values()],
    });
  }

  /** Exact restore is only used to roll back a failed transaction. */
  restoreExactState(state) {
    if (state.documentId !== this.documentId) {
      throw new TypeError("cannot restore a different document namespace");
    }
    this._nextId = state.nextId;
    this._records = new Map(clone(state.records).map((record) => [record.platformId, record]));
    this._tombstones = new Map(clone(state.tombstones).map((record) => [record.platformId, record]));
    this._reindex();
  }

  /** Undo restore never rewinds the allocator and retires IDs created by the undone edit. */
  restoreUndoState(state) {
    if (state.documentId !== this.documentId) {
      throw new TypeError("cannot restore a different document namespace");
    }
    const highWater = this._nextId;
    const snapshotIds = new Set(state.records.map((record) => record.platformId));
    const currentRecords = [...this._records.values()];
    this._records = new Map(clone(state.records).map((record) => [record.platformId, record]));
    this._tombstones = new Map(clone(state.tombstones).map((record) => [record.platformId, record]));
    this._nextId = Math.max(highWater, state.nextId);
    for (const record of currentRecords) {
      if (snapshotIds.has(record.platformId)) continue;
      this._records.delete(record.platformId);
      this._tombstones.set(record.platformId, {
        ...clone(record),
        status: "tombstoned",
        deleteReason: "undo-retired",
      });
    }
    this._reindex();
  }
}

/* ------------------------------------------------------------------------- */
/* Translation validation and mesh fidelity                                  */
/* ------------------------------------------------------------------------- */

function validateTranslatorEnvelope(envelope, failures) {
  if (!envelope || typeof envelope !== "object") {
    failures.push({ code: "ERR_TRANSLATOR_ENVELOPE_MISSING", message: "translator envelope is missing" });
    return;
  }
  for (const field of ["backendId", "backendVersion", "spiVersion"]) {
    if (typeof envelope[field] !== "string" || envelope[field].length === 0) {
      failures.push({ code: "ERR_TRANSLATOR_ENVELOPE_MISSING", message: `translator.${field} is required` });
    }
  }
}

export function validateTranslation(translation, options = {}) {
  const failures = [];
  const add = (code, message) => failures.push({ code, message });
  if (!translation || typeof translation !== "object") {
    return { ok: false, failures: [{ code: "ERR_TRANSLATION_INVALID", message: "translation is required" }] };
  }
  if (!["succeeded", "failed"].includes(translation.status)) {
    add("ERR_TRANSLATION_INVALID", "translation.status must be succeeded|failed");
  }
  if (!EXACTNESS_VALUES.includes(translation.exactness)) {
    add("ERR_EXACTNESS_INVALID", `unsupported exactness: ${translation.exactness}`);
  }
  validateTranslatorEnvelope(translation.translator, failures);
  if (!Array.isArray(translation.resultArtifacts)) {
    add("ERR_TRANSLATION_INVALID", "translation.resultArtifacts must be an array");
  }
  if (!Array.isArray(translation.sourceEntities)) {
    add("ERR_TRANSLATION_INVALID", "translation.sourceEntities must be an array");
  }
  if (translation.status === "succeeded") {
    if (!Array.isArray(translation.sourceEntities) || translation.sourceEntities.length === 0) {
      add("ERR_TRANSLATION_INVALID", "successful translation requires source entities");
    }
    if (typeof translation.sourceRevision !== "string" || translation.sourceRevision.length === 0) {
      add("ERR_MISSING_SOURCE_REVISION", "successful translation requires sourceRevision metadata");
    }
    const keys = new Set();
    for (const entity of translation.sourceEntities ?? []) {
      if (!entity || typeof entity.sourceEntityKey !== "string" || entity.sourceEntityKey.length === 0) {
        add("ERR_SOURCE_ENTITY_KEY_MISSING", "every source entity requires sourceEntityKey");
        continue;
      }
      if (keys.has(entity.sourceEntityKey)) {
        add("ERR_DUPLICATE_SOURCE_KEY", `duplicate sourceEntityKey: ${entity.sourceEntityKey}`);
      }
      keys.add(entity.sourceEntityKey);
      if (!GEOMETRY_KINDS.includes(entity.geometryKind)) {
        add("ERR_GEOMETRY_KIND_INVALID", `unsupported geometryKind: ${entity.geometryKind}`);
      }
      if (typeof entity.payloadTag !== "string" || entity.payloadTag.length === 0) {
        add("ERR_PAYLOAD_TAG_MISSING", `source entity ${entity.sourceEntityKey} requires a payloadTag`);
      }
      if (entity.payload?.displayOnly === true && entity.displayOnlyDeclared !== true) {
        add("ERR_MESH_DISPLAY_ONLY", "display-only tessellation must be explicitly declared");
      }
    }
    if (translation.exactness === "mesh") {
      for (const entity of translation.sourceEntities ?? []) {
        if (entity.geometryKind !== "mesh") {
          add("ERR_EXACTNESS_MISMATCH", "mesh translation contains non-mesh geometry");
        }
      }
    }
    if (translation.exactness === "exact") {
      for (const entity of translation.sourceEntities ?? []) {
        if (entity.geometryKind === "mesh") {
          add("ERR_EXACTNESS_MISMATCH", "exact translation contains mesh geometry");
        }
      }
    }
    try {
      assertSpiNeutral(translation.sourceEntities ?? [], "translation.sourceEntities");
    } catch (error) {
      add(error.code ?? "ERR_SPI_KERNEL_LEAK", error.message);
    }
  }
  return { ok: failures.length === 0, failures };
}

function assertTranslationValid(translation) {
  const validation = validateTranslation(translation);
  if (!validation.ok) {
    throw new InteropError(validation.failures[0].code, validation.failures[0].message, {
      status: "fail-closed",
      details: validation.failures,
    });
  }
  return translation;
}

export function validateImportOutputProvenance(outputs, feature) {
  const failures = [];
  const add = (code, message, detail) => failures.push({ code, message, detail });
  const expectedFeatureId = feature?.featureId;
  const expectedRevision = feature?.importRevision;
  const expectedHash = feature?.params?.sourceHash;
  const expectedTranslator = feature?.params?.translator;
  if (!expectedFeatureId) add("ERR_IMPORT_PROVENANCE_REQUIRED", "import feature is required for provenance validation");
  for (const output of outputs ?? []) {
    if (!output || typeof output !== "object") {
      add("ERR_IMPORT_PROVENANCE_REQUIRED", "import output is missing");
      continue;
    }
    if (output.origin !== "imported" || output.provenance?.origin !== "imported") {
      add("ERR_IMPORT_PROVENANCE_REQUIRED", `output ${output.platformId} lacks origin:imported`, output.platformId);
    }
    if (output.provenance?.importFeatureId !== expectedFeatureId) {
      add("ERR_PROVENANCE_LINK_MISMATCH", `output ${output.platformId} is not linked to ${expectedFeatureId}`, output.platformId);
    }
    if (output.provenance?.importRevision !== expectedRevision) {
      add("ERR_PROVENANCE_LINK_MISMATCH", `output ${output.platformId} carries the wrong importRevision`, output.platformId);
    }
    const envelope = output.provenance?.translator;
    if (!envelope || !envelope.backendId || !envelope.backendVersion || !envelope.spiVersion) {
      add("ERR_TRANSLATOR_ENVELOPE_MISSING", `output ${output.platformId} lacks translator metadata`, output.platformId);
    } else if (expectedTranslator &&
        (envelope.backendId !== expectedTranslator.backendId ||
         envelope.backendVersion !== expectedTranslator.backendVersion ||
         envelope.spiVersion !== expectedTranslator.spiVersion)) {
      add("ERR_PROVENANCE_LINK_MISMATCH", `output ${output.platformId} translator envelope differs from the feature`, output.platformId);
    }
    if (typeof output.provenance?.sourceEntityKey !== "string" || output.provenance.sourceEntityKey.length === 0) {
      add("ERR_SOURCE_ENTITY_KEY_MISSING", `output ${output.platformId} lacks sourceEntityKey provenance`, output.platformId);
    }
    if (expectedHash && output.provenance?.sourceHash !== expectedHash) {
      add("ERR_SOURCE_HASH_MISSING", `output ${output.platformId} lacks the feature sourceHash`, output.platformId);
    }
  }
  return { ok: failures.length === 0, failures };
}

export function validateGeneratedIdentity(outputs, sourceEntities, documentId) {
  const failures = [];
  const add = (code, message, detail) => failures.push({ code, message, detail });
  const prefix = platformIdPrefix(documentId);
  const sourceKeys = new Set((sourceEntities ?? []).map((entity) => entity.sourceEntityKey));
  const seen = new Set();
  for (const output of outputs ?? []) {
    const platformId = output?.platformId;
    if (typeof platformId !== "string" || platformId.length === 0) {
      add("ERR_PLATFORM_ID_MISSING", "output lacks a platformId");
      continue;
    }
    if (!platformId.startsWith(prefix)) {
      add("ERR_PLATFORM_ID_NOT_DOCUMENT_SCOPED", `platformId ${platformId} is not document-scoped`, platformId);
    }
    if (seen.has(platformId)) add("ERR_DUPLICATE_PLATFORM_ID", `duplicate platformId ${platformId}`, platformId);
    seen.add(platformId);
    if (sourceKeys.has(platformId)) {
      add("ERR_SOURCE_IDENTITY_REUSE", `source identifier ${platformId} was reused as a persistent target identity`, platformId);
    }
    const sourceKey = output?.provenance?.sourceEntityKey;
    if (!sourceKeys.has(sourceKey)) {
      add("ERR_SOURCE_ENTITY_KEY_MISSING", `output ${platformId} provenance does not retain its sourceEntityKey`, platformId);
    }
  }
  return { ok: failures.length === 0, failures, prefix };
}

export function validateMaterializedOutputs(translation, outputs) {
  const failures = [];
  const add = (code, message, detail) => failures.push({ code, message, detail });
  const sources = new Map((translation?.sourceEntities ?? []).map((entity) => [entity.sourceEntityKey, entity]));
  if ((outputs ?? []).length !== (translation?.sourceEntities ?? []).length) {
    add("ERR_OUTPUT_COUNT_MISMATCH", "materialized outputs do not match the translated source entity count");
  }
  for (const output of outputs ?? []) {
    const sourceKey = output?.provenance?.sourceEntityKey;
    const source = sources.get(sourceKey);
    if (!source) {
      add("ERR_UNKNOWN_SOURCE_ENTITY", `output ${output?.platformId} references an unknown source entity`, sourceKey);
      continue;
    }
    if (output.exactness !== translation.exactness) {
      add("ERR_EXACTNESS_MISMATCH", `output ${output.platformId} changed exactness ${translation.exactness} -> ${output.exactness}`, output.platformId);
    }
    if (output.geometryKind !== source.geometryKind) {
      add(
        "ERR_GEOMETRY_KIND_MISMATCH",
        `output ${output.platformId} changed geometryKind ${source.geometryKind} -> ${output.geometryKind}`,
        output.platformId,
      );
    }
    if (output.payloadTag !== source.payloadTag) {
      add("ERR_PAYLOAD_LOSS", `output ${output.platformId} changed payloadTag`, output.platformId);
    }
    if (source.geometryKind === "mesh") {
      if (output.geometryKind !== "mesh") {
        add("ERR_MESH_KIND_LOSS", `mesh output ${output.platformId} is not mesh`, output.platformId);
      }
      if (!output.payload || output.payload.kind !== "mesh") {
        add("ERR_MESH_PAYLOAD_LOSS", `mesh output ${output.platformId} lost its mesh payload`, output.platformId);
      } else if (stableStringify(output.payload) !== stableStringify(source.payload)) {
        add("ERR_MESH_PAYLOAD_LOSS", `mesh output ${output.platformId} payload differs from the translation`, output.platformId);
      }
      if (output.payload?.displayOnly === true && source.payload?.displayOnly !== true) {
        add("ERR_MESH_DISPLAY_ONLY", `mesh output ${output.platformId} became display-only tessellation`, output.platformId);
      }
      if (typeof output.payloadTag === "string" && !output.payloadTag.startsWith("mesh/")) {
        add("ERR_MESH_DISPLAY_ONLY", `mesh output ${output.platformId} is tagged ${output.payloadTag}`, output.platformId);
      }
    }
    if (output.displayOnly === true && source.payload?.displayOnly !== true) {
      add("ERR_MESH_DISPLAY_ONLY", `output ${output.platformId} was reduced to display-only geometry`, output.platformId);
    }
  }
  return { ok: failures.length === 0, failures };
}

export function queryBrep(outputs) {
  const meshIds = (outputs ?? []).filter((output) => output.geometryKind === "mesh").map((output) => output.platformId);
  if (meshIds.length > 0) {
    return {
      status: "unsupported",
      code: "ERR_MESH_BREP_UNSUPPORTED",
      reason: "mesh-geometry",
      refs: [],
      meshPlatformIds: meshIds,
    };
  }
  return {
    status: "resolved",
    code: null,
    reason: null,
    refs: (outputs ?? []).map((output) => ({ platformId: output.platformId, kind: output.outputKind })),
    meshPlatformIds: [],
  };
}

/* ------------------------------------------------------------------------- */
/* Import feature service                                                    */
/* ------------------------------------------------------------------------- */

function assertRequest(condition, code, message, status = "fail-closed") {
  if (!condition) fail(code, message, status);
}

export class ImportFeatureService {
  constructor({ documentId = "doc-interop", naming = null } = {}) {
    this.documentId = documentId;
    this.naming = naming ?? new PlatformIdService({ documentId });
    if (this.naming.documentId !== documentId) {
      throw new TypeError("naming service documentId must match the import service documentId");
    }
    this.features = [];
    this.outputs = new Map();
    this.downstreamRefs = [];
    this.undoGroups = new Map();
    this._featureSerial = 0;
    this._groupSerial = 0;
    this.lastHealthyHash = digestOf(this.snapshotModel());
  }

  _nextFeatureId() {
    this._featureSerial += 1;
    return `feature-import-${String(this._featureSerial).padStart(4, "0")}`;
  }

  _nextGroupId(prefix) {
    this._groupSerial += 1;
    return `undo-${prefix}-${String(this._groupSerial).padStart(4, "0")}`;
  }

  snapshotModel() {
    return clone({
      features: this.features,
      outputs: [...this.outputs.values()],
      downstreamRefs: this.downstreamRefs,
    });
  }

  snapshotState() {
    return clone({
      documentId: this.documentId,
      features: this.features,
      outputs: [...this.outputs.values()],
      downstreamRefs: this.downstreamRefs,
      undoGroups: [...this.undoGroups.values()],
      featureSerial: this._featureSerial,
      groupSerial: this._groupSerial,
      lastHealthyHash: this.lastHealthyHash,
      naming: this.naming.exportState(),
    });
  }

  _restoreExactState(state) {
    if (state.documentId !== this.documentId) throw new TypeError("document mismatch");
    this.features = clone(state.features);
    this.outputs = new Map(clone(state.outputs).map((output) => [output.platformId, output]));
    this.downstreamRefs = clone(state.downstreamRefs);
    this.undoGroups = new Map(clone(state.undoGroups).map((group) => [group.groupId, group]));
    this._featureSerial = state.featureSerial;
    this._groupSerial = state.groupSerial;
    this.lastHealthyHash = state.lastHealthyHash;
    this.naming.restoreExactState(state.naming);
  }

  _restoreUndoState(state) {
    if (state.documentId !== this.documentId) throw new TypeError("document mismatch");
    const featureHighWater = this._featureSerial;
    const groupHighWater = this._groupSerial;
    this.features = clone(state.features);
    this.outputs = new Map(clone(state.outputs).map((output) => [output.platformId, output]));
    this.downstreamRefs = clone(state.downstreamRefs);
    this.undoGroups = new Map(clone(state.undoGroups).map((group) => [group.groupId, group]));
    this._featureSerial = Math.max(featureHighWater, state.featureSerial);
    this._groupSerial = Math.max(groupHighWater, state.groupSerial);
    this.lastHealthyHash = state.lastHealthyHash;
    this.naming.restoreUndoState(state.naming);
  }

  addDownstreamRef({ refId, platformId, kind = "body", ownerFeatureId = "feature-downstream" }) {
    assertRequest(typeof refId === "string" && refId.length > 0, "ERR_DOWNSTREAM_REF", "refId is required", "unsupported");
    assertRequest(typeof platformId === "string" && platformId.length > 0, "ERR_DOWNSTREAM_REF", "platformId is required", "unsupported");
    const active = this.naming.getActive(platformId);
    if (!active) fail("ERR_DOWNSTREAM_REF", `downstream reference targets an inactive platformId: ${platformId}`, "stale");
    const ref = {
      refId,
      platformId,
      kind,
      ownerFeatureId,
      status: "resolved",
      resolvedPlatformId: platformId,
      reason: null,
      candidates: [],
    };
    this.downstreamRefs.push(ref);
    return clone(ref);
  }

  _buildOutput({ platformId, featureId, importRevision, entity, translation, request }) {
    return {
      platformId,
      featureId,
      portId: "result",
      outputRevision: `import-r${importRevision}`,
      outputKind: "body",
      sourceEntityKind: entity.sourceEntityKind ?? "body",
      geometryKind: entity.geometryKind,
      payloadTag: entity.payloadTag,
      payload: clone(entity.payload ?? null),
      exactness: translation.exactness,
      origin: "imported",
      declaredDisplayOnly: entity.displayOnlyDeclared === true,
      provenance: {
        origin: "imported",
        importFeatureId: featureId,
        importRevision,
        sourceEntityKey: entity.sourceEntityKey,
        sourceEntityKind: entity.sourceEntityKind ?? "body",
        sourceRevision: translation.sourceRevision,
        sourceHash: request.sourceHash,
        sourceArtifactRef: request.sourceArtifactRef,
        translator: clone(translation.translator),
        sourceLineage: clone(entity.sourceLineage ?? []),
      },
    };
  }

  _buildImportPlan(request) {
    if (!request || typeof request !== "object") fail("ERR_IMPORT_REQUEST", "import request is required", "unsupported");
    if (request.identityMode !== undefined && request.identityMode !== "regenerate") {
      fail(
        "ERR_SOURCE_IDENTITY_REUSE",
        "source identifiers cannot become document persistent identities",
        "fail-closed",
      );
    }
    if (request.provenanceMode !== undefined && request.provenanceMode !== "imported") {
      fail("ERR_IMPORT_PROVENANCE_REQUIRED", "import outputs must carry origin:imported provenance", "fail-closed");
    }
    if (request.geometryKindOverride !== undefined || request.forceExactness !== undefined) {
      fail("ERR_KIND_FABRICATION", "import cannot relabel translated geometry or exactness", "fail-closed");
    }
    const translation = request.translation;
    assertTranslationValid(translation);
    if (translation.status !== "succeeded") {
      fail("ERR_TRANSLATION_NOT_COMPLETE", "import evaluation requires a succeeded translation", "fail-closed");
    }
    if (typeof request.sourceHash !== "string" || !/^sha256:[0-9a-f]+$/.test(request.sourceHash)) {
      fail("ERR_JOB_REQUEST", "import request requires a sha256 sourceHash", "unsupported");
    }
    if (translation.sourceHash !== undefined && translation.sourceHash !== request.sourceHash) {
      fail("ERR_SOURCE_HASH_MISMATCH", "translation sourceHash differs from the source artifact hash", "stale");
    }
    if (typeof translation.sourceRevision !== "string" || translation.sourceRevision.length === 0) {
      fail("ERR_MISSING_SOURCE_REVISION", "import requires source-revision metadata", "fail-closed");
    }
    const materialization = validateMaterializedOutputs(
      translation,
      (translation.sourceEntities ?? []).map((entity, index) => ({
        platformId: `preview-${index}`,
        geometryKind: entity.geometryKind,
        payloadTag: entity.payloadTag,
        payload: entity.payload,
        exactness: translation.exactness,
        displayOnly: entity.payload?.displayOnly === true && entity.displayOnlyDeclared !== true,
        provenance: { sourceEntityKey: entity.sourceEntityKey },
      })),
    );
    if (!materialization.ok) {
      const failure = materialization.failures[0];
      fail(failure.code, failure.message, "fail-closed", materialization.failures);
    }
    return {
      translation,
      entities: translation.sourceEntities,
      featureId: this._nextFeatureId(),
    };
  }

  commitImport(request) {
    const initial = this.snapshotState();
    let plan;
    try {
      plan = this._buildImportPlan(request);
    } catch (error) {
      // _buildImportPlan is pure: no model, naming or allocator mutation occurred.
      throw error;
    }

    const featureId = plan.featureId;
    const importRevision = 1;
    const groupId = this._nextGroupId("import");
    try {
      const records = plan.entities.map((entity) => this.naming.allocateImported({
        entityKind: entity.sourceEntityKind ?? "body",
        sourceEntityKey: entity.sourceEntityKey,
        importFeatureId: featureId,
        importRevision,
      }));
      const outputs = records.map((record, index) => this._buildOutput({
        platformId: record.platformId,
        featureId,
        importRevision,
        entity: plan.entities[index],
        translation: plan.translation,
        request,
      }));
      const validation = validateMaterializedOutputs(plan.translation, outputs);
      if (!validation.ok) {
        const failure = validation.failures[0];
        fail(failure.code, failure.message, "fail-closed", validation.failures);
      }
      const identityValidation = validateGeneratedIdentity(
        outputs,
        plan.translation.sourceEntities,
        this.documentId,
      );
      if (!identityValidation.ok) {
        const failure = identityValidation.failures[0];
        fail(failure.code, failure.message, "fail-closed", identityValidation.failures);
      }

      const feature = {
        featureId,
        type: "import",
        origin: "imported",
        importRevision,
        historyPosition: this.features.length + 1,
        params: {
          sourceArtifactRef: request.sourceArtifactRef,
          sourceHash: request.sourceHash,
          format: request.format,
          unitPolicy: clone(request.unitPolicy ?? { unitSystem: "mm" }),
          coordinatePolicy: clone(request.coordinatePolicy ?? { mode: "as-authored" }),
          assemblyPolicy: clone(request.assemblyPolicy ?? { mode: "preserve" }),
          importRevision,
          translator: clone(plan.translation.translator),
          exactness: plan.translation.exactness,
          sourceRevision: plan.translation.sourceRevision,
        },
        outputPlatformIds: outputs.map((output) => output.platformId),
        provenance: {
          origin: "imported",
          importFeatureId: featureId,
          sourceHash: request.sourceHash,
          sourceRevision: plan.translation.sourceRevision,
          translator: clone(plan.translation.translator),
        },
        revisions: [{
          importRevision,
          sourceHash: request.sourceHash,
          sourceRevision: plan.translation.sourceRevision,
          translator: clone(plan.translation.translator),
          exactness: plan.translation.exactness,
          artifactLocators: (plan.translation.resultArtifacts ?? []).map((artifact) => artifact.locator),
          sourceEntityKeys: plan.translation.sourceEntities.map((entity) => entity.sourceEntityKey),
          outputPlatformIds: outputs.map((output) => output.platformId),
        }],
      };
      const provenanceValidation = validateImportOutputProvenance(outputs, feature);
      if (!provenanceValidation.ok) {
        fail(provenanceValidation.failures[0].code, provenanceValidation.failures[0].message, "fail-closed", provenanceValidation.failures);
      }

      this.features.push(feature);
      for (const output of outputs) this.outputs.set(output.platformId, output);
      this.undoGroups.set(groupId, {
        groupId,
        kind: "import",
        featureId,
        outputPlatformIds: outputs.map((output) => output.platformId),
      });
      this.lastHealthyHash = digestOf(this.snapshotModel());
      return {
        status: "committed",
        feature: clone(feature),
        outputs: clone(outputs),
        provenance: clone(feature.provenance),
        undoGroupId: groupId,
        writes: 1 + outputs.length,
        namingHighWaterMark: this.naming.highWaterMark,
      };
    } catch (error) {
      this._restoreExactState(initial);
      throw error;
    }
  }

  undoImport(groupId, { mode = "atomic" } = {}) {
    if (mode !== "atomic") {
      return {
        status: "rejected",
        code: "ERR_PARTIAL_UNDO",
        reason: "partial-undo",
        message: "import history and generated outputs must share one undo boundary",
        writes: 0,
      };
    }
    const group = this.undoGroups.get(groupId);
    if (!group || group.kind !== "import") {
      fail("ERR_UNKNOWN_UNDO_GROUP", `unknown import undo group: ${groupId}`, "stale");
    }
    const feature = this.features.find((entry) => entry.featureId === group.featureId);
    if (!feature) fail("ERR_UNKNOWN_IMPORT_FEATURE", `unknown import feature: ${group.featureId}`, "stale");
    for (const platformId of group.outputPlatformIds) {
      this.outputs.delete(platformId);
      this.naming.tombstone(platformId, "undo-retired");
    }
    this.features = this.features.filter((entry) => entry.featureId !== group.featureId);
    this.undoGroups.delete(groupId);
    for (const ref of this.downstreamRefs) {
      if (group.outputPlatformIds.includes(ref.platformId)) {
        ref.status = "stale";
        ref.resolvedPlatformId = null;
        ref.reason = "import-undone";
        ref.candidates = [];
      }
    }
    this.lastHealthyHash = digestOf(this.snapshotModel());
    const atomic = validateImportUndoAtomicity(this.snapshotModel(), {
      featureId: group.featureId,
      outputPlatformIds: group.outputPlatformIds,
    });
    return {
      status: "undone",
      groupId,
      featureId: group.featureId,
      outputsRemoved: group.outputPlatformIds.length,
      writes: 1 + group.outputPlatformIds.length,
      namingHighWaterMark: this.naming.highWaterMark,
      orphanedValidOutputs: [...this.outputs.values()].filter((output) => output.featureId === group.featureId).length,
      atomic,
    };
  }

  commitReimport(request) {
    if (!request || typeof request !== "object") fail("ERR_REIMPORT_REQUEST", "reimport request is required", "unsupported");
    for (const field of ["geometryFallback", "retargetBy", "nearestGeometry", "signatureFallback"]) {
      if (has(request, field)) {
        fail(
          "ERR_GEOMETRY_FALLBACK_FORBIDDEN",
          "re-import remap must use explicit source lineage; geometry-signature retargeting is forbidden",
          "fail-closed",
        );
      }
    }
    if (request.geometryKindOverride !== undefined || request.forceExactness !== undefined) {
      fail("ERR_KIND_FABRICATION", "reimport cannot relabel translated geometry or exactness", "fail-closed");
    }
    const feature = this.features.find((entry) => entry.featureId === request.featureId);
    if (!feature) fail("ERR_UNKNOWN_IMPORT_FEATURE", `unknown import feature: ${request.featureId}`, "stale");
    if (feature.origin !== "imported") fail("ERR_IMPORT_PROVENANCE_REQUIRED", "reimport requires an imported feature", "stale");
    const translation = request.translation;
    assertTranslationValid(translation);
    if (translation.status !== "succeeded") fail("ERR_TRANSLATION_NOT_COMPLETE", "reimport requires a succeeded translation", "fail-closed");
    if (typeof request.sourceHash !== "string" || !/^sha256:[0-9a-f]+$/.test(request.sourceHash)) {
      fail("ERR_JOB_REQUEST", "reimport requires a sha256 sourceHash", "unsupported");
    }
    if (translation.sourceHash !== undefined && translation.sourceHash !== request.sourceHash) {
      fail("ERR_SOURCE_HASH_MISMATCH", "translation sourceHash differs from the source artifact hash", "stale");
    }
    const nextRevision = feature.importRevision + 1;
    const newByKey = new Map(translation.sourceEntities.map((entity) => [entity.sourceEntityKey, entity]));
    const oldRecords = this.naming.listActive({ importFeatureId: feature.featureId })
      .filter((record) => record.origin === "imported");
    const oldByKey = new Map(oldRecords.map((record) => [record.sourceEntityKey, record]));

    const mapTargets = new Map();
    for (const entry of request.sourceKeyMap ?? []) {
      if (!entry || typeof entry.oldSourceKey !== "string" || entry.oldSourceKey.length === 0) {
        fail("ERR_SOURCE_MAP_INVALID", "sourceKeyMap entries require oldSourceKey", "unsupported");
      }
      const targets = Array.isArray(entry.newSourceKeys)
        ? entry.newSourceKeys
        : (typeof entry.newSourceKey === "string" ? [entry.newSourceKey] : []);
      if (targets.length === 0) fail("ERR_STALE_SOURCE_MAP", `no new identity for ${entry.oldSourceKey}`, "stale");
      if (targets.length > 1) {
        fail(
          "ERR_AMBIGUOUS_SOURCE_MAP",
          `split mapping for ${entry.oldSourceKey} is ambiguous in this slice; one-to-one lineage is required`,
          "ambiguous",
        );
      }
      if (mapTargets.has(entry.oldSourceKey)) {
        fail("ERR_AMBIGUOUS_SOURCE_MAP", `duplicate mapping for ${entry.oldSourceKey}`, "ambiguous");
      }
      for (const target of targets) {
        if (!newByKey.has(target)) {
          fail("ERR_STALE_SOURCE_MAP", `mapped source key ${target} is absent from the new translation`, "stale");
        }
      }
      mapTargets.set(entry.oldSourceKey, targets);
    }
    const reverseTargets = new Map();
    for (const [oldSourceKey, targets] of mapTargets) {
      for (const target of targets) {
        if (reverseTargets.has(target)) {
          fail("ERR_AMBIGUOUS_SOURCE_MAP", `new source key ${target} is claimed by multiple old keys`, "ambiguous");
        }
        reverseTargets.set(target, oldSourceKey);
      }
    }

    const assignments = [];
    for (const [sourceEntityKey, entity] of newByKey) {
      if (reverseTargets.has(sourceEntityKey)) {
        const oldSourceKey = reverseTargets.get(sourceEntityKey);
        const record = oldByKey.get(oldSourceKey);
        if (!record) fail("ERR_STALE_SOURCE_MAP", `mapping source ${oldSourceKey} has no active target identity`, "stale");
        assignments.push({ sourceEntityKey, entity, platformId: record.platformId, mode: "mapped", oldSourceKey });
      } else if (oldByKey.has(sourceEntityKey) && !mapTargets.has(sourceEntityKey)) {
        const record = oldByKey.get(sourceEntityKey);
        assignments.push({ sourceEntityKey, entity, platformId: record.platformId, mode: "retained", oldSourceKey: sourceEntityKey });
      } else {
        assignments.push({ sourceEntityKey, entity, platformId: null, mode: "added", oldSourceKey: null });
      }
    }

    const assignedOldIds = new Set(assignments.filter((entry) => entry.platformId !== null).map((entry) => entry.platformId));
    const tombstonedOld = oldRecords.filter((record) => !assignedOldIds.has(record.platformId));
    const oldIdToNewId = new Map();
    for (const assignment of assignments) {
      if (assignment.platformId !== null && assignment.oldSourceKey !== null) {
        const oldRecord = oldByKey.get(assignment.oldSourceKey);
        if (oldRecord) oldIdToNewId.set(oldRecord.platformId, assignment.platformId);
      }
    }

    const prospectiveDownstream = this.downstreamRefs.map((ref) => {
      if (this.outputs.has(ref.platformId)) {
        if (oldIdToNewId.has(ref.platformId)) {
          return { ...clone(ref), status: "resolved", resolvedPlatformId: oldIdToNewId.get(ref.platformId), reason: null, candidates: [] };
        }
        return { ...clone(ref), status: "stale", resolvedPlatformId: null, reason: "missing-mapping", candidates: [] };
      }
      const active = this.naming.getActive(ref.platformId);
      if (active) {
        return { ...clone(ref), status: "resolved", resolvedPlatformId: active.platformId, reason: null, candidates: [] };
      }
      return { ...clone(ref), status: "stale", resolvedPlatformId: null, reason: "missing", candidates: [] };
    });
    const unresolved = prospectiveDownstream.filter((ref) => ref.status !== "resolved");
    if (unresolved.length > 0 && request.allowExplicitStale !== true) {
      fail(
        "ERR_UNRESOLVED_DOWNSTREAM_REF",
        "reimport has unresolved downstream references; commit requires explicit stale acknowledgement",
        "stale",
        unresolved.map((ref) => ({ refId: ref.refId, reason: ref.reason })),
      );
    }

    const initial = this.snapshotState();
    const groupId = this._nextGroupId("reimport");
    try {
      const newOutputs = [];
      const createdPlatformIds = [];
      for (const assignment of assignments) {
        let platformId = assignment.platformId;
        if (platformId === null) {
          const record = this.naming.allocateImported({
            entityKind: assignment.entity.sourceEntityKind ?? "body",
            sourceEntityKey: assignment.sourceEntityKey,
            importFeatureId: feature.featureId,
            importRevision: nextRevision,
          });
          platformId = record.platformId;
          assignment.platformId = platformId;
          createdPlatformIds.push(platformId);
        } else {
          this.naming.remapActive(platformId, {
            sourceEntityKey: assignment.sourceEntityKey,
            importRevision: nextRevision,
          });
        }
        const output = this._buildOutput({
          platformId,
          featureId: feature.featureId,
          importRevision: nextRevision,
          entity: assignment.entity,
          translation,
          request,
        });
        newOutputs.push(output);
      }
      for (const record of tombstonedOld) this.naming.tombstone(record.platformId, "reimport-missing");
      for (const record of tombstonedOld) this.outputs.delete(record.platformId);
      for (const output of newOutputs) this.outputs.set(output.platformId, output);

      const validation = validateMaterializedOutputs(translation, newOutputs);
      if (!validation.ok) {
        const failure = validation.failures[0];
        fail(failure.code, failure.message, "fail-closed", validation.failures);
      }
      const identityValidation = validateGeneratedIdentity(newOutputs, translation.sourceEntities, this.documentId);
      if (!identityValidation.ok) {
        const failure = identityValidation.failures[0];
        fail(failure.code, failure.message, "fail-closed", identityValidation.failures);
      }

      feature.importRevision = nextRevision;
      feature.outputPlatformIds = newOutputs.map((output) => output.platformId);
      feature.params.sourceArtifactRef = request.sourceArtifactRef ?? feature.params.sourceArtifactRef;
      feature.params.sourceHash = request.sourceHash;
      feature.params.format = request.format ?? feature.params.format;
      feature.params.importRevision = nextRevision;
      feature.params.translator = clone(translation.translator);
      feature.params.exactness = translation.exactness;
      feature.params.sourceRevision = translation.sourceRevision;
      feature.provenance.sourceHash = request.sourceHash;
      feature.provenance.sourceRevision = translation.sourceRevision;
      feature.provenance.translator = clone(translation.translator);
      feature.revisions.push({
        importRevision: nextRevision,
        sourceHash: request.sourceHash,
        sourceRevision: translation.sourceRevision,
        translator: clone(translation.translator),
        exactness: translation.exactness,
        artifactLocators: (translation.resultArtifacts ?? []).map((artifact) => artifact.locator),
        sourceEntityKeys: translation.sourceEntities.map((entity) => entity.sourceEntityKey),
        outputPlatformIds: newOutputs.map((output) => output.platformId),
      });
      this.downstreamRefs = prospectiveDownstream;
      this.undoGroups.set(groupId, {
        groupId,
        kind: "reimport",
        featureId: feature.featureId,
        previousRevision: nextRevision - 1,
        snapshot: initial,
        addedPlatformIds: createdPlatformIds,
      });
      this.lastHealthyHash = digestOf(this.snapshotModel());

      const idMap = [];
      for (const record of oldRecords) {
        const assignment = assignments.find((entry) => entry.oldSourceKey === record.sourceEntityKey);
        idMap.push({
          oldSourceKey: record.sourceEntityKey,
          oldPlatformId: record.platformId,
          newSourceKey: assignment?.sourceEntityKey ?? null,
          newPlatformId: assignment?.platformId ?? null,
          status: assignment ? "resolved" : "stale",
        });
      }
      for (const assignment of assignments) {
        if (assignment.mode === "added") {
          idMap.push({
            oldSourceKey: null,
            oldPlatformId: null,
            newSourceKey: assignment.sourceEntityKey,
            newPlatformId: assignment.platformId,
            status: "added",
          });
        }
      }

      return {
        status: "committed",
        featureId: feature.featureId,
        importRevision: nextRevision,
        idMap,
        retained: assignments.filter((entry) => entry.mode !== "added").map((entry) => entry.platformId),
        added: assignments.filter((entry) => entry.mode === "added").map((entry) => entry.platformId),
        tombstoned: tombstonedOld.map((record) => record.platformId),
        downstreamRefs: clone(prospectiveDownstream),
        staleCount: prospectiveDownstream.filter((ref) => ref.status === "stale").length,
        ambiguousCount: prospectiveDownstream.filter((ref) => ref.status === "ambiguous").length,
        oldRevisionRetained: feature.revisions.length >= 2,
        undoGroupId: groupId,
        writes: 1 + feature.outputPlatformIds.length + tombstonedOld.length,
        namingHighWaterMark: this.naming.highWaterMark,
      };
    } catch (error) {
      this._restoreExactState(initial);
      throw error;
    }
  }

  undoReimport(groupId) {
    const group = this.undoGroups.get(groupId);
    if (!group || group.kind !== "reimport") {
      fail("ERR_UNKNOWN_UNDO_GROUP", `unknown reimport undo group: ${groupId}`, "stale");
    }
    const snapshot = clone(group.snapshot);
    const currentPlatformIds = this.naming.listActive().map((record) => record.platformId);
    const snapshotPlatformIds = new Set(snapshot.naming.records.map((record) => record.platformId));
    const retiredPlatformIds = currentPlatformIds.filter((platformId) => !snapshotPlatformIds.has(platformId));
    this._restoreUndoState(snapshot);
    this.undoGroups.delete(groupId);
    const feature = this.features.find((entry) => entry.featureId === group.featureId);
    return {
      status: "undone",
      groupId,
      featureId: group.featureId,
      importRevision: feature ? feature.importRevision : null,
      restoredPlatformIds: (feature ? feature.outputPlatformIds : []).slice(),
      retiredPlatformIds,
      writes: 1 + retiredPlatformIds.length,
      namingHighWaterMark: this.naming.highWaterMark,
    };
  }
}

export function validateImportUndoAtomicity(state, expected) {
  const featureId = expected?.featureId;
  const expectedOutputIds = expected?.outputPlatformIds ?? [];
  const features = state?.features ?? [];
  const outputs = state?.outputs ?? [];
  const featurePresent = features.some((feature) => feature.featureId === featureId);
  const activeOutputs = outputs.filter((output) => output.featureId === featureId);
  const activeIds = new Set(activeOutputs.map((output) => output.platformId));
  const expectedIds = new Set(expectedOutputIds);
  const allExpectedActive = expectedOutputIds.length > 0 && expectedOutputIds.every((id) => activeIds.has(id));
  const noUnexpected = [...activeIds].every((id) => expectedIds.has(id));
  if (!featurePresent && activeOutputs.length === 0) {
    return { ok: true, reason: null, featurePresent: false, outputCount: 0 };
  }
  if (featurePresent && activeOutputs.length === 0) {
    return { ok: false, reason: "feature-without-outputs", featurePresent: true, outputCount: 0 };
  }
  if (!featurePresent && activeOutputs.length > 0) {
    return { ok: false, reason: "orphan-outputs", featurePresent: false, outputCount: activeOutputs.length };
  }
  if (featurePresent && allExpectedActive && noUnexpected && activeOutputs.length === expectedOutputIds.length) {
    return { ok: true, reason: null, featurePresent: true, outputCount: activeOutputs.length };
  }
  return { ok: false, reason: "mixed-undo", featurePresent, outputCount: activeOutputs.length };
}

/* ------------------------------------------------------------------------- */
/* Output revisions and export                                               */
/* ------------------------------------------------------------------------- */

export function validateOutputRef(ref) {
  const failures = [];
  const add = (code, message) => failures.push({ code, message });
  if (!ref || typeof ref !== "object") {
    return { ok: false, failures: [{ code: "ERR_OUTPUT_REF_REQUIRED", message: "OutputRef is required" }] };
  }
  if (!ref.scope || typeof ref.scope !== "object") {
    add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope is required");
  } else {
    for (const field of OUTPUT_REF_SCOPE_FIELDS) {
      if (ref.scope[field] === undefined || ref.scope[field] === null || ref.scope[field] === "") {
        add("ERR_OUTPUT_REF_SCOPE", `OutputRef.scope.${field} is required`);
      }
    }
    if (typeof ref.scope.versionRef === "string" && /^(head|latest|current|live)$/i.test(ref.scope.versionRef)) {
      add("ERR_HEAD_FALLBACK", "OutputRef.scope.versionRef must pin an exact version");
    }
  }
  for (const field of ["featureId", "portId", "outputRevision"]) {
    if (typeof ref[field] !== "string" || ref[field].length === 0) {
      add("ERR_OUTPUT_REF_INVALID", `OutputRef.${field} is required`);
    }
  }
  if (typeof ref.outputRevision === "string" && /^(head|latest|current|live)$/i.test(ref.outputRevision)) {
    add("ERR_HEAD_FALLBACK", "OutputRef.outputRevision must pin an exact revision");
  }
  return { ok: failures.length === 0, failures };
}

export function validateSnapshotContext(context) {
  const failures = [];
  const add = (code, message) => failures.push({ code, message });
  if (!context || typeof context !== "object") {
    return { ok: false, failures: [{ code: "ERR_SNAPSHOT_CONTEXT", message: "snapshot context is required" }] };
  }
  for (const field of SNAPSHOT_CONTEXT_FIELDS) {
    if (context[field] === undefined || context[field] === null || context[field] === "") {
      add("ERR_SNAPSHOT_CONTEXT", `snapshotContext.${field} is required`);
    }
  }
  if (!Number.isSafeInteger(context.journalSeq) || context.journalSeq < 0) {
    add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.journalSeq must be a non-negative integer");
  }
  if (typeof context.versionRef === "string" && /^(head|latest|current|live)$/i.test(context.versionRef)) {
    add("ERR_HEAD_FALLBACK", "snapshotContext.versionRef must pin an exact version");
  }
  return { ok: failures.length === 0, failures };
}

export class OutputRevisionStore {
  constructor() {
    this._records = new Map();
    this.readLog = [];
  }

  static keyOf(ref) {
    const validation = validateOutputRef(ref);
    if (!validation.ok) {
      throw new InteropError(validation.failures[0].code, validation.failures[0].message, {
        status: "fail-closed",
        details: validation.failures,
      });
    }
    return stableStringify({
      scope: ref.scope,
      featureId: ref.featureId,
      portId: ref.portId,
      outputRevision: ref.outputRevision,
    });
  }

  putRevision({
    outputRef,
    state = "valid",
    artifactLocator,
    snapshotContext,
    geometryKind = "solid",
    exactness = "exact",
    payloadTag = "brep/synthetic",
    provenance = null,
  }) {
    const refValidation = validateOutputRef(outputRef);
    if (!refValidation.ok) {
      throw new InteropError(refValidation.failures[0].code, refValidation.failures[0].message, {
        status: "fail-closed",
        details: refValidation.failures,
      });
    }
    const contextValidation = validateSnapshotContext(snapshotContext);
    if (!contextValidation.ok) {
      throw new InteropError(contextValidation.failures[0].code, contextValidation.failures[0].message, {
        status: "fail-closed",
        details: contextValidation.failures,
      });
    }
    if (!REVISION_STATES.includes(state)) {
      fail("ERR_REVISION_STATE", `invalid revision state: ${state}`, "unsupported");
    }
    if (typeof artifactLocator !== "string" || !/^sha256:[0-9a-f]+$/.test(artifactLocator)) {
      fail("ERR_REVISION_ARTIFACT", "artifactLocator must be sha256-prefixed hex", "unsupported");
    }
    const record = {
      outputRef: clone(outputRef),
      state,
      artifactLocator,
      snapshotContext: clone(snapshotContext),
      geometryKind,
      exactness,
      payloadTag,
      provenance: clone(provenance),
    };
    this._records.set(OutputRevisionStore.keyOf(outputRef), record);
    return clone(record);
  }

  _get(ref) {
    const record = this._records.get(OutputRevisionStore.keyOf(ref));
    return record ? clone(record) : null;
  }

  get(ref) {
    return this._get(ref);
  }

  read(ref, { pinned = true } = {}) {
    const record = this._get(ref);
    this.readLog.push({
      featureId: ref.featureId,
      portId: ref.portId,
      outputRevision: ref.outputRevision,
      state: record ? record.state : "missing",
      pinned,
    });
    return record;
  }

  list() {
    return [...this._records.values()].map(clone);
  }
}

export class ExportService {
  constructor({ registry, revisions, idPrefix = "export-job" } = {}) {
    if (!(registry instanceof IoRegistry)) fail("ERR_EXPORT_REQUEST", "ExportService requires an IoRegistry", "unsupported");
    if (!(revisions instanceof OutputRevisionStore)) fail("ERR_EXPORT_REQUEST", "ExportService requires an OutputRevisionStore", "unsupported");
    this.registry = registry;
    this.revisions = revisions;
    this._jobs = new Map();
    this._idempotency = new Map();
    this._serial = 0;
    this._idPrefix = idPrefix;
  }

  get size() {
    return this._jobs.size;
  }

  export(request) {
    this.registry.assertNeutral(request, "exportRequest");
    const { idempotencyKey, ...payload } = request ?? {};
    if (typeof idempotencyKey !== "string" || idempotencyKey.length === 0) {
      fail("ERR_JOB_REQUEST", "export idempotencyKey is required", "unsupported");
    }
    const canonical = stableStringify(payload);
    const existingId = this._idempotency.get(idempotencyKey);
    if (existingId !== undefined) {
      const existing = this._jobs.get(existingId);
      if (existing.canonical !== canonical) {
        fail("ERR_IDEMPOTENCY_CONFLICT", "export idempotencyKey was reused with a different payload", "blocked");
      }
      return { ...clone(existing.result), deduplicated: true };
    }

    let resolved;
    try {
      resolved = this.registry.resolve({
        format: request.format,
        direction: "export",
        backendId: request.backendId,
        backendVersion: request.backendVersion,
        spiVersion: request.spiVersion,
      });
    } catch (error) {
      if (error instanceof InteropError) {
        return {
          status: "rejected",
          code: error.code,
          reason: error.status,
          message: error.message,
          job: null,
          manifest: null,
          artifact: null,
          readLog: [],
          modelWrites: 0,
          deduplicated: false,
        };
      }
      throw error;
    }

    this._serial += 1;
    const job = new ImportExportJob({
      jobId: `${this._idPrefix}-${String(this._serial).padStart(4, "0")}`,
      idempotencyKey,
      actor: request.actor,
      tenant: request.tenant,
      direction: "export",
      format: request.format,
      sourceOutputRefs: request.sourceOutputRefs,
      snapshotContext: request.snapshotContext,
      targetDocumentRef: request.targetDocumentRef,
      translator: {
        backendId: resolved.capability.backendId,
        backendVersion: resolved.capability.backendVersion,
        spiVersion: resolved.capability.spiVersion,
        exactness: resolved.format.exactness,
      },
      limits: { maxSourceBytes: 0, maxWorkUnits: 0 },
    });
    job.transition("queued", { queue: SPATIAL_PLANE });
    this._jobs.set(job.jobId, { job, canonical, result: null });
    this._idempotency.set(idempotencyKey, job.jobId);
    job.transition("running", { plane: SPATIAL_PLANE });
    const readStart = this.revisions.readLog.length;

    let failure = null;
    const reject = (code, reason, message) => {
      failure = { code, reason, message };
    };

    if (has(request, "sourceOutputRevision")) {
      reject("ERR_BARE_SOURCE_REVISION", "invalid", "export requires full sourceOutputRef(s), not a bare revision");
    }
    if (!failure && (request.fallbackPolicy !== undefined && request.fallbackPolicy !== "none")) {
      reject("ERR_EXPORT_FALLBACK_FORBIDDEN", "invalid", "export never substitutes head or last-healthy output");
    }
    if (!failure) {
      const contextValidation = validateSnapshotContext(request.snapshotContext);
      if (!contextValidation.ok) {
        reject(contextValidation.failures[0].code, "invalid", contextValidation.failures[0].message);
      }
    }
    if (!failure && (!Array.isArray(request.sourceOutputRefs) || request.sourceOutputRefs.length === 0)) {
      reject("ERR_OUTPUT_REF_REQUIRED", "invalid", "export requires at least one full OutputRef");
    }

    const records = [];
    if (!failure) {
      for (const ref of request.sourceOutputRefs) {
        const refValidation = validateOutputRef(ref);
        if (!refValidation.ok) {
          reject(refValidation.failures[0].code, "invalid", refValidation.failures[0].message);
          break;
        }
        const record = this.revisions.read(ref, { pinned: true });
        if (!record) {
          reject("ERR_OUTPUT_REVISION_MISSING", "stale", `output revision ${ref.outputRevision} does not exist`);
          break;
        }
        if (record.state !== "valid") {
          reject("ERR_OUTPUT_NOT_VALID", record.state, `output revision ${ref.outputRevision} is ${record.state}`);
          break;
        }
        if (stableStringify(record.snapshotContext) !== stableStringify(request.snapshotContext)) {
          reject("ERR_STALE_SNAPSHOT_CONTEXT", "stale", "export snapshot context does not match the pinned revision");
          break;
        }
        records.push(record);
      }
    }

    const readLog = this.revisions.readLog.slice(readStart);
    if (failure) {
      job.transition("failed", { code: failure.code });
      job.diagnostics.push(failure.message);
      const result = {
        status: "rejected",
        code: failure.code,
        reason: failure.reason,
        message: failure.message,
        job: job.snapshot(),
        manifest: null,
        artifact: null,
        readLog,
        modelWrites: 0,
        deduplicated: false,
      };
      this._jobs.get(job.jobId).result = result;
      return clone(result);
    }

    const artifactLocator = digestOf({
      sourceOutputRefs: request.sourceOutputRefs,
      sourceArtifacts: records.map((record) => record.artifactLocator),
      format: request.format,
      translator: job.translator,
      snapshotContext: request.snapshotContext,
    });
    const exactness = records.every((record) => record.exactness === records[0].exactness)
      ? records[0].exactness
      : "mixed";
    const manifest = {
      manifestVersion: 1,
      jobId: job.jobId,
      artifactLocator,
      sourceOutputRefs: clone(request.sourceOutputRefs),
      sourceSnapshotContext: clone(request.snapshotContext),
      sourceArtifactLocators: records.map((record) => record.artifactLocator),
      geometryKinds: records.map((record) => record.geometryKind),
      exactness,
      translator: clone(job.translator),
      provenance: {
        origin: "exported",
        sourceOutputRefs: clone(request.sourceOutputRefs),
        sourceRevisions: records.map((record) => record.outputRef.outputRevision),
        sourceArtifactLocators: records.map((record) => record.artifactLocator),
        createdByJobId: job.jobId,
      },
    };
    job.resultCasLocators = [artifactLocator];
    job.transition("succeeded", { artifactLocator });
    const result = {
      status: "exported",
      code: null,
      reason: null,
      message: null,
      job: job.snapshot(),
      manifest,
      artifact: { locator: artifactLocator, byteLength: artifactLocator.length },
      readLog,
      modelWrites: 0,
      deduplicated: false,
    };
    this._jobs.get(job.jobId).result = result;
    return clone(result);
  }
}

/* ------------------------------------------------------------------------- */
/* Deterministic translator backend factory                                  */
/* ------------------------------------------------------------------------- */

export function createTranslatorBackend({
  backendId = "synthetic-translator",
  backendVersion = "1.0.0",
  formats,
  translate,
} = {}) {
  return {
    capability: {
      spiVersion: SPI_VERSION,
      backendId,
      backendVersion,
      formats: clone(formats ?? []),
      assemblySupport: false,
      unitSupport: true,
      sourceIdentitySupport: true,
    },
    translate,
  };
}
