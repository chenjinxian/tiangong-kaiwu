/**
 * SK-C13 `conicRho` dimension field logic (default off / unregistered).
 *
 * Pure-field tests only: strict rho parsing, target lookup, create/update op
 * planning and stable failure codes. No tool registration, no capability
 * flip, no dispatch and no v1 `updateSketch` fallback.
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  sketchCanonicalJson,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import { TOOL_CAPABILITIES } from '../internal/capabilities.js';
import {
  CONIC_RHO_DIMENSION_SUBFAMILY,
  conicRhoRatioQuantity,
  findConicRhoDimension,
  parseConicRhoDimensionInput,
  planConicRhoDimensionEdit,
} from '../internal/sketch-conic-rho-dimension.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const conicEntityId = cid(2);
const lineEntityId = cid(3);
const startVertexId = cid(10);
const endVertexId = cid(11);
const controlVertexId = cid(12);
const lineStartVertexId = cid(13);
const lineEndVertexId = cid(14);
const constraintId = cid(20);
const featureInstanceId = cid(30);
const planeId = cid(31);
const designHash = `sha256:${'a'.repeat(64)}`;

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(options: {
  readonly conicRho?: number;
  readonly dimensionRho?: number;
} = {}): Record<string, unknown> {
  const conicRho = options.conicRho ?? 0.5;
  return {
    sketchId,
    paramsVersion: 2,
    plane: {
      ref: {
        refVersion: 2,
        kind: 'plane',
        scope: {
          documentRef: { documentToken: 'doc-token-rho' },
          workspaceRef: { workspaceId: 'workspace-rho', kind: 'partStudio' },
          versionRef: { kind: 'pinned', changesetId: 'changeset-rho' },
          configContext: { mode: 'default' },
        },
        planeId,
      },
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      {
        id: conicEntityId,
        kind: 'conic',
        class: 'normal',
        origin: 'user',
        vertexIds: [startVertexId, endVertexId, controlVertexId],
        geometry: {
          kind: 'conic',
          start: { x: 0, y: 0 },
          end: { x: 10, y: 0 },
          control: { x: 5, y: 5 },
          rho: conicRho,
        },
      },
      {
        id: lineEntityId,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [lineStartVertexId, lineEndVertexId],
        geometry: { kind: 'line', start: { x: 0, y: 2 }, end: { x: 10, y: 2 } },
      },
    ],
    vertices: [
      {
        id: startVertexId,
        ownerEntityId: conicEntityId,
        role: 'start',
        nominal: { x: 0, y: 0 },
        nominalSource: 'user',
      },
      {
        id: endVertexId,
        ownerEntityId: conicEntityId,
        role: 'end',
        nominal: { x: 10, y: 0 },
        nominalSource: 'user',
      },
      {
        id: controlVertexId,
        ownerEntityId: conicEntityId,
        role: { controlPoint: 0 },
        nominal: { x: 5, y: 5 },
        nominalSource: 'user',
      },
      {
        id: lineStartVertexId,
        ownerEntityId: lineEntityId,
        role: 'start',
        nominal: { x: 0, y: 2 },
        nominalSource: 'user',
      },
      {
        id: lineEndVertexId,
        ownerEntityId: lineEntityId,
        role: 'end',
        nominal: { x: 10, y: 2 },
        nominalSource: 'user',
      },
    ],
    constraints:
      options.dimensionRho === undefined
        ? []
        : [
            {
              id: constraintId,
              kind: 'dimension',
              bindings: [{ ref: { kind: 'entity', entityId: conicEntityId }, role: 'rho' }],
              dimension: {
                subfamily: CONIC_RHO_DIMENSION_SUBFAMILY,
                driving: true,
                nominal: conicRhoRatioQuantity(options.dimensionRho),
              },
              origin: 'user',
              deletable: true,
            },
          ],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

function designFixture(options: {
  readonly conicRho?: number;
  readonly dimensionRho?: number;
} = {}): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 5,
    designHash,
    journalSeq: 77,
    definition: definitionPayload(options),
  });
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

describe('conicRho field parsing (default off)', () => {
  it('accepts strict decimal/scientific numbers strictly inside (0, 1)', () => {
    for (const [text, value] of [
      ['0.3', 0.3],
      [' 0.5 ', 0.5],
      ['5e-1', 0.5],
      ['0.0001', 0.0001],
      ['0.9999', 0.9999],
    ] as const) {
      expect(parseConicRhoDimensionInput(text)).toEqual({ ok: true, value });
    }
  });

  it('rejects 0, 1, out-of-range, empty and malformed values', () => {
    for (const text of ['0', '1', '2.9', '-0.1', '1e0', '', '   ', '0,5', 'NaN', 'Infinity']) {
      const parsed = parseConicRhoDimensionInput(text);
      expect(parsed.ok, text).toBe(false);
      if (parsed.ok === false)
        expect(parsed.issue.code).toBe('web-sketch-v2-editor/conic-rho-invalid');
    }
  });

  it('rejects expressions and units with the explicit unsupported code', () => {
    for (const text of ['#rho*2', '(0.3)', '0.5 mm', 'rho', '0.5deg', '0.3+0.2']) {
      const parsed = parseConicRhoDimensionInput(text);
      expect(parsed.ok, text).toBe(false);
      if (parsed.ok === false)
        expect(parsed.issue.code).toBe('web-sketch-v2-editor/conic-rho-expression-unsupported');
    }
  });
});

describe('conicRho dimension planning (default off / unregistered)', () => {
  it('keeps the product capability gated and has no tool registration surface', () => {
    expect(TOOL_CAPABILITIES.sketchConic).toBe('gated');
  });

  it('plans one createConstraint for the first rho dimension', () => {
    const design = designFixture();
    const before = sketchCanonicalJson(design.definition);
    const plan = planConicRhoDimensionEdit({
      design,
      entityId: conicEntityId,
      rhoText: '0.3',
    });
    expect(plan.ok).toBe(true);
    if (plan.ok === false) return;
    expect(plan.value.action).toBe('create');
    expect(plan.value.op.kind).toBe('createConstraint');
    if (plan.value.op.kind !== 'createConstraint') return;
    expect(plan.value.op.constraintKind).toBe('dimension');
    expect(plan.value.op.bindings).toHaveLength(1);
    expect(plan.value.op.bindings[0]?.ref).toEqual({ kind: 'entity', entityId: conicEntityId });
    expect(plan.value.op.dimension).toEqual({
      subfamily: 'conicRho',
      driving: true,
      nominal: { value: 0.3, unit: 'unitless', dimension: {} },
    });
    expect(plan.value.request.ops).toHaveLength(1);
    // Planning is pure: the design read is untouched.
    expect(sketchCanonicalJson(design.definition)).toBe(before);
  });

  it('plans updateConstraintDimension when the conic already owns a rho dimension', () => {
    const design = designFixture({ conicRho: 0.5, dimensionRho: 0.5 });
    const found = findConicRhoDimension(design.definition, conicEntityId);
    expect(found?.constraint.id).toBe(constraintId);
    const plan = planConicRhoDimensionEdit({
      design,
      entityId: conicEntityId,
      rhoText: '0.7',
    });
    expect(plan.ok).toBe(true);
    if (plan.ok === false) return;
    expect(plan.value.action).toBe('update');
    expect(plan.value.constraintId).toBe(constraintId);
    expect(plan.value.op.kind).toBe('updateConstraintDimension');
    if (plan.value.op.kind !== 'updateConstraintDimension') return;
    expect(plan.value.op.constraintId).toBe(constraintId);
    expect(plan.value.op.nominal).toEqual({ value: 0.7, unit: 'unitless', dimension: {} });
  });

  it('rejects non-conic targets and driven mismatches without building a request', () => {
    const design = designFixture();
    const nonConic = planConicRhoDimensionEdit({
      design,
      entityId: lineEntityId,
      rhoText: '0.3',
    });
    expect(nonConic.ok).toBe(false);
    if (nonConic.ok === false)
      expect(nonConic.issue.code).toBe('web-sketch-v2-editor/conic-rho-target-not-conic');

    const drivenMismatch = planConicRhoDimensionEdit({
      design,
      entityId: conicEntityId,
      rhoText: '0.3',
      driving: false,
    });
    expect(drivenMismatch.ok).toBe(false);
    if (drivenMismatch.ok === false)
      expect(drivenMismatch.issue.code).toBe('web-sketch-v2-editor/conic-rho-driven-mismatch');

    const drivenEqual = planConicRhoDimensionEdit({
      design,
      entityId: conicEntityId,
      rhoText: '0.5',
      driving: false,
    });
    expect(drivenEqual.ok).toBe(true);
    if (drivenEqual.ok && drivenEqual.value.op.kind === 'createConstraint')
      expect(drivenEqual.value.op.dimension?.driving).toBe(false);
  });

  it('rejects invalid rho text before any op/request is built', () => {
    const design = designFixture();
    const plan = planConicRhoDimensionEdit({
      design,
      entityId: conicEntityId,
      rhoText: '1.0',
    });
    expect(plan.ok).toBe(false);
    if (plan.ok === false)
      expect(plan.issue.code).toBe('web-sketch-v2-editor/conic-rho-invalid');
  });
});
