# S5-06 feature-platform cross-consistency evidence (2026-12-10)

> Work-tree implementation + execution evidence only. This is **not** an S5-06
> completion/approval claim, does not change any capability status, does not
> wire CI, and does not move any Gate/Stage/release state.
>
> **2026-12-10 addendum**: the "does not wire CI" statement above is superseded
> for this verifier by `R-GOV-CI-GATE-WIRING-EVIDENCE-2026-12-10.md`; the
> verifier is now invoked from `.github/workflows/ci.yml` (local exit 0;
> **not yet executed on GitHub Actions**). All other statements here stand.

## 1. Scope

Adds a public, offline, deterministic, read-only verifier:

- `scripts/verify-feature-platform-consistency.mjs` — CLI.
  - `--root <dir>` (default: this checkout), `--json`, `--help`.
  - exit `0` = no `error` findings; `1` = cross-consistency data error;
    `2` = usage/input/configuration error (fail closed).
- `scripts/feature-platform-consistency/core.mjs` — pure checker core.
- `scripts/feature-platform-consistency/verify.test.mjs` — `node --test`
  suite (fixtures + CLI).

Cross-checks implemented:

1. **Overlay ↔ generated artifact drift** — rebuilds the manifest projection by
   reusing `scripts/feature-manifest/core.mjs` + `io.mjs`
   (`buildArtifact`), and compares canonical bytes, per-entry drift, stored
   `manifestHash`, `registryRootHash`, entry counts and the recomputed frozen
   set. This is equivalent to `generate-feature-manifest.mjs --check`
   semantics; no second generator was written.
2. **Manifest types ↔ capability ledger** — `feature.<type>` existence both
   ways, duplicate ids, family/onshapeEntry, status vocabulary, executable vs
   `gated`/`planned`/`excluded`/`blocked-*`, fake-`full` claims, and `full`
   rows without STATUS-DEFINITIONS evidence/refs.
3. **Manifest ↔ curated interface registry** — source interface ids exist and
   are non-X, stored per-row `contractHash` matches recomputation,
   `paramVersion` equals the min referenced `paramsVersion`, paramsSchema
   properties equal the union of registry field metadata, selection inputs map
   to registry `inputKind: selection`, `PartStudio` availability,
   `blockedFields` / needs-review rows (legal warning; error only for explicit
   executable/frozen claims), sketch section ids/hashes, row/count structure,
   and `reconciliation.status`.
4. **Required version/hash/count self-consistency** — manifest schema/version,
   contract anchor (`interfaceVersion`/`sharedPackageVersion`/`registryVersion`/
   `registryRootHash`), artifact header (`mode`/recipe/hash/counts/frozen),
   ledger `schemaVersion`/`sources`/`counts`/`sourceHash`, registry row counts
   (`126 = 122 non-X + 4 X`), and shared package version.
5. **Freshness / generated docs** — reuses
   `scripts/parity/lib/capability-ledger.mjs` `verifyLedger` for ledger source
   freshness, and the same module's `renderMarkdown` for
   `CAPABILITY-LEDGER.md` drift (warning).
6. **UI form signal** — scans `luban-cad/apps/web/src` (only) for
   `FeatureFormModel` / `getFeatureFormModel` consumers; zero consumers is an
   `info` finding, not an error.

Findings are structured `{code, severity: error|warning|info, path, message,
details?}` and deterministically sorted. Legal non-executable ledger states are
reported as `info` (`ledger.legal-gated`, `ledger.legal-blocked-*`,
`ledger.legal-excluded`, `ledger.legal-partial`), clearly separated from data
errors.

## 2. Non-goals / boundaries

- Did **not** modify `capability-ledger.json`, `CAPABILITY-LEDGER.md`,
  `part-studio-interface-registry.json`, `feature-manifest-overlay.json` or the
  generated feature manifest.
- Did **not** modify `apps/web`, `packages/shared`, the private backend, or any
  private source/evidence.
- Did **not** wire CI or change package scripts; CI wiring requires separate
  approval.
- Does not validate the private modeling-server registry, native/kernel
  behavior, live Onshape evidence, or web runtime gating (the existing web
  `capability-ledger.test.ts` remains the runtime-gating check).
- Does not execute the shared TypeScript runtime modules
  (`feature-manifest-runtime.ts`, `feature-definition-v1.ts`,
  `feature-params-schema.ts`); those remain covered by their own shared tests.
  This tool validates the public JSON artifacts and the public generators.
- `docs/parity/feature-depth-matrix.md` is a 2026-11-19 historical 20-type
  snapshot ("不作为当前类型清单"); it is not parsed by the machine check. The
  current 21-type list comes from the manifest/RPC contract.
- Manifest presence means "member of the 21-type executable contract set", not
  a `full` capability claim. `partial` is a legal executable state; only
  `gated`/`planned`/`excluded`/`blocked-*` contradict an executable entry.

## 3. Commands

```text
node scripts/verify-feature-platform-consistency.mjs
node scripts/verify-feature-platform-consistency.mjs --json
node --test scripts/feature-platform-consistency/verify.test.mjs
```

Supporting (pre-existing) checks re-run for this evidence:

```text
node scripts/generate-feature-manifest.mjs --check
node scripts/parity/verify-capability-ledger.mjs
node docs/parity/validate-registry.mjs
```

## 4. Real repository result (2026-12-10 work tree)

Command: `node scripts/verify-feature-platform-consistency.mjs`

**Exit code: 1** — one data error, no fake-full/orphan/duplicate/drift errors.

Counts: `1 error(s), 1 warning(s), 6 info finding(s)`.

Inputs as reported:

| Input | Values |
|---|---|
| Manifest | 21 entries; mode `shadow`; frozen `0/21`; `manifestHash sha256:4c9415d0…4f23b2`; `registryRootHash sha256:ed01cfdd…e76a` |
| Contract anchor | `interfaceVersion 1.90.0`; `sharedPackageVersion 1.0.0`; `registryVersion 0.1.0` |
| Ledger | 126 rows; 21 `feature.*` rows; statuses: `partial=73`, `gated=49`, `blocked-kernel=2`, `blocked-design=1`, `blocked-license=1`; all 21 executable FeatureTypes map to `partial`; stored `sourceHash 374d28da…1c1e` |
| Registry | 126 rows (`122` non-X + `4` X); `registryVersion 0.1.0`; `reconciliation=unreconciled`; all 16 referenced rows declare `PartStudio`; 0 `blockedFields`; `PartStudio/extrude` (shared by `extrude`/`faceExtrude`) is `live-required`, `PartStudio/move_face` is `doc-implied` |
| UI form scan | 339 web source files scanned; 0 consumers of `FeatureFormModel`/`getFeatureFormModel` |

Findings:

| Severity | Code | Meaning |
|---|---|---|
| error | `ledger.stale` | `verify-capability-ledger` reports `sourceHash` and `rows` drift; 44 ledger rows differ **only** in `contractRef` line numbers (e.g. feature rows `LubanFeatureRpcInterface.ts:326` → `:396`; constraint/entity rows `:1559` → `:1766`) because the shared RPC source grew by ~890 working-tree lines. No status changes. The ledger owner must regenerate `capability-ledger.json`/`CAPABILITY-LEDGER.md`. |
| warning | `registry.needs-review` | `PartStudio/extrude.evidenceStatus = live-required` (also referenced by `faceExtrude`; deduplicated by path). Legal, explicitly unreviewed state. |
| info | `ledger.legal-partial` | 21 executable FeatureTypes are `partial` (real implementation, not `full`). |
| info | `ledger.legal-gated` | 49 rows are legally `gated` (all `ui.*` in the current ledger). |
| info | `ledger.legal-blocked-kernel` | 2 rows: `sketch.externalRefs.intersect`, `ui.deleteFace`. |
| info | `ledger.legal-blocked-license` | 1 row: `ui.thicken`. |
| info | `ledger.legal-blocked-design` | 1 row: `sketch.externalRefs.silhouette`. |
| info | `ui.form-model-unconsumed` | `FeatureFormModel`/`getFeatureFormModel` has no web consumer; manifest-driven form consumption remains open (S5-08). |

Aggregate flags: `drift=false`, `fakeFull=false`, `orphans=false`,
`duplicates=false`. The only failure is generated-ledger freshness; the
semantic status data is internally consistent.

## 5. Test evidence

Command: `node --test scripts/feature-platform-consistency/verify.test.mjs`

**Result: 21/21 pass, 0 fail** (duration ~1s). Fixture coverage:

- valid real-repository baseline (0 cross-consistency errors);
- overlay drift vs generated projection; tampered artifact entry;
- orphan manifest type ↔ ledger; orphan feature ledger row;
- fake `full` claim over `partial`; executable manifest type over `gated`;
- unknown/non-executable state (`not-collected`) as an error;
- duplicate ledger id; duplicate manifest entry type;
- missing `manifestHash` / ledger `sourceHash` / ledger `counts`;
- ledger freshness error surfacing; markdown drift as warning;
- legal `gated`/`excluded`/`blocked-*` as info only;
- paramsSchema extra key vs registry field metadata; registry contract-hash
  drift; X-family registry reference;
- deterministic finding ordering;
- CLI exit 0 on a fresh temp fixture (freshly generated ledger),
  byte-identical repeated JSON output;
- CLI exit 1 on artifact drift; CLI exit 2 on a missing generator input.

## 6. Still open

- **UI form model is not consumed**: `getFeatureFormModel` remains an RPC
  declaration; no `apps/web` consumer; `FeatureDialog` is still handwritten
  (S5-08).
- **CI wiring is not done** and package scripts were not changed; wiring the
  verifier into CI needs separate approval.
- **Private registry/source is out of scope**: the private modeling-server
  feature registry/evaluator and private evidence are not checked by this
  public tool.
- **Ledger freshness was red at the initial run** (`verify-capability-ledger`
  exit 1); resolved mechanically by the main session after this evidence was
  first written — see §7 (0 status changes).
- **S5-06 is not complete/approved**: this is work-tree verification tooling +
  tests + evidence. No completion, Gate, Stage, release, capability-status or
  interface-freeze claim is made.

## 7. Addendum (2026-12-10 post-run mechanical maintenance)

After the initial §4 run, the main session regenerated the generated artifact
with `node scripts/parity/build-capability-ledger.mjs` — the exact remediation
the verifier names. Compared against a pre-run backup:

- 126 → 126 rows; **0 status changes**, 0 added, 0 removed;
- counts unchanged: `partial=73`, `gated=49`, `blocked-kernel=2`,
  `blocked-design=1`, `blocked-license=1`;
- only `contractRef` line references / `sourceHash` / Markdown rendering
  changed.

Re-run results:

- `node scripts/parity/verify-capability-ledger.mjs` → `capability ledger OK`
  (exit 0);
- `node scripts/verify-feature-platform-consistency.mjs` → **PASS**: 0 errors,
  1 warning (`registry.needs-review`), 6 info findings; `drift=false`,
  `fakeFull=false`, `orphans=false`, `duplicates=false`.

This is mechanical artifact-freshness maintenance, not a capability-status
change, approval, or S5-06 completion. The §4 result remains the historical
pre-regeneration state.

Subsequent 2026-12-10 contract growth (`deleteSketchV2`, design unavailable
envelope, v2 dimension expressions) made the generated ledger's `sourceHash`
stale again; the same mechanical regeneration was repeated each time
(126 → 126 rows, **0 status changes**, 0 added/removed), followed by
contract-bundle regeneration. Final checks: `verify-capability-ledger` OK,
`check-contract-bundle --mode ci` OK, `verify-feature-platform-consistency`
PASS (0 errors).

## 8. Addendum (2026-12-11 merge integration: contract-only FeatureType)

The public-branch merge brought the v1.88 `twistExtrude` contract (ADR-0026
Proposed) into the same tree as this verifier for the first time. The generated
ledger creates one row per `LubanFeatureType`, so it produced
`feature.twistExtrude` with the default `partial` status, while the executable
manifest remains the reviewed 21-type set (no registry/overlay entry exists for
this non-Onshape CadQuery-parity feature; the private evaluator/native op29
twist path is not wired). That combination was reported as
`ledger.orphan-feature-row`.

Resolution (integration data/tooling, **no new executable capability claim**):

- `docs/parity/capability-overrides.json` now records `feature.twistExtrude`
  as `planned` with explicit missing items (UI, executable manifest,
  evaluator/native wiring, true-stack e2e). The shared contract and web
  body-producing classification are real; the product capability is not.
- `scripts/feature-platform-consistency/core.mjs` now raises
  `ledger.orphan-feature-row` only when the feature ledger row claims an
  executable status (`full`/`partial`, STATUS-DEFINITIONS §1). A
  `gated`/`planned`/`blocked-*` contract-only row is reported through the
  existing `ledger.legal-*` info finding instead. This matches the verifier's
  own manifest-membership rule ("manifest = executable set").
- `scripts/feature-platform-consistency/verify.test.mjs` adds the
  contract-only-row case and updates the baseline count (21 executable
  entries, 22 feature ledger rows).

Re-run results (2026-12-11 work tree):

- `node scripts/parity/build-capability-ledger.mjs` → 127 rows
  (`partial=73`, `gated=49`, `blocked-kernel=2`, `blocked-design=1`,
  `blocked-license=1`, `planned=1`);
- `node scripts/parity/verify-capability-ledger.mjs` → OK;
- `node scripts/verify-feature-platform-consistency.mjs` → **PASS**
  (0 errors, 1 warning, 7 info; `orphans=false`);
- `node --test scripts/feature-platform-consistency/verify.test.mjs` →
  22/22 pass.

This does not approve ADR-0026, promote `twistExtrude` to the executable
manifest, change any capability to `full`, or move any Gate/Stage/release
state.
