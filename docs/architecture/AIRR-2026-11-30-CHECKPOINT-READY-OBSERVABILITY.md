# AIRR — Checkpoint ready 可观测性（计数/直方图 + 轮询契约）

- 标题：G-H3 checkpoint ready 事件/计数器设计
- 日期：2026-11-30
- Owner：P1 Architecture/Platform + Hub Observability（**owner 决策批准实现；
  ARB/ADR-G0-18 签字另计**）
- 关联需求：G-H3 退出条件“ready 事件/计数器设计”；D5/D6 真实 checkpoint 后续
- 预计影响仓：仅 `imodelhub-services`（Hub）；worker/MS/WA/shared/schema 不变
- 是否需要 ADR：**否**（无新包/RPC/schema/迁移/native/新依赖；复用现有
  `prom-client` + metrics 模块）。依赖 `ADR-G0-18`（Proposed，未 ARB 签字），
  本 AIRR 不宣称 SLO/告警/生产可观测性完成。

> **状态：Approved（owner 决策 2026-11-30）；Hub 实现已提交到审查分支
> `p1-phase25-gh2-20261130`（未 merge/发布）；隔离 `/metrics` family 与
> P29 真栈 success/ready/binding 成功序列已抓取；idempotent/conflict 真栈
> 序列与生产 SLO 证据待补。**
> 本文定义设计与批准边界；不勾 G1/Gate、不关闭 G-H3/D5/D6，也不宣称
> SLO/告警/生产可观测性完成。

## 1. 目标与验收

- **目标**：给 control-plane 生成的 checkpoint 提供最小、可扩展的 ready
  观测：成功/失败计数、ready 延迟直方图、NV 绑定计数；客户端 ready 契约继续
  使用现有 `GET .../checkpoint`（未 ready 409 + `Retry-After: 30`）轮询。
- **ready 定义**：`checkpoints.state='successful'` 且 `changesetIndex` 精确
  匹配请求目标。**不以 NV 绑定行存在为 ready**（绑定不是 ready 的前置）。
- **范围**：`generationSource = namedVersion|periodic` 的 control-plane
  checkpoint。baseline（index 0）不在本切片；如 owner 要覆盖，另立 A2。
- **可观察验收**：
  - `/metrics` 暴露新指标 family，类型/标签精确，无高基数标签；
  - complete 成功 +1、ready 延迟 observe 一次；idempotent 不重复 observe；
  - fail retry/dead/terminal 正确计数；未知错误码归一 `other`；
  - NV 绑定计数按仓储返回行数累加；
  - `CHECKPOINT_GENERATION_ENABLED=false` 时 complete/fail 在指标前失败，
    不产生业务指标；
  - 单测/类型/ lint 通过；隔离进程 `METRICS_ENABLED=true` 抓取验证。
- **非目标**：新 webhook eventType、领域事件/事件 outbox、worker Prometheus
  端点、schema/迁移、`/internal` 契约、公共 REST DTO/状态码、共享 key/
  服务身份、生产 dashboard/告警/SLO、G-H3 全关闭。

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| imodelhub-services | Prometheus 注册/服务/模块 | `src/common/metrics/{metrics.ts,metrics.service.ts,metrics.module.ts}`；`@willsoto/nestjs-prometheus` + `prom-client`；`METRICS_PORT` 独立监听 | **复用/扩展** |
| imodelhub-services | checkpoint complete/fail/绑定事务点 | `checkpoint-control-plane.service.ts` complete/fail；`checkpoint-job.repository.ts` successful+done 同事务；binding `RETURNING namedVersionId` | **扩展内部记录点** |
| imodelhub-services | 客户端 ready 契约 | `GET /imodels/:id/namedversions/:nvId/checkpoint` → successful 200 / 未 ready 409 + `Retry-After: 30` | **复用，不改** |
| imodelhub-services | webhook/事件 | 官方 iTwin eventType 列表；emit at-most-once；`checkpoint_jobs` 是作业 outbox，不是事件 outbox | **不复用；本切片不做事件** |
| luban-backend/checkpoint-worker | 生成/readback | 现有 worker 日志/结果；无 Prometheus | **不参与** |
| MS/WA/shared/native | — | — | **不适用** |

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 |
|---|---|---|---|---|
| 指标注册/暴露 | Hub `prom-client` metrics 模块 | 完整 | 复用 | 已有 provider/service/global module、端口与抓取 |
| ready 观测点 | control-plane complete/fail + binding 返回值 | 完整 | 扩展 | 事务提交后记录；不改状态机 |
| 客户端 ready | 现有 GET + 409/Retry-After | 完整 | 复用 | 不新增 REST/契约 |
| 可靠 push 通知 | webhook/事件 outbox | 不满足（无 checkpoint 类型、无事务 outbox） | 不做 | 需新契约/ADR/迁移，超出最小切片 |
| worker 指标 | worker health | 不满足（仅 loopback health） | 不做 | Hub `scheduledAt/completedAt` 已够算延迟；避免新依赖/端口 |

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| Hub | 无公共契约；仅 `/metrics` 新 family | 无 | 无 `/internal` 变更 | 单测 + registry + 隔离 scrape | 同 Hub 发布；指标名非冻结契约 |
| shared | 无 | 无 | 无 | — | — |
| worker/MS/WA | 无 | 无 | 无 | — | — |
| native/itwinjs-core | 无 | 无 | 无 | — | — |

- 指标名/标签建议在 AIRR 中登记为 ops interface，但不进入
  `INTERFACE-FREEZE-MATRIX` / contract-freeze hash。
- 配对 PR：无；发布顺序：Hub only。

## 5. 数据/事务/安全

- 数据事实源：`checkpoints.state` + `changesetIndex`；NV 绑定行不是 ready
  事实源。
- schema/params：无变化。
- 事务边界：指标在 `checkpointJobRepository.complete` **事务提交后**记录
  （best effort）；进程崩溃最多少计一次，不反向影响 checkpoint 状态。
  可靠事件 outbox 不在本切片。
- 写租约/权限：指标记录不改租约/ACL；metrics 端口/Prometheus 暴露沿用现有
  `METRICS_ENABLED` 门控（production 默认关）。
- 安全：标签禁止 `iModelId/jobId/leaseOwner/changesetIndex/dbName/
  generatorVersion/errorMessage`；失败 `code` 使用 D4B 稳定码 allowlist，
  未知归一 `other`；不得输出 token/secret/SAS。

## 6. 性能与渲染

- 指标为内存计数器/直方图，无 DB/网络调用；不改变 complete 事务。
- ready 延迟直方图只 observe 一次（非 idempotent）；bucket 需在实现评审中定
  （建议覆盖秒级到 30 分钟，避免高基数）。
- 无渲染/视觉影响；不涉及规模测试的 checkpoint 性能结论。

## 7. 建议指标集（最小）

| 指标 | 类型 | 标签 | 记录点/语义 |
|---|---|---|---|
| `checkpoint_generation_total` | Counter | `result`（success/idempotent/conflict/lease_lost/other）、`source`（namedVersion/periodic/other） | complete 返回后 |
| `checkpoint_ready_seconds` | Histogram | `source` | 仅新 successful（非 idempotent）：`completedAt - scheduledAt` |
| `checkpoint_named_version_bindings_total` | Counter | `trigger`（complete/idempotent/reuse） | 绑定调用返回行数 |
| `checkpoint_failures_total` | Counter | `code`（allowlist/other）、`disposition`（retry/dead/terminal） | fail 返回后；不使用 message |

## 8. 测试证据

- 单元：complete 成功/idempotent/conflict/lease_lost、fail retry/dead/terminal、
  未知码归一、绑定计数、flag off 不记录、标签精确。
- Registry：新 family 的 `# TYPE` 行、无高基数标签。
- 隔离真栈：`METRICS_ENABLED=true` + 隔离 `METRICS_PORT`，`GET /metrics`
  验证抓取；不碰 live、不打开 production 默认。
- 失败注入/负路径：complete 异常不得增加 success；日志无 secret。
- 本 AIRR 不把“设计”写成“实现/运行证据”。

## 9. 回滚与发布

- 回滚：revert Hub 指标改动；无数据迁移/schema，无回填。
- 发布门：AIRR 批准 + Hub 单测/类型/lint + 隔离 scrape；不改变默认 flag。
- 指标名/标签变更视为 ops breaking change，需在 AIRR/发布记录声明。

## 10. 评审结论

- 复用矩阵完成：**是**
- 跨仓影响明确：**是**（Hub only）
- P0 例外已登记：不适用（无例外）
- ADR：不触发；依赖 `ADR-G0-18` Proposed（不可宣称 SLO/告警完成）
- Owner 决策：**批准实现（2026-11-30 owner session）；不等于 ARB 签字，
  也不等于生产可观测性/SLO 验收。**
- 结论：**批准实现**；Hub-only、无 schema/迁移/契约变更。

## 11. 实现与本地证据（2026-11-30，Hub 审查分支）

- 代码：`src/common/metrics/{metrics.ts,metrics.service.ts}` 新增四个
  provider/记录方法；`checkpoint-control-plane.service.ts` 在 complete/fail/
  binding 后记录，baseline（index 0）不计数；失败码 allowlist 与
  `checkpoint-worker` 的 `WorkerErrorCode` 32 码 union 对齐，未知归一
  `other`，message 从不作为标签。
- 单元/类型：定向 `4 suites / 92 tests`、全量 `225 suites / 2273 tests`
  通过；`npx tsc --noEmit`、`npm run lint` 通过（95 个既有无关 warning）。
  Registry 测试验证四个 family 的 `# TYPE`、精确标签、无高基数标签。
- 语义偏差/边界：early idempotent/early conflict 在进入 `complete` 仓储前
  即记录（结果已确定，不会重复）；ready 延迟是 Hub `scheduledAt` →
  `completedAt`（Hub receipt `now`），不是 worker 纯生成时间；绑定计数为
  新插入行数；`fail` 指标只覆盖 worker fail 端点，claim/reaper 内部 terminal
  化不在本切片；指标 best-effort，进程崩溃可能少计一次，不反向影响状态。
- 隔离抓取：B4 full C2 栈（metrics 57490）返回四个新 family 的 `# TYPE`
  行；P29 service-token 栈（metrics 19192）进一步验证真实成功序列：
  `checkpoint_generation_total{result="success",source="periodic"}=1`、
  `checkpoint_ready_seconds_count{source="periodic"}=1`（sum≈58.056s）、
  `checkpoint_named_version_bindings_total{trigger="complete"}=1`、
  failures=0。NV1 在 worker 前创建、完成后自动绑定；NV2 reuse binding
  断言 PASS。证据文件保存在私有 canary，公开仓不复制。
- 未证：真栈 idempotent/conflict 序列（单测覆盖）、`data.briefcases.read`
  worker 数据面路由、生产 `/metrics` 暴露/SLO/告警。补齐前不得把本 AIRR
  写成生产可观测性完成证据或关闭 D5/G-H3。
- 证据位置：Hub 审查分支 `p1-phase25-gh2-20261130`（B4/P29 私有
  canary 与 metrics scrape）；本 AIRR 只记录测试命令结果，不复制私有
  日志/密钥。

> 关联：`P1-STATUS` §43（G-H3 核心证据）、`AIRR-2026-11-23-D4B-CHECKPOINT-WORKER.md`
> （non-goal/ready 事件）、`AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md` §残余、
> `ADR-G0-18`（Proposed）。
