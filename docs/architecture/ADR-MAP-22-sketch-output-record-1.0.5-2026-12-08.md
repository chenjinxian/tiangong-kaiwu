# ADR-MAP-22 — SketchOutputRecord `LubanCAD 1.0.5` additive envelope

> **Status: Accepted contract (Owner D-2026-12-08-04, owner-acting; not an
> independent ARB/Security/Legal review).** Implementation is a private,
> default-off slice. This ADR records the approved schema/property contract; it
> is not a public RPC/Web/native change, not a release, and not Gate/Stage
> evidence.
>
> Date: 2026-12-08.
> Scope: additive `LubanCAD 1.0.5` EC generation for
> `LubanCAD.SketchOutputRecord`, its versioned payload, strict JSON/size policy,
> 1.0.4 row migration/rollback, and the strict downstream gate read path.
> Supersedes nothing. Amends no existing frozen public DTO.
>
> **Gate unchanged: G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** License items (ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs)
> remain blocked.

Related: `ADR-MAP-03` (persistent identity), `ADR-MAP-05` (sketch domain /
solver-neutral contract), `ADR-MAP-06` (Query/Selection), `ADR-MAP-09`
(CommandJournal/undo), `ADR-MAP-15` (sketch implementation/migration),
`ADR-MAP-21` (Sketch v2 persistence), `ADR-G2-07` (region identity),
`SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`,
`AG1-OWNER-DECISIONS-2026-12-07.md` §10,
`SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`.

---

## 1. Decision

1. Extend the shipped `LubanCAD 1.0.4` EC generation additively with a new
   `LubanCAD 1.0.5` generation that adds **only four** properties to the
   existing `LubanCAD.SketchOutputRecord` `ElementUniqueAspect`:
   `outputRecordVersion`, `solvedHash`, `outputRevision`, `recordJson`.
2. Store the approved output-record envelope as one canonical JSON payload
   (`recordJson`) plus three indexed pin columns. No second design/geometry
   store is introduced; the output remains a disposable derived cache.
3. Enforce mode may write the envelope only when the document exposes the
   complete 1.0.5 schema. Without it, enforce mode fails closed with
   `sketch/output-record-schema-unavailable` and performs zero writes. The
   default output mode remains `off`.
4. The downstream gate reads 1.0.5 records strictly (canonical payload +
   exact pin mirrors) and reads 1.0.4 stub rows only in a compatibility
   `legacy-stub` mode that is never consumable as v2 output.
5. The explicit maintenance migration from 1.0.4 preserves every existing
   output row and design fact; rollback is by pre-migration file copy (iTwin
   schema imports are additive and cannot be downgraded in place).

## 2. EC schema

### 2.1 Generation and additivity

- `LubanCAD` generation `1.0.5` (`01.00.05` in ECXML), additive over `1.0.4`.
- The 1.0.5 XML is derived mechanically from the 1.0.4 XML: the only changes
  are the schema version and the four properties below. Every other
  class, property, relationship, multiplicity and alias is byte-identical.
- The admin/consistency test asserts that stripping the four property lines and
  restoring the version from the 1.0.5 XML yields the 1.0.4 XML exactly.
- `SketchOutputRecord` remains `bis:ElementUniqueAspect`, owned 1:1 by
  `Sketch` through `LubanCAD.SketchOwnsOutputRecord` (unchanged).

### 2.2 Retained 1.0.4 properties (unchanged)

| Property | Type | Notes |
|---|---|---|
| `outputId` | string | Compatibility column. 1.0.5 writers set `out_` + the first 32 lowercase hex of `outputHash`; it is not an identity authority. |
| `sketchId` | string | Canonical document-scope `lbid_`; must equal the `Sketch` row and embedded output. |
| `sketchRevision` | int | Design revision pin; must equal the row and embedded output. |
| `designHash` | string | `sha256:<64 lowercase hex>` design pin. |
| `outputEligible` | boolean | Mirror of `output.validity.outputEligible` (never a second authority). |
| `outputHash` | string | Canonical payload/integrity/cache key (`sha256:<64 lowercase hex>`). |
| `extractorVersion` | string | Profile extractor generation. |
| `artifactLocator` | string | Retained for forward compatibility. 1.0.5 records are inline-only and write the empty string; no CAS/artifact store is approved or claimed. |
| `createdAt` | string | ISO-8601 UTC server timestamp. |

### 2.3 Additive 1.0.5 properties

| Property | Type | Notes |
|---|---|---|
| `outputRecordVersion` | string | Payload version for gate dispatch. Current value: `sketch-output-record-v1`. Unknown values fail closed (`unsupported-version`); they are never guessed or coerced. |
| `solvedHash` | string | Final-design solve pin, `sketch-solved-v1:<16 lowercase hex>`. Must equal `recordJson.solvedHash` / `output.validity.solvedHash`. |
| `outputRevision` | int | Advisory per-sketch output cache generation (positive safe integer). Never a stale-base pin; authoritative validity uses `sketchRevision` / `designHash` / `solvedHash` / `outputHash`. |
| `recordJson` | string | Canonical `SketchOutputRecordV1` JSON. Strict policy and 8 MiB limit below. |

### 2.4 `recordJson` envelope (property names)

`SketchOutputRecordV1` (payload version `sketch-output-record-v1`) contains:

- `outputRecordVersion`, `scope` (fully pinned `PersistedRefScope`),
  `sketchId`, `sketchRevision`, `designHash`, optional `designJournalSeq`
  (provenance only), `outputRevision`;
- `outputHash`, `solvedHash`, `solveEnvelope` (`status`, `dof`, `solverId`,
  `solverVersion`, `solverLengthTolerance`, `solverAngleTolerance`, `seed`,
  optional `configId`);
- `extractorVersion`, `profileTolerances`
  (`geometricClosureTolerance`, `areaTolerance`), `unitSystem`
  (`length:"mm"`, `angle:"rad"`), `outputEligible`,
  `extractionState:"complete"|"partial"`, `producerVersion`;
- embedded shared `SketchOutput` (`scope`, `sketchId`, `sketchRevision`,
  `designHash`, `entities`, `vertices`, `curves`, `regions`, `wires`,
  `diagnostics`, `validity`);
- `createdAt`, optional `createdBy`, `updatedAt`, `updatedBy`.

Region identity remains `output.regions[*].regionId` (NamingService-persisted
identity + signature matcher). The record stores no second region array and no
second design/geometry store. `outputHash` is canonical JSON over the record
version, producer/extractor versions, tolerances, units and the shared output
(scope/geometry/validity), excluding `outputRevision`, diagnostics free text,
timestamps, journal seq and actor fields.

## 3. Versioning rules

Two independent versions exist and must not be conflated:

| Version | Carrier | Rule |
|---|---|---|
| EC generation | `LubanCAD` schema `1.0.5` | Exactly recognized by the writer/gate. A higher/unknown schema fails closed; no new reader is implied by this ADR. |
| Payload version | `outputRecordVersion` column + `recordJson.outputRecordVersion` | Only `sketch-output-record-v1`. Unknown payload versions => `sketch/output-unavailable` reason `unsupported-version`. |
| Producer / extractor | `producerVersion` / `extractorVersion` | Must equal the build's supported values; mismatch => `unsupported-version`. |
| Advisory generation | `outputRevision` | Advisory cache counter only; never used for stale-base or cross-sketch ordering. |

## 4. Strict JSON, unknown-key and size policy

1. **Byte-canonical JSON.** `recordJson` must be exactly
   `sketchCanonicalJson(parsed)`: UTF-8, no insignificant whitespace, keys
   sorted by code unit, arrays in declared order, `undefined` omitted, finite
   numbers only. Because canonical re-serialization has exactly one key per
   object, duplicate JSON keys, key reordering and whitespace fail closed.
2. **Plain data only.** The parsed root must be a plain object; no accessors,
   proxies or non-data values survive the shared/private validators.
3. **Unknown-key rejection.** Unknown keys are rejected at every
   record-envelope level: record root, `solveEnvelope`, `profileTolerances`,
   `unitSystem`, embedded `output`, and `output.validity`. The embedded
   `SketchOutput` must also pass the shared strict `validateSketchOutput`
   contract. Unknown keys are never ignored or passed through.
4. **Strict field formats.** `lbid_` IDs, `sha256:<64 lowercase hex>` hashes,
   `sketch-solved-v1:<16 lowercase hex>` solved hashes and ISO-8601 UTC
   timestamps are regex-validated. Booleans/numbers are never coerced.
5. **Pin mirrors.** For a stored 1.0.5 row, these columns must equal the
   payload exactly: `outputRecordVersion`, `sketchId`, `sketchRevision`,
   `designHash`, `outputEligible`, `outputHash`, `extractorVersion`,
   `solvedHash`, `outputRevision`, `createdAt`. A row that claims any 1.0.5 pin
   without `recordJson` is `invalid-envelope`, never a 1.0.4 stub.
6. **Size limit.** `recordJson` is limited to **8,388,608 bytes (8 MiB)**
   UTF-8. The limit is checked before JSON parsing on read and before writing;
   exceeding it fails closed (`invalid-envelope` with `{size, limit}` detail).
   The canonical record size (including all pins) is also checked by the
   validator before write.
7. **No fake output.** `outputHash` is recomputed on read and compared; any
   tamper, non-canonical payload or mirror mismatch fails closed. The writer
   performs an in-transaction read-back through the same strict reader before
   commit.

## 5. Write-path semantics (enforce mode)

- Output mode: `SKETCH_V2_OUTPUT_MODE=off|shadow|enforce`; missing/blank =
  `off`; illegal values throw. **Default remains `off`.**
- `shadow`: compute/validate the prospective envelope with **zero writes**
  (including zero RegionId allocation). Not-yet-allocated RegionIds use a
  deliberately non-canonical `shadow:` preview.
- `enforce`: write only when detection finds the exact 1.0.5 generation plus
  `SketchOutputRecord` with all four properties; otherwise return
  `sketch/output-record-schema-unavailable`, `wrote:false`, zero output write.
- The write is a second internal transaction, after the design commit:
  1. re-read the design pins inside the transaction; if the design advanced,
     fail `sketch/base-stale` with zero output write;
  2. refuse >1 existing output aspects (ambiguous) instead of choosing;
  3. allocate/reuse RegionIds through NamingService in the same transaction;
  4. build the output/record with the final RegionIds, validate, replace the
     single aspect atomically, strict read-back, then commit;
  5. same pins + same `outputHash` and no new RegionId allocation => zero-write
     idempotent success.
- Design failure never follows from output failure: the design stays committed;
  downstream remains `sketch/output-unavailable`. The output write never
  advances `sketchRevision`, never writes `Sketch.params`/native geometry, and
  is not a user undo unit.
- The explicit 1.0.5 target is default-off
  (`SKETCH_OUTPUT_RECORD_V105_ENABLED`, `1`/`true` only; or an explicit
  maintenance option). Enabling it makes the process target 1.0.5, so existing
  1.0.3/1.0.4 documents are read-only until the explicit migration runs. This
  ADR does not enable it in production.

## 6. Gate read compatibility

| Stored row | Read result | Downstream consumption |
|---|---|---|
| 1.0.5, single row, canonical payload, mirrors exact, solved + eligible | `ok`, format `envelope-v1` | Allowed after pin/scope/hash checks; region errors only after the gate. |
| 1.0.5 under-constrained | `ok` read, `outputEligible:false` | `sketch/output-unavailable` reason `under-constrained`. |
| 1.0.5 failed/over/ineligible/tampered/stale/unsupported | failure | `sketch/output-unavailable` with structured reason (`not-solved`, `under-constrained`, `invalid-envelope`, `stale-revision`, `stale-design-hash`, `solve-mismatch`, `scope-mismatch`, `unsupported-version`, ...). |
| Row claims 1.0.5 version/pins but has no `recordJson` | `invalid-envelope` | Blocked; no stub fallback. |
| 1.0.4 stub (no envelope columns) | `ok`, format `legacy-stub` | **Not consumable.** The strict consumer assertion fails `sketch/output-unavailable` reason `unsupported-version`; a compatibility inspection option only (`allowLegacyStub`). |
| No row / >1 row | failure | `output-missing` / `output-duplicate`; never pick by order/revision. |
| Legacy `paramsVersion` absent/1 | outside gate (`applicable:false`) | Existing legacy read paths; no v2 output is fabricated. |

The top-level stable code remains `sketch/output-unavailable` (S-01/RT-04);
reasons are structured diagnostics. A v2 row never falls back to legacy
`Sketch.params` solved geometry, even when such data exists.

## 7. Migration and rollback

### 7.1 Explicit 1.0.4 -> 1.0.5 migration

- Preconditions: source schema exactly `1.0.4` with the complete M3 sketch v2
  plane, or already `1.0.5` with the four properties (idempotent no-op).
  `1.0.3` must first use the existing explicit 1.0.4 migration; higher/unknown
  schemas and pre-M3 1.0.4 documents are rejected.
- Operation: additive schema import + current `DocumentVersion` record write
  (same maintenance semantics as the existing explicit version migration).
- **No row rewrite.** Every existing `SketchOutputRecord` aspect keeps its
  `ECInstanceId`; the migration inventories rows before/after and fails if any
  row appears, disappears or changes id. 1.0.4 rows gain null 1.0.5 columns and
  remain readable only as `legacy-stub`; they are never promoted, repaired,
  deleted or reinterpreted as envelopes.
- **No output generation.** Migration never solves or extracts; output remains
  absent until an explicit producer run after the design is committed.
- Idempotent: a second run is a no-op that re-verifies the current record.

### 7.2 Rollback

- iTwin schema imports are additive; there is no in-place downgrade. The
  supported rollback is restoring the pre-migration iModel/briefcase file copy
  (taken while the document is closed), then reopening at 1.0.4.
- Alternative fail-closed posture: stop the output producer and leave the
  schema in place. 1.0.4 stubs remain non-consumable. A build that predates
  this reader must not consume 1.0.5 rows as output; because this slice is
  default-off and unreleased, the operational rollback for older builds is the
  restored file copy (or a backup), not serving the upgraded document with an
  older binary.
- Rollback must never delete v2 design facts or `Sketch.params`.
  `RegionId` matcher/lineage persists independently of the disposable output
  cache.
- After rollback, downstream v2 consumption stays blocked
  (`sketch/output-unavailable`); no legacy params fallback.

## 8. Tests (isolated, default off)

Public-safe test categories executed in the private implementation slice
(StandaloneDb / pure unit; no live stack):

1. **Schema additivity/presence:** 1.0.5 XML equals 1.0.4 after stripping the
   four properties and restoring the version; a 1.0.5 schema missing them has
   `envelopeAvailable=false`, and initialization/import refuses to call it
   current with zero writes.
2. **Envelope strictness (pure):** canonical parse; whitespace/reordered/
   duplicate-key rejection; 8 MiB limit; unknown-key rejection; version
   dispatch; column mirror mismatches; solvedHash/validity mismatch;
   under/failed semantics; legacy row classification.
3. **Write/round-trip (isolated iModel):** enforce writes exactly one envelope,
   gate reads `envelope-v1` with the same hash/pins, design row/aspect and
   legacy snapshot unchanged; second enforce is a zero-write no-op; shadow is
   zero-write on both 1.0.4 and 1.0.5; cold reopen reads the envelope and does
   not re-solve; tampered payloads are rejected and repaired by a new explicit
   enforce pass; 1.0.4 enforce still fails closed
   (`sketch/output-record-schema-unavailable`, zero write).
4. **Migration/rollback (isolated iModel):** 1.0.4 -> 1.0.5 preserves row
   counts/ids/properties and design pins; idempotent second run; 1.0.3 source
   rejected with zero writes; restoring the pre-migration file copy returns a
   working 1.0.4 document with design/stub intact.
5. **Gate compatibility:** 1.0.4 stub readable but not consumable
   (`unsupported-version`); claims without payload fail; 1.0.5 ineligible
   records return the structured reasons.

Observed in this slice:

- 4 targeted private suites: **52 tests passed**.
- 13 related private regression suites (version gate, naming, params, sketch
  design/migration, projection): **219 tests passed**.
- Full private backend suite: **4002 passed / 1 expected fail / 25 skipped**
  across 337 files. One unrelated native geometry save-guard comparison failed
  under full parallel load and passed **14/14 on isolated re-run**; it is
  reported as an unrelated native/IPC-ish flake, not as a green full-suite
  claim. No sketch-output test failed.
- **NOT RUN:** live/isolated true-stack e2e, RPC/Web/UI, native geometry,
  production solver/worker, concurrency/multi-user, performance/large-sketch
  budgets, CAS/artifact store.

## 9. Non-claims

- No public RPC, shared DTO, `interfaceVersion`, freeze/bundle, Web/UI,
  native/geometry or solver changes. No paired release.
- No production enablement: output mode defaults off; the 1.0.5 target is
  explicit maintenance-only. No Gate/Stage/release status change.
- The output record is a disposable derived cache, not a design fact or a
  second geometry store; it is never written back into `Sketch.params`, native
  geometry streams or a second model library.
- 1.0.4 rows are not retroactively valid output; no automatic backfill,
  migration-on-read or in-place repair.
- `artifactLocator` remains empty; no CAS/artifact/tenant/ACL/GC claims.
- This ADR does not implement the separately approved shared-vertex identity
  amendment (ADR-MAP-05/15/21) and does not change extraction/solver behavior.
- No cross-solver-version bit-level equality claim; determinism remains
  same-version/seed/tolerance only.
- Owner-acting approval is not independent ARB/Security/Legal review; schema
  review findings and public contract freeze remain separate processes.
- Private implementation facts are category-level references; this public ADR
  is not independent verification of private test evidence.

## 10. References

- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/AG1-OWNER-DECISIONS-2026-12-07.md` §10 (D-2026-12-08-04)
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-G2-07-sketch-region-identity.md`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
