# C13 conicRho 尺寸实现证据（2026-12-09）

> 状态：**Default-off implementation evidence；不是 ADR/CCB 批准、不是能力
> full/1:1、不是产品启用、不是真栈证据。** 工具/入口未注册；`sketchConic`
> 保持 gated；未 commit/push。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。

---

## 1. 语义

- `rho` 仍是持久事实 `conic.geometry.rho`；`conicRho` 尺寸是**绑定到该标量的
  驱动/从动尺寸**，不是第二份几何事实。
- nominal 是 dimensionless `unitless`，严格 `0<rho<1`（0/1/非有限拒绝）；
  每个 conic 至多一个 `conicRho`；shared strict parser 强制
  `dimension.nominal.value === conic.geometry.rho`。
- private design batch：driving createConstraint/updateConstraintDimension 在同批
  直接写 `geometry.rho`（含同批 draft conic）；`updateEntity` 不得与 rho 尺寸
  分歧；driven 只回显持久 rho。
- private solver：`conicRho` 映射为**零 legacy 方程**、零 vertex/curve DOF；
  solved conic 由未变控制点 + 新 rho 重建；output/profile 继续要求 solved rho
  回显设计 rho。
- web：纯字段解析/create/update op planning；**未被任何产品路径 import**；
  无工具注册/能力翻转；expression 以稳定 web code 拒绝（v2 dimension 无
  expression binding，缺 live grounding）。

## 2. 实体级 conic 约束

**未实现**：端点导数数学可精确，但产品语义（约束种类/方向/coincidence/
Onshape 行为）未采集，solver 映射未 grounded。shared parser 以
`sketch/unsupported-binding`（reason `conicEntityConstraintUnsupported`）
fail-closed，dispatcher 防御；无 chord/bezier/point 近似。

## 3. 验证

- shared full：**54 files / 1882 tests PASS**；build/test:types/ESLint PASS。
- web full：**222 files / 3756 tests PASS**；tsc/typecheck:e2e/build/ESLint PASS。
- private targeted：**7 files / 182 tests PASS**（含 conicRho design 9、dispatcher
  23）；tsc/ESLint PASS。
- freeze：contract/modeling/RPC-validator PASS；bundle `--mode ci` PASS（dirty
  warning），`--mode release` 仍因 dirty FAIL。
- **真栈 e2e NOT RUN**。

## 4. 契约/版本/CCB

- additive shared modeling：`DimensionSubfamily` 10→11（`conicRho`）、
  `DimensionQuantityKind` 加 `ratio`、binding shape 加 `conicEntity`、
  `SKETCH_B1_IMPLEMENTATION_GATES.conicRho:"pending"`。
- `LubanFeatureRpcInterface.interfaceVersion` 仍 **1.90.0**；该 scope 折入未发布/
  未签字的 1.90.0 列车，CCB 必须签字或要求单独 bump；`v2-fields` 源 hash 未变
  但 accepted value set 扩大，CCB 需审计。
- 无 v1 DTO/legacy 变更；无 v1 conic；无产品启用。

## 5. 仍阻塞

- rho expressions/variable：无 v2 expression binding，需 live/ADR/contract。
- conic entity-level 约束：需 SK-C13 accepted live 语义、精确 solver
  capability/conformance、ADR/CCB；当前 fail-closed。
- post-create rho UX/drag/regenerate、产品注册/能力 C、真栈/CCB/发布未做。
- **不宣称 C13 完成、conic 约束/尺寸产品可用或 1:1。**
