# C4 v1→v2 草图迁移盘点与计划（2026-12-09）

> **状态：Proposed；非批准、非实现授权、非迁移执行、非完成、非能力 full、非 1:1、
> 非 Gate/Stage/release 证据。**
> 本文件只做只读盘点与计划；不修改产品代码/契约/默认值，不执行任何数据迁移，
> 不移动/删除既有文档，不 commit/push。
>
> **2026-12-09 实现追加**：private modeling-server 已按本盘点实现 default-off
> classifier/report/commit/rollback CLI（synthetic fixtures，18/18 targeted；
> 私有全量 4439 pass + 1 expected + 24 skipped）；未执行真实迁移、无 RPC/Web/
> 真栈/release。证据 `C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。
>
> 对应任务：public task #32（C4 v1→v2 草图迁移盘点/计划）。
>
> 依据：
> - `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（C0–C5、
>   §C4、X-30 扩展、O-01..O-10；本文件只细化 C4，不改变该图的结论）
> - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`
> - `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
> - `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
>   （§3.6 共享顶点、§4 迁移规则/映射表/nearest-point 重放/事务回滚）
> - `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
>   （D-21.7 双读、D-21.8 迁移哈希、D-21.9 事务、D-21.10 下游硬门）
> - `docs/architecture/AIRR-P1A-S4-MIGRATION-2026-12-08.md`（S4M-A1..A11、
>   Approved (conditional)，条件 C1–C6，非实现授权）
> - `docs/architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`
>   （§7.6 M3 私有迁移类别级事实、§7.8 X-30/X-32）
> - `docs/architecture/EXCEPTIONS.md`（X-30 recreate-only；X-32 CLI/staged 残余）
> - 公共 shared 契约源码（`LubanFeatureRpcInterface.ts`、`sketch-ir.ts`、
>   `v2-fields.ts`）与公共测试
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：v1 已退役/已只读；v2 已全量/对等/full；任何迁移已执行/已完成；
> X-30 扩展已登记生效；任何能力/契约/Gate/Stage/release 变化。M3 私有事实只按
> 类别级引用；本文件不写私有路径、源码、日志、密钥、用户数据或 native 证据。

---

## 0. 范围、基线与结论摘要

### 0.1 本文件回答什么

C4 的目标（cutover 图 §4 C4）：把 v1 数据从“产品事实”转为“已迁移/已重建/只读
历史”——

1. 已知/可访问的 v1 草图**100% 分类**：mappable / needs-review / recreate-only；
2. **可无损映射**的 v1 草图迁移到 v2，保留 legacy 快照/hash/报告/回滚；
3. **不可映射**的旧文档走 X-30 recreate-only（Owner 2026-12-09 扩展；登记动作在
   C4 执行时完成，本文件不修改 `EXCEPTIONS.md`）；
4. 迁移后下游特征仍可重建（依赖 C3 v2 output/Region 被真实特征消费）；
5. 旧 fixture、迁移报告、回放与回滚演练可核验。

本文件给出：逐实体/逐约束/逐尺寸/关系/外部引用/Region 的可映射性判定条件、
身份规则、分类器/报告 schema、事务/回滚/HITL、测试/fixture 计划与开放决策。
**它是 C4 的细化输入，不是执行单。**

### 0.2 现有基线（公共可见事实）

| 项 | 事实 | 证据（公共） |
|---|---|---|
| v1 设计面 | `SketchEntityDto` 5 kind（point/line/circle/arc/spline）；`SketchConstraintDto` 19 kind + `expression`/`driven`；局部 int id；inline `SketchPointDto`；`SketchRef` 5 形态；`SketchRegionDto` 面积降序下标；`SketchPlaneDto` 快照 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1530-1623` |
| v1 写/读 RPC | `insertSketch`/`updateSketch`（整表覆写）/`updateSketchConstraint`；`getSketch`/`listSketches`；`paramsVersion` 缺省/1 | 同上 `:1288-1300`、`:1921-1924` |
| v2 设计面 | `SketchDefinitionV2` 严格 parser；14 entity kind；16 手动约束 + **11 尺寸子族**（2026-12-10 注：新增 `conicRho`；原文 10 为 2026-12-09 快照）；显式顶点/角色/绑定；canonical `lbid_`；`paramsVersion:2` | `luban-cad/packages/shared/src/modeling/sketch-ir.ts:337-352`、`:893-1051`、`:3724-3776`、`:4114+` |
| v2 读/写 RPC | `getSketchDesign`/`applySketchEdit`（1.90.0 工作树；1.89.0 起引入；默认 off）；`idMap` 服务端分配；`sketch/not-v2`/`sketch/migration-required`/`sketch/format-unavailable`/`PARAMS_VERSION_UNSUPPORTED` 等稳定码 | `LubanFeatureRpcInterface.ts:1635-1827`、`:1926-1942` |
| v2 输出 | `SketchOutput`（entities/vertices/curves/regions/wires/validity），`RegionId`+`signature`，region 是派生输出非设计事实 | `sketch-ir.ts:7515-7586`；`rpc/v2-fields.ts:392-452` |
| 公共双读/迁移工具 | `createLegacySolvedSnapshot`（v1 params → 冻结快照 + `sourceParamsHash`）、`readSketchParams`（v1 快照 / v2 严格定义 / 高版本拒绝）、`classifyLegacySketchRef`（fail-closed 旧引用分类器） | `sketch-ir.ts:4496-4501`、`:4642-4693`、`:4851-4864`、`:6706-6870` |
| M3 私有迁移 | `SketchV2Migration`：StandaloneDb-only、显式 opt-in（`sketchV2:true`/CLI `--sketch-v2`）、sketch 阶段单事务、幂等、失败零写、dry-run/verify 只读；CLI 备份/manifest/staging 原子替换 | 类别级：`AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` §7.6/§7.8 |
| M3 已声明的未解析项 | `distance`（unsigned `minimumDistance` 契约）、`>2 coincident`、`length`、`offset`、`mirror`、`slotWidth`、`expression`、`slotMode`、裸实体最近点；externalRefs/projected、未知/不支持 kind、缺几何、重复 local id、退化 plane、`planeZ≠0` 且无 plane → unsupported/ambiguous/missing + legacy 只读 | 同上 §7.6 |
| 旧格式 | pre-M3 1.0.4 文档 `SCHEMA_PRE_M3_104_UNSUPPORTED`；X-30 已定 recreate-only（不构建 in-place repair） | `EXCEPTIONS.md` X-30；`AG1-B0` §7.8 |
| 迁移原子性 | `applyLubanCad104Migration` 顺序执行、非跨阶段 all-or-nothing；仅 CLI/staged（`--apply --backup`）为支持路径 | `EXCEPTIONS.md` X-32 |
| 迁移 AIRR | S4 迁移条件批准（C1–C6）；分类器/旧 fixture/报告/回滚未完成；v2 默认 off | `AIRR-P1A-S4-MIGRATION-2026-12-08.md` |

> 测试计数不写入本文件；现有公共测试见 §5.1。M3 事实只来自公开文档的类别级
> 记录，公共仓不能独立复核私有实现。公共仓**不存在** `SketchV2Migration` 迁移
> 服务代码；公共迁移相关资产仅为 shared 纯函数（`createLegacySolvedSnapshot`/
> `readSketchParams`/`classifyLegacySketchRef`）、v2 契约与文档记录。

### 0.3 结论摘要（不是执行结论）

1. **可无损迁移的核心面很窄但真实存在**：point/line/circle/arc（几何值可解析或
   可由 legacy solved snapshot 解码）+ coincident/horizontal/vertical/parallel/
   perpendicular/equal/concentric/midpoint/tangent/symmetric/fix + radius/diameter
   等尺寸子族；v2 schema 已定义，solver/display 覆盖须按 C2/C3 逐项证据（当前仅
   部分）；M3 已有私有切片。
2. **当前明确不可无损映射**：`distance`（v1 语义/符号无法在 v2 unsigned
   `minimumDistance` 下证明无损）、`length`（无精确子族）、`offset`（4-ref 组）、`mirror`、
   `slotWidth`/`slotMode`、`expression`、external refs/projected/pierce/use、
   无法证明的 spline、pre-M3 1.0.4 文档。这些按 C4 规则走 needs-review 或
   recreate-only；**不得降级迁移**。
3. **Region/output 不是“迁移设计”的一部分**：v2 region 是派生输出；迁移后由 C3
   extractor 重算。v1 下游 `regions:number[]`/`regionIndex` 是面积降序下标，
   **没有证据就不可映射**；需要重选，禁止 area/index/nearest 兜底。
4. **最大非代码阻塞是身份与关系语义**：v1 无顶点/约束持久身份、Slot/Mirror/
   Pattern/Transform 无持久 relation 语义、v2 shared-vertex/merge 仍是 Draft ADR。
   迁移不能“猜”这些语义，也不能在迁移时自动合并重合顶点（ADR-MAP-15 §3.6：
   merge 是编辑，不是迁移）。
5. **迁移是编辑单行道**：迁移后的 v2 行不能被 v1 工具编辑；C4 产品化只在 C2/C3
   对等 + 下游消费 + 产品读面就绪后开启（cutover 图 §C4/§8.2）。
6. **现在没有任何产品数据被迁移**；M3 仍是 StandaloneDb-only/显式 opt-in 的私有
   切片，分类器/报告/回滚未产品化。

### 0.4 术语（本文件口径）

| 术语 | 含义 |
|---|---|
| **mappable** | v1 设计可无损转为 v2 设计（几何、设计意图、约束/尺寸语义、绑定角色均可精确保留）；不是“产品已可用”——产品可用性另由 gates 表示。 |
| **needs-review** | 无损映射**只在某个未决策略/证据补齐后成立**（如表达式策略、side/role 歧义、plane/feature 关联、下游重选）；需要用户/Owner 确认或重选，不得自动写。 |
| **recreate-only** | 当前批准契约下不存在无损映射（或格式门直接拒绝）；旧文档只读，用户在 v2 中重建；不构建 in-place repair。 |
| **legacySolvedSnapshot** | v1 `Sketch.params` 的整体只读冻结快照（`kind:"legacySolvedSnapshot"`、`paramsVersion:1`、`sourceParamsHash`、`snapshot`）；不区分 authored/solved。 |
| **nominalSource** | 迁移解码出的名义值的标注：`"legacySolvedSnapshot"` 表示来自旧快照、非用户 authored；首次用户编辑后清除。 |
| **mapped/ambiguous/missing/unsupported** | ADR-MAP-15 §4.5 的迁移状态；`mapped` 才写 v2，其余保留 legacy 只读并要求重选。 |
| **legacyIdMap** | 旧 local int → 新稳定 ID/报告的证据映射；旧 int 不进入 v2 身份。 |

---

## 1. 逐实体 / 逐约束 / 工具派生数据可映射性

> 判定原则：**只有无损才叫 mappable**。任何“丢弃设计意图/关系/宽度/对称/表达式/
> 外部引用/样条语义”的降级都不是可映射，要么 needs-review（策略未决/证据不足），
> 要么 recreate-only。几何值缺失时只能用**迁移前** `legacySolvedSnapshot` 解码，
> 并打 `nominalSource:"legacySolvedSnapshot"`；不得把旧值声称为 authored。

### 1.1 实体（entity）逐 kind

| v1 kind | v2 目标 | 可映射条件 | 缺省分类 |
|---|---|---|---|
| `point` | `point`（geometry.position；一个 `point` 顶点） | `x/y` 有限；缺失时可由 legacy 快照唯一解码；`projected` 标记不存在 | mappable |
| `line` | `line`（start/end + 两个顶点） | `p1/p2` 为 inline `{x,y}` 或可唯一解析的 point 引用；端点角色可固定；无 projected | mappable（point 实体引用见 §1.2） |
| `circle` | `circle`（center + radius + 一个 center 顶点） | center 可解析；radius 有限（缺失时由旧快照解码）；无 projected | mappable |
| `arc` | `arc`（center/radius/startAngle/endAngle + center/start/end 顶点） | `sweepAngle` 可规范化为 `endAngle`（弧度、非零、有限）；radius/角度缺失时可由旧快照唯一解码；无 projected | mappable（歧义见下） |
| `spline`（4 controlPoints 三次 Bézier） | `bezier`（degree 3；controlPoint 0..3 + start/end） | 恰好 4 个有限 controlPoints；端点与 start/end 一致；periodic 不为真 | **needs-review**：ADR-MAP-15 §4.3/M3 定义映射，迁移服务可直接写 `SketchDefinitionV2`（不受 `applySketchEdit` 白名单限制），但 v2 编辑白名单无 `bezier`、v2 solver/显示/工具未覆盖（K02/C2.1）；C4 需裁决“先迁移后只读”还是 recreate-only |
| `spline`（fitPoints 为真源） | `fitSpline` | 能证明 fitPoints 为真值（非仅显示冗余）、非周期、点数在 v2 限制内 | **recreate-only/needs-review**：K02 fitSpline 精确求值未决；不得用 cubic/折线冒充 |
| `spline`（periodic/其它） | — | 无精确 v2 表示（当前） | recreate-only |
| `projected` 实体（任一 kind 带 `projected` 标记） | 带 `externalRefId` 的 v2 实体 | 外部引用可精确迁移（见 §1.6） | recreate-only（当前） |
| v1 DTO 之外的 kind | — | v1 parser 不会产生；若库中出现未知 kind | unsupported/recreate-only（fail-closed） |

补充规则：

- **inline 点不是实体**：v1 `SketchPointDto` 只占几何子元素；v2 必须升为显式
  `SketchVertex`（临时合成，见 §2.4）。点实体与 line 端点引用之间的“同点”关系
  必须由策略明确（吸收为同一顶点 vs 保留点实体 + coincidence）；当前无批准规则，
  含这种引用的草图为 **needs-review**。
- **arc 退化/歧义**：`sweepAngle` 为 0/±2π、`radius<=0`、角度非有限、start=end
  的弧 → needs-review/recreate-only；不得猜成整圆或反向弧。
- **construction**：v1 `construction:true` → v2 `class:"construction"`，可保留。
- **多义几何**：同一实体字段同时出现 inline 点与 point 引用、重复 local id、
  负半径等 → `unsupported`，不猜测。

### 1.2 约束（constraint）逐 kind

> v1 19 kind；v2 16 手动 catalog + 11 尺寸子族（2026-12-10 注：含 `conicRho`；
> 原文 10 为 2026-12-09 快照）。表中“v2 目标”是**契约映射**；
> 是否可产品化还受 solver/工具/显示覆盖影响（§1.4 gates）。

| v1 kind | v2 目标 | 可映射条件 | 缺省分类 |
|---|---|---|---|
| `coincident` | `coincident`（2+ bindings，pairs） | 引用可解析为 v2 entity/vertex binding；`>2 refs` 的折叠语义无法证明 | mappable（≤2）；`>2` needs-review（M3 保持 unresolved） |
| `horizontal` | `horizontal` | 实体或两端点可解析 | mappable |
| `vertical` | `vertical` | 同上 | mappable |
| `parallel` | `parallel` | 两个 line 实体可解析 | mappable |
| `perpendicular` | `perpendicular` | 同上 | mappable |
| `equal` | `equal` | 两实体同型可解析 | mappable |
| `concentric` | `concentric` | 两圆/弧 center 可解析 | mappable |
| `midpoint` | `midpoint` | 2–3 bindings 可解析 | mappable |
| `tangent` | `tangent`（G1） | 两实体 + 切点/角色可唯一确定；不得把 tangent 映射成 normal | mappable（side/role 歧义 → needs-review） |
| `symmetric` | `symmetric`（3 bindings） | 对称轴与两实体可解析 | mappable |
| `fixed` | `fix`（1 binding） | 单实体或 origin 可解析 | mappable |
| `radius` | `dimension` 子族 `radius` | 恰一圆/弧；`value` 有限（缺失时由旧快照解码）；driving/driven 保留 | mappable |
| `diameter` | `dimension` 子族 `diameter` | 恰一圆/弧；同上 | mappable |
| `angle` | `dimension` 子族 `angle` | 两线；`value` 弧度有限；**branch（acute/obtuse/directed）** 需从旧快照/方向证据唯一确定 | mappable 或 needs-review（branch 歧义） |
| `distance` | 候选 `dimension` 子族 `minimumDistance` | v2 `minimumDistance` 是**无符号**契约；v1 语义/符号不能证明无损 | **needs-review/未决**：M3 刻意 unresolved；需 Owner/ARB 裁决 signed 表示或保持 recreate-only |
| `length` | 无精确子族 | 仅当能唯一表达为 `minimumDistance`（且该策略获批） | needs-review/recreate-only（M3 unresolved） |
| `offset` | 无 v2 kind | v1 offset 是 4-ref 组（offsetA/masterA/offsetB/masterB，value）；重构为 parallel+distance 会改变约束分组/计数 | recreate-only（当前；ADR-MAP-15：constructor group 或 unresolved） |
| `mirror` | 无 v2 kind（relation ADR Draft） | 需要 v2 Mirror relation + 稳定实例 ID；旧独立副本不自动转关系 | recreate-only（当前） |
| `slotWidth`（含 `slotMode`） | 无 v2 kind（Slot relation blocked；width binding 未实现） | 槽宽度/中线组/环带语义无法表达 | recreate-only（当前） |
| `driven:true` | `dimension.driving=false` | 仅当该尺寸本身可映射；求解器不得自动翻转 | 随父尺寸 |
| `expression` | 无 v2 字段（`ExprWithUnits`+`EvalResult` 未实现） | 不评估、不降级、不回退 0；Owner O-06 未决 | **needs-review**（策略未决）→ 未决前不得迁移含表达式的草图 |
| `value` | `Quantity`（canonical mm/rad） | 有限、量纲相符；缺失时只能由旧快照解码 | 随父尺寸；非有限 → unresolved |
| tolerance | v1 无 | 无迁移对象 | n/a |

补充规则：

- **v2-only 手动约束**（`curvature`/`flow`/`normal`/`pierce`）在 v1 DTO 中不存在；
  v1 的 external `pierce` 是外部引用派生，不是 v2 `pierce` 约束（§1.6）。
- **约束 origin**：v1 无 origin 概念；v2 必填 `origin`。普通迁移写 `origin:"user"`；
  只有 ADR-MAP-15 允许的 constructor group 才能写 `"constructor"`，且必须有明确
  构造规则/报告；不得把无法表达的 offset/mirror 包成 constructor 冒充可映射。
- **绑定形态**：v1 `SketchRef` 数字 / `{entity,part}` / `{entity,part:"point"|"handle",index}`
  / `{origin:true}` → v2 entity/vertex/origin binding（§2.4）；side/role 必须由
  一次性 nearest-point 重放唯一确定，否则 unresolved。
- **约束基数/类型**必须由 v2 catalog 校验（如 `fix` 1、`symmetric` 3、`angle` 2 线）；
  任何不满足 → needs-review/recreate-only，不得放宽 v2 校验。

### 1.3 尺寸（dimension）与表达式/driven

| 维度 | 规则 |
|---|---|
| v2 10 子族 | horizontal / vertical / minimumDistance / angle / diameter / radius / arcLength / splinePoint / sketchToPlane / centerline；各有 binding shape/count、branch/tolerance 适用性 |
| v1 对应 | v1 只有 radius/diameter/angle/distance/length 类尺寸；v1 `length`、`distance` 无精确子族（见 §1.2） |
| driving/driven | v1 `driven` → v2 `dimension.driving` 显式布尔；driven 尺寸不送求解器；**求解器不得自动翻转** |
| 表达式 | v1 `expression?: string`（仅 length/distance/radius/diameter/angle/slotWidth）**无 v2 字段**；不得求值后静默丢弃表达式、也不得保留字符串字段（v2 未知键 fail-closed）；Owner O-06 未决前含表达式草图不得迁移 |
| tolerance | v1 无建模 Tolerance；v2 tolerance 仅建模/标注元数据，不适用子族拒绝；迁移不得凭空生成 |
| 值来源 | 迁移可以写由旧快照解码的 nominal，但必须 `nominalSource:"legacySolvedSnapshot"` + `migration` 证据；不声称 authored；首次用户编辑清除标记 |

### 1.4 工具派生数据：Slot / Mirror / Pattern / Transform

| 数据 | v1 持久形态 | v2 目标 | 判定 |
|---|---|---|---|
| **Slot** | 独立几何副本 + `slotWidth` 约束（`slotMode:"concentric" / "ring"`，refs 3/3N，value 宽度）± diameter/coincident 等 | v2 Slot relation（centerline groups/width/linear-diameter/cap/ring、relation-owned 生成实体、width dimension binding）——**ADR Draft，Slot blocked** | **recreate-only**（当前）；旧副本不自动转 relation、不得丢宽度语义 |
| **Mirror** | 独立几何副本 + `mirror` 约束（refs `[source, mirrored, axis]`） | v2 Mirror relation + 稳定实例 ID/skip——**ADR Draft，未实现** | **recreate-only**（当前）；不得把副本当普通实体迁移后声称“镜像仍可编辑” |
| **Pattern** | 纯几何副本（无持久 relation 字段；工具一次算好实体/约束） | v2 editRelations/pattern relation 未实现 | 按**实体级**分类：若副本实体/约束均可映射，可迁移几何；报告必须注明“relation 语义从未持久化，迁移只保留几何，不构成 v2 pattern relation”——不得标 full/关系对等 |
| **Transform** | 纯几何副本（移动/旋转/缩放已烘焙） | v2 Transform relation 未实现 | 同 Pattern：实体级可映射时迁移几何，不声称 relation |

> 说明：Pattern/Transform 的“设计意图丢失”不是迁移造成的——v1 数据里从未存在
> relation；但 C4 报告必须诚实标注，用户不得误以为迁移后仍能参数化编辑阵列/变换。
> 若 Owner 要求“关系语义可编辑”才算迁移成功，则两者也应归 recreate-only。

### 1.5 外部引用 / projected / pierce / use

| v1 形态 | 内容 | v2 目标 | 判定 |
|---|---|---|---|
| `SketchExternalReferenceDto` | `id`（草图内引用 id）、`kind`（project/projectEndpoint/pierce/intersect/silhouette）、`source`（sketchEntity/bodyEdge/bodyFace）、`entityIds[]`、`localEntityId?`、`options?`、`construction?` | `SketchExternalRefV2`：`derivation`（project/intersect/use/import）、`source: PersistentRefV2 / QuerySpecV2`、pinned `sourceRevision`、`sourceConfig`、`resolutionState`、`entityToSource[]` | **recreate-only（当前）** |
| `SketchProjectedMarker` | 实体上的 `projected` 标记（source/refId/derivation/derived） | v2 `origin:"projected"` + `externalRefId` | 随 external refs：不可映射则整个草图 recreate-only |
| `SketchDto.projection` | 投影状态（ok/failed/failedRefIds/errors） | v2 resolutionState/诊断 | 只读状态，不迁移为设计事实 |
| `pierce` | v1 外部引用派生（可带 `localEntityId`） | v2 `pierce` 手动约束 + external binding | **recreate-only**：v2 external binding 在编辑首切片只读/空（D-21.3）；B-15-11 未开 |
| `use`（Onshape Use/投影边） | v1 外部引用 + 派生实体 | v2 derivation `use` + PersistentRefV2 | recreate-only（当前） |

具体阻塞：

1. `source.kind="sketchEntity"` 使用**另一张草图**的 local int；必须先迁移源草图并
   建立 legacyIdMap，才有稳定实体 ID；跨草图顺序/依赖必须记录，不得全局按 localId
   搜索。
2. `source.kind="bodyEdge"/"bodyFace"` 使用 `LubanTopologyId`（v1）；v2 需要
   `PersistentRefV2`（ADR-MAP-03/CH-Q1）；无法证明唯一映射 → unresolved。
3. v1 `entityIds` 是派生根实体 id 块（后端合成），不是稳定身份；v2 `entityToSource`
   是实体→源引用映射；转换需要证明每个派生根实体的角色（根/start/end/center）。
4. v2 `sourceRevision` 必须精确 pin；v1 `projection` 状态不提供可验证 revision。
5. 任何 projected/external 草图在 v2 输出中 `profileEligible=false`（未解析/引用），
   迁移后不会产生 Region；因此对下游特征也是不可用状态。

**结论**：在 v2 external binding/readiness 与 B-15-11 未完成前，含 external refs/
projected/pierce/use 的草图一律 recreate-only（只读保留 + 重建指引），不得“先迁移
几何、丢掉引用”。

### 1.6 平面（plane）与单位

| 项 | v1 | v2 | 判定 |
|---|---|---|---|
| 平面 | `SketchPlaneDto`：origin/normal/xDir 世界米制快照；`sourceFeatureId?`（cPlane 特征 id）；缺省 XY@z=0 | `SketchPlaneRefV2`：`PersistentRefV2`（plane）+ **必填** `resolvedFrame`（origin/xAxis/yAxis/normal） | 见下 |
| 单位 | v1 局部 2D，米制 mm、弧度（当前契约） | `unitSystem: {length:"mm", angle:"rad"}` 固定 | 一致；无需换算；若旧值单位不可验证 → needs-review |

平面分类规则：

- **mappable**：frame 有限、正交、非退化，且能由 NamingService 建立 plane NamedRecord
  + `resolvedFrame`（M3 类别级已支持“可验证 plane”）；`sourceFeatureId` 仅作为来源，
  不应伪造 PersistentRefV2。
- **needs-review**：`sourceFeatureId` 需要映射为 `FeatureInstanceId` 才能保留来源
  语义（ADR-MAP-15 §4.2 feature 证据规则）；无唯一 feature 证据 → 保留 frame 但
  报告“来源关联丢失/待重选”。
- **unsupported/recreate-only**：frame 退化/非有限/非正交；`planeZ≠0` 且无 plane；
  旧数据 plane 与局部几何矛盾。

### 1.7 Region / output 与下游引用

| 项 | 事实 | C4 判定 |
|---|---|---|
| **设计中的 region** | v2 `SketchDefinitionV2` **不包含** region/area/index（forbidden fields：`regions`/`regionIndex`/`area`/`centroid` 等；`sketch-ir.ts:1244-1271`）；region 是 `SketchOutput` 派生 | 迁移不复制 region 到设计；M3 明确“不分配 region 身份” |
| **v1 `SketchRegionDto`** | `area`、`outerEntityIds`、`holeEntityIds?`、`outerBoundary?`、`holeBoundaries?`；v1.88 增加 `regionId?`/`signature?`/`sketchRevision?`/`paramsVersion?` | region 数值不进入 v2 设计；v1.88 `regionId`/`signature` 只能作为**证据**，且需与 v2 output 校验一致 |
| **v2 output** | `SketchOutputRegion{regionId, signature, loops, area(diagnostic)}`；ID-first，signature 只做 matcher；area 永不用于身份/排序 | 迁移后由 C3 output extractor 重算；无 output 时下游 `sketch/output-unavailable` 零写 |
| **下游特征参数** | v1 `regions?: number[]` / `regionIndex?: number` 是 `SketchDto.regions` **面积降序下标**（Extrude/Revolve/Boolean/Hole 等） | 目标 `RegionRef{regionId, signature, sketchRevision, paramsVersion}`；**只有存在可验证 regionId+signature 与 pre-migration 证据的唯一映射**才可迁移；否则 needs-review（用户重选），无 area/index/nearest 回退 |
| **草图→特征引用** | v1 特征引用草图元素（`sketchId` 为元素 id）；migration 改的是 sketching params，不改元素 id | 元素引用保持不变；但下游 evaluator 必须消费 v2 output（C3），不得回落 `Sketch.params` |
| **feature 身份** | `FeatureTreeEntry.stableId`、`FeatureInstanceId` 迁移属 S5/feature 平台 | **不在 C4 草图迁移范围**；C4 报告只记录受影响的下游特征/region 引用，不做 feature 身份迁移 |

**闭环 Region 的额外硬约束**：

- v2 闭环只按 `startVertexId === endVertexId`（持久身份），坐标近重合不闭合
  （`sketch/profile-near-miss`）。
- ADR-MAP-15 §3.6：**merge/共享顶点是编辑，不是迁移；不自动把几何重合的旧顶点
  合并成 shared vertex**。v1 没有顶点身份，迁移必须合成 per-entity 顶点；是否允许
  在迁移时为“有 coincidence 证据”的端点合成同一 shared vertex，是**未决策略**
  （§6 C4-OD-05）。在该决策/共享顶点编辑 op 就绪前，闭环 v1 草图迁移后可能只能
  得到 open/near-miss 输出，下游 Region 不可用。
- 因此报告必须区分：**设计可映射** ≠ **迁移后可产出 Region** ≠ **下游特征可重建**。

### 1.8 v2-only kind/约束（无 v1 迁移对象）

`ellipse`/`ellipticalArc`/`regularPolygon`/`rectangle`/`text`/`image`/`polyline`/`conic`
与 `curvature`/`flow`/`normal`/`pierce`（手动约束）在 v1 DTO 中不存在；C4 不迁移、
不“升级”旧几何到这些 kind（例如不把圆弧猜成 conic）。若旧库出现未知 kind →
`unsupported`/`sketch/unsupported-legacy-kind`，fail-closed。

---

## 2. 身份规则（identity）

### 2.1 v1 身份面

- 实体 id、约束 id：**每张草图内可复用的 local int**，不是身份；
- inline `SketchPointDto`：无 id 的子元素；
- `SketchRef`：数字实体 id / `(entity, part)` / `(entity, part:"point"|"handle", index)`
  / `{origin:true}`；part/index 是结构性角色，但不是持久顶点身份；
- region：面积降序数组下标（`regionIndex`/`regions`）；
- 平面：快照向量 + 可选 cPlane `sourceFeatureId`（v1 特征 id）；
- 特征/树：`FeatureTreeEntry.id`、`stableId`（v1.87）、草图元素 id（字符串）；
- 草图：`SketchDto.id` 是元素 id（字符串）。

### 2.2 v2 身份面

- 所有实体/顶点/约束/尺寸/平面引用必须是 canonical 稳定 ID（`lbid_...`），
  只由服务端 NamingService 在写事务内分配；`draftKey` 仅批次内关联，不持久、
  不跨批次复用（`SketchEditIdMapEntryV2`）；
- `SketchVertex` 显式：`id`、`ownerEntityId`、`role`、可选 `sharedOwners`、
  design-time `nominal`；v2 parser 要求 `entity.vertexIds` 与顶点双向一致；
- `SketchConstraint` 显式：`id`、`kind`、`bindings`（entity/vertex/origin/external/
  externalPersistent）、`dimension`、`origin`；
- `SketchDefinitionV2.sketchId` 是 `SketchId`（稳定 ID），与 iModel 草图**元素 id**
  不是同一物；web/RPC 寻址仍用元素 id，设计内部用稳定 `sketchId`（C13 审查的
  `design-not-v2` seam 已暴露该区别）；
- RegionId 是 v2 output 的派生身份（`RegionId=StableId`），不属于设计行；
- `SketchOutput.scope` 必须 fully pinned（document/workspace）；跨 scope 匹配
  fail-closed。

### 2.3 可保留 vs 必须重建

| v1 事实 | 可保留？ | v2 处理 |
|---|---|---|
| 几何参数（可解析名义值） | 是（无损时） | 写 `SketchEntityGeometry`/`SketchVertex.nominal`；旧 solved 值标 `nominalSource:"legacySolvedSnapshot"` |
| construction 标记 | 是 | `class:"construction"` |
| 约束/尺寸的**设计意图** | 仅当 kind/基数/绑定/尺寸子族可无损映射 | 写 v2 `SketchConstraint`；不得丢弃/降级 |
| 旧 local int id | 否（不是身份） | 写入 `LegacyNameMapping.sketchLocalInt`/报告；不进入 v2 ID 空间 |
| 旧 solved 坐标/region/area | 否（派生） | 保留在 legacy 快照；不进入 v2 design；由 v2 solve/output 重新产生 |
| 旧顶点/角色 | 否（v1 无持久身份） | 迁移时按实体结构合成 v2 顶点；一次性 side/role 重放固定绑定 |
| 旧 plane `sourceFeatureId` | 仅作证据 | 映射为 `PersistentRefV2`/`FeatureInstanceId` 需证据；否则报告丢失来源 |
| region 下标（下游） | 否 | 需 regionId+signature 证据或重选；禁止 area/index 回退 |
| 草图元素 id / 特征→草图引用 | 是（元素身份不变） | 迁移只改 params/design；不重写元素 id |
| `expression` | 当前不能 | 无 v2 字段；Owner O-06 未决 |

**派生层不迁移**：`SolverNeutralSketchIR`、`SketchSolveResult`、`SketchOutput`/
Region、solved cache 全部由 v2 design 派生（IR 是求解输入，不是持久设计事实）；
迁移只写设计事实，不复制 solved/IR/output。

### 2.4 顶点 / 约束 / 尺寸绑定规则

1. **顶点合成**：每个 v2 实体必须列出其拥有的顶点（point→point；line→start/end；
   circle→center；arc→center/start/end；bezier→start/end/controlPoint 0..3；
   fitSpline→fitPoint 0..N）。迁移按旧几何结构合成；不得由坐标反推身份。
2. **共享顶点**：ADR-MAP-15 §3.6 禁止迁移自动合并几何重合顶点；旧单 owner 设计
   保持原样。迁移期是否可为“同一 coincidence 证据”合成 shared vertex 未决
   （C4-OD-05）。默认：不合并 → 闭环 profile 输出 gated。
3. **绑定重放**：对每个需要 side/role 的旧约束：
   - 使用**迁移前**旧几何快照（不是迁移后重建结果）；
   - 枚举旧 nearest-point 规则下的全部候选；
   - 恰好一个候选 → 固化 `(entityId, vertexId, role, side)`；
   - 零个/多个 → `legacy-unresolved`，保留 legacy 只读并要求重选；
   - **禁止**在后续重建/冷开重跑该重放（ADR-MAP-15 §4.4）。
4. **数字 ref → entity binding；`(entity,part)` → vertex binding + role；
   `{origin:true}` → origin binding**。point 实体引用/裸实体最近点属未决/unsupported。
5. **尺寸**：v2 `dimension` 必须显式 `driving`；`nominal` canonical mm/rad；
   branch 仅 angle 且必须显式；tolerance 仅适用子族。
6. **约束 origin**：普通迁移 `"user"`；constructor group 仅在 ADR-MAP-15 允许的
   构造映射成立时使用，并写报告。

### 2.5 Region 引用

- 迁移**不分配** RegionId；RegionId 由 C3 output extractor 按 revision 产生。
- 旧 `SketchRegionDto.area/outerEntityIds` 不是身份；v1.88 `regionId`/`signature`/
  `sketchRevision` 只在同时满足以下条件时可作为下游重映射证据：
  1. `regionId` 是 canonical 且来自可核验历史；
  2. `signature` 存在且与 v2 output 重算的签名一致；
  3. `sketchRevision` 与 pre-migration revision 一致；
  4. 无破坏性编辑（删除/新增实体、loop 重排、split/merge、trim/extend、
     跨草图引用变更等）。
- 任一不满足 → `legacy-unresolved`/needs-review；禁止按 area/index/最近质心/bbox
  兜底。

### 2.6 下游 feature / 草图引用

- 特征→草图元素引用：保持元素 id 不变；迁移不破坏引用本身。
- 特征→region：必须迁移为 `RegionRef`（regionId+signature+revision+paramsVersion）
  或要求用户重选；C4 报告逐特征记录“可自动迁移/需重选/不可迁移”。
- `FeatureTreeEntry.stableId` → `FeatureInstanceId` 属 S5；C4 不迁移 feature 身份，
  但下游特征消费 v2 sketch output 是 C3 的退出条件（cutover 图 §C3）。
- v2 行上 v1 工具/`updateSketch` 必须 fail-closed（web/tree 已部分实现）；迁移
  产品化前必须有后端配对门（C0 D-07 配对测试）。

### 2.7 迁移哈希与元数据

| 字段 | 规则 |
|---|---|
| `SketchMigrationInfo.migrationId` | 迁移批次/记录 id；审计/幂等/回滚的关联键 |
| `sourceParamsHash` | 新迁移只写 `legacy-params-v1:sha256:<64 lowercase hex>`（canonical bytes）；双读接受 `sha256` 与历史 `fnv1a`；无算法标记的历史值按 FNV-1a 64 解释，不静默改写（ADR-MAP-21 D-21.8） |
| `preMigrationHash` / `preMigrationRevision` | 迁移前旧 params/设计快照的 SHA-256/revision 证明；缺失 → fail-closed |
| `migratedAt` | 由迁移服务写入 UTC 审计时间；shared 模块不生成 |
| `designHash` | 迁移后 v2 `sha256(canonicalJson(SketchDefinitionV2))`；写后读校验 |
| `nominalSource` | 实体/顶点级 `"legacySolvedSnapshot"`；不得改写为 `"user"` 除非用户真实编辑 |
| legacyIdMap | 旧 local int → 稳定 ID/报告；只用于旧引用解析/审计，不是第二身份层 |

> 公共 `createLegacySolvedSnapshot` 当前生成 `legacy-params-v1:<fnv16>`；M3 私有
> 实现受 ADR-MAP-21 D-21.8 约束：**新迁移只写 SHA-256**，历史 FNV 行双读/重算。
> C4 必须要求新迁移写 SHA-256，并提供列出/重算 FNV 行的维护路径（重算显式、
> 幂等、报告 old→new hash；读路径不得静默 re-hash）。

---

## 3. 分类器 / 报告 schema

> 分类器是**只读**工具：dry-run 零写、不分配 ID、不求解、不生成 output；其输出
> 构成 commit 的输入与审计证据。本文件只定义公共可见的报告形状（Proposed），
> 不是 RPC/schema 契约；任何公共 DTO 化需 CCB/版本列车。

### 3.1 输入与范围

- 文档/工作区 scope（不透明 token，公共报告不写私有路径/用户数据）；
- 全部草图行：元素 id、`paramsVersion`（缺省/1/2/>2）、是否存在 pre-M3 类、
  v1 params（含 `entities`/`constraints`/`plane`/`externalRefs`/`projection`）、
  v1.88 region 字段（若有）；
- 依赖特征：引用该草图的 feature 行、`regions`/`regionIndex`、`stableId`、
  revision/hash 证据；
- M3 已有 migration 记录（`migrationId`/`sourceParamsHash`/`migratedAt`）；
- 文档级 `contractVersion`/writer/reader 能力（`planSketchV2Write` 门）。

### 3.2 顶层分类

| 顶层 | 定义 | 与 ADR-MAP-15 状态的关系 |
|---|---|---|
| `mappable` | 全部实体/平面/约束/尺寸可无损映射；无 external/projected；无 expression/offset/mirror/slotWidth/slotMode；无未知 kind；side/role 重放唯一；哈希/revision 证据齐全 | 每个 item 的 `mapped`，整体才 `mappable` |
| `needs-review` | 存在可无损映射路径但缺策略/证据/用户重选：表达式、distance/length、angle branch、plane 来源、point 实体引用、region 下游重映射、shared-vertex 策略、spline/bezier 产品覆盖 | 对应 `ambiguous`/`missing` + 重选；策略批准后可转 `mappable` |
| `recreate-only` | 当前批准契约下无无损映射：offset/mirror/slotWidth/slotMode、external/projected/pierce/use、无法证明的 spline、pre-M3 1.0.4、未知高版本、缺几何/损坏参数 | 对应 `unsupported`/格式门拒绝；不写 v2，只读 + 重建 |

分类优先级：`recreate-only` > `needs-review` > `mappable`（任一致命项即降级）。
`paramsVersion=2` 的行不是迁移对象（已 v2；分类为 `already-v2`）；`>2` →
`recreate-only`/`PARAMS_VERSION_UNSUPPORTED`。

### 3.3 逐项诊断（diagnostic）

每个未映射/降级项至少包含：

| 字段 | 说明 |
|---|---|
| `itemKind` | entity / vertex / constraint / dimension / plane / externalRef / region / featureRef / document |
| `legacyKey` | v1 local int、`SketchRef` 序列化、regionIndex、feature id（报告内可见；公共样例只用合成值） |
| `legacyKind` | v1 kind / constraint kind / `legacySpline` 等 |
| `resolution` | mapped / ambiguous / missing / unsupported / legacy-unresolved |
| `reason` | 稳定原因码（如 `no-v2-offset-kind`、`unsigned-minimum-distance`、`external-refs-unsupported`、`expression-unsupported`、`pre-m3-1.0.4`、`missing-pre-migration-proof`、`plane-source-unverified`、`shared-vertex-policy-pending`、`unknown-legacy-kind`、`degenerate-geometry`） |
| `reselectRequired` | 是否必须用户重选/重建 |
| `candidates` | 证据候选（稳定 ID 列表；不得用 area/index/最近点） |
| `evidenceHash` | 证据摘要（如 provenance/OpLog/region signature） |

报告必须记录：候选集、重选动作、用户/管理员确认结果。

### 3.4 报告文档（Proposed 形状，示例）

```json
{
  "reportVersion": 1,
  "reportId": "<opaque>",
  "mode": "dry-run",
  "generatedAt": "<UTC ISO-8601>",
  "scope": { "documentToken": "<opaque>", "workspaceToken": "<opaque>" },
  "source": {
    "paramsVersion": 1,
    "sourceParamsHash": "legacy-params-v1:sha256:<64hex>",
    "preMigrationHash": "sha256:<64hex>",
    "preMigrationRevision": 3
  },
  "classification": "needs-review",
  "counts": {
    "entities": { "point": 2, "line": 4, "circle": 1, "arc": 1, "spline": 0 },
    "constraints": { "coincident": 3, "horizontal": 1 },
    "dimensions": { "radius": 1, "distance": 1 },
    "unresolved": 1
  },
  "items": [
    {
      "itemKind": "dimension",
      "legacyKey": 42,
      "legacyKind": "distance",
      "resolution": "legacy-unresolved",
      "reason": "unsigned-minimum-distance",
      "reselectRequired": true
    }
  ],
  "gates": {
    "designReadable": true,
    "solverCoverage": true,
    "displayCoverage": true,
    "regionOutput": false,
    "downstreamRefs": false
  },
  "designHash": null,
  "reportHash": "sha256:<64hex>"
}
```

- 公共样例只使用占位符/合成数据；真实报告含用户数据，不得进入公共仓。
- `reportHash` 覆盖报告 canonical JSON；commit 必须引用已确认的 `reportHash`。
- `gates` 表达“迁移后产品可用性”：`designReadable`（v2 严格 parse +
  getSketchDesign）、`solverCoverage`（kind/约束/尺寸）、`displayCoverage`
  （v2 显示/拾取）、`regionOutput`（v2 output/Region）、`downstreamRefs`
  （特征 region 重映射/重选）。`mappable` 但 gates 未全绿时，报告必须明确
  “设计已映射，产品消费待 C2/C3”。

### 3.5 计数与哈希

- 逐 kind 计数（entities/constraints/dimensions/external/regions/features）；
- 文档级总数与分类计数（mappable/needs-review/recreate-only/already-v2/unsupported）；
- `sourceParamsHash`（算法标记）、`preMigrationHash`、`designHash`（commit 后）、
  `reportHash`；FNV 历史行标记 `hashAlgorithm:"fnv1a"` 并列入重算清单；
- 汇总哈希不得作为安全/防篡改证明（FNV 非密码学；SHA-256 仅是迁移/回滚 pin）。

### 3.6 dry-run vs commit 与审计

| 模式 | 行为 |
|---|---|
| **dry-run / preview** | 只读；零写、不分配 ID、不调用 solver/output；生成报告；可回放 |
| **commit** | 仅对 `mappable`（或 Owner 批准的 needs-review 子集）执行；引用已确认 `reportHash`；每草图单事务；失败零写；写 migration 记录/审计 |
| **verify** | 只读；重 parse、校验 `sourceParamsHash` 与旧快照一致、`designHash`、NamedRecord、row marker |
| **audit** | 追加记录：actor（真实用户/管理员）、document/workspace scope、sketchId、legacy hash/revision、reportHash、migrationId、结果、失败码；至少覆盖 ADR-MAP-15 §4.5（CH-N1-02）列出的字段；不得只靠调用方自觉 |

失败码复用 shared/v2 稳定码 + 迁移专用原因码（Proposed，不是新契约）：
`sketch/migration-required`、`sketch/legacy-unresolved`、
`sketch/unsupported-legacy-kind`、`sketch/unknown-constraint-kind`、
`sketch/invalid-legacy-ref`、`PARAMS_VERSION_UNSUPPORTED`、
`SCHEMA_PRE_M3_104_UNSUPPORTED`。

---

## 4. 迁移事务 / 回滚 / HITL 与 X-30 边界

### 4.1 端到端流程（Proposed）

```text
inventory（只读盘点：行/params/feature 引用）
  └─► classify（逐草图 §3）
        └─► dry-run report（零写；reportHash）
              └─► preview（用户/管理员查看；未解析项重选）
                    └─► confirm（确认 reportHash + HITL）
                          └─► commit（每草图单事务；写 design+标记+映射+receipt）
                                └─► verify（reparse/designHash/sourceParamsHash）
                                      └─► audit（OpLog/审计）
                                            └─► downstream rebuild（C3 output/特征）
                                                  └─► cold reopen / rollback 演练
```

### 4.2 事务与原子性

- **单草图 commit 单事务**（M3 基线）：NamingService 分配 ID + `SketchDesign` +
  行级 marker + LegacyNameMapping + operation receipt 同事务；失败 abandon 零写。
- 事务外**禁止**调用 solver/output；commit 内只做 reparse/身份分配/一致性写。
- 文档级迁移**不是跨阶段 all-or-nothing**（X-32 已接受残余）：`schema/version/
  naming/params/sketch` 顺序执行；支持路径仅维护 CLI/staged（备份 + manifest +
  staging 同目录 copy + 成功原子替换；失败目标零写/备份保留）；直接服务 API
  不在支持范围。C4 产品化不得宣称跨阶段全有或全无。
- 迁移/重建**不进用户 undo 栈**；迁移不得制造 undo 条目；不得与用户编辑共用
  事务；preview 零副作用。

### 4.3 幂等与重复迁移

- 幂等键：`migrationId` + `sourceParamsHash`（+ sketchId/scope）。
- 已迁移且 hash 一致 → no-op/`already-migrated`，不重复分配 ID、不改 designHash。
- hash 不一致/已有 v2 行但无 migration 证据 → fail-closed
  （`sketch/migration-required`/`sketch/invalid-design`），不得静默覆盖。
- 重复 dry-run/verify 只读；重复 commit 不产生重复 NamedRecord/receipt。
- 迁移后用户已编辑（`nominalSource` 已清除）：再次迁移必须拒绝，不得覆盖新设计。

### 4.4 回滚 / 备份 / 不降级

- 迁移前 backup/manifest（含旧 params 字节、revision/hash）；恢复时回到迁移前副本。
- 保留 legacy reader（若 C5 决定冻结只读 decoder，另立 ADR）；v2 记录只读；
  **禁止 schema downgrade**；禁止把 v2 `SketchDefinition` 展开回旧 int/area 冒充
  等价回滚。
- 关闭 v2 写入口/flags；已迁移文档保留 v2 只读；未迁移 v1 文档不受影响。
- 回滚演练必须验证：恢复后旧文档可打开（v1 读面）、v2 行不可被 v1 写、下游
  特征回到迁移前状态（或明确不可用并 fail-closed）。
- 旧 fixture/证据保留；不删除旧 params/ADR/AIRR/证据。

### 4.5 legacySolvedSnapshot 保留 / GC（Owner D-R13）

- 保留用于回滚/审计；设上限 + 压缩/GC，禁止无限增长（B-15-12）。
- GC 后保留 `migrationId`/`sourceParamsHash`/hash 证明；不删除迁移证据。
- 上限/窗口数值仍待 Owner/Legal（AIRR-P1A-S4-MIGRATION §9.1）；C4 不得自定。

### 4.6 X-30 边界（recreate-only）

- **已决定（2026-12-07）**：pre-M3 1.0.4 文档继续以
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place repair**；旧文档
  重新创建。
- **Owner 2026-12-09 扩展**（cutover 图 §C4）：不可映射的 v1 草图走 X-30
  recreate-only。该扩展的**正式登记**（`EXCEPTIONS.md`/发布说明）是 C4 执行时的
  动作；本文件不修改 `EXCEPTIONS.md`，也不声称登记已完成（cutover 图 O-03）。
- X-30 不是“兼容已修复”：旧文档只读/重建，不是迁移成功；报告必须使用
  `recreate-only` 字样与重建指引，不得写“已兼容”。
- 与 X-32 的关系：X-32 只描述 CLI/staged 路径的原子性残余；不授权 C4 直接服务
  调用，也不改变 X-30 的格式门。

### 4.7 HITL / ACL / 租约 / 归因

- 迁移是**不可逆数据动作**（P0-10）：必须预览→确认→提交 + 审计；不得静默迁移、
  不得批量改写、不得读时迁移。
- 写入口必须验证 session/写租约/ACL；迁移 actor 必须是真实用户/管理员（不得用
  服务账号直通用户路径）；审计记录 actor/document/workspace/sketch/reportHash。
- 未解析项（needs-review）必须由用户/管理员显式重选；系统不得替用户决定。
- 迁移执行者/确认者/是否允许终端用户自助迁移，属 Owner/CCB 决策（§6）。

### 4.8 明令禁止

- 读路径静默迁移；批量改写旧文档；把未解析项猜成 v2；
- 丢关系/宽度/对称/表达式/外部引用/样条语义以换取“迁移率”；
- 在 C2/C3 产品就绪前对既有 v1 文档批量启用 v2 写；
- 篡改/删除 legacy 快照、迁移报告或审计；
- 把 recreate-only 说成“兼容已修复”/“迁移完成”。

---

## 5. 测试 / fixture 计划

> 证据分级沿用 Phase 1（E0–E6）。**任何迁移完成声明必须包含真栈迁移/回滚/冷开
> 证据；jsdom-only 或私有 StandaloneDb-only 不得当产品/真栈证据。**

### 5.1 现有公共测试（只读引用）

| 文件 | 覆盖 |
|---|---|
| `luban-cad/packages/shared/src/modeling/sketch-v2.test.ts` | `createLegacySolvedSnapshot`（冻结/严格 own-data/hash）、`readSketchParams` 双读、v2 定义解析、高版本拒绝 |
| `luban-cad/packages/shared/src/modeling/sketch-ir.test.ts` | `classifyLegacySketchRef`：mapped/ambiguous/missing/unsupported、current-inventory 不算证据、region signature 必需、revision/area reorder 失败 |
| `luban-cad/packages/shared/src/rpc/sketch-v2-rpc.test.ts` | `getSketchDesign`/`applySketchEdit` 契约解析、idMap、失败码 |
| `luban-cad/packages/shared/src/rpc/v2-fields.test.ts` | `SketchV2Fields`/regionId/signature/paramsVersion 校验 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.test.ts` | v1/v2 DTO 面与 additive 字段 |

### 5.2 计划新增的公共契约测试（Proposed；本任务不写代码）

| ID | 测试 | 断言 |
|---|---|---|
| C4-T01 | 实体分类 golden | 每 v1 kind（含 inline/点实体引用/arc sweep 边界/spline 4 点）→ mappable/needs-review/recreate-only 判定；无静默降级 |
| C4-T02 | 约束/尺寸分类 golden | 19 v1 kind × 基数/绑定形态；driven/expression/value 缺失；offset/mirror/slotWidth 在当前契约下不 mappable |
| C4-T03 | 报告 schema | 顶层分类、reason 码、counts/hash、canonical `reportHash`；无私有路径/用户数据 |
| C4-T04 | 哈希双读 | 新迁移 SHA-256；历史 FNV 无标记按 FNV 解释；不静默改写；FNV 行可列出 |
| C4-T05 | 幂等状态机 | dry-run 零写；重复 commit no-op；hash 不一致 fail-closed；用户编辑后拒绝重迁移 |
| C4-T06 | 身份规则 | 旧 local int 不进 v2 ID；`nominalSource` 保留/清除；sketchId（lbid_）与元素 id 不混用 |
| C4-T07 | Region/下游 | area/index 永不作为证据；regionId+signature+revision 唯一才 mapped；否则 needs-review |
| C4-T08 | 共享顶点策略 | 默认不自动 merge；闭环 profile 输出 gated；报告标注 |
| C4-T09 | 事务/失败零写 | 迁移任一 item 失败 → 整草图零写；无 partial design/receipt/marker |
| C4-T10 | X-30 | pre-M3 1.0.4 → recreate-only/`SCHEMA_PRE_M3_104_UNSUPPORTED`；不得尝试 repair |

> 这些测试可在 shared 层对**纯函数/合成 fixture** 实现，不需要私有 backend；
> 真实迁移服务/事务/报告持久化必须私有仓实现并配对发布。

### 5.3 旧 fixture 矩阵（合成公共 + 私有真实）

| fixture 类别 | 内容 | 期望 |
|---|---|---|
| 简单草图 | point/line/circle/arc + coincident/h/v/parallel/equal + radius/diameter | mappable；round-trip designHash 稳定 |
| 弧/切点/偏移 | 弧 side/sweep 歧义；tangent 多候选；offset 4-ref | 唯一 → mapped；歧义 → unresolved；offset → recreate-only |
| 样条 | 4 controlPoints；fitPoints 真源；periodic | bezier needs-review（产品覆盖未就绪）；其余 recreate-only |
| 关系 | Slot（slotWidth/slotMode）、Mirror、Pattern、Transform | Slot/Mirror recreate-only；Pattern/Transform 实体级分类 + relation 语义未持久化标注 |
| 外部引用 | sketchEntity/bodyEdge/bodyFace、project/projectEndpoint/pierce/intersect/silhouette、projected 实体、projection failed | recreate-only；不得静默丢弃 |
| 尺寸 | driven、expression、value 缺失、angle branch、distance/length | driven 随父；expression/distance/length needs-review；非有限 unresolved |
| Region/下游 | v1 region 下标特征引用；v1.88 regionId+signature；area reorder/split/merge/cross-sketch | 唯一证据 → 可重映射；否则重选；禁止下标兜底 |
| 格式/损坏 | pre-M3 1.0.4、`paramsVersion>2`、重复 local id、缺 plane、退化 plane、malformed externalRefs、双存储 | fail-closed/recreate-only；零写 |
| 幂等/重复 | 已迁移行、同 hash 重跑、异 hash、迁移后用户编辑 | no-op/拒绝；不重复分配 ID |

私有真实旧文档 fixture 只作为受控证据指针；公共仓不写私有路径/用户几何/日志。

### 5.4 真栈要求（迁移产品化门）

| 场景 | 最小断言 |
|---|---|
| dry-run | 零写（无 design/marker/mapping/receipt/journal/cache）；报告可回放 |
| commit | 真实 iModel/briefcase；设计/行标记/映射/receipt 同事务；`designHash` 可重算 |
| 失败注入 | 任一阶段失败 → 目标零写；已有前序阶段按 X-32 记录，不宣称全有或全无 |
| 幂等 | 重复 commit no-op；不产生重复 NamedRecord/receipt |
| 冷开/重开 | 迁移后 getSketchDesign/verify 通过；v2 行读取零写 |
| v1 隔离 | 迁移前 v1 读面不变；迁移后 v1 工具/`updateSketch` 对 v2 行 fail-closed |
| 下游 | 至少一个真实特征消费迁移后 v2 `SketchOutput`/RegionId 并重建；无 output → `sketch/output-unavailable` 零写（C3 依赖） |
| 回滚 | 恢复迁移前备份；旧文档可打开；v2 行不降级；不删旧 params |
| 并发/权限 | 写租约/ACL/actor 校验；stale base/并发编辑 fail-closed；审计可查 |

### 5.5 必须由私有 backend 完成的工作（仓外，类别级）

1. M3 产品化：分类器服务、报告持久化/回放、审计/OpLog、文档级门、批量/单草图
   执行策略。
2. CLI/staged 迁移：backup + manifest + staging 原子替换 + rollback（X-32 唯一
   支持路径）；SHA-256 新哈希与 FNV 重算/审计。
3. Region/下游重映射：v2 output 生成、regionId/signature 校验、特征 region 重选
   流程；C3 下游消费。
4. legacy snapshot 保留/上限/压缩/GC（D-R13 数值待 Owner/Legal）。
5. 旧 writer/`PartStudioMigration` 对 v2 行 fail-closed 的配对验证；v1/v2 写门。
6. 真栈 e2e/性能/故障注入/冷开/回滚演练；证据只回传脱敏结论/指针。

### 5.6 结论

- 公共侧现在只能做**纯函数/合成 fixture** 的分类器与报告契约测试；
- 迁移执行、真实旧文档 fixture、事务/回滚/冷开/下游重建必须在私有 backend +
  真栈完成；公共仓不得以 shared/StandaloneDb 证据宣称迁移完成；
- 在 C3 下游消费与 C2 工具/显示对等完成前，迁移报告的 `gates` 必须如实为
  false，不能宣称“迁移后可用”。

---

## 6. 开放决策与阻塞

### 6.1 需 Owner/ARB/CCB 决定（Proposed ID；不与 cutover 图 O-01..O-10 冲突）

| ID | 决策 | 决策者 | 影响 |
|---|---|---|---|
| **C4-OD-01** | 批准 mappability 判据与“不可映射 → recreate-only”，并登记 X-30 扩展到非映射 v1（cutover 图 O-03） | Owner/ARB | 决定 C4 分类边界与用户沟通；不得静默降级 |
| **C4-OD-02** | v1 `expression` 迁移策略：等待 v2 `ExprWithUnits`、还是 recreate-only、还是“求值 + 明确标记” | Owner/ARB | 决定含表达式草图是否可迁移；ADR-MAP-15 要求“不支持表达式 → unresolved”，不得求值后静默丢弃 |
| **C4-OD-03** | v1 `distance`/`length` 的 v2 尺寸子族策略（signed vs unsigned `minimumDistance`、line length 的精确表示） | Owner/ARB | M3 当前刻意 unresolved；不裁决则这两类永远 needs-review/recreate-only |
| **C4-OD-04** | spline 迁移策略：4 控制点 → bezier 是否在 v2 writer/solver/display 就绪前迁移（先只读）还是 recreate-only；fitSpline 待 K02 | Owner/ARB（K02 ADR） | 决定样条草图迁移时点与产品可用性 |
| **C4-OD-05** | 迁移时是否允许为有 coincidence 证据的端点合成 shared vertex（闭环 Region 前置）；ADR-MAP-15 §3.6 默认“merge 是编辑，不是迁移” | ARB/ADR（shared-vertex/merge Draft） | 决定迁移后 Region 能否生成；不决策则闭环 profile 输出 gated |
| **C4-OD-06** | v2 relation（Slot/Mirror/Pattern/Transform）ADR 批准范围与旧副本转换政策（cutover 图 O-02） | Owner/ARB | 决定 Slot/Mirror 是否 recreate-only；Pattern/Transform 是否只迁几何 |
| **C4-OD-07** | v2 external refs/B-15-11 范围与旧 external/projected/pierce 的迁移政策 | Owner/ARB | 决定含外部引用草图是否 recreate-only |
| **C4-OD-08** | 下游 feature region 引用迁移政策：自动重映射（需 regionId+signature 证据）vs 强制用户重选 vs 文档 recreate-only | Owner/ARB/CCB | 决定特征是否可用；禁止 area/index 兜底 |
| **C4-OD-09** | C4 是否新增公共迁移报告/状态 DTO/RPC，还是保持私有 CLI/工具（契约版本列车） | CCB | 公共契约范围；不得单边加 DTO |
| **C4-OD-10** | HITL 执行模型：谁可确认迁移（终端用户/管理员/维护 CLI）、按文档还是按草图、批量上限 | Owner/CCB | 权限/审计/用户预期 |
| **C4-OD-11** | legacySolvedSnapshot 上限/压缩/GC 数值与窗口（D-R13） | Owner/Legal | 存储/审计/回滚 |
| **C4-OD-12** | FNV→SHA-256 重算/审计的维护流程与报告格式 | Owner/CCB | 迁移哈希一致性/回滚 pin |
| **C4-OD-13** | 迁移与 v2 产品写翻转的顺序/门（C4 迁移 vs C2 产品启用；cutover 图 §8.2） | Owner/CCB | 编辑单行道；不得先写后迁 |
| **C4-OD-14** | 迁移后 v1 读面/旧客户端行为（只读 summary？fail-closed？冻结 decoder？） | Owner/ARB（C5 O-08） | 旧客户端/旧文档访问 |

### 6.2 当前硬阻塞

1. **C2/C3 未完成**：v2 工具/尺寸/约束/关系/显示与 solver/output/Region 未对等；
   下游特征未消费 v2 output（cutover 图 §2.2/§C2/§C3）。
2. **shared-vertex/merge ADR 仍 Draft**：闭环 Region 不可表达；迁移不能自动
   merge（ADR-MAP-15 §3.6）。
3. **K02 fitSpline 求值未决**：fitSpline 无法诚实迁移/求解；4 控制点 bezier 还缺
   v2 编辑白名单/solver/display 覆盖（C2.1）。
4. **relation ADR 仍 Draft**：Slot/Mirror/Pattern/Transform 无法无损表达。
5. **expression/`distance`/`length` 未决**：对应草图无法无损迁移。
6. **external refs v2 编辑首切片只读/空**（D-21.3）；B-15-11 未开。
7. **M3 未产品化**：分类器/报告/回滚/审计/真实旧 fixture/真栈未完成；私有证据
   公共不可复核。
8. **迁移产品门未定义**：C4 退出条件、X-30 扩展登记、用户沟通、发布说明未批准。

### 6.3 明确未执行（本文件）

- 未执行任何数据迁移/回放/回滚；未运行 M3；未读取/写入任何用户文档；
- 未修改产品代码/契约/默认值/flags/能力账本/EXCEPTIONS；
- 未登记 X-30 扩展（只引用 Owner 2026-12-09 决定与 cutover 图 O-03）；
- 未 commit/push；未发布；未改变 G0/G1/G2/G3/Stage/release 或 accepted 状态。

### 6.4 建议的只读下一步（不需要产品启用）

1. 在**只读盘点**工具中先实现 §3 分类器（合成 fixture + 私有真实文档脱敏指针），
   不写任何文档。
2. 先裁决 C4-OD-01/02/03/05（mappability、expression、distance/length、
   shared-vertex），再决定哪些草图进入第一批迁移候选。
3. 在 C2/C3 逐项对等后再排 C4 执行门；C4 执行前必须完成旧 fixture、回滚演练、
   真栈 e2e 与 X-30 登记。
4. 文档侧先给 v1 ADR/AIRR 加 legacy 横幅、保持单一当前架构指针（不删证据）。

---

## 7. 不宣称

- 本文件不是 AIRR/ADR 批准、不是实现授权、不是迁移执行、不是完成、不是
  Gate/Stage/release 证据。
- 不宣称 v1 已退役/已只读；v1 当前仍是产品写路径。
- 不宣称 v2 已全量/对等/full/1:1；M3 只是 StandaloneDb-only 私有切片。
- 不宣称任何 v1 文档已迁移/已分类/已重建；本文件只给判定条件与计划。
- 不宣称 X-30 扩展已登记生效；正式登记是 C4 执行动作。
- 不宣称任何私有 backend 状态可公共验证；私有内容仅类别级引用。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无
  release；不改变 W0 reviewed=5/accepted=0、能力账本、冻结矩阵或任何 Gate 结论。

---

*Proposed C4 inventory/plan；2026-12-09；只读盘点 + 新文档；未修改产品代码、
未执行迁移、未 commit/push。*
