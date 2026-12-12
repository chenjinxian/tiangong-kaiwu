# AIRR FT-08 / S4a — Web v2 草图规划器 A（单成员 Offset、单直线 Slot、Fillet、Chamfer、v2 剪贴板、树内设计粘贴）

> **状态：Owner 已授权启动 S4a（2026-12-12 会话指令），本 AIRR 为切片实现门禁文档；**
> **独立技术复核见 §12。实现范围仅限 web 纯规划器 + 单批提交助手 + E1 单测；**
> **所有草图工具/入口保持禁用，不启用产品路线，不宣称 E2/E3、能力 `supported/full`、**
> **接口冻结或发布。真栈 e2e 未执行。**
>
> 依据：`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`、
> `AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md`（S4a 行 §6）、
> `AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md`、
> `ADR-P1A-SKETCH-OFFSET-FILLET-CHAMFER-DRAFT-2026-12-10.md` §1.4/§3/§4.3/§7。
>
> 分支：`feat/web-ft08-s4a-sketch-planners`。日期：2026-12-12。

---

## 1. 目标与验收

### 1.1 目标

在 **不启用任何产品入口** 的前提下，为以下 S4a 能力提供纯 web v2 规划器与单元证据：

1. **Offset（仅单成员）**：line / arc / circle 各一条源实体；产出 v2 `createEntity` + `createConstraint` 单批计划。
2. **Slot（仅单直线槽）**：仅接受 **construction 源线**（见 §3.2 决策）；产出 2 弧 + 2 边界线（共享顶点附件）+ 约束 + 直径/等半径尺寸。
3. **Fillet（仅 line-line、独立单 owner 角点）**：删除角点重合、裁剪两线、创建圆角弧（共享顶点附件）、tangent×2、radius。
4. **Chamfer（仅 line-line、独立单 owner 角点）**：删除角点重合、裁剪两线、创建倒角线（共享顶点附件）、构造点 + 点/点 `minimumDistance`×2。
5. **active-sketch v2 剪贴板**：canonical ID 快照 + 单批 paste 规划（createEntity + createConstraint，重放共享顶点）。
6. **树内“粘贴到草图”**：`getSketchDesign` 设计钉住读取 → 分类 → 单批 `applySketchEdit` 规划（仍不启用菜单）。
7. **单批提交助手泛化**：为规划步骤增加 `createConstraint`，使 `commitSketchV2ToolPlan` 接受 S4a 计划；trim/split 既有请求保持逐字节等价。

### 1.2 可观察验收（E1）

- 每个规划器在成功/失败用例上产出确定性的 op 数组；成功用例经 `parseSketchEditRequestV2`（builder.build）严格通过。
- 规划器失败时 **零 RPC/零 applyV2Edit/零本地 head 前进**；后端失败全有或全无。
- 一次用户确认 = 一次 `applySketchEdit` = 一个 `EditTxn` = 一次 undo。
- 禁用集/能力账本/Ribbon/工具生命周期不变；所有 S4a 工具仍 fail-closed。
- 不宣称 profile/region/求解/feature-consume 已验证；E2/E3 明确“未执行”。

### 1.3 非目标

- 不启用 Offset/Slot/Fillet/Chamfer/Copy/Paste 任何产品入口、Ribbon、能力引导或树内粘贴菜单。
- 不实现链式 Offset、弧/整圆/闭环/多线/混合 Slot、共享顶点角点或显式点角点的 Fillet/Chamfer、多成员/多角点批次。
- 不实现 line-arc Fillet（留 S4a.2；无 E2 前不接）。
- 不改 shared/RPC/schema/`interfaceVersion`，不新增 externalRef 写、不新增 `splitVertex`/`entityClass` 写。
- 不做求解/输出/区域/feature-consume 产品化（S4f），不跑真栈，不改工具禁用集/账本状态。

---

## 2. 关联能力与复用矩阵

| 仓/层 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| itwinjs-core | 工具基类/事务/undo | `PrimitiveTool`、`BriefcaseTxns` | 复用；本切片不改工具生命周期 |
| packages/editor/viewer | 无新增 | — | 不适用 |
| packages/shared | v2 `applySketchEdit` ops、`vertexAttachments`、`createConstraint`、dimension 子族、严格 parser、批量上限、idMap、结果解析 | `LubanFeatureRpcInterface.ts:2026-2402`；`v2-fields.ts:1519-1554,1915-2088,2210-2289,2642-3045`；`sketch-ir.ts:926-1091,2978-3238` | **复用，零修改** |
| apps/web | v2 编辑批次/提交、共享顶点 all-owner、预览、pin 门、分类器、受门 `applySketchEdit` | `internal/sketch-v2-edit-tools.ts`、`internal/sketch-v2-editor.ts`、`hooks/useSketchSystem.ts:773-878`、`hooks/useFeatureSystem.ts:460-498`、`internal/sketch-v2-delete.ts:104-150` | **扩展**（泛化计划步骤、新增纯规划器模块） |
| 私有 backend | 现有 v2 编辑 handler/solver/output/SK-C13 gate | 私有仓，不在本切片修改 | 仅作为未来 E2 依赖；本切片零调用 |
| imodel-native | 无 | — | 不适用 |
| 参考实现 | v1 Offset/Slot/Fillet/Chamfer/clipboard 数学与约束展开 | `sketch-offset-logic.ts`、`sketch-slot-logic.ts`、`sketch-fillet.ts`、`sketch-clipboard.ts` | **作为规格移植**；不复用数值 id/整表覆写 |

**复用规则**：单批提交只经 `commitSketchV2Edit`/`applyV2Edit`；不新增第二套写 API、不新增工具、不使用 v1 `updateSketch`。

---

## 3. 切片决策与 op 计划

### 3.1 Offset（单成员）

**支持**：一条 `line`/`arc`/`circle`，`origin=user`、非 external/relation，class 复制源实体；不扩展链。

**line（主方案；E2 待证）**：

1. `createEntity` line（draftKey `v2offset:e1`）：`S+n*d → E+n*d`，`n=(-dy,dx)/len`。
2. `createConstraint` `parallel`：源线 `a`、draft 线 `b`。
3. `createConstraint` `dimension`，`subfamily:'minimumDistance'`，`minimumDistanceForm:'two-entities'`，`twoEntities`：源线 `a`、draft 线 `b`，nominal `d` mm、`driving:true`。

**备选（仅记录，不在本切片实现）**：created point + coincident 锚点 + point/line `minimumDistance`（ADR §3.1）；无锚点的自由点方案**不充分**，禁止实现。line-line 方案固定法向距离，但**不约束偏移线沿源线方向/长度**（保留沿向与长度 DOF，开放式偏移线不作为下游 profile 输入；ADR §5.3）；`d` 的 side/sign 由光标侧决定，本切片拒绝 `d<=tol`。

**arc/circle**：

1. `createEntity` 同心、`R±d`（arc 保持起止角/扫掠方向）`v2offset:e1`。
2. `createConstraint` `concentric`。
3. `createConstraint` `dimension` `radius`，nominal `R±d`、driving。

**失败码**：`web-sketch-v2-edit/offset-unsupported`（非 line/arc/circle、链/多选）、
`.../offset-degenerate`（`d<=tol`、`R-d<=tol`、零长/非有限）、
`.../external-reference`、`.../relation-product-hidden`、`.../missing-entity`、`.../offset-invalid-draft-key`（空/命名空间/空白/数字/重复/>200 字符）。

### 3.2 Slot（单直线槽；仅 construction 源线）

**决策 D-S4A-01**：v1 工具保留源中线并追加槽几何。v2 当前没有 `updateEntity.entityClass`（S4c），无法把 normal 源线转为 construction；normal 源线是否分割 profile 未在真栈证明，但**不得以未证明行为冒充闭口/假成功**。`deleteEntity` 源线也不可行：槽约束锚定其端点，且删除受约束实体被拒。因此 S4a **仅接受 `entityClass='construction'` 的单条直线源**；normal 源 fail-closed，等待 S4c `entityClass` 或 live 证据，不得用 coincident-only 或“保留 normal 中线”降级。

**op 计划**（源线端点 a/b，宽度 w，左法向 n）：

1. `createEntity` arc capA（`v2slot:c1`，`entityClass:'normal'`）：圆心 a、半径 w/2、起止角构成源线左法向半圆。
2. `createEntity` arc capB（`v2slot:c2`，`entityClass:'normal'`）：圆心 b、半径 w/2、反向半圆。
3. `createEntity` line upper（`v2slot:u`，`entityClass:'normal'`）：`a+n*w/2 → b+n*w/2`；`vertexAttachments: start←(c1,'start')`、`end←(c2,'end')`。
4. `createEntity` line lower（`v2slot:d`，`entityClass:'normal'`）：`a-n*w/2 → b-n*w/2`；附件 `start←(c1,'end')`、`end←(c2,'start')`。
5. `createConstraint` `coincident`：capA center ←→ 源线 start 顶点。
6. `createConstraint` `coincident`：capB center ←→ 源线 end 顶点。
7–10. `createConstraint` `tangent` ×4：capA/capB × upper/lower。
11–12. `createConstraint` `parallel` ×2：源线 × upper/lower。
13. `createConstraint` `dimension` `diameter`：capA，nominal w、`driving:true`。
14. `createConstraint` `equal`：capA/capB。

共 4 createEntity + 10 createConstraint。四条新曲线均为 `entityClass:'normal'`（源构造中线不计入 profile）；弧/线均在可写白名单；不使用 `slotWidth`/`distance`/数值 id；闭口由共享顶点附件保证。

**失败码**：`.../slot-unsupported`（多线/弧/链/环/整圆/非 construction 源）、`.../slot-degenerate`（w<=tol、零长/非有限）、external/relation 同上、`.../slot-invalid-draft-key`（空/命名空间/空白/数字/重复/>200 字符）；多线/链/环选择无法经单 sourceEntityId API 表达，分类归未来工具适配层。

### 3.3 Fillet（line-line，独立单 owner 角点）

**角点发现规则**：两条线的端点按精确共享顶点或坐标容差配对；若存在 `coincident` 约束恰好绑定该两点（`{vA,vB}`），全部删除（`N=0` 合法——坐标重合但无约束）；拒绝任一角点 owner 数 ≥2（共享顶点）、第三图元连接（度数≠2）、显式点角点或 construction/external/relation 源。

1. `deleteConstraint` ×N：仅删除恰好绑定 vA/vB 的角点重合；报告被删 id（N 可为 0）。
2. `updateEntity` lineA：角端裁剪到 tA；共享 owner 一致性预检复用 Trim/Split（`sketch-v2-edit-tools.ts:1634-1673`）。
3. `updateEntity` lineB：角端裁剪到 tB。
4. `createEntity` arc（`v2fillet:a1`，`entityClass:'normal'`）：圆心/半径/起止角；附件 `start←(lineA,vA role)`、`end←(lineB,vB role)`。
5. `createConstraint` `tangent`：arc × lineA。
6. `createConstraint` `tangent`：arc × lineB。
7. `createConstraint` `dimension` `radius`：arc，nominal r、`driving:true`。

**失败码**：`.../fillet-unsupported`（非 line-line、度数≠2、显式点角点、construction/external/relation）、`.../fillet-degenerate`（平行/共线、半径非法、切点越界）、`.../shared-corner-unsupported`（角点共享 owner 或多个 owner）、`.../too-many-ops`（含删除超过 1000-op）。line-arc 留 S4a.2。

### 3.4 Chamfer（line-line，独立单 owner 角点）

角点发现/拒绝规则同 §3.3；`N=0` 合法。

1. `deleteConstraint` ×N：角点重合（N 可为 0）。
2. `updateEntity` lineA → legA。
3. `updateEntity` lineB → legB。
4. `createEntity` line（`v2chamfer:l1`，`entityClass:'normal'`）：legA→legB；附件到两裁剪后端点顶点。
5. `createEntity` point `v2chamfer:cp`（`entityClass:'construction'`，原角点）。
6. `createEntity` point `v2chamfer:lpA`（`entityClass:'construction'`，legA）。
7. `createEntity` point `v2chamfer:lpB`（`entityClass:'construction'`，legB）。
8. `createConstraint` `coincident`：lpA 的 binding ref 为 `draftVertex(lpA,'point')`（构造点角色 `point`）；lineA legA 端点的 binding ref 为其 owner 角色 `start` 或 `end`（不得写 `point`）。
9. `createConstraint` `coincident`：lpB 的 binding ref 为 `draftVertex(lpB,'point')`；lineB legB 端点的 binding ref 为其 owner 角色 `start` 或 `end`。
10. `createConstraint` `fix`：`draftVertex(cp,'point')`（角点锚定；否则两个距离尺寸可由自由 `cp` 移动满足，倒角腿不被驱动）。
11. `createConstraint` `dimension` `minimumDistance`（point/point，`minimumDistanceForm:'two-entities'`，`driving:true`）：cp × lpA，nominal d。
12. `createConstraint` `dimension` `minimumDistance`（point/point，`minimumDistanceForm:'two-entities'`，`driving:true`）：cp × lpB，nominal d。

共 **11+N ops**（N deletes + 2 updateEntity + 4 createEntity + 2 coincident + 1 fix + 2 dimensions）。`cp` 经 `fix` 锚定后，两个点/点距离驱动倒角腿；若 E2 证明 `fix` solver 映射不可用，Chamfer 以 `.../unsupported-dimension` fail-closed，不得退化为自由 `cp`。禁止 point/line 零距方案。

**失败码**：`.../chamfer-unsupported`、`.../chamfer-degenerate`、`.../shared-corner-unsupported`、`.../unsupported-dimension`（fix/point-point 映射未证时）、`.../too-many-ops`（含删除超过 1000-op）。

### 3.5 active-sketch v2 剪贴板

**快照（纯读，零写）**：`SketchDesignV2Read` + canonical 选择；拒绝 external/relation/不可写 kind；实体闭包（选中实体 + 被内部约束引用的 point）；约束仅保留全部 binding 可内部解析者；快照含实体/顶点/sharedOwners/约束/尺寸与 `entityClass`。

**明确丢弃并报告**：constraint `origin/sourceOpId/inference/deletable/acceptedAsDriven/acceptedConflictIds` 与 entity `name` 在 `createConstraint`/`createEntity` 中无对应字段；`groupId` 与尺寸 `expression` **可表示但 S4a 有意不复制**（新 group 身份/表达式重算不在本切片；报告丢弃，不静默），后续切片再定。`continuity` 仅复制到 `tangent`/`curvature`/`flow` 约束；尺寸 payload 不含 continuity。

**坐标系策略（S4a）**：快照记录源草图 `resolvedFrame`；仅允许目标 sketch frame 与源 frame 一致（容差内）的粘贴，保持**目标局部坐标**、不做世界变换；frame 不一致或目标 frame 非法 → `web-sketch-v2-clipboard/plane-mismatch` fail-closed。跨平面粘贴留后续切片。

**paste 规划（单批）**：实体创建顺序按 canonical id 排序，但共享顶点重放必须先建立 lineage 根：对每个复制集内部共享顶点，**最早创建的所有者实体自己建顶点**，后续 co-owner 用 `vertexAttachments` 指向该更早 `draftVertex`（禁止前向引用）；每个实体最多 32 附件。随后按原 binding 槽位（`role`/`side`）创建约束：entity→draftEntity，vertex→draftVertex，`origin` 原样保留（目标设计内解析）；若某 entity/vertex binding 的 owner 实体不在复制集，整条约束丢弃并报告。尺寸复制 subfamily/driving/branch/minimumDistanceForm/nominal/tolerance；超过 1000 ops 或 256 bindings/constraint fail-closed。成功后按 `idMap` entity 条目 + 刷新设计定位；不依赖 vertex idMap（O-4）。

**失败码**：`web-sketch-v2-clipboard/empty`、`.../unsupported-selection`、`.../external-reference`、`.../relation-entity`、`.../too-large`、`.../design-not-v2`、`.../base-stale`、`.../plane-mismatch`。

### 3.6 树内粘贴（设计钉住）

1. `legacyDocumentReadOnly` → `web-sketch-v2/legacy-document-read-only`，零读零写。
2. **模式门**：editor 必须 `enforce`；v2 mode `off` 失败；v2 mode `shadow` 在 S4a 显式零发送（不提交，避免影子语义被当作写）；仅 `enforce` 允许提交。将解析后的 mode 变量传入 `commitSketchV2Edit`，不得硬编码字面量绕过门。
3. `getSketchDesign` → 既有分类器；legacy → fail-closed；unavailable/invalid → 稳定失败。
4. 对读到的 v2 design 应用 §3.5 paste 规划。
5. 用该 design 的 pins 组一个批次，调用 **`commitSketchV2Edit({ mode: resolvedMode, design, request, send: fs.applySketchEdit })`**（`resolvedMode` 来自第 2 步门解析，不硬编码；不直接裸调 `fs.applySketchEdit`）；成功/失败均不乐观改树。
6. 菜单/`pasteSketchTargetGate` 保持现状（v2 目标仍禁用），本切片只提供规划器与提交助手。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 无新 DTO；使用现有 v2 ops | 无 | 无 | 新增单测 + 既有回归 | 无 |
| shared | **零修改** | 无 | `vertexAttachments`/`createConstraint` 既有 | 通过 builder 严格 parser 覆盖 | 无 |
| viewer/editor | 无 | 无 | 无 | 回归 | 无 |
| itwinjs-core | 无 | 无 | 无 | — | 无 |
| 私有 backend | 不改；现有 v2 handler/solver/SK-C13 gate 为未来 E2 依赖 | 无 | 无 | 本切片不运行 | 无 |
| imodel-native/Hub | 无 | 无 | 无 | — | 无 |

- 版本兼容：Feature RPC 1.92.0 不变；无配对 PR；无发布顺序。
- `capability-ledger`/bundle：仅账本 scope note 更新导致 bundle 哈希刷新；无契约版本变化。
- 若 backend 未支持 `vertexAttachments` 或相关 solver 映射，批次会零写失败；禁止改用 coincident-only 降级。

---

## 5. 数据/事务/安全

- 事实源：v2 `SketchDesignV2Read`（`getSketchDesign`/活动设计 ref），不是 v1 `Sketch.params`。
- 事务：一次确认 = 一次 `applySketchEdit` = 一个 `EditTxn` = 一次 undo；全部 op 同批；失败无 revision/idMap。
- 本地规划器纯函数：无 RPC、无 store、无 undo 状态、不铸造稳定 id；失败由调用方在发送前拦截。
- 写门：活动工具经既有 v2 gate/pin 重校验；树路径经 `legacyDocumentReadOnly` + 模式门（editor enforce + v2 mode 判定）+ `commitSketchV2Edit({mode: <resolved>, design, request, send: fs.applySketchEdit})`；不裸调 `fs.applySketchEdit`。
- 安全：不写 externalRefs、不写 native geometry stream、不新增密钥/日志；不跨文档 pin。
- 旧数据：不迁移；旧文档只读；v2-only 数据回滚仍按 ADR-FT-08（非简单 revert）。

---

## 6. 渲染/性能

- 预览仅本地 `preview:` 投影；不写 params/BIS，不产生 region/output 声明。
- 批次上限沿用 1000 ops / 256 bindings / 32 attachments / 4096 fit points；规划器预检并返回工具稳定码。
- 无新增 shader/装饰件/拾取面；不改变 iTwin 渲染底座。

---

## 7. 测试与证据

**E1（本切片交付）**：

- `test/sketch-v2-edit-plan.test.ts`：泛化计划步骤（createConstraint）+ 单批提交 + 失败零发送 + trim/split 请求等价回归（固定 `batchId`、显式 `opId`/`draftKey`，比较完整 request JSON）。
- `test/sketch-v2-offset-plan.test.ts`：line 3-op 成功；arc/circle 成功；失败矩阵/零写；预览纯函数。
- `test/sketch-v2-slot-plan.test.ts`：14-op 成功（含 4 附件）；非 construction/弧/环失败；零写。多线/链/环选择无法经单 sourceEntityId API 表达，选择分类归未来工具适配层（本切片不测试）。
- `test/sketch-v2-fillet-plan.test.ts`：line-line 成功需覆盖 `N=0`（坐标重合无约束）与 `N>=1`（coincident 角点）两例，断言 `deletedConstraintIds` 与 op 顺序；共享角点/度数≠2/点角点/退化失败；零写。
- `test/sketch-v2-chamfer-plan.test.ts`：11-op 成功需覆盖 `N=0` 与 `N>=1`，断言 deleted ids/op 顺序、`fix(cp)` 绑定、lpA/lpB 的 draftVertex 角色与 line 端点 owner 角色、两个 point/point 尺寸的 draftEntity 引用；同类失败矩阵；零写。
- `test/sketch-v2-clipboard-plan.test.ts`：闭包/重放/约束重映射/上限/拒绝矩阵；断言 origin binding 保留、groupId/expression 丢弃被报告、frame 不一致/非法 → `plane-mismatch`。
- `test/sketch-v2-design-pinned-paste.test.ts`：只读文档零读零写；editor off/shadow、v2 mode off/shadow 均零发送；legacy/不可用失败；v2 enforce 目标经 `commitSketchV2Edit` 一次 `fs.applySketchEdit`。
- 每个成功用例断言 `entityClass`（Offset 复制源类；Slot/Fillet/Chamfer 曲线 normal；Chamfer 点 construction）、显式 `driving`/`minimumDistanceForm`、以及 Chamfer 的 `fix` 绑定。
- 工具禁用回归：新增 `SketchFilletTool.test.ts`/`SketchChamferTool.test.ts` 的 `onPostInstall` fail-closed；既有 Offset/Slot 禁用测试保持；Ribbon/capability gated 集不变。

**E2/E3（未执行）**：真栈创建/持久化/求解/区域/输出/undo/冷重开/UI 交互；依赖 paired backend 1.92+、SK-C13、solver 映射与独立 QA runner。

**证据文档**：`docs/evidence/S4A-WEB-PLANNERS-STATIC-2026-12-12.md`；明确记录测试命令、结果、未执行项；不写 PASS 代替真栈。

---

## 8. 回滚

- 回滚=revert 本切片提交并重建 web；无数据迁移、无用户可见行为变化（禁用集/入口/能力状态未变）。
- 若账本 scope note/bundle 已更新，随同 PR 回滚并重新生成 bundle。
- v2 已写文档的回滚仍按 ADR-FT-08：需要 paired backend 回滚或恢复，不是简单 revert。

---

## 9. 风险与未决门

| 风险/未决 | 处置 |
|---|---|
| `minimumDistance` line-line / point-point / diameter、`equal`/`tangent`/`concentric`、`fix` 的 solver 映射未在真栈证明 | 规划器 E1 通过后仍保持禁用；E2 逐项验证；任一未证即稳定 fail-closed，失败零写 |
| 同批 `draftEntity`/`draftVertex` 约束绑定与 updateEntity 后 attachment 校验顺序未证（OD-4/OD-16） | E2 gate；失败零写；不得拆成多批 |
| Offset line-line 仅固定法向距离，不锁沿向/长度 | 开放式偏移线不作为下游 profile 输入；沿向/长度补全归 S4c/AIRR 决策 |
| SK-C13 `vertexAttachments` 后端 gate 未开 | 批次零写失败；禁止 coincident-only 降级 |
| 共享顶点角点无 `splitVertex` | Fillet/Chamfer fail-closed `shared-corner-unsupported`；S4c 补 |
| 同批 updateEntity 后 attachment nominal 校验顺序未证 | E2 gate；失败零写 |
| Slot normal 源线（class 不可转换，profile 影响未证） | D-S4A-01：仅 construction 源；normal 等 S4c `entityClass`/live 证据；delete 源线受约束不可行 |
| 剪贴板 dimension expression/groupId 语义 | 剥离并报告；不静默保留 |
| vertex idMap O-4 | 不依赖 vertex idMap；按刷新设计 entityId+role 定位 |
| 工具误启用 | 禁用集/Ribbon/工具测试三重钉死；本切片不改这些文件 |

---

## 10. 文件所有权与并行边界

| Owner | 文件 | 说明 |
|---|---|---|
| A（前置，单写） | 新建 `internal/sketch-v2-edit-plan.ts`；修改 `internal/sketch-v2-edit-tools.ts` | 泛化 `createConstraint` 计划步骤 + 提交助手；保持 trim/split 等价 |
| B | 新建 `internal/sketch-v2-offset-plan.ts` + test | 单成员 Offset |
| C | 新建 `internal/sketch-v2-slot-plan.ts` + test | 单直线 Slot |
| D | 新建 `internal/sketch-v2-corner-geometry.ts`、`internal/sketch-v2-fillet-plan.ts`、`internal/sketch-v2-chamfer-plan.ts` + tests | 角点数学 + Fillet/Chamfer |
| E | 新建 `internal/sketch-v2-clipboard-plan.ts`、`internal/sketch-v2-clipboard-store.ts` + test | v2 剪贴板 |
| F | 新建 `internal/sketch-v2-design-pinned-paste.ts` + test | 树内设计钉住粘贴 |
| G | `docs/parity/*`、`docs/evidence/S4A-*`、`docs/README.md` | 账本注记/证据；不改状态 |
| 禁写 | `sketch-v2-disabled-commands.ts`、`capabilities.ts`、ribbon、工具类、`sketch-paste-target.ts`、`PartStudioCanvas/Sidebar` 产品路径 | 保持禁用/零写 |

B–F 依赖 A 的公共计划类型；A 先合入后 B–F 可并行。D 内部两个规划器共用 corner geometry，由同一 writer 串行。

---

## 11. 验收清单

- [x] A：`createConstraint` 计划步骤经 builder 严格 parser；trim/split 请求等价回归；单批一次发送。
- [x] B–F：成功/失败/零写/单批/上限测试齐全；失败码稳定；无 v1 fallback/无第二套写 API。
- [x] G：账本 scope note 只说明“planner E1 存在、入口仍禁用、E2 未执行”；无 full/supported 升级。
- [x] 禁用集/Ribbon/能力账本状态/树粘贴菜单未变；`grep` 证明无产品路径调用新规划器。
- [x] 静态门：tsc/lint/unit/typecheck:e2e；freeze/ledger/bundle 按变更执行。
- [x] 证据文档写明真栈未执行；独立复核 §12 关闭。

## 12. 复核关闭记录

独立技术复核（2026-12-12）结论：无 Blocker；3 High / 5 Medium / 4 Low，已按下表关闭后再实现。

| 编号 | 发现 | 处置 |
|---|---|---|
| H1 | Chamfer 的 `cp` 自由点使两个距离尺寸可由点移动满足，倒角腿不受驱动 | 增加 `fix(cp)` 锚定；总计 11+N ops；若 E2 证 `fix` 不可用则 Chamfer fail-closed |
| H2 | 树粘贴绕过 v2 editor/mode 提交门 | 改为 `commitSketchV2Edit({mode:<resolved>,...})` + 模式门零发送测试 |
| H3 | Slot/Fillet/Chamfer/Clipboard 的 `entityClass` 未指定 | Slot/Fillet/Chamfer 曲线 normal；Chamfer 点 construction；Offset/Clipboard 复制源类；测试断言 |
| M1 | Fillet/Chamfer 角点发现与 N=0 未定义 | 明确精确/容差配对、删除恰绑 vA/vB 的 coincident、N=0 合法、拒绝共享/三度/点角点 |
| M2 | Chamfer coincident 绑定用了 draftEntity | lpA/lpB 的 coincident 改 `draftVertex(...,'point')`；尺寸仍 draftEntity |
| M3 | Clipboard 共享顶点重放可能前向引用 | 按 lineage 根先建；后续 co-owner 附件指向更早 draft；owner 不在复制集的 binding 丢弃 |
| M4 | 丢弃字段/continuity 语义不完整 | 枚举丢弃字段并报告；continuity 仅用于 tangent/curvature/flow；目标局部坐标/平面不一致 fail-closed |
| M5 | 风险表缺 OD-4/OD-16/fix 等 E2 gate | 风险表补三项；E1 不等于 solver 映射证据 |
| L1 | D-S4A-01 理由夸大未证 profile 行为 | 改为“未证，不得假成功”；记录 delete 源线不可行、entityClass 缺位 |
| L2 | Offset line-line 不约束沿向/长度 | 明确保留 DOF 与不可作下游 profile；side/sign 由光标侧；point+anchor 延后非拒绝 |
| L3 | 尺寸缺显式 driving/minimumDistanceForm | 所有尺寸补 `driving:true`；offset/chamfer 补 `minimumDistanceForm:'two-entities'` |
| L4 | “逐字节等价”测试不可直接比较自动 id | 固定 batchId/opId/draftKey 后比较完整 request JSON |
| R1 | §5 树路径仍写旧双重门，与 §3.6 冲突 | §5 改为模式门 + `commitSketchV2Edit`，不裸调 `fs.applySketchEdit` |
| R2 | Chamfer line 端点 role 写法含混（可能写 point） | 明确 lpA/lpB 为 `point`，line 端点必须为 owner `start`/`end`；测试断言 |
| R3 | groupId/expression 被误称“无字段” | 改为“可表示但 S4a 有意不复制并报告”；无字段列表仅保留 origin/name 等 |
| R4 | plane mismatch 语义不清 | S4a 仅同 frame 粘贴；frame 不一致/非法 → `plane-mismatch`；跨平面留后续 |
| R5 | origin binding 策略缺失 | 原样保留 `origin`（目标设计内解析）；entity/vertex owner 不在复制集才丢弃 |
| R6 | N=0/N>=1 角点测试未显式 | Fillet/Chamfer 两例均测，断言 deleted ids/op 顺序 |
| R7 | mode 矩阵含 shadow 未定/硬编码风险 | editor enforce；v2 off/shadow 零发送；传解析后 mode，不硬编码 |
| I-L1 | Offset 自定义 draftKey 未预检 200 字符上限 | 规划期拒绝 `offset-invalid-draft-key`（oversized），含 200/201 边界测试 |
| I-L2 | Fillet/Chamfer 未预检 1000-op（含删除） | 规划期拒绝 `too-many-ops`；1000 允许、1001 拒绝测试 |
| I-L3 | 剪贴板 constructor origin 静默变为 user | 保留复制但在 snapshot 报告 origin/nominalSource 为 no-field 丢弃；测试 |
| I-L4 | Slot 多选/环模式测试覆盖声明过宽 | §7 改为单 sourceEntityId API 无法表达多选/环，分类归未来适配层 |
| I-L5 | AIRR 失败码缺 missing-entity/slot-invalid-draft-key | 已补入 §3.1/§3.2；offset 增 offset-invalid-draft-key |
| I-L6 | 浅 v2 design 快照可抛异常 | 克隆前校验 envelope/frame，失败返回 design-not-v2；测试 |
| I-L7 | 4096 fit-point 上限未测 | 补 4097 too-large 测试 |

---

## 13. 参考

- `docs/architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §6 S4a、§3 逐工具可行性、§5 硬规则。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts:2026-2402`；`rpc/v2-fields.ts:1519-1554,1915-2088,2210-2289,2642-3045`；`modeling/sketch-ir.ts:926-1091,2978-3238`。
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts:275-380,1037-1186,2699-2800`；`internal/sketch-v2-editor.ts:140-245,754-877`。
- v1 规格：`sketch-offset-logic.ts:399-519`；`sketch-slot-logic.ts:85-179`；`sketch-fillet.ts:296-471,1149-1250`；`sketch-clipboard.ts:67-268`。
- `ADR-P1A-SKETCH-OFFSET-FILLET-CHAMFER-DRAFT-2026-12-10.md` §1.4（C13 闭口）/§4.3（批次/idMap）/§7（失败码）。
