# Onshape UI 按钮 → 函数 → 参数

| 项目 | 内容 |
|---|---|
| 版本 | v0.5（分类编号 1.1–8.x；Target 已按 Onshape feature 函数改名；与规范 v1.22 同步；操作步骤见详解文档） |
| 日期 | 2026-12-03 |
| 范围 | Part Studio / Sketch 的 122 个非 concept UI 接口 |
| 来源 | `onshape-part-studio-interfaces.json` + `functions.json` + 人工映射 |
| 操作步骤 | 每个 UI 的功能说明与分步操作见 `ONSHAPE-UI-DETAIL.md` 的“界面功能与操作” |

## 0. 读法

- **主函数**：该 UI 按钮最直接对应的 FsDoc 函数（feature 级优先，其次 sk*，再次 op*）。
- **其他函数**：被 feature 内部调用的 op，或同义函数。
- **参数**：主函数的 `definition`/`value` 字段名；`FsDoc 未展开` 表示 FsDoc 没列字段，需看 Help/规范。
- **目标接口**：FsDoc 无同名函数时，使用规范里的 `*Target` 归一化接口。
- 约束统一使用 `skConstraint`，`constraintType` 见备注。

## 1. Part Studio · 曲面/曲线（18）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 1.1 | 3D Fit Spline | `PartStudio/3d_fit_spline` | `fitSpline` | `opFitSpline` | op 参数（opFitSpline）：points, parameters, startDerivative, endDerivative, start2ndDerivative, end2ndDerivative, derivatives, hasTargetLength, targetLength |  |
| 1.2 | Boundary Surface | `PartStudio/boundary_surface` | `boundarySurface` | `opBoundarySurface` | op 参数（opBoundarySurface）：uProfileSubqueries, vProfileSubqueries, uDerivativeInfo, vDerivativeInfo, showIsocurves, curveCount, useProfileApproximation | FsDoc feature 描述为测试包装 |
| 1.3 | Bridging Curve | `PartStudio/bridging_curve` | `bridgingCurve` | — | 规范字段（bridgingCurve）：start, end, method |  |
| 1.4 | Composite Curve | `PartStudio/composite_curve` | `compositeCurve` | — | 规范字段（compositeCurve）：entities, approximate |  |
| 1.5 | Constrained Surface | `PartStudio/constrained_surface` | `constrainedSurface` | `opConstrainedSurface` | csType, vertices, meshes, tolerance, optimize |  |
| 1.6 | Curve Pattern | `PartStudio/curve_pattern` | `curvePattern` | `opPattern` | patternType, entities, faces, instanceFunction, edges, spacingType, distance, instanceCount, keepOrientation, operationType, defaultScope, booleanScope, skipInstances, skippedIn... |  |
| 1.7 | Edit Curve | `PartStudio/edit_curve` | `editCurve` | — | 规范字段（editCurve）：curve, approximate, elevate, planarize, editControlPoints |  |
| 1.8 | Fill | `PartStudio/fill` | `fill` | `opFillSurface` | op 参数（opFillSurface）：edgesG0, edgesG1, edgesG2, guideVertices, showIsocurves, curveCount |  |
| 1.9 | Intersection Curve | `PartStudio/intersection_curve` | `intersectionCurve` | `opIntersectFaces` | op 参数（opIntersectFaces）：tools, targets |  |
| 1.10 | Isocline | `PartStudio/isocline` | `isocline` | `opCreateIsocline` | op 参数（opCreateIsocline）：faces, direction, angle |  |
| 1.11 | Isoparametric Curve | `PartStudio/isoparametric_curve` | `isoparametricCurve` | `opCreateCurvesOnFace` | op 参数（opCreateCurvesOnFace）：curveDefinition, showCurves, skipTrim, useFaceParameter |  |
| 1.12 | Mutual Trim | `PartStudio/mutual_trim` | `mutualTrim` | — | 规范字段（mutualTrim）：first, second, keepOppositeSide, merge |  |
| 1.13 | Offset Curve | `PartStudio/offset_curve` | `offsetCurveOnFace` | — | 规范字段（offsetCurveOnFace）：edges, distance, offsetType, flip, gapFill, scope, trim, targets, approximate |  |
| 1.14 | Offset Surface | `PartStudio/offset_surface` | `offsetSurface` | — | 规范字段（offsetSurface）：entities, distance, oppositeDirection |  |
| 1.15 | Projected Curve | `PartStudio/projected_curve` | `projectCurves` | — | curveProjectionType, sketchEdges1, sketchEdges2, dropTools, projectionType, directionQuery, oppositeDirection, targets |  |
| 1.16 | Routing Curve | `PartStudio/routing_curve` | `routingCurve` | — | 规范字段（routingCurve）：points, curveType, bendRadius, targetLength |  |
| 1.17 | Ruled Surface | `PartStudio/ruled_surface` | `ruledSurface` | `opRuledSurface` | op 参数（opRuledSurface）：path, cornerType, useCubicInterpolation, width, ruledSurfaceType, ruledDirection, angle, referenceFaces, vertexOverrides, vertex, ruledDirection, width, an... |  |
| 1.18 | Trim Curve | `PartStudio/trim_curve` | `trimCurve` | — | 规范字段（trimCurve）：curves, mode, upTo, helpPoint, oppositeDirection |  |

## 2. Part Studio · 核心特征（32）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 2.1 | Add Custom Features | `PartStudio/add_custom_features` | —（CustomFeatureTarget） | — | target 参数：documentId, versionId, featureStudioId, featureIds | 目标接口：CustomFeatureTarget |
| 2.2 | Body Draft | `PartStudio/body_draft` | `bodyDraft` | `opBodyDraft` | op 参数（opBodyDraft）：selectionType, topEdges, bottomEdges, faces, bodies, excludeFaces, angle, bothSides, pullDirection, draftOnSelf, partingObject, matchFacesAtParting, matchFace... |  |
| 2.3 | Boolean | `PartStudio/boolean` | `booleanBodies` | `opBoolean` | op 参数（opBoolean）：tools, targets, operationType, targetsAndToolsNeedGrouping, keepTools, makeSolid |  |
| 2.4 | Chamfer | `PartStudio/chamfer` | `chamfer` | `opChamfer` | op 参数（opChamfer）：entities, chamferType, width, width1, width2, angle, oppositeDirection, tangentPropagation |  |
| 2.5 | Composite Part | `PartStudio/composite_part` | `compositePart` | `opCreateCompositePart`, `opModifyCompositePart` | op 参数（opCreateCompositePart）：bodies, closed |  |
| 2.6 | Decal | `PartStudio/decal` | `decal` | — | 规范字段（decal）：image, face, angle, flipAngle, uShift, vShift, realign, origin, referencePoint, horizontalReference, width, height, maintainAspectRatio |  |
| 2.7 | Delete Face | `PartStudio/delete_face` | `deleteFace` | `opDeleteFace` | op 参数（opDeleteFace）：deleteFaces, includeFillet, capVoid, leaveOpen |  |
| 2.8 | Delete Part | `PartStudio/delete_part` | `deleteBodies` | `opDeleteBodies` | op 参数（opDeleteBodies）：entities |  |
| 2.9 | Derived | `PartStudio/derived` | `importDerived` | — | 规范字段（importDerived）：source, documentId, partStudioId, versionId, elementId, entities, placement, locations, includeMateConnectors, flipDirection |  |
| 2.10 | Draft | `PartStudio/draft` | `draft` | `opDraft` | draftFeatureType, neutralPlane, draftFaces, pullDirectionEntity, partingEdges, hintFaces, partingLineSides, alongPull, angle, pullDirection, secondAngle, secondPullDirection, ta... |  |
| 2.11 | Enclose | `PartStudio/enclose` | `enclose` | `opEnclose` | op 参数（opEnclose）：entities |  |
| 2.12 | External Thread | `PartStudio/external_thread` | `externalThread` | — | 规范字段（externalThread）：edges, standard, size, threadsPerInch, pitch, endBound, length, chamfer, undercut, splitFace |  |
| 2.13 | Extrude | `PartStudio/extrude` | `extrude` | `opExtrude` | bodyType, entities, surfaceEntities, endBound, oppositeDirection, depth, endBoundEntityFace, endBoundEntityBody, endBoundEntityVertex, hasOffset, offsetDistance, offsetOppositeD... |  |
| 2.14 | Face Blend | `PartStudio/face_blend` | `faceBlend` | `opFaceBlend` | op 参数（opFaceBlend）：side1, side2, flipSide1Normal, flipSide2Normal, propagation, propagationType, propagationAngle, crossSection, spine, blendControlType, crossSectionShape, radi... |  |
| 2.15 | Fillet | `PartStudio/fillet` | `fillet` | `opFillet`, `opFullRoundFillet` | op 参数（opFillet）：entities, radius, tangentPropagation, crossSection, rho, magnitude, partialFilletBounds, isVariable, vertexSettings, pointOnEdgeSettings, smoothTransition, allow... |  |
| 2.16 | Helix | `PartStudio/helix` | `helix` | `opHelix` | op 参数（opHelix）：direction, axisStart, startPoint, interval, clockwise, helicalPitch, spiralPitch |  |
| 2.17 | Hole | `PartStudio/hole` | `hole` | `opHole` | op 参数（opHole）：holeDefinition, axes, identities, targets, subtractFromTargets, targetsToExcludeFromSubtraction, keepTools |  |
| 2.18 | Loft | `PartStudio/loft` | `loft` | `opLoft` | op 参数（opLoft）：profileSubqueries, guideSubqueries, connections, connectionsArcLengthParameterization, makePeriodic, bodyType, trimGuidesByProfiles, trimProfiles, derivativeInfo, ... |  |
| 2.19 | Mirror | `PartStudio/mirror` | `mirror` | `opPattern` | op 参数（opPattern）：entities, transforms, instanceNames, copyPropertiesAndAttributes, companionBodyPattern, companionFacePatternSeeds | feature 内部走 applyPattern |
| 2.20 | Modify Fillet | `PartStudio/modify_fillet` | `modifyFillet` | `opModifyFillet` | op 参数（opModifyFillet）：faces, modifyFilletType, radius, reFillet |  |
| 2.21 | Move Boundary | `PartStudio/move_boundary` | —（MoveBoundaryTarget） | — | target 参数：entities, endBound, distance, endRef, offset, opposite, tangentPropagation, maintainCurvature | 目标接口：MoveBoundaryTarget |
| 2.22 | Move Face | `PartStudio/move_face` | `moveFace` | `opMoveFace` | op 参数（opMoveFace）：moveFaces, transform, reFillet, mergeFaces |  |
| 2.23 | Circular Pattern | `PartStudio/pattern` | `linearPattern` | `circularPattern`, `opPattern` | patternType, entities, faces, instanceFunction, directionOne, distance, instanceCount, oppositeDirection, isCentered, hasSecondDir, directionTwo, distanceTwo, instanceCountTwo, ... | 线性/圆周两种 UI 变体 |
| 2.24 | Plane | `PartStudio/plane` | `cPlane` | `opPlane` | op 参数（opPlane）：plane, width, height, defaultType |  |
| 2.25 | Replace Face | `PartStudio/replace_face` | `replaceFace` | `opReplaceFace` | op 参数（opReplaceFace）：replaceFaces, templateFace, offset, oppositeSense |  |
| 2.26 | Revolve | `PartStudio/revolve` | `revolve` | `opRevolve` | op 参数（opRevolve）：entities, axis, angleForward, angleBack |  |
| 2.27 | Rib | `PartStudio/rib` | `rib` | — | profiles, parts, thickness, ribExtrusionDirection, oppositeDirection, hasDraft, draftAngle, draftPullDirection, extendProfilesUpToPart, mergeRibs |  |
| 2.28 | Shell | `PartStudio/shell` | `shell` | `opShell` | op 参数（opShell）：entities, thickness |  |
| 2.29 | Split | `PartStudio/split` | `splitPart` | `opSplitPart` | op 参数（opSplitPart）：targets, tool, keepTools, keepType, useTrimmed |  |
| 2.30 | Sweep | `PartStudio/sweep` | `sweep` | `opSweep` | op 参数（opSweep）：profiles, path, keepProfileOrientation, lockFaces, lockDirection, profileControl |  |
| 2.31 | Thicken | `PartStudio/thicken` | `thicken` | `opThicken` | op 参数（opThicken）：entities, thickness1, thickness2, keepTools |  |
| 2.32 | Transform | `PartStudio/transform` | — | `opTransform` | op 参数（opTransform）：bodies, transform | UI Transform 无 feature 同名；opTransform 是几何原语 |

## 3. Part Studio · 钣金/框架（22）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 3.1 | Cut List | `PartStudio/cut_list` | `cutlist` | — | 规范字段（cutlist）：frames, selectAll, columnOverrides |  |
| 3.2 | End cap | `PartStudio/end_cap` | `endcap` | — | 规范字段（endcap）：faces, profileType, thickness, reverseThickness, offset, reverseOffset, cornerTreatment, internalOffset |  |
| 3.3 | Finish Flex PCB Model | `PartStudio/finish_flex_pcb_model` | `pcbEnd` | — | unfoldType, entitiesToUnfold, holdEntity, pcbPart |  |
| 3.4 | Finish Sheet Metal Model | `PartStudio/finish_sheet_metal_model` | `sheetMetalEnd` | — | 规范字段（sheetMetalEnd）：body |  |
| 3.5 | Flex PCB Model | `PartStudio/flex_pcb_model` | `pcbStart` | — | 规范字段（pcbStart）：entities, thickness, material |  |
| 3.6 | Frame | `PartStudio/frame` | `frame` | — | 规范字段（frame）：profile, path, mergeTangentSegments, angle, angleReference, mirrorY, defaultCorner, cornerOverrides, limitFrameEnds |  |
| 3.7 | Frame Trim | `PartStudio/frame_trim` | `frameTrim` | — | 规范字段（frameTrim）：type, groups, parts, trimTo, opposite, trimToFaceBoundaries |  |
| 3.8 | Gusset | `PartStudio/gusset` | `gusset` | — | 规范字段（gusset）：edges, type, length, thickness, position, offset |  |
| 3.9 | Sheet Metal Bend | `PartStudio/sheet_metal_bend` | `sheetMetalBend` | — | 规范字段（sheetMetalBend）：bendLine, face, holdOppositeSide, alignment, angleControl, bendRadius, kFactor |  |
| 3.10 | Sheet Metal Bend Relief | `PartStudio/sheet_metal_bend_relief` | `sheetMetalBendRelief` | — | 规范字段（sheetMetalBendRelief）：edge, type, size, depthScale, widthScale |  |
| 3.11 | Sheet Metal Corner | `PartStudio/sheet_metal_corner` | `sheetMetalCorner` | — | 规范字段（sheetMetalCorner）：corner, reliefType, width, scale |  |
| 3.12 | Sheet Metal Corner Break | `PartStudio/sheet_metal_corner_break` | `sheetMetalCornerBreak` | — | 规范字段（sheetMetalCornerBreak）：corner, size, type |  |
| 3.13 | Sheet Metal Flange | `PartStudio/sheet_metal_flange` | `sheetMetalFlange` | — | 规范字段（sheetMetalFlange）：edges, alignment, endType, distance, endRef, endOffset, angleControl, automaticMiter, miterAngle, useModelBendRadius, bendRadius, partial, secondBound |  |
| 3.14 | Sheet Metal Form | `PartStudio/sheet_metal_form` | `sheetMetalFormed` | — | 规范字段（sheetMetalFormed）：face, form, position, rotation |  |
| 3.15 | Sheet Metal Hem | `PartStudio/sheet_metal_hem` | —（HemTarget） | — | target 参数：edges, flip, type, flattened, innerRadius, totalLength, rollAngle, useMinimalGap, gap, alignment, cornerType | 目标接口：HemTarget |
| 3.16 | Sheet Metal Jog | `PartStudio/sheet_metal_jog` | `sheetMetalJog` | — | 规范字段（sheetMetalJog）：bendLine, face, holdOppositeSide, offset, angle, alignment, orientation |  |
| 3.17 | Sheet Metal Modify Joint | `PartStudio/sheet_metal_joint` | `sheetMetalJoint` | — | 规范字段（sheetMetalJoint）：joint, type, gap, overlap, useModelKFactor, bendCalculation, kFactor |  |
| 3.18 | Sheet Metal Loft | `PartStudio/sheet_metal_loft` | `sheetMetalLoft` | — | 规范字段（sheetMetalLoft）：profiles, thickness, bendRadius |  |
| 3.19 | Sheet Metal Make Joint | `PartStudio/sheet_metal_make_joint` | `sheetMetalMakeJoint` | — | 规范字段（sheetMetalMakeJoint）：edges, jointType, gap |  |
| 3.20 | Sheet Metal Model | `PartStudio/sheet_metal_model` | `sheetMetalStart` | `sheetMetalModelParameters` | 规范字段（sheetMetalStart）：mode, entities, excludeFaces, bendEdges, includeBends, keepInputParts, thickness, thicknessDirection, bendRadius, flipDirection, endBound, symmetric, mater... |  |
| 3.21 | Sheet Metal Tab | `PartStudio/sheet_metal_tab` | `sheetMetalTab` | — | 规范字段（sheetMetalTab）：edge, length, width, angle |  |
| 3.22 | Sheet Metal Table and Flat View | `PartStudio/sheet_metal_table` | `sheetMetalUnfold` | — | 规范字段（sheetMetalUnfold）：body, view, edit |  |

## 4. 引用（1）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 4.1 | Mate Connector | `PartStudio/mate_connector` | `mateConnector` | `opMateConnector` | originQuery, entityInferenceType, secondaryOriginQuery, originType, originAdditionalQuery, flipPrimary, secondaryAxisType, realign, primaryAxisQuery, secondaryAxisQuery, transfo... |  |

## 5. 元数据（3）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 5.1 | Query Variable | `PartStudio/query_variable` | `queryVariable` | — | name, description, selectionType, seedType, selectionQuery, createdByFeatures, seedBodies, seedFaces, seedEdgesOrFaces, seedEdgesOrFaces, entityType, filletCompareType, boundedF... |  |
| 5.2 | Tag | `PartStudio/tag` | `tag` | — | 规范字段（tag）：kind, geometry, orientation, properties |  |
| 5.3 | Variable | `PartStudio/variable` | `assignVariable` | — | mode, name, description, variableType, lengthValue, angleValue, numberValue, anyValue, measurementMode, entityCouple, minmax, axis, extendEntities, measureFromAxis, componentSel... |  |

## 6. Sketch · 实体（7）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 6.1 | 3 Point Arc | `Sketch/arc` | `skArc` | — | start, mid, end, construction | 3 Point Arc；Center/Tangent 是 UI 变体 |
| 6.2 | 3 Point Circle | `Sketch/circle` | `skCircle` | — | center, radius, construction | 3 Point Circle 是 UI 变体，最终仍是 center/radius |
| 6.3 | Line | `Sketch/line` | `skLineSegment` | — | start, end, construction |  |
| 6.4 | Point | `Sketch/point` | `skPoint` | — | position |  |
| 6.5 | Aligned Rectangle | `Sketch/rectangle` | `skRectangle` | — | firstCorner, secondCorner, construction | Aligned/Corner/Center 是 UI 变体 |
| 6.6 | Spline | `Sketch/spline` | `skFitSpline` | — | points, parameters, construction, startDerivative, endDerivative |  |
| 6.7 | Spline Control Point | `Sketch/spline_control_point` | —（SplineControlPointTarget） | — | target 参数：spline, position, insertionIndex | 目标接口：SplineControlPointTarget |

## 7. Sketch · 工具（23）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 7.1 | Bezier | `Sketch/bezier` | `skBezier` | — | points, construction |  |
| 7.2 | Conic | `Sketch/conic` | —（ConicTarget） | — | target 参数：start, end, control, rho, construction | UI 位置：Sketch 工具栏 → 3 点圆弧下拉 → 圆锥；目标接口：ConicTarget |
| 7.3 | Construction | `Sketch/construction` | —（ConstructionTarget） | — | target 参数：entities, construction | 目标接口：ConstructionTarget |
| 7.4 | Ellipse | `Sketch/ellipse` | `skEllipse` | — | center, majorRadius, minorRadius, majorAxis, construction |  |
| 7.5 | Elliptical Arc | `Sketch/elliptical-arc` | `skEllipticalArc` | — | center, majorAxis, minorRadius, majorRadius, startParameter, endParameter, construction |  |
| 7.6 | Extend | `Sketch/extend` | —（ExtendTarget） | — | target 参数：target, to, autoComplete | 目标接口：ExtendTarget |
| 7.7 | Insert DXF or DWG | `Sketch/insert_dwg_or_dxf` | —（InsertDxfTarget） | — | target 参数：documentId, fileId, units, useFileOrigin | 目标接口：InsertDxfTarget |
| 7.8 | Insert Image | `Sketch/insert_image` | `skImage` | — | blobInfo, firstCorner, secondCorner |  |
| 7.9 | Intersection | `Sketch/intersection` | —（IntersectionTarget） | — | target 参数：source | 目标接口：IntersectionTarget |
| 7.10 | Midpoint Line | `Sketch/midpoint_line` | —（MidpointLineTarget） | — | target 参数：center, direction, length, construction | 目标接口：MidpointLineTarget |
| 7.11 | Offset | `Sketch/offset` | —（SketchOffsetTarget） | — | target 参数：curves, distance, direction, continueEqualDistance | 目标接口：SketchOffsetTarget |
| 7.12 | Circular Sketch Pattern | `Sketch/pattern` | —（SketchLinearPatternTarget / SketchCircularPatternTarget） | — | target 参数：entities, directions, skipInstances, axis, angle, count, equalSpacing | 目标接口：SketchLinearPatternTarget / SketchCircularPatternTarget |
| 7.13 | Circumscribed Polygon | `Sketch/polygon` | `skRegularPolygon` | — | center, firstVertex, sides, construction | Inscribed/Circumscribed 是 UI 变体 |
| 7.14 | Sketch Chamfer | `Sketch/sketch_chamfer` | —（SketchChamferTarget） | — | target 参数：entities, distances, angle | 目标接口：SketchChamferTarget |
| 7.15 | Sketch Fillet | `Sketch/sketch_fillet` | —（SketchFilletTarget） | — | target 参数：entities, radius | 目标接口：SketchFilletTarget |
| 7.16 | Sketch Mirror | `Sketch/sketch_mirror` | —（SketchMirrorTarget） | — | target 参数：entities, axis | 目标接口：SketchMirrorTarget |
| 7.17 | Sketch Split | `Sketch/sketch_split` | —（SketchSplitTarget） | — | target 参数：target, points | 目标接口：SketchSplitTarget |
| 7.18 | Transform Sketch | `Sketch/sketch_transform` | —（SketchTransformTarget） | — | target 参数：entities, translation, rotation, scale, scaleAbout | 目标接口：SketchTransformTarget |
| 7.19 | Slot | `Sketch/slot` | —（SketchSlotTarget） | — | target 参数：curves, width, linkDimensions, chainSelection | 目标接口：SketchSlotTarget |
| 7.20 | Text | `Sketch/text` | `skText` | — | text, fontName, construction, firstCorner, secondCorner, mirrorHorizontal, mirrorVertical |  |
| 7.21 | Trim | `Sketch/trim` | —（TrimTarget） | — | target 参数：targets, boundary, deleteIsolatedPoints | 目标接口：TrimTarget |
| 7.22 | Use | `Sketch/use` | —（UseTarget） | — | target 参数：source, kind, selectAllOnFace | 目标接口：UseTarget |
| 7.23 | Wrap | `Sketch/wrap` | —（SketchWrapTarget） | — | target 参数：tools, target, angle, uShift, vShift, result | 目标接口：SketchWrapTarget |

## 8. Sketch · 约束（16）

| # | UI 工具 | 页面 ID | 主函数 | 其他函数 | 参数 | 备注 |
|---|---|---|---|---|---|---|
| 8.1 | Coincident | `Sketch/coincident` | `skConstraint` | — | constraintType, length, angle | constraintType="coincident" |
| 8.2 | Concentric | `Sketch/concentric` | `skConstraint` | — | constraintType, length, angle | constraintType="concentric" |
| 8.3 | Curvature | `Sketch/curvature` | `skConstraint` | — | constraintType, length, angle | constraintType="curvature" |
| 8.4 | Dimension | `Sketch/dimension` | `skConstraint` | — | constraintType, length, angle | constraintType="dimension" |
| 8.5 | Equal | `Sketch/equal` | `skConstraint` | — | constraintType, length, angle | constraintType="equal" |
| 8.6 | Fix | `Sketch/fix` | `skConstraint` | — | constraintType, length, angle | constraintType="fix" |
| 8.7 | Flow | `Sketch/flow` | `skConstraint` | — | constraintType, length, angle | constraintType="flow" |
| 8.8 | Horizontal | `Sketch/horizontal` | `skConstraint` | — | constraintType, length, angle | constraintType="horizontal" |
| 8.9 | Midpoint | `Sketch/midpoint` | `skConstraint` | — | constraintType, length, angle | constraintType="midpoint" |
| 8.10 | Normal | `Sketch/normal` | `skConstraint` | — | constraintType, length, angle | constraintType="normal" |
| 8.11 | Parallel | `Sketch/parallel` | `skConstraint` | — | constraintType, length, angle | constraintType="parallel" |
| 8.12 | Perpendicular | `Sketch/perpendicular` | `skConstraint` | — | constraintType, length, angle | constraintType="perpendicular" |
| 8.13 | Pierce | `Sketch/pierce` | `skConstraint` | — | constraintType, length, angle | constraintType="pierce" |
| 8.14 | Symmetric | `Sketch/symmetric` | `skConstraint` | — | constraintType, length, angle | constraintType="symmetric" |
| 8.15 | Tangent | `Sketch/tangent` | `skConstraint` | — | constraintType, length, angle | constraintType="tangent" |
| 8.16 | Vertical | `Sketch/vertical` | `skConstraint` | — | constraintType, length, angle | constraintType="vertical" |

---

> 生成命令：`node _local-dev/onshape-spec/build-ui-function-map.cjs`。
> 参数明细见 `ONSHAPE-FEATURE-LAYER-SPEC.md` / `ONSHAPE-SK-LAYER-SPEC.md` / `ONSHAPE-OP-LAYER-SPEC.md`。