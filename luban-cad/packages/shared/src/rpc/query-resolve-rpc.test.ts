/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v1.89 Q-7 `resolveQuerySpec` RPC surface tests (ADR-MAP-17 §3.1/§3.3–§3.5).
 *
 * Shared-only contract tests: method presence/argument shape, interfaceVersion
 * now on the 1.92.0 train (the method was added in 1.89.0 without a second
 * bump), strict request/response
 * parsing through the existing `modeling/query-resolve.ts` parsers (no second
 * Query DTO), preview/compile mode semantics, and legacy DTO/method
 * compatibility. These tests do not register an MS handler, wire RPC/backend/
 * web, or prove live-stack behavior. The method is read-only and default-off at
 * the product level (ADR-MAP-17 Q7-A).
 */

/* eslint-disable sort-imports, no-duplicate-imports -- value/type imports are grouped by contract source */
import { describe, expect, expectTypeOf, it } from "vitest";
import type { DocumentToken, StableId } from "../modeling/identity.js";
import type { PersistedRefScope } from "../modeling/identity-v2.js";
import type {
  QueryResolveBlockedV2,
  QueryResolveOutcomeV2,
  QueryResolveRequestV2,
  QueryResolveResponseV2,
} from "../modeling/query-resolve.js";
import {
  parseQueryResolveBlockedV2,
  parseQueryResolveOutcomeV2,
  parseQueryResolveRequestV2,
  parseQueryResolveResponseV2,
  QueryResolveContractError,
  queryResolveModeV2,
} from "../modeling/query-resolve.js";
import type { SnapshotToken } from "../modeling/query.js";
import {
  computeQueryResolutionDigestV2,
  queryHashForV2,
  querySubtreeHashV2,
  type QuerySpecV2,
  type ResolvedAnchorBindingV2,
} from "../modeling/query-v2.js";
import { LubanFeatureRpcInterface } from "./LubanFeatureRpcInterface.js";
import type { FeatureOp, FeatureTreeEntry, SketchDto } from "./LubanFeatureRpcInterface.js";

// ---------------------------------------------------------------------------
// Canonical fixtures (same shapes as the shared Q-7 contract tests)
// ---------------------------------------------------------------------------

const lbid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;
const qnd = (seed: number): string => `qnd_${seed.toString(16).padStart(32, "0")}`;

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

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof QueryResolveContractError) return error.code;
    return `unexpected:${error instanceof Error ? error.name : String(error)}`;
  }
  return "no-throw";
}

// ---------------------------------------------------------------------------
// Method surface / version train
// ---------------------------------------------------------------------------

describe("v1.90 Q-7 resolveQuerySpec RPC surface", () => {
  it("moves the Feature RPC interfaceVersion to 1.92.0 (method unchanged since 1.89.0)", () => {
    expect(LubanFeatureRpcInterface.interfaceName).toBe("LubanFeatureRpcInterface");
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.92.0");
  });

  it("adds exactly one read-only resolveQuerySpec method on the prototype", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.resolveQuerySpec).toBe("function");
    // Three required parameters: iModelKey, request, sessionId.
    expect(LubanFeatureRpcInterface.prototype.resolveQuerySpec.length).toBe(3);
    // ADR-MAP-17 Q7-A authorizes exactly one method: no batch/compile/preview RPC,
    // no second token/selection method and no handler-side query API.
    const forbidden = [
      "resolveQuerySpecBatch",
      "compileQuerySpec",
      "previewQuerySpec",
      "resolveSelection",
      "querySourceToken",
    ];
    for (const name of forbidden) {
      expect(
        (LubanFeatureRpcInterface.prototype as unknown as Record<string, unknown>)[name],
      ).toBeUndefined();
    }
  });

  it("uses the owner-approved (iModelKey, request, sessionId) argument shape", () => {
    const request = parseQueryResolveRequestV2(validRequest);
    type Fn = LubanFeatureRpcInterface["resolveQuerySpec"];
    expectTypeOf<Parameters<Fn>[0]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<Fn>[1]>().toEqualTypeOf<QueryResolveRequestV2>();
    expectTypeOf<Parameters<Fn>[2]>().toEqualTypeOf<string>();
    expectTypeOf<ReturnType<Fn>>().toEqualTypeOf<Promise<QueryResolveResponseV2>>();
    expectTypeOf<Fn>().toBeCallableWith("conn-1", request, "sess-1");
    // @ts-expect-error -- sessionId is required for the authenticated-session binding
    expectTypeOf<Fn>().toBeCallableWith("conn-1", request);
    // @ts-expect-error -- this slice has no fourth partStudioId/scope parameter
    expectTypeOf<Fn>().toBeCallableWith("conn-1", request, "sess-1", "ps-1");
  });

  it("reuses the existing response union instead of a second Query DTO", () => {
    expectTypeOf<QueryResolveResponseV2>().toEqualTypeOf<
      QueryResolveOutcomeV2 | QueryResolveBlockedV2
    >();
    expectTypeOf<QueryResolveRequestV2["requestVersion"]>().toEqualTypeOf<2>();
    expectTypeOf<QueryResolveRequestV2["spec"]>().toEqualTypeOf<QuerySpecV2>();
    expectTypeOf<QueryResolveRequestV2["sourceToken"]>().toEqualTypeOf<SnapshotToken>();
  });
});

// ---------------------------------------------------------------------------
// Strict request / response parsing reused by the method boundary
// ---------------------------------------------------------------------------

describe("resolveQuerySpec request (strict own-data parser)", () => {
  it("parses the canonical request and rejects unknown client fields", () => {
    const parsed = parseQueryResolveRequestV2(validRequest);
    expect(parsed.requestVersion).toBe(2);
    expect(parsed.scope).toEqual(scope);
    expect(parsed.sourceToken).toEqual(sourceToken);
    expect(parsed.historyPosition).toBe(3);
    expect(parsed.readConsistency).toBe("mvccPinned");

    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, tenantId: "tenant-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, actor: "user-1" })))
      .toBe("query/unknown-key");
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, clientCaps: {} })))
      .toBe("query/unknown-key");
  });

  it("fails closed on versions, head fallback, cross-revision tokens and preview node ids", () => {
    expect(codeOf(() => parseQueryResolveRequestV2({ ...validRequest, requestVersion: 3 })))
      .toBe("query/unsupported-version");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, versionRef: { kind: "head" } },
    }))).toBe("query/forbidden-fallback");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      sourceToken: { ...sourceToken, changesetId: "cs-2" },
    }))).toBe("query/invalid-source-token");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      spec: { queryVersion: 2, query: { ...literalNode, nodeId: "preview:one" } },
    }))).toBe("query/invalid-node-id");
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      scope: { ...scope, versionRef: { kind: "pinned", namedVersionId: "nv-1" } },
    }))).toBe("query/unsupported-version-pin");
  });

  it("keeps client limits suggestion-only (server clamps; values are not widened here)", () => {
    const withLimits = parseQueryResolveRequestV2({
      ...validRequest,
      limits: { maxNodes: 10, deadlineMs: 250 },
    });
    expect(withLimits.limits).toEqual({ maxNodes: 10, deadlineMs: 250 });
    expect(codeOf(() => parseQueryResolveRequestV2({
      ...validRequest,
      limits: { unknownLimit: 1 },
    }))).toBe("query/unknown-key");
  });
});

describe("resolveQuerySpec response (all-or-nothing)", () => {
  it("parses a resolved envelope whose status mirrors the resolution", () => {
    const parsed = parseQueryResolveResponseV2(validOutcome);
    expect(parsed.status).toBe("resolved");
    if (parsed.status === "blocked") throw new Error("unexpected blocked response");
    expect(parsed.resolution.status).toBe("resolved");
    expect(parsed.anchorBindings).toHaveLength(1);
    expect(parsed.previewOnly).toBe(false);
    expect(parsed.limitsApplied).toEqual(appliedLimits);
  });

  it("never returns stitchable partial bindings on failures", () => {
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
    // A resolved claim without its complete binding set is rejected.
    expect(codeOf(() => parseQueryResolveOutcomeV2({
      ...validOutcome,
      anchorBindings: undefined,
    }))).toBe("query/invalid-request");
    const withoutBindings: Record<string, unknown> = {
      ...validOutcome,
      status: "stale",
      resolution: staleResolution,
    };
    delete withoutBindings.anchorBindings;
    const parsed = parseQueryResolveOutcomeV2(withoutBindings);
    expect(parsed.status).toBe("stale");
    expect("anchorBindings" in parsed).toBe(false);
  });

  it("keeps blocked envelopes on the stable Q-7 code set", () => {
    const blocked = parseQueryResolveResponseV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/scope-mismatch",
      diagnostics: [],
      sourceToken,
      historyPosition: 3,
    });
    expect(blocked.status).toBe("blocked");
    expect(codeOf(() => parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/not-a-real-code",
      diagnostics: [],
    }))).toBe("query/invalid-request");
    expect(codeOf(() => parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/timeout",
      diagnostics: [],
      resolution: resolvedResolution,
    }))).toBe("query/unknown-key");
  });
});

// ---------------------------------------------------------------------------
// Preview / compile semantics
// ---------------------------------------------------------------------------

describe("resolveQuerySpec preview/compile modes", () => {
  it("derives the mode only from previewOnly; both modes parse the same zero-write request", () => {
    expect(queryResolveModeV2(validRequest)).toBe("compile");
    expect(queryResolveModeV2({ ...validRequest, previewOnly: false })).toBe("compile");
    expect(queryResolveModeV2({ ...validRequest, previewOnly: true })).toBe("preview");
    // purpose is an audit hint only; it never changes the parse or the mode.
    expect(queryResolveModeV2({
      ...validRequest,
      previewOnly: true,
      purpose: "selection",
    })).toBe("preview");

    const preview = parseQueryResolveRequestV2({ ...validRequest, previewOnly: true });
    const compile = parseQueryResolveRequestV2(validRequest);
    expect(preview.spec).toEqual(compile.spec);
    expect(preview.scope).toEqual(compile.scope);
    expect(preview.sourceToken).toEqual(compile.sourceToken);
    expect(preview.historyPosition).toBe(compile.historyPosition);
  });

  it("echoes previewOnly on outcomes only (blocked envelopes never claim a write-free result)", () => {
    const previewOutcome = parseQueryResolveOutcomeV2({ ...validOutcome, previewOnly: true });
    expect(previewOutcome.previewOnly).toBe(true);
    const blocked = parseQueryResolveBlockedV2({
      responseVersion: 2,
      status: "blocked",
      code: "query/timeout",
      diagnostics: [],
    });
    expect("previewOnly" in blocked).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Legacy compatibility
// ---------------------------------------------------------------------------

describe("resolveQuerySpec additive compatibility", () => {
  it("keeps the legacy Feature RPC methods and DTOs unchanged", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getFeatureTree).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.applyFeatureOp).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.resolveFaceRef).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.resolveEdgeRef).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.getSketch).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.getSketchDesign).toBe("function");

    const op: FeatureOp = { kind: "undo" };
    const entry: FeatureTreeEntry = {
      id: "f1",
      featureType: "extrude",
      orderKey: 1,
      suppressed: false,
      status: 0,
      params: {},
    };
    const sketch: SketchDto = {
      id: "sk-1",
      entities: [],
      constraints: [],
      solve: { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] },
    };
    expect(op.kind).toBe("undo");
    expect(entry.id).toBe("f1");
    expect(sketch.solve.status).toBe("ok");
  });

  it("keeps the method read-only by shape: it returns a response and takes no lease/write arguments", () => {
    type Fn = LubanFeatureRpcInterface["resolveQuerySpec"];
    // Only iModelKey, the request envelope and the session id (session binding)
    // are accepted; no lease, actor, partStudio or write token parameter exists.
    expectTypeOf<Parameters<Fn>>().toEqualTypeOf<
      [iModelKey: string, request: QueryResolveRequestV2, sessionId: string]
    >();
  });
});
