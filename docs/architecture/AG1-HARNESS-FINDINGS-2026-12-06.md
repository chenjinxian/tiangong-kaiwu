# AG1 harness 执行发现与未决契约（2026-12-06）

> 状态：**工作记录；不是 ADR、不是批准、不是产品/Gate 证据。**
> 来源：`scripts/map-harness/` 七个可执行参考切片（identity/query/gs/params/
> sketch/interop/mate）与四份 AG1 AIRR（本文撰写时为 Draft；四份 AIRR 已于
> 2026-12-06 由 Owner 批准 OD-01..OD-05，批准不关闭本文 findings）。fixtures 仍为
> skeleton，invariants 仍为 not-run；以下发现不得被“runner PASS”掩盖。

## 1. Registry 对账

- 已证明：`153 = 56 + 81 + 16`；`153 − 21 concept/UI/table − 4 metadata −
  7 variant-collapsed + 1 spec-only Quadrant = 122`；S1=23、S2=26、F1=33、
  F2=18、F3=22；page map 154 行与 registry 122 非 X + 4 X 一一对应。
- 未证明：`158−153=5` 页无 P0.0 crawl manifest；`150` 无 P0.1 语义枚举；
  `150−122=28` concept/metadata 未逐项枚举；122 组合存在第二种（PartStudio/
  wrap + 无 Quadrant）。
- 结论：`reconciliation.status` 保持 **unreconciled**，`--expect 122` 继续
  按设计拒绝；Owner 需补 P0.0/P0.1 或接受当前组合规则。

## 2. Sketch 切暴露的契约空洞（ADR-MAP-05）

1. **image profile eligibility 未定义**：ADR 只明确 text kind-eligible；
   fixture/公开规格没有授予 image profile 资格，当前参考模型默认拒绝并
   fail-closed。需要 Owner/架构明确规则，不能靠实现默认。
2. **“conflict” 不是独立 solve status**：ADR 定义 solved/underConstrained/
   overConstrained/failed；当前用 diagnostics/failedConstraintIds/
   redundantConstraintIds/conflictRank 表达冲突。契约需明确 conflict 是
   status 还是诊断。
3. **under-constrained SketchOutput 可消费性未写死**：当前参考模型允许
   `ok:false` 但 `validity.valid:true` 的 under-constrained 输出作为下游
   envelope，并拒绝 tampered/unsolved 输出；ADR 未明确下游是否可消费。
4. **Tolerance 按 dimension subfamily 的适用性未枚举**：fixture 要求
   arc length 拒绝不适用 Tolerance；ADR-MAP-04/05 应补适用性表，而不是
   实现层静默剥离。
5. **reference 分类措辞冲突**：ADR 禁止 `class:"reference"`，要求 externalRefs；
   当前用 class=normal/construction/annotation + 派生 classification="reference"
   + reference metadata。需要在契约层统一术语。

## 3. Params 切暴露的解释点（ADR-MAP-04）

- 同一 historyPosition 的行是否互相可见（用于表达 A↔B 循环）未定义；参考模型
  采用“同位置互相可见”，否则真正的同层循环不可表达。
- fit 条件字段采用严格解释：fit=仅 classes；fitWithTolerance=classes+数值；
  fitToleranceOnly=仅数值；非 userDefined 需 hole+shaft 两类。ADR 未逐项冻结
  该条件矩阵，需在 WP-06B 明确，不能由实现默认。

## 4. AIRR 登记的实现级冲突（Phase B 前必须收敛）

- ADR-MAP-03 要求 scoped TopologyRef；当前 `LubanTopologyId` 仅
  `{nodeId, entityId}`，`resolveFaceRef` 返回裸 topology ID。
- ADR-MAP-05 要求稳定 SketchVertexId、禁止 solve-time nearest-point 重绑；
  当前模型使用 local integer/`(id, part)` + nearest-point side 选择。
- ADR-MAP-05 要求 explicit SketchSolveResult 且设计 params 不写 solved
  coordinates；当前 `SketchSolveStateDto` 允许 `status="ok"` 且 `dof>0`，
  并把 solved coordinates 写入 `Sketch.params`。
- ADR-MAP-04/06 要求变量/查询变量为 history 行；当前变量是独立整表
  `updateVariables`。
- ADR-MAP-06 禁止前端传播；当前 `internal/sketch-use-candidates.ts` 在客户端
  枚举 face 候选，必须收敛为 seed + QuerySpec，候选仅显示/输入用途。
- ADR-MAP-05 SketchBindingRef 与 ADR-MAP-06 PersistentRef{kind:"sketchVertex"}
  重叠，需单一 canonical 转换规则。
- FeatureOp 尚缺 opId/baseRevision/idempotency；sketch insert/update 仍非
  可逆（X-05），drag/inference 提交不能宣称完整 undo。
- libslvs GPL-3.0-only 仍 blocked；NR-008/009/010 未裁决；conic 不在 SK 13
  function 集合，需显式 scope。
- ADR-MAP-03 与 ADR-G2-07 的 symmetric/multi-cross spline out-of-full 冲突；
  ADR-MAP-04 Any 与当前 VariableType/expression UI 接受 "any" 冲突。

## 5. 参考模型边界

- 所有 runner 是合成模型：无 iModel/BIS/briefcase、无内核、无真实 solver、
  无 translator、无 MS/GS 进程；interop 的格式/许可只按 ADR-MAP-11 标注；
  mate 的 3D solver 是确定性 DOF 预算参考，不是数值求解。
- PASS 不等于产品实现、Onshape 对拍、AT 验收或 Gate 关闭；真实栈证据必须
  来自产品实现 + 隔离真实栈 e2e。
