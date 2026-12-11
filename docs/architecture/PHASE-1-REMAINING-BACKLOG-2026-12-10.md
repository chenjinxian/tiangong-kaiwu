# Phase 1 剩余任务总表（2026-12-10 合并执行视图）

> **状态：Proposed execution view。不是 AIRR/ADR 批准、不是实现授权、不是证据、
> 不是 Gate/Stage/release 进展。** 本文把以下来源合并为单一剩余任务视图：
>
> - 行级权威：`docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md` /
>   `phase1-execution-backlog.json`（437 任务，机器生成，**状态列不因本文改变**）；
> - 叙述计划：`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`、
>   `PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`；
> - 能力事实：`docs/parity/capability-ledger.json`、`phase1-parity-matrix.json`、
>   W0-A/W0-B checklists；
> - v2 执行：`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`、
>   `SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`、`V2-PROGRESS-CHECKPOINT-2026-12-09.md`；
> - v1 退役：`C5-V1-RETIREMENT-READINESS-2026-12-10.md`；
> - 今日工作树切片：各 `*EVIDENCE-2026-12-10.md` 文档。
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5 / accepted=0；能力账本 full=0。** 全部工作树改动
> 未 commit/push，全部新能力默认 off/test-only。

---

## 0. 使用方式与状态词表

### 0.1 任务 ID

本文任务 ID 为 `R-<域>-<序号>`，仅用于本执行视图；行级任务仍引用
`P1-*`（437 backlog）与矩阵行 `SK-*/F-*/FT-*/UI-*`。两者是“视图 ↔ 行级权威”
关系，不互相替代。

### 0.2 状态词表

| 状态 | 含义 |
|---|---|
| `ACCEPTED` | W0/证据 accepted + CCB 允许；**当前 0 项** |
| `IMPLEMENTED-DEFAULT-OFF` | 工作树已有实现与证据（unit/jsdom/StandaloneDb/隔离真栈），未启用、未 CCB、不改变 437 backlog/能力账本 |
| `READY` | 无硬前置决策，可开工（仍须按规则写/更新 AIRR/ADR） |
| `BLOCKED-DECISION` | 等 Owner/ARB/CCB 决策或 AIRR/ADR 批准 |
| `BLOCKED-EVIDENCE` | 等 W0/live Onshape/真栈/第二人复核证据 |
| `BLOCKED-CCB` | 等 CCB 签收、版本/发布门 |
| `BLOCKED-KERNEL` / `BLOCKED-LICENSE` | 内核能力/许可未开 |
| `DEFERRED` | 明确后置（有文档依据） |

### 0.3 权威顺序

1. Onshape live 1:1（唯一验收规范；Help 仅补充）；
2. `capability-ledger.json`（能力状态）；3. 437 backlog（行级任务/证据/门）；
4. 本文与 V2 计划（执行视图）；5. 单切片证据文档（实现事实，不等于 accepted）。

---

## 1. 总览

### 1.1 Phase 1 行级状态（2026-12-08 生成口径，未被今日实现改变）

| 指标 | 数值 |
|---|---|
| 矩阵行 | 145（P1A 123 / P1B 19 / P2 2 / P1A/P1B 1，按行字段） |
| Onshape 证据 | reviewed=5、not-collected=140、**accepted=0** |
| 437 backlog | AIRR 35（全 Draft/Pending）、ADR 5（全 Draft）、enabler 59、matrix-row 145、evidence-row 145、kernel/license 17、test 10、release 7、carry-over 14 |
| backlog 状态 | not-started 140、pending-owner 41、blocked 194、blocked-evidence 4、blocked-license 11、blocked-kernel 26、draft 5、in-progress 6、decided 2、accepted-residual 1、closed 2、out-of-scope 5 |

> 今日工作树切片**不**把上述任何任务改成 done/accepted；它们只在 §2 以
> `IMPLEMENTED-DEFAULT-OFF` 登记，须经 W0/证据/CCB 才可能进入 accepted。

### 1.2 今日工作树交付（默认 off，未 accepted）

| 域 | 切片 | 证据（关键数字） |
|---|---|---|
| C13/K10 | conic attach/merge/root transfer、rho、fitSpline A1/A2 | 真栈 240/240、A1 63/63、A2 265/265 |
| C4 | 迁移 report/apply/verify RPC + Web HITL UI | 真栈 75/75；真实数据未迁移 |
| W-03 | `createSketchV2` 原子创建 | 真栈 50/50 |
| C2 | v2 创建工具/约束/尺寸/glyph/Delete/拖拽/编辑入口 | jsdom + 真栈（Trim/Split/Extend） |
| C2-W08 | Trim/Extend/Split v2；D1 修复；Extend A1 端点合并 | 真栈 run4–6 各 7/7（Split 500 rel ≤1.2e-16；A1 507.848 rel 0） |
| C3 | output RPC、extrude/revolve/boolean/hole/loft/sweep/upToVertex 消费与 Web | 真栈 277/277、52/52、45/45、70/70、63/63、65/65；UI e2e Hole/loft/sweep/upToVertex |
| 缺陷修复 | A 矩形 draft 绑定、B worker h/v 尺寸、C solved 轮廓提取（v4） | 62/62、28/28、27/27；Hole UI 标准矩形 3/3 |
| v2 删除 | `deleteSketchV2`（新 RPC 方法）+ Web 取消/树删 | 真栈 82/82；Web UI e2e 4 cells 3 跑 |
| design 信封 | unavailable canonical/元素 id 恰一 + W-16 legacy 分类 | shared 63/2218、私有 49/49、web 196 |
| 尺寸表达式 | Phase A（expression+nominal/域门/漂移守卫）+ Web 输入/显示 | shared 64/2241、私有 394、真实 worker area≈100、Web 182 |
| driven 尺寸 | driving↔driven 切换/显示（solved 或 nominal+ref） | Web 103/103；运行时输出接线未做 |
| S2 内部 | S2-01/02/03/04 schema（不导出） | 32/22/26/31；S2 系列 161/161 |
| S5 | S5-01/02/03 internal、S5-06 一致性校验 | 37/41/52；21/21 + 真实仓库 PASS；CI 已接线（未在 GitHub 执行） |
| S2-05/06 | preview/commit plan + undo group internal schema | 29/29、43/43；S2 系列 233/233 |
| 治理/UX | C0 v1 freeze guard；Web 稳定 toast + 画布拾取；孔变体真栈 e2e；D-07 legacy 写 v2 fail-closed | 9/9；孔变体+pick 3 跑 6/6；D-07 私有 10/10；D-07 真栈 **2 跑 65/65（8/8 expected、零写）** |
| CI/治理门 | 离线 7 门接线 `.github/workflows/ci.yml`（C0 v1/ledger/S5-06 新增） | 本地 7 门 exit 0；工作流无 `--update`/生成器；**未在 GitHub Actions 执行**；ledger/bundle 机械重生成 0 状态变化 |
| relations | Mirror 全栈（shared/私有/Web/真栈 UI e2e）；linear/circular pattern shared+Web+私有 + 隔离真栈裸 RPC + create UI e2e + 管理 UI + manage e2e（下游 RegionRef re-pin 未做） | shared 70/2428；私有 relation 33/33；Web Mirror 17/17 + Pattern 23/23；Pattern 真栈裸 RPC 2×106/106；Pattern UI e2e 2 跑 4/4；Manage UI e2e 2 跑 6/6；Mirror e2e 3 跑 3/3（2 Regions→1000 mm³） |
| 设计/审计 | relations、外部引用/编辑工具、S7、C5、删除生命周期、Extend 闭环、表达式 | Draft 文档，已入 README 索引 |

### 1.3 最终验证快照（2026-12-10）

- shared：**70 files / 2428 tests PASS**（build + test-typecheck PASS）；
- web：**259 files / 4700 tests PASS**（tsc/eslint PASS）；viewer **20/219**；
- 私有：**382 files passed +1 skipped；4777 passed +1 expected +24 skipped，0 failed**
  （tsc PASS；C4 迁移修复后顺序全量；relation 33/33、迁移定向 61/61；首轮全量
  1 个 N9SaveGuard 并行负载 flake，单文件 14/14、顺序复跑全绿）；
- 契约：1.90.0 未发布；freeze contract `1532c2a4b5f8…`、rpc-validator `b0abdfaefcc4…`、
  modeling `31ee40ec4a84…`（37 modules）；bundle `--mode ci` PASS；ledger/一致性 PASS。
- 治理门：7 门本地 exit 0（contract/modeling/rpc-validator/v1 freeze、bundle ci、
  ledger freshness、S5-06）；CI 已接线（**未在 GitHub Actions 执行**，首跑待确认）；
  ledger/bundle 因接线机械重生成（126 行、44 行仅 contractRef 行号，**0 状态变化**）。
- 发布卫生缺口：`dist-backend` packaged shared 仍 1.86.0（源码 1.90.0）。

---

## 2. 剩余任务总表

> 行级 437 任务仍是权威；下表是可执行视图（视图级任务，非重复 437 行）。
> 每行给出：依赖/决策、证据门、建议 owner、状态、来源。

### A. 治理 / 契约 / 发布（R-GOV）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-GOV-01 | CCB 签收或拆分 1.90.0 扩大 scope（regionRefs、axisRefV2、hole positionRefsV2、loft/sweep、upToVertex、deleteSketchV2、design 信封、尺寸表达式） | CCB 会议/签字 | 契约审查记录 | CCB/shared owner | BLOCKED-CCB | CCB-PACKET §10.1 |
| R-GOV-02 | 1.90.0 配对发布 shared→backend→web + rebuild `dist-backend` + 版本/握手策略 | R-GOV-01 | 配对 artifact、verify-stack 13/13 | Release owner | BLOCKED-CCB | B0-12、CLAUDE.md 发布门 |
| R-GOV-03 | one-undo 默认值（`SKETCH_V2_OUTPUT_UNDO_GROUP`）决策与启用 | O-05/CCB | 真栈 undo 组证据 | Owner/CCB | BLOCKED-DECISION | B0-07、O-05 |
| R-GOV-04 | 产品默认写路径翻转（v2 editor/mode/solver/output/consumer）逐族决策 | CCB + C2/C3 证据 | 逐族真栈、回滚 | Owner/CCB | BLOCKED-CCB | B0-01 |
| R-GOV-05 | W0-A（草图 70 行）/W0-B（特征）live Onshape 证据采集、第二人复核、accepted>0 | Owner live 环境 | accepted 清单；SK-* 行 | Owner/QA | BLOCKED-EVIDENCE | 矩阵/证据计划 |
| R-GOV-06 | 2.0 主版本/旧客户端策略（X-11/R2 应用层门） | Owner/ARB | 握手/旧库只读测试 | Arch owner | BLOCKED-DECISION | B1-04、X-11 |
| R-GOV-07 | release manifest/SBOM/签名/attestation/provenance | R-GOV-02 | manifest、签名、镜像 digest | Release owner | BLOCKED-CCB | 发布门 |
| R-GOV-08 | C0 exit：机械化 v1 freeze guard、D-07 配对真栈、`sketchSlot`/`sketchMidline`/`sketchChamfer` full/partial 口径 | Owner/CCB | guard 9/9；D-07 StandaloneDb 10/10 + 真栈 2 跑 65/65（8/8 expected、零写/冷开）；仍缺 web 组合/能力口径（CCB）/v1 ADR 横幅 | Arch/QA | BLOCKED-CCB（guard/D-07 部分 IMPLEMENTED） | B0-11/B1-07、ADR-CURVE-BREADTH OD-10、ADR-OFC |
| R-GOV-09 | X-05 可逆性关闭或 HITL/审计（到期 2026-12-31） | Owner 决策 | HITL/审计证据 | Arch/Security | BLOCKED-DECISION | X-05 |
| R-GOV-10 | X-07 native 握手残余（N3C/N3D/非 op 入口/产物记录/托管 native CI） | 内核/发布 | 真栈负例、provenance | Native owner | BLOCKED-EVIDENCE | X-07 |
| R-GOV-11 | X-09 托管 CI（Windows runner/native ctest/feature jobs） | 基础设施 | CI 任务绿 | DevOps | BLOCKED-EVIDENCE | X-09 |
| R-GOV-12 | X-33 FeaturePort schema ADR（TopologyBinding outputRevision interim） | ARB | ADR + 迁移 | Arch | BLOCKED-DECISION | X-33 |

### B. Phase 1-A 平台（S1/S2/S3/S5/S7）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-PLAT-01 | S1 身份生命周期私有接线（持久化/NamingService/BIS） | AIRR-IDENTITY-WIRING 批准 | StandaloneDb/真栈/冷开 | Backend owner | BLOCKED-DECISION | S1-01..06 |
| R-PLAT-02 | S2-05 preview/commit plan（planDigest、stale 拒绝、receipt） | AIRR-PREVIEW-PLAN + D-R5/D-R6 | 真栈 preview=commit | Arch/Backend | BLOCKED-DECISION（internal schema 已做 29/29） | S2-05 |
| R-PLAT-03 | S2-06 undo 组（push 边界/所有权/CommandJournal） | AIRR-UNDO-GROUP + O-05 | 真栈一组一 undo | Backend/Web | BLOCKED-DECISION（internal schema 已做 43/43） | S2-06 |
| R-PLAT-04 | S2 ports 执行/多输出 + Split 双侧 / Mirror new-body 垂直切片 | D-R5；S2-02 已 internal | 端口/体身份真栈 | Backend | BLOCKED-DECISION | S2-02、F-14 |
| R-PLAT-05 | S2 执行器/BIS 持久化/事务/冷缓存 fail-closed | D-R5/D-R6 | StandaloneDb/真栈 | Backend | BLOCKED-DECISION | S2-03..06 |
| R-PLAT-06 | S3 worker 产品化扩展（drag/inference/accept-as-driven/诊断/性能，C1–C6） | S3 条件 C1–C6、D-R4 | conformance/真栈 | Solver owner | BLOCKED-DECISION | S3-01..06 |
| R-PLAT-07 | S3 conformance/黄金向量/artifact/许可/性能 | 同 R-PLAT-06 | 双跑、BM | Solver/Legal | BLOCKED-LICENSE | S3 |
| R-PLAT-08 | S5-04 RPC additive ports/history DTO + 兼容矩阵 | AIRR/S5 + D-R5 | RPC 真栈/旧客户端 | Arch/Backend | BLOCKED-DECISION | S5-04 |
| R-PLAT-09 | S5-05 1C 登记（曲面/曲线/钣金/框架/MBD/配置/派生/复合） | Owner/能力账本 | ledger/manifest 一致 | Arch | BLOCKED-DECISION | S5-05 |
| R-PLAT-10 | S5-07 W0-B 特征 live 证据（53 行） | W0 live | accepted 清单 | QA/Owner | BLOCKED-EVIDENCE | S5-07 |
| R-PLAT-11 | S5-08 manifest-driven 表单 | S7 ADR/实现 | 表单 golden/live | Web/Arch | BLOCKED-DECISION | S5-08 |
| R-PLAT-12 | S7 v2-only UI 框架实现（S7-01..10：树/tabs/表单/诊断/选择/预览） | S7 ADR 批准 | 逐片真栈 UI | Web | BLOCKED-DECISION | S7 ADR |
| R-PLAT-13 | S2-03/04 状态/编辑 schema 接执行器/持久化 | R-PLAT-05 | 真栈/持久化 | Backend | BLOCKED-DECISION | S2-03/04 |
| R-PLAT-14 | typed tabs / S6 listTabs RPC/UI | S6/TabDirectory | 真栈 | Backend/Web | BLOCKED-DECISION | typed tabs |
| R-PLAT-15 | S1/S2/S5 internal 模块导出/冻结决策（当前不导出） | CCB/ARB | 版本列车/冻结 | Arch | BLOCKED-DECISION | S2-01..04、S5-01..03 |

### C. 草图 C2（R-SKETCH）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-SKETCH-01 | relations ADR 批准（slot/mirror/pattern/transform，relation-owned/稳定实例 ID/skip） | Owner/ARB（D-R3） | ADR 签字 | Arch | BLOCKED-DECISION（shared 契约/Mirror 展开已 IMPLEMENTED-DEFAULT-OFF） | ADR-2026-12-10 |
| R-SKETCH-02 | Mirror relation 实现 + 迁移/重建 | R-SKETCH-01 | SK-E07 live + 真栈 | Web/Backend | **IMPLEMENTED-DEFAULT-OFF**（shared+Web+私有+create 真栈 UI e2e 3/3；Edit mirror 真栈 e2e 2 跑 5/5、换轴一次 updateRelation/IDs 保留；SK-E07 live/迁移待做） | B0-02、R-SKETCH-RELATIONS-MIRROR-EDIT |
| R-SKETCH-03 | Linear/Circular pattern relation 实现 | R-SKETCH-01 | SK-E08 + 真栈 | Web/Backend | **IMPLEMENTED-DEFAULT-OFF（shared+Web+私有）；真栈裸 RPC 2×106/106；create UI e2e 2 跑 4/4；linear manage 2 跑 6/6、circular manage 2 跑 5/5；下游 RegionRefV2 re-pin 未做（R-SKETCH-26）** | B0-02 |
| R-SKETCH-04 | Slot relation（width 唯一事实、centerline groups/cap） | R-SKETCH-01 + SK-C21 | SK-C21 + 真栈 | Web/Backend | BLOCKED-DECISION | B0-02 |
| R-SKETCH-05 | Transform 一次性 `transformEntities` op | relations ADR 选择 | 真栈/undo | Web/Backend | BLOCKED-DECISION | ADR §R-10 |
| R-SKETCH-06 | external refs/Use/Project/Pierce/Intersection/Quadrant | 提案批准 + solver/kernel 能力 | 投影/穿透真栈 | Web/Backend | BLOCKED-DECISION | B0-03、D2 提案 |
| R-SKETCH-07 | Offset v2（line/circle/arc；参数化/约束继承） | 编辑工具 ADR 批准（Offset/Fillet/Chamfer Draft ADR 已备） | 真栈/oracle | Web | BLOCKED-DECISION | B0-04、ADR-OFC |
| R-SKETCH-08 | Fillet v2（line-line 先行） | 编辑工具 ADR + 尺寸/solver 映射（Draft ADR：共享角点需 splitVertex） | 真栈/undo | Web/Backend | BLOCKED-DECISION | B0-04、ADR-OFC |
| R-SKETCH-09 | Chamfer v2（距离/45° 表达） | 同 R-SKETCH-08（Draft ADR 已备） | 真栈 | Web/Backend | BLOCKED-DECISION | B0-04、ADR-OFC |
| R-SKETCH-10 | Bezier v2 可写 kind + 工具 | 契约/solver 决策（ADR Draft：复用 bezier kind） | 真栈/输出 | Web/Backend | BLOCKED-DECISION（Draft ADR 已备） | B0-05、ADR-CURVE-BREADTH |
| R-SKETCH-11 | Midline v2 | 关系/矩形语义决策（ADR Draft：line+point+midpoint） | 真栈 | Web | BLOCKED-DECISION（Draft ADR 已备） | B0-05、ADR-CURVE-BREADTH |
| R-SKETCH-12 | ellipse/ellipticalArc 可写 + solver | 内核/solver 能力（ADR Draft：保持 gated/recreate-only） | 真栈/Region | Backend | BLOCKED-KERNEL | B2-01、ADR-CURVE-BREADTH |
| R-SKETCH-13 | Text（glyph/font provider、字体许可） | TEXT-GLYPH ADR + Legal | provider 真栈 | Backend/Legal | BLOCKED-LICENSE | B2-01 |
| R-SKETCH-14 | 表达式 auto-driven（D-R4，过约束→driven+回执） | D-R4 执行层决策 | 真栈/回执 | Backend/Web | BLOCKED-DECISION | Phase C |
| R-SKETCH-15 | 表达式变量传播（Phase D） | 变量生命周期决策 | 真栈/漂移 | Backend/Web | BLOCKED-DECISION | Phase D |
| R-SKETCH-16 | driven solved 值运行时接线（output 缓存/推送） | 无硬决策（host 接线） | 真栈 | Web | **IMPLEMENTED-DEFAULT-OFF**（jsdom + true-stack e2e 2 跑 5/5：driven `(ref)`/solved `20`/undo/冷开） | driven 证据、R-SKETCH-14-16 E2E |
| R-SKETCH-17 | Split 后约束保留/重建语义（D2） | W-08 语义裁决 | 真栈/UX | Owner/Arch | BLOCKED-DECISION | W-08 Phase B |
| R-SKETCH-18 | Extend 内部交点 A2（显式分割目标/Close 工具） | 设计/owner 决策 | SK-E02 live + 真栈 | Web/Backend | BLOCKED-DECISION | Extend 设计 |
| R-SKETCH-19 | 画布拾取：孔位/upToVertex 目标（当前仅对话框列表） | 无硬决策 | 真栈 UI | Web | **IMPLEMENTED-DEFAULT-OFF**（孔位 3/3、UV 4/4 三跑；孔位/UV miss 与 stale-output 真栈负例 2 跑 5/5；not-candidate 经对话框不可达=jsdom-only） | H Web/UV Web、R-SKETCH-14-16 E2E |
| R-SKETCH-20 | `extend-unsupported` 等 v2 工具稳定码进入 toast | 无 | jsdom + 真栈 | Web | **IMPLEMENTED-DEFAULT-OFF**（jsdom + 真栈 toast 含 code @ path；其余 v2-only toast 统一为后续） | W-08 §开放 |
| R-SKETCH-21 | 剩余尺寸子族（arcLength/splinePoint/centerline/line-angle 等） | solver/契约决策 | 真栈 | Backend/Web | BLOCKED-DECISION | C2 W-07 §开放 |
| R-SKETCH-22 | v2 删除 durable receipt/ACL/undo key 生命周期（D-5） | 决策 D-5 | 真栈/并发 | Backend | BLOCKED-DECISION | 删除证据 |
| R-SKETCH-23 | Bezier/Midline/DXF/clipboard/auto-weld 的 v2 或 recreate-only 政策 | Owner 决策 | 发布说明 | Owner | BLOCKED-DECISION | B0-05 |
| R-SKETCH-24 | v2 显示/picker/glyph/dimension/Region/DOF 对等（B1-02） | 拆 READY 子集与 blocked-decision 子集（DOF/Region fill/solved 需 DQ-13/17 + diagnostics ADR） | 真栈 UI | Web | **READY 子集 IMPLEMENTED-DEFAULT-OFF**（状态文案/showExpressions/relation-product 过滤/最后草图灰显；50 定向、web 259/4700）；**BLOCKED-DECISION**（DOF/Region fill/solved；表达式标签显示 design nominal 10.08 vs nominal 20/output 200 的语义缺口已由 e2e 记录） | B1-02、R-SKETCH-24-AUDIT、R-SKETCH-14-16 E2E |
| R-SKETCH-25 | v2 UI 入口产品默认（B1-03） | CCB | 真栈/回滚 | Owner/Web | BLOCKED-CCB | B1-03 |
| R-SKETCH-26 | 关系 edit/skip/delete 后下游 RegionRefV2 自动 re-pin / 显式重选 UX | OD-12(a)（AIRR manage UI）；S1 pin 失效裁决；DQ-33（决策 note + C+ AIRR Draft 已备） | 真栈重建 | Web/Backend | BLOCKED-DECISION（当前 fail-closed：extrude Status=1；建议 E：先 C+ 显式修复，B 自动仅 CCB/flag；C+ 待 DQ-33/评审） | manage e2e、R-SKETCH-26 决策 note、AIRR-FEATURE-REPAIR |

### D. 特征域 C3 / F-2..F-17（R-FEAT）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-FEAT-01 | F-2 基础造体完整（Thicken/Enclose 仍 blocked） | F2 AIRR、Kernel/License | W0-B F-2 accepted | Backend | BLOCKED-LICENSE | P1-EN-F2 |
| R-FEAT-02 | F-3 Fillet/Face Blend/Chamfer/Draft/Body Draft | F3 AIRR、Kernel ADR | W0-B F-3 | Backend | BLOCKED-KERNEL | P1-EN-F3 |
| R-FEAT-03 | F-4 Rib/Shell/Hole 标准/External Thread | F4 AIRR、Kernel/License | W0-B F-4 | Backend | BLOCKED-KERNEL | P1-EN-F4 |
| R-FEAT-04 | F-5 特征级 Pattern/Mirror/Boolean/Split/Transform | F5 AIRR、D-R5、Kernel | W0-B F-5 | Backend | BLOCKED-DECISION | P1-EN-F5 |
| R-FEAT-05 | F-7 Delete/Replace/Modify Face | F7 AIRR、Kernel | W0-B F-7 | Backend | BLOCKED-KERNEL | P1-EN-F7 |
| R-FEAT-06 | F-8 Plane/Helix/Mate Connector（Plane offset 已可用） | F8 AIRR、Kernel | W0-B F-8 | Web/Backend | BLOCKED-DECISION | P1-EN-F8 |
| R-FEAT-07 | F-9 Variable/Derived/Query/Composite/Tag | F9 AIRR、Data | W0-B F-9 | Backend | BLOCKED-DECISION | P1-EN-F9 |
| R-FEAT-08 | F-13 特征创建/结果/端条件矩阵 | F13 AIRR、S2 | W0-B F-13 | Backend/Web | BLOCKED-DECISION | P1-EN-F13 |
| R-FEAT-09 | F-14 Outputs/ports/多输出/merge scope | F14 AIRR、S2-02、D-R5 | W0-B F-14 | Backend | BLOCKED-DECISION | P1-EN-F14 |
| R-FEAT-10 | F-15 状态/重建/回滚/抑制 | F15 AIRR、S2-03/04 | W0-B F-15 | Backend | BLOCKED-DECISION | P1-EN-F15 |
| R-FEAT-11 | F-1 特征树/历史 UI（S7） | S7 ADR | 真栈 UI | Web | BLOCKED-DECISION | F-1/S7 |
| R-FEAT-12 | manifest-driven 特征表单（S5-08） | S7/S5-08 | 表单 golden | Web | BLOCKED-DECISION | S5-08 |
| R-FEAT-13 | 孔变体真栈 UI（counterbore/countersink/tip/upToNext/multi-target） | 无硬决策（up-to-face 契约不支持=blocked-contract） | 真栈 UI/oracle | Web/QA | **IMPLEMENTED-DEFAULT-OFF（部分）**：counterbore/countersink + pick 3 跑 6/6；tip/upToNext/3 点多目标 2 跑 4/4（493.09/500−5π/500−15π）；up-to-face/up-to-entity 契约无字段、135/Custom tip UI 未加 | Hole UI e2e、R-FEAT-13 Hole 变体 |
| R-FEAT-14 | 下游 region 引用矩阵逐族/逐文档迁移或重选 | C4 盘点、CCB | 文档级矩阵 | Owner/Backend | BLOCKED-EVIDENCE | B0-08/C4 |
| R-FEAT-15 | 特征 UI 真栈 e2e 补全（extrude 变体/boolean/revolve 编辑等） | 无硬决策 | 真栈 UI | QA | **IMPLEMENTED-DEFAULT-OFF（部分）**：symmetric 500 / boolean 2000→1960 / revolve 1200.10 mm³ + undo/冷开 + 零写门，2 跑 4/4；v2 feature edit 正路径、upTo*/hole tip/multi-target/keepTools/intersect/部分角 revolve 仍缺 | 证据矩阵、R-FEAT-15 E2E |
| R-FEAT-16 | Boolean keep-tools/Intersect | Kernel/契约决策 | 真栈 | Backend | BLOCKED-KERNEL | F-5 |
| R-FEAT-17 | FeatureOp envelope/组/v2 成员组接线 | S2-06/CCB | 真栈 | Backend | BLOCKED-DECISION | AG1 状态 |

### E. 数据 / 版本 / 协作 / 运营（R-DATA）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-DATA-01 | Data minimum（单位/配置最小集） | DATA-MINIMUM AIRR | 真栈 | Backend | BLOCKED-DECISION | S4 |
| R-DATA-02 | 真实 checkpoint/version/Named Version | S1/S2 | 回读验证 | Backend | BLOCKED-DECISION | 09/10 |
| R-DATA-03 | 不可变账本/changeset 父链/校验和 | S1/S2 | 审计测试 | Backend | BLOCKED-DECISION | 09/10 |
| R-DATA-04 | 会话隔离（per-session IPC/briefcase/Editor/undo） | CCB/架构 | 多用户测试 | Arch/Backend | BLOCKED-DECISION | CLAUDE.md |
| R-DATA-05 | ACL/OBO/group 完整（部分已实现） | 安全评审 | 真栈负例 | Security | BLOCKED-EVIDENCE | Stage0b |
| R-DATA-06 | 备份/恢复/DR 演练（RPO/RTO） | 基础设施 | 演练报告 | Ops | BLOCKED-EVIDENCE | 09/10 |
| R-DATA-07 | 生产对象存储/Postgres HA/PITR | 基础设施 | 生产验证 | Ops | BLOCKED-EVIDENCE | 09/10 |
| R-DATA-08 | release 可复现/产物 commit-digest-provenance | R-GOV-02 | 发布审计 | Release | BLOCKED-CCB | 发布门 |

### F. C5 v1 退役（R-C5，全部在 C5 未启动前不可执行）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-C5-01 | C0 exit（freeze guard/D-07/sketchSlot） | R-GOV-08 | C0 证据 | Arch/QA | BLOCKED-CCB | C5 B0-11 |
| R-C5-02 | B0-01..14 关闭计划与证据 | 各域 | B0=0 | Owner/Arch | BLOCKED-DECISION | C5 §2.1 |
| R-C5-03 | C4 真实盘点/迁移/recreate-only/X-30 登记 | Owner 数据 + HITL | 100% 分类/回滚演练 | Owner/Backend | BLOCKED-EVIDENCE（合成 UI 真栈 2 跑 4/4 已做；真实数据/备份/回滚未做；迁移 undo 可逆与 ADR-MAP-09 措辞待裁） | B0-10、C4-MIGRATION-WEB-UI |
| R-C5-04 | v1 UI/RPC/params/求值/持久化删除 P2–P6 | C5 进入门 | 每阶段证据/回滚 | Owner/Arch | BLOCKED-DECISION | C5 §3 |
| R-C5-05 | 测试/fixture/归档/标签收尾（P6） | R-C5-04 | 测试清单归档 | QA | BLOCKED-DECISION | C5 §3 |

### G. 证据 / 规模 / 测试（R-EVID）

| ID | 任务 | 依赖/决策 | 证据门 | Owner | 状态 | 来源 |
|---|---|---|---|---|---|---|
| R-EVID-01 | W0-A 145 行 live 证据与第二人复核 | R-GOV-05 | accepted>0 | Owner/QA | BLOCKED-EVIDENCE | 矩阵 |
| R-EVID-02 | W0-B 特征 live 证据 | R-GOV-05 | accepted | Owner/QA | BLOCKED-EVIDENCE | W0-B |
| R-EVID-03 | 剩余真栈 UI（孔变体、表达式、driven、迁移、画布拾取） | 无硬决策 | 真栈 | QA | **IMPLEMENTED-DEFAULT-OFF（部分）**：表达式/driven/孔位/upToVertex pick（含 stale）2 跑 5/5；C4 迁移 UI 2 跑 4/4（合成数据）；剩余孔变体 tip/upToNext/multi-target 与真实迁移仍缺 | 各证据 §开放、R-SKETCH-14-16 E2E、C4-MIGRATION-WEB-UI |
| R-EVID-04 | Onshape 1:1 UI/视觉基线 | live 证据 | 视觉回归 | QA/UX | BLOCKED-EVIDENCE | S7-09 |
| R-EVID-05 | 规模/性能 200/1000 特征 p50/p95 | 无现成基线 | 基准报告 | QA | BLOCKED-EVIDENCE | S8 |
| R-EVID-06 | 证据 CI/托管 native/verify-stack | R-GOV-11 | 离线治理 7 门已接线 CI（本地 exit 0）；GitHub 首跑/托管 native/verify-stack 仍开放 | DevOps | BLOCKED-EVIDENCE（部分：CI 接线已 IMPLEMENTED） | X-09 |
| R-EVID-07 | 证据 accepted/第二人复核流程 | Owner | 审计记录 | QA | BLOCKED-DECISION | EVIDENCE-SCALE |

---

## 3. 决策门（必须先裁决）

> 详细选项/推荐/依赖排序见 `OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01..DQ-32）。

| 决策 | 内容 | 影响任务 | 当前状态 |
|---|---|---|---|
| D-R5 | Ports/multi-output 范围（Split 双侧/Mirror new-body 先行 vs F-14 全量） | R-PLAT-04/05、R-FEAT-09、S5-04 | 未决 |
| D-R6 | legacy snapshot 保留/上限/压缩/GC（是否由 D-R13 覆盖） | R-PLAT-05、R-C5-03 | 未决 |
| relations ADR | slot/mirror/pattern/transform relation-owned + 实例账本 | R-SKETCH-01..05 | Draft/Pending Owner+ARB |
| external refs | Use/Project/Pierce/Intersection/Quadrant 路线与范围 | R-SKETCH-06 | Draft 提案 |
| edit tools ADR | Trim/Extend/Split（已落地）/Offset/Fillet/Chamfer 门 | R-SKETCH-07..09、R-SKETCH-17/18 | Draft |
| 表达式 Phase B/C/D | driven 值来源、auto-driven 执行层、变量传播 | R-SKETCH-14/15、R-SKETCH-16 | Phase A 已做；后续未裁 |
| D-R4 | 过约束新尺寸自动 driven + 回执 | R-SKETCH-14、S3 | 未决执行层 |
| Text/font | provider/字体许可/CJK | R-SKETCH-13 | Draft + Legal |
| S2-05/06 AIRR | preview/commit plan/undo 组 | R-PLAT-02/03 | Draft/Pending |
| S3 C1–C6 | solver 产品化扩展条件 | R-PLAT-06/07 | 条件未满足 |
| CCB 1.90 | 签收或拆分扩大 scope | R-GOV-01/02/04 | 未签 |
| C5 | 删除清单/备份/HITL/阶段 | R-C5-01..05 | 未启动 |

---

## 4. 建议执行顺序（可执行视图）

1. **CCB/Release**：R-GOV-01/02（签收 1.90、重建 dist-backend、配对发布准备）。
2. **Owner/live**：R-GOV-05（W0-A/W0-B 采集计划与第二人复核）——解锁 acceptance 与后续能力声明。
3. **关系 ADR**：R-SKETCH-01，随后 R-SKETCH-02/03/04/05 逐片实现
   （现状：02 Mirror 全栈默认 off；03 Pattern shared+Web+私有、create UI e2e
   全绿、edit/skip/delete 管理 UI 默认 off 完成（manage e2e 后置）；04 Slot/
   05 Transform 仍待裁）。
4. **外部引用/Pierce 与编辑工具 ADR**：R-SKETCH-06..09 路线裁决。
5. **S2 决策**：D-R5/D-R6 + S2-05/06 AIRR（R-PLAT-02/03/04/05），再接 F-14。
6. **S3 条件 C1–C6**：R-PLAT-06/07。
7. **S5/S7**：R-PLAT-08/11/12（S5-04、S5-08、S7 实现）。
8. **C4 真实盘点**：R-C5-03（只读分类，不迁移）。
9. **C5**：仅当 C2–C4 对等、迁移完成、CCB 允许后启动。
10. **可并行 READY 小项**：R-SKETCH-16/19/20/24、R-FEAT-13/15、R-EVID-03（默认 off、真栈证据）。

---

## 5. 与 437 backlog 的对账

- 437 backlog 仍是行级权威；本文不修改其 `status`，也不修改
  `phase1-parity-matrix.json`/`capability-ledger.json`。
- 今日工作树切片（§1.2）以 `IMPLEMENTED-DEFAULT-OFF` 记录；它们对应
  437 backlog 中的 matrix-row/evidence-row/enabler，但在 W0/证据/CCB 通过前
  **不标 done/accepted**。
- 矩阵 `reviewed=5`、`accepted=0` 与账本 `full=0` 仍为当前事实；本文未改变。
- 若需要“行级 + 今日状态”的机器视图，应在 CCB/证据流程允许后扩展
  `build-phase1-execution-backlog.mjs` 的输入，而不是手改生成物。

---

## 6. 不宣称

- 本文不是 AIRR/ADR/CCB 批准、不是实现授权、不是 W0 accepted、不是能力 full、
  不是 Onshape 1:1、不是 Gate/Stage/release 证据。
- 不宣称 §1.2 的默认 off 切片已产品可用、已被接受或可发布。
- 不宣称 C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5/accepted=0。**
