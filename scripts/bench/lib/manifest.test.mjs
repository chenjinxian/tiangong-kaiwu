import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { sha256Buffer } from './fsx.mjs';
import {
  buildManifestFromHub,
  FIXTURE_SCHEMA_VERSION,
  validateManifest,
  verifyManifestFiles,
} from './manifest.mjs';

const id = (n) => n.toString(16).padStart(40, '0');
const tempDirs = [];

after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function validManifest(count = 200) {
  const changesets = Array.from({ length: count }, (_, index) => ({
    index: index + 1,
    id: id(index + 2),
    parentId: index === 0 ? '' : id(index + 1),
    fileSize: 100 + index,
  }));
  return {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    kind: 'cold-open-fixture',
    fixtureId: 'bench-test',
    createdAt: '2026-11-24T00:00:00.000Z',
    changesetCount: count,
    baseline: { checkpointIndex: 0, fileSize: 4096 },
    checkpoint: { available: false },
    changesets,
    target: { id: changesets[count - 1].id, index: count },
    head: { id: changesets[count - 1].id, index: count },
    source: { iModelId: '00000000-0000-4000-8000-000000000001' },
  };
}

describe('validateManifest', () => {
  it('accepts a contiguous 200-changeset fixture', () => {
    const info = validateManifest(validManifest(200));
    assert.equal(info.count, 200);
    assert.equal(info.head.index, 200);
    assert.equal(info.target.id, info.head.id);
    assert.equal(info.checkpoint.available, false);
  });

  it('accepts a contiguous 1000-changeset fixture', () => {
    const info = validateManifest(validManifest(1000));
    assert.equal(info.count, 1000);
    assert.equal(info.byIndex.get(1000).parentId, id(1000));
  });

  it('rejects an unsupported count', () => {
    const manifest = validManifest(200);
    manifest.changesetCount = 201;
    manifest.changesets.push({ index: 201, id: id(999), parentId: id(200), fileSize: 1 });
    assert.throws(() => validateManifest(manifest), /changesetCount must be 200 or 1000/);
  });

  it('rejects a count mismatch and expected-count mismatch', () => {
    const manifest = validManifest(200);
    manifest.changesetCount = 1000;
    assert.throws(() => validateManifest(manifest), /does not match changesetCount/);
    assert.throws(() => validateManifest(validManifest(200), { expectedCount: 1000 }), /requested count/);
  });

  it('rejects broken parent links', () => {
    const manifest = validManifest(200);
    manifest.changesets[10].parentId = id(999);
    assert.throws(() => validateManifest(manifest), /parentId/);
  });

  it('rejects duplicate or malformed ids', () => {
    const duplicate = validManifest(200);
    duplicate.changesets[5].id = duplicate.changesets[4].id;
    assert.throws(() => validateManifest(duplicate), /duplicate changeset id/);

    const malformed = validManifest(200);
    malformed.changesets[0].id = 'not-a-changeset-id';
    assert.throws(() => validateManifest(malformed), /40-hex/);
  });

  it('rejects head/target inconsistencies', () => {
    const head = validManifest(200);
    head.head.index = 199;
    assert.throws(() => validateManifest(head), /head\.index/);

    const target = validManifest(200);
    target.target.index = 10;
    assert.throws(() => validateManifest(target), /target\.id/);
  });

  it('rejects malformed checkpoint metadata', () => {
    const manifest = validManifest(200);
    manifest.checkpoint = { available: true, index: 9999, id: id(5000) };
    assert.throws(() => validateManifest(manifest), /checkpoint\.index/);

    const idMismatch = validManifest(200);
    idMismatch.checkpoint = { available: true, index: 50, id: id(5000) };
    assert.throws(() => validateManifest(idMismatch), /checkpoint\.id does not match/);
  });

  it('requires hashes when requested', () => {
    assert.throws(
      () => validateManifest(validManifest(200), { requireHashes: true }),
      /sha256 is required/,
    );
  });
});

describe('verifyManifestFiles', () => {
  it('verifies sizes and hashes for referenced files', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tk-bench-manifest-'));
    tempDirs.push(dir);
    const baseline = Buffer.from('baseline-bytes');
    const changeset = Buffer.from('changeset-bytes-1');
    writeFileSync(path.join(dir, 'baseline.bim'), baseline);
    writeFileSync(path.join(dir, 'c1.changeset'), changeset);

    const manifest = validManifest(200);
    manifest.baseline = {
      checkpointIndex: 0,
      fileSize: baseline.length,
      sha256: sha256Buffer(baseline),
      file: 'baseline.bim',
    };
    manifest.changesets[0].fileSize = changeset.length;
    manifest.changesets[0].sha256 = sha256Buffer(changeset);
    manifest.changesets[0].file = 'c1.changeset';

    const result = await verifyManifestFiles(manifest, { bundleDir: dir });
    assert.equal(result.verifiedFiles, 2);
  });

  it('rejects a manifest that references no files instead of claiming verification', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tk-bench-manifest-'));
    tempDirs.push(dir);
    await assert.rejects(
      () => verifyManifestFiles(validManifest(200), { bundleDir: dir }),
      /references no baseline\/changeset files/,
    );
  });

  it('rejects traversal, missing files and hash mismatches', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tk-bench-manifest-'));
    tempDirs.push(dir);
    const manifest = validManifest(200);
    manifest.changesets[0].file = '../escape.changeset';
    await assert.rejects(() => verifyManifestFiles(manifest, { bundleDir: dir }), /escapes the fixture root/);

    manifest.changesets[0].file = 'missing.changeset';
    await assert.rejects(() => verifyManifestFiles(manifest, { bundleDir: dir }), /not found/);

    mkdirSync(path.join(dir, 'nested'));
    writeFileSync(path.join(dir, 'c1.changeset'), 'actual');
    manifest.changesets[0].file = 'c1.changeset';
    manifest.changesets[0].fileSize = 6;
    manifest.changesets[0].sha256 = '0'.repeat(64);
    await assert.rejects(() => verifyManifestFiles(manifest, { bundleDir: dir }), /sha256 does not match/);
  });
});

describe('buildManifestFromHub', () => {
  it('derives target=head and a contiguous chain shape', () => {
    const changesets = [
      { index: 1, id: id(2), parentId: '', fileSize: 10 },
      { index: 2, id: id(3), parentId: id(2), fileSize: 20 },
    ];
    const manifest = buildManifestFromHub({
      fixtureId: 'bench-x',
      changesets,
      checkpoint: { available: false },
      source: { iModelId: 'im' },
      repository: { commit: 'abc' },
    });
    assert.equal(manifest.changesetCount, 2);
    assert.deepEqual(manifest.head, { id: id(3), index: 2 });
    assert.deepEqual(manifest.target, { id: id(3), index: 2 });
    assert.throws(() => validateManifest(manifest), /changesetCount must be 200 or 1000/);
  });
});
