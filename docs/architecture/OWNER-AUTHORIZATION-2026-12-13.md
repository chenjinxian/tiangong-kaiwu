# OWNER-AUTHORIZATION-2026-12-13 — 5 个 BLOCKED 任务组继续完成授权

> **状态：Owner 授权记录（2026-12-13）。不是 CCB/ARB 独立会签，不是 Legal/QA 签字，
> 不是接口冻结，不是证据，不是发布完成。**
>
> **Owner 指令原文：“我批准并授权继续完成这5个任务”。**
> 随后 Owner 通过选项明确：S4b 启用产品入口；授权私有仓 `luban-backend` 配对分支；
> S4e 只排工作先不做；S4f/S5 授权发布。
>
> 本记录把该指令转成可执行边界。授权不创造尚不存在的许可证、发布凭据、独立 QA
> 或 CCB/ARB 会签；这些仍须真实取得，Agent 不得伪造。

## 1. 授权范围

| 任务组 | Owner 决定 | 本轮可执行范围 | 仍不可越过的边界 |
|---|---|---|---|
| **S4b** | 启用产品入口 | Midline/Transform 接产品工具/Ribbon；候选栈产品 E2/E3；满足门禁后解除禁用 | SK-C02/SK-E09 live 仍未采集，按已接受的 v1-equivalent caveat 记录，不得宣称 1:1/`full`；E2/E3 未执行不得写 PASS |
| **S4c** | 继续完成 | 先做 `updateEntity.entityClass` 微批；实体种类、slot/offset 按 live/native 依赖推进 | SK-C08/C09/C17/SK-C21/SK-E04 live 未采集、solver/output/render 未就绪的子项不得假实现；CCB/版本冻结须登记 |
| **S4d** | 继续完成 | externalRefs/Use 契约与后端配对可做 default-off；Pierce/Intersection 按依赖推进 | 外部 binding 形状、Pierce solver、Intersection native wrapper 未决/未实现，不得接线或宣称可用 |
| **S4e** | **只排工作先不做** | 仅工作拆解、依赖、许可门禁、验收与排期 | 不接 DWG/ODA、字体/文本、图像或导出入口；许可未签即 fail-closed |
| **S4f** | 继续完成并授权发布 | additive `outputState`、原因矩阵、候选 artifact/manifest/provenance；满足门禁后可发布 | 真实发布凭据、SBOM/签名、独立 QA、CCB/ARB 仍须真实完成；不得伪造 digest/签字 |
| **S5** | 继续完成并授权发布 | e2e 迁移批次、2.0 配对源码删除准备、候选发布 | 2.0 删除不得 shared-only 或单边合并；1.92 回滚基线、2.0 配对 artifact、独立 QA 未就绪不得发布 |

## 2. 私有仓配对授权

- Owner 授权在私有仓 `luban-backend` 创建与公开仓同 taskId 的本地配对分支；
  本地绝对路径不写入公开仓。改动按 X 接口项记录，公开仓不出现私有源码、
  路径、native 证据或密钥。
- 私有仓仍遵守其 `CLAUDE.md`：单一编辑管道、契约单源、native 最小可追溯、
  release owner 发布纪律。
- 本授权不把私有仓变更自动变成“已发布”；配对 PR/产物与发布仍需真实完成。

## 3. 发布授权边界

- Owner 明确授权 S4f/S5 的 tag/push/publish 动作；执行者仍需：
  1. 真实 Git/registry/release 凭据；
  2. 全绿 `verify-stack -ContractGateMode Release`、manifest/hygiene/release gate；
  3. SBOM、签名/attestation、provenance 的真实产物；
  4. 独立 QA/runner 签收与回滚演练。
- 任一条件不满足时，只能产出 candidate artifact/草稿，不得写“已发布”。
- 发布顺序与回滚按 `ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md` 与 runbook；
  禁止 shared-only 删除、mixed-major 常驻或单边回滚。

## 4. 执行顺序（本轮）

1. S4b 产品化（web-only，无 shared 变更）。
2. S4f `outputState` + S4c-1 `entityClass` 的 shared/private 配对（同一版本列车，default-off）。
3. S4d Use 契约/后端 default-off 骨架；Pierce/Intersection 不越过未决门。
4. S5 e2e 迁移批次；2.0 wire 删除在 1.92 回滚基线与 2.0 配对产物就绪后执行。
5. S4e 仅 WBS，不实现。

## 5. 不宣称

- 不宣称 5 组已完成、能力 `supported/full`、接口已冻结、CCB/ARB/Legal/QA 已签、
  发布已发生或 Onshape 1:1。
- 不把 Owner 授权等同于外部签字；不包含私有源码、私有路径、token、native 证据或客户数据。

## 6. 2026-12-13 第三轮授权：1.94 统一与清理（不推送/不发布）

> **Owner 指令原文（2026-12-13）：“授权统一版本，然后清理旧代码，清理全部无效代码，
> 垃圾代码。所有项目必须统一到最新版本，不要管功能有没有完成。技术架构正确且能跑通
> 就行，功能实现是下一步工作。”**
>
> 选项确认：版本目标 **1.94 最新源码列车**；清理边界**包含 V1 旧功能路径**；
> 本轮**不推送、不发布**。

| 项 | 边界 |
|---|---|
| 版本统一 | shared 1.94.0 为唯一契约；先统一并跑通，再清理；ACIS/native/Hub 等 WIP/部署面按审计登记，不盲目提交未审 WIP |
| 清理 | 已登记死代码、陈旧分支/产物/镜像/备份；V1 旧 UI/工具/FeatureOp/e2e 按 breaking 切片处理；破坏性动作 HITL + 登记 |
| 版本口径冲突 | V1 wire 删除与 1.94 minor 冲突；Owner 2026-12-13 定向确认**升 2.0 breaking**；1.92 回滚对与 11/11 门禁仍须满足，不在 1.94 标签下静默破坏 |
| 推送/发布 | 本轮不 push、不打 tag、不 publish；§3 既有 S4f/S5 条件性发布授权不因本轮自动执行 |
| 限制 | 不伪造 QA/CCB/ARB/Legal；不删除 legacy 读适配器（X-41）；不做 shared-only 删除 |
