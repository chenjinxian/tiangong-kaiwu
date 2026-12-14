# Q1 跨仓 e2e 编排计划（Q-007，E0 草案，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；编排计划草案；非排期承诺/非执行证据/非签收/非发布**
> 关联 taskId：**Q-007**（`docs/superpowers/specs/phase1-task-registry.json:7053-7073`；`phase1Status:"listed-blocked"`；`gate:"S4/G3+"`；`evidenceLevel:"E2/E3"`；验收逐字：「e2e 计划；S1–S4 编排；资源/排期」；notes：「阻塞：Q-005、S1–S3 未完成；不写排期承诺；独立 runner 未排期。」）
> 证据等级：E0（计划/映射文档；无执行证据）
> 配套：[`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`](./Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md)、[`TRUE-STACK-RUNBOOK-2026-12-12.md`](./TRUE-STACK-RUNBOOK-2026-12-12.md)、[`S4-S5-GATE-MATRIX-2026-12-12.md`](./S4-S5-GATE-MATRIX-2026-12-12.md)、[`S5-PREREQ-LEDGER-2026-12-13.md`](./S5-PREREQ-LEDGER-2026-12-13.md)

本文件把 S1–S4 切片 × 跨仓配对顺序 × 场景/seed/负例映射 × 资源与角色前置登记为一份**编排计划草案**。
全部为计划：**未执行任何编排/e2e**；不写排期承诺/日期/工期；独立 runner 与资源标「未排期」。

---

## 1. 依据与范围

### 1.1 依据（只读，2026-12-14 树内）

| 文件 | 作用 | 引用要点 |
|---|---|---|
| `docs/architecture/ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md` | 单轨收敛路线与 S1–S6 切片/门 | L36–43、L59–71、L75–87 |
| `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md` | S4/S5 切片状态与真栈结果 | L3、L11–17、L19–33、L35–41 |
| `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md` | S5 11 项前置账本 | L18–29、L33–45、L95–102 |
| `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md` | e2e V1 seed 盘点与处置（M/R/L） | L17–26、L39–59、L61–95 |
| `docs/evidence/S5-SEED-PILOT-E2E-2026-12-13.md` | pilot 单 spec 运行记录（非正式门证据） | L3–7、L48–70、L72–86、L125–167 |
| `docs/evidence/S5-BATCH1-E2E-2026-12-13.md` | Batch1 5 spec/6 测试运行记录（非 QA） | L1–5、L16–35、L38–45、L58–74 |
| `docs/evidence/KNOWN-ISSUES-2026-12-13.md` | KI-2026-12-13-01（OPEN） | L7–20 |
| `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md` | 隔离栈规格/流程 | L31–41、L74–104、L110–206、L210–246 |
| `docs/DEVELOPMENT-RULES.md` | 合并/发布顺序与跨仓配对 | L88、P1-13 L200–206（L205） |
| 根 `CLAUDE.md` | 跨团队交付顺序 / workspace 构建顺序 | L86、L183、L288 |
| `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` | 角色/独立性 | L199、L226、L252、L292 |
| `docs/dispatch/2026-12-14/README.md` | 当前跨槽位阻断 | L41–46 |
| `docs/architecture/R1-DECISION-STATUS-REGISTER-2026-12-14.md` | R1 26 条决策待决 | L24–34、L42–44 |

### 1.2 范围

- **覆盖**：S1–S4 切片编排矩阵；跨仓配对顺序；场景与 seed/负例映射（S5 三份 e2e 证据、零写、e2e 迁移）；
  资源与角色前置（未排期）；阻断与未执行；不宣称；Q-007 验收对照。
- **不覆盖/不做**：不执行任何 e2e/构建/真栈；不改产品/测试/脚本/CI；不写排期承诺/日期/人名；不重复
  Q-005 的 runner 规格正文（引用之）。

### 1.3 基线事实（只读）

| 事实 | 值 | 来源 |
|---|---|---|
| ADR-FT-08 S3/S4 证据门 | 「S3/S4 只能给出静态/单元证据；E2/E3 必须等 paired backend，且由独立 runner 签收。」 | `ADR-FT-08…:65` |
| 切片状态 | S4a DONE(E1)；S4b E1+E2 test-only+E2/E3 source-mode；S4c PARTIAL；S4d BLOCKED；S4e BLOCKED；S4f BLOCKED；S5 BLOCKED | `S4-S5-GATE-MATRIX-2026-12-12.md:11-17` |
| S5 前置汇总 | 11 项：`MET`=0；`PARTIAL`=3（#2/#5/#6）；`NOT MET`=6（#1/#3/#4/#7/#9/#10）；`DRAFT`=1（#8）；`DRAFT-IN-PROGRESS`=1（#11）；**S5 = `BLOCKED`** | `S5-PREREQ-LEDGER-2026-12-13.md:28-29` |
| S5 #11 现状 | 当前树 105 spec/190 处 `insertSketch`、3 处 `updateSketch`、6 spec/18 处 `updateSketchConstraint` kind 写（19 spec 引用）；仍无退役/无 V1 wire 删除/无独立 QA/隔离栈 | 同上 `:45`；`S5-E2E-V1-SEED-INVENTORY…:39-59` |
| e2e 迁移处置（原始 111 基线） | M=63 / R=23 / L=25；已 test-only 迁移 6 spec；`variables-ui` BLOCKED；其余 105 个 insertSketch spec 未迁 | `S5-E2E-V1-SEED-INVENTORY…:76-95` |
| 跨仓配对/合并顺序 | 「合并顺序 shared → native → backend → web；producer 先于 consumer；跨仓配对 PR。」 | `DEVELOPMENT-RULES.md:205` |
| 跨团队交付顺序 | 「契约 producer → consumer；native op → backend → web；不得让 consumer 先合并到未发布的契约之上。」 | 根 `CLAUDE.md:86` |
| workspace 产物顺序 | shared → editor → viewer → web；删除/改名 editor 导出后必须重建 viewer `dist` | 根 `CLAUDE.md:183`、`:288`；`TRUE-STACK-RUNBOOK…:54-57`、`:133-139`；`S5-PREREQ-LEDGER…:41` |
| 当前跨槽位阻断 | D-R12/D-R13/D-R14 26 条未裁决；1.92 回滚对不存在；release 缺 SBOM/签名/独立 QA；feature-manifest 6/39 fail；账本 full=0 | `docs/dispatch/2026-12-14/README.md:41-46` |
| Q-005 | `listed-blocked`（依赖 Q-001/Q-004）；CI 门/隔离栈/独立 runner 签收未完成 | registry `:7005-7026`；`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md` |

---

## 2. S1–S4 切片编排矩阵

> S1–S4 切片定义逐字/摘要来自 `ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md:75-87`；状态来自
> `S4-S5-GATE-MATRIX-2026-12-12.md:11-17`。S5/S6 列在同一 ADR 表内，一并登记以便衔接。

### 2.1 ADR-FT-08 切片与门（源）

| 切片 | 内容（ADR-FT-08） | 门/证据（ADR-FT-08） | 行号 |
|---|---|---|---|
| **S1 治理** | Owner 记录、CCB/X-40/X-41、冻结矩阵/README 口径 | 文档评审；不改代码 | L77 |
| **S2a 内部信封** | 删除内部 V1 命令信封/测试；V2 信封成为唯一设计 | shared build/test、freeze/bundle 检查；E1；不宣称 wire 变更 | L78 |
| **S2b 死代码** | 按 §5.1 清单删除 8 组安全死代码 | 调用图/测试/fixture 审计；E1 | L79 |
| **S2c OpenAPI** | 重新生成 `docs/api-specs/luban-rpc.json` | 输出与当前 1.92 源一致；review diff | L80 |
| **S3 v2-only 产品路线** | 硬切 v2 create/edit；web 接线 v2 output/region 消费；移除 v1 写 UI 分支；旧 v1 文档全文档只读；无 v2 路径工具禁用/fail-closed | 独立 AIRR；typecheck/lint/unit；真栈未执行须写“未执行”；能力账本降级 | L81 |
| **S4 v2 补齐** | Offset/Fillet/Chamfer/Slot/Pierce/Use/剪贴板/DXF；实体补齐 14/14；外部引用；solver/output/undo/feature-consume 后端启用/产品化/证据 | 每工具 AIRR + 单元/契约；真栈按 paired backend；output/undo 完成前不得宣称 v2-only 读/消费闭环 | L82 |
| **S5 配对与退役** | backend 1.92+ 发布；删除 V1 wire 方法/FeatureOps/字段；`LubanRpcInterface`；legacy read adapter 不在此切片删除 | breaking major 或登记窗口；E2/E3；release owner | L83 |
| **S6 证据** | VS-C0/SK/EX/TR/PS 与 v2 路线证据 | 独立 runner/QA；不得自证 | L84 |

开工门（`ADR-FT-08…:86-87`）：S2 可在 ADR 下开工但每个删除须审计；**S3 另立 AIRR 后开工**；**S4 每工具独立 AIRR**；**S5 需 paired backend 与 breaking/CCB**。

### 2.2 当前状态（S4-S5-GATE-MATRIX L11–17，逐项摘要）

| 切片 | 当前状态 | 编排含义（本计划） |
|---|---|---|
| S1 | DONE（治理文档） | 无 e2e。 |
| S2a/S2b/S2c | E1 静态（已于 S2/S3 记录） | 仅 E0/E1 门（shared build/test、freeze/bundle、OpenAPI review）；不排真栈 e2e。 |
| S3 | 静态/单元证据（`S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md`、`S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md`）；真栈/e2e 未执行 | 真栈 e2e 须等 paired backend + S4 后端 gates；由独立 runner/QA 执行（ADR-FT-08 L65、L81）。 |
| S4a | DONE（E1）；规划器 + 单测；工具保持禁用；真栈未执行 | E2/E3 不在 S4a 范围（工具未启用）。 |
| S4b | E1 IMPLEMENTED + E2 TEST-ONLY + E2/E3 PRODUCT PASS（source-mode + 1.94 local candidate artifact-layout）；live/QA/发布未完成 | 需在 Q-005 隔离 artifact-mode runner 下复跑并独立签收；不得以 source-mode/非隔离运行充当正式 E2/E3。 |
| S4c | PARTIAL（S4c-1 E1/default-off 已实现；E2/真栈/CCB/live 未完成；其余子项 BLOCKED） | 需 AIRR/CCB + paired backend；真栈 E2/E3 另行编排。 |
| S4d | BLOCKED（需新 op ADR + CCB + 配对 backend + native wrapper/ADR/ctest；真栈 E2/E3 必需） | 阻塞中；不编排执行。 |
| S4e | BLOCKED（文本/字体 Legal 未签；DWG 需 ODA/RealDWG；DXF 导出范围未裁决；仅排期不实现） | 仅门禁/合同测试可做；不接假入口；无真栈编排。 |
| S4f | BLOCKED（source-mode/candidate layout E2/E3/mirror/负例/零写已记；release artifact/QA 未完成；负例/稳定码/UI 手势缺） | 需发布产物 + 补齐负例 + 独立 QA；按 paired backend 真栈编排。 |
| S5 | BLOCKED（11 前置 0 MET；test-only pilot/Batch1 进度，非完成） | S5 配对/退役编排待 11 前置闭合；见 §4 e2e 迁移。 |

### 2.3 A0/ARB 待决对编排的影响

- R1-2/R1-3/R1-4 的 26 条决策（D-R12-1..8、D-R13-1..8、D-R14-1..10）**全部待决**（`R1-DECISION-STATUS-REGISTER-2026-12-14.md:24-34`）；三份 AIRR 均 Proposed/未批准（同文件 L42–44）。
- 因此 R1-2/R1-3/R1-4 的实现及其 e2e（零写/StandaloneDb/X-41/真栈 smoke）**不在可执行阶段**；
  其独立证据计划见 [`Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md`](./Q1-R1-INDEPENDENT-EVIDENCE-PLAN-2026-12-14.md)。

---

## 3. 跨仓配对顺序

### 3.1 规则源（逐字）

- `DEVELOPMENT-RULES.md:205`（P1-13，逐字）：
  > - 合并顺序 shared → native → backend → web；producer 先于 consumer；跨仓配对 PR。
- `DEVELOPMENT-RULES.md:88`（逐字）：
  > - P0 接口变更必须 bump 版本并做运行时兼容校验；shared → backend → web 同批次发布。
- 根 `CLAUDE.md:86`（逐字）：
  > - **跨团队交付顺序**：契约 producer → consumer；native op → backend → web；不得让 consumer 先合并到未发布的契约之上。
- 根 `CLAUDE.md:183`（逐字）：
  > - workspace 包同样是“源码 + 构建产物”双层：`packages/shared` 有 `dist/`、`packages/editor/*` 有 `lib/`、`packages/viewer` 有 `dist/`。上游包改动后必须按 **shared → editor → viewer → web** 顺序重建；删除/改名 editor 导出后不重建 viewer `dist` 会让 Vite 加载旧代码并导致整表工具注册失败。
- `ADR-FT-08…:41`（D-FT08-06，逐字节选）：
  > | **D-FT08-06** | **backend 配对与顺序**：私有 `luban-backend` 必须按 1.92+ 与 v2 gates 重建/发布，先 backend 后 web；公共仓只改生产者契约与 web/查看器；跨仓删除走 X 接口/CCB。 |
- `AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md:700-704`（配对/发布顺序，逐字节选）：
  > - **配对 PR**：shared（producer）→ 私有 backend（consumer + resolver）→ viewer（若需）→ web；
  >   构建/合并顺序 backend 先于 web，但**激活必须同一 train 原子切换**，不存在旧 web + 新 backend
  >   的可用窗口；无 shared-only 合并。
  > - **发布顺序**：不发布；若将来发布，shared → backend → web 同 train 原子切换；
  >   `LubanRpcInterface 1.1.0` 不受影响。

### 3.2 编排顺序（计划；未执行）

| 步骤 | 仓/层 | 动作 | 门/产出 | 状态 |
|---:|---|---|---|---|
| 1 | SP1/shared | 契约变更（producer）PR；bump `interfaceVersion`；freeze/bundle/OpenAPI/naming 同批（按各自 AIRR） | CI `unit` 契约门（`ci.yml:123-154`）；E0/E1 证据 | 计划（无执行；R1 决策待决） |
| 2 | SP2/native（若触 native op） | native op/接口变更先行于 backend 消费 | native 接口交付/provenance/握手（不写私有证据到公开仓） | 计划（S4d/S4f 未闭合） |
| 3 | SP3/backend（私有仓，配对） | 按 shared 新契约配对分支/artifact；`link:` 配对编译/构建 MS 产物 | 配对构建/定向测试（类别级）；不直接改私有仓（跨仓走 X 项） | 计划 |
| 4 | SP6/web | 消费 shared/editor/viewer 产物；按 **shared → editor → viewer → web** 顺序重建/构建 | web build/typecheck/unit；e2e spec 迁移/改写（不 skip） | 计划 |
| 5 | 隔离真栈 | 按 `Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md` §3（RUNBOOK）起隔离 compose project/端口/卷/seed/显式 Azurite endpoint；artifact-mode | 隔离/fresh DB、`workers=1/retries=0/fullyParallel=false` | 计划（**未排期**） |
| 6 | Q1/独立 runner | 执行 E2/E3（workspace 内 spec 或 R1 最小真栈 smoke） | 真实命令输出 + 证据记录（Q-006 schema；无 evidenceId 现在） | 计划（**未执行**） |
| 7 | QA/Q1 签收 | 复核并签收 `PASS`/`FAIL`/`BLOCKED`；红测试显式 | 签收记录；实现 Owner 不自证 | 计划（**未排期**） |

**跨仓 e2e 的配对约束**（计划）：
- 不得让 consumer（backend/web）先合并到未发布的契约之上（`CLAUDE.md:86`）；不得 shared-only 合并（R1-3 AIRR L702）。
- 生产激活需同 train 原子切换（R1-3 AIRR L700–704）；本计划不宣称任何 train/版本。
- 本仓（公开仓）只改生产者契约与 web/viewer；私有 backend 配对由私有仓 owner 在配对分支完成（`ADR-FT-08…:41`；`SLOT-Q1.md:53`）。

---

## 4. 场景与 seed / 负例映射

> 以下映射引用既有记录；**本计划未执行任何场景**。既有记录均标「非隔离/非独立 QA，不计正式 E2/E3」。

### 4.1 S5 e2e 迁移现状（盘点/处置）

- **原始基线（pilot 前）**：111 个 spec 含 `kind:'insertSketch'`（197 处调用）；4 处 `updateSketch`；10 个 spec 引用 `updateSketchConstraint`（其中 6 spec/18 处 kind 写）；17 个 `LEGACY WIRE REGRESSION` 中 15 个在 111 清单（`S5-E2E-V1-SEED-INVENTORY-2026-12-13.md:17-37`）。
- **当前树（Batch1 后）**：**105 spec/190 处 `insertSketch`**、**3 处 `updateSketch`**、`updateSketchConstraint` 6 spec/18 处 kind 写（19 spec 引用：6 kind 写 + 13 仅注释/名单/spy）；已迁移并 test-only green 6 spec（face-plane + Batch1 5）（`S5-BATCH1-E2E-2026-12-13.md:47-56`；`S5-PREREQ-LEDGER-2026-12-13.md:45`）。
- **处置分类（原始 111 基线）**：M（migrate-to-v2）=63；R（retire）=23；L（keep-legacy-test-only）=25；`cplane-point` 为 `updateSketch`-only M pilot 不在 111 内（`S5-E2E-V1-SEED-INVENTORY…:61-95`）。规则：一 spec 一个主处置；R 需 QA 确认替代覆盖；L 不是 skip（legacy 作业必须真实运行）；M 失败标 BLOCKED 不静默跳过；任何 R/L 不删 legacy 读适配器（X-41）（同上 L69–74）。
- **未迁移/BLOCKED**：其余 105 个 insertSketch spec、3 个 updateSketch 站点；`variables-ui` BLOCKED（legacy 草图尺寸标签/`getSketchRpc` 表达式路径；v2 变量-尺寸表达式传播未交付）（`S5-BATCH1-E2E-2026-12-13.md:45`；`S5-PREREQ-LEDGER…:45`）。

### 4.2 pilot / Batch1 场景记录（既有事实转录）

| 场景 | seed / 步骤 | 观察结果（记录自述） | 限定 | 来源 |
|---|---|---|---|---|
| plate 20×20 v2 矩形 + UI 拉伸 5 mm | v2 seed：`createSketchV2` + `applySketchEdit`；full-pin `RegionRefV2`；产品 `FeatureDialog` | 设计头 rev2；Region 面积 400 mm²；体积 1999.9999999999998（预期 2000）；树 sketch+extrude 状态 0 | 单次运行、非隔离栈/fresh DB、candidate gates operator 声明、非独立 QA | `S5-SEED-PILOT-E2E-2026-12-13.md:89-99` |
| 模型面草图 + v2 圆 replace + UI 拉伸 2 mm | 真实 viewport 顶面拾取；严格 frame；v2 replace（1 圆/2 约束）；产品 `FeatureDialog` | 面积 28.2743…；体积 2056.5468 vs 2056.5487（<1 mm³）；2 sketch + 2 extrude 状态 0 | 同上；面拓扑持久 `FaceRef` 身份未断言（§6 #3） | 同上 L101–110；L145–148 |
| push 后冷重开 | 两次 UI 拉伸持久化 `regionRefs[0]` deep-equal；push + 冷重开 | revision/designHash/frame/体积与 push 前一致；无 legacy `regions`/`regionIndex` | 树顺序非声明（§5.3）；单次运行 | 同上 L112–124 |
| transport spy | 页面 RPC 观测 | `insertSketch=0`、`updateSketch=0`、`updateSketchConstraint=0`；`createSketchV2=2`、`applySketchEdit=2`、`applyFeatureOp=2` | 只适用该 pilot spec，不代表其余 110 spec/全局 | 同上 L125–137 |
| Batch1 6 测试（`draft-ui`、`move-face-ui`、`mirror-face-ui`、`part-rename`×2、`chamfer-expression`） | v2 seed（`createSketchV2` + 一次 `applySketchEdit`）→ full-pin `RegionRefV2`；原产品断言保留 | 7 expected/7 passed/0 skipped/0 unexpected/0 flaky（含 auth setup）；总时长 6.0m | 单次运行、1.94 candidate artifact、既有 release 栈代理、非隔离/fresh DB、无独立 Q1/人类签字 | `S5-BATCH1-E2E-2026-12-13.md:16-35`、`:38-45`、`:58-74` |
| `draft-ui` 面拾取 | KI-2026-12-13-01：纯 Bottom 视图客户端拾取回退可能解析到平行顶面 | test-only 用 dev 观测面 `__lubanE2EExamples.readFaceHandles` + 公共 `resolveFaceRef` 取得 z=0 面；产品未修 | KI OPEN；test-only 规避不是产品行为 | `KNOWN-ISSUES-2026-12-13.md:7-20`；`S5-BATCH1-E2E…:41` |

### 4.3 零写 / 负例映射（计划）

| 场景/负例 | 归属切片 | 断言要点 | 状态/来源 |
|---|---|---|---|
| 读面零写（getSketchDesign/getSketchV2Output 等） | S4f / R1-3 | WS frame 捕获无写帧；事务/rebuild/revision 计数不变 | 计划（R1-3 §7 项 5，`AIRR-R1-3…:803-804`）；方法学 `apps/web/e2e/n3b-zero-write.spec.ts`（`WRITE_METHODS` 列表见 `:90-106` 附近） |
| preview 零写 | R1-3 / R1-2 | 无写帧、零 journal、不分配 stable ID；preview=commit 同 `planDigest` | 计划（R1-3 A5 `:66`、§7 项 5；R1-2 §7.2 `:920-925`） |
| 失败 edit 零写（解析拒收/stale base/幂等重放） | R1-3 / S4f | `result=FAIL/BLOCKED` + `redTestIds`；零 BIS/OpLog/NamedRecord/journal/undo frame；无 partial receipt | 计划（R1-3 §4.6 `:646-648`、§7 项 3 `:799`、项 5 `:803-804`） |
| idempotency replay 零写 | R1-2 / R1-3 | 同 key 同 payload 重放不写（返回原 receipt）；不同 payload 冲突 | 计划（R1-2 §6.3 #9 `:879`；R1-3 A5） |
| solver 冲突/过约束零写 | S4f | 公共码 `sketch/edit-batch-invalid`，error 暴露 `sketch/solve-overconstraint` 与 zero write；设计头与五组 ECSql 逐字不变 | 已有记录（candidate artifact-layout；非隔离/非独立 QA；`S4-S5-GATE-MATRIX…:31`） |
| output 原因/RegionRefV2 负例矩阵 | S4f | 6 语义 + 4 wire-shape 均 `ok:false` 且零 BIS/OpLog/NamedRecord/volume 变化 | 已有记录（candidate artifact-layout；非隔离/非独立 QA；`S4-S5-GATE-MATRIX…:32`） |
| mirror 正例+负例 | S4f | 负例 `sketch/relation-invalid` toast、zero applySketchEdit、500 mm³ unchanged | 已有记录（candidate artifact-layout；`S4-S5-GATE-MATRIX…:30`） |
| stale-revision 变体 | S4f | test-only off-group 变体覆盖；产品 ON profile 不可达/未证 | 已有记录（`S4-S5-GATE-MATRIX…:32`、`:40`） |
| S5 V1 seed 迁移回归 | S5 #11 | 迁移 spec 断言 V1 草图写计数为 0；保留体积/树/undo/push/冷重开断言 | 已有 test-only 记录（非正式 E2/E3；`S5-BATCH1-E2E…`、`S5-SEED-PILOT-E2E…`） |

### 4.4 编排映射（计划；S1–S4 × 场景）

| 切片 | 目标 e2e 场景（计划） | seed/依赖 | 负例/零写 | 真栈门 | 当前状态 |
|---|---|---|---|---|---|
| S1 | 无 e2e | — | — | — | 文档 |
| S2a/S2b/S2c | E0/E1 only | shared build/test、freeze/bundle、OpenAPI review | — | — | 静态（E1） |
| S3 | v2-only 路由 UI/读面；旧 v1 文档只读/写入口 fail-closed；工具禁用/fail-closed | v2 seed；paired backend | 写入口 fail-closed 零发送/零 RPC/零 applyOp（`S5-PREREQ-LEDGER…:63-67` 静态事实） | 隔离栈 + paired backend | 静态/单元；**真栈未执行** |
| S4a | 规划器 E1（工具禁用） | 单测 | — | 不在 S4a | DONE(E1) |
| S4b | Midline + translation-only Transform（产品 E2/E3）；live/QA 待做 | 1.93/1.94 配对；v2 spec | 零长 Midline 失败零写；负例重算 | 隔离 artifact-mode 复跑 + QA | source-mode/candidate layout 已记；**隔离/QA 未执行** |
| S4c | offset/slotWidth/实体扩展（待 AIRR/CCB） | 待 paired backend | 待 S4c AIRR | 需真栈 E2/E3 | PARTIAL/BLOCKED |
| S4d | external refs/Use/Pierce/INTERSECTED | 待 ADR/CCB/native | 待 S4d AIRR | 真栈 E2/E3 必需 | BLOCKED |
| S4e | 格式/导入导出（Legal） | 许可决定 | 仅门禁/合同测试 | 不接假入口 | BLOCKED |
| S4f | output/undo/负例补齐/稳定码 | 私有 paired backend + 发布产物 | 10-cell + solver 冲突零写 + stale 变体（已记）/余缺 | 隔离 release artifact-mode + QA | BLOCKED（source-mode/layout 已记） |
| S5 | V1 wire 退役 + e2e seed 迁移/退役 | 2.0/窗口产物 + 回滚对 | 不得用 skip/fixpoint 掩盖；legacy 作业真实运行 | 隔离 artifact-mode + QA | BLOCKED（11 前置 0 MET） |

---

## 5. 资源与角色前置（不写日期/不写排期承诺；全部标「未排期」）

| 前置项 | 需要什么 | 当前状态 | 来源 |
|---|---|---|---|
| 独立 runner | Q1 或 Owner 指定的独立 runner（不得是实现 Owner） | **未排期** | registry Q-007 `:7069`；模板 L24–25 |
| 真栈资源 | Docker daemon、隔离 compose project/端口/卷/seed/Azurite endpoint、MS 宿主进程、浏览器 runner | **未排期** | RUNBOOK L35–41；Q-005 `:7021` |
| Q-005 实现 | 隔离 runner 规格落地 + CI 门接线 + 独立签收 | **未实现/未接线**（计划见 Q-005 文档） | registry `:7005-7026`；`Q1-TRUE-STACK-CI-GATE-PLAN…` |
| Owner 授权 | 在 G0/G1/G2/Stage 1 现状下授权 E2/E3 子集或归入 G1/G2 工作 | **未见本批授权** | RUNBOOK L35–36 |
| AIRR/ADR 与 CCB | R1 26 条决策（D-R12/13/14）全部待决；三份 AIRR Proposed；S4 各工具 AIRR；S5 breaking/CCB | 全待决/未批准 | `R1-DECISION-STATUS-REGISTER…:24-44`；`ADR-FT-08…:86-87`；`docs/dispatch/2026-12-14/README.md:43` |
| 配对后端产物 | 私有 backend 2.0/窗口产物、1.92 回滚对、release manifest/provenance | **不存在/NOT MET** | `S5-PREREQ-LEDGER…:35`、`:44`；`dispatch README:44` |
| test-owner 处置批准 | 逐 spec 处置（M/R/L）由 QA/owner 批准；v2 seed helper 验证 | **未批准**（pilot/Batch1 只是进度） | `S5-PREREQ-LEDGER…:45`；`S5-E2E-V1-SEED-INVENTORY…:61-74` |
| 角色（不写人名） | Owner/模块 owner（授权/裁决）；SP3 backend owner（配对产物）；SP6 web test owners（spec 处置）；Q1/独立 runner（执行）；QA/Q1（签收）；Release owner（发布门） | 角色在案；**分派/排期未发生** | `SLOT-Q1.md:52`；`PROJECT-TEAM-ASSIGNMENT…:252`、`:292` |

> 本文件**不写**日期、工期或排期承诺；「未排期」为现状事实（registry Q-007 notes `:7069`）。

---

## 6. 阻断与未执行

**阻断（现状）**：
1. **Q-005 未实现**（CI 门/隔离 runner/独立签收未完成）→ Q-007 依赖不满足（registry Q-007 `dependencies:"Q-005"` `:7063`）。
2. **S1–S3 未闭合到可编排真栈的程度**：S3 仅静态/单元；S4b/c/d/e/f 未闭合；S5 BLOCKED（`S4-S5-GATE-MATRIX…:11-17`）。
3. **S5 11 项前置 0 MET**（`S5-PREREQ-LEDGER…:28-29`）。
4. **R1 26 条决策全待决**（`R1-DECISION-STATUS-REGISTER…:24-34`）；三份 AIRR 未批准。
5. **独立 runner / 真栈资源未排期**（registry `:7021`、`:7069`、`:6877`）。
6. **配对 backend 产物/回滚对缺失**（`S5-PREREQ-LEDGER…:35`、`:44`）；native provenance pin 缺失（`:38`）。
7. **known-red**：feature-manifest 6/39 fail（`docs/dispatch/2026-12-14/README.md:45`）；KI-2026-12-13-01 OPEN（`KNOWN-ISSUES…:7-20`）。

**未执行清单（如实）**：
- 未执行任何 e2e/真栈/构建/测试；未启动隔离栈；未运行 `verify-stack`/`release-gate`/CI。
- 未按本计划编排/执行任何 S1–S4 场景；未生成/登记任何 evidenceId 或 E2/E3 签收。
- 未排期独立 runner/资源；未写日期/人名；未修改产品/测试/脚本/CI/模板/RUNBOOK；未运行 git；未 commit/push。

### 6.1 关闭/重开判据（角色/动作；不写日期）

> 对齐 registry Q-007 `phase1Status:"listed-blocked"`（`:7066`）：以下只定义**关闭/重开条件**，不写日期、
> 不写排期承诺、不代表当前已关闭；关闭仅表示对应编排/门按证据达成，不改变 Gate/能力状态。

| 判据项 | 关闭条件（角色/动作） | 重开/保持阻塞条件 |
|---|---|---|
| Q-005 依赖 | Q-005 的 CI 门/隔离 runner/独立签收按 Q-005 §6.1 关闭 | Q-005 回退、门失效或签收撤回 → 保持阻塞/重开编排 |
| S1–S4 切片闭合 | 各切片 owner按各自 AIRR/ADR 与 CCB/ARB/Legal 门关闭；paired backend 与真栈证据齐备 | 切片重开、决策撤回、配对产物失效 → 重开对应编排行 |
| 资源与独立 runner | Owner/模块 owner 指定独立 runner 并确认隔离栈资源；Q1/独立 runner 执行；QA/Q1 签收 | 资源撤销、未排期、实现 Owner 自证 → 保持阻塞 |
| e2e 执行与红测试 | 按 §3/§4 编排执行；`redTestIds` 显式；证据记录登记（Q-006 schema） | FAIL/BLOCKED、未执行、红测试未登记、非隔离/非独立 QA → 保持阻塞或重开 |
| 排期与文档 | Q1 按证据更新编排与状态；角色/动作明确、不写日期 | 出现排期承诺/伪造证据/未授权 → 重开并纠正 |
| 证据失效 | 以新 evidenceId 重跑并追加台账；旧记录保留 | 依赖回归、环境/契约变化、签收撤回 → 重开 |

---

## 7. 不宣称清单

- 不宣称任何排期承诺/日期/工期；不宣称独立 runner 或真栈资源已排期/已指定。
- 不宣称 Q-005/Q-007/S1–S4/S5 已完成、已开工或已批准；不宣称任何 e2e 已按本计划执行或通过。
- 不宣称既有 source-mode/candidate artifact-layout/非隔离运行是正式 E2/E3、隔离栈/fresh DB 或 release artifact-mode 证据。
- 不宣称 S5 #11 迁移完成、V1 wire 已删除、`variables-ui` 已迁移、KI-2026-12-13-01 已修复。
- 不宣称任何能力 `supported`/`full`、`full=0` 变化、Gate/Stage/Release 变化；不包含私有源码、私有路径、密钥、native 构建证据或客户数据。

---

## 8. 关联任务与验收对照（Q-007）

> registry `phase1-task-registry.json:7053-7073`：title「跨仓 e2e 编排/排期」；`dependencies:"Q-005"`；
> `acceptance:"e2e 计划；S1–S4 编排；资源/排期"`；`evidenceLevel:"E2/E3"`；`phase1Status:"listed-blocked"`；
> `gate:"S4/G3+"`；notes「阻塞：Q-005、S1–S3 未完成；不写排期承诺；独立 runner 未排期。」

| 验收点（registry 原文） | 本文对应章节 | 结论 |
|---|---|---|
| 「e2e 计划」 | §2（切片编排）、§3（跨仓顺序/步骤）、§4（场景与 seed/负例映射） | **计划已登记（E0）**；未执行 |
| 「S1–S4 编排」 | §2.1–§2.3（S1–S4 逐切片 + 状态 + 配对约束） | **编排矩阵已登记**；S1–S3/S4 未闭合，未执行 |
| 「资源/排期」 | §5（资源与角色前置，全部标「未排期」）；§6 | **前置已登记；未排期（不写排期承诺/日期）** |
| notes「阻塞：Q-005、S1–S3 未完成；不写排期承诺；独立 runner 未排期。」 | §5、§6、§7 | 满足（如实登记阻塞/未排期） |
