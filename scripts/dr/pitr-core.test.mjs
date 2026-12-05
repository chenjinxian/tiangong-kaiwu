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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

import {
  ARCHIVE_TIMEOUT_SECONDS,
  LIFECYCLE_EXPIRATION_DAYS,
  LIFECYCLE_NONCURRENT_DAYS,
  MINIO_BINARY_SHA256,
  MINIO_LOCAL_IMAGE,
  MINIO_RELEASE,
  MINIO_UPSTREAM_IMAGE,
  PITR_OBJECT_KEYS,
  PITR_POST_TARGET_ROWS,
  PITR_REPORT_KIND,
  PITR_SCHEMA_EXPECTED,
  PITR_SCHEMA_VERSION,
  RPO_TARGET_SECONDS,
  RTO_TARGET_SECONDS,
  S3MOCK_IMAGE,
  PitrCoreError,
  assessDeletionBehavior,
  assessLifecycleConfiguration,
  assessPitrRestore,
  assessRepresentativeSchema,
  assertMinioCredentials,
  assertPitrProjectName,
  buildEmptyReportSkeleton,
  buildLifecycleConfigurationXml,
  buildObjectContent,
  buildPitrEnvValues,
  compareCrossStore,
  computePitrPorts,
  computeRpo,
  computeRto,
  expectedPitrVolumes,
  md5Base64,
  newestVersionUtc,
  objectStoreHostPort,
  objectStoreImageFor,
  objectStoreServiceName,
  parseDbRows,
  parseLifecycleConfiguration,
  parseMarkers,
  parseRepresentativeSchemaRow,
  parseS3VersionList,
  pitrBucketNames,
  selectVersionsAtTarget,
  sha256Hex,
  signAwsV4,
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
    objectStoreKind: 's3mock',
    objectStoreImage: S3MOCK_IMAGE,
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
    kind: 's3mock',
    image: S3MOCK_IMAGE,
    versioning: { source: 'Enabled', restore: 'Enabled' },
    objectLock: { status: 'Enabled', enabled: true },
    retention: {
      objectLockRequested: true,
      objectLockStatus: 'Enabled',
      mode: 'GOVERNANCE',
      metadataVerified: true,
      enforcementSupported: false,
    },
    lifecycle: { supported: false, verified: false, checks: [] },
    deletionBehavior: assessDeletionBehavior({
      deleteMarkerCreated: true,
      latestAfterDeleteStatus: 404,
      previousVersionsReadable: true,
      versionDeleteStatus: 204,
      deletedVersionStatusAfterDelete: 404,
    }),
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
  const representativeObserved = {
    itwins: PITR_SCHEMA_EXPECTED.itwins,
    imodels: PITR_SCHEMA_EXPECTED.imodels,
    changesets: PITR_SCHEMA_EXPECTED.changesets,
    namedVersions: PITR_SCHEMA_EXPECTED.namedVersions,
    briefcases: PITR_SCHEMA_EXPECTED.briefcases,
    checkpoints: PITR_SCHEMA_EXPECTED.checkpoints,
    objectRefs: PITR_SCHEMA_EXPECTED.objectRefs,
    changesetHead: PITR_SCHEMA_EXPECTED.changesetHead,
    postTargetChangesets: 0,
    postTargetCheckpoints: 0,
    postTargetNamedVersions: 0,
    briefcaseState: 'synced',
    orphanObjectRefs: 0,
    orphanChangesets: 0,
  };
  report.representativeSchema = {
    expected: PITR_SCHEMA_EXPECTED,
    observed: representativeObserved,
    checks: assessRepresentativeSchema({ observed: representativeObserved }).checks,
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
    localRetentionEnforcementProven: false,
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
  assert.deepEqual(computePitrPorts(0), {
    postgres: 25432,
    restorePostgres: 25433,
    objectStore: 29090,
    minio: 29091,
  });
  assert.deepEqual(computePitrPorts(3), {
    postgres: 25732,
    restorePostgres: 25733,
    objectStore: 29390,
    minio: 29391,
  });
  assert.throws(() => computePitrPorts(-1), PitrCoreError);
  assert.throws(() => computePitrPorts(10), PitrCoreError);
  assert.throws(() => computePitrPorts(1.5), PitrCoreError);
});

test('object store selection maps kinds to isolated ports/images/services', () => {
  const s3mockMeta = { objectStoreKind: 's3mock', ports: computePitrPorts(0) };
  const minioMeta = { objectStoreKind: 'minio', ports: computePitrPorts(0) };
  assert.equal(objectStoreHostPort(s3mockMeta), 29090);
  assert.equal(objectStoreHostPort(minioMeta), 29091);
  assert.equal(objectStoreServiceName('s3mock'), 's3mock');
  assert.equal(objectStoreServiceName('minio'), 'minio');
  assert.equal(objectStoreImageFor('s3mock', MINIO_UPSTREAM_IMAGE), S3MOCK_IMAGE);
  assert.equal(objectStoreImageFor('minio', undefined), MINIO_UPSTREAM_IMAGE);
  assert.equal(objectStoreImageFor('minio', MINIO_LOCAL_IMAGE), MINIO_LOCAL_IMAGE);
  assert.throws(() => objectStoreServiceName('localstack'), PitrCoreError);
  assert.throws(() => objectStoreImageFor('minio', '  '), PitrCoreError);
});

test('pitrBucketNames stays within the S3 bucket length limit and is stable', () => {
  const short = pitrBucketNames('pitr-1');
  const long = pitrBucketNames(`pitr-${'x'.repeat(64)}`);
  assert.equal(short.source, pitrBucketNames('pitr-1').source);
  assert.notEqual(short.source, short.restore);
  for (const bucket of [short.source, short.restore, long.source, long.restore]) {
    assert.match(bucket, /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/);
    assert.ok(bucket.length <= 63);
  }
});

test('assertPitrProjectName refuses the main project and non-drill names', () => {
  assert.equal(assertPitrProjectName('tiangong-kaiwu-drill-pitr'), 'tiangong-kaiwu-drill-pitr');
  assert.throws(() => assertPitrProjectName('tiangong-kaiwu'), /main compose project/);
  assert.throws(() => assertPitrProjectName('pitr-local'), /invalid drill project/);
});

test('verifyPitrIsolation accepts a complete isolated workspace and rejects drift', () => {
  const repoRoot = REPO_ROOT;
  const projectName = 'tiangong-kaiwu-drill-pitr';
  const workspace = join(repoRoot, '.drill', 'pitr-test');
  const ports = computePitrPorts(2);
  const meta = {
    projectName,
    drillId: 'pitr-test',
    workspace,
    composeFile: join(workspace, 'docker-compose.yml'),
    envFile: join(workspace, '.env'),
    portOffset: 2,
    objectStoreKind: 's3mock',
    objectStoreImage: S3MOCK_IMAGE,
    hitl: {},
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

  const outsideWorkspace = join(repoRoot, 'outside-pitr');
  const outside = verifyPitrIsolation({
    ...meta,
    workspace: outsideWorkspace,
    composeFile: join(outsideWorkspace, 'docker-compose.yml'),
    envFile: join(outsideWorkspace, '.env'),
  }, { repoRoot });
  assert.equal(outside.ok, false);
  assert.match(outside.errors.join(' '), /workspace-location/);

  const wrongImage = verifyPitrIsolation({ ...meta, objectStoreImage: 'minio:latest' }, { repoRoot });
  assert.equal(wrongImage.ok, false);
  assert.match(wrongImage.errors.join(' '), /object-store-image/);
});

test('verifyPitrIsolation requires MinIO HITL and the pinned image', () => {
  const repoRoot = REPO_ROOT;
  const projectName = 'tiangong-kaiwu-drill-pitr';
  const workspace = join(repoRoot, '.drill', 'pitr-minio-test');
  const ports = computePitrPorts(1);
  const base = {
    projectName,
    drillId: 'pitr-minio-test',
    workspace,
    composeFile: join(workspace, 'docker-compose.yml'),
    envFile: join(workspace, '.env'),
    portOffset: 1,
    objectStoreKind: 'minio',
    objectStoreImage: MINIO_LOCAL_IMAGE,
    minioImage: MINIO_LOCAL_IMAGE,
    ports,
    volumes: expectedPitrVolumes(projectName),
    network: `${projectName}-net`,
  };
  const missingHitl = verifyPitrIsolation({ ...base, hitl: {} }, { repoRoot });
  assert.equal(missingHitl.ok, false);
  assert.match(missingHitl.errors.join(' '), /minio-hitl/);
  const accepted = verifyPitrIsolation({
    ...base,
    hitl: { confirmedProject: true, realObjectStoreAck: true },
  }, { repoRoot });
  assert.equal(accepted.ok, true, accepted.errors.join('; '));
});

test('buildPitrEnvValues rejects weak passwords and emits no main-stack names', () => {
  const env = buildPitrEnvValues({
    projectName: 'tiangong-kaiwu-drill-pitr',
    drillId: 'pitr-test',
    ports: computePitrPorts(0),
    password: 'x'.repeat(32),
  });
  assert.equal(env.PITR_PROJECT_NAME, 'tiangong-kaiwu-drill-pitr');
  assert.equal(env.PITR_OBJECT_STORE_KIND, 's3mock');
  assert.equal(env.PITR_PG_PORT, '25432');
  assert.equal(env.PITR_RESTORE_PG_PORT, '25433');
  assert.equal(env.PITR_S3_PORT, '29090');
  assert.equal(env.PITR_MINIO_PORT, '29091');
  assert.equal(env.PITR_DB_USER, 'drill');
  assert.equal(env.PITR_MINIO_ROOT_USER, undefined);
  assert.equal(env.PITR_MINIO_ROOT_PASSWORD, undefined);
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

test('buildPitrEnvValues fails closed on missing/weak MinIO credentials', () => {
  const base = {
    projectName: 'tiangong-kaiwu-drill-pitr',
    drillId: 'pitr-test',
    ports: computePitrPorts(0),
    password: 'x'.repeat(32),
    objectStoreKind: 'minio',
    minioImage: MINIO_LOCAL_IMAGE,
  };
  assert.throws(() => buildPitrEnvValues(base), /PITR_MINIO_ROOT_USER/);
  assert.throws(() => buildPitrEnvValues({ ...base, minioRootUser: 'drill-user', minioRootPassword: 'short' }),
    /at least 8/);
  assert.throws(() => buildPitrEnvValues({ ...base, minioRootUser: 'minioadmin', minioRootPassword: 'minioadmin' }),
    /default credentials/);
  const env = buildPitrEnvValues({
    ...base,
    minioRootUser: 'drill-user',
    minioRootPassword: 'drill-password-32',
  });
  assert.equal(env.PITR_OBJECT_STORE_KIND, 'minio');
  assert.equal(env.PITR_MINIO_IMAGE, MINIO_LOCAL_IMAGE);
  assert.equal(env.PITR_MINIO_ROOT_USER, 'drill-user');
  assert.equal(env.PITR_MINIO_ROOT_PASSWORD, 'drill-password-32');
});

test('assertMinioCredentials accepts strong drill credentials only', () => {
  assert.deepEqual(assertMinioCredentials({
    PITR_MINIO_ROOT_USER: 'drill-user',
    PITR_MINIO_ROOT_PASSWORD: 'drill-password-32',
  }), { accessKeyId: 'drill-user', secretAccessKey: 'drill-password-32' });
  assert.throws(() => assertMinioCredentials({}), /required/);
  assert.throws(() => assertMinioCredentials({
    PITR_MINIO_ROOT_USER: 'minioadmin',
    PITR_MINIO_ROOT_PASSWORD: 'drill-password-32',
  }), /default credentials/);
  assert.throws(() => assertMinioCredentials({
    PITR_MINIO_ROOT_USER: 'drill user',
    PITR_MINIO_ROOT_PASSWORD: 'drill-password-32',
  }), /whitespace/);
});

/* ------------------------------------------------------------------ */
/* SigV4 signing                                                      */
/* ------------------------------------------------------------------ */

test('signAwsV4 matches the documented AWS S3 GET-object signature', () => {
  const signed = signAwsV4({
    method: 'GET',
    url: 'https://examplebucket.s3.amazonaws.com/test.txt',
    headers: { Range: 'bytes=0-9' },
    body: '',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-east-1',
    service: 's3',
    date: '20130524T000000Z',
  });
  assert.equal(signed.signature, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  assert.equal(signed.signedHeaders, 'host;range;x-amz-content-sha256;x-amz-date');
  assert.match(signed.headers.authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20130524\/us-east-1\/s3\/aws4_request, /);
  assert.equal(signed.headers.host, undefined);
  assert.equal(signed.headers['x-amz-content-sha256'],
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('md5Base64 produces the Content-MD5 values MinIO expects', () => {
  assert.equal(md5Base64(Buffer.alloc(0)), '1B2M2Y8AsgTpgAmY7PhCfg==');
  assert.equal(md5Base64('hello'), 'XUFAKrxLKna5cZ2REBfFkg==');
});

test('signAwsV4 covers path-style MinIO version queries and payload hashes', () => {
  const body = Buffer.from('{"dr":true}');
  const signed = signAwsV4({
    method: 'PUT',
    url: 'http://127.0.0.1:29091/dr-source-abc/dr/changesets/cs-001?versionId=v1',
    headers: { 'content-type': 'application/octet-stream' },
    body,
    accessKeyId: 'drill-user',
    secretAccessKey: 'drill-password-32',
    region: 'us-east-1',
    service: 's3',
    date: '20261205T000000Z',
  });
  assert.equal(signed.payloadHash, sha256Hex(body));
  assert.match(signed.canonicalRequest, /^PUT\n\/dr-source-abc\/dr\/changesets\/cs-001\nversionId=v1\n/);
  assert.match(signed.signedHeaders, /content-type/);
  assert.match(signed.signedHeaders, /host/);
  assert.throws(() => signAwsV4({
    url: 'http://127.0.0.1:29091/b',
    accessKeyId: 'x',
  }), /credentials/);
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
/* Lifecycle, deletion behavior, representative schema                */
/* ------------------------------------------------------------------ */

test('lifecycle XML round-trips through the narrow parser and assessment', () => {
  const xml = buildLifecycleConfigurationXml();
  assert.match(xml, new RegExp(`<Expiration><Days>${LIFECYCLE_EXPIRATION_DAYS}</Days></Expiration>`));
  assert.match(xml, new RegExp(`<NoncurrentDays>${LIFECYCLE_NONCURRENT_DAYS}</NoncurrentDays>`));
  const parsed = parseLifecycleConfiguration(xml);
  assert.equal(parsed.configured, true);
  assert.equal(parsed.rules.length, 1);
  const assessment = assessLifecycleConfiguration(parsed);
  assert.equal(assessment.ok, true, JSON.stringify(assessment.checks));
  assert.equal(assessment.rule.prefix, 'dr/');
  const missing = assessLifecycleConfiguration({ configured: false, rules: [] });
  assert.equal(missing.ok, false);
});

test('assessDeletionBehavior requires marker, hidden latest, readable versions and version delete', () => {
  const pass = assessDeletionBehavior({
    deleteMarkerCreated: true,
    latestAfterDeleteStatus: 404,
    previousVersionsReadable: true,
    versionDeleteStatus: 204,
    deletedVersionStatusAfterDelete: 404,
  });
  assert.equal(pass.ok, true, JSON.stringify(pass.checks));
  for (const [field, value] of [
    ['deleteMarkerCreated', false],
    ['latestAfterDeleteStatus', 200],
    ['previousVersionsReadable', false],
    ['versionDeleteStatus', 403],
    ['deletedVersionStatusAfterDelete', 200],
  ]) {
    const fail = assessDeletionBehavior({
      deleteMarkerCreated: true,
      latestAfterDeleteStatus: 404,
      previousVersionsReadable: true,
      versionDeleteStatus: 204,
      deletedVersionStatusAfterDelete: 404,
      [field]: value,
    });
    assert.equal(fail.ok, false, field);
  }

  const emulator = assessDeletionBehavior({
    deleteMarkerCreated: true,
    latestAfterDeleteStatus: 404,
    previousVersionsReadable: true,
    versionDeleteStatus: 204,
    deletedVersionStatusAfterDelete: 200,
    requirePermanentDelete: false,
  });
  assert.equal(emulator.ok, true);
  assert.equal(emulator.permanentDeleteEffective, false);
  assert.equal(emulator.requirePermanentDelete, false);
});

test('parseRepresentativeSchemaRow and assessment enforce the synthetic pre-target shape', () => {
  const row = [
    PITR_SCHEMA_EXPECTED.itwins,
    PITR_SCHEMA_EXPECTED.imodels,
    PITR_SCHEMA_EXPECTED.changesets,
    PITR_SCHEMA_EXPECTED.namedVersions,
    PITR_SCHEMA_EXPECTED.briefcases,
    PITR_SCHEMA_EXPECTED.checkpoints,
    PITR_SCHEMA_EXPECTED.objectRefs,
    PITR_SCHEMA_EXPECTED.changesetHead,
    PITR_SCHEMA_EXPECTED.postTargetChangesets,
    PITR_SCHEMA_EXPECTED.postTargetCheckpoints,
    PITR_SCHEMA_EXPECTED.postTargetNamedVersions,
    PITR_SCHEMA_EXPECTED.briefcaseState,
    PITR_SCHEMA_EXPECTED.orphanObjectRefs,
    PITR_SCHEMA_EXPECTED.orphanChangesets,
  ].join('\t');
  const observed = parseRepresentativeSchemaRow(row);
  assert.equal(observed.changesetHead, 3);
  assert.equal(observed.briefcaseState, 'synced');
  const assessment = assessRepresentativeSchema({ observed });
  assert.equal(assessment.ok, true, JSON.stringify(assessment.checks));
  assert.equal(assessRepresentativeSchema({ observed: { ...observed, changesetHead: 4 } }).ok, false);
  assert.equal(assessRepresentativeSchema({ observed: { ...observed, postTargetChangesets: 1 } }).ok, false);
  assert.throws(() => parseRepresentativeSchemaRow('1\t2'), /expected 14/);
  assert.equal(PITR_POST_TARGET_ROWS.changesetIndex, 4);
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

  const localClaim = validReport();
  localClaim.claims.localRetentionEnforcementProven = true;
  assert.equal(validatePitrReport(localClaim).ok, false);
});

function minioReport() {
  const report = validReport();
  const xml = buildLifecycleConfigurationXml();
  const parsed = parseLifecycleConfiguration(xml);
  report.environment.objectStoreKind = 'minio';
  report.environment.objectStoreImage = MINIO_LOCAL_IMAGE;
  report.objectStore.kind = 'minio';
  report.objectStore.image = MINIO_LOCAL_IMAGE;
  report.objectStore.objectLock = { status: 'Enabled', enabled: true };
  report.objectStore.retention.enforcementSupported = true;
  report.objectStore.lifecycle = {
    supported: true,
    verified: true,
    ruleId: 'drill-retention',
    observed: parsed.rules,
    checks: assessLifecycleConfiguration(parsed).checks,
  };
  report.claims.localRetentionEnforcementProven = true;
  return report;
}

test('validatePitrReport accepts MinIO evidence only with lifecycle and enforcement checks', () => {
  const accepted = minioReport();
  assert.equal(validatePitrReport(accepted).ok, true, validatePitrReport(accepted).errors.join('; '));

  const noLifecycle = minioReport();
  noLifecycle.objectStore.lifecycle = { supported: false, verified: false, checks: [] };
  assert.equal(validatePitrReport(noLifecycle).ok, false);

  const noEnforcement = minioReport();
  noEnforcement.objectStore.retention.enforcementSupported = false;
  assert.equal(validatePitrReport(noEnforcement).ok, false);

  const wrongObjectLock = minioReport();
  wrongObjectLock.objectStore.objectLock = { status: 'Enabled', enabled: false };
  // object lock drift is reported separately; the lifecycle/enforcement gate
  // still fails closed when enforcement is not demonstrated.
  wrongObjectLock.objectStore.retention.enforcementSupported = false;
  assert.equal(validatePitrReport(wrongObjectLock).ok, false);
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
  assert.equal(report.claims.localRetentionEnforcementProven, false);
  assert.equal(report.claims.retentionEnforcementProven, false);
  assert.equal(report.environment.objectStoreKind, 's3mock');
  assert.equal(report.objectStore.kind, 's3mock');
  assert.equal(report.objectStore.image, S3MOCK_IMAGE);
  assert.equal(report.representativeSchema.observed, null);
  assert.equal(report.rpo.targetSeconds, RPO_TARGET_SECONDS);
  assert.equal(report.rto.targetSeconds, RTO_TARGET_SECONDS);
});

test('MinIO constants pin a release and per-architecture binary checksums', () => {
  assert.match(MINIO_RELEASE, /^RELEASE\.\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/);
  assert.equal(MINIO_LOCAL_IMAGE, `tiangong-kaiwu-drill-minio:${MINIO_RELEASE}`);
  for (const arch of ['amd64', 'arm64']) {
    assert.match(MINIO_BINARY_SHA256[arch], /^[0-9a-f]{64}$/);
  }
});
