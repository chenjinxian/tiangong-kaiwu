#!/usr/bin/env node
/**
 * Pure logic for the isolated PostgreSQL PITR + object-versioning drill.
 *
 * This module performs no Docker/HTTP/filesystem I/O. It owns:
 *   - isolation/port/volume checks (reusing the Phase A drill-core guards);
 *   - S3 version-list XML parsing and recovery-target version selection;
 *   - cross-store (DB row <-> object version) reconciliation;
 *   - PITR restore assessment and RPO/RTO arithmetic;
 *   - local drill report construction/validation.
 *
 * Hard rule: this is a LOCAL/LAN drill. A passing report can prove that the
 * mechanism worked on the configured isolated stack for one run. It can never
 * set `productionDisasterRecoveryProven`, `g1Item12Closed`, or `gateClaim` to
 * true, and the validator rejects any report that tries.
 */

import {
  MAIN_PROJECT_NAME,
  isDrillProjectName,
  isMainProjectName,
  isPathInside,
  samePath,
  findReservedPortConflicts,
} from './drill-core.mjs';

export const PITR_SCHEMA_VERSION = 1;
export const PITR_REPORT_KIND = 'tiangong-kaiwu-pitr-local-drill-report';
export const PITR_STATE_KIND = 'tiangong-kaiwu-pitr-local-drill-state';

export const RPO_TARGET_SECONDS = 300;
export const RTO_TARGET_SECONDS = 3600;
export const PITR_TARGET_TOLERANCE_SECONDS = 60;

export const POSTGRES_IMAGE = 'postgres:17-alpine';
export const S3MOCK_IMAGE =
  'adobe/s3mock@sha256:ab01a6946750f451ca215a47e91030695b260e4003b8a5a6201d25029b8fca92';
export const ARCHIVE_TIMEOUT_SECONDS = 60;
export const ARCHIVE_COMMAND = 'test ! -f /wal-archive/%f && cp %p /wal-archive/%f';

export const DEFAULT_PITR_PROJECT = 'tiangong-kaiwu-drill-pitr';
export const DEFAULT_PITR_ID_PREFIX = 'pitr';

export const PITR_OBJECT_KEYS = Object.freeze([
  'dr/obj-01',
  'dr/obj-02',
  'dr/obj-03',
  'dr/obj-04',
  'dr/obj-05',
  'dr/obj-06',
]);

export const PITR_DB_SCHEMA = Object.freeze({
  schemaVersion: '1',
  table: 'dr_objects',
  markerTable: 'dr_markers',
  schemaTable: 'dr_schema',
});

export const EXIT_STATUSES = Object.freeze(['passed', 'failed', 'partial']);

export class PitrCoreError extends Error {
  constructor(message, code = 'pitr-core-error') {
    super(message);
    this.name = 'PitrCoreError';
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Time and hashing helpers                                           */
/* ------------------------------------------------------------------ */

export function utcMs(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

export function roundSeconds(ms) {
  if (!Number.isFinite(ms)) return null;
  return Math.round((ms / 1000) * 1000) / 1000;
}

export function secondsBetween(startIso, endIso) {
  const start = utcMs(startIso);
  const end = utcMs(endIso);
  if (start === null || end === null) return null;
  return roundSeconds(end - start);
}

/* ------------------------------------------------------------------ */
/* Isolation and ports                                                */
/* ------------------------------------------------------------------ */

/**
 * PITR drill ports. PostgreSQL and S3Mock live in a high block disjoint from
 * the main stack and from the Phase A drill (15400/20500). offset 0..9 lets a
 * second isolated drill run without port/volume collisions.
 */
export function computePitrPorts(offset = 0) {
  if (!Number.isInteger(offset) || offset < 0 || offset > 9) {
    throw new PitrCoreError('port offset must be an integer between 0 and 9', 'invalid-port-offset');
  }
  const shift = offset * 100;
  return {
    postgres: 25432 + shift,
    restorePostgres: 25433 + shift,
    objectStore: 29090 + shift,
  };
}

export function isPitrProjectName(name) {
  return isDrillProjectName(name) && !isMainProjectName(name);
}

export function assertPitrProjectName(name) {
  if (isMainProjectName(name)) {
    throw new PitrCoreError(
      `refusing to target the main compose project '${MAIN_PROJECT_NAME}'`,
      'main-project',
    );
  }
  if (!isDrillProjectName(name)) {
    throw new PitrCoreError(
      `invalid drill project name '${name}'; expected a 'tiangong-kaiwu-drill' prefix`,
      'invalid-project',
    );
  }
  return name;
}

export function expectedPitrVolumes(projectName) {
  return [
    `${projectName}-pgdata-source`,
    `${projectName}-wal-archive`,
    `${projectName}-basebackup`,
    `${projectName}-s3mock-data`,
    `${projectName}-pgdata-restore`,
  ];
}

/**
 * Verify a drill workspace before any Docker operation. Mirrors the Phase A
 * guard: project must be a drill project, workspace under <repo>/.drill,
 * compose/env must be workspace-local, volumes/ports/network must be the exact
 * isolated plan, and the repository root compose/.env are refused.
 */
export function verifyPitrIsolation(meta, context = {}) {
  const repoRoot = String(context.repoRoot ?? process.cwd());
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail: String(detail) });

  const projectName = String(meta?.projectName ?? '');
  add('project-name', isPitrProjectName(projectName),
    isPitrProjectName(projectName) ? projectName : `invalid drill project: '${projectName}'`);

  const workspace = meta?.workspace ? String(meta.workspace) : '';
  const drillRoot = `${repoRoot.replace(/[\\/]+$/, '')}/.drill`;
  add('workspace-location', workspace !== '' && isPathInside(workspace, drillRoot),
    workspace || 'missing workspace');

  const expectedCompose = workspace ? `${workspace}/docker-compose.yml` : '';
  add('compose-file', Boolean(expectedCompose) && samePath(meta?.composeFile, expectedCompose),
    String(meta?.composeFile ?? 'missing composeFile'));

  const expectedEnv = workspace ? `${workspace}/.env` : '';
  add('env-file', Boolean(expectedEnv) && samePath(meta?.envFile, expectedEnv),
    String(meta?.envFile ?? 'missing envFile'));

  let ports = null;
  try {
    ports = computePitrPorts(Number(meta?.portOffset ?? 0));
  } catch {
    ports = null;
  }
  const actualPorts = meta?.ports ?? {};
  const portsOk = Boolean(ports) &&
    actualPorts.postgres === ports.postgres &&
    actualPorts.restorePostgres === ports.restorePostgres &&
    actualPorts.objectStore === ports.objectStore &&
    findReservedPortConflicts(actualPorts).length === 0;
  add('ports', portsOk, `${JSON.stringify(actualPorts)} expected ${JSON.stringify(ports)}`);

  const expectedVolumes = expectedPitrVolumes(projectName);
  const actualVolumes = Array.isArray(meta?.volumes) ? meta.volumes.map(String) : [];
  const volumesOk = actualVolumes.length === expectedVolumes.length &&
    expectedVolumes.every((volume) => actualVolumes.includes(volume));
  add('volumes', volumesOk, actualVolumes.join(', ') || 'missing volumes');

  add('network', String(meta?.network ?? '') === `${projectName}-net`,
    String(meta?.network ?? 'missing network'));

  add('not-main-compose',
    Boolean(meta?.composeFile) && !samePath(meta.composeFile, `${repoRoot}/docker-compose.yml`),
    'compose file must not be the repository root docker-compose.yml');
  add('not-main-env',
    Boolean(meta?.envFile) && !samePath(meta.envFile, `${repoRoot}/.env`),
    'env file must not be the repository root .env');
  add('not-main-project', !isMainProjectName(projectName), `project=${projectName}`);

  const errors = checks.filter((check) => !check.ok).map((check) => `${check.name}: ${check.detail}`);
  return { ok: errors.length === 0, checks, errors };
}

export function buildPitrEnvValues({ projectName, drillId, ports, password }) {
  assertPitrProjectName(projectName);
  if (typeof password !== 'string' || password.length < 24) {
    throw new PitrCoreError('drill database password must be at least 24 characters', 'weak-password');
  }
  const resolved = ports ?? computePitrPorts(0);
  return {
    PITR_PROJECT_NAME: projectName,
    PITR_DRILL_ID: drillId,
    PITR_PG_PORT: String(resolved.postgres),
    PITR_RESTORE_PG_PORT: String(resolved.restorePostgres),
    PITR_S3_PORT: String(resolved.objectStore),
    PITR_DB_USER: 'drill',
    PITR_DB_NAME: 'drill',
    PITR_DB_PASSWORD: password,
    PITR_POSTGRES_IMAGE: POSTGRES_IMAGE,
    PITR_S3MOCK_IMAGE: S3MOCK_IMAGE,
  };
}

/* ------------------------------------------------------------------ */
/* Seed data                                                          */
/* ------------------------------------------------------------------ */

/**
 * Deterministic object content used by both seed and verification. Contains
 * the logical key and version so a restored byte stream can be traced back to
 * an exact version without relying on object timestamps alone.
 */
export function buildObjectContent(key, version) {
  return JSON.stringify({
    drill: 'tiangong-kaiwu-g1-pitr-local',
    key,
    version,
    payload: `payload-${key.replace(/[^a-z0-9]+/gi, '-')}-v${version}`,
  });
}

export function buildSeedRow(key, version, versionId, sha256, bytes) {
  if (!PITR_OBJECT_KEYS.includes(key)) {
    throw new PitrCoreError(`unknown drill object key '${key}'`, 'unknown-object-key');
  }
  if (!Number.isInteger(version) || version < 1) {
    throw new PitrCoreError(`invalid object version '${version}'`, 'invalid-version');
  }
  if (typeof versionId !== 'string' || versionId.trim() === '') {
    throw new PitrCoreError('versionId is required', 'missing-version-id');
  }
  if (!/^[0-9a-f]{64}$/.test(String(sha256 ?? ''))) {
    throw new PitrCoreError('sha256 must be 64 lowercase hex characters', 'invalid-sha256');
  }
  if (!Number.isInteger(bytes) || bytes < 0) {
    throw new PitrCoreError('bytes must be a non-negative integer', 'invalid-bytes');
  }
  return { key, version, versionId, sha256, bytes };
}

/* ------------------------------------------------------------------ */
/* S3 XML parsing                                                     */
/* ------------------------------------------------------------------ */

const XML_ENTITIES = Object.freeze({
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
});

export function decodeXmlEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (match) => XML_ENTITIES[match] ?? match);
}

function tagText(xml, tag) {
  const match = String(xml ?? '').match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? decodeXmlEntities(match[1]) : null;
}

function parseBooleanTag(xml, tag) {
  const value = tagText(xml, tag);
  if (value === null) return null;
  return value.toLowerCase() === 'true';
}

/**
 * Parse an S3 ListObjectVersions response. S3Mock (and S3) emit <Version> and
 * <DeleteMarker> blocks; this parser is intentionally narrow and is covered by
 * unit tests, not a general XML parser.
 */
export function parseS3VersionList(xml) {
  const versions = [];
  const deleteMarkers = [];
  const versionBlocks = String(xml ?? '').matchAll(/<Version>([\s\S]*?)<\/Version>/g);
  for (const match of versionBlocks) {
    const block = match[1];
    const versionId = tagText(block, 'VersionId');
    if (!versionId) continue;
    versions.push({
      key: tagText(block, 'Key') ?? '',
      versionId,
      isLatest: parseBooleanTag(block, 'IsLatest') === true,
      lastModifiedUtc: tagText(block, 'LastModified'),
      size: Number(tagText(block, 'Size')),
      etag: (tagText(block, 'ETag') ?? '').replace(/^"|"$/g, ''),
      deleteMarker: false,
    });
  }
  const deleteBlocks = String(xml ?? '').matchAll(/<DeleteMarker>([\s\S]*?)<\/DeleteMarker>/g);
  for (const match of deleteBlocks) {
    const block = match[1];
    const versionId = tagText(block, 'VersionId');
    if (!versionId) continue;
    deleteMarkers.push({
      key: tagText(block, 'Key') ?? '',
      versionId,
      isLatest: parseBooleanTag(block, 'IsLatest') === true,
      lastModifiedUtc: tagText(block, 'LastModified'),
      deleteMarker: true,
    });
  }
  return {
    versions,
    deleteMarkers,
    isTruncated: parseBooleanTag(xml, 'IsTruncated') === true,
    nextKeyMarker: tagText(xml, 'NextKeyMarker'),
    nextVersionIdMarker: tagText(xml, 'NextVersionIdMarker'),
  };
}

/**
 * Choose, per object key, the newest non-delete-marker version whose
 * LastModified is at or before the shared recovery target (+tolerance).
 * Versions newer than the target are intentionally excluded: a matched restore
 * must not use post-target object versions.
 */
export function selectVersionsAtTarget(versions, targetUtc, { toleranceSeconds = 0 } = {}) {
  const targetMs = utcMs(targetUtc);
  if (targetMs === null) {
    throw new PitrCoreError('a concrete ISO-8601 recovery target is required', 'missing-target');
  }
  const limit = targetMs + Math.max(0, Number(toleranceSeconds) || 0) * 1000;
  const byKey = new Map();
  for (const version of versions ?? []) {
    if (!version || version.deleteMarker) continue;
    if (typeof version.key !== 'string' || version.key === '') continue;
    if (typeof version.versionId !== 'string' || version.versionId === '') continue;
    const ms = utcMs(version.lastModifiedUtc);
    if (ms === null || ms > limit) continue;
    const list = byKey.get(version.key) ?? [];
    list.push({ ...version, _ms: ms });
    byKey.set(version.key, list);
  }
  const selected = [];
  for (const key of [...byKey.keys()].sort()) {
    const list = byKey.get(key);
    list.sort((left, right) => (left._ms - right._ms) || String(left.versionId).localeCompare(String(right.versionId)));
    const chosen = list[list.length - 1];
    const { _ms, ...rest } = chosen;
    selected.push(rest);
  }
  return selected;
}

export function newestVersionUtc(versions) {
  let newest = null;
  for (const version of versions ?? []) {
    const ms = utcMs(version?.lastModifiedUtc);
    if (ms === null) continue;
    if (newest === null || ms > newest) newest = ms;
  }
  return newest === null ? null : new Date(newest).toISOString();
}

/* ------------------------------------------------------------------ */
/* psql output parsing                                                */
/* ------------------------------------------------------------------ */

/**
 * Parse `psql -t -A -F '\t'` output for dr_objects rows:
 *   id \t object_key \t version_id \t sha256 \t bytes
 */
export function parseDbRows(text) {
  const rows = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const fields = line.split('\t');
    if (fields.length !== 5) {
      throw new PitrCoreError(`dr_objects row has ${fields.length} fields, expected 5`, 'bad-db-row');
    }
    const [id, objectKey, versionId, sha256, bytesText] = fields;
    const bytes = Number(bytesText);
    if (!Number.isInteger(Number(id))) {
      throw new PitrCoreError(`dr_objects id is not an integer: '${id}'`, 'bad-db-row');
    }
    if (!/^[0-9a-f]{64}$/.test(sha256)) {
      throw new PitrCoreError(`dr_objects sha256 is invalid for '${objectKey}'`, 'bad-db-row');
    }
    if (!Number.isInteger(bytes) || bytes < 0) {
      throw new PitrCoreError(`dr_objects bytes is invalid for '${objectKey}'`, 'bad-db-row');
    }
    rows.push({ id: Number(id), objectKey, versionId, sha256, bytes });
  }
  return rows;
}

/**
 * Parse `psql -t -A -F '\t'` output for dr_markers rows:
 *   name \t created_at_iso
 */
export function parseMarkers(text) {
  const markers = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const [name, createdAtUtc] = line.split('\t');
    if (!name || utcMs(createdAtUtc) === null) {
      throw new PitrCoreError(`invalid dr_markers row '${line}'`, 'bad-marker-row');
    }
    markers.push({ name, createdAtUtc });
  }
  return markers;
}

export function parseScalar(text) {
  const value = String(text ?? '').trim();
  return value === '' ? null : value;
}

/* ------------------------------------------------------------------ */
/* Cross-store reconciliation                                         */
/* ------------------------------------------------------------------ */

/**
 * Reconcile recovered DB references with the selected object versions and the
 * restored target objects.
 *
 * `dbRows` must reference the exact manifest version; the restored copy must
 * have identical bytes/SHA-256. Copy-based restores create new destination
 * version IDs, so the source version ID is verified via the copy response and
 * recorded instead of requiring ID equality at the destination.
 */
export function compareCrossStore({
  dbRows,
  selectedVersions,
  restoredObjects,
  requestedTargetUtc,
  toleranceSeconds = PITR_TARGET_TOLERANCE_SECONDS,
} = {}) {
  const errors = [];
  const checks = [];
  const add = (id, ok, detail) => {
    checks.push({ id, ok: Boolean(ok), detail: String(detail) });
    if (!ok) errors.push({ code: id, detail: String(detail) });
  };
  const rows = Array.isArray(dbRows) ? dbRows : [];
  const manifest = Array.isArray(selectedVersions) ? selectedVersions : [];
  const restored = Array.isArray(restoredObjects) ? restoredObjects : [];
  const targetMs = utcMs(requestedTargetUtc);
  const limit = targetMs === null ? null : targetMs + Math.max(0, Number(toleranceSeconds) || 0) * 1000;

  add('db-rows-present', rows.length > 0, `recovered DB rows=${rows.length}`);
  add('manifest-present', manifest.length > 0, `selected object versions=${manifest.length}`);
  add('manifest-row-count', rows.length === manifest.length,
    `DB rows=${rows.length} manifest=${manifest.length}`);

  const manifestByKey = new Map(manifest.map((entry) => [entry.key, entry]));
  const restoredByKey = new Map(restored.map((entry) => [entry.key, entry]));
  add('restored-count', restored.length === rows.length,
    `restored objects=${restored.length} DB rows=${rows.length}`);

  for (const row of rows) {
    const entry = manifestByKey.get(row.objectKey);
    if (!entry) {
      add(`manifest-missing:${row.objectKey}`, false, 'no selected object version for DB row');
      continue;
    }
    add(`manifest-version:${row.objectKey}`, entry.versionId === row.versionId,
      `DB=${row.versionId} manifest=${entry.versionId}`);
    add(`manifest-sha256:${row.objectKey}`, entry.sha256 === row.sha256,
      `DB=${row.sha256} manifest=${entry.sha256}`);
    add(`manifest-bytes:${row.objectKey}`, Number(entry.bytes) === row.bytes,
      `DB=${row.bytes} manifest=${entry.bytes}`);
    const versionMs = utcMs(entry.lastModifiedUtc);
    add(`manifest-target:${row.objectKey}`,
      versionMs !== null && limit !== null && versionMs <= limit,
      `version=${entry.lastModifiedUtc} target=${requestedTargetUtc} tolerance=${toleranceSeconds}s`);

    const restoredObject = restoredByKey.get(row.objectKey);
    if (!restoredObject) {
      add(`restored-missing:${row.objectKey}`, false, 'object absent from restore target');
      continue;
    }
    add(`restored-source-version:${row.objectKey}`,
      restoredObject.sourceVersionId === row.versionId,
      `DB=${row.versionId} copy-source=${restoredObject.sourceVersionId ?? 'missing'}`);
    add(`restored-sha256:${row.objectKey}`, restoredObject.sha256 === row.sha256,
      `DB=${row.sha256} restored=${restoredObject.sha256 ?? 'missing'}`);
    add(`restored-bytes:${row.objectKey}`, Number(restoredObject.bytes) === row.bytes,
      `DB=${row.bytes} restored=${restoredObject.bytes}`);
    add(`restored-version-id:${row.objectKey}`,
      typeof restoredObject.versionId === 'string' && restoredObject.versionId !== '',
      `restoredVersionId=${restoredObject.versionId ?? 'missing'}`);
  }

  for (const entry of manifest) {
    add(`manifest-object-count:${entry.key}`, rows.some((row) => row.objectKey === entry.key),
      `manifest entry '${entry.key}' is not referenced by the recovered DB`);
  }

  return { ok: errors.length === 0, checks, errors };
}

/* ------------------------------------------------------------------ */
/* PITR assessment and RPO/RTO                                        */
/* ------------------------------------------------------------------ */

/**
 * Assess a PITR restore. The configured recovery target must be reached within
 * tolerance; the pre-crash marker must be present; the post-crash (unarchived)
 * marker must be absent; the target must be read-only and no longer in
 * recovery; schema/row counts must match.
 *
 * A missing loss window is a warning, not a failure: a drill that loses no
 * acknowledged edit is valid, but it does not demonstrate the recovery
 * boundary on its own.
 */
export function assessPitrRestore({
  requestedTargetUtc,
  achievedRecoveryPointUtc,
  lastAckedEditUtc,
  preMarkerName = 'pre_archive',
  boundaryMarkerName = 'pre_archive_boundary',
  postMarkerName = 'post_archive',
  preMarkerPresent,
  boundaryMarkerPresent = null,
  postMarkerPresent,
  inRecovery,
  readOnly,
  schemaVersionObserved,
  schemaVersionExpected,
  rowsExpected,
  rowsRestored,
  toleranceSeconds = PITR_TARGET_TOLERANCE_SECONDS,
} = {}) {
  const errors = [];
  const checks = [];
  const warnings = [];
  const add = (id, ok, detail) => {
    checks.push({ id, ok: Boolean(ok), detail: String(detail) });
    if (!ok) errors.push({ code: id, detail: String(detail) });
  };
  const target = utcMs(requestedTargetUtc);
  const achieved = utcMs(achievedRecoveryPointUtc);

  add('requested-target-present', target !== null, `requestedTargetUtc=${requestedTargetUtc ?? 'missing'}`);
  add('achieved-recovery-point-present', achieved !== null,
    `achievedRecoveryPointUtc=${achievedRecoveryPointUtc ?? 'missing'}`);

  let targetGapSeconds = null;
  if (target !== null && achieved !== null) {
    targetGapSeconds = roundSeconds(target - achieved);
    const toleranceMs = Math.max(0, Number(toleranceSeconds) || 0) * 1000;
    add('pitr-target-not-reached', target - achieved <= toleranceMs,
      `recovery stopped ${targetGapSeconds}s before the requested target (tolerance ${toleranceSeconds}s)`);
    add('pitr-target-not-overshot', achieved - target <= toleranceMs,
      `recovery stopped ${roundSeconds(achieved - target)}s after the requested target`);
  }

  add('pre-marker-present', preMarkerPresent === true, `${preMarkerName} present in restored DB`);
  if (boundaryMarkerPresent !== null) {
    add('boundary-marker-absent', boundaryMarkerPresent === false,
      `${boundaryMarkerName} absent from restored DB (recovery stopped at the declared target)`);
  }
  add('post-marker-absent', postMarkerPresent === false, `${postMarkerName} absent from restored DB`);
  add('restore-promoted', inRecovery === false, `pg_is_in_recovery=${inRecovery}`);
  add('restore-read-only', readOnly === true, 'restored database opened read-only');
  add('schema-version-match',
    schemaVersionObserved !== null && schemaVersionObserved !== undefined &&
      String(schemaVersionObserved) === String(schemaVersionExpected),
    `observed=${schemaVersionObserved ?? 'missing'} expected=${schemaVersionExpected ?? 'missing'}`);
  add('row-count-match', Number.isInteger(rowsExpected) && rowsExpected === rowsRestored,
    `expected=${rowsExpected} restored=${rowsRestored}`);

  const lastAcked = utcMs(lastAckedEditUtc);
  let dbLossSeconds = null;
  if (lastAcked !== null && achieved !== null) {
    dbLossSeconds = Math.max(0, roundSeconds(lastAcked - achieved));
    if (dbLossSeconds === 0) {
      warnings.push({
        code: 'no-loss-window-observed',
        detail: 'the last acknowledged edit is at or before the recovery point; this run does not demonstrate a loss boundary',
      });
    }
  } else {
    warnings.push({ code: 'last-acked-edit-missing', detail: 'lastAckedEditUtc was not recorded' });
  }

  return {
    ok: errors.length === 0,
    checks,
    errors,
    warnings,
    targetGapSeconds,
    dbLossSeconds,
  };
}

export function computeRpo({
  requestedTargetUtc,
  achievedRecoveryPointUtc,
  lastAckedEditUtc,
  newestSelectedVersionUtc,
} = {}) {
  const target = utcMs(requestedTargetUtc);
  const achieved = utcMs(achievedRecoveryPointUtc);
  const lastAcked = utcMs(lastAckedEditUtc);
  const newestObject = utcMs(newestSelectedVersionUtc);
  const targetGapSeconds = target === null || achieved === null ? null : roundSeconds(target - achieved);
  const dbLossSeconds = lastAcked === null || achieved === null ? null : Math.max(0, roundSeconds(lastAcked - achieved));
  const objectLossSeconds = target === null || newestObject === null ? null : Math.max(0, roundSeconds(target - newestObject));
  const components = [dbLossSeconds, objectLossSeconds].filter((value) => value !== null);
  const combinedSeconds = components.length === 0 ? null : Math.max(...components);
  return { targetGapSeconds, dbLossSeconds, objectLossSeconds, combinedSeconds };
}

export function computeRto({ announcedAtUtc, verifiedAtUtc } = {}) {
  const announced = utcMs(announcedAtUtc);
  const verified = utcMs(verifiedAtUtc);
  if (announced === null || verified === null) return { measuredSeconds: null };
  return { measuredSeconds: roundSeconds(verified - announced) };
}

/* ------------------------------------------------------------------ */
/* Report validation                                                  */
/* ------------------------------------------------------------------ */

const SHA256_RE = /^[0-9a-f]{64}$/;

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function checkAllTrue(items) {
  return Array.isArray(items) && items.length > 0 && items.every((item) => item?.ok === true);
}

/**
 * Validate a local PITR drill report. This validator cannot prove that a drill
 * happened; it enforces internal consistency and the honesty boundary:
 * production/Gate claims are forbidden and local target claims must follow the
 * measured values and checks.
 */
export function validatePitrReport(report) {
  const errors = [];
  const add = (message) => errors.push(message);
  if (!report || typeof report !== 'object') return { ok: false, errors: ['report is not an object'] };
  if (report.schemaVersion !== PITR_SCHEMA_VERSION) add('schemaVersion must be 1');
  if (report.kind !== PITR_REPORT_KIND) add(`kind must be '${PITR_REPORT_KIND}'`);
  if (!EXIT_STATUSES.includes(report.status)) add(`invalid status: ${report.status}`);
  if (!isNonEmptyString(report.drillId)) add('drillId is required');
  if (!isPitrProjectName(report.projectName)) add(`invalid drill project: ${report.projectName}`);
  if (!isNonEmptyString(report.generatedAtUtc)) add('generatedAtUtc is required');

  const passed = report.status === 'passed';
  const isolationChecks = report.isolation?.checks ?? [];
  if (!Array.isArray(isolationChecks) || isolationChecks.length === 0) {
    add('isolation.checks must be a non-empty array');
  }
  if (passed && !checkAllTrue(isolationChecks)) add('all isolation checks must pass');
  if (report.isolation?.mainProjectUntouched !== true) add('isolation.mainProjectUntouched must be true');
  // Other compose projects may legitimately change during a local drill
  // (unrelated development activity). The runner never targets them; any
  // change is recorded but does not invalidate this drill's own evidence.

  for (const field of ['startedAtUtc', 'finishedAtUtc']) {
    if (utcMs(report.timings?.[field]) === null) add(`timings.${field} is required`);
  }
  if (passed && utcMs(report.timings?.disasterDeclaredAtUtc) === null) {
    add('timings.disasterDeclaredAtUtc is required for a passed report');
  }
  if (!Array.isArray(report.timings?.phases) || report.timings.phases.length === 0) {
    add('timings.phases must be a non-empty array');
  }
  if (passed) {
    for (const phase of report.timings?.phases ?? []) {
      if (phase?.status !== 'passed' && phase?.status !== 'skipped') {
        add(`phase '${phase?.name ?? '?'}' must be passed or skipped for a passed report`);
      }
    }
  }

  const database = report.database ?? {};
  const dbChecks = database.checks ?? [];
  if (passed && !checkAllTrue(dbChecks)) add('all database checks must pass');
  if (passed && database.integrity?.ok !== true) add('database.integrity.ok must be true');
  if (passed && utcMs(database.target?.requestedTargetUtc) === null) {
    add('database.target.requestedTargetUtc is required for a passed report');
  }
  if (passed && utcMs(database.target?.achievedRecoveryPointUtc) === null) {
    add('database.target.achievedRecoveryPointUtc is required for a passed report');
  }
  if (passed && database.target?.inRecovery !== false) add('database.target.inRecovery must be false');
  if (passed && database.target?.readOnly !== true) add('database.target.readOnly must be true');
  if (passed && database.markers?.preArchive?.present !== true) add('pre_archive marker must be present');
  if (passed && database.markers?.targetBoundary?.present !== false) {
    add('pre_archive_boundary marker must be absent (target must stop before it)');
  }
  if (passed && database.markers?.postArchive?.present !== false) add('post_archive marker must be absent');
  if (passed && !Number.isInteger(database.rows?.expected)) add('database.rows.expected is required');
  if (passed && database.rows?.expected !== database.rows?.restored) add('restored row count must match');

  const objectStore = report.objectStore ?? {};
  if (passed && objectStore.versioning?.source !== 'Enabled') add('source bucket versioning must be Enabled');
  if (passed && objectStore.versioning?.restore !== 'Enabled') add('restore bucket versioning must be Enabled');
  if (passed && objectStore.lossSimulation?.deleteMarkersCreated !== true) {
    add('object-loss simulation must create delete markers');
  }
  if (passed && objectStore.lossSimulation?.versionsStillReadable !== true) {
    add('pre-delete object versions must remain readable');
  }
  if (passed && objectStore.restore?.objectsExpected !== objectStore.restore?.objectsCopied) {
    add('restored object count must match the declared set');
  }
  if (passed && objectStore.restore?.checksumsVerified !== true) add('object checksums must verify');
  if (passed && objectStore.restore?.sourceVersionIdsVerified !== true) {
    add('source version IDs must be verified through the copy response');
  }
  if (passed && objectStore.restore?.restoredVersionIdsNew !== true) {
    add('copy-based restore must record that destination version IDs are new');
  }
  if (passed && !Array.isArray(objectStore.manifest?.versions)) add('object manifest versions are required');
  if (passed && objectStore.manifest?.versions?.length !== database.rows?.restored) {
    add('manifest version count must match restored DB rows');
  }

  const integrity = report.integrity ?? {};
  if (passed && !checkAllTrue(integrity.checks)) add('all integrity checks must pass');
  if (passed && (!Array.isArray(integrity.errors) || integrity.errors.length > 0)) {
    add('integrity.errors must be empty for a passed report');
  }
  if (passed && integrity.crossStoreReconciliationPassed !== true) {
    add('cross-store reconciliation must pass');
  }

  const rpo = report.rpo ?? {};
  if (rpo.targetSeconds !== RPO_TARGET_SECONDS) add(`rpo.targetSeconds must be ${RPO_TARGET_SECONDS}`);
  if (passed && rpo.evidenceComplete !== true) add('rpo.evidenceComplete must be true for a passed report');
  const recomputedRpo = computeRpo({
    requestedTargetUtc: database.target?.requestedTargetUtc,
    achievedRecoveryPointUtc: database.target?.achievedRecoveryPointUtc,
    lastAckedEditUtc: database.markers?.postArchive?.createdAtUtc,
    newestSelectedVersionUtc: objectStore.manifest?.newestSelectedVersionUtc,
  });
  for (const field of ['targetGapSeconds', 'dbLossSeconds', 'objectLossSeconds', 'combinedSeconds']) {
    const declared = rpo[field];
    const expected = recomputedRpo[field];
    if (expected === null) {
      if (passed) add(`rpo.${field} could not be computed`);
    } else if (declared !== expected) {
      add(`rpo.${field} must equal ${expected} (declared ${declared})`);
    }
  }
  if (passed) {
    if (typeof rpo.combinedSeconds !== 'number' || rpo.combinedSeconds < 0) {
      add('rpo.combinedSeconds must be a non-negative number');
    } else {
      const within = rpo.combinedSeconds <= RPO_TARGET_SECONDS;
      if (rpo.withinTargetThisRun !== within) add('rpo.withinTargetThisRun must match combinedSeconds <= target');
    }
    if (rpo.archiveTimeoutBoundSeconds !== ARCHIVE_TIMEOUT_SECONDS) {
      add(`rpo.archiveTimeoutBoundSeconds must be ${ARCHIVE_TIMEOUT_SECONDS}`);
    }
  }

  const rto = report.rto ?? {};
  if (rto.targetSeconds !== RTO_TARGET_SECONDS) add(`rto.targetSeconds must be ${RTO_TARGET_SECONDS}`);
  if (passed && rto.evidenceComplete !== true) add('rto.evidenceComplete must be true for a passed report');
  const recomputedRto = computeRto({
    announcedAtUtc: rto.announcedAtUtc,
    verifiedAtUtc: rto.verifiedAtUtc,
  });
  if (recomputedRto.measuredSeconds === null) {
    if (passed) add('rto.measuredSeconds could not be computed');
  } else if (rto.measuredSeconds !== recomputedRto.measuredSeconds) {
    add(`rto.measuredSeconds must equal ${recomputedRto.measuredSeconds}`);
  }
  if (passed && typeof rto.measuredSeconds === 'number') {
    const within = rto.measuredSeconds <= RTO_TARGET_SECONDS;
    if (rto.withinTargetThisRun !== within) add('rto.withinTargetThisRun must match measuredSeconds <= target');
  }

  const claims = report.claims ?? {};
  if (claims.productionDisasterRecoveryProven !== false) {
    add('claims.productionDisasterRecoveryProven must be false for a local drill');
  }
  if (claims.g1Item12Closed !== false) add('claims.g1Item12Closed must be false for a local drill');
  if (claims.gateClaim !== false) add('claims.gateClaim must be false');
  if (claims.retentionEnforcementProven !== false &&
    objectStore.retention?.enforcementSupported !== true) {
    add('claims.retentionEnforcementProven cannot be true when the store does not enforce retention');
  }
  if (!passed) {
    for (const claim of ['localPitrProven', 'localObjectVersioningProven', 'localJointRestoreProven',
      'rpoTargetAchievedThisRun', 'rtoTargetAchievedThisRun']) {
      if (claims[claim] !== false) add(`claims.${claim} must be false unless status is passed`);
    }
  } else {
    if (claims.localPitrProven !== true) add('claims.localPitrProven must be true for a passed PITR drill');
    if (claims.localObjectVersioningProven !== true) {
      add('claims.localObjectVersioningProven must be true for a passed object-versioning drill');
    }
    if (claims.localJointRestoreProven !== true) {
      add('claims.localJointRestoreProven must be true for a passed joint restore drill');
    }
    if (claims.rpoTargetAchievedThisRun !== rpo.withinTargetThisRun) {
      add('claims.rpoTargetAchievedThisRun must match rpo.withinTargetThisRun');
    }
    if (claims.rtoTargetAchievedThisRun !== rto.withinTargetThisRun) {
      add('claims.rtoTargetAchievedThisRun must match rto.withinTargetThisRun');
    }
  }

  if (!Array.isArray(report.limitations) || report.limitations.length === 0) {
    add('limitations must record the local/emulator boundaries');
  } else {
    const text = report.limitations.join(' ').toLowerCase();
    if (!text.includes('local') && !text.includes('本地')) {
      add('limitations must state that this is a local drill');
    }
    if (!text.includes('production')) add('limitations must state the production boundary');
  }
  if (report.cleanup?.performed !== true) add('cleanup.performed must be true for a final report');
  if (passed && report.cleanup?.volumesDeleted !== true) {
    add('cleanup.volumesDeleted must be true for a passed report');
  }
  if (!Array.isArray(report.cleanup?.residualResources)) add('cleanup.residualResources must be an array');
  if (!Array.isArray(report.evidenceFiles) || report.evidenceFiles.length === 0) {
    add('evidenceFiles must record at least the report itself');
  } else {
    for (const file of report.evidenceFiles) {
      if (!isNonEmptyString(file?.path) || !SHA256_RE.test(String(file?.sha256 ?? ''))) {
        add(`evidenceFiles entry is invalid: ${JSON.stringify(file)}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* Report skeleton                                                    */
/* ------------------------------------------------------------------ */

export function localLimitations() {
  return [
    'Local/LAN isolated Docker drill only: single-node PostgreSQL and a single Node process; no HA, failover, replication, or cross-region evidence.',
    'Object storage is Adobe S3Mock (S3 emulator), not a production object store; versioning and per-version reads are exercised, but object-lock retention enforcement is not.',
    'The measured RPO/RTO are single-run values on a tiny data set; they do not prove sustained compliance, production scale, or business acceptance.',
    'The database schema is a drill-owned table set (dr_schema/dr_objects/dr_markers), not the application Hub/MS schema or changeset/checkpoint chain.',
    'No production provider, credential, customer object, backup repository, or private evidence is included in this report.',
    'This drill cannot close G1 item 12 by itself: production-grade PITR/object-versioning evidence, retention enforcement, HITL sign-off, and provider selection remain open.',
  ];
}

export function buildEmptyReportSkeleton({ drillId, projectName, generatedAtUtc = new Date().toISOString() }) {
  return {
    schemaVersion: PITR_SCHEMA_VERSION,
    kind: PITR_REPORT_KIND,
    drillId,
    projectName,
    generatedAtUtc,
    status: 'failed',
    environment: {
      kind: 'local-docker',
      isolation: 'isolated-compose-project',
      postgresImage: POSTGRES_IMAGE,
      objectStoreImage: S3MOCK_IMAGE,
      objectStoreKind: 's3-emulator',
      config: {
        walLevel: 'replica',
        archiveMode: 'on',
        archiveTimeoutSeconds: ARCHIVE_TIMEOUT_SECONDS,
        archiveCommand: ARCHIVE_COMMAND,
      },
    },
    isolation: { checks: [], mainProjectUntouched: true, otherProjectsSnapshot: { unchanged: true, added: [], removed: [] } },
    timings: { phases: [] },
    database: { checks: [], integrity: { ok: false }, markers: {}, rows: {} },
    objectStore: { versioning: {}, retention: {}, manifest: { versions: [] }, restore: {}, lossSimulation: {} },
    integrity: { checks: [], errors: [], crossStoreReconciliationPassed: false },
    rpo: { targetSeconds: RPO_TARGET_SECONDS, archiveTimeoutBoundSeconds: ARCHIVE_TIMEOUT_SECONDS },
    rto: { targetSeconds: RTO_TARGET_SECONDS },
    claims: {
      localPitrProven: false,
      localObjectVersioningProven: false,
      localJointRestoreProven: false,
      retentionEnforcementProven: false,
      rpoTargetAchievedThisRun: false,
      rtoTargetAchievedThisRun: false,
      productionDisasterRecoveryProven: false,
      g1Item12Closed: false,
      gateClaim: false,
    },
    limitations: localLimitations(),
    cleanup: { performed: false, volumesDeleted: false, workspaceRetained: true, residualResources: [] },
    evidenceFiles: [],
  };
}
