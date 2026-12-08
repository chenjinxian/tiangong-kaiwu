# AG1 Query / GeometryService / Feature Manifest 实施计划（2026-12-07）

> 状态：**Proposed execution plan; Owner approved direction 2026-12-07; not frozen/not implemented.**
> （中文：提议执行计划；Owner 已于 2026-12-07 批准方向；未冻结、未实现。）
> **Updated 2026-12-07 after Owner rulings (`AG1-OWNER-DECISIONS-2026-12-07.md` §6
> D-2026-12-07-06): single ADR-MAP-09 CommandJournal authority and token acquisition precede
> Q-7; a sketch reconciliation workstream is added; all coding gates are tied to ARB review
> of the updated ADR-MAP-17..21. No coding is authorized by this plan.**
> 日期：2026-12-07
> 决策来源：`AG1-OWNER-DECISIONS-2026-12-07.md` §2（D-2026-12-07-02）与 §6（D-2026-12-07-06）。
> 配套 ADR：ADR-MAP-17（Q-7）、ADR-MAP-18（N-4）、ADR-MAP-19（GS）、ADR-MAP-20（Manifest）；
> 修订对象：ADR-MAP-16（Q-7 单方法例外）、ADR-MAP-06（compiled cache-only）、ADR-G2-01
> （MF-A 分层）。本文**不是** ADR/AIRR、不是批准、不是排期承诺、不是实现/发布/Gate 证据。
>
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release；
> Legal 保持 blocked；ACIS 仅 Modeler + Polyhedra；TrueForm/绳墨仍未接入/未切换。**
> 本计划只使用公开、脱敏事实；私有 backend/GS/schema 只按类别级描述，不写路径/源码/native
> 证据。**本任务不写产品代码、不 commit/push/staging。**

---

## 0. 执行原则

| P0 | 本计划口径 |
|---|---|
| P0-01 iTwin 唯一底座 | Q-7/GS/Manifest 不引入第二套模型库/渲染平台/选择或撤销状态机；模型数据/事务/工具生命周期仍走 iTwin/BIS。 |
| P0-02 源码唯一事实源 | shared/editor/viewer 仍按源码 + link: 消费并按 shared → editor → viewer → web 重建；不改 lib/dist；不引入 registry 替换。 |
| P0-03 参考优先 | Q-7 复用现有 Feature RPC 面；GS 复用 ADR-MAP-02/shared 协议；Manifest 复用 ADR-MAP-07 registry；不另造同类实现。 |
| P0-04 先论证后编码 | 每个切片必须对应已评审的 ADR/AIRR 与接口冻结；**未签名 ADR 不得开始任何 coding（含 shared 契约/测试/Shadow）**；预研只能做不改产品行为/公共契约的文档/原型，且必须另有已批准 AIRR 或显式 Owner/ARB 例外。所有 coding gate 绑定更新后 ADR-MAP-17..21 的 ARB 评审（RT-23）。 |
| P0-05 单一建模/编辑管道 | 参数化写仍只走 `LubanFeatureRpcInterface` FeatureOp；直接编辑走 `EditTools.startCommand` + 标准 IPC；Q-7 只读；GS 不是第二套公共 API。 |
| P0-06 单一数据源/BIS | QuerySpec/设计意图是事实；compiled refs/artifacts/receipts 是派生/回执；不双写。 |
| P0-07 契约唯一/公私边界 | 新 DTO 只进 `@luban-cad/shared`；bump + 双端同发布 + freeze/bundle；不出现并行 REST DTO；不写私有路径/源码/native 证据。 |
| P0-08 Fork/native 最小可追溯 | 本计划不新增 native/fork 改动；GS 不新增 native op；如后续需要，按 `docs/ITWINJS_CORE_MODIFICATIONS.md` 登记。 |
| P0-09 内核/求解器冻结与许可 | 不新增 native/许可面；ACIS 仅 Modeler + Polyhedra；Slvs/STEP/healing/TrueForm 边界不变；blocked 能力 fail-closed。 |
| P0-10 可撤销或 HITL | 写仍走标准事务；GS 写回 MS-only、stale 零写；不可逆操作 HITL；Q-7/预览零写。 |

1. **P0-04 先论证后编码**：每个切片必须对应已评审的 ADR/AIRR 与接口冻结；未签名 ADR
   **不得开始任何 coding（含 shared 契约/测试/Shadow）**；预研仅限不改产品行为/公共契约的
   文档/原型，并须有已批准 AIRR 或显式 Owner/ARB 例外。所有 coding gate 绑定更新后
   ADR-MAP-17..21 的 ARB 评审（RT-23）。
2. **P0-05 单一写管道**：Q-7 只读；N-4 只持久化 QuerySpec；GS 是 FeatureOp 内部求值接口，
   不是第二套公共建模 API；Manifest 不生成 op 种类。
3. **P0-06 单一事实源**：QuerySpec/设计意图是事实；compiled refs/artifacts/receipts 是派生/
   回执；不得双写。
4. **P0-07 契约唯一**：新 DTO 只进 `@luban-cad/shared`；bump + 双端同发布 + freeze/bundle；
   不出现并行 REST DTO；不静默 strip。
5. **P0-09 许可边界**：不新增 native/许可面；Slvs on-prem/STEP/healing 等仍 blocked。
6. **P0-10 可撤销/HITL**：写仍走标准事务；Q-7/GS 不得以“只读/缓存”名义绕过租约/ACL。
7. **证据诚实**：shared 单测/StandaloneDb/harness 不是产品/真栈/Gate 证据；触碰 iModel/RPC/
   schema/事务的改动必须有真栈计划与执行记录；未执行不写 PASS。

---

## 1. 依赖顺序与最小安全切片

```text
S-R0 ARB review of updated ADR-MAP-21（sketch reconciliation gate；见 Phase S）

J-00 single-journal authority + storage/transaction contract（ADR-MAP-09 CommandJournal is sole）
  └─► J-01 shared token/journal conformance
        （entry: ARB review of updated ADR-MAP-17/21 + ADR-MAP-09 clarification）
        └─► J-02 MS CommandJournal persistent authority + storage/transaction contract
              ├─► J-02a token acquisition read API
              │     （MS handshake; document/workspace/tenant; AG1 changesetId-only）
              └─► J-02b historyPosition read authority（same pinned revision as token）
                    └─► G-J0（Q-7 实现硬门）
                          ├─► Q-01 Q-7 shared DTO + RPC + version
                          │     （entry: ARB review of updated ADR-MAP-17 + G-J0 + J-02a）
                          │     └─► Q-02 contract tests/freeze/bundle
                          │           └─► Q-03 MS read-only handler (flag off)
                          │                 └─► Q-04 web read-only preflight
                          │                       └─► Q-05 Q-7 evidence
                          └─► N-01 shared cache/receipt + read/compiled gate
                                └─► N-02 schema ADR/private schema
                                      └─► N-03 migration dry-run/apply/verify/rollback
                                            └─► N-04 product write path
                                                  └─► N-05 fixtures/rollback evidence

S-R1 sketch CommandJournal projection（depends J-00/J-02）
  └─► S-R2 remove service undo/redo + standard undo integration plan
        └─► S-R3 S-01 downstream gate `sketch/output-unavailable` + fail-closed tests
              └─► S-R4 versioned migration hash + nominalSource + FNV re-migration/audit/rollback
                    └─► S-R5 shared designHash validator + SketchVertexRole adjudication + freeze
                          └─► S-R6 prototype disposition/acceptance
                                （private; product blocked until all above）

M-01 registryVersion/per-row contractHash/registryRootHash（可与 J/Q/N 并行；只依赖 registry/shared）
  └─► M-02 manifest schema v0/hash v2/S0（anchor 必须在 Q-01 interfaceVersion 定稿后固定）
        └─► M-03 generator S1 shadow diff
              └─► M-04 single-feature pilot S2
                    └─► M-05 shadow consumption S3
                          └─► M-06 enforce S4（仅 G1 后）

G-01 protocol gap closure (GSP-P0Q/P0/P1/P2/P3；含 gsProtocolVersion/resolverVersion)
  └─► G-02 in-MS same-interface conformance
        └─► G-03 same-host process pool / queues / kill / crash
              ├─► G-04 op-local QueryEngine（AG3）
              ├─► G-05 artifact store security（Security 门）
              └─► G-06 grayscale/rollback
R-01 paired release/freeze（release owner；本计划不执行）
```

**最小安全切片**：**J-00 + J-01 + J-02 + J-02a/J-02b（单一 CommandJournal、token 获取、
historyPosition 权威）**。理由：

- Q-7 的请求 DTO 要求真实 `sourceToken`/`historyPosition`；没有单一 CommandJournal 与
  MS 签发 token，只能用合成 token/第二 high-water，违反 Owner 决策、ADR-MAP-02/09 与
  ADR-MAP-17/21。
- journal/token 契约已在 shared 存在（`command.ts`/`gs-protocol.ts`），但只是 in-memory
  reference；先把“单一 journal 契约—持久权威—token 获取—只读校验”打通，风险最小、可独立
  验收、可回滚。
- 在 G-J0 关闭前，**Q-01 不得 merge/接线**；可以并行做文档/设计评审，不得写 RPC。
- J-00/J-01 的 entry gate 是 **ARB 对更新后 ADR-MAP-17/21 与 ADR-MAP-09 单一 journal
  澄清的评审**；未通过前不得编码（RT-23）。

**并行性**：

- Manifest S0/S1（M-01/M-02/M-03）可由独立小组并行启动；它不需要 Q-7/N-4/GS 的运行结果，
  但 S0 **不得冻结 1.88 anchor**：必须在 Q-01 的 `interfaceVersion` 定稿（提议 1.89.0）后
  固定 manifest `contractAnchor`/golden vectors；anchor 变化必须重生成 hash/vector（RT-30）。
  **enforce（M-06）必须等 G1**，且不得与 Q-7/N-4 打包批准。
- N-01/N-02 可在 Q-02 后并行；N-03/N-04 依赖 schema ADR/私有评审，不得越过 Q-7/N-4 的契约门。
- G-01 可在 Q-02/N-01 后并行设计；G-02 之后才涉及进程；G-04 依赖 Q-7/N-4 v2 契约与
  GSP-P0Q/GSP-P1；G-05 必须等 Security。
- Sketch reconciliation（S-R1..S-R6）可在 ADR-MAP-21 ARB 评审后与 J-02 并行；S-R6 的产品
  解除门必须等 S-R1..S-R5 全部落地。

---

## 2. 分步 WBS

### Phase J：单一 CommandJournal / token 获取 / historyPosition 权威（Q-7 前置门）

#### J-00 Single-journal authority + storage/transaction contract（docs/ARB）

| 项 | 内容 |
|---|---|
| 目标 | 记录并获 ARB 确认：ADR-MAP-09 `CommandJournal` 是唯一持久 journal/undo/序号权威；sketch `OpLogEntry` 只是投影/消费者，使用同一 `journalSeq`；Q-7 `sourceToken.journalSeq` 读取同一序列；无第二 high-water（Owner D-2026-12-07-06 RT-02/RT-03）。 |
| 公开文件 | `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`（澄清/附录，不改 Owner 状态）、ADR-MAP-17 §3.9、ADR-MAP-21 D-21.4。 |
| 不写 | 不写产品代码、不新增 RPC/schema；不改 Owner 决策。 |
| 测试/证据 | 文档评审记录；ARB 对单一权威/存储合同的确认；无代码。 |
| 退出 | **ARB entry gate**：J-01/J-02 与 Q-01 均须等待本项确认。 |
| 回滚 | 文档回退；无数据迁移。 |

#### J-01 Shared token/journal 契约 conformance（public）

| 项 | 内容 |
|---|---|
| 目标 | 证明现有 shared 契约满足 Q-7 前置：四字段 token、epoch 内单调、跨 epoch ancestry/fencing、undo/redo 只追加、idempotency/receipt 形状、historyPosition 可表达；补充 token acquisition/position 的纯 helper 契约（如有）。 |
| 公开文件 | `luban-cad/packages/shared/src/modeling/gs-protocol.test.ts`、`luban-cad/packages/shared/src/modeling/command.test.ts`；如需新 helper，提议 `modeling/source-token-authority.ts`（**待实现评审，不预设**）。 |
| 不写 | 不新增 RPC、不写 backend、不写 BIS、不做持久化。 |
| 测试/证据 | token 严格解析负例（缺字段/负 seq/未知 key/空串）；同 epoch `journalSeq` 比较；跨 epoch ancestry/fencing；undo/redo/rebase 不复用 seq；baseRevision 全等；idempotency 同键同载荷/不同载荷；historyPosition 同 revision/越界/old-token-new-position/current-token-old-position。 |
| 退出 | shared 测试 PASS；ARB 契约评审记录；**G-J0 未关闭**（还缺持久权威）。 |
| 回滚 | 纯测试/helper additive；删除 helper 或回退测试即可；无数据迁移。 |

#### J-02 MS CommandJournal 持久权威 + 存储/事务合同（private backend；类别级）

| 项 | 内容 |
|---|---|
| 目标 | MS 持久化 **ADR-MAP-09 `CommandJournal`** 的 head/events/idempotency；提供只读 token 校验与 historyPosition 查询；崩溃后可恢复；Q-7 可用真实 token。不得另建第二 journal/high-water。 |
| 存储/事务合同（RT-18，必须先书面定义） | 持久类/表/键/索引/schemaVersion；document/workspace/tenant scope；append/head/idempotency 的崩溃原子性；幂等键作用域与 payload-hash canonicalization；迁移；retention/GC；backup/restore；ACL/lease/fencing；到既有 OpLog/EDE 的映射；sketch projection 的同一 `journalSeq` 映射。 |
| 类别级改动 | 持久 journal 记录/head；幂等记录；只读 token 校验（四字段、epoch、ancestry/fencing）；historyPosition 读；与现有写租约/OpLog/FeatureOp 事务边界对齐；不新增公共 RPC。 |
| 公开文件 | 不新增；仅在 shared 需要时复用 `command.ts`/`gs-protocol.ts` 类型。 |
| 测试/证据 | StandaloneDb：token 持久/重启恢复/undo/redo/push/rebase/租约交接；超前/伪造/跨 epoch/跨文档负例；historyPosition 同 revision/可见性；零写校验；真栈 e2e（隔离栈）通过才可记 e2e。 |
| 退出 | **G-J0 关闭**：J-00 确认 + 存储/事务合同评审 + StandaloneDb + 真栈 + 恢复演练；不关闭任何 Gate/Stage。 |
| 回滚 | 停用新 token 权威消费；保留 journal 记录（append-only）；不得删除/重置 seq；不得恢复旧内存计数器作为产品路径；旧 reader 只读。 |

#### J-02a Token acquisition read API（MS handshake；private + shared contract）

| 项 | 内容 |
|---|---|
| 目标 | 按 ADR-MAP-17 §3.3.1 实现 MS 签发 `QuerySourceTokenRequestV2/ResponseV2`：绑定 document/workspace/tenant、AG1 仅 changesetId pin、跨文档/租户拒绝；载体为现有认证会话 **handshake**；不新增第二 RPC 方法（ADR-MAP-16 R2 additive 只读字段仅作备选且需 ARB 记录）。 |
| 测试/证据 | 签发/拒绝/过期；跨文档/跨 workspace/跨租户负例；`namedVersionId`/`changesetIndex` pin -> `query/unsupported-version-pin`；零写；审计脱敏。 |
| 退出 | J-02a 契约 + StandaloneDb/真栈证据；**仍属 G-J0**。 |
| 回滚 | 停用 handshake；旧 token 只读；无数据迁移。 |

#### J-02b historyPosition read authority

| 项 | 内容 |
|---|---|
| 目标 | 提供同一 pinned revision 的有序历史位置/行可见性查询；token/position 同 revision 校验；undo/redo/reorder/push/rebase/copy/fork 行为按 ADR-MAP-17 §3.3 规则 6；Query Variable 历史行未落地时返回 `unsupported(variable-not-ready)`。 |
| 测试/证据 | old token + new position；current token + old position；越界/前向；变量 forward/cycle/unknown/multiple；跨 epoch；零写。 |
| 退出 | **仍属 G-J0**；Q-01 前必须完成。 |
| 回滚 | 停用位置消费；保留 journal 只读；不伪造历史行。 |

> **G-J0 未关闭前**：Q-01 不得 merge/接线；Q-7 不得用合成 token；不得宣称 Q-7 可实施。
> Q-01 的 entry gate = ARB 对更新后 ADR-MAP-17 的评审 + G-J0 + J-02a。

---

### Phase S：Sketch v2 reconciliation（ADR-MAP-21；产品解除门）

> **Entry gate S-R0**：更新后的 ADR-MAP-21 经 ARB 评审；在此之前 S-R1..S-R6 均不得编码。
> 该工作流不改变 G0/G1/Stage；私有 prototype 在产品解除门前 blocked from product use。

#### S-R1 Single CommandJournal projection（private backend；类别级）

| 项 | 内容 |
|---|---|
| 目标 | sketch `OpLogEntry` 条目改为 ADR-MAP-09 `CommandJournal` 的投影/消费者；同一 `journalSeq`；无第二 high-water/undo 游标；`payloadSchemaVersion` + strict unknown-key。 |
| 依赖 | J-00/J-02（单一 journal 权威与存储合同）；ADR-MAP-21 ARB。 |
| 测试/证据 | sketch write -> CommandJournal event；Q-7 token 看到同一 seq；projection 可从 journal 重建；无第二序号。 |
| 退出 | **S-R1 证据**；产品写入口仍关。 |
| 回滚 | 停用 projection 消费；保留 CommandJournal 只读；不删历史。 |

#### S-R2 Remove service undo/redo + standard undo integration

| 项 | 内容 |
|---|---|
| 目标 | 删除原型服务级 undo/redo；用户 undo 只走 `BriefcaseTxns`/标准工具；仅保留内部 replay/compensation test helper；证明一组 undo 一个用户可见单元、journal 只追加/重锚。 |
| 测试/证据 | 无服务 undo API；标准 undo 后 base 不复活；CommandJournal 不回退/不重用 seq；未接产品前标 Not run。 |
| 退出 | **S-R2 证据**；ADR-MAP-21 D-21.4 一致。 |
| 回滚 | 移除 helper；不恢复第二 undo。 |

#### S-R3 S-01 downstream gate（hard）

| 项 | 内容 |
|---|---|
| 目标 | 在 MS FeatureOp/evaluator 边界实现 `paramsVersion=2` 且无有效 v2 `SketchOutput` -> `sketch/output-unavailable` + 零写；不得 legacy fallback/partial。 |
| 测试/证据 | v2 无 output/output 无效 -> fail-closed + 零写；有效 output 分支标 Not run；UI 不能绕过。 |
| 退出 | **S-R3 证据**；未实现前 v2 设计不得进入可下游消费文档。 |
| 回滚 | 关闭 v2 设计写；保留只读；下游保持 fail-closed。 |

#### S-R4 Versioned migration hash + nominalSource

| 项 | 内容 |
|---|---|
| 目标 | `legacy-params-v1:<sha256\|fnv1a>:<hex>`；双读；新迁移只写 SHA-256；保留 `nominalSource:"legacySolvedSnapshot"`；FNV 行重迁移/审计/回滚；B0/P2 更新记录。 |
| 测试/证据 | sha256/fnv1a/无算法标记；重迁移幂等/报告/回滚；读时不得静默 re-hash；`nominalSource` 断言。 |
| 退出 | **S-R4 证据**；未演练前只允许双读。 |
| 回滚 | 保留旧 hash/旧只读快照；不 downgrade 设计。 |

#### S-R5 Shared designHash validator + SketchVertexRole

| 项 | 内容 |
|---|---|
| 目标 | shared `v2-fields.ts` `designHash` 收紧为 `^sha256:[0-9a-f]{64}$`，同 PR 更新 X-31/`rpc-validator-freeze.json`；`SketchVertexRole` canonical v2 union = `sketch-ir.ts` 严格联合，identity 同名类型 alias/rename；`INTERFACE-FREEZE-MATRIX`/modeling freeze 同 PR。 |
| 测试/证据 | validator 正/负例；角色往返负例；top-level 导出解析正确；freeze/bundle 通过。 |
| 退出 | **S-R5 证据**；未完成前不得发布 sketch RPC。 |
| 回滚 | 回退 shared/freeze；保留旧只读；不删除已写设计。 |

#### S-R6 Prototype disposition / acceptance

| 项 | 内容 |
|---|---|
| 目标 | 私有 StandaloneDb prototype 保持 uncommitted、非产品；只有在 S-R1..S-R5 落地 + ARB 接受后才可讨论合并/接线。 |
| 证据 | 产品禁用门检查清单；无“implemented/approved”公开声明；公共 B0 状态一致。 |
| 退出 | **S-R6 记录**；不关闭 Gate/Stage/release。 |
| 回滚 | 删除/停用 prototype；保留文档与测试计划。 |

---

### Phase Q：Q-7 只读 RPC

#### Q-01 Shared DTO + RPC 方法 + 版本（public）

| 项 | 内容 |
|---|---|
| 目标 | 按 ADR-MAP-17 §3 添加 `QueryResolveRequestV2`/`QueryResolveResponseV2`/limits/error-code 与唯一方法 `resolveQuerySpec`；bump `interfaceVersion` 1.88.0 → 1.89.0（CCB 最终定）。**前置：ARB 评审更新后的 ADR-MAP-17 + G-J0 + J-02a**；仅 `changesetId` pin；`historyPosition` 必须与 token 同 revision；Q-7 只读、零写。 |
| 公开文件 | 提议新增 `luban-cad/packages/shared/src/modeling/query-resolve.ts`；`src/modeling/query-v2.ts`（复用类型，不复制）；`src/rpc/LubanFeatureRpcInterface.ts`；`src/rpc/LubanFeatureRpcInterface.test.ts`；`src/index.ts`；必要时 `src/rpc/v2-fields.ts`/test（X-31 freeze gate）。 |
| 不写 | 不新增第二方法/第二接口/第二套 DTO；不改现有方法签名；不写 backend/web。 |
| 测试/证据 | legacy 方法键集不变；新方法存在；`interfaceVersion=1.89.0`；request/response strict parser 正/负例；unknown key/high version/scope mismatch/token invalid；`preview:` 被拒绝；resolved 时 bindings 恰好一条/失败态无 partial；digest 由 shared 计算；`compiled` 不出现于 Q-7 响应；Q7-T13/T14（old token+new position / current token+old position）、Q7-T15（跨文档 token）、Q7-T16（变量 forward/cycle/unknown/multiple）；`namedVersionId`/`changesetIndex` -> `query/unsupported-version-pin`。 |
| 冻结/发布 | `contract-freeze.json`、`docs/contracts/contract-bundle.json`、`modeling-contract-freeze.json`（若导出面变化）、`INTERFACE-FREEZE-MATRIX.md` 同 PR；clean bundle 发布前重生成；不得单独 `--update`。 |
| 退出 | shared 测试 + `check-contract-freeze`/`check-contract-bundle` PASS；**不是实现完成/不是发布**。 |
| 回滚 | 回退方法/DTO/版本，重生成 freeze/bundle；无数据迁移；保留 journal/token。 |

#### Q-02 Q-7 契约证据与配对准备（public）

| 项 | 内容 |
|---|---|
| 目标 | 补齐 Q7-T01..T09 的 shared/契约证据；准备 backend/web 的配对发布清单。 |
| 公开文件 | shared 测试；`docs/architecture/INTERFACE-FREEZE-MATRIX.md`；必要时 `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md` 修订注记（Q-7 单方法例外）。 |
| 测试/证据 | Q7-T01..T09；无真栈时标 Not run；不得把 shared 测试当 e2e。 |
| 退出 | 契约证据齐；后端/前端 PR 链接；不发布。 |
| 回滚 | 同 Q-01。 |

#### Q-03 MS 只读 handler（private backend；类别级）

| 项 | 内容 |
|---|---|
| 目标 | 实现 `resolveQuerySpec` 的 MS handler：ACL/scope、持久 token 校验、historyPosition、MS resolver、bindings/digest、limits、零写、稳定错误码；默认 feature flag off。 |
| 类别级改动 | RPC handler 注册；文档锚点 resolver；域分类（op-local/mixed -> unsupported）；limits/rate/backpressure；审计/日志脱敏；不调用 GS；不写 cache。 |
| 测试/证据 | StandaloneDb：Q7-T02/T03/T06/T07/T08/T09/T13/T14/T16；真栈：Q7-T10..T12/T15（MS + Hub + Postgres/Azurite）；负例零写；ACL/租约不绕过；token 获取/绑定 handshake；Q-4 数值未批准时不对产品开放。 |
| 退出 | **G-Q7-B**：handler + StandaloneDb + 真栈 + 安全/限流评审；不关闭任何 Gate/Stage。 |
| 回滚 | feature flag off；回退 handler/方法；保留 journal/token；无数据迁移。 |

#### Q-04 Web 只读消费（public web）

| 项 | 内容 |
|---|---|
| 目标 | Part Studio 选择/预检只读消费 `resolveQuerySpec`；显示 diagnostics；不持久化 preview；commit 仍走 FeatureOp 重解析。 |
| 公开文件 | `luban-cad/apps/web/src/modules/part-studio/**`（selection/preflight 组件；**确切文件待 UI 设计评审**）；必须使用 `store.canvas.selection` 作为唯一选择权威；不新增第二套选择/预览状态。 |
| 测试/证据 | web 单测 + 真栈 e2e；preview 零写；commit 不复用 preview；旧 UI 零回归；jsdom-only 不算完成。 |
| 退出 | **G-Q7-W**：web 只读消费 + 真栈 + 旧客户端兼容；feature flag off/可灰度。 |
| 回滚 | 关闭入口/feature flag；保留 RPC 只读；不改设计数据。 |

#### Q-05 Q-7 证据与关闭条件

| 项 | 内容 |
|---|---|
| 目标 | 汇总 Q-7 证据，记录未关闭项（Q-4 数值、真栈矩阵、旧客户端组合、Security）。 |
| 退出条件（建议） | ADR/AIRR 批准 + shared RPC/DTO 版本 + freeze/bundle + backend handler + web 只读 + StandaloneDb/真栈 + Q-4 上限 Owner 批准；**不关闭任何 Gate/Stage**。 |
| 不宣称 | 不宣称 Q-7 产品可用/已发布；不宣称 Selection UI/QueryEngine 已完成。 |

---

### Phase N：N-4 Query 持久化 / cache / receipt

#### N-01 Shared cache/receipt + `compiled` 写门（public）

| 项 | 内容 |
|---|---|
| 目标 | 按 ADR-MAP-18：读路径只取 spec/scope，持久 `compiled` 显式忽略 + 诊断 `query/compiled-cache-ignored`，不喂 `parseSelectionInputV2`、不静默 strip；禁止客户端 compiled 投影到 `LubanCAD.Cache`；cache 只来自服务端 compile；receipt 只存 digest/ID。 |
| 公开文件 | `src/modeling/query-v2.ts`（`compiled` 注释/读路径 ignore helper；不改 parser 兼容）；可选 `src/modeling/query-cache.ts`（**路径待实现评审**）；`query-v2.test.ts`；`src/modeling/version-gate.ts`（复用）；`identity-v2.ts`/`history-contract.ts`（OutputRef companion 复用）；`modeling-contract-freeze.json`（若语义/导出变化，同 PR）。 |
| 测试/证据 | N4-T01/T03/T06/T07/T12/T13/T15 的 shared 部分；compiled 不进入设计行；读路径不因持久 compiled 失败且不返回它；客户端 compiled 不写 Cache；cache 不匹配丢弃重算；无 stale fallback；旧 payload 可读。 |
| 退出 | shared 写门/测试 PASS；ADR-MAP-06 修订文本评审；不写 schema。 |
| 回滚 | additive helper 回退；保留 parser 兼容；无数据迁移。 |

#### N-02 Schema ADR + 私有 schema（private；类别级）

| 项 | 内容 |
|---|---|
| 目标 | 独立 Query schema 版本线（暂定 1.0.5，最终 schema ADR）；`QueryCompiledCache`/`EvalReceipt` digest/`TopologyIdMapRecord` 类别；reader/writer 门；Cache 可丢弃；Receipts append-only。 |
| 测试/证据 | N4-T02/T03/T06/T10/T11；1.0.4/1.0.5 隔离；pre-M3 1.0.4 recreate-only；writer/reader 门；旧 fixture。 |
| 退出 | **G-N4-S**：schema ADR + 私有 schema 评审 + StandaloneDb；不写产品数据。 |
| 回滚 | schema 变更前 dry-run；保留 1.0.4 reader；无 downgrade；cache 可丢弃。 |

#### N-03 迁移 dry-run/apply/verify/rollback（private；类别级）

| 项 | 内容 |
|---|---|
| 目标 | 唯一映射迁移；一次性 nodeId；文档写者门；报告；零写失败；幂等；旧 fixture。 |
| 测试/证据 | N4-T04/T05/T08/T09；迁移报告可回放；失败零写；旧 fixture 全读；pre-M3 1.0.4 recreate-only。 |
| 退出 | **G-N4-M**：迁移演练 + 回滚演练 + 真栈；不批量改写旧文档。 |
| 回滚 | 关闭 v2 写；旧 reader 只读；v2 记录只读；cache 丢弃；无 schema downgrade。 |

#### N-04 产品写路径（private；类别级）

| 项 | 内容 |
|---|---|
| 目标 | Feature/Sketch/Variable 持久 QuerySpec；compiled cache-only；EvalReceipt digest；写者门同事务；feature flag off/可灰度。 |
| 测试/证据 | N4-T01..T11；真栈冷开/undo/redo/copy/fork；0 silent retarget；写回重查。 |
| 退出 | **G-N4-P**：产品写路径 + 真栈 + 回滚；不关闭 Gate。 |
| 回滚 | 关闭 v2 写；旧 reader 只读；保留已迁移记录；不删除 journal/receipt。 |

#### N-05 旧 fixture/回滚证据

| 项 | 内容 |
|---|---|
| 目标 | 汇总 1.0.2/1.0.3/1.0.4/1.0.5、旧数组/BodyRef/FilletEdgeRef/regions/旧 QuerySpec/旧 compiled 的 fixture 与报告。 |
| 退出 |  fixture/演练记录齐；未执行标 Not run；不宣称 N-4 完成。 |

---

### Phase M：Feature Manifest（Shadow 先行）

#### M-01 Registry `registryVersion` + per-row `contractHash`（public）

| 项 | 内容 |
|---|---|
| 目标 | 按 ADR-MAP-20 §5.3：registry 新增 `registryVersion`；每行新增/重算 `contractHash`；`registryRootHash` 由 validator/generator 对全部 122 非 X 行计算（X 行按需 `familyXRootHash`）；schemaVersion 可能 bump（提议 2）；validator 同步；不改变 122 行语义/对账状态。 |
| 公开文件 | `docs/parity/part-studio-interface-registry.json`、`part-studio-interface-registry.schema.json`、`validate-registry.mjs`、`part-studio-interface-needs-review.json`（仅结构扩展）。 |
| 测试/证据 | MF-T13/T14/T17；registryVersion evidence-only 不 bump；contractHash/registryRootHash 重算稳定；非 21 行变化可检测；126 行仍 122 非 X + 4 X；reconciliation 仍 unreconciled；`--expect 122` 仍后置。 |
| 退出 | registry validator PASS；ARB 确认 `registryVersion` 格式与 contractHash 算法；不冻结 122。 |
| 回滚 | 回退 registry schema/字段；保留旧 JSON；不删除证据；不改变 reconciliation。 |

#### M-02 Manifest schema v0 / hash v2 / S0（public）

| 项 | 内容 |
|---|---|
| 目标 | 冻结 `FeatureManifestSet` schema/16 字段/`source` 形状；`hashNormalization v2` + `v2-shadow`/`v2-enforce` two vectors；`sketchManifest` 纳入 hash；`registryRootHash` 进入 contractAnchor；overlay file/owner/freeze 规则；人工评审 21 条；S0 不生成产品文件。**anchor 必须在 Q-01 `interfaceVersion` 定稿后固定；不得先冻结 1.88。** |
| 公开文件 | `docs/architecture/FEATURE-MANIFEST-V0.md`（Proposed 修订）、`docs/architecture/ADR-G2-01-feature-manifest.md`（§8 修订提案）、`docs/architecture/ADR-MAP-20-...`；shared 生成物路径暂定（**本切片先不创建**）；CI vector 测试脚本（路径待定）；`contract-freeze.schemaVersion`/compat reader 计划。 |
| 测试/证据 | MF-T01（v2 vectors，S0/S4 固定）、MF-T02、MF-T06、MF-T15/T16/T17/T18/T19/T20；**不得使用 v1 golden vector**；schema/字段/overlay 评审记录。 |
| 退出 | **S0/ARB**：manifest schema/`source`/hash v2/two vectors/sketchManifest/registryRootHash/overlay 评审通过；21 条人工评审；不冻结产品。 |
| 回滚 | 删除临时 schema/vector；不生成产品文件；旧手写面不变。 |

#### M-03 Generator S1 shadow diff（public scripts/shared）

| 项 | 内容 |
|---|---|
| 目标 | 生成到临时目录；与手写面 diff；不消费；GENERATED 头；确定性；CI 漂移门。 |
| 公开文件 | 生成器（路径待 ARB，提议 `scripts/` 或 shared 内部脚本）；`docs/parity/validate-registry.mjs`；CI 配置（同 PR）；shared 临时生成目录（不 check-in 产品文件）。 |
| 测试/证据 | MF-T02/T03/T08；同输入同字节/hash；diff 可解释；旧类型零回归；生成物不手改。 |
| 退出 | **S1**：shadow diff 通过；`FEATURE_MANIFEST_MODE=off` 默认；不消费。 |
| 回滚 | 删除生成物；开关 off；不改手写面。 |

#### M-04 Single-feature pilot S2（public/shared/web）

| 项 | 内容 |
|---|---|
| 目标 | 选一个简单特征（extrude blind 或 hole）由 manifest 驱动表单/DSL/AI spec；对拍旧 UI；无回归。 |
| 公开文件 | shared 生成物（pilot 范围）；`apps/web` 对应表单/DSL/AI 入口；测试。 |
| 测试/证据 | MF-T09；DSL 往返；form 元数据一致；旧 UI 零回归；不改变 21/122 冻结。 |
| 退出 | **S2**：pilot 通过；开关可回退；不 enforce。 |
| 回滚 | 切回旧 UI/手写面；删除 pilot 生成物。 |

#### M-05 Shadow consumption S3

| 项 | 内容 |
|---|---|
| 目标 | 开关选择生成物/手写物；shadow 记录差异；不阻断。 |
| 测试/证据 | MF-T04/T05/T10；差异可解释；无第二事实源；旧 fixture 可读。 |
| 退出 | **S3**：shadow consumption 证据；准备 enforce 清单；G1 未过不得 enforce。 |
| 回滚 | 回 off；不删旧源。 |

#### M-06 Enforce/freeze S4（仅 G1 后）

| 项 | 内容 |
|---|---|
| 目标 | 生成物成为唯一来源；握手 enforce；ARB 签字；G2 冻结记录。 |
| 前置 | **G1 + S-G2-01 + ARB/Owner + 21/21 frozen + NR 裁决 + Security（如适用）**；package/interface version 对齐机制。 |
| 测试/证据 | MF-T01/T02/T05/T07/T11/T12/T15；enforce 写拒绝/只读窗口；release manifest 同值；无第二冻结位置。 |
| 退出 | **S4**：Enforce 记录；**不关闭 Gate/Stage**；无 release 声明。 |
| 回滚 | 各开关回 shadow/off；保留旧源；不删 manifest/证据。 |

---

### Phase G：GeometryService（最后）

#### G-01 Shared 协议缺口关闭（GSP-P0/P1/P2/P3）

| 项 | 内容 |
|---|---|
| 目标 | 按 ADR-MAP-19 §4.4：严格 query 完整性（GSP-P0Q：`GsQueryNodeV2` + QuerySpecV2、reject unknown keys、重算 queryHash、digest over payload）；完整 GeometryOp SPI（GSP-P0）；v1/v2 anchor binding 对齐 + `gsProtocolVersion`/`resolverVersion`（GSP-P1）；确认 materializedParams/idempotency 归属（GSP-P2/P3）；不定义第三协议。 |
| 公开文件 | `src/modeling/gs-protocol.ts`/test；`query-v2.ts`；`command.ts`；`query.ts`；`docs/architecture/ADR-MAP-19...`；`docs/architecture/ADR-MAP-02...`（附录记录，不改语义）；如需新 op 契约，additive 版本化。 |
| 测试/证据 | GS-T12/T13/T16/T17；恰好一个 family/digest 算法；严格 query payload；`gsProtocolVersion`/`resolverVersion` echo；writeback/verify 复用；不静默重解释 v1。 |
| 退出 | **G-GS-0**：ARB + shared 契约；不启动进程。 |
| 回滚 | 回退 additive 字段/协议；保留 v1 只读；不产生数据。 |

#### G-02 In-MS same-interface conformance（private MS；类别级）

| 项 | 内容 |
|---|---|
| 目标 | 在 MS 进程内实现与 GS 相同的 `EvalRequest`/`ArtifactManifest` 语义；不跨进程；验证 provenance/id-map/writeback/预算/失败路径。 |
| 测试/证据 | GS-T01/T02/T06/T07/T08/T09/T11/T15（in-MS 部分）；同 conformance corpus；无回调；in-MS 不是终态。 |
| 退出 | **G-GS-1**：in-MS conformance 通过；ARB 确认后才可进入进程池。 |
| 回滚 | feature flag off；回退 in-MS 模块；无数据迁移。 |

#### G-03 Same-host process pool / queues / kill / crash

| 项 | 内容 |
|---|---|
| 目标 | 同机 GS 进程池；typed IPC；有界队列/queued deadline/优先级；kill worker 硬超时；watchdog/backoff；本地 CAS；MS 唯一写回。 |
| 测试/证据 | GS-T03/T04/T05/T06/T10/T11/T15；crash/timeout/backpressure；host/其他会话存活；零写；Security 预评审（进程沙箱/IPC/凭据）。 |
| 退出 | **G-GS-2**：真栈 + crash/timeout/backpressure；不宣称所有 SEH 隔离。 |
| 回滚 | 回 in-MS 同接口；关闭进程池；保留 artifact 本地 CAS。 |

#### G-04 op-local QueryEngine（AG3）

| 项 | 内容 |
|---|---|
| 目标 | GS 在 GeometryContext/id-map 内求值 op-local；无 MS 回调；双 op 用例；id-map candidates；MS 分配 ID。 |
| 测试/证据 | GS-T01/T07/T12/T15；op2 查询 op1；缺失/重复/hash 不符 fail-closed；无 head/nearest。 |
| 退出 | **G-GS-3**：双 op + 无回调 + id-map 真栈；不宣称全部 op 已支持。 |
| 回滚 | 返回 unsupported；关闭 op-local；不改变文档数据。 |

#### G-05 Artifact store security（Security 门）

| 项 | 内容 |
|---|---|
| 目标 | tenant/workspace 隔离、ACL/PEP、加密、保留/GC、审计、跨租户 deny；本地 CAS → Hub 对象存储；Security 签字。 |
| 前置 | **Security 评审签字（ADR-MAP-19 §8）**；无签字不得接触客户几何。 |
| 测试/证据 | GS-T14；跨租户 deny；误删防护/恢复；审计；加密/密钥轮换；GC pin。 |
| 退出 | **G-GS-4**：Security 签字 + 真栈；不宣称合规/驻留已满足。 |
| 回滚 | 回本地 CAS；关闭 Hub store；保留 artifact 引用；不删可达。 |

#### G-06 Grayscale / rollback

| 项 | 内容 |
|---|---|
| 目标 | 按 feature family 灰度；可回退 in-MS；无第二执行权威；AT-12/S-4 数值批准后才放量。 |
| 测试/证据 | GS-T15；同 corpus 双跑一致；rollback 演练；p50/p95/bytes 实测；未批准不对产品开放。 |
| 退出 | **G-GS-5**：灰度证据；不关闭 Gate/Stage；无 release。 |
| 回滚 | 关闭 family/进程池；回 in-MS；保留 journal/artifact 只读。 |

---

### Phase R：配对发布 / freeze（release owner；本计划不执行）

| 项 | 内容 |
|---|---|
| 目标 | shared → backend → web 同批；clean bundle；release manifest；provenance；verify-stack。 |
| 前置 | ARB/Security 所需签字；Q-4/S-4/AT-12 数值；G1（manifest enforce）；配对 PR。 |
| 证据 | `check-contract-freeze`/`check-contract-bundle --mode release`；release manifest 记录 interfaceVersion/manifestHash/sharedPackageVersion/source commit/artifact digest；真栈。 |
| 不宣称 | 本计划不执行 release；不宣称发布/Gate/Stage；release owner 执行。 |

---

## 3. 公开文件/包影响地图（实现前复核）

| 包/文件 | 涉及切片 | 说明 |
|---|---|---|
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | Q-01/N-01 | 复用 spec/resolution/bindings；`compiled` 写门；不新增第二 DTO |
| `luban-cad/packages/shared/src/modeling/query-resolve.ts`（提议） | Q-01/J-02a | Q-7 request/response envelope/limits/error codes + `QuerySourceTokenRequestV2/ResponseV2`（token handshake）；路径待实现评审 |
| `luban-cad/packages/shared/src/modeling/gs-protocol.ts` | G-01 | EvalRequest/ArtifactManifest/writeback/CAS；GSP-P0Q/P0/P1；`gsProtocolVersion`/`resolverVersion` |
| `luban-cad/packages/shared/src/modeling/command.ts` | J-00/J-01/J-02/G-01 | 单一 CommandJournal/token/idempotency 契约；GSP-P3 |
| `luban-cad/packages/shared/src/modeling/source-token-authority.ts`（提议） | J-01 | token/position 纯 helper；路径待实现评审；不得新增第二 token 形状 |
| `luban-cad/packages/shared/src/modeling/sketch-ir.ts` / `rpc/v2-fields.ts` / `rpc/rpc-validator-freeze.json` | S-R5 | canonical v2 role union；`designHash` strict validator；X-31/freeze 同 PR |
| `luban-cad/packages/shared/src/modeling/query-engine.ts` | G-01/G-04 | 合成参考执行器；不是产品 runtime |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | Q-01 | 唯一新方法；版本 bump |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.test.ts` | Q-01/Q-02 | legacy 键集/新方法/负例 |
| `luban-cad/packages/shared/src/index.ts` | Q-01/N-01/M-01/J-02a/S-R5 | 导出面；role/validator 裁定后更新 |
| `modeling-contract-freeze.json` / `scripts/check-modeling-freeze.mjs` | Q-01/N-01/G-01/J-01/S-R5 | 任何 shared modeling 导出/语义变化必须同 PR 更新 modeling freeze（RT-19）；未更新即 CI 红 |
| `luban-cad/packages/shared/src/opDsl.ts`/test | M-03/M-04 | 21/21 FEATURE_TYPES；生成/校验 |
| `luban-cad/packages/shared/src/generated/feature-manifest.json`（暂定） | M-03/M-04 | checked-in generated artifact；本计划不创建 |
| `luban-cad/apps/web/src/modules/part-studio/**` | Q-04/M-04 | 只读选择/预检、pilot form/DSL；唯一选择权威 `store.canvas.selection` |
| `docs/parity/part-studio-interface-registry.json`/schema/validator | M-01 | registryVersion/contractHash；不改变 122 对账 |
| `docs/parity/part-studio-interface-needs-review.json` | M-01/M-06 | NR 裁决记录 |
| `docs/architecture/{ADR-G2-01,FEATURE-MANIFEST-V0}.md` | M-02 | 修订提案；仍 Proposed |
| `docs/architecture/{INTERFACE-FREEZE-MATRIX,contract-freeze.json,docs/contracts/contract-bundle.json}` | Q-01/M-02/R-01 | 版本/冻结/bundle；manifest 段 + schemaVersion bump；同 PR；clean bundle |
| `scripts/check-contract-freeze.mjs` | Q-01/M-02/R-01 | manifest 段扩展 + compat reader 必须与 manifest 段同 PR（不是独立 PR）；不得第二冻结位置 |
| `scripts/map-harness/` | J/Q/N/G | 合成 corpus；不是产品证据 |
| 私有 backend/schema/GS | J-02/Q-03/N-02/N-03/N-04/G-02..G-06 | 只类别级；公开仓不写路径/源码/native 证据 |
| 私有 sketch v2 prototype（S-R1..S-R6） | S | 只类别级；StandaloneDb-only；uncommitted prototype；产品禁用门；不写路径/源码/native 证据 |

---

## 4. 测试/证据阶梯

```text
shared 单测/契约 + contract/modeling freeze + X-31 validator freeze
  → StandaloneDb fixture（类别级）
    → 真栈 e2e（MS + Hub + Postgres/Azurite）
      → 迁移/回滚演练
        → crash/timeout/backpressure 演练
          → Security/性能演练
            → Owner/ARB 评审
```

- 每一级都必须能独立失败；不得用上一级“看起来通过”替代下一级。
- 任何 shared 导出/语义变化未同 PR 更新 `modeling-contract-freeze.json`/X-31 -> 视为未
  完成（RT-19）；freeze/bundle 不是可选附加项。
- 未执行 case 保持 Not run；不写 PASS；不伪造证据。
- jsdom-only/shared harness 不算真栈；不得据此宣称完成（P1-06）。
- 证据指针放公开可复核的类别级记录；私有证据只记受控指针，不写路径/源码/native 细节。

---

## 5. 迁移/回滚摘要

| 切片 | 迁移 | 回滚 |
|---|---|---|
| J | 无数据迁移；单一 ADR-MAP-09 CommandJournal append-only；token 获取只读 | 停用新 token 权威消费；保留 journal；不复用 seq；不得恢复第二 high-water |
| Q | 无数据迁移 | feature flag off；回退 RPC/版本/freeze/bundle；保留 journal/token |
| N | 唯一映射迁移；一次性 nodeId；dry-run/apply/verify/rollback；无 downgrade | 关闭 v2 写；旧 reader 只读；cache 丢弃；保留已迁移记录 |
| S | 版本化迁移哈希（`legacy-params-v1:<sha256\|fnv1a>:<hex>`）；FNV 重迁移/审计/回滚；不改 EC schema | 停用 sketch v2 写；保留只读设计/旧 hash；不 downgrade；不恢复服务级 undo |
| M | 无数据迁移；生成物 shadow/off；不批量改 params | 开关回 shadow/off；保留旧源；不删 manifest/证据 |
| G | 无文档数据迁移；artifact CAS 可丢弃/可达 pin；不删可达 | 回 in-MS；关闭进程池/Hub store；保留 journal/artifact 只读 |
| R | release manifest/provenance | 不适用（release owner 流程）；不得伪造版本/hash |

**统一规则**：失败零写；已提交记录保留；不删历史/不复用序号/不降级已写 schema；旧 fixture
必须可读；不得把“回滚”伪装成“未发生”。

---

## 6. 必须等待 ARB / Security / 配对发布的事项

### 6.1 ARB（未签前**不得开始任何 coding**；不存在 shared/Shadow 例外）

- ADR-MAP-17（Q-7）、ADR-MAP-18（N-4）、ADR-MAP-19（GS）、ADR-MAP-20（Manifest）、
  **ADR-MAP-21（Sketch reconciliation）**更新后的文本本身；
- **ADR-MAP-09 单一 journal 澄清 / J-00**（sketch OpLog 是 CommandJournal 投影；
  Q-7 token/seq 同序列；无第二 high-water）；
- **ADR-MAP-17 token 获取 handshake + historyPosition 同 revision**（J-02a/J-02b）；
- ADR-MAP-16 §2.4 的 Q-7 单方法例外修订；
- ADR-MAP-06 §2.1/§2.3/§5.4 的 cache-only 修订；
- **ADR-MAP-02 附录**（`materializedParams` op-record-owned；RT-11）；
- ADR-G2-01 的 MF-A 分层修订；FEATURE-MANIFEST-V0 的 16 字段/hash v2/握手；
- registry `registryVersion` 格式、per-row `contractHash`/`registryRootHash` 算法、
  registry schemaVersion bump；
- manifest `source` 精确形状、`hashNormalization v2`、`v2-shadow`/`v2-enforce` vectors、
  `sketchManifest` hash 覆盖、overlay 合同；
- GSP-P0Q（严格 query）、GSP-P0（GeometryOp SPI）、GSP-P1（family/gsProtocolVersion/
  resolverVersion）、GSP-P2/P3 归属；
- Sketch S-R1..S-R6（单一 journal 投影、删除服务 undo、S-01 下游门、版本化迁移哈希、
  shared validator/role）；
- Q-4/S-4/AT-12 数值（限流/队列/并发/deadline/p50/p95/bytes）；
- manifest enforce 需 G1 + S-G2-01 + ARB/Owner。

> **所有 coding gate 均以更新后 ADR 的 ARB 评审为 entry**；评审前只能做文档/不改产品行为
> 与公共契约的原型（且需已批准 AIRR/例外）。

### 6.2 Security（未签前不得接触客户几何/不得接线 artifact store）

- GS artifact store tenant/workspace 隔离、ACL/PEP、加密、保留/GC、审计、跨租户 deny；
- GS 进程沙箱/Job Object/IPC 鉴权/worker 不继承凭据；
- Q-7 读 ACL/限流/payload/错误脱敏；
- manifest 生成物供应链/完整性（如适用）；
- 迁移报告/日志的敏感数据边界。

### 6.3 配对发布（本计划不执行）

- shared → backend → web 同批；PR 互链；
- `contract-freeze.json`/contract bundle/`INTERFACE-FREEZE-MATRIX.md` 同 PR；clean bundle；
- release manifest 记录 interfaceVersion/manifestHash/sharedPackageVersion/source commit/
  artifact digest；provenance 可查；
- `verify-stack` 全绿；release owner 执行；本计划不 commit/push/publish。

### 6.4 其他门

- **G1**：manifest enforce（S4）不得早于 G1 + S-G2-01；G1 未过只能 shadow/off。
- **G-J0**：Q-7 实现前置；包含单一 CommandJournal、token 获取、historyPosition；
  未关闭不得写 Q-7 RPC。
- **S-01 / RT-02..05**：sketch 产品化前必须完成 `sketch/output-unavailable` 下游门、
  单一 journal 投影、删除服务 undo、版本化迁移哈希；未完成不得接 RPC/Web/真栈。
- **Q-4/S-4/AT-12**：Q-7 限流/GS 预算；未批准不对产品开放。
- **GSP-P0Q/P0/P1**：GS 消费严格 query/21 特征/v2 Query 前必须关闭；v1/v2 不混用。
- **Legal**：Slvs/GPL/STEP/healing/TrueForm 边界不因本计划改变；仍 blocked。

---

## 7. 明确非声明（Non-claims）

- 本计划不写产品代码、不 commit/push/staging、不发布；
- 不宣称 Q-7/N-4/GS/Manifest/Sketch 已批准/已实现/已接线/已冻结/已发布；
- 不宣称更新后的 ADR-MAP-17..21 已获 ARB 批准；所有 coding gate 仍待评审；
- 不宣称 sketch prototype 可产品使用、S-01 下游门已实现或单一 CommandJournal 已落地；
- 不宣称 ARB/Security/Legal 已签；不宣称 Owner 方向批准等于实现授权；
- 不宣称 G0/G1/G2/G3/Stage 1 状态变化；不宣称任何 Gate/Stage 关闭；
- 不宣称 Q-4/S-4/AT-12 数值已批准或性能达标；
- 不宣称 122 registry 已 reconciled、21/21 manifest 已生成、NR-001..010 已裁决；
- 不宣称 GS 进程池/artifact store/op-local/写回已实现或 crash 隔离覆盖所有 SEH；
- 不宣称 shared/StandaloneDb/harness 是产品/真栈/Gate 证据；
- 不宣称本计划是排期承诺或跨团队资源承诺。

---

## 8. 第一 coding slice（仅在 ARB 评审更新后 ADR 后执行）

**Slice J-00 + J-01 + J-02 + J-02a/J-02b（单一 CommandJournal、token 获取、historyPosition）**

0. **Entry gate（必须先满足）**：ARB 评审更新后的 ADR-MAP-17/21 与 ADR-MAP-09 单一
   journal 澄清（J-00），并确认本计划的 P0-04 口径；未通过前不得编码（RT-23）。
1. **J-00（docs/ARB）**：记录 ADR-MAP-09 `CommandJournal` 为唯一权威；sketch OpLog 只是
   投影/消费者；Q-7 `journalSeq` 同源；无第二 high-water。
2. **J-01（public，最小）**：
   - 在 shared 现有 `command.ts`/`gs-protocol.ts` 契约上补 conformance 测试：四字段
     token、epoch 内单调、跨 epoch ancestry/fencing、undo/redo 不重用 seq、idempotency
     同键同/不同载荷、historyPosition 同 revision/old-token-new-position/
     current-token-old-position。
   - 若实现评审认为需要纯 helper，提议 `modeling/source-token-authority.ts`，但**不得**
     新增 RPC/持久化/第二 token 形状。
   - 证据：shared 测试 PASS；契约评审记录；不改产品路径。
3. **J-02（private backend，类别级）**：
   - 持久化 ADR-MAP-09 `CommandJournal` 的 head/events/idempotency；**先写存储/事务合同**
     （RT-18：类/表/键/索引/版本、scope、崩溃原子性、幂等 canonicalization、retention/GC、
     backup/restore、ACL/lease/fencing）；只读 token 校验；historyPosition 查询；崩溃恢复；
     与写租约/OpSet 事务边界对齐。
   - 证据：StandaloneDb + 真栈（隔离栈）+ 恢复/undo/redo/push/rebase/跨文档负例。
4. **J-02a/J-02b**：MS 签发 token handshake（document/workspace/tenant；AG1
   changesetId-only）；historyPosition 同 pinned revision 权威；测试 old-token-new-position、
   current-token-old-position、跨文档、变量 forward/cycle。
5. **退出 G-J0**；G-J0 关闭后才允许 Q-01 shared DTO/RPC。Q-01 entry = ARB 更新后
   ADR-MAP-17 + G-J0 + J-02a；不得用合成 token 做验收。
6. **Sketch S-R0**：与 J 并行只做 ARB 评审；S-R1..S-R6 在 ARB 后按 Phase S 执行；产品
   解除门前 prototype 保持 blocked from product use。

**为什么这是最小安全切片**：它不新增公共 RPC、不改 BIS schema、不迁移数据、不引入进程/GS；
只把 Q-7 必需的单一 journal/token/position 从 shared 参考契约变成 MS 持久权威，并把
sketch 的 journal 统一到同一序列。失败可停用消费并保留 append-only journal，回滚成本最低。

---

## 9. 主要风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 双 journal 权威 | 序号分歧/undo 失效/第二事实 | J-00 + 单一 CommandJournal 投影；无第二 high-water；交叉测试 |
| token 获取/绑定缺失 | 合成 token/跨文档泄漏 | J-02a MS handshake + 跨文档/租户负例；Q-7 不自行 mint |
| G-J0 被绕过 | Q-7 使用合成 token | 硬门；无持久 token 不 merge Q-01；负例 |
| Q-7 被当第二写路径 | 违反 P0-05 | 只读方法/ACL/测试；commit 重解析 |
| N-4 compiled 仍被持久化/客户端注入 | 双事实源/stale/cache poisoning | ADR-MAP-06 修订；读路径忽略+诊断；客户端 compiled 不写 Cache；旧 fixture |
| Sketch S-01 下游第二事实 | 设计/几何分歧 | S-R3 `sketch/output-unavailable` 零写 + fail-closed 测试 |
| FNV/SHA-256 迁移哈希 | 旧行不可读/来源歧义 | S-R4 版本化双读 + nominalSource + 重迁移/审计/回滚 |
| pre-ADR coding 绕行 | 未批准契约先落地 | §0/§6.1 硬门：ARB entry + AIRR/例外；无 shared/Shadow 豁免 |
| schema 1.0.4/1.0.5 混用 | reader/writer 误判 | 独立版本线；版本门；recreate-only |
| Manifest evidence 进 hash | NR 裁决误杀握手 | registryVersion semantic-only；frozen-only hash |
| v1/v2 binding 混用 | 错误查询/写回 | GSP-P1；恰好一个 family |
| GS artifact store 租户/ACL 缺失 | 客户数据越界 | Security 门；默认 deny；未签不接线 |
| GS 取消语义夸大 | 用户预期错误 | 只承诺队列取消；kill 硬超时；错误码如实 |
| 配对发布缺失 | 版本漂移/假兼容 | freeze/bundle/clean bundle；release owner |
| 证据伪造/过期计数 | 状态失真 | 不硬编码测试基线；未执行 Not run；证据指针可复核 |

---

## 10. 签字/状态（Proposed；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner（方向） | chenjinxian | 2026-12-07 | **Approved direction only（Q7-A/N4-A/GS/MF-A；非 ARB/Security/非冻结）** |
| 计划修订 | — | 2026-12-07 | **Owner D-2026-12-07-06 后重排：J-00/J-02a/J-02b 前置 Q-7；新增 Phase S；所有 coding gate 绑定更新后 ADR 的 ARB 评审；非批准/非排期承诺** |
| ARB | TBD | — | **未签（Proposed）** |
| Security | TBD | — | **未签（GS artifact store/进程/Q-7 安全门未关闭）** |
| Release owner | TBD | — | 未签（本计划不执行 release） |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |
