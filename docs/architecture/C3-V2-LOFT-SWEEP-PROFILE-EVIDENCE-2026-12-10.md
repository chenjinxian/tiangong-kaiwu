# C3 v2 SketchOutput → Loft 有序截面 / Sweep 轮廓+路径消费证据（2026-12-10）

> 状态：**Default-off private-backend implementation + public additive RPC fields
> （1.90.0 未发布列车，CCB 未签收）+ isolated true-stack evidence；不是 C3/v2
> 完成、不是 shared/RPC 冻结批准、不是 CCB 批准、不是产品启用、不是 1:1、不是
> release。** 未 commit / push / publish / release。真实用户数据未触碰；私有
> 实现细节只做类别级说明（源码/路径/证据留在私有仓）。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。**
>
> 前置切片：extrude/revolve/hole 已按同型模式默认 off 消费 v2 `SketchOutput`
> （`C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md` /
> `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`）。本切片把同一
> materializer/选择权威扩到 **loft（有序截面）** 与 **sweep（单面域轮廓 +
> v2 路径线）**。开工前已写 Draft AIRR 增补
> `AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`（未批准）。

---

## 1. Scope

### 1.1 Loft（`LoftParams.sectionRefs`）

- **有序** v2 截面选择：`sectionRefs?: readonly RegionRefV2[]`。
- 每项是唯一 `RegionRefV2` DTO 的严格全 pin 形状：canonical `sketchId`/
  `regionId`、fully-pinned `scope`、`sketchRevision`/`signature`/`designHash`
  全 pin、`paramsVersion:2`。
- 选择规则：**≥2**、上限 256、无稀疏数组；`(sketchId, regionId)` 唯一；
  全部 ref 同一 fully-pinned scope（同一 Part Studio）；**允许同一草图多个
  region 作为不同截面**（数组序=截面顺序）。
- 与 legacy `sketchIds` **恰一**：`sketchIds` 变为可选（只为让恰一形状可
  表达），legacy 载荷仍必须携带；缺省 `sketchIds` 走既有“每草图最大面域”
  路径，语义逐字不变。
- 后端：v2 分支使用同一严格 design head + 1.0.5 output + 单
  `extractSketchProfiles` 一致性 + 精确 kernel loops + Gram-Schmidt plane；
  逐截面按 `regionId` ID-first 选择（无面积/下标回退）；含孔截面与不平行
  截面沿用 legacy 守卫文案。

### 1.2 Sweep（`profileRegionRefs` + `pathRefV2`）

- `SweepParams.profileRegionRefs?: readonly RegionRefV2[]`：**恰 1 项**严格
  全 pin `RegionRefV2`（单闭合面域语义）；仅 v2 轮廓草图合法。
- `SweepParams.pathRefV2?: { sketchId: SketchId; entityId: SketchEntityId }`：
  v2 路径草图内 canonical line 实体引用；仅 v2 路径草图合法；legacy
  `pathSketchId`（元素 id）保持不变，`pathRefV2.sketchId` 必须解析到同一严格
  设计。
- 两侧独立解析：可双 v2，也可单侧 v2（混合代际）；缺省且双 legacy = legacy
  路径逐字不变。v2 sweep 不再默认“最大面域”：v2 轮廓必须显式给
  `profileRegionRefs`，v2 路径必须显式给 `pathRefV2`。
- 后端：轮廓走同一单 region materializer；路径取 strict output 的 solved
  line 端点，经路径草图严格 `resolvedFrame` 变换到世界系；非退化/有限坐标/
  design-output class 一致/沿轮廓面法向非零投影守卫沿用 legacy 文案。

## 2. Shared contract（1.90.0，未发布列车；CCB 需签收）

| 项 | 内容 |
|---|---|
| 新字段 | `LoftParams.sectionRefs?: readonly RegionRefV2[]`；`SweepParams.profileRegionRefs?: readonly RegionRefV2[]`；`SweepParams.pathRefV2?: SweepPathRefV2`（`{ sketchId, entityId }` canonical ID） |
| 唯一 DTO | 继续使用 `RegionRefV2`（不新增第二 Region 引用形状）；path 线引用新增单一 `SweepPathRefV2` 结构 DTO |
| 恰一/互斥 | loft `sketchIds` 与 `sectionRefs` 恰一（同给/都缺稳定失败）；sweep 无 legacy 面域选择键，`profileRegionRefs` 只与 v2 轮廓行合法；`pathRefV2` 只与 v2 路径行合法（代际由后端/数据检查） |
| 选择约束 | loft ≥2/≤256/无稀疏数组/`(sketchId, regionId)` 唯一/同 scope/多 region 同草图合法；sweep profile 恰 1、全 pin；path 两键、canonical `lbid_`、unknown-key 拒收 |
| 严格入口 | `v2-fields.ts`：`parseLoftSectionRefsV2`、`validateLoftSectionFieldsV2`、`validateSweepProfileRegionRefsV2`、`parseSweepPathRefV2`、`validateSweepPathRefFieldsV2`；新增错误码 `rpc-v2/loft-section-refs-legacy-overlap`（其余复用既有 region-refs 错误码族） |
| 版本/冻结 | `LubanFeatureRpcInterface.interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive；不二次 bump）；不新增 RPC 方法 |
| 冻结产物 | `contract-freeze.json`（1.90.0 sourceHash 更新 + note 记录 loft/sweep scope）、`rpc-validator-freeze.json`（v2-fields 全 token 流更新 + note）、`modeling-contract-freeze.json`（未变，沿用 648504af725f…）、`contract-bundle.json`（`--mode ci` PASS；dirty-tree warning） |

## 3. 私有消费语义（默认 off）

- gate 不变：`SKETCH_V2_FEATURE_CONSUME=off|on`（缺省/空=off，非法
  fail-closed）；off 时任何 v2 输入稳定 `sketch/output-unavailable`
  （`feature-consume-disabled`），零 EditTxn/求解/output 生成/body，无
  legacy `Sketch.params` 回退。
- loft：
  - `sectionRefs` → 严格 v2 截面解析；canonical `sketchId` 通过 v2 草图行
    唯一解析到 Sketch 元素（多个匹配=fail-closed）；任一截面为 legacy 行 →
    `loft/section-unavailable`；parser/重复/非法 → `loft/section-invalid`；
    stale pin/未知 region/signature 不匹配 → `sketch/output-unavailable`
    （`region-ref-invalid`，与 extrude/revolve regionRefs 同门）。
  - legacy `sketchIds` 引用 v2 行 → 稳定 `loft/section-unavailable`
    （无 legacy 回退）；legacy 行逐字旧路径。
  - `updateParams`：只锁**有序 sketchId 序列**（结构引用/驱动边）；同一
    草图的 region 选择可改（pins 随改参重钉），改序/换草图稳定拒收。
- sweep：
  - v2 轮廓：要求恰 1 项 `profileRegionRefs`；缺失 → `sweep/profile-unavailable`；
    parser/形状错误 → `sweep/profile-invalid`；含孔轮廓拒绝（legacy 文案）。
  - v2 路径：要求 `pathRefV2`；缺失/legacy 行携带 → `sweep/path-unavailable`；
    实体不存在/非 line/class 不一致/非有限/零长 → `sweep/path-invalid`；
    方向落于轮廓平面 → `sweep/path-invalid`（文案沿用 legacy 退化扫掠句）。
  - 混合代际：v2 侧无 legacy 解算；legacy 侧照旧 `ensureSketchSolved` +
    legacy 守卫；方向守卫用轮廓侧严格/legacy plane normal 的统一实现。
- 冷重建预认证：loft section / sweep profile 的 v2 元素按 **profile 消费者**
  做单 extractor 精确 profile 预检；sweep path 的 v2 元素按 **output-only**
  做 output pins/validity + 严格平面预检；被 canonical refs 引用的草图会
  解析回元素 id，不再进入 legacy 求解认证。
- op-boundary/insert 分支：loft `sectionRefs` 无 legacy 解算，只建
  sketch→feature 驱动边；sweep 逐侧解算/严格消费；scoped 文档对解析出的
  截面/路径元素做同 Part Studio 校验。

### 失败语义表

| 情况 | 结果 |
|---|---|
| env off / 非法 | `sketch/output-unavailable`（`feature-consume-disabled` / `feature-consume-invalid`） |
| design/output missing/duplicate/stale/under/over/scope/solve mismatch | `sketch/output-unavailable` + 精确 reason |
| loft 截面 ref 解析失败/重复 | `loft/section-invalid`（parser 族）或 `sketch/output-unavailable`（ID-first 匹配失败） |
| loft 截面指向 legacy 行 / legacy sketchIds 指向 v2 行 / canonical id 无法唯一解析 | `loft/section-unavailable` |
| sweep 轮廓缺 refs / legacy 轮廓带 refs | `sweep/profile-unavailable` |
| sweep profile ref 形状/数量错误 | `sweep/profile-invalid` |
| sweep 路径缺 ref / legacy 路径带 ref | `sweep/path-unavailable` |
| path 实体不存在/非 line/class 不一致/非有限/零长/方向退化 | `sweep/path-invalid` |
| loft 截面不平行 / 含孔 | legacy 守卫文案（`sketch/output-unavailable` 同族零写抛出） |

全部失败只读：零 EditTxn/求解/output 生成/迁移/body；op 边界零写拒收，
冷路径失败转 status=1。

## 4. 测试与真栈证据

### 4.1 shared

- `v2-fields.test.ts` 新增 loft/sweep 正/负例：有序多草图/同草图多 region、
  恰一与 legacy overlap、≥2/上限/稀疏、全 pin/paramsVersion、重复
  `(sketchId, regionId)`、混合 scope、unknown-key；sweep 恰 1、0/2 拒绝、
  pathRefV2 两键/unknown-key/canonical ID/legacy 字段存在性；package-root
  导出。
- `LubanFeatureRpcInterface.test.ts`：`LoftParams`/`SweepParams` 精确形状
  （可选新字段 + legacy 载荷）与 v2 载荷 JSON 往返回归锁。
- shared 全量：**61 files / 2173 tests PASS**（记录基线 2161，+12）。
- `tsc` 构建 PASS（dist 已重建供私有 link 消费）。

### 4.2 私有 unit/service（StandaloneDb + 真实 ACIS 内核；solver 为确定性测试替身）

- 新增 9 个用例（`SketchV2FeatureConsumption.test.ts`）全 PASS：
  - loft resolver：跨草图有序截面（平面 z=0/10、面积 100/25）、payload
    反序得到反序 section 列表、同一草图两个 region 作为不同 section；
    stale revision / 未知 region / 重复 ref / off gate 零写；
    legacy `sketchIds` 指向 v2 行 / 不平行 / 含孔稳定拒收。
  - sweep resolver：v2 轮廓 region + v2 路径线（世界 z 0..5）、缺 refs、
    legacy 路径带 `pathRefV2`、未知实体、面内路径、off gate 稳定拒收。
  - loft kernel：10×10 → 5×5 两截面体积 **583.333**（frustum h/3(A1+A2+√A1A2)）；
    `updateParams` 改顶面 region（有序 sketch 不变）→ 10×10 棱柱 **1000**；
    gate off 零写；`certifiableRebuildSketchIds` 不含两截面草图；冷重建
    **1000**。
  - sweep kernel：10×10 矩形沿 v2 直线路径 5mm → **500**；updateParams
    保持 500；冷重建 500；profile/path 草图均不进入 legacy 冷认证。
- 私有定向回归：consumption/registry/RpcV2Fields **111 PASS**；
  LoftFlow/LoftMultiSectionFlow/SweepFlow/预认证相关 **36 PASS**；
  `FeatureRpcImpl` 表单快照 42 PASS（v1.90 新表单键）。
- 私有全量：**376 files passed / 1 skipped；4634 passed + 1 expected fail + 24 skipped，0 failed**（记录基线 4625 + 1 expected fail + 24 skipped，+9 新用例；首轮全量仅 1 个本切片表单快照断言待更新，更新后复跑全绿）。
- `tsc --noEmit` PASS；本切片改动文件 ESLint 0 error（仍存在既有未触碰行：
  shared `v2-fields.ts` 的 `Math.hypot` 禁用规则、私有 `SketchRegions.ts`
  既有 unnecessary-assertion/non-null 警告；未在本切片修复）。

### 4.3 隔离真栈（295xx/296xx；test-only；跑完已停止）

- 新 canary（`c3-loft-sweep-20261210`）：Hub 29510 / MS 29511 / WA 29512 /
  Azurite 29500-29502 / Postgres 29532 / Redis 29579 / Maildev 29525/29580；
  与 live 5300/5301/5400-5403/10500-10502 不相交；MS 以**当前工作区源码 +
  `SKETCH_V2_SOLVER_MODE=worker`** 运行；fixture 为真实 LubanCAD 1.0.5
  Part Studio 图（init BodySolid + 空 v2 草图），
  `SKETCH_V2_OUTPUT_MODE=enforce`。
- 结果：**63 checks / 0 failures**。
- 关键数字（真实 worker 求解 + ACIS 内核质量属性）：
  - phase A（off）：同一批 v2 设计 output solved+eligible（bottom 1 region、
    top 2 regions、path line），loft `sectionRefs` 与 sweep
    `profileRegionRefs`+`pathRefV2` 均失败 `sketch/output-unavailable`；
    特征行 0、体体积 0。
  - phase B（on）：
    - rectangle sweep（10×10 沿 5mm v2 line）：**499.99999999999994 mm³**
      （=500，偏差 ~1e-16），表面积 **400 mm²**；`updateParams` 后仍 500。
    - two-section loft（底 10×10 z=0 → 顶 5×5 z=10）：**583.3333333333334 mm³**
      （理论 1750/3≈583.3333），表面积 586.7658 mm²；`updateParams` 改顶面
      10×10 region → **999.9999999999999 mm³**（理论 1000）。
    - stale section pin / 未知 RegionId → 稳定拒收，零特征行、体积不变。
    - cold briefcase reopen：loft 行保留；`updateParams` 冷重建精确复现
      **999.9999999999999 mm³**；delete loft 后 sweep 插入/更新/冷重开精确
      复现 **499.99999999999994 mm³**。
  - `sweep-delete` 后 `getMassProperties` 仍读到上一次提交质量（500），
    下一次几何写即被替换；证据如实记录该读数为观测而非失败断言（随后
    loft 体积 583.333 证明 body 已清空）。
- 证据 JSON（临时产物，不提交）含逐 check 名称/详情与质量属性观测；栈在
  运行后已 `stop`（compose down -v）。测试仅使用隔离 compose/宿主进程，
  未触碰 live 栈或真实用户数据。

## 5. 未做 / 仍阻塞

- **无 Web UI/对话框**：loft 的 v2 有序截面选择、sweep 的 v2 轮廓面域/
  路径线选择均未接；前端仍不发送 `sectionRefs`/`profileRegionRefs`/
  `pathRefV2`。
- **feature-tree / 1.0.5 v2 params 投影**未改（既有缺口）。
- 真栈只证明两截面 loft（frustum/棱柱）与单矩形 sweep；多段 loft 顺序的
  体积区分 oracle 不干净（两/三平行截面反序体积对称），**section 顺序只由
  resolver 单测（payload 序保持）证明**，未宣称真栈顺序 oracle。
- sweep v2 路径用显式 `pathRefV2` 实体 pin 取代 legacy“路径草图恰一条
  直线”的组成守卫：v2 路径草图可含其它几何，被 pin 的 line 仍是唯一路径
  来源；该语义差异已在契约/实现注释登记，未做 live 1:1 对齐。
- `updateParams` 对 loft 只锁有序 sketchId 序列；region 选择可改。sweep
  只锁 profile/path 元素 id，面域/路径实体可改。结构键变更需删除重建。
- 混合代际（v2 轮廓 + legacy 路径 / legacy 轮廓 + v2 路径）已实现并由
  resolver 单测覆盖；真栈只跑双 v2。
- 无 shared modeling schema 变更；无 native/内核通道变更（复用既有
  Loft/Sweep op）。
- 无能力账本状态提升、无产品启用、无 CCB 签收、无 release；release
  hygiene 仍开放：`dist-backend` 内 shared Feature RPC 为 1.86.0，源码为
  1.90.0（未重发布产物；非本切片引入）。
- **不宣称 C3/v2 完成、loft/sweep 全变体完成或 Onshape 1:1。**
- Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 /
  Stage 1 未启动**。

## 6. 验证结果

| 项 | 结果 |
|---|---|
| shared `tsc` 构建 | PASS |
| shared 全量（61 files） | **2173 passed**（记录基线 2161，+12） |
| 私有 `tsc --noEmit` | PASS |
| 私有新增 unit/service | **9/9 PASS** |
| 私有定向回归 | consumption/registry/RpcV2Fields **111 PASS**；loft/sweep/预认证 **36 PASS**；FeatureRpcImpl 表单 **42 PASS** |
| 私有全量 | **376 files passed / 1 skipped；4634 passed + 1 expected fail + 24 skipped，0 failed**（记录基线 4625 + 1 expected fail + 24 skipped，+9 新用例；首轮全量仅 1 个本切片表单快照断言待更新，更新后复跑全绿） |
| 隔离真栈 | **63 checks / 0 failures**（295xx/296xx canary；跑完已停止） |
| contract freeze | PASS（`LubanFeatureRpcInterface` 1.90.0，sourceHash `sha256:e6d77fd482eb…`） |
| rpc-validator freeze | PASS（`v2-fields` `sha256:36b7feb8f14d…`） |
| modeling freeze | PASS（未变，`sha256:648504af725f…`） |
| contract bundle `--mode ci` | PASS（source dirty warning；release 模式会拒绝 dirty tree） |
| ESLint | 本切片改动文件无新增 error；既有未触碰行错误/警告见 §4.2 |

## 7. 变更文件类别

公开仓：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （1.90 doc + `LoftParams.sectionRefs` + `SweepParams.profileRegionRefs`/
  `pathRefV2` + `SweepPathRefV2`）；
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`（loft/sweep 严格
  parser/validator + 1 个新错误码）与包根导出
  `luban-cad/packages/shared/src/index.ts`；
- shared 契约测试 2 个文件；
- `docs/architecture/contract-freeze.json`、
  `docs/architecture/rpc-validator-freeze.json`、
  `docs/architecture/modeling-contract-freeze.json`、
  `docs/contracts/contract-bundle.json`；
- `docs/architecture/AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`
  （Draft/未批准）与本文档。

私有仓（category-level；源码/路径/证据留在私有仓）：

- feature 消费模块（loft 有序截面 resolver、sweep 轮廓/路径 resolver、
  canonical sketchId 解析、`loft/*`/`sweep/*` 稳定码、generic output-only
  预检）；
- 求值器与 FeatureService（op 边界/insert/updateParams/preview、txn 视图
  复验、冷重建预认证的角色化 v2 output 过滤、驱动边）；
- 注册表（loft/sweep zod shape + shared 严格 validator + 表单键）、
  RpcV2Fields shape-only 识别；
- 私有 unit/service 套件；test-only 隔离 canary（295xx/296xx）与真栈
  runner；test-only fixture 生成脚本补 init BodySolid（文档化图不变量）。
