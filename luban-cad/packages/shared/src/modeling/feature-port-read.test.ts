/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 WP-03 internal feature-port read DTO tests (test-only, not exported).
 *
 * Pure unit/contract tests: no RPC, backend, BIS, iModel, kernel, clock,
 * randomness or I/O. They prove the internal read slice (S5-03
 * `FeatureDefinitionPortV1` -> `FeaturePortReadV1`, manifest/`FeatureOutputPort`
 * vocabulary -> canonical `BodyKind`/cardinality, S2 `HistoryPortV1` -> read
 * projection, single/multi-output `main` rules, duplicate/owner/revision
 * domain failures, output-wrapper validity) and never claim product wiring,
 * multi-output execution, RC data, Onshape 1:1, Gate/Stage progress or a
 * release. These tests are not product evidence and do not change any default.
 */

import { describe, expect, it } from 'vitest';
import {
  OUTPUT_REF_KINDS,
  type OutputRef,
} from './history-contract.js';
import { HISTORY_PORT_ROLES } from './history-schema.js';
import type { FeatureInstanceId } from './identity.js';
import { type OutputRevision, parseOutputRevision } from './output-revision.js';
import type { UnpinnedRefScope } from './unpinned-identity.js';
import {
  assertNonDecreasingOutputRevisionV1,
  bodyKindFromFeaturePortOutputKindV1,
  canonicalBodyKindV1,
  cardinalityFromBodySetSpecV1,
  cardinalityFromFeaturePortCardinalityV1,
  FEATURE_PORT_READ_SCHEMA_VERSION,
  FeaturePortReadError,
  featurePortReadFromDefinitionPortV1,
  featurePortReadFromHistoryPortV1,
  featurePortReadsFromDefinitionPortsV1,
  featurePortShapeFromFeatureOutputPortV1,
  parseFeaturePortOutputReadV1,
  parseFeaturePortReadListV1,
  parseFeaturePortReadRevisionV1,
  parseFeaturePortReadV1,
  validateFeaturePortOutputReadV1,
  validateFeaturePortReadListV1,
  validateFeaturePortReadV1,
} from './feature-port-read.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证 modeling 子入口不暴露该内部模块
import * as modelingEntry from './index.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包根不暴露该内部模块
import * as packageRoot from '../index.js';

// =============================================================================
// Fixtures
// =============================================================================

const fid = (value: string): FeatureInstanceId => value as FeatureInstanceId;
const rev = (value: number): OutputRevision => parseOutputRevision(value);

function scope(): UnpinnedRefScope {
  return { documentRef: { documentToken: 'doc-token-1' as never } };
}

function outputRef(overrides: Partial<OutputRef> = {}): OutputRef {
  return {
    scope: scope(),
    featureId: fid('lbid_feature_instance_1'),
    portId: 'body',
    outputRevision: rev(3),
    kind: 'solid',
    ...overrides,
  };
}

const OWNER = {
  featureId: 'lbid_feature_instance_1',
  featureIdKind: 'featureInstanceId' as const,
};

function definitionPort(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    portId: 'body',
    kind: 'body',
    cardinality: 'one',
    role: 'main',
    ...overrides,
  };
}

function historyPort(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    featureId: 'lbid_feature_instance_1',
    featureIdKind: 'featureInstanceId',
    portId: 'body',
    revision: rev(3),
    kind: 'solid',
    cardinality: { min: 1, max: 1 },
    role: 'main',
    ...overrides,
  };
}

function outputRead(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    portId: 'body',
    output: outputRef(),
    validity: 'valid',
    ...overrides,
  };
}

function expectCode(run: () => unknown, code: string): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(FeaturePortReadError);
    expect((error as FeaturePortReadError).code).toBe(code);
    return;
  }
  throw new Error(`Expected FeaturePortReadError ${code}, but no error was thrown`);
}

function definitionReadOptions(
  revision: unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { owner: OWNER, revision, ...extra };
}

function definitionListOptions(
  revisionForPort: (portId: string) => unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { owner: OWNER, revisionForPort, ...extra };
}

// =============================================================================
// S5-03 FeatureDefinitionPortV1 -> FeaturePortReadV1
// =============================================================================

describe('S5-03 FeatureDefinitionPortV1 -> FeaturePortReadV1', () => {
  it('maps a single body/one/main definition port to the canonical read port', () => {
    const read = featurePortReadFromDefinitionPortV1(
      definitionPort(),
      definitionReadOptions(4) as never,
    );
    expect(read).toEqual({
      featureId: 'lbid_feature_instance_1',
      featureIdKind: 'featureInstanceId',
      portId: 'body',
      revision: 4,
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    });
  });

  it('maps a complete multi-output definition with per-port revisions', () => {
    const reads = featurePortReadsFromDefinitionPortsV1(
      [
        definitionPort({ portId: 'body', kind: 'body', cardinality: 'one', role: 'main' }),
        definitionPort({ portId: 'sheet', kind: 'sheet', cardinality: 'many', role: 'additional' }),
      ],
      definitionListOptions((portId) => (portId === 'body' ? 5 : 9)) as never,
    );
    expect(reads).toEqual([
      {
        featureId: 'lbid_feature_instance_1',
        featureIdKind: 'featureInstanceId',
        portId: 'body',
        revision: 5,
        kind: 'solid',
        cardinality: { min: 1, max: 1 },
        role: 'main',
      },
      {
        featureId: 'lbid_feature_instance_1',
        featureIdKind: 'featureInstanceId',
        portId: 'sheet',
        revision: 9,
        kind: 'sheet',
        cardinality: { min: 1, max: null },
        role: 'additional',
      },
    ]);
  });

  it('allows multi-output zero main and one main', () => {
    const zeroMain = featurePortReadsFromDefinitionPortsV1(
      [
        definitionPort({ portId: 'sideA', role: 'additional' }),
        definitionPort({ portId: 'sideB', kind: 'sheet', role: 'additional' }),
      ],
      definitionListOptions(() => 2) as never,
    );
    expect(zeroMain.map((port) => port.role)).toEqual(['additional', 'additional']);

    const oneMain = featurePortReadsFromDefinitionPortsV1(
      [
        definitionPort({ portId: 'body', role: 'main' }),
        definitionPort({ portId: 'side', kind: 'sheet', role: 'additional' }),
      ],
      definitionListOptions(() => 2) as never,
    );
    expect(oneMain.map((port) => port.role)).toEqual(['main', 'additional']);
  });

  it('requires an explicit canonical kind for the ambiguous logical curve', () => {
    expect(
      bodyKindFromFeaturePortOutputKindV1('curve', { curveBodyKind: 'wire' }),
    ).toBe('wire');
    expect(
      bodyKindFromFeaturePortOutputKindV1('curve', { curveBodyKind: 'curve' }),
    ).toBe('curve');
    expectCode(
      () => bodyKindFromFeaturePortOutputKindV1('curve'),
      'feature-port-read/ambiguous-curve-kind',
    );
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort({ kind: 'curve' }),
          definitionReadOptions(1) as never,
        ),
      'feature-port-read/ambiguous-curve-kind',
    );
    expect(
      featurePortReadFromDefinitionPortV1(
        definitionPort({ kind: 'curve' }),
        definitionReadOptions(1, { curveBodyKind: 'wire' }) as never,
      ).kind,
    ).toBe('wire');
  });

  it('rejects duplicate port ids on one definition', () => {
    expectCode(
      () =>
        featurePortReadsFromDefinitionPortsV1(
          [definitionPort(), definitionPort()],
          definitionListOptions(() => 1) as never,
        ),
      'feature-definition/duplicate-port',
    );
  });

  it('rejects a single output that is not main', () => {
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort({ role: 'additional' }),
          definitionReadOptions(1) as never,
        ),
      'history-schema/single-output-requires-main',
    );
  });

  it('rejects multiple main ports from a definition', () => {
    expectCode(
      () =>
        featurePortReadsFromDefinitionPortsV1(
          [
            definitionPort({ portId: 'first', role: 'main' }),
            definitionPort({ portId: 'second', role: 'main' }),
          ],
          definitionListOptions(() => 1) as never,
        ),
      'feature-definition/multiple-main-ports',
    );
  });

  it('rejects the reserved main port id with a non-main role', () => {
    expectCode(
      () =>
        featurePortReadsFromDefinitionPortsV1(
          [definitionPort({ portId: 'main', role: 'additional' })],
          definitionListOptions(() => 1) as never,
        ),
      'history-schema/port-role-conflict',
    );
  });

  it('fails definition-level unknown kinds/cardinalities at the S5-03 field gate', () => {
    // S5-03 is the definition authority: values outside the manifest
    // vocabulary fail as invalid definition fields, never as a guessed kind.
    for (const overrides of [
      { kind: 'solid' },
      { kind: 'point' },
      { cardinality: 'exactlyOne' },
    ]) {
      expectCode(
        () =>
          featurePortReadFromDefinitionPortV1(
            definitionPort(overrides),
            definitionReadOptions(1) as never,
          ),
        'feature-definition/invalid-field',
      );
    }
  });

  it('rejects positional, reserved and malformed port ids', () => {
    for (const portId of ['42', '__proto__', 'constructor', 'has space']) {
      expectCode(
        () =>
          featurePortReadFromDefinitionPortV1(
            definitionPort({ portId }),
            definitionReadOptions(1) as never,
          ),
        'history-schema/invalid-port-id',
      );
    }
  });

  it('rejects a legacyStableId owner for definition-derived ports', () => {
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort(),
          {
            owner: { featureId: 'legacy-feature-1', featureIdKind: 'legacyStableId' },
            revision: 1,
          } as never,
        ),
      'history-schema/port-owner-mismatch',
    );
  });

  it('rejects non-positive-integer revisions', () => {
    for (const revision of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648]) {
      expectCode(
        () =>
          featurePortReadFromDefinitionPortV1(
            definitionPort(),
            definitionReadOptions(revision) as never,
          ),
        'output/invalid-revision',
      );
    }
  });

  it('rejects reference-executor string revisions instead of coercing them', () => {
    for (const revision of [
      'lbid_feature_instance_1:body:rev3',
      'lbid_feature_instance_1:body:ca:abcdef',
      'lbid_feature_instance_1:body:v1.p2',
    ]) {
      expectCode(
        () =>
          featurePortReadFromDefinitionPortV1(
            definitionPort(),
            definitionReadOptions(revision) as never,
          ),
        'feature-port-read/string-revision-rejected',
      );
    }
  });

  it('rejects unknown definition-port keys and malformed options', () => {
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort({ extra: true }),
          definitionReadOptions(1) as never,
        ),
      'feature-definition/invalid-field',
    );
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort(),
          definitionReadOptions(1, { extra: true }) as never,
        ),
      'feature-port-read/invalid-options',
    );
    expectCode(
      () =>
        featurePortReadFromDefinitionPortV1(
          definitionPort(),
          { owner: OWNER } as never,
        ),
      'feature-port-read/invalid-options',
    );
    expectCode(
      () =>
        featurePortReadsFromDefinitionPortsV1(
          [definitionPort()],
          { owner: OWNER } as never,
        ),
      'feature-port-read/invalid-options',
    );
  });

  it('does not mutate the input definition ports', () => {
    const ports = [
      definitionPort(),
      definitionPort({ portId: 'sheet', kind: 'sheet', cardinality: 'many', role: 'additional' }),
    ];
    const snapshot = JSON.stringify(ports);
    const options = definitionListOptions((portId) => (portId === 'body' ? 3 : 4));
    const first = featurePortReadsFromDefinitionPortsV1(ports, options as never);
    const second = featurePortReadsFromDefinitionPortsV1(ports, options as never);
    expect(JSON.stringify(ports)).toBe(snapshot);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first[0]).not.toBe(second[0]);
  });

  it('accepts deeply frozen inputs', () => {
    const ports = Object.freeze([Object.freeze(definitionPort())]);
    expect(() =>
      featurePortReadsFromDefinitionPortsV1(
        ports,
        definitionListOptions(() => 1) as never,
      )).not.toThrow();
  });
});

// =============================================================================
// Manifest / FeatureOutputPort vocabulary
// =============================================================================

describe('manifest / FeatureOutputPort vocabulary mapping', () => {
  it('maps body/sheet/plane to solid/sheet/plane', () => {
    expect(bodyKindFromFeaturePortOutputKindV1('body')).toBe('solid');
    expect(bodyKindFromFeaturePortOutputKindV1('sheet')).toBe('sheet');
    expect(bodyKindFromFeaturePortOutputKindV1('plane')).toBe('plane');
  });

  it('fails closed on non-manifest or unknown kinds', () => {
    for (const kind of ['solid', 'wire', 'point', 'mateConnector', 'composite', '', 42, null]) {
      expectCode(
        () => bodyKindFromFeaturePortOutputKindV1(kind),
        'feature-port-read/unknown-output-kind',
      );
    }
  });

  it('maps one/many cardinality to the canonical read forms', () => {
    expect(cardinalityFromFeaturePortCardinalityV1('one')).toEqual({ min: 1, max: 1 });
    expect(cardinalityFromFeaturePortCardinalityV1('many')).toEqual({ min: 1, max: null });
    expectCode(
      () => cardinalityFromFeaturePortCardinalityV1('exactlyOne'),
      'feature-port-read/unknown-cardinality',
    );
    expectCode(
      () => cardinalityFromFeaturePortCardinalityV1({ min: 1, max: 1 }),
      'feature-port-read/unknown-cardinality',
    );
  });

  it('validates an already-canonical BodyKind without remapping it', () => {
    for (const kind of OUTPUT_REF_KINDS) {
      expect(canonicalBodyKindV1(kind)).toBe(kind);
    }
    expectCode(() => canonicalBodyKindV1('body'), 'feature-port-read/unknown-output-kind');
  });

  it('maps FeatureOutputPort bodySet {1,1}/{1,null} and rejects other ranges', () => {
    expect(cardinalityFromBodySetSpecV1({ min: 1, max: 1 })).toEqual({ min: 1, max: 1 });
    expect(cardinalityFromBodySetSpecV1({ min: 1, max: null })).toEqual({ min: 1, max: null });
    for (const bodySet of [
      { min: 0, max: 1 },
      { min: 0, max: null },
      { min: 1, max: 2 },
      { min: 2, max: null },
      { min: 2, max: 3 },
    ]) {
      expectCode(
        () => cardinalityFromBodySetSpecV1(bodySet),
        'feature-port-read/unmapped-body-set',
      );
    }
    expectCode(
      () => cardinalityFromBodySetSpecV1({ min: 3, max: 2 }),
      'history-schema/invalid-cardinality',
    );
    expectCode(
      () => cardinalityFromBodySetSpecV1({ min: 1, max: 1, extra: true }),
      'history-schema/invalid-cardinality',
    );
  });

  it('projects a FeatureOutputPort to canonical kind/cardinality', () => {
    expect(
      featurePortShapeFromFeatureOutputPortV1({
        portId: 'body',
        kind: 'solid',
        bodySet: { min: 1, max: 1 },
        revision: 'increment-per-evaluation',
      }),
    ).toEqual({ portId: 'body', kind: 'solid', cardinality: { min: 1, max: 1 } });

    expect(
      featurePortShapeFromFeatureOutputPortV1({
        portId: 'edges',
        kind: 'wire',
        bodySet: { min: 1, max: null },
        revision: 'stable-per-version',
      }),
    ).toEqual({ portId: 'edges', kind: 'wire', cardinality: { min: 1, max: null } });
  });

  it('rejects malformed FeatureOutputPort definition shapes', () => {
    const valid = {
      portId: 'body',
      kind: 'solid',
      bodySet: { min: 1, max: 1 },
      revision: 'increment-per-evaluation',
    };
    expectCode(
      () => featurePortShapeFromFeatureOutputPortV1({ ...valid, extra: true }),
      'history-schema/invalid-port',
    );
    expectCode(
      () => featurePortShapeFromFeatureOutputPortV1({ ...valid, portId: '42' }),
      'history-schema/invalid-port-id',
    );
    expectCode(
      () => featurePortShapeFromFeatureOutputPortV1({ ...valid, kind: 'body' }),
      'feature-port-read/unknown-output-kind',
    );
    expectCode(
      () => featurePortShapeFromFeatureOutputPortV1({ ...valid, revision: 'per-eval' }),
      'history-schema/invalid-port',
    );
  });
});

// =============================================================================
// S2 HistoryPortV1 -> FeaturePortReadV1
// =============================================================================

describe('S2 HistoryPortV1 -> FeaturePortReadV1', () => {
  it('projects a canonical single-main port without re-deriving fields', () => {
    const read = featurePortReadFromHistoryPortV1(historyPort());
    expect(read).toEqual({
      featureId: 'lbid_feature_instance_1',
      featureIdKind: 'featureInstanceId',
      portId: 'body',
      revision: 3,
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    });
  });

  it('allows multi-output zero main and one main', () => {
    const zeroMain = parseFeaturePortReadListV1([
      historyPort({ portId: 'sideA', role: 'additional' }),
      historyPort({ portId: 'sideB', kind: 'sheet', cardinality: { min: 1, max: null }, role: 'additional' }),
    ]);
    expect(zeroMain.map((port) => port.role)).toEqual(['additional', 'additional']);

    const oneMain = parseFeaturePortReadListV1([
      historyPort({ portId: 'body', role: 'main' }),
      historyPort({ portId: 'side', kind: 'sheet', cardinality: { min: 1, max: null }, role: 'additional' }),
    ]);
    expect(oneMain.map((port) => port.role)).toEqual(['main', 'additional']);
  });

  it('rejects multiple main ports', () => {
    expectCode(
      () =>
        parseFeaturePortReadListV1([
          historyPort({ role: 'main' }),
          historyPort({ portId: 'sheet', role: 'main' }),
        ]),
      'history-schema/multiple-main-ports',
    );
  });

  it('rejects a single non-main port', () => {
    expectCode(
      () => parseFeaturePortReadListV1([historyPort({ role: 'additional' })]),
      'history-schema/single-output-requires-main',
    );
  });

  it('rejects duplicate port ids (single producer per feature/port)', () => {
    expectCode(
      () =>
        parseFeaturePortReadListV1([
          historyPort(),
          historyPort({ role: 'additional' }),
        ]),
      'history-schema/duplicate-port',
    );
  });

  it('rejects a mixed-owner port list', () => {
    expectCode(
      () =>
        parseFeaturePortReadListV1([
          historyPort(),
          historyPort({ featureId: 'lbid_feature_instance_2', portId: 'sheet', role: 'additional' }),
        ]),
      'history-schema/port-owner-mismatch',
    );
  });

  it('allows one consistent legacyStableId owner in a legacy read list', () => {
    const ports = parseFeaturePortReadListV1([
      historyPort({
        featureId: 'legacy-stable-1',
        featureIdKind: 'legacyStableId',
        portId: 'main',
        role: 'main',
      }),
    ]);
    expect(ports[0].featureIdKind).toBe('legacyStableId');
  });

  it('rejects the reserved main port id with a non-main role', () => {
    expectCode(
      () =>
        parseFeaturePortReadListV1([
          historyPort({ portId: 'main', role: 'additional' }),
          historyPort({ portId: 'body', role: 'main' }),
        ]),
      'history-schema/port-role-conflict',
    );
  });

  it('rejects invalid cardinality and revision domains', () => {
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ cardinality: { min: 2, max: 1 } })),
      'history-schema/invalid-cardinality',
    );
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ revision: 0 })),
      'output/invalid-revision',
    );
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ revision: '3' })),
      'output/invalid-revision',
    );
  });

  it('rejects unknown keys, kinds and port ids', () => {
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ extra: true })),
      'history-schema/invalid-port',
    );
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ kind: 'body' })),
      'history-schema/invalid-port',
    );
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ portId: '0' })),
      'history-schema/invalid-port-id',
    );
    expectCode(
      () => parseFeaturePortReadV1(historyPort({ portId: '__proto__' })),
      'history-schema/invalid-port-id',
    );
  });

  it('allows an empty port list (a row without outputs)', () => {
    expect(parseFeaturePortReadListV1([])).toEqual([]);
  });

  it('returns structured validation results without throwing', () => {
    const okList = validateFeaturePortReadListV1([historyPort()]);
    expect(okList.ok).toBe(true);
    expect(okList.code).toBeNull();
    expect(okList.ports).toHaveLength(1);

    const duplicate = validateFeaturePortReadListV1([historyPort(), historyPort()]);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe('history-schema/duplicate-port');
    expect(duplicate.ports).toEqual([]);
    expect(duplicate.diagnostics[0]?.code).toBe('history-schema/duplicate-port');

    const badPort = validateFeaturePortReadV1({ portId: 'body' });
    expect(badPort.ok).toBe(false);
    expect(badPort.code).not.toBeNull();
    expect(badPort.port).toBeUndefined();
  });

  it('does not mutate inputs and returns fresh objects', () => {
    const input = historyPort();
    const snapshot = JSON.stringify(input);
    const first = parseFeaturePortReadV1(input);
    const second = parseFeaturePortReadV1(input);
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });
});

// =============================================================================
// FeaturePortOutputReadV1
// =============================================================================

describe('FeaturePortOutputReadV1 (canonical OutputRef + validity)', () => {
  it('accepts a canonical output wrapper', () => {
    expect(parseFeaturePortOutputReadV1(outputRead())).toEqual({
      portId: 'body',
      output: outputRef(),
      validity: 'valid',
    });
  });

  it('accepts a display-only lastHealthy revision below the current one', () => {
    expect(
      parseFeaturePortOutputReadV1({
        ...outputRead(),
        lastHealthyOutputRevision: rev(2),
      }),
    ).toEqual({
      portId: 'body',
      output: outputRef(),
      validity: 'valid',
      lastHealthyOutputRevision: 2,
    });
  });

  it('rejects a lastHealthy revision that is not below the current revision', () => {
    expectCode(
      () =>
        parseFeaturePortOutputReadV1({
          ...outputRead(),
          lastHealthyOutputRevision: rev(3),
        }),
      'feature-port-read/invalid-output',
    );
  });

  it('rejects portId mismatch, unknown keys and invalid validity', () => {
    expectCode(
      () => parseFeaturePortOutputReadV1(outputRead({ portId: 'other' })),
      'feature-port-read/invalid-output',
    );
    expectCode(
      () => parseFeaturePortOutputReadV1(outputRead({ extra: true })),
      'feature-port-read/invalid-output',
    );
    expectCode(
      () => parseFeaturePortOutputReadV1(outputRead({ validity: 'current' })),
      'feature-port-read/invalid-output',
    );
  });

  it('delegates the canonical OutputRef domain to the canonical parser', () => {
    expectCode(
      () =>
        parseFeaturePortOutputReadV1(
          outputRead({ output: { ...outputRef(), kind: 'body' } }),
        ),
      'output/invalid-kind',
    );
    expectCode(
      () =>
        parseFeaturePortOutputReadV1(
          outputRead({ output: { ...outputRef(), outputRevision: 0 } }),
        ),
      'output/invalid-revision',
    );
    expectCode(
      () =>
        parseFeaturePortOutputReadV1(
          outputRead({ output: { ...outputRef(), outputRevision: '3' } }),
        ),
      'output/invalid-revision',
    );
  });

  it('returns a structured validation result', () => {
    const ok = validateFeaturePortOutputReadV1(outputRead());
    expect(ok.ok).toBe(true);
    expect(ok.output?.portId).toBe('body');

    const bad = validateFeaturePortOutputReadV1(outputRead({ portId: 'other' }));
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('feature-port-read/invalid-output');
    expect(bad.output).toBeUndefined();
  });
});

// =============================================================================
// outputRevision domain / policy
// =============================================================================

describe('outputRevision domain and non-decreasing policy', () => {
  it('accepts canonical positive integers and rejects the rest', () => {
    expect(parseFeaturePortReadRevisionV1(1)).toBe(1);
    expect(parseFeaturePortReadRevisionV1(2_147_483_647)).toBe(2_147_483_647);
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648]) {
      expectCode(
        () => parseFeaturePortReadRevisionV1(value),
        'output/invalid-revision',
      );
    }
  });

  it('rejects every string by default', () => {
    expectCode(
      () => parseFeaturePortReadRevisionV1('3'),
      'feature-port-read/string-revision-rejected',
    );
    expectCode(
      () => parseFeaturePortReadRevisionV1('lbid_feature_instance_1:body:rev3'),
      'feature-port-read/string-revision-rejected',
    );
  });

  it('accepts only the canonical decimal wire form with explicit opt-in', () => {
    expect(
      parseFeaturePortReadRevisionV1('7', { allowCanonicalWireString: true }),
    ).toBe(7);
    for (const value of ['0', '007', '+7', '7.0', '1e3', ' 7', '7 ', 'head']) {
      expectCode(
        () =>
          parseFeaturePortReadRevisionV1(value, { allowCanonicalWireString: true }),
        'output/invalid-revision',
      );
    }
    for (const value of [
      'lbid_feature_instance_1:body:rev3',
      'lbid_feature_instance_1:body:ca:abcdef',
      'lbid_feature_instance_1:body:v1.p2',
    ]) {
      expectCode(
        () =>
          parseFeaturePortReadRevisionV1(value, { allowCanonicalWireString: true }),
        'output/invalid-revision',
      );
    }
  });

  it('enforces non-decreasing only when the policy helper is called', () => {
    expect(() => assertNonDecreasingOutputRevisionV1(3, 3)).not.toThrow();
    expect(() => assertNonDecreasingOutputRevisionV1(3, 4)).not.toThrow();
    expectCode(
      () => assertNonDecreasingOutputRevisionV1(4, 3),
      'feature-port-read/revision-regression',
    );
  });

  it('rejects malformed revision options', () => {
    expectCode(
      () =>
        parseFeaturePortReadRevisionV1(1, { allowCanonicalWireString: 'yes' } as never),
      'feature-port-read/invalid-options',
    );
    expectCode(
      () =>
        parseFeaturePortReadRevisionV1(1, { extra: true } as never),
      'feature-port-read/invalid-options',
    );
  });
});

// =============================================================================
// Internal export boundary / determinism
// =============================================================================

describe('internal module boundary', () => {
  it('exposes a schema version and functions from its own module', () => {
    expect(FEATURE_PORT_READ_SCHEMA_VERSION).toBe('feature-port-read/1');
    expect(typeof parseFeaturePortReadV1).toBe('function');
    expect(typeof featurePortReadsFromDefinitionPortsV1).toBe('function');
  });

  it('is not re-exported from the modeling entry or the package root', () => {
    const modeling = modelingEntry as unknown as Record<string, unknown>;
    const root = packageRoot as unknown as Record<string, unknown>;
    for (const name of [
      'FEATURE_PORT_READ_SCHEMA_VERSION',
      'FeaturePortReadError',
      'parseFeaturePortReadV1',
      'parseFeaturePortReadListV1',
      'parseFeaturePortOutputReadV1',
      'featurePortReadFromDefinitionPortV1',
      'featurePortReadsFromDefinitionPortsV1',
      'featurePortReadFromHistoryPortV1',
    ]) {
      expect(modeling[name]).toBeUndefined();
      expect(root[name]).toBeUndefined();
    }
  });

  it('reports the historical-role vocabulary it reuses', () => {
    expect([...HISTORY_PORT_ROLES]).toEqual(['main', 'additional']);
  });
});
