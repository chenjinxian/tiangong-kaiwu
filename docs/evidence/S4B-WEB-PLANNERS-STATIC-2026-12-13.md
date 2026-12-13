# S4b Web v2 Midline 与 Transform 规划器静态证据（E1，2026-12-13）

> **状态：E1 静态/单元证据；不是 E2/E3，不是真栈/live 证据，不是能力 `supported/full`、**
> **接口冻结、产品启用或发布。`Sketch.Midline` 与 `sketchTransform` 仍禁用（`gated`），**
> **规划器未接入任何工具/Ribbon/store/禁用集/能力账本；E1 交付时 E2/E3/live/QA**
> **未执行（后续 2026-12-13 E2 test-only 规划器集成见
> `S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`；仍不是产品 E2/UI，E3/live/QA 未执行）。**
>
> 依据：`../architecture/AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md`
> （Owner 2026-12-13 按 D-S4B-01 B 授权 E1，显式 v1-equivalent、非 1:1 caveat）；
> `../architecture/AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md`。

## 1. 任务与范围

| 项 | 值 |
|---|---|
| Task | `FT-08 / S4b` E1（web-only 纯规划器） |
| 依据/授权 | Owner 2026-12-13：D-S4B-01 B（v1-equivalent、非 1:1 caveat）、D-S4B-02 授权 E1 规划器与单测 |
| 实现提交 | `aecd2e0beb` `feat(web): add S4b Midline and translation-only Transform planners`（2026-12-13） |
| 实现范围 | 两个纯规划器 + 共享顶点 helper 抽取 + E1 单测 |
| 未修改 | shared/RPC/schema、私有 backend/native、工具类、Ribbon、store、disabled set、能力状态 |
| E1 交付时未执行 | E2 test-only 集成、E3 产品 e2e、SK-C02/SK-E09 live 采集、求解器映射、人类 QA、发布；**后续（2026-12-13）E2 test-only 规划器集成已执行（`S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`，既有 release stack 代理 + candidate MS，非隔离栈/fresh DB），不是产品 E2/UI；E3/live/QA 仍未执行** |

## 2. 交付内容

### 2.1 Midline（`internal/sketch-v2-midline-plan.ts`）

- `planSketchV2Midline(input)`：纯函数，零 RPC/store/undo，不铸造持久 ID。
- 固定 draftKey：`v2midline:line`、`v2midline:mid`、`v2midline:midpoint`
  （可覆盖，批次内必须唯一）。
- 恰好 3 个有序 op：`createEntity` line → `createEntity` point →
  `createConstraint` midpoint（不拆批、无 relation/symmetric/隐藏点/额外自动约束）。
- `start = 2*mid - end`；line class = `construction ? 'construction' : 'normal'`；
  point 恒 `normal`（v1 构造模式不作用于 point）。
- midpoint binding 固定为 point vertex（`role:'point'`）+ line entity
  （`role:'curve'`），与既有 v2 约束工具同形。
- 稳定失败码 `web-sketch-v2-edit/midline-*` + `zeroWrite: true`，失败不返回 plan：
  - 缺失/非对象/非数字/非有限输入、非法 construction 标记 →
    `midline-unsupported`（reason `missing-input` / `non-finite-input` /
    `invalid-construction-flag`）；
  - 精确 `mid == end`（两坐标逐位相等）→ `midline-unsupported`
    （reason `duplicate-input`）；
  - 近重合 `|end-start| < 1e-12`（严格小于；恰好 `1e-12` 不判退化）或计算溢出
    → `midline-degenerate`（reason `zero-length` / `non-finite-result`）；
  - draftKey 空白/超 200/纯数字/重复 → `midline-invalid-draft-key`。
- 测试：`test/sketch-v2-midline-plan.test.ts`，18 tests（几何/构造模式/binding/
  确定性请求 JSON/shared 严格 build/失败路径）。

### 2.2 Transform（`internal/sketch-v2-transform-plan.ts`）

- `planSketchV2Transform(design, input)`：translation-only 子集（非 1:1），只产出
  `updateEntity`，按 canonical entity id 升序；无 create/constraint op、无新身份
  （`idMap` 为空）。
- 支持 kind：line/circle/arc/fitSpline；几何只平移位置字段（line 端点、circle/arc
  圆心、fitSpline 拟合点），radius/角度/closed/端点导数/约束/尺寸原样保留。
- 移动集 = 选中曲线 + 每个结构顶点的全部 co-owner（复用导出的共享顶点 helper，
  同批 all-owner 展开）。
- 准入限制：曲线-only（point-only → `transform-unsupported`；point+curve 混合 →
  `transform-invalid-selection`）、`origin:'user'`、无 `externalRefId`、非 relation、
  `class:'normal'`、kind ∈ {line,circle,arc,fitSpline}。
- delta 守卫：必须有限；`hypot(du,dv) <= tolerance`（缺省
  `geometricClosureTolerance` = 1e-7）→ `transform-degenerate`，禁止静默 no-op。
- 批次上限：去重选择立即超过 `SKETCH_EDIT_MAX_OPS_V2`（1000）→ early
  `too-many-ops`（先于实体解析/共享展开）；共享展开后超过上限 → post-expansion
  `too-many-ops`。
- 共享 owner 映射按 frame（center）→ endpoint 两阶段执行，避免同一 arc co-owner 的
  center/endpoint 同时被共享时的处理顺序依赖。
- 测试：`test/sketch-v2-transform-plan.test.ts`，51 tests（translation-only 成功
  路径、共享顶点 all-owner、选择/准入 fail-closed、delta/tolerance、malformed raw
  input、共享 co-owner fail-closed、快照/commit 严格解析）。

### 2.3 共享顶点 helper 抽取（`internal/sketch-v2-edit-tools.ts`）

- 抽出并导出 `expandSketchV2SharedVertexOwners` /
  `validateSketchV2SharedVertexMoves`；`planSharedVertexUpdates` 保留为薄封装
  （不传新选项 = C2-W08 trim/extend 原行为）。
- 新选项均为 additive 且有缺省：`rejectRelationOwners`、`allowedCoOwnerKinds`、
  `rolePhase`。
- `test/sketch-v2-edit-tools.test.ts` 47 tests 继续通过（C2-W08 缺省行为不变）。

## 3. 静态验证（2026-12-13）

工作目录 `luban-cad/apps/web`：

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 vitest run src/modules/part-studio/test/sketch-v2-midline-plan.test.ts` | 1 file / 18 tests passed |
| `corepack pnpm@10 vitest run src/modules/part-studio/test/sketch-v2-transform-plan.test.ts` | 1 file / 51 tests passed |
| `corepack pnpm@10 vitest run src/modules/part-studio/test/sketch-v2-edit-tools.test.ts` | 1 file / 47 tests passed |
| 上述 3 个文件合并运行 | 3 files / 116 tests passed |
| `corepack pnpm@10 vitest run`（全量） | 272 files / 4993 tests passed |
| `corepack pnpm@10 exec tsc --noEmit` | exit 0 |
| `corepack pnpm@10 exec eslint <3 source + 3 test files>` | exit 0（targeted） |

- 全量运行出现 1 条既有 jsdom 噪声：
  `Error: Not implemented: HTMLCanvasElement.prototype.getContext (without installing the canvas npm package)`
  （`SketchEntityPicker` 绘制 effect）；测试全部通过，与本切片无关。
- 未接线验证：`grep` 显示只有两个规划器源文件及其测试引用
  `planSketchV2Midline`/`planSketchV2Transform`；`Sketch.Midline` 与 `sketchTransform`
  仍在 `internal/sketch-v2-disabled-commands.ts`，`internal/capabilities.ts` 仍为
  `gated`。
- 变更范围：实现提交仅改 5 个 web 文件（2 个新规划器 + `sketch-v2-edit-tools.ts`
  + 2 个新测试）；无 shared/backend/schema/native 变更。

## 4. 独立技术复核与修复

独立技术复核已完成，发现项均已修复并复核：

1. **arc co-owner 顺序**：共享 owner 映射改为 frame（center）先于 endpoint；两种
   canonical ID 顺序均有回归测试（“两种 canonical 顺序都成功且几何一致”）。
2. **malformed raw input 守卫**：`normalizeTransformInput` 对 undefined/null/非数组/
   非对象/非数字 delta/tolerance 稳定失败，不抛异常。
3. **early op cap**：选择去重后立即检查 1000 上限（先于实体解析/共享展开）；实体
   查找改用 `Map`。
4. **移除 tautological `idMap` 断言**：请求层无 create/relation op 即无新身份请求，
   不再断言计划不存在的字段。
5. **co-owner kind 白名单**：point/line/circle/arc/fitSpline；其余 kind →
   `transform-unsupported`（reason `unsupportedCoOwnerKind`）。

## 5. 已知残余（E2/E3 或后续切片）

1. **E2 求解映射未证（E1 时点）**：Midline 的 point+line midpoint binding、Transform 的
   共享顶点同批 `updateEntity` 在 solver/输出/undo 的映射均未在真栈验证；E1 交付时
   E2 test-only 集成、E3 产品 e2e 均未执行。**后续（2026-12-13）E2 test-only 规划器
    集成已证本 fixture 的 midpoint binding solve（underConstrained/dof 12）与共享顶点
    updateEntity/undo/冷重开，见 `S4B-TESTONLY-E2-PLANNERS-2026-12-13.md`；环境为既有
    release stack 代理 + candidate MS（非隔离栈/fresh DB），不是产品 E2/UI、不是
    output/Region 证据；E3/live/QA 仍未执行。**
2. **co-owner class 不设限**：全 owner 拓扑完整性优先，construction/annotation
   co-owner 仍随批更新；选中实体仍只准 `normal`。若 E2 证明 solver 语义需要限制，
   另行决策。
3. **arc 两端点共享但圆心不共享**：规划器按 `position-mismatch` 稳定 fail-closed
   （有意行为，避免端点移动后弧几何/圆心不一致）；E1 无该场景成功测试，完整处理
   留后续切片。
4. **Transform 仅 translation**：rotation/uniform scale/复制/基点/gizmo 接线不在本
   切片（AIRR §4.3）。
5. **工具仍禁用**：无 tool/Ribbon/store/disabled-set/capability 接线；
   `Sketch.Midline` 与 `sketchTransform` 仍 fail-closed。
6. **live 证据未采集**：SK-C02/SK-E09 仍 `not-collected`；无 1:1 宣称。

## 6. 不宣称

- 不宣称 S4b 完成、Midline/Transform 可用、入口已启用、能力 `supported/full`、
  接口/schema 冻结、Onshape 1:1、正式/产品 E2/E3/live/QA 通过（本文件所记 E2 仅为
  test-only 规划器集成）、Gate 变化或发布。
- 不包含私有源码、私有路径、native 证据、密钥或客户数据；无伪造 PASS。
