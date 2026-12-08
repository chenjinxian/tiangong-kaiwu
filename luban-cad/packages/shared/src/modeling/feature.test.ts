import { describe, expect, it } from 'vitest';
import {
  FeatureContractError,
  type FeatureDefinition,
  type FeatureInstance,
  type OpDefinition,
  opRegistryKey,
  type OpResult,
  parseEntityProvenance,
  parseFeatureDefinition,
  parseFeatureInstance,
  parseOpDefinition,
  parseOpRegistry,
  parseOpResult,
} from './feature.js';
import {
  QueryContractError,
  type QuerySpec,
  type SelectionInput,
  type SelectionSpec,
} from './query.js';

const scope = {
  documentId: 'doc-1',
  workspaceId: 'workspace-1',
  versionId: 'version-7',
  configContextId: 'config-default',
};

const bodyRef = (id = 'body-1') => ({ kind: 'body' as const, scope, id });

const selectionSpec: SelectionSpec = {
  filters: [{ kind: 'entity', allow: ['face'] }],
  min: 1,
  max: 2,
  mode: 'toggle',
  ordered: false,
};

const selectionQuery: QuerySpec = {
  version: 1,
  nodeId: 'query-1',
  kind: 'literal',
  refs: [{ kind: 'face', scope, bodyId: 'body-1', id: 'face-1' }],
};

const selectionInput: SelectionInput = {
  scope,
  spec: selectionSpec,
  query: selectionQuery,
};

const builtinDefinition = (): FeatureDefinition => ({
  interfaceId: 'PartStudio/extrude',
  version: { paramsVersion: 2, definitionVersion: 5 },
  paramsSchema: { schemaId: 'extrude', schemaVersion: 2, unknownKeys: 'reject' },
  inputSpecs: [
    {
      inputId: 'regions',
      acceptedQuery: {
        entityKinds: ['face'],
        allowLiteral: true,
        allowVariables: false,
        allowUpstreamFeature: true,
        provenance: ['created', 'modified'],
        propagationOperators: ['loop'],
        allowOpLocal: false,
      },
      selection: {
        filterKinds: ['entity', 'region'],
        modes: ['toggle', 'range'],
        min: 1,
        max: 2,
        ordered: false,
        propagationOperators: ['loop'],
      },
      multiplicity: { min: 1, max: 2 },
      ordered: false,
    },
  ],
  outputSpecs: [
    { portId: 'main', kind: 'solid', bodySet: { min: 0, max: 1 }, revision: 'increment-per-evaluation' },
  ],
  evaluator: { evaluatorId: 'evaluator.extrude', evaluatorVersion: '1' },
  migrations: [{ migrationId: 'extrude-v1-v2', fromParamsVersion: 1, toParamsVersion: 2 }],
  conformance: { status: 'not-run' },
  provenance: {
    origin: 'builtin',
    authorRef: { actorId: 'system', actorKind: 'system' },
    trustLevel: 'builtin',
  },
});

const recipeDefinition = (): FeatureDefinition => ({
  ...builtinDefinition(),
  provenance: {
    origin: 'recipe',
    authorRef: { actorId: 'agent-1', actorKind: 'agent' },
    trustLevel: 'verified',
    recipeHash: 'recipe-hash-1',
  },
});

const builtinInstance = (): FeatureInstance => ({
  featureId: 'feature-1',
  interfaceId: 'PartStudio/extrude',
  version: { paramsVersion: 2, definitionVersion: 5 },
  params: { depth: 10, throughAll: false },
  queries: { regions: selectionInput },
  suppressed: false,
  name: 'Extrude 1',
  historyPosition: 3,
});

const opDefinition = (): OpDefinition => ({
  opType: 'extrude',
  opVersion: 1,
  inputs: [
    { name: 'profile', valueKind: 'query', required: true },
    { name: 'depth', valueKind: 'valueWithUnits', required: true },
  ],
  outputKinds: ['solid'],
  failure: { onFailure: 'rollback', partial: 'savepoint-only' },
  kernelCapability: { capabilityId: 'extrude', capabilityVersion: 1, required: true },
  conformance: { status: 'not-run' },
});

const doneResult = (): OpResult => ({
  status: 'done',
  changes: { created: [bodyRef()], modified: [], consumed: [] },
  producedPorts: [{ portId: 'main', outputRevision: 'rev-1' }],
  receipts: [{ receiptId: 'receipt-1', kind: 'kernel' }],
  diagnostics: [],
  partialDisposition: 'none',
  provenance: {
    geometryOpId: 'op-1',
    opType: 'extrude',
    opVersion: 1,
    inputDigest: 'input-digest-1',
    outputDigest: 'output-digest-1',
  },
});

function expectFeatureCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(FeatureContractError);
    expect((error as FeatureContractError).code).toBe(code);
    return;
  }
  throw new Error(`Expected FeatureContractError ${code}, but no error was thrown`);
}

function expectQueryCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(QueryContractError);
    expect((error as QueryContractError).code).toBe(code);
    return;
  }
  throw new Error(`Expected QueryContractError ${code}, but no error was thrown`);
}

describe('FeatureDefinition', () => {
  it('parses capability/constraint inputs, typed ports and version pins', () => {
    const parsed = parseFeatureDefinition(builtinDefinition());
    expect(parsed.version).toEqual({ paramsVersion: 2, definitionVersion: 5 });
    expect(parsed.inputSpecs[0].acceptedQuery.entityKinds).toEqual(['face']);
    expect(parsed.inputSpecs[0]).not.toHaveProperty('query');
    expect(parsed.outputSpecs[0]).toEqual({
      portId: 'main',
      kind: 'solid',
      bodySet: { min: 0, max: 1 },
      revision: 'increment-per-evaluation',
    });
    expect(parsed.provenance.trustLevel).toBe('builtin');
  });

  it('rejects concrete QuerySpec in definitions and input specs', () => {
    expectFeatureCode(() => parseFeatureDefinition({
      ...builtinDefinition(),
      queries: { regions: selectionInput },
    }), 'feature/query-in-definition');

    const definition = builtinDefinition();
    definition.inputSpecs = [{
      ...definition.inputSpecs[0],
      query: selectionQuery,
    } as never];
    expectFeatureCode(() => parseFeatureDefinition(definition), 'feature/query-in-definition');
  });

  it('rejects an active ConfigContext on a definition', () => {
    expectFeatureCode(() => parseFeatureDefinition({
      ...builtinDefinition(),
      configContext: { configId: 'cfg' },
    }), 'feature/invalid-definition');
  });

  it('rejects unknown keys, duplicate ids and invalid ranges', () => {
    expectFeatureCode(() => parseFeatureDefinition({
      ...builtinDefinition(),
      surprise: true,
    }), 'feature/unknown-key');

    const duplicateInput = builtinDefinition();
    duplicateInput.inputSpecs = [duplicateInput.inputSpecs[0], { ...duplicateInput.inputSpecs[0] }];
    expectFeatureCode(() => parseFeatureDefinition(duplicateInput), 'feature/duplicate-input-id');

    const duplicatePort = builtinDefinition();
    duplicatePort.outputSpecs = [duplicatePort.outputSpecs[0], { ...duplicatePort.outputSpecs[0] }];
    expectFeatureCode(() => parseFeatureDefinition(duplicatePort), 'feature/duplicate-port-id');

    const invalidMultiplicity = builtinDefinition();
    invalidMultiplicity.inputSpecs[0].multiplicity = { min: 2, max: 1 };
    expectFeatureCode(() => parseFeatureDefinition(invalidMultiplicity), 'feature/invalid-multiplicity');

    const invalidSelection = builtinDefinition();
    invalidSelection.inputSpecs[0].selection = { ...invalidSelection.inputSpecs[0].selection, min: 3, max: 2 };
    expectFeatureCode(() => parseFeatureDefinition(invalidSelection), 'feature/invalid-selection-constraint');

    const orderedMismatch = builtinDefinition();
    orderedMismatch.inputSpecs[0].selection = { ...orderedMismatch.inputSpecs[0].selection, ordered: true };
    expectFeatureCode(() => parseFeatureDefinition(orderedMismatch), 'feature/invalid-selection-constraint');

    const badSchema = builtinDefinition();
    badSchema.paramsSchema = { ...badSchema.paramsSchema, unknownKeys: 'strip' } as never;
    expectFeatureCode(() => parseFeatureDefinition(badSchema), 'feature/invalid-definition');

    const badMigration = builtinDefinition();
    badMigration.migrations = [{ migrationId: 'm', fromParamsVersion: 2, toParamsVersion: 1 }];
    expectFeatureCode(() => parseFeatureDefinition(badMigration), 'feature/invalid-definition');

    const pasWithoutEvidence = builtinDefinition();
    pasWithoutEvidence.conformance = { status: 'pass' };
    expectFeatureCode(() => parseFeatureDefinition(pasWithoutEvidence), 'feature/invalid-definition');
  });

  it('enforces recipe/agent/external provenance and trust', () => {
    expect(parseFeatureDefinition(recipeDefinition()).provenance.recipeHash).toBe('recipe-hash-1');

    const missingHash = recipeDefinition();
    delete (missingHash.provenance as { recipeHash?: string }).recipeHash;
    expectFeatureCode(() => parseFeatureDefinition(missingHash), 'feature/invalid-recipe-pin');

    const builtinWithHash = builtinDefinition();
    builtinWithHash.provenance = { ...builtinWithHash.provenance, recipeHash: 'unexpected' };
    expectFeatureCode(() => parseFeatureDefinition(builtinWithHash), 'feature/invalid-recipe-pin');

    const recipeAsBuiltinTrust = recipeDefinition();
    recipeAsBuiltinTrust.provenance = { ...recipeAsBuiltinTrust.provenance, trustLevel: 'builtin' };
    expectFeatureCode(() => parseFeatureDefinition(recipeAsBuiltinTrust), 'feature/invalid-definition');

    const revoked = recipeDefinition();
    revoked.provenance = { ...revoked.provenance, trustLevel: 'revoked' };
    expect(parseFeatureDefinition(revoked).provenance.trustLevel).toBe('revoked');
  });
});

describe('FeatureInstance', () => {
  it('parses SelectionInput queries and a pinned version without ConfigContext', () => {
    const parsed = parseFeatureInstance(builtinInstance(), parseFeatureDefinition(builtinDefinition()));
    expect(parsed.version).toEqual({ paramsVersion: 2, definitionVersion: 5 });
    expect(parsed.queries.regions.query.nodeId).toBe('query-1');
    expect(parsed).not.toHaveProperty('configContext');
    expect(parsed).not.toHaveProperty('activeConfig');
  });

  it('rejects persisted active ConfigContext', () => {
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      configContext: { configId: 'cfg-1' },
    }, builtinDefinition()), 'feature/config-context-on-instance');

    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      activeConfig: 'cfg-1',
    }, builtinDefinition()), 'feature/config-context-on-instance');
  });

  it('fails closed on version/interface pin drift', () => {
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      version: { paramsVersion: 2, definitionVersion: 6 },
    }, builtinDefinition()), 'feature/version-pin-mismatch');

    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      interfaceId: 'PartStudio/fillet',
    }, builtinDefinition()), 'feature/version-pin-mismatch');
  });

  it('requires one SelectionInput per defined input and rejects raw QuerySpec', () => {
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: { other: selectionInput as never },
    }, builtinDefinition()), 'feature/unknown-input-query');

    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: {},
    }, builtinDefinition()), 'feature/missing-input-query');

    expect(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: { regions: selectionQuery as never },
    }, builtinDefinition())).toThrow(QueryContractError);
  });

  it('rejects instance selections that weaken definition constraints', () => {
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: {
        regions: {
          ...selectionInput,
          spec: { ...selectionSpec, min: 0 },
        } as never,
      },
    }, builtinDefinition()), 'feature/invalid-selection-constraint');

    // The base definition does not allow ordered selection.
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: {
        regions: {
          ...selectionInput,
          spec: { ...selectionSpec, ordered: true },
        } as never,
      },
    }, builtinDefinition()), 'feature/invalid-selection-constraint');

    // When the definition allows ordered selection, the same instance is valid.
    const orderedDefinition = builtinDefinition();
    orderedDefinition.inputSpecs[0].ordered = true;
    orderedDefinition.inputSpecs[0].selection = { ...orderedDefinition.inputSpecs[0].selection, ordered: true };
    expect(parseFeatureInstance({
      ...builtinInstance(),
      queries: {
        regions: {
          ...selectionInput,
          spec: { ...selectionSpec, ordered: true },
        } as never,
      },
    }, parseFeatureDefinition(orderedDefinition)).queries.regions.spec.ordered).toBe(true);
  });

  it('requires matching recipe pins and rejects untrusted/revoked definitions', () => {
    const recipe = recipeDefinition();
    const instance = {
      ...builtinInstance(),
      recipePin: {
        recipeId: 'recipe-1',
        recipeVersion: 1,
        recipeHash: 'recipe-hash-1',
        registryPins: { 'extrude@1': 'contract-hash-1' },
      },
    };
    expect(parseFeatureInstance(instance, parseFeatureDefinition(recipe)).recipePin?.recipeHash)
      .toBe('recipe-hash-1');

    expectFeatureCode(() => parseFeatureInstance(builtinInstance(), parseFeatureDefinition(recipe)), 'feature/invalid-recipe-pin');

    expectFeatureCode(() => parseFeatureInstance({
      ...instance,
      recipePin: { ...instance.recipePin, recipeHash: 'wrong-hash' },
    }, parseFeatureDefinition(recipe)), 'feature/invalid-recipe-pin');

    const revoked = recipeDefinition();
    revoked.provenance = { ...revoked.provenance, trustLevel: 'revoked' };
    expectFeatureCode(() => parseFeatureInstance(instance, parseFeatureDefinition(revoked)), 'feature/trust-rejected');

    const untrusted = recipeDefinition();
    untrusted.provenance = { ...untrusted.provenance, trustLevel: 'untrusted' };
    expectFeatureCode(() => parseFeatureInstance(instance, parseFeatureDefinition(untrusted)), 'feature/trust-rejected');

    expectFeatureCode(() => parseFeatureInstance(instance, parseFeatureDefinition(builtinDefinition())), 'feature/invalid-recipe-pin');
  });

  it('rejects non-JSON/non-finite parameter values', () => {
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      params: { depth: Number.NaN },
    }, builtinDefinition()), 'feature/invalid-param-value');
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      params: { callback: (() => undefined) as never },
    }, builtinDefinition()), 'feature/invalid-param-value');
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      params: { depth: undefined as never },
    }, builtinDefinition()), 'feature/invalid-param-value');
  });

  it('preserves __proto__/constructor own keys without prototype pollution', () => {
    // JSON.parse creates own data properties even for "__proto__"; a naive
    // `result[key] = ...` copy would silently drop it (invoking the prototype
    // setter) and could pollute this result object.
    const rawParams = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":"ctor-value","prototype":"proto-value","depth":{"__proto__":{"nested":true},"value":2}}',
    ) as Record<string, never>;

    const parsed = parseFeatureInstance({
      ...builtinInstance(),
      params: rawParams,
    }, builtinDefinition());

    for (const key of ['__proto__', 'constructor', 'prototype', 'depth']) {
      expect(Object.prototype.hasOwnProperty.call(parsed.params, key), key).toBe(true);
    }
    const nested = parsed.params.depth as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(nested, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(parsed.params)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.stringify(parsed.params)).toBe(JSON.stringify(rawParams));
  });

  it('preserves prototype-named query input ids and fails closed on their values', () => {
    // A permissive `queries[inputId] = value` copy drops an own "__proto__"
    // key and mutates the result prototype. The contract preserves the own
    // key instead (and the prototype stays Object.prototype).
    const rawPart = JSON.stringify(selectionInput);
    const rawQueries = JSON.parse(
      `{"__proto__":${rawPart},"regions":${rawPart}}`,
    ) as Record<string, SelectionInput>;

    const parsed = parseFeatureInstance({
      ...builtinInstance(),
      queries: rawQueries,
    });

    for (const key of ['__proto__', 'regions']) {
      expect(Object.prototype.hasOwnProperty.call(parsed.queries, key), key).toBe(true);
    }
    expect(Object.getPrototypeOf(parsed.queries)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.stringify(parsed.queries)).toBe(JSON.stringify(rawQueries));

    // The reserved key is data, not an escape hatch: an invalid value still
    // fails through the normal SelectionInput validator.
    expect(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: JSON.parse('{"__proto__":42}') as never,
    })).toThrow(QueryContractError);
  });

  it('preserves prototype-named registry pins without pollution', () => {
    const rawPins = JSON.parse(
      '{"__proto__":"sha256:pin-alpha","extrude@1":"sha256:pin-beta"}',
    ) as Record<string, string>;
    const instance = {
      ...builtinInstance(),
      recipePin: {
        recipeId: 'recipe-1',
        recipeVersion: 1,
        recipeHash: 'recipe-hash-1',
        registryPins: rawPins,
      },
    };

    const parsed = parseFeatureInstance(instance, parseFeatureDefinition(recipeDefinition()));
    const pins = parsed.recipePin?.registryPins;
    if (pins === undefined) throw new Error('expected parsed recipe pins');
    for (const key of ['__proto__', 'extrude@1']) {
      expect(Object.prototype.hasOwnProperty.call(pins, key), key).toBe(true);
    }
    expect(Object.getPrototypeOf(pins)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(pins, '__proto__')?.value).toBe('sha256:pin-alpha');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    expectFeatureCode(() => parseFeatureInstance({
      ...instance,
      recipePin: {
        ...instance.recipePin,
        registryPins: JSON.parse('{"__proto__":42}') as never,
      },
    }, parseFeatureDefinition(recipeDefinition())), 'feature/invalid-recipe-pin');
  });

  it('requires plain JSON params containers and nested plain values', () => {
    class ParamBag {
      public depth = 10;
    }
    const invalidParams: readonly unknown[] = [
      new Date(),
      new Map([['depth', 10]]),
      new ParamBag(),
      { nested: new Date() },
      { nested: [new Map()] },
      { nested: Object.create({ inherited: 1 }) },
    ];
    for (const params of invalidParams) {
      expectFeatureCode(() => parseFeatureInstance({
        ...builtinInstance(),
        params: params as never,
      }, builtinDefinition()), 'feature/invalid-param-value');
    }

    // Sparse arrays are not canonical JSON: a hole must not silently become
    // `null` in a digest or be skipped by Array.prototype.map.
    const sparse: unknown[] = [];
    sparse[1] = 'value';
    expectFeatureCode(() => parseFeatureInstance({
      ...builtinInstance(),
      params: { values: sparse } as never,
    }, builtinDefinition()), 'feature/invalid-param-value');
  });

  it('rejects sparse or non-plain query subtrees instead of projecting holes', () => {
    const sparseRefs: unknown[] = [];
    sparseRefs[1] = selectionQuery.refs[0];
    const sparseRefsQuery = { ...selectionQuery, refs: sparseRefs };

    const sparseFilters: unknown[] = [];
    sparseFilters[1] = selectionSpec.filters[0];
    const sparseFiltersSpec = { ...selectionSpec, filters: sparseFilters };

    const sparsePropagation: unknown[] = [];
    sparsePropagation[1] = { operator: 'loop', domain: 'edge', chain: 'connected' };
    const sparsePropagationSpec = { ...selectionSpec, propagation: sparsePropagation };

    const sparseOperands: unknown[] = [];
    sparseOperands[1] = selectionQuery;
    const sparseUnion = {
      version: 1,
      nodeId: 'query-union',
      kind: 'union',
      operands: sparseOperands,
    };

    for (const value of [
      { ...selectionInput, query: sparseRefsQuery },
      { ...selectionInput, spec: sparseFiltersSpec },
      { ...selectionInput, spec: sparsePropagationSpec },
      { ...selectionInput, query: sparseUnion },
    ]) {
      expectQueryCode(() => parseFeatureInstance({
        ...builtinInstance(),
        queries: { regions: value as never },
      }, builtinDefinition()), 'query/invalid-query');
    }

    // Date/Map/class containers are not canonical JSON; they must not be
    // flattened to `{}` (which would silently widen a predicate) or skipped.
    class QueryBag {
      public depth = 1;
    }
    expectQueryCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: {
        regions: {
          ...selectionInput,
          query: { version: 1, nodeId: 'query-entity', kind: 'entity', entity: 'face', where: new Date() },
        } as never,
      },
    }), 'query/invalid-query');
    expectQueryCode(() => parseFeatureInstance({
      ...builtinInstance(),
      queries: {
        regions: {
          ...selectionInput,
          query: { version: 1, nodeId: 'query-entity', kind: 'entity', entity: 'face', where: new QueryBag() },
        } as never,
      },
    }), 'query/invalid-query');

    for (const queries of [
      new Map([['regions', selectionInput]]),
      new Date(),
      new QueryBag(),
    ]) {
      expectFeatureCode(() => parseFeatureInstance({
        ...builtinInstance(),
        queries: queries as never,
      }, builtinDefinition()), 'feature/invalid-instance');
    }
  });

  it('requires plain dense definition capability and migration arrays', () => {
    const sparseEntityKinds: unknown[] = [];
    sparseEntityKinds[1] = 'face';
    const definitionWithSparseKinds = builtinDefinition();
    (definitionWithSparseKinds.inputSpecs[0].acceptedQuery as unknown as { entityKinds: unknown }).entityKinds =
      sparseEntityKinds;
    expectFeatureCode(
      () => parseFeatureDefinition(definitionWithSparseKinds),
      'feature/invalid-definition',
    );

    const sparseProvenance: unknown[] = [];
    sparseProvenance[1] = 'created';
    const definitionWithSparseProvenance = builtinDefinition();
    (definitionWithSparseProvenance.inputSpecs[0].acceptedQuery as unknown as { provenance: unknown }).provenance =
      sparseProvenance;
    expectFeatureCode(
      () => parseFeatureDefinition(definitionWithSparseProvenance),
      'feature/invalid-definition',
    );

    const sparseMigrations: unknown[] = [];
    sparseMigrations[1] = { migrationId: 'extrude-v1-v2', fromParamsVersion: 1, toParamsVersion: 2 };
    expectFeatureCode(
      () => parseFeatureDefinition({ ...builtinDefinition(), migrations: sparseMigrations }),
      'feature/invalid-definition',
    );

    const definitionWithMapKinds = builtinDefinition();
    (definitionWithMapKinds.inputSpecs[0].acceptedQuery as unknown as { entityKinds: unknown }).entityKinds =
      new Map([['face', true]]);
    expectFeatureCode(
      () => parseFeatureDefinition(definitionWithMapKinds),
      'feature/invalid-definition',
    );
  });

  it('rejects prototype-reserved and numeric-like FeatureInstanceIds', () => {
    for (const featureId of [
      '__proto__',
      'constructor',
      'prototype',
      '42',
      '-1',
      '0x1f',
      '1e3',
      ' ',
      ' feature-1 ',
    ]) {
      expectFeatureCode(() => parseFeatureInstance({
        ...builtinInstance(),
        featureId,
      }, builtinDefinition()), 'feature/invalid-instance');
    }

    for (const featureId of ['feature-1', 'lbid_feature_1', 'FeatureTreeEntry-7']) {
      expect(parseFeatureInstance({
        ...builtinInstance(),
        featureId,
      }, builtinDefinition()).featureId).toBe(featureId);
    }
  });
});

describe('OpDefinition and OpResult', () => {
  it('parses typed op inputs/outputs and registry keys', () => {
    const parsed = parseOpDefinition(opDefinition());
    expect(parsed.inputs.map((input) => input.valueKind)).toEqual(['query', 'valueWithUnits']);
    expect(parsed.outputKinds).toEqual(['solid']);
    expect(opRegistryKey('extrude', 1)).toBe('extrude@1');
    expect(parseOpRegistry([opDefinition(), { ...opDefinition(), opType: 'fillet' }])).toHaveLength(2);
  });

  it('rejects invalid/duplicate op definitions', () => {
    expectFeatureCode(() => parseOpRegistry([opDefinition(), opDefinition()]), 'op/duplicate-op');

    const duplicateInputs = opDefinition();
    duplicateInputs.inputs = [duplicateInputs.inputs[0], { ...duplicateInputs.inputs[0] }];
    expectFeatureCode(() => parseOpDefinition(duplicateInputs), 'op/invalid-definition');

    const emptyOutputs = opDefinition();
    emptyOutputs.outputKinds = [];
    expectFeatureCode(() => parseOpDefinition(emptyOutputs), 'op/invalid-definition');

    const badFailure = opDefinition();
    badFailure.failure = { onFailure: 'ignore' as never, partial: 'allowed' as never };
    expectFeatureCode(() => parseOpDefinition(badFailure), 'op/invalid-definition');

    const badCapability = opDefinition();
    badCapability.kernelCapability = { capabilityId: 'extrude', capabilityVersion: 0, required: true };
    expectFeatureCode(() => parseOpDefinition(badCapability), 'op/invalid-definition');

    expectFeatureCode(() => parseOpDefinition({
      ...opDefinition(),
      extra: true,
    }), 'feature/unknown-key');
  });

  it('keeps created/modified/consumed disjoint and rejects legacy ids in results', () => {
    expect(parseOpResult(doneResult()).status).toBe('done');

    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      changes: { created: [bodyRef()], modified: [bodyRef()], consumed: [] },
    }), 'op/invalid-result');

    expectQueryCode(() => parseOpResult({
      ...doneResult(),
      changes: {
        created: [{ kind: 'body', scope, id: 'body-1', bodyKey: 'ec-instance' } as never],
        modified: [],
        consumed: [],
      },
    }), 'query/invalid-ref');
  });

  it('rejects sparse result arrays instead of silently keeping holes', () => {
    const sparsePorts: unknown[] = [];
    sparsePorts[1] = { portId: 'main', outputRevision: 'rev-1' };
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      producedPorts: sparsePorts,
    }), 'op/invalid-result');

    const sparseReceipts: unknown[] = [];
    sparseReceipts[1] = { receiptId: 'receipt-1', kind: 'kernel' };
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      receipts: sparseReceipts,
    }), 'op/invalid-result');

    const sparseDiagnostics: unknown[] = [];
    sparseDiagnostics[1] = { code: 'op/note' };
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      diagnostics: sparseDiagnostics,
    }), 'op/invalid-result');

    const sparseCreated: unknown[] = [];
    sparseCreated[1] = bodyRef();
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      changes: { created: sparseCreated as never, modified: [], consumed: [] },
    }), 'op/invalid-result');
  });

  it('fails closed on failed results and diagnostic-only partials', () => {
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      status: 'failed',
      changes: { created: [bodyRef()], modified: [], consumed: [] },
    }), 'op/invalid-result');

    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      status: 'failed',
      changes: { created: [], modified: [], consumed: [] },
      producedPorts: [],
      partialDisposition: 'diagnostic-only',
      diagnostics: [{ code: 'op/failed' }],
    }), 'op/invalid-result');

    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      status: 'partial',
      changes: { created: [bodyRef()], modified: [], consumed: [] },
      partialDisposition: 'diagnostic-only',
      diagnostics: [{ code: 'op/partial' }],
    }), 'op/invalid-result');

    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      status: 'partial',
      producedPorts: [],
      partialDisposition: 'none',
    }), 'op/invalid-result');

    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      status: 'partial',
      producedPorts: [],
      partialDisposition: 'diagnostic-only',
      diagnostics: [],
    }), 'op/invalid-result');

    expect(parseOpResult({
      ...doneResult(),
      status: 'partial',
      changes: { created: [], modified: [], consumed: [] },
      producedPorts: [],
      partialDisposition: 'diagnostic-only',
      diagnostics: [{ code: 'op/partial' }],
    }).partialDisposition).toBe('diagnostic-only');

    expect(parseOpResult({
      ...doneResult(),
      status: 'partial',
      partialDisposition: 'savepoint-committed',
      diagnostics: [{ code: 'op/partial' }],
    }).partialDisposition).toBe('savepoint-committed');
  });

  it('validates op provenance', () => {
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      provenance: { geometryOpId: 'op-1', opType: 'extrude', opVersion: 1, inputDigest: '' },
    }), 'op/invalid-provenance');
    expectFeatureCode(() => parseOpResult({
      ...doneResult(),
      provenance: { geometryOpId: 'op-1', opType: 'extrude', opVersion: 0, inputDigest: 'digest' },
    }), 'op/invalid-provenance');
  });
});

describe('EntityProvenance', () => {
  it('parses created/modified/consumed/split/instance provenance with string refs', () => {
    const parsed = parseEntityProvenance({
      ref: bodyRef(),
      createdByOpId: 'op-1',
      modifiedByOpIds: ['op-2', 'op-3'],
      splitSide: 'front',
      instanceName: 'instance-1',
    });
    expect(parsed.ref.kind).toBe('body');
    expect(parsed.modifiedByOpIds).toEqual(['op-2', 'op-3']);
  });

  it('rejects missing op provenance, duplicates and legacy storage ids', () => {
    expectFeatureCode(() => parseEntityProvenance({ ref: bodyRef() }), 'op/invalid-provenance');
    expectFeatureCode(() => parseEntityProvenance({
      ref: bodyRef(),
      modifiedByOpIds: ['op-1', 'op-1'],
    }), 'op/invalid-provenance');
    expectFeatureCode(() => parseEntityProvenance({
      ref: bodyRef(),
      createdByOpId: 'op-1',
      splitSide: 'middle',
    }), 'op/invalid-provenance');
    expectQueryCode(() => parseEntityProvenance({
      ref: { kind: 'body', scope, id: 'body-1', ecInstanceId: 41 },
      createdByOpId: 'op-1',
    }), 'query/invalid-ref');
  });
});
