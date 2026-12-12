# S4/S5 剩余门禁状态矩阵（2026-12-12）

> **状态：计划/门禁证据；记录 E2 RPC + E3 create/extrude source-mode 通过（mirror 正例 2/2；全量/负例/artifact-mode/QA 未完成），不是 E2/E3 完成或签收、不是能力 `supported/full`、不是发布。**
> Owner 2026-12-12 授权启动 S4a 并要求推进剩余门禁；本文件记录当前可完成项、
> 外部阻塞与真栈尝试结果。未执行项一律写“未执行”，不写 PASS。

## 1. 切片状态

| 切片 | 状态 | 已完成/可执行部分 | 阻塞与证据 |
|---|---|---|---|
| **S4a** | **DONE（E1）** | 通用计划层 + Offset/Slot/Fillet/Chamfer/v2 剪贴板/树粘贴规划器 + 单测；工具全部保持禁用 | `AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md`；`S4A-WEB-PLANNERS-STATIC-2026-12-12.md`；真栈未执行 |
| **S4b** | **BLOCKED** | v1-equivalent 子集技术上可表达（Midline line+point+midpoint；Transform translate/updateEntity） | SK-C02（Midline，`ADR-P1A-SKETCH-CURVE-BREADTH`）与 SK-E09（Transform，`ADR-P1A-SKETCH-RELATIONS`）live 证据 `not-collected`；在无 live 证据且无 Owner evidence-caveat 时实现 1:1 会违反 P0-03/P0-04；开工还需 S4b 切片 AIRR + Owner 实现授权 |
| **S4c** | **BLOCKED** | 可行性矩阵已完成：`updateEntity.entityClass`、实体白名单、offset/slotWidth 候选形态均需 shared additive | 需逐片 AIRR + CCB + 版本 bump/冻结；SK-C08/C09/C17（ellipse/ellipticalArc/bezier）、SK-C21（slot）、SK-E04（chain offset）live 证据 `not-collected`；slotWidth 承载形态（relation width vs dimension 子族）待 SK-C21 + CCB/ARB（ADR-P1A-SKETCH-RELATIONS M-05/ARB-5）；私有 backend 配对 dispatcher/输出/solver；公开仓代理不得直接改私有仓 |
| **S4d** | **BLOCKED** | externalRef 写 op / external binding / Use / Pierce 的契约与后端改动点已列清 | 需 ADR（新 op kind）+ CCB + 配对 backend；INTERSECTED face×plane 还缺 native wrapper/ADR/ctest；真栈 E2/E3 必需 |
| **S4e** | **BLOCKED（切片）** | 许可/格式矩阵已完成；DXF ASCII 导入为仓内 MIT parser，可拆分评估 | 文本/字体 Legal 未签（字体许可登记缺位）；DWG 导出需 ODA/RealDWG 许可（ADR-G0-07 §1.2）；DXF 导出许可/范围未裁决（ADR-MAP-11 目标、导出未实现；工程图 DXF/DWG 归 DrawingService）；图像为工程/产品未决。仅门禁/合同测试可做，不接假入口 |
| **S4f** | **BLOCKED（E2 RPC + E3 create/extrude 通过；release/QA 未完成）** | 私有 backend 源码已含 AIRR-FT08-S3 §8 的 11 个 v2 gate、`SKETCH_V2_MIGRATION_RPC`、`SKETCH_V2_OUTPUT_UNDO_GROUP`、`SKETCH_V2_RELATIONS`；source-mode 1.92 + solver worker 可启动；**2026-12-12 E2 v2 RPC 真栈通过（主运行+独立复跑各 2/2）**，见 `S4F-TRUE-STACK-E2-RPC-2026-12-12.md` | 无 1.92+/2.0 发布产物；fixture 已可生成但未纳入发布；隔离栈为代理式；**E3 create/extrude 通过**（主运行+独立复跑 2/2；native 39-op 本地对齐；覆盖 output/extrude/undo/redo/冷重开/欠约束 fail-closed）；**mirror UI 正例 PASS（串行/清 session，2/2；全量/负例未重跑）**；release artifact/人类 QA 未完成；D-A13 欠约束可消费策略 ADR/CCB；`SKETCH_V2_OUTPUT_MODE=enforce` 与 `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 同批决策；另：solver conflict/redundant 零写、outputState、relations profile、output stale-reason 矩阵未覆盖（见 AIRR §2/S4F-11） |
| **S5** | **BLOCKED** | 11 项前置矩阵已审计；e2e V1 seed 迁移为可独立推进项 | 0/11 完全满足；私有 2.0.0/窗口产物、V1 handler 删除、release/manifest/provenance、回滚基线均缺；不得 shared-only 删除 |

## 2. 真栈环境与 E2 RPC 证据（2026-12-12）

| 项 | 结果 |
|---|---|
| Docker daemon | 启动成功，ServerVersion `29.8.1` |
| 现有 stack | `tiangong-kaiwu-release` 运行中（Hub :5400、nginx :5301、Postgres/Azurite/Redis/WA） |
| 本地 Hub fresh-DB 镜像 | 已构建 `imodelhub-public:local-freshdb`（revision `fbd355e2…`，含 ordered bootstrap）；**未部署/未做 fresh-DB 证明** |
| modeling-server | 以私有源码 1.92.0 启动成功：`/health` 200，solver worker `ready`（pool=2），`/rpc/metadata` 含 `LubanFeatureRpcInterface-1.92.0` |
| v2 gates | 临时在本地 `.env` 追加 AIRR-FT08-S3 §8 的 11 gates + `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + `SKETCH_V2_MIGRATION_RPC=off`；启动验证后已停止 MS 并恢复 `.env` 备份 |
| 真栈 e2e | **部分执行**：用私有测试脚本生成 1.0.5 v2 fixture（未提交），经 291xx 代理+source-mode MS/native 39-op 运行：E2 v2 RPC **2/2 PASS**（主运行+独立复跑）；E3 create/extrude **2/2 PASS**（主运行+独立复跑）；mirror 正例 **2/2 PASS**（串行/清 session；全量/负例未重跑）。均为 source-mode、非 artifact-mode、非人类 QA；未做 `verify-stack` Release |
| 结论 | E2 v2 RPC + E3 create/extrude 证据成立（source-mode）；mirror 正例 2/2（全量/负例未重跑）；S4f/S5 仍 BLOCKED |

## 3. 需要外部决策/资源的下一步

1. **S4b**：采集 SK-C02/SK-E09 live 证据，或由 Owner 明确接受“v1-equivalent、非 1:1”的证据豁免。
2. **S4c/S4d**：Owner/CCB 批准对应 AIRR/ADR 与版本 train；私有 backend owner 按 X 项完成配对 dispatcher/output/solver；随后 E2/E3。
3. **S4e**：Legal 完成字体/文本与 DWG/导出审查；ARB 签署 DXF 范围；无授权前 fail-closed。
4. **S4f**：E2 RPC + E3 create/extrude 已通过（source-mode + 本地 native 39-op，非发布产物）；仍需发布 1.92+/2.0 paired artifact、完成 mirror 全量/负例复跑、决定 D-A13 与 output/undo 同批策略与 relations profile、覆盖 solver conflict/outputState/output stale 矩阵、独立 QA（人类）签收。
5. **S5**：登记 CCB breaking 条目 + ADR/ARB，逐项关闭 ADR-S5 §4 的 11 个前置（尤其 2.0.0/窗口产物、V1 handler 删除、release manifest/provenance、digest-pinned 1.92 回滚对），再由 release owner 执行。

## 4. 不宣称

- 不宣称 S4/S5 完成、任何能力 `supported/full`、E2/E3 全量/artifact-mode 通过、接口冻结或发布。
- 不宣称 Docker/MS 启动等于真栈证据；fixture/QA/Release 门仍未满足。
- 不包含私有源码、native 证据、密钥或客户数据。
