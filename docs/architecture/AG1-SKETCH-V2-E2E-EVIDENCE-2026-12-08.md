# AG1 sketch v2 RPC/Web — isolated true-stack e2e evidence (2026-12-08)

> **Scope warning.** This document records one minimal, honest isolated true-stack
> e2e for the v1.89 sketch v2 read/edit path. It is **not** a Gate, Stage,
> release, product-capability or paired-release claim. G0/G1/Stage 1, the
> interface-freeze status, the default-off product posture and the output/Region
> gates are unchanged. No commit, push, staging or release was performed.

## 1. Result

| Scenario | Isolated MS flags | Web build flags | Result |
|---|---|---|---|
| v2 read + enforce edit + zero-write negatives | `RPC_SKETCH_V2_MODE=enforce`, `SKETCH_V2_SOLVER_MODE=worker`, `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`, `NAMING_V2_ENABLED=true` (1.0.5 target), `SKETCH_V2_OUTPUT_MODE=enforce` | `VITE_SKETCH_V2_MODE=enforce`, `VITE_SKETCH_V2_EDITOR=enforce` | **PASS** (`2 passed`, `0 skipped`, `0 unexpected`, `0 flaky`, 18.4 s) |

- The two passing tests are the Playwright `setup` project (isolated-Hub login)
  and the single v2 scenario test.
- Raw run: `enforce.json` / `enforce.log` in
  `docs/architecture/AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08/`.
- This run used a real browser (Chromium), a real Vite dev server, a real
  isolated imodelhub, a real `modeling-server` **host process** (source build,
  not artifact, not StandaloneDb), the page's own `/ipc` WebSocket session, and a
  real briefcase/iModel.

### Isolation and exact environment

- Compose project `tksk2-20261208a`: separate containers, network and named volumes.
- Ports: Hub `15400`, MS `15401`, WA `15402`, Azurite `11500-11502`, Maildev
  `11080`, Vite `15310`. Never the live `5400/5401/5402/10500/5300`.
- MS presigned-URL rewrite: `AZURE_BLOB_ENDPOINT=http://azurite:10000/devstoreaccount1`
  → `AZURE_BLOB_PUBLIC_HOST=127.0.0.1:11500` (required for changeset uploads).
- The live stack was not touched: its 9 containers stayed `Up 3 days (healthy)`.
- Exact ports/flags/images/HEADs/fixture hash: `environment.txt` in the evidence directory.

### The v2 sketch document (how a real v2 row was obtained)

The public v1.89 contract has no `createSketchV2` method, and `applySketchEdit`
correctly refuses legacy rows (`sketch/not-v2`: "legacy rows need explicit
migration"). The run therefore used a **real LubanCAD 1.0.5 document produced by
the private modeling-server product code**:

1. A temporary fixture generator (test wiring only, deleted after the run) opened
   a LubanCAD 1.0.5 BriefcaseDb, created one scoped Part Studio and one **empty**
   legacy Sketch row, and created the NamingLedger.
2. It called the production `SketchDesignPersistence.createSketchDesign` with the
   durable `DurableSketchCommandJournalPort` and the real solver worker
   (`SKETCH_V2_SOLVER_MODE=worker`, native `slvs.node`). This wrote the
   `SketchDesign` aspect, the `Sketch` row markers and the matching
   `commandJournal` + `sketchDesignEdit` rows in one EditTxn.
3. The resulting `.bim` was uploaded through the isolated Hub `fromBaseline`
   path and opened as a real MS briefcase. No client-synthesized IDs were used.

Fixture facts (see `fixture-manifest.json`): schema `LubanCAD 1.0.5`;
scope `sketch-v2-e2e-scope-20261208`; sketch element `0x16`; sketchId
`lbid_b6e51faa1fb6cd55709346563dc50e63`; initial revision `1`; initial
designHash `sha256:e9dfa188…1450b`; initial journalSeq `1`.

## 2. What the test proves

Spec: `luban-cad/apps/web/e2e/sketch-v2-rpc.spec.ts`; runner
`scripts/e2e-sketch-v2.ps1`; config `playwright.sketch-v2.config.ts`.

1. **Strict v2 read over the real RPC.** `listSketches` (scoped read) reports
   exactly one `paramsVersion=2` sketch. `getSketchDesign` returns
   `kind:"v2"` with the fixture `sketchId`, revision `1`, the canonical
   `sha256:…` designHash and journalSeq `1`. The response is re-validated with
   the **shared strict parser on the Node side** and with the **web client
   parser inside the page** (`parseSketchDesignReadV2` → `ready`). The fixture
   manifest values are cross-checked.
2. **Web build flags / client gate (layer: web client gate, not the React UI).**
   The checked-in modules report `read=enforce`, `editor=enforce` with no invalid
   mode issue. Through `commitSketchV2Edit`:
   - `shadow` returns `web-sketch-v2-editor/shadow-no-write` with **sendCalls=0**;
   - `off` returns `web-sketch-v2-editor/editor-off` with **sendCalls=0**;
   - `enforce` builds a line + circle batch (`createSketchEditBatch`), pins the
     current head (`baseRevision/baseDesignHash/baseJournalSeq`), sends exactly
     one `applySketchEdit` through the page's real transport and returns
     `sketchRevision=2`, `journalSeq=2`, `idMap` with **5 entries** (2 entities
     + 3 vertices), all canonical `lbid_…` IDs allocated by the server.
3. **BIS persist (MS-side ECSql on the open briefcase).** After create:
   - exactly **one** `LubanCAD.SketchDesign` aspect, owner `0x16`, revision `2`;
   - the `Sketch` row markers match (`paramsVersion=2`, `sketchRevision=2`,
     same designHash, same sketchId);
   - the legacy `Sketch.params` JSON is **byte-identical** to the fixture
     (SHA-256 `465b465b…b224a` before and after every write = zero legacy
     overwrite);
   - `LubanCAD.OpLogEntry` contains the `commandJournal` events `[1,2]` and the
     `sketchDesignEdit` projections `[1,2]` — **same seq per write**; both rows
     are `undone=false`, `discarded=false`;
   - Naming records include `sketch`, `plane`, `featureInstance`, plus the two
     new `sketchEntity` records and three `sketchVertex` records;
   - `SketchOutputRecord` count = **0**.
4. **Enforce update and delete.** `updateEntity` on the line moves its end point
   to `(25,5)` (`revision 3`, `journalSeq 3`, empty idMap). `deleteEntity` of the
   circle (`revision 4`, `journalSeq 4`) leaves exactly the line entity in the
   design. The aspect/row markers and the journal seqs are re-checked after each
   write; legacy params stay byte-identical.
5. **Negative — stale base revision.** `baseRevision=revision-1` → stable
   `sketch/base-stale`, no idMap; before/after ECSql diff is byte-identical
   (Sketch row, aspect, journal rows, Naming records, output rows).
6. **Negative — wrong designHash.** One hex digit flipped → `sketch/base-stale`,
   zero write.
7. **Negative — cross-scope.** Same pins/ops sent with
   `partStudioId=<scope>-other-scope` → `sketch/not-v2`, zero write.
8. **Negative — legacy scope (no partStudioId).** The same sketch under the
   legacy workspace fails closed with `sketch/internal` (the persistence layer
   maps the missing legacy naming ledger into the stable internal envelope; the
   error text states "zero write"), zero write. This is an extra fail-closed
   observation, not a positive feature.
9. **Push + full reopen.** `flushAutoPush` pushed changeset
   `928f3bf1d80ae019bbb99138b2717ab693aa859e` (Hub index `1`, description
   `sketch-v2 e2e push before reopen`). The Hub changeset list and the MS log
   (`Successfully opened briefcase … changeset: 928f3bf1…`) agree. The editor was
   closed and reopened; `getSketchDesign` then returns the same sketchId,
   revision `4`, designHash, journalSeq `4`, and the line-only design; the ECSql
   aspect/row/journal/legacy-params oracles are re-run and hold.
10. **Solver worker.** A `SolverWorkerMain.js` child of the MS `dist/main.js`
    process was observed during the run (parent PID 5272 → child PID 37040), i.e.
    the v2 edits were solved by the real worker port with native `slvs.node`, not
    the in-process legacy solver.

## 3. Raw evidence excerpts (`enforce.log`)

```
[sketch-v2] read v2: id=lbid_b6e51faa1fb6cd55709346563dc50e63 rev=1
  hash=sha256:e9dfa188…1450b seq=1 entities=0
[sketch-v2] enforce create ok rev=2 seq=2 idMap=5
[sketch-v2] update ok rev=3 seq=3
[sketch-v2] delete ok rev=4 seq=4
[sketch-v2] stale revision rejected: sketch/base-stale; zero write
[sketch-v2] wrong designHash rejected: sketch/base-stale; zero write
[sketch-v2] cross-scope rejected: sketch/not-v2; zero write
[sketch-v2] legacy-scope workspace rejected: sketch/internal; zero write
[sketch-v2][hub] changesets=[{"index":1,"id":"928f3bf1…859e","description":"sketch-v2 e2e push before reopen"}]
[sketch-v2] reopened scope=sketch-v2-e2e-scope-20261208 hubHead=928f3bf1…859e
[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives + reopen
```

Raw ECSql snapshots (`base`, `after-create`, `after-delete`, `after-reopen`) are
logged verbatim in `enforce.log`; each carries the Sketch row, the single aspect,
the journal seq arrays, the Naming record kinds and the output-record count.

## 4. Output / Region 1.0.5 — NOT RUN (exact reason)

> **Update (2026-12-08 evening).** This section remains the accurate reason for
> THIS run. The producer was subsequently wired into `applySketchEdit` (design
> commit first, output in a second internal transaction; default off) and a new
> isolated true-stack run asserted the 1.0.5 record/RegionId in MS ECSql:
> `AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08.md`. The earlier NOT RUN status
> must not be used to describe the newer code.

`SketchOutputRecord`/`RegionId` generation is **NOT RUN** on this path, even
though the MS ran with `SKETCH_OUTPUT_RECORD_V105_ENABLED=true` (1.0.5 target)
and `SKETCH_V2_OUTPUT_MODE=enforce`:

- FeatureRpcImpl's `sketchV2Service()` constructs a plain
  `SketchDesignPersistence` for `applySketchEdit`; `SketchDesignWithOutputService`
  / `SketchOutputProducer` have **no production call site**.
- Enabling the output flags therefore cannot make the RPC emit a record. The
  run honestly asserts `SketchOutputRecord` count = 0 after create, delete and
  reopen; no record or RegionId was synthesized.

The StandaloneDb output-producer evidence remains as recorded in
`AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md`; it is not true-stack RPC evidence.

## 5. Findings / observations (not fixed in this run)

1. **Journal sequence continuation across runs (X-34 designed behavior).**
   The fixture file embeds the pre-upload snapshot `documentId` in its journal
   payload. Re-uploading the same fixture file (a second attempt) reuses that
   document id, so the MS's file high-water ledger continues the sequence and
   the first edit re-anchors with a `durable-high-water-gap` (first attempt saw
   seq `5/6/7`). For the final evidence run the isolated high-water directory was
   cleared beforehand, so the first edit bootstraps from the fixture's committed
   seq 1 and the run records the clean `2/3/4` chain. No failure was observed.
2. **Legacy-scope call maps to `sketch/internal`.** Calling `applySketchEdit`
   without `partStudioId` on a scoped 1.0.5 document fails closed with
   `sketch/internal` (persistence `sketch/naming-ledger-missing` is mapped into
   the stable internal envelope), not a dedicated cross-workspace code. Zero
   write held. A dedicated stable code would be a product/contract decision, not
   changed here.
3. **Deleted sketch entity Naming records stay `active`.** After
   `deleteEntity(circle)`, the design no longer contains the entity
   (`definitionEntityIds` = line only), but its `sketchEntity`/`sketchVertex`
   NamedRecords still report `recordState="active"`. IDs are never reallocated,
   so this is an audit/retirement gap, not an ID-reuse hazard in this slice. Not
   investigated further or fixed here.
4. **Hub fresh-DB bootstrap workaround (unchanged).** The isolated Postgres
   volume was initialized once with `imodelhub-public:bench-ba98c27` and then
   served by `backend-20261129b`; the release image alone fails fresh-DB
   canonical migration bootstrap. Same observation as the 2026-12-07 RPC v2
   write evidence; not claimed fixed.
5. **Vite dev-server log noise.** During the reopen navigation the Vite proxy
   logged `ws proxy socket error: ECONNABORTED`. It is a dev-server socket-close
   artifact; the test and all assertions passed.

## 6. NOT COVERED (do not promote)

- **React UI click path** (dialogs/toolbar/inline dimension editing),
  `SketchV2DesignReadout` rendering, and the `useSketchSystem`/`useFeatureSystem`
  React hooks. The test drives the checked-in web client gate/batch builder over
  the page's real RPC transport, not the UI.
- **`createSketchV2`** (no public method in 1.89.0), `applyFeatureOps` sketch
  results, drag/preview/accept-as-driven/inference.
- **Output/Region/1.0.5 record** (NOT RUN, see §4).
- **Cold open after an MS process restart / briefcase re-download into a new MS
  process.** This run closes/reopens the editor and downloads the pushed
  changeset in the same MS process.
- **Undo/redo of sketch v2 writes** through `BriefcaseTxns` (standard UI tools),
  multi-user/concurrent sessions, HTTP-surface sketch writes, Linux MS
  container, release artifacts/images, paired shared/backend/web release,
  durability beyond one push+reopen, checkpoint/Named Version behavior.
- **`RPC_SKETCH_V2_MODE=off|shadow` on the true stack** (covered by backend
  unit/StandaloneDb tests only in this run).

No Gate, Stage, release, deployment or capability-ledger status is changed by
this evidence.

## 7. Artifacts

Directory `docs/architecture/AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08/`:

| File | Content |
|---|---|
| `enforce.json` | Playwright JSON (`expected=2`, `skipped=0`, `unexpected=0`, `flaky=0`) |
| `enforce.log` | Sanitized run log with the raw ECSql oracle snapshots and Hub changeset line |
| `ms-host.log` | Sanitized modeling-server host log (briefcase open + pushed changeset) |
| `fixture-manifest.json` | Fixture sketchId/element/scope/revision/hash/journalSeq/legacy params |
| `fixture-gen.log` | Fixture generation summary (schema, solver status, file SHA-256) |
| `environment.txt` | Exact ports/flags/images/HEADs/commands, no secrets |
| `teardown.txt` | Isolated teardown verification and live-stack non-interference |

Tokens, passwords, private-repo paths and test temp paths were redacted and are
not reproduced here.
