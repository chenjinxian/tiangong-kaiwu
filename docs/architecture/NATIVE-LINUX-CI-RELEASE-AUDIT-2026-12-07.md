# Native Linux / CI / Release Readiness Audit (2026-12-07)

> **Status: READ-ONLY AUDIT; Proposed; not a Gate/ADR/AIRR/release evidence.**
> Date: 2026-12-07. Scope owner: P1 Architecture/Platform (drafting only).
>
> This audit answers one question: **what is required to make the native (C++)
> build, Linux support, managed CI, and release artifact chain reproducible and
> auditable, and what is still missing?** It does not build, run the ACIS or
> research kernel, produce artifacts, sign anything, or release anything.
>
> **Explicit non-claims**
>
> - Not a Gate result: **G0 remains NO-GO, G1 formal 0/15, Stage 1 not started,
>   no release**. G2/G3 status is unchanged.
> - Not a closure of **X-07**, S-11, or any blocked-capability item.
> - Not an Owner, ARB, Security, Legal, or Release Owner approval.
> - Not a claim that a Linux native build exists, is reproducible, or is
>   licensed for distribution.
> - Not a claim that SBOM, signing, attestation, provenance, or a release
>   manifest exists.
> - No private paths, private commit hashes, native binary names, build logs,
>   license keys, vendor install roots, or native build evidence are reproduced
>   here. Facts are recorded at category level; exact private detail stays in the
>   private repositories under their own rules.
>
> The only checks executed for this audit were source-only Node.js checks (no
> compilation, no ACIS execution, no test execution). Target tests recorded in
> other documents were **not re-run** here.

---

## 0. Executive summary

1. **The canonical team-native build is Windows x64 only.** The CMake build
   hard-stops on non-Windows hosts, uses MSVC-only compile/third-party settings,
   Windows vcpkg triplets, a Windows offline dependency bundle, and a Windows
   ACIS SDK library layout. The legacy upstream build system does support Linux,
   but it is not the team path and depends on internal build repositories.
2. **A Linux runtime path exists only as an experimental, unauthorized,
   non-releasable container** built in the private backend repository. It links
   the GPL solver and does not carry the PSBRep runtime handshake of the rebuilt
   native addon (per the public X-07 gate doc, the official Linux addon lacks
   the handshake); with the new public core gates, gated entries fail closed
   (including some 2D paths) on an addon without the handshake.
3. **The release evidence chain is structurally designed but empty.** The
   manifest/gate scripts can hash native provenance and require SBOM,
   signature/attestation, and provenance evidence, but no SBOM generator,
   signing identity, attestation generator, KMS/HSM/cosign decision, Release
   Owner assignment (G-R9), or ARB-signed supply-chain ADR exists.
4. **X-07 cannot be closed by public guards alone.** Handler mutation/TOCTOU,
   the native clone path, in-process internal-symbol/raw-SQL/ECSQL/changeset
   apply-revert bypasses, opaque custom aspects, binary restore, and the
   `BRepData` tag round-trip all need either native-boundary enforcement or a
   process boundary. Real-stack negative coverage is incomplete.
5. **The canonical native branch is close on freeze wiring but not release
   wiring.** The native handshake source wiring and interface/manifest checks
   were committed in a private native commit on 2026-12-07; the public X-07 text
   still records these as uncommitted and needs a docs-only refresh. The
   release-policy configure gate and its Node tool are not canonical, the
   static ABI gate is not registered in CMake or CI, and the working tree still
   contains local-only alternate-kernel wiring that must never become canonical
   or a release input.

**Top blockers (details in §7):** Linux ACIS licensing and a Linux native build
port; Linux addon/PSBRep handshake gap plus GPL solver stop-ship; signing/SBOM/
Release Owner decisions; X-07 native-boundary/process-boundary strategy; and a
canonical, CI-enforced release build policy.

---

## 1. Scope, inputs, and public-safe handling

| Area | Audited | Not audited / not executed |
|---|---|---|
| Native build system | Private native checkout (read-only): CMake presets, root/module wiring, dependency provisioning, compile/test options, static/interface gates, CI workflow files | No configure/build/test; no ACIS or research-kernel execution; no artifact production |
| Linux paths | CMake/preset platform guards; Windows-specific compile/link/test surface; upstream build documentation; public Linux MS container operations doc | No Linux build attempt; no Linux container run |
| Release artifacts | Public manifest schema/scripts/gate, release checklist, supply-chain ADR, release compose/profile, provenance consumption | No manifest generation, SBOM generation, signing, attestation, registry push, or release |
| X-07 | Public guard implementation, residual list in `EXCEPTIONS.md` and gate/status docs, residual bypass surfaces in public source | No new tests; no real-stack run; no addon rebuild |
| Legal/licensing | Public policy statements (ACIS Modeler+Polyhedra only; STEP/IGES/InterOp/healing blocked; libslvs GPL only pure SaaS; TrueForm private) | No Legal conclusion; no vendor confirmation; no license-clearance claim |

Public-safe handling: the audit names technologies and categories, not private
paths, binary names, commit hashes, hashes of build outputs, or vendor install
roots. Where a private-repository detail is necessary, §7.4 records that a
private follow-up is required and deliberately does not reproduce it here.

---

## 2. Current facts (category level)

### 2.1 Canonical native build

| Fact | Current state | Implication |
|---|---|---|
| Host platform | CMake build fails closed on non-Windows hosts | No Linux/macOS team build path |
| Toolchain | MSVC-only compile options and third-party flags; C++20; fixed dynamic CRT (/MD) | Linux needs a GCC/Clang flag set and a separate runtime/ABI policy |
| Dependencies | Six vcpkg libraries on Windows triplets (mostly static) plus source-built vendored libraries; optional Windows offline bundle keyed by a dependency-definition fingerprint | Linux needs Linux triplets or a Linux offline bundle, plus a vendor/system-library policy |
| Kernel | ACIS build is optional and off by default; when on, it consumes a licensed Windows-binary SDK layout and copies the kernel runtime into the delivery set | Linux ACIS build is not possible from the current licensed input; a Linux distribution and entitlement would be required |
| Alternate kernel | A local-only alternate-kernel backend and research paths exist only as uncommitted worktree wiring; they are intended never to be canonical | Must remain excluded from canonical branches and hard-rejected by any release build |
| Crash isolation | Kernel crash isolation uses Windows structured exception handling in the native kernel manager; lifecycle tests use Windows-only runtime facilities | A Linux port needs a POSIX signal/guard design, not a flag flip |
| Source manifests | The canonical CMake source lists are generated from the legacy module build manifests; both must agree for a native source to compile. The 2026-12-07 private commit added the handshake sources to both the canonical CMake manifest and the legacy module manifest | A Linux port must keep both manifests in lockstep; a source added only to the legacy path silently misses the team build |
| Delivery/test layout | Tests are staged with Windows DLLs, PDBs, and a fixed Assets layout; addon is a Node module with a Windows delivery convention | Linux needs `.so` staging, no PDB, and a Linux test-assets layout |
| Upstream Linux path | The upstream/legacy orchestration documents Linux x64 targets and an addon install script | That path is not the team CMake path and depends on internal build repositories; it cannot be reproduced from the canonical team branch as-is |

### 2.2 Freeze, static gates, and test harness

| Item | Current state | Gap |
|---|---|---|
| Native interface freeze | Interface version 2 and 38 checked-in operations match the public core baseline; the freeze workflow parses headers only and runs on Ubuntu | Workflow is path-filtered to header changes; it does not build or test |
| Runtime handshake | The rebuilt addon exports read-only PSBRep interface identity; the public core/editor check it before native dispatch | The official Linux addon does not provide this handshake (documented in the public X-07 gate doc); Linux is therefore fail-closed on gated paths |
| Source-only static ABI gate | Passes on the current private worktree; it locks the frozen export/dispatch/assertion accounting | Not registered as a CMake test and not invoked by CI |
| Interface manifest check | Passes on the current worktree; optional TS/native op-enum parity exists | TS parity is not wired to the public source path in CI |
| Gate registration | Interface freeze/manifest checks are registered only when Node is found; a no-Node C++ build silently skips them | Gate presence depends on the environment; not a fail-closed CI contract |
| ACIS license/header audits | Tools and their CTest registrations exist only in the local worktree; they parse the licensed SDK headers and the production header closure | Not canonical; they require the licensed SDK root, so they cannot run on hosted CI and have no Linux-SDK equivalent; absence of the SDK silently skips them |
| Release-policy source guard | Exists in the local worktree and rejects research/local-only kernel paths | The Node tool and its CMake registration are **not canonical**; the canonical branch has no release-build configure gate |
| Native test harness | CTest with per-module GoogleTest suites, ignore lists, optional extended tier, addon smoke scripts | No native build/CTest in managed CI; Windows-only staging; Linux triage unknown |
| Native CI | One workflow: header-only interface freeze on Ubuntu; no build, CTest, static gate, manifest, or release-policy job | X-09 (native/backend not in managed CI) remains open |

### 2.3 Public CI

- Public CI runs on Ubuntu 24.04: Rush build of the TypeScript core closure,
  workspace build/test/lint, contract and release-hygiene checks, BFF, compose/
  Kubernetes syntax checks, and MAP harness checks.
- It **does not** build the native addon or run native CTest; the workflow file
  states this explicitly.
- The public repository cannot host native build jobs: native source is private,
  and the ACIS SDK is licensed and secret-bearing. Native CI must live in the
  private native repository or an approved self-hosted release environment.
- Public CI can validate only public-side consumers: guards, contract freeze,
  release manifest/hygiene static logic, and artifact consumption from a
  published release (none exists).

### 2.4 Release artifacts, provenance, SBOM, signing

| Requirement | Current state | Gap |
|---|---|---|
| Release manifest | Schema, builder, verifier, file re-hasher, image renderer, hygiene checker, and release gate exist | No real manifest; release mode intentionally fails while evidence is absent |
| Native provenance | Release policy requires `nativeProvenance` path plus SHA-256 and rejects store fallback; hygiene rejects private paths/evidence keys | Content schema is not validated publicly; source commit/dirty state/SDK identity/dependency pins are private-build responsibilities; no public generation tool |
| SBOM | `evidence[].kind=sbom` is required at release policy level; scripts only prove file existence and bytes | No SBOM generator, no format decision (CycloneDX/SPDX), no native component inventory process, no Legal-approved disclosure level |
| Signature/attestation | `signature` or `attestation` evidence is required; scripts only hash files | No signing identity, no KMS/HSM/cosign decision, no verification step in-repo, no key custody/rotation plan |
| Provenance/attestation | `provenance` evidence is required; native public provenance is sanitized | No builder identity/SLSA level, no subject-digest binding, no signature over the manifest |
| Artifact digests | Gate re-hashes the Windows MS archive; registry digests are external | No Linux MS artifact; registry-side digest/OCI label reconciliation is external and unproven |
| Release approval | Release checklist and decision packet exist | G-R9 Release Owner assignment and per-tag approval are not evidenced; ADR-G0-19 is Proposed and unsigned |
| Reproducibility | Dependency bundle hashes and lockfiles exist | Toolchain/SDK pins, two-build comparison, dirty-tree rejection in canonical branch, and Linux reproducibility are not evidenced |

The minimum chain implied by the current gate is: approved public and private
source commits → pinned build inputs (toolchain, SDK identity, dependency
bundle) → artifact and native provenance files → SBOM → signature/attestation →
release manifest with digests → registry-side digest/OCI reconciliation →
Release Owner approval. Every link is currently missing or only structurally
present; no link is a release claim until it is produced in the release
environment.

### 2.5 Release topology and Linux runtime

- The release compose deliberately treats the modeling server as an **external
  host process**; only web, hub, webhook agent, BFF, and nginx run as Linux
  containers in the release profile.
- An opt-in Linux modeling-server container exists for local experiments only.
  The public operations document states it is experimental, unauthorized, not
  released, links the GPL solver, and is under stop-ship. It is not a native
  build of the team fork and is not release evidence.
- Therefore "Linux release" today would mean Linux containers for the stateless
  services plus a separately hosted Windows modeling server, or a future Linux
  native build that does not exist yet.

### 2.6 X-07 residual matrix

The public X-07 gate doc and the RPC v2 write-status doc list the residuals.
This audit classifies each by the layer that can actually close it.

| Residual | Layer that can close it | Required work | Verifiable on Windows? |
|---|---|---|---|
| Handler mutation / TOCTOU: the guard reads the caller object, then native reads the same object later | Public core + native boundary | Snapshot-and-pass design at public write boundaries, or native-entry validation that does not trust the JS shape; document handler semantics | Partly: unit tests yes, native-callback mutation needs real-stack |
| Binary `geometryStream` on read/restore is skipped by the scanner | Native format enforcement + public policy | Native reader rejects unknown/mismatched artifact tags before restore; decide whether pre-handshake addons must fail closed for all binary streams | Yes (Windows addon), but real-stack restore needed |
| Native clone path (`IModelElementCloneContext.cloneElement`) has no public guard | Native addon, or public pre-clone source inspection | Native enforcement on clone/convert, or a public guard that reads source geometry before native clone | Yes |
| In-process `_nativeDb`, platform symbol, raw SQL/ECSQL, changeset apply/revert | Process boundary + host policy + native enforcement | Geometry-service/worker boundary, host allowlist/trust model, native entry validation; cannot be closed by public API | Partly; process-boundary behavior is OS-specific |
| Custom aspects with opaque payloads | Native/schema policy + public guard | Define supported aspect payload policy; native tag enforcement on restore; aspect round-trip tests | Yes |
| `BRepData` format/provenance tags degrade through a public TS round-trip | Cross-repo schema | Update the public generated representation in lockstep with the native schema, via the official generator, with a versioned schema/migration ADR; no hand-edited generated files | Yes, both addons |
| Official Linux addon lacks the handshake API | Linux native build | Build the fork addon for Linux with the handshake, then re-run gates | **No** |
| Release artifact does not carry/record the rebuilt addon | Private build + release process | Canonical release policy, clean build, sanitized provenance, SBOM/signing, artifact-mode smoke on the exact archive | Release environment |
| Real-stack negatives: unknown numeric op, snapshot accessor/Proxy, non-op entries, direct-edit write, undo/transaction | Test harness/design | Harness for browser-unreachable cases; isolated-stack e2e; adversarial boundary tests | Partly; some cases are unreachable from a browser at all |

**Current X-07 facts that changed since the public ledger was last written:**

- The three native build-wiring hunks (handshake sources in the canonical source
  manifest and the legacy module manifest, plus the root interface/manifest
  checks) were committed in the private native repository on 2026-12-07.
- The source-only static ABI gate now passes (the earlier "static-gate drift"
  is resolved in the current worktree), but it is not enforced by CMake/CI.
- The release-policy configure gate, its Node tool, and the ACIS-license/header,
  GS-contract, and BRep-artifact-audit CTest registrations remain local-only;
  the Node tool is untracked. Only the interface freeze/manifest checks are
  canonical. A canonical release build cannot yet be proposed or verified from
  the branch.
- Local-only alternate-kernel wiring and unrelated local test wiring remain in
  the working tree and must be separated from any release-policy commit.

---

## 3. Gaps by severity

| Severity | Gap | Impact | Basis |
|---|---|---|---|
| **Critical** | No Linux native build path (Windows-only CMake, MSVC-only flags, Windows triplets/bundle, Windows ACIS libraries, SEH-based crash isolation, Windows test staging) | No Linux addon, no Linux CTest, no Linux release candidate; Linux runtime depends on the official addon and fails closed on gated paths | §2.1, §2.6 |
| **Critical** | Linux ACIS distribution/entitlement is not evidenced | A Linux BRep build cannot be legally or technically produced from the current inputs; any Linux artifact containing ACIS needs a new Legal/vendor conclusion | §2.1, §7 |
| **Critical** | Release evidence chain empty: no SBOM generator, no signing identity/authority, no attestation, no Release Owner assignment, unsigned supply-chain ADR | Industrial release remains blocked; manifest/gate can only prove local file hashes | §2.4 |
| **Critical** | X-07 residual bypass classes cannot be closed by public guards alone (in-process symbols/raw SQL/ECSQL/changeset apply, clone, aspects, binary restore, tag round-trip, handler TOCTOU) | Interface freeze cannot be claimed; release/real-stack claims remain unsupported | §2.6 |
| **High** | Canonical branch lacks the release-policy configure gate and the ACIS-license/header, GS-contract, and artifact-audit registrations; the release-policy tool is untracked; local-only kernel wiring shares the worktree | Clean release build cannot be proposed or verified; risk of accidentally shipping research-path inputs | §2.2, §2.6 |
| **High** | No managed native CI (build/CTest/static gate/release policy); only a header-parse workflow | Native regressions and freeze drift can land without a gate; X-09 remains open | §2.2 |
| **High** | Linux addon handshake gap plus GPL solver container stop-ship | Experimental Linux MS container cannot be a release path; Linux with the new core is degraded | §2.5, §2.6 |
| **Medium** | Reproducibility not evidenced: toolchain/SDK pins, dirty-tree rejection, two-build comparison, Linux equivalence | Provenance can name inputs but cannot yet prove identical outputs | §2.4 |
| **Medium** | Real-stack negative coverage incomplete; some cases are unreachable from a browser | Unit tests can pass while the end-to-end boundary remains unproven | §2.6 |
| **Medium** | Public ledger drift: X-07 still says the wiring is uncommitted; static-gate drift text is stale | Reviewers may rely on an outdated residual list | §2.6 |
| **Low** | Legacy single-value `sbomDigest` remains in the manifest schema; native provenance content schema is not public; CI path filters can skip gates | Confusion and silent gate skips | §2.4 |

---

## 4. Options and trade-offs

### 4.1 Linux native strategy

| Option | Description | Pros | Cons | Verdict |
|---|---|---|---|---|
| **A. Status quo** | Canonical native stays Windows-only; Linux uses the official addon with fail-closed guards | No new legal/technical work; no Linux native maintenance | No Linux release; gated entries fail closed on Linux (including some 2D); permanent dual-runtime divergence; X-07 Linux evidence impossible | Accept only with an explicit no-Linux claim |
| **B. Port canonical CMake to Linux x64** | GCC/Clang C++20, Linux triplets or offline bundle, POSIX crash isolation, Linux test staging, Linux ACIS SDK | One build system; Linux addon/CTest; release parity; aligns with a future Linux geometry-service pool | Large effort: flags, dependencies, crash isolation, test triage, ACIS Linux entitlement, glibc/ABI policy, two-platform maintenance | **Recommended long-term if Linux is a product target** |
| **C. Adopt legacy multi-platform build** | Use the upstream/legacy orchestration Linux x64 strategy | Upstream-supported Linux path; existing internal knowledge | Depends on internal build repositories; bypasses the team CMake source manifests and release policy; hard to reproduce in owner CI; mixes build systems | Not recommended |
| **D. Windows geometry host + Linux stateless services** | Keep ACIS on a Windows host/process; Linux services call it over the Geometry Service boundary | Avoids a Linux ACIS build now; matches the service-boundary direction | Network boundary, latency, availability, and release topology work; does not produce a Linux addon; not release-ready | Interim bridge only |
| **E. Linux without ACIS/BRep** | Build only non-BRep native modules on Linux | Cheapest CI possibility | Does not satisfy product goals; not a product path | CI/source-gate scope only |

### 4.2 CI topology

| Option | Scope | Pros | Cons |
|---|---|---|---|
| **A. Private hosted source-only job** | Ubuntu: interface freeze, manifest check, static ABI gate, release-policy source mode, GS contract, artifact-audit self-test | Cheap, fast, catches freeze/policy drift; no SDK needed | No build/CTest coverage; not release evidence |
| **B. Self-hosted Windows build/CTest** | Configure + build + CTest + addon handshake smoke + release-policy build mode | Real native coverage; release-candidate provenance | Requires VS/SDK on runner; licensed SDK must be stored and redacted; cache management; runner ownership |
| **C. Self-hosted Linux build/CTest** | Same as B on Linux | Required for Linux release candidates | Only after the port and Linux ACIS clearance exist |
| **D. Release-candidate job** | Nightly/tag: clean build, two-build comparison, unsigned SBOM/provenance generation | Produces auditable candidate inputs | Signing must stay in the release environment with Release Owner authority |

### 4.3 Release evidence and signing

| Option | Pros | Cons |
|---|---|---|
| **cosign keyless (OIDC)** | No long-lived private key; transparency log; good CI fit | External dependency; identity/policy design; log availability; not all enterprises accept keyless |
| **KMS/HSM-managed keys** | Controlled custody, rotation, audit; works air-gapped | Operational cost; signing service integration; access policy |
| **SBOM: CycloneDX vs SPDX** | CycloneDX is common for container/app supply chains; SPDX is common for license-centric audits | Format choice affects tooling and Legal review; native/proprietary component disclosure must be decided first |
| **Manifest signing in release environment** | Keeps private keys out of the public repo and build runner | Requires a release environment, a Release Owner, and a documented verification step |

### 4.4 X-07 closure strategy

| Option | Description | Pros | Cons |
|---|---|---|---|
| **X1. Public-only hardening** | Snapshot props, pre-clone source inspection, stricter binary/aspect scanning | No native ABI change; fastest | Semantics/performance risk; duplicates native format knowledge; raw SQL/changeset bypass remains; cannot close X-07 |
| **X2. Native-boundary enforcement** | Addon validates interface identity and artifact tags at every convert/restore/clone entry; reject unknown/mismatched tags | Single choke point; complements public guards; closes restore-side mis-tagging | Native change and interface/version review; cannot stop raw SQL writes; needs downstream sync |
| **X3. Process boundary (Geometry Service)** | Run the kernel in a separate process pool with a protocol and artifact store | Strong isolation for crash and bypass classes; target direction | Largest effort; protocol/storage/lifecycle design; not a short-term fix |
| **X4. Trusted-host exception** | Keep the residual and rely on host trust/review | Cheap; honest if documented | X-07 stays open; release/interface-freeze claims remain blocked |

Recommended direction: **X1 now for low-risk public hardening; X2 for native
enforcement; X3 as the durable boundary**; do not claim X-07 closure from unit
tests alone.

### 4.5 Reproducible Linux build and CI requirements (derived; not executed)

The following is derived from read-only source inspection. It is a requirement
inventory, not a claim that any item exists.

| Area | Requirement | Dependency / risk |
|---|---|---|
| Toolchain | Linux x64 host; CMake >= 3.24; Ninja; GCC or Clang with C++20; Python 3 for generated version headers; Node 20 for gates and addon smoke; standard linker/binutils | Compiler/standard-library version must be pinned and recorded; ABI/glibc compatibility policy needed |
| Dependency provisioning | Linux vcpkg triplets or a Linux offline bundle equivalent to the Windows bundle, with per-library SHA-256 and license metadata; source-built vendored libraries; system libraries for sockets/threads/dl; Linux crash-handler helper | The Windows bundle and triplets are not reusable; offline builds need a Linux manifest and a pinned regeneration procedure |
| Native source portability | Replace MSVC-only flags and runtime settings; port SEH-based kernel crash isolation to POSIX signals or an equivalent bounded design; audit Windows-only system libraries, proxy/daemon/crash-reporting branches, export/visibility macros, and path separators | The SEH-to-signal port is a design change, not a build flag; Windows-only tests include runtime facilities with no direct Linux equivalent |
| Test harness | Linux CTest staging for shared libraries and assets; Linux equivalents for ignore lists, extended tier, and test data; triage of Windows-environment failures | The current staging copies DLLs/PDBs and uses Windows system libraries in the test link set |
| ACIS/kernel | A legally cleared Linux ACIS SDK distribution plus a Linux license audit run against the Linux headers; kernel artifact redaction | No Linux SDK/entitlement is evidenced; the license audit tools currently target the Windows SDK headers |
| Secrets | SDK access provided to the runner from a secret store; no SDK paths, license material, or keys in logs or caches; signing keys only in the release environment, never on build runners; scoped registry tokens | Self-hosted runner and secret-handling policy are Owner/Security decisions |
| Artifacts | Linux addon/shared libraries, test executables, sanitized provenance, SBOM, and manifest evidence; retention and access control | The public repository must not receive native binaries or private build evidence |
| Caches | Pinned dependency bundle or vcpkg binary cache, compiler cache, and Node/pnpm cache; hash-pinned, non-secret, and protected against poisoning | Caches must never satisfy a gate with stale dependency definitions; the Windows bundle already uses a definition fingerprint |
| Reproducibility | `SOURCE_DATE_EPOCH`-style timestamp normalization, pinned compiler/SDK versions, deterministic archive layout, clean-tree release policy, and a two-build comparison | No two-build comparison or Linux reproducibility evidence exists today |
| CI host | Self-hosted Linux runner with declared CPU/memory/disk, network policy, artifact upload, and log redaction | Managed hosted runners cannot host the licensed SDK or private source |

---

## 5. Recommended sequenced plan (no execution in this audit)

### Phase 0 — Private hygiene and source-only gates (no external approval)

1. In the private native repository, **separate the local-only alternate-kernel
   wiring from the release-policy work**. Commit the release-policy configure
   gate, its Node tool, and the ACIS-license/header, GS-contract, and
   BRep-artifact-audit CTest registrations together; register the source-only
   static ABI gate as a CTest and CI step. Guarantee that a release configure
   with any research/local-only input fails.
2. Extend the private source-only CI workflow (Ubuntu) to run: interface freeze,
   interface manifest check, static ABI gate, release-policy source mode, GS
   contract check, and BRep artifact-audit self-test. Keep it independent of
   ACIS and the research kernel.
3. Refresh the public X-07 text and docs index: record that the three wiring
   hunks are committed in the private native repository (2026-12-07), that the
   static gate passes but is not yet CI-wired, and that release-policy wiring is
   still local-only. This is docs-only; X-07 stays open.
4. Define a **public-safe native provenance schema** (source commit, dirty
   state, SDK identity, dependency pins, artifact hashes, build mode) and a
   native SBOM component inventory process (proprietary components by
   name/version/license only; no binaries). Keep private evidence private.
5. Produce a **Linux portability inventory** in the private repository: platform
   guards, MSVC-only options, Windows system libraries, SEH usage, crash-handler
   and daemon paths, test suites that are Windows-only, and ACIS Linux
   requirements. No port code yet.

Exit evidence: private commits (no public hashes), green source-only CI run,
refreshed public residual text, provenance schema draft, portability inventory.
Do not claim Linux support, release readiness, or X-07 closure.

### Phase 1 — Owner/ARB/Legal decisions

6. Decide whether Linux is a product target. If not, record the no-Linux claim
   and keep Option A with explicit fail-closed compatibility. If yes, approve
   Option B as the target and Option D only as an interim demonstration.
7. Legal/vendor: ACIS Linux distribution and entitlement; ACIS on CI runners;
   redistribution scope for any artifact; SBOM disclosure of proprietary
   components; libslvs/GPL posture for any Linux container or artifact.
8. Security/Release Owner: signing authority (cosign keyless vs KMS/HSM), SBOM
   tool/format, attestation level, key custody/rotation, release environment.
9. ARB: sign or supersede ADR-G0-19; approve any `BRepData` schema/format change
   ADR and any native interface version bump; decide the X-07 residual strategy
   (X1/X2/X3) and the host trust model.

Exit evidence: recorded Owner/Legal/ARB decisions with scope and conditions.
Until then, no Linux build, no SDK on CI, no signing, no release.

### Phase 2 — Private native hardening and Linux port

10. Windows release candidate: clean build with the release policy ON, full
    CTest, addon handshake smoke, sanitized provenance, two-build comparison,
    and artifact-mode editor smoke on the exact archive.
11. X-07 native work: entry validation and tag enforcement for convert/restore/
    clone, binary/aspect policy, and any public snapshot design approved in
    Phase 1; run the real-stack negative matrix.
12. Linux port as a non-default platform target: POSIX crash isolation, Linux
    dependency bundle/triplets, test staging and suite triage, ACIS Linux
    integration only after Legal clearance.

Exit evidence: reproducible Windows candidate inputs; native negative tests;
Linux build/CTest evidence (private); no release.

### Phase 3 — Managed CI and release-candidate evidence

13. Self-hosted Windows nightly: build, CTest, addon smoke, static/interface/
    release-policy gates; cache the pinned dependency bundle; never log SDK
    paths or license material.
14. Self-hosted Linux job after the port; same gate set.
15. Release-candidate job: generate unsigned SBOM and provenance, assemble
    manifest inputs, run `verify`/`verify-files`/`render`/hygiene, and archive
    evidence for the release environment.

Exit evidence: green native CI history, candidate manifest inputs, unsigned
SBOM/provenance artifacts. Signing still not performed.

### Phase 4 — Release readiness (still not a release)

16. In the release environment, sign images/artifacts/manifest/SBOM/
    attestations with the approved identity; verify signatures and subject
    digests; reconcile registry digests and OCI labels.
17. Release Owner runs the release gate, verify-stack, artifact-mode smoke, and
    rollback drill on the exact tag; per-tag approvals are recorded.

No step in this audit performs Phase 4.

---

## 6. Test and evidence plan

### 6.1 Gate matrix

| Gate | Where | Prerequisites | Evidence | Blocks |
|---|---|---|---|---|
| Interface freeze / manifest | Private native CI (Ubuntu) | Node only | CI log | Native ABI/op drift |
| Static ABI gate | Private native CI (Ubuntu) | Node only | CI log | Frozen surface drift |
| Release-policy source mode | Private native CI (Ubuntu) | Node only | CI log | Research/local-only inputs in a release tree |
| GS contract / artifact-audit self-test | Private native CI (Ubuntu) | Node only | CI log | Contract/format drift |
| Windows configure+build+CTest | Self-hosted Windows | VS, CMake, Ninja, dependency bundle, licensed SDK (redacted) | Build/CTest logs, provenance | Native compile/test regressions |
| Addon handshake smoke | Self-hosted Windows | Built addon | Smoke log | Missing/mismatched PSBRep identity |
| Public core/editor guards | Public CI | TypeScript workspace | CI log | Public bypass regressions |
| Real-stack e2e (N3B/N3C/N3D/N3E, X-07) | Isolated stack | Hub/MS/addon/browser | Sanitized e2e report | False closure claims |
| Linux build+CTest | Self-hosted Linux | Port + Linux ACIS clearance | Build/CTest log | Linux support claims |
| Release manifest/evidence | Release environment | SBOM/signature/attestation/provenance files | `verify`, `verify-files`, `render`, hygiene, signature verification | Industrial release |
| Artifact-mode smoke | Release environment | Exact release archive | Editor smoke log | Release acceptance |
| Reproducibility | Build environment | Pinned inputs | Two-build comparison report | Reproducible-release claim |

### 6.2 Windows-verifiable vs not

**Verifiable on Windows (with the rebuilt addon):** public guard unit tests,
handler/TOCTOU behavior, clone and aspect round-trips, binary restore behavior,
tag round-trip, changeset apply/revert behavior, artifact-mode smoke, real-stack
negative cases that are reachable from the product UI/IPC.

**Not verifiable on Windows:**

- Linux addon build, ELF export surface, glibc compatibility, and Linux CTest.
- POSIX crash isolation and Linux process/container behavior.
- The experimental Linux MS container and any Linux release artifact.
- Linux ACIS entitlement/runtime behavior.
- Browser-unreachable cases (structured clone flattens accessors/Proxies before
  the backend sees them); these need a source-level or non-browser IPC harness,
  not a different OS.
- Signature/SBOM/attestation verification, which requires the release
  environment regardless of OS.

### 6.3 Evidence quality rules

- Only the exact release archive/tag is acceptable for artifact smoke; a source
  checkout run is not artifact evidence.
- Unit tests cannot substitute for real-stack negatives; skipped tests are not
  passes.
- SBOM/signature/provenance files are evidence only after cryptographic and
  semantic verification in the release environment; local hashing alone proves
  file existence.
- Do not publish private native evidence (paths, hashes, binaries, logs) in the
  public repository. Public records may carry sanitized versions and digests
  only as approved by ADR-G0-19/P0-07.
- Never publish a license key, vendor install root, or SDK archive.

---

## 7. Explicit blockers and required decisions

### 7.1 Legal

| ID | Question | Why it blocks | Required decision |
|---|---|---|---|
| L1 | May the licensed ACIS SDK be installed and used on Linux build/CI machines, and may a Linux distribution be obtained? | Without it, no Linux BRep build can exist | Legal/vendor written conclusion and entitlement scope |
| L2 | May ACIS binaries/artifacts be stored on CI and redistributed in a Linux artifact, and under what terms? | Linux release artifacts would contain proprietary kernel binaries; CI storage also needs vendor terms | Redistribution, storage, notice, export, and artifact-scope decision |
| L3 | How much ACIS component detail may appear in an SBOM or public provenance record? | SBOM/signing requires component inventory; public boundary forbids native detail | Legal/Security-approved disclosure level |
| L4 | Is the GPL solver acceptable in any Linux container, artifact, or image? | Current policy is pure-SaaS only; the experimental Linux container links it | Keep stop-ship, obtain a compliance path, or remove it |
| L5 | Is the `BRepData` format/tag change a schema/format change requiring a migration ADR? | A public round-trip must not silently drop provenance | ADR + versioning/migration decision |

### 7.2 Owner / ARB

| ID | Decision |
|---|---|
| O1 | Linux product target: yes/no; if yes, approve Option B and any interim Option D scope |
| O2 | X-07 strategy: public hardening + native enforcement + process boundary; accept or reject the trusted-host residual |
| O3 | Release signing authority and SBOM tool/format; approve the release environment and key custody |
| O4 | CI runner posture: licensed SDK on self-hosted runners, secret handling, cache policy, log redaction |
| O5 | Sign or supersede ADR-G0-19; approve interface/schema ADRs if native changes are required |
| O6 | Assign the Release Owner (G-R9) and per-tag approval separation |

### 7.3 Release Owner

| ID | Decision |
|---|---|
| R1 | Accept the release gate/evidence requirements and the exact-artifact smoke rule |
| R2 | Approve the release topology: external Windows modeling server plus Linux stateless containers, or a future Linux native build |
| R3 | Execute the eventual release; this audit performs no release |

### 7.4 Private repository follow-ups (no detail published here)

- Commit the release-policy configure gate and Node tool separately from
  local-only alternate-kernel wiring; never commit the local-only blocks.
- Register the static ABI gate in CMake and CI; wire optional TS/native op-enum
  parity to the public source path in a controlled job.
- Record build-input pins (compiler, SDK identity, dependency bundle, source
  commit, dirty state) and the Linux portability inventory in the private repo.
- Refresh the X-07 residual ledger after the 2026-12-07 wiring commit.
- Designate which native interface/schema changes are required for `BRepData`
  round-trip and obtain the corresponding ADR before implementation.

A private follow-up is required for all items in this subsection because their
details are outside the public boundary. None of them is reproduced in this
document.

---

## 8. Public references

- [`EXCEPTIONS.md`](./EXCEPTIONS.md) — X-07, X-08, X-09, X-12 and related entries.
- [`PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`](./PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md) — X-07 guards, evidence, and residual list.
- [`AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`](./AG1-RPC-V2-WRITE-STATUS-2026-12-07.md) — current X-07 write/restore residuals.
- [`ADR-G0-19-supply-chain-sbom-license.md`](./ADR-G0-19-supply-chain-sbom-license.md) — supply-chain, SBOM, signing, license gates (Proposed).
- [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md) and [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md) — manifest/evidence requirements and limitations.
- [`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md) — release inputs, evidence, and approval checklist.
- [`../operations/LINUX-MS-CONTAINER.md`](../operations/LINUX-MS-CONTAINER.md) — experimental Linux MS container, GPL stop-ship, partial reproducibility.
- [`ADR-MAP-02-geometry-service-process-topology-DRAFT.md`](./ADR-MAP-02-geometry-service-process-topology-DRAFT.md) — process topology direction relevant to X-07 bypass isolation.
- [`ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`](./ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md) — license/kernel capability boundaries.
- [`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §3 — G-R1..R9 release gaps.
- [`../ITWINJS_CORE_MODIFICATIONS.md`](../ITWINJS_CORE_MODIFICATIONS.md) — public core/native-adjacent modification ledger.
- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — public CI scope (no native build/CTest).

---

## 9. Final status

- This audit does **not** change G0/G1/G2/G3, Stage 1, X-07, X-08, X-09, or
  any license/capability status.
- No release is ready or authorized. There is no release manifest, SBOM,
  signature, attestation, or Linux native artifact.
- The recommended next action is Phase 0: private hygiene, source-only CI
  gates, ledger refresh, provenance schema, and a Linux portability inventory.
  Phase 1 decisions must precede any Linux build, SDK-on-CI, signing, or
  release work.
