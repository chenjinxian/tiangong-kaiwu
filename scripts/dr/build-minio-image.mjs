#!/usr/bin/env node
/**
 * Build a local drill-only MinIO image from the pinned official release binary.
 *
 * Why this exists: some hosts run Docker behind registry mirrors that do not
 * serve quay.io/minio/minio. Downloading the official GitHub release binary
 * and building a thin local image keeps the real-store drill repeatable
 * without committing a binary or relaxing the pin.
 *
 * Safety properties:
 *   - release is pinned; architecture must be linux amd64/arm64;
 *   - the binary SHA-256 is checked against both the embedded pin and the
 *     release's .sha256sum asset;
 *   - the binary is cached under <repo>/.drill (gitignored), never committed;
 *   - the image is tagged `tiangong-kaiwu-drill-minio:<release>`;
 *   - no credentials are used or embedded.
 *
 * The image is DRILL-ONLY. It is a single-node MinIO server, not a production
 * data-plane image, and the script makes no availability/HA claim.
 *
 * Usage:
 *   node scripts/dr/build-minio-image.mjs
 *   node scripts/dr/build-minio-image.mjs --force
 *   node scripts/dr/pitr-drill.mjs run --object-store minio \
 *     --minio-image tiangong-kaiwu-drill-minio:RELEASE.2025-04-22T22-12-26Z \
 *     --confirm-project tiangong-kaiwu-drill-pitr --ack-real-object-store
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MINIO_BINARY_BASE_URL,
  MINIO_BINARY_SHA256,
  MINIO_LOCAL_IMAGE,
  MINIO_RELEASE,
} from './pitr-core.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const CACHE_ROOT = join(REPO_ROOT, '.drill', 'minio-image-cache');
const DRILL_ROOT = join(REPO_ROOT, '.drill');
const ALPINE_IMAGE = 'alpine:3.20';

const EXIT = Object.freeze({ OK: 0, FAILED: 1, USAGE: 2 });

function usage() {
  console.log(`Usage: node scripts/dr/build-minio-image.mjs [options]

Builds ${MINIO_LOCAL_IMAGE} from the pinned official MinIO release binary.

Options:
  --image <ref>    image tag (default ${MINIO_LOCAL_IMAGE})
  --force          redownload/reverify and rebuild
  --help           show this help

The binary is cached under <repo>/.drill/minio-image-cache and is never
committed. This is a drill-only single-node image, not production DR.`);
}

function parseArgs(argv) {
  const options = { image: MINIO_LOCAL_IMAGE, force: false };
  const args = [...argv];
  while (args.length > 0) {
    const token = args.shift();
    if (token === '--help' || token === '-h') {
      options.help = true;
      continue;
    }
    if (token === '--force') {
      options.force = true;
      continue;
    }
    if (token === '--image') {
      const value = args.shift();
      if (!value) throw new Error('--image requires a value');
      options.image = value;
      continue;
    }
    if (token.startsWith('--image=')) {
      options.image = token.slice('--image='.length);
      continue;
    }
    throw new Error(`unknown argument '${token}'`);
  }
  return options;
}

function archName() {
  if (process.arch === 'x64') return 'amd64';
  if (process.arch === 'arm64') return 'arm64';
  throw new Error(`unsupported architecture '${process.arch}'; expected x64 or arm64`);
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function run(command, args, { timeoutMs = 600000 } = {}) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    status: result.error && result.status === null ? -1 : result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error ?? null,
  };
}

function mustRun(command, args, what, options) {
  const result = run(command, args, options);
  if (result.status !== 0) {
    const detail = String(result.stderr || result.stdout || result.error || '').trim();
    throw new Error(`${what} failed (exit ${result.status}): ${detail}`);
  }
  return result;
}

function imageExists(image) {
  return run('docker', ['image', 'inspect', image]).status === 0;
}

function imageLabel(image, name) {
  const result = run('docker', ['image', 'inspect', '--format', `{{index .Config.Labels "${name}"}}`, image]);
  return result.status === 0 ? String(result.stdout).trim() : '';
}

function imageId(image) {
  const result = run('docker', ['image', 'inspect', '--format', '{{.Id}}', image]);
  return result.status === 0 ? String(result.stdout).trim() : null;
}

async function download(url, what, { timeoutMs = 30 * 60 * 1000, attempts = 3 } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolveSleep) => setTimeout(resolveSleep, 2000 * attempt));
      }
    }
  }
  throw new Error(`${what} download failed after ${attempts} attempts: ${String(lastError?.message ?? lastError)} (${url})`);
}

async function obtainBinary({ arch, force }) {
  const expected = MINIO_BINARY_SHA256[arch];
  if (!expected) {
    throw new Error(`no pinned MinIO binary SHA-256 for architecture '${arch}'`);
  }
  const cacheDir = join(CACHE_ROOT, `${MINIO_RELEASE}-${arch}`);
  const binaryPath = join(cacheDir, 'minio');
  const checksumPath = join(cacheDir, 'minio.sha256sum');
  const binaryName = `minio.linux-${arch}.${MINIO_RELEASE}`;
  const binaryUrl = `${MINIO_BINARY_BASE_URL}/${binaryName}`;
  const checksumUrl = `${binaryUrl}.sha256sum`;

  mkdirSync(cacheDir, { recursive: true });

  if (force) {
    rmSync(binaryPath, { force: true });
    rmSync(checksumPath, { force: true });
  }

  let checksumText = null;
  if (existsSync(checksumPath)) {
    checksumText = readFileSync(checksumPath, 'utf8');
  } else {
    const checksumBytes = await download(checksumUrl, 'MinIO .sha256sum', { timeoutMs: 60000 });
    checksumText = checksumBytes.toString('utf8');
    writeFileSync(checksumPath, checksumText);
  }
  const published = String(checksumText).trim().split(/\s+/)[0].toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(published)) {
    throw new Error(`release .sha256sum did not contain a SHA-256: ${JSON.stringify(checksumText.slice(0, 120))}`);
  }
  if (published !== expected) {
    throw new Error(
      `release checksum ${published} does not match the pinned ${expected}; refusing to build`,
    );
  }

  let downloaded = false;
  if (existsSync(binaryPath)) {
    const cached = sha256(readFileSync(binaryPath));
    if (cached !== expected) {
      throw new Error(
        `cached binary SHA-256 ${cached} does not match pinned ${expected}; ` +
        're-run with --force to redownload',
      );
    }
  } else {
    const bytes = await download(binaryUrl, 'MinIO binary');
    const digest = sha256(bytes);
    if (digest !== expected) {
      throw new Error(`downloaded binary SHA-256 ${digest} does not match pinned ${expected}; refusing to build`);
    }
    const temp = `${binaryPath}.tmp-${process.pid}`;
    writeFileSync(temp, bytes);
    copyFileSync(temp, binaryPath);
    rmSync(temp, { force: true });
    downloaded = true;
  }

  return {
    arch,
    release: MINIO_RELEASE,
    binaryPath,
    binaryUrl,
    checksumUrl,
    sha256: expected,
    bytes: statSync(binaryPath).size,
    downloaded,
  };
}

function dockerfileText(binarySha) {
  return `FROM ${ALPINE_IMAGE}
RUN addgroup -S -g 1000 minio && adduser -S -u 1000 -G minio minio
COPY minio /usr/local/bin/minio
RUN chown minio:minio /usr/local/bin/minio && mkdir -p /data && chown minio:minio /data
USER minio
EXPOSE 9000 9001
LABEL org.opencontainers.image.title="tiangong-kaiwu drill-only MinIO"
LABEL org.opencontainers.image.version="${MINIO_RELEASE}"
LABEL drill.minio.binary.sha256="${binarySha}"
ENTRYPOINT ["/usr/local/bin/minio"]
CMD ["server", "/data"]
`;
}

function buildImage({ image, binary, force }) {
  if (!force && imageExists(image) &&
    imageLabel(image, 'drill.minio.binary.sha256') === binary.sha256) {
    return { built: false, imageId: imageId(image) };
  }
  const contextDir = join(CACHE_ROOT, `build-context-${process.pid}`);
  rmSync(contextDir, { recursive: true, force: true });
  mkdirSync(contextDir, { recursive: true });
  try {
    copyFileSync(binary.binaryPath, join(contextDir, 'minio'));
    writeFileSync(join(contextDir, 'Dockerfile'), dockerfileText(binary.sha256));
    mustRun('docker', [
      'build',
      '--label', `drill.minio.release=${MINIO_RELEASE}`,
      '--label', `drill.minio.binary.sha256=${binary.sha256}`,
      '--label', 'drill.minio.scope=local-only',
      '-t', image,
      contextDir,
    ], 'docker build', { timeoutMs: 900000 });
  } finally {
    rmSync(contextDir, { recursive: true, force: true });
  }
  return { built: true, imageId: imageId(image) };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return EXIT.OK;
  }
  if (!/^\S+:\S+$/.test(options.image)) {
    throw new Error(`invalid image reference '${options.image}'; expected <repository>:<tag>`);
  }
  const dockerVersion = run('docker', ['version', '--format', '{{.Server.Version}}']);
  if (dockerVersion.status !== 0) {
    throw new Error(`Docker daemon is not reachable: ${String(dockerVersion.stderr || dockerVersion.stdout).trim()}`);
  }
  if (run('docker', ['image', 'inspect', ALPINE_IMAGE]).status !== 0) {
    mustRun('docker', ['pull', ALPINE_IMAGE], `pull ${ALPINE_IMAGE}`, { timeoutMs: 600000 });
  }

  mkdirSync(DRILL_ROOT, { recursive: true });
  const gitignore = join(DRILL_ROOT, '.gitignore');
  if (!existsSync(gitignore)) writeFileSync(gitignore, '*\n!.gitignore\n');

  const arch = archName();
  const binary = await obtainBinary({ arch, force: options.force });
  const built = buildImage({ image: options.image, binary, force: options.force });
  if (!built.imageId) {
    throw new Error(`image '${options.image}' was built but cannot be inspected`);
  }
  if (imageLabel(options.image, 'drill.minio.binary.sha256') !== binary.sha256) {
    throw new Error('built image binary SHA-256 label does not match the pinned binary');
  }

  console.log(JSON.stringify({
    image: options.image,
    imageId: built.imageId,
    built: built.built,
    release: MINIO_RELEASE,
    arch,
    binary: {
      url: binary.binaryUrl,
      sha256: binary.sha256,
      bytes: binary.bytes,
      downloaded: binary.downloaded,
      cache: binary.binaryPath,
    },
    scope: 'local drill only; single-node MinIO; not production DR',
    next: `node scripts/dr/pitr-drill.mjs run --object-store minio --minio-image ${options.image} ` +
      '--confirm-project tiangong-kaiwu-drill-pitr --ack-real-object-store',
  }, null, 2));
  return EXIT.OK;
}

main().then((code) => {
  process.exitCode = code;
}).catch((error) => {
  console.error(`build-minio-image: ${String(error.message ?? error)}`);
  process.exitCode = EXIT.FAILED;
});
