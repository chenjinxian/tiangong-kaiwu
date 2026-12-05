/** Environment, git provenance and credential resolution. */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BenchError } from './errors.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Repository root (scripts/bench/lib -> repo root). */
export function resolveRepoRoot() {
  return path.resolve(HERE, '..', '..', '..');
}

/**
 * Parse a dotenv-style file without a dependency.
 * Supports KEY=VALUE, optional `export `, comments and single/double quotes.
 * Never logs values.
 */
export function parseEnvText(text) {
  /** @type {Record<string,string>} */
  const out = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') value = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\"/g, '"');
    } else {
      const hash = value.indexOf(' #');
      if (hash >= 0) value = value.slice(0, hash).trim();
    }
    out[key] = value;
  }
  return out;
}

/** Load a root .env without overriding already-exported variables. */
export function loadEnvFile(file, { override = false } = {}) {
  if (!existsSync(file)) return {};
  const parsed = parseEnvText(readFileSync(file, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (override || process.env[key] === undefined) process.env[key] = value;
  }
  return parsed;
}

/** Load the repository root .env (single source for local stack secrets). */
export function loadRepoEnv(repoRoot = resolveRepoRoot()) {
  return loadEnvFile(path.join(repoRoot, '.env'));
}

export function readEnv(name) {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? undefined : value.trim();
}

/**
 * Credentials for Hub REST and the native data plane.
 * Names are chosen so a normal developer shell (root .env) works unchanged.
 */
export function resolveHubCredentials() {
  const email = readEnv('BENCH_HUB_EMAIL') ?? readEnv('IMODELHUB_ADMIN_EMAIL');
  const password = readEnv('BENCH_HUB_PASSWORD') ?? readEnv('IMODELHUB_ADMIN_PASSWORD');
  const apiKey = readEnv('BENCH_HUB_API_KEY') ?? readEnv('IMODELHUB_API_KEY');
  const rawToken = readEnv('BENCH_HUB_TOKEN');
  if (!rawToken && (!email || !password)) {
    throw new BenchError(
      'AUTH_CREDENTIALS_MISSING',
      'Hub credentials are missing: set BENCH_HUB_TOKEN, or BENCH_HUB_EMAIL/BENCH_HUB_PASSWORD (or the IMODELHUB_ADMIN_* equivalents)',
    );
  }
  return {
    token: rawToken ? rawToken.replace(/^Bearer\s+/i, '') : undefined,
    email,
    password,
    apiKey,
  };
}

export const DEFAULT_HUB_TIMEOUT_MS = 30_000;
export const MIN_HUB_TIMEOUT_MS = 5_000;
export const MAX_HUB_TIMEOUT_MS = 600_000;

/**
 * Per-request Hub REST timeout.
 *
 * The 1000-changeset scale needs a longer bound: the Hub caps a listing page
 * at 100 rows and this local stack has been observed at 20-30+s per page, so
 * the default 30 s client timeout aborts a valid resolve. Operators must opt
 * in explicitly; nothing silently extends a hung request.
 */
export function resolveHubTimeoutMs(env = process.env) {
  const raw = env.BENCH_HUB_TIMEOUT_MS;
  if (raw === undefined || raw.trim() === '') return DEFAULT_HUB_TIMEOUT_MS;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < MIN_HUB_TIMEOUT_MS || value > MAX_HUB_TIMEOUT_MS) {
    throw new BenchError(
      'ARG_INVALID',
      `BENCH_HUB_TIMEOUT_MS must be an integer between ${MIN_HUB_TIMEOUT_MS} and ${MAX_HUB_TIMEOUT_MS} (got "${raw}")`,
    );
  }
  return value;
}

/** Resolve Azure Blob endpoint overrides used by presigned URLs and CloudSqlite. */
export function resolveAzureOverrides() {
  return {
    endpoint: readEnv('AZURE_BLOB_ENDPOINT') ?? readEnv('AZURE_BLOB_PUBLIC_ENDPOINT'),
    publicHost: readEnv('AZURE_BLOB_PUBLIC_HOST') ?? readEnv('BENCH_AZURE_BLOB_PUBLIC_HOST'),
    blobBaseUri: readEnv('IMJS_AZURE_BLOB_BASE_URI'),
  };
}

function git(repoRoot, args) {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).trim();
  } catch {
    return undefined;
  }
}

/** Provenance block recorded in every report. */
export function collectGitInfo(repoRoot = resolveRepoRoot()) {
  const status = git(repoRoot, ['status', '--porcelain', '--untracked-files=normal']);
  return {
    commit: git(repoRoot, ['rev-parse', 'HEAD']) ?? null,
    branch: git(repoRoot, ['branch', '--show-current']) || null,
    tag: git(repoRoot, ['describe', '--tags', '--abbrev=0']) ?? null,
    describe: git(repoRoot, ['describe', '--tags', '--always', '--dirty']) ?? null,
    dirty: status !== undefined && status !== '',
    statusEntryCount: status === undefined ? null : status.split(/\r?\n/).filter(Boolean).length,
  };
}

export function collectEnvironment({ repoRoot = resolveRepoRoot(), hubUrl, packageDir } = {}) {
  const cpus = os.cpus();
  return {
    collectedAt: new Date().toISOString(),
    node: process.version,
    nodeVersions: {
      node: process.versions.node,
      v8: process.versions.v8,
      modules: process.versions.modules,
    },
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    cpuModel: cpus[0]?.model ?? null,
    cpuCount: cpus.length,
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    repo: collectGitInfo(repoRoot),
    hubUrl: hubUrl ?? null,
    nativePackageDir: packageDir ?? null,
  };
}
