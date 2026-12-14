# Onshape Part Studio 语义接口清单（P0.1）

| 项目 | 内容 |
|---|---|
| 来源 | Onshape 官网 Part Studio / Sketch 页面（P0.0 抓取） |
| 抓取时间 | 2026-11-30T06:45:17.741Z |
| 页面数 | 158（96 PartStudio + 58 Sketch + 4 Shared） |
| 语义接口数 | 150 |
| 说明 | 页面 → 语义接口映射与分类 |

## 类型统计

| 类型 | 数量 |
|---|---:|
| concept | 28 |
| constraint | 16 |
| entity | 7 |
| feature | 72 |
| metadata | 3 |
| reference | 1 |
| sketch-tool | 23 |

## 清单

| 语义接口 | 类型 | 页面 |
|---|---|---|
| `Home/dialogs` | concept | `/Content/Home/dialogs.htm` |
| `Home/icon_glossary` | concept | `/Content/Home/icon_glossary.htm` |
| `Home/numeric_fields` | concept | `/Content/Home/numeric_fields.htm` |
| `Home/tolerance_options` | concept | `/Content/Home/tolerance_options.htm` |
| `PartStudio/3d_fit_spline` | feature | `/Content/PartStudio/3d_fit_spline.htm` |
| `PartStudio/add_custom_features` | feature | `/Content/PartStudio/add_custom_features.htm` |
| `PartStudio/body_draft` | feature | `/Content/PartStudio/body_draft.htm` |
| `PartStudio/boolean` | feature | `/Content/PartStudio/boolean.htm` |
| `PartStudio/boundary_surface` | feature | `/Content/PartStudio/boundary_surface.htm` |
| `PartStudio/bridging_curve` | feature | `/Content/PartStudio/bridging_curve.htm` |
| `PartStudio/chamfer` | feature | `/Content/PartStudio/chamfer.htm` |
| `PartStudio/composite_curve` | feature | `/Content/PartStudio/composite_curve.htm` |
| `PartStudio/composite_part` | feature | `/Content/PartStudio/composite_part.htm` |
| `PartStudio/configurations` | concept | `/Content/PartStudio/configurations.htm` |
| `PartStudio/configured_properties` | concept | `/Content/PartStudio/configured_properties.htm` |
| `PartStudio/constrained_surface` | feature | `/Content/PartStudio/constrained_surface.htm` |
| `PartStudio/curve_pattern` | feature | `/Content/PartStudio/curve_pattern.htm` |
| `PartStudio/custom_tables` | concept | `/Content/PartStudio/custom_tables.htm` |
| `PartStudio/customizing_appearances` | concept | `/Content/PartStudio/customizing_appearances.htm` |
| `PartStudio/customizing_part_materials` | concept | `/Content/PartStudio/customizing_part_materials.htm` |
| `PartStudio/cut_list` | feature | `/Content/PartStudio/cut_list.htm` |
| `PartStudio/decal` | feature | `/Content/PartStudio/decal.htm` |
| `PartStudio/delete_face` | feature | `/Content/PartStudio/delete_face.htm` |
| `PartStudio/delete_part` | feature | `/Content/PartStudio/delete_part.htm` |
| `PartStudio/derived` | feature | `/Content/PartStudio/derived.htm` |
| `PartStudio/draft` | feature | `/Content/PartStudio/draft.htm` |
| `PartStudio/edit_curve` | feature | `/Content/PartStudio/edit_curve.htm` |
| `PartStudio/enclose` | feature | `/Content/PartStudio/enclose.htm` |
| `PartStudio/end_cap` | feature | `/Content/PartStudio/end_cap.htm` |
| `PartStudio/external_thread` | feature | `/Content/PartStudio/external_thread.htm` |
| `PartStudio/extrude` | feature | `/Content/PartStudio/extrude.htm` |
| `PartStudio/face_blend` | feature | `/Content/PartStudio/face_blend.htm` |
| `PartStudio/feature_basics` | concept | `/Content/PartStudio/feature_basics.htm` |
| `PartStudio/feature_tools` | concept | `/Content/PartStudio/feature_tools.htm` |
| `PartStudio/features_and_parts_lists` | concept | `/Content/PartStudio/features_and_parts_lists.htm` |
| `PartStudio/fill` | feature | `/Content/PartStudio/fill.htm` |
| `PartStudio/fillet` | feature | `/Content/PartStudio/fillet.htm` |
| `PartStudio/finish_flex_pcb_model` | feature | `/Content/PartStudio/finish_flex_pcb_model.htm` |
| `PartStudio/finish_sheet_metal_model` | feature | `/Content/PartStudio/finish_sheet_metal_model.htm` |
| `PartStudio/flex_pcb_model` | feature | `/Content/PartStudio/flex_pcb_model.htm` |
| `PartStudio/frame` | feature | `/Content/PartStudio/frame.htm` |
| `PartStudio/frame_trim` | feature | `/Content/PartStudio/frame_trim.htm` |
| `PartStudio/gusset` | feature | `/Content/PartStudio/gusset.htm` |
| `PartStudio/helix` | feature | `/Content/PartStudio/helix.htm` |
| `PartStudio/hole` | feature | `/Content/PartStudio/hole.htm` |
| `PartStudio/hole_table` | concept | `/Content/PartStudio/hole_table.htm` |
| `PartStudio/input_propagation` | concept | `/Content/PartStudio/input_propagation.htm` |
| `PartStudio/inspection_table` | concept | `/Content/PartStudio/inspection_table.htm` |
| `PartStudio/intersection_curve` | feature | `/Content/PartStudio/intersection_curve.htm` |
| `PartStudio/isocline` | feature | `/Content/PartStudio/isocline.htm` |
| `PartStudio/isoparametric_curve` | feature | `/Content/PartStudio/isoparametric_curve.htm` |
| `PartStudio/loft` | feature | `/Content/PartStudio/loft.htm` |
| `PartStudio/managing_configurations` | concept | `/Content/PartStudio/managing_configurations.htm` |
| `PartStudio/mate_connector` | reference | `/Content/PartStudio/mate_connector.htm` |
| `PartStudio/mirror` | feature | `/Content/PartStudio/mirror.htm` |
| `PartStudio/mixed_modeling` | concept | `/Content/PartStudio/mixed_modeling.htm` |
| `PartStudio/model_based_definition` | concept | `/Content/PartStudio/model_based_definition.htm` |
| `PartStudio/modify_fillet` | feature | `/Content/PartStudio/modify_fillet.htm` |
| `PartStudio/move_boundary` | feature | `/Content/PartStudio/move_boundary.htm` |
| `PartStudio/move_face` | feature | `/Content/PartStudio/move_face.htm` |
| `PartStudio/mutual_trim` | feature | `/Content/PartStudio/mutual_trim.htm` |
| `PartStudio/offset_curve` | feature | `/Content/PartStudio/offset_curve.htm` |
| `PartStudio/offset_surface` | feature | `/Content/PartStudio/offset_surface.htm` |
| `PartStudio/part_studio_and_assembly_configurations` | concept | `/Content/PartStudio/part_studio_and_assembly_configurations.htm` |
| `PartStudio/part_studios` | concept | `/Content/PartStudio/part_studios.htm` |
| `PartStudio/pattern` | feature | `/Content/PartStudio/circular_pattern.htm`<br>`/Content/PartStudio/linear_pattern.htm` |
| `PartStudio/plane` | feature | `/Content/PartStudio/plane.htm` |
| `PartStudio/projected_curve` | feature | `/Content/PartStudio/projected_curve.htm` |
| `PartStudio/query_variable` | metadata | `/Content/PartStudio/query_variable.htm` |
| `PartStudio/replace_face` | feature | `/Content/PartStudio/replace_face.htm` |
| `PartStudio/revolve` | feature | `/Content/PartStudio/revolve.htm` |
| `PartStudio/rib` | feature | `/Content/PartStudio/rib.htm` |
| `PartStudio/routing_curve` | feature | `/Content/PartStudio/routing_curve.htm` |
| `PartStudio/ruled_surface` | feature | `/Content/PartStudio/ruled_surface.htm` |
| `PartStudio/sheet_metal_bend` | feature | `/Content/PartStudio/sheet_metal_bend.htm` |
| `PartStudio/sheet_metal_bend_relief` | feature | `/Content/PartStudio/sheet_metal_bend_relief.htm` |
| `PartStudio/sheet_metal_corner` | feature | `/Content/PartStudio/sheet_metal_corner.htm` |
| `PartStudio/sheet_metal_corner_break` | feature | `/Content/PartStudio/sheet_metal_corner_break.htm` |
| `PartStudio/sheet_metal_flange` | feature | `/Content/PartStudio/sheet_metal_flange.htm` |
| `PartStudio/sheet_metal_form` | feature | `/Content/PartStudio/sheet_metal_form.htm` |
| `PartStudio/sheet_metal_hem` | feature | `/Content/PartStudio/sheet_metal_hem.htm` |
| `PartStudio/sheet_metal_jog` | feature | `/Content/PartStudio/sheet_metal_jog.htm` |
| `PartStudio/sheet_metal_joint` | feature | `/Content/PartStudio/sheet_metal_joint.htm` |
| `PartStudio/sheet_metal_loft` | feature | `/Content/PartStudio/sheet_metal_loft.htm` |
| `PartStudio/sheet_metal_make_joint` | feature | `/Content/PartStudio/sheet_metal_make_joint.htm` |
| `PartStudio/sheet_metal_model` | feature | `/Content/PartStudio/sheet_metal_model.htm` |
| `PartStudio/sheet_metal_tab` | feature | `/Content/PartStudio/sheet_metal_tab.htm` |
| `PartStudio/sheet_metal_table` | feature | `/Content/PartStudio/sheet_metal_table.htm` |
| `PartStudio/shell` | feature | `/Content/PartStudio/shell.htm` |
| `PartStudio/split` | feature | `/Content/PartStudio/split.htm` |
| `PartStudio/surface_modeling` | concept | `/Content/PartStudio/surface_modeling.htm` |
| `PartStudio/sweep` | feature | `/Content/PartStudio/sweep.htm` |
| `PartStudio/tag` | metadata | `/Content/PartStudio/tag.htm` |
| `PartStudio/thicken` | feature | `/Content/PartStudio/thicken.htm` |
| `PartStudio/transform` | feature | `/Content/PartStudio/transform.htm` |
| `PartStudio/trim_curve` | feature | `/Content/PartStudio/trim_curve.htm` |
| `PartStudio/variable` | metadata | `/Content/PartStudio/variable.htm` |
| `PartStudio/variable_table` | concept | `/Content/PartStudio/variable_table.htm` |
| `PartStudio/visibility_conditions` | concept | `/Content/PartStudio/visibility_conditions.htm` |
| `Sketch/arc` | entity | `/Content/Sketch/3_point_arc.htm`<br>`/Content/Sketch/arc_tangent.htm`<br>`/Content/Sketch/center_point_arc.htm` |
| `Sketch/automatic_inferencing` | concept | `/Content/Sketch/automatic_inferencing.htm` |
| `Sketch/bezier` | sketch-tool | `/Content/Sketch/bezier.htm` |
| `Sketch/circle` | entity | `/Content/Sketch/3_point_circle.htm`<br>`/Content/Sketch/center_point_circle.htm` |
| `Sketch/coincident` | constraint | `/Content/Sketch/coincident.htm` |
| `Sketch/concentric` | constraint | `/Content/Sketch/concentric.htm` |
| `Sketch/conic` | sketch-tool | `/Content/Sketch/conic.htm` |
| `Sketch/construction` | sketch-tool | `/Content/Sketch/construction.htm` |
| `Sketch/curvature` | constraint | `/Content/Sketch/curvature.htm` |
| `Sketch/dimension` | constraint | `/Content/Sketch/dimension.htm` |
| `Sketch/ellipse` | sketch-tool | `/Content/Sketch/ellipse.htm` |
| `Sketch/elliptical-arc` | sketch-tool | `/Content/Sketch/elliptical_arc.htm` |
| `Sketch/equal` | constraint | `/Content/Sketch/equal.htm` |
| `Sketch/extend` | sketch-tool | `/Content/Sketch/extend.htm` |
| `Sketch/fix` | constraint | `/Content/Sketch/fix.htm` |
| `Sketch/flow` | constraint | `/Content/Sketch/flow.htm` |
| `Sketch/horizontal` | constraint | `/Content/Sketch/horizontal.htm` |
| `Sketch/insert_dwg_or_dxf` | sketch-tool | `/Content/Sketch/insert_dwg_or_dxf.htm` |
| `Sketch/insert_image` | sketch-tool | `/Content/Sketch/insert_image.htm` |
| `Sketch/intersection` | sketch-tool | `/Content/Sketch/intersection.htm` |
| `Sketch/line` | entity | `/Content/Sketch/line.htm` |
| `Sketch/midpoint` | constraint | `/Content/Sketch/midpoint.htm` |
| `Sketch/midpoint_line` | sketch-tool | `/Content/Sketch/midpoint_line.htm` |
| `Sketch/normal` | constraint | `/Content/Sketch/normal.htm` |
| `Sketch/offset` | sketch-tool | `/Content/Sketch/offset.htm` |
| `Sketch/parallel` | constraint | `/Content/Sketch/parallel.htm` |
| `Sketch/pattern` | sketch-tool | `/Content/Sketch/sketch_circular_pattern.htm`<br>`/Content/Sketch/sketch_linear_pattern.htm` |
| `Sketch/perpendicular` | constraint | `/Content/Sketch/perpendicular.htm` |
| `Sketch/pierce` | constraint | `/Content/Sketch/pierce.htm` |
| `Sketch/point` | entity | `/Content/Sketch/point.htm` |
| `Sketch/polygon` | sketch-tool | `/Content/Sketch/circumscribed_polygon.htm`<br>`/Content/Sketch/inscribed_polygon.htm` |
| `Sketch/rectangle` | entity | `/Content/Sketch/aligned_rectangle.htm`<br>`/Content/Sketch/center_point_rectangle.htm`<br>`/Content/Sketch/corner_rectangle.htm` |
| `Sketch/sketch_basics` | concept | `/Content/Sketch/sketch_basics.htm` |
| `Sketch/sketch_chamfer` | sketch-tool | `/Content/Sketch/sketch_chamfer.htm` |
| `Sketch/sketch_fillet` | sketch-tool | `/Content/Sketch/sketch_fillet.htm` |
| `Sketch/sketch_mirror` | sketch-tool | `/Content/Sketch/sketch_mirror.htm` |
| `Sketch/sketch_split` | sketch-tool | `/Content/Sketch/sketch_split.htm` |
| `Sketch/sketch_tools` | concept | `/Content/Sketch/sketch_tools.htm` |
| `Sketch/sketch_transform` | sketch-tool | `/Content/Sketch/sketch_transform.htm` |
| `Sketch/slot` | sketch-tool | `/Content/Sketch/slot.htm` |
| `Sketch/spline` | entity | `/Content/Sketch/spline.htm` |
| `Sketch/spline_control_point` | entity | `/Content/Sketch/spline_control_point.htm` |
| `Sketch/symmetric` | constraint | `/Content/Sketch/symmetric.htm` |
| `Sketch/tangent` | constraint | `/Content/Sketch/tangent.htm` |
| `Sketch/text` | sketch-tool | `/Content/Sketch/text.htm` |
| `Sketch/trim` | sketch-tool | `/Content/Sketch/trim.htm` |
| `Sketch/troubleshooting_sketch_geometry` | concept | `/Content/Sketch/troubleshooting_sketch_geometry.htm` |
| `Sketch/use` | sketch-tool | `/Content/Sketch/use.htm` |
| `Sketch/vertical` | constraint | `/Content/Sketch/vertical.htm` |
| `Sketch/working_with_constraints` | concept | `/Content/Sketch/working_with_constraints.htm` |
| `Sketch/wrap` | sketch-tool | `/Content/Sketch/wrap.htm` |

## 说明

- 变体页已合并：arc/rectangle/circle/polygon/pattern 等。
- 本文只做页面映射与分类。
- 页面数为 158，与 tool-catalog 的 153 不一致；以官网 TOC 为准。