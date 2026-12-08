/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

/** @packageDocumentation
 * @module iModels
 */

import type { IModelDb } from "../IModelDb";

/**
 * A commit boundary that a host can observe and veto before any native save,
 * class-view write, delete, or cache clear.
 *
 * The set is deliberately narrow: it names the core funnels that actually
 * persist (or close over) an iModel. It is not a general-purpose write hook,
 * and it does not replace the editor/FeatureService gates.
 * @internal
 */
export type IModelCommitOperation =
  | "editTxn.saveChanges"
  | "editTxn.onClose"
  | "imodelDb.closeIModel"
  | "standalone.beforeClose"
  | "snapshot.beforeClose"
  | "imodelDb.performCheckpoint"
  | "internal.schemaSync";

/**
 * Context supplied to an [[IModelCommitGuard]] immediately before a core
 * commit funnel performs any native work.
 *
 * `internal` is true only while the synchronous
 * [[withInternalIModelCommit]] scope is active. A host may allowlist the
 * `internal.schemaSync` operation for core maintenance, but must not treat
 * `internal` as a general external-apply bypass.
 * @internal
 */
export interface IModelCommitContext {
  readonly iModel: IModelDb;
  readonly iModelKey: string;
  readonly operation: IModelCommitOperation;
  readonly description?: string;
  readonly internal: boolean;
}

/**
 * Synchronous host hook invoked by core immediately before a commit funnel
 * writes. Throwing from `beforeCommit` must leave the transaction active and
 * any unsaved work untouched.
 * @internal
 */
export interface IModelCommitGuard {
  beforeCommit(context: IModelCommitContext): void;
}

/**
 * A core read surface that can run under a host read barrier.
 *
 * The callback/reader variants cover the existing synchronous ECSql and SQL
 * APIs plus the asynchronous query-executor batches. `rpc.*` covers the two
 * central concurrent-query RPC entries. Prepared statements and individual
 * `step()` calls are intentionally not included in this slice.
 * @internal
 */
export type IModelReadOperation =
  | "ecsql.withPreparedStatement"
  | "ecsql.withStatement"
  | "ecsql.withQueryReader"
  | "ecsql.createQueryReader"
  | "sql.withPreparedSqliteStatement"
  | "sql.withSqliteStatement"
  | "elements.tryGetElementProps"
  | "elements.queryElementIdByCode"
  | "models.tryGetModelProps"
  | "rpc.queryRows"
  | "rpc.queryBlob";

/** Context supplied to an [[IModelReadBarrier]]. @internal */
export interface IModelReadContext {
  readonly iModel: IModelDb;
  readonly iModelKey: string;
  readonly operation: IModelReadOperation;
}

/**
 * Host barrier around a core read surface. `runRead` must execute `fn` only
 * when the host policy allows the read; a denial must be thrown, not converted
 * into a default value. The return value and rejections of `fn` must be passed
 * through unchanged.
 * @internal
 */
export interface IModelReadBarrier {
  runRead<T>(context: IModelReadContext, fn: () => T): T | Promise<T>;
}

let commitGuard: IModelCommitGuard | undefined;
let readBarrier: IModelReadBarrier | undefined;
let internalCommitDepth = 0;

/** Install (or clear, with `undefined`) the process-wide commit guard. @internal */
export function setIModelCommitGuard(guard: IModelCommitGuard | undefined): void {
  commitGuard = guard;
}

/** The currently installed commit guard, if any. @internal */
export function getIModelCommitGuard(): IModelCommitGuard | undefined {
  return commitGuard;
}

/** Install (or clear, with `undefined`) the process-wide read barrier. @internal */
export function setIModelReadBarrier(barrier: IModelReadBarrier | undefined): void {
  readBarrier = barrier;
}

/** The currently installed read barrier, if any. @internal */
export function getIModelReadBarrier(): IModelReadBarrier | undefined {
  return readBarrier;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (typeof value === "object" || typeof value === "function")
    && value !== null
    && typeof (value as { then?: unknown }).then === "function";
}

/**
 * Mark the synchronous callback as core-internal maintenance. Saves performed
 * by the callback report `internal.schemaSync` with `internal === true`.
 *
 * The callback must be synchronous: a returned thenable would leave the scope
 * depth correct but would run commits after the flag has been cleared, so it
 * is rejected instead of being silently mis-scoped. The scope is nested and
 * restored on both success and throw.
 * @internal
 */
export function withInternalIModelCommit<T>(fn: () => T): T {
  ++internalCommitDepth;
  try {
    const result = fn();
    if (isThenable(result))
      throw new Error("withInternalIModelCommit callback must be synchronous and must not return a thenable");
    return result;
  } finally {
    --internalCommitDepth;
  }
}

/**
 * Invoke the installed commit guard immediately before a core commit funnel
 * performs native work. Inert when no host guard is installed.
 *
 * Inside [[withInternalIModelCommit]], the reported operation is
 * `internal.schemaSync` and `internal` is true. Outside that scope the supplied
 * operation is reported and `internal` is false. Guard errors are propagated
 * unchanged; this function never wraps or catches them.
 * @internal
 */
export function assertIModelCommitAllowed(
  iModel: IModelDb,
  operation: IModelCommitOperation,
  description?: string,
): void {
  const guard = commitGuard;
  if (undefined === guard)
    return;

  const internal = internalCommitDepth > 0;
  guard.beforeCommit({
    iModel,
    iModelKey: iModel.key,
    operation: internal ? "internal.schemaSync" : operation,
    ...(description === undefined ? {} : { description }),
    internal,
  });
}

/**
 * Run a core read surface under the installed barrier. Inert when no barrier is
 * installed. The overloads preserve the synchronous or asynchronous return type
 * of `fn`. Barrier and callback errors are propagated unchanged.
 * @internal
 */
export function runIModelRead<T>(iModel: IModelDb, operation: IModelReadOperation, fn: () => T): T;
/** @internal */
export function runIModelRead<T>(iModel: IModelDb, operation: IModelReadOperation, fn: () => Promise<T>): Promise<T>;
export function runIModelRead<T>(
  iModel: IModelDb,
  operation: IModelReadOperation,
  fn: () => T | Promise<T>,
): T | Promise<T> {
  const barrier = readBarrier;
  if (undefined === barrier)
    return fn();

  // The implementation accepts a callback returning the synchronous or the
  // asynchronous form; selecting T makes the declared union return type exact.
  return barrier.runRead<T>({ iModel, iModelKey: iModel.key, operation }, fn as () => T);
}
