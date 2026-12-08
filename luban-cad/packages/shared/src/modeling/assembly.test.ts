/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unit tests for the additive Assembly/BOM read-model contract (B-07f).
 *
 * Pure in-memory contract tests: no BIS/iModel, no RPC, no kernel, no solver
 * and no live stack. They exercise ADR-MAP-12 §2.2/§2.6 and ADR-MAP-14 §2.4:
 * insertion preserves PartId/BodyIds without remap, nested occurrence paths
 * and world transforms, inherited suppression, occurrence-count BOM quantity,
 * composite/derived part aggregation, exact source revision pins, config-aware
 * BOM, zero-line blocking for stale/invalid revisions, drawing/export
 * consumption boundaries, mate/relation refs and deterministic keys.
 */

import { describe, expect, it } from "vitest";
import {
  type AssemblyContractError,
  type AssemblyContractErrorCode,
  type AssemblyDocumentReadModel,
  type AssemblyOccurrenceDefinition,
  type AssemblyResult,
  buildAssemblyBom,
  buildAssemblyDocumentReadModel,
  consumeAssemblyBom,
  insertAssemblyPartOccurrence,
  insertAssemblySubassemblyOccurrence,
  isAssemblyBomConsumable,
  parseAssemblyBomReadModel,
} from "./assembly.js";
import {
  configContextDigest,
  type ConfigDefinition,
  type ConfigContext as ModelingConfigContext,
} from "./config.js";
import {
  AssemblyIdentityAllocator,
  createMateConnectorRef,
  type MateConnectorRef,
  occurrencePathKey,
} from "./mate.js";
import type { PartId } from "./identity.js";
import { OUTPUT_REVISION_MAX } from "./history-contract.js";

// =============================================================================
// Helpers
// =============================================================================

type AnyResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

function unwrap<T>(result: AnyResult<T>): T {
  if (result.ok === false) {
    const error = result.error as { code?: string; message?: string };
    throw new Error(`unexpected failure ${error.code}: ${error.message}`);
  }
  return result.value;
}

function expectFailure<T>(
  result: AssemblyResult<T>,
  code?: AssemblyContractErrorCode,
): AssemblyContractError {
  expect(result.ok).toBe(false);
  if (result.ok === true) throw new Error("expected a contract failure");
  if (code !== undefined) expect(result.error.code).toBe(code);
  return result.error;
}

function assemblyScope(changesetId = "cs-asm-1"): Record<string, unknown> {
  return {
    documentRef: { documentToken: "doc-asm" },
    workspaceRef: { workspaceId: "ws-asm", workspaceKind: "assembly" },
    versionRef: { kind: "pinned", changesetId },
    configContext: { mode: "default" },
  };
}

function partScope(changesetId = "cs-parts-1"): Record<string, unknown> {
  return {
    documentRef: { documentToken: "doc-parts" },
    workspaceRef: { workspaceId: "ws-part", workspaceKind: "partStudio" },
    versionRef: { kind: "pinned", changesetId },
    configContext: { mode: "default" },
  };
}

const PART_SCOPE = partScope();

function unconfiguredEffectiveConfig(): {
  context: ModelingConfigContext;
  resolvedConfigDigest: string;
} {
  const context: ModelingConfigContext = {
    kind: "unconfigured",
    versionRef: { kind: "pinned", changesetId: "cs-asm-1" },
  };
  const digest = configContextDigest(context, null);
  if (digest.ok === false) throw new Error(digest.error.message);
  return { context, resolvedConfigDigest: digest.value.digest };
}

const CONFIG_DEFINITION: ConfigDefinition = {
  workspaceRef: { documentId: "doc-asm", workspaceId: "ws-asm" },
  configSchemaVersion: "1",
  configDefinitionVersion: "cfg-v1",
  properties: [
    {
      propertyId: "size",
      name: "Size",
      kind: "list",
      options: [
        { optionId: "small", value: "S" },
        { optionId: "large", value: "L" },
      ],
      defaultOptionId: "small",
    },
  ],
  rules: [],
  visibilityConditions: [],
  inputPropagations: [],
};

function configuredEffectiveConfig(optionId: "small" | "large"): {
  context: ModelingConfigContext;
  resolvedConfigDigest: string;
  definition: ConfigDefinition;
} {
  const context: ModelingConfigContext = {
    kind: "configured",
    versionRef: { kind: "pinned", changesetId: "cs-asm-1" },
    instance: {
      configDefinitionVersion: CONFIG_DEFINITION.configDefinitionVersion,
      selectedValues: [{ propertyId: "size", kind: "list", optionId }],
    },
  };
  const digest = configContextDigest(context, CONFIG_DEFINITION);
  if (digest.ok === false) throw new Error(digest.error.message);
  return {
    context,
    resolvedConfigDigest: digest.value.digest,
    definition: CONFIG_DEFINITION,
  };
}

interface Fixture {
  readonly allocator: AssemblyIdentityAllocator;
  readonly paths: Set<string>;
  part(options: InsertPartOptions): AssemblyOccurrenceDefinition;
  subassembly(options: InsertSubassemblyOptions): AssemblyOccurrenceDefinition;
}

interface InsertPartOptions {
  readonly partId: string;
  readonly bodyIds?: readonly string[];
  readonly sourceScope?: unknown;
  readonly parentOccurrencePath?: readonly string[];
  readonly initialPlacement?: unknown;
  readonly grounded?: boolean;
  readonly suppressed?: boolean;
  readonly suppressionSource?: "user" | "config";
  readonly partKind?: "part" | "composite" | "derived";
  readonly compositeState?: "closed" | "open";
  readonly derivedFrom?: { readonly sourcePartId: string; readonly sourceRevision: string };
}

interface InsertSubassemblyOptions {
  readonly assemblyId: string;
  readonly solvedRevision: string;
  readonly sourceScope?: unknown;
  readonly parentOccurrencePath?: readonly string[];
  readonly initialPlacement?: unknown;
  readonly grounded?: boolean;
  readonly suppressed?: boolean;
  readonly suppressionSource?: "user" | "config";
}

function makeFixture(documentToken = "doc-asm"): Fixture {
  const allocator = new AssemblyIdentityAllocator({ documentToken });
  const paths = new Set<string>();
  return {
    allocator,
    paths,
    part(options: InsertPartOptions): AssemblyOccurrenceDefinition {
      const occurrence = unwrap(
        insertAssemblyPartOccurrence(
          {
            partId: options.partId,
            bodyIds: options.bodyIds ?? [`body-${options.partId}`],
            sourceScope: options.sourceScope ?? PART_SCOPE,
            ...(options.parentOccurrencePath === undefined
              ? {}
              : { parentOccurrencePath: options.parentOccurrencePath }),
            ...(options.initialPlacement === undefined
              ? {}
              : { initialPlacement: options.initialPlacement }),
            ...(options.grounded === undefined ? {} : { grounded: options.grounded }),
            ...(options.suppressed === undefined ? {} : { suppressed: options.suppressed }),
            ...(options.suppressionSource === undefined
              ? {}
              : { suppressionSource: options.suppressionSource }),
            ...(options.partKind === undefined ? {} : { partKind: options.partKind }),
            ...(options.compositeState === undefined
              ? {}
              : { compositeState: options.compositeState }),
            ...(options.derivedFrom === undefined ? {} : { derivedFrom: options.derivedFrom }),
          },
          { allocator, existingOccurrencePathKeys: paths },
        ),
      );
      paths.add(occurrencePathKey(occurrence.path));
      return occurrence;
    },
    subassembly(options: InsertSubassemblyOptions): AssemblyOccurrenceDefinition {
      const occurrence = unwrap(
        insertAssemblySubassemblyOccurrence(
          {
            assemblyId: options.assemblyId,
            solvedRevision: options.solvedRevision,
            sourceScope: options.sourceScope ?? PART_SCOPE,
            ...(options.parentOccurrencePath === undefined
              ? {}
              : { parentOccurrencePath: options.parentOccurrencePath }),
            ...(options.initialPlacement === undefined
              ? {}
              : { initialPlacement: options.initialPlacement }),
            ...(options.grounded === undefined ? {} : { grounded: options.grounded }),
            ...(options.suppressed === undefined ? {} : { suppressed: options.suppressed }),
            ...(options.suppressionSource === undefined
              ? {}
              : { suppressionSource: options.suppressionSource }),
          },
          { allocator, existingOccurrencePathKeys: paths },
        ),
      );
      paths.add(occurrencePathKey(occurrence.path));
      return occurrence;
    },
  };
}

function buildModel(input: {
  readonly occurrences: readonly AssemblyOccurrenceDefinition[];
  readonly mates?: readonly unknown[];
  readonly relations?: readonly unknown[];
  readonly assemblyId?: string;
  readonly scope?: unknown;
  readonly sourceRevision?: string;
  readonly effectiveConfig?: {
    readonly context: unknown;
    readonly resolvedConfigDigest: string;
    readonly definition?: unknown;
  };
}): AssemblyDocumentReadModel {
  return unwrap(
    buildAssemblyDocumentReadModel({
      assemblyId: input.assemblyId ?? "asm-1",
      scope: input.scope ?? assemblyScope(),
      sourceRevision: input.sourceRevision ?? "asm-rev-1",
      effectiveConfig: input.effectiveConfig ?? unconfiguredEffectiveConfig(),
      occurrences: input.occurrences,
      ...(input.mates === undefined ? {} : { mates: input.mates }),
      ...(input.relations === undefined ? {} : { relations: input.relations }),
    }),
  );
}

interface PartSourceOptions {
  readonly scope?: unknown;
  readonly partNumber?: string;
  readonly name?: string;
  readonly description?: string;
  readonly material?: unknown;
  readonly omitMaterial?: boolean;
  readonly omitPartNumber?: boolean;
  readonly propertyRevision?: string;
  readonly outputRevision?: number;
  readonly sourceValidity?:
    | "valid"
    | "stale"
    | "faulted"
    | "ambiguous"
    | "unsupported"
    | "configUnresolved";
  readonly revisionValid?: boolean;
  readonly revisionId?: string;
  readonly lastHealthy?: boolean;
}

function partSource(partId: string, options: PartSourceOptions = {}): Record<string, unknown> {
  const part: Record<string, unknown> = {
    partId,
    scope: options.scope ?? PART_SCOPE,
    propertySchemaVersion: "1.0.0",
    name: options.name ?? `Part ${partId}`,
    description: options.description ?? `Description ${partId}`,
    customProperties: { finish: { kind: "string", value: "raw" } },
  };
  if (options.omitPartNumber !== true) {
    part.partNumber = options.partNumber ?? `PN-${partId}`;
  }
  if (options.omitMaterial !== true) {
    part.material = options.material ?? {
      libraryId: "matlib",
      version: "1.0.0",
      materialId: "steel",
    };
  }
  return {
    part,
    propertyRevision: options.propertyRevision ?? "props-1",
    outputRef: {
      kind: "output",
      outputKind: "body",
      featureInstanceId: `finst-${partId}`,
      portId: "body",
      outputRevision: options.outputRevision ?? 1,
    },
    sourceValidity: options.sourceValidity ?? "valid",
    revision: {
      revisionId: options.revisionId ?? "rev-1",
      valid: options.revisionValid ?? true,
      owner: "pdm",
    },
    ...(options.lastHealthy === undefined ? {} : { lastHealthy: options.lastHealthy }),
  };
}

function entityQuery(nodeId: string): Record<string, unknown> {
  return {
    version: 1,
    nodeId,
    kind: "entity",
    entity: "body",
    where: { bodyKind: "solid" },
  };
}

function ownerQuery(nodeId: string): Record<string, unknown> {
  return {
    version: 1,
    nodeId,
    kind: "ownerBody",
    of: entityQuery(`${nodeId}:of`),
  };
}

function connectorRef(connectorId: string, bodyId: string): MateConnectorRef {
  return unwrap(
    createMateConnectorRef({
      connectorId,
      scope: PART_SCOPE,
      featureInstanceId: `finst-${connectorId}`,
      portId: "mateConnector",
      outputRevision: 1,
      bodyId,
      owner: {
        query: ownerQuery(`qn-owner-${connectorId}`),
        ownerBodyId: bodyId,
        resolvedOwnerCount: 1,
        resolvedEntityIds: [bodyId],
        geometryOpIds: [`op-owner-${connectorId}`],
      },
    }),
  );
}

function cylindricalMate(input: {
  readonly assemblyId?: string;
  readonly occurrenceA: AssemblyOccurrenceDefinition;
  readonly occurrenceB: AssemblyOccurrenceDefinition;
  readonly connectorA?: MateConnectorRef;
  readonly connectorB?: MateConnectorRef;
  readonly occurrencePathA?: readonly string[];
  readonly occurrencePathB?: readonly string[];
}): Record<string, unknown> {
  return {
    mateId: "mate-cyl-1",
    definitionVersion: 1,
    assemblyScope: input.assemblyId ?? "asm-1",
    type: "Cylindrical",
    endpoints: {
      a: {
        occurrencePath: input.occurrencePathA ?? input.occurrenceA.path,
        connector: input.connectorA,
        expectedOutputRevision: 1,
      },
      b: {
        occurrencePath: input.occurrencePathB ?? input.occurrenceB.path,
        connector: input.connectorB,
        expectedOutputRevision: 1,
      },
    },
    offsets: [],
    limits: { limitsState: "disabled", entries: [] },
    suppressed: false,
  };
}

function screwRelation(input: {
  readonly assemblyId?: string;
  readonly mateId?: string;
} = {}): Record<string, unknown> {
  return {
    relationId: "rel-screw-1",
    definitionVersion: 1,
    assemblyScope: input.assemblyId ?? "asm-1",
    kind: "screw",
    terms: [
      { mateId: input.mateId ?? "mate-cyl-1", dof: "Rz", direction: 1 },
      { mateId: input.mateId ?? "mate-cyl-1", dof: "Tz", direction: 1 },
    ],
    pitch: { value: 1, unit: "mm" },
    ratio: null,
  };
}

function findPartNode(
  model: AssemblyDocumentReadModel,
  occurrenceId: string,
): AssemblyDocumentReadModel["occurrences"][number] {
  const node = model.occurrences.find((entry) => entry.occurrenceId === occurrenceId);
  if (node === undefined) throw new Error(`occurrence ${occurrenceId} missing`);
  return node;
}

// =============================================================================
// Occurrence insertion and nested paths
// =============================================================================

describe("assembly occurrence insertion", () => {
  it("allocates only OccurrenceId/Path and preserves PartId, BodyIds and source pin", () => {
    const fixture = makeFixture();
    const first = fixture.part({ partId: "part-a", bodyIds: ["body-a1", "body-a2"] });
    const second = fixture.part({ partId: "part-a", bodyIds: ["body-a1", "body-a2"] });

    expect(first.source.kind).toBe("part");
    if (first.source.kind !== "part" || second.source.kind !== "part") {
      throw new Error("expected part sources");
    }
    expect(first.source.partId).toBe("part-a");
    expect(first.source.bodyIds).toEqual(["body-a1", "body-a2"]);
    expect(second.source.partId).toBe("part-a");
    expect(second.source.bodyIds).toEqual(["body-a1", "body-a2"]);
    expect(first.occurrenceId).not.toBe(second.occurrenceId);
    expect(first.path[first.path.length - 1]).toBe(first.occurrenceId);
    expect(first.source.sourceScope.versionRef).toEqual({
      kind: "pinned",
      changesetId: "cs-parts-1",
    });

    const serialized = JSON.stringify([first, second]);
    expect(serialized).not.toContain("partRemap");
    expect(serialized).not.toContain("bodyRemap");
    expect(serialized).not.toContain("idMap");
    expect(serialized).not.toContain("mergeOpId");

    const model = buildModel({ occurrences: [second, first] });
    const node = findPartNode(model, first.occurrenceId);
    expect(node.source.kind).toBe("part");
    if (node.source.kind === "part") {
      expect(node.source.partId).toBe("part-a");
      expect(node.source.bodyIds).toEqual(["body-a1", "body-a2"]);
    }
    expect(model.occurrences).toHaveLength(2);
    // Input order never changes the read model order.
    expect(model.occurrences.map((entry) => occurrencePathKey(entry.path)))
      .toEqual([...model.occurrences.map((entry) => occurrencePathKey(entry.path))].sort());
  });

  it("builds nested occurrence paths, parent identity and composed world transforms", () => {
    const fixture = makeFixture();
    const parentPlacement = {
      rotation: [0, -1, 0, 1, 0, 0, 0, 0, 1],
      translation: [10, 0, 0],
    };
    const childPlacement = {
      rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      translation: [5, 0, 0],
    };
    const subassembly = fixture.subassembly({
      assemblyId: "asm-child",
      solvedRevision: "cs-child-1",
      initialPlacement: parentPlacement,
      grounded: true,
    });
    const child = fixture.part({
      partId: "part-b",
      parentOccurrencePath: subassembly.path,
      initialPlacement: childPlacement,
    });

    const model = buildModel({ occurrences: [child, subassembly] });
    const childNode = findPartNode(model, child.occurrenceId);
    expect(childNode.path.slice(0, -1)).toEqual(subassembly.path);
    expect(childNode.parentOccurrenceId).toBe(subassembly.occurrenceId);
    expect(childNode.worldPlacement.translation).toEqual([10, 5, 0]);
    expect(childNode.worldPlacement.rotation).toEqual(parentPlacement.rotation);

    const parentNode = model.occurrences.find(
      (entry) => entry.occurrenceId === subassembly.occurrenceId,
    );
    expect(parentNode?.worldPlacement.translation).toEqual([10, 0, 0]);
  });

  it("rejects a child under a non-subassembly occurrence and a missing parent", () => {
    const fixture = makeFixture();
    const root = fixture.part({ partId: "part-a" });
    const orphanParent = fixture.part({ partId: "part-b" });
    const invalidChild = fixture.part({
      partId: "part-c",
      parentOccurrencePath: orphanParent.path,
    });

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [orphanParent, invalidChild],
      }),
      "assembly/invalid-parent",
    );

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [root, invalidChild],
      }),
      "assembly/missing-parent",
    );
  });

  it("fails closed on head/latest source pins", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope("head"),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [occurrence],
      }),
      "assembly/head-fallback-forbidden",
    );
    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "latest",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [occurrence],
      }),
      "assembly/head-fallback-forbidden",
    );
    expectFailure(
      insertAssemblySubassemblyOccurrence(
        {
          assemblyId: "asm-child",
          solvedRevision: "head",
          sourceScope: PART_SCOPE,
        },
        { allocator: fixture.allocator },
      ),
      "assembly/head-fallback-forbidden",
    );
    expectFailure(
      insertAssemblyPartOccurrence(
        {
          partId: "part-derived",
          bodyIds: ["body-d"],
          sourceScope: PART_SCOPE,
          partKind: "derived",
          derivedFrom: { sourcePartId: "part-src", sourceRevision: "latest" },
        },
        { allocator: fixture.allocator },
      ),
      "assembly/head-fallback-forbidden",
    );
  });
});

// =============================================================================
// Suppression
// =============================================================================

describe("assembly suppression", () => {
  it("inherits parent suppression to descendants and preserves the source", () => {
    const fixture = makeFixture();
    const suppressedPart = fixture.part({
      partId: "part-a",
      suppressed: true,
      suppressionSource: "config",
    });
    const subassembly = fixture.subassembly({
      assemblyId: "asm-child",
      solvedRevision: "cs-child-1",
      suppressed: true,
      suppressionSource: "user",
    });
    const child = fixture.part({
      partId: "part-b",
      parentOccurrencePath: subassembly.path,
    });

    const model = buildModel({ occurrences: [suppressedPart, subassembly, child] });
    const partNode = findPartNode(model, suppressedPart.occurrenceId);
    expect(partNode.suppressed).toBe(true);
    expect(partNode.suppressionSource).toBe("config");
    expect(partNode.effectiveSuppressed).toBe(true);

    const childNode = findPartNode(model, child.occurrenceId);
    expect(childNode.suppressed).toBe(false);
    expect(childNode.effectiveSuppressed).toBe(true);
  });
});

// =============================================================================
// BOM quantity aggregation
// =============================================================================

describe("assembly BOM quantity", () => {
  it("aggregates one line by occurrence count, not by bodies or pattern indexes", () => {
    const fixture = makeFixture();
    const rootOne = fixture.part({
      partId: "part-a",
      bodyIds: ["body-a1", "body-a2"],
    });
    const rootTwo = fixture.part({
      partId: "part-a",
      bodyIds: ["body-a1", "body-a2"],
    });
    const subassembly = fixture.subassembly({
      assemblyId: "asm-child",
      solvedRevision: "cs-child-1",
    });
    const nested = fixture.part({
      partId: "part-a",
      parentOccurrencePath: subassembly.path,
      bodyIds: ["body-a1", "body-a2"],
    });
    const model = buildModel({
      occurrences: [rootOne, rootTwo, subassembly, nested],
    });

    const bom = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a")],
    }));
    expect(bom.status).toBe("valid");
    expect(bom.lines).toHaveLength(1);
    expect(bom.lines[0].partId).toBe("part-a");
    expect(bom.lines[0].quantity).toBe(3);
    expect(bom.lines[0].partNumber).toBe("PN-part-a");
    expect(bom.lines[0].material).toEqual({
      libraryId: "matlib",
      version: "1.0.0",
      materialId: "steel",
    });
    expect(bom.lines[0].propertyRevision).toBe("props-1");
    expect(bom.lines[0].outputRevision).toBe(1);
    expect(bom.lines[0].occurrencePaths).toHaveLength(3);
    expect(bom.totalQuantity).toBe(3);
    expect(bom.blockers).toEqual([]);
  });

  it("excludes suppressed occurrences and their descendants from quantity", () => {
    const fixture = makeFixture();
    const visible = fixture.part({ partId: "part-a" });
    const hidden = fixture.part({ partId: "part-a", suppressed: true });
    const subassembly = fixture.subassembly({
      assemblyId: "asm-child",
      solvedRevision: "cs-child-1",
    });
    const nested = fixture.part({
      partId: "part-b",
      parentOccurrencePath: subassembly.path,
      suppressed: true,
    });
    const model = buildModel({ occurrences: [visible, hidden, subassembly, nested] });

    const bom = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a"), partSource("part-b")],
    }));
    expect(bom.status).toBe("valid");
    expect(bom.lines).toHaveLength(1);
    expect(bom.lines[0].partId).toBe("part-a");
    expect(bom.lines[0].quantity).toBe(1);
    expect(bom.totalQuantity).toBe(1);

    const suppressedSubassembly = fixture.subassembly({
      assemblyId: "asm-child-2",
      solvedRevision: "cs-child-2",
      suppressed: true,
    });
    const hiddenChild = fixture.part({
      partId: "part-c",
      parentOccurrencePath: suppressedSubassembly.path,
    });
    const emptyModel = buildModel({
      occurrences: [hidden, suppressedSubassembly, hiddenChild],
    });
    const emptyBom = unwrap(buildAssemblyBom({
      assembly: emptyModel,
      parts: [partSource("part-a"), partSource("part-c")],
    }));
    expect(emptyBom.status).toBe("valid");
    expect(emptyBom.lines).toEqual([]);
    expect(emptyBom.totalQuantity).toBe(0);
  });

  it("blocks an unexpanded subassembly instead of silently undercounting", () => {
    const fixture = makeFixture();
    const subassembly = fixture.subassembly({
      assemblyId: "asm-child",
      solvedRevision: "cs-child-1",
    });
    const model = buildModel({ occurrences: [subassembly] });
    const bom = unwrap(buildAssemblyBom({ assembly: model, parts: [] }));
    expect(bom.status).toBe("blocked");
    expect(bom.lines).toEqual([]);
    expect(bom.blockers.some((blocker) => blocker.code === "unexpanded-subassembly")).toBe(true);
  });
});

// =============================================================================
// Composite and derived parts
// =============================================================================

describe("assembly BOM outputRevision canonical domain (F-01)", () => {
  function buildValidBom(outputRevision: number) {
    const fixture = makeFixture();
    const part = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [part] });
    return unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { outputRevision })],
    }));
  }

  it("round-trips the canonical bounds 1 and OUTPUT_REVISION_MAX", () => {
    for (const outputRevision of [1, OUTPUT_REVISION_MAX]) {
      const bom = buildValidBom(outputRevision);
      expect(bom.status).toBe("valid");
      expect(bom.lines[0].outputRevision).toBe(outputRevision);
      const reparsed = unwrap(parseAssemblyBomReadModel(bom));
      expect(reparsed.lines[0].outputRevision).toBe(outputRevision);
    }
  });

  it("rejects zero, negatives, fractions, NaN, unsafe and out-of-range line revisions", () => {
    const base = buildValidBom(1);
    for (const outputRevision of [0, -1, 1.5, Number.NaN, 2 ** 53, OUTPUT_REVISION_MAX + 1]) {
      const tampered = {
        ...base,
        lines: base.lines.map((line) => ({
          ...line,
          outputRevision,
          outputRef: { ...line.outputRef, outputRevision },
        })),
      };
      const result = parseAssemblyBomReadModel(tampered);
      expect(result.ok, String(outputRevision)).toBe(false);
      if (result.ok === false) {
        expect(result.error.code, String(outputRevision)).toBe("assembly/bom-invalid-input");
        expect(result.error.path, String(outputRevision)).toBe("lines[0].outputRevision");
      }
    }
  });
});

describe("assembly composite and derived parts", () => {
  it("counts a composite part by its own PartId and never expands constituent bodies", () => {
    const fixture = makeFixture();
    const first = fixture.part({
      partId: "part-composite",
      bodyIds: ["body-c1", "body-c2", "body-c3"],
      partKind: "composite",
      compositeState: "closed",
    });
    const second = fixture.part({
      partId: "part-composite",
      bodyIds: ["body-c1", "body-c2", "body-c3"],
      partKind: "composite",
      compositeState: "closed",
    });
    expect(first.source.kind).toBe("composite");
    if (first.source.kind !== "composite") throw new Error("expected composite");
    expect(first.source.partId).toBe("part-composite");
    expect(first.source.bodyIds).toEqual(["body-c1", "body-c2", "body-c3"]);
    expect(first.source.compositeState).toBe("closed");

    const model = buildModel({ occurrences: [first, second] });
    const bom = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-composite")],
    }));
    expect(bom.status).toBe("valid");
    expect(bom.lines).toHaveLength(1);
    expect(bom.lines[0].partId).toBe("part-composite");
    expect(bom.lines[0].partKind).toBe("composite");
    expect(bom.lines[0].quantity).toBe(2);
    expect(bom.totalQuantity).toBe(2);
  });

  it("uses a derived part's own PartId and requires derived part metadata", () => {
    const fixture = makeFixture();
    const derived = fixture.part({
      partId: "part-derived",
      bodyIds: ["body-derived"],
      partKind: "derived",
      derivedFrom: { sourcePartId: "part-source", sourceRevision: "cs-parts-1" },
    });
    expect(derived.source.kind).toBe("derived");
    if (derived.source.kind !== "derived") throw new Error("expected derived");
    expect(derived.source.partId).toBe("part-derived");
    expect(derived.source.derivedFrom).toEqual({
      sourcePartId: "part-source",
      sourceRevision: "cs-parts-1",
    });

    const model = buildModel({ occurrences: [derived] });
    const derivedBom = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-derived")],
    }));
    expect(derivedBom.status).toBe("valid");
    expect(derivedBom.lines).toHaveLength(1);
    expect(derivedBom.lines[0].partId).toBe("part-derived");
    expect(derivedBom.lines[0].partKind).toBe("derived");
    expect(derivedBom.lines[0].derivedFrom).toEqual({
      sourcePartId: "part-source",
      sourceRevision: "cs-parts-1",
    });

    // Supplying only the source part's metadata must not substitute identity.
    const blocked = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-source")],
    }));
    expect(blocked.status).toBe("blocked");
    expect(blocked.lines).toEqual([]);
    expect(blocked.blockers.some(
      (blocker) => blocker.code === "missing-part-source" && blocker.partId === "part-derived",
    )).toBe(true);
  });

  it("blocks conflicting source pins or part kinds for one PartId", () => {
    const fixture = makeFixture();
    const first = fixture.part({ partId: "part-a" });
    const second = fixture.part({
      partId: "part-a",
      sourceScope: partScope("cs-parts-2"),
    });
    const conflictModel = buildModel({ occurrences: [first, second] });
    const conflictBom = unwrap(buildAssemblyBom({
      assembly: conflictModel,
      parts: [partSource("part-a")],
    }));
    expect(conflictBom.status).toBe("blocked");
    expect(conflictBom.blockers.some(
      (blocker) => blocker.code === "conflicting-source-revisions",
    )).toBe(true);

    const plain = fixture.part({ partId: "part-kind-conflict" });
    const composite = fixture.part({
      partId: "part-kind-conflict",
      bodyIds: ["body-k1", "body-k2"],
      partKind: "composite",
      compositeState: "open",
    });
    const kindModel = buildModel({ occurrences: [plain, composite] });
    const kindBom = unwrap(buildAssemblyBom({
      assembly: kindModel,
      parts: [partSource("part-kind-conflict")],
    }));
    expect(kindBom.status).toBe("blocked");
    expect(kindBom.blockers.some(
      (blocker) => blocker.code === "conflicting-part-kinds",
    )).toBe(true);
  });
});

// =============================================================================
// Config-aware BOM
// =============================================================================

describe("assembly BOM configuration", () => {
  it("keys the BOM by the verified effective config and uses config-resolved part data", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const smallModel = buildModel({
      occurrences: [occurrence],
      effectiveConfig: configuredEffectiveConfig("small"),
    });
    const largeModel = buildModel({
      occurrences: [occurrence],
      effectiveConfig: configuredEffectiveConfig("large"),
    });
    expect(smallModel.key).not.toBe(largeModel.key);

    const smallBom = unwrap(buildAssemblyBom({
      assembly: smallModel,
      parts: [partSource("part-a", { partNumber: "PN-SMALL" })],
    }));
    const largeBom = unwrap(buildAssemblyBom({
      assembly: largeModel,
      parts: [partSource("part-a", { partNumber: "PN-LARGE" })],
    }));
    expect(smallBom.status).toBe("valid");
    expect(largeBom.status).toBe("valid");
    expect(smallBom.lines[0].partNumber).toBe("PN-SMALL");
    expect(largeBom.lines[0].partNumber).toBe("PN-LARGE");
    expect(smallBom.resolvedConfigDigest).not.toBe(largeBom.resolvedConfigDigest);
    expect(smallBom.configDefinitionVersion).toBe("cfg-v1");
    expect(smallBom.key).not.toBe(largeBom.key);
  });

  it("rejects configured contexts without a definition or with a mismatched digest", () => {
    const configured = configuredEffectiveConfig("small");
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: {
          context: configured.context,
          resolvedConfigDigest: configured.resolvedConfigDigest,
        },
        occurrences: [occurrence],
      }),
      "assembly/config-definition-required",
    );

    const large = configuredEffectiveConfig("large");
    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: {
          context: large.context,
          resolvedConfigDigest: configured.resolvedConfigDigest,
          definition: CONFIG_DEFINITION,
        },
        occurrences: [occurrence],
      }),
      "assembly/config-digest-mismatch",
    );
  });
});

// =============================================================================
// Stale/invalid BOM blocking and consumer boundary
// =============================================================================

describe("assembly BOM blocking", () => {
  function validBom(): {
    readonly bom: ReturnType<typeof buildAssemblyBom>;
    readonly model: AssemblyDocumentReadModel;
  } {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [occurrence] });
    return {
      bom: buildAssemblyBom({ assembly: model, parts: [partSource("part-a")] }),
      model,
    };
  }

  it("blocks stale/invalid revisions with zero lines and rejects drawing/export consumption", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [occurrence] });

    const stale = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { sourceValidity: "stale" })],
    }));
    expect(stale.status).toBe("blocked");
    expect(stale.lines).toEqual([]);
    expect(stale.totalQuantity).toBe(0);
    expect(stale.blockers.some((blocker) => blocker.code === "stale-source")).toBe(true);
    expectFailure(consumeAssemblyBom(stale, "drawing"), "assembly/bom-not-consumable");
    expectFailure(consumeAssemblyBom(stale, "export"), "assembly/bom-not-consumable");
    expect(isAssemblyBomConsumable(stale)).toBe(false);

    const invalidRevision = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { revisionValid: false })],
    }));
    expect(invalidRevision.status).toBe("blocked");
    expect(invalidRevision.lines).toEqual([]);
    expect(invalidRevision.blockers.some(
      (blocker) => blocker.code === "invalid-revision",
    )).toBe(true);

    const lastHealthy = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { lastHealthy: true })],
    }));
    expect(lastHealthy.status).toBe("blocked");
    expect(lastHealthy.blockers.some(
      (blocker) => blocker.code === "last-healthy-source",
    )).toBe(true);

    const stalePin = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { scope: partScope("cs-parts-0") })],
    }));
    expect(stalePin.status).toBe("blocked");
    expect(stalePin.lines).toEqual([]);
    expect(stalePin.blockers.some(
      (blocker) => blocker.code === "source-revision-mismatch",
    )).toBe(true);
  });

  it("blocks missing minimum BOM fields", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [occurrence] });

    const noMaterial = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { omitMaterial: true })],
    }));
    expect(noMaterial.status).toBe("blocked");
    expect(noMaterial.lines).toEqual([]);
    expect(noMaterial.blockers.some(
      (blocker) => blocker.code === "missing-material",
    )).toBe(true);

    const noPartNumber = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a", { omitPartNumber: true })],
    }));
    expect(noPartNumber.status).toBe("blocked");
    expect(noPartNumber.lines).toEqual([]);
    expect(noPartNumber.blockers.some(
      (blocker) => blocker.code === "missing-part-number",
    )).toBe(true);
  });

  it("allows drawing/export consumption of a valid, key-verified BOM only", () => {
    const { bom } = validBom();
    const model = unwrap(bom);
    expect(model.status).toBe("valid");
    expect(isAssemblyBomConsumable(model)).toBe(true);

    const drawing = unwrap(consumeAssemblyBom(model, "drawing"));
    const exportConsumption = unwrap(consumeAssemblyBom(model, "export"));
    expect(drawing.lines).toEqual(exportConsumption.lines);
    expect(drawing.totalQuantity).toBe(1);

    const parsed = unwrap(parseAssemblyBomReadModel(model));
    expect(parsed.key).toBe(model.key);

    const tampered = {
      ...model,
      totalQuantity: model.totalQuantity + 1,
    };
    expectFailure(parseAssemblyBomReadModel(tampered), "assembly/bom-invalid-input");

    const blockedTampered = {
      ...model,
      status: "blocked",
      lines: model.lines,
      blockers: [{ code: "stale-source", message: "stale" }],
    };
    expectFailure(parseAssemblyBomReadModel(blockedTampered), "assembly/bom-invalid-input");
  });

  it("blocks duplicate part sources and missing part sources", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [occurrence] });

    const duplicate = unwrap(buildAssemblyBom({
      assembly: model,
      parts: [partSource("part-a"), partSource("part-a")],
    }));
    expect(duplicate.status).toBe("blocked");
    expect(duplicate.blockers.some(
      (blocker) => blocker.code === "duplicate-part-source",
    )).toBe(true);

    const missing = unwrap(buildAssemblyBom({ assembly: model, parts: [] }));
    expect(missing.status).toBe("blocked");
    expect(missing.lines).toEqual([]);
    expect(missing.blockers.some(
      (blocker) => blocker.code === "missing-part-source" && blocker.partId === "part-a",
    )).toBe(true);
  });
});

// =============================================================================
// Mates and relations refs
// =============================================================================

describe("assembly mate and relation refs", () => {
  function mateFixture(): {
    readonly model: AssemblyDocumentReadModel;
    readonly occurrenceA: AssemblyOccurrenceDefinition;
    readonly occurrenceB: AssemblyOccurrenceDefinition;
    readonly connectorA: MateConnectorRef;
    readonly connectorB: MateConnectorRef;
  } {
    const fixture = makeFixture();
    const occurrenceA = fixture.part({ partId: "part-a", bodyIds: ["body-a1"] });
    const occurrenceB = fixture.part({ partId: "part-b", bodyIds: ["body-b1"] });
    const connectorA = connectorRef("mc-a", "body-a1");
    const connectorB = connectorRef("mc-b", "body-b1");
    const model = buildModel({
      occurrences: [occurrenceA, occurrenceB],
      mates: [cylindricalMate({ occurrenceA, occurrenceB, connectorA, connectorB })],
      relations: [screwRelation()],
    });
    return { model, occurrenceA, occurrenceB, connectorA, connectorB };
  }

  it("carries mate/relation records plus occurrence-path refs", () => {
    const { model, occurrenceA, occurrenceB, connectorA, connectorB } = mateFixture();
    expect(model.mates).toHaveLength(1);
    expect(model.relations).toHaveLength(1);
    expect(model.mateRefs).toEqual([
      {
        mateId: "mate-cyl-1",
        type: "Cylindrical",
        suppressed: false,
        occurrencePaths: [occurrenceA.path, occurrenceB.path],
      },
    ]);
    expect(model.relationRefs).toEqual([
      {
        relationId: "rel-screw-1",
        kind: "screw",
        mateIds: ["mate-cyl-1"],
      },
    ]);

    const mate = model.mates[0];
    expect(mate.endpoints.a.occurrencePath).toEqual(occurrenceA.path);
    expect(mate.endpoints.b.occurrencePath).toEqual(occurrenceB.path);
    if (!("connector" in mate.endpoints.a)) throw new Error("expected connector endpoint");
    expect(mate.endpoints.a.connector.connectorId).toBe(connectorA.connectorId);
    expect(mate.endpoints.a.connector.outputRef.outputRevision).toBe(1);
    if (!("connector" in mate.endpoints.b)) throw new Error("expected connector endpoint");
    expect(mate.endpoints.b.connector.connectorId).toBe(connectorB.connectorId);
  });

  it("rejects mate refs to missing occurrences, foreign assembly scopes and foreign bodies", () => {
    const fixture = makeFixture();
    const occurrenceA = fixture.part({ partId: "part-a", bodyIds: ["body-a1"] });
    const occurrenceB = fixture.part({ partId: "part-b", bodyIds: ["body-b1"] });
    const connectorA = connectorRef("mc-a", "body-a1");
    const connectorB = connectorRef("mc-b", "body-b1");
    const validMate = cylindricalMate({ occurrenceA, occurrenceB, connectorA, connectorB });

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [occurrenceA, occurrenceB],
        mates: [{
          ...validMate,
          endpoints: {
            ...(validMate.endpoints as Record<string, unknown>),
            b: {
              occurrencePath: ["occ-missing"],
              connector: connectorB,
              expectedOutputRevision: 1,
            },
          },
        }],
      }),
      "assembly/invalid-mate",
    );

    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [occurrenceA, occurrenceB],
        mates: [cylindricalMate({
          assemblyId: "asm-other",
          occurrenceA,
          occurrenceB,
          connectorA,
          connectorB,
        })],
      }),
      "assembly/mate-scope-mismatch",
    );

    const foreignBody = connectorRef("mc-c", "body-other");
    expectFailure(
      buildAssemblyDocumentReadModel({
        assemblyId: "asm-1",
        scope: assemblyScope(),
        sourceRevision: "asm-rev-1",
        effectiveConfig: unconfiguredEffectiveConfig(),
        occurrences: [occurrenceA, occurrenceB],
        mates: [cylindricalMate({
          occurrenceA,
          occurrenceB,
          connectorA,
          connectorB: foreignBody,
        })],
      }),
      "assembly/invalid-mate",
    );
  });
});

// =============================================================================
// Determinism
// =============================================================================

describe("assembly read-model determinism", () => {
  it("produces identical read models and keys for permuted input order", () => {
    const fixture = makeFixture();
    const occurrenceA = fixture.part({ partId: "part-a", bodyIds: ["body-a1"] });
    const occurrenceB = fixture.part({ partId: "part-b", bodyIds: ["body-b1"] });
    const connectorA = connectorRef("mc-a", "body-a1");
    const connectorB = connectorRef("mc-b", "body-b1");
    const mate = cylindricalMate({ occurrenceA, occurrenceB, connectorA, connectorB });
    const relation = screwRelation();

    const forward = buildModel({
      occurrences: [occurrenceA, occurrenceB],
      mates: [mate],
      relations: [relation],
    });
    const reversed = buildModel({
      occurrences: [occurrenceB, occurrenceA],
      mates: [mate],
      relations: [relation],
    });
    expect(reversed.key).toBe(forward.key);
    expect(JSON.stringify(reversed)).toBe(JSON.stringify(forward));

    const bomForward = unwrap(buildAssemblyBom({
      assembly: forward,
      parts: [partSource("part-a"), partSource("part-b")],
    }));
    const bomReversed = unwrap(buildAssemblyBom({
      assembly: forward,
      parts: [partSource("part-b"), partSource("part-a")],
    }));
    expect(bomReversed.key).toBe(bomForward.key);
    expect(JSON.stringify(bomReversed)).toBe(JSON.stringify(bomForward));
    expect(bomForward.key.startsWith("assembly-bom:")).toBe(true);
    expect(forward.key.startsWith("assembly-read:")).toBe(true);
  });
});

// =============================================================================
// Type-level sanity for exported PartId usage
// =============================================================================

describe("assembly contract surface", () => {
  it("keeps the assembly document read model serializable", () => {
    const fixture = makeFixture();
    const occurrence = fixture.part({ partId: "part-a" });
    const model = buildModel({ occurrences: [occurrence] });
    const roundTrip = JSON.parse(JSON.stringify(model)) as AssemblyDocumentReadModel;
    expect(roundTrip.key).toBe(model.key);
    expect(roundTrip.occurrences[0].source.kind).toBe("part");
    expect((roundTrip.assemblyId as string).length).toBeGreaterThan(0);
    // A PartId is preserved through serialization (no numeric/handle identity).
    const partId: PartId = "part-a" as PartId;
    expect(partId).toBe("part-a");
  });
});
