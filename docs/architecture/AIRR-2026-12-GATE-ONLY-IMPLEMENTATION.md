# AIRR — Stage 0b Gate-Only Implementation Program

> 复制自 `AIRR-TEMPLATE.md`；本 AIRR 是 Owner 2026-12-01 方案 A 的开工门禁。
> 仅用于关闭 Stage 0b 产品门禁；不做功能广度、不发布、不云部署、不 on-prem/default。

- 标题：Stage 0b Gate-Only Implementation (S6/S3/S7/S8/N8/N9/N10/NoLocking)
- 日期：2026-12-01
- Owner：项目 Owner（2026-12-01 批准方案 A）
- 关联 Issue/需求：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §3.5/§3.7；
  `STAGE-0-DECISION-REGISTER-2026-12.md` D24；S6 inventory
- 预计影响仓：`luban-cad`（shared/editor/web）、`luban-backend`
  （modeling-server、webhook-agent、checkpoint-worker）；必要时 `imodel-native`
- 是否需要 ADR：**是**。至少需要：DocumentVersionGate/schema additive、
  L2 pre-EDE planner、lock-mode/baseline、native solver worker/cache/queue；
  ARB/owner 签字前不得冻结 schema/port/ABI

---

## 1. 目标与验收

- 用户问题/业务目标：在严格 Stage 0b 门禁下，补齐产品级版本门、L2 写入面、
  真实 Hub lock 路径、原生 solver 产品化，消除“temp 原型已过、产品入口未封”的
  结构性缺口；不增加建模功能。
- 可观察验收标准：
  1. S6：34 个顶层写/import/push 入口全部在写前经 `DocumentVersionGate`；
     未知/旧版/降级 paramsVersion/schemaVersion fail-closed；旧数据显式迁移。
  2. S3/S7/S8：写路径存在 pre-EDE L2 planner；cursor/suppression/hidden/
     config/cycle 在真实几何上可解释；deny 不得返回 ok+stale。
  3. S4/S5：产品默认 baseline/checkpoint 不再强制 `NoLocking=true`；lock-enabled
     iModel 可创建/下载；真实 Hub client lock/lease 语义与失败模式有证据。
  4. N8/N9/N10：Slvs 进程隔离 worker、solved-cache 产品读写迁移、有界队列/
     per-tenant/fairness/queue-age 有产品实现与负例。
  5. 所有改动有单元 + StandaloneDb/契约 + 真栈 e2e；不伪造 PASS。
- Onshape/live/参考证据：S6 inventory、realgeom manifest `984a0607...`、
  lock-enable manifest `01143a52...`、N4 `e950e454...`；不把参考实现当素材。
- 非目标（明确不做）：
  - 不实现新草图/特征/装配/图纸功能；
  - 不发布、不部署云、不打包 on-prem/default；
  - 不引入 ShengMo（未研发；当前 SolveSpace SaaS-only，未来自研替换）；
  - 不冻结 schema/port/ABI；不绕过 ARB/legal；
  - 不建第二套模型/事务/求解/直改管道。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | EDE、BriefcaseTxns、locks、ElementDrivesElement、EditTools | 官方源码/link | 现有 fork | 复用；不改 lock/EDE 语义 |
| luban-cad/packages/shared | FeatureOp/PartStudio RPC 契约、paramsVersion 握手 | 现有 shared 契约 | 1.0.0/link | 扩展 additive；版本 bump 需配对 |
| luban-cad/packages/editor | FeatureService/L2 planner/直改 guard | 现有 editor 包 | 第一方 | 扩展 pre-EDE 门；不建第二管道 |
| luban-cad/packages/viewer | 视图/选择/呈现 | 现有 viewer | dist | 不新增渲染管线 |
| luban-cad/apps/web | UI 写入口/预检 | 现有 hooks/RPC | :5300 | 只做 preflight；服务端权威 |
| 私有 `luban-backend`（`modeling-server`） | FeatureService、FeatureRpc、schema/registry、solver adapter | 私有源码 | 本机 | 扩展 gate/worker/cache；不绕过租约 |
| 私有 `luban-backend`（`webhook-agent`） | baseline generator | 私有源码 | 本机 | 修 lock mode；不写宿主 dist |
| 私有 `luban-backend`（`checkpoint-worker`） | checkpoint generator | 私有源码 | 本机 | 修 lock mode；保持 checkpoint 可回读 |
| imodel-native | native solver、BRepCore | C ABI/plugin | canonical | N8/N9/N10 产品集成；不改 kernel 边界 |
| imodelhub-services | Hub REST lock/changeset | 本地镜像/GHCR | :5400 | 复用；不替换 Hub |
| 官方 clients/BisSchemas | iModels/Locks/Changeset clients | 官方包 | 现有 | 复用；不新增 REST DTO |
| DanQing/参考项目 | 无 | — | — | 不适用 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 版本门 | FeatureRpc/FeatureService/DirectEditWriteGate/pull/push wrappers | 入口存在但无版本门 | 扩展 | 复用现有 34 入口，不建第二写管道 | 内部 |
| paramsVersion 字段 | Luban schema/FeatureProps/shared FeatureOp | 缺失 | 扩展 additive | 旧数据显式默认/迁移；不得只放 JSON | 内部 |
| pre-EDE L2 | FeatureService preEvaluateDirty/EDE、editor 现有 planner 代理 | 无产品 seam | 扩展 | 在现有 applyOp 前加 planner；不重写引擎 | 内部 |
| cursor/Final/suppression | history orderKey/FeatureDrives | 无产品语义 | 扩展 | 在 FeatureOp/planner 层实现；不塞 EDE | 内部 |
| config overlay | 现有 params/schema | 无 config 容器 | 扩展 schema additive | 单树+overlay；不做 per-config 树 | 内部 |
| lock mode | baseline-generator/checkpoint-worker/BriefcaseDb | 强制 NoLocking | 修现有写值 | 删除强制值+创建路径；不改 Hub | 内部 |
| native worker | 现有 N8 prototype/C ABI/plugin | 原型 | 产品化 | 复用 C ABI/plugin；进程隔离强制 | GPL 仅 SaaS |
| solved cache | N9 envelope/FeatureOutputCache | temp | 扩展 | 产品读写迁移；不存 stale | 内部 |
| queue | N10 benchtop | 原型 | 产品化 | 有界/per-tenant/fairness | 内部 |

**规则**：优先复用；新建必须证明现有 API 不满足。参考实现是规格，不是素材。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | FeatureOp/PartStudio preflight；错误码 | 无 | 无 | UI/RPC e2e | 不在本轮 |
| shared | FeatureOp 加 paramsVersion/schemaVersion？ | 无 | 无 | contract tests | 需版本配对，暂不发布 |
| viewer | 无 | 无 | 无 | 回归 | 无 |
| editor | L2 gate API、DirectEdit guard | 无 | 无 | editor/StandaloneDb | 不在本轮 |
| itwinjs-core | 不改；仅用 EDE/txn/locks | 无 | 无 | 回归 | 无 |
| imodel-native | solver worker/cache/queue 接口 | 无 | C ABI/plugin | ctest/contract | 不在本轮 |
| modeling-server | DocumentVersionGate、FeatureService、RPC、pull/push | additive paramsVersion | solver worker | unit/StandaloneDb/e2e | 不在本轮 |
| webhook-agent | lock mode baseline | 无 schema | 无 | baseline tests | 不在本轮 |
| checkpoint-worker | lock mode checkpoint | 无 schema | 无 | checkpoint tests | 不在本轮 |
| Hub/DanQing | 不改 Hub；DanQing 不接 | 无 | 无 | real Hub | 无 |

- 版本兼容矩阵：旧 iModel 缺 paramsVersion → 显式 legacy 版本/只读打开/迁移；
  新写必须带版本；旧客户端双读；禁止静默升级。
- 配对 PR：shared/owner 契约变更须双端同发布；本轮不发布，先本地/测试桩。
- 发布顺序：shared → editor → viewer → web → backend；本轮不执行发布。

---

## 5. 数据/事务/安全

- 数据事实源：iModel/BIS + `params`；solved 坐标仅为派生缓存；OpLog/checkpoint
  不可变；不把 solved 坐标写回 params 冒充事实源。
- schema/params 变化与迁移：additive `paramsVersion`/`schemaVersion`/config
  container；旧 fixture；dry-run/audit/idempotent/rollback；版本不匹配 fail-closed。
- 旧数据 fixture：S6 temp + 真实 1.0.1 DB（`schema-probe-results.json`）作为基线；
  迁移前后可回读。
- 事务边界：BriefcaseTxns/saveChanges；preview 零写；version gate 在
  `ensureInitialized`/`preEvaluateDirty` 前；deny 不得提交半写。
- Undo/redo：操作组一次 undo；pull/push 边界 forward-revert/new-version；
  不可逆操作须 HITL。
- 写租约/权限/限流：复用现有 lease/ACL/DirectEditWriteGate；版本门是附加门，
  不替代租约；Hub lock 仅 lock-enabled iModel。
- 密钥/日志/审计：不记录 token/密码/密钥；错误码/审计事件结构化；用户归因
  未建立前不得宣称 human-vs-service。

---

## 6. 性能与渲染

- 性能预算：版本门/planner 不得阻塞事件循环；solver worker 有界队列/soft
  deadline；preview 不触发隐写；cache key 含 paramsVersion/revision/config。
- 大模型/规模测试：S3/S7/S8 realgeom + 200/1000 feature 基线；N10 并发/队列；
  S6 34 入口负例矩阵。
- 渲染路径：不新增渲染管线；使用 iTwin 默认视图。
- 视觉基线：不涉及视觉改动；真实几何仅用于门禁测试。

---

## 7. 测试证据

- 单元：DocumentVersionGate、L2 planner、config/cursor/cycle、lock mode、worker/
  queue/cache。
- StandaloneDb 集成：真实 schema/1.0.1 旧库、真实 FeatureDrives/EDE、真实 BRep。
- 真栈 e2e：真实 local Hub + modeling-server；至少一个 lock-enabled iModel、
  一个旧库迁移、一个 deny 不半写、一次 undo 整组。
- 视觉/性能：不适用；性能基线记录但不阻塞功能门。
- 失败注入/负路径：未知版本、降级、legacy、forward/self/cycle、suppressed/
  hidden、inactive config、callback throw、worker abort/hang。
- known-red 登记：N6 ShengMo 未研发；N7/GPL/legal；生产 OAuth/真实用户归因。
- 已实现首片（2026-12-01）：NoLocking baseline/checkpoint 修复（webhook
  129/129、checkpoint 243/243）；S6 DocumentVersionGate 纯核。已随 gate-only
  第一批提交（public `a72bb2e…`、private `2d740b5…`）。
- 后续实现（2026-12-02）：S6 schema 1.0.2 + 34 入口 gate + push/pull TOCTOU；
  真实栈 E2E v1 47/47 + 前端 2/2、v2 93/93（真实 changeset inbound/positive
  push/hostile 状态/ACL enforce）；L2 plan/cursor；N9 全路径预认证 + group
  永久限制/微窗口/FeatureService neutral window；N8 Windows/Linux 进程隔离 +
  打包/镜像/SBOM scaffolding；N10 tenant queue/config；local-sink +
  `finalizeSession` abandon-before-close。**D27 第二批已提交（public `339d7824` / private `f9a097e`）**：config
  容器方案 A 首片、N10 `LUBAN_SOLVER_PROFILE` 阈值编码、N9-01 读 miss 指标、
  N9-02 跨 scope 多源冷重建 fail-closed。**第三批（已提交 public `aab9b2bba1` / private `154a777`）**：config overlay
  求值、direct-edit/editor/IPC 文档级拒绝、BriefcaseDb/HubMock 7/7、N10
  missing-tenant 隔离真实栈 94/94、N9 R1/R2/R3/R5–R10 残余 writer guard。
  **第四批（public `1affe65267` / private `448092c`）、第五批 stableId 1.0.3（public `945c8df` / private `85923e0`）、第六批 R13 真实栈 88/88（public `f0d48717` / private `23e17c6`）、第七批 core commit/read hooks（public `7bf4fbc` / private `73bcfed`）**：N9 R14 write-group 独占、R4 editor commit/finish fence、
  R13 local-version inbound mismatch、R15 read lease/drain；config 写 lease/ACL/
  version/window/rebuild 编排；stableId P0（FederationGuid + legacy dual-read/
  migration）与 tree stableId/visible/properties DTO 1.87.0；隔离真实本地 Hub
  config e2e 64/64。全量 288 files/3337 pass/1 expected/24 skip、tsc 0 错；D27
  targeted 10 files/213 tests、freeze targeted 24/24。证据见受控 store
  `refresh-20261202`（INDEX 72/72，SHA-256 `7A383414…CF09`）。**仍不构成
  Stage 1 入口或发布授权**；R4/R15 core raw API、显式 1.0.3 stableId、跨进程
  协调等仍 OPEN。

---

## 8. 回滚与发布

- 回滚方式：gate 默认 shadow/observe → enforce；每个入口可按配置关闭；schema
  additive；旧客户端双读；lock mode 可按 iModel 回退。
- 数据迁移回滚：迁移 forward-only + 备份/快照；失败回到原 schema/只读打开；
  不得静默降级。
- 产物/镜像 provenance：本轮不发布；后续 release 需 SBOM/signature/attestation/
  legal。
- 兼容窗口：旧 paramsVersion 显式 legacy；至少一个发布窗口双读。
- 发布门：Owner A 只授权 0b 实现；首次发布仍需 N7/GPL/Legal/Release 签字。

---

## 9. 评审结论

- 复用矩阵完成：是
- 跨仓影响明确：是（shared/editor/web/backend；不发布）
- P0 例外已登记：本 AIRR 不申请 P0 例外；GPL 仍 SaaS-only
- ADR：需要（DocumentVersionGate/schema、L2 planner、lock mode、native worker）
- Owner 签字：**Owner 2026-12-01 执行方案 A（gate-only implementation）**
- 结论：**批准执行；Stage 1 仍未启动；不发布、不 on-prem/default、不宣称
  N7/GPL/生产 Hub 已通过；ShengMo 未研发（当前 SolveSpace，未来替换）**
