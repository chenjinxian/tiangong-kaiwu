#!/usr/bin/env node
/**
 * Feature Manifest shadow diff (ADR-MAP-20 S1).
 *
 * Regenerates the manifest in memory and compares it with:
 *   - the checked-in generated artifact;
 *   - the hand-written `LubanFeatureType` union and `opDsl.FEATURE_TYPES`.
 *
 * The tool is deliberately NON-BLOCKING: drift is reported with exit code 0
 * because S1 does not consume or enforce the manifest. It exits 2 only when
 * the inputs cannot be read/generated (configuration/invariant errors).
 * It never writes the artifact; use `generate-feature-manifest.mjs --update`
 * for an intentional refresh.
 *
 * Usage:
 *   node scripts/shadow-feature-manifest.mjs [--root <dir>] [--artifact <file>] [--json]
 */

import { parseArgs } from "node:util";

import { ManifestError } from "./feature-manifest/core.mjs";
import {
  PATHS,
  REPO_ROOT,
  buildShadowReport,
  formatShadowReport,
  resolveRoot,
} from "./feature-manifest/io.mjs";

function main() {
  const { values } = parseArgs({
    options: {
      root: { type: "string" },
      artifact: { type: "string" },
      json: { type: "boolean" },
    },
    allowPositionals: false,
  });
  const root = resolveRoot(values.root ?? REPO_ROOT);
  const report = buildShadowReport({
    root,
    artifactPath: values.artifact ?? PATHS.artifact,
  });
  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatShadowReport(report));
  }
  // S1 is shadow-only: drift (including a missing/stale artifact) is a warning
  // signal, not a build/enforce failure.
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error instanceof ManifestError) {
    process.stderr.write(`FAIL [${error.code}] ${error.message}\n`);
    if (error.details !== undefined) {
      process.stderr.write(`${JSON.stringify(error.details, null, 2)}\n`);
    }
  } else {
    process.stderr.write(`FAIL ${error.stack ?? error}\n`);
  }
  process.exitCode = 2;
}
