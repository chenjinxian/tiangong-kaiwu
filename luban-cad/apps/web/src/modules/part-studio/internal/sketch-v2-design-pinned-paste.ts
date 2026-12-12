/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer F（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.5/§3.6/§7/§10）：
 * **树内“粘贴到草图”设计钉住编排器**——只编排既有 v2 读面、剪贴板规划器与
 * 唯一提交门；本切片**不启用菜单/入口**，产品路径（`PartStudioSidebar`/
 * `FeatureTree`/`Canvas`、`pasteSketchTargetGate`、禁用集、Ribbon、能力账本）
 * 保持现状，本模块仅由测试引用。
 *
 * 门顺序（硬约束；所有本地失败零 `send`，legacy 文档零读零写）：
 * 1. `legacyDocumentReadOnly` → `web-sketch-v2/legacy-document-read-only`：
 *    **零 `getSketchDesign`、零 `send`**。
 * 2. 模式门：editor 必须 `enforce`；v2 mode 必须 `enforce`。editor off/shadow、
 *    v2 off/shadow 全部稳定失败、零读零发送；v2 shadow 在 S4a **显式零写**
 *    （不提交，避免影子语义被当作写），只有 `enforce` 允许提交。解析后的
 *    模式变量原样传给 `commitSketchV2Edit`（不硬编码字面量绕过门）。
 * 3. `getSketchDesign`（注入/默认 RPC）→ 既有 W-16 分类器
 *    `classifySketchV2DesignRead`：legacy → fail-closed；unavailable/invalid
 *    → 稳定失败；读传输失败 → `web-sketch-v2/design-read-failed`。
 * 4. 对读到的 v2 design 应用 §3.5 `planSketchV2ClipboardPaste`；目标 frame
 *    与源 frame 不一致/非法 → 透出 clipboard `plane-mismatch`；
 *    `expectedTarget`（若提供）在此按**读到的设计 head** 复验，stale →
 *    clipboard `base-stale`。
 * 5. `createSketchEditBatch(design)` + `applySketchV2EditPlan` 组一个严格批次；
 *    三基点（`baseRevision`/`baseDesignHash`/`baseJournalSeq`）只来自 design
 *    head，并经 shared `parseSketchEditRequestV2` 在本批 `build()` 时复验。
 * 6. 唯一提交门 `commitSketchV2Edit({ mode: <resolved>, design, request, send })`：
 *    成功恰好一次 `send`（`fs.applySketchEdit`），失败零部分写、不重试。
 *    **不裸调** `fs.applySketchEdit`；不做乐观树更新、不写 store、不前进本地 head。
 *
 * 成功只按服务端 `idMap` 的 **entity** 条目 + `report.entityDrafts` 定位新实体
 * （O-4：不依赖 vertex idMap）。无法证明全部实体时 `createdEntities` 为
 * `undefined`；调用方必须刷新设计后 fail-closed，不得按顶点/坐标猜测。
 */

import {
  LubanFeatureRpcInterface,
  RpcV2FieldError,
  type RpcV2FieldErrorCode,
  type SketchDesignV2Read,
  type SketchDiagnostic,
  type SketchEditErrorCode,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  commitSketchV2Edit,
  createSketchEditBatch,
  resolveSketchV2EditorMode,
  type SketchV2EditOutcome,
  type SketchV2EditSuccessOutcome,
  type SketchV2EditorErrorCode,
  type SketchV2EditorMode,
} from './sketch-v2-editor.js';
import { applySketchV2EditPlan } from './sketch-v2-edit-plan.js';
import {
  planSketchV2ClipboardPaste,
  resolveSketchV2ClipboardPastedEntities,
  type SketchV2ClipboardIssue,
  type SketchV2ClipboardIssueCode,
  type SketchV2ClipboardIssueReason,
  type SketchV2ClipboardPastePlan,
  type SketchV2ClipboardPastedEntity,
  type SketchV2ClipboardSnapshot,
  type SketchV2ClipboardTargetExpectation,
} from './sketch-v2-clipboard-plan.js';
import type { SketchV2ClipboardStore } from './sketch-v2-clipboard-store.js';
import { classifySketchV2DesignRead } from './sketch-v2-output-ui.js';
import {
  resolveSketchV2Mode,
  type SketchV2Mode,
} from './sketch-v2-readsurface.js';

// =============================================================================
// Inputs
// =============================================================================

/** 已解析的 v2 editor / v2 read 模式（树粘贴门只允许双 enforce）。 */
export interface SketchV2DesignPinnedPasteModes {
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly sketchV2Mode: SketchV2Mode;
}

/**
 * 模式来源：显式解析结果，或每次调用求值的 resolver（hook 在渲染时解析后
 * 传入）。缺省调用既有 `resolveSketchV2EditorMode()`/`resolveSketchV2Mode()`，
 * 产品路线固定 `enforce`；不读取 env、不硬编码字面量绕过门。
 */
export type SketchV2DesignPinnedPasteModeSource =
  | SketchV2DesignPinnedPasteModes
  | (() => SketchV2DesignPinnedPasteModes);

/**
 * 只读设计读面注入点。实参保持既有 `getSketchDesign` 寻址口径：
 * `(iModelKey(connectionKey), sketchElementId, scopeArgs)`。
 */
export type SketchV2DesignPinnedPasteReader = (
  connectionKey: string,
  sketchElementId: string,
  scopeArgs: readonly string[],
) => Promise<unknown>;

export interface SketchV2DesignPinnedPasteInput {
  /** 树行草图元素 id（**不是** canonical `design.sketchId`）。 */
  readonly targetSketchId: string;
  readonly connectionKey: string;
  /**
   * 既有读面可选 scope（当前 RPC 只接受一个 `partStudioId`）。注入 reader
   * 收到完整数组；默认 RPC reader 只透传第一个元素。
   */
  readonly scopeArgs?: readonly string[];
  /** v2 会话剪贴板快照（与 `clipboard` 二选一；两者都给时本字段优先）。 */
  readonly snapshot?: SketchV2ClipboardSnapshot;
  /** v2 会话剪贴板 store（只调用 `get()`，不写、不清）。 */
  readonly clipboard?: Pick<SketchV2ClipboardStore, 'get'>;
  readonly modes?: SketchV2DesignPinnedPasteModeSource;
  /** 测试注入；缺省走 shared RPC client。 */
  readonly getSketchDesign?: SketchV2DesignPinnedPasteReader;
  /** `fs.applySketchEdit`；只经 `commitSketchV2Edit` 调用（成功恰好一次）。 */
  readonly send?: (request: SketchEditRequestV2) => Promise<unknown>;
  /** 文档级只读门（`useFeatureSystem.legacyDocumentReadOnly`）。 */
  readonly legacyDocumentReadOnly: boolean;
  /** 可选目标 head pin；与读到的 v2 design 不一致 → clipboard `base-stale`。 */
  readonly expectedTarget?: SketchV2ClipboardTargetExpectation;
}

// =============================================================================
// Result DTOs
// =============================================================================

export type SketchV2DesignPinnedPasteStage =
  | 'legacy-document-read-only'
  | 'mode'
  | 'clipboard'
  | 'design-read'
  | 'design-classify'
  | 'plan'
  | 'build'
  | 'commit';

/**
 * 本切片新增的 web 稳定码。plan 阶段原样透出 clipboard `web-sketch-v2-clipboard/*`；
 * commit 阶段原样透出 editor/backend/shared 稳定码（不吞噬、不重试）。
 */
export type SketchV2DesignPinnedPasteErrorCode =
  | 'web-sketch-v2/legacy-document-read-only'
  | 'web-sketch-v2-design-pinned-paste/editor-not-enforce'
  | 'web-sketch-v2-design-pinned-paste/v2-mode-not-enforce'
  | 'web-sketch-v2/design-read-failed'
  | 'web-sketch-v2-design-pinned-paste/legacy-sketch'
  /** W-16 既有分类器码（`classifySketchV2DesignRead`，不另行发明）。 */
  | 'web-sketch-v2-output/design-unavailable'
  | 'web-sketch-v2-output/design-invalid'
  | 'web-sketch-v2-design-pinned-paste/build-failed'
  | 'web-sketch-v2-design-pinned-paste/commit-failed';

/** `code` 的完整稳定面：本切片码 + 既有透出码。 */
export type SketchV2DesignPinnedPasteFailureCode =
  | SketchV2DesignPinnedPasteErrorCode
  | SketchV2ClipboardIssueCode
  | SketchV2EditorErrorCode
  | SketchEditErrorCode
  | RpcV2FieldErrorCode;

export interface SketchV2DesignPinnedPasteFailure {
  readonly ok: false;
  readonly stage: SketchV2DesignPinnedPasteStage;
  /** locale-neutral 稳定码；plan/commit 为既有规划器/提交门稳定码。 */
  readonly code: SketchV2DesignPinnedPasteFailureCode;
  readonly path: string;
  readonly message: string;
  /** 包装失败时保留的底层稳定码（unavailable 的 backend 码、build 的 rpc-v2 码）。 */
  readonly causeCode?: string;
  /** clipboard `plane-mismatch`/`base-stale` 等结构化原因。 */
  readonly reason?: SketchV2ClipboardIssueReason;
  /** plan 失败的完整 clipboard issue（原样，便于调用方分类）。 */
  readonly issue?: SketchV2ClipboardIssue;
  /** 模式门失败时的生效值（off/shadow）；enforce 不会失败。 */
  readonly mode?: 'off' | 'shadow';
  /** commit 失败定位（首个失败 op）。 */
  readonly opIndex?: number;
  readonly opId?: string;
  readonly diagnostics?: readonly SketchDiagnostic[];
}

export interface SketchV2DesignPinnedPasteSuccess {
  readonly ok: true;
  /** 实际传给 `commitSketchV2Edit` 的解析后编辑器模式（门后恒为 enforce）。 */
  readonly mode: 'enforce';
  /** `getSketchDesign` 严格分类后的目标 v2 设计（唯一设计事实）。 */
  readonly design: SketchDesignV2Read;
  readonly plan: SketchV2ClipboardPastePlan;
  /** 由该 design 三基点组批并经 shared 严格复验的请求。 */
  readonly request: SketchEditRequestV2;
  readonly outcome: SketchV2EditSuccessOutcome;
  /**
   * 新实体：仅来自 `outcome.idMap` 的 `kind:"entity"` 条目，按
   * `plan.report.entityDrafts` 关联。idMap 无法证明全部实体时为 `undefined`；
   * 调用方必须刷新设计后按 entityId + role 定位顶点，**不得**猜。
   */
  readonly createdEntities: readonly SketchV2ClipboardPastedEntity[] | undefined;
}

export type SketchV2DesignPinnedPasteResult =
  | SketchV2DesignPinnedPasteSuccess
  | SketchV2DesignPinnedPasteFailure;

// =============================================================================
// Default dependencies / resolution
// =============================================================================

/**
 * 默认设计读：既有 shared RPC `getSketchDesign`。只读、零写；RPC 的第三个
 * 参数是唯一可选 scope（`partStudioId`），因此只透传 `scopeArgs[0]`。
 */
export async function readSketchV2DesignForPinnedPaste(
  connectionKey: string,
  sketchElementId: string,
  scopeArgs: readonly string[] = [],
): Promise<unknown> {
  const client = LubanFeatureRpcInterface.getClient();
  return client.getSketchDesign(connectionKey, sketchElementId, scopeArgs[0]);
}

/**
 * 解析模式来源。缺省使用既有 resolver（产品路线固定 enforce；非法值
 * fail-closed 到 off），不读取 env 字面量。
 */
export function resolveSketchV2DesignPinnedPasteModes(
  source?: SketchV2DesignPinnedPasteModeSource,
): SketchV2DesignPinnedPasteModes {
  if (source !== undefined) return typeof source === 'function' ? source() : source;
  return {
    sketchV2EditorMode: resolveSketchV2EditorMode().mode,
    sketchV2Mode: resolveSketchV2Mode().mode,
  };
}

function resolveClipboardSnapshot(
  input: SketchV2DesignPinnedPasteInput,
): SketchV2ClipboardSnapshot | undefined {
  return input.snapshot ?? input.clipboard?.get();
}

function pasteFailure(
  stage: SketchV2DesignPinnedPasteStage,
  code: SketchV2DesignPinnedPasteFailureCode,
  path: string,
  message: string,
  extras: {
    readonly causeCode?: string;
    readonly reason?: SketchV2ClipboardIssueReason;
    readonly issue?: SketchV2ClipboardIssue;
    readonly mode?: 'off' | 'shadow';
    readonly opIndex?: number;
    readonly opId?: string;
    readonly diagnostics?: readonly SketchDiagnostic[];
  } = {},
): SketchV2DesignPinnedPasteFailure {
  return {
    ok: false,
    stage,
    code,
    path,
    message,
    ...(extras.causeCode === undefined ? {} : { causeCode: extras.causeCode }),
    ...(extras.reason === undefined ? {} : { reason: extras.reason }),
    ...(extras.issue === undefined ? {} : { issue: extras.issue }),
    ...(extras.mode === undefined ? {} : { mode: extras.mode }),
    ...(extras.opIndex === undefined ? {} : { opIndex: extras.opIndex }),
    ...(extras.opId === undefined ? {} : { opId: extras.opId }),
    ...(extras.diagnostics === undefined ? {} : { diagnostics: extras.diagnostics }),
  };
}

function modeValue(mode: SketchV2EditorMode | SketchV2Mode): 'off' | 'shadow' | undefined {
  return mode === 'off' || mode === 'shadow' ? mode : undefined;
}

// =============================================================================
// Orchestrator
// =============================================================================

/**
 * 树内“粘贴到草图”单次用户命令的唯一编排：读设计 → 规划 → 组批 → 唯一提交。
 * 一次调用 = 至多一次 `getSketchDesign`（只读）+ 至多一次 `send`
 * （`applySketchEdit`，成功路径恰好一次；所有本地失败零发送）。
 *
 * 不写 store/tree、不前进本地 head、不发第二套写 API；失败由调用方在 UI
 * 层呈现稳定 code/path，不静默 no-op。
 */
export async function pasteSketchV2DesignPinned(
  input: SketchV2DesignPinnedPasteInput,
): Promise<SketchV2DesignPinnedPasteResult> {
  // 1. 文档级 legacy 只读门：零 RPC、零读设计、零发送。
  if (input.legacyDocumentReadOnly) {
    return pasteFailure(
      'legacy-document-read-only',
      'web-sketch-v2/legacy-document-read-only',
      `sketch:${input.targetSketchId}`,
      'legacy sketch documents are read-only; no design was read and no edit was sent',
    );
  }

  // 2. 模式门（先于读设计）：editor/v2 都必须 enforce；shadow 显式零写。
  const modes = resolveSketchV2DesignPinnedPasteModes(input.modes);
  const editorMode = modes.sketchV2EditorMode;
  if (editorMode !== 'enforce') {
    const mode = modeValue(editorMode);
    return pasteFailure(
      'mode',
      'web-sketch-v2-design-pinned-paste/editor-not-enforce',
      'sketchV2EditorMode',
      `the sketch v2 editor must be enforce for design-pinned paste; resolved mode is ${String(editorMode)}`,
      mode === undefined ? {} : { mode },
    );
  }
  const v2Mode = modes.sketchV2Mode;
  if (v2Mode !== 'enforce') {
    const mode = modeValue(v2Mode);
    return pasteFailure(
      'mode',
      'web-sketch-v2-design-pinned-paste/v2-mode-not-enforce',
      'sketchV2Mode',
      `v2 mode must be enforce for design-pinned paste; ${String(v2Mode)} is zero-write in S4a`,
      mode === undefined ? {} : { mode },
    );
  }

  // 3. 剪贴板前置检查（本地；无快照不读设计、不发送）。
  const snapshot = resolveClipboardSnapshot(input);
  if (snapshot === undefined) {
    return pasteFailure(
      'clipboard',
      'web-sketch-v2-clipboard/empty',
      'snapshot',
      'no v2 clipboard snapshot is available; nothing was read or sent',
    );
  }

  // 4. 只读设计读面 + 既有 W-16 分类器（legacy/unavailable/invalid 均 fail-closed）。
  const designPath = `sketchDesign:${input.targetSketchId}`;
  const reader = input.getSketchDesign ?? readSketchV2DesignForPinnedPaste;
  let raw: unknown;
  try {
    raw = await reader(input.connectionKey, input.targetSketchId, input.scopeArgs ?? []);
  } catch (error) {
    return pasteFailure(
      'design-read',
      'web-sketch-v2/design-read-failed',
      designPath,
      error instanceof Error ? error.message : String(error),
    );
  }

  const probe = classifySketchV2DesignRead(raw, designPath);
  if (probe.kind === 'legacy') {
    return pasteFailure(
      'design-classify',
      'web-sketch-v2-design-pinned-paste/legacy-sketch',
      designPath,
      'the target sketch is a legacy v1 sketch; design-pinned paste is v2-only',
    );
  }
  if (probe.kind === 'unavailable') {
    return pasteFailure(
      'design-classify',
      'web-sketch-v2-output/design-unavailable',
      probe.issue.path,
      probe.issue.message,
      { causeCode: probe.code },
    );
  }
  if (probe.kind === 'invalid') {
    return pasteFailure(
      'design-classify',
      'web-sketch-v2-output/design-invalid',
      probe.issue.path,
      probe.issue.message,
    );
  }
  const design = probe.outcome.design;

  // 5. §3.5 paste 规划：目标 frame / 可选 expectedTarget pin 在此复验；
  //    失败原样透出 clipboard 稳定码（含 plane-mismatch/base-stale）。
  const planned = planSketchV2ClipboardPaste({
    target: design,
    snapshot,
    ...(input.expectedTarget === undefined ? {} : { expectedTarget: input.expectedTarget }),
  });
  if (!planned.ok) {
    return pasteFailure(
      'plan',
      planned.issue.code,
      planned.issue.path,
      planned.issue.message,
      {
        ...(planned.issue.reason === undefined ? {} : { reason: planned.issue.reason }),
        issue: planned.issue,
      },
    );
  }

  // 6. 用该 design 的 pins 组一个批次；build() 经 shared 严格 parser 复验。
  let request: SketchEditRequestV2;
  try {
    const builder = createSketchEditBatch(design);
    applySketchV2EditPlan(builder, planned.plan);
    request = builder.build();
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return pasteFailure(
        'build',
        'web-sketch-v2-design-pinned-paste/build-failed',
        error.path,
        error.message,
        { causeCode: error.code },
      );
    }
    return pasteFailure(
      'build',
      'web-sketch-v2-design-pinned-paste/build-failed',
      'sketchEditRequest',
      error instanceof Error ? error.message : String(error),
    );
  }

  // 7. 唯一提交门：resolved editor mode 原样传入（不硬编码）；send 只在这里
  //    由 commitSketchV2Edit 调用，成功恰好一次。
  let outcome: SketchV2EditOutcome;
  try {
    outcome = await commitSketchV2Edit({
      mode: editorMode,
      design,
      request,
      ...(input.send === undefined ? {} : { send: input.send }),
    });
  } catch (error) {
    return pasteFailure(
      'commit',
      'web-sketch-v2-design-pinned-paste/commit-failed',
      'applySketchEdit',
      error instanceof Error ? error.message : String(error),
    );
  }
  if (!outcome.ok) {
    return pasteFailure('commit', outcome.code, outcome.path ?? 'applySketchEdit', outcome.error, {
      ...(outcome.opIndex === undefined ? {} : { opIndex: outcome.opIndex }),
      ...(outcome.opId === undefined ? {} : { opId: outcome.opId }),
      ...(outcome.diagnostics === undefined ? {} : { diagnostics: outcome.diagnostics }),
    });
  }

  // 8. 新实体定位只用 idMap 的 entity 条目（O-4）；不乐观改树。
  const createdEntities = resolveSketchV2ClipboardPastedEntities(planned.plan, outcome.idMap);
  return {
    ok: true,
    mode: editorMode,
    design,
    plan: planned.plan,
    request,
    outcome,
    createdEntities,
  };
}
