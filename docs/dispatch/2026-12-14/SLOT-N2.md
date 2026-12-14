# 派工单 — N2：基础实体 / 布尔 / 扫掠

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **N2** |
| 主 SP / 主仓 | SP2 / imodel-native（仓外） |
| 认领模式 | 实现（需 N-C1 + Legal；按 API 家族串行） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：13**；registry 状态分布：listed=9 / listed-blocked=3 / pending-decision=1
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **N-C2**（11）：N-101, N-102, N-103, N-104, N-105, N-106, N-107, N-108, N-109, N-126, N-132
- **TF-C1**（2）：TF-003, TF-005

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. N-101..109 primitive/boolean/intersection/euler/extrude/revolve/sweep/skin/cover/split/surface 的 conformance 矩阵。
2. TF-003/005 支撑输入；不实现第二内核。
3. ctest/E2、失败零写与 blocked-license fail-closed 计划。

## 4. 前置、门禁与依赖

- N-C1/N1 前置；X-002 op schema。
- 许可未批准能力必须 fail-closed。
- 每个 API 家族有独立 conformance 与回滚。

## 5. 验收与证据等级

- 目标证据：ctest + E1/E2；类别级交付证据
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：imodel-native（仓外）；公开仓不出现私有实现。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- X-005
- op schema 冻结
- N-C1 交付

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
