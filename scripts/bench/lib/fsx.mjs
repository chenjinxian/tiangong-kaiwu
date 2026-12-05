/** Filesystem and hashing helpers shared by the benchmark CLIs. */

import { createHash } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BenchError } from './errors.mjs';

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function readJsonFile(file, { label = 'JSON file' } = {}) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    throw new BenchError('FILE_READ_FAILED', `cannot read ${label} ${file}: ${error.message}`, {
      cause: error,
    });
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new BenchError('JSON_INVALID', `${label} is not valid JSON: ${file}`, { cause: error });
  }
}

/** Atomic-ish JSON write (temp file in the same directory, then rename). */
export function writeJsonFile(file, value) {
  const dir = path.dirname(file);
  ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  renameSync(tmp, file);
  return file;
}

export function makeTempDir(prefix = 'tk-bench-') {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

export function removeDirSafe(dir) {
  if (!dir) return;
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Best effort: never delete outside the caller-provided temp/cache root.
  }
}

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function fileSize(file) {
  return statSync(file).size;
}

export function assertFileExists(file, label = 'file') {
  if (!existsSync(file) || !statSync(file).isFile()) {
    throw new BenchError('FILE_NOT_FOUND', `${label} not found: ${file}`);
  }
  return file;
}

/** Resolve a manifest-relative path and refuse directory traversal. */
export function resolveInside(root, relative, { label = 'path' } = {}) {
  const base = path.resolve(root);
  const target = path.resolve(base, relative);
  const normalizedBase = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  if (target !== base && !target.startsWith(normalizedBase)) {
    throw new BenchError('PATH_OUTSIDE_ROOT', `${label} escapes the fixture root: ${relative}`);
  }
  return target;
}

export function toPosixPath(value) {
  return value.split(path.sep).join('/');
}
