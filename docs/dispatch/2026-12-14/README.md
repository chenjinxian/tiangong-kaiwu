# 19 槽位派工单（2026-12-14）

> 由 `docs/superpowers/specs/phase1-task-registry.json`（330 行 / 295 基础 + 35 子任务）与
> `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` 的 19 槽位映射生成。
> **认领单不是开工授权**；AIRR/ADR、接口冻结、Owner 授权与独立证据门不变。

## 如何认领

1. 选一个槽位，在对应 `SLOT-<id>.md` 填“认领信息”。
2. 由 Owner/模块 owner 确认；同一文件同一时刻只有一个写者。
3. 认领后先交 AIRR/复用矩阵/风险与测试计划，不得直接写实现代码。
4. 第一交付按卡片“10 个工作日”执行；证据由 Q1 或独立 runner 复核。

## 槽位索引

| 槽位 | 职责 | 主 SP | 任务数 | 认领模式 |
|---|---|---:|---:|---|
| [A0](./SLOT-A0.md) | 治理 / 接口 / 许可 / 人员 | SP1/SP8 | 25 | 治理与工件（可立即认领；不写产品代码） |
| [N1](./SLOT-N1.md) | native 基础 / 交付 / 私有内核预研 | SP2 | 27 | 实现（需 Owner 授权 + N-C1 前置；先契约/基线） |
| [N2](./SLOT-N2.md) | 基础实体 / 布尔 / 扫掠 | SP2 | 13 | 实现（需 N-C1 + Legal；按 API 家族串行） |
| [N3](./SLOT-N3.md) | 域操作（fillet/chamfer/shell/offset/direct/warp/repair/…） | SP2 | 25 | 实现（需 N1/N2；域 op 最密集） |
| [N4](./SLOT-N4.md) | 求解器接口 / 适配器 / 语料 | SP2 | 21 | 实现/研究（SolverCore 未立项；SOL 仅规划） |
| [B1](./SLOT-B1.md) | evaluator / 树 / 编辑后端 | SP3 | 16 | 实现（需 C1 R1-2 AIRR 批准 + 私有配对） |
| [B2](./SLOT-B2.md) | 实体核心特征（extrude/revolve/sweep/loft/boolean/…） | SP3 | 26 | 实现（需 C1 R1-4 + B1；逐特征放行） |
| [B3](./SLOT-B3.md) | 草图 / 高级特征 / 配置 | SP3 | 19 | 实现（需 C1 R1-3 + N4/B1） |
| [B4](./SLOT-B4.md) | 装配后端（occurrence/Mate/BOM/干涉） | SP3 | 33 | 实现（需 B1/C1；装配域 ADR） |
| [B5](./SLOT-B5.md) | MCP / Harness / AI 后端 | SP4 | 12 | 实现（需 B1/C1/H1；HITL 安全门） |
| [B6](./SLOT-B6.md) | 材质 / 外观后端 | SP6 | 1 | 实现（单任务；需 B1；渲染 ADR） |
| [C1](./SLOT-C1.md) | shared 契约根 | SP1 | 25 | 契约/AIRR + 实现（需 Owner 决策；单写者） |
| [C2](./SLOT-C2.md) | Web 壳 / 树 UI / 编辑 UI | SP6 | 15 | 实现（blocked until R2/R3；先调研/UI 规划） |
| [C3](./SLOT-C3.md) | 草图 UI | SP6 | 6 | 实现（blocked until C1/B3 R1-3） |
| [C4](./SLOT-C4.md) | 特征对话框 | SP6 | 11 | 实现（blocked until R1-4/C2；先清单） |
| [C5](./SLOT-C5.md) | 装配 / AI UI | SP6 | 19 | 实现（blocked until B4/C2；跨度最大） |
| [C6](./SLOT-C6.md) | 材质 / 配置 UI | SP6 | 2 | 实现（需 B6/B3/B1；渲染 ADR） |
| [H1](./SLOT-H1.md) | Hub / 文档 / 版本 / 安全基线 | SP5 | 17 | 实现（需 ADR/schema；checkpoint 必须真实） |
| [Q1](./SLOT-Q1.md) | 独立 QA / 证据 | SP7 | 18 | 独立证据（可立即认领计划；不得自证实现） |

> 注：C-024 在 C1（契约）与 C2（UI）双展示，因此 19 张卡的任务数合计为 331 个
> 展示分配，唯一任务仍为 330 行；认领时以卡片列出的任务 ID 和 registry 为准。

## 当前跨槽位阻断

- Owner/ARB/CCB 尚未裁决 R1-2/R1-3/R1-4 的 D-R12-1..8、D-R13-1..8、D-R14-1..10；C1 实现、B1/B2/B3/C2/C3/C4 的配对均等此门。
- 1.92 回滚对不存在（上一公开版本 1.85）；release 门仍缺 SBOM/签名/独立 QA。
- `scripts/feature-manifest/feature-manifest.test.mjs` 在 main 上 6/39 fail（anchor/golden/21-22 漂移），已登记 R1-4 known-red，未修复。
- 能力账本 full=0；不得把本派工单或 AIRR 草案写成 supported/full 或发布。

## 状态与证据口径

- 认领状态：待认领 / 已认领 / AIRR 中 / 实现中 / 证据中 / 完成。
- 证据等级：E0 治理、E1 单元/契约、E2 StandaloneDb/隔离栈、E3 真栈 e2e；不允许实现者自证。
- 未执行写“未执行”；不得伪造 PASS、计数、签名、digest。
