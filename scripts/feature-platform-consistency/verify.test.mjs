/**
 * S5-06 feature-platform consistency tests.
 *
 *   node --test scripts/feature-platform-consistency/verify.test.mjs
 *
 * No network. Pure core tests use the real repository inputs as a base and
 * deep-clone/mutate them in memory; CLI tests copy the required public inputs
 * into a temp root and write a freshly generated capability ledger there. The
 * checkout is never modified.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
  buildFeatureManifestSet,
  MANIFEST_MODE_SHADOW,
} from "../feature-manifest/core.mjs";
import {
  REPO_ROOT,
  buildArtifact,
  loadArtifact,
  loadInputs,
  readJson,
} from "../feature-manifest/io.mjs";
import {
  buildLedger,
  renderMarkdown as renderLedgerMarkdown,
} from "../parity/lib/capability-ledger.mjs";
import { evaluateFeaturePlatformConsistency } from "./core.mjs";

const LEDGER_PATH = "docs/parity/capability-ledger.json";
const LEDGER_MD_PATH = "docs/parity/CAPABILITY-LEDGER.md";
const CLI = join(REPO_ROOT, "scripts", "verify-feature-platform-consistency.mjs");

const REAL = (() => {
  const inputs = loadInputs(REPO_ROOT);
  const generated = buildArtifact(inputs);
  return {
    inputs,
    generatedSet: generated.set,
    manifest: loadArtifact(REPO_ROOT),
    ledger: readJson(REPO_ROOT, LEDGER_PATH),
  };
})();

const FIXTURE_FILES = [
  "docs/parity/part-studio-interface-registry.json",
  "docs/parity/feature-manifest-overlay.json",
  "docs/parity/part-studio-interface-needs-review.json",
  "docs/parity/capability-overrides.json",
  "docs/architecture/contract-freeze.json",
  "luban-cad/packages/shared/package.json",
  "luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts",
  "luban-cad/packages/shared/src/generated/feature-manifest.json",
  "luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts",
];

function clone(value) {
  return structuredClone(value);
}

function baseState(overrides = {}) {
  return {
    manifest: clone(REAL.manifest),
    generatedSet: REAL.generatedSet,
    registry: clone(REAL.inputs.registry),
    overlay: clone(REAL.inputs.overlay),
    needsReview: clone(REAL.inputs.needsReview),
    ledger: clone(REAL.ledger),
    ledgerFreshnessErrors: [],
    anchors: { interfaceVersion: REAL.inputs.interfaceVersion },
    sharedPackageVersion: REAL.inputs.sharedPackageVersion,
    ledgerMarkdown: undefined,
    uiFormModelConsumerCount: undefined,
    renderLedgerMarkdown,
    ...overrides,
  };
}

function evaluate(overrides = {}) {
  return evaluateFeaturePlatformConsistency(baseState(overrides));
}

function codes(report) {
  return new Set(report.findings.map((finding) => finding.code));
}

function finding(report, code) {
  return report.findings.find((item) => item.code === code);
}

function entryOf(manifest, type) {
  return manifest.entries.find((entry) => entry.type === type);
}

function recount(ledger) {
  const byStatus = {};
  for (const row of ledger.rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  }
  ledger.counts = {
    total: ledger.rows.length,
    byStatus: Object.fromEntries(
      Object.entries(byStatus).sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    ),
  };
  const countPrefix = (prefix) =>
    ledger.rows.filter((row) => row.id.startsWith(prefix)).length;
  ledger.sources.featureTypes = countPrefix("feature.");
  ledger.sources.constraintKinds = countPrefix("constraint.");
  ledger.sources.entityKinds = countPrefix("entity.");
  ledger.sources.uiCapabilities = countPrefix("ui.");
  return ledger;
}

function copyInto(root, relativePath) {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(REPO_ROOT, relativePath), target);
}

function createFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "feature-consistency-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const relativePath of FIXTURE_FILES) copyInto(root, relativePath);
  const ledger = buildLedger(root);
  writeFileSync(join(root, LEDGER_PATH), `${JSON.stringify(ledger, null, 2)}\n`);
  writeFileSync(join(root, LEDGER_MD_PATH), renderLedgerMarkdown(ledger));
  return root;
}

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
}

// =============================================================================
// Pure core
// =============================================================================

test("baseline real repository has no cross-consistency errors", () => {
  const report = evaluate();
  assert.equal(report.status, "pass");
  assert.equal(report.counts.error, 0);
  assert.ok(codes(report).has("ledger.legal-partial"));
  assert.equal(report.summary.manifest.entryCount, 21);
  assert.equal(report.summary.manifest.mode, "shadow");
  assert.equal(report.summary.manifest.frozenCount, 0);
  assert.equal(report.summary.ledger.featureRowCount, 22);
  assert.ok(
    finding(report, "ledger.legal-planned")?.details.ids.includes(
      "feature.twistExtrude",
    ),
  );
  assert.equal(report.summary.registry.nonXRows, 122);
  assert.equal(report.summary.registry.xRows, 4);
  assert.equal(report.summary.drift, false);
  assert.equal(report.summary.fakeFull, false);
  assert.equal(report.summary.orphans, false);
});

test("overlay drift is reported against the generated projection", () => {
  const overlay = clone(REAL.inputs.overlay);
  overlay.types.extrude.toolSpec.iconKey = "icon.extrude.tampered";
  const { set } = buildFeatureManifestSet({
    registry: clone(REAL.inputs.registry),
    overlay,
    needsReview: clone(REAL.inputs.needsReview),
    interfaceVersion: REAL.inputs.interfaceVersion,
    sharedPackageVersion: REAL.inputs.sharedPackageVersion,
    mode: MANIFEST_MODE_SHADOW,
  });
  const report = evaluate({ overlay, generatedSet: set });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("manifest.drift"));
  const drifted = finding(report, "manifest.entry-drift");
  assert.ok(drifted);
  assert.match(drifted.path, /extrude/);
  assert.equal(report.summary.drift, true);
});

test("tampered artifact entry is drift, not a silent pass", () => {
  const manifest = clone(REAL.manifest);
  entryOf(manifest, "extrude").toolSpec.commandId = "extrudeTampered";
  const report = evaluate({ manifest });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("manifest.drift"));
  assert.ok(codes(report).has("manifest.header-hash-mismatch"));
  assert.equal(report.summary.drift, true);
});

test("orphan manifest type without a ledger row is an error", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows = ledger.rows.filter((row) => row.id !== "feature.extrude");
  recount(ledger);
  const report = evaluate({ ledger });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("ledger.missing-feature-row"));
  assert.equal(report.summary.orphans, true);
});

test("orphan feature ledger row without a manifest type is an error", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows.push({
    id: "feature.orphanDemo",
    family: "feature",
    onshapeEntry: "orphanDemo",
    status: "partial",
    scopeNote: "fixture",
    missing: ["fixture"],
    contractRef: null,
    uiRef: null,
    backendRef: null,
    kernelRef: null,
    evidence: [],
    wave: "W3",
    owner: "fixture",
    lastUpdated: null,
  });
  recount(ledger);
  const report = evaluate({ ledger });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("ledger.orphan-feature-row"));
  assert.equal(report.summary.orphans, true);
});

test("contract-only feature ledger row without a manifest entry is legal", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows.push({
    id: "feature.contractOnlyDemo",
    family: "feature",
    onshapeEntry: "contractOnlyDemo",
    status: "planned",
    scopeNote: "fixture: contract landed, product/manifest wiring pending",
    missing: ["fixture"],
    contractRef: null,
    uiRef: null,
    backendRef: null,
    kernelRef: null,
    evidence: [],
    wave: "W5",
    owner: "fixture",
    lastUpdated: null,
  });
  recount(ledger);
  const report = evaluate({ ledger });
  assert.ok(!codes(report).has("ledger.orphan-feature-row"));
  assert.equal(report.summary.orphans, false);
  const legal = finding(report, "ledger.legal-planned");
  assert.ok(legal);
  assert.ok(legal.details.ids.includes("feature.contractOnlyDemo"));
});

test("fake full: an explicit full claim cannot sit on a partial ledger row", () => {
  const manifest = clone(REAL.manifest);
  entryOf(manifest, "extrude").claimedStatus = "full";
  const report = evaluate({ manifest });
  assert.equal(report.status, "fail");
  const fakeFull = finding(report, "manifest.fake-full");
  assert.ok(fakeFull);
  assert.match(fakeFull.message, /partial/);
  assert.equal(report.summary.fakeFull, true);
});

test("an executable manifest type cannot map to a gated ledger row", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows.find((row) => row.id === "feature.draft").status = "gated";
  recount(ledger);
  const report = evaluate({ ledger });
  assert.equal(report.status, "fail");
  const mismatch = finding(report, "manifest.executable-ledger-mismatch");
  assert.ok(mismatch);
  assert.match(mismatch.path, /draft/);
});

test("unknown/non-executable ledger state (e.g. not-collected) is an error", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows.find((row) => row.id === "feature.extrude").status = "not-collected";
  recount(ledger);
  const report = evaluate({ ledger });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("ledger.status"));
  assert.ok(codes(report).has("manifest.executable-ledger-mismatch"));
});

test("legal gated/excluded/blocked rows are info, not data errors", () => {
  const ledger = clone(REAL.ledger);
  ledger.rows.push({
    id: "sketch.excludedDemo",
    family: "sketch",
    onshapeEntry: "excludedDemo",
    status: "excluded",
    scopeNote: "fixture: explicit scope-out",
    missing: [],
    contractRef: null,
    uiRef: null,
    backendRef: null,
    kernelRef: null,
    evidence: [],
    wave: "W4",
    owner: "fixture",
    lastUpdated: null,
  });
  recount(ledger);
  const report = evaluate({ ledger });
  assert.equal(report.counts.error, 0);
  assert.equal(report.status, "pass");
  const excluded = finding(report, "ledger.legal-excluded");
  assert.ok(excluded);
  assert.equal(excluded.severity, "info");
  assert.deepEqual(excluded.details.status, "excluded");
  assert.ok(codes(report).has("ledger.legal-gated"));
  assert.ok(codes(report).has("ledger.legal-blocked-kernel"));
  assert.ok(codes(report).has("ledger.legal-blocked-license"));
  assert.ok(codes(report).has("ledger.legal-blocked-design"));
});

test("duplicate ledger ids and duplicate manifest entry types are errors", () => {
  const ledger = clone(REAL.ledger);
  const row = ledger.rows.find((item) => item.id === "ui.extrude");
  ledger.rows.push(clone(row));
  recount(ledger);
  const manifest = clone(REAL.manifest);
  manifest.entries.push(clone(manifest.entries[0]));
  const report = evaluate({ ledger, manifest });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("ledger.duplicate-id"));
  assert.ok(codes(report).has("manifest.duplicate-entry-type"));
  assert.equal(report.summary.duplicates, true);
});

test("missing version/hash/count fields are explicit errors", () => {
  const manifest = clone(REAL.manifest);
  delete manifest._generated.manifestHash;
  const ledger = clone(REAL.ledger);
  delete ledger.sourceHash;
  delete ledger.counts;
  const report = evaluate({ manifest, ledger });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("manifest.header-hash-missing"));
  assert.ok(codes(report).has("ledger.source-hash"));
  assert.ok(codes(report).has("ledger.counts"));
});

test("ledger freshness errors surface as ledger.stale", () => {
  const report = evaluate({
    ledgerFreshnessErrors: ["sourceHash mismatch fixture"],
  });
  assert.equal(report.status, "fail");
  const stale = finding(report, "ledger.stale");
  assert.ok(stale);
  assert.equal(stale.severity, "error");
  assert.equal(report.summary.ledger.stale, true);
});

test("ledger markdown drift is a warning, not an error", () => {
  const report = evaluate({ ledgerMarkdown: "stale markdown fixture\n" });
  assert.equal(report.counts.error, 0);
  assert.equal(report.status, "pass");
  const markdown = finding(report, "ledger.markdown-stale");
  assert.ok(markdown);
  assert.equal(markdown.severity, "warning");
});

test("missing UI form model consumer is an info finding", () => {
  const report = evaluate({ uiFormModelConsumerCount: 0 });
  assert.equal(report.counts.error, 0);
  const unconsumed = finding(report, "ui.form-model-unconsumed");
  assert.ok(unconsumed);
  assert.equal(unconsumed.severity, "info");
});

test("manifest paramsSchema additions that are not in the registry are errors", () => {
  const manifest = clone(REAL.manifest);
  entryOf(manifest, "extrude").paramsSchema.properties.ghostParam = {
    type: "number",
  };
  const report = evaluate({ manifest });
  assert.equal(report.status, "fail");
  const drift = finding(report, "manifest.params-schema-drift");
  assert.ok(drift);
  assert.deepEqual(drift.details.extra, ["ghostParam"]);
});

test("registry semantic drift is caught by the stored contract hashes", () => {
  const registry = clone(REAL.inputs.registry);
  const row = registry.interfaces.find(
    (item) => item.interfaceId === "PartStudio/extrude",
  );
  row.fieldMetadata[0].name = "tamperedFieldName";
  const report = evaluate({ registry });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("registry.invalid"));
  assert.ok(codes(report).has("registry.contract-hash-mismatch"));
});

test("manifest entry cannot reference an X-family registry row", () => {
  const manifest = clone(REAL.manifest);
  entryOf(manifest, "extrude").source.interfaceIds = ["PartStudio/variable"];
  const report = evaluate({ manifest });
  assert.equal(report.status, "fail");
  assert.ok(codes(report).has("registry.x-family-interface"));
});

test("finding order is deterministic (severity, path, code, message)", () => {
  const report = evaluate();
  const rank = { error: 0, warning: 1, info: 2 };
  const copy = [...report.findings];
  copy.sort(
    (left, right) =>
      rank[left.severity] - rank[right.severity] ||
      (left.path < right.path ? -1 : left.path > right.path ? 1 : 0) ||
      (left.code < right.code ? -1 : left.code > right.code ? 1 : 0) ||
      (left.message < right.message ? -1 : left.message > right.message ? 1 : 0),
  );
  assert.deepEqual(report.findings, copy);
});

// =============================================================================
// CLI (temp fixture root; the checkout is not modified)
// =============================================================================

test("CLI passes on a fresh temp fixture and is byte-deterministic", (t) => {
  const root = createFixture(t);
  const first = runCli(["--root", root, "--json"]);
  const second = runCli(["--root", root, "--json"]);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(first.stdout, second.stdout);
  const report = JSON.parse(first.stdout);
  assert.equal(report.kind, "feature-platform-consistency");
  assert.equal(report.status, "pass");
  assert.equal(report.counts.error, 0);
  assert.ok(
    report.findings.some((item) => item.code === "ui.form-model-unconsumed"),
  );
  assert.ok(!report.summary.ledger.stale);
});

test("CLI exits 1 when the checked-in artifact drifts", (t) => {
  const root = createFixture(t);
  const artifactPath = join(
    root,
    "luban-cad/packages/shared/src/generated/feature-manifest.json",
  );
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  artifact.entries[0].toolSpec.commandId = "tamperedCliCommand";
  writeFileSync(artifactPath, `${JSON.stringify(artifact, null, 2)}\n`);
  const result = runCli(["--root", root, "--json"]);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "fail");
  assert.ok(report.findings.some((item) => item.code === "manifest.drift"));
});

test("CLI exits 2 when a required generator input is missing", (t) => {
  const root = createFixture(t);
  unlinkSync(join(root, "docs/architecture/contract-freeze.json"));
  const result = runCli(["--root", root, "--json"]);
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "configuration-error");
  assert.equal(report.error.code, "manifest/io");
});
