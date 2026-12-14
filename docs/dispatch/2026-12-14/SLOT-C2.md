# 派工单 — C2：Web 壳 / 树 UI / 编辑 UI

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **C2** |
| 主 SP / 主仓 | SP6 / apps/web + editor/viewer |
| 认领模式 | 实现（blocked until R2/R3；先调研/UI 规划） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：15**；registry 状态分布：listed=12 / listed-blocked=3
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **C-C2**（5）：C-020, C-021, C-022, C-023, C-025
- **C-C1a（契约）/ C-C2a（UI）**（1）：C-024
- **C-C2a**（1）：C-027
- **C-C6**（1）：C-028
- **DM-C1**（2）：DM-001, DM-010
- **QN-C1**（5）：QN-001, QN-002, QN-003, QN-005, QN-007

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. R3 单读模型/CommandService：产品树切 canonical，去 getFeatureTree 双分支（R2 后）。
2. C-020..025 壳/typed tabs/RPC/Editor/Viewer/生成表单；C-024 UI、C-027/C-028。
3. DM-001/010、QN-001/002/003/005/007 兼做与 owner 对齐。

## 4. 前置、门禁与依赖

- C1/B1 + R2 backend；不得先合 web 到未发布契约。
- 一个树/undo；不得第二读模型。
- E3 真栈；证据独立。

## 5. 验收与证据等级

- 目标证据：U + E3；web build/typecheck
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：apps/web、packages/viewer/editor 指定文件；不写 backend。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- R2 未完成
- C-024 双展示
- 产品树切换

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
