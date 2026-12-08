# AG1 Owner 决策记录（2026-12-07）

状态：**OWNER APPROVED（owner-acting；非独立 ARB/Security/Legal；不是发布/Gate 证据）。**
签字人：**chenjinxian**
日期：**2026-12-07**
性质：对 2026-12-07 三份 DRAFT（Sketch v2、Query/GS/Manifest、Assembly/Mate）与
真栈身份生产者设计的**红队最小问题集**逐项裁决。本文只记录决定，不替代 ADR/AIRR；
实现前仍须完成对应 ADR/AIRR、接口冻结与配对发布流程。

## 0. 效力与边界

- 本记录不关闭 G0/G1/G2/G3、不启动 Stage 1、不构成 release/artifact/paired release。
- 不改变 P0-01..P0-10；不授权绕过 EditTxn、租约、ACL、审计、HITL、native pre-commit hook。
- 不解除 legal blocked（ACIS 授权、STEP/IGES/InterOp/healing、libslvs 分发红线）。
- 不宣称任何 schema/RPC/shared 契约已冻结；版本变更仍须 bump + 双端同发布 + freeze/bundle。
- 未在本记录列出的子问题仍为 open，不得由实现默认决定。
- **ADR 红队阻断（2026-12-07）**：`ADR-MAP-17-21-REDTEAM-2026-12-07.md` 的 Critical/High
  问题在解决前阻止对应编码（J-01/J-02、Q-7、N-4、GS、Manifest S0、Sketch RPC、sketch
  产品化）。本记录批准方向，但不豁免实现前的 ADR 修订与语义裁决。

## 1. D-2026-12-07-01 — Sketch v2 持久化

Owner 批准红队最小问题集的推荐项：

| ID | 决定 |
|---|---|
| S-01 下游消费模型 | **A：未生成 v2 `SketchOutput` 前阻断下游 v2 消费**；P2 不提前生成 v2 output。 |
| S-02 revision/undo | **A：内容 revision + 独立单调 journal/op sequence**；`BriefcaseTxns` undo 不得把单调序列回退成新事实；stale-base 不得因 undo 复活。 |
| S-03 求解事务边界 | **A：事务外以 draftKey 求解，事务内只 reparse/校验/写**；事务内不得跑 worker 求解。 |
| S-04 迁移名义值 | **A：保留 ADR-MAP-15 §4.5 的 `nominalSource` 名义值；迁移 hash 使用 SHA-256**；FNV 仅可作非安全对照。 |
| S-05 `replaceSketchDesign` | **A：仅维护 CLI/受控导入**，HITL+ACL+审计+P0 例外；不得成为普通产品 API。 |
| S-06 designHash | **A：`sha256(canonicalJson(SketchDefinitionV2))`（ADR-MAP-15 §3.4）**，格式不再重开；validator 必须收紧并由 freeze/测试覆盖。 |
| S-07 greenfield/externalRefs | **A：先实现 greenfield 验证分支；B-15-11 前 externalRefs 只读/空**；拒绝修改须给稳定码。 |
| S-08 首切片实体范围 | **A：point/line/circle/arc/spline + 已批准约束/尺寸**；未移植工具必须禁用并诚实提示。 |

同时批准设计建议（作为实现指导，仍需 ADR/AIRR 细化）：
`getSketchDesign` 独立读 API、`applySketchEdit` 批次写、`FeatureOpResult` additive optional
sketch 结果、failed/over 零写、under 保存但 `outputEligible=false`、只读+惰性迁移策略、
`VITE_SKETCH_V2_MODE=off|shadow|enforce` 默认 off、首切片禁用 drag、stale 不自动重放、
`sketchRevision` 每次成功设计写 +1（opaque）、v2 region/output 后置。

未在本批批准、仍 open：SV2-OD 中未被上述决定覆盖的细节（如 region/output 具体阶段、
派生 cache 失败语义、greenfield 创建入口形态）须在实现 ADR/AIRR 中逐项落定，不得默认放行。

## 2. D-2026-12-07-02 — Query / GeometryService / Feature Manifest

Owner 批准决定包全部推荐项：

| ID | 决定 |
|---|---|
| Q-7 RPC 面 | **Q7-A：在 `LubanFeatureRpcInterface` 增加 additive 只读 `resolveQuerySpec`**；必须新立 Q-7 ADR，并显式修订 ADR-MAP-16 的“不新增方法”非目标；成对发布 + freeze/bundle。 |
| Q-7 前置 | **是**：最小持久 journal/sourceToken/historyPosition 是 Q-7 实现门；不得用合成 token。 |
| N-4 存储 | **QuerySpec 唯一设计事实；compiled refs 仅存在于可丢弃 `LubanCAD.Cache`；`EvalReceipt` 只存 digest，不存 refs**；需修订 ADR-MAP-06；禁止静默 strip。 |
| N-4 schema 版本 | **独立 Query schema 版本（1.0.5 或明确独立版本）**，不与 M3 的 1.0.4 混合累积；最终由 schema ADR 定。 |
| GS 拓扑 | **先完成同 MS 同接口阶段，再批准同机 GS 进程池**；未完成不得批准 GS-D1。 |
| GS 协议 | **shared 精确 `EvalRequest`/`CommandEnvelope`/`ArtifactManifest` + CAS**；`materializedParams`/idempotency 归属由 GS ADR 明确。 |
| GS 写回 | **仅 MS 单点写回**，写回前重查 token/command/lease/config/digest；stale 零写；op-local QueryEngine 无 MS 回调。 |
| GS artifact store | **tenant/ACL/加密/保留/GC 是 GS-D2 批准条件**；Security 评审前不得接线。 |
| Manifest source | **MF-A：registry authoring + 生成 21 类型 `FeatureManifestSet`**；需修订 ADR-G2-01；拒绝 MF-B。 |
| Manifest hash/握手 | **per-row `contractHash`/`registryVersion` 纳入 manifestHash**（或正式修订 ADR-MAP-07）；registry 必须先获得 `registryVersion`/contractAnchor；握手 `interfaceVersion + manifestHash + sharedPackageVersion`，off/shadow/enforce，enforce 在 G1 后。 |
| NR/sketch manifest | **保留独立 sketch manifest section**；不得默认接受未批准的缩减；NR-007 在 extrude freeze 前、sketch NRs 在 sketch schema freeze 前解决。 |

## 3. D-2026-12-07-03 — Assembly / Mate

Owner 决定：**维持 AG6 阶段门；本 AIRR 仅作为 prototype/test-only**。

- 不写产品 BIS、不提供产品 UI、不做 Mate UI；occurrence/Mate 仅测试/harness。
- 身份**仅由 NamingService 分配**（`assemblyScope`/`OccurrenceId`/`MateId`）；删除
  Document/Tab fallback；DTO 必须复用 shared `assemblyScope`/`path`/`localPlacement`/
  `initialPlacement`/`solvedHash`，不得出现第三形态。
- `reference-fastened` solver 仅参考/测试，不作为产品能力；Fastened 产品 UI 等
  ADR-G0-08/ADR-MAP-12 的 solver ADR + 真栈证据。
- 若未来要重排 AG6 或扩大范围，必须新的 Owner/ARB 决定；本记录不构成该例外。
- 未在本批批准、仍 open：完整 `CommandEnvelope`/journal group、receipt 绑定细节、
  独立 `LubanAssembly` schema、X-07 兼容矩阵作为首切片门等；实现前逐项评审。

## 4. D-2026-12-07-04 — 真栈拓扑身份生产者

Owner 选择：**Write-time seed + OutputRevision**。

| ID | 决定 |
|---|---|
| OD-IP-1 | **采用写时首次引用 seed（方案 D(i)）**：在引用该拓扑的 FeatureOp 同一 `EditTxn` 内物化 seed；不得开独立分配事务；不新增 seed RPC。 |
| OD-IP-2 | **实现/批准 `OutputRevision` 权威（FeaturePort/OutputRevision）** 后再分配 `TopologyBinding`；binding 与引用同事务提交，失败零写。 |
| OD-IP-3 | **启用 web 首写 seed 门与 canonical ref 回读**；未实现前 web enforce 保持阻断。 |
| OD-IP-4 | runtime `persistentId` 使用**不携带语义的稳定串（opaque kernel candidate）**；不得编码 index/顺序/最近邻。 |
| OD-IP-5 | body 生命周期补齐（consume/delete tombstone、pattern/mirror 派生 body、copy/fork remap）为后续切片；当前保持 active-body 校验 fail-closed。 |

实现必须使用 native 既有 op31/32/33/34/36 与 subentity 枚举，不新增 native op；不得合成身份；
完成后须跑 positive canonical-ref fillet/chamfer 真栈 e2e（隔离栈），未跑前不得宣称可用。

## 5. D-2026-12-07-05 — X-33 与拓扑 seed 语义

Owner 追加批准（2026-12-07）：

| ID | 决定 |
|---|---|
| X-33 | **批准临时 OutputRevision 存储**：`DocumentIdentity.jsonProperties.luban.outputRevision`（版本化、严格解析、文档级单调 + 每 Feature 最近成功 revision，仅 FeatureOp 的 `EditTxn` 内写）。登记为 EXCEPTIONS X-33；FeaturePort/OutputRevision BIS schema ADR 落地后必须迁移并删除该临时路径。 |
| Seed 语义 | **批准当前实现为 v2 契约**：runtime `persistentId = kn:<nodeId>:<entityId>`（opaque，仅透传 kernel 持久号）；binding 按 `(bodyStableId, topologyKind, persistentId, outputRevision)` 唯一；同一 kernel id 在不同 output revision 是不同 binding；同 revision 重复引用复用同一 bindingKey。 |
| Update seed | 在已有 v2 fillet 上新增边（update seed）**保持 fail-closed**；如需支持，另立后续切片/决定，不在本批批准。 |
| OD-IP-5 | body consume/delete tombstone、pattern/mirror 派生 body、copy/fork remap 仍为后续切片；当前 active-body 校验 fail-closed。 |

## 6. D-2026-12-07-06 — ADR 红队阻断的裁决

Owner 对 `ADR-MAP-17-21-REDTEAM-2026-12-07.md` 的 Critical/High 阻断项裁决：

| ID | 决定 |
|---|---|
| RT-02 Journal | **ADR-MAP-09 的 `CommandJournal` 是唯一持久 journal/undo 权威**；sketch 的 OpLog 条目只能是其投影/消费者，使用同一 `journalSeq`；Q-7 `sourceToken.journalSeq` 读取同一序列；不得存在第二 high-water。 |
| RT-03 Undo | **删除 sketch 服务级 undo/redo**（可保留内部 replay/compensation 测试 helper）；用户 undo 一律走 `BriefcaseTxns`/标准工具/单一 journal；不得第二 undo 状态机。 |
| RT-04 S-01 | **实现硬性下游门**：v2 草图无有效 v2 `SketchOutput` 时，任何下游消费返回稳定码 `sketch/output-unavailable` 且零写；必须有 fail-closed 测试。 |
| RT-05 Migration | **版本化迁移哈希**：`legacy-params-v1:<sha256|fnv1a>:<hex>`；读路径双读，新迁移只写 SHA-256；保留 `nominalSource:"legacySolvedSnapshot"`；定义 FNV 行的重迁移/审计/回滚。 |
| RT-06 N-4 | **读取只取 spec/scope，持久 `compiled` 一律忽略并记录诊断**；不得静默 strip 后继续；compiled 仅为可丢弃 cache。 |
| RT-07/09 Q-7 | `historyPosition` 必须与 `sourceToken` 属于**同一 pinned revision**；token 绑定 document/workspace/tenant；**AG1 Q-7 仅支持 `changesetId` pin**（namedVersionId/changesetIndex 不在本批）；定义真实 token 获取读 API；先完成单一 journal 权威。 |
| RT-08/10/11 GS | GS op-local query 必须为严格 `QuerySpecV2`（拒绝未知键、重算 `queryHash`、digest 覆盖真实 payload）；引入 `gsProtocolVersion` 与 `resolverVersion` echo，v1/v2 单族 fail-closed；**ADR-MAP-02 附录明确 `materializedParams` 归 op 记录**。 |
| RT-12/13 Manifest | `manifestHash` 必须覆盖 `sketchManifest` 与全部 122 registry 行的 **registryRootHash**；定义 frozen-entry 过滤与 v2 golden vector。 |

以上裁决不改变 Gate/Stage/release，不替代 ADR 修订与 ARB 评审；在 ADR 文本更新与对应测试
落地前，相关编码仍不得产品化。

## 7. D-2026-12-08-01 — CommandJournal 临时高水位与 sync 草图读门

Owner 追加批准（2026-12-08）：

| ID | 决定 |
|---|---|
| Journal high-water | **批准临时 durable non-undoable high-water ledger**（服务端；登记为临时例外 X-34，类似 X-33）：保证 `journalSeq` 跨重启、native undo、失败多事务组回滚均不复用；后续迁移到正式 BIS/ledger schema。落地前 Q-7 仍禁用。 |
| Sync getSketch | **v2 草图无有效 v2 `SketchOutput` 时，同步 `getSketch` 读面也 fail-closed**，返回稳定码 `sketch/output-unavailable`，不返回 legacy solved geometry；UI 显示草图未求值，直到 v2 output 存在。 |

上述决定不改变 S-01 的下游消费阻断，也不构成 Q-7/RPC/release/Gate 授权。

## 8. D-2026-12-08-02 — ADR 签核、求解器核心与优先级

Owner（acting as ARB）批准（2026-12-08）：

| ID | 决定 |
|---|---|
| ARB sign-off | **批准更新后的 ADR-MAP-17..21 与实施计划**（owner-acting，非独立 ARB）；授权**默认 off** 的 Q-7/N-4/GS/Manifest 实现（shared DTO、内部服务、cache/receipt、manifest shadow、J-01/J-02 前置）。公共 Q-7 RPC 暴露、freeze/bundle bump、配对发布仍由 release owner 单独把关；不得宣称独立 ARB 或 release。 |
| Solver core | **批准实现求解器核心端口**：solver-neutral worker、确定性/容差、failed/over 零写、under 保存 `outputEligible=false`，默认 off。**Drag、accept-as-driven、inference、数值预算/配额仍后置**。 |
| Priority | 优先完成 **求解器核心 + SketchOutput/Region 生成与下游消费门**，再回到 Q-7/N-4/GS/Manifest。 |

## 9. D-2026-12-08-03 — SketchOutput/Region 生产者

Owner 批准（2026-12-08）：

| ID | 决定 |
|---|---|
| Region identity | **`RegionId` 由 NamingService 持久分配；signature/lineage matcher 持久化在 Naming ledger**；SketchOutput 仍为可丢弃派生 cache，身份不依赖 cache。 |
| outputRevision | **per-sketch advisory generation counter**；`sketchRevision`/`designHash`/`solvedHash`/`outputHash` 是权威有效性 pins。 |
| Producer | **设计先提交；输出在第二个内部事务生成/写入**；输出失败不丢设计，下游保持阻断；重试幂等；不得在读路径懒生成。 |
| First subset | **point/line/circle/arc**；fitSpline/conic 等未支持映射以稳定码 fail-closed，后置扩展。 |
| Fatal extraction | 无有效输出记录，返回稳定错误，下游 `sketch/output-unavailable`；不得写假 output 或回退 legacy。 |

实现仍须遵守 S-01、单一设计事实、无第二几何存储、只读路径零写、默认 off；具体 schema/
flag/错误码由实现 ADR/设计验证。

## 10. D-2026-12-08-04 — Output record schema 1.0.5 与共享顶点身份

Owner 批准（2026-12-08）：

| ID | 决定 |
|---|---|
| Output record schema | **批准 additive `LubanCAD 1.0.5` 扩展**：`outputRecordVersion`、`solvedHash`、`outputRevision`、版本化 `recordJson`（内嵌 `SketchOutput`、producer/tolerance/unit pins、extraction state）；配套大小上限、unknown-key policy、1.0.4 行迁移/回滚；默认 off 实现，schema ADR 记录。 |
| Shared vertex identity | **修订 ADR-MAP-05/15/21**：允许跨实体共享/合并顶点身份（persistent owner/lineage），使四线矩形与弧环按持久身份闭合；定义迁移/回滚与 parser/validator 规则。 |
| 限制 | 仍不得第二设计事实/第二几何存储；region identity 仍由 NamingService 持久；enforce/产品启用仍受默认 off、真栈与 release 门。 |

## 11. D-2026-12-08-05 — Query schema 独立版本线

Owner 批准（2026-12-08）：

| ID | 决定 |
|---|---|
| Query schema | **建立独立的 `LubanCADQuery` additive schema 家族**（自版本/import/migration），承载 Query cache/receipt；不再把 Query 类放入 `LubanCAD 1.0.x` 链。原因：1.0.5 已被 SketchOutputRecord envelope 占用（ADR-MAP-22），避免继续碰撞。 |
| 约束 | QuerySpec 仍是唯一设计事实；compiled refs 仅 cache-only；receipt 仅 digest；服务端唯一写 cache；读路径忽略持久 compiled 并给诊断；不得第二 Query DTO/几何/设计存储。 |
| 状态 | schema ADR/迁移/回滚/默认 off 由 N-4 实现切片落地；不影响 G0/G1/G2/G3/Stage/release。 |

## 12. D-2026-12-08-06 — Sketch v2 RPC 与 1.89.0 版本列车

Owner 批准（2026-12-08）：

| ID | 决定 |
|---|---|
| Sketch RPC | 在 `LubanFeatureRpcInterface` 增加 additive **`getSketchDesign`** 与 **`applySketchEdit`**；`FeatureOpResult` 增加 optional `sketch`（revision/designHash/idMap）；严格 v2 fields；legacy `getSketch`/`updateSketch` 不变；默认 off，drag 后置。 |
| Version train | **与 Q-7 `resolveQuerySpec` 同批进入 `interfaceVersion 1.89.0`**：一次 freeze/bundle，配对 shared→backend→web 发布；公共方法默认 off，由 release owner 启用。 |
| 约束 | 写路径仍走 FeatureOp/租约/ACL/事务/审计；不得第二草图写 API；不得读路径写；不得未批准 schema/RPC 变更；G0/G1/G2/G3/Stage/release 不变。 |

## 13. 签字

| 项 | 值 |
|---|---|
| Owner | chenjinxian |
| 日期 | 2026-12-07 |
| 方式 | owner-acting（非独立 ARB/Security/Legal） |
| 范围 | 本记录 §1–§4 列出的推荐项 |
| 未批准 | 本记录明确标为 open 的子问题、任何 Gate/Stage/release、任何 legal 例外 |

> 本记录是决策授权，不是实现完成、不是契约冻结、不是发布、不是 Gate/Stage 关闭。
