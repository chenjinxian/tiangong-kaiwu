# C-C0 Onshape 全量能力追踪矩阵

> 生成：2026-12-11T16:19:23.127Z；来源：`docs/parity/part-studio-interface-registry.json`（126 行）+ 非注册表能力（特征树/编辑/配置/材质/在上下文/装配/MBD）。
> 这是 C-C0 的机器生成矩阵；**不是**实现/验收证据。任务 ID 对应工作拆分附录 A/B。

## 汇总

| 项 | 数量 |
|---|---:|
| registryRows | 126 |
| covered | 141 |
| gap | 0 |
| excluded | 4 |
| excludedPending | 0 |
| deferred | 1 |
| outOfScope | 1 |
| total | 147 |

## 按 family

| family | total | covered | gap | excluded | excluded-pending | deferred | out-of-scope |
|---|---:|---:|---:|---:|---:|---:|---:|
| S1 | 23 | 23 | 0 | 0 | 0 | 0 | 0 |
| S2 | 26 | 26 | 0 | 0 | 0 | 0 | 0 |
| F1 | 33 | 32 | 0 | 1 | 0 | 0 | 0 |
| F2 | 18 | 18 | 0 | 0 | 0 | 0 | 0 |
| F3 | 22 | 20 | 0 | 2 | 0 | 0 | 0 |
| X | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| TREE | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| EDIT | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| CONFIG | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| RENDER | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| CONTEXT | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| MBD | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| ASM | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| OTHER | 3 | 0 | 0 | 1 | 0 | 1 | 1 |

## 缺口（gap）

- 无

## 待 Owner 决策（excluded-pending）

- 无

## 全量矩阵

| ID | family/domain | 能力 | scope | contract | kernel | backend | ui | solver | acceptance/evidence | note |
|---|---|---|---|---|---|---|---|---|---|---|
| Sketch/point | S1/sketch | 点 (Point) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：创建 {id:1,x:0,y:0} 并被线/圆/弧引用（§3.1）。 / doc-explicit |  |
| Sketch/line | S1/sketch | 线 (Line) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：两点创建线；输入长度后求解（§3.4.1）。 / doc-explicit |  |
| Sketch/circle | S1/sketch | 圆 (Circle) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：圆心+半径创建圆；三点圆创建（§3.4.2）。 / doc-explicit |  |
| Sketch/arc | S1/sketch | 弧 (Arc) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：四分之一弧；负扫掠；三点弧；相切弧（§3.4.3）。 / doc-explicit |  |
| Sketch/spline | S1/sketch | 样条 (Spline) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：4 点 Bezier；多点样条；闭合样条（§3.4.4）。 / doc-explicit |  |
| Sketch/coincident | S1/sketch | 重合 (Coincident) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两点重合、点在线上、点在圆/弧上（§3.2）。 / needs-review |  |
| Sketch/concentric | S1/sketch | 同心 (Concentric) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两个圆共享圆心后求解保持同心。 / doc-explicit |  |
| Sketch/curvature | S1/sketch | 曲率 (Curvature) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条曲线建立 G2 曲率连续约束并求解。 / doc-explicit |  |
| Sketch/equal | S1/sketch | 相等 (Equal) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条线等长；两个弧/圆等半径。 / doc-explicit |  |
| Sketch/fix | S1/sketch | 固定 (Fix) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：固定一条线后其自由度被移除。 / doc-explicit |  |
| Sketch/flow | S1/sketch | 流连续 (Flow) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条满足控制点条件的曲线建立 G3 流连续约束。 / doc-explicit |  |
| Sketch/horizontal | S1/sketch | 水平 (Horizontal) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：一条线变为水平；两个点变为水平。 / doc-explicit |  |
| Sketch/midpoint | S1/sketch | 中点 (Midpoint) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：点+线建立中点约束；3 点建立中点关系。 / doc-explicit |  |
| Sketch/normal | S1/sketch | 法向 (Normal) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：线与曲线建立法向约束；曲线与平面建立法向约束。 / doc-explicit |  |
| Sketch/parallel | S1/sketch | 平行 (Parallel) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条线平行；三条线同时平行。 / doc-explicit |  |
| Sketch/perpendicular | S1/sketch | 垂直 (Perpendicular) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条线建立垂直约束。 / doc-explicit |  |
| Sketch/pierce | S1/sketch | 穿透 (Pierce) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：草图点与外部曲线交点建立穿透约束。 / doc-explicit |  |
| Sketch/symmetric | S1/sketch | 对称 (Symmetric) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条线关于草图线对称；两个圆关于平面/边对称。 / doc-explicit |  |
| Sketch/tangent | S1/sketch | 相切 (Tangent) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两条曲线建立相切约束；曲线与平面建立相切约束。 / doc-explicit |  |
| Sketch/vertical | S1/sketch | 竖直 (Vertical) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：一条线变为竖直；两个点变为竖直。 / doc-explicit |  |
| Sketch/dimension | S1/sketch | 尺寸 (Dimension) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：两点间水平距离；圆直径；两线夹角（§3.5.2）。 / doc-explicit |  |
| Sketch/automatic_inferencing | S1/sketch | 自动推断约束 (Automatic Inferencing) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：绘制一条接近水平的线后，求解草图中出现对应的自动水平约束。 / doc-implied |  |
| Sketch/quadrant | S1/sketch | 象限 (Quadrant) | covered | C-C1<br>C-C1a | — | B-C5 | C-C3 | N-C6 | 正常：绘制/约束圆或弧后，象限关系被自动维护并在求解结果中可见。 / doc-implied |  |
| Sketch/rectangle | S2/sketch | 矩形 (Rectangle) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：三种模式分别创建矩形；即时输入长/宽；ALT 约束为正方形（§3.6.1）。 / doc-explicit |  |
| Sketch/ellipse | S2/sketch | 椭圆 (Ellipse) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：主/次轴绘制；即时直径；主轴旋转（§3.6.2）。 / doc-explicit |  |
| Sketch/elliptical-arc | S2/sketch | 椭圆弧 (Elliptical Arc) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：起止点定椭圆弧；轴/象限吸附；即时主/次轴直径（§3.6.3）。 / doc-explicit |  |
| Sketch/conic | S2/sketch | 圆锥曲线 (Conic) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：rho <0.5 / =0.5 / >0.5；即时 rho 输入（§3.6.4）。 / doc-explicit |  |
| Sketch/polygon | S2/sketch | 多边形 (Polygon) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：两种模式；边数 3/50；即时直径；拖拽调整边数（§3.6.5）。 / doc-explicit |  |
| Sketch/bezier | S2/sketch | Bezier | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：多点 Bezier；修改 degree；修剪/分割；控制点约束（§3.6.6）。 / doc-explicit |  |
| Sketch/text | S2/sketch | 文本 (Text) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：文本输入；字体/粗斜体；双向翻转；表达式变量；拉伸/标注/约束（§3.6.7）。 / doc-explicit |  |
| Sketch/midpoint-line | S2/sketch | 中点线 (Midpoint Line) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：中点+方向+长度创建线；桌面创建；移动端只读（§3.6.8）。 / doc-explicit |  |
| Sketch/spline_control_point | S2/sketch | 样条控制点 (Spline Point) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：样条加点；Bezier 加点；按位置插入（§3.6.9）。 / doc-explicit |  |
| Sketch/construction | S2/sketch | 构造几何 (Construction) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：新建构造实体；已有实体切换；q 键切换（§3.6.10）。 / doc-explicit |  |
| Sketch/trim | S2/sketch | 修剪 (Trim) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：修剪到交点；无交点整条删除；拖过多条；Bezier 保留次数（§3.7.1）。 / doc-explicit |  |
| Sketch/extend | S2/sketch | 延伸 (Extend) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：延伸到边界；无边界止于释放点；弧自动补全（§3.7.2）。 / doc-explicit |  |
| Sketch/sketch-split | S2/sketch | 草图分割 (Sketch Split) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：开放曲线 1 点；闭合曲线 2 点；Bezier 分割（§3.7.3）。 / doc-explicit |  |
| Sketch/offset | S2/sketch | 偏移 (Offset) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：单曲线；环；负距离反向；多曲线等距（§3.7.4）。 / doc-explicit |  |
| Sketch/slot | S2/sketch | 槽 (Slot) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：线/弧/样条/闭合轮廓；链选；多曲线共享尺寸（§3.7.5）。 / needs-review |  |
| Sketch/sketch_fillet | S2/sketch | 草图圆角 (Sketch Fillet) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：两条草图曲线间创建指定半径圆角，并留下虚拟尖点与半径尺寸。 / doc-implied |  |
| Sketch/sketch_chamfer | S2/sketch | 草图倒角 (Sketch Chamfer) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：对顶点/两边缘创建倒角；默认 45°；两个距离字段可编辑。 / doc-implied |  |
| Sketch/mirror | S2/sketch | 草图镜像 (Sketch Mirror) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：线/平面/面/边作轴；预选/后选两种流程（§3.7.6）。 / doc-explicit |  |
| Sketch/pattern_linear | S2/sketch | 线性草图阵列 (Sketch Linear Pattern) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：单方向；两方向；角度；编辑数量/间距；删除实例（§3.7.7）。 / doc-explicit |  |
| Sketch/pattern_circular | S2/sketch | 圆周草图阵列 (Sketch Circular Pattern) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：闭合 360°；张开角度；绕轴/Mate connector；编辑数量/角度（§3.7.8）。 / doc-explicit |  |
| Sketch/transform | S2/sketch | 变换草图 (Transform Sketch) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：平移；旋转+角度；缩放；球点吸附；图像/文本/DXF 变换（§3.7.9）。 / doc-explicit |  |
| Sketch/use | S2/sketch | Use | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：边投影；轮廓边投影；面选全部轮廓边；随几何更新。 / doc-explicit |  |
| Sketch/intersection | S2/sketch | 交线 (Intersection) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：曲面交线；面交线；随几何更新。 / doc-explicit |  |
| Sketch/insert_dwg_or_dxf | S2/sketch | 插入 DXF/DWG (Insert DXF or DWG) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：当前文档/其它文档/Import；单位选择；文件原点；首次标注缩放。 / doc-explicit |  |
| Sketch/insert_image | S2/sketch | 插入图片 (Insert Image) | covered | C-C1<br>C-C1a | N-C4 | B-C5 | C-C3 | N-C6 | 正常：当前文档/其它文档/图片库；拖放定位；保持纵横比；首尺寸缩放；旋转（§3.7.13）。 / needs-review |  |
| Sketch/wrap | S2/sketch | 包覆 (Wrap) | covered | C-C1<br>C-C1a | N-C3 | B-C5 | C-C3 | N-C6 | 正常：圆柱包覆；圆锥包覆；Angle/U/V shift；实体 New/Add/Remove/Intersect；Trim to target；Anchor points（§3.7.14）。 / doc-explicit | N-C3 HLC（wrap）；B-C5/C-C3。 |
| PartStudio/extrude | F1/feature | 拉伸 (Extrude) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：Solid + Blind + New（§3.3）。 / live-required |  |
| PartStudio/revolve | F1/feature | 旋转 (Revolve) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：Full revolve + New；Blind 90° + Add；Symmetric（§3.8.1）。 / doc-explicit |  |
| PartStudio/sweep | F1/feature | 扫掠 (Sweep) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：闭合轮廓 Solid/Thin；开放轮廓 Surface/Thin；Path 为多段草图/模型边（§3.8.2）。 / doc-explicit |  |
| PartStudio/loft | F1/feature | 放样 (Loft) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：两截面 Solid；多截面；Surface/Thin；起止条件；Guides；Path + Section count（§3.8.3）。 / doc-explicit |  |
| PartStudio/thicken | F1/feature | 加厚 (Thicken) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：曲面 New；零件面 Add；Remove/Intersect；Mid plane；Thickness1+2（§3.9.5）。 / doc-explicit |  |
| PartStudio/enclose | F1/feature | 封闭 (Enclose) | covered | C-C1 | N-C2<br>N-C3 | B-C2 | C-C4 | — | 正常：曲面+平面封闭；多面封闭；New/Add/Remove/Intersect（§3.9.6）。 / doc-explicit | B-145（B-C2）/C-C4。 |
| PartStudio/fillet | F1/feature | 圆角 (Fillet) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：等半径 Edge fillet；Tangent propagation；Asymmetric；Conic（rho 0.25/0.5/0.999）；Curvature（§3.9.1）。 / doc-explicit |  |
| PartStudio/hole | F1/feature | 孔 (Hole) | covered | C-C1 | N-C3 | B-C2 | C-C4 | — | 正常：Simple + Drilled + Blind；Through all；Up to next + offset；Up to entity + from tip（§3.9.2）。 / doc-explicit |  |
| PartStudio/chamfer | F1/feature | 倒角 (Chamfer) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：Equal distance；Two distances；Distance and angle；Offset/Tangent；Cylindrical chamfer（§3.9.3）。 / doc-explicit |  |
| PartStudio/shell | F1/feature | 抽壳 (Shell) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：移除一面抽壳；移除多面；Hollow；Opposite direction（§3.9.4）。 / doc-explicit |  |
| PartStudio/draft | F1/feature | 拔模 (Draft) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：中性面拔模；分型线 One sided/Symmetric/Two sided；Tangent propagation；Reapply fillets（§3.9.7）。 / doc-explicit |  |
| PartStudio/body_draft | F1/feature | 整体拔模 (Body Draft) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：Parts/Faces/Edges to hold；Draft on self；Symmetric；Match faces（§3.9.8）。 / doc-explicit | B-148（B-C3）/C-C4。 |
| PartStudio/rib | F1/feature | 加强筋 (Rib) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：法向筋；平行筋；Merge ribs；Draft；Extend profiles（§3.9.9）。 / doc-explicit |  |
| PartStudio/face_blend | F1/feature | 面过渡 (Face Blend) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：Rolling ball；Swept profile + Spine；Conic/Curvature/Chamfer；Walls/Short/Long/No trim（§3.9.10）。 / doc-explicit |  |
| PartStudio/external_thread | F1/feature | 外螺纹 (External Thread) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：ANSI/ISO；Blind/Up to next；Chamfer；Undercut（§3.9.11）。 / doc-explicit | B-149（B-C3；N-136 blocked-license）/C-C4；Legal 前 fail-closed。 |
| PartStudio/pattern | F1/feature | 阵列 (Pattern) | covered | C-C1 | N-105 | B-C2 | C-C4 | — | 正常：线性单方向；线性第二方向；居中；圆周 360°；圆周部分角 + Equal spacing；Opposite direction（§3.10.1）。 / doc-explicit |  |
| PartStudio/mirror | F1/feature | 镜像 (Mirror) | covered | C-C1 | — | B-C2 | C-C4 | — | 正常：Part 镜像 + Add；Feature 镜像 + Reapply；Face 镜像；Mate connector 平面（§3.10.2）。 / doc-explicit |  |
| PartStudio/boolean | F1/feature | 布尔 (Boolean) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：Union；Subtract + Target；Intersect；Keep tools（§3.10.3）。 / doc-explicit |  |
| PartStudio/split | F1/feature | 分割 (Split) | covered | C-C1 | N-C2 | B-C2 | C-C4 | — | 正常：Part + 平面；Part + 曲面；Face + 平面；Face + 曲线（§3.10.4）。 / doc-explicit |  |
| PartStudio/transform | F1/feature | 变换 (Transform) | covered | C-C1 | — | B-C2 | C-C4 | — | 正常：Translate by line/distance/XYZ；Transform by Mate connectors；Rotate；Copy in place；Scale uniform/non-uniform（§3.10.5）。 / doc-explicit |  |
| PartStudio/decal | F1/feature | 贴图 (Decal) | covered | C-C1 | — | B-C9 | C-C7 | — | 正常：在有效平面上放置图片贴图并可见。 / doc-implied | B-C9/C-C7（材质/外观；D12 iTwin WebGL）。 |
| PartStudio/delete_part | F1/feature | 删除零件 (Delete Part) | covered | C-C1 | — | B-C8 | C-C6 | — | 正常：删除选定的一个或多个实体。 / doc-implied | B-C8/C-C6（body 编辑）。 |
| PartStudio/modify_fillet | F1/feature | 修改圆角 (Modify Fillet) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：选择已有圆角特征并修改其参数。 / doc-implied |  |
| PartStudio/delete_face | F1/feature | 删除面 (Delete Face) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：删除选定面并修复相邻几何。 / doc-implied |  |
| PartStudio/move_face | F1/feature | 移动面 (Move Face) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：按距离偏移面或按旋转参数转动面。 / doc-implied |  |
| PartStudio/move_boundary | F1/feature | 移动边界 (Move Boundary) | covered | C-C1 | N-C3 | B-C2 | C-C4 | — | 正常：沿目标方向移动面边界。 / doc-implied |  |
| PartStudio/replace_face | F1/feature | 替换面 (Replace Face) | covered | C-C1 | N-C3 | B-C3 | C-C4 | — | 正常：用面或曲面替换选定面。 / doc-implied |  |
| PartStudio/plane | F1/feature | 基准面 (Plane) | covered | C-C1 | — | B-C2 | C-C4 | — | 正常：Offset（平面/面/Mate connector/圆形边）；Plane point；Line angle；Point normal；Three point；Mid plane；Curve point；Tangent（§3.10.6）。 / doc-explicit | B-146（B-C2；无内核 op）/C-C4。 |
| PartStudio/helix | F1/feature | 螺旋 (Helix) | covered | C-C1 | N-C4 | B-C2 | C-C4 | — | 正常：以轴、螺距、圈数创建螺旋；可设置锥度。 / doc-implied | B-147（B-C2；N-130 曲线）/C-C4。 |
| PartStudio/mate_connector | F1/feature | Mate Connector | covered | C-C1 | — | B-C10 | C-C8 | — | 正常：由原点、Z 轴、X 轴创建 Mate connector。 / doc-implied | Part Studio 输出；B-C10/C-C8。 |
| PartStudio/derived | F1/feature | 派生 (Derived) | covered | C-C1 | — | B-C5 | C-C8 | — | 正常：从源零件/特征派生并随源更新。 / doc-implied | B-125（B-C5）/C-C8（派生/在上下文）。 |
| PartStudio/composite_part | F1/feature | 复合零件 (Composite Part) | covered | C-C1 | — | B-C5 | C-C8 | — | 正常：把多个实体合并为一个复合零件。 / doc-implied | B-124（B-C5）/C-C8（复合件）。 |
| PartStudio/add_custom_features | F1/feature | 添加自定义特征 (Add Custom Features) | excluded | C-C1 | — | B-C2 | C-C4 | — | 正常：以 FeatureScript 自定义特征及其参数实例化特征。 / doc-implied | FeatureScript 排除（D11 #6）。 |
| PartStudio/boundary_surface | F2/surface-curve | 边界曲面 (Boundary Surface) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：U/V 各一条 None；Normal/Tangent to profile；Match tangent/curvature + Faces；Normal/Tangent direction + Magnitude（§3.11.1）。 / doc-explicit |  |
| PartStudio/fill | F2/surface-curve | 填充曲面 (Fill) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：闭合边界 Position；Tangency/Curvature；Guide 点；Guide 曲线 Sampled/Precise（§3.11.2）。 / doc-explicit |  |
| PartStudio/offset_surface | F2/surface-curve | 偏移曲面 (Offset Surface) | covered | C-C1 | N-C3 | B-C4 | C-C4 | — | 正常：单面偏移；多面偏移；曲面/草图区域；距离 0 复制（§3.11.3）。 / doc-explicit |  |
| PartStudio/constrained_surface | F2/surface-curve | 约束曲面 (Constrained Surface) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：点曲面 + 法向；网格曲面；容差；优化模式（§3.11.4）。 / doc-explicit |  |
| PartStudio/ruled_surface | F2/surface-curve | 直纹面 (Ruled Surface) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：四种类型；Angle/Distance；Vertex overrides；Cubic interpolation；Show ruled lines；四种 corner（§3.11.5）。 / doc-explicit |  |
| PartStudio/mutual_trim | F2/surface-curve | 互剪 (Mutual Trim) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：两组互剪；翻转保留侧；Merge/不 Merge（§3.11.6）。 / doc-explicit |  |
| PartStudio/curve_pattern | F2/surface-curve | 曲线阵列 (Curve Pattern) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Part/Feature/Face；多段路径；Skip；Reapply；Merge（§3.11.7）。 / doc-explicit |  |
| PartStudio/3d_fit_spline | F2/surface-curve | 3D 拟合样条 (3D Fit Spline) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：顶点序列；边/曲线序列；闭合；起止方向；近似（§3.11.8）。 / doc-explicit |  |
| PartStudio/bridging_curve | F2/surface-curve | 桥接曲线 (Bridging Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：四种连续性；Magnitude；Control points；Edit control points（§3.11.9）。 / doc-explicit |  |
| PartStudio/composite_curve | F2/surface-curve | 复合曲线 (Composite Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：相邻实体合并；多组曲线；近似；保留源实体（§3.11.10）。 / doc-explicit |  |
| PartStudio/edit_curve | F2/surface-curve | 编辑曲线 (Edit Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Approximate/Elevate/Planarize/Edit control points；保持下游关联（§3.11.11）。 / doc-explicit |  |
| PartStudio/intersection_curve | F2/surface-curve | 交线 (Intersection Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：两组相交；多曲线；近似（§3.11.12）。 / doc-explicit |  |
| PartStudio/isocline | F2/surface-curve | 等倾线 (Isocline) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：单面/多面；方向/反向；角度；Split（§3.11.13）。 / doc-explicit |  |
| PartStudio/isoparametric_curve | F2/surface-curve | 等参曲线 (Isoparametric Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：U/V；等距；位置；多点（§3.11.14）。 / doc-explicit |  |
| PartStudio/offset_curve | F2/surface-curve | 偏移曲线 (Offset Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Geodesic/Euclidean；Gap fill；两种 Scope；Trim/Equal trim；Targets；近似（§3.11.15）。 / doc-explicit |  |
| PartStudio/projected_curve | F2/surface-curve | 投影曲线 (Projected Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：两草图；Curve to face + Normal/Direction；Target；近似（§3.11.16）。 / doc-explicit |  |
| PartStudio/routing_curve | F2/surface-curve | 布线曲线 (Routing Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：插值样条；折线；Bend radius；Target length（§3.11.17）。 / doc-explicit |  |
| PartStudio/trim_curve | F2/surface-curve | 修剪曲线 (Trim Curve) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Trim/Extend；Up to entity/Mate connector；Help point；Opposite direction（§3.11.18）。 / doc-explicit |  |
| PartStudio/sheet_metal_model | F3/sheet-metal-frame | 钣金模型 (Sheet Metal Model) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Convert/Extrude/Thicken；折弯边/接缝；Include bends；Keep input；厚度/半径/方向；Material/Relief（§3.12.1）。 / needs-review |  |
| PartStudio/sheet_metal_bend | F3/sheet-metal-frame | 钣金折弯 (Sheet Metal Bend) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：参考线/面；对齐六种；角度三种；自定义半径/K 因子（§3.12.2）。 / needs-review |  |
| PartStudio/sheet_metal_bend_relief | F3/sheet-metal-frame | 折弯释放 (Sheet Metal Bend Relief) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：类型/尺寸；释放槽生成（§3.12.3）。 / needs-review |  |
| PartStudio/sheet_metal_corner | F3/sheet-metal-frame | 钣金角 (Sheet Metal Corner) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：六种释放；Sized/Scaled；单角（§3.12.4）。 / doc-explicit |  |
| PartStudio/sheet_metal_corner_break | F3/sheet-metal-frame | 角断裂 (Sheet Metal Corner Break) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：单角/多角；尺寸；类型（§3.12.5）。 / doc-explicit |  |
| PartStudio/sheet_metal_flange | F3/sheet-metal-frame | 法兰 (Sheet Metal Flange) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：边/侧面；对齐；三种端条件；三种角度控制；Automatic miter；自定义半径；Partial；Second bound（§3.12.6）。 / doc-explicit |  |
| PartStudio/sheet_metal_form | F3/sheet-metal-frame | 成形 (Sheet Metal Form) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：当前文档/其它文档/库；定位/旋转（§3.12.7）。 / doc-explicit |  |
| PartStudio/sheet_metal_hem | F3/sheet-metal-frame | 折边 (Sheet Metal Hem) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：三种类型；Flattened；内半径/长度/滚角；Minimal gap；对齐/角类型（§3.12.8）。 / doc-explicit |  |
| PartStudio/sheet_metal_jog | F3/sheet-metal-frame | 错折 (Sheet Metal Jog) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：参考线/面；Offset；Angle；对齐/方向（§3.12.9）。 / doc-explicit |  |
| PartStudio/sheet_metal_joint | F3/sheet-metal-frame | 修改接缝 (Sheet Metal Modify Joint) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：接缝类型；Gap/Overlap（§3.12.10）。 / needs-review |  |
| PartStudio/sheet_metal_loft | F3/sheet-metal-frame | 钣金放样 (Sheet Metal Loft) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：多截面；厚度/半径（§3.12.11）。 / doc-explicit |  |
| PartStudio/sheet_metal_make_joint | F3/sheet-metal-frame | 创建接缝 (Sheet Metal Make Joint) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：单边/多边；接缝类型；Gap（§3.12.12）。 / doc-explicit |  |
| PartStudio/sheet_metal_tab | F3/sheet-metal-frame | 钣金标签 (Sheet Metal Tab) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：边；长度/宽度/角度（§3.12.13）。 / doc-explicit |  |
| PartStudio/sheet_metal_table | F3/sheet-metal-frame | 钣金表/展开图 (Sheet Metal Table and Flat View) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：Folded/Flat/Table；编辑半径/接缝类型（§3.12.14）。 / doc-explicit |  |
| PartStudio/finish_sheet_metal_model | F3/sheet-metal-frame | 结束钣金 (Finish Sheet Metal Model) | covered | C-C1 | N-C4 | B-C4 | C-C4 | — | 正常：结束当前钣金模型（§3.12.15）。 / doc-explicit |  |
| PartStudio/flex_pcb_model | F3/sheet-metal-frame | Flex PCB 模型 (Flex PCB Model) | excluded | C-C1 | — | B-C4 | C-C4 | — | 正常：转换/加厚；厚度/材料（§3.12.16）。 / doc-explicit | D13：排除本期；后续单独立项。 |
| PartStudio/finish_flex_pcb_model | F3/sheet-metal-frame | 结束 Flex PCB (Finish Flex PCB Model) | excluded | C-C1 | — | B-C4 | C-C4 | — | 正常：结束 Flex PCB（§3.12.17）。 / doc-explicit | D13：排除本期；后续单独立项。 |
| PartStudio/frame | F3/sheet-metal-frame | 框架 (Frame) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：自定义截面/标准库截面；路径；Merge tangent；Angle；四种角；Corner override；Limit frame ends（§3.12.18）。 / doc-explicit |  |
| PartStudio/frame_trim | F3/sheet-metal-frame | 框架修剪 (Frame Trim) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：Ordered groups；Face/Plane；Opposite；Trim to face boundaries（§3.12.19）。 / doc-explicit |  |
| PartStudio/gusset | F3/sheet-metal-frame | 角撑 (Gusset) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：三角/矩形；长度/厚度；居中/对齐；偏移（§3.12.20）。 / doc-explicit |  |
| PartStudio/end_cap | F3/sheet-metal-frame | 端盖 (End Cap) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：四种截面；厚度/偏移/反向；矩形角处理；Internal 偏移（§3.12.21）。 / doc-explicit |  |
| PartStudio/cut_list | F3/sheet-metal-frame | 切割清单 (Cut List) | covered | C-C1 | N-C2 | B-C4 | C-C4 | — | 正常：全选/逐选；复合零件；列覆盖；表编辑（§3.12.22）。 / doc-explicit |  |
| PartStudio/variable | X/metadata | 变量 (Variable) | covered | C-C1 | — | B-C5 | C-C4 | — | 正常：四种类型；带单位；描述；Measured（§3.13.1）。 / doc-explicit |  |
| PartStudio/query_variable | X/metadata | 查询变量 (Query Variable) | covered | C-C1 | N-C4 | B-C5 | C-C4 | — | 正常：Selection/Criteria/Convexity/UpstreamFeature；并/差/交；下游联动（§3.13.2）。 / doc-explicit |  |
| PartStudio/tag | X/metadata | 标签 (Tag) | covered | C-C1 | — | B-C1 | C-C4 | — | 正常：Frame 标签；Form 标签；PCB 孔标签；自定义属性列（§3.13.3）。 / doc-explicit | 元数据；B-C1/C-C4。 |
| PartStudio/variable_table | X/metadata | 变量表 (Variable Table) | covered | C-C1 | — | B-C5 | C-C4 | — | 正常：新建/编辑变量；类型/值/描述；插入 Variable Studio；CSV 导入（§3.13.4）。 / doc-explicit | 变量表 UI；B-C5/C-C4。 |
| FT-READ | TREE/feature-tree | FeatureTree/history tree 读取与状态（9 类/5 态、ports、typed rows） | covered | C-C1a | N-C1 | B-C1a | C-C2a | — | 行/端口/身份/状态只读 e2e / planned |  |
| FT-EDIT | TREE/feature-tree | 特征树编辑（reorder/rollback/suppress/rename/delete/copy-paste/group/folder/dependency repair） | covered | C-C1a | — | B-C1a | C-C2a | — | 每操作 undo/零写 e2e / planned |  |
| EDIT-FEATURE | EDIT/modeling-edit | 编辑特征/重定义/参数编辑/依赖修复 | covered | C-C1a | — | B-C8 | C-C6 | — | 编辑→重建→undo e2e / planned |  |
| EDIT-BODY | EDIT/modeling-edit | delete/copy/move body | covered | C-C1a | — | B-C8 | C-C6 | — | body 操作 e2e / planned |  |
| VIEW-STATE | EDIT/modeling-edit | hide/show/isolate/section | covered | — | — | B-C8 | C-C6 | — | 视图状态 e2e（不进设计事实源） / planned |  |
| SELECT-MEASURE | EDIT/modeling-edit | selection/query/measure（含质量属性） | covered | — | N-C4 | B-C8 | C-C6 | — | 选择/测量 e2e / planned |  |
| CONFIG-PS | CONFIG/configuration | Part Studio configurations/配置表/切换 | covered | C-C1 | — | B-C10 | C-C8 | — | 配置切换 e2e；不写几何 / planned |  |
| CONFIG-ASM | CONFIG/configuration | Assembly configurations | covered | C-C1 | — | B-C10 | C-C8 | — | 装配配置 e2e / planned |  |
| MATERIAL-APPEARANCE | RENDER/material | Material/Appearance（body/face 材质、外观库） | covered | C-C1 | — | B-C9 | C-C7 | — | 材质应用 e2e / planned | D12：iTwin WebGL。 |
| RENDER-ITWIN | RENDER/render | Render（iTwin WebGL 视口渲染/截图） | covered | — | — | — | C-C7 | — | 视口渲染/截图 e2e / planned | D12：不做离线/DanQing。 |
| INCONTEXT | CONTEXT/in-context | In-context/Derived/Composite | covered | C-C1 | — | B-C10 | C-C8 | — | 派生/复合/在上下文 e2e / planned |  |
| MBD-DIM | MBD/mbd-pmi | MBD 尺寸标注 | covered | C-C1 | — | B-C4 | C-C4 | — | 尺寸标注 e2e / planned |  |
| MBD-TOL | MBD/mbd-pmi | MBD 公差 | covered | C-C1 | — | B-C4 | C-C4 | — | 公差 e2e / planned |  |
| MBD-ANNOT | MBD/mbd-pmi | MBD 注释/符号 | covered | C-C1 | — | B-C4 | C-C4 | — | 注释/符号 e2e / planned |  |
| ASM-INSTANCE | ASM/assembly | 装配实例/occurrence/变换 | covered | C-C1 | — | B-C6 | C-C5 | — | 装配实例 e2e / planned | 详细 Assembly registry 见 C-002。 |
| ASM-MATE | ASM/assembly | Mate/relations（10 类 + coupling） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate/闭环 e2e / planned | SolverCore 3D。 |
| ASM-BOM | ASM/assembly | BOM | covered | C-C1 | — | B-C6 | C-C5 | — | BOM e2e / planned |  |
| ASM-INTERFERENCE | ASM/assembly | 干涉/间隙 | covered | — | N-C4 | B-C6 | C-C5 | — | 干涉/间隙 e2e / planned |  |
| DRAWING | OTHER/drawing | Drawing/工程图 | deferred | — | — | — | — | — | deferred | 暂缓（D2/D11 #7）。 |
| FEATURESCRIPT | OTHER/featurescript | FeatureScript 自定义特征 | excluded | — | — | — | — | — | excluded | 排除（D11 #6）。 |
| PDM-RELEASE | OTHER/pdm | PDM/Release | out-of-scope | — | — | — | — | — | out-of-scope | 不在本期（D2）。 |
