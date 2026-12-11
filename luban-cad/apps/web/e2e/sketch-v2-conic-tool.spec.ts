/**
 * C13-W1 `Sketch.Conic` true-stack UI e2e (build-time gated product registration,
 * 2026-12-09).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + real isolated imodelhub + real
 *   modeling-server host process. The document is the real SK-C13 1.0.5
 *   greenfield v2-sketch fixture (one scoped Part Studio with one empty v2
 *   sketch), uploaded through the isolated Hub `fromBaseline` path and opened as
 *   a real MS briefcase. The fixture is NOT seeded/modified before the tool
 *   interactions.
 * - Build-time gated product registration (Owner 2026-12-09 D-C13-1 B): this
 *   Vite server runs `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE=enforce`,
 *   so the product's `registerSketchTools()` conditionally registers
 *   `Sketch.Conic`; the `sketchConic` capability stays `gated` (registration ≠
 *   enablement). This spec first proves the tool is registered and the
 *   capability gated on the real page, then dynamically imports
 *   `/src/modules/part-studio/tools/sketch/SketchConicTool.ts` (Vite dev source)
 *   to instrument the live prototype (it only calls
 *   `IModelApp.tools.register(...)` through the existing `VITE_E2E_HOOKS=true`
 *   bridge if the product page did not register it). It also mirrors the ribbon
 *   activation marker in `store.tool.activeToolId` (the same field the ribbon
 *   writes before `IModelApp.tools.run`) so the v2 entity picker drops pointer
 *   interaction while the drawing tool owns the canvas.
 *   No E2E-only product hook was added; no ribbon entry or capability changed.
 * - Proofs on the real UI path:
 *   * tool starts (`activeTool.toolId === 'Sketch.Conic'`, valid `plane`,
 *     `isDynamicsStarted`);
 *   * 3 real data-button clicks start -> end -> control; per-stage prompts and
 *     rho default 0.5 are visible in the production `sketch-tool-feedback`
 *     overlay; keyboard input 0.3 is accepted by `onKeyTransition`; the third
 *     click enters the rho confirmation phase (anchors preserved, no write),
 *     Enter confirms (Owner D-C13-2 B + D2-a);
 *   * live preview is the real `PrimitiveTool` dynamics path: the spec
 *     instruments (page-only) `SketchConicTool.prototype.onDynamicFrame` and
 *     counts the `DynamicsContext.addGraphic` graphics it adds while anchors are
 *     present (sampled conic + dashed control polygon);
 *   * exactly one commit: one transport `applySketchEdit` request (the MS
 *     stateful RPC travels over the page's authenticated `/ipc` WebSocket),
 *     whose body carries exactly one `createEntity` conic op with no client
 *     identity and rho 0.3; server revision +1, one new conic entity, one
 *     journal change, an output record change; the design entity/vertex IDs are
 *     canonical server `lbid_` values and the merged server idMap contains
 *     exactly those stable IDs (start/end/control vertices included);
 *   * the committed curve is visible through the production display overlay
 *     (`sketch-v2-display` curve/vertex counts) and the production display model
 *     carries the server `lbid_`; screenshots are written only to a run-local
 *     temp directory;
 *   * invalid rho 2.9 preserves the three selected anchors in the confirmation
 *     phase and produces zero design/output/journal/Naming writes, zero write
 *     RPC, and a visible tool error notification; start=end stays fail-closed
 *     zero-write and clears the candidate anchors;
 *   * right-click cancel of a 2-anchor draft and Escape exit produce zero
 *     writes;
 *   * write-target pin (W1 hardening): a fresh tool start pins the store
 *     sketch element id; switching the store active-sketch id after install and
 *     clicking surfaces the stable write-target-changed error, exits the tool,
 *     and leaves BIS/RPC untouched. The greenfield fixture has one sketch, so
 *     this is the store identity the tool pins (the same authority the tree
 *     entry writes), not a second real sketch opened through the tree;
 *   * v2 right-click canvas menu: with the tool active, the first menu item is
 *     the exit item「退出 圆锥」(partStudio.sketch.blankMenuExitTool); clicking
 *     it exits the tool with zero design/output writes;
 *   * optional undo/redo cells (product default stays off):
 *     - `SKETCH_V2_CONIC_UNDO=on` with the isolated MS
 *       SKETCH_V2_OUTPUT_UNDO_GROUP=on + output enforce: exactly one standard
 *       Undo reverts BOTH the conic design entity (Sketch row
 *       revision/designHash + SketchDesign aspect) and the
 *       SketchOutputRecord/output revision as one operation; one standard Redo
 *       restores both;
 *     - `SKETCH_V2_CONIC_UNDO=baseline` with the flag off: two standard Undos
 *       are required (undo 1 reverts only the SketchOutputRecord/output
 *       revision, undo 2 reverts the design), and two Redos restore them in the
 *       inverse order (design then output);
 *     other flag-off runs skip this cell (NOT RUN);
 *   * v1 overlays (legacy picker/annotations/constraints/dimension) are not
 *     mounted in v2 mode.
 * - NOT tested here (honest): solved/Region/DOF display, drag editing, product
 *   registration/capability flip, and off-mode regression. One-undo is only
 *   claimed when the optional isolated flag-on cell above actually ran; it is
 *   never claimed for the flag-off product default.
 *
 * Run through `scripts/e2e-sketch-v2-conic-tool.ps1` (isolated stack only):
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT at the isolated stack
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 *   optional manifest cross-checks: E2E_SKETCH_V2_SKETCH_ELEMENT_ID /
 *     _SKETCH_ID / _DESIGN_HASH / _JOURNAL_SEQ
 *
 * This spec does not commit, publish or change product code.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  sketchVertexRoleForEntity,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_CONIC_PROJECT_NAME
  ?? `E2E Sketch V2 Conic Tool ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_CONIC_IMODEL_NAME ?? 'E2E Sketch V2 Conic Seed';
const EXPECTED_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const SHOT_DIR = process.env.SKETCH_V2_CONIC_SHOT_DIR ?? '';
/** Optional one-undo UI check; only valid when the isolated MS runs
 * `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + output enforce (harness `C13_UNDO_GROUP=on`).
 * Product defaults stay off. */
const UNDO_GROUP_CHECK = process.env.SKETCH_V2_CONIC_UNDO === 'on';
/** Flag-off two-step baseline: one undo reverts only the output record, a
 * second undo reverts the design; redo restores the design then the output.
 * Only valid when the isolated MS runs `SKETCH_V2_OUTPUT_UNDO_GROUP=off`. */
const UNDO_BASELINE_CHECK = process.env.SKETCH_V2_CONIC_UNDO === 'baseline';

const TOOL_ID = 'Sketch.Conic';

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// Page transport (the page's own authenticated RPC session)
// ---------------------------------------------------------------------------

/**
 * Node-side deadline for page.evaluate probes. `page.evaluate` has no default
 * timeout; an isolated MS restart closes the page's /ipc session and the
 * in-page RPC/ECSql promise can hang for the whole test budget. Fail fast with
 * a truthful diagnosis instead.
 */
async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms (isolated MS restarted or IPC session lost?)`)),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
  return withTimeout(page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    return host.callFeatureRpc(m, a);
  }, { method, args }), 30_000, `feature RPC ${method}`);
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
): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'listSketches must return an array').toBe(true);
  return raw as SketchSummaryLike[];
}

/** Strict `getSketchDesign` read (shared parser on the Node side). */
async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchId: string,
): Promise<SketchDesignV2Read> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchId, ctx.scopeId]);
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.conic.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign must be a v2 design, got ${parsed.kind}` +
        `${parsed.kind === 'unavailable' ? ` ${parsed.code}` : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  expect(parsed.designHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(Number.isSafeInteger(parsed.sketchRevision) && parsed.sketchRevision > 0).toBe(true);
  return parsed;
}

// ---------------------------------------------------------------------------
// BIS / journal snapshot (open briefcase = zero-write oracle)
// ---------------------------------------------------------------------------

interface BisSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  journal: Array<Record<string, unknown>>;
  namedRecords: Array<Record<string, unknown>>;
  outputRecords: Array<Record<string, unknown>>;
}

async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
  return withTimeout(page.evaluate(async () => {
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
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

function expectNoBisWrite(before: BisSnapshot, after: BisSnapshot, label: string): void {
  expect(after.sketchRows, `${label}: Sketch row must be unchanged`).toEqual(before.sketchRows);
  expect(after.designAspects, `${label}: SketchDesign aspect must be unchanged`).toEqual(before.designAspects);
  expect(after.journal, `${label}: CommandJournal/projection must be unchanged`).toEqual(before.journal);
  expect(after.namedRecords, `${label}: Naming rows must be unchanged`).toEqual(before.namedRecords);
  expect(after.outputRecords, `${label}: SketchOutputRecord must be unchanged`).toEqual(before.outputRecords);
}

// ---------------------------------------------------------------------------
// SketchOutputRecord read surface (the product's own BIS truth)
// ---------------------------------------------------------------------------

interface OutputRecordView {
  row: Record<string, unknown>;
  /** Parsed `RecordJson`; the output envelope lives under `.output`. */
  record: Record<string, unknown> | null;
}

function parseRecordJson(value: unknown): Record<string, unknown> | null {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

function outputRecordOf(snapshot: BisSnapshot): OutputRecordView | null {
  const row = snapshot.outputRecords[0];
  if (row === undefined) return null;
  return { row, record: parseRecordJson(row.recordJson) };
}

/** `output.regions` of the record (empty array when absent). */
function regionsOfRecord(view: OutputRecordView | null): Array<Record<string, unknown>> {
  const output = view?.record?.output;
  if (output === null || typeof output !== 'object' || Array.isArray(output)) return [];
  const regions = (output as { regions?: unknown }).regions;
  if (!Array.isArray(regions)) return [];
  return regions.filter(
    (region): region is Record<string, unknown> =>
      region !== null && typeof region === 'object' && !Array.isArray(region),
  );
}

interface RegionIdentity {
  regionId: string;
  signature: string;
  loopCount: number;
}

/** Persistent Region identity from the output record; null unless exactly one region. */
function regionIdentityOf(view: OutputRecordView | null): RegionIdentity | null {
  const regions = regionsOfRecord(view);
  if (regions.length !== 1) return null;
  const region = regions[0]!;
  if (typeof region.regionId !== 'string' || typeof region.signature !== 'string') return null;
  return {
    regionId: region.regionId,
    signature: region.signature,
    loopCount: Array.isArray(region.loops) ? region.loops.length : -1,
  };
}

interface DesignHead {
  revision: number;
  entityCount: number;
  hash: string;
}

function designHeadOf(read: SketchDesignV2Read): DesignHead {
  return {
    revision: read.sketchRevision,
    entityCount: read.definition.entities.length,
    hash: read.designHash,
  };
}

// ---------------------------------------------------------------------------
// Transport spy (product RPC goes over HTTP; the page E2E bridge is not used)
// ---------------------------------------------------------------------------

interface CapturedVertexAttachment {
  role: unknown;
  targetKind: string | null;
  entityId: string | null;
  vertexId: string | null;
  targetRole: unknown;
}

interface CapturedSketchEdit {
  opKinds: string[];
  geometryKinds: string[];
  entityHasClientId: boolean;
  requestVersion: number | null;
  rho: number | null;
  /** C13 attach: derived `createEntity.vertexAttachments` (targets only, no raw body). */
  attachments: CapturedVertexAttachment[];
}

interface TransportSpy {
  applySketchEdit: CapturedSketchEdit[];
  otherWrites: string[];
}

/**
 * Design-write operations only. `saveChanges`/`pushChanges` are excluded on
 * purpose: they are the normal briefcase flush transport, not a second design
 * write channel.
 */
const WRITE_OPERATIONS = new Set([
  'applyFeatureOp',
  'applyFeatureOps',
  'updateSketch',
  'updateSketchConstraint',
  'insertSketch',
  'deleteSketch',
  'deleteFeature',
]);

function operationOf(url: string): string | undefined {
  // BentleyCloud RPC operation is the last path segment: `<Interface>-<ver>-<operation>`.
  const segment = url.split(/[?#]/, 1)[0]?.split('/').pop() ?? '';
  const match = /([A-Za-z0-9_]+)$/.exec(segment);
  return match?.[1];
}

function emptySketchEdit(): CapturedSketchEdit {
  return {
    opKinds: [],
    geometryKinds: [],
    entityHasClientId: false,
    requestVersion: null,
    rho: null,
    attachments: [],
  };
}

/** Derive the C13 attach targets from `op.vertexAttachments` (facts only). */
function deriveAttachments(op: Record<string, unknown> | undefined): CapturedVertexAttachment[] {
  const raw = op?.vertexAttachments;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): CapturedVertexAttachment[] => {
    if (entry === null || typeof entry !== 'object') return [];
    const record = entry as { role?: unknown; target?: Record<string, unknown> };
    const target = record.target !== null && typeof record.target === 'object'
      ? record.target
      : undefined;
    return [{
      role: record.role ?? null,
      targetKind: typeof target?.kind === 'string' ? target.kind : null,
      entityId: typeof target?.entityId === 'string' ? target.entityId : null,
      vertexId: typeof target?.vertexId === 'string' ? target.vertexId : null,
      targetRole: target?.role ?? null,
    }];
  });
}

/**
 * Best-effort structured extraction of the v2 SketchEditRequestV2 from a
 * transport payload (HTTP body or IPC WS frame). The RPC frame shape may nest
 * the parameters as JSON text; walk the structure and re-parse JSON-looking
 * strings. Returns only derived facts (never the raw body).
 */
function deriveSketchEditFromText(text: string): CapturedSketchEdit {
  const empty = emptySketchEdit();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return empty;
  }
  const findRequest = (value: unknown, depth: number): Record<string, unknown> | undefined => {
    if (depth > 8 || value === null) return undefined;
    if (Array.isArray(value)) {
      for (const item of value) {
        const hit = findRequest(item, depth + 1);
        if (hit !== undefined) return hit;
      }
      return undefined;
    }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (record.requestVersion === 2 && Array.isArray(record.ops)) return record;
      for (const key of Object.keys(record)) {
        const hit = findRequest(record[key], depth + 1);
        if (hit !== undefined) return hit;
      }
      return undefined;
    }
    if (typeof value === 'string' && value.includes('"requestVersion"')) {
      try {
        return findRequest(JSON.parse(value) as unknown, depth + 1);
      } catch {
        return undefined;
      }
    }
    return undefined;
  };
  const editRequest = findRequest(parsed, 0);
  if (editRequest === undefined) return empty;
  const ops = editRequest.ops as Array<Record<string, unknown>>;
  const derived: CapturedSketchEdit = {
    ...empty,
    requestVersion: 2,
    opKinds: ops.map((op) => String(op.kind ?? '')),
  };
  const op = ops[0];
  if (op !== undefined) {
    derived.attachments = deriveAttachments(op);
    derived.entityHasClientId = op.id !== undefined || op.stableId !== undefined;
    const geometry = op.geometry as Record<string, unknown> | undefined;
    if (geometry !== undefined) {
      derived.geometryKinds = [String(geometry.kind ?? '')];
      if (typeof geometry.rho === 'number') derived.rho = geometry.rho;
    }
  }
  return derived;
}

function payloadText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  if (payload instanceof ArrayBuffer) return Buffer.from(payload).toString('utf8');
  return String(payload);
}

/**
 * Product writes in this app travel over the authenticated `/ipc` WebSocket
 * (the MS denies stateful RPC over plain HTTP), so the transport oracle is the
 * sent-frame stream. HTTP is also inspected defensively; both feed the same
 * counters. Only derived facts are kept in memory.
 */
function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = { applySketchEdit: [], otherWrites: [] };
  const inspect = (text: string): void => {
    if (text.includes('applySketchEdit')) {
      spy.applySketchEdit.push(deriveSketchEditFromText(text));
      return;
    }
    for (const operation of WRITE_OPERATIONS) {
      if (text.includes(operation)) {
        spy.otherWrites.push(operation);
        return;
      }
    }
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      inspect(payloadText(frame.payload));
    });
  });
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('applySketchEdit')) {
      spy.applySketchEdit.push(deriveSketchEditFromText(request.postData() ?? ''));
      return;
    }
    const operation = operationOf(url);
    if (operation !== undefined && WRITE_OPERATIONS.has(operation)) spy.otherWrites.push(operation);
  });
  return spy;
}

// ---------------------------------------------------------------------------
// Page probes: tool instance, sketch system, notifications, store marker
// ---------------------------------------------------------------------------

interface ConicDynStats {
  frames: number;
  framesWithAnchors: number;
  graphics: number;
  /** Instrumented data-button entries (page-only prototype probe). */
  dataDowns?: number;
  /** `_writeTargetChanged()` evaluated at data-button entry. */
  writeTargetChangedAtDown?: boolean | null;
}

interface ConicToolProbe {
  toolId: string | null;
  planeReady: boolean;
  dynamicsStarted: boolean;
  /** Store sketch element id pinned at post-install (write target). */
  pinnedSketchId: string | null;
  /** `_writeTargetChanged()` evaluated at probe time. */
  writeTargetChangedNow: boolean | null;
  /** Tool phase: drawing | confirming. */
  phase: string | null;
  anchors: number;
  rhoText: string | null;
  rhoEdited: boolean | null;
  stats: ConicDynStats | null;
  /** C13 attach: per-anchor resolved attachment (null = plain plane pick). */
  attachments: Array<CapturedVertexAttachment | null>;
}

async function readToolProbe(page: Page): Promise<ConicToolProbe> {
  return withTimeout(page.evaluate(() => {
    const cf = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            toolAdmin?: { activeTool?: Record<string, unknown> };
            _toolAdmin?: { activeTool?: Record<string, unknown> };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const app = cf?.IModelApp;
    const admin = app?.toolAdmin ?? app?._toolAdmin;
    const tool = admin?.activeTool as Record<string, unknown> | undefined;
    const stats = tool?.__e2eConicStats as ConicDynStats | undefined;
    let writeTargetChangedNow: boolean | null = null;
    try {
      const evaluate = tool?._writeTargetChanged as (() => boolean) | undefined;
      if (typeof evaluate === 'function') writeTargetChangedNow = evaluate.call(tool);
    } catch {
      writeTargetChangedNow = null;
    }
    const rawAttachments = Array.isArray(tool?._anchorAttachments)
      ? (tool._anchorAttachments as unknown[])
      : [];
    const attachments = rawAttachments.map((entry) => {
      if (entry === null || typeof entry !== 'object') return null;
      const record = entry as { role?: unknown; target?: Record<string, unknown> };
      const target = record.target !== null && typeof record.target === 'object'
        ? record.target
        : undefined;
      return {
        role: record.role ?? null,
        targetKind: typeof target?.kind === 'string' ? target.kind : null,
        entityId: typeof target?.entityId === 'string' ? target.entityId : null,
        vertexId: typeof target?.vertexId === 'string' ? target.vertexId : null,
        targetRole: target?.role ?? null,
      };
    });
    return {
      toolId: typeof tool?.toolId === 'string' ? tool.toolId : null,
      planeReady: tool?._plane !== undefined,
      dynamicsStarted: tool?.isDynamicsStarted === true,
      pinnedSketchId: typeof tool?._pinnedSketchId === 'string' ? (tool._pinnedSketchId as string) : null,
      writeTargetChangedNow,
      phase: typeof tool?._phase === 'string' ? (tool._phase as string) : null,
      anchors: Array.isArray(tool?._anchors) ? (tool._anchors as unknown[]).length : -1,
      rhoText: typeof tool?._rhoText === 'string' ? (tool._rhoText as string) : null,
      rhoEdited: typeof tool?._rhoEdited === 'boolean' ? (tool._rhoEdited as boolean) : null,
      stats: stats === undefined ? null : { ...stats },
      attachments,
    };
  }), 10_000, 'tool probe');
}

interface ConicRegistrationProbe {
  registeredBefore: boolean;
  registeredAfter: boolean;
  alreadyRegistered: boolean;
}

/**
 * Production-registration-aware instrumentation: dynamic ESM import of the
 * Vite dev source module; the enforce-gated product build normally registered
 * the same class already, so this only calls `IModelApp.tools.register` when
 * the page did not. It also instruments `onDynamicFrame` on the real class
 * prototype to count the dynamics graphics the tool actually adds (preview
 * evidence on the live render path).
 */
async function installConicToolForTest(page: Page): Promise<ConicRegistrationProbe> {
  return withTimeout(page.evaluate(async (toolId) => {
    const cf = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            tools?: {
              find?: (id: string) => unknown;
              register: (toolClass: unknown, namespace?: string) => void;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const app = cf?.IModelApp;
    if (!app?.tools?.register) {
      throw new Error('IModelApp.tools unavailable (needs VITE_E2E_HOOKS=true)');
    }
    const findBefore = typeof app.tools.find === 'function' ? app.tools.find(toolId) : undefined;
    // Non-literal path: Node-side tsc must not resolve the browser module.
    const toolPath = '/src/modules/part-studio/tools/sketch/SketchConicTool.ts';
    const mod = await import(toolPath) as {
      SketchConicTool: {
        toolId: string;
        prototype: Record<string, unknown> & {
          onDynamicFrame?: (...args: any[]) => unknown;
          onDataButtonDown?: (...args: any[]) => unknown;
          __e2eConicInstrumented?: boolean;
          __e2eConicDownInstrumented?: boolean;
        };
      };
    };
    const alreadyRegistered = findBefore !== undefined;
    if (!alreadyRegistered) app.tools.register(mod.SketchConicTool);
    const proto = mod.SketchConicTool.prototype;
    if (proto.__e2eConicInstrumented !== true && typeof proto.onDynamicFrame === 'function') {
      const original = proto.onDynamicFrame;
      proto.onDynamicFrame = function (
        this: Record<string, unknown>,
        event: unknown,
        context: Record<string, unknown>,
      ): unknown {
        const stats = (this.__e2eConicStats ??= {
          frames: 0,
          framesWithAnchors: 0,
          graphics: 0,
        }) as ConicDynStats;
        stats.frames += 1;
        const anchors = this._anchors as unknown[] | undefined;
        if (anchors !== undefined && anchors.length > 0) stats.framesWithAnchors += 1;
        const add = context.addGraphic as ((graphic: unknown) => void) | undefined;
        if (typeof add === 'function') {
          context.addGraphic = (graphic: unknown): void => {
            stats.graphics += 1;
            add.call(context, graphic);
          };
        }
        try {
          return original.call(this, event, context);
        } finally {
          if (typeof add === 'function') context.addGraphic = add;
        }
      };
      proto.__e2eConicInstrumented = true;
    }
    // Diagnostic instrumentation for the W1 write-target pin: count real data
    // button entries and evaluate `_writeTargetChanged()` at entry. Page-only;
    // it does not alter the tool's return value or write behavior.
    if (proto.__e2eConicDownInstrumented !== true && typeof proto.onDataButtonDown === 'function') {
      const originalDown = proto.onDataButtonDown;
      proto.onDataButtonDown = function (
        this: Record<string, unknown>,
        event: unknown,
      ): unknown {
        const stats = (this.__e2eConicStats ??= {
          frames: 0,
          framesWithAnchors: 0,
          graphics: 0,
        }) as ConicDynStats;
        stats.dataDowns = (stats.dataDowns ?? 0) + 1;
        try {
          const evaluate = this._writeTargetChanged as (() => boolean) | undefined;
          stats.writeTargetChangedAtDown = typeof evaluate === 'function'
            ? evaluate.call(this)
            : null;
        } catch {
          stats.writeTargetChangedAtDown = null;
        }
        return originalDown.call(this, event);
      };
      proto.__e2eConicDownInstrumented = true;
    }
    const findAfter = typeof app.tools.find === 'function' ? app.tools.find(toolId) : undefined;
    return {
      registeredBefore: findBefore !== undefined,
      registeredAfter: findAfter !== undefined,
      alreadyRegistered,
    };
  }, TOOL_ID), 30_000, 'conic test registration');
}

async function startTool(page: Page, toolId: string): Promise<void> {
  const started = await withTimeout(page.evaluate(async (id) => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { tools?: { run?: (toolId: string) => Promise<boolean> } } } };
    }).__lubanE2E?.coreFrontend;
    const tools = cf?.IModelApp?.tools;
    if (typeof tools?.run !== 'function') throw new Error('IModelApp.tools.run unavailable');
    // Mirror the product ribbon activation marker (it writes this before run).
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { setActiveTool?: (id: string | null) => void } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    if (!store) throw new Error('store bridge unavailable (needs VITE_E2E_HOOKS=true)');
    store.getState().setActiveTool?.(id);
    // Keep the ToolRegistry receiver (`this.create` inside run).
    return tools.run(id);
  }, toolId), 30_000, `tool start ${toolId}`);
  expect(started, `IModelApp.tools.run must start ${toolId}`).toBe(true);
}

async function startConicTool(page: Page): Promise<void> {
  await startTool(page, TOOL_ID);
}

async function clearStoreToolMarker(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { setActiveTool?: (id: string | null) => void } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    store?.getState().setActiveTool?.(null);
  });
}

async function exitToolWithEscape(page: Page, toolId: string, label: string): Promise<void> {
  // App shortcut layer: Escape in the window capture phase calls
  // `toolAdmin.startDefaultTool()` (zero write), so one press exits the tool.
  await page.keyboard.press('Escape');
  try {
    await expect.poll(async () => (await readToolProbe(page)).toolId, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe(toolId);
  } catch {
    // Retry once in case the first Escape was consumed by a dismissible layer
    // (canvas menu / focus-home).
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await readToolProbe(page)).toolId, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe(toolId);
  }
  await clearStoreToolMarker(page);
  console.log(`[v2-conic] exited ${label} tool via Escape`);
}

async function exitConicToolWithEscape(page: Page): Promise<void> {
  await exitToolWithEscape(page, TOOL_ID, 'conic');
}

interface SketchSystemProbe {
  available: boolean;
  sketchV2Mode?: string;
  sketchV2EditorMode?: string;
  hasDesign: boolean;
  designSketchId?: string;
  designRevision?: number;
  designHash?: string;
  idMap?: Array<{ draftKey: string; stableId: string; kind: string }>;
}

async function readSketchSystem(page: Page): Promise<SketchSystemProbe> {
  return withTimeout(page.evaluate(async () => {
    // Non-literal import: Node-side tsc must not resolve the browser module.
    const hookPath = '/src/modules/part-studio/hooks/useSketchSystem.ts';
    const mod = await import(hookPath) as {
      getSketchSystem: () => undefined | {
        sketchV2Mode?: string;
        sketchV2EditorMode?: string;
        v2Design?: {
          activeSketchId?: string;
          design?: { sketchId?: string; sketchRevision?: number; designHash?: string };
        };
        v2IdMap?: ReadonlyMap<string, { draftKey?: string; stableId: string; kind: string }>;
      };
    };
    const system = mod.getSketchSystem();
    if (system === undefined) return { available: false, hasDesign: false };
    const map = system.v2IdMap;
    const idMap = map === undefined
      ? undefined
      : Array.from(map.entries()).map(([draftKey, entry]) => ({
          draftKey,
          stableId: entry.stableId,
          kind: entry.kind,
        }));
    return {
      available: true,
      sketchV2Mode: system.sketchV2Mode,
      sketchV2EditorMode: system.sketchV2EditorMode,
      hasDesign: system.v2Design !== undefined,
      designSketchId: system.v2Design?.design?.sketchId,
      designRevision: system.v2Design?.design?.sketchRevision,
      designHash: system.v2Design?.design?.designHash,
      ...(idMap === undefined ? {} : { idMap }),
    };
  }), 15_000, 'sketch system probe');
}

interface NotificationProbe {
  priority: unknown;
  text: string;
}

async function installNotificationSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const notifications = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            notifications?: {
              outputMessage?: (details: unknown) => unknown;
              __e2eConicSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eConicSpyInstalled === true) return;
    const target = window as unknown as { __e2eConicNotifications?: NotificationProbe[] };
    target.__e2eConicNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eConicNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eConicSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eConicNotifications?: NotificationProbe[] };
    return [...(target.__e2eConicNotifications ?? [])];
  }), 10_000, 'notification probe');
}

async function readStoreToolId(page: Page): Promise<string | null> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { tool?: { activeToolId?: string | null } } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    return store?.getState().tool?.activeToolId ?? null;
  }), 10_000, 'store tool probe');
}

interface TxnStateProbe {
  undoPossible: boolean | null;
  redoPossible: boolean | null;
  pending: boolean | null;
}

/** Briefcase txn state (standard iTwin API; used by the optional one-undo cell). */
async function readTxnState(page: Page): Promise<TxnStateProbe> {
  return withTimeout(page.evaluate(async () => {
    const view = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: { viewManager?: { getFirstOpenView?: () => { iModel?: unknown } | undefined } };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    const txns = (view?.iModel as {
      txns?: {
        isUndoPossible?: () => Promise<boolean>;
        isRedoPossible?: () => Promise<boolean>;
        hasPendingTxns?: () => Promise<boolean>;
      };
    } | undefined)?.txns;
    const call = async (fn: (() => Promise<boolean>) | undefined): Promise<boolean | null> => {
      if (typeof fn !== 'function') return null;
      try {
        return await fn.call(txns);
      } catch {
        return null;
      }
    };
    return {
      undoPossible: await call(txns?.isUndoPossible),
      redoPossible: await call(txns?.isRedoPossible),
      pending: await call(txns?.hasPendingTxns),
    };
  }), 10_000, 'txn state probe');
}

async function readSketchActiveId(page: Page): Promise<string | null> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { sketch?: { activeSketchId?: string | null } } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    return store?.getState().sketch?.activeSketchId ?? null;
  }), 10_000, 'sketch active id probe');
}

/**
 * Store-level active-sketch switch (the same identity the conic tool pins at
 * post-install and the v2 write system addresses by). This is page-only state,
 * not a model write; the hook re-reads the switched id over the read RPCs.
 */
async function setStoreActiveSketchId(page: Page, sketchId: string): Promise<void> {
  await withTimeout(page.evaluate((id) => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: {
          getState: () => { enterSketch?: (sketchId: string) => void };
        };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    if (!store) throw new Error('store bridge unavailable (needs VITE_E2E_HOOKS=true)');
    store.getState().enterSketch?.(id);
  }, sketchId), 10_000, 'sketch active id switch');
}

// ---------------------------------------------------------------------------
// Real feature-tree sketch entry + deterministic camera + input
// ---------------------------------------------------------------------------

async function enterSketchFromTree(page: Page, sketchElementId: string): Promise<void> {
  const row = page.getByTestId(`tree-row-${sketchElementId}`);
  await expect(row, `feature tree must contain sketch row ${sketchElementId}`).toBeVisible({ timeout: 60_000 });
  await row.dblclick({ timeout: 30_000 });
  await page.waitForTimeout(1_000);
  const v1Dialog = page.getByTestId('part-studio-sketch-dialog');
  // The v1 SketchDialog is not part of this spec; its own Cancel/✗ calls
  // exitSketch by design. Close only the dialog through the E2E store hook and
  // keep the sketch mode entered by the real tree double-click.
  await page.evaluate(() => {
    (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { closeDialog: () => void } };
      };
    }).__lubanE2EApp?.usePartStudioStore?.getState().closeDialog();
  });
  await expect(v1Dialog, 'v1 sketch dialog must close').toBeHidden({ timeout: 15_000 });
  await expect.poll(async () => page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { sketch?: { isActive?: boolean } } };
      };
    }).__lubanE2EApp?.usePartStudioStore?.getState();
    return store?.sketch?.isActive === true;
  }), { timeout: 30_000 }).toBe(true);
  const activeId = await page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { sketch?: { activeSketchId?: string | null } } };
      };
    }).__lubanE2EApp?.usePartStudioStore?.getState();
    return store?.sketch?.activeSketchId ?? null;
  });
  expect(activeId, 'active sketch must be the fixture sketch element').toBe(sketchElementId);
  await expect(page.getByTestId('sketch-v2-display'), 'v2 design-nominal display surface')
    .toBeAttached({ timeout: 60_000 });
  await expect(page.getByTestId('sketch-v2-entity-picker'), 'v2 pick overlay')
    .toBeAttached({ timeout: 60_000 });
}

interface PlaneFrame {
  origin: { x: number; y: number; z: number };
  xAxis: { x: number; y: number; z: number };
  yAxis: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

interface LocalPoint {
  x: number;
  y: number;
}

function resolvedFrameOf(design: SketchDesignV2Read): PlaneFrame {
  const frame = (design.definition.plane as unknown as { resolvedFrame?: PlaneFrame } | undefined)
    ?.resolvedFrame;
  if (frame === undefined) throw new Error('v2 design is missing plane.resolvedFrame');
  return frame;
}

function frameToWorld(frame: PlaneFrame, point: LocalPoint): WorldPoint {
  return {
    x: frame.origin.x + point.x * frame.xAxis.x + point.y * frame.yAxis.x,
    y: frame.origin.y + point.x * frame.xAxis.y + point.y * frame.yAxis.y,
    z: frame.origin.z + point.x * frame.xAxis.z + point.y * frame.yAxis.z,
  };
}

/** Deterministic Top view + zoom containing every world point with padding. */
async function setTopViewFor(page: Page, worldPoints: readonly WorldPoint[]): Promise<void> {
  const xs = worldPoints.map((point) => point.x);
  const ys = worldPoints.map((point) => point.y);
  const zs = worldPoints.map((point) => point.z);
  const pad = 20;
  const low = {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    z: Math.min(...zs) - pad,
  };
  const high = {
    x: Math.max(...xs) + pad,
    y: Math.max(...ys) + pad,
    z: Math.max(...zs) + pad,
  };
  await page.evaluate(({ low: l, high: h }) => {
    const host = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          StandardViewId?: { Top: number };
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => {
                view?: { setStandardRotation: (id: number) => void };
                synchWithView?: () => void;
                zoomToVolume?: (volume: { low: WorldPoint; high: WorldPoint }) => void;
                invalidateScene?: () => void;
              } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const vp = host?.IModelApp?.viewManager?.getFirstOpenView?.();
    const topId = host?.StandardViewId?.Top;
    if (!vp?.view || topId === undefined) {
      throw new Error('cannot set fixed Top view: StandardViewId/viewport unavailable');
    }
    vp.view.setStandardRotation(topId);
    vp.synchWithView?.();
    vp.zoomToVolume?.({ low: l, high: h });
    vp.invalidateScene?.();
  }, { low, high });
  // Let the view change propagate to the tool's ray/plane projection path.
  await page.waitForTimeout(500);
}

interface CanvasBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function canvasBoxOf(page: Page): Promise<CanvasBox> {
  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const box = await canvas.boundingBox();
  expect(box, 'canvas must have a bounding box').not.toBeNull();
  return box!;
}

async function projectLocalToPage(
  page: Page,
  box: CanvasBox,
  frame: PlaneFrame,
  local: LocalPoint,
): Promise<{ x: number; y: number }> {
  const world = frameToWorld(frame, local);
  const projected = await page.evaluate((point) => {
    const vp = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { worldToView: (p: WorldPoint) => { x: number; y: number } } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    if (!vp?.worldToView) return null;
    const view = vp.worldToView(point);
    return { x: view.x, y: view.y };
  }, world);
  expect(projected, 'worldToView unavailable (real stack not ready)').not.toBeNull();
  const point = projected!;
  expect(Number.isFinite(point.x) && Number.isFinite(point.y), 'worldToView must be finite').toBe(true);
  const margin = 12;
  expect(point.x, `local ${JSON.stringify(local)} projects outside the canvas (x=${point.x})`)
    .toBeGreaterThanOrEqual(margin);
  expect(point.x, `local ${JSON.stringify(local)} projects outside the canvas (x=${point.x})`)
    .toBeLessThanOrEqual(box.width - margin);
  expect(point.y, `local ${JSON.stringify(local)} projects outside the canvas (y=${point.y})`)
    .toBeGreaterThanOrEqual(margin);
  expect(point.y, `local ${JSON.stringify(local)} projects outside the canvas (y=${point.y})`)
    .toBeLessThanOrEqual(box.height - margin);
  return { x: box.x + point.x, y: box.y + point.y };
}

/** Real canvas data point: near->target move + short dwell (AccuSnap window). */
async function dataPoint(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x - 24, y + 18);
  await page.waitForTimeout(120);
  await page.mouse.move(x, y);
  await page.waitForTimeout(450);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

/** Hover only (no data button) so the live dynamics preview redraws. */
async function hover(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x - 24, y + 18);
  await page.waitForTimeout(120);
  await page.mouse.move(x, y);
  await page.waitForTimeout(450);
}

async function disableSnap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend: { IModelApp: { accuSnap?: { enableSnap(v: boolean): void } } } };
    }).__lubanE2E?.coreFrontend;
    cf?.IModelApp.accuSnap?.enableSnap(false);
  });
}

async function clickLocal(page: Page, box: CanvasBox, frame: PlaneFrame, local: LocalPoint): Promise<void> {
  const point = await projectLocalToPage(page, box, frame, local);
  await dataPoint(page, point.x, point.y);
}

async function hoverLocal(page: Page, box: CanvasBox, frame: PlaneFrame, local: LocalPoint): Promise<void> {
  const point = await projectLocalToPage(page, box, frame, local);
  await hover(page, point.x, point.y);
}

function localOf(value: unknown): LocalPoint {
  const record = value as { x?: number; y?: number; u?: number; v?: number };
  const x = record.x ?? record.u;
  const y = record.y ?? record.v;
  if (typeof x !== 'number' || typeof y !== 'number') throw new Error(`not a point: ${JSON.stringify(value)}`);
  return { x, y };
}

interface ConicGeometryRead {
  kind: 'conic';
  start: LocalPoint;
  end: LocalPoint;
  control: LocalPoint;
  rho: number;
}

function expectLocalClose(actual: LocalPoint, expected: LocalPoint, label: string, tolerance = 2.5): void {
  expect(
    Math.hypot(actual.x - expected.x, actual.y - expected.y),
    `${label}: expected ~${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  ).toBeLessThan(tolerance);
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

const VALID_START: LocalPoint = { x: -50, y: -20 };
const VALID_END: LocalPoint = { x: 50, y: -20 };
const VALID_CONTROL: LocalPoint = { x: 0, y: 40 };
const INVALID_RHO_START: LocalPoint = { x: -40, y: 20 };
const INVALID_RHO_END: LocalPoint = { x: 40, y: 20 };
const INVALID_RHO_CONTROL: LocalPoint = { x: 0, y: 60 };
const SAME_POINT_START_END: LocalPoint = { x: -40, y: -30 };
const SAME_POINT_CONTROL: LocalPoint = { x: 20, y: 10 };
const CANCEL_START: LocalPoint = { x: -100, y: -50 };
const CANCEL_END: LocalPoint = { x: -50, y: -50 };

// C13 attach user path: one explicit line, then a conic whose start/end hit the
// line's persisted v2 vertices (same screen positions; design nominal snap).
const LINE_TOOL_ID = 'Sketch.Line';
const ATTACH_LINE_START: LocalPoint = { x: -60, y: 0 };
const ATTACH_LINE_END: LocalPoint = { x: 60, y: 0 };
const ATTACH_CONIC_CONTROL: LocalPoint = { x: 0, y: 55 };
/** Blank third click for the duplicate-attachment negative (far from all vertices). */
const ATTACH_DUPLICATE_CONTROL: LocalPoint = { x: 18, y: 42 };

test.describe('C13-W1 Sketch.Conic true stack (build-time gated product registration)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('3-click conic + rho input + server idMap; invalid rho/start=end/cancel zero-write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    // 1) Real SK-C13 1.0.5 greenfield fixture through the isolated Hub fromBaseline path.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: PROJECT_NAME,
      imodelName: IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-conic] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 2) Discover the single v2 sketch (fixture is greenfield).
    const summaries = await listSketches(page, ctx);
    const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
    expect(v2Summaries.length, `scope ${ctx.scopeId} must have exactly one v2 sketch: ${JSON.stringify(summaries)}`)
      .toBe(1);
    const sketchElementId = v2Summaries[0]!.id;
    if (EXPECTED_ELEMENT_ID !== undefined)
      expect(sketchElementId, 'sketch element id must match the fixture manifest').toBe(EXPECTED_ELEMENT_ID);
    const design0 = await readDesign(page, ctx, sketchElementId);
    expect(design0.definition.entities, 'fixture v2 design must be empty (greenfield)').toHaveLength(0);
    if (EXPECTED_SKETCH_ID !== undefined)
      expect(design0.sketchId, 'sketchId must match the fixture manifest').toBe(EXPECTED_SKETCH_ID);
    if (EXPECTED_DESIGN_HASH !== undefined)
      expect(design0.designHash, 'designHash must match the fixture manifest').toBe(EXPECTED_DESIGN_HASH);
    if (EXPECTED_JOURNAL_SEQ !== undefined)
      expect(String(design0.journalSeq), 'journalSeq must match the fixture manifest').toBe(EXPECTED_JOURNAL_SEQ);
    const frame = resolvedFrameOf(design0);
    expect(frame.normal, 'fixture sketch plane must be XY (Top view premise)').toEqual({ x: 0, y: 0, z: 1 });
    console.log(
      `[v2-conic] fixture: element=${sketchElementId} sketch=${design0.sketchId} ` +
        `rev=${design0.sketchRevision} seq=${design0.journalSeq}`,
    );

    // 3) Enter the v2 sketch through the real feature tree.
    await enterSketchFromTree(page, sketchElementId);
    const display = page.getByTestId('sketch-v2-display');
    await expect(display).toHaveAttribute('data-solver-state', 'design-nominal');
    await expect(display).toHaveAttribute('data-sketch-id', design0.sketchId);
    await expect(display).toHaveAttribute('data-curve-count', '0');
    await expect(display).toHaveAttribute('data-issue-count', '0');
    const readout = page.getByTestId('sketch-v2-design-readout');
    await expect(readout, 'v2 read-only design summary from getSketchDesign').toBeVisible();
    await expect(readout).toHaveAttribute('data-mode', 'enforce');
    await expect(readout).toHaveAttribute('data-entity-count', '0');

    // v1 overlays must not be mounted in v2 mode.
    for (const testId of [
      'sketch-entity-picker',
      'sketch-annotations',
      'sketch-constraints-overlay',
      'sketch-status-readout',
      'sketch-region-fills',
      'sketch-dimension-label',
    ]) {
      expect(page.getByTestId(testId), `v1 ${testId} must not mount while v2 is active`).toHaveCount(0);
    }

    // 4) Build-time gated product registration (enforce build): capability stays
    //    gated (registration ≠ enablement); the product path must have registered
    //    the tool because both VITE_SKETCH_V2_EDITOR and VITE_SKETCH_V2_MODE are
    //    enforce in this harness.
    const capability = await page.evaluate(async () => {
      const path = '/src/modules/part-studio/internal/capabilities.ts';
      const mod = await import(path) as { TOOL_CAPABILITIES: Record<string, string | undefined> };
      return mod.TOOL_CAPABILITIES.sketchConic;
    });
    expect(capability, 'sketchConic capability must stay gated (no product flip)').toBe('gated');
    // The product registration runs in the page's tool-registration effect; poll
    // rather than racing editor startup (hard requirement: it must become true).
    await expect.poll(async () => page.evaluate((toolId) => {
      const app = (window as unknown as {
        __lubanE2E?: { coreFrontend?: { IModelApp?: { tools?: { find?: (id: string) => unknown } } } };
      }).__lubanE2E?.coreFrontend?.IModelApp;
      return app?.tools?.find?.(toolId) !== undefined;
    }, TOOL_ID), { timeout: 30_000, intervals: [250, 500, 1000] }).toBe(true);

    // 5) Wait for the v2 editor (enforce) + design read, then instrument the
    //    product-registered class via the Vite dev source.
    const sketchSystemReady = async (): Promise<boolean> => {
      const system = await readSketchSystem(page);
      return system.available
        && system.sketchV2Mode === 'enforce'
        && system.sketchV2EditorMode === 'enforce'
        && system.hasDesign
        && system.designSketchId === design0.sketchId;
    };
    try {
      await expect.poll(sketchSystemReady, { timeout: 60_000, intervals: [500, 1000, 2000] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; sketch system probe=${JSON.stringify(await readSketchSystem(page))}`,
      );
    }
    console.log(`[v2-conic] sketch system=${JSON.stringify(await readSketchSystem(page))}`);

    await installNotificationSpy(page);
    const registration = await installConicToolForTest(page);
    expect(registration.registeredBefore, 'product build-time registration must be active').toBe(true);
    expect(registration.alreadyRegistered, 'tool must already be registered by the product gate').toBe(true);
    expect(registration.registeredAfter, 'product registration + instrumentation must leave the tool registered').toBe(true);
    console.log(`[v2-conic] product-gated registration=${JSON.stringify(registration)}`);

    const statsOf = async (): Promise<{ frames: number; framesWithAnchors: number; graphics: number }> => {
      const probe = await readToolProbe(page);
      return probe.stats ?? { frames: 0, framesWithAnchors: 0, graphics: 0 };
    };

    // 6) Start the tool via the page's own registry; it must stay installed
    //    (valid plane + running dynamics).
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; tool=${JSON.stringify(await readToolProbe(page))} ` +
          `system=${JSON.stringify(await readSketchSystem(page))} ` +
          `notifications=${JSON.stringify(await readNotifications(page))} ` +
          `storeTool=${JSON.stringify(await readStoreToolId(page))}`,
      );
    }
    await expect.poll(async () => readStoreToolId(page), { timeout: 10_000 }).toBe(TOOL_ID);
    const startedProbe = await readToolProbe(page);
    expect(
      startedProbe.pinnedSketchId,
      'tool must pin the active sketch element id at post-install (write target)',
    ).toBe(sketchElementId);
    await disableSnap(page);
    console.log(`[v2-conic] tool started: ${JSON.stringify(startedProbe)}`);

    // 7) Deterministic Top view around the valid conic points.
    await setTopViewFor(page, [VALID_START, VALID_END, VALID_CONTROL].map((point) => frameToWorld(frame, point)));
    const box = await canvasBoxOf(page);

    // 8) Default rho 0.5 + per-stage prompt are visible before any click.
    const hint = page.getByTestId('sketch-tool-hint');
    await hoverLocal(page, box, frame, VALID_START);
    await expect(hint, 'tool stage prompt pill').toBeVisible({ timeout: 10_000 });
    await expect(hint).toHaveAttribute('data-tool', TOOL_ID);
    const feedback = page.getByTestId('sketch-tool-feedback');
    await expect(feedback, 'rho default 0.5 in the production tool feedback').toBeVisible({ timeout: 10_000 });
    await expect(feedback).toHaveAttribute('data-measures', 'rho=0.5');
    const firstHintText = ((await hint.textContent()) ?? '').trim();
    expect(firstHintText.length, 'stage prompt must not be empty').toBeGreaterThan(0);

    // 9) Click 1/3: start anchor.
    await clickLocal(page, box, frame, VALID_START);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(1);
    const secondHintText = ((await hint.textContent()) ?? '').trim();
    expect(secondHintText.length, 'second-stage prompt must not be empty').toBeGreaterThan(0);
    expect(secondHintText, 'stage prompt must advance after the start point').not.toBe(firstHintText);

    // 10) Click 2/3: end anchor; then hover the control point to prove the
    //     live dynamics preview adds graphics (sampled conic + guide polygon).
    await clickLocal(page, box, frame, VALID_END);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(2);
    await hoverLocal(page, box, frame, VALID_CONTROL);
    await expect.poll(async () => (await statsOf()).framesWithAnchors, { timeout: 10_000 })
      .toBeGreaterThan(0);
    await expect.poll(async () => (await statsOf()).graphics, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await expect(feedback).toHaveAttribute('data-measures', 'rho=0.5');
    const previewStatsDefaultRho = await statsOf();
    console.log(`[v2-conic] preview dynamics (rho 0.5)=${JSON.stringify(previewStatsDefaultRho)}`);

    // 11) Keyboard rho input: 0.3 (first key replaces the default text).
    for (const key of ['0', '.', '3']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
    }
    await expect.poll(async () => (await readToolProbe(page)).rhoText, { timeout: 10_000 }).toBe('0.3');
    await expect.poll(async () => (await readToolProbe(page)).rhoEdited, { timeout: 10_000 }).toBe(true);
    await expect(feedback).toHaveAttribute('data-measures', 'rho=0.3');
    // Hover again so a fresh dynamics frame is produced with rho 0.3.
    await hoverLocal(page, box, frame, { x: VALID_CONTROL.x + 4, y: VALID_CONTROL.y + 4 });
    await expect.poll(async () => (await statsOf()).graphics, { timeout: 10_000 })
      .toBeGreaterThan(previewStatsDefaultRho.graphics);
    console.log(`[v2-conic] rho=0.3 preview stats=${JSON.stringify(await statsOf())}`);

    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-preview-rho-0.3.png'), fullPage: false });
    }

    // 12) Third click -> rho confirmation phase (no write); Enter confirms with
    //     a single createEntity conic batch through applyV2Edit.
    const beforeCommitSql = await readBisSnapshot(page);
    const editsBeforeCommit = transport.applySketchEdit.length;
    const otherWritesBeforeCommit = transport.otherWrites.length;
    await clickLocal(page, box, frame, VALID_CONTROL);
    await expect.poll(async () => (await readToolProbe(page)).phase, {
      timeout: 10_000,
      intervals: [200, 400, 800],
    }).toBe('confirming');
    const confirmationProbe = await readToolProbe(page);
    expect(confirmationProbe.toolId, 'confirmation phase must keep the tool alive').toBe(TOOL_ID);
    expect(confirmationProbe.anchors, 'confirmation phase must preserve the three anchors').toBe(3);
    await expect(feedback, 'confirmation feedback must show the candidate rho').toHaveAttribute(
      'data-measures',
      'rho=0.3',
    );
    const confirmHintText = ((await hint.textContent()) ?? '').trim();
    expect(confirmHintText.length, 'confirmation hint must not be empty').toBeGreaterThan(0);
    expect(confirmHintText, 'third click must advance to the confirmation hint')
      .not.toBe(secondHintText);
    expect(
      transport.applySketchEdit.length,
      'third click must not write (confirmation is zero-write)',
    ).toBe(editsBeforeCommit);
    expect(
      (await readDesign(page, ctx, sketchElementId)).sketchRevision,
      'third click must not change the design revision',
    ).toBe(design0.sketchRevision);
    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-confirm-rho-0.3.png'), fullPage: false });
    }
    console.log(`[v2-conic] confirmation phase=${JSON.stringify(confirmationProbe)}`);
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () => {
        try {
          return (await readDesign(page, ctx, sketchElementId)).sketchRevision;
        } catch {
          return null;
        }
      }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(design0.sketchRevision + 1);
    } catch (error) {
      throw new Error(
        `${String(error)}; tool=${JSON.stringify(await readToolProbe(page))} ` +
          `notifications=${JSON.stringify(await readNotifications(page))} ` +
          `transport=${JSON.stringify(transport)}`,
      );
    }
    const design = await readDesign(page, ctx, sketchElementId);
    expect(design.definition.entities, 'exactly one entity after one commit').toHaveLength(1);
    const entity = design.definition.entities[0]!;
    expect(entity.id, 'server-assigned entity identity must be canonical lbid_')
      .toMatch(/^lbid_[0-9a-f]{32}$/);
    const conic = entity.geometry as unknown as ConicGeometryRead;
    expect(conic.kind).toBe('conic');
    expect(conic.rho, 'committed rho must be the typed 0.3').toBe(0.3);
    expectLocalClose(conic.start, VALID_START, 'conic.start');
    expectLocalClose(conic.end, VALID_END, 'conic.end');
    expectLocalClose(conic.control, VALID_CONTROL, 'conic.control');

    const entityVertices = design.definition.vertices.filter((vertex) => vertex.ownerEntityId === entity.id);
    expect(entityVertices.length, 'conic must persist 3 vertices (start/end/control)').toBe(3);
    for (const vertex of entityVertices)
      expect(vertex.id, 'vertex identity must be canonical lbid_').toMatch(/^lbid_[0-9a-f]{32}$/);
    const vertexNominals = entityVertices.map((vertex) => localOf(vertex.nominal));
    for (const [label, expected] of [
      ['start', conic.start],
      ['end', conic.end],
      ['control', conic.control],
    ] as const) {
      expect(
        vertexNominals.some((nominal) => Math.hypot(nominal.x - expected.x, nominal.y - expected.y) < 2.5),
        `a persisted vertex must sit at the ${label} point`,
      ).toBe(true);
    }

    // 12b) Optional one-undo/redo, performed PROMPTLY after the commit and
    //      before the 20 s autosave debounce: pushChanges is an explicit undo
    //      persistence boundary and clears the native undo/redo stack
    //      (ADR-G0-10 D-F), so a later undo would see an empty stack. Requires
    //      the isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=on + output enforce
    //      (harness C13_UNDO_GROUP=on) and SKETCH_V2_CONIC_UNDO=on. One standard
    //      UI undo (Ctrl+Z) must revert BOTH the design and the
    //      SketchOutputRecord/output revision; one standard redo (Ctrl+Y)
    //      restores both. Flag-off runs skip this cell entirely.
    let undoCheckPassed = false;
    let undoBaselinePassed = false;
    if (UNDO_GROUP_CHECK) {
      // Undo must not pop a PrimitiveTool data point: exit the tool first.
      await exitConicToolWithEscape(page);
      await page.waitForTimeout(200);
      const txnBeforeUndo = await readTxnState(page);
      console.log(`[v2-conic] pre-undo txns=${JSON.stringify(txnBeforeUndo)}`);
      expect(
        txnBeforeUndo.undoPossible,
        'the committed v2 batch must be undoable before the autosave push boundary',
      ).toBe(true);

      const beforeUndoSql = await readBisSnapshot(page);
      expect(
        Number((beforeUndoSql.sketchRows[0] as { sketchRevision?: unknown } | undefined)?.sketchRevision),
        'pre-undo design must be the committed revision',
      ).toBe(design.sketchRevision);
      expect(beforeUndoSql.outputRecords, 'the commit must have written output before undo')
        .not.toEqual(beforeCommitSql.outputRecords);
      const editsBeforeUndo = transport.applySketchEdit.length;
      const otherWritesBeforeUndo = transport.otherWrites.length;

      const readUndoRedoState = async (): Promise<
        { revision: number; entities: number; hash: string } | null
      > => {
        try {
          const read = await readDesign(page, ctx, sketchElementId);
          return {
            revision: read.sketchRevision,
            entities: read.definition.entities.length,
            hash: read.designHash,
          };
        } catch {
          return null;
        }
      };

      // Exactly one standard UI undo.
      await page.keyboard.press('Control+z');
      await expect.poll(readUndoRedoState, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: design0.sketchRevision,
        entities: 0,
        hash: design0.designHash,
      });
      const afterUndoSql = await readBisSnapshot(page);
      expect(
        afterUndoSql.outputRecords,
        'one undo must revert the SketchOutputRecord/output revision together with the design',
      ).toEqual(beforeCommitSql.outputRecords);
      expect(afterUndoSql.sketchRows, 'one undo must revert the Sketch row to the pre-commit head')
        .toEqual(beforeCommitSql.sketchRows);
      expect(afterUndoSql.designAspects, 'one undo must revert the SketchDesign aspect')
        .toEqual(beforeCommitSql.designAspects);
      expect(transport.applySketchEdit.length, 'one undo must not send applySketchEdit')
        .toBe(editsBeforeUndo);
      expect(transport.otherWrites.length, 'one undo must not send other design-write RPC')
        .toBe(otherWritesBeforeUndo);
      await expect(display).toHaveAttribute('data-curve-count', '0', { timeout: 30_000 });
      const txnAfterUndo = await readTxnState(page);
      console.log(`[v2-conic] post-undo txns=${JSON.stringify(txnAfterUndo)}`);
      expect(txnAfterUndo.redoPossible, 'one undo must leave a single redo step').toBe(true);
      console.log('[v2-conic] one-undo reverted design + SketchOutputRecord');

      // Exactly one standard redo restores both as one operation.
      await page.keyboard.press('Control+y');
      await expect.poll(readUndoRedoState, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: design.sketchRevision,
        entities: 1,
        hash: design.designHash,
      });
      const afterRedoSql = await readBisSnapshot(page);
      expect(afterRedoSql.outputRecords, 'redo must restore the SketchOutputRecord/output revision')
        .toEqual(beforeUndoSql.outputRecords);
      expect(afterRedoSql.sketchRows, 'redo must restore the Sketch row').toEqual(beforeUndoSql.sketchRows);
      expect(afterRedoSql.designAspects, 'redo must restore the SketchDesign aspect')
        .toEqual(beforeUndoSql.designAspects);
      expect(transport.applySketchEdit.length, 'redo must not send applySketchEdit').toBe(editsBeforeUndo);
      expect(transport.otherWrites.length, 'redo must not send other design-write RPC')
        .toBe(otherWritesBeforeUndo);
      await expect(display).toHaveAttribute('data-curve-count', '1', { timeout: 30_000 });
      undoCheckPassed = true;
      console.log('[v2-conic] one-undo/redo ok (prompt, before autosave boundary)');

      // The tool was exited for the undo; re-enter it for the remaining
      // invalid-rho / start=end / cancel phases.
      await startConicTool(page);
      try {
        await expect.poll(async () => {
          const probe = await readToolProbe(page);
          return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
        }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
      } catch (error) {
        throw new Error(
          `${String(error)}; post-undo tool start=${JSON.stringify(await readToolProbe(page))}`,
        );
      }
      await disableSnap(page);
      // Seed the feedback cursor: the fresh tool instance has not received a
      // mouse motion yet, and the production measures card (sketch-tool-feedback)
      // renders only when the tool publishes a cursor. The camera is still the
      // valid-conic framing from the commit.
      await hoverLocal(page, box, frame, { x: VALID_CONTROL.x + 12, y: VALID_CONTROL.y + 8 });
    } else if (UNDO_BASELINE_CHECK) {
      // Flag-off baseline: the design commit and the output producer are two
      // separate transactions (no multi-txn group). Undo step 1 reverts the
      // output record only; undo step 2 reverts the design. Redo restores the
      // design first, then the output. Performed promptly to stay before the
      // autosave push undo boundary. Requires the isolated MS
      // SKETCH_V2_OUTPUT_UNDO_GROUP=off + output enforce.
      await exitConicToolWithEscape(page);
      await page.waitForTimeout(200);
      const txnBefore = await readTxnState(page);
      console.log(`[v2-conic] baseline pre-undo txns=${JSON.stringify(txnBefore)}`);
      expect(txnBefore.undoPossible, 'the committed v2 batch must be undoable before autosave')
        .toBe(true);

      const postCommitSql = await readBisSnapshot(page);
      expect(
        Number((postCommitSql.sketchRows[0] as { sketchRevision?: unknown } | undefined)?.sketchRevision),
        'baseline pre-undo design must be the committed revision',
      ).toBe(design.sketchRevision);
      expect(postCommitSql.outputRecords, 'the output producer must have written before undo')
        .not.toEqual(beforeCommitSql.outputRecords);
      const editsBeforeUndo = transport.applySketchEdit.length;
      const otherWritesBeforeUndo = transport.otherWrites.length;
      const readBaselineDesign = async (): Promise<
        { revision: number; entities: number; hash: string } | null
      > => {
        try {
          const read = await readDesign(page, ctx, sketchElementId);
          return {
            revision: read.sketchRevision,
            entities: read.definition.entities.length,
            hash: read.designHash,
          };
        } catch {
          return null;
        }
      };

      // Undo step 1: output record only; design remains.
      await page.keyboard.press('Control+z');
      await expect.poll(async () => (await readBisSnapshot(page)).outputRecords, {
        timeout: 60_000,
        intervals: [500, 1000, 2000],
      }).toEqual(beforeCommitSql.outputRecords);
      const afterUndo1Sql = await readBisSnapshot(page);
      expect(afterUndo1Sql.outputRecords, 'undo step 1 must revert the output record')
        .toEqual(beforeCommitSql.outputRecords);
      expect(afterUndo1Sql.sketchRows, 'undo step 1 must keep the Sketch row at the committed head')
        .toEqual(postCommitSql.sketchRows);
      expect(afterUndo1Sql.designAspects, 'undo step 1 must keep the SketchDesign aspect')
        .toEqual(postCommitSql.designAspects);
      const designAfterUndo1 = await readDesign(page, ctx, sketchElementId);
      expect(designAfterUndo1.sketchRevision, 'undo step 1 must leave the design revision')
        .toBe(design.sketchRevision);
      expect(designAfterUndo1.definition.entities, 'undo step 1 must leave the design entity')
        .toHaveLength(1);
      expect(designAfterUndo1.designHash, 'undo step 1 must leave the design hash')
        .toBe(design.designHash);
      const txnAfterUndo1 = await readTxnState(page);
      expect(txnAfterUndo1.undoPossible, 'the design commit must still be undoable after step 1')
        .toBe(true);
      expect(txnAfterUndo1.redoPossible, 'undo step 1 must leave a redo step').toBe(true);
      await expect(display).toHaveAttribute('data-curve-count', '1');
      console.log(
        `[v2-conic] baseline undo1 txns=${JSON.stringify(txnAfterUndo1)} (output reverted, design remains)`,
      );

      // Undo step 2: design.
      await page.keyboard.press('Control+z');
      await expect.poll(readBaselineDesign, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: design0.sketchRevision,
        entities: 0,
        hash: design0.designHash,
      });
      const afterUndo2Sql = await readBisSnapshot(page);
      expect(afterUndo2Sql.outputRecords, 'undo step 2 must keep the output reverted')
        .toEqual(beforeCommitSql.outputRecords);
      expect(afterUndo2Sql.sketchRows, 'undo step 2 must revert the Sketch row')
        .toEqual(beforeCommitSql.sketchRows);
      expect(afterUndo2Sql.designAspects, 'undo step 2 must revert the SketchDesign aspect')
        .toEqual(beforeCommitSql.designAspects);
      const txnAfterUndo2 = await readTxnState(page);
      expect(txnAfterUndo2.redoPossible, 'two undos must leave redo steps').toBe(true);
      await expect(display).toHaveAttribute('data-curve-count', '0', { timeout: 30_000 });
      console.log(`[v2-conic] baseline undo2 txns=${JSON.stringify(txnAfterUndo2)} (design reverted)`);

      // Redo step 1: design restored first; output still missing.
      await page.keyboard.press('Control+y');
      await expect.poll(readBaselineDesign, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: design.sketchRevision,
        entities: 1,
        hash: design.designHash,
      });
      const afterRedo1Sql = await readBisSnapshot(page);
      expect(afterRedo1Sql.sketchRows, 'redo step 1 must restore the Sketch row')
        .toEqual(postCommitSql.sketchRows);
      expect(afterRedo1Sql.designAspects, 'redo step 1 must restore the SketchDesign aspect')
        .toEqual(postCommitSql.designAspects);
      expect(afterRedo1Sql.outputRecords, 'redo step 1 must not yet restore the output record')
        .toEqual(beforeCommitSql.outputRecords);
      const txnAfterRedo1 = await readTxnState(page);
      expect(txnAfterRedo1.redoPossible, 'the output transaction must still be redoable after step 1')
        .toBe(true);
      await expect(display).toHaveAttribute('data-curve-count', '1', { timeout: 30_000 });
      console.log(
        `[v2-conic] baseline redo1 txns=${JSON.stringify(txnAfterRedo1)} (design restored, output not yet)`,
      );

      // Redo step 2: output restored.
      await page.keyboard.press('Control+y');
      await expect.poll(async () => (await readBisSnapshot(page)).outputRecords, {
        timeout: 60_000,
        intervals: [500, 1000, 2000],
      }).toEqual(postCommitSql.outputRecords);
      const afterRedo2Sql = await readBisSnapshot(page);
      expect(afterRedo2Sql.outputRecords, 'redo step 2 must restore the output record')
        .toEqual(postCommitSql.outputRecords);
      expect(afterRedo2Sql.sketchRows).toEqual(postCommitSql.sketchRows);
      expect(afterRedo2Sql.designAspects).toEqual(postCommitSql.designAspects);
      const txnAfterRedo2 = await readTxnState(page);
      console.log(`[v2-conic] baseline redo2 txns=${JSON.stringify(txnAfterRedo2)} (output restored)`);
      expect(transport.applySketchEdit.length, 'baseline undo/redo must not send applySketchEdit')
        .toBe(editsBeforeUndo);
      expect(transport.otherWrites.length, 'baseline undo/redo must not send other design-write RPC')
        .toBe(otherWritesBeforeUndo);
      undoBaselinePassed = true;
      console.log(
        '[v2-conic] flag-off two-step undo/redo baseline ok ' +
          '(2 undos: output then design; 2 redos: design then output)',
      );

      // Re-enter the tool for the remaining phases + cursor seed.
      await startConicTool(page);
      try {
        await expect.poll(async () => {
          const probe = await readToolProbe(page);
          return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
        }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
      } catch (error) {
        throw new Error(
          `${String(error)}; post-baseline tool start=${JSON.stringify(await readToolProbe(page))}`,
        );
      }
      await disableSnap(page);
      await hoverLocal(page, box, frame, { x: VALID_CONTROL.x + 12, y: VALID_CONTROL.y + 8 });
    }

    // Exactly one applySketchEdit RPC, one createEntity conic op, no client identity.
    expect(transport.applySketchEdit.length - editsBeforeCommit, 'exactly one applySketchEdit RPC').toBe(1);
    expect(transport.otherWrites.length - otherWritesBeforeCommit, 'no other write RPC may run').toBe(0);
    const edit = transport.applySketchEdit[editsBeforeCommit]!;
    expect(edit.requestVersion).toBe(2);
    expect(edit.opKinds, 'one createEntity op').toEqual(['createEntity']);
    expect(edit.geometryKinds).toEqual(['conic']);
    expect(edit.rho).toBe(0.3);
    expect(edit.entityHasClientId, 'the client must not mint/send an entity identity').toBe(false);

    // Server idMap: exactly the design entity/vertex identities.
    const idMapReady = async (): Promise<number> => (await readSketchSystem(page)).idMap?.length ?? 0;
    await expect.poll(idMapReady, { timeout: 20_000, intervals: [300, 600, 1200] }).toBe(4);
    const systemAfterCommit = await readSketchSystem(page);
    const idMap = systemAfterCommit.idMap!;
    const entityEntries = idMap.filter((entry) => entry.kind === 'entity');
    const vertexEntries = idMap.filter((entry) => entry.kind === 'vertex');
    expect(entityEntries.length, 'one entity idMap entry').toBe(1);
    expect(String(entityEntries[0]!.stableId), 'idMap entity stableId must equal the design entity')
      .toBe(String(entity.id));
    expect(vertexEntries.length, 'three vertex idMap entries').toBe(3);
    const vertexIds = new Set(entityVertices.map((vertex) => String(vertex.id)));
    for (const entry of vertexEntries)
      expect(vertexIds.has(String(entry.stableId)), `idMap vertex ${String(entry.stableId)} must exist in the design`).toBe(true);
    for (const entry of idMap)
      expect(entry.draftKey, 'draftKey is a batch-scoped key, not a persistent identity')
        .not.toBe(entry.stableId);
    console.log(`[v2-conic] commit ok element=${sketchElementId} revision=${design.sketchRevision} idMap=${idMap.length}`);

    // BIS truth: revision +1, one changed design, one new journal row, output written.
    const afterCommitSql = await readBisSnapshot(page);
    expect(afterCommitSql.sketchRows.length).toBe(beforeCommitSql.sketchRows.length);
    const revisionBefore = Number((beforeCommitSql.sketchRows[0] as { sketchRevision?: unknown } | undefined)?.sketchRevision);
    const revisionAfter = Number((afterCommitSql.sketchRows[0] as { sketchRevision?: unknown } | undefined)?.sketchRevision);
    expect(revisionAfter, 'Sketch row revision must advance by exactly 1').toBe(revisionBefore + 1);
    expect(
      (afterCommitSql.designAspects[0] as { definitionJson?: unknown } | undefined)?.definitionJson,
      'SketchDesign definition must change',
    ).not.toEqual((beforeCommitSql.designAspects[0] as { definitionJson?: unknown } | undefined)?.definitionJson);
    expect(afterCommitSql.journal.length, 'the commit must add CommandJournal/projection rows')
      .toBeGreaterThan(beforeCommitSql.journal.length);
    expect(afterCommitSql.outputRecords, 'the 1.0.5 output producer must write SketchOutputRecord')
      .not.toEqual(beforeCommitSql.outputRecords);

    // The committed curve is visible (production display overlay + display model).
    await expect(display).toHaveAttribute('data-curve-count', '1', { timeout: 20_000 });
    await expect(display).toHaveAttribute('data-vertex-count', '3');
    await expect(display).toHaveAttribute('data-issue-count', '0');
    await expect(readout).toHaveAttribute('data-entity-count', '1');
    await expect(readout).toHaveAttribute('data-entities-by-kind', 'conic:1');
    const displayProbe = await page.evaluate(async (inputDesign) => {
      // Non-literal path: Node-side tsc must not resolve the browser module.
      const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
      const mod = await import(displayPath) as {
        buildSketchV2DisplayModel: (read: unknown) => {
          curves: Array<{ entityId: string; kind: string }>;
          vertices: Array<{ vertexId: string; entityId: string }>;
          issues: Array<{ code: string }>;
        };
      };
      const model = mod.buildSketchV2DisplayModel(inputDesign);
      return {
        curveCount: model.curves.length,
        curveKinds: model.curves.map((curve) => curve.kind),
        curveEntityIds: model.curves.map((curve) => curve.entityId),
        vertexCount: model.vertices.length,
        issues: model.issues.map((issue) => issue.code),
      };
    }, design) as {
      curveCount: number;
      curveKinds: string[];
      curveEntityIds: string[];
      vertexCount: number;
      issues: string[];
    };
    expect(displayProbe.curveCount, 'production display model must draw the committed conic').toBe(1);
    expect(displayProbe.curveKinds).toEqual(['conic']);
    expect(displayProbe.curveEntityIds, 'display curve must carry the server lbid_').toEqual([entity.id]);
    expect(displayProbe.vertexCount).toBe(3);
    expect(displayProbe.issues).toEqual([]);

    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-committed.png'), fullPage: false });
    }

    // 13) Invalid rho 2.9 -> local fail-closed, zero design/output writes.
    const notificationsBeforeInvalid = (await readNotifications(page)).length;
    const editsBeforeInvalid = transport.applySketchEdit.length;
    const otherWritesBeforeInvalid = transport.otherWrites.length;
    const beforeInvalidSql = await readBisSnapshot(page);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
    await expect.poll(async () => (await readToolProbe(page)).rhoText, { timeout: 10_000 }).toBe('');
    for (const key of ['2', '.', '9']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
    }
    await expect.poll(async () => (await readToolProbe(page)).rhoText, { timeout: 10_000 }).toBe('2.9');
    await expect(feedback).toHaveAttribute('data-measures', 'rho=2.9');
    await setTopViewFor(page, [
      INVALID_RHO_START,
      INVALID_RHO_END,
      INVALID_RHO_CONTROL,
    ].map((point) => frameToWorld(frame, point)));
    const invalidBox = await canvasBoxOf(page);
    await clickLocal(page, invalidBox, frame, INVALID_RHO_START);
    await clickLocal(page, invalidBox, frame, INVALID_RHO_END);
    await clickLocal(page, invalidBox, frame, INVALID_RHO_CONTROL);
    await expect.poll(async () => (await readToolProbe(page)).phase, {
      timeout: 10_000,
      intervals: [200, 400, 800],
    }).toBe('confirming');
    const invalidConfirmProbe = await readToolProbe(page);
    expect(invalidConfirmProbe.anchors, 'confirmation must keep the three anchors').toBe(3);
    expect(transport.applySketchEdit.length, 'third click must not write').toBe(editsBeforeInvalid);
    // Enter on an invalid rho must be rejected locally without losing anchors.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1_000);
    const invalidProbe = await readToolProbe(page);
    expect(invalidProbe.toolId, 'invalid rho must not exit the tool').toBe(TOOL_ID);
    expect(invalidProbe.phase, 'invalid rho must keep the confirmation phase').toBe('confirming');
    expect(invalidProbe.anchors, 'invalid rho must preserve the three anchors').toBe(3);
    expect(transport.applySketchEdit.length, 'invalid rho must send zero applySketchEdit').toBe(editsBeforeInvalid);
    expect(transport.otherWrites.length, 'invalid rho must send zero other write RPC').toBe(otherWritesBeforeInvalid);
    expectNoBisWrite(beforeInvalidSql, await readBisSnapshot(page), 'invalid rho 2.9');
    const designAfterInvalid = await readDesign(page, ctx, sketchElementId);
    expect(designAfterInvalid.sketchRevision, 'invalid rho must not change the design revision').toBe(design.sketchRevision);
    expect(designAfterInvalid.designHash, 'invalid rho must not change the design hash').toBe(design.designHash);
    expect(designAfterInvalid.definition.entities, 'invalid rho must not add entities').toHaveLength(1);
    const invalidNotifications = await readNotifications(page);
    expect(
      invalidNotifications.length,
      `invalid rho must surface a tool error notification: ${JSON.stringify(invalidNotifications)}`,
    ).toBeGreaterThan(notificationsBeforeInvalid);
    expect(invalidNotifications[invalidNotifications.length - 1]!.text.length).toBeGreaterThan(0);
    console.log(`[v2-conic] invalid rho zero-write ok (anchors preserved); notification=${JSON.stringify(invalidNotifications[invalidNotifications.length - 1])}`);
    // Escape cancels the preserved confirmation candidate by exiting the tool
    // through the standard shortcut layer (zero write); restart for the
    // start=end phase.
    await exitConicToolWithEscape(page);
    await page.waitForTimeout(300);
    expectNoBisWrite(beforeInvalidSql, await readBisSnapshot(page), 'invalid rho escape cancel');
    expect(transport.applySketchEdit.length, 'escape cancel must send zero applySketchEdit').toBe(editsBeforeInvalid);
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; post-invalid tool start=${JSON.stringify(await readToolProbe(page))}`,
      );
    }
    await disableSnap(page);

    // 14) start=end -> local fail-closed, zero design/output writes.
    const notificationsBeforeSame = (await readNotifications(page)).length;
    const editsBeforeSame = transport.applySketchEdit.length;
    const otherWritesBeforeSame = transport.otherWrites.length;
    const beforeSameSql = await readBisSnapshot(page);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
    for (const key of ['0', '.', '5']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
    }
    await expect.poll(async () => (await readToolProbe(page)).rhoText, { timeout: 10_000 }).toBe('0.5');
    await setTopViewFor(page, [SAME_POINT_START_END, SAME_POINT_CONTROL].map((point) => frameToWorld(frame, point)));
    const samePointBox = await canvasBoxOf(page);
    await clickLocal(page, samePointBox, frame, SAME_POINT_START_END);
    // Wait past the 500 ms double-click window: a second click on the same
    // point must be a distinct data button (start=end), not a cancel gesture.
    await page.waitForTimeout(900);
    await clickLocal(page, samePointBox, frame, SAME_POINT_START_END);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(2);
    await clickLocal(page, samePointBox, frame, SAME_POINT_CONTROL);
    await expect.poll(async () => (await readToolProbe(page)).phase, { timeout: 10_000 }).toBe('confirming');
    expect((await readToolProbe(page)).anchors, 'confirmation must keep the three anchors').toBe(3);
    // Enter on a degenerate candidate must fail closed (start=end) and drop the
    // candidate anchors (current safer behavior).
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1_000);
    const samePointProbe = await readToolProbe(page);
    expect(samePointProbe.toolId, 'start=end must not exit the tool').toBe(TOOL_ID);
    expect(samePointProbe.phase, 'start=end must return to drawing').toBe('drawing');
    expect(samePointProbe.anchors, 'start=end commit attempt must clear local anchors').toBe(0);
    expect(transport.applySketchEdit.length, 'start=end must send zero applySketchEdit').toBe(editsBeforeSame);
    expect(transport.otherWrites.length, 'start=end must send zero other write RPC').toBe(otherWritesBeforeSame);
    expectNoBisWrite(beforeSameSql, await readBisSnapshot(page), 'start=end');
    const designAfterSame = await readDesign(page, ctx, sketchElementId);
    expect(designAfterSame.sketchRevision).toBe(design.sketchRevision);
    expect(designAfterSame.designHash).toBe(design.designHash);
    expect(designAfterSame.definition.entities).toHaveLength(1);
    const sameNotifications = await readNotifications(page);
    expect(
      sameNotifications.length,
      'start=end must surface a tool error notification',
    ).toBeGreaterThan(notificationsBeforeSame);
    console.log('[v2-conic] start=end zero-write ok');

    // 15) Right-click cancel of a 2-anchor draft + Escape exit: zero writes.
    const editsBeforeCancel = transport.applySketchEdit.length;
    const otherWritesBeforeCancel = transport.otherWrites.length;
    const beforeCancelSql = await readBisSnapshot(page);
    await setTopViewFor(page, [CANCEL_START, CANCEL_END].map((point) => frameToWorld(frame, point)));
    const cancelBox = await canvasBoxOf(page);
    await clickLocal(page, cancelBox, frame, CANCEL_START);
    await clickLocal(page, cancelBox, frame, CANCEL_END);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(2);
    // Right-click on blank canvas: onResetButtonUp clears the anchors, zero write.
    await page.mouse.click(
      cancelBox.x + cancelBox.width / 2,
      cancelBox.y + cancelBox.height - 40,
      { button: 'right' },
    );
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(0);
    expect((await readToolProbe(page)).toolId, 'right-click cancel must keep the tool alive').toBe(TOOL_ID);
    await page.waitForTimeout(500);
    expectNoBisWrite(beforeCancelSql, await readBisSnapshot(page), 'right-click cancel');
    expect(transport.applySketchEdit.length).toBe(editsBeforeCancel);
    expect(transport.otherWrites.length).toBe(otherWritesBeforeCancel);

    // Escape exits the tool (app shortcut layer -> startDefaultTool, zero write).
    await exitConicToolWithEscape(page);
    await page.waitForTimeout(800);
    expectNoBisWrite(beforeCancelSql, await readBisSnapshot(page), 'cancel + Escape exit');
    expect(transport.applySketchEdit.length, 'cancel/Escape must not write').toBe(editsBeforeCancel);
    expect(transport.otherWrites.length).toBe(otherWritesBeforeCancel);
    await expect(hint, 'tool feedback must clear on exit').toHaveCount(0);
    const designAfterCancel = await readDesign(page, ctx, sketchElementId);
    expect(designAfterCancel.sketchRevision).toBe(design.sketchRevision);
    expect(designAfterCancel.designHash).toBe(design.designHash);
    expect(designAfterCancel.definition.entities, 'cancel/Escape must not add entities').toHaveLength(1);
    console.log('[v2-conic] cancel/Escape zero-write ok');

    // 16) Final visible state: one conic curve, v1 overlays still absent.
    await expect(display).toHaveAttribute('data-curve-count', '1');
    await expect(display).toHaveAttribute('data-vertex-count', '3');
    await expect(display).toHaveAttribute('data-issue-count', '0');
    for (const testId of [
      'sketch-entity-picker',
      'sketch-annotations',
      'sketch-constraints-overlay',
      'sketch-status-readout',
      'sketch-region-fills',
      'sketch-dimension-label',
    ]) {
      expect(page.getByTestId(testId), `v1 ${testId} must stay unmounted`).toHaveCount(0);
    }
    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-final.png'), fullPage: false });
      console.log(`[v2-conic] screenshots=${SHOT_DIR}`);
    }

    // 17) v2 right-click exit menu (F3): with Sketch.Conic active in the v2
    //     page, the canvas context menu's first item is the tool exit item
    //     「退出 圆锥」(partStudio.sketch.blankMenuExitTool); clicking it exits
    //     the tool with zero design/output writes.
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(`${String(error)}; exit-menu tool start=${JSON.stringify(await readToolProbe(page))}`);
    }
    expect((await readToolProbe(page)).pinnedSketchId, 'exit-menu tool must pin the sketch element id')
      .toBe(sketchElementId);
    await expect.poll(async () => readStoreToolId(page), { timeout: 10_000 }).toBe(TOOL_ID);

    const editsBeforeMenuExit = transport.applySketchEdit.length;
    const otherWritesBeforeMenuExit = transport.otherWrites.length;
    const notificationsBeforeMenuExit = (await readNotifications(page)).length;
    const beforeMenuExitSql = await readBisSnapshot(page);
    const menuBox = await canvasBoxOf(page);
    await page.mouse.click(
      menuBox.x + menuBox.width / 2,
      menuBox.y + menuBox.height / 2,
      { button: 'right' },
    );
    const canvasMenu = page.getByRole('menu', { name: '画布菜单' });
    await expect(canvasMenu, 'v2 canvas context menu must open on right-click').toBeVisible({ timeout: 15_000 });
    const firstMenuItem = canvasMenu.getByRole('menuitem').first();
    await expect(
      firstMenuItem,
      'first canvas menu item must be the active tool exit item',
    ).toHaveText('退出 圆锥');
    await firstMenuItem.click();
    await expect(canvasMenu, 'exit item must close the canvas menu').toBeHidden({ timeout: 10_000 });
    try {
      await expect.poll(async () => (await readToolProbe(page)).toolId, {
        timeout: 15_000,
        intervals: [200, 400, 800],
      }).not.toBe(TOOL_ID);
    } catch (error) {
      throw new Error(`${String(error)}; exit-menu tool after click=${JSON.stringify(await readToolProbe(page))}`);
    }
    await clearStoreToolMarker(page);
    await page.waitForTimeout(500);
    expect(transport.applySketchEdit.length, 'exit-menu click must send zero applySketchEdit')
      .toBe(editsBeforeMenuExit);
    expect(transport.otherWrites.length, 'exit-menu click must send zero other write RPC')
      .toBe(otherWritesBeforeMenuExit);
    expectNoBisWrite(beforeMenuExitSql, await readBisSnapshot(page), 'v2 exit menu');
    expect((await readNotifications(page)).length, 'exit menu must not report an error').toBe(notificationsBeforeMenuExit);
    const designAfterMenuExit = await readDesign(page, ctx, sketchElementId);
    expect(designAfterMenuExit.sketchRevision).toBe(design.sketchRevision);
    expect(designAfterMenuExit.designHash).toBe(design.designHash);
    expect(designAfterMenuExit.definition.entities).toHaveLength(1);
    console.log('[v2-conic] v2 right-click exit menu zero-write ok');

    // 18) Write-target pin (W1 hardening): a fresh tool start pins the active
    //     sketch element id; a store-level active-sketch switch after install
    //     must fail closed on the next data click (write-target-changed), exit
    //     the tool, and produce zero applySketchEdit / BIS writes.
    //     Honest scope: the greenfield fixture has exactly one sketch, so the
    //     switch is the store identity the tool pins (same authority the tree
    //     entry writes), not a second real sketch opened through the tree.
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; write-target tool start=${JSON.stringify(await readToolProbe(page))}`,
      );
    }
    const pinnedProbe = await readToolProbe(page);
    expect(pinnedProbe.pinnedSketchId, 'fresh tool start must pin the sketch element id')
      .toBe(sketchElementId);
    await expect.poll(async () => readStoreToolId(page), { timeout: 10_000 }).toBe(TOOL_ID);
    await disableSnap(page);

    const editsBeforeSwitch = transport.applySketchEdit.length;
    const otherWritesBeforeSwitch = transport.otherWrites.length;
    const notificationsBeforeSwitch = (await readNotifications(page)).length;
    const beforeSwitchSql = await readBisSnapshot(page);

    // A valid ECInstanceId shape that names no element: the read surface fails
    // with a stable unavailable code (no ECSql id-binding error), while the
    // store identity is genuinely switched.
    const switchedSketchId = '0xe2e0000000000001';
    await setStoreActiveSketchId(page, switchedSketchId);
    await expect.poll(async () => readSketchActiveId(page), { timeout: 10_000 }).toBe(switchedSketchId);
    // The tool must observe the changed write target before the next data click.
    await expect.poll(async () => (await readToolProbe(page)).writeTargetChangedNow, {
      timeout: 10_000,
      intervals: [200, 400, 800],
    }).toBe(true);
    // Let the hook's read for the switched identity settle (read-only).
    await page.waitForTimeout(800);

    const switchBox = await canvasBoxOf(page);
    const switchPoint = await projectLocalToPage(page, switchBox, frame, { x: -75, y: -40 });
    await dataPoint(page, switchPoint.x, switchPoint.y);
    try {
      await expect.poll(async () => (await readToolProbe(page)).toolId, {
        timeout: 15_000,
        intervals: [200, 400, 800],
      }).not.toBe(TOOL_ID);
    } catch (error) {
      throw new Error(
        `${String(error)}; write-target tool after switch=${JSON.stringify(await readToolProbe(page))} ` +
          `storeSketch=${JSON.stringify(await readSketchActiveId(page))} ` +
          `notifications=${JSON.stringify(await readNotifications(page))}`,
      );
    }
    await clearStoreToolMarker(page);
    await page.waitForTimeout(500);

    expect(transport.applySketchEdit.length, 'write-target switch must send zero applySketchEdit')
      .toBe(editsBeforeSwitch);
    expect(transport.otherWrites.length, 'write-target switch must send zero other write RPC')
      .toBe(otherWritesBeforeSwitch);
    expectNoBisWrite(beforeSwitchSql, await readBisSnapshot(page), 'write-target switch');
    const switchNotifications = await readNotifications(page);
    expect(
      switchNotifications.length,
      'write-target switch must surface the stable tool error notification',
    ).toBeGreaterThan(notificationsBeforeSwitch);
    const switchText = switchNotifications[switchNotifications.length - 1]!.text;
    expect(
      switchText,
      `write-target notification must be the stable conic message: ${switchText}`,
    ).toContain('活动草图已切换');
    const designAfterSwitch = await readDesign(page, ctx, sketchElementId);
    expect(designAfterSwitch.sketchRevision, 'write-target switch must not change the design revision')
      .toBe(design.sketchRevision);
    expect(designAfterSwitch.designHash, 'write-target switch must not change the design hash')
      .toBe(design.designHash);
    expect(designAfterSwitch.definition.entities, 'write-target switch must not add entities').toHaveLength(1);
    // Restore the fixture identity (read-only refresh; no writes).
    await setStoreActiveSketchId(page, sketchElementId);
    await expect.poll(async () => {
      const system = await readSketchSystem(page);
      return system.hasDesign && system.designSketchId === design.sketchId;
    }, { timeout: 30_000, intervals: [300, 600, 1200] }).toBe(true);
    console.log(
      `[v2-conic] write-target switch zero-write ok; notification=${JSON.stringify(switchNotifications[switchNotifications.length - 1])}`,
    );

    test.info().annotations.push({
      type: 'PASS',
      description:
        'C13-W1 Sketch.Conic true stack (real web + MS + isolated Hub + real 1.0.5 fixture): ' +
        'build-time gated product registration (VITE_SKETCH_V2_EDITOR=enforce + ' +
        'VITE_SKETCH_V2_MODE=enforce; tool registered by the product path, capability still ' +
        'gated, live prototype instrumented via the Vite dev source); 3 real ' +
        'clicks start->end->control with the production feedback overlay (rho 0.5 default, ' +
        'keyboard 0.3); the third click entered the rho confirmation phase (three anchors ' +
        'preserved, zero write) and Enter committed; live PrimitiveTool dynamics added ' +
        'sampled-conic + guide graphics; exactly one transport applySketchEdit carrying one ' +
        'createEntity conic op (rho 0.3, no client identity), server revision +1, one conic ' +
        'entity + 3 vertices with canonical lbid_ and the merged server idMap matching them; ' +
        'visible conic curve via the production display overlay/model; invalid rho 2.9 ' +
        'preserved the three confirmation anchors with a tool error notification, while ' +
        'start=end, right-click cancel and Escape exit produced zero ' +
        'Sketch/SketchDesign/journal/Naming/output changes and zero write RPC; the v2 ' +
        'right-click canvas menu first item 「退出 圆锥」 exited the tool with zero ' +
        'applySketchEdit/BIS writes; a fresh tool start pinned the sketch element id and a ' +
        'store-level active-sketch switch failed closed with the stable write-target-changed ' +
        'notification, tool exit and zero applySketchEdit/BIS writes; v1 overlays not mounted.' +
        (undoCheckPassed
          ? ' One standard Undo (Ctrl+Z) reverted BOTH the conic design entity (Sketch row ' +
            'revision/designHash + SketchDesign aspect) and the SketchOutputRecord/output ' +
            'revision as one operation, and one standard Redo (Ctrl+Y) restored both; this ' +
            'was verified only with the isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=on + output ' +
            'enforce (product default stays off).'
          : undoBaselinePassed
            ? ' Flag-off baseline (SKETCH_V2_OUTPUT_UNDO_GROUP=off + output enforce): exactly ' +
              'two standard Undos were required — undo 1 reverted only the SketchOutputRecord/' +
              'output revision (design revision/entity remained), undo 2 reverted the design; ' +
              'redo 1 restored the design and redo 2 restored the output; zero ' +
              'applySketchEdit/other design-write RPC on every step.'
            : ''),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        (undoCheckPassed
          ? 'One-undo/redo was exercised only under the isolated ' +
            'SKETCH_V2_OUTPUT_UNDO_GROUP=on flag; product default stays off. '
          : undoBaselinePassed
            ? 'The grouped one-undo path was not exercised in this flag-off baseline; the ' +
              'two-step undo/redo baseline (undo: output then design; redo: design then ' +
              'output) was verified instead. Product default stays off. '
          : 'One-undo/redo of the v2 batch was not exercised in this flag-off baseline ' +
            '(requires the isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=on + ' +
            'SKETCH_V2_OUTPUT_MODE=enforce via harness C13_UNDO_GROUP=on, plus ' +
            'SKETCH_V2_CONIC_UNDO=on; product defaults stay off). ') +
        'Solved/Region/DOF display, drag editing, user-reachable capability enablement ' +
        '(ribbon/command path) and capability flip, and off-mode regression were not ' +
        'exercised. The write-target pin true-stack check ' +
        'switches the store active-sketch identity (the authority the pin compares); a ' +
        'second real sketch opened through the tree was not exercised because the ' +
        'greenfield fixture has exactly one sketch.',
    });
  });

  /**
   * C13 user path (attach): draw one `Sketch.Line`, then a `Sketch.Conic` whose
   * start/end clicks hit the line's persisted v2 vertices. Proves the create
   * batch carries `createEntity.vertexAttachments` with the existing stable
   * vertex IDs, the design read surface shows one shared vertex per endpoint
   * (no duplicate vertex IDs), the 1.0.5 output record closes the line+conic
   * loop into exactly one Region with a stable RegionId, a same-vertex
   * start/end conic fails locally with zero writes, and (with the isolated MS
   * `SKETCH_V2_OUTPUT_UNDO_GROUP=on`) one grouped undo/redo restores the
   * pre/post states before a cold reopen keeps design/output identity.
   */
  test('C13 attach: line endpoints shared with conic -> closed Region; grouped undo/redo; duplicate-attachment zero-write; cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    // 1) Fresh real 1.0.5 greenfield fixture (empty v2 sketch) through the Hub.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: PROJECT_NAME,
      imodelName: IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    let ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);

    const summaries = await listSketches(page, ctx);
    const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
    expect(v2Summaries.length, `scope ${ctx.scopeId} must have exactly one v2 sketch: ${JSON.stringify(summaries)}`)
      .toBe(1);
    const sketchElementId = v2Summaries[0]!.id;
    if (EXPECTED_ELEMENT_ID !== undefined)
      expect(sketchElementId, 'sketch element id must match the fixture manifest').toBe(EXPECTED_ELEMENT_ID);
    const design0 = await readDesign(page, ctx, sketchElementId);
    expect(design0.definition.entities, 'fixture v2 design must be empty (greenfield)').toHaveLength(0);
    if (EXPECTED_SKETCH_ID !== undefined)
      expect(design0.sketchId, 'sketchId must match the fixture manifest').toBe(EXPECTED_SKETCH_ID);
    if (EXPECTED_DESIGN_HASH !== undefined)
      expect(design0.designHash, 'designHash must match the fixture manifest').toBe(EXPECTED_DESIGN_HASH);
    if (EXPECTED_JOURNAL_SEQ !== undefined)
      expect(String(design0.journalSeq), 'journalSeq must match the fixture manifest').toBe(EXPECTED_JOURNAL_SEQ);
    const frame = resolvedFrameOf(design0);
    expect(frame.normal, 'fixture sketch plane must be XY (Top view premise)').toEqual({ x: 0, y: 0, z: 1 });
    console.log(
      `[v2-conic-attach] fixture element=${sketchElementId} sketch=${design0.sketchId} ` +
        `rev=${design0.sketchRevision} seq=${design0.journalSeq}`,
    );

    // 2) Enter the v2 sketch through the real feature tree.
    await enterSketchFromTree(page, sketchElementId);
    const display = page.getByTestId('sketch-v2-display');
    await expect(display).toHaveAttribute('data-solver-state', 'design-nominal');
    await expect(display).toHaveAttribute('data-sketch-id', design0.sketchId);
    await expect(display).toHaveAttribute('data-curve-count', '0');
    const readout = page.getByTestId('sketch-v2-design-readout');
    await expect(readout).toHaveAttribute('data-mode', 'enforce');
    await expect(readout).toHaveAttribute('data-entity-count', '0');

    // Both sketch tools are product-registered in this enforce build; the
    // attach flow must use the product registration, not an E2E re-register.
    for (const toolId of [LINE_TOOL_ID, TOOL_ID]) {
      await expect.poll(async () => page.evaluate((id) => {
        const app = (window as unknown as {
          __lubanE2E?: { coreFrontend?: { IModelApp?: { tools?: { find?: (toolId: string) => unknown } } } };
        }).__lubanE2E?.coreFrontend?.IModelApp;
        return app?.tools?.find?.(id) !== undefined;
      }, toolId), { timeout: 30_000, intervals: [250, 500, 1000] }).toBe(true);
    }
    const sketchSystemReady = async (expectedRevision?: number): Promise<boolean> => {
      const system = await readSketchSystem(page);
      return system.available
        && system.sketchV2Mode === 'enforce'
        && system.sketchV2EditorMode === 'enforce'
        && system.hasDesign
        && system.designSketchId === design0.sketchId
        && (expectedRevision === undefined || system.designRevision === expectedRevision);
    };
    await expect.poll(() => sketchSystemReady(design0.sketchRevision), {
      timeout: 60_000,
      intervals: [500, 1000, 2000],
    }).toBe(true);
    await installNotificationSpy(page);

    // 3) Draw the line with the real `Sketch.Line` v2 write path (C2-W04).
    await startTool(page, LINE_TOOL_ID);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === LINE_TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; line tool=${JSON.stringify(await readToolProbe(page))} ` +
          `system=${JSON.stringify(await readSketchSystem(page))}`,
      );
    }
    expect((await readToolProbe(page)).pinnedSketchId, 'line tool must pin the active sketch element id')
      .toBe(sketchElementId);
    await expect.poll(async () => readStoreToolId(page), { timeout: 10_000 }).toBe(LINE_TOOL_ID);
    await disableSnap(page);
    await setTopViewFor(page, [
      ATTACH_LINE_START,
      ATTACH_LINE_END,
      ATTACH_CONIC_CONTROL,
    ].map((point) => frameToWorld(frame, point)));
    const lineBox = await canvasBoxOf(page);

    await clickLocal(page, lineBox, frame, ATTACH_LINE_START);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(1);
    const editsBeforeLine = transport.applySketchEdit.length;
    const otherWritesBeforeLine = transport.otherWrites.length;
    await clickLocal(page, lineBox, frame, ATTACH_LINE_END);
    await expect.poll(async () => {
      try {
        return (await readDesign(page, ctx, sketchElementId)).sketchRevision;
      } catch {
        return null;
      }
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(design0.sketchRevision + 1);
    // The success callback (or a safe chain reset) runs after the whole
    // applySketchEdit returns (design + output), so <=1 anchor means settled.
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 15_000 })
      .toBeLessThanOrEqual(1);
    const designLine = await readDesign(page, ctx, sketchElementId);
    expect(designLine.definition.entities, 'line commit must create exactly one entity').toHaveLength(1);
    const lineEntity = designLine.definition.entities[0]!;
    expect(lineEntity.kind, 'the created entity is the line').toBe('line');
    expect(lineEntity.id, 'line entity identity must be canonical lbid_').toMatch(/^lbid_[0-9a-f]{32}$/);
    expect(lineEntity.vertexIds, 'a v2 line owns exactly two vertices').toHaveLength(2);
    const lineVertices = designLine.definition.vertices.filter(
      (vertex) => vertex.ownerEntityId === lineEntity.id,
    );
    expect(lineVertices, 'line vertex rows').toHaveLength(2);
    const lineStartVertex = lineVertices.find((vertex) => vertex.role === 'start');
    const lineEndVertex = lineVertices.find((vertex) => vertex.role === 'end');
    expect(lineStartVertex, 'line start vertex with role start').toBeDefined();
    expect(lineEndVertex, 'line end vertex with role end').toBeDefined();
    const lineStartNominal = localOf(lineStartVertex!.nominal);
    const lineEndNominal = localOf(lineEndVertex!.nominal);
    const lineGeometry = lineEntity.geometry as unknown as { kind: 'line'; start: LocalPoint; end: LocalPoint };
    expect(lineGeometry.kind).toBe('line');
    expectLocalClose(lineGeometry.start, lineStartNominal, 'line.start == start vertex nominal', 1e-9);
    expectLocalClose(lineGeometry.end, lineEndNominal, 'line.end == end vertex nominal', 1e-9);

    // Line transport: one createEntity line op, no client identity, no attachment.
    expect(transport.applySketchEdit.length - editsBeforeLine, 'exactly one applySketchEdit for the line').toBe(1);
    expect(transport.otherWrites.length - otherWritesBeforeLine, 'no other write RPC for the line').toBe(0);
    const lineEdit = transport.applySketchEdit[editsBeforeLine]!;
    expect(lineEdit.requestVersion).toBe(2);
    expect(lineEdit.opKinds, 'one createEntity line op').toEqual(['createEntity']);
    expect(lineEdit.geometryKinds, 'line geometry on the wire').toEqual(['line']);
    expect(lineEdit.entityHasClientId, 'line entity identity is server-minted').toBe(false);
    expect(lineEdit.attachments, 'the plain line has no vertex attachment').toHaveLength(0);
    await expect(display).toHaveAttribute('data-curve-count', '1', { timeout: 20_000 });
    await expect(display).toHaveAttribute('data-vertex-count', '2', { timeout: 20_000 });
    await expect(readout).toHaveAttribute('data-entity-count', '1', { timeout: 20_000 });
    await expect(readout).toHaveAttribute('data-entities-by-kind', 'line:1', { timeout: 20_000 });
    const afterLineSql = await readBisSnapshot(page);
    const afterLineOutput = outputRecordOf(afterLineSql);
    expect(afterLineOutput, 'the 1.0.5 output producer must write a record for the line').not.toBeNull();
    expect(
      regionsOfRecord(afterLineOutput),
      'one open line alone must not produce any Region',
    ).toHaveLength(0);
    console.log(
      `[v2-conic-attach] line commit element=${sketchElementId} rev=${designLine.sketchRevision} ` +
        `line=${lineEntity.id} start=${lineStartVertex!.id} end=${lineEndVertex!.id} ` +
        `extractor=${String(afterLineOutput!.row.extractorVersion ?? '')}`,
    );
    await exitToolWithEscape(page, LINE_TOOL_ID, 'line');

    // 4) Conic attach: start/end clicks use the line endpoints' design nominal
    //    (the on-screen vertices). The tool must resolve both existing v2
    //    vertices and put exact attachment targets into the createEntity op.
    await expect.poll(() => sketchSystemReady(designLine.sketchRevision), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; attach tool=${JSON.stringify(await readToolProbe(page))} ` +
          `system=${JSON.stringify(await readSketchSystem(page))}`,
      );
    }
    expect((await readToolProbe(page)).pinnedSketchId, 'attach tool must pin the fixture sketch element id')
      .toBe(sketchElementId);
    await expect.poll(async () => readStoreToolId(page), { timeout: 10_000 }).toBe(TOOL_ID);
    await disableSnap(page);
    await setTopViewFor(page, [
      lineStartNominal,
      lineEndNominal,
      ATTACH_CONIC_CONTROL,
    ].map((point) => frameToWorld(frame, point)));
    const attachBox = await canvasBoxOf(page);

    await clickLocal(page, attachBox, frame, lineStartNominal);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(1);
    const startAttachProbe = await readToolProbe(page);
    expect(
      startAttachProbe.attachments[0],
      `conic start click must resolve the line start vertex: ${JSON.stringify(startAttachProbe.attachments)}`,
    ).not.toBeNull();
    expect(startAttachProbe.attachments[0]!.role, 'conic start anchor structural role').toBe('start');
    expect(startAttachProbe.attachments[0]!.targetKind).toBe('vertex');
    expect(startAttachProbe.attachments[0]!.entityId, 'attachment target owner entity').toBe(lineEntity.id);
    expect(startAttachProbe.attachments[0]!.vertexId, 'attachment target vertex identity').toBe(lineStartVertex!.id);
    expect(startAttachProbe.attachments[0]!.targetRole, 'attachment target owner role').toBe('start');

    await clickLocal(page, attachBox, frame, lineEndNominal);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(2);
    const endAttachProbe = await readToolProbe(page);
    expect(
      endAttachProbe.attachments[1],
      `conic end click must resolve the line end vertex: ${JSON.stringify(endAttachProbe.attachments)}`,
    ).not.toBeNull();
    expect(endAttachProbe.attachments[1]!.role, 'conic end anchor structural role').toBe('end');
    expect(endAttachProbe.attachments[1]!.vertexId, 'end attachment must be the other line vertex')
      .toBe(lineEndVertex!.id);
    expect(endAttachProbe.attachments[1]!.vertexId).not.toBe(startAttachProbe.attachments[0]!.vertexId);
    expect(endAttachProbe.attachments[1]!.targetRole, 'attachment target owner role').toBe('end');
    console.log(`[v2-conic-attach] anchors attached: ${JSON.stringify(endAttachProbe.attachments)}`);

    const editsBeforeConic = transport.applySketchEdit.length;
    const otherWritesBeforeConic = transport.otherWrites.length;
    const beforeConicSql = await readBisSnapshot(page);
    await clickLocal(page, attachBox, frame, ATTACH_CONIC_CONTROL);
    await expect.poll(async () => (await readToolProbe(page)).phase, {
      timeout: 10_000,
      intervals: [200, 400, 800],
    }).toBe('confirming');
    expect(transport.applySketchEdit.length, 'third click must not write (confirmation only)')
      .toBe(editsBeforeConic);
    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-attach-confirm.png'), fullPage: false });
    }
    await page.keyboard.press('Enter');
    await expect.poll(async () => {
      try {
        return (await readDesign(page, ctx, sketchElementId)).sketchRevision;
      } catch {
        return null;
      }
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(designLine.sketchRevision + 1);
    // Confirm the grouped design+output RPC has fully returned before undo.
    await expect.poll(async () => {
      const probe = await readToolProbe(page);
      return { phase: probe.phase, anchors: probe.anchors };
    }, { timeout: 15_000, intervals: [200, 400, 800] }).toEqual({ phase: 'drawing', anchors: 0 });

    const designAttach = await readDesign(page, ctx, sketchElementId);
    expect(designAttach.definition.entities, 'line + conic entities after attach commit').toHaveLength(2);
    const attachedLineEntity = designAttach.definition.entities.find((entity) => entity.id === lineEntity.id);
    const conicEntity = designAttach.definition.entities.find((entity) => entity.kind === 'conic');
    expect(attachedLineEntity, 'the line must survive the conic commit').toBeDefined();
    expect(conicEntity, 'one conic entity').toBeDefined();
    expect(conicEntity!.id, 'conic entity identity must be canonical lbid_').toMatch(/^lbid_[0-9a-f]{32}$/);
    expect(conicEntity!.vertexIds, 'a conic owns exactly three vertices').toHaveLength(3);
    expect(new Set(conicEntity!.vertexIds).size, 'conic vertexIds must not repeat').toBe(3);
    expect(attachedLineEntity!.vertexIds, 'the line vertex structure must not change').toHaveLength(2);
    expect(
      [...attachedLineEntity!.vertexIds].sort(),
      'the line keeps its two persistent vertices',
    ).toEqual([lineStartVertex!.id, lineEndVertex!.id].sort());
    const sharedVertexIds = conicEntity!.vertexIds.filter(
      (vertexId) => attachedLineEntity!.vertexIds.includes(vertexId),
    );
    expect(sharedVertexIds.length, 'exactly the two line endpoints are shared with the conic').toBe(2);
    expect([...sharedVertexIds].sort()).toEqual([lineStartVertex!.id, lineEndVertex!.id].sort());

    const vertices = designAttach.definition.vertices;
    expect(vertices, 'two shared endpoints + one conic control vertex = 3 rows').toHaveLength(3);
    const vertexIds = vertices.map((vertex) => vertex.id);
    expect(new Set(vertexIds).size, 'vertex rows must have unique IDs').toBe(3);
    const sharedStartVertex = vertices.find((vertex) => vertex.id === lineStartVertex!.id);
    const sharedEndVertex = vertices.find((vertex) => vertex.id === lineEndVertex!.id);
    expect(sharedStartVertex, 'shared start vertex row').toBeDefined();
    expect(sharedEndVertex, 'shared end vertex row').toBeDefined();
    for (const [label, vertex, ownerRole, conicRole] of [
      ['start', sharedStartVertex!, 'start', 'start'],
      ['end', sharedEndVertex!, 'end', 'end'],
    ] as const) {
      expect(vertex.ownerEntityId, `${label}: lineage owner stays the line`).toBe(lineEntity.id);
      expect(vertex.role, `${label}: lineage role`).toBe(ownerRole);
      expect(vertex.sharedOwners, `${label}: shared owner list`).toHaveLength(1);
      expect(vertex.sharedOwners![0]!.entityId, `${label}: shared owner is the conic`).toBe(conicEntity!.id);
      expect(vertex.sharedOwners![0]!.role, `${label}: shared owner role`).toBe(conicRole);
      expect(
        sketchVertexRoleForEntity(vertex, conicEntity!.id),
        `${label}: canonical owner role resolution for the conic`,
      ).toBe(conicRole);
    }
    const conicGeometry = conicEntity!.geometry as unknown as ConicGeometryRead;
    expect(conicGeometry.kind).toBe('conic');
    expectLocalClose(conicGeometry.start, lineStartNominal, 'conic.start == shared start nominal', 1e-9);
    expectLocalClose(conicGeometry.end, lineEndNominal, 'conic.end == shared end nominal', 1e-9);
    expectLocalClose(conicGeometry.control, ATTACH_CONIC_CONTROL, 'conic.control', 2.5);

    // Attach transport: one createEntity conic op carrying exactly two exact
    // attachment targets (the existing line vertex IDs, no minted identity).
    expect(transport.applySketchEdit.length - editsBeforeConic, 'exactly one applySketchEdit for the attach conic')
      .toBe(1);
    expect(transport.otherWrites.length - otherWritesBeforeConic, 'no other write RPC for the attach conic').toBe(0);
    const conicEdit = transport.applySketchEdit[editsBeforeConic]!;
    expect(conicEdit.requestVersion).toBe(2);
    expect(conicEdit.opKinds, 'one createEntity conic op').toEqual(['createEntity']);
    expect(conicEdit.geometryKinds, 'conic geometry on the wire').toEqual(['conic']);
    expect(conicEdit.entityHasClientId, 'conic entity identity is server-minted').toBe(false);
    expect(conicEdit.attachments, 'exactly two vertex attachments on the wire').toHaveLength(2);
    expect(conicEdit.attachments[0]).toMatchObject({
      role: 'start',
      targetKind: 'vertex',
      entityId: lineEntity.id,
      vertexId: lineStartVertex!.id,
      targetRole: 'start',
    });
    expect(conicEdit.attachments[1]).toMatchObject({
      role: 'end',
      targetKind: 'vertex',
      entityId: lineEntity.id,
      vertexId: lineEndVertex!.id,
      targetRole: 'end',
    });
    await expect(display).toHaveAttribute('data-curve-count', '2', { timeout: 20_000 });
    await expect(display).toHaveAttribute('data-vertex-count', '3', { timeout: 20_000 });
    await expect(readout).toHaveAttribute('data-entity-count', '2', { timeout: 20_000 });
    await expect(readout).toHaveAttribute('data-entities-by-kind', 'conic:1,line:1', { timeout: 20_000 });

    // Output record: the product's own SketchOutputRecord (BIS) must close the
    // shared-vertex line+conic loop into exactly one Region with a stable
    // persistent RegionId. The v3 extractor exists only under the isolated
    // test-only SKETCH_V2_SHARED_VERTEX_REGIONS=enforce flag; if the stack
    // serves v2, the closed-Region output is honestly not claimed here.
    await expect.poll(async () => {
      const view = outputRecordOf(await readBisSnapshot(page));
      return Number(view?.row.sketchRevision);
    }, { timeout: 30_000, intervals: [250, 500, 1000] }).toBe(designAttach.sketchRevision);
    const afterConicSql = await readBisSnapshot(page);
    const afterConicOutput = outputRecordOf(afterConicSql);
    expect(afterConicOutput, 'the conic attach commit must write a SketchOutputRecord').not.toBeNull();
    expect(Number(afterConicOutput!.row.sketchRevision), 'output record is at the attach design head')
      .toBe(designAttach.sketchRevision);
    expect(String(afterConicOutput!.row.designHash), 'output record designHash is the attach design hash')
      .toBe(designAttach.designHash);
    const extractorVersion = String(afterConicOutput!.row.extractorVersion ?? '');
    let conicRegionIdentity: RegionIdentity | null = null;
    if (extractorVersion === 'sketch-region-extractor-v3') {
      const regions = regionsOfRecord(afterConicOutput);
      expect(regions, 'shared-vertex line+conic loop must produce exactly one closed Region').toHaveLength(1);
      conicRegionIdentity = regionIdentityOf(afterConicOutput);
      expect(conicRegionIdentity, 'Region must carry a persistent RegionId + signature').not.toBeNull();
      expect(conicRegionIdentity!.regionId, 'RegionId must be canonical lbid_')
        .toMatch(/^lbid_[0-9a-f]{32}$/);
      expect(conicRegionIdentity!.signature.startsWith('sketch-region-signature-v1:'),
        'Region signature must be the canonical identity-first signature').toBe(true);
      expect(conicRegionIdentity!.loopCount, 'one closed outer loop').toBe(1);
      console.log(
        `[v2-conic-attach] closed Region id=${conicRegionIdentity!.regionId} ` +
          `signature=${conicRegionIdentity!.signature} loops=${conicRegionIdentity!.loopCount}`,
      );
    } else {
      expect(
        regionsOfRecord(afterConicOutput),
        `extractor ${extractorVersion} must not fabricate a Region`,
      ).toHaveLength(0);
      console.log(
        `[v2-conic-attach] closed-Region output gate off (extractor=${extractorVersion}); ` +
          'this run proves design attach only',
      );
    }
    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(SHOT_DIR, 'conic-attach-committed.png'), fullPage: false });
    }
    console.log(
      `[v2-conic-attach] attach commit rev=${designAttach.sketchRevision} ` +
        `line=${lineEntity.id} conic=${conicEntity!.id} shared=${sharedVertexIds.join(',')}`,
    );

    // 5) Optional grouped one-undo/redo (test-only MS flag). One standard Undo
    //    must revert BOTH the conic design entity and the output record to the
    //    post-line state (the line remains); one Redo restores both exactly.
    let attachUndoPassed = false;
    if (UNDO_GROUP_CHECK) {
      await exitConicToolWithEscape(page);
      await page.waitForTimeout(200);
      const txnBeforeUndo = await readTxnState(page);
      console.log(`[v2-conic-attach] pre-undo txns=${JSON.stringify(txnBeforeUndo)}`);
      expect(txnBeforeUndo.undoPossible, 'the attach commit must be undoable before autosave').toBe(true);
      const editsBeforeUndo = transport.applySketchEdit.length;
      const otherWritesBeforeUndo = transport.otherWrites.length;
      const readAttachHead = async (): Promise<DesignHead | null> => {
        try {
          return designHeadOf(await readDesign(page, ctx, sketchElementId));
        } catch {
          return null;
        }
      };

      await page.keyboard.press('Control+z');
      await expect.poll(readAttachHead, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: designLine.sketchRevision,
        entityCount: 1,
        hash: designLine.designHash,
      });
      const afterUndoSql = await readBisSnapshot(page);
      expect(afterUndoSql.outputRecords, 'one grouped undo must revert the output record to the post-line state')
        .toEqual(afterLineSql.outputRecords);
      expect(afterUndoSql.sketchRows, 'one grouped undo must revert the Sketch row to the post-line head')
        .toEqual(afterLineSql.sketchRows);
      expect(afterUndoSql.designAspects, 'one grouped undo must revert the SketchDesign aspect')
        .toEqual(afterLineSql.designAspects);
      const afterUndoDesign = await readDesign(page, ctx, sketchElementId);
      expect(afterUndoDesign.definition.entities, 'the line must survive the conic undo').toHaveLength(1);
      expect(afterUndoDesign.definition.entities[0]!.id).toBe(lineEntity.id);
      expect(afterUndoDesign.definition.vertices, 'the line keeps its two (now single-owner) vertices')
        .toHaveLength(2);
      expect(transport.applySketchEdit.length, 'undo must not send applySketchEdit').toBe(editsBeforeUndo);
      expect(transport.otherWrites.length, 'undo must not send other design-write RPC').toBe(otherWritesBeforeUndo);
      await expect(display).toHaveAttribute('data-curve-count', '1', { timeout: 30_000 });
      await expect(display).toHaveAttribute('data-vertex-count', '2', { timeout: 30_000 });
      await expect(readout).toHaveAttribute('data-entity-count', '1', { timeout: 30_000 });
      console.log('[v2-conic-attach] one grouped undo reverted the conic design + output; line remains');

      await page.keyboard.press('Control+y');
      await expect.poll(readAttachHead, { timeout: 60_000, intervals: [500, 1000, 2000] }).toEqual({
        revision: designAttach.sketchRevision,
        entityCount: 2,
        hash: designAttach.designHash,
      });
      const afterRedoSql = await readBisSnapshot(page);
      expect(afterRedoSql.outputRecords, 'redo must restore the closed-Region output record exactly')
        .toEqual(afterConicSql.outputRecords);
      expect(afterRedoSql.sketchRows, 'redo must restore the attach Sketch row').toEqual(afterConicSql.sketchRows);
      expect(afterRedoSql.designAspects, 'redo must restore the attach SketchDesign aspect')
        .toEqual(afterConicSql.designAspects);
      if (conicRegionIdentity !== null) {
        const redoView = outputRecordOf(afterRedoSql);
        expect(regionIdentityOf(redoView), 'redo must restore the same RegionId + signature')
          .toEqual(conicRegionIdentity);
        expect(Number(redoView?.row.sketchRevision), 'redo output record is at the attach head')
          .toBe(designAttach.sketchRevision);
      }
      expect(transport.applySketchEdit.length, 'redo must not send applySketchEdit').toBe(editsBeforeUndo);
      expect(transport.otherWrites.length, 'redo must not send other design-write RPC').toBe(otherWritesBeforeUndo);
      await expect(display).toHaveAttribute('data-curve-count', '2', { timeout: 30_000 });
      await expect(display).toHaveAttribute('data-vertex-count', '3', { timeout: 30_000 });
      attachUndoPassed = true;
      console.log('[v2-conic-attach] one grouped redo restored the conic design + closed Region');
    } else {
      await exitConicToolWithEscape(page);
      console.log(
        '[v2-conic-attach] grouped undo/redo NOT RUN ' +
          '(requires SKETCH_V2_CONIC_UNDO=on + isolated SKETCH_V2_OUTPUT_UNDO_GROUP=on)',
      );
    }

    // 6) Negative: start and end on the SAME existing vertex -> local
    //    duplicate-vertex-attachment, zero design/output/RPC writes.
    await expect.poll(() => sketchSystemReady(designAttach.sketchRevision), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    await startConicTool(page);
    try {
      await expect.poll(async () => {
        const probe = await readToolProbe(page);
        return probe.toolId === TOOL_ID && probe.planeReady && probe.dynamicsStarted;
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(`${String(error)}; duplicate tool=${JSON.stringify(await readToolProbe(page))}`);
    }
    await disableSnap(page);
    await setTopViewFor(page, [
      lineStartNominal,
      lineEndNominal,
      ATTACH_DUPLICATE_CONTROL,
    ].map((point) => frameToWorld(frame, point)));
    const duplicateBox = await canvasBoxOf(page);
    const editsBeforeDuplicate = transport.applySketchEdit.length;
    const otherWritesBeforeDuplicate = transport.otherWrites.length;
    const notificationsBeforeDuplicate = (await readNotifications(page)).length;
    const beforeDuplicateSql = await readBisSnapshot(page);

    await clickLocal(page, duplicateBox, frame, lineStartNominal);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(1);
    // Wait past the 500 ms double-click window so the second click is a data
    // button (start=end), not a cancel gesture.
    await page.waitForTimeout(900);
    await clickLocal(page, duplicateBox, frame, lineStartNominal);
    await expect.poll(async () => (await readToolProbe(page)).anchors, { timeout: 10_000 }).toBe(2);
    const duplicateProbe = await readToolProbe(page);
    expect(
      duplicateProbe.attachments[0]?.vertexId,
      `negative start must attach the line start vertex: ${JSON.stringify(duplicateProbe.attachments)}`,
    ).toBe(lineStartVertex!.id);
    expect(
      duplicateProbe.attachments[1]?.vertexId,
      `negative end must hit the same vertex: ${JSON.stringify(duplicateProbe.attachments)}`,
    ).toBe(lineStartVertex!.id);
    await clickLocal(page, duplicateBox, frame, ATTACH_DUPLICATE_CONTROL);
    await expect.poll(async () => (await readToolProbe(page)).phase, { timeout: 10_000 })
      .toBe('confirming');
    await page.keyboard.press('Enter');
    await expect.poll(async () => {
      const probe = await readToolProbe(page);
      return { toolId: probe.toolId, phase: probe.phase, anchors: probe.anchors };
    }, { timeout: 15_000, intervals: [200, 400, 800] }).toEqual({
      toolId: TOOL_ID,
      phase: 'drawing',
      anchors: 0,
    });
    const duplicateNotifications = await readNotifications(page);
    expect(
      duplicateNotifications.length,
      'duplicate attachment must surface a local error notification',
    ).toBeGreaterThan(notificationsBeforeDuplicate);
    const duplicateText = duplicateNotifications[duplicateNotifications.length - 1]!.text;
    expect(
      duplicateText,
      `duplicate attachment must use the stable local message: ${duplicateText}`,
    ).toContain('同一草图顶点');
    expect(transport.applySketchEdit.length, 'duplicate attachment must send zero applySketchEdit')
      .toBe(editsBeforeDuplicate);
    expect(transport.otherWrites.length, 'duplicate attachment must send zero other write RPC')
      .toBe(otherWritesBeforeDuplicate);
    expectNoBisWrite(beforeDuplicateSql, await readBisSnapshot(page), 'duplicate attachment');
    const designAfterDuplicate = await readDesign(page, ctx, sketchElementId);
    expect(designAfterDuplicate.sketchRevision, 'duplicate attachment must not change the design revision')
      .toBe(designAttach.sketchRevision);
    expect(designAfterDuplicate.designHash, 'duplicate attachment must not change the design hash')
      .toBe(designAttach.designHash);
    expect(designAfterDuplicate.definition.entities, 'duplicate attachment must not add entities').toHaveLength(2);
    console.log('[v2-conic-attach] same-vertex start/end zero-write ok');
    await exitConicToolWithEscape(page);

    // 7) Cold reopen: a full navigation creates a new per-session briefcase
    //    (the helper flushes pending changes first). Design bytes/identity and
    //    the output record (including the closed Region identity) must survive.
    const preReopenDesign = await readDesign(page, ctx, sketchElementId);
    const preReopenSql = await readBisSnapshot(page);
    const preReopenOutput = outputRecordOf(preReopenSql);
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    ctx = reopenedCtx;
    await enterSketchFromTree(page, sketchElementId);
    const reopenedDisplay = page.getByTestId('sketch-v2-display');
    await expect(reopenedDisplay).toHaveAttribute('data-sketch-id', design0.sketchId);
    await expect(reopenedDisplay).toHaveAttribute('data-curve-count', '2', { timeout: 60_000 });
    await expect(reopenedDisplay).toHaveAttribute('data-vertex-count', '3');
    await expect.poll(() => sketchSystemReady(preReopenDesign.sketchRevision), {
      timeout: 60_000,
      intervals: [500, 1000, 2000],
    }).toBe(true);
    const reopenedDesign = await readDesign(page, reopenedCtx, sketchElementId);
    expect(reopenedDesign.sketchId, 'cold reopen keeps the sketch identity').toBe(preReopenDesign.sketchId);
    expect(reopenedDesign.sketchRevision, 'cold reopen keeps the design head revision')
      .toBe(preReopenDesign.sketchRevision);
    expect(reopenedDesign.designHash, 'cold reopen keeps the design hash').toBe(preReopenDesign.designHash);
    expect(reopenedDesign.journalSeq, 'cold reopen keeps the journal head').toBe(preReopenDesign.journalSeq);
    expect(reopenedDesign.definition, 'cold reopen keeps the design definition byte/identity')
      .toEqual(preReopenDesign.definition);
    const reopenedSql = await readBisSnapshot(page);
    expect(reopenedSql.outputRecords, 'cold reopen keeps the SketchOutputRecord byte-identical')
      .toEqual(preReopenSql.outputRecords);
    expect(reopenedSql.sketchRows, 'cold reopen keeps the Sketch row').toEqual(preReopenSql.sketchRows);
    expect(reopenedSql.designAspects, 'cold reopen keeps the SketchDesign aspect').toEqual(preReopenSql.designAspects);
    if (conicRegionIdentity !== null) {
      const reopenedView = outputRecordOf(reopenedSql);
      expect(regionIdentityOf(reopenedView), 'cold reopen keeps the closed Region identity')
        .toEqual(conicRegionIdentity);
      expect(Number(reopenedView?.row.sketchRevision), 'cold reopen output record head')
        .toBe(preReopenDesign.sketchRevision);
      expect(String(reopenedView?.row.extractorVersion ?? ''), 'cold reopen keeps the extractor version')
        .toBe(String(preReopenOutput?.row.extractorVersion ?? ''));
    }
    console.log(
      `[v2-conic-attach] cold reopen ok rev=${reopenedDesign.sketchRevision} ` +
        `hash=${reopenedDesign.designHash} entities=${reopenedDesign.definition.entities.length}`,
    );

    test.info().annotations.push({
      type: 'PASS',
      description:
        'C13 attach user path on the isolated true stack (real web + MS + Hub + real 1.0.5 ' +
        'fixture, enforce-build product registration): Sketch.Line v2 commit (one applySketchEdit, ' +
        'one createEntity line, server lbid_ entity + 2 vertices); Sketch.Conic start/end clicks ' +
        'resolved the line\'s existing v2 vertices (probe + wire vertexAttachments carry the exact ' +
        'line entity/vertex IDs and owner roles start/end, no client identity); the design read ' +
        'shows 3 unique vertex rows with the two shared vertices owned by the line with the conic ' +
        'as co-owner (canonical start/end roles) and conic geometry start/end equal to the design ' +
        'nominals; the 1.0.5 SketchOutputRecord at the attach head reports extractor ' +
        (conicRegionIdentity !== null
          ? 'v3 with exactly one closed Region (canonical persistent RegionId + ' +
            'sketch-region-signature-v1, one loop); '
          : 'without a closed Region (shared-vertex Region gate off in this run); ') +
        (attachUndoPassed
          ? 'one grouped Undo reverted the conic design + output record to the post-line state ' +
            '(line remains) and one Redo restored the identical design hash and output record ' +
            '(same RegionId/signature) with zero write RPC; '
          : 'grouped undo/redo was not exercised in this run; ') +
        'a second conic whose start and end both hit the same line vertex failed locally with the ' +
        'stable duplicate-vertex-attachment message, zero applySketchEdit/BIS writes and unchanged ' +
        'design head; a full-navigation cold reopen kept the design definition, Sketch row, ' +
        'design aspect and SketchOutputRecord (including the closed Region identity) identical. ' +
        'Product `sketchConic` capability remains gated; this is a test-only isolated run.',
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB and not a capability flip: the closed-Region output ' +
        'path was served only by the isolated test-only SKETCH_V2_SHARED_VERTEX_REGIONS=enforce ' +
        'flag, and grouped undo only by the test-only SKETCH_V2_OUTPUT_UNDO_GROUP=on flag ' +
        '(product defaults stay off). Co-owner (conic) as an interactive attach target, ' +
        'drag/move of shared vertices through the UI, generalize v1 1.0 mm auto-weld inference, ' +
        'non-line conic attachments, other sketch tools, and off-mode regression were not ' +
        'exercised. The closed Region evidence is read through the product\'s own ' +
        'SketchOutputRecord ECSql read (BIS truth); no private RPC DTO was added or exposed.',
    });
  });
});
