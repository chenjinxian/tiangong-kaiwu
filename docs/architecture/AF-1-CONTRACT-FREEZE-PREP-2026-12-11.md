# AF-1 契约冻结准备清单（Contract Freeze Preparation）

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC/schema 变更、不是
> AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> - `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01..DQ-33）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> **2026-12-11 进展（不构成正式 contract freeze/批准）**：WP-01..WP-08 首份
> 提案、两轮一致性审计、验证审计、S7 类型附录、冻结设计默认 D1–D8、C+ AIRR
> 文档级对齐均已归档；设计层综合见
> `AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（设计冻结工作基线），正式
> 评审材料见 `AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`。
> Owner 已记录设计冻结指令与三项签收（S7 类型附录、DQ-18 anchor-only、
> C+ AIRR 对齐），见 `AF-1-DESIGN-FREEZE-OWNER-DIRECTIVE-2026-12-11.md` 与
> `AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`。设计基线 R1 不替代
> AIRR/ADR/CCB；正式 contract freeze 仍待 CCB/ARB/S7/C+ AIRR 独立记录与
> freeze/bundle/矩阵登记，AF-2 实现授权仍须另立。

---

## 0. 目的与边界

Owner 已对 8/8 个 FZ 方向选择“按推荐解批准”。本文件把这些方向转成
**AF-1 契约冻结准备工作包**：

- 只定义要冻结哪些契约、交付什么文档/提案、依赖哪些 DQ/AIRR/ADR；
- 不修改 shared 导出面、不新增 RPC 方法、不改 schema、不改 backend/web；
- 不替代 ARB/CCB 签字，不冻结接口，不改变 1.90.0 或任何版本号；
- 不开始 AF-2 垂直切片，不实现任何特征族。

**AF-1 的“完成”**不是本文件写完，而是：

1. 每个 WP 的契约提案经对应 Owner/ARB/CCB 评审；
2. 需要冻结的共享类型/RPC/schema 经 CCB 批准并更新 freeze/bundle/矩阵；
3. 未冻结项明确保留为 `blocked-decision` / `blocked-evidence`；
4. 仍不进入实现；AF-2 须另立开工授权。

---

## 1. 工作包总览

| WP | 主题 | 主要 FZ | 交付物 | 变更类型 | 版本列车 | 主要主体 |
|---|---|---|---|---|---|---|
| **WP-01** | 执行契约边界（ExecutionPlan/planDigest/EDE/DAG） | FZ-01 | 执行契约边界说明 + ADR 补充 | 文档/私有边界 | 不涉及共享 RPC | ARB/Arch |
| **WP-02** | 历史树读取 DTO 与 legacy 兼容矩阵 | FZ-02 | additive read DTO 提案 + 兼容矩阵 | 新读 RPC 提案 | 1.91 | CCB/Arch |
| **WP-03** | Ports/输出/FeaturePort/outputRevision | FZ-03 | FeaturePort/OutputRevision schema ADR 草案 + X-33 迁移窗口 | ADR/schema 提案 | 1.91 | CCB/ARB |
| **WP-04** | RegionRef resolver 与 C+ 修复契约 | FZ-04/FZ-07 | canonical resolver 语义提案 + C+ AIRR 评审包 | 文档/可能 additive | 1.91（如有 wire 变更） | ARB/CCB |
| **WP-05** | Manifest/参数 schema/form model/命令投影 | FZ-05 | S5-04 additive DTO 提案 + form model artifact 方案 | 契约提案 | 1.91 | CCB/ARB |
| **WP-06** | Preview=commit/undo group/FeatureOp envelope | FZ-06 | FeatureOp envelope/planDigest/receipt/undo 契约提案 | 契约提案 | 1.91 | CCB |
| **WP-07** | 特征编辑/fault/last-healthy 生命周期 | FZ-07 | 编辑/fault 生命周期契约说明 + C+ AIRR 引用 | 文档/可能 additive | 1.91（如有 wire 变更） | ARB |
| **WP-08** | 持久化/版本/会话边界 | FZ-08 | 数据/版本/会话边界 ADR 草案 | ADR 提案 | 未定（不抢跑） | ARB/CCB/Owner |

> 版本列车规则：1.90.0 内容冻结后**只减不增**；任何新 additive 字段/方法
> 一律进入 1.91（DQ-01/DQ-02）；本清单不改变 1.90 签收状态。

---

## 2. 逐工作包

### WP-01 执行契约边界

**目标**：把 FZ-01 的“单一 evaluator/EDE/DAG/compatibility adapter”写成
可评审的边界说明，明确 `ExecutionPlan`/`planDigest` 的归属与不变量。

**现状锚点**：
- `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` D-02 A/D-03 A/D-05 A；
- `ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`；
- S2-05 preview plan AIRR（Draft/Pending）；
- 私有 modeling-server 为过渡执行权威（公开仓只引用类别级事实）。

**交付物（文档）**：
1. `ExecutionPlan` 边界说明：输入/输出/planDigest/dirty closure 的权威；
2. EDE 仅存储/通知的禁止清单；
3. DAG 仅校验/失效的禁止清单；
4. compatibility adapter 登记规则；
5. 目标 geometry-service 与过渡期 MS 的 conformance 门（概念级）。

**不做什么**：不实现 evaluator，不改私有源码，不冻结 RPC，不改变 EDE 行为。

**依赖**：DQ-14/DQ-16（范围/AIRR）；S2 AIRRs；ADR-MAP-08。

**具体提案**：
`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-02 历史树读取 DTO 与 legacy 兼容矩阵

**目标**：为 `HistoryTreeRowV1` 设计 **additive 读面**，让树 UI/诊断能读 typed
rows/ports/状态，同时 `getFeatureTree`/`FeatureTreeEntry` 保持兼容。

**现状锚点**：
- `FeatureTreeEntry`（`LubanFeatureRpcInterface.ts`）扁平字段；
- `HistoryRow` 9 kinds/5 states、inputs/outputs、rollback/fault/pending；
- `HistoryTreeRowV1` = canonical row + `treeIndex` + `ports`（internal，
  不导出）；
- `LegacyHistoryRowV1`/`projectLegacy...` 仅映射唯一全序 `orderKey`，否则
  `legacy-unresolved`。

**交付物（文档）**：
1. 读 RPC 形状提案（新方法 vs `getFeatureTree` additive；名字由 CCB 定）；
2. `HistoryTreeReadResultV1` 与 display metadata 提案；
3. `FeatureTreeEntry`→`HistoryTreeRowV1` 兼容矩阵；
4. 错误/诊断码（`legacy-unresolved` 等）与零写读路径；
5. 旧客户端忽略新增字段/新客户端回退旧方法的策略；
6. 1.91 版本列车与 freeze/bundle 更新清单（提案）。

**具体首份提案**：
`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
（本清单同日草案；仍未批准）。

**不做什么**：不导出 internal 模块；不实现 RPC/UI；不改 `getFeatureTree`
返回形状；不做 BIS 持久化。

**依赖**：S2-01/03/04 AIRR Owner 批准；CCB；DQ-14/16。

---

### WP-03 Ports/输出/FeaturePort/outputRevision

**目标**：把 S2-02 internal ports schema 与 X-33 interim 提升为可评审的
FeaturePort/OutputRevision schema ADR；明确 Split/Mirror 两个切片的端口语义。

**现状锚点**：
- `HistoryPortV1`/`HistoryTreeRowV1.ports`（internal）；
- `FeatureOutputPort`/`GSP-P0` 21-feature SPI（main 单输出）；
- X-33 `TopologyBinding.outputRevision` 寄存在 `DocumentIdentity.jsonProperties`；
- DQ-14/26 未决。

**交付物（文档）**：
1. `ADR-P1A-FEATURE-PORT-OUTPUT-REVISION-DRAFT`（名称 TBD）；
2. `outputRevision` 语义/所有权/迁移窗口；
3. Split 双侧/Mirror new-body 的 port 形状（文档级，不实现）；
4. 单输出 `main`/多输出零或一 `main` 的兼容矩阵；
5. X-33 迁移 id-map/回读/回滚 fixture 计划；
6. 1.91 additive DTO 提案（若需要）。

**不做什么**：不实现多输出；不迁移 X-33；不改 GSP-P0 运行时；不改变 1.90。

**依赖**：DQ-14/DQ-26；S2-02 AIRR Owner 批准；CCB/ARB。

**具体提案**：
`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-04 RegionRef resolver 与 C+ 修复契约

**目标**：消除 `matchSketchOutputRegionRef`、`resolveRegionRef`、feature 写入
之间的 `designHash`/`sketchRevision` 语义分歧；把 C+ 显式修复写成可评审契约。

**现状锚点**：
- D-04 A ID-first fail-closed；
- `RegionRefV2` 全 pin；`matchSketchOutputRegionRef` 先 revision 后 regionId，
  不检查 designHash；
- `resolveRegionRef` ID→signature→revision→paramsVersion→state，不检查
  designHash；
- DQ-33 选项 E；C+ AIRR Draft；last-healthy 观察。

**交付物（文档）**：
1. canonical resolver 顺序与字段角色（硬 pin/matcher/诊断）；
2. `designHash`/`sketchRevision` 的统一语义与必须 CCB 的版本条件；
3. C+ 修复契约（稳定原因、ref 集改变、一次 updateParams、一次 undo、零写）；
4. B0/B1 自动 re-pin 的 CCB/flag/版本条件（只文档）；
5. last-healthy 显示/消费/导出/BOM 策略提案；
6. C+ AIRR 评审问题清单。

**不做什么**：不实现 resolver/C+ UI；不改 shared matcher；不迁移 refs；
不启用自动 re-pin。

**依赖**：DQ-33；C+ AIRR Owner 批准；DQ-06/13；CCB（如 wire 变更）。

**具体提案**：
`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-05 Manifest/参数 schema/form model/命令投影

**目标**：把 S5-01..03 internal manifest/definition 与 S7 form model 方向
提升为可评审的 additive DTO/form artifact 契约。

**现状锚点**：
- 21/21 manifest entries，`paramVersion:0` 占位；formSchema 仅基础字段；
- `getFeatureFormModel` legacy，前端零消费；
- S5-04 未批；S7 ADR Draft；DQ-18/19 未决。

**交付物（文档）**：
1. S5-04 additive ports/history read DTO 提案；
2. form model build-time artifact 的形状/hash/握手方案；
3. 21 类型 `paramVersion > 0` 分批表与 live 证据门；
4. legacy `getFeatureFormModel` 冻结清单；
5. 命令/能力 descriptor 的单一来源映射；
6. 1.91 版本列车与旧客户端兼容矩阵。

**不做什么**：不导出 internal 模块；不实现 S5-04 RPC；不生成产品表单；
不删除手写对话框。

**依赖**：DQ-18/DQ-19；S7 ADR；CCB/ARB；live 默认/条件证据。

**具体提案**：
`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-06 Preview=commit/undo group/FeatureOp envelope

**目标**：把 S2-05/06 internal schema 与 ADR-MAP-09 方向提升为可评审的
FeatureOp envelope/planDigest/receipt/undo 契约。

**现状锚点**：
- S2-05/06 internal；无产品执行器/RPC/UI；
- 双 undo 语义；autosave push 清 native undo（X-15）；
- FeatureOp 无 opId/baseRevision/groupId/idempotency/receipt。

**交付物（文档）**：
1. FeatureOp envelope additive 字段提案（opId/baseRevision/groupId/actor/
   idempotency/receipt）；
2. planDigest/PreviewPlan/Receipt 形状与 stale 拒绝语义；
3. operation group/undo 组与 CommandJournal 边界；
4. push/autosave forward-revert/re-anchor 方案；
5. X-15 例外/关闭计划；
6. one-undo 默认时点（DQ-03）与回滚开关。

**不做什么**：不实现 preview/commit/undo；不接 CommandJournal；不启用
one-undo；不改 autosave。

**依赖**：DQ-03/DQ-16；S2-05/06 AIRR Owner 批准；CCB。

**具体提案**：
`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-07 特征编辑/fault/last-healthy 生命周期

**目标**：把 FZ-07 的编辑/重建/fault/修复生命周期写成可评审契约，衔接
FZ-02/FZ-04/FZ-06。

**现状锚点**：
- v2 feature edit 正路径缺失；通用 FeatureDialog 仅 8 类；
- S2-04 internal；C+ AIRR Draft；`updateParams` 无 base pin；
- last-healthy 观察。

**交付物（文档）**：
1. 创建/编辑同构/结构键只读边界；
2. 编辑=一次 updateParams=一组 undo 的事务契约；
3. `faulted`/`pending`/`suppressed`/`rollback-clipped` 持久状态；
4. last-healthy 显示/消费/导出/BOM 策略；
5. base pin/乐观并发方案（是否新增 additive 字段）；
6. edit-to-creation/Final/paused 归入 FZ-02 的统一语义。

**不做什么**：不实现 v2 edit/repair；不改 FeatureDialog；不启用 fault UI；
不改变现有 fail-closed。

**依赖**：C+ AIRR Owner 批准；S2-04；DQ-33；FZ-02/FZ-06 契约。

**具体提案**：
`docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

### WP-08 持久化/版本/会话边界

**目标**：把 FZ-08 的持久化/checkpoint/version/会话隔离边界写成 ADR 草案。

**现状锚点**：
- BIS/params 事实源；history/ports/refs 目标持久投影；
- checkpoint/version/多用户/会话隔离未完成；
- C4 仅合成隔离真栈；C5 未启动；v1 默认。

**交付物（文档）**：
1. BIS/params/history/ports/refs 的持久化形状与事实/投影边界；
2. checkpoint/version/Named Version 与 journal high-water 绑定；
3. per-session IPC/briefcase/Editor/undo 的会话隔离要求；
4. 迁移/回滚/双读窗口/X-30 政策；
5. 读路径零 rebuild/零写验收；
6. DQ-20/21、R-DATA-02/03/04 的评审材料。

**不做什么**：不实现 checkpoint/version/多用户；不迁移数据；不改 v1 默认；
不宣称 HA/DR。

**依赖**：DQ-20/21；R-DATA-02/03/04；C4/C5；ARB/CCB/Owner。

**具体提案**：
`docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
（Proposed；未批准）。

---

## 3. 推荐顺序

1. **WP-01**（执行边界）与 **WP-02**（历史树读 DTO）先行：它们是 WP-03/
   WP-06/WP-07 的共同前提。
2. **WP-03**（ports/FeaturePort）与 **WP-06**（preview/undo）并行：两者都
   依赖 WP-01/02 的 plan/树/端口语义。
3. **WP-04**（RegionRef/C+）与 **WP-07**（编辑/fault）并行：依赖 DQ-33/C+
   AIRR 与 WP-02 的树状态。
4. **WP-05**（manifest/form）在 WP-02/03 的读面/port 语义稳定后推进。
5. **WP-08**（数据/版本/会话）可与上述并行评审，但在任何产品启用/版本/
   多用户声明前退出。

**硬规则**：

- 1.90 只减不增；新字段/方法一律 1.91；
- 未获 CCB 批准的契约不得写入 freeze/bundle/导出面；
- 未获 Owner 批准的 AIRR 不得被引用为“已批准”；
- 任何实现必须先完成对应 AIRR/ADR，并在 AF-2 另行开工授权；
- 不得用“Owner 已批准 FZ 方向”冒充 CCB/ARB 契约签收。

---

## 4. AF-1 退出条件（概念）

- 每个 WP 的交付物完成并通过对应评审；
- 需要冻结的 shared 类型/RPC/schema 已由 CCB 批准并更新 freeze/bundle/
  `INTERFACE-FREEZE-MATRIX.md`；
- 旧/新客户端兼容矩阵、迁移/回滚、错误码、版本列车记录完整；
- 仍无功能实现；AF-2 需另立开工授权与真实栈证据计划。

---

## 5. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 变更、不是 AIRR/ADR 批准、不是
  实现授权或证据。
- 不宣称任何 WP 已完成；不宣称 FZ-01..FZ-08 已实现/已冻结/已产品化。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
