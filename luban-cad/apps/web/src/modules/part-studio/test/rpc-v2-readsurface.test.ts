// src/modules/part-studio/test/rpc-v2-readsurface.test.ts
//
// R2-WEB：RPC 1.88 optional v2 字段的 web 消费适配层（只读）。
// 覆盖：legacy 缺省回退、v2 在场提取、非法 v2 稳定拒绝（不回退 legacy）、
// 混合版本计数、edgeRefV2 / faceRefV2 / faceRefsV2 / regionId / sketch revision、
// 以及「不新增第二权威」（纯函数、不修改输入）。
import { describe, expect, it } from "vitest";
import type { BodyInfo, FeatureTreeEntry, SketchDto } from "@luban-cad/shared";
import {
  readBodyIdentity,
  readFeatureParamsV2,
  readFeatureTreeEntryIdentity,
  readFilletEdgeRefIdentity,
  readPersistentFaceRefIdentity,
  readPersistentRefV2Kind,
  readSketchIdentity,
  readSketchOrThrow,
  summarizeBodyIdentities,
  summarizeFeatureIdentities,
  summarizeRegionIdentities,
  type RpcV2Issue,
} from "../internal/rpc-v2-readsurface.js";

// ---------------------------------------------------------------------------
// canonical v2 fixtures（B0：lbid_ + 32 lowercase hex；fully pinned scope）
// ---------------------------------------------------------------------------

const ID = (digit: string): string => `lbid_${digit.repeat(32)}`;
const DIGEST = `sha256:${"a".repeat(64)}`;

function scope(documentToken = "doc-token"): Record<string, unknown> {
  return {
    documentRef: { documentToken },
    workspaceRef: { workspaceId: "ps-1", kind: "partStudio" },
    versionRef: { kind: "pinned", changesetIndex: 7 },
    configContext: { mode: "default" },
  };
}

function faceRefV2(faceDigit = "1", scopeOverrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "face",
    refVersion: 2,
    scope: { ...scope(), ...scopeOverrides },
    bodyId: ID("2"),
    faceId: ID(faceDigit),
  };
}

function edgeRefV2(edgeDigit = "3"): Record<string, unknown> {
  return {
    kind: "edge",
    refVersion: 2,
    scope: scope(),
    bodyId: ID("2"),
    edgeId: ID(edgeDigit),
  };
}

const FEATURE_V2: FeatureTreeEntry = {
  id: "f1",
  featureType: "extrude",
  orderKey: 1,
  suppressed: false,
  status: 0,
  params: {},
  featureInstanceId: ID("4") as FeatureTreeEntry["featureInstanceId"],
  refVersion: 2,
  paramsVersion: 2,
  paramsDigest: DIGEST,
};

const FEATURE_LEGACY: FeatureTreeEntry = {
  id: "f2",
  featureType: "sketch",
  orderKey: 2,
  suppressed: false,
  status: 0,
  params: {},
};

const BODY_V2: BodyInfo = {
  bodyKey: "0x15",
  active: true,
  authored: true,
  bodyId: ID("5") as BodyInfo["bodyId"],
  partId: ID("6") as BodyInfo["partId"],
  refVersion: 2,
};

const BODY_LEGACY: BodyInfo = {
  bodyKey: "0x16",
  active: true,
  authored: true,
};

function sketchV2(overrides: Partial<SketchDto> = {}): SketchDto {
  return {
    id: "sk1",
    entities: [],
    constraints: [],
    solve: { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] },
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: DIGEST,
    regions: [
      {
        area: 1,
        outerEntityIds: [1],
        regionId: ID("7") as NonNullable<SketchDto["regions"]>[number]["regionId"],
        signature: "sig-1",
        sketchRevision: 3,
        paramsVersion: 2,
      },
    ],
    ...overrides,
  };
}

function issueOf(value: { kind: string; issue?: RpcV2Issue }): RpcV2Issue {
  if (value.kind !== "invalid" || value.issue === undefined)
    throw new Error(`expected invalid identity, received ${value.kind}`);
  return value.issue;
}

// ---------------------------------------------------------------------------
// FeatureTreeEntry
// ---------------------------------------------------------------------------

describe("FeatureTreeEntry v2 读面", () => {
  it("legacy 条目（无 v2 键）保持 legacy 身份，不升级", () => {
    expect(readFeatureTreeEntryIdentity(FEATURE_LEGACY)).toEqual({ kind: "legacy" });
  });

  it("v2 条目提取 featureInstanceId/refVersion/paramsVersion/paramsDigest", () => {
    expect(readFeatureTreeEntryIdentity(FEATURE_V2, "tree[0]")).toEqual({
      kind: "v2",
      featureInstanceId: ID("4"),
      refVersion: 2,
      paramsVersion: 2,
      paramsDigest: DIGEST,
    });
  });

  it("paramsVersion=1 不构成 v2 行（不显示 v2 徽标，只作代际声明）", () => {
    expect(readFeatureTreeEntryIdentity({
      ...FEATURE_LEGACY,
      paramsVersion: 1,
    })).toEqual({ kind: "legacy", paramsVersion: 1 });
  });

  it("paramsVersion=2 但无 featureInstanceId 仍按 v2 行消费（参数代际）", () => {
    expect(readFeatureTreeEntryIdentity({
      ...FEATURE_LEGACY,
      paramsVersion: 2,
      paramsDigest: DIGEST,
    })).toEqual({
      kind: "v2",
      refVersion: undefined,
      paramsVersion: 2,
      paramsDigest: DIGEST,
    });
  });

  it.each([
    [{ featureInstanceId: "not-a-canonical-id", refVersion: 2 }, "rpc-v2/invalid-id"],
    [{ featureInstanceId: ID("4") }, "rpc-v2/missing-ref-version"],
    [{ refVersion: 2 }, "rpc-v2/missing-v2-id"],
    [{ refVersion: 3, featureInstanceId: ID("4") }, "rpc-v2/unsupported-ref-version"],
    [{ paramsDigest: DIGEST }, "rpc-v2/digest-without-v2"],
    [{ paramsVersion: 2, paramsDigest: "sha256:ABC" }, "rpc-v2/invalid-params-digest"],
  ])("非法 v2 字段稳定拒绝：%j → %s（不回退 legacy）", (fields, code) => {
    const identity = readFeatureTreeEntryIdentity({ ...FEATURE_LEGACY, ...fields }, "tree[0]");
    const issue = issueOf(identity);
    expect(issue.code).toBe(code);
    expect(issue.path).toContain("tree[0]");
  });

  it("混合版本计数（v2/legacy/invalid 不互吞）", () => {
    const invalid = { ...FEATURE_LEGACY, id: "f3", featureInstanceId: "bad", refVersion: 2 } as FeatureTreeEntry;
    expect(summarizeFeatureIdentities([FEATURE_V2, FEATURE_LEGACY, invalid])).toEqual({
      v2: 1,
      legacy: 1,
      invalid: 1,
      mixed: true,
    });
  });
});

// ---------------------------------------------------------------------------
// BodyInfo
// ---------------------------------------------------------------------------

describe("BodyInfo v2 读面", () => {
  it("legacy body（无 v2 键）保持 bodyKey 读面", () => {
    expect(readBodyIdentity(BODY_LEGACY)).toEqual({ kind: "legacy" });
  });

  it("v2 body 提取 bodyId/partId", () => {
    expect(readBodyIdentity(BODY_V2, "bodies[0]")).toEqual({
      kind: "v2",
      bodyId: ID("5"),
      partId: ID("6"),
    });
  });

  it("bodyId 缺 refVersion / partId 缺 bodyId 均稳定拒绝", () => {
    expect(issueOf(readBodyIdentity({
      bodyKey: "0x1",
      active: true,
      bodyId: ID("5"),
    } as BodyInfo)).code).toBe("rpc-v2/missing-ref-version");

    expect(issueOf(readBodyIdentity({
      bodyKey: "0x1",
      active: true,
      partId: ID("6"),
      refVersion: 2,
    } as BodyInfo)).code).toBe("rpc-v2/missing-v2-id");
  });

  it("非法 bodyId 稳定拒绝（无 legacy 回退）", () => {
    expect(issueOf(readBodyIdentity({
      bodyKey: "0x1",
      active: true,
      bodyId: "0x15",
      refVersion: 2,
    } as unknown as BodyInfo)).code).toBe("rpc-v2/invalid-id");
  });

  it("混合 body 计数", () => {
    const invalid = { bodyKey: "0x17", active: true, bodyId: "bad", refVersion: 2 } as unknown as BodyInfo;
    expect(summarizeBodyIdentities([BODY_V2, BODY_LEGACY, invalid])).toEqual({
      v2: 1,
      legacy: 1,
      invalid: 1,
      mixed: true,
    });
  });
});

// ---------------------------------------------------------------------------
// Sketch / regions
// ---------------------------------------------------------------------------

describe("Sketch v2 读面（revision/designHash/regionId）", () => {
  it("legacy sketch（无 v2 键）保持 legacy", () => {
    const legacy: SketchDto = {
      id: "sk0",
      entities: [],
      constraints: [],
      solve: { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] },
      regions: [{ area: 1, outerEntityIds: [1] }],
    };
    const identity = readSketchIdentity(legacy);
    expect(identity.kind).toBe("legacy");
    expect(identity.regions).toEqual([{ regionIndex: 0, kind: "legacy" }]);
  });

  it("v2 sketch 提取 paramsVersion/sketchRevision/designHash 与 regionId", () => {
    const identity = readSketchIdentity(sketchV2(), "sketch");
    expect(identity).toMatchObject({
      kind: "v2",
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: DIGEST,
    });
    expect(identity.regions).toEqual([{
      regionIndex: 0,
      kind: "v2",
      regionId: ID("7"),
      signature: "sig-1",
      sketchRevision: 3,
      paramsVersion: 2,
    }]);
  });

  it("非法 regionId / revision 稳定拒绝（不按面积下标静默改指）", () => {
    const badRegion = sketchV2({
      regions: [{ area: 1, outerEntityIds: [1], regionId: "region-0" as never, sketchRevision: 3 }],
    });
    expect(issueOf(readSketchIdentity(badRegion)).code).toBe("rpc-v2/invalid-id");

    const badRevision = sketchV2({
      regions: [{ area: 1, outerEntityIds: [1], regionId: ID("7") as never, sketchRevision: -1 }],
    });
    expect(issueOf(readSketchIdentity(badRevision)).code).toBe("rpc-v2/invalid-sketch-revision");
  });

  it("region revision 与草图 revision 不一致 → 稳定 pin 失败", () => {
    const mismatch = sketchV2({
      regions: [{ area: 1, outerEntityIds: [1], regionId: ID("7") as never, sketchRevision: 2 }],
    });
    const issue = issueOf(readSketchIdentity(mismatch));
    expect(issue.code).toBe("web-v2/region-revision-mismatch");
    expect(issue.path).toContain("regions[0]");
  });

  it("非法 sketch 级 v2 字段稳定拒绝", () => {
    expect(issueOf(readSketchIdentity(sketchV2({ sketchRevision: 1.5 }))).code)
      .toBe("rpc-v2/invalid-sketch-revision");
    expect(issueOf(readSketchIdentity(sketchV2({ designHash: "" }))).code)
      .toBe("rpc-v2/invalid-design-hash");
    expect(issueOf(readSketchIdentity(sketchV2({ paramsVersion: 3 as never }))).code)
      .toBe("rpc-v2/unsupported-params-version");
  });

  it("readSketchOrThrow：合法返回草图+身份；非法抛稳定 code/path（调用方零写）", () => {
    const ok = readSketchOrThrow(sketchV2(), "sketch:sk1");
    expect(ok.identity.kind).toBe("v2");
    expect(ok.sketch.id).toBe("sk1");

    const bad = sketchV2({
      regions: [{ area: 1, outerEntityIds: [1], regionId: ID("7") as never, sketchRevision: 2 }],
    });
    expect(() => readSketchOrThrow(bad, "sketch:sk1")).toThrow(
      /web-v2\/region-revision-mismatch @ sketch:sk1\.regions\[0\]\.sketchRevision/,
    );
  });

  it("混合 region 计数", () => {
    const mixed = sketchV2({
      regions: [
        { area: 1, outerEntityIds: [1], regionId: ID("7") as never, sketchRevision: 3 },
        { area: 2, outerEntityIds: [2] },
      ],
    });
    expect(summarizeRegionIdentities(mixed.regions ?? [])).toEqual({
      v2: 1,
      legacy: 1,
      invalid: 0,
      mixed: true,
    });
  });
});

// ---------------------------------------------------------------------------
// EdgeRefV2 / FaceRefV2
// ---------------------------------------------------------------------------

describe("FilletEdgeRef.edgeRefV2", () => {
  it("legacy edge（无 edgeRefV2）保持 legacy", () => {
    expect(readFilletEdgeRefIdentity({ edge: { nodeId: 1, entityId: 2 } }))
      .toEqual({ kind: "legacy" });
  });

  it("v2 edge 提取 bodyId/edgeId，并保留 scope 校验", () => {
    expect(readFilletEdgeRefIdentity({
      edge: { nodeId: 1, entityId: 2 },
      edgeRefV2: edgeRefV2(),
    }, "edges[0]")).toEqual({
      kind: "v2",
      bodyId: ID("2"),
      edgeId: ID("3"),
    });
  });

  it("非法 v2 edge 稳定拒绝（不静默用 legacy edge 元组）", () => {
    expect(issueOf(readFilletEdgeRefIdentity({
      edge: { nodeId: 1, entityId: 2 },
      edgeRefV2: { ...edgeRefV2(), bodyId: "0x1" },
    })).code).toBe("rpc-v2/invalid-ref");

    expect(readFilletEdgeRefIdentity({
      edge: { nodeId: 1, entityId: 2 },
      edgeRefV2: edgeRefV2(),
    }, "edges[1]").kind).toBe("v2");

    // 非 edge kind：拒绝，不当作 edge。
    expect(issueOf(readFilletEdgeRefIdentity({
      edge: { nodeId: 1, entityId: 2 },
      edgeRefV2: faceRefV2(),
    })).code).toBe("web-v2/edge-ref-kind-mismatch");

    // 缺 refVersion / scope 未完整 pin：shared parser 失败。
    expect(issueOf(readFilletEdgeRefIdentity({
      edge: { nodeId: 1, entityId: 2 },
      edgeRefV2: { ...edgeRefV2(), refVersion: 1 },
    })).code).toBe("rpc-v2/invalid-ref");
  });

  it("readPersistentRefV2Kind 只报告合法 PersistentRefV2 的 kind", () => {
    expect(readPersistentRefV2Kind(edgeRefV2())).toBe("edge");
    expect(readPersistentRefV2Kind(faceRefV2())).toBe("face");
    expect(readPersistentRefV2Kind({ kind: "edge" })).toBeUndefined();
  });
});

describe("FaceRefV2 / faceRefsV2", () => {
  it("单个面 v2 提取 bodyId/faceId", () => {
    expect(readPersistentFaceRefIdentity(faceRefV2("9"), "faceRefV2")).toEqual({
      kind: "v2",
      bodyId: ID("2"),
      faceId: ID("9"),
    });
  });

  it("非 face kind / 畸形引用拒绝", () => {
    expect(issueOf(readPersistentFaceRefIdentity(edgeRefV2())).code)
      .toBe("web-v2/face-ref-kind-mismatch");
    expect(issueOf(readPersistentFaceRefIdentity({ ...faceRefV2(), scope: { documentRef: { documentToken: "t" } } })).code)
      .toBe("rpc-v2/invalid-ref");
  });
});

// ---------------------------------------------------------------------------
// Feature params（fillet/chamfer/shell/moveFace/draft/mirror/extrude/faceExtrude）
// ---------------------------------------------------------------------------

describe("Feature params v2 字段（web 只读消费）", () => {
  it("legacy params 不报告 v2", () => {
    expect(readFeatureParamsV2("fillet", {
      radius: 2,
      propagateSmooth: false,
      edges: [{ edge: { nodeId: 1, entityId: 2 } }],
    })).toEqual({
      hasV2: false,
      diagnostics: [],
      edgeRefs: { v2: 0, legacy: 1, invalid: 0 },
    });
  });

  it("fillet/chamfer edges：v2/legacy 混合计数 + 非法 edgeRefV2 稳定拒绝", () => {
    const valid = readFeatureParamsV2("fillet", {
      radius: 2,
      propagateSmooth: false,
      edges: [
        { edge: { nodeId: 1, entityId: 2 }, edgeRefV2: edgeRefV2() },
        { edge: { nodeId: 1, entityId: 3 } },
      ],
    });
    expect(valid.hasV2).toBe(true);
    expect(valid.edgeRefs).toEqual({ v2: 1, legacy: 1, invalid: 0 });
    expect(valid.diagnostics).toEqual([]);

    const invalid = readFeatureParamsV2("chamfer", {
      mode: 1,
      propagateSmooth: false,
      values1: 1,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2: { ...edgeRefV2(), bodyId: "0x1" } }],
    }, "params");
    expect(invalid.hasV2).toBe(true);
    expect(invalid.edgeRefs).toEqual({ v2: 0, legacy: 0, invalid: 1 });
    expect(invalid.diagnostics[0]?.code).toBe("rpc-v2/invalid-ref");
  });

  it("shell/moveFace faceRefsV2 与 legacy faces 等长同序；长度不匹配零信任", () => {
    const ok = readFeatureParamsV2("shell", {
      defaultDistance: 2,
      distances: 0,
      faces: [{ nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2("1")],
    });
    expect(ok.hasV2).toBe(true);
    expect(ok.faceRefs).toEqual({ v2: 1, legacy: 0, invalid: 0 });

    const mismatch = readFeatureParamsV2("moveFace", {
      faces: [{ nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2("1"), faceRefV2("8")],
      distanceMm: 1,
    });
    expect(mismatch.hasV2).toBe(true);
    expect(mismatch.diagnostics[0]?.code).toBe("rpc-v2/face-refs-length-mismatch");
    expect(mismatch.faceRefs).toEqual({ v2: 0, legacy: 0, invalid: 2 });
  });

  it("draft：faceRefsV2 + neutralFaceRefV2 均校验", () => {
    const ok = readFeatureParamsV2("draft", {
      bodyId: "0x15",
      faces: [{ nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2("1")],
      neutralFace: { nodeId: 1, entityId: 3 },
      neutralFaceRefV2: faceRefV2("2"),
      pullDirection: "Z",
      angleDeg: 5,
    });
    expect(ok.hasV2).toBe(true);
    expect(ok.diagnostics).toEqual([]);

    const badNeutral = readFeatureParamsV2("draft", {
      bodyId: "0x15",
      faces: [{ nodeId: 1, entityId: 2 }],
      neutralFace: { nodeId: 1, entityId: 3 },
      neutralFaceRefV2: edgeRefV2(),
      pullDirection: "Z",
      angleDeg: 5,
    });
    expect(badNeutral.hasV2).toBe(true);
    expect(badNeutral.diagnostics[0]?.code).toBe("web-v2/face-ref-kind-mismatch");
  });

  it("mirror / faceExtrude 的单面 v2 校验", () => {
    expect(readFeatureParamsV2("mirror", {
      operation: "add",
      faceRef: { nodeId: 1, entityId: 2 },
      faceRefV2: faceRefV2(),
    }).diagnostics).toEqual([]);

    expect(readFeatureParamsV2("faceExtrude", {
      bodyId: "0x15",
      operation: "add",
      endBound: "blind",
      depthMm: 1,
      faceRefV2: faceRefV2(),
    }).hasV2).toBe(true);
  });

  it("extrude.endFaceRefV2 仅 upToSurface 合法", () => {
    const ok = readFeatureParamsV2("extrude", {
      profile: [],
      distance: 1,
      endBound: "upToSurface",
      endFaceRefV2: faceRefV2(),
    });
    expect(ok.hasV2).toBe(true);
    expect(ok.diagnostics).toEqual([]);

    const wrongBound = readFeatureParamsV2("extrude", {
      profile: [],
      distance: 1,
      endBound: "blind",
      endFaceRefV2: faceRefV2(),
    });
    expect(wrongBound.hasV2).toBe(true);
    expect(wrongBound.diagnostics[0]?.code).toBe("web-v2/face-ref-bound-mismatch");
  });

  it("mergeScope BodyRef v2：合法/混合/非法稳定判定（默认禁写，不 strip）", () => {
    const v2Ref = { bodyKey: "0x15", bodyId: ID("2"), refVersion: 2 };
    const ok = readFeatureParamsV2("extrude", { distance: 1, mergeScope: [v2Ref] });
    expect(ok.hasV2).toBe(true);
    expect(ok.mergeScope).toEqual({ v2: 1, legacy: 0, invalid: 0, mixed: false });
    expect(ok.diagnostics).toEqual([]);

    const mixed = readFeatureParamsV2("revolve", {
      mergeScope: [v2Ref, { bodyKey: "0x16" }],
    });
    expect(mixed.hasV2).toBe(true);
    expect(mixed.mergeScope).toEqual({ v2: 1, legacy: 1, invalid: 0, mixed: true });

    const invalid = readFeatureParamsV2("extrude", {
      mergeScope: [{ bodyKey: "0x15", bodyId: "0x15", refVersion: 2 }],
    }, "params");
    expect(invalid.hasV2).toBe(true);
    expect(invalid.diagnostics[0]).toMatchObject({
      code: "rpc-v2/invalid-id",
      path: "params.mergeScope[0].bodyId",
    });

    const notArray = readFeatureParamsV2("extrude", {
      mergeScope: { bodyKey: "0x15" },
    }, "params");
    expect(notArray.hasV2).toBe(true);
    expect(notArray.diagnostics[0]).toMatchObject({
      code: "rpc-v2/invalid-envelope",
      path: "params.mergeScope",
    });
  });

  it("单条 ref 诊断不使用 faceRefsV2[0] 数组路径", () => {
    const mirror = readFeatureParamsV2("mirror", {
      faceRefV2: { ...faceRefV2(), bodyId: "0x1" },
    }, "params");
    expect(mirror.diagnostics[0]?.code).toBe("rpc-v2/invalid-ref");
    expect(mirror.diagnostics[0]?.path).toBe("params.faceRefV2.bodyId");
    expect(mirror.diagnostics[0]?.path).not.toContain("faceRefsV2[0]");

    const draftNeutral = readFeatureParamsV2("draft", {
      neutralFaceRefV2: { ...faceRefV2(), bodyId: "0x1" },
    }, "params");
    expect(draftNeutral.diagnostics[0]?.path).toBe("params.neutralFaceRefV2.bodyId");
  });

  it("faceRefsV2 非数组时 legacy faces 路径带 params 前缀", () => {
    const result = readFeatureParamsV2("shell", {
      defaultDistance: 2,
      distances: 0,
      faceRefsV2: [faceRefV2("1")],
    }, "params");
    expect(result.hasV2).toBe(true);
    expect(result.diagnostics[0]).toMatchObject({
      code: "rpc-v2/invalid-envelope",
      path: "params.faces",
    });
  });

  it("重复的面 v2 条目拒绝；不同 scope 拒绝（单一 feature scope）", () => {
    const duplicate = readFeatureParamsV2("shell", {
      defaultDistance: 2,
      distances: 0,
      faces: [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2("1"), faceRefV2("1")],
    });
    expect(duplicate.diagnostics[0]?.code).toBe("rpc-v2/face-refs-duplicate");

    const scopeMismatch = readFeatureParamsV2("shell", {
      defaultDistance: 2,
      distances: 0,
      faces: [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 3 }],
      faceRefsV2: [
        faceRefV2("1"),
        { ...faceRefV2("8"), scope: scope("other-doc") },
      ],
    });
    expect(scopeMismatch.diagnostics[0]?.code).toBe("rpc-v2/face-refs-scope-mismatch");
  });

  it("未知/无 v2 特征类型不受影响", () => {
    expect(readFeatureParamsV2("booleanBodies", { operation: "unite", targets: [] }))
      .toEqual({ hasV2: false, diagnostics: [] });
    expect(readFeatureParamsV2(undefined, null)).toEqual({ hasV2: false, diagnostics: [] });
  });

  it("纯函数不修改输入（无第二事实源）", () => {
    const params = {
      radius: 2,
      propagateSmooth: false,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2: edgeRefV2() }],
    };
    const before = JSON.stringify(params);
    Object.freeze(params);
    Object.freeze(params.edges);
    Object.freeze(params.edges[0]);
    readFeatureParamsV2("fillet", params);
    expect(JSON.stringify(params)).toBe(before);
  });

  it("不把 v2 字段写回：返回值是只读投影，不含 params 引用", () => {
    const params = {
      radius: 2,
      propagateSmooth: false,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2: edgeRefV2() }],
    };
    const result = readFeatureParamsV2("fillet", params);
    expect(result).not.toHaveProperty("params");
    expect(result).not.toHaveProperty("v2Params");
  });
});
