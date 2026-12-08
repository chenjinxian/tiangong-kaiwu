/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Q-7 `resolveQuerySpec` shared-contract tests (ADR-MAP-17).
 *
 * Pure contract tests only. They do not register the RPC method, change
 * `LubanFeatureRpcInterface.interfaceVersion`, implement an MS resolver or
 * handler, touch BIS/backend/web, or prove live-stack behavior. The module is
 * default-off and zero-write; every helper here is a pure function over
 * caller-supplied data.
 */

import { describe, expect, it } from "vitest";
import {
  assembleQueryResolveResponseV2,
  clampQueryResolveLimitsV2,
  parseQueryResolveBlockedV2,
  parseQueryResolveLimitsAppliedV2,
  parseQueryResolveLimitsV2,
  parseQueryResolveOutcomeV2,
  parseQueryResolveRequestV2,
  parseQueryResolveResponseV2,
  parseQuerySourceTokenRequestV2,
  parseQuerySourceTokenResponseV2,
  parseQuerySourceTokenV2,
  QueryResolveContractError,
  queryResolveModeV2,
  queryResolveRequestHashV2,
  queryResolveResponseHashV2,
  validateQueryResolveRequestBindingV2,
  validateQueryResolveResponseAgainstRequestV2,
  validateQuerySourceTokenBindingV2,
} from "./query-resolve.js";
import {
  computeQueryResolutionDigestV2,
  queryHashForV2,
  querySubtreeHashV2,
} from "./query-v2.js";
import type {
  DocumentToken,
  PersistedRefScope,
  ResolvedAnchorBindingV2,
  SnapshotToken,
  StableId,
} from "./index.js";

const lbid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;
const qnd = (seed: number): string => `qnd_${seed.toString(16).padStart(32, "0")}`;

// The runtime parsers validate shape; these test helpers only satisfy the
// compile-time branded types.
const digestOf = (hashes: readonly string[], bindings: readonly unknown[]): string =>
  computeQueryResolutionDigestV2(
    hashes,
    bindings as unknown as readonly ResolvedAnchorBindingV2[],
  );

const scope: PersistedRefScope = {
  documentRef: { documentToken: "doc-token-1" as DocumentToken },
  workspaceRef: { workspaceId: "workspace-uuid-1" as StableId, kind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "cs-1" },
  configContext: { mode: "default" },
};

const sourceToken: SnapshotToken = {
  changesetId: "cs-1",
  journalSeq: 7,
  sessionId: "session-1",
  branchId: "branch-1",
};

const faceRef = {
  kind: "face",
  refVersion: 2,
  scope,
  bodyId: lbid(100),
  faceId: lbid(1),
};

const literalNode = {
  version: 1,
  nodeId: qnd(1),
  kind: "literal",
  anchor: "MS",
  refs: [faceRef],
};

const spec = { queryVersion: 2, query: literalNode };

const validRequest = {
  requestVersion: 2,
  scope,
  spec,
  sourceToken,
  config: { mode: "default" },
  historyPosition: 3,
  readConsistency: "mvccPinned",
  purpose: "preflight",
  previewOnly: false,
};

const appliedLimits = {
  maxDepth: 16,
  maxNodes: 256,
  maxLiteralRefs: 512,
  maxOperandArity: 8,
  maxResults: 1000,
  deadlineMs: 5000,
};

const tokenEnvelope = {
  tokenVersion: 2,
  sourceToken,
  historyPosition: 3,
  documentRef: scope.documentRef,
  workspaceRef: scope.workspaceRef,
  tenantId: "tenant-1",
  versionRef: scope.versionRef,
  configContext: scope.configContext,
  mintedBy: "modeling-server",
  issuedAt: "2026-12-08T00:00:00.000Z",
};

const authority = {
  tenantId: "tenant-1",
  changesetId: "cs-1",
  historyLength: 10,
  token: tokenEnvelope,
};

const anchorBinding = {
  queryHash: querySubtreeHashV2(literalNode),
  nodeId: qnd(1),
  refs: [faceRef],
  diagnostics: [],
};

const resolvedResolution = {
  resolutionVersion: 2,
  status: "resolved",
  refs: [faceRef],
  outputRefs: [],
  queryHashRoot: queryHashForV2(spec),
  resolutionDigest: digestOf([querySubtreeHashV2(literalNode)], [anchorBinding]),
  diagnostics: [],
};

const validOutcome = {
  responseVersion: 2,
  status: "resolved",
  resolution: resolvedResolution,
  anchorBindings: [anchorBinding],
  sourceToken,
  historyPosition: 3,
  readConsistency: "mvccPinned",
  resolverVersion: "q7-resolver/1",
  queryVersion: 2,
  previewOnly: false,
  limitsApplied: appliedLimits,
};

const validAssembly = {
  request: validRequest,
  authority,
  resolution: resolvedResolution,
  anchorBindings: [anchorBinding],
  resolverVersion: "q7-resolver/1",
  limitsApplied: appliedLimits,
};

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof QueryResolveContractError) return error.code;
    return `unexpected:${error instanceof Error ? error.name : String(error)}`;
  }
  return "no-throw";
}

function expectBlocked(result: unknown): { code: string; diagnostics?: unknown } {
  const response = result as { status: string; code: string };
  expect(response.status).toBe("blocked");
  return response;
}

describe("parseQueryResolveRequestV2 strictness", () => {
  it("parses a canonical request and preserves every field", () => {
    const parsed = parseQueryResolveRequestV2(validRequest);
    expect(parsed.requestVersion).toBe(2);
    expect(parsed.spec.queryVersion).toBe(2);
    expect(parsed.sourceToken).toEqual(sourceToken);
    expect(parsed.config).toEqual({ mode: "default" });
    expect(parsed.historyPosition).toBe(3);
    expect(parsed.readConsistency).toBe("mvccPinned");
    expect(parsed.purpose).toBe("preflight");
    expect(parsed.previewOnly).toBe(false);
  });

  it("rejects unknown client fields, including a client tenant/actor", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, tenantId: "tenant-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, actor: "user-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, clientCaps: {} })))
      .toBe("query/unknown-key");
  });

  it("rejects accessor, non-plain, array and prototype-pollution payloads", () => {
    const withAccessor = { ...validRequest } as Record<string, unknown>;
    Object.defineProperty(withAccessor, "historyPosition", {
      enumerable: true,
      get: () => 3,
    });
    expect(codeOf(() => parseQueryResolveRequestV2(withAccessor))).toBe("query/invalid-request");

    expect(codeOf(() => parseQueryResolveRequestV2(Object.create({ ...validRequest }))))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveRequestV2([]))).toBe("query/invalid-request");

    const polluted = JSON.parse(JSON.stringify(validRequest)) as Record<string, unknown>;
    Object.defineProperty(polluted, "__proto__", {
      value: { tenantId: "tenant-evil" },
      enumerable: true,
      configurable: true,
      writable: true,
    });
    expect(codeOf(() => parseQueryResolveRequestV2(polluted))).toBe("query/unknown-key");
  });

  it("rejects missing/incomplete scope, head fallback and unsupported pins", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { documentRef: scope.documentRef },
    }))).toBe("query/missing-scope");

    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, versionRef: { kind: "head" } },
    }))).toBe("query/forbidden-fallback");

    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, versionRef: { kind: "pinned", namedVersionId: "nv-1" } },
    }))).toBe("query/unsupported-version-pin");

    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, versionRef: { kind: "pinned", changesetIndex: 12 } },
    }))).toBe("query/unsupported-version-pin");
  });

  it("rejects non-partStudio scope, config mismatch and token revision mismatch", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, workspaceRef: { workspaceId: "ws-1", kind: "assembly" } },
    }))).toBe("query/scope-mismatch");

    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      config: { mode: "named", configId: "cfg-1" },
    }))).toBe("query/scope-mismatch");

    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      sourceToken: { ...sourceToken, changesetId: "cs-2" },
    }))).toBe("query/invalid-source-token");
  });

  it("rejects unsupported versions and preview-only node ids", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, requestVersion: 3 })))
      .toBe("query/unsupported-version");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      spec: { queryVersion: 3, query: literalNode },
    }))).toBe("query/unsupported-version");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      spec: {
        queryVersion: 2,
        query: { ...literalNode, nodeId: "preview:one" },
      },
    }))).toBe("query/invalid-node-id");
  });

  it("rejects explicit undefined/NaN/negative historyPosition", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      previewOnly: undefined,
    }))).toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, historyPosition: -1 })))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, historyPosition: Number.NaN })))
      .toBe("query/invalid-request");
  });
});

describe("Q-7 source token handshake DTOs", () => {
  const tokenRequest = { requestVersion: 2, scope, purpose: "query-resolve" };

  it("parses the handshake request and rejects client actor/tenant", () => {
    expect(parseQuerySourceTokenRequestV2(tokenRequest).purpose).toBe("query-resolve");
    expect(codeOf(() => parseQuerySourceTokenRequestV2({ ...tokenRequest, tenantId: "tenant-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQuerySourceTokenRequestV2({ ...tokenRequest, actor: "user-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQuerySourceTokenRequestV2({
      ...tokenRequest,
      scope: { ...scope, versionRef: { kind: "pinned", namedVersionId: "nv-1" } },
    }))).toBe("query/unsupported-version-pin");
    expect(codeOf(() => parseQuerySourceTokenRequestV2({ ...tokenRequest, requestVersion: 3 })))
      .toBe("query/unsupported-version");
  });

  it("parses an MS-minted token envelope and rejects malformed bindings", () => {
    const token = parseQuerySourceTokenV2(tokenEnvelope);
    expect(token.mintedBy).toBe("modeling-server");
    expect(token.tenantId).toBe("tenant-1");
    expect(token.sourceToken).toEqual(sourceToken);

    expect(codeOf(() => parseQuerySourceTokenV2({ ...tokenEnvelope, mintedBy: "web" })))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQuerySourceTokenV2({
      ...tokenEnvelope,
      sourceToken: { ...sourceToken, changesetId: "cs-2" },
    }))).toBe("query/invalid-source-token");
    expect(codeOf(() => parseQuerySourceTokenV2({
      ...tokenEnvelope,
      versionRef: { kind: "pinned", changesetIndex: 3 },
    }))).toBe("query/unsupported-version-pin");
    expect(codeOf(() => parseQuerySourceTokenV2({ ...tokenEnvelope, tenantId: "" })))
      .toBe("query/invalid-source-token");
  });

  it("enforces issued/blocked all-or-nothing response shape", () => {
    const issued = parseQuerySourceTokenResponseV2({
      responseVersion: 2,
      status: "issued",
      token: tokenEnvelope,
    });
    expect(issued.status).toBe("issued");

    const blocked = parseQuerySourceTokenResponseV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/not-authorized",
      diagnostics: [],
    });
    expect(blocked.status).toBe("blocked");

    expect(codeOf(() => parseQuerySourceTokenResponseV2({
      responseVersion: 2,
      status: "issued",
    }))).toBe("query/invalid-source-token");
    expect(codeOf(() => parseQuerySourceTokenResponseV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/not-authorized",
      token: tokenEnvelope,
      diagnostics: [],
    }))).toBe("query/invalid-source-token");
    expect(codeOf(() => parseQuerySourceTokenResponseV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/internal",
      diagnostics: [],
    }))).toBe("query/invalid-source-token");
  });
});

describe("source token binding", () => {
  it("accepts a token bound to the same document/workspace/tenant/revision/config", () => {
    expect(validateQuerySourceTokenBindingV2(tokenEnvelope, { scope, tenantId: "tenant-1" }))
      .toEqual({ ok: true });
  });

  it("rejects cross-document token binding without leaking the other identity", () => {
    const result = validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope: {
        ...scope,
        documentRef: { documentToken: "doc-token-2" },
      },
      tenantId: "tenant-1",
    });
    const blocked = expectBlocked(result);
    expect(blocked.code).toBe("query/invalid-source-token");
    expect(JSON.stringify(blocked)).not.toContain("doc-token-2");
  });

  it("rejects cross-workspace and cross-tenant bindings", () => {
    expect(expectBlocked(validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope: { ...scope, workspaceRef: { workspaceId: "ws-2", kind: "partStudio" } },
      tenantId: "tenant-1",
    })).code).toBe("query/invalid-source-token");

    expect(expectBlocked(validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope: { ...scope, workspaceRef: { workspaceId: "workspace-uuid-1", kind: "assembly" } },
      tenantId: "tenant-1",
    })).code).toBe("query/invalid-source-token");

    expect(expectBlocked(validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope,
      tenantId: "tenant-2",
    })).code).toBe("query/invalid-source-token");
  });

  it("rejects revision/config binding drift", () => {
    expect(expectBlocked(validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope: { ...scope, versionRef: { kind: "pinned", changesetId: "cs-9" } },
      tenantId: "tenant-1",
    })).code).toBe("query/invalid-source-token");

    expect(expectBlocked(validateQuerySourceTokenBindingV2(tokenEnvelope, {
      scope: { ...scope, configContext: { mode: "named", configId: "cfg-1" } },
      tenantId: "tenant-1",
    })).code).toBe("query/invalid-source-token");
  });
});

describe("same-revision historyPosition authority", () => {
  it("accepts a request position inside the pinned revision", () => {
    expect(validateQueryResolveRequestBindingV2(validRequest, authority)).toEqual({ ok: true });
  });

  it("rejects forward/out-of-range positions", () => {
    expect(expectBlocked(validateQueryResolveRequestBindingV2(
      { ...validRequest, historyPosition: 11 },
      authority,
    )).code).toBe("query/history-position-mismatch");

    expect(codeOf(() => validateQueryResolveRequestBindingV2(
      { ...validRequest, historyPosition: 1.5 },
      authority,
    ))).toBe("query/invalid-request");
  });

  it("rejects an old token combined with a newer position authority (Q7-T13)", () => {
    expect(expectBlocked(validateQueryResolveRequestBindingV2(validRequest, {
      ...authority,
      changesetId: "cs-2",
    })).code).toBe("query/history-position-mismatch");
  });

  it("rejects a current token combined with an old position token (Q7-T14)", () => {
    expect(expectBlocked(validateQueryResolveRequestBindingV2(validRequest, {
      ...authority,
      positionToken: { ...sourceToken, changesetId: "cs-0" },
    })).code).toBe("query/history-position-mismatch");

    expect(expectBlocked(validateQueryResolveRequestBindingV2(validRequest, {
      ...authority,
      positionToken: { ...sourceToken, branchId: "branch-2" },
    })).code).toBe("query/history-position-mismatch");
  });

  it("rejects a token envelope whose issued position exceeds the revision length", () => {
    expect(expectBlocked(validateQueryResolveRequestBindingV2(validRequest, {
      ...authority,
      token: { ...tokenEnvelope, historyPosition: 12 },
    })).code).toBe("query/history-position-mismatch");
  });

  it("rejects a request token that the minted envelope does not own", () => {
    expect(expectBlocked(validateQueryResolveRequestBindingV2(
      { ...validRequest, sourceToken: { ...sourceToken, journalSeq: 8 } },
      authority,
    )).code).toBe("query/invalid-source-token");
  });
});

describe("resolve response envelopes", () => {
  it("parses a resolved outcome whose status matches the resolution", () => {
    const parsed = parseQueryResolveOutcomeV2(validOutcome);
    expect(parsed.status).toBe("resolved");
    expect(parsed.resolution.status).toBe("resolved");
    expect(parsed.previewOnly).toBe(false);
    expect(parsed.limitsApplied).toEqual(appliedLimits);
  });

  it("rejects status/resolution status divergence", () => {
    expect(codeOf(() => parseQueryResolveOutcomeV2({
      ...validOutcome,
      resolution: { ...resolvedResolution, status: "stale", reason: "missing" },
    }))).toBe("query/invalid-resolution");
  });

  it("enforces all-or-nothing: failure states carry no bindings; resolved requires bindings", () => {
    const staleResolution = {
      resolutionVersion: 2,
      status: "stale",
      reason: "missing",
      diagnostics: [],
    };
    expect(codeOf(() => parseQueryResolveOutcomeV2({
      ...validOutcome,
      status: "stale",
      resolution: staleResolution,
      anchorBindings: [anchorBinding],
    }))).toBe("query/invalid-resolution");
    expect(codeOf(() => parseQueryResolveOutcomeV2({
      ...validOutcome,
      status: "stale",
      resolution: staleResolution,
      anchorBindings: undefined,
    }))).toBe("query/invalid-request");
    const failurePayload: Record<string, unknown> = {
      ...validOutcome,
      status: "stale",
      resolution: staleResolution,
    };
    delete failurePayload.anchorBindings;
    const parsed = parseQueryResolveOutcomeV2(failurePayload);
    // An absent-key payload is the only accepted failure shape; an explicit
    // `anchorBindings: undefined` is rejected by the canonical-JSON rule above.
    expect(parsed.status).toBe("stale");
  });

  it("parses a blocked envelope and rejects partial payloads", () => {
    const blocked = parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/scope-mismatch",
      diagnostics: [{ code: "query/scope-mismatch", severity: "error" }],
      sourceToken,
      historyPosition: 3,
    });
    expect(blocked.status).toBe("blocked");

    expect(codeOf(() => parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/scope-mismatch",
      diagnostics: [],
      resolution: resolvedResolution,
    }))).toBe("query/unknown-key");

    expect(codeOf(() => parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/not-a-real-code",
      diagnostics: [],
    }))).toBe("query/invalid-request");
  });

  it("rejects unknown keys, wrong queryVersion and non-boolean previewOnly", () => {
    expect(codeOf(() => parseQueryResolveOutcomeV2({ ...validOutcome, compiled: {} })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQueryResolveOutcomeV2({ ...validOutcome, queryVersion: 1 })))
      .toBe("query/unsupported-version");
    expect(codeOf(() => parseQueryResolveOutcomeV2({ ...validOutcome, previewOnly: "yes" })))
      .toBe("query/invalid-request");
  });

  it("dispatches both response families through the common parser", () => {
    expect(parseQueryResolveResponseV2(validOutcome).status).toBe("resolved");
    expect(parseQueryResolveResponseV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/timeout",
      diagnostics: [],
    }).status).toBe("blocked");
  });
});

describe("all-or-nothing resolver assembly", () => {
  it("assembles a resolved outcome from shared-validated bindings and digest", () => {
    const response = assembleQueryResolveResponseV2(validAssembly);
    expect(response.status).toBe("resolved");
    if (response.status === "blocked") throw new Error("unexpected blocked response");
    expect(response.resolution.resolutionDigest)
      .toBe(digestOf([querySubtreeHashV2(literalNode)], [anchorBinding]));
    expect(response.anchorBindings).toHaveLength(1);
  });

  it("blocks a resolved claim with a missing binding and never returns partial refs", () => {
    const response = assembleQueryResolveResponseV2({ ...validAssembly, anchorBindings: [] });
    const blocked = expectBlocked(response);
    expect(blocked.code).toBe("query/invalid-resolution");
    expect("resolution" in response).toBe(false);
    expect("anchorBindings" in response).toBe(false);
  });

  it("blocks a resolved claim with a bad anchor hash and never returns partial refs", () => {
    const tampered = { ...anchorBinding, queryHash: querySubtreeHashV2({
      ...literalNode,
      nodeId: qnd(2),
    }) };
    const response = assembleQueryResolveResponseV2({ ...validAssembly, anchorBindings: [tampered] });
    expect(expectBlocked(response).code).toBe("query/invalid-resolution");
  });

  it("blocks a failure resolution that carries bindings", () => {
    const staleResolution = {
      resolutionVersion: 2,
      status: "stale",
      reason: "missing",
      diagnostics: [],
    };
    const response = assembleQueryResolveResponseV2({
      ...validAssembly,
      resolution: staleResolution,
      anchorBindings: [anchorBinding],
    });
    expect(expectBlocked(response).code).toBe("query/invalid-resolution");
  });

  it("returns unsupported(op-local-domain) for op-local trees without calling a resolver", () => {
    const opLocalSpec = {
      queryVersion: 2,
      query: {
        version: 1,
        nodeId: qnd(9),
        kind: "createdBy",
        geometryOpId: "op-1",
      },
    };
    const response = assembleQueryResolveResponseV2({
      ...validAssembly,
      request: { ...validRequest, spec: opLocalSpec },
    });
    expect(response.status).toBe("unsupported");
    if (response.status === "blocked") throw new Error("unexpected blocked response");
    expect(response.resolution.status).toBe("unsupported");
    if (response.resolution.status !== "unsupported") {
      throw new Error("expected an unsupported resolution");
    }
    expect(response.resolution.reason).toBe("op-local-domain");
    expect(response.anchorBindings).toBeUndefined();
  });

  it("blocks on token binding failure and echoes only the parsed token", () => {
    const response = assembleQueryResolveResponseV2({
      ...validAssembly,
      authority: { ...authority, tenantId: "tenant-2" },
    });
    const blocked = expectBlocked(response);
    expect(blocked.code).toBe("query/invalid-source-token");
    expect((blocked as { sourceToken?: SnapshotToken }).sourceToken).toEqual(sourceToken);
  });

  it("blocks on cross-revision position authority", () => {
    const response = assembleQueryResolveResponseV2({
      ...validAssembly,
      authority: { ...authority, changesetId: "cs-2" },
    });
    expect(expectBlocked(response).code).toBe("query/history-position-mismatch");
  });
});

describe("digest stability", () => {
  it("request hash is stable across key order and JSON round-trips", () => {
    const reversed = Object.fromEntries(
      Object.entries(validRequest).reverse(),
    ) as Record<string, unknown>;
    expect(queryResolveRequestHashV2(reversed)).toBe(queryResolveRequestHashV2(validRequest));
    expect(queryResolveRequestHashV2(JSON.parse(JSON.stringify(validRequest))))
      .toBe(queryResolveRequestHashV2(validRequest));
  });

  it("request hash changes with position or preview mode", () => {
    expect(queryResolveRequestHashV2({ ...validRequest, historyPosition: 4 }))
      .not.toBe(queryResolveRequestHashV2(validRequest));
    expect(queryResolveRequestHashV2({ ...validRequest, previewOnly: true }))
      .not.toBe(queryResolveRequestHashV2(validRequest));
  });

  it("response hash is stable across binding order and JSON round-trips", () => {
    const secondNode = {
      ...literalNode,
      nodeId: qnd(2),
      refs: [faceRef],
    };
    const unionSpec = {
      queryVersion: 2,
      query: {
        version: 1,
        nodeId: qnd(3),
        kind: "union",
        operands: [literalNode, secondNode],
      },
    };
    const secondBinding = {
      queryHash: querySubtreeHashV2(secondNode),
      nodeId: qnd(2),
      refs: [faceRef],
      diagnostics: [],
    };
    const firstBinding = {
      queryHash: querySubtreeHashV2(literalNode),
      nodeId: qnd(1),
      refs: [faceRef],
      diagnostics: [],
    };
    const digest = digestOf(
      [firstBinding.queryHash, secondBinding.queryHash],
      [firstBinding, secondBinding],
    );
    const makeOutcome = (bindings: unknown[]): Record<string, unknown> => ({
      ...validOutcome,
      resolution: {
        ...resolvedResolution,
        queryHashRoot: queryHashForV2(unionSpec),
        resolutionDigest: digest,
      },
      anchorBindings: bindings,
    });
    expect(queryResolveResponseHashV2(makeOutcome([firstBinding, secondBinding])))
      .toBe(queryResolveResponseHashV2(makeOutcome([secondBinding, firstBinding])));
    expect(queryResolveResponseHashV2(
      JSON.parse(JSON.stringify(makeOutcome([firstBinding, secondBinding]))),
    )).toBe(queryResolveResponseHashV2(makeOutcome([firstBinding, secondBinding])));
  });

  it("uses the shared resolution digest, not a module-local algorithm", () => {
    const response = assembleQueryResolveResponseV2(validAssembly);
    if (response.status === "blocked") throw new Error("unexpected blocked response");
    expect(response.resolution.resolutionDigest)
      .toBe(digestOf([querySubtreeHashV2(literalNode)], [anchorBinding]));
  });
});

describe("preview vs compile semantics", () => {
  it("derives preview only from previewOnly and keeps compile zero-write", () => {
    expect(queryResolveModeV2(validRequest)).toBe("compile");
    expect(queryResolveModeV2({ ...validRequest, previewOnly: false })).toBe("compile");
    expect(queryResolveModeV2({ ...validRequest, previewOnly: true })).toBe("preview");
  });

  it("echoes previewOnly on outcomes and omits it from blocked responses", () => {
    const previewOutcome = parseQueryResolveOutcomeV2({ ...validOutcome, previewOnly: true });
    expect(previewOutcome.previewOnly).toBe(true);
    const response = assembleQueryResolveResponseV2({
      ...validAssembly,
      request: { ...validRequest, previewOnly: true },
    });
    if (response.status === "blocked") throw new Error("unexpected blocked response");
    expect(response.previewOnly).toBe(true);

    const blocked = parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/timeout",
      diagnostics: [],
    });
    expect("previewOnly" in blocked).toBe(false);
  });

  it("rejects a response that does not echo the request preview mode", () => {
    const result = validateQueryResolveResponseAgainstRequestV2(
      { ...validRequest, previewOnly: true },
      validOutcome,
    );
    expect(expectBlocked(result).code).toBe("query/invalid-request");
  });

  it("accepts an echoed response bound to the same revision", () => {
    expect(validateQueryResolveResponseAgainstRequestV2(
      { ...validRequest, previewOnly: true },
      { ...validOutcome, previewOnly: true },
    )).toEqual({ ok: true });
  });
});

describe("request limits clamping", () => {
  it("parses client limits and rejects unknown/non-positive values", () => {
    const limits = parseQueryResolveLimitsV2({ maxNodes: 10, deadlineMs: 250 });
    expect(limits.maxNodes).toBe(10);
    expect(codeOf(() => parseQueryResolveLimitsV2({ maxNodes: 0 })))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveLimitsV2({ maxNodes: 1.5 })))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveLimitsV2({ unknownLimit: 1 })))
      .toBe("query/unknown-key");
  });

  it("clamps to server maxima and never widens them", () => {
    expect(clampQueryResolveLimitsV2({ maxNodes: 10 }, appliedLimits).maxNodes).toBe(10);
    expect(clampQueryResolveLimitsV2({ maxNodes: 999999 }, appliedLimits).maxNodes).toBe(256);
    expect(clampQueryResolveLimitsV2(undefined, appliedLimits)).toEqual(appliedLimits);
  });

  it("requires the applied limits shape on responses", () => {
    expect(codeOf(() => parseQueryResolveLimitsAppliedV2({ maxNodes: 10 })))
      .toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveOutcomeV2({ ...validOutcome, limitsApplied: undefined })))
      .toBe("query/invalid-request");
  });
});
