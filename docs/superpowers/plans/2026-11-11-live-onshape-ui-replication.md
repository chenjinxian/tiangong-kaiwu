# Onshape 实时 UI 副本复刻计划（2026-11-11 策略切换）

> **⛔ 已被取代（2026-11-19）**：live 副本采集仍作为
> [`2026-11-19-onshape-full-parity.md`](./2026-11-19-onshape-full-parity.md)
> 的证据采集手段保留；本计划不再作为独立主线。

**状态**：已立项，替代“API 全量采集后再建”的主线；2026-11-11 起执行。

## 1. 背景与裁决

Onshape features API 的 429 窗口已到约 21 小时，且现有 317 个带 features 的
Part Studio 中仍有大量缺口；6244 条 PROJECTED 约束的 `external0` 查询
`queryString` 全为空，只有 deterministicIds，converter 无法从离线数据恢复。
按原路线补齐全部 1685 个 PS 可能要以月/年计。

用户 2026-11-11 裁决：

> 直接打开 Onshape 并创建副本进入编辑模式，分析每个 Part 的特征树、草图和
> 约束，在 luban-cad 中创建对应 Part；UI 可显示的体/面几何属性一并记录。
> 先做出来验证全套技术方案和 BRepCore，无法与 Onshape 完全一致没关系，
> 后续再慢慢对比验证。

因此本计划的目标改为**广度优先的可复刻示例实现**，严格对拍降级为后续验证，
不把 approximate 结果冒充 strict。

## 2. 口径

### 纳入

- 公开、可创建副本的 Onshape 文档中的 Part Studio。
- 原生草图 + 标准特征；一个 Part Studio 的多 body 全部保留。
- 每个复刻结果有：特征树类型/顺序、草图来源、逐 body 数、近似体积/包围盒、
  截图、实现状态和缺口登记。
- 允许近似：草图/约束/尺寸无法从 UI 精确读取时，用可复现的近似并明确标记；
  不得静默丢特征或把近似标成 strict。

### 排除

- 修改公开原文档；只在副本中操作。
- 用 STEP/Parasolid 导入代替特征树复刻（P0-01/P0-09 边界）。
- 私有/无权限文档；装配/工程图本身（只复刻其中独立 Part Studio）。
- API 批量抓取作为主路径；API 仅保留为可选补充，不绕过限流。

### 状态

- `exact`：特征树/草图/几何均由 UI 证据还原，体积/体数在约定容差内。
- `approx`：特征树按 UI 还原，草图/尺寸/选择器有明确近似或缺失，几何可运行。
- `blocked-*`：缺少产品特征/内核能力/UI 证据；必须登记，不伪造。

`/examples` 公共目录仍只收 strict；`approx` 先进入私有 live registry，
通过严格对比后再升级公共目录。

## 3. 流水线

### L0 会话与副本（人工登录一次）

- 使用 `<CHROME_PROFILE_DIR>/onshape-capture` CDP Chrome（9222）；账号密码不由
  仓库/脚本保存，登录由用户在该窗口完成。
- 每个公开文档只创建**一个**可编辑副本，记录 `docId → copyDocId/copyUrl/
  copiedAt/owner` 到私有 `staging/live-copies.json`（幂等；已存在则复用）。
- 副本统一放在专用文件夹（例如 `LubanCAD live examples`），不污染原文档。
  首个副本 `LubanLivePostman` 暂放在“由我所有”根（复制对话框需先点选
  “由我所有”行才能启用确认）；后续批次先建专用文件夹并复用映射。
- UI 操作限速：单标签串行、无并发复制；遇 429/弹窗按页面实际提示停批。

### L1 特征树与对话框采集

对副本的每个 Part Studio：

1. 打开 Part Studio，等待特征树稳定；采集特征行（名称/类型图标/顺序/
   suppressed/错误标记）。
2. 逐个特征打开编辑对话框，采集 `.os-parameter-list-item` 的
   `parameterId/label/value/selection`、tab、截图；Escape 取消，不写副本。
3. 采集草图入口截图；尽量展开“显示约束”，记录约束图标/尺寸标注；如有
   “导出 DXF/草图”入口则使用 UI 导出，作为草图几何的精确来源。
4. 采集最终体/面属性：Measure/Properties 的逐 body 体积、包围盒、面数、
   面积、质心；截图。
5. 产物写入私有 `live/<docId>/<elementId>/`：`tree.json`、`dialogs.json`、
   `sketch-*.png/dxf`、`body-properties.json`、`screenshots/`。

### L2 归一化

新增私有 `tools/live/normalize-live-spec.mjs`，把 L1 产物转成
`live-spec.json`（schema 复用 ParityScenario 的 feature 形状，新增
`provenance.mode: "live-ui"`、`feature.status`、`approxReasons`）。
草图几何优先来自 DXF/UI 实体；缺失坐标时按截图/尺寸近似并登记。

### L3 luban-cad 建 Part

新增公共 `apps/web/e2e/examples/live/`：

- `build-live-spec.ts`：读 live-spec，经现有 FeatureOp/RPC 建 iModel +
  Part Studio；草图用 `insertSketch`，特征用 `insertFeature`；每个步骤记录
  实际 featureId/status。
- 不支持的特征/选择器 → 停止该 Part，登记 `blocked-capability`，不丢步骤。
- 允许“近似几何”步骤，但必须写入 `approxReasons`，且不得用 strict 断言。

### L4 验证与目录

- 硬门：树类型/顺序、status=0、body 数；软门：逐体体积/包围盒偏差、面数。
- 每例输出截图、tree/body 证据、spec hash、验证时间。
- 私有 live registry 记录 `exact/approx/blocked`；公共 `/examples` 只升级
  通过严格对拍的例子。
- 不修改既有 22 个 strict 示例的断言。

## 4. 批次顺序

1. **L-first（先做 5 个）**：≤5 特征、1 body、无 import/sheet metal/
   custom FeatureScript。优先从现有 index 的 `geometry-ready` 和简单
   `blocked-converter` 中选，例如 Postman / Brain Screen、Intro to CAD
   Extrude Remove、O-Ring 类小件。
2. **L-core**：现有 22 个 strict 示例之外的简单原生 PS，按特征数/体数升序。
3. **L-gap**：按缺失特征频次推进 draft/rib/deleteBodies/moveFace/splitPart/
   PROJECTED 等；每补一个能力，重跑受影响批次。
4. **L-wide**：多 PS 文档、多 body、较大特征树；先做打开/复制/截图性能基线。
5. **L-strict**：对已实现的 approx 例逐批做严格对拍，升级公共目录。

## 5. 首个纵向切片（立即执行）

目标：**Postman / Brain Screen**（Sketch 1 → Extrude 1 → Decal 1，1 body，
目标约 2686.59 mm³；公开文档 `30416b6b359a60a141297ad9`，PS
`33a4bc9ff219a1b984926eb4`）。

步骤：

1. 在 CDP Chrome 登录 Onshape（人工），复制该文档到 live 文件夹。
2. 采集特征树、Extrude 1 对话框、草图截图/DXF、最终 body 属性。
3. 归一化 live-spec；在 luban-cad 建 Part Studio；
   `decal` 作为非几何跳过并登记。
4. 验证：树 `sketch/extrude/(decal skipped)`、1 body、体积/包围盒近似；
   截图 + 证据入私有 live registry。
5. 记录 UI 选择器/复制流程中遇到的问题，固化 `tools/live/*`。

### 首切片执行记录（2026-11-11）

- 已通过 CDP Chrome 打开公开 Postman 文档并点击“创建副本以编辑”，创建
  `LubanLivePostman`（copy doc `07814477…`，workspace `3e7d2f8b…`）；
  Brain Screen 副本 element `413fd0fa…`。复制流程：点击按钮 → 填文档名 →
  **必须点击目标文件夹行“由我所有”**（否则确认按钮保持 disabled）→ 确认。
- UI 证据：特征树 `Sketch 1 → Extrude 1 → Decal 1`；Extrude 1 为实体/新建/
  给定深度 0.02 in；质量属性体积 0.164 in³、曲面面积 16.891 in²；选中面
  面积 8.328 in²；brain.png 471×268。草图平面是 Context 1 面，草图无可见
  尺寸标注，矩形按面面积 + 贴图比例推得 97.155×55.296 mm。
- luban-cad：新增公共 `e2e/examples/live/{live-spec,run-live}.ts` 与
  `live-registry.spec.ts`；私有 `live-specs/postman-brain-screen.json`。
  建 Sketch 1（XY 近似平面）+ 0.5 mm 新建拉伸，Decal 记为 skipped；
  真栈 **2686.141 vs 2686.592 mm³（0.017%）**，1 body、树/status 0、
  push+冷重开一致。
- 结论：live UI → 私有 spec → luban-cad 的通路已闭环；下一步按 L-first
  扩展到更多 ≤5 特征/1 body 的公开 PS，并把 2-feature Pin/Bushing 类
  作为批次 2。

### 批次 2（2026-11-11，corpus-assisted live specs）

新增 5 个 2-feature 原生 PS，使用已采集 features（converter complete）生成
live-spec，不新增 API 采集：

| 示例 | 特征 | 结果 |
|---|---|---|
| Exercise: Branching / Pin | Sketch Ø44.45 → 139.7 symmetric NEW | 216,783.995 vs 216,785.294（0.001%） |
| Exercise: Engine / Pin | 同上 | 216,783.995（0.001%） |
| Tutorial 1 / Bushing | R5 → 41.5036 symmetric NEW | 3,259.620 vs 3,259.685（0.002%） |
| CAD for Robotics / Parts | 同心圆 → 2.54 NEW | 树/体数/冷重开通过；region 0 近似，待 UI mass |
| COAP Question 2 / Press-Fit Cap | 24×24 → 25 NEW | 树/体数/冷重开通过；待 UI mass |

`live-registry.spec.ts` 共 6 个 spec；逐例独立 iModel。symmetry 语义：
Onshape `symmetric=true` 时忽略 `oppositeDirection`（产品 direction 与
symmetric 互斥）。

### 批次 3（2026-11-11，revolve）

- Tutorial 1 / O-Ring：line+circle 轮廓绕构造轴全周旋转，**454.910 vs
  454.927 mm³（0.004%）**，1 body、冷重开一致。
- Worm Gear Shaft / Shaft：多段轮廓全周旋转；草图含产品 normalizer 不支持的
  line+line coincident，spec 设 `skipConstraints: true` 保留已解坐标（approx）；
  树/体数/冷重开通过，待 UI mass。
- live runner 增加 `revolve` 步骤与 spec 级 `skipConstraints`；现共 8 个
  live spec。下一步：hole/chamfer/mirror 支持与 geometry-ready 批次。

### 批次 4（2026-11-11，Suspension / Frame，live UI 副本 + hole）

- 通过 UI 创建 Suspension 公开文档的可编辑副本 `LubanLiveSuspension`
  （doc `1f38a35f…`，workspace `1fa8e3a…`）；Frame element `d7700526…`。
- UI 证据：特征树 `Origin/Top/Front/Right/Sketch 1/Extrude 2/Hole 1/Sketch 2`、
  1 body；mass 面板体积 **1,422,701.03235 mm³**、曲面面积
  148,707.62744 mm²；Hole 1 对话框 8 个 mateConnector、ISO M5 间隙孔
  Ø5.5、完全贯穿；截图 `live/suspension/frame/`。
- 从 features.json 解码 Sketch 1：25 条直线构成单一闭合轮廓（局部坐标
  −195…275 × −95…100 mm）；Extrude 2 NEW symmetric 30 mm；Hole 1 的 8 个
  mateConnector 按查询解出 5 个唯一位置（3 个重复：两条横边中点、一条竖边
  中点、两个 CAP_VERTEX）→ 草图点。
- live runner 新增 `hole` 步骤（`pointEntityIds` + `diameterMm` +
  `endBound`），私有 `live-specs/suspension-frame.json`；真栈构建
  **1,435,929.669 vs 1,422,701.032（+0.930%）**，树 4 特征全 status=0、
  1 body、push+冷重开一致。
- **近似边界（显式）**：孔轴未还原 mateConnector 法向——Onshape 的侧
  面孔实际沿草图边法向横穿，本切片按草图和拉伸法向打孔且点位在轮廓边界，
  只切出部分圆柱；因此体积恰在 1% 内但孔形/孔向不等于 Onshape。约束未采集。
  后续若需侧向孔，应新增“辅助平面草图 + 挤出切除”步骤或孔轴扩展。

### 批次 5（2026-11-11，featureMirror：DRILL HOTD / ENG_BEARING）

- live runner 新增 `featureMirror` 步骤（`sourceFeatureName` 运行时解析、
  任意世界平面 `planeLine`）；特征名→featureId 映射覆盖全部步骤。
- 私有 `live-specs/eng-bearing.json`（corpus-assisted，已采集 features +
  per-part 质量）：同心圆 Ø27.5/Ø12、NEW symmetric 8 mm；顶盖环槽
  Ø25/Ø15 REMOVE 2 mm（z=4 近似平面、backward）；Mirror 1 = 对 Extrude 2
  做 FEATURE mirror（Top 平面，operation NEW → 镜像切除）。
- 真栈 **2590.224 vs 2590.243 mm³（0.001%）**，5 特征树全 status=0、
  1 body、push+冷重开一致；解析校验
  π(13.75²−6²)·8 − 2·π(12.5²−7.5²)·2 = 2589.86 mm³。
- 近似：Sketch 2 平面固定 z=4（Onshape 为端盖面引用）；约束未采集。
  live spec 总数 **10**。

### 批次 6（2026-11-11，CAD Drawings Unit 4 / Ex. 3，UI-only 多体）

- 来源：公开只读文档 `CAD Drawings - Unit 4 - Dimensioning`（`07dbf06d…`，
  Ex. 3 element `277b4512…`），无 features 采集数据；从只读 UI 读取特征树
  `Sketch 1 → Extrude 1 → Sketch 2 → Extrude 2`、Extrude 深度 **0.5 in /
  0.375 in**、4 个零件 `Plate 1/Plate 2/Disc 1/Disc 2`、聚合质量体积
  **254,433.368 mm³**（无逐 part 数据）；截图见私有
  `live/dim-unit4/`，单位=英寸（Onshape 文档单位）。
- 只读文档不能保留副本（Free 订阅仅公开数据可编辑；复制对话框的
  “创建公开文档”未完成），因此按 UI 可见尺寸近似草图：
  两块 8×1 in 板（15/8 个 Ø0.5 孔）、Ø4.75/Ø3.5 in 圆盘（12/6 个 Ø0.25
  螺栓孔），厚度精确。
- **能力缺口（产品）**：一个 NEW extrude 选两个不相交面域 → 产出**一个**
  body（两个 lump），Onshape 产出两个 part（实测两特征→2 body，
  94,763.219 + 217,790.608 mm³）。本 spec 用“每个 part 独立草图 + 拉伸”
  绕过（树 8 特征 vs Onshape 4），不改产品语义。
- 真栈 **256,683.401 vs 254,433.368 mm³（+0.884%）**、4 body、8 特征
  全 status=0、push+冷重开一致；live spec 总数 **11**。

### 批次 7（2026-11-11，CAD Drawings Unit 4 / Ex. 1，featurePattern）

- live runner 新增 `featurePattern` 步骤（源特征名、linear/circular、
  count/spacing/angle、任意世界轴、第二方向）。
- Ex. 1 从只读 UI：树 `Sketch 1 → Extrude 1（NEW 0.5 in）→ Extrude 2
  （完全贯穿去材）→ Linear pattern 1（5×1.25 in + 5×0.875 in 两方向）`，
  1 part `Plate`；聚合体积 **531,718.538 mm³**。
- 按 UI 近似 10×7 in 板 + 一个 Ø0.5 种子孔；Onshape 第 3 步用产品 hole
  建模（树类型 hole vs extrude，显式登记），Linear pattern 1 = 5×5 孔网格。
- 真栈 **533,328.178 vs 531,718.538 mm³（+0.303%）**、1 body、4 特征
  status=0、push+冷重开一致；live spec 总数 **12**。
- Ex. 2/Ex. 4 需要 fillet/chamfer 边选择；live runner 尚无几何边选择器，
  列入下一能力切片（dev-only `readEdgeHandles` 可复用）。

### 批次 8（2026-11-11，CAD Drawings Unit 4 / Ex. 2，approx 跳过圆角倒角）

- UI：树 `Sketch 1 → Extrude 1（NEW 0.75 in）→ Fillet 1（4 边 R0.5 in）→
  Sketch 2 → Extrude 2（NEW 0.5 in，全部合并）→ Chamfer 1（4 边 0.2 in）`，
  1 part `Plate`；聚合体积 **1,187,939.713 mm³**；草图长边 12 in、孔/槽/
  凸台位置按截图近似。
- 构建：12×8 in 板 + 两个 Ø1 in 孔 + 4×1 in 槽（矩形近似）+ 4×3 in 凸台
  （圆角省略）+ add 合并；Fillet 1 / Chamfer 1 以 `skipped` 登记（无几何
  边选择器）。真栈 **1,209,724.448 vs 1,187,939.713（+1.834%）**、1 body、
  4 特征树（2 sketch + 2 extrude）status=0、push+冷重开；live spec 总数 **13**。
- Ex. 4 登记 blocked-capability：1 in 厚板 + 0.75 in 倒角 + 1 in 圆角决定
  主体形状，跳过会使体积/形状失真；其沉头孔/螺纹孔参数已从 UI 记录，待
  边选择器后实现。

### 批次 9（2026-11-11，live fillet/chamfer 几何边选择）

- 新增 `live/edge-select.ts`：dev-only `readEdgeHandles` 枚举 body 边曲线
  （mm 世界系），按 `curveKind` / `direction`（线方向，正负均可）/
  `midpoint` / `lengthMm` + 容差唯一匹配，再走既有 `resolveEdgeRef` RPC
  换持久边引用；零命中/多命中/跨 body 一律失败，不猜任意边 id。
- live runner 新增 `fillet` / `chamfer` 步骤；chamfer 等距离用 mode=2、
  values1=values2=distance，`propagateSmooth` 缺省 true。
- Ex. 2 从“跳过圆角倒角”升级为真实特征：Fillet 1 选 4 条竖角边 R0.5 in、
  Chamfer 1 选 4 条凸台顶边 0.2 in（等距离）；真栈
  **1,202,673.243 vs 1,187,939.713 mm³（+1.240%）**、1 body、6 特征树
  全 status=0、push+冷重开。仍为 approx：槽用矩形近似、凸台圆角省略、
  板尺寸/孔位取自 UI 截图。

### 批次 10（2026-11-11，CAD for Robotics FTC / Flat Spacer）

- 公开文档 `CAD for Robotics - Intro to Onshape - FTC`（`659db894…`），
  Parts element `eb2b4354…`；UI 树 `Sketch 1 → Extrude 1`、1 part
  `Flat Spacer`；已采集 features 给出精确同心圆 Ø19.05/Ø7.874 mm 与
  0.1 in 拉伸，无 Onshape mass 数据。
- 私有 `live-specs/ftc-flat-spacer.json`；真栈 **600.267 vs 解析
  600.274 mm³（0.001%）**、1 body、2 特征 status=0、push+冷重开；
  expected 为解析值（π(9.525²−3.937²)×2.54），已在 spec notes 标注。
  live spec 总数 **14**。

### 批次 11（2026-11-11，Intro to CAD 1.2-1.4 / Extrude Remove）

- 公开文档 `Intro to CAD - 1.2-1.4`（`dfc6e33c…`），Extrude Remove element
  `caa02e4e…`；UI 树 `Sketch 1 → Extrude 1 → Sketch 2`、1 part `Part 1`；
  已采集 features/per-part 给出精确 keyhole 草图（大圆 R25、小圆 R12.5
  在 x=80、两条切线）与 NEW blind 20 mm；体积 **85,157.342 mm³**。
- **区域引擎缺口**：直接提交“整圆 + 两条切线”只识别出大圆区域
  （39,269.699 mm³，−53.9%）；产品不做整圆/直线混合轮廓的求交裁剪。
- 按采集曲线重建**显式圆弧 + 直线**闭合环（大圆外弧 198.1°、小圆外弧
  −171.0°、切线在切点处闭合）→ 真栈 **85,157.178 vs 85,157.342 mm³
  （0.000%）**、1 body、3 特征树 status=0、push+冷重开。Sketch 2 保留为
  未消费草图。live spec 总数 **15**。

### 批次 12（2026-11-11，Suspension / Frame 侧向孔轴修正）

- 之前 Frame 的孔轴全部按拉伸法向近似，只切出边界部分圆柱（+0.930%）。
  按 8 个 mateConnector 解出的 5 个唯一轴重建：
  - 2 个 CAP_VERTEX 端盖法向孔（轴 world X）；
  - 2 个侧面中点孔，轴 **world Z**（对应草图局部 y）；
  - 1 个侧面中点孔，轴 **world Y**（对应草图局部 x）。
- 产品 throughAll 只沿草图平面法向单向切除，因此把辅助草图平面放在
  body 外侧（端盖 x=−20、侧向 Z z=−120、侧向 Y y=−250），用 3 组辅助
  草图 + 3 个 hole 特征表达。
- 真栈 **1,429,774.692 vs 1,422,701.032 mm³（+0.497%）**（原 +0.930%），
  1 body、9 特征树全 status=0、push+冷重开；剩余 +0.497% 可能来自
  3 个重复 mateConnector 条目对应的额外/不同深度孔，未凭空加孔凑体积。
  Onshape 树仍是单个 Hole 1；本 spec 的 3 草图 + 3 孔为显式近似登记。

### 批次 13（2026-11-11，副本创建修正 + DXF 精确草图 + Ex. 4 转绿）

- **副本创建的正确 UI 流程**（此前失败根因）：点击“创建副本以编辑” → 填名称 →
  **在“复制文档到”区域双击“由我所有”行**（单点只会让 OK 显示“待定”；
  双击后 OK 文案变为“创建公开文档”）→ 点击创建。由此得到可编辑副本
  `LubanLiveDimUnit4`（doc `c7e39a98…`，workspace `d1f99f24…`）。
- **DXF 精确草图通道**：可编辑副本中右键草图 → “导出为 DXF/DWG…” →
  格式 DXF → 导出（下载）；解析 LINE/ARC/CIRCLE 得到精确坐标（英寸）。
  这是 live UI 草图最可靠的来源，不再依赖截图估算。
- Ex. 4 重建：Sketch 1 精确轮廓 + 3.5×0.75 槽；Extrude 1 NEW 1 in；
  Chamfer 1 顶左竖边 0.75 in；Fillet 1 左下/右下竖边 R1 in；Sketch 2 两
  孔位（同 y、间距 2 in，点坐标近似）；Hole 1 Ø0.594 沉孔 Ø0.875×82°、
  Hole 2 Ø0.484 沉孔 Ø0.675×82°，均 blind 0.5 in。
- live runner 增加 hole 的 counterbore/countersink/tip 参数透传。真栈
  **510,179.884 vs 509,763.309 mm³（+0.082%）**、1 body、7 特征树全
  status=0、push+冷重开；live spec 总数 **16**。
- 后续：用同一 DXF 通道替换 Ex.1/2/3 的近似草图，逐例升级。

### 批次 14（2026-11-11，Unit 4 Ex.1/2/3 DXF 精确升级）

- 全部草图来自 `LubanLiveDimUnit4` 的 DXF 导出（英寸→毫米）；用
  `LIVE_DEBUG=1` 读取产品 sketch regions，按面积/实体 id 选择正确面域。
- **Ex. 1**：12×6 板 + 右侧竖槽 + 种子圆；Extrude 1 选 plate+circle
  两个面域、Extrude 2 through-all 去种子圆，Linear pattern 5×1.25 in +
  5×0.875 in（第二方向 −Y）→ 真栈 **531,719.415 vs 531,718.538 mm³
  （0.000%）**、1 body、4 特征全 status=0、push+冷重开。
- **Ex. 2**：12×8 板 + 4×0.75 槽 + 两 Ø0.75 孔，Fillet 四竖角 R0.5 in，
  boss 1.75×4.5×0.5 in，Chamfer 四顶边 0.2 in → 真栈
  **1,184,673.352 vs 1,187,939.713 mm³（−0.275%）**、1 body、6 特征。
- **Ex. 3**：两块 8×1 板（15/10 孔）+ 两个 Ø4 圆盘（6/12 孔）；产品多区域
  NEW 合并 body，按 part 拆成 4 草图 + 4 拉伸 → 真栈
  **254,433.650 vs 254,433.368 mm³（0.000%）**、**4 body**、8 特征。
- 三个 spec 均 push+冷重开一致；Ex.1/2/3 的截图近似版本已被精确版本替换。

### 批次 15（2026-11-11，副本流程复用到 COAP Q1）

- 用同一 double-click 流程创建 `LubanLiveCOAPQ1`（doc `5889c03a…`，
  workspace `50e0d584…`）；Base Sketch 导出 DXF 精确坐标。
- 探测：50×50×200 实体 − 40×40×180 型腔 = **212,000 mm³**，与产品
  region [0,1,2] / [0] 实测完全一致；UI mass **205,214.15987 mm³**，
  差值 **6,785.84 mm³** 恰为 2 个 Ø12×30 孔。
- 两个 “Outside Face Holes Sketch” 仅含点，DXF 不导出点；孔位/方向待
  UI 证据，COAP Q1 暂不计入 live registry（base/cavity 已可复现）。

### 批次 16（2026-11-11，Top, Ring, Key）

- 文档 `c969987a…` / element `7ccba0a5…` 为只读公开源，但私有 corpus 已有
  `features.json` + `sketches.json` + per-part mass，故无需创建副本；DXF
  仍可导出，所有草图坐标以 raw sketch（米→mm）为准。
- Top (12)：Sketch1 → Extrude 8 mm NEW → Fillet R3（底边两端竖边）→
  Sketch2 → Revolve FULL ADD（R4.5 内孔，Z8..11 外径 8.5→6）→ Sketch3 →
  Hole C_BORE Ø2.2/Ø4.4×2 THROUGH 三点 → Sketch4 → Extrude through-all
  REMOVE → Sketch5 → Extrude through-all REMOVE（x=−10 面五边形）→
  Chamfer 1 mm（Ø9 孔 start cap 圆边）。
- `live/edge-select.ts` 新增整圆弧 `center` + `radiusMm` 匹配通道及测试。
- 真栈 **2,998.141 vs 2,998.143 mm³（0.000%）**、1 body、12 特征树全
  status=0、push+冷重开；live spec 总数 **17**。

### 批次 17（2026-11-11，Hand Brake Master Cylinder Piston）

- 文档 `91f152e2…` / element `031b0afd…` 的 raw corpus：1 sketch + FULL
  revolve + 1 mm chamfer；75×5 筒身 + R7.5 圆头，绕底部直线旋转。
- 产品的 region 分解为 4 块（筒身 340.501、下半圆 88.357、圆头外段
  53.858、矩形/圆重叠 34.499 mm²），轴以上并集 = [0,2,3]。
- Chamfer 选 revolve 后 x=0 的 R5 整圆弧边（center/radius 通道）。
- 真栈 **7,125.132 vs 7,125.274 mm³（0.002%）**、1 body、3 特征树全
  status=0、push+冷重开；约束 dropped（approx）；live spec 总数 **18**。

### 批次 18（2026-11-11，Creating Mate Connectors / Links）

- raw corpus 的两块链接板：R10 外 stadium + R5 孔，Sketch1 y=0、Sketch2
  y=2 mm，各 NEW 2 mm；Sketch3 在 y=4 mm 用 Ø10 through-all 打开贯穿孔。
- 区域构建经验：外轮廓必须用**精确端点**（raw 浮点）且按 **CCW** 方向；
  3 位小数或顺时针时产品只识别出两个圆区域。
- live runner 新增 `extrude.targetBodyFeatureNames`：解析前序特征各自的
  创建体 → shared v1.68 `targetBodyIds`，单特征逐体求值。
- 真栈 **21,743.327 vs 21,743.326 mm³（0.000%）**、**2 body**
  （11,704.087 / 10,039.240）、3 特征树全 status=0、push+冷重开；
  live spec 总数 **19**。

### 批次 19（2026-11-11，COAP Q1 / Long Fixture Block）

- 可编辑副本 `LubanLiveCOAPQ1`（doc `5889c03a…`，workspace `50e0d584…`）。
  Base Sketch DXF 50×50、Block Extrude symmetric 200；40×40×180 型腔在
  产品里用显式草图重建（源用 Base Sketch imprint 面），base/cavity
  **212,000 mm³** 精确。
- UI 法向视图：两侧面各两个 Ø12 点，位于面中心线、距端部 25/25 mm；
  四个侧壁通孔沿 ±X 贯穿，每个切两段 5 mm 壁（40 mm 材料）。渲染图
  顶/底对齐孔揭示还有一个 Ø12 轴向通孔，贯穿两端 10 mm 端盖
  （20 mm 材料），补齐 UI 质量差 6,785.84 的最后 2,261.8 mm³。
- 真栈 **205,214.310 vs 205,214.160 mm³（0.000%）**、1 body、10 特征
  status=0、push+冷重开。型腔与轴向孔是对 mateConnector/imprint 源的
  显式草图/孔重建，结构 approx。
- live spec 总数 **20**。

### 批次 20（2026-11-11，Bottom Bracket）

- raw corpus：支架全轮廓 revolve（区域 806.82 mm²）+ Ø13×4.5 in 销 NEW
  symmetric + 顶面方形沉孔（内方 10.795 mm 区域）+ 3.175 mm keyway
  的 16× 圆周阵列。
- live runner：revolve 后也跟踪创建 body；`featurePattern`/
  `featureMirror` 新增 `targetBodyFeatureName`；单目标自动用
  `targetBodyId`，多目标用 v1.68 `targetBodyIds`。
- 真栈 **78,972.042 vs 78,748.287 mm³（+0.284%）**、2 body
  （65,281.074 +0.69% / 13,690.969 −1.63%）、9 特征 status=0、
  push+冷重开。**Mirror 1 skipped**：产品 featureMirror 以
  featurePattern 为源为 status=1，未伪造。
- 后续改进：用显式镜像草图 + 镜像 Extrude + 第二个 16× pattern 重建
  Mirror1 的 16 个镜像 keyway（featureMirror→pattern 和 pattern→
  featureMirror 都 status=1）；真栈 **78,521.673 vs 78,748.287
  （−0.288%）**、bracket **64,830.704 vs 64,831.091（0.0006%）**、
  pin 13,690.969（−1.63%）、12 特征 status=0、push+冷重开。
- live spec 总数 **21**。

### 批次 21（2026-11-11，Hand Brake / Stirrup）

- raw corpus 两体件：R10 圆柱两向拉伸（35 mm + 50 mm）、中央 9 mm
  槽贯穿、R6 端部凸台、R5×30 端孔、六边形 8 mm 端部切除、
  Ø8×30 对称 Pin。
- 关键：sketchMatrix 是世界系基的**跨列**排列（col0=xDir、
  col1=yDir、col2=normal），不是连续行；按此还原 Sketch3 的 y=−40
  端部凸台与 Sketch4/5 的 y=35 端面。
- 真栈 **14,569.425 vs 15,107.141 mm³（+3.559%）**、2 body
  （13,061.498 / 1,507.927，Pin 0.000%）、12 特征 status=0、
  push+冷重开。
- **approx**：Extrude 4（销孔）/Extrude 6/Fillet 1–3 跳过；约
  538 mm³ 材料差未解，未通过改深度硬凑。live spec 总数 **22**。

### 批次 22（2026-11-11，Universal Joint Flange）

- raw corpus：R60 圆柱（30+120 两向）+ Sketch8 布尔轮廓 REMOVE
  （region1）+ Sketch9 精确轮廓 INTERSECT（region0，through-all
  双向）+ 四个 Ø22×30 顶面螺栓孔。
- 布尔主形 **527,382.652 mm³**；顶孔后真栈 **512,749.542 vs
  483,080.261 mm³（+6.142%）**、1 body、8 特征 status=0、
  5 项 skipped、push+冷重开。
- **approx**：耳孔、Chamfer 10、Fillet 1 与 Sketch10-imprint 的
  Extrude13/14 完整行为未解；仅用于广度/布尔验证，不进 strict
  catalog。live spec 总数 **23**。

### 批次 23（2026-11-11，live shell 面选择通道）

- 新增 `live/face-select.ts`：`readFaceHandles` → 面中心/法向/环数唯一
  匹配 → `resolveFaceRef`；runner 增加 `shell` step。产品语义：
  `defaultDistance=-thickness`（内缩）、`distances=0`；正值为外扩。
- 公共真栈回归 `e2e/examples/live-shell.spec.ts`：20×20×10 盒移除顶面、
  内缩 2 mm → **1952.000 vs 1952.000 mm³（0.000%）**、status=0、
  push+冷重开；面选择器纯匹配测试 3/3。
- Gaiter 已能通过 shell（status=0），但 Fillet 1 仍 blocked-kernel，
  15,703.926 vs 12,270.212（+27.98%），留私有 probes 不计数。
- Universal Joint Assembly 变体区域拓扑与 Flange 不同，探针
  1,008,815.5 vs 602,047.4 mm³，留私有 probes 待重解。
- live spec 总数仍 **23**（shell 为通道能力，暂未新增计数示例）。

### 批次 24（2026-11-11，Universal Joint Assembly）

- 同族 R60 圆柱 + 布尔轮廓；该文档 Sketch8 只有三个区域，REMOVE 需选
  **regions [0,1,2]**（Flange 的 region1 单选取值不适用），Sketch9
  INTERSECT region0。
- 主形 644,949.965 mm³；补四个 Ø22×30 底面螺栓孔（z=−120）后真栈
  **611,821.341 vs 602,047.386 mm³（+1.623%）**、1 body、8 特征 +
  6 skipped status=0、push+冷重开。
- **approx**：Chamfer 10、Ø6.5 耳孔、mate connector、Fillet 1 跳过；
  前一轮 parked 的探针已被本 spec 取代。live spec 总数 **24**。

### 批次 25（2026-11-11，Universal Joint Assembly Drawing）

- 同族另一变体：复用 R60 圆柱 + Sketch8 REMOVE [0,1,2] + Sketch9
  INTERSECT region0 + four Ø22×30 bottom holes。
- 真栈 **611,838.521 vs 602,231.245 mm³（+1.595%）**、1 body、
  8 特征 + 6 skipped status=0、push+冷重开；同一近似边界。
- live spec 总数 **25**。

### 批次 26（2026-11-11，Universal Joint Drawing）

- 该变体 R60.325 圆柱（31.75+120.65）；Sketch8 只有 1 个面域，REMOVE
  region0；Sketch9 INTERSECT region0。
- 主布尔形 **718,899.246 vs 685,170.906 mm³（+4.923%）**、1 body、
  6 特征 + 4 skipped status=0、push+冷重开。
- **approx**：C_BORE/SIMPLE Ø0.266 孔、Chamfer 10、Mirror 1 跳过；
  不进 strict catalog。live spec 总数 **26**。

### 批次 27（2026-11-11，Motor Mount）

- raw corpus：127×127×0.75 in 基板 + 0.75 in 立墙 + 两个精确
  Ø9/16 / Ø3/8 贯穿孔；Rib 1 为 live runner 未支持特征，用其对角线
  轮廓重建 0.5 in 三角加强筋。
- 真栈 **577,390.183 vs 596,209.009 mm³（−3.156%）**、1 body、
  status=0、push+冷重开；Chamfer/Fillet 跳过，approx 不进 strict。
- live spec 总数 **27**。

### 批次 28（2026-11-11，live booleanBodies 通道）

- runner 新增 `booleanBodies` step：按 target/tool 的前序特征名解析 bodyKey，
  构造 `BodyRef[]`，支持 unite/subtract/intersect 与 keepTools。
- 公共真栈回归 `e2e/examples/live-boolean-bodies.spec.ts`：20×20×10 盒 A 与
  10×10×10 盒 B（重叠 500）unite → **4500.000 vs 4500.000 mm³
  （0.000%）**、1 body、status=0、push+冷重开。
- 该通道用于后续 Crank/Chainring、多体 Part Studio 等含 booleanBodies 的示例；
  本身不新增示例计数，live spec 总数仍 **27**。

### 批次 29（2026-11-11，live transform 通道）

- runner 新增 `transform` step：translation/rotation/scale/scaleAxes/scaleOrigin/
  copy 原样透传，可选 `targetBodyFeatureName` 解析 bodyKey → `targetBodyId`。
- 公共真栈回归 `e2e/examples/live-transform.spec.ts`：20×20×10 盒 +X 平移 30 mm →
  **4000.000 mm³**、1 body、质心 (30,0,5)、status=0、push+冷重开。
- 用于 Onshape `transform` 型示例（语料 48 个特征）；本身不新增示例计数，
  live spec 总数仍 **27**。

### 批次 30（2026-11-11，live splitPart 通道）

- runner 新增 `splitPart` step：XY/YZ/XZ + offsetMm + keepSide，可选
  `targetBodyFeatureName` 解析 bodyKey → `targetBodyId`。
- 公共真栈回归 `e2e/examples/live-split-part.spec.ts`：20×20×10 盒 YZ x=0
  保留正侧 → **2000.000 mm³**、1 body、质心 (5,0,5)、status=0、push+冷重开。
- 同时把 body 跟踪从“全 spec 开启”收窄为“仅后续步骤显式引用的特征”，
  降低大 spec 的 MS RPC 次数（Crank 实测 429 的教训）。
- 用于 Onshape `splitPart` 型示例（语料 125 个特征）；本身不新增示例计数，
  live spec 总数仍 **27**。

### 批次 31（2026-11-11，live moveFace 通道）

- runner 新增 `moveFace` step：面选择器（center/normal/loopCount）→
  resolveFaceRef，`distanceMm` 或逐面 `distancesMm`，可选目标 body。
- 公共真栈回归 `e2e/examples/live-move-face.spec.ts`：20×20×10 盒顶面 +5 mm →
  **6000.000 mm³**、1 body、质心 (10,10,7.5)、status=0、push+冷重开。
- 用于 Onshape `moveFace` 型示例（语料 160 个特征）；本身不新增示例计数，
  live spec 总数仍 **27**。

### 批次 32（2026-11-11，live cPlane 通道）

- runner 新增 `cPlane` step：top/front/right + offset/origin/flipNormal/
  line+angleDeg/line+point/threePoints，可选平面快照；草图 step 增
  `planeFeatureName`，runner 用快照 + `sourceFeatureId` 落入草图。
- 公共真栈回归 `e2e/examples/live-cplane.spec.ts`：Top 偏移 10 平面上的
  20×20 草图拉伸 10 → **4000.000 mm³**、1 body、质心 (0,0,15)、status=0、
  push+冷重开。
- 用于含 cPlane 的示例（语料 271 个特征）；本身不新增示例计数，
  live spec 总数仍 **27**。

### 批次 33（2026-11-11，Crank and Chainring，parked）

- 数据：`Intro to CAD - 1.2-1.4 / Crank and Chainring`
  （`dfc6e33c9313a1939829f0ca` / `e6206c9e0b982acc51299731`），3 体
  （Crank / Chainring / Retaining Ring）。按已解算 `sketches.json` 重建 8 张
  草图 + 11 次拉伸 + featureMirror（减重槽关于 y=−4.7625 对称面）+ 两处
  featurePattern（32 齿槽 / 4 辐条窗）+ 1 次 boolean subtract，25 个非跳过
  特征全部 `status=0`。
- 真栈 **39,171.993 / 18,871.724 / 1,583.652 mm³** vs 采集
  **46,484.3563 / 21,245.299 / 1,583.6588**：挡圈精确、曲柄 −15.7%、
  飞轮 −11.2%，总 **−13.98%**，超出 approx 容差。6 个 fillet、Chamfer 1、
  花键槽（Sketch 7 面域未形成）+ Circular pattern 1 跳过；未改参数硬凑体积。
- 证据冲突：`massproperties.per-part.json` 的曲柄 46,484 mm³ 与最终
  `bodydetails`（双面减重槽、r14.2875 后毂、10 花键槽均在）的面面积独立积分
  ≈35.6k 不一致；跳过 fillet 只会更低，不能解释缺口。spec 存
  `live-probes/crank-and-chainring-probe.json`，不计入 live-specs/strict，
  待重新采集曲柄质量与 rollback 体证据后再试。
- live spec 总数仍 **27**。

### 批次 34（2026-11-11，live loft / sweep 通道）

- runner 新增 `loft`（两截面草图名 + SOLID）与 `sweep`（轮廓/路径草图名 +
  SOLID）步骤。
- 公共真栈回归 `e2e/examples/live-loft-sweep.spec.ts`：
  20×20（z=0）→10×10（z=10）线性 loft **2333.333 mm³**（解析
  ∫(20−z)²dz = 7000/3）；10×10 轮廓沿 +Z 20 mm 扫掠 **2000.000 mm³**；
  均 1 body、status=0、push+冷重开。首次全绿运行中 sweep 冷重开读面遇 MS
  429（几何 2000.000 已建成），等待 retry-after 后复跑 3/3 passed。
- 用于 Onshape loft（62 特征）/sweep（61 特征）型示例；本身不新增示例计数，
  live spec 总数仍 **27**。

### 批次 35（2026-11-11，Rear Shock，parked）

- 数据：`Intro to CAD - 1.2-1.4 / Rear Shock`
  （`dfc6e33c9313a1939829f0ca` / `08e8de5910130880d6d8466d`），5 体
  （Chamber / Shaft / Spacer / Handle / Bushing）。两段 revolve（Sketch 1
  区域 0 与 1+3）、两次 R6 横向孔切除、三个新体拉伸（挡圈/手柄/衬套）、
  两处凸台加料，共 19 步。
- 真栈完整构建（不含两个 imprint ADD 近似）：5 bodies、19 步全 `status=0`，
  **86,934.919 / 52,674.695 / 615.740 / 1,357.684 / 376.988 mm³**，总
  **141,960.03 vs 152,172.848（−6.71%）**。挡圈/衬套精确、手柄 +4.94%、
  Chamber −7.66%、Shaft −5.52%。
- 用 Sketch 1 region4/5 ×12.5 对称近似两个 imprint ADD 后，partial 真栈到
  13 特征时 Chamber 93,245.09（含后续 Extrude3/8 预测 94,682.92，+0.57%），
  预测总 **149,708.02（−1.62%）**；但 live-registry 的 build+push+冷重开
  连续 4 次被 MS `ECONNRESET` 中断（另有一次 429 窗口），未完成验收。
  7 圆角、2 倒角、轴左端 x=0..13 未重建；不改参数硬凑体积。
- spec 存 `live-probes/rear-shock-probe.json`，不计入 live-specs/strict；
  待干净 MS 窗口复跑 push+冷重开后再决定是否升级 approx。
- live spec 总数仍 **27**。

### 批次 36（2026-11-11，live faceExtrude 通道）

- runner 新增 `faceExtrude` step：面选择器 → resolveFaceRef，操作
  add/remove/intersect、blind/throughAll、depth/direction/startOffset/draft
  原样透传；目标 body 必填（面引用与 body 一一对应）。
- 公共真栈回归 `e2e/examples/live-face-extrude.spec.ts`：20×20×10 盒顶面
  add blind 5 mm → **6000.000 mm³**、1 body、质心 (10,10,7.5)、status=0、
  push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **27**。

### 批次 37（2026-11-11，DRILL HOTD / CONNECTING_ROD，approx）

- 来源：`DRILL HOTD - INITIAL / CONNECTING_ROD`
  （`2778b69a09d8fcb9a54e08dc` / `6b82d01d81b1c9cf1073f6dc`），
  corpus `features.json` 内嵌已解算草图实体（无 sketches.json），8 特征 /
  1 body。Sketch 1（两圆 + 两条切线）、symmetric 2.5 NEW 板、
  symmetric 8 ADD 两端凸台、Sketch 2 两孔 through remove、Fillet 1/2
  FULL_ROUND、Fillet 3 R2。
- 真栈 **3,275.821 vs 3,290.287 mm³（−0.440%）**、8 步全 status=0、
  1 body、push+冷重开（1.6 min）。
- **approx**：约束整体 dropped（已解坐标）；Extrude 2 两个 imprint 端面
  近似为两个圆面域 ADD；FULL_ROUND 用 R3 圆环底边圆角近似；Fillet 3 的
  capFace 选择按孔缘 R2 近似。未改尺寸凑体积。
- 能力：边选择器新增 `all:true`——产品拓扑把整圆拆成多段圆弧时收集全部
  匹配（本例子孔缘每圈 3 段），缺省仍要求唯一。
- live spec 总数 **27 → 28**（私有 `live-specs/connecting-rod.json`；
  `docs/LIVE-UI-SPECS.md` 同步）。

### 批次 38（2026-11-11，live hole vertexRefs 通道）

- `LiveHoleStep` 新增 `vertexRefs`（`entityId` + `start/end/center`），
  与 `pointEntityIds` 至少一个非空；runner 按原样透传产品 `HoleParams`。
- 公共真栈回归 `e2e/examples/live-hole-vertex-refs.spec.ts`：20×20×10 盒，
  第二张草图上两个圆心的 Ø4 through-all 反向孔，去材 **251.327 mm³**，
  结果 **3,748.689 vs 3,748.673 mm³**、1 body、status=0、push+冷重开。
  （首轮曾把第二个圆心放在盒外，只去一个孔；修正草图位置后全绿。）
- 相关尝试：Part Feeding Machine / Stack Light Bracket（5 特征 / 1 body /
  10,724.600 mm³）因 Onshape `sketchRegions [0,1,2]` 与可见 80×23 矩形
  不等价（thin/子区域语义缺失）而 parked 到私有 `live-probes/`，不计入。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 39（2026-11-11，live body pattern 通道）

- runner 新增 `pattern` step：PART/body 阵列，linear/circular、世界轴
  X/Y/Z、centered/oppositeDirection/第二方向，可选目标 body。
- 公共真栈回归 `e2e/examples/live-body-pattern.spec.ts`：10×10×10 盒沿 X
  3 实例、间距 20 → **3000.000 mm³**、status=0、push+冷重开。
- **语义差异（必须逐例登记）**：产品把 pattern 实例并入同一 body 的多个
  lump（测试实测 **1 body**），Onshape Part Studio 生成多个 part 实例；
  不得把 body 数写成 Onshape 的 part 数。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 40（2026-11-11，live body mirror 通道）

- runner 新增 `mirror` step：PART/body 镜像，世界平面 XY/YZ/XZ 或任意
  `planeLine`，可选 operation；产品 `keepOriginal:true` 固定 Unite。
- 公共真栈回归 `e2e/examples/live-body-mirror.spec.ts`：x∈[10,20] 的
  10×10×10 盒以 YZ 镜像 → **2000.000 mm³**、产品 1 body（多 lump）、
  质心 x=0、status=0、push+冷重开。
- 与 Onshape 的 part 实例语义差异按 body pattern 同一口径逐例登记。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 41（2026-11-11，live mirror faceRef 通道）

- `LiveMirrorStep` 增加 `face`（面选择器，与 plane/planeLine 恰一），须配
  `targetBodyFeatureName`；runner 经 resolveFaceRef 透传产品 `MirrorParams.faceRef`。
- 公共真栈回归 `e2e/examples/live-mirror-face.spec.ts`：20×20×10 盒按顶面
  （z=10）镜像 → **8000.000 mm³**、产品 1 body、质心 z=10、status=0、
  push+冷重开（期间一次 MS 429 自动按 retry-after 重试）。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 42（2026-11-11，live sketch→sketch 投影通道）

- `LiveSketchStep.projections`：`sourceSketchName` → 前序草图 featureId，
  透传产品 `insertSketch.projections`（平行平面 line/circle/arc/point）。
- 公共真栈回归 `e2e/examples/live-sketch-projection.spec.ts`：4 条矩形边
  投影到 z=10 草图再拉伸 10 → **4,000.000 vs 4,000.000 mm³**、1 body、
  status=0、push+冷重开（2 passed，41.0 s）。
- **id 规则**：每个投影线合成 2 个派生点，目标 id 必须间隔分配
  （101/111/121/131）；连续 id（1..4 或 101..104）会在第 3 个投影报
  `投影实体 id 冲突`。单圆投影（101）也得 3,141.561 vs 3,141.593 mm³。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 43（2026-11-11，live featureMirror 多源通道）

- `LiveFeatureMirrorStep` 增加 `sourceFeatureNames`（与单源
  `sourceFeatureName` 恰一），runner 逐名解析 featureId 并透传产品
  `sourceFeatureIds`。
- 公共真栈回归 `e2e/examples/live-feature-mirror-multi.spec.ts`：
  40×20×10 板 + 两个 4×4×5 凸台（x=5、x=15）一次 YZ 镜像 →
  **8,320.000 vs 8,320.000 mm³**、1 body、7 步 status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 44（2026-11-11，live featurePattern 多源通道）

- `LiveFeaturePatternStep` 增加 `sourceFeatureNames`（与单源恰一），runner
  逐名解析并透传产品 `sourceFeatureIds`。
- 公共真栈回归 `e2e/examples/live-feature-pattern-multi.spec.ts`：
  80×20×10 板 + 两个 4×4×5 凸台（x=−25/−20）一次线性 3 实例、间距 15 →
  **16,480.000 vs 16,480.000 mm³**、1 body、7 步 status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 45（2026-11-11，live featurePattern centered）

- `LiveFeaturePatternStep.centered` 与第二方向 `centered` 透传产品参数。
- 公共真栈回归 `e2e/examples/live-feature-pattern-centered.spec.ts`：
  80×20×10 板 + 4×4×5 凸台，线性 centered 5 实例、间距 6（位置
  −12/−6/0/6/12）→ **16,400.000 vs 16,400.000 mm³**、1 body、5 步
  status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 46（2026-11-11，live featurePattern 第二方向）

- 回归覆盖已透传的 `secondDirection`（count/spacing/axis/centered）。
- 公共真栈 `e2e/examples/live-feature-pattern-grid.spec.ts`：
  80×20×10 板 + 凸台 3×2 网格（X 间距 6、Y 间距 8）→
  **16,480.000 vs 16,480.000 mm³**、1 body、5 步 status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 47（2026-11-11，live thin extrude）

- 回归验证 extrude `extraParams` → 产品 `bodyType:"THIN"`/`thinThicknessMm`
  通道。
- 公共真栈 `e2e/examples/live-thin-extrude.spec.ts`：20×20 矩形薄壁 2 mm
  内向、深度 10 → **1,440.000 vs 1,440.000 mm³**、1 body、status=0、
  push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 48（2026-11-11，live body pattern 第二方向/反向）

- 公共真栈 `e2e/examples/live-body-pattern-extra.spec.ts`：
  10×10×10 盒 3×2 网格（X 20、Y 30）→ **6,000.000 mm³**；反向线性
  3 实例、间距 20 → **3,000.000 mm³**；均产品 1 body、status=0、
  push+冷重开（3 passed，1.0 min）。
- 产品单 body 多 lump 语义与 Onshape 多 part 的差异继续逐例登记。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 49（2026-11-11，live extrude 第二方向/拔模）

- 公共真栈 `e2e/examples/live-extrude-extra.spec.ts`：
  10×10 深度 10 + 第二方向 blind 5 → **1,500.000 mm³**；
  10×10 深度 10、拔模 10°（外扩）→ **1,394.109 mm³**（棱台公式）；
  均 1 body、status=0、push+冷重开（3 passed，1.1 min）。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 50（2026-11-11，live moveFace 逐面距离）

- 公共真栈 `e2e/examples/live-move-face-distances.spec.ts`：
  20×20×10 盒顶面 +5、右面 +2（`distancesMm`）→ **6,600.000 mm³**、
  1 body、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 51（2026-11-11，live 沉头孔）

- 公共真栈 `e2e/examples/live-hole-counterbore.spec.ts`：20×20×10 盒上
  Ø4 through-all + Ø8×3 沉头 → **3,761.249 vs 3,761.239 mm³**、
  1 body、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **28**。

### 批次 52（2026-11-12，Bench Vise / Spindle + Handle，approx）

- 来源：`Bench Vise / SPINDLE + HANDLE, SPINDLE`
  （`85bd160fa9e256ec1938a5e7` / `6571026a10662651ac45a3d4`），6 步 /
  2 body：cPlane Top 偏移 84.67148、Spindle Revolve（regions [0,1]）、
  Handle Revolve（regions [0..5]）、booleanBodies subtract（keepTools）。
- 真栈 **31,428.512 vs 30,378.910 mm³（+3.455%）**；Spindle
  23,212.742 vs 22,162.968（+4.739%），Handle **8,215.769 vs 8,215.942
  （−0.002%）**；2 body、全 status=0、push+冷重开。
- **approx**：约束整体 dropped；Spindle imprint 选择用 regions [0,1]
  近似（[0,2] 19,208.839、[0,1,2] 27,816.275），未调参凑体积；
  tolerance 4%。该 PS 还含自定义建模螺纹（`myFeature
  #threadName/#threadCount`）与 assignVariable，本次跳过；索引分类为
  `excluded-custom-feature`，因此这是 native 子集 approx，不是完整
  native 复刻。
- 同 PS 的 EDU/Professional/Quickstart 三个文档变体各自独立复跑：
  **各 2 passed（1.4–1.6 min）**，体积与 body 数值一致；首次批量复跑曾
  被 MS 429/会话刷新 401 打断（非几何失败），逐个复跑后转绿。
- live spec 总数 **28 → 32**（私有 `live-specs/bench-vise-spindle.json` +
  `onshape-{edu,professional,quickstart}-spindle.json`）。

### 批次 53（2026-11-12，Spindle 无质量数据变体，approx）

- Onshape Professional Quickstart（`b70ec1ac…/85d4b32f…`）与 Onshape
  Startup Quickstart（`404cf251…/a02b52fb…`）的 SPINDLE PARTS 无逐 body
  质量采集；复用已验证的 Spindle 几何/步骤，仅断言 **2 body** 与树/status，
  不伪造体积目标。
- 真栈各 **2 passed**，观测体积仍为 23,212.742 / 8,215.769 mm³；
  push+冷重开通过。仍属 custom-feature native 子集 approx。
- live spec 总数 **32 → 34**。

### 批次 54（2026-11-12，Piston and Screw adjuster，无质量数据）

- Onshape Quickstart 自行车文档 / Piston and Screw adjuster
  （`b19ad716…/596ca42f…`）：2 张草图 + 2 次 revolve（各 regions
  [0,1,2]、axis 9）+ booleanBodies subtract（keepTools）。
- 真栈 **2 passed（38.6 s）**：5 步全 status=0、2 body、push+冷重开；
  观测体积 449.136 / 355.872 mm³。该 PS 无逐 body 质量采集，未伪造体积
  目标，仅验证树/体/生命周期。
- live spec 总数 **34 → 35**。

### 批次 55（2026-11-12，live imprintRegions 选择）

- `LiveExtrudeStep.imprintRegions`：按草图实体 `{entityId, side}` 在运行时
  读 `getSketch` 面域，用既有 `pickImprintRegion` 解析 region 下标；
  与显式 `regions` 恰一，零/多义即失败。side 沿用回退口径
  outside=孔侧 / inside=外环侧（近似，不宣称边侧精确）。
- 公共真栈 `e2e/examples/live-imprint-region.spec.ts`：20×20 板带 R5
  中心孔，圆实体 side=outside → 孔侧外环面域拉伸 → **3,214.618 vs
  3,214.602 mm³**、1 body、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **35**。

### 批次 56（2026-11-12，Drive Sleeve，imprint 映射转绿）

- Exercise Intermediate/Update Drawing 两个 Drive Sleeve 文档：
  Sketch1 14 面域；Extrude1-3 用 `imprintRegions`（查询串内层
  disambiguation 符号解析 outside/inside）自动选面域；Extrude4 capFace
  近似为外环 region0 remove 16.256；Sketch2 Ø13.2 backward through +
  circular pattern 6。
- 真栈 **1,147,686.810 vs 1,175,024.308 mm³（−2.327%）**、8 步 status=0、
  1 body、push+冷重开；Intermediate 2 passed（45.3 s）、Update 独立复跑
  2 passed（43.3 s）。约束 dropped；Extrude4 近似与 side 回退口径已在
  spec/私有文档登记；tolerance 3%。
- 此前 parked 的 Drive Sleeve probe 已删除并升级为正式 spec。
- live spec 总数 **35 → 37**。

### 批次 57（2026-11-12，live 环境恢复 + body pattern centered）

- Docker Desktop 引擎停止后重启；容器 9/9 healthy。宿主 MS 曾以陈旧
  `dist-backend`（1.64.0）启动导致前端 1.68 版本不匹配，已改用私有仓源码
  模式启动；Vite dev 由 Playwright webServer 注入 `VITE_E2E_HOOKS=true`。
  恢复后 Drive Sleeve 复跑 2 passed（49.1 s）。
- 公共真栈 `e2e/examples/live-body-pattern-centered.spec.ts`：
  10×10×10 盒 centered 3 实例、间距 20（位置 −20/0/20）→
  **3,000.000 mm³**、产品 1 body、质心 x=0、status=0、push+冷重开。
- 探针：Dumper Piano Hinge Butt（thin 语义/零体积）与 Drawbar Ring
  （revolve-only mass HTTP 500 GeometryStreamError）均 parked 到私有
  `live-probes/`，不计入。
- live spec 总数仍 **37**。

### 批次 58（2026-11-12，live chamfer mode3）

- 公共真栈 `e2e/examples/live-chamfer-mode3.spec.ts`：20×20×10 盒顶面前边
  距离 2 / 45° 倒角 → 去材 40 mm³、**3,960.000 mm³**、1 body、status=0、
  push+冷重开。
- Hydraulic Components 基础几何探针：Extrude1 region0 可建，但 Extrude2
  imprint entity5 side 歧义；已 parked 到私有 `live-probes/`，不计入。
- 本身不新增示例计数，live spec 总数仍 **37**。

### 批次 59（2026-11-12，live featurePattern circular）

- 公共真栈 `e2e/examples/live-feature-pattern-circular.spec.ts`：
  40×40×10 板 + 4×4×5 凸台绕 Z 全周 4 实例 → **16,320.000 mm³**、
  1 body、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **37**。

### 批次 60（2026-11-12，live body pattern circular）

- 公共真栈 `e2e/examples/live-body-pattern-circular.spec.ts`：
  10×10×10 盒（中心 x=20）绕 Z 全周 4 实例 → **4,000.000 mm³**、
  产品 1 body、质心≈0、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **37**。

### 批次 61（2026-11-12，live imprintRegions all + edgeSide）

- `live-spec.ts` 扩展 `imprintRegions[].all` 与 `edgeSide`（与 `all` 互斥）。
- `all:true`：按 side 收齐全部匹配面域（共享边界拆域）。公共真栈
  `e2e/examples/live-imprint-all.spec.ts`：20×20 矩形中竖线拆两半，竖线
  inside+all → **4,000.000 mm³**、1 body、status=0、push+冷重开。
- `edgeSide:'left'|'right'`：运行时从 `getSketch` 读实体几何 →
  shared `resolveImprintEdgeGeometry` + `pickImprintRegionByEdgeSide`
  （+1=left / −1=right；line/arc/circle，构造曲线与同侧多候选即失败）。
  公共真栈 `e2e/examples/live-imprint-edgeside.spec.ts`：同一拆域矩形，
  竖线 (0,−10)→(0,10) 取 right → x>0 半域 **2,000.000 mm³**、
  质心 x=+5.000、1 body、status=0、push+冷重开。
- 本身不新增示例计数，live spec 总数仍 **37**；README 规则
  `docs/ONSHAPE-LIVE-REPLICATION.md` 已同步。

### 批次 62（2026-11-12，Fox RP23 全邻域探针收口）

- 修复 untracked `fox-rp23-all-probe`（曾使 live-registry 单项红）：去掉
  `side` 过滤走全邻域近似；ADD 按 `booleanScope` 指体；Extrude 4 按体拆成
  两个 REMOVE（v1.68 多目标闸门）；NEW 不带目标。真栈 **5 bodies / 18
  features / status=0**，masses `61,596.159 / 141,273.309 / 615.740 /
  1,161.344 / 502.649`，总 **205,149.2 vs 151,783.98（+35.2%）**。
- 因全邻域过选（chamber +50.6%）、9 fillet/3 chamfer 跳过，且 Sketch 1
  半圆/四分之一圆重叠面域使 exact `edgeSide` 同侧多候选，**不升级为可计数
  示例**；已移入私有 `live-probes/fox-rp23-all-probe.json`。
- live spec 总数保持 **37**（该 probe 从未提交到 live-specs）；README 增补
  多体 ADD/NEW 目标规则、多目标 blind REMOVE 拆体规则与 edgeSide 重叠面域限制。

### 批次 63（2026-11-12，live extrude upToSurface 目标面）

- `LiveExtrudeStep` 新增 `endFace`（面选择器）与 `endFaceBodyFeatureName`
  （按前序 NEW 特征限定面所属 body）；运行时 `resolveFaceRef` →
  `ExtrudeParams.endFaceRef`，要求 `extraParams.endBound="upToSurface"`。
- 公共真栈 `e2e/examples/live-extrude-upto-surface-face.spec.ts`：20×20×2
  底板 + 10×10×5 凸台（顶面 z=7，1 环）+ 板外 4×4 拉伸到凸台顶面 →
  **1,380.000 mm³**（800+500+80）、1 body、status=0、push+冷重开
  （2 passed / 44.2 s）。
- 面选择走既有 `readFaceHandles` + `resolveFaceRef`，零/多命中诚实失败；
  本切片不新增 shared 契约或后端改动。live spec 总数仍 **37**。

### 批次 64（2026-11-12，Dog Bone Link approx 入库）

- 私有 `dog-bone-link.json` 由 `live-probes/` 探针晋升：two-bore link
  NEW 25（regions [0,1,2]）+ Sketch 2 INTERSECT 40 + Sketch 3 REMOVE 8；
  R30/R15/R4/R1/R1 五圆角与 1 mm 倒角无映射边选择，明确 skipped。
- 真栈 **12,412.358 vs 11,280.187 mm³（+10.037%）**、1 body、6 步
  status=0、push+冷重开（2 passed / 43.0 s）；**tolerance 12%**，
  status=approx，不进 strict `/examples`，notes 明示缺失特征。
- live spec 总数 **37 → 38**（示例表 38 行）；私有
  `docs/LIVE-UI-SPECS.md` 同步。后续需补五个圆角/倒角的边映射才能收紧。

### 批次 65（2026-11-12，imprint all 唯一邻接回退）

- `all:true` 在 `side` 过滤零命中、且该边只邻接一个材料面域时回退到唯一
  邻接面域（与 `pickImprintRegion` 的回退同口径），避免自动 probe 的
  side 映射（outside=孔环）把只有外环邻接的边判死。
- 公共真栈扩展到 `e2e/examples/live-imprint-all.spec.ts` 第二个用例：
  20×20 矩形外环 `side:"outside"` + all → 唯一邻接回退 **4,000.000 mm³**、
  1 body、status=0、push+冷重开（2 passed / 43.5 s；同文件共享边界用例
  复跑 2 passed）。live spec 总数仍 **38**。

### 批次 66（2026-11-12，parked 原因纠偏）

- **Stack Light Bracket**：PS 实为 `blocked-sheet-metal`（Stack bracket
  sheetMetalStart + Corner break）；corpus 里 75 mm 拉伸是转换残留，
  10,724.6 mm³ 目标属于钣金件。此前的“thin/细分区域缺失”诊断撤回；
  无 native 实体 twin，不计入。
- **Dumper Reducer**：场景含 `Import 1`/importOp 派生轴，属
  `excluded-import`；native revolve 绕 local X 1,540.670（目标 3,623.559），
  y=2.159 轴 820.530，相交轴全部 status=1。无 native twin，不计入。
- 两项证据留在私有 `live-probes/` 与 `docs/LIVE-UI-SPECS.md`；
  live spec 总数不变（**38**）。

### 批次 67（2026-11-12，Hinge/Drawbar 范围裁决）

- Dumper `Piano Hinge` = `excluded-import`（importForeign），同文档 `Hinge`
  = `blocked-sheet-metal`（2×sheetMetalStart）；thin-wall 探针保留但无
  native twin。
- Dumper `Drawbar Ring`（revolve + deleteFace + 2 fillet）：sketch+revolve
  隔离构建的 `getMassProperties` 仍为 HTTP 500 `Start offset -1547954136
  is outside the bounds of the buffer`（imodel-native GeometryStreamError），
  属 native stream/内核阻塞，不以近似补洞。
- 二者证据在私有 `live-probes/` 与 `docs/LIVE-UI-SPECS.md`；live spec
  总数不变（**38**）。

### 批次 68（2026-11-13，草图线性阵列第二方向）

- live 证据：线性阵列种子态拖动竖直方向手柄 → 第二行蓝色预览 + 第二组
  方向/间距/`Nx` 手柄（私有截图 98/99）。
- 产品切片：`SketchLinearPatternOptions.secondDirection` 行优先网格
  （i×第一方向 + j×第二方向，两方向总数 ≤1000）+ gizmo 第二方向
  方向/间距/计数手柄（`sketch-pattern-*-second`）；默认垂直/10 mm/1 行。
- 验证：`sketch-pattern.test.ts` 19/19；真栈
  `e2e/sketch-pattern.spec.ts --grep 第二方向` 2 passed（3×2 网格 6 圆、
  0/10/20 × 0/15 mm、undo）。
- 未做：第二方向反向、跳过实例、曲线驱动阵列；实例仍是独立几何副本。

### 批次 69（2026-11-13，阵列 gizmo 画布单击提交）

- live 证据：阵列激活时画布单击结束工具并提交，实例/尺寸保留
  （101）；Ctrl+Z 一次删除整组阵列、种子保留（104）——一次可撤销提交。
- 产品切片：gizmo 在有效预览时监听视口 canvas 单击（≤3 px，拖拽不触发）
  → 既有 `updateSketch` 提交；无种子不提交；变换零位移单击只退出。
- 验证：真栈 `e2e/sketch-pattern.spec.ts --grep 画布单击` 2 passed。

### 批次 70（2026-11-13，环形部分角度 + 方向箭头反转）

- 证据：官方帮助页 + **同日补采 live 截图**（117 种子态、120 拖箭头到 170°、
  121/122 双击角度标签出现 `170 deg` DOM 输入、123 输入 180°、124 平面外单击
  提交、125 一次 undo 恢复；线性 126 种子态 → 127 单击方向箭头整体翻到
  左侧 → 128 接受落库 → 129 undo）。此前“画布无响应”实为探针坐标未按
  CSS/DPR 缩放（1560x905 CSS、DPR2、显示图 1.282×）。另登记：Onshape
  分裂按钮主钮跟随上次变体，本产品主钮固定线性。
- 产品切片：环形 `angleDeg`（弧实角虚线 + `sketch-pattern-angle` 手柄，
  拖动/单击输入）；线性两方向箭头单击反转 180°。
- 验证：真栈 `--grep "部分角度|方向箭头单击"` 3 passed（180°/3 实例 0/90/180°、
  反转 0/−10/−20 mm，均 undo）。

### 批次 71（2026-11-13，草图文本/圆锥曲线占位改 gated）

- live 证据：文本工具 → 画布放置锚点 → 浮动「文本」对话框（字体默认
  Open Sans、B/I、水平/垂直镜像、预览/编辑 textarea 默认“默认文本”、
  12/250 字、配置文本、✓/×）；截图 114/115。工具栏无独立 Conic，
  圆锥曲线在「样条 ▾」飞菜单。
- 决定：文本需字体轮廓引擎 + 新草图实体类型，圆锥曲线需 conic 实体/求解器，
  均不实现；从静默占位改 gated 引导（真实原因，不写数据）。
- 实现：能力表 +2（gated 34）、引导文案中英、Ribbon 命令解析补草图条目；
  `SKETCH_PLACEHOLDER_IDS` 清空。
- 验证：capabilities/Ribbon/SketchDialog 96 passed（含两条新引导点击用例）；
  web 全量 1753/1753、tsc/lint 绿。

### 批次 72（2026-11-13，草图分割 Split）

- live 证据：修剪 ▾ 三项 = 修剪(m)/延伸(x)/分割（截图 130）；分割语义 =
  点击路径位置断成两段、Esc 后删除不需要的一段。
- 产品切片：`Sketch.Split` PrimitiveTool + `splitSketchAt`（线/圆弧/三次
  贝塞尔；线分割新增共享显式点；圆需**两点**——live 提示「再选择一个点以
  分割闭合曲线。」，两点角度拆两弧、扫角和 2π）；投影/periodic 诚实拒收；
  Ribbon 修剪飞菜单加第三项。
- 验证：单测 18/18（含 6 条分割）、真栈 `e2e/sketch-split.spec.ts` 两个
  用例通过（线中点两段共享点 → undo 单线；圆两点 π/2+3π/2 → undo 回圆）、
  web 1759/1759。

### 批次 73（2026-11-13，草图偏移支持圆）

- live 证据：偏移点选圆 → 源圆高亮 + 蓝色同心预览 + 距离手柄（截图 135）。
- 产品切片：圆种子允许（自身单成员链）；同心圆 R±d（外 +/内 −，坍缩拒收）
  + coincident(center)+radius；预览画圆；单成员弧 radius 约束改用实际 R−d
  （修潜伏 bug）；量距初值保留 0.1 mm。
- 验证：偏移单测 16/16；真栈 `e2e/sketch-offset-circle.spec.ts` 2 passed
  （R10 → 0.005 m → R15 → undo）；web 1760/1760。

### 批次 74（2026-11-13，草图飞菜单全量盘点）

- live 证据：逐钮展开 11 个飞菜单（136-flyout-*）：线=线/中点线；圆=中心点
  圆/3 点圆/椭圆；圆弧=3 点/相切/圆心/椭圆弧/圆锥；样条=样条/Bezier/控制点；
  使用=使用/交点；圆角=圆角/倒角；偏移=偏移/槽；DXF=DXF/插入图像。
- 产品：全部变体按 live 顺序呈现；圆锥从样条飞菜单移到圆弧飞菜单并改名
  「圆锥」；8 个未实现变体登记 gated 引导（集合 34→42），点击不写数据。
- 验证：capabilities/Ribbon/SketchDialog 285 passed；web 1784/1784；
  tsc/lint 绿。

### 批次 75（2026-11-13，草图倒角）

- live 证据：圆角 ▾ 第二项「倒角」；点击矩形角点立即生成倒角线 + 可编辑 0.5
  距离尺寸、角点保留标记（截图 136/138）。
- 产品切片：`Sketch.Chamfer` + `chamferSketchCorner`（两线回缩 + 连接线 +
  角点 + coincident×2 + distance×2；默认 5，与草图圆角同口径）；直线-直线
  角点首切片；能力 gated→full（gated 41）。
- 验证：fillet 单测 17/17；真栈 `e2e/sketch-chamfer.spec.ts` 2 passed；
  web 1784/1784。

## 6. 风险与门禁

- **登录/会话**：账号密码不入库；会话失效即停批，请用户重新登录。
- **复制配额/文档所有权**：副本只建在专用文件夹；重复运行必须复用映射。
- **UI 变化**：Onshape DOM 可能更新；选择器集中在 `tools/lib/onshape-ui.mjs`，
  失败时截图并停批，不盲改。
- **草图精度**：UI 尺寸/约束可能不完整；approx 必须显式，先用几何形状与
  体数验证 BRepCore，后续再补严格对比。
- **P0**：仍走 FeatureOp/标准事务；不改公开原文档；不引入第二套建模管道。
- **提交**：只提交代码/脱敏文档；原始截图/坐标/副本 id 留私有仓。

## 7. 交付指标

- 新增 `approx` 示例数、逐例树/体数/体积偏差。
- 由 live UI 证据覆盖的特征类型/草图实体/约束统计。
- 因产品能力或内核阻塞的 feature 清单（用于 B5/B7 优先级）。
- 至少 1 个 live 示例完成“复制→采集→建 Part→验证→证据”闭环后，再扩批。
