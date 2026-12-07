#!/usr/bin/env node
/**
 * Executable MAP-I1 eval-separation harness (tooling only, not product code).
 *
 * Loads `corpus/eval-separation/eval-separation-basic.json` and executes every
 * skeleton case exactly once against the synthetic store in
 * `lib/eval-separation-service.mjs`. Fixtures are never rewritten; this run is
 * synthetic reference-model evidence, not product or Gate evidence.
 *
 * Usage:
 *   node scripts/map-harness/run-eval-separation.mjs
 *   node scripts/map-harness/run-eval-separation.mjs --json
 */
import * as Eval from "./lib/eval-separation-service.mjs";
import { executeSuite } from "./lib/harness-runner.mjs";

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

const observations = {
  evaluations: [],
  consumptions: [],
  derivedWrites: [],
};

function recordEvaluation(store, { recordId, outcome }, result) {
  observations.evaluations.push({ store, recordId, requestedOutcome: outcome ?? "success", result });
  return result;
}

function recordConsumption(store, binding, result) {
  const artifact = Eval.artifactFor(store, binding);
  const design = store.designs.get(binding.featureId);
  observations.consumptions.push({
    binding,
    result,
    artifactStatus: artifact?.status ?? null,
    artifactDesignRevision: artifact?.designRevision ?? null,
    currentDesignRevision: design?.revision ?? null,
  });
  return result;
}

function expectRejected(ctx, label, result, code) {
  ctx.equal(`${label}: ok is false`, result?.ok, false);
  if (code !== undefined) ctx.equal(`${label}: code`, result?.code, code);
  ctx.equal(`${label}: writes`, result?.writes, 0);
  ctx.check(`${label}: exposes no content`, !hasOwn(result, "content"), JSON.stringify(result?.content ?? null));
}

function scenarioBasic(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-basic" });
  const created = Eval.createDesign(store, {
    recordId: "extrude-1",
    params: { depth: "10mm", direction: "normal" },
  });
  ctx.equal("design creation ok", created.ok, true);
  ctx.equal("design kind", created.design.kind, "design");
  ctx.equal("design revision", created.design.revision, 1);

  const evaluation = recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
  }));
  ctx.equal("evaluation ok", evaluation.ok, true);
  ctx.equal("evaluation status", evaluation.status, "valid");
  ctx.deepEqual("exact output ref", evaluation.outputRef, {
    featureId: "extrude-1",
    portId: "body",
    outputRevision: 1,
  });

  const design = store.designs.get("extrude-1");
  ctx.equal("design revision unchanged by evaluation", design.revision, 1);
  ctx.deepEqual("design params unchanged", design.params, { depth: "10mm", direction: "normal" });
  ctx.equal("artifact is not a design record", store.designs.has(evaluation.artifact.artifactId), false);
  ctx.equal("artifact kind is derived", evaluation.artifact.kind, "derived");
  ctx.equal("artifact design revision", evaluation.artifact.designRevision, 1);
  ctx.equal("artifact design digest matches design", evaluation.artifact.designDigest, design.paramsDigest);

  const binding = { featureId: "extrude-1", portId: "body", outputRevision: 1, consumer: "drawing" };
  const consumption = recordConsumption(store, binding, Eval.consume(store, binding));
  ctx.equal("consumption ok", consumption.ok, true);
  ctx.equal("consumption source", consumption.source, "derived");
  ctx.deepEqual("consumption exact output ref", consumption.outputRef, evaluation.outputRef);
  ctx.deepEqual("consumption content", consumption.content, evaluation.content);
  ctx.equal("consumption design revision", consumption.designRevision, 1);
  ctx.equal("consumption is a read", consumption.writes, 0);
  return "exact-target";
}

function scenarioDesignEdit(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-edit" });
  Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "10mm" } });
  const first = recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
  }));
  ctx.equal("first evaluation valid", first.status, "valid");
  const edited = Eval.editDesign(store, {
    recordId: "extrude-1",
    baseRevision: 1,
    params: { depth: "20mm" },
  });
  ctx.equal("design edit ok", edited.ok, true);
  ctx.equal("design advanced to revision 2", edited.design.revision, 2);
  const second = recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
  }));
  ctx.equal("second evaluation valid", second.status, "valid");
  ctx.equal("new output revision", second.outputRef.outputRevision, 2);
  ctx.check(
    "derived content changed with the design",
    first.contentHash !== second.contentHash,
    `${first.contentHash} vs ${second.contentHash}`,
  );

  const currentBinding = { featureId: "extrude-1", portId: "body", outputRevision: 2, consumer: "drawing" };
  const current = recordConsumption(store, currentBinding, Eval.consume(store, currentBinding));
  ctx.equal("current output consumes", current.ok, true);
  ctx.equal("current output design revision", current.designRevision, 2);

  const staleBinding = { featureId: "extrude-1", portId: "body", outputRevision: 1, consumer: "drawing" };
  const stale = recordConsumption(store, staleBinding, Eval.consume(store, staleBinding));
  expectRejected(ctx, "retired output revision", stale, "stale-output");
  ctx.equal("both output revisions remain recorded", store.artifacts.size, 2);
  ctx.equal("consume performs no evaluation", store.evaluationCount, 2);
  ctx.equal("consume performs no write", store.writeCount, 4);
  return "exact-target";
}

function scenarioRegenerate(ctx) {
  const left = new Eval.EvalSeparationStore({ documentId: "doc-eval-regenerate" });
  const right = new Eval.EvalSeparationStore({ documentId: "doc-eval-regenerate" });
  for (const store of [left, right]) {
    Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "12mm", profile: "P1" } });
  }
  const evaluationA = recordEvaluation(left, { recordId: "extrude-1" }, Eval.evaluateDesign(left, {
    recordId: "extrude-1",
  }));
  const evaluationB = recordEvaluation(right, { recordId: "extrude-1" }, Eval.evaluateDesign(right, {
    recordId: "extrude-1",
  }));
  ctx.equal("deterministic output ref", JSON.stringify(evaluationA.outputRef), JSON.stringify(evaluationB.outputRef));
  ctx.equal("deterministic content hash", evaluationA.contentHash, evaluationB.contentHash);
  ctx.deepEqual("deterministic content", evaluationA.content, evaluationB.content);

  const repeat = recordEvaluation(left, { recordId: "extrude-1" }, Eval.evaluateDesign(left, {
    recordId: "extrude-1",
  }));
  ctx.equal("re-evaluation content hash unchanged", repeat.contentHash, evaluationA.contentHash);
  ctx.deepEqual("re-evaluation output ref unchanged", repeat.outputRef, evaluationA.outputRef);
  ctx.equal("re-evaluation keeps one artifact per output revision", left.artifacts.size, 1);
  ctx.equal(
    "artifact design digest equals the design params digest",
    repeat.artifact.designDigest,
    left.designs.get("extrude-1").paramsDigest,
  );
  ctx.check(
    "derived content hash is a digest of derived content, not a design write",
    /^sha256:[0-9a-f]{64}$/.test(repeat.contentHash),
    repeat.contentHash,
  );
  return "exact-target";
}

function scenarioStaleConsumed(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-stale" });
  Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "10mm" } });
  recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, { recordId: "extrude-1" }));
  Eval.editDesign(store, { recordId: "extrude-1", baseRevision: 1, params: { depth: "30mm" } });
  const writesBefore = store.writeCount;
  const evaluationsBefore = store.evaluationCount;

  const staleBinding = { featureId: "extrude-1", portId: "body", outputRevision: 1, consumer: "bom" };
  const stale = recordConsumption(store, staleBinding, Eval.consume(store, staleBinding));
  expectRejected(ctx, "stale bound output", stale, "stale-output");
  ctx.equal("stale failure exposes no head fallback", stale.headFallback, false);
  ctx.equal("stale failure reports current design revision", stale.currentDesignRevision, 2);

  const neverPublished = { featureId: "extrude-1", portId: "body", outputRevision: 2, consumer: "bom" };
  const missing = recordConsumption(store, neverPublished, Eval.consume(store, neverPublished));
  expectRejected(ctx, "never-published output revision", missing, "missing-output");
  ctx.equal("missing output is not evaluated implicitly", missing.implicitEvaluation, false);

  ctx.equal("no evaluation happened during consumption", store.evaluationCount, evaluationsBefore);
  ctx.equal("no write happened during consumption", store.writeCount, writesBefore);
  ctx.equal("only the original artifact exists", store.artifacts.size, 1);
  ctx.check(
    "both consumption failures are recorded with no accepted content",
    observations.consumptions
      .filter((entry) => entry.binding.consumer === "bom")
      .every((entry) => entry.result.ok === false && !hasOwn(entry.result, "content")),
    JSON.stringify(observations.consumptions.filter((entry) => entry.binding.consumer === "bom").map((entry) => entry.result.code)),
  );
  return "fail-closed";
}

function scenarioFaultedConsumed(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-fault" });
  Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "10mm" } });
  const healthy = recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
  }));
  Eval.editDesign(store, { recordId: "extrude-1", baseRevision: 1, params: { depth: "40mm" } });
  const faulted = recordEvaluation(store, { recordId: "extrude-1", outcome: "fault" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
    outcome: "fault",
  }));
  ctx.equal("faulted evaluation is not ok", faulted.ok, false);
  ctx.equal("faulted evaluation status", faulted.status, "faulted");
  ctx.equal("faulted artifact status", faulted.artifact.status, "faulted");
  ctx.equal("faulted artifact has no current content", faulted.artifact.content, null);
  ctx.equal("last-healthy revision", faulted.artifact.lastHealthy.outputRevision, 1);
  ctx.deepEqual("last-healthy content is the prior valid content", faulted.artifact.lastHealthy.content, healthy.content);
  ctx.equal("last-healthy is not consumable as current", faulted.artifact.lastHealthy.consumableAsCurrent, false);

  const faultBinding = { featureId: "extrude-1", portId: "body", outputRevision: 2, consumer: "export" };
  const faultConsume = recordConsumption(store, faultBinding, Eval.consume(store, faultBinding));
  expectRejected(ctx, "faulted output", faultConsume, "faulted-output");
  ctx.equal("faulted consume keeps last-healthy blocked", faultConsume.lastHealthyConsumableAsCurrent, false);

  const oldBinding = { featureId: "extrude-1", portId: "body", outputRevision: 1, consumer: "export" };
  const oldConsume = recordConsumption(store, oldBinding, Eval.consume(store, oldBinding));
  expectRejected(ctx, "last-healthy revision consumption", oldConsume, "stale-output");

  const display = Eval.displayProjection(store, { featureId: "extrude-1", portId: "body" });
  ctx.equal("fault display ok", display.ok, true);
  ctx.equal("fault display projection", display.projection, "faulted-display");
  ctx.equal("fault display status", display.status, "faulted");
  ctx.equal("fault display shows last-healthy revision", display.lastHealthyRevision, 1);
  ctx.deepEqual("fault display content is last-healthy", display.content, healthy.content);
  ctx.equal("fault display is not consumable as current", display.consumableAsCurrent, false);
  ctx.equal("fault record is persisted", store.artifacts.get("extrude-1:body@2").status, "faulted");
  ctx.check(
    "no consumption of a faulted revision was accepted",
    observations.consumptions.every((entry) => entry.artifactStatus !== "faulted" || entry.result.ok === false),
    JSON.stringify(observations.consumptions.map((entry) => `${entry.artifactStatus}:${entry.result.ok}`)),
  );
  return "fail-closed";
}

function scenarioPartialConsumed(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-partial" });
  Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "10mm" } });
  recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, { recordId: "extrude-1" }));
  Eval.editDesign(store, { recordId: "extrude-1", baseRevision: 1, params: { depth: "50mm" } });
  const writesBefore = store.writeCount;
  const artifactsBefore = store.artifacts.size;

  const discarded = recordEvaluation(
    store,
    { recordId: "extrude-1", outcome: "partial" },
    Eval.evaluateDesign(store, { recordId: "extrude-1", outcome: "partial" }),
  );
  ctx.equal("uncommitted partial is not ok", discarded.ok, false);
  ctx.equal("uncommitted partial status", discarded.status, "partial-discarded");
  ctx.equal("uncommitted partial is not persisted", discarded.persisted, false);
  ctx.equal("uncommitted partial artifact is null", discarded.artifact, null);
  ctx.equal("uncommitted partial writes nothing", store.writeCount, writesBefore);
  ctx.equal("uncommitted partial adds no artifact", store.artifacts.size, artifactsBefore);

  const missingBinding = { featureId: "extrude-1", portId: "body", outputRevision: 2, consumer: "cam" };
  const missing = recordConsumption(store, missingBinding, Eval.consume(store, missingBinding));
  expectRejected(ctx, "discarded partial consumption", missing, "missing-output");

  const committed = recordEvaluation(
    store,
    { recordId: "extrude-1", outcome: "partial" },
    Eval.evaluateDesign(store, {
      recordId: "extrude-1",
      outcome: "partial",
      explicitSavepointCommit: true,
    }),
  );
  ctx.equal("committed partial is not ok", committed.ok, false);
  ctx.equal("committed partial status", committed.status, "partial");
  ctx.equal("committed partial is marked persistent", committed.persisted, true);
  ctx.equal("committed partial artifact status", committed.artifact.status, "partial");
  ctx.check("committed partial is never marked valid", committed.artifact.status !== "valid", committed.artifact.status);

  const partialBinding = { featureId: "extrude-1", portId: "body", outputRevision: 2, consumer: "cam" };
  const partial = recordConsumption(store, partialBinding, Eval.consume(store, partialBinding));
  expectRejected(ctx, "committed partial consumption", partial, "partial-output");
  ctx.equal("partial artifact remains stored as partial", store.artifacts.get("extrude-1:body@2").status, "partial");
  return "fail-closed";
}

function scenarioDerivedNotDesign(ctx) {
  const store = new Eval.EvalSeparationStore({ documentId: "doc-eval-derived-write" });
  Eval.createDesign(store, { recordId: "extrude-1", params: { depth: "10mm" } });
  const evaluation = recordEvaluation(store, { recordId: "extrude-1" }, Eval.evaluateDesign(store, {
    recordId: "extrude-1",
  }));
  const writeCountBefore = store.writeCount;
  const paramsBefore = JSON.stringify(store.designs.get("extrude-1").params);

  const write = Eval.attemptDerivedWrite(store, {
    artifactId: evaluation.artifact.artifactId,
    params: { depth: "999mm" },
  });
  observations.derivedWrites.push(write);
  expectRejected(ctx, "derived-as-design write", write, "derived-read-only");
  ctx.equal("derived write reports the design unchanged", write.designUnchanged, true);

  const evaluate = Eval.evaluateFromDerivedSource(store, { artifactId: evaluation.artifact.artifactId });
  observations.derivedWrites.push(evaluate);
  expectRejected(ctx, "derived evaluation source", evaluate, "derived-not-design");

  ctx.equal("design revision unchanged", store.designs.get("extrude-1").revision, 1);
  ctx.equal("design params unchanged", JSON.stringify(store.designs.get("extrude-1").params), paramsBefore);
  ctx.equal("no store write occurred", store.writeCount, writeCountBefore);
  return "unsupported";
}

const scenarios = {
  "eval-separation-basic": scenarioBasic,
  "eval-separation-design-edit": scenarioDesignEdit,
  "eval-separation-regenerate": scenarioRegenerate,
  "eval-separation-stale-consumed": scenarioStaleConsumed,
  "eval-separation-faulted-consumed": scenarioFaultedConsumed,
  "eval-separation-partial-consumed": scenarioPartialConsumed,
  "eval-separation-derived-not-design": scenarioDerivedNotDesign,
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-EVAL-1",
    statement: "Design and derived planes are separate: only design params are truth; derived content never mutates the design record or its revision.",
    run(ctx) {
      const store = new Eval.EvalSeparationStore({ documentId: "inv-eval-separation" });
      Eval.createDesign(store, { recordId: "feature-a", params: { depth: "5mm" } });
      const evaluation = Eval.evaluateDesign(store, { recordId: "feature-a" });
      const design = store.designs.get("feature-a");
      ctx.equal("design has no derived content", hasOwn(design, "content"), false);
      ctx.equal("design has no content hash", hasOwn(design, "contentHash"), false);
      ctx.equal("design kind", design.kind, "design");
      ctx.equal("derived kind", evaluation.artifact.kind, "derived");
      ctx.equal("design namespace excludes the artifact", store.designs.has(evaluation.artifact.artifactId), false);
      ctx.equal("artifact namespace excludes the design", store.artifacts.has("feature-a"), false);
      const before = JSON.stringify(Eval.snapshot(store).designs);
      const write = Eval.attemptDerivedWrite(store, {
        artifactId: evaluation.artifact.artifactId,
        params: { depth: "500mm" },
      });
      ctx.equal("derived write is rejected", write.code, "derived-read-only");
      ctx.equal("derived write has zero writes", write.writes, 0);
      ctx.equal("design snapshot is unchanged by derived write", JSON.stringify(Eval.snapshot(store).designs), before);

      let successfulEvaluations = 0;
      let leakedDesignContent = 0;
      for (const observation of observations.evaluations) {
        if (observation.result?.ok !== true) continue;
        successfulEvaluations += 1;
        if (observation.result.artifact?.kind !== "derived") leakedDesignContent += 1;
        if (observation.result.artifact?.designDigest === undefined) leakedDesignContent += 1;
      }
      ctx.check("case evaluations are derived artifacts", successfulEvaluations > 0, String(successfulEvaluations));
      ctx.equal("no evaluation leaked a non-derived artifact", leakedDesignContent, 0);
      ctx.check(
        "every derived write attempt in the case set was rejected with zero writes",
        observations.derivedWrites.length > 0
          && observations.derivedWrites.every((result) => result.ok === false && result.writes === 0),
        JSON.stringify(observations.derivedWrites.map((result) => result.code)),
      );
    },
  },
  {
    id: "INV-EVAL-2",
    statement: "Only a valid derived output whose design revision is current is consumed; stale/faulted/partial/missing outputs fail closed with no content.",
    run(ctx) {
      const consumptions = observations.consumptions;
      ctx.check("case set exercised consumption", consumptions.length >= 8, String(consumptions.length));
      const accepted = consumptions.filter((entry) => entry.result.ok === true);
      const rejected = consumptions.filter((entry) => entry.result.ok === false);
      ctx.check("case set exercised accepted and rejected consumption", accepted.length > 0 && rejected.length > 0, `${accepted.length}/${rejected.length}`);
      ctx.check(
        "every accepted consumption came from a valid artifact",
        accepted.every((entry) => entry.artifactStatus === "valid"),
        accepted.map((entry) => entry.artifactStatus).join(","),
      );
      ctx.check(
        "every accepted consumption matched the current design revision",
        accepted.every((entry) => entry.artifactDesignRevision === entry.currentDesignRevision),
        accepted.map((entry) => `${entry.artifactDesignRevision}/${entry.currentDesignRevision}`).join(","),
      );
      ctx.check(
        "every accepted consumption returned its exact bound output revision",
        accepted.every((entry) =>
          entry.result.outputRef.outputRevision === entry.binding.outputRevision
          && entry.result.outputRef.featureId === entry.binding.featureId
          && entry.result.outputRef.portId === entry.binding.portId),
        JSON.stringify(accepted.map((entry) => entry.result.outputRef)),
      );
      ctx.check(
        "every rejected consumption carries a structured code and no content",
        rejected.every((entry) =>
          typeof entry.result.code === "string"
          && entry.result.code.length > 0
          && !hasOwn(entry.result, "content")),
        rejected.map((entry) => entry.result.code).join(","),
      );
      ctx.check(
        "no faulted or partial artifact was ever consumed successfully",
        consumptions.every((entry) =>
          !["faulted", "partial"].includes(entry.artifactStatus) || entry.result.ok === false),
        JSON.stringify(consumptions.map((entry) => `${entry.artifactStatus ?? "missing"}:${entry.result.ok}`)),
      );

      const store = new Eval.EvalSeparationStore({ documentId: "inv-eval-valid-only" });
      Eval.createDesign(store, { recordId: "feature-b", params: { depth: "1mm" } });
      Eval.evaluateDesign(store, { recordId: "feature-b" });
      const before = store.evaluationCount;
      Eval.editDesign(store, { recordId: "feature-b", baseRevision: 1, params: { depth: "2mm" } });
      const writesBefore = store.writeCount;
      const stale = Eval.consume(store, { featureId: "feature-b", portId: "body", outputRevision: 1 });
      const missing = Eval.consume(store, { featureId: "feature-b", portId: "body", outputRevision: 2 });
      ctx.equal("stale consume fails closed", stale.code, "stale-output");
      ctx.equal("missing consume fails closed", missing.code, "missing-output");
      ctx.equal("failed consumption performs no implicit evaluation", store.evaluationCount, before);
      ctx.equal("failed consumption writes nothing", store.writeCount, writesBefore);
    },
  },
  {
    id: "INV-EVAL-3",
    statement: "A faulted revision retains last-healthy only as an explicitly faulted, non-consumable display projection and blocks downstream consumption.",
    run(ctx) {
      const store = new Eval.EvalSeparationStore({ documentId: "inv-eval-fault" });
      Eval.createDesign(store, { recordId: "feature-c", params: { depth: "3mm" } });
      const healthy = Eval.evaluateDesign(store, { recordId: "feature-c" });
      Eval.editDesign(store, { recordId: "feature-c", baseRevision: 1, params: { depth: "4mm" } });
      const faulted = Eval.evaluateDesign(store, { recordId: "feature-c", outcome: "fault" });
      ctx.equal("faulted evaluation is not ok", faulted.ok, false);
      ctx.equal("faulted status", faulted.artifact.status, "faulted");
      ctx.equal("faulted artifact has no content", faulted.artifact.content, null);
      ctx.equal("last-healthy revision is the prior valid revision", faulted.artifact.lastHealthy.outputRevision, 1);
      ctx.deepEqual("last-healthy content equals the prior valid content", faulted.artifact.lastHealthy.content, healthy.content);
      ctx.equal("last-healthy hash equals the prior valid hash", faulted.artifact.lastHealthy.contentHash, healthy.contentHash);
      ctx.equal("last-healthy is marked non-consumable", faulted.artifact.lastHealthy.consumableAsCurrent, false);
      const consumeFaulted = Eval.consume(store, { featureId: "feature-c", portId: "body", outputRevision: 2 });
      ctx.equal("faulted revision consumption fails closed", consumeFaulted.code, "faulted-output");
      ctx.equal("faulted consumption has no content", hasOwn(consumeFaulted, "content"), false);
      const consumeHealthy = Eval.consume(store, { featureId: "feature-c", portId: "body", outputRevision: 1 });
      ctx.equal("last-healthy revision is stale for current consumption", consumeHealthy.code, "stale-output");
      const display = Eval.displayProjection(store, { featureId: "feature-c", portId: "body" });
      ctx.equal("display is a faulted projection", display.projection, "faulted-display");
      ctx.equal("display is not consumable as current", display.consumableAsCurrent, false);
      ctx.deepEqual("display content is last-healthy only", display.content, healthy.content);
    },
  },
];

executeSuite({
  suite: "eval-separation",
  invariantId: "MAP-I1",
  fixtureRelative: "corpus/eval-separation/eval-separation-basic.json",
  scenarios,
  invariants,
  title: "MAP eval-separation harness execution (synthetic reference model; tooling only, not product evidence)",
});
