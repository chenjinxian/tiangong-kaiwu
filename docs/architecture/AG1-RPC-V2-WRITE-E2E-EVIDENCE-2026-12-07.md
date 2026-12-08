# AG1 RPC v2 write slice — true-stack e2e evidence (2026-12-07)

> **Scope warning.** This document records one minimal, honest true-stack e2e for the
> `RPC_V2_WRITE_MODE` params-write slice. It is **not** a Gate, Stage, release,
> product-capability or paired-release claim. G0/G1/Stage 1 and the RPC v2
> interface-freeze status are unchanged.

## 1. What was run

| Scenario | Isolated MS mode | Web build flag | Result |
|---|---|---|---|
| enforce | `RPC_V2_WRITE_MODE=enforce`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=enforce` | **PASS** (`2 passed`, `1 skipped`, `0 unexpected`, `0 flaky`) |
| shadow | `RPC_V2_WRITE_MODE=shadow`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=shadow` | **PASS** (`2 passed`, `1 skipped`, `0 unexpected`, `0 flaky`) |

- The two passing tests per run are the Playwright `setup` project (isolated-Hub login) and
  the mode's single scenario test. The other mode's test is explicitly **skipped** by design,
  not passed.
- Raw run times from the final JSON reporters: enforce `29.7 s`, shadow `53.0 s`
  (seed reset + Part Studio creation + sketch/extrude + push + reopen included).
- One earlier enforce attempt on the freshly started isolated stack failed **before any
  write** because the cold briefcase download took 93 s and exceeded the checked-in
  editor-ready 90 s budget. The warm rerun above passed. This is a startup-timing
  observation, not a v2 write failure.
- Code state: public repo `HEAD=6ed36f4bad` plus its pre-existing uncommitted working-tree
  changes; private backend repo `HEAD=7975b06` plus its pre-existing uncommitted RPC v2
  write slice, rebuilt with `tsc` (exit 0). This evidence run made **no source edits** to
  either product codebase; it added only tests, a runner, and this evidence.
- Both runs used a real browser (Chromium), a real Vite dev server, a real isolated
  imodelhub, a real `modeling-server` **host process** (source build, not artifact, not
  StandaloneDb), the page's own `/ipc` WebSocket session, and a real briefcase/iModel.

### Isolation and exact environment

- Compose project `tkv2-20261207a`: separate containers, network and named volumes.
- Ports: Hub `15400`, MS `15401`, WA `15402`, Azurite `11500-11502`, Maildev `11080`,
  Vite `15310`. Never the live `5400/5401/5402/10500/5300`.
- MS presigned-URL rewrite: `AZURE_BLOB_ENDPOINT=http://azurite:10000/devstoreaccount1`
  → `AZURE_BLOB_PUBLIC_HOST=127.0.0.1:11500`. This is required for changeset uploads;
  see §5.
- Full env dump (no secrets/paths): `AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07/environment.txt`.
- The live stack was not touched: its 9 containers stayed `Up 2 days (healthy)`.

### Commands

```powershell
# isolated infra (separate project/ports/volumes)
docker compose -p tkv2-20261207a -f docker-compose.yml `
  -f scripts/bench/isolated-compose.override.yml `
  -f <temp>/tkv2-20261207a/isolated-images.override.yml `
  up -d postgres redis maildev azurite imodelhub webhook-agent

# enforce run (MS host process on :15401 with NAMING_V2_ENABLED=true,
# RPC_V2_WRITE_MODE=enforce, RPC_V2_FIELDS_MODE=enforce)
$env:E2E_HUB_URL='http://127.0.0.1:15400'
$env:E2E_MS_URL='http://127.0.0.1:15401'
$env:E2E_AZURITE_ENDPOINT='http://127.0.0.1:11500'
powershell -NoProfile -File scripts/e2e-rpc-v2-write.ps1 -Mode enforce

# shadow run (MS restarted on the same isolated ports with RPC_V2_WRITE_MODE=shadow)
powershell -NoProfile -File scripts/e2e-rpc-v2-write.ps1 -Mode shadow

# teardown (isolated only)
docker compose -p tkv2-20261207a -f docker-compose.yml `
  -f scripts/bench/isolated-compose.override.yml `
  -f <temp>/tkv2-20261207a/isolated-images.override.yml down -v
```

## 2. What the enforce test proves

Spec: `luban-cad/apps/web/e2e/rpc-v2-write.spec.ts` (mode `enforce`).

1. **Real-stack write path.** Through `window.__lubanE2EApp.callFeatureRpc`, i.e. the page's
   `LubanFeatureRpcInterface` client over its authenticated `/ipc` WebSocket, the test:
   creates a rectangle sketch (legacy `insertSketch`), then submits an `insertFeature`
   `extrude` declaring `paramsVersion:2` + canonical `paramsDigest`, then submits an
   `updateParams` edit (distance 10 → 15) with a recomputed digest.
2. **BIS persistence oracle (MS-side ECSql).** Direct `ECSqlReader` queries through the open
   briefcase (routed to the MS backend session) assert, after create and after edit:
   - exactly one `LubanCAD.Feature` row with `paramsVersion=2`, **`params=""`** (no legacy
     inline params beside the envelope = no dual authority);
   - exactly one `LubanCAD.ParamsEnvelope` aspect for the feature, with
     `paramsDigest` equal to the enforced canonical digest;
   - exactly one **active** `LubanCAD.NamedRecord` with `idKind="featureInstance"`,
     `ownerKind="feature"`, `ownerKey=<feature>`; the edit keeps the same `stableId`.
3. **RPC read projection oracle.** `getFeatureTree` under `RPC_V2_FIELDS_MODE=enforce`
   returns the row with `paramsVersion=2`, the same `paramsDigest`, `refVersion=2`, the
   same `featureInstanceId`, and params equal to the write payload. This projection
   itself fails closed on ambiguous identities and on dual/mismatched params authority,
   so its success is independent corroboration, not a restatement.
4. **Hub push + full reopen.** `flushAutoPush` pushes the changes. The MS log records
   `pushChanges completed … changeset=69f3ca47… (index 2)`, and the reopen then downloads
   changeset `{id 69f3ca47…, index 2, parentId a077df86…, description "rpc-v2-write
   enforce push before reopen"}` from the isolated Hub (`ms-push-reopen.log`). The page
   lands on the same Part Studio scope id (`10f241f5-215c-4e34-bc18-8af2125826fc` before
   and after reopen), and both oracles are re-run. The feature, its single envelope, its
   digest and its single `featureInstance` identity survive the reopen; the Hub log shows
   both changeset completions (`a077df86…` init, `69f3ca47…` push).
5. **Web build flag.** The test imports the checked-in web gate module and asserts
   `currentRpcV2WriteMode() === 'enforce'` and `guardRpcV2WriteOp(<the same op>)` allows
   both the v2 create and the v2 update.

MS diagnostics recorded in `ms-v2-diagnostics.log`:
`rpc.applyFeatureOp.v2WriteAccepted` for the create (`featureType=extrude`, digest
`sha256:3f77f5…b9cea`) and for the update (digest `sha256:1b18ca…12b52`).

## 3. What the shadow test proves

Spec: same file, mode `shadow`; MS restarted with `RPC_V2_WRITE_MODE=shadow`.

1. **Control:** a legacy (v1) extrude still writes normally, proving the stack/isolation
   itself is healthy.
2. A v2 `insertFeature` and a v2 `updateParams` on that legacy feature are both rejected by
   the real RPC boundary with the stable code **`RPC_V2_WRITE_SHADOW_ONLY`**
   (also recorded by the MS as `rpc.v2Write.rejected` twice).
3. **Zero-write diff (MS-side ECSql before/after):** feature count unchanged; **zero**
   `ParamsEnvelope` aspects; **zero** `featureInstance` `NamedRecord`s; the legacy feature
   row keeps its exact pre-rejection `params` and is not marked `paramsVersion=2`; the
   `getFeatureTree` row count is unchanged and contains no `paramsVersion=2` row.
4. The web gate probe reports `currentRpcV2WriteMode() === 'shadow'` and
   `web-v2/shadow-no-write` for the same op payload.

## 4. Evidence artifacts

Directory `docs/architecture/AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07/`:

| File | Content |
|---|---|
| `enforce.json` / `enforce.log` | Playwright JSON + sanitized console log, enforce run |
| `shadow.json` / `shadow.log` | Playwright JSON + sanitized console log, shadow run |
| `ms-v2-diagnostics.log` | MS `feature-diag` v2 write accept/reject lines |
| `ms-push-reopen.log` | MS push completion + reopened briefcase changeset (index 2) |
| `environment.txt` | exact ports/env/commands/images, no secrets |
| `teardown.txt` | isolated teardown verification, live-stack non-interference |

Tokens, passwords, private-repo paths and test temp paths were redacted by the runner and
are not reproduced here.

## 5. Environment findings from this run (not product defects of the v2 write path)

1. **Presigned changeset uploads must be host-rewritten.** With
   `AZURE_BLOB_ENDPOINT` set to the public host instead of the Hub's signing host
   (`http://azurite:10000/devstoreaccount1`), the first push created a
   `waitingForFile` changeset row and then the upload could not reach `azurite:10000`;
   later pushes returned Hub `422 A root changeset already exists … parentId is required`.
   Setting `AZURE_BLOB_ENDPOINT` to the Hub signing host + `AZURE_BLOB_PUBLIC_HOST` to the
   isolated host Azurite fixed the push. This is test wiring around the checked-in
   `HostRewritingAzureStorage`, not a change to product code.
2. **Release Hub fresh-DB bootstrap.** The isolated `imodelhub-public:backend-20261129b`
   image cannot bootstrap a brand-new Postgres volume: migration
   `CheckpointForeignKeys2026102922000` fails with
   `there is no unique constraint matching given keys for referenced table "changesets"`.
   The isolated DB was therefore initialized once with `bench-ba98c27` and then served by
   the release image for the run. This is an isolated image/bootstrap observation; it is
   **not** investigated or claimed as fixed here.

No v2 write-path product defect was found. The first failing attempt (before the rewrite
fix) already showed the enforce create/edit BIS oracles passing; its only failure was the
post-reopen step because the push had not happened.

## 6. NOT COVERED (do not promote)

- **UI dialog/form submission.** The test drives the product's real RPC client, not the
  Extrude dialog. The web build flag and central guard are asserted, but dialog payload
  assembly/UX is not exercised on the true stack.
- **v2 topology/body refs** (`fillet`/`chamfer`/`shell` with `edgeRefV2`/`faceRefsV2`/
  `bodyKey`+`bodyId`) and `V2RefAuthority` resolution on the true stack.
- **v2 sketch design persistence** (`SketchDesign`, `sketchRevision`/`designHash`),
  operation groups with v2 members, remote/owner-document refs, copy/pattern identity
  semantics.
- **Concurrent/multi-user sessions**, HTTP-surface v2 writes, Linux MS container, release
  artifacts/images, paired shared/backend/web release, durability beyond one push+reopen,
  checkpoint/Named Version behavior.
- **Hub fresh-DB bootstrap** with the release image (worked around, not fixed).
- **`off` mode** on the true stack (the pre-slice reject behavior is covered by backend
  unit/StandaloneDb tests only in this run).

No Gate, Stage, release, deployment or capability-ledger status is changed by this
evidence.
