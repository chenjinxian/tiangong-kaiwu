/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unit tests for the additive Mate/Assembly shared contract (B-07a).
 *
 * Pure in-memory contract tests: no BIS/iModel, no RPC, no kernel, no solver
 * and no live stack. They exercise the ADR-MAP-03 §2.6 / ADR-MAP-12 contract
 * shape: first-class connector identity, the 10-type DOF catalog, Width's two
 * residual DOF, Tangent/Width Relations exclusion, insertion preserving
 * PartId/BodyIds, copy/fork/restore remap, bare-id rejection, independence from
 * the 2D sketch solver contract, deterministic DOF budgeting and cold
 * round-trip.
 */

import { describe, expect, it } from "vitest";
import {
  AssemblyIdentityAllocator,
  type AssemblyOccurrenceRecord,
  buildMateSolveRequest,
  computeMateDofBudget,
  createMateAssemblySnapshot,
  createMateConnectorRef,
  createMateGeometryQuery,
  createOccurrenceRef,
  DEFAULT_MATE_SOLVER_ENVELOPE,
  type Dof,
  IDENTITY_COORD_SYSTEM,
  insertAssemblyOccurrence,
  MATE_CATALOG,
  MATE_CATALOG_VERSION,
  MATE_SOLVER_3D_CONTRACT,
  MATE_SOLVER_3D_CONTRACT_KIND,
  MATE_SOLVER_3D_IR_VERSION,
  MATE_TYPES,
  type MateConnectorRecord,
  type MateConnectorRef,
  mateConnectorRefFromRecord,
  type MateContactGeometry,
  type MateContractError,
  type MateContractErrorCode,
  type MateContractResult,
  type MateDefinition,
  mateDofSet,
  type MateSolveRequest,
  type MateType,
  occurrencePathKey,
  parseMateAssemblySnapshot,
  parseMateConnectorRecord,
  parseMateConnectorRef,
  parseOccurrenceRef,
  planDerivedMergeMap,
  planIdentityRemap,
  planInPlaceRestore,
  type RelationDefinition,
  serializeMateAssemblySnapshot,
  SKETCH_SOLVER_2D_CONTRACT,
  validateMateDefinition,
  validateMateSolveRequest,
  validateRelationDefinition,
} from "./mate.js";
import type { PartId, StableId } from "./identity.js";
import type { QuerySpec } from "./query.js";
import { OUTPUT_REVISION_MAX } from "./history-contract.js";

// =============================================================================
// Helpers
// =============================================================================

type Candidate = Record<string, unknown>;

function mustOk<T>(result: MateContractResult<T>): T {
  if (result.ok === false) {
    throw new Error(`unexpected failure ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function expectThrownCode(fn: () => unknown, code: MateContractErrorCode): void {
  try {
    fn();
  } catch (error) {
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`expected a structured ${code} failure`);
}

function expectFailure(
  result: MateContractResult<unknown>,
  code?: MateContractErrorCode,
): MateContractError {
  expect(result.ok).toBe(false);
  if (result.ok === true) throw new Error("expected a contract failure");
  const error = result.error;
  if (code !== undefined) expect(error.code).toBe(code);
  return error;
}

function scope(
  documentToken = "doc-asm",
  changesetId = "cs-1",
): Record<string, unknown> {
  return {
    documentRef: { documentToken },
    workspaceRef: { workspaceId: "ws-1", workspaceKind: "assembly" },
    versionRef: { kind: "pinned", changesetId },
    configContext: { mode: "default" },
  };
}

function entityQuery(nodeId: string): QuerySpec {
  return {
    version: 1,
    nodeId,
    kind: "entity",
    entity: "body",
    where: { bodyKind: "solid" },
  };
}

function ownerQuery(nodeId: string): QuerySpec {
  return {
    version: 1,
    nodeId,
    kind: "ownerBody",
    of: entityQuery(`${nodeId}:of`),
  };
}

interface ConnectorOptions {
  readonly connectorId: string;
  readonly featureInstanceId: string;
  readonly bodyId: string;
  readonly outputRevision?: number;
  readonly documentToken?: string;
  readonly planeId?: string;
}

function makeConnectorRef(options: ConnectorOptions): MateConnectorRef {
  return mustOk(
    createMateConnectorRef({
      connectorId: options.connectorId,
      scope: scope(options.documentToken ?? "doc-parts"),
      featureInstanceId: options.featureInstanceId,
      portId: "mateConnector",
      outputRevision: options.outputRevision ?? 1,
      bodyId: options.bodyId,
      owner: {
        query: ownerQuery(`qn-owner-${options.connectorId}`),
        ownerBodyId: options.bodyId,
        resolvedOwnerCount: 1,
        resolvedEntityIds: [options.bodyId],
        geometryOpIds: [`op-extrude-${options.connectorId}`],
      },
      attachTo: {
        entityKind: "plane",
        query: entityQuery(`qn-attach-${options.connectorId}`),
        resolvedEntityIds: [options.planeId ?? `plane-${options.connectorId}`],
        geometryOpIds: [`op-plane-${options.connectorId}`],
      },
    }),
  );
}

function makeConnectorRecord(ref: MateConnectorRef): MateConnectorRecord {
  return mustOk(
    parseMateConnectorRecord({
      connectorId: ref.connectorId,
      name: `connector-${ref.connectorId}`,
      scope: ref.scope,
      outputRef: ref.outputRef,
      bodyId: ref.bodyId,
      owner: ref.owner,
      ...(ref.attachTo === undefined ? {} : { attachTo: ref.attachTo }),
      ...(ref.originEntities === undefined ? {} : { originEntities: ref.originEntities }),
      frame: IDENTITY_COORD_SYSTEM,
    }),
  );
}

function insertOccurrence(
  allocator: AssemblyIdentityAllocator,
  partId: string,
  bodyIds: readonly string[],
  grounded: boolean,
  parentOccurrencePath?: readonly string[],
): AssemblyOccurrenceRecord {
  return mustOk(
    insertAssemblyOccurrence(
      {
        partId,
        bodyIds,
        sourceScope: scope("doc-parts", "cs-parts-1"),
        grounded,
        ...(parentOccurrencePath === undefined ? {} : { parentOccurrencePath }),
      },
      { allocator },
    ),
  );
}

function mateId(type: MateType): StableId {
  return `mate-${type}` as StableId;
}

interface BasicFixture {
  readonly type: MateType;
  readonly allocator: AssemblyIdentityAllocator;
  readonly occA: AssemblyOccurrenceRecord;
  readonly occB: AssemblyOccurrenceRecord;
  readonly refA: MateConnectorRef;
  readonly refB: MateConnectorRef;
  readonly mateCandidate: Candidate;
  readonly mate: MateDefinition;
  readonly occurrences: readonly AssemblyOccurrenceRecord[];
  readonly connectors: readonly MateConnectorRecord[];
}

function buildBasicFixture(
  type: MateType,
  options: {
    readonly tabs?: number;
    readonly offsets?: readonly unknown[];
    readonly limits?: unknown;
    readonly groundedA?: boolean;
  } = {},
): BasicFixture {
  const allocator = new AssemblyIdentityAllocator({ documentToken: `doc-fixture-${type}` });
  const occA = insertOccurrence(
    allocator,
    `part-a-${type}`,
    [`body-a-${type}`],
    options.groundedA !== false,
  );
  const occB = insertOccurrence(allocator, `part-b-${type}`, [`body-b-${type}`], false);
  const refA = makeConnectorRef({
    connectorId: `mc-a-${type}`,
    featureInstanceId: `finst-a-${type}`,
    bodyId: `body-a-${type}`,
  });
  const refB = makeConnectorRef({
    connectorId: `mc-b-${type}`,
    featureInstanceId: `finst-b-${type}`,
    bodyId: `body-b-${type}`,
  });

  const tabRefs: MateConnectorRef[] = [];
  if (type === "Width" && (options.tabs ?? 0) > 0) {
    for (let index = 0; index < (options.tabs ?? 0); index += 1) {
      tabRefs.push(
        makeConnectorRef({
          connectorId: `mc-tab-${type}-${index}`,
          featureInstanceId: `finst-tab-${type}-${index}`,
          bodyId: `body-a-${type}`,
          planeId: `plane-tab-${type}-${index}`,
        }),
      );
    }
  }

  const auxiliary = tabRefs.map((tab) => ({
    role: "tab",
    occurrencePath: occA.occurrencePath,
    connector: tab,
    expectedOutputRevision: tab.expectedOutputRevision,
  }));

  const mateCandidate: Candidate = {
    mateId: mateId(type),
    definitionVersion: 1,
    assemblyScope: "asm-1",
    type,
    endpoints: {
      a: {
        occurrencePath: occA.occurrencePath,
        connector: refA,
        expectedOutputRevision: refA.expectedOutputRevision,
      },
      b: {
        occurrencePath: occB.occurrencePath,
        connector: refB,
        expectedOutputRevision: refB.expectedOutputRevision,
      },
      ...(auxiliary.length === 0 ? {} : { auxiliary }),
    },
    ...(options.offsets === undefined ? {} : { offsets: options.offsets }),
    ...(options.limits === undefined ? {} : { limits: options.limits }),
  };

  const occurrencePaths = new Set([
    occurrencePathKey(occA.occurrencePath),
    occurrencePathKey(occB.occurrencePath),
  ]);
  const mate = mustOk(validateMateDefinition(mateCandidate, { occurrencePaths }));
  const connectors = [refA, refB, ...tabRefs].map(makeConnectorRecord);
  return {
    type,
    allocator,
    occA,
    occB,
    refA,
    refB,
    mateCandidate,
    mate,
    occurrences: [occA, occB],
    connectors,
  };
}

interface TangentFixture {
  readonly allocator: AssemblyIdentityAllocator;
  readonly occA: AssemblyOccurrenceRecord;
  readonly occB: AssemblyOccurrenceRecord;
  readonly mateCandidate: Candidate;
  readonly mate: MateDefinition;
  readonly occurrences: readonly AssemblyOccurrenceRecord[];
}

function buildTangentFixture(): TangentFixture {
  const allocator = new AssemblyIdentityAllocator({ documentToken: "doc-fixture-Tangent" });
  const occA = insertOccurrence(allocator, "part-a-Tangent", ["body-a-Tangent"], true);
  const occB = insertOccurrence(allocator, "part-b-Tangent", ["body-b-Tangent"], false);
  const geometryA = mustOk(
    createMateGeometryQuery({
      query: entityQuery("qn-geometry-a"),
      resolvedEntityIds: ["face-a"],
      geometryOpIds: ["op-face-a"],
    }),
  );
  const geometryB = mustOk(
    createMateGeometryQuery({
      query: entityQuery("qn-geometry-b"),
      resolvedEntityIds: ["face-b"],
      geometryOpIds: ["op-face-b"],
    }),
  );
  const mateCandidate: Candidate = {
    mateId: "mate-Tangent",
    definitionVersion: 1,
    assemblyScope: "asm-1",
    type: "Tangent",
    endpoints: {
      a: {
        occurrencePath: occA.occurrencePath,
        geometry: geometryA,
        expectedOutputRevision: null,
      },
      b: {
        occurrencePath: occB.occurrencePath,
        geometry: geometryB,
        expectedOutputRevision: null,
      },
    },
  };
  const occurrencePaths = new Set([
    occurrencePathKey(occA.occurrencePath),
    occurrencePathKey(occB.occurrencePath),
  ]);
  const mate = mustOk(validateMateDefinition(mateCandidate, { occurrencePaths }));
  return { allocator, occA, occB, mateCandidate, mate, occurrences: [occA, occB] };
}

interface ChainFixture {
  readonly allocator: AssemblyIdentityAllocator;
  readonly occA: AssemblyOccurrenceRecord;
  readonly occB: AssemblyOccurrenceRecord;
  readonly occC: AssemblyOccurrenceRecord;
  readonly refA: MateConnectorRef;
  readonly refB: MateConnectorRef;
  readonly refC: MateConnectorRef;
  readonly mateAB: MateDefinition;
  readonly mateBC: MateDefinition;
  readonly occurrences: readonly AssemblyOccurrenceRecord[];
  readonly connectors: readonly MateConnectorRecord[];
}

function buildChainFixture(): ChainFixture {
  const allocator = new AssemblyIdentityAllocator({ documentToken: "doc-fixture-chain" });
  const occA = insertOccurrence(allocator, "part-a-chain", ["body-a-chain"], true);
  const occB = insertOccurrence(allocator, "part-b-chain", ["body-b-chain"], false);
  const occC = insertOccurrence(allocator, "part-c-chain", ["body-c-chain"], false);
  const refA = makeConnectorRef({
    connectorId: "mc-a-chain",
    featureInstanceId: "finst-a-chain",
    bodyId: "body-a-chain",
  });
  const refB = makeConnectorRef({
    connectorId: "mc-b-chain",
    featureInstanceId: "finst-b-chain",
    bodyId: "body-b-chain",
  });
  const refC = makeConnectorRef({
    connectorId: "mc-c-chain",
    featureInstanceId: "finst-c-chain",
    bodyId: "body-c-chain",
  });
  const occurrencePaths = new Set([
    occurrencePathKey(occA.occurrencePath),
    occurrencePathKey(occB.occurrencePath),
    occurrencePathKey(occC.occurrencePath),
  ]);
  const ab = mustOk(
    validateMateDefinition(
      {
        mateId: "mate-ab",
        assemblyScope: "asm-1",
        type: "Revolute",
        endpoints: {
          a: { occurrencePath: occA.occurrencePath, connector: refA, expectedOutputRevision: 1 },
          b: { occurrencePath: occB.occurrencePath, connector: refB, expectedOutputRevision: 1 },
        },
      },
      { occurrencePaths },
    ),
  );
  const bc = mustOk(
    validateMateDefinition(
      {
        mateId: "mate-bc",
        assemblyScope: "asm-1",
        type: "Revolute",
        endpoints: {
          a: { occurrencePath: occB.occurrencePath, connector: refB, expectedOutputRevision: 1 },
          b: { occurrencePath: occC.occurrencePath, connector: refC, expectedOutputRevision: 1 },
        },
      },
      { occurrencePaths },
    ),
  );
  return {
    allocator,
    occA,
    occB,
    occC,
    refA,
    refB,
    refC,
    mateAB: ab,
    mateBC: bc,
    occurrences: [occA, occB, occC],
    connectors: [refA, refB, refC].map(makeConnectorRecord),
  };
}

function solveRequestFor(
  fixture: BasicFixture,
  options: {
    readonly mates?: readonly MateDefinition[];
    readonly contactGeometry?: readonly MateContactGeometry[];
  } = {},
): MateSolveRequest {
  return mustOk(
    buildMateSolveRequest({
      assemblyRevision: "asm-rev-1",
      sourceToken: {
        changesetId: "asm-cs-1",
        journalSeq: 1,
        sessionId: "session-1",
        branchId: "main",
      },
      command: {
        opId: "cmd-mate-solve",
        baseRevision: "asm-rev-1",
        groupId: "grp-1",
        actor: "test",
      },
      config: { revision: 1, units: "mm" },
      occurrences: fixture.occurrences,
      connectors: fixture.connectors,
      mates: options.mates ?? [fixture.mate],
      contactGeometry: options.contactGeometry,
      queryResolutionDigest: "qrd-fixture",
    }),
  );
}

// =============================================================================
// Catalog
// =============================================================================

describe("mate catalog", () => {
  it("registers exactly the ten ADR-MAP-12 mate types with exact relative DOF", () => {
    const expected: Record<string, readonly Dof[]> = {
      ["Fastened"]: [],
      ["Revolute"]: ["Rz"],
      ["Slider"]: ["Tz"],
      ["Planar"]: ["Tx", "Ty", "Rz"],
      ["Cylindrical"]: ["Tz", "Rz"],
      ["PinSlot"]: ["Tx", "Rz"],
      ["Ball"]: ["Rx", "Ry", "Rz"],
      ["Parallel"]: ["Tx", "Ty", "Tz", "Rz"],
    };
    expect(MATE_TYPES).toHaveLength(10);
    expect([...MATE_TYPES].sort()).toEqual([...Object.keys(expected), "Tangent", "Width"].sort());

    for (const [type, dofs] of Object.entries(expected)) {
      const dofSet = mateDofSet(type as MateType);
      expect(dofSet.kind).toBe("relative");
      if (dofSet.kind === "relative") {
        expect(dofSet.dofs).toEqual(dofs);
        expect(dofSet.dofCount).toBe(dofs.length);
      }
      expect(MATE_CATALOG[type as MateType].relationEligible).toBe(true);
      expect(MATE_CATALOG[type as MateType].catalogVersion).toBe(MATE_CATALOG_VERSION);
    }

    const tangent = mateDofSet("Tangent");
    expect(tangent.kind).toBe("conditional-contact");
    if (tangent.kind === "conditional-contact") {
      expect(tangent.dofs).toBeNull();
      expect(tangent.nominalDofCount).toBe(5);
      expect(tangent.conditional).toBe(true);
    }
    expect(MATE_CATALOG.Tangent.usesGeometryEndpoints).toBe(true);
    expect(MATE_CATALOG.Tangent.endpointKind).toBe("geometry");
    expect(MATE_CATALOG.Tangent.relationEligible).toBe(false);

    const width = mateDofSet("Width");
    expect(width.kind).toBe("residual");
    if (width.kind === "residual") {
      expect(width.dofs).toEqual(["Tx", "Ty"]);
      expect(width.residualDofCount).toBe(2);
      expect(width.residual).toBe(true);
    }
    expect(MATE_CATALOG.Width.residual).toBe(true);
    expect(MATE_CATALOG.Width.residualDofCount).toBe(2);
    expect(MATE_CATALOG.Width.tabMax).toBe(2);
    expect(MATE_CATALOG.Width.widthConnectorCount).toBe(2);
    expect(MATE_CATALOG.Width.relationEligible).toBe(false);
    expect(MATE_CATALOG.Width.endpointKind).toBe("connector");
  });
});

// =============================================================================
// Mate connector identity
// =============================================================================

describe("mate connector identity", () => {
  it("is OutputRef/FeatureInstanceId + BodyId + owner/attachTo query lineage with pinned revision", () => {
    const ref = makeConnectorRef({
      connectorId: "mc-1",
      featureInstanceId: "finst-1",
      bodyId: "body-1",
      outputRevision: 3,
    });

    expect(ref.kind).toBe("mateConnector");
    expect(ref.refVersion).toBe(2);
    expect(ref.connectorId).toBe("mc-1");
    expect(ref.outputRef.kind).toBe("output");
    expect(ref.outputRef.outputKind).toBe("mateConnector");
    expect(ref.outputRef.featureInstanceId).toBe("finst-1");
    expect(ref.bodyId).toBe("body-1");
    expect(ref.owner.ownerBodyId).toBe("body-1");
    expect(ref.owner.resolvedOwnerCount).toBe(1);
    expect(ref.owner.query.kind).toBe("ownerBody");
    expect(ref.owner.queryHash).toMatch(/^[0-9a-f]{64}$/);
    expect(ref.attachTo?.entityKind).toBe("plane");
    expect(ref.attachTo?.resolvedEntityIds).toEqual(["plane-mc-1"]);
    expect(ref.expectedOutputRevision).toBe(3);
    expect(ref.scope.versionRef.kind).toBe("pinned");

    const reparsed = mustOk(parseMateConnectorRef(ref));
    expect(reparsed).toEqual(ref);

    const record = makeConnectorRecord(ref);
    expect(mateConnectorRefFromRecord(record)).toEqual(ref);
  });

  it("rejects bare ids/names, positional hints, query-hash tampering and revision mismatch", () => {
    const ref = makeConnectorRef({
      connectorId: "mc-bare",
      featureInstanceId: "finst-bare",
      bodyId: "body-bare",
    });

    expectFailure(parseMateConnectorRef(null), "mate/reference-required");
    expectFailure(parseMateConnectorRef("mc-bare"), "mate/reference-required");

    for (const candidate of [
      { connectorId: "mc-bare" },
      { id: "mc-bare" },
      { name: "connector-mc-bare" },
      { ref: "mc-bare" },
    ]) {
      const error = expectFailure(parseMateConnectorRef(candidate), "mate/invalid-reference");
      expect(error.missing).toEqual(expect.arrayContaining(["scope", "outputRef", "bodyId", "ownerLineage"]));
    }

    for (const candidate of [
      { ...ref, nearest: { origin: [0, 0, 0] } },
      { ...ref, coordinates: [0, 0, 0] },
      { connectorId: "mc-bare", closestPlane: { origin: [0, 0, 0] } },
    ]) {
      expectFailure(parseMateConnectorRef(candidate), "mate/positional-reference");
    }

    expectFailure(
      parseMateConnectorRef({
        ...ref,
        owner: { ...ref.owner, queryHash: "0".repeat(64) },
      }),
      "mate/query-hash-mismatch",
    );
    expectFailure(
      parseMateConnectorRef({ ...ref, expectedOutputRevision: 2 }),
      "mate/revision-mismatch",
    );
    expectFailure(
      parseMateConnectorRef({
        ...ref,
        scope: {
          ...ref.scope,
          versionRef: { kind: "pinned", changesetId: "head" },
        },
      }),
      "mate/head-fallback-forbidden",
    );
  });

  it("enforces the canonical outputRevision domain (F-01) on connector refs", () => {
    const badRevisions = [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1];
    const base = {
      connectorId: "mc-domain",
      scope: scope(),
      featureInstanceId: "finst-domain",
      portId: "mateConnector",
      bodyId: "body-domain",
      owner: {
        query: ownerQuery("qn-owner-mc-domain"),
        ownerBodyId: "body-domain",
        resolvedOwnerCount: 1,
        resolvedEntityIds: ["body-domain"],
        geometryOpIds: ["op-owner-mc-domain"],
      },
    };

    for (const outputRevision of badRevisions) {
      // The expected revision is derived from outputRevision, so an invalid
      // value is a missing/invalid reference at the outer boundary.
      expectFailure(
        createMateConnectorRef({ ...base, outputRevision }),
        "mate/invalid-reference",
      );
    }

    for (const outputRevision of [1, OUTPUT_REVISION_MAX]) {
      const created = mustOk(createMateConnectorRef({ ...base, outputRevision }));
      expect(created.outputRef.outputRevision).toBe(outputRevision);
      expect(created.expectedOutputRevision).toBe(outputRevision);
      expect(mustOk(parseMateConnectorRef(created))).toEqual(created);
    }

    const valid = mustOk(createMateConnectorRef({ ...base, outputRevision: 3 }));
    for (const outputRevision of badRevisions) {
      expectFailure(
        parseMateConnectorRef({
          ...valid,
          outputRef: { ...valid.outputRef, outputRevision },
        }),
        "mate/invalid-output-ref",
      );
    }
    for (const expectedOutputRevision of badRevisions) {
      expectFailure(
        parseMateConnectorRef({ ...valid, expectedOutputRevision }),
        "mate/invalid-reference",
      );
    }
  });

  it("re-validates MateConnectorRecord revisions when deriving a persistent ref (T1-AO)", () => {
    const ref = makeConnectorRef({
      connectorId: "mc-record-domain",
      featureInstanceId: "finst-record-domain",
      bodyId: "body-record-domain",
      outputRevision: 3,
    });
    const record = makeConnectorRecord(ref);
    expect(mateConnectorRefFromRecord(record)).toEqual(ref);

    const badRevisions = [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1];
    for (const outputRevision of badRevisions) {
      const corrupt = {
        ...record,
        outputRef: { ...record.outputRef, outputRevision },
      } as unknown as MateConnectorRecord;
      expectThrownCode(
        () => mateConnectorRefFromRecord(corrupt),
        "mate/invalid-reference",
      );
    }

    for (const outputRevision of [1, OUTPUT_REVISION_MAX]) {
      const legal = {
        ...record,
        outputRef: { ...record.outputRef, outputRevision },
      } as MateConnectorRecord;
      const derived = mateConnectorRefFromRecord(legal);
      expect(derived.outputRef.outputRevision).toBe(outputRevision);
      expect(derived.expectedOutputRevision).toBe(outputRevision);
    }
  });

  it("applies the canonical domain to geometry endpoint expectedOutputRevision", () => {
    const fixture = buildTangentFixture();
    const context = {
      occurrencePaths: new Set([
        occurrencePathKey(fixture.occA.occurrencePath),
        occurrencePathKey(fixture.occB.occurrencePath),
      ]),
    };
    const endpoints = fixture.mateCandidate.endpoints as Record<string, Record<string, unknown>>;
    for (const expectedOutputRevision of [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1]) {
      expectFailure(
        validateMateDefinition({
          ...fixture.mateCandidate,
          endpoints: {
            ...endpoints,
            a: { ...endpoints.a, expectedOutputRevision },
          },
        }, context),
        "mate/invalid-endpoint",
      );
    }
  });
});

// =============================================================================
// MateDefinition
// =============================================================================

describe("MateDefinition", () => {
  it("derives DOF/catalog/relation metadata and enforces two distinct occurrence endpoints", () => {
    const fixture = buildBasicFixture("Revolute");
    expect(fixture.mate.endpoints.a.occurrencePath).toEqual(fixture.occA.occurrencePath);
    expect(fixture.mate.endpoints.b.occurrencePath).toEqual(fixture.occB.occurrencePath);
    expect(fixture.mate.dofSet).toEqual({ kind: "relative", dofs: ["Rz"], dofCount: 1 });
    expect(fixture.mate.catalogVersion).toBe(MATE_CATALOG_VERSION);
    expect(fixture.mate.relationEligible).toBe(true);
    expect(fixture.mate.endpoints.auxiliary).toEqual([]);
    expect(fixture.mate.limits).toEqual({ limitsState: "disabled", entries: [] });

    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        endpoints: {
          a: { occurrencePath: fixture.occA.occurrencePath, connector: fixture.refA, expectedOutputRevision: 1 },
          b: { occurrencePath: fixture.occA.occurrencePath, connector: fixture.refB, expectedOutputRevision: 1 },
        },
      }),
      "mate/same-occurrence-endpoints",
    );

    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        dofSet: { kind: "relative", dofs: ["Tx"], dofCount: 1 },
      }),
      "mate/dof-set-override",
    );
  });

  it("validates offsets and limits against the type's exact DOF and units", () => {
    const valid = buildBasicFixture("Revolute", {
      offsets: [{ dof: "Rz", value: { value: 15, unit: "deg" } }],
      limits: {
        limitsState: "enabled",
        entries: [{ dof: "Rz", min: { value: -30, unit: "deg" }, max: { value: 30, unit: "deg" } }],
      },
    });
    expect(valid.mate.offsets).toEqual([
      { dof: "Rz", value: { value: 15, unit: "deg", dimension: { angle: 1 } } },
    ]);
    expect(valid.mate.limits.limitsState).toBe("enabled");

    const fixture = buildBasicFixture("Revolute");
    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        offsets: [{ dof: "Tx", value: { value: 1, unit: "mm" } }],
      }),
      "mate/offset-dof-not-supported",
    );
    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        offsets: [{ dof: "Rz", value: { value: 1, unit: "mm" } }],
      }),
      "mate/unit-mismatch",
    );
    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        offsets: [
          { dof: "Rz", value: { value: 1, unit: "deg" } },
          { dof: "Rz", value: { value: 2, unit: "deg" } },
        ],
      }),
      "mate/duplicate-offset-dof",
    );
    expectFailure(
      validateMateDefinition({
        ...fixture.mateCandidate,
        limits: {
          limitsState: "enabled",
          entries: [{ dof: "Rz", min: { value: 10, unit: "deg" }, max: { value: 0, unit: "deg" } }],
        },
      }),
      "mate/limit-range-invalid",
    );
  });

  it("enforces Width residual DOF, two Width connectors and at most two Tab roles", () => {
    const none = buildBasicFixture("Width");
    expect(none.mate.dofSet).toEqual({
      kind: "residual",
      dofs: ["Tx", "Ty"],
      residualDofCount: 2,
      residual: true,
    });
    expect(none.mate.relationEligible).toBe(false);
    expect(none.mate.endpoints.auxiliary).toEqual([]);

    const twoTabs = buildBasicFixture("Width", { tabs: 2 });
    expect(twoTabs.mate.endpoints.auxiliary).toHaveLength(2);
    expect(twoTabs.mate.endpoints.auxiliary.every((tab) => tab.role === "tab")).toBe(true);

    expectFailure(
      validateMateDefinition({
        ...twoTabs.mateCandidate,
        endpoints: {
          ...(twoTabs.mateCandidate.endpoints as Candidate),
          auxiliary: [
            ...((twoTabs.mateCandidate.endpoints as Candidate).auxiliary as unknown[]),
            ((twoTabs.mateCandidate.endpoints as Candidate).auxiliary as unknown[])[0],
          ],
        },
      }),
      "mate/too-many-tabs",
    );

    const revolute = buildBasicFixture("Revolute");
    const tabConnector = makeConnectorRef({
      connectorId: "mc-extra-tab",
      featureInstanceId: "finst-extra-tab",
      bodyId: "body-a-Revolute",
    });
    expectFailure(
      validateMateDefinition({
        ...revolute.mateCandidate,
        endpoints: {
          ...(revolute.mateCandidate.endpoints as Candidate),
          auxiliary: [
            {
              role: "tab",
              occurrencePath: revolute.occA.occurrencePath,
              connector: tabConnector,
              expectedOutputRevision: 1,
            },
          ],
        },
      }),
      "mate/auxiliary-not-supported",
    );
  });

  it("uses geometry endpoints for Tangent and rejects duplicate active occurrence pairs", () => {
    const revolute = buildBasicFixture("Revolute");
    const tangentLike = {
      ...revolute.mateCandidate,
      mateId: "mate-wrong-tangent",
      type: "Tangent",
    };
    expectFailure(validateMateDefinition(tangentLike), "mate/geometry-endpoint-required");

    const tangent = buildTangentFixture();
    expect(tangent.mate.dofSet.kind).toBe("conditional-contact");
    expect(tangent.mate.endpoints.a).not.toHaveProperty("connector");
    expect("geometry" in tangent.mate.endpoints.a).toBe(true);
    expect(tangent.mate.relationEligible).toBe(false);

    const duplicated = mustOk(
      validateMateDefinition({
        ...revolute.mateCandidate,
        mateId: "mate-duplicate-pair",
      }),
    );
    expectFailure(
      validateMateDefinition(
        { ...revolute.mateCandidate, mateId: "mate-second-pair" },
        { existingMates: [duplicated] },
      ),
      "mate/duplicate-active-mate",
    );
  });
});

// =============================================================================
// Relations
// =============================================================================

describe("Relations", () => {
  it("excludes Tangent and Width mates from gear/rack/screw/linear relations", () => {
    const width = buildBasicFixture("Width");
    const widthError = expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-width-gear",
          assemblyScope: "asm-1",
          kind: "gear",
          terms: [
            { mateId: width.mate.mateId, dof: "Rz", direction: 1 },
            { mateId: width.mate.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 2, unit: "unitless" },
        },
        new Map([[width.mate.mateId, width.mate]]),
      ),
      "mate/relation-not-eligible",
    );
    expect(widthError.details?.mateType).toBe("Width");

    const tangent = buildTangentFixture();
    const tangentError = expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-tangent-linear",
          assemblyScope: "asm-1",
          kind: "linear",
          terms: [
            { mateId: tangent.mate.mateId, dof: "Tx", direction: 1 },
            { mateId: tangent.mate.mateId, dof: "Ty", direction: -1 },
          ],
          ratio: { value: 1, unit: "unitless" },
        },
        new Map([[tangent.mate.mateId, tangent.mate]]),
      ),
      "mate/relation-not-eligible",
    );
    expect(tangentError.details?.mateType).toBe("Tangent");
  });

  it("accepts typed gear/screw/rack/linear relations only on eligible mates/DOF", () => {
    const chain = buildChainFixture();
    const chainMates = new Map<string, MateDefinition>([
      [chain.mateAB.mateId, chain.mateAB],
      [chain.mateBC.mateId, chain.mateBC],
    ]);
    const gear: RelationDefinition = mustOk(
      validateRelationDefinition(
        {
          relationId: "rel-gear",
          assemblyScope: "asm-1",
          kind: "gear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Rz", direction: 1 },
            { mateId: chain.mateBC.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 2, unit: "unitless" },
        },
        chainMates,
      ),
    );
    expect(gear.kind).toBe("gear");
    expect(gear.ratio?.value).toBe(2);

    expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-gear-bad-ratio",
          assemblyScope: "asm-1",
          kind: "gear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Rz", direction: 1 },
            { mateId: chain.mateBC.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 2, unit: "mm" },
        },
        chainMates,
      ),
      "mate/invalid-relation-ratio",
    );

    expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-gear-same-mate",
          assemblyScope: "asm-1",
          kind: "gear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Rz", direction: 1 },
            { mateId: chain.mateAB.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 2, unit: "unitless" },
        },
        chainMates,
      ),
      "mate/relation-term-cardinality",
    );

    expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-linear-bad-dof",
          assemblyScope: "asm-1",
          kind: "linear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Tx", direction: 1 },
            { mateId: chain.mateBC.mateId, dof: "Ty", direction: 1 },
          ],
          ratio: { value: 1, unit: "unitless" },
        },
        chainMates,
      ),
      "mate/relation-dof-not-supported",
    );

    const cylindrical = buildBasicFixture("Cylindrical");
    const cylindricalMates = new Map<string, MateDefinition>([
      [cylindrical.mate.mateId, cylindrical.mate],
    ]);
    const screw = mustOk(
      validateRelationDefinition(
        {
          relationId: "rel-screw",
          assemblyScope: "asm-1",
          kind: "screw",
          terms: [
            { mateId: cylindrical.mate.mateId, dof: "Rz", direction: 1 },
            { mateId: cylindrical.mate.mateId, dof: "Tz", direction: 1 },
          ],
          pitch: { value: 2, unit: "mm" },
        },
        cylindricalMates,
      ),
    );
    expect(screw.kind).toBe("screw");
    expect(screw.pitch?.value).toBe(2);

    expectFailure(
      validateRelationDefinition(
        {
          relationId: "rel-screw-bad-pitch",
          assemblyScope: "asm-1",
          kind: "screw",
          terms: [
            { mateId: cylindrical.mate.mateId, dof: "Rz", direction: 1 },
            { mateId: cylindrical.mate.mateId, dof: "Tz", direction: 1 },
          ],
          pitch: { value: 2, unit: "unitless" },
        },
        cylindricalMates,
      ),
      "mate/invalid-relation-pitch",
    );

    const rack = mustOk(
      validateRelationDefinition(
        {
          relationId: "rel-rack",
          assemblyScope: "asm-1",
          kind: "rack",
          terms: [
            { mateId: cylindrical.mate.mateId, dof: "Rz", direction: 1 },
            { mateId: cylindrical.mate.mateId, dof: "Tz", direction: 1 },
          ],
          ratio: { value: 10, unit: "mm" },
        },
        cylindricalMates,
      ),
    );
    expect(rack.kind).toBe("rack");

    const planar = buildBasicFixture("Planar");
    const planarMates = new Map<string, MateDefinition>([[planar.mate.mateId, planar.mate]]);
    const linear = mustOk(
      validateRelationDefinition(
        {
          relationId: "rel-linear",
          assemblyScope: "asm-1",
          kind: "linear",
          terms: [
            { mateId: planar.mate.mateId, dof: "Tx", direction: 1 },
            { mateId: planar.mate.mateId, dof: "Ty", direction: -1 },
          ],
          ratio: { value: 1, unit: "unitless" },
        },
        planarMates,
      ),
    );
    expect(linear.kind).toBe("linear");
  });
});

// =============================================================================
// Assembly insertion / occurrence refs
// =============================================================================

describe("assembly insertion and occurrence references", () => {
  it("preserves source PartId/BodyIds and allocates only OccurrenceId/OccurrencePath", () => {
    const allocator = new AssemblyIdentityAllocator({ documentToken: "doc-insert" });
    const first = insertOccurrence(allocator, "part-base", ["body-a", "body-b"], true);
    const second = insertOccurrence(allocator, "part-base", ["body-a", "body-b"], false);

    expect(first.partId).toBe("part-base");
    expect(second.partId).toBe("part-base");
    expect(first.bodyIds).toEqual(["body-a", "body-b"]);
    expect(second.bodyIds).toEqual(["body-a", "body-b"]);
    expect(first.occurrenceId).not.toBe(second.occurrenceId);
    expect(occurrencePathKey(first.occurrencePath)).not.toBe(occurrencePathKey(second.occurrencePath));
    expect(first.identityOperation).toBe("insert");
    expect(first.partRemap).toBeNull();
    expect(first.bodyRemap).toBeNull();
    expect(first.idMap).toBeNull();
    expect(first.mergeOpId).toBeNull();
    expect(first.sourceScope.versionRef.kind).toBe("pinned");

    const rootPathKey = occurrencePathKey(first.occurrencePath);
    const child = insertOccurrence(
      allocator,
      "part-child",
      ["body-child"],
      false,
      first.occurrencePath,
    );
    expect(child.occurrencePath).toHaveLength(2);
    expect(child.occurrencePath[0]).toBe(first.occurrenceId);
    expect(child.partId).toBe("part-child");

    const registered = mustOk(
      insertAssemblyOccurrence(
        {
          partId: "part-child-2",
          bodyIds: ["body-child-2"],
          sourceScope: scope("doc-parts", "cs-parts-1"),
          parentOccurrencePath: first.occurrencePath,
          grounded: false,
        },
        {
          allocator,
          existingOccurrencePathKeys: new Set([rootPathKey]),
        },
      ),
    );
    expect(registered.occurrencePath).toHaveLength(2);

    expectFailure(
      insertAssemblyOccurrence(
        {
          partId: "part-head",
          bodyIds: [],
          sourceScope: {
            ...scope("doc-parts"),
            versionRef: { kind: "pinned", changesetId: "head" },
          },
        },
        { allocator },
      ),
      "mate/head-fallback-forbidden",
    );

    expectFailure(
      insertAssemblyOccurrence(
        {
          partId: "part-orphan",
          bodyIds: [],
          sourceScope: scope("doc-parts"),
          parentOccurrencePath: ["occ-missing"],
        },
        { allocator, existingOccurrencePathKeys: new Set() },
      ),
      "mate/parent-occurrence-missing",
    );
  });

  it("keeps occurrence references ID/path-based and rejects bare or nearest forms", () => {
    const ref = mustOk(
      createOccurrenceRef({
        scope: scope("doc-asm"),
        path: ["occ-root", "occ-child"],
        target: { kind: "part", partId: "part-base" as PartId },
      }),
    );
    expect(ref.path).toEqual(["occ-root", "occ-child"]);
    expect(ref.target?.kind).toBe("part");
    expect(mustOk(parseOccurrenceRef(ref))).toEqual(ref);

    expectFailure(parseOccurrenceRef("occ-root/occ-child"), "mate/reference-required");
    expectFailure(
      parseOccurrenceRef({ scope: scope("doc-asm"), path: ["occ-root"], nearest: { point: [0, 0, 0] } }),
      "mate/positional-reference",
    );
    expectFailure(parseOccurrenceRef({ path: ["occ-root"] }), "mate/invalid-scope");
    expectFailure(parseOccurrenceRef({ scope: scope("doc-asm"), path: [] }), "mate/occurrence-path-required");
  });
});

// =============================================================================
// Copy / fork / restore remap and Derived
// =============================================================================

describe("copy/fork/restore remap and Derived merge maps", () => {
  const required = [
    { kind: "part" as const, sourceId: "part-1" },
    { kind: "body" as const, sourceId: "body-1" },
    { kind: "mateConnector" as const, sourceId: "mc-1" },
    { kind: "featureInstance" as const, sourceId: "finst-1" },
  ];

  it("regenerates ids with an explicit map for copy/fork/restore-as-copy deterministically", () => {
    for (const operation of ["copy", "fork", "restore-as-copy"] as const) {
      const plan = mustOk(
        planIdentityRemap({
          operation,
          sourceDocumentToken: "doc-source",
          targetDocumentToken: "doc-target",
          required,
        }),
      );
      expect(plan.identityOperation).toBe(operation);
      expect(plan.entries).toHaveLength(required.length);
      expect(Object.keys(plan.map).sort()).toEqual(required.map((entry) => entry.sourceId).sort());
      const targets = Object.values(plan.map);
      expect(new Set(targets).size).toBe(targets.length);
      for (const target of targets) {
        expect(required.some((entry) => entry.sourceId === target)).toBe(false);
      }

      const replay = mustOk(
        planIdentityRemap({
          operation,
          sourceDocumentToken: "doc-source",
          targetDocumentToken: "doc-target",
          required,
        }),
      );
      expect(replay).toEqual(plan);
    }
  });

  it("fails closed on incomplete, duplicated, reused or unknown explicit remaps", () => {
    expectFailure(
      planIdentityRemap({
        operation: "copy",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-target",
        required,
        explicitMap: { "part-1": "part-2", "body-1": "body-2", "mc-1": "mc-2" },
      }),
      "mate/remap-missing-entry",
    );
    expectFailure(
      planIdentityRemap({
        operation: "fork",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-target",
        required,
        explicitMap: {
          "part-1": "part-2",
          "body-1": "part-2",
          "mc-1": "mc-2",
          "finst-1": "finst-2",
        },
      }),
      "mate/remap-duplicate-target",
    );
    expectFailure(
      planIdentityRemap({
        operation: "copy",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-target",
        required,
        explicitMap: {
          "part-1": "body-1",
          "body-1": "body-2",
          "mc-1": "mc-2",
          "finst-1": "finst-2",
        },
      }),
      "mate/remap-source-reuse",
    );
    expectFailure(
      planIdentityRemap({
        operation: "copy",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-target",
        required,
        explicitMap: {
          "part-1": "part-2",
          "body-1": "body-2",
          "mc-1": "mc-2",
          "finst-1": "finst-2",
          "extra-1": "extra-2",
        },
      }),
      "mate/remap-unknown-source",
    );
  });

  it("preserves ids for in-place restore and retires post-snapshot ids", () => {
    const plan = mustOk(
      planInPlaceRestore({
        snapshotIds: ["id-a", "id-b"],
        currentIds: ["id-b", "id-c", "id-d"],
      }),
    );
    expect(plan.identityOperation).toBe("restore-in-place");
    expect(plan.preservedIds).toEqual(["id-a", "id-b"]);
    expect(plan.retiredIds).toEqual(["id-c", "id-d"]);
  });

  it("uses an explicit trackThroughMerge map for Derived and never for insertion", () => {
    const derived = mustOk(
      planDerivedMergeMap({
        mergeOpId: "op-merge-1",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-derived",
        required,
      }),
    );
    expect(derived.identityOperation).toBe("derived");
    expect(derived.trackThroughMerge).toBe(true);
    expect(derived.mergeOpId).toBe("op-merge-1");
    expect(derived.entries).toHaveLength(required.length);

    expectFailure(
      planDerivedMergeMap({
        mergeOpId: "op-merge-2",
        sourceDocumentToken: "doc-source",
        targetDocumentToken: "doc-derived",
        required,
        explicitMap: { "part-1": "part-2" },
      }),
      "mate/remap-missing-entry",
    );

    const allocator = new AssemblyIdentityAllocator({ documentToken: "doc-insert-derived" });
    const inserted = insertOccurrence(allocator, "part-base", ["body-base"], true);
    expect(inserted.partRemap).toBeNull();
    expect(inserted.bodyRemap).toBeNull();
    expect(inserted.idMap).toBeNull();
    expect(inserted.mergeOpId).toBeNull();
  });
});

// =============================================================================
// 3D solver boundary and deterministic DOF budget
// =============================================================================

describe("solver-neutral 3D boundary", () => {
  it("leaves the catalog-relative DOF for every connector mate type", () => {
    const expectations: Record<string, number> = {
      ["Fastened"]: 0,
      ["Revolute"]: 1,
      ["Slider"]: 1,
      ["Planar"]: 3,
      ["Cylindrical"]: 2,
      ["PinSlot"]: 2,
      ["Ball"]: 3,
      ["Parallel"]: 4,
    };
    for (const [type, expectedRemaining] of Object.entries(expectations)) {
      const fixture = buildBasicFixture(type as MateType);
      const request = solveRequestFor(fixture);
      expect(request.contractKind).toBe(MATE_SOLVER_3D_CONTRACT_KIND);
      expect(request.irVersion).toBe(MATE_SOLVER_3D_IR_VERSION);
      expect(request.dimension).toBe(3);
      expect(validateMateSolveRequest(request).ok).toBe(true);
      const budget = computeMateDofBudget(request);
      expect(budget.remainingDof).toBe(expectedRemaining);
      expect(budget.valid).toBe(true);
      expect(budget.status).toBe(expectedRemaining === 0 ? "solved" : "underConstrained");
    }
  });

  it("gives Width exactly two residual DOF and Tangent contact-derived mobility", () => {
    const width = buildBasicFixture("Width", { tabs: 2 });
    const widthRequest = solveRequestFor(width);
    const widthBudget = computeMateDofBudget(widthRequest);
    expect(widthBudget.remainingDof).toBe(2);
    expect(widthBudget.valid).toBe(true);
    const widthPerMate = widthBudget.perMate.find((entry) => entry.mateId === width.mate.mateId);
    expect(widthPerMate?.constrainedDofs).toEqual(["Tz", "Rx", "Ry", "Rz"]);
    expect(widthPerMate?.constrainedCount).toBe(4);

    const tangent = buildTangentFixture();
    const tangentRequest = mustOk(
      buildMateSolveRequest({
        assemblyRevision: "asm-rev-1",
        sourceToken: {
          changesetId: "asm-cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "main",
        },
        command: { opId: "cmd-mate-solve", baseRevision: "asm-rev-1" },
        config: { revision: 1, units: "mm" },
        occurrences: tangent.occurrences,
        connectors: [],
        mates: [tangent.mate],
        contactGeometry: [{ mateId: tangent.mate.mateId, constrainedDofs: ["Tz", "Rx"] }],
        queryResolutionDigest: "qrd-tangent",
      }),
    );
    const tangentBudget = computeMateDofBudget(tangentRequest);
    expect(tangentBudget.status).toBe("underConstrained");
    expect(tangentBudget.valid).toBe(true);
    expect(tangentBudget.remainingDof).toBe(4);

    const withoutContact = mustOk(
      buildMateSolveRequest({
        assemblyRevision: "asm-rev-1",
        sourceToken: {
          changesetId: "asm-cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "main",
        },
        command: { opId: "cmd-mate-solve", baseRevision: "asm-rev-1" },
        config: { revision: 1, units: "mm" },
        occurrences: tangent.occurrences,
        connectors: [],
        mates: [tangent.mate],
        queryResolutionDigest: "qrd-tangent-none",
      }),
    );
    const unsupported = computeMateDofBudget(withoutContact);
    expect(unsupported.status).toBe("unsupported");
    expect(unsupported.reason).toBe("mate/solver/contact-geometry-required");
    expect(unsupported.valid).toBe(false);

    const nonParallel = computeMateDofBudget({
      ...widthRequest,
      contactGeometry: [{ mateId: width.mate.mateId, widthBoundaryParallel: false }],
    });
    expect(nonParallel.status).toBe("unsupported");
    expect(nonParallel.reason).toBe("non-parallel-width-boundary");
  });

  it("rejects Width solver Tab expectedOutputRevision outside the canonical domain (T1-AO)", () => {
    const width = buildBasicFixture("Width", { tabs: 2 });
    const request = solveRequestFor(width);
    expect(validateMateSolveRequest(request).ok).toBe(true);

    const badRevisions = [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1];
    for (const expectedOutputRevision of badRevisions) {
      const firstMate = request.mates[0];
      const corrupt = {
        ...request,
        mates: [
          {
            ...firstMate,
            endpoints: {
              ...firstMate.endpoints,
              auxiliary: [
                { ...firstMate.endpoints.auxiliary[0], expectedOutputRevision },
                ...firstMate.endpoints.auxiliary.slice(1),
              ],
            },
          },
          ...request.mates.slice(1),
        ],
      };
      const validation = validateMateSolveRequest(corrupt);
      expect(validation.ok).toBe(false);
      expect(validation.reason).toBe("mate/solver/invalid-mate");
    }
  });

  it("fails closed on rigid-body under-determination and over-constrained budgets", () => {
    const ungrounded = buildBasicFixture("Revolute", { groundedA: false });
    const ungroundedBudget = computeMateDofBudget(solveRequestFor(ungrounded));
    expect(ungroundedBudget.valid).toBe(false);
    expect(ungroundedBudget.status).toBe("underConstrained");
    expect(ungroundedBudget.reason).toBe("mate/solver/rigid-body-underdetermined");

    const fixture = buildBasicFixture("Revolute");
    const fastened = mustOk(
      validateMateDefinition(
        {
          mateId: "mate-fastened-over",
          assemblyScope: "asm-1",
          type: "Fastened",
          endpoints: {
            a: { occurrencePath: fixture.occA.occurrencePath, connector: fixture.refA, expectedOutputRevision: 1 },
            b: { occurrencePath: fixture.occB.occurrencePath, connector: fixture.refB, expectedOutputRevision: 1 },
          },
        },
      ),
    );
    const ball = mustOk(
      validateMateDefinition(
        {
          mateId: "mate-ball-over",
          assemblyScope: "asm-1",
          type: "Ball",
          endpoints: {
            a: { occurrencePath: fixture.occA.occurrencePath, connector: fixture.refA, expectedOutputRevision: 1 },
            b: { occurrencePath: fixture.occB.occurrencePath, connector: fixture.refB, expectedOutputRevision: 1 },
          },
        },
      ),
    );
    const overRequest = mustOk(
      buildMateSolveRequest({
        assemblyRevision: "asm-rev-1",
        sourceToken: {
          changesetId: "asm-cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "main",
        },
        command: { opId: "cmd-mate-solve", baseRevision: "asm-rev-1" },
        config: { revision: 1, units: "mm" },
        occurrences: fixture.occurrences,
        connectors: fixture.connectors,
        mates: [fastened, ball],
        queryResolutionDigest: "qrd-over",
      }),
    );
    const overBudget = computeMateDofBudget(overRequest);
    expect(overBudget.status).toBe("overConstrained");
    expect(overBudget.valid).toBe(false);
    expect(overBudget.remainingDof).toBe(0);
    expect(overBudget.reason).toBe("mate/solver/dof-budget-exceeded");
  });

  it("is deterministic under replay and input reordering", () => {
    const chain = buildChainFixture();
    const request = mustOk(
      buildMateSolveRequest({
        assemblyRevision: "asm-rev-1",
        sourceToken: {
          changesetId: "asm-cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "main",
        },
        command: { opId: "cmd-mate-solve", baseRevision: "asm-rev-1" },
        config: { revision: 1, units: "mm" },
        occurrences: chain.occurrences,
        connectors: chain.connectors,
        mates: [chain.mateAB, chain.mateBC],
        queryResolutionDigest: "qrd-chain",
      }),
    );
    const first = computeMateDofBudget(request);
    const replay = computeMateDofBudget(JSON.parse(JSON.stringify(request)) as MateSolveRequest);
    expect(replay.budgetHash).toBe(first.budgetHash);
    expect(replay.remainingDof).toBe(first.remainingDof);

    const reordered = computeMateDofBudget({
      occurrences: [...request.occurrences].reverse(),
      mates: [...request.mates].reverse(),
      relations: request.relations,
    });
    expect(reordered.budgetHash).toBe(first.budgetHash);
  });
});

// =============================================================================
// 2D solver rejection
// =============================================================================

describe("2D sketch solver boundary", () => {
  it("rejects assembly mate problems and 2D/kernel payloads", () => {
    const fixture = buildBasicFixture("Revolute");
    const request = solveRequestFor(fixture);

    const rejected2d = SKETCH_SOLVER_2D_CONTRACT.validate(request);
    expect(rejected2d.ok).toBe(false);
    expect(rejected2d.status).toBe("unsupported");
    expect(rejected2d.reason).toBe("assembly-mate-requires-3d-solver");
    expect(rejected2d.valid).toBe(false);

    const accepted3d = MATE_SOLVER_3D_CONTRACT.validate(request);
    expect(accepted3d.ok).toBe(true);
    expect(accepted3d.contractKind).toBe(MATE_SOLVER_3D_CONTRACT_KIND);

    const accepted2d = SKETCH_SOLVER_2D_CONTRACT.validate({
      contractKind: "sketch-solver-2d",
      dimension: 2,
    });
    expect(accepted2d.ok).toBe(true);

    const rejected3d = MATE_SOLVER_3D_CONTRACT.validate({
      contractKind: "sketch-solver-2d",
      dimension: 2,
    });
    expect(rejected3d.ok).toBe(false);
    expect(rejected3d.reason).toBe("wrong-solver-contract");

    const with2dField = MATE_SOLVER_3D_CONTRACT.validate({ ...request, sketchId: "sketch-1" });
    expect(with2dField.ok).toBe(false);
    expect(with2dField.reason).toBe("2d-ir-field-in-assembly-request");

    const withKernelHandle = MATE_SOLVER_3D_CONTRACT.validate({
      ...request,
      kernelHandle: { id: "handle-1" },
    });
    expect(withKernelHandle.ok).toBe(false);
    expect(withKernelHandle.reason).toBe("kernel-handle-not-allowed");

    const withOccurrenceKernel = MATE_SOLVER_3D_CONTRACT.validate({
      ...request,
      occurrences: [
        { ...request.occurrences[0], ecInstanceId: 42 },
        request.occurrences[1],
      ],
    });
    expect(withOccurrenceKernel.ok).toBe(false);
    expect(withOccurrenceKernel.reason).toBe("kernel-handle-not-allowed");

    expect(DEFAULT_MATE_SOLVER_ENVELOPE.solverId).toBe("synthetic-mate-solver");
  });
});

// =============================================================================
// Cold round-trip
// =============================================================================

describe("cold round-trip", () => {
  it("serializes an assembly snapshot deterministically and parses it back", () => {
    const chain = buildChainFixture();
    const chainMates = new Map<string, MateDefinition>([
      [chain.mateAB.mateId, chain.mateAB],
      [chain.mateBC.mateId, chain.mateBC],
    ]);
    const gear = mustOk(
      validateRelationDefinition(
        {
          relationId: "rel-cold-gear",
          assemblyScope: "asm-1",
          kind: "gear",
          terms: [
            { mateId: chain.mateAB.mateId, dof: "Rz", direction: 1 },
            { mateId: chain.mateBC.mateId, dof: "Rz", direction: -1 },
          ],
          ratio: { value: 3, unit: "unitless" },
        },
        chainMates,
      ),
    );

    const snapshot = mustOk(
      createMateAssemblySnapshot({
        assemblyScope: "asm-1",
        scope: scope("doc-asm"),
        occurrences: [...chain.occurrences],
        connectors: [...chain.connectors],
        mates: [chain.mateAB, chain.mateBC],
        relations: [gear],
      }),
    );
    expect(snapshot.mates).toHaveLength(2);
    expect(snapshot.relations).toHaveLength(1);

    const firstSerialization = serializeMateAssemblySnapshot(snapshot);
    const reopened = mustOk(parseMateAssemblySnapshot(firstSerialization));
    expect(reopened).toEqual(snapshot);
    expect(serializeMateAssemblySnapshot(reopened)).toBe(firstSerialization);

    const connectorRefBefore = mateConnectorRefFromRecord(snapshot.connectors[0]);
    const connectorRefAfter = mateConnectorRefFromRecord(reopened.connectors[0]);
    expect(connectorRefAfter).toEqual(connectorRefBefore);
    expect(
      (reopened.mates[0].endpoints.a as { connector: MateConnectorRef }).connector.owner.queryHash,
    ).toBe(connectorRefBefore.owner.queryHash);

    const unsupported = expectFailure(
      parseMateAssemblySnapshot({ ...(JSON.parse(firstSerialization) as Candidate), schemaVersion: 2 }),
      "mate/unsupported-schema",
    );
    expect(unsupported.code).toBe("mate/unsupported-schema");

    const tampered = JSON.parse(firstSerialization) as {
      connectors: { owner: { queryHash: string } }[];
    };
    tampered.connectors[0].owner.queryHash = "0".repeat(64);
    expectFailure(parseMateAssemblySnapshot(tampered), "mate/query-hash-mismatch");
  });

  it("keeps the snapshot JSON free of 2D solver and kernel fields", () => {
    const fixture = buildBasicFixture("Revolute");
    const snapshot = mustOk(
      createMateAssemblySnapshot({
        assemblyScope: "asm-1",
        scope: scope("doc-asm"),
        occurrences: [...fixture.occurrences],
        connectors: [...fixture.connectors],
        mates: [fixture.mate],
      }),
    );
    const serialized = serializeMateAssemblySnapshot(snapshot);
    for (const forbidden of [
      "sketchId",
      "kernelHandle",
      "ecInstanceId",
      "slvsHandle",
      "acisEntity",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });
});
