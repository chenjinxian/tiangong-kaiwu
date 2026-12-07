# ADR-MAP-10：op 级内核/求解器能力矩阵、高风险 Spike 与 TrueForm 阶梯（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting（非独立意见）；不是商业 Gate、不是实现授权。**
> 契约形态：**Contract draft**；验证状态：**status=not-run**。
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（WP-13、MAP-D9、MAP-I10、AG5）、
> ADR-MAP-01/02/03/05、ADR-G0-05、ADR-G2-06、`../parity/KERNEL-BOUNDARIES.md`。
> 影响面：GeometryOp SPI、OpRegistry、GeometryService kernel worker、专用 Slvs worker、
> BRep 序列化/标签、拓扑 remap、质量属性/网格化、TrueForm 演进与能力账本。
> 本文只写公开、脱敏的类别级事实；不含私有路径、密钥、native 构建证据或客户数据。

---

## 1. 背景、问题与决定

1. 当前生产几何内核是 **ACIS Modeler + Polyhedra**，TrueForm 仍为 M0，不是可用第二后端。
2. 已授权且已使用的类别包括 boolean/sweep/loft/blend/chamfer/hollow/offset-face/
   imprint/sew/taper/transform；“已使用”不等于全部专业变体已通过。
3. delete-face 的通式补洞当前是 **blocked-kernel**：没有共面分裂种子时不能可靠闭孔。
   thicken-sheet 与 STEP/healing/InterOp 是 **blocked-license**，不得接线。
4. silhouette/isocline 的精确切片能力属于内核已有但未暴露的类别，不得把“内核存在”
   写成“产品可用”。mass-oracle 的近似容差是已知精度边界，不能支撑 strict parity。
5. 21 个 feature evaluator 不能直接各自扩张为内核单体；55 个几何 op、F2 曲面/曲线、
   F3 钣金/框架必须由 op 级能力契约治理。几何成功率、拓扑身份、界面覆盖率是不同门。
6. **决定**：采用“op 级版本化能力矩阵 + 五族高风险先行 Spike + licensed-scope 局部修复
   + TrueForm 分阶段阶梯”。任何未证明变体默认 `unproven` 并 fail-closed；不得以近似
   几何、facets、静默降容差或旧 body 冒充成功。
7. 本 ADR 只批准契约与门禁口径，不批准新增产品 feature family、native 接线、发布或
   TrueForm cutover。执行仍须对应 AIRR、复用矩阵、测试与回滚计划。

## 2. 契约边界与评级语义

### 2.1 op 级能力契约

- `OpDefinition` 除输入/输出/版本外，必须声明 `kernelFamily`、`variant`、所需 capability、
  许可类别、支持状态、conformance 集、稳定失败码与 remap 策略；未知组合默认拒绝。
- 支持状态与风险分离：`supported | limited | unproven | blocked-kernel |
  blocked-license` 描述可用性；LOW/MEDIUM/HIGH 描述工程鲁棒性风险。
- FeatureDefinition 只产生 OpPlan；op 在 GS kernel worker 的 GeometryContext 内执行，
  每次求值一个 kernel session、每 op 一个 savepoint。业务层不得出现内核类型或句柄。
- 每次求值记录 `EvalEnvelope {kernelId, kernelVersion,
  kernelTolerance, kernelSeed,
  solverId, solverVersion, solverLengthTolerance, solverAngleTolerance, solverSeed,
  modelingToleranceDigest, paramsVersion, definitionVersion, config, revision}`。
  **kernel 与 solver 的容差/种子必须分开命名**（与 ADR-MAP-04 §2.6 一致）；
  `modelingToleranceDigest` 只是建模公差摘要，不得与求解/内核容差混用。
  同时进入 cache key、artifact manifest 与差异报告。缺少 envelope 的结果不得认证或复用。
- BRep artifact 带 `format/kernel/writer/minReader`；旧无标签数据仅按 legacy ACIS 读取，
  未知/混合/不支持标签 fail-closed。标签不是设计事实，也不是双写许可。

### 2.2 求解器边界

- 草图求解器与几何内核是 peer 子系统。几何 op 默认 `solver=none`，不得为求几何而
  隐式调用 2D sketch solver；需要已求解草图时只消费指定 revision 的有效 SketchOutput。
- Slvs 只能在**专用 Slvs worker**，不得并入 MS 或通用 GS worker；solver-neutral IR、
  版本/分离容差与种子、solvedHash 与失败诊断沿用 ADR-G2-06 和 ADR-MAP-05。
- ShengMo 仍是未来后端，未通过其独立门禁前不宣称可用。未来 3D assembly mate solver
  必须另立 solver-neutral 3D 契约，不能复用草图求解器或借 GeometryOp 偷渡。
- 因此本矩阵的 LOW 不表示整条 feature 已低风险：Query、拓扑身份、单位、求解、事务、
  body-set 与 UI 仍分别由 AT-01/15/16/17/18 等验收。

## 3. op→kernel 能力矩阵（当前内核，类别级）

> 覆盖 OP v0.6 的全部 55 op，并纳入 Part Studio F2/F3。mass properties 与 tessellation
> 是派生查询/投影能力，不伪称它们属于 55 个 op。F3 与 op 不是 1:1，按域组合归族。

| 内核族 | 覆盖 op / F2 / F3 | 核心几何操作与鲁棒性注意 | 当前风险与理由 |
|---|---|---|---|
| Prism / revolve / primitive | `opExtrude`, `opRevolve`, `opSphere` | 轮廓拉伸/旋转、端帽、起止 bound、对称/第二端；轴线接触、退化轮廓、up-to 未命中、侧映射须逐例验证 | **LOW**：核心实体构造已授权已用；LOW 不含全部端条件组合 |
| Sweep / loft | `opSweep`, `opLoft` | 路径扫掠、有序多截面放样、guide/spine、方向/扭转/缩放、端部导数；自交、路径切向突变、截面配对与周期闭合是主风险 | **MEDIUM**：已授权已用但深度受限；专业 guide/continuity 另证 |
| Boolean | `opBoolean` | solid/sheet union/subtract/intersect、工具消费/保留、makeSolid；共面/相切/空交、非流形与多 target 分组必须确定 | **LOW**：核心已授权已用；特殊接触仍须负例，不能豁免 |
| Enclose / trim / sew | `opEnclose`；F2 Mutual Trim | 面求交、延伸裁剪、sew、封闭区域转实体；缝隙、重叠、保留侧和封闭性必须精确判定 | **MEDIUM**：imprint/sew 已授权已用，但组合封闭鲁棒性未普遍证明 |
| Blend / fillet | `opFillet`, `opFullRoundFillet`, `opModifyFillet`, `opFaceBlend` | 等半径、Conic/Curvature、partial、variable、edge overflow/keepEdges、smooth corners、full-round、face blend/hold lines/limits/caps；溢出改邻边与删除/重倒圆最危险 | **HIGH**：基础 blend 已用不代表高级变体；多边全圆链等有已知边界 |
| Chamfer | `opChamfer` | 等距/双距/距角、方向覆盖、切向传播；短边、多边形角点与传播闭环须验证 | **MEDIUM**：已授权已用；变体与复杂角点需 conformance |
| Shell / thicken | `opShell`, `opThicken`；F3 thicken 模式 | shell/hollow 做等壁厚与开口；thicken 需双侧偏移、侧壁、闭合并保持工具生命周期；小半径和自交是主风险 | **MEDIUM（shell）**：hollow 已用；**BLOCKED-LICENSE（thicken-sheet）**：直接路径禁止，只能证明 licensed 改道或关闭 |
| Draft / body draft | `opDraft`, `opBodyDraft` | neutral/reference taper、parting-line 单/双侧、body draft 加料、isocline 分割、match/concave repair/reFillet；分割侧与面的归属必须稳定 | **MEDIUM（基础 taper）/ HIGH（分模线与整体）**：taper 已用，高级组合未证 |
| Hole | `opHole` | 孔工具构造与 boolean，simple/counterbore/countersink、blind/up-to/through、tip 与位置身份；逐孔失败不得被整批成功掩盖 | **LOW（几何核心）**：主要由已用 prism/boolean 组成；标准件/thread 数据与全部终止组合另验 |
| Move / offset face | `opMoveFace`, `opOffsetFace`；F2 Offset Surface | 子实体变换、面/体/曲面偏移、邻面延伸求交与 reFillet；偏移消失、自交、间隙和侧壁连接是主风险 | **MEDIUM（move）/ HIGH（offset）**：transform/OffsetFaces 已用；OffsetBody/更广变体未形成产品证明 |
| Delete / replace face | `opDeleteFace`, `opReplaceFace` | 删除面后延伸邻面补洞、平面 cap、leaveOpen；替换面几何/偏移/法向并恢复闭合；需局部修复而非通用 healing | **HIGH**：通式 delete-face 当前 **blocked-kernel**；replace-face 只允许逐案证明的 licensed 子集 |
| Split / imprint / intersect | `opSplitPart`, `opSplitEdges`, `opSplitFace`, `opIntersectFaces` | 面/边/体分割、投影、 imprint、延伸完成分割、双侧与工具保留；qCreatedBy/qSplitBy 和 split side 必须可追踪 | **MEDIUM**：split/imprint 已授权已用；复杂工具、延伸与多分支需证据 |
| Isocline / self-shadow / silhouette | `opCreateIsocline`, `opSplitByIsocline`, `opSplitBySelfShadow`；F2 Isocline | 按方向/角度求精确等倾线、steep/non-steep 分割、可见/不可见自阴影与轮廓分支；零/多分支、临界角与遮挡均须覆盖 | **HIGH**：精确 slice 在内核但未暴露；不得用 facet 剪影或采样折线冒充 |
| Boundary / fill / constrained surface | `opBoundarySurface`, `opFillSurface`, `opConstrainedSurface`；F2 Boundary/Fill/Constrained Surface | U/V 有序边界、G0/G1/G2 条件、fill guides、点/法向与容差约束曲面；连续性残差、近似偏差与边界兼容性必须量化 | **HIGH**：高级曲面构造与连续性未被基础 sweep/loft 证据覆盖 |
| Ruled / B-spline / offset surface | `opRuledSurface`, `opCreateBSplineSurface`；F2 Ruled/Offset Surface | 直纹/精确 B-spline 面、参数空间边界、曲面偏移；角点、UV 退化、闭环和偏移自交须显式处理 | **MEDIUM（构造）/ HIGH（offset）**：简单构造不能外推为连续性与偏移鲁棒性 |
| Curve create / composite | `opHelix`, `opPolyline`, `opFitSpline`, `opCreateBSplineCurve`, `opExtractWires`；F2 3D Fit Spline/Bridging/Composite/Routing Curve | 解析/插值/B-spline 曲线、链合并、桥接 G0–G3、弯折半径；参数化、次数、导数和链方向必须保真 | **MEDIUM；G2/G3=HIGH**：曲线类别已有基础，但高阶连续与复合编辑未证 |
| Curve edit / project / evaluate | `opCreateCurvesOnFace`, `opDropCurve`, `opSplineThroughEdges`, `opMoveCurveBoundary`；F2 Edit/Intersection/Isoparametric/Offset/Projected/Trim Curve | 等参/交线/投影/偏移、修剪延伸、升阶/近似/平面化/控制点编辑；多解选择、help point、近似误差和下游 remap 是主风险 | **MEDIUM；近似编辑与高阶连续=HIGH**：必须记录容差且禁止静默最近解 |
| Transform / pattern | `opTransform`, `opPattern`；F2 Curve Pattern | 刚体/非刚体变换、实例复制、路径阵列、属性和实例名；负缩放、实例碰撞、skip/reapply 与 consume/merge 要分开验收 | **LOW（内核变换）**：transform 已用；实例身份/属性/BOM 是另外的应用门 |
| Wrap / emboss | `opWrap` | 平面与圆柱/圆锥之间包覆/展开、trim/imprint 与方向锚定；周期缝、变形、相交与锚点分支须验证 | **HIGH**：专用候选能力未形成产品链；禁止用纹理或网格压印代替真实几何 |
| Mass properties | 派生质量/面积/体积/质心/惯性查询，不属于 55 op | 从有效 BRep 计算并记录材料/密度引用、线性/角度容差和精确/近似状态；渲染 mesh 不得作 strict 金标 | **LOW（查询类别）**：已知 mass-oracle 近似容差是精度边界，近似只能标 `approx` |
| Tessellation | Polyhedra facet/tile 投影，不属于 55 op；`opTessellatedLoft` 另归 F3 | 按 chord/angle tolerance 网格化并携带 output revision、sharp/tangent/silhouette 边分类；不得反推质量金标或精确曲线 | **LOW**：Polyhedra 在授权范围；显示质量与拓扑/测量认证分离 |
| Construction / context / lifecycle | `opDeleteBodies`, `opPlane`, `opPoint`, `opMateConnector`, `opCreateCompositePart`, `opModifyCompositePart`, `opFlipOrientation`, `opMergeContexts` | 构造几何、坐标系、composite、方向翻转、context merge/trackThroughMerge、consume/keep/delete；主要是身份与生命周期而非数值风险 | **LOW（内核）**：身份、引用和 part 语义仍须 AT-01/18/21，不能因 LOW 跳过 |
| Foreign import | `opImportForeign` | 外部格式翻译、导入 feature、重新生成持久 ID、re-import remap；mesh 不得伪装 BRep | **BLOCKED-LICENSE**：ACIS STEP/InterOp/import repair 未授权；其他翻译路线须独立 Legal/ADR |
| Healing / tolerance management | 横切 delete/replace/offset/import repair；无独立“通用 heal”授权 | 仅用经许可的局部 offset/extend/intersect/imprint/sew/cover 组合；容差变更进入 envelope 和新 output revision | **HIGH（局部修复）/ BLOCKED-LICENSE（通用 healing）**：逐案 conformance，其余 fail-closed |
| F3 sheet-metal base / loft | `opTessellatedLoft`；F3 Sheet Metal Model、Sheet Metal Loft、Flex PCB Model | 钣金转换/拉伸/加厚、厚度/折弯半径、钣金放样与 folded/flat 关系；tessellated loft 不得冒充精确 BRep parity | **HIGH**：域状态与厚度/折弯组合未证；任何 thicken-sheet 依赖为 **BLOCKED-LICENSE** |
| F3 bends / joints / forms | F3 Bend、Bend Relief、Corner、Corner Break、Flange、Form、Hem、Jog、Modify Joint、Make Joint、Tab | 折弯/接缝/释放/法兰/成形/折边/错折，组合 prism/sweep/loft/boolean/blend/split/offset；须维护 bend edge、rip、K-factor 与展开关联 | **HIGH**：不是若干普通 op 的简单相加，需独立域契约和代表性制造语料 |
| F3 frame / flat / cut-list lifecycle | F3 Table and Flat View、Finish Sheet Metal、Finish Flex PCB、Frame、Frame Trim、Gusset、End Cap、Cut List | frame profile sweep、角接/修剪、gusset/end-cap 实体构造、composite/cut list 与 folded/flat 投影；属性和 PartId 不得按段位置派生 | **HIGH（整族）**：基础 sweep/boolean 可 LOW/MEDIUM，但专业域完整性未证；元数据只读有效 revision |

## 4. 五类高风险 Spike：先证明或显式关闭

> 五族全部状态为 **not-run**。任一族未关闭前，不得宣称“professional 1A/1B complete”；
> 通过只覆盖登记的 kernel/version/分离容差与种子、fixture 与变体，不向未测组合外推。

### 4.1 S-K1：blend overflow / variable / full-round / face-blend

- **必须证明**：从简单等半径基线扩到 partial 的位置/实体/偏移双端边界、顶点与边上点
  variable + smooth transition、overflow + keepEdges、smooth corners、full-round 多 center
  face，以及 face-blend 的 attached/detached、trim、hold lines、limits/caps。
- 每案验证闭体/片体有效性、质量属性、连续性、期望邻边修改集、拓扑 id-map 与冷重开；
  失败必须回滚到 op savepoint，不能留下半个 blend 或消费错误邻边。
- **Fail-closed fallback**：按 variant 关闭 overflow/variable/partial/full-round/face-blend；
  仅保留已通过的基础等半径子集。不得退回 triangulated blend、单纯删除面或静默缩小半径。

### 4.2 S-K2：parting-line / body draft / isocline split

- **必须证明**：parting edges 的 one-sided/symmetric/two-sided、传播/reFillet、body draft 的
  parts/faces/edges、draft-on-self、只加料、match faces 与 concave/corner 选项。
- 等倾线零/单/多分支、临界角、steep/non-steep 方向、qCreatedBy/qSplitBy 与后续 draft
  引用必须精确；基础 neutral-plane taper 与高级模式分别出结论。
- **Fail-closed fallback**：关闭 parting-line/body-draft 及依赖自动 isocline 的变体，仅保留
  已证 neutral/reference taper；不得用法向偏移、近似角度或渲染 draft analysis 代替。

### 4.3 S-K3：delete / replace face 局部修复

- **必须证明**：可解析邻面延伸求交的删除、合法平面 capVoid、includeFillet、leaveOpen 的
  显式 solid→sheet 转换，以及 replace 的模板面/多邻面、offset、oppositeSense。
- 每案声明输入拓扑前提、修复图、容差、输出封闭性和引用 remap；覆盖无法闭孔、非共面、
  多解、短边/碎片面等负例。没有共面分裂种子的通式补洞必须继续复现并标记边界。
- **Fail-closed fallback**：通式 delete-face 维持 blocked-kernel；replace/delete 仅开放逐案
  白名单，其他返回稳定 unsupported/repair-required 错误。不得调用 blocked-license healing，
  不得以开放体冒充 solid 成功。

### 4.4 S-K4：offset 鲁棒性与 thicken 改道

- **必须证明**：正/负/零偏移、OffsetFaces/OffsetBody/Offset Surface、大距离、小半径、
  相切不连续、自交/消失面、邻面延伸与缝合；输出必须满足预期侧、距离和实体有效性。
- thicken 改道只能组合 licensed-scope 的 offset + ruled/loft side walls + intersect/imprint/
  sew/boolean/cover；对代表性平面、圆柱、自由曲面逐案证明与目标厚度/方向/keepTools 等价。
- **Fail-closed fallback**：按曲面类型与偏移变体关闭；改道不等价则 thicken 整体关闭。
  永远不接 ThickenSheet/InterOp，不用 mesh thickening、双边复制或未闭合面集冒充实体。

### 4.5 S-K5：surface continuity + self-shadow / isocline curves

- **必须证明**：Boundary 的有序 U/V 与 G0/G1/G2 条件、Fill 的 G0/G1/G2 + precise/sampled
  guides、Constrained Surface 的点/法向/tolerance 和偏差报告；连续性以几何残差与容差验收。
- 自阴影须覆盖遮挡、edge-on、零/多 shadow 分支；等倾线须覆盖解析/自由曲面、临界角、
  多分支及 split/不 split。精确 silhouette/isocline slice 若暴露，必须走同一 op/ID 契约。
- **Fail-closed fallback**：按 continuity 等级关闭 G1/G2/G3 或整个构造器，最多保留已证 G0；
  self-shadow/isocline 不可精确求值即标 unsupported，并联动关闭 body draft 等依赖变体。
  不得以 facet 邻接、屏幕采样或逼近折线宣称精确连续性/曲线。

## 5. Healing 缺口与许可安全修复策略

1. delete/replace/offset-face 与 import repair 都需要“修复”语义，但需求名称不构成使用
   blocked-license healing 的理由。**任何 ACIS healing/STEP/InterOp 接线都禁止。**
2. 采用 **licensed-scope local repair**：以 offset/extend/intersect/imprint/sew/cover 构造
   显式、有界的修复图。每个原语仍须逐项许可审计与暴露检查；“候选可用”不等于已接线。
3. 每个 repair recipe 固定输入前提、操作序列、容差、期望输出 kind、闭体/方向检查、
   topology/provenance remap 和回滚；不得运行自由搜索的“自动修复一切”。
4. conformance 至少包含：正常闭孔/替换、共面与相切、短边/碎片、多解、非闭边界、失败零写、
   冷重开和 undo。import 只能消费经独立合法翻译路线获得的 artifact，导入修复不绕过身份。
5. 容差不得为求成功而静默放大；任何 trial tolerance 都是显式求值输入并进入 envelope、
   artifact 和差异报告。近似 repair 必须标 `approx` 且不得支撑 `full` 或 strict 示例。
6. 未列入白名单或无法证明的情况一律 fail-closed；需要通用 healing 的需求保持
   blocked-license，等待独立 Legal/采购/ADR 决定，而不是工程绕行。

## 6. TrueForm M0→usable 里程碑阶梯

> “usable” 只能按 op family + variant + envelope 判定，不是一次性内核标签。进入正式 M1
> 前仍须同时满足 ADR-G0-05：SAB 策略、合同/manifest 绿基线、双后端语料、迁移/回滚、
> provenance、许可/法务、性能容量和 ARB 签字；当前不得宣称 M1 已启动。

| 阶梯 | 必交付物与退出门 | 失败/回退 |
|---|---|---|
| TF0 Contract-first（当前 M0） | 冻结 op capability/serialization SPI、EvalEnvelope、BRep tags、错误/近似状态、conformance corpus；ACIS version-pin 基线；完成 M1 准入裁决 | 不接产品写路径；契约变化版本化，未知高版本拒绝 |
| TF1 Core solids differential | TrueForm 成为**可用且命名的第二后端**后，对 prism/revolve/boolean/hole/transform 做同 fixture 几何、拓扑、质量、facet/tile、FeatureOp/真栈差异 | 第二后端不可用则本项 Not Runnable；ACIS 单后端 pin + unsupported fail-closed，不伪造 dual PASS |
| TF2 Robustness families | sweep/loft/blend/chamfer/shell/draft/split/curve，再执行 S-K1..S-K5；记录每个变体差异和显式排除 | 未过变体不进支持矩阵；TrueForm 不反向阻塞当前 ACIS 基线 |
| TF3 Topology naming hooks | kernel 只提供命名后端/证据；平台命名服务拥有 TopologyRef/RegionRef/OutputRef，覆盖 split/merge/boolean/reorder/copy/undo/cold-open | remap 0/1/>1 不精确即 fail-closed；裸 kernel FaceId 永不成为持久身份 |
| TF4 Serialization adjudication | 明确 SAB 读取、转换或 params 重求值路线；旧无标签=legacy ACIS，未知 tag 拒绝；dry-run/verify/rollback 与旧库 fixture 完整 | 禁止 SAB+TrueForm 双写；回滚后端不能读取的新写入在写入前拒绝 |
| TF5 Mass / tessellation / tolerance parity | 质量属性与 facet/tile 同 fixture 对照，定义绝对/相对/角度/弦高容差、近似分类和材料密度来源；容差进入 envelope | 超差或不可比较即差异项，不放宽 oracle 凑绿；approx 不进 strict/full |
| TF6 Performance budgets | 冷开、重建、op p50/p95、内存、worker 启动/IPC、artifact bytes 与 changeset bytes；200/1000 feature 与 1k/5k sketch 规模 | 阈值/机器/fixture/seed 未获 Owner 书面批准则 AT-12 Not Runnable/No Pass；不得“功能先通性能后补” |
| TF7 Shadow→cutover | 仅在第二后端可用后做只读 replay/shadow：同输入双求值、零用户写、差异归因；再按 family 灰度 cutover，保留 ACIS 回滚与旧版本可读 | 任一身份、质量、序列化、性能或 Legal 门失败即停止灰度；禁止 big-bang 与双事实源 |

- 每次差异运行都保存 `kernelId/version/kernelTolerance/kernelSeed`；若 op 调用 solver，
  还须保存 `solverId/version/solverLengthTolerance/solverAngleTolerance/solverSeed`
  与输入 solvedHash，禁止只写“当前内核”。
- **双后端差异只在命名的第二后端实际可用时要求。** 当前 TrueForm M0 不满足该条件，
  AG5 的合法退出形态是 ACIS 单后端 version-pin/remap + 未支持 capability fail-closed。

## 7. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| Feature evaluator 直接扩展内核调用 | 拒绝 | 形成 21 个几何单体，能力/版本/失败/remap 无法统一 |
| **Op 级能力矩阵 + 五族 Spike + licensed 局部修复 + TrueForm 阶梯** | **采用** | 与 MAP-D9/I10、GS 进程边界一致；允许单后端诚实退出并保留替换接缝 |
| 接 blocked-license healing/thicken/STEP，或用近似几何补齐 | 拒绝 | 违反许可与 P0-09/10；制造假成功和不可审计精度 |
| 立即 TrueForm big-bang / SAB 双写 | 拒绝 | M0 无可用性证据；双写制造双事实源且无法可靠回滚 |
| 永久只保留无版本能力的 ACIS 调用 | 拒绝为目标、保留为当前受控基线 | 无法诊断升级差异，也无法规划未来第二后端 |

## 8. 后果

### 正面

- 每个 op/variant 的许可、风险、证据与失败语义可查询，专业完成声明有硬前置。
- 高风险几何在 worker/op 边界内验证，崩溃/失败可隔离，旧健康投影不被冒充为新结果。
- healing 缺口转化为可审计的局部修复白名单；ACIS 升级与 TrueForm 演进共享同一 envelope。
- 没有第二后端时也能诚实完成单后端 replaceability，而不制造虚假 dual-backend 证据。

### 代价与风险

- 55 op + F2/F3 的逐变体 corpus、连续性/拓扑 oracle 与性能基准成本显著，不能靠 smoke 代替。
- licensed 局部修复只能覆盖有界子集，产品会出现明确 unsupported；不得以覆盖率压力放行。
- op LOW 可能被误读为 feature 完整，必须在账本中分开 kernel、identity、contract、UX、scale。
- shadow 双求值增加计算与存储开销，必须只读、限时、按族灰度，并受 AT-12 预算约束。

## 9. 迁移与回滚

1. 先以 additive OpRegistry/capability metadata 落地契约，默认全部未证变体 fail-closed；
   不改变既有 params 事实源，不新增 feature family，不开放产品开关。
2. ACIS 保持唯一生产后端与 SAB 持久化；kernel 升级生成新 envelope/cache namespace，
   旧 artifact 仍按原 writer/reader 读取，重建是显式 regenerate/revalidate/remap。
3. 五族 Spike 逐案登记；未过项在 UI/Agent/op plan 入口同样拒绝，不能只隐藏按钮。
4. repair recipe 逐案版本化；撤回 recipe 只阻止新求值，不删除历史 artifact/changeset，
   旧引用不能解析时标 fault 并阻断下游。
5. TrueForm 仅按 TF0→TF7 推进；shadow 零写，cutover 按 family 灰度。回滚切回 ACIS
   version-pin，禁止删除标签、重写历史或双写；不可回读的新后端写入在写入前拒绝。
6. Slvs/ShengMo 的后端迁移独立走 solver-neutral conformance 与许可门，不与 kernel cutover
   捆绑；任一后端变化都使相关 cache 失效，不能复用旧解/旧几何冒充 current。

## 10. 验收与证据状态

### AT-10 Topology/kernel

- 55 op、F2、F3 每行均归属 capability family/variant；支持、限制、blocked-kernel、
  blocked-license、unproven 与稳定失败码一致，未知能力默认拒绝。
- S-K1..S-K5 均有可复核报告或显式 fail-closed；五族未关闭前无 professional 1A/1B complete。
- face/edge/vertex 在 split/merge/boolean/reorder/copy/undo/cold-open 下满足 0/1/>1；
  kernel id 不直接成为平台身份，歧义/丢失/不支持均 fail-closed。
- ACIS legacy 默认可读，unknown/mixed tag 拒绝；BRep writer/minReader、envelope、
  topology id-map 与 artifact provenance 完整。
- 质量属性声明 exact/approx 与容差；facet/tile 携带网格参数和边分类，不以近似 mass、
  facet 剪影或 bbox-only 对照支撑 strict/full。
- 有可用命名第二后端时提交同 fixture 双后端显式差异；否则记录 dual=Not Runnable，
  以 ACIS 单后端 version-pin/remap + unsupported fail-closed 验收。
- kernel crash 只终止对应 GS worker，op fault、last-healthy 阻断消费；Slvs 仍在专用 worker。

### AT-12 Scale / budgets

- Owner 先书面批准阈值、机器、fixture、seed；未批准前本项只能记 **Not Runnable/No Pass**。
- 覆盖 200/1000 features、1k/5k sketch、冷开/重建/undo/cache 的 p50/p95、内存与事件循环
  不阻塞；每份报告携带 kernel/solver 版本与分离容差/种子。
- 记录 GS IPC/worker 启动、shadow 额外开销、artifact bytes 与 **bytes-per-changeset**；
  超预算按 family 停止放量，不以删 fixture 或降低网格/测量精度凑通过。

### 当前证据登记

| 项 | 状态 |
|---|---|
| 能力矩阵契约 | Contract draft；本文覆盖归类，未形成实现证据 |
| S-K1..S-K5 | **not-run**；无 PASS/FAIL 实测结论 |
| licensed local repair recipes | **not-run**；通用 healing 保持 blocked-license |
| TrueForm | M0；M1 准入未关闭，非可用第二后端 |
| Dual-backend differential | Not Runnable；不得记 PASS |
| AT-10 / AT-12 | **not-run**；AT-12 预算尚需 Owner 书面批准 |

## 11. 不宣称

- 不宣称任何新 op、F2/F3 family、repair recipe、native adapter 或 GS worker 已实现/已接线。
- 不宣称五族高风险已证明，不宣称 professional 1A/1B、full/PS parity 或 Onshape 全量完成。
- 不宣称 delete-face 通式已修复，不宣称 thicken/healing/STEP/InterOp 已获授权或可用。
- 不宣称 silhouette/isocline 已产品暴露，不宣称近似 mass/tessellation 满足 strict oracle。
- 不宣称 TrueForm 已接入、M1 已启动、可切换或可生产；不宣称当前存在双后端一致性证据。
- 不宣称 ShengMo 可用、Slvs 可入 MS/GS、GPL/on-prem 合规或任何 Legal 独立结论。
- 不改变 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；不构成发布/HA/
  多用户/商业部署承诺，也不把本文当作 native 构建证据。

## 12. 签字块

| 角色 | 姓名/状态 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（契约与门禁口径；非实现授权）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Kernel/GS owner | 待指定 | — | 未签；执行前须复核 Spike/AT-10 |
| Solver owner | 待指定 | — | 未签；不改变 ADR-G2-06 边界 |
| Legal/Release | 待独立结论 | — | 未签；blocked-license 与分发约束不变 |
| Evidence/Performance reviewer | 待指定 | — | 未签；当前 status=not-run |
