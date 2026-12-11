# AIRR — P1-A F-7 直接编辑特征族（Delete Part / Delete Face / Move Face / Replace Face / Modify Fillet）

- 标题：P1-A F-7 直接编辑（Delete Part、Delete Face、Move Face、Replace Face、
  Modify Fillet 的完整模式、拓扑引用、修复策略与失败）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-7；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-7-01` Delete Part、`F-7-02` Delete Face（Heal/Cap/Leave
  open）、`F-7-03` Move Face（offset/translate/rotate）、`F-7-04` Replace Face、
  `F-7-05` Modify Fillet；矩阵 phase 均为 **P1A**
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除直接编辑内核能力暴露）
- 是否需要 ADR：**是（Delete Face 内核修复能力、Replace/Modify Fillet 内核、
  面/边持久引用、参数化直接编辑 schema、RPC）**。ADR-MAP-10 已把
  delete/replace face 修复列为高风险 spike；本 AIRR 只评审 **F-7 实现就绪性**；
  内核能力/许可例外必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 验收必须包含 Onshape live（W0-B F-7-01..05）与
> 几何 oracle；FreeCAD Defeaturing/Part WB 仅实现参考（无 Onshape 直接编辑的
> 参数化语义/Heal-Cap-Leave open/Modify Fillet/Replace Face）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/修复/曲面等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-7 是导入/修改/清理模型的核心入口；当前产品面：

- Delete Part gated；无参数化 Delete Part 特征/树/复合件处理；
- Delete Face **blocked-kernel（edge-only）**；无 Heal/Cap/Leave open/
  Delete fillet faces；内核修复能力未批准；
- Move Face 仅 offset partial；无 Translate/Rotate/Up to entity/Offset distance/
  Reapply fillet；
- Replace Face gated；无 faces-to-replace/with/Offset/Flip alignment/多面；
- Modify Fillet gated；无 Change radius/Remove fillet/Reapply/多圆角交汇；
- 面/边引用不稳定（S1 未闭合），直接编辑无法可靠重放/冷开；
- ADR-MAP-10 已登记 delete/replace face 修复为高风险 spike；
- 能力账本 5 行 gated/partial/blocked；无 full。

**目标**：把 F-7 五工具推进为 P1-A 可验收能力：

1. **Delete Part**：参数化特征、可多选、复合件 Dissolve/Ignore、可撤销、
   从 Parts/Feature list 移除、颜色/自动色序行为；
2. **Delete Face**：Heal/Cap/Leave open、Delete fillet faces、Create Selection；
   在 kernel/ADR 未批准前保持 fail-closed，不实现 edge-only 冒充；
3. **Move Face**：Offset/Translate/Rotate；Blind/Up to entity；方向
   MC/轴/边/面法向；Offset distance；Reapply fillet；
4. **Replace Face**：Faces to replace/with、Offset distance、Flip alignment、
   多面、曲面替换/显示边界；
5. **Modify Fillet**：Change radius（默认）/Remove fillet、Reapply fillet、
   多圆角交汇选择；
6. **1:1**：UI 字段/默认/禁用/选择/预览/失败/树/Parts；
7. **证据**：W0-B live、几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| J1 | Delete Part：多选/复合件 Dissolve-Ignore/参数化/undo/树/Parts/颜色；1:1 | E0/E1/E2/E3/E4/E5 |
| J2 | Delete Face：Heal/Cap/Leave open/Delete fillet faces/选择；内核/许可 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| J3 | Move Face Offset：面组合/Blind-UpToEntity/方向/位移/Reapply fillet；1:1 | E0/E1/E2/E3/E4/E5 |
| J4 | Move Face Translate/Rotate：方向 MC/轴/边/面法向；UpToEntity/Offset distance；轴/MC+角度；1:1 | E0/E1/E2/E3/E4/E5 |
| J5 | Replace Face：replace/with、Offset/Flip/多面/曲面边界；1:1 | E0/E1/E2/E3/E4/E5 |
| J6 | Modify Fillet：Change radius/Remove fillet/Reapply/多圆角交汇；1:1 | E0/E1/E2/E3/E4/E5 |
| J7 | UI 1:1：字段/默认/单位/禁用/选择/预览/失败/树/Parts | E2/E3 |
| J8 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| J9 | 几何 oracle：面数/体数/volume/centroid/bbox/曲面类型/端口；容差按 STATUS-DEFINITIONS | E4 |
| J10 | Onshape live：W0-B F-7-01..05 字段/默认/禁用/选择/预览/失败/树 | E3 |
| J11 | 200/1000 特征、大面集/修复性能；不阻塞事件循环 | E6（数值待批） |

**F-7 边界**：本 AIRR 覆盖 5 工具的参数/几何/UI/失败/树；**Fillet/Chamfer/
Draft**归 F-3；**Delete Part 的装配/BOM 语义**不在本 AIRR；**曲面/曲线工具**归
F-10；**直接编辑内核修复算法**另立 ADR/spike。Onshape 语义均为参数化特征，
XJ 必须经 FeatureOp/params 落盘，禁止直接改 BRep 绕过事实源。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-7-01..05` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Delete Part | 入口/多选/复合件 Dissolve/Ignore/Feature list/Parts/颜色/undo/失败 |
| Delete Face | Heal/Cap/Leave open/Delete fillet faces/Create Selection/曲面化/失败 |
| Move Face | Offset/Translate/Rotate；Blind/UpToEntity；方向 MC/轴/边/面法向；Offset distance；Reapply fillet；失败 |
| Replace Face | replace/with、Offset distance、Flip alignment、多面、曲面/显示、失败 |
| Modify Fillet | Change radius/Remove fillet/Reapply/多圆角交汇/Create Selection/失败 |

> FreeCAD Defeaturing/Part WB 只有部分删除面/修复算法，不是 Onshape 参数化直接
> 编辑；FreeCAD 无 Modify Fillet/Replace Face 等价；不得把 FreeCAD 的默认/禁用/
> 错误当规范。Onshape 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- 不实现 F-2/F-3/F-4/F-5/F-10；不实现曲面/钣金/MBD/配置。
- Delete Face 在 kernel/license 未批准前不实现、不 gated→full、不以 edge-only
  宣称 1:1。
- 不直接改 BRep/几何流绕过 `params`；不把 `last-healthy` 几何当设计事实。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-7 参数/契约 | Delete/Move/Replace/Modify params partial | `packages/shared/src/rpc/` | 复用/扩展 |
| luban-cad/packages/shared | 持久引用 | TopologyRef/face-edge refs（S1） | `packages/shared/src/` | 依赖 S1；不另立 |
| 私有 modeling-server | F-7 evaluator | Delete Part/Move Face partial；Delete Face edge-only；Replace/Modify 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 内核 | ACIS Modeler+Polyhedra；healing/defeaturing | 仓外私有 | 复用；高-risk ADR/spike |
| luban-cad/apps/web | F-7 UI | 对话框 partial/gated | `apps/web/src/modules/part-studio/` | 扩展：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 面/边选择/预览 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 可能 native API；另立 ADR |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 算法参考 | Defeaturing/Part WB | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-7-01..05 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Delete Part | 现有 gated/部分 | 中 | **扩展参数化特征** | 多选/复合件/树/Parts/颜色/undo | MIT/自研 |
| Delete Face | 现 edge-only/blocked | 低 | **内核/许可 ADR 后重建** | Heal/Cap/Leave open/曲面化需修复内核 | ACIS/许可 |
| Move Face | 现 offset partial | 中 | **扩展全矩阵** | Translate/Rotate/UpToEntity/Offset/Reapply | MIT/自研 |
| Replace Face | 无/gated | 低 | **内核/许可 ADR 后新建** | Trim/extend/offset/flip/曲面 | ACIS/许可 |
| Modify Fillet | 无/gated | 低 | **内核/许可 ADR 后新建** | Change radius/Remove/Reapply/交汇 | ACIS/许可 |
| 拓扑引用 | S1 | 中 | **消费** | 面/边稳定引用/迁移 | MIT |
| 参考实现 | FreeCAD Defeaturing | 中（算法） | **仅参考** | 无参数化/Modify Fillet/Replace | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Delete Part | 多选/复合件 Dissolve-Ignore/参数化/undo | Parts/Feature list/面边高亮特征 | 空选/复合件歧义/失败 |
| Delete Face | Heal/Cap/Leave open/Delete fillet faces | 面/相邻圆角面/Create Selection | 内核不可修复/曲面化/失败；blocked-kernel |
| Move Face | Offset/Translate/Rotate；Blind/UpToEntity；方向 MC/轴/边/面法向；Offset distance；Reapply fillet | 面组合/实体/MC/轴 | 面不连续/修复失败/失败 |
| Replace Face | replace/with；Offset distance；Flip alignment；多面 | 面/曲面 | 不相交/无法修剪/失败 |
| Modify Fillet | Change radius/Remove fillet；Reapply fillet | 圆角面/交汇圆角 | 非圆角面/修复失败/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F7-01 | Delete Part 参数化/多选/复合件/树/颜色 | S1/S2/S5/S7 | J1/J10 |
| F7-02 | Delete Face：内核/许可 ADR；Heal/Cap/Leave open/fillet faces | Legal/ADR/kernel/S1 | J2/J10 |
| F7-03 | Move Face Offset 全矩阵（Blind/UpToEntity/方向/位移/Reapply） | S1/S2/S5/S7 | J3/J10 |
| F7-04 | Move Face Translate/Rotate（方向/轴/角度/Offset distance） | S1/S2/S5/S7 | J4/J10 |
| F7-05 | Replace Face：内核/许可 ADR；replace/with/Offset/Flip/多面 | Legal/ADR/kernel/S1 | J5/J10 |
| F7-06 | Modify Fillet：内核/许可 ADR；Change-Remove/Reapply/交汇 | Legal/ADR/kernel/S1/F-3 | J6/J10 |
| F7-07 | UI 1:1/选择/预览/失败/树/Parts | S7 | J7 |
| F7-08 | 失败/undo/冷开/性能 | S2/S8 | J8/J11 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-7 参数/类型/拓扑引用；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | F-7 UI 全矩阵/选择/预览/失败/树/Parts | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 面/边选择/预览/曲面化显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Delete/Replace/Modify 内核（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-7 evaluator/参数/引用/writeback | feature params v2；引用 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 F-7 参数兼容；Delete Face/Replace/Modify gated/blocked；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-7 params 是设计事实；几何是派生；
  面/边引用必须持久/可重放（S1）；禁止保存 last-healthy 几何作为事实。
- **schema/迁移**：F-7 params v1/v2；拓扑引用/迁移；Delete Face 曲面化（solid→
  surface）需 schema/ADR；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组按 S2-06；
  Delete Part/Delete Face 不可逆语义必须有 HITL/预览/审计（P0-10）。
- **许可/安全**：Delete Face/Replace/Modify 内核/许可待 ADR；不得假成功/静默
  fallback；日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-7 preview/commit/rebuild、大面集/修复/200/1000；p50/p95/内存/取消；数值
  待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；Heal/Cap/Leave open 结果可辨；
  iTwin 显示；无视觉基线变更前先采 Onshape live。
- 面/边选择/拓扑查询 O(1)/O(log n)；不阻塞事件循环；修复可取消。

---

## 7. 测试证据

- **单元/契约**：F-7 params/模式/拓扑引用/复合件/曲面化/失败；旧参数兼容。
- **StandaloneDb**：5 工具模式矩阵；Heal/Cap/Leave open；Replace/Modify；失败
  零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每主要模式至少一条；W0-B 证据绑定；push/冷开；worker/
  native；几何 oracle（面/体/体积/曲面类型）。
- **Onshape live 1:1**：F-7-01..05 字段/默认/禁用/选择/预览/失败/树；E3。
- **几何 oracle**：volume/centroid/bbox/面数/体数/曲面类型；容差按
  STATUS-DEFINITIONS。
- **失败注入**：空选/复合件歧义/内核不可修复/不相交/非圆角面/许可/内核失败；
  零写/fail-closed。
- **known-red/残余**：F-7 全 gated/partial/blocked；Delete Face 仅 edge-only；
  Move Face 仅 offset；Replace/Modify 缺失；拓扑引用未闭合。

---

## 8. 回滚与发布

- **回滚方式**：F-7 flags/旧参数路径；Delete Face/Replace/Modify gated/blocked；
  不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；引用/曲面化版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-7-01..05 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Delete Face 内核修复；Replace/Modify 内核；拓扑引用；曲面化
  schema；RPC）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Delete Face 内核修复能力/许可；Heal/Cap/Leave open 的 live 语义；曲面化
   solid→surface 的 schema/下游行为。
2. Replace Face 的 trim/extend/offset/flip/多面/曲面边界；内核/许可。
3. Modify Fillet 的 Change radius/Remove fillet/Reapply/多圆角交汇；与 F-3
   Fillet 的参数/身份关系。
4. Move Face 的 Blind/UpToEntity/方向/Offset distance/Reapply；面不连续失败。
5. Delete Part 的复合件 Dissolve/Ignore、Parts/Feature list、颜色/自动色序、
   装配/BOM 边界。
6. 面/边持久引用（S1）与冷开/迁移；直接编辑失败后的 last-healthy 显示。
7. UI 1:1/选择/预览/HITL/树/Parts；200/1000 性能；W0-B 不可采集时 blocked-evidence。
8. RPC bump/新类型/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-7 五工具完成；Delete Face 仍 blocked-kernel，Replace/Modify 未实现。
- 不宣称 FreeCAD Defeaturing/Part WB 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
