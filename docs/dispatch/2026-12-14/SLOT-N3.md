# 派工单 — N3：域操作（fillet/chamfer/shell/offset/direct/warp/repair/…）

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **N3** |
| 主 SP / 主仓 | SP2 / imodel-native（仓外） |
| 认领模式 | 实现（需 N1/N2；域 op 最密集） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：25**；registry 状态分布：listed=9 / pending-decision=9 / listed-blocked=7
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **N-C3**（19）：N-110, N-111, N-112, N-113, N-114, N-115, N-116, N-117, N-118, N-119, N-120, N-121, N-122, N-123, N-127, N-128, N-129, N-134, N-136
- **N-C4**（6）：N-124, N-125, N-130, N-131, N-133, N-135

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。

## 3. 第一交付（认领后 10 个工作日）

1. N-110..123 域 op 逐行 conformance：fillet/chamfer/shell/offset/thicken/direct/warp/defeature/repair/heal/stitch/HLC/draft/rib/hole/imprint/thread。
2. N-124..136 query/facet/mass/curve/sheet/Polyhedra 的 API 与证据。
3. 失败零写、SEH/许可 fail-closed、native provenance。

## 4. 前置、门禁与依赖

- N-C1..N-C2 前置；X-002。
- 未授权 ACIS/格式能力 fail-closed。
- 每 op 有 ctest + 下游回归。

## 5. 验收与证据等级

- 目标证据：ctest + E2；逐 op 证据
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：imodel-native（仓外）；不把 native 细节写入公开仓。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- 域 op 密集、交付周期
- 许可边界
- Polyhedra/query 接口

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
