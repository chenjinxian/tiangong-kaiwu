# Public blocked-capability gate（N3/N3B/N3C/N3D/N3E，2026-12-06）

> **状态：public core / editor / web 入口已实现 fail-closed 能力门；定向测试通过。
> native 运行时握手（X-07 退出项）已实现并通过定向 native/public 测试。N7-FIX3
> （2026-12-07）已把剩余 public core 非 op BRep 入口（snap、geometry containment、
> export/part graphics、generateElementMeshes、simplifyElementGeometry、native tile
> generation、`ElementGraphics.ts` helper）前置同一握手，并在真实 addon 上通过定向
> 测试。N9C 已在隔离栈跑 N3B 零写真栈 e2e（§3.2，PASS）。G3（2026-12-07）在同一类
> 隔离栈分别用 rebuilt addon（握手 2/38）与 pre-handshake addon 跑了 N3C 握手
> 正向/缺失真栈路径，并覆盖 N3E editor IPC unknown/thicken/face-delete 门：
> **N3C 握手正向/同步缺失路径、N3E editor IPC 门为隔离栈 PASS；feature 异步求值
> 为 PARTIAL（写 op 接受、异步 status=1、零 native，但稳定码未回到 IPC/UI）；
> N3C 未知数值 op、N3D 请求快照 accessor/Proxy、getMassProperties/
> updateElementGeometryCache/generateElementGraphics 三个非 op 入口仍
> NOT COVERED**（§3.2）。这不是 S-11
> 关闭、不是发布/Gate 结论；X-07 例外保持 open（剩余残余为进程内旁路、真栈
> 未覆盖项、发布产物、托管 native CI）。**2026-12-07 DOCS-FINAL3 最终复核：
> X-07 另记录 public Element/GeometryPart BRep write/restore（convert/write 边界）
> 未门控、native build wiring 3 个可提交 hunk 未提交、`BRepData` tag 经 public TS
> round-trip 降级、既有 native static-gate drift（§3.3）；X-07 仍 open，无 release/
> artifact 1.88/真栈/Gate/Stage 关闭。** **2026-12-07 X-07 write/restore 最小切片
> 已将标准 public 路径（`EditTxn.insertElement`/`updateElement` +
> `GeometricElement3d`/`GeometricElement2d`/`GeometryPart` 的 serialize/deserialize
> convert 边界）前置同一运行时握手（§2 末行、§3.1 新增行）：非 BRep 写入不受影响，
> binary `geometryStream` 按设计跳过；handler mutation/TOCTOU、binary stream、`BRepData`
> tag 降级、native build wiring 未提交、`_nativeDb` 旁路、发布/Linux/CI/真栈
> 残余不变，X-07 仍 open。**
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release**。
> 本文只使用公开/脱敏事实；不写私有仓路径、native 构建日志或客户数据。

---

## 1. 范围与结论

本切片把 ADR-MAP-10 中 blocked-license / blocked-kernel 的能力边界从“文档/UI 隐藏”
提升到**公共调用边界**：

- **Thicken / ThickenSheet**：在 public core、editor IPC、editor frontend、web UI
  入口均返回稳定的 `blocked-license`；不进入 native 几何调用。
- **DeleteFaces / face 删除**：在 public core、editor IPC、web 子实体删除入口返回
  稳定的 `blocked-kernel`；**edge-only 删除保留**（严格边白名单）。
- **unknown op**：在 checked-in PSBRep baseline（interfaceVersion **2** / **38**
  ops）之外的数值 op 返回 `blocked-unknown-capability`。
- **native 运行时握手（X-07 退出项已实现，2026-12-06）**：重建的 addon 暴露
  `getPSBRepInterfaceVersion` / `getPSBRepOperationCount` / `isPSBRepCompatible`
  （只读 `BRepInterface` getter，无 ABI 变化）；`NativeLibrary.ts` 同步声明。
  editor `SolidModelingCommand.onStart` 与首个 native dispatch、core
  `IModelDb.createBRepGeometry` / `elementGeometryCacheOperation` 在 native 前调用
  该握手；API 缺失/非数字/异常/版本或 opCount 不匹配 → `blocked-unknown-capability`
  且零 native op。checked-in baseline 2/38 保留为纵深防御。
- **非 op public core 入口（N7-FIX，2026-12-06）**：`IModelDb.getMassProperties`、
  `elementGeometryRequest`、`updateElementGeometryCache`、`generateElementGraphics`
  也在 native 前调用同一运行时握手。`elementGeometryRequest` 在 guard 前把请求
  一次性快照为 plain data（own enumerable data property；拒绝 accessor/Proxy/
  未知 key），仅快照中的 `skipBReps=true` 放行（native 在该路径跳过
  ParasolidBRep），guard 与 native 只消费同一快照；真实 mutation 窗口是 native
  读取 `elementId`/`onGeometry` 时触发的 accessor，accessor 无法在 native 读取
  期间翻转 `skipBReps`（`onGeometry` 回调改写用例只证明快照隔离，不声称回调是
  真实窗口）；其余入口（含纯 2D 请求）无法在 native 前可靠区分
  几何类型，pre-handshake addon 上四个非 op 入口整体 fail-closed（含 2D），这是
  刻意的兼容性限制（显式 `skipBReps=true` 快照路径除外）。
- **剩余非 op public core 入口（N7-FIX3，2026-12-07）**：`IModelDb.requestSnap`、
  `getGeometryContainment`、`exportGraphics` / `exportGraphicsAsync`、
  `exportPartGraphics` / `exportPartGraphicsAsync`、`simplifyElementGeometry`、
  `IModelDb.tiles.requestTileContent`、RPC-only 的
  `IModelReadRpcImpl.generateElementMeshes`，以及导出的 `ElementGraphics.ts`
  internal helper，均在 native dispatch 前调用同一运行时握手；失败稳定
  `blocked-unknown-capability` 且零 native 调用。helper 在 `IModelDb.generateElementGraphics`
  与 `IModelTileRpcImpl.requestElementGraphics` 汇合，握手放在该单一 native choke
  point。上述入口无法在 native 前可靠区分 2D/BRep（snap/containment/export/mesh
  请求不含几何类型；tile 生成只含 tree/content id），pre-handshake addon 上整体
  fail-closed（含 2D）是刻意兼容性限制；`simplifyElementGeometry` 即使
  `convertBReps:false` 也 fail-closed（native 未承诺该路径跳过 BRep）。纯读取的
  `tiles.getTileContent` 与元数据 `tiles.requestTileTreeProps` 不启动 native 几何
  生成、不进入 BRep admin，故不设门。
- **本机装载事实（19:28）**：workspace 与 `dist-backend/modeling-server` 已由
  sanctioned 脚本替换为 rebuilt addon（SHA-256 `5E8E58…D80B16`，2/38；lockfile
  未变）。`dist-backend` 是 **dev-build overlay，不是发布产物**。
- **X-07 残余（G3 后）**：N9C 隔离栈完成 **N3B narrow 真栈 PASS**；G3（2026-12-07）
  在同一类隔离栈完成 **N3C 运行时握手正向（2/38）与缺失（pre-handshake addon，
  零 native 派发）真栈 PASS**，以及 **N3E editor IPC 门**（unknown method /
  thicken / delete-face / malformed）真栈 PASS（§3.2）。仍未做：N3C 未知数值
  op 的页面/IPC 真栈入口（无公开入口）、N3D 请求快照 accessor/Proxy 真栈负例
  （浏览器 IPC 结构化克隆不可达）、`getMassProperties`/
  `updateElementGeometryCache`/`generateElementGraphics` 三个非 op 入口的真栈
  负例、发布产物携带/记录新 addon、托管 native CI。官方 Linux addon 无该 API
  （使用新 core 时上列入口整体 fail-closed（含 2D），仅显式 own enumerable data
  `skipBReps=true` 快照路径除外）；进程内 `_nativeDb` / `IModelNative.platform`
  旁路（internal symbol）无法由 public API 关闭，仍需进程边界/评审约束。
  **2026-12-07 DOCS-FINAL3 最终复核残余（仍 open，未关闭）**：public
  Element/GeometryPart BRep write/restore（convert/write 边界）尚未前置握手，
  真栈负例未跑；native build wiring 以 3 个可提交 hunk 存在于
  `iTwinBRepCore.cmake`/`BRepCore.mke` + root node interface checks，但
  **未提交**；`BRepData` tag 可经 public TS round-trip 降级；存在预存 native
  static-gate drift。本文不宣称 S-11 关闭、X-07 关闭或 Gate 通过。

---

## 2. 入口矩阵

| 层 | 入口 | 行为 | 证据（公开路径） |
|---|---|---|---|
| native addon | module exports | `getPSBRepInterfaceVersion` / `getPSBRepOperationCount` / `isPSBRepCompatible`（仅 `ITWIN_ENABLE_PSBREPGEOMETRY` 构建存在；缺失即消费方 fail-closed）；底层只读 `BRepInterface::GetInterfaceVersion/GetPSBRepOperationCount/IsCompatible`，不改 BRepCore ABI | `imodel-native/iModelJsNodeAddon/IModelJsNative.cpp`、`api_package/ts/src/NativeLibrary.ts`、`tools/smoke-psbrep-handshake.js` |
| core-common | `BRepGeometryOperation` | 移除 `Thicken = 6` 成员；移除 `BRepThickenProps`；新增 exhaustive `BREP_GEOMETRY_OPERATION_POLICY` / `BRepGeometryCapability` | `itwinjs-core/core/common/src/geometry/ElementGeometry.ts`；`common/api/core-common.api.md` |
| core-common | `BRepGeometryCreate.parameters` | 联合类型不再包含 `BRepThickenProps` | 同上 |
| core-backend | `IModelDb.createBRepGeometry` | 公共 `@alpha` 方法内、native 调用前：op 6 → `blocked-license`；未分类/未知 op → `blocked-unknown-capability`；否则按 policy 放行。放行后、native 前调用运行时握手（loaded addon 版本/op 数/IsCompatible），失败 → `blocked-unknown-capability` 零 native op | `itwinjs-core/core/backend/src/IModelDb.ts`、`core/backend/src/internal/NativePlatform.ts`；`core/backend/src/test/BRepGeometryGuard.test.ts` |
| core-backend | `IModelDb.elementGeometryCacheOperation` | 公共 `@beta` 方法内、native 调用前：op 16（ThickenSheets）→ `blocked-license`；op 22（DeleteSubEntity）→ edge-only 严格白名单（face → `blocked-kernel`，畸形/未知 → `blocked-unknown-capability`）；baseline 之外 → `blocked-unknown-capability`；放行后、native 前执行同一运行时握手 | 同上；`core/backend/src/test/ElementGeometryCacheOperationGuard.test.ts`；`core/backend/src/test/standalone/GeometryStream.test.ts`（thicken surfaces） |
| core-backend | 非 op BRep 入口（N7-FIX） | `IModelDb.getMassProperties`、`elementGeometryRequest`、`updateElementGeometryCache`、`generateElementGraphics` 在 native 前执行同一运行时握手：缺失/partial/非数字/异常/版本或 opCount 不匹配 → `blocked-unknown-capability` 零 native op；新 addon 2/38 合法路径通过。`elementGeometryRequest` 先做一次性 plain-data 快照（own enumerable data property；拒绝 accessor/Proxy/未知 key），仅信任快照中的 `skipBReps=true`（native 跳过 ParasolidBRep），guard 与 native 只消费同一快照 | `itwinjs-core/core/backend/src/IModelDb.ts`；`core/backend/src/test/NonOpBRepEntryHandshake.test.ts`、`core/backend/src/test/standalone/NonOpBRepEntryHandshake.test.ts` |
| core-backend | 剩余非 op BRep 入口（N7-FIX3） | `IModelDb.requestSnap`、`getGeometryContainment`、`exportGraphics`/`exportGraphicsAsync`、`exportPartGraphics`/`exportPartGraphicsAsync`、`simplifyElementGeometry`、`tiles.requestTileContent`、`IModelReadRpcImpl.generateElementMeshes` 以及 `ElementGraphics.generateElementGraphics` internal helper 在 native dispatch 前执行同一运行时握手；old/partial/非数字/异常/version 3/opCount 37 → `blocked-unknown-capability` 零 native，匹配 2/38 → native once。`tiles.getTileContent`（读取既生成 blob）与 `tiles.requestTileTreeProps`（元数据）不启动 native 几何生成，不设门 | `itwinjs-core/core/backend/src/IModelDb.ts`、`ElementGraphics.ts`、`rpc-impl/IModelReadRpcImpl.ts`、`internal/PSBRepRuntime.ts`；`core/backend/src/test/NonOpBRepEntryHandshake.test.ts`、`core/backend/src/test/standalone/NonOpBRepResidualHandshake.test.ts` |
| core-backend | public BRep write/restore（X-07 最小切片，2026-12-07） | `EditTxn.insertElement`/`updateElement` 在 `verifyWriteable` 之后、cache/native dispatch 与 catch 之外；`GeometricElement3d`/`GeometricElement2d`/`GeometryPart` 的 `serialize`/`deserialize` 在 native convert 前。保守检测 `geom` entry 的 `brep`、builder `entryArray` entry `opcode===25`、BRep-bearing 数组；own-data/descriptor-aware，accessor/Proxy/继承/歧义形状 fail closed；binary `geometryStream` 按设计跳过（native 原样拷贝）。可能含 BRep → 既有握手；old/partial/version 3/opCount 37 → `blocked-unknown-capability` 零 native insert/update/convert；匹配 2/38 → native once；非 BRep 写入在 pre-handshake addon 上不受影响。不改 `IModelDb.saveChanges`、不门控所有 element 写入、不改 core-common builders | `itwinjs-core/core/backend/src/internal/PSBRepRuntime.ts`、`EditTxn.ts`、`Element.ts`；`core/backend/src/test/ElementGeometryWriteHandshake.test.ts` |
| core-backend | 请求快照 | 每次公共调用先把请求 deep-copy 为一次性 plain-data snapshot（null prototype）；拒绝 accessor/Proxy/cycle/超深/稀疏数组/未知 key/不可复制 typed array；guard 与 native 只消费同一 snapshot；回调按引用保留 | 同上；N3D 测试用例 |
| editor-common | `EDIT_IPC_METHOD_POLICY` | `thickenSheets: "blocked-license"`；`deleteSubEntities: "edge-only"`；新增 IPC 方法必须分类，否则运行时 fail-closed | `luban-cad/packages/editor/common/src/BlockedCapabilities.ts` |
| editor-common | 稳定错误契约 | `blocked-license` / `blocked-kernel` / `blocked-unknown-capability` + canonical messages | 同上 |
| editor-backend | `EditBuiltInCommand.thickenSheets` | 直接抛 `blocked-license`，不进入 native | `luban-cad/packages/editor/backend/src/EditBuiltInCommand.ts` |
| editor-backend | `EditBuiltInCommand.deleteSubEntities` | edge-only 严格白名单；face `blocked-kernel`；畸形/未知 `blocked-unknown-capability` | 同上 |
| editor-backend | `NativeInterfaceContract` | 编译期 enum ↔ checked-in PSBRep baseline（interfaceVersion 2 / 38 ops）校验，不匹配 fail-closed；**运行时握手**：`SolidModelingCommand.onStart` 与首个 native dispatch 调用 addon `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`，API 缺失/非数字/异常/不匹配 → `blocked-unknown-capability` 零 native op；每命令实例只握手一次 | `luban-cad/packages/editor/backend/src/NativeInterfaceContract.ts`、`EditBuiltInCommand.ts`、`NativeInterfaceContract.generated.ts` |
| editor-frontend | 工具注册 | `BLOCKED_EDIT_TOOL_IDS` 含 `ThickenSheets`；该类不注册/不进入 Agent catalog；`DeleteSubEntitiesTool` 只接受 edge | `luban-cad/packages/editor/frontend/src/SolidModelingTools.ts` |
| web | ribbon/capability | `thicken: 'gated'`、`deleteFace: 'gated'`；点击走能力引导，不产生静默 toolId | `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`、`ribbon/ribbon-registry.ts` |
| web | 子实体删除 | 在 `startCommand`、geometry cache 与 native IPC 之前：face → `blocked-kernel`；非 edge/畸形 → `blocked-unknown-capability`；edge-only 删除保留并可 undo | `luban-cad/apps/web/src/modules/part-studio/canvas/subentity-delete.ts`、`face-delete-policy.ts`、测试 |

---

## 3. 测试与结果（2026-12-06 INT 实测）

| 命令 | 实际结果 |
|---|---|
| `corepack pnpm@10 --filter @luban-cad/shared run test`（N3 时点） | 43 files / 1363 tests PASS，exit 0（2026-12-07 DOCS-CLEAN3 当前最终 47 files / 1620 tests，R1-FIX 时 1619，R2-WEB-FIX +1；G6-FIX 46/1578、FIX3 46/1574 为历史） |
| `corepack pnpm@10 --filter @itwin/editor-backend run test` | 4 files / 65 tests PASS，exit 0 |
| `corepack pnpm@10 --filter @itwin/editor-frontend run test` | 5 files / 33 tests PASS，exit 0 |
| `corepack pnpm@10 --filter @luban-cad/web run test` | 195 files / 3087 tests PASS，exit 0（G9 回归 195/3107；DOCS-FINAL2 **200 files / 3223 tests PASS**；DOCS-FINAL3 最终 **202 files / 3272 tests PASS**，build/lint/typecheck:e2e PASS） |
| `corepack pnpm@10 exec vitest run src/modules/workspace-runtime`（web） | 10 files / 62 tests PASS，exit 0 |
| `npm run -s build`（`core/common`）+ `npx vitest run src/test/BRepGeometryOperation.test.ts` | build PASS；1 file / 3 tests PASS，exit 0 |
| `npm run -s build`（`core/backend`） | PASS，exit 0（tsc 增量缓存未重写产物） |
| `npx mocha --no-config ... lib/cjs/test/ElementGeometryCacheOperationGuard.test.js lib/cjs/test/BRepGeometryGuard.test.js` | **60 passing**，exit 0 |
| `npx mocha --no-config ... lib/cjs/test/standalone/GeometryStream.test.js --grep "thicken surfaces"` | **1 passing**，exit 0 |
| `corepack pnpm@10 exec tsc --noEmit` / `run build` / `run lint`（web） | 全部 PASS，exit 0 |
| `corepack pnpm@10 --filter @itwin/editor-common/backend/frontend run build` + `run lint` | 全部 PASS，exit 0 |
| `corepack pnpm@10 --filter @luban-cad/viewer run build` | PASS，exit 0 |
| `node --test scripts/check-modeling-freeze.test.mjs scripts/check-contract-bundle.test.mjs scripts/check-contract-freeze.test.mjs` | 27/27 PASS，exit 0 |
| `node scripts/check-modeling-freeze.mjs` | 31 modules OK，exit 0 |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；WARN `source.dirty=true`，exit 0 |
| `node scripts/check-contract-bundle.mjs --mode release` | **FAIL（dirty 被拒）**，exit 1（预期） |
| `node scripts/check-contract-freeze.mjs` | PASS，exit 0 |
| `node scripts/check-ci-test-coverage.mjs` | OK（6 packages with tests；1 allowlisted），exit 0 |

> 注：一次误用 mocha 配置曾展开全量 core-backend spec（观察到 14 failures，分布在
> GeometryStream/ExportGraphics/TileTree 等；本轮未归因、未复跑全量 core）；该次
> 结果不作为本切片或全量 core 结论。上述表格只使用 `--no-config` 的定向结果。
>
> 注（2026-12-07 G9 回归；G6-FIX 前基线）：shared 46/1574（G6-FIX 后 46/1578）、
> viewer 2 files/35、editor-backend 4/65、editor-frontend 5/33、web 195/3107（DOCS-FINAL2 200/3223；DOCS-FINAL3 最终 202/3272）
> 全 PASS；shared/viewer/editor/web build 与 lint 日志无错误输出；gate 检查
> `check-modeling-freeze`（当时 `4f3139ef…`；G6-FIX 后 `c62d1a58…`）、
> `check-contract-freeze`（1.87.0/1.1.0）、`check-contract-bundle --mode ci`
> （dirty）与 `verify-capability-ledger` 全 exit 0，`--mode release` 因 dirty
> 被拒（exit 1）。回归前后 `git status`/`git diff` 哈希一致（未改工作树）；
> 不是 Gate/发布证据。
>
> 注（2026-12-07 DOCS-CLEAN）：上述 §3 表格与 G9 注为历史记录；clean commit
> `728ae63aab` 上 bundle 为 `a59829b6…`（source clean、`dirtyEntryCount=0`），
> `--mode ci`/`--mode release` 均 PASS（clean commit 已 push（HEAD=origin=06cb818307）、未 release；Gate 不变）。
>
> 注（2026-12-07 R1/R1-FIX/DOCS-CLEAN3 clean bundle）：Feature RPC 已 bump
> **1.88.0**（ADR-MAP-16 DRAFT）；R1-FIX 工作树 bundle `37a9504c…`
> （`df1a8c8c…`、`dirtyEntryCount=25`）为历史；DOCS-CLEAN2/R1 clean
> `36df28a2…`/`745410db…` 为历史 clean 时点；当前 clean commit `0e04e95d…`
> 上重生成 `15c234d9…`（clean，ci/release PASS；已 push（HEAD=origin=06cb818307）、未 release；Gate 不变）。
> R2-BACKEND/R2-WEB 的默认 off/只读局部切片不改变本节 blocked-capability 门。
>
> 注：web vitest 的 **195** 个 test files 含 `e2e/azuriteEndpoint.unit.test.ts`
> （vitest 只排除 `e2e/**/*.spec.ts` 与 `e2e/examples/**`）；
> `check-ci-test-coverage.mjs` 统计 `src` 下 **194** 个 test files。两者口径不同，
> 均以各自命令输出为准。

### 3.1 X-07 运行时握手 addendum（2026-12-06 INT 实测）

> 本节晚于 §3 的 INT 基线；editor-backend 为 **4 files/65 tests**，core guards
> 由 60 增至 **71 passing**，N7-FIX 后再增至 **105 passing**（71 + 34 个非 op
> 入口用例），N7-FIX2 后为 **113 passing**（71 + 42 个非 op 入口用例），
> N7-FIX3（2026-12-07）后为 **194 passing**（+81 个剩余非 op 入口用例）；
> 真实 addon standalone 合计 **6 passing**。§3 表格已按当前计数修正。

| 命令 | 实际结果 |
|---|---|
| `node tools/smoke-psbrep-handshake.js <native addon staging>/imodeljs.node`（imodel-native） | **HANDSHAKE SMOKE PASS**：addon 导出 3 函数；版本=manifest 2、opCount=38；exact-match true/false 正确；缺失/字符串/非整数入参均抛错 |
| `ctest -R "NativeInterfaceFreezeCheck|NativeInterfaceManifestCheck|BRepCoreTest$"`（Release 构建树） | **3/3 PASS**，exit 0 |
| `ctest -R "^PSBRepGeometryTest$"` | **1/1 PASS**（15.76 s），exit 0 |
| `npx mocha --no-config ... BRepGeometryGuard.test.js ElementGeometryCacheOperationGuard.test.js`（core-backend） | **71 passing**，exit 0（新增 runtime mismatch/missing API/partial/non-number/throwing/≤0 native 用例） |
| `npx mocha --no-config ... BRepGeometryGuard.test.js ElementGeometryCacheOperationGuard.test.js NonOpBRepEntryHandshake.test.js`（N7-FIX） | **105 passing**，exit 0（四个非 op 入口 × old/partial/non-number/throwing/version 3/opCount 37 → 零 native；real addon 2/38 通过；`skipBReps` accessor 不豁免） |
| `npx mocha --no-config ... standalone/NonOpBRepEntryHandshake.test.js`（N7-FIX，真实 addon + SnapshotDb） | **2 passing**，exit 0（四个入口合法路径到 native；pre-handshake platform 四入口 fail-closed） |
| `npx mocha --no-config ... BRepGeometryGuard.test.js ElementGeometryCacheOperationGuard.test.js NonOpBRepEntryHandshake.test.js`（N7-FIX2） | **113 passing**，exit 0（新增 8 个快照/TOCTOU 用例：真实 mutation 窗口为 native 读取 `elementId`/`onGeometry` 时的 accessor，accessor 把原请求 `skipBReps` 改为 false，native 仍只看到快照 true、BRep 路径 0；另有 `onGeometry` 回调改写用例，仅证明快照隔离；elementId/onGeometry/replaceBReps accessor 零调用零 native；skipBReps accessor/Proxy/enumerable=false/未知 key 拒绝） |
| 上述定向 + `standalone/NonOpBRepEntryHandshake.test.js`（N7-FIX2） | **115 passing**，exit 0（真实 addon 接受 null-prototype 快照） |
| `npx mocha --no-config ... BRepGeometryGuard.test.js ElementGeometryCacheOperationGuard.test.js NonOpBRepEntryHandshake.test.js`（N7-FIX3） | **194 passing**，exit 0（剩余非 op 入口 × old/partial/非数字/异常/version 3/opCount 37 → `blocked-unknown-capability` 零 native；匹配 2/38 → native once；`requestSnap` 经 stub 的 `IModelNative.platform` 计数；`generateElementMeshes` 经 `IModelReadRpcImpl` 计数；`ElementGraphics` helper 直调） |
| `npx mocha --no-config ... standalone/NonOpBRepEntryHandshake.test.js standalone/NonOpBRepResidualHandshake.test.js`（N7-FIX3，真实 addon + SnapshotDb） | **6 passing**，exit 0（snap/containment/export/part/simplifyElementGeometry/generateElementMeshes/ElementGraphics helper/tile generation 真实 native 合法路径；pre-handshake platform 全入口 fail-closed） |
| `npx mocha --no-config ... lib/cjs/test/ElementGeometryWriteHandshake.test.js`（X-07 write/restore，2026-12-07） | **76 passing**，exit 0（EditTxn insert/update + Element/GeometryPart serialize/deserialize：missing/old/partial/version 3/opCount 37 → `blocked-unknown-capability` 零 native；匹配 2/38 → native once；非 BRep `geom`/builder 与 binary `geometryStream` 不阻断；accessor/Proxy/继承/稀疏数组/非数组值 fail closed，accessor 不被调用） |
| 上述 X-07 write/restore 文件 + `NonOpBRepEntryHandshake` + `BRepGeometryGuard` + `ElementGeometryCacheOperationGuard`（2026-12-07） | **270 passing**，exit 0 |
| `CI=true npm run extract-api`（core-backend，2026-12-07） | exit 0；`common/api/core-backend.api.md` / summary CSV 无 diff（internal 模块新增导出不进 public report） |
| `npm run -s build`（core/common + core/backend） | PASS，exit 0 |
| `corepack pnpm@10 --filter @itwin/editor-backend run test` | **4 files / 65 tests PASS**，exit 0（新增 onStart/首 dispatch 握手失败零 op、匹配合法 op、每实例一次） |
| `node scripts/check-contract-freeze.mjs` + `node scripts/check-contract-bundle.mjs --mode ci`（N7-FIX3） | PASS，exit 0；bundle 当时仅 WARN `source.dirty=true`（历史；2026-12-07 clean commit 后为 `a59829b6…`，ci/release PASS，未 push/未 release） |
| `corepack pnpm@10 --filter @itwin/editor-backend run build` / `run lint` | PASS，exit 0 |
| `node -e`：core `validatePSBRepRuntimeHandshake(realAddon,2,38)` + editor `assertPSBRepRuntimeHandshakeMatchesBaseline(realAddon)` | matched `{ok:true,2,38}`；旧 addon `{}`/版本 3/opCount 37 均 → `blocked-unknown-capability` |
| `scripts/replace-imodeljs-native.ps1` | typings 编译+overlay PASS（`NativeLibrary.d.ts` 出现 3 声明）；**19:28 已完成平台二进制替换**：workspace 与 `dist-backend` 的 `imodeljs.node` SHA-256 `5E8E58…D80B16`（2/38，lockfile 未变）；`dist-backend` 为 dev-build overlay，不是发布产物 |

> 注：core-backend 定向 lint 仅剩 `IModelDb.ts` 与 `IModelReadRpcImpl.ts` 的既有
> `@typescript-eslint/promise-function-async`（HEAD 已存在、非本切片引入）；
> N7-FIX3 新增/修改的 `internal/PSBRepRuntime.ts`、`ElementGraphics.ts`、两个测试
> 文件 lint 干净。
> 2026-12-06 19:28，sanctioned 替换脚本已把 rebuilt addon 链接进 workspace 与
> `dist-backend/modeling-server`（SHA-256 `5E8E58…D80B16`，handshake 2/38；
> lockfile 未变；`dist-backend` 为 dev-build overlay，不是发布产物）。本文的真实
> addon 校验使用 native addon staging（重建产物）与 workspace 新 addon；N9C
> 随后在隔离栈用 source MS + 新 addon 跑了 N3B 真栈 e2e（§3.2），未
> commit/push/发布。
>
> N7-FIX3 回归定向（真实 addon）：`standalone/TileCache.test.js` **3 passing**；
> `imodel/IModelElements.test.js --grep snapping` **1 passing**；
> `standalone/ExportGraphics.test.js` **30 passing / 3 failing**（BRep face
> symbology ×2、`minBRepFeatureSize`；`standalone/ElementMesh.test.js` 另 7
> passing）；`standalone/GeometryStream.test.js`
> **55 passing / 6 failing**（BRep data/transform/disjoint/sew/emboss）。这些失败
> 均为 native 三角化/数据数值断言，握手已通过（错误不是
> `blocked-unknown-capability`），与新增 guard 无因果关系；它们属于 §3 注记中
> 未归因的既有 native 基线失败簇，不作为 X-07 证据。
>
> 2026-12-07 X-07 write/restore 基线对照：`standalone/EditTxn.test.js` +
> `standalone/GeometryStream.test.js` + `standalone/InlineGeometryPartReferences.test.js`
> 在含新 guard 的构建上 **76 passing / 6 failing**；临时恢复 3 个源码文件到 HEAD
> 并重建后同组仍 **76 passing / 6 failing**（同一 BRep data/transform/disjoint/sew/
> emboss 既有 native 基线簇），确认不是本切片回归。未跑真栈。

### 3.2 真栈 e2e 实际覆盖矩阵（N9C + G3，隔离栈）

> 隔离栈：N9B bench Hub 镜像 `bench-ba98c27`、独立端口/卷、source MS；
> N9C 使用 rebuilt addon（PSBRep 握手 2/38），G3 分别使用 rebuilt addon（正向）
> 与 pre-handshake addon（缺失）。live 9 容器未触碰，结束后 `down -v`。
> 证据：N9C `docs/architecture/N9C-E2E-EVIDENCE-2026-12-06/`；G3
> `docs/architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`（均为脱敏 JSON/日志）。
> **命名限定：本节 G3 指 2026-12-07 的 N3C/N3E 隔离栈 e2e 运行批次，不是
> `10-ARCHITECTURE-HARDENING-PLAN` 的工业化 G3 Gate；Gate 状态不变
> （G0 NO-GO、G1 formal 0/15、Stage 1 未启动）。**

| 能力/路径 | 结果 | 实际覆盖 / 限制 |
|---|---|---|
| N3B 面删除 `blocked-kernel` | **PASS** | 画布菜单项可见但禁用、title 含稳定码、无 HITL/删除 toast、选择保持；blocked 尝试后特征树不变、零写 IPC 帧（基线后）。 |
| N3B Thicken gated | **PASS** | 点击进入能力引导对话框，不打开 feature dialog、不运行工具。 |
| N3B delete-face/Thicken 工具入口 | **PASS** | 工具注册表中无 `DeleteFace(s)`/`Thicken(Sheets)`；`OffsetFaces` 与 edge-only `DeleteSubEntities` 合法保留（**不声称所有工具不可达**）；`DeleteFace` key-in 不可达；Feature RPC `deleteFace` 返回 unknown method。 |
| N3B direct-edit IPC（basicManipulation/solidModeling）注入 | **NOT COVERED** | 页面无该注入入口；未用第二套注入手段绕过产品边界。G3 只通过页面自身 `IpcApp` 连接调用标准 editor channel，不伪造第二条 WS。 |
| N3C native 运行时握手正向（2/38 addon） | **PASS** | G3：isolated MS + rebuilt addon；`startCommand("solidModeling")` 成功；`requestElementGeometry` 到达 native；Part Studio sketch+extrude 真实触发 `createBRepGeometry`。插桩计数实测 `createBRepGeometry=1`、`processGeometryStream=2`（含页面基线调用）。 |
| N3C native 运行时握手缺失（pre-handshake addon，同步路径） | **PASS** | G3：旧 5.15.5 addon 无握手导出；`startCommand("solidModeling")` 与 `requestElementGeometry` 均在 native 前返回 `blocked-unknown-capability`（含 `handshake failed` 消息与 `iTwinErrorId.key`）；全部 7 个 native BRep 计数为 **0**（插桩在真实 `DgnDb` 实例边界）。 |
| N3C 握手缺失下的 Part Studio feature 异步求值 | **PARTIAL** | G3：sketch+extrude 的写 op 被接受（`applyFeatureOp` 返回 ok，属异步求值语义）；随后求值失败：特征树 status=1、`data-error=true`、无 body、零 native。**限制：稳定 `blocked-unknown-capability` 未回到该 IPC 结果/UI 文案**（只有 error 行）；同步 editor 路径才返回稳定码。 |
| N3E editor IPC unknown/thicken/face-delete 门 | **PASS** | G3：页面自身 IPC `callMethod`；unknown method → `blocked-unknown-capability`；`thickenSheets` → `blocked-license`；`deleteSubEntities` face → `blocked-kernel`；malformed/unknown type → `blocked-unknown-capability`；均零 native。**不声称 direct-edit 写执行已覆盖。** |
| N3C 未知数值 PSBRep op | **NOT COVERED** | 无公开页面/IPC 入口接受裸 BRep op；editor 方法策略会先拒绝未列名方法。证据降级为核心单测（BRepGeometryGuard / ElementGeometryCacheOperationGuard：194 passing 组合）。 |
| N3D 请求快照 accessor/Proxy/cycle 负例 | **NOT COVERED** | 浏览器 `IpcApp.invoke` 走结构化克隆，accessor/Proxy 在到达后端前已被求值/摊平；无法从页面构造。单元层证据：3 个 core guard 文件 **194 passing**；真实 addon SnapshotDb **2 passing**（`NonOpBRepEntryHandshake.test.ts`）。 |
| N3D 非 op BRep：`elementGeometryRequest` | **PASS（IPC 路径）** | G3：`BasicManipulationCommand.requestElementGeometry` 在 pre-handshake addon 上返回 `blocked-unknown-capability` 且 `processGeometryStream=0`。 |
| N3D 非 op BRep：`getMassProperties` / `updateElementGeometryCache` / `generateElementGraphics` | **NOT COVERED** | 空 B seed 无 body，`getMassProperties` 无 native 入口；`updateElementGeometryCache` 需 `solidModeling` 命令，pre-handshake 下 `startCommand` 已 fail-closed；`generateElementGraphics` 无页面直达入口。单元层证据同上（含 standalone 2 passing）。 |
| typed workspace E-01..E-07 | 混合 | E-01/E-02/E-03/E-05 PASS；E-04/E-06/E-07 PARTIAL（见 AIRR §14.5）。 |

**未覆盖项不因定向单测通过而升级为真栈证据。** 仍不宣称 S-11/X-07 关闭或
Gate/发布通过。

### 3.3 G3 隔离运行命令与清理（2026-12-07）

隔离栈（独立项目/卷/端口；live 9 容器未触碰）：

```powershell
docker compose -p tkg3-20261207a `
  -f docker-compose.yml -f scripts/bench/isolated-compose.override.yml `
  up -d postgres redis maildev azurite imodelhub webhook-agent
# imodelhub 使用 bench-ba98c27；webhook-agent 使用 backend-20261129b
# source MS :15401 + scripts/e2e-native-addon-instrumentation.cjs
# addon 路径由运行者本地提供（不 check-in）：
#   $env:N3C_NATIVE_ADDON_PATH = '<rebuilt addon | pre-handshake addon>/imodeljs.node'
#   $env:N3C_NATIVE_COUNTER_FILE = '<temp>/n3c-counter.json'
$env:E2E_HUB_URL='http://127.0.0.1:15400'
$env:E2E_MS_URL='http://127.0.0.1:15401'
$env:E2E_WA_URL='http://127.0.0.1:15402'
$env:E2E_AZURITE_ENDPOINT='http://127.0.0.1:11500'
# rebuilt addon 运行（正向）
powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1 -Modes on `
  -TestMatch 'n3-native-gate-positive\.spec\.ts$'
# pre-handshake addon 运行（缺失）
powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1 -Modes on `
  -TestMatch 'n3-native-gate-mismatch\.spec\.ts$'
docker compose -p tkg3-20261207a `
  -f docker-compose.yml -f scripts/bench/isolated-compose.override.yml down -v
```

- G3 的 MS 使用 `LUBAN_SOLVER_MODE=in-process` 与 `LUBAN_SOLVER_TENANT_MAP`
  本地 allowlist，仅为隔离 e2e 可执行性；**不是生产/LAN 推荐配置**。
- 两次运行均 `2 passed`（含 auth setup）；mismatch 另有 **2 skipped**（上面两个
  NOT COVERED 用例，Playwright 明确显示为 skipped，不是 pass）。
- teardown 后：隔离项目容器 **0**、隔离命名卷 **0**、隔离端口
  `15300/15400/15401/15402/11500` 全部 free；live 9 容器仍 healthy；临时
  counter/log/cache/compose-override 已删除；未 commit/push。

---

## 4. API report / rush change

- `itwinjs-core/common/api/core-common.api.md` 与
  `common/api/summary/core-common.exports.csv` 已按 core-common 变更重生成：
  新增 `BREP_GEOMETRY_OPERATION_POLICY` / `BRepGeometryCapability`；移除
  `BRepGeometryOperation.Thicken` / `BRepThickenProps`。报告同时带入既有 IPC
  `ipcConnection` 符号（C1 会话隔离变更，非 N3）。
- `itwinjs-core/common/changes/@itwin/core-common/luban-n3c-native-gate_2026-12-06.json`
  与 `.../@itwin/core-backend/luban-n3c-native-gate_2026-12-06.json` 已添加
  （`type: none`；描述能力门，不 bump 包版本）。
- **core-backend `extract-api`（X-29 已关闭，2026-12-06 N8）**：本节记录的是
  N3 时点状态；当时 API Extractor 报告既有 `BriefcaseManager.IncomingChangesetGate`
  release-tag 错误（`ae-incompatible-release-tags` + `ae-missing-release-tag`），
  登记为 **X-29**。**N8 已补 `@internal` 文档标签并由官方命令干净重生成
  `core-backend.api.md`/summary CSV；`npm run extract-api` 与
  `CI=true npm run extract-api` 均 exit 0，X-29 关闭**（见 `EXCEPTIONS.md` 与
  `ITWINJS_CORE_MODIFICATIONS.md` §0.5）。该问题与 N3C/N3D/N3E 无关。
- **X-07 core-backend 内部导出**：`internal/cross-package` 转发
  `tryGetNativePlatform` / `validatePSBRepRuntimeHandshake` 及
  `PSBRepRuntimeHandshakeNativeApi` / `PSBRepRuntimeHandshakeResult`（`@internal`），
  供 editor-backend 复用同一校验；N8 后已随干净 report 一并提取，无 public 漂移。
  X-07 例外本身仍 open（进程内旁路/真栈未覆盖项/发布产物/托管 native CI）。

---

## 5. 边界与残余

- **X-07 退出项已实现，但例外保持 open**：addon 运行时握手、core/editor 前置校验、
  native smoke + ctest、core/editor 定向测试均实际通过；N7-FIX 已把 core 非 op
  BRep 四入口纳入同一握手；N7-FIX2 把 `elementGeometryRequest` 改为 guard 前
  一次性 plain-data 快照，真实窗口的 `elementId`/`onGeometry` accessor 无法在
  native 读取期间翻转 `skipBReps`（回调改写用例只证明快照隔离）。N7-FIX3
  （2026-12-07）把 snap、geometry containment、export/part graphics（sync+async）、
  generateElementMeshes、simplifyElementGeometry、native tile generation 与
  `ElementGraphics.ts` internal helper 纳入同一握手；helper 是单一 native choke
  point。**2026-12-07 X-07 write/restore 最小切片**把 `EditTxn.insertElement`/
  `updateElement`（`verifyWriteable` 之后、cache/native dispatch 与 catch 之外）与
  `GeometricElement3d`/`GeometricElement2d`/`GeometryPart` 的 serialize/deserialize
  native convert 边界纳入同一握手；仅当 own-data/descriptor-aware 扫描判定
  `geom`/builder 可能含 BRep 时要求握手，非 BRep 写入在 pre-handshake addon 上
  不受影响；binary `geometryStream` 按设计跳过。**仍未关闭**：guard 不做 props
  快照，Element handler/其他 key getter 仍可在 guard 后、native 读取前改写同一
  对象（handler mutation/TOCTOU）；binary stream、`BRepData` tag 经 public TS
  round-trip 降级、native build wiring 3 个可提交 hunk 未提交、既有 native
  static-gate drift。残余：N9C 完成 N3B narrow 真栈 PASS；G3 完成 N3C 握手正向/同步缺失与
  N3E editor IPC 门真栈 PASS（feature 异步求值仅 PARTIAL：status=1 但稳定码未回
  IPC/UI），但 N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口
  （getMassProperties/updateElementGeometryCache/generateElementGraphics）真栈、
  发布产物携带/记录新 addon、托管 native CI 未做；官方 Linux addon 无该 API
  （使用新 core 时上列入口整体 fail-closed（含 2D），仅显式 own enumerable data
  `skipBReps=true` 快照路径除外）；
  进程内 `_nativeDb`/`IModelNative.platform` 旁路（internal symbol）无法由 public
  API 关闭，只能靠进程边界/评审约束；`tiles.getTileContent` 与
  `tiles.requestTileTreeProps` 为纯读取/元数据，不进入 BRep，故不设门。workspace
  与 `dist-backend` 已在 19:28 替换为 rebuilt addon（`5E8E58…`，2/38），但
  `dist-backend` 仅是 dev-build overlay，不是发布证据。
- **X-29（core-backend extract-api known-red）已关闭（N8，2026-12-06）**：既有
  release-tag 错误已修复，官方命令干净重生成 API report；X-07 的 `@internal`
  导出已随 report 提取，无 public 漂移。残余仅是公开仓根 CI 不运行该 extract-api
  （宽口径 X-09 跟踪）。
- **真栈 e2e 覆盖 N3B + G3 的 N3C/N3E 子集**（§3.2）：隔离栈 PASS 了面删除
  blocked-kernel 零写、Thicken gated、delete-face/Thicken 工具不可达；G3 PASS 了
  2/38 握手正向、pre-handshake 同步路径（零 native）、editor IPC unknown/thicken/
  face-delete 门；feature 异步求值为 PARTIAL（status=1/零 native，稳定码未回
  IPC/UI）。仍是 **NOT COVERED**：N3C 未知数值 op、N3D 请求快照负例、
  getMassProperties/updateElementGeometryCache/generateElementGraphics 真栈、
  direct-edit 写执行、undo/transaction 行为。
- **native ctest**：BRepCore/PSBRep/接口冻结 ctest 已跑 PASS；但 ctest 不覆盖
  N-API 导出本身（由 `tools/smoke-psbrep-handshake.js` 直接加载 `imodeljs.node`
  覆盖）；不证明绕过公共 API 的进程内调用不可达。
- **DeleteFaces 的 face 路径**没有已证明的 cap/repair 内核路径；只有 edge-only
  删除保留。**Thicken 的许可范围**仍由 Legal/ACIS 约束。
- 未新增 FeatureOp/RPC/API 行为；不改变工程图/装配/导出/STEP/healing 的 blocked
  状态。

---

## 6. 明确不宣称

- 不宣称 **S-11 关闭**、blocked capability 全部入口已关闭或 native 已 fail-closed。
- 不宣称 **X-07 关闭**：运行时握手代码与定向测试已通过，workspace 与
  `dist-backend` 已换成 new addon；N7-FIX3 已覆盖剩余 public core 非 op BRep
  入口；G3 已跑 N3C 握手正向/同步缺失与 N3E editor IPC 门真栈（feature 异步求值
  仅 PARTIAL），但 N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈、进程内
  `_nativeDb`/`IModelNative.platform` 旁路、发布产物与托管 native CI 未完成；
  不得据此宣称运行时接口冻结。
- 不宣称整体真栈 e2e、发布验证或 Gate/Stage 1 通过。隔离栈上 N3B、G3 的
  N3C 握手正向/同步缺失与 N3E editor IPC 门通过（feature 异步求值 PARTIAL，
  §3.2）；N3C 未知数值 op、N3D
  请求快照负例、三个非 op 入口、direct-edit 写执行仍 NOT COVERED，不能由
  定向 native ctest 或 public TS/JS 单测替代。
- 不宣称 Thicken/DeleteFaces 成为可用能力，或 ACIS/STEP/healing/TrueForm 许可
  状态有任何变化。
- 不宣称本文构成 ADR/AIRR/Owner 批准或实现授权；实现授权仍以对应 ADR/AIRR 为准。
