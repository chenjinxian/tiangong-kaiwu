// src/modules/part-studio/test/rpc-v2-target-refs.test.ts
//
// R2-WEB-WRITE-TOPOLOGY：selection/落库目标 → canonical v2 refs 的唯一 helper
// 验收（纯函数，不做任何 RPC/写）。覆盖每个 fail-closed 分支：
// ref 缺失、非法、kind 不符、跨 document/workspace、目标歧义、缺过渡 bodyKey、
// legacy/v2 混排；以及创建门/载荷计划/中央写门对这些 refs 的放行口径。

import { describe, expect, it } from 'vitest';
import { computeParamsDigest, type FeatureOp } from '@luban-cad/shared';
import {
  canonicalBodyTargetRef,
  canonicalBodyTargetRefs,
  canonicalEdgeTargetRefs,
  canonicalFaceTargetRefs,
  evaluateRpcV2CreateGate,
  firstWriteSeedEdgeTargets,
  guardRpcV2WriteOp,
  planRpcV2CreateWrite,
  topologyTargetsUnavailableIssue,
  validateRpcV2CreateTargetRefs,
} from '../internal/rpc-v2-write-gate.js';

const bodyId = `lbid_${'2'.repeat(32)}`;
const partId = `lbid_${'4'.repeat(32)}`;
const faceId = `lbid_${'1'.repeat(32)}`;
const edgeId = `lbid_${'3'.repeat(32)}`;
interface TestRefScope {
  documentRef: { documentToken: string };
  workspaceRef: { workspaceId: string; kind: 'partStudio' };
  versionRef: { kind: 'pinned'; changesetIndex: number };
  configContext: { mode: string };
}
const scope: TestRefScope = {
  documentRef: { documentToken: 'doc-token' },
  workspaceRef: { workspaceId: 'ps-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetIndex: 4 },
  configContext: { mode: 'default' },
};

const faceRefV2 = {
  kind: 'face',
  refVersion: 2,
  scope,
  bodyId,
  faceId,
} as const;
const edgeRefV2 = {
  kind: 'edge',
  refVersion: 2,
  scope,
  bodyId,
  edgeId,
} as const;

function canonicalEdge(edgeEntityId = 2, ref = edgeRefV2) {
  return {
    edge: { nodeId: 1, entityId: edgeEntityId },
    bodyKey: '0x15',
    edgeRefV2: ref,
  };
}

describe('canonicalBodyTargetRef / canonicalBodyTargetRefs', () => {
  const bodyKey = 'body-1';
  const bodyInfoV2 = {
    bodyKey,
    bodyId,
    partId,
    refVersion: 2 as const,
    active: true,
    authored: true,
  };
  const bodyInfoLegacy = { bodyKey, active: true, authored: true };

  it('合法 BodyInfo v2 → canonical BodyRef（bodyKey 过渡句柄 + bodyId + refVersion:2）', () => {
    const result = canonicalBodyTargetRef(bodyKey, [bodyInfoV2]);
    expect(result).toEqual({
      ok: true,
      value: { bodyKey, bodyId, refVersion: 2 },
    });
  });

  it('空 bodyKey → web-v2/body-key-missing（不合成过渡句柄）', () => {
    for (const key of ['', undefined]) {
      const result = canonicalBodyTargetRef(key, [bodyInfoV2]);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.issue.code).toBe('web-v2/body-key-missing');
    }
  });

  it('读面缺失 / 无命中 / legacy body → web-v2/ref-missing', () => {
    const results = [
      canonicalBodyTargetRef(bodyKey, undefined),
      canonicalBodyTargetRef(bodyKey, []),
      canonicalBodyTargetRef(bodyKey, [{ bodyKey: 'other', active: true }]),
      canonicalBodyTargetRef(bodyKey, [bodyInfoLegacy]),
    ];
    for (const result of results) {
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.issue.code).toBe('web-v2/ref-missing');
    }
  });

  it('同 bodyKey 多条 → web-v2/ref-ambiguous', () => {
    const result = canonicalBodyTargetRef(bodyKey, [bodyInfoV2, bodyInfoV2]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-ambiguous');
  });

  it('非法 v2 body 身份 → web-v2/ref-invalid', () => {
    const result = canonicalBodyTargetRef(bodyKey, [{
      bodyKey,
      bodyId: '0x15',
      refVersion: 2,
      active: true,
    }]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-invalid');
  });

  it('BodyRef[] 全 v2 → canonical 数组', () => {
    const result = canonicalBodyTargetRefs([
      { bodyKey, bodyId, refVersion: 2 },
    ]);
    expect(result).toEqual({ ok: true, value: [{ bodyKey, bodyId, refVersion: 2 }] });
  });

  it('BodyRef[] legacy-only → ref-missing；混排 → ref-set-mixed', () => {
    const legacyOnly = canonicalBodyTargetRefs([{ bodyKey: 'a' }, { bodyKey: 'b' }]);
    expect(legacyOnly.ok).toBe(false);
    if (!legacyOnly.ok) expect(legacyOnly.issue.code).toBe('web-v2/ref-missing');

    const mixed = canonicalBodyTargetRefs([
      { bodyKey: 'a', bodyId, refVersion: 2 },
      { bodyKey: 'b' },
    ]);
    expect(mixed.ok).toBe(false);
    if (!mixed.ok) {
      expect(mixed.issue.code).toBe('web-v2/ref-set-mixed');
      expect(mixed.issue.path).toBe('params.mergeScope[1].bodyId');
    }
  });

  it('BodyRef[] 缺 bodyKey → body-key-missing；重复 bodyKey → ref-ambiguous', () => {
    const missing = canonicalBodyTargetRefs([{ bodyId, refVersion: 2 }]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.issue.code).toBe('web-v2/body-key-missing');

    const duplicate = canonicalBodyTargetRefs([
      { bodyKey: 'a', bodyId, refVersion: 2 },
      { bodyKey: 'a', bodyId, refVersion: 2 },
    ]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.issue.code).toBe('web-v2/ref-ambiguous');
  });
});

describe('canonicalEdgeTargetRefs', () => {
  const otherScope = {
    ...scope,
    documentRef: { documentToken: 'other-doc' },
  };

  it('全部 canonical edgeRefV2 → 输出 helper 的 canonical 副本（不改写 ID/scope）', () => {
    const second = canonicalEdge(4, { ...edgeRefV2, edgeId: `lbid_${'9'.repeat(32)}` });
    const result = canonicalEdgeTargetRefs([canonicalEdge(), second]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual([
      { edge: { nodeId: 1, entityId: 2 }, bodyKey: '0x15', edgeRefV2 },
      { edge: { nodeId: 1, entityId: 4 }, bodyKey: '0x15', edgeRefV2: second.edgeRefV2 },
    ]);
  });

  it('空集 / legacy-only → web-v2/ref-missing（不合成 edgeRefV2）', () => {
    for (const refs of [[], [{ edge: { nodeId: 1, entityId: 2 } }]]) {
      const result = canonicalEdgeTargetRefs(refs);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.issue.code).toBe('web-v2/ref-missing');
    }
  });

  it('legacy 与 v2 混排 → web-v2/ref-set-mixed', () => {
    const result = canonicalEdgeTargetRefs([
      canonicalEdge(),
      { edge: { nodeId: 2, entityId: 3 } },
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-set-mixed');
    expect(result.issue.path).toBe('params.edges[1].edgeRefV2');
  });

  it('kind 不符（face ref 放入 edge 位置）→ web-v2/ref-kind-unsupported', () => {
    const result = canonicalEdgeTargetRefs([
      canonicalEdge(2, faceRefV2 as unknown as typeof edgeRefV2),
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-kind-unsupported');
  });

  it('非法 edgeRefV2 → web-v2/ref-invalid（绝不回退 legacy）', () => {
    const result = canonicalEdgeTargetRefs([
      canonicalEdge(2, { ...edgeRefV2, bodyId: '0x15' } as unknown as typeof edgeRefV2),
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-invalid');
  });

  it('跨 document/workspace → web-v2/ref-scope-mismatch', () => {
    const result = canonicalEdgeTargetRefs([
      canonicalEdge(),
      canonicalEdge(5, { ...edgeRefV2, scope: otherScope }),
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-scope-mismatch');
  });

  it('requireBodyKey：缺过渡 bodyKey → web-v2/body-key-missing', () => {
    const result = canonicalEdgeTargetRefs(
      [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
      { requireBodyKey: true },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/body-key-missing');
  });

  it('缺 legacy edge 定位句柄 → web-v2/ref-missing', () => {
    const result = canonicalEdgeTargetRefs([{ edgeRefV2 }]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-v2/ref-missing');
  });
});

describe('canonicalFaceTargetRefs', () => {
  const faces = [{ nodeId: 1, entityId: 2 }];
  const faceRefV2For = (faceDigit: string, refScope = scope) => ({
    kind: 'face' as const,
    refVersion: 2 as const,
    scope: refScope,
    bodyId,
    faceId: `lbid_${faceDigit.repeat(32)}`,
  });

  it('等长同序 canonical face refs → 原样返回', () => {
    const refs = [faceRefV2For('1')];
    const result = canonicalFaceTargetRefs(faces, refs);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.faceRefsV2).toEqual(refs);
  });

  it('缺失/空 faceRefsV2 → web-v2/ref-missing（web 面选择读面不产 v2）', () => {
    for (const refs of [undefined, []]) {
      const result = canonicalFaceTargetRefs(faces, refs);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.issue.code).toBe('web-v2/ref-missing');
    }
  });

  it('kind 不符 → shared face-refs-kind-mismatch', () => {
    const result = canonicalFaceTargetRefs(faces, [edgeRefV2]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('rpc-v2/face-refs-kind-mismatch');
  });

  it('长度不一致 / scope 不一致 / 重复 → shared 稳定码', () => {
    const length = canonicalFaceTargetRefs(
      [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 3 }],
      [faceRefV2For('1')],
    );
    expect(length.ok).toBe(false);
    if (!length.ok) expect(length.issue.code).toBe('rpc-v2/face-refs-length-mismatch');

    const scopeMismatch = canonicalFaceTargetRefs(
      [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 3 }],
      [
        faceRefV2For('1'),
        faceRefV2For('2', { ...scope, workspaceRef: { workspaceId: 'ps-2', kind: 'partStudio' } }),
      ],
    );
    expect(scopeMismatch.ok).toBe(false);
    if (!scopeMismatch.ok) expect(scopeMismatch.issue.code).toBe('rpc-v2/face-refs-scope-mismatch');

    const duplicate = canonicalFaceTargetRefs(
      [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 3 }],
      [faceRefV2For('1'), faceRefV2For('1')],
    );
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.issue.code).toBe('rpc-v2/face-refs-duplicate');
  });
});

describe('evaluateRpcV2CreateGate：拓扑类型的目标能力门', () => {
  it('fillet/chamfer/shell + topology ready → enforce/shadow 门', () => {
    for (const featureType of ['fillet', 'chamfer', 'shell']) {
      expect(evaluateRpcV2CreateGate({
        mode: 'enforce',
        featureType,
        topology: { kind: 'ready' },
      })).toEqual({ kind: 'v2-enforce' });
      expect(evaluateRpcV2CreateGate({
        mode: 'shadow',
        featureType,
        topology: { kind: 'ready' },
      })).toEqual({ kind: 'v2-shadow' });
    }
  });

  it('topology blocked → blocked + helper 稳定诊断原文', () => {
    const gate = evaluateRpcV2CreateGate({
      mode: 'enforce',
      featureType: 'fillet',
      topology: {
        kind: 'blocked',
        issue: {
          code: 'web-v2/ref-set-mixed',
          path: 'params.edges[1].edgeRefV2',
          message: 'mixed',
        },
      },
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue).toMatchObject({
      code: 'web-v2/ref-set-mixed',
      path: 'params.edges[1].edgeRefV2',
    });
  });

  it('拓扑类型缺 topology 能力 → 旧 topology-refs-unsupported（shell 等）', () => {
    const gate = evaluateRpcV2CreateGate({ mode: 'enforce', featureType: 'shell' });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue.code).toBe('web-v2/topology-refs-unsupported');
  });

  it('extrude + topology ready → v2-enforce；off 永远 legacy', () => {
    expect(evaluateRpcV2CreateGate({
      mode: 'enforce',
      featureType: 'extrude',
      topology: { kind: 'ready' },
    })).toEqual({ kind: 'v2-enforce' });
    expect(evaluateRpcV2CreateGate({
      mode: 'off',
      featureType: 'fillet',
      topology: { kind: 'ready' },
    })).toEqual({ kind: 'legacy' });
  });
});

describe('validateRpcV2CreateTargetRefs / planRpcV2CreateWrite：创建载荷目标 refs', () => {
  it('fillet canonical edges → 无诊断；legacy/mixed → 稳定码', () => {
    expect(validateRpcV2CreateTargetRefs('fillet', {
      radius: 2,
      edges: [canonicalEdge()],
    })).toBeUndefined();
    // Legacy-only without the transitional bodyKey is still rejected (the
    // first-write seed needs an owning body; see the seed-gate describe).
    expect(validateRpcV2CreateTargetRefs('fillet', {
      radius: 2,
      edges: [{ edge: { nodeId: 1, entityId: 2 } }],
    })?.code).toBe('web-v2/body-key-missing');
    expect(validateRpcV2CreateTargetRefs('fillet', {
      radius: 2,
      edges: [canonicalEdge(), { edge: { nodeId: 2, entityId: 3 } }],
    })?.code).toBe('web-v2/ref-set-mixed');
  });

  it('shell canonical faceRefsV2 → 无诊断；缺失 → ref-missing', () => {
    expect(validateRpcV2CreateTargetRefs('shell', {
      faces: [{ nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2],
    })).toBeUndefined();
    expect(validateRpcV2CreateTargetRefs('shell', {
      faces: [{ nodeId: 1, entityId: 2 }],
    })?.code).toBe('web-v2/ref-missing');
  });

  it('extrude/revolve mergeScope：全 v2 通过；legacy/mixed/缺 bodyKey 拒收', () => {
    expect(validateRpcV2CreateTargetRefs('extrude', {
      mergeScope: [{ bodyKey: '0x15', bodyId, refVersion: 2 }],
    })).toBeUndefined();
    expect(validateRpcV2CreateTargetRefs('extrude', {
      mergeScope: [{ bodyKey: '0x15' }],
    })?.code).toBe('web-v2/ref-missing');
    expect(validateRpcV2CreateTargetRefs('extrude', {
      mergeScope: [
        { bodyKey: '0x15', bodyId, refVersion: 2 },
        { bodyKey: '0x18' },
      ],
    })?.code).toBe('web-v2/ref-set-mixed');
    expect(validateRpcV2CreateTargetRefs('extrude', {
      mergeScope: [{ bodyId, refVersion: 2 }],
    })?.code).toBe('web-v2/body-key-missing');
  });

  it('extrude 在 mergeScope 之外携带 v2 引用 → ref-kind-unsupported', () => {
    expect(validateRpcV2CreateTargetRefs('extrude', {
      edges: [canonicalEdge()],
    })?.code).toBe('web-v2/ref-kind-unsupported');
  });

  it('hole 不接受 v2 拓扑/体标记 → create-unsupported', () => {
    expect(validateRpcV2CreateTargetRefs('hole', {
      faceRefsV2: [faceRefV2],
    })?.code).toBe('web-v2/create-unsupported');
  });

  it('planRpcV2CreateWrite：fillet canonical edges → v2 + digest 覆盖实际载荷', () => {
    const params = { radius: 2, propagateSmooth: false, edges: [canonicalEdge()] };
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      params,
      'fillet',
    );
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsVersion).toBe(2);
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
  });

  it('planRpcV2CreateWrite：fillet legacy-only 无 bodyKey → no-write body-key-missing（首写种子需过渡 bodyKey）', () => {
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { radius: 2, edges: [{ edge: { nodeId: 1, entityId: 2 } }] },
      'fillet',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/body-key-missing');
  });

  it('planRpcV2CreateWrite：extrude mergeScope v2 → v2；legacy mergeScope → ref-missing', () => {
    const params = {
      sketchId: 'sk-1',
      regions: [0],
      profile: [],
      distance: 12,
      operation: 'add',
      mergeScope: [{ bodyKey: '0x15', bodyId, refVersion: 2 }],
    };
    const ok = planRpcV2CreateWrite({ kind: 'v2-enforce' }, params, 'extrude');
    expect(ok.kind).toBe('v2');
    if (ok.kind === 'v2')
      expect(ok.declaration.paramsDigest).toBe(computeParamsDigest(params));

    const legacy = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { ...params, mergeScope: [{ bodyKey: '0x15' }] },
      'extrude',
    );
    expect(legacy.kind).toBe('no-write');
    if (legacy.kind !== 'no-write') return;
    expect(legacy.issue.code).toBe('web-v2/ref-missing');
  });

  it('planRpcV2CreateWrite：shell canonical faceRefsV2 → v2；缺失 → ref-missing', () => {
    const params = {
      defaultDistance: -2,
      distances: 0,
      faces: [{ nodeId: 1, entityId: 2 }],
      faceRefsV2: [faceRefV2],
    };
    const ok = planRpcV2CreateWrite({ kind: 'v2-enforce' }, params, 'shell');
    expect(ok.kind).toBe('v2');

    const missing = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { defaultDistance: -2, distances: 0, faces: [{ nodeId: 1, entityId: 2 }] },
      'shell',
    );
    expect(missing.kind).toBe('no-write');
    if (missing.kind !== 'no-write') return;
    expect(missing.issue.code).toBe('web-v2/ref-missing');
  });
});

describe('central guard：v2 创建含 canonical 目标 refs', () => {
  const filletParams = {
    radius: 2,
    propagateSmooth: false,
    edges: [canonicalEdge()],
  };
  const filletOp = {
    kind: 'insertFeature',
    featureType: 'fillet',
    params: filletParams,
    paramsVersion: 2,
    paramsDigest: computeParamsDigest(filletParams),
  } as FeatureOp;

  it('enforce：fillet + canonical edges + 正确 digest → 放行', () => {
    expect(guardRpcV2WriteOp(filletOp, 'enforce')).toBeUndefined();
  });

  it('enforce：fillet + canonical edges + 错误 digest → payload-unsafe', () => {
    const tampered = {
      ...filletOp,
      paramsDigest: `sha256:${'0'.repeat(64)}`,
    } as FeatureOp;
    expect(guardRpcV2WriteOp(tampered, 'enforce')?.code).toBe('web-v2/payload-unsafe');
  });

  it('enforce：fillet legacy-only 无 bodyKey → body-key-missing（即便 digest 正确）', () => {
    const legacyParams = { radius: 2, edges: [{ edge: { nodeId: 1, entityId: 2 } }] };
    const legacy = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: legacyParams,
      paramsVersion: 2,
      paramsDigest: computeParamsDigest(legacyParams),
    } as FeatureOp;
    expect(guardRpcV2WriteOp(legacy, 'enforce')?.code).toBe('web-v2/body-key-missing');
  });

  it('enforce：extrude mergeScope legacy → ref-missing', () => {
    const params = {
      sketchId: 'sk-1',
      regions: [0],
      profile: [],
      distance: 12,
      mergeScope: [{ bodyKey: '0x15' }],
    };
    const op = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params,
      paramsVersion: 2,
      paramsDigest: computeParamsDigest(params),
    } as FeatureOp;
    expect(guardRpcV2WriteOp(op, 'enforce')?.code).toBe('web-v2/ref-missing');
  });

  it('shadow：canonical fillet 仍零派发（shadow-no-write）', () => {
    expect(guardRpcV2WriteOp(filletOp, 'shadow')?.code).toBe('web-v2/shadow-no-write');
  });

  it('off：canonical fillet 创建拒收 write-mode-off', () => {
    expect(guardRpcV2WriteOp(filletOp, 'off')?.code).toBe('web-v2/write-mode-off');
  });

  it('topologyTargetsUnavailableIssue：稳定码/路径', () => {
    expect(topologyTargetsUnavailableIssue('shell')).toMatchObject({
      code: 'web-v2/topology-refs-unsupported',
      path: 'op.params',
    });
  });
});

// OD-IP-3：web 首写 seed 门（fillet/chamfer 创建）。legacy `{nodeId,entityId}` +
// 过渡 bodyKey 是**显式种子**，不是合成 canonical ID；混排/缺 bodyKey 仍 fail-closed。
describe('first-write seed gate (OD-IP-1/OD-IP-3)', () => {
  const legacySeed = { edge: { nodeId: 1, entityId: 2 }, bodyKey: '0x15' };

  it('legacy edge + bodyKey → 接受，返回原样种子', () => {
    const result = firstWriteSeedEdgeTargets([legacySeed]);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value).toEqual([{ edge: { nodeId: 1, entityId: 2 }, bodyKey: '0x15' }]);
  });

  it('缺 legacy edge / 缺 bodyKey / canonical 混排 → 稳定拒收', () => {
    expect(firstWriteSeedEdgeTargets([{ bodyKey: '0x15' }]))
      .toMatchObject({ ok: false, issue: { code: 'web-v2/ref-missing' } });
    expect(firstWriteSeedEdgeTargets([{ edge: { nodeId: 1, entityId: 2 } }]))
      .toMatchObject({ ok: false, issue: { code: 'web-v2/body-key-missing' } });
    expect(firstWriteSeedEdgeTargets([canonicalEdge()]))
      .toMatchObject({ ok: false, issue: { code: 'web-v2/ref-set-mixed' } });
    expect(firstWriteSeedEdgeTargets([]))
      .toMatchObject({ ok: false, issue: { code: 'web-v2/ref-missing' } });
  });

  it('create target validation / plan / central guard 接受首写 seed', () => {
    expect(validateRpcV2CreateTargetRefs('fillet', { edges: [legacySeed] })).toBeUndefined();
    expect(validateRpcV2CreateTargetRefs('chamfer', { edges: [legacySeed] })).toBeUndefined();
    const params = { radius: 2, propagateSmooth: false, edges: [legacySeed] };
    const plan = planRpcV2CreateWrite({ kind: 'v2-enforce' }, params, 'fillet');
    expect(plan.kind).toBe('v2');
    if (plan.kind === 'v2')
      expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
    const op = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params,
      paramsVersion: 2,
      paramsDigest: computeParamsDigest(params),
    } as FeatureOp;
    expect(guardRpcV2WriteOp(op, 'enforce')).toBeUndefined();
  });

  it('无 bodyKey 的 legacy-only fillet 仍被拒收（种子必须有过渡 bodyKey）', () => {
    expect(validateRpcV2CreateTargetRefs('fillet', {
      edges: [{ edge: { nodeId: 1, entityId: 2 } }],
    })?.code).toBe('web-v2/body-key-missing');
  });

  it('shell 不启用首写 seed（面读面仍 blocked）', () => {
    expect(validateRpcV2CreateTargetRefs('shell', {
      defaultDistance: -2, distances: 0, faces: [{ nodeId: 1, entityId: 2 }],
    })?.code).toBe('web-v2/ref-missing');
  });
});
