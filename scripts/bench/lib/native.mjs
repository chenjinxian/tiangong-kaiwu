/**
 * Optional native driver for the cold-open benchmark.
 *
 * The harness does not add npm dependencies. It loads the official iTwin
 * packages that the fetched backend artifacts (dist-backend/modeling-server)
 * or a private modeling-server checkout already contain. If those packages or
 * the native addon are missing, every native phase fails closed with
 * NATIVE_RUNTIME_UNAVAILABLE; nothing is synthesized from metadata.
 *
 * Two operations are exposed:
 *   - generateChangesets: creates real, sealed changesets through
 *     BriefcaseDb + HubAccess (no fake files, no direct Hub changeset rows).
 *   - runColdOpen: downloads baseline/checkpoint, applies remaining
 *     changesets in-process, opens read-only, and probes first tree/bodies.
 */

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { BenchError } from './errors.mjs';

const REQUIRED_MODULES = [
  '@itwin/core-backend',
  '@itwin/core-common',
  '@itwin/core-bentley',
  '@itwin/core-geometry',
  '@itwin/imodels-access-backend',
  '@itwin/imodels-client-authoring',
  '@itwin/object-storage-azure',
];

/**
 * Resolve the optional native runtime without starting IModelHost.
 * @returns {{available: boolean, packageDir: string|null, runtime?: object, versions?: object, blocker?: object}}
 */
export function resolveNativeRuntime(packageDir) {
  if (!packageDir) {
    return unavailable(null, 'no --package-dir was provided');
  }
  let requireFromPackage;
  try {
    requireFromPackage = createRequire(path.join(path.resolve(packageDir), 'package.json'));
  } catch (error) {
    return unavailable(packageDir, `cannot create a module resolver: ${error.message}`);
  }

  const missing = [];
  const loaded = {};
  for (const name of REQUIRED_MODULES) {
    try {
      loaded[name] = requireFromPackage(name);
    } catch (error) {
      missing.push(`${name}: ${error.message}`);
    }
  }
  let nativeVersion;
  try {
    nativeVersion = requireFromPackage('@bentley/imodeljs-native/package.json').version;
  } catch (error) {
    missing.push(`@bentley/imodeljs-native: ${error.message}`);
  }

  if (missing.length > 0) {
    return unavailable(packageDir, 'required native packages could not be resolved', { missing });
  }

  const coreBackend = loaded['@itwin/core-backend'];
  const missingApi = ['IModelHost', 'BriefcaseDb', 'BriefcaseManager', 'EditTxn', 'SnapshotDb'].filter(
    (name) => typeof coreBackend?.[name] === 'undefined',
  );
  if (missingApi.length > 0) {
    return unavailable(packageDir, 'core-backend is missing required APIs', { missingApi });
  }

  const runtime = {
    coreBackend,
    coreCommon: loaded['@itwin/core-common'],
    coreBentley: loaded['@itwin/core-bentley'],
    coreGeometry: loaded['@itwin/core-geometry'],
    BackendIModelsAccess: loaded['@itwin/imodels-access-backend'].BackendIModelsAccess,
    IModelsClient: loaded['@itwin/imodels-client-authoring'].IModelsClient,
    objectStorageAzure: loaded['@itwin/object-storage-azure'],
    requireFromPackage,
  };
  const versions = {
    coreBackend: safePackageVersion(requireFromPackage, '@itwin/core-backend'),
    coreCommon: safePackageVersion(requireFromPackage, '@itwin/core-common'),
    imodelsAccessBackend: safePackageVersion(requireFromPackage, '@itwin/imodels-access-backend'),
    imodelsClientAuthoring: safePackageVersion(requireFromPackage, '@itwin/imodels-client-authoring'),
    imodeljsNative: nativeVersion,
  };
  return { available: true, packageDir: path.resolve(packageDir), runtime, versions };
}

function unavailable(packageDir, reason, details) {
  return {
    available: false,
    packageDir: packageDir ?? null,
    blocker: {
      code: 'NATIVE_RUNTIME_UNAVAILABLE',
      message:
        `native benchmark runtime unavailable: ${reason}. ` +
        'Run scripts/fetch-backend.ps1 (or pass --package-dir to a modeling-server checkout with native deps).',
      blocker: true,
      ...(details === undefined ? {} : { details }),
    },
  };
}

function safePackageVersion(requireFromPackage, name) {
  try {
    return requireFromPackage(`${name}/package.json`).version;
  } catch {
    return undefined;
  }
}

/** AuthorizationClient backed by the local Hub email/password login. */
class HubAuthClient {
  constructor({ loginUrl, email, password, staticToken, refreshSkewMs = 60_000 }) {
    this.loginUrl = loginUrl;
    this.email = email;
    this.password = password;
    this.staticToken = staticToken ? String(staticToken).replace(/^Bearer\s+/i, '') : null;
    this.refreshSkewMs = refreshSkewMs;
    this.token = null;
    this.expiresAt = 0;
  }

  async getAccessToken() {
    if (this.staticToken) return `Bearer ${this.staticToken}`;
    if (!this.token || Date.now() > this.expiresAt - this.refreshSkewMs) await this.login();
    return `Bearer ${this.token}`;
  }

  async login() {
    if (!this.email || !this.password) {
      throw new BenchError('AUTH_CREDENTIALS_MISSING', 'no static token and no email/password for Hub login');
    }
    let response;
    try {
      response = await fetch(this.loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.email, password: this.password }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new BenchError('HUB_AUTH_FAILED', `Hub login failed: ${this.loginUrl}`, { cause: error });
    }
    if (!response.ok) {
      throw new BenchError('HUB_AUTH_FAILED', `Hub login returned HTTP ${response.status}`);
    }
    const body = await response.json();
    if (typeof body?.token !== 'string' || body.token === '') {
      throw new BenchError('HUB_AUTH_FAILED', 'Hub login response is missing token');
    }
    this.token = body.token;
    const expires = Number(body.tokenExpires);
    this.expiresAt = Number.isFinite(expires) && expires > Date.now() ? expires : Date.now() + 50 * 60_000;
  }
}

function normalizePublicHost(publicHost) {
  return String(publicHost).replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '').replace(/\/+$/, '');
}

/** Rewrite only the Hub's storage host to a host-reachable one; SAS is host-free. */
function rewritePresignedHost(url, endpoint, publicHost) {
  if (!endpoint || !publicHost || typeof url !== 'string' || url === '') return url;
  let parsed;
  let endpointHost;
  try {
    parsed = new URL(url);
    endpointHost = new URL(endpoint).host;
  } catch {
    return url;
  }
  const replacement = normalizePublicHost(publicHost);
  if (!replacement || parsed.host !== endpointHost) return url;
  parsed.host = replacement;
  return parsed.toString();
}

function rewriteInput(input, endpoint, publicHost) {
  if (input === null || typeof input !== 'object' || typeof input.url !== 'string') return input;
  const url = rewritePresignedHost(input.url, endpoint, publicHost);
  return url === input.url ? input : { ...input, url };
}

function makeHostRewritingStorage(runtime, { endpoint, publicHost }) {
  const { AzureClientStorage, BlockBlobClientWrapperFactory } = runtime.objectStorageAzure;
  class HostRewritingStorage extends AzureClientStorage {
    constructor() {
      super(new BlockBlobClientWrapperFactory());
    }
    async upload(input) {
      return super.upload(rewriteInput(input, endpoint, publicHost));
    }
    async download(input) {
      return super.download(rewriteInput(input, endpoint, publicHost));
    }
  }
  return new HostRewritingStorage();
}

function deriveBlobBaseUri(endpoint, publicHost) {
  if (!endpoint || !publicHost) return undefined;
  try {
    const source = new URL(endpoint);
    const target = new URL(source.toString());
    target.host = normalizePublicHost(publicHost);
    return target.toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

/**
 * Start IModelHost with Hub access. One host per process; callers must shut
 * it down in a finally block.
 */
export async function startNativeHost(runtime, {
  hubUrl,
  apiKey,
  email,
  password,
  token,
  cacheDir,
  azureEndpoint,
  azurePublicHost,
}) {
  const { IModelHost } = runtime.coreBackend;
  const { IModelsClient } = runtime;
  const { BackendIModelsAccess } = runtime;
  const auth = new HubAuthClient({
    loginUrl: `${hubUrl}/auth/email/login`,
    email,
    password,
    staticToken: token,
  });
  // Header factories are synchronous; the API key is the local stack's
  // service-agent channel (same semantics as the modeling-server).
  const headers = apiKey ? { 'X-API-Key': String(apiKey) } : undefined;
  const cloudStorage = makeHostRewritingStorage(runtime, {
    endpoint: azureEndpoint,
    publicHost: azurePublicHost,
  });
  const iModelsClient = new IModelsClient({
    api: { baseUrl: `${hubUrl}/imodels` },
    cloudStorage,
    ...(headers ? { headers } : {}),
  });
  const hubAccess = new BackendIModelsAccess(iModelsClient);

  const derivedBaseUri = deriveBlobBaseUri(azureEndpoint, azurePublicHost);
  if (derivedBaseUri) process.env.IMJS_AZURE_BLOB_BASE_URI = derivedBaseUri;
  mkdirSync(cacheDir, { recursive: true });

  try {
    await IModelHost.startup({
      hubAccess,
      authorizationClient: auth,
      cacheDir,
      profileName: `tk-bench-${process.pid}-${randomUUID()}`,
    });
  } catch (error) {
    throw new BenchError('NATIVE_HOST_START_FAILED', `IModelHost.startup failed: ${error.message}`, {
      cause: error,
    });
  }
  return { auth, hubAccess };
}

export async function shutdownNativeHost(runtime) {
  try {
    await runtime.coreBackend.IModelHost.shutdown();
  } catch {
    // Best effort; the process is exiting anyway.
  }
}

function queryCount(db, ecsql) {
  return db.withPreparedStatement(ecsql, (statement) => {
    if (!statement.step()) return 0;
    return Number(statement.getValue(0).getInteger());
  });
}

function queryFirstId(db, ecsql) {
  return db.withPreparedStatement(ecsql, (statement) => {
    if (!statement.step()) return undefined;
    return statement.getValue(0).getId();
  });
}

function ensureSpatialInfrastructure(db, runtime) {
  const { coreBackend, coreCommon } = runtime;
  const { DefinitionModel, SpatialCategory, PhysicalModel } = coreBackend;
  const { SubCategoryAppearance, ColorDef, IModel } = coreCommon;

  let definitionModelId = queryFirstId(db, 'SELECT ECInstanceId FROM bis.DefinitionModel LIMIT 1');
  let categoryId = queryFirstId(db, 'SELECT ECInstanceId FROM bis.SpatialCategory LIMIT 1');
  let physicalModelId = queryFirstId(db, 'SELECT ECInstanceId FROM bis.PhysicalModel LIMIT 1');
  let created = false;
  if (!definitionModelId) {
    definitionModelId = DefinitionModel.insert(db, IModel.rootSubjectId, 'Bench Definitions');
    created = true;
  }
  if (!categoryId) {
    categoryId = SpatialCategory.insert(
      db,
      definitionModelId,
      'Bench Category',
      new SubCategoryAppearance({ color: ColorDef.from(154, 154, 158).tbgr }),
    );
    created = true;
  }
  if (!physicalModelId) {
    physicalModelId = PhysicalModel.insert(db, IModel.rootSubjectId, 'Bench Bodies');
    created = true;
  }
  return { definitionModelId, categoryId, physicalModelId, created };
}

/**
 * Make the downloaded file a local, lock-free unassigned briefcase.
 * This mirrors the checkpoint worker's quiesce step: it changes local file
 * metadata only and never writes to the Hub.
 */
function prepareLocalBriefcase(runtime, fileName) {
  const { IModelDb } = runtime.coreBackend;
  const { BriefcaseLocalValue } = runtime.coreBackend;
  const { OpenMode } = runtime.coreBentley;
  const { BriefcaseIdValue } = runtime.coreCommon;
  const nativeDb = IModelDb.openDgnDb({ path: fileName }, OpenMode.ReadWrite);
  try {
    nativeDb.resetBriefcaseId(BriefcaseIdValue.Unassigned);
    nativeDb.saveLocalValue(BriefcaseLocalValue.NoLocking, 'true');
    nativeDb.saveChanges();
  } finally {
    nativeDb.closeFile();
  }
}

function insertBenchBox(db, runtime, { categoryId, physicalModelId, ordinal }) {
  const { EditTxn } = runtime.coreBackend;
  const { ElementGeometry, Code } = runtime.coreCommon;
  const { Box, Point3d, Vector3d } = runtime.coreGeometry;
  const size = 1;
  const x = (ordinal % 50) * 4;
  const y = Math.floor(ordinal / 50) * 4;
  const origin = Point3d.create(x, y, 0);
  const builder = new ElementGeometry.Builder();
  const box = Box.createDgnBox(
    origin,
    Vector3d.unitX(),
    Vector3d.unitY(),
    Point3d.create(x, y, size),
    size,
    size,
    size,
    size,
    true,
  );
  if (!box) throw new BenchError('NATIVE_PREPARE_FAILED', 'Box.createDgnBox returned undefined');
  builder.appendGeometryQuery(box);

  const description = `bench: box ${ordinal}`;
  const txn = new EditTxn(db, description);
  txn.start();
  try {
    const elementId = txn.insertElement({
      classFullName: 'Generic:PhysicalObject',
      model: physicalModelId,
      category: categoryId,
      code: Code.createEmpty(),
      placement: { origin: Point3d.create(0, 0, 0), angles: {} },
      elementGeometryBuilderParams: { entryArray: builder.entries },
    });
    txn.end('save', description);
    return elementId;
  } catch (error) {
    if (txn.isActive) txn.end('abandon');
    throw error;
  }
}

/**
 * Generate real changesets until the head index reaches `count`.
 * Requires an initialized iModel with a generated baseline.
 */
export async function generateChangesets(runtime, {
  iTwinId,
  iModelId,
  count,
  cacheDir,
  maxMinutes = 60,
  progress,
  log = () => {},
  asOfChangesetId,
}) {
  const { BriefcaseManager, BriefcaseDb } = runtime.coreBackend;
  const { IModelVersion } = runtime.coreCommon;
  const deadline = Date.now() + maxMinutes * 60_000;
  let briefcaseId;
  let db;
  const fileName = path.join(cacheDir, 'prepare.bim');
  let started = 0;
  try {
    log(`acquiring briefcase id for ${iModelId}`);
    briefcaseId = await BriefcaseManager.acquireNewBriefcaseId({ iModelId });
    if (!Number.isInteger(briefcaseId) || briefcaseId < 2) {
      await BriefcaseManager.releaseBriefcase(await runtime.coreBackend.IModelHost.getAccessToken(), {
        iModelId,
        briefcaseId,
      }).catch(() => undefined);
      throw new BenchError('NATIVE_PREPARE_FAILED', `Hub returned invalid briefcase id ${briefcaseId}`);
    }
    log(`downloading writable briefcase ${briefcaseId}`);
    // Always use an explicit immutable version. The implicit "latest" path on
    // an empty (baseline-only) chain was observed to stall after the
    // checkpoint bytes were downloaded; IModelVersion.first() is unambiguous.
    const asOf = asOfChangesetId
      ? IModelVersion.asOfChangeSet(asOfChangesetId).toJSON()
      : IModelVersion.first().toJSON();
    const props = await BriefcaseManager.downloadBriefcase({ iTwinId, iModelId, briefcaseId, fileName, asOf });
    log(`opening ${props.fileName}`);
    db = await BriefcaseDb.open({ fileName: props.fileName });
    started = db.changeset?.index ?? 0;
    log(`briefcase opened at changeset ${started}`);
    if (started > count) {
      throw new BenchError(
        'NATIVE_PREPARE_FAILED',
        `iModel already has ${started} changesets, more than requested ${count}`,
      );
    }
    if (started === count) {
      return {
        startingIndex: started,
        headIndex: db.changeset.index,
        headId: db.changeset.id,
        generated: 0,
      };
    }

    log('ensuring spatial infrastructure');
    const infra = ensureSpatialInfrastructure(db, runtime);
    if (infra.created) {
      if (db.changeset?.index >= count) {
        throw new BenchError(
          'NATIVE_PREPARE_FAILED',
          'creating benchmark spatial infrastructure would exceed the requested changeset count',
        );
      }
      log('saving spatial infrastructure changeset');
      db.saveChanges('bench: spatial infrastructure');
      log('pushing spatial infrastructure changeset');
      await db.pushChanges({ description: 'bench: spatial infrastructure' });
      log(`infrastructure pushed at changeset ${db.changeset.index}`);
      if (progress) progress({ headIndex: db.changeset.index, headId: db.changeset.id, phase: 'infrastructure' });
    }

    let ordinal = 0;
    while ((db.changeset?.index ?? 0) < count) {
      if (Date.now() > deadline) {
        throw new BenchError(
          'PREPARE_TIME_BUDGET_EXCEEDED',
          `stopped at changeset ${db.changeset?.index ?? 0}/${count} after ${maxMinutes} minutes`,
          { details: { head: db.changeset ?? null } },
        );
      }
      ordinal += 1;
      if (ordinal === 1) log('inserting first box');
      insertBenchBox(db, runtime, {
        categoryId: infra.categoryId,
        physicalModelId: infra.physicalModelId,
        ordinal,
      });
      if (ordinal === 1) log('pushing first box changeset');
      await db.pushChanges({ description: `bench: change ${db.changeset?.index ?? ordinal}` });
      if (ordinal === 1) log(`first box pushed at changeset ${db.changeset.index}`);
      if (progress) {
        progress({
          headIndex: db.changeset.index,
          headId: db.changeset.id,
          phase: 'changeset',
          generated: db.changeset.index - started,
        });
      }
    }
    if (!db.changeset?.id) {
      throw new BenchError('NATIVE_PREPARE_FAILED', 'final briefcase has no changeset id');
    }
    return {
      startingIndex: started,
      headIndex: db.changeset.index,
      headId: db.changeset.id,
      generated: db.changeset.index - started,
    };
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore close errors; the temp file is discarded with the cache dir
      }
    }
    if (briefcaseId !== undefined) {
      try {
        await BriefcaseManager.releaseBriefcase(await runtime.coreBackend.IModelHost.getAccessToken(), {
          iModelId,
          briefcaseId,
        });
      } catch {
        // Best effort; Hub will reclaim the briefcase on its own schedule.
      }
    }
  }
}

function probeFirstTree(db) {
  try {
    return { supported: true, count: queryCount(db, 'SELECT COUNT(*) AS n FROM bis.DefinitionPartition'), query: 'bis.DefinitionPartition' };
  } catch (primaryError) {
    try {
      return {
        supported: true,
        count: queryCount(db, 'SELECT COUNT(*) AS n FROM bis.Element'),
        query: 'bis.Element',
        fallbackReason: primaryError.message,
      };
    } catch (fallbackError) {
      return { supported: false, error: fallbackError.message };
    }
  }
}

function probeFirstBodies(db) {
  try {
    return { supported: true, count: queryCount(db, 'SELECT COUNT(*) AS n FROM bis.GeometricElement3d'), query: 'bis.GeometricElement3d' };
  } catch (error) {
    return { supported: false, error: error.message };
  }
}

function probeFirstSketch(db) {
  try {
    if (!db.containsClass('LubanCAD.Sketch')) {
      return {
        supported: false,
        reason: 'LubanCAD.Sketch schema is not present in this fixture; sketch latency is not measured',
      };
    }
    return { supported: true, count: queryCount(db, 'SELECT COUNT(*) AS n FROM LubanCAD.Sketch'), query: 'LubanCAD.Sketch' };
  } catch (error) {
    return { supported: false, error: error.message };
  }
}

function measure(metrics, name, action) {
  const started = performance.now();
  try {
    return action();
  } finally {
    metrics[name] = performance.now() - started;
  }
}

async function measureAsync(metrics, name, action) {
  const started = performance.now();
  try {
    return await action();
  } finally {
    metrics[name] = performance.now() - started;
  }
}

/**
 * Record a probe metric only when the probe is actually supported. An
 * unsupported probe (e.g. no LubanCAD.Sketch schema) must not contribute a
 * fake latency number to the report.
 */
function probeWithOptionalMetric(metrics, name, action) {
  const started = performance.now();
  const result = action();
  const elapsed = performance.now() - started;
  if (result?.supported === true) metrics[name] = elapsed;
  else if (result && typeof result === 'object') result.elapsedMs = elapsed;
  return result;
}

/**
 * One cold-open sample. The caller starts a fresh IModelHost and cache root,
 * then calls this function exactly once.
 */
export async function runColdOpen(runtime, {
  arm,
  iTwinId,
  iModelId,
  target,
  checkpoint,
  cacheDir,
  probes = true,
  reuseDownloadedFile = false,
}) {
  const { BriefcaseDb, BriefcaseManager } = runtime.coreBackend;
  const { IModelVersion } = runtime.coreCommon;
  const metrics = {};
  const details = {
    arm,
    downloadSource: arm === 'checkpoint' ? 'checkpoint' : 'baseline',
    appliedChangesets: 0,
    checkpointFileSize: null,
    probes: {},
    timings: {},
  };
  const fileName = path.join(cacheDir, 'cold.bim');
  let db;
  try {
    if (reuseDownloadedFile && existsSync(fileName)) {
      metrics['native.download.ms'] = 0;
      details.downloadSource = 'local-cache';
      details.checkpointFileSize = statSync(fileName).size;
    } else if (arm === 'checkpoint') {
      if (!checkpoint?.id || !Number.isInteger(checkpoint.index)) {
        throw new BenchError('CHECKPOINT_ARM_UNAVAILABLE', 'checkpoint arm requires a successful checkpoint id/index');
      }
      const props = await measureAsync(metrics, 'native.download.ms', () =>
        BriefcaseManager.downloadBriefcase({
          iTwinId,
          iModelId,
          briefcaseId: 0,
          fileName,
          asOf: IModelVersion.asOfChangeSet(checkpoint.id).toJSON(),
        }),
      );
      if (props.changeset?.id !== checkpoint.id || props.changeset?.index !== checkpoint.index) {
        throw new BenchError(
          'NATIVE_TARGET_MISMATCH',
          `downloaded checkpoint is ${props.changeset?.id ?? 'none'}@${props.changeset?.index ?? 'n/a'}, expected ${checkpoint.id}@${checkpoint.index}`,
        );
      }
      details.checkpointFileSize = Number.isFinite(props.fileSize) ? props.fileSize : null;
      prepareLocalBriefcase(runtime, fileName);
    } else {
      const props = await measureAsync(metrics, 'native.download.ms', () =>
        BriefcaseManager.downloadBriefcase({
          iTwinId,
          iModelId,
          briefcaseId: 0,
          fileName,
          asOf: IModelVersion.first().toJSON(),
        }),
      );
      const index = props.changeset?.index ?? 0;
      if (index !== 0) {
        throw new BenchError('NATIVE_TARGET_MISMATCH', `baseline download is at index ${index}, expected 0`);
      }
      details.checkpointFileSize = Number.isFinite(props.fileSize) ? props.fileSize : null;
      prepareLocalBriefcase(runtime, fileName);
    }

    db = await measureAsync(metrics, 'native.openWritable.ms', () => BriefcaseDb.open({ fileName }));
    const before = db.changeset ?? { id: '', index: 0 };
    if (before.index < target.index) {
      details.appliedChangesets = target.index - before.index;
      await measureAsync(metrics, 'native.pullApply.ms', () => db.pullChanges({ toIndex: target.index }));
    } else {
      metrics['native.pullApply.ms'] = 0;
    }
    if (db.changeset?.id !== target.id || db.changeset?.index !== target.index) {
      throw new BenchError(
        'NATIVE_TARGET_MISMATCH',
        `briefcase ended at ${db.changeset?.id ?? 'none'}@${db.changeset?.index ?? 'n/a'}, expected ${target.id}@${target.index}`,
      );
    }
    details.target = { id: db.changeset.id, index: db.changeset.index };
    db.close();
    db = undefined;

    const readonlyDb = await measureAsync(metrics, 'native.openReadonly.ms', () =>
      BriefcaseDb.open({ fileName, readonly: true }),
    );
    try {
      if (readonlyDb.changeset?.id !== target.id || readonlyDb.changeset?.index !== target.index) {
        throw new BenchError(
          'NATIVE_TARGET_MISMATCH',
          `read-only open ended at ${readonlyDb.changeset?.id ?? 'none'}@${readonlyDb.changeset?.index ?? 'n/a'}`,
        );
      }
      if (probes) {
        details.probes.tree = probeWithOptionalMetric(metrics, 'native.firstTree.ms', () => probeFirstTree(readonlyDb));
        details.probes.bodies = probeWithOptionalMetric(metrics, 'native.firstBodies.ms', () => probeFirstBodies(readonlyDb));
        details.probes.sketch = probeWithOptionalMetric(metrics, 'native.firstSketch.ms', () => probeFirstSketch(readonlyDb));
      }
    } finally {
      await measureAsync(metrics, 'native.close.ms', () => {
        readonlyDb.close();
      });
    }

    metrics['native.changesetsApplied'] = details.appliedChangesets;
    return {
      ok: true,
      metrics,
      details,
    };
  } catch (error) {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
    if (error instanceof BenchError) throw error;
    throw new BenchError('NATIVE_COLD_OPEN_FAILED', `cold open failed: ${error.message}`, { cause: error });
  }
}
