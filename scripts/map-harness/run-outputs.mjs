#!/usr/bin/env node
/**
 * Executable MAP-I5 outputs harness (tooling only, not product code).
 *
 * Loads `corpus/outputs/multi-output-consume.json` and executes every skeleton
 * case exactly once against the synthetic OutputRegistry in
 * `lib/outputs-service.mjs`. Fixtures are never rewritten; this run is
 * synthetic reference-model evidence, not product or Gate evidence.
 *
 * Usage:
 *   node scripts/map-harness/run-outputs.mjs
 *   node scripts/map-harness/run-outputs.mjs --json
 */
import {
  OutputRegistry,
  outputsSnapshot,
  portOf,
} from "./lib/outputs-service.mjs";
import { executeSuite } from "./lib/harness-runner.mjs";

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);
const observations = { publishes: [], consumes: [] };

function recordPublish(result) {
  observations.publishes.push(result);
  return result;
}

function recordConsume(request, result) {
  observations.consumes.push({ request, result });
  return result;
}

function patternOutputs(revision) {
  const bodyIds = ["body-seed", "body-instance-1", "body-instance-2"];
  if (revision === 2) bodyIds.push("body-instance-3");
  return [
    {
      portId: "bodySet",
      kind: "bodySet",
      bodySetId: "pattern-1:bodySet",
      bodyIds: revision === 2
        ? ["body-seed", "body-instance-1", "body-instance-2", "body-instance-3"]
        : [...bodyIds],
    },
    {
      portId: "part",
      kind: "part",
      partId: "part-pattern-1",
      bodyIds: revision === 2
        ? ["body-seed", "body-instance-1", "body-instance-2", "body-instance-3"]
        : ["body-seed", "body-instance-1", "body-instance-2"],
    },
    {
      portId: "instance-1",
      kind: "instance",
      instanceName: "instance-1",
      bodyIds: ["body-instance-1"],
    },
    {
      portId: "instance-2",
      kind: "instance",
      instanceName: "instance-2",
      bodyIds: revision === 2 ? ["body-instance-3"] : ["body-instance-2"],
    },
  ];
}

function expectRejected(ctx, label, result, code) {
  ctx.equal(`${label}: ok is false`, result?.ok, false);
  if (code !== undefined) ctx.equal(`${label}: code`, result?.code, code);
  ctx.equal(`${label}: writes`, result?.writes, 0);
  ctx.check(`${label}: exposes no content`, !hasOwn(result, "content"), JSON.stringify(result?.content ?? null));
}

function scenarioMultiOutputConsume(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-multi" });
  const published = recordPublish(registry.publishFeature({
    featureId: "pattern-1",
    outputs: patternOutputs(1),
  }));
  ctx.equal("publish ok", published.ok, true);
  ctx.equal("feature revision", published.revision, 1);
  ctx.equal("all four outputs changed", published.changedPorts.length, 4);
  ctx.deepEqual(
    "each output has its own revision",
    published.changedPorts.map((entry) => [entry.portId, entry.outputRevision]).sort(),
    [["bodySet", 1], ["instance-1", 1], ["instance-2", 1], ["part", 1]],
  );

  const bindings = {
    bodySet: registry.registerBinding({
      consumerId: "drawing",
      featureId: "pattern-1",
      portId: "bodySet",
      outputRevision: 1,
      expectedKind: "bodySet",
    }),
    part: registry.registerBinding({
      consumerId: "bom",
      featureId: "pattern-1",
      portId: "part",
      outputRevision: 1,
      expectedKind: "part",
    }),
    instance1: registry.registerBinding({
      consumerId: "feature-copy-1",
      featureId: "pattern-1",
      portId: "instance-1",
      outputRevision: 1,
      expectedKind: "instance",
    }),
    instance2: registry.registerBinding({
      consumerId: "feature-copy-2",
      featureId: "pattern-1",
      portId: "instance-2",
      outputRevision: 1,
      expectedKind: "instance",
    }),
  };
  for (const [key, result] of Object.entries(bindings)) {
    ctx.equal(`binding ${key} ok`, result.ok, true);
    ctx.equal(`binding ${key} output revision`, result.outputRef.outputRevision, 1);
  }

  const consumes = {};
  for (const [key, portId] of [["bodySet", "bodySet"], ["part", "part"], ["instance1", "instance-1"], ["instance2", "instance-2"]]) {
    const request = { featureId: "pattern-1", portId, outputRevision: 1, expectedKind: portId === "part" ? "part" : portId === "bodySet" ? "bodySet" : "instance" };
    consumes[key] = recordConsume(request, registry.consume(request));
    ctx.equal(`consume ${key} ok`, consumes[key].ok, true);
    ctx.deepEqual(`consume ${key} exact output ref`, consumes[key].outputRef, {
      featureId: "pattern-1",
      portId,
      outputRevision: 1,
    });
  }

  ctx.deepEqual(
    "bodySet carries every pattern body",
    consumes.bodySet.content.bodies.map((body) => body.bodyId),
    ["body-seed", "body-instance-1", "body-instance-2"],
  );
  ctx.deepEqual(
    "instance-1 carries only its own body",
    consumes.instance1.content.bodies.map((body) => body.bodyId),
    ["body-instance-1"],
  );
  ctx.deepEqual(
    "instance-2 carries only its own body",
    consumes.instance2.content.bodies.map((body) => body.bodyId),
    ["body-instance-2"],
  );
  ctx.check(
    "instance ports are not flattened into each other",
    consumes.instance1.content.bodies[0].bodyId !== consumes.instance2.content.bodies[0].bodyId,
    JSON.stringify([consumes.instance1.content, consumes.instance2.content]),
  );
  ctx.equal("part carries its own stable PartId", consumes.part.content.partId, "part-pattern-1");
  ctx.deepEqual("part references the exact bodySet revision", consumes.part.content.bodySetRef, {
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 1,
  });
  ctx.check(
    "every consumed output has a content hash",
    Object.values(consumes).every((entry) => /^sha256:[0-9a-f]{64}$/.test(entry.contentHash)),
    JSON.stringify(Object.values(consumes).map((entry) => entry.contentHash)),
  );
  return "exact-target";
}

function scenarioInvalidate(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-invalidate" });
  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) }));
  const bodyBinding = registry.registerBinding({
    consumerId: "drawing",
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 1,
    expectedKind: "bodySet",
  });
  const partBinding = registry.registerBinding({
    consumerId: "bom",
    featureId: "pattern-1",
    portId: "part",
    outputRevision: 1,
    expectedKind: "part",
  });
  const instance1Binding = registry.registerBinding({
    consumerId: "copy-1",
    featureId: "pattern-1",
    portId: "instance-1",
    outputRevision: 1,
    expectedKind: "instance",
  });
  const instance2Binding = registry.registerBinding({
    consumerId: "copy-2",
    featureId: "pattern-1",
    portId: "instance-2",
    outputRevision: 1,
    expectedKind: "instance",
  });
  ctx.equal("setup bindings ok", [bodyBinding, partBinding, instance1Binding, instance2Binding].every((entry) => entry.ok), true);

  const revised = recordPublish(registry.publishFeature({
    featureId: "pattern-1",
    outputs: patternOutputs(2),
  }));
  ctx.equal("revision ok", revised.ok, true);
  ctx.equal("feature revision advanced", revised.revision, 2);
  ctx.deepEqual(
    "changed output revisions advance",
    revised.changedPorts.map((entry) => [entry.portId, entry.outputRevision]).sort(),
    [["bodySet", 2], ["instance-2", 2], ["part", 2]],
  );
  ctx.deepEqual(
    "unchanged output keeps revision 1",
    revised.unchangedPorts,
    [{ portId: "instance-1", outputRevision: 1 }],
  );
  ctx.deepEqual(
    "changed and removed bindings are invalidated",
    revised.invalidatedBindings.map((entry) => entry.consumerId).sort(),
    ["bom", "copy-2", "drawing"],
  );
  ctx.check(
    "unchanged instance-1 binding remains active",
    revised.invalidatedBindings.every((entry) => entry.consumerId !== "copy-1"),
    JSON.stringify(revised.invalidatedBindings),
  );
  ctx.equal("instance-1 binding status", registry.bindings.get(instance1Binding.binding.bindingId).status, "active");
  ctx.equal("bodySet binding status", registry.bindings.get(bodyBinding.binding.bindingId).status, "invalidated");

  const stillValid = recordConsume(
    { featureId: "pattern-1", portId: "instance-1", outputRevision: 1, expectedKind: "instance" },
    registry.resolveBinding(instance1Binding.binding.bindingId),
  );
  ctx.equal("unchanged binding still resolves", stillValid.ok, true);
  ctx.equal("unchanged binding keeps its revision", stillValid.outputRef.outputRevision, 1);

  const invalidated = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.resolveBinding(bodyBinding.binding.bindingId),
  );
  expectRejected(ctx, "invalidated bodySet binding", invalidated, "invalidated-binding");

  const retiredRevision = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" }),
  );
  expectRejected(ctx, "retired bodySet revision", retiredRevision, "wrong-revision");

  const rebound = registry.registerBinding({
    consumerId: "drawing",
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 2,
    expectedKind: "bodySet",
  });
  ctx.equal("rebinding the current revision succeeds", rebound.ok, true);
  const current = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" }),
  );
  ctx.equal("current revision consumes", current.ok, true);
  ctx.deepEqual(
    "current bodySet includes the new body",
    current.content.bodies.map((body) => body.bodyId),
    ["body-seed", "body-instance-1", "body-instance-2", "body-instance-3"],
  );
  return "exact-target";
}

function scenarioBodySetPartRevision(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-bodyset-part" });
  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) }));
  const firstBodySet = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" }),
  );
  const firstPart = recordConsume(
    { featureId: "pattern-1", portId: "part", outputRevision: 1, expectedKind: "part" },
    registry.consume({ featureId: "pattern-1", portId: "part", outputRevision: 1, expectedKind: "part" }),
  );
  ctx.equal("first bodySet and part consume", firstBodySet.ok && firstPart.ok, true);
  ctx.equal("first bodySet revision", firstBodySet.outputRef.outputRevision, 1);
  ctx.equal("first part revision", firstPart.outputRef.outputRevision, 1);
  ctx.equal("first part content revision", firstPart.content.revision, 1);
  ctx.check(
    "first BodyIds carry revision 1",
    firstBodySet.content.bodies.every((body) => body.revision === 1),
    JSON.stringify(firstBodySet.content.bodies),
  );
  const firstBodyIds = firstBodySet.content.bodies.map((body) => body.bodyId);

  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(2) }));
  const secondBodySet = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" }),
  );
  const secondPart = recordConsume(
    { featureId: "pattern-1", portId: "part", outputRevision: 2, expectedKind: "part" },
    registry.consume({ featureId: "pattern-1", portId: "part", outputRevision: 2, expectedKind: "part" }),
  );
  ctx.equal("second bodySet and part consume", secondBodySet.ok && secondPart.ok, true);
  ctx.equal("BodySet output revision advanced", secondBodySet.outputRef.outputRevision, 2);
  ctx.equal("Part output revision advanced", secondPart.outputRef.outputRevision, 2);
  ctx.equal("Part content revision advanced", secondPart.content.revision, 2);
  ctx.check(
    "existing BodyIds are stable and carry the new revision",
    firstBodyIds.every((bodyId) =>
      secondBodySet.content.bodies.some((body) => body.bodyId === bodyId && body.revision === 2)),
    JSON.stringify(secondBodySet.content.bodies),
  );
  ctx.equal(
    "new membership adds one BodyId with revision 2",
    secondBodySet.content.bodies.length,
    firstBodySet.content.bodies.length + 1,
  );
  ctx.equal("PartId is stable across the change", secondPart.content.partId, firstPart.content.partId);
  ctx.deepEqual("Part references the exact new bodySet revision", secondPart.content.bodySetRef, {
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 2,
  });
  const unchangedInstance = portOf(registry, "pattern-1", "instance-1");
  ctx.equal("unchanged instance output keeps revision 1", unchangedInstance.outputRef.outputRevision, 1);
  ctx.check(
    "unchanged instance body keeps revision 1",
    unchangedInstance.content.bodies.every((body) => body.revision === 1),
    JSON.stringify(unchangedInstance.content.bodies),
  );
  return "exact-target";
}

function scenarioWrongRevisionConsumed(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-wrong-revision" });
  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) }));
  const binding = registry.registerBinding({
    consumerId: "drawing",
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 1,
    expectedKind: "bodySet",
  });
  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(2) }));
  const before = outputsSnapshot(registry);

  const retired = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" }),
  );
  expectRejected(ctx, "retired revision", retired, "wrong-revision");
  ctx.equal("retired revision reports the current revision", retired.currentRevision, 2);
  ctx.equal("retired revision never uses the latest content", retired.latestFallback, false);

  const future = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 9, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 9, expectedKind: "bodySet" }),
  );
  expectRejected(ctx, "never-published revision", future, "wrong-revision");

  const viaBinding = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.resolveBinding(binding.binding.bindingId),
  );
  expectRejected(ctx, "invalidated registered binding", viaBinding, "invalidated-binding");
  ctx.equal("invalidated binding never reads the latest revision", viaBinding.latestFallback, false);

  ctx.deepEqual("failed consumption never mutates the output registry", outputsSnapshot(registry), before);
  return "fail-closed";
}

function scenarioFaultedOutput(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-fault" });
  const healthy = recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) }));
  ctx.equal("healthy publish ok", healthy.ok, true);
  const healthyBodySet = registry.consume({
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 1,
    expectedKind: "bodySet",
  });
  ctx.equal("healthy bodySet consumes", healthyBodySet.ok, true);

  const faulted = recordPublish(registry.publishFeature({
    featureId: "pattern-1",
    outputs: patternOutputs(2),
    fault: true,
  }));
  ctx.equal("faulted publish is a feature revision", faulted.revision, 2);
  ctx.check(
    "all ports are faulted in the faulted revision",
    faulted.changedPorts.every((entry) => entry.status === "faulted"),
    JSON.stringify(faulted.changedPorts),
  );
  const port = portOf(registry, "pattern-1", "bodySet");
  ctx.equal("bodySet status is faulted", port.status, "faulted");
  ctx.equal("faulted port has no current content", port.content, null);
  ctx.equal("faulted port retains last-healthy revision", port.lastHealthy.outputRevision, 1);
  ctx.deepEqual("faulted port retains last-healthy content", port.lastHealthy.content, healthyBodySet.content);
  ctx.equal("last-healthy is not consumable as current", port.lastHealthy.consumableAsCurrent, false);

  const faultedConsume = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "bodySet" }),
  );
  expectRejected(ctx, "faulted output revision", faultedConsume, "faulted-output");
  ctx.equal("faulted consume keeps last-healthy blocked", faultedConsume.lastHealthyConsumableAsCurrent, false);

  const bindFaulted = registry.registerBinding({
    consumerId: "drawing",
    featureId: "pattern-1",
    portId: "bodySet",
    outputRevision: 2,
    expectedKind: "bodySet",
  });
  expectRejected(ctx, "binding a faulted output", bindFaulted, "faulted-output");

  const oldRevision = recordConsume(
    { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
    registry.consume({ featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" }),
  );
  expectRejected(ctx, "old revision after fault", oldRevision, "wrong-revision");
  ctx.equal("faulted consumption itself never succeeds", faultedConsume.ok, false);
  return "fail-closed";
}

function scenarioWrongOutputKind(ctx) {
  const registry = new OutputRegistry({ workspaceId: "ws-outputs-kind" });
  recordPublish(registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) }));
  const bindingsBefore = registry.bindings.size;

  expectRejected(
    ctx,
    "part-typed binding on bodySet",
    registry.registerBinding({
      consumerId: "bom",
      featureId: "pattern-1",
      portId: "bodySet",
      outputRevision: 1,
      expectedKind: "part",
    }),
    "wrong-output-kind",
  );
  expectRejected(
    ctx,
    "part-typed consume on bodySet",
    recordConsume(
      { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "part" },
      registry.consume({
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 1,
        expectedKind: "part",
      }),
    ),
    "wrong-output-kind",
  );
  expectRejected(
    ctx,
    "unknown output port",
    recordConsume(
      { featureId: "pattern-1", portId: "faces", outputRevision: 1, expectedKind: "faceSet" },
      registry.consume({
        featureId: "pattern-1",
        portId: "faces",
        outputRevision: 1,
        expectedKind: "faceSet",
      }),
    ),
    "unknown-output",
  );
  expectRejected(
    ctx,
    "unknown feature",
    recordConsume(
      { featureId: "missing", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" },
      registry.consume({
        featureId: "missing",
        portId: "bodySet",
        outputRevision: 1,
        expectedKind: "bodySet",
      }),
    ),
    "unknown-output",
  );
  ctx.equal("no invalid binding was recorded", registry.bindings.size, bindingsBefore);
  ctx.check(
    "no kind mismatch returned another port's content",
    observations.consumes
      .filter((entry) => entry.request.expectedKind === "part" && entry.request.portId === "bodySet")
      .every((entry) => entry.result.ok === false && !hasOwn(entry.result, "content")),
    JSON.stringify(observations.consumes.filter((entry) =>
      entry.request.expectedKind === "part" && entry.request.portId === "bodySet")),
  );
  return "fail-closed";
}

const scenarios = {
  "outputs-multi-output-consume": scenarioMultiOutputConsume,
  "outputs-invalidate": scenarioInvalidate,
  "outputs-bodyset-part-revision": scenarioBodySetPartRevision,
  "outputs-wrong-revision-consumed": scenarioWrongRevisionConsumed,
  "outputs-faulted-output": scenarioFaultedOutput,
  "outputs-wrong-output-kind": scenarioWrongOutputKind,
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-OUT-1",
    statement: "Every output, BodySet, and Part carries an exact revision; unchanged ports keep their revision while changed ports advance.",
    run(ctx) {
      const registry = new OutputRegistry({ workspaceId: "inv-outputs-revisions" });
      const first = registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) });
      ctx.equal("first publish ok", first.ok, true);
      for (const [portId, output] of registry.feature("pattern-1").ports) {
        ctx.check(
          `${portId}: outputRef has featureId/portId/outputRevision`,
          output.outputRef.featureId === "pattern-1"
            && output.outputRef.portId === portId
            && Number.isSafeInteger(output.outputRef.outputRevision)
            && output.outputRef.outputRevision >= 1,
          JSON.stringify(output.outputRef),
        );
        ctx.check(
          `${output.outputRef.portId}: content hash is present`,
          /^sha256:[0-9a-f]{64}$/.test(output.contentHash),
          output.contentHash,
        );
      }
      const bodySet = portOf(registry, "pattern-1", "bodySet");
      const part = portOf(registry, "pattern-1", "part");
      ctx.check(
        "BodySet content bodies carry BodyId + revision",
        bodySet.content.bodies.every((body) =>
          typeof body.bodyId === "string" && Number.isSafeInteger(body.revision)),
        JSON.stringify(bodySet.content.bodies),
      );
      ctx.equal("Part content carries its own revision", part.content.revision, part.outputRef.outputRevision);
      ctx.equal("Part carries a stable PartId", part.content.partId, "part-pattern-1");

      const second = registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(2) });
      ctx.equal("second publish ok", second.ok, true);
      const instanceOne = portOf(registry, "pattern-1", "instance-1");
      ctx.equal("unchanged instance keeps revision 1", instanceOne.outputRef.outputRevision, 1);
      ctx.equal("changed bodySet advances to revision 2", portOf(registry, "pattern-1", "bodySet").outputRef.outputRevision, 2);
      ctx.equal("changed part advances to revision 2", portOf(registry, "pattern-1", "part").outputRef.outputRevision, 2);
      ctx.equal("PartId stays stable after revision", portOf(registry, "pattern-1", "part").content.partId, "part-pattern-1");
      ctx.check(
        "BodyIds are stable across revisions",
        bodySet.content.bodies.every((body) =>
          portOf(registry, "pattern-1", "bodySet").content.bodies.some((next) => next.bodyId === body.bodyId)),
        JSON.stringify(portOf(registry, "pattern-1", "bodySet").content.bodies),
      );
      let published = 0;
      for (const observation of observations.publishes) {
        if (!observation?.ok) continue;
        published += 1;
        for (const changed of observation.changedPorts) {
          ctx.check(
            "observed changed port carries a positive output revision",
            Number.isSafeInteger(changed.outputRevision) && changed.outputRevision >= 1,
            JSON.stringify(changed),
          );
        }
      }
      ctx.check("case set published outputs", published > 0, String(published));
    },
  },
  {
    id: "INV-OUT-2",
    statement: "Downstream binds one exact output revision and kind; invalidated/faulted/removed/wrong-revision outputs fail closed with no content and no latest fallback.",
    run(ctx) {
      const registry = new OutputRegistry({ workspaceId: "inv-outputs-binding" });
      registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) });
      const unchangedBinding = registry.registerBinding({
        consumerId: "copy-1",
        featureId: "pattern-1",
        portId: "instance-1",
        outputRevision: 1,
        expectedKind: "instance",
      });
      const changedBinding = registry.registerBinding({
        consumerId: "drawing",
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 1,
        expectedKind: "bodySet",
      });
      ctx.equal("setup bindings ok", unchangedBinding.ok && changedBinding.ok, true);
      const revision = registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(2) });
      ctx.equal("revise ok", revision.ok, true);
      ctx.equal("unchanged binding survives revise", registry.bindings.get(unchangedBinding.binding.bindingId).status, "active");
      ctx.equal("changed binding is invalidated", registry.bindings.get(changedBinding.binding.bindingId).status, "invalidated");
      const surviving = registry.resolveBinding(unchangedBinding.binding.bindingId);
      ctx.equal("unchanged binding resolves at revision 1", surviving.ok && surviving.outputRef.outputRevision === 1, true);
      const retired = registry.resolveBinding(changedBinding.binding.bindingId);
      ctx.equal("invalidated binding fails closed", retired.code, "invalidated-binding");
      const wrongRevision = registry.consume({
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 1,
        expectedKind: "bodySet",
      });
      ctx.equal("wrong revision fails closed", wrongRevision.code, "wrong-revision");
      ctx.equal("wrong revision emits no content", hasOwn(wrongRevision, "content"), false);
      const wrongKind = registry.consume({
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 2,
        expectedKind: "part",
      });
      ctx.equal("wrong kind fails closed", wrongKind.code, "wrong-output-kind");
      const exact = registry.consume({
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 2,
        expectedKind: "bodySet",
      });
      ctx.equal("exact binding resolves", exact.ok, true);
      ctx.equal("exact binding returns revision 2", exact.outputRef.outputRevision, 2);

      let successCount = 0;
      let failureCount = 0;
      for (const observation of observations.consumes) {
        const { request, result } = observation;
        if (result?.ok === true) {
          successCount += 1;
          ctx.check(
            "observed success binds the requested port and revision",
            result.outputRef.featureId === request.featureId
              && result.outputRef.portId === request.portId
              && result.outputRef.outputRevision === request.outputRevision,
            JSON.stringify({ request, outputRef: result.outputRef }),
          );
          ctx.check(
            "observed success does not substitute a different output kind",
            request.expectedKind === undefined || result.kind === request.expectedKind,
            `${request.expectedKind} vs ${result.kind}`,
          );
          ctx.equal("observed success is a read", result.writes, 0);
        } else {
          failureCount += 1;
          ctx.equal("observed failure emits no content", hasOwn(result, "content"), false);
          ctx.check(
            "observed failure has a structured code",
            typeof result?.code === "string" && result.code.length > 0,
            String(result?.code),
          );
        }
      }
      ctx.check("case set exercised exact binding successes", successCount > 0, String(successCount));
      ctx.check("case set exercised fail-closed consumption", failureCount > 0, String(failureCount));
    },
  },
  {
    id: "INV-OUT-3",
    statement: "Output invalidation is exact and read-only: a failed or retired binding never mutates the registry or reads the newest output.",
    run(ctx) {
      const registry = new OutputRegistry({ workspaceId: "inv-outputs-invalidation" });
      registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(1) });
      registry.publishFeature({ featureId: "pattern-1", outputs: patternOutputs(2) });
      const before = outputsSnapshot(registry);
      const attempts = [
        ["retired revision", { featureId: "pattern-1", portId: "bodySet", outputRevision: 1, expectedKind: "bodySet" }],
        ["never-published revision", { featureId: "pattern-1", portId: "part", outputRevision: 8, expectedKind: "part" }],
        ["wrong kind", { featureId: "pattern-1", portId: "bodySet", outputRevision: 2, expectedKind: "part" }],
        ["unknown port", { featureId: "pattern-1", portId: "missing", outputRevision: 2, expectedKind: "bodySet" }],
      ];
      for (const [label, request] of attempts) {
        const result = registry.consume(request);
        ctx.check(`${label}: fails closed`, result.ok === false, JSON.stringify(result));
        ctx.equal(`${label}: emits no content`, hasOwn(result, "content"), false);
        ctx.equal(`${label}: writes nothing`, result.writes, 0);
        ctx.deepEqual(`${label}: registry unchanged`, outputsSnapshot(registry), before);
      }
      const current = registry.consume({
        featureId: "pattern-1",
        portId: "bodySet",
        outputRevision: 2,
        expectedKind: "bodySet",
      });
      ctx.equal("current output still resolves", current.ok, true);
      ctx.deepEqual(
        "current output carries the revised membership",
        current.content.bodies.map((body) => body.bodyId),
        ["body-seed", "body-instance-1", "body-instance-2", "body-instance-3"],
      );
    },
  },
];

executeSuite({
  suite: "outputs",
  invariantId: "MAP-I5",
  fixtureRelative: "corpus/outputs/multi-output-consume.json",
  scenarios,
  invariants,
  title: "MAP outputs harness execution (synthetic reference model; tooling only, not product evidence)",
});
