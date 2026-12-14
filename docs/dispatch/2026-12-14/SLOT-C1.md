# 派工单 — C1：shared 契约根

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **C1** |
| 主 SP / 主仓 | SP1 / shared |
| 认领模式 | 契约/AIRR + 实现（需 Owner 决策；单写者） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：25**；registry 状态分布：disposition=1 / pending-decision=6 / listed=11 / listed-blocked=7
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **C-C1**（20）：C-001, C-002, C-003, C-003a, C-003b, C-003c, C-003d, C-003e, C-003f, C-003g, C-003h, C-004, C-005, C-006, C-007, C-008, C-009, C-010, C-011, C-012
- **C-C1a（契约）/ C-C2a（UI）**（1）：C-024
- **C-C1a**（1）：C-026
- **SCH-C1**（3）：SCH-001, SCH-002, SCH-005

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。
> 相关 AIRR：[R1-2](../../architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)、
> [R1-3](../../architecture/AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md)、
> [R1-4](../../architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md)（均 Proposed/未批准）。

## 3. 第一交付（认领后 10 个工作日）

1. Owner/ARB/CCB 裁决 D-R12-1..8、D-R13-1..8、D-R14-1..10；AIRR 状态更新。
2. R1-2 实现：HistoryRow/InputEdge/OutputPort/FeatureCommand/journal/undo；1.96.0 + freeze/bundle。
3. R1-3/R1-4 契约切片（1.97.0 / 同 train）；SCH-001/002/005 兼做。

## 4. 前置、门禁与依赖

- AIRR 批准前不写实现；P0-04。
- shared 单写；配对 backend/web；no V1/V2/V3。
- 每切片 freeze/bundle/naming 同批。

## 5. 验收与证据等级

- 目标证据：shared build/typecheck/unit + C；契约测试
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：packages/shared/src/{modeling,rpc}；不直接改 backend/web。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- Owner 决策
- R1-2 先行
- freeze/bundle

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
