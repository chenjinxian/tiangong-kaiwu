/**
 * Executable reference model for ADR-MAP-01/02/08 single-evaluator authority.
 *
 * Tooling only. One ordered-history evaluator is the sole execution authority.
 * "legacy", "plan-gated", and EDE surfaces are request labels only: they all
 * enter the same `_plan`/`_execute` implementation. EDE is an optional
 * storage/notification adapter with no execution, dirtiness, cursor, or undo
 * authority. Durable commands, session undo, and published changesets are
 * separate layers:
 *
 *   commit -> durable command + session group
 *   undo   -> session group only
 *   push   -> seal session groups into an immutable changeset
 *   preview-> zero writes in all three layers
 *
 * No real EDE, briefcase, kernel, network, clock, randomness, or npm dependency
 * is used.
 */

import { createHash } from "node:crypto";

const clone = (value) => structuredClone(value);

export const EVALUATOR_ID = "ordered-history-evaluator@1";
export const SECOND_EXECUTOR_ID = "legacy-direct-executor@0";
export const SUPPORTED_SURFACES = Object.freeze(["legacy", "plan-gated", "ede-storage"]);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export class EvaluatorError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "EvaluatorError";
    this.code = code;
    Object.assign(this, details);
  }
}

/* ------------------------------------------------------------------------- */
/* Three-layer store                                                         */
/* ------------------------------------------------------------------------- */

export class ThreeLayerStore {
  constructor() {
    this.durableCommands = [];
    this.sessionGroups = [];
    this.changesets = [];
    this.journalSeq = 0;
    this.nextRevision = 1;
    this.headChangesetId = "cs-0";
    this.sessionId = "session-eval";
    this.branchId = "branch-main";
  }

  snapshot() {
    return clone({
      durableCommands: this.durableCommands,
      sessionGroups: this.sessionGroups,
      changesets: this.changesets,
      journalSeq: this.journalSeq,
      nextRevision: this.nextRevision,
      headChangesetId: this.headChangesetId,
    });
  }
}

/* ------------------------------------------------------------------------- */
/* EDE adapter: storage/notification only                                    */
/* ------------------------------------------------------------------------- */

export class EdeStorageAdapter {
  constructor() {
    this.stored = [];
    this.notifications = [];
    this.executionAttempts = 0;
    this.undoAttempts = 0;
    this.dirtyAttempts = 0;
  }

  store(artifact) {
    this.stored.push(clone(artifact));
    return { status: "stored", count: this.stored.length };
  }

  notify(event) {
    this.notifications.push(clone(event));
    return { status: "notified", count: this.notifications.length };
  }

  execute() {
    this.executionAttempts += 1;
    throw new EvaluatorError(
      "ede-executor-role",
      "EDE is an optional storage/notification adapter and cannot execute geometry",
    );
  }

  decideDirty() {
    this.dirtyAttempts += 1;
    throw new EvaluatorError(
      "ede-executor-role",
      "EDE cannot decide dirty closure or cache validity",
    );
  }

  decideUndo() {
    this.undoAttempts += 1;
    throw new EvaluatorError(
      "ede-executor-role",
      "EDE cannot decide cursor, undo, or suppression",
    );
  }
}

/* ------------------------------------------------------------------------- */
/* Second executor (negative control)                                        */
/* ------------------------------------------------------------------------- */

export class SecondExecutor {
  constructor() {
    this.evaluatorId = SECOND_EXECUTOR_ID;
    this.invocations = [];
  }

  execute(history, config = {}) {
    const plan = {
      rows: (history ?? []).map((row, index) => ({
        featureId: row.featureId,
        opType: `${row.opType ?? "legacy"}-legacy`,
        historyPosition: index + 1,
      })),
      config: clone(config),
    };
    const result = {
      evaluatorId: this.evaluatorId,
      planDigest: `legacy-plan:${sha256(stableStringify(plan))}`,
      resultDigest: `legacy-result:${sha256(stableStringify({ plan, rewritten: true }))}`,
      execution: { opResults: [], legacy: true },
    };
    this.invocations.push(clone(result));
    return result;
  }
}

/* ------------------------------------------------------------------------- */
/* Single ordered-history evaluator                                          */
/* ------------------------------------------------------------------------- */

export class OrderedHistoryEvaluator {
  constructor({ store = new ThreeLayerStore(), ede = null } = {}) {
    this.store = store;
    this.ede = ede;
    this.invocations = [];
  }

  _plan(history, config) {
    const rows = (history ?? []).map((row, index) => {
      if (!row || typeof row.featureId !== "string" || row.featureId.length === 0) {
        throw new EvaluatorError("invalid-history-row", "history row requires featureId");
      }
      return {
        rowId: row.rowId ?? `row-${index + 1}`,
        featureId: row.featureId,
        opType: row.opType ?? "feature-op",
        params: clone(row.params ?? {}),
        historyPosition: index + 1,
      };
    });
    return {
      planVersion: "ordered-plan-v1",
      rows,
      config: clone(config ?? {}),
    };
  }

  _execute(plan) {
    const opResults = plan.rows.map((row) => ({
      opId: `${row.featureId}:op`,
      rowId: row.rowId,
      featureId: row.featureId,
      historyPosition: row.historyPosition,
      status: "done",
      producedPorts: [{
        portId: "body",
        outputRevision: `${row.featureId}:rev1`,
      }],
    }));
    return {
      opResults,
      outputs: opResults.map((result) => ({
        featureId: result.featureId,
        portId: "body",
        outputRevision: result.producedPorts[0].outputRevision,
      })),
    };
  }

  evaluate(request = {}) {
    if (request.executeWith === "ede" || request.surface === "ede-executor") {
      throw new EvaluatorError(
        "ede-executor-role",
        "the EDE adapter cannot be asked to execute a plan",
      );
    }
    if (request.surface !== undefined && !SUPPORTED_SURFACES.includes(request.surface)) {
      throw new EvaluatorError("unknown-surface", `unknown evaluation surface ${request.surface}`);
    }
    const plan = this._plan(request.history ?? [], request.config);
    const execution = this._execute(plan);
    const planDigest = `plan-v1:${sha256(stableStringify(plan))}`;
    const resultDigest = `result-v1:${sha256(stableStringify({ planDigest, execution }))}`;
    const invocation = {
      invocationId: `eval-${this.invocations.length + 1}`,
      evaluatorId: EVALUATOR_ID,
      surface: request.surface ?? "direct",
      mode: request.mode ?? "evaluate",
      planDigest,
      resultDigest,
      rowCount: plan.rows.length,
    };
    this.invocations.push(invocation);
    return {
      evaluatorId: EVALUATOR_ID,
      surface: request.surface ?? "direct",
      mode: request.mode ?? "evaluate",
      plan,
      planDigest,
      resultDigest,
      execution,
      writes: 0,
    };
  }

  preview(request = {}) {
    return this.evaluate({ ...request, mode: "preview" });
  }

  _validateCommand(command) {
    if (!command || typeof command.opId !== "string" || command.opId.length === 0) {
      throw new EvaluatorError("invalid-command", "command requires an opId");
    }
    if (typeof command.groupId !== "string" || command.groupId.length === 0) {
      throw new EvaluatorError("invalid-command", "command requires a groupId");
    }
  }

  commit(request = {}) {
    if (request.mode === "preview") {
      throw new EvaluatorError(
        "preview-zero-write",
        "a preview request can never be committed; preview and commit share a plan, not writes",
      );
    }
    this._validateCommand(request.command);
    const baseRevision = request.command.baseRevision ?? this.store.headChangesetId;
    if (baseRevision !== this.store.headChangesetId) {
      throw new EvaluatorError("stale-base", "command baseRevision does not match the current changeset head", {
        expected: this.store.headChangesetId,
        actual: baseRevision,
      });
    }
    if (this.store.durableCommands.some((entry) => entry.opId === request.command.opId)) {
      throw new EvaluatorError("duplicate-command", "opId already has a durable command", {
        opId: request.command.opId,
      });
    }

    const evaluated = this.evaluate({ ...request, mode: "commit" });
    const revision = this.store.nextRevision;
    this.store.nextRevision += 1;
    this.store.journalSeq += 1;
    const command = {
      opId: request.command.opId,
      groupId: request.command.groupId,
      actor: request.command.actor ?? "actor-a",
      baseRevision,
      revision,
      journalSeq: this.store.journalSeq,
      evaluatorId: EVALUATOR_ID,
      planDigest: evaluated.planDigest,
      resultDigest: evaluated.resultDigest,
    };
    this.store.durableCommands.push(command);
    this.store.sessionGroups.push({
      groupId: command.groupId,
      opId: command.opId,
      revision,
      journalSeq: command.journalSeq,
      planDigest: evaluated.planDigest,
    });

    if (this.ede) {
      this.ede.store({
        kind: "artifact-manifest",
        revision,
        planDigest: evaluated.planDigest,
        resultDigest: evaluated.resultDigest,
      });
      this.ede.notify({
        kind: "committed",
        revision,
        groupId: command.groupId,
        planDigest: evaluated.planDigest,
      });
    }

    return {
      ...evaluated,
      committed: true,
      writes: 1,
      revision,
      durableCommands: this.store.durableCommands.length,
      sessionGroups: this.store.sessionGroups.length,
      changesets: this.store.changesets.length,
    };
  }

  undo(options = {}) {
    if (options.cascadeDurable === true || options.deleteChangeset === true) {
      throw new EvaluatorError(
        "separation-violation",
        "session undo cannot delete durable commands or published changesets",
        { cascadeDurable: options.cascadeDurable === true, deleteChangeset: options.deleteChangeset === true },
      );
    }
    if (this.store.sessionGroups.length === 0) {
      throw new EvaluatorError("nothing-to-undo", "the session undo stack is empty");
    }
    const group = this.store.sessionGroups.pop();
    this.store.journalSeq += 1;
    return {
      undone: clone(group),
      sessionGroups: this.store.sessionGroups.length,
      durableCommands: this.store.durableCommands.length,
      changesets: this.store.changesets.length,
      journalSeq: this.store.journalSeq,
    };
  }

  push({ actor = "actor-a" } = {}) {
    if (this.store.sessionGroups.length === 0) {
      throw new EvaluatorError("empty-session", "push requires at least one session group");
    }
    const changeset = {
      changesetId: `cs-${this.store.changesets.length + 1}`,
      parent: this.store.headChangesetId,
      groups: clone(this.store.sessionGroups),
      durableCommandCount: this.store.durableCommands.length,
      immutable: true,
      actor,
    };
    this.store.changesets.push(changeset);
    this.store.headChangesetId = changeset.changesetId;
    this.store.sessionGroups = [];
    this.store.journalSeq += 1;
    return {
      changeset: clone(changeset),
      durableCommands: this.store.durableCommands.length,
      changesets: this.store.changesets.length,
      sessionGroups: 0,
      headChangesetId: this.store.headChangesetId,
    };
  }

  ingestExternalResult(result) {
    if (!result || result.evaluatorId !== EVALUATOR_ID) {
      throw new EvaluatorError(
        "second-executor",
        "only the single ordered-history evaluator may produce committed results",
        { evaluatorId: result?.evaluatorId ?? null },
      );
    }
    return { accepted: true };
  }

  assertSeparation() {
    const errors = [];
    const durableOpIds = new Set(this.store.durableCommands.map((entry) => entry.opId));
    for (const group of this.store.sessionGroups) {
      if (!durableOpIds.has(group.opId)) errors.push(`session group ${group.groupId} has no durable command`);
    }
    for (const changeset of this.store.changesets) {
      for (const group of changeset.groups) {
        if (!durableOpIds.has(group.opId)) {
          errors.push(`changeset ${changeset.changesetId} group ${group.groupId} has no durable command`);
        }
      }
    }
    const seen = new Set();
    for (const command of this.store.durableCommands) {
      if (seen.has(command.opId)) errors.push(`duplicate durable command ${command.opId}`);
      seen.add(command.opId);
      if (!Number.isSafeInteger(command.journalSeq)) errors.push(`durable command ${command.opId} has no journalSeq`);
    }
    return { ok: errors.length === 0, errors };
  }
}
