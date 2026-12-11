# C0 机械化 v1 freeze guard 证据（2026-12-10）

> **状态：机械门工作树证据；不是 C0 通过、不是 CCB 签字、不是删除/迁移授权、
> 不是完成、不是能力 full、不是 Gate/Stage/release 证据。**
> 本切片只新增脚本、manifest、脚本测试与本证据文档；不修改产品源码/契约/默认值/
> flags/能力账本，不删除/移动既有文档，不 commit/push/publish，不运行真栈。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：C0 已过；v1 已只读/已退役；v2 已全量/对等；D-07 已关闭；
> `sketchSlot` 口径已修正；CCB/配对发布已完成；任何产品行为变化。
>
> **2026-12-10 addendum**：§6 的 CI 接线项已由
> `R-GOV-CI-GATE-WIRING-EVIDENCE-2026-12-10.md` 补齐（`check-v1-freeze.mjs`
> 已进入 `.github/workflows/ci.yml` 的 `unit` 任务；本地 exit 0，未在 GitHub
> Actions 执行）；D-07 的真栈裸 RPC 配对也已由
> `C0-D07-LEGACY-WRITE-V2-TRUE-STACK-EVIDENCE-2026-12-10.md` 补齐。C0 仍未过
> （`sketchSlot` 口径、v1 ADR 横幅、CCB 等开放）。

---

## 1. 范围与依据

依据：

- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` §4 C0
  （退出条件 2：v1 kind/FeatureOp/旧 RPC 方法集合在 cutover 期间不变、工具注册数
  不增加）。
- `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md` B0-11
  （C0 未过：机械 v1 freeze 检查未做）与 §6 建议下一步 1。
- `scripts/check-contract-freeze.mjs` 的脚本模式：TypeScript AST 只读解析、
  `--update` 显式更新、CI 默认只读、exit 0/1/2、`node --test` 测试、确定性哈希。

本切片交付：

| 文件 | 作用 |
|---|---|
| `scripts/check-v1-freeze.mjs` | C0 机械化 v1 freeze guard（只读默认；`--update` 显式） |
| `docs/architecture/v1-freeze.json` | 冻结 manifest（schemaVersion/counts/排序集合/哈希） |
| `scripts/check-v1-freeze.test.mjs` | `node --test` 测试（9 用例） |
| 本文件 | 范围、集合/计数、测试结果、仍开放项 |

**未修改**：`docs/README.md`、cutover 图、CCB/冻结矩阵、`.github/workflows/ci.yml`、
能力账本、产品源码。CI 接线留给主会话集成（见 §6）。

---

## 2. 冻结对象（只选稳定可解析的 v1 面）

脚本只做语法解析（`ts.createSourceFile`，不 typecheck、不 import 产品代码、不联网），
冻结以下集合：

| 集合 | 来源 | 解析口径 |
|---|---|---|
| `v1SketchEntityKinds` | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | `SketchEntityDto` 联合每个 type literal 的 `kind` 字符串字面量 |
| `v1SketchConstraintKinds` | 同上 | `SketchConstraintDto.kind` 字符串字面量联合 |
| `v1FeatureOpKinds` | 同上 | `FeatureOp` 联合每个 type literal 的 `kind` 字面量（含 sketch 生命周期 op） |
| `v1FeatureTypes` | 同上 | `LubanFeatureType` 字符串字面量联合 |
| `v1RpcMethods` | 同上 | `LubanFeatureRpcInterface` 实例方法名，减去 manifest `classification.v2AdditiveRpcMethods` |
| `v1RibbonMainToolIds` | `luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts` | `SKETCH_RIBBON_TOOLS` 中 `tool(...)` 主工具 id，排除 capability 属 `sketchConic`/`sketchNormal` 的 v2-only 项 |
| `v1RibbonVariantToolIds` | 同上 | `menuItem(...)` 变体 id，同样排除 v2-only capability |
| `v1RegisteredToolIds` | `luban-cad/apps/web/src/modules/part-studio/tools/sketch/**`（排除 test） | `IModelApp.tools.register(<Class>)` 无条件注册调用；class → 同源树 `static toolId` 字符串字面量 |

分类配置（manifest `classification`）：

- `v2AdditiveRpcMethods`：`resolveQuerySpec`、`getSketchDesign`、`applySketchEdit`、
  `createSketchV2`、`deleteSketchV2`、`getSketchV2MigrationReport`、
  `applySketchV2Migration`、`verifySketchV2Migration`、`getSketchV2Output`。
  这些方法既不算 v1，也不要求存在；新增/删除/改名不会误报 v1 drift。
- `v2OnlyRibbonCapabilities`：`sketchConic`、`sketchNormal`。对应 ribbon 项
  （`Sketch.Conic`、`Sketch.Constraint.Normal`）不进入 v1 集合。
- 条件注册（`if`/条件表达式内）的工具不是 v1 注册面：只记入 manifest `observed.
  gatedRegisteredToolIds`，不参与 drift 判定（当前为 `Sketch.Conic`）。因此新增
  默认 off/门控的 v2 工具不会误报；无条件新增注册仍会失败。

**口径说明**：任务描述中的 `updateSketch`/`insertSketch`/`deleteSketch`/
`updateSketchConstraint` 在当前源码中是 **FeatureOp kind**，不是 RPC 方法；它们由
`v1FeatureOpKinds` 冻结。`getSketch`/`listSketches` 是 v1 sketch RPC 方法，包含在
`v1RpcMethods`（该集合按口径冻结全部 legacy 实例方法；未知新方法一律算 v1 新增）。

---

## 3. 冻结集合与真实计数（2026-12-10 工作树）

`--update` 生成的 manifest：

- 路径：`docs/architecture/v1-freeze.json`
- `schemaVersion: 1`
- `hashAlgorithm: sha256`
- `hashNormalization: v1-freeze-sorted-sets/v1`
- `surfaceHash`：`sha256:7a8b2d01de081256ef0bdea755fc2874e66ee08233fed41a551811b126925873`

| 集合 | 计数 | 内容摘要 |
|---|---:|---|
| `v1SketchEntityKinds` | 5 | arc, circle, line, point, spline |
| `v1SketchConstraintKinds` | 19 | angle, coincident, concentric, diameter, distance, equal, fixed, horizontal, length, midpoint, mirror, offset, parallel, perpendicular, radius, slotWidth, symmetric, tangent, vertical |
| `v1FeatureOpKinds` | 12 | deleteFeature, deleteSketch, insertFeature, insertSketch, redo, reorderFeature, setFeatureSuppressed, undo, updateParams, updateSketch, updateSketchConstraint, updateVariables |
| `v1FeatureTypes` | 21 | booleanAdd, booleanBodies, booleanSubtract, cPlane, chamfer, draft, extrude, faceExtrude, featureMirror, featurePattern, fillet, hole, loft, mirror, moveFace, pattern, revolve, shell, splitPart, sweep, transform |
| `v1RpcMethods` | 20 | listPartStudios … renameBody（不含 9 个 v2/additive 方法） |
| `v1RibbonMainToolIds` | 20 | Onshape 草图 ribbon 主工具（含 `Sketch.*` 与 gated UI 项） |
| `v1RibbonVariantToolIds` | 32 | 34 个 `menuItem` 变体 − 2 个 v2-only（Conic/Normal） |
| `v1RegisteredToolIds` | 39 | 无条件 `IModelApp.tools.register` 的 toolId（创建 13、约束 12、尺寸 4、编辑/其它 10） |

Observed（只记录、不冻结）：`v2OnlyRibbonToolIds` = `Sketch.Conic`,
`Sketch.Constraint.Normal`；`gatedRegisteredToolIds` = `Sketch.Conic`。

`counts` 与各集合长度一致；所有集合按 ASCII 升序排序、去重；`surfaceHash` 覆盖
`frozen` 的固定键序 canonical JSON。

---

## 4. 语义与退出码

```text
node scripts/check-v1-freeze.mjs                 # 只读检查（CI 接入后的默认模式）
node scripts/check-v1-freeze.mjs --update        # 显式更新 manifest（不在 CI 运行）
```

- **默认只读**：不写文件、不 import 产品代码、不联网、不运行产品/真栈。
- **exit 0**：manifest 与源码的 8 个冻结集合完全一致，且 manifest 自校验通过。
- **exit 1**：集合新增/删除（给出最小差异，例如
  `v1SketchEntityKinds: source adds "circle" (manifest 5, source 6)`）。
- **exit 2**：用法/配置/解析错误（manifest 缺失或坏 JSON、manifest 结构非法、
  counts 与集合长度不符、manifest `surfaceHash` 与自身 frozen 不一致、源码缺失、
  冻结构造无法稳定解析、TypeScript 解析器不可用）。
- **manifest 自校验**：check 模式先校验 manifest 的 `surfaceHash` 是否匹配自身
  `frozen`；手改冻结集合但保留旧哈希会 exit 2，不会静默通过。
- **`--update`**：仅在评审过的 C0/cutover 变更中显式运行；保留既有
  `description`/`sources`/`classification`，重算排序集合、counts、observed 与哈希。
  新增 v2/additive RPC 方法时，应先把方法名加入
  `classification.v2AdditiveRpcMethods`（评审可见），再 `--update`。

---

## 5. 验证结果（2026-12-10，本机 Windows + node v24.20.0）

### 5.1 首次 `--update`（显式）

```text
> node scripts/check-v1-freeze.mjs --update
v1 freeze updated: docs/architecture/v1-freeze.json
(entity=5 constraint=19 featureOps=12 featureTypes=21 rpc=20 ribbon=20+32 tools=39)
exit 0
```

### 5.2 只读检查（默认门）

```text
> node scripts/check-v1-freeze.mjs
v1 freeze OK: entity=5 constraint=19 featureOps=12 featureTypes=21
rpc=20(+9 v2/additive) ribbon=20+32 (v2-only 2) tools=39 (gated 1)
surface sha256:7a8b2d01de08...
exit 0
```

### 5.3 测试（`node --test`）

```text
> node --test scripts/check-v1-freeze.test.mjs
✔ --update generates the manifest and the read-only gate passes
✔ --update preserves an existing description and classification
✔ new v1 entity, constraint and FeatureOp kinds are drift
✔ new v1 RPC method is drift; v2-only methods are not misreported
✔ unconditional new tool is drift; gated tool registration is not
✔ deletions of frozen ribbon ids, RPC methods and tools are drift
✔ missing, invalid and tampered manifests fail closed (exit 2)
✔ --update is deterministic and check mode never writes
✔ real repository matches the v1 freeze manifest
tests 9 / pass 9 / fail 0
exit 0
```

测试覆盖：

- 冻结匹配与真实仓库 PASS；
- 新增 entity/constraint/FeatureOp kind、v1 RPC 方法、无条件工具注册 → exit 1；
- 删除 ribbon 变体、RPC 方法、无条件工具注册 → exit 1；
- v2-only RPC 方法替换/重新分类、条件注册工具 → 不误报（exit 0）；
- manifest 缺失、坏 JSON、counts 不一致、冻结集合手改（哈希自校验）、
  无法稳定解析的 `kind` → exit 2；
- `--update` 两次字节一致；check 两次 stdout 一致且不写文件；
- `--help` exit 0、未知参数 exit 2。

---

## 6. 仍开放（不在本切片）

1. **D-07 配对真栈**：`VITE_SKETCH_V2_MODE=off` 时对 v2 行调用 legacy
   `updateSketch`/`updateSketchConstraint` 的后端 fail-closed 零写，仍需后端配对
   契约/真栈证据；本门是静态 v1 面冻结，不覆盖运行时写门。
2. **配对发布/CCB**：本门不替代 CCB、shared/backend/web 配对发布、接口冻结矩阵
   更新；`interfaceVersion=1.90.0` 仍未发布、CCB 未签。
3. **`sketchSlot` 口径**：capability `full` 与 ledger `partial` 的差异仍需
   capability/CCB 修正；本切片不翻能力、不改能力账本。
4. **C0 结论**：本切片只完成 C0 退出条件 2 的一项机械检查；C0 其他条件
   （评审清单、D-07、`sketchSlot` 口径、v1-only ADR 横幅）未因此关闭，C0 仍未过。
5. **静态解析边界**：工具注册面是源码语法快照，不是运行时 `IModelApp.tools`
   清单；构建期条件注册（Conic）按条件分支分类，不做运行时验证。
6. **新 v2 面分类**：新增 v2/additive RPC 方法或 v2-only ribbon capability 属于
   评审动作；manifest 未登记时门会失败关闭（exit 1），这是有意行为，不是自动放行。
7. **CI 接线**：未修改 `.github/workflows/ci.yml`；默认只读门与测试需要主会话在
   CI 中接入（建议与既有 `Contract freeze`/`Ops script tests` 同批）。
8. **不覆盖**：v1 DTO 字段增删（已由 `check-contract-freeze.mjs` 的全导出面哈希
   覆盖）、私有 backend v1 实现、v1 显示/求解/特征输入；本门不宣称这些面已冻结
   或已审计。

---

## 7. 不宣称

- 本文件不是 C0 通过/完成、不是 CCB/ARB 签字、不是 AIRR/ADR 批准、不是删除/
  迁移授权、不是 Gate/Stage/release 证据。
- 不宣称 v1 已只读/已退役/可删除；v1 仍是当前产品默认写路径。
- 不宣称 v2 已全量/对等/full/1:1；accepted=0。
- 不宣称任何产品行为、契约版本、能力账本、冻结矩阵或默认值已变化。
- 不修改 `docs/README.md`、cutover 图、CCB 或接口冻结矩阵；本文件只新增自身。

---

*C0 machine-gate working-tree evidence；2026-12-10；只新增脚本/manifest/测试/本文件；
未修改产品代码，未 commit/push。*
