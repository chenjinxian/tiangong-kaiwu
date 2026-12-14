# 派工单 — N1：native 基础 / 交付 / 私有内核预研

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **N1** |
| 主 SP / 主仓 | SP2 / imodel-native（仓外） |
| 认领模式 | 实现（需 Owner 授权 + N-C1 前置；先契约/基线） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：27**；registry 状态分布：disposition=3 / listed=16 / pending-decision=2 / listed-blocked=6
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **N-C1**（11）：N-001, N-002, N-003, N-010, N-011, N-012, N-013, N-014, N-015, N-016, N-017
- **N-C5**（6）：N-201, N-202, N-203, N-204, N-301, N-302
- **IO-C1**（4）：IO-003, IO-004, IO-005, IO-006
- **SCH-C1**（1）：SCH-004
- **TF-C1**（4）：TF-001, TF-002, TF-004, TF-006
- **PERF-C1**（1）：PF-002

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. N-001..003 许可/模块处置与构建基线；N-010..017 SolidKernel v2/op 协议/身份/SAB/facet/线程/握手。
2. N-201..204、N-301..302 oracle/conformance/CI/内核交付基线。
3. TF-001/002/004/006 第二内核 ADR/预研输入（不实现第二后端）。

## 4. 前置、门禁与依赖

- X-005 Legal/许可书面结论；未授权 ACIS 能力 fail-closed。
- N-C1 先于 N-C5/TF；native 交付需 provenance 与 ctest。
- 不得在公开仓写私有源码/路径/native 构建证据。

## 5. 验收与证据等级

- 目标证据：ctest + E1/E2 conformance；交付 provenance
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：imodel-native 与私有内核仓（仓外）；公开仓只写类别级规划。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- X-005 未闭合
- native 交付/Legal
- TF 未立项

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
