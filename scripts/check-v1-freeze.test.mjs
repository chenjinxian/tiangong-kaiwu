/**
 * Tests for scripts/check-v1-freeze.mjs (C0 mechanical v1 freeze guard).
 *
 * Dependency-free: run with `node --test scripts/check-v1-freeze.test.mjs`.
 * Synthetic TypeScript fixtures prove frozen-set matching, additions/removals,
 * v2-only method/tool classification, manifest failures and determinism.
 * The real-repository case uses the workspace TypeScript install and the
 * docs/architecture/v1-freeze.json in this working tree. No network access.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(REPO_ROOT, 'scripts', 'check-v1-freeze.mjs');

const SHARED_REL =
  'luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts';
const RIBBON_REL =
  'luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts';
const TOOLS_REL =
  'luban-cad/apps/web/src/modules/part-studio/tools/sketch';
const MANIFEST_REL = 'docs/architecture/v1-freeze.json';

function run(args, options = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'v1-freeze-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const SHARED_SOURCE = `// Synthetic fixture for the C0 v1 freeze gate.
export type SketchEntityDto =
  | { kind: "point"; id: number }
  | { kind: "line"; id: number };

export interface SketchConstraintDto {
  kind: "coincident" | "distance";
  id: number;
}

export type FeatureOp =
  | { kind: "insertSketch"; entities: SketchEntityDto[] }
  | { kind: "updateSketch"; sketchId: string }
  | { kind: "undo" }
  | { kind: "redo" };

export type LubanFeatureType = "extrude" | "revolve";

export abstract class LubanFeatureRpcInterface {
  public static interfaceName = "LubanFeatureRpcInterface";
  public static interfaceVersion = "0.0.1";

  public async getSketch(_iModelKey: string, _sketchId: string): Promise<SketchEntityDto> {
    return this.forward(arguments);
  }

  public async listSketches(_iModelKey: string): Promise<SketchEntityDto[]> {
    return this.forward(arguments);
  }

  public async getSketchDesign(_iModelKey: string, _sketchId: string): Promise<unknown> {
    return this.forward(arguments);
  }
}
`;

const RIBBON_SOURCE = `// Synthetic fixture for the C0 v1 freeze gate (ribbon registry).
type RibbonItem = { id: string; capability: string };
const tool = (
  id: string,
  labelKey: string,
  group: string,
  capability = "sketch",
  dropdownItems?: readonly RibbonItem[],
): RibbonItem => ({ id, capability });
const menuItem = (
  id: string,
  labelKey: string,
  capability = "sketch",
): RibbonItem => ({ id, capability });

export const SKETCH_RIBBON_TOOLS: readonly RibbonItem[] = [
  tool("Sketch.Line", "line", "sketchDraw", "sketch", [
    menuItem("Sketch.Midline", "midline"),
    menuItem("Sketch.Conic", "conic", "sketchConic"),
  ]),
  tool("Sketch.Constraint.Coincident", "coincident", "sketchConstraint", "sketch", [
    menuItem("Sketch.Constraint.Normal", "normal", "sketchNormal"),
  ]),
];
`;

const TOOLS_SOURCE = `// Synthetic fixture for the C0 v1 freeze gate (tool registrations).
declare const IModelApp: { tools: { register(tool: unknown): void } };
declare function shouldRegisterConic(): boolean;

export class SketchLineTool {
  public static toolId = "Sketch.Line";
}

export class SketchConicTool {
  public static toolId = "Sketch.Conic";
}

let registered = false;
export function registerSketchTools(): void {
  if (registered) return;
  IModelApp.tools.register(SketchLineTool);
  if (shouldRegisterConic()) {
    IModelApp.tools.register(SketchConicTool);
  }
  registered = true;
}
`;

function writeFixture(t) {
  const dir = tempDir(t);
  const sharedPath = join(dir, SHARED_REL);
  const ribbonPath = join(dir, RIBBON_REL);
  const toolsDir = join(dir, TOOLS_REL);
  mkdirSync(join(dir, 'luban-cad/packages/shared/src/rpc'), {
    recursive: true,
  });
  mkdirSync(join(dir, 'luban-cad/apps/web/src/modules/part-studio/ribbon'), {
    recursive: true,
  });
  mkdirSync(toolsDir, { recursive: true });
  writeFileSync(sharedPath, SHARED_SOURCE, 'utf8');
  writeFileSync(ribbonPath, RIBBON_SOURCE, 'utf8');
  writeFileSync(join(toolsDir, 'SketchTools.ts'), TOOLS_SOURCE, 'utf8');
  return dir;
}

function updatedFixture(t) {
  const dir = writeFixture(t);
  const update = run(['--update', '--root', dir]);
  assert.equal(update.status, 0, update.stderr);
  return dir;
}

function manifestPath(dir) {
  return join(dir, MANIFEST_REL);
}

function readManifest(dir) {
  return JSON.parse(readFileSync(manifestPath(dir), 'utf8'));
}

function writeManifest(dir, value) {
  writeFileSync(
    manifestPath(dir),
    `${JSON.stringify(value, null, 2)}\n`,
    'utf8',
  );
}

function editSource(relativePath, edit) {
  return (dir) => {
    const path = join(dir, relativePath);
    const before = readFileSync(path, 'utf8');
    const after = edit(before);
    assert.notEqual(after, before, `fixture edit must change ${relativePath}`);
    writeFileSync(path, after, 'utf8');
  };
}

test('--update generates the manifest and the read-only gate passes', (t) => {
  const dir = writeFixture(t);
  const update = run(['--update', '--root', dir]);
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stdout, /v1 freeze updated/);

  const manifest = readManifest(dir);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.hashNormalization, 'v1-freeze-sorted-sets/v1');
  assert.deepEqual(manifest.counts, {
    v1SketchEntityKinds: 2,
    v1SketchConstraintKinds: 2,
    v1FeatureOpKinds: 4,
    v1FeatureTypes: 2,
    v1RpcMethods: 2,
    v1RibbonMainToolIds: 2,
    v1RibbonVariantToolIds: 1,
    v1RegisteredToolIds: 1,
  });
  assert.deepEqual(manifest.frozen.v1RpcMethods, [
    'getSketch',
    'listSketches',
  ]);
  assert.deepEqual(manifest.observed.v2OnlyRibbonToolIds, [
    'Sketch.Conic',
    'Sketch.Constraint.Normal',
  ]);
  assert.deepEqual(manifest.observed.gatedRegisteredToolIds, [
    'Sketch.Conic',
  ]);
  assert.match(manifest.surfaceHash, /^sha256:[0-9a-f]{64}$/);
  for (const values of Object.values(manifest.frozen)) {
    assert.deepEqual(values, [...values].sort(), 'frozen sets must be sorted');
  }

  const check = run(['--root', dir]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /v1 freeze OK/);
  assert.match(check.stdout, /entity=2 constraint=2 featureOps=4/);
});

test('--update preserves an existing description and classification', (t) => {
  const dir = updatedFixture(t);
  const manifest = readManifest(dir);
  manifest.description = 'Custom reviewed fixture description.';
  writeManifest(dir, manifest);

  const update = run(['--update', '--root', dir]);
  assert.equal(update.status, 0, update.stderr);
  const rewritten = readManifest(dir);
  assert.equal(rewritten.description, 'Custom reviewed fixture description.');
  assert.deepEqual(
    rewritten.classification.v2AdditiveRpcMethods,
    manifest.classification.v2AdditiveRpcMethods,
  );
});

test('new v1 entity, constraint and FeatureOp kinds are drift', (t) => {
  const entityDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      '| { kind: "line"; id: number };',
      '| { kind: "line"; id: number }\n  | { kind: "circle"; id: number };',
    ),
  )(entityDir);
  const entityCheck = run(['--root', entityDir]);
  assert.equal(entityCheck.status, 1);
  assert.match(entityCheck.stderr, /v1SketchEntityKinds: source adds "circle"/);

  const constraintDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      'kind: "coincident" | "distance";',
      'kind: "coincident" | "distance" | "angle";',
    ),
  )(constraintDir);
  const constraintCheck = run(['--root', constraintDir]);
  assert.equal(constraintCheck.status, 1);
  assert.match(
    constraintCheck.stderr,
    /v1SketchConstraintKinds: source adds "angle"/,
  );

  const featureOpDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      '| { kind: "undo" }',
      '| { kind: "deleteSketch"; sketchId: string }\n  | { kind: "undo" }',
    ),
  )(featureOpDir);
  const featureOpCheck = run(['--root', featureOpDir]);
  assert.equal(featureOpCheck.status, 1);
  assert.match(
    featureOpCheck.stderr,
    /v1FeatureOpKinds: source adds "deleteSketch"/,
  );
});

test('new v1 RPC method is drift; v2-only methods are not misreported', (t) => {
  const driftDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      '  public async listSketches',
      '  public async getSketchExtra(_iModelKey: string): Promise<unknown> {\n' +
        '    return this.forward(arguments);\n' +
        '  }\n\n' +
        '  public async listSketches',
    ),
  )(driftDir);
  const driftCheck = run(['--root', driftDir]);
  assert.equal(driftCheck.status, 1);
  assert.match(
    driftCheck.stderr,
    /v1RpcMethods: source adds "getSketchExtra"/,
  );

  const v2Dir = updatedFixture(t);
  // Replace the v2 method with a different v2 method and reclassify it. The
  // frozen v1 RPC set must stay [getSketch, listSketches] and the gate passes:
  // v2/additive churn is not a v1 change.
  editSource(SHARED_REL, (source) =>
    source.replace(
      /  public async getSketchDesign\([\s\S]*?\n  \}\n/,
      '  public async applySketchEdit(_iModelKey: string): Promise<unknown> {\n' +
        '    return this.forward(arguments);\n' +
        '  }\n',
    ),
  )(v2Dir);
  const v2Manifest = readManifest(v2Dir);
  v2Manifest.classification.v2AdditiveRpcMethods = ['applySketchEdit'];
  writeManifest(v2Dir, v2Manifest);

  const v2Check = run(['--root', v2Dir]);
  assert.equal(v2Check.status, 0, v2Check.stderr);
  assert.match(v2Check.stdout, /rpc=2\(\+1 v2\/additive\)/);
});

test('unconditional new tool is drift; gated tool registration is not', (t) => {
  const driftDir = updatedFixture(t);
  editSource(`${TOOLS_REL}/SketchTools.ts`, (source) =>
    source +
    `
export class SketchExtraTool {
  public static toolId = "Sketch.Extra";
}

export function registerExtraTool(): void {
  IModelApp.tools.register(SketchExtraTool);
}
`,
  )(driftDir);
  const driftCheck = run(['--root', driftDir]);
  assert.equal(driftCheck.status, 1);
  assert.match(
    driftCheck.stderr,
    /v1RegisteredToolIds: source adds "Sketch\.Extra"/,
  );

  const gatedDir = updatedFixture(t);
  editSource(`${TOOLS_REL}/SketchTools.ts`, (source) =>
    source +
    `
declare function shouldRegisterFuture(): boolean;

export class SketchFutureTool {
  public static toolId = "Sketch.Future";
}

export function registerFutureTool(): void {
  if (shouldRegisterFuture()) {
    IModelApp.tools.register(SketchFutureTool);
  }
}
`,
  )(gatedDir);
  const gatedCheck = run(['--root', gatedDir]);
  assert.equal(gatedCheck.status, 0, gatedCheck.stderr);
  assert.match(gatedCheck.stdout, /tools=1 \(gated 2\)/);
});

test('deletions of frozen ribbon ids, RPC methods and tools are drift', (t) => {
  const ribbonDir = updatedFixture(t);
  editSource(RIBBON_REL, (source) =>
    source.replace('    menuItem("Sketch.Midline", "midline"),\n', ''),
  )(ribbonDir);
  const ribbonCheck = run(['--root', ribbonDir]);
  assert.equal(ribbonCheck.status, 1);
  assert.match(
    ribbonCheck.stderr,
    /v1RibbonVariantToolIds: source removes "Sketch\.Midline"/,
  );

  const rpcDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      /  public async listSketches\([\s\S]*?\n  \}\n/,
      '',
    ),
  )(rpcDir);
  const rpcCheck = run(['--root', rpcDir]);
  assert.equal(rpcCheck.status, 1);
  assert.match(
    rpcCheck.stderr,
    /v1RpcMethods: source removes "listSketches"/,
  );

  const toolDir = updatedFixture(t);
  editSource(`${TOOLS_REL}/SketchTools.ts`, (source) =>
    source.replace('  IModelApp.tools.register(SketchLineTool);\n', ''),
  )(toolDir);
  const toolCheck = run(['--root', toolDir]);
  assert.equal(toolCheck.status, 1);
  assert.match(
    toolCheck.stderr,
    /v1RegisteredToolIds: source removes "Sketch\.Line"/,
  );
});

test('missing, invalid and tampered manifests fail closed (exit 2)', (t) => {
  const missingDir = writeFixture(t);
  const missing = run(['--root', missingDir]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /cannot read v1 freeze manifest/);

  const badJsonDir = writeFixture(t);
  mkdirSync(join(badJsonDir, 'docs/architecture'), { recursive: true });
  writeFileSync(manifestPath(badJsonDir), '{"schemaVersion": 1,', 'utf8');
  const badJson = run(['--root', badJsonDir]);
  assert.equal(badJson.status, 2);
  assert.match(badJson.stderr, /not valid JSON/);

  const tamperedDir = updatedFixture(t);
  const tampered = readManifest(tamperedDir);
  // Insert in sorted position so only the hash/counts integrity check can
  // catch the hand-edited frozen set.
  tampered.frozen.v1SketchEntityKinds.splice(0, 0, 'ellipse');
  tampered.counts.v1SketchEntityKinds += 1;
  writeManifest(tamperedDir, tampered);
  const tamperedCheck = run(['--root', tamperedDir]);
  assert.equal(tamperedCheck.status, 2);
  assert.match(tamperedCheck.stderr, /surfaceHash does not match/);

  const badCountDir = updatedFixture(t);
  const badCount = readManifest(badCountDir);
  badCount.counts.v1SketchEntityKinds = 99;
  writeManifest(badCountDir, badCount);
  const badCountCheck = run(['--root', badCountDir]);
  assert.equal(badCountCheck.status, 2);
  assert.match(badCountCheck.stderr, /does not match frozen/);

  const unparseableDir = updatedFixture(t);
  editSource(SHARED_REL, (source) =>
    source.replace(
      '| { kind: "point"; id: number }',
      '| { kind: string; id: number }',
    ),
  )(unparseableDir);
  const unparseableCheck = run(['--root', unparseableDir]);
  assert.equal(unparseableCheck.status, 2);
  assert.match(unparseableCheck.stderr, /expected a string literal/);
});

test('--update is deterministic and check mode never writes', (t) => {
  const dir = writeFixture(t);
  assert.equal(run(['--update', '--root', dir]).status, 0);
  const first = readFileSync(manifestPath(dir), 'utf8');
  assert.equal(run(['--update', '--root', dir]).status, 0);
  const second = readFileSync(manifestPath(dir), 'utf8');
  assert.equal(first, second);

  const checkOne = run(['--root', dir]);
  const checkTwo = run(['--root', dir]);
  assert.equal(checkOne.status, 0);
  assert.equal(checkTwo.status, 0);
  assert.equal(checkOne.stdout, checkTwo.stdout);
  assert.equal(readFileSync(manifestPath(dir), 'utf8'), second);
});

test('real repository matches the v1 freeze manifest', () => {
  const check = run([]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /v1 freeze OK/);
  assert.match(
    check.stdout,
    /entity=5 constraint=19 featureOps=12 featureTypes=21/,
  );
  assert.match(check.stdout, /rpc=20\(\+10 v2\/additive\)/);
  assert.match(check.stdout, /ribbon=20\+32/);
  assert.match(check.stdout, /tools=39/);
});
