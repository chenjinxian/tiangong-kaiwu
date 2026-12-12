/**
 * AG1 sketch v2 RPC/Web true-stack e2e (2026-12-08).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + real isolated imodelhub + real
 *   modeling-server host process, through the page's own `/ipc` WebSocket
 *   session and `LubanFeatureRpcInterface` client. No StandaloneDb, no mocked
 *   RPC, no second WS channel.
 * - The document is a REAL LubanCAD 1.0.5 iModel produced by the private
 *   modeling-server product code (`SketchDesignPersistence.createSketchDesign`
 *   with the durable CommandJournal authority and the real solver worker),
 *   uploaded through the isolated Hub `fromBaseline` path. The public v1.89
 *   contract has no `createSketchV2` method; the fixture is the honest way to
 *   obtain a v2 row without inventing one over RPC.
 * - Read oracle: `getSketchDesign` must return a strict v2 design; the response
 *   is re-validated with the shared strict parser on the Node side and with the
 *   web client parser inside the page. ECSql on the open briefcase is the
 *   MS-side BIS truth for the SketchDesign aspect, the Sketch row markers, the
 *   CommandJournal/projection rows and the untouched legacy `Sketch.params`.
 * - Write oracle: `applySketchEdit` enforce creates a minimal entity batch
 *   (line + circle) through the checked-in web editor gate
 *   (`commitSketchV2Edit` enforce), then updates the line and deletes the
 *   circle. Every write must return idMap/head pins and persist exactly one
 *   SketchDesign aspect, one Sketch row marker set, one CommandJournal event
 *   and one `sketchDesignEdit` projection with the SAME journalSeq, while the
 *   legacy params bytes stay byte-identical (zero legacy overwrite).
 * - Negative oracles: stale baseRevision, wrong baseDesignHash, wrong
 *   workspace/scope. Each must fail closed with a stable code, an unchanged
 *   design head, and a zero-write before/after ECSql diff.
 * - Solver-conflict oracle: an unsatisfiable batch (a new fixed point + the
 *   fixed line start vertex + a coincident between them) must fail closed with
 *   the public `sketch/edit-batch-invalid` code whose `error` exposes the
 *   stable `sketch/solve-overconstraint` code and the zero-write statement, an
 *   unchanged design head and a zero-write before/after ECSql diff (the created
 *   entities of the rejected batch must never persist).
 * - Web flag probe: VITE_SKETCH_V2_MODE / VITE_SKETCH_V2_EDITOR are asserted
 *   through the checked-in modules and their gates. This covers the client
 *   gate + batch builder + transport, not the React UI click path.
 * - Output/Region (1.0.5): with `SKETCH_V2_E2E_OUTPUT=enforce` the MS runs
 *   `RPC_SKETCH_V2_MODE=enforce`, `SKETCH_V2_OUTPUT_MODE=enforce`,
 *   `SKETCH_V2_SOLVER_MODE=worker` and `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`.
 *   After every successful `applySketchEdit` design commit the RPC now runs the
 *   output producer in a second internal transaction; this spec asserts exactly
 *   one `LubanCAD.SketchOutputRecord` envelope in MS ECSql, its pin mirrors,
 *   canonical `recordJson`, canonical `lbid_` RegionIds, matching Naming
 *   `sketchRegion` records, and the pushed+reopened record. When the env is not
 *   `enforce` the older NOT RUN annotation is kept and zero output rows are
 *   asserted instead of fabricating one.
 *
 * Run through `scripts/e2e-sketch-v2.ps1` (isolated stack only):
 *   SKETCH_V2_E2E_MODE=enforce
 *   SKETCH_V2_E2E_OUTPUT=enforce               (new; output record assertions)
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT at the isolated stack
 *   E2E_SKETCH_V2_FIXTURE=<absolute .bim path>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 *   E2E_SKETCH_V2_PROJECT_NAME=<new isolated Hub project name>
 *   optional: E2E_SKETCH_V2_SKETCH_ELEMENT_ID / _SKETCH_ID / _DESIGN_HASH /
 *             _JOURNAL_SEQ / _LEGACY_PARAMS (fixture manifest cross-checks)
 */

import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditResultV2,
  sketchCanonicalJson,
  type SketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
  type SketchEditResultV2,
} from '@luban-cad/shared';
import {
  authHeaders,
  borrowWriteLease,
  flushPendingChanges,
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const OUTPUT_MODE = process.env.SKETCH_V2_E2E_OUTPUT ?? 'off';
const OUTPUT_ENFORCE = OUTPUT_MODE === 'enforce';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_PROJECT_NAME ?? 'E2E Sketch V2 Output 20261208';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const EXPECTED_SKETCH_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const EXPECTED_LEGACY_PARAMS = process.env.E2E_SKETCH_V2_LEGACY_PARAMS;
const FIXTURE_IMODEL_NAME = process.env.E2E_SKETCH_V2_IMODEL_NAME ?? 'E2E Sketch V2 Seed';

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 v2 sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// RPC through the page's own authenticated /ipc session
// ---------------------------------------------------------------------------

async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
  return page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    return host.callFeatureRpc(m, a);
  }, { method, args });
}

interface SketchSummaryLike {
  id: string;
  paramsVersion?: number;
  sketchRevision?: number;
  entityCount?: number;
}

async function listSketches(
  page: Page,
  ctx: BSeedEditorContext,
  scopeId: string,
): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, scopeId]);
  expect(Array.isArray(raw), 'listSketches 必须返回数组').toBe(true);
  return raw as SketchSummaryLike[];
}

/** Strict `getSketchDesign` read (shared parser on the Node side). */
async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchId: string,
  scopeId: string,
): Promise<SketchDesignV2Read> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchId, scopeId]);
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.getSketchDesign');
  expect(parsed.kind, `getSketchDesign 必须返回 v2 设计：${JSON.stringify(parsed)}`).toBe('v2');
  const read = parsed as SketchDesignV2Read;
  expect(read.paramsVersion).toBe(2);
  expect(read.designHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(Number.isSafeInteger(read.sketchRevision) && read.sketchRevision > 0).toBe(true);
  expect(Number.isSafeInteger(read.journalSeq) && read.journalSeq > 0).toBe(true);
  return read;
}

/** Strict `applySketchEdit` result (shared parser on the Node side). */
async function applyEdit(
  page: Page,
  ctx: BSeedEditorContext,
  request: SketchEditRequestV2,
  sessionId: string,
  scopeId: string | undefined,
): Promise<SketchEditResultV2> {
  const args = scopeId === undefined
    ? [ctx.dbKey, request, sessionId]
    : [ctx.dbKey, request, sessionId, scopeId];
  const raw = await callFeatureRpc(page, 'applySketchEdit', args);
  return parseSketchEditResultV2(raw, 'e2e.applySketchEdit');
}

// ---------------------------------------------------------------------------
// BIS / journal oracles (direct ECSql over the open briefcase = MS-side truth)
// ---------------------------------------------------------------------------

interface SketchRow {
  id: string;
  sketchId?: string;
  paramsVersion?: number;
  sketchRevision?: number;
  designHash?: string;
  params?: string;
}

interface DesignAspectRow {
  id: string;
  ownerId?: string;
  paramsVersion?: number;
  sketchRevision?: number;
  designHash?: string;
  definitionJson?: string;
}

interface OpLogRow {
  id: string;
  opType?: string;
  undone?: boolean | number;
  discarded?: boolean | number;
  payload?: string;
}

interface NamedRecordRow {
  id: string;
  stableId?: string;
  idKind?: string;
  ownerKind?: string;
  ownerKey?: string;
  recordState?: string;
}

interface OutputRecordRow {
  id: string;
  ownerId?: string;
  outputRecordVersion?: string;
  sketchId?: string;
  sketchRevision?: number;
  designHash?: string;
  outputEligible?: boolean | number;
  outputHash?: string;
  extractorVersion?: string;
  solvedHash?: string;
  outputRevision?: number;
  recordJson?: string;
}

interface SketchSqlSnapshot {
  sketchRows: SketchRow[];
  designAspects: DesignAspectRow[];
  journal: OpLogRow[];
  namedRecords: NamedRecordRow[];
  outputRecords: OutputRecordRow[];
}

async function readSketchSql(page: Page): Promise<SketchSqlSnapshot> {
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
      sketchRows: await run(
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params FROM LubanCAD.Sketch',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign',
      ),
      journal: await run(
        "SELECT ECInstanceId AS id, OpType AS opType, Undone AS undone, Discarded AS discarded, " +
          "Payload AS payload FROM LubanCAD.OpLogEntry " +
          "WHERE OpType IN ('commandJournal','sketchDesignEdit')",
      ),
      namedRecords: await run(
        'SELECT ECInstanceId AS id, StableId AS stableId, IdKind AS idKind, OwnerKind AS ownerKind, ' +
          'OwnerKey AS ownerKey, RecordState AS recordState FROM LubanCAD.NamedRecord',
      ),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, OutputRecordVersion AS outputRecordVersion, ' +
          'SketchId AS sketchId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputEligible AS outputEligible, OutputHash AS outputHash, ExtractorVersion AS extractorVersion, ' +
          'SolvedHash AS solvedHash, OutputRevision AS outputRevision, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord',
      ),
    } as {
      sketchRows: Array<Record<string, unknown>>;
      designAspects: Array<Record<string, unknown>>;
      journal: Array<Record<string, unknown>>;
      namedRecords: Array<Record<string, unknown>>;
      outputRecords: Array<Record<string, unknown>>;
    };
  }) as unknown as Promise<SketchSqlSnapshot>;
}

function isFalseLike(value: unknown): boolean {
  return value === false || value === 0;
}

/** Compact, sanitized raw evidence of the MS-side ECSql truth (written to the run log). */
function sqlEvidence(snapshot: SketchSqlSnapshot, sketchElementId: string): Record<string, unknown> {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  const aspect = snapshot.designAspects[0];
  let aspectEntities: unknown[] = [];
  let aspectSketchId: unknown;
  try {
    const definition = JSON.parse(String(aspect?.definitionJson ?? '{}')) as {
      sketchId?: unknown;
      entities?: Array<{ id?: unknown }>;
    };
    aspectSketchId = definition.sketchId;
    aspectEntities = (definition.entities ?? []).map((entity) => entity.id);
  } catch {
    aspectEntities = ['<unparseable>'];
  }
  const heads = parseJournalHeads(snapshot);
  const outputRow = snapshot.outputRecords[0];
  let outputRegionIds: string[] = [];
  try {
    const record = JSON.parse(String(outputRow?.recordJson ?? '{}')) as {
      output?: { regions?: Array<{ regionId?: unknown }> };
    };
    outputRegionIds = (record.output?.regions ?? [])
      .map((region) => region.regionId)
      .filter((id): id is string => typeof id === 'string');
  } catch {
    outputRegionIds = ['<unparseable>'];
  }
  return {
    sketchRow: {
      id: row?.id,
      sketchId: row?.sketchId,
      paramsVersion: row?.paramsVersion,
      sketchRevision: row?.sketchRevision,
      designHash: row?.designHash,
      legacyParams: row?.params,
      legacyParamsSha256: row?.params === undefined
        ? null
        : createHash('sha256').update(row.params, 'utf8').digest('hex'),
    },
    aspect: {
      id: aspect?.id,
      ownerId: aspect?.ownerId,
      paramsVersion: aspect?.paramsVersion,
      sketchRevision: aspect?.sketchRevision,
      designHash: aspect?.designHash,
      definitionSketchId: aspectSketchId,
      definitionEntityIds: aspectEntities,
    },
    journal: {
      commandJournalSeq: heads.commandJournalSeq,
      projectionSeq: heads.projectionSeq,
    },
    namedRecords: snapshot.namedRecords.map((record) => ({
      stableId: record.stableId,
      idKind: record.idKind,
      ownerKind: record.ownerKind,
      recordState: record.recordState,
    })),
    outputRecordCount: snapshot.outputRecords.length,
    outputRecord: outputRow === undefined
      ? null
      : {
        id: outputRow.id,
        ownerId: outputRow.ownerId,
        outputRecordVersion: outputRow.outputRecordVersion,
        sketchId: outputRow.sketchId,
        sketchRevision: outputRow.sketchRevision,
        designHash: outputRow.designHash,
        outputEligible: outputRow.outputEligible,
        outputHash: outputRow.outputHash,
        solvedHash: outputRow.solvedHash,
        outputRevision: outputRow.outputRevision,
        regionIds: outputRegionIds,
      },
  };
}

interface JournalHeads {
  readonly commandJournalSeq: number[];
  readonly projectionSeq: number[];
}

function parseJournalHeads(snapshot: SketchSqlSnapshot): JournalHeads {
  const commandJournalSeq: number[] = [];
  const projectionSeq: number[] = [];
  for (const row of snapshot.journal) {
    if (!isFalseLike(row.undone) || !isFalseLike(row.discarded))
      throw new Error(`journal row ${row.id} carries undone/discarded state`);
    const payload = JSON.parse(String(row.payload ?? '{}')) as {
      commandJournal?: { journalSeq?: number };
      sketchDesignJournal?: { journalSeq?: number };
    };
    if (row.opType === 'commandJournal' && typeof payload.commandJournal?.journalSeq === 'number')
      commandJournalSeq.push(payload.commandJournal.journalSeq);
    if (row.opType === 'sketchDesignEdit' && typeof payload.sketchDesignJournal?.journalSeq === 'number')
      projectionSeq.push(payload.sketchDesignJournal.journalSeq);
  }
  return { commandJournalSeq, projectionSeq };
}

function expectSingleAspect(
  snapshot: SketchSqlSnapshot,
  sketchElementId: string,
  expected: { revision: number; designHash: string },
): void {
  expect(snapshot.designAspects, '每个 v2 草图恰有一个 SketchDesign aspect').toHaveLength(1);
  const aspect = snapshot.designAspects[0]!;
  expect(aspect.ownerId, 'SketchDesign aspect 必须属于目标 Sketch 元素').toBe(sketchElementId);
  expect(aspect.paramsVersion).toBe(2);
  expect(aspect.sketchRevision, 'aspect revision 必须与 RPC head 一致').toBe(expected.revision);
  expect(aspect.designHash, 'aspect designHash 必须与 RPC head 一致').toBe(expected.designHash);
  const definition = JSON.parse(String(aspect.definitionJson ?? '{}')) as {
    sketchId?: string;
    entities?: unknown[];
  };
  expect(definition.sketchId, 'definitionJson.sketchId 必须存在').toBeTruthy();
  expect(Array.isArray(definition.entities), 'definitionJson.entities 必须是数组').toBe(true);
}

function expectSketchRowMarkers(
  snapshot: SketchSqlSnapshot,
  sketchElementId: string,
  expected: { sketchId: string; revision: number; designHash: string; legacyParams: string },
): void {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch 行 ${sketchElementId} 必须存在`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion 必须为 2').toBe(2);
  expect(row!.sketchId, 'Sketch.sketchId 必须等于设计 sketchId').toBe(expected.sketchId);
  expect(row!.sketchRevision, 'Sketch.sketchRevision 必须等于 RPC head').toBe(expected.revision);
  expect(row!.designHash, 'Sketch.designHash 必须等于 RPC head').toBe(expected.designHash);
  expect(row!.params, 'v2 行 legacy params 必须逐字不变（零覆写）').toBe(expected.legacyParams);
}

function expectJournalSameSeq(snapshot: SketchSqlSnapshot, journalSeq: number): void {
  const heads = parseJournalHeads(snapshot);
  const latestCommand = heads.commandJournalSeq[heads.commandJournalSeq.length - 1];
  const latestProjection = heads.projectionSeq[heads.projectionSeq.length - 1];
  expect(latestCommand, '最新 CommandJournal 事件 seq 必须等于写入返回的 journalSeq').toBe(journalSeq);
  expect(latestProjection, '最新 sketchDesignEdit 投影 seq 必须与 CommandJournal 同 seq').toBe(journalSeq);
  expect(heads.commandJournalSeq.length, 'CommandJournal 事件数必须与投影数一致').toBe(
    heads.projectionSeq.length,
  );
}

interface OutputEnvelopeView {
  readonly row: OutputRecordRow;
  readonly record: {
    readonly sketchId: string;
    readonly sketchRevision: number;
    readonly designHash: string;
    readonly solvedHash: string;
    readonly outputHash: string;
    readonly outputRevision: number;
    readonly outputEligible: boolean;
    readonly output: {
      readonly regions: Array<{ readonly regionId: string; readonly signature: string; readonly area: number }>;
    };
  };
  readonly regions: Array<{ readonly regionId: string; readonly signature: string; readonly area: number }>;
}

/**
 * Strict 1.0.5 envelope oracle over MS ECSql truth. The record must be exactly
 * one aspect of the target sketch, mirror its pin columns byte-for-byte into
 * the canonical `recordJson`, carry canonical `lbid_` RegionIds and have a
 * persistent Naming `sketchRegion` record for every region.
 */
function expectOutputEnvelope(
  snapshot: SketchSqlSnapshot,
  sketchElementId: string,
  expected: {
    readonly sketchId: string;
    readonly revision: number;
    readonly designHash: string;
    readonly outputRevision?: number;
  },
): OutputEnvelopeView {
  expect(snapshot.outputRecords, '输出生产者启用时每个 v2 草图必须恰有一个 SketchOutputRecord').toHaveLength(1);
  const row = snapshot.outputRecords[0]!;
  expect(row.ownerId, 'SketchOutputRecord 必须属于目标 Sketch 元素').toBe(sketchElementId);
  expect(row.outputRecordVersion, 'outputRecordVersion 必须是 1.0.5 envelope').toBe(
    'sketch-output-record-v1',
  );
  expect(row.sketchId).toBe(expected.sketchId);
  expect(row.sketchRevision, 'output record revision 必须等于 RPC 返回 revision').toBe(
    expected.revision,
  );
  expect(row.designHash, 'output record designHash 必须等于 RPC 返回 designHash').toBe(
    expected.designHash,
  );
  expect(row.outputHash, 'outputHash 必须是 sha256:<64hex>').toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(row.solvedHash, 'solvedHash 必须是 sketch-solved-v1:<16hex>').toMatch(
    /^sketch-solved-v1:[0-9a-f]{16}$/,
  );
  expect(row.outputRevision, 'outputRevision 必须为正整数').toBeGreaterThanOrEqual(1);
  if (expected.outputRevision !== undefined) {
    expect(row.outputRevision, 'outputRevision 必须按每次输出写递增').toBe(expected.outputRevision);
  }
  expect(typeof row.recordJson, 'recordJson payload 必须存在').toBe('string');
  const record = JSON.parse(String(row.recordJson)) as OutputEnvelopeView['record'];
  expect(row.recordJson, 'recordJson 必须逐字节 canonical').toBe(sketchCanonicalJson(record));
  expect(row.outputHash).toBe(record.outputHash);
  expect(row.solvedHash).toBe(record.solvedHash);
  expect(row.outputRevision).toBe(record.outputRevision);
  expect(Boolean(row.outputEligible)).toBe(record.outputEligible);
  expect(record.sketchId).toBe(expected.sketchId);
  expect(record.sketchRevision).toBe(expected.revision);
  expect(record.designHash).toBe(expected.designHash);
  expect(Array.isArray(record.output.regions), 'recordJson.output.regions 必须是数组').toBe(true);
  for (const region of record.output.regions) {
    expect(region.regionId, 'RegionId 必须是 NamingService 的 canonical lbid_').toMatch(
      /^lbid_[0-9a-f]{32}$/,
    );
    expect(region.signature, 'region signature 必须版本化').toMatch(/^sketch-region-signature-v1:/);
    expect(
      snapshot.namedRecords.some(
        (entry) => entry.idKind === 'sketchRegion' && entry.stableId === region.regionId,
      ),
      `RegionId ${region.regionId} 必须有持久 Naming sketchRegion 记录`,
    ).toBe(true);
  }
  return { row, record, regions: record.output.regions };
}

function expectNoWrite(before: SketchSqlSnapshot, after: SketchSqlSnapshot, label: string): void {
  expect(after.sketchRows, `${label}：Sketch 行必须逐字不变`).toEqual(before.sketchRows);
  expect(after.designAspects, `${label}：SketchDesign aspect 必须逐字不变`).toEqual(
    before.designAspects,
  );
  expect(after.journal, `${label}：journal 必须逐字不变`).toEqual(before.journal);
  expect(after.namedRecords, `${label}：Naming 记录必须逐字不变`).toEqual(before.namedRecords);
  expect(after.outputRecords, `${label}：output 记录必须逐字不变`).toEqual(
    before.outputRecords,
  );
}

function createPointOp(opId: string, draftKey: string): SketchEditRequestV2['ops'][number] {
  return {
    kind: 'createEntity',
    opId,
    draftKey,
    entityClass: 'normal',
    geometry: { kind: 'point', position: { x: 1, y: 1 } },
  };
}

/** First hex digit flip of a canonical design hash (wrong-pin probe). */
function mutateDesignHash(hash: string): string {
  const prefix = 'sha256:';
  const body = hash.startsWith(prefix) ? hash.slice(prefix.length) : hash;
  const first = body[0]!;
  const flipped = first === '0' ? '1' : '0';
  return `${prefix}${flipped}${body.slice(1)}`;
}

// ---------------------------------------------------------------------------
// Web flag + client gate probe (no React UI click path)
// ---------------------------------------------------------------------------

interface WebGateProbeResult {
  readMode: string;
  editorMode: string;
  modeIssue: string | null;
  parsedKind: string;
  summaryEntityCount: number;
  shadowGate: { code: string; sendCalls: number };
  offGate: { code: string; sendCalls: number };
  enforce: {
    ok: boolean;
    code?: string;
    error?: string;
    sketchRevision?: number;
    designHash?: string;
    journalSeq?: number;
    idMap?: Array<{ draftKey: string; stableId: string; kind: string }>;
    requestPins?: { baseRevision: number; baseDesignHash: string; baseJournalSeq: number };
  };
}

async function webGateProbe(
  page: Page,
  args: {
    dbKey: string;
    scopeId: string;
    sessionId: string;
    rawDesign: unknown;
  },
): Promise<WebGateProbeResult> {
  return page.evaluate(async (input) => {
    // 非字面量路径：Node 侧 tsc 不解析浏览器模块。
    const readPath = '/src/modules/part-studio/internal/sketch-v2-readsurface.ts';
    const editorPath = '/src/modules/part-studio/internal/sketch-v2-editor.ts';
    const readMod = await import(readPath) as {
      resolveSketchV2Mode(): { mode: string; issue?: { code: string } };
      parseSketchDesignReadV2(raw: unknown, path?: string): {
        kind: string;
        design?: unknown;
        summary?: { entityCount: number };
        issue?: { code: string };
      };
    };
    const editorMod = await import(editorPath) as {
      resolveSketchV2EditorMode(): { mode: string; issue?: { code: string } };
      createSketchEditBatch(design: unknown, options?: unknown): {
        createEntity(input: unknown): unknown;
        build(): unknown;
      };
      commitSketchV2Edit(input: {
        mode: string;
        design?: unknown;
        request: unknown;
        send?: (request: unknown) => Promise<unknown>;
      }): Promise<{
        ok: boolean;
        code?: string;
        error?: string;
        sketchRevision?: number;
        designHash?: string;
        journalSeq?: number;
        idMap?: Array<{ draftKey: string; stableId: string; kind: string }>;
      }>;
    };

    const readMode = readMod.resolveSketchV2Mode();
    const editorMode = editorMod.resolveSketchV2EditorMode();
    const parsed = readMod.parseSketchDesignReadV2(input.rawDesign, 'e2e.sketchDesign');
    if (parsed.kind !== 'ready' || parsed.design === undefined || parsed.summary === undefined) {
      return {
        readMode: readMode.mode,
        editorMode: editorMode.mode,
        modeIssue: readMode.issue?.code ?? editorMode.issue?.code ?? null,
        parsedKind: parsed.kind,
        summaryEntityCount: -1,
        shadowGate: { code: parsed.issue?.code ?? 'not-ready', sendCalls: 0 },
        offGate: { code: parsed.issue?.code ?? 'not-ready', sendCalls: 0 },
        enforce: { ok: false, code: parsed.issue?.code ?? 'not-ready', error: 'client design parse failed' },
      };
    }

    const design = parsed.design;
    const app = (window as unknown as {
      __lubanE2EApp?: {
        callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
      };
    }).__lubanE2EApp;
    if (!app?.callFeatureRpc)
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    const send = (request: unknown): Promise<unknown> =>
      app.callFeatureRpc!('applySketchEdit', [input.dbKey, request, input.sessionId, input.scopeId]);

    // Pure client-gate probes: a shadow/off gate must never call send.
    let shadowSendCalls = 0;
    const shadowBuilder = editorMod.createSketchEditBatch(design, { batchId: 'e2e-shadow-probe' });
    shadowBuilder.createEntity({
      entityClass: 'normal',
      geometry: { kind: 'point', position: { x: 5, y: 5 } },
    });
    const shadowRequest = shadowBuilder.build();
    const shadowOutcome = await editorMod.commitSketchV2Edit({
      mode: 'shadow',
      design,
      request: shadowRequest,
      send: async () => {
        shadowSendCalls += 1;
        return { ok: false, code: 'should-not-send', error: 'shadow sent' };
      },
    });
    let offSendCalls = 0;
    const offOutcome = await editorMod.commitSketchV2Edit({
      mode: 'off',
      design,
      request: shadowRequest,
      send: async () => {
        offSendCalls += 1;
        return { ok: false, code: 'should-not-send', error: 'off sent' };
      },
    });

    // Enforce through the resolved build mode + the real page transport.
    const builder = editorMod.createSketchEditBatch(design, { batchId: 'e2e-web-create' });
    builder.createEntity({
      entityClass: 'normal',
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 20, y: 0 } },
    });
    builder.createEntity({
      entityClass: 'normal',
      geometry: { kind: 'circle', center: { x: 10, y: 10 }, radius: 3 },
    });
    const request = builder.build() as {
      baseRevision: number;
      baseDesignHash: string;
      baseJournalSeq: number;
    };
    const outcome = await editorMod.commitSketchV2Edit({
      mode: editorMode.mode,
      design,
      request,
      send,
    });

    return {
      readMode: readMode.mode,
      editorMode: editorMode.mode,
      modeIssue: readMode.issue?.code ?? editorMode.issue?.code ?? null,
      parsedKind: parsed.kind,
      summaryEntityCount: parsed.summary.entityCount,
      shadowGate: {
        code: shadowOutcome.ok ? 'unexpected-ok' : String(shadowOutcome.code),
        sendCalls: shadowSendCalls,
      },
      offGate: {
        code: offOutcome.ok ? 'unexpected-ok' : String(offOutcome.code),
        sendCalls: offSendCalls,
      },
      enforce: outcome.ok
        ? {
          ok: true,
          sketchRevision: outcome.sketchRevision,
          designHash: outcome.designHash,
          journalSeq: outcome.journalSeq,
          idMap: outcome.idMap,
          requestPins: {
            baseRevision: request.baseRevision,
            baseDesignHash: request.baseDesignHash,
            baseJournalSeq: request.baseJournalSeq,
          },
        }
        : { ok: false, code: String(outcome.code), error: outcome.error },
    };
  }, args);
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('Sketch v2 RPC true stack (read + enforce edit + negatives)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('getSketchDesign v2 + applySketchEdit create/update/delete + zero-write negatives', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();

    // 1) Real fixture through the isolated Hub fromBaseline path.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      // A NEW isolated Hub project per runner invocation (never the shared
      // live/other-e2e project); its B marker is written by resetFixtureImodel.
      projectName: PROJECT_NAME,
      imodelName: FIXTURE_IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    const lease = await borrowWriteLease(ctx, token, 'sketch-v2-e2e');
    console.log(`[sketch-v2] scope=${ctx.scopeId} dbKey=${ctx.dbKey} imodel=${seed.imodelId}`);
    expect(ctx.scopeId, '编辑器必须落在夹具的 Part Studio scope').toBe(SCOPE_ID);

    // 2) Discover the v2 sketch through the real list read.
    const summaries = await listSketches(page, ctx, ctx.scopeId);
    const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
    expect(v2Summaries.length, `scope ${ctx.scopeId} 必须有恰一个 v2 草图：${JSON.stringify(summaries)}`).toBe(1);
    const sketchElementId = v2Summaries[0]!.id;
    if (EXPECTED_SKETCH_ELEMENT_ID !== undefined)
      expect(sketchElementId, 'RPC 读到的草图元素 id 必须与夹具 manifest 一致').toBe(EXPECTED_SKETCH_ELEMENT_ID);
    console.log(`[sketch-v2] sketch element=${sketchElementId}`);

    // 3) Strict v2 read + fixture manifest cross-checks.
    const design = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    console.log(
      `[sketch-v2] read v2: id=${design.sketchId} rev=${design.sketchRevision} ` +
        `hash=${design.designHash} seq=${design.journalSeq} entities=${design.definition.entities.length}`,
    );
    expect(design.definition.entities, '夹具初始 v2 设计必须为空（greenfield）').toHaveLength(0);
    if (EXPECTED_SKETCH_ID !== undefined)
      expect(design.sketchId, 'getSketchDesign.sketchId 必须与夹具 manifest 一致').toBe(EXPECTED_SKETCH_ID);
    if (EXPECTED_DESIGN_HASH !== undefined)
      expect(design.designHash, 'getSketchDesign.designHash 必须与夹具 manifest 一致').toBe(
        EXPECTED_DESIGN_HASH,
      );
    if (EXPECTED_JOURNAL_SEQ !== undefined)
      expect(String(design.journalSeq), 'getSketchDesign.journalSeq 必须与夹具 manifest 一致').toBe(
        EXPECTED_JOURNAL_SEQ,
      );
    if (EXPECTED_LEGACY_PARAMS !== undefined)
      expect(design.definition.sketchId, 'definition.sketchId 必须等于读面 sketchId').toBe(
        design.sketchId,
      );

    // Node-side strict parse already happened in readDesign. Also confirm the
    // raw ECSql base state before any write.
    const beforeAny = await readSketchSql(page);
    expect(beforeAny.designAspects, '夹具必须已有恰一个 SketchDesign aspect').toHaveLength(1);
    expect(beforeAny.outputRecords, '夹具不得携带 output 记录').toEqual([]);
    const legacyParams = String(
      beforeAny.sketchRows.find((row) => row.id === sketchElementId)?.params ?? '',
    );
    expect(legacyParams.length, 'legacy params 必须非空（空草图 JSON）').toBeGreaterThan(0);
    if (EXPECTED_LEGACY_PARAMS !== undefined)
      expect(legacyParams, 'legacy params 必须与夹具 manifest 逐字一致').toBe(EXPECTED_LEGACY_PARAMS);
    expectJournalSameSeq(beforeAny, design.journalSeq);
    expectSketchRowMarkers(beforeAny, sketchElementId, {
      sketchId: design.sketchId,
      revision: design.sketchRevision,
      designHash: design.designHash,
      legacyParams,
    });
    console.log(`[sketch-v2][ecsql] base=${JSON.stringify(sqlEvidence(beforeAny, sketchElementId))}`);

    // 4) Web build flags + client gate: shadow/off zero-send, enforce real send.
    const rawDesign = await callFeatureRpc(page, 'getSketchDesign', [
      ctx.dbKey, sketchElementId, ctx.scopeId,
    ]);
    const web = await webGateProbe(page, {
      dbKey: ctx.dbKey,
      scopeId: ctx.scopeId,
      sessionId: lease.sessionId,
      rawDesign,
    });
    console.log(`[sketch-v2] web flags: read=${web.readMode} editor=${web.editorMode}`);
    expect(web.readMode, 'web build VITE_SKETCH_V2_MODE 必须为 enforce').toBe('enforce');
    expect(web.editorMode, 'web build VITE_SKETCH_V2_EDITOR 必须为 enforce').toBe('enforce');
    expect(web.modeIssue, '合法 flag 不得产生非法配置诊断').toBeNull();
    expect(web.parsedKind, 'web 客户端严格解析必须接受真实 getSketchDesign 结果').toBe('ready');
    expect(web.summaryEntityCount).toBe(0);
    expect(web.shadowGate, 'shadow 客户端门必须零发送').toEqual({
      code: 'web-sketch-v2-editor/shadow-no-write',
      sendCalls: 0,
    });
    expect(web.offGate, 'off 客户端门必须零发送').toEqual({
      code: 'web-sketch-v2-editor/editor-off',
      sendCalls: 0,
    });
    expect(web.enforce.ok, `web enforce 写入必须成功：${web.enforce.code ?? ''} ${web.enforce.error ?? ''}`).toBe(true);
    expect(web.enforce.requestPins, 'web 批次必须固定夹具 head 三基点').toEqual({
      baseRevision: design.sketchRevision,
      baseDesignHash: design.designHash,
      baseJournalSeq: design.journalSeq,
    });
    expect(web.enforce.idMap?.length, '创建批次必须返回 idMap').toBeGreaterThanOrEqual(2);
    const createdEntityIds = (web.enforce.idMap ?? [])
      .filter((entry) => entry.kind === 'entity')
      .map((entry) => entry.stableId);
    expect(createdEntityIds.length, 'idMap 必须含两个新实体身份').toBe(2);
    for (const id of createdEntityIds)
      expect(id, 'idMap stableId 必须是服务端 canonical lbid_').toMatch(/^lbid_[0-9a-f]{32}$/);
    console.log(
      `[sketch-v2] enforce create ok rev=${web.enforce.sketchRevision} seq=${web.enforce.journalSeq} ` +
        `idMap=${web.enforce.idMap?.length}`,
    );

    // ECSql after create: same-seq journal, markers, zero legacy overwrite.
    const afterCreate = await readSketchSql(page);
    expectSingleAspect(afterCreate, sketchElementId, {
      revision: web.enforce.sketchRevision!,
      designHash: web.enforce.designHash!,
    });
    expectSketchRowMarkers(afterCreate, sketchElementId, {
      sketchId: design.sketchId,
      revision: web.enforce.sketchRevision!,
      designHash: web.enforce.designHash!,
      legacyParams,
    });
    expectJournalSameSeq(afterCreate, web.enforce.journalSeq!);
    let createdEnvelope: OutputEnvelopeView | undefined;
    if (OUTPUT_ENFORCE) {
      createdEnvelope = expectOutputEnvelope(afterCreate, sketchElementId, {
        sketchId: design.sketchId,
        revision: web.enforce.sketchRevision!,
        designHash: web.enforce.designHash!,
        outputRevision: 1,
      });
      expect(
        createdEnvelope.regions.length,
        'line+circle 必须提取出封闭圆区域（RegionId 由 NamingService 持久分配）',
      ).toBeGreaterThanOrEqual(1);
      console.log(
        `[sketch-v2] output create: outputRevision=${createdEnvelope.record.outputRevision} ` +
          `regions=${createdEnvelope.regions.length} eligible=${createdEnvelope.record.outputEligible} ` +
          `regionIds=${createdEnvelope.regions.map((region) => region.regionId).join(',')}`,
      );
    } else {
      expect(afterCreate.outputRecords, 'SKETCH_V2_E2E_OUTPUT!=enforce：不得伪造 output 记录').toEqual([]);
    }
    console.log(`[sketch-v2][ecsql] after-create=${JSON.stringify(sqlEvidence(afterCreate, sketchElementId))}`);

    const design2 = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(design2.sketchRevision, '创建后 getSketchDesign revision 必须前进').toBe(
      web.enforce.sketchRevision,
    );
    expect(design2.journalSeq, '创建后 journalSeq 必须等于写入返回').toBe(web.enforce.journalSeq);
    expect(design2.definition.entities.map((entity) => entity.id).sort()).toEqual(
      [...createdEntityIds].sort(),
    );
    const lineEntity = design2.definition.entities.find((entity) => entity.geometry.kind === 'line');
    const circleEntity = design2.definition.entities.find((entity) => entity.geometry.kind === 'circle');
    expect(lineEntity, '设计中必须有新建 line').toBeTruthy();
    expect(circleEntity, '设计中必须有新建 circle').toBeTruthy();
    const lineId = lineEntity!.id;
    const circleId = circleEntity!.id;

    // 5) Update the line (second write, one edit txn).
    const updateRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design2.sketchId,
      baseRevision: design2.sketchRevision,
      baseDesignHash: design2.designHash,
      baseJournalSeq: design2.journalSeq,
      ops: [{
        kind: 'updateEntity',
        opId: 'e2e-update-line',
        entityId: lineId,
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 25, y: 5 } },
      }],
    };
    const updated = await applyEdit(page, ctx, updateRequest, lease.sessionId, ctx.scopeId);
    expect(updated.ok, `updateEntity 必须成功：${updated.ok ? '' : updated.error}`).toBe(true);
    if (!updated.ok) return;
    expect(updated.sketchRevision, 'update 后 revision 必须 +1').toBe(design2.sketchRevision + 1);
    expect(updated.idMap, 'update 不新建身份，idMap 必须为空').toEqual([]);
    console.log(`[sketch-v2] update ok rev=${updated.sketchRevision} seq=${updated.journalSeq}`);

    const design3 = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(design3.sketchRevision).toBe(updated.sketchRevision);
    expect(design3.designHash).toBe(updated.designHash);
    const updatedLine = design3.definition.entities.find((entity) => entity.id === lineId);
    expect(updatedLine, '更新后的 line 必须仍在设计中').toBeTruthy();
    expect(updatedLine!.geometry).toMatchObject({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 25, y: 5 },
    });
    const afterUpdate = await readSketchSql(page);
    expectSingleAspect(afterUpdate, sketchElementId, {
      revision: updated.sketchRevision,
      designHash: updated.designHash,
    });
    expectJournalSameSeq(afterUpdate, updated.journalSeq);
    expectSketchRowMarkers(afterUpdate, sketchElementId, {
      sketchId: design.sketchId,
      revision: updated.sketchRevision,
      designHash: updated.designHash,
      legacyParams,
    });
    if (OUTPUT_ENFORCE) {
      const updatedEnvelope = expectOutputEnvelope(afterUpdate, sketchElementId, {
        sketchId: design.sketchId,
        revision: updated.sketchRevision,
        designHash: updated.designHash,
        outputRevision: 2,
      });
      if (createdEnvelope !== undefined) {
        expect(
          updatedEnvelope.regions.map((region) => region.regionId),
          '未变化的圆区域必须复用同一持久 RegionId',
        ).toEqual(createdEnvelope.regions.map((region) => region.regionId));
      }
      console.log(
        `[sketch-v2] output update: outputRevision=${updatedEnvelope.record.outputRevision} ` +
          `regions=${updatedEnvelope.regions.length} eligible=${updatedEnvelope.record.outputEligible}`,
      );
    } else {
      expect(afterUpdate.outputRecords, 'output 未启用：update 后不得出现记录').toEqual([]);
    }

    // 6) Delete the circle (third write).
    const deleteRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design3.sketchId,
      baseRevision: design3.sketchRevision,
      baseDesignHash: design3.designHash,
      baseJournalSeq: design3.journalSeq,
      ops: [{ kind: 'deleteEntity', opId: 'e2e-delete-circle', entityId: circleId }],
    };
    const deleted = await applyEdit(page, ctx, deleteRequest, lease.sessionId, ctx.scopeId);
    expect(deleted.ok, `deleteEntity 必须成功：${deleted.ok ? '' : deleted.error}`).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.sketchRevision, 'delete 后 revision 必须再 +1').toBe(updated.sketchRevision + 1);
    console.log(`[sketch-v2] delete ok rev=${deleted.sketchRevision} seq=${deleted.journalSeq}`);

    const design4 = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(design4.sketchRevision).toBe(deleted.sketchRevision);
    expect(design4.definition.entities.map((entity) => entity.id)).toEqual([lineId]);
    const afterDelete = await readSketchSql(page);
    expectSingleAspect(afterDelete, sketchElementId, {
      revision: deleted.sketchRevision,
      designHash: deleted.designHash,
    });
    expectJournalSameSeq(afterDelete, deleted.journalSeq);
    expectSketchRowMarkers(afterDelete, sketchElementId, {
      sketchId: design.sketchId,
      revision: deleted.sketchRevision,
      designHash: deleted.designHash,
      legacyParams,
    });
    let deletedEnvelope: OutputEnvelopeView | undefined;
    if (OUTPUT_ENFORCE) {
      deletedEnvelope = expectOutputEnvelope(afterDelete, sketchElementId, {
        sketchId: design.sketchId,
        revision: deleted.sketchRevision,
        designHash: deleted.designHash,
        outputRevision: 3,
      });
      expect(
        deletedEnvelope.regions,
        '删除圆后仅剩开放 line：不得伪造封闭 region',
      ).toHaveLength(0);
      console.log(
        `[sketch-v2] output delete: outputRevision=${deletedEnvelope.record.outputRevision} ` +
          `regions=${deletedEnvelope.regions.length} eligible=${deletedEnvelope.record.outputEligible}`,
      );
    } else {
      expect(afterDelete.outputRecords, 'output 未启用：delete 后不得出现记录').toEqual([]);
    }
    console.log(`[sketch-v2][ecsql] after-delete=${JSON.stringify(sqlEvidence(afterDelete, sketchElementId))}`);

    // 7) Solver conflict/over-constrained: an unsatisfiable batch must fail
    // closed before any BIS write. Two distinct fixed points plus a coincident
    // between them have no solution; the created point/constraints of the
    // rejected batch must never persist (design head + ECSql byte-identical).
    const conflictBase = await readSketchSql(page);
    const lineVertices = design4.definition.vertices.filter(
      (vertex) => vertex.ownerEntityId === lineId,
    );
    const lineStartVertex = lineVertices.find((vertex) => vertex.role === 'start');
    expect(lineStartVertex, `line ${lineId} 必须暴露 start 顶点`).toBeTruthy();
    if (lineStartVertex === undefined) return;
    const conflictPointOp: SketchEditRequestV2['ops'][number] = {
      kind: 'createEntity',
      opId: 'e2e-conflict-point-op',
      draftKey: 'e2e-conflict-point',
      entityClass: 'normal',
      geometry: { kind: 'point', position: { x: 10, y: 10 } },
    };
    const conflictRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design4.sketchId,
      baseRevision: design4.sketchRevision,
      baseDesignHash: design4.designHash,
      baseJournalSeq: design4.journalSeq,
      ops: [
        conflictPointOp,
        {
          kind: 'createConstraint',
          opId: 'e2e-conflict-fix-point-op',
          draftKey: 'e2e-conflict-fix-point',
          constraintKind: 'fix',
          bindings: [{
            ref: { kind: 'draftVertex', draftKey: 'e2e-conflict-point', role: 'point' },
            role: 'point',
          }],
        },
        {
          kind: 'createConstraint',
          opId: 'e2e-conflict-fix-line-op',
          draftKey: 'e2e-conflict-fix-line',
          constraintKind: 'fix',
          bindings: [{
            ref: {
              kind: 'vertex',
              entityId: lineId,
              vertexId: lineStartVertex.id,
              role: 'start',
            },
            role: 'point',
          }],
        },
        {
          kind: 'createConstraint',
          opId: 'e2e-conflict-coincident-op',
          draftKey: 'e2e-conflict-coincident',
          constraintKind: 'coincident',
          bindings: [
            {
              ref: { kind: 'draftVertex', draftKey: 'e2e-conflict-point', role: 'point' },
              role: 'point',
            },
            {
              ref: {
                kind: 'vertex',
                entityId: lineId,
                vertexId: lineStartVertex.id,
                role: 'start',
              },
              role: 'point',
            },
          ],
        },
      ],
    };
    // Raw response first: if the shared strict parser rejected the
    // solver-conflict envelope, that rejection is itself evidence and must be
    // reported, not hidden (the raw line is logged before parsing).
    const conflictRaw = await callFeatureRpc(page, 'applySketchEdit', [
      ctx.dbKey, conflictRequest, lease.sessionId, ctx.scopeId,
    ]);
    console.log(`[sketch-v2][solver-conflict] response=${JSON.stringify(conflictRaw)}`);
    const conflictResult = parseSketchEditResultV2(conflictRaw, 'e2e.applySketchEdit.conflict');
    expect(conflictResult.ok, 'solver 冲突/过约束必须被拒收（不得伪成功）').toBe(false);
    if (conflictResult.ok) return;
    // Public DTO code: the private persistence `sketch/solve-overconstraint`
    // failure maps to the contract-listed `sketch/edit-batch-invalid`; the
    // internal stable code and the zero-write statement stay visible in `error`
    // (never a generic success or a silent partial write).
    expect(conflictResult.code, 'solver 冲突公共稳定码').toBe('sketch/edit-batch-invalid');
    expect(conflictResult.error, 'fail-closed 错误必须暴露 solver 过约束稳定码与零写声明').toMatch(
      /^sketch\/solve-overconstraint: /,
    );
    expect(conflictResult.error, 'fail-closed 错误必须声明零写').toContain('zero write');
    const conflictDiagnosticCodes = (conflictResult.diagnostics ?? []).map((entry) => entry.code);
    const afterConflict = await readSketchSql(page);
    expectNoWrite(conflictBase, afterConflict, 'solver conflict');
    const designAfterConflict = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(designAfterConflict.sketchRevision, '冲突拒收后 revision 必须不变').toBe(
      design4.sketchRevision,
    );
    expect(designAfterConflict.designHash, '冲突拒收后 designHash 必须不变').toBe(design4.designHash);
    expect(designAfterConflict.journalSeq, '冲突拒收后 journalSeq 必须不变').toBe(design4.journalSeq);
    console.log(
      `[sketch-v2] solver conflict rejected: code=${conflictResult.code} ` +
        `diagnostics=${conflictDiagnosticCodes.join(',')} error=${conflictResult.error}; ` +
        `rev/hash/seq unchanged, zero write`,
    );

    // 8) Negative probes: stale revision / wrong designHash / wrong scope.
    // Each must fail closed and leave the whole BIS snapshot byte-identical.
    const zeroWriteBase = await readSketchSql(page);
    const staleRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design4.sketchId,
      baseRevision: design4.sketchRevision - 1,
      baseDesignHash: design4.designHash,
      baseJournalSeq: design4.journalSeq,
      ops: [createPointOp('e2e-stale-op', 'e2e-stale-draft')],
    };
    const staleResult = await applyEdit(page, ctx, staleRequest, lease.sessionId, ctx.scopeId);
    expect(staleResult.ok, 'stale revision 必须被拒收').toBe(false);
    expect(!staleResult.ok && staleResult.code, 'stale revision 稳定码').toBe('sketch/base-stale');
    expectNoWrite(zeroWriteBase, await readSketchSql(page), 'stale revision');
    console.log('[sketch-v2] stale revision rejected: sketch/base-stale; zero write');

    const wrongHashRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design4.sketchId,
      baseRevision: design4.sketchRevision,
      baseDesignHash: mutateDesignHash(design4.designHash),
      baseJournalSeq: design4.journalSeq,
      ops: [createPointOp('e2e-hash-op', 'e2e-hash-draft')],
    };
    const wrongHashResult = await applyEdit(page, ctx, wrongHashRequest, lease.sessionId, ctx.scopeId);
    expect(wrongHashResult.ok, 'wrong designHash 必须被拒收').toBe(false);
    expect(!wrongHashResult.ok && wrongHashResult.code, 'wrong designHash 稳定码').toBe('sketch/base-stale');
    expectNoWrite(zeroWriteBase, await readSketchSql(page), 'wrong designHash');
    console.log('[sketch-v2] wrong designHash rejected: sketch/base-stale; zero write');

    const crossScopeRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design4.sketchId,
      baseRevision: design4.sketchRevision,
      baseDesignHash: design4.designHash,
      baseJournalSeq: design4.journalSeq,
      ops: [createPointOp('e2e-scope-op', 'e2e-scope-draft')],
    };
    const crossScopeResult = await applyEdit(
      page,
      ctx,
      crossScopeRequest,
      lease.sessionId,
      `${ctx.scopeId}-other-scope`,
    );
    expect(crossScopeResult.ok, 'cross-scope 写入必须被拒收').toBe(false);
    expect(!crossScopeResult.ok && crossScopeResult.code, 'cross-scope 稳定码').toBe('sketch/not-v2');
    expectNoWrite(zeroWriteBase, await readSketchSql(page), 'cross-scope');
    console.log('[sketch-v2] cross-scope rejected: sketch/not-v2; zero write');

    const wrongWorkspaceResult = await applyEdit(
      page,
      ctx,
      { ...crossScopeRequest, ops: [createPointOp('e2e-ws-op', 'e2e-ws-draft')] },
      lease.sessionId,
      undefined,
    );
    expect(wrongWorkspaceResult.ok, 'wrong workspace（legacy scope）写入必须被拒收').toBe(false);
    const wrongWorkspaceCode = wrongWorkspaceResult.ok ? '' : wrongWorkspaceResult.code;
    expect(
      ['sketch/internal', 'sketch/invalid-request'],
      `wrong workspace 必须稳定 fail-closed（实得 ${wrongWorkspaceCode}）`,
    ).toContain(wrongWorkspaceCode);
    if (!wrongWorkspaceResult.ok) {
      expect(wrongWorkspaceResult.error, 'fail-closed 错误必须声明零写').toContain('zero write');
    }
    expectNoWrite(zeroWriteBase, await readSketchSql(page), 'wrong workspace');
    console.log(`[sketch-v2] legacy-scope workspace rejected: ${wrongWorkspaceCode}; zero write`);

    const designAfterNegatives = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(designAfterNegatives.sketchRevision).toBe(design4.sketchRevision);
    expect(designAfterNegatives.designHash).toBe(design4.designHash);

    // 9) Push + full reopen: persisted in the iModel, not in-memory only.
    await flushPendingChanges(page, 'sketch-v2 e2e push before reopen');
    const changesetsResponse = await request.get(`/imodels/${seed.imodelId}/changesets?$top=50`, {
      headers: authHeaders(token),
    });
    expect(changesetsResponse.ok(), `changeset 列表查询失败：HTTP ${changesetsResponse.status()}`).toBe(true);
    const changesetsBody = (await changesetsResponse.json()) as
      | { changesets?: Array<{ id?: string; index?: number; description?: string }> }
      | Array<{ id?: string; index?: number; description?: string }>;
    const changesets = Array.isArray(changesetsBody)
      ? changesetsBody
      : (changesetsBody.changesets ?? []);
    const headChangeset = changesets.reduce<{ id?: string; index?: number } | undefined>(
      (max, row) => (max === undefined || (row.index ?? -1) > (max.index ?? -1) ? row : max),
      undefined,
    );
    console.log(
      `[sketch-v2][hub] changesets=${JSON.stringify(changesets.map((row) => ({
        index: row.index,
        id: row.id,
        description: row.description,
      })))}`,
    );
    // fromBaseline does not list a synthetic index-0 row; the Hub list here is
    // the real pushed changeset(s). Require the push description we sent.
    expect(changesets.length, 'push 后 Hub 必须列出至少一次 changeset').toBeGreaterThanOrEqual(1);
    expect(headChangeset?.index, 'Hub changeset head 必须前进').toBeGreaterThanOrEqual(1);
    expect(
      changesets.some((row) => row.description === 'sketch-v2 e2e push before reopen'),
      'Hub 必须记录本次 push 的描述',
    ).toBe(true);

    const ctx2 = await openSeedImodelEditor(page, seed);
    console.log(`[sketch-v2] reopened scope=${ctx2.scopeId} hubHead=${headChangeset?.id}`);
    const designReopen = await readDesign(page, ctx2, sketchElementId, ctx2.scopeId);
    expect(designReopen.sketchId).toBe(design.sketchId);
    expect(designReopen.sketchRevision).toBe(design4.sketchRevision);
    expect(designReopen.designHash).toBe(design4.designHash);
    expect(designReopen.journalSeq).toBe(design4.journalSeq);
    expect(designReopen.definition.entities.map((entity) => entity.id)).toEqual([lineId]);
    const afterReopen = await readSketchSql(page);
    expectSingleAspect(afterReopen, sketchElementId, {
      revision: design4.sketchRevision,
      designHash: design4.designHash,
    });
    expectJournalSameSeq(afterReopen, design4.journalSeq);
    expectSketchRowMarkers(afterReopen, sketchElementId, {
      sketchId: design.sketchId,
      revision: design4.sketchRevision,
      designHash: design4.designHash,
      legacyParams,
    });
    if (OUTPUT_ENFORCE) {
      const reopenedEnvelope = expectOutputEnvelope(afterReopen, sketchElementId, {
        sketchId: design.sketchId,
        revision: design4.sketchRevision,
        designHash: design4.designHash,
        outputRevision: 3,
      });
      expect(reopenedEnvelope.regions, '重开后最后输出仍是无 region 的开放 line').toHaveLength(0);
      if (deletedEnvelope !== undefined) {
        expect(reopenedEnvelope.row.id, '重开后 output aspect 身份不变').toBe(deletedEnvelope.row.id);
        expect(reopenedEnvelope.row.outputHash, '重开后 outputHash 不变').toBe(
          deletedEnvelope.row.outputHash,
        );
        expect(reopenedEnvelope.row.recordJson, '重开后 recordJson 逐字节不变').toBe(
          deletedEnvelope.row.recordJson,
        );
      }
      console.log(
        `[sketch-v2] output reopen: outputRevision=${reopenedEnvelope.record.outputRevision} ` +
          `regions=${reopenedEnvelope.regions.length} outputHash=${reopenedEnvelope.row.outputHash}`,
      );
    } else {
      expect(afterReopen.outputRecords, '重开后 output 记录仍必须为零').toEqual([]);
    }
    console.log(`[sketch-v2][ecsql] after-reopen=${JSON.stringify(sqlEvidence(afterReopen, sketchElementId))}`);

    // 10) Output/Region 1.0.5 — PASS when explicitly enabled, else NOT RUN.
    if (OUTPUT_ENFORCE) {
      test.info().annotations.push({
        type: 'PASS',
        description:
          'SketchOutputRecord/RegionId 1.0.5: applySketchEdit ran the output producer after each ' +
          'committed design edit in a second internal transaction; MS ECSql shows exactly one ' +
          'canonical envelope per edit with pinned revision/designHash/solvedHash/outputHash, ' +
          'persistent lbid_ RegionIds and matching Naming sketchRegion records; zero-write ' +
          'negatives did not change the record, and the pushed/reopened record is byte-identical.',
      });
    } else {
      test.info().annotations.push({
        type: 'NOT RUN',
        description:
          'SketchOutputRecord/RegionId on this RPC path was not asserted because ' +
          'SKETCH_V2_E2E_OUTPUT was not enforce. The run asserts zero output rows instead of ' +
          'fabricating one.',
      });
      console.log(
        '[sketch-v2] OUTPUT NOT RUN: SKETCH_V2_E2E_OUTPUT!=enforce; zero SketchOutputRecord rows asserted',
      );
    }

    console.log(
      '[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives ' +
        '(incl. solver conflict) + reopen' +
        (OUTPUT_ENFORCE ? ' + 1.0.5 output/Region ECSql' : ''),
    );
  });
});
