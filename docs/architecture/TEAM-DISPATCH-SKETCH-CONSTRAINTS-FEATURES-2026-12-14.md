# 团队分派 — 草图 / 约束 / 特征 / 特征树（2026-12-14）

> **状态：Owner 2026-12-14 授权分派；本文件是工作分派包，不是 AIRR/ADR 批准、不是接口冻结、
> 不是证据、不是发布。** 个人姓名由 Owner/模块 owner 填入；槽位与任务 ID 以
> `PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` 与 `docs/superpowers/specs/phase1-task-registry.json` 为准。
> 当前基线：R1-1a/1.95 已在集成分支 `integration/r1-1a-1.95`；R1-2/R1-3/R1-4 尚未实现；
> G2 未冻结；能力账本 full=0；S4e 仅排期；不做 V3/新代际命名/第二套模型。

## 0. 使用规则

- 一个工作包一个主团队/主槽位；同一文件同一时刻一个 owner；跨仓改动转 X 接口项。
- 开工前必须有 AIRR/ADR；每次重构先评估架构，不允许“先做出来再说”。
- 证据等级：U=单元，C=契约/freeze/生成物，DB=StandaloneDb/隔离栈，TS=真栈 E2/E3 + 独立 QA。
- 未执行写“未执行”，不得写 PASS；不得用 skip/grepInvert 掩盖。

## 1. 草图（M05；SP1/SP3/SP6）

| 槽位/包 | 团队 | 范围/任务 | 依赖 | 证据 | 当前阻断 |
|---|---|---|---|---|---|
| C1 / C-C1 | SP1 | SketchDesign 契约、C-003b/C-004、R1-3 切片 | R1-1a 完成；R1-2 | C+U | R1-3 AIRR 未写；R1-2 未完成 |
| B3 / B-C5 | SP3 | B-140/141/142/142a、B-002、B-122..125；C-030S/C-033S 消费 | C-004、R1-3、NS-003/004、D-A13 | DB+E2；TS | S4c/S4d blocked；D-A13 |
| N4 / N-C6 | SP2 | NS-001..007 适配器；B-002 smoke | X-006 ADR | ctest+E2 | SolverCore deferred |
| C3 / C-C3 | SP6 | C-030S/C-033S；C-030..C-035 | C-004、C-020、C-025、R1-3 | U+TS | S4/S5 暂停；R1-3 |
| Q1 / Q-C1 | SP7 | Q-001..007、X-009 corpus | — | TS 独立 | S4b live 待执行 |

**前两周交付（5 项）**
1. R1-3 AIRR：SK-01..08、RegionRef ID+signature vs pinned、FZ-04 stale 复现。
2. StandaloneDb 复现：硬 pin 导致草图编辑后下游 stale；提出 signature-match 测试。
3. S4b SK-C02/SK-E09 live 计划 + X-41 旧文档只读回归矩阵。
4. D-A13 与 NR-006/008/009 决策简报（影响 C-033/C-040）。
5. 阅读：ADR-SINGLE-TRACK §3.2、AIRR-R1-1A、S4C 包、ADR-S4D；代码 `sketch-ir.ts`、`identity.ts`。

## 2. 约束（M05+M03；SP1/SP2/SP3/SP6）

| 槽位/包 | 团队 | 范围/任务 | 依赖 | 证据 | 当前阻断 |
|---|---|---|---|---|---|
| A0 / A-C0 | SP1/SP8 | D-R0-SK-02（NR-006/008/009）、D-A13、SK-05 命名 | 决策记录 | E0/E1 | Owner/CCB 决策 |
| C1 / C-C1 | SP1 | C-004 + R1-3 SketchSolveInput/Result/View | R1-2、SK-05 | C+U | R1-3 |
| B3 / B-C5 | SP3 | B-141/142/142a、B-002 | solver 决策、NR、D-A13 | DB+E2 | NS-003/004、X-08 |
| C3 / C-C3 | SP6 | C-033S（6 约束+4 尺寸） | C-030S、B-142 | U+TS | R1-3；S4c |
| Q1 | SP7 | 约束一致性 corpus | NS-001/002 | TS | solver 范围未决 |

**前两周交付（4 项）**
1. 约束分类：canonical kinds、6 必需约束+尺寸、缺口清单。
2. C-033S 拆分规格 + 零写/失败负例。
3. Solver 决策包：NS-001/002 接口、X-08 GPL 暴露、Track A 假设。
4. 一致性 corpus v0（over/under/conflict/DOF）。

## 3. 特征（M06；SP1/SP2/SP3/SP6）

| 槽位/包 | 团队 | 范围/任务 | 依赖 | 证据 | 当前阻断 |
|---|---|---|---|---|---|
| C1 / C-C1 | SP1 | R1-4、WP-FA-0、C-003a/c/d/e、C-007..C-010、C-012 | R1-2；definition-source 决策 | C | 定义源；R1-2 |
| B1 / B-C1 | SP3 | B-010..B-016；B-011S/B-013/B-014S；B-015H/R/M；B-017/018 | R1-2 | DB+TS | R1-2；D-R0-FT-02 |
| B2 / B-C2/C3 | SP3 | B-101S（B-101..B-149 首项）、B-146、WP-FA-1..5 | N-105E、B-011S、D-R0-EX-05/07、bodySet | DB+TS | N-101/102/105；许可 |
| N2/N3 / N-C2..N-C4 | SP2 | N-101..N-136（N-105 优先） | N-C1、X-005 | ctest+E2 | 许可/交付 |
| C4 / C-C4 | SP6 | C-040S（C-040..C-044 首项） | R1-4、R2 backend、C-025 | U+TS | 未配对 backend |
| Q1 | SP7 | WP-FA-8 逐特征证据 | 全部上述 | 独立 | 尚无证据 |

**前两周交付（5 项）**
1. WP-FA-0：17/17 canonical definitions + 22/22 legacy 名称对照校验。
2. R1-4 AIRR：可执行 FeatureDefinition 与生成链；定义源选项（仅推荐）。
3. Extrude 首切片审计：B-101S 范围、N-105E 证据清单、B-011S/B-014S 前置。
4. S2 进入检查表：N-105E ctest/conformance/handshake、undo/零写负例。
5. 阅读：FEATURE-AUDIT §2/§4、ADR-SINGLE-TRACK §3.3、ADR-FT-01/03/04、AIRR-EVALUATOR、R0 §3。

## 4. 特征树（M07；SP1/SP3/SP5/SP6）

| 槽位/包 | 团队 | 范围/任务 | 依赖 | 证据 | 当前阻断 |
|---|---|---|---|---|---|
| C1 / C-C1a | SP1 | C-024C（C-024）、C-026S、C-003c/d | R1-2 | C | R1-2 |
| B1 / B-C1a/C8 | SP3 | B-015H/R/M、B-017S/018 | C-024C/B-015H、B-014S | DB+TS | R1-2 |
| C2 / C-C2a/C2 | SP6 | C-024U、C-027S/028、C-020 typed tabs、C-025 | C-024C/B-015H | U+TS | C-024C；R3 |
| H1 / H-C1 | SP5 | H-002/003 checkpoint、typed tabs、DM-007/009 | VS-TR；SCH-001/4 | DB/TS | 1.92 回滚对不存在 |
| Q1 | SP7 | VS-QA 独立证据 | 各门 | TS 独立 | — |

**特征树顺序（强制）**
1. R1-2 shared 底座：一个 `HistoryRow`、`InputEdge`、`OutputPort`、`FeatureCommand`、一个 journal/undo。
2. C-024C + B-015H：一行/ports/cursor、params locator/digest；契约 + DB 证据。
3. B-015/B-017S/B-018：读零写、suppress/rename/delete、一个 undo；DB+TS。
4. C-024U/C-027S/C-020：单读模型、typed tabs、树 UI；U 后 TS（R3）。
5. H-002/003 + DM-007/009：checkpoint/NamedVersion/expectedHead/冷重开；VS-PS 前完成。
6. Q1 独立签收；VS-4（reorder/rollback/copy-paste）后置，不阻塞 VS-PS。

**禁止**：第二套树/读模型/undo；把 legacy `getFeatureTree` 当写权威；在旧两代模型上补功能；
未配对 backend 先合 web；无 AIRR/ADR 的重构。

## 5. 交接模板与评审节奏

每次交接记录：`taskId`/包/槽位；接口与版本（contract/bundle hash、Feature RPC 版本、native op）；
单写者文件清单；证据等级/路径/执行者；未执行项；回滚（分支 revert、gate off、1.92 pair 状态）；
开放风险/决策（owner/期限）。

每周 60 分钟架构评审：A0、C1、Q1 + 当周槽位 + 一名非实现者。固定议程：待批 AIRR；
naming allowlist 增量（不得增加）；freeze/bundle diff；S4/S5/M15 门矩阵；证据账本；
Owner 未决项。实现者不得自签。

## 6. 需要 Owner 决策（不得猜）

1. **D-A13**：欠约束草图可被特征消费（警告）还是禁止。影响 B-142a/B-101S/C-033/C-040/WP-FA-1。
2. **FeatureDefinition 来源**：definition-first 还是 registry-as-executable。影响 R1-4/WP-FA-0/C-007/C-008/C-025/C-040。
3. **bodySet/native 时序**：body/bodySet 身份与 native v3、GS 多输出首切片。影响 B-105/106/B-012S/N-C4/C-041。
4. **2.0 顺序与回滚基线**：2.0 breaking vs S5 11/11、**1.92 回滚对不存在（当前最新发布 1.85）**、发布窗口。影响 R1-5/S5 V1 wire 删除/发布。

## 7. 不宣称

- 不宣称任何槽位已分配个人、任何能力 supported/full、任何 AIRR/ADR 已批准、任何证据已执行。
- 不宣称 S4c/S4d/S4f/S5 完成或解除 blocked；不宣称 1.92 回滚对存在；无 push/release。
