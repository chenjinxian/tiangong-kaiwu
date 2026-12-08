# AG1 sketch v2 RPC/Web OUTPUT — isolated true-stack e2e evidence (2026-12-08)

> **Scope warning.** This document records one isolated true-stack e2e that proves
> the already-implemented `SketchOutputProducer`/`SketchOutputRecord` 1.0.5 path is
> now reachable from the v1.89 `applySketchEdit` RPC after a committed design edit.
> It is **not** a Gate, Stage, release, product-capability or paired-release claim.
> G0/G1/Stage 1, the interface-freeze status, default-off product posture, and the
> no-commit/no-push posture are unchanged. The output record remains a disposable
> derived cache; the design facts remain the only authority.

## 1. Result

| Scenario | Isolated MS flags | Web build flags | Result |
|---|---|---|---|
| v2 read + enforce create/update/delete + 1.0.5 output/Region + zero-write negatives + push/reopen | `RPC_SKETCH_V2_MODE=enforce`, `SKETCH_V2_SOLVER_MODE=worker`, `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`, `NAMING_V2_ENABLED=true`, `SKETCH_V2_OUTPUT_MODE=enforce` | `VITE_SKETCH_V2_MODE=enforce`, `VITE_SKETCH_V2_EDITOR=enforce` | **PASS** (`2 passed`, `0 skipped`, `0 unexpected`, `0 flaky`, 56.6 s) |

- Raw run: `output-enforce.json` / `output-enforce.log` in
  `AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08/`.
- Real browser (Chromium), real Vite dev server, real isolated imodelhub, real
  `modeling-server` **host process** (source build), page's own `/ipc` WebSocket
  session, real briefcase/iModel. No StandaloneDb, no mocked RPC.
- The v2 solver worker (`SKETCH_V2_SOLVER_MODE=worker`) was observed as
  `SolverWorkerMain.js` PID 18568, child of the MS `dist/main.js` PID 22668
  (`worker-proof.txt`). It was alive after the run, so both the design-edit solve
  and the post-commit output re-solve used the worker port.

### Isolation and exact environment

- Compose project `tksk2out-20261208b`: separate containers, network and named
  volumes.
- Ports: Hub `15410`, MS `15411`, WA `15412`, Azurite `11510-11512`, Maildev
  `11081`, Vite `15313`. The live `5400/5401/5402/10500/5300/5301` were never
  used.
- New isolated Hub project `E2E Sketch V2 Output 20261208b`; the fixture iModel
  is reset inside that project by the spec. The shared `E2E B 项目` seed was not
  touched.
- Live stack untouched: 9 containers (`luban-bff` + `tiangong-kaiwu-release-*`)
  stayed `Up 3 days (healthy)`; the runner before/after names+images snapshot is
  identical (`docker-containers-unchanged=True`, 15 containers = 9 live + 6
  isolated).
- Hub fresh-DB bootstrap used the same isolated workaround as the 2026-12-07 /
  2026-12-08 evidence: initialize the fresh Postgres volume with
  `imodelhub-public:bench-ba98c27`, then serve it with `backend-20261129b`.
- Exact ports/flags/images/HEADs/fixture hash: `environment.txt`.

## 2. What the run proves

Spec: `luban-cad/apps/web/e2e/sketch-v2-rpc.spec.ts`; runner
`scripts/e2e-sketch-v2.ps1`; config `playwright.sketch-v2.config.ts`.

1. **Output producer runs after the design commit, per edit.** The MS log records
   the new diagnostics-only stage (`rpc.applySketchEdit.output`) three times:

   | Design edit | RPC revision / journalSeq | Output state | outputRevision | Regions |
   |---|---|---|---|---|
   | create line + circle | `2 / 2` | `enforced`, `wrote=true` | `1` | 1 (`lbid_6387dd275f1e05ed968333adafcf53c2`) |
   | update line | `3 / 3` | `enforced`, `wrote=true` | `2` | 1 (same RegionId) |
   | delete circle | `4 / 4` | `enforced`, `wrote=true` | `3` | 0 |

   The public `applySketchEdit` DTO is unchanged (no output field); output
   diagnostics stay in the MS feature-diag channel only.
2. **MS ECSql 1.0.5 envelope oracle.** After every edit, `LubanCAD.SketchOutputRecord`
   has exactly one aspect owned by the target sketch (`0x16`), with
   `outputRecordVersion="sketch-output-record-v1"`, pin columns equal to the RPC
   head (`sketchRevision`/`designHash`), `solvedHash`/`outputHash`/`outputRevision`
   mirrors equal to the canonical `recordJson`, and byte-canonical `recordJson`
   (`sketchCanonicalJson`). No record is synthesized outside the producer.
3. **RegionId is a persistent Naming identity.** The circle region's
   `lbid_6387dd275f1e05ed968333adafcf53c2` is present both in
   `recordJson.output.regions[].regionId` and in a persistent
   `LubanCAD.NamedRecord` row with `IdKind="sketchRegion"`, `OwnerKind="sketch"`,
   `RecordState="active"`. The unchanged circle keeps the same RegionId on the
   update (signature reuse, no new allocation). Deleting the circle produces a
   valid record with zero regions; the Naming record remains `active` (the
   previously recorded audit/retirement gap, not an ID-reuse hazard).
4. **Zero-write negatives still hold with output enabled.** Stale
   `baseRevision`, wrong `baseDesignHash`, cross-scope and legacy-scope requests
   fail closed with the same stable codes (`sketch/base-stale`,
   `sketch/not-v2`, `sketch/internal`) and the before/after ECSql diff is
   identical, including the full `SketchOutputRecord` rows (no output write on a
   failed design write).
5. **Pins/revision are independent of output.** The design aspect/row markers and
   the legacy `Sketch.params` stay byte-identical to the fixture (SHA-256
   `465b465b…b224a`); the output write never advances `sketchRevision` and never
   touches legacy params.
6. **Push + reopen keeps the record.** After `flushPendingChanges`, the Hub
   changeset `e9861725338aeb608e38778f5f3d763729a3e3fa` (index 1) is listed; the
   editor is closed and reopened. `getSketchDesign` still returns sketchId
   `lbid_8833e523438dbe57ea72b9e9c5ae09a3`, revision 4 and the same designHash;
   the reopened output record has the same aspect id, `outputRevision=3`,
   `outputHash=sha256:9acd3556852b33f0bd75537c168bba3b69f08d495fcebf9e5bb69bc93ea45e43`
   and byte-identical `recordJson` (zero regions after the circle deletion).
7. **Under-constrained is honest.** The empty-constraint fixture edits solve as
   under-constrained, so the record carries `outputEligible=false` (the producer
   writes the diagnostics record; the downstream gate would report
   `sketch/output-unavailable` reason `under-constrained`). This run asserts the
   record/RegionId/pins, not downstream gate admission. No solved/eligible claim
   is made.
8. **Fixture provenance.** A real LubanCAD 1.0.5 BriefcaseDb, one scoped Part
   Studio and one empty v2 SketchDesign created by production
   `SketchDesignPersistence.createSketchDesign` + durable CommandJournal port,
   uploaded through the isolated Hub `fromBaseline` path. No client-synthesized
   design/RegionId. The empty fixture design used a deterministic empty-design
   solve double (it has no geometry); all real edits/output re-solves used the
   worker above.

### Raw evidence excerpts (`output-enforce.log`)

```
[sketch-v2] read v2: id=lbid_8833e523438dbe57ea72b9e9c5ae09a3 rev=1
  hash=sha256:0bf2eb06…3cca4b seq=1 entities=0
[sketch-v2] enforce create ok rev=2 seq=2 idMap=5
[sketch-v2] output create: outputRevision=1 regions=1 eligible=false
  regionIds=lbid_6387dd275f1e05ed968333adafcf53c2
[sketch-v2] update ok rev=3 seq=3
[sketch-v2] output update: outputRevision=2 regions=1 eligible=false
[sketch-v2] delete ok rev=4 seq=4
[sketch-v2] output delete: outputRevision=3 regions=0 eligible=false
[sketch-v2] stale revision rejected: sketch/base-stale; zero write
[sketch-v2] wrong designHash rejected: sketch/base-stale; zero write
[sketch-v2] cross-scope rejected: sketch/not-v2; zero write
[sketch-v2] legacy-scope workspace rejected: sketch/internal; zero write
[sketch-v2] output reopen: outputRevision=3 regions=0
  outputHash=sha256:9acd3556…45e43
[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives
  + reopen + 1.0.5 output/Region ECSql
```

The `output-enforce.log` also contains the full ECSql snapshots (`base`,
`after-create`, `after-delete`, `after-reopen`) with the output record row and the
`sketchRegion` Naming row. `ms-host.log` contains the three
`rpc.applySketchEdit.output` diagnostics and the briefcase/push/reopen lines.

## 3. Findings / observations

1. **Under-constrained records are written with `outputEligible=false`.** The
   edits have no constraints, so the real worker reports under-constrained. The
   envelope is still valid and pinned; downstream consumption remains blocked by
   the existing gate. This is the approved producer semantics, not a pass-through
   to downstream features.
2. **RegionId reuse.** Updating the line leaves the circle region signature
   unchanged; the producer reuses `lbid_6387…` (no new Naming allocation) and
   advances only `outputRevision` 1→2. Deleting the circle writes a zero-region
   record at `outputRevision=3`.
3. **Deleted entity Naming rows stay `active`.** Same observation as the earlier
   read/edit run; IDs are never reallocated, so this is an audit/retirement gap,
   not an ID-reuse hazard. Not changed here.
4. **Vite proxy `read ECONNRESET` noise.** A WebServer log line appears around the
   reopened editor socket close; the test and all assertions passed. Same
   dev-server artifact as the prior evidence.
5. **A first run was discarded for a runner-metadata artifact, not a test
   failure.** Its runner compared Docker `Status` strings (uptime changed during
   the run) and reported `docker-live-stack-unchanged=False`; the e2e itself
   passed. The runner now compares names/images only, the MS was restarted with a
   fresh cache/high-water directory, and this clean rerun is the recorded
   evidence (`docker-containers-unchanged=True`).

## 4. NOT covered (do not promote)

- React UI click path, `createSketchV2`, drag/preview/accept-as-driven/inference.
- Downstream consumption of a solved+eligible sketch (all edits were
  under-constrained; the gate was not asserted as `ok`).
- Cold open after an MS **process restart** / briefcase re-download into a new MS
  process (this run closed/reopened the editor and downloaded the pushed
  changeset in the same MS process).
- Undo/redo, multi-user/concurrent sessions, HTTP sketch writes, Linux MS
  container, release artifacts/images, paired shared/backend/web release,
  checkpoint/Named Version behavior.
- `SKETCH_V2_OUTPUT_MODE=shadow` on the true stack (covered by
  StandaloneDb/unit tests; the RPC-level off/shadow/no-call paths are covered by
  the private backend tests).
- fitSpline/conic and other unsupported profile kinds (fail-closed by design).

No Gate, Stage, release, deployment or capability-ledger status is changed by
this evidence.

## 5. Artifacts

Directory `docs/architecture/AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08/`:

| File | Content |
|---|---|
| `output-enforce.json` | Playwright JSON (`expected=2`, `skipped=0`, `unexpected=0`, `flaky=0`, 56.6 s) |
| `output-enforce.log` | Sanitized run log with the raw ECSql snapshots (output record + RegionId + Naming) |
| `ms-host.log` | Sanitized MS-side evidence: three post-commit output diagnostics, briefcase open, push, reopen |
| `worker-proof.txt` | SolverWorkerMain child PID/parent proof and teardown |
| `fixture-manifest.json` | Fixture scope/element/sketchId/revision/hash/journalSeq/legacy params |
| `runner-environment.txt` | Runner flags, MS health, Docker non-interference snapshot |
| `environment.txt` | Exact ports/flags/images/HEADs/fixture hash/run command |
| `teardown.txt` | Isolated teardown results and live-stack non-interference |

Tokens, passwords, private-repo paths and test temp paths were redacted and are
not reproduced here.
