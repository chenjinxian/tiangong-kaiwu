# 派工单 — H1：Hub / 文档 / 版本 / 安全基线

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **H1** |
| 主 SP / 主仓 | SP5 / imodelhub-services（仓外） |
| 认领模式 | 实现（需 ADR/schema；checkpoint 必须真实） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：17**；registry 状态分布：listed=12 / pending-decision=2 / listed-blocked=2 / deferred=1
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **H-C1**（6）：H-001, H-002, H-003, H-004, H-005, H-006
- **DM-C1**（6）：DM-002, DM-003, DM-005, DM-006, DM-007, DM-008
- **SEC-C1**（5）：SEC-001, SEC-002, SEC-003, SEC-005, SEC-010

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. H-001..006 Hub API/checkpoint/storage/webhook/ACL/typed tabs。
2. DM-002/003/005..008 文档/版本/checkpoint 兼做；SEC-001/002/003/005/010 安全基线。
3. 1.92 回滚对不存在；checkpoint/NamedVersion 必须真实生成并可回读，不得 metadata-only。

## 4. 前置、门禁与依赖

- X-003 Hub API 冻结；schema/迁移 ADR。
- 1.92 回滚对不存在，回滚基线 1.85。
- 不得伪造 checkpoint/备份。

## 5. 验收与证据等级

- 目标证据：DB/TS；恢复演练
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：Hub 私有仓 + docs；公开仓类别级。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- checkpoint 真实化
- 1.92 缺失
- SEC 基线

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
