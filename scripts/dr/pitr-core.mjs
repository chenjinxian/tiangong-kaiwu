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

import { createHash, createHmac } from 'node:crypto';

import {
  MAIN_PROJECT_NAME,
  isDrillProjectName,
  isMainProjectName,
  isPathInside,
  samePath,
  findReservedPortConflicts,
} from './drill-core.mjs';

export const PITR_SCHEMA_VERSION = 2;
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

/* ------------------------------------------------------------------ */
/* Object store selection                                             */
/* ------------------------------------------------------------------ */

/**
 * `s3mock` is the fast default emulator path. `minio` runs a real
 * S3-compatible server with bucket versioning, object-lock retention and a
 * lifecycle rule. Both remain local single-node drills; neither is production
 * disaster recovery.
 */
export const OBJECT_STORE_KINDS = Object.freeze(['s3mock', 'minio']);
export const DEFAULT_OBJECT_STORE_KIND = 's3mock';

export const MINIO_RELEASE = 'RELEASE.2025-04-22T22-12-26Z';
/**
 * Upstream image is the default for hosts with registry access. Hosts whose
 * registry mirror lacks MinIO can build the same release from the official
 * GitHub release binary via scripts/dr/build-minio-image.mjs and pass
 * --minio-image (or PITR_MINIO_IMAGE) instead.
 */
export const MINIO_UPSTREAM_IMAGE = `quay.io/minio/minio:${MINIO_RELEASE}`;
export const MINIO_LOCAL_IMAGE = `tiangong-kaiwu-drill-minio:${MINIO_RELEASE}`;
export const MINIO_REGION = 'us-east-1';
export const MINIO_HEALTH_PATH = '/minio/health/ready';
export const MINIO_BINARY_BASE_URL =
  `https://github.com/minio/minio/releases/download/${MINIO_RELEASE}`;
/** SHA-256 of the official release binaries (from the release .sha256sum files). */
export const MINIO_BINARY_SHA256 = Object.freeze({
  amd64: '53e2a2cb16c5366ea6fbbc479c19ddb4c6a0948273e752f740fb1fbf27bb817c',
  arm64: '6c2f3142c94240206123177f4ba1e360daa5d1e0a4962e90757ef4f92c3ab57c',
});
export const MINIO_ROOT_USER_MIN_LENGTH = 3;
export const MINIO_ROOT_PASSWORD_MIN_LENGTH = 8;
export const MINIO_DEFAULT_CREDENTIALS = Object.freeze(['minioadmin']);

export const LIFECYCLE_RULE_ID = 'drill-retention';
export const LIFECYCLE_EXPIRATION_DAYS = 30;
export const LIFECYCLE_NONCURRENT_DAYS = 7;
export const LIFECYCLE_ABORT_INCOMPLETE_DAYS = 1;

export const DEFAULT_PITR_PROJECT = 'tiangong-kaiwu-drill-pitr';
export const DEFAULT_PITR_ID_PREFIX = 'pitr';

/**
 * Synthetic but representative Hub/MS-style object set:
 * three changeset blobs, one baseline, one checkpoint and one tile.
 */
export const PITR_OBJECT_KEYS = Object.freeze([
  'dr/changesets/cs-001',
  'dr/changesets/cs-002',
  'dr/changesets/cs-003',
  'dr/baselines/base-001',
  'dr/checkpoints/ckpt-001',
  'dr/tiles/tile-001',
]);

export const PITR_OBJECT_KINDS = Object.freeze([
  'changeset',
  'changeset',
  'changeset',
  'baseline',
  'checkpoint',
  'tile',
]);

/** The post-target edit replaces the checkpoint blob and advances the head. */
export const PITR_POST_TARGET_KEY = 'dr/checkpoints/ckpt-001';

export const PITR_IMODEL_ID = 'imodel-drill-001';
export const PITR_BRIEFCASE_ID = 'briefcase-drill-001';

/**
 * Synthetic Hub/MS-style schema. It models the shapes that matter for a
 * joint DB/object restore (iTwin/iModel ownership, an immutable changeset
 * chain, a named version -> checkpoint binding, a briefcase, and object
 * references with version/SHA/size) without importing any private Hub/MS
 * migration or customer data.
 *
 * The schema is intentionally small and drill-owned. It is NOT the real
 * Hub/MS schema, does not run migrations, and cannot prove application-level
 * consistency.
 */
export const PITR_DB_SCHEMA = Object.freeze({
  schemaVersion: 'drill-hub-ms-2026.12',
  table: 'ms_object_refs',
  markerTable: 'dr_markers',
  schemaTable: 'hub_schema',
  tables: Object.freeze({
    itwins: 'hub_itwins',
    imodels: 'hub_imodels',
    changesets: 'hub_changesets',
    namedVersions: 'hub_named_versions',
    briefcases: 'ms_briefcases',
    checkpoints: 'ms_checkpoints',
    objectRefs: 'ms_object_refs',
  }),
});

export const PITR_SCHEMA_EXPECTED = Object.freeze({
  itwins: 1,
  imodels: 1,
  changesets: 3,
  namedVersions: 1,
  briefcases: 1,
  checkpoints: 1,
  objectRefs: PITR_OBJECT_KEYS.length,
  changesetHead: 3,
  briefcaseState: 'synced',
  postTargetChangesets: 0,
  postTargetCheckpoints: 0,
  postTargetNamedVersions: 0,
  orphanObjectRefs: 0,
  orphanChangesets: 0,
});

export const PITR_POST_TARGET_ROWS = Object.freeze({
  changesetIndex: 4,
  checkpointId: 'ckpt-002',
  namedVersionId: 'nv-drill-002',
  briefcaseState: 'dirty',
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
/* AWS Signature V4 (MinIO path only)                                 */
/* ------------------------------------------------------------------ */

export function sha256Hex(data) {
  return createHash('sha256').update(data ?? '').digest('hex');
}

/** Base64 MD5, used for Content-MD5 on bucket-configuration requests. */
export function md5Base64(data) {
  return createHash('md5').update(data ?? '').digest('base64');
}

/**
 * RFC 3986 encoding used by SigV4. encodeURIComponent leaves !'()* alone, so
 * those characters are escaped explicitly.
 */
export function awsUriEncode(value) {
  return encodeURIComponent(String(value ?? ''))
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function canonicalHeaderValue(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Sign an AWS SigV4 request. Returns request headers including Authorization
 * plus the canonical pieces used, so tests can check a documented vector.
 *
 * This signer is intentionally limited to what the drill needs: S3 path-style
 * requests with an x-amz-content-sha256 header. It performs no I/O.
 */
export function signAwsV4({
  method = 'GET',
  url,
  headers = {},
  body = '',
  accessKeyId,
  secretAccessKey,
  region = MINIO_REGION,
  service = 's3',
  date,
} = {}) {
  if (!accessKeyId || !secretAccessKey) {
    throw new PitrCoreError('SigV4 signing requires credentials', 'missing-credentials');
  }
  if (!url) throw new PitrCoreError('SigV4 signing requires a URL', 'missing-url');
  const target = url instanceof URL ? url : new URL(String(url));
  let amzDate = date;
  if (amzDate === undefined) {
    amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  }
  if (!/^\d{8}T\d{6}Z$/.test(String(amzDate))) {
    throw new PitrCoreError(`invalid SigV4 timestamp '${amzDate}'`, 'invalid-signing-time');
  }
  const dateStamp = String(amzDate).slice(0, 8);
  const payloadHash = sha256Hex(body ?? '');
  const normalized = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (value === undefined || value === null) continue;
    normalized[String(name).toLowerCase()] = canonicalHeaderValue(value);
  }
  normalized.host = target.host;
  normalized['x-amz-content-sha256'] = payloadHash;
  normalized['x-amz-date'] = amzDate;
  // Do not sign headers the runtime controls.
  for (const name of ['authorization', 'content-length', 'user-agent', 'accept', 'accept-encoding', 'connection', 'transfer-encoding']) {
    delete normalized[name];
  }
  const signedHeaderNames = Object.keys(normalized).sort();
  const canonicalHeaders = signedHeaderNames
    .map((name) => `${name}:${normalized[name]}\n`)
    .join('');
  const signedHeaders = signedHeaderNames.join(';');

  const canonicalUri = target.pathname === ''
    ? '/'
    : target.pathname.split('/').map((segment) => {
        if (segment === '') return '';
        let decoded = segment;
        try { decoded = decodeURIComponent(segment); } catch { decoded = segment; }
        return awsUriEncode(decoded);
      }).join('/');

  const queryEntries = [...target.searchParams.entries()]
    .map(([name, value]) => [awsUriEncode(name), awsUriEncode(value)])
    .sort((left, right) => (left[0] === right[0]
      ? (left[1] < right[1] ? -1 : left[1] > right[1] ? 1 : 0)
      : (left[0] < right[0] ? -1 : 1)));
  const canonicalQuery = queryEntries.map(([name, value]) => `${name}=${value}`).join('&');

  const canonicalRequest = [
    String(method).toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = createHmac('sha256', `AWS4${secretAccessKey}`).update(dateStamp).digest();
  const kRegion = createHmac('sha256', kDate).update(region).digest();
  const kService = createHmac('sha256', kRegion).update(service).digest();
  const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  // The runtime sets Host from the URL; send only the signed application
  // headers plus Authorization.
  const { host: _host, ...sendHeaders } = normalized;
  return {
    headers: {
      ...sendHeaders,
      authorization,
    },
    amzDate,
    payloadHash,
    signedHeaders,
    canonicalRequest,
    stringToSign,
    signature,
    credentialScope,
  };
}

/* ------------------------------------------------------------------ */
/* Isolation and ports                                                */
/* ------------------------------------------------------------------ */

/**
 * PITR drill ports. PostgreSQL, S3Mock and MinIO live in a high block disjoint
 * from the main stack and from the Phase A drill (15400/20500). offset 0..9
 * lets a second isolated drill run without port/volume collisions. S3Mock and
 * MinIO never run together, but they use adjacent host ports so either can be
 * selected without touching the live stack.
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
    minio: 29091 + shift,
  };
}

export function assertObjectStoreKind(kind) {
  const value = String(kind ?? '');
  if (!OBJECT_STORE_KINDS.includes(value)) {
    throw new PitrCoreError(
      `invalid object store kind '${value}'; expected one of: ${OBJECT_STORE_KINDS.join(', ')}`,
      'invalid-object-store-kind',
    );
  }
  return value;
}

export function objectStoreHostPort(meta) {
  const kind = assertObjectStoreKind(meta?.objectStoreKind ?? DEFAULT_OBJECT_STORE_KIND);
  return kind === 'minio' ? Number(meta?.ports?.minio) : Number(meta?.ports?.objectStore);
}

export function objectStoreServiceName(kind) {
  return assertObjectStoreKind(kind);
}

export function objectStoreImageFor(kind, minioImage) {
  const resolved = assertObjectStoreKind(kind);
  if (resolved === 'minio') {
    const image = String(minioImage ?? MINIO_UPSTREAM_IMAGE).trim();
    if (image === '') throw new PitrCoreError('MinIO image reference is required', 'missing-minio-image');
    return image;
  }
  return S3MOCK_IMAGE;
}

/**
 * Bucket names must be <= 63 characters, so a long drill id is replaced by a
 * stable short hash. The source and restore buckets are always distinct.
 */
export function pitrBucketNames(drillId) {
  const value = String(drillId ?? '');
  if (value === '') throw new PitrCoreError('drill id is required for bucket names', 'missing-drill-id');
  const hash = createHash('sha256').update(value).digest('hex').slice(0, 16);
  return {
    source: `dr-source-${hash}`,
    restore: `dr-restore-${hash}`,
  };
}

/**
 * MinIO credentials are drill-local and generated into the workspace .env.
 * They are never written to metadata, state, reports, or command logs. This
 * validator fails closed when they are missing, too short, or a well-known
 * default.
 */
export function assertMinioCredentials(env) {
  const user = String(env?.PITR_MINIO_ROOT_USER ?? '').trim();
  const password = String(env?.PITR_MINIO_ROOT_PASSWORD ?? '');
  if (user === '') throw new PitrCoreError('PITR_MINIO_ROOT_USER is required for MinIO drills', 'missing-credentials');
  if (password === '') throw new PitrCoreError('PITR_MINIO_ROOT_PASSWORD is required for MinIO drills', 'missing-credentials');
  if (user.length < MINIO_ROOT_USER_MIN_LENGTH) {
    throw new PitrCoreError(
      `PITR_MINIO_ROOT_USER must be at least ${MINIO_ROOT_USER_MIN_LENGTH} characters`,
      'weak-credentials',
    );
  }
  if (password.length < MINIO_ROOT_PASSWORD_MIN_LENGTH) {
    throw new PitrCoreError(
      `PITR_MINIO_ROOT_PASSWORD must be at least ${MINIO_ROOT_PASSWORD_MIN_LENGTH} characters`,
      'weak-credentials',
    );
  }
  if (/\s/.test(user) || /\s/.test(password)) {
    throw new PitrCoreError(
      'MinIO credentials must not contain whitespace (workspace .env uses unquoted values)',
      'weak-credentials',
    );
  }
  for (const known of MINIO_DEFAULT_CREDENTIALS) {
    if (user === known || password === known) {
      throw new PitrCoreError('well-known MinIO default credentials are refused', 'weak-credentials');
    }
  }
  return { accessKeyId: user, secretAccessKey: password };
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
    `${projectName}-minio-data`,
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
    actualPorts.minio === ports.minio &&
    findReservedPortConflicts(actualPorts).length === 0;
  add('ports', portsOk, `${JSON.stringify(actualPorts)} expected ${JSON.stringify(ports)}`);

  let objectStoreKind = null;
  try {
    objectStoreKind = assertObjectStoreKind(meta?.objectStoreKind ?? DEFAULT_OBJECT_STORE_KIND);
  } catch {
    objectStoreKind = null;
  }
  add('object-store-kind', Boolean(objectStoreKind),
    objectStoreKind ?? `invalid object store kind '${meta?.objectStoreKind ?? ''}'`);

  const expectedImage = objectStoreKind
    ? objectStoreImageFor(objectStoreKind, meta?.minioImage)
    : null;
  add('object-store-image',
    Boolean(expectedImage) && String(meta?.objectStoreImage ?? '') === expectedImage,
    `${meta?.objectStoreImage ?? 'missing'} expected ${expectedImage ?? 'n/a'}`);

  if (objectStoreKind === 'minio') {
    add('minio-hitl',
      meta?.hitl?.confirmedProject === true && meta?.hitl?.realObjectStoreAck === true,
      `confirmedProject=${meta?.hitl?.confirmedProject === true} realObjectStoreAck=${meta?.hitl?.realObjectStoreAck === true}`);
  }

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

export function buildPitrEnvValues({
  projectName,
  drillId,
  ports,
  password,
  objectStoreKind = DEFAULT_OBJECT_STORE_KIND,
  minioImage = MINIO_UPSTREAM_IMAGE,
  minioRootUser,
  minioRootPassword,
}) {
  assertPitrProjectName(projectName);
  if (typeof password !== 'string' || password.length < 24) {
    throw new PitrCoreError('drill database password must be at least 24 characters', 'weak-password');
  }
  const kind = assertObjectStoreKind(objectStoreKind);
  const resolved = ports ?? computePitrPorts(0);
  const env = {
    PITR_PROJECT_NAME: projectName,
    PITR_DRILL_ID: drillId,
    PITR_OBJECT_STORE_KIND: kind,
    PITR_PG_PORT: String(resolved.postgres),
    PITR_RESTORE_PG_PORT: String(resolved.restorePostgres),
    PITR_S3_PORT: String(resolved.objectStore),
    PITR_MINIO_PORT: String(resolved.minio),
    PITR_DB_USER: 'drill',
    PITR_DB_NAME: 'drill',
    PITR_DB_PASSWORD: password,
    PITR_POSTGRES_IMAGE: POSTGRES_IMAGE,
    PITR_S3MOCK_IMAGE: S3MOCK_IMAGE,
    PITR_MINIO_RELEASE: MINIO_RELEASE,
    PITR_MINIO_REGION: MINIO_REGION,
  };
  if (kind === 'minio') {
    assertMinioCredentials({
      PITR_MINIO_ROOT_USER: minioRootUser,
      PITR_MINIO_ROOT_PASSWORD: minioRootPassword,
    });
    env.PITR_MINIO_IMAGE = objectStoreImageFor(kind, minioImage);
    env.PITR_MINIO_ROOT_USER = String(minioRootUser);
    env.PITR_MINIO_ROOT_PASSWORD = String(minioRootPassword);
  }
  return env;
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
 * Parse `psql -t -A -F '\t'` output for ms_object_refs rows:
 *   id \t object_key \t version_id \t sha256 \t bytes
 */
export function parseDbRows(text) {
  const rows = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const fields = line.split('\t');
    if (fields.length !== 5) {
      throw new PitrCoreError(`ms_object_refs row has ${fields.length} fields, expected 5`, 'bad-db-row');
    }
    const [id, objectKey, versionId, sha256, bytesText] = fields;
    const bytes = Number(bytesText);
    if (!Number.isInteger(Number(id))) {
      throw new PitrCoreError(`ms_object_refs id is not an integer: '${id}'`, 'bad-db-row');
    }
    if (!/^[0-9a-f]{64}$/.test(sha256)) {
      throw new PitrCoreError(`ms_object_refs sha256 is invalid for '${objectKey}'`, 'bad-db-row');
    }
    if (!Number.isInteger(bytes) || bytes < 0) {
      throw new PitrCoreError(`ms_object_refs bytes is invalid for '${objectKey}'`, 'bad-db-row');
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
/* Lifecycle, deletion behavior, representative schema                */
/* ------------------------------------------------------------------ */

export function buildLifecycleConfigurationXml({
  ruleId = LIFECYCLE_RULE_ID,
  prefix = 'dr/',
  expirationDays = LIFECYCLE_EXPIRATION_DAYS,
  noncurrentDays = LIFECYCLE_NONCURRENT_DAYS,
  abortIncompleteDays = LIFECYCLE_ABORT_INCOMPLETE_DAYS,
} = {}) {
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<LifecycleConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">' +
    `<Rule><ID>${ruleId}</ID><Filter><Prefix>${prefix}</Prefix></Filter><Status>Enabled</Status>` +
    `<Expiration><Days>${expirationDays}</Days></Expiration>` +
    `<NoncurrentVersionExpiration><NoncurrentDays>${noncurrentDays}</NoncurrentDays></NoncurrentVersionExpiration>` +
    `<AbortIncompleteMultipartUpload><DaysAfterInitiation>${abortIncompleteDays}</DaysAfterInitiation></AbortIncompleteMultipartUpload>` +
    '</Rule></LifecycleConfiguration>';
}

/**
 * Parse a GetBucketLifecycleConfiguration response. Narrow by design: the
 * drill only needs the rule id/status/expiration values it wrote.
 */
export function parseLifecycleConfiguration(xml) {
  const rules = [];
  for (const match of String(xml ?? '').matchAll(/<Rule>([\s\S]*?)<\/Rule>/g)) {
    const block = match[1];
    rules.push({
      id: tagText(block, 'ID'),
      prefix: tagText(block, 'Prefix'),
      status: tagText(block, 'Status'),
      expirationDays: Number(tagText(block, 'Days')),
      noncurrentDays: Number(tagText(block, 'NoncurrentDays')),
      abortIncompleteDays: Number(tagText(block, 'DaysAfterInitiation')),
    });
  }
  return { configured: rules.length > 0, rules };
}

export function assessLifecycleConfiguration(parsed, {
  ruleId = LIFECYCLE_RULE_ID,
  expirationDays = LIFECYCLE_EXPIRATION_DAYS,
  noncurrentDays = LIFECYCLE_NONCURRENT_DAYS,
} = {}) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: Boolean(ok), detail: String(detail) });
  const rule = Array.isArray(parsed?.rules)
    ? parsed.rules.find((entry) => entry.id === ruleId)
    : null;
  add('lifecycle-rule-present', Boolean(rule), `rule id '${ruleId}'`);
  add('lifecycle-rule-enabled', rule?.status === 'Enabled', `status=${rule?.status ?? 'missing'}`);
  add('lifecycle-expiration', rule?.expirationDays === expirationDays,
    `expirationDays=${rule?.expirationDays ?? 'missing'} expected=${expirationDays}`);
  add('lifecycle-noncurrent-expiration', rule?.noncurrentDays === noncurrentDays,
    `noncurrentDays=${rule?.noncurrentDays ?? 'missing'} expected=${noncurrentDays}`);
  return { ok: checks.every((check) => check.ok), checks, rule: rule ?? null };
}

/**
 * Assess the delete-marker / version-delete semantics exercised on a
 * disposable key. Lifecycle expiry itself is asynchronous and day-granular,
 * so it is configured and read back, never waited on.
 */
export function assessDeletionBehavior({
  deleteMarkerCreated,
  latestAfterDeleteStatus,
  previousVersionsReadable,
  versionDeleteStatus,
  deletedVersionStatusAfterDelete,
  requirePermanentDelete = true,
} = {}) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: Boolean(ok), detail: String(detail) });
  add('delete-marker-created', deleteMarkerCreated === true,
    `deleteMarkerCreated=${deleteMarkerCreated === true}`);
  add('latest-hidden-by-delete-marker', latestAfterDeleteStatus === 404,
    `GET latest status=${latestAfterDeleteStatus ?? 'missing'} expected=404`);
  add('previous-versions-readable', previousVersionsReadable === true,
    `previousVersionsReadable=${previousVersionsReadable === true}`);
  add('specific-version-delete', versionDeleteStatus === 204 || versionDeleteStatus === 200,
    `DELETE version status=${versionDeleteStatus ?? 'missing'}`);
  const permanentDeleteEffective = deletedVersionStatusAfterDelete === 404;
  if (requirePermanentDelete) {
    add('deleted-version-gone', permanentDeleteEffective,
      `GET deleted version status=${deletedVersionStatusAfterDelete ?? 'missing'} expected=404`);
  } else {
    // S3Mock accepts DELETE ?versionId and still serves the version. That is an
    // emulator limitation, not evidence of S3 version-delete semantics, so it
    // is recorded and only the real MinIO path requires effective deletion.
    add('deleted-version-gone', true,
      `emulator permanent-delete not effective (status=${deletedVersionStatusAfterDelete ?? 'missing'}); recorded as limitation`);
  }
  return {
    ok: checks.every((check) => check.ok),
    checks,
    permanentDeleteEffective,
    requirePermanentDelete,
  };
}

/**
 * Parse the single tab-separated observation row produced by the restore
 * query. Column order is fixed by scripts/dr/pitr-drill.mjs.
 */
export function parseRepresentativeSchemaRow(text) {
  const fields = String(text ?? '').trim().split('\t');
  if (fields.length !== 14) {
    throw new PitrCoreError(
      `representative schema row has ${fields.length} fields, expected 14`,
      'bad-schema-row',
    );
  }
  const numeric = (index, name) => {
    const value = Number(fields[index]);
    if (!Number.isInteger(value) || value < 0) {
      throw new PitrCoreError(`representative schema field '${name}' is invalid: '${fields[index]}'`, 'bad-schema-row');
    }
    return value;
  };
  return {
    itwins: numeric(0, 'itwins'),
    imodels: numeric(1, 'imodels'),
    changesets: numeric(2, 'changesets'),
    namedVersions: numeric(3, 'namedVersions'),
    briefcases: numeric(4, 'briefcases'),
    checkpoints: numeric(5, 'checkpoints'),
    objectRefs: numeric(6, 'objectRefs'),
    changesetHead: numeric(7, 'changesetHead'),
    postTargetChangesets: numeric(8, 'postTargetChangesets'),
    postTargetCheckpoints: numeric(9, 'postTargetCheckpoints'),
    postTargetNamedVersions: numeric(10, 'postTargetNamedVersions'),
    briefcaseState: String(fields[11] ?? '').trim() || null,
    orphanObjectRefs: numeric(12, 'orphanObjectRefs'),
    orphanChangesets: numeric(13, 'orphanChangesets'),
  };
}

function numericField(observed, key) {
  const value = Number(observed?.[key]);
  return Number.isInteger(value) ? value : null;
}

/**
 * Compare the restored synthetic Hub/MS-style schema with the expected
 * pre-target state. This is fidelity at the table/row-shape level only; it is
 * not the real Hub/MS schema and does not run real migrations.
 */
export function assessRepresentativeSchema({ observed, expected = PITR_SCHEMA_EXPECTED } = {}) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: Boolean(ok), detail: String(detail) });
  for (const key of ['itwins', 'imodels', 'changesets', 'namedVersions', 'briefcases',
    'checkpoints', 'objectRefs']) {
    const actual = numericField(observed, key);
    add(`count:${key}`, actual !== null && actual === expected[key],
      `observed=${actual ?? 'missing'} expected=${expected[key]}`);
  }
  const head = numericField(observed, 'changesetHead');
  add('changeset-head', head !== null && head === expected.changesetHead,
    `observed=${head ?? 'missing'} expected=${expected.changesetHead}`);
  add('briefcase-state', observed?.briefcaseState === expected.briefcaseState,
    `observed=${observed?.briefcaseState ?? 'missing'} expected=${expected.briefcaseState}`);
  for (const key of ['postTargetChangesets', 'postTargetCheckpoints', 'postTargetNamedVersions',
    'orphanObjectRefs', 'orphanChangesets']) {
    const actual = numericField(observed, key);
    add(key, actual !== null && actual === expected[key],
      `observed=${actual ?? 'missing'} expected=${expected[key]}`);
  }
  return { ok: checks.every((check) => check.ok), checks, observed: observed ?? null, expected };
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
  if (!OBJECT_STORE_KINDS.includes(objectStore.kind)) {
    add(`objectStore.kind must be one of: ${OBJECT_STORE_KINDS.join(', ')}`);
  }
  if (!isNonEmptyString(objectStore.image)) add('objectStore.image is required');
  if (passed && objectStore.versioning?.source !== 'Enabled') add('source bucket versioning must be Enabled');
  if (passed && objectStore.versioning?.restore !== 'Enabled') add('restore bucket versioning must be Enabled');
  if (passed && objectStore.lossSimulation?.deleteMarkersCreated !== true) {
    add('object-loss simulation must create delete markers');
  }
  if (passed && objectStore.lossSimulation?.versionsStillReadable !== true) {
    add('pre-delete object versions must remain readable');
  }
  if (passed && !checkAllTrue(objectStore.deletionBehavior?.checks)) {
    add('delete-marker and version-delete behavior checks must pass');
  }
  if (passed && objectStore.kind === 'minio') {
    if (objectStore.lifecycle?.supported !== true) add('MinIO lifecycle configuration must be supported');
    if (!checkAllTrue(objectStore.lifecycle?.checks)) {
      add('MinIO lifecycle configuration checks must pass');
    }
    if (objectStore.retention?.enforcementSupported !== true) {
      add('MinIO object-lock retention enforcement must be demonstrated');
    }
    if (objectStore.deletionBehavior?.permanentDeleteEffective !== true) {
      add('MinIO version deletion must be effective (deleted version returns 404)');
    }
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

  const representative = report.representativeSchema ?? {};
  if (!representative.expected || typeof representative.expected !== 'object') {
    add('representativeSchema.expected is required');
  }
  if (passed && !representative.observed) add('representativeSchema.observed is required for a passed report');
  if (passed && !checkAllTrue(representative.checks)) {
    add('synthetic Hub/MS-style schema checks must pass');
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
  // Broad retention claim: a local lifecycle/object-lock drill is not a
  // backup/retention policy and never proves production retention.
  if (claims.retentionEnforcementProven !== false) {
    add('claims.retentionEnforcementProven must be false; use localRetentionEnforcementProven for drill evidence');
  }
  if (claims.localRetentionEnforcementProven === true) {
    if (objectStore.kind !== 'minio') {
      add('claims.localRetentionEnforcementProven requires a real object store (MinIO)');
    }
    if (objectStore.retention?.enforcementSupported !== true) {
      add('claims.localRetentionEnforcementProven requires a demonstrated retention block');
    }
  }
  if (!passed) {
    for (const claim of ['localPitrProven', 'localObjectVersioningProven', 'localJointRestoreProven',
      'localRetentionEnforcementProven', 'rpoTargetAchievedThisRun', 'rtoTargetAchievedThisRun']) {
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
    if (objectStore.kind === 'minio' && claims.localRetentionEnforcementProven !== true) {
      add('claims.localRetentionEnforcementProven must be true for a passed MinIO drill');
    }
    if (objectStore.kind !== 'minio' && claims.localRetentionEnforcementProven !== false) {
      add('claims.localRetentionEnforcementProven must be false for an emulator drill');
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

export function localLimitations(objectStoreKind = DEFAULT_OBJECT_STORE_KIND) {
  const kind = assertObjectStoreKind(objectStoreKind);
  return [
    'Local/LAN isolated Docker drill only: single-node PostgreSQL, single-node object store and a single Node process; no HA, failover, replication, or cross-region evidence.',
    kind === 'minio'
      ? 'Object storage is a single-node local MinIO server built from the pinned official release; versioning, per-version reads, delete-marker/version-delete semantics and object-lock retention are exercised, but there is no HA, erasure-coded multi-node durability, CRR, KMS, or off-host backup.'
      : 'Object storage is Adobe S3Mock (S3 emulator), not a real object store; versioning and per-version reads are exercised, but object-lock retention enforcement, lifecycle rules and durable persistence are not.',
    'The lifecycle rule is configured and read back only. Expiry is day-granular and asynchronous, so no object was actually expired by the lifecycle scanner in this run; a lifecycle rule is not a backup policy.',
    'The measured RPO/RTO are single-run values on a tiny synthetic data set; they do not prove sustained compliance, production scale, or business acceptance.',
    'The database schema is a synthetic Hub/MS-style approximation (hub_itwins/hub_imodels/hub_changesets/hub_named_versions/ms_briefcases/ms_checkpoints/ms_object_refs plus drill markers), not the real Hub/MS schema, migrations, or ledger/checkpoint implementation.',
    'No production provider, credential, customer object, backup repository, or private evidence is included in this report.',
    'This drill cannot close G1 item 12 by itself: production-grade PITR/object-versioning evidence, multi-node durability, backup policy/retention ownership, HITL sign-off, and provider selection remain open.',
  ];
}

export function buildEmptyReportSkeleton({
  drillId,
  projectName,
  generatedAtUtc = new Date().toISOString(),
  objectStoreKind = DEFAULT_OBJECT_STORE_KIND,
  objectStoreImage = null,
}) {
  const kind = assertObjectStoreKind(objectStoreKind);
  const image = objectStoreImage ?? objectStoreImageFor(kind, undefined);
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
      objectStoreKind: kind,
      objectStoreImage: image,
      objectStoreRelease: kind === 'minio' ? MINIO_RELEASE : null,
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
    representativeSchema: {
      expected: PITR_SCHEMA_EXPECTED,
      observed: null,
      checks: [],
      note: 'synthetic Hub/MS-style table shapes only; not the real Hub/MS schema',
    },
    objectStore: {
      kind,
      image,
      versioning: {},
      retention: {},
      lifecycle: {},
      deletionBehavior: {},
      manifest: { versions: [] },
      restore: {},
      lossSimulation: {},
    },
    integrity: { checks: [], errors: [], crossStoreReconciliationPassed: false },
    rpo: { targetSeconds: RPO_TARGET_SECONDS, archiveTimeoutBoundSeconds: ARCHIVE_TIMEOUT_SECONDS },
    rto: { targetSeconds: RTO_TARGET_SECONDS },
    claims: {
      localPitrProven: false,
      localObjectVersioningProven: false,
      localJointRestoreProven: false,
      localRetentionEnforcementProven: false,
      retentionEnforcementProven: false,
      rpoTargetAchievedThisRun: false,
      rtoTargetAchievedThisRun: false,
      productionDisasterRecoveryProven: false,
      g1Item12Closed: false,
      gateClaim: false,
    },
    limitations: localLimitations(kind),
    cleanup: { performed: false, volumesDeleted: false, workspaceRetained: true, residualResources: [] },
    evidenceFiles: [],
  };
}
