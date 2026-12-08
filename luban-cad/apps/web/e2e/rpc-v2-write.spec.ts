/**
 * RPC v2 params-write true-stack e2e (2026-12-07).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + real isolated imodelhub + real
 *   modeling-server host process, through the page's own `/ipc` WebSocket
 *   session and `LubanFeatureRpcInterface` client. No StandaloneDb, no mocked
 *   RPC, no second WS channel.
 * - Writes go through `window.__lubanE2EApp.callFeatureRpc` (VITE_E2E_HOOKS),
 *   i.e. the exact RPC client the product UI uses. The feature dialogs/forms
 *   are NOT exercised; the build-time web write flag is asserted through the
 *   checked-in gate module and its central guard decision, not through a
 *   dialog submission.
 * - MODE=enforce: a v2 extrude `insertFeature` + v2 `updateParams` must persist
 *   one ParamsEnvelope aspect, `Feature.paramsVersion=2` with empty legacy
 *   `Feature.params`, and exactly one active `featureInstance` Naming record in
 *   the same write. Verified twice:
 *     1) direct ECSql on the open briefcase (Feature / ParamsEnvelope /
 *        NamedRecord rows) — the MS-side BIS truth, not an RPC projection;
 *     2) the v2 `getFeatureTree` projection (RPC_V2_FIELDS_MODE=enforce), which
 *        itself fails closed on dual params authority or ambiguous identity.
 *   The same two oracles are re-run after an auto-push + full reopen to prove
 *   the write is persisted in the iModel, not just held in memory.
 * - MODE=enforce additionally covers the v2 topology/body reference authority
 *   (`RPC_V2_REF_*`): wrong document token / wrong workspace / stale version
 *   pin / unknown body identity / missing bodyKey / unknown bodyId are
 *   rejected with stable codes and a before/after ECSql diff shows zero
 *   feature/envelope/identity/ledger/binding/mapping/receipt writes.
 * - MODE=enforce positive canonical-ref scenario (OD-IP-1/OD-IP-2/OD-IP-3): a
 *   v2 fillet insert carries only the legacy kernel seed (`{nodeId,entityId}`
 *   from the product `resolveEdgeRef` RPC) + transitional `bodyKey`; the
 *   running modeling-server must verify it against real native geometry,
 *   allocate exactly one `TopologyBinding` with a real OutputRevision in the
 *   same FeatureOp transaction, persist the canonical `edgeRefV2` next to the
 *   seed, accept a follow-up canonical-ref edit and keep params/binding across
 *   push + full reopen. The web central guard must allow the same seed payload
 *   (first-write seed gate). If the true stack still lacks a real bodyId or the
 *   dev-only edge enumeration hook, the test SKIPS with the exact reason — it
 *   never fabricates an identity.
 * - MODE=shadow: the same v2 declarations (including a v2 fillet carrying
 *   edgeRefV2/bodyKey) must fail with `RPC_V2_WRITE_SHADOW_ONLY` and a
 *   before/after ECSql diff must show zero feature/envelope/featureInstance
 *   writes. A legacy (v1) extrude in the same session proves the stack itself
 *   still writes normally.
 *
 * Run through `scripts/e2e-rpc-v2-write.ps1` (isolated stack only):
 *   RPC_V2_E2E_MODE=enforce|shadow
 *   E2E_HUB_URL / E2E_MS_URL / E2E_AZURITE_ENDPOINT point at the isolated stack.
 */

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  computeParamsDigest,
  type EdgeRefV2,
  type FeatureOp,
  type FeatureOpResult,
  type FeatureTreeEntry,
} from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  authHeaders,
  borrowWriteLease,
  getApiToken,
  getBodiesRpc,
  getFeatureTreeRpc,
  openSeedImodelEditor,
  flushPendingChanges,
} from './helpers';
import { resetBModelSeed, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

type Mode = 'enforce' | 'shadow' | 'off';
const RAW_MODE = process.env.RPC_V2_E2E_MODE;
if (RAW_MODE !== undefined && RAW_MODE !== '' && RAW_MODE !== 'enforce' && RAW_MODE !== 'shadow') {
  throw new Error(
    `RPC_V2_E2E_MODE must be enforce|shadow (got ${JSON.stringify(RAW_MODE)}); ` +
      'use scripts/e2e-rpc-v2-write.ps1',
  );
}
// Default `pnpm test:e2e` has no isolated stack; both modes skip. The dedicated
// playwright.rpc-v2-write.config.ts fails closed unless the env is enforce|shadow.
const MODE: Mode = RAW_MODE === 'enforce' || RAW_MODE === 'shadow' ? RAW_MODE : 'off';

// ---------------------------------------------------------------------------
// BIS / RPC types
// ---------------------------------------------------------------------------

interface BisFeatureRow {
  id: string;
  featureType?: string;
  /** Locked to "" for a v2 row; a non-empty value beside an envelope is dual authority. */
  params?: string;
  paramsVersion?: number;
  stableId?: string;
}

interface BisEnvelopeRow {
  id: string;
  ownerId?: string;
  paramsVersion?: number;
  paramsDigest?: string;
  /** Canonical ParamsEnvelope JSON: the only v2 params authority. */
  paramsJson?: string;
}

interface BisNamedRecordRow {
  id: string;
  stableId?: string;
  idKind?: string;
  ownerKind?: string;
  ownerKey?: string;
  recordState?: string;
}

interface BisSnapshot {
  features: BisFeatureRow[];
  envelopes: BisEnvelopeRow[];
  namedRecords: BisNamedRecordRow[];
}

interface FeatureTreeRow extends FeatureTreeEntry {
  params: unknown;
}

// ---------------------------------------------------------------------------
// Fixtures (same shape as the checked-in release RPC spec)
// ---------------------------------------------------------------------------

interface Sketch2d {
  entities: unknown[];
  constraints: unknown[];
}

interface PlaneDto {
  origin: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
  xDir: { x: number; y: number; z: number };
}

/** Axis-aligned 20x20 rectangle on XY @ z=0 (independent endpoints + coincident closure). */
function rectangleSketch(x0: number, y0: number, x1: number, y1: number): Sketch2d {
  let next = 1;
  const nid = (): number => next++;
  const corners: Array<[number, number]> = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const entities: unknown[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const idA = nid();
    const idB = nid();
    entities.push(
      { kind: 'point', id: idA, x: a[0], y: a[1] },
      { kind: 'point', id: idB, x: b[0], y: b[1] },
      { kind: 'line', id: nid(), p1: idA, p2: idB },
    );
    starts.push(idA);
    ends.push(idB);
  }
  const constraints = starts.map((_startId, i) => ({
    kind: 'coincident',
    id: nid(),
    refs: [ends[i], starts[(i + 1) % 4]],
  }));
  return { entities, constraints };
}

const XY_PLANE: PlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};

// ---------------------------------------------------------------------------
// Oracles
// ---------------------------------------------------------------------------

/**
 * Direct ECSql over the open briefcase. `createQueryReader` routes through the
 * page's `/ipc` backend session, so these rows are the MS-side iModel truth
 * (the same db the RPC writes commit to), not a browser-side copy.
 */
async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
  return page.evaluate(async () => {
    const coreFrontend = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { iModel?: unknown } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const iModel = coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()?.iModel as
      | {
        createQueryReader: (
          ecsql: string,
          params?: unknown,
          config?: { rowFormat?: number },
        ) => AsyncIterableIterator<{ toRow: () => Record<string, unknown> }>;
      }
      | undefined;
    if (!iModel?.createQueryReader) {
      throw new Error('open briefcase iModel with createQueryReader is unavailable (editor not ready?)');
    }
    const run = async (ecsql: string): Promise<Array<Record<string, unknown>>> => {
      // QueryRowFormat.UseECSqlPropertyNames = 0
      const reader = iModel.createQueryReader(ecsql, undefined, { rowFormat: 0 });
      const rows: Array<Record<string, unknown>> = [];
      for await (const row of reader) rows.push(row.toRow());
      return rows;
    };
    return {
      features: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType, Params AS params, ' +
          'ParamsVersion AS paramsVersion, StableId AS stableId FROM LubanCAD.Feature',
      ),
      envelopes: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'ParamsDigest AS paramsDigest, ParamsJson AS paramsJson FROM LubanCAD.ParamsEnvelope',
      ),
      namedRecords: await run(
        'SELECT ECInstanceId AS id, StableId AS stableId, IdKind AS idKind, ' +
          'OwnerKind AS ownerKind, OwnerKey AS ownerKey, RecordState AS recordState FROM LubanCAD.NamedRecord',
      ),
    } as {
      features: Array<Record<string, unknown>>;
      envelopes: Array<Record<string, unknown>>;
      namedRecords: Array<Record<string, unknown>>;
    };
  }) as unknown as Promise<BisSnapshot>;
}

function featureInstanceRecords(snapshot: BisSnapshot, featureId: string): BisNamedRecordRow[] {
  return snapshot.namedRecords.filter(
    (record) =>
      record.idKind === 'featureInstance'
      && record.ownerKind === 'feature'
      && record.ownerKey === featureId
      && record.recordState === 'active',
  );
}

function envelopesOf(snapshot: BisSnapshot, featureId: string): BisEnvelopeRow[] {
  return snapshot.envelopes.filter((row) => row.ownerId === featureId);
}

/** `ParamsEnvelope.ParamsJson` stores `{paramsVersion, params, paramsDigest}`. */
function envelopeParamsOf(envelope: BisEnvelopeRow | undefined): Record<string, unknown> {
  if (envelope?.paramsJson === undefined) return {};
  try {
    const parsed = JSON.parse(envelope.paramsJson) as unknown;
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const params = record.params;
    return params !== null && typeof params === 'object' && !Array.isArray(params)
      ? (params as Record<string, unknown>)
      : record;
  } catch {
    return {};
  }
}

/** Built web write mode + central guard decision for the exact op under test. */
async function webWriteProbe(
  page: Page,
  op: FeatureOp | undefined,
): Promise<{ mode: string; issue: { code: string } | null }> {
  return page.evaluate(async (opArg) => {
    // Non-literal so Node-side tsc does not resolve the browser module path.
    const modulePath = '/src/modules/part-studio/internal/rpc-v2-write-gate.ts';
    // 浏览器内动态模块：Node 侧 tsc 不解析；此处按 unknown 结构收窄（本仓 eslint
    // 未注册 @typescript-eslint/no-explicit-any，不能使用该 disable）。
    const mod = await import(modulePath) as {
      currentRpcV2WriteMode(): string;
      guardRpcV2WriteOp(op: unknown): { code: string } | undefined;
    };
    const mode = mod.currentRpcV2WriteMode() as string;
    const issue = opArg === undefined ? undefined : mod.guardRpcV2WriteOp(opArg);
    return { mode, issue: issue === undefined ? null : { code: String(issue.code) } };
  }, op);
}

async function insertRectangleSketch(
  page: Page,
  ctx: Awaited<ReturnType<typeof openSeedImodelEditor>>,
  lease: Awaited<ReturnType<typeof borrowWriteLease>>,
  token: string,
  label: string,
): Promise<string> {
  const sketch = rectangleSketch(0, 0, 20, 20);
  const result = await applyFeatureOpRpc(
    ctx,
    {
      kind: 'insertSketch',
      entities: sketch.entities,
      constraints: sketch.constraints,
      plane: XY_PLANE,
    } as unknown as FeatureOp,
    lease,
    token,
  );
  assertFeatureOpOk(result, `${label} insertSketch`);
  expect(result.featureId, `${label} insertSketch 未返回 sketchId`).toBeTruthy();
  return result.featureId!;
}

function findTreeRow(tree: FeatureTreeRow[], featureId: string): FeatureTreeRow | undefined {
  return tree.find((row) => row.id === featureId);
}

function expectSingleV2Authority(
  snapshot: BisSnapshot,
  featureId: string,
  expectedDigest: string,
): BisNamedRecordRow {
  const feature = snapshot.features.find((row) => row.id === featureId);
  expect(feature, `Feature ${featureId} 不在库中`).toBeTruthy();
  expect(feature!.paramsVersion, 'Feature.paramsVersion 必须为 2').toBe(2);
  expect(feature!.params, 'v2 行 legacy Feature.params 必须锁定为空串（无双权威）').toBe('');
  expect(feature!.stableId, 'Feature.stableId 必须存在').toBeTruthy();

  const envelopes = envelopesOf(snapshot, featureId);
  expect(envelopes, '每个 v2 特征恰有一个 ParamsEnvelope aspect').toHaveLength(1);
  expect(envelopes[0]!.paramsVersion).toBe(2);
  expect(envelopes[0]!.paramsDigest, 'envelope digest 必须等于写入声明的 canonical digest').toBe(
    expectedDigest,
  );

  const identities = featureInstanceRecords(snapshot, featureId);
  expect(identities, '每个 v2 特征恰有一条 active featureInstance Naming 记录').toHaveLength(1);
  expect(identities[0]!.stableId, 'featureInstance stableId 必须存在').toBeTruthy();
  return identities[0]!;
}

// ---------------------------------------------------------------------------
// v2 topology/body reference authority (RPC_V2_REF_*)
//
// Provenance rules for this block:
// - bodyKey/body lifecycle come from the product's real `getBodies` RPC.
// - documentToken / ledgerId / workspaceId come from the MS-side Naming
//   ledger (`DocumentIdentity`/`NamingLedger`) read through the page's own
//   /ipc ECSql session (the same BIS truth the RPC writes commit to).
// - Canonical `lbid_` IDs used in negative probes are deliberately
//   unresolvable; they are never persisted and never stand in for a real
//   identity. A positive write requires an active `body` NamedRecord plus an
//   active edge `TopologyBinding` (and a legacy tuple mapping) produced by a
//   real writer; this stack currently has no such producer (see the positive
//   scenario's NOT RUN guard).
// ---------------------------------------------------------------------------

interface NamingIdentityRow {
  id: string;
  documentToken?: string;
}

interface NamingLedgerRow {
  id: string;
  workspaceId?: string;
  workspaceKind?: string;
  documentToken?: string;
  ledgerState?: string;
}

interface TopologyBindingRow {
  id: string;
  bindingKey?: string;
  bodyStableId?: string;
  topologyKind?: string;
  persistentId?: string;
  outputRevision?: number;
  bindingState?: string;
}

interface LegacyMappingRow {
  id: string;
  legacyKind?: string;
  legacyKey?: string;
  targetKind?: string;
  targetStableId?: string;
  targetBodyId?: string;
  targetTopologyKind?: string;
  targetPersistentId?: string;
  targetOutputRevision?: number;
}

interface NamingReceiptRow {
  id: string;
  operationKind?: string;
}

interface NamingSnapshot {
  identities: NamingIdentityRow[];
  ledgers: NamingLedgerRow[];
  topologyBindings: TopologyBindingRow[];
  legacyMappings: LegacyMappingRow[];
  receipts: NamingReceiptRow[];
}

/** Naming-side rows via the page's /ipc ECSql session (MS-side BIS truth). */
async function readNamingSnapshot(page: Page): Promise<NamingSnapshot> {
  return page.evaluate(async () => {
    const coreFrontend = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { iModel?: unknown } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const iModel = coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()?.iModel as
      | {
        createQueryReader: (
          ecsql: string,
          params?: unknown,
          config?: { rowFormat?: number },
        ) => AsyncIterableIterator<{ toRow: () => Record<string, unknown> }>;
      }
      | undefined;
    if (!iModel?.createQueryReader) {
      throw new Error('open briefcase iModel with createQueryReader is unavailable (editor not ready?)');
    }
    const run = async (ecsql: string): Promise<Array<Record<string, unknown>>> => {
      const reader = iModel.createQueryReader(ecsql, undefined, { rowFormat: 0 });
      const rows: Array<Record<string, unknown>> = [];
      for await (const row of reader) rows.push(row.toRow());
      return rows;
    };
    return {
      identities: await run(
        'SELECT ECInstanceId AS id, DocumentToken AS documentToken FROM LubanCAD.DocumentIdentity',
      ),
      ledgers: await run(
        'SELECT ECInstanceId AS id, WorkspaceId AS workspaceId, WorkspaceKind AS workspaceKind, ' +
          'DocumentToken AS documentToken, LedgerState AS ledgerState FROM LubanCAD.NamingLedger',
      ),
      topologyBindings: await run(
        'SELECT ECInstanceId AS id, BindingKey AS bindingKey, BodyStableId AS bodyStableId, ' +
          'TopologyKind AS topologyKind, PersistentId AS persistentId, OutputRevision AS outputRevision, ' +
          'BindingState AS bindingState FROM LubanCAD.TopologyBinding',
      ),
      legacyMappings: await run(
        'SELECT ECInstanceId AS id, LegacyKind AS legacyKind, LegacyKey AS legacyKey, ' +
          'TargetKind AS targetKind, TargetStableId AS targetStableId, TargetBodyId AS targetBodyId, ' +
          'TargetTopologyKind AS targetTopologyKind, TargetPersistentId AS targetPersistentId, ' +
          'TargetOutputRevision AS targetOutputRevision FROM LubanCAD.LegacyNameMapping',
      ),
      receipts: await run(
        'SELECT ECInstanceId AS id, OperationKind AS operationKind FROM LubanCAD.NamingOperationReceipt',
      ),
    } as {
      identities: Array<Record<string, unknown>>;
      ledgers: Array<Record<string, unknown>>;
      topologyBindings: Array<Record<string, unknown>>;
      legacyMappings: Array<Record<string, unknown>>;
      receipts: Array<Record<string, unknown>>;
    };
  }) as unknown as Promise<NamingSnapshot>;
}

interface AuthoritySnapshot {
  bis: BisSnapshot;
  naming: NamingSnapshot;
}

async function readAuthoritySnapshot(page: Page): Promise<AuthoritySnapshot> {
  return { bis: await readBisSnapshot(page), naming: await readNamingSnapshot(page) };
}

/** A rejected v2 ref probe must not add any feature/envelope/identity/ledger row. */
function expectNoAuthorityWrite(
  before: AuthoritySnapshot,
  after: AuthoritySnapshot,
  label: string,
): void {
  expect(after.bis.features.length, `${label}：不得新增/删除 Feature`).toBe(before.bis.features.length);
  expect(after.bis.envelopes.length, `${label}：不得新增/删除 ParamsEnvelope`).toBe(
    before.bis.envelopes.length,
  );
  expect(after.bis.namedRecords.length, `${label}：不得新增/删除 NamedRecord`).toBe(
    before.bis.namedRecords.length,
  );
  expect(after.naming.identities.length, `${label}：不得初始化/删除 DocumentIdentity`).toBe(
    before.naming.identities.length,
  );
  expect(after.naming.ledgers.length, `${label}：不得新建/删除 NamingLedger`).toBe(
    before.naming.ledgers.length,
  );
  expect(after.naming.topologyBindings.length, `${label}：不得创建 TopologyBinding`).toBe(
    before.naming.topologyBindings.length,
  );
  expect(after.naming.legacyMappings.length, `${label}：不得创建 LegacyNameMapping`).toBe(
    before.naming.legacyMappings.length,
  );
  expect(after.naming.receipts.length, `${label}：不得追加 NamingOperationReceipt`).toBe(
    before.naming.receipts.length,
  );
}

interface HubChangesetRef {
  id: string;
  index: number;
}

/** Latest pushed changeset (real Hub data; the ref version pin must match it). */
async function latestHubChangeset(
  request: APIRequestContext,
  imodelId: string,
  accessToken: string,
): Promise<HubChangesetRef | undefined> {
  const response = await request.get(`/imodels/${imodelId}/changesets?$top=200`, {
    headers: authHeaders(accessToken),
  });
  expect(response.ok(), `changeset 列表查询失败：HTTP ${response.status()}`).toBeTruthy();
  const rows = ((await response.json()) as {
    changesets?: Array<{ id?: string; index?: number }>;
  }).changesets ?? [];
  let latest: HubChangesetRef | undefined;
  for (const row of rows) {
    if (typeof row.id !== 'string' || row.id === '' || typeof row.index !== 'number') continue;
    if (latest === undefined || row.index > latest.index) latest = { id: row.id, index: row.index };
  }
  return latest;
}

/**
 * Deliberately unresolvable canonical-format IDs used only as negative probes.
 * They are not allocated by, and never persisted with, any product write.
 */
const PROBE_BODY_ID = `lbid_${'a'.repeat(32)}`;
const PROBE_EDGE_ID = `lbid_${'b'.repeat(32)}`;

type VersionPin =
  | { kind: 'pinned'; changesetId: string }
  | { kind: 'pinned'; changesetIndex: number }
  | { kind: 'pinned'; namedVersionId: string };

interface ProbeScopeInput {
  documentToken: string;
  workspaceId: string;
  ledgerId?: string;
  pin: VersionPin;
}

/** Canonical persisted scope shape (shared parsePersistedRefScope strict form). */
function probeScope(input: ProbeScopeInput): Record<string, unknown> {
  return {
    documentRef: { documentToken: input.documentToken },
    workspaceRef: {
      workspaceId: input.workspaceId,
      kind: 'partStudio',
      ...(input.ledgerId === undefined ? {} : { ledgerId: input.ledgerId }),
    },
    versionRef: input.pin,
    configContext: { mode: 'default' },
  };
}

function probeEdgeRef(
  scope: Record<string, unknown>,
  bodyId: string,
  edgeId: string,
): Record<string, unknown> {
  return { kind: 'edge', refVersion: 2, scope, bodyId, edgeId };
}

/**
 * Fillet insert carrying a structurally valid EdgeRefV2. The legacy
 * `{nodeId,entityId}` tuple is a probe placeholder: the v2 ref authority runs
 * before the evaluator, so a rejected probe never reaches geometry.
 */
function filletProbeOp(edgeRef: Record<string, unknown>, bodyKey: string, radius = 1): FeatureOp {
  const params = {
    radius,
    propagateSmooth: false,
    edges: [{ edge: { nodeId: 1, entityId: 1 }, bodyKey, edgeRefV2: edgeRef }],
  };
  return {
    kind: 'insertFeature',
    featureType: 'fillet',
    params: params as never,
    paramsVersion: 2,
    paramsDigest: computeParamsDigest(params),
  };
}

/** v2 update of the base extrude carrying a v2 BodyRef (`mergeScope`). */
function extrudeBodyRefUpdateOp(
  featureId: string,
  baseParams: Record<string, unknown>,
  bodyRef: Record<string, unknown>,
): FeatureOp {
  const params = { ...baseParams, mergeScope: [bodyRef] };
  return {
    kind: 'updateParams',
    featureId,
    params: params as never,
    paramsVersion: 2,
    paramsDigest: computeParamsDigest(params),
  };
}

function expectRefRejection(result: FeatureOpResult, code: string, label: string): void {
  expect(result.ok, `${label}：必须被拒收`).toBe(false);
  expect(result.ok ? '' : result.error, `${label}：稳定码应为 ${code}`).toContain(`${code}:`);
}

interface CanonicalRefSource {
  readonly bodyKey: string;
  readonly bodyId?: string;
  readonly edgeBinding?: TopologyBindingRow;
  readonly legacyEdge?: { readonly nodeId: number; readonly entityId: number };
  readonly reasons: readonly string[];
}

/**
 * Derive a canonical EdgeRefV2 source from real MS-side rows only. Every
 * missing piece is recorded so the positive scenario can report NOT RUN
 * precisely instead of fabricating an identity.
 */
function deriveCanonicalRefSource(
  bodies: Awaited<ReturnType<typeof getBodiesRpc>>,
  namedRecords: BisNamedRecordRow[],
  naming: NamingSnapshot,
): CanonicalRefSource {
  const reasons: string[] = [];
  const body = bodies.find((candidate) => candidate.active) ?? bodies[0];
  const bodyKey = body?.bodyKey;
  if (bodyKey === undefined || bodyKey === '')
    reasons.push('getBodies returned no bodyKey');
  const bodyRecord = bodyKey === undefined
    ? undefined
    : namedRecords.find(
      (record) =>
        record.idKind === 'body'
        && record.recordState === 'active'
        && record.ownerKey === bodyKey,
    );
  const bodyId = body?.bodyId ?? bodyRecord?.stableId;
  if (bodyId === undefined)
    reasons.push('no active body NamedRecord and getBodies.bodyId is absent');
  const edgeBinding = bodyId === undefined
    ? undefined
    : naming.topologyBindings.find(
      (binding) =>
        binding.bindingState === 'active'
        && binding.topologyKind === 'edge'
        && binding.bodyStableId === bodyId,
    );
  if (edgeBinding === undefined)
    reasons.push('no active edge TopologyBinding for the body');
  let legacyEdge: { nodeId: number; entityId: number } | undefined;
  if (edgeBinding !== undefined) {
    const mapping = naming.legacyMappings.find((row) =>
      row.legacyKind === 'topologyNodeEntity'
      && row.targetKind === 'topologyBinding'
      && row.targetStableId === edgeBinding.bindingKey);
    const parts = mapping?.legacyKey?.split(':') ?? [];
    const nodeId = Number(parts[parts.length - 2]);
    const entityId = Number(parts[parts.length - 1]);
    if (parts.length >= 3 && Number.isInteger(nodeId) && Number.isInteger(entityId)) {
      legacyEdge = { nodeId, entityId };
    } else {
      reasons.push('no legacy nodeId/entityId mapping for the edge binding');
    }
  }
  return {
    ...(bodyKey === undefined ? { bodyKey: '' } : { bodyKey }),
    ...(bodyId === undefined ? {} : { bodyId }),
    ...(edgeBinding === undefined ? {} : { edgeBinding }),
    ...(legacyEdge === undefined ? {} : { legacyEdge }),
    reasons,
  };
}

// ---------------------------------------------------------------------------
// Enforce scenario
// ---------------------------------------------------------------------------

test.describe('RPC v2 write enforce (true stack)', () => {
  test.skip(MODE !== 'enforce', 'requires RPC_V2_E2E_MODE=enforce (MS RPC_V2_WRITE_MODE=enforce)');

  test('enforce：v2 extrude 创建/编辑落 ParamsEnvelope + paramsVersion=2 + 单 featureInstance；重开后仍成立', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const seed: SeedImodelRef = await resetBModelSeed(request, token);
    const ctx = await openSeedImodelEditor(page, seed);
    const lease = await borrowWriteLease(ctx, token, 'rpc-v2-write-enforce');
    console.log(`[v2-enforce] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

    const sketchId = await insertRectangleSketch(page, ctx, lease, token, 'enforce');

    const params = { profile: [] as unknown[], distance: 10, sketchId, regions: [0] };
    const digest = computeParamsDigest(params);
    const createOp: FeatureOp = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: params as never,
      paramsVersion: 2,
      paramsDigest: digest,
    };

    // The checked-in web build must carry VITE_RPC_V2_WRITE_MODE=enforce and its
    // central guard must allow this exact op payload. (Dialog submission is not
    // part of this test; see file header.)
    const createProbe = await webWriteProbe(page, createOp);
    expect(createProbe.mode, 'web build 的 VITE_RPC_V2_WRITE_MODE 必须为 enforce').toBe('enforce');
    expect(createProbe.issue, 'enforce 下 web 中央写门必须放行同载荷 v2 创建').toBeNull();

    const created = await applyFeatureOpRpc(ctx, createOp, lease, token);
    assertFeatureOpOk(created, 'enforce v2 extrude create');
    expect(created.featureId, 'v2 extrude 未返回 featureId').toBeTruthy();
    const featureId = created.featureId!;
    console.log(`[v2-enforce] featureId=${featureId} digest=${digest}`);

    const afterCreate = await readBisSnapshot(page);
    const identity = expectSingleV2Authority(afterCreate, featureId, digest);
    console.log(
      `[v2-enforce] BIS after create: paramsVersion=2 params="" envelopes=1 ` +
        `featureInstance=${identity.stableId}`,
    );

    let tree = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    const row = findTreeRow(tree, featureId);
    expect(row, 'v2 extrude 未进入 getFeatureTree').toBeTruthy();
    expect(row!.paramsVersion, 'tree 行 paramsVersion 应为 2').toBe(2);
    expect(row!.paramsDigest, 'tree 行 paramsDigest 应为写入 digest').toBe(digest);
    expect(row!.refVersion, 'tree 行 refVersion 应为 2').toBe(2);
    expect(row!.featureInstanceId, 'tree 行 featureInstanceId 应为 Naming 记录 stableId').toBe(
      identity.stableId,
    );
    expect(row!.params, 'tree 行 params 应等于写入载荷').toEqual(params);
    console.log(`[v2-enforce] tree projection ok: featureInstanceId=${row!.featureInstanceId}`);

    // ---- v2 edit (updateParams) -----------------------------------------
    const params2 = { ...params, distance: 15 };
    const digest2 = computeParamsDigest(params2);
    const updateOp: FeatureOp = {
      kind: 'updateParams',
      featureId,
      params: params2 as never,
      paramsVersion: 2,
      paramsDigest: digest2,
    };
    const updateProbe = await webWriteProbe(page, updateOp);
    expect(updateProbe.issue, 'enforce 下 web 中央写门必须放行同载荷 v2 编辑').toBeNull();
    const updated = await applyFeatureOpRpc(ctx, updateOp, lease, token);
    assertFeatureOpOk(updated, 'enforce v2 extrude update');
    expect(digest2).not.toBe(digest);

    const afterUpdate = await readBisSnapshot(page);
    const identity2 = expectSingleV2Authority(afterUpdate, featureId, digest2);
    expect(identity2.stableId, 'v2 编辑必须复用同一 featureInstance 身份').toBe(identity.stableId);
    console.log(
      `[v2-enforce] BIS after update: digest=${digest2} envelopes=1 ` +
        `featureInstance=${identity2.stableId} (unchanged)`,
    );

    tree = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    const row2 = findTreeRow(tree, featureId);
    expect(row2, 'v2 编辑后 tree 行丢失').toBeTruthy();
    expect(row2!.paramsDigest).toBe(digest2);
    expect(row2!.featureInstanceId).toBe(identity.stableId);
    expect(row2!.params).toEqual(params2);

    // ---- push + full reopen: persisted, not in-memory only --------------
    await flushPendingChanges(page, 'rpc-v2-write enforce push before reopen');
    const ctx2 = await openSeedImodelEditor(page, seed);
    console.log(`[v2-enforce] reopened scope=${ctx2.scopeId}`);
    const afterReopen = await readBisSnapshot(page);
    const identity3 = expectSingleV2Authority(afterReopen, featureId, digest2);
    expect(identity3.stableId, '重开后 featureInstance 身份必须不变').toBe(identity.stableId);

    const treeAfterReopen = (await getFeatureTreeRpc(ctx2, token)) as unknown as FeatureTreeRow[];
    const row3 = findTreeRow(treeAfterReopen, featureId);
    expect(row3, '重开后 v2 extrude 未入树').toBeTruthy();
    expect(row3!.paramsVersion).toBe(2);
    expect(row3!.paramsDigest).toBe(digest2);
    expect(row3!.featureInstanceId).toBe(identity.stableId);
    expect(row3!.params).toEqual(params2);
    console.log('[v2-enforce] PASS: create+edit persisted; single envelope/identity after reopen');
  });

  test('enforce：v2 拓扑/body 引用负例稳定拒收 RPC_V2_REF_* 且零写', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const seed: SeedImodelRef = await resetBModelSeed(request, token);
    const ctx = await openSeedImodelEditor(page, seed);
    const lease = await borrowWriteLease(ctx, token, 'rpc-v2-topology-negative');
    console.log(`[v2-topo-neg] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

    const sketchId = await insertRectangleSketch(page, ctx, lease, token, 'topology-negative');
    const baseParams = { profile: [] as unknown[], distance: 10, sketchId, regions: [0] };
    const baseDigest = computeParamsDigest(baseParams);
    const baseCreate = await applyFeatureOpRpc(
      ctx,
      {
        kind: 'insertFeature',
        featureType: 'extrude',
        params: baseParams as never,
        paramsVersion: 2,
        paramsDigest: baseDigest,
      },
      lease,
      token,
    );
    assertFeatureOpOk(baseCreate, 'topology-negative base v2 extrude');
    const featureId = baseCreate.featureId!;

    const authorityBefore = await readAuthoritySnapshot(page);
    const baseEnvelope = envelopesOf(authorityBefore.bis, featureId)[0];
    expect(baseEnvelope, 'base v2 extrude 必须落一个 ParamsEnvelope').toBeTruthy();
    expect(baseEnvelope!.paramsDigest).toBe(baseDigest);
    const baseRow = authorityBefore.bis.features.find((row) => row.id === featureId);
    expect(baseRow!.paramsVersion).toBe(2);
    expect(baseRow!.params).toBe('');
    const treeBefore = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    const treeRowBefore = findTreeRow(treeBefore, featureId);
    expect(treeRowBefore, 'base v2 extrude 必须在树中').toBeTruthy();

    const bodies = await getBodiesRpc(ctx, token);
    expect(bodies.length, 'base v2 extrude 必须产生一个真实 body').toBeGreaterThan(0);
    const bodyKey = bodies[0]!.bodyKey;
    expect(bodyKey, 'getBodies.bodyKey 必须非空').toBeTruthy();

    const naming = authorityBefore.naming;
    const identity = naming.identities[0];
    expect(identity, 'base v2 写必须初始化 DocumentIdentity（真实文档 token 来源）').toBeTruthy();
    expect(identity!.documentToken, 'DocumentIdentity.documentToken 必须存在').toBeTruthy();
    const ledger = naming.ledgers.find((row) => row.workspaceId === ctx.scopeId);
    expect(ledger, `scope ${ctx.scopeId} 必须有 NamingLedger`).toBeTruthy();
    expect(ledger!.documentToken, 'ledger.documentToken 必须与 identity 一致').toBe(
      identity!.documentToken,
    );
    const documentToken = identity!.documentToken!;

    const latest = await latestHubChangeset(request, ctx.imodelId, token);
    const bodyRecords = authorityBefore.bis.namedRecords.filter(
      (record) => record.idKind === 'body' && record.recordState === 'active',
    );
    const edgeBindings = naming.topologyBindings.filter(
      (binding) => binding.topologyKind === 'edge' && binding.bindingState === 'active',
    );
    console.log(
      `[v2-topo-neg] real-source probe: bodies=${bodies.length} bodyKey=${bodyKey} ` +
        `bodyRecords=${bodyRecords.length} getBodies.bodyId=${String(bodies[0]!.bodyId ?? '<absent>')} ` +
        `edgeBindings=${edgeBindings.length} legacyMappings=${naming.legacyMappings.length} ` +
        `receipts=${naming.receipts.length} latestHubChangeset=${latest?.index ?? '<none>'}`,
    );

    const pin: VersionPin = latest === undefined
      ? { kind: 'pinned', namedVersionId: 'e2e-probe-version' }
      : { kind: 'pinned', changesetId: latest.id };
    const realScope = probeScope({
      documentToken,
      workspaceId: ctx.scopeId,
      ledgerId: ledger!.id,
      pin,
    });
    const mutatedToken = documentToken[0] === '0'
      ? `1${documentToken.slice(1)}`
      : `0${documentToken.slice(1)}`;
    const crossDocumentScope = probeScope({
      documentToken: mutatedToken,
      workspaceId: ctx.scopeId,
      ledgerId: ledger!.id,
      pin,
    });
    const crossWorkspaceScope = probeScope({
      documentToken,
      workspaceId: `${ctx.scopeId}-e2e-probe-other`,
      ledgerId: ledger!.id,
      pin,
    });

    const cases: Array<{ label: string; code: string; op: FeatureOp }> = [
      {
        label: 'wrong document token',
        code: 'RPC_V2_REF_CROSS_DOCUMENT',
        op: filletProbeOp(
          probeEdgeRef(crossDocumentScope, PROBE_BODY_ID, PROBE_EDGE_ID),
          bodyKey,
        ),
      },
      {
        label: 'wrong workspace',
        code: 'RPC_V2_REF_CROSS_WORKSPACE',
        op: filletProbeOp(
          probeEdgeRef(crossWorkspaceScope, PROBE_BODY_ID, PROBE_EDGE_ID),
          bodyKey,
        ),
      },
      {
        label: 'unknown body identity',
        code: 'RPC_V2_REF_MISSING',
        op: filletProbeOp(probeEdgeRef(realScope, PROBE_BODY_ID, PROBE_EDGE_ID), bodyKey),
      },
      {
        label: 'v2 BodyRef missing bodyKey',
        code: 'RPC_V2_REF_MISSING',
        op: extrudeBodyRefUpdateOp(featureId, baseParams, {
          bodyId: PROBE_BODY_ID,
          refVersion: 2,
        }),
      },
      {
        label: 'v2 BodyRef unknown bodyId',
        code: 'RPC_V2_REF_MISSING',
        op: extrudeBodyRefUpdateOp(featureId, baseParams, {
          bodyKey,
          bodyId: PROBE_BODY_ID,
          refVersion: 2,
        }),
      },
    ];
    if (latest !== undefined) {
      cases.splice(2, 0, {
        label: 'stale version pin',
        code: 'RPC_V2_REF_STALE',
        op: filletProbeOp(
          probeEdgeRef(
            probeScope({
              documentToken,
              workspaceId: ctx.scopeId,
              ledgerId: ledger!.id,
              pin: { kind: 'pinned', changesetIndex: latest.index + 1 },
            }),
            PROBE_BODY_ID,
            PROBE_EDGE_ID,
          ),
          bodyKey,
        ),
      });
    } else {
      console.log('[v2-topo-neg] stale version pin NOT RUN: Hub changeset list is empty');
    }

    for (const probe of cases) {
      const result = await applyFeatureOpRpc(ctx, probe.op, lease, token);
      expectRefRejection(result, probe.code, probe.label);
      const after = await readAuthoritySnapshot(page);
      expectNoAuthorityWrite(authorityBefore, after, probe.label);
      const envelopeAfter = envelopesOf(after.bis, featureId)[0];
      expect(envelopeAfter?.paramsDigest, `${probe.label}：base envelope digest 必须不变`).toBe(
        baseDigest,
      );
      expect(envelopeAfter?.paramsJson, `${probe.label}：envelope params 必须逐字不变`).toBe(
        baseEnvelope!.paramsJson,
      );
      const rowAfter = after.bis.features.find((row) => row.id === featureId);
      expect(rowAfter?.paramsVersion, `${probe.label}：base 行必须仍是 v2`).toBe(2);
      expect(rowAfter?.params, `${probe.label}：base 行 legacy params 必须仍为空串`).toBe('');
      console.log(`[v2-topo-neg] ${probe.label} → ${probe.code}; zero write`);
    }

    const treeAfter = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    expect(treeAfter.length, '负例不得改变特征树行数').toBe(treeBefore.length);
    const treeRowAfter = findTreeRow(treeAfter, featureId);
    expect(treeRowAfter, 'base v2 extrude 必须仍在树中').toBeTruthy();
    expect(treeRowAfter!.paramsVersion).toBe(2);
    expect(treeRowAfter!.paramsDigest).toBe(baseDigest);
    expect(treeRowAfter!.featureInstanceId).toBe(
      featureInstanceRecords(authorityBefore.bis, featureId)[0]!.stableId,
    );
    expect(treeRowAfter!.params).toEqual(baseParams);
    console.log(
      '[v2-topo-neg] PASS: all probes rejected with stable RPC_V2_REF_* codes; zero authority writes',
    );
  });

  test('enforce：v2 fillet 首写 seed → 后端同事务分配 canonical edgeRefV2 + binding；跨 push/重开保持', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const seed: SeedImodelRef = await resetBModelSeed(request, token);
    const ctx = await openSeedImodelEditor(page, seed);
    const lease = await borrowWriteLease(ctx, token, 'rpc-v2-topology-positive');
    console.log(`[v2-topo-pos] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

    const sketchId = await insertRectangleSketch(page, ctx, lease, token, 'topology-positive');
    const baseParams = { profile: [] as unknown[], distance: 10, sketchId, regions: [0] };
    const baseCreate = await applyFeatureOpRpc(
      ctx,
      {
        kind: 'insertFeature',
        featureType: 'extrude',
        params: baseParams as never,
        paramsVersion: 2,
        paramsDigest: computeParamsDigest(baseParams),
      },
      lease,
      token,
    );
    assertFeatureOpOk(baseCreate, 'topology-positive base v2 extrude');

    const bodies = await getBodiesRpc(ctx, token);
    expect(bodies.length, 'base v2 extrude 必须产生真实 body').toBeGreaterThan(0);
    const body = bodies.find((candidate) =>
      candidate.active !== false && candidate.bodyId !== undefined) ?? bodies[0]!;
    const bodyKey = body.bodyKey;
    if (body.bodyId === undefined || bodyKey === '') {
      test.skip(
        true,
        'NOT RUN: getBodies returned no real bodyId/bodyKey; the body identity producer is not active on this stack',
      );
      return;
    }

    // Real display/read topology channel (dev-only E2E hook): enumerate a body
    // edge's cache sub-entity id, then use the product `resolveEdgeRef` RPC to
    // obtain the legacy kernel locator (`{nodeId,entityId}`) — the honest seed.
    const edgeHandles = await page.evaluate(async (args: {
      iModelKey: string;
      bodies: unknown[];
    }) => {
      const hook = (window as unknown as {
        __lubanE2EExamples?: {
          readEdgeHandles?: (iModelKey: string, bodies: unknown[]) => Promise<
            Array<{ bodyKey: string; subEntityId: number }> | undefined
          >;
        };
      }).__lubanE2EExamples;
      if (hook?.readEdgeHandles === undefined) return undefined;
      return hook.readEdgeHandles(args.iModelKey, args.bodies);
    }, { iModelKey: ctx.dbKey, bodies });
    const handle = (edgeHandles ?? []).find((entry) => entry.bodyKey === bodyKey);
    if (edgeHandles === undefined || handle === undefined) {
      test.skip(
        true,
        'NOT RUN: the dev-only BRep edge enumeration hook is unavailable or the body has no id-bearing edge on this stack',
      );
      return;
    }
    const resolved = await page.evaluate(async (args: {
      iModelKey: string;
      bodyKey: string;
      subEntityId: number;
    }) => {
      const app = (window as unknown as {
        __lubanE2EApp?: {
          callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
        };
      }).__lubanE2EApp;
      if (app?.callFeatureRpc === undefined)
        throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
      return app.callFeatureRpc('resolveEdgeRef', [args.iModelKey, args.bodyKey, args.subEntityId]);
    }, { iModelKey: ctx.dbKey, bodyKey, subEntityId: handle.subEntityId }) as {
      ok?: boolean;
      ref?: { edge?: { nodeId: number; entityId: number } };
      error?: string;
    };
    expect(resolved.ok, `resolveEdgeRef failed: ${resolved.error ?? ''}`).toBe(true);
    const legacyEdge = resolved.ref?.edge;
    expect(legacyEdge, 'resolveEdgeRef must return the legacy kernel locator').toBeTruthy();
    console.log(
      `[v2-topo-pos] real seed: bodyKey=${bodyKey} bodyId=${body.bodyId} ` +
        `subEntityId=${handle.subEntityId} edge=(n${legacyEdge!.nodeId},e${legacyEdge!.entityId})`,
    );

    // First-reference seed payload: legacy kernel locator + transitional
    // bodyKey only. No client-side canonical ID is synthesized.
    const wireParams = {
      radius: 1,
      propagateSmooth: false,
      edges: [{ edge: legacyEdge!, bodyKey }],
    };
    const wireDigest = computeParamsDigest(wireParams);
    const seedOp: FeatureOp = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: wireParams as never,
      paramsVersion: 2,
      paramsDigest: wireDigest,
    };
    const webProbe = await webWriteProbe(page, seedOp);
    expect(webProbe.mode, 'web build VITE_RPC_V2_WRITE_MODE must be enforce').toBe('enforce');
    expect(webProbe.issue, 'OD-IP-3 web first-write seed gate must allow legacy edge + bodyKey').toBeNull();

    const created = await applyFeatureOpRpc(ctx, seedOp, lease, token);
    assertFeatureOpOk(created, 'topology-positive v2 fillet seed');
    const featureId = created.featureId!;

    const afterCreate = await readAuthoritySnapshot(page);
    const envelope = envelopesOf(afterCreate.bis, featureId)[0];
    expect(envelope, 'seed write must persist one ParamsEnvelope').toBeTruthy();
    const persisted = envelopeParamsOf(envelope) as {
      radius?: number;
      edges?: Array<{ edge?: unknown; bodyKey?: string; edgeRefV2?: EdgeRefV2 }>;
    };
    const edgeRef = persisted.edges?.[0]?.edgeRefV2;
    expect(edgeRef, 'backend must persist a canonical edgeRefV2 in the same txn').toBeTruthy();
    expect(edgeRef, 'canonical ref must point at the real bodyId').toMatchObject({
      kind: 'edge',
      bodyId: body.bodyId,
    });
    expect(persisted.edges?.[0]?.edge, 'legacy seed must stay for the evaluator').toEqual(legacyEdge);
    expect(persisted.edges?.[0]?.bodyKey).toBe(bodyKey);
    const effectiveDigest = computeParamsDigest(persisted);
    expect(envelope!.paramsDigest, 'envelope digest must cover the effective (rewritten) params').toBe(
      effectiveDigest,
    );
    expect(effectiveDigest, 'effective digest must differ from the wire digest').not.toBe(
      wireDigest,
    );
    expect(
      afterCreate.bis.features.find((row) => row.id === featureId)?.params,
      'no second geometry store',
    ).toBe('');
    const identity = expectSingleV2Authority(afterCreate.bis, featureId, effectiveDigest);

    const bindings = afterCreate.naming.topologyBindings.filter(
      (row) =>
        row.bindingState === 'active'
        && row.bodyStableId === body.bodyId
        && row.topologyKind === 'edge',
    );
    expect(bindings, 'the first-reference seed must allocate exactly one active edge binding').toHaveLength(1);
    expect(bindings[0]!.bindingKey, 'persisted edgeId must be the Naming bindingKey').toBe(edgeRef!.edgeId);
    expect(bindings[0]!.outputRevision, 'the binding must pin a real outputRevision').toBeGreaterThan(0);
    console.log(
      `[v2-topo-pos] binding=${bindings[0]!.bindingKey} outputRevision=${bindings[0]!.outputRevision} ` +
        `effectiveDigest=${effectiveDigest}`,
    );

    // Canonical-ref follow-up edit: use exactly the refs the producer
    // persisted (identity stable, one envelope, one binding).
    const params2 = { ...persisted, radius: 2 };
    const digest2 = computeParamsDigest(params2);
    const update = await applyFeatureOpRpc(
      ctx,
      {
        kind: 'updateParams',
        featureId,
        params: params2 as never,
        paramsVersion: 2,
        paramsDigest: digest2,
      },
      lease,
      token,
    );
    assertFeatureOpOk(update, 'topology-positive v2 fillet update (canonical refs)');
    const afterUpdate = await readAuthoritySnapshot(page);
    const identity2 = expectSingleV2Authority(afterUpdate.bis, featureId, digest2);
    expect(identity2.stableId, 'v2 edit must reuse the same featureInstance identity').toBe(identity.stableId);
    const persisted2 = envelopeParamsOf(envelopesOf(afterUpdate.bis, featureId)[0]) as {
      edges?: Array<{ edgeRefV2?: unknown }>;
    };
    expect(persisted2.edges?.[0]?.edgeRefV2).toEqual(edgeRef);
    expect(
      afterUpdate.naming.topologyBindings.filter((row) => row.bindingState === 'active'),
      'canonical edit must not allocate another binding',
    ).toHaveLength(bindings.length);

    await flushPendingChanges(page, 'rpc-v2-topology push before reopen');
    const ctx2 = await openSeedImodelEditor(page, seed);
    const afterReopen = await readAuthoritySnapshot(page);
    const identity3 = expectSingleV2Authority(afterReopen.bis, featureId, digest2);
    expect(identity3.stableId, 'featureInstance identity must survive reopen').toBe(identity.stableId);
    const reopenedEnvelope = envelopesOf(afterReopen.bis, featureId)[0]!;
    const reopenedParams = envelopeParamsOf(reopenedEnvelope) as {
      edges?: Array<{ edgeRefV2?: unknown }>;
    };
    expect(reopenedParams.edges?.[0]?.edgeRefV2, 'canonical edgeRefV2 must survive reopen').toEqual(
      edgeRef,
    );
    const reopenedBindings = afterReopen.naming.topologyBindings.filter(
      (row) => row.bindingKey === edgeRef!.edgeId && row.bindingState === 'active',
    );
    expect(reopenedBindings, 'the binding must survive reopen').toHaveLength(1);
    expect(reopenedBindings[0]!.outputRevision, 'outputRevision must survive reopen').toBe(
      bindings[0]!.outputRevision,
    );
    const treeAfterReopen = (await getFeatureTreeRpc(ctx2, token)) as unknown as FeatureTreeRow[];
    const row3 = findTreeRow(treeAfterReopen, featureId);
    expect(row3, 'seed fillet must be in the tree after reopen').toBeTruthy();
    expect(row3!.paramsVersion).toBe(2);
    expect(row3!.paramsDigest).toBe(digest2);
    expect((row3!.params as { edges?: Array<{ edgeRefV2?: unknown }> }).edges?.[0]?.edgeRefV2).toEqual(
      edgeRef,
    );
    console.log(
      '[v2-topo-pos] PASS: write-time seed allocated one canonical binding in the FeatureOp txn; ' +
        'effective params/refs survive edit, push and full reopen',
    );
  });
});

// ---------------------------------------------------------------------------
// Shadow scenario (zero write)
// ---------------------------------------------------------------------------

test.describe('RPC v2 write shadow (true stack, zero write)', () => {
  test.skip(MODE !== 'shadow', 'requires RPC_V2_E2E_MODE=shadow (MS RPC_V2_WRITE_MODE=shadow)');

  test('shadow：v2 创建/编辑稳定拒收 RPC_V2_WRITE_SHADOW_ONLY；BIS 零写；legacy 写仍工作', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const seed: SeedImodelRef = await resetBModelSeed(request, token);
    const ctx = await openSeedImodelEditor(page, seed);
    const lease = await borrowWriteLease(ctx, token, 'rpc-v2-write-shadow');
    console.log(`[v2-shadow] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

    const sketchId = await insertRectangleSketch(page, ctx, lease, token, 'shadow');

    // Control: a v1 (legacy) extrude must still write normally in shadow mode.
    const legacyParams = { profile: [] as unknown[], distance: 10, sketchId, regions: [0] };
    const legacyCreate = await applyFeatureOpRpc(
      ctx,
      { kind: 'insertFeature', featureType: 'extrude', params: legacyParams as never } as FeatureOp,
      lease,
      token,
    );
    assertFeatureOpOk(legacyCreate, 'shadow legacy v1 extrude');
    const legacyFeatureId = legacyCreate.featureId!;
    console.log(`[v2-shadow] legacy v1 extrude ok id=${legacyFeatureId}`);

    const before = await readBisSnapshot(page);
    const legacyRow = before.features.find((row) => row.id === legacyFeatureId);
    expect(legacyRow, 'legacy extrude 未落库').toBeTruthy();
    expect(legacyRow!.paramsVersion, 'legacy 行不应带 paramsVersion=2').not.toBe(2);
    expect(legacyRow!.params, 'legacy 行 params 不应为空串').toBeTruthy();
    expect(before.envelopes, 'shadow 基线不应有 ParamsEnvelope').toEqual([]);
    expect(
      before.namedRecords.filter((record) => record.idKind === 'featureInstance'),
      'shadow 基线不应有 featureInstance Naming 记录',
    ).toEqual([]);
    const treeBefore = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    expect(findTreeRow(treeBefore, legacyFeatureId), 'legacy extrude 应已在树中').toBeTruthy();

    const v2Params = { profile: [] as unknown[], distance: 25, sketchId, regions: [0] };
    const v2Digest = computeParamsDigest(v2Params);
    const v2CreateOp: FeatureOp = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: v2Params as never,
      paramsVersion: 2,
      paramsDigest: v2Digest,
    };
    const createProbe = await webWriteProbe(page, v2CreateOp);
    expect(createProbe.mode, 'web build 的 VITE_RPC_V2_WRITE_MODE 必须为 shadow').toBe('shadow');
    expect(createProbe.issue?.code, 'shadow 下 web 中央写门必须给出 shadow-no-write').toBe(
      'web-v2/shadow-no-write',
    );

    const shadowCreate = await applyFeatureOpRpc(ctx, v2CreateOp, lease, token);
    expect(shadowCreate.ok, 'shadow 下 v2 创建必须失败').toBe(false);
    expect(!shadowCreate.ok && shadowCreate.error, 'shadow 创建失败码必须是 RPC_V2_WRITE_SHADOW_ONLY').toContain(
      'RPC_V2_WRITE_SHADOW_ONLY',
    );
    console.log('[v2-shadow] v2 create rejected: RPC_V2_WRITE_SHADOW_ONLY');

    const v2UpdateParams = { ...legacyParams, distance: 30 };
    const v2UpdateOp: FeatureOp = {
      kind: 'updateParams',
      featureId: legacyFeatureId,
      params: v2UpdateParams as never,
      paramsVersion: 2,
      paramsDigest: computeParamsDigest(v2UpdateParams),
    };
    const shadowUpdate = await applyFeatureOpRpc(ctx, v2UpdateOp, lease, token);
    expect(shadowUpdate.ok, 'shadow 下 v2 编辑必须失败').toBe(false);
    expect(!shadowUpdate.ok && shadowUpdate.error, 'shadow 编辑失败码必须是 RPC_V2_WRITE_SHADOW_ONLY').toContain(
      'RPC_V2_WRITE_SHADOW_ONLY',
    );
    console.log('[v2-shadow] v2 update rejected: RPC_V2_WRITE_SHADOW_ONLY');

    // A v2 fillet carrying edgeRefV2/bodyKey must be rejected by the shadow
    // write gate itself (before any Naming/ref authority resolution), so the
    // zero-write diff below covers ref-bearing payloads too.
    const shadowBodies = await getBodiesRpc(ctx, token);
    expect(shadowBodies.length, 'shadow legacy extrude 必须产生真实 body').toBeGreaterThan(0);
    const shadowFillet = filletProbeOp(
      probeEdgeRef(
        probeScope({
          documentToken: 'e2e-shadow-probe-document',
          workspaceId: ctx.scopeId,
          pin: { kind: 'pinned', namedVersionId: 'e2e-shadow-probe' },
        }),
        PROBE_BODY_ID,
        PROBE_EDGE_ID,
      ),
      shadowBodies[0]!.bodyKey,
    );
    const shadowFilletResult = await applyFeatureOpRpc(ctx, shadowFillet, lease, token);
    expect(shadowFilletResult.ok, 'shadow 下 v2 fillet 必须失败').toBe(false);
    expect(
      !shadowFilletResult.ok && shadowFilletResult.error,
      'shadow fillet 失败码必须是 RPC_V2_WRITE_SHADOW_ONLY',
    ).toContain('RPC_V2_WRITE_SHADOW_ONLY');
    console.log('[v2-shadow] v2 fillet with edgeRefV2 rejected: RPC_V2_WRITE_SHADOW_ONLY');

    const after = await readBisSnapshot(page);
    expect(after.features.length, 'shadow v2 尝试不得新增任何 Feature').toBe(before.features.length);
    expect(after.envelopes, 'shadow v2 尝试不得创建 ParamsEnvelope').toEqual([]);
    expect(
      after.namedRecords.filter((record) => record.idKind === 'featureInstance'),
      'shadow v2 尝试不得创建 featureInstance Naming 记录',
    ).toEqual([]);
    const legacyAfter = after.features.find((row) => row.id === legacyFeatureId);
    expect(legacyAfter, 'legacy 行不得被 shadow v2 编辑改写').toBeTruthy();
    expect(legacyAfter!.params, 'legacy 行 params 必须与拒绝前逐字一致').toBe(legacyRow!.params);
    expect(legacyAfter!.paramsVersion).not.toBe(2);

    const treeAfter = (await getFeatureTreeRpc(ctx, token)) as unknown as FeatureTreeRow[];
    expect(treeAfter.length, 'shadow v2 尝试不得改变特征树行数').toBe(treeBefore.length);
    expect(
      treeAfter.filter((row) => row.paramsVersion === 2),
      'shadow 下特征树不得出现 paramsVersion=2 行',
    ).toEqual([]);
    expect(findTreeRow(treeAfter, legacyFeatureId), 'legacy extrude 必须仍在树中').toBeTruthy();
    console.log('[v2-shadow] PASS: zero feature/envelope/identity writes; legacy write intact');
  });
});
