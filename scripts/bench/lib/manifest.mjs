/**
 * Benchmark fixture manifest: the reproducible contract between "prepare"
 * (real native changeset generation) and "run" (cold-open measurement).
 *
 * A manifest never proves by itself that the changeset bytes are valid; the
 * native apply/open path is the authority. The manifest proves the chain
 * shape, target/head identity, sizes and (optionally) content hashes before a
 * single cold open is attempted. Missing native fixtures fail closed instead
 * of being synthesized.
 */

import { existsSync } from 'node:fs';
import path from 'node:path';
import { BenchError } from './errors.mjs';
import { assertFileExists, fileSize, readJsonFile, resolveInside, sha256File } from './fsx.mjs';

export const FIXTURE_SCHEMA_VERSION = 'bench.cold-open.fixture.v1';
export const FIXTURE_KIND = 'cold-open-fixture';
export const CHANGE_COUNTS = Object.freeze([200, 1000]);
const ID_RE = /^[0-9a-f]{40}$/i;
const SHA256_RE = /^[0-9a-f]{64}$/i;

export function loadManifest(file) {
  return readJsonFile(file, { label: 'benchmark fixture manifest' });
}

/** Validate the manifest metadata without touching any files. */
export function validateManifest(manifest, { expectedCount, requireHashes = false } = {}) {
  const fail = (message) => {
    throw new BenchError('MANIFEST_INVALID', message, { details: { fixtureId: manifest?.fixtureId } });
  };

  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    fail('manifest must be a JSON object');
  }
  if (manifest.schemaVersion !== FIXTURE_SCHEMA_VERSION) {
    fail(`schemaVersion must be ${FIXTURE_SCHEMA_VERSION} (got ${String(manifest.schemaVersion)})`);
  }
  if (manifest.kind !== FIXTURE_KIND) fail(`kind must be ${FIXTURE_KIND}`);
  if (typeof manifest.fixtureId !== 'string' || manifest.fixtureId.trim() === '') fail('fixtureId is required');

  const count = manifest.changesetCount;
  if (!Number.isInteger(count) || !CHANGE_COUNTS.includes(count)) {
    fail(`changesetCount must be 200 or 1000 (got ${String(count)})`);
  }
  if (expectedCount !== undefined && count !== expectedCount) {
    fail(`changesetCount ${count} does not match requested count ${expectedCount}`);
  }

  if (!Array.isArray(manifest.changesets)) fail('changesets must be an array');
  if (manifest.changesets.length !== count) {
    fail(`changesets length ${manifest.changesets.length} does not match changesetCount ${count}`);
  }

  const byIndex = new Map();
  const seenIds = new Set();
  for (let i = 0; i < manifest.changesets.length; i += 1) {
    const entry = manifest.changesets[i];
    const expectedIndex = i + 1;
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      fail(`changesets[${i}] must be an object`);
    }
    if (entry.index !== expectedIndex) {
      fail(`changesets[${i}].index must be ${expectedIndex} (got ${String(entry.index)})`);
    }
    if (!ID_RE.test(String(entry.id ?? ''))) {
      fail(`changesets[${i}].id must be a 40-hex changeset id (got ${String(entry.id)})`);
    }
    if (seenIds.has(entry.id)) fail(`duplicate changeset id ${entry.id}`);
    seenIds.add(entry.id);
    if (!Number.isInteger(entry.fileSize) || entry.fileSize < 0) {
      fail(`changesets[${i}].fileSize must be a non-negative integer`);
    }
    if (requireHashes && !SHA256_RE.test(String(entry.sha256 ?? ''))) {
      fail(`changesets[${i}].sha256 is required (64-hex)`);
    }
    if (entry.sha256 !== undefined && !SHA256_RE.test(String(entry.sha256))) {
      fail(`changesets[${i}].sha256 must be 64-hex`);
    }
    const expectedParent = i === 0 ? '' : manifest.changesets[i - 1].id;
    const parent = entry.parentId ?? '';
    if (parent !== expectedParent) {
      fail(`changesets[${i}].parentId must be "${expectedParent}" (got "${String(parent)}")`);
    }
    byIndex.set(expectedIndex, entry);
  }

  const head = assertVersionRef(manifest.head, 'head');
  const target = assertVersionRef(manifest.target, 'target');
  const last = manifest.changesets[manifest.changesets.length - 1];
  if (head.index !== count) fail(`head.index must be ${count} (got ${head.index})`);
  if (head.id !== last.id) fail('head.id must equal the last changeset id');
  if (target.index < 1 || target.index > count) fail(`target.index must be in [1,${count}]`);
  if (target.id !== byIndex.get(target.index).id) {
    fail(`target.id must equal changesets[target.index-1].id`);
  }

  const baseline = manifest.baseline ?? {};
  if (baseline.checkpointIndex !== 0) fail('baseline.checkpointIndex must be 0');
  if (baseline.fileSize !== undefined && (!Number.isInteger(baseline.fileSize) || baseline.fileSize < 0)) {
    fail('baseline.fileSize must be a non-negative integer when present');
  }
  if (baseline.sha256 !== undefined && !SHA256_RE.test(String(baseline.sha256))) {
    fail('baseline.sha256 must be 64-hex when present');
  }

  const checkpoint = manifest.checkpoint ?? { available: false };
  if (typeof checkpoint.available !== 'boolean') fail('checkpoint.available must be a boolean');
  if (checkpoint.available) {
    if (!Number.isInteger(checkpoint.index) || checkpoint.index < 1 || checkpoint.index > count) {
      fail(`checkpoint.index must be in [1,${count}] when available`);
    }
    if (!ID_RE.test(String(checkpoint.id ?? ''))) fail('checkpoint.id must be a 40-hex changeset id when available');
    if (byIndex.get(checkpoint.index)?.id !== checkpoint.id) {
      fail('checkpoint.id does not match the changeset at checkpoint.index');
    }
    if (checkpoint.fileSize !== undefined && (!Number.isInteger(checkpoint.fileSize) || checkpoint.fileSize < 0)) {
      fail('checkpoint.fileSize must be a non-negative integer when present');
    }
  }

  return {
    manifest,
    count,
    head,
    target,
    byIndex,
    baseline,
    checkpoint,
  };
}

function assertVersionRef(value, label) {
  if (value === null || typeof value !== 'object') {
    throw new BenchError('MANIFEST_INVALID', `${label} must be an object`);
  }
  if (!ID_RE.test(String(value.id ?? ''))) {
    throw new BenchError('MANIFEST_INVALID', `${label}.id must be a 40-hex changeset id`);
  }
  if (!Number.isInteger(value.index) || value.index < 1) {
    throw new BenchError('MANIFEST_INVALID', `${label}.index must be a positive integer`);
  }
  return { id: value.id, index: value.index };
}

/**
 * Verify that referenced files exist inside the fixture directory and match
 * their recorded size/hash. Only used when a fixture bundle is materialized.
 */
export async function verifyManifestFiles(manifest, { bundleDir } = {}) {
  if (!bundleDir) {
    throw new BenchError('FILE_NOT_FOUND', '--bundle-dir is required to verify fixture files', { exitCode: 3 });
  }
  const root = path.resolve(bundleDir);

  if (manifest.baseline?.file) {
    const baselinePath = resolveInside(root, manifest.baseline.file, { label: 'baseline.file' });
    assertFileExists(baselinePath, 'baseline file');
    if (manifest.baseline.fileSize !== undefined && fileSize(baselinePath) !== manifest.baseline.fileSize) {
      throw new BenchError('FIXTURE_HASH_MISMATCH', 'baseline.file size does not match manifest');
    }
    if (manifest.baseline.sha256) {
      const actual = await sha256File(baselinePath);
      if (actual !== manifest.baseline.sha256.toLowerCase()) {
        throw new BenchError('FIXTURE_HASH_MISMATCH', 'baseline.file sha256 does not match manifest');
      }
    }
  }

  let referencedFiles = manifest.baseline?.file ? 1 : 0;
  for (const entry of manifest.changesets) {
    if (!entry.file) continue;
    referencedFiles += 1;
    const changesetPath = resolveInside(root, entry.file, { label: `changesets[${entry.index}].file` });
    assertFileExists(changesetPath, `changeset ${entry.index} file`);
    if (fileSize(changesetPath) !== entry.fileSize) {
      throw new BenchError('FIXTURE_HASH_MISMATCH', `changeset ${entry.index} size does not match manifest`);
    }
    if (entry.sha256) {
      const actual = await sha256File(changesetPath);
      if (actual !== entry.sha256.toLowerCase()) {
        throw new BenchError('FIXTURE_HASH_MISMATCH', `changeset ${entry.index} sha256 does not match manifest`);
      }
    }
  }
  if (referencedFiles === 0) {
    throw new BenchError(
      'FIXTURE_FILES_MISSING',
      'manifest references no baseline/changeset files; use --verify-downloads with prepare create or add file fields to the manifest',
    );
  }
  return { verifiedFiles: referencedFiles };
}

/** Build a manifest-shaped object from Hub metadata (used by prepare create). */
export function buildManifestFromHub({
  fixtureId,
  changesets,
  target,
  checkpoint,
  baselineFileSize,
  source,
  repository,
  createdAt = new Date().toISOString(),
}) {
  const count = changesets.length;
  if (count === 0) {
    throw new BenchError('MANIFEST_INVALID', 'Hub reported no changesets; nothing to benchmark');
  }
  const normalizedChangesets = changesets.map((entry) => ({
    index: entry.index,
    id: entry.id,
    parentId: entry.parentId ?? '',
    fileSize: entry.fileSize,
    ...(entry.sha256 ? { sha256: entry.sha256 } : {}),
  }));
  const head = normalizedChangesets[normalizedChangesets.length - 1];
  const targetRef = target ?? { id: head.id, index: head.index };
  return {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    kind: FIXTURE_KIND,
    fixtureId,
    createdAt,
    changesetCount: count,
    baseline: {
      checkpointIndex: 0,
      ...(baselineFileSize === undefined ? {} : { fileSize: baselineFileSize }),
    },
    checkpoint: checkpoint ?? { available: false },
    changesets: normalizedChangesets,
    target: targetRef,
    head: { id: head.id, index: head.index },
    source,
    repository,
  };
}

export function assertManifestFileExists(manifestPath) {
  if (!existsSync(manifestPath)) {
    throw new BenchError('FILE_NOT_FOUND', `manifest not found: ${manifestPath}`, { exitCode: 3 });
  }
  return manifestPath;
}
