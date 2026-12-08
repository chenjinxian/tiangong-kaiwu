#!/usr/bin/env node
/**
 * Validate docs/parity/part-studio-interface-registry.json against the
 * project registry schema and the needs-review cross-reference rules, and
 * cross-check docs/parity/part-studio-interface-page-map.json for the
 * 153-page -> 122-interface count and reconciliation status.
 *
 * Zero external dependencies. Default structural gate:
 *   node docs/parity/validate-registry.mjs
 * CI close-the-reconciliation target gate (fails while unreconciled):
 *   node docs/parity/validate-registry.mjs --expect 122
 * Audit report (written even when the target gate fails):
 *   node docs/parity/validate-registry.mjs --expect 122 \
 *       --report-out map-reconciliation.json
 *
 * Default behavior reports the honest count and reconciliation status and only
 * fails on structural errors; the reconciliation status is always printed as
 * an explicit `MAP RECONCILIATION: UNRECONCILED|RECONCILED` line. A non-X count
 * different from source.nonConceptCount is a warning unless --expect is
 * supplied (then it is a failure). The page map must agree with the registry:
 * every non-X and X interfaceId appears exactly once, the 56+81+16 page sets
 * are intact, and the declared 158/150 legs cannot be marked resolved while
 * the page map still reports missing evidence.
 *
 * `--expect` is the future reconciliation gate: it fails unless the count
 * matches AND reconciliation.status is "reconciled". The canonical CI layering
 * keeps structural validation blocking and the --expect target non-blocking
 * until the owners close the 158/150/28 evidence gaps; see
 * docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md §5.
 *
 * Unknown higher schemaVersion values are refused with exit code 2 instead of
 * being guessed at (fail-closed). --root/--corpus exist so CI tests can run
 * the same validator against mutated copies without touching the real data.
 *
 * The page map's optional evidenceChecks block is cross-checked against the
 * 527-topic corpus index: the 150 Part-Studio availability count, the five
 * §2.5 candidate delta pages, and the 158/28 candidate arithmetic are verified
 * as candidate-only until an owner selects and confirms them.
 *
 * Exit codes:
 *   0 = structurally valid (reconciliation may still be UNRECONCILED)
 *   1 = structural error, reference/count mismatch, or a requested --expect
 *       target that is not met
 *   2 = configuration error / unsupported newer schemaVersion (fail-closed)
 */

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SUPPORTED_REGISTRY_SCHEMA_VERSION = 1;
const SUPPORTED_PAGE_MAP_SCHEMA_VERSION = 1;
const DEFAULT_ROOT = SCRIPT_DIR;
const DEFAULT_CORPUS_TOPICS = path.resolve(
  SCRIPT_DIR,
  "..",
  "research",
  "onshape-help-analysis",
  "data",
  "topics.json",
);

const FAMILIES = ["S1", "S2", "F1", "F2", "F3", "X"];
const PAGE_DISPOSITIONS = ["interface", "variant-collapsed", "concept/UI/table/material", "metadata-interace", "out-of-scope"];
const PAGE_ROLES = ["primary", "variant", "concept", "metadata", "spec-only"];
const EVIDENCE_STATUSES = ["doc-explicit", "doc-implied", "live-required", "needs-review"];
const AVAILABILITY = ["Sketch", "PartStudio", "Assembly", "Drawing"];
const INPUT_KINDS = ["selection", "keyboard", "toggle", "list"];
const VALUE_KINDS = [
  "number",
  "expression",
  "quantity",
  "boolean",
  "enum",
  "string",
  "reference",
  "query",
  "array",
  "tolerance",
];
const ID_PATTERN = /^(PartStudio|Sketch|Assembly|Drawing)\/[a-z0-9_-]+$/;
const CONTRACT_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;
const REGISTRY_VERSION_PATTERN =
  /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

const ROW_KEYS = new Set([
  "interfaceId",
  "family",
  "name",
  "variant",
  "availability",
  "onshapeSemantics",
  "targetDto",
  "paramsVersion",
  "definitionVersion",
  "ports",
  "fieldMetadata",
  "evidenceStatus",
  "defaultsEvidence",
  "acceptance",
  "migration",
  "contractHash",
  "blockedFields",
  "migrationTargets",
]);
const FIELD_KEYS = new Set([
  "name",
  "inputKind",
  "valueKind",
  "unit",
  "selectionFilter",
  "min",
  "max",
  "ordered",
  "propagation",
  "default",
  "conditional",
  "mutex",
  "tolerance",
]);
const ACCEPTANCE_KEYS = new Set(["normal", "boundary", "failure", "realStackRef"]);
const MIGRATION_KEYS = new Set(["fromLegacy", "notes"]);

const errors = [];
const warnings = [];
// --expect mismatches are target-gate failures, not structural errors. Keeping
// them separate lets the audit report say "structure passed, target not met"
// instead of mislabeling the files as structurally broken.
const targetErrors = [];
const error = (message) => errors.push(message);
const targetError = (message) => {
  errors.push(message);
  targetErrors.push(message);
};
const warn = (message) => warnings.push(message);

// This is a target catalogue. A row must not claim full coverage or a frozen
// contract; negative statements such as "no default is frozen" are allowed.
const FULL_FROZEN_CLAIMS = [
  /\b(?:status|coverage|maturity)\s*[:=]\s*["']?(?:full|frozen)\b/i,
  /\b(?:marked|recorded|claimed)\s+(?:as\s+)?(?:full|frozen)\b/i,
  /\bfully\s+(?:implemented|verified|covered|frozen)\b/i,
  /\b(?:full|frozen)\s+(?:coverage|contract|schema|params|interface)\b/i,
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value, { minItems = 0 } = {}) {
  return (
    Array.isArray(value) &&
    value.length >= minItems &&
    value.every((entry) => isNonEmptyString(entry))
  );
}

function checkAllowedKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) error(`${label}: unknown property "${key}"`);
  }
}

function checkStringField(object, key, label) {
  if (!isNonEmptyString(object[key])) error(`${label}: "${key}" must be a non-empty string`);
}

function expandArea(area) {
  const result = [];
  let prefix = "";
  for (const rawPart of area.split("+")) {
    const part = rawPart.trim();
    if (ID_PATTERN.test(part)) {
      prefix = part.split("/")[0];
      result.push(part);
    } else if (prefix && /^[a-z0-9_-]+$/.test(part)) {
      result.push(`${prefix}/${part}`);
    }
  }
  return result;
}

function rowText(row) {
  const pieces = [
    row.interfaceId,
    row.name,
    row.variant,
    row.onshapeSemantics,
    row.targetDto,
    row.defaultsEvidence,
    row.migration?.notes,
    row.migration?.fromLegacy,
  ];
  for (const key of ["normal", "boundary", "failure"]) {
    if (Array.isArray(row.acceptance?.[key])) pieces.push(...row.acceptance[key]);
  }
  if (Array.isArray(row.fieldMetadata)) {
    for (const field of row.fieldMetadata) {
      pieces.push(field.name, field.conditional, field.unit);
      if (Array.isArray(field.mutex)) pieces.push(...field.mutex);
      if (Array.isArray(field.selectionFilter)) pieces.push(...field.selectionFilter);
    }
  }
  return pieces.filter((piece) => typeof piece === "string").join("\n");
}

function printUsage() {
  console.log(`Usage:
  node docs/parity/validate-registry.mjs [--expect <count>] [--root <dir>]
      [--corpus <topics.json>] [--report-out <file>]

  --expect <count>    Fail unless non-X rows == count AND reconciliation is
                      "reconciled" (the future target gate; currently fails
                      while the catalogue is UNRECONCILED).
  --root <dir>        Directory containing the registry, needs-review and
                      page-map JSON files (default: docs/parity).
  --corpus <file>     Corpus topics.json used by evidenceChecks
                      (default: docs/research/onshape-help-analysis/data/topics.json).
  --report-out <file> Write a machine-readable reconciliation report. The file
                      is written even when --expect fails, so CI can upload it.

Exit codes: 0 = structurally valid, 1 = structure/count/target failure,
2 = invalid arguments or unsupported newer schemaVersion.`);
}

function parseOptions(argv) {
  const options = { expect: null, root: null, corpus: null, reportOut: null, usageError: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--expect") {
      const raw = argv[index + 1];
      if (!raw || !/^\d+$/.test(raw)) {
        error("--expect requires a non-negative integer argument, e.g. --expect 122");
        options.usageError = true;
      } else {
        options.expect = Number(raw);
        index += 1;
      }
    } else if (arg === "--root") {
      const value = argv[index + 1];
      if (!value) {
        error("--root requires a directory argument");
        options.usageError = true;
      } else {
        options.root = value;
        index += 1;
      }
    } else if (arg === "--corpus") {
      const value = argv[index + 1];
      if (!value) {
        error("--corpus requires a file argument");
        options.usageError = true;
      } else {
        options.corpus = value;
        index += 1;
      }
    } else if (arg === "--report-out") {
      const value = argv[index + 1];
      if (!value) {
        error("--report-out requires a file argument");
        options.usageError = true;
      } else {
        options.reportOut = value;
        index += 1;
      }
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else {
      error(`unknown argument "${arg}"`);
      options.usageError = true;
    }
  }
  return options;
}

function refuseUnsupportedSchemaVersion(value, label, supported, filePath) {
  if (Number.isInteger(value) && value > supported) {
    console.error(
      `FAIL: ${label} schemaVersion ${value} is newer than supported ${supported} (${filePath}); refusing to validate (fail-closed).`,
    );
    process.exit(2);
  }
}

function validateField(field, label, seenNames) {
  if (!isPlainObject(field)) {
    error(`${label}: must be an object`);
    return;
  }
  checkAllowedKeys(field, FIELD_KEYS, label);
  if (!isNonEmptyString(field.name)) error(`${label}: "name" must be a non-empty string`);
  else {
    if (seenNames.has(field.name)) error(`${label}: duplicate field name "${field.name}"`);
    seenNames.add(field.name);
  }
  if (!INPUT_KINDS.includes(field.inputKind)) {
    error(`${label}: inputKind "${field.inputKind}" is not one of ${INPUT_KINDS.join(", ")}`);
  }
  if (!VALUE_KINDS.includes(field.valueKind)) {
    error(`${label}: valueKind "${field.valueKind}" is not one of ${VALUE_KINDS.join(", ")}`);
  }
  if (field.unit !== undefined && !isNonEmptyString(field.unit)) {
    error(`${label}: unit must be a non-empty string when present`);
  }
  if (field.selectionFilter !== undefined && !isStringArray(field.selectionFilter)) {
    error(`${label}: selectionFilter must be an array of non-empty strings`);
  }
  if (field.min !== undefined && (!Number.isInteger(field.min) || field.min < 0)) {
    error(`${label}: min must be an integer >= 0`);
  }
  if (field.max !== undefined) {
    if (field.max !== null && (!Number.isInteger(field.max) || field.max < 1)) {
      error(`${label}: max must be an integer >= 1 or null`);
    }
  }
  if (field.ordered !== undefined && typeof field.ordered !== "boolean") {
    error(`${label}: ordered must be boolean`);
  }
  if (field.propagation !== undefined && !isStringArray(field.propagation)) {
    error(`${label}: propagation must be an array of non-empty strings`);
  }
  if (field.conditional !== undefined && !isNonEmptyString(field.conditional)) {
    error(`${label}: conditional must be a non-empty string when present`);
  }
  if (field.mutex !== undefined && !isStringArray(field.mutex)) {
    error(`${label}: mutex must be an array of non-empty strings`);
  }
  if (field.tolerance !== undefined && typeof field.tolerance !== "boolean") {
    error(`${label}: tolerance must be boolean`);
  }
}

function validateRow(row, index, seenIds) {
  const label = `interfaces[${index}]${row && row.interfaceId ? ` (${row.interfaceId})` : ""}`;
  if (!isPlainObject(row)) {
    error(`${label}: must be an object`);
    return;
  }
  checkAllowedKeys(row, ROW_KEYS, label);

  if (!isNonEmptyString(row.interfaceId)) error(`${label}: interfaceId must be a non-empty string`);
  else {
    if (!ID_PATTERN.test(row.interfaceId)) {
      error(`${label}: interfaceId "${row.interfaceId}" does not match ${ID_PATTERN}`);
    }
    if (seenIds.has(row.interfaceId)) error(`${label}: duplicate interfaceId "${row.interfaceId}"`);
    seenIds.add(row.interfaceId);
  }

  if (!FAMILIES.includes(row.family)) {
    error(`${label}: family "${row.family}" is not one of ${FAMILIES.join(", ")}`);
  }
  if (!isNonEmptyString(row.name)) error(`${label}: name must be a non-empty string`);
  if (row.variant !== undefined && !isNonEmptyString(row.variant)) {
    error(`${label}: variant must be a non-empty string when present`);
  }
  if (!Array.isArray(row.availability) || row.availability.length === 0) {
    error(`${label}: availability must be a non-empty array`);
  } else {
    const seen = new Set();
    for (const place of row.availability) {
      if (!AVAILABILITY.includes(place)) {
        error(`${label}: availability "${place}" is not one of ${AVAILABILITY.join(", ")}`);
      }
      if (seen.has(place)) error(`${label}: duplicate availability "${place}"`);
      seen.add(place);
    }
  }
  checkStringField(row, "onshapeSemantics", label);
  checkStringField(row, "targetDto", label);
  if (!EVIDENCE_STATUSES.includes(row.evidenceStatus)) {
    error(`${label}: evidenceStatus "${row.evidenceStatus}" is not one of ${EVIDENCE_STATUSES.join(", ")}`);
  }
  checkStringField(row, "defaultsEvidence", label);

  if (!Number.isInteger(row.paramsVersion) || row.paramsVersion < 0) {
    error(`${label}: paramsVersion must be an integer >= 0`);
  } else if (
    (row.evidenceStatus === "needs-review" || row.evidenceStatus === "live-required") &&
    row.paramsVersion !== 0
  ) {
    error(`${label}: needs-review/live-required rows must keep paramsVersion 0`);
  }
  if (row.definitionVersion !== undefined && (!Number.isInteger(row.definitionVersion) || row.definitionVersion < 0)) {
    error(`${label}: definitionVersion must be an integer >= 0 when present`);
  }
  if (!Array.isArray(row.ports)) error(`${label}: ports must be an array (may be empty)`);
  if (row.contractHash !== undefined) {
    if (!isNonEmptyString(row.contractHash)) {
      error(`${label}: contractHash must be a non-empty string when present`);
    } else if (!CONTRACT_HASH_PATTERN.test(row.contractHash)) {
      error(`${label}: contractHash must be "sha256:<64 lowercase hex>"`);
    }
  }
  for (const key of ["blockedFields", "migrationTargets"]) {
    if (row[key] !== undefined) {
      if (!Array.isArray(row[key]) || !row[key].every(isNonEmptyString)) {
        error(`${label}: ${key} must be an array of non-empty strings when present`);
      }
    }
  }
  const claimsText = rowText(row);
  for (const pattern of FULL_FROZEN_CLAIMS) {
    if (pattern.test(claimsText)) {
      error(`${label}: row text appears to claim full/frozen coverage (matched ${pattern})`);
    }
  }

  if (row.fieldMetadata !== undefined) {
    if (!Array.isArray(row.fieldMetadata)) error(`${label}: fieldMetadata must be an array when present`);
    else {
      const seenNames = new Set();
      row.fieldMetadata.forEach((field, fieldIndex) =>
        validateField(field, `${label}.fieldMetadata[${fieldIndex}]`, seenNames),
      );
    }
  }

  if (!isPlainObject(row.acceptance)) {
    error(`${label}: acceptance must be an object`);
  } else {
    checkAllowedKeys(row.acceptance, ACCEPTANCE_KEYS, `${label}.acceptance`);
    for (const key of ["normal", "boundary", "failure"]) {
      const values = row.acceptance[key];
      if (!Array.isArray(values) || values.length === 0) {
        error(`${label}: acceptance.${key} must be a non-empty array`);
      } else if (!values.every((entry) => isNonEmptyString(entry))) {
        error(`${label}: acceptance.${key} must contain only non-empty strings`);
      }
    }
    if (row.acceptance.realStackRef !== undefined) {
      error(`${label}: target catalogue must not contain acceptance.realStackRef (no T3 evidence claimed)`);
    }
  }

  if (!isPlainObject(row.migration)) {
    error(`${label}: migration must be an object`);
  } else {
    checkAllowedKeys(row.migration, MIGRATION_KEYS, `${label}.migration`);
    if (!isNonEmptyString(row.migration.fromLegacy)) {
      error(`${label}: migration.fromLegacy must be a non-empty string`);
    }
    if (row.migration.notes !== undefined && !isNonEmptyString(row.migration.notes)) {
      error(`${label}: migration.notes must be a non-empty string when present`);
    }
  }
}

function validateSource(source) {
  if (!isPlainObject(source)) {
    error("source must be an object");
    return;
  }
  checkAllowedKeys(source, new Set(["spec", "specVersion", "pageCount", "semanticCount", "nonConceptCount"]), "source");
  if (source.spec !== "ONSHAPE-PART-STUDIO-INTERFACE-SPEC") {
    error(`source.spec must be "ONSHAPE-PART-STUDIO-INTERFACE-SPEC"`);
  }
  if (!isNonEmptyString(source.specVersion)) error("source.specVersion must be a non-empty string");
  if (source.pageCount !== 158) error(`source.pageCount must be 158 (got ${source.pageCount})`);
  if (source.semanticCount !== 150) error(`source.semanticCount must be 150 (got ${source.semanticCount})`);
  if (source.nonConceptCount !== 122) error(`source.nonConceptCount must be 122 (got ${source.nonConceptCount})`);
}

function validateReconciliation(reconciliation) {
  if (!isPlainObject(reconciliation)) {
    error("reconciliation must be an object");
    return;
  }
  checkAllowedKeys(reconciliation, new Set(["subdomainSum", "status", "dedupRules", "notes"]), "reconciliation");
  if (reconciliation.subdomainSum !== 153) {
    error(`reconciliation.subdomainSum must be 153 (got ${reconciliation.subdomainSum})`);
  }
  if (!["unreconciled", "reconciled"].includes(reconciliation.status)) {
    error(`reconciliation.status must be "unreconciled" or "reconciled"`);
  }
  if (!isStringArray(reconciliation.dedupRules, { minItems: 3 })) {
    error("reconciliation.dedupRules must be an array of at least 3 non-empty strings");
  }
  if (!isNonEmptyString(reconciliation.notes)) {
    error("reconciliation.notes must be a non-empty string");
  } else {
    for (const token of ["56", "81", "16", "153", "122"]) {
      if (!reconciliation.notes.includes(token)) {
        error(`reconciliation.notes must explain the count reconciliation and include "${token}"`);
      }
    }
  }
}

function validatedNeedsReview(needsReview, rows) {
  if (!isPlainObject(needsReview)) {
    error("needs-review file must contain an object");
    return;
  }
  if (needsReview.schemaVersion !== 1) error("needs-review schemaVersion must be 1");
  if (!Array.isArray(needsReview.items) || needsReview.items.length === 0) {
    error("needs-review items must be a non-empty array");
    return;
  }

  const rowsById = new Map(rows.map((row) => [row.interfaceId, row]));
  const covered = new Set();
  for (const item of needsReview.items) {
    if (!isPlainObject(item) || !isNonEmptyString(item.id)) {
      error("needs-review item is missing a string id");
      continue;
    }
    if (!["needs-review", "live-required"].includes(item.status)) {
      error(`${item.id}: status must be needs-review or live-required`);
    }
    if (!isNonEmptyString(item.area)) {
      error(`${item.id}: area must be a non-empty string`);
      continue;
    }

    const ids = expandArea(item.area);

    const mentioners = rows.filter((row) => rowText(row).includes(item.id));
    if (mentioners.length === 0) {
      error(`${item.id}: not cross-referenced by any registry row (onshapeSemantics/migration/acceptance)`);
      continue;
    }
    covered.add(item.id);

    if (item.area.startsWith("skConstraint")) {
      // Family-level gap: require at least one constraint row to carry the ref.
      const constraintRows = mentioners.filter((row) => row.interfaceId.startsWith("Sketch/"));
      if (constraintRows.length === 0) {
        error(`${item.id}: no Sketch/* constraint row carries the cross-reference`);
      }
      continue;
    }

    if (ids.length === 0 && item.area !== "skImage") {
      error(`${item.id}: area names no concrete interfaceId and is not a recognized family alias`);
      continue;
    }

    for (const id of ids) {
      const row = rowsById.get(id);
      if (!row) {
        error(`${item.id}: affected row "${id}" is missing from the registry`);
        continue;
      }
      if (!rowText(row).includes(item.id)) {
        error(`${item.id}: affected row "${id}" does not carry the NR cross-reference`);
      }
      if (row.evidenceStatus !== item.status) {
        error(
          `${item.id}: affected row "${id}" has evidenceStatus "${row.evidenceStatus}", expected "${item.status}"`,
        );
      }
    }

    if (item.area === "skImage") {
      const row = rowsById.get("Sketch/insert_image");
      if (!row) error(`${item.id}: expected mapped row Sketch/insert_image is missing`);
      else if (!rowText(row).includes(item.id)) {
        error(`${item.id}: Sketch/insert_image does not carry the NR cross-reference`);
      } else if (row.evidenceStatus !== item.status) {
        error(`${item.id}: Sketch/insert_image evidenceStatus must be "${item.status}"`);
      }
    }
  }

  console.log(`Needs-review items covered: ${covered.size}/${needsReview.items.length}`);
  if (covered.size !== needsReview.items.length) {
    const missing = needsReview.items
      .map((item) => item.id)
      .filter((id) => !covered.has(id));
    if (missing.length > 0) error(`Needs-review items not covered: ${missing.join(", ")}`);
  }
}

function validatePageMapEvidenceChecks(pageMap, registry, corpusTopicsPath) {
  const checks = pageMap.evidenceChecks;
  if (checks === undefined) return;
  if (!isPlainObject(checks)) {
    error("page map: evidenceChecks must be an object when present");
    return;
  }
  if (!isNonEmptyString(checks.generatedOn)) error("page map evidenceChecks.generatedOn must be a non-empty string");
  if (!isNonEmptyString(checks.purpose)) error("page map evidenceChecks.purpose must be a non-empty string");

  let topics = null;
  if (fs.existsSync(corpusTopicsPath)) {
    try {
      const corpus = JSON.parse(fs.readFileSync(corpusTopicsPath, "utf8"));
      if (!Array.isArray(corpus.topics)) error("corpus topics.json: topics must be an array");
      else topics = corpus.topics;
    } catch (parseError) {
      warn(`page map evidenceChecks: cannot parse corpus topics.json: ${parseError.message}`);
    }
  } else {
    warn("page map evidenceChecks: corpus topics.json is missing; skipped corpus cross-check");
  }
  const corpusUrls = topics ? new Set(topics.map((t) => t.url)) : null;

  const corpusIndex = checks.corpusIndex;
  if (!isPlainObject(corpusIndex)) {
    error("page map evidenceChecks.corpusIndex must be an object");
  } else {
    if (corpusIndex.totalTopics !== 527) error(`page map evidenceChecks.corpusIndex.totalTopics must be 527 (got ${corpusIndex.totalTopics})`);
    if (corpusIndex.partStudiosSectionTopics !== 153) {
      error(`page map evidenceChecks.corpusIndex.partStudiosSectionTopics must be 153 (got ${corpusIndex.partStudiosSectionTopics})`);
    }
    if (corpusIndex.partStudioAvailabilityTopics !== 150) {
      error(`page map evidenceChecks.corpusIndex.partStudioAvailabilityTopics must be 150 (got ${corpusIndex.partStudioAvailabilityTopics})`);
    }
    if (corpusIndex.pass !== true) error("page map evidenceChecks.corpusIndex.pass must be true");
    const breakdown = corpusIndex.availabilityBreakdown;
    if (!isPlainObject(breakdown)) {
      error("page map evidenceChecks.corpusIndex.availabilityBreakdown must be an object");
    } else {
      const inSection = breakdown.inPartStudiosSection;
      const outside = breakdown.outsidePartStudiosSection;
      if (!Number.isInteger(inSection) || !Number.isInteger(outside)) {
        error("page map evidenceChecks.corpusIndex.availabilityBreakdown section counts must be integers");
      } else {
        if (inSection + outside !== corpusIndex.partStudioAvailabilityTopics) {
          error("page map evidenceChecks.corpusIndex.availabilityBreakdown in+outside must equal partStudioAvailabilityTopics");
        }
        const dispositionSum = Object.values(breakdown.inSectionByDisposition ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
        if (dispositionSum !== inSection) {
          error("page map evidenceChecks.corpusIndex.availabilityBreakdown inSectionByDisposition must sum to inPartStudiosSection");
        }
        const sectionSum = Object.values(breakdown.outsideBySection ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
        if (sectionSum !== outside) {
          error("page map evidenceChecks.corpusIndex.availabilityBreakdown outsideBySection must sum to outsidePartStudiosSection");
        }
      }
    }
    if (topics) {
      const sectionCount = topics.filter((topic) => topic.section === "Part Studios").length;
      const availabilityCount = topics.filter(
        (topic) =>
          Array.isArray(topic.availableIn) &&
          topic.availableIn.some((entry) => typeof entry === "string" && entry.includes("Part Studio")),
      ).length;
      if (topics.length !== corpusIndex.totalTopics) {
        error(`page map evidenceChecks.corpusIndex.totalTopics ${corpusIndex.totalTopics} != corpus topics ${topics.length}`);
      }
      if (sectionCount !== corpusIndex.partStudiosSectionTopics) {
        error(`page map evidenceChecks.corpusIndex.partStudiosSectionTopics ${corpusIndex.partStudiosSectionTopics} != corpus ${sectionCount}`);
      }
      if (availabilityCount !== corpusIndex.partStudioAvailabilityTopics) {
        error(`page map evidenceChecks.corpusIndex.partStudioAvailabilityTopics ${corpusIndex.partStudioAvailabilityTopics} != corpus ${availabilityCount}`);
      }
    }
  }

  const deltaPages = checks.candidateDeltaPages;
  if (!Array.isArray(deltaPages) || deltaPages.length !== 5) {
    error("page map evidenceChecks.candidateDeltaPages must list exactly 5 pages");
  } else {
    for (const page of deltaPages) {
      if (!isNonEmptyString(page.pageTitle) || !isNonEmptyString(page.sourceUrl)) {
        error("page map evidenceChecks.candidateDeltaPages entries need pageTitle and sourceUrl");
        continue;
      }
      if (!isNonEmptyString(page.catalogSection) || !isNonEmptyString(page.catalogSubdomain)) {
        error(`page map evidenceChecks.candidateDeltaPages ${page.sourceUrl}: section/subdomain must be non-empty`);
      }
      if (!isNonEmptyString(page.topicId)) error(`page map evidenceChecks.candidateDeltaPages ${page.sourceUrl}: topicId missing`);
      if (typeof page.inLocal153 !== "boolean") error(`page map evidenceChecks.candidateDeltaPages ${page.sourceUrl}: inLocal153 must be boolean`);
      if (corpusUrls && !corpusUrls.has(page.sourceUrl)) {
        error(`page map evidenceChecks.candidateDeltaPages ${page.sourceUrl}: not present in corpus topics.json`);
      }
    }
    const overlaps = deltaPages.filter((page) => page.inLocal153 === true).length;
    if (overlaps !== 1) error(`page map evidenceChecks.candidateDeltaPages must have exactly one page already in the 153 (got ${overlaps})`);
  }

  const pages158 = checks.declaredPageCount158;
  if (!isPlainObject(pages158) || !Array.isArray(pages158.candidates) || pages158.candidates.length < 2) {
    error("page map evidenceChecks.declaredPageCount158 must list at least two candidates");
  } else {
    for (const candidate of pages158.candidates) {
      if (!isNonEmptyString(candidate.id) || !isNonEmptyString(candidate.expression)) {
        error("page map evidenceChecks.declaredPageCount158 candidate needs id and expression");
        continue;
      }
      if (candidate.additive !== true) error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: additive must be true`);
      if (candidate.uniquePageCount !== 157) {
        error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: uniquePageCount must be 157 (got ${candidate.uniquePageCount})`);
      }
      if (!isStringArray(candidate.addedPages)) error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: addedPages must be a string array`);
      if (candidate.expression === "153 + 5 = 158" && candidate.addedPages?.length !== 5) {
        error("page map evidenceChecks.declaredPageCount158 153+5: addedPages must have 5 entries");
      }
      if (candidate.expression === "150 + 8 = 158" && candidate.addedPages?.length !== 8) {
        error("page map evidenceChecks.declaredPageCount158 150+8: addedPages must have 8 entries");
      }
      if (corpusUrls) {
        for (const url of candidate.addedPages ?? []) {
          if (!corpusUrls.has(url)) {
            error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: ${url} is not present in corpus topics.json`);
          }
        }
      }
      if (!isStringArray(candidate.overlap) || candidate.overlap.length === 0) {
        error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: overlap must explain the overlapping page`);
      }
      if (!isNonEmptyString(candidate.specSupport)) error(`page map evidenceChecks.declaredPageCount158 ${candidate.id}: specSupport missing`);
    }
    if (pages158.uniqueSetReconstructed !== false) {
      error("page map evidenceChecks.declaredPageCount158.uniqueSetReconstructed must be false while evidence is candidate-only");
    }
    if (!isStringArray(pages158.otherArithmetic)) error("page map evidenceChecks.declaredPageCount158.otherArithmetic must be a string array");
  }

  const semantic150 = checks.semanticCount150;
  if (!isPlainObject(semantic150)) {
    error("page map evidenceChecks.semanticCount150 must be an object");
  } else {
    if (semantic150.availabilitySetCount !== 150) {
      error(`page map evidenceChecks.semanticCount150.availabilitySetCount must be 150 (got ${semantic150.availabilitySetCount})`);
    }
    if (!isNonEmptyString(semantic150.candidateComposition)) {
      error("page map evidenceChecks.semanticCount150.candidateComposition must be a non-empty string");
    }
    if (semantic150.enumerated !== false) {
      error("page map evidenceChecks.semanticCount150.enumerated must be false while no spec P0.1 mapping exists");
    }
  }

  const concept28 = checks.conceptCount28;
  if (!isPlainObject(concept28) || !Array.isArray(concept28.candidates) || concept28.candidates.length !== 3) {
    error("page map evidenceChecks.conceptCount28 must list exactly three candidates");
  } else {
    const expected = new Set(["23 + 5 = 28", "19 + 9 = 28", "21 + 7 = 28"]);
    for (const candidate of concept28.candidates) {
      if (!isNonEmptyString(candidate.id)) {
        error("page map evidenceChecks.conceptCount28 candidate needs an id");
        continue;
      }
      if (!expected.has(candidate.expression)) {
        error(`page map evidenceChecks.conceptCount28 ${candidate.id}: unexpected expression "${candidate.expression}"`);
      }
      if (candidate.pass !== true) error(`page map evidenceChecks.conceptCount28 ${candidate.id}: pass must be true`);
      if (candidate.expression === "23 + 5 = 28") {
        if (!Array.isArray(candidate.s313Pages) || candidate.s313Pages.length !== 23) {
          error("page map evidenceChecks.conceptCount28 23+5: s313Pages must have 23 entries");
        }
        if (!Array.isArray(candidate.s25Pages) || candidate.s25Pages.length !== 5) {
          error("page map evidenceChecks.conceptCount28 23+5: s25Pages must have 5 entries");
        }
        if (Array.isArray(candidate.s313Pages) && Array.isArray(candidate.s25Pages)) {
          const s313Urls = new Set(candidate.s313Pages.map((page) => page.sourceUrl));
          const overlap = candidate.s25Pages.filter((page) => s313Urls.has(page.sourceUrl));
          if (overlap.length > 0) {
            error("page map evidenceChecks.conceptCount28 23+5: s313Pages and s25Pages must be disjoint");
          }
        }
      }
      if (candidate.expression === "19 + 9 = 28") {
        if (candidate.rowCount !== 19) error("page map evidenceChecks.conceptCount28 19+9: rowCount must be 19");
        if (!Array.isArray(candidate.unnamedPages) || candidate.unnamedPages.length !== 9) {
          error("page map evidenceChecks.conceptCount28 19+9: unnamedPages must have 9 entries");
        }
      }
      if (candidate.expression === "21 + 7 = 28") {
        if (candidate.conceptDispositionRows !== 21) {
          error("page map evidenceChecks.conceptCount28 21+7: conceptDispositionRows must be 21");
        }
        if (candidate.variantCollapsedRows !== 7) {
          error("page map evidenceChecks.conceptCount28 21+7: variantCollapsedRows must be 7");
        }
      }
    }
    if (concept28.ownerSelection !== null) {
      error("page map evidenceChecks.conceptCount28.ownerSelection must be null until the owner selects a candidate");
    }
  }

  if (registry.reconciliation?.status === "reconciled") {
    if (pages158?.uniqueSetReconstructed !== true) {
      error("page map evidenceChecks: reconciled status requires a unique 158-page set");
    }
    if (semantic150?.enumerated !== true) {
      error("page map evidenceChecks: reconciled status requires an enumerated 150-semantic list");
    }
    if (concept28?.ownerSelection === null || concept28?.ownerSelection === undefined) {
      error("page map evidenceChecks: reconciled status requires an owner-selected 28-item list");
    }
  }

  console.log(
    `Page map evidence checks: 158 candidates=${Array.isArray(pages158?.candidates) ? pages158.candidates.length : 0} (unique-set=${pages158?.uniqueSetReconstructed}); 150 availability topics=${semantic150?.availabilitySetCount ?? "?"}; 28 candidates=${Array.isArray(concept28?.candidates) ? concept28.candidates.length : 0} (owner-selected=${concept28?.ownerSelection != null})`,
  );
}

function validatePageMap(pageMap, registry, corpusTopicsPath) {
  if (!isPlainObject(pageMap)) {
    error("page map: root must be an object");
    return;
  }
  for (const key of ["schemaVersion", "kind", "counts", "reconciliation", "gaps", "rows"]) {
    if (!(key in pageMap)) error(`page map: missing "${key}"`);
  }
  if (pageMap.schemaVersion !== 1) error(`page map: schemaVersion must be 1 (got ${pageMap.schemaVersion})`);
  if (pageMap.kind !== "part-studio-interface-page-map") {
    error(`page map: kind must be "part-studio-interface-page-map" (got ${pageMap.kind})`);
  }
  if (!Array.isArray(pageMap.gaps) || pageMap.gaps.length === 0) {
    error("page map: gaps must be a non-empty array");
  } else {
    const seenGaps = new Set();
    for (const gap of pageMap.gaps) {
      if (!isPlainObject(gap)) {
        error("page map: each gap must be an object");
        continue;
      }
      if (!isNonEmptyString(gap.gapId)) error("page map: gap is missing a string gapId");
      else if (seenGaps.has(gap.gapId)) error(`page map: duplicate gapId "${gap.gapId}"`);
      else seenGaps.add(gap.gapId);
      if (!isNonEmptyString(gap.mappingEvidence)) {
        error(`page map gap ${gap.gapId ?? "(unknown)"}: mappingEvidence must be a non-empty string`);
      }
      if (!isNonEmptyString(gap.whatIsMissing)) {
        error(`page map gap ${gap.gapId ?? "(unknown)"}: whatIsMissing must be a non-empty string`);
      }
      if (!isNonEmptyString(gap.ownerAction)) {
        error(`page map gap ${gap.gapId ?? "(unknown)"}: ownerAction must be a non-empty string`);
      }
    }
  }

  if (!Array.isArray(pageMap.rows) || pageMap.rows.length === 0) {
    error("page map: rows must be a non-empty array");
    return;
  }

  const seenRowIds = new Set();
  const rowsByPageTitle = new Map();
  const countedIds = [];
  const metadataIds = [];
  const pageRowCounts = { total: 0, "Sketch Tools": 0, "Feature Tools": 0, "concept/UI/table/material": 0 };
  const dispositionCounts = Object.fromEntries(PAGE_DISPOSITIONS.map((disposition) => [disposition, 0]));

  pageMap.rows.forEach((row, index) => {
    const label = `pageMap.rows[${index}]${row?.rowId ? ` (${row.rowId})` : ""}`;
    if (!isPlainObject(row)) {
      error(`${label}: must be an object`);
      return;
    }
    if (!isNonEmptyString(row.rowId)) error(`${label}: rowId must be a non-empty string`);
    else if (seenRowIds.has(row.rowId)) error(`${label}: duplicate rowId "${row.rowId}"`);
    else seenRowIds.add(row.rowId);

    if (!PAGE_DISPOSITIONS.includes(row.disposition)) {
      error(`${label}: disposition "${row.disposition}" is not one of ${PAGE_DISPOSITIONS.join(", ")}`);
    } else {
      dispositionCounts[row.disposition] += 1;
    }
    if (!PAGE_ROLES.includes(row.role)) {
      error(`${label}: role "${row.role}" is not one of ${PAGE_ROLES.join(", ")}`);
    }
    if (typeof row.countedIn122 !== "boolean") error(`${label}: countedIn122 must be boolean`);
    if (row.pageTitle !== null && !isNonEmptyString(row.pageTitle)) {
      error(`${label}: pageTitle must be a non-empty string or null`);
    }
    if (row.sourceUrl !== null && !isNonEmptyString(row.sourceUrl)) {
      error(`${label}: sourceUrl must be a non-empty string or null`);
    }
    if ((row.pageTitle === null) !== (row.sourceUrl === null)) {
      error(`${label}: pageTitle and sourceUrl must both be null or both be strings`);
    }
    if (!isNonEmptyString(row.mappingEvidence)) error(`${label}: mappingEvidence must be a non-empty string`);
    if (!isStringArray(row.evidence)) error(`${label}: evidence must be an array of non-empty strings`);
    if (row.specSections !== undefined && !isNonEmptyString(row.specSections)) {
      error(`${label}: specSections must be a non-empty string when present`);
    }
    if (row.registryFamily !== null && row.registryFamily !== undefined && !FAMILIES.includes(row.registryFamily)) {
      error(`${label}: registryFamily "${row.registryFamily}" is not one of ${FAMILIES.join(", ")}`);
    }

    if (row.role === "primary") {
      if (row.disposition !== "interface") error(`${label}: role "primary" must have disposition "interface"`);
      if (row.countedIn122 !== true) error(`${label}: role "primary" must be counted in the 122`);
      if (row.pageTitle === null) error(`${label}: role "primary" must have a pageTitle`);
    } else if (row.role === "variant") {
      if (row.disposition !== "variant-collapsed") {
        error(`${label}: role "variant" must have disposition "variant-collapsed"`);
      }
      if (row.countedIn122 !== false) error(`${label}: variant pages are not separate count units`);
      if (!isNonEmptyString(row.variantOf) || row.variantOf !== row.semanticInterfaceId) {
        error(`${label}: variantOf must equal semanticInterfaceId`);
      }
      if (!isNonEmptyString(row.variantPrimaryPage)) error(`${label}: variantPrimaryPage must be a non-empty string`);
    } else if (row.role === "spec-only") {
      if (row.disposition !== "interface") error(`${label}: role "spec-only" must have disposition "interface"`);
      if (row.countedIn122 !== true) error(`${label}: role "spec-only" must be counted in the 122`);
      if (row.pageTitle !== null) error(`${label}: role "spec-only" must not claim a pageTitle`);
      if (row.mappingEvidence !== "spec-clause-only") {
        error(`${label}: role "spec-only" must use mappingEvidence "spec-clause-only"`);
      }
    } else if (row.role === "concept") {
      if (row.disposition !== "concept/UI/table/material") {
        error(`${label}: role "concept" must have disposition "concept/UI/table/material"`);
      }
      if (row.countedIn122 !== false) error(`${label}: concept pages are not counted in the 122`);
      if (row.semanticInterfaceId !== null) error(`${label}: concept pages must have semanticInterfaceId null`);
    } else if (row.role === "metadata") {
      if (row.disposition !== "metadata-interace") {
        error(`${label}: role "metadata" must have disposition "metadata-interace"`);
      }
      if (row.countedIn122 !== false) error(`${label}: metadata rows are not counted in the 122`);
      if (row.registryFamily !== "X") error(`${label}: metadata rows must use registryFamily "X"`);
    }

    if (row.pageTitle !== null) {
      pageRowCounts.total += 1;
      if (row.countSet in pageRowCounts) pageRowCounts[row.countSet] += 1;
      else error(`${label}: countSet "${row.countSet}" is not one of Sketch Tools, Feature Tools, concept/UI/table/material`);
      if (rowsByPageTitle.has(row.pageTitle)) error(`${label}: duplicate pageTitle "${row.pageTitle}"`);
      else rowsByPageTitle.set(row.pageTitle, row);
    }

    if (row.countedIn122 === true) {
      if (!isNonEmptyString(row.semanticInterfaceId)) {
        error(`${label}: counted row must have a semanticInterfaceId`);
      } else {
        countedIds.push(row.semanticInterfaceId);
      }
    }
    if (row.role === "metadata") {
      if (!isNonEmptyString(row.semanticInterfaceId)) {
        error(`${label}: metadata row must have a semanticInterfaceId`);
      } else {
        metadataIds.push(row.semanticInterfaceId);
      }
    }
    if (row.semanticInterfaceId !== null && !isNonEmptyString(row.semanticInterfaceId)) {
      error(`${label}: semanticInterfaceId must be a non-empty string or null`);
    }
  });

  // Variant primary references must resolve to a primary row for the same interface.
  for (const row of pageMap.rows) {
    if (row?.role !== "variant") continue;
    const primary = rowsByPageTitle.get(row.variantPrimaryPage);
    if (!primary) {
      error(`page map: variant "${row.pageTitle}" names missing primary page "${row.variantPrimaryPage}"`);
    } else if (primary.role !== "primary" || primary.semanticInterfaceId !== row.semanticInterfaceId) {
      error(`page map: variant "${row.pageTitle}" primary "${row.variantPrimaryPage}" does not map to ${row.semanticInterfaceId}`);
    }
  }

  if (pageRowCounts.total !== 153) error(`page map: expected 153 page rows, got ${pageRowCounts.total}`);
  if (pageRowCounts["Sketch Tools"] !== 56) {
    error(`page map: expected 56 Sketch Tools pages, got ${pageRowCounts["Sketch Tools"]}`);
  }
  if (pageRowCounts["Feature Tools"] !== 81) {
    error(`page map: expected 81 Feature Tools pages, got ${pageRowCounts["Feature Tools"]}`);
  }
  if (pageRowCounts["concept/UI/table/material"] !== 16) {
    error(`page map: expected 16 concept/UI/table/material pages, got ${pageRowCounts["concept/UI/table/material"]}`);
  }

  const countedRows = pageMap.rows.filter((row) => row?.countedIn122 === true);
  if (countedRows.length !== 122) error(`page map: expected 122 counted non-X rows, got ${countedRows.length}`);
  if (metadataIds.length !== 4) error(`page map: expected 4 metadata rows, got ${metadataIds.length}`);
  const duplicateCounted = countedIds.filter((id, index) => countedIds.indexOf(id) !== index);
  if (duplicateCounted.length > 0) error(`page map: duplicate counted interfaceIds: ${[...new Set(duplicateCounted)].join(", ")}`);
  const duplicateMetadata = metadataIds.filter((id, index) => metadataIds.indexOf(id) !== index);
  if (duplicateMetadata.length > 0) {
    error(`page map: duplicate metadata interfaceIds: ${[...new Set(duplicateMetadata)].join(", ")}`);
  }

  const registryNonX = (Array.isArray(registry.interfaces) ? registry.interfaces : [])
    .filter((row) => row?.family !== "X")
    .map((row) => row.interfaceId)
    .sort();
  const registryX = (Array.isArray(registry.interfaces) ? registry.interfaces : [])
    .filter((row) => row?.family === "X")
    .map((row) => row.interfaceId)
    .sort();
  const sortedCounted = [...countedIds].sort();
  const sortedMetadata = [...metadataIds].sort();
  if (JSON.stringify(sortedCounted) !== JSON.stringify(registryNonX)) {
    const missing = registryNonX.filter((id) => !sortedCounted.includes(id));
    const extra = sortedCounted.filter((id) => !registryNonX.includes(id));
    error(
      `page map: counted interfaceIds do not match registry non-X rows` +
        `${missing.length ? `; missing: ${missing.join(", ")}` : ""}` +
        `${extra.length ? `; extra: ${extra.join(", ")}` : ""}`,
    );
  }
  if (JSON.stringify(sortedMetadata) !== JSON.stringify(registryX)) {
    const missing = registryX.filter((id) => !sortedMetadata.includes(id));
    const extra = sortedMetadata.filter((id) => !registryX.includes(id));
    error(
      `page map: metadata interfaceIds do not match registry family-X rows` +
        `${missing.length ? `; missing: ${missing.join(", ")}` : ""}` +
        `${extra.length ? `; extra: ${extra.join(", ")}` : ""}`,
    );
  }

  const counts = pageMap.counts;
  if (!isPlainObject(counts)) {
    error("page map: counts must be an object");
  } else {
    if (counts.localCorpusPartStudioPages !== pageRowCounts.total) {
      error(`page map: counts.localCorpusPartStudioPages ${counts.localCorpusPartStudioPages} != ${pageRowCounts.total}`);
    }
    if (counts.countedNonX !== countedRows.length) {
      error(`page map: counts.countedNonX ${counts.countedNonX} != ${countedRows.length}`);
    }
    if (counts.metadataRows !== metadataIds.length) {
      error(`page map: counts.metadataRows ${counts.metadataRows} != ${metadataIds.length}`);
    }
    if (!isPlainObject(counts.dispositions)) {
      error("page map: counts.dispositions must be an object");
    } else {
      for (const disposition of PAGE_DISPOSITIONS) {
        if (counts.dispositions[disposition] !== dispositionCounts[disposition]) {
          error(
            `page map: counts.dispositions["${disposition}"] ${counts.dispositions[disposition]} != ${dispositionCounts[disposition]}`,
          );
        }
      }
    }
  }

  if (!isPlainObject(pageMap.countChecks)) {
    error("page map: countChecks must be an object");
  } else {
    for (const key of ["subdomainSum", "pageToNonX", "nonXFamilySum", "registryRows", "specClauses"]) {
      const check = pageMap.countChecks[key];
      if (!isPlainObject(check)) {
        error(`page map: countChecks.${key} is missing`);
        continue;
      }
      if (typeof check.pass !== "boolean") error(`page map: countChecks.${key}.pass must be boolean`);
      else if (check.pass !== true) error(`page map: countChecks.${key} must pass for the 153-to-122 proof`);
    }
    const unresolvedChecks = ["declaredPages", "conceptTopics"].filter(
      (key) => pageMap.countChecks[key]?.pass === false,
    );
    if (registry.reconciliation?.status === "reconciled" && unresolvedChecks.length > 0) {
      error(
        `page map: registry is reconciled but countChecks are still unresolved: ${unresolvedChecks.join(", ")}`,
      );
    }
    if (registry.reconciliation?.status !== "reconciled" && unresolvedChecks.length === 0) {
      warn("page map: registry is unreconciled but no declaredPages/conceptTopics check is marked unresolved");
    }
  }

  if (!isPlainObject(pageMap.reconciliation)) {
    error("page map: reconciliation must be an object");
  } else {
    if (!["unreconciled", "reconciled"].includes(pageMap.reconciliation.status)) {
      error('page map: reconciliation.status must be "unreconciled" or "reconciled"');
    }
    if (pageMap.reconciliation.status !== registry.reconciliation?.status) {
      error(
        `page map: reconciliation.status "${pageMap.reconciliation.status}" differs from registry "${registry.reconciliation?.status}"`,
      );
    }
    if (registry.reconciliation?.status === "reconciled") {
      if (pageMap.reconciliation.status !== "reconciled") {
        error("page map: registry is reconciled but the page map is still unreconciled");
      }
      const openMissing = (Array.isArray(pageMap.gaps) ? pageMap.gaps : []).filter(
        (gap) => gap?.mappingEvidence === "missing",
      );
      if (openMissing.length > 0) {
        error(
          `page map: registry is reconciled but ${openMissing.length} missing-evidence gap(s) remain: ${openMissing
            .map((gap) => gap.gapId)
            .join(", ")}`,
        );
      }
    } else {
      const missingGap = (Array.isArray(pageMap.gaps) ? pageMap.gaps : []).filter(
        (gap) => gap?.mappingEvidence === "missing",
      );
      if (missingGap.length === 0) {
        warn("page map: registry is unreconciled but no gap is marked mappingEvidence=missing");
      }
    }
  }

  validatePageMapEvidenceChecks(pageMap, registry, corpusTopicsPath);

  console.log(`Page map rows: ${pageMap.rows.length} (${pageRowCounts.total} page rows + ${pageMap.rows.length - pageRowCounts.total} non-page)`);
  console.log(
    `Page map dispositions: ${PAGE_DISPOSITIONS.map((disposition) => `${disposition}=${dispositionCounts[disposition]}`).join(", ")}`,
  );
  console.log(
    `Page map sets: Sketch Tools=${pageRowCounts["Sketch Tools"]}, Feature Tools=${pageRowCounts["Feature Tools"]}, concept/UI/table/material=${pageRowCounts["concept/UI/table/material"]}`,
  );
  console.log(`Page map counted non-X: ${countedRows.length}; metadata rows: ${metadataIds.length}`);
  console.log(`Page map reconciliation: ${pageMap.reconciliation?.status ?? "(missing)"}`);
}

function reconciliationLabel(status) {
  return typeof status === "string" && status.length > 0 ? status.toUpperCase() : "UNKNOWN";
}

function countChecksState(pageMap) {
  const checks = isPlainObject(pageMap?.countChecks) ? pageMap.countChecks : {};
  return {
    countChecks: Object.fromEntries(
      Object.entries(checks).map(([key, value]) => [key, value?.pass === true]),
    ),
    unresolvedChecks: ["declaredPages", "conceptTopics"].filter((key) => checks[key]?.pass === false),
  };
}

function printReconciliationStatus(registry, pageMap, expect, nonXRows) {
  const registryStatus = reconciliationLabel(registry?.reconciliation?.status);
  const pageMapStatus = reconciliationLabel(pageMap?.reconciliation?.status);
  const { countChecks, unresolvedChecks } = countChecksState(pageMap);
  const target =
    expect === null
      ? "not-requested"
      : registryStatus === "RECONCILED" && nonXRows === expect
        ? "MET"
        : "NOT-MET";
  console.log(`MAP RECONCILIATION: ${registryStatus}`);
  console.log(
    `MAP RECONCILIATION DETAIL: registry=${registryStatus}, pageMap=${pageMapStatus}, ` +
      `nonX=${nonXRows}, declaredPages=${countChecks.declaredPages === true}, ` +
      `conceptTopics=${countChecks.conceptTopics === true}, ` +
      `unresolved=${unresolvedChecks.length > 0 ? unresolvedChecks.join("+") : "none"}, ` +
      `targetGate(${expect ?? "not-requested"})=${target}`,
  );
}

function buildReconciliationReport(registry, pageMap, expect, nonXRows, rowCount) {
  const registryStatus = reconciliationLabel(registry?.reconciliation?.status);
  const pageMapStatus = reconciliationLabel(pageMap?.reconciliation?.status);
  const { countChecks, unresolvedChecks } = countChecksState(pageMap);
  let targetMet = null;
  let targetReason = null;
  if (expect !== null) {
    targetMet = registryStatus === "RECONCILED" && nonXRows === expect;
    if (!targetMet) {
      targetReason =
        registryStatus !== "RECONCILED"
          ? `reconciliation.status is ${registryStatus}; --expect ${expect} requires RECONCILED`
          : `non-X row count is ${nonXRows}, expected ${expect}`;
    }
  }
  const structuralErrorCount = errors.length - targetErrors.length;
  return {
    schemaVersion: 1,
    kind: "map-reconciliation-report",
    generatedAt: new Date().toISOString(),
    structure: {
      pass: structuralErrorCount === 0,
      errorCount: structuralErrorCount,
      targetErrorCount: targetErrors.length,
      warningCount: warnings.length,
    },
    registry: {
      schemaVersion: registry?.schemaVersion ?? null,
      reconciliation: registryStatus,
      nonXRows,
      xRows: rowCount - nonXRows,
      declaredNonConceptCount: registry?.source?.nonConceptCount ?? null,
    },
    pageMap: {
      schemaVersion: pageMap?.schemaVersion ?? null,
      reconciliation: pageMapStatus,
      countChecks,
      unresolvedChecks,
    },
    targetGate: {
      expect,
      met: targetMet,
      reason: targetReason,
    },
  };
}

function writeReconciliationReport(filePath, report) {
  try {
    fs.writeFileSync(filePath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(`MAP reconciliation report: ${filePath}`);
  } catch (writeError) {
    error(`cannot write reconciliation report ${filePath}: ${writeError.message}`);
  }
}

function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.usageError) {
    console.error("\nERRORS:");
    for (const message of errors) console.error(`  FAIL: ${message}`);
    console.error("\nFAIL: invalid arguments.");
    process.exit(2);
  }
  const { expect } = options;
  const rootDir = options.root === null ? DEFAULT_ROOT : path.resolve(options.root);
  const registryPath = path.join(rootDir, "part-studio-interface-registry.json");
  const needsReviewPath = path.join(rootDir, "part-studio-interface-needs-review.json");
  const pageMapPath = path.join(rootDir, "part-studio-interface-page-map.json");
  const corpusTopicsPath =
    options.corpus === null ? DEFAULT_CORPUS_TOPICS : path.resolve(options.corpus);

  console.log("Part Studio interface registry validator (target catalogue)");
  console.log(`Registry: ${path.relative(process.cwd(), registryPath)}`);

  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
  } catch (parseError) {
    console.error(`FAIL: cannot parse registry JSON: ${parseError.message}`);
    process.exit(1);
  }

  let needsReview;
  try {
    needsReview = JSON.parse(fs.readFileSync(needsReviewPath, "utf8"));
  } catch (parseError) {
    console.error(`FAIL: cannot parse needs-review JSON: ${parseError.message}`);
    process.exit(1);
  }

  let pageMap;
  try {
    pageMap = JSON.parse(fs.readFileSync(pageMapPath, "utf8"));
  } catch (parseError) {
    console.error(`FAIL: cannot parse page map JSON: ${parseError.message}`);
    process.exit(1);
  }

  if (!isPlainObject(registry)) {
    console.error("FAIL: registry root must be an object");
    process.exit(1);
  }
  refuseUnsupportedSchemaVersion(
    registry.schemaVersion,
    "registry",
    SUPPORTED_REGISTRY_SCHEMA_VERSION,
    registryPath,
  );
  if (!isPlainObject(pageMap)) {
    console.error("FAIL: page map root must be an object");
    process.exit(1);
  }
  refuseUnsupportedSchemaVersion(
    pageMap.schemaVersion,
    "page map",
    SUPPORTED_PAGE_MAP_SCHEMA_VERSION,
    pageMapPath,
  );
  checkAllowedKeys(
    registry,
    new Set(["schemaVersion", "registryVersion", "source", "reconciliation", "interfaces"]),
    "registry",
  );
  if (registry.schemaVersion !== 1) error(`schemaVersion must be 1 (got ${registry.schemaVersion})`);
  if (registry.registryVersion !== undefined) {
    if (!isNonEmptyString(registry.registryVersion)) {
      error("registryVersion must be a non-empty string when present");
    } else if (!REGISTRY_VERSION_PATTERN.test(registry.registryVersion)) {
      error("registryVersion must be a SemVer string (MAJOR.MINOR.PATCH[-prerelease][+build])");
    }
  } else {
    warn("registryVersion is absent; the Feature Manifest generator requires it (ADR-MAP-20 §5.3)");
  }
  validateSource(registry.source);
  validateReconciliation(registry.reconciliation);

  if (!Array.isArray(registry.interfaces)) {
    error("interfaces must be an array");
  } else {
    const seenIds = new Set();
    registry.interfaces.forEach((row, index) => validateRow(row, index, seenIds));
  }

  if (errors.length === 0) {
    validatedNeedsReview(needsReview, registry.interfaces);
  }

  validatePageMap(pageMap, registry, corpusTopicsPath);

  const rows = Array.isArray(registry.interfaces) ? registry.interfaces : [];
  if (rows.length === 0) error("interfaces must contain at least one row");
  const nonXRows = rows.filter((row) => row.family !== "X");
  const xRows = rows.filter((row) => row.family === "X");
  const familyCounts = Object.fromEntries(
    FAMILIES.map((family) => [family, rows.filter((row) => row.family === family).length]),
  );
  const evidenceCounts = Object.fromEntries(
    EVIDENCE_STATUSES.map((status) => [status, rows.filter((row) => row.evidenceStatus === status).length]),
  );
  const nonXEvidenceCounts = Object.fromEntries(
    EVIDENCE_STATUSES.map((status) => [
      status,
      nonXRows.filter((row) => row.evidenceStatus === status).length,
    ]),
  );
  const availabilityCounts = Object.fromEntries(
    AVAILABILITY.map((place) => [place, nonXRows.filter((row) => row.availability.includes(place)).length]),
  );
  const familySum = FAMILIES.reduce((sum, family) => sum + familyCounts[family], 0);
  if (familySum !== rows.length) {
    error(`family counts sum to ${familySum} but the interfaces array has ${rows.length} rows`);
  }

  console.log(`Total rows: ${rows.length}`);
  console.log(`Non-X rows: ${nonXRows.length} (declared source.nonConceptCount: ${registry.source?.nonConceptCount})`);
  console.log(`Family X rows: ${xRows.length}`);
  console.log(`Family counts (all rows): ${FAMILIES.map((family) => `${family}=${familyCounts[family]}`).join(", ")}`);
  console.log(`Evidence status (all rows): ${EVIDENCE_STATUSES.map((status) => `${status}=${evidenceCounts[status]}`).join(", ")}`);
  console.log(`Evidence status (non-X): ${EVIDENCE_STATUSES.map((status) => `${status}=${nonXEvidenceCounts[status]}`).join(", ")}`);
  console.log(`Availability (non-X, row may appear in >1): ${AVAILABILITY.map((place) => `${place}=${availabilityCounts[place]}`).join(", ")}`);
  console.log(`Reconciliation: ${registry.reconciliation?.status}`);
  console.log(`Dedup rules: ${Array.isArray(registry.reconciliation?.dedupRules) ? registry.reconciliation.dedupRules.length : 0}`);

  const declared = registry.source?.nonConceptCount;
  if (Number.isInteger(declared) && declared !== nonXRows.length) {
    const message = `non-X row count ${nonXRows.length} differs from declared source.nonConceptCount ${declared}`;
    if (expect !== null) error(message);
    else if (registry.reconciliation?.status === "reconciled") error(message);
    else warn(`${message}; reconciliation.status is "${registry.reconciliation?.status}", so this is reported honestly rather than forced.`);
  }
  if (expect !== null) {
    if (nonXRows.length !== expect) {
      targetError(`--expect ${expect}: non-X row count is ${nonXRows.length}`);
    }
    if (registry.reconciliation?.status !== "reconciled") {
      targetError(`--expect ${expect}: reconciliation.status must be "reconciled" before CI asserts the target count`);
    }
    if (expect !== 122) {
      warn(`--expect ${expect} differs from the schema target 122`);
    }
  }
  if (registry.reconciliation?.status === "reconciled") {
    if (nonXRows.length !== 122) {
      error(`reconciliation.status is reconciled but non-X row count is ${nonXRows.length}, not 122`);
    }
    if (xRows.length !== 4) {
      warn(`reconciliation.status is reconciled but family X row count is ${xRows.length} (expected 4 metadata rows for this file)`);
    }
  }

  printReconciliationStatus(registry, pageMap, expect, nonXRows.length);
  if (options.reportOut !== null) {
    writeReconciliationReport(
      path.resolve(options.reportOut),
      buildReconciliationReport(registry, pageMap, expect, nonXRows.length, rows.length),
    );
  }

  if (warnings.length > 0) {
    console.log("\nWARNINGS:");
    for (const message of warnings) console.log(`  WARN: ${message}`);
  }
  if (errors.length > 0) {
    console.error("\nERRORS:");
    for (const message of errors) console.error(`  FAIL: ${message}`);
    const structuralErrorCount = errors.length - targetErrors.length;
    console.error(
      `\nFAIL: ${errors.length} error(s) (${structuralErrorCount} structural, ` +
        `${targetErrors.length} target gate); ${warnings.length} warning(s).`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `\nPASS: registry is structurally valid; ${nonXRows.length} non-X + ${xRows.length} X rows; reconciliation=${registry.reconciliation?.status}.`,
  );
  if (registry.reconciliation?.status !== "reconciled") {
    console.log("Note: reconciliation is not closed; default run reports the honest count without forcing 122.");
  }
  process.exitCode = 0;
}

main();
