/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * op DSL v1（RW2-T5）：FeatureOp 链 ↔ 可读 DSL 双向序列化——「KCL 等价物」第一步。
 * 定位=序列化格式而非语言（spec 裁决#1）：每行一 op，既是人审 diff 载体也是 AI 生成目标表示。
 *
 * DSL 形态（v1）：
 *   op <kind> [featureType] {json payload} [// 注释]
 * - kind：FeatureOp 判别联合的 12 分支判别键；
 * - featureType：仅 insertFeature 接受（必填）；updateParams 的参数 schema 双键定位
 *   （kind+featureType）由服务端按 featureId 解析，DSL 层不重复承载（往返恒等不丢信息）；
 * - payload：insertFeature 缺省直接为 params 对象；携带 targetBodyId（B6 M-A3.2a）时
 *   为 `{params,targetBodyId}` 包装（旧文本零漂移）；其余 kind 为 op 除
 *   kind/featureType 外全部字段的 JSON（紧凑单行）；
 * - 注释：`//` 后内容解析即丢弃、发射不产注释——往返只对 op 语义恒等（选型记录见 RW2-T5 报告）；
 *   剥离须字符串感知（JSON 字符串值内的 // 不视为注释起点）。
 *
 * 恒等契约：
 * - 发射端 JSON.stringify(params) 恒写 op 对象已携带的全部键（含 schema 默认值如 fillet 的
 *   propagateSmooth:true）——防「序列化→zod parse（.default 补全/未知键剥离）→再序列化」不恒等；
 * - 解析端结构校验（kind 白名单/featureType 白名单/字段形态/纯对象 payload），未知键剥离即规范化
 *   （对齐 zod 非严格对象语义）；params 深层校验不在本层——经 validate 注入（私有仓
 *   FeatureTypeRegistry 的 zod schema 由 modeling-server 侧接线，shared 包不依赖 zod）。
 *
 * M6-a v1.6 同步：insertSketch 增可选 plane（SketchPlaneDto：origin/normal/xDir 三向量，世界系米制）——
 * 发射端恒写已携带的 plane，解析端按形态校验后透传（缺省不带，保持旧 DSL 文本逐字稳定）。
 * v1.71（ADR-0020）同步：updateVariables（变量表整表覆写）——发射/解析
 * `{variables:[{id,name,expression}]}`；变量名合法/唯一/表达式可求值/无循环属服务端
 * 语义门禁，DSL 层只做结构校验（三键 string）。
 * v1.72（ADR-0020 S3）同步：变量可选 `type`（四值联合）/`description`（string）随
 * updateVariables 发射与解析往返；未知键仍剥离。
 * v1.88（R1-FIX）同步：insertFeature/updateParams 的写者声明 `paramsVersion?:1|2`
 * 与 `paramsDigest?:string` 发射/解析往返。insertFeature 使用
 * `{params,targetBodyId?,targetBodyIds?,paramsVersion?,paramsDigest?}` 包装；
 * updateParams 为 `{featureId,params,paramsVersion?,paramsDigest?}`。这两个 op 的
 * 顶层键采用白名单 fail-closed（拼错/未知键不再静默剥离）；`paramsDigest` 必须是
 * canonical `sha256:<64 lowercase hex>` 且仅在显式 `paramsVersion=2` 时合法。
 * 其余 kind 保持既有未知键剥离语义。
 */
import { isParamsDigest } from "./modeling/params-envelope.js";
import type {
  FeatureOp, FeatureParams, LubanFeatureType, SketchExternalRef, SketchExternalReferenceDto,
  SketchExternalRefKind, VariableType,
} from "./rpc/LubanFeatureRpcInterface.js";

/** 注入校验器（zod 接线位）：逐 op 调用，可抛错拒收或返回规范化 op（如 .default 补全）。 */
export type OpDslValidator = (op: FeatureOp, index: number) => FeatureOp;
export interface OpDslParseOptions { validate?: OpDslValidator }

/** DSL 解析错误：带 1 基行号（人审 diff 定位）。 */
export class OpDslParseError extends Error {
  public constructor(public readonly lineNo: number, message: string) {
    super(`第 ${lineNo} 行: ${message}`);
    this.name = "OpDslParseError";
  }
}

// 白名单必须覆盖 LubanFeatureType 全集。历史上多次漏同步（revolve、booleanBodies、draft）；
// 2026-11-04 由 ops 测试用 `Record<LubanFeatureType, true>` 编译期穷举 + DSL 往返锁死，
// 新增类型若未同步会直接红。长期目标：由单一 schema 生成，禁止本数组手写。
const FEATURE_TYPES: readonly LubanFeatureType[] = [
  "extrude", "booleanAdd", "booleanSubtract", "fillet", "chamfer", "shell",
  "revolve", "loft", "sweep", "mirror", "pattern", "booleanBodies",
  "hole", "cPlane", "faceExtrude", "featurePattern", "featureMirror", "transform", "splitPart", "moveFace",
  // v1.82（ADR-0021 / AX-01）：draft 独立拔模；补齐 21/21（ADR-G2-01 §1.1 登记缺口）。
  "draft",
  // v1.88（ADR-0026 Phase 3）：twistExtrude 扭转拉伸。
  "twistExtrude",
];
const OP_KINDS: readonly FeatureOp["kind"][] = [
  "insertFeature", "updateParams", "deleteFeature", "setFeatureSuppressed", "reorderFeature",
  "updateSketchConstraint", "insertSketch", "updateSketch", "deleteSketch", "updateVariables",
  "undo", "redo",
];
const OP_KIND_SET = new Set<string>(OP_KINDS);
/** v1.72（ADR-0020 S3）：变量类型四值（与 shared `VariableType` 同步；DSL 层只做结构校验）。 */
const VARIABLE_TYPES: readonly VariableType[] = ["length", "angle", "number", "any"];
/** v1.85（S1）：外部引用语义种类（与 shared `SketchExternalRefKind` 同步；DSL 层只做结构校验）。 */
const EXTERNAL_REF_KINDS: readonly SketchExternalRefKind[] = ["project", "projectEndpoint", "pierce", "intersect", "silhouette"];
/** v1.88（R1-FIX）：v2 写者声明只允许出现在这两个 params op 的顶层。 */
const INSERT_FEATURE_PAYLOAD_KEYS: readonly string[] = [
  "params", "targetBodyId", "targetBodyIds", "paramsVersion", "paramsDigest",
];
const UPDATE_PARAMS_PAYLOAD_KEYS: readonly string[] = [
  "featureId", "params", "paramsVersion", "paramsDigest",
];

// =============================================================================
// 发射（op 链 → DSL 文本）
// =============================================================================

/** FeatureOp 链 → DSL 文本（每行一 op，\n 连接；空链 → 空串）。 */
export function opsToDsl(ops: FeatureOp[]): string {
  return ops.map(opToLine).join("\n");
}

function opToLine(op: FeatureOp): string {
  switch (op.kind) {
    case "insertFeature": {
      // B6 M-A3.2a：N>1 显式目标与 params 同载；缺省保持旧裸 params 文本（零漂移）。
      // v1.65：多目标 targetBodyIds 同包装；与 targetBodyId 互斥（构造侧强类型，解析侧也拒）。
      // v1.88（R1-FIX）：paramsVersion/paramsDigest 写者声明同包装恒写；仅声明本身也使用包装，
      // 保证解析端不把声明误当 params 字段。
      const hasTarget = op.targetBodyId !== undefined || op.targetBodyIds !== undefined;
      const hasDeclaration = op.paramsVersion !== undefined || op.paramsDigest !== undefined;
      if (!hasTarget && !hasDeclaration)
        return `op insertFeature ${op.featureType} ${JSON.stringify(op.params)}`;
      const payload: Record<string, unknown> = { params: op.params };
      if (op.targetBodyId !== undefined)
        payload.targetBodyId = op.targetBodyId;
      if (op.targetBodyIds !== undefined)
        payload.targetBodyIds = op.targetBodyIds;
      if (op.paramsVersion !== undefined)
        payload.paramsVersion = op.paramsVersion;
      if (op.paramsDigest !== undefined)
        payload.paramsDigest = op.paramsDigest;
      return `op insertFeature ${op.featureType} ${JSON.stringify(payload)}`;
    }
    case "updateParams": {
      // v1.88（R1-FIX）：v2 写者声明存在时追加同层键；缺省保持旧文本逐字稳定。
      const payload: Record<string, unknown> = { featureId: op.featureId, params: op.params };
      if (op.paramsVersion !== undefined)
        payload.paramsVersion = op.paramsVersion;
      if (op.paramsDigest !== undefined)
        payload.paramsDigest = op.paramsDigest;
      return `op updateParams ${JSON.stringify(payload)}`;
    }
    case "deleteFeature":
      return `op deleteFeature ${JSON.stringify(op.targetBodyId === undefined
        ? { featureId: op.featureId }
        : { featureId: op.featureId, targetBodyId: op.targetBodyId })}`;
    case "setFeatureSuppressed":
      return `op setFeatureSuppressed ${JSON.stringify({ featureId: op.featureId, suppressed: op.suppressed })}`;
    case "reorderFeature":
      return `op reorderFeature ${JSON.stringify({ featureId: op.featureId, to: op.to })}`;
    case "updateSketchConstraint":
      return `op updateSketchConstraint ${JSON.stringify({ sketchId: op.sketchId, constraintId: op.constraintId, value: op.value })}`;
    case "insertSketch": {
      // M6-a v1.6：plane 为可选声明字段——携带时恒写（往返恒等），缺省时保持旧文本形态。
      // v1.35：projections 同口径（ADR-0009 切片 1a）；v1.85：externalRefs 同口径（S1）。
      const payload: Record<string, unknown> = { entities: op.entities, constraints: op.constraints };
      if (op.plane !== undefined)
        payload.plane = op.plane;
      if (op.projections !== undefined)
        payload.projections = op.projections;
      if (op.externalRefs !== undefined)
        payload.externalRefs = op.externalRefs;
      return `op insertSketch ${JSON.stringify(payload)}`;
    }
    case "updateSketch": {
      // v1.85（S1）：externalRefs 携带时恒写；缺省保持旧文本逐字稳定。
      const payload: Record<string, unknown> = { sketchId: op.sketchId, entities: op.entities, constraints: op.constraints };
      if (op.externalRefs !== undefined)
        payload.externalRefs = op.externalRefs;
      return `op updateSketch ${JSON.stringify(payload)}`;
    }
    case "deleteSketch":
      return `op deleteSketch ${JSON.stringify({ sketchId: op.sketchId })}`;
    case "updateVariables":
      // v1.71（ADR-0020）：整表覆写——逐字发射 {variables:[{id,name,expression}]}。
      return `op updateVariables ${JSON.stringify({ variables: op.variables })}`;
    case "undo":
      return "op undo {}";
    case "redo":
      return "op redo {}";
  }
}

// =============================================================================
// 解析（DSL 文本 → op 链）
// =============================================================================

/** DSL 文本 → FeatureOp 链。空行/整行注释跳过；结构非法抛 OpDslParseError（带行号）。 */
export function dslToOps(dsl: string, options?: OpDslParseOptions): FeatureOp[] {
  const ops: FeatureOp[] = [];
  const lines = dsl.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = stripComment(lines[i]).trim();
    if (line === "")
      continue;
    const op = parseLine(line, i + 1);
    ops.push(options?.validate ? options.validate(op, ops.length) : op);
  }
  return ops;
}

/** 注释剥离（字符串感知：JSON 字符串值内的 // 与转义引号不参与判定）。 */
function stripComment(line: string): string {
  let inString = false;
  for (let i = 0; i < line.length - 1; i++) {
    const ch = line[i];
    if (inString) {
      if (ch === "\\") { i++; continue; }
      if (ch === "\"") inString = false;
      continue;
    }
    if (ch === "\"") { inString = true; continue; }
    if (ch === "/" && line[i + 1] === "/") return line.slice(0, i);
  }
  return line;
}

function parseLine(line: string, lineNo: number): FeatureOp {
  if (!line.startsWith("op") || (line.length > 2 && !/\s/.test(line[2])))
    throw new OpDslParseError(lineNo, `行须以 "op <kind>" 开头: ${line}`);
  let rest = line.slice(2).trimStart();
  const kindEnd = rest.search(/\s/);
  const kind = kindEnd === -1 ? rest : rest.slice(0, kindEnd);
  if (!OP_KIND_SET.has(kind))
    throw new OpDslParseError(lineNo, `未知 op kind: ${kind}`);
  rest = kindEnd === -1 ? "" : rest.slice(kindEnd).trimStart();
  // featureType 令牌：仅当下一个令牌非 { 起始时取（insertFeature 必填，其余 kind 携带即拒收）
  let featureType: string | undefined;
  if (rest !== "" && rest[0] !== "{") {
    const ftEnd = rest.search(/\s/);
    featureType = ftEnd === -1 ? rest : rest.slice(0, ftEnd);
    rest = ftEnd === -1 ? "" : rest.slice(ftEnd).trimStart();
  }
  if (rest === "" || rest[0] !== "{")
    throw new OpDslParseError(lineNo, `payload 须为单行 {...} JSON: ${line}`);
  let payload: unknown;
  try {
    payload = JSON.parse(rest);
  } catch {
    throw new OpDslParseError(lineNo, `payload 不是合法 JSON: ${rest.slice(0, 100)}`);
  }
  if (!isPlainObject(payload))
    throw new OpDslParseError(lineNo, "payload 须为 JSON 对象（非数组/标量/null）");
  return buildOp(lineNo, kind as FeatureOp["kind"], featureType, payload);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 逐 kind 结构校验 + 规范化（未知键剥离，对齐 zod 非严格对象语义；只保留声明字段）。 */
function buildOp(lineNo: number, kind: FeatureOp["kind"], featureType: string | undefined, p: Record<string, unknown>): FeatureOp {
  const err = (msg: string): OpDslParseError => new OpDslParseError(lineNo, `${kind}: ${msg}`);
  const asStr = (v: unknown, name: string): string => {
    if (typeof v !== "string") throw err(`${name} 须为 string`);
    return v;
  };
  const asNum = (v: unknown, name: string): number => {
    if (typeof v !== "number" || !Number.isFinite(v)) throw err(`${name} 须为 number`);
    return v;
  };
  const asBool = (v: unknown, name: string): boolean => {
    if (typeof v !== "boolean") throw err(`${name} 须为 boolean`);
    return v;
  };
  const asArr = (v: unknown, name: string): unknown[] => {
    if (!Array.isArray(v)) throw err(`${name} 须为数组`);
    return v;
  };
  const asObj = (v: unknown, name: string): Record<string, unknown> => {
    if (!isPlainObject(v)) throw err(`${name} 须为对象`);
    return v;
  };
  /** M6-a v1.6：SketchPlaneDto 向量形态（{x,y,z} 全 number；世界系米制，深层正交性归内核/服务端裁决） */
  const asVec3 = (v: unknown, name: string): { x: number; y: number; z: number } => {
    const o = asObj(v, name);
    return { x: asNum(o.x, `${name}.x`), y: asNum(o.y, `${name}.y`), z: asNum(o.z, `${name}.z`) };
  };
  const noFeatureType = (): void => {
    if (featureType !== undefined) throw err("featureType 令牌仅 insertFeature 接受");
  };
  /** v1.85（S1）：枚举形态校验（未知值拒收，不静默落为字符串）。 */
  const asEnum = <T extends string>(v: unknown, name: string, values: readonly T[]): T => {
    const value = asStr(v, name);
    if (!(values as readonly string[]).includes(value))
      throw err(`${name} 非法: ${value}（须为 ${values.join("/")}）`);
    return value as T;
  };
  /** v1.85（S1）：持久拓扑 id（nodeId/entityId 双 number）。 */
  const asTopologyRef = (v: unknown, name: string): { nodeId: number; entityId: number } => {
    const o = asObj(v, name);
    return { nodeId: asNum(o.nodeId, `${name}.nodeId`), entityId: asNum(o.entityId, `${name}.entityId`) };
  };
  /** v1.85（S1）：`SketchExternalRef` 三分支结构校验（source.kind 3 值；分支专属键）。 */
  const asExternalRefSource = (v: unknown, name: string): SketchExternalRef => {
    const o = asObj(v, name);
    const sourceKind = asEnum(o.kind, `${name}.kind`, ["sketchEntity", "bodyEdge", "bodyFace"] as const);
    switch (sourceKind) {
      case "sketchEntity":
        return {
          kind: sourceKind,
          sketchId: asStr(o.sketchId, `${name}.sketchId`),
          entityId: asNum(o.entityId, `${name}.entityId`),
          ...(o.part === undefined ? {} : {
            part: asEnum(o.part, `${name}.part`, ["curve", "start", "end", "center"] as const),
          }),
        };
      case "bodyEdge":
        return {
          kind: sourceKind,
          bodyId: asStr(o.bodyId, `${name}.bodyId`),
          topologyRef: asTopologyRef(o.topologyRef, `${name}.topologyRef`),
          ...(o.part === undefined ? {} : {
            part: asEnum(o.part, `${name}.part`, ["curve", "start", "end"] as const),
          }),
        };
      case "bodyFace":
        return {
          kind: sourceKind,
          bodyId: asStr(o.bodyId, `${name}.bodyId`),
          topologyRef: asTopologyRef(o.topologyRef, `${name}.topologyRef`),
          ...(o.loops === undefined ? {} : {
            loops: asEnum(o.loops, `${name}.loops`, ["outer", "all"] as const),
          }),
        };
    }
  };
  /** v1.85（S1）：`SketchExternalReferenceDto` 结构校验（id/kind/entityIds + 可选键保形）。 */
  const asExternalRef = (v: unknown, name: string): SketchExternalReferenceDto => {
    const o = asObj(v, name);
    let options: SketchExternalReferenceDto["options"];
    if (o.options !== undefined) {
      const rawOptions = asObj(o.options, `${name}.options`);
      options = rawOptions.silhouette === undefined ? {} : {
        silhouette: asEnum(rawOptions.silhouette, `${name}.options.silhouette`, ["aligned", "antiAligned", "outer", "inner"] as const),
      };
    }
    return {
      id: asNum(o.id, `${name}.id`),
      kind: asEnum(o.kind, `${name}.kind`, EXTERNAL_REF_KINDS),
      source: asExternalRefSource(o.source, `${name}.source`),
      entityIds: asArr(o.entityIds, `${name}.entityIds`).map((id, index) => asNum(id, `${name}.entityIds[${index}]`)),
      ...(o.localEntityId === undefined ? {} : { localEntityId: asNum(o.localEntityId, `${name}.localEntityId`) }),
      ...(options === undefined ? {} : { options }),
      ...(o.construction === undefined ? {} : { construction: asBool(o.construction, `${name}.construction`) }),
    };
  };
  /** v1.35 旧分支 `{sourceSketchId,sourceEntityId}` 与 v1.85 新分支 `{source}` 互斥。 */
  const asProjectionRequest = (v: unknown, name: string): unknown => {
    const o = asObj(v, name);
    const entityId = asNum(o.entityId, `${name}.entityId`);
    if (o.source !== undefined) {
      if (o.sourceSketchId !== undefined || o.sourceEntityId !== undefined)
        throw err(`${name}: source 与 sourceSketchId/sourceEntityId 互斥`);
      return { entityId, source: asExternalRefSource(o.source, `${name}.source`) };
    }
    return {
      sourceSketchId: asStr(o.sourceSketchId, `${name}.sourceSketchId`),
      sourceEntityId: asNum(o.sourceEntityId, `${name}.sourceEntityId`),
      entityId,
    };
  };
  /** v1.88（R1-FIX）：白名单 fail-closed（拼错的 v2/目标键不得被静默剥离）。 */
  const rejectUnknownPayloadKeys = (o: Record<string, unknown>, allowed: readonly string[], name: string): void => {
    for (const key of Object.keys(o)) {
      if (!allowed.includes(key))
        throw err(`${name} 未知键: ${key}`);
    }
  };
  /** v1.88（R1-FIX）：paramsVersion 仅 1|2；paramsDigest 仅 canonical 且必须显式 version=2。 */
  const readParamsDeclaration = (o: Record<string, unknown>): {
    paramsVersion?: 1 | 2;
    paramsDigest?: string;
  } => {
    let paramsVersion: 1 | 2 | undefined;
    if (o.paramsVersion !== undefined) {
      if (o.paramsVersion !== 1 && o.paramsVersion !== 2)
        throw err(`paramsVersion 非法: ${JSON.stringify(o.paramsVersion)}（须为 1|2）`);
      paramsVersion = o.paramsVersion;
    }
    let paramsDigest: string | undefined;
    if (o.paramsDigest !== undefined) {
      if (!isParamsDigest(o.paramsDigest))
        throw err("paramsDigest 须为 sha256:<64 lowercase hex>");
      if (paramsVersion !== 2)
        throw err("paramsDigest 仅 paramsVersion=2 时合法（digest 存在要求显式 version=2）");
      paramsDigest = o.paramsDigest;
    }
    return {
      ...(paramsVersion === undefined ? {} : { paramsVersion }),
      ...(paramsDigest === undefined ? {} : { paramsDigest }),
    };
  };

  switch (kind) {
    case "insertFeature": {
      if (featureType === undefined)
        throw err("须带 featureType（双键 kind+featureType 定位 schema）");
      if (!FEATURE_TYPES.includes(featureType as LubanFeatureType))
        throw err(`未知 featureType: ${featureType}（合法: ${FEATURE_TYPES.join("/")}）`);
      // B6 M-A3.2a：带 target 的包装 payload（{params,targetBodyId}）；缺省裸 params。
      // v1.65：targetBodyIds 数组；与 targetBodyId 同时出现必须拒收。
      // v1.88（R1-FIX）：v2 声明与 target 一样只允许在包装 payload 顶层；包装键白名单 fail-closed。
      let targetBodyId: string | undefined;
      let targetBodyIds: string[] | undefined;
      let paramsVersion: 1 | 2 | undefined;
      let paramsDigest: string | undefined;
      let params: Record<string, unknown>;
      if ("params" in p) {
        rejectUnknownPayloadKeys(p, INSERT_FEATURE_PAYLOAD_KEYS, "insertFeature 包装 payload");
        targetBodyId = p.targetBodyId === undefined ? undefined : asStr(p.targetBodyId, "targetBodyId");
        if (p.targetBodyIds !== undefined) {
          if (!Array.isArray(p.targetBodyIds) || p.targetBodyIds.length === 0)
            throw err("targetBodyIds 必须是非空字符串数组");
          targetBodyIds = p.targetBodyIds.map((value) => asStr(value, "targetBodyIds[]"));
          if (new Set(targetBodyIds).size !== targetBodyIds.length)
            throw err("targetBodyIds 不得重复");
          if (targetBodyId !== undefined)
            throw err("targetBodyId 与 targetBodyIds 互斥");
        }
        ({ paramsVersion, paramsDigest } = readParamsDeclaration(p));
        params = asObj(p.params, "params");
      } else {
        if (p.targetBodyId !== undefined || p.targetBodyIds !== undefined
          || p.paramsVersion !== undefined || p.paramsDigest !== undefined)
          throw err("insertFeature 的 target/v2 声明须使用 {params,...} 包装 payload");
        params = p;
      }
      return {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- validated against the white-list above; ESLint type-info disagrees with tsc
        kind, featureType: featureType as LubanFeatureType, params: params as unknown as FeatureParams,
        ...(targetBodyId === undefined ? {} : { targetBodyId }),
        ...(targetBodyIds === undefined ? {} : { targetBodyIds }),
        ...(paramsVersion === undefined ? {} : { paramsVersion }),
        ...(paramsDigest === undefined ? {} : { paramsDigest }),
      };
    }
    case "updateParams": {
      noFeatureType();
      // v1.88（R1-FIX）：顶层键白名单 fail-closed；v2 声明与 params 同层。
      rejectUnknownPayloadKeys(p, UPDATE_PARAMS_PAYLOAD_KEYS, "updateParams payload");
      const declaration = readParamsDeclaration(p);
      return {
        kind,
        featureId: asStr(p.featureId, "featureId"),
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- structurally validated payload
        params: asObj(p.params, "params") as unknown as FeatureParams,
        ...declaration,
      };
    }
    case "deleteFeature": {
      noFeatureType();
      const targetBodyId = p.targetBodyId === undefined ? undefined : asStr(p.targetBodyId, "targetBodyId");
      return {
        kind, featureId: asStr(p.featureId, "featureId"),
        ...(targetBodyId === undefined ? {} : { targetBodyId }),
      };
    }
    case "setFeatureSuppressed":
      noFeatureType();
      return { kind, featureId: asStr(p.featureId, "featureId"), suppressed: asBool(p.suppressed, "suppressed") };
    case "reorderFeature":
      noFeatureType();
      return { kind, featureId: asStr(p.featureId, "featureId"), to: asNum(p.to, "to") };
    case "updateSketchConstraint":
      noFeatureType();
      return { kind, sketchId: asStr(p.sketchId, "sketchId"), constraintId: asNum(p.constraintId, "constraintId"), value: asNum(p.value, "value") };
    case "insertSketch": {
      noFeatureType();
      const entities = asArr(p.entities, "entities");
      const constraints = asArr(p.constraints, "constraints");
      const plane = p.plane === undefined ? undefined : asObj(p.plane, "plane");
      const projections = p.projections === undefined ? undefined : asArr(p.projections, "projections");
      const externalRefs = p.externalRefs === undefined
        ? undefined
        : asArr(p.externalRefs, "externalRefs").map((raw, index) => asExternalRef(raw, `externalRefs[${index}]`));
      if (plane === undefined && projections === undefined && externalRefs === undefined)
        return { kind, entities, constraints } as unknown as FeatureOp;
      return {
        kind, entities, constraints,
        ...(plane === undefined ? {} : {
          // M6-a v1.6：plane 为声明字段（不再按未知键剥离），形态校验后透传
          plane: { origin: asVec3(plane.origin, "plane.origin"), normal: asVec3(plane.normal, "plane.normal"), xDir: asVec3(plane.xDir, "plane.xDir") },
        }),
        ...(projections === undefined ? {} : {
          // v1.35 旧分支 + v1.85 新 source 分支（结构校验后透传）
          projections: projections.map((raw, index) => asProjectionRequest(raw, `projections[${index}]`)),
        }),
        ...(externalRefs === undefined ? {} : { externalRefs }),
      } as unknown as FeatureOp;
    }
    case "updateSketch": {
      noFeatureType();
      const externalRefs = p.externalRefs === undefined
        ? undefined
        : asArr(p.externalRefs, "externalRefs").map((raw, index) => asExternalRef(raw, `externalRefs[${index}]`));
      return {
        kind, sketchId: asStr(p.sketchId, "sketchId"),
        entities: asArr(p.entities, "entities"), constraints: asArr(p.constraints, "constraints"),
        ...(externalRefs === undefined ? {} : { externalRefs }),
      } as unknown as FeatureOp;
    }
    case "deleteSketch":
      noFeatureType();
      return { kind, sketchId: asStr(p.sketchId, "sketchId") };
    case "updateVariables": {
      // v1.71（ADR-0020）：变量表整表覆写——逐项校验 {id,name,expression} 三 string 键，
      // 未知键剥离（对齐 zod 非严格对象语义）；名称合法性/唯一性/循环归服务端求值门禁。
      // v1.72（S3）：可选 type（四值联合）/description（string）随表往返；同样剥离未声明键。
      noFeatureType();
      const variables = asArr(p.variables, "variables").map((raw, index) => {
        const item = asObj(raw, `variables[${index}]`);
        const type = item.type === undefined ? undefined : asStr(item.type, `variables[${index}].type`);
        if (type !== undefined && !VARIABLE_TYPES.includes(type as VariableType))
          throw err(`variables[${index}].type 非法: ${type}（须为 ${VARIABLE_TYPES.join("/")}）`);
        const description = item.description === undefined
          ? undefined
          : asStr(item.description, `variables[${index}].description`);
        return {
          id: asStr(item.id, `variables[${index}].id`),
          name: asStr(item.name, `variables[${index}].name`),
          expression: asStr(item.expression, `variables[${index}].expression`),
          ...(type === undefined ? {} : { type: type as VariableType }),
          ...(description === undefined ? {} : { description }),
        };
      });
      return { kind, variables };
    }
    case "undo":
    case "redo":
      noFeatureType();
      return { kind };  // payload 未知键剥离（规范化语义）
  }
}
