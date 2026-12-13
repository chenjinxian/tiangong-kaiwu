# 架构评审登记册（2026-12-13）

> **状态：评审记录（只读架构评审；不替代 ARB/CCB/QA 签字）。**
> 本登记册为 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md) 与
> [FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13](FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md) 提供评审来源。
> 评审由独立只读子代理（general-purpose reviewer，非人类 ARB/CCB/QA）在 2026-12-13 执行；
> 评审基线：公开仓 `main` = `867104ad9e`，另有 2.0 WIP 工作树/分支 `eaa238355d` 作为输入（不合并）；
> 完整对话输出未入库（含大量逐行检索），本册登记范围、方法、关键结论与可复核入口；受控证据指针为本登记册 + 各评审的代码/文档检索命令。评审不是签字。

| ID | 域 | 范围 | 方法 | 关键结论 |
|---|---|---|---|---|
| **AR-2026-12-13-SK** | 草图/约束 | SketchDesign、solver-neutral、编辑/输出/区域/旧文档 | 只读代码+文档+Onshape Help 证据 | RegionRef 硬 pin 阻断参数传播；平面/face/imprint 缺失；designHash 覆盖过宽；v2 编辑无 solve/预览；区域 ID 生命周期未实现 |
| **AR-2026-12-13-FE** | 特征/求值 | Manifest、FeatureOp、ordered history、outputs、undo、AI | 只读代码+文档+ADR/证据 | Manifest 是影子目录；输入/输出/bodySet 非一等；多 row/output/command/evaluator/undo；wire 无 base/idempotency/planDigest；FeatureDialog 9k 行 |
| **AR-2026-12-13-TR** | 特征树/BIS/持久化 | typed tabs、HistoryRow、read model、版本/undo、会话 | 只读代码+文档+BIS 约束 | canonical history 非产品读；legacy tree 决定可写性；双 identity/topology/projection/undo；缺 capability/params locator/onMissingInput/cursor 权威；NamedVersion/expectedHead/冷重开未闭环 |
| **AR-2026-12-13-NAMING** | 命名/重构 | V1/V2 标识符、legacy 兼容面、生成物、e2e/脚本 | 全仓 ripgrep/统计+构建门检查 | shared 340 V2/248 V1 导出；web 138 V2 文件/654 V2 导出/~166 双代分支；184 V2 环境/配置名；2.0 WIP 与 1.94 生成物/文档漂移；需 canonical vs legacy 命名 + 2.0 paired 重构 |

## 复核入口

- 代码/文档检索与计数：以评审日期当前树（`git rev-parse HEAD` 记录于各评审报告）为准；本册不复制逐行输出。
- 关键证据文件：`docs/architecture/{TECHNICAL-ARCHITECTURE-2026-12-12,FEATURE-TREE-ARCHITECTURE-2026-12-12,MODULE-TECHNICAL-ROUTES-2026-12-12}.md`、`docs/architecture/ADR-FT-0*.md`、`docs/architecture/ADR-MAP-*.md`、`docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md`、`luban-cad/packages/shared/src/{modeling,rpc}`、`luban-cad/apps/web/src/modules/part-studio`。
- 复跑命令：`rg`/`git grep` 计数、`node scripts/check-{contract-freeze,v1-freeze,contract-bundle,modeling-freeze,rpc-validator-freeze}.mjs`、shared/web build/typecheck/test；真栈 E2/E3 未在本评审执行。

## 边界

- 评审未修改产品代码、未执行真栈、未签收 QA、未发布；结论是架构建议，不是功能完成或接口冻结。
- 私有 backend 仅按公开文档/接口名引用；评审不含私有源码、绝对路径、密钥或 native 构建证据。
- 完整评审输出如后续需要归档，应放在受控/私有证据区，不写入公开仓。
