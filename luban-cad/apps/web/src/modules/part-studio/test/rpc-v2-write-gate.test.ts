// src/modules/part-studio/test/rpc-v2-write-gate.test.ts
//
// R2-WEB-WRITE：`VITE_RPC_V2_WRITE_MODE` 三态 + v2 编辑门/写计划的纯函数验收。
// 覆盖：flag 解析（缺省 off/非法值 off）、off 行为逐字兼容、shadow=校验/预览但
// 零写、enforce=完整身份 + 安全载荷才允许、digest/identity 配对、稳定诊断、
// 中央写/预览门（off/shadow 在 RPC 前拒收 v2）。

import { describe, expect, it } from 'vitest';
import { computeParamsDigest, type FeatureOp } from '@luban-cad/shared';
import type { FeatureParamsV2Read } from '../internal/rpc-v2-readsurface.js';
import {
  canonicalBodyTargetRef,
  canonicalBodyTargetRefs,
  canonicalEdgeTargetRefs,
  canonicalFaceTargetRefs,
  currentRpcV2WriteMode,
  evaluateRpcV2CreateGate,
  evaluateRpcV2EditGate,
  featureOpHasRpcV2Write,
  guardRpcV2PreviewOp,
  guardRpcV2WriteOp,
  hasRpcV2WriteMarkers,
  planRpcV2CreatePreview,
  planRpcV2CreateWrite,
  planRpcV2Preview,
  planRpcV2Write,
  resolveRpcV2WriteMode,
  RPC_V2_SAFE_CREATE_FEATURE_TYPES,
  RPC_V2_TOPOLOGY_CREATE_FEATURE_TYPES,
  topologyTargetsUnavailableIssue,
  validateRpcV2CreateTargetRefs,
} from '../internal/rpc-v2-write-gate.js';

const featureInstanceId = `lbid_${'a'.repeat(32)}`;
const readDigest = `sha256:${'b'.repeat(64)}`;
const NO_V2: FeatureParamsV2Read = { hasV2: false, diagnostics: [] };

const bodyId = `lbid_${'2'.repeat(32)}`;
const faceId = `lbid_${'1'.repeat(32)}`;
const edgeId = `lbid_${'3'.repeat(32)}`;
const scope = {
  documentRef: { documentToken: 'doc-token' },
  workspaceRef: { workspaceId: 'ps-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetIndex: 4 },
  configContext: { mode: 'default' },
} as const;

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

describe('resolveRpcV2WriteMode / currentRpcV2WriteMode', () => {
  it.each([
    [undefined, 'off'],
    ['', 'off'],
    ['off', 'off'],
    ['shadow', 'shadow'],
    ['enforce', 'enforce'],
    [' shadow ', 'shadow'],
    ['ENFORCE', 'enforce'],
    ['true', 'off'],
    ['1', 'off'],
    ['dual', 'off'],
  ] as const)('VITE_RPC_V2_WRITE_MODE=%j → %s', (raw, expected) => {
    expect(resolveRpcV2WriteMode(raw)).toBe(expected);
  });

  it('缺省（未注入）为 off', () => {
    expect(currentRpcV2WriteMode()).toBe('off');
  });
});

describe('evaluateRpcV2EditGate：off 保持既有禁写行为', () => {
  it('legacy 行（无 v2 声明/字段）→ legacy', () => {
    expect(evaluateRpcV2EditGate({
      mode: 'off',
      editMode: true,
      paramsV2: NO_V2,
      payloadSafe: true,
    })).toEqual({ kind: 'legacy' });
  });

  it('paramsVersion:2 行（合法 digest）→ blocked（无错误码，旧 editBlocked 文案）', () => {
    expect(evaluateRpcV2EditGate({
      mode: 'off',
      editMode: true,
      paramsVersion: 2,
      paramsDigest: readDigest,
      featureInstanceId,
      refVersion: 2,
      paramsV2: NO_V2,
      payloadSafe: true,
    })).toEqual({ kind: 'blocked' });
  });

  it('合法 params v2 字段（无行级声明）→ blocked（不因合法而放行）', () => {
    expect(evaluateRpcV2EditGate({
      mode: 'off',
      editMode: true,
      paramsV2: { hasV2: true, diagnostics: [] },
      payloadSafe: true,
    })).toEqual({ kind: 'blocked' });
  });

  it('非法 v2 身份 → blocked + identityError（原文）', () => {
    expect(evaluateRpcV2EditGate({
      mode: 'off',
      editMode: true,
      paramsIdentityError: 'rpc-v2/invalid-id @ featureInstanceId',
      paramsV2: NO_V2,
      payloadSafe: true,
    })).toEqual({
      kind: 'blocked',
      identityError: 'rpc-v2/invalid-id @ featureInstanceId',
    });
  });

  it('非法 stored v2 字段 → blocked + 稳定 code/path', () => {
    const gate = evaluateRpcV2EditGate({
      mode: 'off',
      editMode: true,
      paramsV2: {
        hasV2: true,
        diagnostics: [{
          code: 'rpc-v2/invalid-ref',
          path: 'params.edges[0].edgeRefV2.bodyId',
          message: 'bad bodyId',
        }],
      },
      payloadSafe: true,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('rpc-v2/invalid-ref');
    expect(gate.issue?.path).toBe('params.edges[0].edgeRefV2.bodyId');
  });
});

describe('evaluateRpcV2EditGate：shadow / enforce 身份与载荷门', () => {
  const validV2 = {
    editMode: true,
    paramsVersion: 2 as const,
    paramsDigest: readDigest,
    featureInstanceId,
    refVersion: 2 as const,
    paramsV2: { hasV2: true, diagnostics: [] } as FeatureParamsV2Read,
    payloadSafe: true,
  };

  it('完整 v2 身份 + 安全载荷 → enforce', () => {
    expect(evaluateRpcV2EditGate({ ...validV2, mode: 'enforce' }))
      .toEqual({ kind: 'v2-enforce' });
  });

  it('完整 v2 身份 + 安全载荷 → shadow', () => {
    expect(evaluateRpcV2EditGate({ ...validV2, mode: 'shadow' }))
      .toEqual({ kind: 'v2-shadow' });
  });

  it('缺 featureInstanceId → web-v2/identity-missing', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'enforce',
      featureInstanceId: undefined,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue).toMatchObject({
      code: 'web-v2/identity-missing',
      path: 'featureInstanceId',
    });
  });

  it('缺 refVersion:2 → web-v2/identity-missing', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'shadow',
      refVersion: undefined,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('web-v2/identity-missing');
    expect(gate.issue?.path).toBe('refVersion');
  });

  it('只有 params v2 字段、无行级 paramsVersion:2 → identity-missing @ paramsVersion', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'enforce',
      paramsVersion: undefined,
      paramsDigest: undefined,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('web-v2/identity-missing');
    expect(gate.issue?.path).toBe('paramsVersion');
  });

  it('payloadSafe=false → web-v2/payload-unsafe（稳定诊断）', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'enforce',
      payloadSafe: false,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('web-v2/payload-unsafe');
  });

  it('digest 无 paramsVersion:2 → rpc-v2/digest-without-v2', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'enforce',
      paramsVersion: 1,
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('rpc-v2/digest-without-v2');
  });

  it('非 canonical digest → rpc-v2/invalid-params-digest', () => {
    const gate = evaluateRpcV2EditGate({
      ...validV2,
      mode: 'enforce',
      paramsDigest: 'deadbeef',
    });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue?.code).toBe('rpc-v2/invalid-params-digest');
  });

  it('legacy 行在 enforce/shadow 下仍走 legacy（v1 行为不变）', () => {
    for (const mode of ['shadow', 'enforce'] as const) {
      expect(evaluateRpcV2EditGate({
        mode,
        editMode: true,
        paramsVersion: 1,
        paramsV2: NO_V2,
        payloadSafe: true,
      })).toEqual({ kind: 'legacy' });
    }
  });
});

describe('planRpcV2Write / planRpcV2Preview', () => {
  const params = {
    radius: 2,
    propagateSmooth: false,
    edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
  };
  const legacy = { paramsVersion: 1 as const };

  it('enforce：对新载荷重算 canonical digest，并走唯一声明构造器', () => {
    const plan = planRpcV2Write({ kind: 'v2-enforce' }, params, { paramsVersion: 2 }, 'fillet');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsVersion).toBe(2);
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
  });

  it('enforce：新载荷含非法 v2 字段 → no-write 稳定诊断（零派发）', () => {
    const plan = planRpcV2Write(
      { kind: 'v2-enforce' },
      { edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2: { kind: 'edge' } }] },
      { paramsVersion: 2 },
      'fillet',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('rpc-v2/invalid-ref');
  });

  it('enforce：非 canonical params（undefined）→ no-write payload-unsafe', () => {
    const plan = planRpcV2Write(
      { kind: 'v2-enforce' },
      { radius: undefined },
      { paramsVersion: 2 },
      'fillet',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/payload-unsafe');
  });

  it('shadow：提交恒为 no-write（web-v2/shadow-no-write）', () => {
    const plan = planRpcV2Write({ kind: 'v2-shadow' }, params, { paramsVersion: 2 }, 'fillet');
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/shadow-no-write');
  });

  it('shadow：预览允许 v2 声明（影子求值，带新载荷 digest）', () => {
    const plan = planRpcV2Preview({ kind: 'v2-shadow' }, params, { paramsVersion: 2 }, 'fillet');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
  });

  it('legacy：v1 声明逐字透传，不携带 digest', () => {
    const plan = planRpcV2Write({ kind: 'legacy' }, params, legacy, 'fillet');
    expect(plan).toEqual({ kind: 'legacy', declaration: { paramsVersion: 1 } });
  });

  it('legacy：无声明 → 空声明（旧载荷逐字不变）', () => {
    expect(planRpcV2Write({ kind: 'legacy' }, params, {}, 'fillet'))
      .toEqual({ kind: 'legacy', declaration: {} });
  });
});

describe('evaluateRpcV2CreateGate：创建三态门', () => {
  it('allowlist 常量：extrude/revolve/hole/loft/sweep 安全；fillet/chamfer/shell 需拓扑引用', () => {
    expect([...RPC_V2_SAFE_CREATE_FEATURE_TYPES])
      .toEqual(['extrude', 'revolve', 'hole', 'loft', 'sweep']);
    expect([...RPC_V2_TOPOLOGY_CREATE_FEATURE_TYPES]).toEqual(['fillet', 'chamfer', 'shell']);
  });

  it.each(['extrude', 'revolve', 'hole', 'loft', 'sweep'] as const)('off + %s → legacy（v1 创建不变）', (featureType) => {
    expect(evaluateRpcV2CreateGate({ mode: 'off', featureType })).toEqual({ kind: 'legacy' });
  });

  it.each(['extrude', 'revolve', 'hole', 'loft', 'sweep'] as const)('shadow + %s → v2-shadow', (featureType) => {
    expect(evaluateRpcV2CreateGate({ mode: 'shadow', featureType }))
      .toEqual({ kind: 'v2-shadow' });
  });

  it.each(['extrude', 'revolve', 'hole', 'loft', 'sweep'] as const)('enforce + %s → v2-enforce', (featureType) => {
    expect(evaluateRpcV2CreateGate({ mode: 'enforce', featureType }))
      .toEqual({ kind: 'v2-enforce' });
  });

  it.each(['fillet', 'chamfer', 'shell'] as const)(
    'shadow/enforce + %s → blocked topology-refs-unsupported',
    (featureType) => {
      for (const mode of ['shadow', 'enforce'] as const) {
        const gate = evaluateRpcV2CreateGate({ mode, featureType });
        expect(gate.kind).toBe('blocked');
        if (gate.kind !== 'blocked') return;
        expect(gate.issue).toMatchObject({
          code: 'web-v2/topology-refs-unsupported',
          path: 'op.params',
        });
      }
    },
  );

  it.each(['cPlane', 'pattern', 'mirror', 'booleanBodies', 'transform', 'splitPart', 'draft', 'moveFace'])(
    'shadow/enforce + 未支持类型 %s → blocked create-unsupported',
    (featureType) => {
      for (const mode of ['shadow', 'enforce'] as const) {
        const gate = evaluateRpcV2CreateGate({ mode, featureType });
        expect(gate.kind).toBe('blocked');
        if (gate.kind !== 'blocked') return;
        expect(gate.issue).toMatchObject({
          code: 'web-v2/create-unsupported',
          path: 'op.featureType',
        });
      }
    },
  );

  it('缺 featureType → blocked create-unsupported', () => {
    const gate = evaluateRpcV2CreateGate({ mode: 'enforce' });
    expect(gate.kind).toBe('blocked');
    if (gate.kind !== 'blocked') return;
    expect(gate.issue.code).toBe('web-v2/create-unsupported');
  });
});

describe('planRpcV2CreateWrite / planRpcV2CreatePreview', () => {
  const params = {
    sketchId: 'sk-1',
    regions: [0],
    profile: [],
    distance: 12,
  };

  it('enforce：digest 覆盖实际发送载荷；声明仅 paramsVersion/digest（无身份）', () => {
    const plan = planRpcV2CreateWrite({ kind: 'v2-enforce' }, params, 'extrude');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsVersion).toBe(2);
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
    expect(Object.keys(plan.declaration).sort()).toEqual(['paramsDigest', 'paramsVersion']);
  });

  it('enforce：非 canonical params → no-write payload-unsafe', () => {
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { sketchId: 'sk-1', distance: undefined },
      'extrude',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/payload-unsafe');
  });

  it('enforce：extrude 载荷在 mergeScope 之外携带 v2 引用 → ref-kind-unsupported', () => {
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }] },
      'extrude',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/ref-kind-unsupported');
  });

  it('shadow：提交恒为 no-write（web-v2/shadow-no-write）', () => {
    const plan = planRpcV2CreateWrite({ kind: 'v2-shadow' }, params, 'extrude');
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/shadow-no-write');
  });

  it('shadow：预览允许 v2 声明 + 新载荷 digest', () => {
    const plan = planRpcV2CreatePreview({ kind: 'v2-shadow' }, params, 'extrude');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(params));
  });

  it('off：legacy（v1 不携带 digest）', () => {
    expect(planRpcV2CreateWrite({ kind: 'legacy' }, params, 'extrude'))
      .toEqual({ kind: 'legacy', declaration: {} });
  });

  it('blocked：稳定诊断原样透出', () => {
    const gate = evaluateRpcV2CreateGate({ mode: 'enforce', featureType: 'fillet' });
    const plan = planRpcV2CreateWrite(gate, params, 'fillet');
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('web-v2/topology-refs-unsupported');
  });

  // v1.90 C3：loft/sweep 创建载荷经 shared 严格 parser 复验。
  const regionRef = {
    kind: 'region',
    refVersion: 2,
    scope,
    sketchId: `lbid_${'4'.repeat(32)}`,
    regionId: `lbid_${'5'.repeat(32)}`,
    signature: 'sig-1',
    sketchRevision: 3,
    designHash: `sha256:${'c'.repeat(64)}`,
    paramsVersion: 2,
  } as const;
  const regionRef2 = {
    ...regionRef,
    sketchId: `lbid_${'6'.repeat(32)}`,
    regionId: `lbid_${'7'.repeat(32)}`,
  } as const;

  it('enforce：合法 v2 loft sectionRefs → v2 声明（digest 覆盖载荷）', () => {
    const loftParams = {
      sectionRefs: [regionRef, regionRef2],
      bodyType: 'SOLID',
    };
    const plan = planRpcV2CreateWrite({ kind: 'v2-enforce' }, loftParams, 'loft');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(loftParams));
  });

  it('enforce：loft sectionRefs 与 legacy sketchIds 同给 → no-write legacy-overlap', () => {
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { sketchIds: ['sk-1'], sectionRefs: [regionRef, regionRef2], bodyType: 'SOLID' },
      'loft',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('rpc-v2/loft-section-refs-legacy-overlap');
  });

  it('enforce：loft 只有 1 个 sectionRef → no-write（≥2 稳定拒绝）', () => {
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      { sectionRefs: [regionRef], bodyType: 'SOLID' },
      'loft',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('rpc-v2/invalid-envelope');
    expect(plan.issue.path).toBe('params.sectionRefs');
  });

  it('enforce：合法 v2 sweep 混合代际 refs → v2 声明', () => {
    const sweepParams = {
      profileSketchId: 'sk-1',
      pathSketchId: 'sk-2',
      bodyType: 'SOLID',
      profileRegionRefs: [regionRef],
      pathRefV2: {
        sketchId: `lbid_${'8'.repeat(32)}`,
        entityId: `lbid_${'9'.repeat(32)}`,
      },
    };
    const plan = planRpcV2CreateWrite({ kind: 'v2-enforce' }, sweepParams, 'sweep');
    expect(plan.kind).toBe('v2');
    if (plan.kind !== 'v2') return;
    expect(plan.declaration.paramsDigest).toBe(computeParamsDigest(sweepParams));
  });

  it('enforce：sweep profileRegionRefs 2 项 → no-write（恰 1 稳定拒绝）', () => {
    const sameSketchRegion = {
      ...regionRef,
      regionId: `lbid_${'7'.repeat(32)}`,
    } as const;
    const plan = planRpcV2CreateWrite(
      { kind: 'v2-enforce' },
      {
        profileSketchId: 'sk-1',
        pathSketchId: 'sk-2',
        bodyType: 'SOLID',
        profileRegionRefs: [regionRef, sameSketchRegion],
      },
      'sweep',
    );
    expect(plan.kind).toBe('no-write');
    if (plan.kind !== 'no-write') return;
    expect(plan.issue.code).toBe('rpc-v2/invalid-envelope');
    expect(plan.issue.path).toBe('params.profileRegionRefs');
  });
});

describe('central guard：创建写路径', () => {
  const extrudeParams = { sketchId: 'sk-1', regions: [0], profile: [], distance: 12 };
  const safeCreate = {
    kind: 'insertFeature',
    featureType: 'extrude',
    params: extrudeParams,
    paramsVersion: 2,
    paramsDigest: computeParamsDigest(extrudeParams),
  } as FeatureOp;

  const legacyCreate = {
    kind: 'insertFeature',
    featureType: 'extrude',
    params: extrudeParams,
  } as FeatureOp;

  it('off：legacy 创建放行（v1 不变）', () => {
    expect(guardRpcV2WriteOp(legacyCreate, 'off')).toBeUndefined();
  });

  it('off：带 v2 声明的创建拒收 web-v2/write-mode-off', () => {
    expect(guardRpcV2WriteOp(safeCreate, 'off')?.code).toBe('web-v2/write-mode-off');
  });

  it('shadow：安全类型创建也零派发（web-v2/shadow-no-write）', () => {
    expect(guardRpcV2WriteOp(safeCreate, 'shadow')?.code).toBe('web-v2/shadow-no-write');
  });

  it('enforce：安全类型 + 正确 digest 放行', () => {
    expect(guardRpcV2WriteOp(safeCreate, 'enforce')).toBeUndefined();
  });

  it('enforce：安全类型缺 v2 声明 → payload-unsafe（fail-closed）', () => {
    expect(guardRpcV2WriteOp(legacyCreate, 'enforce')?.code).toBe('web-v2/payload-unsafe');
  });

  it('enforce：digest 与载荷不一致 → payload-unsafe', () => {
    const tampered = {
      ...safeCreate,
      params: { ...extrudeParams, distance: 99 },
    } as FeatureOp;
    expect(guardRpcV2WriteOp(tampered, 'enforce')?.code).toBe('web-v2/payload-unsafe');
  });

  it('enforce：fillet 创建（legacy-only edges 无 bodyKey）→ body-key-missing', () => {
    const fillet = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: { radius: 2, edges: [{ edge: { nodeId: 1, entityId: 2 } }] },
    } as FeatureOp;
    expect(guardRpcV2WriteOp(fillet, 'enforce')?.code).toBe('web-v2/body-key-missing');
  });

  it('enforce：未支持类型创建 → create-unsupported', () => {
    const cPlane = {
      kind: 'insertFeature',
      featureType: 'cPlane',
      params: { reference: 'front' },
    } as FeatureOp;
    expect(guardRpcV2WriteOp(cPlane, 'enforce')?.code).toBe('web-v2/create-unsupported');
  });
});

describe('central guard：off/shadow 在 RPC 前拒收 v2 写', () => {
  const v2Update = {
    kind: 'updateParams',
    featureId: 'f1',
    params: { radius: 2, edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }] },
    paramsVersion: 2,
    paramsDigest: computeParamsDigest({
      radius: 2,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
    }),
  } as FeatureOp;

  const legacyUpdate = {
    kind: 'updateParams',
    featureId: 'f1',
    params: { radius: 2 },
  } as FeatureOp;

  it('v2 标记/声明识别', () => {
    expect(featureOpHasRpcV2Write(v2Update)).toBe(true);
    expect(featureOpHasRpcV2Write(legacyUpdate)).toBe(false);
    expect(hasRpcV2WriteMarkers({ mergeScope: [{ bodyKey: 'b', bodyId }] })).toBe(true);
    expect(hasRpcV2WriteMarkers({ mergeScope: [{ bodyKey: 'b' }] })).toBe(false);
    expect(hasRpcV2WriteMarkers({ faceRefsV2: [faceRefV2] })).toBe(true);
    expect(hasRpcV2WriteMarkers({ endFaceRefV2: faceRefV2 })).toBe(true);
  });

  it('off：v2 写 → web-v2/write-mode-off（零 RPC 由调用方保证）', () => {
    expect(guardRpcV2WriteOp(v2Update, 'off')?.code).toBe('web-v2/write-mode-off');
  });

  it('shadow：v2 写 → web-v2/shadow-no-write（绝不派发）', () => {
    expect(guardRpcV2WriteOp(v2Update, 'shadow')?.code).toBe('web-v2/shadow-no-write');
  });

  it('enforce：v2 写放行（后端 flag 仍须 enforce）', () => {
    expect(guardRpcV2WriteOp(v2Update, 'enforce')).toBeUndefined();
  });

  it('legacy 写在所有模式放行', () => {
    for (const mode of ['off', 'shadow', 'enforce'] as const)
      expect(guardRpcV2WriteOp(legacyUpdate, mode)).toBeUndefined();
  });

  it('预览：off 拒收 v2；shadow/enforce 允许影子求值', () => {
    expect(guardRpcV2PreviewOp(v2Update, 'off')?.code).toBe('web-v2/write-mode-off');
    expect(guardRpcV2PreviewOp(v2Update, 'shadow')).toBeUndefined();
    expect(guardRpcV2PreviewOp(v2Update, 'enforce')).toBeUndefined();
    expect(guardRpcV2PreviewOp(legacyUpdate, 'off')).toBeUndefined();
  });
});
