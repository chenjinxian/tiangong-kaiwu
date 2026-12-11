# AIRR — P1-A 证据与规模：W0-A/W0-B、真栈、Oracle、200/1000

- 标题：P1-A 证据体系与规模验证（Onshape 1:1 证据、真栈 e2e、几何/草图 oracle、
  失败/undo/冷开、200/1000 性能、CI/发布证据）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S8；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：全部 145 行（尤其 `E3/E4/E5/E6` 证据等级）
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`docs/parity/`、`scripts/parity/`、`luban-cad/apps/web/e2e/`、
  私有 `luban-backend/modeling-server`（仓外）；`shared/editor/viewer` 预期不改
- 是否需要 ADR：**否（流程/证据工具）**，但若新增证据 RPC/持久 schema、CI 发布门
  或性能预算影响产品行为，需实现级 ADR/Owner 批准。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 定义证据体系，不证明任何功能完成。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的功能/UI/阶段宣称必须有可复核证据；当前面：

- 能力账本 126 行（full=0/partial=73/gated=49/blocked 4）；feature 21/21 partial；
- 证据覆盖仅 11/126（2026-11-30 快照）；多数行仍是“契约存在、组合未审计”；
- Onshape live 证据分散/私有；W0-A 70 行中 5 `reviewed` / 65 `not-collected`
  （accepted=0）；W0-B 53 行未采集；
- 真栈 e2e 有局部证据（sketch v2/output/RPC v2/feature），但无全家族矩阵；
- 无 200/1000 特征/大草图 p50/p95；无 release 证据；
- 状态口径易混（运行时 UI full vs 账本 full vs AML）。

**目标**：建立 P1-A 证据体系：

1. **W0-A/W0-B**：Onshape live 1:1 证据按矩阵行采集/复核/接受；
2. **真栈 e2e**：真实 web + MS + iModel + native，按家族/矩阵行；
3. **几何/草图 oracle**：逐 body volume/centroid/bbox/实体数、草图 DOF/status、
   region/约束；
4. **失败/undo/冷开**：零写、失败 receipt、undo/redo、push/reopen、冷开；
5. **规模/性能**：200/1000 特征、1k 实体/5k 约束、p50/p95、内存、取消；
6. **CI/发布证据**：可复现、artifact/provenance、nightly/PR gate；
7. **证据治理**：证据版本/过期/supersede、公私边界、账本同步、无假 full；
8. **可复核**：每行 `F` 必须 E0–E5（+E3/E4/E6），无证据不标。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| E1 | 矩阵 145 行有证据计划/状态；`F` 行有 E0–E5（UI E3、几何 E4、性能 E6）；无空证据 | E0/E1 |
| E2 | W0-A 70 行 + W0-B 特征行 `accepted` 或 `blocked-evidence`；原始证据私有、公共脱敏 | E3 |
| E3 | 真栈 e2e：每 P1-A 家族至少 1 条（创建/编辑/失败/持久化）；真实 web+MS+iModel+native | E2 |
| E4 | 几何/草图 oracle：逐 body volume/centroid/bbox/实体数、草图 DOF/status/region/约束；容差按 STATUS-DEFINITIONS | E4 |
| E5 | 失败零写/undo/redo/push/冷开：每家族失败/回退/重开证据 | E5 |
| E6 | 200/1000 特征、1k/5k 草图 p50/p95、内存、取消；机器/fixture/seed 可复现 | E6 |
| E7 | CI/发布：PR gate/nightly、artifact/provenance、verify-stack、无假绿 | E0/E2 |
| E8 | 证据治理：版本/过期/supersede、公私边界、账本/矩阵同步；无假 full | E0 |
| E9 | 任何“完成/发布/Gate”宣称有对应证据与 Owner/ARB 签字；否则不宣称 | E0 |

**S8 边界**：本 AIRR 是证据/规模体系，不是功能实现；它不改变产品行为，不替代
AIRR/ADR/Gate；它定义“如何证明”。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

- W0-A/W0-B 的证据类型/状态/ID/脱敏指针以
  `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md` 为准；
- Onshape live 是唯一规范源；Help 补充；FreeCAD 不作证据；
- 每行 `accepted` 需第二人复核；无法采集登记 `blocked-evidence`；
- 原始 DOM/截图/DXF/质量属性留私有仓；公共仓只留脱敏指针/摘要。

### 1.4 非目标

- 不实现功能/UI；不改变产品代码；不替代 Gate/Stage/release 决策。
- 不定义 Onshape 功能语义（W0/矩阵负责）；不把 FreeCAD/单测当完成证据。
- 不承诺具体性能数字；PB-SK/AT-12 仍 Pending。
- 不发布；不宣称 P1-A/Phase 1/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| docs/parity | 状态/账本/矩阵 | `STATUS-DEFINITIONS.md`、`capability-ledger.json`、`phase1-parity-matrix.json`、W0-A checklist | `docs/parity/` | 复用/扩展 |
| scripts/parity | 生成/校验/批处理 | build/verify matrix、W0-A checklist、capability ledger、public catalog、run-batch | `scripts/parity/` | 复用/扩展 |
| apps/web/e2e | 真栈 e2e | Playwright specs、examples/live、corpus batch、sketch v2/RPC v2 | `luban-cad/apps/web/e2e/` | 复用/扩展 |
| 私有 modeling-server | 真栈/MS/native | MS host、worker、native、changeset | 仓外私有 | 复用 |
| itwinjs-core | StandaloneDb/事务 | StandaloneDb、BriefcaseTxns | `itwinjs-core/` | 复用 |
| imodelhub-services | changeset/version | Hub images | GHCR | 复用 |
| FreeCAD | 参考（非证据） | 算法/交互 | `D:\Github\FreeCAD` | 不作证据 |
| Onshape live | 规范/证据 | live/DOM/截图/行为/质量属性 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 状态口径 | `STATUS-DEFINITIONS.md` | 高 | **复用** | full/partial/gated/blocked、容差、升降级、fail-closed | MIT |
| 能力账本 | `capability-ledger.json`/verify | 高 | **复用/扩展** | 126 行/生成/校验；P1-A 矩阵补充 | MIT |
| 规划矩阵 | `phase1-parity-matrix.json`/build/verify | 高 | **复用** | 145 行/计数/owner/1:1 metadata | MIT |
| W0-A | checklist generator/矩阵 JSON | 高 | **复用** | 70 行状态随 JSON | MIT |
| 真栈 e2e | Playwright/examples/live/corpus batch | 中-高 | **扩展** | 家族矩阵/失败/冷开/规模 | MIT |
| 几何 oracle | volume/centroid/bbox、mass properties | 中 | **扩展** | 逐 body 配对/容差/草图 DOF | MIT |
| 性能 | PB-SK/AT-12（Pending） | 低 | **待 Owner 批准** | 不写具体数字/机器/fixture | 自研 |
| CI/发布 | PR gate/nightly/verify-stack | 中 | **扩展** | 可复现/artifact/provenance | MIT |
| 参考实现 | FreeCAD | 不适用 | **不作证据** | 只作实现参考 | LGPL/需 Legal |

### 3.2 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S8-01 | 证据计划/矩阵/W0-A/W0-B 状态机；每行 pointer/状态 | 矩阵/W0 | E1/E2/E8 |
| S8-02 | 真栈 e2e 家族矩阵：每 P1-A 家族创建/编辑/失败/持久化 | 家族 AIRR | E3 |
| S8-03 | 几何/草图 oracle：volume/centroid/bbox/实体数/DOF/region/约束 | S4/S5 | E4 |
| S8-04 | 失败/undo/冷开：零写/receipt/undo/redo/push/reopen | S1..S7 | E5 |
| S8-05 | 规模/性能：200/1000 特征、1k/5k 草图、内存/取消 | S2/S3/S4 | E6 |
| S8-06 | CI/发布证据：PR/nightly、artifact/provenance、verify-stack | S8-02..05 | E7 |
| S8-07 | 证据治理：版本/过期/supersede、公私边界、账本同步 | S8-01 | E8 |
| S8-08 | 宣称门：完成/发布/Gate 证据/签字模板；无证据不宣称 | 全部 | E9 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| docs/parity | 矩阵/账本/W0/证据计划 | 无 | 无 | verify 脚本 | 文档 |
| scripts/parity | 生成/校验/e2e runner | 无 | 无 | 自测 | 工具 |
| apps/web/e2e | 真栈 specs/fixtures | 无 | 无 | Playwright | 测试 |
| modeling-server | 真栈/MS/native | 无 | 无 | 私有全量 | 私有 |
| shared/editor/viewer | 预期无改动 | 无 | 无 | 回归 | 不涉及 |
| itwinjs-core | StandaloneDb/事务 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | changeset/version | 无 | 无 | 回归 | 不涉及 |

- **公私边界**：公共仓只放脱敏矩阵/证据计划/脚本；原始 live/截图/DXF/私有 oracle
  留私有仓。
- **发布**：本 AIRR 不发布；证据体系是发布/Gate 的前置工具。

---

## 5. 数据/事务/安全

- **数据**：证据 ID/状态/指针；矩阵 JSON 是规划；能力账本是状态；原始证据私有。
- **schema/迁移**：证据格式/版本；旧证据 supersede；不写模型数据。
- **事务**：证据工具只读/生成；不改产品事务；e2e 使用隔离栈/独立项目。
- **安全/边界**：脱敏、无密钥/账号/私有路径；live 限流/权限；公共仓禁止原始证据。
- **P0 例外**：不申请新例外。

---

## 6. 性能与规模

- 200/1000 特征冷开/编辑/rebuild；1k 实体/5k 约束草图；worker/取消/内存；p50/p95。
- 机器/fixture/seed/阈值需 Owner 批准（PB-SK/AT-12）；本 AIRR 不写数字。
- 证据可复现：固定镜像/commit/digest/fixture/seed；隔离栈；live 未触碰。
- CI：PR gate + nightly；artifact/provenance；失败可诊断；无假绿。

---

## 7. 测试证据（元证据）

- **矩阵/账本校验**：145 行/126 行、计数、ID 唯一、状态/证据枚举、sourceHash；
  W0-A 70 行状态（reviewed=5 / not-collected=65）；W0-B 特征行；无假 full。
- **真栈**：家族矩阵、失败零写、undo/redo、push/reopen、冷开；隔离栈。
- **Oracle**：逐 body volume/centroid/bbox/实体数；草图 DOF/status/region/约束；
  容差按 STATUS-DEFINITIONS。
- **性能**：200/1000、1k/5k；p50/p95/内存/取消；机器/fixture/seed 记录。
- **CI/发布**：PR/nightly、verify-stack、artifact/provenance、无假绿。
- **证据治理**：过期/supersede/复核/公私边界。

---

## 8. 回滚与发布

- **回滚方式**：证据/矩阵/checklist 版本化；错误证据 supersede；不改产品数据。
- **数据迁移回滚**：无模型 schema；证据文件可重建。
- **产物/provenance**：矩阵/账本/runner commit；真栈镜像/HEAD/digest；私有证据指针。
- **兼容窗口**：旧证据保留；新证据覆盖需 supersede 记录。
- **发布门**：本 AIRR 不发布；发布仍需 release owner + 完整证据 + Legal/Gate。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A/W0-B 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**不需要**（流程/证据工具）；若新增 RPC/schema/CI 发布门，另立 ADR。
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. W0-A/W0-B 证据 owner/复核人/节奏；live 访问/限流。
2. 真栈家族矩阵范围/隔离栈/CI runner。
3. 几何/草图 oracle 的容差/质量属性/DOF 来源。
4. 200/1000、1k/5k 的性能预算/机器/fixture/seed（Owner 批准）。
5. CI PR gate/nightly、artifact/provenance、发布门。
6. 证据过期/supersede/账本同步/公共脱敏。
7. “完成/发布/Gate”宣称模板与签字流程。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实施；不宣称任何功能/UI 完成。
- 不宣称 W0-A/W0-B 已采集；W0-A 70 行仅 5 `reviewed`、65 `not-collected`，
  accepted=0；W0-B 53 行未采集。
- 不宣称 200/1000 性能达标；PB-SK/AT-12 仍 Pending。
- 不宣称 FreeCAD 行为是证据/规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
