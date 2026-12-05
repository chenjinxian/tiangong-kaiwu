#!/usr/bin/env node
/**
 * Isolated PostgreSQL PITR + object-versioning drill runner (local/LAN).
 *
 * What it does (single `run` command):
 *   1. creates a one-off workspace under <repo>/.drill/ and an isolated compose
 *      project `tiangong-kaiwu-drill-pitr*`;
 *   2. starts PostgreSQL 17 with WAL archiving (archive_mode=on,
 *      archive_timeout=60s) and Adobe S3Mock with a persistent versioned bucket;
 *   3. seeds a versioned blob set + DB references, takes a base backup;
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
 * This is deliberately NOT a production DR executor. S3Mock is an emulator and
 * object-lock retention enforcement is probed and recorded, not assumed.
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
  DEFAULT_PITR_PROJECT,
  PITR_DB_SCHEMA,
  PITR_OBJECT_KEYS,
  PITR_REPORT_KIND,
  PITR_SCHEMA_VERSION,
  POSTGRES_IMAGE,
  RPO_TARGET_SECONDS,
  RTO_TARGET_SECONDS,
  S3MOCK_IMAGE,
  PitrCoreError,
  assessPitrRestore,
  assertPitrProjectName,
  buildEmptyReportSkeleton,
  buildObjectContent,
  buildPitrEnvValues,
  compareCrossStore,
  computeRpo,
  computeRto,
  computePitrPorts,
  expectedPitrVolumes,
  isPitrProjectName,
  newestVersionUtc,
  parseDbRows,
  parseMarkers,
  parseS3VersionList,
  parseScalar,
  selectVersionsAtTarget,
  secondsBetween,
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
    const result = docker(['exec', container, 'pg_isready', '-U', DB_USER, '-d', DB_NAME]);
    if (result.status === 0) return;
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
  return `http://127.0.0.1:${meta.ports.objectStore}`;
}

function s3Path(bucket, key) {
  if (!bucket) return '/';
  let path = `/${encodeURIComponent(bucket)}`;
  if (key) path += `/${key.split('/').map(encodeURIComponent).join('/')}`;
  return path;
}

async function s3Request(meta, { method = 'GET', bucket = '', key = '', query = '', headers = {}, body } = {}) {
  const url = `${s3Base(meta)}${s3Path(bucket, key)}${query ? `?${query}` : ''}`;
  const response = await fetch(url, { method, headers, body });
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
  const copySourceVersionId = response.headers.get('x-amz-copy-source-version-id');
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
  const envValues = buildPitrEnvValues({ projectName, drillId, ports, password });
  writeTextAtomic(paths.envPath, serializeDotEnv(envValues), 0o600);

  const createdAtUtc = nowIso();
  const meta = {
    schemaVersion: PITR_SCHEMA_VERSION,
    kind: 'tiangong-kaiwu-pitr-local-drill-meta',
    drillId,
    projectName,
    portOffset,
    ports,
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
  const tooling = assertDockerAvailable();
  const isolation = verifyPitrIsolation(meta, { repoRoot: REPO_ROOT });
  if (!isolation.ok) {
    throw new DrillError(`isolation check failed: ${isolation.errors.join('; ')}`, EXIT.REFUSED);
  }
  assertPortsFree(meta);
  const images = [ensureImage(POSTGRES_IMAGE), ensureImage(S3MOCK_IMAGE)];
  const mainBefore = snapshotMainProject();
  const othersBefore = snapshotOtherProjects(meta.projectName);
  state.preflight = {
    atUtc: nowIso(),
    tooling,
    isolation,
    images,
    mainProjectBefore: mainBefore,
    otherProjectsBefore: othersBefore,
  };
  state.isolationBefore = { main: mainBefore, others: othersBefore };
  recordPhase(state, 'preflight', 'passed', {
    docker: tooling.dockerServer,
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
  mustCompose(workspace, meta, state, ['up', '-d'], 'docker compose up', { timeoutMs: 600000 });
  const source = composeContainerId(workspace, meta, 'postgres-source');
  const s3 = composeContainerId(workspace, meta, 's3mock');
  if (!source || !s3) {
    throw new DrillError(`compose did not create expected containers (postgres-source=${source}, s3mock=${s3})`);
  }
  state.containers = { source, s3mock: s3 };
  waitForPostgres(source, 120);
  await s3Wait(meta, 120);
  recordPhase(state, 'up', 'passed', { containers: state.containers });
  saveState(workspace, state);
}

/* ------------------------------------------------------------------ */
/* Seed                                                               */
/* ------------------------------------------------------------------ */

async function seed(workspace, meta, state) {
  startPhase(state, 'seed');
  const container = state.containers.source;
  if (!container) throw new DrillError('source container is not recorded; run up first');

  const createSql = `
BEGIN;
CREATE TABLE ${PITR_DB_SCHEMA.schemaTable} (key text PRIMARY KEY, value text NOT NULL);
INSERT INTO ${PITR_DB_SCHEMA.schemaTable}(key, value) VALUES ('schema_version', '${PITR_DB_SCHEMA.schemaVersion}');
CREATE TABLE ${PITR_DB_SCHEMA.table} (
  id integer PRIMARY KEY,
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
COMMIT;
`;
  psql(container, createSql);

  const sourceBucket = `dr-source-${state.drillId}`.replace(/[^a-z0-9.-]/g, '-').toLowerCase();
  const restoreBucket = `dr-restore-${state.drillId}`.replace(/[^a-z0-9.-]/g, '-').toLowerCase();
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

  // Object-lock retention metadata probe on a disposable object. S3Mock
  // exposes the retention API but is not expected to enforce deletion
  // protection; the result is recorded instead of claimed.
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
        ? 'version delete blocked or version still readable after delete'
        : 'S3Mock removed the retained version; object-lock enforcement is unsupported/not proven',
    },
  };

  const objectsV1 = [];
  const rows = [];
  for (let index = 0; index < PITR_OBJECT_KEYS.length; index += 1) {
    const key = PITR_OBJECT_KEYS[index];
    const body = Buffer.from(buildObjectContent(key, 1));
    const versionId = await s3PutObject(meta, sourceBucket, key, body);
    const record = { key, version: 1, versionId, sha256: sha256(body), bytes: body.length };
    objectsV1.push(record);
    rows.push({ id: index + 1, ...record });
  }
  const insertRows = `BEGIN;\n${rows.map((row) =>
    `INSERT INTO ${PITR_DB_SCHEMA.table}(id, object_key, version_id, sha256, bytes) VALUES (${row.id}, '${row.key}', '${row.versionId}', '${row.sha256}', ${row.bytes});`,
  ).join('\n')}\nCOMMIT;`;
  psql(container, insertRows);

  state.seed = {
    seededAtUtc: nowIso(),
    buckets: { source: sourceBucket, restore: restoreBucket },
    versioning: { source: sourceVersioning, restore: restoreVersioning },
    retention,
    objectsV1,
    rowsV1: rows.map(({ id, key, versionId, sha256: digest, bytes }) => ({ id, key, versionId, sha256: digest, bytes })),
  };
  recordPhase(state, 'seed', 'passed', {
    sourceBucket,
    restoreBucket,
    objectCount: objectsV1.length,
    versioning: state.seed.versioning,
    retentionEnforcementSupported: enforcementSupported,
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
      `UPDATE ${PITR_DB_SCHEMA.table} SET version_id='${record.versionId}', sha256='${record.sha256}', bytes=${record.bytes}, updated_at=clock_timestamp() WHERE object_key='${key}';`,
    );
  }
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

  const key0 = PITR_OBJECT_KEYS[0];
  const bodyV3 = Buffer.from(buildObjectContent(key0, 3));
  const versionV3 = await s3PutObject(meta, sourceBucket, key0, bodyV3);
  psql(container,
    `UPDATE ${PITR_DB_SCHEMA.table} SET version_id='${versionV3}', sha256='${sha256(bodyV3)}', bytes=${bodyV3.length}, updated_at=clock_timestamp() WHERE id=1;`);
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
  const selectedVersions = selectVersionsAtTarget(allVersions.versions, targetUtc, { toleranceSeconds: 0 });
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
  const selectedForKey0 = entries.find((entry) => entry.key === key0);
  if (!selectedForKey0 || selectedForKey0.versionId === versionV3) {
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
      key: key0,
      version: 3,
      versionId: versionV3,
      lastModifiedUtc: v3Record.lastModifiedUtc,
    },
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

  const objectVersioningChecks = [
    { id: 'source-versioning-enabled', ok: sourceVersions === 'Enabled', detail: `source=${sourceVersions}` },
    { id: 'restore-versioning-enabled', ok: restoreVersions === 'Enabled', detail: `restore=${restoreVersions}` },
    { id: 'loss-delete-markers', ok: state.lossSimulation?.deleteMarkersCreated === true,
      detail: `deleteMarkerCount=${state.lossSimulation?.deleteMarkerCount ?? 'missing'}` },
    { id: 'versions-retained-after-delete', ok: state.lossSimulation?.versionsStillReadable === true,
      detail: 'selected pre-delete versions remain readable by version ID' },
    { id: 'retention-metadata', ok: state.seed?.retention?.metadataVerified === true,
      detail: `mode=${state.seed?.retention?.mode ?? 'missing'} enforcementSupported=${state.seed?.retention?.enforcementSupported}` },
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

  const integrityChecks = [
    ...pitr.checks.map((check) => ({ id: `pitr:${check.id}`, ok: check.ok, detail: check.detail })),
    ...crossStore.checks.map((check) => ({ id: `cross-store:${check.id}`, ok: check.ok, detail: check.detail })),
    ...objectVersioningChecks,
  ];
  const integrityErrors = [
    ...pitr.errors.map((error) => ({ code: error.code, detail: error.detail })),
    ...crossStore.errors.map((error) => ({ code: error.code, detail: error.detail })),
    ...objectVersioningChecks.filter((check) => !check.ok).map((check) => ({ code: check.id, detail: check.detail })),
  ];
  const integrityOk = integrityErrors.length === 0;
  const crossStoreReconciliationPassed = crossStore.ok;
  state.verification = {
    verifiedAtUtc,
    sourceVersioning: sourceVersions,
    restoreVersioning: restoreVersions,
    pitr,
    crossStore,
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
  const restoreVolume = `${meta.projectName}-pgdata-restore`;
  const residual = [];
  docker(['rm', '-f', restoreContainer]);
  const down = compose(workspace, meta, ['down', ...(deleteVolumes ? ['-v'] : [])], { timeoutMs: 300000 });
  if (down.status !== 0) {
    residual.push(`compose down: ${tail(down.stderr || down.stdout)}`);
  }
  if (deleteVolumes) {
    const volumeRm = docker(['volume', 'rm', '-f', restoreVolume]);
    if (volumeRm.status !== 0 && !/no such volume/i.test(`${volumeRm.stderr}${volumeRm.stdout}`)) {
      residual.push(`restore volume: ${tail(volumeRm.stderr || volumeRm.stdout)}`);
    }
  }
  const remaining = docker([
    'ps', '-a', '--filter', `label=com.docker.compose.project=${meta.projectName}`,
    '--format', '{{.Names}}',
  ]);
  const remainingNames = String(remaining.stdout ?? '').split(/\r?\n/).filter(Boolean);
  if (remainingNames.length > 0) residual.push(`containers still present: ${remainingNames.join(', ')}`);
  state.cleanup = {
    performed: true,
    volumesDeleted: Boolean(deleteVolumes),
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
    readOnlyProbe: state.restore?.readOnlyProbe ?? null,
    achievedRecoveryPointUtc: state.restore?.achievedRecoveryPointUtc ?? null,
    inRecovery: state.restore?.inRecovery ?? null,
    readOnly: state.restore?.readOnly ?? null,
  };
  const objectManifest = {
    sourceBucket: state.seed?.buckets?.source ?? null,
    restoreBucket: state.seed?.buckets?.restore ?? null,
    versioning: state.seed?.versioning ?? null,
    retention: state.seed?.retention ?? null,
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
  });

  const verification = state.verification ?? null;
  const restore = state.restore ?? null;
  const integrityOk = verification?.integrityOk === true &&
    verification?.crossStoreReconciliationPassed === true &&
    state.lossSimulation?.deleteMarkersCreated === true &&
    state.lossSimulation?.versionsStillReadable === true &&
    state.seed?.retention?.metadataVerified === true;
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
    config: {
      walLevel: 'replica',
      archiveMode: 'on',
      archiveTimeoutSeconds: ARCHIVE_TIMEOUT_SECONDS,
      archiveCommand: ARCHIVE_COMMAND,
      sourceBucket: state.seed?.buckets?.source ?? null,
      restoreBucket: state.seed?.buckets?.restore ?? null,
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

  report.objectStore = {
    versioning: {
      source: verification?.sourceVersioning ?? state.seed?.versioning?.source ?? null,
      restore: verification?.restoreVersioning ?? state.seed?.versioning?.restore ?? null,
    },
    retention: state.seed?.retention ?? {},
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
  report.claims = {
    localPitrProven: localClaims,
    localObjectVersioningProven: localClaims,
    localJointRestoreProven: localClaims,
    retentionEnforcementProven: state.seed?.retention?.enforcementSupported === true && localClaims,
    rpoTargetAchievedThisRun: localClaims && report.rpo.withinTargetThisRun,
    rtoTargetAchievedThisRun: localClaims && report.rto.withinTargetThisRun,
    productionDisasterRecoveryProven: false,
    g1Item12Closed: false,
    gateClaim: false,
  };
  report.limitations = [
    ...report.limitations,
    'Image availability: MinIO server images could not be pulled through the configured registry mirror (manifest not found) and quay.io returned 401; LocalStack latest exited with code 55 because LOCALSTACK_AUTH_TOKEN/license is required; Adobe S3Mock was used instead, so native object-lock retention enforcement remains unproven.',
    state.seed?.retention?.enforcementSupported === false
      ? 'S3Mock accepted object-lock retention metadata but did not enforce deletion protection; retention enforcement is unproven.'
      : 'Object-lock retention enforcement was not independently audited beyond the local probe.',
    state.disaster?.currentWalArchivedBeforeCrash === true
      ? 'The post-archive WAL tail was already archived before the crash; the observed loss window reflects the chosen target, not an archive gap.'
      : 'The post-archive edit remained in an unarchived WAL tail; the measured DB loss window is bounded by this run, not by a production SLO.',
  ];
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
  preflight  Docker/image/isolation/port checks
  up         Start the isolated PostgreSQL + S3Mock project
  seed       Create schema, buckets, versioned v1 objects, DB rows
  basebackup pg_basebackup into the isolated basebackup volume
  advance    v2 objects, marker A, WAL switch/archive wait, post-target v3,
             marker B, SIGKILL, delete markers, manifest
  restore    Base backup + archived WAL to target, then version-ID copy restore
  verify     PITR/marker/schema/row + object versioning + cross-store checks
  down       Stop the drill project (--delete-volumes --confirm-project to destroy)
  report     Rebuild the report from a completed, torn-down workspace
  status     Print state/report summary

Options:
  --drill-id <id>          lowercase id (default pitr-<timestamp>)
  --project <name>         drill project (default ${DEFAULT_PITR_PROJECT})
  --port-offset <0..9>     port block offset (default 0)
  --workspace <path>       workspace under <repo>/.drill
  --keep-volumes           run: keep drill volumes after the drill (debugging)
  --confirm-project <name> required with down --delete-volumes
  --json                   accepted for symmetry

Local/LAN only. Production DR, HA, and Gate claims are never produced.`);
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
