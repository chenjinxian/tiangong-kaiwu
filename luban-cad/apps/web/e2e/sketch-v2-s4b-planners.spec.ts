/**
 * S4b E2 integration spec (test-only, 2026-12-13): pure planner -> builder -> RPC
 * seam for the v1-equivalent Midline / translation-only Transform planners.
 *
 * Honest scope:
 * - Real browser + real Vite dev server + real isolated Hub + real candidate
 *   modeling-server host process. The document is the real SK-C13 1.0.5
 *   greenfield v2-sketch fixture opened as a real MS briefcase.
 * - Tools stay disabled: `Sketch.Midline` / `Sketch.Transform` are not
 *   registered or clicked. This spec dynamically imports the non-literal Vite
 *   dev modules for the S4a plan step mapper, S4a commit helper, Midline planner
 *   and Transform planner, builds a page-local `SketchV2EditCommitSystem`, and
 *   drives the same `createSketchEditBatch` -> `build()` (shared strict parser)
 *   -> `commitSketchV2Edit` -> `applySketchEdit` seam the product uses.
 * - Batch A: S4a plan creates L1 (0,0->10,0) and L3 (20,0->30,0) via
 *   createEntity; Batch B: SK-C13 vertexAttachments attaches L2 start to the
 *   persisted L1 end vertex (shared vertex). If the attach path is rejected by
 *   the candidate MS, the spec records the cell NOT RUN (no simulation/fallback)
 *   and continues with non-shared cells; Batch E and its undo/redo cell depend on
 *   the shared vertex and are then NOT RUN too.
 * - Batch C: Midline plan (3 ordered ops) committed through the same seam;
 *   persisted line/point/midpoint constraint and the CommandJournal receipt
 *   solve summary are asserted. This spec does NOT assert outputEligible.
 * - Batch D/E: translation-only Transform plans; only updateEntity ops in
 *   canonical entity-ID order; shared vertex identity/nominal moves with L1,
 *   L2 end stays fixed, no new constraints/identities.
 * - Undo/Redo of Batch E uses the product ribbon buttons
 *   (`part-studio-ribbon-undo`/`-redo`) promptly, before the deliberately long
 *   autosave debounce (600000 ms); one undo must restore the exact post-D design
 *   head/geometry and one redo must restore E, with zero applySketchEdit sends.
 *   If the native undo stack/grouping cannot provide exactly that (for example
 *   because output grouping/stack mode confounds), the cell is recorded NOT RUN
 *   instead of weakening the assertion.
 * - Local planner failure probe: a zero-length Midline input returns
 *   ok:false/zeroWrite and sends zero RPC.
 * - Push + cold reopen on a NEW page/WS session (new briefcase connection): exact final head,
 *   IDs/geometry, shared vertex ownership and midpoint bindings must persist;
 *   exactly one Sketch row / one SketchDesign aspect / one journal head, zero
 *   SketchOutputRecord rows (output off) and zero design-write RPC during the
 *   reopen.
 * - Every commit is checked Node-side with the shared strict
 *   `parseSketchDesignReadResultV2` parser (revision/designHash/journalSeq equal
 *   the write result), an ORDER BY ECSql snapshot (one aspect/Sketch row/one
 *   journal event+projection for that seq), and byte-identical legacy
 *   `Sketch.params`. No output record is expected or created.
 *
 * Run through `scripts/e2e-sketch-v2-s4b.ps1` (test-only runner; the candidate
 * MS must already be running with the v2 enforce gates and output off):
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT at the stack
 *   SKETCH_V2_STACK_STATE=<readable stack-state JSON: exact 11 gates + empty highWaterDir>
 *     (validated Node-side before any Hub/MS write; direct invocation included)
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 *   optional manifest cross-checks: E2E_SKETCH_V2_SKETCH_ELEMENT_ID / _SKETCH_ID
 *     / _DESIGN_HASH / _JOURNAL_SEQ / _LEGACY_PARAMS
 *
 * This spec does not commit, publish, change product code, enable tools, or
 * claim 1:1/E2-product/UI/tool-enablement/release/QA status.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchPoint2,
} from '@luban-cad/shared';
import {
  authHeaders,
  borrowWriteLease,
  briefcaseDbKey,
  flushPendingChanges,
  getApiToken,
  gotoRoute,
  loginWithSession,
  openSeedImodelEditor,
  readModelScopeId,
  readOpenBriefcaseInfo,
  waitEditorReady,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

type DesignEntity = SketchDesignV2Read['definition']['entities'][number];
type DesignVertex = SketchDesignV2Read['definition']['vertices'][number];
type DesignConstraint = SketchDesignV2Read['definition']['constraints'][number];

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_S4B_PROJECT_NAME
  ?? `E2E Sketch V2 S4b Planners ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_S4B_IMODEL_NAME ?? 'E2E Sketch V2 S4b Seed';
const EXPECTED_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const EXPECTED_LEGACY_PARAMS = process.env.E2E_SKETCH_V2_LEGACY_PARAMS;
/**
 * The verified stack gates promise the SK-C13 attach path. A NOT RUN Batch B
 * therefore fails the run by default; only an explicit, deliberate NOT RUN run
 * may set this env to 1 (final annotation then says PASS WITH NOT RUN).
 */
const ALLOW_NOT_RUN = process.env.E2E_S4B_ALLOW_NOT_RUN === '1';

/** Exact stack gates this spec depends on (Node-side preflight; runner mirrors it). */
const REQUIRED_STACK_FLAGS: Readonly<Record<string, string>> = Object.freeze({
  RPC_SKETCH_V2_MODE: 'enforce',
  RPC_V2_FIELDS_MODE: 'enforce',
  SKETCH_V2_CREATE: 'on',
  SKETCH_V2_DELETE: 'on',
  SKETCH_V2_SOLVER_MODE: 'worker',
  SKETCH_V2_SHARED_VERTEX_REGIONS: 'enforce',
  NAMING_V2_ENABLED: 'true',
  SKETCH_OUTPUT_RECORD_V105_ENABLED: 'true',
  SKETCH_V2_OUTPUT_MODE: 'off',
  LUBAN_SOLVER_PROFILE: 'local-lan',
  LUBAN_SOLVER_MODE: 'worker',
});

/**
 * Direct config/spec invocation must fail closed on the same verified stack
 * state the runner checks: readable JSON, all 11 exact flags, and an EMPTY
 * high-water directory (a fresh journal ledger). Runs before any Hub/MS write.
 */
function verifyStackStatePreflight(): void {
  const statePath = process.env.SKETCH_V2_STACK_STATE;
  if (statePath === undefined || statePath.trim() === '') {
    throw new Error(
      'SKETCH_V2_STACK_STATE is required (readable stack-state JSON with exact flags and a fresh empty highWaterDir)',
    );
  }
  const absoluteStatePath = resolve(statePath);
  if (!existsSync(absoluteStatePath) || !statSync(absoluteStatePath).isFile()) {
    throw new Error(`SKETCH_V2_STACK_STATE does not exist or is not a file: ${absoluteStatePath}`);
  }
  let state: unknown;
  try {
    // Tolerate a UTF-8 BOM (PowerShell 5.1 Set-Content -Encoding utf8 emits one).
    const rawStateText = readFileSync(absoluteStatePath, 'utf8');
    const text = rawStateText.charCodeAt(0) === 0xfeff ? rawStateText.slice(1) : rawStateText;
    state = JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`SKETCH_V2_STACK_STATE is not readable JSON: ${String(error)}`);
  }
  if (state === null || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('SKETCH_V2_STACK_STATE must be a JSON object');
  }
  const flags = (state as { flags?: unknown }).flags;
  if (flags === null || typeof flags !== 'object' || Array.isArray(flags)) {
    throw new Error('SKETCH_V2_STACK_STATE.flags must be an object');
  }
  const mismatches: string[] = [];
  for (const [name, expected] of Object.entries(REQUIRED_STACK_FLAGS)) {
    const actual = (flags as Record<string, unknown>)[name];
    if (typeof actual !== 'string' || actual.trim() !== expected) {
      mismatches.push(`${name}=${String(actual)} (expected ${expected})`);
    }
  }
  if (mismatches.length > 0) {
    throw new Error(`SKETCH_V2_STACK_STATE flag mismatch: ${mismatches.join('; ')}`);
  }
  const highWaterRaw = (state as { highWaterDir?: unknown }).highWaterDir;
  if (typeof highWaterRaw !== 'string' || highWaterRaw.trim() === '') {
    throw new Error('SKETCH_V2_STACK_STATE.highWaterDir is required');
  }
  const highWaterDir = resolve(highWaterRaw);
  if (!existsSync(highWaterDir) || !statSync(highWaterDir).isDirectory()) {
    throw new Error(`highWaterDir does not exist or is not a directory: ${highWaterDir}`);
  }
  if (readdirSync(highWaterDir).length !== 0) {
    throw new Error(
      `highWaterDir must be empty before any write (fresh journal ledger): ${highWaterDir}`,
    );
  }
}

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// Batch constants (AIRR S4b §4.1/§4.2)
// ---------------------------------------------------------------------------

const L1_START: SketchPoint2 = { x: 0, y: 0 };
const L1_END: SketchPoint2 = { x: 10, y: 0 };
const L3_START: SketchPoint2 = { x: 20, y: 0 };
const L3_END: SketchPoint2 = { x: 30, y: 0 };
const L2_START: SketchPoint2 = { x: 10, y: 0 };
const L2_END: SketchPoint2 = { x: 10, y: 10 };
const MIDLINE_INPUT = { mid: { u: 2, v: 3 }, end: { u: -4, v: 7 } } as const;
const MIDLINE_START: SketchPoint2 = { x: 8, y: -1 };
const MIDLINE_END: SketchPoint2 = { x: -4, y: 7 };
const MIDLINE_POINT: SketchPoint2 = { x: 2, y: 3 };
const ZERO_MIDLINE_INPUT = { mid: { u: 0, v: 0 }, end: { u: 0, v: 0 } } as const;
const TRANSFORM_D = { u: 2, v: -3 } as const;
const TRANSFORM_E = { u: 1, v: 2 } as const;

const DRAFT_L1 = 's4b:L1';
const DRAFT_L3 = 's4b:L3';
const DRAFT_L2 = 's4b:L2';
const MIDLINE_DRAFT_LINE = 'v2midline:line';
const MIDLINE_DRAFT_MID = 'v2midline:mid';
const MIDLINE_DRAFT_MIDPOINT = 'v2midline:midpoint';

// ---------------------------------------------------------------------------
// Page transport (the page's own authenticated /ipc RPC session)
// ---------------------------------------------------------------------------

/**
 * Node-side deadline for page.evaluate probes. `page.evaluate` has no default
 * timeout; a lost /ipc session can hang the whole test budget. Fail fast with a
 * truthful diagnosis instead.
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

async function listSketches(page: Page, ctx: BSeedEditorContext): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'listSketches must return an array').toBe(true);
  return raw as SketchSummaryLike[];
}

/** Strict `getSketchDesign` read (shared parser on the Node side). */
function parseDesign(raw: unknown): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.s4b.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign must be a v2 design, got ${parsed.kind}` +
        `${parsed.kind === 'unavailable' ? ` ${parsed.code}` : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  expect(parsed.designHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(Number.isSafeInteger(parsed.sketchRevision) && parsed.sketchRevision > 0).toBe(true);
  expect(Number.isSafeInteger(parsed.journalSeq) && parsed.journalSeq > 0).toBe(true);
  return parsed;
}

async function readDesignPayload(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<{ raw: unknown; design: SketchDesignV2Read }> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  return { raw, design: parseDesign(raw) };
}

async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read> {
  return (await readDesignPayload(page, ctx, sketchElementId)).design;
}

// ---------------------------------------------------------------------------
// Page-local planner adapter (dynamic non-literal Vite module imports)
// ---------------------------------------------------------------------------

interface SanitizedIdMapEntry {
  draftKey: string;
  stableId: string;
  kind: string;
}

interface SanitizedOutcome {
  ok: boolean;
  sketchId?: string;
  sketchRevision?: number;
  designHash?: string;
  journalSeq?: number;
  idMap?: SanitizedIdMapEntry[];
  mergedIdMap?: SanitizedIdMapEntry[];
  code?: string;
  error?: string;
  path?: string;
  opIndex?: number;
  opId?: string;
}

interface CapturedGeometrySummary {
  kind: string | null;
  start: SketchPoint2 | null;
  end: SketchPoint2 | null;
  position: SketchPoint2 | null;
  center: SketchPoint2 | null;
  radius: number | null;
}

interface CapturedVertexAttachmentSummary {
  role: string | null;
  targetKind: string | null;
  entityId: string | null;
  vertexId: string | null;
  targetRole: string | null;
  draftKey: string | null;
}

interface CapturedBindingSummary {
  ref: Record<string, unknown> | null;
  role: string;
  side?: string;
}

interface CapturedOpSummary {
  kind: string;
  opId: string | null;
  draftKey: string | null;
  entityId: string | null;
  constraintKind: string | null;
  geometry: CapturedGeometrySummary | null;
  vertexAttachments: CapturedVertexAttachmentSummary[];
  bindings: CapturedBindingSummary[];
}

interface CapturedRequestSummary {
  requestVersion: number | null;
  sketchId: string | null;
  baseRevision: number | null;
  baseDesignHash: string | null;
  baseJournalSeq: number | null;
  ops: CapturedOpSummary[];
}

interface AdapterResult {
  stage: 'commit' | 'plan-failure' | 'design-parse-failure';
  parsedKind: string;
  designIssueCode?: string | null;
  /** Planner result for midline/transform (plain data). */
  planResult?: unknown;
  outcome?: SanitizedOutcome;
  capturedRequests: CapturedRequestSummary[];
}

type AdapterKind = 'plan' | 'midline' | 'transform' | 'midline-failure';

interface AdapterInput {
  kind: AdapterKind;
  rawDesign: unknown;
  dbKey: string;
  sessionId: string;
  scopeId: string;
  batchId: string;
  plan?: unknown;
  midline?: unknown;
  transform?: unknown;
}

/**
 * One page-local planner/builder/commit run. The module imports use non-literal
 * paths so Node-side tsc does not resolve the browser modules; inside the page
 * Vite resolves the real dev sources.
 *
 * `applyV2Edit` is the S4a `SketchV2EditCommitSystem` shape: open a batch from
 * the current strict-parsed design, run the plan mapping, `build()` (shared
 * strict parser), then `commitSketchV2Edit` (enforce) through the page's own
 * authenticated `/ipc` session. Only derived facts are returned.
 */
async function runAdapter(page: Page, input: AdapterInput): Promise<AdapterResult> {
  return withTimeout(page.evaluate(async (value: AdapterInput): Promise<AdapterResult> => {
    // Non-literal path: Node-side tsc must not resolve the browser module.
    const readPath = '/src/modules/part-studio/internal/sketch-v2-readsurface.ts';
    const editorPath = '/src/modules/part-studio/internal/sketch-v2-editor.ts';
    const editPlanPath = '/src/modules/part-studio/internal/sketch-v2-edit-plan.ts';
    const midlinePath = '/src/modules/part-studio/internal/sketch-v2-midline-plan.ts';
    const transformPath = '/src/modules/part-studio/internal/sketch-v2-transform-plan.ts';
    const readMod = await import(readPath) as {
      parseSketchDesignReadV2(raw: unknown, path?: string): {
        kind: string;
        design?: unknown;
        issue?: { code?: string };
      };
    };
    const editorMod = await import(editorPath) as {
      createSketchEditBatch(design: unknown, options?: { batchId?: string }): unknown;
      commitSketchV2Edit(input: {
        mode: string;
        design?: unknown;
        request: unknown;
        send?: (request: unknown) => Promise<unknown>;
      }): Promise<unknown>;
    };
    const planMod = await import(editPlanPath) as {
      commitSketchV2EditPlan(system: unknown, plan: unknown): Promise<unknown>;
    };
    const midlineMod = await import(midlinePath) as {
      planSketchV2Midline(input: unknown): unknown;
    };
    const transformMod = await import(transformPath) as {
      planSketchV2Transform(design: unknown, input: unknown): unknown;
    };

    const parsed = readMod.parseSketchDesignReadV2(value.rawDesign, 'e2e.s4b.design');
    if (parsed.kind !== 'ready' || parsed.design === undefined) {
      return {
        stage: 'design-parse-failure',
        parsedKind: parsed.kind,
        designIssueCode: parsed.issue?.code ?? null,
        capturedRequests: [],
      };
    }
    const design = parsed.design;

    const app = (window as unknown as {
      __lubanE2EApp?: {
        callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
      };
    }).__lubanE2EApp;
    if (!app?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    const callFeatureRpc = app.callFeatureRpc.bind(app);

    const asRecord = (candidate: unknown): Record<string, unknown> | undefined =>
      candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate)
        ? candidate as Record<string, unknown>
        : undefined;
    const pointOf = (candidate: unknown): { x: number; y: number } | null => {
      const record = asRecord(candidate);
      if (record === undefined) return null;
      return typeof record.x === 'number' && typeof record.y === 'number'
        ? { x: record.x, y: record.y }
        : null;
    };
    const summarizeOp = (op: Record<string, unknown>): CapturedOpSummary => {
      const geometry = asRecord(op.geometry);
      const attachments = Array.isArray(op.vertexAttachments) ? op.vertexAttachments : [];
      const bindings = Array.isArray(op.bindings) ? op.bindings : [];
      return {
        kind: typeof op.kind === 'string' ? op.kind : '',
        opId: typeof op.opId === 'string' ? op.opId : null,
        draftKey: typeof op.draftKey === 'string' ? op.draftKey : null,
        entityId: typeof op.entityId === 'string' ? op.entityId : null,
        constraintKind: typeof op.constraintKind === 'string' ? op.constraintKind : null,
        geometry: geometry === undefined
          ? null
          : {
              kind: typeof geometry.kind === 'string' ? geometry.kind : null,
              start: pointOf(geometry.start),
              end: pointOf(geometry.end),
              position: pointOf(geometry.position),
              center: pointOf(geometry.center),
              radius: typeof geometry.radius === 'number' ? geometry.radius : null,
            },
        vertexAttachments: attachments.map((attachment): CapturedVertexAttachmentSummary => {
          const record = asRecord(attachment) ?? {};
          const target = asRecord(record.target) ?? {};
          return {
            role: typeof record.role === 'string' ? record.role : null,
            targetKind: typeof target.kind === 'string' ? target.kind : null,
            entityId: typeof target.entityId === 'string' ? target.entityId : null,
            vertexId: typeof target.vertexId === 'string' ? target.vertexId : null,
            targetRole: typeof target.role === 'string' ? target.role : null,
            draftKey: typeof target.draftKey === 'string' ? target.draftKey : null,
          };
        }),
        bindings: bindings.map((binding): CapturedBindingSummary => {
          const record = asRecord(binding) ?? {};
          const ref = asRecord(record.ref);
          return {
            ref: ref === undefined ? null : { ...ref },
            role: typeof record.role === 'string' ? record.role : '',
            ...(typeof record.side === 'string' ? { side: record.side } : {}),
          };
        }),
      };
    };
    const summarizeRequest = (request: Record<string, unknown>): CapturedRequestSummary => {
      const ops = Array.isArray(request.ops) ? request.ops : [];
      return {
        requestVersion: typeof request.requestVersion === 'number' ? request.requestVersion : null,
        sketchId: typeof request.sketchId === 'string' ? request.sketchId : null,
        baseRevision: typeof request.baseRevision === 'number' ? request.baseRevision : null,
        baseDesignHash: typeof request.baseDesignHash === 'string'
          ? request.baseDesignHash
          : null,
        baseJournalSeq: typeof request.baseJournalSeq === 'number' ? request.baseJournalSeq : null,
        ops: ops.map((op) => summarizeOp(asRecord(op) ?? {})),
      };
    };
    const sanitizeOutcome = (outcomeValue: unknown): SanitizedOutcome => {
      const outcome = asRecord(outcomeValue) ?? {};
      const readIdMap = (entries: unknown[]): Array<{ draftKey: string; stableId: string; kind: string }> =>
        entries.map((entry) => {
          const record = asRecord(entry) ?? {};
          return {
            draftKey: typeof record.draftKey === 'string' ? record.draftKey : '',
            stableId: typeof record.stableId === 'string' ? record.stableId : '',
            kind: typeof record.kind === 'string' ? record.kind : '',
          };
        });
      if (outcome.ok === true) {
        const idMap = readIdMap(Array.isArray(outcome.idMap) ? outcome.idMap : []);
        const mergedIdMap = outcome.mergedIdMap instanceof Map
          ? Array.from(outcome.mergedIdMap.entries()).map(([draftKey, entry]) => {
              const record = asRecord(entry) ?? {};
              return {
                draftKey,
                stableId: typeof record.stableId === 'string' ? record.stableId : '',
                kind: typeof record.kind === 'string' ? record.kind : '',
              };
            })
          : idMap;
        return {
          ok: true,
          sketchId: typeof outcome.sketchId === 'string' ? outcome.sketchId : undefined,
          sketchRevision: typeof outcome.sketchRevision === 'number'
            ? outcome.sketchRevision
            : undefined,
          designHash: typeof outcome.designHash === 'string' ? outcome.designHash : undefined,
          journalSeq: typeof outcome.journalSeq === 'number' ? outcome.journalSeq : undefined,
          idMap: idMap.map((entry) => {
            const record = asRecord(entry) ?? {};
            return {
              draftKey: typeof record.draftKey === 'string' ? record.draftKey : '',
              stableId: typeof record.stableId === 'string' ? record.stableId : '',
              kind: typeof record.kind === 'string' ? record.kind : '',
            };
          }),
          mergedIdMap,
        };
      }
      return {
        ok: false,
        code: typeof outcome.code === 'string' ? outcome.code : undefined,
        error: typeof outcome.error === 'string' ? outcome.error : undefined,
        path: typeof outcome.path === 'string' ? outcome.path : undefined,
        opIndex: typeof outcome.opIndex === 'number' ? outcome.opIndex : undefined,
        opId: typeof outcome.opId === 'string' ? outcome.opId : undefined,
      };
    };
    const sanitizeCommitResult = (commitResult: unknown): SanitizedOutcome => {
      const record = asRecord(commitResult) ?? {};
      if (record.ok === true && record.outcome !== undefined) {
        return sanitizeOutcome(record.outcome);
      }
      return sanitizeOutcome(record);
    };

    const capturedRequests: CapturedRequestSummary[] = [];
    const system = {
      applyV2Edit: async (build: (builder: unknown) => void): Promise<unknown> => {
        const builder = editorMod.createSketchEditBatch(design, { batchId: value.batchId }) as {
          build(): unknown;
        };
        build(builder);
        const request = builder.build() as Record<string, unknown>;
        capturedRequests.push(summarizeRequest(request));
        return editorMod.commitSketchV2Edit({
          mode: 'enforce',
          design,
          request,
          send: (req) => callFeatureRpc('applySketchEdit', [
            value.dbKey,
            req,
            value.sessionId,
            value.scopeId,
          ]),
        });
      },
    };

    if (value.kind === 'midline-failure') {
      const planResult = midlineMod.planSketchV2Midline(value.midline);
      return {
        stage: 'plan-failure',
        parsedKind: 'ready',
        planResult,
        capturedRequests,
      };
    }
    if (value.kind === 'midline') {
      const planResult = midlineMod.planSketchV2Midline(value.midline) as {
        ok?: boolean;
        plan?: unknown;
      };
      if (planResult.ok !== true || planResult.plan === undefined) {
        return {
          stage: 'plan-failure',
          parsedKind: 'ready',
          planResult,
          capturedRequests,
        };
      }
      const commitResult = await planMod.commitSketchV2EditPlan(system, planResult.plan);
      return {
        stage: 'commit',
        parsedKind: 'ready',
        planResult,
        outcome: sanitizeCommitResult(commitResult),
        capturedRequests,
      };
    }
    if (value.kind === 'transform') {
      const planResult = transformMod.planSketchV2Transform(design, value.transform) as {
        ok?: boolean;
        plan?: unknown;
      };
      if (planResult.ok !== true || planResult.plan === undefined) {
        return {
          stage: 'plan-failure',
          parsedKind: 'ready',
          planResult,
          capturedRequests,
        };
      }
      const commitResult = await planMod.commitSketchV2EditPlan(system, planResult.plan);
      return {
        stage: 'commit',
        parsedKind: 'ready',
        planResult,
        outcome: sanitizeCommitResult(commitResult),
        capturedRequests,
      };
    }

    const commitResult = await planMod.commitSketchV2EditPlan(system, value.plan);
    return {
      stage: 'commit',
      parsedKind: 'ready',
      outcome: sanitizeCommitResult(commitResult),
      capturedRequests,
    };
  }, input), 180_000, `sketch v2 planner adapter (${input.kind})`);
}

// ---------------------------------------------------------------------------
// Transport spy (page's own /ipc WS session; HTTP inspected defensively)
// ---------------------------------------------------------------------------

interface TransportSpy {
  writes: Map<string, number>;
}

/** Design-write operations only. Lease/session/changeset transport is excluded. */
const WRITE_OPERATIONS = [
  'applySketchEdit',
  'applyFeatureOp',
  'applyFeatureOps',
  'createSketchV2',
  'deleteSketchV2',
  'updateSketch',
  'updateSketchConstraint',
  'createPartStudio',
  'renamePartStudio',
  'deletePartStudio',
] as const;

function payloadText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  if (payload instanceof ArrayBuffer) return Buffer.from(payload).toString('utf8');
  return String(payload);
}

function installTransportSpy(page: Page): TransportSpy {
  const writes = new Map<string, number>();
  const inspect = (text: string): void => {
    for (const operation of WRITE_OPERATIONS) {
      if (!text.includes(operation)) continue;
      writes.set(operation, (writes.get(operation) ?? 0) + 1);
      return;
    }
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => inspect(payloadText(frame.payload)));
  });
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('applySketchEdit')) {
      writes.set('applySketchEdit', (writes.get('applySketchEdit') ?? 0) + 1);
      return;
    }
    for (const operation of WRITE_OPERATIONS) {
      if (!url.includes(operation)) continue;
      writes.set(operation, (writes.get(operation) ?? 0) + 1);
      return;
    }
  });
  return { writes };
}

function countOf(spy: TransportSpy, operation: string): number {
  return spy.writes.get(operation) ?? 0;
}

function otherWriteCount(spy: TransportSpy): number {
  let total = 0;
  for (const [operation, count] of spy.writes) {
    if (operation === 'applySketchEdit') continue;
    total += count;
  }
  return total;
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
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params ' +
          'FROM LubanCAD.Sketch ORDER BY ECInstanceId',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign ORDER BY ECInstanceId',
      ),
      journal: await run(
        'SELECT ECInstanceId AS id, OpType AS opType, Undone AS undone, Discarded AS discarded, ' +
          'Payload AS payload FROM LubanCAD.OpLogEntry ORDER BY ECInstanceId',
      ),
      namedRecords: await run(
        'SELECT ECInstanceId AS id, StableId AS stableId, IdKind AS idKind, OwnerKind AS ownerKind, ' +
          'OwnerKey AS ownerKey, RecordState AS recordState FROM LubanCAD.NamedRecord ' +
          'ORDER BY ECInstanceId',
      ),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, OutputRecordVersion AS outputRecordVersion, ' +
          'SketchId AS sketchId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputEligible AS outputEligible, OutputHash AS outputHash, ExtractorVersion AS extractorVersion, ' +
          'SolvedHash AS solvedHash, OutputRevision AS outputRevision, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
    } as {
      sketchRows: Array<Record<string, unknown>>;
      designAspects: Array<Record<string, unknown>>;
      journal: Array<Record<string, unknown>>;
      namedRecords: Array<Record<string, unknown>>;
      outputRecords: Array<Record<string, unknown>>;
    };
  }), 20_000, 'ECSql snapshot') as Promise<BisSnapshot>;
}

function isFalseLike(value: unknown): boolean {
  return value === false || value === 0;
}

function journalPayloadSeqOf(row: Record<string, unknown>, key: 'commandJournal' | 'sketchDesignJournal'): number | undefined {
  try {
    const payload = JSON.parse(String(row.payload ?? '{}')) as Record<string, unknown>;
    const journal = payload[key];
    if (journal === null || typeof journal !== 'object') return undefined;
    const seq = (journal as { journalSeq?: unknown }).journalSeq;
    return typeof seq === 'number' ? seq : undefined;
  } catch {
    return undefined;
  }
}

interface JournalHeads {
  commandJournalSeq: number[];
  projectionSeq: number[];
}

function parseJournalHeads(snapshot: BisSnapshot): JournalHeads {
  const commandJournalSeq: number[] = [];
  const projectionSeq: number[] = [];
  for (const row of snapshot.journal) {
    if (row.opType !== 'commandJournal' && row.opType !== 'sketchDesignEdit') continue;
    if (!isFalseLike(row.undone) || !isFalseLike(row.discarded))
      throw new Error(`journal row ${String(row.id)} carries undone/discarded state`);
    const seq = journalPayloadSeqOf(
      row,
      row.opType === 'commandJournal' ? 'commandJournal' : 'sketchDesignJournal',
    );
    if (seq === undefined) continue;
    if (row.opType === 'commandJournal') commandJournalSeq.push(seq);
    else projectionSeq.push(seq);
  }
  return { commandJournalSeq, projectionSeq };
}

function expectJournalSameSeq(snapshot: BisSnapshot, journalSeq: number): void {
  const heads = parseJournalHeads(snapshot);
  const latestCommand = heads.commandJournalSeq[heads.commandJournalSeq.length - 1];
  const latestProjection = heads.projectionSeq[heads.projectionSeq.length - 1];
  expect(latestCommand, 'latest CommandJournal seq must equal the write result journalSeq').toBe(journalSeq);
  expect(latestProjection, 'latest sketchDesignEdit projection seq must equal the CommandJournal seq')
    .toBe(journalSeq);
  expect(heads.commandJournalSeq.length, 'CommandJournal events and projections must stay paired')
    .toBe(heads.projectionSeq.length);
}

function expectSingleJournalEventForSeq(snapshot: BisSnapshot, journalSeq: number): void {
  const commandRows = snapshot.journal.filter(
    (row) => row.opType === 'commandJournal' && journalPayloadSeqOf(row, 'commandJournal') === journalSeq,
  );
  const projectionRows = snapshot.journal.filter(
    (row) => row.opType === 'sketchDesignEdit'
      && journalPayloadSeqOf(row, 'sketchDesignJournal') === journalSeq,
  );
  expect(commandRows, `exactly one CommandJournal event for seq ${journalSeq}`).toHaveLength(1);
  expect(projectionRows, `exactly one sketchDesignEdit projection for seq ${journalSeq}`).toHaveLength(1);
}

interface CommandJournalSolveView {
  status?: string;
  dof?: number;
}

interface CommandJournalReceiptView {
  solveStatus?: string;
  solve?: CommandJournalSolveView;
}

function commandJournalReceiptOf(
  snapshot: BisSnapshot,
  journalSeq: number,
): CommandJournalReceiptView {
  const row = snapshot.journal.find(
    (candidate) => candidate.opType === 'commandJournal'
      && journalPayloadSeqOf(candidate, 'commandJournal') === journalSeq,
  );
  expect(row, `CommandJournal event seq=${journalSeq} must exist`).toBeTruthy();
  const payload = JSON.parse(String(row!.payload ?? '{}')) as {
    commandJournal?: { receipt?: { result?: CommandJournalReceiptView } };
  };
  const receipt = payload.commandJournal?.receipt?.result;
  expect(receipt, `CommandJournal seq=${journalSeq} must carry receipt.result`).toBeTruthy();
  return receipt!;
}

interface SketchDesignProjectionView {
  solveStatus?: string;
}

function sketchDesignProjectionOf(
  snapshot: BisSnapshot,
  journalSeq: number,
): SketchDesignProjectionView {
  const row = snapshot.journal.find(
    (candidate) => candidate.opType === 'sketchDesignEdit'
      && journalPayloadSeqOf(candidate, 'sketchDesignJournal') === journalSeq,
  );
  expect(row, `sketchDesignEdit projection seq=${journalSeq} must exist`).toBeTruthy();
  const payload = JSON.parse(String(row!.payload ?? '{}')) as {
    sketchDesignJournal?: { solveStatus?: string };
  };
  return { solveStatus: payload.sketchDesignJournal?.solveStatus };
}

function legacyParamsOf(snapshot: BisSnapshot, sketchElementId: string): string {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch row ${sketchElementId} must exist`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion must be 2').toBe(2);
  expect(typeof row!.params, 'Sketch.params must be a persisted string').toBe('string');
  return String(row!.params);
}

function expectSingleAspect(
  snapshot: BisSnapshot,
  sketchElementId: string,
  expected: { revision: number; designHash: string },
): void {
  expect(snapshot.designAspects, 'every v2 sketch has exactly one SketchDesign aspect').toHaveLength(1);
  const aspect = snapshot.designAspects[0]!;
  expect(aspect.ownerId, 'SketchDesign aspect must belong to the target Sketch element').toBe(sketchElementId);
  expect(aspect.paramsVersion).toBe(2);
  expect(aspect.sketchRevision, 'aspect revision must equal the RPC head').toBe(expected.revision);
  expect(aspect.designHash, 'aspect designHash must equal the RPC head').toBe(expected.designHash);
  const definition = JSON.parse(String(aspect.definitionJson ?? '{}')) as {
    sketchId?: string;
    entities?: unknown[];
  };
  expect(definition.sketchId, 'definitionJson.sketchId must exist').toBeTruthy();
  expect(Array.isArray(definition.entities), 'definitionJson.entities must be an array').toBe(true);
}

function expectSketchRowMarkers(
  snapshot: BisSnapshot,
  sketchElementId: string,
  expected: { sketchId: string; revision: number; designHash: string; legacyParams: string },
): void {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch row ${sketchElementId} must exist`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion must be 2').toBe(2);
  expect(row!.sketchId, 'Sketch.sketchId must equal the design sketchId').toBe(expected.sketchId);
  expect(row!.sketchRevision, 'Sketch.sketchRevision must equal the RPC head').toBe(expected.revision);
  expect(row!.designHash, 'Sketch.designHash must equal the RPC head').toBe(expected.designHash);
  expect(row!.params, 'v2 row legacy params must stay byte-identical').toBe(expected.legacyParams);
}

function expectNoWrite(before: BisSnapshot, after: BisSnapshot, label: string): void {
  expect(after.sketchRows, `${label}: Sketch row must be unchanged`).toEqual(before.sketchRows);
  expect(after.designAspects, `${label}: SketchDesign aspect must be unchanged`).toEqual(before.designAspects);
  expect(after.journal, `${label}: journal must be unchanged`).toEqual(before.journal);
  expect(after.namedRecords, `${label}: Naming rows must be unchanged`).toEqual(before.namedRecords);
  expect(after.outputRecords, `${label}: SketchOutputRecord must be unchanged`).toEqual(before.outputRecords);
}

// ---------------------------------------------------------------------------
// Design helpers
// ---------------------------------------------------------------------------

function headOf(design: SketchDesignV2Read): {
  sketchRevision: number;
  designHash: string;
  journalSeq: number;
} {
  return {
    sketchRevision: design.sketchRevision,
    designHash: design.designHash,
    journalSeq: design.journalSeq,
  };
}

function findEntity(design: SketchDesignV2Read, entityId: string): DesignEntity {
  const entity = design.definition.entities.find((candidate) => candidate.id === entityId);
  expect(entity, `entity ${entityId} must exist in the persisted design`).toBeTruthy();
  return entity!;
}

function findVertexFor(
  design: SketchDesignV2Read,
  entityId: string,
  role: 'start' | 'end' | 'point',
): DesignVertex {
  const vertex = design.definition.vertices.find(
    (candidate) => candidate.ownerEntityId === entityId && candidate.role === role,
  );
  expect(vertex, `entity ${entityId} must own a '${role}' vertex`).toBeTruthy();
  return vertex!;
}

function findConstraint(design: SketchDesignV2Read, constraintId: string): DesignConstraint {
  const constraint = design.definition.constraints.find((candidate) => candidate.id === constraintId);
  expect(constraint, `constraint ${constraintId} must exist in the persisted design`).toBeTruthy();
  return constraint!;
}

function expectLine(entity: DesignEntity, start: SketchPoint2, end: SketchPoint2): void {
  expect(entity.kind, 'entity must be a line').toBe('line');
  expect(entity.geometry).toEqual({ kind: 'line', start, end });
}

function expectPoint(entity: DesignEntity, position: SketchPoint2): void {
  expect(entity.kind, 'entity must be a point').toBe('point');
  expect(entity.geometry).toEqual({ kind: 'point', position });
}

function expectVertexAt(vertex: DesignVertex, expected: SketchPoint2): void {
  expect(vertex.nominal, `vertex ${String(vertex.id)} nominal`).toEqual(expected);
}

function idMapStableId(
  entries: readonly SanitizedIdMapEntry[],
  draftKey: string,
  kind: 'entity' | 'constraint',
): string {
  const entry = entries.find((candidate) => candidate.draftKey === draftKey);
  expect(entry, `idMap must contain draftKey ${draftKey}`).toBeTruthy();
  expect(entry!.kind, `idMap ${draftKey} kind`).toBe(kind);
  expect(entry!.stableId, `idMap ${draftKey} stableId must be canonical lbid_`)
    .toMatch(/^lbid_[0-9a-f]{32}$/);
  return entry!.stableId;
}

function expectOutcomeOk(
  outcome: SanitizedOutcome | undefined,
  label: string,
): asserts outcome is SanitizedOutcome & {
  ok: true;
  sketchRevision: number;
  designHash: string;
  journalSeq: number;
  idMap: SanitizedIdMapEntry[];
} {
  expect(outcome, `${label}: adapter must return an outcome`).toBeTruthy();
  const actual = outcome!;
  expect(
    actual.ok,
    `${label}: commit must succeed (${actual.code ?? '<no code>'}: ${actual.error ?? '<no error>'})`,
  ).toBe(true);
  expect(actual.sketchRevision, `${label}: success outcome must carry sketchRevision`)
    .toEqual(expect.any(Number));
  expect(actual.designHash, `${label}: success outcome must carry designHash`).toEqual(expect.any(String));
  expect(actual.journalSeq, `${label}: success outcome must carry journalSeq`).toEqual(expect.any(Number));
  expect(Array.isArray(actual.idMap), `${label}: success outcome must carry idMap`).toBe(true);
}

/**
 * Node-side persistence oracle shared by every commit:
 * - strict `getSketchDesign` head equals the write outcome;
 * - exactly one Sketch row / one SketchDesign aspect / one journal event for seq;
 * - legacy params byte-identical; zero output records (output off).
 */
async function expectCommitPersisted(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  legacyParams: string,
  previous: ReturnType<typeof headOf>,
  outcome: SanitizedOutcome,
  label: string,
): Promise<{ design: SketchDesignV2Read; snapshot: BisSnapshot }> {
  expectOutcomeOk(outcome, label);
  expect(outcome.sketchRevision, `${label}: revision must advance by exactly one`)
    .toBe(previous.sketchRevision + 1);
  expect(outcome.journalSeq, `${label}: journalSeq must advance by exactly one`)
    .toBe(previous.journalSeq + 1);
  expect(outcome.designHash, `${label}: designHash must change`).not.toBe(previous.designHash);

  const design = await readDesign(page, ctx, sketchElementId);
  expect(design.sketchRevision, `${label}: Node strict read revision must equal the write head`)
    .toBe(outcome.sketchRevision);
  expect(design.designHash, `${label}: Node strict read designHash must equal the write head`)
    .toBe(outcome.designHash);
  expect(design.journalSeq, `${label}: Node strict read journalSeq must equal the write head`)
    .toBe(outcome.journalSeq);

  const snapshot = await readBisSnapshot(page);
  expect(snapshot.sketchRows, `${label}: exactly one Sketch row`).toHaveLength(1);
  expect(snapshot.designAspects, `${label}: exactly one SketchDesign aspect`).toHaveLength(1);
  expectSingleAspect(snapshot, sketchElementId, {
    revision: outcome.sketchRevision,
    designHash: outcome.designHash,
  });
  expectSketchRowMarkers(snapshot, sketchElementId, {
    sketchId: design.sketchId,
    revision: outcome.sketchRevision,
    designHash: outcome.designHash,
    legacyParams,
  });
  expectJournalSameSeq(snapshot, outcome.journalSeq);
  expectSingleJournalEventForSeq(snapshot, outcome.journalSeq);
  expect(snapshot.outputRecords, `${label}: output is off; zero SketchOutputRecord rows`)
    .toEqual([]);
  return { design, snapshot };
}

function isAttachPathRejection(code: string | undefined): boolean {
  if (code === undefined) return false;
  return code === 'sketch/invalid-request'
    || code === 'sketch/edit-batch-invalid'
    || code === 'sketch/unsupported-op'
    || code.startsWith('rpc-v2/');
}

// ---------------------------------------------------------------------------
// Briefcase txn state (optional undo/redo cell)
// ---------------------------------------------------------------------------

interface TxnStateProbe {
  undoPossible: boolean | null;
  redoPossible: boolean | null;
  pending: boolean | null;
}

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

// ---------------------------------------------------------------------------
// Cold reopen: bounded new-page attempts (no fixed sleep)
// ---------------------------------------------------------------------------

type ConnectionOutcome = 'connected' | 'failed' | 'timeout';

/** Poll the product's own connection status element for a bounded outcome. */
async function waitConnectionOutcome(
  page: Page,
  timeoutMs: number,
): Promise<ConnectionOutcome> {
  const status = page.getByTestId('part-studio-status-connection');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let text = '';
    try {
      text = ((await status.textContent({ timeout: 2_000 })) ?? '').trim();
    } catch {
      text = '';
    }
    if (text === '已连接') return 'connected';
    if (text === '连接失败') return 'failed';
    await page.waitForTimeout(500);
  }
  return 'timeout';
}

interface ColdReopenHandle {
  page: Page;
  ctx: BSeedEditorContext;
  transport: TransportSpy;
  /** Design-write counts observed on failed attempts (must also stay zero). */
  priorApplySketchEdit: number;
  priorOtherWrites: number;
  attempt: number;
}

/**
 * A failed attempt must be fully closed before the next page is created; a
 * swallowed close error could leave two pages/briefcase sessions open. Retry
 * the close for a bounded window and treat persistent failure as fatal.
 */
async function closePageBounded(page: Page, label: string): Promise<void> {
  if (page.isClosed()) return;
  const deadline = Date.now() + 15_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      await page.close();
      if (page.isClosed()) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  if (page.isClosed()) return;
  throw new Error(
    `could not close ${label} before opening the next page; refusing to leave two pages open: ${String(lastError)}`,
  );
}

/**
 * Cold reopen on a NEW page/WS session. The MS grants one briefcase session
 * per iModel; after closing the first page the release is asynchronous, so a
 * bounded number of new-page attempts is used instead of a fixed sleep. Each
 * failed attempt is closed before the next one (never two pages at once).
 */
async function openColdReopenPage(
  context: BrowserContext,
  seed: SeedImodelRef,
  expectedScopeId: string,
): Promise<ColdReopenHandle> {
  const MAX_ATTEMPTS = 4;
  const READY_TIMEOUT_MS = 30_000;
  const RETRY_DELAY_MS = 1_500;
  let priorApplySketchEdit = 0;
  let priorOtherWrites = 0;
  let lastDiagnostic = 'no attempt';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const candidatePage = await context.newPage();
    const transport = installTransportSpy(candidatePage);
    try {
      await loginWithSession(candidatePage);
      await gotoRoute(
        candidatePage,
        `/documents/${seed.itwinId}/${seed.imodelId}`,
        'part-studio-page',
      );
      const outcome = await waitConnectionOutcome(candidatePage, READY_TIMEOUT_MS);
      lastDiagnostic = `attempt ${attempt}: connection=${outcome}`;
      if (outcome !== 'connected') {
        priorApplySketchEdit += countOf(transport, 'applySketchEdit');
        priorOtherWrites += otherWriteCount(transport);
        await closePageBounded(candidatePage, `cold reopen failed attempt ${attempt}`);
        if (attempt < MAX_ATTEMPTS) await new Promise((done) => setTimeout(done, RETRY_DELAY_MS));
        continue;
      }
      await waitEditorReady(candidatePage);
      const scopeId = readModelScopeId(candidatePage);
      if (scopeId !== expectedScopeId) {
        throw new Error(
          `cold reopen attempt ${attempt} landed on scope ${String(scopeId)}, ` +
            `expected ${expectedScopeId}`,
        );
      }
      const info = await readOpenBriefcaseInfo(candidatePage);
      expect(info.key, 'cold reopen must expose a briefcase connection key').not.toBeNull();
      expect(info.isReadonly, 'cold reopen must open a writable B-model briefcase').toBe(false);
      const ctx: BSeedEditorContext = {
        ...seed,
        scopeId,
        dbKey: info.key ?? briefcaseDbKey(seed.imodelId),
      };
      return {
        page: candidatePage,
        ctx,
        transport,
        priorApplySketchEdit,
        priorOtherWrites,
        attempt,
      };
    } catch (error) {
      priorApplySketchEdit += countOf(transport, 'applySketchEdit');
      priorOtherWrites += otherWriteCount(transport);
      await closePageBounded(candidatePage, `cold reopen failed attempt ${attempt}`);
      lastDiagnostic = `attempt ${attempt}: ${String(error)}`;
      if (attempt < MAX_ATTEMPTS) await new Promise((done) => setTimeout(done, RETRY_DELAY_MS));
    }
  }
  throw new Error(
    `cold reopen failed after ${MAX_ATTEMPTS} bounded new-page attempts; last=${lastDiagnostic}`,
  );
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('S4b pure planners -> builder -> RPC true stack (tools disabled)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Midline + Transform plans, shared vertex, undo/redo, push + cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    // Node-side preflight before any Hub/MS write (direct invocation included).
    verifyStackStatePreflight();
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    // 1) Real 1.0.5 greenfield fixture through the isolated Hub fromBaseline path.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: PROJECT_NAME,
      imodelName: IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    const lease = await borrowWriteLease(ctx, token, 's4b-e2e');
    console.log(
      `[s4b] scope=${ctx.scopeId} imodel=${seed.imodelId} session=${lease.sessionId} ` +
        `borrowed=${String(lease.borrowed)}`,
    );

    // 2) Discover the single greenfield v2 sketch and read the empty design.
    const summaries = await listSketches(page, ctx);
    const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
    expect(
      v2Summaries.length,
      `scope ${ctx.scopeId} must have exactly one v2 sketch: ${JSON.stringify(summaries)}`,
    ).toBe(1);
    const sketchElementId = v2Summaries[0]!.id;
    if (EXPECTED_ELEMENT_ID !== undefined)
      expect(sketchElementId, 'sketch element id must match the fixture manifest').toBe(EXPECTED_ELEMENT_ID);
    const design0 = await readDesign(page, ctx, sketchElementId);
    expect(design0.definition.entities, 'fixture v2 design must be empty (greenfield)')
      .toHaveLength(0);
    if (EXPECTED_SKETCH_ID !== undefined)
      expect(design0.sketchId, 'sketchId must match the fixture manifest').toBe(EXPECTED_SKETCH_ID);
    if (EXPECTED_DESIGN_HASH !== undefined)
      expect(design0.designHash, 'designHash must match the fixture manifest').toBe(EXPECTED_DESIGN_HASH);
    if (EXPECTED_JOURNAL_SEQ !== undefined)
      expect(String(design0.journalSeq), 'journalSeq must match the fixture manifest')
        .toBe(EXPECTED_JOURNAL_SEQ);

    const beforeAny = await readBisSnapshot(page);
    expect(beforeAny.sketchRows, 'fixture must have exactly one Sketch row').toHaveLength(1);
    expect(beforeAny.designAspects, 'fixture must have exactly one SketchDesign aspect').toHaveLength(1);
    expect(beforeAny.outputRecords, 'fixture must carry zero output records (output off)').toEqual([]);
    expectJournalSameSeq(beforeAny, design0.journalSeq);
    const legacyParams = legacyParamsOf(beforeAny, sketchElementId);
    expect(legacyParams.length, 'legacy params must be non-empty (empty sketch JSON)')
      .toBeGreaterThan(0);
    if (EXPECTED_LEGACY_PARAMS !== undefined)
      expect(legacyParams, 'legacy params must match the fixture manifest').toBe(EXPECTED_LEGACY_PARAMS);
    console.log(
      `[s4b] fixture: element=${sketchElementId} sketch=${design0.sketchId} ` +
        `rev=${design0.sketchRevision} seq=${design0.journalSeq} hash=${design0.designHash}`,
    );

    let expectedFinal = design0;
    let sharedVertexRan = false;
    let l2Id: string | undefined;
    const notRunCells: string[] = [];

    // -----------------------------------------------------------------------
    // Batch A: S4a plan creates L1 + L3 via createEntity.
    // -----------------------------------------------------------------------
    const beforeA = await readDesignPayload(page, ctx, sketchElementId);
    const planA = {
      steps: [
        {
          kind: 'createEntity',
          draftKey: DRAFT_L1,
          entityClass: 'normal',
          geometry: { kind: 'line', start: L1_START, end: L1_END },
        },
        {
          kind: 'createEntity',
          draftKey: DRAFT_L3,
          entityClass: 'normal',
          geometry: { kind: 'line', start: L3_START, end: L3_END },
        },
      ],
    };
    const resultA = await runAdapter(page, {
      kind: 'plan',
      rawDesign: beforeA.raw,
      dbKey: ctx.dbKey,
      sessionId: lease.sessionId,
      scopeId: ctx.scopeId,
      batchId: 's4b-batch-A',
      plan: planA,
    });
    expect(resultA.stage, `Batch A adapter stage (${resultA.parsedKind})`).toBe('commit');
    expect(resultA.capturedRequests, 'Batch A must build exactly one applySketchEdit request')
      .toHaveLength(1);
    const capturedA = resultA.capturedRequests[0]!;
    expect(capturedA.requestVersion).toBe(2);
    expect(capturedA.ops.map((op) => op.kind)).toEqual(['createEntity', 'createEntity']);
    expect(capturedA.ops.map((op) => op.draftKey)).toEqual([DRAFT_L1, DRAFT_L3]);
    for (const op of capturedA.ops)
      expect(op.entityId, 'createEntity must not carry a client-minted entity id').toBeNull();
    expect(capturedA.baseRevision).toBe(beforeA.design.sketchRevision);
    expect(capturedA.baseDesignHash).toBe(beforeA.design.designHash);
    expect(capturedA.baseJournalSeq).toBe(beforeA.design.journalSeq);

    const outcomeA = resultA.outcome;
    expectOutcomeOk(outcomeA, 'Batch A');
    const entityEntriesA = outcomeA.idMap.filter((entry) => entry.kind === 'entity');
    expect(entityEntriesA, 'Batch A idMap must contain exactly two entity identities').toHaveLength(2);
    const l1EntityId = idMapStableId(entityEntriesA, DRAFT_L1, 'entity');
    const l3EntityId = idMapStableId(entityEntriesA, DRAFT_L3, 'entity');
    const persistedA = await expectCommitPersisted(
      page, ctx, sketchElementId, legacyParams, headOf(beforeA.design), outcomeA, 'Batch A',
    );
    const designA = persistedA.design;
    expect(designA.definition.entities, 'Batch A must persist exactly two entities').toHaveLength(2);
    expect(designA.definition.entities.map((entity) => entity.id).sort())
      .toEqual([l1EntityId, l3EntityId].sort());
    const l1EntityA = findEntity(designA, l1EntityId);
    const l3EntityA = findEntity(designA, l3EntityId);
    expectLine(l1EntityA, L1_START, L1_END);
    expectLine(l3EntityA, L3_START, L3_END);
    expect(l1EntityA.vertexIds, 'L1 must own two vertices').toHaveLength(2);
    expect(l3EntityA.vertexIds, 'L3 must own two vertices').toHaveLength(2);
    expectVertexAt(findVertexFor(designA, l1EntityId, 'start'), L1_START);
    expectVertexAt(findVertexFor(designA, l1EntityId, 'end'), L1_END);
    expectVertexAt(findVertexFor(designA, l3EntityId, 'start'), L3_START);
    expectVertexAt(findVertexFor(designA, l3EntityId, 'end'), L3_END);
    expect(designA.definition.constraints, 'Batch A must not create constraints').toHaveLength(0);
    expectedFinal = designA;
    test.info().annotations.push({
      type: 'PASS',
      description:
        `Batch A (S4a plan createEntity): L1=${l1EntityId} L3=${l3EntityId}; revision/journalSeq +1; ` +
        '2 entity idMap entries; one aspect/Sketch row/CommandJournal+projection; legacy params unchanged.',
    });
    console.log(
      `[s4b] Batch A: rev=${outcomeA.sketchRevision} seq=${outcomeA.journalSeq} ` +
        `idMapEntities=${entityEntriesA.length} l1=${l1EntityId} l3=${l3EntityId}`,
    );

    // -----------------------------------------------------------------------
    // Batch B: create L2 with a SK-C13 vertex attachment onto persisted L1 end.
    // -----------------------------------------------------------------------
    const l1EndVertexA = findVertexFor(designA, l1EntityId, 'end');
    const beforeB = await readDesignPayload(page, ctx, sketchElementId);
    const planB = {
      steps: [
        {
          kind: 'createEntity',
          draftKey: DRAFT_L2,
          entityClass: 'normal',
          geometry: { kind: 'line', start: L2_START, end: L2_END },
          vertexAttachments: [
            {
              role: 'start',
              target: { kind: 'vertex', entityId: l1EntityId, vertexId: l1EndVertexA.id, role: 'end' },
            },
          ],
        },
      ],
    };
    const resultB = await runAdapter(page, {
      kind: 'plan',
      rawDesign: beforeB.raw,
      dbKey: ctx.dbKey,
      sessionId: lease.sessionId,
      scopeId: ctx.scopeId,
      batchId: 's4b-batch-B',
      plan: planB,
    });
    expect(resultB.stage, `Batch B adapter stage (${resultB.parsedKind})`).toBe('commit');
    expect(resultB.capturedRequests, 'Batch B must build exactly one applySketchEdit request')
      .toHaveLength(1);
    const capturedB = resultB.capturedRequests[0]!;
    expect(capturedB.ops).toHaveLength(1);
    expect(capturedB.ops[0]!.kind).toBe('createEntity');
    expect(capturedB.ops[0]!.vertexAttachments).toEqual([
      {
        role: 'start',
        targetKind: 'vertex',
        entityId: l1EntityId,
        vertexId: l1EndVertexA.id,
        targetRole: 'end',
        draftKey: null,
      },
    ]);

    const outcomeB = resultB.outcome;
    if (outcomeB === undefined || outcomeB.ok !== true) {
      const code = outcomeB?.code;
      const detail = `${String(code)}: ${String(outcomeB?.error ?? '<no error>')}`;
      if (isAttachPathRejection(code)) {
        const designAfterReject = await readDesign(page, ctx, sketchElementId);
        expect(designAfterReject, 'rejected attach batch must leave the design head unchanged')
          .toEqual(designA);
        expectNoWrite(persistedA.snapshot, await readBisSnapshot(page), 'Batch B rejection');
        // The verified stack gates promise the SK-C13 attach path. A NOT RUN
        // cell must not finish green silently; only an explicit allow flag may
        // downgrade the run to PASS WITH NOT RUN.
        if (!ALLOW_NOT_RUN) {
          throw new Error(
            `Batch B (SK-C13 vertexAttachments shared vertex) was rejected (${detail}) while the ` +
              'verified stack gates promise this path; failing instead of finishing green. ' +
              'Set E2E_S4B_ALLOW_NOT_RUN=1 only for an explicit NOT RUN run.',
          );
        }
        notRunCells.push('Batch B shared-vertex attach');
        test.info().annotations.push({
          type: 'NOT RUN',
          description:
            'Batch B (SK-C13 vertexAttachments shared vertex) was not run: applySketchEdit rejected ' +
            `the attach batch (${detail}). No simulation/fallback was used; Batch E and the ` +
            'undo/redo cell depend on the shared vertex and are NOT RUN too. ' +
            'E2E_S4B_ALLOW_NOT_RUN=1 explicitly allowed this NOT RUN run.',
        });
        console.log(`[s4b] Batch B NOT RUN (explicitly allowed): attach path rejected (${detail})`);
      } else {
        // Transport/stale/local failures are not the SK-C13 rejection this cell
        // is allowed to mark NOT RUN; fail with the exact evidence.
        expect(
          outcomeB?.ok,
          `Batch B failed for a non-attach reason (${detail}); captured=` +
            `${JSON.stringify(capturedB)}`,
        ).toBe(true);
      }
    } else {
      expectOutcomeOk(outcomeB, 'Batch B');
      const entityEntriesB = outcomeB.idMap.filter((entry) => entry.kind === 'entity');
      expect(entityEntriesB, 'Batch B idMap must contain exactly one entity identity')
        .toHaveLength(1);
      l2Id = idMapStableId(entityEntriesB, DRAFT_L2, 'entity');
      const persistedB = await expectCommitPersisted(
        page, ctx, sketchElementId, legacyParams, headOf(designA), outcomeB, 'Batch B',
      );
      const designB = persistedB.design;
      const l2Entity = findEntity(designB, l2Id);
      expectLine(l2Entity, L2_START, L2_END);
      expect(l2Entity.vertexIds, 'L2 must list the shared start vertex and its end vertex')
        .toHaveLength(2);
      const sharedVertex = designB.definition.vertices.find(
        (vertex) => vertex.ownerEntityId === l1EntityId
          && vertex.role === 'end'
          && (vertex.sharedOwners ?? []).some((owner) => owner.entityId === l2Id),
      );
      expect(sharedVertex, 'L1 end must become one shared vertex owned by L1/end and L2/start')
        .toBeTruthy();
      expect(sharedVertex!.id, 'the shared vertex identity must be the persisted L1 end vertex')
        .toBe(l1EndVertexA.id);
      expect(sharedVertex!.ownerEntityId).toBe(l1EntityId);
      expect(sharedVertex!.role).toBe('end');
      expect(sharedVertex!.sharedOwners).toEqual([{ entityId: l2Id, role: 'start' }]);
      expectVertexAt(sharedVertex!, L1_END);
      expectVertexAt(findVertexFor(designB, l2Id, 'end'), L2_END);
      const l1EndVertices = designB.definition.vertices.filter(
        (vertex) => vertex.ownerEntityId === l1EntityId && vertex.role === 'end',
      );
      expect(l1EndVertices, 'exactly one shared L1/end vertex').toHaveLength(1);
      sharedVertexRan = true;
      expectedFinal = designB;
      test.info().annotations.push({
        type: 'PASS',
        description:
          `Batch B (SK-C13 vertexAttachments): L2=${l2Id}; shared vertex ${String(sharedVertex!.id)} ` +
          'owner L1/end with sharedOwners [L2/start]; L2 end (10,10); head +1; legacy params unchanged.',
      });
      console.log(
        `[s4b] Batch B: rev=${outcomeB.sketchRevision} seq=${outcomeB.journalSeq} l2=${l2Id} ` +
          `sharedVertex=${String(sharedVertex!.id)}`,
      );
    }

    // -----------------------------------------------------------------------
    // Batch C: Midline planner (fixed 3 ordered ops) through the same seam.
    // -----------------------------------------------------------------------
    const beforeC = await readDesignPayload(page, ctx, sketchElementId);
    const resultC = await runAdapter(page, {
      kind: 'midline',
      rawDesign: beforeC.raw,
      dbKey: ctx.dbKey,
      sessionId: lease.sessionId,
      scopeId: ctx.scopeId,
      batchId: 's4b-batch-C',
      midline: MIDLINE_INPUT,
    });
    expect(resultC.stage, `Batch C adapter stage (${resultC.parsedKind})`).toBe('commit');
    const planResultC = resultC.planResult as {
      ok: boolean;
      plan?: {
        steps: Array<Record<string, unknown>>;
        mid: SketchPoint2;
        end: SketchPoint2;
        start: SketchPoint2;
        construction: boolean;
        draftKeys: Record<string, string>;
      };
    };
    expect(planResultC.ok, 'Midline planner must return a plan for distinct points').toBe(true);
    const midlinePlan = planResultC.plan!;
    expect(midlinePlan.steps, 'Midline plan must contain exactly three ordered steps').toHaveLength(3);
    expect(midlinePlan.steps.map((step) => step.kind))
      .toEqual(['createEntity', 'createEntity', 'createConstraint']);
    expect(midlinePlan.steps.map((step) => step.draftKey)).toEqual([
      MIDLINE_DRAFT_LINE,
      MIDLINE_DRAFT_MID,
      MIDLINE_DRAFT_MIDPOINT,
    ]);
    expect(midlinePlan.start).toEqual(MIDLINE_START);
    expect(midlinePlan.end).toEqual(MIDLINE_END);
    expect(midlinePlan.mid).toEqual(MIDLINE_POINT);
    expect(midlinePlan.construction).toBe(false);
    expect(midlinePlan.steps[0]!.geometry).toEqual({
      kind: 'line',
      start: MIDLINE_START,
      end: MIDLINE_END,
    });
    expect(midlinePlan.steps[1]!.geometry).toEqual({ kind: 'point', position: MIDLINE_POINT });
    expect(midlinePlan.steps[2]!.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: MIDLINE_DRAFT_MID, role: 'point' },
        role: 'point',
      },
      { ref: { kind: 'draftEntity', draftKey: MIDLINE_DRAFT_LINE }, role: 'curve' },
    ]);

    expect(resultC.capturedRequests, 'Batch C must build exactly one applySketchEdit request')
      .toHaveLength(1);
    const capturedC = resultC.capturedRequests[0]!;
    expect(capturedC.ops.map((op) => op.kind))
      .toEqual(['createEntity', 'createEntity', 'createConstraint']);
    expect(capturedC.ops.map((op) => op.draftKey))
      .toEqual([MIDLINE_DRAFT_LINE, MIDLINE_DRAFT_MID, MIDLINE_DRAFT_MIDPOINT]);
    expect(capturedC.ops[2]!.constraintKind).toBe('midpoint');
    expect(capturedC.ops[2]!.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: MIDLINE_DRAFT_MID, role: 'point' },
        role: 'point',
      },
      { ref: { kind: 'draftEntity', draftKey: MIDLINE_DRAFT_LINE }, role: 'curve' },
    ]);

    const outcomeC = resultC.outcome;
    expectOutcomeOk(outcomeC, 'Batch C');
    const entityEntriesC = outcomeC.idMap.filter((entry) => entry.kind === 'entity');
    const constraintEntriesC = outcomeC.idMap.filter((entry) => entry.kind === 'constraint');
    expect(entityEntriesC, 'Batch C idMap must contain exactly two entity identities').toHaveLength(2);
    expect(constraintEntriesC, 'Batch C idMap must contain exactly one constraint identity')
      .toHaveLength(1);
    const midlineLineId = idMapStableId(entityEntriesC, MIDLINE_DRAFT_LINE, 'entity');
    const midlinePointId = idMapStableId(entityEntriesC, MIDLINE_DRAFT_MID, 'entity');
    const midpointConstraintId = idMapStableId(constraintEntriesC, MIDLINE_DRAFT_MIDPOINT, 'constraint');
    const persistedC = await expectCommitPersisted(
      page, ctx, sketchElementId, legacyParams, headOf(beforeC.design), outcomeC, 'Batch C',
    );
    const designC = persistedC.design;
    expectLine(findEntity(designC, midlineLineId), MIDLINE_START, MIDLINE_END);
    expectPoint(findEntity(designC, midlinePointId), MIDLINE_POINT);
    const midlinePointVertex = findVertexFor(designC, midlinePointId, 'point');
    expectVertexAt(midlinePointVertex, MIDLINE_POINT);
    expectVertexAt(findVertexFor(designC, midlineLineId, 'start'), MIDLINE_START);
    expectVertexAt(findVertexFor(designC, midlineLineId, 'end'), MIDLINE_END);
    const persistedMidpoint = findConstraint(designC, midpointConstraintId);
    expect(persistedMidpoint.kind, 'persisted constraint kind').toBe('midpoint');
    expect(persistedMidpoint.bindings).toEqual([
      {
        ref: {
          kind: 'vertex',
          entityId: midlinePointId,
          vertexId: midlinePointVertex.id,
          role: 'point',
        },
        role: 'point',
      },
      { ref: { kind: 'entity', entityId: midlineLineId }, role: 'curve' },
    ]);

    const receiptC = commandJournalReceiptOf(persistedC.snapshot, outcomeC.journalSeq);
    expect(receiptC.solve, 'CommandJournal receipt must carry the internal solve summary')
      .toBeTruthy();
    const solveStatus = receiptC.solveStatus ?? receiptC.solve?.status;
    // The observed v1-equivalent Midline solve must be exactly underConstrained
    // with positive DOF. `free`/`solved` are not silently accepted.
    expect(solveStatus, 'Batch C Midline solve status must be underConstrained')
      .toBe('underConstrained');
    const solveDof = receiptC.solve?.dof;
    expect(typeof solveDof, 'CommandJournal receipt solve.dof must be numeric').toBe('number');
    expect(solveDof, 'underConstrained Midline must have positive remaining DOF')
      .toBeGreaterThan(0);
    const projectionC = sketchDesignProjectionOf(persistedC.snapshot, outcomeC.journalSeq);
    expect(projectionC.solveStatus, 'sketchDesignEdit projection solveStatus must match the receipt')
      .toBe(solveStatus);
    expectedFinal = designC;
    test.info().annotations.push({
      type: 'PASS',
      description:
        `Batch C (Midline planner): line=${midlineLineId} start (8,-1) end (-4,7); point=${midlinePointId} ` +
        `at (2,3); midpoint=${midpointConstraintId} with point-vertex + line-entity bindings; ` +
        `solver status=${String(solveStatus)} dof=${String(solveDof)} (outputEligible not asserted).`,
    });
    console.log(
      `[s4b] Batch C: rev=${outcomeC.sketchRevision} seq=${outcomeC.journalSeq} ` +
        `line=${midlineLineId} point=${midlinePointId} midpoint=${midpointConstraintId} ` +
        `solveStatus=${String(solveStatus)} dof=${String(solveDof)} ` +
        `(outputEligible not asserted)`,
    );

    // -----------------------------------------------------------------------
    // Batch D: translation-only Transform of L3 only.
    // -----------------------------------------------------------------------
    const beforeD = await readDesignPayload(page, ctx, sketchElementId);
    const resultD = await runAdapter(page, {
      kind: 'transform',
      rawDesign: beforeD.raw,
      dbKey: ctx.dbKey,
      sessionId: lease.sessionId,
      scopeId: ctx.scopeId,
      batchId: 's4b-batch-D',
      transform: { entityIds: [l3EntityId], delta: TRANSFORM_D },
    });
    expect(resultD.stage, `Batch D adapter stage (${resultD.parsedKind})`).toBe('commit');
    const planResultD = resultD.planResult as {
      ok: boolean;
      plan?: {
        steps: Array<Record<string, unknown>>;
        selectedEntityIds: string[];
        updatedEntityIds: string[];
        delta: { u: number; v: number };
      };
    };
    expect(planResultD.ok, 'Transform planner must accept the L3 selection').toBe(true);
    const transformPlanD = planResultD.plan!;
    expect(transformPlanD.steps, 'Batch D plan must contain exactly one updateEntity step')
      .toHaveLength(1);
    expect(transformPlanD.steps[0]!.kind).toBe('updateEntity');
    expect(transformPlanD.steps[0]!.entityId).toBe(l3EntityId);
    expect(transformPlanD.updatedEntityIds).toEqual([l3EntityId]);
    expect(transformPlanD.selectedEntityIds).toEqual([l3EntityId]);
    expect(transformPlanD.delta).toEqual(TRANSFORM_D);
    expect(resultD.capturedRequests, 'Batch D must build exactly one applySketchEdit request')
      .toHaveLength(1);
    const capturedD = resultD.capturedRequests[0]!;
    expect(capturedD.ops.map((op) => op.kind)).toEqual(['updateEntity']);
    expect(capturedD.ops.map((op) => op.entityId)).toEqual([l3EntityId]);
    expect(capturedD.ops[0]!.geometry?.start).toEqual({ x: 22, y: -3 });
    expect(capturedD.ops[0]!.geometry?.end).toEqual({ x: 32, y: -3 });

    const outcomeD = resultD.outcome;
    expectOutcomeOk(outcomeD, 'Batch D');
    expect(outcomeD.idMap, 'Batch D must not mint new identities (empty idMap)').toEqual([]);
    const persistedD = await expectCommitPersisted(
      page, ctx, sketchElementId, legacyParams, headOf(beforeD.design), outcomeD, 'Batch D',
    );
    const designD = persistedD.design;
    expectLine(findEntity(designD, l3EntityId), { x: 22, y: -3 }, { x: 32, y: -3 });
    expectVertexAt(findVertexFor(designD, l3EntityId, 'start'), { x: 22, y: -3 });
    expectVertexAt(findVertexFor(designD, l3EntityId, 'end'), { x: 32, y: -3 });
    const unchangedEntitiesD = designD.definition.entities.filter((entity) => entity.id !== l3EntityId);
    const unchangedEntitiesBeforeD = beforeD.design.definition.entities.filter(
      (entity) => entity.id !== l3EntityId,
    );
    expect(unchangedEntitiesD, 'Batch D: all non-L3 entities must stay byte-identical')
      .toEqual(unchangedEntitiesBeforeD);
    const ownsL3 = (vertex: DesignVertex): boolean =>
      vertex.ownerEntityId === l3EntityId
      || (vertex.sharedOwners ?? []).some((owner) => owner.entityId === l3EntityId);
    const l3VertexIdsD = new Set(
      designD.definition.vertices.filter(ownsL3).map((vertex) => vertex.id),
    );
    expect(
      designD.definition.vertices.filter((vertex) => !l3VertexIdsD.has(vertex.id)),
      'Batch D: all non-L3 vertices must stay byte-identical',
    ).toEqual(
      beforeD.design.definition.vertices.filter((vertex) => !l3VertexIdsD.has(vertex.id)),
    );
    expect(designD.definition.constraints, 'Batch D must not change constraints')
      .toEqual(beforeD.design.definition.constraints);
    expectedFinal = designD;
    test.info().annotations.push({
      type: 'PASS',
      description:
        `Batch D (Transform L3 by ${JSON.stringify(TRANSFORM_D)}): exactly one updateEntity ${l3EntityId}; ` +
        'idMap empty; L3 (22,-3)->(32,-3); all other entities/vertices/constraints byte-identical.',
    });
    console.log(
      `[s4b] Batch D: rev=${outcomeD.sketchRevision} seq=${outcomeD.journalSeq} ` +
        `updated=[${l3EntityId}] idMap=${outcomeD.idMap.length}`,
    );

    // -----------------------------------------------------------------------
    // Batch E: translation-only Transform of L1 expands to shared L1+L2.
    // -----------------------------------------------------------------------
    let designE: SketchDesignV2Read | undefined;
    if (!sharedVertexRan || l2Id === undefined) {
      notRunCells.push('Batch E shared-vertex transform');
      test.info().annotations.push({
        type: 'NOT RUN',
        description:
          'Batch E (Transform L1 -> shared L1+L2) was not run because Batch B did not establish the ' +
          'shared vertex. The undo/redo cell that depends on E is NOT RUN as well.',
      });
      console.log('[s4b] Batch E NOT RUN: no shared vertex from Batch B');
    } else {
      const beforeE = await readDesignPayload(page, ctx, sketchElementId);
      expect(beforeE.design, 'Batch E base must be the persisted Batch D design').toEqual(designD);
      const l2EndVertexBefore = findVertexFor(designD, l2Id, 'end');
      const resultE = await runAdapter(page, {
        kind: 'transform',
        rawDesign: beforeE.raw,
        dbKey: ctx.dbKey,
        sessionId: lease.sessionId,
        scopeId: ctx.scopeId,
        batchId: 's4b-batch-E',
        transform: { entityIds: [l1EntityId], delta: TRANSFORM_E },
      });
      expect(resultE.stage, `Batch E adapter stage (${resultE.parsedKind})`).toBe('commit');
      const planResultE = resultE.planResult as {
        ok: boolean;
        plan?: {
          steps: Array<Record<string, unknown>>;
          selectedEntityIds: string[];
          updatedEntityIds: string[];
          delta: { u: number; v: number };
        };
      };
      expect(planResultE.ok, 'Transform planner must accept the L1 selection').toBe(true);
      const transformPlanE = planResultE.plan!;
      const canonicalOrder = [l1EntityId!, l2Id].sort();
      expect(transformPlanE.updatedEntityIds, 'Batch E must expand to L1 + its shared L2 co-owner')
        .toEqual(canonicalOrder);
      expect(transformPlanE.selectedEntityIds).toEqual([l1EntityId]);
      expect(transformPlanE.steps.map((step) => step.kind)).toEqual(['updateEntity', 'updateEntity']);
      expect(transformPlanE.steps.map((step) => step.entityId)).toEqual(canonicalOrder);
      expect(transformPlanE.delta).toEqual(TRANSFORM_E);
      expect(resultE.capturedRequests, 'Batch E must build exactly one applySketchEdit request')
        .toHaveLength(1);
      const capturedE = resultE.capturedRequests[0]!;
      expect(capturedE.ops.map((op) => op.kind)).toEqual(['updateEntity', 'updateEntity']);
      expect(capturedE.ops.map((op) => op.entityId)).toEqual(canonicalOrder);
      for (const op of capturedE.ops) {
        const expected = op.entityId === l1EntityId
          ? { start: { x: 1, y: 2 }, end: { x: 11, y: 2 } }
          : { start: { x: 11, y: 2 }, end: { x: 10, y: 10 } };
        expect(op.geometry?.start, `Batch E ${String(op.entityId)} start`).toEqual(expected.start);
        expect(op.geometry?.end, `Batch E ${String(op.entityId)} end`).toEqual(expected.end);
      }

      const outcomeE = resultE.outcome;
      expectOutcomeOk(outcomeE, 'Batch E');
      expect(outcomeE.idMap, 'Batch E must not mint new identities (empty idMap)').toEqual([]);
      const persistedE = await expectCommitPersisted(
        page, ctx, sketchElementId, legacyParams, headOf(beforeE.design), outcomeE, 'Batch E',
      );
      designE = persistedE.design;

      expectLine(findEntity(designE, l1EntityId), { x: 1, y: 2 }, { x: 11, y: 2 });
      expectLine(findEntity(designE, l2Id), { x: 11, y: 2 }, L2_END);
      const sharedVertexE = designE.definition.vertices.find(
        (vertex) => vertex.id === l1EndVertexA.id,
      );
      expect(sharedVertexE, 'Batch E must keep the shared vertex identity').toBeTruthy();
      expect(sharedVertexE!.ownerEntityId).toBe(l1EntityId);
      expect(sharedVertexE!.role).toBe('end');
      expect(sharedVertexE!.sharedOwners).toEqual([{ entityId: l2Id, role: 'start' }]);
      expectVertexAt(sharedVertexE!, { x: 11, y: 2 });
      const l2EndVertexE = findVertexFor(designE, l2Id, 'end');
      expect(l2EndVertexE.id, 'Batch E must keep the L2 end vertex identity').toBe(l2EndVertexBefore.id);
      expectVertexAt(l2EndVertexE, L2_END);
      expectVertexAt(findVertexFor(designE, l1EntityId, 'start'), { x: 1, y: 2 });
      expect(designE.definition.constraints, 'Batch E must not add/change constraints')
        .toEqual(designD.definition.constraints);
      expect(
        designE.definition.entities.map((entity) => entity.id).sort(),
        'Batch E must keep the entity identity set',
      ).toEqual(designD.definition.entities.map((entity) => entity.id).sort());
      expect(
        designE.definition.vertices.map((vertex) => vertex.id).sort(),
        'Batch E must keep the vertex identity set',
      ).toEqual(designD.definition.vertices.map((vertex) => vertex.id).sort());
      expectedFinal = designE;
      test.info().annotations.push({
        type: 'PASS',
        description:
          `Batch E (Transform L1 by ${JSON.stringify(TRANSFORM_E)}): updateEntity only ` +
          `${canonicalOrder.join(', ')} in canonical order; shared vertex ${l1EndVertexA.id} ` +
          'identity/nominal (11,2); L2 end (10,10) unchanged; no new constraints/identity.',
      });
      console.log(
        `[s4b] Batch E: rev=${outcomeE.sketchRevision} seq=${outcomeE.journalSeq} ` +
          `updated=[${canonicalOrder.join(',')}] sharedVertex=${l1EndVertexA.id} nominal=(11,2)`,
      );
    }

    // -----------------------------------------------------------------------
    // Undo/Redo Batch E through the product ribbon (prompt, before push).
    // -----------------------------------------------------------------------
    if (designE === undefined) {
      notRunCells.push('Undo/Redo Batch E');
      test.info().annotations.push({
        type: 'NOT RUN',
        description:
          'Undo/redo of Batch E was not run because Batch E is NOT RUN (no shared vertex). ' +
          'The final guard fails unless E2E_S4B_ALLOW_NOT_RUN=1 explicitly allows this NOT RUN run.',
      });
    } else {
      const designDHead = designD;
      const designEHead = designE;
      const editsBeforeUndo = countOf(transport, 'applySketchEdit');
      const otherWritesBeforeUndo = otherWriteCount(transport);
      const txnBeforeUndo = await readTxnState(page);
      console.log(`[s4b] pre-undo txns=${JSON.stringify(txnBeforeUndo)}`);
      const undoButton = page.getByTestId('part-studio-ribbon-undo');
      const redoButton = page.getByTestId('part-studio-ribbon-redo');
      let undoRan = false;
      let undoNotRunReason: string | null = null;
      if (txnBeforeUndo.undoPossible !== true) {
        undoNotRunReason =
          `the briefcase reports undoPossible=${String(txnBeforeUndo.undoPossible)} after Batch E; ` +
          'native undo grouping/stack mode did not expose exactly one E step';
      } else {
        try {
          await expect(undoButton).toBeEnabled({ timeout: 30_000 });
          await undoButton.click();
          await expect.poll(async () => {
            try {
              const read = await readDesign(page, ctx, sketchElementId);
              return `${read.sketchRevision}:${read.designHash}`;
            } catch {
              return 'unreadable';
            }
          }, { timeout: 60_000, intervals: [500, 1000, 2000] })
            .toBe(`${designDHead.sketchRevision}:${designDHead.designHash}`);
          undoRan = true;
        } catch (error) {
          undoNotRunReason = `one product-ribbon undo did not restore the post-D head promptly: ${String(error)}`;
        }
      }

      if (!undoRan) {
        // Record NOT RUN (no assertion weakening). Then make sure the pending
        // head is exactly E so the push/reopen assertions stay meaningful.
        notRunCells.push('Undo/Redo Batch E');
        test.info().annotations.push({
          type: 'NOT RUN',
          description:
            'Undo/redo of Batch E was not run: ' + (undoNotRunReason ?? 'unknown undo-stack state') +
            '. The final guard fails unless E2E_S4B_ALLOW_NOT_RUN=1 explicitly allows this NOT RUN run.',
        });
        console.log(`[s4b] undo NOT RUN: ${undoNotRunReason ?? 'unknown'}`);
        const observed = await readDesign(page, ctx, sketchElementId);
        if (observed.sketchRevision !== designEHead.sketchRevision
          || observed.designHash !== designEHead.designHash) {
          const txnNow = await readTxnState(page);
          if (txnNow.redoPossible === true) {
            try {
              await expect(redoButton).toBeEnabled({ timeout: 10_000 });
              await redoButton.click();
              await expect.poll(async () => {
                try {
                  const read = await readDesign(page, ctx, sketchElementId);
                  return `${read.sketchRevision}:${read.designHash}`;
                } catch {
                  return 'unreadable';
                }
              }, { timeout: 60_000, intervals: [500, 1000, 2000] })
                .toBe(`${designEHead.sketchRevision}:${designEHead.designHash}`);
            } catch (error) {
              throw new Error(
                `Batch E head could not be restored after the NOT RUN undo cell; ` +
                  `observed rev/hash before redo=${observed.sketchRevision}/${observed.designHash}; ` +
                  `txns=${JSON.stringify(txnNow)}; ${String(error)}`,
              );
            }
          } else {
            throw new Error(
              `Batch E head could not be confirmed after the NOT RUN undo cell: observed ` +
                `rev=${observed.sketchRevision} hash=${observed.designHash}, expected ` +
                `rev=${designEHead.sketchRevision} hash=${designEHead.designHash}; ` +
                `txns=${JSON.stringify(txnNow)}`,
            );
          }
        }
      } else {
        const designAfterUndo = await readDesign(page, ctx, sketchElementId);
        expect(
          designAfterUndo,
          'one product-ribbon undo must restore the exact post-D design head/geometry',
        ).toEqual(designDHead);
        expect(countOf(transport, 'applySketchEdit'), 'undo must not send applySketchEdit')
          .toBe(editsBeforeUndo);
        expect(otherWriteCount(transport), 'undo must not send other design-write RPC')
          .toBe(otherWritesBeforeUndo);

        await expect(redoButton).toBeEnabled({ timeout: 30_000 });
        await redoButton.click();
        await expect.poll(async () => {
          try {
            const read = await readDesign(page, ctx, sketchElementId);
            return `${read.sketchRevision}:${read.designHash}`;
          } catch {
            return 'unreadable';
          }
        }, { timeout: 60_000, intervals: [500, 1000, 2000] })
          .toBe(`${designEHead.sketchRevision}:${designEHead.designHash}`);
        const designAfterRedo = await readDesign(page, ctx, sketchElementId);
        expect(
          designAfterRedo,
          'one product-ribbon redo must restore the exact Batch E design head/geometry',
        ).toEqual(designEHead);
        expect(countOf(transport, 'applySketchEdit'), 'redo must not send applySketchEdit')
          .toBe(editsBeforeUndo);
        expect(otherWriteCount(transport), 'redo must not send other design-write RPC')
          .toBe(otherWritesBeforeUndo);
        test.info().annotations.push({
          type: 'PASS',
          description:
            'Undo/Redo Batch E via product ribbon: one undo restored the exact post-D head/geometry, ' +
            'one redo restored E; zero applySketchEdit/other design-write sends.',
        });
        console.log(
          `[s4b] undo/redo ok: undo->rev=${designDHead.sketchRevision} ` +
            `redo->rev=${designEHead.sketchRevision} sends=${editsBeforeUndo}`,
        );
      }
      console.log(`[s4b] post-undo txns=${JSON.stringify(await readTxnState(page))}`);
    }

    // -----------------------------------------------------------------------
    // Local planner failure: zero-length Midline is zero-write/zero-send.
    // -----------------------------------------------------------------------
    const probeBase = await readDesignPayload(page, ctx, sketchElementId);
    const probeBaseSql = await readBisSnapshot(page);
    const sendsBeforeProbe = countOf(transport, 'applySketchEdit');
    const otherWritesBeforeProbe = otherWriteCount(transport);
    const failureProbe = await runAdapter(page, {
      kind: 'midline-failure',
      rawDesign: probeBase.raw,
      dbKey: ctx.dbKey,
      sessionId: lease.sessionId,
      scopeId: ctx.scopeId,
      batchId: 's4b-batch-failure',
      midline: ZERO_MIDLINE_INPUT,
    });
    expect(failureProbe.stage, 'zero-length Midline must fail locally, before any commit')
      .toBe('plan-failure');
    const failure = failureProbe.planResult as {
      ok: boolean;
      code?: string;
      path?: string;
      reason?: string;
      zeroWrite?: boolean;
    };
    expect(failure.ok, 'zero-length Midline must return ok:false').toBe(false);
    expect(failure.code, 'zero-length Midline stable code')
      .toBe('web-sketch-v2-edit/midline-unsupported');
    expect(failure.reason, 'zero-length Midline reason').toBe('duplicate-input');
    expect(failure.zeroWrite, 'local planner failure must be zeroWrite:true').toBe(true);
    expect(failureProbe.capturedRequests, 'local planner failure must build no request')
      .toHaveLength(0);
    expect(countOf(transport, 'applySketchEdit'), 'local planner failure must send zero applySketchEdit')
      .toBe(sendsBeforeProbe);
    expect(otherWriteCount(transport), 'local planner failure must send zero other design-write RPC')
      .toBe(otherWritesBeforeProbe);
    const probeAfter = await readDesignPayload(page, ctx, sketchElementId);
    expect(probeAfter.design, 'local planner failure must not change the design head')
      .toEqual(probeBase.design);
    expectNoWrite(probeBaseSql, await readBisSnapshot(page), 'local planner failure');
    test.info().annotations.push({
      type: 'PASS',
      description:
        'Local Midline planner failure: zero-length input returned midpoint unsupported/duplicate-input ' +
        'with zeroWrite:true; zero write RPC sends and byte-identical design/BIS state.',
    });
    console.log('[s4b] local failure probe: ok=false zeroWrite=true sends delta=0');

    // -----------------------------------------------------------------------
    // Push + cold reopen on a NEW page/WS session (new briefcase connection).
    // -----------------------------------------------------------------------
    const designFinal = await readDesign(page, ctx, sketchElementId);
    expect(designFinal, 'the pre-push design head must still be the expected final head')
      .toEqual(expectedFinal);
    const pushDescription = `s4b planners e2e push before reopen ${Date.now().toString(36)}`;
    await flushPendingChanges(page, pushDescription);
    const changesetsResponse = await request.get(`/imodels/${seed.imodelId}/changesets?$top=50`, {
      headers: authHeaders(token),
    });
    expect(changesetsResponse.ok(), `changeset list query failed: HTTP ${changesetsResponse.status()}`)
      .toBe(true);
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
    expect(changesets.length, 'push must produce at least one Hub changeset').toBeGreaterThanOrEqual(1);
    expect(headChangeset?.index, 'Hub changeset head must advance').toBeGreaterThanOrEqual(1);
    expect(
      changesets.some((row) => row.description === pushDescription),
      'Hub must record the explicit push description',
    ).toBe(true);
    console.log(
      `[s4b] push: changesets=${JSON.stringify(changesets.map((row) => ({
        index: row.index,
        description: row.description,
      })))} head=${String(headChangeset?.id)}`,
    );

    // Cold reopen on a genuinely new page/WS session (the page helper's
    // session id is synthetic; the briefcase connection is the real identity).
    // Close the first page first: the MS grants one briefcase session per
    // iModel, so leaving it open would make the second connection fail (the
    // product's visible "连接失败" state). The release is asynchronous, so the
    // helper below retries a bounded number of new pages instead of sleeping.
    const browserContext = page.context();
    await page.close();
    expect(page.isClosed(), 'the first page must be closed before the cold reopen').toBe(true);
    const reopen = await openColdReopenPage(browserContext, seed, SCOPE_ID);
    const page2 = reopen.page;
    const ctx2 = reopen.ctx;
    const transport2 = reopen.transport;
    try {
      console.log(
        `[s4b] cold reopen: attempt=${reopen.attempt} scope=${ctx2.scopeId} ` +
          `dbKey=${ctx2.dbKey} (new page/WS session)`,
      );
      const summaries2 = await listSketches(page2, ctx2);
      const v2Summaries2 = summaries2.filter((summary) => summary.paramsVersion === 2);
      expect(v2Summaries2.length, 'cold reopen must see exactly one v2 sketch').toBe(1);
      expect(v2Summaries2[0]!.id, 'cold reopen must see the same sketch element').toBe(sketchElementId);

      const designReopen = await readDesign(page2, ctx2, sketchElementId);
      expect(
        designReopen,
        'cold reopen must return the exact pushed final head (revision/designHash/journalSeq/geometry)',
      ).toEqual(expectedFinal);
      // Explicit persisted identity/geometry + shared vertex + midpoint bindings.
      expectLine(findEntity(designReopen, l1EntityId), { x: 1, y: 2 }, { x: 11, y: 2 });
      expectLine(findEntity(designReopen, l3EntityId), { x: 22, y: -3 }, { x: 32, y: -3 });
      expectLine(findEntity(designReopen, midlineLineId), MIDLINE_START, MIDLINE_END);
      expectPoint(findEntity(designReopen, midlinePointId), MIDLINE_POINT);
      if (sharedVertexRan && l2Id !== undefined) {
        const sharedReopen = designReopen.definition.vertices.find(
          (vertex) => vertex.id === l1EndVertexA.id,
        );
        expect(sharedReopen, 'cold reopen must preserve the shared vertex identity').toBeTruthy();
        expect(sharedReopen!.ownerEntityId).toBe(l1EntityId);
        expect(sharedReopen!.role).toBe('end');
        expect(sharedReopen!.sharedOwners).toEqual([{ entityId: l2Id, role: 'start' }]);
        expectVertexAt(sharedReopen!, { x: 11, y: 2 });
        expectVertexAt(findVertexFor(designReopen, l2Id, 'end'), L2_END);
      }
      const midpointReopen = findConstraint(designReopen, midpointConstraintId);
      expect(midpointReopen.kind).toBe('midpoint');
      expect(midpointReopen.bindings).toEqual([
        {
          ref: {
            kind: 'vertex',
            entityId: midlinePointId,
            vertexId: findVertexFor(designReopen, midlinePointId, 'point').id,
            role: 'point',
          },
          role: 'point',
        },
        { ref: { kind: 'entity', entityId: midlineLineId }, role: 'curve' },
      ]);

      const snapshotReopen = await readBisSnapshot(page2);
      expect(snapshotReopen.sketchRows, 'cold reopen: exactly one Sketch row').toHaveLength(1);
      expect(snapshotReopen.designAspects, 'cold reopen: exactly one SketchDesign aspect').toHaveLength(1);
      expectSingleAspect(snapshotReopen, sketchElementId, {
        revision: expectedFinal.sketchRevision,
        designHash: expectedFinal.designHash,
      });
      expectSketchRowMarkers(snapshotReopen, sketchElementId, {
        sketchId: expectedFinal.sketchId,
        revision: expectedFinal.sketchRevision,
        designHash: expectedFinal.designHash,
        legacyParams,
      });
      expectJournalSameSeq(snapshotReopen, expectedFinal.journalSeq);
      expectSingleJournalEventForSeq(snapshotReopen, expectedFinal.journalSeq);
      expect(snapshotReopen.outputRecords, 'cold reopen: output off; zero SketchOutputRecord rows')
        .toEqual([]);

      expect(
        reopen.priorApplySketchEdit + countOf(transport2, 'applySketchEdit'),
        'cold reopen (including failed page attempts) must send zero applySketchEdit',
      ).toBe(0);
      expect(
        reopen.priorOtherWrites + otherWriteCount(transport2),
        'cold reopen (including failed page attempts) must send zero other design-write RPC',
      ).toBe(0);
      test.info().annotations.push({
        type: 'PASS',
        description:
          `Push + cold reopen (new page/WS session, attempt ${reopen.attempt}): exact final head ` +
          `rev=${expectedFinal.sketchRevision} seq=${expectedFinal.journalSeq}; IDs/geometry, ` +
          'shared vertex ownership and midpoint bindings preserved; one Sketch row/aspect/journal ' +
          'head; zero output records; zero design-write RPC during reopen (failed page attempts included).',
      });
      console.log(
        `[s4b] reopen ok: rev=${designReopen.sketchRevision} seq=${designReopen.journalSeq} ` +
          `entities=${designReopen.definition.entities.length} ` +
          `constraints=${designReopen.definition.constraints.length} writes=${countOf(transport2, 'applySketchEdit')}`,
      );
    } finally {
      await page2.close();
    }

    // A NOT RUN cell must never finish green silently, including the optional
    // undo/redo cell. Only an explicit allow flag may produce PASS WITH NOT RUN.
    if (notRunCells.length > 0 && !ALLOW_NOT_RUN) {
      throw new Error(
        `NOT RUN cells occurred without E2E_S4B_ALLOW_NOT_RUN=1: ${notRunCells.join('; ')}. ` +
          'The verified stack gates expect these cells to run; refusing a green result.',
      );
    }
    const finalAnnotationType = notRunCells.length === 0 ? 'PASS' : 'PASS WITH NOT RUN';
    test.info().annotations.push({
      type: finalAnnotationType,
      description:
        'S4b planner E2 seam spec completed. This is a test-only planner->builder->RPC integration ' +
        'run; it does not enable tools or claim 1:1, E2-product, UI, release or QA status.' +
        (notRunCells.length === 0
          ? ' All planned cells ran.'
          : ` NOT RUN cells (explicitly allowed by E2E_S4B_ALLOW_NOT_RUN=1): ${notRunCells.join('; ')}.`),
    });
  });
});
