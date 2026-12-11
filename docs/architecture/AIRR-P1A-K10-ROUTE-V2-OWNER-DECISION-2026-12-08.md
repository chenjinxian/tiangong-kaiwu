# P1-A SK-K10 Normal 路线决定：v2 目标路线（2026-12-08）

> 状态：**Owner 电子决定记录；路线选择，不是实现完成、不是 W0 accepted、
> 不是能力 full、不是 Gate/Stage/release 变更。**
> 决定方式：Owner 在交互会话中选择“v2 目标路线”。
> 依据：`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §2.2/§2.3；
> `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`（条件批准）；
> `AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`。

---

## 1. 决定

`SK-K10` Normal 采用 **v2 目标路线（K10-V2）**：

- 不新增 v1 `SketchConstraintDto.kind` 的 `normal`，不走 K10-V1 legacy 端到端。
- 目标实现顺序：
  1. v2 worker 支持 `fitSpline` 实体（当前显式拒绝）；
  2. v2 normal 约束映射（line + fitSpline，共享端点；G1 语义，不映射成 Tangent）；
  3. v2 曲线显示/拾取前置（当前 v2 设计读面只有计数摘要）；
  4. capability descriptor/projection 与 conformance；
  5. 默认 off 的真栈 e2e、失败零写、undo、冷开；CCB 后才可产品启用。
- shared 侧已完成的 `K10-S1`（normal 目标策略，line+fitSpline；v2 parser）继续有效；
  它不依赖 v1 DTO，也不改变后端现状。
- C13 仍按 v2 路线；Slot/Text/G2/G3 不在本决定范围。

---

## 2. 约束与不宣称

1. 默认 off；后端未配对前 normal 仍 unsupported/零写；不得宣称 apply 成功。
2. 不因为路线选择而放宽 C1/C3/C5：C1 仅 5 行豁免；G2/G3 仍 gated；ADR 条件批准
   不等于实现完成。
3. 不新增第二套建模/编辑 API；v2 写入走 v2 `applySketchEdit`/FeatureOp 管道，
   不得回退 legacy `updateSketch`。
4. 共享契约变更仍需 CCB/版本列车与 shared → backend → web 配对发布；
   `interfaceVersion` 未在本决定中 bump。
5. 不宣称 K10 已实现/已 full/已 1:1；不宣称 Gate/Stage/release 变化。

---

## 3. 签字

| 决定 | 范围 | 路线 | 签字人 | 日期 |
|---|---|---|---|---|
| 选择 v2 目标路线 | SK-K10 Normal | K10-V2；不做 v1 DTO normal | Owner（交互会话，电子记录） | 2026-12-08 |

---

## 4. 后续

- 先做私有 backend v2 `fitSpline` 实体能力审计/实现，再做 normal 映射；公共侧
  v2 显示/拾取与 conformance 并行准备。
- 每步默认 off；未通过真栈/失败/undo/冷开与 CCB 前，不注册工具、不翻 capability。
