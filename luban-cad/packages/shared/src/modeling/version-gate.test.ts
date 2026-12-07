/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the B-06b version / writer-compatibility gate.
 *
 * Pure unit tests only: no RPC, no backend, no persistence, no live stack.
 * These are contract tests for CC-1 decisions CH-CC1-01..04; they are not
 * product evidence and do not claim that any gate is wired into a service.
 */

import { describe, expect, it } from "vitest";

import {
  assertCanRead,
  assertCanWrite,
  assertDocumentWritable,
  assertUnknownKeysPreserved,
  captureUnknownKeys,
  checkCanRead,
  CONTRACT_VERSION_V1,
  CONTRACT_VERSION_V2,
  type ContractCapabilities,
  CURRENT_CONTRACT_VERSION,
  detectUnknownKeyStripping,
  type DocumentVersionEnvelope,
  isKnownContractVersion,
  isUnknownKeyPolicy,
  mergeUnknownKeys,
  negotiateCapabilities,
  planWrite,
  type ReaderCapabilities,
  requiresUnknownKeyPassthrough,
  restoreUnknownKeys,
  SUPPORTED_CONTRACT_VERSIONS,
  SUPPORTED_DEFINITION_VERSIONS,
  SUPPORTED_PARAMS_VERSIONS,
  UNKNOWN_KEY_POLICY_PASSTHROUGH,
  UNKNOWN_KEY_POLICY_REJECT,
  type UnknownKeyEntry,
  verifyUnknownKeyPreservation,
  VersionGateError,
  type VersionGateResult,
  type WorkspaceVersionEnvelope,
  type WritePlan,
  type WriterCapabilities,
} from "./version-gate.js";

// =============================================================================
// Helpers
// =============================================================================

function makeCapabilities(
  overrides: Partial<ContractCapabilities> = {},
): ContractCapabilities {
  return {
    interfaceVersion: "1.88.0",
    contractVersions: [CONTRACT_VERSION_V1, CONTRACT_VERSION_V2],
    paramsVersions: [CONTRACT_VERSION_V1, CONTRACT_VERSION_V2],
    definitionVersions: [CONTRACT_VERSION_V1, CONTRACT_VERSION_V2],
    unknownKeyPolicy: UNKNOWN_KEY_POLICY_PASSTHROUGH,
    namingV2: true,
    ...overrides,
  };
}

function expectOk<T>(result: VersionGateResult<T>): T {
  if (result.ok === false) {
    throw new Error(`expected success, got ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function expectFailure<T>(result: VersionGateResult<T>): VersionGateError {
  if (result.ok === true) {
    throw new Error("expected failure, got success");
  }
  return result.error;
}

function expectThrownGateError(run: () => unknown): VersionGateError {
  try {
    run();
  } catch (error) {
    if (error instanceof VersionGateError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected VersionGateError to be thrown");
}

const v1Document: DocumentVersionEnvelope = {
  contractVersion: CONTRACT_VERSION_V1,
  minWriterContractVersion: CONTRACT_VERSION_V1,
};

const v2Document: DocumentVersionEnvelope = {
  contractVersion: CONTRACT_VERSION_V2,
  minWriterContractVersion: CONTRACT_VERSION_V2,
  minReaderContractVersion: CONTRACT_VERSION_V2,
};

const newWriter: WriterCapabilities = makeCapabilities();
const newReader: ReaderCapabilities = makeCapabilities();

const oldWriter: WriterCapabilities = makeCapabilities({
  interfaceVersion: "1.87.0",
  contractVersions: [CONTRACT_VERSION_V1],
  paramsVersions: [CONTRACT_VERSION_V1],
  definitionVersions: [CONTRACT_VERSION_V1],
  namingV2: false,
});

const oldReader: ReaderCapabilities = makeCapabilities({
  interfaceVersion: "1.87.0",
  contractVersions: [CONTRACT_VERSION_V1],
  paramsVersions: [CONTRACT_VERSION_V1],
  definitionVersions: [CONTRACT_VERSION_V1],
  namingV2: false,
});

// =============================================================================
// Constants
// =============================================================================

describe("contract version constants", () => {
  it("exposes v1/v2 as the only known generations", () => {
    expect(CONTRACT_VERSION_V1).toBe(1);
    expect(CONTRACT_VERSION_V2).toBe(2);
    expect(CURRENT_CONTRACT_VERSION).toBe(CONTRACT_VERSION_V2);
    expect(SUPPORTED_CONTRACT_VERSIONS).toEqual([1, 2]);
    expect(SUPPORTED_PARAMS_VERSIONS).toEqual([1, 2]);
    expect(SUPPORTED_DEFINITION_VERSIONS).toEqual([1, 2]);
    expect(isKnownContractVersion(1)).toBe(true);
    expect(isKnownContractVersion(2)).toBe(true);
    expect(isKnownContractVersion(3)).toBe(false);
    expect(isKnownContractVersion(0)).toBe(false);
    expect(isKnownContractVersion("2")).toBe(false);
  });

  it("treats passthrough as the explicit preserve mode", () => {
    expect(UNKNOWN_KEY_POLICY_REJECT).toBe("reject");
    expect(UNKNOWN_KEY_POLICY_PASSTHROUGH).toBe("passthrough");
    expect(isUnknownKeyPolicy("passthrough")).toBe(true);
    expect(isUnknownKeyPolicy("strip")).toBe(false);
    expect(requiresUnknownKeyPassthrough(1)).toBe(false);
    expect(requiresUnknownKeyPassthrough(2)).toBe(true);
  });
});

// =============================================================================
// Envelope validation
// =============================================================================

describe("version envelope validation", () => {
  it("rejects malformed envelopes", () => {
    for (const document of [
      { contractVersion: 0, minWriterContractVersion: 1 },
      { contractVersion: 1.5, minWriterContractVersion: 1 },
      { contractVersion: 1, minWriterContractVersion: 0 },
      { contractVersion: 1, minWriterContractVersion: 1, minReaderContractVersion: -1 },
    ]) {
      const error = expectFailure(
        planWrite({
          document,
          writer: newWriter,
        }),
      );
      expect(error.code).toBe("invalid-envelope");
    }
  });

  it("fails closed for unknown higher document versions", () => {
    const error = expectFailure(
      planWrite({
        document: { contractVersion: 3, minWriterContractVersion: 3 },
        writer: newWriter,
      }),
    );
    expect(error.code).toBe("unsupported-version");
    expect(error.detail?.version).toBe(3);

    const readError = expectFailure(
      checkCanRead({
        document: { contractVersion: 3, minWriterContractVersion: 3 },
        reader: newReader,
      }),
    );
    expect(readError.code).toBe("unsupported-version");
  });

  it("fails closed for unknown higher per-object versions", () => {
    const params = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", paramsVersion: 3 }],
        writer: newWriter,
      }),
    );
    expect(params.code).toBe("unsupported-version");
    expect(params.detail?.field).toBe("targets[0].paramsVersion");

    const definition = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "sketch", definitionVersion: 3 }],
        writer: newWriter,
      }),
    );
    expect(definition.code).toBe("unsupported-version");
  });

  it("does not extend ObjectVersionEnvelope to variable rows (P-4-O1 fail-closed)", () => {
    const rejected = expectFailure(
      planWrite({
        document: v1Document,
        // P-4-O1 未批准：variableRow 不是 feature/sketch 对象种类。
        targets: [{ objectKind: "variableRow", paramsVersion: 2 } as never],
        writer: newWriter,
      }),
    );
    expect(rejected.code).toBe("invalid-envelope");
    expect(rejected.detail?.field).toBe("targets[0].objectKind");
  });
});

// =============================================================================
// Write gate: mixed versions
// =============================================================================

describe("mixed-version write gate", () => {
  it("lets a new writer write a v1 document without upgrading", () => {
    const plan = expectOk(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", objectId: "f1", paramsVersion: 1 }],
        writer: newWriter,
      }),
    );

    expect(plan.requiredContractVersion).toBe(CONTRACT_VERSION_V1);
    expect(plan.writesV2).toBe(false);
    expect(plan.upgradeRequired).toBe(false);
    expect(plan.nextDocument).toMatchObject({
      contractVersion: CONTRACT_VERSION_V1,
      minWriterContractVersion: CONTRACT_VERSION_V1,
    });
  });

  it("upgrades a v1 document on the first v2 write", () => {
    const plan = expectOk(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", objectId: "f1", paramsVersion: 2 }],
        writer: newWriter,
      }),
    );

    expect(plan.requiredContractVersion).toBe(CONTRACT_VERSION_V2);
    expect(plan.requiredParamsVersion).toBe(CONTRACT_VERSION_V2);
    expect(plan.writesV2).toBe(true);
    expect(plan.upgradeRequired).toBe(true);
    expect(plan.nextDocument).toMatchObject({
      contractVersion: CONTRACT_VERSION_V2,
      minWriterContractVersion: CONTRACT_VERSION_V2,
    });
  });

  it("takes the maximum params version across feature and sketch targets", () => {
    const plan = expectOk(
      planWrite({
        document: v1Document,
        targets: [
          { objectKind: "feature", objectId: "f1", paramsVersion: 2 },
          { objectKind: "sketch", objectId: "s1", paramsVersion: 1 },
        ],
        writer: newWriter,
      }),
    );

    expect(plan.requiredContractVersion).toBe(CONTRACT_VERSION_V2);
    expect(plan.requiredParamsVersion).toBe(CONTRACT_VERSION_V2);
    expect(plan.nextDocument.contractVersion).toBe(CONTRACT_VERSION_V2);
  });

  it("refuses an old writer for an individual v2 sketch target", () => {
    const error = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "sketch", objectId: "s1", paramsVersion: 2 }],
        writer: oldWriter,
      }),
    );
    expect(error.code).toBe("writer-too-old");
    expect(error.detail?.requiredContractVersion).toBe(CONTRACT_VERSION_V2);
  });

  it("never lets an old writer write a v2 document", () => {
    const error = expectFailure(
      planWrite({ document: v2Document, writer: oldWriter }),
    );
    expect(error.code).toBe("writer-too-old");
    expect(error.detail?.requiredContractVersion).toBe(2);
    expect(error.detail?.writerMaxContractVersion).toBe(1);
  });

  it("refuses an old writer even when minWriter is inconsistent", () => {
    const error = expectFailure(
      planWrite({
        document: {
          contractVersion: CONTRACT_VERSION_V2,
          minWriterContractVersion: CONTRACT_VERSION_V1,
        },
        writer: oldWriter,
      }),
    );
    expect(error.code).toBe("writer-too-old");
  });

  it("upgrades a workspace envelope in the same plan", () => {
    const workspace: WorkspaceVersionEnvelope = {
      workspaceId: "ws-1",
      contractVersion: CONTRACT_VERSION_V1,
      minWriterContractVersion: CONTRACT_VERSION_V1,
    };
    const plan = expectOk(
      planWrite({
        document: v1Document,
        workspace,
        targets: [{ objectKind: "sketch", paramsVersion: 2 }],
        writer: newWriter,
      }),
    );

    expect(plan.upgradeRequired).toBe(true);
    expect(plan.nextWorkspace).toMatchObject({
      workspaceId: "ws-1",
      contractVersion: CONTRACT_VERSION_V2,
      minWriterContractVersion: CONTRACT_VERSION_V2,
    });
  });

  it("refuses a v2 write when the writer cannot preserve unknown keys", () => {
    const strippingWriter: WriterCapabilities = makeCapabilities({
      unknownKeyPolicy: UNKNOWN_KEY_POLICY_REJECT,
    });
    const error = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", paramsVersion: 2 }],
        writer: strippingWriter,
      }),
    );
    expect(error.code).toBe("capability-missing");
    expect(error.detail?.capability).toBe("unknownKeyPassthrough");
  });

  it("refuses v2 params/definition targets the writer does not support", () => {
    const noParamsV2: WriterCapabilities = makeCapabilities({
      paramsVersions: [CONTRACT_VERSION_V1],
    });
    const paramsError = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", paramsVersion: 2 }],
        writer: noParamsV2,
      }),
    );
    expect(paramsError.code).toBe("capability-missing");
    expect(paramsError.detail?.capability).toBe("paramsV2");

    const noDefinitionV2: WriterCapabilities = makeCapabilities({
      definitionVersions: [CONTRACT_VERSION_V1],
    });
    const definitionError = expectFailure(
      planWrite({
        document: v1Document,
        targets: [{ objectKind: "feature", definitionVersion: 2 }],
        writer: noDefinitionV2,
      }),
    );
    expect(definitionError.code).toBe("capability-missing");
    expect(definitionError.detail?.capability).toBe("definitionV2");
  });

  it("is idempotent and does not mutate the document envelope", () => {
    const document: DocumentVersionEnvelope = {
      documentToken: "doc-token-1",
      contractVersion: CONTRACT_VERSION_V1,
      minWriterContractVersion: CONTRACT_VERSION_V1,
    };
    const before = JSON.stringify(document);
    const input = {
      document,
      targets: [{ objectKind: "feature" as const, paramsVersion: 2 }],
      writer: newWriter,
    };

    const first: WritePlan = expectOk(planWrite(input));
    const second: WritePlan = expectOk(planWrite(input));

    expect(first).toEqual(second);
    expect(first.nextDocument.documentToken).toBe("doc-token-1");
    expect(JSON.stringify(document)).toBe(before);
  });

  it("throws structured errors from the assert variants", () => {
    const writeError = expectThrownGateError(() =>
      assertCanWrite({ document: v2Document, writer: oldWriter }),
    );
    expect(writeError).toBeInstanceOf(VersionGateError);
    expect(writeError.code).toBe("writer-too-old");

    const documentError = expectThrownGateError(() =>
      assertDocumentWritable({ document: v2Document, writer: oldWriter }),
    );
    expect(documentError.code).toBe("writer-too-old");

    const plan = assertDocumentWritable({
      document: v1Document,
      writer: newWriter,
    });
    expect(plan.writesV2).toBe(false);
  });
});

// =============================================================================
// Read gate
// =============================================================================

describe("read gate", () => {
  it("lets a new reader read an old document read-only", () => {
    const decision = expectOk(
      checkCanRead({ document: v1Document, reader: newReader }),
    );
    expect(decision.readOnly).toBe(true);
    expect(decision.requiredContractVersion).toBe(CONTRACT_VERSION_V1);
    expect(decision.unknownKeyPolicy).toBe(UNKNOWN_KEY_POLICY_PASSTHROUGH);
  });

  it("rejects an old reader for a v2 document", () => {
    const error = expectFailure(
      checkCanRead({ document: v2Document, reader: oldReader }),
    );
    expect(error.code).toBe("reader-too-old");
    expect(error.detail?.requiredContractVersion).toBe(2);
    expect(error.detail?.readerMaxContractVersion).toBe(1);
  });

  it("honors an explicit lower reader floor for read-only access", () => {
    const decision = expectOk(
      checkCanRead({
        document: {
          contractVersion: CONTRACT_VERSION_V2,
          minWriterContractVersion: CONTRACT_VERSION_V2,
          minReaderContractVersion: CONTRACT_VERSION_V1,
        },
        reader: oldReader,
      }),
    );
    expect(decision.readOnly).toBe(true);
    expect(decision.requiredContractVersion).toBe(CONTRACT_VERSION_V1);
  });

  it("fails closed for an unknown higher document version", () => {
    const error = expectFailure(
      checkCanRead({
        document: { contractVersion: 3, minWriterContractVersion: 3 },
        reader: newReader,
      }),
    );
    expect(error.code).toBe("unsupported-version");

    const thrown = expectThrownGateError(() =>
      assertCanRead({
        document: { contractVersion: 3, minWriterContractVersion: 3 },
        reader: newReader,
      }),
    );
    expect(thrown.code).toBe("unsupported-version");
  });

  it("is idempotent and never mutates or upgrades inputs", () => {
    const document = Object.freeze({
      documentToken: "doc-token-1",
      contractVersion: CONTRACT_VERSION_V2,
      minWriterContractVersion: CONTRACT_VERSION_V2,
      minReaderContractVersion: CONTRACT_VERSION_V2,
    });
    const reader = Object.freeze(makeCapabilities());
    const before = JSON.stringify({ document, reader });

    const first = expectOk(checkCanRead({ document, reader }));
    const second = expectOk(checkCanRead({ document, reader }));
    const asserted = assertCanRead({ document, reader });

    expect(first).toEqual(second);
    expect(asserted).toEqual(first);
    expect(first.readOnly).toBe(true);
    expect(JSON.stringify({ document, reader })).toBe(before);
    expect(document.contractVersion).toBe(CONTRACT_VERSION_V2);
    expect(document.minWriterContractVersion).toBe(CONTRACT_VERSION_V2);
  });
});

// =============================================================================
// Capability handshake
// =============================================================================

describe("capability handshake", () => {
  it("negotiates the maximum common known versions", () => {
    const negotiated = expectOk(
      negotiateCapabilities(
        makeCapabilities(),
        makeCapabilities({ interfaceVersion: "1.88.1" }),
      ),
    );
    expect(negotiated).toMatchObject({
      contractVersion: CONTRACT_VERSION_V2,
      paramsVersion: CONTRACT_VERSION_V2,
      definitionVersion: CONTRACT_VERSION_V2,
      unknownKeyPolicy: UNKNOWN_KEY_POLICY_PASSTHROUGH,
      namingV2: true,
      clientInterfaceVersion: "1.88.0",
      serverInterfaceVersion: "1.88.1",
    });
  });

  it("negotiates down to v1 when one side is old", () => {
    const negotiated = expectOk(
      negotiateCapabilities(
        makeCapabilities(),
        makeCapabilities({
          contractVersions: [CONTRACT_VERSION_V1],
          paramsVersions: [CONTRACT_VERSION_V1],
          definitionVersions: [CONTRACT_VERSION_V1],
        }),
      ),
    );
    expect(negotiated.contractVersion).toBe(CONTRACT_VERSION_V1);
    expect(negotiated.paramsVersion).toBe(CONTRACT_VERSION_V1);
    expect(negotiated.definitionVersion).toBe(CONTRACT_VERSION_V1);
  });

  it("ignores advertised future versions and intersects known versions", () => {
    const negotiated = expectOk(
      negotiateCapabilities(
        makeCapabilities({ contractVersions: [1, 2, 3] }),
        makeCapabilities(),
      ),
    );
    expect(negotiated.contractVersion).toBe(CONTRACT_VERSION_V2);
  });

  it("reports a mismatch when there is no common contract version", () => {
    const error = expectFailure(
      negotiateCapabilities(
        makeCapabilities({ contractVersions: [CONTRACT_VERSION_V1] }),
        makeCapabilities({ contractVersions: [CONTRACT_VERSION_V2] }),
      ),
    );
    expect(error.code).toBe("handshake-mismatch");
    expect(error.detail?.reason).toBe("no-common-contract-version");
  });

  it("enforces the interface floor", () => {
    const error = expectFailure(
      negotiateCapabilities(
        makeCapabilities({ interfaceVersion: "1.87.0" }),
        makeCapabilities({ interfaceVersion: "1.88.0" }),
        { requiredInterfaceVersion: "1.88.0" },
      ),
    );
    expect(error.code).toBe("handshake-mismatch");
    expect(error.detail?.reason).toBe("interface-version-floor");
  });

  it("enforces the required contract-version floor", () => {
    const error = expectFailure(
      negotiateCapabilities(
        makeCapabilities(),
        makeCapabilities({
          contractVersions: [CONTRACT_VERSION_V1],
          paramsVersions: [CONTRACT_VERSION_V1],
          definitionVersions: [CONTRACT_VERSION_V1],
        }),
        { requiredContractVersion: CONTRACT_VERSION_V2 },
      ),
    );
    expect(error.code).toBe("handshake-mismatch");
    expect(error.detail?.reason).toBe("contract-version-floor");
    expect(error.detail?.negotiatedContractVersion).toBe(CONTRACT_VERSION_V1);
  });

  it("refuses a peer that would strip unknown keys", () => {
    const error = expectFailure(
      negotiateCapabilities(
        makeCapabilities(),
        makeCapabilities({ unknownKeyPolicy: UNKNOWN_KEY_POLICY_REJECT }),
        { requireUnknownKeyPassthrough: true },
      ),
    );
    expect(error.code).toBe("handshake-mismatch");
    expect(error.detail?.reason).toBe("unknown-key-passthrough");
  });

  it("rejects malformed capabilities", () => {
    for (const capabilities of [
      makeCapabilities({ interfaceVersion: "dev" }),
      makeCapabilities({ contractVersions: [] }),
      makeCapabilities({ paramsVersions: [0] }),
      makeCapabilities({ unknownKeyPolicy: "strip" as never }),
      makeCapabilities({ namingV2: "yes" as never }),
    ]) {
      const error = expectFailure(
        negotiateCapabilities(capabilities, makeCapabilities()),
      );
      expect(error.code).toBe("invalid-capabilities");
    }
  });
});

// =============================================================================
// Unknown-key passthrough
// =============================================================================

describe("unknown-key passthrough", () => {
  const envelopes = [
    {
      name: "params envelope",
      raw: {
        kind: "paramsEnvelope",
        paramsVersion: CONTRACT_VERSION_V2,
        futureEnvelopeField: { nested: ["a", 1, true] },
      },
      knownKeys: ["kind", "paramsVersion"],
    },
    {
      name: "feature params",
      raw: {
        type: "extrude",
        depth: 20,
        futureFeatureFlag: true,
      },
      knownKeys: ["type", "depth"],
    },
    {
      name: "sketch params",
      raw: {
        entities: [],
        constraints: [],
        futureSolverHint: { generator: "future", strength: 0.5 },
      },
      knownKeys: ["entities", "constraints"],
    },
  ];

  for (const { name, raw, knownKeys } of envelopes) {
    it(`round-trips unknown keys in the ${name}`, () => {
      const capture = expectOk(
        captureUnknownKeys(raw, knownKeys, UNKNOWN_KEY_POLICY_PASSTHROUGH),
      );
      expect(Object.keys(capture.known)).toEqual(knownKeys);
      expect(capture.unknown).toHaveLength(1);

      const merged = expectOk(
        mergeUnknownKeys(capture.known, capture.unknown, capture.policy),
      );
      expect(merged).toEqual(raw);

      const inspection = expectOk(
        verifyUnknownKeyPreservation(capture.unknown, merged),
      );
      expect(inspection.preserved).toBe(true);
      expect(expectOk(detectUnknownKeyStripping(capture.unknown, merged))).toEqual([]);

      const restored = expectOk(restoreUnknownKeys(capture.known, capture));
      expect(restored).toEqual(raw);
    });
  }

  it("rejects unknown keys under the reject policy", () => {
    const error = expectFailure(
      captureUnknownKeys(
        { kind: "featureParams", futureFlag: true },
        ["kind"],
        UNKNOWN_KEY_POLICY_REJECT,
      ),
    );
    expect(error.code).toBe("unknown-key-rejected");
    expect(error.detail?.keys).toEqual(["futureFlag"]);
  });

  it("refuses to overwrite a known key with an unknown entry", () => {
    const collision = expectFailure(
      mergeUnknownKeys(
        { futureFlag: "known-value" },
        [{ key: "futureFlag", value: true }],
        UNKNOWN_KEY_POLICY_PASSTHROUGH,
      ),
    );
    expect(collision.code).toBe("unknown-key-conflict");
    expect(collision.detail?.reason).toBe("known-key-collision");

    const duplicate = expectFailure(
      mergeUnknownKeys(
        {},
        [
          { key: "futureFlag", value: true },
          { key: "futureFlag", value: false },
        ],
        UNKNOWN_KEY_POLICY_PASSTHROUGH,
      ),
    );
    expect(duplicate.code).toBe("unknown-key-conflict");
    expect(duplicate.detail?.reason).toBe("duplicate-entry");
  });

  it("detects stripped and mutated unknown keys", () => {
    const capture = expectOk(
      captureUnknownKeys(
        { kind: "featureParams", paramsVersion: 2, futureFlag: true },
        ["kind", "paramsVersion"],
        UNKNOWN_KEY_POLICY_PASSTHROUGH,
      ),
    );
    const roundTripped = { kind: "featureParams", paramsVersion: 2 };

    const stripped = expectFailure(
      verifyUnknownKeyPreservation(capture.unknown, roundTripped),
    );
    expect(stripped.code).toBe("unknown-key-stripped");
    expect(stripped.detail?.missing).toEqual(["futureFlag"]);

    expect(
      expectOk(detectUnknownKeyStripping(capture.unknown, roundTripped)),
    ).toEqual([{ key: "futureFlag", value: true }]);

    const mutated = expectFailure(
      verifyUnknownKeyPreservation(capture.unknown, {
        ...roundTripped,
        futureFlag: false,
      }),
    );
    expect(mutated.code).toBe("unknown-key-mutated");
    expect(mutated.detail?.changed).toEqual(["futureFlag"]);
  });

  it("throws on stripping via the assert helper", () => {
    const captured: UnknownKeyEntry[] = [{ key: "futureFlag", value: true }];
    const error = expectThrownGateError(() =>
      assertUnknownKeysPreserved(captured, { kind: "featureParams" }),
    );
    expect(error).toBeInstanceOf(VersionGateError);
    expect(error.code).toBe("unknown-key-stripped");
  });

  it("fails closed on invalid capture/merge inputs", () => {
    expect(
      expectFailure(captureUnknownKeys(null, ["kind"], UNKNOWN_KEY_POLICY_PASSTHROUGH))
        .code,
    ).toBe("invalid-payload");
    expect(
      expectFailure(
        mergeUnknownKeys({}, [{ key: "", value: 1 }], UNKNOWN_KEY_POLICY_PASSTHROUGH),
      ).code,
    ).toBe("invalid-payload");
    expect(
      expectFailure(
        verifyUnknownKeyPreservation([{ key: "futureFlag", value: true }], null),
      ).code,
    ).toBe("invalid-payload");
  });
});
