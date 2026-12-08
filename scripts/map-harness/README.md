# MAP harness（工具脚手架，非产品代码）

本目录把 MAP P0 不变量落成两层检查：

1. **结构自检** `validate.mjs`：不变量 → owner/harness/fixture/negative/acceptance
   映射齐全，corpus 文件可解析，case 字段与 outcome 枚举合法。它**不执行**架构语义。
2. **可执行参考切片**：`run-*.mjs` 用 `lib/` 下的独立参考模型执行 fixture 中的
   正例/负例。它们**不是产品实现**，也不连接真实 iModel / briefcase / 内核 /
   求解器 / 翻译器 / MS / GS。

## 运行

```bash
node scripts/map-harness/validate.mjs     # 结构自检（23 suites / 311 cases，全部 skeleton）
node scripts/map-harness/run-all.mjs      # 自动发现全部 run-*.mjs + registry；当前 25/25
node scripts/map-harness/run-all.mjs --skip-registry  # CI 用：registry 另跑独立步骤
node docs/parity/validate-registry.mjs    # registry + page-map 结构/引用/计数（fail-closed）
node docs/parity/validate-registry.mjs --expect 122 --report-out map-reconciliation.json
```

`run-all.mjs` 自动发现本目录全部 `run-*.mjs`（排除自身），按名称排序，再运行
结构自检与 registry validator；`--skip-registry` 只跳过最后的 registry 步骤，
供 CI 把 registry/page-map 校验作为独立阻断步骤运行，避免同一检查跑两遍。
任一 runner/校验失败则退出码非 0。

### CI 分层（T1-E）

- **阻断**：`run-all.mjs --skip-registry`（harness 结构 + 23 个合成参考切片）、
  `validate-registry.mjs` 默认模式（registry/page-map 结构、引用、153/122 计数公式；
  失败即 fail-closed）、`node --test scripts/test/map-parity.test.mjs`。
- **非阻断/审计**：`validate-registry.mjs --expect 122 --report-out ...`。当前
  registry/page-map 均为 `reconciliation=unreconciled`，该目标门禁按设计失败；
  CI job 标记为非阻断并上传 JSON 报告，日志与报告都明确输出
  `MAP RECONCILIATION: UNRECONCILED`。不得把它改成通过，也不得宣称已对账。
- 只有 158/150/28 证据由 spec/architecture owner 确认并把 status 改为
  `reconciled` 后，`--expect 122` 才可能通过；通过前它只是目标门禁，不是成功证据。

## 切片覆盖（23 suites / 311 cases）

| 组 | suites（cases） | 主要不变量 |
|---|---|---|
| 执行/历史 | eval-separation (7)、command (7)、history (8)、outputs (6) | I1 设计/派生分离；I3 command 幂等/stale；I4 有序历史/DAG/ports；I5 output revision |
| 数据/会话 | config (8)、contract (6)、snapshot (7)、undo (7) | I6 config 全链；I7 契约版本/hash；I8 snapshot/selection scope；I9 command/undo/changeset 分离 |
| 生命周期/安全 | migration (8)、preview (8)、refs (8)、security (8) | I12 迁移/restore；I13 preview 零写/fault；I14 无 head fallback/delete protection；I15 authz/audit/quota/HITL |
| 特征/运行时 | op (8)、bodyset (9)、evaluator (8)、interaction (9) | I19 feature→op/direct edit；I20 body/part lineage；I21 单 evaluator/EDE 可选；I22 drag/诊断/推断 |
| 领域契约 | identity (20)、query (32)、gs (11)、params (22)、sketch (77)、interop (15)、mate (12) | I2/I18/I26/I17/I16/I23/I24 |

Registry 当前为 **122 非 X + 4 X = 126 行**；`docs/parity/part-studio-interface-page-map.json`
154 行。153→122 页账已证明；158/150/28 仅有候选枚举，缺 P0.0/P0.1 所有者证据，
因此 `reconciliation=unreconciled`，`--expect 122` 按设计拒绝。

`validate.mjs` 当前 23 suites / 311 cases 全部解析，**0 条 negative-counterpart 提示**；
所有负例均为真实行为检查，不得用假的 counterpart 链接消除覆盖。

## 边界

- `validate.mjs` 的 PASS 只证明骨架自洽；runner 的 PASS 只证明**合成参考模型**
  满足 corpus，不等于产品代码已实现，也不改变 G0/G1/Stage 1 状态。
- fixture 中的 `needs-review`/`live-required` 项不会因 runner 通过而被裁决或冻结。
- 真实栈证据必须来自产品实现与隔离真实栈 e2e；不得用本目录结果替代。
