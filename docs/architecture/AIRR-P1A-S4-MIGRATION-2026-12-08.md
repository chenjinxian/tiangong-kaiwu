# AIRR — P1-A S4 草图迁移子域（v1→v2 双读 / legacySolvedSnapshot / 旧 fixture / 回滚）

- 标题：P1-A S4 草图迁移（v1 只读双读、paramsVersion 写者门、
  legacySolvedSnapshot、映射/未解析、旧 fixture、迁移报告/回滚）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-G11` v2 design/persist/edit batch（迁移/持久化部分）、S4
  父 AIRR D8（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  私有 `luban-backend/modeling-server`（仓外）；`viewer`/`editor`/
  `itwinjs-core`/`imodel-native` 预期不改
- 是否需要 ADR：**是（迁移分类器/证据、legacySolvedSnapshot 保留/GC、
  paramsVersion 写者门、旧 fixture、迁移报告/回滚）**。ADR-MAP-15（草图实现/
  迁移）已 Owner 2026-12-06 批准方向；本 AIRR 只评审 **S4 迁移实现就绪性**；
  迁移评审 + 旧 fixture 仍待（实施门）。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。迁移是 XJ 内部兼容能力，无 Onshape live 规范；
> 以 ADR-MAP-15/CH-S3-05/旧 fixture 为准；不得把 FreeCAD 的迁移/默认当规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。
> **Owner 2026-12-08（Batch 1）**：legacySolvedSnapshot **保留 + 上限 +
> 压缩/GC**；GC 后保留 hash/migrationId 证明；上限数值待定。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **不适用** | v1 无 conic/slot kind；旧文档中的组合几何/未知 kind 保持只读，不自动映射为新 conic kind 或 slot relation，必要时 `legacy-unresolved`/`sketch/unsupported-legacy-kind` fail-closed。 |
| D-R2 Text in-scope + glyph/font provider | **不适用** | v1 无 glyph provider；旧 text 只读，不因新 provider 回写字形/轮廓；provider 归 S4-ENTITIES。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **不适用** | v1 无 relation；旧独立副本只读保真，不自动升级为 relation-owned 实例，也不重写其 ID。 |
| D-R4 auto-driven + 提示/回执 | **不适用** | v1 driven/driving 只读，不自动翻转；auto-driven 只作用于 v2 新写入。 |
| D-R11 Intersection/Quadrant 新 kind | **不适用** | v1 无这两种约束 kind；未知约束按 `sketch/unknown-constraint-kind`/`sketch/unsupported-legacy-kind`/`legacy-unresolved` fail-closed，不猜测映射。 |
| D-R12 G1 现在 / G2-G3 能力门 | **不适用** | v1 无 G2/G3 连续性；旧文档只读，能力门只作用于 v2/新写入。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **核心适用** | legacySolvedSnapshot 保留用于回滚/审计，并设 Owner 上限、压缩/GC，禁止无限增长（B-15-12）；GC 后保留 hash/migrationId/sourceParamsHash 证明；上限/窗口数值仍待 Owner；不做 schema downgrade。S4M-03/S4M-06/S4M-07 与 S4M-A3/A9 更新。失败：无 provenance/hash 不迁移，重复迁移幂等。 |

**证据状态（2026-12-08）**：本 AIRR 相关 SK-G11（迁移部分）为
`not-collected`；全局 145 行为 `reviewed=5` / `not-collected=140` /
`accepted=0`，`acceptanceStatus` 仍 `not-started`。Known gaps 仍开放：
K error/undo、C13 invalid/high rho、C20 expression/exact font。迁移证据仍以
ADR-MAP-15/旧 fixture/私有受控证据为准；未 accepted 不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

v1 草图（5 实体/19 约束、局部 int、solved 混存）必须可读且不得污染 v2 设计
事实；当前产品面：

- shared 已有 `parseSketchDefinitionV2`、v1/v2 dual-read、paramsVersion 1/2、
  `sketch/legacy-solved-field`/`legacy-unresolved`/`high-version` 等码；
- v1 只读兼容；v2 默认 off；v2 全家族 parser/validators 部分；
- 迁移分类器/证据/旧 fixture/迁移报告/回滚未完成；
- ADR-MAP-15 已批准方向，但迁移评审 + 旧 fixture 仍待；
- B-15-04 私有 backend 证据不可核验；B-15-12 legacySolvedSnapshot 保留/GC
  未定义；
- 能力账本 SK-G11 S；无 full。

**目标**：把迁移推进为 P1-A 可验收能力：

1. **v1 双读/只读**：无 paramsVersion/1 的草图可读；不得直接写 v2；旧字段
   （int ID/region index/area/solved 坐标）只读；
2. **paramsVersion 写者门**：文档级 + 行级；新写 2；1 只读；未知高版本
   fail-closed/零写；capability handshake；
3. **legacySolvedSnapshot**：旧数值整体归类只读快照；不进入 v2 design params；
   `nominalSource`/`migrationId`/`sourceParamsHash`/`migratedAt` 证据；
4. **映射/未解析**：5 实体/19 约束 → 13 实体/16 约束/10 尺寸；稳定 ID；
   legacyIdMap；破坏性编辑/split/merge/cross-sketch/area reorder/无
   preMigrationHash → `legacy-unresolved`，要求用户重选，不猜测；
5. **旧 fixture**：5 实体/19 约束/arc side/spline/external refs/region index/
   旧 solved 坐标；dual-read/legacy-unresolved/无静默重定向；
6. **迁移报告/回滚**：只有 mapped 写 v2；未解析只读；迁移报告/回放/审计；
   回滚保留 legacy reader/v2 只读/不做 schema downgrade；
7. **证据**：私有过期 fixture/证据指针；无私有路径入公共仓。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4M-A1 | v1 双读/只读：5 实体/19 约束/arc side/spline/external/region index/旧 solved；不直接写 v2 | E0/E1/E2 |
| S4M-A2 | paramsVersion 1/2/未知高版本；文档+行级；新写 2；高版本零写；handshake | E0/E1/E2 |
| S4M-A3 | legacySolvedSnapshot：整体只读/不进入 v2/nominalSource/migrationId/sourceParamsHash/migratedAt | E0/E1/E2 |
| S4M-A4 | 映射：实体/约束/尺寸/外部引用/Region；稳定 ID；legacyIdMap；round-trip | E0/E1/E2 |
| S4M-A5 | 未解析：破坏性编辑/split/merge/cross-sketch/area reorder/无 hash/歧义 → legacy-unresolved；不猜测 | E0/E1/E2 |
| S4M-A6 | 迁移报告/回放/审计；只有 mapped 写 v2；失败零写；不批量改写 | E0/E1/E2 |
| S4M-A7 | 旧 fixture：dual-read/legacy-unresolved/无静默重定向/无 area fallback | E0/E1/E2 |
| S4M-A8 | 回滚：legacy reader/v2 只读/不 downgrade/不展开为 int-area | E0/E1/E2 |
| S4M-A9 | 冷开/replay/重复迁移/幂等/migrationId/hash；失败 fail-closed | E0/E1/E2 |
| S4M-A10 | UI：迁移提示/重选/报告/只读状态；不假成功 | E2/E3 |
| S4M-A11 | 性能：大草图/多旧 fixture 迁移/冷开；私有过期证据可核验 | E6/私有 |

**S4 迁移边界**：本 AIRR 覆盖 v1→v2 读取/迁移/回滚；**v2 输出/Region** 归
S4-output；**实体/约束/尺寸/编辑/诊断/外部引用**归各自子 AIRR；**文档级
paramsVersion/版本列车** 消费 ADR-MAP-15/S6；**装配/配置迁移**不在本 AIRR。

### 1.3 Onshape 1:1 证据

迁移是 XJ 内部兼容，无 Onshape live 规范；本 AIRR 证据为：

- ADR-MAP-15 迁移规则/CH-S3-05/旧 fixture；
- 私有 backend 受控证据指针（B-15-04）；
- 旧文档冷开/迁移报告/回滚演练；
- 不得以 FreeCAD 迁移/默认补洞。

### 1.4 非目标

- 不实现 v2 全家族输出/Region 或特征；不实现文档版本列车/S6 全量。
- 不把 v1 旧值声称为 authored；不把 solved 写入 v2 design params。
- 不做 schema downgrade；不批量改写旧文档；不静默迁移。
- 不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | v1/v2 parser/dual-read/迁移码 | `parseSketchDefinitionV2`/legacy codes/nominalSource/migration | `packages/shared/src/modeling/sketch-ir.ts` | 复用 |
| 私有 modeling-server | legacy reader/迁移服务 | getSketch/updateSketch/insertSketch；migration partial | 仓外私有 | 扩展/证据 |
| 私有 modeling-server | 旧 fixture | 私有仓 | 仓外私有 | 受控证据 |
| luban-cad/apps/web | 迁移提示/重选/报告 | partial | `apps/web/src/modules/part-studio/` | 扩展 |
| luban-cad/packages/viewer | 只读显示 | 装饰件 | `packages/viewer/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D） |
| FreeCAD | 参考 | 无迁移等价 | `D:\Github\FreeCAD` | **仅几何参考** |
| Onshape live | — | 内部兼容无规范 | — | 不适用 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| v1 dual-read | shared 已有 | 高 | **复用** | parser/legacy codes | MIT/自研 |
| paramsVersion/写者门 | shared/ADR-15 | 中 | **复用/扩展** | 1/2/high/handshake | MIT/自研 |
| legacySolvedSnapshot | 字段已有 | 中 | **扩展/证据** | 只读/不进入 v2 | 自研 |
| 映射/未解析 | 分类器 partial | 中 | **新建/扩展** | 证据/重选/无猜测 | 自研 |
| 旧 fixture | 私有仓 | 中 | **受控证据** | 只读/不写路径 | 私有 |
| 迁移报告/回滚 | partial | 低-中 | **新建** | 审计/回放/只读 | 自研 |
| 参考实现 | FreeCAD | 无 | **不适用** | 无迁移等价 | 不适用 |

### 3.2 迁移矩阵（ADR-MAP-15 规则）

| 项 | 规则 | 失败/边界 |
|---|---|---|
| v1 读取 | 5 实体/19 约束/局部 int/region index/solved 混存；只读 | 不得直接写 v2 |
| paramsVersion | 1 只读；2 新写；未知高版本拒绝；文档+行级 | 高版本零写 |
| legacySolvedSnapshot | 整体只读；nominalSource 标注；不进入 v2 | 无 provenance 不迁移 |
| 映射 | 稳定 ID；legacyIdMap；实体/约束/尺寸/外部/Region | 歧义 → unresolved |
| 未解析 | 破坏性编辑/split-merge/cross-sketch/area reorder/无 hash | 用户重选；不猜测 |
| 报告/回滚 | 只有 mapped 写 v2；报告/回放/审计；legacy reader | 不 downgrade/不批量 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4M-01 | v1 dual-read/只读/旧字段 | S1/S4-output | S4M-A1 |
| S4M-02 | paramsVersion 写者门/handshake/high-version | ADR-15/S6 | S4M-A2 |
| S4M-03 | legacySolvedSnapshot/provenance/不进入 v2 | S1/S3 | S4M-A3 |
| S4M-04 | 映射/legacyIdMap/round-trip | S1 | S4M-A4 |
| S4M-05 | 未解析分类器/证据/重选 | S1/S4-output | S4M-A5 |
| S4M-06 | 迁移报告/回滚/审计/幂等 | S2/S6 | S4M-A6/A8/A9 |
| S4M-07 | 旧 fixture/私有证据 | 私有仓 | S4M-A7/A11 |
| S4M-08 | UI 迁移提示/重选/报告 | S7 | S4M-A10 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | dual-read/paramsVersion/migration 类型；RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 迁移提示/重选/报告/只读 | 无 | 无 | 单测 + 真栈 + 私有 fixture | 同批 |
| viewer | 只读显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | legacy reader/迁移服务/报告 | paramsVersion/migration schema；ADR | 无 native | StandaloneDb + 私有 fixture | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 版本/权限（消费） | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 只读；v2 新写；旧 fixture；不批量改写；无 downgrade。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + 迁移评审/旧 fixture/
  私有证据/回滚演练。

---

## 5. 数据/事务/安全

- **数据事实源**：v2 `SketchDefinitionV2` 是设计事实；v1 `Sketch.params` 只读
  兼容；solved 坐标不进入 v2；
- **legacySolvedSnapshot（Owner 2026-12-08 已定）**：整体分类/只读/provenance；
  **保留 + 上限 + 压缩/GC**；GC 后保留 hash/migrationId/sourceParamsHash 证明；
  上限数值/窗口待 Owner/Legal；不得无限增长（B-15-12）。
- **迁移写入**：只有 mapped 写 v2；未解析保留只读并重选；失败零写；不批量；
  migrationId/sourceParamsHash/migratedAt/designHash/审计。
- **事务**：迁移是一批显式操作；preview/只读路径零写；undo/回滚/冷开；
  重复迁移幂等；高版本零写。
- **身份/权限**：S1 稳定 ID/legacyIdMap；写租约/ACL/审计；私有证据不外泄。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 大草图/多旧 fixture 迁移/冷开；p50/p95/内存/取消；数值待 Owner。
- 迁移提示/只读状态/报告；无视觉基线要求（内部流程）。
- 迁移/解析 O(n)；不阻塞事件循环；可取消/回滚。

---

## 7. 测试证据

- **单元/契约**：v1 dual-read/paramsVersion/high-version/legacySolvedSnapshot/
  映射/unresolved/legacyIdMap/migration 元数据。
- **StandaloneDb/私有 fixture**：旧 5 实体/19 约束/arc side/spline/external/
  region index/solved；迁移/未解析/回滚/冷开/幂等；失败零写。
- **真栈**：迁移提示/重选/报告；只读 v1；v2 新写；push/冷开。
- **证据**：私有 backend 受控指针；公共仓无私有路径/几何/native 证据。
- **失败注入**：无 hash/破坏性编辑/split-merge/cross-sketch/area reorder/
  歧义/高版本/重复迁移；零写/fail-closed。
- **known-red/残余**：迁移分类器/旧 fixture/报告/回滚未完成；B-15-04/
  B-15-12 开放；v2 默认 off。

---

## 8. 回滚与发布

- **回滚方式**：legacy reader 保留；关闭 v2 写开关；v2 只读；不删除旧 params。
- **数据迁移回滚**：迁移前 backup/manifest；sourceParamsHash；回放；无 schema
  downgrade；不把 v2 展开为旧 int/area。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  fixture 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + 迁移评审/旧 fixture/
  私有证据/回滚演练。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**不适用**（内部兼容；非 Onshape 驱动）；旧 fixture/ADR-15
  为规范。全局证据状态：reviewed=5 / not-collected=140 / accepted=0
- P0 例外：**无新增**
- ADR：**需要**（迁移分类器/证据、legacy snapshot 保留/GC、paramsVersion
  写者门、报告/回滚）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. 迁移分类器阈值/证据/preMigrationHash/破坏性编辑判定。
2. legacySolvedSnapshot 已定保留 + 上限 + 压缩/GC；上限/窗口/GC 审计仍待
   Owner/Legal（B-15-12）。
3. 旧 fixture 覆盖/私有证据可核验（B-15-04）；不写私有路径。
4. 文档级/行级 paramsVersion 混合/写者门/handshake；S6 版本列车接口。
5. 迁移报告/重选 UI/幂等/回滚演练。
6. 大草图迁移性能；v2 默认 off；CCB/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 v1→v2 迁移完成；分类器/旧 fixture/报告/回滚未完成，v2 默认 off。
- 不宣称 FreeCAD 有迁移等价或可作规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
