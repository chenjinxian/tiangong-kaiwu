import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  collectCounts,
  countFileName,
  countIdentifierToken,
  countStringLiteral,
  evaluateBaseline,
  updateBaseline,
  validateBaseline,
} from './check-naming-allowlist.mjs';

const SCRIPT = fileURLToPath(new URL('./check-naming-allowlist.mjs', import.meta.url));

function withTempTree(fn) {
  const root = mkdtempSync(join(tmpdir(), 'naming-allowlist-'));
  try {
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function write(root, relPath, content = '') {
  const absPath = join(root, relPath);
  mkdirSync(join(absPath, '..'), { recursive: true });
  writeFileSync(absPath, content, 'utf8');
}

function counts(value) {
  return { V1: 0, V2: 0, V3: 0, V192: 0, ...value };
}

function baseline(file, value) {
  return {
    schemaVersion: 2,
    files: 1,
    total: Object.values(value).reduce((sum, n) => sum + n, 0),
    counts: { [file]: value },
  };
}

test('AST identifiers and strings count; comments/JSX text/SVG payloads do not', () => {
  withTempTree((root) => {
    write(
      root,
      'src/a.tsx',
      [
        'const SketchV2Tool = 1;',
        'type V2Quantity = string;',
        'const readSketchV2Output = 1;',
        'const V20 = 1;',
        'const V2 = 1;',
        'const _v2Plan = 1;',
        'const v2ray = 1;',
        'const dev2 = 1;',
        'const path = "M0 0 H19V3l V1H15 V2.3536";',
        'const A = () => <p>Don\'t use SketchV3</p>;',
        '// SketchV192 comment',
        'const wire = "v2";',
        'const code = "rpc-v2/x";',
        "type K = { kind: 'v3' };",
        "const testId = { id: 'v3' };",
        "if (kind === 'v3') { }",
        "const asConst = { kind: 'v3' as const };",
        "switch (kind) { case 'v3': break; }",
        "class C { kind = 'v3'; }",
        'const jsx = <div kind="v3" />;',
        "const element = obj['kind'] === 'v3';",
        "const logical = { kind: x || 'v3' };",
        "const computed = { ['kind']: 'v3' };",
        "<div kind={'v3'} />;",
        "<div kind={'v3' as const} />;",
        "<div kind={x || 'v3'} />;",
        "<div kind={cond ? 'v3' : 'v2'} />;",
        '<div kind={`v3`} />;',
        'const t1 = `v2-${x}`;',
        'const t2 = `${x}v2`;',
        'const t3 = `${x}V3`;',
        'const t4 = tag`v2-${x}`;',
        'class P { #V2 = 1; }',
        'type TT = `v2-${string}`;',
        'type TTV = `${string}v3`;',
        'type U = `V2`;',
        'const tv = `${x}v3`;',
        'const tw = { kind: `${x}v3` };',
        'type A = { kind: `${string}v3` };',
        'interface G { kind: `${string}v3` }',
        'type B = { version: `${string}v3` };',
        'class H { kind = `${string}v3`; }',
        'type E = `v3`;',
        'type F = "v3";',
        'type J = { id: "v3" };',
        'type K2 = { id: `${string}v3` };',
        "type Kind = 'v1' | 'v2' | 'v3';",
      ].join('\n'),
    );
    assert.deepEqual(collectCounts(root, ['src']), {
      'src/a.tsx': counts({ V1: 1, V2: 15, V3: 21 }),
    });
  });
  assert.deepEqual(countIdentifierToken('SketchV2Tool'), counts({ V2: 1 }));
  assert.deepEqual(countIdentifierToken('V20Tool'), counts());
  assert.deepEqual(countIdentifierToken('_v2Plan'), counts({ V2: 1 }));
  assert.deepEqual(countIdentifierToken('v2ray'), counts());
  assert.deepEqual(countStringLiteral('v2'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('V2'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('v3'), counts());
  assert.deepEqual(countStringLiteral('v3', true), counts({ V3: 1 }));
  assert.deepEqual(countStringLiteral('M0 0 V3 5'), counts());
  assert.deepEqual(countStringLiteral('H19V3l'), counts({ V3: 1 }));
  assert.deepEqual(countStringLiteral('V2H19'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('V192Helper'), counts({ V192: 1 }));
  assert.deepEqual(countStringLiteral('v2NotV2'), counts({ V2: 2 }));
  assert.deepEqual(countStringLiteral('V2.3536'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('V2.5Helper'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('v2.5'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('#V3'), counts({ V3: 1 }));
  assert.deepEqual(countStringLiteral('V2-Helper'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('sketch-V2'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('sketch-v2'), counts({ V2: 1 }));
  assert.deepEqual(countStringLiteral('V3 test'), counts());
  assert.deepEqual(countStringLiteral('uses V2'), counts());
  assert.deepEqual(countStringLiteral('persistent-ref-v192/x'), counts({ V192: 1 }));
});

test('per-generation counts reject a V2 -> V3 substitution', () => {
  const base = baseline('src/a.ts', counts({ V2: 1 }));
  assert.deepEqual(evaluateBaseline({ 'src/a.ts': counts({ V2: 1 }) }, base), []);
  assert.deepEqual(evaluateBaseline({ 'src/a.ts': counts({ V3: 1 }) }, base), ['src/a.ts: V3 1 > baseline 0']);
  assert.deepEqual(evaluateBaseline({ 'src/a.ts': counts({ V192: 1 }) }, base), ['src/a.ts: V192 1 > baseline 0']);
});

test('validates schema, category shape, files/total and updateReason metadata', () => {
  const valid = baseline('a.ts', counts({ V2: 2 }));
  assert.deepEqual(validateBaseline(valid), { files: 1, total: 2 });
  assert.throws(() => validateBaseline({}), /schemaVersion/);
  assert.throws(() => validateBaseline({ schemaVersion: 2, counts: [] }), /counts must be an object/);
  assert.throws(() => validateBaseline({ ...valid, counts: { 'a.ts': counts({ V2: 0 }) } }), /not be all zero/);
  assert.throws(() => validateBaseline({ ...valid, counts: { 'a.ts': { V2: 1 } } }), /exactly/);
  assert.throws(() => validateBaseline({ ...valid, counts: { 'a.ts': counts({ V2: -1 }) } }), /non-negative/);
  assert.throws(() => validateBaseline({ ...valid, files: 2 }), /baseline\.files/);
  assert.throws(() => validateBaseline({ ...valid, total: 5 }), /baseline\.total/);
  assert.throws(() => validateBaseline({ ...valid, updateReason: '  ' }), /updateReason/);
});

test('counts file names and directory segments, excluding decimals and plain words', () => {
  assert.deepEqual(countFileName('SketchV2Helper.tsx'), counts({ V2: 1 }));
  assert.deepEqual(countFileName('sketch-v2.ts'), counts({ V2: 1 }));
  assert.deepEqual(countFileName('V192-x.ts'), counts({ V192: 1 }));
  assert.deepEqual(countFileName('V20.ts'), counts());
  assert.deepEqual(countFileName('V2.3536.ts'), counts({ V2: 1 }));
  assert.deepEqual(countFileName('V2.5Helper.ts'), counts({ V2: 1 }));
  assert.deepEqual(countFileName('V2-Helper.ts'), counts({ V2: 1 }));
  assert.deepEqual(countFileName('v2ray-plugin.ts'), counts());
});

test('scans product JSON but excludes fixture, auth, tsconfig, changelog and locks', () => {
  withTempTree((root) => {
    write(
      root,
      'luban-cad/apps/web/src/i18n/en.json',
      JSON.stringify({
        sketchV2CanvasPick: 'VITE_SKETCH_V2_CANVAS_PICK',
        plain: 'no',
        kind: 'v3',
        names: ['SketchV2Tool', 'V3', 'v2'],
        nested: [{ label: 'V192Tool' }],
        version: { nested: ['v3'] },
        versions: ['v3'],
        kinds: ['v3'],
        types: ['v3'],
        V192Helper: 1,
        V2H1: 1,
        v2NotV2: 1,
        MV3: 1,
        M1V192: 1,
        v2H19: 1,
        v3H19: 1,
        v2M10l: 1,
        v3M10l: 1,
        v2: 1,
        v3: 1,
        'rpc-v2/x': 1,
        'V2 Helper': 1,
      }),
    );
    write(root, 'luban-cad/apps/web/e2e/fixtures/f.json', JSON.stringify({ id: 'V1' }));
    write(root, 'luban-cad/apps/web/playwright/.auth/s.json', JSON.stringify({ token: 'V2' }));
    write(root, 'luban-cad/apps/web/public/data.json', JSON.stringify({ label: 'V2' }));
    write(root, 'luban-cad/apps/web/tsconfig.json', '{"V2": 1}');
    assert.deepEqual(collectCounts(root, ['luban-cad/apps/web']), {
      'luban-cad/apps/web/public/data.json': counts({ V2: 1 }),
      'luban-cad/apps/web/src/i18n/en.json': counts({ V2: 12, V3: 10, V192: 3 }),
    });
  });
});

test('non-code content is deferred (names still count), build output is excluded', () => {
  withTempTree((root) => {
    write(root, 'src/config.yml', 'V3: x\nSketchV2: y\n');
    write(root, 'src/run.sh', 'echo SketchV3\n');
    write(root, 'src/page.html', '<script>const SketchV2 = 1;</script>\n');
    write(root, 'src/component.vue', '<script>const SketchV2 = 1;</script>\n');
    write(root, 'src/V2.vue', 'nothing\n');
    write(root, 'src/V2-config.yml', 'nothing\n');
    write(root, 'src/dist/a.ts', 'SketchV2\n');
    write(root, 'src/node_modules/b.ts', 'SketchV2\n');
    write(root, 'src/coverage/c.ts', 'SketchV2\n');
    write(root, 'src/test-results/d.ts', 'SketchV2\n');
    write(root, 'luban-cad/packages/editor/foo/lib/e.ts', 'SketchV2\n');
    write(root, 'scripts/parity/lib/f.mjs', 'SketchV2\n');
    write(root, 'src/keep.ts', 'SketchV2\n');
    write(root, 'src/V2/feature.ts', 'nothing\n');
    write(root, 'V2/feature.ts', 'nothing\n');
    write(root, 'src/V2-lockonly/pnpm-lock.yaml', 'lockfile\n');
    write(root, 'build/V2.ts', 'SketchV2\n');
    write(root, 'out/V2.ts', 'SketchV2\n');
    write(root, 'docs/V2.md', 'SketchV2\n');
    write(root, 'foo/docs/V2.md', 'SketchV2\n');
    write(root, 'foo/itwinjs-core/V2.md', 'SketchV2\n');
    write(root, 'src/docs/V2.ts', 'SketchV2\n');
    write(root, 'src/build/V2.ts', 'SketchV2\n');
    write(root, 'src/out/V2.ts', 'SketchV2\n');
    write(root, 'top.ts', 'SketchV2\n');
    write(root, 'scripts/check-naming-allowlist.mjs', 'SketchV2\n');
    write(root, 'src/check-naming-allowlist.mjs', 'SketchV2\n');
    const result = collectCounts(root, ['src', 'luban-cad/packages/editor', 'scripts']);
    assert.deepEqual(result, {
      'V2/feature.ts': counts({ V2: 1 }),
      'foo/docs/V2.md': counts({ V2: 1 }),
      'scripts/parity/lib/f.mjs': counts({ V2: 1 }),
      'src/V2-config.yml': counts({ V2: 1 }),
      'src/V2-lockonly/pnpm-lock.yaml': counts({ V2: 1 }),
      'src/V2/feature.ts': counts({ V2: 1 }),
      'src/V2.vue': counts({ V2: 1 }),
      'src/build/V2.ts': counts({ V2: 2 }),
      'src/check-naming-allowlist.mjs': counts({ V2: 1 }),
      'src/docs/V2.ts': counts({ V2: 2 }),
      'src/keep.ts': counts({ V2: 1 }),
      'src/out/V2.ts': counts({ V2: 2 }),
    });
    const wholeRepo = collectCounts(root, ['.']);
    assert.deepEqual(wholeRepo['top.ts'], counts({ V2: 1 }));
    assert.equal(wholeRepo['build/V2.ts'], undefined);
    assert.equal(wholeRepo['out/V2.ts'], undefined);
    assert.equal(wholeRepo['docs/V2.md'], undefined);
    assert.equal(wholeRepo['foo/itwinjs-core/V2.md'], undefined);
  });
});

test('fails closed on missing scan roots', () => {
  withTempTree((root) => {
    assert.throws(() => collectCounts(root, ['does-not-exist']), /expected scan root missing/);
  });
});

test('baseline update refuses increases, is deterministic, and records the reason', () => {
  withTempTree((root) => {
    const baselinePath = join(root, 'baseline.json');
    const initial = { 'src/b.ts': counts({ V1: 1 }), 'src/a.ts': counts({ V2: 2 }) };
    assert.equal(updateBaseline(initial, baselinePath).ok, true);
    const first = readFileSync(baselinePath, 'utf8');
    assert.equal(updateBaseline(initial, baselinePath).ok, true);
    assert.equal(readFileSync(baselinePath, 'utf8'), first);
    const parsed = JSON.parse(first);
    assert.deepEqual(Object.keys(parsed.counts), ['src/a.ts', 'src/b.ts']);
    assert.equal(parsed.schemaVersion, 2);
    assert.equal(parsed.updateReason, undefined);

    const increased = { 'src/a.ts': counts({ V3: 3 }), 'src/b.ts': counts({ V1: 1 }) };
    const refused = updateBaseline(increased, baselinePath);
    assert.equal(refused.ok, false);
    assert.deepEqual(refused.problems, ['src/a.ts: V3 3 > baseline 0']);
    assert.equal(readFileSync(baselinePath, 'utf8'), first);
    assert.equal(updateBaseline(increased, baselinePath, 'reviewed fixture growth').ok, true);
    assert.equal(JSON.parse(readFileSync(baselinePath, 'utf8')).updateReason, 'reviewed fixture growth');
    assert.equal(updateBaseline({ 'src/a.ts': counts({ V3: 1 }) }, baselinePath).ok, true);
    assert.equal(JSON.parse(readFileSync(baselinePath, 'utf8')).updateReason, 'reviewed fixture growth');
  });
});

test('CLI rejects missing option values and --check with --allow-increase', () => {
  const missing = spawnSync(process.execPath, [SCRIPT, '--baseline'], { encoding: 'utf8' });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /--baseline requires a value/);
  const badFlag = spawnSync(process.execPath, [SCRIPT, '--check', '--allow-increase', 'x'], {
    encoding: 'utf8',
  });
  assert.equal(badFlag.status, 2);
  assert.match(badFlag.stderr, /only valid with --update/);
});
