/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { OpenMode } from "@itwin/core-bentley";
import { IModel, SubjectProps } from "@itwin/core-common";
import { expect, use } from "chai";
import * as chaiAsPromised from "chai-as-promised";
import {
  _nativeDb,
  EditTxn,
  IModelJsFs,
  SnapshotDb,
  StandaloneDb,
  setIModelCommitGuard,
  setIModelReadBarrier,
  withInternalIModelCommit,
  type IModelCommitContext,
  type IModelReadContext,
} from "../../core-backend";
import { IModelTestUtils } from "../IModelTestUtils";

use(chaiAsPromised);

const PENDING = "IModelGuardHooks-PENDING";

interface Fixture {
  readonly db: StandaloneDb;
  readonly file: string;
}

const fixtures: Fixture[] = [];

function newStandalone(prefix: string): Fixture {
  const file = IModelTestUtils.prepareOutputFile("IModelGuardHooks", `${prefix}.bim`);
  const db = StandaloneDb.createEmpty(file, {
    rootSubject: { name: prefix },
    enableTransactions: true,
  });
  const fixture = { db, file };
  fixtures.push(fixture);
  return fixture;
}

function pendingEdit(db: StandaloneDb, label = PENDING): EditTxn {
  const txn = new EditTxn(db, "IModelGuardHooks pending edit");
  txn.start();
  txn.updateElement<SubjectProps>({ id: IModel.rootSubjectId, description: label });
  expect(db[_nativeDb].hasUnsavedChanges()).to.be.true;
  return txn;
}

function recordCommits(seen: IModelCommitContext[]): void {
  setIModelCommitGuard({ beforeCommit: (context) => seen.push(context) });
}

describe("IModel guard hooks (real StandaloneDb)", () => {
  beforeEach(() => {
    EditTxn.implicitWriteEnforcement = "allow";
  });

  afterEach(() => {
    EditTxn.implicitWriteEnforcement = "allow";
    setIModelCommitGuard(undefined);
    setIModelReadBarrier(undefined);
    for (const { db, file } of fixtures.splice(0)) {
      try {
        if (db.isOpen)
          db.close();
      } catch {
        // best effort: a test may have intentionally left a denial active
      }
      IModelJsFs.removeSync(file);
    }
  });

  describe("commit seams", () => {
    it("reports explicit and implicit EditTxn saves with the save description", () => {
      const { db } = newStandalone("commit-ops");
      const seen: IModelCommitContext[] = [];
      recordCommits(seen);

      const txn = new EditTxn(db, "explicit");
      txn.start();
      txn.saveFileProperty({ namespace: "IModelGuardHooks", name: "explicit" }, "1");
      txn.end("save", { description: "explicit save" });

      // eslint-disable-next-line @typescript-eslint/no-deprecated
      db.saveFileProperty({ namespace: "IModelGuardHooks", name: "implicit" }, "1");
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      db.saveChanges("implicit save");

      expect(seen.map((context) => context.operation)).to.deep.equal([
        "editTxn.saveChanges",
        "editTxn.saveChanges",
      ]);
      expect(seen[0].description).to.equal("explicit save");
      expect(seen[1].description).to.equal("implicit save");
      expect(seen.every((context) => !context.internal)).to.be.true;
    });

    it("denies onClose before the native save, preserves unsaved work, and allows retry", () => {
      const { db, file } = newStandalone("commit-onclose");
      const txn = pendingEdit(db);
      const sentinel = new Error("onClose denied");
      const seen: IModelCommitContext[] = [];
      setIModelCommitGuard({
        beforeCommit: (context) => {
          seen.push(context);
          if (context.operation === "editTxn.onClose")
            throw sentinel;
        },
      });

      expect(() => db.close()).to.throw(sentinel);
      expect(db.isOpen).to.be.true;
      expect(txn.isActive).to.be.true;
      expect(db[_nativeDb].hasUnsavedChanges()).to.be.true;
      expect(seen.map((context) => context.operation)).to.include("editTxn.onClose");

      const allowed: IModelCommitContext[] = [];
      recordCommits(allowed);
      db.close();
      expect(allowed.map((context) => context.operation)).to.include("editTxn.onClose");

      const reopened = StandaloneDb.openFile(file, OpenMode.Readonly);
      try {
        expect(reopened.elements.getRootSubject().description).to.equal(PENDING);
      } finally {
        reopened.close();
      }
    });

    it("denies performCheckpoint before the native save", () => {
      const { db } = newStandalone("commit-checkpoint");
      const txn = pendingEdit(db);
      const sentinel = new Error("checkpoint denied");
      const seen: IModelCommitContext[] = [];
      setIModelCommitGuard({
        beforeCommit: (context) => {
          seen.push(context);
          if (context.operation === "imodelDb.performCheckpoint")
            throw sentinel;
        },
      });

      expect(() => db.performCheckpoint()).to.throw(sentinel);
      expect(db[_nativeDb].hasUnsavedChanges()).to.be.true;
      expect(txn.isActive).to.be.true;
      expect(seen.map((context) => context.operation)).to.include("imodelDb.performCheckpoint");

      const allowed: IModelCommitContext[] = [];
      recordCommits(allowed);
      db.performCheckpoint();
      expect(allowed.map((context) => context.operation)).to.include("imodelDb.performCheckpoint");
      expect(db[_nativeDb].hasUnsavedChanges()).to.be.false;
    });

    it("denies StandaloneDb.beforeClose before pending txns are saved/deleted", () => {
      const { db } = newStandalone("commit-standalone");
      const txn = pendingEdit(db);
      txn.end("save", "commit before close");
      expect(db.txns.hasLocalChanges).to.be.true;

      const sentinel = new Error("standalone close denied");
      const seen: IModelCommitContext[] = [];
      setIModelCommitGuard({
        beforeCommit: (context) => {
          seen.push(context);
          if (context.operation === "standalone.beforeClose")
            throw sentinel;
        },
      });

      expect(() => db.close()).to.throw(sentinel);
      expect(db.isOpen).to.be.true;
      expect(db.txns.hasLocalChanges).to.be.true;
      expect(seen.find((context) => context.operation === "standalone.beforeClose")?.description)
        .to.equal("save local txns");

      const allowed: IModelCommitContext[] = [];
      recordCommits(allowed);
      db.close();
      expect(allowed.map((context) => context.operation)).to.include("standalone.beforeClose");
    });

    it("guards the closeIModel compatibility shim before its native save", () => {
      const { db } = newStandalone("commit-shim");
      pendingEdit(db);
      const sentinel = new Error("closeIModel denied");
      const seen: IModelCommitContext[] = [];
      setIModelCommitGuard({
        beforeCommit: (context) => {
          seen.push(context);
          if (context.operation === "imodelDb.closeIModel")
            throw sentinel;
        },
      });

      const nativeDb = db[_nativeDb] as unknown as { closeIModel(): void };
      expect(() => nativeDb.closeIModel()).to.throw(sentinel);
      expect(db.isOpen).to.be.true;
      expect(db[_nativeDb].hasUnsavedChanges()).to.be.true;
      expect(seen[0].operation).to.equal("imodelDb.closeIModel");
    });

    it("guards SnapshotDb.beforeClose before class-view creation", () => {
      const file = IModelTestUtils.prepareOutputFile("IModelGuardHooks", "commit-snapshot.bim");
      const db = SnapshotDb.createEmpty(file, {
        rootSubject: { name: "snapshot guard" },
        createClassViews: true,
      });
      const sentinel = new Error("snapshot close denied");
      const seen: IModelCommitContext[] = [];
      setIModelCommitGuard({
        beforeCommit: (context) => {
          seen.push(context);
          if (context.operation === "snapshot.beforeClose")
            throw sentinel;
        },
      });

      try {
        expect(() => db.close()).to.throw(sentinel);
        expect(db.isOpen).to.be.true;
        expect(seen.find((context) => context.operation === "snapshot.beforeClose")?.description)
          .to.equal("create class views");

        const allowed: IModelCommitContext[] = [];
        recordCommits(allowed);
        db.close();
        expect(allowed.map((context) => context.operation)).to.include("snapshot.beforeClose");
      } finally {
        setIModelCommitGuard(undefined);
        try {
          if (db.isOpen)
            db.close();
        } catch {
          // best effort
        }
        IModelJsFs.removeSync(file);
      }
    });

    it("reports core SchemaSync saves as internal.schemaSync", () => {
      const { db } = newStandalone("commit-internal");
      const seen: IModelCommitContext[] = [];
      recordCommits(seen);

      const txn = new EditTxn(db, "internal");
      txn.start();
      withInternalIModelCommit(() => txn.end("save", "schema sync save"));

      expect(seen).to.have.lengthOf(1);
      expect(seen[0]).to.deep.include({
        operation: "internal.schemaSync",
        description: "schema sync save",
        internal: true,
      });

      const outside = new EditTxn(db, "outside");
      outside.start();
      outside.end("save", "outside save");
      expect(seen[1]).to.deep.include({ operation: "editTxn.saveChanges", internal: false });
    });
  });

  describe("read seams", () => {
    it("wraps every synchronous ECSql/SQL and element/model read surface", async () => {
      const { db } = newStandalone("read-ops");
      const seen: IModelReadContext[] = [];
      setIModelReadBarrier({
        runRead: (context, fn) => {
          seen.push(context);
          return fn();
        },
      });

      // eslint-disable-next-line @typescript-eslint/no-deprecated
      db.withPreparedStatement("SELECT 1", () => undefined);
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      db.withStatement("SELECT 1", () => undefined);
      db.withQueryReader("SELECT 1", () => undefined);
      db.withPreparedSqliteStatement("SELECT 1", () => undefined);
      db.withSqliteStatement("SELECT 1", () => undefined);
      await db.createQueryReader("SELECT 1").toArray();
      db.elements.tryGetElementProps(IModel.rootSubjectId);
      db.models.tryGetModelProps(IModel.dictionaryId);
      db.elements.queryElementIdByCode({ spec: "0x1", scope: IModel.rootSubjectId, value: "no-such-code" });

      expect([...new Set(seen.map((context) => context.operation))]).to.have.members([
        "ecsql.withPreparedStatement",
        "ecsql.withStatement",
        "ecsql.withQueryReader",
        "ecsql.createQueryReader",
        "sql.withPreparedSqliteStatement",
        "sql.withSqliteStatement",
        "elements.tryGetElementProps",
        "models.tryGetModelProps",
        "elements.queryElementIdByCode",
      ]);
    });

    it("does not let tryGetElementProps/tryGetModelProps/queryElementIdByCode swallow a denial", async () => {
      const { db } = newStandalone("read-deny");
      const sentinel = new Error("read denied");
      setIModelReadBarrier({ runRead: () => { throw sentinel; } });

      expect(() => db.elements.tryGetElementProps(IModel.rootSubjectId)).to.throw(sentinel);
      expect(() => db.models.tryGetModelProps(IModel.dictionaryId)).to.throw(sentinel);
      expect(() => db.elements.queryElementIdByCode({ spec: "0x1", scope: IModel.rootSubjectId, value: "no-such-code" })).to.throw(sentinel);
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      expect(() => db.withPreparedStatement("SELECT 1", () => undefined)).to.throw(sentinel);
      await expect(db.createQueryReader("SELECT 1").toArray()).to.be.rejectedWith(sentinel.message);
    });

    it("passes through results and rejections of the read callback", async () => {
      const { db } = newStandalone("read-pass");
      setIModelReadBarrier({ runRead: (_context, fn) => fn() });

      const syncValue = db.withQueryReader("SELECT 1", (reader) => {
        expect(reader.step()).to.be.true;
        return 5;
      });
      expect(syncValue).to.equal(5);

      const rows = await db.createQueryReader("SELECT 1").toArray();
      expect(rows).to.have.lengthOf(1);

      const failure = new Error("callback failure");
      setIModelReadBarrier({ runRead: (_context, fn) => fn() });
      expect(() => db.withQueryReader("SELECT 1", () => { throw failure; })).to.throw(failure);
    });

    it("works when the barrier returns a promise for a synchronous callback", async () => {
      const { db } = newStandalone("read-async-barrier");
      const seen: IModelReadContext[] = [];
      setIModelReadBarrier({
        runRead: async (context, fn) => {
          seen.push(context);
          return fn();
        },
      });

      const result = db.withQueryReader("SELECT 1", () => 5) as unknown as Promise<number>;
      await expect(result).to.eventually.equal(5);
      expect(seen[0].operation).to.equal("ecsql.withQueryReader");
    });
  });
});
