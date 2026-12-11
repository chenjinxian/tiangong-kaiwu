# C2-W04 — Sketch.Line v2 写路径垂直切片证据（2026-12-09）

**状态：实现完成（默认 off、单元证据）；不是 C2 完成、不是产品启用、不是 v1 退役，
不是 1:1 声明。Gate 不变（G0 NO-GO、G1 0/15、Stage 1 未启动）。本切片未运行真栈
UI e2e、冷开、undo 产品证据（按指令避开另一代理占用的 C13 隔离栈）。**

---

## 1. 范围与边界

本切片是 C2 工具迁移的第一个垂直切片：**`Sketch.Line` 的 v2 写路径（含连续线段
共享端点）**。

| 边界 | 事实 |
|---|---|
| 工具身份 | 同一 `Sketch.Line` / 同一 toolId；未注册新工具，未改能力表/ribbon |
| 分派 | 单一工具内按 active design 分派；v1 design / editor off·shadow/非法 → 既有 v1 `applyUpdate` 逐字不变 |
| v2 写 | 一次 `applyV2Edit` = 一个批次 = 单个 `createEntity` line；不调用 `updateSketch` |
| 稳定性 | 默认 off（`VITE_SKETCH_V2_EDITOR` 缺省 off；`VITE_SKETCH_V2_MODE` 缺省 off）；无 capability 翻转 |
| 事务 | 沿用 `applySketchEdit` 租约/事务与 `onCommitted`/刷新；未新增 undo 状态机 |
| Midline | 保持 v1-only；v2 设计上由 v1 写门零写阻断，不构造 v2 批次（见 §6） |
| 契约 | 未改 shared RPC/schema/其它工具；仅 web 内部扩展 batch builder 透传既有 v1.90 `vertexAttachments` |

---

## 2. 写路径与分派点

### 2.1 分派点

`luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts`

- `SketchCreateTool.commitAnchors()` 顶部新增：
  `if (this.v2CommitKind === 'line' && (await this._tryCommitLineV2(points))) return;`
- `SketchLineTool` 覆写 `v2CommitKind = 'line'`；其余创建工具（含
  `SketchMidlineTool`）保持 `undefined` → 原 v1 提交流程逐字不变。
- `_tryCommitLineV2()` 的判定顺序：
  1. `resolveSketchLineV2Plan()`（`sketch-line-v2-logic.ts`）：系统未注册 /
     `VITE_SKETCH_V2_EDITOR ≠ enforce` / `VITE_SKETCH_V2_MODE = off` / 无
     `v2Design` → `v1`（继续既有 `applyUpdate`）；
  2. 写目标 pin（onPostInstall 记录 store 活动草图元素 id）：启动后切换草图 →
     零写 + 稳定错误 + 退出工具（conic 同口径）；
  3. `blocked`（活动身份为空/设计视图身份不匹配/`resolvedFrame` 非法）→ 零写 +
     稳定错误，**不回退 legacy**；
  4. 拾取坐标架必须与 v2 设计严格帧一致（安装时设计未加载或平面不同 → 零写，
     不把旧帧坐标写入 v2 设计）；
  5. 一次 `applyV2Edit`（单 `createEntity`，可带一个 `start` vertexAttachment）。

### 2.2 v2 批次

`luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-line-v2-logic.ts`

- `commitSketchLineV2()`：本地校验（有限点、零长 `<1e-12`、链目标/位置）通过后
  才派发；本地失败零 `applyV2Edit`。
- `entityClass = constructionMode ? 'construction' : 'normal'`（v1 构造模式语义）。
- `geometry = { kind: 'line', start, end }`；**entity/vertex 稳定 ID 只由服务端
  产生**（本模块不铸造 ID）。
- 本地 legacy 数字 `_nextId` 不参与 v2 路径（v2 无数字身份），也不因 v2 提交
  前进；该计数器只在 v1 回退路径使用（v1 行为不变）。
- `draftKey` 由模块级单调序列生成，跨提交不复用（避免 idMap 冲突）。
- 成功后：`outcome.mergedIdMap.get(draftKey)` → 服务端 entity stable id；从
  `outcome.designView`（见 §3）解析该 line 的 `vertexIds` 中 role=`end` 的顶点，
  得到下一段链锚点（stable entityId + vertexId + 设计 nominal）。解析失败 →
  清链 + 稳定诊断（`web-sketch-line-v2/chain-unresolved`），不按坐标猜。

### 2.3 web 内部 builder / hook 扩展（additive）

- `internal/sketch-v2-editor.ts`：`CreateEntityOpInput.vertexAttachments`（目标为
  稳定 vertex 或同批 draftVertex）→ 映射为 shared v1.90
  `SketchEditVertexAttachmentV2`，仍由 `build()` 的 shared 严格解析器复验。
- `useSketchSystem.applyV2Edit()`：成功且 `refresh()` 完成后，在成功结果上追加
  `designView`（内部 ref 同步快照）。**不改** off/shadow/enforce 语义、三基点
  前进、idMap 合并、稳定码与 legacy 写门。

---

## 3. 连续线段：共享持久端点

- 第一段：`createEntity` 两个顶点由服务端新建；成功后链锚点 = 设计读面中该
  line 的 `end` 顶点（`lbid_`）+ 其 nominal。
- 第二段起：`createEntity.vertexAttachments = [{ role: 'start', target:
  { kind: 'vertex', entityId, vertexId, role: 'end' } }]`，指向上一段 `end` 的
  持久顶点；role 精确，不按坐标匹配顶点。
- 位置校验使用**提交时设计读面的当前 vertex nominal**（不是旧快照），要求
  `distance(start, nominal) <= SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance`
  （1e-7，与 shared 持久身份闭合/服务端 attachment 同源）。
- 下一段起点直接取设计 nominal（成功后 `_anchors = [chain.point]`），用户只需
  再点终点。
- 链清空：右键取消、双击取消、`onCleanup`（工具重装/退出）；不跨会话复用顶点。
- 失败（本地/服务端/网络）不推进链与锚点：锚点回退到本段起始点，重试仍附着
  同一持久顶点；不产生假实体。

---

## 4. v1 回退（逐字不变）

- 条件：v1 design、`VITE_SKETCH_V2_EDITOR=off|shadow|非法`、`VITE_SKETCH_V2_MODE=off`、
  系统未注册、无 v2 设计视图。
- 行为：沿用既有 `commitAnchors` 正文（`_seedNextId` → `buildShape` →
  `autoWeldConstraints` → `applyUpdate`），payload 与既有 v1 单测逐字一致
  （本切片测试断言 `[{ kind:'line', id:1, p1, p2 }]` + `[]`）。
- v2 设计 + editor 非 enforce：v1 工具不会写 v2 设计（hook 的
  `web-sketch-v2/legacy-write-blocked` 写门零写）；本切片未改变该门。

---

## 5. 约束/推断

- 连续线段：v1 的自动重合推断（端点同坐标 → `coincident`）在 v2 中以
  **共享顶点附着**表达（结构化等价、更强）；不额外创建重复 coincident。
- 未实现/未映射（**已知偏差，后续切片**）：v1 line 的坐标自动焊接也覆盖与
  **无关既有实体**端点的 1.0mm 推断；本切片 v2 路径未复现该通用推断（需要按
  v2 kind/role 过滤既有顶点并生成 `createConstraint`，牵涉 role/去重/solver
  语义）。因此 **本切片不宣称 line v2 与 v1 1:1**；该偏差在 C2 后续切片补齐前
  不得作为 v1 退役依据。
- 未凭空新增/删除任何其他约束；矩形/圆/弧等留给后续切片。

---

## 6. Midline（`Sketch.Midline`）评估

- 现有语义：首击=中点、次击=端点 → 1 line + 1 可见 midpoint point +
  `midpoint` 约束（v1 单次 `updateSketch` 整表覆写）。
- v2 等价可表达为 `createEntity(line)` + `createEntity(point)` +
  `createConstraint(midpoint, draftVertex refs)`，但涉及 point 实体支持、中点
  绑定 role 与 solver 语义验证，超出本切片安全范围。
- 本切片结论：**保持 v1-only**。在 v2 设计上：
  - 工具不构造 v2 批次；v1 正文发现无 legacy base（v2 设计不发布 `activeSketch`）
    即 `readBlocked` 零写；即使走到 `applyUpdate`，hook 的 legacy 写门也以
    `web-sketch-v2/legacy-write-blocked` 零写拒绝。
  - 不静默产生错误几何；列为后续 C2 工具切片。

---

## 7. 测试实际结果（2026-12-09，本工作区）

未运行 web dev server / Playwright / 隔离真栈（C13 栈由另一代理占用）。

| 命令 | 结果 |
|---|---|
| `npx vitest run src/modules/part-studio/test/sketch-line-v2.test.ts` | **1 file / 20 tests PASS** |
| 相邻套件：`SketchCreateTool.test.ts`、`sketch-v2-editor.test.ts`、`useSketchSystem.sketch-v2-editor.test.ts`、`SketchConicTool.test.ts`、`sketch-conic-logic.test.ts` | **5 files / 179 tests PASS** |
| `npx vitest run`（web 全量） | **223 files / 3786 tests PASS**（基线 222/3766 + 新套件 1/20） |
| `npx tsc --noEmit` | PASS |
| ESLint（本切片改动文件） | PASS |

新套件覆盖：

- v2 design + enforce：一次 `applyV2Edit`、批内恰好一个 `createEntity` line、
  entityClass/geometry、零 `applyUpdate`；
- 构造模式 → `entityClass: 'construction'`；
- 连续第二段：attachment 精确指向第一段 `end` 的稳定 entity/vertex + role，
  起点位置 = 上一段终点；右键取消后链清空；
- 第二段服务端失败：零推进、锚点保持链起点、重试仍附着同一持久顶点；
- 首段服务端拒收/传输异常：零写、锚点回到起始点、无假实体、重试可提交；
- 写目标切换（store 身份）/设计视图身份不匹配：零写 + 稳定错误；
- design-not-v2 seam：v1 写门零写（`legacy-write-blocked`）；
- v1 design / editor off/shadow：仅 `applyUpdate`，payload 与 v1 逐字一致；
- Midline：v2 设计上零 v2 批次、v1 写门零写；
- 零长 / NaN / Infinity / 链位置超差：本地 fail-closed 零写；
- `resolveSketchLineV2Plan` 分派矩阵与 `findLineEndVertex` 稳定 ID 解析。

---

## 8. 文件

| 文件 | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchCreateTool.ts` | line v2 分派、写目标 pin、链状态、失败回滚、Midline 保持 v1-only |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-line-v2-logic.ts` | 新增：可用性/分派、单 createEntity 批次、链锚点解析、本地 fail-closed |
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts` | builder 透传 `vertexAttachments`；成功结果可选 `designView` |
| `luban-cad/apps/web/src/modules/part-studio/hooks/useSketchSystem.ts` | `applyV2Edit` 成功结果追加刷新后 `designView`（additive） |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-line-v2.test.ts` | 新增 20 tests |
| `luban-cad/apps/web/src/modules/part-studio/test/useSketchSystem.sketch-v2-editor.test.ts` | 增加 `designView` 断言（未放宽既有断言） |
| `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json` | line v2 稳定错误文案键 |

---

## 9. 未做 / 未决风险

**未做（诚实登记）**：

- ~~真栈 UI e2e~~ **2026-12-09 后续**：`C13-CONIC-ATTACH-UI-E2E-EVIDENCE-2026-12-09.md`
  的 attach cell 已在隔离真栈 UI 中实际使用 `Sketch.Line` v2 写路径（一次
  `applySketchEdit` 单 line），并随后由 conic 附着到其两端点；覆盖点击/提交，
  但未单独覆盖本工具的写目标切换/预览视觉与整链 one-undo 编组。
- 其他工具族（Midline/矩形/圆/弧/多边形/样条/贝塞尔）、约束/尺寸/编辑工具。
- 通用坐标自动焊接推断（见 §5）；v2 设计从真实树入口进入编辑仍被现有
  FeatureTree v2 编辑门阻断（本切片不是产品入口）。
- capability 翻转 / CCB / 发布；C2 完成、v1 退役、v1/v2 全量 1:1 均未宣称。

**未决风险**：

1. **entity idMap 键约定**：链解析依赖服务端 `idMap` 以 create op 的 `draftKey`
   返回 entity stable id。若后端使用不同键，链会安全重置
   （`chain-unresolved`），不会写错几何，但连续绘制退化为每段独立线。
2. **设计读面时序**：工具成功依赖 `applyV2Edit` 返回的刷新 `designView`；读面
   刷新失败时链安全重置（本段已提交，不伪造顶点）。
3. **平面帧**：若工具安装时 v2 设计尚未加载（平面不同于 store 回退帧），提交
   以零写失败封闭；需重启工具。安装后加载的设计不会静默改帧。
4. **外部编辑**：链点击之间若上一段被外部编辑/删除，提交以
   `chain-mismatch`/服务端稳定码零写拒绝，不静默重连。
5. **每段一事务**：连续链 N 段 = N 个 v2 事务（与 v1 line 逐段提交一致）；本切片
   未做整链 one-undo 编组。

---

## 10. Gate / 结论

- **Gate 不变**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动。
- **不是 C2 完成**：仅 `Sketch.Line` v2 写路径垂直切片（默认 off、单元证据）；
  Midline 与通用自动焊接推断明确后置；真栈/undo/冷开证据未采集。
- **不是产品启用 / v1 退役 / 1:1**：无 capability 翻转、无 CCB、无 release；
  v1 路径完整保留（C5 前不删除）。
