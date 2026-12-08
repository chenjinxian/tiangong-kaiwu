#!/usr/bin/env node
/**
 * MAP harness integration entry (tooling only, not product code).
 *
 * Runs the structural validator, every executable reference slice in this
 * directory (run-*.mjs except this file), and the target registry validator.
 * A green run proves only that the synthetic reference models satisfy the
 * registered corpus cases; it is not product implementation or Gate evidence.
 *
 * CI layering: the registry/page-map validator is a separate blocking CI step
 * (so its explicit UNRECONCILED status and --expect target gate are visible on
 * their own). Pass --skip-registry in that job to avoid running the same
 * validator twice; a local default run still includes it.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const skipRegistry = args.has("--skip-registry");
if (args.has("--help") || args.has("-h")) {
  console.log(`Usage: node scripts/map-harness/run-all.mjs [--skip-registry]

Runs the structure validator, every run-*.mjs reference slice, and (unless
--skip-registry is passed) docs/parity/validate-registry.mjs.`);
  process.exit(0);
}
for (const arg of args) {
  if (arg !== "--skip-registry" && arg !== "--help" && arg !== "-h") {
    console.error(`unknown argument "${arg}"`);
    process.exit(2);
  }
}

const runnerFiles = readdirSync(here)
  .filter((name) => /^run-.+\.mjs$/.test(name) && name !== "run-all.mjs")
  .sort();

const steps = [
  { name: "structure", file: join(here, "validate.mjs") },
  ...runnerFiles.map((file) => ({ name: file.replace(/^run-|\.mjs$/g, ""), file: join(here, file) })),
];
if (!skipRegistry) {
  steps.push({ name: "registry", file: join(here, "..", "..", "docs", "parity", "validate-registry.mjs") });
}

let failed = 0;
for (const step of steps) {
  console.log(`\n=== MAP harness: ${step.name} (${step.file.replace(here, ".")}) ===`);
  const result = spawnSync(process.execPath, [step.file], {
    cwd: join(here, "..", ".."),
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) {
    console.error(`spawn error: ${result.error.message}`);
    failed += 1;
  } else if (result.status !== 0) {
    console.error(`step failed with exit code ${result.status}`);
    failed += 1;
  }
}

console.log(`\nMAP harness integration: ${steps.length - failed}/${steps.length} steps passed.`);
if (skipRegistry) {
  console.log("Registry validator skipped (--skip-registry); CI runs it as a separate blocking step.");
}
console.log("Scope: synthetic reference-model checks only; not product evidence, not a Gate result.");
process.exit(failed === 0 ? 0 : 1);
