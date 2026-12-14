# 派工单 — B2：实体核心特征（extrude/revolve/sweep/loft/boolean/…）

> **状态：待认领（草案）。** 本卡是派工/认领单，不是 Owner 开工授权、不是 AIRR/ADR 批准、不是证据、不是发布。
> 认领前必须由 Owner/模块 owner 确认；实现开工仍受 AIRR/ADR、接口冻结与 Gate 约束。

## 1. 认领信息（由 Owner/模块 owner 填写）

| 字段 | 内容 |
|---|---|
| 槽位 | **B2** |
| 主 SP / 主仓 | SP3 / luban-backend（私有仓） |
| 认领模式 | 实现（需 C1 R1-4 + B1；逐特征放行） |
| 认领人 | __________ |
| Owner/模块 owner 确认 | __________ |
| 计划起止 | __________ |
| 当前状态 | 待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成 |
| 关联任务字典 | [phase1-task-registry.json](../../superpowers/specs/phase1-task-registry.json) |

## 2. 范围与任务

- **本槽任务总数：26**；registry 状态分布：listed=23 / listed-blocked=3
- 任务明细（按包；标题/依赖/验收/证据等级回查 registry）：

- **B-C2**（13）：B-101, B-102, B-103, B-104, B-105, B-106, B-107, B-108, B-109, B-110, B-145, B-146, B-147
- **B-C3**（13）：B-111, B-112, B-113, B-114, B-115, B-116, B-117, B-118, B-119, B-120, B-121, B-148, B-149

> 任务 ID 是认领边界，不表示全部可立即并行；包内任务串行，前置包未完成不得越级。
> 相关 AIRR：[R1-4 FeatureDefinition](../../architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md)（Proposed/未批准）。

## 3. 第一交付（认领后 10 个工作日）

1. R1-4 definitions 消费 + B-101S extrude 首切片（B-101..149 首项）。
2. B-102..149 特征家族逐项：extrude/revolve/sweep/loft/boolean/split/hole/pattern/mirror/transform/enclose/plane/helix 等。
3. N-105E 证据、bodySet/多输出就绪；不得伪造 full。

## 4. 前置、门禁与依赖

- C1 R1-4 决策；B1/C1 前置。
- N-C2..N-C4 native op；许可/交付。
- 每特征有 DB+TS 证据；没有证据不得 supported/full。

## 5. 验收与证据等级

- 目标证据：StandaloneDb + 真栈 E2/E3；逐特征 evidenceId
- 未执行必须写“未执行”；不得用局部 smoke 宣称全绿，不得伪造计数/签名/digest。
- 证据由 Q1 或独立 runner 复核；实现者不得自证。

## 6. 写入边界与禁止事项

- 边界：私有 backend；公开仓只写类别级。
- 一个文件同一时刻只有一个写者；跨仓改动转 X 接口项，不得直接改对方仓。
- 禁止新增 V1/V2/V3 代际命名、shim、双读/双写、第二套模型/渲染/命令/undo/读模型。
- 不得绕过 AIRR/ADR 开工；不得先做功能后补架构；不得把 Proposed 写成 approved/supported/full。

## 7. 风险与阻断

- bodySet/native 时序
- R1-4 生成链
- 许可

## 8. 交接与回滚

- 交接包：taskId、改动摘要、涉及接口/版本、证据等级/路径/执行者、未执行项、回滚方式、未闭合风险。
- 回滚：分支 revert / 配对分支成对回滚 / 开关回退；涉及契约/生成物的 freeze/bundle 同批回滚。
- 不得把工作树/预览候选当工业冻结或生产发布；1.92 回滚对当前不存在。
