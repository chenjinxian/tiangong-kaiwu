# AG1 执行计划（2026-12-06，工作版）

> 状态：**Proposed 工作计划；不是 Gate、不是实现授权、不是 Owner 签字。**
> **状态更新（2026-12-08）：历史工作版；当前实施入口为
> [`AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`](./AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md)
> 与 [`AG1-PHASE-B-STATUS-2026-12-06.md`](./AG1-PHASE-B-STATUS-2026-12-06.md)。
> 本文保留 Phase A 计划时点基线；§1 的 2026-12-07 追加说明已注明时点。**
> 输入：MAP v2.1（`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`）、AG0 决策包、
> ADR-MAP-01..14（Owner 2026-12-05 批准）、registry 对账计划、P0 harness。
> 关联：`scripts/map-harness/`、`docs/parity/part-studio-interface-registry.json`。

## 1. 当前基线

- AG0 已关闭；AG1 契约（身份、参数/单位/公差、草图域/求解器中立、查询/选择）已批准草案。
- 可执行参考切片：identity 20/20、query 32/32、GS 11/11；`run-all` 5/5。
- registry：122 非 X + 4 X = 126 行，validator PASS；`reconciliation=unreconciled`（150/153 对账未闭合）。
- 其余 P0 suite 仍为 skeleton：params 22、sketch 77、interop 15、mate 12 有 fixture 无 runner；
  16 个 suite 无 fixture。产品代码未开始，G0 NO-GO/G1 0/15/Stage 1 未启动不变。
- **2026-12-07 DOCS-CLEAN3 时点更新**：Phase B shared 切片已实现（B1 NAMING/
  PARAMS-P-1/QUERY/SKETCH + R2），当前 shared 47 test files/1620 tests、modeling
  34 files/1236 tests、freeze 33 modules `35b19c43…`（manifest `24875080…`）、
  bundle `15c234d9…`（source `0e04e95d…` clean，ci/release PASS；clean commit
  2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；
  DOCS-CLEAN/DOCS-FINAL 的 46/1578、`c62d1a58…`、
  `a59829b6…` 与旧工作树 `773fa42f…`/dirty 为历史；本文件 §1 其余内容保留为
  Phase A 计划时点基线，不表示产品/真栈/Gate 已推进。
- **2026-12-07 B1-PARAMS-BACKEND**：私有 backend 的 P-1=A 数值门 +
  additive 1.0.4 ParamsEnvelope/VariableTable/VariableRow 最小持久化切片已实现
  （定向测试 PASS，lockfile/package 未变）；RPC/产品路径/迁移/配对发布/真栈
  仍未做。

## 2. 本波目标（Phase A：架构证据闭环）

1. **Registry 对账闭合或诚实定案**：建立 158/150/122 与 153 的 page→semantic 映射；
   只有证据充分才改 `reconciled`，否则保持 `unreconciled` 并给出逐项缺口。
2. **四个可执行切片**：params、sketch、interop、mate；每个 fixture 的 case 必须真实执行，
   负例必须证明 fail-closed，不得改 fixture/expectedOutcome。
3. **四份 AG1 AIRR**：持久命名服务、参数/单位/表达式服务、草图域与求解器中立契约、
   QueryEngine；按 `AIRR-TEMPLATE.md` 写复用矩阵、跨仓影响、测试、回滚、审批块（待 Owner）。
4. **独立复核**：主代理复跑全部 runner、检查无 fixture 篡改/无产品代码/无 live 栈触碰；
   对参考模型与 ADR 的偏差登记，不粉饰。

**DoD**：`run-all` 覆盖 7 个可执行 suite 全绿（identity/query/gs/params/sketch/interop/mate）；
registry validator 与对账报告一致；4 份 AIRR 完成且明确标注未批准；无 commit/push。
（历史时点 DoD；**2026-12-06 Owner 已批准四份 AIRR 与 ADR-MAP-15**，见
`AG1-OWNER-DECISION-PACKET-2026-12-06.md`；当前实施门见 kickoff。）

## 3. 工作流与并行代理

| 流 | 内容 | 产出 | 并行 |
|---|---|---|---|
| W1 | registry 对账 | 映射表/报告；必要时更新 registry notes/status | A1 |
| W2 | params 切片 | `lib/param-service.mjs` + `run-params.mjs`（22 cases） | A2 |
| W3 | sketch 切片 | `lib/sketch-domain.mjs` + `run-sketch.mjs`（77 cases） | A3 |
| W4 | interop 切片 | `lib/interop-service.mjs` + `run-interop.mjs`（15 cases） | A4 |
| W5 | mate 切片 | `lib/mate-service.mjs` + `run-mate.mjs`（12 cases） | A5 |
| W6 | AIRR（身份+参数） | `AIRR-AG1-NAMING-*`, `AIRR-AG1-PARAMS-*` | A6 |
| W7 | AIRR（草图+查询） | `AIRR-AG1-SKETCH-*`, `AIRR-AG1-QUERY-*` | A7 |

共享文件（`run-all.mjs`、`scripts/map-harness/README.md`、`corpus-manifest.json`、
`validate.mjs`、`invariants.json`）由主代理在代理返回后统一集成，代理不得并发修改。

## 4. Phase B（实现）门禁

Phase B 不在本波执行；开工前必须：

1. 四份 AIRR 经 Owner 批准（本波只写 Draft/Pending，不代签）；
   **2026-12-06 更新：Owner 已批准 ADR-MAP-15 与四份 AIRR（OD-01..OD-05，
   owner-acting，非附条件；非独立 ARB/Security/Legal）；本条件已满足。**
   实施按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行，不得一次性全开；
2. 明确目标仓库与包边界（`packages/shared` / 私有 backend / editor/viewer）；
3. 每 WP 有真实栈 e2e 计划与回滚；
4. 许可项（Slvs/STEP/InterOp/OCCT/GPL）仍按 blocked 处理；
5. schema/migration 实现级 ADR、私有仓评审、clean commit/paired release 仍是
   各域实施门；OD-06 D-I 性能预算仍 Pending。

## 5. 非目标

- 不宣称 AG1/Stage 1/G0/G1/G2 关闭；不宣称 122 接口已实现/冻结；
- 不实现产品代码、不改 shared/backend/editor/viewer、不触碰 live 栈、不 commit/push；
- 不把合成 runner 通过当作产品/对拍证据。

## 6. 风险

- sketch 77 cases 覆盖 13 实体/约束/求解结果，参考模型可能暴露契约空洞；必须登记而非放宽负例。
- registry 122 可能无法从现有语料证明唯一性；允许保持 unreconciled。
- AIRR 若发现 ADR 冲突，登记为 open issue，不得用实现绕过。
