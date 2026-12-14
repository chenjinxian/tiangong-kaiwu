# 派工单 — B1：evaluator / 树 / 编辑后端

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **B1** |
| 主 SP / 主仓 | SP3 / luban-backend（私有仓） |
| 认领模式 | 实现（需 C1 R1-2 AIRR 批准 + 私有配对） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：16**；registry 状态分布：listed=14 / pending-decision=2
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **B-C1**（3）：B-001, B-010, B-016
- **B-C1（B-C1a 重叠）**（5）：B-011, B-012, B-013, B-014, B-015
- **B-C1a**（1）：B-017
- **B-C8**（1）：B-018
- **DM-C1**（2）：DM-004, DM-009
- **IO-C1**（2）：IO-001, IO-007
- **SCH-C1**（2）：SCH-003, SCH-006

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。
> 相关 AIRR：[R1-2 History/Command/Read](../../architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)（Proposed/未批准）。

## 3. 第一交付（认领后 10 个工作日）

1. R1-2 配对 backend：一个 command/planner/evaluator/publisher、journal/undo/cursor 持久化。
2. B-001/B-010..016 evaluator/FeatureOp v2/tree edit；B-017/018。
3. DM-004/009、IO-001/007、SCH-003/006 的兼做项与主 owner 对齐。

## 4. 前置、门禁与依赖

- C1 R1-2 AIRR 决策批准；shared 先行。
- 私有配对 build/contract；DB+E2 零写/undo。
- 不得保留 legacy 写接受/service undo/preview mirror。

## 5. 验收与证据等级

- 目标证据：私有 build + StandaloneDb/E2 + 配对 test（类别级）
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：私有 backend；公开仓只写类别级接口。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- R1-2 AIRR 未批准
- 私有配对
- evaluator 双轨

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
