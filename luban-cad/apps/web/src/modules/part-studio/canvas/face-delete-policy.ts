/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * N3B face-delete fail-closed policy (ADR-MAP-10 S-K3, 2026-12-06).
 *
 * General delete-face is `blocked-kernel`: the kernel has no proven cap/repair
 * seed. Editor common already enforces the policy at the IPC boundary; web must
 * reject even earlier — before `EditTools.startCommand`, geometry-cache creation
 * or any native IPC — and surface the same stable code so callers cannot turn
 * the rejection into a success or a silent no-op.
 *
 * N3C P1-1: the sub-entity delete channel is an edge-only strict allowlist, not
 * a face denylist. Face → `blocked-kernel`; any other kind or malformed entry →
 * `blocked-unknown-capability`. Legal edge selections are unaffected.
 */

import {
  BLOCKED_CAPABILITY_CODES,
  BLOCKED_CAPABILITY_MESSAGES,
  throwBlockedCapability,
} from '@itwin/editor-common';
import type { BlockedCapabilityCode } from '@itwin/editor-common';
import type { CanvasSelection } from '../types.js';

/** Stable public-boundary code used by editor/native for delete-face. */
export const FACE_DELETE_BLOCKED_CODE = BLOCKED_CAPABILITY_CODES.kernel;

/** Canonical `blocked-kernel:` message (byte-identical to editor common). */
export const FACE_DELETE_BLOCKED_MESSAGE = BLOCKED_CAPABILITY_MESSAGES.deleteFace;

export type FaceDeleteSelectionInput = CanvasSelection | readonly CanvasSelection[];

/** True when a single selection object or any array entry is a face. */
export function containsFaceSelection(selection: FaceDeleteSelectionInput | undefined): boolean {
  if (selection === undefined)
    return false;
  const entries = (Array.isArray(selection) ? selection : [selection]) as readonly CanvasSelection[];
  return entries.some((entry) => entry !== undefined && entry !== null && entry.kind === 'face');
}

/**
 * Reject any face sub-entity delete request with the stable `blocked-kernel`
 * ITwinError. Must run before command startup, cache creation and native IPC.
 */
export function rejectFaceSubEntityDeletion(selection: FaceDeleteSelectionInput | undefined): void {
  if (containsFaceSelection(selection))
    throwBlockedCapability(BLOCKED_CAPABILITY_CODES.kernel, BLOCKED_CAPABILITY_MESSAGES.deleteFace);
}

/**
 * Strict edge-only classification of a canvas sub-entity delete selection
 * (P1-1 mirror of the editor wire policy). The sub-entity delete channel only
 * accepts a non-empty selection whose every entry is an `edge`; a face is
 * `blocked-kernel`; every other kind or malformed entry is
 * `blocked-unknown-capability`. This is not a face denylist.
 */
export function classifySubEntityDeleteSelection(selection: FaceDeleteSelectionInput | undefined): BlockedCapabilityCode | undefined {
  if (undefined === selection)
    return BLOCKED_CAPABILITY_CODES.unknown;
  const entries = (Array.isArray(selection) ? selection : [selection]) as readonly unknown[];
  if (0 === entries.length)
    return BLOCKED_CAPABILITY_CODES.unknown;

  // A face anywhere is the more specific signal; give it precedence over any
  // malformed/non-edge entry.
  for (const entry of entries) {
    if (null !== entry && 'object' === typeof entry && 'face' === (entry as { kind?: unknown }).kind)
      return BLOCKED_CAPABILITY_CODES.kernel;
  }

  for (const entry of entries) {
    if (null === entry || 'object' !== typeof entry)
      return BLOCKED_CAPABILITY_CODES.unknown;
    if ('edge' !== (entry as { kind?: unknown }).kind)
      return BLOCKED_CAPABILITY_CODES.unknown;
  }
  return undefined;
}

/**
 * Reject any non-edge sub-entity delete selection with a stable blocked code
 * before command startup, cache creation and native IPC.
 */
export function assertEdgeOnlySubEntityDeleteSelection(selection: FaceDeleteSelectionInput | undefined): void {
  const blocked = classifySubEntityDeleteSelection(selection);
  if (undefined === blocked)
    return;
  throwBlockedCapability(blocked, blocked === BLOCKED_CAPABILITY_CODES.kernel
    ? BLOCKED_CAPABILITY_MESSAGES.deleteFace
    : BLOCKED_CAPABILITY_MESSAGES.deleteSubEntitiesNotEdgeOnly);
}
