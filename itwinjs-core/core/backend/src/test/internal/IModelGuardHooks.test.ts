/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { expect, use } from "chai";
import * as chaiAsPromised from "chai-as-promised";
import * as sinon from "sinon";
import { ConcurrentQuery } from "../../ConcurrentQuery";
import type { IModelDb } from "../../IModelDb";
import { _nativeDb } from "../../internal/Symbols";
import { IModelReadRpcImpl } from "../../rpc-impl/IModelReadRpcImpl";
import { RpcBriefcaseUtility } from "../../rpc-impl/RpcBriefcaseUtility";
import { RpcTrace } from "../../rpc/tracing";
import {
  assertIModelCommitAllowed,
  getIModelCommitGuard,
  getIModelReadBarrier,
  runIModelRead,
  setIModelCommitGuard,
  setIModelReadBarrier,
  withInternalIModelCommit,
  type IModelCommitContext,
  type IModelCommitOperation,
  type IModelReadContext,
  type IModelReadOperation,
} from "../../internal/IModelGuardHooks";

use(chaiAsPromised);

const fakeIModel = { key: "guard-hooks-test-db" } as unknown as IModelDb;

function commitContexts(): IModelCommitContext[] {
  const contexts: IModelCommitContext[] = [];
  setIModelCommitGuard({ beforeCommit: (context) => contexts.push(context) });
  return contexts;
}

function readContexts(): IModelReadContext[] {
  const contexts: IModelReadContext[] = [];
  setIModelReadBarrier({
    runRead: (context, fn) => {
      contexts.push(context);
      return fn();
    },
  });
  return contexts;
}

describe("IModelGuardHooks", () => {
  afterEach(() => {
    setIModelCommitGuard(undefined);
    setIModelReadBarrier(undefined);
    sinon.restore();
  });

  describe("commit guard", () => {
    it("is inert when no guard is installed", () => {
      expect(getIModelCommitGuard()).to.be.undefined;
      expect(() => assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges")).not.to.throw();
    });

    it("reports the operation, description, key and iModel", () => {
      const contexts = commitContexts();
      assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges", "save description");

      expect(contexts).to.have.lengthOf(1);
      expect(contexts[0]).to.deep.include({
        iModel: fakeIModel,
        iModelKey: fakeIModel.key,
        operation: "editTxn.saveChanges",
        description: "save description",
        internal: false,
      });
    });

    it("reports internal.schemaSync only inside withInternalIModelCommit", () => {
      const contexts = commitContexts();

      const result = withInternalIModelCommit(() => {
        assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges", "schema sync save");
        return 7;
      });

      expect(result).to.equal(7);
      expect(contexts).to.have.lengthOf(1);
      expect(contexts[0]).to.deep.include({
        operation: "internal.schemaSync",
        description: "schema sync save",
        internal: true,
      });

      assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges");
      expect(contexts[1]).to.deep.include({ operation: "editTxn.saveChanges", internal: false });
    });

    it("restores the scope after a throw and rejects a thenable leak", () => {
      const contexts = commitContexts();

      expect(() => withInternalIModelCommit(() => {
        throw new Error("scope failure");
      })).to.throw("scope failure");
      assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges");
      expect(contexts[0]).to.deep.include({ operation: "editTxn.saveChanges", internal: false });

      expect(() => withInternalIModelCommit(() => Promise.resolve(1)))
        .to.throw(/must be synchronous/);
      assertIModelCommitAllowed(fakeIModel, "editTxn.saveChanges");
      expect(contexts[1]).to.deep.include({ operation: "editTxn.saveChanges", internal: false });
    });

    it("does not catch or wrap guard errors", () => {
      const sentinel = new Error("guard denied");
      setIModelCommitGuard({ beforeCommit: () => { throw sentinel; } });

      expect(() => assertIModelCommitAllowed(fakeIModel, "imodelDb.performCheckpoint")).to.throw(sentinel);
    });

    it("forwards every declared commit operation", () => {
      const contexts = commitContexts();
      const operations: IModelCommitOperation[] = [
        "editTxn.saveChanges",
        "editTxn.onClose",
        "imodelDb.closeIModel",
        "standalone.beforeClose",
        "snapshot.beforeClose",
        "imodelDb.performCheckpoint",
      ];
      for (const operation of operations)
        assertIModelCommitAllowed(fakeIModel, operation);

      expect(contexts.map((context) => context.operation)).to.deep.equal(operations);
    });
  });

  describe("read barrier", () => {
    it("is inert when no barrier is installed", () => {
      expect(getIModelReadBarrier()).to.be.undefined;
      expect(runIModelRead(fakeIModel, "ecsql.withPreparedStatement", () => 42)).to.equal(42);
    });

    it("reports the operation and preserves the synchronous return value", () => {
      const contexts = readContexts();
      const result = runIModelRead(fakeIModel, "models.tryGetModelProps", () => "props");

      expect(result).to.equal("props");
      expect(contexts).to.have.lengthOf(1);
      expect(contexts[0]).to.deep.include({
        iModel: fakeIModel,
        iModelKey: fakeIModel.key,
        operation: "models.tryGetModelProps",
      });
    });

    it("preserves asynchronous results", async () => {
      const contexts = readContexts();
      const result = await runIModelRead(fakeIModel, "ecsql.createQueryReader", async () => "rows");

      expect(result).to.equal("rows");
      expect(contexts[0]).to.deep.include({ operation: "ecsql.createQueryReader" });
    });

    it("does not catch or wrap barrier denials (sync and async)", async () => {
      const sentinel = new Error("read denied");
      setIModelReadBarrier({ runRead: () => { throw sentinel; } });

      expect(() => runIModelRead(fakeIModel, "elements.tryGetElementProps", () => undefined)).to.throw(sentinel);
      // The denial is synchronous even for an async callback; a caller that
      // awaits the operation observes the same error as a rejection.
      await expect((async () => runIModelRead(fakeIModel, "ecsql.createQueryReader", async () => []))())
        .to.be.rejectedWith(sentinel);
    });

    it("does not catch or wrap callback errors", () => {
      readContexts();
      const sentinel = new Error("callback failed");
      expect(() => runIModelRead(fakeIModel, "sql.withSqliteStatement", () => { throw sentinel; })).to.throw(sentinel);
    });

    it("forwards every declared read operation", () => {
      const contexts = readContexts();
      const operations: IModelReadOperation[] = [
        "ecsql.withPreparedStatement",
        "ecsql.withStatement",
        "ecsql.withQueryReader",
        "ecsql.createQueryReader",
        "sql.withPreparedSqliteStatement",
        "sql.withSqliteStatement",
        "elements.tryGetElementProps",
        "elements.queryElementIdByCode",
        "models.tryGetModelProps",
        "rpc.queryRows",
        "rpc.queryBlob",
      ];
      for (const operation of operations) {
        const value = runIModelRead(fakeIModel, operation, () => operation);
        expect(value).to.equal(operation);
      }
      expect(contexts.map((context) => context.operation)).to.deep.equal(operations);
    });
  });

  describe("IModelReadRpcImpl read seams", () => {
    it("wraps queryRows and queryBlob", async () => {
      const fake = { key: "rpc-guard-test", isReadonly: false, [_nativeDb]: {} } as unknown as IModelDb;
      const find = sinon.stub(RpcBriefcaseUtility, "findOpenIModel").resolves(fake);
      const query = sinon.stub(ConcurrentQuery, "executeQueryRequest").resolves({} as any);
      const blob = sinon.stub(ConcurrentQuery, "executeBlobRequest").resolves({} as any);
      const seen: string[] = [];
      setIModelReadBarrier({
        runRead: (context, fn) => {
          seen.push(context.operation);
          return fn();
        },
      });

      const impl = Object.create(IModelReadRpcImpl.prototype) as IModelReadRpcImpl;
      await RpcTrace.run({ accessToken: "" } as any, async () => {
        await impl.queryRows({ key: "rpc-guard-test" } as any, { kind: 0 } as any);
        await impl.queryBlob({ key: "rpc-guard-test" } as any, { kind: 0 } as any);
      });

      expect(seen).to.deep.equal(["rpc.queryRows", "rpc.queryBlob"]);
      sinon.assert.calledTwice(find); // one lookup per RPC entry
      sinon.assert.calledOnce(query);
      sinon.assert.calledOnce(blob);
    });
  });
});
