/**
 * Shared deterministic runner core for MAP reference slices (tooling only,
 * not product code and not product evidence).
 *
 * Four suites added by A-06a (eval-separation/command/history/outputs) share
 * the same execution contract:
 * - load one skeleton fixture and require exact case-ID coverage;
 * - execute every fixture case exactly once against a synthetic reference
 *   model, with real behavioral checks and no fixture rewriting;
 * - compare the observed outcome with the fixture expectedOutcome;
 * - run explicit invariant assertion groups beyond the fixture outcomes;
 * - support --json and exit non-zero on any case/invariant/coverage failure.
 *
 * There are no timers, randomness, network calls, npm dependencies, or live
 * services in this file.
 */
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const HARNESS_ROOT = join(here, "..");

export const ALLOWED_OUTCOMES = Object.freeze(["exact-target", "fail-closed", "unsupported"]);
const ALLOWED_OUTCOME_SET = new Set(ALLOWED_OUTCOMES);
export const REQUIRED_CASE_FIELDS = Object.freeze([
  "id",
  "kind",
  "given",
  "when",
  "then",
  "expectedOutcome",
  "negative",
  "status",
]);

export class CheckFailure extends Error {}

export class CheckContext {
  constructor(label) {
    this.label = label;
    this.checks = 0;
    this.notes = [];
  }

  check(label, condition, detail) {
    this.checks += 1;
    if (!condition) {
      throw new CheckFailure(detail ? `${label}: ${detail}` : label);
    }
  }

  equal(label, actual, expected) {
    this.check(
      label,
      Object.is(actual, expected),
      `expected ${formatValue(expected)}, got ${formatValue(actual)}`,
    );
  }

  deepEqual(label, actual, expected) {
    const actualJson = JSON.stringify(actual);
    const expectedJson = JSON.stringify(expected);
    this.check(label, actualJson === expectedJson, `expected ${expectedJson}, got ${actualJson}`);
  }

  note(message) {
    this.notes.push(message);
  }
}

function formatValue(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === undefined) return "undefined";
  return JSON.stringify(value);
}

export function readJson(relativePath) {
  return JSON.parse(readFileSync(join(HARNESS_ROOT, relativePath), "utf8"));
}

function errorMessage(error) {
  return error instanceof CheckFailure
    ? error.message
    : `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
}

export function runCase(meta, handler) {
  const ctx = new CheckContext(meta.id);
  let observedOutcome = null;
  let status = "fail";
  let message = null;
  try {
    observedOutcome = handler(ctx, meta);
    ctx.check(
      "handler returned an allowed outcome",
      ALLOWED_OUTCOME_SET.has(observedOutcome),
      String(observedOutcome),
    );
    ctx.check(
      "observed outcome matches fixture expectedOutcome",
      observedOutcome === meta.expectedOutcome,
      `expected ${meta.expectedOutcome}, observed ${observedOutcome}`,
    );
    if (meta.negative === true) {
      ctx.check(
        "negative case never reports exact-target as the observed outcome",
        observedOutcome !== "exact-target",
        String(observedOutcome),
      );
    }
    status = "pass";
  } catch (error) {
    message = errorMessage(error);
  }
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    observedOutcome,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

export function runInvariant(definition, caseResults) {
  const ctx = new CheckContext(definition.id);
  let status = "pass";
  let message = null;
  try {
    definition.run(ctx, caseResults);
    if (ctx.checks === 0) {
      status = "fail";
      message = "invariant executed zero assertions";
    }
  } catch (error) {
    status = "fail";
    message = errorMessage(error);
  }
  return {
    id: definition.id,
    statement: definition.statement,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

function fixtureSanity({ fixture, expectedSuite, invariantAnchor, requiredHarnessPath }) {
  const cases = Array.isArray(fixture?.cases) ? fixture.cases : [];
  const ids = cases.map((entry) => entry?.id);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  const fieldErrors = [];
  for (const [index, entry] of cases.entries()) {
    const label = `${expectedSuite}/${entry?.id ?? `<case-${index}>`}`;
    for (const key of REQUIRED_CASE_FIELDS) {
      if (entry?.[key] === undefined || entry?.[key] === null || entry?.[key] === "") {
        fieldErrors.push(`${label}: missing field ${key}`);
      }
    }
    if (typeof entry?.id === "string" && entry.id.length > 0) {
      // collected above
    } else {
      fieldErrors.push(`${label}: id must be a non-empty string`);
    }
    if (entry?.negative !== undefined && typeof entry?.negative !== "boolean") {
      fieldErrors.push(`${label}: negative must be boolean`);
    }
    if (!ALLOWED_OUTCOME_SET.has(entry?.expectedOutcome)) {
      fieldErrors.push(`${label}: illegal expectedOutcome ${String(entry?.expectedOutcome)}`);
    }
    if (entry?.status !== "skeleton") {
      fieldErrors.push(`${label}: case status must be skeleton`);
    }
  }

  return {
    suite: fixture?.suite === expectedSuite,
    schemaVersion: fixture?.schemaVersion === 1,
    fixtureStatusSkeleton: fixture?.status === "skeleton",
    casesArray: Array.isArray(fixture?.cases),
    casesNonEmpty: cases.length > 0,
    allCaseStatusesSkeleton: cases.every((entry) => entry?.status === "skeleton"),
    noDuplicateCaseIds: duplicateIds.length === 0,
    noFieldErrors: fieldErrors.length === 0,
    invariantAnchorPresent: invariantAnchor !== undefined,
    invariantAnchorNotRun: invariantAnchor?.status === "not-run",
    invariantAnchorHarnessPath: invariantAnchor?.harnessPath === requiredHarnessPath,
    fieldErrors,
    duplicateIds,
  };
}

function printFixtureSanityFailures(sanity) {
  const failed = Object.entries(sanity)
    .filter(([key, value]) => key !== "fieldErrors" && key !== "duplicateIds" && value !== true)
    .map(([key]) => key);
  if (failed.length > 0) console.log(`FAIL fixture-sanity: ${failed.join(", ")}`);
  for (const error of sanity.fieldErrors) console.log(`  - ${error}`);
  if (sanity.duplicateIds.length > 0) console.log(`  - duplicate fixture ids: ${sanity.duplicateIds.join(",")}`);
}

/**
 * Execute one suite fixture against its synthetic reference scenarios.
 *
 * options:
 * - suite: corpus suite id
 * - invariantId: MAP-Ixx anchor in invariants.json
 * - fixtureRelative: path under scripts/map-harness (e.g. corpus/command/...)
 * - scenarios: { [caseId]: (ctx, meta) => observedOutcome }
 * - invariants: [{ id, statement, run(ctx, caseResults) }]
 * - title: human-readable header line
 */
export function executeSuite(options) {
  const { suite, invariantId, fixtureRelative, scenarios, invariants, title } = options;
  const jsonMode = process.argv.includes("--json");
  const fixtureDisplay = `scripts/map-harness/${relative(HARNESS_ROOT, join(HARNESS_ROOT, fixtureRelative)).split(/[\\/]/).join("/")}`;

  let fixture;
  let invariantMap;
  try {
    fixture = readJson(fixtureRelative);
    invariantMap = readJson("invariants.json");
  } catch (error) {
    console.error(`MAP ${suite} harness setup failure: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const invariantAnchor = Array.isArray(invariantMap.invariants)
    ? invariantMap.invariants.find((entry) => entry.id === invariantId)
    : undefined;
  const requiredHarnessPath = `scripts/map-harness/corpus/${suite}`;
  const sanity = fixtureSanity({
    fixture,
    expectedSuite: suite,
    invariantAnchor,
    requiredHarnessPath,
  });
  const fixtureOk = Object.entries(sanity)
    .filter(([key]) => key !== "fieldErrors" && key !== "duplicateIds")
    .every(([, value]) => value === true)
    && sanity.fieldErrors.length === 0;

  const fixtureCases = Array.isArray(fixture?.cases) ? fixture.cases : [];
  const fixtureIds = fixtureCases.map((entry) => entry.id);
  const fixtureIdSet = new Set(fixtureIds);
  const handlerIds = Object.keys(scenarios);
  const handlerIdSet = new Set(handlerIds);
  const duplicateFixtureIds = [...new Set(fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index))];
  const missing = [...fixtureIdSet].filter((id) => !handlerIdSet.has(id));
  const extra = handlerIds.filter((id) => !fixtureIdSet.has(id));

  const executionCounts = new Map();
  const caseResults = [];
  for (const meta of fixtureCases) {
    const handler = scenarios[meta.id];
    if (typeof handler !== "function") {
      caseResults.push({
        id: meta.id,
        kind: meta.kind,
        negative: meta.negative,
        expectedOutcome: meta.expectedOutcome,
        observedOutcome: null,
        status: "fail",
        checks: 0,
        notes: [],
        message: "no scenario handler is mapped for this fixture ID",
      });
      continue;
    }
    executionCounts.set(meta.id, (executionCounts.get(meta.id) ?? 0) + 1);
    caseResults.push(runCase(meta, handler));
  }
  const executedExactlyOnce = fixtureCases.length > 0
    && fixtureCases.every((meta) => executionCounts.get(meta.id) === 1)
    && executionCounts.size === fixtureIdSet.size;

  const coverage = {
    fixtureCases: fixtureIds.length,
    mappedHandlers: handlerIds.length,
    missing,
    extra,
    duplicateFixtureIds,
    executedExactlyOnce,
    fixtureSanity: {
      suite: sanity.suite,
      schemaVersion: sanity.schemaVersion,
      fixtureStatusSkeleton: sanity.fixtureStatusSkeleton,
      casesArray: sanity.casesArray,
      casesNonEmpty: sanity.casesNonEmpty,
      allCaseStatusesSkeleton: sanity.allCaseStatusesSkeleton,
      noDuplicateCaseIds: sanity.noDuplicateCaseIds,
      noFieldErrors: sanity.noFieldErrors,
      invariantAnchorPresent: sanity.invariantAnchorPresent,
      invariantAnchorNotRun: sanity.invariantAnchorNotRun,
      invariantAnchorHarnessPath: sanity.invariantAnchorHarnessPath,
    },
    ok: missing.length === 0
      && extra.length === 0
      && duplicateFixtureIds.length === 0
      && executedExactlyOnce
      && fixtureOk,
  };

  const invariantResults = invariants.map((definition) => runInvariant(definition, caseResults));
  const invariantCheckCount = invariantResults.reduce((total, result) => total + result.checks, 0);

  const casePass = caseResults.filter((result) => result.status === "pass").length;
  const caseFail = caseResults.length - casePass;
  const invariantPass = invariantResults.filter((result) => result.status === "pass").length;
  const invariantFail = invariantResults.length - invariantPass;
  const allPass = coverage.ok && caseFail === 0 && invariantFail === 0;

  const summary = {
    fixture: fixtureDisplay,
    fixtureStatus: fixture?.status ?? null,
    execution: "synthetic-reference-model",
    productEvidence: false,
    cases: { total: caseResults.length, pass: casePass, fail: caseFail },
    invariants: {
      groups: invariantResults.length,
      pass: invariantPass,
      fail: invariantFail,
      assertions: invariantCheckCount,
    },
    coverage: coverage.ok ? "pass" : "fail",
    result: allPass ? "pass" : "fail",
  };

  if (jsonMode) {
    process.stdout.write(`${JSON.stringify({
      suite,
      invariantAnchor: invariantAnchor ?? null,
      fixture: fixtureDisplay,
      synthetic: true,
      productEvidence: false,
      coverage,
      cases: caseResults,
      invariants: invariantResults,
      summary,
    }, null, 2)}\n`);
    process.exitCode = allPass ? 0 : 1;
    return;
  }

  console.log(title);
  console.log(
    `Fixture: ${fixtureDisplay} (suite=${fixture?.suite}, status=${fixture?.status}, `
    + `${fixtureCases.length} cases, ${fixtureCases.filter((meta) => meta.negative === true).length} negative)`,
  );
  if (invariantAnchor) {
    console.log(`Invariant anchor: ${invariantAnchor.id} - ${invariantAnchor.statement} (status=${invariantAnchor.status}; unchanged)`);
  }
  console.log(
    `Case-ID coverage: fixture=${coverage.fixtureCases}, handlers=${coverage.mappedHandlers}, `
    + `missing=${missing.length}, extra=${extra.length}, duplicates=${duplicateFixtureIds.length}, `
    + `each-executed-once=${executedExactlyOnce}`,
  );
  if (!fixtureOk) printFixtureSanityFailures(sanity);
  if (!coverage.ok) {
    console.log(
      `FAIL case-id-coverage: ${JSON.stringify({ missing, extra, duplicateFixtureIds, executedExactlyOnce })}`,
    );
  }
  console.log("");

  for (const result of caseResults) {
    const outcomePart = result.observedOutcome === null
      ? `expected=${result.expectedOutcome} observed=<none>`
      : `expected=${result.expectedOutcome} observed=${result.observedOutcome}`;
    if (result.status === "pass") {
      console.log(`PASS ${result.id} [${outcomePart}] checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} [${outcomePart}] checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log(`Invariant assertions (${invariantId}):`);
  for (const result of invariantResults) {
    if (result.status === "pass") {
      console.log(`PASS ${result.id} - ${result.statement} checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} - ${result.statement} checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log(`Cases: ${casePass}/${caseResults.length} pass, ${caseFail} fail.`);
  console.log(
    `Invariants: ${invariantPass}/${invariantResults.length} groups pass, ${invariantFail} fail; `
    + `${invariantCheckCount} assertions executed.`,
  );
  console.log(`Coverage: ${coverage.ok ? "PASS" : "FAIL"}.`);
  console.log(`Result: ${allPass ? "PASS" : "FAIL"}`);
  console.log("Scope: synthetic reference model only; not product evidence, not a Gate result.");

  process.exitCode = allPass ? 0 : 1;
}
