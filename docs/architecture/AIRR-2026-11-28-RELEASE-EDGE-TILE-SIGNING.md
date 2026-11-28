# AIRR: Release-edge tile URL signing (`edge_exp` / `edge_sig`)

- Title: Release-edge tile URL signing — MS signing side, `secure_link` canonical scope, TTL/rotation/logging/failure semantics
- Date: 2026-11-28
- Owner: P1 Architecture/Platform (release edge); co-owners: private modeling-server owner, Release Owner; security/ARB review. Roles only, no invented names; signatures are blank in §9.
- Related: [`../operations/RELEASE-EDGE.md`](../operations/RELEASE-EDGE.md) §4.1/§4.2/§8; [`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md) §7.2e; [`B3.1g-NEGATIVE-MATRIX-2026-11-24.md`](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) §11.8; [`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §16.5/§17; [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md); [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md); [`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md) P0-04.
- Repos: private modeling-server (future implementation; source is in the private backend repo, not here) and public `tiangong-kaiwu` release config/tests/docs. `@luban-cad/shared`, `web`, `viewer`, `editor`, `itwinjs-core`, Hub, webhook-agent and native are **unchanged** by the proposed slice.
- ADR: **not required for the proposed slice under P0-04** — no new package/RPC/shared contract/schema/migration/native/render/solver interface/AI tool. This is a private MS configuration + public release-edge config change. If P1/ARB classifies the edge-signature scope as an architecture/security decision requiring an ADR, an ADR must be added before implementation; this AIRR does not replace it.
- Current implementation state: **none**. This task is docs-only. No code/config/migration/test change, no commit/stage, no push/publish.

> **Status: Proposed; owner/ARB/release owner approval required before implementation. Tile signing is not implemented; release-edge app tile reads currently fail closed (24×403, 0×200 in P1-P3-T1). No release claim.**
>
> This document does not claim tile rendering, release/live deployment, production PKI, tracked release-compose execution, per-user tile authorization, SAS replay protection, or any Gate result. Gate state remains **G0 NO-GO, G1 0/15, G2 unfrozen, G3 not started**.

---

## 0. Decision summary (for reviewers)

The proposed minimal slice signs at the **existing private MS tile storage wrapper's download-config path** and changes the release-edge `secure_link` formula from the full request path (`$uri`) to a **canonical iModel tile-scope URI**:

```text
canonical_scope_uri = /azurite/<account>/<iModelId>
signing_message     = <edge_exp> + canonical_scope_uri + ":" + <secret>
edge_sig            = base64url(MD5_UTF8(signing_message))   # no padding
```

This is the only placement that fits the existing per-iModel `TransferConfig` seam without adding a per-tile signing endpoint, a second tile pipeline, a shared/RPC contract change, or a viewer change. Its consequence is deliberate and must be approved explicitly:

- The signature is **iModel-scoped**, not object-path-scoped. A valid `edge_sig` authorizes any tile object under that account+iModel (with a valid Azurite SAS) until `edge_exp`.
- It is **not** per-user authorization, not a single-use token, and not a replacement for the container SAS.
- If the owner/ARB requires **full-object path binding**, this AIRR **must not** be implemented as written; a separate AIRR for a per-tile signer (MS/BFF endpoint or viewer change) is required.

The release edge remains fail-closed until the signer is implemented, deployed with the same secret, and proven by the test plan in §7.

---

## 1. Goal and acceptance

### 1.1 User/business problem

The release edge already has a storage gate, but the application cannot satisfy it. The release edge requires every tile blob request to carry `edge_exp`/`edge_sig`; the private modeling-server currently emits only the Azurite container SAS through the upstream tile `TransferConfig`. As a result, the real editor connects and opens a native briefcase, but browser tile reads are rejected at the edge:

- P1-P3-T1 recorded **24 tile requests (18 initial + 6 reattach), all 403, 0×200** in the release-edge-shaped canary.
- Tile rendering is therefore **unproven**, even though editor connection, briefcase download/open, CR-04/CR-06 and pending-txn behavior were exercised in the same canary.
- The current static release-edge tests prove the gate is **fail-closed**; they do not prove a signer exists.

The goal is to make release-edge tile reads work **without** reopening anonymous `/azurite`, **without** a second tile pipeline, and **without** claiming per-user authorization.

### 1.2 Evidence read for this AIRR

| Source | What it establishes |
|---|---|
| `deploy/release/nginx-tls.conf.template` | The only released `/azurite` proxy is the tile regex; `secure_link $arg_edge_sig,$arg_edge_exp`; missing/forged → 403, expired → 410; all other `/azurite` paths → 404; `/tiles`/`/storage`/`/blob` aliases → 404. |
| `deploy/release/nginx.conf` | Access log records method/URI but **not the query string**, so SAS and `edge_*` do not enter nginx access logs; `no-store` map covers `/azurite`; `X-Request-ID` is validated/forwarded. |
| [`docs/operations/RELEASE-EDGE.md`](../operations/RELEASE-EDGE.md) §4.1/§4.2/§8 | Documents the current full-path formula, the short-TTL replay caveat, the MD5 limitation, and the known fail-closed residual: the frontend builds `baseUrl + object key + SAS` and does not append `edge_*`. |
| `scripts/test/release-edge.test.mjs` | Asserts the release template's current `secure_link_md5 "$secure_link_expires$uri:${RELEASE_TILE_SIGNING_SECRET}"`, 403/410 branches, non-tile 404s, no bare Azurite proxy, and dev cert-free behavior. |
| [`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §16.5/§17 | Release-edge app 24×403/0×200; tile rendering and per-user tile auth unproven; editor connected; tracked release compose/PKI not run. |
| [`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md) §7.2e | Same canary evidence and exact unproven scope. |
| [`B3.1g-NEGATIVE-MATRIX-2026-11-24.md`](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) §11.8 | `tile.public-url.anonymous` remains **unproven**; storage is **partial**; release/live edge not proven. |
| Private MS tile storage wrapper/config/startup (read-only; no private paths/tokens copied) | The private MS tile storage wrapper's download-config path only rewrites `baseUrl`; upstream `TileStorage.getDownloadConfig(iModelId)` returns a per-iModel `TransferConfig` (`baseUrl`, `expiration`, plus a runtime `authentication` SAS string); Azurite uses a **container** SAS. The frontend caches one config per iModel and appends `<iModelId>/tiles/<tree>/<guid-or-changeset>/<content>` later. |

### 1.3 Root cause (why the edge is 403, not why auth is missing)

The tile URL is assembled in two places separated by time:

1. **MS config time**: `getDownloadConfig(iModelId)` returns one config for the whole iModel. It knows `iModelId`, the account, the SAS and the expiry, but **not** the later tile object path (`treeId/guid/contentId`).
2. **Browser download time**: `MissAwareFetchCloudStorage` (public viewer; same URL shape as upstream `FetchCloudStorage`) builds:
   ```
   <baseUrl>/<iModelId>/tiles/<tree>/<guid|changeset>/<content>?<authentication>
   ```
   It has no signing secret and no per-tile MS callback. The frontend `TileStorage` caches the `TransferConfig` per iModel until `expiration`.

Therefore the only existing seam that can add edge parameters is the **per-iModel config**. A full-object `$uri` signature cannot be produced there. This is the central architectural constraint, not an implementation detail.

### 1.4 Acceptance targets (all **not executed**; implementation requires approval)

1. **Signature parity**: an independent MD5/base64url implementation and the MS signer produce the same `edge_sig` for fixed vectors, and the exact nginx formula verifies them.
2. **Release nginx runtime**: valid signed tile → 200 (through to a seeded object/SAS); missing/malformed/forged → 403; expired → 410; non-tile → 404; `/tiles|storage|blob` aliases → 404; valid signature but missing SAS → 403 from Azurite, not a gateway bypass.
3. **Real browser rendering**: in an isolated release-edge-shaped stack with the signer enabled, the real app's tile requests include both the SAS and `edge_*`; signed tile requests produce 200s (and 204 miss sentinels where applicable), **0 edge 403s for signed tile requests**, and the viewer renders with a screenshot/network record.
4. **Dev regression**: with the signer off/unset, dev `/azurite` tile behavior and Vite/dev-nginx tests are unchanged; dev never requires the secret.
5. **Secret/log hygiene**: no **deployment** secret, SAS, real `edge_sig`, or full signed URL in public docs, repo, nginx access logs, or MS logs; a redaction test covers the signer errors. The public test fixture in §7.2 is clearly non-deployment and must never be reused.
6. **Rollback**: disabling/unsetting the signer returns to the current fail-closed behavior; no data migration or anonymous fallback.
7. **Public secret-format gate**: the release gate and static checks enforce `^[A-Za-z0-9_-]{32,128}$` before deployment, not only MS startup; the compose comment/docs are aligned and the check never prints the secret.

Until 1–7 are evidenced, this AIRR remains Proposed and release tiles remain unproven.

### 1.5 Non-goals (explicit)

- **No per-user tile ACL / no per-user authorization claim.** Tile remains a bearer capability (`SAS + edge_sig`), shareable and replayable until expiry. C7 session cookies are not tile ACL.
- **No SAS replay protection or user binding.** The existing container SAS remains a bearer token; this AIRR only adds an edge expiry gate.
- **No single-use URL/nonce.** `secure_link` has no nonce semantics.
- **No object-level signature binding in the proposed MVP.** See §0/§5.3; a full-object signer is a separate design.
- **No replacement of Azurite, no storage backend/migration change, no object lifecycle change.**
- **No new tile pipeline, no new RPC/IPC/shared DTO, no viewer URL change.**
- **No C7 enforce/C5/multi-user/HA/release claim; no tracked release compose or production PKI execution.**
- **No load/scale (LS) or performance certification.** Functional canary only.

---

## 2. Related capability inventory

| Repo/layer | Relevant capability | Existing API/implementation | Reuse decision |
|---|---|---|---|
| itwinjs-core | Server tile storage and transfer config | `TileStorage.getDownloadConfig(iModelId, expiresInSeconds?)`; `TransferConfig { baseUrl, expiration, storageType, authentication* }`; Azure storage uses a **container** SAS | Reuse unchanged; no fork/P0-08 change |
| itwinjs-core | Frontend tile config cache and URL builder | `core/frontend` `TileStorage` caches per iModel until `expiration`; `FetchCloudStorage` builds `baseUrl/objectKey?authentication` | Reuse unchanged |
| luban-cad/packages/viewer | Browser tile download wrapper | `MissAwareFetchCloudStorage` (same URL shape; translates 204/404 miss) | Reuse unchanged; no secret in browser |
| luban-cad/packages/shared | Cross-repo contracts | Feature RPC/IPC; no tile URL DTO | No change; no version bump |
| Private MS | Tile storage wrapper / startup | The private MS tile storage wrapper wraps `IModelHost.tileStorage`, rewrites `baseUrl` to `/azurite/<account>`, and is wired from the existing private tile-cache config (storage switch, account/key, optional public base URL); exact private names stay in the private implementation reference | **Extend** this wrapper and config; no new RPC |
| Private modeling-server | Azurite SAS generation | Upstream `AzureServerStorage.getDownloadConfig` (container SAS) via `IModelHost` tile cache credentials | Reuse; never expose account key to clients |
| Public deploy/release | Edge storage gate | `nginx-tls.conf.template` tile regex + `secure_link` + 403/410 + 404 fallbacks; `nginx.conf` no-query access log | Reuse template/location/module; update the md5 input after approval |
| Public scripts/tests/docs | Static release contract | `scripts/test/release-edge.test.mjs`; `RELEASE-EDGE.md`; `release-profile.json` required input | Update formula/tests/docs in implementation; keep input name |
| webhook-agent / Hub / native | Baseline, identity, geometry | Not on the tile download path | No change |
| BFF | `/api` JWT/rate-limit proxy | Not on the current tile path; a per-tile BFF signer would add an authenticated hop and viewer/route work | Not used in proposed MVP (see §5.2) |
| DanQing / reference clients | Rendering/other storage | Not applicable | No change |

---

## 3. Reuse decision matrix

| Required capability | Candidate reuse | Coverage | Decision | Why not create new | License/constraint |
|---|---|---|---|---|---|
| Tile object storage and read credential | Upstream `TileStorage` + Azurite container SAS | Full for current storage | **Reuse** | No second storage/pipeline; no account key exposure | Existing project code |
| URL config seam | Private MS tile storage wrapper's `getDownloadConfig` | Knows iModel/account/SAS/expiry; not tile key | **Extend** | Existing first-party wrapper; no new RPC | Private MS |
| Edge expiry gate | nginx `ngx_http_secure_link_module` | MD5 + expiry; 403/410 | **Reuse module/location; change md5 scope** | No custom auth gateway needed for MVP | Official nginx image/module |
| Secret input | Release profile `RELEASE_TILE_SIGNING_SECRET` | Already required; 32–128 `[A-Za-z0-9_-]` | **Reuse input**; map same value to MS host env | Avoid a second secret name/rotation path | Secret store only |
| URL construction | Viewer `MissAwareFetchCloudStorage` | Builds exact path/query shape | **Reuse unchanged** | No frontend change needed for iModel scope | Public viewer unchanged |
| Per-tile signing | No existing seam; would be new endpoint/RPC/viewer hook | None | **Not chosen** | Would add a second path, open oracle, or shared contract | Requires separate AIRR/ADR |
| Observability | nginx no-query log + MS logger | Existing | **Extend redaction** | No new audit pipeline | No secret/SAS logging |

**No second tile pipeline** is introduced: the browser still downloads the same Azurite tile object through the same `/azurite` proxy; only the edge query parameters and verification input change.

---

## 4. Cross-repo impact

| Repo/layer | Change (future implementation) | Contract/schema | Tests | Release |
|---|---|---|---|---|
| Private MS | Private MS tile storage wrapper signing; new private signing mode/secret/TTL config; startup validation; redacted logging | No shared/RPC/schema; internal config only | Pure signer unit tests; wrapper tests; startup/negative tests | MS build digest/commit in release record (later) |
| Public release config | `deploy/release/nginx-tls.conf.template`: `secure_link_md5` input from `$uri` to account/iModel scope; comments | Release-internal HTTP gate; no `shared` interface | `scripts/test/release-edge.test.mjs` formula/negative assertions | Nginx image digest + config commit in release record (later) |
| Public release docs | `docs/operations/RELEASE-EDGE.md` §4.1/§4.2/§8: canonical scope, signer implemented/remaining, rotation/TTL | Public operational contract | Link checks | Same release train as config |
| Public viewer/web | **None** | None | Existing tile URL tests unchanged | No rebuild required for tile signing |
| `@luban-cad/shared` | **None**; versions stay `LubanFeatureRpcInterface 1.85.0`, `LubanRpcInterface 1.1.0`, `LUBAN_IPC_INTERFACE_VERSION 1.1.0` | No bump | Contract freeze unchanged | No shared release |
| Hub / webhook-agent / native / itwinjs-core | **None** | None | Existing suites unchanged | None |
| Release/ops | Inject the same secret into the MS host process and nginx; set signer mode; run edge probes; rotate/rollback runbook | `RELEASE_TILE_SIGNING_SECRET` remains required; no new public input | Release gate probes | Release Owner approval required |

### 4.1 Contract-change-board and freeze treatment

- This is **not** a `@luban-cad/shared`, RPC, schema, FeatureOp, native or Hub REST change. No `contract-freeze.json` bump and no interface-freeze row change.
- It **is** a behavioral cross-repo release contract: private MS mints `edge_exp`/`edge_sig`; public nginx verifies them. The current documented full-URI formula changes. Per `CONTRACT-CHANGE-BOARD.md` §2/§3, a Proposed entry **CCB-20261128-001** is registered in that board's §9 for this contract. Status is **Proposed; no approval**; it is a required pre-implementation gate, not an approval.
- No `EXCEPTIONS.md` entry is proposed. If implementation accepts a permanent limitation (e.g., iModel-scoped rather than object-scoped signatures, or MD5), the owner must decide whether it is a security residual requiring an exception; this AIRR does not pre-register one.

### 4.2 Version/compatibility matrix

| Client/config | MS signer off | MS signer on (new formula) |
|---|---|---|
| Release nginx old formula (`$uri`) | Tiles 403 (current fail-closed) | Tiles 403 (signature mismatch) |
| Release nginx new formula (scope) | Tiles 403 (unsigned) | Tiles 200/204 with valid SAS+signature |
| Dev nginx (no `secure_link`) | Tiles work as today | Edge params are passed to Azurite; this combination is not supported/verified; dev must keep signer off |
| Old full-URI signature | 403 under new formula | 403 |
| Baseline/non-tile path | 404 | 404 |

Deploying either side alone is **fail-closed**, never anonymous. There is no data migration and no compatibility window for a signer that never existed in production; the private canary probe harness must be updated to the new formula.

### 4.3 Pre-implementation gates (all required before approval/implementation)

1. **Secret format — public gate + MS gate**: `RELEASE_TILE_SIGNING_SECRET` must match `^[A-Za-z0-9_-]{32,128}$`. A **public release-gate check** (release-time env validation) and a **public static check** (e.g., `scripts/test/release-edge.test.mjs` / release-profile test locking the pattern in the template/comment/docs) are required in addition to MS startup validation. Reject base64url padding `=`, `+`, `/`, whitespace, `$`, quotes, and lengths outside 32–128; do not normalize/strip padding. The current static release-edge test checks presence only, so MS-only validation is insufficient.
2. **Compose comment alignment**: the `docker-compose.release.yml` `RELEASE_TILE_SIGNING_SECRET` message has been aligned in this docs pass to `32-128 chars [A-Za-z0-9_-], no '=' padding`; it no longer claims base64url/hex `>=32` (base64url padding `=` and `+`/`/` conflict). This is a comment/error-message alignment only; no compose behavior change. A static check must lock the aligned text/pattern before implementation so it does not drift, and operators must not supply an invalid value.
3. **Rotation guidance supersession**: `docs/operations/RELEASE-EDGE.md` §4.1 currently requires updating nginx and the signer and using dual-write/gray rotation before revoking the old secret. If this AIRR is approved, it **supersedes** that guidance for the MVP: coordinated single-secret rotation with a bounded fail-closed window, no zero-downtime claim. The implementation/approval change **must update** `RELEASE-EDGE.md` §4.1/§8 (or the owner must choose a dual-secret/`edge_kid` design and revise this AIRR). Until that update, the documents conflict and release is blocked.
4. **CCB registration**: Proposed entry **CCB-20261128-001** is registered in `CONTRACT-CHANGE-BOARD.md` §9 (status **Proposed**, no approval). Implementation requires direction from a non-requester P1 contract owner plus owner/ARB/Release Owner decisions; this AIRR does not approve itself.
5. **Object-path and method hardening decision**: because the signature is iModel-scoped, the nginx tile location regex/proxy path is the **only object-path constraint**. Before implementation, decide whether the tile location must add a method gate (`limit_except GET HEAD { deny all; }`) when it is absent; tests must cover traversal/encoded separators, non-GET methods, and account/iModel case normalization (see §7.3/§7.6). If non-GET methods are forwarded, prove the read SAS cannot write or add the restriction; do not accept a signed write path.

---

## 5. Data, security, secret and failure semantics

### 5.1 Data/transaction boundary

- Data fact source remains iModel/BIS + params; tile cache is a derived rendering artifact. No schema, params, migration, old fixture or checkpoint change.
- No user edit, no `BriefcaseTxns`/undo, no write lease, no new audit transaction. Tile reads are read-only; the existing no-store/edge gate remains.
- No object deletion/rewrite; no container ACL change in this slice.

### 5.2 Signing placement decision

| Placement | Can know per-tile path? | Caller/auth context | Frontend change | Extra network hop | Verdict |
|---|---|---|---|---|---|
| **Private MS tile storage wrapper's `getDownloadConfig`** | No; per-iModel config | Existing tile-config RPC/IPC session | None | None | **Chosen for MVP** (iModel scope) |
| MS HTTP per-tile signing endpoint | Yes | None unless new auth; otherwise a signing oracle | None if redirect baseUrl | One redirect per tile | Rejected for MVP: second path, oracle risk, extra hop |
| BFF `/api` per-tile signer | Yes | Existing JWT/rate limit | Viewer or redirect change | One BFF hop per tile; rate limit | Not chosen; candidate only if object-level binding is required (separate AIRR) |
| Viewer `MissAwareFetchCloudStorage` computes signature | Yes | Secret would be in browser | Yes | None | Rejected: secret exposure |
| New RPC/IPC per-tile method | Yes | Session auth | Yes; shared contract | RPC per tile | Rejected: shared contract/versioning, out of scope |
| nginx auth gateway (`auth_request`/mTLS/JWT) replacing signature | Yes | Gateway identity | Possibly | Per-tile auth call | Different architecture; not this AIRR |

The chosen placement mints during an existing tile-config read and does not add a new signing endpoint. It does **not** establish per-user access to the iModel; the caller-facing authentication/ACL of that existing read remains whatever the MS RPC/IPC surface already enforces (B3/C7), and this AIRR makes no per-user claim.

### 5.3 Exact signature contract (must match nginx byte-for-byte)

**Canonical scope URI** (not the full object path):

```text
canonical_scope_uri = "/azurite/" + <account> + "/" + <iModelId>
account              = [A-Za-z0-9][A-Za-z0-9._-]*       (validated, no percent escapes)
iModelId             = [A-Za-z0-9][A-Za-z0-9._-]*       (GUID in practice; exact case)
edge_exp             = floor(Date.now()/1000) + TTL    (canonical unsigned decimal, no leading zeros)
signing_message      = String(edge_exp) + canonical_scope_uri + ":" + <secret>
edge_sig             = base64url(MD5_UTF8(signing_message))   # no "=" padding
```

**Proposed nginx replacement** (same change as the signer; not applied in this task):

```nginx
secure_link $arg_edge_sig,$arg_edge_exp;
# iModel-scoped tile signature. $tile_account/$tile_imodel are named captures
# from the tile location regex; do NOT use $uri here (the signer cannot know
# the per-tile object path at config time).
secure_link_md5 "$secure_link_expires/azurite/$tile_account/$tile_imodel:${RELEASE_TILE_SIGNING_SECRET}";
```

**Parity table:**

| Element | MS signer | Nginx |
|---|---|---|
| Expiry | `String(edge_exp)` | `$secure_link_expires` (from `$arg_edge_exp`) |
| Canonical URI | `/azurite/<account>/<iModelId>` | literal `/azurite/` + `$tile_account` + `/` + `$tile_imodel` |
| Separator before secret | `:` | `:` |
| Secret | MS env bytes (same value as nginx input) | envsubst literal in template |
| Digest | MD5 over UTF-8, base64url unpadded | `secure_link_md5` base64url compare |
| Query names | `edge_exp`, `edge_sig` | `$arg_edge_exp`, `$arg_edge_sig` |

The colon before the secret remains mandatory (without it nginx can merge the secret's first character into the variable name). The secret must match `^[A-Za-z0-9_-]{32,128}$` so it is safe for envsubst/nginx and URL-adjacent use; any other character set is a startup failure.

**Why this is not the old full- `$uri` formula:** `getDownloadConfig` is called once per iModel and its `authentication` string is reused for every tile; no per-tile secret/signature is available to the browser. Changing the formula is therefore part of the design, not an optional tweak. The existing documented full-URI formula and the P1-P3-T1 probe harness (`${exp}${uri}:${secret}`) become **invalid** under the new edge and must be updated together; no production signer exists today, so this is not a live compatibility break.

The edge location regex already restricts requests to `/tiles/...`; the signature scope is the account/iModel namespace. This is intentional: adding `/tiles/` to the hash would not change the set of accessible objects and would make a path-layout change invalidate signatures.

**Security consequence (must be approved):** `edge_sig` is bound to account+iModel and TTL, not to `<tree>/<guid>/<content>`. An attacker who obtains one signed tile URL can reuse the signature for any other tile path in the same iModel while the SAS is valid and before `edge_exp`. This matches the existing container-SAS granularity (the SAS is already container/iModel-scoped), but it is weaker than the current documented full-path gate. If object-level binding is required, stop and write a separate AIRR for a per-tile signer.

**Signer shape (proposed, no code in this task):**

```text
cfg = await super.getDownloadConfig(iModelId, expiresInSeconds)
if mode == "enforce":
  validate(account, iModelId, cfg.authentication, cfg.expiration, publicBaseUrl)
  edgeExp = min(nowSec + ttl, sasExpirySec)
  sig = sign(edgeExp, account, iModelId, secret)
  cfg.baseUrl = "/azurite/" + account          # exact, no trailing slash
  cfg.authentication = stripEdgeParams(cfg.authentication)
                       + "&edge_exp=" + edgeExp
                       + "&edge_sig=" + sig
  cfg.expiration = new Date((edgeExp - refreshMarginSec) * 1000)
return cfg
```

- `authentication` must be a non-empty query string without a leading `?`; the viewer prepends `?`.
- If the SAS expires sooner than the TTL, cap `edge_exp` at the SAS expiry; if the remaining lifetime is less than the refresh margin, fail the config (do not mint a URL that is already unusable).
- `cfg.expiration` is the frontend's refresh trigger; set it **before** the edge expiry (e.g., 30 s margin) so the browser refreshes the config before its URLs expire.
- The existing private public-base-URL setting in enforce mode must be exactly `/azurite/<configured account>` (relative, no query/hash/trailing slash). An absolute or non-account URL is a startup failure; otherwise a browser could bypass the edge host or the path could diverge from the signed account.
- Enforce mode requires the existing tile-cache storage switch to select Azurite and an initialized `IModelHost.tileStorage`; otherwise startup fails.

### 5.4 TTL and clock

| Parameter | Proposed | Rationale |
|---|---|---|
| Signing TTL setting default | **300 s** | Short-lived but avoids frequent config refreshes; matches RELEASE-EDGE guidance (60–300 s); exact private setting name stays in the private implementation reference |
| Lower bound | **60 s** | Below this, config refresh/in-flight expiry churn dominates |
| Upper bound | **300 s** | Bounds replay; owner may approve a different upper bound only with explicit review |
| Refresh margin | **30 s** | `cfg.expiration = edge_exp - 30 s`; frontend refreshes before URLs expire |
| Clock | NTP-synced MS host and nginx container/host; target skew ≤5 s | nginx compares `edge_exp` to its own clock; 30 s margin absorbs normal skew |
| SAS cap | `edge_exp ≤ SAS expiration` | Avoid minting an edge URL that outlives its storage credential |

`edge_exp` is not extended for leeway. If MS is ahead of nginx, URLs may 410 early; if MS is behind, URLs remain valid slightly longer within the skew. NTP and monitoring are required; no grace window beyond the configured TTL is added. A 410 should trigger a config refresh in the frontend; a persistent 410/403 spike after deployment indicates clock or secret mismatch and must roll back.

### 5.5 Secret handling and rotation

- **Canonical public input**: `RELEASE_TILE_SIGNING_SECRET` (already required by `deploy/release/release-profile.json`; must match `^[A-Za-z0-9_-]{32,128}$`). The release runbook maps the **same value** to the private MS host process through its own private secret setting; exact internal names stay in the private implementation reference. Names may differ; the bytes must be identical.
- **Source**: the deployment secret comes from a secret store/CSPRNG only; it is never generated or committed in the repo, never baked into an image, never placed in a URL (only the derived `edge_sig` appears), never logged. The nginx envsubst/config visibility residual and Docker/host access caveat from `RELEASE-EDGE.md` §8 still apply. The public test fixture in §7.2 is explicitly not a deployment value.
- **Validation**: length/charset at MS startup in enforce mode; invalid → startup failure. This alone is **not sufficient**: the public release-gate/static check in §4.3 must enforce the same `^[A-Za-z0-9_-]{32,128}$` before deployment. nginx input remains a required compose interpolation with no default.
- **Rotation (MVP, coordinated)**: generate new secret; deploy nginx and MS in the same maintenance window; old cached tile configs can fail 403 until the frontend refreshes at their `expiration` (≤ TTL); active sessions may see a short tile miss/regeneration window. Roll back both to the previous secret if needed. **No zero-downtime rotation claim.** A dual-secret/`edge_kid` overlap is a possible follow-up but would change the formula/tests and requires separate review.
- **Conflict/supersession with RELEASE-EDGE**: `RELEASE-EDGE.md` §4.1 currently says nginx and the signer must both be updated and that rotation should use dual-write/gray before revoking the old value. This AIRR's MVP **supersedes that guidance** with coordinated single-secret rotation and a bounded fail-closed window. The implementation/approval change must update `RELEASE-EDGE.md` §4.1/§8 accordingly; otherwise the documents conflict and release stays blocked. If the release owner instead requires dual-write/gray, this rotation section and the formula/tests must be revised (likely a dual-secret/`edge_kid` design) before implementation.
- **Compromise**: rotate immediately, accept fail-closed tile windows, consider reducing TTL; old URLs are invalid once nginx no longer accepts the old secret. SAS revocation remains a separate storage operation.
- **Digest limitation**: `secure_link` uses MD5, not HMAC/SHA-256; it is an expiry gate, not a collision-resistant MAC. ARB/security must accept this residual (already noted in `RELEASE-EDGE.md` §4.1). A future HMAC/auth gateway or mTLS/JWT `auth_request` is out of scope.

### 5.6 Logging, redaction and audit

- **nginx**: keep the existing access log format (`method $uri protocol`), which excludes the query string; do not enable debug/query logging; do not add `$request_uri` or `$args` to logs. Keep `server_tokens off`. The no-store map for `/azurite` remains.
- **nginx error log residual**: `error_log warn` is not query-redacted by the access-log format; upstream error entries can include the request line and therefore SAS/edge parameters. Release must restrict error-log access/retention and verify this in the canary; if zero query leakage is required, add an explicit error-log handling change (not included in this AIRR). Never enable debug.
- **MS**: never log the signing secret, `authentication`/SAS, `edge_sig`, full signed URL, or query string. Log only mode, iModelId, `edge_exp`, result/category (e.g., `minted`, `sas-missing`, `validation-failed`), and redacted error names/codes. Error serialization must not echo URL/host/path/credential (same discipline as the S1 storage error fix).
- **Redaction test**: feed sentinel SAS/secret/edge_sig values through success/error paths and assert none appear in captured logs.
- **Audit**: no per-user audit is added; tile-config reads are existing reads on the MS RPC/IPC surface. Do not claim user attribution or tile ACL from logs.

### 5.7 Failure semantics (fail-closed)

| Condition | Behavior | Client-visible result |
|---|---|---|
| Signer mode `off`/unset (dev/default) | No `edge_*` added; current behavior | Dev tiles work; release edge 403 (current fail-closed) |
| Enforce + secret missing/invalid/charset | MS **startup fails**; no partially signed service | Release deployment fails before serving |
| Enforce + tile-cache storage not Azurite or no tile storage | MS startup fails | No false “signing enabled” posture |
| Enforce + public base URL not exact `/azurite/<account>` | MS startup fails | Prevents host/path divergence |
| Invalid account/iModelId (charset/percent escape) | Per-config **throw**; no unsigned URL | Tile config error; no tile 200 |
| Missing/empty `authentication` or invalid SAS expiry | Per-config throw | No unsigned URL |
| SAS expires before edge refresh margin | Per-config throw (no unusable URL) | Tile config error; caller retries/regenerates |
| Missing/malformed/forged `edge_sig` | nginx `secure_link` empty → 403 | Browser tile 403 |
| Expired `edge_exp` (valid signature) | nginx `secure_link` `"0"` → 410 | Browser tile 410; config refresh |
| Valid signature, wrong account/iModel | Hash mismatch → 403 | No cross-iModel reuse |
| Valid signature, baseline/non-tile path | Regex location does not match → 404 | No baseline access |
| Valid signature + missing/expired SAS | Proxy reaches Azurite; Azurite 403 | 403 (not masked; only 404 is a miss sentinel) |
| Valid signature + missing tile blob | Azurite 404 → nginx 204 sentinel | Frontend treats as miss/regenerates |
| Azurite unavailable | Proxy error/502 | Tile miss/generation fallback; no unsigned fallback |
| Secret mismatch after rotation | 403 until both sides updated | Release gate detects; rollback |
| Clock skew beyond margin | 410 early or valid slightly longer | Monitor; fix NTP; rollback if persistent |
| Replay of a captured URL | Allowed until `edge_exp`/SAS expiry | Bearer semantics; no nonce |
| Signal/restart | Stateless; no nonce/cache; same secret | No data/transaction state |

Any future “shadow”/“warn-only” mode must not emit an unsigned URL to a release edge; the edge is the enforcement point and the only safe fallback is fail-closed.

### 5.8 Security and abuse review

- **Replay/TTL**: short TTL bounds reuse; no single-use semantics. URLs are bearer credentials; sharing them is sharing access until expiry/SAS revocation. Do not call `edge_sig` user authentication.
- **Scope**: iModel-scoped; any tile under the iModel with a valid SAS is readable. The SAS is already container-scoped, so this is not a new storage-scope expansion, but it is weaker than object-path binding. Owner/ARB must explicitly accept.
- **Signing oracle**: the signer runs only inside the existing tile-config call; no public signing endpoint is added. Callers able to obtain a tile config for an iModel can mint URLs for that iModel; per-user iModel access/ACL is **not** enforced by this slice (B3/C7 remain separate).
- **Secret exposure**: the **deployment** secret is never in the browser, URL, logs, public repo, or image; envsubst/MS host residuals documented. The public test fixture is non-deployment. Rotate on compromise.
- **MD5**: collision/MAC limitations accepted only for an expiry gate; ARB/security sign-off required. No claim of cryptographic strength.
- **Anonymous fallback**: none. Non-tile `/azurite` stays 404; aliases stay 404; no bare Azurite proxy; no dev-style prefix strip.
- **Path/method surface**: since the signature is iModel-scoped, the nginx location regex and proxied path are the only object-path constraint. Traversal/dot-segment/encoded-separator, non-GET method, and account/iModel case-normalization probes are mandatory; decide whether the tile location needs `limit_except GET HEAD { deny all; }` when absent. A signed URL must not become a write or baseline path.
- **HITL**: no user-visible irreversible operation; deployment/rotation are release-owner-gated, with rollback to fail-closed. No data deletion.
- **Non-goals**: per-user tile ACL, SAS replay binding, single-use URL, object-level binding (unless separately approved), storage backend migration.

---

## 6. Performance and rendering

- **No extra network hop** for tile downloads: the browser still fetches the same Azurite object through the same nginx location. The only added work is one MD5 per **tile-config** request (one per iModel per refresh interval), not per tile.
- **Config refresh**: one additional existing tile-config RPC per iModel per TTL window (default ~5 minutes); no new push/stream.
- **nginx**: `secure_link` adds a hash comparison per tile request (already present); no change in buffering/caching semantics.
- **Rendering path**: unchanged iTwin viewer/tile storage; this AIRR only changes edge admission. No geometry/visual baseline change.
- **No load/scale (LS) test** is required for this slice and none is claimed. The functional browser canary must still prove real tile 200s and rendering; a high-concurrency/benchmark claim is explicitly out of scope.
- **Failure load**: if signing fails, tile configs throw rather than producing unsigned URLs; this can surface as a tile request failure rather than a generation fallback (only storage-download failures are caught as misses upstream). No anonymous path is used; monitor tile errors during canary.

---

## 7. Test plan (all implementation tests **not run**)

### 7.1 Current evidence (pre-implementation)

- `node --test scripts/test/release-edge.test.mjs` passes **11/11** as a static contract (P1-P2-S1), but it only asserts the **current fail-closed** gate: `secure_link`, 403/410, 404 fallbacks, required secret, no certs.
- P1-P3-T1 real release-edge-shaped canary: app tile requests **24×403 (18 initial + 6 reattach), 0×200**; editor connected and native briefcase opened; rendering unproven.
- No signer unit tests, no valid signed-tile 200, no browser rendering evidence exist yet. Do not mark any acceptance target pass based on the static tests.
- **Design-time formula probe (2026-11-28; not implementation or release evidence):** an ephemeral `nginx:alpine` with the proposed formula and a throwaway config outside the repo passed `nginx -t`; the fixed scope vector returned **200**, expired **410**, missing signature **403**, old full-URI signature **403**, wrong-iModel **403**, and non-tile **404**. This validates nginx variable/`secure_link` semantics only; it did not use the tracked template, Azurite/SAS, a real browser, or release PKI. L3/L4 remain **not run**.

### 7.2 Independent signature vectors

A fixed **test-only fixture** (never a deployment value) locks the formula. The expected digest must be derived by an **independent implementation** (e.g., Python `hashlib.md5` + `base64.urlsafe_b64encode` without padding, or `openssl dgst -md5 -binary` + base64url transform), not by the production signer helper.

```text
secret      = test-only-release-edge-secret-0123456789abcdef   (test fixture only)
edge_exp    = 1893456000                                      (2030-01-01T00:00:00Z; fixed vector)
account     = devstoreaccount1
iModelId    = 0f8fad5b-d9cb-469f-a165-70867728950e
scope_uri   = /azurite/devstoreaccount1/0f8fad5b-d9cb-469f-a165-70867728950e
message     = 1893456000/azurite/devstoreaccount1/0f8fad5b-d9cb-469f-a165-70867728950e:test-only-release-edge-secret-0123456789abcdef
MD5 (hex)   = 7872ec6ab810ee02e7ad7d740a395d53
edge_sig    = eHLsargQ7gLnrX10CjldUw
```

Negative vectors:

| Vector | Expected |
|---|---|
| Old full-object signature for `/azurite/devstoreaccount1/<iModelId>/tiles/tree/guid/content` with same exp/secret (`ZCD6i5mjNaFOMZfJDDmASA`) | **403** under the new formula; must not be accepted |
| Signature for iModel A replayed on iModel B | **403** |
| Missing `edge_exp`, missing `edge_sig`, non-base64url, truncated | **403** |
| `edge_exp` in the past with a correctly computed signature | **410** |
| Test-only fixture used in any deployment | Forbidden; release secret must be random from the secret store |

Unit tests must also cover: config augmentation appends `&edge_exp=...&edge_sig=...` to the SAS; `baseUrl` is exact `/azurite/<account>`; `expiration` is before edge expiry; SAS cap/refresh margin; invalid account/iModelId/SAS/public base URL throws; no sentinel secret/SAS/edge_sig in captured logs; mode off returns the original config unchanged.

### 7.3 Release nginx runtime matrix

Use the **tracked** release nginx template, official nginx with `secure_link`, temporary self-signed certificate/domain/secret, isolated Azurite with a seeded tile-shaped object and a valid read SAS. This is an isolated canary, **not** tracked release compose or production PKI.

| Probe | Expected |
|---|---|
| Valid scope signature + valid SAS + existing tile object | **200** |
| Valid scope signature + valid SAS + missing tile object | **204** miss sentinel |
| Missing `edge_sig` / malformed / wrong secret / signature for another iModel | **403** |
| Correct signature with past `edge_exp` | **410** |
| Valid signature + missing/expired SAS | **403** from Azurite (edge passed; no bypass) |
| Valid signature + baseline/non-tile path | **404** |
| `= /azurite`, `/azurite/`, `/tiles/`, `/storage/`, `/blob/` | **404** |
| Old full-URI signature | **403** under new formula |
| Path traversal/dot segments (`..`, `%2e%2e`, `%2f`, `%5c`, `%00`, double-encoded) in the tile suffix | **400/403/404; never 200 or baseline access**; nginx normalization must not turn a signed tile URL into a baseline path |
| Non-GET tile methods (POST/PUT/PATCH/DELETE/OPTIONS) on a valid signed URL | **403/405 or Azurite 403; no 2xx write**; if the location forwards methods, add `limit_except GET HEAD { deny all; }` or prove the read SAS cannot write (pre-implementation decision) |
| Account/iModel case variants (e.g., `DEVstoreaccount1`, uppercase GUID) with a signature for the exact configured case | **403** for signature mismatch; **404** if the location itself is case-sensitive; never 200 through a case-confused path |
| Encoded path separators/case in account/iModel segments | **403/404**; the regex captures and signature compare the normalized path; no alternate encoding may pass as a different iModel |
| HTTP :80 | 308 to canonical HTTPS (unchanged) |
| Access log | No query string/secret/SAS/edge_sig |
| Error log after upstream failures | Inspect for request-line/query leakage; restrict access/retention; no debug |

Also assert `nginx -t` succeeds with the rendered template and the static test is updated to require the new formula and forbid the old `$uri` formula.

**Mandatory because the signature is iModel-scoped:** the nginx location regex and the effective proxy path are the only object-path constraints. Path traversal/encoded separator probes, non-GET method probes, and account/iModel case-normalization probes must be run on the **tracked** release template (not just the ephemeral formula probe) and must show no 200 for any path outside the signed account/iModel tile namespace. A signed URL must not become a generic storage write path.

### 7.4 Real browser tile rendering

- Isolated release-edge-shaped stack (tracked release edge config; real Hub/WA/MS/native; production web dist; stand-in web/bff if needed; **not** live, not tracked release compose).
- MS signer `enforce` with a temporary secret identical to nginx; real user login and Part Studio.
- Capture browser network + nginx access/upstream logs:
  - Signed tile requests carry both non-empty SAS and `edge_*`.
  - **>0 tile 200s**, **0 edge 403s for signed tile requests**; 204 miss sentinels are allowed only for missing cache entries and must lead to generation, not an unsigned fetch.
  - Viewer renders; screenshot and network counts archived (private evidence may stay private; public doc records only sanitized counts).
- Reattach/reload path: same iModel config or a refreshed config; tiles still 200; no unsigned fallback.
- Expiry/refresh: use a short TTL in an isolated run (if approved) or a past-exp vector; verify 410 then config refresh/reload produces a new valid signature. Do not lower production TTL for this test without release approval.
- Counts must be reported honestly: 24 requests with 0×200 is a **fail**, not a pass; missing SAS (Azurite 403) must be distinguished from edge 403.

### 7.5 Dev regression

- Private signing mode unset/off: the private MS tile storage wrapper output is byte-for-byte the existing config shape (baseUrl rewrite only); no secret required.
- Dev nginx `/azurite` tile path still works (anonymous loopback proxy, 404→204 sentinel); non-tile 404 unchanged; no `secure_link` in dev template.
- `node --test scripts/test/release-edge.test.mjs` updated static tests pass; Vite guard/web tile tests unchanged; no dev compose/cert/secret change.

### 7.6 Failure injection and negative paths

- Secret absent/invalid at MS startup (enforce) → process refuses to start; no half-up service.
- Secret mismatch MS vs nginx → all signed tiles 403; release gate fails; rollback both.
- SAS absent/expired → Azurite 403; edge not bypassed.
- Expired edge signature → 410; refresh behavior observed.
- Clock skew simulation (past/future exp) → 410/valid window; document NTP requirement.
- Azurite down → 5xx/connection failure; tile miss/generation; no anonymous storage access.
- Rotation: old secret rejected after nginx update; new configs work; rollback to old secret; measure the fail-closed window. Verify the documented RELEASE-EDGE guidance has been updated to the approved rotation model; until then treat this as a release blocker.
- Malformed/duplicate query parameters → no crash; invalid signature 403; no secret in error/log.
- Secret format gate: release-time env check rejects values with `=`, `+`, `/`, whitespace, `$`, quotes, newline, or length outside 32–128; static check asserts the regex is documented consistently in the release template/comment/docs/tests; the check must not print the secret. Valid base64url-without-padding values (`-`/`_`) and hex values pass.
- Path traversal/encoded separators: raw and encoded `..`, `%2e%2e`, `%2f`, `%5c`, `%00`, double encoding, and mixed case in account/iModel segments → never 200/baseline; verify nginx normalization and the proxy path agree with the location regex.
- Non-GET methods: POST/PUT/PATCH/DELETE/OPTIONS on valid signed tile URLs → no 2xx/write; if the link is forwarded, confirm Azurite rejects the read SAS for writes and add a method restriction before release; a signed URL must not become a write capability.
- Account/iModel case normalization: signatures for lowercase/uppercase variants are not interchangeable; a case variant must 403 (or 404 at the location), never 200. The browser must use the exact iModelId/account returned by the config.

### 7.7 Exit criteria and evidence levels

| Level | Evidence | Status |
|---|---|---|
| L1 unit | Independent vectors + signer/config/redaction tests | **Not run** |
| L2 static | Updated release-edge formula/negative tests; public secret-format gate/static check; dev unchanged | **Not run** (current static tests only cover pre-change formula and check secret presence, not format) |
| L3 nginx runtime | Matrix in §7.3 with isolated Azurite + temp cert | **Not run** |
| L4 browser | Real tile 200s + rendering screenshot/network; 0 edge 403 for signed tiles | **Not run** |
| L5 failure | §7.6 | **Not run** |
| LS | Not required; not claimed | N/A |

A release candidate must have L1–L5 evidence, no deployment secret/SAS in logs, and Release Owner sign-off. This AIRR does not constitute any of those.

---

## 8. Rollback and release

- **Primary rollback**: set the private signing-mode setting to off/unset on MS. It stops minting `edge_*`; the release edge then returns 403 for tile reads (the current fail-closed state). There is **no anonymous fallback** and no data change.
- **Config rollback**: revert the nginx formula/tests/docs and the MS signer together; either side alone remains fail-closed (old/new mismatch → 403). Do not “fix” a mismatch by disabling `secure_link` or reopening `/azurite`.
- **Secret rollback**: redeploy the previous secret to both nginx/MS in the same window; old URLs remain valid only until their expiry/SAS expiry. No secret is stored in release manifests.
- **No data migration/rollback**: no schema, container ACL, object rewrite or checkpoint change. Tile cache entries remain; missing entries regenerate.
- **Deployment sequence (proposed)**: private MS implementation/tests (default off) → public release template/tests/docs → isolated release-edge canary with temporary secret/PKI → Release Owner approval → eventual release. Any single-sided deployment is fail-closed.
- **Release gate (when eventually released)**: enforce `^[A-Za-z0-9_-]{32,128}$` on `RELEASE_TILE_SIGNING_SECRET` before deployment without printing it; prove the same value is injected into MS and nginx; run signed tile 200 + 403/410/404 probes; run real browser tile rendering; verify no deployment secret/SAS/real `edge_sig` in logs; record MS commit/digest, nginx image digest/config commit, and the canary result in the release manifest/record. **This task performs none of these.**
- **No release claim**: no tag, push, publish, live-stack run, tracked release compose or production PKI is performed or claimed here. Release remains blocked by its existing gates.

---

## 9. Review and approvals

- Reuse matrix completed: **yes** (existing tile storage/SAS, config wrapper, nginx `secure_link`, release secret; no second pipeline).
- Cross-repo impact explicit: **yes** (private MS + public release config/tests/docs; shared/viewer/web/Hub/WA/native unchanged).
- P0 exceptions: **none proposed**; `EXCEPTIONS.md` unchanged (27 entries as of this task). If iModel-scoped signatures or MD5 are accepted as permanent residuals, the owner must decide whether an exception is required.
- ADR: **not required for the proposed slice** under P0-04; ARB/security review still required. If the edge-signature scope is classified as an architecture decision, an ADR must precede implementation.
- Contract change board: **CCB-20261128-001** is registered in `CONTRACT-CHANGE-BOARD.md` §9 as **Proposed; no approval**; it is a required pre-implementation gate. Do not implement until a non-requester P1 contract owner plus owner/ARB/Release Owner decide it.
- Implementation status: **none**; release-edge app tiles remain **24×403 / 0×200** in the P1-P3-T1 canary; no rendering claim.
- Gate status: **G0 NO-GO, G1 0/15, G2 unfrozen, G3 not started**; unchanged.

**Decisions requested before implementation:**

1. **Signature scope**: approve iModel-scoped signatures (recommended MVP, no frontend/pipeline change) **or** require full-object path binding and stop this AIRR in favor of a separate per-tile-signer AIRR.
2. **Formula change**: approve replacing the documented full-`$uri` `secure_link_md5` with the account+iModel scope formula, with tests/docs updated in the same change.
3. **TTL/clock**: approve default 300 s, bounds 60–300 s, 30 s refresh margin and NTP/skew operating requirement.
4. **Secret**: approve the same `RELEASE_TILE_SIGNING_SECRET` value being mapped into the MS host process and the coordinated rotation procedure with a bounded fail-closed window (no zero-downtime claim).
5. **Security residual**: accept MD5 `secure_link` as an expiry gate only, and iModel-scoped (not per-user, not object-bound) tile capability semantics.
6. **Process**: CCB-20261128-001 direction (Proposed, no approval) and any required exception; Release Owner approval for deployment/canary with real secret/PKI.
7. **Secret gate**: require the public release-gate/static regex `^[A-Za-z0-9_-]{32,128}$` (no `=`/`+`/`/`/whitespace) and the aligned compose comment before implementation; MS-only validation is not sufficient.

| Approval | Signature | Date | Conditions |
|---|---|---|---|
| Owner — P1 Architecture/Platform | ____________________ | ______ | |
| ARB / Security | ____________________ | ______ | |
| Release Owner | ____________________ | ______ | |

**Conclusion: Proposed; not approved; not implemented; no release claim.** No signature above is recorded by this document.

---

## 10. References and evidence index

### Public (this repo)

- [`deploy/release/nginx-tls.conf.template`](../../deploy/release/nginx-tls.conf.template) — tile regex, `secure_link`, 403/410, 404 fallbacks.
- [`deploy/release/nginx.conf`](../../deploy/release/nginx.conf) — no-query access log, no-store map, request id.
- [`deploy/release/release-profile.json`](../../deploy/release/release-profile.json) — required edge inputs including `RELEASE_TILE_SIGNING_SECRET`.
- [`docs/operations/RELEASE-EDGE.md`](../operations/RELEASE-EDGE.md) §4.1/§4.2/§8 — current signing formula, fail-closed residual, MD5/TTL/rotation caveats.
- [`scripts/test/release-edge.test.mjs`](../../scripts/test/release-edge.test.mjs) — static release-edge invariants.
- [`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §16.5/§17 — 24×403 canary and unproven tile rendering.
- [`AIRR-2026-11-26-C7-SESSION-RECONNECT.md`](./AIRR-2026-11-26-C7-SESSION-RECONNECT.md) §7.2e — release-edge canary evidence.
- [`B3.1g-NEGATIVE-MATRIX-2026-11-24.md`](./B3.1g-NEGATIVE-MATRIX-2026-11-24.md) §11.8 — `tile.public-url.anonymous` unproven; storage partial.
- [`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) — **CCB-20261128-001 (Proposed; no approval)** for the behavioral cross-repo tile-signing contract.
- [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) — no frozen shared interface touched.
- [`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md) — P0-04/AIRR/ADR and test/release gates.

### Private (read-only for this AIRR; no paths/tokens copied)

- Private MS tile storage wrapper (source file name withheld), tile-related config schema, and startup wiring. Only the behavior needed for the design is summarized in §1.3/§5.2; no private source, absolute path, credential, SAS, or canary archive path is reproduced here. Exact private identifiers remain in the private implementation reference, not this public AIRR.

### Historical note

- The P1-P3-T1 probe harness used the old full-path signing message (`${exp}${uri}:${secret}`). It is evidence for the current fail-closed gate, not for the proposed scope formula; it must be updated with the implementation and must not be cited as valid after the formula changes.
