/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Tests for the additive shared Direct Edit history contract (Task B-08b).
 *
 * Everything here is synthetic: no real EditTools.startCommand, no RPC/IPC
 * registration, no iModel/BIS/briefcase, no kernel, no clock or randomness.
 * Assertions cover the direct feature history row, the single undo group,
 * channel/toolId/transaction rejection, provenance and result revision,
 * composition with the ordered feature history, no direct kernel call, and the
 * destructive HITL hook.
 */

import { describe, expect, it } from 'vitest';
import {
  DESTRUCTIVE_DIRECT_EDIT_KINDS,
  DIRECT_EDIT_CHANNEL,
  DIRECT_EDIT_CONTRACT_VERSION,
  DIRECT_EDIT_IPCS,
  DIRECT_EDIT_KINDS,
  DIRECT_EDIT_TRANSACTION_KIND,
  DirectEditHistory,
  type DirectEditHistoryOptions,
  type DirectEditRecord,
  directEditResultDigest,
  type DirectEditValidationOptions,
  FORBIDDEN_LEGACY_EDIT_CHANNELS,
  isDestructiveDirectEditKind,
  toFeatureHistoryRow,
  validateDirectEditRecord,
} from './direct-edit.js';
import { type HistoryRowInit, OrderedHistoryModel } from './feature-executor.js';
import type { FeatureDefinition, FeatureInstance } from './feature.js';
import type { DocumentToken, StableId } from './identity.js';
import type { UnpinnedPersistentRef, UnpinnedRefScope } from './unpinned-identity.js';
import type { QuerySpec, SelectionInput, SelectionSpec } from './query.js';

// =============================================================================
// Deterministic fixtures
// =============================================================================

const sid = (value: string): StableId => value as StableId;
const documentToken = (value: string): DocumentToken => value as DocumentToken;

function refScope(): UnpinnedRefScope {
  return {
    documentRef: { documentToken: documentToken('doc-token-direct-edit') },
    workspaceRef: { workspaceId: sid('lbid_workspace_de'), workspaceKind: 'partStudio' },
    versionRef: { kind: 'pinned', changesetId: 'changeset-de-1' },
    configContext: { mode: 'default' },
  };
}

function bodyRef(bodyId = 'lbid_body_de'): UnpinnedPersistentRef {
  return { kind: 'body', scope: refScope(), bodyId: sid(bodyId) };
}

function faceRef(bodyId = 'lbid_body_de', faceId = 'lbid_face_de'): UnpinnedPersistentRef {
  return { kind: 'face', scope: refScope(), bodyId: sid(bodyId), faceId: sid(faceId) };
}

const KNOWN_TOOL_IDS = ['EditTools.moveFace', 'EditTools.deleteFace'];

function cloneRecord(record: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(record)) as Record<string, unknown>;
}

/**
 * Standard Move Face direct-edit record. All ids are derived from `id` so that
 * a test can commit more than one row without accidental identity collisions.
 */
function recordFor(
  id: string,
  historyPosition: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const groupId = `group-${id}`;
  const txnId = `txn-${id}`;
  const rowId = `row-${id}`;
  const featureId = `feat-${id}`;
  const body = bodyRef();
  const face = faceRef();
  return {
    contractVersion: DIRECT_EDIT_CONTRACT_VERSION,
    rowId,
    featureId,
    interfaceId: 'PartStudio/directEdit/moveFace',
    version: { paramsVersion: 1, definitionVersion: 1 },
    historyPosition,
    editKind: 'moveFace',
    channel: DIRECT_EDIT_CHANNEL,
    ipc: 'basicManipulationIpc',
    toolId: 'EditTools.moveFace',
    params: { offset: 2 },
    queries: {},
    sourceRefs: [face],
    targetRefs: [body, face],
    opIds: [`${featureId}:move`],
    provenance: {
      created: [],
      modified: [body, face],
      consumed: [],
      outputRevision: `${featureId}:body:rev2`,
    },
    actor: { actorId: 'user-1', actorKind: 'user' },
    transaction: { kind: DIRECT_EDIT_TRANSACTION_KIND, txnId, undoGroupId: groupId },
    receipt: {
      opId: `op-${id}`,
      groupId,
      journalSeq: 10 + historyPosition,
      status: 'committed',
      actor: 'user-1',
      txnId,
      userVisible: true,
      reversible: true,
    },
    undo: {
      groupId,
      userAction: true,
      itemCount: 1,
      rowIds: [rowId],
      txnIds: [txnId],
      reversible: true,
      historyPosition,
    },
    invocations: [{ kind: 'ipc', name: 'basicManipulationIpc' }],
    ...overrides,
  };
}

function deleteFaceRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const body = bodyRef();
  const face = faceRef();
  return recordFor('del', 1, {
    editKind: 'deleteFace',
    toolId: 'EditTools.deleteFace',
    sourceRefs: [face],
    targetRefs: [body],
    opIds: ['feat-del:delete'],
    provenance: {
      created: [],
      modified: [body],
      consumed: [face],
      outputRevision: 'feat-del:body:rev3',
    },
    ...overrides,
  });
}

const HITL_CONFIRMED = Object.freeze({
  required: true,
  status: 'confirmed',
  previewRevision: 1,
  confirmationId: 'confirmation-1',
  confirmedBy: 'user-1',
  recordedInAudit: true,
});

function validate(
  record: Record<string, unknown>,
  options: DirectEditValidationOptions = {},
): ReturnType<typeof validateDirectEditRecord> {
  return validateDirectEditRecord(record, { knownToolIds: KNOWN_TOOL_IDS, ...options });
}

function expectValid(
  record: Record<string, unknown>,
  options: DirectEditValidationOptions = {},
): DirectEditRecord {
  const result = validate(record, options);
  expect(result.ok, result.diagnostics.map((entry) => entry.code).join(', ')).toBe(true);
  expect(result.code).toBeNull();
  expect(result.record).toBeDefined();
  return result.record;
}

function makeHistory(options: DirectEditHistoryOptions = {}): DirectEditHistory {
  return new DirectEditHistory({
    knownToolIds: KNOWN_TOOL_IDS,
    initialRefs: [bodyRef(), faceRef()],
    ...options,
  });
}

// =============================================================================
// Ordered feature-history composition fixtures
// =============================================================================

const V1 = { paramsVersion: 1, definitionVersion: 1 };
const queryScope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-1',
  configContextId: 'config-default',
};

const selectionSpec = (): SelectionSpec => ({
  filters: [{ kind: 'entity', allow: ['face'] }],
  min: 0,
  max: null,
  mode: 'toggle',
  ordered: false,
});

const selectionQuery = (featureId: string): QuerySpec => ({
  version: 1,
  nodeId: `query-${featureId}`,
  kind: 'literal',
  refs: [{ kind: 'face', scope: queryScope, bodyId: 'body-seed', id: 'face-seed' }],
});

const selectionInput = (featureId: string): SelectionInput => ({
  scope: queryScope,
  spec: selectionSpec(),
  query: selectionQuery(featureId),
});

function makeDefinition(interfaceId: string): FeatureDefinition {
  return {
    interfaceId,
    version: V1,
    paramsSchema: {
      schemaId: `${interfaceId}-params`,
      schemaVersion: 1,
      unknownKeys: 'reject',
    },
    inputSpecs: [
      {
        inputId: 'profile',
        acceptedQuery: {
          entityKinds: ['face'],
          allowLiteral: true,
          allowVariables: false,
          allowUpstreamFeature: true,
          provenance: ['created', 'modified'],
          propagationOperators: [],
          allowOpLocal: false,
        },
        selection: {
          filterKinds: ['entity'],
          modes: ['toggle'],
          min: 0,
          max: null,
          ordered: false,
          propagationOperators: [],
        },
        multiplicity: { min: 0, max: null },
        ordered: false,
      },
    ],
    outputSpecs: [
      {
        portId: 'body',
        kind: 'solid',
        bodySet: { min: 0, max: null },
        revision: 'increment-per-evaluation',
      },
    ],
    evaluator: { evaluatorId: `synthetic.${interfaceId}`, evaluatorVersion: '1' },
    migrations: [],
    conformance: { status: 'not-run' },
    provenance: {
      origin: 'builtin',
      authorRef: { actorId: 'system', actorKind: 'system' },
      trustLevel: 'builtin',
    },
  };
}

function featureRow(rowId: string, featureId: string, interfaceId: string): HistoryRowInit {
  const instance: FeatureInstance = {
    featureId,
    interfaceId,
    version: V1,
    params: {},
    queries: { profile: selectionInput(featureId) },
    suppressed: false,
    name: featureId,
    historyPosition: 1,
  };
  return { rowId, instance };
}

// =============================================================================
// Direct-edit record contract
// =============================================================================

describe('direct edit record', () => {
  it('publishes only the standard direct-edit channel descriptors', () => {
    expect(DIRECT_EDIT_CHANNEL).toBe('EditTools.startCommand');
    expect([...DIRECT_EDIT_IPCS]).toEqual(['basicManipulationIpc', 'solidModelingIpc']);
    expect([...DIRECT_EDIT_KINDS]).toEqual([
      'moveFace',
      'deleteFace',
      'replaceFace',
      'modifyFillet',
      'offsetFace',
      'flip',
    ]);
    expect([...DESTRUCTIVE_DIRECT_EDIT_KINDS]).toEqual(['deleteFace', 'replaceFace']);
  });

  it('accepts a standard Move Face direct feature history row', () => {
    const record = expectValid(recordFor('a', 1));

    expect(record.contractVersion).toBe(DIRECT_EDIT_CONTRACT_VERSION);
    expect(record.rowId).toBe('row-a');
    expect(record.featureId).toBe('feat-a');
    expect(record.historyPosition).toBe(1);
    expect(record.editKind).toBe('moveFace');
    expect(record.channel).toBe(DIRECT_EDIT_CHANNEL);
    expect(record.ipc).toBe('basicManipulationIpc');
    expect(record.toolId).toBe('EditTools.moveFace');
    expect(record.actor).toEqual({ actorId: 'user-1', actorKind: 'user' });
    expect(record.receipt.groupId).toBe(record.undo.groupId);
    expect(record.receipt.txnId).toBe(record.transaction.txnId);
    expect(record.undo.rowIds).toEqual(['row-a']);
    expect(record.undo.itemCount).toBe(1);
    expect(record.provenance.outputRevision).toBe('feat-a:body:rev2');
    expect(record.opIds).toEqual(['feat-a:move']);
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record.provenance)).toBe(true);
  });

  it('rejects unknown fields and non-persistent legacy references', () => {
    const unknown = { ...recordFor('a', 1), customField: true };
    expect(validate(unknown).code).toBe('direct-edit/unknown-key');

    const legacyRef = {
      kind: 'body',
      scope: refScope(),
      bodyKey: 'eckeys:legacy-body',
    };
    const badRef = recordFor('b', 1, { sourceRefs: [legacyRef] });
    expect(validate(badRef).code).toBe('direct-edit/invalid-ref');

    const badProvenance = recordFor('c', 1, {
      provenance: {
        created: [],
        modified: [faceRef()],
        consumed: [faceRef()],
        outputRevision: 'feat-c:body:rev2',
      },
    });
    expect(validate(badProvenance).code).toBe('direct-edit/invalid-provenance');
  });

  it('requires reusing a registered toolId', () => {
    const missing = recordFor('a', 1);
    delete missing.toolId;
    expect(validate(missing).code).toBe('direct-edit/tool-id-required');

    const freshTool = recordFor('b', 1, { toolId: 'AgentMoveFaceV2' });
    expect(validate(freshTool).code).toBe('direct-edit/unknown-tool-id');

    const noRegistry = validate(recordFor('c', 1), { knownToolIds: [] });
    expect(noRegistry.code).toBe('direct-edit/unknown-tool-id');

    const history = makeHistory();
    expect(history.commit(recordFor('d', 1)).ok).toBe(true);
    expect(history.commit(recordFor('e', 2)).ok).toBe(true);
    expect(history.rows().map((row) => row.toolId)).toEqual([
      'EditTools.moveFace',
      'EditTools.moveFace',
    ]);

    const emptyRegistryHistory = new DirectEditHistory({
      initialRefs: [bodyRef(), faceRef()],
    });
    expect(emptyRegistryHistory.commit(recordFor('f', 1)).code).toBe(
      'direct-edit/unknown-tool-id',
    );
  });

  it('rejects the removed LubanRpcInterface edit channels and arbitrary IPC', () => {
    for (const [index, channel] of FORBIDDEN_LEGACY_EDIT_CHANNELS.entries()) {
      const record = recordFor(`legacy-${index}`, 1, { channel });
      const result = validate(record);
      expect(result.code).toBe('direct-edit/legacy-channel');
      expect(result.diagnostics[0].details?.forbiddenChannels).toEqual([
        ...FORBIDDEN_LEGACY_EDIT_CHANNELS,
      ]);
    }

    expect(
      validate(recordFor('rpc-channel', 1, { channel: 'CustomRpcInterface.edit' })).code,
    ).toBe('direct-edit/channel-bypass');
    expect(
      validate(recordFor('wrong-ipc', 1, { ipc: 'customManipulationIpc' })).code,
    ).toBe('direct-edit/ipc-bypass');
    expect(
      validate(recordFor('kernel-ipc', 1, { ipc: 'SolidKernel.apply' })).code,
    ).toBe('direct-edit/kernel-call');
  });

  it('rejects arbitrary RPC and kernel invocations without any direct call', () => {
    const kernelInvocation = recordFor('kernel-invocation', 1, {
      invocations: [{ kind: 'kernel', name: 'SolidKernel.apply' }],
    });
    expect(validate(kernelInvocation).code).toBe('direct-edit/kernel-call');

    const rpcInvocation = recordFor('rpc-invocation', 1, {
      invocations: [{ kind: 'rpc', name: 'LubanRpcInterface.callEditMethod' }],
    });
    expect(validate(rpcInvocation).code).toBe('direct-edit/arbitrary-rpc');

    const unknownInvocation = recordFor('unknown-invocation', 1, {
      invocations: [{ kind: 'direct', name: 'basicManipulationIpc' }],
    });
    expect(validate(unknownInvocation).code).toBe('direct-edit/invalid-invocation');

    const kernelField = { ...recordFor('kernel-field', 1), kernelCall: { name: 'SolidKernel.apply' } };
    expect(validate(kernelField).code).toBe('direct-edit/kernel-call');

    const rpcField = { ...recordFor('rpc-field', 1), rpcCall: { name: 'LubanRpcInterface.callEditMethod' } };
    expect(validate(rpcField).code).toBe('direct-edit/arbitrary-rpc');

    const kernelChannel = recordFor('kernel-channel', 1, { channel: 'SolidKernel.apply' });
    expect(validate(kernelChannel).code).toBe('direct-edit/kernel-call');
  });

  it('requires the standard transaction, actor-derived receipt and one-item undo group', () => {
    const missingTransaction = recordFor('a', 1);
    delete missingTransaction.transaction;
    expect(validate(missingTransaction).code).toBe('direct-edit/missing-transaction');

    const wrongTransaction = recordFor('b', 1, {
      transaction: { kind: 'BriefcaseTxns.saveChanges', txnId: '', undoGroupId: 'group-b' },
    });
    expect(validate(wrongTransaction).code).toBe('direct-edit/invalid-transaction');

    const systemActor = recordFor('c', 1, {
      actor: { actorId: 'system', actorKind: 'system' },
      receipt: { ...(recordFor('c', 1).receipt as Record<string, unknown>), actor: 'system' },
    });
    expect(validate(systemActor).code).toBe('direct-edit/system-actor');

    const receiptMismatch = cloneRecord(recordFor('d', 1));
    (receiptMismatch.receipt as Record<string, unknown>).actor = 'user-2';
    expect(validate(receiptMismatch).code).toBe('direct-edit/actor-receipt-mismatch');

    const notCommitted = cloneRecord(recordFor('e', 1));
    (notCommitted.receipt as Record<string, unknown>).status = 'failed';
    expect(validate(notCommitted).code).toBe('direct-edit/invalid-receipt');

    const twoUndoItems = cloneRecord(recordFor('f', 1));
    (twoUndoItems.undo as Record<string, unknown>).itemCount = 2;
    expect(validate(twoUndoItems).code).toBe('direct-edit/invalid-undo-group');

    const twoRows = cloneRecord(recordFor('g', 1));
    (twoRows.undo as Record<string, unknown>).rowIds = ['row-g', 'row-extra'];
    const groupResult = validate(twoRows);
    expect(groupResult.code).toBe('direct-edit/invalid-undo-group');
    expect(groupResult.diagnostics[0].message).toContain('exactly the committed direct-edit row');

    const irreversible = cloneRecord(recordFor('h', 1));
    (irreversible.undo as Record<string, unknown>).reversible = false;
    expect(validate(irreversible).code).toBe('direct-edit/invalid-undo-group');

    const crossGroup = cloneRecord(recordFor('i', 1));
    (crossGroup.transaction as Record<string, unknown>).undoGroupId = 'group-elsewhere';
    expect(validate(crossGroup).code).toBe('direct-edit/invalid-undo-group');
  });

  it('requires a confirmed preview -> confirm -> commit HITL for destructive edits', () => {
    expect(isDestructiveDirectEditKind('deleteFace')).toBe(true);
    expect(isDestructiveDirectEditKind('replaceFace')).toBe(true);
    expect(isDestructiveDirectEditKind('moveFace')).toBe(false);

    expect(validate(deleteFaceRecord()).code).toBe('direct-edit/hitl-required');

    const pending = deleteFaceRecord({
      hitl: { ...HITL_CONFIRMED, status: 'pending' },
    });
    expect(validate(pending).code).toBe('direct-edit/hitl-invalid');

    const confirmed = deleteFaceRecord({ hitl: HITL_CONFIRMED });
    const record = expectValid(confirmed);
    expect(record.hitl?.status).toBe('confirmed');
    expect(record.hitl?.recordedInAudit).toBe(true);

    expect(validate(recordFor('non-destructive', 1)).ok).toBe(true);
    expect(validate(deleteFaceRecord(), { requireHitlForDestructive: false }).ok).toBe(true);

    const history = makeHistory();
    const blocked = history.commit(deleteFaceRecord());
    expect(blocked.code).toBe('direct-edit/hitl-required');
    expect(blocked.writes).toBe(0);
    expect(history.rows()).toHaveLength(0);
    expect(history.undoDepth).toBe(0);

    const accepted = history.commit(deleteFaceRecord({ hitl: HITL_CONFIRMED }));
    expect(accepted.ok).toBe(true);
    expect(accepted.record?.hitl?.confirmationId).toBe('confirmation-1');
  });
});

// =============================================================================
// In-memory direct-edit history and undo
// =============================================================================

describe('direct edit history', () => {
  it('commits one action as exactly one undo group and undoes it atomically', () => {
    const history = makeHistory();

    const first = history.commit(recordFor('a', 1));
    expect(first.ok).toBe(true);
    expect(first.writes).toBe(1);
    expect(first.historyPosition).toBe(1);
    expect(first.undoGroup?.itemCount).toBe(1);
    expect(first.undoGroup?.rowIds).toEqual(['row-a']);
    expect(first.undoGroup?.txnIds).toEqual(['txn-a']);
    expect(history.undoDepth).toBe(1);
    expect(history.undoGroups()).toHaveLength(1);

    const second = history.commit(recordFor('b', 2));
    expect(second.ok).toBe(true);
    expect(second.historyPosition).toBe(2);
    expect(history.undoDepth).toBe(2);
    expect(history.rows().map((row) => row.historyPosition)).toEqual([1, 2]);

    const undo = history.undoLast();
    expect(undo.ok).toBe(true);
    expect(undo.undoneRowId).toBe('row-b');
    expect(undo.undoneGroupId).toBe('group-b');
    expect(undo.undoDepth).toBe(1);
    expect(history.rows().map((row) => row.rowId)).toEqual(['row-a']);

    expect(history.undoLast().ok).toBe(true);
    expect(history.rows()).toHaveLength(0);
    expect(history.undoDepth).toBe(0);
    expect(history.undoLast().code).toBe('direct-edit/nothing-to-undo');
  });

  it('rejects a second direct-edit row in an existing undo group', () => {
    const history = makeHistory();
    expect(history.commit(recordFor('a', 1)).ok).toBe(true);
    const rowsBefore = history.rows();
    const revisionBefore = history.revision;

    const duplicateGroup = cloneRecord(recordFor('a', 1));
    duplicateGroup.rowId = 'row-copy';
    duplicateGroup.featureId = 'feat-copy';
    (duplicateGroup.undo as Record<string, unknown>).rowIds = ['row-copy'];
    (duplicateGroup.receipt as Record<string, unknown>).opId = 'op-copy';

    const result = history.commit(duplicateGroup);
    expect(result.ok).toBe(false);
    expect(result.code).toBe('direct-edit/duplicate-undo-group');
    expect(result.writes).toBe(0);
    expect(history.rows()).toEqual(rowsBefore);
    expect(history.revision).toBe(revisionBefore);
    expect(history.undoDepth).toBe(1);
  });

  it('applies provenance and output revision, then restores them on undo', () => {
    const body = bodyRef('lbid_body_p');
    const oldFace = faceRef('lbid_body_p', 'lbid_face_old');
    const newFace = faceRef('lbid_body_p', 'lbid_face_new');

    const record = recordFor('p', 1, {
      sourceRefs: [oldFace],
      targetRefs: [body, newFace],
      provenance: {
        created: [newFace],
        modified: [body],
        consumed: [oldFace],
        outputRevision: 'feat-p:body:rev4',
      },
    });
    const validation = validate(record);
    expect(validation.ok).toBe(true);
    const digest = directEditResultDigest(validation.record);
    expect(digest.startsWith('direct-edit-result/v1:')).toBe(true);

    const history = new DirectEditHistory({
      knownToolIds: KNOWN_TOOL_IDS,
      initialRefs: [body, oldFace],
    });
    const commit = history.commit(record);
    expect(commit.ok).toBe(true);
    expect(commit.resultDigest).toBe(digest);
    expect(commit.record?.provenance.outputRevision).toBe('feat-p:body:rev4');
    expect(history.entityState(body)).toBe('active');
    expect(history.entityState(oldFace)).toBe('consumed');
    expect(history.entityState(newFace)).toBe('active');

    // The result digest is independent of history position (not an identity).
    const moved = recordFor('p', 2, {
      sourceRefs: [oldFace],
      targetRefs: [body, newFace],
      provenance: {
        created: [newFace],
        modified: [body],
        consumed: [oldFace],
        outputRevision: 'feat-p:body:rev4',
      },
    });
    const movedRecord = expectValid(moved);
    expect(directEditResultDigest(movedRecord)).toBe(digest);

    const changed = recordFor('p', 1, {
      sourceRefs: [oldFace],
      targetRefs: [body, newFace],
      provenance: {
        created: [newFace],
        modified: [body],
        consumed: [oldFace],
        outputRevision: 'feat-p:body:rev5',
      },
    });
    expect(directEditResultDigest(expectValid(changed))).not.toBe(digest);

    const undo = history.undoLast();
    expect(undo.ok).toBe(true);
    expect(history.entityState(body)).toBe('active');
    expect(history.entityState(oldFace)).toBe('active');
    expect(history.entityState(newFace)).toBeNull();
  });

  it('rejects provenance against inactive or already-created entities', () => {
    const missingFace = faceRef('lbid_body_missing', 'lbid_face_missing');
    const missingHistory = new DirectEditHistory({
      knownToolIds: KNOWN_TOOL_IDS,
      initialRefs: [bodyRef()],
    });
    const missing = missingHistory.commit(
      recordFor('m', 1, {
        provenance: {
          created: [],
          modified: [missingFace],
          consumed: [],
          outputRevision: 'feat-m:body:rev2',
        },
      }),
    );
    expect(missing.code).toBe('direct-edit/entity-conflict');
    expect(missing.writes).toBe(0);
    expect(missingHistory.rows()).toHaveLength(0);

    const existingNewFace = faceRef('lbid_body_created', 'lbid_face_created');
    const createdHistory = new DirectEditHistory({
      knownToolIds: KNOWN_TOOL_IDS,
      initialRefs: [bodyRef('lbid_body_created'), existingNewFace],
    });
    const created = createdHistory.commit(
      recordFor('c', 1, {
        provenance: {
          created: [existingNewFace],
          modified: [bodyRef('lbid_body_created')],
          consumed: [],
          outputRevision: 'feat-c:body:rev2',
        },
      }),
    );
    expect(created.code).toBe('direct-edit/entity-conflict');
    expect(createdHistory.rows()).toHaveLength(0);
  });
});

// =============================================================================
// Composition with the ordered feature history
// =============================================================================

describe('ordered feature-history composition', () => {
  it('composes a direct-edit row with parametric feature history', () => {
    const directInterface = 'Test/direct';
    const record = recordFor('comp', 2, {
      interfaceId: directInterface,
      queries: { profile: selectionInput('feat-comp') },
    });
    const validated = expectValid(record);
    const directRow = toFeatureHistoryRow(validated, { name: 'Move Face (direct)' });

    expect(directRow.kind).toBe('direct-edit');
    expect(directRow.directEdit).toEqual({
      editKind: 'moveFace',
      channel: DIRECT_EDIT_CHANNEL,
      ipc: 'basicManipulationIpc',
    });
    expect(directRow.instance.featureId).toBe('feat-comp');
    expect(directRow.instance.interfaceId).toBe(directInterface);

    const model = new OrderedHistoryModel({
      definitions: [makeDefinition('Test/feature'), makeDefinition(directInterface)],
      rows: [featureRow('a', 'feat-a', 'Test/feature'), directRow],
    });

    const validation = model.validate();
    expect(validation.ok).toBe(true);
    expect(validation.order).toEqual(['a', 'row-comp']);
    expect(model.historyPositionOf('row-comp')).toBe(2);

    const row = model.row('row-comp');
    expect(row?.kind).toBe('direct-edit');
    expect(row?.directEdit?.editKind).toBe('moveFace');
    expect(row?.directEdit?.channel).toBe(DIRECT_EDIT_CHANNEL);
    expect(row?.directEdit?.ipc).toBe('basicManipulationIpc');
    expect(row?.instance.historyPosition).toBe(2);

    const closure = model.computeDirtyClosure({ rowIds: ['a'] });
    expect(closure.ok).toBe(true);
    expect(closure.changed).toEqual(['a']);
    expect(closure.unaffected).toEqual(['row-comp']);
    expect(closure.cacheReads).toEqual([]);
  });
});

describe('clone safety for prototype-named keys', () => {
  it('keeps an own __proto__ params key instead of mutating the clone prototype', () => {
    const parsed = expectValid(recordFor('proto', 1, {
      params: JSON.parse('{"__proto__":{"polluted":true},"offset":2}') as Record<string, unknown>,
    }));

    expect(Object.prototype.hasOwnProperty.call(parsed.params, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(parsed.params)).toBe(Object.prototype);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});
