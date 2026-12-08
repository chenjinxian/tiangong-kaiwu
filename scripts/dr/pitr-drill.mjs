#!/usr/bin/env node
/**
 * Isolated PostgreSQL PITR + object-versioning drill runner (local/LAN).
 *
 * What it does (single `run` command):
 *   1. creates a one-off workspace under <repo>/.drill/ and an isolated compose
 *      project `tiangong-kaiwu-drill-pitr*`;
 *   2. starts PostgreSQL 17 with WAL archiving (archive_mode=on,
 *      archive_timeout=60s) and either Adobe S3Mock (default emulator) or a
 *      single-node MinIO server (--object-store minio), each with versioned
 *      buckets; MinIO additionally gets object-lock retention and a lifecycle
 *      rule;
 *   3. seeds a synthetic Hub/MS-style schema + versioned blob set + DB
 *      references, takes a base backup;
 *   4. advances both sides with a second object version, forces a WAL switch,
 *      waits for archiving, then adds a post-archive edit and SIGKILLs PostgreSQL
 *      to simulate a crash with an unarchived WAL tail;
 *   5. restores the base backup + archived WAL to a declared target time into a
 *      separate disposable restore volume, keeps it read-only, and verifies
 *      markers/schema/rows;
 *   6. simulates object loss with delete markers, restores the exact manifest
 *      versions into a separate bucket by version ID, and reconciles the
 *      recovered DB rows against the restored object bytes/SHA-256;
 *   7. measures RPO/RTO, writes an honest local report (production/Gate claims
 *      always false), and tears down the drill project/volumes.
 *
 * This is deliberately NOT a production DR executor. S3Mock is an emulator
 * (retention/permanent-version-delete unsupported); MinIO is a real S3 server
 * but single-node, with no HA/CRR/KMS/off-host backup. Both are local drills.
 *
 * Commands:
 *   run       create -> preflight -> up -> seed -> basebackup -> advance ->
 *             restore -> verify -> teardown -> report
 *   create | preflight | up | seed | basebackup | advance | restore | verify |
 *   down | report | status
 *
 * Examples:
 *   node scripts/dr/pitr-drill.mjs run
 *   node scripts/dr/pitr-drill.mjs run --drill-id pitr-20261205-01 --port-offset 3
 *   node scripts/dr/pitr-drill.mjs run --object-store minio \
 *     --confirm-project tiangong-kaiwu-drill-pitr --ack-real-object-store
 *   node scripts/dr/pitr-drill.mjs status --workspace .drill/pitr-20261205-01
 *
 * All destructive Docker operations stay inside the validated drill project.
 */

import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseDotEnv, serializeDotEnv } from './drill-core.mjs';
import {
  ARCHIVE_COMMAND,
  ARCHIVE_TIMEOUT_SECONDS,
  DEFAULT_OBJECT_STORE_KIND,
  DEFAULT_PITR_PROJECT,
  LIFECYCLE_RULE_ID,
  MINIO_HEALTH_PATH,
  MINIO_LOCAL_IMAGE,
  MINIO_REGION,
  MINIO_RELEASE,
  MINIO_UPSTREAM_IMAGE,
  OBJECT_STORE_KINDS,
  PITR_BRIEFCASE_ID,
  PITR_DB_SCHEMA,
  PITR_IMODEL_ID,
  PITR_OBJECT_KINDS,
  PITR_OBJECT_KEYS,
  PITR_POST_TARGET_KEY,
  PITR_POST_TARGET_ROWS,
  PITR_SCHEMA_EXPECTED,
  PITR_SCHEMA_VERSION,
  POSTGRES_IMAGE,
  RPO_TARGET_SECONDS,
  RTO_TARGET_SECONDS,
  assessDeletionBehavior,
  assessLifecycleConfiguration,
  assessPitrRestore,
  assessRepresentativeSchema,
  assertMinioCredentials,
  assertObjectStoreKind,
  assertPitrProjectName,
  buildEmptyReportSkeleton,
  buildLifecycleConfigurationXml,
  buildObjectContent,
  buildPitrEnvValues,
  compareCrossStore,
  computeRpo,
  computeRto,
  computePitrPorts,
  expectedPitrVolumes,
  isPitrProjectName,
  newestVersionUtc,
  md5Base64,
  objectStoreHostPort,
  objectStoreImageFor,
  objectStoreServiceName,
  parseDbRows,
  parseLifecycleConfiguration,
  parseMarkers,
  parseRepresentativeSchemaRow,
  parseS3VersionList,
  parseScalar,
  pitrBucketNames,
  selectVersionsAtTarget,
  signAwsV4,
  utcMs,
  validatePitrReport,
  verifyPitrIsolation,
} from './pitr-core.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const COMPOSE_TEMPLATE = join(SCRIPT_DIR, 'docker-compose.pitr.yml');
const DRILL_ROOT = join(REPO_ROOT, '.drill');
const META_FILE = 'pitr-meta.json';
const STATE_FILE = 'pitr-state.json';
const EVIDENCE_DIR = 'evidence';
const DB_USER = 'drill';
const DB_NAME = 'drill';
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;

// Process-local credentials for the MinIO path. Never persisted to meta,
// state, reports, or command logs; reloaded from the 0600 workspace .env by
// every phase that talks to the object store.
let ACTIVE_OBJECT_STORE_AUTH = null;

const EXIT = Object.freeze({ OK: 0, DRILL_FAILED: 1, USAGE: 2, REFUSED: 3 });

class DrillError extends Error {
  constructor(message, code = EXIT.DRILL_FAILED) {
    super(message);
    this.name = 'DrillError';
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* CLI                                                                */
/* ------------------------------------------------------------------ */

const COMMANDS = Object.freeze([
  'run', 'create', 'preflight', 'up', 'seed', 'basebackup', 'advance',
  'restore', 'verify', 'down', 'report', 'status', 'help',
]);

const OPTION_SPECS = Object.freeze({
  'drill-id': 'string',
  project: 'string',
  'port-offset': 'string',
  'object-store': 'string',
  'minio-image': 'string',
  'ack-real-object-store': 'boolean',
  workspace: 'string',
  'keep-volumes': 'boolean',
  'keep-workspace': 'boolean',
  'delete-volumes': 'boolean',
  'confirm-project': 'string',
  json: 'boolean',
  help: 'boolean',
});

function parseArgs(argv) {
  const args = [...argv];
  let command = 'run';
  if (args.length > 0 && !args[0].startsWith('-')) command = args.shift();
  if (!COMMANDS.includes(command)) {
    throw new DrillError(`unknown command '${command}'`, EXIT.USAGE);
  }
  const options = { command };
  while (args.length > 0) {
    const token = args.shift();
    if (!token.startsWith('--')) {
      throw new DrillError(`unexpected argument '${token}'`, EXIT.USAGE);
    }
    let name = token.slice(2);
    let value = null;
    const equals = name.indexOf('=');
    if (equals >= 0) {
      value = name.slice(equals + 1);
      name = name.slice(0, equals);
    }
    const type = OPTION_SPECS[name];
    if (!type) throw new DrillError(`unknown option '--${name}'`, EXIT.USAGE);
    if (type === 'boolean') {
      if (value !== null) throw new DrillError(`option '--${name}' does not take a value`, EXIT.USAGE);
      options[name] = true;
      continue;
    }
    if (value === null) {
      if (args.length === 0) throw new DrillError(`option '--${name}' requires a value`, EXIT.USAGE);
      value = args.shift();
    }
    options[name] = value;
  }
  return options;
}

/* ------------------------------------------------------------------ */
/* Basic helpers                                                      */
/* ------------------------------------------------------------------ */

function nowIso() {
  return new Date().toISOString();
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function tail(text, max = 1600) {
  const value = String(text ?? '').trim();
  return value.length <= max ? value : `…${value.slice(-max)}`;
}

function checkAllChecks(checks) {
  return Array.isArray(checks) && checks.length > 0 && checks.every((check) => check?.ok === true);
}

function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

function writeTextAtomic(path, text, mode) {
  const temp = `${path}.tmp-${process.pid}`;
  writeFileSync(temp, text, mode === undefined ? undefined : { mode });
  copyFileSync(temp, path);
  rmSync(temp, { force: true });
}

function writeJsonAtomic(path, value) {
  writeTextAtomic(path, `${JSON.stringify(value, null, 2)}\n`);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function fileSha256(path) {
  return sha256(readFileSync(path));
}

function isInside(child, parent) {
  const rel = relative(resolve(parent), resolve(child));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function defaultDrillId() {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  return `pitr-${stamp}`;
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * HITL gate for the real object-store path. Selecting MinIO means the drill
 * talks to a real S3 server (not an emulator), so the operator must confirm
 * the drill project and explicitly acknowledge the object-store mode before
 * any workspace/Docker operation.
 */
function assertMinioHitl(options, projectName, kind) {
  if (kind !== 'minio') return;
  if (options['confirm-project'] !== projectName) {
    throw new DrillError(
      `MinIO drills require --confirm-project ${projectName} (HITL gate)`,
      EXIT.REFUSED,
    );
  }
  if (options['ack-real-object-store'] !== true) {
    throw new DrillError(
      'MinIO drills require --ack-real-object-store (HITL gate: real S3 server, not an emulator)',
      EXIT.REFUSED,
    );
  }
}

/**
 * Load and validate object-store credentials from the 0600 workspace .env.
 * MinIO fails closed if credentials are missing, weak, or default. The values
 * stay in this process only.
 */
function initObjectStoreAuth(workspace, meta) {
  if (meta.objectStoreKind !== 'minio') {
    ACTIVE_OBJECT_STORE_AUTH = null;
    return null;
  }
  const env = parseDotEnv(readFileSync(workspacePaths(workspace).envPath, 'utf8'));
  ACTIVE_OBJECT_STORE_AUTH = assertMinioCredentials(env);
  return ACTIVE_OBJECT_STORE_AUTH;
}

function requireObjectStoreAuth(meta) {
  if (meta.objectStoreKind !== 'minio') return null;
  if (!ACTIVE_OBJECT_STORE_AUTH) {
    throw new DrillError('MinIO credentials are not initialized; run preflight first');
  }
  return ACTIVE_OBJECT_STORE_AUTH;
}

/* ------------------------------------------------------------------ */
/* Process execution                                                  */
/* ------------------------------------------------------------------ */

function runProcess(command, args, { cwd = REPO_ROOT, env = process.env, input, timeoutMs = 120000 } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    input,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    status: result.error && result.status === null ? -1 : result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error ?? null,
  };
}

function mustRun(command, args, options, what) {
  const result = runProcess(command, args, options);
  if (result.status !== 0) {
    throw new DrillError(
      `${what} failed (exit ${result.status}): ${tail(result.stderr || result.stdout)}`,
    );
  }
  return result;
}

function docker(args, options = {}) {
  return runProcess('docker', args, { timeoutMs: 120000, ...options });
}

function mustDocker(args, options, what) {
  return mustRun('docker', args, { timeoutMs: 120000, ...options }, what);
}

function assertDockerAvailable() {
  const version = docker(['version', '--format', '{{.Server.Version}}']);
  if (version.status !== 0) {
    throw new DrillError(`Docker daemon is not reachable: ${tail(version.stderr || version.stdout)}`);
  }
  const compose = docker(['compose', 'version']);
  if (compose.status !== 0) {
    throw new DrillError(`docker compose is not available: ${tail(compose.stderr || compose.stdout)}`);
  }
  return {
    dockerServer: String(version.stdout).trim(),
    compose: String(compose.stdout).trim(),
  };
}

/* ------------------------------------------------------------------ */
/* Workspace/meta/state                                               */
/* ------------------------------------------------------------------ */

function workspacePaths(workspace) {
  return {
    workspace,
    metaPath: join(workspace, META_FILE),
    statePath: join(workspace, STATE_FILE),
    composePath: join(workspace, 'docker-compose.yml'),
    envPath: join(workspace, '.env'),
    evidenceDir: join(workspace, EVIDENCE_DIR),
  };
}

function loadMeta(workspace) {
  const paths = workspacePaths(workspace);
  if (!existsSync(paths.metaPath)) {
    throw new DrillError(`drill workspace is not initialized: ${workspace}`, EXIT.USAGE);
  }
  return readJson(paths.metaPath);
}

function loadState(workspace) {
  const paths = workspacePaths(workspace);
  if (!existsSync(paths.statePath)) {
    throw new DrillError(`drill state is missing: ${paths.statePath}`, EXIT.USAGE);
  }
  return readJson(paths.statePath);
}

function saveState(workspace, state) {
  writeJsonAtomic(workspacePaths(workspace).statePath, state);
}

function recordPhase(state, name, status, details = {}, error = null) {
  const startedAtUtc = state.phaseStart?.[name] ?? nowIso();
  const startedMs = Date.parse(startedAtUtc);
  const phase = {
    name,
    status,
    startedAtUtc,
    finishedAtUtc: nowIso(),
    durationMs: Number.isNaN(startedMs) ? null : Date.now() - startedMs,
    details: details ?? {},
  };
  if (error) phase.error = String(error.message ?? error);
  state.phases = (state.phases ?? []).filter((entry) => entry.name !== name);
  state.phases.push(phase);
  delete state.phaseStart?.[name];
  return phase;
}

function startPhase(state, name) {
  state.phaseStart = state.phaseStart ?? {};
  state.phaseStart[name] = nowIso();
  return state.phaseStart[name];
}

function logCommand(state, args) {
  state.commandLog = state.commandLog ?? [];
  state.commandLog.push({ atUtc: nowIso(), command: args.map(String) });
  if (state.commandLog.length > 300) state.commandLog.splice(0, state.commandLog.length - 300);
}

/* ------------------------------------------------------------------ */
/* Compose / containers                                               */
/* ------------------------------------------------------------------ */

function compose(workspace, meta, args, { timeoutMs = 180000, input } = {}) {
  const paths = workspacePaths(workspace);
  const commandArgs = [
    'compose',
    '--project-name', meta.projectName,
    '--env-file', paths.envPath,
    '-f', paths.composePath,
    ...args,
  ];
  return docker(commandArgs, { cwd: workspace, timeoutMs, input });
}

function mustCompose(workspace, meta, state, args, what, options = {}) {
  logCommand(state, ['docker', 'compose', '--project-name', meta.projectName, ...args]);
  const result = compose(workspace, meta, args, options);
  if (result.status !== 0) {
    throw new DrillError(`${what} failed (exit ${result.status}): ${tail(result.stderr || result.stdout)}`);
  }
  return result;
}

function composeContainerId(workspace, meta, service) {
  const result = compose(workspace, meta, ['ps', '-q', service]);
  if (result.status !== 0) return null;
  const ids = String(result.stdout).split(/\r?\n/).map((line) => line.trim())
    .filter((line) => /^[0-9a-f]{12,64}$/.test(line));
  return ids.length === 1 ? ids[0] : null;
}

function containerRunning(name) {
  const result = docker(['inspect', '--format', '{{.State.Running}}', name]);
  return result.status === 0 && String(result.stdout).trim() === 'true';
}

function containerLogs(name, maxLines = 80) {
  const result = docker(['logs', '--tail', String(maxLines), name]);
  return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

function snapshotOtherProjects(projectName) {
  const containers = docker([
    'ps', '-a', '--format', '{{.Label "com.docker.compose.project"}}|{{.Names}}|{{.State}}',
  ]);
  const volumes = docker(['volume', 'ls', '--format', '{{.Name}}|{{.Label "com.docker.compose.project"}}']);
  const containerLines = String(containers.stdout ?? '').split(/\r?\n/).filter(Boolean)
    .map((line) => {
      const [project, name, state] = line.split('|');
      return { project, name, state };
    })
    .filter((entry) => entry.project && entry.project !== projectName);
  const volumeLines = String(volumes.stdout ?? '').split(/\r?\n/).filter(Boolean)
    .map((line) => {
      const [name, project] = line.split('|');
      return { name, project };
    })
    .filter((entry) => entry.project !== projectName && !entry.name.startsWith(`${projectName}-`));
  return {
    containers: containerLines.map((entry) => `${entry.project}|${entry.name}|${entry.state}`).sort(),
    volumes: volumeLines.map((entry) => `${entry.project || '-'}|${entry.name}`).sort(),
  };
}

function snapshotMainProject() {
  const containers = docker([
    'ps', '-a', '--filter', 'label=com.docker.compose.project=tiangong-kaiwu',
    '--format', '{{.ID}}|{{.Names}}|{{.State}}|{{.Image}}',
  ]);
  const volumes = docker([
    'volume', 'ls', '--filter', 'label=com.docker.compose.project=tiangong-kaiwu',
    '--format', '{{.Name}}',
  ]);
  return {
    containers: String(containers.stdout ?? '').split(/\r?\n/).filter(Boolean).sort(),
    volumes: String(volumes.stdout ?? '').split(/\r?\n/).filter(Boolean).sort(),
  };
}

function compareSnapshots(before, after) {
  const keys = ['containers', 'volumes'];
  const report = { unchanged: true, added: [], removed: [] };
  for (const key of keys) {
    const beforeSet = new Set(before?.[key] ?? []);
    const afterSet = new Set(after?.[key] ?? []);
    for (const line of afterSet) {
      if (!beforeSet.has(line)) report.added.push(`${key}:${line}`);
    }
    for (const line of beforeSet) {
      if (!afterSet.has(line)) report.removed.push(`${key}:${line}`);
    }
  }
  report.added.sort();
  report.removed.sort();
  report.unchanged = report.added.length === 0 && report.removed.length === 0;
  return report;
}

function assertPortsFree(meta) {
  const result = docker(['ps', '--format', '{{.Names}}|{{.Ports}}']);
  if (result.status !== 0) throw new DrillError(`cannot list docker containers: ${tail(result.stderr)}`);
  const wanted = Object.entries(meta.ports ?? {});
  const conflicts = [];
  for (const line of String(result.stdout ?? '').split(/\r?\n/).filter(Boolean)) {
    const [name, portsText] = line.split('|');
    if (String(name).startsWith(`${meta.projectName}-`)) continue;
    for (const [label, port] of wanted) {
      const pattern = new RegExp(`(?:127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::\\]):${port}->`);
      if (pattern.test(portsText ?? '')) conflicts.push(`${label}:${port} is published by ${name}`);
    }
  }
  if (conflicts.length > 0) {
    throw new DrillError(`drill ports are already in use: ${conflicts.join('; ')}`, EXIT.REFUSED);
  }
}

function ensureImage(image) {
  const inspect = docker(['image', 'inspect', image, '--format', '{{.Id}}']);
  if (inspect.status === 0) {
    return { image, present: true, imageId: String(inspect.stdout).trim(), pulled: false };
  }
  const pull = docker(['pull', image], { timeoutMs: 600000 });
  if (pull.status !== 0) {
    throw new DrillError(
      `image '${image}' is not present and could not be pulled: ${tail(pull.stderr || pull.stdout)}`,
    );
  }
  const after = docker(['image', 'inspect', image, '--format', '{{.Id}}']);
  return { image, present: after.status === 0, imageId: String(after.stdout ?? '').trim(), pulled: true };
}

/* ------------------------------------------------------------------ */
/* PostgreSQL helpers                                                 */
/* ------------------------------------------------------------------ */

function psql(container, sql, { timeoutMs = 60000, allowFailure = false } = {}) {
  const args = [
    'exec', '-i', container, 'psql',
    '-U', DB_USER, '-d', DB_NAME,
    '-X', '-v', 'ON_ERROR_STOP=1',
    '-q', '-t', '-A', '-F', '\t',
    '-c', sql,
  ];
  const result = docker(args, { timeoutMs });
  if (result.status !== 0 && !allowFailure) {
    throw new DrillError(`psql failed (exit ${result.status}): ${tail(result.stderr || result.stdout)}`);
  }
  return result;
}

function psqlValue(container, sql) {
  const value = psql(container, sql).stdout.trim();
  return value === '' ? null : value;
}

function pgTimestampExpr(column) {
  return `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

/**
 * PostgreSQL GUCs accept ISO timestamps but not the trailing `Z` form used in
 * JSON. Convert to `YYYY-MM-DD HH:MM:SS.mmm+00` before writing
 * recovery_target_time.
 */
function pgRecoveryTimestamp(isoUtc) {
  const ms = Date.parse(isoUtc);
  if (Number.isNaN(ms)) throw new DrillError(`invalid recovery target: ${isoUtc}`);
  return new Date(ms).toISOString().replace('T', ' ').replace('Z', '+00');
}

function waitForPostgres(container, timeoutSec = 120) {
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    // The official image starts a temporary initdb server with
    // listen_addresses='' and then stops it before starting the final server.
    // pg_isready alone can race that shutdown, so require a queryable final
    // server with a non-empty listen_addresses.
    const probe = docker([
      'exec', container, 'psql', '-U', DB_USER, '-d', DB_NAME,
      '-X', '-q', '-t', '-A', '-c', "SELECT current_setting('listen_addresses');",
    ]);
    if (probe.status === 0 && String(probe.stdout ?? '').trim() !== '') return;
    if (!containerRunning(container)) {
      throw new DrillError(`PostgreSQL container stopped during startup:\n${containerLogs(container)}`);
    }
    spawnSleep(500);
  }
  throw new DrillError(`PostgreSQL did not become ready within ${timeoutSec}s`);
}

function spawnSleep(ms) {
  // Synchronous sleep used only inside poll loops; the runner is CLI-sequential.
  const sab = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(sab, 0, 0, ms);
}

/* ------------------------------------------------------------------ */
/* S3 (S3Mock) helpers                                                */
/* ------------------------------------------------------------------ */

function s3Base(meta) {
  return `http://127.0.0.1:${objectStoreHostPort(meta)}`;
}

function s3Path(bucket, key) {
  if (!bucket) return '/';
  let path = `/${encodeURIComponent(bucket)}`;
  if (key) path += `/${key.split('/').map(encodeURIComponent).join('/')}`;
  return path;
}

async function s3Request(meta, { method = 'GET', bucket = '', key = '', query = '', headers = {}, body } = {}) {
  const url = `${s3Base(meta)}${s3Path(bucket, key)}${query ? `?${query}` : ''}`;
  const requestHeaders = { ...headers };
  if (meta.objectStoreKind === 'minio') {
    const bodyBytes = body === undefined || body === null
      ? Buffer.alloc(0)
      : (Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
    if (bodyBytes.length > 0) {
      const hasMd5 = Object.keys(requestHeaders).some((name) => name.toLowerCase() === 'content-md5');
      if (!hasMd5) requestHeaders['content-md5'] = md5Base64(bodyBytes);
    }
    const auth = requireObjectStoreAuth(meta);
    const signed = signAwsV4({
      method,
      url,
      headers: requestHeaders,
      body: body ?? '',
      accessKeyId: auth.accessKeyId,
      secretAccessKey: auth.secretAccessKey,
      region: MINIO_REGION,
      service: 's3',
    });
    Object.assign(requestHeaders, signed.headers);
  }
  const response = await fetch(url, { method, headers: requestHeaders, body });
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    status: response.status,
    ok: response.ok,
    headers: response.headers,
    text: buffer.toString('utf8'),
    buffer,
    url,
  };
}

function s3Error(response) {
  const code = /<Code>([^<]*)<\/Code>/.exec(response.text)?.[1] ?? '';
  const message = /<Message>([^<]*)<\/Message>/.exec(response.text)?.[1] ?? '';
  return `${response.status} ${code} ${message}`.trim();
}

function s3Expect(response, what, statuses = [200]) {
  if (!statuses.includes(response.status)) {
    throw new DrillError(`${what} failed: ${s3Error(response)}`);
  }
  return response;
}

async function s3Wait(meta, timeoutSec = 120) {
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    try {
      const response = await s3Request(meta, { method: 'GET' });
      if (response.status === 200) return;
    } catch {
      // container not up yet
    }
    await sleep(500);
  }
  throw new DrillError(`S3Mock did not become ready within ${timeoutSec}s`);
}

async function minioWait(meta, timeoutSec = 120) {
  const deadline = Date.now() + timeoutSec * 1000;
  const url = `${s3Base(meta)}${MINIO_HEALTH_PATH}`;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // container not up yet
    }
    await sleep(500);
  }
  throw new DrillError(`MinIO did not become ready within ${timeoutSec}s at ${url}`);
}

async function s3CreateBucket(meta, bucket, { objectLock = false } = {}) {
  const headers = objectLock ? { 'x-amz-bucket-object-lock-enabled': 'true' } : {};
  const response = await s3Request(meta, { method: 'PUT', bucket, headers });
  s3Expect(response, `create bucket ${bucket}`);
}

async function s3SetVersioning(meta, bucket, status = 'Enabled') {
  const body = `<VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Status>${status}</Status></VersioningConfiguration>`;
  const response = await s3Request(meta, {
    method: 'PUT',
    bucket,
    query: 'versioning',
    headers: { 'content-type': 'application/xml' },
    body,
  });
  s3Expect(response, `set versioning ${bucket}`);
}

async function s3GetVersioning(meta, bucket) {
  const response = await s3Request(meta, { method: 'GET', bucket, query: 'versioning' });
  s3Expect(response, `get versioning ${bucket}`);
  return /<Status>([^<]*)<\/Status>/.exec(response.text)?.[1] ?? 'Unknown';
}

async function s3GetObjectLock(meta, bucket) {
  const response = await s3Request(meta, { method: 'GET', bucket, query: 'object-lock' });
  if (response.status !== 200) return { status: `http-${response.status}`, enabled: false };
  return { status: 'Enabled', enabled: /<ObjectLockEnabled>Enabled<\/ObjectLockEnabled>/.test(response.text) };
}

async function s3PutLifecycle(meta, bucket, xml) {
  const response = await s3Request(meta, {
    method: 'PUT',
    bucket,
    query: 'lifecycle',
    headers: { 'content-type': 'application/xml' },
    body: xml,
  });
  s3Expect(response, `put lifecycle ${bucket}`, [200, 204]);
  return response;
}

async function s3GetLifecycle(meta, bucket) {
  const response = await s3Request(meta, { method: 'GET', bucket, query: 'lifecycle' });
  s3Expect(response, `get lifecycle ${bucket}`);
  return response;
}

async function s3DeleteLifecycle(meta, bucket) {
  return s3Request(meta, { method: 'DELETE', bucket, query: 'lifecycle' });
}

async function s3ListAllVersions(meta, bucket) {
  const all = { versions: [], deleteMarkers: [] };
  let keyMarker = '';
  let versionIdMarker = '';
  for (let page = 0; page < 50; page += 1) {
    let query = 'versions';
    if (keyMarker) query += `&key-marker=${encodeURIComponent(keyMarker)}`;
    if (versionIdMarker) query += `&version-id-marker=${encodeURIComponent(versionIdMarker)}`;
    const response = await s3Request(meta, { method: 'GET', bucket, query });
    s3Expect(response, `list versions ${bucket}`);
    const parsed = parseS3VersionList(response.text);
    all.versions.push(...parsed.versions);
    all.deleteMarkers.push(...parsed.deleteMarkers);
    if (!parsed.isTruncated) return all;
    keyMarker = parsed.nextKeyMarker ?? '';
    versionIdMarker = parsed.nextVersionIdMarker ?? '';
    if (!keyMarker && !versionIdMarker) return all;
  }
  throw new DrillError(`version listing for ${bucket} exceeded 50 pages`);
}

async function s3PutObject(meta, bucket, key, body) {
  const response = await s3Request(meta, {
    method: 'PUT',
    bucket,
    key,
    headers: { 'content-type': 'application/octet-stream' },
    body,
  });
  s3Expect(response, `put object ${bucket}/${key}`);
  const versionId = response.headers.get('x-amz-version-id');
  if (!versionId) {
    throw new DrillError(`put object ${bucket}/${key} returned no x-amz-version-id; versioning is not active`);
  }
  return versionId;
}

async function s3GetObject(meta, bucket, key, versionId = null) {
  const query = versionId ? `versionId=${encodeURIComponent(versionId)}` : '';
  const response = await s3Request(meta, { method: 'GET', bucket, key, query });
  s3Expect(response, `get object ${bucket}/${key}${versionId ? `?versionId=${versionId}` : ''}`);
  return {
    versionId: response.headers.get('x-amz-version-id'),
    bytes: response.buffer.length,
    sha256: sha256(response.buffer),
    buffer: response.buffer,
  };
}

async function s3GetObjectAllow404(meta, bucket, key, versionId = null) {
  const query = versionId ? `versionId=${encodeURIComponent(versionId)}` : '';
  const response = await s3Request(meta, { method: 'GET', bucket, key, query });
  if (response.status === 404) {
    return { status: 404, found: false, versionId: null, bytes: 0, sha256: null };
  }
  s3Expect(response, `get object ${bucket}/${key}`);
  return {
    status: response.status,
    found: true,
    versionId: response.headers.get('x-amz-version-id'),
    bytes: response.buffer.length,
    sha256: sha256(response.buffer),
    buffer: response.buffer,
  };
}

async function s3HeadObject(meta, bucket, key, versionId = null) {
  const query = versionId ? `versionId=${encodeURIComponent(versionId)}` : '';
  return s3Request(meta, { method: 'HEAD', bucket, key, query });
}

async function s3CopyVersion(meta, sourceBucket, destBucket, key, versionId) {
  const source = `/${sourceBucket}/${key}?versionId=${encodeURIComponent(versionId)}`;
  const response = await s3Request(meta, {
    method: 'PUT',
    bucket: destBucket,
    key,
    headers: { 'x-amz-copy-source': source },
  });
  s3Expect(response, `copy ${sourceBucket}/${key}@${versionId} to ${destBucket}`);
  // S3 CopyObject can return HTTP 200 with an <Error> body.
  if (/<Error>/.test(response.text)) {
    throw new DrillError(`copy ${sourceBucket}/${key}@${versionId} returned an error body: ${s3Error(response)}`);
  }
  const copySourceVersionId = response.headers.get('x-amz-copy-source-version-id') ||
    /<CopySourceVersionId>([^<]*)<\/CopySourceVersionId>/.exec(response.text)?.[1] ||
    '';
  let destVersionId = response.headers.get('x-amz-version-id');
  if (!destVersionId) {
    const head = await s3HeadObject(meta, destBucket, key);
    s3Expect(head, `head restored ${destBucket}/${key}`, [200]);
    destVersionId = head.headers.get('x-amz-version-id');
  }
  if (!destVersionId) throw new DrillError(`restored object ${destBucket}/${key} has no destination version ID`);
  const content = await s3GetObject(meta, destBucket, key, destVersionId);
  return {
    key,
    sourceVersionId: copySourceVersionId ?? '',
    versionId: destVersionId,
    sha256: content.sha256,
    bytes: content.bytes,
  };
}

async function s3DeleteLatest(meta, bucket, key) {
  const response = await s3Request(meta, { method: 'DELETE', bucket, key });
  s3Expect(response, `delete latest ${bucket}/${key}`, [204, 200]);
  return response.headers.get('x-amz-delete-marker') === 'true' ||
    response.status === 204;
}

async function s3PutRetention(meta, bucket, key, versionId, { mode = 'GOVERNANCE', retainUntilUtc }) {
  const body = `<Retention xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Mode>${mode}</Mode><RetainUntilDate>${retainUntilUtc}</RetainUntilDate></Retention>`;
  const response = await s3Request(meta, {
    method: 'PUT',
    bucket,
    key,
    query: `retention&versionId=${encodeURIComponent(versionId)}`,
    headers: { 'content-type': 'application/xml' },
    body,
  });
  s3Expect(response, `put retention ${bucket}/${key}@${versionId}`);
  return response;
}

async function s3GetRetention(meta, bucket, key, versionId) {
  const response = await s3Request(meta, {
    method: 'GET',
    bucket,
    key,
    query: `retention&versionId=${encodeURIComponent(versionId)}`,
  });
  s3Expect(response, `get retention ${bucket}/${key}@${versionId}`);
  return {
    mode: /<Mode>([^<]*)<\/Mode>/.exec(response.text)?.[1] ?? null,
    retainUntilDate: /<RetainUntilDate>([^<]*)<\/RetainUntilDate>/.exec(response.text)?.[1] ?? null,
  };
}

async function s3DeleteVersion(meta, bucket, key, versionId) {
  return s3Request(meta, {
    method: 'DELETE',
    bucket,
    key,
    query: `versionId=${encodeURIComponent(versionId)}`,
  });
}

/* ------------------------------------------------------------------ */
/* Workspace creation and preflight                                   */
/* ------------------------------------------------------------------ */

function createWorkspace(options) {
  if (!existsSync(COMPOSE_TEMPLATE)) {
    throw new DrillError(`missing compose template: ${COMPOSE_TEMPLATE}`);
  }
  const drillId = options['drill-id'] ?? defaultDrillId();
  if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(drillId)) {
    throw new DrillError('drill id must be 3..64 lowercase letters/digits/hyphens', EXIT.USAGE);
  }
  const projectName = options.project ?? DEFAULT_PITR_PROJECT;
  assertPitrProjectName(projectName);
  const portOffset = Number(options['port-offset'] ?? 0);
  const ports = computePitrPorts(portOffset);
  const objectStoreKind = assertObjectStoreKind(options['object-store'] ?? DEFAULT_OBJECT_STORE_KIND);
  const minioImage = options['minio-image'] ?? process.env.PITR_MINIO_IMAGE ?? MINIO_UPSTREAM_IMAGE;
  const objectStoreImage = objectStoreImageFor(objectStoreKind, minioImage);
  assertMinioHitl(options, projectName, objectStoreKind);
  const workspace = options.workspace
    ? resolve(options.workspace)
    : resolve(DRILL_ROOT, drillId);
  if (!isInside(workspace, DRILL_ROOT)) {
    throw new DrillError(`workspace must be inside ${DRILL_ROOT}: ${workspace}`, EXIT.REFUSED);
  }
  if (existsSync(workspace) && existsSync(workspacePaths(workspace).metaPath)) {
    throw new DrillError(`workspace already initialized: ${workspace}`, EXIT.USAGE);
  }
  ensureDir(workspace);
  ensureDir(workspacePaths(workspace).evidenceDir);
  ensureDir(DRILL_ROOT);
  writeTextAtomic(join(DRILL_ROOT, '.gitignore'), '*\n!.gitignore\n');

  const paths = workspacePaths(workspace);
  copyFileSync(COMPOSE_TEMPLATE, paths.composePath);
  const password = randomBytes(32).toString('base64url');
  const minioRootUser = objectStoreKind === 'minio'
    ? (process.env.PITR_MINIO_ROOT_USER || `drill-${randomBytes(6).toString('hex')}`)
    : undefined;
  const minioRootPassword = objectStoreKind === 'minio'
    ? (process.env.PITR_MINIO_ROOT_PASSWORD || randomBytes(32).toString('base64url'))
    : undefined;
  const envValues = buildPitrEnvValues({
    projectName,
    drillId,
    ports,
    password,
    objectStoreKind,
    minioImage: objectStoreImage,
    minioRootUser,
    minioRootPassword,
  });
  writeTextAtomic(paths.envPath, serializeDotEnv(envValues), 0o600);

  const createdAtUtc = nowIso();
  const meta = {
    schemaVersion: PITR_SCHEMA_VERSION,
    kind: 'tiangong-kaiwu-pitr-local-drill-meta',
    drillId,
    projectName,
    portOffset,
    ports,
    objectStoreKind,
    objectStoreImage,
    minioImage: objectStoreKind === 'minio' ? objectStoreImage : null,
    minioRelease: objectStoreKind === 'minio' ? MINIO_RELEASE : null,
    hitl: {
      minioSelected: objectStoreKind === 'minio',
      confirmedProject: options['confirm-project'] === projectName,
      realObjectStoreAck: options['ack-real-object-store'] === true,
      atUtc: createdAtUtc,
    },
    network: `${projectName}-net`,
    volumes: expectedPitrVolumes(projectName),
    workspace,
    composeFile: paths.composePath,
    envFile: paths.envPath,
    repoRoot: REPO_ROOT,
    createdAtUtc,
    toolHashes: {
      compose: fileSha256(paths.composePath),
      core: fileSha256(join(SCRIPT_DIR, 'pitr-core.mjs')),
      runner: fileSha256(fileURLToPath(import.meta.url)),
      minioImageBuilder: existsSync(join(SCRIPT_DIR, 'build-minio-image.mjs'))
        ? fileSha256(join(SCRIPT_DIR, 'build-minio-image.mjs'))
        : null,
    },
  };
  writeJsonAtomic(paths.metaPath, meta);

  const state = {
    schemaVersion: PITR_SCHEMA_VERSION,
    kind: 'tiangong-kaiwu-pitr-local-drill-state',
    drillId,
    projectName,
    workspace,
    createdAtUtc,
    startedAtUtc: createdAtUtc,
    commandLog: [],
    phases: [],
    phaseStart: {},
    containers: {},
    preflight: null,
    isolationBefore: null,
    seed: null,
    baseBackup: null,
    archive: null,
    postBase: null,
    disaster: null,
    manifest: null,
    lossSimulation: null,
    restore: null,
    verification: null,
    cleanup: null,
    isolationAfter: null,
    reportPath: null,
    reportSha256: null,
    failure: null,
  };
  saveState(workspace, state);
  return { meta, state };
}

async function preflight(workspace, meta, state) {
  startPhase(state, 'preflight');
  initObjectStoreAuth(workspace, meta);
  const tooling = assertDockerAvailable();
  const isolation = verifyPitrIsolation(meta, { repoRoot: REPO_ROOT });
  if (!isolation.ok) {
    throw new DrillError(`isolation check failed: ${isolation.errors.join('; ')}`, EXIT.REFUSED);
  }
  assertPortsFree(meta);
  let objectStoreImage;
  try {
    objectStoreImage = ensureImage(meta.objectStoreImage);
  } catch (error) {
    if (meta.objectStoreKind === 'minio') {
      throw new DrillError(
        `${String(error.message ?? error)}\n` +
        'Hint: pull a pinned MinIO image on this host, or build the pinned release locally with ' +
        '`node scripts/dr/build-minio-image.mjs` and re-run with ' +
        `--minio-image ${MINIO_LOCAL_IMAGE}`,
      );
    }
    throw error;
  }
  const images = [ensureImage(POSTGRES_IMAGE), objectStoreImage];
  const mainBefore = snapshotMainProject();
  const othersBefore = snapshotOtherProjects(meta.projectName);
  state.preflight = {
    atUtc: nowIso(),
    tooling,
    isolation,
    images,
    objectStore: {
      kind: meta.objectStoreKind,
      image: meta.objectStoreImage,
      imageId: objectStoreImage.imageId,
      pulled: objectStoreImage.pulled,
      release: meta.minioRelease,
      port: objectStoreHostPort(meta),
      credentialsSource: meta.objectStoreKind === 'minio' ? 'workspace-env-0600' : 'none',
    },
    mainProjectBefore: mainBefore,
    otherProjectsBefore: othersBefore,
  };
  state.isolationBefore = { main: mainBefore, others: othersBefore };
  recordPhase(state, 'preflight', 'passed', {
    docker: tooling.dockerServer,
    objectStore: state.preflight.objectStore,
    images: images.map((image) => ({
      image: image.image,
      imageId: image.imageId,
      pulled: image.pulled,
    })),
    ports: meta.ports,
  });
  saveState(workspace, state);
}

async function up(workspace, meta, state) {
  startPhase(state, 'up');
  initObjectStoreAuth(workspace, meta);
  const service = objectStoreServiceName(meta.objectStoreKind);
  mustCompose(workspace, meta, state, ['--profile', service, 'up', '-d'], 'docker compose up', {
    timeoutMs: 600000,
  });
  const source = composeContainerId(workspace, meta, 'postgres-source');
  const objectStore = composeContainerId(workspace, meta, service);
  if (!source || !objectStore) {
    throw new DrillError(
      `compose did not create expected containers (postgres-source=${source}, ${service}=${objectStore})`,
    );
  }
  state.containers = { source, objectStore, objectStoreService: service };
  waitForPostgres(source, 120);
  if (meta.objectStoreKind === 'minio') {
    await minioWait(meta, 120);
  } else {
    await s3Wait(meta, 120);
  }
  recordPhase(state, 'up', 'passed', { containers: state.containers });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Seed                                                               */
/* ------------------------------------------------------------------ */

async function seed(workspace, meta, state) {
  startPhase(state, 'seed');
  initObjectStoreAuth(workspace, meta);
  const container = state.containers.source;
  if (!container) throw new DrillError('source container is not recorded; run up first');

  // Synthetic Hub/MS-style schema: iTwin/iModel ownership, immutable-looking
  // changeset chain, named version -> checkpoint binding, briefcase, and
  // versioned object references. Drill-owned; not the real Hub/MS schema.
  const createSql = `
BEGIN;
CREATE TABLE ${PITR_DB_SCHEMA.schemaTable} (key text PRIMARY KEY, value text NOT NULL);
INSERT INTO ${PITR_DB_SCHEMA.schemaTable}(key, value)
  VALUES ('schema_version', ${sqlString(PITR_DB_SCHEMA.schemaVersion)});
CREATE TABLE ${PITR_DB_SCHEMA.tables.itwins} (
  id text PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.imodels} (
  id text PRIMARY KEY,
  itwin_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.itwins}(id),
  name text NOT NULL,
  state text NOT NULL,
  changeset_head integer NOT NULL
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.changesets} (
  id bigserial PRIMARY KEY,
  imodel_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.imodels}(id),
  changeset_index integer NOT NULL,
  parent_index integer,
  checksum text NOT NULL,
  blob_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (imodel_id, changeset_index)
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.namedVersions} (
  id text PRIMARY KEY,
  imodel_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.imodels}(id),
  name text NOT NULL,
  changeset_index integer NOT NULL,
  checkpoint_id text NOT NULL
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.briefcases} (
  id text PRIMARY KEY,
  imodel_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.imodels}(id),
  user_id text NOT NULL,
  state text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.checkpoints} (
  id text PRIMARY KEY,
  imodel_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.imodels}(id),
  changeset_index integer NOT NULL,
  state text NOT NULL,
  blob_key text NOT NULL
);
CREATE TABLE ${PITR_DB_SCHEMA.tables.objectRefs} (
  id integer PRIMARY KEY,
  imodel_id text NOT NULL REFERENCES ${PITR_DB_SCHEMA.tables.imodels}(id),
  kind text NOT NULL CHECK (kind IN ('changeset','baseline','checkpoint','tile')),
  object_key text NOT NULL UNIQUE,
  version_id text NOT NULL,
  sha256 text NOT NULL,
  bytes integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ${PITR_DB_SCHEMA.markerTable} (
  id bigserial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO ${PITR_DB_SCHEMA.tables.itwins}(id, name)
  VALUES ('itwin-drill-001', 'drill-itwin');
INSERT INTO ${PITR_DB_SCHEMA.tables.imodels}(id, itwin_id, name, state, changeset_head)
  VALUES (${sqlString(PITR_IMODEL_ID)}, 'itwin-drill-001', 'drill-imodel', 'initialized', 3);
INSERT INTO ${PITR_DB_SCHEMA.tables.briefcases}(id, imodel_id, user_id, state)
  VALUES (${sqlString(PITR_BRIEFCASE_ID)}, ${sqlString(PITR_IMODEL_ID)}, 'user-drill-001', 'open');
COMMIT;
`;
  psql(container, createSql);

  const { source: sourceBucket, restore: restoreBucket } = pitrBucketNames(state.drillId);
  await s3CreateBucket(meta, sourceBucket, { objectLock: true });
  await s3SetVersioning(meta, sourceBucket);
  const sourceVersioning = await s3GetVersioning(meta, sourceBucket);
  if (sourceVersioning !== 'Enabled') {
    throw new DrillError(`source bucket versioning is '${sourceVersioning}', expected Enabled`);
  }
  const objectLock = await s3GetObjectLock(meta, sourceBucket);

  await s3CreateBucket(meta, restoreBucket);
  await s3SetVersioning(meta, restoreBucket);
  const restoreVersioning = await s3GetVersioning(meta, restoreBucket);
  if (restoreVersioning !== 'Enabled') {
    throw new DrillError(`restore bucket versioning is '${restoreVersioning}', expected Enabled`);
  }

  // Lifecycle/retention rule: real MinIO path configures and reads back a
  // day-granular expiration rule. Actual expiry is asynchronous, so the drill
  // never waits for it. S3Mock keeps its existing emulator boundary.
  let lifecycle;
  if (meta.objectStoreKind === 'minio') {
    const xml = buildLifecycleConfigurationXml();
    await s3PutLifecycle(meta, sourceBucket, xml);
    const lifecycleResponse = await s3GetLifecycle(meta, sourceBucket);
    const parsed = parseLifecycleConfiguration(lifecycleResponse.text);
    const assessment = assessLifecycleConfiguration(parsed);
    lifecycle = {
      supported: true,
      verified: assessment.ok,
      ruleId: LIFECYCLE_RULE_ID,
      xmlSha256: sha256(xml),
      observed: parsed.rules,
      checks: assessment.checks,
      expiryExercised: false,
      expiryNote: 'lifecycle expiry is day-granular/asynchronous and was not waited on',
    };
    if (!assessment.ok) {
      throw new DrillError(
        `MinIO lifecycle configuration did not read back as written: ` +
        assessment.checks.filter((check) => !check.ok).map((check) => `${check.id}: ${check.detail}`).join('; '),
      );
    }
  } else {
    lifecycle = {
      supported: false,
      verified: false,
      ruleId: LIFECYCLE_RULE_ID,
      observed: [],
      checks: [],
      expiryExercised: false,
      reason: 'S3Mock lifecycle enforcement is outside the emulator path',
    };
  }

  // Object-lock retention probe on a disposable object. MinIO is expected to
  // block the version delete; S3Mock exposes the metadata API without
  // enforcing deletion protection. The result is recorded, never assumed.
  const probeKey = 'dr/retention-probe';
  const probeVersionId = await s3PutObject(meta, sourceBucket, probeKey, Buffer.from('{"retentionProbe":true}'));
  const retainUntilUtc = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await s3PutRetention(meta, sourceBucket, probeKey, probeVersionId, { retainUntilUtc });
  const retentionRead = await s3GetRetention(meta, sourceBucket, probeKey, probeVersionId);
  const deleteProbe = await s3DeleteVersion(meta, sourceBucket, probeKey, probeVersionId);
  const headAfterDelete = await s3HeadObject(meta, sourceBucket, probeKey, probeVersionId);
  const enforcementSupported = deleteProbe.status >= 400 || headAfterDelete.status === 200;
  const retention = {
    objectLockRequested: true,
    objectLockStatus: objectLock.status,
    objectLockEnabled: objectLock.enabled,
    mode: retentionRead.mode,
    retainUntilDate: retentionRead.retainUntilDate,
    metadataVerified: retentionRead.mode === 'GOVERNANCE' && Boolean(retentionRead.retainUntilDate),
    enforcementSupported,
    enforcementProbe: {
      deleteStatus: deleteProbe.status,
      headStatusAfterDelete: headAfterDelete.status,
      detail: enforcementSupported
        ? 'version delete was blocked or the retained version remained readable'
        : `${meta.objectStoreKind} removed the retained version; object-lock enforcement is unsupported/not proven`,
    },
  };

  // Delete-marker and version-delete semantics on a disposable key. This
  // exercises version retention and permanent version deletion, not lifecycle
  // expiry.
  const deletionKey = 'dr/delete-probe';
  const deletionV1Body = Buffer.from(buildObjectContent(deletionKey, 1));
  const deletionV2Body = Buffer.from(buildObjectContent(deletionKey, 2));
  const deletionV1 = await s3PutObject(meta, sourceBucket, deletionKey, deletionV1Body);
  const deletionV2 = await s3PutObject(meta, sourceBucket, deletionKey, deletionV2Body);
  await s3DeleteLatest(meta, sourceBucket, deletionKey);
  const versionsAfterDelete = await s3ListAllVersions(meta, sourceBucket);
  const deleteMarkerCreated = versionsAfterDelete.deleteMarkers.some((marker) => marker.key === deletionKey);
  const latestAfterDelete = await s3GetObjectAllow404(meta, sourceBucket, deletionKey);
  const v1AfterMarker = await s3GetObjectAllow404(meta, sourceBucket, deletionKey, deletionV1);
  const v2AfterMarker = await s3GetObjectAllow404(meta, sourceBucket, deletionKey, deletionV2);
  const previousVersionsReadable = v1AfterMarker.found && v2AfterMarker.found &&
    v1AfterMarker.sha256 === sha256(deletionV1Body) &&
    v2AfterMarker.sha256 === sha256(deletionV2Body);
  const versionDelete = await s3DeleteVersion(meta, sourceBucket, deletionKey, deletionV1);
  const deletedVersionAfter = await s3GetObjectAllow404(meta, sourceBucket, deletionKey, deletionV1);
  const deletionAssessment = assessDeletionBehavior({
    deleteMarkerCreated,
    latestAfterDeleteStatus: latestAfterDelete.status,
    previousVersionsReadable,
    versionDeleteStatus: versionDelete.status,
    deletedVersionStatusAfterDelete: deletedVersionAfter.status,
    requirePermanentDelete: meta.objectStoreKind === 'minio',
  });
  const deletionBehavior = {
    key: deletionKey,
    deleteMarkerCreated,
    deleteMarkerCount: versionsAfterDelete.deleteMarkers.filter((marker) => marker.key === deletionKey).length,
    latestAfterDeleteStatus: latestAfterDelete.status,
    previousVersionsReadable,
    versionDeleteStatus: versionDelete.status,
    deletedVersionStatusAfterDelete: deletedVersionAfter.status,
    permanentDeleteEffective: deletionAssessment.permanentDeleteEffective,
    requirePermanentDelete: deletionAssessment.requirePermanentDelete,
    checks: deletionAssessment.checks,
    ok: deletionAssessment.ok,
  };

  const objectsV1 = [];
  const objectRefRows = [];
  for (let index = 0; index < PITR_OBJECT_KEYS.length; index += 1) {
    const key = PITR_OBJECT_KEYS[index];
    const body = Buffer.from(buildObjectContent(key, 1));
    const versionId = await s3PutObject(meta, sourceBucket, key, body);
    const record = { key, version: 1, versionId, sha256: sha256(body), bytes: body.length };
    objectsV1.push(record);
    objectRefRows.push({ id: index + 1, kind: PITR_OBJECT_KINDS[index], ...record });
  }
  const changesetRows = objectsV1.slice(0, 3).map((record, index) => ({
    index: index + 1,
    parentIndex: index === 0 ? null : index,
    checksum: record.sha256,
    blobKey: record.key,
  }));
  const checkpointKey = PITR_OBJECT_KEYS[4];
  const insertSql = `BEGIN;
${changesetRows.map((row) => `INSERT INTO ${PITR_DB_SCHEMA.tables.changesets}(imodel_id, changeset_index, parent_index, checksum, blob_key) VALUES (${sqlString(PITR_IMODEL_ID)}, ${row.index}, ${row.parentIndex === null ? 'NULL' : row.parentIndex}, ${sqlString(row.checksum)}, ${sqlString(row.blobKey)});`).join('\n')}
INSERT INTO ${PITR_DB_SCHEMA.tables.checkpoints}(id, imodel_id, changeset_index, state, blob_key) VALUES ('ckpt-001', ${sqlString(PITR_IMODEL_ID)}, 3, 'ready', ${sqlString(checkpointKey)});
INSERT INTO ${PITR_DB_SCHEMA.tables.namedVersions}(id, imodel_id, name, changeset_index, checkpoint_id) VALUES ('nv-drill-001', ${sqlString(PITR_IMODEL_ID)}, 'drill-named-version', 3, 'ckpt-001');
${objectRefRows.map((row) => `INSERT INTO ${PITR_DB_SCHEMA.tables.objectRefs}(id, imodel_id, kind, object_key, version_id, sha256, bytes) VALUES (${row.id}, ${sqlString(PITR_IMODEL_ID)}, ${sqlString(row.kind)}, ${sqlString(row.key)}, ${sqlString(row.versionId)}, ${sqlString(row.sha256)}, ${row.bytes});`).join('\n')}
COMMIT;`;
  psql(container, insertSql);

  state.seed = {
    seededAtUtc: nowIso(),
    buckets: { source: sourceBucket, restore: restoreBucket },
    versioning: { source: sourceVersioning, restore: restoreVersioning },
    objectLock,
    retention,
    lifecycle,
    deletionBehavior,
    objectsV1,
    objectRefRows,
    rowsV1: objectRefRows.map(({ id, key, versionId, sha256: digest, bytes }) => ({
      id, key, versionId, sha256: digest, bytes,
    })),
    representativeSeed: {
      schemaVersion: PITR_DB_SCHEMA.schemaVersion,
      expected: PITR_SCHEMA_EXPECTED,
      changesets: changesetRows,
      checkpointId: 'ckpt-001',
      namedVersionId: 'nv-drill-001',
      briefcaseState: 'open',
    },
  };
  recordPhase(state, 'seed', 'passed', {
    sourceBucket,
    restoreBucket,
    objectCount: objectsV1.length,
    versioning: state.seed.versioning,
    objectLockStatus: objectLock.status,
    retentionEnforcementSupported: enforcementSupported,
    lifecycleSupported: lifecycle.supported,
    lifecycleVerified: lifecycle.verified,
    deletionBehaviorOk: deletionAssessment.ok,
  });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Base backup                                                        */
/* ------------------------------------------------------------------ */

async function basebackup(workspace, meta, state) {
  startPhase(state, 'basebackup');
  const container = state.containers.source;
  const basebackupVolume = `${meta.projectName}-basebackup`;
  mustDocker(['exec', '-u', 'root', container, 'sh', '-c',
    'rm -rf /basebackup/base && mkdir -p /basebackup/base && chown postgres:postgres /basebackup/base'],
  {}, 'prepare basebackup directory');
  const startedAtUtc = nowIso();
  mustDocker(['exec', '-u', 'postgres', container, 'sh', '-c',
    'pg_basebackup -h 127.0.0.1 -U drill -D /basebackup/base -Fp -X stream -c fast'],
  { timeoutMs: 300000 }, 'pg_basebackup');
  const finishedAtUtc = nowIso();
  let label = '';
  try {
    label = docker(['exec', container, 'cat', '/basebackup/base/backup_label']).stdout;
  } catch {
    label = '';
  }
  const startLsn = /START WAL LOCATION:\s*([0-9A-F/]+)/.exec(label)?.[1] ?? null;
  const stopLsn = /STOP WAL LOCATION:\s*([0-9A-F/]+)/.exec(label)?.[1] ?? null;
  const startWalFile = /START WAL LOCATION:.*\(file ([0-9A-F]{24})\)/.exec(label)?.[1] ?? null;
  const sizeResult = docker(['exec', container, 'du', '-sb', '/basebackup/base']);
  const sizeBytes = Number(String(sizeResult.stdout ?? '').trim().split(/\s+/)[0]);
  const currentLsn = psqlValue(container, 'SELECT pg_current_wal_lsn();');
  state.baseBackup = {
    startedAtUtc,
    finishedAtUtc,
    startLsn,
    stopLsn,
    startWalFile,
    currentLsnAtBackupEnd: currentLsn,
    sizeBytes: Number.isInteger(sizeBytes) ? sizeBytes : null,
    volume: basebackupVolume,
  };
  recordPhase(state, 'basebackup', 'passed', {
    startLsn,
    stopLsn,
    sizeBytes: state.baseBackup.sizeBytes,
    durationMs: Date.parse(finishedAtUtc) - Date.parse(startedAtUtc),
  });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Post-base writes, archive wait, crash                              */
/* ------------------------------------------------------------------ */

async function waitForArchive(container, segment, timeoutSec = 180) {
  const deadline = Date.now() + timeoutSec * 1000;
  let last = null;
  while (Date.now() < deadline) {
    const line = psqlValue(container,
      `SELECT coalesce(last_archived_wal,'') || '|' || coalesce(${pgTimestampExpr('last_archived_time')},'') || '|' || ` +
      `coalesce(last_failed_wal,'') || '|' || coalesce(${pgTimestampExpr('last_failed_time')},'') FROM pg_stat_archiver;`);
    const [archivedWal, archivedTime, failedWal, failedTime] = String(line ?? '').split('|');
    last = { archivedWal, archivedTime, failedWal, failedTime };
    if (archivedWal === segment) return last;
    const file = docker(['exec', container, 'test', '-f', `/wal-archive/${segment}`]);
    if (file.status === 0) return last;
    await sleep(500);
  }
  throw new DrillError(
    `WAL segment ${segment} was not archived within ${timeoutSec}s: ${JSON.stringify(last)}`,
  );
}

async function advance(workspace, meta, state) {
  startPhase(state, 'advance');
  initObjectStoreAuth(workspace, meta);
  const container = state.containers.source;
  const sourceBucket = state.seed.buckets.source;

  const objectsV2 = [];
  const updates = [];
  for (let index = 0; index < PITR_OBJECT_KEYS.length; index += 1) {
    const key = PITR_OBJECT_KEYS[index];
    const body = Buffer.from(buildObjectContent(key, 2));
    const versionId = await s3PutObject(meta, sourceBucket, key, body);
    const record = { key, version: 2, versionId, sha256: sha256(body), bytes: body.length };
    objectsV2.push(record);
    updates.push(
      `UPDATE ${PITR_DB_SCHEMA.table} SET version_id=${sqlString(record.versionId)}, ` +
      `sha256=${sqlString(record.sha256)}, bytes=${record.bytes}, updated_at=clock_timestamp() ` +
      `WHERE object_key=${sqlString(key)};`,
    );
  }
  updates.push(
    `UPDATE ${PITR_DB_SCHEMA.tables.briefcases} SET state='synced' WHERE id=${sqlString(PITR_BRIEFCASE_ID)};`,
  );
  psql(container, `BEGIN;\n${updates.join('\n')}\nCOMMIT;`);

  const markerA = parseMarkers(psql(container,
    `INSERT INTO ${PITR_DB_SCHEMA.markerTable}(name) VALUES ('pre_archive') ` +
    `RETURNING name, ${pgTimestampExpr('created_at')};`).stdout)[0];
  if (!markerA) throw new DrillError('pre_archive marker was not created');

  // PostgreSQL's recovery_target_time must be delimited by a later archived
  // transaction, otherwise end-of-WAL promotion fails with "recovery ended
  // before configured recovery target was reached". Insert a boundary marker
  // after a short gap, then archive both; the declared target is the midpoint.
  await sleep(1000);
  const markerBoundary = parseMarkers(psql(container,
    `INSERT INTO ${PITR_DB_SCHEMA.markerTable}(name) VALUES ('pre_archive_boundary') ` +
    `RETURNING name, ${pgTimestampExpr('created_at')};`).stdout)[0];
  if (!markerBoundary) throw new DrillError('pre_archive_boundary marker was not created');

  const currentWalBeforeSwitch = psqlValue(container, 'SELECT pg_walfile_name(pg_current_wal_lsn());');
  const switchResult = psqlValue(container, 'SELECT pg_switch_wal();');
  const archived = await waitForArchive(container, currentWalBeforeSwitch, 180);

  const markerAMs = Date.parse(markerA.createdAtUtc);
  const markerBoundaryMs = Date.parse(markerBoundary.createdAtUtc);
  if (!Number.isFinite(markerAMs) || !Number.isFinite(markerBoundaryMs) ||
    markerBoundaryMs <= markerAMs + 100) {
    throw new DrillError('pre_archive_boundary is not sufficiently after pre_archive');
  }
  const targetUtc = new Date(Math.floor((markerAMs + markerBoundaryMs) / 2)).toISOString();
  if (utcMs(targetUtc) <= markerAMs) {
    throw new DrillError('declared PITR target is not after pre_archive');
  }

  // Wait past the declared PITR target so the post-target object edit is
  // unambiguously timestamped after it.
  const waitMs = Math.max(0, Date.parse(targetUtc) - Date.now() + 1200);
  if (waitMs > 0) await sleep(waitMs);

  // Post-target edit: a new changeset advances the iModel head, writes a new
  // checkpoint object version, creates a checkpoint/named-version row and
  // dirties the briefcase. All of it must be absent after PITR.
  const postTargetKey = PITR_POST_TARGET_KEY;
  const postTargetRefId = PITR_OBJECT_KEYS.indexOf(postTargetKey) + 1;
  const bodyV3 = Buffer.from(buildObjectContent(postTargetKey, 3));
  const versionV3 = await s3PutObject(meta, sourceBucket, postTargetKey, bodyV3);
  const postTargetSql = `BEGIN;
UPDATE ${PITR_DB_SCHEMA.table} SET version_id=${sqlString(versionV3)}, sha256=${sqlString(sha256(bodyV3))}, bytes=${bodyV3.length}, updated_at=clock_timestamp() WHERE id=${postTargetRefId};
INSERT INTO ${PITR_DB_SCHEMA.tables.changesets}(imodel_id, changeset_index, parent_index, checksum, blob_key)
  VALUES (${sqlString(PITR_IMODEL_ID)}, ${PITR_POST_TARGET_ROWS.changesetIndex}, 3, ${sqlString(sha256(bodyV3))}, ${sqlString(postTargetKey)});
UPDATE ${PITR_DB_SCHEMA.tables.imodels} SET changeset_head=${PITR_POST_TARGET_ROWS.changesetIndex} WHERE id=${sqlString(PITR_IMODEL_ID)};
INSERT INTO ${PITR_DB_SCHEMA.tables.checkpoints}(id, imodel_id, changeset_index, state, blob_key)
  VALUES (${sqlString(PITR_POST_TARGET_ROWS.checkpointId)}, ${sqlString(PITR_IMODEL_ID)}, ${PITR_POST_TARGET_ROWS.changesetIndex}, 'ready', ${sqlString(postTargetKey)});
INSERT INTO ${PITR_DB_SCHEMA.tables.namedVersions}(id, imodel_id, name, changeset_index, checkpoint_id)
  VALUES (${sqlString(PITR_POST_TARGET_ROWS.namedVersionId)}, ${sqlString(PITR_IMODEL_ID)}, 'drill-named-version-2', ${PITR_POST_TARGET_ROWS.changesetIndex}, ${sqlString(PITR_POST_TARGET_ROWS.checkpointId)});
UPDATE ${PITR_DB_SCHEMA.tables.briefcases} SET state=${sqlString(PITR_POST_TARGET_ROWS.briefcaseState)} WHERE id=${sqlString(PITR_BRIEFCASE_ID)};
COMMIT;`;
  psql(container, postTargetSql);
  const markerB = parseMarkers(psql(container,
    `INSERT INTO ${PITR_DB_SCHEMA.markerTable}(name) VALUES ('post_archive') ` +
    `RETURNING name, ${pgTimestampExpr('created_at')};`).stdout)[0];
  if (!markerB) throw new DrillError('post_archive marker was not created');

  const versionsAfterB = await s3ListAllVersions(meta, sourceBucket);
  const v3Record = versionsAfterB.versions.find((version) => version.versionId === versionV3);
  if (!v3Record) throw new DrillError('post-target object version is missing from the source listing');
  if (utcMs(v3Record.lastModifiedUtc) === null || utcMs(v3Record.lastModifiedUtc) <= utcMs(targetUtc)) {
    throw new DrillError(
      `post-target object version is not after the PITR target (version=${v3Record.lastModifiedUtc}, target=${targetUtc})`,
    );
  }

  const currentWalAtCrash = psqlValue(container, 'SELECT pg_walfile_name(pg_current_wal_lsn());');
  const archiveLine = psqlValue(container,
    `SELECT coalesce(last_archived_wal,'') || '|' || coalesce(${pgTimestampExpr('last_archived_time')},'') FROM pg_stat_archiver;`);
  const [lastArchivedWalBeforeCrash, lastArchivedTimeBeforeCrash] = String(archiveLine ?? '').split('|');
  const archivedBeforeCrash = lastArchivedWalBeforeCrash === currentWalAtCrash;

  const declaredAtUtc = nowIso();
  mustDocker(['kill', '-s', 'KILL', container], {}, 'SIGKILL source PostgreSQL');
  const killedAtUtc = nowIso();
  for (let attempt = 0; attempt < 30 && containerRunning(container); attempt += 1) {
    spawnSleep(200);
  }
  if (containerRunning(container)) throw new DrillError('source PostgreSQL did not stop after SIGKILL');

  const allVersions = await s3ListAllVersions(meta, sourceBucket);
  // Probe keys (retention/delete/lifecycle) are evidence, not part of the
  // recovered Hub/MS object set; select versions only for the declared keys.
  const manifestCandidates = allVersions.versions
    .filter((version) => PITR_OBJECT_KEYS.includes(version.key));
  const selectedVersions = selectVersionsAtTarget(manifestCandidates, targetUtc, { toleranceSeconds: 0 });
  if (selectedVersions.length !== PITR_OBJECT_KEYS.length) {
    throw new DrillError(
      `selected ${selectedVersions.length} object versions at target, expected ${PITR_OBJECT_KEYS.length}`,
    );
  }
  const entries = [];
  for (const selected of selectedVersions) {
    const content = await s3GetObject(meta, sourceBucket, selected.key, selected.versionId);
    entries.push({
      key: selected.key,
      versionId: selected.versionId,
      lastModifiedUtc: selected.lastModifiedUtc,
      sha256: content.sha256,
      bytes: content.bytes,
    });
  }
  const selectedPostTargetKey = entries.find((entry) => entry.key === postTargetKey);
  if (!selectedPostTargetKey || selectedPostTargetKey.versionId === versionV3) {
    throw new DrillError('post-target version was selected at the PITR target');
  }

  // Simulate object loss: create a delete marker on every live key. The
  // selected versions must remain readable by version ID (version retention).
  const deleteMarkers = [];
  for (const entry of entries) {
    await s3DeleteLatest(meta, sourceBucket, entry.key);
    deleteMarkers.push(entry.key);
  }
  const afterDeleteVersions = await s3ListAllVersions(meta, sourceBucket);
  const deleteMarkerCount = afterDeleteVersions.deleteMarkers.length;
  let versionsStillReadable = true;
  for (const entry of entries) {
    const content = await s3GetObject(meta, sourceBucket, entry.key, entry.versionId);
    if (content.sha256 !== entry.sha256 || content.bytes !== entry.bytes) {
      versionsStillReadable = false;
    }
  }

  const newestSelected = newestVersionUtc(entries);
  state.archive = {
    command: ARCHIVE_COMMAND,
    timeoutSeconds: ARCHIVE_TIMEOUT_SECONDS,
    currentWalBeforeSwitch,
    switchLsn: switchResult,
    lastArchivedWal: archived.archivedWal,
    lastArchivedTimeUtc: archived.archivedTime || null,
    lastFailedWal: archived.failedWal || null,
    lastFailedTimeUtc: archived.failedTime || null,
  };
  state.postBase = {
    objectsV2,
    markerA: { name: markerA.name, createdAtUtc: markerA.createdAtUtc },
    markerBoundary: { name: markerBoundary.name, createdAtUtc: markerBoundary.createdAtUtc },
    targetUtc,
    markerB: { name: markerB.name, createdAtUtc: markerB.createdAtUtc },
    postTargetVersion: {
      key: postTargetKey,
      version: 3,
      versionId: versionV3,
      lastModifiedUtc: v3Record.lastModifiedUtc,
    },
    postTargetRows: PITR_POST_TARGET_ROWS,
    schemaAtTarget: PITR_SCHEMA_EXPECTED,
  };
  state.disaster = {
    declaredAtUtc,
    killedAtUtc,
    currentWalAtCrash,
    lastArchivedWalBeforeCrash,
    lastArchivedTimeBeforeCrash: lastArchivedTimeBeforeCrash || null,
    currentWalArchivedBeforeCrash: archivedBeforeCrash,
  };
  state.manifest = {
    selectedVersions: entries,
    newestSelectedVersionUtc: newestSelected,
    postTargetVersionsExcluded: [v3Record].map((version) => ({
      key: version.key,
      versionId: version.versionId,
      lastModifiedUtc: version.lastModifiedUtc,
    })),
  };
  state.lossSimulation = {
    deleteMarkersCreated: deleteMarkers.length === entries.length && deleteMarkerCount >= entries.length,
    deleteMarkerCount,
    deletedKeys: deleteMarkers,
    versionsStillReadable,
  };
  recordPhase(state, 'advance', 'passed', {
    markerA: markerA.createdAtUtc,
    markerBoundary: markerBoundary.createdAtUtc,
    markerB: markerB.createdAtUtc,
    targetUtc,
    currentWalBeforeSwitch,
    lastArchivedWal: archived.archivedWal,
    currentWalAtCrash,
    currentWalArchivedBeforeCrash: archivedBeforeCrash,
    selectedVersions: entries.length,
    newestSelectedVersionUtc: newestSelected,
    deleteMarkerCount,
    versionsStillReadable,
    declaredAtUtc,
    killedAtUtc,
  });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Restore                                                            */
/* ------------------------------------------------------------------ */

async function restore(workspace, meta, state) {
  startPhase(state, 'restore');
  initObjectStoreAuth(workspace, meta);
  if (!state.disaster || !state.manifest) {
    throw new DrillError('restore requires the crash/manifest state from advance');
  }
  const restoreVolume = `${meta.projectName}-pgdata-restore`;
  const envValues = parseDotEnv(readFileSync(workspacePaths(workspace).envPath, 'utf8'));
  const basebackupVolume = `${meta.projectName}-basebackup`;
  const walVolume = `${meta.projectName}-wal-archive`;
  const restoreContainer = `${meta.projectName}-restore`;

  docker(['rm', '-f', restoreContainer]);
  let volume = docker(['volume', 'inspect', restoreVolume]);
  if (volume.status === 0) {
    mustDocker(['volume', 'rm', '-f', restoreVolume], {}, 'remove stale restore volume');
  }
  mustDocker(['volume', 'create', restoreVolume], {}, 'create restore volume');

  const prepareScript = `set -eu
cp -a /basebackup/base/. /restore/
chown -R postgres:postgres /restore
chmod 700 /restore
cat >> /restore/postgresql.auto.conf <<EOF
restore_command = 'cp /wal-archive/%f %p'
recovery_target_time = '$PITR_TARGET'
recovery_target_inclusive = on
recovery_target_action = 'promote'
EOF
touch /restore/recovery.signal
`;
  const prepare = docker([
    'run', '--rm', '-u', 'root',
    '-e', `PITR_TARGET=${pgRecoveryTimestamp(state.postBase.targetUtc)}`,
    // The postgres image declares VOLUME /var/lib/postgresql/data. Without a
    // mount, Docker leaves an anonymous volume behind after --rm; tmpfs keeps
    // the helper container from creating any persistent volume.
    '--tmpfs', '/var/lib/postgresql/data',
    '-v', `${basebackupVolume}:/basebackup:ro`,
    '-v', `${restoreVolume}:/restore`,
    POSTGRES_IMAGE, 'sh', '-c', prepareScript,
  ], { timeoutMs: 300000 });
  if (prepare.status !== 0) {
    throw new DrillError(`restore preparation failed: ${tail(prepare.stderr || prepare.stdout)}`);
  }

  const startedAtUtc = nowIso();
  const start = docker([
    'run', '-d', '--name', restoreContainer, '--network', meta.network,
    '-e', `POSTGRES_USER=${DB_USER}`,
    '-e', `POSTGRES_DB=${DB_NAME}`,
    '-e', `POSTGRES_PASSWORD=${envValues.PITR_DB_PASSWORD ?? 'unused'}`,
    '-p', `127.0.0.1:${meta.ports.restorePostgres}:5432`,
    '-v', `${restoreVolume}:/var/lib/postgresql/data`,
    '-v', `${walVolume}:/wal-archive:ro`,
    POSTGRES_IMAGE, 'postgres',
    '-c', 'default_transaction_read_only=on',
    '-c', 'hot_standby=on',
  ], { timeoutMs: 120000 });
  if (start.status !== 0) {
    throw new DrillError(`restore container failed to start: ${tail(start.stderr || start.stdout)}`);
  }

  const deadline = Date.now() + 300000;
  let promotedAtUtc = null;
  let lastError = '';
  while (Date.now() < deadline) {
    if (!containerRunning(restoreContainer)) {
      throw new DrillError(`restore container exited during recovery:\n${containerLogs(restoreContainer, 120)}`);
    }
    const probe = docker([
      'exec', restoreContainer, 'psql', '-U', DB_USER, '-d', DB_NAME,
      '-X', '-q', '-t', '-A', '-F', '\t', '-c', 'SELECT pg_is_in_recovery();',
    ]);
    if (probe.status === 0) {
      const value = String(probe.stdout).trim();
      if (value === 'f') {
        promotedAtUtc = nowIso();
        break;
      }
    } else {
      lastError = tail(probe.stderr || probe.stdout, 400);
    }
    await sleep(500);
  }
  if (!promotedAtUtc) {
    throw new DrillError(`PITR restore did not promote within 300s: ${lastError}\n${containerLogs(restoreContainer, 120)}`);
  }

  const stateLine = psqlValue(restoreContainer,
    `SELECT pg_is_in_recovery() || '|' || current_setting('transaction_read_only') || '|' || ` +
    `coalesce(${pgTimestampExpr('pg_last_xact_replay_timestamp()')}, '');`);
  const [inRecoveryText, readOnlyText, achievedRecoveryPointUtc] = String(stateLine ?? '').split('|');
  const inRecovery = inRecoveryText === 't';
  const readOnly = readOnlyText === 'on';

  const markers = parseMarkers(psql(restoreContainer,
    `SELECT name, ${pgTimestampExpr('created_at')} FROM ${PITR_DB_SCHEMA.markerTable} ORDER BY id;`).stdout);
  const preMarkerPresent = markers.some((marker) => marker.name === 'pre_archive');
  const boundaryMarkerPresent = markers.some((marker) => marker.name === 'pre_archive_boundary');
  const postMarkerPresent = markers.some((marker) => marker.name === 'post_archive');
  const schemaVersionObserved = psqlValue(restoreContainer,
    `SELECT value FROM ${PITR_DB_SCHEMA.schemaTable} WHERE key='schema_version';`);
  const dbRows = parseDbRows(psql(restoreContainer,
    `SELECT id, object_key, version_id, sha256, bytes FROM ${PITR_DB_SCHEMA.table} ORDER BY id;`).stdout);
  const rowsRestored = Number(psqlValue(restoreContainer, `SELECT count(*) FROM ${PITR_DB_SCHEMA.table};`));
  const representativeObserved = parseRepresentativeSchemaRow(psql(restoreContainer,
    `SELECT
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.itwins}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.imodels}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.changesets}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.namedVersions}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.briefcases}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.checkpoints}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.objectRefs}),
       (SELECT changeset_head FROM ${PITR_DB_SCHEMA.tables.imodels} WHERE id=${sqlString(PITR_IMODEL_ID)}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.changesets} WHERE changeset_index >= ${PITR_POST_TARGET_ROWS.changesetIndex}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.checkpoints} WHERE id=${sqlString(PITR_POST_TARGET_ROWS.checkpointId)}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.namedVersions} WHERE id=${sqlString(PITR_POST_TARGET_ROWS.namedVersionId)}),
       (SELECT state FROM ${PITR_DB_SCHEMA.tables.briefcases} WHERE id=${sqlString(PITR_BRIEFCASE_ID)}),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.objectRefs} r
          LEFT JOIN ${PITR_DB_SCHEMA.tables.imodels} i ON r.imodel_id = i.id WHERE i.id IS NULL),
       (SELECT count(*) FROM ${PITR_DB_SCHEMA.tables.changesets} c
          LEFT JOIN ${PITR_DB_SCHEMA.tables.imodels} i ON c.imodel_id = i.id WHERE i.id IS NULL);`).stdout);

  const readOnlyProbe = psql(restoreContainer,
    `INSERT INTO ${PITR_DB_SCHEMA.markerTable}(name) VALUES ('read_only_probe');`, { allowFailure: true });
  const readOnlyRejected = readOnlyProbe.status !== 0 && /read-only/i.test(`${readOnlyProbe.stderr}${readOnlyProbe.stdout}`);

  // Restore the selected object versions into the separate restore bucket.
  const sourceBucket = state.seed.buckets.source;
  const restoreBucket = state.seed.buckets.restore;
  const restoredObjects = [];
  for (const entry of state.manifest.selectedVersions) {
    restoredObjects.push(await s3CopyVersion(meta, sourceBucket, restoreBucket, entry.key, entry.versionId));
  }
  const objectsCopied = restoredObjects.length;
  const checksumsVerified = restoredObjects.every((object) => {
    const manifest = state.manifest.selectedVersions.find((entry) => entry.key === object.key);
    return manifest && object.sha256 === manifest.sha256 && object.bytes === manifest.bytes;
  });
  const sourceVersionIdsVerified = restoredObjects.every((object) => {
    const manifest = state.manifest.selectedVersions.find((entry) => entry.key === object.key);
    return manifest && object.sourceVersionId === manifest.versionId;
  });
  const restoredVersionIdsNew = restoredObjects.every((object) => {
    const manifest = state.manifest.selectedVersions.find((entry) => entry.key === object.key);
    return manifest && object.versionId !== manifest.versionId;
  });
  const objectsRestoredAtUtc = nowIso();

  state.restore = {
    requestedTargetUtc: state.postBase.targetUtc,
    startedAtUtc,
    promotedAtUtc,
    restoreContainer,
    restoreVolume,
    inRecovery,
    readOnly,
    readOnlyProbe: { attempted: true, rejected: readOnlyRejected },
    achievedRecoveryPointUtc: achievedRecoveryPointUtc || null,
    markers,
    preMarkerPresent,
    boundaryMarkerPresent,
    postMarkerPresent,
    schemaVersionObserved,
    dbRows,
    rowsRestored,
    representativeObserved,
    sourceBucket,
    restoreBucket,
    objectsExpected: state.manifest.selectedVersions.length,
    objectsCopied,
    checksumsVerified,
    sourceVersionIdsVerified,
    restoredVersionIdsNew,
    restoredObjects,
    objectsRestoredAtUtc,
  };
  recordPhase(state, 'restore', 'passed', {
    requestedTargetUtc: state.postBase.targetUtc,
    achievedRecoveryPointUtc: achievedRecoveryPointUtc || null,
    promotedAtUtc,
    inRecovery,
    readOnly,
    readOnlyProbeRejected: readOnlyRejected,
    rowsRestored,
    representativeObserved,
    objectsCopied,
    checksumsVerified,
  });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Verification                                                       */
/* ------------------------------------------------------------------ */

async function verify(workspace, meta, state) {
  startPhase(state, 'verify');
  initObjectStoreAuth(workspace, meta);
  const restore = state.restore;
  if (!restore) throw new DrillError('verify requires restore state');
  const sourceBucket = state.seed.buckets.source;
  const sourceVersions = await s3GetVersioning(meta, sourceBucket);
  const restoreVersions = await s3GetVersioning(meta, restore.restoreBucket);

  const pitr = assessPitrRestore({
    requestedTargetUtc: state.postBase.targetUtc,
    achievedRecoveryPointUtc: restore.achievedRecoveryPointUtc,
    lastAckedEditUtc: state.postBase.markerB.createdAtUtc,
    preMarkerPresent: restore.preMarkerPresent,
    boundaryMarkerPresent: restore.boundaryMarkerPresent,
    postMarkerPresent: restore.postMarkerPresent,
    inRecovery: restore.inRecovery,
    readOnly: restore.readOnly,
    schemaVersionObserved: restore.schemaVersionObserved,
    schemaVersionExpected: PITR_DB_SCHEMA.schemaVersion,
    rowsExpected: state.manifest.selectedVersions.length,
    rowsRestored: restore.rowsRestored,
  });

  const crossStore = compareCrossStore({
    dbRows: restore.dbRows,
    selectedVersions: state.manifest.selectedVersions,
    restoredObjects: restore.restoredObjects,
    requestedTargetUtc: state.postBase.targetUtc,
  });

  const representativeSchema = assessRepresentativeSchema({
    observed: restore.representativeObserved,
    expected: state.postBase.schemaAtTarget ?? PITR_SCHEMA_EXPECTED,
  });
  const deletionBehavior = state.seed?.deletionBehavior ?? {};
  const deletionAssessment = assessDeletionBehavior({
    deleteMarkerCreated: deletionBehavior.deleteMarkerCreated,
    latestAfterDeleteStatus: deletionBehavior.latestAfterDeleteStatus,
    previousVersionsReadable: deletionBehavior.previousVersionsReadable,
    versionDeleteStatus: deletionBehavior.versionDeleteStatus,
    deletedVersionStatusAfterDelete: deletionBehavior.deletedVersionStatusAfterDelete,
    requirePermanentDelete: meta.objectStoreKind === 'minio',
  });
  const lifecycle = state.seed?.lifecycle ?? { supported: false, verified: false, checks: [] };
  const objectLockEnabled = state.seed?.objectLock?.enabled === true;
  const retentionEnforcementSupported = state.seed?.retention?.enforcementSupported === true;

  const objectVersioningChecks = [
    { id: 'source-versioning-enabled', ok: sourceVersions === 'Enabled', detail: `source=${sourceVersions}` },
    { id: 'restore-versioning-enabled', ok: restoreVersions === 'Enabled', detail: `restore=${restoreVersions}` },
    { id: 'loss-delete-markers', ok: state.lossSimulation?.deleteMarkersCreated === true,
      detail: `deleteMarkerCount=${state.lossSimulation?.deleteMarkerCount ?? 'missing'}` },
    { id: 'versions-retained-after-delete', ok: state.lossSimulation?.versionsStillReadable === true,
      detail: 'selected pre-delete versions remain readable by version ID' },
    { id: 'deletion-behavior', ok: deletionAssessment.ok,
      detail: deletionAssessment.checks.map((check) => `${check.id}=${check.ok}`).join(',') },
    { id: 'retention-metadata', ok: state.seed?.retention?.metadataVerified === true,
      detail: `mode=${state.seed?.retention?.mode ?? 'missing'} enforcementSupported=${retentionEnforcementSupported}` },
    meta.objectStoreKind === 'minio'
      ? { id: 'object-lock-enabled', ok: objectLockEnabled, detail: `objectLock=${state.seed?.objectLock?.status ?? 'missing'}` }
      : { id: 'object-lock-emulator-boundary', ok: true,
          detail: 'S3Mock object-lock enforcement is recorded as unsupported/not proven' },
    meta.objectStoreKind === 'minio'
      ? { id: 'retention-enforced', ok: retentionEnforcementSupported,
          detail: `deleteStatus=${state.seed?.retention?.enforcementProbe?.deleteStatus ?? 'missing'} headAfterDelete=${state.seed?.retention?.enforcementProbe?.headStatusAfterDelete ?? 'missing'}` }
      : { id: 'retention-enforcement-not-claimed', ok: retentionEnforcementSupported === false,
          detail: 'emulator path must not claim retention enforcement' },
    meta.objectStoreKind === 'minio'
      ? { id: 'lifecycle-verified', ok: lifecycle.verified === true && checkAllChecks(lifecycle.checks),
          detail: `ruleId=${lifecycle.ruleId ?? 'missing'} rules=${(lifecycle.observed ?? []).length}` }
      : { id: 'lifecycle-emulator-unsupported', ok: lifecycle.supported === false,
          detail: 'S3Mock path records lifecycle as unsupported' },
  ];

  const rpo = computeRpo({
    requestedTargetUtc: state.postBase.targetUtc,
    achievedRecoveryPointUtc: restore.achievedRecoveryPointUtc,
    lastAckedEditUtc: state.postBase.markerB.createdAtUtc,
    newestSelectedVersionUtc: state.manifest.newestSelectedVersionUtc,
  });
  const verifiedAtUtc = nowIso();
  const rto = computeRto({
    announcedAtUtc: state.disaster.declaredAtUtc,
    verifiedAtUtc,
  });

  const representativeChecks = representativeSchema.checks
    .map((check) => ({ id: `schema:${check.id}`, ok: check.ok, detail: check.detail }));
  const deletionChecks = deletionAssessment.checks
    .map((check) => ({ id: `deletion:${check.id}`, ok: check.ok, detail: check.detail }));
  const lifecycleChecks = meta.objectStoreKind === 'minio'
    ? (lifecycle.checks ?? []).map((check) => ({ id: `lifecycle:${check.id}`, ok: check.ok, detail: check.detail }))
    : [];

  const integrityChecks = [
    ...pitr.checks.map((check) => ({ id: `pitr:${check.id}`, ok: check.ok, detail: check.detail })),
    ...crossStore.checks.map((check) => ({ id: `cross-store:${check.id}`, ok: check.ok, detail: check.detail })),
    ...objectVersioningChecks,
    ...deletionChecks,
    ...representativeChecks,
    ...lifecycleChecks,
  ];
  const integrityErrors = [
    ...pitr.errors.map((error) => ({ code: error.code, detail: error.detail })),
    ...crossStore.errors.map((error) => ({ code: error.code, detail: error.detail })),
    ...objectVersioningChecks.filter((check) => !check.ok).map((check) => ({ code: check.id, detail: check.detail })),
    ...deletionChecks.filter((check) => !check.ok).map((check) => ({ code: check.id, detail: check.detail })),
    ...representativeChecks.filter((check) => !check.ok).map((check) => ({ code: check.id, detail: check.detail })),
    ...lifecycleChecks.filter((check) => !check.ok).map((check) => ({ code: check.id, detail: check.detail })),
  ];
  const integrityOk = integrityErrors.length === 0;
  const crossStoreReconciliationPassed = crossStore.ok;
  state.verification = {
    verifiedAtUtc,
    sourceVersioning: sourceVersions,
    restoreVersioning: restoreVersions,
    pitr,
    crossStore,
    representativeSchema,
    deletionBehavior: deletionAssessment,
    lifecycle,
    objectVersioningChecks,
    integrityChecks,
    integrityErrors,
    integrityOk,
    crossStoreReconciliationPassed,
    rpo,
    rto,
  };
  recordPhase(state, 'verify', integrityOk ? 'passed' : 'failed', {
    pitrOk: pitr.ok,
    crossStoreOk: crossStore.ok,
    representativeSchemaOk: representativeSchema.ok,
    deletionBehaviorOk: deletionAssessment.ok,
    lifecycleOk: meta.objectStoreKind === 'minio' ? lifecycle.verified === true : null,
    rpo,
    rto,
    integrityErrors: integrityErrors.length,
  });
  saveState(workspace, state);
  if (!integrityOk) {
    throw new DrillError(
      `integrity verification failed (${integrityErrors.length} errors): ` +
      integrityErrors.slice(0, 5).map((error) => `${error.code}: ${error.detail}`).join('; '),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Teardown                                                           */
/* ------------------------------------------------------------------ */

function teardownDrill(workspace, meta, state, { deleteVolumes }) {
  const restoreContainer = `${meta.projectName}-restore`;
  const residual = [];
  docker(['rm', '-f', restoreContainer]);

  // Remove every container carrying this drill project's label, regardless of
  // which compose profile started it. This prevents a failed profile switch or
  // a partial `up` from leaving a MinIO/S3Mock/Postgres container behind.
  const projectContainers = docker([
    'ps', '-aq', '--filter', `label=com.docker.compose.project=${meta.projectName}`,
  ]);
  const containerIds = String(projectContainers.stdout ?? '').split(/\r?\n/).map((line) => line.trim())
    .filter((line) => /^[0-9a-f]{12,64}$/.test(line));
  if (containerIds.length > 0) {
    const rm = docker(['rm', '-f', ...containerIds]);
    if (rm.status !== 0) residual.push(`container rm: ${tail(rm.stderr || rm.stdout)}`);
  }

  const down = compose(workspace, meta, ['down', ...(deleteVolumes ? ['-v'] : []), '--remove-orphans'], {
    timeoutMs: 300000,
  });
  if (down.status !== 0) {
    residual.push(`compose down: ${tail(down.stderr || down.stdout)}`);
  }

  if (deleteVolumes) {
    for (const volumeName of expectedPitrVolumes(meta.projectName)) {
      const volumeRm = docker(['volume', 'rm', '-f', volumeName]);
      if (volumeRm.status !== 0 && !/no such volume/i.test(`${volumeRm.stderr}${volumeRm.stdout}`)) {
        residual.push(`volume ${volumeName}: ${tail(volumeRm.stderr || volumeRm.stdout)}`);
      }
    }
  }

  const remaining = docker([
    'ps', '-a', '--filter', `label=com.docker.compose.project=${meta.projectName}`,
    '--format', '{{.Names}}',
  ]);
  const remainingNames = String(remaining.stdout ?? '').split(/\r?\n/).filter(Boolean);
  if (remainingNames.length > 0) residual.push(`containers still present: ${remainingNames.join(', ')}`);

  let volumesDeleted = Boolean(deleteVolumes);
  if (deleteVolumes) {
    for (const volumeName of expectedPitrVolumes(meta.projectName)) {
      const inspect = docker(['volume', 'inspect', volumeName]);
      if (inspect.status === 0) {
        volumesDeleted = false;
        residual.push(`volume still present: ${volumeName}`);
      }
    }
  }

  state.cleanup = {
    performed: true,
    volumesDeleted,
    workspaceRetained: true,
    residualResources: residual,
    atUtc: nowIso(),
  };
}

function safeTeardown(workspace, meta, state, { deleteVolumes }) {
  try {
    teardownDrill(workspace, meta, state, { deleteVolumes });
  } catch (error) {
    state.cleanup = state.cleanup ?? {
      performed: false, volumesDeleted: false, workspaceRetained: true, residualResources: [], atUtc: nowIso(),
    };
    state.cleanup.residualResources = [
      ...(state.cleanup.residualResources ?? []),
      `teardown failed: ${String(error.message ?? error)}`,
    ];
  }
}

async function finalizeIsolation(workspace, meta, state) {
  const mainAfter = snapshotMainProject();
  const othersAfter = snapshotOtherProjects(meta.projectName);
  const mainComparison = compareSnapshots(state.preflight?.mainProjectBefore ?? { containers: [], volumes: [] }, mainAfter);
  const othersComparison = compareSnapshots(state.preflight?.otherProjectsBefore ?? { containers: [], volumes: [] }, othersAfter);
  state.isolationAfter = {
    main: mainAfter,
    others: othersAfter,
    mainComparison,
    othersComparison,
  };
  if (!mainComparison.unchanged) {
    throw new DrillError(
      `main project tiangong-kaiwu changed during the drill: added=${mainComparison.added.join(',')} ` +
      `removed=${mainComparison.removed.join(',')}`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Report                                                             */
/* ------------------------------------------------------------------ */

function buildEvidenceFiles(workspace, state) {
  const evidenceDir = workspacePaths(workspace).evidenceDir;
  const files = [];
  const dbObservations = {
    markers: state.restore?.markers ?? [],
    rows: state.restore?.dbRows ?? [],
    schemaVersionObserved: state.restore?.schemaVersionObserved ?? null,
    representativeObserved: state.restore?.representativeObserved ?? null,
    representativeExpected: state.postBase?.schemaAtTarget ?? PITR_SCHEMA_EXPECTED,
    readOnlyProbe: state.restore?.readOnlyProbe ?? null,
    achievedRecoveryPointUtc: state.restore?.achievedRecoveryPointUtc ?? null,
    inRecovery: state.restore?.inRecovery ?? null,
    readOnly: state.restore?.readOnly ?? null,
  };
  const objectManifest = {
    kind: state.preflight?.objectStore?.kind ?? null,
    image: state.preflight?.objectStore?.image ?? null,
    imageId: state.preflight?.objectStore?.imageId ?? null,
    sourceBucket: state.seed?.buckets?.source ?? null,
    restoreBucket: state.seed?.buckets?.restore ?? null,
    versioning: state.seed?.versioning ?? null,
    objectLock: state.seed?.objectLock ?? null,
    retention: state.seed?.retention ?? null,
    lifecycle: state.seed?.lifecycle ?? null,
    deletionBehavior: state.seed?.deletionBehavior ?? null,
    selectedVersions: state.manifest?.selectedVersions ?? [],
    newestSelectedVersionUtc: state.manifest?.newestSelectedVersionUtc ?? null,
    postTargetVersionsExcluded: state.manifest?.postTargetVersionsExcluded ?? [],
    lossSimulation: state.lossSimulation ?? null,
    restoredObjects: state.restore?.restoredObjects ?? [],
  };
  const stateSnapshot = {
    schemaVersion: state.schemaVersion,
    kind: state.kind,
    drillId: state.drillId,
    projectName: state.projectName,
    createdAtUtc: state.createdAtUtc,
    startedAtUtc: state.startedAtUtc,
    phases: state.phases,
    preflight: state.preflight,
    seed: state.seed,
    baseBackup: state.baseBackup,
    archive: state.archive,
    postBase: state.postBase,
    disaster: state.disaster,
    manifest: state.manifest,
    lossSimulation: state.lossSimulation,
    restore: state.restore,
    verification: state.verification,
    cleanup: state.cleanup,
    isolationAfter: state.isolationAfter,
    failure: state.failure,
    commandLog: state.commandLog,
  };
  for (const [name, value] of [
    ['state.json', stateSnapshot],
    ['db-observations.json', dbObservations],
    ['object-manifest.json', objectManifest],
  ]) {
    const path = join(evidenceDir, name);
    writeJsonAtomic(path, value);
    files.push({ path: `${EVIDENCE_DIR}/${name}`, sha256: fileSha256(path) });
  }
  return files;
}

function buildReport(workspace, meta, state) {
  const evidenceFiles = buildEvidenceFiles(workspace, state);
  const report = buildEmptyReportSkeleton({
    drillId: state.drillId,
    projectName: meta.projectName,
    generatedAtUtc: nowIso(),
    objectStoreKind: meta.objectStoreKind,
    objectStoreImage: meta.objectStoreImage,
  });

  const verification = state.verification ?? null;
  const restore = state.restore ?? null;
  const retentionGate = meta.objectStoreKind === 'minio'
    ? state.seed?.retention?.enforcementSupported === true && state.seed?.lifecycle?.verified === true
    : state.seed?.retention?.metadataVerified === true;
  const integrityOk = verification?.integrityOk === true &&
    verification?.crossStoreReconciliationPassed === true &&
    verification?.representativeSchema?.ok === true &&
    verification?.deletionBehavior?.ok === true &&
    state.lossSimulation?.deleteMarkersCreated === true &&
    state.lossSimulation?.versionsStillReadable === true &&
    retentionGate;
  const isolationOk = (state.preflight?.isolation?.ok === true) &&
    state.isolationAfter?.mainComparison?.unchanged === true;
  const cleanupOk = state.cleanup?.performed === true &&
    state.cleanup?.volumesDeleted === true &&
    (state.cleanup?.residualResources ?? []).length === 0;
  const passed = Boolean(verification && integrityOk && isolationOk && cleanupOk);

  report.status = passed ? 'passed' : 'failed';
  report.environment = {
    ...report.environment,
    runtime: {
      node: process.version,
      docker: state.preflight?.tooling?.dockerServer ?? null,
      compose: state.preflight?.tooling?.compose ?? null,
    },
    toolHashes: meta.toolHashes ?? null,
    objectStore: state.preflight?.objectStore ?? {
      kind: meta.objectStoreKind,
      image: meta.objectStoreImage,
    },
    config: {
      walLevel: 'replica',
      archiveMode: 'on',
      archiveTimeoutSeconds: ARCHIVE_TIMEOUT_SECONDS,
      archiveCommand: ARCHIVE_COMMAND,
      sourceBucket: state.seed?.buckets?.source ?? null,
      restoreBucket: state.seed?.buckets?.restore ?? null,
      objectStoreKind: meta.objectStoreKind,
      objectStoreImage: meta.objectStoreImage,
      minioRelease: meta.minioRelease ?? null,
    },
  };
  report.timings = {
    startedAtUtc: state.startedAtUtc,
    disasterDeclaredAtUtc: state.disaster?.declaredAtUtc ?? null,
    verifiedAtUtc: verification?.verifiedAtUtc ?? null,
    finishedAtUtc: nowIso(),
    phases: state.phases,
  };
  report.isolation = {
    checks: state.preflight?.isolation?.checks ?? [],
    mainProjectUntouched: state.isolationAfter?.mainComparison?.unchanged === true,
    otherProjectsSnapshot: {
      unchanged: state.isolationAfter?.othersComparison?.unchanged === true,
      added: state.isolationAfter?.othersComparison?.added ?? [],
      removed: state.isolationAfter?.othersComparison?.removed ?? [],
    },
  };

  const target = state.postBase?.targetUtc ?? null;
  const achieved = restore?.achievedRecoveryPointUtc ?? null;
  const markerB = state.postBase?.markerB?.createdAtUtc ?? null;
  report.database = {
    source: {
      container: state.containers?.source ?? null,
      database: DB_NAME,
      user: DB_USER,
    },
    baseBackup: state.baseBackup ?? null,
    archive: state.archive ?? null,
    target: {
      requestedTargetUtc: target,
      achievedRecoveryPointUtc: achieved,
      inRecovery: restore?.inRecovery ?? null,
      readOnly: restore?.readOnly ?? null,
      readOnlyProbeRejected: restore?.readOnlyProbe?.rejected ?? null,
      promotedAtUtc: restore?.promotedAtUtc ?? null,
    },
    markers: {
      preArchive: {
        name: 'pre_archive',
        createdAtUtc: state.postBase?.markerA?.createdAtUtc ?? null,
        present: restore?.preMarkerPresent ?? null,
      },
      targetBoundary: {
        name: 'pre_archive_boundary',
        createdAtUtc: state.postBase?.markerBoundary?.createdAtUtc ?? null,
        present: restore?.boundaryMarkerPresent ?? null,
      },
      postArchive: {
        name: 'post_archive',
        createdAtUtc: markerB,
        present: restore?.postMarkerPresent ?? null,
      },
    },
    schema: {
      expected: PITR_DB_SCHEMA.schemaVersion,
      observed: restore?.schemaVersionObserved ?? null,
    },
    rows: {
      expected: state.manifest?.selectedVersions?.length ?? null,
      restored: restore?.rowsRestored ?? null,
      objects: restore?.dbRows ?? [],
    },
    checks: verification?.pitr?.checks ?? [],
    integrity: {
      ok: verification?.pitr?.ok === true,
      warnings: verification?.pitr?.warnings ?? [],
      errors: verification?.pitr?.errors ?? [],
    },
  };

  report.representativeSchema = {
    expected: state.postBase?.schemaAtTarget ?? PITR_SCHEMA_EXPECTED,
    observed: restore?.representativeObserved ?? null,
    checks: verification?.representativeSchema?.checks ?? [],
    ok: verification?.representativeSchema?.ok === true,
    note: 'synthetic Hub/MS-style table shapes only; not the real Hub/MS schema or migrations',
    seededSchemaVersion: PITR_DB_SCHEMA.schemaVersion,
    postTargetRows: state.postBase?.postTargetRows ?? PITR_POST_TARGET_ROWS,
  };

  report.objectStore = {
    kind: meta.objectStoreKind,
    image: meta.objectStoreImage,
    imageId: state.preflight?.objectStore?.imageId ?? null,
    release: meta.minioRelease ?? null,
    endpoint: `http://127.0.0.1:${objectStoreHostPort(meta)}`,
    versioning: {
      source: verification?.sourceVersioning ?? state.seed?.versioning?.source ?? null,
      restore: verification?.restoreVersioning ?? state.seed?.versioning?.restore ?? null,
    },
    objectLock: state.seed?.objectLock ?? {},
    retention: state.seed?.retention ?? {},
    lifecycle: state.seed?.lifecycle ?? {},
    deletionBehavior: state.seed?.deletionBehavior ?? {},
    manifest: {
      versions: state.manifest?.selectedVersions ?? [],
      newestSelectedVersionUtc: state.manifest?.newestSelectedVersionUtc ?? null,
      postTargetVersionsExcluded: state.manifest?.postTargetVersionsExcluded ?? [],
    },
    lossSimulation: state.lossSimulation ?? {},
    restore: {
      objectsExpected: restore?.objectsExpected ?? null,
      objectsCopied: restore?.objectsCopied ?? null,
      checksumsVerified: restore?.checksumsVerified ?? null,
      sourceVersionIdsVerified: restore?.sourceVersionIdsVerified ?? null,
      restoredVersionIdsNew: restore?.restoredVersionIdsNew ?? null,
      objects: restore?.restoredObjects ?? [],
    },
  };

  const crossStoreChecks = verification?.crossStore?.checks ?? [];
  const objectChecks = verification?.objectVersioningChecks ?? [];
  report.integrity = {
    checks: [
      ...(verification?.integrityChecks ?? []),
    ],
    errors: [
      ...(verification?.integrityErrors ?? []),
    ],
    crossStoreReconciliationPassed: verification?.crossStoreReconciliationPassed === true,
    crossStoreChecks,
    objectVersioningChecks: objectChecks,
  };

  const rpo = verification?.rpo ?? computeRpo({
    requestedTargetUtc: target,
    achievedRecoveryPointUtc: achieved,
    lastAckedEditUtc: markerB,
    newestSelectedVersionUtc: state.manifest?.newestSelectedVersionUtc ?? null,
  });
  const rto = verification?.rto ?? computeRto({
    announcedAtUtc: state.disaster?.declaredAtUtc ?? null,
    verifiedAtUtc: verification?.verifiedAtUtc ?? null,
  });
  report.rpo = {
    targetSeconds: RPO_TARGET_SECONDS,
    method: 'max(0, lastAckedEditUtc - achievedRecoveryPointUtc) vs max(0, requestedTargetUtc - newestSelectedVersionUtc); combined = max of both components',
    requestedTargetUtc: target,
    achievedRecoveryPointUtc: achieved,
    lastAckedEditUtc: markerB,
    newestUsedObjectVersionUtc: state.manifest?.newestSelectedVersionUtc ?? null,
    targetGapSeconds: rpo.targetGapSeconds,
    dbLossSeconds: rpo.dbLossSeconds,
    objectLossSeconds: rpo.objectLossSeconds,
    combinedSeconds: rpo.combinedSeconds,
    archiveTimeoutBoundSeconds: ARCHIVE_TIMEOUT_SECONDS,
    withinTargetThisRun: verification !== null && typeof rpo.combinedSeconds === 'number' &&
      rpo.combinedSeconds <= RPO_TARGET_SECONDS,
    evidenceComplete: verification !== null,
    note: 'Single-run local measurement; object versions are retained immediately, so the DB loss window dominates in this drill.',
  };
  report.rto = {
    targetSeconds: RTO_TARGET_SECONDS,
    announcedAtUtc: state.disaster?.declaredAtUtc ?? null,
    verifiedAtUtc: verification?.verifiedAtUtc ?? null,
    measuredSeconds: rto.measuredSeconds,
    withinTargetThisRun: verification !== null && typeof rto.measuredSeconds === 'number' &&
      rto.measuredSeconds <= RTO_TARGET_SECONDS,
    evidenceComplete: verification !== null,
    note: 'Measured from disaster declaration to DB + object + cross-store verification; excludes seed/backup setup and teardown.',
  };

  const localClaims = passed;
  const localRetentionProven = meta.objectStoreKind === 'minio' && localClaims &&
    state.seed?.retention?.enforcementSupported === true &&
    state.seed?.lifecycle?.verified === true;
  report.claims = {
    localPitrProven: localClaims,
    localObjectVersioningProven: localClaims,
    localJointRestoreProven: localClaims,
    localRetentionEnforcementProven: localRetentionProven,
    retentionEnforcementProven: false,
    rpoTargetAchievedThisRun: localClaims && report.rpo.withinTargetThisRun,
    rtoTargetAchievedThisRun: localClaims && report.rto.withinTargetThisRun,
    productionDisasterRecoveryProven: false,
    g1Item12Closed: false,
    gateClaim: false,
  };
  report.limitations = [
    ...report.limitations,
    meta.objectStoreKind === 'minio'
      ? `MinIO ran as a single-node local container from '${meta.objectStoreImage}'. Object-lock retention blocked a version delete in this run and the lifecycle rule was read back, but there is no HA, multi-node erasure-coded durability, CRR, KMS, or off-host backup; lifecycle expiry was not waited on.`
      : 'S3Mock accepted object-lock retention metadata but did not enforce deletion protection; the MinIO path is required for local retention enforcement.',
    meta.objectStoreKind === 's3mock'
      ? 'S3Mock accepted DELETE ?versionId (HTTP 204) but kept serving the version; effective permanent version deletion is only required/proven on the MinIO path.'
      : null,
    String(meta.objectStoreImage).startsWith('tiangong-kaiwu-drill-minio:')
      ? 'The MinIO image was built locally from the official pinned release binary because the configured registry mirror did not serve the upstream image; the binary SHA-256 was verified against the release checksum. The image is not committed and must be rebuilt on a fresh host.'
      : null,
    state.disaster?.currentWalArchivedBeforeCrash === true
      ? 'The post-archive WAL tail was already archived before the crash; the observed loss window reflects the chosen target, not an archive gap.'
      : 'The post-archive edit remained in an unarchived WAL tail; the measured DB loss window is bounded by this run, not by a production SLO.',
  ].filter(Boolean);
  report.cleanup = {
    ...state.cleanup,
    workspaceRetained: true,
  };
  report.evidenceFiles = evidenceFiles;
  return report;
}

function writeReport(workspace, meta, state, report) {
  const paths = workspacePaths(workspace);
  const path = join(paths.evidenceDir, 'pitr-drill-report.json');
  const validation = validatePitrReport(report);
  report.validation = { ok: validation.ok, errors: validation.errors };
  writeJsonAtomic(path, report);
  const digest = fileSha256(path);
  writeTextAtomic(`${path}.sha256`, `${digest}  pitr-drill-report.json\n`);
  state.reportPath = path;
  state.reportSha256 = digest;
  saveState(workspace, state);
  return { path, digest, validation };
}

/* ------------------------------------------------------------------ */
/* Commands                                                           */
/* ------------------------------------------------------------------ */

function resolveWorkspaceOption(options) {
  if (!options.workspace) throw new DrillError('--workspace is required for this command', EXIT.USAGE);
  const workspace = resolve(options.workspace);
  if (!isInside(workspace, DRILL_ROOT)) {
    throw new DrillError(`workspace must be inside ${DRILL_ROOT}`, EXIT.REFUSED);
  }
  return workspace;
}

async function runPhaseCommand(options, phase) {
  const workspace = resolveWorkspaceOption(options);
  const meta = loadMeta(workspace);
  const state = loadState(workspace);
  if (phase === 'preflight') {
    await preflight(workspace, meta, state);
  } else if (phase === 'up') {
    await up(workspace, meta, state);
  } else if (phase === 'seed') {
    await seed(workspace, meta, state);
  } else if (phase === 'basebackup') {
    await basebackup(workspace, meta, state);
  } else if (phase === 'advance') {
    await advance(workspace, meta, state);
  } else if (phase === 'restore') {
    await restore(workspace, meta, state);
  } else if (phase === 'verify') {
    await verify(workspace, meta, state);
  }
  saveState(workspace, state);
}

async function commandRun(options) {
  const drillId = options['drill-id'] ?? defaultDrillId();
  const projectName = options.project ?? DEFAULT_PITR_PROJECT;
  assertPitrProjectName(projectName);
  const portOffset = Number(options['port-offset'] ?? 0);
  const workspace = options.workspace ? resolve(options.workspace) : resolve(DRILL_ROOT, drillId);
  if (!isInside(workspace, DRILL_ROOT)) {
    throw new DrillError(`workspace must be inside ${DRILL_ROOT}`, EXIT.REFUSED);
  }
  if (existsSync(workspace) && existsSync(workspacePaths(workspace).metaPath)) {
    throw new DrillError(`workspace already initialized: ${workspace}`, EXIT.USAGE);
  }
  const created = createWorkspace({ ...options, 'drill-id': drillId, project: projectName, 'port-offset': portOffset });
  const { meta, state } = created;
  let failure = null;
  try {
    await preflight(workspace, meta, state);
    await up(workspace, meta, state);
    await seed(workspace, meta, state);
    await basebackup(workspace, meta, state);
    await advance(workspace, meta, state);
    await restore(workspace, meta, state);
    await verify(workspace, meta, state);
  } catch (error) {
    failure = error;
    state.failure = {
      atUtc: nowIso(),
      message: String(error.message ?? error),
      code: error.code ?? null,
    };
    const active = Object.keys(state.phaseStart ?? {});
    for (const phase of active) {
      recordPhase(state, phase, 'failed', {}, error);
    }
    saveState(workspace, state);
    console.error(`drill failed: ${state.failure.message}`);
  } finally {
    const deleteVolumes = options['keep-volumes'] !== true;
    safeTeardown(workspace, meta, state, { deleteVolumes });
    try {
      await finalizeIsolation(workspace, meta, state);
    } catch (isolationError) {
      failure = failure ?? isolationError;
      state.failure = state.failure ?? {
        atUtc: nowIso(),
        message: String(isolationError.message ?? isolationError),
        code: isolationError.code ?? null,
      };
    }
    saveState(workspace, state);
  }

  let report = null;
  let reportResult = null;
  try {
    report = buildReport(workspace, meta, state);
    if (failure) report.status = 'failed';
    reportResult = writeReport(workspace, meta, state, report);
  } catch (reportError) {
    console.error(`failed to write report: ${String(reportError.message ?? reportError)}`);
    failure = failure ?? reportError;
  }

  const summary = {
    drillId,
    projectName,
    objectStoreKind: meta.objectStoreKind,
    objectStoreImage: meta.objectStoreImage,
    workspace,
    status: report?.status ?? 'failed',
    rpoSeconds: report?.rpo?.combinedSeconds ?? null,
    rpoWithinTarget: report?.rpo?.withinTargetThisRun ?? false,
    rtoSeconds: report?.rto?.measuredSeconds ?? null,
    rtoWithinTarget: report?.rto?.withinTargetThisRun ?? false,
    reportPath: reportResult?.path ?? null,
    reportSha256: reportResult?.digest ?? null,
    validation: reportResult?.validation ?? null,
    failure: failure ? String(failure.message ?? failure) : null,
  };
  console.log(JSON.stringify(summary, null, 2));

  if (failure) return EXIT.DRILL_FAILED;
  if (!reportResult?.validation?.ok) return EXIT.DRILL_FAILED;
  if (report.status !== 'passed') return EXIT.DRILL_FAILED;
  if (!report.rpo?.withinTargetThisRun || !report.rto?.withinTargetThisRun) return EXIT.DRILL_FAILED;
  return EXIT.OK;
}

async function commandDown(options) {
  const workspace = resolveWorkspaceOption(options);
  const meta = loadMeta(workspace);
  const state = loadState(workspace);
  const deleteVolumes = options['delete-volumes'] === true;
  if (deleteVolumes && options['confirm-project'] !== meta.projectName) {
    throw new DrillError(
      `--delete-volumes requires --confirm-project ${meta.projectName}`,
      EXIT.REFUSED,
    );
  }
  teardownDrill(workspace, meta, state, { deleteVolumes });
  saveState(workspace, state);
  console.log(`drill project ${meta.projectName} stopped; volumes ${deleteVolumes ? 'deleted' : 'kept'}`);
}

function commandStatus(options) {
  const workspace = resolveWorkspaceOption(options);
  const meta = loadMeta(workspace);
  const state = loadState(workspace);
  const reportPath = state.reportPath && existsSync(state.reportPath) ? state.reportPath : null;
  const report = reportPath ? readJson(reportPath) : null;
  console.log(JSON.stringify({
    drillId: meta.drillId,
    projectName: meta.projectName,
    objectStoreKind: meta.objectStoreKind,
    objectStoreImage: meta.objectStoreImage,
    workspace,
    phases: state.phases,
    failure: state.failure,
    reportPath,
    reportSha256: state.reportSha256,
    status: report?.status ?? null,
    rpoSeconds: report?.rpo?.combinedSeconds ?? null,
    rtoSeconds: report?.rto?.measuredSeconds ?? null,
    cleanup: state.cleanup,
  }, null, 2));
}

function commandReport(options) {
  const workspace = resolveWorkspaceOption(options);
  const meta = loadMeta(workspace);
  const state = loadState(workspace);
  if (!state.cleanup?.performed) {
    throw new DrillError('report requires a completed teardown (run `down --delete-volumes --confirm-project <project>` first)', EXIT.USAGE);
  }
  const report = buildReport(workspace, meta, state);
  const result = writeReport(workspace, meta, state, report);
  console.log(JSON.stringify({
    reportPath: result.path,
    sha256: result.digest,
    validation: result.validation,
    status: report.status,
    rpoSeconds: report.rpo.combinedSeconds,
    rtoSeconds: report.rto.measuredSeconds,
  }, null, 2));
  return result.validation.ok ? EXIT.OK : EXIT.DRILL_FAILED;
}

function usage() {
  console.log(`Usage: node scripts/dr/pitr-drill.mjs <command> [options]

Commands:
  run        Full isolated drill (create -> ... -> verify -> teardown -> report)
  create     Create a drill workspace only
  preflight  Docker/image/isolation/port/credential checks
  up         Start the isolated PostgreSQL + selected object store
  seed       Create synthetic Hub/MS-style schema, buckets, versioned v1
             objects, lifecycle/retention probes and DB rows
  basebackup pg_basebackup into the isolated basebackup volume
  advance    v2 objects, pre-target marker, WAL switch/archive wait,
             post-target changeset/checkpoint/object v3, marker B, SIGKILL,
             delete markers, manifest
  restore    Base backup + archived WAL to target, then version-ID copy restore
  verify     PITR/marker/schema/row + object versioning/retention/lifecycle +
             cross-store checks
  down       Stop the drill project (--delete-volumes --confirm-project to destroy)
  report     Rebuild the report from a completed, torn-down workspace
  status     Print state/report summary

Options:
  --drill-id <id>          lowercase id (default pitr-<timestamp>)
  --project <name>         drill project (default ${DEFAULT_PITR_PROJECT})
  --port-offset <0..9>     port block offset (default 0)
  --object-store <kind>    s3mock (default, emulator) or minio (real S3 server)
  --minio-image <ref>      MinIO image; default ${MINIO_UPSTREAM_IMAGE}
                           use ${MINIO_LOCAL_IMAGE} after
                           'node scripts/dr/build-minio-image.mjs' when the
                           registry mirror cannot serve the upstream image
  --ack-real-object-store  required with --object-store minio (HITL)
  --confirm-project <name> required with --object-store minio and with
                           down --delete-volumes
  --workspace <path>       workspace under <repo>/.drill
  --keep-volumes           run: keep drill volumes after the drill (debugging)
  --json                   accepted for symmetry

Examples:
  node scripts/dr/pitr-drill.mjs run
  node scripts/dr/pitr-drill.mjs run --object-store minio
    --confirm-project tiangong-kaiwu-drill-pitr --ack-real-object-store
  node scripts/dr/build-minio-image.mjs   # local pinned image fallback

Local/LAN only. Single-node MinIO/S3Mock evidence is not production DR and
never closes the Gate.`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.command === 'help' || options.help) {
    usage();
    return EXIT.OK;
  }
  if (options.command === 'create') {
    const created = createWorkspace(options);
    console.log(JSON.stringify({
      workspace: created.meta.workspace,
      drillId: created.meta.drillId,
      projectName: created.meta.projectName,
      objectStoreKind: created.meta.objectStoreKind,
      objectStoreImage: created.meta.objectStoreImage,
      minioRelease: created.meta.minioRelease,
      ports: created.meta.ports,
    }, null, 2));
    return EXIT.OK;
  }
  if (options.command === 'run') return commandRun(options);
  if (options.command === 'status') {
    commandStatus(options);
    return EXIT.OK;
  }
  if (options.command === 'down') {
    await commandDown(options);
    return EXIT.OK;
  }
  if (options.command === 'report') return commandReport(options);
  if (['preflight', 'up', 'seed', 'basebackup', 'advance', 'restore', 'verify'].includes(options.command)) {
    await runPhaseCommand(options, options.command);
    console.log(`${options.command}: ok`);
    return EXIT.OK;
  }
  usage();
  return EXIT.USAGE;
}

main().then((code) => {
  process.exitCode = code;
}).catch((error) => {
  const code = error instanceof DrillError ? error.code : EXIT.DRILL_FAILED;
  console.error(`pitr-drill: ${String(error.message ?? error)}`);
  if (process.env.PITR_DRILL_DEBUG === '1' && error.stack) console.error(error.stack);
  process.exitCode = code;
});
