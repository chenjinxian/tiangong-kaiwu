# S4/S5 剩余门禁状态矩阵（2026-12-12）

> **状态：计划/门禁证据；记录 E2 RPC + E3 create/extrude source-mode 通过（mirror 正例 2/2），以及 E2/E3/mirror 正例+负例在 candidate artifact-layout (local, non-release) 的复跑通过；release artifact-mode/QA 未完成，不是 E2/E3 完成或签收、不是能力 `supported/full`、不是发布。**
> Owner 2026-12-12 授权启动 S4a 并要求推进剩余门禁；本文件记录当前可完成项、
> 外部阻塞与真栈尝试结果。未执行项一律写“未执行”，不写 PASS。

## 1. 切片状态

| 切片 | 状态 | 已完成/可执行部分 | 阻塞与证据 |
|---|---|---|---|
| **S4a** | **DONE（E1）** | 通用计划层 + Offset/Slot/Fillet/Chamfer/v2 剪贴板/树粘贴规划器 + 单测；工具全部保持禁用 | `AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md`；`S4A-WEB-PLANNERS-STATIC-2026-12-12.md`；真栈未执行 |
| **S4b** | **BLOCKED** | v1-equivalent 子集技术上可表达（Midline line+point+midpoint；Transform translate/updateEntity）；切片 AIRR 草案已建：`../architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md`（Proposed） | SK-C02（Midline，`ADR-P1A-SKETCH-CURVE-BREADTH`）与 SK-E09（Transform，`ADR-P1A-SKETCH-RELATIONS`）live 证据 `not-collected`；在无 live 证据且无 Owner evidence-caveat 时实现 1:1 会违反 P0-03/P0-04；AIRR 已列出 Owner 决策表；开工还需 Owner 明确授权（live capture 或 v1-equivalent caveat） |
| **S4c** | **BLOCKED** | 可行性矩阵与决策包已建：`../architecture/S4C-DECISION-PACKET-2026-12-13.md`（Proposed）；`updateEntity.entityClass`、实体白名单、offset/slotWidth 候选形态均需 shared additive | 需逐片 AIRR + CCB + 版本 bump/冻结；SK-C08/C09/C17（ellipse/ellipticalArc/bezier）、SK-C21（slot）、SK-E04（chain offset）live 证据 `not-collected`；slotWidth 承载形态（relation width vs dimension 子族）待 SK-C21 + CCB/ARB（ADR-P1A-SKETCH-RELATIONS M-05/ARB-5）；私有 backend 配对 dispatcher/输出/solver；公开仓代理不得直接改私有仓 |
| **S4d** | **BLOCKED** | externalRef 写 op / external binding / Use / Pierce 的契约与后端改动点已列清；Proposed ADR 已建：`../architecture/ADR-S4D-EXTERNAL-REFS-2026-12-13.md` | 需 ADR（新 op kind）+ CCB + 配对 backend；INTERSECTED face×plane 还缺 native wrapper/ADR/ctest；真栈 E2/E3 必需；S4d 依赖 S4c 契约底座（Use-first/Pierce-later/Intersection-separate） |
| **S4e** | **BLOCKED（切片）** | 许可/格式矩阵已完成；DXF ASCII 导入为仓内 MIT parser，可拆分评估 | 文本/字体 Legal 未签（字体许可登记缺位）；DWG 导出需 ODA/RealDWG 许可（ADR-G0-07 §1.2）；DXF 导出许可/范围未裁决（ADR-MAP-11 目标、导出未实现；工程图 DXF/DWG 归 DrawingService）；图像为工程/产品未决。仅门禁/合同测试可做，不接假入口 |
| **S4f** | **BLOCKED（source-mode E2/E3 通过；candidate artifact-layout 复跑通过；release/QA 未完成）** | 私有 backend 源码已含 AIRR-FT08-S3 §8 的 11 个 v2 gate、`SKETCH_V2_MIGRATION_RPC`、`SKETCH_V2_OUTPUT_UNDO_GROUP`、`SKETCH_V2_RELATIONS`；source-mode 1.92 + solver worker 可启动；**2026-12-12 E2 v2 RPC 真栈通过（主运行+独立复跑各 2 passed）**，见 `S4F-TRUE-STACK-E2-RPC-2026-12-12.md` | 无 1.92+/2.0 发布产物；fixture 已可生成但未纳入发布；隔离栈为代理式；**E3 create/extrude 通过**（主运行+独立复跑 2 passed；native 39-op 本地对齐；覆盖 output/extrude/undo/redo/冷重开/欠约束 fail-closed）；**mirror UI 正例 PASS（串行/清 session，2 passed；source-mode 全量未跑）**；**candidate artifact-layout (local, non-release) 复跑：E2 2 passed（17.8s；扩展 solver-conflict E2 2 passed/18.6s）、E3 2 passed（33.8s）、mirror 正例 2 passed（1.5m）、mirror 全量正例+负例 3 expected（2.7m）；非 fetched release、无覆盖 overlay 的 tag/manifest/provenance**；**solver 冲突/过约束真栈零写负例已通过（公共码通用 `sketch/edit-batch-invalid`，内部稳定码仅在 error；无结构化 code；冗余未覆盖）**；release artifact/人类 QA 未完成；D-A13 欠约束可消费策略 ADR/CCB；`SKETCH_V2_OUTPUT_MODE=enforce` 与 `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 同批决策；另：outputState、relations profile、output stale-reason 矩阵未覆盖（见 AIRR §2/S4F-11） |
| **S5** | **BLOCKED** | 11 项前置 ledger 已建（`../evidence/S5-PREREQ-LEDGER-2026-12-13.md`：0 MET/3 PARTIAL/6 NOT MET/1 DRAFT/1 DRAFT-IN-PROGRESS）；e2e V1 seed 盘点/迁移设计已建（`../evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`）；部署/回滚 runbook 与 CCB breaking 草稿已建（`../architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md`） | 私有 2.0.0/窗口产物、V1 handler 删除、release/manifest/provenance、回滚基线均缺；不得 shared-only 删除；e2e 迁移/退役需 test-owner 登记与 v2 栈；所有草稿均非批准 |

## 2. 真栈环境与 E2 RPC 证据（2026-12-12）

| 项 | 结果 |
|---|---|
| Docker daemon | 启动成功，ServerVersion `29.8.1` |
| 现有 stack | `tiangong-kaiwu-release` 运行中（Hub :5400、nginx :5301、Postgres/Azurite/Redis/WA） |
| 本地 Hub fresh-DB 镜像 | 已构建 `imodelhub-public:local-freshdb`（revision `fbd355e2…`，含 ordered bootstrap）；**未部署/未做 fresh-DB 证明** |
| modeling-server | 以私有源码 1.92.0 启动成功：`/health` 200，solver worker `ready`（pool=2），`/rpc/metadata` 含 `LubanFeatureRpcInterface-1.92.0` |
| candidate artifact-layout MS | 本地（非发布）：gitignored `dist-backend/` 内组装私有 `modeling-server` dist（含 X-42）+ 公开 `@luban-cad/shared` 1.92.0 dist + 本地 39-op native addon overlay + source-built itwin core/editor 物理副本（非 reparse point）；现有本地 `dist-backend` 的 1.86.0 是 2026-12-02 本地 dirty 重建（非 fetched release；更早 fetched backup 为 1.85.0），其 `@itwin` 副本缺 1.92 导入 API；`/health` 200、solver worker `ready`（pool=2）、`/rpc/metadata` 含 1.92.0；无覆盖 candidate overlay 的 release tag/manifest/provenance/SBOM/签名/digest-pinned 配对 |
| v2 gates | 临时在本地 `.env` 追加 AIRR-FT08-S3 §8 的 11 gates + `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + `SKETCH_V2_MIGRATION_RPC=off`；启动验证后已停止 MS 并恢复 `.env` 备份 |
| 真栈 e2e | **部分执行**：用私有测试脚本生成 1.0.5 v2 fixture（未提交），经 291xx 代理+source-mode MS/native 39-op 运行：E2 v2 RPC **2/2 PASS**（主运行+独立复跑）；E3 create/extrude **2/2 PASS**（主运行+独立复跑）；mirror 正例 **2/2 PASS**（串行/清 session；source-mode 全量未跑）。均为 source-mode、非 artifact-mode、非人类 QA；未做 `verify-stack` Release |
| 真栈 e2e（candidate artifact-layout） | **E2 2 passed（1 auth setup + 1 E2 spec，17.8s；扩展负例提交后 deep-equal 复跑 2 passed/20.2s）**：首次尝试总时长约 187s（failed test 3.0m），其中 cold briefcase 下载约 174s 后 editor open 超时；不是 Hub/Azurite 错误/429；**E3 create/extrude 2 passed（33.8s）**：output ready `eligible=true regions=1 rev=4`，volume `1570.7806494896756`（relerr 9.98e-6），undo/redo/欠约束 fail-closed/冷重开，39-op native 路径实际执行（日志无逐行 handshake）；**mirror 正例 2 passed**（1.5m）；**mirror 全量串行 positive+negative 重跑 PASS：3 expected（auth+正例+负例）/0 failed/0 flaky，2.7m**：relation rev=9、2×100 mm²、volume 999.9999999999998、undo #1/#2、seed-only 500 mm³ 零写、redo、冷重开；负例 `sketch/relation-invalid` toast、zero applySketchEdit、500 mm³ unchanged；首次全量尝试因 Hub 4×429/共享身份失败，冷却后 0 429 通过；非 release artifact、非人类 QA |
| solver 冲突/过约束零写（candidate artifact-layout） | **E2 扩展负例通过**：新点 fix + 线起点 fix + coincident 不可满足 → over-constrained 拒收；公共码 `sketch/edit-batch-invalid`，`error` 暴露 `sketch/solve-overconstraint` 与 zero write；提交后 deep-equal 复跑（2 passed/20.2s）中设计头与五组 ECSql 逐字不变。**残差**：无一等公共 stable code/结构化 diagnostics；冗余未覆盖 |
| 结论 | E2 v2 RPC + E3 create/extrude + solver 冲突零写 + mirror 全量正例+负例证据在 source-mode / candidate artifact-layout (local, non-release) 成立；release artifact-mode/manifest/provenance/人类 QA 仍 BLOCKED；S4f/S5 仍 BLOCKED |

## 3. 需要外部决策/资源的下一步

1. **S4b**：Owner 先就 `AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md` 的决策表选择 live capture 或“v1-equivalent、非 1:1”证据豁免并授权实现；工具保持禁用到 paired gates + E2。
2. **S4c/S4d**：Owner/CCB 先对 `S4C-DECISION-PACKET-2026-12-13.md` 与 `ADR-S4D-EXTERNAL-REFS-2026-12-13.md` 的决策项签字；之后私有 backend owner 按 X 项完成配对 dispatcher/output/solver；随后 E2/E3。
3. **S4e**：Legal 完成字体/文本与 DWG/导出审查；ARB 签署 DXF 范围；无授权前 fail-closed。
4. **S4f**：E2 RPC + E3 create/extrude + solver 冲突零写负例 + mirror 全量正例/负例已在 source-mode / candidate artifact-layout (local, non-release) 通过（本地 native 39-op，非发布产物）；仍需发布 1.92+/2.0 paired artifact、决定 D-A13 与 output/undo 同批策略与 relations profile、覆盖 outputState/output stale 矩阵与冗余约束、独立 QA（人类）签收。关键发现：现有本地 `dist-backend` 的 1.86.0（本地 dirty 重建，非 fetched release）无法承载 X-42/1.92 私有 dist（其 `@itwin` 副本早于被导入 API），release candidate 需匹配的公开产物构建（含 39-op native）+ manifest/provenance；E2/E3 harness 预算需计入约 187s 首次总时长（cold briefcase 下载约 174s）或预热缓存。
5. **S5**：以 `S5-PREREQ-LEDGER-2026-12-13.md` 为基线登记 CCB breaking 条目 + ADR/ARB，逐项关闭 11 个前置（尤其 2.0.0/窗口产物、V1 handler 删除、release manifest/provenance、digest-pinned 1.92 回滚对）；部署/回滚按 runbook 草稿执行，但草稿和任何 placeholder 都不构成批准；e2e 迁移按 inventory/pilot 计划先登记 test-owner；最后由 release owner 执行。

## 4. 不宣称

- 不宣称 S4/S5 完成、任何能力 `supported/full`、E2/E3 全量/release artifact-mode 通过、接口冻结或发布；candidate artifact-layout (local, non-release) 不是发布产物。
- 不宣称 Docker/MS 启动等于真栈证据；fixture/QA/Release 门仍未满足。
- 不包含私有源码、native 证据、密钥或客户数据。
