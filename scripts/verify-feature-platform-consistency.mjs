#!/usr/bin/env node
/**
 * S5-06 cross-consistency verification: feature manifest / capability ledger /
 * curated interface registry / manifest form model.
 *
 * This is a public, offline, deterministic, read-only verifier. It:
 *   - regenerates the Feature Manifest projection with the existing generator
 *     core (`scripts/feature-manifest/*`) and compares it with the checked-in
 *     artifact (`scripts/generate-feature-manifest.mjs --check` semantics);
 *   - cross-checks manifest types against the generated capability ledger
 *     (existence, status/executable legality, no orphans/duplicates);
 *   - cross-checks manifest entries against the curated interface registry
 *     (interface ids, families, params versions, contract hashes, field/input
 *     grounding, availability, blocked/unreviewed rows);
 *   - detects fake `full`/executable claims and full rows without evidence;
 *   - checks required version/hash fields and count self-consistency;
 *   - reuses `verifyLedger` for ledger freshness and the ledger renderer for
 *     CAPABILITY-LEDGER.md drift;
 *   - reports legal gated/excluded/blocked states as `info`, not data errors.
 *
 * It never writes ledger/registry/manifest/status data, never wires CI, never
 * touches the private backend, and makes no S5-06 completion or Gate claim.
 *
 * Usage:
 *   node scripts/verify-feature-platform-consistency.mjs
 *   node scripts/verify-feature-platform-consistency.mjs --root <dir>
 *   node scripts/verify-feature-platform-consistency.mjs --json
 *
 * Exit codes:
 *   0 = no `error` findings (warnings/info may be present)
 *   1 = at least one cross-consistency data error
 *   2 = usage/input/configuration error (unreadable or invalid generator
 *       inputs; fail closed)
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";

import { ManifestError } from "./feature-manifest/core.mjs";
import {
  PATHS,
  buildArtifact,
  loadArtifact,
  loadInputs,
  readJson,
  resolveRoot,
} from "./feature-manifest/io.mjs";
import {
  evaluateFeaturePlatformConsistency,
  FEATURE_PLATFORM_CONSISTENCY_KIND,
  FEATURE_PLATFORM_CONSISTENCY_SCHEMA_VERSION,
} from "./feature-platform-consistency/core.mjs";
import {
  renderMarkdown as renderLedgerMarkdown,
  verifyLedger,
} from "./parity/lib/capability-ledger.mjs";

const LEDGER_PATH = "docs/parity/capability-ledger.json";
const LEDGER_MARKDOWN_PATH = "docs/parity/CAPABILITY-LEDGER.md";
// The S5-06/S5-08 concern is the product UI form model. Scanning the web host
// only avoids false positives from the shared contract barrel/type exports and
// from the RPC declaration itself.
const UI_SCAN_ROOTS = ["luban-cad/apps/web/src"];
const UI_SCAN_IGNORED_FILES = new Set([
  "luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts",
]);
const UI_SCAN_IGNORED_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".spec.ts",
  ".spec.tsx",
];

function usage() {
  return `Usage: node scripts/verify-feature-platform-consistency.mjs [options]

Options:
  --root <dir>   repository root (default: this checkout)
  --json         machine-readable report
  --help         show this help

Exit codes: 0 = no error findings, 1 = data inconsistency, 2 = input error.
This tool is read-only; it never rewrites the ledger/registry/manifest.
`;
}

function scanUiFormModelConsumers(root) {
  let files = 0;
  let scanned = 0;
  const walk = (absoluteDirectory) => {
    let entries;
    try {
      entries = readdirSync(absoluteDirectory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    )) {
      const absolute = join(absoluteDirectory, entry.name);
      const repositoryRelative = relative(root, absolute).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        walk(absolute);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(".ts") && !entry.name.endsWith(".tsx")) continue;
      if (UI_SCAN_IGNORED_FILES.has(repositoryRelative)) continue;
      if (
        UI_SCAN_IGNORED_SUFFIXES.some((suffix) =>
          repositoryRelative.endsWith(suffix),
        )
      ) {
        continue;
      }
      let source;
      try {
        source = readFileSync(absolute, "utf8");
      } catch {
        continue;
      }
      scanned += 1;
      if (
        source.includes("getFeatureFormModel") ||
        source.includes("FeatureFormModel")
      ) {
        files += 1;
      }
    }
  };
  let found = false;
  for (const relativeRoot of UI_SCAN_ROOTS) {
    const absoluteRoot = join(root, relativeRoot);
    try {
      readdirSync(absoluteRoot);
      found = true;
      walk(absoluteRoot);
    } catch {
      // Missing source tree (e.g. a minimal fixture): skip the signal.
    }
  }
  return found ? { files, scanned } : undefined;
}

function readTextOptional(root, repositoryRelative) {
  try {
    return readFileSync(join(root, repositoryRelative), "utf8");
  } catch {
    return undefined;
  }
}

function loadReport(root, options) {
  const inputs = loadInputs(root);
  const { set: generatedSet } = buildArtifact(inputs);
  const manifest = loadArtifact(root);
  const ledger = readJson(root, LEDGER_PATH);
  const ledgerMarkdown = readTextOptional(root, LEDGER_MARKDOWN_PATH);
  let ledgerFreshnessErrors;
  try {
    ledgerFreshnessErrors = verifyLedger(root);
  } catch (error) {
    ledgerFreshnessErrors = [
      `verifyLedger failed: ${error.message}`,
    ];
  }
  const uiFormModelScan = scanUiFormModelConsumers(root);
  const report = evaluateFeaturePlatformConsistency({
    manifest,
    generatedSet,
    registry: inputs.registry,
    overlay: inputs.overlay,
    needsReview: inputs.needsReview,
    ledger,
    ledgerMarkdown,
    ledgerFreshnessErrors,
    anchors: { interfaceVersion: inputs.interfaceVersion },
    sharedPackageVersion: inputs.sharedPackageVersion,
    uiFormModelConsumerCount: uiFormModelScan?.files,
    renderLedgerMarkdown,
  });
  return {
    schemaVersion: FEATURE_PLATFORM_CONSISTENCY_SCHEMA_VERSION,
    kind: FEATURE_PLATFORM_CONSISTENCY_KIND,
    artifact: PATHS.artifact,
    inputs: {
      ledger: LEDGER_PATH,
      ledgerMarkdown: LEDGER_MARKDOWN_PATH,
      registry: PATHS.registry,
      overlay: PATHS.overlay,
      needsReview: PATHS.needsReview,
    },
    ...report,
    uiFormModelScan: options.scanUi
      ? uiFormModelScan ?? null
      : null,
  };
}

function formatFinding(finding) {
  const lines = [
    `  ${finding.severity.toUpperCase()} [${finding.code}] ${finding.path}`,
    `    ${finding.message}`,
  ];
  if (finding.details !== undefined) {
    let details;
    try {
      details = JSON.stringify(finding.details);
    } catch {
      details = String(finding.details);
    }
    if (details.length > 400) details = `${details.slice(0, 397)}...`;
    lines.push(`    details: ${details}`);
  }
  return lines.join("\n");
}

function formatHuman(report, root) {
  const lines = [];
  lines.push("Feature-platform consistency (S5-06) — manifest / ledger / registry");
  lines.push(`Root: ${root}`);
  lines.push(
    `Manifest: ${report.summary.manifest.present ? "present" : "MISSING"}; ` +
      `${report.summary.manifest.entryCount} entries; ` +
      `mode=${String(report.summary.manifest.mode)}; ` +
      `frozen=${String(report.summary.manifest.frozenCount)}/${String(
        report.summary.manifest.frozenTotal,
      )}`,
  );
  lines.push(
    `Ledger: ${report.summary.ledger.rowCount} rows; ` +
      `${report.summary.ledger.featureRowCount} feature rows; ` +
      `interfaceVersion=${String(report.summary.ledger.interfaceVersion)}; ` +
      `stale=${report.summary.ledger.stale ? "yes" : "no"}`,
  );
  lines.push(
    `Registry: ${report.summary.registry.rowCount} rows ` +
      `(${report.summary.registry.nonXRows} non-X + ${report.summary.registry.xRows} X); ` +
      `version=${String(report.summary.registry.registryVersion)}; ` +
      `reconciliation=${String(report.summary.registry.reconciliation)}`,
  );
  lines.push(
    `Anchors: interface=${String(report.summary.anchors.interfaceVersion)}; ` +
      `shared=${String(report.summary.anchors.sharedPackageVersion)}`,
  );
  lines.push(
    `Claims: executable=${report.summary.claims.executableEntries}; ` +
      `explicitFull=${report.summary.claims.explicitFullClaims}`,
  );
  lines.push(
    `Findings: ${report.counts.error} error(s), ${report.counts.warning} warning(s), ` +
      `${report.counts.info} info finding(s)`,
  );
  if (report.findings.length > 0) {
    lines.push("Findings:");
    for (const finding of report.findings) {
      lines.push(formatFinding(finding));
    }
  }
  lines.push(
    report.status === "pass"
      ? "Result: PASS (no cross-consistency errors; warnings/info may remain)"
      : `Result: FAIL (${report.counts.error} cross-consistency error(s))`,
  );
  lines.push(
    "Note: verification only; this does not complete S5-06, change any status, or move a Gate.",
  );
  return `${lines.join("\n")}\n`;
}

function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        root: { type: "string" },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
      allowPositionals: false,
    }));
  } catch (error) {
    process.stderr.write(`FAIL [consistency/usage] ${error.message}\n`);
    process.stderr.write(usage());
    return 2;
  }
  if (values.help === true) {
    process.stdout.write(usage());
    return 0;
  }
  const root = resolveRoot(values.root);
  let report;
  try {
    report = loadReport(root, { scanUi: true });
  } catch (error) {
    if (error instanceof ManifestError) {
      process.stderr.write(`FAIL [${error.code}] ${error.message}\n`);
      if (error.details !== undefined) {
        process.stderr.write(`${JSON.stringify(error.details, null, 2)}\n`);
      }
    } else {
      process.stderr.write(`FAIL ${error.stack ?? error}\n`);
    }
    if (values.json === true) {
      process.stdout.write(
        `${JSON.stringify(
          {
            schemaVersion: FEATURE_PLATFORM_CONSISTENCY_SCHEMA_VERSION,
            kind: FEATURE_PLATFORM_CONSISTENCY_KIND,
            status: "configuration-error",
            error: {
              code:
                error instanceof ManifestError
                  ? error.code
                  : "consistency/input",
              message: error.message,
            },
          },
          null,
          2,
        )}\n`,
      );
    }
    return 2;
  }

  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatHuman(report, root));
  }
  return report.counts.error > 0 ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (error) {
  process.stderr.write(`FAIL ${error.stack ?? error}\n`);
  process.exitCode = 2;
}
