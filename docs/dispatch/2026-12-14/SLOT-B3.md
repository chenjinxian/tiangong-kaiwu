# 派工单 — B3：草图 / 高级特征 / 配置

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **B3** |
| 主 SP / 主仓 | SP3 / luban-backend（私有仓） |
| 认领模式 | 实现（需 C1 R1-3 + N4/B1） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：19**；registry 状态分布：listed=13 / pending-decision=5 / listed-blocked=1
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **B-C5**（11）：B-002, B-122, B-123, B-124, B-125, B-140, B-141, B-142, B-143, B-144, B-142a
- **B-C10**（1）：B-020
- **B-C4**（7）：B-126, B-127, B-128, B-129, B-130, B-131, B-132

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。
> 相关 AIRR：[R1-3 Sketch Semantics](../../architecture/AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md)（Proposed/未批准）。

## 3. 第一交付（认领后 10 个工作日）

1. R1-3 配对 backend：RegionRef live/pinned、语义 designHash、SketchSolveInput/View、preview/undo。
2. B-140..144、B-142a、B-002：草图 IR/2D/约束/尺寸/外部引用/变量/区域端口。
3. B-126..132、B-020 配置/在上下文兼做与 B-C4/B-C10 对齐。

## 4. 前置、门禁与依赖

- C1 R1-3 决策；B1 command/undo 底座。
- N4 solver-neutral；D-A13 欠约束草图消费决策。
- 旧文档 X-41 只读；不得迁移。

## 5. 验收与证据等级

- 目标证据：DB+E2；真栈草图编辑→下游重算
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：私有 backend；公开仓类别级。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- D-A13
- face ref 来源
- solver 未接

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
