#!/usr/bin/env node
/**
 * Generate the checked-in native PSBRep interface baseline from a native
 * interface manifest (docs/architecture/native-interface-manifest.json in the
 * native repo). Usage:
 *
 *   node scripts/generate-native-interface-baseline.mjs <native-interface-manifest.json>
 *
 * The output is written to src/NativeInterfaceContract.generated.ts. Do not
 * edit that file by hand; run this script and commit both the manifest change
 * and the regenerated baseline in the same change.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const manifestPath = process.argv[2];
if (!manifestPath) {
  console.error("usage: node scripts/generate-native-interface-baseline.mjs <native-interface-manifest.json>");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const interfaceVersion = manifest?.interfaceVersion;
const psbRep = manifest?.psbRepOperation;
const ops = psbRep?.ops;
const opCount = psbRep?.opCount;

if (!Number.isInteger(interfaceVersion)) {
  console.error("manifest.interfaceVersion must be an integer");
  process.exit(1);
}
if (!Number.isInteger(opCount) || !Array.isArray(ops) || ops.length !== opCount) {
  console.error("manifest.psbRepOperation must have opCount matching ops.length");
  process.exit(1);
}
for (const [index, op] of ops.entries()) {
  if (typeof op?.name !== "string" || op?.value !== index) {
    console.error(`manifest op ${index} must have a string name and value ${index}`);
    process.exit(1);
  }
}

const lines = [
  "/*---------------------------------------------------------------------------------------------",
  "* Copyright (c) Bentley Systems, Incorporated. All rights reserved.",
  "* See LICENSE.md in the project root for license terms and full copyright notice.",
  "*--------------------------------------------------------------------------------------------*/",
  "/**",
  " * GENERATED FILE - DO NOT EDIT BY HAND.",
  " * Source: native docs/architecture/native-interface-manifest.json",
  " * Regenerate: node scripts/generate-native-interface-baseline.mjs <manifest.json>",
  " *",
  " * This checked-in compile-time baseline covers the public TS OperationType",
  " * enum and is defense in depth. The loaded addon's PSBRep identity is",
  " * verified at runtime by the core/editor PSBRep runtime handshake (X-07).",
  " */",
  "",
  `export const CHECKED_IN_PSBREP_BASELINE_VERSION: number = ${interfaceVersion};`,
  `export const CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT: number = ${opCount};`,
  "",
  "export interface CheckedInPsBRepOperationDescriptor {",
  "  readonly name: string;",
  "  readonly value: number;",
  "}",
  "",
  "export const CHECKED_IN_PSBREP_BASELINE_OPERATIONS: readonly CheckedInPsBRepOperationDescriptor[] = Object.freeze([",
  ...ops.map((op) => `  { name: ${JSON.stringify(op.name)}, value: ${op.value} },`),
  "]);",
  "",
];

const outputPath = resolve(dirname(fileURLToPath(import.meta.url)), "../src/NativeInterfaceContract.generated.ts");
writeFileSync(outputPath, lines.join("\n"), "utf8");
console.log(`wrote ${outputPath}: interfaceVersion ${interfaceVersion}, ${opCount} ops`);
