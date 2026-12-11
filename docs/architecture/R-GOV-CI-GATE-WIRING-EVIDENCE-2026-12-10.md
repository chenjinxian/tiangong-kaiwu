# R-GOV CI gate wiring evidence (2026-12-10)

> Work-tree change + local execution evidence only. **Not** committed or pushed,
> **not** executed on GitHub Actions in this slice, and it does not change any
> Gate/Stage/checkpoint, capability status, contract/freeze semantics, or the
> document index (the main session indexes this file).

## 1. Scope

Wire the existing offline governance gates into the public CI workflow so they
run on every relevant PR/push, fail closed on drift, and never run an updater or
`--update` in CI.

Files changed:

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | `unit` job extended with 3 gate steps, 2 test suites, and 4 trigger paths |
| `docs/parity/capability-ledger.json` | Mechanical regeneration (generated artifact) |
| `docs/parity/CAPABILITY-LEDGER.md` | Mechanical regeneration (generated artifact) |
| `docs/contracts/contract-bundle.json` | Mechanical regeneration (records ledger hashes) |
| `docs/architecture/R-GOV-CI-GATE-WIRING-EVIDENCE-2026-12-10.md` | This evidence doc |

No product code, shared/RPC source, freeze manifest, schema, or workflow
semantics were changed.

## 2. Existing CI context

- The repository has exactly one CI workflow: `.github/workflows/ci.yml`
  (no GitLab/Azure/Jenkins/Circle configs in the tree).
- Jobs before this change: `unit` (Rush install/build → luban-cad install →
  4 freeze gates → release hygiene → builds → tests/lint), `map-parity`
  (registry validation blocking), `map-reconciliation` (non-blocking,
  `continue-on-error`), `bff`, `deploy-scaffolds`.
- The four pre-existing gates (`contract-freeze`, `modeling-freeze`,
  `rpc-validator-freeze`, `contract-bundle --mode ci`) already ran in `unit`
  after `Install luban-cad workspace` (step 6). Extending `unit` therefore adds
  **zero additional install/build runtime**.

## 3. Gate inventory

Task name | Actual script | What it verifies | CI step (all in `unit`) | Local exit
---|---|---|---|---
`check-contract-freeze.mjs` | `scripts/check-contract-freeze.mjs` | Frozen `interfaceVersion` + exported-declaration token hash of the cross-repo RPC interfaces | `Contract freeze (J1.2)` (pre-existing) | 0
`check-modeling-freeze.mjs` | `scripts/check-modeling-freeze.mjs` | Additive `@luban-cad/shared` modeling export surface (entry + 37 modules) | `Modeling contract freeze (B-09a)` (pre-existing) | 0
`check-rpc-validator-freeze.mjs` | `scripts/check-rpc-validator-freeze.mjs` | Full-module token stream (signatures + bodies) of `shared/src/rpc/v2-fields.ts` | `RPC validator freeze (X-31)` (pre-existing) | 0
`check-v1-freeze.mjs` | `scripts/check-v1-freeze.mjs` | C0 no-new-v1-capability: v1 sketch entity/constraint/FeatureOp kinds, `LubanFeatureType`, v1 RPC methods, ribbon ids, unconditional tool registrations | `C0 v1 freeze (no new v1 capability)` (**new**) | 0
contract bundle CI mode | `scripts/check-contract-bundle.mjs --mode ci` | Recomputes shared semver, RPC versions/hashes, IPC version/channel, modeling freeze, freeze/capability/schema manifest hashes | `Contract bundle (T1-A)` (pre-existing) | 0
`verify-capability-ledger.mjs` | `scripts/parity/verify-capability-ledger.mjs` | Ledger freshness/invariants: committed ledger vs in-memory regeneration, status vocabulary, full-row evidence/refs, private-path scan | `Capability ledger freshness (generated artifact)` (**new**) | 0 after refresh (was 1)
`check-feature-platform-consistency.mjs` (task name) | `scripts/verify-feature-platform-consistency.mjs` (actual filename) | S5-06 cross-consistency: generated manifest projection vs committed artifact, manifest ↔ ledger, manifest ↔ curated registry, anchors/counts, ledger/Markdown freshness | `Feature-platform consistency (S5-06)` (**new**) | 0 after refresh (was 1)

### Trigger paths added (both `pull_request` and `push`)

- `docs/architecture/v1-freeze.json`
- `docs/parity/CAPABILITY-LEDGER.md`
- `docs/parity/capability-overrides.json`
- `docs/parity/feature-manifest-overlay.json`

Other gate inputs were already covered by `luban-cad/**`, `scripts/**`,
`docs/architecture/contract-freeze.json`, `docs/parity/capability-ledger.json`,
`docs/parity/part-studio-interface-registry*.json`, and
`docs/parity/part-studio-interface-needs-review.json`.

### Tests added to the existing `Ops script tests` step

```text
node --test scripts/check-v1-freeze.test.mjs
node --test scripts/feature-platform-consistency/verify.test.mjs
```

## 4. Prerequisites (verified, not faked)

- **Node**: CI pins Node 20 (`actions/setup-node@v4`). The new scripts use
  `node:util` `parseArgs`, `node:crypto`, `node:fs`, `node:path`, and
  `String.prototype.replaceAll`; all are available in Node 20.
- **TypeScript parser**: `check-v1-freeze.mjs` imports `loadTypeScript` from
  `check-contract-freeze.mjs`, which resolves `typescript` through
  `luban-cad/packages/shared/package.json` (`createRequire`). This requires the
  existing `Install luban-cad workspace` step (`pnpm install`), which the `unit`
  job already performs; TypeScript 5.6.3 resolved locally. **No `shared/dist`
  or other build artifact is needed** — the freeze gates parse TypeScript
  sources directly.
- **Ledger + S5-06 verifiers**: Node built-ins and repository-local `.mjs`
  modules only; no `node_modules`, build output, network, docker, or private
  repository access. They are placed in `unit` only to keep all gates in one
  place without a second workspace install.
- **Updaters are never run in CI**: `scripts/parity/build-capability-ledger.mjs`
  and `scripts/generate-contract-bundle.mjs` are not referenced by the
  workflow, and the workflow contains no `--update` token (grep-verified; only
  comments mention the word). CI verifies committed artifacts only.

## 5. Local validation (exact commands / exit codes)

Environment: Windows 11, Node `v24.20.0`, corepack `0.35.0`, workspace
TypeScript `5.6.3`, branch `stage0b-gate-only-20261202`, HEAD
`9cef2fd90b0c`, working tree dirty (in-progress main-session changes).

### 5.1 Gate commands (from repo root, exactly as CI invokes them)

```text
node scripts/check-contract-freeze.mjs                       -> exit 0
  contract freeze OK: LubanFeatureRpcInterface 1.90.0 (sha256:1532c2a4b5f8...), LubanRpcInterface 1.1.0 (sha256:f0992a0c79ed...)

node scripts/check-modeling-freeze.mjs                       -> exit 0
  modeling freeze OK: modeling-contract/1 luban-cad/packages/shared/src/modeling/index.ts + 37 module(s) (sha256:31ee40ec4a84...)

node scripts/check-rpc-validator-freeze.mjs                  -> exit 0
  rpc validator freeze OK: @luban-cad/shared:src/rpc/v2-fields (sha256:b0abdfaefcc4...)

node scripts/check-v1-freeze.mjs                             -> exit 0
  v1 freeze OK: entity=5 constraint=19 featureOps=12 featureTypes=21 rpc=20(+9 v2/additive)
  ribbon=20+32 (v2-only 2) tools=39 (gated 1) surface sha256:7a8b2d01de08...

node scripts/check-contract-bundle.mjs --mode ci             -> exit 0
  contract bundle OK: LubanFeatureRpcInterface 1.90.0, LubanRpcInterface 1.1.0, IPC 1.1.0, modeling-contract/1
  WARN source.dirty=true (pre-existing; release mode rejects a dirty source)

node scripts/parity/verify-capability-ledger.mjs             -> exit 0 after refresh
  capability ledger OK

node scripts/verify-feature-platform-consistency.mjs        -> exit 0 after refresh
  Result: PASS (no cross-consistency errors; warnings/info may remain)
  0 error(s), 1 warning (registry.needs-review), 6 info findings
```

### 5.2 Fail-closed observed before the mechanical refresh

The committed ledger was stale relative to the dirty work tree (RPC source had
grown):

```text
node scripts/parity/verify-capability-ledger.mjs  -> exit 1
  - sourceHash 不一致：能力来源已变化，请重新生成 capability ledger
  - rows 不一致：账本与生成结果不同，请重新生成（勿手改产物）

node scripts/verify-feature-platform-consistency.mjs -> exit 1
  ERROR [ledger.stale] docs/parity/capability-ledger.json  (exit 1, 1 error)
```

This is the intended fail-closed behavior. Remediation was the documented
mechanical path: run the updater locally (`node scripts/parity/build-capability-ledger.mjs`,
never in CI), then regenerate the contract bundle because it records the ledger
file hash (`node scripts/generate-contract-bundle.mjs`, never in CI).

Refresh audit (before/after):

| Check | Before | After |
|---|---|---|
| Ledger rows | 126 | 126 (0 added / 0 removed) |
| Rows changed | — | 44, **`contractRef` line numbers only** |
| Status changes | — | **0** |
| Counts | partial=73, gated=49, blocked-kernel=2, blocked-design=1, blocked-license=1 | identical |
| Ledger `sourceHash` | `46932456…6d231` | `e1b69742…a16c71` |
| `capability-ledger.json` sha256 | `5d59eb0f…c01175` | `1d1ac809…d7f317` |
| `CAPABILITY-LEDGER.md` sha256 | `b23fa057…368c3f` | `d5a5f33b…51a93c` |

Contract bundle diff (after regeneration) was limited to:
`generatedAt`, `source.dirtyEntryCount` (489 → 491), and
`manifests.capabilityLedger.fileSha256` / `declaredSourceHash`. No version,
freeze, modeling, IPC, or schema hash changed.

### 5.3 Gate test suites

```text
node --test scripts/check-v1-freeze.test.mjs                       -> exit 0, 9/9 pass
node --test scripts/feature-platform-consistency/verify.test.mjs   -> exit 0, 21/21 pass
```

The v1 test suite includes synthetic drift/fail-closed cases (exit 1/2) and the
real-repository case. The S5-06 suite includes CLI exit 1 (artifact drift) and
exit 2 (missing input) fixtures.

## 6. Workflow validation performed

- `python` + PyYAML 6.0.3 `safe_load` parsed `.github/workflows/ci.yml`
  successfully.
- Structural check: `unit` has 20 steps; every step has `run:` or `uses:`;
  all named steps are unique; the three new steps contain no `--update`.
- `grep -- "--update" .github/workflows/` returns only comments.
- **Cannot** run GitHub Actions locally; no workflow run URL, duration, or
  green-check evidence exists for this slice (see §10).

## 7. What remains local-only, and why

| Item | Why not in CI |
|---|---|
| `scripts/parity/build-capability-ledger.mjs` | Updater; CI verifies the committed artifact instead of regenerating it |
| `scripts/generate-contract-bundle.mjs` | Updater; runs locally in the documented contract-change flow |
| `--update` on any freeze checker | Reviewed local action only; forbidden in CI by design and by grep |
| `scripts/generate-feature-manifest.mjs --check` | Its projection/artifact comparison is already performed inside the S5-06 verifier; running both would duplicate work |
| `docs/parity/validate-registry.mjs` | Already blocking in the existing `map-parity` job |
| MAP reconciliation target (`--expect 122`) | Pre-existing non-blocking job (`continue-on-error`); not changed by this slice |
| Real-stack e2e, native ctest, private backend suites | Out of scope for this offline governance slice (unchanged) |

No requested gate was left unwired.

## 8. Security notes

- No secrets, tokens, environment variables, or private repository paths were
  added. The new steps use only repository sources and standard Node built-ins.
- No network access beyond `actions/checkout` / `actions/setup-node` (already
  present). No updater, no `--update`, no generator runs in CI.
- The gates are read-only: they do not write repository files.
- The evidence doc and workflow contain no private backend/native paths.

## 9. Rollback

1. Revert `.github/workflows/ci.yml` to the previous revision; the four
   pre-existing gates keep running as before.
2. The artifact refresh is independently revertable
   (`docs/parity/capability-ledger.json`, `docs/parity/CAPABILITY-LEDGER.md`,
   `docs/contracts/contract-bundle.json`). Reverting it while keeping the new
   wiring intentionally makes the ledger/consistency/bundle gates red — they
   would be reporting real artifact staleness.
3. All gates remain runnable locally with the exact commands in §5.

## 10. Explicit non-claims

- The workflow was **not executed on GitHub Actions** in this slice; local
  results ran on Windows/Node 24, while CI is ubuntu-24.04/Node 20. The first
  GitHub run must confirm the green state.
- No Gate/Stage/checkpoint movement, no `docs/README.md` index update, no
  capability status change, no freeze/contract semantic change.
- S5-06 is not completed/approved; C0 exit is not claimed; no release claim.
- The contract bundle records `source.dirty=true` because it was regenerated
  from the current dirty working tree; release mode will reject it until it is
  regenerated from a clean commit (pre-existing behavior, not introduced here).
