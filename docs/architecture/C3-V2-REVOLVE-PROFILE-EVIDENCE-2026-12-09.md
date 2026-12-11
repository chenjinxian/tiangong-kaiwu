# C3 v2 SketchOutput → revolve profile + v2 line axis 消费证据（2026-12-09）

> 状态：**Default-off private-backend implementation + isolated true-stack
> evidence + public additive RPC field（1.90.0 未发布列车，CCB 未签收）；
> 不是 C3/v2 完成、不是 shared/RPC 冻结批准、不是产品启用、不是 1:1。**
> 未 commit/push/publish/release。真实用户数据未触碰；私有实现细节只做
> 类别级说明（源码/路径/证据留在私有仓）。Gate 不变：**G0 NO-GO、G1 formal
> 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**

---

## 1. 范围

W-15 下游消费的 revolve 扩展。此前 revolve 的轮廓与轴都只来自 legacy
`Sketch.params` solved snapshot（`axis.sketchEntityId` 是 legacy 数字实体 id）；
v2 草图（`paramsVersion=2`）没有该 snapshot，数字轴对 v2 也没有稳定含义。

本切片为 **revolve** 接通：

- v2 `SketchOutput` 轮廓消费——复用 C3 extrude 的同一严格 profile resolver
  （strict design head / 1.0.5 output pins/validity / 单 extractor 一致性 /
  精确 kernel loops / Gram-Schmidt plane），不复制第二套提取器；
- v2 草图内 **line 实体作为旋转轴**——新增 shared additive
  `RevolveParams.axisRefV2`（稳定 `lbid_` sketchId + entityId），私有端按稳定
  ID 在严格 design head 中定位 line，并用同一 stored output 的 solved 几何构造
  世界轴；
- legacy 行（`paramsVersion` 缺失/1）完全走原路径，`axis` 语义逐字不变；
- 默认 off（`SKETCH_V2_FEATURE_CONSUME=off`），失败零写/零 body、无 legacy
  回退、无数字 id/坐标回退。

不在本切片：Web UI/对话框、RegionId 选择 UI、loft/sweep/hole 的 v2 消费、
feature-tree 的 v2 投影修复、能力/发布/CCB。

## 2. Shared contract additive（1.90.0，未发布列车；CCB 需签收）

| 项 | 内容 |
|---|---|
| 新字段 | `RevolveParams.axisRefV2?: { sketchId: SketchId; entityId: SketchEntityId }`（canonical `lbid_` 稳定引用；只读形状） |
| 互斥 | `axis` 与 `axisRefV2` **恰一**；都缺/都给 = 稳定失败（shared validator + 服务端 zod 双重裁决） |
| legacy | `axis?: { sketchEntityId: number }` 形状保留；legacy 草图行的语义逐字不变（`axis` 变为可选只是为了让恰一形状可表达） |
| 严格 parser | `v2-fields.ts` 新增 `parseRevolveAxisRefV2`（plain-object/own-data 键、**unknown-key 拒收**、canonical `lbid_` 校验）与 `validateRevolveAxisFieldsV2`（恰一 + v2 严格解析；legacy 值不重校验，保持原语义） |
| 版本 | `LubanFeatureRpcInterface.interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive；不二次 bump）；不新增 RPC 方法 |
| 边界 | `axisRefV2` 只对 `paramsVersion=2` 草图行合法（backend/data 检查，不是 wire-shape 检查）；legacy 草图带该字段稳定拒收 |

冻结/打包产物已重生成并通过：`contract-freeze.json`（1.90.0 source hash 更新、
note 记录 C3 revolve scope）、`rpc-validator-freeze.json`（`v2-fields` 全 token
流更新）、`modeling-contract-freeze.json`（未变）、`contract-bundle.json`
（`--mode ci` PASS；dirty-tree warning 见 §6）。CCB 尚未签收；这不是冻结批准。

## 3. 私有消费语义（默认 off）

### 3.1 行代际与 env

- `SKETCH_V2_FEATURE_CONSUME=off|on`：缺省/空=off，其它拼写 fail-closed；
- legacy 行从不咨询该 gate（路径逐字不变）；
- v2 行 + `SKETCH_V2_FEATURE_CONSUME=off` → `sketch/output-unavailable`
  （`feature-consume-disabled`），零写、无 legacy `Sketch.params` 回退。

### 3.2 轴

- v2 行要求 `axisRefV2`；携带 legacy `axis` 稳定 `revolve/axis-unavailable`
  （数字 id 对 v2 无稳定含义）；
- 严格 design head 读取（行标记、唯一 canonical design aspect、canonical
  definitionJson、重算 designHash、plane/unitSystem 一致），按
  `axisRefV2.entityId` 找 design line 实体（非 line 拒收）；
- `axisRefV2.sketchId` 必须等于该 v2 设计的 canonical sketchId（轴必须与轮廓
  同草图）；
- 轴端点取 **同一 stored output 的 solved line 几何**（与轮廓 extractor 同一
  solved 数据）；方向 = line start → end；起点 = solved start；经与轮廓相同的
  `resolvedFrame` Gram-Schmidt 变换到世界系；
- design 与 output 的实体 class 必须一致；solved 实体缺失/class 不一致/
  零长轴/非有限端点/轴与草图面法向不垂直 → 稳定 fail-closed；
- 不读取 legacy 数字 id，不回退 nominal 坐标。

### 3.3 轮廓、角度与操作

- 轮廓：完全复用 C3 extrude 的单一 v2 resolver（stored output 全 pin、
  `extractSketchProfiles` 精确一致、精确 kernel loops、plane 变换）；
- 面域选择：默认 **全部 stored regions**（v2 语义）；显式 `regions`/
  `regionIndex` 按 stored output 顺序；legacy 默认仍是 `[0]`；
- `fullRevolve=true` → 2π；否则 `angle` 弧度 `(0, 2π]`（zod + 求值层双守卫）；
  `angleExpression` 仍按既有表达式路径在写前物化为弧度 `angle`，与 v2 轴组合
  无额外语义；
- 特征内 `operation` add/subtract/new 与多面域 Unite/孔 CSG 沿用既有求值路径；
- 轴-轮廓退化（面域 bbox 角点全部落轴，旋转半径 0）稳定拒收。

### 3.4 失败语义

| 情况 | 结果 |
|---|---|
| env off / 非法 | `sketch/output-unavailable`（`feature-consume-disabled` / `feature-consume-invalid`） |
| output missing/under/over/failed/stale/scope/solve mismatch | `sketch/output-unavailable` + 精确 reason |
| design 行/aspect/hash/canonical/plane 不一致 | `sketch/output-unavailable`（`design-unavailable`） |
| extractor 不一致 / unsupported entity / 退化平面 | `sketch/output-unavailable`（`profile-invalid`） |
| v2 行缺 `axisRefV2` / v2 行带 legacy `axis` / legacy 行带 `axisRefV2` | `revolve/axis-unavailable` |
| 轴实体不存在 / 非 line / 非有限/零长 / 与面不垂直 / design-output class 不一致 | `revolve/axis-invalid` |
| 面域整体落轴 | `revolve/axis-profile-degenerate` |
| 非全周 angle 越界（防御） | `revolve/angle-invalid` |

全部失败为只读：零 EditTxn/求解/output 生成/迁移/body；op 边界零写拒收，冷路径
失败转 status=1。

## 4. 测试与真栈证据

### 4.1 shared

- `v2-fields.test.ts`：新增 axisRefV2 正/负例——恰一、unknown key、canonical
  ID、包根导出；`LubanFeatureRpcInterface.test.ts`：`RevolveParams` 精确形状
  （`axis` 可选 + `axisRefV2`）与 legacy/v2 载荷可构造回归锁。
- shared 全量：**61 files / 2141 tests PASS**（基线 61/2135，+6）。
- `tsc` 构建 PASS。

### 4.2 private unit/service

- 新 suite **14/14 PASS**（StandaloneDb + 真实内核；solver 为确定性测试替身）：
  - v2 矩形（10×10）绕 v2 construction line 轴（x=0）全周旋转：体积 ≈ 1000π，
    圆柱 3 个 BRep 面；
  - 有限角 π/2：体积 ≈ 250π；`updateParams` 与 cold rebuild 精确复现；
  - 轴方向反向（line end→start）：resolver `axisDir` 取反；
  - 平移 resolvedFrame：profile 与 axis 共享同一 plane 变换、局部→世界单位一致；
  - v2 行缺轴/legacy 轴、legacy 行带 axisRefV2、未知实体、非 line、sketchId
    不匹配 → 稳定错误、零写（txn id + raw file hash 不变）；
  - env off/非法、under-constrained、missing、stale output →
    `sketch/output-unavailable`、零写；
  - v1 legacy revolve（同一 legacy 请求经 v2-aware wrapper 与原 resolver）
    角度/轴/面域逐项一致。
- 既有 legacy revolve 套件（`RevolveFlow`/`RevolveAddFlow`）与 v2 extrude
  套件、注册表/预检套件回归 PASS。
- 私有全量：见 §6（本次运行计数）。

### 4.3 隔离真栈（291xx C13 canary；跑完已停止）

测试仅使用隔离 compose（Hub 29110 / MS 29111 / WA 29112 / Azurite 29100），
MS 以 **当前工作区源码 + `SKETCH_V2_SOLVER_MODE=worker`** 运行；fixture 为真实
LubanCAD 1.0.5 完整 Part Studio 图（init BodySolid + 空 v2 草图），
`SKETCH_V2_OUTPUT_MODE=enforce`。结果：**45 checks / 0 failures**。

关键 checks（真实 worker 求解 + ACIS 内核质量属性）：

- phase A（`SKETCH_V2_FEATURE_CONSUME=off`）：约束矩形 + construction 轴线
  edit 提交，output solved+eligible、一个 Region；revolve 携带 `axisRefV2`
  失败 `sketch/output-unavailable`（off 文案，无 legacy 回退）；特征行 0、body
  体积 0。
- phase B（`=on`，fresh briefcase）：同一 v2 design 的 `axisRefV2` 为 canonical
  `lbid_`；全周 revolve 成功，**体积 3141.5613 mm³（≈1000π，偏差 0.001%）**，
  表面积 1256.6266 mm²（≈400π）；真实内核产 1 个 revolve 特征行。
- `updateParams` 角度 π/2：**体积 785.3877 mm³（≈250π，偏差 0.0013%）**。
- v2 行带 legacy 数字轴：`revolve/axis-unavailable`；特征数/体积不变。
- 新建 under-constrained v2 草图（矩形+轴线，无约束）：output
  `outputEligible=false`；revolve 失败 `sketch/output-unavailable`
  （under-constrained）；特征数/体积不变。
- cold briefcase reopen：特征行保留；`updateParams` 触发冷重建，体积精确复现
  **785.3877 mm³ / 514.1567 mm²**。
- 证据 JSON（临时产物，不提交）：含逐 check 名称/详情与三次质量属性观测；
  栈在运行后已 `stop`（compose down -v）。

## 5. 未做 / 仍阻塞

- **无 Web UI/对话框**：revolve 的 v2 轴选择、RegionId 选择/拾取 UI 未接；
  前端仍不发送 `axisRefV2`。
- **feature-tree / 1.0.5 v2 params 投影**未改（既有缺口）；本切片不触碰
  `getFeatureTree` 的 ParamsEnvelope@1.0.4 投影行为。
- loft/sweep/hole、`upToVertex` 指向 v2 仍 legacy-only/fail-closed。
- 真栈只证明 blind full revolve ADD 与有限角 π/2（其它 operation/孔/多面域
  复用同一求值路径，未逐一真栈）。
- `angleExpression` + v2 轴组合在求值层按既有物化路径支持，但本切片未单独
  真栈；若后续发现该组合无法安全表达，保持 fail-closed 并登记。
- GS-in-MS 模式（`GS_IN_MS_MODE`，默认 off）的 revolve 映射仍按 legacy
  `params.axis` 读取并对缺轴 fail-closed；本切片不扩展该模式消费
  `axisRefV2`，v2 revolve 在其启用时稳定拒收而非静默错误。
- 无 shared modeling schema 变更；无 C2/C13 工具修改；无 C3 extrude 语义
  修改（只复用其 helper）。
- 无能力账本状态提升、无产品启用、无 CCB 签收、无 release。
- **不宣称 C3/v2 完成、revolve 全变体完成或 Onshape 1:1。**
- Gate 不变：**G0 NO-GO / G1 formal 0/15 / G2 未冻结 / G3 未开始 / Stage 1
  未启动**。

## 6. 验证结果

| 项 | 结果 |
|---|---|
| shared `tsc` 构建 | PASS |
| shared 全量（61 files） | **2141 passed**（基线 2135，+6） |
| 私有 `tsc --noEmit` | PASS |
| 私有新 revolve suite | **14/14 PASS** |
| 私有全量 | **4608 passed + 1 expected fail + 24 skipped**（基线 4594，+14）；全量并发运行中 1 个既有 IPC close/save 测试 180s 超时，**单文件复跑 3/3 PASS**（非本切片语义回归） |
| contract freeze | PASS（`LubanFeatureRpcInterface` 1.90.0，hash 更新） |
| rpc-validator freeze | PASS（`v2-fields` 全 token 流更新） |
| modeling freeze | PASS（未变） |
| contract bundle `--mode ci` | PASS（source dirty warning；release 模式会拒绝 dirty tree） |
| release hygiene | **FAIL**：`contract.shipped`——`dist-backend` 内 shared Feature RPC 为 1.86.0，源码为 1.90.0（未重发布产物；非本切片引入）；无 release 尝试 |
| ESLint | 本切片改动文件无新增 error；仍存在**未触碰行**的既有 error（shared `v2-fields.ts` 的 `Math.hypot` 禁用规则、`sketch-v2.test.ts` shadow；私有 `SketchRegions.ts` 既有 unnecessary-assertion），未在本切片修复 |

私有全量计数：**4594 → 4608 passed（+14）、1 expected fail、24 skipped**。
全量并发运行中既有 IPC close/save 测试出现一次 180s 超时；该文件随后单独复跑
**3/3 PASS**，不是本切片引入的语义失败，但如实记录（无伪造全绿）。

## 7. 文件类别（类别级）

公开仓：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（v1.90 doc +
  `RevolveParams.axis/axisRefV2` + `RevolveAxisRefV2`）；
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`（严格 axisRefV2 parser +
  恰一 validator）与包根导出；
- shared 契约测试 2 个文件；
- `docs/architecture/contract-freeze.json`、`docs/architecture/rpc-validator-freeze.json`、
  `docs/contracts/contract-bundle.json`、本证据文档。

私有仓（category-level）：

- feature 注册表（revolve zod/表单：`axis` 可选、`axisRefV2` strict、恰一）；
- feature 消费模块（v2 profile 复用 + v2 line axis resolver + v2-aware
  revolve 入口）；
- feature 服务/求值/预检（op 边界、insert/update、冷重建的 v2 profile 特征
  过滤扩展至 revolve）；
- legacy revolve resolver（`axis` 可选化的防御守卫）；
- 新 unit/service 套件；test-only 真栈 fixture/harness 脚本。
