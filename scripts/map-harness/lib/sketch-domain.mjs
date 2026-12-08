/**
 * Synthetic reference model for ADR-MAP-05 (sketch domain, solver-neutral
 * contract) with identity rules from ADR-MAP-03 and profile/query boundaries
 * from ADR-MAP-06.
 *
 * Tooling only. This is not product code and not Onshape parity evidence. It is
 * deliberately deterministic: no clock, randomness, network, kernel, or npm
 * dependencies. Constraint and solve semantics are a small, explicit reference
 * implementation of the contract shape, not a production solver.
 *
 * Hard rules encoded here:
 *   - 13 sketch entity kinds with persistent SketchEntityId/SketchVertexId/
 *     SketchCurveId and construction/annotation/reference classification.
 *   - construction geometry never enters profiles; text is eligible by kind
 *     when glyph contours are valid; image profile eligibility is denied unless
 *     an explicit spec grants it (no fixture/spec does, so it stays closed).
 *   - profile extraction reports open wires, self-intersection, nesting/hole
 *     loops, and degenerate loops with explicit fail-closed diagnostics; it
 *     never closes loops by display tolerance and never guesses holes by area.
 *   - the §3.5.2 16-row manual constraint catalog plus 10 dimension subfamilies
 *     and G1/G2/G3 continuity as a constraint property.
 *   - constraint bindings are recorded at creation and resolved by persistent
 *     ids/roles; solve-time nearest-point rebinding does not exist.
 *   - SketchSolveResult carries solverId/version/tolerances/seed/solvedHash/
 *     validity; failed or over-constrained solves never produce a valid
 *     SketchOutput.
 *   - the solver-neutral IR contains no libslvs handles, workplanes, numeric
 *     handles, or modeling Tolerance inputs.
 */

const TAU = Math.PI * 2;
const CLOSURE_TOLERANCE = 1e-7;
const DISPLAY_TOLERANCE = 1e-3;
const AREA_TOLERANCE = 1e-9;
const SOLVER_LENGTH_TOLERANCE = 1e-7;
const SOLVER_ANGLE_TOLERANCE = 1e-9;
const CURVATURE_TOLERANCE = 1e-7;
const FLOW_TOLERANCE = 1e-6;

export const SKETCH_ENTITY_KINDS = Object.freeze([
  "point",
  "line",
  "circle",
  "arc",
  "ellipse",
  "ellipticalArc",
  "bezier",
  "fitSpline",
  "regularPolygon",
  "rectangle",
  "text",
  "image",
  "polyline",
]);

export const MANUAL_CONSTRAINT_KINDS = Object.freeze([
  "coincident",
  "concentric",
  "curvature",
  "equal",
  "fix",
  "flow",
  "horizontal",
  "midpoint",
  "normal",
  "parallel",
  "perpendicular",
  "pierce",
  "symmetric",
  "tangent",
  "vertical",
  "dimension",
]);

export const DIMENSION_SUBFAMILIES = Object.freeze([
  "horizontal",
  "vertical",
  "minimumDistance",
  "angle",
  "diameter",
  "radius",
  "arcLength",
  "splinePoint",
  "sketchToPlane",
  "centerline",
]);

export const CONTINUITY_LEVELS = Object.freeze(["G1", "G2", "G3"]);

export const SOLVER_ENVELOPE = Object.freeze({
  solverId: "synthetic-sketch-solver-neutral",
  solverVersion: "1.0.0",
  lengthTolerance: SOLVER_LENGTH_TOLERANCE,
  angleTolerance: SOLVER_ANGLE_TOLERANCE,
  seed: 1729,
});

export const PROFILE_TOLERANCES = Object.freeze({
  display: DISPLAY_TOLERANCE,
  geometricClosure: CLOSURE_TOLERANCE,
  area: AREA_TOLERANCE,
});

export const SOLVER_TOLERANCES = Object.freeze({
  length: SOLVER_LENGTH_TOLERANCE,
  angle: SOLVER_ANGLE_TOLERANCE,
  curvature: CURVATURE_TOLERANCE,
  flow: FLOW_TOLERANCE,
});

/* ------------------------------------------------------------------------- */
/* Deterministic utilities                                                   */
/* ------------------------------------------------------------------------- */

const jsonClone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);

function hashText(text) {
  let hash = 2166136261;
  for (const character of String(text)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function tagOf(value) {
  return hashText(value).toString(36).padStart(7, "0");
}

function stableStringify(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

const vec = (x, y) => ({ x, y });
const vAdd = (a, b) => vec(a.x + b.x, a.y + b.y);
const vSub = (a, b) => vec(a.x - b.x, a.y - b.y);
const vScale = (a, s) => vec(a.x * s, a.y * s);
const vDot = (a, b) => a.x * b.x + a.y * b.y;
const vCross = (a, b) => a.x * b.y - a.y * b.x;
const vLen = (a) => Math.hypot(a.x, a.y);
const vDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const vNorm = (a) => {
  const length = vLen(a);
  return length > 0 ? vScale(a, 1 / length) : vec(0, 0);
};
const vRotate = (a, radians) => vec(
  a.x * Math.cos(radians) - a.y * Math.sin(radians),
  a.x * Math.sin(radians) + a.y * Math.cos(radians),
);
const isFiniteVec = (p) => Boolean(p) && isFiniteNumber(p.x) && isFiniteNumber(p.y);

function diagnostic(code, message, extra = {}) {
  return { code, message, ...extra };
}

function failResult(diagnostics, extra = {}) {
  return { status: "fail-closed", diagnostics, ...extra };
}

function findDiagnosticCode(result) {
  return (result?.diagnostics ?? [])[0]?.code;
}

/* ------------------------------------------------------------------------- */
/* Identity service (ADR-MAP-03)                                             */
/* ------------------------------------------------------------------------- */

export class SketchIdentityService {
  static SCHEMA_VERSION = 1;

  constructor({ documentId = "sketch-harness-document" } = {}) {
    this.documentId = String(documentId);
    this.namespace = `sx_${tagOf(`sketch-document:${this.documentId}`)}_`;
    this.counters = { entity: 0, vertex: 0, curve: 0, constraint: 0, region: 0 };
    this.entityIds = new Set();
    this.vertexByKey = new Map();
    this.curveByKey = new Map();
    this.constraintIds = new Set();
    this.regionBySignature = new Map();
    this.regionIds = new Set();
    this.tombstones = new Set();
  }

  _allocate(kind, seed) {
    this.counters[kind] += 1;
    return `${this.namespace}${kind[0]}${this.counters[kind]}_${tagOf(`${kind}:${seed}`)}`;
  }

  allocateEntityId(kind, name = "") {
    const id = this._allocate("entity", `${kind}|${name}|${this.counters.entity + 1}`);
    this.entityIds.add(id);
    return id;
  }

  allocateVertexId(entityId, role) {
    const key = `${entityId}|${role}`;
    if (this.vertexByKey.has(key)) return this.vertexByKey.get(key);
    const id = this._allocate("vertex", key);
    this.vertexByKey.set(key, id);
    return id;
  }

  allocateCurveId(entityId, role) {
    const key = `${entityId}|${role}`;
    if (this.curveByKey.has(key)) return this.curveByKey.get(key);
    const id = this._allocate("curve", key);
    this.curveByKey.set(key, id);
    return id;
  }

  allocateConstraintId(kind, name = "") {
    const id = this._allocate("constraint", `${kind}|${name}|${this.counters.constraint + 1}`);
    this.constraintIds.add(id);
    return id;
  }

  allocateRegionId(signature) {
    const key = String(signature);
    if (this.regionBySignature.has(key)) return this.regionBySignature.get(key);
    const id = this._allocate("region", key);
    this.regionBySignature.set(key, id);
    this.regionIds.add(id);
    return id;
  }

  tombstone(id) {
    this.tombstones.add(String(id));
  }

  isTombstoned(id) {
    return this.tombstones.has(String(id));
  }

  serialize() {
    return {
      schemaVersion: SketchIdentityService.SCHEMA_VERSION,
      documentId: this.documentId,
      namespace: this.namespace,
      counters: { ...this.counters },
      entityIds: [...this.entityIds],
      vertexByKey: [...this.vertexByKey.entries()],
      curveByKey: [...this.curveByKey.entries()],
      constraintIds: [...this.constraintIds],
      regionBySignature: [...this.regionBySignature.entries()],
      regionIds: [...this.regionIds],
      tombstones: [...this.tombstones],
    };
  }

  static restore(state) {
    if (!state || state.schemaVersion !== SketchIdentityService.SCHEMA_VERSION) {
      throw new TypeError("unsupported sketch identity state");
    }
    const service = new SketchIdentityService({ documentId: state.documentId });
    service.namespace = state.namespace;
    service.counters = { ...state.counters };
    service.entityIds = new Set(state.entityIds ?? []);
    service.vertexByKey = new Map(state.vertexByKey ?? []);
    service.curveByKey = new Map(state.curveByKey ?? []);
    service.constraintIds = new Set(state.constraintIds ?? []);
    service.regionBySignature = new Map(state.regionBySignature ?? []);
    service.regionIds = new Set(state.regionIds ?? []);
    service.tombstones = new Set(state.tombstones ?? []);
    return service;
  }
}

/* ------------------------------------------------------------------------- */
/* Entity schemas and validation                                             */
/* ------------------------------------------------------------------------- */

const KIND_SCHEMAS = Object.freeze({
  point: { annotation: false, profileEligibleByKind: false, profileReason: "pointHasNoProfile", extraDof: 0 },
  line: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 0 },
  circle: { annotation: false, profileEligibleByKind: true, profileReason: "closedCurve", extraDof: 1 },
  arc: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 1 },
  ellipse: { annotation: false, profileEligibleByKind: true, profileReason: "closedCurve", extraDof: 3 },
  ellipticalArc: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 3 },
  bezier: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 0 },
  fitSpline: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 0 },
  regularPolygon: { annotation: false, profileEligibleByKind: true, profileReason: "closedCurve", extraDof: 2 },
  rectangle: { annotation: false, profileEligibleByKind: true, profileReason: "closedCurve", extraDof: 0 },
  text: { annotation: true, profileEligibleByKind: true, profileReason: "textKindEligible", extraDof: 3 },
  image: { annotation: true, profileEligibleByKind: false, profileReason: "imageProfileRequiresExplicitSpec", extraDof: 0 },
  polyline: { annotation: false, profileEligibleByKind: true, profileReason: "normalCurve", extraDof: 0 },
});

export const SKETCH_ENTITY_SCHEMAS = Object.freeze(
  Object.fromEntries(
    SKETCH_ENTITY_KINDS.map((kind) => [kind, Object.freeze({ kind, ...KIND_SCHEMAS[kind] })]),
  ),
);

function normalizeReference(raw) {
  if (raw === undefined || raw === null) return { ok: true, reference: null };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, diagnostics: [diagnostic("invalidExternalReference", "reference must be an object")] };
  }
  const derivations = new Set(["project", "intersect", "use", "import"]);
  const states = new Set(["resolved", "stale", "ambiguous", "unsupported"]);
  if (!derivations.has(raw.derivation)) {
    return { ok: false, diagnostics: [diagnostic("invalidExternalReference", `unsupported derivation ${raw.derivation}`, { derivation: raw.derivation })] };
  }
  if (!states.has(raw.resolutionState)) {
    return { ok: false, diagnostics: [diagnostic("invalidExternalReference", `unsupported resolutionState ${raw.resolutionState}`, { resolutionState: raw.resolutionState })] };
  }
  return {
    ok: true,
    reference: {
      derivation: raw.derivation,
      sourceRevision: String(raw.sourceRevision ?? ""),
      resolutionState: raw.resolutionState,
      sourceRefId: raw.sourceRefId === undefined ? undefined : String(raw.sourceRefId),
    },
  };
}

function normalizeEntitySpec(kind, raw) {
  if (typeof kind !== "string" || !KIND_SCHEMAS[kind]) {
    return { ok: false, diagnostics: [diagnostic("unknownEntityKind", `unknown sketch entity kind ${kind}`, { kind })] };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, diagnostics: [diagnostic("invalidEntitySpec", "entity spec must be an object", { kind })] };
  }
  if (raw.construction !== undefined && typeof raw.construction !== "boolean") {
    return { ok: false, diagnostics: [diagnostic("invalidConstructionFlag", "construction must be a boolean", { kind })] };
  }
  const referenceResult = normalizeReference(raw.reference);
  if (!referenceResult.ok) return referenceResult;
  const construction = raw.construction === true;
  const reference = referenceResult.reference;

  const fail = (code, message, extra = {}) => ({ ok: false, diagnostics: [diagnostic(code, message, { kind, ...extra })] });

  switch (kind) {
    case "point": {
      if (!isFiniteVec(raw.position)) return fail("nonFiniteCoordinate", "point position must be finite");
      return { ok: true, spec: { position: vec(raw.position.x, raw.position.y), construction, reference } };
    }
    case "line": {
      if (!isFiniteVec(raw.start) || !isFiniteVec(raw.end)) return fail("nonFiniteCoordinate", "line endpoints must be finite");
      return {
        ok: true,
        spec: {
          start: vec(raw.start.x, raw.start.y),
          end: vec(raw.end.x, raw.end.y),
          construction,
          reference,
        },
      };
    }
    case "circle": {
      if (!isFiniteVec(raw.center)) return fail("nonFiniteCoordinate", "circle center must be finite");
      if (!isFiniteNumber(raw.radius) || raw.radius <= 0) {
        return fail("invalidRadius", "circle radius must be finite and positive", { radius: raw.radius });
      }
      return {
        ok: true,
        spec: {
          center: vec(raw.center.x, raw.center.y),
          radius: raw.radius,
          parameterization: { startParameter: 0, sweep: TAU },
          construction,
          reference,
        },
      };
    }
    case "arc": {
      if (!isFiniteVec(raw.center)) return fail("nonFiniteCoordinate", "arc center must be finite");
      if (!isFiniteNumber(raw.radius) || raw.radius <= 0) {
        return fail("invalidRadius", "arc radius must be finite and positive", { radius: raw.radius });
      }
      if (!isFiniteNumber(raw.startAngle) || !isFiniteNumber(raw.endAngle)) {
        return fail("nonFiniteArcParameter", "arc start/end parameters must be finite", {
          startAngle: raw.startAngle,
          endAngle: raw.endAngle,
        });
      }
      const sweep = raw.endAngle - raw.startAngle;
      if (sweep === 0) return fail("invalidArcParameter", "arc sweep must be non-zero", { startAngle: raw.startAngle, endAngle: raw.endAngle });
      return {
        ok: true,
        spec: {
          center: vec(raw.center.x, raw.center.y),
          radius: raw.radius,
          startAngle: raw.startAngle,
          endAngle: raw.endAngle,
          sweep,
          construction,
          reference,
        },
      };
    }
    case "ellipse": {
      if (!isFiniteVec(raw.center)) return fail("nonFiniteCoordinate", "ellipse center must be finite");
      if (!isFiniteNumber(raw.majorRadius) || raw.majorRadius <= 0 || !isFiniteNumber(raw.minorRadius) || raw.minorRadius <= 0) {
        return fail("invalidEllipseRadii", "ellipse radii must be finite and positive", {
          majorRadius: raw.majorRadius,
          minorRadius: raw.minorRadius,
        });
      }
      if (!isFiniteNumber(raw.rotation ?? 0)) return fail("nonFiniteCoordinate", "ellipse rotation must be finite");
      return {
        ok: true,
        spec: {
          center: vec(raw.center.x, raw.center.y),
          majorRadius: raw.majorRadius,
          minorRadius: raw.minorRadius,
          rotation: raw.rotation ?? 0,
          construction,
          reference,
        },
      };
    }
    case "ellipticalArc": {
      if (!isFiniteVec(raw.center)) return fail("nonFiniteCoordinate", "elliptical arc center must be finite");
      if (!isFiniteNumber(raw.majorRadius) || raw.majorRadius <= 0 || !isFiniteNumber(raw.minorRadius) || raw.minorRadius <= 0) {
        return fail("invalidEllipseRadii", "elliptical arc radii must be finite and positive", {
          majorRadius: raw.majorRadius,
          minorRadius: raw.minorRadius,
        });
      }
      if (!isFiniteNumber(raw.rotation ?? 0)) return fail("nonFiniteCoordinate", "elliptical arc rotation must be finite");
      if (!isFiniteNumber(raw.startParameter) || !isFiniteNumber(raw.endParameter)) {
        return fail("nonFiniteEllipticalArcDomain", "elliptical arc parameters must be finite", {
          startParameter: raw.startParameter,
          endParameter: raw.endParameter,
        });
      }
      if (raw.startParameter === raw.endParameter) {
        return fail("invalidEllipticalArcDomain", "elliptical arc parameter domain must be non-degenerate");
      }
      return {
        ok: true,
        spec: {
          center: vec(raw.center.x, raw.center.y),
          majorRadius: raw.majorRadius,
          minorRadius: raw.minorRadius,
          rotation: raw.rotation ?? 0,
          startParameter: raw.startParameter,
          endParameter: raw.endParameter,
          construction,
          reference,
        },
      };
    }
    case "bezier": {
      const points = Array.isArray(raw.controlPoints) ? raw.controlPoints : [];
      if (points.length < 2) {
        return fail("insufficientBezierControlPoints", "bezier requires at least two control points", { count: points.length });
      }
      if (points.length > 16) {
        return fail("bezierDegreeTooHigh", "bezier degree must not exceed 15", { count: points.length });
      }
      for (const [index, point] of points.entries()) {
        if (!isFiniteVec(point)) return fail("nonFiniteBezierControlPoint", "bezier control point must be finite", { index });
      }
      if (raw.closed === true) return fail("closedBezierUnsupported", "bezier cannot be closed");
      return {
        ok: true,
        spec: {
          controlPoints: points.map((point) => vec(point.x, point.y)),
          degree: points.length - 1,
          construction,
          reference,
        },
      };
    }
    case "fitSpline": {
      const points = Array.isArray(raw.points) ? raw.points : [];
      if (points.length < 2) {
        return fail("insufficientSplinePoints", "fit spline requires at least two interpolation points", { count: points.length });
      }
      for (const [index, point] of points.entries()) {
        if (!isFiniteVec(point)) return fail("nonFiniteSplinePoint", "fit spline point must be finite", { index });
      }
      for (const key of ["startDerivative", "endDerivative"]) {
        if (raw[key] !== undefined && !isFiniteVec(raw[key])) {
          return fail("nonFiniteSplineDerivative", `${key} must be finite`, { key });
        }
      }
      return {
        ok: true,
        spec: {
          points: points.map((point) => vec(point.x, point.y)),
          closed: raw.closed === true,
          startDerivative: raw.startDerivative === undefined ? undefined : vec(raw.startDerivative.x, raw.startDerivative.y),
          endDerivative: raw.endDerivative === undefined ? undefined : vec(raw.endDerivative.x, raw.endDerivative.y),
          construction,
          reference,
        },
      };
    }
    case "regularPolygon": {
      if (!isFiniteVec(raw.center) || !isFiniteVec(raw.firstVertex)) {
        return fail("nonFiniteCoordinate", "regular polygon center/firstVertex must be finite");
      }
      if (!Number.isInteger(raw.sides) || raw.sides < 3 || raw.sides > 50) {
        return fail("invalidPolygonSides", "regular polygon sides must be an integer in 3..50", { sides: raw.sides });
      }
      if (vDist(raw.center, raw.firstVertex) <= 0) {
        return fail("invalidPolygonRadius", "regular polygon radius must be positive");
      }
      return {
        ok: true,
        spec: {
          center: vec(raw.center.x, raw.center.y),
          firstVertex: vec(raw.firstVertex.x, raw.firstVertex.y),
          sides: raw.sides,
          construction,
          reference,
        },
      };
    }
    case "rectangle": {
      if (!isFiniteVec(raw.firstCorner) || !isFiniteVec(raw.secondCorner)) {
        return fail("nonFiniteCoordinate", "rectangle corners must be finite");
      }
      if (raw.firstCorner.x === raw.secondCorner.x || raw.firstCorner.y === raw.secondCorner.y) {
        return fail("degenerateRectangle", "rectangle width and height must be non-zero", {
          firstCorner: raw.firstCorner,
          secondCorner: raw.secondCorner,
        });
      }
      return {
        ok: true,
        spec: {
          firstCorner: vec(raw.firstCorner.x, raw.firstCorner.y),
          secondCorner: vec(raw.secondCorner.x, raw.secondCorner.y),
          construction,
          reference,
        },
      };
    }
    case "text": {
      if (typeof raw.text !== "string" || raw.text.length === 0) {
        return fail("invalidTextContent", "text content must be a non-empty string");
      }
      if (raw.text.length > 250) return fail("textTooLong", "text must not exceed 250 characters");
      if (typeof raw.fontName !== "string" || raw.fontName.length === 0) {
        return fail("invalidTextFont", "text fontName must be a non-empty string");
      }
      if (!isFiniteNumber(raw.fontSize) || raw.fontSize <= 0) {
        return fail("invalidTextFontSize", "text font size must be finite and positive", { fontSize: raw.fontSize });
      }
      const placement = raw.placement;
      if (
        !placement ||
        !isFiniteVec(placement.origin) ||
        !isFiniteNumber(placement.width) ||
        !isFiniteNumber(placement.height) ||
        placement.width === 0 ||
        placement.height === 0 ||
        !isFiniteNumber(placement.rotation ?? 0)
      ) {
        return fail("invalidTextPlacement", "text placement transform must be finite and invertible", { placement });
      }
      if (raw.glyphContours !== undefined && !Array.isArray(raw.glyphContours)) {
        return fail("invalidTextGlyphs", "glyphContours must be an array when provided");
      }
      return {
        ok: true,
        spec: {
          text: raw.text,
          fontName: raw.fontName,
          fontSize: raw.fontSize,
          placement: {
            origin: vec(placement.origin.x, placement.origin.y),
            width: placement.width,
            height: placement.height,
            rotation: placement.rotation ?? 0,
          },
          glyphContours: (raw.glyphContours ?? []).map((contour) => ({
            closed: contour.closed === true,
            points: (contour.points ?? []).map((point) => vec(point.x, point.y)),
          })),
          construction,
          reference,
        },
      };
    }
    case "image": {
      const imageRef = raw.imageRef;
      if (!imageRef || typeof imageRef !== "object" || typeof imageRef.id !== "string" || imageRef.id.length === 0) {
        return fail("invalidImageReference", "image requires an image reference id");
      }
      if (imageRef.status !== "resolved") {
        return fail("unresolvedImageReference", "image reference must be resolved", { imageRef });
      }
      const placement = raw.placement;
      if (!placement || !isFiniteVec(placement.firstCorner) || !isFiniteVec(placement.secondCorner)) {
        return fail("nonInvertibleImagePlacement", "image placement corners must be finite");
      }
      if (placement.firstCorner.x === placement.secondCorner.x || placement.firstCorner.y === placement.secondCorner.y) {
        return fail("nonInvertibleImagePlacement", "image placement must be invertible");
      }
      if (placement.transform !== undefined) {
        const t = placement.transform;
        if (!t || !isFiniteNumber(t.a) || !isFiniteNumber(t.b) || !isFiniteNumber(t.c) || !isFiniteNumber(t.d)) {
          return fail("nonInvertibleImagePlacement", "image transform must be finite");
        }
        if (Math.abs(t.a * t.d - t.b * t.c) <= 0) {
          return fail("nonInvertibleImagePlacement", "image transform must be invertible");
        }
      }
      return {
        ok: true,
        spec: {
          imageRef: { id: imageRef.id, status: "resolved" },
          placement: {
            firstCorner: vec(placement.firstCorner.x, placement.firstCorner.y),
            secondCorner: vec(placement.secondCorner.x, placement.secondCorner.y),
            transform: placement.transform === undefined ? undefined : { ...placement.transform },
          },
          construction,
          reference,
        },
      };
    }
    case "polyline": {
      const points = Array.isArray(raw.points) ? raw.points : [];
      for (const [index, point] of points.entries()) {
        if (!isFiniteVec(point)) return fail("nonFinitePolylinePoint", "polyline point must be finite", { index });
      }
      const distinct = new Set(points.map((point) => `${point.x},${point.y}`));
      if (points.length < 2 || distinct.size < 2) {
        return fail("insufficientPolylinePoints", "polyline requires at least two distinct points", { count: points.length });
      }
      return {
        ok: true,
        spec: {
          points: points.map((point) => vec(point.x, point.y)),
          closed: raw.closed === true,
          constrained: raw.constrained === true,
          construction,
          reference,
        },
      };
    }
    default:
      return { ok: false, diagnostics: [diagnostic("unknownEntityKind", `unknown sketch entity kind ${kind}`, { kind })] };
  }
}

function positionsForKind(kind, spec) {
  switch (kind) {
    case "point":
      return { point: spec.position };
    case "line":
      return { start: spec.start, end: spec.end };
    case "circle":
      return { center: spec.center };
    case "arc":
      return {
        center: spec.center,
        start: vAdd(spec.center, vScale(vec(Math.cos(spec.startAngle), Math.sin(spec.startAngle)), spec.radius)),
        end: vAdd(spec.center, vScale(vec(Math.cos(spec.endAngle), Math.sin(spec.endAngle)), spec.radius)),
      };
    case "ellipse": {
      const axis = vec(Math.cos(spec.rotation), Math.sin(spec.rotation));
      const minor = vec(-Math.sin(spec.rotation), Math.cos(spec.rotation));
      return {
        center: spec.center,
        majorAxis: vAdd(spec.center, vScale(axis, spec.majorRadius)),
        minorAxis: vAdd(spec.center, vScale(minor, spec.minorRadius)),
      };
    }
    case "ellipticalArc": {
      const pointAt = (parameter) => {
        const angle = parameter * TAU;
        const axis = vec(Math.cos(spec.rotation), Math.sin(spec.rotation));
        const minor = vec(-Math.sin(spec.rotation), Math.cos(spec.rotation));
        return vAdd(
          spec.center,
          vAdd(vScale(axis, spec.majorRadius * Math.cos(angle)), vScale(minor, spec.minorRadius * Math.sin(angle))),
        );
      };
      return {
        center: spec.center,
        start: pointAt(spec.startParameter),
        end: pointAt(spec.endParameter),
      };
    }
    case "bezier":
      return Object.fromEntries(spec.controlPoints.map((point, index) => [`controlPoint[${index}]`, point]));
    case "fitSpline":
      return Object.fromEntries(spec.points.map((point, index) => [`fitPoint[${index}]`, point]));
    case "regularPolygon": {
      const radius = vDist(spec.center, spec.firstVertex);
      const start = Math.atan2(spec.firstVertex.y - spec.center.y, spec.firstVertex.x - spec.center.x);
      const positions = { center: spec.center };
      for (let index = 0; index < spec.sides; index += 1) {
        const angle = start + (index * TAU) / spec.sides;
        positions[`vertex[${index}]`] = vAdd(spec.center, vec(radius * Math.cos(angle), radius * Math.sin(angle)));
      }
      return positions;
    }
    case "rectangle": {
      const { firstCorner: a, secondCorner: b } = spec;
      return {
        "corner[0]": vec(a.x, a.y),
        "corner[1]": vec(b.x, a.y),
        "corner[2]": vec(b.x, b.y),
        "corner[3]": vec(a.x, b.y),
      };
    }
    case "text": {
      const { origin, width, height, rotation } = spec.placement;
      const local = [
        vec(0, 0),
        vec(width, 0),
        vec(width, height),
        vec(0, height),
      ];
      const positions = { anchor: vec(origin.x, origin.y) };
      local.forEach((point, index) => {
        positions[`corner[${index}]`] = vAdd(origin, vRotate(point, rotation));
      });
      return positions;
    }
    case "image": {
      const a = spec.placement.firstCorner;
      const b = spec.placement.secondCorner;
      return {
        "corner[0]": vec(a.x, a.y),
        "corner[1]": vec(b.x, a.y),
        "corner[2]": vec(b.x, b.y),
        "corner[3]": vec(a.x, b.y),
      };
    }
    case "polyline":
      return Object.fromEntries(spec.points.map((point, index) => [`vertex[${index}]`, point]));
    default:
      return {};
  }
}

function rolesForKind(kind, spec) {
  switch (kind) {
    case "point":
      return ["point"];
    case "line":
      return ["start", "end"];
    case "circle":
      return ["center"];
    case "arc":
      return ["center", "start", "end"];
    case "ellipse":
      return ["center", "majorAxis", "minorAxis"];
    case "ellipticalArc":
      return ["center", "start", "end"];
    case "bezier":
      return spec.controlPoints.map((_, index) => `controlPoint[${index}]`);
    case "fitSpline":
      return spec.points.map((_, index) => `fitPoint[${index}]`);
    case "regularPolygon":
      return ["center", ...Array.from({ length: spec.sides }, (_, index) => `vertex[${index}]`)];
    case "rectangle":
      return ["corner[0]", "corner[1]", "corner[2]", "corner[3]"];
    case "text":
      return ["anchor", "corner[0]", "corner[1]", "corner[2]", "corner[3]"];
    case "image":
      return ["corner[0]", "corner[1]", "corner[2]", "corner[3]"];
    case "polyline":
      return spec.points.map((_, index) => `vertex[${index}]`);
    default:
      return [];
  }
}

function generatedEdgeRoles(kind, spec) {
  if (kind === "rectangle" || kind === "regularPolygon") {
    const count = kind === "rectangle" ? 4 : spec.sides;
    return Array.from({ length: count }, (_, index) => `edge[${index}]`);
  }
  if (kind === "polyline") {
    const count = spec.closed ? spec.points.length : spec.points.length - 1;
    return Array.from({ length: count }, (_, index) => `edge[${index}]`);
  }
  if (kind === "text") {
    return spec.glyphContours.map((_, index) => `glyph[${index}]`);
  }
  return [];
}

function generatedEdgeVertexRoles(kind, spec, edgeIndex) {
  if (kind === "rectangle") {
    return [`corner[${edgeIndex}]`, `corner[${(edgeIndex + 1) % 4}]`];
  }
  if (kind === "regularPolygon") {
    return [`vertex[${edgeIndex}]`, `vertex[${(edgeIndex + 1) % spec.sides}]`];
  }
  if (kind === "polyline") {
    return [`vertex[${edgeIndex}]`, `vertex[${(edgeIndex + 1) % spec.points.length}]`];
  }
  return [];
}

/* ------------------------------------------------------------------------- */
/* Sketch document                                                           */
/* ------------------------------------------------------------------------- */

export class SketchDocument {
  constructor({
    identity = new SketchIdentityService(),
    sketchId = "sketch-1",
    revision = "sketch-rev-1",
    plane = "XY",
    unitSystem = "mm",
    externalRefs = [],
  } = {}) {
    this.identity = identity;
    this.sketchId = sketchId;
    this.revision = revision;
    this.plane = plane;
    this.unitSystem = unitSystem;
    this._entities = [];
    this._constraints = [];
    this._externalRefs = new Map();
    this._createdSeq = 0;
    for (const record of externalRefs) this.addExternalRef(record);
  }

  _nextCreatedSeq() {
    this._createdSeq += 1;
    return this._createdSeq;
  }

  addExternalRef(record) {
    if (!record || typeof record.key !== "string" || record.key.length === 0) {
      throw new TypeError("external ref requires a key");
    }
    this._externalRefs.set(record.key, deepFreeze(jsonClone(record)));
    return this._externalRefs.get(record.key);
  }

  externalRefCount() {
    return this._externalRefs.size;
  }

  /**
   * Add a sketch entity. Validation runs before any identity is allocated, so a
   * failed construction publishes no entity/vertex ids.
   */
  addEntity(kind, rawSpec = {}, options = {}) {
    const normalized = normalizeEntitySpec(kind, rawSpec);
    if (!normalized.ok) {
      return { status: "fail-closed", entity: null, diagnostics: normalized.diagnostics };
    }
    const spec = normalized.spec;
    const schema = KIND_SCHEMAS[kind];
    const entityId = this.identity.allocateEntityId(kind, options.name ?? "");
    const roles = rolesForKind(kind, spec);
    const positions = positionsForKind(kind, spec);
    const vertexSpecs = roles.map((role) => ({
      id: this.identity.allocateVertexId(entityId, role),
      role,
      position: positions[role] ?? vec(0, 0),
      origin: "user",
    }));

    const generatedRoles = generatedEdgeRoles(kind, spec);
    const generatedEdges = generatedRoles.map((role, index) => {
      const vertexRoles = generatedEdgeVertexRoles(kind, spec, index);
      return {
        id: this.identity.allocateCurveId(entityId, role),
        role,
        vertexIds: vertexRoles.map((vertexRole) => vertexSpecs.find((vertex) => vertex.role === vertexRole)?.id),
        origin: "constructor",
      };
    });
    if (["rectangle", "regularPolygon", "polyline"].includes(kind)) {
      for (const vertex of vertexSpecs) vertex.origin = "constructor";
    }

    const curveIds = [];
    if (["line", "arc", "circle", "ellipse", "ellipticalArc", "bezier", "fitSpline"].includes(kind)) {
      curveIds.push({ role: "curve", id: this.identity.allocateCurveId(entityId, "curve") });
    }
    if (kind === "text") {
      for (let index = 0; index < (spec.glyphContours ?? []).length; index += 1) {
        curveIds.push({ role: `glyph[${index}]`, id: this.identity.allocateCurveId(entityId, `glyph[${index}]`) });
      }
    }

    const construction = spec.construction === true;
    const entity = {
      id: entityId,
      kind,
      class: construction ? "construction" : schema.annotation ? "annotation" : "normal",
      annotation: schema.annotation,
      construction,
      reference: spec.reference,
      classification: construction ? "construction" : spec.reference ? "reference" : schema.annotation ? "annotation" : "normal",
      spec,
      vertexSpecs,
      curveIds,
      generatedEdges,
      generatedConstraints: [],
      origin: "user",
    };
    entity.profileEligibility = computeProfileEligibility(entity);
    entity.profileEligible = entity.profileEligibility.eligible;

    if (kind === "rectangle") {
      // Constructor auto-constraints are provenance metadata, not manual rows.
      const horizontalEdges = [0, 2];
      const verticalEdges = [1, 3];
      const makeAuto = (constraintKind, edgeIndex) => ({
        id: this.identity.allocateConstraintId(constraintKind, `${entityId}|auto|${edgeIndex}`),
        kind: constraintKind,
        bindings: deepFreeze([
          { ref: { kind: "entity", id: entityId }, role: `edge[${edgeIndex}]` },
        ]),
        origin: "constructor",
        createdSeq: this._nextCreatedSeq(),
      });
      entity.generatedConstraints = [
        ...horizontalEdges.map((index) => makeAuto("horizontal", index)),
        ...verticalEdges.map((index) => makeAuto("vertical", index)),
      ];
    }

    this._entities.push(entity);
    return { status: "ok", entity, diagnostics: [] };
  }

  entities() {
    return [...this._entities];
  }

  entityCount() {
    return this._entities.length;
  }

  getEntity(entityId) {
    return this._entities.find((entity) => entity.id === entityId) ?? null;
  }

  /**
   * Delete an entity and tombstone its entity/vertex/curve identities. IDs are
   * never reused; constraints that still bind a removed vertex resolve stale
   * and fail closed (they do not search for a nearest replacement).
   */
  removeEntity(entityId) {
    const index = this._entities.findIndex((entity) => entity.id === entityId);
    if (index < 0) {
      return { status: "fail-closed", diagnostics: [diagnostic("missingEntity", `unknown entity ${entityId}`, { entityId })] };
    }
    const [entity] = this._entities.splice(index, 1);
    this.identity.tombstone(entity.id);
    for (const vertex of entity.vertexSpecs) this.identity.tombstone(vertex.id);
    for (const curve of entity.curveIds) this.identity.tombstone(curve.id);
    return { status: "ok", entityId, diagnostics: [] };
  }

  findVertex(vertexId) {
    for (const entity of this._entities) {
      const vertex = entity.vertexSpecs.find((entry) => entry.id === vertexId);
      if (vertex) {
        return {
          entity,
          role: vertex.role,
          position: vertexPosition(entity, vertex.role),
          origin: vertex.origin,
        };
      }
    }
    return null;
  }

  vertices() {
    return this._entities.flatMap((entity) =>
      entity.vertexSpecs.map((vertex) => ({
        id: vertex.id,
        ownerEntityId: entity.id,
        role: vertex.role,
        position: vertexPosition(entity, vertex.role),
        origin: vertex.origin,
      })),
    );
  }

  moveVertex(vertexId, position) {
    if (!isFiniteVec(position)) {
      return { status: "fail-closed", diagnostics: [diagnostic("nonFiniteCoordinate", "vertex position must be finite")] };
    }
    for (const entity of this._entities) {
      const vertex = entity.vertexSpecs.find((entry) => entry.id === vertexId);
      if (!vertex) continue;
      const updated = setVertexPosition(entity, vertex.role, position);
      if (!updated) {
        return {
          status: "fail-closed",
          diagnostics: [diagnostic("immutableVertexRole", `role ${vertex.role} of ${entity.kind} cannot be moved directly`, { entityId: entity.id, role: vertex.role })],
        };
      }
      return { status: "ok", entityId: entity.id, role: vertex.role, diagnostics: [] };
    }
    return { status: "fail-closed", diagnostics: [diagnostic("missingVertex", `unknown vertex ${vertexId}`, { vertexId })] };
  }

  /**
   * Add a manual constraint. The binding tuple is persisted exactly as authored
   * and deep-frozen; no semantic rewriting or coordinate capture happens here.
   */
  addConstraint(kind, rawBindings = [], options = {}) {
    if (!MANUAL_CONSTRAINT_KINDS.includes(kind)) {
      return {
        status: "fail-closed",
        constraint: null,
        diagnostics: [diagnostic("unknownConstraintKind", `unknown manual constraint kind ${kind}`, { kind })],
      };
    }
    const row = CONSTRAINT_CATALOG_BY_KIND[kind];
    if (!Array.isArray(rawBindings) || rawBindings.length < row.minBindings || (row.maxBindings !== null && rawBindings.length > row.maxBindings)) {
      return {
        status: "fail-closed",
        constraint: null,
        diagnostics: [
          diagnostic("constraintCardinality", `constraint ${kind} expects ${row.minBindings}..${row.maxBindings ?? "*"} bindings`, {
            kind,
            count: Array.isArray(rawBindings) ? rawBindings.length : null,
          }),
        ],
      };
    }

    const normalizedBindings = [];
    for (const [index, rawBinding] of rawBindings.entries()) {
      const normalized = normalizeBinding(rawBinding, index);
      if (!normalized.ok) return { status: "fail-closed", constraint: null, diagnostics: normalized.diagnostics };
      normalizedBindings.push(normalized.binding);
    }

    const world = this.world();
    const semantics = validateConstraintSemantics(world, kind, normalizedBindings, options);
    if (!semantics.ok) return { status: "fail-closed", constraint: null, diagnostics: semantics.diagnostics };
    if (options.continuity !== undefined && !["tangent", "curvature", "flow"].includes(kind)) {
      return {
        status: "fail-closed",
        constraint: null,
        diagnostics: [diagnostic("continuityNotApplicable", `continuity is not applicable to ${kind}`, { kind })],
      };
    }

    const constraintId = this.identity.allocateConstraintId(kind, options.name ?? "");
    const constraint = {
      id: constraintId,
      kind,
      bindings: deepFreeze(normalizedBindings),
      origin: options.origin ?? "user",
      createdSeq: this._nextCreatedSeq(),
      semantics: semantics.semantics,
    };
    if (kind === "dimension") {
      if (!semantics.constraint?.dimension) {
        return {
          status: "fail-closed",
          constraint: null,
          diagnostics: [diagnostic("missingDimension", "dimension constraint did not produce an evaluated quantity")],
        };
      }
      constraint.dimension = jsonClone(semantics.constraint.dimension);
    }
    const warnings = [...(semantics.constraint?.warnings ?? [])];
    if (options.continuity !== undefined) constraint.continuity = options.continuity;
    else if (semantics.semantics?.continuity !== undefined) constraint.continuity = semantics.semantics.continuity;

    if (kind === "fix") {
      constraint.anchors = captureFixAnchors(world, normalizedBindings);
    }

    this._constraints.push(constraint);
    return { status: "ok", constraint, diagnostics: warnings };
  }

  constraints() {
    return [...this._constraints];
  }

  manualConstraintCount() {
    return this._constraints.filter((constraint) => constraint.origin !== "constructor").length;
  }

  getConstraint(constraintId) {
    return this._constraints.find((constraint) => constraint.id === constraintId) ?? null;
  }

  world() {
    return {
      sketchId: this.sketchId,
      revision: this.revision,
      plane: this.plane,
      unitSystem: this.unitSystem,
      identity: this.identity,
      entities: this._entities,
      constraints: this._constraints,
      externalRefs: this._externalRefs,
    };
  }

  designHash() {
    return `sketch-design-v1:${stableStringify({
      sketchId: this.sketchId,
      revision: this.revision,
      plane: this.plane,
      unitSystem: this.unitSystem,
      entities: this._entities.map((entity) => ({
        id: entity.id,
        kind: entity.kind,
        class: entity.class,
        reference: entity.reference,
        spec: entity.spec,
        vertices: entity.vertexSpecs.map((vertex) => ({ id: vertex.id, role: vertex.role, origin: vertex.origin })),
        curves: entity.curveIds.map((curve) => ({ role: curve.role, id: curve.id })),
        generatedEdges: entity.generatedEdges.map((edge) => ({ id: edge.id, role: edge.role, vertexIds: edge.vertexIds, origin: edge.origin })),
        generatedConstraints: entity.generatedConstraints.map((constraint) => ({
          id: constraint.id,
          kind: constraint.kind,
          role: constraint.bindings[0]?.role,
          origin: constraint.origin,
        })),
      })),
      constraints: this._constraints.map((constraint) => ({
        id: constraint.id,
        kind: constraint.kind,
        bindings: constraint.bindings,
        origin: constraint.origin,
        dimension: constraint.dimension,
        continuity: constraint.continuity,
        anchors: constraint.anchors,
        acceptedAsDriven: constraint.acceptedAsDriven === true,
      })),
      externalRefs: [...this._externalRefs.entries()],
    })}`;
  }

  serialize() {
    return {
      schemaVersion: 1,
      harness: "synthetic-sketch-domain",
      sketchId: this.sketchId,
      revision: this.revision,
      plane: this.plane,
      unitSystem: this.unitSystem,
      identity: this.identity.serialize(),
      entities: jsonClone(this._entities),
      constraints: jsonClone(this._constraints),
      externalRefs: [...this._externalRefs.entries()],
      createdSeq: this._createdSeq,
    };
  }

  static deserialize(state) {
    if (!state || state.schemaVersion !== 1 || state.harness !== "synthetic-sketch-domain") {
      throw new TypeError("unsupported sketch document state");
    }
    const identity = SketchIdentityService.restore(state.identity);
    const document = new SketchDocument({
      identity,
      sketchId: state.sketchId,
      revision: state.revision,
      plane: state.plane,
      unitSystem: state.unitSystem,
    });
    document._entities = jsonClone(state.entities ?? []);
    document._constraints = jsonClone(state.constraints ?? []);
    document._externalRefs = new Map((state.externalRefs ?? []).map(([key, value]) => [key, deepFreeze(jsonClone(value))]));
    document._createdSeq = state.createdSeq ?? 0;
    return document;
  }
}

export function computeProfileEligibility(entity) {
  if (entity.class === "construction" || entity.construction === true) {
    return { eligible: false, reason: "constructionExcluded", kindRule: false };
  }
  if (entity.reference && entity.reference.resolutionState !== "resolved") {
    return { eligible: false, reason: "externalReferenceUnresolved", kindRule: true };
  }
  const schema = KIND_SCHEMAS[entity.kind];
  if (!schema) return { eligible: false, reason: "unknownKind", kindRule: false };
  if (entity.kind === "image") {
    return { eligible: false, reason: "imageProfileRequiresExplicitSpec", kindRule: false };
  }
  if (entity.kind === "text") {
    return { eligible: true, reason: "textKindEligible", kindRule: true };
  }
  return { eligible: schema.profileEligibleByKind, reason: schema.profileReason, kindRule: schema.profileEligibleByKind };
}

export function vertexPosition(entity, role) {
  const positions = positionsForKind(entity.kind, entity.spec);
  return positions[role] ?? vec(0, 0);
}

function setVertexPosition(entity, role, position) {
  const p = vec(position.x, position.y);
  switch (entity.kind) {
    case "point":
      if (role !== "point") return false;
      entity.spec.position = p;
      return true;
    case "line":
      if (role === "start") entity.spec.start = p;
      else if (role === "end") entity.spec.end = p;
      else return false;
      return true;
    case "circle":
      if (role !== "center") return false;
      entity.spec.center = p;
      return true;
    case "arc":
      if (role !== "center") return false;
      entity.spec.center = p;
      return true;
    case "ellipse":
      if (role !== "center") return false;
      entity.spec.center = p;
      return true;
    case "ellipticalArc":
      if (role !== "center") return false;
      entity.spec.center = p;
      return true;
    case "bezier": {
      const match = /^controlPoint\[(\d+)\]$/.exec(role);
      if (!match) return false;
      entity.spec.controlPoints[Number(match[1])] = p;
      return true;
    }
    case "fitSpline": {
      const match = /^fitPoint\[(\d+)\]$/.exec(role);
      if (!match) return false;
      entity.spec.points[Number(match[1])] = p;
      return true;
    }
    case "regularPolygon":
      if (role !== "center") return false;
      entity.spec.center = p;
      return true;
    case "text":
      if (role !== "anchor") return false;
      entity.spec.placement.origin = p;
      return true;
    case "polyline": {
      const match = /^vertex\[(\d+)\]$/.exec(role);
      if (!match) return false;
      entity.spec.points[Number(match[1])] = p;
      return true;
    }
    default:
      return false;
  }
}

function captureFixAnchors(world, bindings) {
  const anchors = { vertices: {}, entities: {} };
  for (const binding of bindings) {
    if (binding.ref.kind === "vertex") {
      const found = findVertexInWorld(world, binding.ref.id);
      if (found) anchors.vertices[binding.ref.id] = jsonClone(found.position);
    } else if (binding.ref.kind === "entity") {
      const entity = findEntityInWorld(world, binding.ref.id);
      if (entity) {
        anchors.entities[entity.id] = {
          spec: jsonClone(entity.spec),
          vertices: Object.fromEntries(
            entity.vertexSpecs.map((vertex) => [vertex.id, jsonClone(vertexPosition(entity, vertex.role))]),
          ),
        };
      }
    }
  }
  return anchors;
}

/* ------------------------------------------------------------------------- */
/* Constraint catalog (§3.5.2)                                               */
/* ------------------------------------------------------------------------- */

function catalogRow(kind, minBindings, maxBindings, extra = {}) {
  return Object.freeze({
    kind,
    minBindings,
    maxBindings,
    section: "ONSHAPE-PART-STUDIO-INTERFACE-SPEC §3.5.2",
    ...extra,
  });
}

export const CONSTRAINT_CATALOG = Object.freeze([
  catalogRow("coincident", 2, null, { pairs: true, semantics: "point-to-point/entity-support coincidence" }),
  catalogRow("concentric", 2, 2, { semantics: "circle/arc centers coincide" }),
  catalogRow("curvature", 2, 2, { continuity: "G2", semantics: "G2 curvature continuity" }),
  catalogRow("equal", 2, 2, { semantics: "equal lengths or equal radii" }),
  catalogRow("fix", 1, 1, { semantics: "anchored point/entity" }),
  catalogRow("flow", 2, 2, { continuity: "G3", semantics: "G3 flow continuity (control points required)" }),
  catalogRow("horizontal", 1, 2, { semantics: "line horizontal or point pair horizontal" }),
  catalogRow("midpoint", 2, 3, { semantics: "point at line/arc midpoint or 3-point midpoint" }),
  catalogRow("normal", 2, 2, { semantics: "line normal to curve, or curve normal to plane" }),
  catalogRow("parallel", 2, null, { semantics: "lines parallel" }),
  catalogRow("perpendicular", 2, 2, { semantics: "lines perpendicular" }),
  catalogRow("pierce", 2, 2, { semantics: "point/curve at sketch-plane/external-curve intersection" }),
  catalogRow("symmetric", 3, 3, { semantics: "same-kind entities symmetric about axis/plane/edge" }),
  catalogRow("tangent", 2, 2, { continuity: "G1", semantics: "G1 tangency at named roles" }),
  catalogRow("vertical", 1, 2, { semantics: "line vertical or point pair vertical" }),
  catalogRow("dimension", 1, 3, { kind: "dimension", value: true, semantics: "dimension subfamily with ExprWithUnits + driving state" }),
]);

export const CONSTRAINT_CATALOG_BY_KIND = Object.freeze(
  Object.fromEntries(CONSTRAINT_CATALOG.map((row) => [row.kind, row])),
);

export const DIMENSION_SUBFAMILY_SPECS = Object.freeze({
  horizontal: { dimension: "length", bindings: "twoVertices" },
  vertical: { dimension: "length", bindings: "twoVertices" },
  minimumDistance: { dimension: "length", bindings: "twoEntities" },
  angle: { dimension: "angle", bindings: "twoLines" },
  diameter: { dimension: "length", bindings: "circleOrArc" },
  radius: { dimension: "length", bindings: "circleOrArc" },
  arcLength: { dimension: "length", bindings: "arcOnly" },
  splinePoint: { dimension: "length", bindings: "twoSplineVertices" },
  sketchToPlane: { dimension: "length", bindings: "vertexExternalPlane" },
  centerline: { dimension: "length", bindings: "twoEntitiesCenterline" },
});

const LENGTH_UNITS = Object.freeze({ mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 });
const ANGLE_UNITS = Object.freeze({ deg: Math.PI / 180, rad: 1 });

/**
 * Evaluate a tiny ExprWithUnits reference form. This is deliberately not the
 * ADR-MAP-04 expression engine; it only proves that the sketch contract carries
 * a nominal evaluated Quantity distinct from modeling Tolerance.
 */
export function evaluateDimensionExpression(expr) {
  if (!expr || typeof expr !== "object" || Array.isArray(expr)) {
    return { status: "fail-closed", diagnostics: [diagnostic("missingDimensionExpression", "dimension expression is required")] };
  }
  let value;
  let unit;
  if (typeof expr.expression === "string") {
    const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([a-zA-Z]+)$/.exec(expr.expression.trim());
    if (!match) {
      return { status: "fail-closed", diagnostics: [diagnostic("invalidDimensionExpression", `cannot evaluate expression ${expr.expression}`, { expression: expr.expression })] };
    }
    value = Number(match[1]);
    unit = match[2];
  } else {
    value = expr.value;
    unit = expr.unit;
  }
  if (!isFiniteNumber(value)) {
    return { status: "fail-closed", diagnostics: [diagnostic("invalidDimensionExpression", "dimension value must be finite", { value })] };
  }
  if (typeof unit !== "string" || (!LENGTH_UNITS[unit] && !ANGLE_UNITS[unit])) {
    return { status: "fail-closed", diagnostics: [diagnostic("invalidDimensionUnit", `unsupported unit ${unit}`, { unit })] };
  }
  const dimension = LENGTH_UNITS[unit] !== undefined ? "length" : "angle";
  const canonical = value * (dimension === "length" ? LENGTH_UNITS[unit] : ANGLE_UNITS[unit]);
  return {
    status: "ok",
    quantity: {
      value: canonical,
      dimension,
      unit,
      displayValue: value,
      displayUnit: unit,
    },
    diagnostics: [],
  };
}

function normalizeBinding(raw, index) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, diagnostics: [diagnostic("invalidBinding", `binding ${index} must be an object`, { index })] };
  }
  for (const key of Object.keys(raw)) {
    if (/handle|slvs|workplane/i.test(key)) {
      return {
        ok: false,
        diagnostics: [diagnostic("backendSpecificHandle", `binding ${index} carries backend-specific key ${key}`, { index, key })],
      };
    }
  }
  if (typeof raw.role !== "string" || raw.role.length === 0) {
    return { ok: false, diagnostics: [diagnostic("missingRoleBinding", `binding ${index} requires a persistent role`, { index })] };
  }
  const ref = raw.ref;
  if (!ref || typeof ref !== "object" || Array.isArray(ref)) {
    return { ok: false, diagnostics: [diagnostic("invalidBinding", `binding ${index} requires a ref`, { index })] };
  }
  for (const key of Object.keys(ref)) {
    if (/handle|slvs|workplane/i.test(key)) {
      return {
        ok: false,
        diagnostics: [diagnostic("backendSpecificHandle", `binding ${index} carries backend-specific key ${key}`, { index, key })],
      };
    }
  }
  const side = raw.side === undefined ? undefined : String(raw.side);
  if (ref.kind === "external") {
    const external = ref.ref;
    if (!external || typeof external !== "object" || typeof external.kind !== "string" || typeof external.id !== "string") {
      return { ok: false, diagnostics: [diagnostic("invalidExternalBinding", `binding ${index} requires external {kind,id,revision}`, { index })] };
    }
    if (typeof external.revision !== "string" || external.revision.length === 0) {
      return { ok: false, diagnostics: [diagnostic("missingExternalRevision", `binding ${index} must pin an external revision`, { index })] };
    }
    return {
      ok: true,
      binding: {
        ref: { kind: "external", ref: { kind: external.kind, id: external.id, revision: external.revision } },
        role: raw.role,
        side,
      },
    };
  }
  if (!["entity", "vertex", "origin"].includes(ref.kind)) {
    return { ok: false, diagnostics: [diagnostic("unknownBindingKind", `binding ${index} has unknown ref kind ${ref.kind}`, { index, kind: ref.kind })] };
  }
  if (ref.kind === "origin") {
    return { ok: true, binding: { ref: { kind: "origin" }, role: raw.role, side } };
  }
  if (typeof ref.id !== "string" || ref.id.length === 0) {
    return {
      ok: false,
      diagnostics: [
        diagnostic("nonPersistentBindingId", `binding ${index} requires a persistent string id (no numeric/kernel handles)`, {
          index,
          id: ref.id,
        }),
      ],
    };
  }
  return { ok: true, binding: { ref: { kind: ref.kind, id: ref.id }, role: raw.role, side } };
}

function findEntityInWorld(world, entityId) {
  return world.entities.find((entity) => entity.id === entityId) ?? null;
}

function findVertexInWorld(world, vertexId) {
  for (const entity of world.entities) {
    const vertex = entity.vertexSpecs.find((entry) => entry.id === vertexId);
    if (vertex) {
      return { entity, vertex, role: vertex.role, position: vertexPosition(entity, vertex.role) };
    }
  }
  return null;
}

function bindingEntity(world, binding) {
  if (binding.ref.kind !== "entity") return null;
  return findEntityInWorld(world, binding.ref.id);
}

function bindingVertex(world, binding) {
  if (binding.ref.kind !== "vertex") return null;
  return findVertexInWorld(world, binding.ref.id);
}

function externalKey(ref) {
  return `${ref.kind}:${ref.id}@${ref.revision}`;
}

function bindingExternal(world, binding) {
  if (binding.ref.kind !== "external") return null;
  return world.externalRefs.get(externalKey(binding.ref.ref)) ?? null;
}

function entityKindOfBinding(world, binding) {
  if (binding.ref.kind === "entity") return bindingEntity(world, binding)?.kind ?? null;
  if (binding.ref.kind === "vertex") return bindingVertex(world, binding)?.entity.kind ?? null;
  if (binding.ref.kind === "external") return `external:${binding.ref.ref.kind}`;
  return "origin";
}

function validateConstraintSemantics(world, kind, bindings, options) {
  const fail = (code, message, extra = {}) => ({ ok: false, diagnostics: [diagnostic(code, message, { kind, ...extra })] });
  const kinds = bindings.map((binding) => entityKindOfBinding(world, binding));

  // Every persistent binding must resolve exactly once at creation.
  for (const [index, binding] of bindings.entries()) {
    if (binding.ref.kind === "entity") {
      const entity = bindingEntity(world, binding);
      if (!entity || world.identity.isTombstoned(binding.ref.id)) {
        return fail("missingEntityBinding", `binding ${index} names a missing entity`, { index, id: binding.ref.id });
      }
    } else if (binding.ref.kind === "vertex") {
      const vertex = bindingVertex(world, binding);
      if (!vertex || world.identity.isTombstoned(binding.ref.id)) {
        return fail("staleVertexBinding", `binding ${index} names a missing vertex`, { index, id: binding.ref.id });
      }
    } else if (binding.ref.kind === "external") {
      const record = bindingExternal(world, binding);
      if (!record) {
        return fail("unresolvedExternalReference", `binding ${index} names an unresolved external reference`, {
          index,
          key: externalKey(binding.ref.ref),
        });
      }
      if (record.resolutionState === "ambiguous") {
        return fail("ambiguousExternalReference", `binding ${index} external reference is ambiguous`, { index });
      }
      if (record.resolutionState !== "resolved") {
        return fail("unresolvedExternalReference", `binding ${index} external reference is not resolved`, { index });
      }
    }
  }

  if (kind === "continuity" || CONTINUITY_LEVELS.includes(kind)) {
    return fail("unknownConstraintKind", "continuity is a constraint property, not a constraint kind", { kind });
  }

  switch (kind) {
    case "coincident": {
      if (bindings.length < 2) return fail("constraintCardinality", "coincident requires at least two bindings");
      const [first, second] = bindings;
      const firstIsVertex = first.ref.kind === "vertex";
      const secondIsVertex = second.ref.kind === "vertex";
      const secondIsEntity = second.ref.kind === "entity";
      if (!firstIsVertex && !secondIsVertex) return fail("coincidentNeedsPoint", "coincident needs at least one point binding");
      if (!secondIsVertex && !(secondIsEntity && ["line", "arc", "circle"].includes(kinds[1]))) {
        return fail("coincidentSupportUnsupported", `coincident cannot bind to ${kinds[1]}`, { targetKind: kinds[1] });
      }
      return {
        ok: true,
        semantics: {
          kind,
          pairs: bindings.length === 2 ? [[0, 1]] : [],
          supportsInfiniteLine: secondIsEntity && kinds[1] === "line",
          roles: bindings.map((binding) => binding.role),
        },
      };
    }
    case "concentric": {
      if (kinds.some((entry) => !["circle", "arc"].includes(entry))) {
        return fail("concentricKindMismatch", "concentric binds a circle and an arc", { kinds });
      }
      if (bindings.some((binding) => binding.role !== "center")) {
        return fail("invalidRoleBinding", "concentric requires center roles", { roles: bindings.map((binding) => binding.role) });
      }
      return { ok: true, semantics: { kind, roles: ["center", "center"], centerRoles: true } };
    }
    case "curvature": {
      if (kinds.some((entry) => !["line", "arc", "circle", "bezier", "fitSpline"].includes(entry))) {
        return fail("curvatureKindMismatch", "curvature requires compatible curves", { kinds });
      }
      const continuity = options.continuity ?? "G2";
      if (continuity !== "G2") return fail("continuityKindMismatch", "curvature is G2 continuity", { continuity });
      return { ok: true, semantics: { kind, continuity: "G2" }, continuity: "G2" };
    }
    case "equal": {
      const bothLines = kinds.length === 2 && kinds.every((entry) => entry === "line");
      const bothRadial = kinds.length === 2 && kinds.every((entry) => ["circle", "arc"].includes(entry));
      if (!bothLines && !bothRadial) {
        return fail("equalIncompatibleKinds", "equal binds two lines or two circle/arc entities", { kinds });
      }
      return { ok: true, semantics: { kind, measure: bothLines ? "length" : "radius" } };
    }
    case "fix": {
      if (bindings.length !== 1) return fail("constraintCardinality", "fix binds exactly one entity or vertex");
      return { ok: true, semantics: { kind, anchor: "creation-time" } };
    }
    case "flow": {
      const curves = bindings.filter((binding) => ["bezier", "fitSpline"].includes(entityKindOfBinding(world, binding)));
      const adequate = curves.some((binding) => {
        const entity = binding.ref.kind === "entity" ? bindingEntity(world, binding) : bindingVertex(world, binding)?.entity;
        if (!entity) return false;
        if (entity.kind === "bezier") return entity.spec.controlPoints.length >= 4;
        if (entity.kind === "fitSpline") return entity.spec.points.length >= 4;
        return false;
      });
      if (!adequate) {
        return fail("insufficientFlowControlPoints", "flow G3 requires at least one spline with enough control points");
      }
      const continuity = options.continuity ?? "G3";
      if (continuity !== "G3") return fail("continuityKindMismatch", "flow is G3 continuity", { continuity });
      return { ok: true, semantics: { kind, continuity: "G3" }, continuity: "G3" };
    }
    case "horizontal":
    case "vertical": {
      const lineBinding = bindings.length === 1 && kinds[0] === "line";
      const pointPair = bindings.length === 2 && kinds.every((entry) => ["point", "line"].includes(entry));
      if (!lineBinding && !pointPair) {
        return fail(`${kind}KindMismatch`, `${kind} binds a line or two points`, { kinds });
      }
      return { ok: true, semantics: { kind, form: lineBinding ? "line" : "pointPair" } };
    }
    case "midpoint": {
      if (bindings.length === 2) {
        if (!["point", "line", "arc"].includes(kinds[0]) || !["line", "arc"].includes(kinds[1])) {
          return fail("midpointKindMismatch", "midpoint binds a point to a line or arc", { kinds });
        }
        return { ok: true, semantics: { kind, form: "pointEntity", roles: bindings.map((binding) => binding.role) } };
      }
      if (bindings.length === 3 && kinds.every((entry) => entry === "point")) {
        return { ok: true, semantics: { kind, form: "threePoint" } };
      }
      return fail("midpointKindMismatch", "midpoint binds a point to a line/arc or three points", { kinds });
    }
    case "normal": {
      const planeBinding = bindings.find((binding) => binding.ref.kind === "external" && binding.ref.ref.kind === "plane");
      if (planeBinding) {
        return {
          ok: true,
          semantics: { kind, variant: "curvePlane", roles: bindings.map((binding) => binding.role) },
        };
      }
      if (kinds.length === 2 && kinds.includes("line") && kinds.some((entry) => ["arc", "circle", "bezier", "fitSpline", "ellipse"].includes(entry))) {
        return { ok: true, semantics: { kind, variant: "lineCurve", roles: bindings.map((binding) => binding.role) } };
      }
      return fail("normalKindMismatch", "normal binds line+curve or curve+plane", { kinds });
    }
    case "parallel":
    case "perpendicular": {
      if (bindings.length < 2 || kinds.some((entry) => entry !== "line")) {
        return fail(`${kind}KindMismatch`, `${kind} binds at least two lines`, { kinds });
      }
      return { ok: true, semantics: { kind, roles: bindings.map((binding) => binding.role) } };
    }
    case "pierce": {
      const external = bindings.find((binding) => binding.ref.kind === "external" && binding.ref.ref.kind === "curve");
      if (!external) return fail("pierceNeedsExternalCurve", "pierce requires an external curve binding");
      return { ok: true, semantics: { kind, externalRef: external.ref.ref, roles: bindings.map((binding) => binding.role) } };
    }
    case "symmetric": {
      if (bindings.length !== 3) return fail("constraintCardinality", "symmetric binds two entities and an axis");
      const axis = bindings[2];
      const axisKind = axis.ref.kind === "external" ? `external:${axis.ref.ref.kind}` : entityKindOfBinding(world, axis);
      if (!["line", "external:plane", "external:edge"].includes(axisKind)) {
        return fail("symmetricAxisUnsupported", "symmetric axis must be a line, plane, or edge", { axisKind });
      }
      if (kinds[0] !== kinds[1]) return fail("symmetricKindMismatch", "symmetric entities must be the same kind", { kinds });
      return { ok: true, semantics: { kind, entityKind: kinds[0], axisKind, roles: bindings.map((binding) => binding.role) } };
    }
    case "tangent": {
      const continuity = options.continuity ?? "G1";
      if (continuity !== "G1") return fail("continuityKindMismatch", "tangent is G1 continuity", { continuity });
      const compatible = kinds.every((entry) => ["line", "arc", "circle", "bezier", "fitSpline", "ellipse", "ellipticalArc"].includes(entry));
      if (!compatible) return fail("tangentKindMismatch", "tangent binds compatible curves", { kinds });
      return { ok: true, semantics: { kind, continuity: "G1", roles: bindings.map((binding) => binding.role) }, continuity: "G1" };
    }
    case "dimension": {
      return validateDimensionConstraint(world, bindings, options);
    }
    default:
      return fail("unknownConstraintKind", `unknown constraint kind ${kind}`, { kind });
  }
}

function validateDimensionConstraint(world, bindings, options) {
  const fail = (code, message, extra = {}) => ({ ok: false, diagnostics: [diagnostic(code, message, { kind: "dimension", ...extra })] });
  const dimension = options.dimension;
  if (!dimension || typeof dimension !== "object") {
    return fail("missingDimension", "dimension constraint requires a dimension object");
  }
  if (!DIMENSION_SUBFAMILIES.includes(dimension.subfamily)) {
    return fail("unknownDimensionSubfamily", `unknown dimension subfamily ${dimension.subfamily}`, { subfamily: dimension.subfamily });
  }
  if (typeof dimension.driving !== "boolean") {
    return fail("missingDrivingState", "dimension requires an explicit driving/driven state");
  }
  const quantity = evaluateDimensionExpression(dimension.expr);
  if (quantity.status !== "ok") {
    return { ok: false, diagnostics: quantity.diagnostics };
  }
  const spec = DIMENSION_SUBFAMILY_SPECS[dimension.subfamily];
  if (quantity.quantity.dimension !== spec.dimension) {
    return fail("dimensionQuantityDimensionMismatch", `dimension subfamily ${dimension.subfamily} requires ${spec.dimension}`, {
      expected: spec.dimension,
      actual: quantity.quantity.dimension,
    });
  }
  const kinds = bindings.map((binding) => entityKindOfBinding(world, binding));
  const requireCount = (min, max = min) => bindings.length >= min && bindings.length <= max;
  const verticesOnly = () => bindings.every((binding) => binding.ref.kind === "vertex");
  const entitiesOnly = () => bindings.every((binding) => binding.ref.kind === "entity");

  switch (dimension.subfamily) {
    case "horizontal":
    case "vertical":
      if (!requireCount(2) || !verticesOnly()) return fail("dimensionEntityKindMismatch", `${dimension.subfamily} binds two named points`, { kinds });
      break;
    case "minimumDistance":
      if (!requireCount(2) || !entitiesOnly()) return fail("dimensionEntityKindMismatch", "minimumDistance binds two named entities", { kinds });
      break;
    case "angle": {
      if (!requireCount(2) || kinds.some((entry) => entry !== "line")) {
        return fail("dimensionEntityKindMismatch", "angle binds two named lines", { kinds });
      }
      if (!["acute", "obtuse", "directed"].includes(dimension.branch)) {
        return fail("ambiguousAngleBranch", "angle dimension requires an explicit branch", { branch: dimension.branch });
      }
      const angle = quantity.quantity.value;
      if (dimension.branch === "acute" && !(angle > 0 && angle <= Math.PI / 2)) {
        return fail("ambiguousAngleBranch", "acute branch requires 0 < angle <= 90 deg", { angle });
      }
      if (dimension.branch === "obtuse" && !(angle > Math.PI / 2 && angle < Math.PI)) {
        return fail("ambiguousAngleBranch", "obtuse branch requires 90 < angle < 180 deg", { angle });
      }
      if (dimension.branch === "directed" && !(angle > 0 && angle < TAU)) {
        return fail("ambiguousAngleBranch", "directed branch requires 0 < angle < 360 deg", { angle });
      }
      break;
    }
    case "diameter":
    case "radius":
    case "arcLength":
      if (!requireCount(1) || !entitiesOnly()) {
        return fail("dimensionEntityKindMismatch", `${dimension.subfamily} binds one named entity`, { kinds });
      }
      if (dimension.subfamily === "arcLength" && kinds[0] !== "arc") {
        return fail("dimensionEntityKindMismatch", "arcLength binds an arc", { kinds });
      }
      if (dimension.subfamily !== "arcLength" && !["circle", "arc"].includes(kinds[0])) {
        return fail("dimensionEntityKindMismatch", `${dimension.subfamily} binds a circle or arc`, { kinds });
      }
      if (!(quantity.quantity.value > 0)) return fail("invalidDimensionValue", "radius/diameter/arc length must be positive");
      break;
    case "splinePoint": {
      if (!requireCount(2) || !verticesOnly()) return fail("dimensionEntityKindMismatch", "splinePoint binds two persistent spline points", { kinds });
      const owners = bindings.map((binding) => bindingVertex(world, binding)?.entity.kind);
      if (owners.some((entry) => !["bezier", "fitSpline"].includes(entry))) {
        return fail("dimensionEntityKindMismatch", "splinePoint vertices must belong to a spline/Bezier", { owners });
      }
      break;
    }
    case "sketchToPlane": {
      const external = bindings.find((binding) => binding.ref.kind === "external" && binding.ref.ref.kind === "plane");
      const vertexBinding = bindings.find((binding) => binding.ref.kind === "vertex");
      if (!requireCount(2) || !external || !vertexBinding) {
        return fail("dimensionEntityKindMismatch", "sketchToPlane binds a point and an external plane", { kinds });
      }
      break;
    }
    case "centerline": {
      if (!requireCount(3) || kinds[2] !== "line") {
        return fail("dimensionEntityKindMismatch", "centerline binds two entities through a named construction line", { kinds });
      }
      if (kinds[0] !== kinds[1]) return fail("dimensionEntityKindMismatch", "centerline entities must be the same kind", { kinds });
      const centerlineEntity = bindingEntity(world, bindings[2]);
      if (!centerlineEntity || centerlineEntity.class !== "construction") {
        return fail("centerlineNotConstruction", "centerline binding must be a construction line");
      }
      break;
    }
    default:
      break;
  }

  if (!(quantity.quantity.value > 0) && ["horizontal", "vertical", "minimumDistance"].includes(dimension.subfamily)) {
    return fail("invalidDimensionValue", `${dimension.subfamily} dimension must be positive`);
  }

  let tolerance = dimension.tolerance;
  const warnings = [];
  if (tolerance !== undefined && dimension.subfamily === "arcLength") {
    // Arc length is a length measurement; modeling Tolerance is not applicable
    // and must be rejected rather than silently attached.
    warnings.push(diagnostic("toleranceNotApplicable", "modeling Tolerance is not applicable to arc-length dimensions", {
      subfamily: dimension.subfamily,
    }));
    tolerance = undefined;
  }

  return {
    ok: true,
    semantics: {
      kind: "dimension",
      subfamily: dimension.subfamily,
      dimension: quantity.quantity.dimension,
      bindingKinds: kinds,
      roles: bindings.map((binding) => binding.role),
    },
    constraint: {
      dimension: {
        subfamily: dimension.subfamily,
        expr: jsonClone(dimension.expr),
        driving: dimension.driving,
        branch: dimension.branch,
        evaluated: quantity.quantity,
        tolerance: tolerance === undefined ? undefined : jsonClone(tolerance),
      },
      warnings,
    },
  };
}

/* ------------------------------------------------------------------------- */
/* Constraint binding resolution (creation-time persistence, no rebinding)   */
/* ------------------------------------------------------------------------- */

export function resolveConstraintBindings(world, constraint) {
  const resolved = [];
  const diagnostics = [];
  for (const [index, binding] of constraint.bindings.entries()) {
    if (binding.ref.kind === "entity") {
      const entity = findEntityInWorld(world, binding.ref.id);
      if (!entity || world.identity?.isTombstoned?.(binding.ref.id)) {
        diagnostics.push(diagnostic("staleEntityBinding", `entity binding ${binding.ref.id} is stale`, {
          index,
          expectedEntityId: binding.ref.id,
          preventedRebind: true,
        }));
        return { status: "stale", resolved: [], diagnostics };
      }
      resolved.push({ kind: "entity", entity, binding });
    } else if (binding.ref.kind === "vertex") {
      const vertex = findVertexInWorld(world, binding.ref.id);
      if (!vertex || world.identity?.isTombstoned?.(binding.ref.id)) {
        diagnostics.push(diagnostic("staleVertexBinding", `vertex binding ${binding.ref.id} is stale`, {
          index,
          expectedVertexId: binding.ref.id,
          preventedRebind: true,
        }));
        return { status: "stale", resolved: [], diagnostics };
      }
      resolved.push({ kind: "vertex", ...vertex, binding });
    } else if (binding.ref.kind === "external") {
      const record = bindingExternal(world, binding);
      if (!record) {
        diagnostics.push(diagnostic("unresolvedExternalReference", `external binding ${externalKey(binding.ref.ref)} is stale`, {
          index,
          key: externalKey(binding.ref.ref),
          preventedRebind: true,
        }));
        return { status: "stale", resolved: [], diagnostics };
      }
      if (record.resolutionState === "ambiguous") {
        diagnostics.push(diagnostic("ambiguousExternalReference", `external binding ${record.key} is ambiguous`, { index }));
        return { status: "ambiguous", resolved: [], diagnostics };
      }
      if (record.resolutionState !== "resolved") {
        diagnostics.push(diagnostic("unresolvedExternalReference", `external binding ${record.key} is unresolved`, { index }));
        return { status: "stale", resolved: [], diagnostics };
      }
      resolved.push({ kind: "external", record, binding });
    } else if (binding.ref.kind === "origin") {
      resolved.push({ kind: "origin", position: vec(0, 0), binding });
    } else {
      diagnostics.push(diagnostic("unknownBindingKind", `unknown binding kind ${binding.ref.kind}`, { index }));
      return { status: "unsupported", resolved: [], diagnostics };
    }
  }
  return { status: "resolved", resolved, diagnostics: [] };
}

/* ------------------------------------------------------------------------- */
/* Geometry sampling and profile extraction                                  */
/* ------------------------------------------------------------------------- */

function sampleLine(a, b) {
  return [vec(a.x, a.y), vec(b.x, b.y)];
}

function sampleArc(spec, count = 48) {
  const points = [];
  for (let index = 0; index <= count; index += 1) {
    const t = index / count;
    const angle = spec.startAngle + (spec.endAngle - spec.startAngle) * t;
    points.push(vAdd(spec.center, vec(spec.radius * Math.cos(angle), spec.radius * Math.sin(angle))));
  }
  return points;
}

function sampleEllipse(spec, count = 64) {
  const points = [];
  const axis = vec(Math.cos(spec.rotation), Math.sin(spec.rotation));
  const minor = vec(-Math.sin(spec.rotation), Math.cos(spec.rotation));
  for (let index = 0; index <= count; index += 1) {
    const angle = (index / count) * TAU;
    points.push(vAdd(
      spec.center,
      vAdd(vScale(axis, spec.majorRadius * Math.cos(angle)), vScale(minor, spec.minorRadius * Math.sin(angle))),
    ));
  }
  return points;
}

function sampleEllipticalArc(spec, count = 48) {
  const points = [];
  const axis = vec(Math.cos(spec.rotation), Math.sin(spec.rotation));
  const minor = vec(-Math.sin(spec.rotation), Math.cos(spec.rotation));
  for (let index = 0; index <= count; index += 1) {
    const t = spec.startParameter + (spec.endParameter - spec.startParameter) * (index / count);
    const angle = t * TAU;
    points.push(vAdd(
      spec.center,
      vAdd(vScale(axis, spec.majorRadius * Math.cos(angle)), vScale(minor, spec.minorRadius * Math.sin(angle))),
    ));
  }
  return points;
}

function sampleBezier(controlPoints, count = 24) {
  const points = [];
  for (let index = 0; index <= count; index += 1) {
    const t = index / count;
    const work = controlPoints.map((point) => vec(point.x, point.y));
    for (let level = 1; level < work.length; level += 1) {
      for (let inner = 0; inner < work.length - level; inner += 1) {
        work[inner] = vec(
          work[inner].x + (work[inner + 1].x - work[inner].x) * t,
          work[inner].y + (work[inner + 1].y - work[inner].y) * t,
        );
      }
    }
    points.push(work[0]);
  }
  return points;
}

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return vec(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  );
}

function sampleFitSpline(points, closed, perSegment = 16) {
  if (points.length < 2) return points.map((point) => vec(point.x, point.y));
  const controls = closed && vDist(points[0], points[points.length - 1]) > 0
    ? [...points, points[0]]
    : points;
  const sampled = [];
  const count = controls.length;
  for (let index = 0; index < count - 1; index += 1) {
    const p0 = controls[Math.max(0, index - 1)];
    const p1 = controls[index];
    const p2 = controls[index + 1];
    const p3 = controls[Math.min(count - 1, index + 2)];
    for (let step = 0; step < perSegment; step += 1) {
      sampled.push(catmullRomPoint(p0, p1, p2, p3, step / perSegment));
    }
  }
  sampled.push(vec(controls[count - 1].x, controls[count - 1].y));
  return sampled;
}

function segmentPolyline(points) {
  return points.map((point) => vec(point.x, point.y));
}

function entityNormalProfileRejection(entity) {
  if (entity.kind === "line" && vDist(entity.spec.start, entity.spec.end) <= CLOSURE_TOLERANCE) {
    return diagnostic("degenerateLine", "normal line has coincident endpoints and creates no profile edge", { entityId: entity.id });
  }
  if (entity.kind === "polyline") {
    for (let index = 0; index < entity.spec.points.length - 1; index += 1) {
      if (vDist(entity.spec.points[index], entity.spec.points[index + 1]) <= CLOSURE_TOLERANCE) {
        return diagnostic("degenerateSegment", "polyline contains a zero-length segment", { entityId: entity.id, index });
      }
    }
    if (entity.spec.closed && vDist(entity.spec.points[0], entity.spec.points[entity.spec.points.length - 1]) <= CLOSURE_TOLERANCE) {
      return diagnostic("degenerateSegment", "closed polyline repeats its first point as the last point", { entityId: entity.id });
    }
  }
  return null;
}

function textGlyphLoops(entity, identity) {
  const rejected = [];
  const loops = [];
  const contours = entity.spec.glyphContours ?? [];
  if (contours.length === 0) {
    rejected.push(diagnostic("textGlyphMissing", "text has no glyph contours to profile", { entityId: entity.id }));
    return { loops, rejected };
  }
  contours.forEach((contour, index) => {
    if (contour.closed !== true) {
      rejected.push(diagnostic("textGlyphInvalid", "text glyph contour is open", { entityId: entity.id, contour: index, cause: "openContour" }));
      return;
    }
    if (contour.points.length < 3) {
      rejected.push(diagnostic("textGlyphInvalid", "text glyph contour is degenerate", { entityId: entity.id, contour: index, cause: "degenerateContour" }));
      return;
    }
    const points = contour.points.map((point) => vec(point.x, point.y));
    const segments = loopSegments(points);
    if (selfIntersects(segments)) {
      rejected.push(diagnostic("textGlyphInvalid", "text glyph contour self-intersects", { entityId: entity.id, contour: index, cause: "selfIntersectingContour" }));
      return;
    }
    const area = Math.abs(shoelaceArea(points));
    if (area <= AREA_TOLERANCE) {
      rejected.push(diagnostic("textGlyphInvalid", "text glyph contour has zero area", { entityId: entity.id, contour: index, cause: "degenerateContour" }));
      return;
    }
    const curveId = identity.allocateCurveId(entity.id, `glyph[${index}]`);
    loops.push({
      closed: true,
      points,
      edgeTokens: [{ sourceStableId: curveId, edgeId: curveId, entityId: entity.id, direction: area > 0 ? 1 : -1 }],
      area,
      vertexIds: [],
      kind: "textGlyph",
    });
  });
  return { loops, rejected };
}

function directEntityEdges(entity, identity) {
  const edges = [];
  const rejection = entityNormalProfileRejection(entity);
  if (rejection) return { edges, rejection };
  const pointsOf = (roles) => roles.map((role) => vertexPosition(entity, role));
  const vertexIdsOf = (roles) => roles.map((role) => entity.vertexSpecs.find((vertex) => vertex.role === role)?.id);

  switch (entity.kind) {
    case "line": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: vertexIdsOf(["start", "end"]),
        points: sampleLine(entity.spec.start, entity.spec.end),
        closedSingle: false,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "arc": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: vertexIdsOf(["start", "end"]),
        points: sampleArc(entity.spec),
        closedSingle: false,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "circle": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: [],
        points: sampleEllipse({ center: entity.spec.center, majorRadius: entity.spec.radius, minorRadius: entity.spec.radius, rotation: 0 }),
        closedSingle: true,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "ellipse": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: [],
        points: sampleEllipse(entity.spec),
        closedSingle: true,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "ellipticalArc": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: vertexIdsOf(["start", "end"]),
        points: sampleEllipticalArc(entity.spec),
        closedSingle: false,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "bezier": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: [entity.vertexSpecs[0]?.id, entity.vertexSpecs[entity.vertexSpecs.length - 1]?.id],
        points: sampleBezier(entity.spec.controlPoints),
        closedSingle: false,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "fitSpline": {
      const curve = entity.curveIds.find((entry) => entry.role === "curve");
      edges.push({
        id: curve.id,
        entityId: entity.id,
        role: "curve",
        vertexIds: [entity.vertexSpecs[0]?.id, entity.vertexSpecs[entity.vertexSpecs.length - 1]?.id],
        points: sampleFitSpline(entity.spec.points, entity.spec.closed),
        closedSingle: entity.spec.closed === true,
        origin: "user",
      });
      return { edges, rejection: null };
    }
    case "regularPolygon":
    case "rectangle":
    case "polyline": {
      for (const generated of entity.generatedEdges) {
        const vertexIds = generated.vertexIds;
        const a = findVertexPositionById(entity, vertexIds[0]);
        const b = findVertexPositionById(entity, vertexIds[1]);
        edges.push({
          id: generated.id,
          entityId: entity.id,
          role: generated.role,
          vertexIds,
          points: sampleLine(a, b),
          closedSingle: false,
          origin: "constructor",
        });
      }
      return { edges, rejection: null };
    }
    default:
      return { edges, rejection: diagnostic("profileUnsupportedKind", `profile extraction does not support ${entity.kind}`, { entityId: entity.id }) };
  }
}

function findVertexPositionById(entity, vertexId) {
  const vertex = entity.vertexSpecs.find((entry) => entry.id === vertexId);
  return vertex ? vertexPosition(entity, vertex.role) : vec(0, 0);
}

function loopSegments(points) {
  const segments = [];
  for (let index = 0; index < points.length; index += 1) {
    const next = (index + 1) % points.length;
    if (next === 0 && points.length < 2) break;
    segments.push([points[index], points[next]]);
  }
  return segments;
}

function shoelaceArea(points) {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const next = (index + 1) % points.length;
    sum += points[index].x * points[next].y - points[next].x * points[index].y;
  }
  return sum / 2;
}

function orientation(a, b, c) {
  return vCross(vSub(b, a), vSub(c, a));
}

function onSegment(a, b, p) {
  return (
    Math.min(a.x, b.x) - 1e-12 <= p.x && p.x <= Math.max(a.x, b.x) + 1e-12 &&
    Math.min(a.y, b.y) - 1e-12 <= p.y && p.y <= Math.max(a.y, b.y) + 1e-12
  );
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  const eps = 1e-10;
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }
  if (Math.abs(o1) <= eps && onSegment(a, b, c)) return true;
  if (Math.abs(o2) <= eps && onSegment(a, b, d)) return true;
  if (Math.abs(o3) <= eps && onSegment(c, d, a)) return true;
  if (Math.abs(o4) <= eps && onSegment(c, d, b)) return true;
  return false;
}

function selfIntersects(segments) {
  const count = segments.length;
  if (count < 3) return false;
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      const adjacent = j === i + 1 || (i === 0 && j === count - 1);
      if (adjacent) continue;
      if (segmentsIntersect(segments[i][0], segments[i][1], segments[j][0], segments[j][1])) return true;
    }
  }
  return false;
}

function distancePointToSegment(p, a, b) {
  const ab = vSub(b, a);
  const lengthSquared = vDot(ab, ab);
  if (lengthSquared <= 0) return vDist(p, a);
  const t = Math.max(0, Math.min(1, vDot(vSub(p, a), ab) / lengthSquared));
  const foot = vAdd(a, vScale(ab, t));
  return { distance: vDist(p, foot), foot, t };
}

function pointInLoop(point, loopPoints) {
  const segments = loopSegments(loopPoints);
  for (const [a, b] of segments) {
    const result = distancePointToSegment(point, a, b);
    if (result.distance <= CLOSURE_TOLERANCE) return "boundary";
  }
  let inside = false;
  for (let index = 0; index < loopPoints.length; index += 1) {
    const next = (index + 1) % loopPoints.length;
    const a = loopPoints[index];
    const b = loopPoints[next];
    if (
      (a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside ? "inside" : "outside";
}

function loopsCross(loopA, loopB) {
  const segmentsA = loopSegments(loopA.points);
  const segmentsB = loopSegments(loopB.points);
  for (const [a, b] of segmentsA) {
    for (const [c, d] of segmentsB) {
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function loopContains(outer, inner) {
  if (loopsCross(outer, inner)) return { status: "crossing" };
  let insideCount = 0;
  for (const point of inner.points) {
    const classification = pointInLoop(point, outer.points);
    if (classification === "boundary") return { status: "boundary" };
    if (classification === "inside") insideCount += 1;
  }
  if (insideCount === inner.points.length) return { status: "inside" };
  if (insideCount === 0) return { status: "outside" };
  return { status: "crossing" };
}

function loopSignature(loop, role) {
  const tokens = loop.edgeTokens
    .map((token) => `${token.sourceStableId}|${token.direction}`)
    .sort();
  return stableStringify({ role, constructionExcluded: true, tokens });
}

function regionSignature(outerLoop, holeLoops) {
  const outer = JSON.parse(loopSignature(outerLoop, "outer"));
  const holes = holeLoops.map((loop) => JSON.parse(loopSignature(loop, "hole"))).sort((left, right) =>
    stableStringify(left).localeCompare(stableStringify(right)),
  );
  return `sketch-region-signature-v1:${stableStringify({ outer, holes })}`;
}

function edgeTokenSortKey(token) {
  return `${token.sourceStableId}|${token.direction}`;
}

function assembleChains(edges) {
  const closedSingles = [];
  const openEdges = [];
  const rejected = [];
  for (const edge of edges) {
    if (edge.closedSingle) closedSingles.push(edge);
    else if (edge.vertexIds.length === 2 && edge.vertexIds[0] && edge.vertexIds[1] && edge.vertexIds[0] !== edge.vertexIds[1]) openEdges.push(edge);
    else rejected.push(diagnostic("degenerateProfileEdge", "profile edge lacks two distinct persistent endpoints", { edgeId: edge.id, entityId: edge.entityId }));
  }

  const incident = new Map();
  for (const edge of openEdges) {
    for (const [side, vertexId] of edge.vertexIds.entries()) {
      if (!incident.has(vertexId)) incident.set(vertexId, []);
      incident.get(vertexId).push({ edge, side });
    }
  }
  for (const [vertexId, entries] of incident.entries()) {
    if (entries.length > 2) {
      rejected.push(diagnostic("branchingProfile", "profile vertex has more than two incident edges", { vertexId, degree: entries.length }));
      return { loops: [], wires: [], rejected, blocked: true };
    }
  }

  const visited = new Set();
  const orderedEdges = [...openEdges].sort((left, right) => left.id.localeCompare(right.id));
  const wires = [];
  const loops = [];

  for (const seed of orderedEdges) {
    if (visited.has(seed.id)) continue;
    const chain = traverseChain(seed, incident, visited);
    if (chain.closed) {
      loops.push({
        closed: true,
        points: chain.points,
        edgeTokens: chain.tokens,
        area: chain.area,
        vertexIds: chain.vertexIds,
        kind: "chain",
      });
    } else {
      wires.push({
        closed: false,
        edgeIds: chain.tokens.map((token) => token.edgeId),
        vertexIds: chain.openVertexIds,
        points: chain.points,
        start: chain.points[0],
        end: chain.points[chain.points.length - 1],
      });
    }
  }

  for (const edge of closedSingles) {
    const points = dedupeClosedPoints(edge.points);
    loops.push({
      closed: true,
      points,
      edgeTokens: [{ sourceStableId: edge.id, edgeId: edge.id, entityId: edge.entityId, direction: Math.sign(shoelaceArea(points)) || 1 }],
      area: shoelaceArea(points),
      vertexIds: [],
      kind: "closedSingle",
    });
  }

  return { loops, wires, rejected, blocked: false };
}

function dedupeClosedPoints(points) {
  const result = [];
  for (const point of points) {
    if (result.length === 0 || vDist(result[result.length - 1], point) > CLOSURE_TOLERANCE) result.push(vec(point.x, point.y));
  }
  if (result.length > 1 && vDist(result[0], result[result.length - 1]) <= CLOSURE_TOLERANCE) result.pop();
  return result;
}

function traverseChain(seed, incident, visited) {
  visited.add(seed.id);
  // Walk forward from seed.end and backward from seed.start.
  const forward = [];
  let currentVertex = seed.vertexIds[1];
  let previousEdge = seed;
  let safety = incident.size + 2;
  while (safety > 0) {
    safety -= 1;
    const candidates = (incident.get(currentVertex) ?? []).filter((entry) => entry.edge.id !== previousEdge.id && !visited.has(entry.edge.id));
    if (candidates.length === 0) break;
    if (candidates.length > 1) break;
    const next = candidates[0];
    visited.add(next.edge.id);
    forward.push({ edge: next.edge, forward: next.side === 0 });
    previousEdge = next.edge;
    currentVertex = next.side === 0 ? next.edge.vertexIds[1] : next.edge.vertexIds[0];
    if (currentVertex === seed.vertexIds[1] || currentVertex === seed.vertexIds[0]) break;
  }
  const backward = [];
  currentVertex = seed.vertexIds[0];
  previousEdge = seed;
  safety = incident.size + 2;
  while (safety > 0) {
    safety -= 1;
    const candidates = (incident.get(currentVertex) ?? []).filter((entry) => entry.edge.id !== previousEdge.id && !visited.has(entry.edge.id));
    if (candidates.length === 0) break;
    if (candidates.length > 1) break;
    const next = candidates[0];
    visited.add(next.edge.id);
    backward.unshift({ edge: next.edge, forward: next.side === 1 });
    previousEdge = next.edge;
    currentVertex = next.side === 1 ? next.edge.vertexIds[0] : next.edge.vertexIds[1];
    if (currentVertex === seed.vertexIds[1] || currentVertex === seed.vertexIds[0]) break;
  }

  const sequence = [...backward, { edge: seed, forward: true }, ...forward];
  const startVertex = sequence[0].forward ? sequence[0].edge.vertexIds[0] : sequence[0].edge.vertexIds[1];
  const endVertex = sequence[sequence.length - 1].forward
    ? sequence[sequence.length - 1].edge.vertexIds[1]
    : sequence[sequence.length - 1].edge.vertexIds[0];
  const closed = startVertex === endVertex;
  const points = [];
  const tokens = [];
  for (const entry of sequence) {
    const oriented = entry.forward ? entry.edge.points : [...entry.edge.points].reverse();
    for (const point of oriented) {
      if (points.length === 0 || vDist(points[points.length - 1], point) > CLOSURE_TOLERANCE) points.push(vec(point.x, point.y));
    }
    tokens.push({
      sourceStableId: entry.edge.id,
      edgeId: entry.edge.id,
      entityId: entry.edge.entityId,
      direction: entry.forward ? 1 : -1,
    });
  }
  if (closed && points.length > 1 && vDist(points[0], points[points.length - 1]) <= CLOSURE_TOLERANCE) points.pop();
  // Rotate tokens so the lexicographically smallest token starts the cycle.
  if (closed && tokens.length > 1) {
    let best = 0;
    for (let index = 1; index < tokens.length; index += 1) {
      if (edgeTokenSortKey(tokens[index]) < edgeTokenSortKey(tokens[best])) best = index;
    }
    if (best > 0) {
      tokens.push(...tokens.splice(0, best));
    }
  }
  return {
    closed,
    points,
    tokens,
    area: closed ? shoelaceArea(points) : 0,
    openVertexIds: closed ? [] : [startVertex, endVertex],
  };
}

/**
 * Extract profile loops/regions/wires from a deterministic world (a document or
 * a solved snapshot). Fail-closed diagnostics are returned per entity; callers
 * decide whether a requested selection is consumable.
 */
export function extractProfiles(source, options = {}) {
  const world = source.world ? source.world() : source;
  const identity = options.identity ?? world.identity ?? new SketchIdentityService();
  const edges = [];
  const rejected = [];
  const diagnostics = [];
  const profileEligibility = [];
  const textLoops = [];

  for (const entity of world.entities) {
    const eligibility = computeProfileEligibility(entity);
    profileEligibility.push({
      entityId: entity.id,
      kind: entity.kind,
      class: entity.class,
      classification: entity.classification ?? entity.class,
      eligible: eligibility.eligible,
      reason: eligibility.reason,
    });
    if (entity.class === "construction" || entity.construction) continue;
    if (entity.reference && entity.reference.resolutionState !== "resolved") {
      rejected.push(diagnostic("externalReferenceUnresolved", "projected/imported entity is not resolved", { entityId: entity.id }));
      continue;
    }
    if (entity.kind === "point") {
      rejected.push(diagnostic("pointHasNoProfile", "a point cannot form a profile", { entityId: entity.id }));
      continue;
    }
    if (entity.kind === "image") {
      rejected.push(diagnostic("imageProfileUnsupported", "image profile eligibility requires an explicit spec grant", { entityId: entity.id }));
      continue;
    }
    if (entity.kind === "text") {
      const glyphs = textGlyphLoops(entity, identity);
      textLoops.push(...glyphs.loops);
      rejected.push(...glyphs.rejected);
      continue;
    }
    const direct = directEntityEdges(entity, identity);
    if (direct.rejection) {
      rejected.push(direct.rejection);
      continue;
    }
    edges.push(...direct.edges);
  }

  const assembled = assembleChains(edges);
  rejected.push(...assembled.rejected);
  const loops = [...assembled.loops, ...textLoops];
  const wires = assembled.wires;

  // Near-miss diagnostics: visually closed but not closed by persistent ids.
  for (const [indexA, wireA] of wires.entries()) {
    for (const [indexB, wireB] of wires.entries()) {
      if (indexB <= indexA) continue;
      const pairs = [
        [wireA.start, wireB.start],
        [wireA.start, wireB.end],
        [wireA.end, wireB.start],
        [wireA.end, wireB.end],
      ];
      for (const [left, right] of pairs) {
        if (vDist(left, right) <= DISPLAY_TOLERANCE) {
          diagnostics.push(diagnostic("loopNearMiss", "wire endpoints are visually close but not joined by persistent identity", {
            distance: vDist(left, right),
            displayTolerance: DISPLAY_TOLERANCE,
            closedByDisplayTolerance: false,
          }));
        }
      }
    }
  }

  // Validate closed loops and build regions.
  const validLoops = [];
  for (const loop of loops) {
    const segments = loopSegments(loop.points);
    const entityId = loop.edgeTokens.find((token) => token.entityId)?.entityId;
    const edgeIds = loop.edgeTokens.map((token) => token.edgeId);
    if (loop.points.length >= 3 && selfIntersects(segments)) {
      rejected.push(diagnostic("selfIntersectingLoop", "closed loop crosses itself", { entityId, edgeIds }));
      diagnostics.push(diagnostic("selfIntersectingLoop", "profile loop self-intersects", { entityId, edgeIds }));
      continue;
    }
    if (loop.points.length < 3 || Math.abs(loop.area) <= AREA_TOLERANCE) {
      rejected.push(diagnostic("degenerateLoop", "closed loop has zero area or repeated collapse", { entityId, edgeIds, area: loop.area }));
      diagnostics.push(diagnostic("degenerateLoop", "closed loop is degenerate", { entityId, area: loop.area }));
      continue;
    }
    let hasZeroSegment = false;
    for (const [a, b] of segments) {
      if (vDist(a, b) <= CLOSURE_TOLERANCE) {
        hasZeroSegment = true;
        break;
      }
    }
    if (hasZeroSegment) {
      rejected.push(diagnostic("degenerateLoop", "closed loop contains a degenerate boundary segment", { entityId, edgeIds }));
      diagnostics.push(diagnostic("degenerateLoop", "closed loop contains a degenerate segment", { entityId }));
      continue;
    }
    validLoops.push(loop);
  }

  const regions = [];
  if (validLoops.length > 0) {
    const containment = new Map();
    let ambiguous = false;
    for (let i = 0; i < validLoops.length; i += 1) {
      let depth = 0;
      for (let j = 0; j < validLoops.length; j += 1) {
        if (i === j) continue;
        const relation = loopContains(validLoops[j], validLoops[i]);
        if (relation.status === "crossing" || relation.status === "boundary") {
          ambiguous = true;
          diagnostics.push(diagnostic("ambiguousNesting", "loops cross or touch so containment/hole roles are undetermined", {
            loopA: validLoops[j].edgeTokens.map((token) => token.edgeId),
            loopB: validLoops[i].edgeTokens.map((token) => token.edgeId),
            cause: relation.status,
          }));
          break;
        }
        if (relation.status === "inside") depth += 1;
      }
      containment.set(i, depth);
      if (ambiguous) break;
    }

    if (!ambiguous) {
      const parents = new Map();
      for (let i = 0; i < validLoops.length; i += 1) {
        if (containment.get(i) % 2 === 0) continue;
        let parent = -1;
        let bestDepth = -1;
        for (let j = 0; j < validLoops.length; j += 1) {
          if (i === j) continue;
          const relation = loopContains(validLoops[j], validLoops[i]);
          if (relation.status === "inside" && containment.get(j) % 2 === 0 && containment.get(j) > bestDepth) {
            parent = j;
            bestDepth = containment.get(j);
          }
        }
        if (parent < 0) {
          ambiguous = true;
          diagnostics.push(diagnostic("ambiguousNesting", "hole loop has no unambiguous even-odd parent", { loop: validLoops[i].edgeTokens.map((token) => token.edgeId) }));
          break;
        }
        parents.set(i, parent);
      }
      if (!ambiguous) {
        const byParent = new Map();
        for (const [holeIndex, parentIndex] of parents.entries()) {
          if (!byParent.has(parentIndex)) byParent.set(parentIndex, []);
          byParent.get(parentIndex).push(holeIndex);
        }
        for (let i = 0; i < validLoops.length; i += 1) {
          if (containment.get(i) % 2 !== 0) continue;
          const outerLoop = validLoops[i];
          const holeIndices = (byParent.get(i) ?? []).sort((left, right) => {
            const leftSig = loopSignature(validLoops[left], "hole");
            const rightSig = loopSignature(validLoops[right], "hole");
            return leftSig.localeCompare(rightSig);
          });
          const holeLoops = holeIndices.map((index) => validLoops[index]);
          const signature = regionSignature(outerLoop, holeLoops);
          regions.push({
            regionId: identity.allocateRegionId(signature),
            signature,
            loops: [
              {
                role: "outer",
                direction: outerLoop.area > 0 ? 1 : -1,
                edgeTokens: outerLoop.edgeTokens,
                edgeIds: outerLoop.edgeTokens.map((token) => token.edgeId),
                area: Math.abs(outerLoop.area),
              },
              ...holeLoops.map((loop) => ({
                role: "hole",
                direction: loop.area > 0 ? 1 : -1,
                edgeTokens: loop.edgeTokens,
                edgeIds: loop.edgeTokens.map((token) => token.edgeId),
                area: Math.abs(loop.area),
              })),
            ],
            area: Math.abs(outerLoop.area) - holeLoops.reduce((sum, loop) => sum + Math.abs(loop.area), 0),
          });
        }
      }
    }
  }

  regions.sort((left, right) => left.signature.localeCompare(right.signature));

  return {
    status: "ok",
    edges,
    loops,
    wires,
    regions,
    rejected,
    diagnostics,
    profileEligibility,
    tolerances: { display: DISPLAY_TOLERANCE, geometricClosure: CLOSURE_TOLERANCE, area: AREA_TOLERANCE },
  };
}

/**
 * Resolve a solid-profile request. Construction-only selections, open wires,
 * degenerate/self-intersecting loops, images, points, and invalid text glyphs
 * fail closed; no auto-closing or area-order hole assignment occurs.
 */
export function requestSolidProfile(source, selection = {}, options = {}) {
  const world = source.world ? source.world() : source;
  const extraction = extractProfiles(source, options);
  const selectedEntityIds = Array.isArray(selection.entityIds) ? [...selection.entityIds] : null;
  const selectedRegionIds = Array.isArray(selection.regionIds) ? [...selection.regionIds] : null;

  const diagnosticByEntity = new Map();
  for (const entry of extraction.rejected) {
    if (entry.entityId) diagnosticByEntity.set(entry.entityId, entry);
  }
  const selectedEntities = selectedEntityIds
    ? selectedEntityIds.map((entityId) => findEntityInWorld(world, entityId)).filter(Boolean)
    : world.entities.filter((entity) => entity.class !== "construction");

  if (selectedEntityIds && selectedEntities.length !== selectedEntityIds.length) {
    return failResult([diagnostic("missingProfileSelection", "profile selection references an unknown entity", { selectedEntityIds })]);
  }
  if (selectedEntityIds && selectedEntities.length > 0 && selectedEntities.every((entity) => entity.class === "construction" || entity.construction)) {
    return failResult([diagnostic("constructionExcluded", "construction geometry never produces an extrudable region")]);
  }

  const constructionSelection = selectedEntities.filter((entity) => entity.class === "construction" || entity.construction);
  if (selectedEntityIds && constructionSelection.length === selectedEntities.length) {
    return failResult([diagnostic("constructionExcluded", "construction geometry never produces an extrudable region")]);
  }

  const blockingEntity = selectedEntities
    .filter((entity) => entity.class !== "construction" && !entity.construction)
    .map((entity) => ({ entity, rejection: diagnosticByEntity.get(entity.id) }))
    .find((entry) => entry.rejection);
  if (blockingEntity) {
    const code = blockingEntity.entity.kind === "image"
      ? "imageProfileUnsupported"
      : blockingEntity.entity.kind === "point"
        ? "pointHasNoProfile"
        : blockingEntity.entity.kind === "text"
          ? "textGlyphInvalid"
          : blockingEntity.rejection.code;
    return failResult([{ ...blockingEntity.rejection, code }, { ...blockingEntity.rejection }]);
  }

  const ambiguousNesting = extraction.diagnostics.find((entry) => entry.code === "ambiguousNesting");
  if (ambiguousNesting) return failResult([ambiguousNesting]);

  const selectedEdgeIds = new Set();
  for (const entity of selectedEntities) {
    if (entity.class === "construction" || entity.construction) continue;
    for (const edge of extraction.edges) if (edge.entityId === entity.id) selectedEdgeIds.add(edge.id);
  }
  const textSelected = selectedEntities.some((entity) => entity.kind === "text" && entity.class !== "construction");

  let regions = extraction.regions.filter((region) => {
    if (selectedRegionIds) return selectedRegionIds.includes(region.regionId);
    if (selectedEntityIds) {
      return region.loops.some((loop) =>
        loop.edgeTokens.some((token) => token.entityId && selectedEntityIds.includes(token.entityId)) ||
        (textSelected && selectedEntityIds.includes(token.entityId)),
      );
    }
    return true;
  });

  if (selectedRegionIds) {
    const found = new Set(regions.map((region) => region.regionId));
    const missing = selectedRegionIds.filter((regionId) => !found.has(regionId));
    if (missing.length > 0) {
      return failResult([diagnostic("missingRegion", "profile selection references an unknown region", { missing })]);
    }
  }

  const selectedWires = extraction.wires.filter((wire) =>
    wire.edgeIds.some((edgeId) => {
      const edge = extraction.edges.find((entry) => entry.id === edgeId);
      return edge && selectedEntityIds?.includes(edge.entityId);
    }),
  );

  if (regions.length === 0) {
    if (extraction.diagnostics.some((entry) => entry.code === "loopNearMiss") && !options.allowOpenProfiles) {
      return failResult([
        diagnostic("loopNotClosed", "profile endpoints are not joined by persistent identity; display tolerance does not close the loop"),
        ...extraction.diagnostics.filter((entry) => entry.code === "loopNearMiss"),
      ]);
    }
    if (selectedWires.length > 0 || selectedEntities.some((entity) => ["line", "arc", "bezier", "fitSpline", "polyline", "ellipticalArc"].includes(entity.kind))) {
      if (options.allowOpenProfiles) {
        return { status: "resolved", regions: [], wires: selectedWires, diagnostics: [], extrusionEligible: false };
      }
      return failResult([diagnostic("openProfile", "solid profile requires a closed loop; open wires are not auto-closed")]);
    }
    return failResult([diagnostic("noProfileForEntity", "selection produced no profile region")]);
  }

  return {
    status: "resolved",
    regions,
    wires: options.allowOpenProfiles ? selectedWires : [],
    diagnostics: [],
    extrusionEligible: true,
  };
}

/* ------------------------------------------------------------------------- */
/* Solver-neutral IR and solver                                              */
/* ------------------------------------------------------------------------- */

export function buildSolverIr(sketch) {
  const world = sketch.world();
  return {
    irVersion: "solver-neutral-sketch-ir-v1",
    sketchRevision: sketch.revision,
    unitSystem: sketch.unitSystem,
    plane: sketch.plane,
    seed: SOLVER_ENVELOPE.seed,
    tolerances: {
      length: SOLVER_LENGTH_TOLERANCE,
      angle: SOLVER_ANGLE_TOLERANCE,
    },
    entities: world.entities.map((entity) => ({
      id: entity.id,
      kind: entity.kind,
      params: jsonClone(entity.spec),
      vertices: entity.vertexSpecs.map((vertex) => ({ id: vertex.id, role: vertex.role })),
      construction: entity.class === "construction",
    })),
    constraints: world.constraints.map((constraint) => ({
      id: constraint.id,
      kind: constraint.kind,
      bindings: constraint.bindings.map((binding) => ({
        ref: jsonClone(binding.ref),
        role: binding.role,
        ...(binding.side === undefined ? {} : { side: binding.side }),
      })),
      ...(constraint.dimension
        ? {
            dimension: {
              subfamily: constraint.dimension.subfamily,
              value: constraint.dimension.evaluated.value,
              dimension: constraint.dimension.evaluated.dimension,
              driving: constraint.dimension.driving,
              branch: constraint.dimension.branch,
            },
          }
        : {}),
      ...(constraint.continuity === undefined ? {} : { continuity: constraint.continuity }),
      origin: constraint.origin,
    })),
    draggedSet: [],
  };
}

function entityDof(entity) {
  return entity.vertexSpecs.length * 2 + (KIND_SCHEMAS[entity.kind]?.extraDof ?? 0);
}

function constraintRank(world, constraint) {
  if (constraint.kind === "dimension" && constraint.dimension?.driving === false) return 0;
  switch (constraint.kind) {
    case "fix": {
      const binding = constraint.bindings[0];
      if (!binding) return 0;
      if (binding.ref.kind === "entity") {
        const entity = findEntityInWorld(world, binding.ref.id);
        return entity ? entityDof(entity) : 0;
      }
      return 2;
    }
    case "coincident":
      return 2;
    case "concentric":
    case "curvature":
    case "midpoint":
    case "pierce":
    case "symmetric":
    case "tangent":
      return 2;
    case "flow":
      return 3;
    case "equal":
    case "horizontal":
    case "vertical":
    case "normal":
    case "parallel":
    case "perpendicular":
    case "dimension":
      return 1;
    default:
      return 1;
  }
}

function bindingKey(binding) {
  const ref = binding.ref.kind === "external"
    ? `external:${binding.ref.ref.kind}:${binding.ref.ref.id}@${binding.ref.ref.revision}`
    : binding.ref.kind === "origin"
      ? "origin"
      : `${binding.ref.kind}:${binding.ref.id}`;
  return `${ref}|${binding.role}|${binding.side ?? ""}`;
}

function constraintKey(constraint) {
  return stableStringify({
    kind: constraint.kind,
    bindings: constraint.bindings.map(bindingKey).sort(),
    continuity: constraint.continuity,
    dimension: constraint.dimension
      ? {
          subfamily: constraint.dimension.subfamily,
          driving: constraint.dimension.driving,
          value: constraint.dimension.evaluated.value,
          dimension: constraint.dimension.evaluated.dimension,
          branch: constraint.dimension.branch,
        }
      : undefined,
  });
}

function dimensionTargetKey(constraint) {
  return stableStringify({
    subfamily: constraint.dimension?.subfamily,
    bindings: constraint.bindings.map((binding) => {
      if (binding.ref.kind === "external") return `external:${binding.ref.ref.kind}:${binding.ref.ref.id}@${binding.ref.ref.revision}`;
      return `${binding.ref.kind}:${binding.ref.id}`;
    }).sort(),
  });
}

function entityBindingIds(constraint) {
  const ids = new Set();
  for (const binding of constraint.bindings) {
    if (binding.ref.kind === "entity") ids.add(binding.ref.id);
    if (binding.ref.kind === "vertex") {
      // Vertex identity is enough; we deliberately do not search geometry.
      ids.add(binding.ref.id);
    }
  }
  return ids;
}

function analyzeConstraints(world) {
  const constraints = [...world.constraints].sort((left, right) => left.createdSeq - right.createdSeq);
  const duplicates = [];
  const conflicts = [];
  const redundant = new Set();
  const seenKeys = new Map();

  for (const constraint of constraints) {
    const key = constraintKey(constraint);
    if (seenKeys.has(key)) {
      duplicates.push({ constraintId: constraint.id, duplicateOf: seenKeys.get(key).id });
      redundant.add(constraint.id);
    } else {
      seenKeys.set(key, constraint);
    }
  }

  // Same-target driving dimensions with different nominal values conflict.
  const dimensionsByTarget = new Map();
  for (const constraint of constraints) {
    if (constraint.kind !== "dimension" || !constraint.dimension || constraint.dimension.driving === false) continue;
    const target = dimensionTargetKey(constraint);
    if (!dimensionsByTarget.has(target)) dimensionsByTarget.set(target, []);
    dimensionsByTarget.get(target).push(constraint);
  }
  for (const entries of dimensionsByTarget.values()) {
    if (entries.length < 2) continue;
    for (let i = 1; i < entries.length; i += 1) {
      const earlier = entries[i - 1];
      const later = entries[i];
      if (earlier.dimension.evaluated.value !== later.dimension.evaluated.value) {
        conflicts.push({
          failedConstraintId: later.id,
          redundantConstraintId: earlier.id,
          reason: "conflictingNominalValue",
          values: [earlier.dimension.evaluated.value, later.dimension.evaluated.value],
        });
        redundant.add(earlier.id);
      }
    }
  }

  // A driving dimension on a fully fixed entity is a conflict while it drives.
  const fixedEntityIds = new Set();
  for (const constraint of constraints) {
    if (constraint.kind !== "fix") continue;
    for (const binding of constraint.bindings) {
      if (binding.ref.kind === "entity") fixedEntityIds.add(binding.ref.id);
      if (binding.ref.kind === "vertex") {
        const vertex = findVertexInWorld(world, binding.ref.id);
        if (vertex) fixedEntityIds.add(vertex.entity.id);
      }
    }
  }
  for (const constraint of constraints) {
    if (constraint.kind !== "dimension" || !constraint.dimension || constraint.dimension.driving === false) continue;
    const touched = entityBindingIds(constraint);
    const fixedMatch = [...touched].find((id) => fixedEntityIds.has(id) || world.entities.some((entity) => entity.id === id && fixedEntityIds.has(entity.id)));
    if (fixedMatch) {
      const fixConstraint = constraints.find((entry) => {
        if (entry.kind !== "fix") return false;
        for (const binding of entry.bindings) {
          if (binding.ref.id === fixedMatch) return true;
          if (binding.ref.kind === "vertex") {
            const vertex = findVertexInWorld(world, binding.ref.id);
            if (vertex && vertex.entity.id === fixedMatch) return true;
          }
        }
        return false;
      });
      if (fixConstraint) {
        conflicts.push({
          failedConstraintId: constraint.id,
          redundantConstraintId: fixConstraint.id,
          reason: "drivingDimensionOnFixedTarget",
        });
        redundant.add(fixConstraint.id);
      }
    }
  }

  const conflictMap = new Map();
  const addConflictEntry = (id, role, reason) => {
    if (!conflictMap.has(id)) conflictMap.set(id, { constraintId: id, roles: new Set(), reasons: new Set() });
    conflictMap.get(id).roles.add(role);
    conflictMap.get(id).reasons.add(reason);
  };
  for (const conflict of conflicts) {
    addConflictEntry(conflict.failedConstraintId, "failed", conflict.reason);
    addConflictEntry(conflict.redundantConstraintId, "redundant", conflict.reason);
  }

  const duplicateKeys = new Set(duplicates.map((entry) => entry.constraintId));
  const uniqueConstraints = constraints.filter((constraint) => !duplicateKeys.has(constraint.id));
  const rank = uniqueConstraints.reduce((sum, constraint) => sum + constraintRank(world, constraint), 0);
  const baseDof = world.entities.reduce((sum, entity) => sum + entityDof(entity), 0);
  const overBudget = conflicts.length === 0 && rank > baseDof;
  if (overBudget) {
    let cumulative = 0;
    for (const constraint of uniqueConstraints) {
      cumulative += constraintRank(world, constraint);
      if (cumulative > baseDof) {
        redundant.add(constraint.id);
        addConflictEntry(constraint.id, "redundant", "rankExceedsSketchDof");
      }
    }
  }

  const conflictRank = constraints
    .filter((constraint) => conflictMap.has(constraint.id))
    .map((constraint, index) => ({
      constraintId: constraint.id,
      rank: index + 1,
      reason: [...conflictMap.get(constraint.id).reasons].sort().join(","),
    }));

  return {
    duplicates,
    conflicts,
    conflictRank,
    redundantConstraintIds: [...redundant].sort(),
    failedConstraintIds: [...new Set(conflicts.map((entry) => entry.failedConstraintId))].sort(),
    rank,
    baseDof,
    overBudget,
    uniqueConstraints,
  };
}

/* --------------------------- curve differentials -------------------------- */

function bezierDerivatives(controlPoints, t) {
  const n = controlPoints.length - 1;
  const d1Points = [];
  const d2Points = [];
  const d3Points = [];
  for (let index = 0; index < n; index += 1) {
    d1Points.push(vScale(vSub(controlPoints[index + 1], controlPoints[index]), n));
  }
  for (let index = 0; index < n - 1; index += 1) {
    d2Points.push(vScale(vSub(d1Points[index + 1], d1Points[index]), n - 1));
  }
  for (let index = 0; index < n - 2; index += 1) {
    d3Points.push(vScale(vSub(d2Points[index + 1], d2Points[index]), n - 2));
  }
  const point = sampleBezierPoint(controlPoints, t);
  const d1 = evaluateBezierVector(d1Points, t) ?? vec(0, 0);
  const d2 = d2Points.length > 0 ? evaluateBezierVector(d2Points, t) ?? vec(0, 0) : vec(0, 0);
  const d3 = d3Points.length > 0 ? evaluateBezierVector(d3Points, t) ?? vec(0, 0) : vec(0, 0);
  return { point, d1, d2, d3 };
}

function sampleBezierPoint(controlPoints, t) {
  const work = controlPoints.map((point) => vec(point.x, point.y));
  for (let level = 1; level < work.length; level += 1) {
    for (let inner = 0; inner < work.length - level; inner += 1) {
      work[inner] = vec(
        work[inner].x + (work[inner + 1].x - work[inner].x) * t,
        work[inner].y + (work[inner + 1].y - work[inner].y) * t,
      );
    }
  }
  return work[0] ?? vec(0, 0);
}

function evaluateBezierVector(points, t) {
  if (points.length === 0) return null;
  return sampleBezierPoint(points, t);
}

function curvatureFromDerivatives(d1, d2, d3) {
  const speed = vLen(d1);
  if (speed === 0) return { kappa: 0, dKappaDs: 0 };
  const numerator = vCross(d1, d2);
  const kappa = numerator / speed ** 3;
  const numeratorDot = vCross(d1, d3);
  const speedDot = vDot(d1, d2) / speed;
  const dKappaDt = (numeratorDot * speed ** 3 - numerator * 3 * speed ** 2 * speedDot) / speed ** 6;
  return { kappa, dKappaDs: dKappaDt / speed };
}

function arcDerivatives(spec, side) {
  const angle = side === "start" ? spec.startAngle : spec.endAngle;
  const omega = spec.sweep;
  const r = spec.radius;
  const d1 = vec(-r * omega * Math.sin(angle), r * omega * Math.cos(angle));
  const d2 = vec(-r * omega * omega * Math.cos(angle), -r * omega * omega * Math.sin(angle));
  const d3 = vec(r * omega ** 3 * Math.sin(angle), -r * omega ** 3 * Math.cos(angle));
  const point = vAdd(spec.center, vec(r * Math.cos(angle), r * Math.sin(angle)));
  return { point, d1, d2, d3 };
}

function curveDifferential(entity, side) {
  if (entity.kind === "line") {
    const forward = side === "start" ? 1 : 1;
    void forward;
    const start = entity.spec.start;
    const end = entity.spec.end;
    return {
      point: side === "start" ? start : end,
      d1: vSub(end, start),
      d2: vec(0, 0),
      d3: vec(0, 0),
    };
  }
  if (entity.kind === "arc") return arcDerivatives(entity.spec, side === "start" ? "start" : "end");
  if (entity.kind === "bezier") {
    const t = side === "start" ? 0 : 1;
    return bezierDerivatives(entity.spec.controlPoints, t);
  }
  if (entity.kind === "ellipse") {
    const angle = 0;
    const omega = 1;
    const axis = vec(Math.cos(entity.spec.rotation), Math.sin(entity.spec.rotation));
    const minor = vec(-Math.sin(entity.spec.rotation), Math.cos(entity.spec.rotation));
    const d1 = vAdd(vScale(axis, -entity.spec.majorRadius * Math.sin(angle) * omega), vScale(minor, entity.spec.minorRadius * Math.cos(angle) * omega));
    const d2 = vAdd(vScale(axis, -entity.spec.majorRadius * Math.cos(angle) * omega * omega), vScale(minor, -entity.spec.minorRadius * Math.sin(angle) * omega * omega));
    const d3 = vAdd(vScale(axis, entity.spec.majorRadius * Math.sin(angle) * omega ** 3), vScale(minor, -entity.spec.minorRadius * Math.cos(angle) * omega ** 3));
    return {
      point: vAdd(entity.spec.center, vScale(axis, entity.spec.majorRadius)),
      d1,
      d2,
      d3,
    };
  }
  return null;
}

function sideOfBinding(binding) {
  const label = `${binding.side ?? ""} ${binding.role ?? ""}`.toLowerCase();
  if (label.includes("start")) return "start";
  if (label.includes("end")) return "end";
  return "end";
}

function unitTangent(differential) {
  return differential ? vNorm(differential.d1) : vec(0, 0);
}

/* --------------------------- residuals ------------------------------------ */

function positionOfResolved(resolvedEntry) {
  return resolvedEntry.kind === "vertex" || resolvedEntry.kind === "origin" ? resolvedEntry.position : null;
}

function lineOfEntity(entity) {
  if (!entity || entity.kind !== "line") return null;
  return { a: entity.spec.start, b: entity.spec.end, d: vSub(entity.spec.end, entity.spec.start) };
}

function centerOfEntity(entity) {
  if (!entity) return null;
  if (["circle", "arc", "ellipse", "ellipticalArc"].includes(entity.kind)) return entity.spec.center;
  if (entity.kind === "regularPolygon") return entity.spec.center;
  if (entity.kind === "line") return vScale(vAdd(entity.spec.start, entity.spec.end), 0.5);
  if (entity.kind === "point") return entity.spec.position;
  return null;
}

function radiusOfEntity(entity) {
  if (!entity) return null;
  if (entity.kind === "circle" || entity.kind === "arc") return entity.spec.radius;
  return null;
}

function measureMinimumDistance(world, resolved) {
  const first = resolved[0];
  const second = resolved[1];
  if (!first || !second) return { status: "unsupported" };
  const posA = first.kind === "vertex" ? first.position : centerOfEntity(first.entity);
  const posB = second.kind === "vertex" ? second.position : centerOfEntity(second.entity);
  const entityA = first.kind === "entity" ? first.entity : null;
  const entityB = second.kind === "entity" ? second.entity : null;

  if (first.kind === "vertex" && second.kind === "vertex") {
    return { status: "ok", value: vDist(first.position, second.position), kind: "pointPoint" };
  }
  if (first.kind === "vertex" && entityB?.kind === "line") {
    const closest = distancePointToSegment(first.position, entityB.spec.start, entityB.spec.end);
    return { status: "ok", value: closest.distance, kind: "pointLine", closest };
  }
  if (second.kind === "vertex" && entityA?.kind === "line") {
    const closest = distancePointToSegment(second.position, entityA.spec.start, entityA.spec.end);
    return { status: "ok", value: closest.distance, kind: "pointLine", closest };
  }
  if (entityA?.kind === "point" && entityB?.kind === "line") {
    const closest = distancePointToSegment(entityA.spec.position, entityB.spec.start, entityB.spec.end);
    return { status: "ok", value: closest.distance, kind: "entityPointLine", closest, pointEntity: entityA, lineEntity: entityB };
  }
  if (entityB?.kind === "point" && entityA?.kind === "line") {
    const closest = distancePointToSegment(entityB.spec.position, entityA.spec.start, entityA.spec.end);
    return { status: "ok", value: closest.distance, kind: "entityPointLine", closest, pointEntity: entityB, lineEntity: entityA };
  }
  if (entityA?.kind === "point" && entityB?.kind === "point") {
    return { status: "ok", value: vDist(entityA.spec.position, entityB.spec.position), kind: "pointPoint" };
  }
  if (entityA?.kind === "line" && entityB?.kind === "line") {
    const cross = vCross(vSub(entityA.spec.end, entityA.spec.start), vSub(entityB.spec.end, entityB.spec.start));
    if (Math.abs(cross) <= 1e-12) {
      const normal = vNorm(vec(-(entityA.spec.end.y - entityA.spec.start.y), entityA.spec.end.x - entityA.spec.start.x));
      return { status: "ok", value: Math.abs(vDot(vSub(entityB.spec.start, entityA.spec.start), normal)), kind: "parallelLines" };
    }
    return { status: "ok", value: 0, kind: "intersectingLines" };
  }
  if (posA && posB) return { status: "ok", value: vDist(posA, posB), kind: "centerDistance" };
  return { status: "unsupported" };
}

function signedDistanceToPlane(point, plane) {
  return vDot(vSub(point, plane.point), vNorm(plane.normal));
}

function axisLineOf(world, binding) {
  if (!binding) return null;
  if (binding.ref.kind === "entity") {
    const entity = bindingEntity(world, binding);
    if (entity?.kind === "line") return { a: entity.spec.start, b: entity.spec.end, d: vSub(entity.spec.end, entity.spec.start) };
  }
  if (binding.ref.kind === "external") {
    const record = bindingExternal(world, binding);
    if (record?.geometry?.point && record?.geometry?.normal) {
      return {
        a: record.geometry.point,
        b: vAdd(record.geometry.point, vec(-record.geometry.normal.y, record.geometry.normal.x)),
        d: vec(-record.geometry.normal.y, record.geometry.normal.x),
      };
    }
  }
  return null;
}

function measureSymmetric(world, constraint, resolved) {
  const axis = axisLineOf(world, constraint.bindings[2]);
  if (!axis) return { status: "unsupported" };
  const first = resolved[0];
  const second = resolved[1];
  if (!first || !second || first.kind !== "entity" || second.kind !== "entity") return { status: "unsupported" };
  const direction = vNorm(axis.d);
  const normal = vec(-direction.y, direction.x);
  const distanceOf = (point) => vDot(vSub(point, axis.a), normal);
  let residual = 0;
  if (first.entity.kind === "point" && second.entity.kind === "point") {
    const a = first.entity.spec.position;
    const b = second.entity.spec.position;
    residual = Math.max(residual, Math.abs(distanceOf(a) + distanceOf(b)));
    residual = Math.max(residual, Math.abs(vDot(vSub(b, a), direction)));
  } else if (first.entity.kind === "line" && second.entity.kind === "line") {
    const pairs = [
      [first.entity.spec.start, second.entity.spec.start],
      [first.entity.spec.end, second.entity.spec.end],
    ];
    for (const [a, b] of pairs) {
      residual = Math.max(residual, Math.abs(distanceOf(a) + distanceOf(b)));
      residual = Math.max(residual, Math.abs(vDot(vSub(b, a), direction)));
    }
  } else if (["circle", "arc", "ellipse"].includes(first.entity.kind) && first.entity.kind === second.entity.kind) {
    const a = centerOfEntity(first.entity);
    const b = centerOfEntity(second.entity);
    residual = Math.max(residual, Math.abs(distanceOf(a) + distanceOf(b)));
    residual = Math.max(residual, Math.abs(vDot(vSub(b, a), direction)));
  } else {
    return { status: "unsupported" };
  }
  return { status: "ok", residual, axisDirection: direction };
}

/**
 * Evaluate one constraint's residual against the current world geometry. The
 * result is explicit; unsupported/ambiguous never silently become satisfaction.
 */
export function evaluateConstraintResidual(world, constraint) {
  const resolution = resolveConstraintBindings(world, constraint);
  if (resolution.status !== "resolved") {
    return { status: resolution.status, residual: Infinity, satisfied: false, diagnostics: resolution.diagnostics, semantics: constraint.semantics };
  }
  const resolved = resolution.resolved;
  const fail = (message, code = "constraintEvaluationUnsupported") => ({
    status: "unsupported",
    residual: Infinity,
    satisfied: false,
    diagnostics: [diagnostic(code, message)],
    semantics: constraint.semantics,
  });

  switch (constraint.kind) {
    case "fix": {
      let residual = 0;
      const anchors = constraint.anchors ?? { vertices: {}, entities: {} };
      for (const [vertexId, anchor] of Object.entries(anchors.vertices ?? {})) {
        const found = findVertexInWorld(world, vertexId);
        if (!found) return fail(`fixed vertex ${vertexId} missing`, "staleVertexBinding");
        residual = Math.max(residual, vDist(found.position, anchor));
      }
      for (const [entityId, anchor] of Object.entries(anchors.entities ?? {})) {
        const entity = findEntityInWorld(world, entityId);
        if (!entity) return fail(`fixed entity ${entityId} missing`, "staleEntityBinding");
        for (const [vertexId, point] of Object.entries(anchor.vertices ?? {})) {
          const vertex = entity.vertexSpecs.find((entry) => entry.id === vertexId);
          if (!vertex) return fail(`fixed vertex ${vertexId} no longer exists`, "staleVertexBinding");
          residual = Math.max(residual, vDist(vertexPosition(entity, vertex.role), point));
        }
        if (radiusOfEntity(entity) !== null && anchor.spec?.radius !== undefined) {
          residual = Math.max(residual, Math.abs(entity.spec.radius - anchor.spec.radius));
        }
      }
      return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "coincident": {
      const first = resolved[0];
      const second = resolved[1];
      let residual = Infinity;
      if (first.kind === "vertex" && second.kind === "vertex") {
        residual = vDist(first.position, second.position);
      } else if (first.kind === "vertex" && second.kind === "entity" && second.entity.kind === "line") {
        const { a, d } = lineOfEntity(second.entity);
        residual = Math.abs(vCross(vSub(first.position, a), vNorm(d)));
      } else if (first.kind === "entity" && first.entity.kind === "line" && second.kind === "vertex") {
        const { a, d } = lineOfEntity(first.entity);
        residual = Math.abs(vCross(vSub(second.position, a), vNorm(d)));
      } else if (first.kind === "vertex" && second.kind === "entity") {
        const center = centerOfEntity(second.entity);
        residual = center ? vDist(first.position, center) : Infinity;
      } else {
        return fail("coincident binding combination is unsupported");
      }
      return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "concentric": {
      const firstCenter = centerOfEntity(resolved[0]?.entity);
      const secondCenter = centerOfEntity(resolved[1]?.entity);
      if (!firstCenter || !secondCenter) return fail("concentric requires circle/arc entities");
      const residual = vDist(firstCenter, secondCenter);
      return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "equal": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      let residual = Infinity;
      if (first?.kind === "line" && second?.kind === "line") {
        residual = Math.abs(vDist(first.spec.start, first.spec.end) - vDist(second.spec.start, second.spec.end));
      } else if (["circle", "arc"].includes(first?.kind) && ["circle", "arc"].includes(second?.kind)) {
        residual = Math.abs(first.spec.radius - second.spec.radius);
      }
      if (!Number.isFinite(residual)) return fail("equal requires compatible length/radius measures");
      return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "horizontal":
    case "vertical": {
      const lineEntity = resolved[0]?.kind === "entity" && resolved[0].entity.kind === "line" ? resolved[0].entity : null;
      let residual;
      if (lineEntity) {
        residual = constraint.kind === "horizontal"
          ? Math.abs(lineEntity.spec.end.y - lineEntity.spec.start.y)
          : Math.abs(lineEntity.spec.end.x - lineEntity.spec.start.x);
      } else if (resolved.length === 2) {
        const a = positionOfResolved(resolved[0]);
        const b = positionOfResolved(resolved[1]);
        if (!a || !b) return fail(`${constraint.kind} requires positions`);
        residual = constraint.kind === "horizontal" ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x);
      } else {
        return fail(`${constraint.kind} binding combination is unsupported`);
      }
      return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "midpoint": {
      if (resolved.length === 2) {
        const point = resolved[0].kind === "vertex" ? resolved[0].position : centerOfEntity(resolved[0].entity);
        const target = resolved[1].entity;
        const a = target?.kind === "line" ? target.spec.start : resolved[1].entity?.kind === "arc"
          ? vAdd(target.spec.center, vScale(vec(Math.cos(target.spec.startAngle), Math.sin(target.spec.startAngle)), target.spec.radius))
          : null;
        const b = target?.kind === "line" ? target.spec.end : resolved[1].entity?.kind === "arc"
          ? vAdd(target.spec.center, vScale(vec(Math.cos(target.spec.endAngle), Math.sin(target.spec.endAngle)), target.spec.radius))
          : null;
        if (!point || !a || !b) return fail("midpoint requires a point and line/arc");
        const mid = vScale(vAdd(a, b), 0.5);
        const residual = vDist(point, mid);
        return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
      }
      if (resolved.length === 3 && resolved.every((entry) => entry.kind === "vertex")) {
        const mid = vScale(vAdd(resolved[0].position, resolved[2].position), 0.5);
        const residual = vDist(resolved[1].position, mid);
        return { status: "ok", residual, satisfied: residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
      }
      return fail("midpoint binding combination is unsupported");
    }
    case "parallel":
    case "perpendicular": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (first?.kind !== "line" || second?.kind !== "line") return fail(`${constraint.kind} requires two lines`);
      const d1 = vNorm(vSub(first.spec.end, first.spec.start));
      const d2 = vNorm(vSub(second.spec.end, second.spec.start));
      const residual = constraint.kind === "parallel" ? Math.abs(vCross(d1, d2)) : Math.abs(vDot(d1, d2));
      return { status: "ok", residual, satisfied: residual <= SOLVER_ANGLE_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "normal": {
      const planeBinding = constraint.bindings.find((binding) => binding.ref.kind === "external" && binding.ref.ref.kind === "plane");
      if (planeBinding) {
        const plane = bindingExternal(world, planeBinding);
        const curveEntry = resolved.find((entry) => entry.kind === "entity" || entry.kind === "vertex");
        const entity = curveEntry?.kind === "entity" ? curveEntry.entity : curveEntry?.entity;
        const differential = entity ? curveDifferential(entity, sideOfBinding(curveEntry.binding)) : null;
        if (!plane?.geometry?.normal || !differential) return fail("normal curve-plane requires a curve and plane");
        const normal = vNorm(plane.geometry.normal);
        const tangent = unitTangent(differential);
        const residual = Math.abs(vCross(tangent, normal));
        return { status: "ok", residual, satisfied: residual <= SOLVER_ANGLE_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
      }
      const lineEntry = resolved.find((entry) => entry.kind === "entity" && entry.entity.kind === "line");
      const curveEntry = resolved.find((entry) => entry.kind === "entity" && entry.entity.kind !== "line");
      if (!lineEntry || !curveEntry) return fail("normal line-curve requires a line and a curve");
      const differential = curveDifferential(curveEntry.entity, sideOfBinding(curveEntry.binding));
      if (!differential) return fail("normal curve differential unsupported");
      const lineDirection = vNorm(vSub(lineEntry.entity.spec.end, lineEntry.entity.spec.start));
      const residual = Math.abs(vDot(lineDirection, unitTangent(differential)));
      return { status: "ok", residual, satisfied: residual <= SOLVER_ANGLE_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "pierce": {
      const pointEntry = resolved.find((entry) => entry.kind === "vertex");
      const externalEntry = resolved.find((entry) => entry.kind === "external");
      if (!pointEntry || !externalEntry?.record?.geometry?.piercePoint) {
        return fail("pierce requires a point and a resolved external curve intersection");
      }
      const pierce = externalEntry.record.geometry.piercePoint;
      const residual = vDist(pointEntry.position, pierce);
      return {
        status: "ok",
        residual,
        satisfied: residual <= SOLVER_LENGTH_TOLERANCE,
        diagnostics: [],
        semantics: constraint.semantics,
        externalRef: externalEntry.record.externalRefId,
        externalRevision: externalEntry.record.revision,
      };
    }
    case "symmetric": {
      const measured = measureSymmetric(world, constraint, resolved);
      if (measured.status !== "ok") return fail("symmetric binding combination is unsupported");
      return { status: "ok", residual: measured.residual, satisfied: measured.residual <= SOLVER_LENGTH_TOLERANCE, diagnostics: [], semantics: constraint.semantics };
    }
    case "tangent":
    case "curvature":
    case "flow": {
      const firstEntry = resolved[0];
      const secondEntry = resolved[1];
      const firstEntity = firstEntry?.kind === "entity" ? firstEntry.entity : firstEntry?.entity;
      const secondEntity = secondEntry?.kind === "entity" ? secondEntry.entity : secondEntry?.entity;
      const firstDiff = firstEntity ? curveDifferential(firstEntity, sideOfBinding(firstEntry.binding)) : null;
      const secondDiff = secondEntity ? curveDifferential(secondEntity, sideOfBinding(secondEntry.binding)) : null;
      if (!firstDiff || !secondDiff) return fail(`${constraint.kind} requires differentiable curves`);
      const t1 = unitTangent(firstDiff);
      const t2 = unitTangent(secondDiff);
      let residual = Math.abs(vCross(t1, t2));
      if (vDot(t1, t2) < 0) residual = Math.max(residual, 1);
      const curvature1 = curvatureFromDerivatives(firstDiff.d1, firstDiff.d2, firstDiff.d3);
      const curvature2 = curvatureFromDerivatives(secondDiff.d1, secondDiff.d2, secondDiff.d3);
      if (constraint.kind === "curvature") {
        residual = Math.max(residual, Math.abs(curvature1.kappa - curvature2.kappa));
      }
      if (constraint.kind === "flow") {
        residual = Math.max(residual, Math.abs(curvature1.kappa - curvature2.kappa));
        residual = Math.max(residual, Math.abs(curvature1.dKappaDs - curvature2.dKappaDs));
      }
      const tolerance = constraint.kind === "tangent"
        ? SOLVER_ANGLE_TOLERANCE
        : constraint.kind === "curvature"
          ? CURVATURE_TOLERANCE
          : FLOW_TOLERANCE;
      return { status: "ok", residual, satisfied: residual <= tolerance, diagnostics: [], semantics: constraint.semantics };
    }
    case "dimension": {
      const measured = measureDimension(world, constraint, resolved);
      if (measured.status !== "ok") return measured;
      if (constraint.dimension.driving === false) {
        return { status: "ok", residual: 0, satisfied: true, measured: measured.value, diagnostics: [], semantics: constraint.semantics };
      }
      const residual = Math.abs(measured.value - constraint.dimension.evaluated.value);
      return {
        status: "ok",
        residual,
        satisfied: residual <= (constraint.dimension.evaluated.dimension === "angle" ? SOLVER_ANGLE_TOLERANCE : SOLVER_LENGTH_TOLERANCE),
        measured: measured.value,
        diagnostics: [],
        semantics: constraint.semantics,
      };
    }
    default:
      return fail(`constraint kind ${constraint.kind} is not evaluable`, "unknownConstraintKind");
  }
}

function angleBetweenDirections(d1, d2, branch) {
  const a = vNorm(d1);
  const b = vNorm(d2);
  const dot = vDot(a, b);
  const cross = vCross(a, b);
  const unsigned = Math.acos(Math.max(-1, Math.min(1, Math.abs(dot))));
  if (branch === "obtuse") return Math.PI - unsigned;
  if (branch === "directed") {
    let angle = Math.atan2(cross, dot);
    if (angle < 0) angle += TAU;
    return angle;
  }
  return unsigned;
}

function measureDimension(world, constraint, resolved) {
  const subfamily = constraint.dimension?.subfamily;
  switch (subfamily) {
    case "horizontal": {
      const a = positionOfResolved(resolved[0]);
      const b = positionOfResolved(resolved[1]);
      if (!a || !b) return { status: "unsupported" };
      return { status: "ok", value: Math.abs(b.x - a.x) };
    }
    case "vertical": {
      const a = positionOfResolved(resolved[0]);
      const b = positionOfResolved(resolved[1]);
      if (!a || !b) return { status: "unsupported" };
      return { status: "ok", value: Math.abs(b.y - a.y) };
    }
    case "minimumDistance": {
      const measured = measureMinimumDistance(world, resolved);
      return measured.status === "ok" ? { status: "ok", value: measured.value } : measured;
    }
    case "angle": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (first?.kind !== "line" || second?.kind !== "line") return { status: "unsupported" };
      const d1 = vSub(first.spec.end, first.spec.start);
      const d2 = vSub(second.spec.end, second.spec.start);
      return { status: "ok", value: angleBetweenDirections(d1, d2, constraint.dimension.branch) };
    }
    case "diameter": {
      const entity = resolved[0]?.entity;
      const radius = radiusOfEntity(entity);
      return radius === null ? { status: "unsupported" } : { status: "ok", value: radius * 2 };
    }
    case "radius": {
      const radius = radiusOfEntity(resolved[0]?.entity);
      return radius === null ? { status: "unsupported" } : { status: "ok", value: radius };
    }
    case "arcLength": {
      const entity = resolved[0]?.entity;
      if (entity?.kind !== "arc") return { status: "unsupported" };
      return { status: "ok", value: entity.spec.radius * Math.abs(entity.spec.sweep) };
    }
    case "splinePoint": {
      const a = positionOfResolved(resolved[0]);
      const b = positionOfResolved(resolved[1]);
      if (!a || !b) return { status: "unsupported" };
      return { status: "ok", value: vDist(a, b) };
    }
    case "sketchToPlane": {
      const vertexEntry = resolved.find((entry) => entry.kind === "vertex");
      const externalEntry = resolved.find((entry) => entry.kind === "external");
      if (!vertexEntry || !externalEntry?.record?.geometry?.point || !externalEntry.record.geometry.normal) {
        return { status: "unsupported" };
      }
      return { status: "ok", value: signedDistanceToPlane(vertexEntry.position, externalEntry.record.geometry) };
    }
    case "centerline": {
      const first = resolved[0]?.entity;
      const axis = axisLineOf(world, constraint.bindings[2]);
      const center = centerOfEntity(first);
      if (!axis || !center) return { status: "unsupported" };
      const normal = vNorm(vec(-axis.d.y, axis.d.x));
      return { status: "ok", value: Math.abs(vDot(vSub(center, axis.a), normal)) };
    }
    default:
      return { status: "unsupported" };
  }
}

/* --------------------------- adjustments ---------------------------------- */

function applyDrag(world, drag, fixedVertexIds, fixedEntityIds) {
  if (!drag || typeof drag !== "object") return false;
  const found = findVertexInWorld(world, drag.vertexId);
  if (!found) return false;
  if (fixedVertexIds.has(drag.vertexId) || fixedEntityIds.has(found.entity.id)) return false;
  if (!isFiniteVec(drag.position)) return false;
  return setVertexPosition(found.entity, found.role, drag.position);
}

function fixedSets(world, constraints) {
  const fixedVertexIds = new Set();
  const fixedEntityIds = new Set();
  for (const constraint of constraints) {
    if (constraint.kind !== "fix") continue;
    for (const binding of constraint.bindings) {
      if (binding.ref.kind === "vertex") fixedVertexIds.add(binding.ref.id);
      if (binding.ref.kind === "entity") {
        fixedEntityIds.add(binding.ref.id);
        const entity = findEntityInWorld(world, binding.ref.id);
        if (entity) for (const vertex of entity.vertexSpecs) fixedVertexIds.add(vertex.id);
      }
    }
  }
  return { fixedVertexIds, fixedEntityIds };
}

function setEntityRadius(entity, radius) {
  if (!entity || !["circle", "arc"].includes(entity.kind) || !(radius > 0)) return false;
  if (Math.abs(entity.spec.radius - radius) <= CLOSURE_TOLERANCE) return false;
  entity.spec.radius = radius;
  return true;
}

function setLineDirection(entity, direction) {
  if (entity?.kind !== "line") return false;
  const length = vDist(entity.spec.start, entity.spec.end);
  entity.spec.end = vAdd(entity.spec.start, vScale(vNorm(direction), length));
  return true;
}

function projectPointToInfiniteLine(point, line) {
  const direction = vNorm(line.d);
  const t = vDot(vSub(point, line.a), direction);
  return vAdd(line.a, vScale(direction, t));
}

function applyConstraintAdjustment(world, constraint) {
  const resolution = resolveConstraintBindings(world, constraint);
  if (resolution.status !== "resolved") return false;
  const resolved = resolution.resolved;
  const posOf = (entry, fallbackEntity) => (entry?.kind === "vertex" ? entry.position : fallbackEntity ? centerOfEntity(fallbackEntity) : null);

  switch (constraint.kind) {
    case "fix": {
      const anchors = constraint.anchors ?? { vertices: {}, entities: {} };
      let changed = false;
      for (const [entityId, anchor] of Object.entries(anchors.entities ?? {})) {
        const entity = findEntityInWorld(world, entityId);
        if (entity) {
          const before = stableStringify(entity.spec);
          entity.spec = jsonClone(anchor.spec);
          if (stableStringify(entity.spec) !== before) changed = true;
        }
      }
      for (const [vertexId, anchor] of Object.entries(anchors.vertices ?? {})) {
        const found = findVertexInWorld(world, vertexId);
        if (found && vDist(found.position, anchor) > CLOSURE_TOLERANCE) {
          setVertexPosition(found.entity, found.role, anchor);
          changed = true;
        }
      }
      return changed;
    }
    case "coincident": {
      const first = resolved[0];
      const second = resolved[1];
      if (first.kind === "vertex" && second.kind === "entity" && second.entity.kind === "line") {
        const target = projectPointToInfiniteLine(first.position, lineOfEntity(second.entity));
        if (vDist(target, first.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(first.entity, first.role, target);
          return true;
        }
      } else if (first.kind === "vertex" && second.kind === "vertex") {
        if (vDist(first.position, second.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(first.entity, first.role, second.position);
          return true;
        }
      }
      return false;
    }
    case "concentric": {
      const firstCenter = centerOfEntity(resolved[0]?.entity);
      const second = resolved[1]?.entity;
      const secondCenter = centerOfEntity(second);
      if (firstCenter && secondCenter && vDist(firstCenter, secondCenter) > CLOSURE_TOLERANCE) {
        second.spec.center = vec(firstCenter.x, firstCenter.y);
        return true;
      }
      return false;
    }
    case "equal": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (first?.kind === "line" && second?.kind === "line") {
        const length = vDist(first.spec.start, first.spec.end);
        const secondLength = vDist(second.spec.start, second.spec.end);
        if (Math.abs(length - secondLength) > CLOSURE_TOLERANCE) {
          setLineDirection(second, vSub(second.spec.end, second.spec.start));
          second.spec.end = vAdd(second.spec.start, vScale(vNorm(vSub(second.spec.end, second.spec.start)), length));
          return true;
        }
      } else if (["circle", "arc"].includes(first?.kind) && ["circle", "arc"].includes(second?.kind)) {
        if (Math.abs(first.spec.radius - second.spec.radius) > CLOSURE_TOLERANCE) {
          second.spec.radius = first.spec.radius;
          return true;
        }
      }
      return false;
    }
    case "horizontal":
    case "vertical": {
      const lineEntity = resolved[0]?.kind === "entity" && resolved[0].entity.kind === "line" ? resolved[0].entity : null;
      if (lineEntity) {
        const spec = lineEntity.spec;
        if (constraint.kind === "horizontal") {
          const average = (spec.start.y + spec.end.y) / 2;
          if (Math.abs(spec.start.y - average) > CLOSURE_TOLERANCE || Math.abs(spec.end.y - average) > CLOSURE_TOLERANCE) {
            spec.start.y = average;
            spec.end.y = average;
            return true;
          }
        } else {
          const average = (spec.start.x + spec.end.x) / 2;
          if (Math.abs(spec.start.x - average) > CLOSURE_TOLERANCE || Math.abs(spec.end.x - average) > CLOSURE_TOLERANCE) {
            spec.start.x = average;
            spec.end.x = average;
            return true;
          }
        }
      } else if (resolved.length === 2) {
        const first = resolved[0];
        const second = resolved[1];
        if (first.kind === "vertex" && second.kind === "vertex") {
          if (constraint.kind === "horizontal" && Math.abs(first.position.y - second.position.y) > CLOSURE_TOLERANCE) {
            setVertexPosition(second.entity, second.role, vec(second.position.x, first.position.y));
            return true;
          }
          if (constraint.kind === "vertical" && Math.abs(first.position.x - second.position.x) > CLOSURE_TOLERANCE) {
            setVertexPosition(second.entity, second.role, vec(first.position.x, second.position.y));
            return true;
          }
        }
      }
      return false;
    }
    case "midpoint": {
      if (resolved.length >= 2) {
        const pointEntry = resolved[0].kind === "vertex" ? resolved[0] : resolved.find((entry) => entry.kind === "vertex");
        const target = resolved.find((entry) => entry.kind === "entity");
        if (pointEntry && target?.entity) {
          const entity = target.entity;
          let a;
          let b;
          if (entity.kind === "line") {
            a = entity.spec.start;
            b = entity.spec.end;
          } else if (entity.kind === "arc") {
            a = vAdd(entity.spec.center, vec(Math.cos(entity.spec.startAngle), Math.sin(entity.spec.startAngle)));
            b = vAdd(entity.spec.center, vec(Math.cos(entity.spec.endAngle), Math.sin(entity.spec.endAngle)));
          }
          if (a && b) {
            const mid = vScale(vAdd(a, b), 0.5);
            if (vDist(pointEntry.position, mid) > CLOSURE_TOLERANCE) {
              setVertexPosition(pointEntry.entity, pointEntry.role, mid);
              return true;
            }
          }
        }
      }
      return false;
    }
    case "parallel":
    case "perpendicular": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (first?.kind === "line" && second?.kind === "line") {
        const d1 = vSub(first.spec.end, first.spec.start);
        const d2 = vSub(second.spec.end, second.spec.start);
        const needsAdjustment = constraint.kind === "parallel"
          ? Math.abs(vCross(vNorm(d2), vNorm(d1))) > SOLVER_ANGLE_TOLERANCE
          : Math.abs(vDot(vNorm(d2), vNorm(d1))) > SOLVER_ANGLE_TOLERANCE;
        if (!needsAdjustment) return false;
        let target = constraint.kind === "parallel" ? d1 : vRotate(d1, Math.PI / 2);
        if (vDot(target, d2) < 0) target = vScale(target, -1);
        setLineDirection(second, target);
        return true;
      }
      return false;
    }
    case "symmetric": {
      const axis = axisLineOf(world, constraint.bindings[2]);
      if (!axis) return false;
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (!first || !second) return false;
      const direction = vNorm(axis.d);
      const normal = vec(-direction.y, direction.x);
      const reflect = (point) => {
        const offset = vDot(vSub(point, axis.a), normal);
        return vSub(point, vScale(normal, 2 * offset));
      };
      if (first.kind === "point" && second.kind === "point") {
        const target = reflect(first.spec.position);
        if (vDist(target, second.spec.position) > CLOSURE_TOLERANCE) {
          second.spec.position = target;
          return true;
        }
      } else if (first.kind === "line" && second.kind === "line") {
        const targetStart = reflect(first.spec.start);
        const targetEnd = reflect(first.spec.end);
        if (vDist(targetStart, second.spec.start) > CLOSURE_TOLERANCE || vDist(targetEnd, second.spec.end) > CLOSURE_TOLERANCE) {
          second.spec.start = targetStart;
          second.spec.end = targetEnd;
          return true;
        }
      }
      return false;
    }
    case "pierce": {
      const pointEntry = resolved.find((entry) => entry.kind === "vertex");
      const externalEntry = resolved.find((entry) => entry.kind === "external");
      const pierce = externalEntry?.record?.geometry?.piercePoint;
      if (pointEntry && pierce && vDist(pointEntry.position, pierce) > CLOSURE_TOLERANCE) {
        setVertexPosition(pointEntry.entity, pointEntry.role, pierce);
        return true;
      }
      return false;
    }
    case "dimension": {
      if (constraint.dimension?.driving === false) return false;
      return applyDimensionAdjustment(world, constraint, resolved, posOf);
    }
    default:
      return false;
  }
}

function applyDimensionAdjustment(world, constraint, resolved, posOf) {
  const nominal = constraint.dimension.evaluated.value;
  const subfamily = constraint.dimension.subfamily;
  switch (subfamily) {
    case "horizontal": {
      const first = resolved[0];
      const second = resolved[1];
      if (first?.kind === "vertex" && second?.kind === "vertex") {
        const sign = second.position.x >= first.position.x ? 1 : -1;
        const target = vec(first.position.x + sign * nominal, second.position.y);
        if (vDist(target, second.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(second.entity, second.role, target);
          return true;
        }
      }
      return false;
    }
    case "vertical": {
      const first = resolved[0];
      const second = resolved[1];
      if (first?.kind === "vertex" && second?.kind === "vertex") {
        const sign = second.position.y >= first.position.y ? 1 : -1;
        const target = vec(second.position.x, first.position.y + sign * nominal);
        if (vDist(target, second.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(second.entity, second.role, target);
          return true;
        }
      }
      return false;
    }
    case "radius":
    case "diameter": {
      const entity = resolved[0]?.entity;
      const target = subfamily === "diameter" ? nominal / 2 : nominal;
      return setEntityRadius(entity, target);
    }
    case "arcLength": {
      const entity = resolved[0]?.entity;
      if (entity?.kind !== "arc" || Math.abs(entity.spec.sweep) <= 0) return false;
      return setEntityRadius(entity, nominal / Math.abs(entity.spec.sweep));
    }
    case "angle": {
      const first = resolved[0]?.entity;
      const second = resolved[1]?.entity;
      if (first?.kind !== "line" || second?.kind !== "line") return false;
      const d1 = vSub(first.spec.end, first.spec.start);
      const d2 = vSub(second.spec.end, second.spec.start);
      const sign = vCross(d1, d2) >= 0 ? 1 : -1;
      const target = vRotate(d1, sign * nominal);
      if (Math.abs(angleBetweenDirections(d1, d2, constraint.dimension.branch) - nominal) > SOLVER_ANGLE_TOLERANCE) {
        setLineDirection(second, target);
        return true;
      }
      return false;
    }
    case "minimumDistance": {
      const measured = measureMinimumDistance(world, resolved);
      if (measured.status !== "ok") return false;
      if (measured.kind === "pointLine" && measured.closest) {
        const pointEntry = resolved.find((entry) => entry.kind === "vertex");
        const lineEntry = resolved.find((entry) => entry.kind === "entity" && entry.entity.kind === "line");
        if (pointEntry && lineEntry) {
          const lineDirection = vNorm(vSub(lineEntry.entity.spec.end, lineEntry.entity.spec.start));
          const normal = vec(-lineDirection.y, lineDirection.x);
          const side = Math.sign(vDot(vSub(pointEntry.position, lineEntry.entity.spec.start), normal)) || 1;
          const target = vAdd(measured.closest.foot, vScale(normal, side * nominal));
          if (vDist(target, pointEntry.position) > CLOSURE_TOLERANCE) {
            setVertexPosition(pointEntry.entity, pointEntry.role, target);
            return true;
          }
        }
      }
      if (measured.kind === "entityPointLine" && measured.closest && measured.pointEntity && measured.lineEntity) {
        const lineDirection = vNorm(vSub(measured.lineEntity.spec.end, measured.lineEntity.spec.start));
        const normal = vec(-lineDirection.y, lineDirection.x);
        const side = Math.sign(vDot(vSub(measured.pointEntity.spec.position, measured.lineEntity.spec.start), normal)) || 1;
        const target = vAdd(measured.closest.foot, vScale(normal, side * nominal));
        if (vDist(target, measured.pointEntity.spec.position) > CLOSURE_TOLERANCE) {
          measured.pointEntity.spec.position = target;
          return true;
        }
      }
      return false;
    }
    case "splinePoint": {
      const first = resolved[0];
      const second = resolved[1];
      if (first?.kind === "vertex" && second?.kind === "vertex") {
        const direction = vDist(first.position, second.position) > CLOSURE_TOLERANCE
          ? vNorm(vSub(second.position, first.position))
          : vec(1, 0);
        const target = vAdd(first.position, vScale(direction, nominal));
        if (vDist(target, second.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(second.entity, second.role, target);
          return true;
        }
      }
      return false;
    }
    case "sketchToPlane": {
      const pointEntry = resolved.find((entry) => entry.kind === "vertex");
      const externalEntry = resolved.find((entry) => entry.kind === "external");
      const plane = externalEntry?.record?.geometry;
      if (pointEntry && plane?.point && plane?.normal) {
        const target = vAdd(plane.point, vScale(vNorm(plane.normal), nominal));
        if (vDist(target, pointEntry.position) > CLOSURE_TOLERANCE) {
          setVertexPosition(pointEntry.entity, pointEntry.role, target);
          return true;
        }
      }
      return false;
    }
    case "centerline": {
      const axis = axisLineOf(world, constraint.bindings[2]);
      const firstEntity = resolved[0]?.entity;
      const secondEntity = resolved[1]?.entity;
      if (!axis || !firstEntity || !secondEntity) return false;
      const direction = vNorm(axis.d);
      const normal = vec(-direction.y, direction.x);
      const move = (entity, sign) => {
        const center = centerOfEntity(entity);
        if (!center) return false;
        const foot = vAdd(axis.a, vScale(direction, vDot(vSub(center, axis.a), direction)));
        const target = vAdd(foot, vScale(normal, sign * nominal));
        if (vDist(target, center) <= CLOSURE_TOLERANCE) return false;
        if (entity.kind === "point") {
          entity.spec.position = target;
          return true;
        }
        if (entity.kind === "line") {
          const delta = vSub(target, center);
          entity.spec.start = vAdd(entity.spec.start, delta);
          entity.spec.end = vAdd(entity.spec.end, delta);
          return true;
        }
        if (entity.spec.center) {
          entity.spec.center = vAdd(center, vSub(target, center));
          return true;
        }
        return false;
      };
      let changed = false;
      if (move(firstEntity, -1)) changed = true;
      if (move(secondEntity, 1)) changed = true;
      return changed;
    }
    default:
      return false;
  }
}

/* --------------------------- solvedHash / envelope ------------------------- */

function solvedEntitySnapshot(world) {
  return world.entities.map((entity) => ({
    id: entity.id,
    kind: entity.kind,
    class: entity.class,
    classification: entity.classification,
    profileEligible: entity.profileEligible,
    construction: entity.construction,
    spec: jsonClone(entity.spec),
    vertexSpecs: jsonClone(entity.vertexSpecs),
    curveIds: jsonClone(entity.curveIds),
    generatedEdges: jsonClone(entity.generatedEdges ?? []),
  }));
}

export function computeSolvedHash(result) {
  return `sketch-solved-v1:${stableStringify({
    sketchRevision: result.sketchRevision,
    designHash: result.designHash,
    config: result.config,
    status: result.status,
    dof: result.dof,
    residualMax: result.residualMax,
    iterations: result.iterations,
    solverId: result.solverId,
    solverVersion: result.solverVersion,
    lengthTolerance: result.lengthTolerance,
    angleTolerance: result.angleTolerance,
    seed: result.seed,
    failedConstraintIds: result.failedConstraintIds,
    redundantConstraintIds: result.redundantConstraintIds,
    conflictRank: result.conflictRank,
    solved: result.solved,
  })}`;
}

const SOLVE_STATUSES = new Set(["solved", "underConstrained", "overConstrained", "failed"]);

export function validateSolveEnvelope(result) {
  const required = [
    "sketchRevision",
    "designHash",
    "status",
    "dof",
    "residualMax",
    "iterations",
    "solverId",
    "solverVersion",
    "lengthTolerance",
    "angleTolerance",
    "seed",
    "diagnostics",
    "failedConstraintIds",
    "redundantConstraintIds",
    "conflictRank",
    "solvedHash",
    "validity",
  ];
  if (!result || typeof result !== "object") {
    return { ok: false, diagnostics: [diagnostic("invalidSolveEnvelope", "solve result is missing")] };
  }
  const missing = required.filter((key) => result[key] === undefined);
  if (missing.length > 0) {
    return { ok: false, diagnostics: [diagnostic("invalidSolveEnvelope", "solve envelope is incomplete", { missing })] };
  }
  if (!SOLVE_STATUSES.has(result.status)) {
    return { ok: false, diagnostics: [diagnostic("invalidSolveEnvelope", `unknown solve status ${result.status}`)] };
  }
  for (const key of ["dof", "residualMax", "iterations", "lengthTolerance", "angleTolerance", "seed"]) {
    if (!isFiniteNumber(result[key])) {
      return { ok: false, diagnostics: [diagnostic("invalidSolveEnvelope", `${key} must be a finite number`, { key, value: result[key] })] };
    }
  }
  if (!Array.isArray(result.diagnostics) || !Array.isArray(result.failedConstraintIds) || !Array.isArray(result.redundantConstraintIds) || !Array.isArray(result.conflictRank)) {
    return { ok: false, diagnostics: [diagnostic("invalidSolveEnvelope", "solve envelope arrays are malformed")] };
  }
  const recomputed = computeSolvedHash(result);
  if (recomputed !== result.solvedHash) {
    return {
      ok: false,
      diagnostics: [diagnostic("solvedHashMismatch", "solvedHash does not match the solve input/envelope", {
        expected: recomputed,
        actual: result.solvedHash,
      })],
    };
  }
  return { ok: true, diagnostics: [] };
}

/* --------------------------- solve ---------------------------------------- */

export function solveSketch(sketch, options = {}) {
  const designHash = sketch.designHash();
  const maxIterations = options.maxIterations ?? 20;
  const seed = options.seed ?? SOLVER_ENVELOPE.seed;
  const config = options.config ?? { units: sketch.unitSystem };
  const base = {
    sketchRevision: sketch.revision,
    designHash,
    config,
    solverId: SOLVER_ENVELOPE.solverId,
    solverVersion: SOLVER_ENVELOPE.solverVersion,
    lengthTolerance: SOLVER_ENVELOPE.lengthTolerance,
    angleTolerance: SOLVER_ENVELOPE.angleTolerance,
    seed,
  };

  const world = {
    sketchId: sketch.sketchId,
    revision: sketch.revision,
    plane: sketch.plane,
    unitSystem: sketch.unitSystem,
    identity: sketch.identity,
    entities: jsonClone(sketch.entities()),
    constraints: jsonClone(sketch.constraints()),
    externalRefs: sketch.world().externalRefs,
  };

  const resolveFailures = [];
  for (const constraint of world.constraints) {
    const resolution = resolveConstraintBindings(world, constraint);
    if (resolution.status !== "resolved") resolveFailures.push(...resolution.diagnostics);
  }
  if (resolveFailures.length > 0) {
    const result = {
      ...base,
      status: "failed",
      dof: 0,
      residualMax: 0,
      iterations: 0,
      diagnostics: resolveFailures,
      failedConstraintIds: [],
      redundantConstraintIds: [],
      conflictRank: [],
      acceptedAsDrivenIds: [],
      solved: { entities: solvedEntitySnapshot(world), vertexPositions: {}, draggedSet: [] },
    };
    result.solvedHash = computeSolvedHash(result);
    result.ok = false;
    result.validity = { valid: false, outputEligible: false, envelopeComplete: true, residualsFinite: true, solvedHashMatches: true };
    return result;
  }

  if (options.simulateFailure) {
    const mode = options.simulateFailure.mode ?? "nonConvergence";
    const code = mode === "iterationBudget" ? "iterationBudgetExceeded" : mode === "deadline" ? "deadlineExceeded" : "nonConvergence";
    const result = {
      ...base,
      status: "failed",
      dof: 0,
      residualMax: options.simulateFailure.residualMax ?? 1e-3,
      iterations: maxIterations,
      diagnostics: [
        diagnostic(code, `solver failure simulated: ${mode}`, {
          mode,
          maxIterations,
          residualMax: options.simulateFailure.residualMax ?? 1e-3,
        }),
      ],
      failedConstraintIds: [],
      redundantConstraintIds: [],
      conflictRank: [],
      acceptedAsDrivenIds: [],
      solved: { entities: solvedEntitySnapshot(world), vertexPositions: {}, draggedSet: [] },
    };
    result.solvedHash = computeSolvedHash(result);
    result.ok = false;
    result.validity = { valid: false, outputEligible: false, envelopeComplete: true, residualsFinite: true, solvedHashMatches: true };
    return result;
  }

  const analysis = analyzeConstraints(world);
  const conflictDiagnostics = analysis.conflicts.map((conflict) => diagnostic("conflictingConstraints", `${conflict.reason}`, {
    failedConstraintId: conflict.failedConstraintId,
    redundantConstraintId: conflict.redundantConstraintId,
    reason: conflict.reason,
    values: conflict.values,
  }));
  const duplicateDiagnostics = analysis.duplicates.map((duplicate) => diagnostic("duplicateConstraint", "duplicate constraint is redundant", duplicate));
  const acceptedAsDrivenIds = [];
  const acceptedDrivenDiagnostics = [];
  for (const constraint of world.constraints) {
    if (constraint.acceptedAsDriven && constraint.dimension?.driving === false) {
      acceptedAsDrivenIds.push(constraint.id);
      acceptedDrivenDiagnostics.push(diagnostic("acceptedAsDriven", "dimension was explicitly accepted as driven", {
        constraintIds: [constraint.id, ...(constraint.acceptedConflictIds ?? [])],
      }));
    }
  }

  // A conflicting/over-budget sketch is diagnosed before any numeric pass; no
  // projection loop can mask it or oscillate between fixed and driving targets.
  if (analysis.conflicts.length > 0 || analysis.rank > analysis.baseDof) {
    const diagnostics = [...conflictDiagnostics, ...duplicateDiagnostics, ...acceptedDrivenDiagnostics];
    if (analysis.overBudget) {
      diagnostics.push(diagnostic("overConstrained", "constraint rank exceeds sketch DOF", {
        rank: analysis.rank,
        baseDof: analysis.baseDof,
        redundantConstraintIds: analysis.redundantConstraintIds,
      }));
    }
    const result = {
      ...base,
      status: "overConstrained",
      dof: 0,
      residualMax: 0,
      iterations: 0,
      diagnostics,
      failedConstraintIds: analysis.failedConstraintIds,
      redundantConstraintIds: analysis.redundantConstraintIds,
      conflictRank: analysis.conflictRank,
      acceptedAsDrivenIds,
      residuals: [],
      solved: {
        entities: solvedEntitySnapshot(world),
        vertexPositions: solvedPositions(world),
        draggedSet: options.drag ? [options.drag.vertexId] : [],
      },
    };
    result.solvedHash = computeSolvedHash(result);
    result.ok = false;
    result.validity = { valid: false, outputEligible: false, envelopeComplete: true, residualsFinite: true, solvedHashMatches: true };
    return result;
  }

  const { fixedVertexIds, fixedEntityIds } = fixedSets(world, world.constraints);
  applyDrag(world, options.drag, fixedVertexIds, fixedEntityIds);

  const adjustableKinds = new Set([
    "fix",
    "coincident",
    "concentric",
    "equal",
    "horizontal",
    "vertical",
    "midpoint",
    "parallel",
    "perpendicular",
    "symmetric",
    "pierce",
    "dimension",
  ]);
  let iterations = 0;
  let converged = false;
  const orderedConstraints = [...world.constraints].sort((left, right) => left.createdSeq - right.createdSeq);
  while (iterations < maxIterations) {
    iterations += 1;
    let changed = false;
    for (const constraint of orderedConstraints) {
      if (!adjustableKinds.has(constraint.kind)) continue;
      if (constraint.kind === "dimension" && constraint.dimension?.driving === false) continue;
      try {
        if (applyConstraintAdjustment(world, constraint)) changed = true;
      } catch {
        // An unsupported adjustment leaves geometry unchanged; residuals below
        // decide whether the solve is valid.
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
  }

  const residuals = [];
  let residualMax = 0;
  for (const constraint of world.constraints) {
    const evaluation = evaluateConstraintResidual(world, constraint);
    if (!Number.isFinite(evaluation.residual)) {
      residualMax = Number.POSITIVE_INFINITY;
      residuals.push({ constraintId: constraint.id, status: evaluation.status, residual: evaluation.residual });
      continue;
    }
    residualMax = Math.max(residualMax, evaluation.residual);
    residuals.push({ constraintId: constraint.id, status: evaluation.status, residual: evaluation.residual });
  }
  if (!converged) {
    const result = {
      ...base,
      status: "failed",
      dof: 0,
      residualMax: Number.isFinite(residualMax) ? Math.max(residualMax, options.simulateFailure?.residualMax ?? 1e-3) : 1e-3,
      iterations,
      diagnostics: [diagnostic("iterationBudgetExceeded", "solver exceeded its declared iteration budget", { maxIterations, iterations })],
      failedConstraintIds: [],
      redundantConstraintIds: [],
      conflictRank: [],
      acceptedAsDrivenIds: [],
      solved: { entities: solvedEntitySnapshot(world), vertexPositions: solvedPositions(world), draggedSet: [] },
    };
    result.solvedHash = computeSolvedHash(result);
    result.ok = false;
    result.validity = { valid: false, outputEligible: false, envelopeComplete: true, residualsFinite: Number.isFinite(result.residualMax), solvedHashMatches: true };
    return result;
  }

  const maxResidualTolerance = Math.max(SOLVER_LENGTH_TOLERANCE, SOLVER_ANGLE_TOLERANCE, FLOW_TOLERANCE);
  const residualsOk = Number.isFinite(residualMax) && residualMax <= maxResidualTolerance;

  let status;
  if (!residualsOk) {
    status = "failed";
  } else if (analysis.baseDof - analysis.rank > 0) {
    status = "underConstrained";
  } else {
    status = "solved";
  }

  const dof = status === "underConstrained" ? analysis.baseDof - analysis.rank : 0;
  const diagnostics = [...conflictDiagnostics, ...duplicateDiagnostics, ...acceptedDrivenDiagnostics];
  if (status === "failed") {
    diagnostics.push(diagnostic("residualNotConverged", "solver residuals exceed declared tolerances", { residualMax }));
  }

  const solved = { entities: solvedEntitySnapshot(world), vertexPositions: solvedPositions(world), draggedSet: options.drag ? [options.drag.vertexId] : [] };
  const result = {
    ...base,
    status,
    dof,
    residualMax: Number.isFinite(residualMax) ? residualMax : 1e3,
    iterations,
    diagnostics,
    failedConstraintIds: analysis.failedConstraintIds,
    redundantConstraintIds: analysis.redundantConstraintIds,
    conflictRank: analysis.conflictRank,
    acceptedAsDrivenIds,
    residuals,
    solved,
  };
  result.solvedHash = computeSolvedHash(result);
  result.ok = status === "solved";
  const valid = (status === "solved" || status === "underConstrained") && residualsOk;
  result.validity = {
    valid,
    outputEligible: valid,
    envelopeComplete: true,
    residualsFinite: Number.isFinite(residualMax),
    solvedHashMatches: true,
  };
  return result;
}

function solvedPositions(world) {
  const positions = {};
  for (const entity of world.entities) {
    for (const vertex of entity.vertexSpecs) {
      positions[vertex.id] = vertexPosition(entity, vertex.role);
    }
  }
  return positions;
}

/**
 * Explicitly accept a dimension as driven. The driving flag changes only through
 * this call; solve never flips it silently. The conflict ids observed at accept
 * time are preserved for diagnostics.
 */
export function acceptDimensionAsDriven(sketch, constraintId) {
  const constraint = sketch.getConstraint(constraintId);
  if (!constraint) {
    return { status: "fail-closed", diagnostics: [diagnostic("missingConstraint", `unknown constraint ${constraintId}`, { constraintId })] };
  }
  if (constraint.kind !== "dimension" || !constraint.dimension) {
    return { status: "fail-closed", diagnostics: [diagnostic("notADimension", `constraint ${constraintId} is not a dimension`, { constraintId })] };
  }
  const analysis = analyzeConstraints(sketch.world());
  const conflictIds = new Set();
  for (const conflict of analysis.conflicts) {
    if (conflict.failedConstraintId === constraintId || conflict.redundantConstraintId === constraintId) {
      conflictIds.add(conflict.failedConstraintId);
      conflictIds.add(conflict.redundantConstraintId);
    }
  }
  constraint.dimension.driving = false;
  constraint.acceptedAsDriven = true;
  constraint.acceptedConflictIds = [...conflictIds].filter((id) => id !== constraintId).sort();
  return {
    status: "ok",
    constraint,
    driving: false,
    acceptedConflictIds: constraint.acceptedConflictIds,
    diagnostics: [diagnostic("acceptedAsDriven", "dimension accepted as driven", {
      constraintIds: [constraintId, ...constraint.acceptedConflictIds],
    })],
  };
}

/* ------------------------------------------------------------------------- */
/* SketchOutput and solve session                                            */
/* ------------------------------------------------------------------------- */

function outputWorldFromSolved(sketch, solveResult) {
  return {
    sketchId: sketch.sketchId,
    revision: sketch.revision,
    plane: sketch.plane,
    unitSystem: sketch.unitSystem,
    identity: sketch.identity,
    entities: jsonClone(solveResult.solved.entities),
    constraints: jsonClone(sketch.constraints()),
    externalRefs: sketch.world().externalRefs,
  };
}

export function createSketchOutput(sketch, solveResult, options = {}) {
  const envelope = validateSolveEnvelope(solveResult);
  if (!envelope.ok) {
    return { status: "fail-closed", output: null, diagnostics: envelope.diagnostics };
  }
  if (!solveResult.validity || solveResult.validity.valid !== true) {
    return {
      status: "fail-closed",
      output: null,
      diagnostics: [diagnostic("solveNotConsumable", "solve result is not valid for downstream output", { status: solveResult.status })],
    };
  }
  if (solveResult.status === "failed" || solveResult.status === "overConstrained") {
    return {
      status: "fail-closed",
      output: null,
      diagnostics: [diagnostic("solveNotConsumable", "failed/over-constrained solve never yields SketchOutput", { status: solveResult.status })],
    };
  }
  const revision = options.revision ?? sketch.revision;
  if (solveResult.sketchRevision !== revision || sketch.revision !== revision) {
    return {
      status: "fail-closed",
      output: null,
      diagnostics: [diagnostic("staleSketchRevision", "SketchOutput is requested per revision", {
        requested: revision,
        solveRevision: solveResult.sketchRevision,
        sketchRevision: sketch.revision,
      })],
    };
  }
  if (solveResult.designHash !== sketch.designHash()) {
    return {
      status: "fail-closed",
      output: null,
      diagnostics: [diagnostic("staleDesignHash", "sketch design changed after the solve", {
        solveDesignHash: solveResult.designHash,
        currentDesignHash: sketch.designHash(),
      })],
    };
  }

  const world = outputWorldFromSolved(sketch, solveResult);
  const extraction = extractProfiles(world, { identity: sketch.identity });
  const vertices = world.entities.flatMap((entity) =>
    entity.vertexSpecs.map((vertex) => ({
      id: vertex.id,
      ownerEntityId: entity.id,
      role: vertex.role,
      position: vertexPosition(entity, vertex.role),
      origin: vertex.origin,
    })),
  );
  const output = {
    sketchRevision: revision,
    entities: world.entities.map((entity) => ({
      id: entity.id,
      kind: entity.kind,
      class: entity.class,
      classification: entity.classification,
      profileEligible: computeProfileEligibility(entity).eligible,
      construction: entity.construction,
      reference: entity.reference,
      spec: jsonClone(entity.spec),
    })),
    vertices,
    curves: extraction.edges.map((edge) => ({
      id: edge.id,
      entityId: edge.entityId,
      role: edge.role,
      vertexIds: edge.vertexIds,
      origin: edge.origin,
      closedSingle: edge.closedSingle,
    })),
    regions: extraction.regions,
    wires: extraction.wires.map((wire) => ({
      closed: false,
      edgeIds: wire.edgeIds,
      vertexIds: wire.vertexIds,
      start: wire.start,
      end: wire.end,
    })),
    diagnostics: [...solveResult.diagnostics, ...extraction.diagnostics, ...extraction.rejected],
    validity: {
      valid: true,
      solvedHash: solveResult.solvedHash,
      sketchRevision: revision,
      solveStatus: solveResult.status,
    },
  };
  return { status: "resolved", output, diagnostics: output.diagnostics };
}

export class SketchSolveSession {
  constructor(sketch) {
    this.sketch = sketch;
    this.lastResult = null;
    this.current = null;
    this.lastHealthyOutput = null;
  }

  solve(options = {}) {
    const result = solveSketch(this.sketch, options);
    this.ingest(result);
    return { result, output: this.current };
  }

  ingest(result) {
    this.lastResult = result;
    if (!result || result.validity?.valid !== true) {
      this.current = null;
      return null;
    }
    const created = createSketchOutput(this.sketch, result, { revision: this.sketch.revision });
    if (created.status !== "resolved") {
      this.current = null;
      return null;
    }
    this.current = created.output;
    this.lastHealthyOutput = created.output;
    return created.output;
  }

  currentOutput() {
    if (this.current) return { status: "current", output: this.current };
    return {
      status: "stale",
      reason: this.lastResult?.status ?? "no-solve",
      output: null,
      lastHealthyOutput: this.lastHealthyOutput,
      presentedAsCurrent: false,
    };
  }
}

/* ------------------------------------------------------------------------- */
/* Binding digest helpers                                                    */
/* ------------------------------------------------------------------------- */

export function bindingTuple(constraint) {
  return constraint.bindings.map((binding) => ({
    ref: jsonClone(binding.ref),
    role: binding.role,
    side: binding.side,
  }));
}

export function bindingDigest(constraint) {
  return `sketch-binding-v1:${tagOf(stableStringify(bindingTuple(constraint)))}`;
}

export function constraintBindingSnapshot(constraint) {
  return stableStringify({
    bindings: bindingTuple(constraint),
    dimension: constraint.dimension
      ? {
          subfamily: constraint.dimension.subfamily,
          expr: constraint.dimension.expr,
          driving: constraint.dimension.driving,
          branch: constraint.dimension.branch,
        }
      : undefined,
    continuity: constraint.continuity,
  });
}

/* ------------------------------------------------------------------------- */
/* Small public helpers used by the harness runner                           */
/* ------------------------------------------------------------------------- */

export function quantity(value, unit) {
  return { value, unit };
}

export function point(x, y) {
  return { x, y };
}

export function bindingEntityRef(entityId, role, side) {
  return { ref: { kind: "entity", id: entityId }, role, ...(side === undefined ? {} : { side }) };
}

export function bindingVertexRef(vertexId, role, side) {
  return { ref: { kind: "vertex", id: vertexId }, role, ...(side === undefined ? {} : { side }) };
}

export function bindingExternalRef(kind, id, revision, role) {
  return { ref: { kind: "external", ref: { kind, id, revision } }, role };
}

export function externalRecordKey(kind, id, revision) {
  return `${kind}:${id}@${revision}`;
}

export const SKETCH_HARNESS = Object.freeze({
  suite: "sketch",
  invariant: "MAP-I16",
  adrs: ["ADR-MAP-05", "ADR-MAP-03", "ADR-MAP-06"],
  entityKinds: SKETCH_ENTITY_KINDS.length,
  manualConstraints: MANUAL_CONSTRAINT_KINDS.length,
  dimensionSubfamilies: DIMENSION_SUBFAMILIES.length,
  synthetic: true,
  productEvidence: false,
});

export { findDiagnosticCode, stableStringify, CLOSURE_TOLERANCE, DISPLAY_TOLERANCE, AREA_TOLERANCE };
