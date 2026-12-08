/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AI Agent tool / recipe registry contract (B-06i, additive).
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic contract vocabulary plus reference
 * validation helpers for agent-facing tool registration, actor binding,
 * tool-call receipts and agent recipe authoring. It contains **no** runtime
 * agent, RPC, MCP server, backend service, UI, IPC host, transaction manager,
 * briefcase or kernel bridge. Nothing here executes a tool, opens an iModel,
 * allocates identity, writes a changeset or calls a solver/kernel. A decision
 * of `"allowed"` means only that a future single modeling pipeline may accept
 * the plan; the caller supplies real commit evidence when the pipeline exists.
 *
 * # Single modeling API (P0-05)
 *
 * Agent tools must reuse an existing registered `toolId`. Registration accepts
 * only the explicit allowlist below (the viewer `ensureEditTools` registry plus
 * the product `Sketch.*` tool family) and validates the write path against the
 * two standard pipelines: FeatureOp for parametric writes and
 * `EditTools.startCommand` + standard IPC for direct/sketch edits. Legacy
 * `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand`, script
 * engines, MCP-private model APIs and any new tool family fail closed with
 * `agent/second-modeling-api`. A descriptor cannot invent a second pipeline.
 *
 * # Actor binding (security.ts)
 *
 * Agent calls consume the server-derived `AuthenticatedSession` and
 * `deriveActor` from the security contract. This module adds only the agent
 * policy overlay: an agent principal is required, `onBehalfOf` must be explicit
 * (the real user), a service principal is always rejected, and the agent grant
 * must contain the tool action and be unexpired at caller-supplied logical
 * time. A client-claimed actor never appears in a receipt.
 *
 * # HITL
 *
 * A descriptor must set `requiresHitl` exactly when it is destructive or
 * irreversible. Preview is zero-write. Commit of a destructive/irreversible call
 * requires a server-side `HitlConfirmationRecord` that is approved, unused,
 * unexpired and bound to the same opId, plan digest, actor, session and
 * destructive/irreversible flags. This module never issues confirmation
 * tokens; it validates the security module's record.
 *
 * # Receipts and batches
 *
 * Receipts record actor attribution (`userId`, `actorKind`, `actorService`,
 * `onBehalfOf`, `sessionId`), the idempotency `opId`, payload/plan digests and
 * an explicit status. `rejected` and `no-op` are distinct non-fake outcomes.
 * A committed receipt requires real journal/audit sequences and at least one
 * write; `ok:true` cannot mask a rejection, a failure, a zero-write commit or a
 * failed batch item. Batches report every item; partial success is never
 * promoted to whole-batch success.
 *
 * # Agent recipe authoring
 *
 * Agent-authored recipes reuse the declarative recipe contract (ADR-MAP-07
 * §2.5): plain data, typed `RecipeValue`, exact `(opType, opVersion)` registry
 * pins and a canonical recipe hash. This module adds the agent admission
 * overlay: origin must be `agent` (author kind agent/ai), the explicit version
 * pin must match, every step must name a registered op, and the structural
 * sandbox profile must be exactly the frozen no-code/no-IO profile. Trusted
 * (`verified`, signed) recipes may compile; untrusted recipes are draft-only
 * and can never be compiled or installed; revoked recipes are always rejected.
 * Recipe v1 has no nested-recipe step form, so "compose registered recipes"
 * is limited to recipe-derived `OpDefinition` entries in the supplied registry;
 * this limitation is explicit rather than claimed away.
 *
 * # Determinism
 *
 * No clock, randomness, locale, network, Node-only API or dependency. `now` is
 * caller-supplied logical milliseconds. Receipts and diagnostics are derived
 * only from their inputs; no server state is stored here.
 */

import {
  type ActorIdentity,
  type AgentGrant,
  type AuthenticatedSession,
  computePlanDigest,
  deriveActor,
  type HitlConfirmationRecord,
  requiredCapabilityForAction,
  requiresHitl,
  type SecurityActorKind,
  type SecurityCapability,
} from "./security.js";
import {
  type DefinitionOrigin,
  type OpDefinition,
  opRegistryKey,
  parseOpRegistry,
  type TrustLevel,
  type VersionedStrictSchemaRef,
} from "./feature.js";
import {
  type CompiledRecipePlan,
  compileRecipe,
  computeOpContractHash,
  parseRecipeDefinition,
  type RecipeAuthorOrigin,
  RecipeContractError,
  type RecipeDefinition,
} from "./recipe.js";
import {
  diagnostic,
  type QueryDiagnostic,
} from "./query.js";

// =============================================================================
// Contract version and error contract
// =============================================================================

/** Additive agent contract version; does not bump the RPC contract version. */
export const AGENT_CONTRACT_VERSION = "map-agent-registry/1" as const;

/** Locale-neutral agent contract error codes. Consumers branch on `code`. */
export type AgentContractErrorCode =
  | "agent/unknown-key"
  | "agent/invalid-descriptor"
  | "agent/invalid-registry"
  | "agent/unknown-tool"
  | "agent/second-modeling-api"
  | "agent/duplicate-tool"
  | "agent/invalid-request"
  | "agent/unauthenticated"
  | "agent/invalid-session"
  | "agent/service-principal-forbidden"
  | "agent/agent-principal-required"
  | "agent/on-behalf-of-required"
  | "agent/agent-grant-missing"
  | "agent/agent-grant-denied"
  | "agent/agent-grant-expired"
  | "agent/capability-mismatch"
  | "agent/hitl-required"
  | "agent/hitl-unapproved"
  | "agent/hitl-used"
  | "agent/hitl-expired"
  | "agent/hitl-mismatch"
  | "agent/idempotency-conflict"
  | "agent/invalid-receipt"
  | "agent/fake-success"
  | "agent/invalid-batch"
  | "agent/batch-partial"
  | "agent/batch-failed"
  | "agent/no-op"
  | "agent/recipe-invalid"
  | "agent/recipe-origin-mismatch"
  | "agent/recipe-untrusted"
  | "agent/recipe-revoked"
  | "agent/recipe-version-pin-mismatch"
  | "agent/recipe-unknown-op"
  | "agent/recipe-unknown"
  | "agent/recipe-sandbox";

/** Structured, locale-neutral agent contract failure. */
export class AgentContractError extends Error {
  public constructor(
    public readonly code: AgentContractErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "AgentContractError";
  }
}

function fail(
  code: AgentContractErrorCode,
  path: string,
  message?: string,
  details?: Readonly<Record<string, unknown>>,
): never {
  throw new AgentContractError(code, path, message, details);
}

function failureDiagnostic(
  code: AgentContractErrorCode,
  path: string,
  message?: string,
  details?: Readonly<Record<string, unknown>>,
): QueryDiagnostic {
  return diagnostic(code, message ?? code, path, details);
}

// =============================================================================
// Registered tool allowlist (existing toolIds only)
// =============================================================================

/**
 * Tool families derived from the real registration points. The family is not
 * an agent-authored choice: it is derived from the registered toolId.
 */
export const AGENT_TOOL_FAMILIES = Object.freeze([
  "editor",
  "sketch",
  "view",
  "measure",
  "clip",
  "decoration",
] as const);

export type AgentToolFamily = (typeof AGENT_TOOL_FAMILIES)[number];

/**
 * Exact allowlist of currently registered tool IDs.
 *
 * - `editor`: tools registered by `packages/viewer/src/tools/register-edit-tools.ts`
 *   (editor-frontend edit tools and core-frontend primitives).
 * - `sketch`: product `Sketch.*` family plus the two legacy camelCase polygon
 *   IDs registered by `SketchCreateTool` in `apps/web`.
 * - `view`/`measure`/`clip`/`decoration`: non-modeling registered tools.
 *
 * Unknown IDs, including a new tool family, are rejected rather than treated
 * as an extension point. Adding a tool to this allowlist is a deliberate
 * shared-contract change, not something an agent can do at registration time.
 */
/* eslint-disable @typescript-eslint/naming-convention -- keys are external registered toolIds */
const TOOL_FAMILY_BY_ID: Readonly<Record<string, AgentToolFamily>> = Object.freeze({
  // editor-frontend / core-frontend edit tools
  CreateSphere: "editor",
  CreateCylinder: "editor",
  CreateBox: "editor",
  CreateCone: "editor",
  CreateTorus: "editor",
  MoveElements: "editor",
  RotateElements: "editor",
  CopyElements: "editor",
  DeleteElements: "editor",
  RoundEdges: "editor",
  ChamferEdges: "editor",
  HollowFaces: "editor",
  MirrorElements: "editor",
  LinearPattern: "editor",
  CircularPattern: "editor",
  OffsetFaces: "editor",
  SweepFaces: "editor",
  UniteSolids: "editor",
  SubtractSolids: "editor",
  IntersectSolids: "editor",

  // product Sketch.* tools (apps/web registerSketchTools + related)
  "Sketch.Line": "sketch",
  "Sketch.Midline": "sketch",
  "Sketch.Rectangle": "sketch",
  "Sketch.CenterRectangle": "sketch",
  "Sketch.AlignedRectangle": "sketch",
  "Sketch.CenterCircle": "sketch",
  "Sketch.PerimeterCircle": "sketch",
  sketchInscribedPolygon: "sketch",
  sketchCircumscribedPolygon: "sketch",
  "Sketch.CenterArc": "sketch",
  "Sketch.Arc3Point": "sketch",
  "Sketch.Spline": "sketch",
  "Sketch.Bezier": "sketch",
  "Sketch.Chamfer": "sketch",
  "Sketch.Fillet": "sketch",
  "Sketch.Dimension": "sketch",
  "Sketch.Dimension.Distance": "sketch",
  "Sketch.Dimension.Radius": "sketch",
  "Sketch.Dimension.Length": "sketch",
  "Sketch.Extend": "sketch",
  "Sketch.Point": "sketch",
  "Sketch.Trim": "sketch",
  "Sketch.Offset": "sketch",
  "Sketch.TangentArc": "sketch",
  "Sketch.Split": "sketch",
  "Sketch.Mirror": "sketch",
  "Sketch.Slot": "sketch",
  "Sketch.Constraint.Coincident": "sketch",
  "Sketch.Constraint.Horizontal": "sketch",
  "Sketch.Constraint.Vertical": "sketch",
  "Sketch.Constraint.Parallel": "sketch",
  "Sketch.Constraint.Perpendicular": "sketch",
  "Sketch.Constraint.Equal": "sketch",
  "Sketch.Constraint.Midpoint": "sketch",
  "Sketch.Constraint.Tangent": "sketch",
  "Sketch.Constraint.Concentric": "sketch",
  "Sketch.Constraint.Symmetric": "sketch",
  "Sketch.Constraint.Fixed": "sketch",
  "Sketch.Constraint.Pierce": "sketch",

  // viewport
  RotateView: "view",
  PanView: "view",
  FitView: "view",
  ZoomView: "view",
  WindowArea: "view",
  ViewUndo: "view",
  ViewRedo: "view",

  // measurement
  MeasureDistance: "measure",
  MeasureLocation: "measure",
  MeasureAreaByPoints: "measure",
  MeasureLength: "measure",
  MeasureArea: "measure",
  MeasureVolume: "measure",

  // view clipping
  ViewClipClear: "clip",
  ViewClipByPlane: "clip",
  ViewClipByShape: "clip",
  ViewClipByRange: "clip",
  ViewClipByElement: "clip",

  // decoration
  ToggleProjectExtents: "decoration",
});

/** Sorted exact allowlist of registered agent-callable tool IDs. */
export const AGENT_REGISTERED_TOOL_IDS: readonly string[] = Object.freeze(
  Object.keys(TOOL_FAMILY_BY_ID).sort(),
);

/**
 * Prefixes that denote a forbidden second modeling API / tool family. These
 * fail with `agent/second-modeling-api` instead of the generic unknown-tool
 * code so the architectural violation is explicit.
 */
const FORBIDDEN_TOOL_ID_PREFIXES: readonly string[] = Object.freeze([
  "LubanRpcInterface",
  "LubanRpc.",
  "Agent.",
  "AI.",
  "MCP.",
  "Modeling.",
  "Custom.",
  "Script.",
  "Service.",
  "Kernel.",
  "Native.",
]);

/** Legacy edit-channel method names that must never come back as tools. */
const FORBIDDEN_TOOL_IDS: readonly string[] = Object.freeze([
  "LubanRpcInterface.startEditCommand",
  "LubanRpcInterface.callEditMethod",
  "LubanRpcInterface.finishEditCommand",
]);

/** True when `toolId` is one of the existing registered tool IDs. */
export function isRegisteredAgentToolId(toolId: unknown): toolId is string {
  return typeof toolId === "string" && Object.prototype.hasOwnProperty.call(TOOL_FAMILY_BY_ID, toolId);
}

/** Family of a registered tool ID, or null when unregistered. */
export function agentToolFamilyOf(toolId: unknown): AgentToolFamily | null {
  if (!isRegisteredAgentToolId(toolId)) return null;
  return TOOL_FAMILY_BY_ID[toolId];
}

function isForbiddenToolId(toolId: string): boolean {
  if (FORBIDDEN_TOOL_IDS.includes(toolId)) return true;
  return FORBIDDEN_TOOL_ID_PREFIXES.some((prefix) => toolId.startsWith(prefix));
}

// =============================================================================
// Descriptor / registry
// =============================================================================

/** Actions an agent tool descriptor may expose. Push/lease are not tools. */
export const AGENT_SECURITY_ACTIONS = Object.freeze([
  "doc.read",
  "feature.write",
  "delete",
  "direct.edit",
  "sketch.edit",
  "export.read",
] as const);

export type AgentSecurityAction = (typeof AGENT_SECURITY_ACTIONS)[number];

/** The only standard write pipelines a descriptor may name (P0-05). */
export const AGENT_WRITE_PATHS = Object.freeze([
  "feature-op",
  "direct-edit",
  "sketch-command",
  "read-only",
] as const);

export type AgentWritePath = (typeof AGENT_WRITE_PATHS)[number];

/** Write paths compatible with each action; anything else is a second API. */
const ACTION_WRITE_PATHS: Readonly<Record<AgentSecurityAction, readonly AgentWritePath[]>> =
  Object.freeze({
    "doc.read": Object.freeze<AgentWritePath[]>(["read-only"]),
    "export.read": Object.freeze<AgentWritePath[]>(["read-only"]),
    "feature.write": Object.freeze<AgentWritePath[]>(["feature-op"]),
    "sketch.edit": Object.freeze<AgentWritePath[]>(["sketch-command"]),
    "direct.edit": Object.freeze<AgentWritePath[]>(["direct-edit", "feature-op"]),
    delete: Object.freeze<AgentWritePath[]>(["direct-edit", "feature-op"]),
  });

/** Tool IDs whose semantics force a destructive descriptor. */
const FORCED_DESTRUCTIVE_TOOL_IDS: Readonly<Record<string, { action: AgentSecurityAction }>> =
  Object.freeze({
    DeleteElements: Object.freeze({ action: "delete" }),
  });
/* eslint-enable @typescript-eslint/naming-convention */

const SECURITY_CAPABILITY_VALUES: readonly SecurityCapability[] = Object.freeze([
  "read",
  "write",
  "manage",
]);

/** Parsed, admitted agent tool descriptor. */
export interface AgentToolDescriptor {
  readonly toolId: string;
  /** Derived from the registered toolId; never an author choice. */
  readonly family: AgentToolFamily;
  readonly action: AgentSecurityAction;
  readonly capability: SecurityCapability;
  /** Strict versioned schema reference for the tool's input payload. */
  readonly inputSchema: VersionedStrictSchemaRef;
  readonly writePath: AgentWritePath;
  readonly destructive: boolean;
  readonly irreversible: boolean;
  readonly requiresHitl: boolean;
  /** Tool may participate in agent-authored recipe plans. */
  readonly recipeAuthoring: boolean;
}

/** Immutable registry snapshot keyed by toolId. */
export interface AgentToolRegistry {
  readonly contractVersion: typeof AGENT_CONTRACT_VERSION;
  readonly toolIds: readonly string[];
  readonly tools: Readonly<Record<string, AgentToolDescriptor>>;
}

// =============================================================================
// Validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): Record<string, unknown> {
  if (!isPlainJsonObject(value)) {
    fail(code, path, "Expected a plain JSON object");
  }
  return value;
}

function expectArray(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): unknown[] {
  if (!Array.isArray(value)) {
    fail(code, path, "Expected an array");
  }
  return value;
}

function expectNonEmptyString(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectBoolean(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): boolean {
  if (typeof value !== "boolean") {
    fail(code, path, "Expected a boolean");
  }
  return value;
}

function expectNonNegativeInteger(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    fail(code, path, "Expected a non-negative safe integer");
  }
  return value;
}

function expectPositiveInteger(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    fail(code, path, "Expected a positive safe integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: AgentContractErrorCode = "agent/invalid-request",
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: AgentContractErrorCode = "agent/unknown-key",
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      fail(code, `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

const RAW_SHA256_PATTERN = /^[0-9a-f]{64}$/;

function isRawSha256Hex(value: unknown): value is string {
  return typeof value === "string" && RAW_SHA256_PATTERN.test(value);
}

function requireRawSha256Hex(value: unknown, path: string, code: AgentContractErrorCode = "agent/invalid-request"): string {
  if (!isRawSha256Hex(value)) {
    fail(code, path, "Expected a lowercase sha256 hex digest");
  }
  return value;
}

function parseVersionedStrictSchemaRef(value: unknown, path: string): VersionedStrictSchemaRef {
  const obj = expectRecord(value, path, "agent/invalid-descriptor");
  rejectUnknownKeys(obj, ["schemaId", "schemaVersion", "unknownKeys"], path);
  return Object.freeze({
    schemaId: expectNonEmptyString(obj.schemaId, `${path}.schemaId`, "agent/invalid-descriptor"),
    schemaVersion: expectPositiveInteger(obj.schemaVersion, `${path}.schemaVersion`, "agent/invalid-descriptor"),
    unknownKeys: expectEnum(obj.unknownKeys, ["reject"] as const, `${path}.unknownKeys`, "agent/invalid-descriptor"),
  });
}

// =============================================================================
// Tool descriptor parsing and registry
// =============================================================================

const DESCRIPTOR_KEYS = [
  "toolId",
  "family",
  "action",
  "capability",
  "inputSchema",
  "writePath",
  "destructive",
  "irreversible",
  "requiresHitl",
  "recipeAuthoring",
] as const;

/**
 * Strictly parse one agent tool descriptor.
 *
 * Rejections:
 * - unknown/unregistered toolId -> `agent/unknown-tool`;
 * - forbidden legacy/script/new-family prefix -> `agent/second-modeling-api`;
 * - duplicate descriptor -> `agent/duplicate-tool` (registry level);
 * - derived family mismatch, non-standard write path, capability mismatch,
 *   forced-destructive violation or inconsistent HITL -> `agent/invalid-descriptor`.
 */
export function parseAgentToolDescriptor(value: unknown, path = "agentTool"): AgentToolDescriptor {
  const obj = expectRecord(value, path, "agent/invalid-descriptor");
  rejectUnknownKeys(obj, DESCRIPTOR_KEYS, path);

  const toolId = expectNonEmptyString(obj.toolId, `${path}.toolId`, "agent/invalid-descriptor");
  const derivedFamily = agentToolFamilyOf(toolId);
  if (derivedFamily === null) {
    if (isForbiddenToolId(toolId)) {
      fail(
        "agent/second-modeling-api",
        `${path}.toolId`,
        "Agents may only reuse registered toolIds; new modeling APIs/tool families are forbidden",
        { toolId },
      );
    }
    fail(
      "agent/unknown-tool",
      `${path}.toolId`,
      "toolId is not in the registered agent tool allowlist",
      { toolId },
    );
  }
  if (obj.family !== undefined) {
    const declaredFamily = expectEnum(obj.family, AGENT_TOOL_FAMILIES, `${path}.family`, "agent/invalid-descriptor");
    if (declaredFamily !== derivedFamily) {
      fail(
        "agent/invalid-descriptor",
        `${path}.family`,
        "Declared family does not match the registered tool family",
        { declaredFamily, derivedFamily, toolId },
      );
    }
  }

  const action = expectEnum(
    obj.action,
    AGENT_SECURITY_ACTIONS,
    `${path}.action`,
    "agent/invalid-descriptor",
  );
  const capability = expectEnum(
    obj.capability,
    SECURITY_CAPABILITY_VALUES,
    `${path}.capability`,
    "agent/invalid-descriptor",
  );
  const writePath = expectEnum(
    obj.writePath,
    AGENT_WRITE_PATHS,
    `${path}.writePath`,
    "agent/invalid-descriptor",
  );

  const destructive = expectBoolean(obj.destructive, `${path}.destructive`, "agent/invalid-descriptor");
  const irreversible = expectBoolean(obj.irreversible, `${path}.irreversible`, "agent/invalid-descriptor");
  const expectedHitl = requiresHitl(destructive, irreversible);
  const declaredHitl = expectBoolean(obj.requiresHitl, `${path}.requiresHitl`, "agent/invalid-descriptor");
  if (declaredHitl !== expectedHitl) {
    fail(
      "agent/invalid-descriptor",
      `${path}.requiresHitl`,
      "requiresHitl must exactly match destructive || irreversible",
      { declaredHitl, expectedHitl, destructive, irreversible },
    );
  }

  const allowedWritePaths = ACTION_WRITE_PATHS[action];
  if (!allowedWritePaths.includes(writePath)) {
    fail(
      "agent/second-modeling-api",
      `${path}.writePath`,
      "Action may only use a standard registered modeling pipeline",
      { action, writePath, allowedWritePaths: [...allowedWritePaths] },
    );
  }

  const expectedCapability = requiredCapabilityForAction(action, destructive);
  if (capability !== expectedCapability) {
    fail(
      "agent/capability-mismatch",
      `${path}.capability`,
      "Declared capability does not match the security action",
      { action, destructive, declaredCapability: capability, expectedCapability },
    );
  }

  if ((action === "doc.read" || action === "export.read") && (destructive || irreversible)) {
    fail(
      "agent/invalid-descriptor",
      `${path}.destructive`,
      "Read-only actions cannot be destructive or irreversible",
    );
  }

  const forced = FORCED_DESTRUCTIVE_TOOL_IDS[toolId];
  if (forced !== undefined) {
    if (!destructive || action !== forced.action) {
      fail(
        "agent/invalid-descriptor",
        `${path}.destructive`,
        `Tool ${toolId} must be registered as destructive action ${forced.action}`,
        { toolId, action, destructive, requiredAction: forced.action },
      );
    }
  }

  return Object.freeze({
    toolId,
    family: derivedFamily,
    action,
    capability,
    inputSchema: parseVersionedStrictSchemaRef(obj.inputSchema, `${path}.inputSchema`),
    writePath,
    destructive,
    irreversible,
    requiresHitl: declaredHitl,
    recipeAuthoring: expectBoolean(
      obj.recipeAuthoring,
      `${path}.recipeAuthoring`,
      "agent/invalid-descriptor",
    ),
  });
}

/**
 * Build an immutable registry from descriptors. Duplicate toolIds reject the
 * whole snapshot (`agent/duplicate-tool`) instead of silently overriding.
 */
export function createAgentToolRegistry(descriptors: readonly unknown[]): AgentToolRegistry {
  if (!Array.isArray(descriptors)) {
    fail("agent/invalid-registry", "descriptors", "Expected an array of agent tool descriptors");
  }
  const tools: Record<string, AgentToolDescriptor> = {};
  for (const [index, entry] of descriptors.entries()) {
    const descriptor = parseAgentToolDescriptor(entry, `toolDescriptors[${index}]`);
    if (Object.prototype.hasOwnProperty.call(tools, descriptor.toolId)) {
      fail(
        "agent/duplicate-tool",
        `toolDescriptors[${index}].toolId`,
        `Duplicate agent tool ${descriptor.toolId}`,
        { toolId: descriptor.toolId },
      );
    }
    tools[descriptor.toolId] = descriptor;
  }
  const toolIds = Object.keys(tools).sort();
  const frozenTools: Record<string, AgentToolDescriptor> = {};
  for (const toolId of toolIds) frozenTools[toolId] = tools[toolId];
  return Object.freeze({
    contractVersion: AGENT_CONTRACT_VERSION,
    toolIds: Object.freeze(toolIds),
    tools: Object.freeze(frozenTools),
  });
}

function assertAgentToolRegistry(registry: unknown): AgentToolRegistry {
  if (!isRecord(registry) || registry.contractVersion !== AGENT_CONTRACT_VERSION) {
    fail("agent/invalid-registry", "registry", "Expected an agent tool registry snapshot");
  }
  if (!isRecord(registry.tools)) {
    fail("agent/invalid-registry", "registry.tools", "Expected a toolId map");
  }
  return registry as unknown as AgentToolRegistry;
}

/** Register one additional descriptor as a new immutable snapshot. */
export function registerAgentTool(
  registry: AgentToolRegistry,
  descriptor: unknown,
): AgentToolRegistry {
  const existing = assertAgentToolRegistry(registry);
  const entries: unknown[] = Object.values(existing.tools);
  entries.push(descriptor);
  return createAgentToolRegistry(entries);
}

/** Look up a registered tool, returning null for unknown or malformed registries. */
export function getAgentTool(
  registry: AgentToolRegistry,
  toolId: string,
): AgentToolDescriptor | null {
  if (!isRecord(registry) || !isRecord(registry.tools)) return null;
  const tool = registry.tools[toolId];
  return isRecord(tool) ? (tool) : null;
}

// =============================================================================
// Actor / grant binding (security.ts overlay)
// =============================================================================

/** Server-derived agent identity plus the real user it acts for. */
export interface AgentActorBinding {
  readonly actor: ActorIdentity;
  readonly onBehalfOf: string;
  readonly grant: AgentGrant;
}

export type AgentActorBindingResult =
  | { readonly ok: true; readonly binding: AgentActorBinding }
  | {
      readonly ok: false;
      readonly code: AgentContractErrorCode;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

function actorFailure(
  code: AgentContractErrorCode,
  path: string,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): AgentActorBindingResult {
  return {
    ok: false,
    code,
    diagnostics: [failureDiagnostic(code, path, message, details)],
  };
}

/**
 * Bind the server session to an agent actor.
 *
 * A service principal, service/system actor kind, explicit human actor or
 * malformed session is rejected by `deriveActor`. This overlay additionally
 * requires an explicit `onBehalfOf` and a live grant containing the action.
 */
export function bindAgentActor(
  session: unknown,
  action: AgentSecurityAction,
  now: number,
): AgentActorBindingResult {
  if (typeof now !== "number" || !Number.isSafeInteger(now) || now < 0) {
    return actorFailure(
      "agent/invalid-request",
      "now",
      "now must be non-negative logical milliseconds",
    );
  }

  const derived = deriveActor(session);
  if (derived.ok === false) {
    switch (derived.error.code) {
      case "ServicePrincipalForbidden":
        return actorFailure(
          "agent/service-principal-forbidden",
          "session",
          "A service principal cannot authorize agent model commands",
          { ...derived.error.details },
        );
      case "Unauthenticated":
        return actorFailure(
          "agent/unauthenticated",
          "session",
          "Agent tool calls require a server-derived authenticated session",
          { ...derived.error.details },
        );
      default:
        return actorFailure(
          "agent/invalid-session",
          "session",
          "Invalid agent session",
          { securityCode: derived.error.code },
        );
    }
  }
  const actor = derived.actor;
  if (actor.actorKind !== "agent") {
    return actorFailure(
      "agent/agent-principal-required",
      "session.actorKind",
      "Agent tool calls require an agent actor acting on behalf of a user",
      { actorKind: actor.actorKind },
    );
  }

  const rawSession = isRecord(session) ? session : {};
  if (typeof rawSession.onBehalfOf !== "string" || rawSession.onBehalfOf.length === 0) {
    return actorFailure(
      "agent/on-behalf-of-required",
      "session.onBehalfOf",
      "An agent session must explicitly name the real user it acts for",
    );
  }

  if (!isRecord(rawSession.agentGrant)) {
    return actorFailure(
      "agent/agent-grant-missing",
      "session.agentGrant",
      "An agent tool call requires an approved agent grant",
    );
  }
  const grant = rawSession.agentGrant as unknown as AgentGrant;
  if (!Array.isArray(grant.allowedActions) || !grant.allowedActions.includes(action)) {
    return actorFailure(
      "agent/agent-grant-denied",
      "session.agentGrant.allowedActions",
      "Agent grant does not include the tool action",
      { action, allowedActions: [...grant.allowedActions] },
    );
  }
  if (grant.expiresAt !== undefined) {
    if (typeof grant.expiresAt !== "number" || !Number.isSafeInteger(grant.expiresAt) || grant.expiresAt < 0) {
      return actorFailure(
        "agent/invalid-session",
        "session.agentGrant.expiresAt",
        "Agent grant expiry must be non-negative logical milliseconds",
      );
    }
    if (now > grant.expiresAt) {
      return actorFailure(
        "agent/agent-grant-expired",
        "session.agentGrant.expiresAt",
        "Agent grant expired before this tool call",
        { expiresAt: grant.expiresAt, now },
      );
    }
  }

  return {
    ok: true,
    binding: Object.freeze({
      actor,
      onBehalfOf: actor.onBehalfOf,
      grant,
    }),
  };
}

// =============================================================================
// Tool call request / plan / decision / receipt
// =============================================================================

/** Server-side HITL record fields relevant to an agent tool commit. */
export type AgentHitlAuthorization = Pick<
  HitlConfirmationRecord,
  | "confirmationId"
  | "planDigest"
  | "opId"
  | "actorUserId"
  | "sessionId"
  | "destructive"
  | "irreversible"
  | "approved"
  | "used"
  | "expiresAt"
>;

export type AgentToolCallMode = "preview" | "commit";

export interface AgentToolCallRequest {
  /** Idempotency identity of this logical tool call. */
  readonly opId: string;
  readonly toolId: string;
  readonly mode: AgentToolCallMode;
  /** Server-derived session context; clients never supply it. */
  readonly session: AuthenticatedSession;
  /** Raw lowercase sha256 hex of the tool payload. */
  readonly payloadHash: string;
  /** Caller-supplied logical milliseconds. */
  readonly now: number;
  /** False when the call is known to produce no mutation (explicit no-op). */
  readonly mutationExpected?: boolean;
  /** Required for destructive/irreversible commits after preview/confirm. */
  readonly hitlConfirmation?: AgentHitlAuthorization;
}

/** Receipt actor attribution; never a client-claimed actor. */
export interface AgentActorAttribution {
  readonly userId: string;
  readonly actorKind: SecurityActorKind;
  readonly actorService: string;
  /** Real user the agent acts for. */
  readonly onBehalfOf: string;
  readonly sessionId: string;
}

/** Fully authorized (but not executed) tool-call plan. */
export interface AgentToolCallPlan {
  readonly contractVersion: typeof AGENT_CONTRACT_VERSION;
  readonly opId: string;
  readonly toolId: string;
  readonly action: AgentSecurityAction;
  readonly capability: SecurityCapability;
  readonly writePath: AgentWritePath;
  readonly actor: AgentActorAttribution;
  readonly payloadHash: string;
  readonly planDigest: string;
  readonly destructive: boolean;
  readonly irreversible: boolean;
  readonly requiresHitl: boolean;
  readonly recipeAuthoring: boolean;
  readonly confirmationId: string | null;
  readonly mode: AgentToolCallMode;
}

/**
 * Item-level tool-call status. `partial` is deliberately batch-only; an
 * individual tool call either commits, is an explicit no-op/duplicate/preview,
 * or fails.
 */
export type AgentToolCallStatus =
  | "previewed"
  | "committed"
  | "duplicate"
  | "no-op"
  | "rejected"
  | "failed";

export interface AgentToolCallReceipt {
  readonly contractVersion: typeof AGENT_CONTRACT_VERSION;
  /** Idempotency identity; retries reuse this exact opId. */
  readonly opId: string;
  readonly toolId: string;
  readonly action: AgentSecurityAction;
  readonly status: AgentToolCallStatus;
  /** True only for non-failure statuses; false for rejected/failed. */
  readonly ok: boolean;
  readonly actor: AgentActorAttribution;
  readonly payloadHash: string;
  readonly planDigest: string;
  readonly writes: number;
  readonly mutation: boolean;
  readonly idempotent: boolean;
  readonly hitlRequired: boolean;
  readonly confirmationId: string | null;
  readonly journalSeq: number | null;
  readonly auditSeq: number | null;
  readonly resultRevision: string | null;
  readonly code: AgentContractErrorCode | null;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export interface AgentToolCallAllowed {
  readonly ok: true;
  readonly decision: "allowed";
  readonly plan: AgentToolCallPlan;
  readonly receipt: null;
  readonly writes: 0;
  readonly zeroWrites: true;
  readonly mutation: false;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export interface AgentToolCallShortCircuit {
  readonly ok: true;
  readonly decision: "previewed" | "duplicate" | "no-op";
  readonly plan: AgentToolCallPlan;
  readonly receipt: AgentToolCallReceipt;
  readonly writes: 0;
  readonly zeroWrites: true;
  readonly mutation: false;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export interface AgentToolCallRejected {
  readonly ok: false;
  readonly decision: "rejected";
  readonly code: AgentContractErrorCode;
  readonly plan: null;
  readonly receipt: null;
  readonly writes: 0;
  readonly zeroWrites: true;
  readonly mutation: false;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export type AgentToolCallDecision =
  | AgentToolCallAllowed
  | AgentToolCallShortCircuit
  | AgentToolCallRejected;

export interface AgentToolCallOptions {
  /** Previously returned receipts; used for opId idempotency. */
  readonly priorResults?: readonly AgentToolCallReceipt[];
}

interface NormalizedToolCallRequest {
  readonly opId: string;
  readonly toolId: string;
  readonly mode: AgentToolCallMode;
  readonly session: AuthenticatedSession;
  readonly payloadHash: string;
  readonly now: number;
  readonly mutationExpected: boolean;
  readonly hitlConfirmation: unknown;
}

const TOOL_CALL_REQUEST_KEYS = [
  "opId",
  "toolId",
  "mode",
  "session",
  "payloadHash",
  "now",
  "mutationExpected",
  "hitlConfirmation",
] as const;

function parseToolCallRequest(value: unknown): NormalizedToolCallRequest {
  const obj = expectRecord(value, "request", "agent/invalid-request");
  rejectUnknownKeys(obj, TOOL_CALL_REQUEST_KEYS, "request");
  return {
    opId: expectNonEmptyString(obj.opId, "request.opId", "agent/invalid-request"),
    toolId: expectNonEmptyString(obj.toolId, "request.toolId", "agent/invalid-request"),
    mode: expectEnum(obj.mode, ["preview", "commit"] as const, "request.mode", "agent/invalid-request"),
    session: expectRecord(obj.session, "request.session", "agent/invalid-request") as unknown as AuthenticatedSession,
    payloadHash: requireRawSha256Hex(obj.payloadHash, "request.payloadHash", "agent/invalid-request"),
    now: expectNonNegativeInteger(obj.now, "request.now", "agent/invalid-request"),
    mutationExpected:
      obj.mutationExpected === undefined
        ? true
        : expectBoolean(obj.mutationExpected, "request.mutationExpected", "agent/invalid-request"),
    hitlConfirmation: obj.hitlConfirmation,
  };
}

function actorAttributionOf(binding: ActorIdentity): AgentActorAttribution {
  return Object.freeze({
    userId: binding.userId,
    actorKind: binding.actorKind,
    actorService: binding.actorService,
    onBehalfOf: binding.onBehalfOf,
    sessionId: binding.sessionId,
  });
}

function rejectedDecision(
  code: AgentContractErrorCode,
  path: string,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): AgentToolCallRejected {
  return {
    ok: false,
    decision: "rejected",
    code,
    plan: null,
    receipt: null,
    writes: 0,
    zeroWrites: true,
    mutation: false,
    diagnostics: [failureDiagnostic(code, path, message, details)],
  };
}

type HitlCheck =
  | { readonly ok: true; readonly confirmationId: string }
  | { readonly ok: false; readonly code: AgentContractErrorCode; readonly path: string; readonly message: string };

function checkHitlAuthorization(
  confirmation: unknown,
  plan: Pick<AgentToolCallPlan, "opId" | "planDigest" | "destructive" | "irreversible">,
  actor: AgentActorAttribution,
  now: number,
): HitlCheck {
  if (!isRecord(confirmation)) {
    return {
      ok: false,
      code: "agent/hitl-required",
      path: "request.hitlConfirmation",
      message: "Destructive or irreversible commits require preview -> confirm -> commit",
    };
  }
  const confirmationId = confirmation.confirmationId;
  if (typeof confirmationId !== "string" || confirmationId.length === 0) {
    return {
      ok: false,
      code: "agent/hitl-mismatch",
      path: "request.hitlConfirmation.confirmationId",
      message: "HITL confirmation requires a non-empty confirmationId",
    };
  }
  if (
    confirmation.opId !== plan.opId ||
    confirmation.planDigest !== plan.planDigest ||
    confirmation.destructive !== plan.destructive ||
    confirmation.irreversible !== plan.irreversible ||
    confirmation.actorUserId !== actor.userId ||
    confirmation.sessionId !== actor.sessionId
  ) {
    return {
      ok: false,
      code: "agent/hitl-mismatch",
      path: "request.hitlConfirmation",
      message: "HITL confirmation is not bound to this opId/plan/actor/session",
    };
  }
  if (confirmation.approved !== true) {
    return {
      ok: false,
      code: "agent/hitl-unapproved",
      path: "request.hitlConfirmation.approved",
      message: "HITL confirmation has not been explicitly approved",
    };
  }
  if (confirmation.used !== false) {
    return {
      ok: false,
      code: "agent/hitl-used",
      path: "request.hitlConfirmation.used",
      message: "HITL confirmation is single-use and has already been consumed",
    };
  }
  if (
    typeof confirmation.expiresAt !== "number" ||
    !Number.isSafeInteger(confirmation.expiresAt) ||
    confirmation.expiresAt < 0 ||
    now > confirmation.expiresAt
  ) {
    return {
      ok: false,
      code: "agent/hitl-expired",
      path: "request.hitlConfirmation.expiresAt",
      message: "HITL confirmation is expired",
    };
  }
  return { ok: true, confirmationId };
}

function planFor(
  request: NormalizedToolCallRequest,
  descriptor: AgentToolDescriptor,
  actor: AgentActorAttribution,
  confirmationId: string | null,
): AgentToolCallPlan {
  const planDigest = computePlanDigest({
    opId: request.opId,
    action: descriptor.action,
    payloadHash: request.payloadHash,
    destructive: descriptor.destructive,
    irreversible: descriptor.irreversible,
  });
  return Object.freeze({
    contractVersion: AGENT_CONTRACT_VERSION,
    opId: request.opId,
    toolId: descriptor.toolId,
    action: descriptor.action,
    capability: descriptor.capability,
    writePath: descriptor.writePath,
    actor,
    payloadHash: request.payloadHash,
    planDigest,
    destructive: descriptor.destructive,
    irreversible: descriptor.irreversible,
    requiresHitl: descriptor.requiresHitl,
    recipeAuthoring: descriptor.recipeAuthoring,
    confirmationId,
    mode: request.mode,
  });
}

function buildReceipt(
  plan: AgentToolCallPlan,
  fields: {
    readonly status: AgentToolCallStatus;
    readonly ok: boolean;
    readonly writes: number;
    readonly mutation: boolean;
    readonly idempotent?: boolean;
    readonly journalSeq?: number | null;
    readonly auditSeq?: number | null;
    readonly resultRevision?: string | null;
    readonly code?: AgentContractErrorCode | null;
    readonly diagnostics?: readonly QueryDiagnostic[];
  },
): AgentToolCallReceipt {
  return Object.freeze({
    contractVersion: AGENT_CONTRACT_VERSION,
    opId: plan.opId,
    toolId: plan.toolId,
    action: plan.action,
    status: fields.status,
    ok: fields.ok,
    actor: plan.actor,
    payloadHash: plan.payloadHash,
    planDigest: plan.planDigest,
    writes: fields.writes,
    mutation: fields.mutation,
    idempotent: fields.idempotent === true,
    hitlRequired: plan.requiresHitl,
    confirmationId: plan.confirmationId,
    journalSeq: fields.journalSeq === undefined ? null : fields.journalSeq,
    auditSeq: fields.auditSeq === undefined ? null : fields.auditSeq,
    resultRevision: fields.resultRevision === undefined ? null : fields.resultRevision,
    code: fields.code === undefined ? null : fields.code,
    diagnostics: Object.freeze([...(fields.diagnostics ?? [])]),
  });
}

/**
 * Authorize one agent tool call. Pure: it never executes the tool.
 *
 * Order mirrors ADR-MAP-09: request shape -> descriptor -> server actor/grant
 * -> idempotency -> HITL. A valid commit returns an `"allowed"` plan; the
 * caller must attach real commit evidence and call `makeAgentToolCallReceipt`.
 * Preview, duplicate and explicit no-op return zero-write receipts.
 */
export function authorizeAgentToolCall(
  request: unknown,
  registry: AgentToolRegistry,
  options: AgentToolCallOptions = {},
): AgentToolCallDecision {
  let normalized: NormalizedToolCallRequest;
  try {
    normalized = parseToolCallRequest(request);
  } catch (error) {
    if (error instanceof AgentContractError) {
      return rejectedDecision(error.code, error.path, error.message, error.details);
    }
    return rejectedDecision("agent/invalid-request", "request", "Invalid tool call request");
  }

  const descriptor = getAgentTool(registry, normalized.toolId);
  if (descriptor === null) {
    if (isForbiddenToolId(normalized.toolId)) {
      return rejectedDecision(
        "agent/second-modeling-api",
        "request.toolId",
        "Agents may only reuse registered toolIds",
        { toolId: normalized.toolId },
      );
    }
    return rejectedDecision(
      "agent/unknown-tool",
      "request.toolId",
      "Tool is not registered",
      { toolId: normalized.toolId },
    );
  }

  const actorResult = bindAgentActor(normalized.session, descriptor.action, normalized.now);
  if (actorResult.ok === false) {
    return {
      ok: false,
      decision: "rejected",
      code: actorResult.code,
      plan: null,
      receipt: null,
      writes: 0,
      zeroWrites: true,
      mutation: false,
      diagnostics: actorResult.diagnostics,
    };
  }
  const actor = actorAttributionOf(actorResult.binding.actor);

  // Idempotency is scoped by opId and the derived actor/session.
  const prior = (options.priorResults ?? []).find((entry) => entry.opId === normalized.opId);
  if (prior !== undefined) {
    if (
      prior.toolId !== descriptor.toolId ||
      prior.payloadHash !== normalized.payloadHash ||
      prior.actor.userId !== actor.userId ||
      prior.actor.sessionId !== actor.sessionId ||
      prior.actor.onBehalfOf !== actor.onBehalfOf
    ) {
      return rejectedDecision(
        "agent/idempotency-conflict",
        "request.opId",
        "opId was already used with a different payload, tool or actor",
        { opId: normalized.opId },
      );
    }
    const priorValidation = validateAgentToolCallReceipt(prior);
    if (priorValidation.ok === false) {
      return {
        ok: false,
        decision: "rejected",
        code: priorValidation.code,
        plan: null,
        receipt: null,
        writes: 0,
        zeroWrites: true,
        mutation: false,
        diagnostics: priorValidation.diagnostics,
      };
    }
    const plan = planFor(normalized, descriptor, actor, prior.confirmationId);
    return {
      ok: true,
      decision: "duplicate",
      plan,
      receipt: priorValidation.receipt,
      writes: 0,
      zeroWrites: true,
      mutation: false,
      diagnostics: [
        failureDiagnostic(
          "agent/no-op",
          "request.opId",
          "Idempotent retry; the original receipt is returned with zero new writes",
          { opId: normalized.opId, originalStatus: priorValidation.receipt.status },
        ),
      ],
    };
  }

  if (normalized.mode === "preview") {
    const plan = planFor(normalized, descriptor, actor, null);
    const receipt = buildReceipt(plan, {
      status: "previewed",
      ok: true,
      writes: 0,
      mutation: false,
    });
    return {
      ok: true,
      decision: "previewed",
      plan,
      receipt,
      writes: 0,
      zeroWrites: true,
      mutation: false,
      diagnostics: [],
    };
  }

  if (normalized.mutationExpected === false) {
    const plan = planFor(normalized, descriptor, actor, null);
    const receipt = buildReceipt(plan, {
      status: "no-op",
      ok: true,
      writes: 0,
      mutation: false,
      code: "agent/no-op",
    });
    return {
      ok: true,
      decision: "no-op",
      plan,
      receipt,
      writes: 0,
      zeroWrites: true,
      mutation: false,
      diagnostics: [],
    };
  }

  let confirmationId: string | null = null;
  if (descriptor.requiresHitl) {
    const planPreview = planFor(normalized, descriptor, actor, null);
    const checked = checkHitlAuthorization(
      normalized.hitlConfirmation,
      planPreview,
      actor,
      normalized.now,
    );
    if (checked.ok === false) {
      return rejectedDecision(checked.code, checked.path, checked.message);
    }
    confirmationId = checked.confirmationId;
  }

  return {
    ok: true,
    decision: "allowed",
    plan: planFor(normalized, descriptor, actor, confirmationId),
    receipt: null,
    writes: 0,
    zeroWrites: true,
    mutation: false,
    diagnostics: [],
  };
}

/** Outcome evidence supplied by the real single modeling pipeline. */
export type AgentToolCallOutcome =
  | {
      readonly status: "committed";
      readonly writes: number;
      readonly journalSeq: number;
      readonly auditSeq: number;
      readonly resultRevision?: string;
    }
  | { readonly status: "no-op"; readonly writes?: 0 }
  | {
      readonly status: "rejected" | "failed";
      readonly code: AgentContractErrorCode;
      readonly writes?: 0;
      readonly diagnostics?: readonly QueryDiagnostic[];
    };

/**
 * Build a receipt from a plan plus real commit evidence. Contradictory evidence
 * (e.g. a committed status with zero writes or missing journal/audit sequence)
 * throws `agent/fake-success` / `agent/invalid-receipt`.
 */
export function makeAgentToolCallReceipt(
  plan: AgentToolCallPlan,
  outcome: AgentToolCallOutcome,
): AgentToolCallReceipt {
  if (!isRecord(plan)) {
    fail("agent/invalid-receipt", "plan", "A tool call receipt requires an authorized plan");
  }
  if (!isRecord(outcome)) {
    fail("agent/invalid-receipt", "outcome", "A tool call receipt requires commit evidence");
  }

  let receipt: AgentToolCallReceipt;
  switch (outcome.status) {
    case "committed": {
      const writes = expectPositiveInteger(outcome.writes, "outcome.writes", "agent/fake-success");
      const journalSeq = expectPositiveInteger(outcome.journalSeq, "outcome.journalSeq", "agent/invalid-receipt");
      const auditSeq = expectPositiveInteger(outcome.auditSeq, "outcome.auditSeq", "agent/invalid-receipt");
      receipt = buildReceipt(plan, {
        status: "committed",
        ok: true,
        writes,
        mutation: true,
        journalSeq,
        auditSeq,
        resultRevision:
          outcome.resultRevision === undefined
            ? null
            : expectNonEmptyString(outcome.resultRevision, "outcome.resultRevision", "agent/invalid-receipt"),
      });
      break;
    }
    case "no-op":
      receipt = buildReceipt(plan, {
        status: "no-op",
        ok: true,
        writes: 0,
        mutation: false,
        code: "agent/no-op",
      });
      break;
    case "rejected":
    case "failed":
      if (outcome.code === undefined) {
        fail("agent/invalid-receipt", "outcome.code", "A failed outcome requires a stable error code");
      }
      receipt = buildReceipt(plan, {
        status: outcome.status,
        ok: false,
        writes: 0,
        mutation: false,
        code: outcome.code,
        diagnostics: outcome.diagnostics ?? [],
      });
      break;
    default:
      fail("agent/invalid-receipt", "outcome.status", "Unsupported tool call outcome");
  }

  const validated = validateAgentToolCallReceipt(receipt);
  if (validated.ok === false) {
    fail(validated.code, "receipt", "Receipt evidence is inconsistent", {
      diagnostics: validated.diagnostics,
    });
  }
  return validated.receipt;
}

export type AgentToolCallReceiptValidation =
  | { readonly ok: true; readonly receipt: AgentToolCallReceipt }
  | {
      readonly ok: false;
      readonly code: AgentContractErrorCode;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

const RECEIPT_KEYS = [
  "contractVersion",
  "opId",
  "toolId",
  "action",
  "status",
  "ok",
  "actor",
  "payloadHash",
  "planDigest",
  "writes",
  "mutation",
  "idempotent",
  "hitlRequired",
  "confirmationId",
  "journalSeq",
  "auditSeq",
  "resultRevision",
  "code",
  "diagnostics",
] as const;

const SUCCESS_STATUSES: readonly AgentToolCallStatus[] = Object.freeze([
  "previewed",
  "committed",
  "duplicate",
  "no-op",
]);

function invalidReceipt(
  code: AgentContractErrorCode,
  path: string,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): AgentToolCallReceiptValidation {
  return {
    ok: false,
    code,
    diagnostics: [failureDiagnostic(code, path, message, details)],
  };
}

function parseActorAttribution(value: unknown, path: string): AgentActorAttribution {
  const obj = expectRecord(value, path, "agent/invalid-receipt");
  rejectUnknownKeys(obj, ["userId", "actorKind", "actorService", "onBehalfOf", "sessionId"], path);
  const actorKind = expectEnum(obj.actorKind, ["user", "agent"] as const, `${path}.actorKind`, "agent/invalid-receipt");
  return Object.freeze({
    userId: expectNonEmptyString(obj.userId, `${path}.userId`, "agent/invalid-receipt"),
    actorKind,
    actorService: expectNonEmptyString(obj.actorService, `${path}.actorService`, "agent/invalid-receipt"),
    onBehalfOf: expectNonEmptyString(obj.onBehalfOf, `${path}.onBehalfOf`, "agent/invalid-receipt"),
    sessionId: expectNonEmptyString(obj.sessionId, `${path}.sessionId`, "agent/invalid-receipt"),
  });
}

/**
 * Validate a tool-call receipt. `ok:true` may never mask a rejection/failure,
 * a zero-write "commit", missing actor attribution or missing journal/audit
 * evidence; contradictions fail with `agent/fake-success`.
 */
export function validateAgentToolCallReceipt(value: unknown): AgentToolCallReceiptValidation {
  try {
    const obj = expectRecord(value, "receipt", "agent/invalid-receipt");
    rejectUnknownKeys(obj, RECEIPT_KEYS, "receipt");
    if (obj.contractVersion !== AGENT_CONTRACT_VERSION) {
      return invalidReceipt(
        "agent/invalid-receipt",
        "receipt.contractVersion",
        "Unexpected agent contract version",
      );
    }
    const status = expectEnum(
      obj.status,
      ["previewed", "committed", "duplicate", "no-op", "rejected", "failed"] as const,
      "receipt.status",
      "agent/invalid-receipt",
    );
    const ok = expectBoolean(obj.ok, "receipt.ok", "agent/invalid-receipt");
    const actor = parseActorAttribution(obj.actor, "receipt.actor");
    if (actor.actorKind !== "agent") {
      return invalidReceipt(
        "agent/invalid-receipt",
        "receipt.actor.actorKind",
        "Agent tool receipts must attribute an agent actor acting for a user",
      );
    }
    const writes = expectNonNegativeInteger(obj.writes, "receipt.writes", "agent/invalid-receipt");
    const mutation = expectBoolean(obj.mutation, "receipt.mutation", "agent/invalid-receipt");
    const idempotent = expectBoolean(obj.idempotent, "receipt.idempotent", "agent/invalid-receipt");
    const hitlRequired = expectBoolean(obj.hitlRequired, "receipt.hitlRequired", "agent/invalid-receipt");
    const confirmationId =
      obj.confirmationId === null
        ? null
        : expectNonEmptyString(obj.confirmationId, "receipt.confirmationId", "agent/invalid-receipt");
    const journalSeq =
      obj.journalSeq === null
        ? null
        : expectPositiveInteger(obj.journalSeq, "receipt.journalSeq", "agent/invalid-receipt");
    const auditSeq =
      obj.auditSeq === null
        ? null
        : expectPositiveInteger(obj.auditSeq, "receipt.auditSeq", "agent/invalid-receipt");
    const resultRevision =
      obj.resultRevision === null
        ? null
        : expectNonEmptyString(obj.resultRevision, "receipt.resultRevision", "agent/invalid-receipt");
    const code =
      obj.code === null
        ? null
        : expectNonEmptyString(obj.code, "receipt.code", "agent/invalid-receipt");
    const diagnostics = expectArray(obj.diagnostics, "receipt.diagnostics", "agent/invalid-receipt").map(
      (entry, index) => {
        const parsed = expectRecord(entry, `receipt.diagnostics[${index}]`, "agent/invalid-receipt");
        const diagnosticCode = expectNonEmptyString(
          parsed.code,
          `receipt.diagnostics[${index}].code`,
          "agent/invalid-receipt",
        );
        return diagnostic(
          diagnosticCode,
          typeof parsed.message === "string" ? parsed.message : undefined,
          typeof parsed.path === "string" ? parsed.path : undefined,
          isRecord(parsed.details) ? { ...parsed.details } : undefined,
        );
      },
    );

    if (ok === true && (status === "rejected" || status === "failed")) {
      return invalidReceipt(
        "agent/fake-success",
        "receipt.ok",
        "ok:true cannot mask a rejected/failed tool call",
        { status, ok },
      );
    }
    if (ok === false && SUCCESS_STATUSES.includes(status)) {
      return invalidReceipt(
        "agent/invalid-receipt",
        "receipt.ok",
        "A successful status requires ok:true",
        { status, ok },
      );
    }

    switch (status) {
      case "previewed":
        if (writes !== 0 || mutation || journalSeq !== null || auditSeq !== null || code !== null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt",
            "Preview receipts are zero-write and carry no journal/audit/error",
          );
        }
        break;
      case "committed":
        if (writes < 1) {
          return invalidReceipt(
            "agent/fake-success",
            "receipt.writes",
            "A committed receipt requires at least one real write",
          );
        }
        if (!mutation) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.mutation",
            "A committed receipt must report a mutation",
          );
        }
        if (journalSeq === null || auditSeq === null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.journalSeq",
            "A committed receipt requires journal and audit sequences",
          );
        }
        if (code !== null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.code",
            "A committed receipt cannot carry an error code",
          );
        }
        if (hitlRequired && confirmationId === null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.confirmationId",
            "A destructive committed receipt requires its HITL confirmation",
          );
        }
        break;
      case "duplicate":
        if (writes !== 0 || mutation || !idempotent || code !== null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt",
            "A duplicate receipt is a zero-write idempotent replay",
          );
        }
        break;
      case "no-op":
        if (writes !== 0 || mutation || code !== "agent/no-op") {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt",
            "A no-op must be explicit: zero writes and an agent/no-op code",
          );
        }
        break;
      case "rejected":
      case "failed":
        if (writes !== 0) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.writes",
            "Rejected/failed receipts report zero writes",
          );
        }
        if (journalSeq !== null || auditSeq !== null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.journalSeq",
            "Rejected/failed receipts cannot claim journal/audit sequences",
          );
        }
        if (code === null) {
          return invalidReceipt(
            "agent/invalid-receipt",
            "receipt.code",
            "Rejected/failed receipts require an explicit error code",
          );
        }
        break;
      default:
        return invalidReceipt("agent/invalid-receipt", "receipt.status", "Unsupported receipt status");
    }

    return {
      ok: true,
      receipt: Object.freeze({
        contractVersion: AGENT_CONTRACT_VERSION,
        opId: expectNonEmptyString(obj.opId, "receipt.opId", "agent/invalid-receipt"),
        toolId: expectNonEmptyString(obj.toolId, "receipt.toolId", "agent/invalid-receipt"),
        action: expectEnum(
          obj.action,
          AGENT_SECURITY_ACTIONS,
          "receipt.action",
          "agent/invalid-receipt",
        ),
        status,
        ok,
        actor,
        payloadHash: requireRawSha256Hex(obj.payloadHash, "receipt.payloadHash", "agent/invalid-receipt"),
        planDigest: requireRawSha256Hex(obj.planDigest, "receipt.planDigest", "agent/invalid-receipt"),
        writes,
        mutation,
        idempotent,
        hitlRequired,
        confirmationId,
        journalSeq,
        auditSeq,
        resultRevision,
        code: code as AgentContractErrorCode | null,
        diagnostics: Object.freeze(diagnostics),
      }),
    };
  } catch (error) {
    if (error instanceof AgentContractError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [failureDiagnostic(error.code, error.path, error.message, error.details)],
      };
    }
    return invalidReceipt("agent/invalid-receipt", "receipt", "Invalid tool call receipt");
  }
}

// =============================================================================
// Batch receipts
// =============================================================================

export interface AgentBatchReceipt {
  readonly contractVersion: typeof AGENT_CONTRACT_VERSION;
  /** Idempotency identity of the whole batch. */
  readonly batchOpId: string;
  /** Common tool when all items share one; null for a mixed-tool batch. */
  readonly toolId: string | null;
  readonly status: "previewed" | "committed" | "duplicate" | "no-op" | "partial" | "failed";
  readonly ok: boolean;
  readonly actor: AgentActorAttribution;
  readonly payloadHash: string;
  readonly planDigest: string;
  readonly writes: number;
  readonly mutation: boolean;
  readonly committedCount: number;
  readonly failedCount: number;
  readonly items: readonly AgentToolCallReceipt[];
  readonly code: AgentContractErrorCode | null;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export type AgentBatchSummaryResult =
  | { readonly ok: true; readonly receipt: AgentBatchReceipt }
  | {
      readonly ok: false;
      readonly code: AgentContractErrorCode;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

export type AgentBatchReceiptValidation =
  | { readonly ok: true; readonly receipt: AgentBatchReceipt }
  | {
      readonly ok: false;
      readonly code: AgentContractErrorCode;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

export interface AgentBatchSummaryRequest {
  readonly batchOpId: string;
  /** Raw lowercase sha256 hex of the batch payload. */
  readonly payloadHash: string;
  /** Raw lowercase sha256 hex of the batch plan. */
  readonly planDigest: string;
  readonly items: readonly unknown[];
  readonly diagnostics?: readonly QueryDiagnostic[];
}

const BATCH_REQUEST_KEYS = ["batchOpId", "payloadHash", "planDigest", "items", "diagnostics"] as const;

interface NormalizedBatchRequest {
  readonly batchOpId: string;
  readonly payloadHash: string;
  readonly planDigest: string;
  readonly items: readonly AgentToolCallReceipt[];
  readonly diagnostics: readonly QueryDiagnostic[];
}

function parseBatchSummaryRequest(value: unknown): NormalizedBatchRequest {
  const obj = expectRecord(value, "batch", "agent/invalid-batch");
  rejectUnknownKeys(obj, BATCH_REQUEST_KEYS, "batch");
  const items = expectArray(obj.items, "batch.items", "agent/invalid-batch");
  if (items.length === 0) {
    fail("agent/invalid-batch", "batch.items", "A batch requires at least one item");
  }
  const parsedItems: AgentToolCallReceipt[] = [];
  for (const [index, item] of items.entries()) {
    const checked = validateAgentToolCallReceipt(item);
    if (checked.ok === false) {
      fail(
        checked.code,
        `batch.items[${index}]`,
        "Batch item receipt is invalid or claims fake success",
        { itemIndex: index },
      );
    }
    parsedItems.push(checked.receipt);
  }
  const diagnostics = obj.diagnostics === undefined
    ? []
    : expectArray(obj.diagnostics, "batch.diagnostics", "agent/invalid-batch").map(
        (entry, index) => {
          const parsed = expectRecord(entry, `batch.diagnostics[${index}]`, "agent/invalid-batch");
          return diagnostic(
            expectNonEmptyString(parsed.code, `batch.diagnostics[${index}].code`, "agent/invalid-batch"),
            typeof parsed.message === "string" ? parsed.message : undefined,
            typeof parsed.path === "string" ? parsed.path : undefined,
            isRecord(parsed.details) ? { ...parsed.details } : undefined,
          );
        },
      );
  return {
    batchOpId: expectNonEmptyString(obj.batchOpId, "batch.batchOpId", "agent/invalid-batch"),
    payloadHash: requireRawSha256Hex(obj.payloadHash, "batch.payloadHash", "agent/invalid-batch"),
    planDigest: requireRawSha256Hex(obj.planDigest, "batch.planDigest", "agent/invalid-batch"),
    items: parsedItems,
    diagnostics,
  };
}

function sameActor(left: AgentActorAttribution, right: AgentActorAttribution): boolean {
  return (
    left.userId === right.userId &&
    left.actorKind === right.actorKind &&
    left.actorService === right.actorService &&
    left.onBehalfOf === right.onBehalfOf &&
    left.sessionId === right.sessionId
  );
}

/**
 * Summarize per-item receipts into one batch receipt. Every item keeps its own
 * receipt; the aggregate is `ok:true` only when every item is a non-failure.
 * Partial success is `status:"partial", ok:false` and writes are reported
 * honestly, never rounded up to whole-batch success.
 */
export function summarizeAgentBatch(value: unknown): AgentBatchSummaryResult {
  let normalized: NormalizedBatchRequest;
  try {
    normalized = parseBatchSummaryRequest(value);
  } catch (error) {
    if (error instanceof AgentContractError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [failureDiagnostic(error.code, error.path, error.message, error.details)],
      };
    }
    return {
      ok: false,
      code: "agent/invalid-batch",
      diagnostics: [failureDiagnostic("agent/invalid-batch", "batch", "Invalid batch")],
    };
  }

  const items = normalized.items;
  const actor = items[0].actor;
  for (const [index, item] of items.entries()) {
    if (!sameActor(actor, item.actor)) {
      return {
        ok: false,
        code: "agent/invalid-batch",
        diagnostics: [
          failureDiagnostic(
            "agent/invalid-batch",
            `batch.items[${index}].actor`,
            "All batch items must share the same server-derived actor attribution",
          ),
        ],
      };
    }
  }

  const previewCount = items.filter((item) => item.status === "previewed").length;
  if (previewCount > 0 && previewCount !== items.length) {
    return {
      ok: false,
      code: "agent/invalid-batch",
      diagnostics: [
        failureDiagnostic(
          "agent/invalid-batch",
          "batch.items",
          "A batch cannot mix previewed and committed items",
        ),
      ],
    };
  }

  const committedCount = items.filter((item) => item.status === "committed").length;
  const failedCount = items.filter(
    (item) => item.status === "rejected" || item.status === "failed",
  ).length;
  const duplicateCount = items.filter((item) => item.status === "duplicate").length;
  const noOpCount = items.filter((item) => item.status === "no-op").length;

  let status: AgentBatchReceipt["status"];
  if (previewCount === items.length) {
    status = "previewed";
  } else if (failedCount === items.length) {
    status = "failed";
  } else if (failedCount > 0) {
    status = "partial";
  } else if (committedCount > 0) {
    status = "committed";
  } else if (noOpCount === items.length) {
    status = "no-op";
  } else if (duplicateCount === items.length) {
    status = "duplicate";
  } else {
    // Zero-write mix of duplicate/no-op items: never claim a commit.
    status = "no-op";
  }

  const ok = status === "previewed" || status === "committed" || status === "duplicate" || status === "no-op";
  const code: AgentContractErrorCode | null =
    status === "partial"
      ? "agent/batch-partial"
      : status === "failed"
        ? "agent/batch-failed"
        : null;
  const toolIds = [...new Set(items.map((item) => item.toolId))].sort();
  const writes = items.reduce((sum, item) => sum + item.writes, 0);
  const mutation = items.some((item) => item.mutation);

  return {
    ok: true,
    receipt: Object.freeze({
      contractVersion: AGENT_CONTRACT_VERSION,
      batchOpId: normalized.batchOpId,
      toolId: toolIds.length === 1 ? toolIds[0] : null,
      status,
      ok,
      actor,
      payloadHash: normalized.payloadHash,
      planDigest: normalized.planDigest,
      writes,
      mutation,
      committedCount,
      failedCount,
      items: Object.freeze([...items]),
      code,
      diagnostics: Object.freeze([
        ...normalized.diagnostics,
        ...(status === "partial"
          ? [
              failureDiagnostic(
                "agent/batch-partial",
                "batch.items",
                "Batch partially succeeded; failed items wrote nothing",
                { committedCount, failedCount },
              ),
            ]
          : []),
      ]),
    }),
  };
}

const BATCH_RECEIPT_KEYS = [
  "contractVersion",
  "batchOpId",
  "toolId",
  "status",
  "ok",
  "actor",
  "payloadHash",
  "planDigest",
  "writes",
  "mutation",
  "committedCount",
  "failedCount",
  "items",
  "code",
  "diagnostics",
] as const;

/**
 * Validate a batch receipt by recomputing it from its item receipts. An
 * aggregate that claims success while an item failed is rejected as
 * `agent/fake-success`; mismatched counts/writes are `agent/invalid-batch`.
 */
export function validateAgentBatchReceipt(value: unknown): AgentBatchReceiptValidation {
  try {
    const obj = expectRecord(value, "batchReceipt", "agent/invalid-batch");
    rejectUnknownKeys(obj, BATCH_RECEIPT_KEYS, "batchReceipt");
    if (obj.contractVersion !== AGENT_CONTRACT_VERSION) {
      fail("agent/invalid-batch", "batchReceipt.contractVersion", "Unexpected agent contract version");
    }
    const recomputed = summarizeAgentBatch({
      batchOpId: obj.batchOpId,
      payloadHash: obj.payloadHash,
      planDigest: obj.planDigest,
      items: obj.items,
      diagnostics: [],
    });
    if (recomputed.ok === false) {
      return recomputed;
    }
    const expected = recomputed.receipt;

    const status = expectEnum(
      obj.status,
      ["previewed", "committed", "duplicate", "no-op", "partial", "failed"] as const,
      "batchReceipt.status",
      "agent/invalid-batch",
    );
    const ok = expectBoolean(obj.ok, "batchReceipt.ok", "agent/invalid-batch");
    const committedCount = expectNonNegativeInteger(
      obj.committedCount,
      "batchReceipt.committedCount",
      "agent/invalid-batch",
    );
    const failedCount = expectNonNegativeInteger(
      obj.failedCount,
      "batchReceipt.failedCount",
      "agent/invalid-batch",
    );
    const writes = expectNonNegativeInteger(obj.writes, "batchReceipt.writes", "agent/invalid-batch");
    const mutation = expectBoolean(obj.mutation, "batchReceipt.mutation", "agent/invalid-batch");
    const actor = parseActorAttribution(obj.actor, "batchReceipt.actor");
    const toolId =
      obj.toolId === null ? null : expectNonEmptyString(obj.toolId, "batchReceipt.toolId", "agent/invalid-batch");
    const payloadHash = requireRawSha256Hex(obj.payloadHash, "batchReceipt.payloadHash", "agent/invalid-batch");
    const planDigest = requireRawSha256Hex(obj.planDigest, "batchReceipt.planDigest", "agent/invalid-batch");
    const code = obj.code === null ? null : expectNonEmptyString(obj.code, "batchReceipt.code", "agent/invalid-batch");

    if (
      ok === true &&
      (status === "partial" || status === "failed" || failedCount > 0)
    ) {
      return {
        ok: false,
        code: "agent/fake-success",
        diagnostics: [
          failureDiagnostic(
            "agent/fake-success",
            "batchReceipt.ok",
            "A batch cannot claim success while an item failed",
            { status, ok, failedCount },
          ),
        ],
      };
    }
    if (
      status !== expected.status ||
      ok !== expected.ok ||
      writes !== expected.writes ||
      mutation !== expected.mutation ||
      committedCount !== expected.committedCount ||
      failedCount !== expected.failedCount ||
      toolId !== expected.toolId ||
      payloadHash !== expected.payloadHash ||
      planDigest !== expected.planDigest ||
      code !== expected.code ||
      !sameActor(actor, expected.actor)
    ) {
      return {
        ok: false,
        code: "agent/invalid-batch",
        diagnostics: [
          failureDiagnostic(
            "agent/invalid-batch",
            "batchReceipt",
            "Batch aggregate does not match its per-item receipts",
            {
              expected: {
                status: expected.status,
                ok: expected.ok,
                writes: expected.writes,
                mutation: expected.mutation,
                committedCount: expected.committedCount,
                failedCount: expected.failedCount,
              },
              received: { status, ok, writes, mutation, committedCount, failedCount },
            },
          ),
        ],
      };
    }

    return {
      ok: true,
      receipt: Object.freeze({
        contractVersion: AGENT_CONTRACT_VERSION,
        batchOpId: expected.batchOpId,
        toolId,
        status,
        ok,
        actor,
        payloadHash,
        planDigest,
        writes,
        mutation,
        committedCount,
        failedCount,
        items: expected.items,
        code,
        diagnostics: Object.freeze(
          expectArray(obj.diagnostics, "batchReceipt.diagnostics", "agent/invalid-batch").map(
            (entry, index) => {
              const parsed = expectRecord(entry, `batchReceipt.diagnostics[${index}]`, "agent/invalid-batch");
              return diagnostic(
                expectNonEmptyString(
                  parsed.code,
                  `batchReceipt.diagnostics[${index}].code`,
                  "agent/invalid-batch",
                ),
                typeof parsed.message === "string" ? parsed.message : undefined,
                typeof parsed.path === "string" ? parsed.path : undefined,
                isRecord(parsed.details) ? { ...parsed.details } : undefined,
              );
            },
          ),
        ),
      }),
    };
  } catch (error) {
    if (error instanceof AgentContractError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [failureDiagnostic(error.code, error.path, error.message, error.details)],
      };
    }
    return {
      ok: false,
      code: "agent/invalid-batch",
      diagnostics: [failureDiagnostic("agent/invalid-batch", "batchReceipt", "Invalid batch receipt")],
    };
  }
}

// =============================================================================
// Agent recipe authoring
// =============================================================================

/**
 * The only sandbox profile accepted for agent recipes. Structural sandbox
 * (ADR-MAP-07) means recipe data cannot name code, IO or kernel handles.
 */
export interface AgentRecipeSandboxProfile {
  readonly structural: true;
  readonly dynamicCode: false;
  readonly network: false;
  readonly filesystem: false;
  readonly kernelHandles: false;
  readonly ambientContext: false;
}

export const AGENT_RECIPE_SANDBOX: AgentRecipeSandboxProfile = Object.freeze({
  structural: true as const,
  dynamicCode: false as const,
  network: false as const,
  filesystem: false as const,
  kernelHandles: false as const,
  ambientContext: false as const,
});

const SANDBOX_KEYS = [
  "structural",
  "dynamicCode",
  "network",
  "filesystem",
  "kernelHandles",
  "ambientContext",
] as const;

/** Parse and require the exact structural sandbox profile. */
export function parseAgentRecipeSandbox(value: unknown, path = "sandbox"): AgentRecipeSandboxProfile {
  const obj = expectRecord(value, path, "agent/recipe-sandbox");
  rejectUnknownKeys(obj, SANDBOX_KEYS, path, "agent/recipe-sandbox");
  const structural = expectBoolean(obj.structural, `${path}.structural`, "agent/recipe-sandbox");
  const dynamicCode = expectBoolean(obj.dynamicCode, `${path}.dynamicCode`, "agent/recipe-sandbox");
  const network = expectBoolean(obj.network, `${path}.network`, "agent/recipe-sandbox");
  const filesystem = expectBoolean(obj.filesystem, `${path}.filesystem`, "agent/recipe-sandbox");
  const kernelHandles = expectBoolean(obj.kernelHandles, `${path}.kernelHandles`, "agent/recipe-sandbox");
  const ambientContext = expectBoolean(obj.ambientContext, `${path}.ambientContext`, "agent/recipe-sandbox");
  const exact =
    structural === true &&
    dynamicCode === false &&
    network === false &&
    filesystem === false &&
    kernelHandles === false &&
    ambientContext === false;
  if (!exact) {
    fail(
      "agent/recipe-sandbox",
      path,
      "Agent recipes must use the structural no-code/no-IO sandbox profile",
      {
        required: AGENT_RECIPE_SANDBOX,
        received: { structural, dynamicCode, network, filesystem, kernelHandles, ambientContext },
      },
    );
  }
  return AGENT_RECIPE_SANDBOX;
}

/** A recipe already registered in the document/registry snapshot. */
export interface AgentRegisteredRecipe {
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly recipeHash: string;
  readonly trustLevel: TrustLevel;
}

export interface AgentRecipeAuthoringRequest {
  readonly recipe: unknown;
  /** Registered OpDefinitions (including recipe-derived op entries). */
  readonly opRegistry: readonly unknown[];
  readonly sandbox: unknown;
  /** Explicit version pin the caller intends to author/install. */
  readonly pinnedRecipeVersion: number;
  /** Recipe catalog used to validate the identity/version chain. */
  readonly registeredRecipes?: readonly AgentRegisteredRecipe[];
  /** `draft` permits untrusted recipes but never produces a plan. */
  readonly mode?: "draft" | "compile";
}

export interface AgentRecipeAuthoringSuccess {
  readonly ok: true;
  readonly decision: "admitted" | "draft-only";
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly recipeHash: string;
  readonly authoredBy: RecipeAuthorOrigin;
  readonly origin: DefinitionOrigin;
  readonly trustLevel: TrustLevel;
  readonly sandbox: AgentRecipeSandboxProfile;
  readonly opKeys: readonly string[];
  readonly plan: CompiledRecipePlan | null;
  readonly planDigest: string | null;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export interface AgentRecipeAuthoringFailure {
  readonly ok: false;
  readonly code: AgentContractErrorCode;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export type AgentRecipeAuthoringResult =
  | AgentRecipeAuthoringSuccess
  | AgentRecipeAuthoringFailure;

const RECIPE_AUTHORING_KEYS = [
  "recipe",
  "opRegistry",
  "sandbox",
  "pinnedRecipeVersion",
  "registeredRecipes",
  "mode",
] as const;

const REGISTERED_RECIPE_KEYS = ["recipeId", "recipeVersion", "recipeHash", "trustLevel"] as const;

const RECIPE_HASH_PREFIX = "sha256:";
const RECIPE_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

function parseRegisteredRecipe(value: unknown, path: string): AgentRegisteredRecipe {
  const obj = expectRecord(value, path, "agent/recipe-invalid");
  rejectUnknownKeys(obj, REGISTERED_RECIPE_KEYS, path);
  const recipeHash = expectNonEmptyString(obj.recipeHash, `${path}.recipeHash`, "agent/recipe-invalid");
  if (!RECIPE_HASH_PATTERN.test(recipeHash)) {
    fail("agent/recipe-invalid", `${path}.recipeHash`, "recipeHash must be a canonical recipe hash");
  }
  return Object.freeze({
    recipeId: expectNonEmptyString(obj.recipeId, `${path}.recipeId`, "agent/recipe-invalid"),
    recipeVersion: expectPositiveInteger(obj.recipeVersion, `${path}.recipeVersion`, "agent/recipe-invalid"),
    recipeHash,
    trustLevel: expectEnum(
      obj.trustLevel,
      ["builtin", "verified", "untrusted", "revoked"] as const,
      `${path}.trustLevel`,
      "agent/recipe-invalid",
    ),
  });
}

function parseRegisteredRecipes(value: unknown): AgentRegisteredRecipe[] {
  if (value === undefined) return [];
  const raw = expectArray(value, "registeredRecipes", "agent/recipe-invalid");
  const parsed = raw.map((entry, index) => parseRegisteredRecipe(entry, `registeredRecipes[${index}]`));
  const seen = new Set<string>();
  for (const [index, entry] of parsed.entries()) {
    const key = `${entry.recipeId}@${entry.recipeVersion}`;
    if (seen.has(key)) {
      fail(
        "agent/recipe-invalid",
        `registeredRecipes[${index}]`,
        `Duplicate registered recipe ${key}`,
      );
    }
    seen.add(key);
  }
  return parsed;
}

function mapRecipeFailureDetails(error: RecipeContractError): Readonly<Record<string, unknown>> {
  return {
    recipeCode: error.code,
    ...(error.details === undefined ? {} : { recipeDetails: error.details }),
  };
}

function mapRecipeContractError(error: RecipeContractError): AgentContractError {
  switch (error.code) {
    case "recipe/sandbox-escape":
      return new AgentContractError(
        "agent/recipe-sandbox",
        error.path,
        "Recipe data escaped the structural sandbox",
        mapRecipeFailureDetails(error),
      );
    case "recipe/revoked":
      return new AgentContractError(
        "agent/recipe-revoked",
        error.path,
        "A revoked recipe cannot be authored or installed",
        mapRecipeFailureDetails(error),
      );
    case "recipe/trust-rejected":
      return new AgentContractError(
        "agent/recipe-untrusted",
        error.path,
        "An untrusted recipe cannot be compiled",
        mapRecipeFailureDetails(error),
      );
    case "recipe/unknown-op":
      return new AgentContractError(
        "agent/recipe-unknown-op",
        error.path,
        "An agent recipe may only compose registered ops",
        mapRecipeFailureDetails(error),
      );
    case "recipe/registry-pin-missing":
    case "recipe/registry-pin-mismatch":
      return new AgentContractError(
        "agent/recipe-version-pin-mismatch",
        error.path,
        "Recipe registry pins do not match the requested version snapshot",
        mapRecipeFailureDetails(error),
      );
    default:
      return new AgentContractError(
        "agent/recipe-invalid",
        error.path,
        error.message,
        mapRecipeFailureDetails(error),
      );
  }
}

function agentRecipeCodeForDiagnostic(code: string): AgentContractErrorCode {
  switch (code) {
    case "recipe/sandbox-escape":
      return "agent/recipe-sandbox";
    case "recipe/revoked":
      return "agent/recipe-revoked";
    case "recipe/trust-rejected":
      return "agent/recipe-untrusted";
    case "recipe/unknown-op":
      return "agent/recipe-unknown-op";
    case "recipe/registry-pin-missing":
    case "recipe/registry-pin-mismatch":
      return "agent/recipe-version-pin-mismatch";
    default:
      return "agent/recipe-invalid";
  }
}

function checkRegisteredRecipeChain(
  definition: RecipeDefinition,
  registeredRecipes: readonly AgentRegisteredRecipe[],
): void {
  if (registeredRecipes.length === 0) return;
  const existing = registeredRecipes.find((entry) => entry.recipeId === definition.recipeId);
  if (existing === undefined) {
    if (definition.recipeVersion !== 1) {
      fail(
        "agent/recipe-unknown",
        "recipe.recipeVersion",
        "A new recipe version requires a registered prior version with the same recipeId",
        { recipeId: definition.recipeId, recipeVersion: definition.recipeVersion },
      );
    }
    return;
  }
  if (definition.recipeVersion < existing.recipeVersion) {
    fail(
      "agent/recipe-version-pin-mismatch",
      "recipe.recipeVersion",
      "Recipe version cannot move backwards",
      { current: existing.recipeVersion, requested: definition.recipeVersion },
    );
  }
  if (
    definition.recipeVersion === existing.recipeVersion &&
    definition.provenance.recipeHash !== existing.recipeHash
  ) {
    fail(
      "agent/recipe-version-pin-mismatch",
      "recipe.provenance.recipeHash",
      "Re-authoring an existing recipe version must reuse its exact hash",
      { expected: existing.recipeHash, actual: definition.provenance.recipeHash },
    );
  }
}

function authorAgentRecipeInternal(request: unknown): AgentRecipeAuthoringSuccess {
  const obj = expectRecord(request, "authoring", "agent/recipe-invalid");
  rejectUnknownKeys(obj, RECIPE_AUTHORING_KEYS, "authoring");

  const sandbox = parseAgentRecipeSandbox(obj.sandbox);
  const opRegistry = expectArray(obj.opRegistry, "authoring.opRegistry", "agent/recipe-invalid");
  const pinnedRecipeVersion = expectPositiveInteger(
    obj.pinnedRecipeVersion,
    "authoring.pinnedRecipeVersion",
    "agent/recipe-version-pin-mismatch",
  );
  const mode = expectEnum(
    obj.mode === undefined ? "compile" : obj.mode,
    ["draft", "compile"] as const,
    "authoring.mode",
    "agent/recipe-invalid",
  );
  const registeredRecipes = parseRegisteredRecipes(obj.registeredRecipes);

  let ops: OpDefinition[];
  try {
    ops = parseOpRegistry(opRegistry);
  } catch (error) {
    throw new AgentContractError(
      "agent/recipe-invalid",
      "authoring.opRegistry",
      error instanceof Error ? error.message : "Invalid op registry",
    );
  }

  let definition: RecipeDefinition;
  try {
    definition = parseRecipeDefinition(obj.recipe);
  } catch (error) {
    if (error instanceof RecipeContractError) throw mapRecipeContractError(error);
    throw new AgentContractError("agent/recipe-invalid", "authoring.recipe", "Invalid recipe definition");
  }

  if (definition.authoredBy !== "agent" && definition.authoredBy !== "ai") {
    fail(
      "agent/recipe-origin-mismatch",
      "recipe.authoredBy",
      "Agent tooling may only author agent/ai recipes",
      { authoredBy: definition.authoredBy },
    );
  }
  if (definition.provenance.origin !== "agent") {
    fail(
      "agent/recipe-origin-mismatch",
      "recipe.provenance.origin",
      "Agent tooling may only author provenance origin=agent",
      { origin: definition.provenance.origin },
    );
  }
  if (definition.recipeVersion !== pinnedRecipeVersion) {
    fail(
      "agent/recipe-version-pin-mismatch",
      "recipe.recipeVersion",
      "Recipe version does not match the explicit pin",
      { pinnedRecipeVersion, recipeVersion: definition.recipeVersion },
    );
  }
  if (definition.provenance.trustLevel === "revoked") {
    fail("agent/recipe-revoked", "recipe.provenance.trustLevel", "A revoked recipe cannot be authored");
  }

  checkRegisteredRecipeChain(definition, registeredRecipes);

  const opsByKey = new Map(ops.map((op) => [opRegistryKey(op.opType, op.opVersion), op]));
  if (opsByKey.size === 0) {
    fail("agent/recipe-invalid", "authoring.opRegistry", "At least one registered op is required");
  }
  const opKeys: string[] = [];
  for (const [index, step] of definition.steps.entries()) {
    const opKey = opRegistryKey(step.opType, step.opVersion);
    const op = opsByKey.get(opKey);
    if (op === undefined) {
      fail(
        "agent/recipe-unknown-op",
        `recipe.steps[${index}]`,
        `Step ${step.stepId} names unregistered op ${opKey}`,
        { opKey, stepId: step.stepId },
      );
    }
    const pin = definition.registryPins[opKey];
    if (pin === undefined) {
      fail(
        "agent/recipe-version-pin-mismatch",
        `recipe.steps[${index}]`,
        `Step ${step.stepId} is not pinned to ${opKey}`,
        { opKey, stepId: step.stepId },
      );
    }
    const actualPin = computeOpContractHash(op);
    if (pin !== actualPin) {
      fail(
        "agent/recipe-version-pin-mismatch",
        `recipe.steps[${index}]`,
        `Step ${step.stepId} pin does not match the registered op contract`,
        { opKey, stepId: step.stepId, pinned: pin, actual: actualPin },
      );
    }
    opKeys.push(opKey);
  }
  const sortedOpKeys = [...new Set(opKeys)].sort();

  if (mode === "draft") {
    return Object.freeze({
      ok: true,
      decision: "draft-only",
      recipeId: definition.recipeId,
      recipeVersion: definition.recipeVersion,
      recipeHash: definition.provenance.recipeHash,
      authoredBy: definition.authoredBy,
      origin: definition.provenance.origin,
      trustLevel: definition.provenance.trustLevel,
      sandbox,
      opKeys: Object.freeze(sortedOpKeys),
      plan: null,
      planDigest: null,
      diagnostics: [],
    });
  }

  const compiled = compileRecipe(obj.recipe, opRegistry);
  if (compiled.ok === false || compiled.plan === undefined || compiled.planDigest === undefined) {
    const first = compiled.diagnostics[0];
    const code = agentRecipeCodeForDiagnostic(first?.code ?? "recipe/invalid-definition");
    throw new AgentContractError(
      code,
      first?.path ?? "recipe",
      first?.message ?? "Recipe compilation failed",
      { recipeCode: first?.code ?? null },
    );
  }

  return Object.freeze({
    ok: true,
    decision: "admitted",
    recipeId: definition.recipeId,
    recipeVersion: definition.recipeVersion,
    recipeHash: definition.provenance.recipeHash,
    authoredBy: definition.authoredBy,
    origin: definition.provenance.origin,
    trustLevel: definition.provenance.trustLevel,
    sandbox,
    opKeys: Object.freeze(sortedOpKeys),
    plan: compiled.plan,
    planDigest: compiled.planDigest,
    diagnostics: [],
  });
}

/**
 * Admit an agent-authored recipe.
 *
 * - Origin/author kind must be `agent`; user/external recipes are rejected.
 * - The structural sandbox profile and recipe data sandbox must both hold.
 * - The explicit `pinnedRecipeVersion` must match the definition.
 * - Every step must resolve to a registered op with an exact registry pin.
 * - `compile` (default) requires a `verified`, non-revoked recipe and returns
 *   the compiled plan; `draft` permits untrusted recipes but returns no plan.
 */
export function authorAgentRecipe(request: unknown): AgentRecipeAuthoringResult {
  try {
    return authorAgentRecipeInternal(request);
  } catch (error) {
    if (error instanceof AgentContractError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [failureDiagnostic(error.code, error.path, error.message, error.details)],
      };
    }
    if (error instanceof RecipeContractError) {
      const mapped = mapRecipeContractError(error);
      return {
        ok: false,
        code: mapped.code,
        diagnostics: [failureDiagnostic(mapped.code, mapped.path, mapped.message, mapped.details)],
      };
    }
    return {
      ok: false,
      code: "agent/recipe-invalid",
      diagnostics: [failureDiagnostic("agent/recipe-invalid", "authoring", "Invalid agent recipe authoring request")],
    };
  }
}

/** True when a recipe hash is a canonical `sha256:` recipe hash. */
export function isAgentRecipeHash(value: unknown): value is string {
  return typeof value === "string" && RECIPE_HASH_PATTERN.test(value);
}

/** Prefix used by canonical recipe hashes (re-exported for agent checks). */
export const AGENT_RECIPE_HASH_PREFIX = RECIPE_HASH_PREFIX;
