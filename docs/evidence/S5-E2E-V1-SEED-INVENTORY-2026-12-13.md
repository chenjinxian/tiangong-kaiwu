# S5 e2e V1 seed 盘点与 v2 seed 设计（测试-only，2026-12-13）

> **状态：测试-only 盘点/设计草案（E1 静态证据）；不是 E2/E3、不是真栈证据、不是能力
> `supported/full`、不是 wire 删除、不是测试迁移完成、不是 skip/retirement 执行。**
> 本文件只读统计并对 111 个 V1 seed spec 提出**待 QA 确认**的处置建议，设计 v2 seed helper 与
> 四个 `updateSketch` 站点 pilot。**未修改任何代码/spec/config，未运行测试，未 commit。**
>
> 依据：`ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md` §2.1（2026-12-13 校正）；
> `docs/evidence/S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md`；`docs/evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md`；
> `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md` #11。
> 工作目录：`luban-cad/apps/web`。不包含私有源码、私有绝对路径、密钥或 native 构建证据。

## 1. 只读核验（命令与结果）

| 命令（`luban-cad/apps/web`） | 结果 |
|---|---|
| `grep -rlE "kind:\\s*['\"]insertSketch['\"]" e2e --include='*.spec.ts' \| wc -l` | **111**（根 e2e 100；`e2e/examples` 11） |
| `grep -rnE "kind:\\s*['\"]insertSketch['\"]" e2e --include='*.spec.ts' \| wc -l` | **197** 调用点（根 177；examples 20） |
| `grep -rnE "kind:\\s*['\"]updateSketch['\"]" e2e --include='*.spec.ts'` | **4** 调用点：`cplane-point.spec.ts:64`、`examples/intro-to-cad.spec.ts:210`、`sketch-face-plane.spec.ts:184`、`sketch-use.spec.ts:175` |
| `grep -rlE "kind:\\s*['\"]updateSketchConstraint['\"]" e2e --include='*.spec.ts' \| wc -l` | **6** spec（kind 写调用）；共 **18** 处；`sketch-slot.spec.ts:239,487` 等 |
| `grep -rl "updateSketchConstraint" e2e --include='*.spec.ts' \| wc -l` | **10** spec（其中 4 个仅为注释/方法名单，不是写调用） |
| `grep -rl "LEGACY WIRE REGRESSION" e2e --include='*.spec.ts' \| wc -l` | 17（其中 15 个出现在本 111 清单） |
| 产品 web 四 op 引号字面量 | `apps/web/src`（非 test/spec）**0**；`packages/{viewer,editor}`（非 lib/dist）**0** |

### 1.1 计数对账（必须如实区分）

- ADR/任务口径中的“111 个 insertSketch spec”经核验成立；**197 处**是调用点，不是文件数。
- “10 个 spec 引用 `updateSketchConstraint`”成立；**其中只有 6 个 spec、18 处是
  `kind:'updateSketchConstraint'` 写调用**。另 4 个（`history-tree-read`、`sketch-angle-dimension`、
  `sketch-dimension-edit`、`sketch-v2-conic-tool`）只在注释/方法名单中出现该字符串，不发送 V1 写。
  ADR 校正采用“10 个 spec 引用、其中 6 个 spec/18 处为 kind 写调用”的精确表述。
- `cplane-point.spec.ts` 只有 `updateSketch`（`:64`）、没有 `insertSketch`，因此不在 111 内；
  它是四个 updateSketch 站点之一，列入 §5/§7。

## 2. 处置定义（建议；待 QA/owner 批准）

| 代码 | 定义 | 执行要求 |
|---|---|---|
| **M（migrate-to-v2）** | 测试主体在 S5 后仍存在；V1 草图 op 只用于 seed/precondition。改写为 v2 seed/编辑，保留原断言。 | 必须通过 v2 seed helper；在 2.0 配对真栈通过；不得以 skip 代替。 |
| **R（retire）** | 测试主体是 S3 已禁用/S5 将删除的 V1 工具/路由，或被现有 v2 spec 取代；无法在 S5 后表达。 | 整文件退役（含专用 config），提交退役记录；不得保留空壳 skip / `grepInvert` 伪装。 |
| **L（keep-legacy-test-only）** | 明确回归 legacy wire/read 行为（LEGACY WIRE REGRESSION 头注）或 examples replay，不能跑在 S5 后 backend。 | 迁入独立 legacy 作业，固定在 **1.92 配对 artifacts** 上真实运行；不进入 post-S5 CI/产品证据；标注 quarantine；旧文档退役 ADR 时复审。 |

**规则**：

1. 一个 spec 只能有一个主处置；R 需要 QA 确认替代覆盖（v2 spec/能力账本）后删除。
2. L 不是 skip：legacy 作业必须真实执行；post-S5 套件不得用 skip/fixme/grepInvert 隐藏。
3. M 失败（S4 依赖未到、gate 未开、helper 不支持）时标 `BLOCKED`，不得静默跳过。
4. 任何 R/L 不得删除 legacy 读适配器（X-41）或改变产品能力声明。

## 3. 汇总（111 个 `insertSketch` spec）

| 处置 | 数量 | 说明 |
|---|---:|---|
| **M** | **63** | 60 个 seed-only/feature/read/display（含 `rpc-v2-write`）+ 3 个 pilot（`intro-to-cad`/`sketch-face-plane`/`sketch-use`） |
| **R** | **23** | S3 禁用工具/被 v2 spec 取代/无 v2 successor；逐项需 QA 批准 |
| **L** | **25** | 15 个 LEG 头注 + 10 个 examples replay（`intro-to-cad` 已归 M pilot） |
| 合计 | 111 | 另有 `cplane-point`（updateSketch-only）M pilot，见 §5/§7 |

- 63 M + 23 R + 25 L = 111；`cplane-point` 不在 111 内。
- R 中 `sketch-slot`/`sketch-pierce-ui`/`sketch-use-face`/`sketch-face-projection`/`sketch-projection-body`
  的最终处置依赖 S4c/S4d；若 S4 在 S5 前交付 v2 写路径，应新建 v2 spec，而不是复活 V1 spec。
- Examples 默认 L；若产品 owner 要保留某个示例为当前演示，需另行批准 M（工作量与 UI 路径不同）。

## 4. v2 seed helper 设计（测试-only）

### 4.1 位置与边界

- 建议文件：`luban-cad/apps/web/e2e/sketch-v2-seed-helpers.ts`（测试代码，不进入产品 bundle）。
- 只使用公开 RPC：`createSketchV2`、`applySketchEdit`、`getSketchDesign`、`getSketchV2Output`、
  `getFeatureTree`/`getBodies`；不新增产品 API、不建第二套写管道、不绕过写租约/ACL/事务/审计。
- 复用现有 `e2e/helpers.ts` 的 `callFeatureRpcViaPage`/`msRpc`/`borrowWriteLease` 模式
  （`e2e/helpers.ts:900` 的 `applyFeatureOpRpc` 是 V1 对照；新 helper 走 v2 方法）。

### 4.2 建议 API

```ts
export interface SketchV2SeedRequest {
  plane: SketchPlaneFrame;          // origin/normal/xDir，世界系
  name?: string;
  workspaceId?: string;             // partStudioId（scope）
  entities: SketchEntityDto[];      // 复用 legacy 测试输入形状
  constraints: SketchConstraintDto[];
  idempotencyKey?: string;
}

export interface SketchV2SeedResult {
  sketchElementId: string;          // 树行/BIS element id
  sketchId: SketchId;               // canonical lbid_
  sketchRevision: SketchRevision;
  designHash: string;
  journalSeq: number;
  idMap: readonly SketchEditIdMapEntryV2[];
}

export async function seedSketchV2FromLegacy(...): Promise<SketchV2SeedResult>;
export async function replaceSketchV2Entities(...): Promise<SketchV2SeedResult>;
export async function updateSketchV2Dimension(...): Promise<SketchV2SeedResult>;
export async function readSketchDesignV2Strict(...): Promise<SketchDesignV2Read>;
```

### 4.3 步骤（一次创建）

1. **gate 探测**：若 `createSketchV2` 返回 `sketch/create-v2-disabled` 或 `SKETCH_V2_*` 未开，抛
   `SeedEnvironmentError`（测试失败并给出环境原因；**不 skip**）。
2. **写租约/session**：沿用页面持有租约；RPC 经 `callFeatureRpcViaPage`（页面 WS）或 `msRpc`（无页面）。
3. **createSketchV2**：严格 `CreateSketchV2RequestV1`（`requestVersion:1`、完整正交右手 `plane`、
   `workspaceId`/`workspaceKind:'partStudio'`、可选 `idempotencyKey`/`seed`）；断言 `ok:true` 且
   `kind:"v2"`，记录 `sketchElementId`/`sketchId`/`sketchRevision`/`designHash`/`journalSeq`。
4. **实体映射**：把 legacy `SketchEntityDto`（首切片 point/line/circle/arc）映射为
   `SketchEditOpV2.createEntity`：`opId`/`draftKey` 用确定性前缀（如 `seed-e-<legacyId>`）、
   `entityClass:"normal"`、几何直接复用 `SketchEntityGeometry`（`point/line/circle/arc`；其它 kind 抛
   `SeedUnsupportedError`，不得静默丢弃）。
5. **约束映射**：把受支持的 legacy 约束映射为 `createConstraint`，使用 `draftEntity`/`draftVertex`
   绑定；`dimension` 需要显式 `driving`/`Quantity`。不支持的 kind 抛 `SeedUnsupportedError`（附 kind），
   由 QA 决定改写为 UI 绘制或退役；不得仅 seed 实体而静默丢约束。
6. **一次 `applySketchEdit`**：`requestVersion:2`、三个 base pins 来自 create 结果、`ops` 有序；
   断言 `ok:true`，记录 `idMap` 与新 pins；不得用盲重试（stale 是失败，不是重试信号）。
7. **严格读回**：`getSketchDesign` + shared strict parser（如 `parseSketchDesignReadResultV2`），断言
   实体 kind/数量与计划一致；必要时记录 solver `status/dof/outputEligible`。
8. **返回 element id + canonical id**：树行/特征引用用 `sketchElementId`；v2 编辑/读用 `sketchId`。

### 4.4 更新路径

- **replaceSketchV2Entities**：先 `getSketchDesign` 取当前 pins 与实体，按“保留/删除/新增”生成
  `deleteEntity` + `createEntity`（或 `updateEntity` 仅名义几何）；一次批次提交。用于 `updateSketch`
  的整表覆写语义；不得在旧 base 上重放。
- **updateSketchV2Dimension**：先按 kind/target 在 `getSketchDesign` 中定位 `constraintId`，再发
  `updateConstraintDimension`（`nominal`/`driving` 显式）；找不到或不唯一 → 显式失败（不猜 id）。
- **旧字段兼容**：v2 helper 只写 v2 设计；不写 legacy `Sketch.params`、不调用 `updateSketch`。

### 4.5 特征消费辅助（M 类迁移的关键）

- `getSketchV2Output` 读取已持久化 1.0.5 `SketchOutputRecord`；helper 提供
  `buildRegionRefsV2(...)`/`buildPositionRefsV2(...)`，从 output regions/实体生成 `RegionRefV2`/
  `HolePositionRefV2` 等 fully-pinned 引用。
- 依赖 v2 草图的面域/位置特征（extrude/revolve/boolean/hole/loft/sweep）在 v2 行上应使用
  `paramsVersion:2` + v2 refs（或该特征明确允许的“缺省=全部 stored regions”），**不得**静默沿用
  legacy `regions`/`pointIds` 下标；具体采用哪种由对应 S4 切片证据决定。
- 该辅助只改变测试构造的 FeatureOp 载荷，不新增产品能力/接口。

### 4.6 观测与失败纪律

- 测试内 transport spy 统计 `createSketchV2`/`applySketchEdit`/V1 `updateSketch`/`applyFeatureOp`；
  M 类用例必须断言 **0 V1 草图写调用**。
- 失败时保留 seed request/pins/idMap（脱敏）与后端 stable code；不复用旧 key/旧 payload 重试。
- helper 不支持/环境未开 → 测试 FAIL（带原因）或由 QA 显式标 `BLOCKED` 并登记；**不得 `test.skip`
  伪装通过**。

## 5. 四个 `updateSketch` 站点 pilot（设计；未执行）

| Spec | 当前 V1 用法 | v2 迁移设计 | 依赖/阻塞 |
|---|---|---|---|
| `e2e/cplane-point.spec.ts` | `:64` `updateSketch` 向 UI 创建的草图注入 RECTANGLE；无 `insertSketch` | UI 创建（SketchDialog→`createSketchV2`）后用 `getSketchDesign` 取 canonical id/pins，`applySketchEdit` createEntity 注入；断言改用 strict v2 读；extrude 用 v2 refs | v2 feature consume/gates（S3/S4f）；cPlane 平面 pins |
| `e2e/examples/intro-to-cad.spec.ts` | `:88` `insertSketch`（sketch 1 seed）+ `:210` `updateSketch`（sketch 2 实体注入） | 两处 seed 都改用 `seedSketchV2FromLegacy`/`replaceSketchV2Entities`；`getSketchRpc` 断言改 strict `getSketchDesign`；示例镜头/演示步骤不变 | 示例 UI 创建路径、v2 输出/特征消费；是否作为当前 demo 由 owner 决定 |
| `e2e/sketch-face-plane.spec.ts` | `:113` plate `insertSketch` seed + `:184` `updateSketch` 在面平面注入圆 | plate 改 v2 seed；面平面草图仍由 UI 创建（v2）；圆注入改 `applySketchEdit`；extrude 用 v2 output refs；平面快照断言改 v2 design pins | v2 output/feature consume；面平面 pin/读取路径 |
| `e2e/sketch-use.spec.ts` | `:52`/`:62` 两个 `insertSketch` seed + `:175` `updateSketch` 改源圆半径 | 两个草图改 v2 seed；源半径改 `updateSketchV2Dimension`（radius）或 replace 批次；`getSketch` 投影断言改 strict v2 读 | **S4d**：Use/Pierce externalRef v2 写路径未交付；helper/零 V1 调用可先单测，整用例在 S4d 前 `BLOCKED` |

**Pilot 验收（将来）**：`typecheck:e2e`；helper 纯映射单测；四个 spec 仅改测试代码；transport
spy 证明 0 V1 写；在 2.0 配对真栈由独立 runner 执行；保留原产品断言；证据记录含 commit/
bundleHash/interfaceVersion/环境/命令/testIds；失败如实登记。**本日未执行任何项。**

## 6. 处置表（111 个 `insertSketch` spec）

> 表为**建议处置**；R 必须经 QA 确认替代覆盖后方可删除；M 不得以 skip 过渡；L 必须在 1.92
> legacy 作业真实运行。计数列为调用点数量，`Legacy hdr` 表示文件含 `LEGACY WIRE REGRESSION` 头注。

| # | Spec | `insertSketch` | `updateSketch` | `updateSketchConstraint` | Legacy hdr | Disposition | Basis |
|---:|---|---:|---:|---:|:---:|---|---|
| 1 | `e2e/boolean-intersect.spec.ts` | 2 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 2 | `e2e/cplane-line-angle.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 3 | `e2e/cplane-line-point.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 4 | `e2e/cplane-three-point.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 5 | `e2e/examples/cap-face-direction.spec.ts` | 2 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 6 | `e2e/examples/face-extrude.spec.ts` | 3 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 7 | `e2e/examples/feature-pattern-centered.spec.ts` | 2 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 8 | `e2e/examples/feature-pattern.spec.ts` | 6 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 9 | `e2e/examples/hand-brake.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 10 | `e2e/examples/ios-first-part.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 11 | `e2e/examples/mate-connectors.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 12 | `e2e/examples/postman.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 13 | `e2e/examples/warning-label-variants.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 14 | `e2e/examples/warning-label.spec.ts` | 1 | 0 | 0 | — | **L** | examples replay/corpus; not product evidence; legacy example job |
| 15 | `e2e/extrude-up-to-vertex.spec.ts` | 3 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 16 | `e2e/feature-contracts.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 17 | `e2e/loft-multi-section.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 18 | `e2e/mirror-plane-line.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 19 | `e2e/sketch-expressions.spec.ts` | 2 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 20 | `e2e/sketch-pierce.spec.ts` | 5 | 0 | 1 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 21 | `e2e/sketch-projection.spec.ts` | 2 | 0 | 1 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 22 | `e2e/split-part.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 23 | `e2e/transform-nonuniform.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 24 | `e2e/transform-scale.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 25 | `e2e/transform.spec.ts` | 1 | 0 | 0 | yes | **L** | LEGACY WIRE REGRESSION header (S3 b) |
| 26 | `e2e/b-model-undo.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 27 | `e2e/b-viewport.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 28 | `e2e/boolean-bodies.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 29 | `e2e/boolean-intersect-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 30 | `e2e/chamfer-expression.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 31 | `e2e/context-menu-states.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 32 | `e2e/draft-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 33 | `e2e/editor-state-refresh.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 34 | `e2e/examples/intro-to-cad.spec.ts` | 1 | 1 | 0 | — | **M** | M4 pilot (updateSketch seed) |
| 35 | `e2e/extrude-draft-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 36 | `e2e/extrude-thin-wall-ui.spec.ts` | 3 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 37 | `e2e/extrude-up-to-next-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 38 | `e2e/extrude-up-to-surface-offset-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 39 | `e2e/extrude-up-to-surface-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 40 | `e2e/extrude-up-to-surface.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 41 | `e2e/extrude-up-to-vertex-ui.spec.ts` | 3 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 42 | `e2e/feature-expression-fields.spec.ts` | 5 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 43 | `e2e/feature-expression-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 44 | `e2e/feature-flow-parity.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 45 | `e2e/feature-mirror-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 46 | `e2e/feature-pattern-edit-ui.spec.ts` | 7 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 47 | `e2e/feature-pattern-expression-fields.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 48 | `e2e/feature-pattern-tree-ops.spec.ts` | 4 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 49 | `e2e/hole-expression-fields.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 50 | `e2e/loft-sweep-preview.spec.ts` | 4 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 51 | `e2e/mirror-face-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 52 | `e2e/mirror-face.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 53 | `e2e/mirror-operation-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 54 | `e2e/mouse-interaction.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 55 | `e2e/move-face-per-face.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 56 | `e2e/move-face-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 57 | `e2e/move-face.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 58 | `e2e/n3-native-gate-mismatch.spec.ts` | 1 | 0 | 0 | — | **M** | S3 d other; seed-only |
| 59 | `e2e/n3-native-gate-positive.spec.ts` | 1 | 0 | 0 | — | **M** | S3 d other; seed-only |
| 60 | `e2e/newbody.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 61 | `e2e/part-delete.spec.ts` | 1 | 0 | 0 | — | **M** | S3 d other; seed-only |
| 62 | `e2e/part-isolate.spec.ts` | 1 | 0 | 0 | — | **M** | S3 d other; seed-only |
| 63 | `e2e/part-rename.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 64 | `e2e/pattern-angle-expression.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 65 | `e2e/pattern-centered-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 66 | `e2e/pattern-second-direction-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 67 | `e2e/pattern-second-spacing-expression.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 68 | `e2e/pattern-spacing-expression.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 69 | `e2e/per-body-volume-ui.spec.ts` | 2 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 70 | `e2e/rpc-v2-write.spec.ts` | 1 | 0 | 0 | — | **M** | v2 subject; V1 seed helper used only for setup |
| 71 | `e2e/sketch-angle-dimension.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 72 | `e2e/sketch-camera-parity.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 73 | `e2e/sketch-concentric.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 74 | `e2e/sketch-constraint-glyphs.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 75 | `e2e/sketch-create-parity.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 76 | `e2e/sketch-dimension-edit.spec.ts` | 3 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 77 | `e2e/sketch-edit.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 78 | `e2e/sketch-entity-delete.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 79 | `e2e/sketch-entity-menu.spec.ts` | 4 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 80 | `e2e/sketch-entity-select.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 81 | `e2e/sketch-face-plane.spec.ts` | 1 | 1 | 0 | — | **M** | M4 pilot (updateSketch seed) |
| 82 | `e2e/sketch-region-fill.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 83 | `e2e/sketch-symmetric.spec.ts` | 1 | 0 | 0 | — | **M** | basic v2 sketch route; seed/UI rewrite |
| 84 | `e2e/sketch-use.spec.ts` | 2 | 1 | 0 | — | **M** | M4 pilot (updateSketch seed) |
| 85 | `e2e/split-part-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 86 | `e2e/transform-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 87 | `e2e/tree-interactions.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c2 read/display; re-verify on v2 seeds |
| 88 | `e2e/variables-ui.spec.ts` | 1 | 0 | 0 | — | **M** | S3 c1 feature UI; subject remains; seed-only |
| 89 | `e2e/sketch-chamfer.spec.ts` | 1 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 90 | `e2e/sketch-continuous-draw.spec.ts` | 1 | 0 | 0 | — | **R** | v1-only continuous draw behavior; no v2 successor |
| 91 | `e2e/sketch-delete.spec.ts` | 2 | 0 | 0 | — | **R** | superseded by `sketch-v2-delete.spec.ts`; v1 delete route retired |
| 92 | `e2e/sketch-driven-dimension.spec.ts` | 1 | 0 | 0 | — | **R** | superseded by `sketch-v2-expression-driven.spec.ts`; v1 route retired |
| 93 | `e2e/sketch-dxf-import.spec.ts` | 1 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 94 | `e2e/sketch-entity-drag.spec.ts` | 1 | 0 | 0 | — | **R** | v2 `applySketchEdit` has no drag op; no successor |
| 95 | `e2e/sketch-expression-ui.spec.ts` | 2 | 0 | 0 | — | **R** | superseded by `sketch-v2-expression-driven.spec.ts`; v1 route retired |
| 96 | `e2e/sketch-extend.spec.ts` | 2 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 97 | `e2e/sketch-face-projection.spec.ts` | 3 | 0 | 1 | — | **R** | S3-disabled projection UI; S4d pending; retire now, re-add v2 spec after S4d |
| 98 | `e2e/sketch-fillet.spec.ts` | 4 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 99 | `e2e/sketch-midline.spec.ts` | 1 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 100 | `e2e/sketch-offset-circle.spec.ts` | 1 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 101 | `e2e/sketch-pattern.spec.ts` | 1 | 0 | 0 | — | **R** | v1 sketch pattern tool not in v2 route; v2 pattern-relation specs supersede |
| 102 | `e2e/sketch-pierce-ui.spec.ts` | 2 | 0 | 0 | — | **R** | S3-disabled Pierce; S4d pending; retire now, re-add v2 spec after S4d |
| 103 | `e2e/sketch-projection-body.spec.ts` | 2 | 0 | 1 | — | **R** | S3-disabled projection UI; S4d pending; retire now, re-add v2 spec after S4d |
| 104 | `e2e/sketch-slot.spec.ts` | 16 | 0 | 13 | — | **R** | S3-disabled Slot; v2 slot write pending S4c; retire now, re-add v2 spec after S4c |
| 105 | `e2e/sketch-split.spec.ts` | 2 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 106 | `e2e/sketch-tool-activation.spec.ts` | 1 | 0 | 0 | — | **R** | asserts v1 tool activation for S3-disabled tools |
| 107 | `e2e/sketch-tree-copy-paste.spec.ts` | 3 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 108 | `e2e/sketch-tree-menu-variant.spec.ts` | 3 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 109 | `e2e/sketch-trim-vertical.spec.ts` | 1 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 110 | `e2e/sketch-trim.spec.ts` | 2 | 0 | 0 | — | **R** | S3-disabled V1 sketch tool; no v2 successor in build |
| 111 | `e2e/sketch-use-face.spec.ts` | 2 | 0 | 1 | — | **R** | S3-disabled Use; S4d pending; retire now, re-add v2 spec after S4d |

## 7. 附录：不在 111 内但相关的文件

| 文件 | 关系 | 处置建议 |
|---|---|---|
| `e2e/cplane-point.spec.ts:64` | 四 updateSketch 站点之一；无 insertSketch | **M pilot**（见 §5）；不加入 111 计数 |
| `e2e/history-tree-read.spec.ts:147` | 方法名单包含 `updateSketchConstraint`，非 V1 写 | 保留；不迁移 seed（v2 只读/诊断 spec） |
| `e2e/sketch-v2-conic-tool.spec.ts:401` | `WRITE_OPERATIONS` 名单包含 `updateSketchConstraint`（`:405`），非 V1 写 | 保留；v2 spec |
| `e2e/sketch-v2-create-extrude.spec.ts:708` | `TRACKED_OPERATIONS` 包含 `updateSketch`，用于断言 0 V1 写 | 保留；v2 spec |
| `e2e/sketch-v2-hole-variants-helpers.ts:469` | 同上（`updateSketch` 监控名单） | 保留；v2 helper |
| `e2e/examples/live/run-live.ts`、`e2e/examples/replay/scenario-to-op.ts` | 非 spec 的 example replay 支撑文件，发送 V1 op | 归 examples/legacy replay 作业；不进入 post-S5 产品证据 |

## 8. 风险与未决问题

1. **计数口径**：`updateSketchConstraint` 的“10 个 spec”是引用数；kind 写调用是 6 个 spec/18 处。
   任何文档/账本不得把两者混写为同一计数。
2. **v2 特征消费**：seed 迁移后，extrude/revolve/boolean/hole/loft/sweep 需要 v2 `regionRefs`/
   `positionRefsV2`/`sectionRefs` 等（或特征明确允许的缺省语义）；仅 seed 迁移可能仍被后端拒收。
   需 S3 AIRR/S4f 证据确认每个特征的 v2 消费路径。
3. **读面**：`getSketch`/`getFeatureTree` 的 legacy 形状对 v2 行的行为需真栈确认；M 类断言应优先
   `getSketchDesign`/`getSketchV2Output`，否则读面可能把旧形状当 v2 证据。
4. **S4c/S4d 依赖**：Slot/Use/Pierce/projection 的 v2 写路径未交付；R 是当前建议，S4 交付后应新建
   v2 spec，而不是恢复 V1 spec。
5. **Examples 作业**：默认 L 需要独立 legacy 作业与 1.92 配对 artifacts；若 owner 要保留 demo，
   需另立 M 迁移批准（本文件不授权）。
6. **Legacy 作业治理**：L 必须真实运行、标注非产品证据、不能进 release 证据；其 config/CI 归 Q1，
   不得用 `test.skip`/`grepInvert` 伪装。
7. **helper 边界**：v2 seed helper 只做测试构造，不得被产品代码引用或演变为第二套写 API；不得写
   legacy `params`/`updateSketch`。
8. **未执行**：本文件无任何 e2e 运行、无真栈、无 Docker/MS、无构建；不得宣称迁移通过或 S5 可开工。

## 9. 不宣称

- 不宣称任何 spec 已迁移/已退役/可通过；不宣称 skip 被允许；不宣称真栈/E2/E3 通过。
- 不宣称 V1 wire 已删除或 S5 已批准；不宣称能力 `supported/full`、接口/schema 冻结或 release。
- 不包含私有源码、私有绝对路径、密钥或 native 构建证据；未执行即写“未执行”。
