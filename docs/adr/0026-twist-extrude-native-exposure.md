# ADR-0026 — twistExtrude, op29 SweepPath twist exposure, and the ellipse residual

- 状态：Proposed（Phase 0 决策；实现属 Phase 3/4，本 ADR 不含产品/native 代码）
- 日期：2026-12-04
- 关联：approved product design `2026-12-04-product-capability-wave-design.md` §4.3、
  plan `2026-12-04-product-capability-wave.md` Tasks 0.3 / 3.1-3.3 / 4.2-4.3；
  ADR-0021（ACIS 暴露协议与许可边界）
- 影响仓：`luban-cad/packages/shared`、`luban-cad/packages/editor`、私有
  `luban-backend`（feature registry/evaluator）、私有 `imodel-native`
  （op29 SweepPath / BodyFromSweep 几何）、私有 `test-data`（adapter）
- 先例：P0-04（先 ADR）、P0-05（单一建模/编辑管道）、P0-07（shared 唯一契约 +
  同批发布）、P0-08（native 源码 + NativeLibrary.ts + ctest + 下游回归 +
  provenance）、P0-09（ACIS Modeler + Polyhedra 许可边界）

## 1. 背景与已验证现状

### 1.1 产品缺口

156 个 `unsupported_method:placeSketch` first-blocker 不是单一能力：

```text
cq.Workplane("XY")
  .placeSketch(cq.Sketch().circle(...).face(arc, mode="s").face(rotated_arc, mode="s").clean())
  .twistExtrude(distance, angleDegrees)
  .cut(<nested union/cut/loft tool>)
```

- `Sketch.face(..., mode="s")` 是 **subtract**，不是 union；复合草图是
  circle-minus-lobes。
- 末尾 cut 的 tool 内还有 nested union/cut/loft；adapter 目前拒收嵌套
  boolean operand。
- 产品没有 `twistExtrude` feature type，也没有对应 shared DTO/registry/
  evaluator；CadQuery `twistExtrude` 走 `Solid.extrudeLinearWithRotation`
  （straight spine + auxiliary helical spine + inner-wire subtract）。

因此 `+156` 必须同时具备：composite sketch（adapter）、twistExtrude
（product + native）、nested boolean operand（adapter）。三者缺一不可，不能
用 composite sketch 单独宣称 156。

### 1.2 Native/TS 现状（本 ADR 的行为级结论）

以下为 Phase 0 对私有 native/公共 TS 源码的核对结论；逐行源码证据只允许
留在私有 `imodel-native` 仓（见 `docs/architecture/` 的 native note），不复制
到公开仓：

- 公共 `luban-cad/packages/editor/common/src/EditorBuiltInIpc.ts` 的
  `SweepPathProps` 已有 `twistAngle?: AngleProps`，并由
  `luban-cad/packages/editor/backend/src/EditBuiltInCommand.ts` 的
  `sweepAlongPath` 映射到 op29 `OperationType.SweepPath`。
  这是标准编辑管道的既有公开面。
- 私有 native `PSBRepOperation.h` 定义 op29 `SweepPath`；`PSBRepEdit.cpp` 的
  `sweepAlongPath` 解析 `twistAngle` 并传给 `AcisCreate::BodyFromSweep`。
- 私有 native `AcisCreate::BodyFromSweep` 的签名已有 `twistAngle` 参数，但当前
  实现只用 station copy + minimal-twist station frame + `api_skin_wires`，
  **没有消费 `twistAngle`**；没有 aux-spine 旋转；inner wire 语义也未实现
  （单 wire profile 前提）。这是本 ADR 要消除的“参数存在但几何未接线”。
- `PSBRepCreate.cpp` 的 create op `Sweep=8` 调用 `BodyFromSweep` 时传
  `nullptr` twist；它 **不是** op29。计划文本中 “op29 … wired through
  PSBRepCreate” 与代码事实不符：op29 的 dispatch 在 `PSBRepEdit.cpp`
  （`sweepAlongPath`），`PSBRepCreate.cpp` 是 create op 8。本 ADR 以代码事实
  为准，不伪造“PSBRepCreate 已接线”。
- 公共 TS `BRepGeometryOperation`（`itwinjs-core/core/common/src/geometry/ElementGeometry.ts`）
  只有 create op `Sweep=8`/`Loft=9`，无 twist 参数；`BRepGeometryCreate.parameters`
  也没有 sweep props。twist 不应通过 create op 8 的“or equivalent”扩展实现。

### 1.3 版本现状

- 实际 `LubanFeatureRpcInterface.interfaceVersion` = **`"1.85.0"`**
  （`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`）；
  `LubanRpcInterface` = `"1.1.0"`。
- 计划中的 Phase 1/2/3 目标 `1.86.0`/`1.87.0`/`1.88.0` 是在该实际值上的顺序
  bump；Phase 4 ellipse 的 `1.89.0` 只在“实现”分支使用。
- 私有 `luban-backend/CLAUDE.md`（`1.26.0`）与公开根 `CLAUDE.md`（`1.32.0`）
  是过期引用；不得作为版本基线。公开接口冻结矩阵的 `1.85.0` 与源码一致。

## 2. 决策

### 2.1 Native API pin：op29 SweepPath 是唯一 twist 通道

- **唯一通道 = 既有 op29 `SweepPath` 的 `twistAngle`**。不新增 op、不改 op
  号、不新增第二套 sweep 几何通道，也不接受 “or equivalent”。
- 产品侧通过标准 carrier 编辑通道调用：
  `SolidModelingCommand.sweepAlongPath(carrierId, { path, twistAngle, keepPath: false }, { wantGeometry: true })`，
  与既有 revolve 的 `spinFaces(carrierId, ...)` carrier 纪律一致。
  - `carrierId` 是 FeatureOp 的 carrier/feature 元素；profile 来自该元素的
    几何流。
  - `path` 是事务内临时物化的直线/aux path 曲线元素；`keepPath: false`，
    不持久化为模型几何。
  - 全过程在标准 FeatureOp 事务内，可撤销；不建立第二套建模 API。
- create op `BRepGeometryOperation.Sweep=8` **不接线 twist**。它的
  `PSBRepCreate.cpp` case Sweep 仍传 `nullptr`；若未来要把 twist 加进
  create 通道，那是另一项需要单独 ADR 的公共 TS/native 契约变更，不属于
  本 ADR。
- 不改 `SolidKernel.h` 的 `BodyFromSweep` 签名（`twistAngle` 已存在），也不改
  op29 的编号/结构；因此 `SolidKernel.h`（111 导出）与 `PSBRepOperation.h`
  （op 0–36，共 37 项）冻结面预期不变。若实现必须改 header/签名/op 号，停止并
  另立 ADR + 更新 interface-freeze hash，不得静默改。
- 计划文本的 “through PSBRepCreate” 按 §1.2 更正为 “through op29
  SweepPath (`PSBRepEdit.cpp` dispatch)”；这是本 ADR 记录的 Phase 0 勘误，
  不是新决策。

### 2.2 `AcisCreate::BodyFromSweep` 必须实现真实几何

只把 `twistAngle` 指针传进 `BodyFromSweep` 不算接线；以下语义必须实现并由
native ctest 证明：

1. **Station rotation**：每个 station 的 profile copy 绕该 station 的 path
   tangent 旋转 `twistAngle * s_i / L`（`s_i` 为弧长，`L` 为总长；右手正向；
   符号保留；`|twistAngle| > 360°` 合法，允许多圈）。
2. **Auxiliary spine**：CadQuery `extrudeLinearWithRotation` 的站架以 straight
   spine + auxiliary helical spine 为锚；profile 的旋转中心是 aux-spine 点，
   不是世界原点或 path 中心线。实现必须体现 aux-spine，不得只做
   rotate-each-station-and-fuse。
3. **Inner-wire subtract**：profile 含 inner wire/hole 时，分别 sweep outer 与
   inner wires，并从 outer swept body 减去 inner swept body；不得拒收孔洞，
   也不得静默丢孔。hollow/inner-wire ctest 必须给出空心体积证据。
4. **End caps**：首末站 caps 保持平面；末站 cap 是旋转后的 profile 平面；
   实体方向/法向正确；twist 符号改变必须改变体积/质心/bbox 的预期方向。
5. **Zero twist**：`twistAngle == 0` 必须与无 twist 的直线扫掠基线几何一致。
6. **Parsing**：op29 `sweepAlongPath` 的现有参数解析必须修正（`createSheet`
   读错值、`scale` 的 `IsBoolean` 检查、`twistAngle` 缺省/0/NaN 判定），
   并只对明确存在的 `twistAngle` 传入指针；0 度可按“无 twist”省略。
7. **Not in this slice**：`alignParallel`/`lockDirection`/`scale`/`scalePoint`
   不在 twist 产品路径中使用；产品不得发送它们；native 仍可保留其他调用者
   的既有语义，但不得让 twist 结果依赖未接线的参数。

### 2.3 `twistExtrude` 产品契约

新增 feature type `twistExtrude`（shared `LubanFeatureType`、`FeatureParams`、
registry schema、evaluator、form fields；穷举测试）：

```ts
export interface TwistExtrudeParams {
  sketchId: string;
  regions?: number[];        // region indices; default [0]
  regionIndex?: number;      // deprecated single-region shorthand; mutually exclusive with regions
  distance: number;          // > 0, along the sketch plane normal
  twistAngleDeg: number;     // degrees; sign preserved; any finite value, |value| may exceed 360
  combine?: "new" | "add" | "remove"; // default "new"
}
```

- **combine 默认 `"new"`**：156 的 twistExtrude 是首体；独立 body，不与上游
  fuse。`combine:"new"` 必须被四个 new-body 谓词（`FeatureEngine.isNewBodyParams`/
  `isNewBodyRow`、`FeatureService.isNewBodyInsert`/`isNewBodyJson`）识别，否则
  `booleanBodies`/tool-body 消费看不到独立体。
- **parented `add`**：要求有上游 body（单 body 链语义，无 `mergeScope` v1）；
  twisted body 与上游 Unite。无上游时 fail closed，不静默当 `new`。
- **parented `remove`**：要求有上游 body；twisted body 从上游 Subtract。无
  上游时 fail closed。
- `regions`/`regionIndex` 与 extrude/revolve 同语义：`regions` 多选优先，
  `regionIndex` 为弃用单面域简写，二者同给拒收；缺省 `[0]`。
- `distance <= 0` 拒收；`twistAngleDeg` 必须有限；0 度 = 无 twist；
  度→native 弧度换算为 `deg * Math.PI / 180`，以 `AngleProps.radians` 传给
  `sweepAlongPath`；不静默 clamp 到 ±360。
- 首版只产 SOLID；不做 sheet/thin/双向/scale/lockDirection/alignParallel。
- 旧载荷：新 feature type 是 additive，旧库无 `twistExtrude` 行；旧后端遇到
  未知 feature type 明确拒收（`UnknownFeatureTypeError`），不做静默降级。

### 2.4 Composite sketch 与 nested boolean（Phase 3 依赖）

- adapter 必须把 `Sketch().circle(...).face(arc, mode="s").face(rotated_arc,
  mode="s")` 物化为 **circle-minus-lobes**（面域/ParityRegion 语义），不是
  naive multi-loop union。
- 末尾 cut tool 的 nested union/cut/loft operand 是独立 adapter 能力；首版
  只支持已证明的组合，未支持形态 fail closed 并登记
  `residual:unsupported_nesting`/`residual:nested_multiple`；不得用近似几何
  冒充 +156。
- loft/sweep tool-body precheck 复用 Phase 1/2 分支；nested-specific 只加回归
  测试。
- 156 的 map/residual 只在 composite sketch + twistExtrude + nested boolean
  三者都完成后报告；任一未完成不得宣称该能力。

### 2.5 44 个 ellipse loft operand：fail-closed residual

- **决策：fail closed，不实现 ellipse sketch entity。** 44 个
  ellipse-section loft operand 记为 `known_residual`，residual code =
  `residual:ellipse`；不静默近似为圆/多边形/样条，不计入 Phase 1/2/3 mapped。
- 为什么 fail closed：
  - 产品 `SketchEntityDto` 没有 ellipse；新增 ellipse 需要 shared DTO、
    `SketchWireNormalizer`/面域、solver/约束边界、registry/evaluator、adapter
    handler、真 ACIS 几何与 UI 显示，是一个跨层能力，不是 loft 的小修。
  - 44 是 ellipse-section loft operand 数；在 frozen corpus 中它一一对应
    44 个 affected case ID（每个 case 一个 ellipse-section loft operand），
    这些 case 内共有 272 个 `.ellipse()` 调用（与全局 BenchCAD 静态扫描的
    272 一致）。272 是调用数，不是 case 数，也不是可加 gain。
- **精确 affected case IDs（已枚举）**：从 frozen 0.18.0 triage 的 403 个
  loft case 取 `source_id`/`source_sha256`，与 frozen BenchCAD code shard
  (`code_gen-00000..00017-of-00018.parquet`) 的 `stem` 匹配；403/403 的
  code SHA-256 与 triage `source_sha256` 一致。扫描 `.ellipse(` 调用；恰好
  44 个 case 命中（全部为 `propeller_*`），见 Appendix A。Phase 4 manifest
  （Task 0.4）必须把这 44 个 ID 全部列入 `known_residual_ids`，不得只写
  operand 数；`residual:ellipse` 只能用于这 44 个 ID；Phase 1/2/3 的任何
  target/residual/mapped 集合都不得包含它们（`owner_phase=4`）。
- 该枚举使用 0.18.0 triage 的 `source_sha256`/`source_id` 与 frozen
  shards 逐 case 对齐（403/403 loft 源哈希一致，44/44 ellipse 源哈希一致）；
  Task 0.4 仍需把结果写入 ledger/manifest 并做 SHA 冻结。若 freeze 时发现
  source 或 triage revision 不同，以冻结的 0.18.0 源重新扫描，不得沿用本
  ADR 的列表而不校验。
- **计数纪律**：这 44 个 ID 是 403 个 loft first-blocker 的子集，不与
  403/1,504 相加；它们只作为 `owner_phase=4` 的 residual 行存在。
- **182 `makeTorus` call 是独立的 downstream 子缺口**：不在本 ADR 的 44 个
  ellipse case 内，也不与 272 个 `.ellipse()` 调用相加；其 affected case IDs
  由 Phase 1 manifest 的 `residual:downstream_torus` 单独记录。
- 如果后续决定实现 ellipse：shared `1.89.0`、ellipse DTO/region/normalizer/
  evaluator/adapter/真 ACIS；且必须按 manifest revision policy（registered
  code、外部 sign-off、old/new SHA、moved_ids、ledger 更新）把 ID 从
  `known_residual` 移到 target；不得在实现中新建第五个 manifest。

### 2.6 版本与迁移

- Phase 3：`twistExtrude` feature type + `TwistExtrudeParams` + registry/
  evaluator + editor carrier 调用，shared **`1.88.0`**（在 Phase 1 `1.86.0`
  与 Phase 2 `1.87.0` 之后）。
- Phase 4 ellipse：只有“implement”分支才用 **`1.89.0`**；本 ADR 选 fail
  closed，因此 **不消费 1.89.0**，不做 silent bump。
- 迁移：新 feature type 是 additive；旧 params/旧库不变。旧后端遇到
  `twistExtrude` 明确拒收。native 改动无数据迁移；op29 参数面不变。
- 发布列车：shared -> editor（如导出面变化）-> backend -> web 同批；
  interface-freeze 矩阵/`NativeLibrary.ts`/native freeze 清单同 PR 更新。

## 3. 备选方案与拒绝理由

| 方案 | 拒绝理由 |
|---|---|
| 用 create op `Sweep=8` 加 twist 参数 | 需要改公共 `BRepGeometryCreate.parameters`/TS enum/PSBRepCreate 签名，是另一项公共契约变更；计划已 pin op29，禁止 “or equivalent”。 |
| 只把 `twistAngle` 指针传进 `BodyFromSweep` | 参数存在不等于几何；会重复当前“忽略 twist”的假接线。必须实现 station rotation/aux-spine/inner-wire。 |
| 用 rotate-each-region-and-fuse 近似 | 与 CadQuery `extrudeLinearWithRotation` 语义不符（aux-spine/inner-wire），是静默近似，禁止。 |
| 用一系列薄拉伸/loft 近似 twist | 源保真损失、feature 数爆炸、无法验收；拒绝。 |
| 用 composite sketch 单独完成 156 | 156 还需要 twist 与 nested boolean；单独 composite 无法达到。 |
| 实现 ellipse sketch entity | 跨 shared/solver/normalizer/evaluator/adapter/UI 的大能力；44 operand 是子缺口；本波 fail closed 并把精确 ID 冻结为 residual。 |
| 静默把 ellipse 当圆/样条 | 几何错误；禁止。 |

## 4. 后果

- 正向：twist 走既有 op29 + 标准 carrier 编辑管道，不新增 op/第二建模 API；
  产品/native 的行为边界清晰，可用 ctest 证明真实几何。
- 成本：native `BodyFromSweep` 语义实现 + ctest + 下游替换回归；产品新
  feature type/registry/evaluator；adapter composite/nested/twist 三能力；
  editor 的 `SweepPathProps.twistAngle` 已有面只需消费，不新增第二套 IPC。
- 风险：op29 parsing 既有缺陷、aux-spine 语义理解偏差、inner-wire 失效、
  native header/op 号意外变更。缓解：§2.2 的 ctest 清单、interface-freeze
  比对、下游 `copy-native.ps1` + `using dev build from` 回归、禁止静默
  approximation。
- 156 的 gain 只有在三能力都完成后才可报告；否则按 unique mapped/residual
  IDs 报告，不把 156 当承诺。

## 5. 测试 / 证据计划

### 5.1 Native ctest（必须）

- `twistAngle` 正/负号：体积/bbox/质心变化方向符合预期。
- `|twistAngle| > 360°`：多圈 twist，几何有效。
- hollow/inner-wire：外/内 wire sweep + subtract，空心体积与 bbox。
- zero twist：与无 twist 直线扫掠基线一致。
- aux-spine/旋转中心：profile origin 偏离 path 轴时的几何断言。
- 失败/回滚：无效 profile/path、自交、kernel 失败时无半成品。
- op29 parsing：`twistAngle` 缺省/0/NaN、`createSheet`/`scale` 检查修正。
- 确定性：同输入重复运行一致；ctest 命令与 preset 记录在 provenance。

### 5.2 产品/契约

- shared：`twistExtrude` 类型/参数/枚举穷举；`combine` 默认 `"new"`；
  度→弧度；`regions`/`regionIndex` 互斥；旧 payload 未知类型拒收。
- registry/evaluator：first-body twist、holes/regions、angle sign/>360、
  combine new/add/remove（含无上游 fail closed）、suppressed/freeze/poison、
  undo/redo、冷重开。
- 四个 new-body 谓词识别 `combine:"new"`；`booleanBodies` 消费独立体。
- adapter：composite circle-minus-lobes（subtract，不是 union）、nested
  union/cut/loft、twist 映射、unsupported nesting fail closed、old-mapped
  gate lost 0 / normalized `[]`。
- 真 ACIS：body count/bodyKey + volume/area relative `1e-6`、centroid/bbox
  absolute `1e-6 mm` against CadQuery for exact forms; hollow/inner-wire sample;
  `>=10` per form in Phase 3 acceptance.

### 5.3 Native provenance / downstream

- 源码 + `NativeLibrary.ts` 同步（本 ADR 预期无签名变更；若变更则同 PR）。
- `imodel-native` ctest（CMake preset）-> `luban-backend/scripts/copy-native.ps1`
  -> MS 真栈回归 -> 启动日志 `using dev build from`。
- provenance：source commit、preset、ctest 结果、downstream commit；
  `docs/architecture/interface-freeze.json` 仅在 header/接口变更时更新。
- 公开仓不复制 native 源码级证据；私有 native note 记录逐行状态。

## 6. 回滚

- 产品先关闭 `twistExtrude` capability gate / 停止发射；已落库
  `twistExtrude` 行在旧后端是未知 feature type，明确拒收，不做静默降级。
- native 回滚：恢复 `BodyFromSweep` 旧实现；op29 仍接受 `twistAngle` 但忽略
  时，产品必须已关闭 twist，避免“参数在、几何不对”的假成功。
- shared/editor 回滚：`twistExtrude` 是 additive 新类型；移除注册即回到旧
  能力面；无数据迁移。
- 发布门：native ctest + 下游替换回归 + shared/backend/web 同批 +
  `verify-stack`；未跑下游不得宣布完成。

## 7. AIRR / P0 对照

| 规则 | 本 ADR 口径 |
|---|---|
| P0-04 先论证后编码 | 本 ADR + approved spec/plan；Phase 0 不写代码 |
| P0-05 单一建模/编辑管道 | twist 走标准 op29 carrier 编辑通道；FeatureOp 事务；不建第二 API |
| P0-06 单一数据源 | `params` 是唯一事实源；twist 结果写回 carrier；不持久化派生几何 |
| P0-07 契约唯一/版本 | shared `1.88.0`；公开/私有同批；公开仓不出现 native 源码证据 |
| P0-08 native 最小可追溯 | 源码 + NativeLibrary.ts + ctest + 下游回归 + provenance；只一个 canonical checkout |
| P0-09 内核/许可 | ACIS Modeler + Polyhedra；不接 InterOp/healing/STEP；TrueForm 不冒充 |
| P0-10 可撤销/HITL | 标准 FeatureOp 事务；twist 无不可逆新 op |

复用矩阵：复用 op29 SweepPath、editor `SweepPathProps.twistAngle`、标准
carrier 通道、`BodyFromSweep` 的 path CurveVector 接受面、ACIS skin/sweep；
不新建 sweep 原语或第二套 composite/nested 通道。参考实现（CadQuery
`extrudeLinearWithRotation`）只作为行为规格。

## 8. No-delivery / parity / 10w / TrueForm 声明

本 ADR 不做 delivery、parity、10w 或 TrueForm 宣称。156 是 first-blocker
上界，不是承诺 gain；只有 composite sketch + twistExtrude + nested boolean
三能力都完成后，才报告 unique mapped/residual IDs。44 ellipse operand 与
182 `makeTorus` call 是子缺口，不是 case-ID 数；本 ADR 对其 fail closed。
ACIS 仅用授权 Modeler + Polyhedra；TrueForm 是长期内核方向，本 ADR 不接入、
不替换、不宣称。无近似几何冒充 strict/full。

## 9. 开放项 / 阻塞

1. **精确 ellipse case IDs 已枚举、待 Task 0.4 冻结**：44 个 case ID 见
   Appendix A（由 0.18.0 triage 的 403 个 loft `source_id` 与 frozen
   BenchCAD shards 的 `stem` 匹配、扫描 `.ellipse(` 得到；44 case / 272
   call）。Task 0.4 仍须把这 44 个 ID 写入 Phase 4 `known_residual_ids`
   并做 SHA/ledger 冻结；未冻结前不得在 Phase 1-3 报告中宣称 ellipse
   residual 已完成。
2. **计划勘误 / 需 plan owner 确认**：op29 的 dispatch 在 `PSBRepEdit.cpp`，
   不是 `PSBRepCreate.cpp`；create op 8 传 `nullptr`。本 ADR pin op29，产品走
   editor carrier 通道。若 plan owner 坚持 Global Constraint 的“PSBRepCreate
   必须接线”字面要求，则必须新增 create 通道的 sweep 参数（公共
   `BRepGeometryCreate.parameters`/`SweepProps.twistAngle` + `PSBRepCreate.cpp`
   接线），这是一项新的公共 TS/native 契约变更，需另立 ADR；它不能与 op29
   pin 同时算作“既有 API”。在 plan owner 确认前，Phase 3 不得开始 native
   实现。
3. **Carrier/path 元素的具体生命周期**：临时 path 元素在 FeatureOp 事务内
   创建/删除，不持久化；实现时必须以 P0-05/P0-06 复核，若需要持久 helper
   元素则另立 ADR。
4. **Native header 变更**：本 ADR 预期不改 `SolidKernel.h`/`PSBRepOperation.h`
   签名/op 号；若实现发现必须改，停止并更新 interface-freeze + 新 ADR，
   不得静默改。
5. **版本引用**：实际 shared `1.85.0`；`1.26.0`/`1.32.0` 的 CLAUDE 引用是
   过期值，不得作为基线。
6. **Composite/nested 的精确残量**：只有 adapter 完成后才能报告；未支持
   nesting 必须 fail closed 并用注册 residual code，不得近似。

## Appendix A — ellipse-affected loft case IDs (44)

Derivation: frozen 0.18.0 triage `unsupported_boolean_tool:loft` rows (403);
match each row's `source_id` to the frozen BenchCAD code shard `stem`
(`code_gen-00000..00017-of-00018.parquet`); verify the code SHA-256 equals the
triage `source_sha256` (403/403 match); scan for `.ellipse(`. Exactly 44 cases
contain ellipse-section loft geometry (272 `.ellipse()` calls total; 44/44
source hashes verified). These IDs are the Phase 4 `known_residual_ids`
candidates with `residual:ellipse`; Task 0.4 freezes them in the manifest and
ledger.

```text
p1b2-cq-propeller_000192_s20260505
p1b2-cq-propeller_000599_s20260507
p1b2-cq-propeller_001568_s20260505
p1b2-cq-propeller_001722_s20260505
p1b2-cq-propeller_001725_s20260505
p1b2-cq-propeller_002969_s20260505
p1b2-cq-propeller_003211_s20260505
p1b2-cq-propeller_003547_s20260505
p1b2-cq-propeller_004100_s20260505
p1b2-cq-propeller_005050_s20260505
p1b2-cq-propeller_005104_s20260505
p1b2-cq-propeller_005368_s20260505
p1b2-cq-propeller_006102_s20260505
p1b2-cq-propeller_006117_s20260505
p1b2-cq-propeller_007254_s20260505
p1b2-cq-propeller_007421_s20260505
p1b2-cq-propeller_007969_s20260505
p1b2-cq-propeller_007992_s20260505
p1b2-cq-propeller_008132_s20260505
p1b2-cq-propeller_008708_s20260505
p1b2-cq-propeller_009358_s20260505
p1b2-cq-propeller_010023_s20260505
p1b2-cq-propeller_010477_s20260505
p1b2-cq-propeller_012810_s20260505
p1b2-cq-propeller_012885_s20260505
p1b2-cq-propeller_012910_s20260505
p1b2-cq-propeller_013289_s20260505
p1b2-cq-propeller_013517_s20260505
p1b2-cq-propeller_013561_s20260505
p1b2-cq-propeller_013631_s20260505
p1b2-cq-propeller_013700_s20260505
p1b2-cq-propeller_013720_s20260505
p1b2-cq-propeller_014041_s20260505
p1b2-cq-propeller_014718_s20260505
p1b2-cq-propeller_015746_s20260505
p1b2-cq-propeller_016260_s20260505
p1b2-cq-propeller_016905_s20260505
p1b2-cq-propeller_018405_s20260505
p1b2-cq-propeller_018642_s20260505
p1b2-cq-propeller_018698_s20260505
p1b2-cq-propeller_019009_s20260505
p1b2-cq-propeller_019490_s20260505
p1b2-cq-propeller_019551_s20260505
p1b2-cq-propeller_019623_s20260505
```
