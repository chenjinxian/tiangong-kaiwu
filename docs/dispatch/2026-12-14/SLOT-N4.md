# 派工单 — N4：求解器接口 / 适配器 / 语料

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **N4** |
| 主 SP / 主仓 | SP2 / imodel-native（仓外） |
| 认领模式 | 实现/研究（SolverCore 未立项；SOL 仅规划） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：21**；registry 状态分布：listed=8 / pending-decision=4 / listed-blocked=9
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **N-C6**（6）：NS-001, NS-002, NS-003, NS-004, NS-005, NS-006
- **N-C7**（6）：NS-007, NS-008, NS-009, NS-010, NS-011, NS-012
- **SOL-C1**（8）：SOL-001, SOL-002, SOL-003, SOL-004, SOL-005, SOL-006, SOL-007, SOL-008
- **PERF-C1**（1）：PF-003

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. NS-001..006 solver-neutral adapter 契约与 NS-007..012 语料/benchmark。
2. SOL-001..008 自研求解器路线/替换判据（未立项，不实现产品求解器）。
3. PF-003 性能基线计划。

## 4. 前置、门禁与依赖

- X-006 ADR；不得暴露 GPL/libslvs 到非纯 SaaS。
- solver-neutral 契约，不得泄漏过渡后端。
- 无生产 solver 时不宣称 solve 可用。

## 5. 验收与证据等级

- 目标证据：契约/单测 + 语料 benchmark；E1/E2
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：imodel-native + 私有求解器仓；公开仓只写接口/类别级。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- SolverCore 未立项
- libslvs 许可姿态
- B1/B3 消费

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
