#!/usr/bin/env node
/**
 * Executable MAP-I7 versioned-contract harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/contract/manifest.json` and executes every declared case
 * exactly once against the synthetic reference model in
 * `lib/contract-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Negative
 * cases prove strict unknown-key rejection (never stripping), unknown high
 * versions fail closed, and no normalized output or handshake is produced from
 * an invalid manifest/recipe.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-contract.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Contract from "./lib/contract-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "contract", "manifest.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

const OP_HASH_V1 = "sha256:op-extrude-v1";
const OP_HASH_V2 = "sha256:op-extrude-v2";

function manifestV1() {
  return {
    schemaVersion: 1,
    registryVersion: "registry-2026.12",
    source: {
      spec: "onshape-help",
      specVersion: "1",
      pageCount: 158,
      semanticCount: 150,
      nonConceptCount: 122,
    },
    interfaces: [
      {
        interfaceId: "PartStudio/extrude",
        paramsVersion: 1,
        definitionVersion: 1,
        ports: [{ portId: "main", bodyKind: "solid" }],
        fieldMetadata: [
          { name: "depth", inputKind: "keyboard", valueKind: "quantity", unit: "mm" },
          { name: "endBound", inputKind: "list", valueKind: "enum" },
        ],
        migrations: [
          {
            from: 1,
            to: 2,
            renameFields: [{ from: "endBound", to: "endCondition" }],
            addFields: [
              { name: "secondEnd", inputKind: "list", valueKind: "enum", default: "none" },
            ],
          },
        ],
        evidenceStatus: "doc-explicit",
        realStackRef: null,
      },
    ],
  };
}

function registryV1() {
  return {
    ops: [
      { opType: "extrude", opVersion: 1, contractHash: OP_HASH_V1 },
      { opType: "chamfer", opVersion: 1, contractHash: "sha256:op-chamfer-v1" },
    ],
  };
}

function registryV2() {
  return {
    ops: [...registryV1().ops, { opType: "extrude", opVersion: 2, contractHash: OP_HASH_V2 }],
  };
}

function recipeV1() {
  return {
    recipeId: "recipe-slot-extrude",
    recipeVersion: 1,
    interfaceId: "PartStudio/extrude",
    steps: [
      {
        stepId: "s1",
        opType: "extrude",
        opVersion: 1,
        needs: [],
        args: { depth: { kind: "quantity", value: 2, unit: "mm" } },
      },
      {
        stepId: "s2",
        opType: "extrude",
        opVersion: 1,
        needs: ["s1"],
        args: {
          depth: { kind: "quantity", value: 3, unit: "mm" },
          base: { kind: "stepOutput", stepId: "s1", portId: "main" },
        },
      },
      {
        stepId: "s3",
        opType: "extrude",
        opVersion: 1,
        needs: ["s2"],
        args: { depth: { kind: "quantity", value: 4, unit: "mm" } },
      },
    ],
    registryPins: { "extrude@1": OP_HASH_V1 },
    provenance: { origin: "recipe", authorRef: "user-1", trustLevel: "verified" },
  };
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
  const errorCodes = (result.errors ?? []).map((entry) => entry.code);
  if (code.startsWith("unsupported") || errorCodes.includes("unsupported")) return "unsupported";
  return "fail-closed";
}

function expectOk(api, label, result) {
  api.check(`${label}: ok`, result?.ok === true, `ok=${result?.ok} code=${result?.error?.code ?? ""}`);
  return result?.ok === true;
}

function expectFail(api, label, result, code) {
  api.check(`${label}: ok is false`, result?.ok === false, `ok=${result?.ok}`);
  if (code !== undefined) {
    const codes = [result?.error?.code, ...(result?.errors ?? []).map((entry) => entry.code)].filter(Boolean);
    api.check(`${label}: reports ${code}`, codes.includes(code), codes.join(",") || "<none>");
  }
  return result?.ok === false;
}

function errorCodesOf(result) {
  return [result?.error?.code, ...(result?.errors ?? []).map((entry) => entry.code)].filter(Boolean);
}

// ---------------------------------------------------------------------------
// Handlers (one per fixture case, invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: deterministic semantic hash and handshake.
  "contract-manifest-hash"(api) {
    const manifest = manifestV1();
    const validated = api.observe(Contract.validateManifest(manifest));
    expectOk(api, "manifest validation", validated);
    if (!validated.ok) return;

    const hash1 = api.observe({ ok: true, hash: Contract.contractHashOf(manifest) });
    const hash2 = api.observe({ ok: true, hash: Contract.contractHashOf(manifestV1()) });
    api.check(
      "semantic hash is deterministic",
      hash1.hash === hash2.hash && hash1.hash.startsWith("sha256:"),
      `${hash1.hash} vs ${hash2.hash}`,
    );
    const sealed = api.observe(Contract.sealManifest(manifest));
    const verified = api.observe(Contract.verifyManifestHash(sealed));
    expectOk(api, "sealed manifest verification", verified);
    api.check(
      "sealed contractHash equals the computed semantic hash",
      sealed.contractHash === hash1.hash,
      `${sealed.contractHash} vs ${hash1.hash}`,
    );

    const evidenceVariant = manifestV1();
    evidenceVariant.interfaces[0].evidenceStatus = "needs-review";
    evidenceVariant.interfaces[0].realStackRef = "stack://not-semantic";
    evidenceVariant.interfaces[0].defaultsEvidence = { status: "live-required", sourceRefs: [] };
    const evidenceHash = api.observe({ ok: true, hash: Contract.contractHashOf(evidenceVariant) });
    api.check(
      "evidence/realStack metadata does not change the semantic hash",
      evidenceHash.hash === hash1.hash,
      `${evidenceHash.hash} vs ${hash1.hash}`,
    );

    const semanticParams = manifestV1();
    semanticParams.interfaces[0].paramsVersion = 2;
    const semanticParamsHash = Contract.contractHashOf(semanticParams);
    api.check(
      "semantic paramsVersion change alters the hash",
      semanticParamsHash !== hash1.hash,
      semanticParamsHash,
    );
    const semanticPorts = manifestV1();
    semanticPorts.interfaces[0].ports[0].bodyKind = "sheet";
    const semanticPortsHash = Contract.contractHashOf(semanticPorts);
    api.check(
      "semantic port change alters the hash",
      semanticPortsHash !== hash1.hash,
      semanticPortsHash,
    );

    const peer = api.observe(Contract.sealManifest(manifestV1()));
    const accepted = api.observe(Contract.handshake(sealed, peer));
    expectOk(api, "equal-hash handshake", accepted);
    const mismatchPeer = api.observe(Contract.sealManifest(semanticPorts));
    const rejected = api.observe(Contract.handshake(sealed, mismatchPeer));
    expectFail(api, "mismatched-hash handshake", rejected, "contractHashMismatch");
    api.check(
      "mismatch reports both hashes",
      rejected.error?.details?.local === hash1.hash && rejected.error?.details?.remote === semanticPortsHash,
      JSON.stringify(rejected.error?.details ?? {}),
    );

    const tampered = { ...sealed, contractHash: "sha256:tampered" };
    const tamperCheck = api.observe(Contract.verifyManifestHash(tampered));
    expectFail(api, "tampered hash verification", tamperCheck, "contractHashMismatch");
    const unsigned = manifestV1();
    const unsignedCheck = api.observe(Contract.verifyManifestHash(unsigned));
    expectFail(api, "unsigned manifest verification", unsignedCheck, "missingContractHash");

    api.primary(verified);
  },

  // Positive: dry-run verifies without writing; apply migrates N-1 and validates.
  "contract-migration-n-1"(api) {
    const manifest = manifestV1();
    const sourceSnapshot = Contract.stableStringify(manifest);
    const dryRun = api.observe(Contract.planMigration(manifest, { dryRun: true }));
    expectOk(api, "dry-run plan", dryRun);
    if (!dryRun.ok) return;
    api.check("dry-run writes nothing", dryRun.writes === 0 && dryRun.dryRun === true, `${dryRun.writes}/${dryRun.dryRun}`);
    api.check(
      "dry-run leaves the source manifest byte-identical",
      dryRun.sourceUnchanged === true && Contract.stableStringify(manifest) === sourceSnapshot,
      "source changed",
    );
    api.check(
      "dry-run produces a validated target preview",
      dryRun.targetPreview.interfaces[0].paramsVersion === 2 &&
        dryRun.targetPreview.interfaces[0].definitionVersion === 2,
      JSON.stringify({
        paramsVersion: dryRun.targetPreview.interfaces[0].paramsVersion,
        definitionVersion: dryRun.targetPreview.interfaces[0].definitionVersion,
      }),
    );
    api.check(
      "dry-run reports the declared rename and added default",
      dryRun.operations.length === 2 &&
        dryRun.operations.some((operation) => operation.op === "renameField" && operation.to === "endCondition") &&
        dryRun.operations.some((operation) => operation.op === "addField" && operation.field === "secondEnd"),
      JSON.stringify(dryRun.operations),
    );
    const noDryRunFlag = api.observe(Contract.planMigration(manifest, {}));
    expectFail(api, "migration without explicit dryRun", noDryRunFlag, "dryRunRequired");

    const applied = api.observe(Contract.applyMigration(manifest));
    expectOk(api, "applied migration", applied);
    if (!applied.ok) return;
    api.check("apply writes one migration fact", applied.writes === 1, String(applied.writes));
    api.check(
      "apply leaves the source manifest unchanged",
      applied.sourceUnchanged === true && Contract.stableStringify(manifest) === sourceSnapshot,
      "source changed",
    );
    api.check(
      "migrated manifest bumps params/definition versions",
      applied.manifest.interfaces[0].paramsVersion === 2 &&
        applied.manifest.interfaces[0].definitionVersion === 2,
      JSON.stringify(applied.manifest.interfaces[0]),
    );
    const fields = applied.manifest.interfaces[0].fieldMetadata.map((field) => field.name);
    api.check(
      "renamed field endCondition is present and endBound is gone",
      fields.includes("endCondition") && !fields.includes("endBound"),
      fields.join(","),
    );
    const added = applied.manifest.interfaces[0].fieldMetadata.find((field) => field.name === "secondEnd");
    api.check(
      "added field carries the validated default",
      added?.default === "none" && added?.valueKind === "enum",
      JSON.stringify(added ?? null),
    );
    const migratedValidated = api.observe(Contract.validateManifest(applied.manifest));
    expectOk(api, "migrated manifest validation", migratedValidated);
    const migratedHash = Contract.verifyManifestHash(applied.manifest);
    api.check(
      "migrated manifest carries a valid target contractHash",
      migratedHash.ok === true && applied.manifest.contractHash === applied.targetDigest,
      JSON.stringify(migratedHash),
    );
    api.check(
      "migration changes the contract hash",
      applied.targetDigest !== applied.sourceDigest,
      `${applied.sourceDigest} -> ${applied.targetDigest}`,
    );
    api.check(
      "migration records a rollback snapshot",
      applied.rollback?.sourceDigest === applied.sourceDigest && applied.rollback?.sourceManifest !== undefined,
      JSON.stringify(applied.rollback ?? {}),
    );

    api.primary(applied);
  },

  // Negative: unknown high versions produce no normalized output or handshake.
  "contract-unknown-high-version"(api) {
    const highSchema = { ...manifestV1(), schemaVersion: 2 };
    const highSchemaCheck = api.observe(Contract.validateManifest(highSchema));
    expectFail(api, "high manifest schemaVersion", highSchemaCheck, "unknownHighVersion");
    api.check(
      "high schemaVersion yields no normalized output",
      highSchemaCheck.normalized === null,
      JSON.stringify(highSchemaCheck.normalized),
    );
    api.check(
      "high schemaVersion reports the schemaVersion path",
      (highSchemaCheck.errors ?? []).some((entry) => entry.path === "schemaVersion"),
      JSON.stringify(highSchemaCheck.errors ?? []),
    );
    const highSealed = api.observe(Contract.sealManifest(highSchema));
    const highHandshake = api.observe(Contract.handshake(highSealed, highSealed));
    expectFail(api, "handshake with high schemaVersion", highHandshake, "handshakeRejected");

    const highParams = manifestV1();
    highParams.interfaces[0].paramsVersion = 3;
    const highParamsCheck = api.observe(Contract.validateManifest(highParams));
    expectFail(api, "high interface paramsVersion", highParamsCheck, "unknownHighVersion");
    api.check(
      "high paramsVersion path is reported",
      (highParamsCheck.errors ?? []).some((entry) => entry.path === "interfaces[0].paramsVersion"),
      JSON.stringify(highParamsCheck.errors ?? []),
    );

    const highDefinition = manifestV1();
    highDefinition.interfaces[0].definitionVersion = 4;
    const highDefinitionCheck = api.observe(Contract.validateManifest(highDefinition));
    expectFail(api, "high interface definitionVersion", highDefinitionCheck, "unknownHighVersion");

    const highTarget = api.observe(
      Contract.planMigration(manifestV1(), { dryRun: true, targetParamsVersion: 3 }),
    );
    expectFail(api, "high migration target", highTarget, "unknownHighVersion");

    const highRecipe = recipeV1();
    highRecipe.steps[0].opVersion = 9;
    const highRecipeCheck = api.observe(Contract.validateRecipe(highRecipe, registryV1()));
    expectFail(api, "high recipe op version", highRecipeCheck, "unknownOpVersion");
    api.check(
      "high recipe yields no normalized output",
      highRecipeCheck.normalized === null,
      JSON.stringify(highRecipeCheck.normalized),
    );

    api.primary(highSchemaCheck);
  },

  // Negative: unknown keys are rejected at any declared-strict level, not stripped.
  "contract-strip-unknown-key"(api) {
    const manifest = manifestV1();
    manifest.mystery = true;
    manifest.interfaces[0].fieldMetadata[0].mysteryKey = "do-not-strip";
    const manifestSnapshot = Contract.stableStringify(manifest);
    const rejected = api.observe(Contract.validateManifest(manifest));
    expectFail(api, "manifest with unknown keys", rejected, "unknownKey");
    const paths = (rejected.errors ?? []).filter((entry) => entry.code === "unknownKey").map((entry) => entry.path);
    api.check(
      "unknown top-level key is reported with its path",
      paths.includes("$.mystery"),
      paths.join(","),
    );
    api.check(
      "unknown nested key is reported with its path",
      paths.includes("interfaces[0].fieldMetadata[0].mysteryKey"),
      paths.join(","),
    );
    api.check(
      "invalid manifest yields no normalized output",
      rejected.normalized === null,
      JSON.stringify(rejected.normalized),
    );
    api.check(
      "unknown keys are still present in the source object",
      manifest.mystery === true && manifest.interfaces[0].fieldMetadata[0].mysteryKey === "do-not-strip",
      "key was stripped",
    );
    api.check(
      "validation does not mutate the source object",
      Contract.stableStringify(manifest) === manifestSnapshot,
      "source mutated",
    );
    const sealed = Contract.sealManifest(manifest);
    const handshakeResult = api.observe(Contract.handshake(sealed, sealed));
    expectFail(api, "handshake with unknown keys", handshakeResult, "handshakeRejected");
    api.check(
      "invalid manifest is not accepted by the handshake",
      !JSON.stringify(handshakeResult).includes('"accepted"'),
      JSON.stringify(handshakeResult),
    );

    const control = manifestV1();
    const controlCheck = api.observe(Contract.validateManifest(control));
    expectOk(api, "control manifest without unknown keys", controlCheck);

    const recipe = recipeV1();
    recipe.injected = "unknown";
    const recipeCheck = api.observe(Contract.validateRecipe(recipe, registryV1()));
    expectFail(api, "recipe with unknown key", recipeCheck, "unknownKey");
    api.check(
      "recipe unknown key is reported and not stripped",
      (recipeCheck.errors ?? []).some((entry) => entry.path === "$.injected") && recipe.injected === "unknown",
      JSON.stringify(recipeCheck.errors ?? []),
    );

    api.primary(rejected);
  },

  // Positive: explicit rollback restores the exact source; downgrade is rejected.
  "contract-migration-rollback"(api) {
    const manifest = manifestV1();
    const sourceSnapshot = Contract.stableStringify(manifest);
    const applied = api.observe(Contract.applyMigration(manifest));
    expectOk(api, "migration applied", applied);
    if (!applied.ok) return;
    const migratedSnapshot = Contract.stableStringify(applied.manifest);
    const rollback = api.observe(Contract.rollbackMigration(applied));
    expectOk(api, "explicit rollback", rollback);
    if (!rollback.ok) return;
    api.check(
      "rollback restores the byte-identical source manifest",
      Contract.stableStringify(rollback.manifest) === sourceSnapshot,
      "restored manifest differs",
    );
    api.check(
      "rollback digest equals the recorded source digest",
      rollback.digest === applied.sourceDigest && rollback.verified === true,
      `${rollback.digest} vs ${applied.sourceDigest}`,
    );
    api.check(
      "rollback is explicit",
      rollback.explicit === true && rollback.writes === 1,
      `${rollback.explicit}/${rollback.writes}`,
    );
    api.check(
      "rollback does not mutate the migrated copy",
      Contract.stableStringify(applied.manifest) === migratedSnapshot,
      "migrated copy changed",
    );
    const restoredValidated = api.observe(Contract.validateManifest(rollback.manifest));
    expectOk(api, "restored manifest validation", restoredValidated);

    const downgrade = api.observe(Contract.attemptSchemaDowngrade(applied.manifest, 0));
    expectFail(api, "in-place schema downgrade", downgrade, "schemaDowngrade");
    api.check(
      "downgrade reports current/requested versions and writes nothing",
      downgrade.error?.details?.current === 1 &&
        downgrade.error?.details?.requested === 0 &&
        !hasOwn(downgrade, "writes"),
      JSON.stringify(downgrade.error?.details ?? {}),
    );

    api.primary(rollback);
  },

  // Positive: pinned recipes do not follow registry updates; unknown deps fail.
  "contract-recipe-pin"(api) {
    const recipe = recipeV1();
    const compiled1 = api.observe(Contract.compileRecipe(recipe, registryV1()));
    expectOk(api, "compile against registry v1", compiled1);
    if (!compiled1.ok) return;
    api.check(
      "compiled plan pins op version 1 and its contract hash",
      compiled1.plan.registryPins["extrude@1"] === OP_HASH_V1 &&
        compiled1.plan.steps.every((step) => step.opVersion === 1),
      JSON.stringify(compiled1.plan),
    );
    api.check(
      "recipe hash is deterministic",
      compiled1.recipeHash === Contract.recipeHashOf(recipeV1()) && compiled1.recipeHash.startsWith("sha256:"),
      compiled1.recipeHash,
    );
    const stepOutput = compiled1.plan.steps[1].args.base;
    api.check(
      "stepOutput references a prior step port",
      stepOutput.kind === "stepOutput" && stepOutput.stepId === "s1",
      JSON.stringify(stepOutput),
    );

    const compiled2 = api.observe(Contract.compileRecipe(recipe, registryV2()));
    expectOk(api, "compile against registry v2", compiled2);
    if (compiled2.ok) {
      api.check(
        "a new registry version does not change the pinned plan",
        compiled2.recipeHash === compiled1.recipeHash &&
          Contract.stableStringify(compiled2.plan) === Contract.stableStringify(compiled1.plan) &&
          compiled2.plan.steps.every((step) => step.opVersion === 1),
        compiled2.recipeHash,
      );
    }
    const autoUpdate = api.observe(Contract.autoUpdatePinnedRecipe(recipe));
    expectFail(api, "implicit pinned-recipe update", autoUpdate, "explicitUpdateRequired");
    api.check(
      "implicit update writes nothing",
      autoUpdate.writes === undefined || autoUpdate.writes === 0,
      String(autoUpdate.writes),
    );

    const unknownOp = recipeV1();
    unknownOp.steps[0].opVersion = 9;
    const unknownOpCheck = api.observe(Contract.validateRecipe(unknownOp, registryV1()));
    expectFail(api, "unknown op version", unknownOpCheck, "unknownOpVersion");

    const missingNeed = recipeV1();
    missingNeed.steps[1].needs = ["s3"];
    const missingNeedCheck = api.observe(Contract.validateRecipe(missingNeed, registryV1()));
    expectFail(api, "needs referencing a later step", missingNeedCheck, "missingStepDependency");

    const missingOutput = recipeV1();
    missingOutput.steps[1].args.base = { kind: "stepOutput", stepId: "s9", portId: "main" };
    const missingOutputCheck = api.observe(Contract.validateRecipe(missingOutput, registryV1()));
    expectFail(api, "stepOutput referencing an unknown step", missingOutputCheck, "missingStepDependency");

    const pinMismatchRegistry = {
      ops: [{ opType: "extrude", opVersion: 1, contractHash: "sha256:different" }],
    };
    const pinMismatch = api.observe(Contract.validateRecipe(recipeV1(), pinMismatchRegistry));
    expectFail(api, "registry pin mismatch", pinMismatch, "registryPinMismatch");

    api.primary(compiled1);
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

function invariantSemanticHash(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-1",
    "Contract hashes are deterministic semantic hashes: evidence fields are excluded, semantic/version changes alter the hash, and handshakes require equal valid hashes.",
  );
  const base = manifestV1();
  const hash = Contract.contractHashOf(base);
  invariantCheck(
    rec,
    "the same manifest hashes identically across calls",
    hash === Contract.contractHashOf(manifestV1()) && hash.startsWith("sha256:"),
    hash,
  );
  const evidence = manifestV1();
  evidence.interfaces[0].evidenceStatus = "live-required";
  evidence.interfaces[0].realStackRef = "stack://x";
  evidence.interfaces[0].acceptance = { normal: ["x"], boundary: [], failure: [] };
  invariantCheck(
    rec,
    "evidence/acceptance/realStackRef are excluded from the semantic hash",
    Contract.contractHashOf(evidence) === hash,
    Contract.contractHashOf(evidence),
  );
  const semantic = manifestV1();
  semantic.interfaces[0].fieldMetadata[0].valueKind = "expression";
  invariantCheck(
    rec,
    "a semantic field change alters the hash",
    Contract.contractHashOf(semantic) !== hash,
    Contract.contractHashOf(semantic),
  );
  const sealedA = Contract.sealManifest(manifestV1());
  const sealedB = Contract.sealManifest(manifestV1());
  const accepted = Contract.handshake(sealedA, sealedB);
  const rejected = Contract.handshake(sealedA, Contract.sealManifest(semantic));
  invariantCheck(
    rec,
    "handshake accepts equal hashes and rejects mismatch",
    accepted.ok === true && rejected.ok === false && rejected.error?.code === "contractHashMismatch",
    `${accepted.ok}/${rejected.error?.code ?? ""}`,
  );
  let unsignedAccepted = false;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (observation.result?.status === "accepted" && observation.meta?.unsigned === true) unsignedAccepted = true;
    }
  }
  invariantCheck(rec, "no unsigned manifest is accepted by a handshake", !unsignedAccepted, String(unsignedAccepted));
  return finishInvariant(rec);
}

function invariantVersionGates() {
  const rec = makeInvariantRecord(
    "INV-2",
    "Unknown high schema/params/definition/migration/op versions fail closed before normalization; no downgrade is mistaken for rollback.",
  );
  const highSchema = Contract.validateManifest({ ...manifestV1(), schemaVersion: 9 });
  const highParams = manifestV1();
  highParams.interfaces[0].paramsVersion = 9;
  const highParamsResult = Contract.validateManifest(highParams);
  const highDefinition = manifestV1();
  highDefinition.interfaces[0].definitionVersion = 9;
  const highDefinitionResult = Contract.validateManifest(highDefinition);
  const highTarget = Contract.planMigration(manifestV1(), { dryRun: true, targetParamsVersion: 9 });
  const highRecipe = recipeV1();
  highRecipe.steps[0].opVersion = 9;
  const highRecipeResult = Contract.validateRecipe(highRecipe, registryV1());
  invariantCheck(
    rec,
    "every unknown high version reports a dedicated code and no normalized output",
    highSchema.ok === false &&
      errorCodesOf(highSchema).includes("unknownHighVersion") &&
      highSchema.normalized === null &&
      highParamsResult.ok === false &&
      errorCodesOf(highParamsResult).includes("unknownHighVersion") &&
      highDefinitionResult.ok === false &&
      errorCodesOf(highDefinitionResult).includes("unknownHighVersion") &&
      highTarget.ok === false &&
      errorCodesOf(highTarget).includes("unknownHighVersion") &&
      highRecipeResult.ok === false &&
      errorCodesOf(highRecipeResult).includes("unknownOpVersion") &&
      highRecipeResult.normalized === null,
    [highSchema, highParamsResult, highDefinitionResult, highTarget, highRecipeResult]
      .map((entry) => errorCodesOf(entry).join("+"))
      .join(" | "),
  );
  const highSealed = Contract.sealManifest({ ...manifestV1(), schemaVersion: 9 });
  const highHandshake = Contract.handshake(highSealed, highSealed);
  invariantCheck(
    rec,
    "a high-version manifest cannot complete a handshake",
    highHandshake.ok === false && highHandshake.error?.code === "handshakeRejected",
    JSON.stringify(highHandshake.error ?? {}),
  );
  const downgrade = Contract.attemptSchemaDowngrade(manifestV1(), 0);
  invariantCheck(
    rec,
    "in-place schema downgrade is rejected and is not a rollback",
    downgrade.ok === false && downgrade.error?.code === "schemaDowngrade",
    JSON.stringify(downgrade.error ?? {}),
  );
  return finishInvariant(rec);
}

function invariantStrictUnknownKeys() {
  const rec = makeInvariantRecord(
    "INV-3",
    "Strict contracts reject unknown keys at every declared object level and never strip or silently accept them.",
  );
  const manifest = manifestV1();
  manifest.extra = 1;
  manifest.interfaces[0].extra = 2;
  manifest.interfaces[0].ports[0].extra = 3;
  manifest.interfaces[0].fieldMetadata[0].extra = 4;
  const before = Contract.stableStringify(manifest);
  const validated = Contract.validateManifest(manifest);
  const paths = (validated.errors ?? []).filter((entry) => entry.code === "unknownKey").map((entry) => entry.path);
  invariantCheck(
    rec,
    "all four unknown-key levels are reported with paths",
    validated.ok === false &&
      paths.length >= 4 &&
      paths.includes("$.extra") &&
      paths.includes("interfaces[0].extra") &&
      paths.includes("interfaces[0].ports[0].extra") &&
      paths.includes("interfaces[0].fieldMetadata[0].extra"),
    paths.join(","),
  );
  invariantCheck(
    rec,
    "invalid input yields no normalized output and is not mutated",
    validated.normalized === null && Contract.stableStringify(manifest) === before && manifest.extra === 1,
    `${validated.normalized}/${Contract.stableStringify(manifest) === before}`,
  );
  const control = Contract.validateManifest(manifestV1());
  invariantCheck(rec, "the same manifest without unknown keys validates", control.ok === true, JSON.stringify(control.errors ?? []));
  const recipe = recipeV1();
  recipe.extra = 1;
  recipe.steps[0].extra = 2;
  const recipeCheck = Contract.validateRecipe(recipe, registryV1());
  const recipePaths = (recipeCheck.errors ?? []).filter((entry) => entry.code === "unknownKey").map((entry) => entry.path);
  invariantCheck(
    rec,
    "recipe unknown keys are rejected at top level and step level",
    recipeCheck.ok === false && recipePaths.includes("$.extra") && recipePaths.includes("steps[0].extra"),
    recipePaths.join(","),
  );
  return finishInvariant(rec);
}

function invariantMigrationRollback() {
  const rec = makeInvariantRecord(
    "INV-4",
    "N-1 migration is dry-runnable and verified: dry-run writes nothing, apply validates and bumps versions, rollback is exact and non-destructive.",
  );
  const manifest = manifestV1();
  const source = Contract.stableStringify(manifest);
  const dry = Contract.planMigration(manifest, { dryRun: true });
  invariantCheck(
    rec,
    "dry-run has zero writes and an unchanged source",
    dry.ok === true && dry.writes === 0 && dry.sourceUnchanged === true && Contract.stableStringify(manifest) === source,
    JSON.stringify(dry.error ?? {}),
  );
  invariantCheck(
    rec,
    "dry-run still evaluates the target and operations",
    dry.ok === true && dry.targetPreview.interfaces[0].paramsVersion === 2 && dry.operations.length === 2,
    dry.ok ? JSON.stringify(dry.operations) : dry.error?.code,
  );
  const applied = Contract.applyMigration(manifest);
  const migrated = Contract.stableStringify(applied.manifest ?? null);
  const rollback = applied.ok ? Contract.rollbackMigration(applied) : applied;
  invariantCheck(
    rec,
    "apply validates a v2 target and rollback restores the exact v1 source",
    applied.ok === true &&
      Contract.validateManifest(applied.manifest).ok === true &&
      rollback.ok === true &&
      Contract.stableStringify(rollback.manifest) === source &&
      rollback.digest === applied.sourceDigest &&
      Contract.stableStringify(applied.manifest) === migrated,
    `${applied.error?.code ?? ""}/${rollback.error?.code ?? ""}`,
  );
  invariantCheck(
    rec,
    "rollback is not implemented as an in-place downgrade",
    Contract.attemptSchemaDowngrade(applied.manifest, 0).ok === false,
    "downgrade accepted",
  );
  return finishInvariant(rec);
}

function invariantRecipePins() {
  const rec = makeInvariantRecord(
    "INV-5",
    "Recipes pin op versions/hashes and prior-step dependencies; registry updates do not alter compiled plans without an explicit update, and unknown pins fail closed.",
  );
  const recipe = recipeV1();
  const compiledV1 = Contract.compileRecipe(recipe, registryV1());
  const compiledV2 = Contract.compileRecipe(recipe, registryV2());
  invariantCheck(
    rec,
    "compiled plans are identical against registry v1 and v2",
    compiledV1.ok === true &&
      compiledV2.ok === true &&
      compiledV1.recipeHash === compiledV2.recipeHash &&
      Contract.stableStringify(compiledV1.plan) === Contract.stableStringify(compiledV2.plan),
    `${compiledV1.recipeHash}/${compiledV2.recipeHash}`,
  );
  invariantCheck(
    rec,
    "registry pins match the registered contract hashes",
    compiledV1.ok === true && compiledV1.plan.registryPins["extrude@1"] === OP_HASH_V1,
    compiledV1.ok ? JSON.stringify(compiledV1.plan.registryPins) : compiledV1.error?.code,
  );
  const auto = Contract.autoUpdatePinnedRecipe(recipe);
  invariantCheck(
    rec,
    "implicit update of a pinned recipe is rejected",
    auto.ok === false && auto.error?.code === "explicitUpdateRequired",
    auto.error?.code ?? "",
  );
  const missingDependency = recipeV1();
  missingDependency.steps[1].needs = ["s3"];
  const missing = Contract.validateRecipe(missingDependency, registryV1());
  invariantCheck(
    rec,
    "forward dependency is rejected",
    missing.ok === false && errorCodesOf(missing).includes("missingStepDependency"),
    errorCodesOf(missing).join(","),
  );
  const unknownOp = recipeV1();
  unknownOp.steps[0].opVersion = 9;
  const unknown = Contract.validateRecipe(unknownOp, registryV1());
  invariantCheck(
    rec,
    "unknown op version is rejected",
    unknown.ok === false && errorCodesOf(unknown).includes("unknownOpVersion"),
    errorCodesOf(unknown).join(","),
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
    console.error(`MAP contract harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP contract harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "contract" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP contract harness: fixture header must be suite=contract, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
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
    console.error("MAP contract harness coverage FAIL: handler set must exactly equal fixture case IDs");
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
          ok: rec.primary.ok === false,
          detail: JSON.stringify({
            code: rec.primary.error?.code ?? null,
            errors: (rec.primary.errors ?? []).map((entry) => entry.code),
          }),
        });
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantSemanticHash, [caseRecords]],
    ["INV-2", invariantVersionGates, []],
    ["INV-3", invariantStrictUnknownKeys, []],
    ["INV-4", invariantMigrationRollback, []],
    ["INV-5", invariantRecipePins, []],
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
      suite: "contract",
      harness: "MAP-I7",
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

  console.log("MAP contract harness (MAP-I7 / ADR-MAP-07) — synthetic tooling, not product evidence");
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
