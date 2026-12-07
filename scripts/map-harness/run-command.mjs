#!/usr/bin/env node
/**
 * Executable MAP-I3 command harness (tooling only, not product code).
 *
 * Loads `corpus/command/retry-idempotent.json` and executes every skeleton
 * case exactly once against the synthetic CommandService in
 * `lib/command-service.mjs`. Fixtures are never rewritten; this run is
 * synthetic reference-model evidence, not product or Gate evidence.
 *
 * Usage:
 *   node scripts/map-harness/run-command.mjs
 *   node scripts/map-harness/run-command.mjs --json
 */
import {
  CommandService,
  commandSnapshot,
  insertPayload,
  makeEnvelope,
} from "./lib/command-service.mjs";
import { executeSuite } from "./lib/harness-runner.mjs";

const SESSION = Object.freeze({ sessionId: "session-a", actor: "user-alice", branchId: "branch-main" });
const observations = [];

function newService(overrides = {}) {
  return new CommandService({ session: SESSION, ...overrides });
}

function record(envelope, result) {
  observations.push({ envelope, result });
  return result;
}

function submit(service, envelope) {
  return record(envelope, service.submit(envelope));
}

function expectRejected(ctx, label, result, code) {
  ctx.equal(`${label}: ok is false`, result?.ok, false);
  ctx.equal(`${label}: status`, result?.status, "rejected");
  if (code !== undefined) ctx.equal(`${label}: code`, result?.code, code);
  ctx.equal(`${label}: writes`, result?.writes, 0);
  ctx.equal(`${label}: journalSeq`, result?.journalSeq, null);
  ctx.equal(`${label}: receipt`, result?.receipt, null);
}

function expectCommitted(ctx, label, result) {
  ctx.equal(`${label}: ok`, result?.ok, true);
  ctx.equal(`${label}: status`, result?.receipt?.status, "committed");
  ctx.check(`${label}: journalSeq is positive`, Number.isSafeInteger(result.receipt.journalSeq) && result.receipt.journalSeq > 0, String(result.receipt.journalSeq));
  ctx.check(`${label}: groupId is bound`, typeof result.receipt.groupId === "string" && result.receipt.groupId.length > 0, String(result.receipt.groupId));
  ctx.equal(`${label}: one physical transaction`, result.receipt.physicalTxnRefs.length, 1);
}

function scenarioRetryIdempotent(ctx) {
  const service = newService();
  const firstEnvelope = makeEnvelope({
    opId: "op-insert-1",
    baseRevision: 0,
    payload: insertPayload("feature-1"),
    idempotencyKey: "key-1",
  });
  const first = submit(service, firstEnvelope);
  expectCommitted(ctx, "first insert", first);
  ctx.equal("first insert advances journalSeq to 1", first.receipt.journalSeq, 1);
  ctx.equal("first insert result revision", first.receipt.resultRevision, 1);
  ctx.equal("first insert group", first.receipt.groupId, "group-1");
  ctx.equal("first insert actor is session actor", first.receipt.actor, "user-alice");
  ctx.equal("first insert writes once", first.writes, 1);

  const secondEnvelope = makeEnvelope({
    opId: "op-insert-2",
    baseRevision: 1,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
  });
  const second = submit(service, secondEnvelope);
  expectCommitted(ctx, "second insert", second);
  ctx.equal("second insert journalSeq", second.receipt.journalSeq, 2);
  ctx.equal("second insert result revision", second.receipt.resultRevision, 2);
  const afterSecond = commandSnapshot(service);

  // Retry the original envelope verbatim. Its baseRevision (0) is now stale,
  // but idempotency is checked before stale-base and must win.
  const retry1 = submit(service, firstEnvelope);
  ctx.equal("first retry ok", retry1.ok, true);
  ctx.equal("first retry is a replay", retry1.replay, true);
  ctx.equal("first retry writes nothing", retry1.writes, 0);
  ctx.equal("first retry allocates no journalSeq", retry1.journalSeq, null);
  ctx.equal("first retry creates no group", retry1.groupCreated, false);
  ctx.deepEqual("first retry returns the original receipt", retry1.receipt, first.receipt);

  const retry2 = submit(service, firstEnvelope);
  ctx.equal("second retry is a replay", retry2.replay, true);
  ctx.deepEqual("second retry returns the original receipt", retry2.receipt, first.receipt);

  const afterRetries = commandSnapshot(service);
  ctx.deepEqual("retries leave model, journal, groups, and events unchanged", afterRetries, afterSecond);
  ctx.equal("no duplicate feature row", afterRetries.features.length, 2);
  ctx.equal("journalSeq did not advance on retry", afterRetries.journalSeq, 2);
  ctx.equal("physical transactions did not increase on retry", afterRetries.physicalTxnCount, 2);
  ctx.equal("domain events did not increase on retry", afterRetries.events.length, 2);
  ctx.equal("receipts did not increase on retry", afterRetries.receipts.length, 2);
  return "exact-target";
}

function scenarioStaleBase(ctx) {
  const service = newService();
  const first = submit(service, makeEnvelope({
    opId: "op-1",
    baseRevision: 0,
    payload: insertPayload("feature-1"),
    idempotencyKey: "key-1",
  }));
  expectCommitted(ctx, "baseline insert", first);
  const baseline = commandSnapshot(service);

  const stale = submit(service, makeEnvelope({
    opId: "op-2",
    baseRevision: 0,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
  }));
  expectRejected(ctx, "stale base", stale, "stale-base");
  ctx.deepEqual("stale rejection reports the current revision", stale.detail, {
    baseRevision: 0,
    currentRevision: 1,
  });
  ctx.deepEqual("stale base leaves state unchanged", commandSnapshot(service), baseline);

  const future = submit(service, makeEnvelope({
    opId: "op-2",
    baseRevision: 5,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
  }));
  expectRejected(ctx, "future base", future, "stale-base");
  ctx.deepEqual("future base leaves state unchanged", commandSnapshot(service), baseline);

  const accepted = submit(service, makeEnvelope({
    opId: "op-2",
    baseRevision: 1,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
  }));
  expectCommitted(ctx, "correctly based insert", accepted);
  ctx.equal("accepted command advances revision", accepted.receipt.resultRevision, 2);
  ctx.equal("rejected stale key was not poisoned", service.idempotency.size, 2);
  ctx.equal("no duplicate feature was created", service.features.size, 2);
  return "exact-target";
}

function scenarioGroupBinding(ctx) {
  const service = newService();
  const envelope = makeEnvelope({
    opId: "op-1",
    baseRevision: 0,
    actor: "user-mallory",
    payload: insertPayload("feature-1"),
    idempotencyKey: "key-1",
  });
  const first = submit(service, envelope);
  expectCommitted(ctx, "first command", first);
  ctx.equal("receipt actor is derived from the session", first.receipt.actor, "user-alice");
  ctx.check(
    "client-supplied actor is not the receipt actor",
    first.receipt.actor !== envelope.actor,
    `${first.receipt.actor} vs ${envelope.actor}`,
  );
  ctx.equal("server binds group-1", first.receipt.groupId, "group-1");

  const retry = submit(service, {
    ...envelope,
    groupId: first.receipt.groupId,
  });
  ctx.equal("retry with bound group is a replay", retry.replay, true);
  ctx.equal("retry echoes the original group", retry.receipt.groupId, "group-1");

  const foreignGroup = submit(service, {
    ...envelope,
    groupId: "group-foreign",
  });
  expectRejected(ctx, "retry with foreign group", foreignGroup, "groupId-conflict");

  const freshWithGroup = submit(service, makeEnvelope({
    opId: "op-2",
    baseRevision: 1,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
    groupId: "group-1",
  }));
  expectRejected(ctx, "fresh command with a foreign group", freshWithGroup, "invalid-group");

  const fresh = submit(service, makeEnvelope({
    opId: "op-2",
    baseRevision: 1,
    payload: insertPayload("feature-2"),
    idempotencyKey: "key-2",
  }));
  expectCommitted(ctx, "fresh command", fresh);
  ctx.equal("fresh command receives its own group", fresh.receipt.groupId, "group-2");
  ctx.check("groups are distinct", fresh.receipt.groupId !== first.receipt.groupId, fresh.receipt.groupId);
  ctx.equal("no extra group was created by rejected commands", service.groups.size, 2);
  return "exact-target";
}

function scenarioDuplicateInsert(ctx) {
  const service = newService();
  const first = submit(service, makeEnvelope({
    opId: "op-1",
    baseRevision: 0,
    payload: insertPayload("feature-1", { depth: "10mm" }),
    idempotencyKey: "key-1",
  }));
  expectCommitted(ctx, "first insert", first);
  const baseline = commandSnapshot(service);

  const duplicate = submit(service, makeEnvelope({
    opId: "op-duplicate",
    baseRevision: 1,
    payload: insertPayload("feature-1", { depth: "20mm" }),
    idempotencyKey: "key-duplicate",
  }));
  expectRejected(ctx, "duplicate insert with a fresh key", duplicate, "duplicate-insert");
  ctx.deepEqual("duplicate insert reports the existing producer", duplicate.detail, {
    featureId: "feature-1",
    existingOpId: "op-1",
  });
  ctx.deepEqual("duplicate insert leaves state unchanged", commandSnapshot(service), baseline);
  ctx.equal("feature count remains one", service.features.size, 1);
  ctx.equal("no new journalSeq", service.journalSeq, 1);
  ctx.equal("no new group", service.groups.size, 1);
  ctx.equal("no new event", service.events.length, 1);
  ctx.equal("no new physical transaction", service.physicalTxnCount, 1);
  return "fail-closed";
}

function scenarioStaleBaseAccepted(ctx) {
  const service = newService();
  const first = submit(service, makeEnvelope({
    opId: "op-1",
    baseRevision: 0,
    payload: insertPayload("feature-1"),
    idempotencyKey: "key-1",
  }));
  expectCommitted(ctx, "baseline insert", first);
  const baseline = commandSnapshot(service);

  for (const [label, baseRevision] of [["older", 0], ["future", 9]]) {
    const attempt = submit(service, makeEnvelope({
      opId: `op-stale-${label}`,
      baseRevision,
      payload: insertPayload(`feature-stale-${label}`),
      idempotencyKey: `key-stale-${label}`,
    }));
    expectRejected(ctx, `stale-base acceptance attempt (${label})`, attempt, "stale-base");
    ctx.check(
      `stale-base acceptance attempt (${label}) produced no receipt`,
      attempt.receipt === null,
      JSON.stringify(attempt.receipt ?? null),
    );
    ctx.deepEqual(`stale-base attempt (${label}) leaves state unchanged`, commandSnapshot(service), baseline);
  }
  ctx.equal("stale-base attempts created no feature", service.features.size, 1);
  ctx.equal("stale-base attempts created no group", service.groups.size, 1);
  ctx.equal("stale-base attempts created no event", service.events.length, 1);
  ctx.equal("stale-base attempts created no receipt", service.receipts.length, 1);
  ctx.equal("stale-base attempts created no idempotency record", service.idempotency.size, 1);
  return "fail-closed";
}

function scenarioEnvelopeCompleteness(ctx) {
  const service = newService();
  const baseline = commandSnapshot(service);
  const variants = [
    ["opId", { opId: null }],
    ["baseRevision", { baseRevision: undefined }],
    ["actor", { actor: null }],
    ["config", { config: null }],
    ["payload", { payload: null }],
  ];
  for (const [field, override] of variants) {
    const envelope = {
      opId: "op-1",
      baseRevision: 0,
      actor: "user-alice",
      config: { revision: 1 },
      payload: insertPayload("feature-1"),
      idempotencyKey: "key-1",
      ...override,
    };
    const result = submit(service, envelope);
    expectRejected(ctx, `missing ${field}`, result, "invalid-envelope");
    ctx.equal(`missing ${field}: detail names the field`, result.detail, field);
  }

  const tamperedHash = submit(service, makeEnvelope({
    opId: "op-hash",
    baseRevision: 0,
    payload: insertPayload("feature-hash"),
    idempotencyKey: "key-hash",
    payloadHash: "sha256:deadbeef",
  }));
  expectRejected(ctx, "payload hash mismatch", tamperedHash, "payload-hash-mismatch");

  ctx.deepEqual("invalid envelopes leave state unchanged", commandSnapshot(service), baseline);
  ctx.equal("invalid envelopes create no journalSeq", service.journalSeq, 0);
  ctx.equal("invalid envelopes create no group", service.groups.size, 0);
  ctx.equal("invalid envelopes create no event", service.events.length, 0);
  return "fail-closed";
}

function scenarioIdempotencyConflict(ctx) {
  const service = newService();
  const originalEnvelope = makeEnvelope({
    opId: "op-1",
    baseRevision: 0,
    payload: insertPayload("feature-1", { depth: "10mm" }),
    idempotencyKey: "key-1",
  });
  const original = submit(service, originalEnvelope);
  expectCommitted(ctx, "original command", original);
  const baseline = commandSnapshot(service);

  const conflicts = [
    ["different payload", { ...originalEnvelope, payload: insertPayload("feature-1", { depth: "20mm" }) }],
    ["different opId", { ...originalEnvelope, opId: "op-other" }],
    ["different config", { ...originalEnvelope, config: { revision: 2, units: "in" } }],
  ];
  for (const [label, envelope] of conflicts) {
    const result = submit(service, envelope);
    expectRejected(ctx, `idempotency conflict (${label})`, result, "idempotency-conflict");
    ctx.deepEqual(`idempotency conflict (${label}) leaves state unchanged`, commandSnapshot(service), baseline);
  }

  const replay = submit(service, originalEnvelope);
  ctx.equal("original request still replays", replay.replay, true);
  ctx.deepEqual("original receipt is intact", replay.receipt, original.receipt);
  ctx.equal("conflicts created no feature", service.features.size, 1);
  ctx.equal("conflicts created no journalSeq", service.journalSeq, 1);
  ctx.equal("conflicts created no group", service.groups.size, 1);
  ctx.equal("conflicts created no event", service.events.length, 1);
  return "fail-closed";
}

const scenarios = {
  "command-retry-idempotent": scenarioRetryIdempotent,
  "command-stale-base": scenarioStaleBase,
  "command-group-binding": scenarioGroupBinding,
  "command-duplicate-insert": scenarioDuplicateInsert,
  "command-stale-base-accepted": scenarioStaleBaseAccepted,
  "command-envelope-completeness": scenarioEnvelopeCompleteness,
  "command-idempotency-conflict": scenarioIdempotencyConflict,
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-CMD-1",
    statement: "Every model mutation has a versioned envelope, a server-derived actor, a server-bound groupId, a receipt, one journalSeq, and one domain event.",
    run(ctx) {
      const service = newService();
      const result = service.submit(makeEnvelope({
        opId: "inv-op-1",
        baseRevision: 0,
        actor: "user-spoofed",
        payload: insertPayload("inv-feature-1"),
        idempotencyKey: "inv-key-1",
      }));
      ctx.equal("mutation accepted", result.ok, true);
      const receipt = result.receipt;
      ctx.equal("receipt opId", receipt.opId, "inv-op-1");
      ctx.equal("receipt actor is session-derived", receipt.actor, "user-alice");
      ctx.check("receipt groupId is server-bound", /^group-\d+$/.test(receipt.groupId), receipt.groupId);
      ctx.equal("receipt journalSeq", receipt.journalSeq, 1);
      ctx.equal("receipt baseRevision", receipt.baseRevision, 0);
      ctx.equal("receipt resultRevision", receipt.resultRevision, 1);
      ctx.equal("receipt status", receipt.status, "committed");
      ctx.equal("one event", service.events.length, 1);
      ctx.deepEqual("event mirrors receipt identity", {
        opId: service.events[0].opId,
        groupId: service.events[0].groupId,
        journalSeq: service.events[0].journalSeq,
        actor: service.events[0].actor,
        baseRevision: service.events[0].baseRevision,
        resultRevision: service.events[0].resultRevision,
      }, {
        opId: receipt.opId,
        groupId: receipt.groupId,
        journalSeq: receipt.journalSeq,
        actor: receipt.actor,
        baseRevision: receipt.baseRevision,
        resultRevision: receipt.resultRevision,
      });
      ctx.equal("one physical transaction", service.physicalTxnCount, 1);

      let committed = 0;
      for (const observation of observations) {
        const observed = observation.result;
        if (observed?.ok === true && observed.replay === false) {
          committed += 1;
          ctx.check(
            "observed committed command carries a receipt and one journalSeq",
            observed.receipt?.status === "committed"
              && Number.isSafeInteger(observed.receipt.journalSeq)
              && observed.writes === 1,
            JSON.stringify(observed.receipt ?? null),
          );
          ctx.equal("observed receipt actor is the session actor", observed.receipt.actor, "user-alice");
        }
      }
      ctx.check("case set committed at least one command", committed > 0, String(committed));
    },
  },
  {
    id: "INV-CMD-2",
    statement: "Same scoped idempotency key + same request yields exactly one logical result across retries, including after later commands advanced the base.",
    run(ctx) {
      const service = newService();
      const envelope = makeEnvelope({
        opId: "inv-retry-op",
        baseRevision: 0,
        payload: insertPayload("inv-retry-feature"),
        idempotencyKey: "inv-retry-key",
      });
      const first = service.submit(envelope);
      ctx.equal("first submission committed", first.ok && first.replay === false, true);
      const afterFirst = commandSnapshot(service);
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const retry = service.submit(envelope);
        ctx.equal(`retry ${attempt} is a replay`, retry.replay, true);
        ctx.equal(`retry ${attempt} writes nothing`, retry.writes, 0);
        ctx.deepEqual(`retry ${attempt} returns the original receipt`, retry.receipt, first.receipt);
      }
      const afterRetries = commandSnapshot(service);
      ctx.deepEqual("retries leave the post-first state unchanged", afterRetries, afterFirst);
      service.submit(makeEnvelope({
        opId: "inv-other-op",
        baseRevision: 1,
        payload: insertPayload("inv-other-feature"),
        idempotencyKey: "inv-other-key",
      }));
      const afterOther = commandSnapshot(service);
      const lateRetry = service.submit(envelope);
      ctx.equal("retry after another command is a replay", lateRetry.replay, true);
      ctx.deepEqual("late retry returns the original receipt", lateRetry.receipt, first.receipt);
      ctx.equal("late retry does not look stale", lateRetry.ok, true);
      const finalState = commandSnapshot(service);
      ctx.equal("two logical features exist", finalState.features.length, 2);
      ctx.equal("journalSeq reflects only the two committed commands", finalState.journalSeq, 2);
      ctx.equal("physical transactions reflect only committed commands", finalState.physicalTxnCount, 2);
      ctx.equal("events reflect only committed commands", finalState.events.length, 2);
      ctx.equal("receipts reflect only committed commands", finalState.receipts.length, 2);
      ctx.check("state after other command advanced the base", afterOther.currentRevision === 2, String(afterOther.currentRevision));
    },
  },
  {
    id: "INV-CMD-3",
    statement: "Stale/future bases are rejected before evaluation with zero model writes, no journal/group/event/receipt, and the session remains writable at the correct base.",
    run(ctx) {
      const service = newService();
      const first = service.submit(makeEnvelope({
        opId: "inv-base-1",
        baseRevision: 0,
        payload: insertPayload("inv-base-feature-1"),
        idempotencyKey: "inv-base-key-1",
      }));
      ctx.equal("baseline committed", first.ok, true);
      const baseline = commandSnapshot(service);
      const attempts = [
        ["stale", 0, "inv-base-stale"],
        ["future", 7, "inv-base-future"],
      ];
      for (const [label, baseRevision, opId] of attempts) {
        const result = service.submit(makeEnvelope({
          opId,
          baseRevision,
          payload: insertPayload(`inv-feature-${label}`),
          idempotencyKey: `inv-key-${label}`,
        }));
        ctx.equal(`${label} base rejected`, result.code, "stale-base");
        ctx.equal(`${label} base writes nothing`, result.writes, 0);
        ctx.equal(`${label} base has no journalSeq`, result.journalSeq, null);
        ctx.equal(`${label} base has no receipt`, result.receipt, null);
        ctx.deepEqual(`${label} base leaves state unchanged`, commandSnapshot(service), baseline);
      }
      const accepted = service.submit(makeEnvelope({
        opId: "inv-base-2",
        baseRevision: 1,
        payload: insertPayload("inv-base-feature-2"),
        idempotencyKey: "inv-base-key-2",
      }));
      ctx.equal("correctly based command is accepted", accepted.ok, true);
      ctx.equal("accepted command advances revision", accepted.receipt.resultRevision, 2);

      let rejectedSeen = 0;
      for (const observation of observations) {
        const observed = observation.result;
        if (observed?.ok === false) {
          rejectedSeen += 1;
          ctx.equal("observed rejection writes nothing", observed.writes, 0);
          ctx.equal("observed rejection has no journalSeq", observed.journalSeq, null);
          ctx.equal("observed rejection has no receipt", observed.receipt, null);
        }
      }
      ctx.check("case set exercised rejections", rejectedSeen > 0, String(rejectedSeen));
    },
  },
];

executeSuite({
  suite: "command",
  invariantId: "MAP-I3",
  fixtureRelative: "corpus/command/retry-idempotent.json",
  scenarios,
  invariants,
  title: "MAP command harness execution (synthetic reference model; tooling only, not product evidence)",
});
