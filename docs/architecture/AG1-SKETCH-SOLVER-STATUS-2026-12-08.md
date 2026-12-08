# AG1 Sketch Solver 核心端口状态（2026-12-08）

状态：**核心实现（私有 modeling-server，默认 off；StandaloneDb/单测 + 真实 worker smoke 证据）；
未接 SketchOutput/Region、未产品启用、未发布；不勾 Gate/Stage。**

## 0. 效力与不宣称

- 依据 Owner D-2026-12-08-02：仅批准**核心 solver port**；drag、accept-as-driven、
  inference、数值预算/配额后置。
- 不宣称产品求解可用、性能达标、跨平台位级一致、SketchOutput/Region 已实现、
  Q-7/RPC/Web 已接、release/Gate/Stage。
- libslvs 仍为 GPL-3.0-only 纯 SaaS 专用 worker；on-prem/客户端分发红线不变。

## 1. 实现事实

| 项 | 实现 |
|---|---|
| Envelope | 内部 `sketch-solve-port-v1` 包裹 shared `SolverNeutralSketchIR`；base pins（sketchId/content revision/designHash/optional journalSeq）、mode、deadline、correlation；未知键拒绝、严格 IR re-parse、pin echo |
| Seed | 服务端 `sketch-solve-seed-v1` 派生；调用方 seed 不能覆盖；solve key 不含 journalSeq/modeling tolerance/timing/worker epoch |
| Worker | 复用现有 `SolverWorkerHost`/`SolverWorkerMain`/native slvs；pool=1、有界队列、单 in-flight、queued cancel + deadline 硬 kill、重启/backoff、identity handshake |
| 持久化边界 | 事务外求解（server-issued placeholder IDs），事务内 reparse/ID 分配/写；base pins 在事务内复查 |
| 失败语义 | failed/over 零写；under 保存 `outputEligible=false`；crashed/timed-out/cancelled/tampered 零写；无 partial/stale 消费 |
| Flag | `SKETCH_V2_SOLVER_MODE=off|worker`（默认 off=现有 `sketch/solver-unavailable`）；非法值构造期 fail-closed |
| 未支持 | drag frames、accept-as-driven、inference（明确拒绝）；fitSpline/conic 与部分尺寸映射 `solver-port/unsupported-*`；per-request tolerance/iteration 仅 echo，legacy slvs 不执行 |

## 2. 测试证据（2026-12-08）

- `tsc --noEmit`、eslint（改动文件）：PASS。
- 新测试 35 通过（port/envelope 16、worker/mapping 12、persistence 7）；定向回归 58 通过。
- 真实 solver smoke：通过生产 factory 启动现有 worker + native slvs.node，固定/水平/距离线
  求解成功（solved、dof 0、终点 (10,0)）。
- 全量 backend：3925 passed / 1 expected fail / 24 skipped；一个无关 N9SaveGuard
  ACIS 二进制 payload 并发 flake（隔离通过）。

## 3. 开放决策

1. **Tolerance policy（SP-OD-03）**：IR tolerance 仅 echo，legacy backend 固定容差收敛；
   需冻结默认值或实现 per-request tolerance。
2. **Mapping coverage**：S-08 的 fitSpline 与部分尺寸形式无法精确映射；决定扩展 backend
   还是先排除在首服务切片外。
3. **Soft deadline**：当前仅硬 kill（slvs 无迭代/cancel hook）；确认是否接受。
4. **Pool ownership**：v2 factory 拥有独立 worker host，与 legacy `SolverRuntime` 池分离；
   决定是否共享及 shutdown 生命周期。
5. SketchOutput/Region/receipt、drag/preview 产品暴露、数值配额/性能预算仍未实现。

## 4. 交叉引用

- `SKETCH-SOLVER-PORT-DESIGN-2026-12-08-DRAFT.md`（Owner approved core scope）
- `ADR-MAP-05`（solver-neutral）、`ADR-MAP-15`、`ADR-MAP-21`
- `AG1-OWNER-DECISIONS-2026-12-07.md` §8
- `AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`（journal/token 前置）
