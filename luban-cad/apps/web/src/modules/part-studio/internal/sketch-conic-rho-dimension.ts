/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SK-C13 `conicRho` dimension field editing (Owner D-C13-5 target capability;
 * **default off / unregistered**).
 *
 * Scope (pure logic only; this module is not imported by the ribbon, tool
 * registration, panels or any product write path):
 * - Parse a strict numeric rho field (no units, no `#expr`, no clamp). The
 *   value must satisfy `0 < rho < 1`.
 * - Locate the at-most-one `conicRho` dimension bound to a conic entity in a
 *   v2 design read.
 * - Build one strictly validated `applySketchEdit` op: `createConstraint` for
 *   the first rho dimension, `updateConstraintDimension` afterwards. The
 *   backend design path writes `conic.geometry.rho` in the same batch; rho is
 *   never a solver vertex/DOF.
 *
 * Expressions are intentionally not accepted: the v2 `SketchDimensionConstraint`
 * has no expression field and no variable/expression binding is grounded for
 * rho (SK-C13 live did not collect it). The parser returns a stable
 * `expression-unsupported` issue instead of silently treating text as a number.
 *
 * This module does not register a tool, change a capability or claim the
 * Onshape rho-dimension UX (post-create drag/create-click semantics remain
 * uncollected). The `sketchConic` capability stays `gated`.
 */

import {
  isValidConicRho,
  type Quantity,
  type SketchConstraint,
  type SketchDefinitionV2,
  type SketchDesignV2Read,
  type SketchDimensionConstraint,
  type SketchEditOpV2,
  type SketchEditRequestV2,
  type SketchEntityId,
  type SketchEntity,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBindingInputV2,
} from './sketch-v2-editor.js';

export const CONIC_RHO_DIMENSION_SUBFAMILY = 'conicRho' as const;

/** Stable locale-neutral issue codes for the default-off field slice. */
export type ConicRhoDimensionIssueCode =
  | 'web-sketch-v2-editor/conic-rho-invalid'
  | 'web-sketch-v2-editor/conic-rho-expression-unsupported'
  | 'web-sketch-v2-editor/conic-rho-target-not-conic'
  | 'web-sketch-v2-editor/conic-rho-driven-mismatch';

export interface ConicRhoDimensionIssue {
  readonly code: ConicRhoDimensionIssueCode;
  readonly path: string;
  readonly message: string;
}

export type ConicRhoParseResult =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly issue: ConicRhoDimensionIssue };

/** Strict decimal/scientific number: no units, whitespace or expression text. */
const CONIC_RHO_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
/** Reserved non-number tokens: invalid, not an expression. */
const NON_NUMERIC_TOKEN = /^(?:NaN|[+-]?Infinity)$/;
/** Expression/unit markers that must produce the explicit unsupported code. */
const EXPRESSION_LIKE = /[#*/()+^%]|[A-Za-z_][A-Za-z0-9_]*/;

function issue(
  code: ConicRhoDimensionIssueCode,
  path: string,
  message: string,
): ConicRhoDimensionIssue {
  return { code, path, message };
}

/**
 * Parse the rho field. Empty text is invalid (there is no implicit 0.5 here;
 * the UI default belongs to the creation tool, not to an existing dimension).
 */
export function parseConicRhoDimensionInput(text: unknown): ConicRhoParseResult {
  const raw = typeof text === 'string' ? text.trim() : '';
  if (raw === '') {
    return {
      ok: false,
      issue: issue('web-sketch-v2-editor/conic-rho-invalid', 'rho', 'rho must be a number with 0 < rho < 1'),
    };
  }
  if (!CONIC_RHO_NUMBER.test(raw)) {
    const code = !NON_NUMERIC_TOKEN.test(raw) && EXPRESSION_LIKE.test(raw)
      ? 'web-sketch-v2-editor/conic-rho-expression-unsupported'
      : 'web-sketch-v2-editor/conic-rho-invalid';
    return {
      ok: false,
      issue: issue(
        code,
        'rho',
        code.endsWith('expression-unsupported')
          ? 'rho expressions are not grounded in the v2 dimension contract; enter a numeric rho'
          : 'rho must be a plain decimal number with 0 < rho < 1',
      ),
    };
  }
  const value = Number(raw);
  if (!isValidConicRho(value)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-editor/conic-rho-invalid',
        'rho',
        `rho must satisfy 0 < rho < 1 (received ${raw})`,
      ),
    };
  }
  return { ok: true, value };
}

function conicEntityOf(
  definition: SketchDefinitionV2,
  entityId: string,
): SketchEntity | undefined {
  return definition.entities.find((entity) => entity.id === entityId);
}

/** The unique `conicRho` dimension bound to `entityId`, if one exists. */
export function findConicRhoDimension(
  definition: SketchDefinitionV2,
  entityId: string,
): { readonly constraint: SketchConstraint; readonly dimension: SketchDimensionConstraint } | undefined {
  for (const constraint of definition.constraints) {
    if (constraint.kind !== 'dimension' || constraint.dimension?.subfamily !== CONIC_RHO_DIMENSION_SUBFAMILY)
      continue;
    const binding = constraint.bindings[0];
    if (binding?.ref.kind === 'entity' && binding.ref.entityId === entityId)
      return { constraint, dimension: constraint.dimension };
  }
  return undefined;
}

/** `unitless` ratio Quantity for a rho dimension nominal. */
export function conicRhoRatioQuantity(value: number): Quantity {
  return { value, unit: 'unitless', dimension: {} };
}

export interface ConicRhoDimensionEditInput {
  readonly design: SketchDesignV2Read;
  readonly entityId: string;
  /** Raw field text (strict numeric, 0 < rho < 1). */
  readonly rhoText: unknown;
  /** Defaults to driving:true; a driven dimension may only echo rho. */
  readonly driving?: boolean;
}

export interface ConicRhoDimensionEditPlan {
  readonly action: 'create' | 'update';
  readonly constraintId?: string;
  /** The single edit op (also present in `request.ops`). */
  readonly op: SketchEditOpV2;
  /** Strictly re-validated `applySketchEdit` request (three base pins). */
  readonly request: SketchEditRequestV2;
  readonly nominal: Quantity;
}

export type ConicRhoDimensionPlanResult =
  | { readonly ok: true; readonly value: ConicRhoDimensionEditPlan }
  | { readonly ok: false; readonly issue: ConicRhoDimensionIssue };

/**
 * Plan one rho dimension write against a v2 design read. Never dispatches,
 * never mints IDs and never writes legacy `updateSketch`. Callers must gate
 * this behind the default-off conic capability and send only via
 * `applySketchEdit`.
 */
export function planConicRhoDimensionEdit(
  input: ConicRhoDimensionEditInput,
): ConicRhoDimensionPlanResult {
  const entity = conicEntityOf(input.design.definition, input.entityId);
  if (entity === undefined || entity.kind !== 'conic') {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-editor/conic-rho-target-not-conic',
        'entityId',
        'conicRho dimensions bind a conic entity',
      ),
    };
  }
  const parsed = parseConicRhoDimensionInput(input.rhoText);
  if (parsed.ok === false)
    return { ok: false, issue: parsed.issue };

  const existing = findConicRhoDimension(input.design.definition, input.entityId);
  // Keep the existing driving state unless the caller explicitly toggles it.
  const driving = input.driving ?? existing?.dimension.driving ?? true;
  if (!driving && entity.geometry.kind === 'conic' && entity.geometry.rho !== parsed.value) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-editor/conic-rho-driven-mismatch',
        'rho',
        'a driven rho dimension must echo the conic geometry rho',
      ),
    };
  }

  const nominal = conicRhoRatioQuantity(parsed.value);
  const binding: SketchEditBindingInputV2 = {
    ref: { kind: 'entity', entityId: input.entityId as SketchEntityId },
    role: 'rho',
  };
  const builder = createSketchEditBatch(input.design, { batchId: 'conic-rho-dim' });
  let op: SketchEditOpV2;
  if (existing !== undefined) {
    op = builder.updateConstraintDimension(existing.constraint.id, {
      nominal,
      driving,
    });
  } else {
    op = builder.createConstraint({
      constraintKind: 'dimension',
      bindings: [binding],
      dimension: {
        subfamily: CONIC_RHO_DIMENSION_SUBFAMILY,
        driving,
        nominal,
      },
    });
  }
  const request = builder.build();
  return {
    ok: true,
    value: {
      action: existing === undefined ? 'create' : 'update',
      ...(existing === undefined ? {} : { constraintId: existing.constraint.id }),
      op,
      request,
      nominal,
    },
  };
}
