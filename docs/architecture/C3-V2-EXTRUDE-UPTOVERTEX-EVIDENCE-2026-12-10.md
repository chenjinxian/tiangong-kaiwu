# C3 v2 Extrude `upToVertex` 目标顶点消费证据（shared additive + 私有严格输出消费，2026-12-10）

> 状态：**Default-off additive 切片；不是产品启用、不是 C3/v2 完成、不是 CCB 批准、
> 不是 1:1、不是 release。** 未 commit / push / publish / release。真实用户数据未触碰；
> 私有实现细节只做类别级说明（源码/路径/证据留在私有仓）。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。**
>
> 背景：C3 extrude/revolve/hole/loft/sweep 已按同型模式默认 off 消费 v2
> `SketchOutput`（`C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md` /
> `C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`）。**extrude
> `endBound="upToVertex"`** 此前只能引用 legacy 草图的数字实体/`start|end|center`
> 顶点；v2 草图没有稳定数字 id，因此该终止条件对 v2 目标一直 fail-closed。本切片
> 补上 **v2 持久目标顶点引用**：shared additive `ExtrudeParams.endVertexRefV2`、
> 私有 default-off 严格设计/输出/身份消费；legacy `endVertexRef` 路径逐字不变。
> 开工前已写 Draft AIRR 增补
> `AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`（未批准）。

---

## 1. Shared 契约（1.90.0 未发布列车；CCB 需签收）

| 项 | 内容 |
|---|---|
| 新字段 | `ExtrudeParams.endVertexRefV2?: ExtrudeVertexRefV2`（**单一目标对象**，非数组） |
| 唯一 DTO | `ExtrudeVertexRefV2` 与 `HolePositionRefV2` 同族：显式 `kind:"point"|"vertex"`、canonical `sketchId`/`entityId`、`kind:"vertex"` 必填 canonical `vertexId`、可选 `role` 结构匹配（`vertexId` 权威）；`kind:"point"` 禁止携带 `vertexId`/`role`。不新增第二套“顶点引用”语义。 |
| 互斥/合法性 | 与 legacy `endVertexRef` **互斥**（键在场即互斥）；仅 `endBound="upToVertex"` 合法；仅 `paramsVersion=2` 目标草图行合法（legacy 目标行被 legacy ref 引用 / v2 目标行携带 legacy ref 由后端稳定拒收，无跨代际回退）。 |
| 恰一目标 | 单对象形状由 strict parser 约束（数组/`null`/未知键拒收）；legacy `start/end/center` 的“多候选位置”语义不进入 v2（v2 用持久 `entityId` + `vertexId` 唯一定位）。 |
| 严格入口 | `v2-fields.ts`：`parseExtrudeEndVertexRefV2`、`validateExtrudeEndVertexRefFieldsV2`；own-data 键、**unknown-key 拒收**、canonical `lbid_` ID、kind 校验、`kind:"vertex"` 缺 `vertexId` → `rpc-v2/extrude-end-vertex-pin-incomplete`、与 legacy 同给 → `rpc-v2/extrude-end-vertex-legacy-overlap`、`endBound` 非 `upToVertex` → `rpc-v2/invalid-envelope`。 |
| 深度语义 | 逐字复用 v1：目标顶点经其草图严格 `resolvedFrame` 变换到世界系，沿拉伸方向投影（减 `startOffsetMm`）；非正深度沿用 legacy 求值失败类。 |
| 版本/冻结 | `LubanFeatureRpcInterface.interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive；不二次 bump）；不新增 RPC 方法。`contract-freeze.json` Feature sourceHash `sha256:b52bb10581b8…`；`rpc-validator-freeze.json` v2-fields `sha256:82fbdfdc2f87…`；`modeling-contract-freeze.json` 未变（`sha256:648504af725f…`）；`contract-bundle.json` `--mode ci` PASS（dirty-tree warning）。注：冻结哈希按**当前工作树** shared 源码计算（同一未发布列车内还有其它未提交 additive 切片/工作树改动），不是本切片单独引入的差异基线。CCB 尚未签收；这不是冻结批准。 |

---

## 2. 私有严格目标顶点消费（默认 off）

- gate 不变：`SKETCH_V2_FEATURE_CONSUME=off|on`（缺省/空=off，非法 fail-closed）；
  off 时 v2 目标输入稳定 `sketch/output-unavailable`（`feature-consume-disabled`），
  零 EditTxn/求解/output 生成/body，无 legacy `Sketch.params` 回退。
- 严格读同一 design head + 持久 1.0.5 `SketchOutputRecord`（scope/sketchId/
  revision/designHash/solvedHash/valid/outputEligible/solved 全 pin，复用 C3 的
  单一消费读取器），并把 canonical `sketchId` 唯一解析回 Sketch 元素：
  - `kind:"point"`：design 实体必须存在且为 point；stored output 必须携带同一
    point 实体且 class 一致；位置取 output solved point 的 `geometry.position`；
  - `kind:"vertex"`：design `vertexId` 必须存在且 `entityId` 是其 owner/co-owner；
    可选 `role` 必须匹配该 owner 的结构角色；位置取 stored output 的同一
    `vertexId` solved 顶点，且 output 的 owner/role 必须与 design 一致；
  - 位置仍为草图局部 `(x,y)`，经严格 design `resolvedFrame` 的同一 Gram-Schmidt
    plane 变换进世界系；投影算术与 legacy `upToVertexDistance` 相同（目标 sketch
    平面仅在项目深度方向上起作用，目标顶点可在另一张草图）。
- 身份解析与 hole 稳定位置共用同一单点规则实现（`kind`/class/ownership/role/
  duplicate/non-finite 全部 fail-closed）；无数字 id、无 nominal 坐标、无最近点回退。
- 深度非正：沿用 legacy 文案类，特征 status=1（零 body 变化）；op 边界对 v2 输入
  在此前已零写拒收。
- legacy `endVertexRef` 路径逐字不变（同草图/跨草图、数字实体/`part` 语义、失配
  status=1 行为均保持）；**唯一新增拒收**：legacy ref 命名的目标草图是
  `paramsVersion=2` 行（legacy 数字/`part` 对 v2 无稳定含义，无回退）。
- op 边界/insert/updateParams/preview 全接线；txn 视图复验同一解析器；
  cold rebuild 预认证把 upToVertex 目标草图按 **output-only** 角色纳入 v2 output
  消费过滤（不做 profile 预检、不进入 legacy 求解认证），与 hole/sweep-path
  同口径；同一草图若同时是某特征 profile 则 profile 预检优先。

| 情况 | 结果 |
|---|---|
| env off / 非法 | `sketch/output-unavailable`（`feature-consume-disabled` / `feature-consume-invalid`） |
| design/output missing/duplicate/stale/under/over/scope/solve mismatch | `sketch/output-unavailable` + 精确 reason |
| canonical `sketchId` 不解析/歧义（目标草图为 legacy 或不存在） | `extrude/end-vertex-unavailable` |
| legacy `endVertexRef` 命名 v2 目标行 / 同给 legacy+v2 ref / `endBound` 非 upToVertex | `extrude/end-vertex-unavailable` |
| ref 形状失败 / 实体/顶点不存在/歧义 / kind/class/ownership/role 不匹配 / 非有限坐标 | `extrude/end-vertex-invalid` |
| 深度非正（世界投影不前进） | legacy 求值失败类（status=1，零 body 变化） |
| payload 同时给 `endVertexRefV2` 与 `endVertexRef` | shared wire 门 `rpc-v2/extrude-end-vertex-legacy-overlap` |

全部失败只读：零 EditTxn/求解/output 生成/迁移/body；op 边界零写拒收，冷路径失败
转 status=1。注意：目标草图不建 sketch→feature 驱动边（与 legacy upToVertex 图语义
一致）；编辑目标草图本身不会自动弄脏 extrude 特征，后续 `updateParams`/冷重建会按
当前严格 design head/output 重新解析（stale output 仍 fail-closed）。

---

## 3. 测试（实际命令与计数）

| 项 | 结果 |
|---|---|
| shared `v2-fields.test.ts` + `LubanFeatureRpcInterface.test.ts`（定向） | **194/194 PASS**（point/vertex 正例、数组/null/unknown-key/ID、vertexId 规则、role、legacy overlap、endBound 配对、包根导出、精确 DTO 形状） |
| shared 全量 | **62 files / 2202 tests PASS** |
| shared 构建/测试 tsc | PASS（`dist/` 已重建供私有 link 消费） |
| 私有 `SketchV2FeatureConsumption.test.ts` | **45/45 PASS**（+5：point/owned-vertex 目标世界坐标解析、legacy 目标路径保持、unknown/stale/kind/ownership/role/legacy-mixed 零写、gate off/under/stale、FeatureService 10×10×z 体积 oracle + updateParams 重定向 + 冷重建 + preview + 负例零写） |
| 私有定向回归（UpToVertexFlow/FeatureTypeRegistry/RpcV2Fields/SketchSolveInput） | **87/87 PASS** |
| 私有 FeatureRpcImpl 定向（4 文件，表单/写门/v2 字段） | **89/89 PASS** |
| 私有全量 | **376 files passed / 1 skipped；4639 passed + 1 expected fail + 24 skipped，0 failed**（记录基线 4634 + 1 expected fail + 24 skipped，+5 新用例） |
| 私有 `tsc --noEmit` | PASS |
| ESLint | 私有本切片文件 0 error（3 条既有 warning：FeatureEngine 模板 `never`、FeatureTypeRegistry 既有 non-null；未在本切片修复） |
| freeze/`contract-bundle --mode ci` | PASS（source dirty warning） |
| `contract-bundle --mode release` | 未尝试（dirty tree 必失败；本切片不发布） |

私有 unit/service 几何为真实 ACIS 内核（StandaloneDb），solver 为确定性测试替身；
体积 oracle：倾斜目标平面 local `(u,v) → world z = 2 + 0.6v`；10×10 轮廓到
line end 顶点（world z=5）→ 500 mm³；重定向到 point 实体（world z=8）→ 800 mm³；
profile 草图与目标草图均不进入 legacy 冷认证。

---

## 4. 隔离真栈（297xx canary；跑完已停止）

测试仅使用隔离 compose（Hub 29710 / MS 29711 / WA 29712 / Azurite 29700-29702 /
Postgres 29732 / Redis 29779 / Maildev 29725/29780），与 live
5300/5301/5400-5403/10500-10502 及既有 291xx/295xx canary 不相交；MS 以**当前
工作区源码 + `SKETCH_V2_SOLVER_MODE=worker`** 运行；fixture 为真实 LubanCAD 1.0.5
完整 Part Studio 图（init BodySolid + 空 v2 草图），`SKETCH_V2_OUTPUT_MODE=enforce`。
结果：**65 checks / 0 failures**。

关键 checks（真实 worker 求解 + ACIS 内核质量属性）：

- phase A（`SKETCH_V2_FEATURE_CONSUME=off`）：把空草图编辑为 10×10 全约束矩形并
  在倾斜平面创建 v2 目标草图（2 point + 1 line，全部 fix）；upToVertex 携带
  `endVertexRefV2` 失败 `sketch/output-unavailable`；特征行 0、体体积 0（零写、
  无 legacy 回退）。
- phase B（`=on`，fresh briefcase）：
  - 板 profile upToVertex 到 line end 顶点（world z=5）：
    **499.99999999999994 mm³**（≈500），表面积 > 0；特征行 1，BIS 持久 params
    携带 `endVertexRefV2`；
  - `updateParams` 重定向到 point 实体（world z=8）：**800.0000000000001 mm³**
    （≈800）——同一草图同一设计、目标 solved 世界位置变化后深度/体积更新；
  - 负例：未知 point 实体 → `extrude/end-vertex-invalid`；未解析 canonical
    sketchId → `extrude/end-vertex-unavailable`；legacy ref 命名 v2 目标 →
    `extrude/end-vertex-unavailable`；legacy+v2 同给 →
    `rpc-v2/extrude-end-vertex-legacy-overlap`；均零特征行、零体积变化；
  - under-constrained v2 目标（未约束 loop）：output 不可消费；upToVertex 失败
    `sketch/output-unavailable`，零特征行/体积变化；
  - 悬空 canonical ref（删除独立目标草图后引用）→
    `extrude/end-vertex-unavailable`，零写；
  - 下游 inline blind ADD（1×1×2 完全落在体内，并集不增体积）→ 800；
  - cold briefcase reopen：2 行保留；下游 `updateParams` 触发冷链重建，upToVertex
    特征 **status=0**，BIS params 仍携 `endVertexRefV2`，体积精确复现
    **800.0000000000001 mm³**——证明 persisted ref 在冷重建中被严格消费。
- 证据 JSON 为临时产物（不提交）；栈在运行后已 `stop`（compose down -v）。
- 环境注记：隔离栈以独立 `USERPROFILE` 启动（不改代码/不触碰 live 栈进程）。

---

## 5. 变更文件（public）

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`ExtrudeVertexRefV2` + `ExtrudeParams.endVertexRefV2` + 1.90 头注）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`parseExtrudeEndVertexRefV2` + `validateExtrudeEndVertexRefFieldsV2` + 2 个错误码）
- `luban-cad/packages/shared/src/index.ts`（包根导出）
- shared 契约测试 2 个文件
- `docs/architecture/{contract-freeze,rpc-validator-freeze}.json`、
  `docs/contracts/contract-bundle.json`
- `docs/architecture/AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`
  （Draft/未批准）与本文档

私有仓（category-level；源码/路径/证据留在私有仓）：

- feature 消费模块（v2 upToVertex 目标解析、canonical sketchId → 元素、
  `extrude/end-vertex-*` 稳定码、legacy-v2 代际混用拒收、output-only 预检角色）；
- 求值器（`upToVertexDistance` v2 分支 + 同一投影算术；legacy 分支逐字保留）；
- FeatureService（op 边界/insert/updateParams/preview、txn 视图复验、冷重建
  预认证的 output-only 过滤）；
- 注册表（extrude zod shape + shared 严格 validator + 表单键）、RpcV2Fields
  shape-only 识别；
- 私有 unit/service 套件与 test-only 隔离 canary（297xx）与真栈 runner。

---

## 6. 未做 / 风险

- **无 Web UI**：ExtrudeDialog 仍不发送 `endVertexRefV2`，也没有 v2 目标顶点拾取；
  前端仍 fail-closed/legacy-only。无 CCB 签收。
- 目标草图不建 sketch→feature 驱动边（与 legacy upToVertex 图语义一致）：编辑目标
  草图不会自动重算 extrude，需后续 rebuild/updateParams；本切片不改图语义。
- `endVertexRefV2` 不含逐 ref 的 revision/designHash pin（与 hole `positionRefsV2`
  同口径）：按当前严格 design head/output 解析；output 未更新/过期则 fail-closed。
- `updateParams` 允许重定向目标顶点草图/实体（与 legacy 同口径，无新增结构锁）。
- 真栈只证明 point/vertex 目标 + 倾斜平面深度变化 + 负例 + 冷重建；其它
  upToVertex 组合守卫（symmetric/draft/secondDirection/THIN/endFaceRef/endOffset
  互斥）语义未改，未逐一真栈。
- `rollback`：删除新增字段/分支即回到 legacy；无数据迁移；v2 消费默认 off。
- 无能力账本状态提升、无产品启用、无 shared schema 变更、无 native 通道变更。
- release hygiene 仍开放：`dist-backend` 内 shared Feature RPC 为 1.86.0，源码为
  1.90.0（未重发布产物；非本切片引入）。
- **不宣称 C3/v2 完成、extrude 全变体完成或 Onshape 1:1。**
- Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1
  未启动**。
