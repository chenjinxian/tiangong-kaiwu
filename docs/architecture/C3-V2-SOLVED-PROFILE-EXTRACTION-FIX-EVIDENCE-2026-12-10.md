# C3 v2 输出：solved 轮廓提取修复（缺陷 C）证据（2026-12-10）

> 范围：修复 `C3-V2-HOLE-WEB-UI-E2E-EVIDENCE-2026-12-10.md` §5 缺陷 C ——
> 驱动尺寸的 line 轮廓在 v2 `getSketchV2Output` 中 0 Region。
>
> 性质：私有仓代码修复 + test-only 隔离真栈验证。**不启用能力、不改变产品默认
> （`SKETCH_V2_OUTPUT_MODE` 默认 off 等均不变）、不改变 Gate/Stage、不改公共契约、
> 不 commit/push/publish。** 公共仓仅新增本文档，未编辑 `docs/README.md` 或其他总表。

## 1. 根因

v2 输出提取器（私有仓 `modeling-server/src/feature/SketchProfileExtraction.ts`）
在构造 line/arc/circle 轮廓时使用的是 **design 中的 authored 几何**，随后要求它与
**solved 顶点位置** 逐点匹配，容差为 shared
`SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance = 1e-7`：

- line：`pointsClose(design.line.start/end, solved vertex position)`；
- arc：由 design 的 center/radius/angles 反算端点，再与 solved 起点/终点顶点比较；
- circle：design 圆心与 solved 圆心顶点比较，**半径也取自 design**。

驱动尺寸天然让求解结果偏离 authored 输入。UI 实测设计中 authored 端点
x=4.996742671009763、solved 端点 x=4.9185667752442965（≈0.078 mm，远超 1e-7），
4 条共享顶点 ID 的 line 全部被判为 `sketch/profile-near-miss` 跳过，无法由
persistent-ID 成环 → `regions=[]` → FeatureDialog 无 profile chip → 无法拉伸。
圆在该用例中未暴露问题仅因为 Fix 后圆心 design==solved，且旧代码只校验圆心
（不校验半径）——同一类问题对“驱动半径/圆心”的圆与“驱动半径/角”的弧同样存在。

补充事实（输出记录里存的是什么）：shared `createSketchOutput`
（`luban-cad/packages/shared/src/modeling/sketch-ir.ts`，`solve.solved.entities/
vertices` 映射处）写入 `SketchOutput` 的 entities/vertices **本来就是 solved
几何**；修复后的真栈记录中可直接看到 line 端点为 solved 10（见 §4.2）。
消费端 `SketchV2FeatureConsumption` 也按 solved 几何校验并建 kernel loop；
唯一错误点是提取器用 design authored 几何组环。

## 2. 修复语义（选择与不变量）

**输出代表 solved receipt，而不是 authored design。** 设计仍是唯一的
顶点归属/身份事实；几何边界与面积来自 solved。

- line：边界与精确面积（Green 定理）取自 solved line entity 的 start/end；
  arc：取样与面积取自 solved arc 的 center/radius/startAngle/endAngle；
  circle：取样与面积取自 solved circle 的 center/radius（半径不再用 authored）；
  conic：维持既有 solved 语义（rho 必须回显 design）。
- **持久身份锚定保留**：每条 solved 曲线仍要求其 anchor 与同名 solved 顶点
  位置在 `1e-7` 内一致（line 两端、arc 两端、circle 圆心、conic 三锚点）。
  不一致的 solved receipt 仍 `sketch/profile-near-miss` 跳过，不产出 Region。
- **闭环仍只由 persistent vertex ID 决定**（shared
  `assembleSketchProfileChains`）：数值接近但 ID 不同仍是 open wire +
  `sketch/profile-near-miss`，绝不自动闭合。
- 不放宽任何容差、不按坐标匹配身份、不改共享顶点身份/拓扑引用。
- **共享契约与记录形状不变**：`SketchOutput` / `SketchOutputRecordV1` /
  1.0.5 envelope 均未改；`designHash`/`sketchRevision`/`solvedHash` 语义不变。
- **提取器版本 v3 → v4**（`sketch-region-extractor-v4`）：按模块既有规则，
  语义变化必须 bump 版本并改变 `outputHash`。旧的 v3 派生记录因此
  `unsupported-version` fail-closed，需要显式重建（派生缓存，不伪造兼容）。

## 3. 代码改动（私有仓，未提交）

- `modeling-server/src/feature/SketchProfileExtraction.ts`
  - line/arc/circle 分支改读 `coverage.entities`（solved entity geometry）；
  - 保留 vs solved 顶点的 anchor 检查与 near-miss 语义；
  - `SKETCH_REGION_EXTRACTOR_VERSION = "sketch-region-extractor-v4"`，头注释更新。
- `modeling-server/src/feature/SketchProfileExtraction.test.ts`
  - 新增 “solved geometry drives output (defect C)” 组 7 例：驱动矩形
    （authored 9.92 → solved 10）成 1 Region、面积 100、4 token 闭环；
    真实不闭合（不同顶点 ID、坐标重合）仍近失配拒收；solved 曲线与其
    solved 顶点不一致仍拒收；驱动圆半径/圆心、双弧半径使用 solved；
    版本 pin 更新为 v4。
- `modeling-server/src/feature/SketchOutputProducer.test.ts`
  - 新增 2 个 StandaloneDb producer 用例：驱动矩形 enforce 写出 1 Region、
    area=100，记录 entities/vertices 为 solved 10，design 保持 authored 9.92；
    stale solved entity geometry（authored 副本）仍 near-miss、不产 Region；
  - 3 处 extractor 版本 pin 更新为 v4。
- `modeling-server/scripts/run-c13-conic-real-stack.mts`（test-only canary）
  - 期望 extractor 版本更新为 v4（共享顶点 conic 门不再改变版本）。
- `modeling-server/scripts/run-c3-v2-solved-profile-real-stack.mts`（新增，test-only）
  - 隔离栈真实 solver + 真实 `applySketchEdit`/`getSketchV2Output`/extrude：
    authored 9.92 共享顶点方形 + 3 个 point entity（coincident 到角点）+
    2 个 point-to-point `minimumDistance=10` + fix/horizontal/vertical/
    parallel/perpendicular，真实求解到严格 10×10，再拉伸 5 mm。

未触碰：shared/公共仓代码、record 1.0.5 形状、web UI、`SketchDesignEditBatch`/
`SketchDesignPersistence` 主体（并行子代理负责缺陷 A）。

## 4. 验证结果（实测）

环境：Windows；`corepack pnpm@10`；modeling-server 工作树源码。

### 4.1 静态与单元/StandaloneDb

- `tsc --noEmit`：通过；`eslint`（改动 3 个 src 文件）：通过。
- `SketchProfileExtraction.test.ts`：**41/41 pass**（含新增 7 例）。
- `SketchOutputProducer.test.ts`（StandaloneDb）：**38/38 pass**（含新增 2 例）。
- 输出栈 targeted 串行批次（`--no-file-parallelism`）：
  Extract/Producer/Record/Consumption/Gate/sketchV2Output/RPC gate/
  Schema105/UndoGroup/FeatureConsumption/Revolve/spike-c13 ——
  **14 files / 246 tests pass**。
- Sketch design/RPC 回归串行批次：
  `FeatureRpcImpl.sketchV2`、`createSketchV2`、`SketchDesignPersistence`
  （含 solverPort）、`SketchDesignService`、`SketchDesignEditBatch.sharedVertex`
  /`conicRho`、`SketchSolvedLineageRestamp`、`SketchSolveWorkerDispatcher`、
  `SketchV2C4Migration`、`SketchV2Migration` —— **11 files / 221 tests pass**。
- 已知 flake（如实记录）：首次以默认并行跑 6 个含 StandaloneDb 的文件时，
  `SketchV2FeatureConsumption.test.ts` 出现 `BisCore:Model has no superclass`
  的 schema/host 竞态（28 failed）；单跑与 `--no-file-parallelism` 复跑均
  **45/45 pass**。与本改动无关，属测试宿主并行初始化竞态。

### 4.2 隔离真栈（C13 canary，test-only；从不使用 live 端口）

- 拓扑与端口：Hub 29110 / MS 29111 / WA 29112 / Azurite 29100（
  `docs/PORTS.md` 的 live 段 5300/5301/5400–5403/10500–10502 均未使用）。
- MS 以当前工作树源码（tsx）运行；真实 solver worker
  （`SKETCH_V2_SOLVER_MODE=worker`）、`SKETCH_V2_OUTPUT_MODE=enforce`、
  1.0.5 record、命名 v2；脚本仅追加 test-only
  `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`。
- 新脚本 `run-c3-v2-solved-profile-real-stack.mts`：**27/27 checks pass**。
  - design authored L1 端点为 **9.92**（设计未被求解/输出回写）；
  - 真实求解后输出 `solveStatus=solved`、`outputEligible=true`；
  - `regions=1`、loop 为 1 outer + 4 line tokens、**area=100**（不是
    9.92²=98.4064）；`solvedHash=sketch-solved-v1:f92bc38ea3be383a`；
    `regionId=lbid_360757179902ba04dfc0e76427835ba9`；
  - 输出记录中 L1 的 solved 端点 x=**10**、角点 B 顶点=(10,0)；
    authored vs solved 差 **0.08 mm ≫ 1e-7**（正是旧代码被判 near-miss 的条件）；
  - 拉伸 distance=5：**volume=499.99999999999994 ≈ 500 mm³**；
    feature tree 含且仅含 1 个 extrude。
- 既有真栈回归（同一隔离栈）：
  - `run-c3-v2-extrude-real-stack.mts`：**70 checks / 0 failures**
    （固定 10×10 矩形 500、圆 throughAll 减体积、under-constraint 拒收、
    updateParams/冷开、regionRefs 等）；
  - `run-c3-v2-hole-real-stack.mts`：**45 checks / 0 failures**
    （板拉伸 + 三孔、位置引用、冷开）。
- 证据 JSON（本机 TEMP，未入库）：
  - `%TEMP%/c3-v2-solved-profile-20261210/evidence/c3-v2-solved-profile-real-stack.json`
  - `%TEMP%/c3-v2-extrude-20261209/evidence/c3-v2-extrude-real-stack.json`
  - `%TEMP%/c3-v2-hole-20261209/evidence/c3-v2-hole-real-stack.json`
- 栈已 `stack.mjs stop`（`compose down -v`，无残留 c13 容器/卷）。

## 5. 仍开放 / 风险

1. **UI 重跑由主会话执行**：缺陷 A（矩形批次 midpoint 绑定 parser 拒收）仍阻塞
   Web UI 轴对齐矩形路径；本修复的真栈证据用 RPC + 真实 solver 构造驱动矩形，
   未动 web。修复后原 UI 复现用例应重跑并给出 500/484.2920369… 证据。
2. **缺陷 B 未动**：horizontal/vertical 距离尺寸等子族在 worker 中仍
   unsupported；本用例使用 point-to-point `minimumDistance` + coincident。
3. **派生缓存失效**：extractor v4 使旧 v3 输出记录 `unsupported-version`
   fail-closed，必须显式重建；这是有意的诚实失效，不是回归。
4. **产品默认不变**：所有 v2 输出/消费门仍是默认 off；隔离栈 flags 仅
   test-only 证据，不构成产品启用。
5. 无 commit/push/publish；无 Gate/Stage/release 变化；未声明 C3/Hole 全变体
   或 Onshape 1:1 完成。
