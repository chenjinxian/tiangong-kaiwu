# C3 v2 Hole 稳定孔位 positionRefsV2 证据（shared additive + 私有严格位置消费，2026-12-09）

> 状态：**Default-off additive 切片；不是产品启用、不是 C3/v2 完成、不是 CCB 批准、
> 不是 1:1、不是 release。** 未 commit / push / publish / release。Gate 不变：
> **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；
> W0 accepted=0。** 真实用户数据未触碰；私有实现细节只做类别级说明（源码/路径/
> 证据留在私有仓）。
>
> 背景：C3 extrude/revolve 已默认 off 消费 v2 `SketchOutput` 轮廓
> （`C3-V2-EXTRUDE-PROFILE-EVIDENCE-2026-12-09.md` /
> `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`），RegionRef 已提供持久面域选择
> （`C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`）。**Hole** 此前仍只接受
> legacy 草图 `pointIds: number[]`/`vertexRefs`（数字 id）；v2 草图没有稳定数字 id，
> Web HoleDialog 对 v2 fail-closed。本切片补上 **v2 Hole 位置引用**：shared
> additive `HoleParams.positionRefsV2`、私有 default-off 严格位置解析/求值；
> legacy 语义逐字不变。

---

## 1. Shared 契约（1.90.0 未发布列车；CCB 需签收）

| 项 | 内容 |
|---|---|
| 新字段 | `HoleParams.positionRefsV2?: readonly HolePositionRefV2[]` |
| 唯一 DTO | `HolePositionRefV2`：`kind:"point"|"vertex"`（显式）、canonical `sketchId`/`entityId`、`kind:"vertex"` 必填 canonical `vertexId`、可选 `role` 结构匹配（`vertexId` 权威）；`kind:"point"` 禁止携带 `vertexId`/`role`。不新增第二孔位 DTO。 |
| 互斥 | 与 legacy `pointIds`/`vertexRefs` **互斥**（键在场即互斥；v2 行仅新 refs）。缺省 `positionRefsV2` = legacy 语义（默认全部 point）逐字不变。 |
| 选择约束 | 非空；上限 `FEATURE_HOLE_POSITION_REFS_MAX_V2=256`；无稀疏数组；位置身份唯一（point=`entityId`，vertex=`vertexId`）；全部 ref 同一 `sketchId`。 |
| 严格入口 | `v2-fields.ts`：`parseHolePositionRefsV2`、`validateHolePositionRefsV2`；own-data 键、**unknown-key 拒收**、canonical `lbid_` ID、kind 校验、vertex 缺 `vertexId` → `hole-position-refs-pin-incomplete`、重复 → `hole-position-refs-duplicate`、混合 sketch → `hole-position-refs-mixed`、与 legacy 同给 → `hole-position-refs-legacy-overlap`。 |
| 代际 | wire-shape 不判代际；仅 `paramsVersion=2` 草图行合法（legacy 行携带由后端稳定拒收）。孔样式/深度/端条件/表达式/merge/operation 语义逐字复用 v1，不新造语义。 |
| 版本/冻结 | `LubanFeatureRpcInterface.interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive；不二次 bump）；不新增 RPC 方法。`contract-freeze.json` Feature sourceHash `sha256:4fa0fd5e8447…`；`rpc-validator-freeze.json` v2-fields `sha256:7843d8e58d76…`；`modeling-contract-freeze.json` 未变（`sha256:648504af725f…`）；`contract-bundle.json` `--mode ci` PASS。CCB 尚未签收；这不是冻结批准。 |

---

## 2. 私有严格位置消费（默认 off）

- gate 不变：`SKETCH_V2_FEATURE_CONSUME=off|on`（缺省/空=off，非法 fail-closed）；
  off 时 v2 孔位输入稳定 `sketch/output-unavailable`（`feature-consume-disabled`），
  零 EditTxn/求解/output 生成/body，无 legacy `Sketch.params` 回退。
- v2 行：要求 `positionRefsV2`；携带 legacy `pointIds`/`vertexRefs` 稳定
  `hole/position-unavailable`（数字 id 对 v2 无稳定含义，无回退）。legacy 行携带
  `positionRefsV2` 同样稳定拒收；legacy 行其余语义逐字不变。
- 严格读同一 design head + 持久 1.0.5 `SketchOutputRecord`（scope/sketchId/
  revision/designHash/solvedHash/valid/outputEligible/solved 全 pin，复用 C3 的
  单一消费/materializer），并按稳定 ID 解析位置：
  - `kind:"point"`：design 实体必须存在且为 point；stored output 必须携带同一
    point 实体且 class 一致；位置取 output solved point 的 `geometry.position`；
  - `kind:"vertex"`：design `vertexId` 必须存在且 `entityId` 是其 owner/co-owner；
    可选 `role` 必须匹配该 owner 的结构角色；位置取 stored output 的同一
    `vertexId` solved 顶点，且 output 的 owner/role 必须与 design 一致；
  - 位置仍为草图局部 `(x,y)`，经严格 design `resolvedFrame` 的同一 Gram-Schmidt
    plane 变换进世界系；孔轴 = 草图平面法向（与 v1 相同）；孔位顺序 = 载荷序，
    语义与 v1 坐标逐字等价。
- 孔样式（simple/counterbore/countersink）、深度/端条件（blind/throughAll/
  upToNext）、钻尖、表达式物化、merge/operation、多目标 REMOVE 全部沿用既有 v1
  求值路径；本切片不新增几何语义。`upToNext` 逐孔探针同样改用 v2 严格平面/位置。
- cold rebuild/op 预认证：`paramsVersion=2` 且只被 v2 output 消费特征引用的草图
  不再进入 legacy 求解认证。hole-only 草图做 output pins/validity + 严格平面预检
  （无 profile 需求，point-only 草图合法）；同一草图若还有 profile 消费者则仍做
  单一 extractor 的精确 profile 预检。孔位引用在 apply 分支/updateParams 预检/
  求值器同门再解析。

| 情况 | 结果 |
|---|---|
| env off / 非法 | `sketch/output-unavailable`（`feature-consume-disabled` / `feature-consume-invalid`） |
| design/output missing/duplicate/stale/under/over/failed/scope/solve mismatch | `sketch/output-unavailable` + 精确 reason |
| v2 行缺 `positionRefsV2` / v2 行带 legacy refs / legacy 行带 `positionRefsV2` | `hole/position-unavailable` |
| refs 共享 parser 失败 / sketchId 不匹配 / 实体/顶点不存在/歧义 / kind/class/ownership/role 不匹配 / 非有限坐标 | `hole/position-invalid` |
| payload 同时给 `positionRefsV2` 与 legacy refs | shared wire 门 `rpc-v2/hole-position-refs-legacy-overlap`（RPC v2 字段扫描亦识别该子树但不改 v2 identity write 门控） |

全部失败只读：零 EditTxn/求解/output 生成/迁移/body；op 边界零写拒收，冷路径失败
转 status=1。

---

## 3. 测试（实际命令与计数）

| 项 | 结果 |
|---|---|
| shared `v2-fields.test.ts` + `LubanFeatureRpcInterface.test.ts`（定向） | **175/175 PASS**（+9：point/vertex 正例、互斥/重复/混合/cap/稀疏/unknown-key/ID/role、包根导出、精确 DTO 形状） |
| shared 全量 | **61 files / 2161 tests PASS**（记录基线 2152） |
| 私有 `SketchV2FeatureConsumption.test.ts` | **31/31 PASS**（+8：point/vertex 位置解析、wrong/stale/unknown/owner/role/duplicate 零写、v2 行 legacy refs 与 legacy 行新 refs 拒收、off/under/stale；FeatureService 板 extrude → 3 孔 throughAll 体积 oracle、updateParams、cold rebuild、未知/过期/legacy refs 零写、legacy pointIds 回归） |
| 私有定向（registry/hole/revolve/RPC v2/consumption） | **128/128 PASS** |
| 私有全量 | **4625 passed + 1 expected fail + 24 skipped**（376 files passed / 1 skipped；记录基线 4617，+8） |
| shared 构建/测试 tsc、私有 `tsc --noEmit` | PASS |
| ESLint | 私有本切片文件 0 error（仅既有 warning）；shared 仅**既有**未触碰行的 `Math.hypot` 禁用错误 |
| freeze/`contract-bundle --mode ci` | PASS（source dirty warning） |
| `contract-bundle --mode release` | **FAIL（预期）**：`source.dirty`——未提交的契约变更；无 release 尝试 |

私有 unit/service 几何为真实 ACIS 内核（StandaloneDb），solver 为确定性测试替身；
体积 oracle：10×10×5 板 500 mm³；3 个 φ2 throughAll 孔 = 500−15π；φ2.5 更新 =
500−3·π·1.25²·5（孔心间距 2.83，半径 >1.415 会重叠，故上限取 1.25）。

**并发 flake（如实记录）**：最终代码的两轮全量并发运行中，各出现 1 次
`N9SaveGuard.test.ts` 的 undo/redo 几何相等瞬时失败；该文件单独复跑连续 **14/14**
通过，且仅该组 N9 四文件组合复跑 **23/23** 通过；随后最终全量 **4625 绿**。
失败测试使用 legacy extrude/boolean、与本切片新路径无关，未改其断言；不据此宣称
全量从未失败。

---

## 4. 隔离真栈（291xx C13 canary；跑完已停止）

测试仅使用隔离 compose（Hub 29110 / MS 29111 / WA 29112 / Azurite 29100），
MS 以**当前工作区源码 + `SKETCH_V2_SOLVER_MODE=worker`** 运行；fixture 为真实
LubanCAD 1.0.5 完整 Part Studio 图（init BodySolid + 空 v2 草图），
`SKETCH_V2_OUTPUT_MODE=enforce`。结果：**45 checks / 0 failures**。

关键 checks（真实 worker 求解 + ACIS 内核质量属性）：

- phase A（`SKETCH_V2_FEATURE_CONSUME=off`）：同一草图提交 10×10 矩形 + 2 个
  point + 1 个 construction circle（圆心）设计并生成 output；hole 携带
  `positionRefsV2`（2 point + 圆心 vertex）失败 `sketch/output-unavailable`；
  特征行 0、体体积 0（零写、无 legacy 回退）。
- phase B（`=on`，fresh briefcase）：
  - 板 extrude 5mm NEW：**499.99999999999994 mm³**（≈500）；
  - hole（2 point + 圆心）φ2 throughAll：**452.878451307357 mm³
    ≈ 500 − 15π（452.876110196）**，特征行 2（extrude + hole）；
  - `updateParams` φ2.5：**426.3725801677434 mm³ ≈ 500 − 23.4375π
    （426.368922181）**；
  - 负例：stale `sketchId`/未知 entity → `hole/position-invalid`；v2 行仅 legacy
    `pointIds` / 缺 refs → `hole/position-unavailable`；均零特征行、零体积变化；
  - under-constrained v2 草图（未约束 loop + point）：output 不可消费；hole
    失败 `sketch/output-unavailable`，零特征行/体积变化；
  - cold briefcase reopen：2 行保留；`updateParams` 冷重建精确复现
    **426.3725801677434 mm³**；
  - 经**板特征**的冷依赖重建（载荷不携带孔 refs）：仍精确复现同一体积——证明
    persisted hole params 的 `positionRefsV2` 在冷重建中被严格消费（若丢失会
    变成 `hole/position-unavailable` 或体积漂移）。
- 证据 JSON 为临时产物（不提交）；栈在运行后已 `stop`（compose down -v）。
- 环境注记：本机另一长期运行的调试进程持有默认 iModel profile；隔离栈以独立
  `USERPROFILE` 启动（不改代码/不杀该进程），MS/WA/Hub 使用独立 profile 目录。

---

## 5. 变更文件（public）

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`HolePositionRefV2` + `HoleParams.positionRefsV2` + 1.90 头注）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`parseHolePositionRefsV2` + `validateHolePositionRefsV2` + 错误码）
- `luban-cad/packages/shared/src/index.ts`（包根导出）
- shared 契约测试 2 个文件
- `docs/architecture/{contract-freeze,rpc-validator-freeze}.json`、
  `docs/contracts/contract-bundle.json`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`CONTRACT-CHANGE-BOARD.md`（CCB-004）、
  本证据文档

私有仓（category-level；源码/路径/证据留在私有仓）：

- feature 消费模块（v2 hole 位置解析/严格 ownership/role/class 校验、
  `hole/position-*` 稳定码、hole-only output preflight、upToNext v2 位置探针）；
- 求值器与 FeatureService（op 边界/updateParams 预检、txn 视图复验、冷重建预认证
  的 v2 output 消费过滤扩展至 hole）；
- 注册表（hole zod shape + shared 严格 validator + 表单键）、RPC v2 字段扫描；
- 私有 unit/service 套件与 test-only 真栈 runner（C3 291xx hole）。

---

## 6. 未做 / 风险

- **无 Web HoleDialog/API 消费**：前端仍不发送 `positionRefsV2`；v2 hole 对话框
  仍 fail-closed。本切片只到 shared + 私有默认 off 求值。
- 未做 v2 loft/sweep、v2 revolve/edit Web 开启、RegionId 选择 UI 回归；无能力
  翻转/产品启用/发布。
- `positionRefsV2` 不含逐 ref 的 revision/designHash pin：与 legacy `pointIds`
  一样按当前严格 design head/output 解析；草图改参后 output 重新生成即跟随新位置，
  output 未更新则 stale fail-closed。若后续需要“锚定历史 revision”，需另立契约
  决策，不在本切片。
- 真栈只证明 blind plate + 3 孔 throughAll + φ2.5 更新 + cold reopen；counterbore/
  countersink/钻尖/upToNext/blind/多目标 REMOVE 复用同一位置/平面路径，未逐一真栈。
- shared wire 层“同时给新 refs 与 legacy refs”在 RPC v2 门即拒收（早于后端），
  已在服务测试记录；后端对“仅 legacy refs 的 v2 行”仍稳定拒收。
- 未做视觉/live/Playwright；无 CCB 签收；无 commit/push/release。
- **不宣称 C3/v2 完成、Hole 全变体完成或 Onshape 1:1。**
- Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1
  未启动**。
