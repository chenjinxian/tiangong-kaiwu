# C3 v2 SketchOutput → extrude profile 消费证据（2026-12-09）

> 状态：**Default-off private-backend implementation + isolated true-stack
> evidence；不是 shared/RPC/契约变更、不是 ADR/CCB 批准、不是 C3/v2 完成、
> 不是产品启用、不是 1:1。** 未 commit/push/publish/release。
> 真实用户数据未触碰；私有实现细节只做类别级说明（源码/路径/证据留在私有仓）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 范围

W-15 下游消费：FeatureService 的 extrude 轮廓此前只从 legacy
`Sketch.params` solved snapshot 取；v2 草图（`paramsVersion=2`）无该 snapshot。
本切片在私有后端为 **extrude 家族**接通 v2 `SketchOutput` 轮廓消费：

- 单一轮廓入口（`resolveExtrudeSketchProfile`）同时服务首次求值与 rebuild；
- 仅 `paramsVersion=2` 行走 v2 分支；legacy 行完全走原路径（默认 `[0]`）；
- v2 分支：严格 design-head 读（行标记/唯一 canonical design aspect/行与
  aspect pins/重算 designHash/plane+unitSystem 一致）→ 读取持久化 1.0.5
  `SketchOutputRecord` → shared `consumeSketchOutput` 全 pin（scope/sketchId/
  revision/designHash/solvedHash/valid/outputEligible/solved）→ 用唯一 v2
  profile 提取器从 design + output solved entities/vertices 重新提取，要求
  signature/loop-token 与存储 output 精确一致 → 精确 kernel loops
  （`LineSegment3d`/`Arc3d`；整圆两半弧；conic 走 shared `sampleConic`），
  保留存储 output 的 RegionId/signature 顺序。
- 默认选择存储 output 的全部 regions；显式 `regions`/`regionIndex` 使用
  output 顺序（RegionId 选择 UI 后续）。
- 预检/冷重建：extrude 家族独占消费的 v2 草图走 output consumer 校验并
  排除 legacy solve certification；sketch→feature drive 边保持。

## 2. 默认 off 与失败语义

- env `SKETCH_V2_FEATURE_CONSUME=off|on`：缺省/空=off，非法值 fail-closed；
  off 时 v2 草图作为特征输入稳定 `sketch/output-unavailable`
  （`feature-consume-disabled`），零写、不回退 legacy。
- missing/duplicate/stale/under/over/failed/scope/solve-mismatch/invalid
  output、unsupported entity、extractor 不一致、退化平面 →
  `sketch/output-unavailable` + 精确 reason/code；零 EditTxn/solver/output
  生成/body；无静默空 profile。
- 未生成/求解/迁移/改写任何 v2 设计或 output；无 shared/RPC/契约变更。

## 3. 验证

- 私有新 unit/service 套件：**18/18 PASS**（圆圆柱体体积/3 个 BRep 面；
  共享顶点矩形+孔体积/7 面；under/missing/stale/off 零写 fail-closed；
  legacy 对等；冷重建）。
- 私有全量：**4594 passed + 1 expected fail + 24 skipped，0 failed**
  （基线 4576+1+24，+18 新用例）。
- 隔离真栈（291xx C13 canary；跑完已停止）：**52 checks / 0 failures**。
  **2026-12-09 后续**：同一 runner 在 RegionRef 切片扩展到 **70/70**
  （默认全 regions 10π vs 单 ref 5π、stale/未知 ID 零写、cold reopen 精确），
  见 `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`；本文件的 52 为
  当时基线。
  - 默认 off：受限 v2 矩形 output eligible，但 extrude 拒收
    `sketch/output-unavailable`；零 feature 行、零 body 体积。
  - env on：矩形 extrude **500.0 mm³ / 400.0 mm²**；v2 circle throughAll
    REMOVE **484.2928 mm³ = 500 − 5π**。
  - under-constrained v2 loop（`outputEligible=false`）拒收，无 feature/
    体积变化。
  - `updateParams` rebuild 与 cold briefcase reopen 重建均精确复现
    **484.2928 mm³**。
- 私有 `tsc --noEmit` clean；改动 feature 文件定向 ESLint 0 error（仅既有
  warning）。
- 两处既有潜伏缺口顺带最小修复（不改变既有语义）：fresh-process schema
  registration 的 class alias 比较；1.0.5 legacy inline feature-param 的读取
  路径（marker-less envelope 仍 fail-closed）。

## 4. 未做 / 仍阻塞

- revolve/loft/sweep/hole 与 `upToVertex` 指向 v2 仍 legacy-only/fail-closed；
  真栈仅证明 extrude blind ADD 与 throughAll REMOVE（其它 extrude 变体复用
  同一 resolver，未逐一真栈）。
- RegionId 选择/拾取 UI、v2 feature-params 行在 1.0.5 文档上的
  `getFeatureTree` 投影（既有缺口）未做。
- 无 shared/RPC/契约/能力变更、无产品启用、无 CCB/发布；真实数据未触碰。
- **不宣称 C3/v2 完成、extrude 全变体完成或 1:1。**
