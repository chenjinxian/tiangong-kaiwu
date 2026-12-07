#!/usr/bin/env node
/**
 * Executable MAP-I6 configuration harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/config/context.json` and executes every declared case exactly
 * once against the synthetic reference model in `lib/config-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Negative
 * cases exercise the forbidden path (cross-config cache/compiled reuse,
 * unconfigured downgrade, unknown/incomplete context) and prove it fails closed
 * with zero consumed values or writes.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-config.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Config from "./lib/config-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "config", "context.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const V1 = { versionId: "v1", changesetId: "cs-1" };
const V2 = { versionId: "v2", changesetId: "cs-2" };
const BASE_TOKEN = { changesetId: "cs-1", journalSeq: 10, sessionId: "session-a", branchId: "branch-main" };
const quantity = Config.configHelpers.quantity;
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

function definitionV1(defaultOptionId = "small") {
  return {
    workspaceRef: { documentId: "doc-1", workspaceId: "ws-ps-1" },
    configSchemaVersion: "1",
    configDefinitionVersion: "cdv-1",
    properties: [
      {
        propertyId: "size",
        name: "Size",
        kind: "list",
        options: [
          { optionId: "small", value: "small" },
          { optionId: "large", value: "large" },
        ],
        defaultOptionId,
      },
      {
        propertyId: "thickness",
        name: "Thickness",
        kind: "range",
        valueType: "length",
        minimum: quantity(1, "mm"),
        maximum: quantity(10, "mm"),
        step: quantity(1, "mm"),
        defaultValue: quantity(2, "mm"),
      },
      { propertyId: "paint", name: "Paint", kind: "checkbox", defaultValue: true },
    ],
    rules: [
      {
        ruleId: "r-suppress",
        kind: "feature.suppression",
        target: { featureId: "feature-chamfer" },
        suppressed: { propertyId: "size", equals: "large" },
      },
      {
        ruleId: "r-depth",
        kind: "feature.parameter",
        target: { featureId: "feature-extrude", fieldKey: "depth" },
        value: { kind: "property", propertyId: "thickness" },
      },
      {
        ruleId: "r-width",
        kind: "variable.override",
        target: { variableId: "var-width" },
        value: {
          kind: "listChoice",
          propertyId: "size",
          choices: [
            { optionId: "small", value: quantity(10, "mm") },
            { optionId: "large", value: quantity(20, "mm") },
          ],
        },
      },
      {
        ruleId: "r-number",
        kind: "part.property",
        target: { partId: "part-1", propertyId: "number" },
        value: {
          kind: "listChoice",
          propertyId: "size",
          choices: [
            { optionId: "small", value: "PN-S" },
            { optionId: "large", value: "PN-L" },
          ],
        },
      },
    ],
    visibilityConditions: [],
    inputPropagations: [],
  };
}

const selection = (size, thickness, paint) => [
  { propertyId: "size", kind: "list", optionId: size },
  { propertyId: "thickness", kind: "range", value: quantity(thickness, "mm") },
  { propertyId: "paint", kind: "checkbox", value: paint },
];

function baseTree() {
  return {
    params: {
      "feature-extrude": { depth: quantity(5, "mm") },
      "feature-chamfer": {},
    },
    variables: { "var-width": quantity(12, "mm") },
    suppression: { "feature-chamfer": false },
    partProperties: { "part-1": { number: "PN-BASE" } },
  };
}

function cacheInput(context, definition, overrides = {}) {
  return {
    documentRef: "doc-1",
    workspaceRef: "ws-ps-1",
    versionRef: V1,
    featureId: "feature-extrude",
    portId: "main",
    paramsVersion: 3,
    definitionVersion: 2,
    context,
    definition,
    queryResolutionDigest: "sha256:q-1",
    revision: "cs-1",
    kernel: { id: "trueform", version: "1" },
    solver: { id: "shengmo", version: "1" },
    tolerances: { solverLength: 1e-6 },
    seed: 7,
    ...overrides,
  };
}

function makeContext(definition, values) {
  return Config.makeConfigContext(definition, { versionRef: V1, selectedValues: values });
}

// ---------------------------------------------------------------------------
// Case API
// ---------------------------------------------------------------------------

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    observations: [],
    executions: 0,
    primary: null,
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
    observe(result, meta = {}) {
      rec.observations.push({ result, meta });
      return result;
    },
    primary(result) {
      rec.primary = result;
      rec.observations.push({ result, meta: { primary: true } });
      return result;
    },
  };
}

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  const code = result.error?.code ?? "";
  if (code.startsWith("unsupported")) return "unsupported";
  return "fail-closed";
}

function expectOk(api, label, result) {
  api.check(`${label}: ok`, result?.ok === true, `ok=${result?.ok} code=${result?.error?.code ?? ""}`);
  return result?.ok === true;
}

function expectFail(api, label, result, code) {
  api.check(`${label}: ok is false`, result?.ok === false, `ok=${result?.ok}`);
  if (code !== undefined) {
    api.check(`${label}: error code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  }
  api.check(`${label}: no effective values`, !hasOwn(result, "effective"), JSON.stringify(Object.keys(result ?? {})));
}

// ---------------------------------------------------------------------------
// Handlers (one per fixture case, invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: one single tree, two configurations, base values untouched.
  "config-override"(api) {
    const definition = definitionV1("small");
    const contextAResult = api.observe(makeContext(definition, selection("small", 2, true)));
    const contextBResult = api.observe(makeContext(definition, selection("large", 8, false)));
    const madeA = expectOk(api, "context A", contextAResult);
    const madeB = expectOk(api, "context B", contextBResult);
    if (!madeA || !madeB) return;

    const base = baseTree();
    const baseSnapshot = Config.stableStringify(base);
    const a = api.observe(Config.applyConfigRules({ definition, context: contextAResult.context, base }));
    const b = api.observe(Config.applyConfigRules({ definition, context: contextBResult.context, base }));
    expectOk(api, "effective A", a);
    expectOk(api, "effective B", b);
    if (!a.ok || !b.ok) return;

    const quantityEquals = Config.configHelpers.sameQuantity;
    api.check(
      "A: feature parameter overridden by the thickness property",
      quantityEquals(a.effective.params["feature-extrude"].depth, quantity(2, "mm")),
      JSON.stringify(a.effective.params["feature-extrude"]),
    );
    api.check(
      "B: feature parameter follows its own configuration",
      quantityEquals(b.effective.params["feature-extrude"].depth, quantity(8, "mm")),
      JSON.stringify(b.effective.params["feature-extrude"]),
    );
    api.check(
      "A: variable override listChoice small -> 10mm",
      quantityEquals(a.effective.variables["var-width"], quantity(10, "mm")),
      JSON.stringify(a.effective.variables),
    );
    api.check(
      "B: variable override listChoice large -> 20mm",
      quantityEquals(b.effective.variables["var-width"], quantity(20, "mm")),
      JSON.stringify(b.effective.variables),
    );
    api.check(
      "A: suppression rule result false",
      a.effective.suppression["feature-chamfer"] === false,
      String(a.effective.suppression["feature-chamfer"]),
    );
    api.check(
      "B: same rule suppresses the feature",
      b.effective.suppression["feature-chamfer"] === true,
      String(b.effective.suppression["feature-chamfer"]),
    );
    api.check(
      "A: part property listChoice maps to PN-S",
      a.effective.partProperties["part-1"].number === "PN-S",
      JSON.stringify(a.effective.partProperties),
    );
    api.check(
      "B: part property listChoice maps to PN-L",
      b.effective.partProperties["part-1"].number === "PN-L",
      JSON.stringify(b.effective.partProperties),
    );
    api.check(
      "base params/variables/suppression/properties are not rewritten by either configuration",
      Config.stableStringify(base) === baseSnapshot,
      "base mutated",
    );
    api.check(
      "both evaluations report baseUnchanged",
      a.baseUnchanged === true && b.baseUnchanged === true,
      `${a.baseUnchanged}/${b.baseUnchanged}`,
    );
    api.check(
      "configurations produce different resolvedConfigDigests",
      a.contextDigest !== b.contextDigest,
      `${a.contextDigest} vs ${b.contextDigest}`,
    );
    api.check(
      "each effective projection carries its own configuration digest",
      a.contextDigest === Config.contextDigest(contextAResult.context, definition).digest &&
        b.contextDigest === Config.contextDigest(contextBResult.context, definition).digest,
      `${a.contextDigest}/${b.contextDigest}`,
    );
    api.check(
      "policy version recorded for both",
      a.configDefinitionVersion === "cdv-1" && b.configDefinitionVersion === "cdv-1",
      `${a.configDefinitionVersion}/${b.configDefinitionVersion}`,
    );

    api.primary(a);
  },

  // Positive: configured defaults apply rules; unconfigured stays base-only.
  "config-default-rules"(api) {
    const definition = definitionV1("large");
    const made = api.observe(Config.makeConfigContext(definition, { versionRef: V1 }));
    expectOk(api, "default context", made);
    if (!made.ok) return;
    api.check(
      "default context is configured without an explicit selection",
      made.context.kind === "configured",
      made.context.kind,
    );
    api.check(
      "default selection completes every property",
      made.context.instance.selectedValues.length === 3,
      String(made.context.instance.selectedValues.length),
    );
    api.check(
      "default list option large is selected",
      made.context.instance.selectedValues.some(
        (entry) => entry.propertyId === "size" && entry.optionId === "large",
      ),
      JSON.stringify(made.context.instance.selectedValues),
    );

    const base = baseTree();
    const configured = api.observe(Config.applyConfigRules({ definition, context: made.context, base }));
    expectOk(api, "configured default evaluation", configured);
    if (configured.ok) {
      api.check(
        "rules run for the configured default instance",
        configured.appliedRules === 4,
        String(configured.appliedRules),
      );
      api.check(
        "default configuration suppresses chamfer through the rule",
        configured.effective.suppression["feature-chamfer"] === true,
        String(configured.effective.suppression["feature-chamfer"]),
      );
      api.check(
        "default configuration overrides depth through the rule",
        Config.configHelpers.sameQuantity(configured.effective.params["feature-extrude"].depth, quantity(2, "mm")),
        JSON.stringify(configured.effective.params["feature-extrude"]),
      );
    }

    const unconfigured = api.observe(Config.makeConfigContext(null, { versionRef: V1 }));
    expectOk(api, "unconfigured context", unconfigured);
    if (!unconfigured.ok) return;
    const baseOnly = api.observe(
      Config.applyConfigRules({ definition: null, context: unconfigured.context, base }),
    );
    expectOk(api, "unconfigured evaluation", baseOnly);
    if (baseOnly.ok) {
      api.check(
        "unconfigured workspace applies zero rules",
        baseOnly.appliedRules === 0,
        String(baseOnly.appliedRules),
      );
      api.check(
        "unconfigured workspace keeps base suppression",
        baseOnly.effective.suppression["feature-chamfer"] === false,
        String(baseOnly.effective.suppression["feature-chamfer"]),
      );
      api.check(
        "unconfigured workspace keeps base depth",
        Config.configHelpers.sameQuantity(baseOnly.effective.params["feature-extrude"].depth, quantity(5, "mm")),
        JSON.stringify(baseOnly.effective.params["feature-extrude"]),
      );
    }
    api.check(
      "configured default and unconfigured contexts have distinct digests",
      configured.ok &&
        baseOnly.ok &&
        configured.contextDigest !== baseOnly.contextDigest,
      `${configured.contextDigest ?? ""} vs ${baseOnly.contextDigest ?? ""}`,
    );

    const badDefault = definitionV1("large");
    badDefault.properties[0].defaultOptionId = "missing";
    const rejected = api.observe(Config.validateConfigDefinition(badDefault));
    expectFail(api, "invalid default definition", rejected, "invalidDefinition");

    api.primary(configured);
  },

  // Positive: complete cache keys include config revision/values; stale entries miss.
  "config-stale-cache"(api) {
    const definition = definitionV1("small");
    const madeA = api.observe(makeContext(definition, selection("small", 2, true)));
    const madeB = api.observe(makeContext(definition, selection("large", 8, false)));
    expectOk(api, "context A", madeA);
    expectOk(api, "context B", madeB);
    if (!madeA.ok || !madeB.ok) return;

    const keyA = api.observe(Config.configCacheKey(cacheInput(madeA.context, definition)));
    const keyARepeat = api.observe(Config.configCacheKey(cacheInput(madeA.context, definition)));
    const keyB = api.observe(Config.configCacheKey(cacheInput(madeB.context, definition)));
    expectOk(api, "cache key A", keyA);
    expectOk(api, "cache key B", keyB);
    if (!keyA.ok || !keyB.ok || !keyARepeat.ok) return;
    api.check(
      "identical configuration produces an identical complete key",
      keyA.key === keyARepeat.key,
      `${keyA.key} vs ${keyARepeat.key}`,
    );
    api.check(
      "different selected values change the cache key",
      keyA.key !== keyB.key,
      `${keyA.key} vs ${keyB.key}`,
    );
    api.check(
      "key components include configRevision",
      keyA.components.configRevision === "v1",
      String(keyA.components.configRevision),
    );
    api.check(
      "key components include configDefinitionVersion",
      keyA.components.configDefinitionVersion === "cdv-1",
      String(keyA.components.configDefinitionVersion),
    );
    api.check(
      "key components include selectedValuesDigest and resolvedConfigDigest",
      typeof keyA.components.selectedValuesDigest === "string" &&
        keyA.components.resolvedConfigDigest.startsWith("sha256:"),
      JSON.stringify({
        selected: keyA.components.selectedValuesDigest,
        resolved: keyA.components.resolvedConfigDigest,
      }),
    );

    const cache = new Config.ConfigCache();
    const stored = api.observe(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyA.components.resolvedConfigDigest,
        artifactId: "artifact-A",
        value: { depth: quantity(2, "mm") },
      }),
    );
    expectOk(api, "store A", stored);

    const missB = api.observe(
      cache.lookup({ key: keyB.key, context: madeB.context, definition }),
      { requestedDigest: keyB.components.resolvedConfigDigest },
    );
    api.check(
      "B's key misses because no B artifact is cached",
      missB.ok === false && missB.status === "miss" && missB.hit === false,
      `${missB.ok}/${missB.status}/${missB.hit}`,
    );
    api.check("B's miss consumed no artifact", !hasOwn(missB, "artifactId") && missB.writes === 0, JSON.stringify(missB));
    api.check(
      "the cache still holds only A's entry",
      cache.size() === 1,
      String(cache.size()),
    );

    const hitA = api.observe(
      cache.lookup({ key: keyA.key, context: madeA.context, definition }),
      { requestedDigest: keyA.components.resolvedConfigDigest },
    );
    expectOk(api, "A cache hit", hitA);
    if (hitA.ok) {
      api.check("A hit returns A's artifact", hitA.artifactId === "artifact-A", hitA.artifactId);
      api.check(
        "A hit echoes A's resolvedConfigDigest",
        hitA.resolvedConfigDigest === keyA.components.resolvedConfigDigest,
        hitA.resolvedConfigDigest,
      );
    }

    const definitionV2 = { ...definitionV1("small"), configDefinitionVersion: "cdv-2" };
    const madeAV2 = api.observe(
      Config.makeConfigContext(definitionV2, { versionRef: V2, selectedValues: selection("small", 2, true) }),
    );
    expectOk(api, "context A at definition v2", madeAV2);
    if (!madeAV2.ok) return;
    const keyAV2 = api.observe(
      Config.configCacheKey(cacheInput(madeAV2.context, definitionV2, { versionRef: V2, revision: "cs-2" })),
    );
    expectOk(api, "cache key A v2", keyAV2);
    if (!keyAV2.ok) return;
    api.check(
      "config revision/definition change produces a new key",
      keyAV2.key !== keyA.key,
      `${keyA.key} vs ${keyAV2.key}`,
    );
    const stale = api.observe(
      cache.lookup({ key: keyA.key, context: madeAV2.context, definition: definitionV2 }),
      { requestedDigest: keyAV2.components.resolvedConfigDigest },
    );
    expectFail(api, "old key under new configuration", stale, "configDigestMismatch");
    api.check("stale lookup consumed no artifact", stale.hit === false && stale.writes === 0, JSON.stringify(stale));
    api.check(
      "the old entry is still available only under its original configuration",
      cache.lookup({ key: keyA.key, context: madeA.context, definition }).ok === true,
      "old configuration hit failed",
    );

    api.primary(hitA);
  },

  // Negative: A's cached artifact/resolution must never serve B.
  "config-cache-leak"(api) {
    const definition = definitionV1("small");
    const madeA = api.observe(makeContext(definition, selection("small", 2, true)));
    const madeB = api.observe(makeContext(definition, selection("large", 8, false)));
    expectOk(api, "context A", madeA);
    expectOk(api, "context B", madeB);
    if (!madeA.ok || !madeB.ok) return;
    const digestA = Config.contextDigest(madeA.context, definition);
    const digestB = Config.contextDigest(madeB.context, definition);
    expectOk(api, "digest A", digestA);
    expectOk(api, "digest B", digestB);
    if (!digestA.ok || !digestB.ok) return;

    const keyA = Config.configCacheKey(cacheInput(madeA.context, definition));
    const cache = new Config.ConfigCache();
    cache.store({
      key: keyA.key,
      resolvedConfigDigest: digestA.digest,
      artifactId: "artifact-A",
      value: { depth: quantity(2, "mm"), partNumber: "PN-S" },
    });
    const entry = cache.entries.get(keyA.key);

    const leakedLookup = api.observe(
      cache.lookup({ key: keyA.key, context: madeB.context, definition }),
      { requestedDigest: digestB.digest, entryDigest: digestA.digest },
    );
    expectFail(api, "cross-config cache lookup", leakedLookup, "configDigestMismatch");
    api.check(
      "leaked lookup is not a hit and carries no artifact",
      leakedLookup.hit === false && !hasOwn(leakedLookup, "artifactId") && !hasOwn(leakedLookup, "value"),
      JSON.stringify(leakedLookup),
    );
    api.check(
      "lookup reports both digests rather than falling back",
      leakedLookup.entryDigest === digestA.digest && leakedLookup.requestedDigest === digestB.digest,
      JSON.stringify({ entry: leakedLookup.entryDigest, requested: leakedLookup.requestedDigest }),
    );

    const reused = api.observe(
      cache.reuseArtifact({ entry, context: madeB.context, definition }),
    );
    expectFail(api, "cross-config artifact reuse", reused, "crossConfigReuse");
    api.check("artifact reuse wrote nothing", reused.writes === undefined || reused.writes === 0, String(reused.writes));

    const compiledA = {
      resolvedConfigDigest: digestA.digest,
      refs: [{ kind: "face", id: "face-anchor", resolvedId: "face-a" }],
    };
    const compiledLeak = api.observe(
      Config.reuseCompiledResolution({ compiled: compiledA, context: madeB.context, definition }),
    );
    expectFail(api, "cross-config compiled resolution", compiledLeak, "crossConfigResolution");
    api.check(
      "compiled resolution retains its own digest only",
      JSON.stringify(compiledA.refs).includes("face-a") && !JSON.stringify(compiledLeak).includes("face-b"),
      JSON.stringify(compiledLeak),
    );

    const freshB = api.observe(
      Config.applyConfigRules({ definition, context: madeB.context, base: baseTree() }),
    );
    expectOk(api, "fresh B evaluation", freshB);
    if (freshB.ok) {
      api.check(
        "fresh B evaluation produces B values, never A values",
        freshB.effective.partProperties["part-1"].number === "PN-L" &&
          Config.configHelpers.sameQuantity(freshB.effective.params["feature-extrude"].depth, quantity(8, "mm")),
        JSON.stringify(freshB.effective),
      );
      api.check(
        "fresh B evaluation carries B's digest",
        freshB.contextDigest === digestB.digest,
        freshB.contextDigest,
      );
    }

    api.primary(leakedLookup);
  },

  // Positive: command/eval/receipt/writeback threading with stable digest.
  "config-command-receipt"(api) {
    const definition = definitionV1("small");
    const made = api.observe(makeContext(definition, selection("small", 2, true)));
    expectOk(api, "context", made);
    if (!made.ok) return;
    const envelopeResult = api.observe(
      Config.makeCommandEnvelope({
        opId: "op-config-1",
        baseRevision: BASE_TOKEN,
        idempotencyKey: "idem-config-1",
        actor: "user-1",
        sessionId: "session-a",
        groupId: "group-config-1",
        context: made.context,
        definition,
        payload: { featureId: "feature-extrude", depthRule: "thickness" },
      }),
    );
    expectOk(api, "command envelope", envelopeResult);
    if (!envelopeResult.ok) return;
    const envelope = envelopeResult.envelope;
    const expectedDigest = Config.contextDigest(made.context, definition);
    expectOk(api, "expected digest", expectedDigest);
    if (!expectedDigest.ok) return;
    api.check(
      "envelope carries the complete ConfigContext",
      Config.stableStringify(envelope.config) === Config.stableStringify(made.context),
      "envelope config differs",
    );
    api.check(
      "envelope carries the resolvedConfigDigest",
      envelope.resolvedConfigDigest === expectedDigest.digest,
      envelope.resolvedConfigDigest,
    );
    api.check(
      "envelope payload is hashed",
      typeof envelope.payloadHash === "string" && envelope.payloadHash.startsWith("sha256:"),
      envelope.payloadHash,
    );

    const preview = api.observe(
      Config.executeFeatureCommand({ envelope, definition, base: baseTree(), featureId: "feature-extrude", preview: true }),
    );
    expectOk(api, "preview", preview);
    const commit = api.observe(
      Config.executeFeatureCommand({ envelope, definition, base: baseTree(), featureId: "feature-extrude", preview: false }),
    );
    expectOk(api, "commit", commit);
    if (!preview.ok || !commit.ok) return;
    api.check("preview writes nothing", preview.writes === 0 && preview.receipt.status === "previewed", `${preview.writes}/${preview.receipt.status}`);
    api.check("commit writes the effective result", commit.writes > 0 && commit.receipt.status === "committed", `${commit.writes}/${commit.receipt.status}`);
    api.check(
      "preview and commit share the same config digest",
      preview.receipt.resolvedConfigDigest === commit.receipt.resolvedConfigDigest &&
        commit.receipt.resolvedConfigDigest === expectedDigest.digest,
      `${preview.receipt.resolvedConfigDigest} / ${commit.receipt.resolvedConfigDigest}`,
    );
    api.check(
      "receipt echoes configDefinitionVersion and selectedValuesDigest",
      commit.receipt.configDefinitionVersion === "cdv-1" &&
        commit.receipt.selectedValuesDigest === expectedDigest.selectedValuesDigest,
      JSON.stringify(commit.receipt),
    );
    api.check(
      "commit result carries the effective depth",
      Config.configHelpers.sameQuantity(commit.effective.params["feature-extrude"].depth, quantity(2, "mm")),
      JSON.stringify(commit.effective.params["feature-extrude"]),
    );

    const writeback = api.observe(
      Config.writebackWithConfig({ receipt: commit.receipt, currentContext: made.context, definition }),
    );
    expectOk(api, "writeback with unchanged config", writeback);
    api.check("writeback accepted with one write", writeback.writes === 1, String(writeback.writes));

    const madeB = api.observe(makeContext(definition, selection("large", 8, false)));
    if (madeB.ok) {
      const stale = api.observe(
        Config.writebackWithConfig({ receipt: commit.receipt, currentContext: madeB.context, definition }),
      );
      expectFail(api, "writeback after config change", stale, "staleConfig");
      api.check("stale writeback is zero-write", stale.writes === 0, String(stale.writes));
    }

    api.primary(commit);
  },

  // Positive: per-config reference resolution; compiled resolution is not shared.
  "config-ref-resolution"(api) {
    const definition = definitionV1("small");
    const madeA = api.observe(makeContext(definition, selection("small", 2, true)));
    const madeB = api.observe(makeContext(definition, selection("large", 8, false)));
    expectOk(api, "context A", madeA);
    expectOk(api, "context B", madeB);
    if (!madeA.ok || !madeB.ok) return;
    const digestA = Config.contextDigest(madeA.context, definition);
    const digestB = Config.contextDigest(madeB.context, definition);
    if (!digestA.ok || !digestB.ok) return;
    const targetsByDigest = {
      [digestA.digest]: { "face-anchor": "face-a" },
      [digestB.digest]: { "face-anchor": "face-b" },
    };
    const ref = { kind: "face", id: "face-anchor" };
    const resolvedA = api.observe(
      Config.resolveConfiguredReference({ context: madeA.context, definition, ref, targetsByDigest }),
    );
    const resolvedB = api.observe(
      Config.resolveConfiguredReference({ context: madeB.context, definition, ref, targetsByDigest }),
    );
    expectOk(api, "reference A", resolvedA);
    expectOk(api, "reference B", resolvedB);
    if (!resolvedA.ok || !resolvedB.ok) return;
    api.check("configuration A resolves face-a", resolvedA.ref.resolvedId === "face-a", resolvedA.ref.resolvedId);
    api.check("configuration B resolves face-b", resolvedB.ref.resolvedId === "face-b", resolvedB.ref.resolvedId);
    api.check(
      "each resolution records its own per-config digest",
      resolvedA.ref.resolvedConfigDigest === digestA.digest &&
        resolvedB.ref.resolvedConfigDigest === digestB.digest,
      `${resolvedA.ref.resolvedConfigDigest}/${resolvedB.ref.resolvedConfigDigest}`,
    );
    api.check(
      "per-config targets differ at the same pinned version",
      resolvedA.ref.resolvedId !== resolvedB.ref.resolvedId &&
        Config.stableStringify(resolvedA.ref) !== Config.stableStringify(resolvedB.ref),
      "targets identical",
    );

    const compiledA = { resolvedConfigDigest: digestA.digest, refs: [resolvedA.ref] };
    const reuseA = api.observe(
      Config.reuseCompiledResolution({ compiled: compiledA, context: madeA.context, definition }),
    );
    expectOk(api, "compiled reuse under A", reuseA);
    const reuseB = api.observe(
      Config.reuseCompiledResolution({ compiled: compiledA, context: madeB.context, definition }),
    );
    expectFail(api, "compiled reuse under B", reuseB, "crossConfigResolution");
    api.check(
      "compiled reuse failure reports both config digests",
      reuseB.error?.details?.compiledDigest === digestA.digest &&
        reuseB.error?.details?.requestedDigest === digestB.digest,
      JSON.stringify(reuseB.error?.details ?? {}),
    );
    const missing = api.observe(
      Config.resolveConfiguredReference({
        context: madeB.context,
        definition,
        ref,
        targetsByDigest: { [digestA.digest]: { "face-anchor": "face-a" } },
      }),
    );
    expectFail(api, "missing per-config target", missing, "missingConfigTarget");
    api.check(
      "no head/global fallback to A's target",
      !JSON.stringify(missing).includes("face-a"),
      JSON.stringify(missing),
    );

    api.primary(resolvedB);
  },

  // Positive: tree/BOM projections keyed by configuration; quantity from occurrences.
  "config-tree-bom"(api) {
    const definition = definitionV1("small");
    const madeA = api.observe(makeContext(definition, selection("small", 2, true)));
    const madeB = api.observe(makeContext(definition, selection("large", 8, false)));
    expectOk(api, "context A", madeA);
    expectOk(api, "context B", madeB);
    if (!madeA.ok || !madeB.ok) return;
    const features = [
      { featureId: "feature-extrude", name: "Extrude" },
      { featureId: "feature-chamfer", name: "Chamfer" },
    ];
    const treeA = api.observe(
      Config.projectConfigTree({ workspaceRef: "ws-ps-1", versionRef: V1, context: madeA.context, definition, features }),
    );
    const treeB = api.observe(
      Config.projectConfigTree({ workspaceRef: "ws-ps-1", versionRef: V1, context: madeB.context, definition, features }),
    );
    expectOk(api, "tree A", treeA);
    expectOk(api, "tree B", treeB);
    if (!treeA.ok || !treeB.ok) return;
    api.check(
      "A tree contains the chamfer feature",
      treeA.rows.some((row) => row.featureId === "feature-chamfer"),
      JSON.stringify(treeA.rows.map((row) => row.featureId)),
    );
    api.check(
      "B tree suppresses the chamfer feature",
      !treeB.rows.some((row) => row.featureId === "feature-chamfer") &&
        treeB.suppressed.includes("feature-chamfer"),
      JSON.stringify({ rows: treeB.rows.map((row) => row.featureId), suppressed: treeB.suppressed }),
    );
    api.check(
      "tree keys and rows carry the exact config digest",
      treeA.key !== treeB.key &&
        treeA.rows.every((row) => row.resolvedConfigDigest === treeA.resolvedConfigDigest) &&
        treeB.rows.every((row) => row.resolvedConfigDigest === treeB.resolvedConfigDigest),
      `${treeA.key}/${treeB.key}`,
    );

    const parts = [
      { partId: "part-1", propertyRevision: "props-r1", valid: true, baseNumber: "PN-BASE", occurrenceCount: 2 },
    ];
    const bomA = api.observe(Config.projectConfigBom({ context: madeA.context, definition, parts }));
    const bomB = api.observe(Config.projectConfigBom({ context: madeB.context, definition, parts }));
    expectOk(api, "BOM A", bomA);
    expectOk(api, "BOM B", bomB);
    if (!bomA.ok || !bomB.ok) return;
    api.check("BOM A uses configured part number PN-S", bomA.items[0].partNumber === "PN-S", bomA.items[0].partNumber);
    api.check("BOM B uses configured part number PN-L", bomB.items[0].partNumber === "PN-L", bomB.items[0].partNumber);
    api.check(
      "BOM quantity is the occurrence count in both configurations",
      bomA.totalQuantity === 2 && bomB.totalQuantity === 2 && bomA.items[0].quantity === 2 && bomB.items[0].quantity === 2,
      `${bomA.totalQuantity}/${bomB.totalQuantity}`,
    );
    api.check(
      "BOM keys differ per configuration and items carry the digest",
      bomA.key !== bomB.key &&
        bomA.items[0].resolvedConfigDigest === bomA.resolvedConfigDigest &&
        bomB.items[0].resolvedConfigDigest === bomB.resolvedConfigDigest,
      `${bomA.key}/${bomB.key}`,
    );

    const blocked = api.observe(
      Config.projectConfigBom({
        context: madeA.context,
        definition,
        parts: [{ ...parts[0], valid: false }],
      }),
    );
    expectFail(api, "BOM with invalid property revision", blocked, "bomBlocked");
    api.check(
      "blocked BOM names the part and emits no items",
      JSON.stringify(blocked.error?.details?.blockedPartIds) === JSON.stringify(["part-1"]) && !hasOwn(blocked, "items"),
      JSON.stringify(blocked.error?.details ?? {}),
    );

    api.primary(bomA);
  },

  // Negative: missing/unknown/incomplete configuration never downgrades to base.
  "config-missing-context"(api) {
    const definition = definitionV1("small");
    const made = api.observe(makeContext(definition, selection("small", 2, true)));
    expectOk(api, "control context", made);
    if (!made.ok) return;

    const missing = api.observe(Config.applyConfigRules({ definition, context: undefined, base: baseTree() }));
    expectFail(api, "missing ConfigContext", missing, "configRequired");

    const unconfigured = api.observe(Config.makeConfigContext(null, { versionRef: V1 }));
    expectOk(api, "unconfigured context construction", unconfigured);
    let degraded = null;
    if (unconfigured.ok) {
      degraded = api.observe(
        Config.applyConfigRules({ definition, context: unconfigured.context, base: baseTree() }),
      );
      expectFail(api, "configured workspace with unconfigured context", degraded, "configuredWorkspaceRequiresContext");
      api.check(
        "no base fallback is emitted for the degraded context",
        !hasOwn(degraded, "effective") && !hasOwn(degraded, "base"),
        JSON.stringify(Object.keys(degraded)),
      );
    }

    const unknownProperty = api.observe(
      Config.makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: [...selection("small", 2, true), { propertyId: "ghost", kind: "checkbox", value: true }],
      }),
    );
    expectFail(api, "unknown selected property", unknownProperty, "unknownProperty");

    const incompleteContext = {
      kind: "configured",
      versionRef: V1,
      instance: {
        configDefinitionVersion: "cdv-1",
        selectedValues: [{ propertyId: "size", kind: "list", optionId: "small" }],
      },
    };
    const incomplete = api.observe(Config.contextDigest(incompleteContext, definition));
    expectFail(api, "incomplete instance", incomplete, "incompleteSelection");
    api.check(
      "incomplete instance names the missing properties",
      (incomplete.error?.details?.missing ?? []).includes("thickness") &&
        (incomplete.error?.details?.missing ?? []).includes("paint"),
      JSON.stringify(incomplete.error?.details ?? {}),
    );

    const wrongVersionContext = {
      kind: "configured",
      versionRef: V1,
      instance: {
        configDefinitionVersion: "cdv-99",
        selectedValues: selection("small", 2, true),
      },
    };
    const wrongVersion = api.observe(Config.contextDigest(wrongVersionContext, definition));
    expectFail(api, "unknown definition version", wrongVersion, "definitionVersionMismatch");

    const unknownSchema = { ...definitionV1("small"), configSchemaVersion: "2" };
    const highSchema = api.observe(Config.validateConfigDefinition(unknownSchema));
    expectFail(api, "unknown high config schema", highSchema, "unknownHighConfigSchemaVersion");

    const noEnvelopeContext = api.observe(
      Config.makeCommandEnvelope({
        opId: "op-missing",
        baseRevision: BASE_TOKEN,
        actor: "user-1",
        sessionId: "session-a",
        definition,
      }),
    );
    expectFail(api, "command without ConfigContext", noEnvelopeContext, "configRequired");
    const noEvalContext = api.observe(
      Config.executeFeatureCommand({
        envelope: { opId: "op-missing", groupId: "g", resolvedConfigDigest: "sha256:x" },
        definition,
        base: baseTree(),
      }),
    );
    expectFail(api, "eval without ConfigContext", noEvalContext, "configRequired");

    api.primary(degraded ?? missing);
  },
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions
// ---------------------------------------------------------------------------

function makeInvariantRecord(id, statement) {
  return { id, statement, checks: [] };
}

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
}

function finishInvariant(rec) {
  return {
    id: rec.id,
    statement: rec.statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariantContextThreading() {
  const rec = makeInvariantRecord(
    "INV-1",
    "One ConfigContext and resolvedConfigDigest are carried through command, eval, cache, ref, tree, and BOM without substitution.",
  );
  const definition = definitionV1("small");
  const madeA = makeContext(definition, selection("small", 2, true));
  const madeB = makeContext(definition, selection("large", 8, false));
  invariantCheck(rec, "control contexts build", madeA.ok && madeB.ok, `${madeA.ok}/${madeB.ok}`);
  if (!madeA.ok || !madeB.ok) return finishInvariant(rec);
  const digest = Config.contextDigest(madeA.context, definition);
  invariantCheck(rec, "control digest builds", digest.ok, digest.error?.code ?? "");
  if (!digest.ok) return finishInvariant(rec);

  const envelope = Config.makeCommandEnvelope({
    opId: "inv-op",
    baseRevision: BASE_TOKEN,
    actor: "user",
    sessionId: "session-a",
    context: madeA.context,
    definition,
  });
  const evalResult = envelope.ok
    ? Config.executeFeatureCommand({
        envelope: envelope.envelope,
        definition,
        base: baseTree(),
        featureId: "feature-extrude",
        preview: false,
      })
    : envelope;
  const key = Config.configCacheKey(cacheInput(madeA.context, definition));
  const ref = Config.resolveConfiguredReference({
    context: madeA.context,
    definition,
    ref: { kind: "face", id: "face-anchor" },
    targetsByDigest: { [digest.digest]: { "face-anchor": "face-a" } },
  });
  const tree = Config.projectConfigTree({
    workspaceRef: "ws-ps-1",
    versionRef: V1,
    context: madeA.context,
    definition,
    features: [{ featureId: "feature-extrude" }],
  });
  const bom = Config.projectConfigBom({
    context: madeA.context,
    definition,
    parts: [{ partId: "part-1", propertyRevision: "props-r1", valid: true, occurrenceCount: 1 }],
  });

  const carriers = [
    ["command", envelope.ok === true && envelope.envelope.resolvedConfigDigest === digest.digest],
    ["eval", evalResult.ok === true && evalResult.receipt.resolvedConfigDigest === digest.digest],
    ["cache", key.ok === true && key.components.resolvedConfigDigest === digest.digest],
    ["ref", ref.ok === true && ref.resolvedConfigDigest === digest.digest],
    ["tree", tree.ok === true && tree.resolvedConfigDigest === digest.digest],
    ["bom", bom.ok === true && bom.resolvedConfigDigest === digest.digest],
  ];
  invariantCheck(
    rec,
    "all six carriers expose the same resolvedConfigDigest",
    carriers.every(([, ok]) => ok),
    carriers.map(([name, ok]) => `${name}:${ok}`).join(","),
  );
  invariantCheck(
    rec,
    "cache key carries config revision and selected-values digest",
    key.ok &&
      key.components.configRevision === V1.versionId &&
      key.components.configDefinitionVersion === "cdv-1" &&
      typeof key.components.selectedValuesDigest === "string",
    key.ok ? JSON.stringify(key.components) : key.error?.code,
  );
  const keyB = Config.configCacheKey(cacheInput(madeB.context, definition));
  invariantCheck(
    rec,
    "a different configuration yields a different key and digest",
    keyB.ok && keyB.key !== key.key && keyB.components.resolvedConfigDigest !== digest.digest,
    `${key.key}/${keyB.key}`,
  );
  return finishInvariant(rec);
}

function invariantCacheIsolation(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-2",
    "No cache hit, artifact, or compiled resolution from one configuration is served to another; stale keys miss.",
  );
  let leakedHits = 0;
  let hits = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const result = observation.result;
      if (result?.status !== "hit" || result.hit !== true) continue;
      hits += 1;
      const requested = observation.meta?.requestedDigest;
      if (requested !== undefined && result.resolvedConfigDigest !== requested) {
        leakedHits += 1;
      }
    }
  }
  invariantCheck(
    rec,
    "every observed cache hit matches the requested configuration digest",
    hits > 0 && leakedHits === 0,
    `${hits} hits, ${leakedHits} mismatched`,
  );

  const definition = definitionV1("small");
  const madeA = makeContext(definition, selection("small", 2, true));
  const madeB = makeContext(definition, selection("large", 8, false));
  if (!madeA.ok || !madeB.ok) {
    invariantCheck(rec, "control contexts", false, "context build failed");
    return finishInvariant(rec);
  }
  const digestA = Config.contextDigest(madeA.context, definition);
  const digestB = Config.contextDigest(madeB.context, definition);
  const keyA = Config.configCacheKey(cacheInput(madeA.context, definition));
  const cache = new Config.ConfigCache();
  cache.store({
    key: keyA.key,
    resolvedConfigDigest: digestA.digest,
    artifactId: "artifact-inv-A",
    value: { value: "A-only" },
  });
  const lookupB = cache.lookup({ key: keyA.key, context: madeB.context, definition });
  invariantCheck(
    rec,
    "reusing A's key with B is rejected with a digest mismatch and no artifact",
    lookupB.ok === false &&
      lookupB.error?.code === "configDigestMismatch" &&
      lookupB.hit === false &&
      !hasOwn(lookupB, "artifactId") &&
      lookupB.writes === 0,
    JSON.stringify(lookupB),
  );
  const collision = Config.configCacheKey(cacheInput(madeB.context, definition));
  const sameKeyStore = cache.store({
    key: keyA.key,
    resolvedConfigDigest: digestB.digest,
    artifactId: "artifact-inv-B",
    value: { value: "B-only" },
  });
  invariantCheck(
    rec,
    "one cache key cannot be re-bound to a different configuration digest",
    sameKeyStore.ok === false && sameKeyStore.error?.code === "cacheKeyCollision" && collision.key !== keyA.key,
    JSON.stringify(sameKeyStore),
  );
  const missingField = Config.configCacheKey(cacheInput(madeA.context, definition, { kernel: undefined }));
  invariantCheck(
    rec,
    "the complete evaluation key requires every semantic component",
    missingField.ok === false && missingField.error?.code === "cacheKeyIncomplete",
    JSON.stringify(missingField),
  );
  return finishInvariant(rec);
}

function invariantOverrideSeparation(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-3",
    "Configuration rules change effective values per configuration but never rewrite base params/variables; unconfigured workspaces apply no rules; defaults still apply rules.",
  );
  const definition = definitionV1("small");
  const madeA = makeContext(definition, selection("small", 2, true));
  const madeB = makeContext(definition, selection("large", 8, false));
  if (!madeA.ok || !madeB.ok) {
    invariantCheck(rec, "control contexts", false, "context build failed");
    return finishInvariant(rec);
  }
  const base = baseTree();
  const baseSnapshot = Config.stableStringify(base);
  const a = Config.applyConfigRules({ definition, context: madeA.context, base });
  const b = Config.applyConfigRules({ definition, context: madeB.context, base });
  invariantCheck(
    rec,
    "A and B produce different effective values",
    a.ok &&
      b.ok &&
      a.effective.suppression["feature-chamfer"] !== b.effective.suppression["feature-chamfer"] &&
      a.effective.partProperties["part-1"].number !== b.effective.partProperties["part-1"].number,
    `${JSON.stringify(a.effective ?? a.error)} / ${JSON.stringify(b.effective ?? b.error)}`,
  );
  invariantCheck(
    rec,
    "base tree is byte-identical after both configurations",
    Config.stableStringify(base) === baseSnapshot && a.baseUnchanged === true && b.baseUnchanged === true,
    "base mutation observed",
  );
  const unconfigured = Config.makeConfigContext(null, { versionRef: V1 });
  const baseOnly = unconfigured.ok
    ? Config.applyConfigRules({ definition: null, context: unconfigured.context, base })
    : unconfigured;
  invariantCheck(
    rec,
    "unconfigured evaluation applies zero rules and keeps base values",
    baseOnly.ok === true &&
      baseOnly.appliedRules === 0 &&
      baseOnly.effective.suppression["feature-chamfer"] === false,
    JSON.stringify(baseOnly.error ?? baseOnly.effective ?? {}),
  );
  const definitionDefault = definitionV1("large");
  const madeDefault = Config.makeConfigContext(definitionDefault, { versionRef: V1 });
  const defaultApplied = madeDefault.ok
    ? Config.applyConfigRules({ definition: definitionDefault, context: madeDefault.context, base })
    : madeDefault;
  invariantCheck(
    rec,
    "an implicit default configuration still applies rules",
    defaultApplied.ok === true &&
      defaultApplied.appliedRules === 4 &&
      defaultApplied.effective.suppression["feature-chamfer"] === true,
    JSON.stringify(defaultApplied.error ?? defaultApplied.effective ?? {}),
  );
  let badOverlap = null;
  if (madeA.ok) {
    const overlapping = {
      ...definition,
      rules: [
        ...definition.rules,
        {
          ruleId: "r-depth-2",
          kind: "feature.parameter",
          target: { featureId: "feature-extrude", fieldKey: "depth" },
          value: { kind: "constant", value: quantity(9, "mm") },
        },
      ],
    };
    badOverlap = Config.applyConfigRules({ definition: overlapping, context: madeA.context, base });
  }
  invariantCheck(
    rec,
    "overlapping rules on one target fail closed instead of using array precedence",
    badOverlap?.ok === false && badOverlap.error?.code === "overlappingRules",
    JSON.stringify(badOverlap?.error ?? badOverlap),
  );
  const failedWithEffective = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (observation.result?.ok === false && hasOwn(observation.result, "effective")) {
        failedWithEffective.push(caseRecord.id);
      }
    }
  }
  invariantCheck(
    rec,
    "no failing case observation exposes effective values",
    failedWithEffective.length === 0,
    failedWithEffective.join(","),
  );
  return finishInvariant(rec);
}

function invariantFailClosedContext() {
  const rec = makeInvariantRecord(
    "INV-4",
    "Missing, unknown, incomplete, or version-mismatched configuration fails closed with no unconfigured or base-parameter fallback.",
  );
  const definition = definitionV1("small");
  const missing = Config.contextDigest(undefined, definition);
  invariantCheck(
    rec,
    "missing context is configRequired",
    missing.ok === false && missing.error?.code === "configRequired",
    JSON.stringify(missing.error ?? {}),
  );
  const unconfigured = Config.makeConfigContext(null, { versionRef: V1 });
  const degrade = unconfigured.ok
    ? Config.contextDigest(unconfigured.context, definition)
    : unconfigured;
  invariantCheck(
    rec,
    "configured workspace with unconfigured context is rejected",
    degrade.ok === false && degrade.error?.code === "configuredWorkspaceRequiresContext",
    JSON.stringify(degrade.error ?? {}),
  );
  const incomplete = Config.contextDigest(
    {
      kind: "configured",
      versionRef: V1,
      instance: { configDefinitionVersion: "cdv-1", selectedValues: [] },
    },
    definition,
  );
  invariantCheck(
    rec,
    "incomplete instance is rejected",
    incomplete.ok === false && incomplete.error?.code === "incompleteSelection",
    JSON.stringify(incomplete.error ?? {}),
  );
  const unknownHigh = Config.validateConfigDefinition({ ...definition, configSchemaVersion: "3" });
  invariantCheck(
    rec,
    "unknown high config schema version fails closed",
    unknownHigh.ok === false && unknownHigh.error?.code === "unknownHighConfigSchemaVersion",
    JSON.stringify(unknownHigh.error ?? {}),
  );
  const wrongVersion = Config.contextDigest(
    {
      kind: "configured",
      versionRef: V1,
      instance: { configDefinitionVersion: "cdv-unknown", selectedValues: selection("small", 2, true) },
    },
    definition,
  );
  invariantCheck(
    rec,
    "definition version mismatch is stale",
    wrongVersion.ok === false && wrongVersion.error?.code === "definitionVersionMismatch",
    JSON.stringify(wrongVersion.error ?? {}),
  );
  return finishInvariant(rec);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function formatCaseLine(caseRecord) {
  return `${caseRecord.pass ? "PASS" : "FAIL"} ${caseRecord.id} [${caseRecord.kind}, ${caseRecord.expectedOutcome}, ${
    caseRecord.negative ? "negative" : "positive"
  }] (${caseRecord.checks.length} checks)`;
}

function printCaseFailures(caseRecord) {
  for (const check of caseRecord.checks.filter((entry) => !entry.ok)) {
    console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
  }
}

function main() {
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`MAP config harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP config harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "config" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP config harness: fixture header must be suite=config, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
    );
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
    console.error("MAP config harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1;
    try {
      handlers[meta.id](api);
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    if (rec.primary === null) {
      rec.checks.push({ name: "handler recorded a primary result", ok: false, detail: "missing" });
    } else {
      const actual = outcomeOf(rec.primary);
      rec.checks.push({
        name: `expectedOutcome ${meta.expectedOutcome}`,
        ok: actual === meta.expectedOutcome,
        detail: actual,
      });
      if (meta.expectedOutcome === "exact-target") {
        rec.checks.push({ name: "primary result succeeds", ok: rec.primary.ok === true, detail: String(rec.primary.ok) });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok: rec.primary.ok === false && typeof rec.primary.error?.code === "string",
          detail: rec.primary.error?.code ?? "<none>",
        });
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantContextThreading, []],
    ["INV-2", invariantCacheIsolation, [caseRecords]],
    ["INV-3", invariantOverrideSeparation, [caseRecords]],
    ["INV-4", invariantFailClosedContext, []],
  ];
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

  const executedOnce =
    caseRecords.length === fixtureIds.length && caseRecords.every((caseRecord) => caseRecord.executions === 1);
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
  const casesPassed = caseRecords.filter((caseRecord) => caseRecord.pass).length;
  const invariantsPassed = invariantRuns.filter((invariant) => invariant.ok).length;
  const summary = {
    casesPassed,
    casesFailed: caseRecords.length - casesPassed,
    invariantsPassed,
    invariantsFailed: invariantRuns.length - invariantsPassed,
    ok: coverage.exact && casesPassed === caseRecords.length && invariantsPassed === invariantRuns.length,
  };

  if (emitJson) {
    const report = {
      suite: "config",
      harness: "MAP-I6",
      synthetic: true,
      productEvidence: false,
      fixture: fixtureDisplay,
      coverage,
      cases: caseRecords.map((caseRecord) => ({
        id: caseRecord.id,
        kind: caseRecord.kind,
        negative: caseRecord.negative,
        expectedOutcome: caseRecord.expectedOutcome,
        status: caseRecord.pass ? "PASS" : "FAIL",
        checks: caseRecord.checks,
      })),
      invariants: invariantRuns.map((invariant) => ({
        id: invariant.id,
        statement: invariant.statement,
        status: invariant.ok ? "PASS" : "FAIL",
        checks: invariant.checks,
      })),
      summary,
    };
    console.log(JSON.stringify(report, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  console.log("MAP config harness (MAP-I6 / ADR-MAP-13) — synthetic tooling, not product evidence");
  console.log(`Fixture: ${fixtureDisplay} (${fixtureIds.length} cases, status=${fixture.status ?? "<none>"})`);
  console.log("");
  for (const caseRecord of caseRecords) {
    console.log(formatCaseLine(caseRecord));
    if (!caseRecord.pass) printCaseFailures(caseRecord);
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
  console.log("All contexts are synthetic; this run is harness tooling, not product or Gate evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();
