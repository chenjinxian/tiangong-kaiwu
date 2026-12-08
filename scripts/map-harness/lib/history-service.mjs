/**
 * Synthetic reference model for MAP-I4 (ordered history + dependency DAG +
 * typed ports; no hidden cache read).
 *
 * Tooling only: not product code and not a live-stack substitute. Anchor
 * contract: ADR-MAP-08 (unique historyPosition, ordered feature list with a
 * dependency DAG used only for legality/cycle/dirty closure, feature-owned
 * typed ports, illegal reorder rejected with zero writes, explicit external
 * sources for Derived with no head/cache fallback).
 *
 * Properties exercised:
 * - user-visible order is the list order; every row has a stable rowId and a
 *   unique historyPosition that reorder may change while identities stay put;
 * - dependency edges point source -> consumer; forward/self edges and cycles
 *   are rejected by the application-level validator;
 * - dirty closure follows declared consumers only, never a hidden ambient
 *   cache and never an unrelated row;
 * - typed ports have one owning producer; consumers bind an exact output
 *   revision and a compatible port type;
 * - a producer edit invalidates bindings at older output revisions; resolution
 *   never silently reads the latest revision;
 * - evaluation with an ambient (undeclared) cache key fails closed, while a
 *   fully pinned Derived external source with a declared key succeeds.
 *
 * Deterministic: no clock, randomness, network, or live services.
 */
import { createHash } from "node:crypto";

export const HISTORY_SERVICE_VERSION = "map-history-harness/1";

const clone = (value) => structuredClone(value);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function digestOf(value) {
  return `sha256:${createHash("sha256").update(stableStringify(value)).digest("hex")}`;
}

function fail(code, extra = {}) {
  return { ok: false, code, writes: 0, ...extra };
}

export function makeRow({
  rowId,
  kind = "feature",
  inputs = [],
  ports = [{ portId: "body", type: "bodySet" }],
  externalSource = null,
} = {}) {
  return {
    rowId,
    kind,
    inputs: clone(inputs),
    ports: clone(ports),
    externalSource: clone(externalSource),
    outputRevision: 1,
    status: "active",
  };
}

function indexByRowId(rows) {
  const index = new Map();
  for (const [position, row] of rows.entries()) index.set(row.rowId, position);
  return index;
}

function cycleChain(rows, index) {
  const colors = new Map();
  const stack = [];
  let found = null;
  const visit = (rowId) => {
    if (found) return;
    colors.set(rowId, 1);
    stack.push(rowId);
    const row = rows[index.get(rowId)];
    for (const input of row?.inputs ?? []) {
      const sourceId = input?.sourceRowId;
      if (!index.has(sourceId)) continue;
      const color = colors.get(sourceId) ?? 0;
      if (color === 1) {
        const start = stack.indexOf(sourceId);
        found = [...stack.slice(start), sourceId];
        return;
      }
      if (color === 0) {
        visit(sourceId);
        if (found) return;
      }
    }
    stack.pop();
    colors.set(rowId, 2);
  };
  for (const row of rows) {
    if ((colors.get(row.rowId) ?? 0) === 0) visit(row.rowId);
    if (found) break;
  }
  return found;
}

/**
 * Application-level validator for ordered history rows. Cycle detection runs
 * first (for legacy/untrusted documents); then unique IDs/ports, input producer
 * existence, type compatibility, and forward/self edges are checked.
 */
export function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return fail("invalid-history", { diagnostics: [{ code: "empty-history" }] });
  }
  const diagnostics = [];
  const seenIds = new Set();
  for (const row of rows) {
    if (typeof row?.rowId !== "string" || row.rowId.length === 0) {
      diagnostics.push({ code: "invalid-row-id" });
    } else if (seenIds.has(row.rowId)) {
      diagnostics.push({ code: "duplicate-row-id", rowId: row.rowId });
    } else {
      seenIds.add(row.rowId);
    }
    const ports = Array.isArray(row?.ports) ? row.ports : [];
    const portIds = new Set();
    for (const port of ports) {
      if (typeof port?.portId !== "string" || typeof port?.type !== "string") {
        diagnostics.push({ code: "invalid-port", rowId: row?.rowId ?? null });
      } else if (portIds.has(port.portId)) {
        diagnostics.push({ code: "duplicate-port", rowId: row.rowId, portId: port.portId });
      } else {
        portIds.add(port.portId);
      }
    }
  }
  if (diagnostics.length > 0) {
    return fail(diagnostics[0].code, { diagnostics, order: rows.map((row) => row?.rowId ?? null) });
  }

  const index = indexByRowId(rows);
  const chain = cycleChain(rows, index);
  if (chain) {
    return fail("cycle", {
      diagnostics: [{ code: "cycle", chain }],
      order: rows.map((row) => row.rowId),
    });
  }

  const edges = [];
  for (const [targetIndex, row] of rows.entries()) {
    for (const input of row.inputs ?? []) {
      const sourceRowId = input?.sourceRowId;
      if (!index.has(sourceRowId)) {
        diagnostics.push({ code: "missing-input-row", rowId: row.rowId, sourceRowId: sourceRowId ?? null });
        continue;
      }
      const sourceIndex = index.get(sourceRowId);
      const source = rows[sourceIndex];
      if (sourceRowId === row.rowId) {
        diagnostics.push({ code: "self-reference", rowId: row.rowId });
        continue;
      }
      const port = (source.ports ?? []).find((entry) => entry.portId === input.portId);
      if (!port) {
        diagnostics.push({
          code: "missing-input-port",
          rowId: row.rowId,
          sourceRowId,
          portId: input.portId ?? null,
        });
        continue;
      }
      if (input.expectedType !== undefined && input.expectedType !== port.type) {
        diagnostics.push({
          code: "port-type-mismatch",
          rowId: row.rowId,
          sourceRowId,
          portId: input.portId,
          expectedType: input.expectedType,
          actualType: port.type,
        });
        continue;
      }
      if (sourceIndex >= targetIndex) {
        diagnostics.push({
          code: "forward-reference",
          rowId: row.rowId,
          sourceRowId,
          sourceHistoryPosition: sourceIndex + 1,
          targetHistoryPosition: targetIndex + 1,
        });
        continue;
      }
      edges.push({
        sourceRowId,
        portId: input.portId,
        targetRowId: row.rowId,
        type: port.type,
        sourceHistoryPosition: sourceIndex + 1,
        targetHistoryPosition: targetIndex + 1,
      });
    }
  }
  if (diagnostics.length > 0) {
    return fail(diagnostics[0].code, {
      diagnostics,
      order: rows.map((row) => row.rowId),
      edges,
    });
  }
  return {
    ok: true,
    code: null,
    diagnostics: [],
    order: rows.map((row) => row.rowId),
    edges,
  };
}

function normalizeRow(row) {
  if (row === null || typeof row !== "object" || Array.isArray(row)) return null;
  if (typeof row.rowId !== "string" || row.rowId.length === 0) return null;
  if (!Array.isArray(row.inputs) || !Array.isArray(row.ports) || row.ports.length === 0) return null;
  return makeRow(row);
}

function regeneratePortContent(row) {
  row.portContent = Object.fromEntries(
    row.ports.map((port) => [port.portId, `${row.rowId}:${port.portId}@${row.outputRevision}`]),
  );
}

export class HistoryModel {
  constructor({ workspaceId = "ws-history", untrustedRows = null } = {}) {
    this.workspaceId = workspaceId;
    this.rows = [];
    this.bindings = [];
    this.revision = 1;
    this.untrusted = untrustedRows !== null;
    if (untrustedRows !== null) {
      this.rows = clone(untrustedRows);
      for (const row of this.rows) regeneratePortContent(row);
    }
  }

  row(rowId) {
    return this.rows.find((entry) => entry.rowId === rowId) ?? null;
  }

  historyPositionOf(rowId) {
    const index = this.rows.findIndex((entry) => entry.rowId === rowId);
    return index < 0 ? null : index + 1;
  }

  order() {
    return this.rows.map((row) => row.rowId);
  }

  validateGraph() {
    return validateRows(this.rows);
  }

  insertRow(row, position = this.rows.length + 1) {
    const normalized = normalizeRow(row);
    if (normalized === null) return fail("invalid-row", { rowId: row?.rowId ?? null });
    if (this.rows.some((entry) => entry.rowId === normalized.rowId)) {
      return fail("duplicate-row", { rowId: normalized.rowId });
    }
    if (!Number.isSafeInteger(position) || position < 1 || position > this.rows.length + 1) {
      return fail("invalid-position", { position });
    }
    regeneratePortContent(normalized);
    const candidate = [...this.rows];
    candidate.splice(position - 1, 0, normalized);
    const validation = validateRows(candidate);
    if (!validation.ok) {
      return {
        ...fail(validation.code, {
          diagnostics: validation.diagnostics,
          rowId: normalized.rowId,
          requestedPosition: position,
        }),
        revision: this.revision,
        order: this.order(),
      };
    }
    this.rows = candidate;
    this.revision += 1;
    return {
      ok: true,
      code: null,
      rowId: normalized.rowId,
      historyPosition: this.historyPositionOf(normalized.rowId),
      revision: this.revision,
      order: this.order(),
      writes: 1,
    };
  }

  addRow(row) {
    return this.insertRow(row, this.rows.length + 1);
  }

  reorderRow(rowId, newPosition) {
    const currentIndex = this.rows.findIndex((entry) => entry.rowId === rowId);
    if (currentIndex < 0) return fail("unknown-row", { rowId });
    if (!Number.isSafeInteger(newPosition) || newPosition < 1 || newPosition > this.rows.length) {
      return fail("invalid-position", { position: newPosition });
    }
    if (newPosition === currentIndex + 1) {
      return {
        ok: true,
        code: null,
        rowId,
        oldHistoryPosition: currentIndex + 1,
        newHistoryPosition: newPosition,
        order: this.order(),
        revision: this.revision,
        writes: 0,
      };
    }
    const candidate = [...this.rows];
    const [moved] = candidate.splice(currentIndex, 1);
    candidate.splice(newPosition - 1, 0, moved);
    const validation = validateRows(candidate);
    if (!validation.ok) {
      return {
        ...fail(validation.code, {
          diagnostics: validation.diagnostics,
          rowId,
          requestedPosition: newPosition,
        }),
        revision: this.revision,
        order: this.order(),
        historyPositions: Object.fromEntries(
          this.rows.map((row, index) => [row.rowId, index + 1]),
        ),
      };
    }
    this.rows = candidate;
    this.revision += 1;
    return {
      ok: true,
      code: null,
      rowId,
      oldHistoryPosition: currentIndex + 1,
      newHistoryPosition: this.historyPositionOf(rowId),
      order: this.order(),
      revision: this.revision,
      writes: 1,
    };
  }

  dirtyClosure(changedRowIds) {
    if (!Array.isArray(changedRowIds) || changedRowIds.length === 0) {
      return fail("invalid-changed-set", { changedRowIds: changedRowIds ?? null });
    }
    const validation = this.validateGraph();
    if (!validation.ok) {
      return fail("graph-invalid", {
        diagnostics: validation.diagnostics,
        dirty: [],
      });
    }
    const ids = new Set(this.rows.map((row) => row.rowId));
    for (const changed of changedRowIds) {
      if (!ids.has(changed)) return fail("unknown-row", { rowId: changed });
    }
    const consumers = new Map(this.rows.map((row) => [row.rowId, []]));
    for (const row of this.rows) {
      for (const input of row.inputs ?? []) {
        consumers.get(input.sourceRowId)?.push(row.rowId);
      }
    }
    const visited = new Set(changedRowIds);
    const queue = [...changedRowIds];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const consumer of consumers.get(current) ?? []) {
        if (visited.has(consumer)) continue;
        visited.add(consumer);
        queue.push(consumer);
      }
    }
    const changedSet = new Set(changedRowIds);
    const byPosition = (left, right) => this.historyPositionOf(left) - this.historyPositionOf(right);
    const dirty = [...visited].filter((id) => !changedSet.has(id)).sort(byPosition);
    const affected = [...visited].sort(byPosition);
    return {
      ok: true,
      code: null,
      changed: [...changedRowIds].sort(byPosition),
      dirty,
      affected,
      unaffected: this.rows.map((row) => row.rowId).filter((id) => !visited.has(id)),
      fullHistoryRecompute: affected.length === this.rows.length,
      cacheReads: [],
      order: this.order(),
      writes: 0,
    };
  }

  bindConsumer({ consumerId, sourceRowId, portId, expectedType, outputRevision } = {}) {
    const source = this.row(sourceRowId);
    if (!source) return fail("unknown-source-row", { sourceRowId: sourceRowId ?? null });
    const port = (source.ports ?? []).find((entry) => entry.portId === portId);
    if (!port) return fail("missing-port", { sourceRowId, portId: portId ?? null });
    if (expectedType !== undefined && expectedType !== port.type) {
      return fail("port-type-mismatch", {
        sourceRowId,
        portId,
        expectedType,
        actualType: port.type,
      });
    }
    if (!Number.isSafeInteger(outputRevision) || outputRevision !== source.outputRevision) {
      return fail("stale-port-revision", {
        sourceRowId,
        portId,
        boundRevision: outputRevision ?? null,
        currentRevision: source.outputRevision,
        latestFallback: false,
      });
    }
    const binding = {
      bindingId: `bind-${this.bindings.length + 1}`,
      consumerId: consumerId ?? `consumer-${this.bindings.length + 1}`,
      sourceRowId,
      portId,
      expectedType: expectedType ?? port.type,
      outputRevision,
      status: "active",
    };
    this.bindings.push(binding);
    return {
      ok: true,
      code: null,
      binding: clone(binding),
      outputRef: { featureId: sourceRowId, portId, outputRevision },
      content: source.portContent[portId],
      writes: 0,
    };
  }

  produce(rowId) {
    const source = this.row(rowId);
    if (!source) return fail("unknown-row", { rowId });
    const validation = this.validateGraph();
    if (!validation.ok) return fail("graph-invalid", { diagnostics: validation.diagnostics });
    source.outputRevision += 1;
    regeneratePortContent(source);
    const invalidatedBindings = [];
    for (const binding of this.bindings) {
      if (binding.sourceRowId === rowId
        && binding.status === "active"
        && binding.outputRevision !== source.outputRevision) {
        binding.status = "invalidated";
        invalidatedBindings.push(clone(binding));
      }
    }
    const dirty = this.dirtyClosure([rowId]);
    this.revision += 1;
    return {
      ok: true,
      code: null,
      rowId,
      outputRevision: source.outputRevision,
      invalidatedBindings,
      dirtyClosure: dirty,
      revision: this.revision,
      writes: 1,
    };
  }

  resolveBinding(bindingRef) {
    const bindingId = typeof bindingRef === "string" ? bindingRef : bindingRef?.bindingId;
    const binding = this.bindings.find((entry) => entry.bindingId === bindingId);
    if (!binding) return fail("unknown-binding", { bindingId: bindingId ?? null });
    if (binding.status !== "active") {
      return fail("invalidated-binding", { binding: clone(binding), latestFallback: false });
    }
    const source = this.row(binding.sourceRowId);
    if (!source) return fail("unknown-source-row", { sourceRowId: binding.sourceRowId });
    const port = (source.ports ?? []).find((entry) => entry.portId === binding.portId);
    if (!port) return fail("missing-port", { sourceRowId: binding.sourceRowId, portId: binding.portId });
    if (binding.expectedType !== port.type) {
      return fail("port-type-mismatch", {
        expectedType: binding.expectedType,
        actualType: port.type,
      });
    }
    if (binding.outputRevision !== source.outputRevision) {
      return fail("stale-port-revision", {
        boundRevision: binding.outputRevision,
        currentRevision: source.outputRevision,
        latestFallback: false,
      });
    }
    return {
      ok: true,
      code: null,
      bindingId: binding.bindingId,
      outputRef: {
        featureId: binding.sourceRowId,
        portId: binding.portId,
        outputRevision: binding.outputRevision,
      },
      content: source.portContent[binding.portId],
      writes: 0,
    };
  }

  evaluateWithCache(rowId, { mode = "declared", cache = null } = {}) {
    const row = this.row(rowId);
    if (!row) return fail("unknown-row", { rowId });
    const validation = this.validateGraph();
    if (!validation.ok) {
      return fail("graph-invalid", {
        diagnostics: validation.diagnostics,
        hiddenCacheRead: false,
      });
    }
    if (this.untrusted) {
      return fail("untrusted-document", { hiddenCacheRead: false });
    }
    if (!["declared", "ambient"].includes(mode)) return fail("invalid-cache-mode", { mode });
    const recording = cache ?? createRecordingCache({});
    const declaredKeys = [];
    const inputValues = [];
    for (const input of row.inputs ?? []) {
      const source = this.row(input.sourceRowId);
      if (!source) return fail("missing-input-row", { sourceRowId: input.sourceRowId });
      const port = (source.ports ?? []).find((entry) => entry.portId === input.portId);
      if (!port) return fail("missing-input-port", { sourceRowId: input.sourceRowId, portId: input.portId });
      if (input.expectedType !== undefined && input.expectedType !== port.type) {
        return fail("port-type-mismatch", {
          expectedType: input.expectedType,
          actualType: port.type,
          hiddenCacheRead: false,
        });
      }
      const key = `row:${source.rowId}:${input.portId}@${source.outputRevision}`;
      declaredKeys.push(key);
      const value = recording.get(key);
      if (value === undefined) {
        return fail("cache-miss", { key, declaredKeys: [...declaredKeys], reads: [...recording.reads] });
      }
      inputValues.push({ key, value });
    }

    if (row.kind === "derived" && row.externalSource) {
      const source = row.externalSource;
      if (typeof source.documentId !== "string" || source.documentId.length === 0) {
        return fail("invalid-external-source", {
          declaredKeys: [...declaredKeys],
          reads: [...recording.reads],
          hiddenCacheRead: false,
        });
      }
      if (typeof source.versionId !== "string" || !Number.isSafeInteger(source.revision)) {
        const headKey = `derived:${source.documentId}:head`;
        recording.get(headKey);
        return fail("head-fallback-forbidden", {
          attemptedKey: headKey,
          declaredKeys: [...declaredKeys],
          reads: [...recording.reads],
          hiddenCacheRead: true,
        });
      }
      const key = `derived:${source.documentId}@${source.versionId}:${source.revision}`;
      declaredKeys.push(key);
      const value = recording.get(key);
      if (value === undefined) {
        return fail("cache-miss", { key, declaredKeys: [...declaredKeys], reads: [...recording.reads] });
      }
      inputValues.push({ key, value });
    }

    if (mode === "ambient") {
      const ambientKey = row.kind === "derived" && !row.externalSource
        ? `derived:${this.workspaceId}:latest`
        : `row:${rowId}:latest`;
      recording.get(ambientKey);
      return fail("hidden-cache-read", {
        attemptedKey: ambientKey,
        declaredKeys: [...declaredKeys],
        reads: [...recording.reads],
        readsDeclaredOnly: false,
        valueIgnored: true,
      });
    }

    return {
      ok: true,
      code: null,
      rowId,
      outputRevision: row.outputRevision,
      declaredKeys,
      reads: [...recording.reads],
      readsDeclaredOnly: recording.reads.every((key) => declaredKeys.includes(key)),
      content: {
        kind: "evaluation",
        rowId,
        outputRevision: row.outputRevision,
        inputs: inputValues,
      },
      contentHash: digestOf({ rowId, outputRevision: row.outputRevision, inputValues }),
      writes: 0,
    };
  }
}

export function createRecordingCache(entries = {}) {
  const data = new Map(Object.entries(entries));
  const reads = [];
  return {
    data,
    reads,
    get(key) {
      reads.push(key);
      return data.get(key);
    },
    set(key, value) {
      data.set(key, value);
    },
  };
}

export function declaredCacheEntries(model, rowId) {
  const row = model.row(rowId);
  if (!row) return {};
  const entries = {};
  for (const input of row.inputs ?? []) {
    const source = model.row(input.sourceRowId);
    if (!source) continue;
    entries[`row:${source.rowId}:${input.portId}@${source.outputRevision}`] =
      source.portContent[input.portId];
  }
  const external = row.externalSource;
  if (row.kind === "derived" && external?.documentId && external?.versionId
    && Number.isSafeInteger(external?.revision)) {
    entries[`derived:${external.documentId}@${external.versionId}:${external.revision}`] =
      `derived-content:${external.documentId}@${external.versionId}:${external.revision}`;
  }
  return entries;
}

export function loadUntrustedModel(rows, { workspaceId = "ws-history-legacy" } = {}) {
  return new HistoryModel({ workspaceId, untrustedRows: rows });
}

export function historySnapshot(model) {
  return {
    workspaceId: model.workspaceId,
    revision: model.revision,
    untrusted: model.untrusted,
    order: model.order(),
    rows: model.rows.map((row, index) => ({
      rowId: row.rowId,
      kind: row.kind,
      historyPosition: index + 1,
      outputRevision: row.outputRevision,
      inputs: clone(row.inputs),
      ports: clone(row.ports),
      externalSource: clone(row.externalSource),
      status: row.status,
    })),
    bindings: clone(model.bindings),
  };
}
