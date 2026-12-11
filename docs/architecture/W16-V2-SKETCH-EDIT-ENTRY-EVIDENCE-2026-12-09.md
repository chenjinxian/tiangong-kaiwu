# W-16 v2 草图编辑入口证据（2026-12-09）

状态：**实现完成（default-off）**。本切片只接线 FeatureTree 的既有草图编辑入口；
不改 shared/RPC/契约/能力，不改 C2 工具/尺寸/约束、C3/C4、W-03 文件（FeatureTree 除外）。
真栈 UI / undo / 冷开 / CCB 未在本切片验证；G0/G1/Stage1 Gate 结论不变。

## 1. 开关与判定

- **入口开关**（`internal/sketch-v2-edit-entry.ts::isSketchV2EditEntryEnabled`）：
  仅当 `VITE_SKETCH_V2_EDITOR=enforce` **且** `VITE_SKETCH_V2_MODE≠off` 时为真。
  两个值都由既有 resolver（`resolveSketchV2EditorMode` / `resolveSketchV2Mode`）
  解析；缺省/非法 fail-closed 到 off。默认/off/shadow（以及 editor enforce +
  read off）构建：零 `getSketchDesign` 探针，`featureEditBlocked` 原门与
  legacy `SketchDialog` 路径逐字不变。
- **明确 v2 身份**（`identity.kind==='v2'`，含 `paramsVersion:2`）：入口 enforce
  组合下放行；仍必须做一次只读 `getSketchDesign` 以取得 v2 设计平面。探针报
  `sketch/not-v2`/`migration-required`（身份矛盾）→ `web-sketch-v2-edit-entry/
  identity-mismatch` fail-closed，绝不按 legacy 进入。
- **身份不明确**（legacy 行）：enforce 组合下用只读 `getSketchDesign` 探针判定
  （复用 C3b `classifySketchV2DesignRead` 的同一判定语义，无第二套大分类）：
  - `ready` → v2 路径；
  - `sketch/not-v2` / `sketch/migration-required` → legacy 原路径；
  - 其它 unavailable / invalid / 传输失败 → fail-closed 稳定错误（不打开 legacy
    对话框、不进入草图模式）。
- **平面**：v2 路径只取 design read 的 `definition.plane.resolvedFrame`（经 C3b
  `sketchPlaneDtoFromV2Frame` 同一严格帧校验），不读树行 legacy `params.plane`；
  帧非法 → `web-sketch-v2-edit-entry/invalid-plane` 稳定码 fail-closed（不按 XY
  缺省进入）。
- **非法 v2 身份**：任何模式恒 fail-closed（沿用 `featureIdentityInvalid` /
  `partStudio.rpcV2.writeBlocked`）。

## 2. 入口覆盖

三路现有入口统一经 `handleEditSketch`（未新增第二套路由）：

| 入口 | 行为 |
|---|---|
| 草图行双击 | `sketchEditEntryBlocked` → `handleEditSketch` |
| 草图行右键「编辑…」 | 同一门 + 同一 helper；菜单收合 |
| 特征行「编辑 <基础草图>…」 | 同一门 + 同一 helper（`profileSketchNode`） |

- **v1 路径（逐字回归）**：`enterSketch(node.id)` → `setActiveSketchPlane(
  params.plane ?? null)` → `openSketchDialog(node.id)`；enforce 组合下探针为
  `not-v2`/`migration-required` 时仍走该序列。
- **v2 路径**：`enterSketch(node.id)` → `setActiveSketchPlane(v2 design plane)`；
  **不调用 `openSketchDialog`**（legacy SketchDialog 的 ✓ 走 legacy
  `updateSketch`，会改写 v2 载荷）。
- 删除/隐藏/抑制/粘贴目标等不改写 params 的入口未改动。

## 3. 错误与并发

- 探针失败在特征段渲染本地化错误行（`data-testid=
  "part-studio-sketch-edit-entry-error"`，附 `data-v2-error` /
  `data-v2-error-path`），文案 key `partStudio.tree.sketchV2EditUnavailable`
  （zh-CN/en 双语）。失败时选择态保持、零进入、零写、不打开 legacy 对话框。
- 稳定码：`web-sketch-v2-edit-entry/connection-unavailable` /
  `web-sketch-v2-edit-entry/design-read-failed` /
  `web-sketch-v2-edit-entry/identity-mismatch`；后端/共享码（如
  `sketch/format-unavailable`、`rpc-v2/*`）经 C3b 分类器原样透出
  （unavailable 包装为 `web-sketch-v2-output/design-unavailable`，invalid 为
  `web-sketch-v2-output/design-invalid`——复用同一分类语义的既有稳定码前缀）。
- 重复点击：同节点在途探针直接忽略（不重发）；不同节点：epoch 递增，
  迟到的旧探针结果丢弃，最新点击落地。

## 4. 变更文件

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-entry.ts`（新增，
  开关/只读探针/平面帧错误语义）
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
  （`sketchEditEntryBlocked` 门、`handleEditSketch` v2 路由、错误行、三路入口）
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureTree.test.tsx`
  （W-16 用例）
- `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json`
  （`tree.sketchV2EditUnavailable`；两文件工作区另有本切片之前的未提交 C3b 词条）

## 5. 测试实际计数

| 命令 | 结果 |
|---|---|
| `vitest run src/modules/part-studio/test/FeatureTree.test.tsx` | **1 file / 113 tests passed** |
| `vitest run useSketchSystem.sketch-v2-editor / useSketchSystem.sketch-v2 / sketch-v2-output-ui / sketch-v2-editor` | **4 files / 79 tests passed** |
| `vitest run`（web 全量） | **235 files / 4165 tests passed**（基线 235/4152，+13） |
| `tsc --noEmit`（apps/web） | 通过（无输出，exit 0） |
| `eslint FeatureTree.tsx sketch-v2-edit-entry.ts FeatureTree.test.tsx` | 通过（无输出，exit 0） |

W-16 新增 13 个用例（11 个 `it` + 1 个 `it.each` 展开 2 例），覆盖：
- 默认 off / editor shadow / editor enforce + read off：v2 行仍禁入、零探针、
  v1 双击原对话框与 params 平面逐字回归；
- 双击 / 右键「编辑…」/ 特征行「编辑 <基础草图>…」三路 v2：`enterSketch`
  被调用、`openSketchDialog` 不调用、平面取 v2 design 而非 legacy params、
  零 legacy `getSketch`/写 RPC；
- enforce 下 v1 探针 `sketch/not-v2` / `sketch/migration-required` → legacy 原路径
  （params 平面 + SketchDialog）；
- v2 unavailable / invalid：本地化错误行、零进入、不开 legacy 对话框；
- 显式 v2 身份 + 探针 legacy：identity-mismatch fail-closed；
- 同节点重复点击只发一次探针；跨节点竞态迟到的旧结果丢弃。

全量运行日志含 `SketchEntityPicker` 的 jsdom `HTMLCanvasElement.getContext`
警告（既有测试环境噪声，未导致任何测试失败）。

## 6. 未做 / 未决风险

- **未做真栈 UI / undo / 冷开 / CCB 验证**：本切片只做 jsdom/mock RPC 单测；
  真栈双击进入 v2 编辑、撤销语义与冷重开未验证。
- enforce 组合下 v1 草图编辑会多一次 `getSketchDesign` 只读探针；旧后端无该
  方法时按 fail-closed 处理（显式 opt-in 的预期行为）。
- 错误码复用 C3b 分类器的 `web-sketch-v2-output/*` 稳定前缀（判定语义单一来源），
  若后续需要入口专属码需先统一分类器归属。
- 未宣称 v2 全量/1:1；未改 shared/RPC/契约/能力；未新增第二套编辑路由。
- **Gate 不变**：G0 NO-GO / G1 formal 0/15 / Stage1 未启动；无发布声明。
