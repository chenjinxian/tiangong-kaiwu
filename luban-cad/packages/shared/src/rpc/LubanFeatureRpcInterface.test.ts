/* eslint-disable sort-imports, no-duplicate-imports -- 导入成员/值类型分列按契约版本分组（v1.x 注释锚定） */
import { RpcInterface } from "@itwin/core-common";
import { describe, expect, it, expectTypeOf } from "vitest";
import { LubanFeatureRpcInterface } from "./LubanFeatureRpcInterface.js";
import type {
  LubanFeatureType,
  ExtrudeParams,
  FeatureBooleanOperation,
  LubanTopologyId,
  FilletEdgeRef,
  FilletParams,
  ChamferParams,
  ShellParams,
  FeatureParams,
  FeatureOp,
  PreviewResult,
  FeatureTreeEntry,
  // v1.70（Onshape 树内联重命名）
  RenameResult,
  // v1.71（ADR-0020：表达式 + 变量）
  VariableDto,
  // v1.72（ADR-0020 S3：变量类型/说明）
  VariableType,
  FeatureFormField,
  FeatureFormFieldKind,
  FeatureFormModelEntry,
  FeatureFormModel,
  // M3-b v1.2
  SketchEntityDto,
  SketchConstraintDto,
  SketchPointDto,
  SketchSolveStatusDto,
  SketchSolveStateDto,
  SketchDto,
  SketchSummaryDto,
  // M6-a v1.6
  SketchRegionDto,
  SketchPlaneDto,
  // v1.35（ADR-0009 切片 1a）
  SketchProjectedMarker,
  // v1.85（草图外部引用 S1：模型边/面源 + externalRefs + 投影状态）
  SketchExternalRef,
  SketchExternalRefKind,
  SketchExternalReferenceDto,
  SketchProjectionRequest,
  SketchProjectionErrorCode,
  SketchProjectionStatusDto,
  // M6-b v1.7（T2）；v1.90 C3 revolve additive
  RevolveParams,
  RevolveAxisRefV2,
  // M7 v1.10
  BooleanParams,
  // B2 v1.11
  LoftParams,
  // B3 v1.12；v1.90 C3 sweep additive
  SweepParams,
  SweepPathRefV2,
  // v1.87（Task 2.3：sweep 世界系路径 path；pathSketchId XOR path）
  SweepPathPoint,
  SweepPathSpec,
  SweepParamsBySketch,
  SweepParamsByPath,
  // v1.88（ADR-0026 Phase 3：twistExtrude 扭转拉伸）
  TwistExtrudeParams,
  // B4 v1.13
  MirrorParams,
  MoveFaceParams,
  DraftParams,
  MirrorPlaneLine,
  // B5 v1.14
  PatternParams,
  PatternSecondDirection,
  // B6 M-A3.1 v1.15
  BodyRef,
  BodyInfo,
  // B6 M-A4.1 v1.16
  BooleanBodiesParams,
  // B-model P2.2 v1.18
  PartStudioInfo,
  // Tutorial 2 v1.19
  SketchSubEntityRef,
  MassPropertiesDto,
  HoleParams,
  HoleVertexRef,
  HolePositionRefV2,
  // v1.90 C3 extrude upToVertex additive
  ExtrudeVertexRefV2,
  // v1.29
  CPlaneParams,
  FaceExtrudeParams,
  FaceExtrudeSplitLine,
  FeaturePatternParams,
  FeatureMirrorParams,
  PatternAxisLine,
  CPlaneReference,
  // v1.36（ADR-0010 切片 1）
  TransformParams,
  SplitPartParams,
  FeaturePatternSecondDirection,
} from "./LubanFeatureRpcInterface.js";
// v1.88（ADR-MAP-16）：v2 additive 字段引用 canonical modeling 契约与严格解析器。
import type {
  BodyId, DocumentToken, FeatureInstanceId, PartId, RegionId, SketchEntityId, SketchId, SketchVertexId, StableId,
} from "../modeling/identity.js";
import {
  isCanonicalStableId,
  parseFeatureInstanceId,
  parsePersistentRef,
  PersistentRefError,
  type EdgeRef,
  type FaceRef,
  type PersistedRefScope,
  type RegionRef,
} from "../modeling/identity.js";
import {
  buildParamsEnvelope,
  parseParamsEnvelope,
  ParamsEnvelopeError,
} from "../modeling/params-envelope.js";
import { classifySketchParamsVersion, type SketchVertexRole } from "../modeling/sketch-ir.js";
// v1.91（AF-2 W1）：值逻辑从源模块导入；类型闭包从 modeling 公共入口导入
// （type-only，证明 public re-export 可命名；不触发同包 barrel 值消费规则）。
import {
  HISTORY_TREE_READ_SCHEMA_VERSION,
  buildHistoryTreeReadResultV1,
} from "../modeling/history-tree-read.js";
import type {
  DeferredHistoryTreeRowV1,
  HistorySketchTreeReadResultV192,
  HistoryTreeReadBaseV1,
  HistoryTreeReadResultV1,
  HistoryTreeRowV1,
  LegacyHistoryRowV1,
} from "../modeling/index.js";

describe("LubanFeatureRpcInterface", () => {
  it("接口名与版本固定（干净标识符：云端 RPC URL 按 - 与 / 切分，名字含 / - 无法寻址）", () => {
    expect(LubanFeatureRpcInterface.interfaceName).toBe("LubanFeatureRpcInterface");
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("提供 getClient 静态入口（同 LubanRpcInterface 模式）", () => {
    expect(typeof LubanFeatureRpcInterface.getClient).toBe("function");
  });
});

describe("M3-a v1.1 类型契约", () => {
  it("fillet 已入特征类型联合（编译期逐字断言）", () => {
    const t: LubanFeatureType = "fillet";
    expect(t).toBe("fillet");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
  });

  it("FilletParams：边自身 id 单引用（M6-d v1.9 纯换；LubanTopologyId/FilletEdgeRef 形状）", () => {
    const edge: LubanTopologyId = { nodeId: 1, entityId: 2 };
    const ref: FilletEdgeRef = { edge };
    const params: FilletParams = { radius: 2, propagateSmooth: true, edges: [ref] };
    expect(params.radius).toBe(2);
    expect(params.propagateSmooth).toBe(true);
    expect(params.edges).toEqual([{ edge: { nodeId: 1, entityId: 2 } }]);
    expectTypeOf<FilletEdgeRef>().toEqualTypeOf<{ edge: LubanTopologyId; bodyKey?: string; edgeRefV2?: EdgeRef }>();
    expectTypeOf<FilletParams>().toEqualTypeOf<{
      radius: number; radiusExpression?: string; propagateSmooth: boolean; edges: FilletEdgeRef[];
    }>();
  });

  it("FeatureParams = ExtrudeParams | FilletParams | ChamferParams | ShellParams | RevolveParams | BooleanParams；新 FeatureOp 变体可构造", () => {
    expectTypeOf<FeatureParams>().toEqualTypeOf<ExtrudeParams | FilletParams | ChamferParams | ShellParams | RevolveParams | BooleanParams | LoftParams | SweepParams | MirrorParams | PatternParams | BooleanBodiesParams | HoleParams | CPlaneParams | FaceExtrudeParams | FeaturePatternParams | FeatureMirrorParams | TransformParams | SplitPartParams | MoveFaceParams | DraftParams | TwistExtrudeParams>();
    const insertFillet: FeatureOp = { kind: "insertFeature", featureType: "fillet", params: { radius: 1, propagateSmooth: false, edges: [] } };
    const insertChamfer: FeatureOp = { kind: "insertFeature", featureType: "chamfer", params: { mode: 1, propagateSmooth: true, edges: [], values1: 0.1 } };
    const insertShell: FeatureOp = { kind: "insertFeature", featureType: "shell", params: { defaultDistance: 0.1, faces: [{ nodeId: 1, entityId: 2 }], distances: 0 } };
    const suppress: FeatureOp = { kind: "setFeatureSuppressed", featureId: "f1", suppressed: true };
    const reorder: FeatureOp = { kind: "reorderFeature", featureId: "f1", to: 2 };
    expect(insertFillet.kind).toBe("insertFeature");
    expect(insertChamfer.kind).toBe("insertFeature");
    expect(insertShell.kind).toBe("insertFeature");
    expect(suppress.suppressed).toBe(true);
    expect(reorder.to).toBe(2);
  });

  it("PreviewResult / FeatureFormModel 形状", () => {
    const preview: PreviewResult = { ok: false, error: "bad edges", affected: [{ featureId: "f1", status: 3 }] };
    const field: FeatureFormField = { name: "radius", label: "半径", kind: "edgeRefs", readOnly: true };
    const faceField: FeatureFormField = { name: "faces", label: "面引用", kind: "faceRefs" };
    const model: FeatureFormModel = { fillet: { fields: [field] }, shell: { fields: [faceField] } };
    expect(preview.ok).toBe(false);
    expect(preview.affected[0]?.status).toBe(3);
    expect(model.fillet?.fields[0]?.kind).toBe("edgeRefs");
    expect(model.shell?.fields[0]?.kind).toBe("faceRefs");
    expectTypeOf<FeatureFormField["kind"]>().toEqualTypeOf<FeatureFormFieldKind>();
    expectTypeOf<FeatureFormModel>().toEqualTypeOf<Record<string, FeatureFormModelEntry>>();
  });

  it("v1.1 新增三 RPC 方法挂在类原型", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.previewFeatureOp).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.resolveEdgeRef).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.resolveFaceRef).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.getFeatureFormModel).toBe("function");
  });
});

describe("M3-b v1.2 草图契约", () => {
  it("SketchEntityDto：point/line/circle 三变体（solver-neutral 形状；arc 见 M6-a v1.6 块）", () => {
    const point: SketchEntityDto = { kind: "point", id: 1, x: 0, y: 0 };
    const line: SketchEntityDto = { kind: "line", id: 2, p1: 1, p2: 3 };
    const circle: SketchEntityDto = { kind: "circle", id: 3, center: 4, radius: 5 };
    expect(point.kind).toBe("point");
    expect(line.p1).toBe(1);
    expect(circle.radius).toBe(5);
    // 坐标/半径为可选（未解算实体允许缺省）
    const unsolvedPoint: SketchEntityDto = { kind: "point", id: 9 };
    expect(unsolvedPoint.id).toBe(9);
    expectTypeOf<SketchEntityDto["kind"]>().toEqualTypeOf<"point" | "line" | "circle" | "arc" | "spline">();
  });

  it("SketchConstraintDto：kind 联合逐字 + refs/value 形状", () => {
    const c: SketchConstraintDto = { kind: "distance", id: 10, refs: [1, 2], value: 12.5 };
    expect(c.kind).toBe("distance");
    expect(c.refs).toEqual([1, 2]);
    expect(c.value).toBe(12.5);
    const dimless: SketchConstraintDto = { kind: "horizontal", id: 11, refs: [2] };
    expect(dimless.value).toBeUndefined();
    expectTypeOf<SketchConstraintDto["kind"]>().toEqualTypeOf<
      "coincident" | "horizontal" | "vertical" | "parallel" | "perpendicular" | "equal" | "distance" | "radius" | "length" | "midpoint" | "tangent" | "offset" | "fixed" | "diameter" | "concentric" | "angle" | "mirror" | "symmetric" | "slotWidth"
    >();
    // v1.23：driven 参考尺寸只是显示语义，仍复用同一 DTO
    const driven: SketchConstraintDto = { kind: "diameter", id: 12, refs: [3], value: 10, driven: true };
    expect(driven.driven).toBe(true);
  });

  it("SketchSolveStateDto / SketchDto / SketchSummaryDto 形状", () => {
    const status: SketchSolveStatusDto = "underconstrained";
    const solve: SketchSolveStateDto = { status, dof: 2, failedConstraintIds: [], conflictingRank: [] };
    const sketch: SketchDto = {
      id: "sk-1",
      entities: [{ kind: "point", id: 1, x: 0, y: 0 }],
      constraints: [{ kind: "coincident", id: 10, refs: [1, 2] }],
      solve,
    };
    const summary: SketchSummaryDto = { id: "sk-1", entityCount: 1, constraintCount: 1 };
    expect(sketch.solve.dof).toBe(2);
    expect(sketch.solve.redundant).toBeUndefined();
    expect(summary.entityCount).toBe(1);
    expectTypeOf<SketchSolveStateDto["status"]>().toEqualTypeOf<SketchSolveStatusDto>();
    expectTypeOf<SketchDto["solve"]>().toEqualTypeOf<SketchSolveStateDto>();
  });

  it("FeatureOp 新变体 insertSketch/updateSketch 可构造（既有 8 分支不变）", () => {
    const insert: FeatureOp = {
      kind: "insertSketch",
      entities: [{ kind: "point", id: 1 }, { kind: "line", id: 2, p1: 1, p2: 1 }],
      constraints: [{ kind: "horizontal", id: 10, refs: [2] }],
    };
    const update: FeatureOp = {
      kind: "updateSketch",
      sketchId: "sk-1",
      entities: [{ kind: "circle", id: 3, center: 4, radius: 2 }],
      constraints: [{ kind: "radius", id: 11, refs: [3], value: 2 }],
    };
    expect(insert.kind).toBe("insertSketch");
    expect(update.sketchId).toBe("sk-1");
    // 既有 8 分支仍可赋值（回归锁）
    const legacy: FeatureOp[] = [
      { kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1 } },
      { kind: "updateParams", featureId: "f1", params: { profile: [], distance: 1 } },
      { kind: "deleteFeature", featureId: "f1" },
      { kind: "setFeatureSuppressed", featureId: "f1", suppressed: false },
      { kind: "reorderFeature", featureId: "f1", to: 1 },
      { kind: "updateSketchConstraint", sketchId: "sk-1", constraintId: 10, value: 5 },
      { kind: "undo" },
      { kind: "redo" },
    ];
    expect(legacy).toHaveLength(8);
  });

  it("v1.2 新增 getSketch/listSketches RPC 方法挂在类原型", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getSketch).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.listSketches).toBe("function");
  });
});

describe("RW2-T3 v1.3 deleteSketch 契约", () => {
  it("FeatureOp 新增 deleteSketch 变体可构造（既有 9 分支不变）", () => {
    const del: FeatureOp = { kind: "deleteSketch", sketchId: "sk-1" };
    expect(del.kind).toBe("deleteSketch");
    expect(del.sketchId).toBe("sk-1");
    expectTypeOf<Extract<FeatureOp, { kind: "deleteSketch" }>>().toEqualTypeOf<{ kind: "deleteSketch"; sketchId: string }>();
    // 既有 9 分支仍可赋值（回归锁）
    const legacy: FeatureOp[] = [
      { kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1 } },
      { kind: "updateParams", featureId: "f1", params: { profile: [], distance: 1 } },
      { kind: "deleteFeature", featureId: "f1" },
      { kind: "setFeatureSuppressed", featureId: "f1", suppressed: false },
      { kind: "reorderFeature", featureId: "f1", to: 1 },
      { kind: "updateSketchConstraint", sketchId: "sk-1", constraintId: 10, value: 5 },
      { kind: "insertSketch", entities: [], constraints: [] },
      { kind: "updateSketch", sketchId: "sk-1", entities: [], constraints: [] },
      { kind: "undo" },
      { kind: "redo" },
    ];
    expect(legacy).toHaveLength(10);
  });
});

describe("RW2-T6 v1.4 chamfer 契约", () => {
  it("chamfer 已入特征类型联合（编译期逐字断言）", () => {
    const t: LubanFeatureType = "chamfer";
    expect(t).toBe("chamfer");
  });

  it("ChamferParams：mode + 双值（标量或逐边数组）+ 边自身 id 引用形状（v1.9 同批纯换）", () => {
    const ref: FilletEdgeRef = { edge: { nodeId: 1, entityId: 2 } };
    const scalar: ChamferParams = { mode: 1, propagateSmooth: true, edges: [ref], values1: 0.1 };
    const dual: ChamferParams = { mode: 2, propagateSmooth: false, edges: [ref], values1: 0.1, values2: 0.2 };
    const perEdge: ChamferParams = { mode: 1, propagateSmooth: true, edges: [ref, ref], values1: [0.1, 0.2] };
    expect(scalar.mode).toBe(1);
    expect(dual.values2).toBe(0.2);
    expect(perEdge.values1).toEqual([0.1, 0.2]);
    expectTypeOf<ChamferParams>().toEqualTypeOf<{
      mode: number;
      propagateSmooth: boolean;
      edges: FilletEdgeRef[];
      values1: number | number[];
      values1Expression?: string;
      values2?: number | number[] | undefined;
      values2Expression?: string;
    }>();
  });
});

describe("RW2-T7 v1.5 shell 契约", () => {
  it("shell 已入特征类型联合（编译期逐字断言）", () => {
    const t: LubanFeatureType = "shell";
    expect(t).toBe("shell");
  });

  it("ShellParams：defaultDistance + 面拓扑 id 集 + distances（标量或逐面数组；0=穿孔语义入值域）", () => {
    const face: LubanTopologyId = { nodeId: 1, entityId: 2 };
    const scalar: ShellParams = { defaultDistance: 0.1, faces: [face], distances: 0 }; // 0=穿孔移除该面
    const perFace: ShellParams = { defaultDistance: -0.2, faces: [face, { nodeId: 1, entityId: 3 }], distances: [0.15, 0] };
    expect(scalar.defaultDistance).toBe(0.1);
    expect(scalar.distances).toBe(0);
    expect(perFace.distances).toEqual([0.15, 0]);
    expectTypeOf<ShellParams>().toEqualTypeOf<{
      defaultDistance: number;
      defaultDistanceExpression?: string;
      faces: LubanTopologyId[];
      faceRefsV2?: FaceRef[];
      distances: number | number[];
    }>();
    // 值域钉：负距离（内缩）与 0（穿孔）均为合法形态（与 chamfer 正值域刻意不同）
    const inward: ShellParams = { defaultDistance: 0.1, faces: [face], distances: -0.05 };
    expect(inward.distances).toBe(-0.05);
  });

  it("v1.5 新增 resolveFaceRef RPC 方法挂在类原型", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.resolveFaceRef).toBe("function");
  });
});

describe("M6-a v1.6 契约（arc 实体 + regions 面域 + regionIndex + insertSketch plane）", () => {
  it("arc DTO 可构造且 JSON 序列化往返字段保持（center 引用 point id；角度弧度制）", () => {
    const arc: SketchEntityDto = { kind: "arc", id: 7, center: 1, radius: 2.5, startAngle: 0, sweepAngle: Math.PI / 2 };
    const roundTripped = JSON.parse(JSON.stringify(arc)) as SketchEntityDto;
    expect(roundTripped).toEqual(arc);
    // 缺省形态（待后端解算）：radius/startAngle/sweepAngle 全省略仍合法
    const unsolvedArc: SketchEntityDto = { kind: "arc", id: 8, center: 1 };
    expect(JSON.parse(JSON.stringify(unsolvedArc))).toEqual(unsolvedArc);
    expectTypeOf<Extract<SketchEntityDto, { kind: "arc" }>>().toEqualTypeOf<{
      kind: "arc"; id: number; center: number | SketchPointDto; radius?: number; startAngle?: number; sweepAngle?: number; construction?: boolean; projected?: SketchProjectedMarker;
    }>();
    // v1.23：construction 是可选的显示/面域过滤语义，旧 arc 不带该字段仍合法
    const constructionArc: SketchEntityDto = { kind: "arc", id: 9, center: 1, radius: 1, startAngle: 0, sweepAngle: 1, construction: true };
    expect(constructionArc.construction).toBe(true);
  });

  it("SketchDto 带 regions 可构造；regions 缺省向后兼容（旧形态无 regions 仍编译通过）", () => {
    const solve: SketchSolveStateDto = { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] };
    const regions: SketchRegionDto[] = [
      { area: 12.5, outerEntityIds: [2, 3, 4], holeEntityIds: [5] },
      { area: 3, outerEntityIds: [6] },
    ];
    const withRegions: SketchDto = { id: "sk-1", entities: [], constraints: [], solve, regions };
    expect(withRegions.regions?.[0]?.area).toBe(12.5);
    expect(withRegions.regions?.[1]?.holeEntityIds).toBeUndefined();
    // 旧后端形态：无 regions 字段仍是合法 SketchDto
    const legacy: SketchDto = { id: "sk-2", entities: [], constraints: [], solve };
    expect(legacy.regions).toBeUndefined();
    expectTypeOf<SketchDto["regions"]>().toEqualTypeOf<SketchRegionDto[] | undefined>();
  });

  it("insertSketch op 带/不带 plane 均可构造（缺省=XY@z=0 保持 M3-b 语义）", () => {
    const plane: SketchPlaneDto = {
      origin: { x: 0, y: 0, z: 0.1 },
      normal: { x: 0, y: 0, z: 1 },
      xDir: { x: 1, y: 0, z: 0 },
    };
    const withPlane: FeatureOp = { kind: "insertSketch", entities: [], constraints: [], plane };
    const withoutPlane: FeatureOp = { kind: "insertSketch", entities: [], constraints: [] };
    expect(withPlane.kind).toBe("insertSketch");
    expect(withoutPlane.kind).toBe("insertSketch");
    expectTypeOf<Extract<FeatureOp, { kind: "insertSketch" }>["plane"]>().toEqualTypeOf<SketchPlaneDto | undefined>();
  });

  /* eslint-disable @typescript-eslint/no-deprecated -- 兼容旧形态契约测试（regionIndex） */
  it("ExtrudeParams 带 regionIndex 可构造（sketchId 模式选面域；缺省 0=最大面域）", () => {
    const withRegion: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1", regionIndex: 2 };
    const withoutRegion: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1" };
    expect(withRegion.regionIndex).toBe(2);
    expect(withoutRegion.regionIndex).toBeUndefined();
    expectTypeOf<ExtrudeParams["regionIndex"]>().toEqualTypeOf<number | undefined>();
  });
  /* eslint-enable @typescript-eslint/no-deprecated */
});

describe("M6-b v1.7 契约（SketchDto.plane 落库回传——T1 plane 全链）", () => {
  it("SketchDto 带 plane 可构造；plane 缺省向后兼容（旧形态无 plane 仍编译通过）", () => {
    const solve: SketchSolveStateDto = { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] };
    const plane: SketchPlaneDto = {
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 }, // Front 面
      xDir: { x: 1, y: 0, z: 0 },
    };
    const withPlane: SketchDto = { id: "sk-1", entities: [], constraints: [], solve, plane };
    expect(withPlane.plane?.normal.y).toBe(1);
    // 旧库/旧后端形态：无 plane 字段仍是合法 SketchDto（缺省 XY@z=0 语义由消费方兜底）
    const legacy: SketchDto = { id: "sk-2", entities: [], constraints: [], solve };
    expect(legacy.plane).toBeUndefined();
    expectTypeOf<SketchDto["plane"]>().toEqualTypeOf<SketchPlaneDto | undefined>();
  });
});

describe("M6-b v1.7 契约（revolve 特征——T2 旋转通道）", () => {
  it("revolve 已入特征类型联合（编译期逐字断言）", () => {
    const t: LubanFeatureType = "revolve";
    expect(t).toBe("revolve");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
  });

  it("RevolveParams：全周（angle 忽略）与部分角度（angle 必填形态）均可构造；regions 多面域与旧 regionIndex 兼容", () => {
    // 全周：360°（angle 键可省——服务端忽略）
    const full: RevolveParams = { sketchId: "sk-1", axis: { sketchEntityId: 11 }, fullRevolve: true };
    expect(full.fullRevolve).toBe(true);
    expect(full.angle).toBeUndefined();
    expect(full.regions).toBeUndefined();
    // 部分角度：angle 弧度制；v1.30 多面域
    const partial: RevolveParams = { sketchId: "sk-1", regions: [0, 1], axis: { sketchEntityId: 11 }, fullRevolve: false, angle: Math.PI };
    expect(partial.angle).toBe(Math.PI);
    expectTypeOf<RevolveParams>().toEqualTypeOf<{
      sketchId: string;
      regionIndex?: number;
      regions?: number[];
      /** v1.90 C3 regionRefs additive：v2 草图行的持久面域选择。 */
      regionRefs?: readonly RegionRef[];
      /** v1.90 C3 revolve additive：与 `axisRefV2` 恰一；legacy 语义逐字不变。 */
      axis?: { sketchEntityId: number };
      axisRefV2?: RevolveAxisRefV2;
      fullRevolve: boolean;
      angle?: number;
      angleExpression?: string;
      operation?: FeatureBooleanOperation;
      mergeScope?: BodyRef[];
    }>();
    // 旧单面域简写仍可构造（服务端与 regions 互斥拒收，契约层保留一版）
    const legacy: RevolveParams = { sketchId: "sk-1", regionIndex: 0, axis: { sketchEntityId: 11 }, fullRevolve: true };
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- intentional legacy-contract assertion
    expect(legacy.regionIndex).toBe(0);
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(partial))).toEqual(partial);
  });

  it("v1.90：RevolveParams.axisRefV2 为稳定 v2 轴引用形状（与 legacy axis 恰一）", () => {
    const axisRefV2: RevolveAxisRefV2 = {
      sketchId: "lbid_00000000000000000000000000000001" as SketchId,
      entityId: "lbid_00000000000000000000000000000002" as SketchEntityId,
    };
    const v2: RevolveParams = {
      sketchId: "0x2000000000a", axisRefV2, fullRevolve: true, operation: "new",
    };
    expect(v2.axis).toBeUndefined();
    expect(v2.axisRefV2).toEqual(axisRefV2);
    expectTypeOf<RevolveParams["axisRefV2"]>().toEqualTypeOf<RevolveAxisRefV2 | undefined>();
    // legacy 载荷保持原形状（axis 必填语义在服务端 zod 与 shared 恰一校验中保持）。
    const legacy: RevolveParams = { sketchId: "sk-1", axis: { sketchEntityId: 11 }, fullRevolve: true };
    expect(legacy.axis).toEqual({ sketchEntityId: 11 });
    expect(legacy.axisRefV2).toBeUndefined();
    // JSON 序列化往返保持（RPC 载荷形态）。
    expect(JSON.parse(JSON.stringify(v2))).toEqual(v2);
  });

  it("v1.90 C3：ExtrudeParams/RevolveParams.regionRefs 为 RegionRef 持久选择（additive；JSON 往返）", () => {
    const sketchId = "lbid_0000000000000000000000000000000a" as SketchId;
    const regionId = "lbid_0000000000000000000000000000000b" as RegionId;
    const scope: PersistedRefScope = {
      documentRef: { documentToken: "doc-token-region-refs" as DocumentToken },
      workspaceRef: { workspaceId: "ws-region-refs" as StableId, kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "cs-region-refs" },
      configContext: { mode: "default" },
    };
    const regionRef: RegionRef = {
      kind: "region",
      refVersion: 2,
      scope,
      sketchId,
      regionId,
      signature: "sketch-region-signature-v1:test",
      sketchRevision: 3,
      designHash: `sha256:${"a".repeat(64)}`,
      paramsVersion: 2,
    };
    const extrude: ExtrudeParams = {
      profile: [], distance: 5, sketchId: "0x1", regionRefs: [regionRef],
    };
    const revolve: RevolveParams = {
      sketchId: "0x1",
      axisRefV2: {
        sketchId: "lbid_0000000000000000000000000000000c" as SketchId,
        entityId: "lbid_0000000000000000000000000000000d" as SketchEntityId,
      },
      regionRefs: [regionRef],
      fullRevolve: true,
    };
    expect(extrude.regionRefs).toEqual([regionRef]);
    expect(revolve.regionRefs).toEqual([regionRef]);
    expectTypeOf<ExtrudeParams["regionRefs"]>().toEqualTypeOf<readonly RegionRef[] | undefined>();
    expectTypeOf<RevolveParams["regionRefs"]>().toEqualTypeOf<readonly RegionRef[] | undefined>();
    // Legacy 载荷不含该键，逐字不变。
    const legacy: ExtrudeParams = { profile: [], distance: 5, sketchId: "0x1", regions: [0] };
    expect(legacy.regionRefs).toBeUndefined();
    expect(JSON.parse(JSON.stringify(extrude))).toEqual(extrude);
    expect(JSON.parse(JSON.stringify(revolve))).toEqual(revolve);
  });

  it("insertFeature op 携带 revolve params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = { kind: "insertFeature", featureType: "revolve", params: { sketchId: "sk-1", axis: { sketchEntityId: 11 }, fullRevolve: true } };
    const update: FeatureOp = { kind: "updateParams", featureId: "f1", params: { sketchId: "sk-1", axis: { sketchEntityId: 11 }, fullRevolve: false, angle: Math.PI / 2 } };
    expect(insert.featureType).toBe("revolve");
    expect(update.kind).toBe("updateParams");
    expectTypeOf<FeatureParams>().toEqualTypeOf<ExtrudeParams | FilletParams | ChamferParams | ShellParams | RevolveParams | BooleanParams | LoftParams | SweepParams | MirrorParams | PatternParams | BooleanBodiesParams | HoleParams | CPlaneParams | FaceExtrudeParams | FeaturePatternParams | FeatureMirrorParams | TransformParams | SplitPartParams | MoveFaceParams | DraftParams | TwistExtrudeParams>();
  });
});

describe("B2 v1.11 契约（loft 多截面放样——LoftParams）", () => {
  it("loft 已入特征类型联合 + LoftParams 形状（sketchIds 二元组 / sections 可选 / bodyType SOLID / operation 可选）", () => {
    const t: LubanFeatureType = "loft";
    expect(t).toBe("loft");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
    const minimal: LoftParams = { sketchIds: ["sk-1", "sk-2"], bodyType: "SOLID" };
    const withSections: LoftParams = { sketchIds: ["sk-1", "sk-2"], sections: 2, bodyType: "SOLID" };
    expect(minimal.sketchIds).toEqual(["sk-1", "sk-2"]);
    expect(withSections.sections).toBe(2);
    expect(withSections.bodyType).toBe("SOLID");
    expectTypeOf<LoftParams>().toEqualTypeOf<{
      /** v1.90 C3：可选化只是为了让 sectionRefs 恰一可表达；legacy 仍必须携带。 */
      sketchIds?: string[];
      /** v1.90 C3 loft additive：有序 v2 截面选择（与 sketchIds 恰一）。 */
      sectionRefs?: readonly RegionRef[];
      sections?: number;
      bodyType: "SOLID";
      operation?: "new" | "add" | "remove";
    }>();
    const threeSections: LoftParams = { sketchIds: ["sk-1", "sk-2", "sk-3"], bodyType: "SOLID" };
    expect(threeSections.sketchIds).toHaveLength(3);
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(withSections))).toEqual(withSections);
  });

  it("v1.90 C3 loft additive：sectionRefs 有序截面（与 sketchIds 恰一）可构造且往返", () => {
    const sketchId = "lbid_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as SketchId;
    const regionRef = (seed: number): RegionRef => ({
      kind: "region",
      refVersion: 2,
      scope: {
        documentRef: { documentToken: "doc-c3-loft" as DocumentToken },
        workspaceRef: { workspaceId: "ws-c3-loft" as StableId, kind: "partStudio" },
        versionRef: { kind: "pinned", changesetId: "cs-c3-loft" },
        configContext: { mode: "default" },
      },
      sketchId,
      regionId: `lbid_${seed.toString(16).padStart(32, "0")}` as RegionId,
      signature: `sketch-region-signature-v1:${seed}`,
      sketchRevision: 3,
      designHash: `sha256:${"a".repeat(64)}`,
      paramsVersion: 2,
    });
    const params: LoftParams = {
      sectionRefs: [regionRef(1), regionRef(2)],
      bodyType: "SOLID",
    };
    expect(params.sectionRefs).toHaveLength(2);
    expect(params.sketchIds).toBeUndefined();
    expectTypeOf<LoftParams["sectionRefs"]>().toEqualTypeOf<readonly RegionRef[] | undefined>();
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });
  it("v1.86：operation 三值可构造；缺省=add（旧载荷兼容，键可省略）；loft 无 mergeScope/newBody 字段", () => {
    const values: NonNullable<LoftParams["operation"]>[] = ["new", "add", "remove"];
    for (const operation of values) {
      const params: LoftParams = { sketchIds: ["sk-1", "sk-2"], bodyType: "SOLID", operation };
      expect(params.operation).toBe(operation);
      expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    }
    // 旧载荷（无 operation）类型合法——运行时按 add 解释（后端 zod/求值器权威）。
    const legacy: LoftParams = { sketchIds: ["sk-1", "sk-2"], bodyType: "SOLID" };
    expect("operation" in legacy).toBe(false);
    // 结构约束（类型级）：LoftParams 不含 mergeScope/newBody（禁止的错误拼写不能被类型接受）。
    expectTypeOf<LoftParams>().not.toHaveProperty("mergeScope");
    expectTypeOf<LoftParams>().not.toHaveProperty("newBody");
  });

  it("insertFeature op 携带 loft params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "loft",
      params: { sketchIds: ["sk-1", "sk-2"], bodyType: "SOLID" },
    };
    expect(insert.featureType).toBe("loft");
    expect((insert.params as LoftParams).sketchIds).toHaveLength(2);
  });
});

describe("B3 v1.12 契约（sweep 轮廓沿路径——SweepParams）", () => {
  it("sweep 已入特征类型联合 + SweepParams 形状（轮廓草图/路径草图 + bodyType SOLID）", () => {
    const t: LubanFeatureType = "sweep";
    expect(t).toBe("sweep");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
    const params: SweepParams = { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID" };
    expect(params.profileSketchId).toBe("sk-profile");
    expect(params.pathSketchId).toBe("sk-path");
    expect(params.bodyType).toBe("SOLID");
    // v1.87 Task 2.3：类型级 XOR——旧 `pathSketchId` 形态或新世界系 `path` 形态恰一。
    expectTypeOf<SweepParams>().toEqualTypeOf<SweepParamsBySketch | SweepParamsByPath>();
    expectTypeOf<SweepParams>().toEqualTypeOf<
      | { profileSketchId: string; pathSketchId: string; profileRegionRefs?: readonly RegionRef[]; pathRefV2?: SweepPathRefV2; path?: never; bodyType: "SOLID"; operation?: "new" | "add" | "remove"; isFrenet?: boolean }
      | { profileSketchId: string; pathSketchId?: never; profileRegionRefs?: readonly RegionRef[]; pathRefV2?: never; path: SweepPathSpec; bodyType: "SOLID"; operation?: "new" | "add" | "remove"; isFrenet?: boolean }
    >();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("v1.90 C3 sweep additive：profileRegionRefs + pathRefV2 可构造且往返", () => {
    const profileRegionRef: RegionRef = {
      kind: "region",
      refVersion: 2,
      scope: {
        documentRef: { documentToken: "doc-c3-sweep" as DocumentToken },
        workspaceRef: { workspaceId: "ws-c3-sweep" as StableId, kind: "partStudio" },
        versionRef: { kind: "pinned", changesetId: "cs-c3-sweep" },
        configContext: { mode: "default" },
      },
      sketchId: "lbid_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as SketchId,
      regionId: "lbid_cccccccccccccccccccccccccccccccc" as RegionId,
      signature: "sketch-region-signature-v1:1",
      sketchRevision: 4,
      designHash: `sha256:${"b".repeat(64)}`,
      paramsVersion: 2,
    };
    const pathRefV2: SweepPathRefV2 = {
      sketchId: "lbid_dddddddddddddddddddddddddddddddd" as SketchId,
      entityId: "lbid_eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee" as SketchEntityId,
    };
    const params: SweepParams = {
      profileSketchId: "0x10", pathSketchId: "0x11",
      profileRegionRefs: [profileRegionRef], pathRefV2, bodyType: "SOLID",
    };
    expect(params.profileRegionRefs).toHaveLength(1);
    expect(params.pathRefV2).toEqual(pathRefV2);
    expectTypeOf<SweepParams["profileRegionRefs"]>().toEqualTypeOf<readonly RegionRef[] | undefined>();
    expectTypeOf<SweepParams["pathRefV2"]>().toEqualTypeOf<SweepPathRefV2 | undefined>();
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });
  it("v1.87：operation 三值可构造；缺省=add（旧载荷兼容，键可省略）；sweep 无 mergeScope/newBody 字段", () => {
    const values: NonNullable<SweepParams["operation"]>[] = ["new", "add", "remove"];
    for (const operation of values) {
      const params: SweepParams = { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID", operation };
      expect(params.operation).toBe(operation);
      expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    }
    // 旧载荷（无 operation）类型合法——运行时按 add 解释（后端 zod/求值器权威）。
    const legacy: SweepParams = { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID" };
    expect("operation" in legacy).toBe(false);
    // 结构约束（类型级）：SweepParams 不含 mergeScope/newBody（禁止的错误拼写不能被类型接受）。
    expectTypeOf<SweepParams>().not.toHaveProperty("mergeScope");
    expectTypeOf<SweepParams>().not.toHaveProperty("newBody");
  });

  it("insertFeature op 携带 sweep params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "sweep",
      params: { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID" },
    };
    expect(insert.featureType).toBe("sweep");
    expect((insert.params as SweepParams).pathSketchId).toBe("sk-path");
    const newBody: FeatureOp = {
      kind: "insertFeature", featureType: "sweep",
      params: { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID", operation: "new" },
    };
    expect((newBody.params as SweepParams).operation).toBe("new");
  });

  // v1.87 Task 2.3（ADR-2026-12-04-sweep-path-frenet §2.2）：世界系 path 三 kind。
  // shared 仅类型级契约（无运行时 zod）；后端 zod superRefine 为运行时恰一权威。
  it("v1.87 Task 2.3：path polyline/spline3d/helix 三 kind 类型可构造（世界系点/控制点/螺旋参数）", () => {
    const point: SweepPathPoint = { x: 0, y: 0, z: 0 };
    const polyline: SweepParams = {
      profileSketchId: "sk-profile", bodyType: "SOLID",
      path: { kind: "polyline", points: [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 5 }], closed: false },
    };
    const spline: SweepParams = {
      profileSketchId: "sk-profile", bodyType: "SOLID", operation: "new",
      path: {
        kind: "spline3d", pointMode: "interpolate", closed: false,
        points: [point, { x: 5, y: 0, z: 5 }, { x: 10, y: 5, z: 5 }, { x: 15, y: 10, z: 0 }],
      },
    };
    const helix: SweepParams = {
      profileSketchId: "sk-profile", bodyType: "SOLID",
      path: {
        kind: "helix", origin: { x: 5, y: 0, z: 0 }, axis: { x: 0, y: 0, z: 1 },
        radius: 5, pitch: 10, turns: 2.5, handedness: "right",
        startDirection: { x: 0, y: 1, z: 0 },
      },
    };
    expect(polyline.path?.kind).toBe("polyline");
    expect(spline.path?.kind).toBe("spline3d");
    expect(helix.path?.kind).toBe("helix");
    // 旧 pathSketchId-only 载荷仍合法（additive；shared 类型级不破坏旧载荷）。
    const legacy: SweepParams = { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID" };
    expect(JSON.parse(JSON.stringify([polyline, spline, helix, legacy]))).toEqual([polyline, spline, helix, legacy]);
    expectTypeOf<SweepPathSpec>().toEqualTypeOf<
      | { kind: "polyline"; points: SweepPathPoint[]; closed?: boolean }
      | { kind: "spline3d"; points: SweepPathPoint[]; pointMode?: "interpolate" | "control"; closed?: boolean }
      | {
        kind: "helix"; origin: SweepPathPoint; axis: SweepPathPoint;
        radius: number; pitch: number; turns: number;
        handedness: "right" | "left"; startDirection?: SweepPathPoint;
      }
    >();
  });

  it("v1.87 Task 2.3：pathSketchId 与 path 类型级恰一（both/neither 编译期拒收）", () => {
    // @ts-expect-error -- pathSketchId 与 path 不得同时出现（后端 zod superRefine 运行时同拒）
    const both: SweepParams = {
      profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID",
      path: { kind: "polyline", points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }] },
    };
    // @ts-expect-error -- pathSketchId 与 path 必须恰一（两者都缺不合法）
    const neither: SweepParams = { profileSketchId: "sk-profile", bodyType: "SOLID" };
    expect(both).toBeDefined();
    expect(neither).toBeDefined();
  });

  it("v1.87 Task 2.6：isFrenet 两模式在两形态上可构造；缺省键省略（运行时默认 true）", () => {
    for (const isFrenet of [true, false]) {
      const sketchForm: SweepParams = {
        profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID", isFrenet,
      };
      const pathForm: SweepParams = {
        profileSketchId: "sk-profile", bodyType: "SOLID", isFrenet,
        path: { kind: "helix", origin: { x: 0, y: 0, z: 0 }, axis: { x: 0, y: 0, z: 1 },
          radius: 5, pitch: 10, turns: 2, handedness: "right" },
      };
      expect(sketchForm.isFrenet).toBe(isFrenet);
      expect(pathForm.isFrenet).toBe(isFrenet);
      expect(JSON.parse(JSON.stringify(sketchForm))).toEqual(sketchForm);
      expect(JSON.parse(JSON.stringify(pathForm))).toEqual(pathForm);
    }
    const omitted: SweepParams = { profileSketchId: "sk-profile", pathSketchId: "sk-path", bodyType: "SOLID" };
    expect("isFrenet" in omitted).toBe(false);
    expectTypeOf<SweepParams["isFrenet"]>().toEqualTypeOf<boolean | undefined>();
  });
});

describe("v1.88 契约（twistExtrude 扭转拉伸——TwistExtrudeParams）", () => {
  it("twistExtrude 已入特征类型联合 + TwistExtrudeParams 形状（combine 缺省 new 的类型级表达）", () => {
    const t: LubanFeatureType = "twistExtrude";
    expect(t).toBe("twistExtrude");
    const minimal: TwistExtrudeParams = { sketchId: "sk-1", distance: 5, twistAngleDeg: 90 };
    // 缺省 combine 由后端求值器解释为 "new"（类型层无运行时默认值）。
    expect(minimal.combine).toBeUndefined();
    expectTypeOf<TwistExtrudeParams>().toEqualTypeOf<{
      sketchId: string;
      regions?: number[];
      regionIndex?: number;
      distance: number;
      twistAngleDeg: number;
      combine?: "new" | "add" | "remove";
    }>();
    // 结构约束（类型级）：不接受 mergeScope/newBody（后端严格原始键守卫另拒）。
    expectTypeOf<TwistExtrudeParams>().not.toHaveProperty("mergeScope");
    expectTypeOf<TwistExtrudeParams>().not.toHaveProperty("newBody");
    expectTypeOf<TwistExtrudeParams["combine"]>().toEqualTypeOf<"new" | "add" | "remove" | undefined>();
    // 三种 combine、单/多面域、负/超 360 度角均可构造且 JSON 往返（RPC 载荷形态）。
    const complete: TwistExtrudeParams = {
      sketchId: "sk-1", regions: [0, 1], distance: 5, twistAngleDeg: -540, combine: "remove",
    };
    expect(complete.regions).toEqual([0, 1]);
    expect(JSON.parse(JSON.stringify(complete))).toEqual(complete);
    for (const combine of ["new", "add", "remove"] as const) {
      const params: TwistExtrudeParams = { sketchId: "sk-1", distance: 2, twistAngleDeg: 0, combine };
      expect(params.combine).toBe(combine);
      expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    }
    // deprecated 单面域简写可构造（与 regions 互斥的运行时裁决归后端 zod）。
    const shorthand: TwistExtrudeParams = { sketchId: "sk-1", regionIndex: 0, distance: 2, twistAngleDeg: 45 };
    expect(shorthand.regionIndex).toBe(0);
  });

  it("FeatureOp insert/update 可携带 twistExtrude；旧类型载荷逐字不变（additive）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "twistExtrude",
      params: { sketchId: "sk-1", distance: 5, twistAngleDeg: 90 },
    };
    const update: FeatureOp = {
      kind: "updateParams", featureId: "f1",
      params: { sketchId: "sk-1", distance: 8, twistAngleDeg: -90, combine: "new" },
    };
    expect(insert.featureType).toBe("twistExtrude");
    expect((insert.params as TwistExtrudeParams).twistAngleDeg).toBe(90);
    expect((update.params as TwistExtrudeParams).combine).toBe("new");
    // 旧类型载荷形状不因新联合成员变化：sweep/loft 不出现 twistExtrude 键。
    const oldSweep: SweepParams = { profileSketchId: "p", pathSketchId: "q", bodyType: "SOLID" };
    expect(JSON.parse(JSON.stringify(oldSweep)))
      .toEqual({ profileSketchId: "p", pathSketchId: "q", bodyType: "SOLID" });
    expect("combine" in oldSweep).toBe(false);
    expect("twistAngleDeg" in oldSweep).toBe(false);
  });
});

describe("B4 v1.13 契约（mirror 平面镜像——MirrorParams）", () => {
  it("mirror 已入特征类型联合 + MirrorParams 形状（世界平面三选一 + keepOriginal 字面量 true）", () => {
    const t: LubanFeatureType = "mirror";
    expect(t).toBe("mirror");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
    const params: MirrorParams = { plane: "XZ", keepOriginal: true };
    expect(params.plane).toBe("XZ");
    expect(params.keepOriginal).toBe(true);
    expectTypeOf<MirrorParams>().toEqualTypeOf<{
      plane?: "XY" | "YZ" | "XZ";
      planeLine?: MirrorPlaneLine;
      faceRef?: LubanTopologyId;
      faceRefV2?: FaceRef;
      keepOriginal: true;
      operation?: "unite" | "subtract" | "intersect";
    }>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    // 三个世界平面均可构造
    const planes: NonNullable<MirrorParams["plane"]>[] = ["XY", "YZ", "XZ"];
    expect(planes).toEqual(["XY", "YZ", "XZ"]);
  });

  it("v1.37 planeLine 任意平面可构造且往返（plane 可缺省）", () => {
    const planeLine: MirrorPlaneLine = {
      origin: { x: 1, y: 0, z: 0 },
      normal: { x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 },
    };
    const params: MirrorParams = { planeLine, keepOriginal: true };
    expect(params.plane).toBeUndefined();
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("v1.41 faceRef 面镜像可构造且往返（plane/planeLine 均缺省）", () => {
    const faceRef: LubanTopologyId = { nodeId: 12, entityId: 34 };
    const params: MirrorParams = { faceRef, keepOriginal: true };
    expect(params.plane).toBeUndefined();
    expect(params.planeLine).toBeUndefined();
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("insertFeature/updateParams op 携带 mirror params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = { kind: "insertFeature", featureType: "mirror", params: { plane: "XY", keepOriginal: true } };
    const update: FeatureOp = { kind: "updateParams", featureId: "f1", params: { plane: "YZ", keepOriginal: true } };
    expect(insert.featureType).toBe("mirror");
    expect((update.params as MirrorParams).plane).toBe("YZ");
  });
});

describe("B5 v1.14 契约（pattern PART 级阵列——PatternParams）", () => {
  it("pattern 已入特征类型联合 + PatternParams 形状（kind/count/spacing?/angle?/axis）", () => {
    const t: LubanFeatureType = "pattern";
    expect(t).toBe("pattern");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
    // 线性：count 含原件、spacing 沿 axis（世界 X/Y/Z）
    const linear: PatternParams = { kind: "linear", count: 3, spacing: 10, axis: "X" };
    expect(linear.kind).toBe("linear");
    expect(linear.count).toBe(3);
    expect(linear.spacing).toBe(10);
    expect(linear.axis).toBe("X");
    // 圆周：绕世界 Z 过原点，angle 度制 (0,360]（count 含原件）
    const circular: PatternParams = { kind: "circular", count: 4, angle: 360, axis: "Z" };
    expect(circular.angle).toBe(360);
    expectTypeOf<PatternParams>().toEqualTypeOf<{
      kind: "linear" | "circular";
      count: number;
      spacing?: number;
      angle?: number;
      axis: "X" | "Y" | "Z";
      centered?: boolean;
      secondDirection?: PatternSecondDirection;
      oppositeDirection?: boolean;
      spacingExpression?: string;
      angleExpression?: string;
    }>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(linear))).toEqual(linear);
    expect(JSON.parse(JSON.stringify(circular))).toEqual(circular);
    const axes: PatternParams["axis"][] = ["X", "Y", "Z"];
    expect(axes).toEqual(["X", "Y", "Z"]);
    const kinds: PatternParams["kind"][] = ["linear", "circular"];
    expect(kinds).toEqual(["linear", "circular"]);
  });

  it("v1.62 PatternParams.secondDirection：线性第二方向网格形状 + JSON 往返", () => {
    const grid: PatternParams = {
      kind: "linear", count: 3, spacing: 6, axis: "X",
      secondDirection: { count: 2, spacing: 8, axis: "Y" },
    };
    expect(grid.secondDirection).toEqual({ count: 2, spacing: 8, axis: "Y" });
    const centered: PatternSecondDirection = { count: 3, spacing: 5, axis: "Y", centered: true };
    expect(centered.centered).toBe(true);
    expect(JSON.parse(JSON.stringify({ ...grid, secondDirection: centered })))
      .toEqual({ ...grid, secondDirection: centered });
    // v1.79（ADR-0020 S9）：第二方向对象形状（嵌套表达式键 additive）。
    expectTypeOf<PatternSecondDirection>().toEqualTypeOf<{
      count: number;
      spacing?: number;
      centered?: boolean;
      axis: "X" | "Y" | "Z";
      spacingExpression?: string;
    }>();
    const reversed: PatternParams = {
      kind: "linear", count: 3, spacing: 10, axis: "X", oppositeDirection: true,
    };
    expect(reversed.oppositeDirection).toBe(true);
    expect(JSON.parse(JSON.stringify(reversed))).toEqual(reversed);
  });

  it("v1.76 PatternParams.spacingExpression：可选设计意图；物化 spacing 快照保持必填；JSON 往返", () => {
    expectTypeOf<PatternParams["spacingExpression"]>().toEqualTypeOf<string | undefined>();
    const linear: PatternParams = {
      kind: "linear", count: 3, spacing: 10, axis: "X", spacingExpression: "#width * 2",
    };
    expect(linear.spacing).toBe(10); // 快照字段保持必填（有表达式时由后端物化覆盖）
    expect(linear.spacingExpression).toBe("#width * 2");
    expect(JSON.parse(JSON.stringify(linear))).toEqual(linear);
    // 旧载荷无新键：序列化不出现（旧 backend 逐字兼容）
    const legacy: PatternParams = { kind: "linear", count: 2, spacing: 5, axis: "Y" };
    expect("spacingExpression" in JSON.parse(JSON.stringify(legacy))).toBe(false);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("insertFeature/updateParams op 携带 pattern params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = { kind: "insertFeature", featureType: "pattern", params: { kind: "linear", count: 3, spacing: 10, axis: "X" } };
    const update: FeatureOp = { kind: "updateParams", featureId: "f1", params: { kind: "circular", count: 4, angle: 180, axis: "Z" } };
    expect(insert.featureType).toBe("pattern");
    expect((update.params as PatternParams).kind).toBe("circular");
  });
});

describe("B6 M-A3.1 v1.15 契约（NEW-body / body 读面 / 显式目标）", () => {
  it("ExtrudeParams.newBody 可选布尔；缺省向后兼容（旧载荷无键仍合法）；JSON 往返保持", () => {
    const withNew: ExtrudeParams = { profile: [], distance: 3, sketchId: "sk-1", newBody: true };
    const inlineNew: ExtrudeParams = { profile: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], distance: 2, newBody: true };
    const legacy: ExtrudeParams = { profile: [], distance: 3, sketchId: "sk-1" };
    expect(withNew.newBody).toBe(true);
    expect(inlineNew.newBody).toBe(true);
    expect(legacy.newBody).toBeUndefined();
    expectTypeOf<ExtrudeParams["newBody"]>().toEqualTypeOf<boolean | undefined>();
    expect(JSON.parse(JSON.stringify(withNew))).toEqual(withNew);
  });

  it("BodyRef 形状（bodyKey 单键）与 BodyInfo（active/sourceFeatureId/authored/name 可选面）", () => {
    const ref: BodyRef = { bodyKey: "0x15" };
    const active: BodyInfo = { bodyKey: "0x15", name: "Body 1", active: true, sourceFeatureId: "0x16", authored: true };
    const consumed: BodyInfo = { bodyKey: "0x18", active: false, authored: true };
    expect(ref.bodyKey).toBe("0x15");
    expect(active.sourceFeatureId).toBe("0x16");
    expect(consumed.active).toBe(false);
    expectTypeOf<BodyRef>().toEqualTypeOf<{ bodyKey: string; bodyId?: BodyId; refVersion?: 2 }>();
    expectTypeOf<BodyInfo>().toEqualTypeOf<{
      bodyKey: string;
      bodyId?: BodyId;
      partId?: PartId;
      refVersion?: 2;
      name?: string;
      active: boolean;
      sourceFeatureId?: string;
      authored?: boolean;
    }>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(active))).toEqual(active);
    expect(JSON.parse(JSON.stringify(consumed))).toEqual(consumed);
  });

  it("FeatureOp.insertFeature 增可选 targetBodyId（N>1 regular insert 显式目标；N≤1 legacy 可缺省）", () => {
    const targeted: FeatureOp = {
      kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1 }, targetBodyId: "0x18",
    };
    const legacy: FeatureOp = { kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1 } };
    const newBody: FeatureOp = {
      kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1, newBody: true }, targetBodyId: "0x15",
    };
    expect(targeted.targetBodyId).toBe("0x18");
    expect(legacy.targetBodyId).toBeUndefined();
    expect((newBody.params as ExtrudeParams).newBody).toBe(true);
    expectTypeOf<Extract<FeatureOp, { kind: "insertFeature" }>>().toEqualTypeOf<{
      kind: "insertFeature";
      featureType: LubanFeatureType;
      params: FeatureParams;
      targetBodyId?: string;
      targetBodyIds?: string[];
      paramsVersion?: 1 | 2;
      paramsDigest?: string;
    }>();
  });

  it("v1.15 新增 getBodies RPC 方法挂在类原型（只读 body 读面）", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getBodies).toBe("function");
  });

  it("v1.87 FeatureTreeEntry 可选稳定身份/可见性/生效属性（缺省=旧后端逐字）", () => {
    const legacy: FeatureTreeEntry = {
      id: "f1", featureType: "extrude", orderKey: 1, suppressed: false, status: 0, params: {},
    };
    const projected: FeatureTreeEntry = {
      id: "f1", featureType: "extrude", orderKey: 1, suppressed: false, status: 0, params: {},
      stableId: "11111111-1111-4111-8111-111111111111", visible: false, properties: { material: "steel" },
    };
    expect(legacy.stableId).toBeUndefined();
    expect(legacy.visible).toBeUndefined(); // absent = visible
    expect(legacy.properties).toBeUndefined(); // absent = no active config projection
    expect(projected.stableId).toBe("11111111-1111-4111-8111-111111111111");
    expect(projected.visible).toBe(false);
    expect(projected.properties).toEqual({ material: "steel" });
    expectTypeOf<FeatureTreeEntry["stableId"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<FeatureTreeEntry["visible"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<FeatureTreeEntry["properties"]>().toEqualTypeOf<Record<string, unknown> | undefined>();
    expect(JSON.parse(JSON.stringify(legacy))).toEqual(legacy);
    expect(JSON.parse(JSON.stringify(projected))).toEqual(projected);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("v1.70 重命名 RPC：renameFeature/renameBody 方法 + 可选 partStudioId + RenameResult/FeatureTreeEntry.name", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.renameFeature).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.renameBody).toBe("function");
    expectTypeOf<LubanFeatureRpcInterface["renameFeature"]>().toBeCallableWith("conn-1", "f1", "Housing", "sess-1");
    expectTypeOf<LubanFeatureRpcInterface["renameFeature"]>().toBeCallableWith("conn-1", "f1", "Housing", "sess-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["renameBody"]>().toBeCallableWith("conn-1", "0x15", "Housing", "sess-1");
    expectTypeOf<LubanFeatureRpcInterface["renameBody"]>().toBeCallableWith("conn-1", "0x15", "Housing", "sess-1", "ps-1");
    const ok: RenameResult = { ok: true, name: "Housing" };
    const rejected: RenameResult = { ok: false, error: "名称非法" };
    expect(ok).toEqual({ ok: true, name: "Housing" });
    expect(rejected).toEqual({ ok: false, error: "名称非法" });
    expectTypeOf<RenameResult>().toEqualTypeOf<{ ok: true; name: string } | { ok: false; error: string }>();
    const named: FeatureTreeEntry = { id: "f1", featureType: "extrude", orderKey: 1, suppressed: false, status: 0, params: {}, name: "Housing" };
    const derived: FeatureTreeEntry = { id: "f2", featureType: "extrude", orderKey: 2, suppressed: false, status: 0, params: {} };
    expect(named.name).toBe("Housing");
    expect(derived.name).toBeUndefined();
  });

  // B6 M-A3.2a：deleteFeature 的目标 body 契约（M3.1 报告 §6.4 的 M3.2 前置）。
  // 与 insertFeature 对齐：N>1 删除特征须显式 targetBodyId；N≤1 legacy 可缺省。
  it("FeatureOp.deleteFeature 增可选 targetBodyId（N>1 删除显式目标；N≤1 legacy 可缺省）", () => {
    const targeted: FeatureOp = { kind: "deleteFeature", featureId: "f1", targetBodyId: "0x18" };
    const legacy: FeatureOp = { kind: "deleteFeature", featureId: "f1" };
    expect(targeted.targetBodyId).toBe("0x18");
    expect(legacy.targetBodyId).toBeUndefined();
    expectTypeOf<Extract<FeatureOp, { kind: "deleteFeature" }>>().toEqualTypeOf<{
      kind: "deleteFeature";
      featureId: string;
      targetBodyId?: string;
    }>();
    // JSON 序列化往返保持（RPC 载荷形态；缺省键不出现）
    expect(JSON.parse(JSON.stringify(targeted))).toEqual(targeted);
    expect(JSON.parse(JSON.stringify(legacy))).toEqual(legacy);
    // 版本不因本字段变化（M-A3.1 已升 1.15，M-A3.2 不二次升版；B-model v1.17 为 scope 参数升版，
    // P2.2 v1.18 为注册表升版）。
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("insertFeature 与 deleteFeature 的 targetBodyId 同锚（FeatureOp 类型面可达；无私有扩展需求）", () => {
    type InsertTarget = Extract<FeatureOp, { kind: "insertFeature" }>["targetBodyId"];
    type DeleteTarget = Extract<FeatureOp, { kind: "deleteFeature" }>["targetBodyId"];
    expectTypeOf<DeleteTarget>().toEqualTypeOf<InsertTarget>();
  });
});

describe("M7 v1.10 契约（boolean 草图驱动——BooleanParams）", () => {
  it("BooleanParams：sketchId/regions/distance/operation 形状；operation 为 unite|subtract 字面量联合", () => {
    const single: BooleanParams = { sketchId: "sk-1", distance: 5, operation: "subtract" };
    const multi: BooleanParams = { sketchId: "sk-1", regions: [0, 2], distance: 5, operation: "unite" };
    expect(single.operation).toBe("subtract");
    expect(single.regions).toBeUndefined();
    expect(multi.regions).toEqual([0, 2]);
    expectTypeOf<BooleanParams>().toEqualTypeOf<{
      sketchId: string;
      regionIndex?: number;
      regions?: number[];
      /** v1.90 C3 regionRefs additive：v2 草图行的持久面域选择（与 extrude 同语义）。 */
      regionRefs?: readonly RegionRef[];
      distance: number;
      operation: "unite" | "subtract";
    }>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(multi))).toEqual(multi);
  });

  it("insertFeature op 携带布尔草图参数可构造（featureType 名不变：booleanAdd/booleanSubtract，operation 映射类型）", () => {
    const add: FeatureOp = { kind: "insertFeature", featureType: "booleanAdd", params: { sketchId: "sk-1", distance: 2, operation: "unite" } };
    const subtract: FeatureOp = {
      kind: "updateParams", featureId: "f1",
      params: { sketchId: "sk-1", regions: [1], distance: 3, operation: "subtract" },
    };
    expect(add.featureType).toBe("booleanAdd");
    expect(subtract.kind).toBe("updateParams");
    expect((subtract.params as BooleanParams).operation).toBe("subtract");
  });
});

describe("M6-b v1.7 契约（extrude symmetric 对称拉伸——T3）", () => {
  it("ExtrudeParams 带 symmetric 可构造（sketchId 与内联 profile 两模式同效）；缺省向后兼容", () => {
    // sketchId 模式（Tutorial 2 主路径）：对称拉伸 depth=总深
    const sketchMode: ExtrudeParams = { profile: [], distance: 3, sketchId: "sk-1", symmetric: true };
    expect(sketchMode.symmetric).toBe(true);
    // 内联 profile 模式：语义同效
    const inlineMode: ExtrudeParams = { profile: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], distance: 3, symmetric: true };
    expect(inlineMode.symmetric).toBe(true);
    // 旧载荷形态（无 symmetric 键）仍合法——缺省 false=单向拉伸（既有行为）
    const legacy: ExtrudeParams = { profile: [], distance: 3, sketchId: "sk-1" };
    expect(legacy.symmetric).toBeUndefined();
    expectTypeOf<ExtrudeParams["symmetric"]>().toEqualTypeOf<boolean | undefined>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(sketchMode))).toEqual(sketchMode);
  });
});

describe("M6-c v1.8 契约（extrude regions 多面域选择——T1 复合面域拉伸）", () => {
  it("ExtrudeParams 带 regions 数组可构造（多面域组合拉伸）；与 regionIndex/symmetric 正交组合", () => {
    // Tutorial 2 E3 形态：双面域组合 + 对称拉伸
    const dual: ExtrudeParams = { profile: [], distance: 15.875, sketchId: "sk-1", regions: [0, 2], symmetric: true };
    expect(dual.regions).toEqual([0, 2]);
    expect(dual.symmetric).toBe(true);
    // 多面域与单面域简写互斥（服务端 zod 拒收同给两键——类型层不禁止，运行时契约在 Registry）
    expectTypeOf<ExtrudeParams["regions"]>().toEqualTypeOf<number[] | undefined>();
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(dual))).toEqual(dual);
  });

  /* eslint-disable @typescript-eslint/no-deprecated -- 兼容旧形态契约测试（regionIndex） */
  it("regions 缺省向后兼容：regionIndex 简写与全缺省（=[0] 最大面域）两旧形态均合法", () => {
    // v1.7 旧形态：单面域简写（deprecated 但兼容保留一版）
    const legacySingle: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1", regionIndex: 2 };
    expect(legacySingle.regions).toBeUndefined();
    // 全缺省：无 regions 无 regionIndex → 服务端按 [0]=最大面域裁决（v1.6 以来既有行为）
    const legacyDefault: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1" };
    expect(legacyDefault.regions).toBeUndefined();
    expect(legacyDefault.regionIndex).toBeUndefined();
  });
  /* eslint-enable @typescript-eslint/no-deprecated */
});

describe("B6 M-A4.1 v1.16 契约（body boolean——BooleanBodiesParams）", () => {
  it("booleanBodies 已入特征类型联合（编译期逐字断言）", () => {
    const t: LubanFeatureType = "booleanBodies";
    expect(t).toBe("booleanBodies");
    expectTypeOf<LubanFeatureType>().toEqualTypeOf<"extrude" | "booleanAdd" | "booleanSubtract" | "fillet" | "chamfer" | "shell" | "revolve" | "loft" | "sweep" | "mirror" | "pattern" | "featurePattern" | "featureMirror" | "booleanBodies" | "hole" | "cPlane" | "faceExtrude" | "transform" | "splitPart" | "moveFace" | "draft" | "twistExtrude">();
  });

  it("BooleanBodiesParams：targets/tools BodyRef 数组 + operation 三值（v1 服务端拒 intersect）+ keepTools 精确形状", () => {
    const unite: BooleanBodiesParams = {
      targets: [{ bodyKey: "0x15" }], tools: [{ bodyKey: "0x18" }], operation: "unite", keepTools: false,
    };
    const subtractKeep: BooleanBodiesParams = {
      targets: [{ bodyKey: "0x15" }], tools: [{ bodyKey: "0x18" }, { bodyKey: "0x19" }], operation: "subtract", keepTools: true,
    };
    expect(unite.operation).toBe("unite");
    expect(subtractKeep.tools).toHaveLength(2);
    expect(subtractKeep.keepTools).toBe(true);
    expectTypeOf<BooleanBodiesParams>().toEqualTypeOf<{
      targets: BodyRef[];
      tools: BodyRef[];
      operation: "unite" | "subtract" | "intersect";
      keepTools: boolean;
    }>();
    // 契约保留 intersect（v1 服务端 zod/op 边界诚实拒收——类型面可达是刻意的）
    const reserved: BooleanBodiesParams["operation"] = "intersect";
    expect(reserved).toBe("intersect");
    // JSON 序列化往返保持（RPC 载荷形态）
    expect(JSON.parse(JSON.stringify(unite))).toEqual(unite);
    expect(JSON.parse(JSON.stringify(subtractKeep))).toEqual(subtractKeep);
  });

  it("insertFeature op 携带 booleanBodies params 可构造（FeatureParams 联合扩展回归锁）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "booleanBodies",
      params: { targets: [{ bodyKey: "0x15" }], tools: [{ bodyKey: "0x18" }], operation: "subtract", keepTools: false },
    };
    const update: FeatureOp = {
      kind: "updateParams", featureId: "f1",
      params: { targets: [{ bodyKey: "0x15" }], tools: [{ bodyKey: "0x18" }], operation: "unite", keepTools: true },
    };
    expect(insert.featureType).toBe("booleanBodies");
    expect((insert.params as BooleanBodiesParams).targets[0].bodyKey).toBe("0x15");
    expect((update.params as BooleanBodiesParams).keepTools).toBe(true);
    expectTypeOf<FeatureParams>().toEqualTypeOf<ExtrudeParams | FilletParams | ChamferParams | ShellParams | RevolveParams | BooleanParams | LoftParams | SweepParams | MirrorParams | PatternParams | BooleanBodiesParams | HoleParams | CPlaneParams | FaceExtrudeParams | FeaturePatternParams | FeatureMirrorParams | TransformParams | SplitPartParams | MoveFaceParams | DraftParams | TwistExtrudeParams>();
  });
});

describe("B-model P1 spike v1.17 契约（可选 Part Studio scope 参数）", () => {
  it("scope 参数可选：旧调用与新调用签名都合法（六个读/写方法同口径）", () => {
    expectTypeOf<LubanFeatureRpcInterface["getFeatureTree"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getFeatureTree"]>().toBeCallableWith("conn-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["applyFeatureOp"]>().toBeCallableWith(
      "conn-1",
      { kind: "undo" },
      "sess-1",
    );
    expectTypeOf<LubanFeatureRpcInterface["applyFeatureOp"]>().toBeCallableWith(
      "conn-1",
      { kind: "undo" },
      "sess-1",
      "ps-1",
    );
    expectTypeOf<LubanFeatureRpcInterface["previewFeatureOp"]>().toBeCallableWith(
      "conn-1",
      { kind: "redo" },
      "sess-1",
    );
    expectTypeOf<LubanFeatureRpcInterface["previewFeatureOp"]>().toBeCallableWith(
      "conn-1",
      { kind: "redo" },
      "sess-1",
      "ps-1",
    );
    expectTypeOf<LubanFeatureRpcInterface["getSketch"]>().toBeCallableWith("conn-1", "sk-1");
    expectTypeOf<LubanFeatureRpcInterface["getSketch"]>().toBeCallableWith("conn-1", "sk-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["listSketches"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["listSketches"]>().toBeCallableWith("conn-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["getBodies"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getBodies"]>().toBeCallableWith("conn-1", "ps-1");
  });

  it("scope 为末尾可选 string（不得为必填——旧调用兼容是硬约束）", () => {
    type TreeFn = LubanFeatureRpcInterface["getFeatureTree"];
    expectTypeOf<Parameters<TreeFn>[0]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<TreeFn>[1]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ReturnType<TreeFn>>().toEqualTypeOf<Promise<FeatureTreeEntry[]>>();
    // 写面：第 4 位是可选 scope（旧三参调用仍合法）
    type ApplyFn = LubanFeatureRpcInterface["applyFeatureOp"];
    expectTypeOf<Parameters<ApplyFn>[3]>().toEqualTypeOf<string | undefined>();
  });

  it("版本 1.30.0（revolve 多面域；cPlane 基准面 + SketchPlaneDto.sourceFeatureId；hole 沉头孔；面域有序环 + fillet 预览几何；v1.17 可选 scope 参数保持旧调用兼容）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("B-model P2.2 v1.18 契约（Part Studio 注册表 RPC）", () => {
  it("PartStudioInfo 精确形状（id/name/order/defModelId/physModelId）；JSON 往返保持", () => {
    const info: PartStudioInfo = {
      id: "3f5a2c4e-8b7d-4a1e-9f0b-2c6d8e1a4b5c",
      name: "Part Studio 1",
      order: 1,
      defModelId: "0x20000000001",
      physModelId: "0x20000000002",
    };
    expect(info.name).toBe("Part Studio 1");
    expect(info.order).toBe(1);
    expect(JSON.parse(JSON.stringify(info))).toEqual(info);
    expectTypeOf<PartStudioInfo>().toEqualTypeOf<{
      id: string;
      name: string;
      order: number;
      defModelId: string;
      physModelId: string;
    }>();
  });

  it("四方法签名：list/create/rename/delete（写方法 sessionId 必填；delete 返回 Promise<void>）", () => {
    expectTypeOf<LubanFeatureRpcInterface["listPartStudios"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["createPartStudio"]>().toBeCallableWith("conn-1", "Part Studio 1", "sess-1");
    expectTypeOf<LubanFeatureRpcInterface["renamePartStudio"]>().toBeCallableWith("conn-1", "ps-1", "Renamed", "sess-1");
    expectTypeOf<LubanFeatureRpcInterface["deletePartStudio"]>().toBeCallableWith("conn-1", "ps-1", "sess-1");
    type ListFn = LubanFeatureRpcInterface["listPartStudios"];
    type CreateFn = LubanFeatureRpcInterface["createPartStudio"];
    type RenameFn = LubanFeatureRpcInterface["renamePartStudio"];
    type DeleteFn = LubanFeatureRpcInterface["deletePartStudio"];
    expectTypeOf<Parameters<ListFn>[0]>().toEqualTypeOf<string>();
    expectTypeOf<ReturnType<ListFn>>().toEqualTypeOf<Promise<PartStudioInfo[]>>();
    expectTypeOf<Parameters<CreateFn>[1]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<CreateFn>[2]>().toEqualTypeOf<string>(); // 必填（1.18 未发布；写租约约束）
    expectTypeOf<ReturnType<CreateFn>>().toEqualTypeOf<Promise<PartStudioInfo>>();
    expectTypeOf<Parameters<RenameFn>[1]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<RenameFn>[2]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<RenameFn>[3]>().toEqualTypeOf<string>();
    expectTypeOf<ReturnType<RenameFn>>().toEqualTypeOf<Promise<PartStudioInfo>>();
    expectTypeOf<Parameters<DeleteFn>[2]>().toEqualTypeOf<string>();
    expectTypeOf<ReturnType<DeleteFn>>().toEqualTypeOf<Promise<void>>();
    // 编译期硬钉：少传 sessionId 不可调用（@ts-expect-error 未被使用即编译失败）
    // @ts-expect-error -- createPartStudio 的 sessionId 必填
    expectTypeOf<LubanFeatureRpcInterface["createPartStudio"]>().toBeCallableWith("conn-1", "Part Studio 1");
    // @ts-expect-error -- renamePartStudio 的 sessionId 必填
    expectTypeOf<LubanFeatureRpcInterface["renamePartStudio"]>().toBeCallableWith("conn-1", "ps-1", "Renamed");
    // @ts-expect-error -- deletePartStudio 的 sessionId 必填
    expectTypeOf<LubanFeatureRpcInterface["deletePartStudio"]>().toBeCallableWith("conn-1", "ps-1");
  });

  it("四方法挂在类原型；可选 scope 的旧方法签名不变（注册表不改变旧调用面）", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.listPartStudios).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.createPartStudio).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.renamePartStudio).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.deletePartStudio).toBe("function");
    expectTypeOf<LubanFeatureRpcInterface["getFeatureTree"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getFeatureTree"]>().toBeCallableWith("conn-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["applyFeatureOp"]>().toBeCallableWith("conn-1", { kind: "undo" }, "sess-1");
    expectTypeOf<LubanFeatureRpcInterface["applyFeatureOp"]>().toBeCallableWith("conn-1", { kind: "undo" }, "sess-1", "ps-1");
    expectTypeOf<LubanFeatureRpcInterface["getBodies"]>().toBeCallableWith("conn-1", "ps-1");
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("Tutorial 2 v1.19 契约（结构化子实体 + spline + 新约束 + operation + 质量属性）", () => {
  it("SketchSubEntityRef：数字（旧形态）/start-end/point/handle/origin", () => {
    const refs: SketchSubEntityRef[] = [
      1,
      { entity: 2, part: "start" },
      { entity: 3, part: "point", index: 0 },
      { entity: 4, part: "handle", index: 3 },
      { origin: true },
    ];
    expect(JSON.parse(JSON.stringify(refs))).toEqual(refs);
    expectTypeOf<SketchSubEntityRef>().toEqualTypeOf<
      number
      | { entity: number; part: "start" | "end" | "center" }
      | { entity: number; part: "point"; index: number }
      | { entity: number; part: "handle"; index: number }
      | { origin: true }
    >();
  });

  it("spline DTO：精确三次 controlPoints + fitPoints；line/arc 支持内联点", () => {
    const spline: SketchEntityDto = {
      kind: "spline", id: 18,
      fitPoints: [{ x: -41.275, y: -9.525 }, { x: 57.15, y: -61.9252 }],
      controlPoints: [
        { x: -41.275, y: -9.525 }, { x: -39.539240300655365, y: -40.3054840862751 },
        { x: 16.844818368554112, y: -60.51863729953766 }, { x: 57.15, y: -61.9252 },
      ],
      periodic: false,
    };
    const line: SketchEntityDto = { kind: "line", id: 1, p1: { x: 0, y: 0 }, p2: { x: 1, y: 0 } };
    const arc: SketchEntityDto = { kind: "arc", id: 7, center: { x: 57.15, y: -27.0002 }, radius: 15.875, startAngle: -Math.PI, sweepAngle: Math.PI / 2 };
    expect(spline.kind === "spline" && spline.controlPoints.length).toBe(4);
    expect(typeof line.p1).toBe("object");
    expect(typeof arc.center).toBe("object");
    expectTypeOf<Extract<SketchEntityDto, { kind: "spline" }>>().toEqualTypeOf<{
      kind: "spline"; id: number; fitPoints?: SketchPointDto[]; controlPoints: SketchPointDto[]; periodic?: boolean; construction?: boolean; projected?: SketchProjectedMarker;
    }>();
  });

  it("SketchConstraintDto v1.19 新 kind + 结构化 refs", () => {
    const constraints: SketchConstraintDto[] = [
      { kind: "midpoint", id: 1, refs: [5, { entity: 2, part: "start" }, { entity: 1, part: "end" }] },
      { kind: "length", id: 12, refs: [2], value: 82.55 },
      { kind: "tangent", id: 17, refs: [7, 6] },
      { kind: "offset", id: 41, refs: [16, 15, 6, 7], value: 19.05 },
      { kind: "fixed", id: 49, refs: [{ origin: true }] },
      { kind: "coincident", id: 46, refs: [{ entity: 18, part: "point", index: 1 }, { entity: 14, part: "start" }] },
    ];
    expect(constraints).toHaveLength(6);
    expectTypeOf<SketchConstraintDto["refs"]>().toEqualTypeOf<SketchSubEntityRef[]>();
  });

  it("Extrude/Revolve operation + mergeScope（同一特征内 ADD/REMOVE）", () => {
    const extrude: ExtrudeParams = { profile: [], distance: 50.8, sketchId: "sk-1", operation: "add", mergeScope: [{ bodyKey: "0x18" }], symmetric: true };
    const revolve: RevolveParams = { sketchId: "sk-1", axis: { sketchEntityId: 17 }, fullRevolve: true, operation: "add", mergeScope: [{ bodyKey: "0x18" }] };
    expect(extrude.operation).toBe("add");
    expect(revolve.mergeScope?.[0]?.bodyKey).toBe("0x18");
    expectTypeOf<ExtrudeParams["operation"]>().toEqualTypeOf<FeatureBooleanOperation | undefined>();
    expectTypeOf<RevolveParams["operation"]>().toEqualTypeOf<FeatureBooleanOperation | undefined>();
  });

  it("v1.24：ExtrudeParams.secondDirection（blind/throughAll + 可选方向）可构造", () => {
    const blind: ExtrudeParams = {
      profile: [], distance: 5, sketchId: "sk-1",
      secondDirection: { endBound: "blind", distanceMm: 3, direction: "backward" },
    };
    const throughAll: ExtrudeParams = {
      profile: [], distance: 5, sketchId: "sk-1",
      secondDirection: { endBound: "throughAll" },
    };
    expect(blind.secondDirection?.endBound).toBe("blind");
    expect(blind.secondDirection?.distanceMm).toBe(3);
    expect(throughAll.secondDirection?.direction).toBeUndefined();
    expectTypeOf<ExtrudeParams["secondDirection"]>().toEqualTypeOf<{
      endBound: "blind" | "throughAll"; distanceMm?: number; direction?: "forward" | "backward";
    } | undefined>();
  });

  it("v1.28：HoleParams（草图 point/顶点 + 沉头孔 + 盲孔/贯通 + 平底）可构造", () => {
    const blind: HoleParams = {
      sketchId: "sk-1", pointIds: [1, 2], diameterMm: 4, endBound: "blind", depthMm: 5, tipAngleDeg: 180,
    };
    const vertex: HoleVertexRef = { entityId: 3, part: "end" };
    const through: HoleParams = {
      sketchId: "sk-1", vertexRefs: [vertex, { entityId: 4, part: "center" }],
      diameterMm: 4, endBound: "throughAll",
    };
    const counterbore: HoleParams = {
      sketchId: "sk-1", pointIds: [1], diameterMm: 4, endBound: "throughAll",
      holeStyle: "counterbore", counterboreDiameterMm: 8, counterboreDepthMm: 3,
    };
    const countersink: HoleParams = {
      sketchId: "sk-1", pointIds: [1], diameterMm: 3.5, endBound: "throughAll",
      holeStyle: "countersink", countersinkDiameterMm: 6, countersinkAngleDeg: 90,
    };
    expect(blind.depthMm).toBe(5);
    expect(through.pointIds).toBeUndefined();
    expect(through.vertexRefs?.[0]?.part).toBe("end");
    expect(counterbore.counterboreDepthMm).toBe(3);
    expect(countersink.countersinkAngleDeg).toBe(90);
    expectTypeOf<HoleParams>().toEqualTypeOf<{
      sketchId: string; pointIds?: number[]; vertexRefs?: HoleVertexRef[]; diameterMm: number;
      diameterExpression?: string;
      holeStyle?: "simple" | "counterbore" | "countersink";
      counterboreDiameterMm?: number; counterboreDepthMm?: number;
      counterboreDiameterExpression?: string; counterboreDepthExpression?: string;
      countersinkDiameterMm?: number; countersinkAngleDeg?: number;
      countersinkDiameterExpression?: string; countersinkAngleExpression?: string;
      endBound: "blind" | "throughAll" | "upToNext"; depthMm?: number; depthExpression?: string;
      direction?: "forward" | "backward"; tipAngleDeg?: number;
      positionRefsV2?: readonly HolePositionRefV2[];
    }>();
  });

  it("v1.90 C3 hole additive：HolePositionRefV2 point/vertex 形状 + legacy 共存可构造", () => {
    const sketchId = `lbid_${"a".repeat(32)}` as SketchId;
    const entityId = `lbid_${"b".repeat(32)}` as SketchEntityId;
    const vertexId = `lbid_${"c".repeat(32)}` as SketchVertexId;
    const pointRef: HolePositionRefV2 = { kind: "point", sketchId, entityId };
    const vertexRef: HolePositionRefV2 = { kind: "vertex", sketchId, entityId, vertexId, role: "center" };
    const hole: HoleParams = {
      sketchId, positionRefsV2: [pointRef, vertexRef], diameterMm: 4, endBound: "throughAll",
    };
    expect(hole.positionRefsV2).toHaveLength(2);
    expect(hole.positionRefsV2?.[1]?.kind).toBe("vertex");
    const legacy: HoleParams = { sketchId: "sk-1", pointIds: [1], diameterMm: 4, endBound: "blind", depthMm: 5 };
    expect(legacy.positionRefsV2).toBeUndefined();
    expectTypeOf<HolePositionRefV2>().toEqualTypeOf<{
      readonly kind: "point" | "vertex";
      readonly sketchId: SketchId;
      readonly entityId: SketchEntityId;
      readonly vertexId?: SketchVertexId;
      readonly role?: SketchVertexRole;
    }>();
    expect(JSON.parse(JSON.stringify(hole))).toEqual(hole);
  });

  it("v1.90 C3 extrude upToVertex additive：ExtrudeVertexRefV2 point/vertex 形状 + legacy 互斥可表达", () => {
    const sketchId = `lbid_${"d".repeat(32)}` as SketchId;
    const entityId = `lbid_${"e".repeat(32)}` as SketchEntityId;
    const vertexId = `lbid_${"f".repeat(32)}` as SketchVertexId;
    const pointRef: ExtrudeVertexRefV2 = { kind: "point", sketchId, entityId };
    const vertexRef: ExtrudeVertexRefV2 = { kind: "vertex", sketchId, entityId, vertexId, role: "center" };
    const v2: ExtrudeParams = {
      profile: [], distance: 1, sketchId: "0x1", operation: "remove", endBound: "upToVertex",
      endVertexRefV2: pointRef,
    };
    const v2Vertex: ExtrudeParams = {
      profile: [], distance: 1, sketchId: "0x1", endBound: "upToVertex", endVertexRefV2: vertexRef,
    };
    expect(v2.endVertexRef).toBeUndefined();
    expect(v2.endVertexRefV2).toEqual(pointRef);
    expect(v2Vertex.endVertexRefV2?.kind).toBe("vertex");
    const legacy: ExtrudeParams = {
      profile: [], distance: 1, sketchId: "0x1", endBound: "upToVertex",
      endVertexRef: { sketchId: "0x2", entityId: 3, part: "end" },
    };
    expect(legacy.endVertexRefV2).toBeUndefined();
    expectTypeOf<ExtrudeParams["endVertexRefV2"]>().toEqualTypeOf<ExtrudeVertexRefV2 | undefined>();
    expectTypeOf<ExtrudeVertexRefV2>().toEqualTypeOf<{
      readonly kind: "point" | "vertex";
      readonly sketchId: SketchId;
      readonly entityId: SketchEntityId;
      readonly vertexId?: SketchVertexId;
      readonly role?: import("../modeling/sketch-ir.js").SketchVertexRole;
    }>();
    expect(JSON.parse(JSON.stringify(v2))).toEqual(v2);
    expect(JSON.parse(JSON.stringify(v2Vertex))).toEqual(v2Vertex);
  });

  it("MassPropertiesDto 形状 + getMassProperties 只读 RPC 签名", () => {
    const mp: MassPropertiesDto = { bodyKey: "0x18", volume: 357568.1766800494, centroid: { x: 1, y: 2, z: 3 }, surfaceArea: 49180.6 };
    expect(mp.volume).toBeGreaterThan(0);
    expectTypeOf<MassPropertiesDto>().toEqualTypeOf<{
      bodyKey: string; volume: number; centroid: { x: number; y: number; z: number }; surfaceArea?: number;
    }>();
    expect(typeof LubanFeatureRpcInterface.prototype.getMassProperties).toBe("function");
    expectTypeOf<LubanFeatureRpcInterface["getMassProperties"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getMassProperties"]>().toBeCallableWith("conn-1", "ps-1");
    expectTypeOf<ReturnType<LubanFeatureRpcInterface["getMassProperties"]>>().toEqualTypeOf<Promise<MassPropertiesDto[]>>();
  });
});

describe("v1.29/v1.31 契约（cPlane 基准面 / 平面点）", () => {
  it("CPlaneParams：参考基准面枚举 + 偏移/平面点原点 + 反转法线；JSON 往返保持", () => {
    const ref: CPlaneReference = "front";
    const minimal: CPlaneParams = { reference: ref };
    const offset: CPlaneParams = { reference: "right", offsetMm: -20, flipNormal: true };
    const pointPlane: CPlaneParams = { reference: "top", origin: { x: 1, y: 2, z: 3 }, flipNormal: true };
    expect(minimal.offsetMm).toBeUndefined();
    expect(offset.flipNormal).toBe(true);
    expect(pointPlane.origin).toEqual({ x: 1, y: 2, z: 3 });
    expect(JSON.parse(JSON.stringify(offset))).toEqual(offset);
    expect(JSON.parse(JSON.stringify(pointPlane))).toEqual(pointPlane);
    expectTypeOf<CPlaneParams>().toEqualTypeOf<{
      reference: "top" | "front" | "right";
      offsetMm?: number;
      origin?: { x: number; y: number; z: number };
      flipNormal?: boolean;
      line?: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } };
      angleDeg?: number;
      point?: { x: number; y: number; z: number };
      threePoints?: [
        { x: number; y: number; z: number },
        { x: number; y: number; z: number },
        { x: number; y: number; z: number },
      ];
    }>();
    // 编译期可用作 FeatureOp 载荷（联合扩展回归锁）
    const op: FeatureOp = { kind: "insertFeature", featureType: "cPlane", params: offset };
    expect(op.kind).toBe("insertFeature");
    // v1.43 LINE_POINT：线 + 过线点可构造且往返
    const linePoint: CPlaneParams = {
      reference: "top",
      line: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      point: { x: 0, y: 1, z: 1 },
    };
    expect(JSON.parse(JSON.stringify(linePoint))).toEqual(linePoint);
    // v1.44 THREE_POINT：三点可构造且往返
    const threePoints: CPlaneParams = {
      reference: "top",
      threePoints: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 1 }],
    };
    expect(JSON.parse(JSON.stringify(threePoints))).toEqual(threePoints);
    // v1.40 LINE_ANGLE：线 + 角度可构造且往返
    const lineAngle: CPlaneParams = {
      reference: "top",
      line: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      angleDeg: 45,
    };
    expect(JSON.parse(JSON.stringify(lineAngle))).toEqual(lineAngle);
  });

  it("SketchPlaneDto.sourceFeatureId：可选来源指针；旧三向量形态仍合法", () => {
    const legacy: SketchPlaneDto = {
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      xDir: { x: 1, y: 0, z: 0 },
    };
    const sourced: SketchPlaneDto = { ...legacy, sourceFeatureId: "0x42" };
    expect(legacy.sourceFeatureId).toBeUndefined();
    expect(sourced.sourceFeatureId).toBe("0x42");
    expectTypeOf<SketchPlaneDto["sourceFeatureId"]>().toEqualTypeOf<string | undefined>();
  });
});

describe("v1.30 契约（revolve 多面域）", () => {
  it("regions 下标数组进入 FeatureOp 载荷；缺省/空数组形态不被契约层改写", () => {
    const op: FeatureOp = {
      kind: "insertFeature",
      featureType: "revolve",
      params: { sketchId: "sk-1", regions: [0, 2], axis: { sketchEntityId: 3 }, fullRevolve: true, operation: "new" },
    };
    expect(op.kind).toBe("insertFeature");
    const params = op.kind === "insertFeature" ? op.params as RevolveParams : undefined;
    expect(params?.regions).toEqual([0, 2]);
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- asserts the legacy field stayed absent
    expect(params?.regionIndex).toBeUndefined();
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("版本 1.30.0（revolve regions 多面域；旧 regionIndex 简写保留一版）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.36 契约（Transform 刚体变换；ADR-0010 切片 1）", () => {
  it("TransformParams 平移/旋转/副本形态往返；transform 进入 Feature 联合", () => {
    const translate: TransformParams = { translation: { x: 30, y: 0, z: 0 }, copy: true };
    const rotate: TransformParams = {
      rotation: { axisOrigin: { x: 0, y: 0, z: 0 }, axisDirection: { x: 0, y: 0, z: 1 }, angleDeg: 90 },
    };
    const both: TransformParams = {
      translation: { x: 1, y: 2, z: 3 },
      rotation: { axisDirection: { x: 1, y: 0, z: 0 }, angleDeg: -45 },
      copy: false,
    };
    const op: FeatureOp = { kind: "insertFeature", featureType: "transform", params: translate };
    expect(op.kind).toBe("insertFeature");
    expect(op.kind === "insertFeature" ? op.params : undefined).toEqual(translate);
    expectTypeOf<TransformParams>().toEqualTypeOf<{
      translation?: { x: number; y: number; z: number };
      rotation?: {
        axisOrigin?: { x: number; y: number; z: number };
        axisDirection: { x: number; y: number; z: number };
        angleDeg: number;
      };
      scale?: number;
      scaleAxes?: { x: number; y: number; z: number };
      scaleOrigin?: { x: number; y: number; z: number };
      copy?: boolean;
    }>();
    expect(JSON.parse(JSON.stringify({ translate, rotate, both }))).toEqual({ translate, rotate, both });
  });

  it("v1.39 SplitPartParams 单侧世界平面可构造且往返", () => {
    const params: SplitPartParams = { plane: "YZ", offsetMm: 10, keepSide: "positive" };
    const op: FeatureOp = { kind: "insertFeature", featureType: "splitPart", params };
    expect(op.kind).toBe("insertFeature");
    expect(op.kind === "insertFeature" ? op.params : undefined).toEqual(params);
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("v1.45 scaleAxes 非均匀缩放可构造且往返（与 scale 同给由后端拒收）", () => {
    const params: TransformParams = {
      scaleAxes: { x: 2, y: 1, z: 0.5 },
      scaleOrigin: { x: 5, y: 5, z: 5 },
      copy: true,
    };
    const op: FeatureOp = { kind: "insertFeature", featureType: "transform", params };
    expect(op.kind).toBe("insertFeature");
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
  });

  it("v1.38 scale/scaleOrigin 可构造且往返（scale=1 形态仍由后端拒收）", () => {
    const scaled: TransformParams = { scale: 2, scaleOrigin: { x: 5, y: 5, z: 5 }, copy: true };
    const op: FeatureOp = { kind: "insertFeature", featureType: "transform", params: scaled };
    expect(op.kind).toBe("insertFeature");
    expect(op.kind === "insertFeature" ? op.params : undefined).toEqual(scaled);
    expect(JSON.parse(JSON.stringify(scaled))).toEqual(scaled);
  });
});

describe("v1.35 契约（草图→草图投影；ADR-0009 切片 1a）", () => {
  it("insertSketch.projections + projected 标记可构造且往返（line/circle/arc/point）", () => {
    const request = { sourceSketchId: "0x2000000000a", sourceEntityId: 11, entityId: 101 };
    const marker: SketchProjectedMarker = { kind: "projected", source: { kind: "sketchEntity", sketchId: request.sourceSketchId, entityId: request.sourceEntityId } };
    const entities: SketchEntityDto[] = [
      { kind: "point", id: 102, x: 0, y: 0, projected: marker },
      { kind: "point", id: 103, x: 10, y: 0, projected: marker },
      { kind: "line", id: 101, p1: 102, p2: 103, projected: marker },
      { kind: "circle", id: 201, center: { x: 5, y: 5 }, radius: 2, projected: marker },
    ];
    const op: FeatureOp = { kind: "insertSketch", entities, constraints: [], projections: [request] };
    expect(op.kind).toBe("insertSketch");
    expect(op.kind === "insertSketch" ? op.projections?.[0]?.entityId : undefined).toBe(101);
    expect(JSON.parse(JSON.stringify(op))).toEqual(op);
    // 旧载荷（无 projections / 无 projected）逐字兼容
    const legacy: FeatureOp = { kind: "insertSketch", entities: [{ kind: "line", id: 1, p1: { x: 0, y: 0 }, p2: { x: 1, y: 0 } }], constraints: [] };
    expect(JSON.parse(JSON.stringify(legacy))).toEqual(legacy);
  });
});

describe("v1.34 契约（featurePattern FEATURE 阵列）", () => {
  it("featurePattern 进入联合 + FeaturePatternParams 形状（sourceFeatureId/kind/count/axis）", () => {
    const linear: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "linear",
      count: 3,
      spacing: 10,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
    };
    const circular: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "circular",
      count: 4,
      angle: 360,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } },
    };
    const op: FeatureOp = { kind: "insertFeature", featureType: "featurePattern", params: linear };
    expect(op.kind).toBe("insertFeature");
    expectTypeOf<FeaturePatternParams>().toEqualTypeOf<{
      sourceFeatureId?: string;
      sourceFeatureIds?: string[];
      kind: "linear" | "circular";
      count: number;
      spacing?: number;
      angle?: number;
      axis: PatternAxisLine;
      centered?: boolean;
      secondDirection?: FeaturePatternSecondDirection;
      spacingExpression?: string;
      angleExpression?: string;
    }>();
    expectTypeOf<PatternAxisLine["direction"]>().toEqualTypeOf<{ x: number; y: number; z: number }>();
    expect(circular.axis.direction.z).toBe(1);
    expect(JSON.parse(JSON.stringify(linear))).toEqual(linear);
    const multi: FeaturePatternParams = {
      sourceFeatureIds: ["0x2000000000a", "0x2000000000b"],
      kind: "linear",
      count: 2,
      spacing: 5,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
    };
    expect(JSON.parse(JSON.stringify(multi))).toEqual(multi);

    const secondDirection: FeaturePatternSecondDirection = {
      count: 2,
      spacing: 5,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 1, z: 0 } },
      centered: false,
    };
    // v1.79（ADR-0020 S9）：第二方向对象形状（嵌套表达式键 additive）。
    expectTypeOf<FeaturePatternSecondDirection>().toEqualTypeOf<{
      count: number;
      spacing?: number;
      axis: PatternAxisLine;
      centered?: boolean;
      spacingExpression?: string;
    }>();
    const grid: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "linear",
      count: 3,
      spacing: 6,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      secondDirection,
    };
    expect(JSON.parse(JSON.stringify(grid))).toEqual(grid);
  });

  it("v1.76 FeaturePatternParams.spacingExpression：与 PART 阵列同口径（可选、物化 spacing、JSON 往返）", () => {
    expectTypeOf<FeaturePatternParams["spacingExpression"]>().toEqualTypeOf<string | undefined>();
    const linear: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "linear", count: 3, spacing: 10,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      spacingExpression: "#width",
    };
    expect(linear.spacing).toBe(10);
    expect(linear.spacingExpression).toBe("#width");
    expect(JSON.parse(JSON.stringify(linear))).toEqual(linear);
    const legacy: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "linear", count: 2, spacing: 5,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 1, z: 0 } },
    };
    expect("spacingExpression" in JSON.parse(JSON.stringify(legacy))).toBe(false);
  });
});


describe("v1.42 契约（moveFace 面偏移）", () => {
  it("MoveFaceParams 形状 + JSON 往返", () => {
    const params: MoveFaceParams = {
      faces: [{ nodeId: 1, entityId: 6 }],
      distanceMm: -2,
    };
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    expectTypeOf<MoveFaceParams>().toEqualTypeOf<{
      faces: LubanTopologyId[];
      faceRefsV2?: FaceRef[];
      distanceMm?: number;
      distancesMm?: number[];
    }>();
    const op: FeatureOp = { kind: "insertFeature", featureType: "moveFace", params };
    expect(op.featureType).toBe("moveFace");
    const perFace: MoveFaceParams = {
      faces: [{ nodeId: 1, entityId: 6 }, { nodeId: 1, entityId: 7 }],
      distancesMm: [2, 5],
    };
    expect(JSON.parse(JSON.stringify(perFace))).toEqual(perFace);
  });
});


describe("v1.47 契约（featureMirror 特征镜像）", () => {
  it("FeatureMirrorParams 形状 + JSON 往返", () => {
    const params: FeatureMirrorParams = {
      sourceFeatureId: "0x2000000000a",
      planeLine: { origin: { x: 20, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 } },
    };
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    expectTypeOf<FeatureMirrorParams>().toEqualTypeOf<{
      sourceFeatureId?: string;
      sourceFeatureIds?: string[];
      planeLine: MirrorPlaneLine;
    }>();
    const op: FeatureOp = { kind: "insertFeature", featureType: "featureMirror", params };
    expect(op.featureType).toBe("featureMirror");
    const multi: FeatureMirrorParams = {
      sourceFeatureIds: ["0x2000000000a", "0x2000000000b"],
      planeLine: { origin: { x: 20, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 } },
    };
    expect(JSON.parse(JSON.stringify(multi))).toEqual(multi);
  });
});

describe("v1.64 契约（faceExtrude startOffset + draft；ADR-0016 切片 A1）", () => {
  it("FaceExtrudeParams 新增可选字段：旧载荷无新键保持逐字合法", () => {
    const legacy: FaceExtrudeParams = {
      bodyId: "0x15", faceRef: { nodeId: 1, entityId: 6 }, operation: "add", endBound: "blind", depthMm: 1,
    };
    expect(legacy.startOffsetMm).toBeUndefined();
    expect(legacy.draftAngleDeg).toBeUndefined();
    expect(legacy.draftPullDirection).toBeUndefined();
    // 旧载荷序列化不出现新键（旧 backend 逐字兼容）
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["bodyId", "faceRef", "operation", "endBound", "depthMm"]);

    const drafted: FaceExtrudeParams = {
      ...legacy,
      startOffsetMm: 0,
      draftAngleDeg: 10,
      draftPullDirection: true,
    };
    expect(JSON.parse(JSON.stringify(drafted))).toEqual(drafted);
    expectTypeOf<FaceExtrudeParams["startOffsetMm"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<FaceExtrudeParams["draftAngleDeg"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<FaceExtrudeParams["draftPullDirection"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<FaceExtrudeParams["splitByLine"]>().toEqualTypeOf<FaceExtrudeSplitLine | undefined>();
    expectTypeOf<FaceExtrudeParams["noOpEvidence"]>().toEqualTypeOf<string | undefined>();
    const split: FaceExtrudeParams = {
      ...legacy,
      splitByLine: {
        start: { x: 1, y: 2, z: 10 },
        end: { x: 9, y: 8, z: 10 },
        keepSide: "left",
      },
    };
    expect(split.splitByLine?.keepSide).toBe("left");
  });

  it("接口版本 1.95.0（当前列车 S4c-1 entityClass additive；1.93.0 为上一未签列车，1.92.0 为上一已签列车）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.72 契约（ADR-0020 S3：VariableDto.type?/description?）", () => {
  it("VariableType 精确四值联合", () => {
    expectTypeOf<VariableType>().toEqualTypeOf<"length" | "angle" | "number" | "any">();
    const types: VariableType[] = ["length", "angle", "number", "any"];
    expect(types).toHaveLength(4);
  });

  it("旧三字段载荷逐字合法（type 缺省=length 由后端解释）；带类型/说明往返保持", () => {
    const legacy: VariableDto = { id: "v1", name: "width", expression: "10" };
    expect(legacy.type).toBeUndefined();
    expect(legacy.description).toBeUndefined();

    const typed: VariableDto = {
      id: "v2", name: "ang", expression: "45", type: "angle", description: "俯仰角",
    };
    expect(typed.type).toBe("angle");
    expect(typed.description).toBe("俯仰角");
    expect(JSON.parse(JSON.stringify(typed))).toEqual(typed);

    // updateVariables 整表载荷随 FeatureOp 往返（additive 字段不丢）
    const op: FeatureOp = { kind: "updateVariables", variables: [legacy, typed] };
    expect(JSON.parse(JSON.stringify(op))).toEqual(op);
  });

  it("接口版本 1.95.0（当前列车 S4c-1 entityClass additive；S12 圆周阵列角度表达式在 1.89.0 及之前）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.73 契约（ADR-0020 S4a：ExtrudeParams.distanceExpression）", () => {
  it("distance 保持必填（物化快照）；distanceExpression 为可选设计意图字符串", () => {
    expectTypeOf<ExtrudeParams["distance"]>().toEqualTypeOf<number>();
    expectTypeOf<ExtrudeParams["distanceExpression"]>().toEqualTypeOf<string | undefined>();

    const legacy: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1" };
    expect(legacy.distanceExpression).toBeUndefined();
    // 旧载荷序列化不出现新键（旧 backend 逐字兼容）
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["profile", "distance", "sketchId"]);

    const expressed: ExtrudeParams = {
      profile: [], distance: 20, sketchId: "sk-1", distanceExpression: "#width * 2",
    };
    expect(expressed.distance).toBe(20);
    expect(expressed.distanceExpression).toBe("#width * 2");
    expect(JSON.parse(JSON.stringify(expressed))).toEqual(expressed);
  });

  it("表达式随 insertFeature/updateParams op 载荷往返（additive 字段不丢；DSL 见 opDsl.test）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "extrude",
      params: { profile: [], distance: 20, sketchId: "sk-1", distanceExpression: "#width * 2" },
    };
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    expect(insert.kind === "insertFeature" ? (insert.params as ExtrudeParams).distanceExpression : undefined)
      .toBe("#width * 2");

    const update: FeatureOp = {
      kind: "updateParams", featureId: "f-1",
      params: { profile: [], distance: 10, sketchId: "sk-1", distanceExpression: "5 * 2" },
    };
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);
  });
});

describe("v1.71 契约（ADR-0020：SketchConstraintDto.expression + VariableDto/updateVariables/getVariables）", () => {
  it("SketchConstraintDto.expression：可选设计意图字符串；旧载荷无该键逐字合法", () => {
    const legacy: SketchConstraintDto = { kind: "length", id: 12, refs: [2], value: 82.55 };
    expect(legacy.expression).toBeUndefined();
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["kind", "id", "refs", "value"]);

    const withExpression: SketchConstraintDto = {
      kind: "distance", id: 13, refs: [2, 3], value: 50.8, expression: "#width * 2",
    };
    expect(withExpression.expression).toBe("#width * 2");
    expect(JSON.parse(JSON.stringify(withExpression))).toEqual(withExpression);
    expectTypeOf<SketchConstraintDto["expression"]>().toEqualTypeOf<string | undefined>();

    // 表达式随草图 op 载荷往返（insertSketch/updateSketch 同一 DTO）
    const op: FeatureOp = {
      kind: "updateSketch", sketchId: "sk-1",
      entities: [{ kind: "line", id: 2, p1: 1, p2: 3 }],
      constraints: [withExpression],
    };
    expect(op.kind === "updateSketch" ? op.constraints[0]?.expression : undefined).toBe("#width * 2");
    expect(JSON.parse(JSON.stringify(op))).toEqual(op);
  });

  it("VariableDto 精确形状（三 string + v1.72 可选 type/description）且 JSON 往返保持", () => {
    const variable: VariableDto = { id: "v1", name: "width", expression: "25.4 * 2" };
    expect(variable.name).toBe("width");
    expectTypeOf<VariableDto>().toEqualTypeOf<{
      id: string; name: string; expression: string; type?: VariableType; description?: string;
    }>();
    expect(JSON.parse(JSON.stringify(variable))).toEqual(variable);
  });

  it("FeatureOp.updateVariables 变体可构造（整表覆写；既有分支回归锁）", () => {
    const variables: VariableDto[] = [
      { id: "v1", name: "width", expression: "25.4 * 2" },
      { id: "v2", name: "height", expression: "#width / 2" },
    ];
    const op: FeatureOp = { kind: "updateVariables", variables };
    expect(op.kind).toBe("updateVariables");
    expect(op.variables).toHaveLength(2);
    expectTypeOf<Extract<FeatureOp, { kind: "updateVariables" }>>().toEqualTypeOf<{
      kind: "updateVariables";
      variables: VariableDto[];
    }>();
    expect(JSON.parse(JSON.stringify(op))).toEqual(op);

    // 既有分支仍可赋值（回归锁：新增变体不改变旧形态）
    const legacy: FeatureOp[] = [
      { kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 1 } },
      { kind: "updateParams", featureId: "f1", params: { profile: [], distance: 1 } },
      { kind: "deleteFeature", featureId: "f1" },
      { kind: "setFeatureSuppressed", featureId: "f1", suppressed: false },
      { kind: "reorderFeature", featureId: "f1", to: 1 },
      { kind: "updateSketchConstraint", sketchId: "sk-1", constraintId: 10, value: 5 },
      { kind: "insertSketch", entities: [], constraints: [] },
      { kind: "updateSketch", sketchId: "sk-1", entities: [], constraints: [] },
      { kind: "deleteSketch", sketchId: "sk-1" },
      { kind: "undo" },
      { kind: "redo" },
    ];
    expect(legacy).toHaveLength(11);
  });

  it("getVariables RPC：方法挂类原型 + scope 可选签名 + 返回 Promise<VariableDto[]>", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getVariables).toBe("function");
    expectTypeOf<LubanFeatureRpcInterface["getVariables"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getVariables"]>().toBeCallableWith("conn-1", "ps-1");
    type GetVariablesFn = LubanFeatureRpcInterface["getVariables"];
    expectTypeOf<Parameters<GetVariablesFn>[1]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ReturnType<GetVariablesFn>>().toEqualTypeOf<Promise<VariableDto[]>>();
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.74 契约（ADR-0020 S4c：其他特征数值字段表达式）", () => {
  const topo = (entityId: number): LubanTopologyId => ({ nodeId: 1, entityId });
  const edgeRef = (entityId: number): FilletEdgeRef => ({ edge: topo(entityId) });

  it("FilletParams.radiusExpression / ShellParams.defaultDistanceExpression：可选设计意图，目标数值仍必填", () => {
    expectTypeOf<FilletParams["radius"]>().toEqualTypeOf<number>();
    expectTypeOf<FilletParams["radiusExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ShellParams["defaultDistance"]>().toEqualTypeOf<number>();
    expectTypeOf<ShellParams["defaultDistanceExpression"]>().toEqualTypeOf<string | undefined>();

    const fillet: FilletParams = { radius: 8, radiusExpression: "#r * 2", propagateSmooth: true, edges: [edgeRef(3)] };
    expect(fillet.radius).toBe(8);
    expect(fillet.radiusExpression).toBe("#r * 2");
    expect(JSON.parse(JSON.stringify(fillet))).toEqual(fillet);

    // shell 允许负/0 物化快照（有符号 length）
    const shell: ShellParams = {
      defaultDistance: -0.2, defaultDistanceExpression: "0 - 0.2", faces: [topo(3)], distances: 0,
    };
    expect(shell.defaultDistance).toBe(-0.2);
    expect(shell.defaultDistanceExpression).toBe("0 - 0.2");
    expect(JSON.parse(JSON.stringify(shell))).toEqual(shell);
  });

  it("HoleParams.diameterExpression/depthExpression：目标 diameterMm/depthMm 必填（blind 深度）", () => {
    expectTypeOf<HoleParams["diameterExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<HoleParams["depthExpression"]>().toEqualTypeOf<string | undefined>();
    const hole: HoleParams = {
      sketchId: "sk-1", diameterMm: 6.35, diameterExpression: "#holeDia",
      endBound: "blind", depthMm: 5, depthExpression: "#plateT / 2",
    };
    expect(hole.diameterMm).toBe(6.35);
    expect(hole.depthMm).toBe(5);
    expect(JSON.parse(JSON.stringify(hole))).toEqual(hole);
  });

  it("ExtrudeParams 四个新表达式键：旧载荷不出现新键；全键往返保持", () => {
    expectTypeOf<ExtrudeParams["secondDirectionDistanceExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ExtrudeParams["startOffsetExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ExtrudeParams["thinThicknessExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ExtrudeParams["draftAngleExpression"]>().toEqualTypeOf<string | undefined>();

    const legacy: ExtrudeParams = { profile: [], distance: 5, sketchId: "sk-1" };
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["profile", "distance", "sketchId"]);

    const expressed: ExtrudeParams = {
      profile: [], distance: 10, sketchId: "sk-1",
      secondDirection: { endBound: "blind", distanceMm: 5, direction: "backward" },
      secondDirectionDistanceExpression: "#d2",
      startOffsetMm: -2, startOffsetExpression: "0 - #off",
      draftAngleDeg: 5, draftAngleExpression: "#deg / 2",
    };
    expect(expressed.secondDirectionDistanceExpression).toBe("#d2");
    expect(JSON.parse(JSON.stringify(expressed))).toEqual(expressed);

    const thin: ExtrudeParams = {
      profile: [], distance: 10, sketchId: "sk-1", bodyType: "THIN", thinThicknessMm: 1,
      thinThicknessExpression: "#wall",
    };
    expect(thin.thinThicknessExpression).toBe("#wall");
    expect(JSON.parse(JSON.stringify(thin))).toEqual(thin);
  });

  it("RevolveParams.angleExpression：度书写、angle 弧度物化快照保持必填（非全周）", () => {
    expectTypeOf<RevolveParams["angleExpression"]>().toEqualTypeOf<string | undefined>();
    const revolve: RevolveParams = {
      sketchId: "sk-1", axis: { sketchEntityId: 14 }, fullRevolve: false,
      angle: Math.PI / 2, angleExpression: "90",
    };
    expect(revolve.angle).toBeCloseTo(Math.PI / 2, 12);
    expect(revolve.angleExpression).toBe("90");
    expect(JSON.parse(JSON.stringify(revolve))).toEqual(revolve);
  });

  it("表达式随 insertFeature/updateParams op 载荷往返（additive 字段不丢）", () => {
    const ops: FeatureOp[] = [
      {
        kind: "insertFeature", featureType: "fillet",
        params: { radius: 8, radiusExpression: "#r * 2", propagateSmooth: true, edges: [edgeRef(3)] },
      },
      {
        kind: "insertFeature", featureType: "shell",
        params: { defaultDistance: -0.2, defaultDistanceExpression: "0 - #t", faces: [topo(3)], distances: 0 },
      },
      {
        kind: "insertFeature", featureType: "hole",
        params: {
          sketchId: "sk-1", diameterMm: 6.35, diameterExpression: "#holeDia",
          endBound: "blind", depthMm: 5, depthExpression: "#plateT / 2",
        },
      },
      {
        kind: "updateParams", featureId: "f-1",
        params: {
          profile: [], distance: 10, sketchId: "sk-1",
          secondDirection: { endBound: "blind", distanceMm: 5 },
          secondDirectionDistanceExpression: "#d2", startOffsetExpression: "0 - #off",
          bodyType: "THIN", thinThicknessMm: 1, thinThicknessExpression: "#wall",
          draftAngleDeg: 5, draftAngleExpression: "#deg / 2",
        },
      },
      {
        kind: "updateParams", featureId: "f-2",
        params: {
          sketchId: "sk-1", axis: { sketchEntityId: 14 }, fullRevolve: false,
          angle: Math.PI, angleExpression: "180",
        },
      },
    ];
    for (const op of ops)
      expect(JSON.parse(JSON.stringify(op))).toEqual(op);
  });

  it("接口版本 1.95.0（当前列车 S4c-1 entityClass additive；S12 圆周阵列角度表达式在 1.89.0 及之前）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.77 契约（ADR-0020 S7：ChamferParams.values1Expression/values2Expression）", () => {
  const edgeRef: FilletEdgeRef = { edge: { nodeId: 1, entityId: 3 } };

  it("两个表达式键均为可选设计意图；values1/values2 保持物化快照（旧载荷无新键）", () => {
    expectTypeOf<ChamferParams["values1Expression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ChamferParams["values2Expression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ChamferParams["values1"]>().toEqualTypeOf<number | number[]>();
    expectTypeOf<ChamferParams["values2"]>().toEqualTypeOf<number | number[] | undefined>();

    const legacy: ChamferParams = { mode: 1, propagateSmooth: true, edges: [edgeRef], values1: 0.1 };
    expect(legacy.values1Expression).toBeUndefined();
    expect(legacy.values2Expression).toBeUndefined();
    // 旧载荷序列化不出现新键（旧 backend 逐字兼容）
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["mode", "propagateSmooth", "edges", "values1"]);
  });

  it("mode 2（等距离/两个距离）与 mode 3（距离和角度）可携带两个表达式；JSON 往返保持", () => {
    // UI 等距离：Web 同时发送两个原文相同的表达式，后端各自独立物化。
    const equal: ChamferParams = {
      mode: 2, propagateSmooth: true, edges: [edgeRef], values1: 0.1, values2: 0.1,
      values1Expression: "#width", values2Expression: "#width",
    };
    expect(equal.values1Expression).toBe("#width");
    expect(equal.values2Expression).toBe("#width");
    expect(JSON.parse(JSON.stringify(equal))).toEqual(equal);

    // mode 3：values2 表达式按度书写（物化 values2 为弧度）——契约注释语义，载荷形态仅字符串。
    const distanceAngle: ChamferParams = {
      mode: 3, propagateSmooth: false, edges: [edgeRef], values1: 0.1, values2: Math.PI / 4,
      values1Expression: "#d", values2Expression: "#ang",
    };
    expect(distanceAngle.values2).toBeCloseTo(Math.PI / 4, 12);
    expect(JSON.parse(JSON.stringify(distanceAngle))).toEqual(distanceAngle);
  });

  it("表达式随 insertFeature/updateParams op 载荷往返（additive 字段不丢）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "chamfer",
      params: {
        mode: 2, propagateSmooth: true, edges: [edgeRef], values1: 0.1, values2: 0.1,
        values1Expression: "#width", values2Expression: "#width",
      },
    };
    expect(insert.kind).toBe("insertFeature");
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);

    const update: FeatureOp = {
      kind: "updateParams", featureId: "f-1",
      params: {
        mode: 3, propagateSmooth: true, edges: [edgeRef], values1: 0.1, values2: Math.PI / 4,
        values1Expression: "#d", values2Expression: "#ang",
      },
    };
    expect(update.kind).toBe("updateParams");
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);
  });
});

describe("v1.78 契约（ADR-0020 S8：HoleParams 沉头/锥口字段表达式）", () => {
  it("四个表达式键均为可选设计意图；数值目标保持必填物化快照（旧载荷无新键）", () => {
    expectTypeOf<HoleParams["counterboreDiameterExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<HoleParams["counterboreDepthExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<HoleParams["countersinkDiameterExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<HoleParams["countersinkAngleExpression"]>().toEqualTypeOf<string | undefined>();

    const legacy: HoleParams = { sketchId: "sk-1", diameterMm: 4, endBound: "throughAll" };
    expect(legacy.counterboreDiameterExpression).toBeUndefined();
    expect(legacy.counterboreDepthExpression).toBeUndefined();
    expect(legacy.countersinkDiameterExpression).toBeUndefined();
    expect(legacy.countersinkAngleExpression).toBeUndefined();
    // 旧载荷序列化不出现新键（旧 backend 逐字兼容）
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["sketchId", "diameterMm", "endBound"]);
  });

  it("counterbore：直径/深度表达式与主孔径表达式共存；JSON 往返保持", () => {
    const hole: HoleParams = {
      sketchId: "sk-1", pointIds: [1], diameterMm: 1, diameterExpression: "#holeDia",
      endBound: "blind", depthMm: 1, depthExpression: "#plateT",
      holeStyle: "counterbore",
      counterboreDiameterMm: 1, counterboreDepthMm: 1,
      counterboreDiameterExpression: "#holeDia * 2", counterboreDepthExpression: "#plateT / 2",
    };
    expect(hole.counterboreDiameterMm).toBe(1); // 物化快照（后端写入时覆盖）
    expect(hole.counterboreDepthMm).toBe(1);
    expect(hole.counterboreDiameterExpression).toBe("#holeDia * 2");
    expect(hole.counterboreDepthExpression).toBe("#plateT / 2");
    expect(JSON.parse(JSON.stringify(hole))).toEqual(hole);
  });

  it("countersink：锥口直径/角度表达式（角度按度书写/物化）；JSON 往返保持", () => {
    const hole: HoleParams = {
      sketchId: "sk-1", pointIds: [1], diameterMm: 3.5, endBound: "throughAll",
      holeStyle: "countersink", countersinkDiameterMm: 1, countersinkAngleDeg: 1,
      countersinkDiameterExpression: "#holeDia * 2", countersinkAngleExpression: "#ang",
    };
    expect(hole.countersinkAngleDeg).toBe(1); // 度制物化快照（不换算弧度）
    expect(hole.countersinkDiameterExpression).toBe("#holeDia * 2");
    expect(hole.countersinkAngleExpression).toBe("#ang");
    // tipAngleDeg 不接表达式（live 为下拉）：契约面保持仅数值键。
    expectTypeOf<HoleParams["tipAngleDeg"]>().toEqualTypeOf<number | undefined>();
    expect(JSON.parse(JSON.stringify(hole))).toEqual(hole);
  });

  it("表达式随 insertFeature/updateParams op 载荷往返（additive 字段不丢）", () => {
    const insert: FeatureOp = {
      kind: "insertFeature", featureType: "hole",
      params: {
        sketchId: "sk-1", pointIds: [1], diameterMm: 1, diameterExpression: "#holeDia",
        endBound: "blind", depthMm: 1, depthExpression: "#plateT",
        holeStyle: "counterbore",
        counterboreDiameterMm: 1, counterboreDepthMm: 1,
        counterboreDiameterExpression: "#holeDia * 2", counterboreDepthExpression: "#plateT / 2",
      },
    };
    expect(insert.kind).toBe("insertFeature");
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);

    const update: FeatureOp = {
      kind: "updateParams", featureId: "f-1",
      params: {
        sketchId: "sk-1", pointIds: [1], diameterMm: 1, endBound: "throughAll",
        holeStyle: "countersink", countersinkDiameterMm: 1, countersinkAngleDeg: 1,
        countersinkDiameterExpression: "#holeDia * 2", countersinkAngleExpression: "#ang",
      },
    };
    expect(update.kind).toBe("updateParams");
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);
  });

  it("接口版本 1.95.0（当前列车 S4c-1 entityClass additive；1.89.0 曾为 ADR-0020 S12 additive bump）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.79 契约（ADR-0020 S9：阵列第二方向间距表达式）", () => {
  it("PatternSecondDirection.spacingExpression 为可选嵌套设计意图；secondDirection.spacing 保持物化快照", () => {
    expectTypeOf<PatternSecondDirection["spacingExpression"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PatternSecondDirection["spacing"]>().toEqualTypeOf<number | undefined>();

    const nested: PatternSecondDirection = {
      count: 2, spacing: 10, axis: "Y", spacingExpression: "#width",
    };
    expect(nested.spacing).toBe(10); // 后端写入/变量变更时物化覆盖
    expect(nested.spacingExpression).toBe("#width");
    expect(JSON.parse(JSON.stringify(nested))).toEqual(nested);

    // 旧载荷（v1.62 第二方向无表达式键）：序列化不出现新键。
    const legacy: PatternSecondDirection = { count: 2, spacing: 10, axis: "Y" };
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["count", "spacing", "axis"]);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("两层同名键区分：顶层 spacingExpression（第一方向）与 secondDirection.spacingExpression（第二方向）可共存", () => {
    const pattern: PatternParams = {
      kind: "linear", count: 3, spacing: 1, axis: "X", spacingExpression: "#width",
      secondDirection: { count: 2, spacing: 1, axis: "Y", spacingExpression: "#width / 2" },
    };
    // 第一方向键在顶层、第二方向键在嵌套对象内——不同对象层级，互不覆盖。
    expect(pattern.spacingExpression).toBe("#width");
    expect(pattern.secondDirection?.spacingExpression).toBe("#width / 2");
    expect(pattern.secondDirection?.spacing).toBe(1);
    expect(JSON.parse(JSON.stringify(pattern))).toEqual(pattern);
    // 只有第一方向：secondDirection 内不出现表达式键。
    const firstOnly: PatternParams = {
      kind: "linear", count: 3, spacing: 1, axis: "X", spacingExpression: "#width",
      secondDirection: { count: 2, spacing: 5, axis: "Y" },
    };
    expect("spacingExpression" in firstOnly.secondDirection).toBe(false);
    // 只有第二方向：顶层不出现表达式键。
    const secondOnly: PatternParams = {
      kind: "linear", count: 3, spacing: 5, axis: "X",
      secondDirection: { count: 2, spacing: 1, axis: "Y", spacingExpression: "#width" },
    };
    expect("spacingExpression" in secondOnly).toBe(false);
    expect(secondOnly.secondDirection?.spacingExpression).toBe("#width");
    expect(JSON.parse(JSON.stringify(secondOnly))).toEqual(secondOnly);
  });

  it("FeaturePatternSecondDirection.spacingExpression 同口径；表达式随 insertFeature/updateParams op 往返", () => {
    expectTypeOf<FeaturePatternSecondDirection["spacingExpression"]>().toEqualTypeOf<string | undefined>();
    const secondDirection: FeaturePatternSecondDirection = {
      count: 2,
      spacing: 1,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 1, z: 0 } },
      spacingExpression: "#width * 0.5",
    };
    expect(secondDirection.spacing).toBe(1);
    expect(secondDirection.spacingExpression).toBe("#width * 0.5");

    const params: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "linear", count: 3, spacing: 1,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      spacingExpression: "#width",
      secondDirection,
    };
    expect(params.spacingExpression).toBe("#width");
    expect(params.secondDirection?.spacingExpression).toBe("#width * 0.5");

    const insert: FeatureOp = { kind: "insertFeature", featureType: "featurePattern", params };
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    const update: FeatureOp = { kind: "updateParams", featureId: "f-1", params };
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);

    // 旧 FEATURE pattern 第二方向载荷（无表达式键）逐字兼容。
    const legacy: FeaturePatternSecondDirection = {
      count: 2, spacing: 5,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 1, z: 0 } },
      centered: true,
    };
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual(["count", "spacing", "axis", "centered"]);
  });
});

describe("v1.80 契约（ADR-0020 S12：圆周阵列总角度表达式）", () => {
  it("PatternParams.angleExpression：可选设计意图；angle 保持必填度制物化快照；JSON 往返", () => {
    expectTypeOf<PatternParams["angleExpression"]>().toEqualTypeOf<string | undefined>();
    const circular: PatternParams = {
      kind: "circular", count: 4, angle: 360, axis: "Z", angleExpression: "#ang",
    };
    expect(circular.angle).toBe(360); // 快照字段保持必填（有表达式时由后端物化覆盖）
    expect(circular.angleExpression).toBe("#ang");
    expect(JSON.parse(JSON.stringify(circular))).toEqual(circular);

    // 目标是**度**：字面量 45 与表达式 "#ang"（angle 变量同为度）均为度制，无弧度形态。
    const literal: PatternParams = {
      kind: "circular", count: 4, angle: 90, axis: "Z", angleExpression: "45 * 2",
    };
    expect(literal.angle).toBe(90);
    expect(JSON.parse(JSON.stringify(literal))).toEqual(literal);

    // 旧载荷（v1.79 及更早圆周阵列无新键）：序列化不出现新键。
    const legacy: PatternParams = { kind: "circular", count: 4, angle: 360, axis: "Z" };
    expect("angleExpression" in JSON.parse(JSON.stringify(legacy))).toBe(false);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });

  it("FeaturePatternParams.angleExpression：与 PART 阵列同口径；随 insertFeature/updateParams op 往返", () => {
    expectTypeOf<FeaturePatternParams["angleExpression"]>().toEqualTypeOf<string | undefined>();
    const params: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "circular", count: 3, angle: 360,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } },
      angleExpression: "#ang",
    };
    expect(params.angle).toBe(360);
    expect(params.angleExpression).toBe("#ang");
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);

    const insert: FeatureOp = { kind: "insertFeature", featureType: "featurePattern", params };
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    const update: FeatureOp = { kind: "updateParams", featureId: "f-1", params };
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);

    const legacy: FeaturePatternParams = {
      sourceFeatureId: "0x2000000000a",
      kind: "circular", count: 3, angle: 180,
      axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } },
    };
    expect("angleExpression" in JSON.parse(JSON.stringify(legacy))).toBe(false);
  });

  it("count 表达式不做：PatternParams/FeaturePatternParams 只有 angleExpression（无 countExpression 契约键）", () => {
    // count 保持整数字面量（live 对实例数输入失焦标红）；类型面不存在 countExpression。
    expectTypeOf<Extract<keyof PatternParams, "countExpression">>().toEqualTypeOf<never>();
    expectTypeOf<Extract<keyof FeaturePatternParams, "countExpression">>().toEqualTypeOf<never>();
    const pattern: PatternParams = { kind: "circular", count: 4, angle: 360, axis: "Z" };
    expect("countExpression" in pattern).toBe(false);
  });
});

describe("v1.81 契约（ADR-0022 S1：草图对称约束）", () => {
  it("SketchConstraintDto.kind 含 symmetric；refs=[实体A, 实体B, 轴线]，无 value", () => {
    expectTypeOf<SketchConstraintDto["kind"]>().toEqualTypeOf<
      "coincident" | "horizontal" | "vertical" | "parallel" | "perpendicular"
      | "equal" | "distance" | "radius" | "diameter" | "concentric" | "angle"
      | "length" | "midpoint" | "tangent" | "offset" | "fixed" | "mirror" | "symmetric" | "slotWidth"
    >();
    const constraint: SketchConstraintDto = {
      kind: "symmetric",
      id: 1,
      refs: [
        { entity: 11, part: "start" },
        { entity: 12, part: "start" },
        13,
      ],
    };
    expect(constraint.kind).toBe("symmetric");
    expect(constraint.value).toBeUndefined();
    expect(JSON.parse(JSON.stringify(constraint))).toEqual(constraint);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.83 契约（ADR-0023：草图槽宽约束）", () => {
  it("kind 含 slotWidth；concentric/ring 的 slotMode/refs/value 往返", () => {
    const ring: SketchConstraintDto = {
      kind: "slotWidth",
      slotMode: "ring",
      id: 1,
      refs: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
      value: 20,
    };
    expect(ring.kind).toBe("slotWidth");
    expect(ring.slotMode).toBe("ring");
    expect(ring.value).toBe(20);
    const concentric: SketchConstraintDto = {
      kind: "slotWidth", slotMode: "concentric", id: 2, refs: [31, 32, 33], value: 20,
    };
    expect(JSON.parse(JSON.stringify(concentric))).toEqual(concentric);
    const ordinary: SketchConstraintDto = { kind: "coincident", id: 3, refs: [1, 2] };
    expect(ordinary.slotMode).toBeUndefined();
  });
});

describe("v1.84 契约（ADR-0022 §2.12 / ADR-0023 §2.4：ring 中线 line/arc、N≥2）", () => {
  it("闭合 line+arc 环：refs=[弧,线, 一侧弧,一侧线, 另一侧弧,另一侧线] 往返", () => {
    const slot: SketchConstraintDto = {
      kind: "slotWidth",
      slotMode: "ring",
      id: 7,
      refs: [10, 11, 20, 21, 22, 23],
      value: 20,
    };
    expect(slot.refs).toHaveLength(6);
    expect(JSON.parse(JSON.stringify(slot))).toEqual(slot);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.82 契约（ADR-0021 AX-01：独立拔模特征）", () => {
  it("LubanFeatureType 含 draft；DraftParams 形状 + JSON 往返", () => {
    const type: LubanFeatureType = "draft";
    expect(type).toBe("draft");
    const params: DraftParams = {
      bodyId: "0x2000000000a",
      faces: [{ nodeId: 1, entityId: 2 }, { nodeId: 1, entityId: 3 }],
      neutralFace: { nodeId: 1, entityId: 4 },
      pullDirection: "Z",
      angleDeg: 15,
    };
    expect(params.angleDeg).toBe(15);
    expect(params.pullDirection).toBe("Z");
    expect(JSON.parse(JSON.stringify(params))).toEqual(params);
    const insert: FeatureOp = { kind: "insertFeature", featureType: "draft", params };
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});

describe("v1.85 契约（草图外部引用 S1：模型边/面源 + externalRefs + 投影状态）", () => {
  it("SketchExternalRef 三分支可构造/窄化；无 default 的穷举 switch 编译通过", () => {
    const refs: SketchExternalRef[] = [
      { kind: "sketchEntity", sketchId: "0x2000000000a", entityId: 11 },
      { kind: "sketchEntity", sketchId: "0x2000000000a", entityId: 12, part: "start" },
      { kind: "bodyEdge", bodyId: "0x2000000000b", topologyRef: { nodeId: 1, entityId: 2 } },
      { kind: "bodyEdge", bodyId: "0x2000000000b", topologyRef: { nodeId: 1, entityId: 2 }, part: "end" },
      { kind: "bodyFace", bodyId: "0x2000000000c", topologyRef: { nodeId: 3, entityId: 4 }, loops: "all" },
    ];
    const label = (ref: SketchExternalRef): string => {
      switch (ref.kind) {
        case "sketchEntity":
          return `sketch:${ref.sketchId}:${ref.entityId}:${ref.part ?? "curve"}`;
        case "bodyEdge":
          return `edge:${ref.bodyId}:${ref.topologyRef.nodeId}:${ref.topologyRef.entityId}:${ref.part ?? "curve"}`;
        case "bodyFace":
          return `face:${ref.bodyId}:${ref.topologyRef.nodeId}:${ref.topologyRef.entityId}:${ref.loops ?? "outer"}`;
      }
    };
    expect(refs.map(label)).toEqual([
      "sketch:0x2000000000a:11:curve",
      "sketch:0x2000000000a:12:start",
      "edge:0x2000000000b:1:2:curve",
      "edge:0x2000000000b:1:2:end",
      "face:0x2000000000c:3:4:all",
    ]);
    expect(JSON.parse(JSON.stringify(refs))).toEqual(refs);
    expectTypeOf<Extract<SketchExternalRef, { kind: "bodyEdge" }>>().toEqualTypeOf<{
      kind: "bodyEdge"; bodyId: string; topologyRef: LubanTopologyId; part?: "curve" | "start" | "end";
    }>();
    expectTypeOf<SketchExternalRefKind>().toEqualTypeOf<"project" | "projectEndpoint" | "pierce" | "intersect" | "silhouette">();
  });

  it("SketchExternalReferenceDto + SketchProjectionStatusDto 失败状态可构造且 JSON 往返", () => {
    const source: SketchExternalRef = {
      kind: "bodyEdge", bodyId: "0x2000000000b", topologyRef: { nodeId: 1, entityId: 2 },
    };
    const ref: SketchExternalReferenceDto = {
      id: 3, kind: "project", source, entityIds: [11, 12, 13], construction: true,
    };
    expect(ref.entityIds).toEqual([11, 12, 13]);
    expect(JSON.parse(JSON.stringify(ref))).toEqual(ref);

    const errorCode: SketchProjectionErrorCode = "projection-non-exact";
    const status: SketchProjectionStatusDto = {
      status: "failed",
      failedRefIds: [3],
      errors: [{ refId: 3, source, code: errorCode, detail: "edge-kind=BsplineCurve3d" }],
    };
    expect(status.status).toBe("failed");
    expect(status.errors[0]?.code).toBe("projection-non-exact");
    expect(JSON.parse(JSON.stringify(status))).toEqual(status);
    expectTypeOf<SketchProjectionStatusDto["status"]>().toEqualTypeOf<"ok" | "failed">();
  });

  it("SketchDto 增 externalRefs/projection（可选；旧载荷省略键）", () => {
    const dto: SketchDto = {
      id: "0x2000000000a",
      entities: [{ kind: "point", id: 1, x: 0, y: 0 }],
      constraints: [],
      solve: { status: "underconstrained", dof: 2, failedConstraintIds: [], conflictingRank: [] },
      externalRefs: [{
        id: 1, kind: "project",
        source: { kind: "bodyEdge", bodyId: "0xb", topologyRef: { nodeId: 1, entityId: 2 } },
        entityIds: [2, 3, 4],
      }],
      projection: { status: "ok", failedRefIds: [], errors: [] },
    };
    expect(dto.externalRefs?.[0]?.entityIds).toEqual([2, 3, 4]);
    expect(dto.projection?.status).toBe("ok");
    expect(JSON.parse(JSON.stringify(dto))).toEqual(dto);
    const legacy: SketchDto = {
      id: "0x2000000000a",
      entities: [],
      constraints: [],
      solve: { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] },
    };
    expect(legacy.externalRefs).toBeUndefined();
    expect(legacy.projection).toBeUndefined();
  });

  it("insertSketch/updateSketch 携带 externalRefs；旧载荷逐字兼容", () => {
    const externalRefs: SketchExternalReferenceDto[] = [{
      id: 1, kind: "projectEndpoint",
      source: { kind: "bodyEdge", bodyId: "0xb", topologyRef: { nodeId: 1, entityId: 2 }, part: "start" },
      entityIds: [5],
    }];
    const insert: FeatureOp = { kind: "insertSketch", entities: [], constraints: [], externalRefs };
    const update: FeatureOp = { kind: "updateSketch", sketchId: "0xa", entities: [], constraints: [], externalRefs };
    expect(insert.kind === "insertSketch" ? insert.externalRefs : undefined).toEqual(externalRefs);
    expect(update.kind === "updateSketch" ? update.externalRefs : undefined).toEqual(externalRefs);
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);

    const legacyInsert: FeatureOp = { kind: "insertSketch", entities: [], constraints: [] };
    const legacyUpdate: FeatureOp = { kind: "updateSketch", sketchId: "0xa", entities: [], constraints: [] };
    expect(JSON.parse(JSON.stringify(legacyInsert))).toEqual(legacyInsert);
    expect(JSON.parse(JSON.stringify(legacyUpdate))).toEqual(legacyUpdate);
  });

  it("SketchProjectionRequest 旧分支与新 source 分支均可构造", () => {
    const legacy: SketchProjectionRequest = { entityId: 101, sourceSketchId: "0xa", sourceEntityId: 11 };
    const modern: SketchProjectionRequest = {
      entityId: 102,
      source: { kind: "bodyEdge", bodyId: "0xb", topologyRef: { nodeId: 1, entityId: 2 } },
    };
    const op: FeatureOp = { kind: "insertSketch", entities: [], constraints: [], projections: [legacy, modern] };
    expect(op.kind).toBe("insertSketch");
    expect(JSON.parse(JSON.stringify(op))).toEqual(op);
  });
});

describe("v1.88 契约（ADR-MAP-16 DRAFT：Feature RPC additive v2 fields）", () => {
  const sid = (value: string): StableId => value as StableId;
  const docToken = (value: string): DocumentToken => value as DocumentToken;
  const canonicalId = (seed: number): string =>
    `lbid_${seed.toString(16).padStart(32, "0")}`;

  const FEATURE_INSTANCE_ID = canonicalId(3) as FeatureInstanceId;
  const BODY_ID = canonicalId(1) as BodyId;
  const PART_ID = canonicalId(2) as PartId;
  const FACE_ID = sid(canonicalId(4));
  const EDGE_ID = sid(canonicalId(5));
  const REGION_ID = canonicalId(7) as RegionId;
  const SKETCH_ID = canonicalId(8);

  const scope: PersistedRefScope = {
    documentRef: { documentToken: docToken("doc-token-r1") },
    workspaceRef: { workspaceId: sid("ws-ps-1"), kind: "partStudio" },
    versionRef: { kind: "pinned", changesetId: "cs-1" },
    configContext: { mode: "default" },
  };
  const faceRefV2: FaceRef = {
    kind: "face", refVersion: 2, scope, bodyId: BODY_ID, faceId: FACE_ID,
  };
  const edgeRefV2: EdgeRef = {
    kind: "edge", refVersion: 2, scope, bodyId: BODY_ID, edgeId: EDGE_ID,
  };
  const legacyTopology: LubanTopologyId = { nodeId: 1, entityId: 2 };

  it("interfaceVersion 1.95.0；1.94 backend 不能服务 1.95 web，1.95 backend 可服务 1.94 web（非精确匹配；R1-1a 源码 rename，JSON 不变）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
    // 旧 legacy RPC / IPC 契约版本不在本切片内变动。
    expect(LubanFeatureRpcInterface.interfaceName).toBe("LubanFeatureRpcInterface");

    // R1-FIX P1-2：iTwin `isVersionCompatible(backend, frontend)` 为同 major 且
    // backend minor >= frontend minor。因此：
    // - 1.93 backend 不能服务 1.94 web（握手失败：frontend minor 更高；1.94
    //   契约含 additive updateEntity.entityClass，旧 backend 不会消费该字段）；
    // - 1.94 backend 可以服务 1.93 web（1.93 客户端不依赖 1.94-only 字段；
    //   1.93 载荷缺省 entityClass 逐字兼容），握手不拦截新 backend 下发 v2 载荷。
    // 后者必须由 backend 接线时的应用层显式版本能力门/等值 pin 处理（R2 门）。
    expect(RpcInterface.isVersionCompatible("1.93.0", "1.94.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.94.0", "1.93.0")).toBe(true);
    // R1-1a：1.95 为源码级 identity/refs rename（JSON 不变），握手仍按 minor
    // 版本；配对 backend 必须升级到 1.95 才能消费新 shared 名。
    expect(RpcInterface.isVersionCompatible("1.94.0", "1.95.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.95.0", "1.94.0")).toBe(true);
    // 历史语义保持：1.92 backend 不能服务 1.93 web、1.93 backend 可服务 1.92 web；
    // 1.91 backend 不能服务 1.92 web、1.92 backend 可服务 1.91 web；
    // 1.90 backend 不能服务 1.91 web、1.91 backend 可服务 1.90 web；
    // 1.89 backend 不能服务 1.90 web、1.88 backend 不能服务 1.89 web。
    expect(RpcInterface.isVersionCompatible("1.92.0", "1.93.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.93.0", "1.92.0")).toBe(true);
    expect(RpcInterface.isVersionCompatible("1.91.0", "1.92.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.92.0", "1.91.0")).toBe(true);
    expect(RpcInterface.isVersionCompatible("1.90.0", "1.91.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.89.0", "1.90.0")).toBe(false);
    expect(RpcInterface.isVersionCompatible("1.88.0", "1.89.0")).toBe(false);
  });

  it("FeatureTreeEntry：legacy 形态键集不变；v2 identity/params 字段 additive 且 JSON 往返", () => {
    const legacy: FeatureTreeEntry = {
      id: "f1", featureType: "extrude", orderKey: 1, suppressed: false, status: 0, params: {},
    };
    expect(Object.keys(JSON.parse(JSON.stringify(legacy)))).toEqual([
      "id", "featureType", "orderKey", "suppressed", "status", "params",
    ]);

    const envelope = buildParamsEnvelope({ distance: 5, profile: [] });
    const projected: FeatureTreeEntry = {
      ...legacy,
      featureInstanceId: FEATURE_INSTANCE_ID,
      refVersion: 2,
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
      params: envelope.params,
    };
    expect(projected.featureInstanceId).toBe(FEATURE_INSTANCE_ID);
    expect(projected.refVersion).toBe(2);
    expect(projected.paramsVersion).toBe(2);
    expect(JSON.parse(JSON.stringify(projected))).toEqual(projected);
    expectTypeOf<FeatureTreeEntry["featureInstanceId"]>().toEqualTypeOf<FeatureInstanceId | undefined>();
    expectTypeOf<FeatureTreeEntry["refVersion"]>().toEqualTypeOf<2 | undefined>();
    expectTypeOf<FeatureTreeEntry["paramsVersion"]>().toEqualTypeOf<1 | 2 | undefined>();
    expectTypeOf<FeatureTreeEntry["paramsDigest"]>().toEqualTypeOf<string | undefined>();
  });

  it("FeatureTreeEntry v2 identity/params digest 通过 canonical 严格解析器（负例 fail-closed）", () => {
    expect(isCanonicalStableId(FEATURE_INSTANCE_ID)).toBe(true);
    expect(parseFeatureInstanceId(FEATURE_INSTANCE_ID)).toBe(FEATURE_INSTANCE_ID);
    expect(() => parseFeatureInstanceId("f1")).toThrow(PersistentRefError);

    const envelope = buildParamsEnvelope({ distance: 5, profile: [] });
    expect(parseParamsEnvelope({
      paramsVersion: 2,
      params: envelope.params,
      paramsDigest: envelope.paramsDigest,
      unknownKeyPolicy: "passthrough",
    })).toEqual(envelope);
    expect(() => parseParamsEnvelope({
      paramsVersion: 2,
      params: envelope.params,
      paramsDigest: `sha256:${"0".repeat(64)}`,
      unknownKeyPolicy: "passthrough",
    })).toThrow(ParamsEnvelopeError);
  });

  it("FeatureOp insertFeature/updateParams：可选 paramsVersion/paramsDigest 写入声明；旧载荷逐字兼容", () => {
    const envelope = buildParamsEnvelope({ distance: 5, profile: [] });
    const insert: FeatureOp = {
      kind: "insertFeature",
      featureType: "extrude",
      params: { profile: [], distance: 5 },
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
    };
    const update: FeatureOp = {
      kind: "updateParams",
      featureId: "f1",
      params: { profile: [], distance: 5 },
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
    };
    expect(insert.kind === "insertFeature" ? insert.paramsVersion : undefined).toBe(2);
    expect(update.kind === "updateParams" ? update.paramsDigest : undefined).toBe(envelope.paramsDigest);
    expect(JSON.parse(JSON.stringify(insert))).toEqual(insert);
    expect(JSON.parse(JSON.stringify(update))).toEqual(update);

    const legacy: FeatureOp = { kind: "insertFeature", featureType: "extrude", params: { profile: [], distance: 5 } };
    expect("paramsVersion" in JSON.parse(JSON.stringify(legacy))).toBe(false);
  });

  it("BodyRef/BodyInfo：bodyId/partId/refVersion additive；legacy 键集不变", () => {
    const legacyRef: BodyRef = { bodyKey: "0x15" };
    const v2Ref: BodyRef = { bodyKey: "0x15", bodyId: BODY_ID, refVersion: 2 };
    const legacyInfo: BodyInfo = { bodyKey: "0x15", active: true };
    const v2Info: BodyInfo = {
      bodyKey: "0x15", bodyId: BODY_ID, partId: PART_ID, refVersion: 2, active: true, authored: true,
    };
    expect(Object.keys(JSON.parse(JSON.stringify(legacyRef)))).toEqual(["bodyKey"]);
    expect(Object.keys(JSON.parse(JSON.stringify(legacyInfo)))).toEqual(["bodyKey", "active"]);
    expect(v2Ref.bodyId).toBe(BODY_ID);
    expect(v2Info.partId).toBe(PART_ID);
    expect(JSON.parse(JSON.stringify(v2Ref))).toEqual(v2Ref);
    expect(JSON.parse(JSON.stringify(v2Info))).toEqual(v2Info);
  });

  it("SketchDto/SketchSummaryDto/SketchRegionDto：paramsVersion/sketchRevision/designHash/regionId additive", () => {
    const designHash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const solve: SketchSolveStateDto = { status: "ok", dof: 0, failedConstraintIds: [], conflictingRank: [] };
    const legacy: SketchDto = { id: SKETCH_ID, entities: [], constraints: [], solve };
    const v2: SketchDto = {
      ...legacy, paramsVersion: 2, sketchRevision: 3, designHash,
      regions: [{
        area: 1, outerEntityIds: [1], regionId: REGION_ID, signature: "outer:ccw",
        sketchRevision: 3, paramsVersion: 2,
      }],
    };
    const summary: SketchSummaryDto = { id: SKETCH_ID, entityCount: 0, constraintCount: 0, paramsVersion: 2, sketchRevision: 3 };
    expect(legacy.paramsVersion).toBeUndefined();
    expect(v2.paramsVersion).toBe(2);
    expect(v2.sketchRevision).toBe(3);
    expect(v2.regions?.[0]?.regionId).toBe(REGION_ID);
    expect(JSON.parse(JSON.stringify(v2))).toEqual(v2);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
    expectTypeOf<SketchRegionDto["regionId"]>().toEqualTypeOf<RegionId | undefined>();
  });

  it("sketch paramsVersion 走 canonical classifier：1/2 接受、未知高版本 fail-closed", () => {
    expect(classifySketchParamsVersion({ paramsVersion: 1 }).ok).toBe(true);
    expect(classifySketchParamsVersion({ paramsVersion: 2 }).ok).toBe(true);
    const unsupported = classifySketchParamsVersion({ paramsVersion: 3 });
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.diagnostics[0]?.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    }
  });

  it("拓扑 v2 refs：FilletEdgeRef/Shell/MoveFace/Draft/Mirror/Extrude/FaceExtrude 均可携带 canonical FaceRef/EdgeRef", () => {
    expect(parsePersistentRef(faceRefV2)).toEqual(faceRefV2);
    expect(parsePersistentRef(edgeRefV2)).toEqual(edgeRefV2);

    const fillet: FilletParams = {
      radius: 2, propagateSmooth: true,
      edges: [{ edge: legacyTopology, bodyKey: "0x15", edgeRefV2 }],
    };
    const shell: ShellParams = {
      defaultDistance: 1, faces: [legacyTopology], faceRefsV2: [faceRefV2], distances: 1,
    };
    const moveFace: MoveFaceParams = {
      faces: [legacyTopology], faceRefsV2: [faceRefV2], distanceMm: 1,
    };
    const draft: DraftParams = {
      bodyId: "0x15", faces: [legacyTopology], faceRefsV2: [faceRefV2],
      neutralFace: legacyTopology, neutralFaceRefV2: faceRefV2,
      pullDirection: "X", angleDeg: 5,
    };
    const mirror: MirrorParams = { faceRefV2, keepOriginal: true };
    const extrude: ExtrudeParams = {
      profile: [], distance: 5, sketchId: "sk-1", endBound: "upToSurface",
      endFaceRef: legacyTopology, endFaceRefV2: faceRefV2,
    };
    const faceExtrude: FaceExtrudeParams = {
      bodyId: "0x15", faceRef: legacyTopology, faceRefV2,
      operation: "add", endBound: "blind", depthMm: 1,
    };
    for (const value of [fillet, shell, moveFace, draft, mirror, extrude, faceExtrude]) {
      expect(JSON.parse(JSON.stringify(value))).toEqual(value);
    }
    expect(fillet.edges[0]?.edgeRefV2?.kind).toBe("edge");
    expect(shell.faceRefsV2?.[0]?.kind).toBe("face");
    expect(draft.neutralFaceRefV2?.bodyId).toBe(BODY_ID);
  });

  it("v2 topology refs 负例：缺 refVersion/scope 或混入 legacy bodyKey 均 fail-closed", () => {
    const missingVersion = { ...edgeRefV2 } as Record<string, unknown>;
    delete missingVersion.refVersion;
    expect(() => parsePersistentRef(missingVersion)).toThrow(PersistentRefError);
    expect(() => parsePersistentRef({ ...edgeRefV2, bodyKey: "0x15" })).toThrow(PersistentRefError);
    expect(() => parsePersistentRef({
      ...faceRefV2,
      scope: { documentRef: { documentToken: "doc-only" } },
    })).toThrow(PersistentRefError);
  });
});

describe("v1.91/v1.92 AF-2 历史树契约（getHistoryTree additive 只读 union；default off；CCB-20261211-003 受理/未签）", () => {
  it("getHistoryTree 挂在类原型；scope 参数可选；返回 V1 | V192 的 additive union（不新增方法）", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getHistoryTree).toBe("function");
    expectTypeOf<LubanFeatureRpcInterface["getHistoryTree"]>().toBeCallableWith("conn-1");
    expectTypeOf<LubanFeatureRpcInterface["getHistoryTree"]>().toBeCallableWith("conn-1", "ps-1");
    type HistoryFn = LubanFeatureRpcInterface["getHistoryTree"];
    expectTypeOf<Parameters<HistoryFn>[0]>().toEqualTypeOf<string>();
    expectTypeOf<Parameters<HistoryFn>[1]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ReturnType<HistoryFn>>().toEqualTypeOf<
      Promise<HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192>
    >();
    // The 1.92 union member is the additive `history-tree-read/2` result.
    expectTypeOf<HistorySketchTreeReadResultV192["schemaVersion"]>()
      .toEqualTypeOf<"history-tree-read/2">();
    expectTypeOf<HistorySketchTreeReadResultV192["contractVersion"]>()
      .toEqualTypeOf<"map-history-sketch-owner/1">();
  });

  it("旧 getFeatureTree 返回形状逐字不变（additive 读面不替换旧树读）", () => {
    type TreeFn = LubanFeatureRpcInterface["getFeatureTree"];
    expectTypeOf<ReturnType<TreeFn>>().toEqualTypeOf<Promise<FeatureTreeEntry[]>>();
    expect(typeof LubanFeatureRpcInterface.prototype.getFeatureTree).toBe("function");
  });

  it("结果形状与最小闭包可从 modeling 公共入口命名（base/rows/deferred/legacy）", () => {
    const base: HistoryTreeReadBaseV1 = {
      schemaVersion: "map-history-preview-base/1",
      revision: 0,
      journalSeq: 0,
      rowsHash: `sha256:${"0".repeat(64)}`,
    };
    const built = buildHistoryTreeReadResultV1({ base });
    expect(built.ok).toBe(true);
    expect(built.code).toBeNull();
    expect(built.result?.schemaVersion).toBe(HISTORY_TREE_READ_SCHEMA_VERSION);
    expect(built.result?.base).toEqual(base);
    expect(built.result?.rows).toEqual([]);
    expect(built.result?.deferredRows).toEqual([]);
    expect(built.result?.legacyRows).toEqual([]);
    expect(built.result?.order).toEqual([]);
    expect(built.result?.display).toEqual([]);
    expect(built.result?.diagnostics).toEqual([]);
    expect(built.result?.source).toBe("canonical");
    expectTypeOf<HistoryTreeReadResultV1["rows"]>().toEqualTypeOf<readonly HistoryTreeRowV1[]>();
    expectTypeOf<HistoryTreeReadResultV1["deferredRows"]>().toEqualTypeOf<readonly DeferredHistoryTreeRowV1[]>();
    expectTypeOf<HistoryTreeReadResultV1["legacyRows"]>().toEqualTypeOf<readonly LegacyHistoryRowV1[]>();
  });

  it("版本 1.95.0（当前列车 R1-1a identity/refs；S4c-1 entityClass 在 1.94.0；AF-2 1.92 sketch owner 导出为已签列车）", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.95.0");
  });
});
