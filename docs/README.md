# 天工开物平台文档目录（docs/）

本文档目录位于 tiangong-kaiwu 仓根部，是项目唯一文档根，包含鲁班CAD 应用与平台工程的技术文档和参考资料。

## 2026-12-07 DOCS-X31 决策收口（X-30 recreate-only / X-31 gate / X-32 原子性）

> 本节点只记录 owner 决定与可复核实现/验证事实，不改变 Gate/Stage/release；
> 历史时点（含 DOCS-FINAL3 的 OPEN 表述）保留。

- **X-30 DECIDED（recreate-only，owner directive 2026-12-07）**：Owner 指令
  “架构/技术路线定稿前 demo 数据无需保留”。pre-M3 1.0.4 文档继续以
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place repair
  migration**；旧文档需重新创建。不是兼容/修复/Gate/release 关闭；无代码改动。
- **X-31 已关闭（2026-12-07）**：新增独立 validator freeze gate
  `scripts/check-rpc-validator-freeze.mjs` +
  `docs/architecture/rpc-validator-freeze.json` +
  `scripts/check-rpc-validator-freeze.test.mjs`，冻结
  `luban-cad/packages/shared/src/rpc/v2-fields.ts` 的完整模块 token 流（导出声明
  + 内部函数体；注释/空白忽略），CI `unit` job 运行。`contract-freeze.json`/
  contract bundle/schema 未改，RPC 1.88.0 不变。本地验证：新 gate/test PASS；
  `check-contract-freeze`、`check-modeling-freeze`、
  `check-contract-bundle --mode ci|release` 均 PASS。残余：委托依赖模块
  （`identity-v2`/`params-envelope` 等）语义由 modeling 导出面冻结与单测覆盖。
- **X-32 ACCEPTED RESIDUAL（2026-12-07）**：`applyLubanCad104Migration` 直接
  服务调用顺序执行 schema/version/naming/params/sketch，非跨阶段
  all-or-nothing；支持路径仅维护 CLI/staged（backup + manifest + staging 原子
  替换；失败目标零写）。不做代码改动；直接服务 API 调用者不在支持范围。
- 未 commit/push/release；X-07/X-29/X-30 代码行为未改；Gate/Stage 不变。

## 2026-12-07 DOCS-FINAL2 / DOCS-SYNC3 契约状态复核

> 本节点只更新可复核事实，不改变任何 Gate/Stage/批准状态，也不改写历史时点记录。
>
> - **分支/提交**：`stage0b-gate-only-20261202`；`HEAD=origin=06cb818307fc5b3cc114a32c308b3ffcb1610e7a`
>   （本次文档编辑前的 `git status -sb` 无 ahead/behind；本地 remote-tracking
>   reflog 记录 2026-12-07 push）。此前文档中“clean commit 未 push”的表述为其
>   生成时点，已被本复核取代。本复核仅改 docs，未 commit/push。
> - **契约门实测**：`check-contract-freeze` OK（Feature RPC **1.88.0**
>   `sha256:b284cad9…`；legacy **1.1.0** `sha256:f0992a0c…`）；
>   `check-contract-bundle --mode ci` 与 `--mode release` 均 OK（Feature RPC
>   1.88.0 / legacy 1.1.0 / IPC 1.1.0 / `modeling-contract/1`
>   `sha256:35b19c43…`；source `0e04e95d…` clean，为 HEAD 祖先）。
> - **文件哈希（当前值）**：contract bundle `15c234d9…`；contract-freeze manifest
>   `e8379fed…`；modeling freeze manifest `24875080…`；capability ledger
>   `7a2e856a…`（sourceHash `8145bb57…`，126 行：blocked-design 1 /
>   blocked-kernel 2 / blocked-license 1 / gated 49 / partial 73）。
> - **测试实测**：shared **47 files / 1620 tests PASS**；`src/modeling`
>   **34 files / 1236 tests PASS**；web **200 files / 3223 tests PASS**
>   （DOCS-FINAL2 时点；DOCS-FINAL3 最终 202/3272；jsdom canvas `getContext`
>   提示为既有噪声）；`check-modeling-freeze` 33
>   modules OK；`verify-capability-ledger` OK。
> - **仍未 release**；G0 NO-GO、G1 formal 0/15、Stage 1 未启动不变；许可项仍
>   blocked。
> - 历史值（不是当前值）：`5d96a8ce…`、`4f3139ef…`、`c62d1a58…`、`a55983d7…`、
>   `745410db…`、`773fa42f…`；`e8379fed…`/`15c234d9…` 分别是当前 freeze manifest
>   与 bundle 文件哈希。
> - **覆盖关系**：本节点取代 DOCS-FINAL / DOCS-SYNC2 / DOCS-CLEAN2 /
>   DOCS-CLEAN3 中作为“当前值”的契约/测试状态表述；其历史时点记录保留。

## 2026-12-07 DOCS-FINAL3 最终同步（WEB-FIX-2 / R2-BACKEND 复核 / M3 修正）

> 本节点只更新可复核事实，不改变 Gate/Stage/批准状态；历史时点保留。
>
> - **Web 最终**：**202 files / 3272 tests PASS**（WEB-FIX-2 后）；build/lint/
>   typecheck:e2e PASS。202/3252 为中间计数；200/3223（DOCS-FINAL2）与
>   198/3212（R2-WEB-FIX）为历史。
> - **Shared/modeling 不变**：47 files / 1620 tests；modeling 34 files / 1236 tests。
> - **契约门不变/PASS**：Feature RPC 1.88.0 `b284cad9…`、legacy 1.1.0
>   `f0992a0c…`；bundle `35b19c43…`（source `0e04e95d…` clean）；
>   contract-bundle.json `15c234d9…`；contract-freeze.json `e8379fed…`；
>   modeling-freeze `24875080…`；capability ledger `7a2e856a…`。
> - **R1 关闭**：`BACKEND-CONTRACT-HANDOFF` 旧说法“`projectFeatureOp`
>   `RAW_OP_KEYS` 缺 `paramsVersion`/`paramsDigest`”已 FALSE；shared
>   `params-envelope.ts` 已含并校验这两个键（仅 v2 可投影、v1 fail-closed），
>   `params-envelope.test.ts`/`opDsl.test.ts` 覆盖。
> - **已知残余（不是已修复）**：`src/rpc/v2-fields.ts` 的校验语义不在 RPC
>   interface freeze 覆盖内（X-31）；pre-M3 1.0.4 文档以
>   `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝、无 in-place repair，OPEN
>   Owner/ADR 决定 recreate-only vs future repair migration（X-30，未关闭）；
>   `applyLubanCad104Migration` 顺序执行、非跨阶段 all-or-nothing（CLI
>   staging/backup 为缓解）。
> - **2026-12-07 DOCS-X31 后续**：上条 X-31/X-30/原子性已收口（X-31 关闭、
>   X-30 定为 recreate-only、X-32 登记）；上条保留 DOCS-FINAL3 时点表述，
>   当前状态见顶部 DOCS-X31 节点。
> - **Web 复核修复已落地**：FeatureTree sketch 编辑门（含上下文菜单）、
>   SketchPierce/FilletEdgePick trustedBodies、SketchCreateTool fail-closed
>   读、Hole/CPlane v2 门、`params-write-declaration` helper（仅 v2 携带
>   digest）、侧栏 copy/paste-to-sketch 目标门、CanvasContextMenu guard、
>   pattern/split/transform 对话框身份门。
> - **Backend 复核修复已落地**：NAMING evidence binding zero-write、preflight
>   stableId count reconciliation、parser own-data hardening；M3 >2 coincident
>   与 distance unresolved、malformed externalRefs fail、paramsVersion 0/负值
>   blocked、多个 SketchDesign aspects blocked、required relationships、no
>   workspace fallback、constraint local-int mappings；PartStudioMigration 拒
>   v2 sketch/空 params；pattern/mirror v2 source resolution；delete planning
>   verify；`RpcV2Fields.sketchElement`；M2 空 rows authority-corrupt；104
>   preflight 阻断空 markerless params（零写）。
> - **M3 文档修正**：>2 coincident 保持 unresolved；distance 因 unsigned
>   `minimumDistance` 契约刻意 unresolved；constraint local-int 映射按
>   `LegacyNameMapping.sketchLocalInt` 实现；旧 legacy writer fail-closed 扩展
>   到 PartStudioMigration。
> - **X-07 最终复核残余（仍 open，未关闭）**：public Element/GeometryPart BRep
>   write/restore 的标准 public 路径已由 2026-12-07 最小切片前置握手（`EditTxn`
>   insert/update + Element/GeometryPart serialize/deserialize native convert
>   边界；非 BRep 写入不受影响）；仍余 handler mutation/TOCTOU（guard 不做 props
>   快照）、binary `geometryStream` 跳过、`BRepData` tag 可经 public TS round-trip
>   降级、真栈负例未跑；native build wiring 3 个可提交 hunk 存在于
>   `iTwinBRepCore.cmake`/`BRepCore.mke` + root node interface checks，但未提交；
>   既有 native static-gate drift。X-07 不关闭。
> - **不宣称**：release、artifact 1.88、真栈、Gate/Stage 关闭。历史时点
>   （DOCS-FINAL2 的 200/3223、R2-WEB-FIX 的 198/3212）保留。

---

## 文档索引

### 核心文档
| 文档 | 说明 |
|------|------|
| [CLAUDE.md](../CLAUDE.md) | **整体架构、开发规范与参考标准入口**：P0 红线、核心架构模型、仓库布局/命令、上游同步、工程约束与文档锚点（不记录进度/测试基线） |
| [README.md](../README.md) | 平台介绍与架构分工 |
| [luban-cad/CLAUDE.md](../luban-cad/CLAUDE.md) | 鲁班CAD 开发准则（复用优先/工具生命周期/AI 工具注册规约） |
| [ONBOARDING-2026-11-25.md](./ONBOARDING-2026-11-25.md) | **新成员 Onboarding（P1/P2/P3）**：环境前置、第一天起栈/verify-stack、必读清单、P0 红线、公私边界、常见坑、FeatureOp 端到端地图、协作节奏与 DoD/证据规则；不构成 Gate/发布证据 |

### 架构与设计
| 文档 | 说明 |
|------|------|
| [DEVELOPMENT-RULES.md](./DEVELOPMENT-RULES.md) | **开发规则唯一权威（v1.0，2026-11-04 生效）**：P0 平台宪法 10 条 + P1 架构/工程规则 12 条 + AIRR/例外/执行机制 |
| [architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md](./architecture/PRODUCT-GOALS-AND-ENGINEERING-PRINCIPLES.md) | **产品目标与工程原则（2026-11-09 用户裁决）**：全量 Onshape 草图/约束/特征 → AI+CAD；大规模示例验证真形内核/绳墨；每个功能点检查架构合理性与闭环；持续审计 imodel-native BRepCore |
| [architecture/TEAM-EXECUTION-PLAN-2026-11-25.md](./architecture/TEAM-EXECUTION-PLAN-2026-11-25.md) | **现行团队执行方案（2026-11-25 owner directive）**：P1 架构/平台全速；P2 AI 建模（MCP + 内嵌 agent harness）预研先行；P3 Onshape 建模能力/示例；P2/P3 先研究后开工；预研不阻塞 P1，生产启用须过 P1 契约/安全评审；不改变 Gate 结论 |
| [architecture/TEAM-BOARD-2026-11-25.md](./architecture/TEAM-BOARD-2026-11-25.md) | **团队任务看板（活文档）**：P1 10 日、P2/P3 各 20 日任务、检查点、状态与证据；完成需可复现证据，预研/试点不勾 Gate |
| [architecture/OWNER-DECISIONS-2026-11-30-PHASE30.md](./architecture/OWNER-DECISIONS-2026-11-30-PHASE30.md) | **Phase 30 owner 方向决策（非 ARB 签字/非完成证据）**：Release 工业 RC 准备；B3 生产存储门槛；C5 ADR 方向+独立 lease DB（不等同 HA）；DR RPO≤5m/RTO≤1h+隔离演练；列出前置/阻塞与不宣称，Gate 不变 |
| [architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md](./architecture/MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md) | **建模架构与数据管理评估（Assessment，不勾 Gate）**：Onshape 对标下草图/约束/参数化特征与完整数据管理流程的端到端架构、数据处理不变量、返工风险 R1–R12、目标架构原则、决策清单与 G2 映射；结论为“底座方向正确、成熟度不足”，不是实现/冻结证据 |
| [architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md](./architecture/SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md) | **草图/约束/特征建模/完整特征树路线评估（Assessment；只读）**：按身份/历史/配置/引用/undo/冷开/多输出/多用户压力判定专业级，而非功能数量；结论“底座/接缝正确，当前非 Onshape 级”；身份（局部 int/面积 region）、执行器（单输出/线性/tail-only）、树契约（扁平/无 ports/rollback）、manifest/paramsVersion、undo/cache 为结构缺口；给出 Stage 0a/0b/1–4 架构优先路线与退出不变量；不实现、不勾 Gate |
| [architecture/INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md](./architecture/INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md) | **工业级特征树 + 原生约束求解器架构（Proposed；只读）**：特征图/端口/DAG/历史/undo/cache 的工业目标；当前 node-gyp/JSON/同步/GPL 求解器集成判为原型，建议在 imodel-native 建独立 `iTwinConstraintSolve` 原生子系统（版本化 C ABI、语义 IR、Slvs/绳墨 backend、owner thread、许可/ABI/provenance），不放进 BRepCore/PSBRepGeometry；含 PSBRepGeometry/BRepCore 借鉴边界、迁移 Stage 0a/0b/1–4、验收门禁与风险；不实现、不勾 Gate |
| [architecture/INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md](./architecture/INDUSTRIAL-CAD-TARGET-ARCHITECTURE-2026-12.md) | **工业级云 CAD 目标架构与模块实施计划（Proposed；只读）**：在 iModel/BIS/EDE 上分 M0–M14 给出文档/身份/契约/草图/原生求解器/几何/特征图/历史/undo/前端/协同/数据/装配/验证/发布/AI 的模块方案；特征图 ports/DAG/history/多输出；`iTwinConstraintSolve` 作为 imodel-native 一等原生模块（与 BRepCore 同构、Slvs/绳墨 backend、C ABI、owner thread、许可/ctest/provenance）；Stage 0a/0b/1–4 路线与验收；不实现、不勾 Gate |
| [architecture/ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md](./architecture/ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md) | **路线验证与修正后的完整开发计划（Route Validation；只读）**：四份审计合并结论 + 独立评审修正——底座可承载但 EDE 不是执行器；必须 history-ordered DAG、实例/Part/body 生命周期、config overlay、fault/repair、per-user/tab undo、region kernel loop/face；原生 solver 采用 C ABI core + NAPI + Slvs C plugin/ShengMo static；Stage 0a/0b（S1–S9/K1/N1–N11）与 Stage 1A/1B/2–4 WBS；本轮 Stage 0 验证 + Owner A 授权 0b gate-only 产品实现；**最新证据：S5 本地 rebase+HubMock+真实本机 Hub core/EDE indirect pull/push PASS（briefcase 6/7/8/9、cs1/cs2/cs3、重复、EDE A30/B31/C32；Hub REST lock PASS；client lock semantics PASS；new-source product default lock path PASS（baseline→download→ServerBasedLocks→exclusive/conflict/release；锁证据 `4a66492f...`）；lease API 缺失/attribution 未建立）/S6 schema 1.0.2 产品版本门 + TOCTOU core 钩子 + 真实栈 E2E v1 47/47 + 前端 2/2、v2 93/93（真实 changeset inbound/positive push/hostile/ACL）PASS（scoped）/S2 端口/S8-S9 temp schema PASS；S3/S7/S8 real-geometry PARTIAL/PASS（真 sketch/extrude/native BRep/EDE；产品 pre-EDE L2/config/cursor/cycle seams BLOCKED）；N4 枚举契约 PASS（59/417 matrix + 47/152 conflict/redundant，failed IDs 全一致；handle ≥0x4000 根因已修；arbitrary geometry/independent solver/产品集成不宣称）；N9 temp/N10 benchtop PASS；K1/S9 Owner+ARB approved 方案 A 2026-12-01（owner acting as ARB；K1 fail-closed/out-of-full，M5 后置；S9 语义对象/cleanup A1；均未冻结）；N7/GPL stop-ship 未关（N6 按 owner 2026-12-01 转未来 backend：ShengMo 未研发，当前 SolveSpace；N7 remediation gate synthetic 17/17，但真实 artifact default/on-prem/SaaS 3/3 FAIL；Legal/Release L1–L8 未签）；**Owner strict directive 2026-12-01：不允许 development-only/延后/跳过；N7/GPL、真实 Hub 产品默认 lock/lease、S6 产品 gate、schema/legal 全部严格通过后才可进入 Stage 1；Owner 执行方案 A：授权 0b gate-only 实现；Stage 1 NO-GO；gate 实现未提交（需 owner 授权）** |
| [architecture/STAGE-0-DECISION-REGISTER-2026-12.md](./architecture/STAGE-0-DECISION-REGISTER-2026-12.md) | **Stage 0 决策登记册（Draft；非 ARB 签字/非冻结）**：D17/D19/D11/D20/D21/D23/D15/D18 的方向、owner、证据；新增 LubanPart/FeatureInstance/ConfigOverlay/fault/feature-set 对象；Stage 0a/0b 与未决 owner/ARB/法务事项（U1–U13）；K1 conditional、S5 local+HubMock/ S6 read-only+temp write-import/ S8-S9 temp PASS、S3/S7/S8 real-geometry PARTIAL/PASS（product seams BLOCKED）、N4 枚举契约（matrix + attribution）PASS（arbitrary geometry/independent solver 不宣称）、N9 temp/N10 benchtop、GPL/U12 stop-ship；不宣称 |
| [architecture/S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md](./architecture/S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md) | **S6 产品写入口 inventory + 再审计（只读分析；非提交/发布证据）**：34 个顶层写/import/push 入口与 gate 插入点；初始发现已由 schema 1.0.2 + DocumentVersionGate + 入口接线闭合；2026-12-02 隔离栈 E2E v1 47/47 拒绝且零写 + 前端 2/2，v2 93/93（真实 changeset inbound/positive push/hostile 状态拒绝、createAssembly ACL enforce、25 项零写）；local-sink + `finalizeSession` abandon-before-close；gate-only 第一批已提交（public `a72bb2e…` / private `2d740b5…`），D27 第二批已提交（public `339d7824` / private `f9a097e`）；**OPEN：`DOC_VERSION_MISMATCH` inbound 仅单测、ARB/schema freeze** |
| [architecture/STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md](./architecture/STAGE-0B-K1-ARB-DECISION-PACKET-2026-12.md) | **K1 ARB 决策包（Owner+ARB approved plan A 2026-12-01；owner acting as ARB；不是冻结）**：方案 A extractor 签名+FC-A..G fail-closed、对称/多交叉 spline/cubic/wave-f out-of-full；方案 B 先做 M5；给出 K1 证据、Stage 1 入口影响、ARB 裁决点；仍不宣称 full spline/冻结 |
| [architecture/STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md](./architecture/STAGE-0B-S9-SCHEMA-DECISION-PACKET-2026-12.md) | **S9 Schema 决策包（Owner+ARB approved plan A 2026-12-01；owner acting as ARB；不是冻结）**：语义对象集/所有权/级联（Feature/Port/Instance/Part/Body/ConfigOverlay/fault/feature-set）；Part 字段按 U3 收窄；config cleanup A1（级联+audit）；最终 BIS 基类/几何映射留 schema ADR；temp schema 不冻结 |
| [architecture/STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md](./architecture/STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md) | **Stage 1A 入口决策包（STRICT GATE / Owner A 2026-12-01；D26 本地/LAN 收窄）**：Owner 授权 0b gate-only 实现（AIRR/ADR/回滚）；K1/S9 owner+ARB 方向有效但不构成入口；N6 转未来 backend（当前 SolveSpace）；N7/GPL、本地/LAN Hub 语义（会话隔离/ACL/单写租约/归因）、S6 产品 gate、schema/legal、config/N10/N9 残余必须全部先关闭；生产 OAuth/registry/K8s 转发布里程碑；Stage 1A 未启动，Stage 1 NO-GO |
| [architecture/STAGE-1-ENTRY-SIGNOFF-MATRIX-2026-12.md](./architecture/STAGE-1-ENTRY-SIGNOFF-MATRIX-2026-12.md) | **Stage 1 入口签字矩阵（Owner consolidated signoff 2026-12-02；工程 E1–E8 未全关）**：工程关闭项 E1–E8、Owner/ARB/Security/Legal/Release 签字项 S1–S10、schema/config/cursor/N9/N10/N8/N7 ballot、最小签字集与残余登记；不改变 0b Gate NO-GO/G0–G3 状态 |
| [architecture/STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md](./architecture/STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md) | **Owner 合并签字记录（chenjinxian，2026-12-02）**：S1–S10 责任与决定、N7/GPL 内部使用/不分发风险接受、N9 R4/R13–R15 不豁免、Stage 1 仍待 E1–E8；不冒充独立 Legal/ARB/Security 意见 |
| [architecture/G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md](./architecture/G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md) | **G0/G1 独立只读评估（2026-12-05）**：G0 NO-GO（决定/ADR/spike/法务/one-way-door 未闭）、G1 0/15（10 项 partial、5 项无充分证据）；近期 Stage 1 签字不改变 Gate；给出关闭顺序 |
| [architecture/G1-CLOSURE-STATUS-2026-12-05.md](./architecture/G1-CLOSURE-STATUS-2026-12-05.md) | **G1 工程关闭状态更新（非 Gate 签字）**：逐项 #1–#15 证据/剩余缺口；#3/#6/#7/#11/#13 实现级关闭、#1/#10 证据完整、#8/#9 已实现但 flag 默认 OFF/缺真实栈 canary、#2/#4/#5/#12/#14 partial、#15 需 ARB；G1 formal 仍 0/15 |
| [architecture/G1-15-SCOPE-DECISION-PACKET-2026-12-05.md](./architecture/G1-15-SCOPE-DECISION-PACKET-2026-12-05.md) | **G1 #15 范围裁决决策包（Proposed；非签字/非关闭）**：原文判据与 A（产品功能广度）/B（字面依赖）两种解释；G1 基线 `b92a2d8fa4` 以来公开变更分类与依赖清单；Stage 1 本地/LAN 推荐 A+（A+依赖允许清单）；Owner/ARB 裁决模板、证据要求、回滚与真实阻塞项；不改变 G0 NO-GO/G1 0/15/Stage 1 NO-GO |
| [architecture/MODELING-ARCHITECTURE-PROGRAM-2026-12.md](./architecture/MODELING-ARCHITECTURE-PROGRAM-2026-12.md) | **建模链路技术架构审核与 MAP 开发计划 v2.1（Proposed；非 Gate/非实现授权）**：草图/约束/求解器→region→特征→执行器/树→内核/持久化→undo/cache/数据全链审计；11 类静默改指风险、单输出/无 ports、无 per-feature paramsVersion、拓扑/body 身份、公开 typed tabs/config 契约缺失；Onshape SK/OP/Part Studio 规格复核后新增草图域、参数/单位/表达式/变量、Query/Selection、FeatureDefinition/OpDefinition、body-set、122 接口 registry、GeometryService/四平面与 EDE 角色；v2.1 第二轮充分性验证再补拖动增量求解/DOF 诊断/推断引擎、op→kernel 能力矩阵与五类高风险 spike、互操作（STEP/Import 身份/可替换翻译器）、GeometryService 进程拓扑（GS 进程池+resolve-then-ship+CAS+revision 定义）、recipe 自定义特征、mate connector 身份、协同路线、Part 元数据/工程图锚点/可视化契约；MAP-I1..I28 不变量、MAP-D1..D22 决策提案、AG0–AG7 correctness gates、WP-00..23、AT-01..25、迁移/回滚；商业部署不在当前优先级 |
| [architecture/AG1-EXECUTION-PLAN-2026-12-06.md](./architecture/AG1-EXECUTION-PLAN-2026-12-06.md) | **AG1 执行计划（2026-12-06；Phase A 已完成，非 Gate/非实现授权）**：Phase A 架构证据闭环（registry 153→122 页账、158/150/28 候选、23 suites/311 cases 可执行、AIRR 红队 36 findings、两份实现级设计包）；Phase B 的 AIRR 门禁已于 **2026-12-06 Owner 批准 OD-01..OD-05**，实施按 `AG1-IMPLEMENTATION-KICKOFF` 逐域执行；不改变 G0 NO-GO/G1 0/15/Stage 1 未启动 |
| [architecture/MAP-FULL-WBS-2026-12-06.md](./architecture/MAP-FULL-WBS-2026-12-06.md) | **MAP 全量 WBS（2026-12-06 工作版）**：AG1–AG7 全部步骤、依赖与阻塞（架构证据、命名/参数/草图/查询实现、特征平台、执行/GS、命令/undo/协同、内核/求解器、装配/工程图、工业化 Gate、横切）；明确本轮 ACTIVE（剩余 16 suite、registry 深挖、AIRR 红队、实现级设计）；**ADR-MAP-15 + 四份 AIRR 已 Owner approved 2026-12-06，Phase B 按启动计划逐域执行，仍受 schema/migration/ADR、私有仓、Legal、clean commit 门**；**2026-12-06 后续 B0-NAMING/QUERY/SKETCH 设计与 PARAMS P-1/ADR-0020 已批准，D-I 仅 B0 硬不变量部分批准**；**B1-PARAMS-SHARED 已完成 shared-only P-1=A（B-02 仍 NEXT：P-2..P-8、web/backend 类型门、schema/迁移/配对发布未完成）**；**B1-SKETCH-SHARED/FIX/FIX3/FIX4 已完成 shared-only 草图 v2 schema/IR parser 第一切片与复核修复（2026-12-07 FIX4 历史时点；shared 46 files/1578 tests、modeling 34 files/1233、freeze `c62d1a58…`、bundle `a59829b6…`（clean，ci/release PASS；以生成时点计）；RPC 1.87.0/1.1.0、IPC 1.1.0 未变（2026-12-07 R1 后 Feature RPC **1.88.0**，ADR-MAP-16 DRAFT；R1-FIX 后 shared 47/1619（R2-WEB-FIX 后 47/1620）、modeling freeze `35b19c43…`；R1 clean bundle `745410db…`（source `36df28a2…`、ci/release PASS）为历史 clean 时点，当前 clean bundle `15c234d9…`（source `0e04e95d…` clean、ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；R1 时 backend/web 未接线，R2 起局部只读接线（见下））；FIX 关闭 3 P1 + 关键 P2，FIX3 关闭 v1 vertexIds 兼容、non-own-data 短路、嵌套 point/Quantity 白名单 3 P2，FIX4 关闭 legacy snapshot own `__proto__`/hash 不一致 P1 并严格拒绝稀疏/undefined/accessor/非 plain/循环；B-03/B-04 仍受 X-05/X-11/S-4/AT-12/NR/conic、backend/native/迁移/真栈门）**；**2026-12-07 B1-QUERY-BACKEND-ANCHOR 私有 backend resolver 第一切片 DONE（17 tests + NAMING 48；无 RPC）**；**2026-12-07 R2-BACKEND（私有 backend，默认 off v2 门/校验/读投影）与 R2-WEB（apps/web 只读 v2 消费；R2-WEB-FIX 关闭 P0 确认门与 trustedBodies/sketch 读入口/BodyRef v2 等 P1；198 files/3212 tests（R2-WEB-FIX 时点；DOCS-FINAL2 200/3223；DOCS-FINAL3 最终 202/3272，build/lint/typecheck:e2e PASS）、shared 47/1620；真栈/配对发布/v2 写未做）DONE**；不替代 ADR/AIRR/Gate |
| [architecture/AG1-HARNESS-FINDINGS-2026-12-06.md](./architecture/AG1-HARNESS-FINDINGS-2026-12-06.md) | **AG1 harness 执行发现（2026-12-06）**：registry 已证 153→122、未证 158/150/28；sketch 暴露 image profile 资格、conflict 状态、under-constrained 输出可消费性、Tolerance 子族适用性、reference 术语 5 个空洞；AIRR 登记 TopologyRef/SketchVertex/变量 history/前端传播/FeatureOp 幂等等实现级冲突；所有 runner 为合成模型，非产品/Gate 证据 |
| [architecture/ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md](./architecture/ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md) | **Onshape SK/OP/Part Studio 规格与 MAP 对齐审核（Proposed；只读分析）**：SK 15 函数/13 实体、OP 55 op、Part Studio 122 非概念接口；逐层 gap（草图子实体/construction/solve、Context/Query/op provenance、单位/表达式/变量、选择传播/有序、122 registry、UI/dialog、body-set/part、config 定义）；结论 MAP 方向正确但非最优，须补齐四平面+三语义层；已补记 MAP v2.1 第二轮充分性验证（拖动/诊断/推断、kernel 矩阵、互操作、GS 进程拓扑、recipe/mate/协同/元数据）；不宣称 Gate/122 已完成 |
| [architecture/MAP-AG0-DECISION-PACKET-2026-12.md](./architecture/MAP-AG0-DECISION-PACKET-2026-12.md) | **MAP AG0 决策包（Owner chenjinxian 2026-12-05 批准；AG0 已关闭进入 AG1）**：MAP-D1..D22 逐项选项/推荐/代价/回滚；6 个立即单行道；与既有 K1/D1/D11/D17/D19/D20/D21/D23 冲突裁决表（C-1..C-13）；ADR 登记册（ADR-MAP-01..14）；单行道登记册 OW-1..17；122 registry schema+对账计划+needs-review 清单、P0 不变量 owner/harness 映射+harness 骨架与 **23 个 suite / 311 cases** 可执行参考切片（identity/query/gs/params/sketch/interop/mate + eval-separation/command/history/outputs/config/contract/snapshot/undo/migration/preview/refs/security/op/bodyset/evaluator/interaction；`scripts/map-harness/`；合成模型，非产品证据）已交付；**许可项（Slvs/STEP/InterOp/OCCT/GPL）保持 blocked 待独立 Legal；recipe 产品化与 presence/comments 实现须另行决定；不替代独立 ARB/Legal 意见** |
| [architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md](./architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md) | **ADR-MAP-01 Feature/Op 分层与四平面（Owner 2026-12-05 批准，按红队复核修订版）**：Document/Definition/Modeling/Projection 四平面；FeatureDefinition/Instance → GeometryOp SPI → kernel；op 在 GeometryContext 执行、OpResult/provenance；EDE 仅可选存储/通知适配器（非 projection、非执行器）；单 evaluator；ordered history；保留 P0-05 管线（FeatureOp 唯一外部写信封、EditTools 标准 IPC、GeometryOp SPI 仅内部）；partial 默认非持久；迁移/回滚/验收/不宣称 |
| [architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md](./architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md) | **ADR-MAP-02 GeometryService 进程拓扑（Owner 2026-12-05 批准，按红队复核修订版）**：同机 GS 进程池 + MS 拥有 briefcase/writeback；EvalRequest/ArtifactManifest 带 sourceToken{changesetId,journalSeq,sessionId,branchId}+command{opId,baseRevision}+digest；MS 只解析文档锚点、op 内查询由 GS 求值不回调；写回事务内重查、stale 零写入；CAS + 脏端口物化（逻辑组可含多物理事务）+ bytes/changeset 预算；revision 最小单调 journal seq 在 AG3 前交付；读路径 MVCC 或 recheck；TileRpc 通道兼容 + GS→MS 预览适配器；角色分离（唯一可写 MS/GS worker/专用 Slvs worker/document actor）；拒绝 worker-threads-only 作崩溃隔离 |
| [architecture/PART-STUDIO-INTERFACE-REGISTRY-RECONCILIATION-2026-12.md](./architecture/PART-STUDIO-INTERFACE-REGISTRY-RECONCILIATION-2026-12.md) | **Part Studio 接口 registry 对账计划（AG0 交付）**：158/150/122 与 56+81+16=153 口径对账与去重规则；配套 `docs/parity/part-studio-interface-registry.schema.json`（registry 行 schema）、`docs/parity/part-studio-interface-needs-review.json`（needs-review/live-required 清单）与 `docs/parity/validate-registry.mjs`（结构校验）；已生成 `docs/parity/part-studio-interface-registry.json`（**122 非 X + 4 X = 126 行**，acceptance 非空；reconciliation=**unreconciled**，150/153 对账仍未闭合）；不宣称接口已实现/已冻结 |
| [architecture/PART-STUDIO-INTERFACE-RECONCILIATION-CLOSURE-2026-12-06.md](./architecture/PART-STUDIO-INTERFACE-RECONCILIATION-CLOSURE-2026-12-06.md) | **Part Studio 接口对账闭合报告（2026-12-06）**：`docs/parity/part-studio-interface-page-map.json` 154 行（153 页 + 1 spec-only）；证明 **153−21 concept−4 metadata−7 variant+1 Quadrant=122**、S1/S2/F1/F2/F3 与 registry 一致；158−153 的 5 页、150 语义枚举、28 concept/metadata 缺口因缺 P0.0/P0.1 证据仍未证明，**status 保持 unreconciled**，`--expect 122` 仍按设计拒绝 |
| [architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md](./architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md) | **ADR-MAP-03 持久身份与引用服务（AG1，Owner 2026-12-05 批准）**：身份总原则（name 非位置、签名仅 matcher、文档作用域、永不复用）；Sketch/Vertex/Curve/Constraint/Region、TopologyRef、BodyId/PartId/BodySet、OutputRef、FeatureInstancePath、OccurrencePath、MateConnectorRef（AG1/AG2 冻结）、Config/Document/Workspace/VersionRef；ID 分配/派生/生命周期（split/merge/copy/fork/import/pattern）；resolved/ambiguous/stale/unsupported fail-closed；K1 plan A 修订（命名所有权/生命周期，非从无到有造 ID）；mate connector 一等输出实体；迁移 dual-read/legacy-unresolved |
| [architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md](./architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md) | **ADR-MAP-04 参数/单位/表达式/变量/公差（AG1，Owner 2026-12-05 批准）**：统一 ParamValue 代数（number/expression/quantity/reference/query/array/tolerance）；单位/量纲/函数/幂/`%`/三角（度）；表达式与快照分离、失败不回退 0；变量=history 行、Variable Studio/measured/CSV/查询变量；全平台唯一共享 Tolerance DTO（草图/drawing/PMI 同源）；条件字段/判别 union；与求解器契约同批评审（AG1 上移），避免全尺寸二次迁移 |
| [architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md](./architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md) | **ADR-MAP-05 草图域与求解器中立契约及交互（AG1，Owner 2026-12-05 批准）**：13 类实体/SketchVertex/construction/reference/annotation；约束 catalog 对照 §3.5.2 全表 16 行+尺寸子族+continuity G1/G2/G3；绑定创建时持久（禁 nearest-point 重绑）；求解器中立 IR（SLVS 专有物不过 backend）；SketchSolveResult（DOF/status/residual/solverId/version/tolerance/seed/solvedHash/validity）与 SketchOutput（按 revision）；拖动增量求解/accept-as-driven 诊断/推断 provenance；region/profile 提取语义；求解确定性 AG1 冻结、AG5 仅可替换；**2026-12-08 D-2026-12-08-04 修订：共享顶点身份（additive `sharedOwners` + 单一 `SketchVertexId` + per-owner role；shared parser/assembler 测试已落地；未产品启用/未发布）** |
| [architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md](./architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md) | **ADR-MAP-06 Query/Selection 代数（AG1，Owner 2026-12-05 批准）**：QuerySpec union（entity/createdBy/modifiedBy/splitBy/ownerBody/adjacent/tangent/convexity/pattern/upstreamFeature/union/intersect/subtract/literal）；SelectionSpec（filter/min/max/mode/ordered/propagation）；Create Selection 传播映射；Query Variable=命名 QuerySpec history 行；op 内查询在 GeometryContext 求值（非文档锚点）；resolved/stale(missing|revision)/ambiguous(>1)/unsupported fail-closed；RefScope 复用 ADR-MAP-03 |
| [architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md](./architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md) | **ADR-MAP-07 122 接口 registry + Feature/Op SDK（AG2，Owner 2026-12-05 批准）**：Manifest-first interface registry（interfaceId/family/variant/paramsVersion/definitionVersion/ports/field metadata/defaults evidence/conformance）；FeatureDefinition/Instance；OpDefinition/OpRegistry；recipe（origin/trust/recipeHash、结构式沙箱、AI agent 一等作者、version pin）；21 类型为迁移子集；needs-review 不冻结 |
| [architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md](./architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md) | **ADR-MAP-08 有序历史与直接编辑（AG3，Owner 2026-12-05 批准）**：historyPosition 唯一语义、依赖合法 insert/delete/reorder/rollback/suppression、edit 回滚到创建态、Final、paused regeneration、状态机；变量/查询变量/composite/derived/sketch/plane/mate/direct edit 树行；feature pattern/mirror reapply 子图引用重映射（FeatureInstanceId 持久）；direct edit 作为 direct feature record 入同一历史（GeometryOp + EditTools 标准 IPC）；canonical port elements 保留为存储模型、执行权威迁 GeometryService |
| [architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md](./architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md) | **ADR-MAP-09 命令/undo/协同预留（AG4，Owner 2026-12-05 批准）**：durable command/session undo/changeset 三分离；opId/baseRevision/idempotency/actor/groupId/receipt；AG2 最小单调 journal seq；一逻辑组可含多物理事务；一次 accept/cancel 一 undo；push 边界 forward-revert；协同预留（per-op events、锚点 FeatureId/EntityRef 非行号、租约交接 journaled、presence 零几何写）；多写者仅 server-authoritative（排除 OT/CRDT） |
| [architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md](./architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md) | **ADR-MAP-10 内核/求解器能力矩阵（AG5，Owner 2026-12-05 批准）**：55 op + F2/F3 → kernel 能力族分级（LOW/MEDIUM/HIGH/blocked-license）；五类高风险必须先 spike（blend 溢出/变半径/全圆角、分模线/整体拔模含等倾线、delete/replace face 修复、offset 鲁棒性+thicken 改道、曲面连续性+自阴影/等倾线）；healing = licensed-scope 局部修复 + fail-closed；TrueForm M0→usable 阶梯；eval envelope 记录 kernel/solver 版本/容差/seed |
| [architecture/ADR-MAP-11-interop-and-import-identity-DRAFT.md](./architecture/ADR-MAP-11-interop-and-import-identity-DRAFT.md) | **ADR-MAP-11 互操作与导入身份（AG3，Owner 2026-12-05 批准）**：首日格式（STEP in/out + STL out + DXF in/out + 图片/CSV）；STEP 双轨可逆评估（ACIS InterOp ∥ 商业 SDK；OCCT fallback 须 Legal；自研仅长期）；ImportExportJob 在 job plane（quota/audit、不进 MS 事件循环）；import = import feature + origin:"imported" + 重生成 ID + re-import remap；mesh geometryKind 保真；导出只读 valid revision；翻译器版本化可替换 IO SPI |
| [architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md](./architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md) | **ADR-MAP-12 mate/3D 求解器/装配边界（AG6，Owner 2026-12-05 批准）**：MateDefinition（两个 OccurrencePath 限定的 connector ref + 类型 + DOF 集 + offset/limits）；10 种 mate 类型 DOF catalog + Relations；独立 solver-neutral 3D 约束 IR（绝不复用 2D 草图求解器）；实例变换/occurrence placement；composite part 独立 PartId；Derived 经 opMergeContexts + trackThroughMerge；BOM 读模型；in-context 编辑边界 |
| [architecture/ADR-MAP-13-config-definitions-DRAFT.md](./architecture/ADR-MAP-13-config-definitions-DRAFT.md) | **ADR-MAP-13 配置定义（AG2，Owner 2026-12-05 批准）**：区分 ConfigContext（选中值）与配置定义/规则（Part Studio 事实）；configuration properties、per-feature configure（suppress/param/list）、variable overrides、configured properties、visibility conditions、input propagation；单树 + 版本化 overlay（非 per-config 树）；version+config pin 无 head fallback；config-aware eval/cache/ref/tree/BOM；删除 feature 的 overlay cleanup |
| [architecture/AG1-OWNER-DECISIONS-2026-12-07.md](./architecture/AG1-OWNER-DECISIONS-2026-12-07.md) | **AG1 Owner 决策记录（OWNER APPROVED 2026-12-07，chenjinxian，owner-acting；非 ARB/Security/Legal、非发布/Gate）**：Sketch v2 红队最小集 S-01..08（下游阻断/内容 revision+单调 journal/事务外求解/nominalSource+SHA-256/replaceSketchDesign 受控/designHash 固定/greenfield+externalRefs 只读/首切片五实体）；Query-GS-Manifest 全部推荐项（Q7-A 新增只读 RPC + 新 ADR + ADR-MAP-16 修订 + journal 前置；N-4 cache-only + 独立 schema 版本；GS 同机池 + MS 单点写回 + artifact 安全门；MF-A + contractHash/registryVersion）；Assembly 维持 AG6、仅 prototype/test-only、NamingService-only、reference solver 测试；拓扑身份 Write-time seed + OutputRevision。仍须 ADR/AIRR/冻结/配对发布；legal blocked |
| [architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md](./architecture/AG1-OWNER-DECISION-PACKET-2026-12-06.md) | **AG1 Owner 决策包（OWNER APPROVED 2026-12-06，OD-01..OD-05；OD-06 PENDING；后续 B0/P-1/D-I 部分批准见 §0.0.1）**：Owner chenjinxian 逐项批准 ADR-MAP-15 与四份 AG1 AIRR（“批准全部（Owner 签字）”，非附条件；owner-acting，非独立 ARB/Security/Legal）；逐项签字人/日期/范围、A1 开放问题转实施待解项；**2026-12-06 后续：B0-NAMING + D-B0-01..08、B0-QUERY Q-1/Q-2、B0-SKETCH B0-OD-01 批准；PARAMS 仅 P-1=A/ADR-0020 批准（P-2..P-8 仍为 B1 门）；D-I 仅 B0 硬不变量部分批准，绝对数值仍 Pending**；不等于格式冻结/实现完成/release/Gate，许可项仍 blocked；**2026-12-07 DOCS-FINAL2 复核（#339）：OD-01..OD-05 批准记录在位（ADR-MAP-15 + 四份 AG1 AIRR）；OD-06/D-I 绝对数值仍 Pending；HEAD=origin=06cb818307（已 push），未 release**；**2026-12-07 DOCS-FINAL3 §0.0.4：web 最终 202/3272；R1 `RAW_OP_KEYS` 关闭；2026-12-07 DOCS-X31 后续：X-30 定为 recreate-only、X-31 关闭、X-32（迁移原子性）登记；X-07 残余仍 open；D-I 数值仍 Pending；无 release/artifact 1.88/真栈/Gate/Stage** |
| [architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md](./architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md) | **AG1 实施启动计划（2026-12-06，Owner approved 后的逐域执行）**：实施顺序（身份→参数→查询→草图）与依赖、每域首个可执行切片、fail-closed 不变量、开放决策（B-15/PARAMS Any/QUERY 勘误/SKETCH X-05 等）、跨仓影响、测试门；**2026-12-06 后续：B0-NAMING/QUERY/SKETCH 设计与 PARAMS P-1/ADR-0020 已批准；P-2..P-8、X-05/X-11/S-4/AT-12/NR/conic 仍为 B1 门；D-I 仅 B0 硬不变量部分批准**；明确不授权 release/Gate/独立意见/许可，Phase B 不一次性全开 |
| [architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md](./architecture/D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md) | **D-I 性能预算提案（Owner 2026-12-06 部分批准 B0 硬不变量；绝对数值待首个生产构建基线）**：B0–B4 分层与 H/A/R/M 分类；首切片/建模链/装配/多用户候选预算与测量协议；**仅批准 flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener、pick/hover 零服务端调用、取消 ≤100 ms 且零半写、冷开 target/head 不变为首切片门**；PB-WS-01..09 等绝对候选值、+5%/+10% 回归、参考基线未批准；OD-06 仅部分批准；E-01..E-07 已由 N9C 隔离栈运行（E-01/02/03/05 PASS、E-04/06/07 PARTIAL；D-I 性能测量仍 not-run）；不等于实测/达标/SLO/release/Gate；2026-12-07 DOCS-FINAL3：web 最终 202/3272 tests PASS（WEB-FIX-2），D-I 数值仍 Pending、性能测量仍 not-run |
| [architecture/AIRR-AG1-NAMING-2026-12-06.md](./architecture/AIRR-AG1-NAMING-2026-12-06.md) / [PARAMS](./architecture/AIRR-AG1-PARAMS-2026-12-06.md) / [SKETCH](./architecture/AIRR-AG1-SKETCH-2026-12-06.md) / [QUERY](./architecture/AIRR-AG1-QUERY-2026-12-06.md) | **AG1 四份 AIRR（Owner approved 2026-12-06；owner-acting，非独立 ARB/Security/Legal；implementation authorized within each scope）**：持久命名、参数/单位/表达式/公差、草图域/求解器中立、Query/Selection；逐项复用矩阵（BIS/EC/EDE/editor/shared/私有 backend）、跨仓影响、数据/迁移、测试与回滚；原开放问题/条件保留并转实施待解项；**AIRR-SKETCH §0.4 实施前文档修订已于 2026-12-06 按 B0-SKETCH 完成**；**AIRR 批准 ≠ B0 schema/迁移设计批准**；不等于格式冻结/实现完成/release/Gate |
| [architecture/AG1-AIRR-REDTEAM-2026-12-06.md](./architecture/AG1-AIRR-REDTEAM-2026-12-06.md) | **AG1 AIRR 红队复核（36 findings：1 Critical/9 High/16 Medium/10 Low）**：Q-1 BodyRef/ECInstanceId 与 ADR-MAP-06 冲突；CC-1 mixed-version zod strip；S-1 SKETCH 缺 ADR 门禁；N-1 旧身份迁移不可判定；P-1/P-2 Any/表达式形态；裁决建议 NAMING/SKETCH/QUERY Not ready、PARAMS Ready with conditions（仅建议，Owner 决定）。**2026-12-06 后续：四份 AIRR 已获 Owner 批准（OD-01..OD-05）；findings 转实施待解项，不因批准关闭** |
| [architecture/AG1-DRAFT-REDTEAM-2026-12-07.md](./architecture/AG1-DRAFT-REDTEAM-2026-12-07.md) | **AG1 三份 DRAFT 红队评审（2026-12-07；不构成批准）**：SKETCH-V2-PERSISTENCE/DECISION-PACKAGE-QUERY-GS-MANIFEST/AIRR-ASSEMBLY-MATE 共 35 findings（8 Critical/11 High/12 Medium/4 Low）；五大单向门风险：Assembly 越过 AG6/ADR-G0-08 门与身份契约冲突、Sketch v2 outputEligible 权威矛盾、sketchRevision/assemblyRevision 与 undo 单调性冲突、Query compiled refs/GS artifact tenant-ACL-GC/manifest contractHash/Q-7 sourceToken 缺口；Q7-A 未偷渡但须修订 ADR-MAP-16 非目标；每份附 Owner 最小问题集；隐私/许可未发现新问题 |
| [architecture/ADR-MAP-17-21-REDTEAM-2026-12-07.md](./architecture/ADR-MAP-17-21-REDTEAM-2026-12-07.md) | **ADR-MAP-17..21 + 实施计划红队评审（2026-12-07；不构成批准/不阻断记录本身）**：41 findings（8 Critical/16 High/13 Medium/4 Low）；八大单向门：双 journal 权威（RT-02）、双 undo（RT-03）、S-01 下游门缺失（RT-04）、FNV/SHA-256 迁移哈希冲突（RT-05）、N-4 compiled cache 语义矛盾（RT-06）、Q-7 historyPosition/sourceToken/获取与跨文档绑定（RT-07/09）、GS GsQueryNode/digest v1-v2/resolverVersion（RT-08/10/11）、Manifest sketchManifest 与非 21 行 hash 覆盖（RT-12/13）；结论：J-01/J-02、Q-7、N-4、GS、Manifest S0、Sketch RPC 在对应 Owner/ARB 问题解决前不得编码；Q-7 未偷渡；无虚假 ARB/Gate 声明；**2026-12-07 Owner D-2026-12-07-06 recorded rulings；ADR-MAP-17..21 已更新；coding still requires ARB review** |
| [architecture/AG1-CONTRACT-HARDENING-2026-12-06.md](./architecture/AG1-CONTRACT-HARDENING-2026-12-06.md) | **AG1 契约硬化决策（2026-12-06）**：逐项关闭 1 Critical + 9 High（PersistentRefV2 ID-only、mixed-version 写者门/unknown-key passthrough、legacy 迁移默认 fail-closed、MS 唯一 ID 权威、Any 只读、表达式文本+parserVersion、Sketch ADR 门禁、旧 solved 坐标只读、五个 sketch 空洞、nodeId 规则）；记录 Owner「继续」指令但明确不替代 ARB/Legal、不关闭 Gate；**2026-12-06 后续：四份 AIRR 已获 Owner 批准，本备忘录决策仍需在批准记录/ADR 勘误中逐项确认（G-01）** |
| [architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md](./architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md) | **ADR-MAP-15 Sketch 实现/迁移（Owner approved 2026-12-06；DRAFT 文件名保留为历史标识；owner-acting，非独立 ARB/Legal）**：drag-session RPC/帧零写/单 undo、SketchDefinitionV2/paramsVersion、旧 solved 坐标只读迁移、13 实体/profile、solver-neutral IR、5 个 harness 空洞裁决（image/conflict/under-output/Tolerance 表/reference 术语）；implementation authorized within scope，但仍受 §12 未决项/schema/迁移评审/X-05/X-11/配对发布门；不等于格式冻结/实现完成/release/Gate；**2026-12-08 D-2026-12-08-04 修订：§3.6 共享顶点身份（additive `sharedOwners`，旧单 owner 设计/designHash 不变，merge 为编辑非迁移，非 canonical/重复 ownership fail-closed）** |
| [architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md](./architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md) | **ADR-MAP-16 Feature RPC v2 additive fields（DRAFT；Owner/ARB TBD，未签）**：只对现有 `LubanFeatureRpcInterface` DTO 增加 optional v2 字段（`FeatureTreeEntry.featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?`、`BodyRef/BodyInfo.bodyId?/partId?/refVersion?`、`SketchDto.paramsVersion?/sketchRevision?/designHash?`、`SketchRegionDto.regionId?/signature?/sketchRevision?/paramsVersion?`、拓扑 `edgeRefV2?/faceRefV2?/faceRefsV2?/neutralFaceRefV2?/endFaceRefV2?` canonical `EdgeRefV2`/`FaceRefV2`）；不改方法、不新增方法、**不新增 `resolveQuerySpec`**（Q-7 未批）、不改 legacy RPC 1.1.0/IPC 1.1.0、不做第二套 DTO；版本 1.87.0→**1.88.0**（iTwin 握手：1.87 backend 不能服务 1.88 web；1.88 backend 可服务 1.87 web，故不得声称精确握手保护，v2 下发须应用层版本能力门/等值 pin=**R2 门**；shared→backend→web 配对；release 前 clean bundle）；R1 时 backend/web 未接线，R2 起局部只读消费（backend 默认 off、web v2 编辑禁提交）；未配对发布、不勾 Gate |
| [architecture/ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07.md](./architecture/ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07.md) | **PSBRep op32/33/36 持久拓扑 id cardinality（DECIDED，下游迁移已实现；不是 Gate/发布关闭）**：native 缺省 `Cardinality::Unique`（`missing-topology-id`/`ambiguous-topology-id` fail-closed），`allowMultiple:true` = Any 并回调 `matchCount`/`cardinality`；editor-common 新增 `TopologyIdQueryOptions`/`TopologyIdMatch`/`TopologyIdResolution`/`resolveTopologyIds`/稳定码 `ambiguous-topology-id`，`facesFromId`/`edgesFromId` 严格默认、`edgesFromOwnId` 保留分裂片集默认；私有 backend 调用点按 strict/set 分类（fillet/chamfer/shell/draft faces/moveFace/faceExtrude/sketch projection = Any；draft 中性面/mirror/upToSurface = strict）；core 顶层请求键不变；未真栈/未发布；X-07/X-30/X-31/Gate 不变 |
| [architecture/AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md](./architecture/AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md) | **AG1 CommandJournal 单权威状态（2026-12-07；私有 backend StandaloneDb/单测；未接 Q-7/未发布/不勾 Gate）**：ADR-MAP-09 CommandJournal 为唯一持久 journal/undo 权威；既有 `OpLogEntry opType=commandJournal`、payload v1、无新 EC schema；文档级单调 seq、previous 链、同 EditTxn、幂等（key+payloadHash，同 key 同 hash replay）、native undo 后 append-only reanchor、feature/sketch/migration 接线；读模型含 document/workspace/tenant、同 revision historyPosition、四字段 SourceToken；证据：定向 21/21、全量 3852 pass+1 expected/24 skip、tsc/eslint clean；X-34 durable non-undoable high-water 已实现（跨重启/undo/失败组 no-reuse；reserve-before-commit；正式 schema 迁移待 ARB）；sync getSketch v2 无 output 已 fail-closed；J-02a 内部 token 服务已实现（MS minted、scope 绑定、same-revision position；23 tests；无公共 RPC）；开放：bootstrap 限制、J-00 ARB 记录、公共幂等信封、tenant null 策略、epoch refresh、Q-7 未实现 |
| [architecture/AG1-SKETCH-V2-RPC-STATUS-2026-12-08.md](./architecture/AG1-SKETCH-V2-RPC-STATUS-2026-12-08.md) | **AG1 Sketch v2 RPC/Web 状态（2026-12-08；shared 1.89.0 + backend handler + web 只读，默认 off；未发布/不勾 Gate）**：新增 `getSketchDesign`/`applySketchEdit`/`FeatureOpResult.sketch`；三 base pins、严格 batch ops/draftKey/上限、designHash 收紧；backend `RPC_SKETCH_V2_MODE=off|shadow|enforce`（off 零解析、shadow 事务外 preview 零写、enforce 单 EditTxn + journal/Naming/idMap）；web `VITE_SKETCH_V2_MODE` 只读摘要、v2 legacy 写 fail-closed；证据 shared 49/1703、backend 18+178/全量 4100、web 208/3496；未做 v2 editor/drag/createSketchV2/output producer 启用/真栈/配对发布 |
| [architecture/AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md](./architecture/AG1-SKETCH-OUTPUT-STATUS-2026-12-08.md) | **AG1 SketchOutput 生产者状态（2026-12-08；私有 backend、默认 off、enforce 被 schema ADR 阻断；非发布）**：point/line/circle/arc 确定性提取（精确面积/洞/岛/signature）、`NamingService` sketchRegion 身份+signature matcher、SketchOutputRecord 值对象/校验/outputHash、`SKETCH_V2_OUTPUT_MODE=off|shadow|enforce`（shadow 零写；enforce `sketch/output-record-schema-unavailable` 零写）、统一 `sketch/output-unavailable` 与 region 错误、v2 绝不回退 legacy；证据：65 passed+1 skipped 定向、全量 3982 pass；1.0.5 schema 与共享顶点身份已实现；四线矩形/弧环/洞/岛 StandaloneDb enforce PASS（RegionId+Naming+gate）；仍待产品 merge/join 编辑面、真栈、region tombstone/split/merge、outputRevision 存储、undo |
| [architecture/AG1-SKETCH-SOLVER-STATUS-2026-12-08.md](./architecture/AG1-SKETCH-SOLVER-STATUS-2026-12-08.md) | **AG1 Sketch Solver 核心端口状态（2026-12-08；私有 backend、默认 off、非产品启用/非发布）**：`sketch-solve-port-v1` 包裹共享 `SolverNeutralSketchIR`（base pins/seed/严格 parse/solvedHash 重算）；复用现有 slvs worker（pool 1、有界队列、硬 deadline kill、重启）；事务外求解/事务内写；failed/over 零写、under `outputEligible=false`；`SKETCH_V2_SOLVER_MODE=off|worker`；drag/accept-as-driven/inference 与 fitSpline/部分映射明确不支持；证据：35 新测试+58 定向、真实 worker smoke、全量 3925 pass；开放 tolerance/mapping/soft-deadline/pool ownership/SketchOutput-Region |
| [architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md](./architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md) | **AG1 RPC v2 写切片状态（2026-12-07；实现+StandaloneDb/单测证据；未配对发布/不勾 Gate）**：后端 `RPC_V2_WRITE_MODE=off|shadow|enforce`（默认 off；enforce 同事务 ParamsEnvelope+paramsVersion=2+featureInstance；v2 拓扑/body ref 经 Naming ledger/scope 只读解析；groups/sketch v2 未做）；web `VITE_RPC_V2_WRITE_MODE` 创建/编辑门、canonical body/edge/face target refs、稳定拒绝码；shell 创建仍 blocked（无 FaceRefV2 读面）；X-07 二进制 geometryStream 写与 `inlineGeometryParts` 已握手、残余仍 OPEN；证据：backend 3763 pass+1 expected/24 skip、web 205/3447、core handshake 93/组合 287；隔离真栈 RPC 层 enforce/shadow 各 2 passed+1 skipped（UI 对话框/拓扑 refs 真栈/off/Linux/release NOT COVERED，见 E2E 证据文档）；**2026-12-07 后续切片**：topology write-time seed（OD-IP-1..4）已在私有工作树实现——最小 OutputRevision 权威（DocumentIdentity jsonProperties）、native seed 唯一命中、同 EditTxn binding+effective params、web 首写 seed 门与 revision-scoped canonical readback；StandaloneDb 证据 `OutputRevisionAuthority` 6/`TopologySeedWrite` 12/`v2TopologySeed` 9，全量 backend 319 files/3802 passed+1 expected/24 skip，web 205 files/3452，隔离真栈 enforce 4 passed+1 skipped、shadow 2 passed+3 skipped（positive seed fillet PASS）；Gates/X-07 不变。 |
| [architecture/AG1-REAL-STACK-IDENTITY-PRODUCER-DESIGN-2026-12-07-DRAFT.md](./architecture/AG1-REAL-STACK-IDENTITY-PRODUCER-DESIGN-2026-12-07-DRAFT.md) | **真栈 body/topology 身份生产者设计（DRAFT；Owner 2026-12-07 已批准 Write-time seed + OutputRevision 路径；非 Gate/release）**：body 身份切片与 topology write-time seed 最小切片已在私有 backend 工作树实现（OD-IP-1..4）：v2 insert legacy seed 同 EditTxn 经 native 唯一命中分配 TopologyBinding；最小 OutputRevision 权威存储在既有 DocumentIdentity jsonProperties（不新增 EC schema；FeaturePort BIS element 仍待 schema ADR，登记 X-33）；binding 按 (body,kind,persistentId,outputRevision) 唯一；web 首写 seed 门 + revision-scoped canonical EdgeRefV2 readback；shell 面创建仍 blocked，body consume/tombstone/pattern/mirror/copy/fork（OD-IP-5）未做。证据见 `architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md`（隔离真栈 positive seed fillet PASS）。 |
| [architecture/AG1-PHASE-B-STATUS-2026-12-06.md](./architecture/AG1-PHASE-B-STATUS-2026-12-06.md) | **AG1 Phase B shared 契约层状态（当前值：2026-12-07 DOCS-FINAL3 后；DOCS-CLEAN3/R1/R1-FIX 时点保留）**：**当前 shared 47 files/1620 tests、`src/modeling` 34 files/1236 tests、modeling freeze 33 modules `35b19c43…`（manifest `24875080…`）、RPC `LubanFeatureRpcInterface` 1.88.0（ADR-MAP-16 DRAFT）/legacy `LubanRpcInterface` 1.1.0、IPC 1.1.0；contract bundle `15c234d9…`（source `0e04e95d…`、dirty=false、dirtyEntryCount=0；`--mode ci`/`--mode release` PASS；R1 clean `745410db…`（source `36df28a2…`）与 R1-FIX 工作树 `37a9504c…`（`df1a8c8c…`、dirtyEntryCount=25）为历史；clean bundle 已 push（HEAD=origin=06cb818307）、未 release，不是发布证据；Gate 不变）**。已实现 B1 NAMING（identity-v2）、PARAMS P-1=A、QUERY Q-1/Q-2、SKETCH v2 parser 切片及复核修复（含 FIX4 own-data 硬化）；历史时点：PARAMS 32/44/1431（`3d68f651…`/`a5997718…`）、QUERY-FIX2 33/45/1505（`85e94ae6…`/`5bba5a85…`/`6ab6e7be…`）、QUERY-FIX3 45/1514（`df621e41…`/`b4a343ec…`）、SKETCH-FIX 46/1561、FIX2 46/1571（`cdf35fd7…`/`df8fbbc1…`），均在文内标为历史。**shared 契约层本身不接产品路径/BIS/native/迁移/solver/真栈/发布；R2-BACKEND 仅 StandaloneDb 切片、R2-WEB 仅本地只读消费，均非 Gate 证据**；D-I 仅 B0 硬不变量部分批准；P-2..P-8、X-05/X-11/S-4/AT-12/NR/conic 等仍为 B1 门；**2026-12-07 B1-QUERY-BACKEND-ANCHOR 私有 backend resolver/preflight/写回重查 StandaloneDb 第一切片 DONE（17 tests；无 RPC）**；**G6-FIX（B1-SKETCH-FIX4）关闭 legacy snapshot own `__proto__`/hash 不一致 P1；G7 文档版本维护 CLI（StandaloneDb-only，4 files/64 tests）；G8 本地 web 镜像 `tiangong-kaiwu-web:g8-local`（revision ae8f9598，非发布）；G9 回归（shared 46/1574→G6-FIX 后 46/1578、web 195/3107、四个契约/账本检查 exit 0）均在文内记录**；**2026-12-07 R2-BACKEND（私有 backend，StandaloneDb-only）默认 off v2 门/校验/读投影 DONE**；**2026-12-07 R2-WEB（apps/web）只读消费 1.88 v2 字段 DONE（树/body/sketch/region/edge/face refs；非法 v2 稳定拒绝、混合提示、v2 编辑禁提交；R2-WEB-FIX 关闭 P0 统一确认门与 trustedBodies/sketch 读入口/BodyRef v2 等 P1；web 198 files/3212 tests（R2-WEB-FIX 时点；DOCS-FINAL2 200/3223；DOCS-FINAL3 最终 202/3272，build/lint/typecheck:e2e PASS）、shared 47/1620；未跑真栈/未发布/未 commit）**；真栈、paired release、v2 写/编辑与 backend v2 持久化仍未做；**2026-12-07 DOCS-FINAL3：R1 `RAW_OP_KEYS` 缺口关闭；backend 复核修复（NAMING/preflight/parser、M3 修正、PartStudioMigration/pattern/mirror/delete planning/`RpcV2Fields`/M2/104 preflight）已记录；2026-12-07 DOCS-X31：X-30 定为 recreate-only（`SCHEMA_PRE_M3_104_UNSUPPORTED` 保持 fail-closed）、X-31 关闭（独立 validator freeze gate）、X-32（`applyLubanCad104Migration` 非跨阶段 all-or-nothing，仅支持 CLI/staged）登记；X-07 残余仍 open；无 release/artifact 1.88/真栈/Gate/Stage** |
| [architecture/SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md](./architecture/SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md) | **SKETCH-V2 持久化与 Web 启用设计（DRAFT；非实现授权/非冻结）**：legacy `updateSketch` 与 v2 读面/M3 边界基线、目标记录布局与 `SketchDefinitionV2`/`legacySolvedSnapshot`、Identity 分配与 `sketchId`/`sketchRevision`/`designHash`/`paramsVersion`、Region/Outputs 阶段范围、写 API 选项（推荐占位）、批次语义/服务端校验顺序/错误/事务 undo 幂等、solver 边界、迁移 dual-read、Web 开关与工具迁移矩阵、拖动 X-05、测试矩阵与开放决策；未实现、未改代码、未跑真栈，X-05/X-11/S-4/AT-12/NR/conic 与 schema/migration/ADR 门不变 |
| [architecture/DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md](./architecture/DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md) | **查询 / GeometryService / Feature Manifest 决策包（DRAFT；Owner pending / ARB pending）**：Q-7 `resolveQuerySpec`（推荐 Q7-A additive 只读 RPC，含 preview/compile、零写、错误原子性、MS/GS 所有权、ACL/复杂度上限）、N-4 Query BIS/schema/migration（QuerySpec 唯一事实、compiled refs 仅 disposable cache、`EvalReceipt` 存 digest、1.0.4 additive 放置、unique-map 迁移无降级）、GS D-03..D-05（同机进程池、typed IPC + CAS、队列/超时、op-local QueryEngine、MS 单点写回重查）、Feature Manifest 存储/hash 握手/NR-001..010/shadow generator S0–S4；每节含影响文件、所需 AIRR/ADR、测试计划、风险与不宣称；未签字、未实现、未改契约/Gate/Stage/release |
| [architecture/ADR-MAP-17-query-resolve-rpc-2026-12-07.md](./architecture/ADR-MAP-17-query-resolve-rpc-2026-12-07.md) | **ADR-MAP-17 Q-7 `resolveQuerySpec` 只读 RPC（Owner-acting ARB sign-off 2026-12-08；default-off implementation authorized；2026-12-07 Owner rulings incorporated（historyPosition 同 revision、token 绑定 document/workspace/tenant、单一 CommandJournal）；updated design；shared RPC method landed 2026-12-08（default-off；no handler/wiring）；not frozen/not released）**：Q7-A 在 `LubanFeatureRpcInterface` 新增唯一 additive 只读方法；请求/响应信封复用 `QuerySpecV2`/`PersistedRefScope`/`SnapshotToken`/`ConfigContext`/`QueryResolutionV2`/`ResolvedAnchorBindingV2`，不定义第二套 Query DTO；preview/compile 共用同一 resolver，preview 零写、commit 由 FeatureOp 重解析；全有或全无、稳定错误码、MS 文档锚点/GS 不回调、ACL/scope/复杂度/限流；**G-J0 单一 CommandJournal/token 获取/historyPosition 为硬前置（changesetId-only；namedVersion/changesetIndex out of scope）**；同一 **1.89.0** 版本列车（sketch v2 先开；Q-7 方法不二次 bump）、配对发布/freeze/bundle；显式修订 ADR-MAP-16 §2.4 “不新增方法”非目标（仅 Q7-A）；**2026-12-08 Q-01 shared-only（默认 off）已实现：`src/modeling/query-resolve.ts` Q-7 请求/响应信封 + token handshake DTO + 严格 own-data parser + token/scope/tenant 绑定 + same-revision historyPosition + 全有或全无 assembly + 稳定错误码/hash helper + 44 tests；2026-12-08 Q7-A RPC 切片已落地：`LubanFeatureRpcInterface.resolveQuerySpec(iModelKey, request, sessionId)` 唯一 additive 只读方法（复用既有 Q-7 DTO/严格 parser；无第二 Query DTO、无 handler/backend/web；`interfaceVersion` 仍 1.89.0）；shared 50 files/1717 tests PASS，build/lint PASS；Feature sourceHash `sha256:64103460…`、contract-freeze 文件 `e3991383…`、modeling freeze 未回归 34 modules `sha256:9d0ed436…`、rpc-validator freeze `sha256:f11adf21…` 不变、bundle `a0d86210…`（dirty；ci PASS、release 预期 FAIL）；G-J0/handler/backend/web/真栈未做，未冻结/未发布/不勾 Gate** |
| [architecture/AG1-QUERY-RESOLVE-STATUS-2026-12-08.md](./architecture/AG1-QUERY-RESOLVE-STATUS-2026-12-08.md) | **AG1 Q-7 QueryResolve 状态（2026-12-08；shared 契约+私有内部 resolver，默认 off；无 RPC 方法/1.89.0/不发布）**：shared `query-resolve.ts` 严格 DTO/绑定/position/all-or-nothing/digest，无第二 Query DTO；私有 `RPC_QUERY_RESOLVE_MODE=off|shadow|enforce`（off 不解析、shadow 不服务、enforce 只读），token 经 J-02a consume、现有 QueryAnchorResolver、ACL seam、server limits、响应 re-parse；证据 shared 48/1678、resolver 22/22、相关 89、全量 4038；1.89.0 `resolveQuerySpec` 方法 + backend handler 已实现（默认 off；session/ACL/lease、journal-backed token 重建、zero-write）；缺口：token workspace 严格绑定、ambiguous candidates、output anchors、variables、Q-4 数值、真栈/Web/paired release |
| [architecture/ADR-MAP-18-query-persistence-and-schema-2026-12-07.md](./architecture/ADR-MAP-18-query-persistence-and-schema-2026-12-07.md) | **ADR-MAP-18 Query 持久化与 schema（N-4；Owner-acting ARB sign-off；default-off authorized；not frozen）**：QuerySpec 唯一设计事实；compiled refs 仅可丢弃 **独立 `LubanCADQuery` additive schema 家族**（暂定 1.0.0；`LubanCADQuery.Cache`/`LubanCADQuery.EvalReceipt`；1.0.5 仍属 SketchOutputRecord，不再承载 Query 类）；`EvalReceipt` 只存 digest/ID、复合锚点 resolver 重算、OutputRef 仅 companion；缺失/current/legacy/future/invalid 门、显式 import/migration、无 downgrade、文件副本回滚、unknown-key/size 暂定策略与 open ARB items；唯一映射迁移/一次性 nodeId/dry-run/verify/rollback/旧 fixture；含 ADR-MAP-06 §2.1/§2.3/§5.4 cache-only 修订提案。**2026-12-08 私有默认 off StandaloneDb 切片已落地（schema/import、cache/receipt 服务、设计行 `compiled` 忽略+诊断、零写读、44 新测试）；无公共 RPC/DTO/Web/native/interfaceVersion 变更，未迁移/未真栈/未发布/不勾 Gate** |
| [architecture/ADR-MAP-19-geometry-service-2026-12-07.md](./architecture/ADR-MAP-19-geometry-service-2026-12-07.md) | **ADR-MAP-19 GeometryService D-03..D-05（Proposed；Owner approved direction 2026-12-07；2026-12-07 Owner rulings incorporated（严格 QuerySpecV2、gsProtocolVersion/resolverVersion、ADR-MAP-02 附录）；coding still requires ARB review；**2026-12-08 shared 契约切片已实现（gsProtocolVersion/resolverVersion、严格 GsQueryNodeV2/QuerySpecV2、digest-over-payload、op-owned materializedParams）；无 GS/MS runtime/backend/web/真栈；未冻结/未发布**）**：先 in-MS 同接口、后同机 GS 进程池；唯一 shared `EvalRequest`/`CommandEnvelope`/`ArtifactManifest`/`GsOpPlan` + CAS；明确 `materializedParams` 归 op 记录、idempotencyKey/payloadHash 归 MS journal/receipt；记录 **GSP-P0（缺完整 GeometryOp SPI）/GSP-P1（v1/v2 binding 缺口）**；有界队列/queued deadline/kill worker 硬超时（不承诺 in-flight cancel）；op-local QueryEngine 无 MS 回调；MS-only 写回重查 token/command/config/lease/digest/id-map/artifact，stale 零写；artifact store tenant/ACL/加密/保留/GC 为 Security 批准条件；含 crash/cancel/backpressure 矩阵与不宣称 |
| [architecture/ADR-MAP-20-feature-manifest-2026-12-07.md](./architecture/ADR-MAP-20-feature-manifest-2026-12-07.md) | **ADR-MAP-20 Feature Manifest MF-A（Owner approved direction 2026-12-07；owner-acting sign-off 2026-12-08；default-off implementation authorized；not frozen/not released）**：registry（122 接口）为 authoring source、`FeatureManifestSet` 为 21 可执行类型的生成投影 + overlay；新增 `registryVersion`/per-row `contractHash` 并纳入 `manifestHash`、`hashNormalization v2`（v1 vector 不适用）、frozen-only；握手 `{interfaceVersion, manifestHash, sharedPackageVersion}` off/shadow/enforce，enforce 不早于 G1 + S-G2-01；NR-001..010 裁决顺序；保留独立 sketch section、不静默缩减；S0→S1→S2→S3→S4；含 ADR-G2-01 MF-A 分层修订提案。**2026-12-08 S0/S1 shadow 已实现（默认 off；未消费/未冻结/未 enforce）：`docs/parity/feature-manifest-overlay.json`、`scripts/generate-feature-manifest.mjs`、`scripts/shadow-feature-manifest.mjs`、`luban-cad/packages/shared/src/generated/feature-manifest.json`（21 entries）；registry `0.1.0` + 126 per-row contractHash；`registryRootHash` 覆盖 122 非 X 行；v2-shadow/v2-enforce vectors（enforce 为 provisional synthetic，非产品 artifact）；no runtime handshake/enforce；G0/G1/G2/G3/Stage 1/release 不变** |
| [architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md](./architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md) | **ADR-MAP-22 SketchOutputRecord `LubanCAD 1.0.5` additive envelope（Accepted contract；Owner D-2026-12-08-04；private default-off implementation；公共契约未冻结/未发布）**：additive EC 仅在 `SketchOutputRecord` 增加 `outputRecordVersion`/`solvedHash`/`outputRevision`/`recordJson`；`recordJson` 必须 byte-canonical（拒空白/重排/重复键/未知键）、8 MiB 上限、pin 列逐字段镜像 payload；enforce 仅在完整 1.0.5 schema 存在时于设计提交后的第二内部事务写一条 UniqueAspect，否则 `sketch/output-record-schema-unavailable` 零写；默认 off、`SKETCH_OUTPUT_RECORD_V105_ENABLED` 显式启用；1.0.4 stub 仅兼容可读、严格消费按 `unsupported-version` 拒绝；显式 1.0.4→1.0.5 迁移保留行 id/设计事实、回滚=迁移前副本；无第二设计/几何存储、无 legacy fallback、无 RPC/Web/native；G0/G1/G2/G3/Stage 1/release 不变 |
| [architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md](./architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md) | **ADR-MAP-21 Sketch v2 持久化核心（Owner-acting ARB sign-off 2026-12-08；default-off implementation authorized；uncommitted private StandaloneDb prototype，产品禁用门未解除；2026-12-07 Owner rulings incorporated：单一 CommandJournal 投影/删除服务 undo/`sketch/output-unavailable` 下游门/版本化迁移哈希；coding still requires ARB review；未冻结/未发布）**：`SketchDesign` 唯一设计事实（`paramsVersion=2`；legacy params 只读快照）；`designHash=sha256(canonicalJson(SketchDefinitionV2))` 严格 validator + canonical/row-aspect/plane 投影一致；内容 revision + 单一 ADR-MAP-09 `CommandJournal` 投影（`OpLogEntry` payload，无 EC schema 变更；无第二 high-water），base pins={revision,designHash,CommandJournal head}，用户 undo 走 `BriefcaseTxns`/标准工具（删除服务级 undo/redo）、seq 不复用、stale 不复活；事务外 draftKey 求解（solver seam；生产默认 unavailable、测试确定性 double）、事务内 reparse/身份分配/写；applySketchEdit 有序全有或全无，failed/over 零写、under 保存 `outputEligible=false`；greenfield/migrated 分支、版本化迁移哈希（sha256/fnv1a 双读、新迁移 SHA-256、nominalSource 保留、FNV 重迁移/审计/回滚）、externalRefs 只读、首切片 point/line/circle/arc/fitSpline；无公共 RPC/DTO、无 region/output、`sketch/output-unavailable` 硬下游门；不勾 Gate/Stage；**2026-12-08 D-21.13 共享顶点修订（additive `sharedOwners`，单一 vertex identity；旧 D-21.1..D-21.12/S-01..S-08 不变）** |
| [architecture/SKETCH-SOLVER-PORT-DESIGN-2026-12-08-DRAFT.md](./architecture/SKETCH-SOLVER-PORT-DESIGN-2026-12-08-DRAFT.md) | **Sketch 求解器生产 Port 适配器设计（DRAFT / Owner pending；非 AIRR/ADR/冻结/实现授权）**：内部 solve envelope 包裹 shared `SolverNeutralSketchIR`（sketchId/revision/designHash/可选 journalSeq + mode/deadline/correlation），严格 parse、pin echo、`validateSketchSolveResult`/`solvedHash` 重算；事务外 draftKey 求解、事务内仅 reparse/ID/写；专用 worker 进程/owner thread/单 in-flight/有界队列/soft deadline + queued cancel + 硬 kill/崩溃重启，MS 唯一写权威；确定性（canonical 顺序、服务端派生 seed、solver/modeling 容差分离、重启 golden vectors、跨平台仅容差内等价）；failed/over 零写、under 保存但 `outputEligible=false`、稳定码、无假成功；拖动/accept-as-driven/推断受 X-05/FeatureOp envelope 门禁后置；libslvs GPL-3.0-only 仅纯 SaaS worker、on-prem/客户端红线；D-I 预算 Pending、AT-12 Not Runnable；不宣称实现/性能/许可/Gate。 |
| [architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md](./architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md) | **SketchOutput / Region 生成与下游消费设计（DRAFT / Owner pending；非 AIRR/ADR/冻结/实现授权）**：S-01/RT-04 硬门与现状缺口；推荐“设计事务后第二内部事务”生成并持久唯一 `SketchOutputRecord`（设计权威独立、输出 cache 失败不致假成功/半写）；record envelope（scope/sketchId/sketchRevision/designHash/designJournalSeq/outputRevision/outputHash/solvedHash/solveEnvelope/extractorVersion/profileTolerances/unitSystem/outputEligible/嵌入 shared `SketchOutput`）；RegionId 由 NamingService 持久 + signature matcher、loop/外环/洞/面积/单位/确定性规则，要求 Naming ledger 持久 matcher/lineage（cache 可丢弃但身份不可）；首服务 point/line/circle/arc（fitSpline 后置）；统一 `sketch/output-unavailable` + reason（missing/ambiguous/stale/under/invalid/unsupported/scope/solve-mismatch），通过门后 region 码 `region-missing/ambiguous/signature-mismatch`；无 legacy fallback、不读路径重建；两段提交/最终 solvedHash re-key 绑定/undo-冷开-重启/迁移不降级；测试矩阵含 region golden/determinism/gate 正负/downstream fail-closed/真栈 NOT RUN；OD-SO-01..14 待 Owner/ARB；不宣称 producer/gate/真栈/Gate/Stage。 |
| [architecture/AG1-QUERY-GS-MANIFEST-IMPLEMENTATION-PLAN-2026-12-07.md](./architecture/AG1-QUERY-GS-MANIFEST-IMPLEMENTATION-PLAN-2026-12-07.md) | **AG1 Query/GS/Manifest 实施计划（Proposed；Owner approved direction 2026-12-07；2026-12-07 updated：J-00/J-02a/J-02b 前置 Q-7、新增 Phase S sketch reconciliation、coding gate 绑定 ARB；未实现/非排期承诺）**：按依赖排序 J（单一 CommandJournal/token 获取/historyPosition，G-J0）→ Q（Q-7 shared DTO/RPC → MS handler → web 只读 → 证据）→ N（cache/receipt 写门 → schema ADR/迁移/产品写路径）→ M（registryVersion/contractHash → manifest S0 schema/hash v2 → S1 shadow → S2 pilot → S3 shadow consumption → S4 enforce 仅 G1 后）→ G（GSP-P0/P1 → in-MS 同接口 → 同机进程池/队列/崩溃 → op-local → artifact store Security → 灰度）；逐切片列公开文件/包、测试证据、迁移/回滚、ARB/Security/配对发布等待项；**第一切片 = J-00 单一 journal 权威 + J-01 shared conformance + J-02 MS CommandJournal 持久权威 + J-02a/J-02b token 获取/historyPosition（G-J0）**；新增 Phase S sketch reconciliation；所有 coding gate 绑定更新后 ADR 的 ARB 评审；不写产品代码、不 commit/push、不发布、不勾 Gate |
| [architecture/AIRR-ASSEMBLY-MATE-01-2026-12-07-DRAFT.md](./architecture/AIRR-ASSEMBLY-MATE-01-2026-12-07-DRAFT.md) | **装配/Mate AIRR 第一版（DRAFT；未评审/未批准/未实现）**：装配域边界（Document/iModel 内 typed Assembly tab、Occurrence/Mate/BOM 事实、几何服务职责）、Occurrence 身份与引用、MateDefinition/MateSolver 中立契约与求解确定性、失败/过约束/诊断、BOM/配置边界、迁移与回滚、测试矩阵与开放决策；不替代 ADR-MAP-12，不宣称装配能力/Gate |
| [architecture/CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md](./architecture/CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md) | **跨仓目标架构（Proposed）**：6 份仓级审计后的统一权威矩阵/依赖 DAG；Hub=PDP/元数据、MS=建模写权威、GS=纯几何、solver=独立、native/kernel=几何、shared=契约 only；ACIS 受控基线 + TrueForm 第二后端 + research 仓隔离；DanQing 独立；contract-bundle/三仓 release manifest；worktree/证据/发布治理；Phase 0–3 路线；不含私有路径/源码 |
| [architecture/PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md](./architecture/PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md) | **公开主仓目标布局（Proposed）**：shared 去运行引擎化、modeling-reference、exports/contract-bundle、两套 feature/sketch 契约桥、editor/viewer/web 边界、hermetic web 镜像、CI/freeze/registry/harness、REST DTO 去重、文档治理、发布 manifest；未执行改造 |
| [architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md](./architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md) | **架构生存性红队审计（Proposed；只读）**：跨全部公开/私有仓的独立审计；目标骨架 CONDITIONAL GO，当前实现 NO-GO（Onshape 级）；识别内核拓扑命名、GS 纯求值、草图 v2、单一实现、BIS 文档权威 5 个未证承重假设；列出规范冲突 C-1..C-8、P0/P1、逐仓裁决、修正目标架构与 S-1..S-10 失败即改路线 spike；不替代 Gate/ADR/Legal |
| [architecture/modeling-contract-freeze.json](./architecture/modeling-contract-freeze.json) | **modeling 契约冻结（modeling-contract/1）**：当前（2026-12-07 R1-FIX 后）`src/modeling/index.ts` + **33 模块**导出面 `sha256:35b19c432008…`；manifest 文件 SHA-256 `24875080…`；历史时点：B0 31 模块 `5d96a8ce…`/`22f173…`、P-1=A 32 模块 `3d68f651…`、QUERY-FIX2 33 模块 `85e94ae6…`，均不作为当前值；`scripts/check-modeling-freeze.mjs` 与三套 node:test；与 RPC `contract-freeze` 独立，不授权 RPC/backend/release |
| [architecture/rpc-validator-freeze.json](./architecture/rpc-validator-freeze.json) | **RPC v2 validator freeze（X-31）**：独立于 `contract-freeze`/bundle，冻结 `luban-cad/packages/shared/src/rpc/v2-fields.ts` 的完整模块 token 流（`typescript-module-token-stream/v1`；导出声明+内部函数体；注释/空白忽略）；配套 `scripts/check-rpc-validator-freeze.mjs` 与 `node:test`，CI `unit` job 执行；不冻结 RPC `interfaceVersion`、不授权 release、不覆盖委托依赖模块函数体 |
| [contracts/contract-bundle.json](./contracts/contract-bundle.json) | **公开契约 bundle（T1-A）**：shared semver、Feature/legacy RPC interfaceVersion+hash、IPC 版本/channel、modeling freeze hash、capability/schema manifest hash、生成时间与 source commit；`scripts/generate-contract-bundle.mjs` 生成、`scripts/check-contract-bundle.mjs` 重算校验（CI fail-closed；未知高版本拒绝）；只记录版本/哈希，不 bump 版本/不改产品行为；**当前 clean bundle `15c234d9…`（Feature RPC 1.88.0；source `0e04e95d…`、dirty=false、dirtyEntryCount=0；ci/release PASS；已 push（HEAD=origin=06cb818307）、未发布，不是 release 证据）**；DOCS-CLEAN2/R1 clean `745410db…`（source `36df28a2…`）、R1-FIX 工作树 bundle `37a9504c…`（source `df1a8c8c…`、dirtyEntryCount=25）、R1 历史 `8c59ff7e…` 与更早 `a59829b6…`（source `728ae63aab` clean）保留为记录；Gate 不变 |
| [contracts/contract-bundle.schema.json](./contracts/contract-bundle.schema.json) | **契约 bundle JSON Schema（2020-12）**：字段/类型/哈希/路径约束；未知更高 `schemaVersion`/`bundleVersion`/`modeling.contractVersion` 由校验器 fail-closed |
| [architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md](./architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md) | **规范冲突 Owner 决策登记（Owner 2026-12-06 按推荐解批准 D-01..D-12；D-12 仅 Phase B 前置门禁，签署时点不批准 ADR-MAP-15/AIRR）**：C-1..C-8 + D-01..D-12；TrueForm/ACIS、EDE、history-ordered、fail-closed、orderKey/historyPosition、shared 边界、direct-edit group、OutputRef/InstancePath；ARB 为 owner-acting、Legal 仍 blocked；含 122/153/311/1129（记录时点；**决策时点 shared 基线 31/43/1363；2026-12-07 DOCS-CLEAN3 当前为 34 files（modeling tests）/47 test files/1620 tests**）的可宣称边界；**2026-12-06 后续：ADR-MAP-15 + 四份 AIRR 已由 Owner 另行批准（OD-01..OD-05），D-12 登记本身不变** |
| [architecture/CONTRACT-FORMAT-DECISIONS-2026-12-06.md](./architecture/CONTRACT-FORMAT-DECISIONS-2026-12-06.md) | **契约格式决策包（Owner approved F-01..F-05 2026-12-06；owner-acting ARB，非独立 ARB/Legal；不等于格式冻结/实现授权）**：outputRevision branded int、paramsDigest `sha256:<64hex>`、HistoryRow/BIS rowKind 映射、OutputRef companion + ReferenceTarget（D-08 B 方向已在 reference-target 实现；workspace/selection 契约已实现；仍非格式冻结）、FeatureInstancePath/rollback-clipped 命名；T1-V/T1-AD 复核无 P0/P1，T1-AD P2 债务已登记；含选项/推荐/影响/迁移；不是实现或 Gate 证据 |
| [architecture/VERTICAL-SLICE-1-CONTRACT-2026-12-06.md](./architecture/VERTICAL-SLICE-1-CONTRACT-2026-12-06.md) | **垂直切片 1 契约（Proposed；not-run）**：矩形草图→extrude→split/boolean→fillet→改参→中间插入/rollback→undo→push→冷重开→只读版本；逐层 V0–V11 契约、零写/stale-base/身份/undo、T1/MS/N2/HUB 责任、Slice-1A/1B 与失败即改路线；D-01..D-12 已签采用（D-12 签署时点不批准 ADR-MAP-15/AIRR；同日后续已另行批准 OD-01..OD-05，实现仍受 schema/迁移等门）；不宣称实现/Gate |
| [architecture/AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md](./architecture/AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md) | **typed workspace/selection 运行时 AIRR（Owner approved first slice；工作树实现 + 62 unit/jsdom tests；N9C 隔离栈 on/off/invalid：E-01/E-02/E-03/E-05 PASS，E-04/E-06/E-07 PARTIAL）**：首个受控沙箱切片（gated Assembly tab + per-session store/SelectionDomain），Part Studio 零改动；`workspace-runtime` 10 files/62 tests，全量 web 195 files/3087 tests（INT 时点；2026-12-07 G9 回归 195/3107）；依赖 AG1 shared modeling 契约；VITE_* 开关/回滚、复用矩阵、跨仓影响、真栈 e2e/性能验收、D-A..D-J 已按推荐批准；**D-I 性能预算原 Pending；2026-12-06 后续仅部分批准 B0 硬不变量（首切片门），绝对数值仍 Pending**；ADR-MAP-15 与四份 AG1 AIRR 已于 2026-12-06 另行批准（本 AIRR 批准状态不变）；不打开 Phase B/Gate |
| [architecture/SHARED-RUNTIME-MIGRATION-PLAN-2026-12-06.md](./architecture/SHARED-RUNTIME-MIGRATION-PLAN-2026-12-06.md) | **shared→modeling-reference 迁移计划（Planned；planning-only）**：T1-AH 29 模块分类 14 contract/11 mixed/4 runtime（**T1-AH/INT 时点 31 模块/1018 tests；2026-12-07 DOCS-CLEAN3 当前 modeling 34 files/1236 tests，分类 JSON 未更新**）、5 阶段迁移/回滚、依赖边界、harness 单一化、真实栈 conformance gate；P2-P1 静态扫描通过、clean commit 复跑待办；未移动代码/未建包；D-06 A 已批准但非实现授权 |
| [architecture/shared-runtime-module-classification-2026-12-06.json](./architecture/shared-runtime-module-classification-2026-12-06.json) | **shared 模块分类清单（机器可读）**：每模块类别/目标包/依赖/风险/拆分符号/验收；29 modules（T1-AH 快照；**INT 时点 31 modules/1018 tests；2026-12-07 DOCS-CLEAN3 当前 modeling 34 files/1236 tests，本 JSON 未更新/未改哈希**）；P2-P1 静态扫描通过、clean commit 复跑待办；配套迁移计划；不宣称迁移已执行 |
| [architecture/SHARED-RUNTIME-BOUNDARY-2026-12-06.md](./architecture/SHARED-RUNTIME-BOUNDARY-2026-12-06.md) | **shared 运行引擎边界（Proposed；T1-C 设计）**：shared 只契约；对比 `@luban-cad/modeling-engine` 生产包与 `modeling-reference` oracle；25 模块逐项处置（T1-B 记录时点；**INT 时点 31 模块/1018 tests、shared 43/1363；2026-12-07 DOCS-CLEAN3 当前 modeling 34 files/1236、shared 47/1620**）、S-6 真实栈对拍、迁移/回滚；未实现 |
| [architecture/TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06.md](./architecture/TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06.md) | **typed workspace/SelectionRef 契约（Proposed；T1-C 设计）**：LubanTab/TabDirectory/WorkspaceKind/WorkspaceModule、DocumentLocator/WorkspaceRef、SelectionRef occurrencePath、SelectionDomain、per-session store/ViewportHost/CommandRegistry；旧 URL/CanvasSelection 兼容与 WS-1..WS-8 验收；未实现 |
| [architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md](./architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md) | **AG1 BIS schema/后端实现设计（Design only；AIRR Owner approved 2026-12-06）**：NamingLedger/NamedRecord/Lineage、Feature/params/sketch/Query、Output/Port/GS receipts、Config/Journal/version gate；双读/懒迁移/回滚；backend 模块边界/零写；13 unit/13 StandaloneDb/12 e2e/15 fault 测试矩阵；不含私有代码/路径/native 证据；实现仍受私有 schema/migration ADR、迁移/回滚评审与 paired release 门 |
| [architecture/AG1-SHARED-CONTRACT-MODULES-2026-12-06.md](./architecture/AG1-SHARED-CONTRACT-MODULES-2026-12-06.md) | **AG1 shared 契约/纯运行时模块（additive）**：当前（2026-12-07 DOCS-FINAL3 后；DOCS-CLEAN3/R1/R1-FIX 时点保留）33 模块（+entry）/34 files、shared **47 files/1620 tests PASS**（R2-WEB-FIX 后；R1-FIX 时 1619）、`src/modeling` **1236 tests**、modeling freeze **33 modules `35b19c43…`（manifest `24875080…`）**、clean bundle `15c234d9…`（source `0e04e95d…` clean；ci/release PASS；R1 clean `745410db…`（source `36df28a2…`）与 R1-FIX 工作树 `37a9504c…` dirty 为历史）；R1 后 Feature RPC **1.88.0**（ADR-MAP-16 DRAFT；additive v2 字段；R1-FIX 新增 `src/rpc/v2-fields.ts` 校验入口；R2-BACKEND/R2-WEB 已局部只读消费，默认 off/只读；未配对发布/真栈）；identity/params/expression-v2/query/query-v2/feature/adapters/version-gate/naming-service/query-engine/param-eval/feature-executor/sketch-ir/gs-protocol/mate/config/interop/metadata/security/command/recipe/agent/assembly/direct-edit/collaboration/pdm/history-contract/history-storage-mapping/output-revision/params-envelope/reference-target/workspace；SKETCH v2 parser（`SketchDefinitionV2`/`readSketchParams`/`planSketchV2Write`/`parseSolverNeutralSketchIR`/`matchSketchOutputRegionRef`，`sketch-v2.test.ts` 64 例）与 NAMING/PARAMS/QUERY 切片；FIX4 关闭 legacy snapshot own `__proto__`/hash 不一致与严格 JSON-like 门；历史时点：shared 43/1363、modeling 31/1018、freeze `5d96a8ce…`（T1-B/T1-AB 时点），B1-QUERY-FIX2 45/1505、`85e94ae6…`/`6ab6e7be…`，B1-SKETCH-FIX 46/1561、FIX2 46/1571；web v2 适配 77、viewer 选择 35（记录时点）；**shared 契约层未接产品写路径；R2 仅 backend/web 局部只读；native/迁移/真栈/发布未做，不是 Gate 证据**；CC-1 运行时写者门/N-2 GS 接线未做；X-05/X-11/S-4/AT-12/NR/conic 仍为 B1 门；**2026-12-08 GS protocol v2 slice 后**：modeling freeze **34 modules `532e1088…`**（manifest `cba4a10a…`）、shared **51 files/1750 tests PASS**、contract freeze/validator freeze 未变、contract bundle `1d269f94…`（`source.dirty=true`；`--mode ci` PASS、release 预期 FAIL；非发布证据） |
| [architecture/BACKEND-CONTRACT-HANDOFF-2026-12-06.md](./architecture/BACKEND-CONTRACT-HANDOFF-2026-12-06.md) | **backend 契约交接（Proposed/Handoff；docs-only）**：给私有 backend 的**当前** shared 34 files/47 test files/1620 tests、modeling 33 modules（+entry）freeze `35b19c43…`（manifest `24875080…`）、RPC `LubanFeatureRpcInterface` **1.88.0**（ADR-MAP-16 DRAFT；additive v2 字段；R1-FIX 新增 `src/rpc/v2-fields.ts` 校验入口，backend 必须调用；R2-BACKEND 已默认 off 消费/校验/读投影，StandaloneDb-only，未配对发布/真栈）/legacy 1.1.0、IPC 1.1.0、clean bundle `15c234d9…`（source `0e04e95d…` clean、ci/release PASS；R1 clean `745410db…`（source `36df28a2…`）与 R1-FIX 工作树 `37a9504c…` dirty 为历史）清单（历史时点 31/43/1363、`5d96a8ce…`、`a59829b6…` clean 已在文内标注）；identity/identity-v2/query/query-v2/sketch v2/ParamsEnvelope/ReferenceTarget/workspace+SelectionRef；backend 必须实现 active/valid、owner/definition、port/kind/revision/instancePath、strict scope、plain/dense query、opaque ID、cascade/dirty/lastHealthy 门禁；T1-V/T1-AD P2 债务与 F-01..F-05 已按推荐批准（非格式冻结）；Interop scope 为 QUERY 残余；既有 sanitized backend 扫描 0 runtime imports（INT 未复跑；clean commit 复跑待办）；artifact 1.86→**1.88** 重建硬前提（旧 artifact 不能服务要求 1.88 的新 web；1.88 backend 可服务旧 web，故 v2 下发须应用层版本能力门/R2，不得依赖握手）；要求真实 RPC/StandaloneDb/真栈与 contract bundle equality，不得依赖 shared reference runtime；不宣称 backend 已接/Gate；2026-12-07 DOCS-FINAL2 复核：HEAD=origin=06cb818307（已 push），bundle source `0e04e95d…` 在 origin 历史，仍未 release；**DOCS-FINAL3：R1 `projectFeatureOp RAW_OP_KEYS` 缺 `paramsVersion`/`paramsDigest` 旧说法已 FALSE 并关闭（shared 代码/测试覆盖）；2026-12-07 DOCS-X31：`v2-fields.ts` 语义由独立 validator freeze gate 覆盖（X-31 关闭）、pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED` 定为 recreate-only（X-30）、`applyLubanCad104Migration` 非跨阶段 all-or-nothing 登记为 X-32（仅支持 CLI/staged）** |
| [architecture/PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md](./architecture/PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md) | **N3/N3B/N3C/N3D/N3E 公共 blocked-capability 门（public core/editor/web 已 fail-closed）**：Thicken=`blocked-license`；DeleteFaces face=`blocked-kernel`、edge-only 删除保留；unknown op 在 PSBRep checked-in baseline（interfaceVersion 2 / 38 ops）之外=`blocked-unknown-capability`；一次性 null-prototype 请求快照；core-common API report + rush change；定向测试（core guards 194；N7-FIX3 后 standalone 真实 addon 6；thicken 1、core-common 1/3、editor 4 files/65、web 195/3107（2026-12-07 G9 回归；原 3087 为 INT 时点；DOCS-FINAL2 200/3223；DOCS-FINAL3 最终 202/3272））；**native 运行时握手已实现（X-07 退出项），N7-FIX3（2026-12-07）补齐剩余 public core 非 op BRep 入口；但 X-07 例外仍 open（进程内 `_nativeDb` 旁路/真栈/发布产物/托管 native CI）；core-backend extract-api X-29 已由 N8 关闭；N3B narrow 隔离栈 PASS（N9C §3.2）；G3（2026-12-07）N3C 握手正向/缺失与 N3E editor IPC 门隔离栈 PASS，N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈 NOT COVERED（§3.2/§3.3，证据 `architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`）、S-11 未关闭**；**DOCS-FINAL3 X-07 最终复核残余：public Element/GeometryPart BRep write/restore 标准 public 路径已由 2026-12-07 切片前置握手（`EditTxn` insert/update + Element/GeometryPart serialize/deserialize convert 边界；非 BRep 不受影响；仍余 handler mutation/TOCTOU、binary stream、tag 降级、真栈负例）、native build wiring 3 hunks 未提交、`BRepData` tag 经 public TS round-trip 降级、既有 static-gate drift；X-07 仍 open**；非发布/Gate 证据 |
| [architecture/AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md](./architecture/AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md) / [SKETCH-QUERY](./architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md) | **AG1 实现级设计包（Design only；AIRR Owner approved 2026-12-06）**：命名 BIS/EC ledger/lineage/DTO/preflight/迁移；参数 ParamValue/表达式/变量 history/Tolerance；草图 13 实体/IR/SketchSolveResult/profile/交互；QuerySpec 编译执行/ordered/anchor；测试矩阵与 OPEN 决策；不写产品代码；实施仍受 schema/migration ADR、私有仓与各 AIRR 开放项门 |
| [architecture/AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md](./architecture/AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md) | **AG1 B0 NAMING schema/迁移设计（OWNER APPROVED 2026-12-06；B0 schema/迁移设计 + D-B0-01..08；原 DRAFT/PENDING 保留为历史；docs-only）**：NamingLedger/NamedRecord/Lineage/LegacyNameMapping/Allocator/Receipt/TopologyBinding 最小 BIS/EC 类别级 schema 与逻辑索引；D-B0-01..07 按推荐组批准（additive `LubanCAD 1.0.4`、随机 `mig_`+128-bit、B1 不 GC、按需 `TopologyBinding`、additive `retiredUndo`、首次 v2 写显式 `DocumentIdentity`、workspace 删除保留 ledger + tombstone）；ID 分配/四态 resolver/preflight/0/1/>1 fail-closed；旧 feature stableId/旧 topology id/bodyKey 仅 legacy token 的 dual-read；迁移步骤/dry-run/旧 fixture/回滚/保留；shared 缺口 G-01..16 与私有 schema 评审仍为 B1 门；AIRR 批准不等于 schema 批准（本批准仍不等于私有 schema review/实现/ARB/Legal）；**B1 shared additive 第一切片 + B1-NAMING-FIX（条件性 P1/关键 P2）实现记录见 §7.4/§7.4.1，shared-only；B1-NAMING-BACKEND-FIX（MS-only）最终 47 files/762 tests，`LubanCAD 1.0.3` 默认可读写、`1.0.4` 仅 opt-in/migration，lockfile 未变、无 RPC；非 RPC/backend 产品接线/迁移/发布/Gate 证据** |
| [architecture/AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md](./architecture/AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md) | **AG1 B0 PARAMS schema 与 ADR-0020 边界修订（OWNER APPROVED 2026-12-06 仅限 P-1=A 与 ADR-0020 边界修订；原 DRAFT/PENDING 保留为历史；docs-only）**：P-1 选择 A（legacy `type:"any"` 只读透传、新写拒绝、v2 数值上下文拒绝、含 Any 文档可升级 v2 且 Any 行 `legacyReadOnly`）；ADR-0020 边界修订批准（ADR-0020 原文保留为 v1 历史）；**P-2 持久表达式/P-3 变量 history/P-4 双层 paramsVersion/P-5 Tolerance/P-6 core-quantity/P-8 propagation 等 P-2..P-8 未批准，仍为 B1 实施门**；BIS/EC 字段关系/索引；迁移/回滚/测试；批准不等于 schema 冻结/实现/ARB/Legal；**B1 实施（2026-12-06 B1-PARAMS-SHARED，历史时点）：shared-only P-1=A 已实现（legacy Any 只读透传/`legacyReadOnly` 投影、新 authored Any 拒绝、数值上下文 `anyNotNumeric` 无 0 回退、持久 token 仍 `"any"`、tombstone 词表不含 `legacyReadOnly`）；12 新测试，modeling freeze 32 modules `3d68f651…`，bundle `a5997718…`（dirty；均为历史时点）；R1 前最终 shared 46 files/1578 tests、modeling 34 files/1233、freeze `c62d1a58…`、bundle `a59829b6…`（source `728ae63aab` clean，ci/release PASS；clean commit 未 push/未 release）；P-2..P-8、web/backend 类型门、配对发布仍 open，不宣称 P-1 实现关闭/格式冻结/Gate** |
| [architecture/AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md](./architecture/AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md) | **AG1 B0 QUERY 勘误与文档锚点设计（OWNER APPROVED 2026-12-06：Q-1 勘误 + Q-2 规则；原 DRAFT/PENDING 保留为历史；docs-only）**：Q-1 ADR-MAP-06 §2.1 勘误（14-kind `PersistentRefV2` ID-only、`OutputRef` 走 `ReferenceTarget`）；Q-2 nodeId/queryHash/digest/写入编译规则；文档锚点 resolver schema（body/face/edge/vertex/sketch/plane/region/mateConnector/output/QueryVariable）；face/edge/vertex 锚点随 D-B0-04 采用按需 `TopologyBinding`（0/1/>1/失败码；不提供 idMapOnly）；文档级写者门/capability handshake/CH-CC1-04 版本组合（授权负例单列）；Q-7/N-4/Q-6、X-11、私有 resolver/schema 评审仍为 B1 门；迁移/回滚/测试；批准不等于格式冻结/实现/ARB/Legal；**2026-12-06 B1-QUERY-FIX2/FIX3 已修复 shared-only Q-1/Q-2 契约第一切片（`query-v2.ts`；FIX2 时点 50 tests、shared 45/1505、modeling 33 modules `85e94ae6…`、bundle `6ab6e7be…`；FIX3 时点 54 tests、shared 45/1514、freeze `df621e41…`、bundle `b4a343ec…`，均为历史时点；R1 前最终 46/1578、freeze `c62d1a58…`、bundle `a59829b6…`（source `728ae63aab` clean，ci/release PASS；clean commit 未 push/未 release）；literal+output anchor 拒绝、own-data/null-prototype 与 digest 污染隔离、owner scope 身份键、CompiledQueryV2.config；preview/QueryEngine/GS/RPC/产品路径仍未接；backend resolver 仅 StandaloneDb 切片；未迁移/发布、Gate 不变；Q-7/N-4/Q-6/X-11 仍 open；**Interop scope 为 QUERY 终检 P2 残余（未关闭）**；**2026-12-07 B1-QUERY-BACKEND-ANCHOR 私有 backend StandaloneDb resolver 第一切片（17 tests；无 RPC/QueryEngine）** |
| [architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md](./architecture/AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md) | **AG1 B0 SKETCH schema/迁移设计（OWNER APPROVED 2026-12-06，B0-OD-01；原 DRAFT/PENDING 保留为历史；docs-only）**：`SketchDefinitionV2`/13 实体/顶点/约束/`SketchSolveResult`/`SketchOutput`/solver-neutral IR；`paramsVersion=2` 行级 + 文档级门=contract 三字段+P-4 L1（`namingRecordSchemaVersion` 仅命名记录 schema，不作草图代际）；`RegionRefV2`；solved 坐标只读/禁止键；Tolerance.precision 唯一（0..6 或 workspace）；绑定持久/迁移唯一重放；**AIRR-SKETCH §0.4 修订生效**；**X-05/X-11/X-08、S-4/AT-12、NR-008/009/010/conic 仍为 B1 实施门**（X-05 关闭前 A8/A10 不得 PASS；AT-12 未给数值前 Not Runnable/No Pass）；迁移 dry-run/回滚/测试；批准不等于 native/许可/格式冻结/实现/ARB/Legal；**2026-12-07 B1 shared 第一切片已实现（§7.1；`parseSketchDefinitionV2`/`legacySolvedSnapshot`/`planSketchV2Write`/`SolverNeutralSketchIR`/`RegionRefV2` matcher；B1-SKETCH-FIX4/G6-FIX §7.5 关闭 legacy snapshot own `__proto__`/hash 不一致 P1；shared-only，非产品写路径/backend/native/迁移/发布/Gate）**；**2026-12-07 DOCS-FINAL3 §7.7：distance/>2 coincident unresolved、constraint local-int 映射、PartStudioMigration 旧 writer fail-closed；2026-12-07 DOCS-X31 §7.8：pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED` 定为 recreate-only（X-30）、X-31 关闭（独立 validator freeze gate）、`applyLubanCad104Migration` 非跨阶段 all-or-nothing 登记为 X-32（仅支持 CLI/staged）** |
| [architecture/AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md](./architecture/AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07.md) | **RPC v2 params-write 真栈 e2e（2026-12-07；isolated `tkv2-20261207a`；非 Gate/Stage/release 证据）**：enforce（`NAMING_V2_ENABLED=true` + `RPC_V2_WRITE_MODE=enforce` + `RPC_V2_FIELDS_MODE=enforce`）经页面自身 `/ipc` RPC 创建+编辑 extrude，MS 侧 ECSql 断言 `Feature.paramsVersion=2`/`params=""`/单 ParamsEnvelope/digest/单 active `featureInstance`，push+完整重开后仍成立；shadow 以 `RPC_V2_WRITE_SHADOW_ONLY` 拒收且 BIS 零写、legacy 写仍工作；两次均 `2 passed / 1 skipped / 0 unexpected`（skip=另一模式）；证据 `architecture/AG1-RPC-V2-WRITE-E2E-EVIDENCE-2026-12-07/`；未覆盖 UI 对话框提交、v2 拓扑/体引用（fillet/chamfer/shell）、sketch v2、operation group、并发/HTTP 写、Linux/发布产物；并记录 isolated Hub fresh-DB bootstrap 与 AZURE_BLOB 预签名改写两项环境发现 |
| [architecture/AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07.md](./architecture/AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07.md) | **RPC v2 拓扑/body 引用真栈 e2e（2026-12-07；isolated `tkv2-topo-20261207b`；非 Gate/Stage/release 证据）**：同一 harness 扩展；enforce `3 passed / 2 skipped`——负例 6 项（错 document token/错 workspace/stale version pin/unknown body identity/BodyRef 缺 bodyKey/BodyRef unknown bodyId）稳定拒收 `RPC_V2_REF_CROSS_DOCUMENT` / `CROSS_WORKSPACE` / `STALE` / `MISSING`，MS 侧 ECSql 前后 Feature/Envelope/NamedRecord/identity/ledger/binding/mapping/receipt 零写且 envelope params 逐字不变；positive canonical `edgeRefV2`+`bodyKey` fillet **NOT RUN**（真栈无 body/topology 身份生产者：`getBodies.bodyId` 缺失、0 body NamedRecord、0 TopologyBinding、`resolveEdgeRef` 仅 legacy；`allocateTopologyBinding` 仅 StandaloneDb 迁移 CLI），skip 注解记录原因、未合成身份；shadow `2 passed / 3 skipped`：v2 fillet 携带 edgeRefV2 亦以 `RPC_V2_WRITE_SHADOW_ONLY` 零写拒收；证据 `architecture/AG1-RPC-V2-TOPOLOGY-E2E-EVIDENCE-2026-12-07/`；未覆盖 UI 对话框、shell 创建、sketch v2、groups、off、Linux、release、ambiguous binding/unknown-edge-with-valid-body（无生产者） |
| [architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md](./architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07.md) | **RPC v2 topology write-time seed 真栈 e2e（2026-12-07；isolated `tkv2-topowrite-20261207c`；非 Gate/Stage/release 证据）**：enforce `4 passed / 1 skipped`——真实 `resolveEdgeRef` legacy seed（edge n1,e1）+ bodyKey 经 web 首写 seed 门提交；后端同 EditTxn native op36 校验、分配恰一条 `TopologyBinding`（outputRevision=1）并持久化 canonical `edgeRefV2`（effective digest 覆盖改写后 params）；canonical ref 后续 edit、push、完整重开保持；负例 6 项零写；shadow `2 passed / 3 skipped`（v2 create/update/fillet 均 SHADOW_ONLY 零写）。live 栈未触碰；未覆盖 UI 对话框、shell 面 seed、multi-target seed、OD-IP-5 生命周期。证据 `architecture/AG1-RPC-V2-TOPOLOGY-WRITE-E2E-EVIDENCE-2026-12-07/`。 |
| [architecture/ADR-MAP-14-part-metadata-drawing-and-visualization-DRAFT.md](./architecture/ADR-MAP-14-part-metadata-drawing-and-visualization-DRAFT.md) | **ADR-MAP-14 Part 元数据/工程图/可视化（AG2，Owner 2026-12-05 批准）**：PartProperties 绑 PartId（schema 版本化）；材料=版本化库引用；外观 assignment vs 渲染；pattern 属性复制经 FeatureInstanceId；BOM 最小字段集只读 valid revision；drawing 定义记录 pin 精确 revision；共享 Tolerance DTO；PMI=TopologyRef+tolerance；artifact 携带网格化参数与边分类（sharp/tangent/silhouette），渲染公差不入金标 |
| [architecture/AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md](./architecture/AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md) | **Stage 0b Gate-Only AIRR（Owner A 2026-12-01）**：S6 版本门/S3-S7-S8 pre-EDE L2/NoLocking/N8-N9-N10 的产品实现范围、复用矩阵、跨仓影响、迁移/回滚、测试与发布门；不新增建模功能、不发布、不 on-prem/default；当前 SolveSpace SaaS-only，ShengMo 未来 backend |
| [architecture/STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md](./architecture/STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md) | **Stage 0b 剩余 ARB 决策包（Owner D27 已批方向/本地阈值；config 首片+N10 编码+N9-01/02 已验证；ARB/Legal 未签/未冻结/未进入 Stage 1）**：7 项剩余决策（config 容器/BIS 基类/cache/非活动写/A1 audit；cursor/Final 持久化与 `setPlannerView` RPC/ghost-hidden/edit-at-cursor；N8 沙箱/cgroup/pidfd/seccomp/LSM/attestation/on-prem-GPL；N10 阈值与 Hub tenantId no-fallback；真实 Hub 等价环境或显式入口修订；证据/提交策略与受控 store；N7/GPL artifact/SBOM/signature/attestation/Legal-Release L1–L8）的问题、选项、推荐、失败判据、回滚、依赖、owner 与关闭证据；含最小 Stage 1 签字集与 decision→gate→evidence 映射；不宣称 Stage 1 入口 |
| [architecture/ADR-G2-12-schema-bis-freeze-local-lan.md](./architecture/ADR-G2-12-schema-bis-freeze-local-lan.md) | **ADR-G2-12（Proposed；Owner D27 方向已批，非 ARB 冻结）**：本地/LAN 范围下 LubanCAD schema 1.0.2 冻结依据；`LubanDocumentVersion` 字段/门禁/迁移/旧库只读；S9 语义对象/所有权与 config 方案 A 的 interplay；frozen vs deferred（最终 BIS 基类/容器/索引留 ARB）；回滚/失败判据/签字；不宣称冻结/Stage 1 |
| [architecture/N7-GPL-INTERNAL-USE-POSITION-2026-12.md](./architecture/N7-GPL-INTERNAL-USE-POSITION-2026-12.md) | **N7/GPL 内部使用与局域网交付立场（Proposed；D27 处理方向，非法务意见/非合规声明）**：GPL-3.0-only `slvs.node` 当前 stop-ship；内部使用 vs distribution 场景矩阵；若 LAN 交付构成 distribution 的 notice/source offer/provenance 要求；D26 生产 registry/SBOM/signature/attestation 后置但不豁免法律义务；Legal 判定仍必需；不宣称合规/Stage 1 |
| [architecture/STAGE-0B-N9-RESIDUAL-POLICY-DECISION-PACKET-2026-12.md](./architecture/STAGE-0B-N9-RESIDUAL-POLICY-DECISION-PACKET-2026-12.md) | **N9 残余政策决策包（Owner D27 已批方向；N9-01/02 已验证、N9-03/04 已钉住；ARB 确认/整体关闭未完成）**：read-miss 持久化、cross-scope 多源 body、group 单成员 txn 交错、pull/import 读路径瞬态一致性的问题/现状证据/选项/推荐/失败判据/回滚/owner/关闭证据与 Stage 1 影响；含 compact 决策矩阵、最小代码/测试计划与证据缺口；不宣称 N9 关闭或 Stage 1 |
| [architecture/MODELING-CAPABILITY-MATRIX-2026-11-30.md](./architecture/MODELING-CAPABILITY-MATRIX-2026-11-30.md) | **建模能力与架构成熟度矩阵（Assessment）**：Onshape 527 主题/Part Studio 153/数据管理 68 主题；能力账本 126 行 `full=0`（blocked-kernel=2/blocked-license=1/blocked-design=1/gated=49/partial=73）与 0/12 数据管理家族；Thicken/DeleteFaces public 入口已 fail-closed（X-07 仍 open；真栈未跑）；草图/特征/数据管理/横切契约的 AML-0..5 矩阵、覆盖结论与不宣称 |
| [architecture/P1-NEXT-GOALS-2026-12.md](./architecture/P1-NEXT-GOALS-2026-12.md) | **P1 下一阶段目标与角色规划（Planning）**：技术负责人/总架构师/五条工作流的职责、2/4/8 周计划、决策日历（D1/D11/D15/D17/D18/D19/D20…）、验收指标、DoD 与不做什么；不是排期承诺或 Gate 证据 |
| [architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md](./architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md) | **D1 Part Studio Phase 1 范围决策（Owner-approved 2026-11-30；1C included）**：Onshape 81 Feature Tools/55 草图工具/15 约束/12 数据管理家族的纳入/排除清单；Phase 1 Full Part Studio 分 1A/1B/1C，1C（曲面/曲线、钣金/框架、MBD/PMI）纳入并作为独立子轨道；Phase 1 数据管理最小集与 MCP manifest-first 范围；不勾 Gate |
| [architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md](./architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md) | **Phase 0.5 架构硬化 8 周计划（Owner-approved；W1–W4 authorized）**：身份/Manifest/端口/DAG/typed tabs/版本/checkpoint/undo/cache/trust 的决策与 Spike；W1–W8 交付、Exit Gate 与证据；1C 只做 ADR/内核/许可/验收计划；未过 Exit Gate 不启动 Phase 1 功能波次；不是排期/Gate 证据 |
| [architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md](./architecture/REFERENCE-ARCHITECTURE-V1-2026-12.md) | **参考架构 v1（Draft/Proposed；owner direction confirmed）**：Part Studio Phase 1 五层架构（数据/契约/执行/草图/验证）、身份模型、Manifest/paramsVersion/ports/DAG、typed tabs、数据不变量 I1–I10、Phase 2 预留与决策映射；不是冻结/实现/Gate |
| [architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md](./architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md) | **AIRR：Sketch/Region 稳定身份（Proposed；owner direction confirmed）**：stableId 加法式、region 签名、feature→entity 依赖索引、破坏性编辑守卫、平面/面源跟踪、paramsVersion/迁移；目标 0 silent retarget；未实现/未勾 Gate |
| [architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md](./architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md) | **G2 C1–C4 决策草案（Proposed；owner direction confirmed）**：Manifest shared JSON 单一来源、paramsVersion 顶层、包/接口对齐、最小 formSchema、拒绝草图延后、shadow→enforce、迁移单所有权、manifest hash 冻结；端口信封先行、TopologyRef、typed tabs；ARB 未签字 |
| [architecture/MCP-INTERFACE-SPEC-SKELETON-2026-12.md](./architecture/MCP-INTERFACE-SPEC-SKELETON-2026-12.md) | **MCP 接口规格骨架（Draft；owner direction confirmed）**：manifest-first 生成 tool schema/catalog；preview→HITL→commit→receipt→undo；选择/TopologyRef/错误/幂等/权限；排除项不生成工具；不是完整规格/实现/Gate |
| [architecture/PHASE-0.5-W3-W4-SPIKE-PLAN-2026-12.md](./architecture/PHASE-0.5-W3-W4-SPIKE-PLAN-2026-12.md) | **Phase 0.5 W3–W4 Spike 计划与只读基线（W3 started）**：ID/MAN/PORT/TAB/TOPO/DM/CACHE 七个 Spike 的输入、环境、步骤、证据模板、失败动作；已记录 region 面积索引、push 清 undo 等公开证据；未执行 Spike、不改代码、不勾 Gate |
| [architecture/PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md](./architecture/PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md) | **Phase 0.5 W4 Spike 执行记录**：ID/MAN/PORT/TOPO/TAB 五个语义/结构原型 59/59 检查通过；S-G2-01 21 行静态语义对拍（G1–G11）；ID-01 真实集成 11 R1 + 签名碰撞；CACHE-01 原始 5 PASS/5 FAIL（D20 slice 隔离 full-stack UI T1/T2 2/2 PASS；C3/C7 仍缺）；DM-01 isolated-stack PASS（55/55，required 20/20）；D20 slice + DM-01 隔离 full-stack PASS；未冻结 C1–C4、未勾 G2/Gate |
| [architecture/W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md](./architecture/W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md) | **W4 CACHE-01 缺陷证据（原始 FAIL；D20 slice full-stack UI PASS）**：native undo 留 stale FeatureOutputCache（下一次编辑复活撤销几何）、pull 不失效、冷 preview 写事务、autosave push 清 undo、无操作组、缓存无淘汰；真实 StandaloneDb+native+FeatureService 运行证据；D20 最小修复已合并 backend main `9c11c0e`（`4d4877f`）并完成隔离 full-stack UI T1/T2 2/2（undo/redo/pull 失效+冷 preview fail-closed；C3/C7/pull UI 仍缺）；未合并 main、未勾 Gate |
| [architecture/W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md](./architecture/W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md) | **W4 ID-01 真实集成证据（R1 确认）**：真实 StandaloneDb+solver+面域提取+FeatureOp/EDE 复现 11 个面积索引静默改指；实体集签名在整圆+弦场景碰撞；D17-3 需 loop-fragment/topology 或 kernel face ID；AIRR A1–A8 未满足；未改代码、未勾 Gate |
| [architecture/AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP.md](./architecture/AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP.md) | **AIRR：C3 push/undo 边界 + C7 操作组（Owner-approved；已合并/扩展公共 RPC）**：autosave push 清 undo 时只显示一次真实边界（不承诺跨 push undo，X-15 open）；`applyOpGroup` multi-txn 一次 undo 回退整组；shared 1.86.0 `applyFeatureOps` + backend 薄壳 + web/Agent 入口；C3 full-stack autosave e2e T1/T2 2/2 PASS；C7 batch 真栈 UI e2e T1/T2 2/2 PASS（一次 undo 回退整组；失败组 tree/head 不变；失败后 cold rebuild txn caveat） |
| [architecture/AIRR-2026-12-CACHE-UNDO-INVALIDATION.md](./architecture/AIRR-2026-12-CACHE-UNDO-INVALIDATION.md) | **AIRR：Cache/Undo/Pull 失效最小切片（Owner-approved；已合并 backend main `9c11c0e`）**：native undo/redo 与 pull 成功后按 DB 失效 FeatureOutputCache；冷缓存 preview fail-closed；不新增 RPC/schema；不覆盖操作组/autosave/容量；隔离 full-stack UI T1/T2 2/2 PASS；不是完成或 Gate 证据 |
| [architecture/W4-DM-VER-01-FINDINGS-2026-12.md](./architecture/W4-DM-VER-01-FINDINGS-2026-12.md) | **W4 DM-01 隔离栈证据（PASS）**：Hub 修复 `b55c1b1`（main `ba98c27`）重建后 55/55 PASS，required 20/20；C53/C54 稳定业务码；真实 NV/checkpoint/只读/ACL/version-ref；隔离栈已 down -v、live 未变；无浏览器 UI/Gate/生产声明 |
| [architecture/PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md](./architecture/PHASE-0.5-1C-S-SURFACES-CURVES-2026-12.md) | **Phase 0.5 1C-S 曲面/曲线规划（Draft；仅规划）**：18 工具（7 曲面 + 11 曲线）语义/参数/依赖矩阵；现状 0 FeatureType、仅 `ui.curves`/`ui.surfaces` gated、无 sheet/curve 底座；ACIS Modeler+Polyhedra 许可候选与 InterOp/healing/tolerant stitch 封锁；建议先曲线后曲面（Wave 1a/1b）与逐 op gate；C1–C4 数据契约依赖；七维验收/oracle、RACI、风险与 1CS-D1..D12；不实现 1C、不改契约、不勾 Gate |
| [architecture/PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md](./architecture/PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md) | **Phase 0.5 1C-M 钣金/框架/Flex PCB 规划（Draft；仅规划；Owner-approved 24 文档计数 + Frame core 首切片方向 2026-11-30）**：24 文档 = 22 工具 + 2 库（Finish 纳入；库为数据）；15 钣金/5 框架/2 Flex 矩阵；无内核通道、`ThickenSheet` blocked-license（public core/editor/web 已 fail-closed；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open；真栈仅 N3B narrow PASS）、Convert 待暴露；首切片 Frame core（非钣金，方向已批）；C1–C4/D11/D20 依赖；oracle/RACI/风险/1CM-D1..D12；不实现、不改契约、不勾 Gate |
| [architecture/PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md](./architecture/PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md) | **Phase 0.5 1C-B MBD/PMI/材料/外观/表格规划（Draft；仅规划；Owner-approved 8 核心 + 表格拆分 2026-11-30）**：Help 组 32 = 1C-S 18 + 1C-M 1 + 共享 2 + 1C-B 11；1C-B 核心 8 主题，Variable/Hole 表归 1B、Custom 排除、Routing 归 1C-S；MBD/公差/检验/材料/外观/表格矩阵；C3 面引用/D17 尺寸 ID/configurations 依赖；首切片材料 + 零件级外观（方向已批）；oracle/RACI/风险/1CB-D1..D12；不实现、不改契约、不勾 Gate |
| [architecture/PHASE-0.5-1CM-1CB-DECISION-PACKET-2026-12.md](./architecture/PHASE-0.5-1CM-1CB-DECISION-PACKET-2026-12.md) | **1C-M/1C-B 剩余决策包（Draft；Phase A/B 方向 Owner-approved 2026-11-30）**：22 项决策分类（owner direction/evidence/ARB/appointment）；A1–A10 已批（1CM-D3/D4/D5/D6/D7/D12 宣称；1CB-D2/D3/D6/D8/D12 宣称）；B1–B4 已批（1CM-D1 首切片 Frame core；1CB-D5 材料快照；1CB-D7 表格投影；1CM-D9/1CB-D9 oracle）；1CM-D2/D8/D10/D11 与 1CB-D4/D10/D11/lead 仍受 evidence/ARB/appointment gate；不实现、不改契约、不勾 Gate |
| [architecture/P1-STATUS-2026-11-25.md](./architecture/P1-STATUS-2026-11-25.md) | **P1 平台/架构执行状态（活文档）**：按任务登记实测基线、命令/退出码/计数/耗时、红绿表与未运行项；§1 D1 基线（install/build/test/lint/contract/release hygiene）+ §10.1 D1–D10 收口总表 + §11–§16 Phase 2（G-H1/C7-A/C7-B/T3b/B3 剩余格/决策包/收口/P1-P2-S1 B3 安全修复）+ §17 Phase 3 T1（C7 release-edge/CR-04/CR-06/pending-txn）+ §18 Phase 3 收口（T1–T3）+ §19 Phase 4 T1（B1.2b/X-20 每消息新鲜度门；X-20 仍 open）+ §20 Phase 4 收口（T1–T4；B4/B6 审计、tile signing AIRR Proposed；PEP 当前 42）+ §21 Phase 5 收口（T1–T3；checkpoint 收敛/官方变体；100/100、50 action、22/22；Hub 单测 200/1908；Phase 5 时无 live canary）+ §22 Phase 6 隔离 live canary（checkpoint/image/group/favorites 四族；Hub 单测 200/1914；B4 full-success 1/50、B6 7/19；非完整矩阵/生产）+ §23 Phase 7（G-X6 group-add closure；53/53 live；Hub 单测 203/1944；G-X7/concurrency 当时开放）+ §24 Phase 8（G-X7 sibling direct-member closure；43/43 live；Hub 单测 206/1980 为 Phase 8 时点；alias/23505/422/concurrency 残余开放）+ §25 Phase 9 B4 C1（5 条代表 action routes；25/25 action + 42/42 legacy；B4 4/50 2xx / 5/50 exercised；Phase 9 时 C2–C4 未跑；tests 206/1980 为 Phase 9 时点）+ §26 Phase 10 B6 C4（ServiceAuthGuard conflict fix；36/36 service-token negative samples；B4/B6 counts unchanged；tests 206/1990 为 Phase 10 时点；C4 仅采样、C2/C3 未跑）+ §27 Phase 11 image/favorites（per-image blob cleanup 23/23 + favorites 26/26 = 49/49；tests 207/2016 为 Phase 11 时点；C2/C3、完整矩阵未跑）+ §28 Phase 12 systemic guard UUID（guard-side legacy/action/service 样本；tests 209/2064 为 Phase 12 时点；briefcaseId/resourceId 500 由 P13 关闭；C2/C3、完整矩阵未跑）+ §29 Phase 13 briefcase/resource/facade malformed-ID（57/57；Phase 13 时点 tests 214/2111；C2/C3、完整矩阵未跑）+ §30 Phase 14 image storage hardening（lowercase keyspace、aggregate DELETE per-row storagePath + prefix sweep、trailing-slash 404；35/35；Phase 14 时点 tests 214/2123；残留 group/23505/uppercase orphan caveat）+ §31 Phase 15 B6 C3 briefcase owner-route（enforce 6/6、43/43；shadow 23/23 residual；DB/audit gap；combined B6 live 9/19 composed；tests 214/2123 unchanged；C3 locks/changeset/NV 未跑）+ §32 Phase 16 B6 C3 lock owner-route（enforce 8/8、62/62；`POST /locks` ownership fix；shadow 24/24 observations；lock audit gap；combined B6 live 16/19 composed；tests 215/2133；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups 未跑）+ §33 Phase 17 changeset owner-route/`/file`（enforce 5 handlers、29/29；owner/descriptor fixes + 409 error codes；shadow 24/24 observations；changeset audit gap；combined B6 live 19/19 composed；tests 217/2174；C3 NV/extended-data/groups 仍 unrun）+ §34 Phase 18 B4 C2 deny-side/guard-allow（50/50 viewer/outsider deny；50/50 admin guard-allow；50 PASS/0 deviation/fail/N/A；B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；tests 217/2174；full C2 business 未跑）+ §35 Phase 19（NV DELETE 缺失/软删除/重复/并发 404/204 修复；B7 同事务 NV create/update/delete + changeset.complete 审计；19B action+write 25/26（worker 401 route-pin deviation，非 pass）+ legacy 24/24；19C delete/complete focused；tests 219/2192；B4 7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；backlog 2；full C2 business 未跑）+ §36 Phase 20（ext/group DELETE/member/cascade 修复；20C action+write 119/119 + legacy 119/119、normalized diff 0；20D cascade/stale-child + 13-route regression 52/52；tests 221/2212；B4 19/50 2xx、20/50 exercised（去重）、B4U 30/50；C3 13/13 user-only 子集 live-covered；B6 19/19 composed 不变；ext/group audit delta 0；cross-user ext/group 写 document-scoped 待 owner/ARB；lock/release AIRR Proposed；backlog 2；full C2 未跑）+ §37 Phase 21（briefcase keep-alive/DELETE 404 修复；file annotation 200→201；21B action+write 75/75 + legacy 75/75；21C 51/51；tests 221/2218；B4 27/50 2xx、28/50 exercised（去重）、B4U 30/50；B6 19/19 composed 不变；audit 18 rows/mode；briefcase update/keep-alive/release/delete 与 file 无 audit；lastUsedAt caveat；cross-user legacy ownerScope contract note；backlog 2；full C2 未完成） + §38 Phase 22（permission malformed 500→400；22C 108/108 action+write + 108/108 legacy、12/12 doc.manage；tests 222/2222；B4 39/50 2xx、40/50 exercised（去重；Phase20 19/20、Phase21 27/28）；B4U 30/50；remaining 10 doc.write；B6 19/19 composed 不变；audit 11 rows/mode；backlog 2；full C2 未完成）+ §39 Phase 23（lock/pool malformed-ID 修复；23C 10/10 doc.write 96/96 + 96/96；23D 40/40 + 40/40；tests 223/2235；B4 49/50 2xx、50/50 exercised（+10 new doc.write；B4U 30/50；只有 checkpoint auth-only）；B6 19/19 composed 不变；audit 16 rows/mode；backlog 2；full C2 未完成）；不是 Gate 通过记录 |
| [architecture/P1-MASTER-TASK-LIST-2026-11-29.md](./architecture/P1-MASTER-TASK-LIST-2026-11-29.md) | **P1 总任务清单（docs-only；不是 Gate/批准/完成记录）**：G0–G5/Release/DR/G2/G3 状态、P1-D1..D10、Phase 2–23 任务 ID/证据/残余、B1–B7/B10、B4/B6 覆盖与 G-A..G-X、C0–C10、EXCEPTIONS 27 条、Release G-R1..R9、DR/规模/HA/PDM/可观测/配额/备份/可复现、D-1..D-12 与 C5/G2 ARB；含 Phase 19/20/21/22/23 审计/覆盖更新、UNKNOWN/未证实与历史口径对照；不改变任何默认值 |
| [architecture/B6-NV-EXTENDED-GROUPS-CLASSIFICATION-2026-11-29.md](./architecture/B6-NV-EXTENDED-GROUPS-CLASSIFICATION-2026-11-29.md) | **B6 NV/extended-data/groups 分类决策包（Proposed；未批准/未选择/未实现）**：NV create/update/delete、checkpoint PUT、extended-data 6 条、groups 7 条的当前 user-only/service/OBO/审计事实；Phase 19 NV audit/live 与 Phase 20 20C 13/13 user-only live 已登记，但 ext/groups 仍无 audit/service/OBO；D-2/D-6 的 A/B/C/D 选项、后果、AIRR/ADR/契约/CCB、安全 owner 角色、测试/canary/回滚；推荐 D（按路由拆分）但明确待 owner/ARB 决定，不改变默认值 |
| [architecture/G0-EXECUTION-PLAN.md](./architecture/G0-EXECUTION-PLAN.md) | **G0 执行计划（架构冻结第 0 阶段）**：16 项决策、16 个 Spike、20 个 ADR、两周日历、证据模板、G1 初始 backlog 与 Gate 验收；本阶段不写功能代码/不改 schema/native/不发布 |
| [architecture/G0-DECISION-REGISTER.md](./architecture/G0-DECISION-REGISTER.md) | **G0 决策登记册**：16 项决策的选项/建议/失败判据/影响/owner/签字区；未签字项不得作为开发依据 |
| [architecture/G0-SPIKE-REGISTER.md](./architecture/G0-SPIKE-REGISTER.md) | **G0 Spike 登记册**：16 个 Spike 的环境/步骤/证据/通过判据/失败动作/结果汇总；不得伪造 PASS |
| [architecture/INDUSTRIAL-READINESS-PROGRAM-2026-11-24.md](./architecture/INDUSTRIAL-READINESS-PROGRAM-2026-11-24.md) | **工业级生产架构总纲（2026-11-24）**：以 G0–G3 为顺序，汇总七个领域审计后的身份/ACL/归因、账本/版本/规模、DR、发布/CI/安全、G2 契约、内核/许可工作流；定义工业级 DoD、关键路径、Stop-ship 与不铺功能的执行顺序 |
| [architecture/G0-GATE-REPORT-2026-11-24.md](./architecture/G0-GATE-REPORT-2026-11-24.md) | **G0 Gate 评估（2026-11-24）**：正式结论 **NO-GO**；16 决策未签字、20 ADR 全 Proposed、16 Spike 仅 S0-4 真栈 PASS、法律 stop-ship 未解；按 owner directive 对 G1 采用 **CONDITIONAL GO**，不得替代 Gate 签字 |
| [architecture/G1-EXECUTION-PLAN.md](./architecture/G1-EXECUTION-PLAN.md) | **G1 执行计划（平台正确性）**：会话/身份/账本/灾备/CI 的 Sprint 1–3 工作包、Sprint 1 任务单、DoD 与 G1 Gate 验收 |
| [architecture/SESSION-ISOLATION-DESIGN.md](./architecture/SESSION-ISOLATION-DESIGN.md) | **C2/C3/C6 会话隔离实现设计**：连接权威/session 上下文、per-session briefcase、Editor/undo 所有权、路径白名单、外部 lease 接口、迁移/回滚与测试矩阵 |
| [architecture/IDENTITY-ACL-DESIGN.md](./architecture/IDENTITY-ACL-DESIGN.md) | **B2/B3 身份与按文档授权设计**：OBO 委托/服务身份双平面、Hub PDP + MS/WA/storage PEP、groups/shares、真实归因、分阶段强制与负例矩阵 |
| [architecture/CHECKPOINT-GENERATOR-DESIGN.md](./architecture/CHECKPOINT-GENERATOR-DESIGN.md) | **D4 checkpoint generator / D3 clone-fork 设计**：worker/queue/storage/DB 状态机、manifest/readback、retention、clone/fork 语义与 FK 修正、测试与回滚 |
| [architecture/ADR-G0-04-ledger-version-checkpoint.md](./architecture/ADR-G0-04-ledger-version-checkpoint.md) | **ADR-G0-04（Proposed，未 ARB 签字）**：不可变账本/字节校验、Version→真实 checkpoint 绑定、Duplicate vs Fork-with-history、迁移与回滚不变量 |
| ADR-G0-01/02/03/12 | [产品范围与分期](./architecture/ADR-G0-01-product-scope-phasing.md) · [部署/租户](./architecture/ADR-G0-02-deployment-tenant.md) · [协同模型](./architecture/ADR-G0-03-collaboration-model.md) · [市场/合规](./architecture/ADR-G0-12-market-compliance.md)；全部 Proposed under owner directive 2026-11-24，未 ARB 签字 |
| ADR-G0-05/06/07/08/11 | [几何持久化/TrueForm](./architecture/ADR-G0-05-geometry-persistence-trueform.md) · [渲染边界](./architecture/ADR-G0-06-rendering-boundary.md) · [导入导出许可](./architecture/ADR-G0-07-import-export-licensing.md) · [装配/工程图/PDM](./architecture/ADR-G0-08-assembly-drawing-pdm.md) · [变量/配置](./architecture/ADR-G0-11-variables-config-scope.md)；全部 Proposed，未 ARB 签字 |
| ADR-G0-09/10/13/15 | [会话/进程模型](./architecture/ADR-G0-09-session-process-model.md) · [Undo 粒度](./architecture/ADR-G0-10-undo-granularity.md) · [持久化 ack](./architecture/ADR-G0-13-persistence-ack.md) · [迁移契约](./architecture/ADR-G0-15-migration-contract.md)；全部 Proposed，未 ARB 签字 |
| ADR-G0-14/17/18/19/20 | [DR/RPO-RTO](./architecture/ADR-G0-14-dr-rpo-rto.md) · [数据平台/对象存储/队列](./architecture/ADR-G0-17-data-platform-object-storage-queue.md) · [可观测/发布/回滚](./architecture/ADR-G0-18-observability-release-rollback.md) · [供应链/SBOM/许可](./architecture/ADR-G0-19-supply-chain-sbom-license.md) · [租户/合规/审计](./architecture/ADR-G0-20-tenant-compliance-audit.md)；全部 Proposed，未 ARB 签字 |
| [architecture/LEGAL-REVIEW-QUESTIONS-2026-12-06.md](./architecture/LEGAL-REVIEW-QUESTIONS-2026-12-06.md) | **独立 Legal 评审问题包（L1；25 项 open；不是法律意见/许可结论/Gate）**：ACIS 2025.1.0.1 授权范围与 76-symbol 审计（74 allowed/1 needs-review/1 adr-blocked；`api_sheet_thicken` 头标 Modeler 与 ADR Interop-blocked 冲突；`api_set_mesh_manager_to_default` 无标签）；Polyhedra 名称映射/CATIA-CGM/SPAAcisDs 间接调用；STEP/IGES/healing 未授权；libslvs GPL-3.0-only 内部/on-prem 边界；TrueForm/SAB/双后端；Owner 批准不替代 Legal；结论前 blocked-license/blocked-kernel 不变；不含私有路径/供应商机密/native 构建证据 |
| [architecture/G2-CONTRACT-FREEZE-PLAN-2026-11-24.md](./architecture/G2-CONTRACT-FREEZE-PLAN-2026-11-24.md) | **G2 契约预冻结计划**：Manifest、typed tab、输出/拓扑/选择、session/command/undo 的最小契约集与冻结顺序；明确 G1 未通过前不正式冻结、不铺特征 |
| [architecture/G2-SPIKES-2026-11-24.md](./architecture/G2-SPIKES-2026-11-24.md) | **G2 六个预冻结 Spike**：manifest dry-run、split/mirror 双端口、legacy tab 双读、topology/selection、session/command/undo shadow、format/kernel tag；全部 Not run，含失败动作与证据边界 |
| [architecture/G2-ARB-DECISION-PACKET-2026-11-27.md](./architecture/G2-ARB-DECISION-PACKET-2026-11-27.md) | **G2 ARB 决策包（Decision packet — Proposed；未签字/未冻结）**：S1–S6 分类（S1/S2 事实勘误不需 ARB；S3–S6 需 ARB）、S3–S6 与 D-M0-1..9 逐项决策卡（问题/候选/v0 §15 建议/失败判据/回滚/依赖/影响仓/ARB 裁决点）、权威顺序、ARB 最小输入与“无 S-G2-01 证据 → 不能冻结”、明确不宣称；G1 仍 0/15、S-G2-01 Not run |
| G2 ADR | [Feature Manifest](./architecture/ADR-G2-01-feature-manifest.md) · [输出/拓扑/选择](./architecture/ADR-G2-02-output-topology-selection.md) · [typed workspace/tabs](./architecture/ADR-G2-03-typed-workspace-tabs.md) · [session/command/undo 所有权](./architecture/ADR-G2-04-session-command-undo-ownership.md) · [历史有序特征图/端口](./architecture/ADR-G2-05-history-ordered-feature-graph.md) · [原生约束求解器](./architecture/ADR-G2-06-native-constraint-solver.md) · [草图区域身份](./architecture/ADR-G2-07-sketch-region-identity.md) · [undo/pull/cache](./architecture/ADR-G2-08-undo-pull-cache-boundary.md) · [DocumentVersionGate](./architecture/ADR-G2-09-document-version-gate.md) · [N9 全路径预认证](./architecture/ADR-G2-10-n9-full-pre-certification.md) · [会话级 cursor/Final](./architecture/ADR-G2-11-session-scoped-planner-view.md) · [schema/BIS 冻结方向（本地/LAN）](./architecture/ADR-G2-12-schema-bis-freeze-local-lan.md)；全部 Proposed，未 ARB 签字 |
| [architecture/FEATURE-MANIFEST-V0.md](./architecture/FEATURE-MANIFEST-V0.md) | **Feature Manifest v0 字段级契约（Proposed，未冻结/无实现）**：ADR-G2-01 的附录；16 个条目字段、生成/校验边界、`paramsVersion` 迁移、运行时 `interfaceVersion`+`manifestHash` 握手、失败/回滚与 L1/L2/L3 证据计划；不改变 shared/不新增 FeatureType |
| [architecture/CONTRACT-CHANGE-BOARD.md](./architecture/CONTRACT-CHANGE-BOARD.md) | **契约变更板（Process v1）**：shared/schema/FeatureOp/native/公共 REST 的提单入口、条目模板、P1 批准与 P2/P3 不直改规则、版本 bump/双端发布/冻结矩阵更新；当前 **1 条 Proposed**（CCB-20261128-001 release-edge tile signing，未批准）、无 Approved 条目 |
| [architecture/AIRR-2026-11-23-D4-CHECKPOINT-CONTROL-PLANE.md](./architecture/AIRR-2026-11-23-D4-CHECKPOINT-CONTROL-PLANE.md) | **AIRR：G1 D4 checkpoint 控制面（Hub 切片）**：D1.4/D1.7/D2/D6a/D4 范围、复用矩阵、schema/outbox/lease、flag 关闭、测试与延期项（真实 worker/D3/D5） |
| [architecture/AIRR-2026-11-23-D4B-CHECKPOINT-WORKER.md](./architecture/AIRR-2026-11-23-D4B-CHECKPOINT-WORKER.md) | **AIRR：G1 D4b 真实 checkpoint worker（作业面）**：独立 `checkpoint-worker`（私有 `luban-backend` 组件，仓外）、Hub 幂等 claim/heartbeat/complete/fail、native 生成/上传/独立回读、凭据边界（Hub storage-token SAS + claim iTwinId/container + 独立 chainRoot 双算，X-23/X-24 code exit）、fake Hub 编排测试；容器化 blocked，未跑真栈/native |
| [architecture/AIRR-2026-11-23-D5-VERSION-OPEN.md](./architecture/AIRR-2026-11-23-D5-VERSION-OPEN.md) | **AIRR：G1 D5 只读版本打开**：`LubanIpcInterface` 1.1.0 additive `downloadVersionBriefcase`（changesetId/index/Named Version）、MS Hub 目标解析、`briefcaseId:0` 只读下载、版本键缓存隔离、无写租约/head 变更、save/push 与可写重开 403；单测已跑，真栈版本几何/树/head 不变 blocked（X-25） |
| [architecture/ADR-G0-16-identity-attribution.md](./architecture/ADR-G0-16-identity-attribution.md) | **ADR-G0-16（Proposed under owner directive 2026-11-23；未 ARB 签字）**：用户路径 OBO、后台 service identity、Hub 唯一 PDP、真实归因、分阶段强制与 B1.2 阻塞项；附录 A（2026-11-24）记录 B6 P0 service client credentials 选择 |
| [architecture/AIRR-2026-11-23-B2-OBO-B3-ACL.md](./architecture/AIRR-2026-11-23-B2-OBO-B3-ACL.md) | **AIRR：G1 B2/B3 P0 shadow**：OBO delegation handle、shadow decision、PEP 覆盖清单与 fail-closed 启动断言、additive token/audit schema、shadow→enforce 分阶段；未签字、未勾 Gate |
| [architecture/B3-ENTRY-PEP-AUDIT-2026-11-24.md](./architecture/B3-ENTRY-PEP-AUDIT-2026-11-24.md) | **G1 B3.1 只读审计（非 AIRR）**：Hub/MS/BFF/WA/storage 入口→当前检查→缺口矩阵；确认 MS download/open/FeatureOp/直改/export 无 per-doc ACL、Hub `X-API-Key` 旁路、groups/shares 未参与授权、匿名 tile/storage；给出 B3.1a–g 依赖顺序；未改代码、未强制 |
| [architecture/AIRR-2026-11-24-B3-PEP-COVERAGE.md](./architecture/AIRR-2026-11-24-B3-PEP-COVERAGE.md) | **AIRR：G1 B3.1a PEP 覆盖清单与路由元数据门禁（仅分类）**：MS `pepCoverage` v2（30 入口、闭合状态、启动断言）、Hub 27 个内容 controller 反射门禁 + 46 条 `PEP_ROUTE_EXCEPTIONS`（X-27）、BFF `/api` 透传 manifest；新增路由未分类即测试失败；不强制、不改 guard/controller、未跑真栈，B3/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-24-B3-HUB-RESOLVER-ALIGN.md](./architecture/AIRR-2026-11-24-B3-HUB-RESOLVER-ALIGN.md) | **AIRR：G1 B3.1b Hub 授权 resolver 对等**：本地组 `roleIds` 继承（`imsGroups` 不支持则 fail closed）、iTwin shares 执行（View/Edit/Manage、email/domain、denyList 优先、过期、secured 不授予）、`doc.read/doc.write/briefcase.write/changeset.push` 四动作与四维度 AND 映射、`/permissions` 与决策端点共用 resolver；additive 迁移 `20261124000005/00000006`；Hub 全量 unit 172/1560 + 隔离 relational e2e 6/6；路由级强制仍 B3.1c–g，storage/tile/WA 未覆盖，B3/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-24-B3.1c-MS-READ-ENFORCE.md](./architecture/AIRR-2026-11-24-B3.1c-MS-READ-ENFORCE.md) | **AIRR：G1 B3.1c MS 读强制**：`AUTH_B3_READ_MODE=off/enforce`（默认 off，enforce 要求 OBO shadow + service name）；download/open 按 readonly=`doc.read` / rw=`doc.read`+`briefcase.write`，version-open/FeatureOp 读 `doc.read`；决策先于 reserve/download/db close/open/resolver/ensureInitialized，deny/unavailable fail closed（`AuthorizationDenied` 403 / `AuthorizationUnavailable` 503）；OBO 按 iModel+scope 集合缓存、决策按动作集合缓存、首个读等待在途 handle provisioning；MS 全量 unit 绿、tsc/build 绿，**隔离 Hub+MS gate/OBO canary 通过**（真实 ACL/OBO/decision + handler 拒绝；native 下载/打开由 B3.1d native canary 在 read off 下证明，读强制+native 未验证），B3.1d 写强制已实现（默认 off，见同目录 B3.1d AIRR）/路由级强制仍 future，B3/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-24-B3.1d-MS-WRITE-ENFORCE.md](./architecture/AIRR-2026-11-24-B3.1d-MS-WRITE-ENFORCE.md) | **AIRR：G1 B3.1d MS 写强制（d1–d5 实现，默认 off，已本地提交）**：`AUTH_B3_WRITE_MODE=off/enforce`（enforce 要求 OBO shadow + service name + direct-edit guard enforce）；FeatureOp 写/预览/PartStudio/rename/lease/直改/save/pull=`doc.write`，abandon=`briefcase.write`，push=`doc.write`+`changeset.push`，release lease 不强制；决策先于 service init/EditTxn/save/push/pull/abandon/lease，deny/unavailable 403/503 无回退；写决策缓存强制 ≤5s（读 ≤30s）；`pepCoverage` v4；MS 全量 168 files/1724 passed +1 expected fail +8 skipped、tsc/build/新文件 eslint 绿；**隔离 Hub+MS 写 gate/OBO canary 通过**；**native 写 canary 通过**（真实 Hub baseline→native briefcase 下载/打开、FeatureOp 体积 500、push changeset 2、native mirror 体积 1000、push changeset 3、二次 briefcase 打开、outsider feature/save/direct deny；读强制+native 组合未证）；B4 Manage-only、handle 预算、push 服务账号、直改保存边界为残余；B3/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-24-B3.1e-HUB-ROUTE-ENFORCE.md](./architecture/AIRR-2026-11-24-B3.1e-HUB-ROUTE-ENFORCE.md) | **AIRR：G1 B3.1e Hub 内容路由强制（实现完成，默认 off，已本地提交）**：`AUTHZ_ENFORCE=off/read/write`（`full` 拒绝）；`read` 对带 `@RequirePermission` 的 GET/HEAD 路由执行用户 RBAC，`write` 覆盖全部方法；有效共享 key 不再是授权旁路（有用户则回落 RBAC，无用户 401），签名 service principal 仍 scope-only；原 46 条未标注例外（B3.1f 后余 43 条）保持 legacy（X-27）；路由门禁升级为“元数据+ACL guard 存在”。证据：全量 172 suites/1570 tests、tsc/eslint 绿；隔离 Hub canary 通过（off outsider+key=200；read GET=403、admin=200、POST legacy；write POST=403），日志无 key/token；IDOR/favorites/files/admin/storage 未改，B3/X-21/X-27 open，不勾 Gate（**2026-11-28 P4 审计注**：文内“B3.1f 后余 43 条”为历史口径；当前 Hub 树反射目录为 **42**） |
| [architecture/AIRR-2026-11-24-B3.1f-HUB-IDOR-CLOSURE.md](./architecture/AIRR-2026-11-24-B3.1f-HUB-IDOR-CLOSURE.md) | **AIRR：G1 B3.1f Hub 跨 iTwin 授权收口**：access-control 子资源（roles/groups/members/invitations/shares/jobs）绑定路径 iTwin、iTwin image delete 校验归属、favorites/recents 写 ACL + 读 resolver 过滤；跨 iTwin 404；B3.1f 后 Hub 175/1589，D6 后全量 178/1606；行为变化（missing delete 404、favorites 写需 iTwin webview）待产品裁决 |
| [architecture/AIRR-2026-11-24-B3.1f-a-MS-DANGEROUS-SURFACES.md](./architecture/AIRR-2026-11-24-B3.1f-a-MS-DANGEROUS-SURFACES.md) | **AIRR：G1 B3.1f-a MS 危险非 IPC 表面**：`AUTH_B3_SURFACES_MODE=off/enforce`（默认 off）；enforce 下 export 经 B3.1c `doc.read`+OBO，progress/retry 在 Hub/DB/map/requeue 前 403 fail-closed；BFF 原样保留 401/403；MS/BFF 单测/tsc 绿，未跑真栈，B3/X-21/X-27 open |
| [architecture/AIRR-2026-11-24-W3-READ-PATH-UNDO-ISOLATION.md](./architecture/AIRR-2026-11-24-W3-READ-PATH-UNDO-ISOLATION.md) | **AIRR：G1 W3 读路径纯化 + undo 隔离**：读 RPC 走 `ensureInitializedForRead`，不 import/建 EditTxn/rebuild/push/迁移；oplog undo 按 verified principal+briefcase 过滤；`FEATURE_READ_INIT_MODE`/`OPLOG_AUTHOR_FILTER` 可回滚；MS 全量 1756 pass，未跑真栈，X-05/X-15 仍 open |
| [architecture/B3.1g-NEGATIVE-MATRIX-2026-11-24.md](./architecture/B3.1g-NEGATIVE-MATRIX-2026-11-24.md) | **G1 B3.1g 负例矩阵**：69 cells（Hub/MS/BFF/WA/storage/tile）；静态 check 61 pass/0 fail/8 unproven；2026-11-25 probe 64/0/5；**2026-11-27 T4 复测 4 unproven + 1 fail/security gap**（storage 匿名读取，development/default nginx profile；WA baseline 容器 public blob access；release/live 未 probe；owner 决策）；**P1-P2-S1 后 storage 转 partial**（WA private ACL + dev 非 tile 404，真实 canary；隔离 Hub+MS 已用 `downloadBriefcase`/`openBriefcase` 打开私有 baseline；release/live/生产账号/编辑器 UI 连接（P1-P3-T1 部分：editor 已连接、tile 24×403、渲染未证）/逐用户 Hub ACL 未证）；不升级为 pass，`EXCEPTIONS.md` 27 条不变 |
| [architecture/AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md](./architecture/AIRR-2026-11-24-D6-NV-CHECKPOINT-BINDING.md) | **AIRR：G1 D6 Named Version↔Checkpoint 绑定**：additive `checkpoint_named_versions` 多对多、成功即绑定、NV/checkpoint 删除护栏；Hub 全量 178 suites/1606 tests；仅 SQL-shape 迁移单测，无 fresh Postgres/live 栈，D3/D7/D8 仍缺 |
| [architecture/AIRR-2026-11-24-B2.2-ATTRIBUTION.md](./architecture/AIRR-2026-11-24-B2.2-ATTRIBUTION.md) | **AIRR：B2.2 真实归因（设计，未实现）**：user/service/user_via_service 主体、OBO actor header、changeset/briefcase/NV actor 列、write_audit_events 同事务；替换服务账号 push，含迁移/回滚/官方 SDK 限制，待 ARB |
| [architecture/AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md](./architecture/AIRR-2026-11-24-B6-P4B-AND-RETIREMENT.md) | **AIRR：B6 P4b + 共享 key/admin 退役（设计，未实现）**：owner 路由 OBO、baseline/admin 服务作用域、Bearer service JWT、KMS/RS256/JWKS/撤销、分阶段 canary 与退役顺序；X-21 仍 open |
| [architecture/AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md](./architecture/AIRR-2026-11-24-B4-WRITE-SHARE-LINK.md) | **AIRR：B4 Write/Share/Link（部分实现，全量未完成）**：`AUTHZ_WRITE_SEMANTICS=write`/resolver/projection 第一切片；2026-11-25 公共仓删除 fake link UI、收口 B 分享管理控件可见性；公开写路由仍 Manage-only、B 无 Write 档、shares UI 未做、denyList 边界未变 |
| [architecture/AIRR-2026-11-23-B6-SERVICE-IDENTITY-P0.md](./architecture/AIRR-2026-11-23-B6-SERVICE-IDENTITY-P0.md) | **AIRR：G1 B6 服务身份（Hub P0 / worker P1 / MS P2）**：`service_clients` + scrypt 哈希、CLI provisioning、`POST /auth/token/service` 短时 JWT、双模 `ServiceAuthGuard` 接入 audit/authz/delegation/checkpoint/session-status（新 scope `session.status`）、legacy 回滚；worker 内部 agent 与 MS session-status/OBO 内部调用 code-only 迁移（缓存/skew/401 清除/无 legacy 回落）；单元 + 隔离 relational e2e 绿（P2 未跑真栈 canary）；MS/WA/worker 数据面、用户数据面与共享 key 退役未做（X-21 open），不勾 Gate |
| [architecture/AIRR-2026-11-23-B6-DATA-PLANE-P3.md](./architecture/AIRR-2026-11-23-B6-DATA-PLANE-P3.md) | **AIRR：G1 B6 P3 Hub 数据面服务主体**：真实客户端端点清单（changesets/briefcases/checkpoints/locks/namedversions/baseline）、closed `data.*` scope 矩阵（additive 迁移 `20261124000004`）、`DataPlaneAuthGuard` 双模（有 `X-Service-Token` 才走服务主体；无 token 保持用户 JWT）、逐端点服务 pin 与 scope、owner 依赖路由显式 legacy-only、service 行为归因 `creatorName=service:<name>`；单元/tsc/eslint 绿，隔离 relational e2e 6/6（fresh Postgres 真实应用迁移；P2/P3 迁移 JSON 字面量缺陷已在评审中修复）；客户端未迁移、未跑部署 canary，B6/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-24-B6-P4-DATA-PLANE-CLIENTS.md](./architecture/AIRR-2026-11-24-B6-P4-DATA-PLANE-CLIENTS.md) | **AIRR：G1 B6 P4a 客户端数据面服务身份**：MS/worker/WA 各增显式数据面模式（默认 legacy），官方 IModelsClient 经公开 `restClient` 接缝装饰官方 `AxiosRestClient`、按 Hub P3 `(method,URL)` 矩阵只对 P3 且本服务 pinned 的路由注入 `X-Service-Token`；worker 只读 3 scope、WA baseline read/write、MS 不注入 baseline；provider 复用/新增（缓存/刷新/401 清除/无 legacy 回落），MS 仅要求 8 个非 baseline scope，注入前校验 Hub origin；owner 写与 failed/requeue/admin 仍 legacy（P4b）；单元/fake-Hub 绿，隔离 Hub + MS provider 跨仓 canary 通过（未跑部署形态三进程 canary），B6/X-21 open，不勾 Gate |
| [architecture/AIRR-2026-11-23-B7-AUDIT-V1.md](./architecture/AIRR-2026-11-23-B7-AUDIT-V1.md) | **AIRR：G1 B7 审计 v1**：`audit_events` additive `seq/prevHash/entryHash`、advisory lock 串行追加、冻结 v1 SHA-256、DB UPDATE/DELETE/TRUNCATE 触发器、service-only 查询/校验与链校验；单元 + 隔离 relational e2e 绿；高风险操作审计/阻断、异地 WORM/保留期、B6/B10 未做（X-26），不勾 Gate |
| [architecture/AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md](./architecture/AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md) | **AIRR：B7 锁/锁释放写审计（Proposed；未批准/未实现/未选定）**：建议 Option A 复用同事务 `write_audit_events`，覆盖 lock acquire/release/delete 与 changeset locks-release；无 schema/DTO/shared/MS 变更；不关闭 X-26/B7，不勾 Gate；lock/locks-release audit gap 仍 open |
| [architecture/AIRR-2026-11-30-CHECKPOINT-READY-OBSERVABILITY.md](./architecture/AIRR-2026-11-30-CHECKPOINT-READY-OBSERVABILITY.md) | **AIRR：checkpoint ready 可观测性（owner 已批准；Hub 审查分支 `p1-phase25-gh2-20261130`）**：四个 Prometheus family（generation/ready 延迟/NV 绑定/失败），ready 仍以 `checkpoints.state=successful` 为准；无 schema/RPC/worker/shared 变更；全量 225/2273 tests、隔离 `/metrics` 四 family 可抓取；P29 真栈 success/ready/complete binding 序列已抓取（success=1、ready=1、binding=1、failures=0）；idempotent/conflict 真栈序列/生产 SLO 未证；不关闭 G-H3/D5/G1，不勾 Gate |
| [architecture/AIRR-2026-11-30-VERSION-READONLY-UI.md](./architecture/AIRR-2026-11-30-VERSION-READONLY-UI.md) | **AIRR：Named Version 只读打开 UI（owner 已批准；公开审查分支 `p1-phase28-nv-ui-20261130`；strict UI canary PASS）**：历史面板打开版本、versionReadonly/徽标/写门/409 retry、打开前 auto-push flush；viewer 175/web 2835 tests、build 绿；真实浏览器 A/B/C 3/3（run `p28-ui-20261130T024523Z`）：只读 open/write RPC 拒绝/head 不变、409 retry+真实 worker2 checkpoint2、404 fail-closed；cleanup/live/source/sanitizer 全绿；不勾 Gate/D5 |
| [architecture/AIRR-2026-11-23-B5-TOKEN-TRANSPORT.md](./architecture/AIRR-2026-11-23-B5-TOKEN-TRANSPORT.md) | **AIRR：G1 B5a query-token 退役与 URL/日志最小化**：MS/BFF 默认拒绝 `?token=`、`SESSION_TOKEN_VIA_QUERY` 回滚开关（X-18）、method+pathname 日志与脱敏测试；B1.2a/B1.2b 明确顺延 |
| [architecture/AIRR-2026-11-23-B1.2-SESSION-REVOCATION.md](./architecture/AIRR-2026-11-23-B1.2-SESSION-REVOCATION.md) | **AIRR：G1 B1.2a Hub 会话绑定 access token 撤销**：`sessionId`+`sessionHash` 绑定、logout/refresh 轮换/改密/重置/停用后下一请求 401、旧 token 失败关闭（无兼容开关）；单元 + 隔离 relational Hub e2e 绿（18/18 + session 7/7）；MS WS 真栈待部署 |
| [architecture/AIRR-2026-11-23-B1.2b-WS-REVALIDATION.md](./architecture/AIRR-2026-11-23-B1.2b-WS-REVALIDATION.md) | **AIRR：G1 B1.2b MS WS 会话复验 + B1.2c 正缓存默认关闭**：Hub 内部 session-status 探针、`hubSessionId` 分组、周期复验（默认 30s；既有 socket X-20）、撤销关闭 4401、429/5xx 保活；BFF/MS `AUTH_TOKEN_CACHE_TTL_MS` 默认 0，负结果永不缓存；Hub 探针隔离 e2e 绿（18+7 用例）；MS WebSocket 真栈待部署 |
| [architecture/AIRR-2026-11-23-J1-CI-CONTRACT-RELEASE-GATES.md](./architecture/AIRR-2026-11-23-J1-CI-CONTRACT-RELEASE-GATES.md) | **AIRR：G1 J1.2/J1.3a/J1.5/J3.1g public CI 与发布门**：shared 契约冻结门、web 生产 build + BFF 测试、release manifest 实际文件字节校验、Playwright e2e 基线；明确未跑 CI/未发布、不构成 Gate 通过 |
| [architecture/AIRR-2026-11-23-C6-SESSION-PATH-HTTP-RPC.md](./architecture/AIRR-2026-11-23-C6-SESSION-PATH-HTTP-RPC.md) | **AIRR：G1 C6 配置脱敏与有状态 HTTP RPC 关闭**：`getConfiguration` 移除宿主 `cacheDir`、`HTTP_STATEFUL_RPC_MODE=deny/allow`（默认 deny，X-19 回滚窗口）、HTTP 有状态操作 403/400 且不查 Hub、`saveChanges/pushChanges` 写租约校验；单元证据与真栈待执行 |
| [architecture/AIRR-2026-11-27-WA-BASELINE-ACL-HARDENING.md](./architecture/AIRR-2026-11-27-WA-BASELINE-ACL-HARDENING.md) | **AIRR：WA baseline private ACL + dev `/azurite` 收敛（Owner approved 2026-11-27“立即修复”；已实施/隔离 canary）**：新容器无 public access、既有容器写入前 hardening（保留 signed identifiers、fail-closed）；backfill 默认 dry-run、`--apply` 可审计、只处理 `containertype=cloud-sqlite`、非 baseline skip、不删数据/不打印 key/SAS；dev nginx 非 tile `/azurite` 404 + Vite dev tile-only；真实 canary（private ACL、匿名 403/404、SAS/account key 200、4 MiB read-back、tile 不回归）。**storage fail→partial**；隔离 Hub+MS `downloadBriefcase`/`openBriefcase` 已打开私有 baseline（4 MiB）；生产 Azure 账号/release/live/编辑器 UI/逐用户 Hub ACL/tile 逐用户仍 unproven；不勾 Gate、无新例外 |
| [architecture/AIRR-2026-11-27-C5-EXTERNAL-LEASE.md](./architecture/AIRR-2026-11-27-C5-EXTERNAL-LEASE.md) | **AIRR：G1 C5 Postgres 外部写租约与 fencing（Proposed，未批准）**：跨 MS 实例的 `doc_write_leases` 条件写、单调 epoch、TTL/续约、写/推送 validate 屏障、多实例 fail-closed、审计/指标、故障注入、LS-01..07 测试计划（**全部 BLOCKED**）、`EXTERNAL_LEASE_MODE=off` 回滚；P0-04 gate：owner/ARB 批准 + C5 ADR（表/迁移/接口/后端）落盘前不写实现；C5 未实现，C7 reattach ≠ C5 |
| [architecture/ADR-G1-C5-EXTERNAL-LEASE.md](./architecture/ADR-G1-C5-EXTERNAL-LEASE.md) | **ADR-G1-C5（Proposed；无 owner/ARB 签字；C5 未实现）**：Postgres 外部写租约与 fencing 的实施前决策——lease DB 拓扑/schema/迁移/DR、`now()` 时间语义与测试注入、acquire/renew/validate/release+epoch、`off/shadow/enforce` 与 `MS_INSTANCE_COUNT` 守卫、briefcase/session/manifest epoch 绑定、写/push 屏障、超时/池/长操作/无 2PC、审计 sink（B7 v1 不覆盖）、LS-01..07/回滚/发布序列/非目标；**LS-01..07 BLOCKED，P0-04 gate open**；不勾 Gate、不宣称多实例/HA |
| [architecture/AIRR-2026-11-26-C7-SESSION-RECONNECT.md](./architecture/AIRR-2026-11-26-C7-SESSION-RECONNECT.md) | **AIRR：G1 C7 /ipc 会话重连（Owner approved 2026-11-26；默认 off；C7 未完成）**：`SESSION_RECONNECT_MODE=off/shadow/enforce`；enforce 仅在 token 可用（未过 24h）时 draining、同逻辑 session reattach（不自动 push/不复用旧连接/不跨主体）；**shadow 只观察**；HttpOnly/SameSite=Strict `Path=/ipc` 单次轮换 cookie。**Phase 2 证据**：C7-A 真实 Hub JWT/native briefcase **60/60**；C7-B 真实 Chromium/Vite **30/30 记录**（2 断言收紧、HTTP 分支未重跑）+ TLS **11 条记录**（1 log-backed）；T3b 真实 HTTPS app **22/22**（app 自身 wss/101/Secure/native editor/grace reattach）+ 最小 TLS **12/12 独立**；viewer 调用点 https→wss，itwinjs-core 未改。**Phase 3 证据**：P1-P3-T1 tracked release-edge 模板 app **29 recorded/1 fail**（27 independent + 1 informational + 1 duplicate；`/login` Cache-Control 观察；harness 已 patch 未重跑）、CR-04 **21/21**、CR-06 **16/16**、pending-txn **24/24**（不宣称持久性）、app tile **24×403**（0×200，渲染未证）、editor 连接/private baseline 已证。仍未证：tracked release compose、生产 PKI、>24h、tile 签名/渲染、逐用户 Hub ACL、双实例/C5；默认 off；不勾 Gate，不宣称 C7 完成/enforce/HTTPS 可部署 |
| [architecture/B4-B6-ROUTE-COVERAGE-2026-11-28.md](./architecture/B4-B6-ROUTE-COVERAGE-2026-11-28.md) | **B4/B6 路由级覆盖审计与决策包（审计，不是批准；Phase 5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23 更新）**：scoped **100** 公开 mutation handler/**100** path（Phase 4 快照 98/97）；`@RequireAction` 50、无 action 50（route gate 50/50、运行时 30/50）；B6 service-enabled 27（22 公开 + 5 internal；**22/22 注册可达**）；B6 live service+OBO **19/19 composed**（6 briefcase + 8 locks + 5 changeset handlers）；官方 67 = **49 精确 + 0 变体 + 18 未实现**（storage 17 + accept 1）；Hub SDK/本地扩展列表 48（与官方语义重叠，不可与 100 相加）；Phase 5 关闭 checkpoint 重复路由（G-X1）与 3 条官方 path/method（image/group/favorites；G-X4 路径/方法）；**Phase 6 隔离 live canary（P6）**覆盖 checkpoint/image/group/favorites 四族（image upload/aggregate DELETE 真实 Postgres/Azurite、group DELETE、favorites PUT、checkpoint auth probe；历史 200/1914）；**Phase 7（P7）关闭 G-X6**（group-add duplicate 500；53/53 live；历史 203/1944）；**Phase 8（P8）关闭 G-X7**（sibling direct-member re-add 500；43/43 live；历史 206/1980）；**Phase 9（P9/B4C1）完成 C1**（5 条代表 action routes；25/25 action + 42/42 legacy+write；**B4 4/50 2xx / 5/50 exercised**；version.write auth-only 404；`PATCH /imodels/{id}` 是 doc.write，不是 doc.manage；Phase 9 时 C2/C3/C4 未跑；tests 206/1980 为 Phase 9 时点）；**Phase 10（P10/B6C4）完成 C4 采样 36/36**（ServiceAuthGuard Bearer+header conflict fix；service-token 负例；B4/B6 counts unchanged；tests 206/1990 为 Phase 10 时点；C4 非全矩阵、C2/C3 未跑；generic access log query 残余）；**Phase 11（P11/IMG+FAV）完成 image/favorites 卫生修复**（per-image iTwin DELETE blob cleanup 23/23；favorites guard/23505 26/26；总 49/49；tests 207/2016 为 Phase 11 时点；systemic guard-before-pipe 已由 Phase 12 关闭；briefcaseId/resourceId 500 由 Phase 13 关闭；image prefix 大小写与 aggregate trailing slash 已由 Phase 14 关闭；group direct-viewer 残余仍在）；**Phase 12（P12/GUARD-UUID）完成 systemic guard-side UUID**（shared loose-UUID helper；legacy/action/service 样本；valid nonexistent iTwin 403 RBAC-before-404 decision；service iTwin/repository N/A live；Phase 12 时点 tests 209/2064；briefcaseId/resourceId 500 由 Phase 13 关闭）；**Phase 13（P13/BRIEFCASE-REPO）完成 briefcase/resource/facade malformed-ID 修复**（briefcase UUID-only 400、DELETE pool/UUID、numeric locks untouched、facade 8/8；57/57 live；Phase 13 时点 tests 214/2111；该 surface 无当前 residual 500；legacy auth only）；**Phase 14（P14/IMAGE-STORAGE）完成 image storage hardening**（`getiTwinImagesPrefix`/`getiTwinImagePath` lowercase canonical keyspace；aggregate DELETE per-row `storagePath` + prefix sweep before DB txn；trailing-slash 404；35/35 live；tests 214/2123 为 Phase 14 时点；image casing/trailing slash 关闭；窄 uppercase orphan caveat、group/23505 仍开放）；**Phase 15（P15/B6C3-BRIEFCASE）完成 B6 C3 briefcase owner-route 子集**（enforce 6/6 distinct routes、43/43 checks；shadow 23/23 仅记录残余；DB owner/actor fields；audit 仅 create/acquire，无 update/release/delete rows；OBO no-body create 201 owner 是未满足 401 预期；combined B6 live 9/19 composed；C3 locks/changeset/NV 未跑；tests 214/2123 no code changes）；**Phase 16（P16/B6C3-LOCK）完成 B6 C3 lock owner-route 子集**（先修复 `POST /locks` signed-service + other-user OBO ownership blocker；enforce 8/8 distinct routes、62/62 checks；shadow 24/24 observations 仅记录残余；DB 9 rows 全 owner userId=3；audit 仅 acquire ×8，无 lock actions；initial harness undefined lock-ID bug 已披露，final clean logs 0；combined B6 live 16/19 composed；C3 剩余 changeset file/complete/locks-release + NV/extended-data/groups 未跑；tests 215/2133）；**Phase 17（P17/B6C3-CHANGESET）完成 changeset owner-route/`/file` 修复**（security blocker owner assertion；`/file` immutable descriptor fix + 409 `ChangesetFileSizeMismatch`/`ChangesetFileDescriptorMissing`/`ChangesetAlreadySealed`；enforce 5 handlers、29/29；shadow 24/24 observations；DB 15 changesets/4 fileUploaded；audit 仅 acquire ×1 + changeset.create，无 file/complete/locks-release rows；combined B6 live 19/19 composed；C3 NV/extended-data/groups 仍 user-only/unrun；tests 217/2174）；**Phase 18（P18/B4C2）完成 B4 C2 deny-side/guard-allow**（50 条固定 action routes；viewer/outsider 403 `insufficient_permission` 50/50；admin/owner non-403 50/50 guard-allow；admin status 18×422/18×404/8×204/2×201/2×200/2×400；50 PASS/0 DEVIATION/0 FAIL/0 N/A；B4 full-success 4/50、exercised 5/50、B4U 30/50 不变；admin statuses 不是 business success；full C2 business allow/deny 未跑；tests 217/2174 no code changes）；但 **B6 19/19 composed、B4U 30/50**，image/group **语义缺口仍在**，briefcase shadow body-authoritative、lock audit gap、changeset file/complete/locks-release audit gap、23505 SQLSTATE-only 与 uppercase orphan narrow caveat 保留（私有 backlog 3（group + lock audit-event gap + changeset file/complete/locks-release audit gap））；C3 NV/extended-data/groups 仍 user-only/unrun；C2 仅 deny-side/guard-allow 完成，full business allow/deny 未跑；不是完整矩阵/MS/BFF/browser/release/生产 canary；默认仍 B4 legacy/manage_compat、B6 off，X-21/X-27/X-20 open；**PEP 例外当前 42**（公开旧口径 43 为误写）；owner 决策 D-1..D-12 与 C0–C10 canary 顺序；不宣称 B4/B6 完成/激活；**Phase 19（P19）**：NV DELETE 缺失/软删除/重复/并发 404/204 修复；B7 同事务 NV create/update/delete + changeset.complete 审计；19B action+write 25/26（checkpoint-worker 401 route-pin deviation，非 pass）+ legacy 24/24；19C delete/complete focused；checkpoint 无成功写；tests 219/2192；B4 7/50 2xx、8/50 exercised、B4U 30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；backlog 2；Gate 不变；**Phase 20（P20）**：ext/group DELETE/member/cascade 修复；20C action+write 119/119 + legacy 119/119、normalized diff 0；20D cascade/stale-child + 13-route regression 52/52；tests 221/2212；B4 19/50 2xx、20/50 exercised（去重；12 真实新增）、B4U 30/50；C3 13/13 user-only 子集 live-covered；B6 19/19 composed 不变；ext/group audit delta 0；cross-user 写 document-scoped（owner/ARB 问题）；lock/release AIRR Proposed；backlog 2；Gate 不变；**Phase 21（P21）**：briefcase keep-alive/DELETE 缺失/软删除 404 修复；file annotation 200→201；21B action+write 75/75 + legacy 75/75（9 routes = 6 briefcase.write + 3 changeset.push）；21C 51/51；tests 221/2218；B4 27/50 2xx、28/50 exercised（去重；真实新增 8；9-list 含 Phase9 PATCH briefcase）、B4U 30/50；B6 19/19 composed 不变；audit 18 rows/mode；briefcase update/keep-alive/release/delete 与 file 无 audit；lastUsedAt DELETE 推进 semantics caveat；cross-user legacy ownerScope contract note；backlog 2；full C2 未完成；Gate 不变；**Phase 22（P22）**：permission malformed 500→400；22C 108/108 action+write + 108/108 legacy、12/12 doc.manage；tests 222/2222；B4 39/50 2xx、40/50 exercised（去重）、B4U 30/50；remaining 10 doc.write；B6 19/19；audit 11 rows/mode；backlog 2；full C2 未完成；B4 对账见 [B4/C2 对账](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；**Phase 23（P23）**：lock/pool malformed-ID 修复；23C 10/10 doc.write 96/96 + 96/96；23D range-fix 40/40 + 40/40；tests 223/2235；B4 49/50 2xx、50/50 exercised（+10 new doc.write；B4U 30/50；只有 checkpoint auth-only）；B6 19/19；audit 16 rows/mode；backlog 2；**Phase 28（2026-11-30）当前 HEAD 单栈分组 full C2：admin/editor 2xx 50/50、viewer/outsider 403 50/50、missing/duplicates/deviations 0、断言 40/40、cleanup 11/11；#38 200 scheduled scoped；B4U 30/50、B4/B6/Gate 未宣称；见 [B4/C2 对账 §3.1](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)** |
| [architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md) | **B4/C2 计数对账（docs-only 更正；Phase 28 当前 HEAD full C2 已跑）**：Phase20 nestedCreate 与 Phase21 briefcase PATCH 重复计入 Phase9 baseline；真实累计 Phase20 19/20、Phase21 27/28、Phase22 39/40、Phase23 49/50；Phase 28（2026-11-30）单隔离栈分组 full C2：admin/editor 2xx 50/50、viewer/outsider 403 50/50、missing/duplicates/deviations 0、断言 40/40、cleanup 11/11；#38 `200 scheduled` scoped；B4U 仍 30/50；不宣称 B4/B6/Gate 完成 |
| [architecture/AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md](./architecture/AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md) | **AIRR（Proposed；未批准/未实现）**：release-edge tile `edge_exp`/`edge_sig` 签名——私有 MS tile storage wrapper 在 download-config 对 canonical iModel scope `/azurite/<account>/<iModelId>` 签名，nginx `secure_link_md5` 由 `$uri` 改为 account/iModel captures；TTL 300s（60–300）、30s refresh margin、same-secret coordinated rotation（supersedes `RELEASE-EDGE.md` §4.1 dual-write）、public secret regex gate、traversal/non-GET/case 测试；iModel-scoped bearer（非逐用户/非逐对象）；CCB-20261128-001 **Proposed**；当前 release tile 仍 24×403（0×200），无实现/无 release 宣称 |
| [architecture/G1-WAVE2-STATUS-2026-11-23.md](./architecture/G1-WAVE2-STATUS-2026-11-23.md) | **G1 第二波状态（非 Gate 通过）**：C6/B5a/B1.2/B2 shadow/D1-D2-D4 控制面/D4b worker/J1-J3 门禁的实际证据、未完成项与下一步；G0/G1 Gate 仍未签字/未勾选 |
| [Architecture.md](./Architecture.md) | 系统架构详细设计 |
| [ONSHAPE-LIVE-REPLICATION.md](./ONSHAPE-LIVE-REPLICATION.md) | Onshape 示例实时复刻通道的**规则与经验**：corpus 数据边界、可编辑副本/DXF、sketchMatrix 跨列还原、精确端点+CCW、region 调试、多体 targetBodyIds、边/面选择器、shell 符号、限流和 approx 边界（逐例进度只在私有仓） |
| [architecture/INTERFACE-FREEZE-MATRIX.md](./architecture/INTERFACE-FREEZE-MATRIX.md) | 接口冻结矩阵（公开契约层）：P0/P1 接口、owner、版本、变更流程、验收证据；后端/原生逐文件证据在私有仓 |
| [architecture/AIRR-TEMPLATE.md](./architecture/AIRR-TEMPLATE.md) | Architecture Impact & Reuse Review 模板（功能开工门禁） |
| [architecture/CANONICAL-SOURCES.md](./architecture/CANONICAL-SOURCES.md) | 规范来源表：能力 → 官方/参考来源 → 禁止项 |
| [architecture/VIEWER-IPC-LIFECYCLE.md](./architecture/VIEWER-IPC-LIFECYCLE.md) | Web 查看器 IPC 生命周期：页面级 host、路由不 shutdown IpcApp/IModelApp、MS 重启存活探针与刷新恢复、登出换 WS 身份、刷新/关闭/重入边界 |
| [architecture/EXCEPTIONS.md](./architecture/EXCEPTIONS.md) | 规则例外与债务登记（owner/失效日期/退出计划）；2026-12-07 DOCS-X31：X-30 定为 **recreate-only（DECIDED）**、X-31 **已关闭**（独立 `check-rpc-validator-freeze` gate）、新增 X-32（104 迁移直接服务非跨阶段 all-or-nothing，仅支持 CLI/staged）；X-07/X-29 状态不变 |
| [adr/0001-itwin-imodel-data-model.md](./adr/0001-itwin-imodel-data-model.md) | ADR：iTwin/iModel 数据模型与“文档—页签”信息架构（**已接受**；P0 前置完成；P1 spike **Go（qualified）**；**P2 实现并发布（2026-11-01，Release `backend-20261101-p28c`）**：RPC 1.18、B flag rollout/rollback、证据与残项处置；P3 旧数据迁移退役、P4 暂缓） |
| [adr/0002-retire-legacy-edit-channel-and-unify-selection.md](./adr/0002-retire-legacy-edit-channel-and-unify-selection.md) | ADR：退役旧编辑 RPC 通道（shared 1.1.0）、草图工具族唯一、`store.canvas.selection` 单一选择权威（X-01/X-02/X-03，2026-11-04） |
| [adr/0003-onshape-parity-scenario-contract.md](./adr/0003-onshape-parity-scenario-contract.md) | ADR（已接受 2026-11-04）：Onshape parity 场景/证据契约 v1（测试专用 schema、逐 body 期望、blocked-evidence/capability；不新增运行时 RPC） |
| [adr/0004-sketch-contract-onshape-parity.md](./adr/0004-sketch-contract-onshape-parity.md) | ADR（已接受 2026-11-04，分切片）：草图契约扩展（construction、DIAMETER/ANGLE/CONCENTRIC/PROJECTED/MIRROR/PIERCE、driven 尺寸、point-circle coincident；shared bump + 双端）；第一切片 point+circle 已落地 |
| [adr/0005-extrude-revolve-contract-onshape-parity.md](./adr/0005-extrude-revolve-contract-onshape-parity.md) | ADR（已接受 2026-11-04，Phase 1 已落地）：extrude endBound blind/throughAll、REMOVE/INTERSECT、方向/起始偏移；revolve remove；upTo*/draft/secondDirection/revolve new 待后续；face-extrude 转 ADR-0006 |
| [adr/0006-onshape-new-feature-types.md](./adr/0006-onshape-new-feature-types.md) | ADR（已接受，分切片落地）：hole A/A2/A3/A4/A5/A6、cPlane B1/B2a、booleanBodies、faceExtrude、shell、chamfer；**切片 D2（2026-11-11，shared 1.66/1.67）**：单线 imprint 面切分（material/void + keepPoint）+ 源证据 no-op remove（`noOpEvidence`）+ 回放 resolver；Intro Part 5 strict 绿 **204,838.300 vs 204,838.300**，Part 6 strict 绿 **188,451.236 vs 188,451.236**（8 步 status=0、冷重开一致）；draft/rib/变量待后续 |
| [adr/0007-feature-pattern.md](./adr/0007-feature-pattern.md) | ADR（已接受 2026-11-07，切片 1/2/3）：FEATURE pattern——源特征前后缓存差集按任意轴线段 linear/circular 阵列；shared 1.34、后端+真栈已落地；切片 2/3（test-only）FACE/FEATURE circular→featurePattern converter/translator + 多体 targetBodyId 锚定；FACE 合成真栈 14303.541 mm³；真实 FEATURE PS 2 body 数正确、体积 +1.39%/+4.50%——FEATURE mirror 的 body 级近似不成立、pattern 实例相交不足；**2026-11-11 FACE linear `directionOne`=revolve SWEPT_FACE 修正**（面法向=旋转轴，符号按源 revolve 轮廓跨度），Handle Parts pattern 去材闭合；UI 待接 |
| [adr/0008-shell-conversion-face-selector.md](./adr/0008-shell-conversion-face-selector.md) | ADR（已接受 2026-11-07，切片 1）：shell 场景转换 + revolve 端面选择器（前序圆角容差）；合成真栈绿；Gaiter 被 Fillet 内核阻塞 |
| [adr/0009-sketch-external-references.md](./adr/0009-sketch-external-references.md) | ADR（已接受；切片 1a 2026-11-07 实现，1b 2026-11-21 实现）：草图外部引用——草图→草图投影（shared 1.35）＋模型边 bodyEdge（S1）／PIERCE（S2）／平面面 bodyFace（S3）外部引用（shared 1.85.0，见 [2026-11-21 AIRR](./superpowers/specs/2026-11-21-sketch-external-references-airr.md)）；INTERSECTED/SILHOUETTED（S4）为 blocked-kernel/blocked-design；投影样式/面选择器 UI 仍 gated |
| [adr/0010-transform.md](./adr/0010-transform.md) | ADR（已接受 2026-11-07，切片 1/2/3 已实现）：Transform——平移/任意世界轴旋转/副本（shared 1.36）+ 均匀缩放/固定点（shared 1.38）+ 非均匀 scaleAxes（shared 1.45）；真栈旋转 -5,15、副本 2000 mm³、scale 8000/125 mm³、axes 4000@(20,10,2.5)→@固定点→32000 mm³；剪切/UI/converter 待后续 |
| [adr/0011-mirror-arbitrary-plane.md](./adr/0011-mirror-arbitrary-plane.md) | ADR（已接受 2026-11-07，切片 1/2/3）：Mirror 任意世界平面——`planeLine`（shared 1.37、反射 I−2nnᵀ、真栈对角/偏置 16 mm³）；faceRef 面镜像（shared 1.41、面平面解析、真栈 8000 mm³ 质心 (10,10,10)）；`featureMirror` 特征级镜像（shared 1.47、源差集反射、真栈孔镜像 15434.514 mm³；多源/featurePattern 源与 UI 待后续） |
| [adr/0012-split-part-world-plane.md](./adr/0012-split-part-world-plane.md) | ADR（已接受 2026-11-07，切片 1）：SplitPart 单侧世界平面切割——XY/YZ/XZ + offsetMm + keepSide（shared 1.39、大盒半空间 Intersect、后端 6/6）；双侧/面驱动/UI 待切片 2 |
| [adr/0013-cplane-line-angle.md](./adr/0013-cplane-line-angle.md) | ADR（已接受 2026-11-07，切片 1/2/3）：cPlane LINE_ANGLE——`line`+`angleDeg`（shared 1.40、参考法线投影后绕线 Rodrigues）；LINE_POINT——`line`+`point`（shared 1.43）；THREE_POINT——`threePoints`（shared 1.44、三点平面、防退化）；真栈三种平面各 4000 mm³ push+重开；UI/converter 待后续 |
| [adr/0014-move-face.md](./adr/0014-move-face.md) | ADR（已接受 2026-11-07，切片 1/2）：moveFace 面偏移——持久面引用 + 单一距离（shared 1.42、后端 6/6、真栈 6000/3200 mm³）+ 逐面距离 `distancesMm`（shared 1.46、后端 9/9、真栈 6600/3040 mm³）；deleteFace（内核 0 回包）/replaceFace（IPC 未暴露）仍 blocked-kernel；UI/converter 待后续 |
| [adr/0015-multi-target-feature-scope.md](./adr/0015-multi-target-feature-scope.md) | ADR（2026-11-07 提议；2026-11-10 **B6.3 首切片实现**）：多 body 作用域——shared 1.65 `targetBodyIds` + 逐边 `bodyKey`、后端逐体 BlendEdges/缓存/写回/冷重建、单特征行 + all-or-nothing；跨体 chamfer/shell/moveFace、多目标 delete/update/suppress、pattern/mirror 与 UI 仍为后续切片；**Handle Parts 2026-11-11 strict 绿**（三体 ≤0.043%、整链 +0.009%、冷重开；旧 +4.2% 为 pattern 方向映射）；**B6.2 2026-11-11**：throughAll REMOVE extrude/hole 多目标（shared 1.68），Links 几何 10,039.240/11,704.087 vs 10,039.241/11,704.085（约束仍 dropped） |
| [adr/0016-extrude-start-face-draft.md](./adr/0016-extrude-start-face-draft.md) | ADR（已接受，2026-11-10 用户批准实现；同日 A2/A3/A4 实测后修订 A2 边门与最终差归因）：CAP_FACE 起始面 + startOffset + 拔模的精确 faceExtrude 路径——扩展 `FaceExtrudeParams.startOffsetMm/draftAngleDeg/draftPullDirection`、以起始面边界为轮廓；A1（面轮廓/参数接线）/A2（逐边解析壳体 tool 12/12 line、最终 Unite **20/20 line**、pre-fillet **657,764.787185**）/A3（`capFaceProfile` → faceExtrude + 起始面唯一匹配）/A4（Fillet 1 rb=3 oracle **16/16 = Onshape 实际选择**（5 faces + 4 edges；底面 4 条 z=0 loop 尖边未选）+ 最终 **636,731.650 vs 636,731.499（+0.000024%）**、全 status=0、1 body、push+冷重开、approximateSteps=0）分离；S10 37/29、S9 中性面 z=40/10°、S11 startOffset=0；旧 −0.374% 归因审计 20 边回退多选底面 loop，不归因 Extrude 2；S1/S5 已解析；**A1/A2/A3/A4 已随 `backend-20261110`（shared 1.64.0）发布；2026-11-10 发布闭口：私有 `replicable-now` 18（Bumper 为第 18 例，条目 `strictPath=rb3-oracle-16/16`、`requiresBackend=backend-20261110`、`genericResolver=12-edge blocked`）、公开 strict spec 19；私有 converter/oracle/scenario 已固化，发布产物 Bumper strict 2 passed；generic resolver 12 边仍为独立 blocked-kernel** |
| [adr/0017-editor-flow-parity-defaults.md](./adr/0017-editor-flow-parity-defaults.md) | ADR（Proposed，2026-11-12）：编辑器全流程对齐——shared 单一渲染默认值、创建时写入 DisplayStyle/视图/类别外观、首帧背景前置、插入新页签、模型面草图平面、静默 autosave + iModel 文档级版本；缺失特征族按 G1/G2/G3 分波次、内核依赖先审计 |
| [adr/0018-sketch-direct-manipulation.md](./adr/0018-sketch-direct-manipulation.md) | ADR（Proposed，2026-11-12；S1a–S1f 已实现）：草图直接操纵——约束着色/控制点/实体选择/拖拽/删除/尺寸改值/面域填充/相机；复用既有草图写面，无契约变更 |
| [adr/0019-loft-multisection.md](./adr/0019-loft-multisection.md) | ADR（Proposed，2026-11-12；实现已落地未发布）：多截面放样——shared 1.69 `LoftParams.sketchIds` ≥2 有序数组 + BRepCore 原生 N-profile；真栈三截面 4000 mm³ |
| [adr/0022-sketch-symmetric-slot.md](./adr/0022-sketch-symmetric-slot.md) | ADR（Accepted，2026-11-19）：草图对称约束（shared 1.81 `symmetric`，复用 `SLVS_C_SYMMETRIC_LINE`）+ 槽工具（S2/S2b/S2c/S2e/S2i：单线/开放链/线+弧混合链/圆弧/整圆/凸凹闭合环/多独立线共享单 Ø；旧 blocked-design 见 §2.7/§2.8）；真栈对称与槽 e2e 已绿 |
| [adr/0023-sketch-slot-width.md](./adr/0023-sketch-slot-width.md) | ADR（Accepted，2026-11-20）：solver-neutral 槽宽约束 `slotWidth`（shared 1.83 `slotMode=concentric/ring`）——一个可见宽度同时驱动整圆槽两同心圆（隐藏径向点对+点距=w/2）与闭合直线环槽内外边界（2N 条 parallel+有符号垂距 ±w/2）；web 槽工具/尺寸标注与双击编辑；真栈整圆+闭合环改宽两侧同步/undo/redo/reload |
| [adr/0024-sketch-external-refs-model-topology.md](./adr/0024-sketch-external-refs-model-topology.md) | ADR（已接受，2026-11-21，随用户 AIRR 批准；条件性）：ADR-0009 增量——模型边/面外部引用；DTO-2 `externalRefs` 唯一持久列表（legacy 1a 兼容 + omission guard + 错误码）、读路径 B（异步预求值 + 可失效进程内快照 + 同步读）、`entityIds` 块分配、USE_END=bodyEdge start/end、S1/S2/S3 已落地并真栈验收，S4 条件性（INTERSECTED blocked-kernel / SILHOUETTED blocked-design）；shared 1.85.0 已实现；S0 探针见 [架构探针结论](./architecture/SKETCH-EXTERNAL-REFS-S0-PROBES.md) |
| [adr/0025-solver-fixed-reference-geometry.md](./adr/0025-solver-fixed-reference-geometry.md) | ADR（已接受，2026-11-21，随用户 AIRR 批准；条件性）：solver-neutral 固定参考几何——`fixedEntityIds` 进 `lockedGroup`（不计 DOF、不新增方程）、固定参考可被 coincident/distance/tangent 引用、全固定约束=检查、PIERCE 展开为隐藏固定交点+coincident；单一求解通道、libslvs 纯云 SaaS 不变；S0 探针失败→受限固定点 partial |
| [adr/0026-version-open-readonly-contract.md](./adr/0026-version-open-readonly-contract.md) | ADR（Proposed，2026-11-23）：只读版本打开 additive IPC 契约——`LubanIpcInterface` 1.1.0 `downloadVersionBriefcase`、`downloadBriefcase` 不变、changesetId/index/Named Version 目标、`briefcaseId:0` 无写租约/head 变更、版本键缓存隔离、目标解析复用 Hub 读取端点；标准 `openCheckpoint` 复用同一服务；真栈证据 blocked（X-25） |
| [adr/0021-acis-exposure-expansion.md](./adr/0021-acis-exposure-expansion.md) | ADR（Proposed，2026-11-19）：ACIS 暴露面扩展——仅 Modeler+Polyhedra；TaperFaces 等按“许可审计→ctest→PSBRep op→editor IPC→backend→真栈”协议产品化；ThickenSheet 维持 blocked-license、普通 DeleteFaces 维持 blocked-kernel；未批准前不接线 |
| [parity/KERNEL-BOUNDARIES.md](./parity/KERNEL-BOUNDARIES.md) | 几何内核边界与许可结论（公开脱敏）：已用/待暴露/blocked-license/blocked-kernel 操作表；原始证据留在私有仓 |
| [adr/0020-sketch-expressions-and-variables.md](./adr/0020-sketch-expressions-and-variables.md) | ADR（Accepted，2026-11-17）：草图尺寸表达式 + Part Studio 变量——shared 1.72 纯求值器/`SketchConstraintDto.expression`/`VariableDto.type?/description?`/`updateVariables`/`getVariables`、后端权威求值与量纲类型门；S2 尺寸表达式 UI（wholesale updateSketch、# 补全、显示表达式、angle 紧凑对话框）、S3 变量表 UI/内联创建；**S4a 拉伸深度表达式**（shared 1.73 `ExtrudeParams.distanceExpression?`，后端写/预览物化 + updateVariables `featureChanges`，web 聚焦表达式/失焦值、内联创建、类型门；真栈 1000/500/1000 mm³ + 原生 undo/redo）；**S4c 其他特征数值字段表达式**（shared 1.74：fillet 半径、shell 有符号厚度、hole 孔径/孔深(仅 blind)、extrude 第二方向(仅 blind)/起始偏移/薄壁/拔模角、revolve 角度(度→弧度)；后端 field-spec 泛化 + 物化后 schema 复验 + updateVariables 全键扫描；web 可复用 `ExpressionNumberField`，补全视口夹紧、°→angle 内联创建、无效红态/禁提；真栈 5 用例含变量改值重算与原生 undo/redo）；**S5 表达式错误结构化+本地化**（shared 1.75 `ExpressionFailure.detail?` 17 种 + 归因/引用链，message 逐字兼容；web zh/en 全表达式错误点本地化、en CJK 守卫；真栈含本地化未知变量断言）；**S6 线性阵列间距表达式**（shared 1.76 `PatternParams.spacingExpression`/`FeaturePatternParams.spacingExpression`，仅 linear、circular 拒收；web 两个阵列对话框复用 ExpressionNumberField；真栈 `#sp` 160 mm³ + 变量物化 + 原生 undo/redo）；**S7 倒角数值字段表达式**（shared 1.77 `ChamferParams.values1Expression/values2Expression`：标量、mode 1/2/3、values2 mode3 度→弧度、mode0/4/数组拒收；web 三模式复用 ExpressionNumberField；真栈距离-角度 `#sp`+`#ang` → π/4 + undo/redo）；**S8 孔沉头/锥口字段表达式**（shared 1.78 `counterboreDiameterExpression/counterboreDepthExpression`（仅沉头）、`countersinkDiameterExpression/countersinkAngleExpression`（仅锥口，角度度）；web HoleDialog 四字段复用 ExpressionNumberField + 英寸单位回退修复；真栈 `#w`+`#w*1.5`+`#h` → 2723.750 mm³ + 变量物化 + 原生 undo/redo）；**S9 阵列第二方向间距表达式**（shared 1.79 嵌套 `secondDirection.spacingExpression`（两层同名键按路径区分）；web 两个阵列对话框复用 ExpressionNumberField；真栈 2×2 `#w` → 320 mm³ + 变量物化 + undo/redo）；**S12 环形阵列角度表达式 + 命名对齐**（shared 1.80 `PatternParams.angleExpression`/`FeaturePatternParams.angleExpression`，仅 circular、kind `angleDeg` 度、angle 占位必需、linear 拒收；count 表达式不支持；web 两个阵列对话框角度行复用 ExpressionNumberField + deg 内联创建；用户可见命名统一「环形阵列」（显示伪类型 `patternCircular`）；真栈 `#ang`=90 → 80 mm³ + 变量 90→360 + undo/redo + push+冷重开）；私有 schema 01.00.01 additive |
| [superpowers/specs/2026-11-04-debt-cleanup-x01-x03-airr.md](./superpowers/specs/2026-11-04-debt-cleanup-x01-x03-airr.md) | AIRR：X-01/X-02/X-03 第一轮债务清理（复用矩阵/跨仓影响/测试/回滚） |
| [superpowers/specs/2026-11-12-editor-flow-parity-airr.md](./superpowers/specs/2026-11-12-editor-flow-parity-airr.md) | AIRR（2026-11-12）：Onshape 编辑器 7 条流程对齐（默认视图/材质、首帧背景、Part Studio 页签、草图创建/编辑、特征对话框、autosave/版本）；私有 live 证据包 editor-flow-parity-20261112；缺失特征族分波次 |
| [superpowers/specs/2026-11-12-onshape-mouse-interaction-airr.md](./superpowers/specs/2026-11-12-onshape-mouse-interaction-airr.md) | AIRR（已批准并实现，2026-11-12）：鼠标交互对齐——右键拖拽旋转 / Ctrl+右键平移（`OnshapeIdleTool` 复用 ViewManip）、右键拖拽不弹菜单、草图空白框选（左→右窗口 / 右→左交叉、点实体、Ctrl 叠加）、草图空白右键菜单；真栈 `e2e/mouse-interaction.spec.ts` 6 passed 相关；无契约/后端改动 |
| [superpowers/specs/2026-11-12-sketch-linear-pattern-airr.md](./superpowers/specs/2026-11-12-sketch-linear-pattern-airr.md) | AIRR（已实现首切片，2026-11-12）：草图线性/环形阵列 + 变换 canvas gizmo——方向/间距/计数或中心/计数手柄、移动/旋转/均匀缩放、蓝色预览、一次 updateSketch（独立副本/原实体变换；内部尺寸同步缩放）、草图 ✓ 先提交；真栈 `e2e/sketch-pattern.spec.ts` 6 用例（线性 3 圆 0/0.02/0.04 m、undo、成品；环形 count 4 绕原点 90°；变换 +20 mm → x=0.02；缩放 2× → R20 mm）；数值输入/自定义基点待后续 |
| [superpowers/specs/2026-11-13-part-rename-airr.md](./superpowers/specs/2026-11-13-part-rename-airr.md) | AIRR（已实现，2026-11-13）：特征/零件树内联重命名——v1.70 `renameFeature`/`renameBody` RPC（jsonProperties 元数据；`getFeatureTree[].name`/`getBodies[].name` 读面），写租约+EditTxn+可撤销；真栈 `e2e/part-rename.spec.ts` 3 passed（零件改名→undo→push 冷重开；特征改名持久）；无 schema 变更 |
| [superpowers/specs/2026-11-12-edit-ops-audit.md](./superpowers/specs/2026-11-12-edit-ops-audit.md) | 审计（2026-11-12，随实现更新）：草图/特征/零件逐对象增删改路径与已知缺口；含约束/Fillet/Extend/DXF/阵列/变换、特征重排/回滚 blocked 口径、零件重命名 v1.70 落地 |
| [superpowers/specs/2026-11-13-sketch-trim-spline-airr.md](./superpowers/specs/2026-11-13-sketch-trim-spline-airr.md) | AIRR（已实现，2026-11-13）：草图 Trim 支持三次贝塞尔样条——128 段折线交点检测 + de Casteljau 精确分裂；真栈 `sketch-trim.spec.ts` 样条用例 2 passed；periodic/非四次/投影诚实拒收；无契约变更 |
| [superpowers/specs/2026-11-13-sketch-use-projection-airr.md](./superpowers/specs/2026-11-13-sketch-use-projection-airr.md) | AIRR（已实现，2026-11-13）：草图「使用」草图→草图投影 UI——灰色候选覆盖层、点击生成 projected 根实体、后端读时重投影联动、根删除级联派生点；真栈 `sketch-use.spec.ts` 2 passed（R10→R20 联动、undo、Esc）；仅同 PS 更早草图（≤8 张），实体边/面未接；无契约变更 |
| [superpowers/specs/2026-11-13-part-transparency-airr.md](./superpowers/specs/2026-11-13-part-transparency-airr.md) | AIRR（已实现简化切片，2026-11-13）：零件「使之透明…」——单 body 会话透明度滑块 0–100/恢复不透明，复用 FeatureOverrideProvider（颜色+透明度合并）；完整 Onshape 工具面板（目标选择/零部件控制/展开/隔离）未做；无契约变更 |
| [superpowers/specs/2026-11-13-part-delete-airr.md](./superpowers/specs/2026-11-13-part-delete-airr.md) | AIRR（已实现首切片，2026-11-13）：零件删除——NEW-body 驱动的零件行「删除…」→ HITL → deleteFeature(源, targetBodyId)（复用 body 软消费/undo）；真栈 `part-delete.spec.ts` 2 passed（删除→零件/特征移除→undo 恢复）；任意 body 的 Delete Part 历史特征未做 |
| [superpowers/specs/2026-11-13-part-isolate-airr.md](./superpowers/specs/2026-11-13-part-isolate-airr.md) | AIRR（简化切片，2026-11-13）：零件「隔离…」——立即隐藏其它零件（会话 hiddenIds）+ 顶部横幅退出并恢复隔离前隐藏集；真栈 `part-isolate.spec.ts` 2 passed；Onshape 工具面板的目标选择/零部件控制/展开未做 |
| [superpowers/specs/2026-11-13-editor-state-refresh-airr.md](./superpowers/specs/2026-11-13-editor-state-refresh-airr.md) | AIRR（已实现，2026-11-13）：编辑器状态/渲染刷新——选草图面即进入编辑（外部平面变化自动 insertSketch）、草图编辑隐藏下游体 + 清空 BRep 拓扑叠加、consumed body 隐藏源改用未过滤 getBodies（删除特征后视口同步）、B 模式 scope 过渡 fail-closed（第二 PS 不泄漏）；真栈 `editor-state-refresh.spec.ts` 4 passed、web 1784/1784；无契约变更 |
| [superpowers/specs/2026-11-13-sketch-camera-fit-airr.md](./superpowers/specs/2026-11-13-sketch-camera-fit-airr.md) | AIRR（已实现，2026-11-13）：草图相机零副作用 + 「缩放到合适大小」Onshape 对齐——进入/退出草图不转正/不自动取景/不回放（删除 useSketchCamera），显式「正视草图平面」保留；统一可见内容取景（模型 ∪ 活动草图；空场景基准面兜底；永不 projectExtents、不改旋转），ViewCube/页签条/右键/草图对话框共用；真栈 `sketch-camera-fit.spec.ts` 3 passed、viewer 154；私有 live 证据 sketch-camera-fit-20261113 |
| [superpowers/specs/2026-11-13-sketch-midline-airr.md](./superpowers/specs/2026-11-13-sketch-midline-airr.md) | AIRR（已实现，2026-11-13）：草图「中点线」接通——首击中点/次击端点 → 对称线 + 中点 point + midpoint 约束（复用 SketchCreateTool 基类，后端已支持）；能力 gated→full；真栈 `sketch-midline.spec.ts` 2 passed；连续绘制已由 `sketch-continuous-drawing-airr` 接通 |
| [superpowers/specs/2026-11-13-sketch-concentric-airr.md](./superpowers/specs/2026-11-13-sketch-concentric-airr.md) | AIRR（已实现，2026-11-13）：草图「同心」约束接通——`Sketch.Constraint.Concentric` 两圆拾取（槽位框架复用），shared/SlvsSolver 已支持；能力 gated→full；真栈 `sketch-concentric.spec.ts` 2 passed（圆心重合落库）；arc/混合待解析器 |
| [superpowers/specs/2026-11-13-toolbar-live-parity-airr.md](./superpowers/specs/2026-11-13-toolbar-live-parity-airr.md) | AIRR（已实现 UI/交互层，2026-11-13）：工具栏逐按钮 live 全量对拍——删除自创「曲面/曲线」组，平面▾ 25 项/钣金▾ 11 项逐字对齐；草图主钮/飞菜单文案（三点圆弧/草图圆角/内接多边形/使用）、15 行约束 flyout、全部快捷键（含捕获阶段与模式映射）、Esc 关菜单不再退出草图；真栈 `toolbar-live-parity.spec.ts` 3 passed、web 1816；gated 功能族仍按能力引导诚实登记 |
| [superpowers/specs/2026-11-13-sketch-continuous-drawing-airr.md](./superpowers/specs/2026-11-13-sketch-continuous-drawing-airr.md) | AIRR（已实现，2026-11-13）：草图绘制工具连续模式——提交后保持激活（`continueAnchors` 钩子；直线连续链、双击结束链、Esc/右键退出），相切圆弧同步；退出草图停掉 `Sketch.*` 工具；**真栈发现并修复取点回归**：相机不再自动正视后 `ev.point` 不落在草图平面 → 新增唯一 `sketch-pick.pickSketchPlaneLocal`（热捕捉→光标射线∩平面→回退），绘制/点/约束/尺寸全部接入；真栈 `sketch-continuous-draw.spec.ts` 3 passed、8 个既有 sketch spec 回归、`tutorial2.spec.ts` 全链转绿 2 passed（3.4 min）、web 1823；无契约变更 |
| [superpowers/specs/2026-11-13-context-menu-states-airr.md](./superpowers/specs/2026-11-13-context-menu-states-airr.md) | AIRR（已实现，2026-11-13）：画布右键菜单状态差异对齐 Onshape（live `context-menus-20261113`）——特征空白态=全部显示/选择/创建选定内容/缩放到合适大小/等轴测；特征对话框打开前置 确认 <特征>/取消（`dialog-commands` 槽，8 个对话框登记，确认走原 FeatureOp 管道）；选中态前置清除选定内容；草图空白菜单（SketchEntityPicker 唯一权威）工具激活时首项 退出 <工具>；草图工具右键不再直接退出（菜单/Esc 承担）；新 gated 选择过滤/创建选定内容/选择其他；真栈 `context-menu-states.spec.ts` 4 passed、mouse/part-studio/point-tool 12 passed、tutorial2 2 passed、web 1835；无契约变更 |
| [superpowers/specs/2026-11-13-tree-direct-delete-airr.md](./superpowers/specs/2026-11-13-tree-direct-delete-airr.md) | AIRR（已实现，2026-11-13）：特征树删除草图/特征改为**直接删除**（Onshape live：无确认框）——`FeatureTree` 删除项直接调 `onDelete`（Sidebar 路由 deleteSketch/deleteFeature，标准 FeatureOp 事务、Ctrl+Z 可撤销）；移除树删除 HITL 对话框；零件行「删除…」HITL 与画布 body 删除 HITL 保留；真栈 `sketch-delete` 2 passed、`editor-state-refresh` 4 passed、`feature-pattern-tree-ops` 3 passed、web 1834；无契约变更 |
| [superpowers/specs/2026-11-13-sketch-dialog-plane-frame-airr.md](./superpowers/specs/2026-11-13-sketch-dialog-plane-frame-airr.md) | AIRR（已实现，2026-11-13）：草图创建对话框 Onshape 对齐（f4/f5 像素；**2026-11-15 按全量审计 live 重校准**）——标题 500 13px（健康 #333 / has-regen-error rgb(170,37,45)）、header 29px+1px #d7d7d7、平面字段两态（空态 26px rgb(222,241,251)/1px rgb(22,81,176)；选中 42px 白底/1px rgb(215,215,215)）、时钟外置、底栏=草图分析工具(禁用)+成品(编辑)+?；✓/✗ 全对话框统一 Onshape sprite（✓ 实心 #009400/禁用同底 opacity 0.2；✗ 透明底红 X；9 个对话框）；选中/活动草图平面渲染浅蓝**世界固定长方形**平面框（半宽 2× 基准面、半高 1.15×，同心；内容超出对称扩张；live 实测绘缩放不漂移，非内容包围盒、非正方形）+ 框左上角内侧**水平**「草图 N」（基准面/cPlane/模型面）；**二次复核修正**：对话框删除「正视草图平面」按钮（改 ViewCube 相机菜单命令）、平面字段去掉下拉（只读显示；cPlane 经特征树选中桥）、× 清除不再退出对话框（删 pending 草壳后保持打开）、字号统一 live（13/12/13.3333px）；✗/Esc 取消新建=deleteSketch 删除 pending 草壳（标准事务可撤销，失败不关框）；18 个草图飞菜单 id 补图标 + 16 个 live sprite 抽取；底栏「缩放到合适大小」按 live 移除后 13 个既有 spec 的 18 处选择器迁移到 ViewCube 相机菜单；真栈 `sketch-create-parity.spec.ts` 1 passed（布局/平面框边框+文字+正视后投影宽高比 1.5–2.0 排除正方形/取消删除/编辑成品/5+15 项图标）+ 受影响 spec 回归；web 139 files/1848 passed；无契约变更 |
| [superpowers/specs/2026-11-15-sketch-feature-ui-parity-audit-airr.md](./superpowers/specs/2026-11-15-sketch-feature-ui-parity-audit-airr.md) | AIRR（进行中，2026-11-15）：草图与特征**全量** UI/交互 Onshape 对标审计——SK-1..SK-9（草图对话框/工具栏/绘制/尺寸/修改/选择/约束/使用投影/相机）与 F-1..F-17（拉伸/旋转/圆角/倒角/孔/抽壳/放样/扫掠/镜像/阵列/布尔/基准面/变换/分割/移动面/通用 chrome/gated 族）全量清单；每对象 live 截图+DOM+computedStyles+交互采集 → 私有 diff 矩阵 → 分波修复（SK-A..F-F，每波单测+真栈+文档）；无证据不改 UI，gated 能力诚实禁用；**已落地**：SK-1 对话框 chrome 重校准（标题 13px、✓ #009400/禁用 opacity 0.2、平面字段 26px 空态；**2026-11-15 标题两态纠正：健康 #333 / has-regen-error #AA252D**）、F-A 首批、W1 假控件清零、W2 圆角/倒角、W3 孔/抽壳/移动面/分割、W4/W4b 拉伸/旋转、W5a–W5d 镜像/阵列/布尔/变换/基准面、W6 放样/扫掠、W7a/W7-1/W7b 草图实体菜单/尺寸弹框/内联编辑与约束选中、E1b 尺寸弹层链式、E3 圆角悬停徽标、E4 顶部提示 pill；每波单测+真栈+私有矩阵更新，E5 剩余/E6/E7 待探针 |
| [superpowers/specs/2026-11-04-onshape-example-replication-airr.md](./superpowers/specs/2026-11-04-onshape-example-replication-airr.md) | AIRR（已批准）：Onshape 示例复刻与 Part Studio 交互/UI 对齐；Batch 1 六示例、复用矩阵、跨仓/回滚；2026-11-06 补 13 个 iModel/冷 briefcase cache 重开回归（hub currentOrPrecedingCheckpoint + `$orderBy` 修复）/union 研究结论 |
| [superpowers/specs/2026-11-06-example-coverage-master-airr.md](./superpowers/specs/2026-11-06-example-coverage-master-airr.md) | AIRR（已批准，2026-11-06）：Onshape 示例全量覆盖总纲；一文档一 iModel/多 PS scope、静态 registry/运行态 state、selector/translator、四维状态、私有 corpus 索引与回滚门禁 |
| [superpowers/specs/2026-11-06-shell-ui-airr.md](./superpowers/specs/2026-11-06-shell-ui-airr.md) | AIRR（已实施，2026-11-06）：参数化抽壳 UI；复用 ShellParams/既有求值/选择权威，移除面+壁厚+方向+影子预览；官方帮助页证据；真栈 1084.000 mm³、编辑/undo/重开 |
| [superpowers/specs/2026-11-09-sketch-external-refs-async-airr.md](./superpowers/specs/2026-11-09-sketch-external-refs-async-airr.md) | AIRR（提议/未批准，2026-11-09）：草图外部实体引用切片 1b——同步草图读 vs 异步 `SolidModelingCommand`；选可失效同步快照缓存（sourceDigest/bodyRevision/changeEpoch、直接编辑失效、失败封闭、旧库回退、UI 证据缺口、闭合环测试矩阵）；未批准前不写产品代码 |
| [superpowers/specs/2026-11-10-extrude-startface-draft-airr.md](./superpowers/specs/2026-11-10-extrude-startface-draft-airr.md) | AIRR（已批准并实现，2026-11-10；同日 A2/A3/A4 实测后修订 A2 边门与最终差归因）：CAP_FACE 起始面 + startOffset + 拔模精确 faceExtrude——现状根因（草图轮廓/推断 40/整环偏置 Loft/curvePrimitive）、四选项与复用矩阵、`FaceExtrudeParams` 新字段/校验/失败封闭、**A1 baseline vs A2 精确门分离**（A2 = tool/final 20/20 line + pre-fillet 657,764.787185 + Fillet 1 16/16 实际选择；底面 4 条尖边未选）、S10 37/29、S9 中性面 z=40/10°、S11 startOffset=0、旧 −0.374% 归因审计 20 边回退多选底面 loop、body 归属/旧载荷、跨仓/回滚/测试矩阵；**A1/A2/A3/A4 已实现（shared 1.64.0；真栈 636,731.650 +0.000024%）** |
| [superpowers/specs/2026-11-10-examples-catalog-airr.md](./superpowers/specs/2026-11-10-examples-catalog-airr.md) | AIRR（已批准并实现，2026-11-10）：公开 `/examples` 全部示例目录——19 个 `replicable-now` 的脱敏 catalog、owner/搜索、按项目名+iModel 名解析打开入口（不写 UUID）、未定位/未登录回退；只读页面，无新 RPC/schema；真栈 19 卡 + Bumper 直达 canvas 绿（2026-11-10 追加 Part 4） |
| [superpowers/plans/2026-11-19-onshape-full-parity.md](./superpowers/plans/2026-11-19-onshape-full-parity.md) | **当前唯一主线（2026-11-19 批准）**：草图/约束/特征全量严格对齐 + 全语料示例验证。三份单一事实源（能力账本 / ACIS 探针矩阵 / 三态 registry）；波次 W0–W8；每项能力必须 UI+契约+后端+求解器/内核+持久化/撤销+真栈+示例七项全绿才可标 `full`；公共 `/examples` 只收 strict。基线：526 文档 / 1,505 PS 目录 / 1,685 API PS；20 草图工具 / 17 约束 / 20 FeatureType / 55 gated key |
| [parity/README.md](./parity/README.md) | Parity 程序公共索引：能力账本、内核边界、三态 registry 的生成/校验命令与公私边界 |
| [parity/STATUS-DEFINITIONS.md](./parity/STATUS-DEFINITIONS.md) | **状态判定单一权威**：`full/partial/gated/blocked-*/excluded`、`strict/approx/blocked`、几何容差、blocker 编码、升降级与 fail-closed 不变量 |
| [parity/public-catalog-downgrade-20261119.md](./parity/public-catalog-downgrade-20261119.md) | 旧 22 条公共 strict 按四维门重审结果：全部降级 approx、publicEligible=0；W6 由 strict 重新生成 catalog |
| [parity/feature-depth-matrix.md](./parity/feature-depth-matrix.md) | 20 个既有 FeatureType 的逐分支盘点（v0）：已证据分支、缺口、partial 状态与 W3/W4 推进顺序 |
| [superpowers/specs/2026-11-19-sketch-entity-constraint-expansion-airr.md](./superpowers/specs/2026-11-19-sketch-entity-constraint-expansion-airr.md) | AIRR（Proposed，2026-11-19）：草图实体/约束/求解器/外部引用扩展——复用矩阵、libslvs 能力边界、S1 对称约束/S2 槽工具/S3 组合补全/S4 外部引用切片；未批准前不编码 |
| [superpowers/specs/2026-11-21-sketch-external-references-airr.md](./superpowers/specs/2026-11-21-sketch-external-references-airr.md) | AIRR（已批准，2026-11-21 用户确认；S1–S3 已实现，S4 blocked，S5 收口）：草图外部引用——DTO-2 `externalRefs`、读路径 B（异步预求值＋进程内可失效快照＋同步读）、bodyEdge/PIERCE/bodyFace、14 个结构化错误码、驱动边/删除/抑制守卫；真栈 `sketch-projection-body` 2 passed、`sketch-pierce` 2 passed、`sketch-face-projection` 3 用例分窗 passed；能力账本 5 行（partial×3 + blocked×2） |
| [architecture/SKETCH-EXTERNAL-REFS-S0-PROBES.md](./architecture/SKETCH-EXTERNAL-REFS-S0-PROBES.md) | 架构探针结论（公开脱敏，2026-11-21）：Use 面/边、精确面×平面切片、精确轮廓 API、solver 固定参考几何；S1 proceed、S2 line/arc、S3 逐面精确、S4 blocked；原始探针与 live 证据留在私有仓 |
| [superpowers/specs/2026-11-20-slot-width-constraint-airr.md](./superpowers/specs/2026-11-20-slot-width-constraint-airr.md) | AIRR（Accepted 并实现，2026-11-20）：solver-neutral `slotWidth` 解锁整圆中线槽与闭合直线环槽——shared 1.83、私有后端 ring/concentric 方程与 `updateSketchConstraint` 白名单、web 草稿/工具/标注/编辑；真栈 `sketch-slot.spec.ts` 6 passed；能力账本 `ui.sketchSlot` 仍 partial |
| [superpowers/plans/2026-11-10-onshape-all-parts-master.md](./superpowers/plans/2026-11-10-onshape-all-parts-master.md) | ⛔ **已被 2026-11-19 全量计划取代**（历史全量总计划 2026-11-10）：526 文档 / 1685 API PS 全量分类与复刻；阶段成果与证据仍有效 |
| [superpowers/plans/2026-11-09-ps-blocker-driven.md](./superpowers/plans/2026-11-09-ps-blocker-driven.md) | **历史优先级计划**（2026-11-09）：按真实 PS blocker 排名转绿——imprint 精确语义 → selector → CONCENTRIC/converter → 多体 → 外部草图引用 → 数据/长尾；并行 BRepCore 审计 |
| [superpowers/plans/2026-11-11-live-onshape-ui-replication.md](./superpowers/plans/2026-11-11-live-onshape-ui-replication.md) | ⛔ **已被 2026-11-19 全量计划取代**：live 副本采集保留为证据手段；历史计划为公开文档创建副本 + UI 特征树/对话框/草图/体面属性采集 |
| [superpowers/plans/2026-11-09-ps-blocker-next.md](./superpowers/plans/2026-11-09-ps-blocker-next.md) | ⛔ **已被 2026-11-19 全量计划取代**（历史下一阶段实施计划，2026-11-09，已执行）：以 14 个严格绿为基线，bbox 位置证据 → regionRisk/同面积面集 → CENTERLINE/capFace 数据批次 → Bumper native probe → PROJECTED/多体 AIRR；阶段目标 ≥18。**2026-11-10 发布闭口口径**：目标 18 达成——私有 `replicable-now` **18**（Bumper 为第 18 例，带 `strictPath=rb3-oracle-16/16`、`requiresBackend=backend-20261110`、`genericResolver=12-edge blocked`；iOS First Part 已由 `EXAMPLE_RESET=1` 真栈 2 passed 验证 push+冷重开）；公开 strict spec **19**（含 A2 face-extrude、Bumper S10 严格轨与 iOS）。A1/A2 已随 `backend-20261110`（shared 1.64.0）发布，私有 converter/oracle/scenario 已固化；发布产物 Bumper strict 2 passed。Bumper 的 generic resolver 仍为 12 边 blocked-kernel，不得说成已修复。此前严格绿 16（Intro Part 3 + Alignment 精确化）；2026-11-09 审计的干净私有检出重索引为 **15**（当时私有索引生成器/converter/scenario 未提交，Part 3 strict 依赖私有 scenario）；Alignment 的 `Cut 2 more holes` 保留一条已审计人工面域覆盖，纯证据驱动计数 **15**（`Cut 2 holes` 面积证据精确） |
| [superpowers/plans/2026-11-06-example-coverage-continuous.md](./superpowers/plans/2026-11-06-example-coverage-continuous.md) | 历史连续执行台账（活文档）：P0.6 冷开持久化已关闭；T2 边选择器 / T3 抽壳 / T4 第二方向 / T5 mirror / cPlane / splitPart / transform / featurePattern 已完成；后续优先级以 2026-11-09 PS blocker 计划为准 |
| [superpowers/plans/2026-11-06-capability-coverage-examples.md](./superpowers/plans/2026-11-06-capability-coverage-examples.md) | 公开示例能力覆盖轨道（2026-11-06）：创建副本→UI 取证→近似重建；与严格数据保真口径分离 |
| [superpowers/specs/2026-11-05-imprint-face-extrude-airr.md](./superpowers/specs/2026-11-05-imprint-face-extrude-airr.md) | AIRR（草稿，未批准）：imprint-face / 面轮廓拉伸；切片 0 spike 证明整平面 faceRef 可行（Loop/ParityRegion），但 iOS imprint 子面需 face split；批准前不写实现代码 |
| [superpowers/specs/2026-11-05-sketch-feature-capability-backlog.md](./superpowers/specs/2026-11-05-sketch-feature-capability-backlog.md) | 草图/特征能力补齐 backlog：按 140 个 scenario 的缺失频次排序的切片计划（chamfer UI、约束 ref 形态、cPlane、pattern/mirror/hole、face split、imports/sheet metal、草图实体）；每片 AIRR/ADR + 真栈验收 |
| [superpowers/specs/2026-11-05-chamfer-ui-airr.md](./superpowers/specs/2026-11-05-chamfer-ui-airr.md) | AIRR（批准，2026-11-05 已实施）：chamfer UI 创建链 Slice 1；复用 fillet 边拾取/owner/target 与现有 ChamferParams，不改 shared/后端；Hand Brake/iOS 真栈验收、undo/redo、回滚 |
| [superpowers/specs/2026-11-05-chamfer-modes-airr.md](./superpowers/specs/2026-11-05-chamfer-modes-airr.md) | AIRR（批准，2026-11-05 已实施）：倒角 Slice 1b 双距离/距离-角度模式（mode=2/3）+编辑回显；Sample Assignment 以 1.524 mm/45° 精确建出，体积 0.00% |
| [superpowers/specs/2026-11-05-scenario-edge-selector-airr.md](./superpowers/specs/2026-11-05-scenario-edge-selector-airr.md) | AIRR（批准，2026-11-05 已实施）：converter CAP_EDGE 语义选择器 + 私有后端 ScenarioReplay 持久边解析；合成 fillet/chamfer StandaloneDb 场景 2/2，SWEPT_EDGE/full-round 仍待补 |
| [superpowers/specs/2026-11-05-cplane-airr.md](./superpowers/specs/2026-11-05-cplane-airr.md) | AIRR（批准，2026-11-05 已实施，shared 1.29.0）：cPlane 基准面（Top/Front/Right + 偏移 + 反转法线）+ 草图落在自定义平面；CPlaneDialog（按 live 可编辑副本证据）、SketchDialog 平面列表、树标签与编辑回显；被引用时改参/删除诚实拒收；Intro to CAD 真栈 2 passed、体积 85157.341 mm³；B1b 视口渲染 / B2 改参传播待后续 |
| [superpowers/specs/2026-11-05-ui-polish-airr.md](./superpowers/specs/2026-11-05-ui-polish-airr.md) | AIRR（批准，2026-11-05 已实施）：工具栏下拉 180px/父行+快捷键、ViewCube 二轮逐像素复核 + 三轮交互对齐（面边 58px/屏幕直立标签/三色轴/隐藏面轮廓带/角点蓝点/罗盘弧 hover/180ms 相机动画/无拖拽/trigger tooltip）、左侧「图形首选项」对话框、右侧「外观」面板（零件/草图 tab + 逐 body 颜色覆盖）；live 证据 `ui-polish-20261105` + `viewcube-exact-20261105` + `viewcube-interactions-20261105`；官方 iTwin ViewCube **默认**（`?viewcube=onshape` 回退自研；相机/渲染菜单抽成唯一 `ViewCubeCameraMenu` 挂官方 cube；lazy、事件桥、宿主命中/箭头/1.5×/target 修复）；图形首选项默认 AO 20%/线宽 2px；web 1382/1382 |
| [superpowers/specs/2026-11-04-onshape-batch1-gap-matrix.md](./superpowers/specs/2026-11-04-onshape-batch1-gap-matrix.md) | Batch 1 能力/数据缺口矩阵（construction/DIAMETER/endBound 等契约缺口；ADR-0004/0005 批次） |
| [ROADMAP.md](./ROADMAP.md) | 路线图索引（现行指向 [团队执行方案](./architecture/TEAM-EXECUTION-PLAN-2026-11-25.md)，旧全程序路线图为历史口径） |
| [SKETCH-CONSTRAINT-WORKFLOW.md](./SKETCH-CONSTRAINT-WORKFLOW.md) | 草图约束工作流程（设计稿） |
| [CONSTRAINT-SOLVER-COMPARISON.md](./CONSTRAINT-SOLVER-COMPARISON.md) | 约束求解器对比分析（历史选型输入） |
| [baseline-reliability-design.md](./baseline-reliability-design.md) | Baseline 可靠性设计 |
| [IMODEL_AUTO_RECOVERY_DESIGN.md](./IMODEL_AUTO_RECOVERY_DESIGN.md) | iModel 初始化失败自动修复设计 |
| [UI-ONSHAPE-PARITY-2026-11-02.md](./UI-ONSHAPE-PARITY-2026-11-02.md) | Onshape UI 全量对齐（40px 顶栏/36px 工具栏/40px 面板轨/200px 树/30px 页签、Onshape SVG 图标、ViewCube/显示设置、无可见状态栏；草图**单对话框**（创建+编辑，无实体/约束清单面板）+ 视口平面拾取 + 单尺寸钮与标注位置弹框 + 拉伸/旋转视口面域 chip + 特征树双击二次编辑（updateParams）；2026-11-05：编辑偏移/自定义平面草图显示「自定义平面」且 ✓ 可完成；extrude 终止条件 给定深度/完全贯穿；含 Tutorial2 四短竖棱圆角、特征实时预览与「Tutorial 2 - Build a Part」新建项目展示；2026-11-03 渲染回退 iTwin 默认材质/灯光、无模式统一选择；2026-11-05 官方 iTwin ViewCube 设为默认 + 相机/渲染菜单复用，`?viewcube=onshape` 回退自研；2026-11-06 全 UI live 复核：文档中心/新建/登录/文档详情、220px 扁平皮肤特征对话框、Hole/Plane/Sketch/Pattern/Mirror/Boolean 字段顺序，新增公开产品介绍页 `/showcase` 与 4K/1080p 素材） |
| [BREP-RENDERING-2026-11-03.md](./BREP-RENDERING-2026-11-03.md) | 完整 BRep 元素渲染与拾取（不修改 iTwin 渲染器/shader）：iTwin 默认灯光/材质 + 白底 + 全部拓扑边叠加层（WorldDecoration + 深度偏移）、BRep 顶点显示、统一 Onshape 无模式点/边/面拾取（面 `getClosestPoint` 兜底、背棱深度剔除、undo/redo 恢复选择）；含原生面定位卡死与 3-scope 相机竞态已知边界 |

| [architecture/NATIVE-LINUX-CI-RELEASE-AUDIT-2026-12-07.md](./architecture/NATIVE-LINUX-CI-RELEASE-AUDIT-2026-12-07.md) | **Native Linux/CI/发布就绪审计（只读、公开安全；2026-12-07）**：现行团队原生构建仅 Windows x64（CMake/MSVC/Windows 依赖/Windows ACIS 库布局）；Linux 移植与 ACIS Linux 授权为阻断项；源码级接口冻结/静态 ABI 门/发布策略在当前私有工作树通过，但静态门未进 CI、发布策略配置门与工具未 canonical；无 SBOM/签名/attestation/Release Owner（G-R9）；X-07 残余按 native 边界/公共守卫/真栈分类；不改变 Gate/Stage/X-07，无 release，无私有路径/二进制/native 证据 |

### 技术参考
| 文档 | 说明 |
|------|------|
| [示例目录 `/examples`](../luban-cad/apps/web/src/modules/examples/ExamplesPage.tsx) | **全部 19 个 `replicable-now` 示例的统一公开入口**（2026-11-10）：真实封面、owner/document/PS/目标体积、strict 状态、owner 过滤与搜索；登录且唯一解析到 iModel 时直达 Part Studio，未定位/无权限回退文档中心；真栈 19 卡 + Bumper 打开 canvas 绿（2026-11-10 追加 Intro Part 4） |
| [示例 iModel 复刻画廊](../luban-cad/apps/web/demo-artifacts/examples/index.html) | 历史本地画廊（未随 web 镜像部署）：已完成 Onshape 示例的真实 iModel 分步演示（2026-11-05：Tutorial 2、Tutorial 2 iOS、Basic Drawing、Postman、WARNING LABEL + 3 个同几何文档、Mate Connectors、Intro to CAD（cPlane UI）、Hand Brake、Sample Assignment；2026-11-06 新增 `Exercise: Element Organization` 文档级 iModel，O-Ring + Bushing 两个 Part Studio 页签；共 12 个 legacy iModel + 1 个多 PS iModel，含 runner/manifest；Sample Assignment 当前 known-red；2026-11-10 起统一入口以 `/examples` 为准） |
| [research/onshape-help-analysis/README.md](./research/onshape-help-analysis/README.md) | **Onshape Help 全量文档分析（2026-11-22）**：527 主题 / 861,649 词 / 24 章节 / 349 工具页；14 份逐领域报告、完整目录树与工具清单、与能力账本/2026-11-19 计划的差距与范围裁决；公开脱敏，原始正文不入库 |
| [research/lubancad-architecture-assessment/README.md](./research/lubancad-architecture-assessment/README.md) | **LubanCAD 全栈架构评估（2026-11-22）**：关联仓/运行时地图 + 逐能力 A/B/C/D 就绪矩阵 + Part Studio/协同/渲染/装配/工程图/导入导出/内核深挖 + 16 项架构裁决与路线；结论=Part Studio 级可支撑（草图/约束/特征/UI/交互渲染/单用户编辑 B），全量 Onshape 需新子系统（实时协同/分支 D、装配/工程图/PDM C、STEP D；异步多 briefcase B、checkpoint/权限为最高杠杆）；**整体可演进性见 `08-ARCHITECTURE-EXTENSIBILITY.md`；工业级目标架构见 `09-INDUSTRIAL-TARGET-ARCHITECTURE.md`；架构冻结/开发计划见 `10-ARCHITECTURE-HARDENING-PLAN.md`** |
| [research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md](./research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md) | **工业级专业云 CAD 目标架构**：I0–I9 生产门槛、控制面/会话面/作业面/数据面/PDM 面、身份/ACL/租户、不可变账本/checkpoint/版本、Feature Manifest/图执行器、Workspace/选择、几何/渲染、装配/工程图/导入导出、灾备/发布/合规、架构不变量 |
| [research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md](./research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md) | **架构冻结与开发计划**：G0–G5 Gate、16 项决策 + 16 个 Spike、12 个工作流约 100 个工作包、阶段/里程碑、量化验收标准、依赖与返工风险、架构适应度函数、全功能前的“架构正确”判据 |
| [iTwin.js-Tools-Complete-Reference.md](./iTwin.js-Tools-Complete-Reference.md) | iTwin.js 工具完整参考 |
| [ITWINJS_CORE_MODIFICATIONS.md](./ITWINJS_CORE_MODIFICATIONS.md) | iTwin.js Core 修改记录；§0.9（2026-12-07）X-07 public BRep write/restore 最小切片（`EditTxn` insert/update + Element/GeometryPart serialize/deserialize convert 边界前置握手；非 BRep 不受影响；76 passing、组合 270 passing；仍余 handler mutation/TOCTOU、binary stream、tag 降级、native build wiring 3 hunks 未提交、static-gate drift；X-07 仍 open） |
| [web-realstack-probes.md](./web-realstack-probes.md) | 前端真实栈探针标准动作（发布前必跑） |

### 部署与运维
| 文档 | 说明 |
|------|------|
| [Deployment-Guide.md](./Deployment-Guide.md) | 部署指南（外部体验者一键起栈：公开镜像 + 匿名产物下载，无需 GitHub 账号/docker login） |
| [PORTS.md](./PORTS.md) | 宿主端口登记（单一事实源） |
| [operations/BACKUP-RESTORE.md](./operations/BACKUP-RESTORE.md) | **E1/E2 备份恢复基线**：Postgres `pg_dump` + Azurite 卷快照、SHA-256 manifest、恢复顺序/HITL 闸、RPO/RTO 目标与演练清单；明确非 HA/PITR、Azurite 仅开发 |
| [operations/INTEGRITY-SCAN.md](./operations/INTEGRITY-SCAN.md) | **E8 只读完整性扫描（Skeleton v1）**：DB 只读事务 + 对象存储 LIST/GET，报告 changeset head/chain root、缺失 blob/行、大小/SHA-256 不符、缺失 baseline/checkpoint、孤儿 blob、悬挂行；JSON+Markdown；exit 0/1/2/3；不修复、不迁移 |
| [operations/DR-DRILL.md](./operations/DR-DRILL.md) | **隔离 DR 演练（Phase A harness，开发基线）**：隔离 project/checkout、S0–S6 场景（S5/S6 为生产定义，不由 harness 执行）、HITL、RPO/RTO 记录、清理与证据模板；2026-11-24 非破坏性 roundtrip 已跑，未执行破坏性/生产演练 |
| [operations/PITR-OBJECT-STORE-DRILL.md](./operations/PITR-OBJECT-STORE-DRILL.md) | **本地 PITR + 对象版本化演练（v2，2026-12-05）**：隔离 PostgreSQL WAL/base backup/PITR；S3Mock 快速路径与单节点 MinIO 真实 S3 路径（versioning、object-lock retention、lifecycle 回读、delete marker/版本删除、跨存储 SHA/version 对账）；合成 Hub/MS 风格 schema；**仍是本地单节点演练，不是生产 DR，不改变 G1 #12 PARTIAL / Gate** |
| [operations/PRODUCTION-DR-DRILL.md](./operations/PRODUCTION-DR-DRILL.md) | **生产级 DR 演练定义（v1，2026-11-25，未执行）**：provider-neutral PostgreSQL PITR（base backup + WAL replay）与对象存储版本化恢复的输入/预检/证据字段/RPO/RTO/HITL/清理/回滚；仅占位符，无 provider/端点/凭据/结果；RPO≤5m/RTO≤1h 未达成 |
| [operations/COLD-OPEN-BENCHMARK.md](./operations/COLD-OPEN-BENCHMARK.md) | **200/1000 cold-open benchmark harness**：隔离 Hub/native driver、200/1000 fixture、fresh-process 采样、p50/p95、正确性/head 不变；200 baseline 已跑 3 冷样本，checkpoint arm 因 flag OFF blocked，1000 未跑；目标值待 Gate 0 决定 |
| [UPSTREAM_SYNC.md](./UPSTREAM_SYNC.md) | 上游同步指南 |
| [WEBHOOK_CONFIG.md](./WEBHOOK_CONFIG.md) | Webhook 密钥配置说明 |

### 发布与迁移
| 文档 | 说明 |
|------|------|
| [operations/RELEASE-MANIFEST.md](./operations/RELEASE-MANIFEST.md) | **release manifest + hygiene 门（J3.1/J3.1g/J3.3）**：产物 digest/源 commit/契约版本/SBOM 指纹的生成与校验；`verify-files` 重算 nativeProvenance/artifacts/evidence 实际文件字节；release evidence 要求文件型 sbom + signature/attestation + provenance（只证明本地文件存在/哈希，不验签）；release hygiene 检查镜像 pin、构建脚本、源码/产物契约、manifest/provenance/evidence 与默认密钥，release 模式忽略本地 waiver；`latest` 不可部署；不替代 `release-gate.ps1`/签名 |
| [architecture/RELEASE-MANIFEST-TEMPLATE.md](./architecture/RELEASE-MANIFEST-TEMPLATE.md) | **release manifest 模板（不是发布证据）**：必填字段与 evidence 类别（sbom/signature/attestation/provenance）、JSON 骨架、构建/verify/verify-files/render/hygiene/release-gate 命令；占位值不可通过发布门，禁止改名/伪造证据；当前缺口见 P1-STATUS §3 |
| [architecture/RELEASE-DECISION-PACKET-2026-11-27.md](./architecture/RELEASE-DECISION-PACKET-2026-11-27.md) | **Release Gate G-R1..R9 决策包（Decision packet，不是批准/发布证据）**：每项 owner 角色/依赖/前置决策/失败判据/退出证据/凭据环境/RC-blocking/公共仓能做什么与不能做什么/建议决策；证据组装顺序 G-R9→G-R2→…→G-R8 与“任何重建回到 G-R2”；RC dry-run 9 项最小证据全部“未执行—需 release 环境”；只读当前状态（hygiene release exit 1、contract freeze exit 0、render --check exit 2）；**RC 仍不可执行，release 仍 blocked；G0 NO-GO、G1 0/15** |
| [operations/RELEASE-EDGE.md](./operations/RELEASE-EDGE.md) | **release edge TLS/安全头/存储门禁**：独立 nginx TLS 配置、HSTS/CSP/request-id、仅 edge 发布 80/443、signed tile `secure_link`、非 tile `/azurite` 404、WA baseline/debug 残余；真实证书/域名/secret、tile 签名方与 WAF/限流仍需发布 owner 完成；不证明发布通过 |
| [operations/LINUX-MS-CONTAINER.md](./operations/LINUX-MS-CONTAINER.md) | **实验性 Linux MS 容器（N8；未授权/不发布）**：本地镜像 + compose `--profile container` + `deploy/k8s` 脚手架 + 私有仓 CI/provenance/SBOM-签名脚手架；默认宿主 MS 不变；镜像链接 GPLv3 libslvs，N7 stop-ship；K8s 未部署、solver 内存配额/远程 CI/registry/签名密钥仍 OPEN |
| [RELEASE-web-20261110b.md](./RELEASE-web-20261110b.md) | **最新 web-only 发布（2026-11-10b）**：公开 `/examples` 18 示例目录 + 页面级 IPC host + MS 重启 8s 存活探针 + 登出整页导航；web 镜像 digest `6ac74b99…`，后端/hub/WA/bff 与 `backend-20261110` 完全一致 |
| [RELEASE-backend-20261129b.md](./RELEASE-backend-20261129b.md) | **当前本地体验预览（取代 20261129）**：shared 1.85.0；W7.1 native（`fp_sentry` 源侧守卫 + SEH 码级 fail-closed + C++ 异常原样回传 + 诊断移除）；四镜像 digest 与 20261129 相同，仅 MS 产物 `iTwinBRepCore.dll` 更新；artifact-mode `sketch-extrude` 2 passed 且 `/health` 200、MS 日志 0 SEH/0 错误停机；`verify-stack` 13/13；**非工业发布**，缺 SBOM/签名/manifest |
| [RELEASE-backend-20261129.md](./RELEASE-backend-20261129.md) | 历史本地体验预览（shared 1.85.0；W7 新 native 会话关闭死锁修复；**已由 `backend-20261129b` 取代**；非工业发布） |
| [RELEASE-backend-20261125b.md](./RELEASE-backend-20261125b.md) | 本地体验预览（shared 1.85.0；web B-model 开 + confirm-email；MS 冻结 v5.15.5 native；干净栈新用户全链通过；**非工业发布**，缺 SBOM/签名/manifest） |
| [RELEASE-backend-20261110.md](./RELEASE-backend-20261110.md) | 后端发布说明（**shared 1.64.0 / MS 精确 faceExtrude A1/A2/A3/A4 + S3**；Bumper strict 16/16、+0.000024%；公开 strict 19 / 私有索引 18；A1/A2 backend 随发布可复现） |
| [RELEASE-backend-20261109.md](./RELEASE-backend-20261109.md) | 历史发布说明（草图/特征能力检查点：4 个公开镜像 + MS **1.63.0** 产物；匿名冷拉/17 项全栈验收） |
| [RELEASE-backend-20261106.md](./RELEASE-backend-20261106.md) | 历史发布说明（外部本地部署：4 个公开镜像 + MS 1.32 产物；匿名冷拉/17 项全栈验收） |
| [RELEASE-backend-20261101-p28c.md](./RELEASE-backend-20261101-p28c.md) | 历史发布说明（B 数据模型 P2 / 命名迁移 / legacy schema 退役） |
| [RELEASE-CHECKLIST.md](./RELEASE-CHECKLIST.md) | 发布检查清单（契约冻结门 / 产物 hash / native provenance / manifest 文件字节 / 限流姿态 / 镜像标签 / 公开可见性 / e2e 基线 / verify-stack） |
| [RELEASE-backend-20261028c.md](./RELEASE-backend-20261028c.md) | 历史发布说明（MS #45 redo 栈修复） |
| [MIGRATION-2026-10-29.md](./MIGRATION-2026-10-29.md) | 2026-10-29 项目总目录整理迁移记录 |
| [HISTORY.md](./HISTORY.md) | 已删除文档历史索引 |

### 子目录
| 目录 | 说明 |
|------|------|
| [adr/](./adr/) | 架构决策记录（ADR） |
| [parity/](./parity/) | Parity 状态定义、能力账本、内核边界与示例目录生成规则 |
| [superpowers/specs/](./superpowers/specs/) | 保留的设计记录（架构裁决/AIRR/能力实现证据；被 ADR/AIRR 引用的历史设计保留，状态以文件头为准） |
| [superpowers/plans/](./superpowers/plans/) | 保留的执行计划（当前 parity 计划 + 被 ADR/AIRR 引用的历史证据；无入链的过期纯执行计划已清理，见 HISTORY.md） |
| [tool-integrations/](./tool-integrations/) | 工具集成方案与状态 |
| [research/](./research/) | 研究分析（当前：Onshape Help 全量文档分析 527 主题；LubanCAD 全栈架构评估） |
| [api-specs/](./api-specs/) | 官方 iTwin Platform REST 规格（契约对照基准） |

---

## 状态注记（2026-11-25；2026-11-29 更新）

- **P1 Phase 23 lock/pool malformed-ID/23C/23D（2026-11-29，docs-only 收口）**：
  malformed `lockId` GET/PATCH/release/DELETE 经 ParseUUIDPipe **400**；
  non-numeric/out-of-range briefcase pool 由 CreateLockDto numeric-string、
  GET/release-all ParseIntPipe、service positive-int4 range check 收敛：
  malformed path **400**、body shape **422**、out-of-range
  3,000,000,000/2,147,483,648/0 **400**、valid int4 max **404**、无 integer SQL
  errors；legacy POST `/locks/batch` 与 `/locks/:id/release` annotation
  **200→201**（无 runtime change）。23B 停在 malformed pool 500；23C（range
  fix 前）action+write **96/96**、legacy **96/96**、all **10/10**
  remaining doc.write；23D（range fix 后）action+write **40/40**、legacy
  **40/40**、out-of-range 400/no mutation、valid pools work、9-route
  regression quick checks。Audit 每 mode **16 行**（briefcase.create 14、
  changeset.create 2），链有效；cross-user lock **403**、iModel PATCH
  cross-user **200 document-scoped**；POST body pool `-1`/`"not-a-number"`
  为 **422**（coded-4xx deviations，不是 500）。**Tests 223/2235；B4
  49/50 2xx、50/50 exercised（+10 new doc.write；B4U 30/50；只有 checkpoint
  PUT auth-only）；B6 19/19 composed 不变；full C2 未完成；backlog 2；
  Gate 不变。** 不是 B4/B6/Gate 完成或生产激活；未 push/tag/publish；
  计数见 [B4/C2 对账](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；
  详见 [P1-STATUS §39](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 22 permission malformed-ID/22C（2026-11-29，docs-only 收口）**：
  malformed permission-template id GET/PATCH/DELETE
  `/imodels/:id/permissions/templates/:permissionId` 与 malformed
  user-permission id PATCH `/imodels/:id/permissions/users/:permissionId`
  经 ParseUUIDPipe **400**，不再 500；valid missing **404**。22B 在第二个
  500 停止；22C 修复后完成：action+write **108/108**、legacy+write
  **108/108**、normalized differences 0；all **12/12** remaining
  doc.manage；clone/fork 201；flag-off history copy 501；changeset DELETE
  leaf 204/parent child 409/missing 404/malformed 400；permission invalid
  body 422；cross-user editor2 document-scoped 2xx；0 HTTP 500/SQL；隔离
  栈清理、live hashes 未变。Audit 每 mode **11 行**（briefcase.create 4、
  changeset.create 6、changeset.complete 1），链有效；无 broad audit；
  briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是
  WORM。**Tests 222/2222；B4 39/50 2xx、40/50 exercised（去重后；
  Phase20 19/20、Phase21 27/28、Phase22 +12 doc.manage）、B4U 30/50；
  remaining 10 doc.write；B6 19/19 composed 不变；backlog 2；Gate 不变。**
  计数更正见 [B4/C2 对账](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；
  不是 B4/B6/Gate 完成或生产激活；未 push/tag/publish；详见
  [P1-STATUS §38](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 21 briefcase keep-alive/DELETE/21B/21C（2026-11-29，docs-only
  收口）**：missing/soft-deleted briefcase keep-alive 与 DELETE 由静默 204
  改为 coded **404 `BriefcaseNotFound`**；`updateLastUsed`/`remove`
  active-only，affected=0 → 404；DELETE 先 missing 检查再 cascade；
  repeat/concurrent DELETE 204+404；numeric pool miss coded 404；
  `POST /changesets/:id/file` 的 Hub-local OpenAPI annotation **200→201**
  （实际 wire 已 201，无 runtime 变化）。21B（最终 keep-alive predicate 前）：
  action+write **75/75**、legacy+write **75/75**；9 routes = 6
  briefcase.write + 3 changeset.push（file/complete POST/complete PATCH）；
  admin/editor 2xx all、viewer/outsider 403 all；missing/malformed/invalid
  coded 4xx、deny/4xx 零 DB/audit mutation；file presign **201**（现行文档）、
  complete POST 201、PATCH 200、repeat PATCH 200；每个 changeset 恰好一个
  `changeset.complete` fact；cross-user action+write 均 403；legacy
  briefcase update/keep-alive/delete 200/204/204（document-scoped
  `ownerScope`）、release/file/complete 403（contract note）。21C **51/51**：
  soft-deleted keep-alive editor1/admin/editor2/repeat 404，`lastUsedAt` 在
  keep-alive 尝试间不变；numeric pool 999999 DELETE 404、valid 204、repeat
  404；active keep-alive 204 推进 `lastUsedAt`；concurrent DELETE 204+404；
  9-route regression 9/9；无 500。Audit 每 mode 18 行（briefcase.create
  8、acquire 2、changeset.create 4、changeset.complete 4），链有效；
  briefcase update/keep-alive/release/delete 与 file 无 audit；B7 不是
  WORM。**Tests 221/2218；B4 27/50 2xx、28/50 exercised（去重；真实新增
  8；9-list 含 Phase9 briefcase PATCH）、B4U 30/50；B6 19/19 composed
  不变；full C2 未完成；backlog 2；Gate 不变。** 不是 B4/B6/Gate 完成或
  生产激活；未 push/tag/publish；计数更正见
  [B4/C2 对账](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)；
  详见 [P1-STATUS §37](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 20 extended-data/groups 缺陷/cascade/20C/20D/20E（2026-11-29，docs-only
  收口）**：flat/nested group DELETE、extended-data DELETE 缺失/已删除返回
  coded 404（`ChangesetGroupNotFound` / `ChangesetExtendedDataNotFound`），
  parent changeset `ChangesetNotFound`；group member add 先验 changeset 避免
  FK 500，remove absent member idempotent 204、duplicate 409；malformed NV
  `versionId` 400；group-member `changesetId` 40-hex 可用；changeset DELETE
  同事务清理 ext/legacy group/v2 membership 并重算 v2 count；child delete
  接受 soft-deleted parent，adds 要求 active parent。20C 最终 route source：
  action+write **119/119**、legacy+write **119/119**、normalized differences
  0；16 routes = NV 3 reference + ext 6 + groups 7；admin/editor business 2xx
  all、viewer/outsider 403 all；missing/malformed/invalid/duplicate 4xx 或
  预期 idempotent 204、零 DB/audit mutation；duplicate member 409；无 500；
  DB delta 32 allow changed、denied/4xx unchanged；focused 34/34。20D：
  changeset DELETE 204；C soft-deleted、C2 active；C ext/legacy/v2 子行消失；
  group changesetCount 2→1；collection GET 无 C；audit unchanged/chain valid；
  stale ext 204→404、v2 member 204→idempotent 204、nested group 204→404；
  13-route regression 52/52；无 500。20E 最终源码：顺序 DELETE 204→404、
  并发 204+404（`ChangesetNotFound`）、parent 只软删除一次、无 orphan/
  partial child、audit 6 行不变、无 500。**Tests 221/2212；B4 19/50 2xx、20/50
  exercised（去重；12 真实新增 doc.write；13-list 含 Phase9 nestedCreate）、
  B4U 30/50；C3 13/13 user-only 子集 live-covered（20C 16 条含 NV 3
  reference；ext 6 + groups 7 = 13 doc.write）；B6 19/19 composed 不变；
  ext/groups 仍 user-only、
  no service/OBO；checkpoint 无成功写；ext/group audit delta 0；cross-user
  ext/group 写 document-scoped（无 per-user ownership contract，owner/ARB
  问题）；concurrent group-member FK/count race 未关闭；lock/release audit
  仍 open，AIRR Proposed；backlog 2；Gate 不变。** 不是 B4/B6/Gate 完成或
  生产激活；未 push/tag/publish；详见
  [P1-STATUS §36](./architecture/P1-STATUS-2026-11-25.md)、
  [B4/C2 对账](./architecture/B4-C2-ACCOUNTING-RECONCILIATION-2026-11-29.md)
  与 [B7 lock AIRR](./architecture/AIRR-2026-11-29-B7-LOCK-RELEASE-AUDIT.md)
  （Proposed）。
- **P1 Phase 19 NV DELETE/B7 audit/19B/19C（2026-11-29，docs-only 收口）**：
  `DELETE /imodels/{id}/namedversions/{versionId}` 对缺失/已软删除版本返回
  **404 `NamedVersionNotFound`**（不再静默 204）；顺序 DELETE **204→404**、
  并发 **204+404**、无 500、各一个软删除行/一个 delete 审计事实。B7 同事务
  `write_audit_events` 覆盖 `named_version.create/update/delete` +
  `changeset.complete`（POST/PATCH complete、generic PATCH seal）；PATCH/
  DELETE NV 与 generic PATCH changeset 显式 opt-in `WriteAttributionGuard`，
  默认仍 off/legacy；归因开启时缺审计基础设施对 NV/changeset
  create+complete/briefcase create+acquire fail-closed。19B（最终 SQL
  predicate 修复前）：action+write **25/26**（checkpoint-worker 401
  route-pin deviation，不是 pass）、legacy+write **24/24**；NV admin/editor
  201/200/204、viewer/outsider 403；checkpoint admin/editor 409
  handler-reached、missing 404；**无成功 checkpoint write**；audit 24 行
  （nv.create 13、update 4、delete 4、changeset.complete 1、changeset.create
  1、briefcase.acquire 1），seq/prevHash 有效；missing DELETE 零审计；
  runtime numeric `actorSessionId` vs DB varchar canonicalization residual。
  19C（最终 `deletedAt IS NULL`）：顺序 DELETE 204→404、并发 204+404、无
  500、各一个审计事实；missing UUID 404 零审计；generic PATCH fileUploaded
  首/重复 200 且恰好一个 changeset.complete 事实；10 audit rows，seq/links
  有效；HTTP 500/invalid-UUID SQL/QueryFailed/22P02/append-only 0；隔离
  栈清理、live hashes 未变。**Tests 219/2192；B4 7/50 2xx、8/50 exercised
  （composed；3 NV added；checkpoint auth-only；worker 401 不计入）、B4U
  30/50；B6 19/19 composed 不变；NV/extended-data/groups 仍 user-only；
  full C2 business allow/deny 未跑；backlog 2（group + lock/locks-release
  audit gap；`/file` initiate 为 read/presign 不计入）；Gate 不变。** 不是
  B4/B6/Gate 完成或生产激活；未 push/tag/publish；详见
  [P1-STATUS §35](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 18 B4 C2 deny-side/guard-allow matrix（2026-11-29，docs-only
  收口）**：isolated action+write canary（`AUTHZ_ACTION_METADATA=action`、
  `AUTHZ_WRITE_SEMANTICS=write`、`AUTHZ_ENFORCE=off`、attribution shadow、
  真实 JWT/ACL）；50 条固定 `@RequireAction` 路由机械提取自 PEP route-
  metadata test。Viewer JWT **403 Forbidden / insufficient_permission
  50/50**；outsider JWT 同 **50/50**；admin/owner JWT **non-403 50/50**
  （guard-allow only）。Admin status：18×422、18×404（ChangesetNotFound
  6、generic 6、BriefcaseNotFound 2、LockNotFound 2、NamedVersionNotFound
  2）、8×204、2×201、2×200、2×400；12 admin 2xx 是 guard outcomes，不是
  business success。分类 **50 PASS / 0 DEVIATION / 0 FAIL / 0 N/A**；
  100 expected action-deny log lines、0 resolver errors；invalid-UUID
  SQL/QueryFailed/22P02/append-only 0；token/secret logs 0；隔离栈清理、
  live hashes 未变。**Scope：C2 deny-side/guard-allow only**；不是完整
  C2 business allow/deny、B4 activation/completion 或 B4/B6/Gate 完成；
  C1 5-route allow 与 P15/P16/P17 owner-route allow evidence 独立；admin
  statuses 不是 business success；action+write only with `AUTHZ_ENFORCE=
  off`；no service-token/OBO。**B4 full-success 4/50、exercised 5/50、
  B4U 30/50 不变；C2 deny-side 50/50 + admin guard-allow 50/50；B6 19/19
  composed 不变；tests 217/2174（no code changes）；PEP 42/EXCEPTIONS 27；
  Gate 不变；backlog 3。** 不是 Gate/release/生产 canary；详见
  [P1-STATUS §34](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 17 changeset owner-route 与 `/file` 修复（2026-11-28，docs-only
  收口）**：先修复 security blocker：changeset create/file/complete/
  locks-release 缺少 owner assertion，service+OBO other user 可操作另一用户
  changeset（`POST /file` 201 on editor1's changeset）；fix effective
  requester（OBO else JWT；service alone 永不是 user）+ ownership via
  briefcase owner；create 在 transaction/chain/audit 前检查；file/complete
  POST/PATCH/locks-release/generic PATCH state=fileUploaded 同一 assert；
  other-user/service-only/missing identity 403；missing briefcase 404；
  duplicate 409；second root/missing/non-head parent 422 不变。**`/file`
  functional fix：** 不再更新 immutable filePath/fileName/fileSize/state
  （append-only 500 移除）；owner different legacy fileName 201 existing
  path；fileSize mismatch 409 `ChangesetFileSizeMismatch`；missing filePath
  409 `ChangesetFileDescriptorMissing`；sealed 409 `ChangesetAlreadySealed`
  （registry 注册，production nested error.code 已测）。enforce **29/29**：
  create owner 201/other-service-only 403 no rows/audit；file owner 201/
  other/service-only/cross 403 no URL/DB；complete POST owner 201、PATCH
  alias 200、other/service-only/cross 403；locks-release owner 200
  `releasedCount=1`、other/service-only/cross 403 且 locks 仍 active。
  DB 15 changesets（4 fileUploaded），locks released by editor1；audit 仅
  `briefcase.acquire` ×1 + `changeset.create`（14 user_jwt + 1
  user_via_service），无 file/complete/locks-release rows；shadow **24/24
  observations**（service-only create/file/complete/locks-release 403；
  owner OBO file/complete/create/release 403 in shadow；owner JWT
  succeeds；residual，不是 passes；不宣称 shadow 修复）。**combined B6
  live service+OBO 19/19 composed**（6 briefcase + 8 locks + 5 changeset
  handlers），非单次 run、非 B6 完成；C3 NV/extended-data/groups 仍
  user-only/unrun。**B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；
  tests 217/2174；token/secret/invalid-UUID/22P02/QueryFailed/append-only
  0；隔离栈清理、live hashes 未变。** PEP 42/EXCEPTIONS 27；Gate 不变；
  backlog 3（group + lock audit-event gap + changeset file/complete/
  locks-release audit gap）；不是 Gate/release/生产 canary；详见
  [P1-STATUS §33](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 16 B6 C3 lock owner-route matrix（2026-11-28，docs-only
  收口）**：先修复真实 security blocker：`POST /locks` 曾接受 valid signed
  service token + another user's OBO 并在他人 briefcase 创建 lock（201）；
  修复为 effective requester（OBO/JWT）+ existing P0-B2 owner check；
  other-user/missing identity → 403、no row；numeric pool IDs 保留；shadow
  service-only/other-user create 现 fail closed 403（此前 201）。enforce
  **62/62** checks 覆盖全部 8 lock routes：PATCH /locks 200；POST /locks
  201 owner、other OBO 403 no row、service-only 403、cross-OBO 403、viewer
  403、missing service 401、missing briefcase 404、numeric pool 201；batch
  201；release-chunk 200；PATCH /locks/:lockId 200；release 201；release-all
  204；DELETE 204；其余 negatives 403/401。DB 9 lock rows 全 owner
  userId=3（editor1），无 other-user row。**Audit gap：**
  `write_audit_events` 仅 `briefcase.acquire` ×8，无 lock audit actions。
  **Shadow 24/24 observations** 全 service-only/other-user/cross fail
  closed 403，仅 residual observations，不是 owner-route passes；initial
  harness undefined lock-ID bug 的 500/invalid-UUID SQL 已披露，final
  clean logs 0；不宣称 shadow 修复。**Phase 16 时点 combined B6 live service+OBO 16/19
  composed**（6 briefcase + 8 locks + 2 changeset），非单次 run、非完整
  C3/B6；C3 剩余 changeset file/complete/locks-release + NV/extended-data/
  groups 未跑。**B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；tests
  215/2133；token/secret logs 0；隔离栈清理、live hashes 未变。** PEP 42/
  EXCEPTIONS 27；Gate 不变；backlog 2（group + lock audit-event gap）；
  不是 Gate/release/生产 canary；详见
  [P1-STATUS §32](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 15 B6 C3 briefcase owner-route matrix（2026-11-28，docs-only
  收口）**：隔离 fresh stack、migrations 59/59、`E2E_AUTO_INIT` test
  initializer、真实 service token + OBO；同一 DB 先 enforce 后 shadow 重启。
  enforce 下 6/6 distinct briefcase owner routes、**43/43** checks：create
  OBO+body userId=editor → 201 owner editor1；body other → 403；service-only
  → 403 `attribution_required`；cross-OBO → 403 `imodel_mismatch`；viewer
  → 403 `insufficient_scope`；OBO without service token → 401；acquire OBO
  201 owner、other/cross/service-only 403/401；PATCH owner 200、other OBO
  403 `Not your briefcase`、service-only 403、malformed 400、missing 404；
  keep-alive owner 204 + lastUsedAt advanced、other/service-only 403；
  release owner 200 inactive、second 409、other/cross/service-only 403/401；
  DELETE UUID 204、numeric pool 204、other/service-only 403。DB
  owner=editor1、actorType=`user_via_service`、actorUserId=3、
  actorServiceName=`service:modeling-server`；releases inactive；deletes
  soft-deleted 且带 actor fields。**Deviation：** OBO create 无 body userId
  预期 401、实际 201 owner=editor1（未满足预期，不计 401 pass）。**Audit
  gap：** `write_audit_events` 只有 create（4）/acquire（4），无
  update/release/delete rows。**Shadow 23/23** 仅记录 known residual
  （body-authoritative create、acquire/release service-only/OBO/cross 401、
  PATCH/keep-alive/DELETE 无 owner check 200/204/204）；不宣称 shadow
  修复。**Phase 15 时点 combined B6 live service+OBO 9/19 composed**（6 briefcase + lock
  1 + changeset 2），非单次 run、非 B6 完成；C3 locks/changeset/NV 未跑。
  Phase 17 后 current B6 19/19 composed，见上。
  **B4 4/50 2xx、5/50 exercised、B4U 30/50 不变；tests 214/2123（no code
  changes）；invalid-UUID SQL/QueryFailed/22P02 0；token/secret logs 0；
  隔离栈清理、live hashes 未变。** 仅 legacy auth mode；PEP 42/EXCEPTIONS
  27；Gate 不变；backlog 1（group）；不是 Gate/release/生产 canary；
  详见 [P1-STATUS §31](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 14 image storage hardening（2026-11-28，docs-only 收口）**：
  `StorageService.getiTwinImagesPrefix`/`getiTwinImagePath` 将 iTwin UUID
  小写化，upload 与 prefix sweep 共享 canonical keyspace。aggregate DELETE
  在 canonical prefix sweep 外删除每行存储的 `storagePath`（managed prefix
  + 单一安全对象名），均在 DB 事务前；null/blank 跳过、missing blob
  absent、unsafe/foreign fail-closed、非 404 storage failure DB intact、
  `storagePath` 不暴露 DTO。trailing-slash `/itwins/:id/image/`
  handler-level 404 before state/storage/DB；normal `/image` 204。隔离 live
  **35/35**：mixed-case upload→200/canonical lowercase path/lower prefix 1/
  upper 0；GET 200；aggregate DELETE lowercase 204 且 typed/scalar/lower/
  upper 0；repeat 404；historical mixed-case row→204/row+mixed+lower 0；
  trailing slash 404 row+blob retained、normal 204/0/0；NULL/blank 204；
  missing blob 204；traversal 500 fail-closed retained then recovered；
  Azurite stop 500 DB intact/restart 204/0/0；final rows 0/itwins blobs 0/
  uppercase orphans 0；invalid UUID SQL/QueryFailed/22P02 0；token/secret
  logs 0；隔离栈清理、live hashes 未变；仅 legacy auth mode。**B4 4/50 2xx、
  5/50 exercised、B4U 30/50、Phase 14 时点 B6 7/19 不变；targeted 1 suite/
  26 tests；tests 214/2123。** Phase 17 后 current B6 19/19 composed，见上。
  residual：窄 caveat（无 `itwin_images` 行的
  uppercase orphan blobs 可能绕过 lowercase sweep；row-referenced
  historical blobs 已处理）、group soft-delete/direct-member default
  viewer、23505 SQLSTATE-only；私有 backlog 1（group）；C2/C3、完整 image
  matrix、MS/BFF/browser/release 未跑；不是 Gate/release/生产 canary。
  计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变；storage partial、release
  blocked；详见 [P1-STATUS §30](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 13 briefcase/resource/facade malformed-ID（2026-11-28，docs-only
  收口）**：briefcase UUID-only GET/PATCH/keep-alive/release/sync
  malformed→400 before service/DB；`DELETE /:briefcaseId` 保留 all-digit
  pool-number 与 UUID，malformed→400；numeric locks briefcaseId 语义不动；
  checkpoint 已用 ParseUUIDPipe。repository resourceId 与 iTwin facade
  resourceId 400；8 条 facade repositoryId 400；关闭该区域最后已知
  malformed-ID 500 surface。隔离 live **57/57**：fixed-route malformed
  400；valid/nonexistent 200/404/204；numeric pool DELETE 204；release
  state mutation；facade 8/8 400；briefcase/resource regression smoke；
  **该 surface 无当前 residual 500**；fixed-route UUID SQL/invalid-UUID/
  QueryFailed/22P02 0；token/secret logs 0；隔离栈清理、live hashes 未变；
  仅 legacy auth mode。**B4 4/50 2xx、5/50 exercised、B4U 30/50、B6
  7/19 不变；Phase 13 时点 tests 214/2111。** residual（Phase 14 后更新）：
  image prefix/trailing slash 已由 Phase 14 关闭；group default-viewer、
  23505 SQLSTATE-only、uppercase orphan narrow caveat；私有 backlog 1
  （group）；C2/C3、完整 matrix、MS/BFF/browser/release 未跑；不是
  Gate/release/生产 canary。计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变；
  storage partial、release blocked；Phase 14 当前 tests 214/2123，见上；
  详见 [P1-STATUS §29](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 12 systemic guard-side UUID（2026-11-28，docs-only 收口）**：
  shared loose-UUID helper；ResourceAccessGuard 在 authorization DB 前校验
  itwin/iModel/repository path params（missing 404；present malformed 400）；
  SystemAgentOrResourceGuard branch 3 同样；ActionAccessGuard action+dual
  action mode 校验 iModel→400（无 observation/resolver）；signed service
  branch 1 在 scope/pin 后校验（wrong scope/pin precedence 401/403；
  malformed 400），branch 2/legacy 不变；favorites UuidParamGuard 重构为
  shared helper。隔离 live：legacy malformed iModel 400/nonexistent 404/
  existing 200、viewer 200/outsider 403；malformed iTwin 400/valid
  nonexistent 403（RBAC-before-404 decision）、editor/viewer 200/200/
  outsider 403；malformed repository 400/nonexistent 404；action malformed
  PATCH `/imodels/not-a-uuid` 400 无 resolver/observation 7/7；signed
  service malformed changesets/briefcases 400、valid 200、wrong scope 403、
  wrong pin/invalid token 401；guard-covered 0 UUID SQL/22P02/QueryFailed；
  token/secret logs 0。**service iTwin/repository N/A live（unit/synthetic
  only）；B4 4/50 2xx、5/50 exercised、B4U 30/50、B6 7/19 不变；Phase 12
  时点 tests 209/2064；Phase 13 时点 214/2111；Phase 14 当前 214/2123。** residual：changesetId
  malformed→404 handled；briefcaseId/resourceId/facade repositoryId 500
  已由 Phase 13 关闭；image prefix/trailing slash 已由 Phase 14 关闭；
  valid nonexistent iTwin 403 decision、group default-viewer、23505
  SQLSTATE-only、uppercase orphan narrow caveat；私有 backlog 1（group）；
  C2/C3、完整 matrix、MS/BFF/browser/release 未跑；不是
  Gate/release/生产 canary。计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变；
  storage partial、release blocked；详见
  [P1-STATUS §28](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 11 image/favorites live hygiene（2026-11-28，docs-only 收口）**：
  per-image iTwin DELETE 现删除 managed blob（path-iTwin 绑定后仅删 row 的
  storagePath；`itwins/{id}/images/` 下单一安全对象名；missing/blank path
  或 missing blob 删 row；非 404 storage failure 留 row；foreign/traversal
  fail-closed；cross-iTwin/missing 404 不触 storage）；favorites 5 条 write
  的 `ResourceAccessGuard` 前加 route-scoped `UuidParamGuard`（loose UUID
  8-4-4-4-12），malformed/missing 400 `id must be a UUID` before auth/DB；
  `addToFavorites` 并发 23505→幂等 204（仅该路径；23503/其他错误传播）。
  隔离 live **49/49**（image 23 + favorites 26）：2 uploads→删 row+blob/
  第二条 0/0、missing blob 204、cross-iTwin 404、Azurite stop 500 row
  retained/restart 204、traversal fail-closed 500 row retained、aggregate
  DELETE 204；5 条 malformed 400/0 mutation、valid/repeat/parallel 204 一行、
  deprecated aliases 204、outsider 403。**B4 4/50 2xx、5/50 exercised、
  B4U 30/50、B6 7/19 不变；Phase 11 时点 tests 207/2016；targeted 9/165。
  Phase 12 时点 209/2064；Phase 13 时点 214/2111；Phase 14 当前 214/2123，见上。** residual：系统性 guard-before-pipe
  UUID 已由 Phase 12 关闭；briefcaseId/resourceId 500 已由 Phase 13 关闭；
  image prefix 大小写与 aggregate trailing slash 已由 Phase 14 关闭；
  group soft-delete/direct-member default-viewer、23505 SQLSTATE-only、
  uppercase orphan narrow caveat；C2/C3、完整 image/favorites 矩阵、
  MS/BFF/browser/release 未跑；不是 Gate/release/
  生产 canary。计数/PEP 42/EXCEPTIONS 27 不变；Gate 不变；storage partial、
  release blocked；详见 [P1-STATUS §27](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 10 B6 C4 service-token canary（2026-11-28，docs-only 收口）**：
  先复现并修复 `ServiceAuthGuard` 在 `allowBearerServiceToken:true` 路由
  同时接受 `X-Service-Token` + Bearer 的歧义；验证前 401
  `conflicting_service_credentials`，不进入 handler/principal、不写
  token/query guard 日志；单凭证/非 opt-in 不变。隔离 fresh Postgres/
  Redis/Azurite/Maildev、59/59、真实 JWT/ACL/service clients、TTL=300
  （valid 300–900；TTL=1 invalid，未使用）；C4 **36/36** service-token
  负例/边界通过（scope/service、shared-key fallback、user-only route、
  disable/re-enable、rotate、双凭证/malformed/empty Bearer、query sentinel、
  expiry）；clients final both enabled；checkpoint job side effect 0；
  token/secret log hits 0。**B4 4/50 2xx、5/50 exercised、B4U 30/50、B6
  7/19 不变；C4 负例不增加 7/19；Phase 10 时点 tests 206/1990（Phase 11
  时点 2016；Phase 12 时点 209/2064；Phase 13 时点 214/2111；Phase 14 当前 214/2123，见上）。** residual：generic pino access log 仍输出
  originalUrl/query（pre-existing；测试无 token 泄露）；C4 仅采样；C2/C3
  未跑；owner-route/KMS 分别属 C3/C9 未完成；错误 alg 仍无 live 证据；
  无 MS/BFF/
  browser/release；不是完整 C4/C2/C3 矩阵或生产 canary。计数/PEP 42/
  EXCEPTIONS 27 不变；Gate 不变；storage partial、release blocked；详见
  [P1-STATUS §26](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 9 B4 C1 canary（2026-11-28，docs-only 收口）**：隔离 fresh
  Postgres/Redis/Azurite/Maildev、ordered migrations 59/59、Hub Phase 8
  merged、`E2E_AUTO_INIT=true` test initializer only、checkpoint generation
  off；真实 JWT/ACL/share/service tokens。C1 5 条代表 action routes：
  changeset create 201、briefcase PATCH 200、changeset group 201、changeset
  PATCH 200、version.write checkpoint 404 auth-reached；viewer/outsider
  403。**25/25 action + 42/42 legacy+write；B4 live full-success 4/50、
  exercised 5/50（4 2xx + 1 auth-only）；B4U 30/50、B6 7/19 不变；HTTP
  500s 0；Phase 9 时点 tests 206/1980（Phase 10 时点 1990；Phase 11 时点
  2016；Phase 12 时点 209/2064；Phase 13 时点 214/2111；Phase 14 当前 214/2123，见上）。
  元数据更正：`PATCH /imodels/{id}` 是 doc.write，不是 doc.manage；
  doc.manage 在 PATCH changeset 实测。C1 only；Phase 9 时 C2/C3/C4 未跑；
  无 MS/BFF/browser/release；不是完整矩阵/生产 canary。** 计数/PEP 42/
  EXCEPTIONS 27 不变；Gate 不变；
  storage partial、release blocked；详见
  [P1-STATUS §25](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 8 G-X7 closure（2026-11-28，docs-only 收口）**：G-X7 sibling
  direct-member re-add 500 已修复并 live-verified。隔离 fresh Postgres/
  Redis/Azurite/Maildev、Hub source with fix、ordered migrations 59/59、
  真实 JWT/ACL；live **43/43**：active duplicate/owner 409 无 write；
  soft-delete uppercase email re-add 201（lowercase email、Viewer role、
  outbox 1、access 200/cache without old manage）；legacy email-keyed alias
  canonicalized numeric；facade 409/201/403；V1–V8 422；parallel 201+409
  one row；G-X6 smoke 201/201；HTTP 500s 0。targeted **5 suites/49 tests**；
  Phase 8 时点 Hub 全量 **206 suites / 1980 tests**（Phase 10 时点 1990；
  Phase 11 时点 2016；Phase 12 时点 209/2064；Phase 13 时点 214/2111；Phase 14 当前 214/2123，见上）；build/lint clean。
  **G-X7 closed；
  residual unattributable 23505/multiple historical alias rows one
  restored/historic email not backfilled/owner legacy alias missed/group-add
  concurrency/422 status（Phase 8 时点私有 backlog 5；Phase 14 当前
  backlog 1（group））。Phase 8 时点 B4 full-success
  1/50（Phase 9 后为 4/50 2xx / 5/50 exercised，见上）、B6 7/19、B4U
  30/50；计数/PEP 42/EXCEPTIONS 27 不变；无 MS/BFF/browser/
  release；不是完整矩阵/生产 canary。** Gate 不变；storage partial、
  release blocked；详见 [P1-STATUS §24](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 7 G-X6 closure（2026-11-28，docs-only 收口）**：G-X6
  addGroupMember duplicate direct-member 500 已修复并 live-verified。隔离
  fresh Postgres/Redis/Azurite/Maildev、Hub source with fix、ordered
  migrations 59/59、真实 JWT/ACL；live **53/53**（main 36/36 + supplemental
  17/17）：existing direct editor + new group 201（repeat 201 无重复）；
  soft-deleted direct member reactivation 201（email preserved、roleIds
  empty、access 200、cache no old manage）；cross-iTwin/missing 404 无
  mutation；outsider 403；HTTP 500 count 0；validation 400 无 mutation/cache
  change。targeted **8 suites/67 tests**；Hub 全量 **203 suites / 1944
  tests**；build/lint clean。**G-X6 closed；concurrent first add 当时仍开放；
  sibling G-X7 已由 Phase 8 关闭（见上），alias/23505/422/concurrency 残余
  仍在。Phase 7 时点 B4 full-success 1/50（Phase 9 后见上）、B6 7/19、B4U
  30/50；计数/PEP 42/EXCEPTIONS 27 不变；无 MS/BFF/browser/release；不是
  完整矩阵/生产 canary。** Gate 不变；
  storage partial、release blocked；详见
  [P1-STATUS §23](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 6 隔离 live canary（2026-11-28，docs-only 收口）**：隔离
  `p1-p5-canary`（fresh Postgres/Redis/Azurite/Maildev；Hub Phase 5+6；
  ordered migrations 59/59；真实 JWT/ACL/service clients）上，checkpoint/
  image/group/favorites 四族真实 HTTP。checkpoint 为 auth probe（admin 404
  handler-reached、outsider 403、valid key 403、signed service 404；
  checkpoint-worker 401 deviation；**无成功写**）；image multipart upload
  200、aggregate DELETE 204（typed+scalar 清零、prefix 0）、repeat 404；
  group DELETE 204、cross-iTwin 404、cache evicted、direct member viewer
  200；favorites editor/viewer 204、repeat 204 一条、POST alias 204、
  outsider 403。修复 pre-existing `InputSanitizationPipe` 破坏 multer
  Buffer 的 image upload 500；pipe **33/33**、pipe+image **4 suites/58
  tests**、Hub 全量 **200 suites / 1914 tests**、build/lint clean。
  **Phase 6 时点 B4 full-success 1/50（Phase 9 后见上）、B6 7/19、B4U
  30/50；计数/PEP 42/EXCEPTIONS 27 不变；不是完整 C1–C4、MS/BFF/browser/
  release 或生产 canary。** Gate
  不变；Phase 6 当时的 G-X6 addGroupMember 500 已由 Phase 7 关闭（见上）；
  G-X7 sibling 重加已由 Phase 8 关闭（见上）；group-add concurrency/alias/
  23505/422、image prefix 大小写、aggregate trailing slash、其他 iModelParam
  guard-before-pipe UUID 残余仍在；per-image blob 与 favorites 五条写
  UUID/23505 已由 Phase 11 关闭（见上）。详见
  [P1-STATUS §22](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 5 收口（2026-11-28，docs-only）**：T1 checkpoint 重复路由收敛
  （G-X1 关闭；PUT user JWT 或签名 MS service，PUT `allowLegacyApiKey:false`；
  GET 仍 shared-key legacy/X-27）；T2 补齐 3 条官方 path/method（image/group/
  favorites；G-X4 路径/方法关闭，语义缺口保留）；T3 复核与收口。当前
  **100/100** 公开 mutation、`@RequireAction` 50、公开 service 注册可达
  **22/22**、官方 **67 = 49 精确 + 0 变体 + 18 缺失**；Hub 单测 200 suites/
  1908 tests、build/lint clean；**无 live-stack/e2e canary**。Gate 不变
  （G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始）；B4/B6 未完成/未激活；
  X-20/X-21/X-27 open；PEP 42、EXCEPTIONS 27。详见
  [P1-STATUS §21](./architecture/P1-STATUS-2026-11-25.md)。
- **P1 Phase 4 收口（2026-11-28，docs-only）**：T1 B1.2b/X-20 每消息新鲜度门
  （活跃消息 ≤5s/4401；**X-20 仍 open**，空闲 socket 仍约 30s 周期关闭）；
  T2 B4/B6 路由级审计（**PEP 当前 42**；B4/B6 未完成）；T3 tile signing AIRR
  **Proposed** + CCB-20261128-001 **Proposed**（无实现，release tile 仍
  fail-closed）；Gate 不变（G0 NO-GO、G1 0/15）、无发布；详见
  [P1-STATUS §20](./architecture/P1-STATUS-2026-11-25.md)。
- **现行团队执行方案**：[`architecture/TEAM-EXECUTION-PLAN-2026-11-25.md`](./architecture/TEAM-EXECUTION-PLAN-2026-11-25.md)
  （P1 架构/平台全速；P2 AI 建模预研；P3 Onshape 建模/示例；P2/P3 先研究后开工）。
  **不改变 Gate 结论**：G0 仍 NO-GO、G1 仍 0/15；预研/默认 off 切片不勾 Gate。
- **文档清理（2026-11-25）**：删除无现行入链、已被取代的纯执行计划/草稿；被 ADR/AIRR/现行方案
  引用的历史证据保留。删除清单与恢复方式见 [`HISTORY.md`](./HISTORY.md)。
- **DR 与 G1 E1/E2/E8 未完成、未勾 Gate**。隔离 Phase A harness（`.drill` + Azurite + `pg_dump`/卷 `tar`）
  只在开发基线内做过一次非破坏性 roundtrip；它不是生产 HA/PITR，也不是对象存储版本化。
- **本地 PITR + 对象版本化演练**（[operations/PITR-OBJECT-STORE-DRILL.md](./operations/PITR-OBJECT-STORE-DRILL.md)）
  已在一次性 drill 项目验证 PostgreSQL WAL/base backup/PITR、S3Mock/MinIO bucket versioning、
  版本读取、delete marker、MinIO object-lock retention 与 lifecycle 回读、跨存储 SHA/version 对账；
  它是**单节点本地演练**（S3Mock 是模拟器；MinIO 无 HA/CRR/KMS/离站备份），不是生产 DR。
- **生产 PITR / 对象存储版本化演练只有定义与 runbook**（[operations/PRODUCTION-DR-DRILL.md](./operations/PRODUCTION-DR-DRILL.md)），
  **未执行**；未选择/接入任何生产 provider，未产生任何真实生产环境演练证据。
- **RPO≤5m / RTO≤1h 未达成**：在真实生产级隔离环境完成 PostgreSQL PITR + 对象版本化 +
  跨存储对账演练并签字前，不得对外宣称；单次演练也不等于持续合规。
- Azurite、单 PostgreSQL、单命名卷、`pg_dump` 全量快照均为开发/内网验证基线，不是生产方案；
  **生产级**对象存储版本化/对象锁、WAL 归档/PITR、HA、CRR 仍属未实现/未验证（ADR-G0-14/17）；
  本地单节点 MinIO 演练只证明版本化/object-lock/lifecycle 在该本地形态下可用。

---

## 文档维护指南

- 所有新文档应添加到本文档目录；文档更新时同步更新本索引。
- 临时分析文档请在文件名中注明日期；现行方案/规则/ADR/AIRR 优先于历史执行计划。
- **清理前先查引用**：候选删除文档必须确认无 ADR/AIRR/现行方案/索引之外的入链；被引用的历史证据保留并在索引标注状态。
- **删除记录**：任何删除写入 [`HISTORY.md`](./HISTORY.md)，正文从 Git 历史恢复；禁止无记录删除。
- **不记录进度**：`CLAUDE.md` 只放规范/参考；进度、测试基线、发布证据写入能力账本、ADR/AIRR、专题文档与发布记录。

---

现行能力状态以本目录保留文档与代码/测试实测为准（状态标记：✅/🟠/⚪/❌）。

> 本索引只登记文档位置与用途。能力状态、测试基线、发布证据与逐功能进度不在此维护；请查能力账本、ADR/AIRR、专题文档与代码/测试实测。
