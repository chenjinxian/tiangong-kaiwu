/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* N9 R4 editor unit test: the guarded EditCommand transaction.
*
* The editor package must offer every persistence path of a command's EditTxn
* (`saveChanges`, `endEdits` -> `end("save")`, `onClose`) to the host commit
* guard synchronously before the native save, while leaving abandon paths and
* the base abandon-only `requestFinish` untouched. A synthetic native db keeps
* this a unit test: no StandaloneDb, no host startup.
*--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import type { EditTxn, IModelDb } from '@itwin/core-backend';
import { EditCommand, EditCommandAdmin, EditorAppHandler } from '../src/EditCommand';

// Internal core-backend symbols are stable `Symbol.for` keys; reconstructing
// them keeps the test independent of package-internal import paths.
const activeTxnSymbol = Symbol.for('activeTxn_core-backend_INTERNAL_ONLY_DO_NOT_USE');
const nativeDbSymbol = Symbol.for('nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE');

interface NativeDbState {
  pending: boolean;
}

interface NativeDb {
  saveChanges(args: string): number;
  hasUnsavedChanges(): boolean;
  abandonChanges(): void;
}

interface FakeIModel {
  key: string;
  openMode: number;
  isReadonly: boolean;
  isBriefcaseDb(): boolean;
  clearCaches(): void;
  [activeTxnSymbol]: unknown;
  [nativeDbSymbol]: NativeDb;
}

/** Native db double: records save/abandon order into `events`. */
function makeFakeDb(events: string[]): { db: FakeIModel; state: NativeDbState } {
  const state: NativeDbState = { pending: false };
  const db: FakeIModel = {
    key: 'fake-imodel',
    openMode: 0, // OpenMode.ReadWrite
    isReadonly: false,
    isBriefcaseDb: () => false,
    clearCaches: () => undefined,
    [activeTxnSymbol]: undefined,
    [nativeDbSymbol]: {
      saveChanges: () => {
        events.push('native-save');
        state.pending = false;
        return 0; // DbResult.BE_SQLITE_OK
      },
      hasUnsavedChanges: () => state.pending,
      abandonChanges: () => {
        events.push('native-abandon');
        state.pending = false;
      },
    },
  };
  return { db, state };
}

class TestCommand extends EditCommand {
  public static override commandId = 'TestGuardedCommand';
  public beginForTest(): void { this.beginEditing(); }
  public get txnForTest(): EditTxn { return this.txn; }
}

class SavingCommand extends EditCommand {
  public static override commandId = 'TestGuardedSavingCommand';
  public finishCalls = 0;
  public override async requestFinish(): Promise<'done'> {
    this.finishCalls += 1;
    await this.abandonEdits();
    return 'done';
  }
}

describe('EditCommand guarded transaction (N9 R4)', () => {
  it('calls the commit guard before every save; abandon never calls it', async () => {
    EditCommandAdmin.resetForTest();
    const events: string[] = [];
    const { db, state } = makeFakeDb(events);
    EditCommandAdmin.setCommitGuard({
      beforeCommit(context) {
        events.push(`guard:${context.commandId}:${context.iModelKey}`);
      },
    });
    const cmd = new TestCommand(db as unknown as IModelDb);

    // saveChanges: guard, then native save.
    cmd.beginForTest();
    await cmd.saveChanges('unit save');
    expect(events).toEqual(['guard:TestGuardedCommand:fake-imodel', 'native-save']);

    // endEdits -> EditTxn.end("save") -> the same guarded saveChanges.
    events.length = 0;
    state.pending = true;
    await cmd.endEdits('unit end');
    expect(events).toEqual(['guard:TestGuardedCommand:fake-imodel', 'native-save']);
    expect(cmd.isTxnActive).toBe(false);

    // onClose: the implicit save is guarded too.
    events.length = 0;
    cmd.beginForTest();
    state.pending = true;
    cmd.txnForTest.onClose();
    expect(events).toEqual(['guard:TestGuardedCommand:fake-imodel', 'native-save']);

    // Abandon paths bypass the guard and never save.
    events.length = 0;
    cmd.beginForTest();
    await cmd.abandonEdits();
    expect(events).toEqual(['native-abandon']);
    expect(events.some((entry) => entry.startsWith('guard:'))).toBe(false);
    expect(cmd.isTxnActive).toBe(false);
  });

  it('a throwing commit guard prevents the native save and preserves the active txn', async () => {
    EditCommandAdmin.resetForTest();
    const events: string[] = [];
    const { db, state } = makeFakeDb(events);
    EditCommandAdmin.setCommitGuard({
      beforeCommit() { throw new Error('commit denied'); },
    });
    const cmd = new TestCommand(db as unknown as IModelDb);
    cmd.beginForTest();
    state.pending = true;

    await expect(cmd.saveChanges('denied')).rejects.toThrow('commit denied');
    expect(events).toEqual([]); // zero native save
    expect(cmd.isTxnActive).toBe(true); // txn and pending edits preserved

    await expect(cmd.endEdits('denied')).rejects.toThrow('commit denied');
    expect(events).toEqual([]);
    expect(cmd.isTxnActive).toBe(true);

    // Removal restores the historical semantics unchanged.
    EditCommandAdmin.setCommitGuard(undefined);
    await cmd.endEdits('allowed');
    expect(events).toEqual(['native-save']);
    expect(cmd.isTxnActive).toBe(false);
  });

  it('finish guard runs only for an overridden requestFinish; base abandon finish stays allowed', async () => {
    EditCommandAdmin.resetForTest();
    const finishContexts: string[] = [];
    EditCommandAdmin.setFinishGuard({
      beforeFinish(context) { finishContexts.push(context.commandId); },
    });

    const { db: baseDb } = makeFakeDb([]);
    const base = new TestCommand(baseDb as unknown as IModelDb);
    await EditCommandAdmin.runCommandFor('owner-base', base as unknown as EditCommand);
    base.beginForTest();
    await EditCommandAdmin.finishCommandFor('owner-base');
    expect(finishContexts).toEqual([]); // base requestFinish is abandon-only
    expect(base.isTxnActive).toBe(false);
    expect(EditCommandAdmin.activeCommandFor('owner-base')).toBeUndefined();

    // Saving override: guard denial preserves the active command and never
    // invokes requestFinish.
    const { db: savingDb } = makeFakeDb([]);
    const saving = new SavingCommand(savingDb as unknown as IModelDb);
    await EditCommandAdmin.runCommandFor('owner-saving', saving as unknown as EditCommand);
    EditCommandAdmin.setFinishGuard({
      beforeFinish() { throw new Error('finish denied'); },
    });
    await expect(EditCommandAdmin.finishCommandFor('owner-saving')).rejects.toThrow('finish denied');
    expect(saving.finishCalls).toBe(0);
    expect(EditCommandAdmin.activeCommandFor('owner-saving')).toBe(saving);

    // Removal lets the same finish path proceed.
    EditCommandAdmin.setFinishGuard(undefined);
    await EditCommandAdmin.finishCommandFor('owner-saving');
    expect(saving.finishCalls).toBe(1);
    expect(EditCommandAdmin.activeCommandFor('owner-saving')).toBeUndefined();

    // `requestFinish` dispatched through the editor IPC wrapper is guarded too
    // (it skips finishCommandFor).
    const { db: ipcDb } = makeFakeDb([]);
    const ipcCmd = new SavingCommand(ipcDb as unknown as IModelDb);
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, ipcCmd as unknown as EditCommand);
    EditCommandAdmin.setFinishGuard({
      beforeFinish() { throw new Error('ipc finish denied'); },
    });
    await expect(new EditorAppHandler().callMethod('requestFinish')).rejects.toThrow('ipc finish denied');
    expect(ipcCmd.finishCalls).toBe(0);
    expect(EditCommandAdmin.activeCommandFor(EditCommandAdmin.defaultOwnerKey)).toBe(ipcCmd);
    EditCommandAdmin.setFinishGuard(undefined);
    await EditCommandAdmin.finishCommandFor(EditCommandAdmin.defaultOwnerKey);
    expect(ipcCmd.finishCalls).toBe(1);
  });
});
