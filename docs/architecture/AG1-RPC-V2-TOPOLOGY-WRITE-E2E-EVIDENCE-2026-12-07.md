# AG1 RPC v2 topology write-time seed — true-stack e2e evidence (2026-12-07)

> **Scope warning.** This document records the isolated true-stack run of the
> owner-approved write-time first-reference seed (D-2026-12-07-04, OD-IP-1..4).
> It is **not** a Gate, Stage, release, product-capability or paired-release
> claim. G0 NO-GO / G1 0/15 / Stage 1 not started, the RPC v2 interface freeze
> and the default-off posture (`RPC_V2_WRITE_MODE=off`,
> `VITE_RPC_V2_WRITE_MODE=off`) are unchanged. The live stack was not touched.

## 1. What was run

| Scenario | Isolated MS mode | Web flag | Result |
|---|---|---|---|
| enforce | `RPC_V2_WRITE_MODE=enforce`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=enforce` | **PASS** (`4 passed`, `1 skipped`, `0 unexpected`, `0 flaky`) |
| shadow | `RPC_V2_WRITE_MODE=shadow`, `NAMING_V2_ENABLED=true`, `RPC_V2_FIELDS_MODE=enforce` | `VITE_RPC_V2_WRITE_MODE=shadow` | **PASS** (`2 passed`, `3 skipped`, `0 unexpected`, `0 flaky`) |

- Enforce passed: the Playwright `setup` project, the v2 extrude
  create/update/push/reopen scenario, the topology/body-ref negative zero-write
  scenario, and the **new positive first-reference seed fillet scenario**.
  Skipped: the shadow-mode test (wrong mode, by design).
- Shadow passed: `setup` and the shadow zero-write scenario (which submits a v2
  create, a v2 update and a v2 fillet carrying `edgeRefV2`, all rejected with
  `RPC_V2_WRITE_SHADOW_ONLY`). Skipped: the three enforce-mode tests.
- Raw JSON durations: enforce `42_231.093 ms`, shadow `19_083.823 ms`.
- Harness: real Chromium, real Vite dev server, real isolated imodelhub, real
  `modeling-server` **host process built from the modified private source**
  (not artifact, not StandaloneDb), the page's own authenticated `/ipc`
  WebSocket session, and a real briefcase/iModel.
- Compose project `tkv2-topowrite-20261207c`, isolated ports
  `15310/15400/15401/15402/11500-11502/11080`.
- Code state: public `HEAD=6ed36f4bad` plus its pre-existing working tree; the
  private backend `HEAD=7975b06` plus the uncommitted RPC v2 write/ref,
  body-identity and topology-seed slices, rebuilt with `npx tsc` (exit 0).
- Exact env/commands/images: `environment.txt` in this directory.

## 2. Positive first-reference seed scenario (PASS)

Spec: `luban-cad/apps/web/e2e/rpc-v2-write.spec.ts`, test
`enforce：v2 fillet 首写 seed → 后端同事务分配 canonical edgeRefV2 + binding；跨 push/重开保持`.

Setup: a real rectangle sketch and a real v2 `extrude` (`paramsVersion:2` +
canonical digest) create a real body. Through the page's own product RPCs:

1. `getBodies` returns a real `bodyKey` **and** a real `bodyId`
   (`lbid_...`), produced by the v2 body identity writer.
2. The dev-only `window.__lubanE2EExamples.readEdgeHandles` hook enumerates a
   real body edge (`subEntityId=1073741825`).
3. The product `resolveEdgeRef` RPC converts it to the legacy kernel locator
   `edge=(n1,e1)` — the honest first-reference seed.
4. The checked-in web build's central gate allows the exact seed payload
   (`paramsVersion:2` + digest over `{edge, bodyKey}`; no canonical ref).
5. The backend `insertFeature` verifies the seed against native op36, allocates
   exactly one `TopologyBinding` in the same FeatureOp transaction and persists
   effective params next to the seed.

Measured oracles (MS-side BIS truth via the page's `/ipc` ECSql session):

| Oracle | Result |
|---|---|
| `Feature.paramsVersion` | `2`; legacy `Feature.params=""` (no second geometry store) |
| `ParamsEnvelope` | exactly 1; digest covers the **effective** rewritten params (`sha256:9d9f7b52…`), not the wire seed digest |
| Envelope params | legacy `edge=(n1,e1)` + `bodyKey` kept; canonical `edgeRefV2` appended (`kind:"edge"`, real `bodyId`, bindingKey as `edgeId`) |
| Naming ledger | exactly 1 active edge `TopologyBinding` for the body/kind; `binding=lbid_be85e216626f13bc05876c4a92315945`, `outputRevision=1` (the base extrude's real document revision) |
| featureInstance identity | exactly 1 active record; stable across edit |
| Follow-up edit | `updateParams` with the producer-persisted canonical ref accepted; same identity, same binding, digest updated |
| Push + full reopen | params/canonical ref/binding/outputRevision all survived |

No client-side ID synthesis, no synthetic binding key, no constant revision.

## 3. Negative zero-write scenario (PASS)

The pre-existing six probes still fail closed with stable codes and a
before/after ECSql diff showing zero Feature/ParamsEnvelope/NamedRecord/
DocumentIdentity/NamingLedger/TopologyBinding/LegacyNameMapping/
NamingOperationReceipt writes:

| Probe | Stable code |
|---|---|
| EdgeRefV2 pinned to a mutated real `documentToken` | `RPC_V2_REF_CROSS_DOCUMENT` |
| EdgeRefV2 pinned to another `workspaceId` | `RPC_V2_REF_CROSS_WORKSPACE` |
| EdgeRefV2 pinned to Hub `changesetIndex + 1` (stale) | `RPC_V2_REF_STALE` |
| EdgeRefV2 with an unknown canonical `bodyId` | `RPC_V2_REF_MISSING` |
| BodyRef (`mergeScope`) without `bodyKey` | `RPC_V2_REF_MISSING` |
| BodyRef with real `bodyKey` + unknown canonical `bodyId` | `RPC_V2_REF_MISSING` |

The shadow run rejects v2 create/update/fillet-with-`edgeRefV2` with
`RPC_V2_WRITE_SHADOW_ONLY` and zero feature/envelope/identity writes; a legacy
v1 extrude in the same session still writes normally.

## 4. Shadow scenario (PASS)

MS restarted on the same isolated ports with `RPC_V2_WRITE_MODE=shadow`.
Before/after ECSql diff: feature count unchanged; zero `ParamsEnvelope`; zero
`featureInstance` records; the legacy feature keeps its exact `params`; the
feature tree contains no `paramsVersion=2` row.

## 5. Defects / harness findings

- **No product defect.** The first enforce attempt failed in the Playwright
  harness because `ParamsEnvelope.ParamsJson` stores
  `{paramsVersion, params, paramsDigest}` and the positive test parsed
  `edges` at the top level. The spec now unwraps `params` via
  `envelopeParamsOf`; the measured rerun passed. The MS-side ECSql/briefcase
  already contained the canonical refs and the binding during the failed run.
- Observation (by design, documented): `resolveEdgeRef` canonical readback is
  **revision-scoped** — it returns `EdgeRefV2` only when the body's current
  source output revision equals the binding's revision. After the reference
  feature executes, the body source advances to that feature, so the read
  surface falls back to legacy-only and the next reference is a new seed at the
  new revision (BIS per-output-revision identity). The readback is unit-tested
  in StandaloneDb (`FeatureRpcImpl.v2TopologySeed.test.ts`).

## 6. Evidence artifacts

Directory `docs/architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07/`:

| File | Content |
|---|---|
| `enforce.json` / `enforce.log` | Playwright JSON + sanitized console log, enforce run (includes the real seed line, binding/outputRevision and effective digest) |
| `shadow.json` / `shadow.log` | Playwright JSON + sanitized console log, shadow run |
| `ms-enforce-v2ref-diagnostics.log` | MS `feature-diag` `v2WriteAccepted` / `v2RefRejected` / `v2Rejected` and fillet evaluation lines |
| `ms-shadow-v2ref-diagnostics.log` | MS shadow `v2Write` / `v2Rejected` lines |
| `hub-changesets.log` | Isolated Hub changeset init/push completion lines |
| `environment.txt` | exact ports/env/images/commands/results, no secrets |
| `teardown.txt` | isolated teardown verification and live-stack non-interference |

Sanitization: the runner redacts tokens/absolute paths from the Playwright
files; MS excerpts were filtered and sanitized to `<temp>`/`<user>`/`<repo>`
sentinels. No private repo source paths, secrets or native build evidence are
included.

## 7. NOT COVERED (do not promote)

- UI dialog/form submission on the real selection surface; the test drives the
  product RPC client and the checked-in gate module, not a dialog click path.
- Shell-face first-reference seeds on the true stack (backend support is
  StandaloneDb-tested; the web shell creation surface is still blocked because
  `resolveFaceRef` exposes no `FaceRefV2`).
- Multi-target fillet seeds, ambiguous/tombstoned binding races on the true
  stack (covered by StandaloneDb unit/SDK tests, not by this e2e).
- Body consume/delete tombstone, pattern/mirror derived bodies, copy/fork remap
  (OD-IP-5 deferred).
- The explicit `FeaturePort`/`OutputRevision` BIS element (design-only; the
  minimal authority is `DocumentIdentity.jsonProperties` and must be migrated
  when the schema ADR lands).
- sketch v2 persistence, operation groups, `off` mode on the true stack,
  concurrent/multi-user sessions, HTTP-surface v2 writes, Linux MS container,
  release artifacts/images, paired shared/backend/web release, durability
  beyond one push+reopen, checkpoint/Named Version behavior.

No Gate, Stage, release, deployment or capability-ledger status is changed by
this evidence. X-07 / X-30 / X-31 / X-32 remain open.
