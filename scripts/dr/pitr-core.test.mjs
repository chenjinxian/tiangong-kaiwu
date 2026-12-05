#!/usr/bin/env node
/**
 * Pure unit tests for the local PITR + object-versioning drill.
 *
 * Run: node --test scripts/dr/pitr-core.test.mjs
 *
 * No Docker, network, PostgreSQL, or object store is contacted.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ARCHIVE_TIMEOUT_SECONDS,
  PITR_OBJECT_KEYS,
  PITR_REPORT_KIND,
  PITR_SCHEMA_VERSION,
  RPO_TARGET_SECONDS,
  RTO_TARGET_SECONDS,
  PitrCoreError,
  assessPitrRestore,
  assertPitrProjectName,
  buildEmptyReportSkeleton,
  buildObjectContent,
  buildPitrEnvValues,
  compareCrossStore,
  computePitrPorts,
  computeRpo,
  computeRto,
  expectedPitrVolumes,
  newestVersionUtc,
  parseDbRows,
  parseMarkers,
  parseS3VersionList,
  selectVersionsAtTarget,
  validatePitrReport,
  verifyPitrIsolation,
} from './pitr-core.mjs';

const HEX = 'a'.repeat(64);
const HEX_B = 'b'.repeat(64);

function version(key, versionId, lastModifiedUtc, { size = 10, etag = 'etag', isLatest = false } = {}) {
  return {
    key,
    versionId,
    isLatest,
    lastModifiedUtc,
    size,
    etag,
    deleteMarker: false,
  };
}

function marker(key, versionId, lastModifiedUtc) {
  return { key, versionId, isLatest: true, lastModifiedUtc, deleteMarker: true };
}

function manifestEntries() {
  return PITR_OBJECT_KEYS.map((key, index) => ({
    key,
    versionId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    lastModifiedUtc: '2026-12-05T03:59:59.000Z',
    sha256: index === 0 ? HEX : HEX_B,
    bytes: 100 + index,
  }));
}

function dbRowsFromManifest(entries) {
  return entries.map((entry, index) => ({
    id: index + 1,
    objectKey: entry.key,
    versionId: entry.versionId,
    sha256: entry.sha256,
    bytes: entry.bytes,
  }));
}

function restoredFromManifest(entries) {
  return entries.map((entry, index) => ({
    key: entry.key,
    sourceVersionId: entry.versionId,
    versionId: `restored-${index}`,
    sha256: entry.sha256,
    bytes: entry.bytes,
  }));
}

function validReport(overrides = {}) {
  const entries = manifestEntries();
  const report = buildEmptyReportSkeleton({
    drillId: 'pitr-test-01',
    projectName: 'tiangong-kaiwu-drill-pitr',
    generatedAtUtc: '2026-12-05T04:02:00.000Z',
  });
  report.status = 'passed';
  report.isolation = {
    checks: [{ name: 'project-name', ok: true, detail: 'ok' }],
    mainProjectUntouched: true,
    otherProjectsSnapshot: { unchanged: true, added: [], removed: [] },
  };
  report.timings = {
    startedAtUtc: '2026-12-05T03:58:00.000Z',
    disasterDeclaredAtUtc: '2026-12-05T04:01:00.000Z',
    verifiedAtUtc: '2026-12-05T04:01:20.000Z',
    finishedAtUtc: '2026-12-05T04:01:30.000Z',
    phases: [{ name: 'preflight', status: 'passed' }, { name: 'restore', status: 'passed' }],
  };
  report.database = {
    checks: [{ id: 'pitr:pre-marker-present', ok: true, detail: 'ok' }],
    integrity: { ok: true, warnings: [], errors: [] },
    target: {
      requestedTargetUtc: '2026-12-05T04:00:01.000Z',
      achievedRecoveryPointUtc: '2026-12-05T04:00:00.500Z',
      inRecovery: false,
      readOnly: true,
    },
    markers: {
      preArchive: { name: 'pre_archive', createdAtUtc: '2026-12-05T04:00:00.000Z', present: true },
      targetBoundary: { name: 'pre_archive_boundary', createdAtUtc: '2026-12-05T04:00:00.500Z', present: false },
      postArchive: { name: 'post_archive', createdAtUtc: '2026-12-05T04:00:05.000Z', present: false },
    },
    schema: { expected: '1', observed: '1' },
    rows: { expected: 6, restored: 6, objects: dbRowsFromManifest(entries) },
  };
  const rpo = computeRpo({
    requestedTargetUtc: report.database.target.requestedTargetUtc,
    achievedRecoveryPointUtc: report.database.target.achievedRecoveryPointUtc,
    lastAckedEditUtc: report.database.markers.postArchive.createdAtUtc,
    newestSelectedVersionUtc: '2026-12-05T03:59:59.000Z',
  });
  const rto = computeRto({
    announcedAtUtc: report.timings.disasterDeclaredAtUtc,
    verifiedAtUtc: report.timings.verifiedAtUtc,
  });
  report.objectStore = {
    versioning: { source: 'Enabled', restore: 'Enabled' },
    retention: {
      objectLockRequested: true,
      objectLockStatus: 'Enabled',
      mode: 'GOVERNANCE',
      metadataVerified: true,
      enforcementSupported: false,
    },
    manifest: {
      versions: entries,
      newestSelectedVersionUtc: '2026-12-05T03:59:59.000Z',
      postTargetVersionsExcluded: [],
    },
    lossSimulation: { deleteMarkersCreated: true, deleteMarkerCount: 6, versionsStillReadable: true },
    restore: {
      objectsExpected: 6,
      objectsCopied: 6,
      checksumsVerified: true,
      sourceVersionIdsVerified: true,
      restoredVersionIdsNew: true,
      objects: restoredFromManifest(entries),
    },
  };
  report.integrity = {
    checks: [{ id: 'cross-store:db-rows-present', ok: true, detail: 'ok' }],
    errors: [],
    crossStoreReconciliationPassed: true,
  };
  report.rpo = {
    targetSeconds: RPO_TARGET_SECONDS,
    method: 'test',
    requestedTargetUtc: report.database.target.requestedTargetUtc,
    achievedRecoveryPointUtc: report.database.target.achievedRecoveryPointUtc,
    lastAckedEditUtc: report.database.markers.postArchive.createdAtUtc,
    newestUsedObjectVersionUtc: '2026-12-05T03:59:59.000Z',
    targetGapSeconds: rpo.targetGapSeconds,
    dbLossSeconds: rpo.dbLossSeconds,
    objectLossSeconds: rpo.objectLossSeconds,
    combinedSeconds: rpo.combinedSeconds,
    archiveTimeoutBoundSeconds: ARCHIVE_TIMEOUT_SECONDS,
    withinTargetThisRun: rpo.combinedSeconds <= RPO_TARGET_SECONDS,
    evidenceComplete: true,
    note: 'test',
  };
  report.rto = {
    targetSeconds: RTO_TARGET_SECONDS,
    announcedAtUtc: report.timings.disasterDeclaredAtUtc,
    verifiedAtUtc: report.timings.verifiedAtUtc,
    measuredSeconds: rto.measuredSeconds,
    withinTargetThisRun: rto.measuredSeconds <= RTO_TARGET_SECONDS,
    evidenceComplete: true,
    note: 'test',
  };
  report.claims = {
    localPitrProven: true,
    localObjectVersioningProven: true,
    localJointRestoreProven: true,
    retentionEnforcementProven: false,
    rpoTargetAchievedThisRun: report.rpo.withinTargetThisRun,
    rtoTargetAchievedThisRun: report.rto.withinTargetThisRun,
    productionDisasterRecoveryProven: false,
    g1Item12Closed: false,
    gateClaim: false,
  };
  report.cleanup = { performed: true, volumesDeleted: true, workspaceRetained: true, residualResources: [] };
  report.evidenceFiles = [{ path: 'evidence/state.json', sha256: HEX }];
  return { ...report, ...overrides };
}

/* ------------------------------------------------------------------ */
/* Isolation                                                          */
/* ------------------------------------------------------------------ */

test('computePitrPorts uses a high isolated block and validates offset', () => {
  assert.deepEqual(computePitrPorts(0), { postgres: 25432, restorePostgres: 25433, objectStore: 29090 });
  assert.deepEqual(computePitrPorts(3), { postgres: 25732, restorePostgres: 25733, objectStore: 29390 });
  assert.throws(() => computePitrPorts(-1), PitrCoreError);
  assert.throws(() => computePitrPorts(10), PitrCoreError);
  assert.throws(() => computePitrPorts(1.5), PitrCoreError);
});

test('assertPitrProjectName refuses the main project and non-drill names', () => {
  assert.equal(assertPitrProjectName('tiangong-kaiwu-drill-pitr'), 'tiangong-kaiwu-drill-pitr');
  assert.throws(() => assertPitrProjectName('tiangong-kaiwu'), /main compose project/);
  assert.throws(() => assertPitrProjectName('pitr-local'), /invalid drill project/);
});

test('verifyPitrIsolation accepts a complete isolated workspace and rejects drift', () => {
  const repoRoot = 'D:\\repo';
  const projectName = 'tiangong-kaiwu-drill-pitr';
  const workspace = `${repoRoot}\\.drill\\pitr-test`;
  const ports = computePitrPorts(2);
  const meta = {
    projectName,
    drillId: 'pitr-test',
    workspace,
    composeFile: `${workspace}\\docker-compose.yml`,
    envFile: `${workspace}\\.env`,
    portOffset: 2,
    ports,
    volumes: expectedPitrVolumes(projectName),
    network: `${projectName}-net`,
  };
  const accepted = verifyPitrIsolation(meta, { repoRoot });
  assert.equal(accepted.ok, true, accepted.errors.join('; '));

  const wrongPorts = verifyPitrIsolation({ ...meta, ports: { ...ports, postgres: 5432 } }, { repoRoot });
  assert.equal(wrongPorts.ok, false);
  assert.match(wrongPorts.errors.join(' '), /ports/);

  const mainProject = verifyPitrIsolation({ ...meta, projectName: 'tiangong-kaiwu' }, { repoRoot });
  assert.equal(mainProject.ok, false);

  const outside = verifyPitrIsolation({
    ...meta,
    workspace: 'D:\\other',
    composeFile: 'D:\\other\\docker-compose.yml',
    envFile: 'D:\\other\\.env',
  }, { repoRoot });
  assert.equal(outside.ok, false);
  assert.match(outside.errors.join(' '), /workspace-location/);
});

test('buildPitrEnvValues rejects weak passwords and emits no main-stack names', () => {
  const env = buildPitrEnvValues({
    projectName: 'tiangong-kaiwu-drill-pitr',
    drillId: 'pitr-test',
    ports: computePitrPorts(0),
    password: 'x'.repeat(32),
  });
  assert.equal(env.PITR_PROJECT_NAME, 'tiangong-kaiwu-drill-pitr');
  assert.equal(env.PITR_PG_PORT, '25432');
  assert.equal(env.PITR_RESTORE_PG_PORT, '25433');
  assert.equal(env.PITR_S3_PORT, '29090');
  assert.equal(env.PITR_DB_USER, 'drill');
  assert.throws(() => buildPitrEnvValues({
    projectName: 'tiangong-kaiwu-drill-pitr',
    drillId: 'pitr-test',
    ports: computePitrPorts(0),
    password: 'short',
  }), /at least 24/);
  assert.throws(() => buildPitrEnvValues({
    projectName: 'tiangong-kaiwu',
    drillId: 'pitr-test',
    ports: computePitrPorts(0),
    password: 'x'.repeat(32),
  }), /main compose project/);
});

/* ------------------------------------------------------------------ */
/* Seed and S3 parsing                                                */
/* ------------------------------------------------------------------ */

test('buildObjectContent is deterministic and version-specific', () => {
  const v1 = buildObjectContent('dr/obj-01', 1);
  const v2 = buildObjectContent('dr/obj-01', 2);
  assert.equal(v1, buildObjectContent('dr/obj-01', 1));
  assert.notEqual(v1, v2);
  assert.match(v1, /dr\/obj-01/);
  assert.match(v2, /"version":2/);
});

test('parseS3VersionList extracts versions, delete markers, ETag and truncation', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <ListBucketResult>
    <IsTruncated>true</IsTruncated>
    <NextKeyMarker>dr/obj-02</NextKeyMarker>
    <NextVersionIdMarker>v2</NextVersionIdMarker>
    <Version>
      <Key>dr/obj-01</Key><VersionId>v1</VersionId><IsLatest>false</IsLatest>
      <LastModified>2026-12-05T03:00:00.000Z</LastModified><Size>10</Size><ETag>"abc"</ETag>
    </Version>
    <Version>
      <Key>dr/obj-01</Key><VersionId>v2</VersionId><IsLatest>true</IsLatest>
      <LastModified>2026-12-05T03:01:00.000Z</LastModified><Size>11</Size><ETag>"def"</ETag>
    </Version>
    <DeleteMarker>
      <Key>dr/obj-02</Key><VersionId>d1</VersionId><IsLatest>true</IsLatest>
      <LastModified>2026-12-05T03:02:00.000Z</LastModified>
    </DeleteMarker>
  </ListBucketResult>`;
  const parsed = parseS3VersionList(xml);
  assert.equal(parsed.versions.length, 2);
  assert.equal(parsed.deleteMarkers.length, 1);
  assert.equal(parsed.isTruncated, true);
  assert.equal(parsed.nextKeyMarker, 'dr/obj-02');
  assert.equal(parsed.nextVersionIdMarker, 'v2');
  assert.equal(parsed.versions[0].etag, 'abc');
  assert.equal(parsed.versions[0].size, 10);
  assert.equal(parsed.deleteMarkers[0].deleteMarker, true);
});

test('parseS3VersionList decodes XML entities in object keys', () => {
  const xml = '<ListBucketResult><IsTruncated>false</IsTruncated><Version>' +
    '<Key>a&amp;b</Key><VersionId>v1</VersionId><LastModified>2026-12-05T03:00:00.000Z</LastModified>' +
    '<Size>1</Size><ETag>"x"</ETag></Version></ListBucketResult>';
  assert.equal(parseS3VersionList(xml).versions[0].key, 'a&b');
});

test('selectVersionsAtTarget picks the newest version at or before the target', () => {
  const versions = [
    version('dr/obj-01', 'v1', '2026-12-05T03:00:00.000Z', { isLatest: false }),
    version('dr/obj-01', 'v2', '2026-12-05T03:01:00.000Z', { isLatest: false }),
    version('dr/obj-01', 'v3', '2026-12-05T03:03:00.000Z', { isLatest: true }),
    version('dr/obj-02', 'w1', '2026-12-05T03:00:30.000Z', { isLatest: true }),
    marker('dr/obj-02', 'delete-1', '2026-12-05T03:02:30.000Z'),
  ];
  const selected = selectVersionsAtTarget(versions, '2026-12-05T03:02:00.000Z');
  assert.deepEqual(selected.map((entry) => `${entry.key}@${entry.versionId}`), [
    'dr/obj-01@v2',
    'dr/obj-02@w1',
  ]);
  const withTolerance = selectVersionsAtTarget(versions, '2026-12-05T03:02:00.000Z', { toleranceSeconds: 61 });
  assert.equal(withTolerance.find((entry) => entry.key === 'dr/obj-01').versionId, 'v3');
  assert.throws(() => selectVersionsAtTarget(versions, 'not-a-time'), PitrCoreError);
});

test('newestVersionUtc ignores invalid timestamps', () => {
  assert.equal(newestVersionUtc([
    version('a', 'v1', '2026-12-05T03:00:00.000Z'),
    version('b', 'v2', '2026-12-05T03:01:00.000Z'),
    version('c', 'v3', 'nope'),
  ]), '2026-12-05T03:01:00.000Z');
  assert.equal(newestVersionUtc([]), null);
});

/* ------------------------------------------------------------------ */
/* psql parsing                                                       */
/* ------------------------------------------------------------------ */

test('parseDbRows validates the five-column contract', () => {
  const rows = parseDbRows(`1\tdr/obj-01\tv1\t${HEX}\t10\n2\tdr/obj-02\tv2\t${HEX_B}\t11\n`);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { id: 1, objectKey: 'dr/obj-01', versionId: 'v1', sha256: HEX, bytes: 10 });
  assert.throws(() => parseDbRows('1\tkey\tv1\tshort\t10'), /sha256/);
  assert.throws(() => parseDbRows(`1\tkey\tv1\t${HEX}`), /fields/);
  assert.throws(() => parseDbRows(`x\tkey\tv1\t${HEX}\t10`), /integer/);
  assert.throws(() => parseDbRows(`1\tkey\tv1\t${HEX}\t-1`), /bytes/);
});

test('parseMarkers validates marker timestamps', () => {
  const markers = parseMarkers('pre_archive\t2026-12-05T04:00:00.000Z\npost_archive\t2026-12-05T04:00:05.000Z\n');
  assert.equal(markers.length, 2);
  assert.throws(() => parseMarkers('pre_archive\tnope'), /invalid dr_markers/);
});

/* ------------------------------------------------------------------ */
/* Cross-store reconciliation                                         */
/* ------------------------------------------------------------------ */

test('compareCrossStore passes when DB references, manifest and restored bytes agree', () => {
  const entries = manifestEntries();
  const result = compareCrossStore({
    dbRows: dbRowsFromManifest(entries),
    selectedVersions: entries,
    restoredObjects: restoredFromManifest(entries),
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(result.checks.length > 0);
});

test('compareCrossStore rejects missing/extra objects and byte mismatches', () => {
  const entries = manifestEntries();
  const restored = restoredFromManifest(entries).slice(1);
  const missing = compareCrossStore({
    dbRows: dbRowsFromManifest(entries),
    selectedVersions: entries,
    restoredObjects: restored,
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
  });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.code.startsWith('restored-missing:')));

  const wrongSha = restoredFromManifest(entries);
  wrongSha[0] = { ...wrongSha[0], sha256: HEX_B };
  const shaResult = compareCrossStore({
    dbRows: dbRowsFromManifest(entries),
    selectedVersions: entries,
    restoredObjects: wrongSha,
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
  });
  assert.equal(shaResult.ok, false);
  assert.ok(shaResult.errors.some((error) => error.code.startsWith('restored-sha256:')));

  const wrongVersion = restoredFromManifest(entries);
  wrongVersion[0] = { ...wrongVersion[0], sourceVersionId: 'other-version' };
  const versionResult = compareCrossStore({
    dbRows: dbRowsFromManifest(entries),
    selectedVersions: entries,
    restoredObjects: wrongVersion,
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
  });
  assert.equal(versionResult.ok, false);
  assert.ok(versionResult.errors.some((error) => error.code.startsWith('restored-source-version:')));
});

test('compareCrossStore rejects a manifest version after the target', () => {
  const entries = manifestEntries().map((entry) => ({
    ...entry,
    lastModifiedUtc: '2026-12-05T04:00:30.000Z',
  }));
  const result = compareCrossStore({
    dbRows: dbRowsFromManifest(entries),
    selectedVersions: entries,
    restoredObjects: restoredFromManifest(entries),
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
    toleranceSeconds: 0,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code.startsWith('manifest-target:')));
});

/* ------------------------------------------------------------------ */
/* PITR assessment                                                    */
/* ------------------------------------------------------------------ */

const basePitrInput = Object.freeze({
  requestedTargetUtc: '2026-12-05T04:00:01.000Z',
  achievedRecoveryPointUtc: '2026-12-05T04:00:00.500Z',
  lastAckedEditUtc: '2026-12-05T04:00:05.000Z',
  preMarkerPresent: true,
  boundaryMarkerPresent: false,
  postMarkerPresent: false,
  inRecovery: false,
  readOnly: true,
  schemaVersionObserved: '1',
  schemaVersionExpected: '1',
  rowsExpected: 6,
  rowsRestored: 6,
});

test('assessPitrRestore passes a target-time restore with a lost unarchived tail', () => {
  const result = assessPitrRestore(basePitrInput);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.targetGapSeconds, 0.5);
  assert.equal(result.dbLossSeconds, 4.5);
  assert.deepEqual(result.warnings, []);
});

test('assessPitrRestore fails on post-marker replay, missing pre-marker, recovery/read-only drift', () => {
  for (const [field, value] of [
    ['postMarkerPresent', true],
    ['boundaryMarkerPresent', true],
    ['preMarkerPresent', false],
    ['inRecovery', true],
    ['readOnly', false],
    ['schemaVersionObserved', '2'],
    ['rowsRestored', 5],
  ]) {
    const result = assessPitrRestore({ ...basePitrInput, [field]: value });
    assert.equal(result.ok, false, `${field} should fail`);
    assert.ok(result.errors.length > 0);
  }
});

test('assessPitrRestore fails when the target is missed by more than tolerance', () => {
  const early = assessPitrRestore({ ...basePitrInput, achievedRecoveryPointUtc: '2026-12-05T03:58:00.000Z' });
  assert.equal(early.ok, false);
  assert.ok(early.errors.some((error) => error.code === 'pitr-target-not-reached'));
  const late = assessPitrRestore({ ...basePitrInput, achievedRecoveryPointUtc: '2026-12-05T04:03:00.000Z' });
  assert.equal(late.ok, false);
  assert.ok(late.errors.some((error) => error.code === 'pitr-target-not-overshot'));
});

test('assessPitrRestore warns when no loss window is observed', () => {
  const result = assessPitrRestore({ ...basePitrInput, lastAckedEditUtc: '2026-12-05T04:00:00.250Z' });
  assert.equal(result.ok, true);
  assert.equal(result.dbLossSeconds, 0);
  assert.ok(result.warnings.some((warning) => warning.code === 'no-loss-window-observed'));
});

/* ------------------------------------------------------------------ */
/* RPO / RTO                                                          */
/* ------------------------------------------------------------------ */

test('computeRpo uses the max of DB loss and object component gap', () => {
  const result = computeRpo({
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
    achievedRecoveryPointUtc: '2026-12-05T04:00:00.500Z',
    lastAckedEditUtc: '2026-12-05T04:00:05.000Z',
    newestSelectedVersionUtc: '2026-12-05T03:59:59.000Z',
  });
  assert.equal(result.targetGapSeconds, 0.5);
  assert.equal(result.dbLossSeconds, 4.5);
  assert.equal(result.objectLossSeconds, 2);
  assert.equal(result.combinedSeconds, 4.5);
});

test('computeRpo clamps negative loss to zero and handles missing inputs', () => {
  const result = computeRpo({
    requestedTargetUtc: '2026-12-05T04:00:01.000Z',
    achievedRecoveryPointUtc: '2026-12-05T04:00:02.000Z',
    lastAckedEditUtc: '2026-12-05T04:00:01.500Z',
    newestSelectedVersionUtc: '2026-12-05T04:00:05.000Z',
  });
  assert.equal(result.targetGapSeconds, -1);
  assert.equal(result.dbLossSeconds, 0);
  assert.equal(result.objectLossSeconds, 0);
  assert.equal(result.combinedSeconds, 0);
  assert.equal(computeRpo({}).combinedSeconds, null);
});

test('computeRto measures announcement to verification', () => {
  assert.deepEqual(computeRto({
    announcedAtUtc: '2026-12-05T04:01:00.000Z',
    verifiedAtUtc: '2026-12-05T04:01:20.000Z',
  }), { measuredSeconds: 20 });
  assert.equal(computeRto({}).measuredSeconds, null);
});

/* ------------------------------------------------------------------ */
/* Report validation                                                  */
/* ------------------------------------------------------------------ */

test('validatePitrReport accepts a complete passing local report', () => {
  const result = validatePitrReport(validReport());
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('validatePitrReport rejects production/Gate claims in a local report', () => {
  for (const claim of ['productionDisasterRecoveryProven', 'g1Item12Closed', 'gateClaim']) {
    const report = validReport();
    report.claims[claim] = true;
    const result = validatePitrReport(report);
    assert.equal(result.ok, false, claim);
  }
});

test('validatePitrReport rejects inflated local claims and inconsistent measurements', () => {
  const notPassed = validReport({ status: 'failed' });
  assert.equal(validatePitrReport(notPassed).ok, false);

  const wrongRpo = validReport();
  wrongRpo.rpo.combinedSeconds = 1;
  assert.equal(validatePitrReport(wrongRpo).ok, false);

  const wrongWithin = validReport();
  wrongWithin.rto.withinTargetThisRun = false;
  assert.equal(validatePitrReport(wrongWithin).ok, false);

  const missingEvidence = validReport();
  missingEvidence.rpo.evidenceComplete = false;
  assert.equal(validatePitrReport(missingEvidence).ok, false);
});

test('validatePitrReport enforces cleanup, evidence and limitation boundaries', () => {
  const noCleanup = validReport();
  noCleanup.cleanup.performed = false;
  assert.equal(validatePitrReport(noCleanup).ok, false);

  const keptVolumes = validReport();
  keptVolumes.cleanup.volumesDeleted = false;
  assert.equal(validatePitrReport(keptVolumes).ok, false);

  const noEvidence = validReport();
  noEvidence.evidenceFiles = [];
  assert.equal(validatePitrReport(noEvidence).ok, false);

  const badEvidence = validReport();
  badEvidence.evidenceFiles = [{ path: 'x', sha256: 'short' }];
  assert.equal(validatePitrReport(badEvidence).ok, false);

  const noProductionBoundary = validReport();
  noProductionBoundary.limitations = ['local only'];
  assert.equal(validatePitrReport(noProductionBoundary).ok, false);

  const noLocalBoundary = validReport();
  noLocalBoundary.limitations = ['production matter'];
  assert.equal(validatePitrReport(noLocalBoundary).ok, false);
});

test('validatePitrReport rejects retention claims when enforcement is unsupported', () => {
  const report = validReport();
  report.claims.retentionEnforcementProven = true;
  assert.equal(validatePitrReport(report).ok, false);
});

test('validatePitrReport rejects manifest/row count and marker inconsistencies', () => {
  const countMismatch = validReport();
  countMismatch.objectStore.manifest.versions = countMismatch.objectStore.manifest.versions.slice(1);
  assert.equal(validatePitrReport(countMismatch).ok, false);

  const markerPresent = validReport();
  markerPresent.database.markers.postArchive.present = true;
  assert.equal(validatePitrReport(markerPresent).ok, false);

  const notReadOnly = validReport();
  notReadOnly.database.target.readOnly = false;
  assert.equal(validatePitrReport(notReadOnly).ok, false);
});

test('buildEmptyReportSkeleton never sets achievement claims', () => {
  const report = buildEmptyReportSkeleton({
    drillId: 'pitr-test-01',
    projectName: 'tiangong-kaiwu-drill-pitr',
  });
  assert.equal(report.schemaVersion, PITR_SCHEMA_VERSION);
  assert.equal(report.kind, PITR_REPORT_KIND);
  assert.equal(report.claims.productionDisasterRecoveryProven, false);
  assert.equal(report.claims.g1Item12Closed, false);
  assert.equal(report.claims.gateClaim, false);
  assert.equal(report.rpo.targetSeconds, RPO_TARGET_SECONDS);
  assert.equal(report.rto.targetSeconds, RTO_TARGET_SECONDS);
});
