# AG1 RPC v2 topology/body-ref slice — true-stack e2e evidence (2026-12-07)

> **Scope warning.** This document records the extension of the existing
> isolated true-stack RPC v2 write e2e to the `RPC_V2_REF_*` topology/body
> reference authority. It is **not** a Gate, Stage, release, product-capability
> or paired-release claim. G0/G1/Stage 1, the RPC v2 interface freeze and the
> default-off posture (`RPC_V2_WRITE_MODE=off`, `VITE_RPC_V2_WRITE_MODE=off`)
> are unchanged. The positive canonical-ref scenario is explicitly **NOT RUN**.

## 1. What was run

| Scenario | Isolated MS mode | Web flag | Result |
|---|---|---|---|
| enforce | `RPC_V2_WRITE_MODE=enforce`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=enforce` | **PASS** (`3 passed`, `2 skipped`, `0 unexpected`, `0 flaky`) |
| shadow | `RPC_V2_WRITE_MODE=shadow`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=shadow` | **PASS** (`2 passed`, `3 skipped`, `0 unexpected`, `0 flaky`) |

- Enforce passed: the Playwright `setup` project (isolated-Hub login), the
  pre-existing v2 extrude create/update/push/reopen scenario, and the new
  topology/body-ref negative zero-write scenario. Skipped: the new positive
  canonical-ref fillet scenario (**NOT RUN**, see §3) and the shadow-mode test
  (wrong mode, by design).
- Shadow passed: `setup` and the shadow zero-write scenario (which now also
  submits a v2 fillet carrying `edgeRefV2`/`bodyKey`). Skipped: the three
  enforce-mode tests.
- Raw JSON durations: enforce `90_559.784 ms`, shadow `68_192.747 ms`.
- Harness: same isolated true stack as
  `AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md`. Compose project
  `tkv2-topo-20261207b`, isolated ports `15310/15400/15401/15402/11500-11502/
  11080`, real Chromium, real Vite dev server, real isolated Hub, real
  `modeling-server` **host process** (source build, not artifact, not
  StandaloneDb), the page's own authenticated `/ipc` WebSocket session, and a
  real briefcase/iModel.
- Code state: public repo `HEAD=6ed36f4bad` plus pre-existing working-tree
  changes; this run added/edited only the e2e spec, the evidence directory and
  docs. Private backend `HEAD=7975b06` plus its pre-existing uncommitted RPC v2
  write/ref slice, rebuilt with `tsc` (exit 0). No product source was edited to
  obtain this evidence.
- Exact env/commands/images: `environment.txt` in this directory.

## 2. Enforce negative scenario (PASS)

Spec: `luban-cad/apps/web/e2e/rpc-v2-write.spec.ts`, test
`enforce：v2 拓扑/body 引用负例稳定拒收 RPC_V2_REF_* 且零写`.

Setup: a real rectangle sketch and a real v2 `extrude` (`paramsVersion:2` +
canonical digest). That write creates the document Naming ledger and one
`featureInstance` identity. The test then reads, through the page's `/ipc`
ECSql session (MS-side BIS truth):

- `LubanCAD.DocumentIdentity` → real `documentToken`;
- `LubanCAD.NamingLedger` → real `workspaceId = <Part Studio scope>` and real
  ledger element id;
- `getBodies` → one real `bodyKey` (BIS body element);
- the latest Hub changeset (real, index `1` in this run) for a truthful
  `versionRef` pin.

Each probe is a structurally valid v2 fillet insert (or a v2 `updateParams`
BodyRef) carrying one altered/missing/unknown ref. Results:

| Probe | Stable code | Zero write |
|---|---|---|
| EdgeRefV2 pinned to a mutated real `documentToken` | `RPC_V2_REF_CROSS_DOCUMENT` | yes |
| EdgeRefV2 pinned to another `workspaceId` | `RPC_V2_REF_CROSS_WORKSPACE` | yes |
| EdgeRefV2 pinned to Hub `changesetIndex + 1` (stale) | `RPC_V2_REF_STALE` | yes |
| EdgeRefV2 with an unknown canonical `bodyId` | `RPC_V2_REF_MISSING` (`.bodyId`) | yes |
| BodyRef (`mergeScope`) without `bodyKey` | `RPC_V2_REF_MISSING` (`.bodyKey`) | yes |
| BodyRef with real `bodyKey` + unknown canonical `bodyId` | `RPC_V2_REF_MISSING` (`.bodyId`) | yes |

Zero-write oracle (ECSql before/after every probe, MS-side BIS truth):

- Feature, `ParamsEnvelope`, `NamedRecord`, `DocumentIdentity`, `NamingLedger`,
  `TopologyBinding`, `LegacyNameMapping` and `NamingOperationReceipt` row counts
  are **unchanged**;
- the base feature keeps `paramsVersion=2` and legacy `Feature.params=""`;
- its single envelope keeps the exact pre-probe `paramsDigest` **and**
  `paramsJson` bytes (the rejected refs were never persisted);
- `getFeatureTree` row count is unchanged, the base row keeps the same digest,
  `paramsVersion=2`, `featureInstanceId` and params.

No new feature, envelope, identity, ledger, binding, mapping or receipt was
created by any rejected probe.

## 3. Positive canonical-ref scenario (NOT RUN — honest gap)

Spec: same file, test
`enforce：v2 fillet 携带 canonical edgeRefV2 + bodyKey 被接受并持久化（需真实身份生产者）`.

The test is fully implemented (create a v2 fillet with a canonical
`EdgeRefV2` + `bodyKey`, assert `paramsVersion=2`, envelope digest, refs
persisted only inside the single `ParamsEnvelope.paramsJson`, one
`featureInstance`, identity stable across a follow-up edit, then push + full
reopen). It **skips with a recorded reason** because the true stack currently
has no honest producer of canonical body/edge identity:

- after a real v2 extrude, `getBodies` returns one real `bodyKey` but **no
  `bodyId`** (`refVersion` absent);
- the Naming ledger contains **0 active `body` NamedRecords** and **0
  `TopologyBinding` rows** (and 0 `LegacyNameMapping` rows);
- implementation fact (`FeatureRpcImpl.resolveEdgeRef`, the product read
  surface consumed by the fillet pick tool): it returns only the legacy
  `{nodeId, entityId}` tuple, never an `EdgeRefV2`;
- the backend `V2RefAuthority` only **resolves** identities; it never allocates
  them. The only allocator, `NamingService.allocateTopologyBinding`, is reached
  by the StandaloneDb migration CLI (`NamingMigration` explicitly declares
  “StandaloneDb-only；无 RPC/UI/真栈”), not by any running-MS write path;
- therefore the web fillet creation path gates to blocked when picked edges do
  not already carry canonical refs, and there is no persisted v2 fillet row to
  edit either.

Measured probe recorded by the test before skipping:

```text
bodies=1 bodyKey=<BIS body element id> bodyRecords=0 getBodies.bodyId=<absent>
edgeBindings=0 legacyMappings=0 receipts=1 latestHubChangeset=1
reasons: no active body NamedRecord and getBodies.bodyId is absent;
         no active edge TopologyBinding for the body
```

A synthetic body/edge identity would fabricate ledger rows and violate the
no-invented-IDs rule, so this scenario is **NOT RUN**, not weakened. The same
gap makes `RPC_V2_REF_AMBIGUOUS` (duplicate body record/binding) and
“unknown edgeId with a valid body” unreachable on this stack: they are
**NOT RUN** for the same reason.

## 4. Shadow scenario (PASS)

Spec: same file, mode `shadow`; MS restarted with `RPC_V2_WRITE_MODE=shadow`.

- A legacy (v1) extrude still writes normally (stack/isolation control).
- v2 create, v2 `updateParams`, and the new v2 fillet payload carrying
  `edgeRefV2`/`bodyKey` are all rejected by the real RPC boundary with
  `RPC_V2_WRITE_SHADOW_ONLY`. The ref-bearing payload is rejected by the write
  gate before any Naming/ref authority resolution, so it cannot write.
- Before/after ECSql diff: feature count unchanged; zero `ParamsEnvelope`;
  zero `featureInstance` records; the legacy feature keeps its exact `params`;
  the feature tree is unchanged and contains no `paramsVersion=2` row.

## 5. Ref provenance layer (exactly where every value came from)

| Value | Layer |
|---|---|
| `bodyKey` / body lifecycle | Product `getBodies` RPC (real MS projection over BIS body elements) |
| `documentToken`, `workspaceId`, `ledgerId` | `LubanCAD.DocumentIdentity` / `NamingLedger` rows read by ECSql through the page's own `/ipc` session (MS-side BIS truth, the same db the RPC writes commit to) |
| Version pin | Latest changeset from the isolated Hub REST API (real; index `1` this run); stale probe uses `index + 1` |
| Unknown canonical `bodyId`/`edgeId` probes | Deliberately unresolvable `lbid_` + 32 hex values. They are **not** allocated by any writer, are never persisted, and exist only to exercise fail-closed rejection |
| Legacy `{nodeId,entityId}` in probe params | Placeholder tuple that never reaches evaluation because the ref authority rejects before warm/rebuild/`EditTxn` |
| Canonical `bodyId`/`edgeId` for a positive write | **Absent on this stack** (see §3) |

Diagnostic caveat: the RPC-boundary diagnostic
`rpc.applyFeatureOp.v2WriteAccepted` fires when the v2 declaration passes the
field gate, **before** the service ref authority runs. For ref-bearing probes it
is followed by `rpc.applyFeatureOp.v2RefRejected` with the stable code. It is
not, by itself, a final acceptance/commit signal.

## 6. Evidence artifacts

Directory `docs/architecture/AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07/`:

| File | Content |
|---|---|
| `enforce.json` / `enforce.log` | Playwright JSON + sanitized console log, enforce run (includes the real-source probe line and the skip annotation for the positive scenario) |
| `shadow.json` / `shadow.log` | Playwright JSON + sanitized console log, shadow run |
| `ms-enforce-v2ref-diagnostics.log` | MS `feature-diag` `v2WriteAccepted` / `v2RefRejected` / `v2Rejected` lines plus push/reopen |
| `ms-shadow-v2ref-diagnostics.log` | MS shadow `v2Write.rejected` / `v2Rejected` lines |
| `hub-changesets.log` | Isolated Hub changeset init/push completion lines |
| `environment.txt` | exact ports/env/images/commands/results, no secrets |
| `teardown.txt` | isolated teardown verification and live-stack non-interference |

Sanitization: the runner redacts tokens/absolute paths from the Playwright
files; the MS excerpts were filtered and sanitized to `<temp>`/`<user>`/`<repo>`
sentinels. No private repo paths, secrets or native build evidence are included.

## 7. Defects found

**None.** All negative probes returned the intended stable codes and zero
writes; the shadow gate rejected ref-bearing payloads before resolution; the
pre-existing v2 extrude create/update/push/reopen scenario still passed (MS push
changeset `index 2`, full reopen, oracles re-run). No backend/web product source
was changed by this run.

The only product-level observation is the missing identity producer described
in §3 (a capability gap, already recorded as open in the status docs), not a
regression in the ref authority itself.

## 8. NOT COVERED (do not promote)

- **Positive v2 topology/body-ref write** on the true stack: **NOT RUN** because
  no production writer allocates canonical body/topology identities (see §3).
- **Ambiguous binding / unknown-edge-with-valid-body**: NOT RUN for the same
  reason.
- **UI dialog/form submission** (including the fillet pick tool on a real
  selection); the test drives the product RPC client, not the dialog.
- **Shell creation** (shared `resolveFaceRef` still exposes no `FaceRefV2` read
  surface), **chamfer-specific payload shape** (it shares the
  `FilletEdgeRef`/`edgeRefV2` authority path but is not separately exercised),
  sketch v2 persistence, operation groups, `off` mode on the true stack.
- **Concurrent/multi-user sessions**, HTTP-surface v2 writes, Linux MS
  container, release artifacts/images, paired shared/backend/web release,
  durability beyond one push+reopen, checkpoint/Named Version behavior.
- The isolated Hub fresh-DB bootstrap workaround and Azurite presigned-host
  wiring remain environment notes, not product fixes.

No Gate, Stage, release, deployment or capability-ledger status is changed by
this evidence.
