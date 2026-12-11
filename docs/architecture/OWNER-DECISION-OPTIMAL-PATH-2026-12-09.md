# Owner 决策：剩余任务采用最优方案（2026-12-09）

> 状态：**Owner 电子指令记录；方向性授权，不是 release、不是 Gate/Stage 变更、
> 不是 W0 accepted 证据，不代表产品已启用。**
> 指令来源：Owner 在交互会话中明确要求“剩余任务全部选择最优方案，不考虑方案
> 难度，不考虑人力资源，只要做到最好。继续使用子代理模式全力工作”。
> 解释：允许选择长期最优架构并投入实现，但**不得伪造证据/批准**；发布、
> 不可逆删除、真实用户数据迁移仍需 CCB/HITL/备份与回滚。

---

## 1. 最优方案选择

| 决策 | 选择 | 边界 |
|---|---|---|
| **K10 fitSpline** | **A：通用 N 点精确求值**为产品目标；第一实现切片 **A1**（三次、uniform knots、natural/clamped 端点、open only），A2（persisted/chord）保留为 Onshape 高保真后续；B Hermite 仅作为显式窄能力，不冒充通用 fitSpline；C（保持 gated）只在实现/证据未完成期间 | K10 在 conformance/CCB 前仍 gated；不得用 cubic/折线/chord 切向冒充 Normal |
| **K10 Normal** | clamped/natural 端点解析导数方程；共享端点用显式 coincidence/共享 vertex，不用坐标猜测 | 共享 vertex ID 依赖 Region/lineage 修复 |
| **C13 闭环 Region** | **A（条件）**：实现 `createEntity.vertexAttachments` + `mergeVertices`，服务端 lineage restamp，默认 off；实施 shared/private/测试/CCB 全链 | 未完成前生产保持 `sketch/output-unsupported-entity` fail-closed |
| **C13 产品注册** | **B（条件）**：先以 build-time `VITE_SKETCH_V2_EDITOR=enforce` 门注册；capability 在 C 条件满足前仍 gated；C（能力启用）作为目标，待 rho/Region/约束/证据/CCB 完成 | 不允许 default 用户路径误暴露未完成能力 |
| **C13 rho/退化** | **B + D2-a**：第三点击后 rho 确认/可编辑；非法 rho 保留已选三点并本地化报错；退化创建保持 fail-closed；post-create regenerate 分离实现 | 与 Onshape 静默拒绝的 UX 偏差作为显式诊断差异记录 |
| **one-undo** | 在 `SKETCH_V2_OUTPUT_UNDO_GROUP` + output enforce 的产品启用批次默认 on；当前保持 off | 必须早于 autosave push 的 undo 语义/文档 |
| **conic 约束/rho 尺寸/表达式** | 不全域 defer：按目标能力实现 entity 约束、rho 尺寸与表达式，但须 solver conformance/CCB；默认 off | 不把未实现能力标 full |
| **S1/S2/S3/S5/S7** | 按目标架构全量实现：持久身份/RegionRef/TopologyRef/Naming、history/ports/undo、solver worker、manifest/paramsVersion、UI 框架；默认 off + 证据 | 不得跳过 AIRR/ADR；C1/CCB 未满足项保持 gated |
| **C4 迁移** | 实现可映射迁移 + 不可映射 X-30 recreate-only；先 inventory/dry-run/report，后 HITL 迁移 | 真实用户数据迁移须备份/确认/回滚；不静默 |
| **C5 v1 删除** | 仅在 C2–C4 对等/迁移/回滚完成后执行；不提前删 v1 | 破坏性操作 HITL/备份 |
| **特征族 F-2..F-17** | 按 kernel/license 边界实现；可做契约/UI/默认 off，blocked-license/kernel 保持 fail-closed | ACIS/TrueForm/STEP/healing/libslvs 许可与 native 证据不得绕过 |

## 2. 执行规则

1. 所有新实现默认 off、capability gated，除非对应证据/CCB 已完成。
2. 每个切片必须：AIRR/ADR（已有则引用）、复用矩阵、跨仓影响、测试（单元 +
   契约 + 真栈）、回滚。
3. 子代理可并行，但不得伪造批准/证据/测试计数；共享契约变更必须单一权威、
   版本化、双端同发布。
4. 发布、真实数据迁移、不可逆删除、产品能力翻转仍需 Owner/CCB/HITL；
   本指令不替代。
5. 不改变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
   无 release；W0 accepted=0。

## 3. 签字

| 指令 | 范围 | 约束 | 签字人 | 日期 |
|---|---|---|---|---|
| 剩余任务选择最优方案并全速实现 | Phase 1 | 默认 off/证据/CCB/HITL 不变；不伪造 | Owner（交互会话，电子记录） | 2026-12-09 |
