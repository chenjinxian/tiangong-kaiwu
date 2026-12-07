/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * N3B fail-closed policy for face sub-entity deletion (ADR-MAP-10 S-K3).
 *
 * The editor/native capability policy blocks general delete-face. Web must
 * reject any face entry before starting a command, creating a geometry cache or
 * dispatching native IPC, and must surface the same stable `blocked-kernel`
 * code instead of a silent no-op.
 */
import { describe, expect, it } from 'vitest';
import { BLOCKED_CAPABILITY_MESSAGES } from '@itwin/editor-common';
import type { CanvasSelection } from '../types.js';
import {
  FACE_DELETE_BLOCKED_CODE,
  FACE_DELETE_BLOCKED_MESSAGE,
  assertEdgeOnlySubEntityDeleteSelection,
  classifySubEntityDeleteSelection,
  containsFaceSelection,
  rejectFaceSubEntityDeletion,
} from '../canvas/face-delete-policy.js';

const faceSelection: CanvasSelection = {
  kind: 'face',
  id: 'face:1:3',
  ownerBodyKey: '0x18',
  topologyId: { nodeId: 1, entityId: 3 },
  cacheId: 7,
};

const edgeSelection: CanvasSelection = {
  kind: 'edge',
  id: 'edge:2:5',
  ownerBodyKey: '0x19',
  topologyId: { nodeId: 2, entityId: 5 },
  cacheId: 9,
};

function captureThrow(action: () => void): unknown {
  try {
    action();
  } catch (err) {
    return err;
  }
  throw new Error('expected action to throw');
}

describe('face delete policy constants', () => {
  it('uses the editor canonical blocked-kernel code and message', () => {
    expect(FACE_DELETE_BLOCKED_CODE).toBe('blocked-kernel');
    expect(FACE_DELETE_BLOCKED_MESSAGE).toBe(BLOCKED_CAPABILITY_MESSAGES.deleteFace);
    expect(FACE_DELETE_BLOCKED_MESSAGE.startsWith('blocked-kernel: ')).toBe(true);
  });
});

describe('containsFaceSelection（单对象 / 数组）', () => {
  it('detects a single face object and an array containing a face', () => {
    expect(containsFaceSelection(faceSelection)).toBe(true);
    expect(containsFaceSelection([faceSelection])).toBe(true);
    expect(containsFaceSelection([edgeSelection, faceSelection])).toBe(true);
  });

  it('is false for edge/part selections and empty/undefined input', () => {
    expect(containsFaceSelection(edgeSelection)).toBe(false);
    expect(containsFaceSelection([edgeSelection, { kind: 'part', id: '0x18' }])).toBe(false);
    expect(containsFaceSelection([])).toBe(false);
    expect(containsFaceSelection(undefined)).toBe(false);
  });
});

describe('rejectFaceSubEntityDeletion', () => {
  it('throws the stable blocked-kernel ITwinError for a single face object', () => {
    const err = captureThrow(() => rejectFaceSubEntityDeletion(faceSelection)) as {
      iTwinErrorId?: { key?: string };
      message?: string;
    };
    expect(err.iTwinErrorId?.key).toBe('blocked-kernel');
    expect(String(err.message)).toMatch(/^blocked-kernel: /);
  });

  it('throws for an array containing a face (even when the face is not the primary)', () => {
    const err = captureThrow(() => rejectFaceSubEntityDeletion([faceSelection, edgeSelection])) as {
      iTwinErrorId?: { key?: string };
    };
    expect(err.iTwinErrorId?.key).toBe('blocked-kernel');
  });

  it('does not throw for edge-only selections', () => {
    expect(() => rejectFaceSubEntityDeletion([edgeSelection])).not.toThrow();
    expect(() => rejectFaceSubEntityDeletion(edgeSelection)).not.toThrow();
    expect(() => rejectFaceSubEntityDeletion([])).not.toThrow();
  });
});

describe('classifySubEntityDeleteSelection（edge-only 严格白名单）', () => {
  it('allows a single edge and an edge array', () => {
    expect(classifySubEntityDeleteSelection(edgeSelection)).toBeUndefined();
    expect(classifySubEntityDeleteSelection([edgeSelection])).toBeUndefined();
    expect(classifySubEntityDeleteSelection([edgeSelection, { ...edgeSelection, id: 'edge:3:6' }])).toBeUndefined();
  });

  it('classifies a face (single, array or mixed) as blocked-kernel', () => {
    expect(classifySubEntityDeleteSelection(faceSelection)).toBe('blocked-kernel');
    expect(classifySubEntityDeleteSelection([faceSelection])).toBe('blocked-kernel');
    expect(classifySubEntityDeleteSelection([edgeSelection, faceSelection])).toBe('blocked-kernel');
    // Face wins over a malformed entry.
    expect(classifySubEntityDeleteSelection([null as unknown as CanvasSelection, faceSelection])).toBe('blocked-kernel');
  });

  it('classifies non-edge kinds, empty/undefined and malformed entries as blocked-unknown-capability', () => {
    expect(classifySubEntityDeleteSelection([{ kind: 'part', id: '0x18' }])).toBe('blocked-unknown-capability');
    expect(classifySubEntityDeleteSelection([{ kind: 'vertex', id: 'v1' }])).toBe('blocked-unknown-capability');
    expect(classifySubEntityDeleteSelection([edgeSelection, { kind: 'part', id: '0x18' }])).toBe('blocked-unknown-capability');
    expect(classifySubEntityDeleteSelection([])).toBe('blocked-unknown-capability');
    expect(classifySubEntityDeleteSelection(undefined)).toBe('blocked-unknown-capability');
    expect(classifySubEntityDeleteSelection([null as unknown as CanvasSelection])).toBe('blocked-unknown-capability');
  });

  it('asserts with stable codes before any command/cache/native work', () => {
    const faceErr = captureThrow(() => assertEdgeOnlySubEntityDeleteSelection([faceSelection])) as {
      iTwinErrorId?: { key?: string };
    };
    expect(faceErr.iTwinErrorId?.key).toBe('blocked-kernel');

    const partErr = captureThrow(() => assertEdgeOnlySubEntityDeleteSelection([{ kind: 'part', id: '0x18' }])) as {
      iTwinErrorId?: { key?: string };
      message?: string;
    };
    expect(partErr.iTwinErrorId?.key).toBe('blocked-unknown-capability');
    expect(String(partErr.message)).toMatch(/^blocked-unknown-capability: /);

    expect(() => assertEdgeOnlySubEntityDeleteSelection([edgeSelection])).not.toThrow();
  });
});
