/**
 * Synthetic versioned-contract reference model (harness tooling only, not
 * product code).
 *
 * Models the ADR-MAP-07 / MAP-I7 contract in miniature: a manifest with a
 * deterministic semantic contractHash, strict unknown-key handling, fail-closed
 * unknown high versions, N-1 migration with dry-run/rollback, and pinned
 * recipes. Evidence status and realStackRef never enter the semantic hash.
 * There is no network, registry service, or generator.
 */
import { createHash } from "node:crypto";

export const MANIFEST_SCHEMA_VERSION = 1;
export const MAX_PARAMS_VERSION = 2;
export const MAX_DEFINITION_VERSION = 3;
export const MAX_RECIPE_STEP_VERSION = 2;

const clone = (value) => structuredClone(value);

export function stableStringify(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

const fail = (code, message, details) => ({
  ok: false,
  error: { code, message, ...(details === undefined ? {} : { details }) },
});
const pass = (fields) => ({ ok: true, ...fields });

// ---------------------------------------------------------------------------
// Strict key checking
// ---------------------------------------------------------------------------

const MANIFEST_KEYS = new Set([
  "schemaVersion",
  "registryVersion",
  "contractHash",
  "source",
  "interfaces",
]);
const SOURCE_KEYS = new Set(["spec", "specVersion", "pageCount", "semanticCount", "nonConceptCount"]);
const INTERFACE_KEYS = new Set([
  "interfaceId",
  "paramsVersion",
  "definitionVersion",
  "ports",
  "fieldMetadata",
  "migrations",
  "evidenceStatus",
  "realStackRef",
  "defaultsEvidence",
  "acceptance",
]);
const PORT_KEYS = new Set(["portId", "bodyKind"]);
const FIELD_KEYS = new Set([
  "name",
  "inputKind",
  "valueKind",
  "unit",
  "filter",
  "min",
  "max",
  "ordered",
  "propagation",
  "default",
  "conditional",
  "mutex",
  "tolerance",
]);
const MIGRATION_KEYS = new Set(["from", "to", "renameFields", "addFields"]);
const RECIPE_KEYS = new Set(["recipeId", "recipeVersion", "interfaceId", "steps", "registryPins", "provenance"]);
const STEP_KEYS = new Set(["stepId", "opType", "opVersion", "needs", "args"]);
const PROVENANCE_KEYS = new Set(["origin", "authorRef", "trustLevel", "recipeHash"]);

function checkUnknownKeys(object, allowed, path, errors) {
  if (!object || typeof object !== "object" || Array.isArray(object)) return;
  for (const key of Object.keys(object)) {
    if (!allowed.has(key)) {
      errors.push({
        code: "unknownKey",
        path: `${path}.${key}`,
        message: `unknown key ${key} is rejected by the strict contract (not stripped)`,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Manifest semantic hash
// ---------------------------------------------------------------------------

function semanticProjection(manifest) {
  return {
    schemaVersion: manifest.schemaVersion,
    registryVersion: manifest.registryVersion,
    source: {
      spec: manifest.source?.spec ?? null,
      specVersion: manifest.source?.specVersion ?? null,
    },
    interfaces: (manifest.interfaces ?? [])
      .map((entry) => ({
        interfaceId: entry.interfaceId,
        paramsVersion: entry.paramsVersion,
        definitionVersion: entry.definitionVersion,
        ports: entry.ports ?? [],
        fieldMetadata: entry.fieldMetadata ?? [],
        migrations: entry.migrations ?? [],
      }))
      .slice()
      .sort((left, right) => String(left.interfaceId).localeCompare(String(right.interfaceId))),
  };
}

/**
 * contractHash covers normalized semantic contract, versions, migration targets,
 * and dependency versions. Evidence/realStackRef/acceptance are excluded.
 */
export function contractHashOf(manifest) {
  return `sha256:${sha256(stableStringify(semanticProjection(manifest)))}`;
}

export function sealManifest(manifest) {
  const sealed = clone(manifest);
  sealed.contractHash = contractHashOf(sealed);
  return sealed;
}

export function verifyManifestHash(manifest) {
  const computed = contractHashOf(manifest);
  if (typeof manifest?.contractHash !== "string" || manifest.contractHash.length === 0) {
    return fail("missingContractHash", "manifest has no declared contractHash", { computed });
  }
  if (manifest.contractHash !== computed) {
    return fail("contractHashMismatch", "declared contractHash does not match the semantic contract", {
      declared: manifest.contractHash,
      computed,
    });
  }
  return pass({ computed, declared: manifest.contractHash });
}

export function handshake(localManifest, remoteManifest) {
  const localValid = validateManifest(localManifest);
  if (!localValid.ok) {
    return {
      ok: false,
      status: "rejected",
      errors: localValid.errors,
      error: { code: "handshakeRejected", message: "local manifest failed strict versioned validation" },
    };
  }
  const remoteValid = validateManifest(remoteManifest);
  if (!remoteValid.ok) {
    return {
      ok: false,
      status: "rejected",
      errors: remoteValid.errors,
      error: { code: "handshakeRejected", message: "remote manifest failed strict versioned validation" },
    };
  }
  const local = verifyManifestHash(localManifest);
  if (!local.ok) return { ...local, status: "rejected" };
  const remote = verifyManifestHash(remoteManifest);
  if (!remote.ok) return { ...remote, status: "rejected" };
  if (local.computed !== remote.computed) {
    return fail("contractHashMismatch", "peer contractHash differs", {
      local: local.computed,
      remote: remote.computed,
    });
  }
  return pass({ status: "accepted", contractHash: local.computed });
}

// ---------------------------------------------------------------------------
// Manifest validation (strict, version gated, non-destructive)
// ---------------------------------------------------------------------------

function versionGate(value, max, path, errors) {
  if (!Number.isSafeInteger(value) || value < 0) {
    errors.push({ code: "invalidVersion", path, message: "version must be a non-negative safe integer" });
    return false;
  }
  if (value > max) {
    errors.push({
      code: "unknownHighVersion",
      path,
      message: `version ${value} is newer than supported ${max}`,
      details: { supported: max, declared: value },
    });
    return false;
  }
  return true;
}

export function validateManifest(manifest, options = {}) {
  const errors = [];
  const maxParams = options.maxParamsVersion ?? MAX_PARAMS_VERSION;
  const maxDefinition = options.maxDefinitionVersion ?? MAX_DEFINITION_VERSION;
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { ok: false, errors: [{ code: "invalidManifest", path: "$", message: "manifest must be an object" }], normalized: null, sourceUnchanged: true };
  }

  if (!Number.isSafeInteger(manifest.schemaVersion) || manifest.schemaVersion < 1) {
    errors.push({ code: "invalidVersion", path: "schemaVersion", message: "schemaVersion must be a positive integer" });
  } else if (manifest.schemaVersion > MANIFEST_SCHEMA_VERSION) {
    errors.push({
      code: "unknownHighVersion",
      path: "schemaVersion",
      message: `schemaVersion ${manifest.schemaVersion} is newer than supported ${MANIFEST_SCHEMA_VERSION}`,
      details: { supported: MANIFEST_SCHEMA_VERSION, declared: manifest.schemaVersion },
    });
  }

  checkUnknownKeys(manifest, MANIFEST_KEYS, "$", errors);
  if (manifest.source !== undefined) checkUnknownKeys(manifest.source, SOURCE_KEYS, "$.source", errors);
  if (!Array.isArray(manifest.interfaces)) {
    errors.push({ code: "invalidManifest", path: "interfaces", message: "interfaces must be an array" });
  } else {
    for (const [index, iface] of manifest.interfaces.entries()) {
      const path = `interfaces[${index}]`;
      if (!iface || typeof iface !== "object") {
        errors.push({ code: "invalidManifest", path, message: "interface must be an object" });
        continue;
      }
      checkUnknownKeys(iface, INTERFACE_KEYS, path, errors);
      if (typeof iface.interfaceId !== "string" || iface.interfaceId.length === 0) {
        errors.push({ code: "invalidManifest", path: `${path}.interfaceId`, message: "interfaceId is required" });
      }
      versionGate(iface.paramsVersion, maxParams, `${path}.paramsVersion`, errors);
      versionGate(iface.definitionVersion, maxDefinition, `${path}.definitionVersion`, errors);
      if (!Array.isArray(iface.ports)) {
        errors.push({ code: "invalidManifest", path: `${path}.ports`, message: "ports must be an array" });
      } else {
        for (const [portIndex, port] of iface.ports.entries()) {
          const portPath = `${path}.ports[${portIndex}]`;
          checkUnknownKeys(port, PORT_KEYS, portPath, errors);
          if (typeof port?.portId !== "string" || typeof port?.bodyKind !== "string") {
            errors.push({ code: "invalidManifest", path: portPath, message: "port requires portId/bodyKind" });
          }
        }
      }
      if (!Array.isArray(iface.fieldMetadata)) {
        errors.push({
          code: "invalidManifest",
          path: `${path}.fieldMetadata`,
          message: "fieldMetadata must be an array",
        });
      } else {
        for (const [fieldIndex, field] of iface.fieldMetadata.entries()) {
          const fieldPath = `${path}.fieldMetadata[${fieldIndex}]`;
          checkUnknownKeys(field, FIELD_KEYS, fieldPath, errors);
          if (typeof field?.name !== "string" || typeof field?.valueKind !== "string") {
            errors.push({ code: "invalidManifest", path: fieldPath, message: "field requires name/valueKind" });
          }
        }
      }
      if (iface.migrations !== undefined) {
        if (!Array.isArray(iface.migrations)) {
          errors.push({ code: "invalidManifest", path: `${path}.migrations`, message: "migrations must be an array" });
        } else {
          for (const [migrationIndex, migration] of iface.migrations.entries()) {
            const migrationPath = `${path}.migrations[${migrationIndex}]`;
            checkUnknownKeys(migration, MIGRATION_KEYS, migrationPath, errors);
            versionGate(migration?.from, maxParams, `${migrationPath}.from`, errors);
            versionGate(migration?.to, maxParams, `${migrationPath}.to`, errors);
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    normalized: errors.length === 0 ? clone(manifest) : null,
    sourceUnchanged: true,
  };
}

// ---------------------------------------------------------------------------
// N-1 migration with dry-run / verify / rollback
// ---------------------------------------------------------------------------

function migrationTarget(manifest) {
  if (manifest.interfaces.length !== 1) {
    return fail("unsupportedMigrationScope", "this reference slice migrates exactly one interface");
  }
  const iface = manifest.interfaces[0];
  if (iface.paramsVersion >= MAX_PARAMS_VERSION) {
    return fail("alreadyAtTargetVersion", "interface is already at the supported params version");
  }
  const targetVersion = iface.paramsVersion + 1;
  const migration = (iface.migrations ?? []).find(
    (entry) => entry.from === iface.paramsVersion && entry.to === targetVersion,
  );
  if (!migration) {
    return fail("missingMigration", "no N-1 migration is registered for this interface", {
      interfaceId: iface.interfaceId,
      from: iface.paramsVersion,
      to: targetVersion,
    });
  }
  return pass({ iface, targetVersion, migration });
}

/**
 * Plans and optionally applies the declared N-1 migration. Dry-run performs the
 * same validation and produces a target preview while writing nothing; the input
 * manifest is never mutated in either mode.
 */
export function planMigration(manifest, options = {}) {
  const dryRun = options.dryRun !== false;
  if (!Object.prototype.hasOwnProperty.call(options, "dryRun")) {
    return fail("dryRunRequired", "migration must explicitly declare dryRun true or false");
  }
  const checked = validateManifest(manifest);
  if (!checked.ok) return { ok: false, status: "rejected", errors: checked.errors, writes: 0 };

  if (
    options.targetParamsVersion !== undefined &&
    (!Number.isSafeInteger(options.targetParamsVersion) || options.targetParamsVersion < 1)
  ) {
    return fail("invalidVersion", "targetParamsVersion must be a positive integer");
  }
  if (options.targetParamsVersion !== undefined && options.targetParamsVersion > MAX_PARAMS_VERSION) {
    return fail(
      "unknownHighVersion",
      `migration target ${options.targetParamsVersion} is newer than supported ${MAX_PARAMS_VERSION}`,
      { supported: MAX_PARAMS_VERSION, declared: options.targetParamsVersion },
    );
  }
  const found = migrationTarget(manifest);
  if (!found.ok) return { ...found, status: "rejected", writes: 0 };
  if (options.targetParamsVersion !== undefined && options.targetParamsVersion !== found.targetVersion) {
    return fail("unsupportedMigrationPath", "targetParamsVersion is not the declared N-1 target", {
      requested: options.targetParamsVersion,
      declared: found.targetVersion,
    });
  }

  const sourceSnapshot = clone(manifest);
  const sourceDigest = contractHashOf(manifest);
  const target = clone(manifest);
  const targetInterface = target.interfaces[0];
  const operations = [];

  for (const rename of found.migration.renameFields ?? []) {
    const fieldIndex = targetInterface.fieldMetadata.findIndex((field) => field.name === rename.from);
    if (fieldIndex === -1) {
      return fail("migrationFieldMissing", `rename source field ${rename.from} is absent`, {
        field: rename.from,
      });
    }
    if (targetInterface.fieldMetadata.some((field) => field.name === rename.to)) {
      return fail("migrationFieldCollision", `rename target field ${rename.to} already exists`);
    }
    targetInterface.fieldMetadata[fieldIndex] = {
      ...targetInterface.fieldMetadata[fieldIndex],
      name: rename.to,
    };
    operations.push({
      op: "renameField",
      interfaceId: found.iface.interfaceId,
      from: rename.from,
      to: rename.to,
    });
  }

  for (const addition of found.migration.addFields ?? []) {
    if (typeof addition?.name !== "string" || addition.name.length === 0) {
      return fail("invalidMigration", "addFields entries require a name");
    }
    if (targetInterface.fieldMetadata.some((field) => field.name === addition.name)) {
      return fail("migrationFieldCollision", `added field ${addition.name} already exists`);
    }
    const { name, ...rest } = addition;
    targetInterface.fieldMetadata.push({ name, ...clone(rest) });
    operations.push({
      op: "addField",
      interfaceId: found.iface.interfaceId,
      field: name,
      default: addition.default ?? null,
    });
  }

  targetInterface.paramsVersion = found.targetVersion;
  targetInterface.definitionVersion += 1;
  const targetChecked = validateManifest(target);
  if (!targetChecked.ok) {
    return {
      ok: false,
      status: "rejected",
      errors: targetChecked.errors,
      writes: 0,
      sourceDigest,
    };
  }
  const targetSealed = sealManifest(target);
  const targetDigest = targetSealed.contractHash;
  const sourceUnchanged = stableStringify(manifest) === stableStringify(sourceSnapshot);

  if (dryRun) {
    return pass({
      status: "planned",
      dryRun: true,
      writes: 0,
      sourceDigest,
      targetDigest,
      operations,
      targetPreview: targetSealed,
      sourceUnchanged,
      requiresExplicitApply: true,
    });
  }

  return pass({
    status: "migrated",
    dryRun: false,
    writes: 1,
    sourceDigest,
    targetDigest,
    operations,
    manifest: targetSealed,
    sourceUnchanged,
    rollback: { sourceManifest: clone(sourceSnapshot), sourceDigest },
  });
}

export function applyMigration(manifest) {
  return planMigration(manifest, { dryRun: false });
}

export function rollbackMigration(migrationResult) {
  if (!migrationResult?.ok || !migrationResult.rollback?.sourceManifest) {
    return fail("noRollbackSnapshot", "rollback requires a recorded pre-migration snapshot");
  }
  const restored = clone(migrationResult.rollback.sourceManifest);
  const digest = contractHashOf(restored);
  return pass({
    status: "rolledBack",
    manifest: restored,
    digest,
    verified: digest === migrationResult.rollback.sourceDigest,
    explicit: true,
    writes: 1,
  });
}

/**
 * In-place schema downgrade is not a rollback. It always fails closed.
 */
export function attemptSchemaDowngrade(manifest, targetSchemaVersion) {
  if (!manifest || !Number.isSafeInteger(manifest.schemaVersion)) {
    return fail("invalidManifest", "manifest with an integer schemaVersion is required");
  }
  if (targetSchemaVersion < manifest.schemaVersion) {
    return fail("schemaDowngrade", "in-place schema downgrade is rejected; use explicit migration rollback", {
      current: manifest.schemaVersion,
      requested: targetSchemaVersion,
    });
  }
  return fail("notADowngrade", "requested version is not a downgrade");
}

// ---------------------------------------------------------------------------
// Recipe pinning and validation
// ---------------------------------------------------------------------------

function walkRecipeValues(value, visit) {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const entry of value) walkRecipeValues(entry, visit);
    return;
  }
  if (value.kind === "stepOutput") visit(value);
  for (const entry of Object.values(value)) walkRecipeValues(entry, visit);
}

function recipeProjection(recipe) {
  return {
    recipeId: recipe.recipeId,
    recipeVersion: recipe.recipeVersion,
    interfaceId: recipe.interfaceId,
    steps: recipe.steps,
    registryPins: recipe.registryPins,
    provenance: {
      origin: recipe.provenance?.origin ?? null,
      trustLevel: recipe.provenance?.trustLevel ?? null,
    },
  };
}

export function recipeHashOf(recipe) {
  return `sha256:${sha256(stableStringify(recipeProjection(recipe)))}`;
}

function registryOp(registry, opType, opVersion) {
  return (registry?.ops ?? []).find((entry) => entry.opType === opType && entry.opVersion === opVersion);
}

export function validateRecipe(recipe, registry) {
  const errors = [];
  if (!recipe || typeof recipe !== "object" || Array.isArray(recipe)) {
    return { ok: false, errors: [{ code: "invalidRecipe", path: "$", message: "recipe must be an object" }], normalized: null };
  }
  checkUnknownKeys(recipe, RECIPE_KEYS, "$", errors);
  if (typeof recipe.recipeId !== "string" || recipe.recipeId.length === 0) {
    errors.push({ code: "invalidRecipe", path: "recipeId", message: "recipeId is required" });
  }
  if (!Number.isSafeInteger(recipe.recipeVersion) || recipe.recipeVersion < 1) {
    errors.push({ code: "invalidRecipe", path: "recipeVersion", message: "recipeVersion must be a positive integer" });
  }
  if (typeof recipe.interfaceId !== "string" || recipe.interfaceId.length === 0) {
    errors.push({ code: "invalidRecipe", path: "interfaceId", message: "interfaceId is required" });
  }
  if (!Array.isArray(recipe.steps) || recipe.steps.length === 0) {
    errors.push({ code: "invalidRecipe", path: "steps", message: "steps must be a non-empty array" });
  } else {
    const prior = new Set();
    const stepIds = new Set();
    for (const [index, step] of recipe.steps.entries()) {
      const path = `steps[${index}]`;
      checkUnknownKeys(step, STEP_KEYS, path, errors);
      if (typeof step?.stepId !== "string" || step.stepId.length === 0) {
        errors.push({ code: "invalidRecipe", path: `${path}.stepId`, message: "stepId is required" });
        continue;
      }
      if (stepIds.has(step.stepId)) {
        errors.push({ code: "duplicateStep", path: `${path}.stepId`, message: `duplicate step ${step.stepId}` });
      }
      stepIds.add(step.stepId);
      if (!Number.isSafeInteger(step.opVersion) || step.opVersion < 1) {
        errors.push({ code: "invalidRecipe", path: `${path}.opVersion`, message: "opVersion must be positive" });
      } else if (step.opVersion > MAX_RECIPE_STEP_VERSION) {
        errors.push({
          code: "unknownOpVersion",
          path: `${path}.opVersion`,
          message: `op version ${step.opVersion} is newer than supported ${MAX_RECIPE_STEP_VERSION}`,
        });
      }
      const op = registryOp(registry, step.opType, step.opVersion);
      if (!op) {
        errors.push({
          code: "unknownOpVersion",
          path: `${path}`,
          message: `op ${step.opType}@${step.opVersion} is not registered`,
        });
      } else {
        const pinKey = `${step.opType}@${step.opVersion}`;
        if (recipe.registryPins?.[pinKey] !== op.contractHash) {
          errors.push({
            code: "registryPinMismatch",
            path: `registryPins.${pinKey}`,
            message: "recipe pin does not match the registered op contract hash",
          });
        }
      }
      for (const dependency of step.needs ?? []) {
        if (!prior.has(dependency)) {
          errors.push({
            code: "missingStepDependency",
            path: `${path}.needs`,
            message: `dependency ${dependency} must reference an earlier step`,
          });
        }
      }
      walkRecipeValues(step.args ?? {}, (value) => {
        if (!prior.has(value.stepId)) {
          errors.push({
            code: "missingStepDependency",
            path: `${path}.args`,
            message: `stepOutput ${value.stepId} must reference an earlier step`,
          });
        }
      });
      prior.add(step.stepId);
    }
  }
  if (recipe.provenance !== undefined) checkUnknownKeys(recipe.provenance, PROVENANCE_KEYS, "provenance", errors);
  if (!recipe.provenance || typeof recipe.provenance !== "object") {
    errors.push({ code: "invalidRecipe", path: "provenance", message: "provenance is required" });
  } else {
    if (!["builtin", "recipe", "agent", "external"].includes(recipe.provenance.origin)) {
      errors.push({ code: "invalidRecipe", path: "provenance.origin", message: "unknown provenance origin" });
    }
    if (["untrusted", "revoked"].includes(recipe.provenance.trustLevel)) {
      errors.push({
        code: "recipeTrustRejected",
        path: "provenance.trustLevel",
        message: "untrusted/revoked recipes fail closed",
      });
    }
  }
  return { ok: errors.length === 0, errors, normalized: errors.length === 0 ? clone(recipe) : null };
}

export function compileRecipe(recipe, registry) {
  const checked = validateRecipe(recipe, registry);
  if (!checked.ok) return { ok: false, status: "rejected", errors: checked.errors };
  const recipeHash = recipeHashOf(recipe);
  const plan = {
    recipeId: recipe.recipeId,
    recipeVersion: recipe.recipeVersion,
    interfaceId: recipe.interfaceId,
    steps: clone(recipe.steps),
    registryPins: clone(recipe.registryPins),
    recipeHash,
  };
  return pass({ status: "compiled", plan, recipeHash, pinsStable: true });
}

/**
 * Pinned recipes never follow a registry update implicitly. A source update is
 * only consumed by an explicit versioned recipe update/install command.
 */
export function autoUpdatePinnedRecipe() {
  return fail("explicitUpdateRequired", "pinned recipes do not auto-update when registry versions change", {
    writes: 0,
  });
}
