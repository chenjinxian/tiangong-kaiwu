import { describe, expect, it } from 'vitest';
import {
  type OpDefinition,
  type OpInputFieldSpec,
  opRegistryKey,
} from './feature.js';
import type { QuerySpec } from './query.js';
import {
  compileRecipe,
  computeOpContractHash,
  computeRecipeHash,
  parseRecipeDefinition,
  parseRecipeValue,
  type RecipeCompileResult,
  RecipeContractError,
  type RecipeDefinition,
  updateRecipePins,
} from './recipe.js';

// =============================================================================
// Fixtures
// =============================================================================

const SIGNATURE = { algorithm: 'ed25519', keyId: 'key-1', value: 'sig-1' };

function literalQuery(nodeId: string): QuerySpec {
  return { version: 1, nodeId, kind: 'literal', refs: [] };
}

function recipeInputSpec(): Record<string, unknown> {
  return {
    inputId: 'regions',
    acceptedQuery: {
      entityKinds: ['face'],
      allowLiteral: true,
      allowVariables: false,
      allowUpstreamFeature: true,
      provenance: ['created', 'modified'],
      propagationOperators: [],
      allowOpLocal: false,
    },
    selection: {
      filterKinds: ['entity'],
      modes: ['toggle'],
      min: 1,
      max: 2,
      ordered: false,
      propagationOperators: [],
    },
    multiplicity: { min: 1, max: 2 },
    ordered: false,
  };
}

function extrudeOp(extraInputs: OpInputFieldSpec[] = []): OpDefinition {
  return {
    opType: 'extrude',
    opVersion: 1,
    inputs: [
      { name: 'profile', valueKind: 'query', required: true },
      { name: 'depth', valueKind: 'valueWithUnits', required: true },
      { name: 'placement', valueKind: 'transform', required: false },
      { name: 'plane', valueKind: 'plane', required: false },
      { name: 'axis', valueKind: 'line', required: false },
      { name: 'note', valueKind: 'string', required: false },
      { name: 'runtimeContext', valueKind: 'context', required: false },
      ...extraInputs,
    ],
    outputKinds: ['solid'],
    failure: { onFailure: 'rollback', partial: 'forbid' },
    kernelCapability: { capabilityId: 'extrude', capabilityVersion: 1, required: true },
    conformance: { status: 'not-run' },
  };
}

function cutOp(): OpDefinition {
  return {
    opType: 'cut',
    opVersion: 2,
    inputs: [
      { name: 'target', valueKind: 'stepOutput', required: true },
      { name: 'profile', valueKind: 'query', required: true },
      { name: 'depth', valueKind: 'valueWithUnits', required: true },
    ],
    outputKinds: ['solid'],
    failure: { onFailure: 'rollback', partial: 'forbid' },
    kernelCapability: { capabilityId: 'cut', capabilityVersion: 1, required: true },
    conformance: { status: 'not-run' },
  };
}

function baseOps(): OpDefinition[] {
  return [extrudeOp(), cutOp()];
}

function pinsFor(ops: readonly OpDefinition[]): Record<string, string> {
  const pins: Record<string, string> = {};
  for (const op of ops) {
    pins[opRegistryKey(op.opType, op.opVersion)] = computeOpContractHash(op);
  }
  return pins;
}

/** Unsealed recipe draft; `build` computes the canonical recipeHash. */
function baseDraft(): Record<string, any> {
  return {
    contractVersion: 1,
    recipeId: 'recipe.extrude-cut',
    recipeVersion: 1,
    interfaceId: 'CustomFeature/extrudeCut',
    paramsSchema: { schemaId: 'extrudeCut', schemaVersion: 1, unknownKeys: 'reject' },
    inputs: [recipeInputSpec()],
    declaredPorts: [
      { portId: 'cutSolid', kind: 'solid', bodySet: { min: 1, max: 1 }, revision: 'content-addressed' },
    ],
    steps: [
      {
        stepId: 'base',
        opType: 'extrude',
        opVersion: 1,
        needs: [],
        outputs: [{ portId: 'baseSolid', kind: 'solid' }],
        args: {
          profile: { kind: 'query', value: literalQuery('qnd_base') },
          depth: { kind: 'quantity', value: { value: 10, unit: 'mm', dimension: { length: 1 } } },
          placement: {
            kind: 'coordSystem',
            value: {
              origin: [0, 0, 0],
              xAxis: [1, 0, 0],
              yAxis: [0, 1, 0],
              zAxis: [0, 0, 1],
            },
          },
          plane: { kind: 'plane', value: { origin: [0, 0, 0], normal: [0, 0, 1] } },
          axis: { kind: 'line', value: { origin: [0, 0, 0], direction: [0, 0, 1] } },
        },
      },
      {
        stepId: 'cut',
        opType: 'cut',
        opVersion: 2,
        needs: ['base'],
        outputs: [{ portId: 'cutSolid', kind: 'solid' }],
        args: {
          target: { kind: 'stepOutput', stepId: 'base', portId: 'baseSolid' },
          profile: { kind: 'query', value: literalQuery('qnd_cut') },
          depth: { kind: 'number', value: 5 },
        },
      },
    ],
    registryPins: pinsFor(baseOps()),
    provenance: {
      origin: 'recipe',
      authorRef: { actorId: 'user-1', actorKind: 'user' },
      trustLevel: 'verified',
      signature: { ...SIGNATURE },
      recipeHash: 'pending',
    },
    authoredBy: 'user',
  };
}

function seal(draft: Record<string, any>): RecipeDefinition {
  const recipeHash = computeRecipeHash(draft);
  return parseRecipeDefinition({
    ...draft,
    provenance: { ...draft.provenance, recipeHash },
  });
}

function build(mutate?: (draft: Record<string, any>) => void): RecipeDefinition {
  const draft = baseDraft();
  mutate?.(draft);
  return seal(draft);
}

function singleStepDraft(
  op: OpDefinition,
  args: Record<string, unknown>,
  mutate?: (draft: Record<string, any>) => void,
): Record<string, any> {
  const draft: Record<string, any> = {
    contractVersion: 1,
    recipeId: `recipe.${op.opType}`,
    recipeVersion: 1,
    interfaceId: `CustomFeature/${op.opType}`,
    paramsSchema: { schemaId: 'single', schemaVersion: 1, unknownKeys: 'reject' },
    inputs: [recipeInputSpec()],
    declaredPorts: [
      { portId: 'out', kind: 'solid', bodySet: { min: 0, max: 1 }, revision: 'content-addressed' },
    ],
    steps: [
      {
        stepId: 's',
        opType: op.opType,
        opVersion: op.opVersion,
        needs: [],
        outputs: [{ portId: 'out', kind: 'solid' }],
        args,
      },
    ],
    registryPins: pinsFor([op]),
    provenance: {
      origin: 'recipe',
      authorRef: { actorId: 'user-1', actorKind: 'user' },
      trustLevel: 'verified',
      signature: { ...SIGNATURE },
      recipeHash: 'pending',
    },
    authoredBy: 'user',
  };
  mutate?.(draft);
  return draft;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function expectRecipeCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(RecipeContractError);
    expect((error as RecipeContractError).code).toBe(code);
    return;
  }
  throw new Error(`Expected RecipeContractError ${code}, but no error was thrown`);
}

function expectCompileCode(result: RecipeCompileResult, code: string): void {
  expect(result.ok).toBe(false);
  expect(result.plan).toBeUndefined();
  expect(result.code).toBe(code);
  expect(result.diagnostics[0]?.code).toBe(code);
}

function compiledPlan(result: RecipeCompileResult) {
  expect(result.ok).toBe(true);
  expect(result.code).toBeUndefined();
  if (result.plan === undefined) throw new Error('compile produced no plan');
  return result.plan;
}

// =============================================================================
// Valid compilation / typed step refs / determinism
// =============================================================================

describe('Recipe compilation', () => {
  it('compiles a valid recipe into a deterministic typed op plan', () => {
    const recipe = build();
    const result = compileRecipe(recipe, baseOps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const plan = result.plan;
    expect(plan.planVersion).toBe('recipe-op-plan/v1');
    expect(plan.recipeId).toBe('recipe.extrude-cut');
    expect(plan.recipeVersion).toBe(1);
    expect(plan.recipeHash).toBe(recipe.provenance.recipeHash);
    expect(plan.authoredBy).toBe('user');
    expect(plan.origin).toBe('recipe');
    expect(plan.trustLevel).toBe('verified');
    expect(plan.executionOrder).toEqual(['base', 'cut']);
    expect(plan.steps.map((step) => step.stepId)).toEqual(['base', 'cut']);
    expect(plan.steps[0].opKey).toBe('extrude@1');
    expect(plan.steps[0].opContractHash).toBe(computeOpContractHash(extrudeOp()));
    expect(plan.steps[0].args.depth).toEqual({
      kind: 'quantity',
      value: { value: 10, unit: 'mm', dimension: { length: 1 } },
    });
    expect(plan.steps[1].args.target).toEqual({
      kind: 'stepOutput',
      stepId: 'base',
      portId: 'baseSolid',
    });
    expect(plan.steps[1].inputStepIds).toEqual(['base']);
    expect(plan.registryPins['extrude@1']).toBe(computeOpContractHash(extrudeOp()));
    expect(plan.registryPins['cut@2']).toBe(computeOpContractHash(cutOp()));
    expect(plan.declaredPorts[0].portId).toBe('cutSolid');
    expect(result.planDigest).toMatch(/^recipe-plan-v1:[0-9a-f]{64}$/);
  });

  it('produces the same hash and plan for reordered steps, needs and object keys', () => {
    const first = baseDraft();
    const reversed = clone(first);
    reversed.steps.reverse();
    for (const step of reversed.steps) {
      step.needs = [...step.needs].reverse();
      const reversedArgs: Record<string, unknown> = {};
      for (const key of Object.keys(step.args).reverse()) {
        reversedArgs[key] = step.args[key];
      }
      step.args = reversedArgs;
    }
    const reversedPins: Record<string, string> = {};
    for (const key of Object.keys(reversed.registryPins).reverse()) {
      reversedPins[key] = reversed.registryPins[key];
    }
    reversed.registryPins = reversedPins;

    const firstHash = computeRecipeHash(first);
    expect(firstHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(computeRecipeHash(reversed)).toBe(firstHash);

    // Provenance/trust changes do not rewrite the design hash.
    expect(computeRecipeHash({
      ...first,
      provenance: { ...first.provenance, trustLevel: 'untrusted' },
      authoredBy: 'external',
    })).toBe(firstHash);

    // Design changes do.
    expect(computeRecipeHash({ ...first, recipeVersion: 2 })).not.toBe(firstHash);

    const firstPlan = compiledPlan(compileRecipe(seal(first), baseOps()));
    const reversedPlan = compiledPlan(compileRecipe(seal(reversed), baseOps()));
    expect(reversedPlan.executionOrder).toEqual(['base', 'cut']);
    expect(computeRecipeHash(reversed)).toBe(firstHash);
    expect(reversedPlan.recipeHash).toBe(firstPlan.recipeHash);
  });

  it('rejects implicit step references, unknown steps and unknown outputs', () => {
    const implicit = baseDraft();
    implicit.steps[1].needs = [];
    expectCompileCode(compileRecipe(implicit, baseOps()), 'recipe/implicit-dependency');

    const unknownStep = baseDraft();
    unknownStep.steps[1].args.target.stepId = 'ghost';
    expectCompileCode(compileRecipe(unknownStep, baseOps()), 'recipe/unknown-step');

    const unknownOutput = baseDraft();
    unknownOutput.steps[1].args.target.portId = 'ghostPort';
    expectCompileCode(compileRecipe(unknownOutput, baseOps()), 'recipe/unknown-output');

    const missingNeed = baseDraft();
    missingNeed.steps[1].needs = ['ghost'];
    expectCompileCode(compileRecipe(missingNeed, baseOps()), 'recipe/unknown-step');
  });

  it('rejects cycles, duplicate steps, duplicate outputs and duplicate ports', () => {
    const cycle = baseDraft();
    cycle.steps[0].needs = ['cut'];
    expectCompileCode(compileRecipe(cycle, baseOps()), 'recipe/cycle');

    const duplicateStep = baseDraft();
    duplicateStep.steps.push(clone(duplicateStep.steps[0]));
    expectCompileCode(compileRecipe(duplicateStep, baseOps()), 'recipe/duplicate-step');

    const duplicateOutput = baseDraft();
    duplicateOutput.steps[1].outputs[0].portId = 'baseSolid';
    duplicateOutput.declaredPorts[0].portId = 'baseSolid';
    expectCompileCode(compileRecipe(duplicateOutput, baseOps()), 'recipe/duplicate-output');

    const duplicatePort = baseDraft();
    duplicatePort.declaredPorts.push(clone(duplicatePort.declaredPorts[0]));
    expectCompileCode(compileRecipe(duplicatePort, baseOps()), 'recipe/duplicate-port');

    const missingDeclared = baseDraft();
    missingDeclared.declaredPorts[0].portId = 'notProduced';
    expectCompileCode(compileRecipe(missingDeclared, baseOps()), 'recipe/missing-declared-port');

    const noInputs = baseDraft();
    noInputs.inputs = [];
    expectCompileCode(compileRecipe(noInputs, baseOps()), 'recipe/invalid-definition');
  });
});

// =============================================================================
// Version pin / registry
// =============================================================================

describe('Recipe version pinning', () => {
  it('fails closed for unknown ops and unknown high contract versions', () => {
    const unknownOp = build((draft) => {
      draft.steps[1].opType = 'mystery';
      draft.steps[1].opVersion = 1;
      draft.registryPins['mystery@1'] = computeOpContractHash(cutOp());
    });
    expectCompileCode(compileRecipe(unknownOp, baseOps()), 'recipe/unknown-op');

    const unknownHighOpVersion = build((draft) => {
      draft.steps[1].opVersion = 99;
      draft.registryPins['cut@99'] = draft.registryPins['cut@2'];
      delete draft.registryPins['cut@2'];
    });
    expectCompileCode(compileRecipe(unknownHighOpVersion, baseOps()), 'recipe/unknown-op');

    const highVersion = { ...baseDraft(), contractVersion: 2 };
    expectCompileCode(compileRecipe(highVersion, baseOps()), 'recipe/high-version');
  });

  it('fails closed for missing or mismatched registry pins', () => {
    const missingPin = build((draft) => {
      delete draft.registryPins['cut@2'];
    });
    expectCompileCode(compileRecipe(missingPin, baseOps()), 'recipe/registry-pin-missing');

    const mismatchedPin = build((draft) => {
      draft.registryPins['extrude@1'] = `sha256:${'0'.repeat(64)}`;
    });
    expectCompileCode(compileRecipe(mismatchedPin, baseOps()), 'recipe/registry-pin-mismatch');
  });

  it('pins exact versions: registry additions do not alter the plan, same-version changes fail', () => {
    const recipe = build();
    const baselineResult = compileRecipe(recipe, baseOps());
    const baseline = compiledPlan(baselineResult);
    if (!baselineResult.ok) return;
    const baselineDigest = baselineResult.planDigest;

    const newerRegistry = [...baseOps(), { ...extrudeOp(), opVersion: 2 }];
    const afterAddition = compileRecipe(recipe, newerRegistry);
    expect(afterAddition.ok).toBe(true);
    if (!afterAddition.ok) return;
    expect(afterAddition.planDigest).toBe(baselineDigest);
    expect(afterAddition.plan.executionOrder).toEqual(baseline.executionOrder);

    const alteredRegistry = [extrudeOp([{ name: 'smoothing', valueKind: 'number', required: false }]), cutOp()];
    expectCompileCode(compileRecipe(recipe, alteredRegistry), 'recipe/registry-pin-mismatch');
  });

  it('requires an explicit version-bumping update for a changed registry', () => {
    const recipe = build();
    const alteredRegistry = [extrudeOp([{ name: 'smoothing', valueKind: 'number', required: false }]), cutOp()];

    expectRecipeCode(
      () => updateRecipePins(recipe, alteredRegistry, { recipeVersion: 1, signature: SIGNATURE }),
      'recipe/invalid-update',
    );

    const updated = updateRecipePins(recipe, alteredRegistry, {
      recipeVersion: 2,
      signature: { algorithm: 'ed25519', keyId: 'key-1', value: 'sig-2' },
    });
    expect(updated.recipeVersion).toBe(2);
    expect(updated.provenance.recipeHash).not.toBe(recipe.provenance.recipeHash);
    expect(updated.provenance.trustLevel).toBe('verified');

    const updatedCompile = compileRecipe(updated, alteredRegistry);
    expect(updatedCompile.ok).toBe(true);
    if (!updatedCompile.ok) return;
    expect(updatedCompile.plan.recipeVersion).toBe(2);

    // The old recipe is untouched and still fails against the new registry.
    expect(recipe.recipeVersion).toBe(1);
    expectCompileCode(compileRecipe(recipe, alteredRegistry), 'recipe/registry-pin-mismatch');

    const unsigned = updateRecipePins(recipe, alteredRegistry, { recipeVersion: 3 });
    expect(unsigned.provenance.trustLevel).toBe('untrusted');
    expect(unsigned.provenance.signature).toBeUndefined();
    expectCompileCode(compileRecipe(unsigned, alteredRegistry), 'recipe/trust-rejected');
  });
});

// =============================================================================
// Trust / provenance / sandbox
// =============================================================================

describe('Recipe trust and provenance', () => {
  it('rejects untrusted, revoked and unsigned-verified recipes', () => {
    const untrusted = build((draft) => {
      draft.provenance.trustLevel = 'untrusted';
      delete draft.provenance.signature;
    });
    expectCompileCode(compileRecipe(untrusted, baseOps()), 'recipe/trust-rejected');

    const revoked = build((draft) => {
      draft.provenance.trustLevel = 'revoked';
      draft.revocation = {
        revokedAt: '2026-12-06T00:00:00Z',
        reason: 'revoked for test',
        authorityRef: { actorId: 'security-1', actorKind: 'user' },
      };
    });
    expectCompileCode(compileRecipe(revoked, baseOps()), 'recipe/revoked');

    const unsigned = baseDraft();
    delete unsigned.provenance.signature;
    expectCompileCode(compileRecipe(unsigned, baseOps()), 'recipe/invalid-provenance');

    const revocationWithoutRevoked = baseDraft();
    revocationWithoutRevoked.revocation = { revokedAt: '2026-12-06T00:00:00Z', reason: 'x' };
    expectCompileCode(compileRecipe(revocationWithoutRevoked, baseOps()), 'recipe/invalid-provenance');

    const revokedWithoutRecord = baseDraft();
    revokedWithoutRecord.provenance.trustLevel = 'revoked';
    expectCompileCode(compileRecipe(revokedWithoutRecord, baseOps()), 'recipe/invalid-provenance');
  });

  it('allows AI/agent-authored recipes through the same sandbox and registry gates', () => {
    const aiRecipe = build((draft) => {
      draft.provenance.origin = 'agent';
      draft.provenance.authorRef = { actorId: 'agent-1', actorKind: 'agent' };
      draft.authoredBy = 'ai';
    });
    const result = compileRecipe(aiRecipe, baseOps());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.authoredBy).toBe('ai');
    expect(result.plan.origin).toBe('agent');
    expect(result.plan.trustLevel).toBe('verified');

    const contextArg = build((draft) => {
      draft.steps[0].args.runtimeContext = { kind: 'string', value: 'forged-context' };
    });
    expectCompileCode(compileRecipe(contextArg, baseOps()), 'recipe/sandbox-escape');

    const prototypeKey = baseDraft();
    prototypeKey.steps[0].args.note = JSON.parse(
      '{"kind":"string","value":"x","__proto__":{"polluted":true}}',
    );
    expectCompileCode(compileRecipe(prototypeKey, baseOps()), 'recipe/sandbox-escape');

    const codeValue = baseDraft();
    codeValue.steps[0].args.note = { kind: 'string', value: () => 'run()' };
    expectCompileCode(compileRecipe(codeValue, baseOps()), 'recipe/sandbox-escape');

    const evalKey = baseDraft();
    evalKey.steps[0].args.note = { kind: 'string', value: 'x', eval: 'process.exit()' };
    expectCompileCode(compileRecipe(evalKey, baseOps()), 'recipe/sandbox-escape');
  });

  it('rejects authoredBy/origin inconsistency and legacy references in values', () => {
    const mismatchedAuthor = baseDraft();
    mismatchedAuthor.authoredBy = 'agent';
    expectCompileCode(compileRecipe(mismatchedAuthor, baseOps()), 'recipe/invalid-definition');

    expectRecipeCode(
      () => parseRecipeValue({
        kind: 'reference',
        value: { kind: 'body', bodyKey: 'ECInstanceId-1' },
      }),
      'recipe/invalid-ref',
    );

    expectRecipeCode(
      () => parseRecipeValue({
        kind: 'transform',
        value: { rotation: [1, 0, 0, 0, 1, 0, 0, 0, 2], translation: [0, 0, 0] },
      }),
      'recipe/invalid-value',
    );
  });
});

// =============================================================================
// Step argument capability validation
// =============================================================================

describe('Recipe step argument validation', () => {
  it('checks required, unknown and typed arguments against the pinned op', () => {
    const missing = build((draft) => {
      delete draft.steps[0].args.depth;
    });
    expectCompileCode(compileRecipe(missing, baseOps()), 'recipe/missing-argument');

    const unknown = build((draft) => {
      draft.steps[0].args.mystery = { kind: 'string', value: 'x' };
    });
    expectCompileCode(compileRecipe(unknown, baseOps()), 'recipe/unknown-argument');

    const wrongKind = build((draft) => {
      draft.steps[0].args.depth = { kind: 'query', value: literalQuery('qnd_wrong') };
    });
    expectCompileCode(compileRecipe(wrongKind, baseOps()), 'recipe/value-kind-mismatch');

    const wrongStepRef = build((draft) => {
      draft.steps[1].args.target = { kind: 'string', value: 'base' };
    });
    expectCompileCode(compileRecipe(wrongStepRef, baseOps()), 'recipe/value-kind-mismatch');
  });

  it('enforces mutex groups and conservative conditional-required inputs', () => {
    const op: OpDefinition = {
      opType: 'position',
      opVersion: 1,
      inputs: [
        { name: 'primary', valueKind: 'line', required: false, mutexGroup: 'axis' },
        { name: 'secondary', valueKind: 'line', required: false, mutexGroup: 'axis' },
        { name: 'conditionalDepth', valueKind: 'number', required: true, conditional: 'mode=deep' },
      ],
      outputKinds: ['solid'],
      failure: { onFailure: 'rollback', partial: 'forbid' },
      kernelCapability: { capabilityId: 'position', capabilityVersion: 1, required: true },
      conformance: { status: 'not-run' },
    };
    const line = { kind: 'line', value: { origin: [0, 0, 0], direction: [0, 0, 1] } };

    const both = seal(singleStepDraft(op, {
      primary: line,
      secondary: line,
      conditionalDepth: { kind: 'number', value: 3 },
    }));
    expectCompileCode(compileRecipe(both, [op]), 'recipe/mutex-violation');

    const missingConditional = seal(singleStepDraft(op, { primary: line }));
    expectCompileCode(compileRecipe(missingConditional, [op]), 'recipe/conditional-argument-required');

    const valid = seal(singleStepDraft(op, {
      primary: line,
      conditionalDepth: { kind: 'number', value: 3 },
    }));
    expect(compileRecipe(valid, [op]).ok).toBe(true);
  });

  it('requires step output kinds to be produced by the pinned op', () => {
    const sheetOutput = build((draft) => {
      draft.steps[1].outputs[0].kind = 'sheet';
      draft.declaredPorts[0].kind = 'sheet';
    });
    expectCompileCode(compileRecipe(sheetOutput, baseOps()), 'recipe/output-kind-mismatch');
  });

  it('fails closed on duplicate registry ops', () => {
    const recipe = build();
    expectCompileCode(compileRecipe(recipe, [...baseOps(), extrudeOp()]), 'recipe/duplicate-op');
  });
});

// =============================================================================
// Integrity / op hash
// =============================================================================

describe('Recipe integrity', () => {
  it('detects a recipeHash mismatch and unknown keys', () => {
    const recipe = build();
    const tampered = { ...clone(recipe), recipeVersion: 2 };
    expectCompileCode(compileRecipe(tampered, baseOps()), 'recipe/hash-mismatch');

    const unknownKey = { ...baseDraft(), surprise: true };
    expectCompileCode(compileRecipe(unknownKey, baseOps()), 'recipe/unknown-key');
  });

  it('hashes op contracts semantically and ignores conformance evidence', () => {
    const baseline = computeOpContractHash(extrudeOp());
    const withEvidence = computeOpContractHash({
      ...extrudeOp(),
      conformance: { status: 'pass', evidenceRef: 'evidence://op/extrude/1' },
    });
    expect(withEvidence).toBe(baseline);

    const changed = computeOpContractHash(extrudeOp([{ name: 'smoothing', valueKind: 'number', required: false }]));
    expect(changed).not.toBe(baseline);
    expect(baseline).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});
