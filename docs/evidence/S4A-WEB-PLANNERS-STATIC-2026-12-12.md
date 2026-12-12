# S4a Web v2 草图规划器静态证据（E1，2026-12-12）

> **状态：E1 静态/单元证据；不是 E2/E3，不是真栈证据，不是能力 `supported/full`、**
> **接口冻结、产品启用或发布。所有 S4a 工具/入口保持禁用；真栈 e2e 未执行。**
>
> 依据：`AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md`（Owner 2026-12-12 授权；
> 独立复核 3 High / 5 Medium / 4 Low 全部关闭）；`AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md`。

## 1. 任务与范围

| 项 | 值 |
|---|---|
| Task | `FT-08 / S4a`（web-only v2 规划器 A） |
| Branch | `feat/web-ft08-s4a-sketch-planners` |
| 实现范围 | 纯规划器 + 单批提交助手 + E1 单测 + 账本注记；无产品入口接线 |
| 未修改 | shared/RPC/schema、私有 backend/native、disabled set、Ribbon、能力状态、树粘贴菜单、工具类写路径 |
| 未执行（作为 S4a 证据） | 真栈 e2e、E2/E3、web production build、backend gates、native；Docker/MS 仅在门禁评估中启动，未用于 S4a 断言 |

## 2. 交付内容

1. **通用计划层**：`internal/sketch-v2-edit-plan.ts` 提供 `SketchV2EditPlan` /
   `applySketchV2EditPlan` / `commitSketchV2EditPlan`，新增 `createConstraint` 步骤；
   `sketch-v2-edit-tools.ts` 委托同一实现，trim/split 全请求 JSON 逐字节回归（固定
   `batchId`/`opId`/`draftKey`）。
2. **Offset（单成员）**：`internal/sketch-v2-offset-plan.ts`；line → 偏移线 + parallel +
   line/line `minimumDistance`（`driving:true`，`twoEntities`）；arc/circle → concentric +
   radius `R±d`；无自由点方案；失败零写。
3. **Slot（单直线、construction 源）**：`internal/sketch-v2-slot-plan.ts`；2 弧 + 2 边界线
   （共享顶点附件）+ coincident×2 + tangent×4 + parallel×2 + diameter + equal，共 14 ops；
   normal 源/弧/闭环/整圆/链式 fail-closed（D-S4A-01）。
4. **Fillet/Chamfer（line-line、独立单 owner 角点）**：
   `internal/sketch-v2-corner-geometry.ts`、`sketch-v2-fillet-plan.ts`、
   `sketch-v2-chamfer-plan.ts`；共享角点/度数≠2/显式点角点 fail-closed；Fillet 6+N ops；
   Chamfer 11+N ops（含 `fix(cp)` 锚定、点/点 `minimumDistance`×2、construction 辅助点）。
5. **v2 剪贴板**：`internal/sketch-v2-clipboard-plan.ts`、`sketch-v2-clipboard-store.ts`；
   canonical 快照、实体闭包、共享顶点 lineage 重放、约束/尺寸重映射、origin 保留、
   显式丢弃报告、同 frame 限制、批量上限；与 v1 剪贴板分离。
6. **树内设计钉住粘贴**：`internal/sketch-v2-design-pinned-paste.ts`；只读文档/模式门
   （editor enforce + v2 enforce；off/shadow 零发送）、`getSketchDesign` 分类、
   `commitSketchV2Edit` 单批、不裸调 `fs.applySketchEdit`、不乐观改树；菜单仍禁用。
7. **禁用回归**：新增 `SketchFilletTool.test.ts` / `SketchChamferTool.test.ts`；
   Offset/Slot 既有禁用测试保持；禁用集/Ribbon/能力账本状态未变。
8. **账本注记**：Offset/Slot/Fillet/Chamfer/剪贴板 scope note 记录“S4a E1 规划器存在、
   入口仍禁用、E2 未执行”；状态/缺失项未升级。

## 3. 静态验证（2026-12-12）

| 命令（工作目录 apps/web） | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit` | exit 0 |
| `corepack pnpm@10 run lint` | exit 0 |
| `corepack pnpm@10 exec vitest run <10 S4a 测试文件>` | 10 files / 134 tests passed |
| `corepack pnpm@10 run test` | 270 files / 4924 tests passed |
| `corepack pnpm@10 run typecheck:e2e` | exit 0 |
| `corepack pnpm@10 exec playwright test --list` | 662 tests / 261 files（**仅 list，未执行**） |

仓库根：

| 命令 | 结果 |
|---|---|
| `node scripts/check-contract-freeze.mjs` | OK（1.92.0） |
| `node scripts/check-modeling-freeze.mjs` | OK（41 modules） |
| `node scripts/check-rpc-validator-freeze.mjs` | OK |
| `node scripts/check-v1-freeze.mjs` | OK |
| `node scripts/parity/verify-capability-ledger.mjs` | OK（136 rows） |
| `node scripts/check-contract-bundle.mjs --mode ci/release` | 在账本/bundle 刷新后验证（见提交） |

- jsdom canvas warning 为既有噪声；测试通过。
- 独立整分支复核的 7 个 Low 已关闭：Offset 200 字符 draftKey 预检、Fillet/Chamfer 1000-op 上限预检、
  剪贴板 constructor/nominalSource provenance 报告、浅 v2 design 不抛异常、4097 fit-point 上限测试；
  AIRR 的 Slot 输入形态/失败码同步。
- `grep` 证明产品源码（非测试/非 internal 新模块）零导入 S4a 规划器；disabled set、
  Ribbon、`capabilities.ts`、树粘贴 gate 均未修改。

## 4. 已知残余（E2/E3 或后续切片）

1. **真栈未执行**：所有 v2 求解/区域/输出/undo/冷重开/UI 交互未验证；`vertexAttachments`
   （SK-C13）、`minimumDistance`/`fix`/`equal`/`tangent`/`concentric` 的 solver 映射、
   同批 draft binding/update 校验顺序（OD-4/OD-16）均待 E2。
2. **共享顶点角点**：无 `splitVertex`/unshare op，Fillet/Chamfer 对共享角点 fail-closed；
   归 S4c/OD-1。
3. **Slot**：仅 construction 源线；normal 源、弧/整圆/闭环/链式/混合模式归 S4c。
4. **Offset**：仅单成员；line 方案只固定法向距离（保留沿向/长度 DOF，不作下游 profile）；
   链式偏移归 S4c；point+anchor 备选未实现。
5. **Fillet/Chamfer**：仅 line-line 独立角点；line-arc 留 S4a.2；共享/点角点拒绝。
6. **剪贴板/树粘贴**：仅同 frame、目标局部坐标；跨平面、表达式/groupId 重算、菜单启用
   留后续；树粘贴入口仍禁用。
7. **能力账本**：状态未升级；S4a 只是规划器存在，不是产品可用性。
8. **S4b/S4c/S4d/S4e/S4f/S5**：仍按各自门禁 BLOCKED 或待授权（见对应 AIRR/ADR）。

## 5. 不宣称

- 不宣称 S4a 工具可用、入口已启用、能力 `supported/full`、接口/schema 冻结、E2/E3 通过、
  Gate 变化或发布。
- 不宣称 profile/region/求解/undo 已通；真栈未执行即写“未执行”。
- 不包含私有源码/native 证据/密钥；无伪造 PASS。
