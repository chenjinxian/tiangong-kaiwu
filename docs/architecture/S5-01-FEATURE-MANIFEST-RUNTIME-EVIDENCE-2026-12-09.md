# S5-01 Feature Manifest Runtime Consumer — Evidence (2026-12-09)

> Status: **internal shared implementation slice; default off; not wired; not frozen; not released; not committed.**
> This document records evidence for the S5-01 shared runtime consumer/validator only.
> It does not claim S5 completion, manifest freeze, enforce enablement, Onshape 1:1,
> a Gate/Stage change, or a release.

## 1. Scope and authorization

- Owner directive 2026-12-09: implement S1/S2/S3/S5/S7 against the target architecture
  with default off + evidence, without skipping AIRR/ADR; S5 covers Feature Manifest /
  paramsVersion / the 21 executable types.
- This slice implements only the **shared runtime consumer/validator for S5-01**
  (internal, not exported, no RPC, no enforce).
- Authority remains `scripts/generate-feature-manifest.mjs` +
  `scripts/feature-manifest/core.mjs`. `@luban-cad/shared` only **consumes** the
  checked-in generated artifact; it is not a second authoring source.
- Governing ADR: `docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md`
  (MF-A, `feature-manifest-canonical-json/v2`, `contractAnchor`, handshake
  `off/shadow/enforce`, `sketchManifest` included in the hash, missing hash = mismatch,
  shadow warns only, enforce not before G1 + S-G2-01 + ARB/Owner).
- AIRR row: `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md` §3.2 `S5-01`.

## 2. Files

Added (no other file modified for this slice):

| File | Role |
|---|---|
| `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts` | Internal strict parser, v2 canonical hash, pure handshake evaluator |
| `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.test.ts` | 37 unit/contract tests |
| `docs/architecture/S5-01-FEATURE-MANIFEST-RUNTIME-EVIDENCE-2026-12-09.md` | This evidence document |

The working tree already contained unrelated modifications from other pending slices
(e.g. `src/index.ts`, `tsconfig.test.json`, and the generated artifact's
`interfaceVersion`/`manifestHash` update to 1.90.0). This slice did not touch them.

Deliberately **not** changed:

- `luban-cad/packages/shared/src/generated/feature-manifest.json` (generated authority)
- `src/modeling/index.ts`, `src/index.ts` (no barrel export)
- `src/rpc/LubanFeatureRpcInterface.ts`, `src/rpc/v2-fields.ts`
- `tsconfig.test.json` and any build configuration
- contract bundle / contract-freeze / RPC validator freeze / `interfaceVersion`
- `docs/README.md`, `V2-ONLY-EXECUTION-PLAN`, `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN`

## 3. Implemented behavior

### 3.1 Strict structural parser (`unknown` input, fail-closed)

- Artifact top level whitelist: `_generated`, `manifestSchemaVersion`,
  `manifestVersion`, `contractAnchor`, `entries`, `migrations`, `sketchManifest`.
  `_generated` is validated (`hashNormalization` must be v2 if present;
  `manifestHash` must be hash-shaped) and is never part of the canonical hash input.
- The expected FeatureType set is **caller-supplied** (`expectedTypes`); this module never
  derives it from the artifact. 21/21 today; duplicate, missing and orphan types fail
  closed.
- Entry field whitelist (17 fields): `type`, `source`, `paramVersion`, `paramsSchema`,
  `formSchema`, `inputs`, `outputs`, `structuralKeys`, `evaluatorKey`, `preview`, `risk`,
  `hitl`, `toolSpec`, `aiSpec`, `capability`, `i18nKey`, `tests`.
- `source.interfaceIds` non-empty, unique; `source.contractHash` must cover exactly those
  interfaceIds with `sha256:<64 lowercase hex>`; `source.registryVersion` must equal
  `contractAnchor.registryVersion`.
- `paramsSchema`: `$id` must equal
  `urn:lubancad:feature:<type>:params:v<paramVersion>`; `type: "object"`;
  non-empty `properties`; `paramsVersion` property pinned by integer `const` equal to
  `paramVersion`; `required` contains `paramsVersion`; `additionalProperties: false`.
  Deep JSON Schema keywords are retained for hashing but are **not** validated by a
  JSON Schema engine (see §7).
- Form fields, `inputs[].paramKey` and `structuralKeys[].key` must reference existing
  `paramsSchema.properties`; `targetBodyId`/`targetBodyIds` are rejected as envelope keys.
- Uniqueness: entry `type`, `toolSpec.commandId`, `aiSpec.toolName`, test ids, output
  `portId`, form field names, migration `(type, from, to)`, interfaceIds.
- Invariants: `paramVersion` integer >= 0; outputs non-empty; structural keys non-empty;
  tests non-empty and include `dsl` + `negative` kinds; `risk: "destructive"` requires
  `hitl: "preview+confirm"`; `capability.key === toolSpec.commandId`;
  `migrations[].to === from + 1`.
- Optional `sketchManifest`: `status` in `not-frozen|frozen`, SemVer `registryVersion`,
  non-empty unique `interfaceIds`, `contractHash` covering exactly those ids.
- Diagnostics are structured `{code, path, message}` (`manifest-runtime/*`);
  `parseFeatureManifestArtifact` throws the first diagnostic as
  `FeatureManifestRuntimeError`.

### 3.2 Canonical JSON and `manifestHash` v2

- Mirrors `scripts/feature-manifest/core.mjs` (`canonicalManifestJson` /
  `computeManifestHash`) byte-for-byte:
  entries sorted by `type`; each `source.interfaceIds` sorted; `migrations` sorted by
  `(type, from, to)`; objects serialized with UTF-16 code-unit key order; strings NFC and
  lone-surrogate-free; finite numbers only; `-0` -> `0`; unknown/optional fields omitted
  rather than `null`.
- `sketchManifest` is included whenever present and omitted when absent; there is no
  mode that excludes it from the hash. `contractAnchor.registryRootHash` is included.
- SHA-256 uses the existing browser-safe `sha256Hex` from `src/modeling/query.ts`;
  no `node:crypto` import.
- Golden recomputation against the checked-in shadow artifact:

| Fact | Value |
|---|---|
| Artifact | `luban-cad/packages/shared/src/generated/feature-manifest.json` |
| Recorded `_generated.manifestHash` | `sha256:4c9415d02335c0a901ab96286f0e5b200366748cc6df24f9744c948eaa4f23b2` |
| Recomputed `manifestHash` | `sha256:4c9415d02335c0a901ab96286f0e5b200366748cc6df24f9744c948eaa4f23b2` |
| Canonical JSON UTF-8 bytes | `80043` (same as `core.mjs`) |
| `interfaceVersion` | `1.90.0` |
| `sharedPackageVersion` | `1.0.0` |
| `registryVersion` / `manifestVersion` | `0.1.0` / `0.1.0` |
| `contractAnchor.registryRootHash` | `sha256:ed01cfdd8c478ebd1e9e85f67104684e04eda578aa1678b8da65d8cde1a2e76a` |
| Entries / migrations | `21` / `0` |
| `sketchManifest` | `status: "not-frozen"`, `51` interfaceIds (prefixes `PartStudio/*`, `Sketch/*`) |

### 3.3 Pure contract handshake (default `off`)

Input: local/remote `{interfaceVersion, manifestHash, sharedPackageVersion}` and an
explicit mode. No migration, no param rewrite, no data write, no RPC.

| Mode | Hard mismatch (`interfaceVersion` / `manifestHash`, including a missing hash) | Soft mismatch (`sharedPackageVersion`) |
|---|---|---|
| `off` (default) | no checks; `status: skipped`, `action: none` | no checks |
| `shadow` | `status: mismatch`, `action: warn` | `action: warn` |
| `enforce` | `status: mismatch`, `action: reject` | diagnostic warning only; no reject (ADR-MAP-20 §6.1(5)) |

- A missing or malformed hash on either endpoint is a hard mismatch
  (`manifest-hash-missing` / `manifest-hash-invalid`).
- A malformed endpoint (not a plain object) is an `endpoint-invalid` hard mismatch,
  not a thrown crash.
- An unsupported mode throws `manifest-runtime/invalid-handshake-mode`.
- `DEFAULT_FEATURE_CONTRACT_HANDSHAKE_MODE = "off"`; enforce is not enabled, not
  defaulted and not wired to any caller.

## 4. Verification commands and actual results

All commands run in the public repo working tree on 2026-12-09 (Windows, Bash).

| # | Command | Result |
|---|---|---|
| 1 | `cd luban-cad/packages/shared && corepack pnpm@10 exec vitest run src/modeling/feature-manifest-runtime.test.ts` | **1 file, 37 tests passed** |
| 2 | `cd luban-cad/packages/shared && corepack pnpm@10 exec vitest run` | **57 files, 1978 tests passed** (stated baseline 56/1939; the working tree already carried +2 tests from other pending slices; this file adds 37) |
| 3 | `cd luban-cad/packages/shared && corepack pnpm@10 exec tsc -p tsconfig.test.json` | exit 0 |
| 4 | `cd luban-cad && corepack pnpm@10 --filter @luban-cad/shared run build` | exit 0 |
| 5 | `cd luban-cad/packages/shared && corepack pnpm@10 exec eslint "src/modeling/feature-manifest-runtime.ts" "src/modeling/feature-manifest-runtime.test.ts"` | exit 0 |
| 6 | `node scripts/generate-feature-manifest.mjs --check` (repo root) | in sync; `manifestHash sha256:4c9415d02335c0a901ab96286f0e5b200366748cc6df24f9744c948eaa4f23b2`; exit 0 |
| 7 | Compiled-dist smoke recompute (`dist/modeling/feature-manifest-runtime.js`) | same hash, same `80043` canonical bytes |

The new test file is **not** listed in `tsconfig.test.json`: that typecheck scope has no
Node type declarations, and the golden test reads the checked-in artifact with
`node:fs` (same precedent as `output-revision-leaf.test.ts` and `generateEnv.test.ts`).
The module itself is typechecked by the shared build (`tsc`). No typecheck/build file was
modified.

## 5. Test coverage mapping (slice-level)

| ADR case (partial) | Covered by |
|---|---|
| MF-T01 / MF-T18 (shadow vector only) | Golden hash recomputation from the checked-in artifact; canonical determinism |
| MF-T02 | 21-type expected set; duplicate / missing / orphan types |
| MF-T14 (consumer side) | Tampered `source.contractHash` changes the hash and is detected against `_generated.manifestHash` |
| MF-T16 | `sketchManifest` presence changes the hash; status/contractHash tamper and section removal are detected |
| MF-T17 (consumer side) | Tampered `contractAnchor.registryRootHash` is detected |
| MF-T05 (pure matrix) | `off` / `shadow` / `enforce`; missing hash; interface mismatch; package-version diagnostic-only |
| Structural hardening | Unknown fields at all whitelisted levels, coverage, `$id`, envelope keys in structural keys, destructive/HITL, duplicate command ids, non-mutation |

These are shared unit/contract tests only. No true-stack, backend, generator-diff CI,
S0/S4 vector, NR ruling, or publish evidence is claimed here.

## 6. Non-claims

- Not exported from `src/modeling/index.ts` or the package root; outside the frozen
  modeling export surface.
- No RPC registration, no `interfaceVersion` change, no contract bundle / freeze change,
  no `v2-fields.ts` change, no backend/private-repo change.
- No generated-artifact generation or rewrite; the generator remains the single
  authoring path.
- Enforce is not enabled and is not the default; no runtime caller exists.
- No manifest freeze, no `v2-enforce` vector, no S0 ARB sign-off, no S-G2-01, no G1,
  no Stage 1, no release, no Onshape 1:1, no S5 completion.
- G0 NO-GO / G1 formal 0/15 / Stage 1 not started / Legal blocked are unchanged.
- No commit or push.

## 7. Risks and open items

1. **Enforce gate**: the pure evaluator can return `action: "reject"`, but no caller is
   wired. Any future caller must gate `enforce` behind G1 + S-G2-01 + ARB/Owner
   (ADR-MAP-20 §6.1(4)); default must remain `off`.
2. **Package-version alignment**: `sharedPackageVersion` (1.0.0) and `interfaceVersion`
   (1.90.0) are still not machine-aligned; per ADR §6.1(5) the mismatch is diagnostic
   only until a release mechanism exists.
3. **Artifact is shadow**: 21 entries, `paramsVersion` 0, 0/21 frozen. An enforce
   artifact would require 21/21 frozen entries and cannot be produced by this module.
4. **paramsSchema depth**: envelope/URN/reference checks only; arbitrary JSON Schema
   keywords inside `properties` are retained for hashing but not schema-engine-validated.
   Adding a JSON Schema validator here would be a separate ADR/AIRR decision.
5. **Registry cross-check**: the shared consumer has no registry artifact; per-entry
   `contractHash` consistency with the 122-row registry remains the generator's
   responsibility. This consumer verifies coverage/shape and the golden hash.
6. **Golden vector maintenance**: an intentional artifact change (registry/overlay/
   interfaceVersion) changes `manifestHash`; the test vector must be updated in the same
   reviewed change as the generator `--update`, not hand-edited independently.
7. **`sketchManifest.interfaceIds` order**: passed through as authored, mirroring
   `core.mjs` (the canonicalizer sorts entry `source.interfaceIds`, not the sketch
   section). Reordering the sketch section therefore changes the hash, as it should.
8. **No differential CI**: this slice anchors on one checked-in golden vector; a future
   CI job could compare the shared canonicalizer and `core.mjs` on generated inputs.

## 8. Reproduction

```bash
# Golden hash / parser / handshake tests
cd luban-cad/packages/shared
corepack pnpm@10 exec vitest run src/modeling/feature-manifest-runtime.test.ts

# Full shared suite
corepack pnpm@10 exec vitest run

# Typecheck (tests) and build
corepack pnpm@10 exec tsc -p tsconfig.test.json
cd ../.. && corepack pnpm@10 --filter @luban-cad/shared run build

# Scoped lint
cd packages/shared
corepack pnpm@10 exec eslint "src/modeling/feature-manifest-runtime.ts" "src/modeling/feature-manifest-runtime.test.ts"

# Generator drift check (authority remains the generator)
cd ../../..
node scripts/generate-feature-manifest.mjs --check
```
