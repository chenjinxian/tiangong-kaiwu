# Stage 1 入口签字矩阵（2026-12，本地/LAN）

> 状态：**Owner consolidated signoff recorded 2026-12-02；工程 E1–E8 未全关，Stage 1 仍未启动。**
> Owner chenjinxian 已在 `STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md` 承担
> S1–S10 的合并签字责任；该记录不是独立 ARB/Security/Legal/Release 意见，也不
> 自动关闭工程证据。本文把 Stage 1 入口所需的工程证据、签字和已接受残余集中
> 到一张可执行清单；不改变 Gate。截至 2026-12-02：**0b Gate NO-GO、Stage 1A
> 未启动、schema/port/ABI 未冻结、G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
> 本文不宣称 Stage 1 入口已取得。

## 1. 当前口径

- D26：Stage 1 目标环境 = **本地 + 局域网**；Phase 1 单写者/多只读。生产云/公网、
  registry/K8s/多架构/生产 OAuth/远端 CI/签名 SBOM/生产 cgroup+seccomp 证明转未来
  发布里程碑，不作为 Stage 1 入口证据。
- D27：Owner 已批准本地/LAN 推荐方向、N10 阈值、config 方案 A、cursor 会话级、
  N9-01..04 方向、3 个本地/LAN UNKNOWN 的接受，以及 gate-only commit/push；D27
  不是 ARB/Legal 签字，也不是 schema 冻结或 Stage 1 入口。
- N6 ShengMo 未来；当前 SolveSpace/Slvs SaaS-only；N7/GPL stop-ship 不变。
- D28（2026-12-02）：Owner chenjinxian 以合并签字方式承担 S1–S10；详见
  `STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md`。合并签字不替代工程关闭，
  也不产生独立 Legal 意见。

## 2. 工程关闭项（可由代码/测试/证据完成）

| ID | 项 | 当前状态 | 关闭证据 | 责任 |
|---|---|---|---|---|
| E1 | Config 方案 A 集成 | 首片 + overlay 求值 + direct-edit/editor/IPC 文档级拒绝 + BriefcaseDb/HubMock 7/7；**隔离真实本地 Hub config e2e 64/64 PASS**（schema import、push/pull/reopen、外部 changeset、只读零写、epoch 0→1→2，in-process production pull handler）；config 写 lease/ACL/version/window/rebuild 编排已实现（16 tests）；stableId P0（FederationGuid + legacy dual-read/migration）与 tree stableId/visible/properties DTO 1.87.0 已实现 | A/B 真实 BIS fixture；feature rows 零改写；config 切换/undo/pull 缓存一致；inactive/direct-edit/EDE 零写；真实 Hub e2e | backend/config；剩余：MS WebSocket transport/session/ACL 变体、literal cache key、durable rebuild marker |
| E2 | S6 入口残余 | 34 入口负例/真实栈 v1 47/47、v2 93/93；`DOC_VERSION_MISMATCH` inbound 仅单测；#33/#34 无实现；#18 暴露 N/A | 显式请求版本握手并补真实栈负例，或 Owner/ARB 接受残余；#33/#34 记未来并复用同 gate | backend/owner/ARB |
| E3 | N9 剩余 writer 路径 | N9-01/02 已实现；R1/R2/R3/R5–R10 guards；**R14 write-group exclusive window + commit fence**, **R4 editor `EditCommandTxn` commit/finish guard**, **R13 server-authoritative local-version inbound mismatch**, **R15 read lease/drain barrier** 已实现并测试（final10 全量 288/3337）；主要 product 入口与 core-backend raw commit/read 中心 seam 已闭合（2026-12-05） | 全 finish 路径清单 + 零写测试；ARB 确认不变量；N9 close 记录 | backend/ARB；剩余：geometry/tile/native-direct 读快照、cross-process/durable lease |
| E4 | N10 tenant 身份与 e2e | 服务端 `LUBAN_SOLVER_TENANT_MAP` allowlist（默认禁用、无客户端/iTwin/user fallback）；隔离本地 Hub/MS 真实栈 **94/94 PASS**（missing/invalid 零 admission/queue/pending/active、无请求相关 spawn/restart、零写；mapped positive solve；invalid map 启动拒绝；host contract 绝对零 admission）；ARB/Security 身份源签字仍 OPEN | Hub tenant claim 或 allowlist 的部署/轮换/审计证明；多租户公平性/生产 claim | backend/Security/ARB |
| E5 | N8 本地/LAN containment | Windows Job Object/Linux 进程组/PDEATHSIG/pidfd/attestation 已有；本地/WSL2 证据 scoped；生产项按 D26 后置 | 提交绑定的本地 containment 矩阵、tamper 负例、容器姿态证据；残余书面接受 | backend/Security |
| E6 | N7/GPL 打包准备 | synthetic 17/17；真实 artifact 3/3 FAIL；`slvs.node` stop-ship | isolate GPL plugin/profile、COPYING/NOTICE/source offer/SBOM/provenance、artifact scan；Legal 判定 | native/Release/Legal |
| E7 | Schema/BIS fixture 包 | 1.0.2 实现/迁移/E2E 已做；stableId P0（FederationGuid + legacy dual-read + explicit config migration）已实现；LubanConfig 独立 schema 与 interface 1.87.0 tree DTO 已冻结清单更新；显式 LubanCAD 1.0.3 stableId 属性/FederationGuid 回填迁移已实现；PartStudioMigration legacy-source stableId 合成/undo e2e 与最终 BIS 基类/容器/索引仍未冻结 | 1.0.0/1.0.1 只读、1.0.2 当前、1.0.3 迁移/回滚、ARB ballot 输入 | backend/ARB |
| E8 | 证据冻结点 | INDEX 72/72、final10 288/3337、freeze targeted 24/24（D27 targeted 213）；N8/N9/N10 已绑定 public `f0d48717` / private `23e17c6` | 冻结点重跑、commit↔manifest 映射、sanitization、回滚演练 | Release/Security |

## 3. 必须由人签字的事项（工程不可替代）

> 2026-12-02：Owner chenjinxian 已以合并签字承担 S1–S10；具体决定见
> `STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md`。表中的角色列保留为责任
> 追溯，不表示存在独立第三方签署。

| ID | 事项 | 签字人 | 必须写明 |
|---|---|---|---|
| S1 | Schema/BIS 冻结（ADR-G2-12） | ARB | 基类/容器/索引、Part/Body 所有权、EDE、stableId/FederationGuid、historyPos、config audit、最终 freeze 时点；temp schema 不提升 |
| S2 | Config 容器/cache/inactive/A1 | ARB + config owner | 独立 `LubanConfig` 是否最终保留、非法结构参数限制、cache key 形式、direct-edit 策略、config 写 lease/audit/rebuild |
| S3 | Cursor/Final | ARB + editor/backend | 会话级、无持久化/RPC、ghost/hidden/edit-at-cursor/stale 边界 |
| S4 | N9 不变量与整体关闭 | ARB | strict readers/无 params 回退、EDE no-throw、group 一次 undo、pull/import 零求值、cross-scope hard-fail |
| S5 | N10 阈值/no-fallback | ARB + Security | D27 数值、stable code 集合、tenant 身份源（Hub claim 或服务端 allowlist）、B10/quota-only 边界 |
| S6 | N8 安全范围/残余 | Security + native | local/LAN “进程 containment”范围；无 cgroup 孙进程、pidfd 竞态、custom entry、native hang hard-timeout、Windows 宿主沙箱等残余 |
| S7 | N7/GPL Legal/Release | Legal + Release | 内部使用 vs 局域网交付/分发结论；notice/source offer/Corresponding Source；artifact 处置；L1–L8 |
| S8 | Stage 1 入口 | Owner | D26 范围、D27 残余/3 UNKNOWN、备份 best-effort、证据 store、统一入口标准；Hub 等价或明确入口修订 |
| S9 | S6 残余（若未实现） | Owner/ARB | `DOC_VERSION_MISMATCH` inbound 与 #33/#34 的接受/未来理由；不得宣称 34 入口全闭 |
| S10 | 本地/LAN UNKNOWN/备份 | Owner/ARB | 第二物理机、checkpoint REST download、deny audit、在线备份 best-effort 的接受记录 |

## 4. ARB/owner ballot（逐项勾选后签字）

### 4.1 Schema/BIS

- [ ] `LubanDocumentVersion` 基类/容器/索引与 1.0.2 冻结时点
- [ ] `LubanConfig` 独立 schema 1.0.0 保留，或并入 LubanCAD 的显式迁移
- [ ] `Feature/Part/Body` 所有权与物理/定义模型边界
- [ ] 稳定身份：新增 `stableId` 还是 FederationGuid；回填/迁移策略
- [ ] `historyPos` 重排语义、EDE 子类/唯一性、config audit 位置
- [ ] 明确 “方向已批 ≠ 已冻结”；temp `LubanStage0` 永不提升

### 4.2 Config/cursor/N9/N10

- [ ] Config cache：epoch+全失效（本切片）还是 literal `configId/revision` key
- [ ] Config 结构参数限制（本切片）是否接受；何时放宽
- [ ] Direct-edit：有 overlay 即 deny（本切片），或改为 partStudioId 精细策略
- [ ] Cursor 会话级/no-persist/no-RPC 语义与 ghost/hidden/edit-at-cursor 边界
- [ ] N9-01 A / N9-02 B / N9-03 A / N9-04 A；cross-scope 单源 hard fail
- [ ] N10 D27 阈值；stable code 是否拆分 missing/invalid；服务端 `LUBAN_SOLVER_TENANT_MAP` allowlist（owner/rotation/审计、key 身份）是否批准

### 4.3 N8/N7/Entry

- [ ] N8 local/LAN scope = 进程 containment；上述残余书面接受
- [ ] Binding attestation 是否 local/LAN 强制；若 off 需写明
- [ ] N7/GPL 内部使用/分发事实与 artifact 处置
- [ ] Owner D26 范围、D27 残余、3 UNKNOWN、备份 best-effort、证据 store
- [ ] Stage 1 入口标准唯一化（D26 优先，拒绝生产 OAuth/lease/TTL 作为入口证据）

## 5. 最小签字集

Stage 1A 启动前必须同时具备：

1. S1–S10 的有效签字；D28 已由 Owner chenjinxian 以合并签字承担全部签字
   责任（不产生独立 Legal 意见；N7/GPL 仅内部使用/不分发）；
2. N7/GPL artifact 处置：`slvs.node` stop-ship/隔离，不进入可分发包；
3. E1–E8 的工程证据在冻结点重跑并绑定 commit；
4. S4 的 R4/R13/R14/R15 产品面已实现并测试；core raw API/cross-process、
   R13 client-declared protocol、R4/R15 core raw API/cross-process 等新 API 边界仍须关闭；
5. G0/G1/G2/G3 的独立状态未被本清单改变；不得用 Stage 1 工作宣称其通过。

## 6. 不宣称

- 本文不替代 ARB/Legal/Security/Release 签字，不构成 Stage 1 入口或发布授权；
- 不宣称 config/cursor/N8/N9/N10/N7/schema 已关闭；
- 不宣称生产云/公网/OAuth/K8s/多架构/签名 SBOM 已通过；
- 不改变 G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始。
