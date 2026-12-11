# R-FEAT-13 v2 Hole 剩余变体收口证据（tip / upToNext / multi-target，2026-12-10）

> 状态：**Test-only 隔离真栈 Playwright UI 证据；不是产品启用、不是 C3/v2 完成、
> 不是 CCB 批准、不是 Onshape 1:1、不是 release。** 未 commit / push / publish。
> 本切片**未改产品 `src/**`、shared/RPC/契约、私有后端源码**；新增/修改均为
> e2e 测试工件与 runner。产品默认仍 off；只有隔离测试栈与测试 Vite 构建开启
> enforce 组合。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release；W0 accepted=0。**
>
> 结论：R-FEAT-13 的剩余三项 **tip angle / upToNext / multi-target** 已完成
> 支持面审计并用同一代码、同一 flags 连续 **2 次全绿** 真栈 UI e2e 证明
> （每跑 setup + 3 cell，expected 4 / unexpected 0 / flaky 0 / skipped 0，
> 141.76 s / 142.73 s）。**up-to-face（Onshape「Up to entity」）不在孔契约内，
> 明确 blocked；未伪造。**

---

## 1. 支持面审计（契约 + 私有类别级）

### 1.1 Shared 契约（`@luban-cad/shared`，`HoleParams`）

| 变体 | 契约事实 | 结论 |
|---|---|---|
| Tip angle（钻尖） | `tipAngleDeg?: number`，v1.50 起接受 **(0,180]**：盲孔在 `depthMm` 圆柱之后追加钻尖锥（锥高 `h = r / tan(angle/2)`）；**180/缺省=平底**（旧库逐字兼容）；`throughAll`/`upToNext` 忽略钻尖（`LubanFeatureRpcInterface.ts` HoleParams 注；registry 域校验 `(0,180]`）。 | **支持**（本切片真栈证明 118 vs 180 差异） |
| Up-to-next | `HoleParams.endBound: "blind" \\| "throughAll" \\| "upToNext"`；v1.56：沿孔轴到**最近的平行面**（目标面动态解析）；`depthMm` 忽略。 | **支持**（本切片真栈证明） |
| Up-to-face / up-to-entity | 孔 `endBound` **没有** `upToSurface`/`upToVertex`；`endFaceRef`/`endVertexRef` 只属于 `ExtrudeParams`。 | **BLOCKED-DECISION**：需 ADR/CCB 新增契约字段（目标面持久引用）+ UI + 私有求值；本切片不伪造 |
| Multi-target 位置 | `positionRefsV2?: readonly HolePositionRefV2[]`（v1.90 additive，default off）：**非空、上限 256、位置身份唯一、同一 sketchId、与 legacy `pointIds`/`vertexRefs` 互斥**；`kind:"point"` 取 point 实体 solved 位置，`kind:"vertex"` 取 `vertexId` solved 位置。严格 parser `parseHolePositionRefsV2`：重复 → `rpc-v2/hole-position-refs-duplicate`、混合 sketch → `hole-position-refs-mixed`、缺 vertexId → `hole-position-refs-pin-incomplete`。 | **支持**（本切片真栈证明 3 孔单特征） |
| 孔样式 | `holeStyle: simple/counterbore/countersink`（v1.28/v1.32）；counterbore/countersink 与任一端条件复用同一求值路径。 | 支持（counterbore/countersink 已由既有证据覆盖 throughAll） |
| 明确不支持 | 螺纹/攻丝/PEM/Clearance 孔类型（UI 下拉禁用，无契约字段）；Start plane 三选项（UI 禁用）；up-to-face/entity。 | 不做 |

### 1.2 私有建模后台（类别级；源码/路径/证据留私有仓）

- v2 孔位消费（`SKETCH_V2_FEATURE_CONSUME`，default off）：按严格 design head +
  stored output pin 解析 `positionRefsV2`（point/vertex、ownership/role/class、
  同一草图），孔位顺序=载荷序；`upToNext` 对 v2 孔位改用**逐孔位**严格平面/
  位置探针（每孔独立目标深度）。
- 孔求值：simple/counterbore/countersink、blind/throughAll/upToNext、`tipAngleDeg`
  （仅 blind 且 `0<angle<180` 追加钻尖锥；180=平底）、表达式物化、merge/operation、
  **多目标**（`positions.map(...)` 每孔一工具体，单特征一次 Subtract）均沿用 v1
  求值路径；本切片未改私有源码。
- 私有单元层已有：tip 118 盲孔=圆柱+钻尖锥、upToNext 顶面=等量去材、upToNext
  多孔位逐孔解析；v2 `positionRefsV2` 3 位置（point+vertex）板/孔体积 oracle。
- 隔离 MS 以**当前工作树源码 + tsx** 运行（非发布产物），shared 以 `link:` 指向
  本仓当前 `dist/`（已含 1.90 additive parser；本切片未重建、未改 shared）。

### 1.3 Onshape Help 语料（`docs/research/onshape-help-analysis/sections/ps-core.md`）

- Hole 位置：草图点（独立点/顶点/圆/弧中心/线端/样条点等），可框选；也可选整张
  草图取所有非构造点 → **multi-target 语义有文档依据**。
- Hole 终止：`Blind` / `Up to next`（到下一面；`Offset from tip` + 反向）/
  **`Up to entity`（到所选实体/MC）** / `Through all`。→ 我们的 `upToNext`
  对齐其「Up to next」；其「Up to entity」= 本切片 blocked 的 up-to-face。
- Tip angle style：118°、135°、Flat、Custom。→ 契约/后端接受任意 (0,180]，但
  产品下拉当前只有 **118 / Flat**；135/Custom **UI 未做**（见 §7 开放项）。
- Onshape 的 `Offset from tip`/反向、up-to-next 偏移不在孔契约内，本切片不做。

---

## 2. 实现（只做契约/后端允许的）

本切片**没有产品实现缺口需要补**：生产 `HoleDialog` 已暴露 tip 下拉（118/Flat）、
端条件 `blind/upToNext/throughAll`、孔位多选列表，且 v2 路径已提交
`positionRefsV2`。本切片的工作是**真栈证明与负例**：

1. **Tip angle**：生产 UI 选 118 + blind Ø2×2，再以 180（Flat）同深度第二孔；
   解析 oracle 逐项对比（见 §4.1）。直接 RPC 负例 `tipAngleDeg=0`/`200` →
   零写拒收（zod path `tipAngleDeg`，消息含 `(0,180]`）。
2. **upToNext**：生产 UI `blind/upToNext/throughAll` 下拉选 `upToNext`，孔轴 +Z
   的最近平行面=板顶（5 mm）→ 去材 5π。直接 RPC 负例 `endBound="upToSurface"`
   → 零写拒收（enum 仅 `blind/throughAll/upToNext`，path `endBound`），证明
   up-to-face 不会被静默降级。
3. **Multi-target**：生产 UI 孔位列表多选 3 个 point 候选（**反向点击**），单孔
   特征一次提交 3 条 `positionRefsV2`；载荷序=stored output 序（非点击序）。
   负例：重复位置 → `rpc-v2/hole-position-refs-duplicate`；未知 canonical 实体 →
   `hole/position-invalid`；均零写。
4. 三个 cell 均覆盖：一次标准 Undo→500、一次 Redo→孔体积、flush+整页导航
   冷重开（新 per-session briefcase）→同一体积且持久 params/`positionRefsV2` 保留。
5. 孔位使用 **point 实体**（`kind:"point"`）；circle-center 的 `kind:"vertex"`
   路径由既有 `sketch-v2-hole.spec.ts`（3/3 + variants 6/6）覆盖，本切片不重复。

未新增 RPC/schema/工具/第二套选择/预览/undo；未启用任何产品默认。

---

## 3. 工件（public，均为 test-only）

| 工件 | 路径 |
|---|---|
| Spec（新） | `luban-cad/apps/web/e2e/sketch-v2-hole-variants.spec.ts` |
| Helpers（新） | `luban-cad/apps/web/e2e/sketch-v2-hole-variants-helpers.ts` |
| Playwright config（新，默认端口 15331） | `luban-cad/apps/web/playwright.sketch-v2-hole-variants.config.ts` |
| Runner（新，默认 `-WebPort 15331`） | `scripts/e2e-sketch-v2-hole-variants.ps1` |
| e2e tsc include（最小改动） | `luban-cad/apps/web/tsconfig.e2e.json`（仅新增一个 config 文件） |
| 证据输出（仓外、脱敏） | `%TEMP%\r-feat-13-hole-variants-20261210\evidence\{run1,run2}`（JSON、日志、截图、flags、runner 环境） |
| 隔离栈 harness（私有仓 test-only，未提交；源码/证据留私有仓） | 既有 canary harness 模式的独立副本，端口段 29960-29968/29972/29978 |

未修改：产品 `src/**`、shared/RPC/契约/parser、私有后端源码、capability 注册表、
`docs/README.md`、checkpoint/board/backlog/freeze/contracts 或其他架构总表。

---

## 4. 隔离真栈环境与 2 跑统计

- **隔离栈**（与 live 完全隔离；跑完已 `stop` + `compose down -v` + harness
  cleanup）：Hub **29960** / MS **29961** / WA **29962** / Azurite
  **29964-29966** / Maildev **29967-29968** / Postgres **29972** / Redis
  **29978**；Web Vite 测试服务器 **15331**（独立 server，
  `reuseExistingServer=false`），与 live 5300/5301/5400/5401/5402/5403/
  10500-10502/1080 及既有 291xx/295xx/297xx/2991x/2992x/2993x/2994x/2995x
  canary 不相交。
- **MS**：私有仓当前工作树源码经 `tsx` 运行；shared `link:` 指向本仓当前
  `dist/`（1.90 additive，含 `validateHolePositionRefsV2`）。宿主进程使用独立
  `USERPROFILE/APPDATA/LOCALAPPDATA`，不共享 live 进程缓存。
- **隔离 MS flags（仅测试；产品默认全 off）**：`RPC_SKETCH_V2_MODE`/
  `RPC_V2_FIELDS_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
  `SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_OUTPUT_RPC=on`、
  `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`、
  `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、`SKETCH_V2_OUTPUT_UNDO_GROUP=off`
  （本 spec 只用标准 feature undo；runner 记录 warning）、
  `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`、
  `SESSION_ISOLATION_MODE=enforce`、`SESSION_BRIEFCASE_LAYOUT=per-session`。
- **Web 测试构建**（`127.0.0.1:15331`）：`VITE_SKETCH_V2_MODE=enforce`、
  `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_OUTPUT_UI=enforce`、
  `VITE_E2E_HOOKS=true`、`VITE_B_MODEL_ENABLED=true`、
  `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅为在 push 边界前跑 Undo/Redo；
  冷开用显式 flush）。`VITE_SKETCH_V2_CANVAS_PICK` 未设（画布拾取归既有
  R-SKETCH-19 spec）；`VITE_RPC_V2_WRITE_MODE` 未设（孔创建走 legacy
  `insertFeature` 行 + additive `positionRefsV2`）。
- **Fixture**：真实 LubanCAD **1.0.5** iModel（scoped Part Studio + init
  BodySolid + 空 v2 草图），scope `c3-v2-extrude-e2e-scope-20261209`；经隔离 Hub
  `fromBaseline` 上传并由 WA 转 CloudSqlite baseline；每 cell 使用新项目名/库名。
- **运行命令**（隔离栈准备好后）：

  ```powershell
  powershell -NoProfile -File scripts/e2e-sketch-v2-hole-variants.ps1 `
      -OutDir <temp>/r-feat-13-hole-variants-20261210/evidence/runN
  ```

  Runner 拒绝 live 端口；校验 fixture；`SKETCH_V2_STACK_STATE` 存在时强制要求
  隔离 MS `SKETCH_V2_CREATE=on` 且 `SKETCH_V2_FEATURE_CONSUME=on`；workers=1、
  retries=0。

| 指标 | run1 | run2 |
|---|---|---|
| setup（登录） | PASS（0.49 s） | PASS（0.93 s） |
| cell 1 tip angle | **PASS（47.5 s）** | **PASS（47.7 s）** |
| cell 2 upToNext | **PASS（42.0 s）** | **PASS（42.2 s）** |
| cell 3 multi-target | **PASS（47.1 s）** | **PASS（47.2 s）** |
| expected / unexpected / flaky / skipped | **4 / 0 / 0 / 0** | **4 / 0 / 0 / 0** |
| 总时长（JSON stats） | **141.76 s** | **142.73 s** |

两跑体积读数逐位一致（仅 canonical ID/项目名不同）；无 flake、无重试。

---

## 5. 实测 oracle、零写与 undo/冷开

### 5.1 Tip angle（blind Ø2×2；板 10×10×5=500 mm³）

解析：圆柱 `2π = 6.283185307`；118° 钻尖锥高
`h = r / tan(59°) = 0.6008606190275606`，锥体积
`(1/3)π r² h = 0.6292197688561333`；平底孔去材恰为 `2π`。

| 事实 | 实测（run1 = run2） |
|---|---|
| 118° 尖底孔体积 | **493.087845489453 mm³**（解析 `500−2π−cone=493.0875949239643`；相对误差 **5.081561396122717e-7**） |
| 一次 Undo / Redo | **500** → **493.087845489453**；BIS 孔行 0 → 1 |
| 平底（180°）第二孔后 | **486.8049723304337 mm³**（解析 `486.8044096167847`；相对误差 **1.1559e-6**） |
| 实测尖底去材 / 平底去材 | **6.912154510546998 / 6.282873159019289**；差值 **0.629281351527709** ≈ 解析锥 **0.6292197688561333**（相对差 ~9.8e-5，断言 5e-3） |
| 持久 params | 两行 `endBound:"blind"`、`depthMm:2`、`tipAngleDeg:118` / `180`、`diameterMm:2`、恰 1 条 `positionRefsV2`（`kind:"point"`，canonical `entityId`）；无 legacy 键 |
| 负例 tipAngleDeg=0 / 200 | `ok:false`，zod issue path `tipAngleDeg`、message `hole tipAngleDeg 须在 (0,180]（118=标准钻尖，180=平底）`；**零 applyFeatureOp、零特征/body、体积不变**（rel 1e-9 断言） |
| 冷开（flush+整页导航） | **486.8049723304337**；持久 2 孔行、params 与 `positionRefsV2` 保留；与解析差 5.63e-4 mm³（rel 1.156e-6），已记录 |

### 5.2 upToNext（Ø2，板顶=最近平行面 5 mm）

| 事实 | 实测（run1 = run2） |
|---|---|
| upToNext 孔体积 | **484.29281710245186 mm³**（解析 `500−5π=484.29203673205103`；相对误差 **1.6113632718355353e-6**） |
| 持久 params | `endBound:"upToNext"`、**无 `depthMm`**、`diameterMm:2`、1 条 point `positionRefsV2` |
| 负例 `endBound="upToSurface"` | `ok:false`，zod `invalid_value` path `endBound`，`values:["blind","throughAll","upToNext"]`；**零特征/body、体积不变** |
| Undo / Redo | **500** → **484.29281710245186**；孔行 0 → 1 |
| 冷开 | **484.29281710245186**；与解析差 7.80e-4 mm³（rel 1.611e-6），已记录；params 保留 |

### 5.3 Multi-target（3 个 Ø2 throughAll 点位于**同一孔特征**）

| 事实 | 实测（run1 = run2） |
|---|---|
| 单特征 3 孔体积 | **452.87845130735565 mm³**（解析 `500−15π=452.8761101961531`；相对误差 **5.169429673692001e-6**） |
| 去材 = 3×单孔 | 实测去材 **47.12154869264435**（解析 `15π=47.1238898038469`，rel ~4.97e-5） |
| 载荷序 | DOM/output 序 `[A,B,C]`；点击序为**反向** `[C,A,B]`；BIS 持久 `positionRefsV2` 序 = output 序（逐 id 断言） |
| 持久 params | 恰 1 孔行、`endBound:"throughAll"`、3 条 `kind:"point"` refs（canonical `entityId`，同一 canonical `sketchId`）；无 legacy 键 |
| 负例重复位置 | `rpc-v2/hole-position-refs-duplicate: duplicate point position <id> in positionRefsV2`；**零写**（特征/body/体积不变） |
| 负例未知 canonical 实体 | `hole/position-invalid: positionRef point entity <id> does not exist in the v2 sketch`；**零写** |
| Undo / Redo | **500** → **452.87845130735565**；孔行 0 → 1 |
| 冷开 | **452.87845130735565**；与解析差 2.341e-3 mm³（rel 5.1694e-6），已记录；3 条 refs 保留 |

体积读数均为 live MS `getMassProperties` 的原生 body 质量属性（polyface 近似
求积），未使用渲染公差或 mock；断言容差 **1e-4** 相对（实测 5.1e-7–5.2e-6），
无放水。冷开不再强行要求逐位一致（upToNext 会重解析目标平面，polyface 末位可
漂移）；改为解析容差 + 记录 delta。

---

## 6. 测试计数（实际命令与结果）

工作目录 `luban-cad/apps/web`：

| 命令/范围 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc -p tsconfig.e2e.json --noEmit` | **PASS**（新 spec/helpers/config 全量纳入 e2e tsc） |
| `corepack pnpm@10 exec eslint e2e/sketch-v2-hole-variants.spec.ts e2e/sketch-v2-hole-variants-helpers.ts` | **0 error**（config 文件按既有配置不参与 eslint） |
| `corepack pnpm@10 exec vitest run`（web 全量，回归基线；本切片未改 `src/**`） | **259 files / 4700 tests PASS，0 failed**（运行期既有 jsdom `HTMLCanvasElement.getContext` 非失败噪声，`SketchEntityPicker`，与本切片无关） |
| `scripts/e2e-sketch-v2-hole-variants.ps1` run1 | **4 expected / 0 unexpected / 0 flaky / 0 skipped**（141.76 s） |
| `scripts/e2e-sketch-v2-hole-variants.ps1` run2 | **4 expected / 0 unexpected / 0 flaky / 0 skipped**（142.73 s） |

未运行：shared 全量（本切片未改 shared）、私有全量（未改私有源码）、产品构建/
发布。**本证据为真栈 UI e2e + 既有单测回归，不是发布/产品可用性证据。**

**开发迭代如实记录（非产品缺陷）**：
1. 首次 run 在**冷栈**上第一个 cell 的编辑器连接等待超时（`正在打开文档…`，
   首次 baseline/materializer 冷启动）；spec 对**初始打开**的该稳定超时增加
   一次重试（真失败仍会第二次失败并原样报错），最终 2 跑未触发重试。
2. 多孔位草图最初用「多圆 + 直径尺寸」绘制；v2 尺寸工具是「两次点击（实体 +
   空白放置）」且弹层的放置点击可能抵消候选，导致第二圆尺寸不稳定。改为
   **point 实体**孔位（契约一等公民 `kind:"point"`，无直径步）后稳定；这也是
   既有 hole spec 未覆盖的孔位种类。属测试编排调整，不是产品行为变更。
3. 冷开断言由逐位一致改为解析容差（见 §5）；upToNext 冷重建重解析目标平面，
   实测 delta ~7.8e-4 mm³（rel 1.6e-6），已记录而非隐藏。

---

## 7. 仍开放 / blocked / 风险

1. **Up-to-face / Up to entity（孔）**：BLOCKED-DECISION。孔契约无目标面/实体
   端条件；实现需 ADR/CCB 新增 additive 字段（持久面/实体引用）+ Web 选择/UI +
   私有严格解析与求值。本切片只用直接 RPC 负例证明 `upToSurface` 零写拒收，
   未提供假入口、未做静默降级。
2. **Tip 预设 135/Custom**：契约/后端接受任意 (0,180]，但产品下拉只有
   118/Flat。135/Custom 属 UI 对齐项（需要 live 证据/交互设计），本切片未做。
3. **upToNext 目标语义**：本切片目标为平板顶面（深度 5），体积 oracle 与
   throughAll 同为 5π；逐孔位动态探针由持久 `endBound` + 私有逐孔位解析路径
   证明，但**阶梯/不同深度目标、`Offset from tip`/反向偏移**未覆盖（后者不在
   孔契约内）。
4. **Multi-target 范围**：只覆盖 3 个 point 位置、列表多选、反向点击序；
   框选、>3 孔/256 上限真栈、point+vertex 混合 kind、重叠孔、多 body merge
   scope、画布多拾取未覆盖（256 上限/重复/混合 sketch 由 shared 单测覆盖）。
5. **孔位种类**：本切片用 point；circle-center vertex 由既有 spec 覆盖；两者
   在契约/后端均支持，未在本切片混合。
6. **冷开**：不是逐位一致；upToNext 重解析目标面导致 polyface 末位漂移，
   已在 1e-4 解析容差内并记录。
7. **隔离栈 `SKETCH_V2_OUTPUT_UNDO_GROUP=off`**：runner 记录 warning；本 spec
   只用标准 feature undo，两跑通过。
8. **产品默认/CCB/release**：全部未变；无视觉基线、无 Onshape 1:1 声明。

---

## 8. 隔离与清理

- 隔离栈与 Vite 15331 在两跑后已 `stop` + `compose down -v` + harness
  cleanup：29960-29968/29972/29978 与 15331 **无 LISTENING**；canary 容器/卷已
  删除；live **9 个容器**（`luban-bff` + `tiangong-kaiwu-release-*`）名称与
  镜像与运行前一致；真实用户数据未触碰。
- 证据 JSON/日志已脱敏（runner 重写 temp/repo/user/fixture 路径并 redact
  JWT/token）；本文件不含私有绝对路径、token 或私有源码细节。
- 隔离栈 harness 为私有仓 test-only 工件（未提交）；本仓只保留 spec/helpers/
  config/runner 与本文。

---

## 9. 不宣称

- 不是产品启用、不是能力翻转、不是 CCB 签收、不是 C3/v2 完成、不是 Hole
  全变体完成、不是 Onshape 1:1、不是 release。
- 不宣称 up-to-face/螺纹/PEM/Clearance/Start-plane 变体已支持。
- 不宣称 Gate/Stage 变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release；W0 accepted=0。**
