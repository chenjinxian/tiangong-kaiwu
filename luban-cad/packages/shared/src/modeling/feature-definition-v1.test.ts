/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-03 FeatureDefinition / OpDefinition projection tests (internal, not wired).
 *
 * Pure unit/contract tests: no RPC, backend, BIS, iModel, kernel, clock,
 * randomness or network. The checked-in generated artifact is read with
 * `node:fs` (same precedent as `feature-manifest-runtime.test.ts` and
 * `feature-params-schema.test.ts`), so this file is intentionally not listed in
 * `tsconfig.test.json`; the module itself is typechecked by the shared build.
 *
 * Coverage:
 * - 21/21 checked-in entries project into FeatureDefinition + OpDefinition
 *   with exact inputs/outputs/ports/structural keys/capability/toolSpec mapping.
 * - Legacy `main` is projected for the single-output entries; single-output
 *   role `main`, multi-output role derivation and duplicate/main rejections.
 * - Missing/empty inputs, outputs and structural keys; orphan params
 *   references; duplicate ports/structural keys; envelope keys; invalid
 *   kind/cardinality; capability/toolSpec mismatch; destructive/HITL; type
 *   set orphan/missing/duplicate; malformed options and inputs fail closed.
 * - The S5-01 runtime parser is reused for entry-level unknown fields and the
 *   other manifest rules (asserted, not reimplemented).
 * - Deterministic ordering, no input mutation, no retained references, and no
 *   barrel/package-root export.
 *
 * No product wiring, manifest freeze, enforce enablement, Onshape 1:1, Gate,
 * Stage or release is claimed by these tests.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FEATURE_DEFINITION_OP_KIND,
  FEATURE_DEFINITION_PORT_ROLES,
  FEATURE_DEFINITION_V1_SCHEMA_VERSION,
  FeatureDefinitionError,
  projectFeatureDefinitionsV1,
  projectFeatureDefinitionV1,
  projectOpDefinitionV1,
} from './feature-definition-v1.js';
import {
  parseFeatureManifestArtifact,
  validateFeatureManifestArtifact,
} from './feature-manifest-runtime.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证 modeling 子入口不暴露该内部模块
import * as modelingEntry from './index.js';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包根不暴露该内部模块
import * as packageRoot from '../index.js';

const GENERATED_ARTIFACT_URL = new URL(
  '../generated/feature-manifest.json',
  import.meta.url,
);

/** The 21 executable FeatureTypes in the checked-in artifact. */
const EXPECTED_TYPES = [
  'booleanAdd',
  'booleanBodies',
  'booleanSubtract',
  'cPlane',
  'chamfer',
  'draft',
  'extrude',
  'faceExtrude',
  'featureMirror',
  'featurePattern',
  'fillet',
  'hole',
  'loft',
  'mirror',
  'moveFace',
  'pattern',
  'revolve',
  'shell',
  'splitPart',
  'sweep',
  'transform',
] as const;

interface MutableArtifact {
  entries: any[];
  [key: string]: any;
}

function loadArtifact(): MutableArtifact {
  return JSON.parse(
    readFileSync(GENERATED_ARTIFACT_URL, 'utf8'),
  ) as MutableArtifact;
}

function rawEntries(): any[] {
  return loadArtifact().entries;
}

function entryOf(type: string): any {
  const entry = rawEntries().find((candidate) => candidate.type === type);
  if (entry === undefined) throw new Error(`missing fixture entry ${type}`);
  return entry;
}

function parsedEntries(): any[] {
  return parseFeatureManifestArtifact(loadArtifact(), {
    expectedTypes: EXPECTED_TYPES,
  }).set.entries;
}

function entriesWith(type: string, mutate: (entry: any) => void): any[] {
  const entries = rawEntries();
  const entry = entries.find((candidate) => candidate.type === type);
  if (entry === undefined) throw new Error(`missing fixture entry ${type}`);
  mutate(entry);
  return entries;
}

function codes(result: ReturnType<typeof projectFeatureDefinitionsV1>): string[] {
  return result.diagnostics.map((diagnostic) => diagnostic.code);
}

function mutateArtifact(mutate: (artifact: MutableArtifact) => void): ReturnType<
  typeof validateFeatureManifestArtifact
> {
  const artifact = loadArtifact();
  mutate(artifact);
  return validateFeatureManifestArtifact(artifact, {
    expectedTypes: EXPECTED_TYPES,
  });
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

const PARSED = parsedEntries();
const CANONICAL = projectFeatureDefinitionsV1(PARSED, {
  expectedTypes: EXPECTED_TYPES,
});
const DEFINITION_BY_TYPE = new Map(
  CANONICAL.definitions.map((definition) => [
    definition.featureType,
    definition,
  ]),
);
const OP_DEFINITION_BY_TYPE = new Map(
  CANONICAL.opDefinitions.map((definition) => [
    definition.featureType,
    definition,
  ]),
);

// =============================================================================
// 21/21 projection
// =============================================================================

describe('S5-03 feature-definition projection: 21/21', () => {
  it('projects all checked-in entries through the S5-01 runtime parser', () => {
    expect(CANONICAL.ok).toBe(true);
    expect(CANONICAL.diagnostics).toEqual([]);
    expect(CANONICAL.definitions).toHaveLength(21);
    expect(CANONICAL.opDefinitions).toHaveLength(21);
    expect(CANONICAL.definitions.map((definition) => definition.featureType)).toEqual(
      [...EXPECTED_TYPES].sort(),
    );
    expect(
      CANONICAL.opDefinitions.map((definition) => definition.featureType),
    ).toEqual([...EXPECTED_TYPES].sort());
    expect(new Set(CANONICAL.definitions.map((d) => d.featureType)).size).toBe(21);
    expect(new Set(CANONICAL.opDefinitions.map((d) => d.featureType)).size).toBe(21);
    expect(FEATURE_DEFINITION_PORT_ROLES).toEqual(['main', 'additional']);
    expect(FEATURE_DEFINITION_OP_KIND).toBe('insertFeature');
    expect(FEATURE_DEFINITION_V1_SCHEMA_VERSION).toBe('feature-definition/1');
  });

  it.each(EXPECTED_TYPES)('maps %s exactly to its manifest entry', (type) => {
    const entry = PARSED.find((candidate) => candidate.type === type);
    const definition = DEFINITION_BY_TYPE.get(type);
    const opDefinition = OP_DEFINITION_BY_TYPE.get(type);
    expect(entry).toBeDefined();
    expect(definition).toBeDefined();
    expect(opDefinition).toBeDefined();
    if (entry === undefined || definition === undefined || opDefinition === undefined) {
      return;
    }

    // Definition header.
    expect(definition.schemaVersion).toBe(FEATURE_DEFINITION_V1_SCHEMA_VERSION);
    expect(definition.featureType).toBe(entry.type);
    expect(definition.paramsVersion).toBe(entry.paramVersion);
    expect(definition.paramsSchemaId).toBe(entry.paramsSchema.$id);
    expect(definition.evaluatorKey).toBe(entry.evaluatorKey);
    expect(definition.risk).toBe(entry.risk);
    expect(definition.hitl).toBe(entry.hitl);
    expect(definition.capability).toEqual({
      key: entry.capability.key,
      ...(entry.capability.featureFlag === undefined
        ? {}
        : { featureFlag: entry.capability.featureFlag }),
    });
    expect(definition.toolSpec.commandId).toBe(entry.toolSpec.commandId);
    expect(definition.toolSpec.toolId).toBe(entry.toolSpec.toolId);
    expect(definition.opIdShape).toEqual({
      opKind: 'insertFeature',
      featureType: type,
      shape: `insertFeature:${type}`,
    });
    expect(Object.keys(definition).sort()).toEqual(
      [
        'capability',
        'evaluatorKey',
        'featureType',
        'hitl',
        'inputs',
        'legacyMainPort',
        'opIdShape',
        'outputs',
        'paramsSchemaId',
        'paramsVersion',
        'risk',
        'schemaVersion',
        'structuralKeys',
        'toolSpec',
      ].sort(),
    );

    // Inputs bind to paramsSchema.properties in manifest order.
    expect(definition.inputs).toEqual(
      entry.inputs.map((input: any) => ({
        paramKey: input.paramKey,
        bindingKind: input.source,
        required: input.required,
        role: input.role,
        type: input.type,
        multiplicity: input.multiplicity,
      })),
    );
    for (const input of definition.inputs) {
      expect(Object.keys(input).sort()).toEqual(
        ['bindingKind', 'multiplicity', 'paramKey', 'required', 'role', 'type'].sort(),
      );
      expect(entry.paramsSchema.properties).toHaveProperty(input.paramKey);
    }

    // Outputs keep manifest order; every checked-in entry is single-output main.
    expect(definition.outputs).toEqual(
      entry.outputs.map((output: any) => ({ ...output, role: 'main' })),
    );
    expect(definition.outputs).toHaveLength(1);
    expect(definition.outputs[0].role).toBe('main');
    expect(definition.outputs[0].portId).toBe('main');
    expect(definition.legacyMainPort).toBe(true);
    for (const port of definition.outputs) {
      expect(Object.keys(port).sort()).toEqual(
        ['cardinality', 'kind', 'portId', 'role'].sort(),
      );
    }

    // Structural keys keep manifest order and reference existing params.
    expect(definition.structuralKeys).toEqual(
      entry.structuralKeys.map((structural: any) => ({
        key: structural.key,
        kind: structural.kind,
        readOnlyOnEdit: structural.readOnlyOnEdit,
      })),
    );
    for (const structural of definition.structuralKeys) {
      expect(Object.keys(structural).sort()).toEqual(
        ['key', 'kind', 'readOnlyOnEdit'].sort(),
      );
      expect(entry.paramsSchema.properties).toHaveProperty(structural.key);
    }

    // OpDefinition is the 1:1 op-level projection of the same entry.
    expect(Object.keys(opDefinition).sort()).toEqual(
      [
        'featureType',
        'hitl',
        'opIdShape',
        'opKind',
        'paramsSchemaRef',
        'requiredPorts',
        'schemaVersion',
        'structuralKeys',
      ].sort(),
    );
    expect(opDefinition.schemaVersion).toBe(FEATURE_DEFINITION_V1_SCHEMA_VERSION);
    expect(opDefinition.featureType).toBe(type);
    expect(opDefinition.opKind).toBe('insertFeature');
    expect(opDefinition.opIdShape).toEqual(definition.opIdShape);
    expect(opDefinition.paramsSchemaRef.schemaId).toBe(entry.paramsSchema.$id);
    expect(opDefinition.paramsSchemaRef.paramsVersion).toBe(entry.paramVersion);
    expect(opDefinition.paramsSchemaRef.propertyKeys).toEqual(
      Object.keys(entry.paramsSchema.properties).sort(),
    );
    expect(opDefinition.requiredPorts).toEqual(
      entry.outputs.map((output: any) => output.portId),
    );
    expect(opDefinition.structuralKeys).toEqual(
      entry.structuralKeys.map((structural: any) => structural.key),
    );
    expect(opDefinition.hitl).toBe(entry.hitl);

    // Every consumed params key is covered by the op schema reference.
    for (const key of [
      ...definition.inputs.map((input) => input.paramKey),
      ...definition.structuralKeys.map((structural) => structural.key),
    ]) {
      expect(opDefinition.paramsSchemaRef.propertyKeys).toContain(key);
    }
  });

  it('maps every definition to exactly one op definition (1:1)', () => {
    const definitionTypes = CANONICAL.definitions.map((d) => d.featureType);
    const opTypes = CANONICAL.opDefinitions.map((d) => d.featureType);
    expect(opTypes).toEqual(definitionTypes);
    expect(opTypes).toEqual([...new Set(opTypes)]);
    for (const type of definitionTypes) {
      expect(opTypes.filter((candidate) => candidate === type)).toHaveLength(1);
    }
    expect(
      new Set(CANONICAL.opDefinitions.map((d) => d.opIdShape.shape)).size,
    ).toBe(21);
  });

  it('is deterministic and sorted, independent of entry input order', () => {
    const again = projectFeatureDefinitionsV1(parsedEntries(), {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(again).toEqual(CANONICAL);
    const reversed = [...parsedEntries()].reverse();
    const fromReversed = projectFeatureDefinitionsV1(reversed, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(fromReversed.ok).toBe(true);
    expect(fromReversed.definitions).toEqual(CANONICAL.definitions);
    expect(fromReversed.opDefinitions).toEqual(CANONICAL.opDefinitions);
    expect(
      fromReversed.definitions.map((definition) => definition.featureType),
    ).toEqual([...EXPECTED_TYPES].sort());
  });

  it('does not mutate or retain references to the input entries', () => {
    const entries = deepFreeze(parsedEntries());
    const before = JSON.stringify(entries);
    const result = projectFeatureDefinitionsV1(entries, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(entries)).toBe(before);
    for (const [index, definition] of result.definitions.entries()) {
      const entry = entries.find(
        (candidate) => candidate.type === definition.featureType,
      );
      expect(entry).toBeDefined();
      expect(definition.inputs).not.toBe(entry?.inputs);
      expect(definition.outputs).not.toBe(entry?.outputs);
      expect(definition.structuralKeys).not.toBe(entry?.structuralKeys);
      expect(result.opDefinitions[index].featureType).toBe(
        definition.featureType,
      );
    }
  });

  it('projects a single entry through the throwing wrappers', () => {
    const entry = PARSED[0];
    const definition = projectFeatureDefinitionV1(entry);
    const opDefinition = projectOpDefinitionV1(entry);
    expect(definition.featureType).toBe(entry.type);
    expect(opDefinition.featureType).toBe(entry.type);
    expect(definition).toEqual(DEFINITION_BY_TYPE.get(entry.type));
    expect(opDefinition).toEqual(OP_DEFINITION_BY_TYPE.get(entry.type));
  });
});

// =============================================================================
// Ports / legacy main
// =============================================================================

describe('S5-03 feature-definition ports and legacy main', () => {
  it('projects every single output as role main with the legacy main marker', () => {
    for (const definition of CANONICAL.definitions) {
      expect(definition.outputs).toHaveLength(1);
      expect(definition.outputs[0].role).toBe('main');
      expect(definition.outputs[0].portId).toBe('main');
      expect(definition.legacyMainPort).toBe(true);
      expect(
        definition.outputs.filter((port) => port.role === 'main'),
      ).toHaveLength(1);
    }
  });

  it('marks a single non-main port as role main but not legacy main', () => {
    const entries = entriesWith('extrude', (entry) => {
      entry.outputs = [{ portId: 'result', kind: 'body', cardinality: 'one' }];
    });
    const result = projectFeatureDefinitionsV1(entries, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(true);
    const definition = result.definitions.find(
      (candidate) => candidate.featureType === 'extrude',
    );
    expect(definition?.outputs).toEqual([
      { portId: 'result', kind: 'body', cardinality: 'one', role: 'main' },
    ]);
    expect(definition?.legacyMainPort).toBe(false);
    expect(
      result.opDefinitions.find(
        (candidate) => candidate.featureType === 'extrude',
      )?.requiredPorts,
    ).toEqual(['result']);
  });

  it('derives additional roles for multi-output definitions', () => {
    const entries = entriesWith('extrude', (entry) => {
      entry.outputs = [
        { portId: 'a', kind: 'body', cardinality: 'one' },
        { portId: 'b', kind: 'plane', cardinality: 'many' },
        { portId: 'main', kind: 'curve', cardinality: 'one' },
      ];
    });
    const result = projectFeatureDefinitionsV1(entries, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(true);
    const definition = result.definitions.find(
      (candidate) => candidate.featureType === 'extrude',
    );
    expect(definition?.outputs).toEqual([
      { portId: 'a', kind: 'body', cardinality: 'one', role: 'additional' },
      { portId: 'b', kind: 'plane', cardinality: 'many', role: 'additional' },
      { portId: 'main', kind: 'curve', cardinality: 'one', role: 'main' },
    ]);
    expect(definition?.legacyMainPort).toBe(false);
  });

  it('allows multi-output definitions without a main port (S2-02 owns roles)', () => {
    const entries = entriesWith('extrude', (entry) => {
      entry.outputs = [
        { portId: 'a', kind: 'body', cardinality: 'one' },
        { portId: 'b', kind: 'body', cardinality: 'many' },
      ];
    });
    const result = projectFeatureDefinitionsV1(entries, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(true);
    const definition = result.definitions.find(
      (candidate) => candidate.featureType === 'extrude',
    );
    expect(definition?.outputs.map((port) => port.role)).toEqual([
      'additional',
      'additional',
    ]);
    expect(definition?.legacyMainPort).toBe(false);
  });

  it('rejects duplicate main ports as duplicate and multiple-main', () => {
    const entries = entriesWith('extrude', (entry) => {
      entry.outputs = [
        { portId: 'main', kind: 'body', cardinality: 'one' },
        { portId: 'main', kind: 'plane', cardinality: 'one' },
      ];
    });
    const result = projectFeatureDefinitionsV1(entries, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(false);
    expect(result.definitions).toEqual([]);
    expect(result.opDefinitions).toEqual([]);
    expect(codes(result)).toContain('feature-definition/duplicate-port');
    expect(codes(result)).toContain('feature-definition/multiple-main-ports');
  });
});

// =============================================================================
// Strict validation (projection-level)
// =============================================================================

describe('S5-03 feature-definition strict validation', () => {
  it('rejects missing and empty inputs', () => {
    for (const mutate of [
      (entry: any) => {
        delete entry.inputs;
      },
      (entry: any) => {
        entry.inputs = [];
      },
    ]) {
      const result = projectFeatureDefinitionsV1(entriesWith('extrude', mutate), {
        expectedTypes: EXPECTED_TYPES,
      });
      expect(result.ok).toBe(false);
      expect(codes(result)).toContain('feature-definition/missing-field');
      expect(result.definitions).toEqual([]);
      expect(result.opDefinitions).toEqual([]);
    }
  });

  it('rejects missing and empty outputs', () => {
    for (const mutate of [
      (entry: any) => {
        delete entry.outputs;
      },
      (entry: any) => {
        entry.outputs = [];
      },
    ]) {
      const result = projectFeatureDefinitionsV1(entriesWith('extrude', mutate), {
        expectedTypes: EXPECTED_TYPES,
      });
      expect(result.ok).toBe(false);
      expect(codes(result)).toContain('feature-definition/missing-field');
    }
  });

  it('rejects missing and empty structural keys', () => {
    for (const mutate of [
      (entry: any) => {
        delete entry.structuralKeys;
      },
      (entry: any) => {
        entry.structuralKeys = [];
      },
    ]) {
      const result = projectFeatureDefinitionsV1(entriesWith('extrude', mutate), {
        expectedTypes: EXPECTED_TYPES,
      });
      expect(result.ok).toBe(false);
      expect(codes(result)).toContain('feature-definition/missing-field');
    }
  });

  it('rejects an input whose paramKey is not a paramsSchema property', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.inputs[0].paramKey = 'notAProperty';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain(
      'feature-definition/params-reference-missing',
    );
    expect(
      result.diagnostics.find(
        (diagnostic) =>
          diagnostic.code === 'feature-definition/params-reference-missing',
      )?.path,
    ).toMatch(/^entries\[\d+\]\.inputs\[0\]\.paramKey$/);
  });

  it('rejects a structural key that is not a paramsSchema property', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.structuralKeys[0].key = 'notAProperty';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain(
      'feature-definition/params-reference-missing',
    );
  });

  it('rejects a duplicate structural key', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.structuralKeys.push({ ...entry.structuralKeys[0] });
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain(
      'feature-definition/duplicate-structural-key',
    );
  });

  it('rejects a FeatureOp envelope key in structural keys', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.paramsSchema.properties.targetBodyId = { type: 'string' };
        entry.structuralKeys.push({
          key: 'targetBodyId',
          kind: 'topology',
          readOnlyOnEdit: true,
        });
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain(
      'feature-definition/envelope-key-in-structural',
    );
  });

  it('rejects an output kind/cardinality outside the manifest whitelist', () => {
    const badKind = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.outputs[0].kind = 'solid';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(badKind.ok).toBe(false);
    expect(codes(badKind)).toContain('feature-definition/invalid-field');
    const badCardinality = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.outputs[0].cardinality = 'two';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(badCardinality.ok).toBe(false);
    expect(codes(badCardinality)).toContain('feature-definition/invalid-field');
  });

  it('rejects capability/toolSpec commandId mismatch', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.capability.key = 'otherCommand';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('feature-definition/capability-mismatch');
  });

  it('rejects destructive risk without preview+confirm HITL', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.risk = 'destructive';
        entry.hitl = 'none';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('feature-definition/invalid-field');
  });

  it('rejects a non-integer paramsVersion', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.paramVersion = 1.5;
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('feature-definition/invalid-field');
  });

  it('rejects malformed entry containers and sparse arrays', () => {
    const notAnEntry = projectFeatureDefinitionsV1([42], {
      expectedTypes: ['42'],
    });
    expect(notAnEntry.ok).toBe(false);
    expect(codes(notAnEntry)).toContain('feature-definition/invalid-field');
    const sparse = new Array(3);
    const sparseResult = projectFeatureDefinitionsV1(sparse, {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(sparseResult.ok).toBe(false);
    expect(codes(sparseResult)).toContain('feature-definition/invalid-input');
  });

  it('rejects empty entry sets', () => {
    const result = projectFeatureDefinitionsV1([], {
      expectedTypes: EXPECTED_TYPES,
    });
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('feature-definition/empty-set');
  });

  it('rejects malformed expectedTypes options', () => {
    for (const options of [
      { expectedTypes: [] },
      { expectedTypes: ['extrude', 'extrude'] },
      { expectedTypes: EXPECTED_TYPES, extra: true },
      'not-an-object',
    ]) {
      const result = projectFeatureDefinitionsV1(parsedEntries(), options);
      expect(result.ok).toBe(false);
      expect(codes(result)).toContain('feature-definition/invalid-input');
    }
  });

  it('fails closed on missing and orphan expected types', () => {
    const missing = projectFeatureDefinitionsV1(
      parsedEntries().filter((entry) => entry.type !== 'extrude'),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(missing.ok).toBe(false);
    expect(codes(missing)).toContain('feature-definition/missing-type');

    const orphan = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.type = 'ghostFeature';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(orphan.ok).toBe(false);
    expect(codes(orphan)).toContain('feature-definition/unknown-type');
    expect(codes(orphan)).toContain('feature-definition/missing-type');
  });

  it('rejects duplicate FeatureTypes across entries', () => {
    const result = projectFeatureDefinitionsV1(
      entriesWith('extrude', (entry) => {
        entry.type = 'fillet';
      }),
      { expectedTypes: EXPECTED_TYPES },
    );
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain('feature-definition/duplicate-type');
    expect(codes(result)).toContain('feature-definition/missing-type');
  });

  it('throws the first structured diagnostic from the single-entry wrappers', () => {
    const entry = entryOf('extrude');
    entry.outputs = [];
    let featureError: unknown;
    try {
      projectFeatureDefinitionV1(entry);
    } catch (error) {
      featureError = error;
    }
    expect(featureError).toBeInstanceOf(FeatureDefinitionError);
    expect((featureError as FeatureDefinitionError).code).toBe(
      'feature-definition/missing-field',
    );
    expect((featureError as FeatureDefinitionError).path).toBe(
      'entry.outputs',
    );
    expect(() => projectOpDefinitionV1(entry)).toThrow(
      FeatureDefinitionError,
    );
  });
});

// =============================================================================
// Reused S5-01 runtime rules (asserted, not reimplemented)
// =============================================================================

describe('S5-03 feature-definition reuses the S5-01 manifest rules', () => {
  it('rejects unknown entry fields in the runtime parser', () => {
    const result = mutateArtifact((artifact) => {
      artifact.entries[0].mysteryField = true;
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'manifest-runtime/unknown-field',
    );
  });

  it('rejects duplicate ports, orphan inputs, missing outputs and capability mismatch', () => {
    const duplicatePort = mutateArtifact((artifact) => {
      artifact.entries[0].outputs.push({ ...artifact.entries[0].outputs[0] });
    });
    expect(duplicatePort.ok).toBe(false);
    expect(
      duplicatePort.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/duplicate-port-id');

    const orphanInput = mutateArtifact((artifact) => {
      artifact.entries[0].inputs[0].paramKey = 'ghostParam';
    });
    expect(orphanInput.ok).toBe(false);
    expect(
      orphanInput.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/params-reference-missing');

    const missingOutputs = mutateArtifact((artifact) => {
      artifact.entries[0].outputs = [];
    });
    expect(missingOutputs.ok).toBe(false);
    expect(
      missingOutputs.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/missing-field');

    const capabilityMismatch = mutateArtifact((artifact) => {
      artifact.entries[0].capability.key = 'otherCommand';
    });
    expect(capabilityMismatch.ok).toBe(false);
    expect(
      capabilityMismatch.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/invalid-field');
  });

  it('rejects duplicate and orphan FeatureTypes in the runtime parser', () => {
    const duplicateType = mutateArtifact((artifact) => {
      artifact.entries[1].type = artifact.entries[0].type;
    });
    expect(duplicateType.ok).toBe(false);
    expect(
      duplicateType.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/duplicate-type');

    const orphanType = mutateArtifact((artifact) => {
      artifact.entries[0].type = 'ghostFeature';
    });
    expect(orphanType.ok).toBe(false);
    expect(
      orphanType.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/unknown-type');
    expect(
      orphanType.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-runtime/missing-type');
  });
});

// =============================================================================
// Internal-only boundary
// =============================================================================

describe('S5-03 feature-definition internal boundary', () => {
  it('is not re-exported from the modeling barrel or the package root', () => {
    for (const entry of [modelingEntry, packageRoot]) {
      const exported = entry as Record<string, unknown>;
      expect(exported.projectFeatureDefinitionV1).toBeUndefined();
      expect(exported.projectOpDefinitionV1).toBeUndefined();
      expect(exported.projectFeatureDefinitionsV1).toBeUndefined();
      expect(exported.FeatureDefinitionError).toBeUndefined();
      expect(exported.FEATURE_DEFINITION_V1_SCHEMA_VERSION).toBeUndefined();
    }
  });
});
