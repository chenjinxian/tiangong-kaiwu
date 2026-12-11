# getSketchDesign unavailable 信封契约扩展 + 私有/Web 修复证据（2026-12-10）

> 状态：**工作树实现（未 commit/push，未启用能力，Gate/Stage 不变）。**
> 目标：元素 id 寻址（不存在 / legacy 行 / 已删除 v2 草图）的
> `getSketchDesign` unavailable 信封不再被 shared 严格 parser 拒绝，同时
> **不放宽 canonical 校验、不伪造 canonical**；并修复 W-16 对 legacy 行的
> 误分类（`design-invalid` → legacy）。
> 默认 off 行为不变；`interfaceVersion` 保持 **1.90.0**（未发布列车，
> contract/validator freeze 与 bundle 已按正常流程 `--update`/重生成，待
> Owner/CCB 签收）。

---

## 1. 契约形状（shared）

`SketchDesignReadUnavailable`（`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`）
additive：

```ts
export interface SketchDesignReadUnavailable {
  readonly kind: "unavailable";
  /** 目标解析到 v2 设计身份时给出；仍为 ^lbid_[0-9a-f]{32}$。 */
  readonly sketchId?: SketchId;
  /** 只能按存储身份寻址（legacy/不存在/已删除）时回显 BIS 元素 id。 */
  readonly sketchElementId?: string;
  readonly code: SketchDesignReadErrorCode;
  readonly diagnostics?: readonly SketchDiagnostic[];
}
```

严格 parser（`v2-fields.ts`）规则：

- **`sketchId` 与 `sketchElementId` 恰有其一**；都缺/双给 →
  `rpc-v2/invalid-id`（fail-closed）；
- `sketchId` 仍走既有 `parseSketchId`（canonical 校验逐字不变）；
- `sketchElementId` 走 BIS 元素 id 形状 `^0x[0-9a-f]{1,16}$`（Id64String
  形状；只做形状校验，不解析/不读 BIS）；非法值 → `rpc-v2/invalid-id`；
- `kind:"v2"` 成功分支不变（canonical `sketchId` + definition 一致性）；
- 新增导出：`isSketchElementIdRef`（形状 guard）与
  `makeSketchDesignReadUnavailable`（构造 helper；用同一严格 parser 校验，
  构造非法信封直接抛错）。

所有既有 canonical unavailable 构造点（canonical `sketchId`）逐字兼容；
`interfaceVersion` 保持 `1.90.0`。

---

## 2. 私有修复（luban-backend / modeling-server）

`getSketchDesign` 全部分支的身份策略：

| 分支 | 身份输出 |
|---|---|
| gate off | 请求 id 为 canonical → `sketchId`；否则 → `sketchElementId`（不解析请求、零 DB 读；纯形状分类） |
| 读 ACL 拒绝 | 同上（读文档前，零 DB 读） |
| v2 格式门 | 同上（解析前） |
| 目标解析失败（不存在/ambiguous/scope-missing） | 原始请求 id 按形状分类 |
| legacy 行 / 读失败 / `read.kind !== "v2"` | `resolved.canonicalSketchId` 仅当**形状确为 canonical** 才用，否则 `resolved.sketchElementId` |
| v2 行 marker 损坏（非 canonical） | 不采用损坏 marker；回退元素 id（新增 hardening） |
| journalSeq/invalid envelope/internal catch | canonical 已知（`read.sketchId` 或 resolved）→ `sketchId`；否则元素 id |

实现要点：

- `SketchV2Rpc.ts` 删除 unavailable helper 内的 `as SketchId` 强转；
  `disabledSketchDesignRead` / `unavailableSketchDesignRead` 统一走
  `sketchDesignReadUnavailable`：canonical 形状 → `sketchId`，其它 →
  `sketchElementId`；
- **unavailable 自校验**：每个 unavailable 结果返回前调用
  `validateSketchDesignReadResultV2`；不合法（请求引用既非 canonical 也非
  BIS 元素 id 的调用方违约）记录
  `rpc.getSketchDesign.unavailableEnvelopeInvalid` 稳定诊断，仍保持诚实信封
  （不伪造身份），接收端 fail-closed；
- `resolveSketchTarget` 只在 `isCanonicalSketchId(row.sketchId)` 时回填
  `canonicalSketchId`（损坏 marker 不外泄）；
- gate-off/ACL 分支不新增任何 DB 读；默认 off 输出形状合法（元素 id →
  `sketchElementId`，canonical → `sketchId`）。

---

## 3. Web 修复

- `internal/sketch-v2-readsurface.ts`：`SketchV2DesignReadOutcome` 的
  unavailable 分支透出 `sketchId?`/`sketchElementId?`（恰一）；
- `internal/sketch-v2-output-ui.ts` `classifySketchV2DesignRead`（W-16 唯一
  分类器）：
  - `sketchElementId` + `sketch/not-v2` / `sketch/migration-required` →
    **legacy**（打开 legacy 路径；修复原先把合法信封误判为
    `web-sketch-v2-output/design-invalid`）；
  - canonical `sketchId` + 同码（v2 已删除/不存在的 canonical 寻址）→
    **unavailable fail-closed**（绝不回退 legacy）；
  - 其它 unavailable/invalid → fail-closed 稳定码不变；
- `internal/sketch-v2-edit-entry.ts` / `internal/sketch-v2-delete.ts` /
  `FeatureTree.tsx` 复用同一 classifier，无第二套判定；删除探测在
  deleted canonical → `web-sketch-v2-output/design-unavailable`，
  element-id legacy → `legacy`；
- 默认 off/v1 行为不变（off 不调用 `getSketchDesign`；shadow/enforce 的
  legacy 读/写路径不变）。

---

## 4. 测试与门禁（工作树，2026-12-10）

| 项 | 命令/范围 | 结果 |
|---|---|---|
| shared 全量 | `corepack pnpm@10 run test`（tsc test config + vitest） | **63 files / 2218 tests passed** |
| shared 构建 | `corepack pnpm@10 run build`（tsc） | PASS |
| shared 新增契约测试 | `sketch-v2-rpc.test.ts`：恰一（canonical/元素 id）/双给/都缺/非法 canonical/非法元素 id/未知 key/构造 helper | PASS（文件 47 tests） |
| 私有 tsc | `corepack pnpm@10 exec tsc --noEmit` | PASS |
| 私有定向 | `FeatureRpcImpl.sketchV2.test.ts` + `FeatureRpcImpl.deleteSketchV2.test.ts`，`--no-file-parallelism` | **2 files / 49 tests passed**（含 StandaloneDb 真实 handler/persistence） |
| 私有 getSketchDesign 场景 | `-t "getSketchDesign"` | **7 passed / 34 skipped**：正例 round-trip、off（元素 id/canonical）、ACL、legacy 行、非存在元素 id、已删除 v2（元素 id + canonical）、损坏 marker |
| Web tsc | `corepack pnpm@10 exec tsc --noEmit` | PASS |
| Web eslint | `corepack pnpm@10 run lint` | PASS |
| Web 全量 | `corepack pnpm@10 exec vitest run` | **244 files / 4446 tests passed**（jsdom；含新形状/legacy 分类/双给/都缺拒绝/删除探测） |
| freeze contract | `node scripts/check-contract-freeze.mjs` | PASS；`LubanFeatureRpcInterface 1.90.0` |
| freeze validator | `node scripts/check-rpc-validator-freeze.mjs` | PASS；`@luban-cad/shared:src/rpc/v2-fields` |
| contract bundle | `node scripts/generate-contract-bundle.mjs` + `check-contract-bundle.mjs --mode ci` | PASS（`WARN source.dirty=true`，release 模式需干净源） |

新 freeze 哈希（工作树）：

- `contract-freeze.json` → `LubanFeatureRpcInterface`（1.90.0）
  `sha256:fc138c4afb6b3298cf53863fa68735dcbdaa030e91a7bc4d262c4f8334d55e9d`
- `rpc-validator-freeze.json` → `@luban-cad/shared:src/rpc/v2-fields`
  `sha256:e21d62341094ac9821595eb5ab1c34734044e148259d58717b4d54c68c1832a7`
- `docs/contracts/contract-bundle.json` 已重生成（`LubanFeatureRpcInterface
  1.90.0`；`check-contract-bundle --mode ci` OK；source dirty）

已知红（与本切片无关，未改）：shared `eslint` 仍报既有
`sketch-v2.test.ts` no-shadow、`sketch-v2-delete.test.ts` unused-vars、
`v2-fields.ts` 两处 `Math.hypot` 受限属性；本切片改动文件（除上述既有
`Math.hypot` 外）无新增 lint 错误。

---

## 5. 边界与仍开放

- **默认 off**：`RPC_SKETCH_V2_MODE`/`SKETCH_V2_DELETE`/Web 各 Vite 门均
  未改默认值；未启用任何能力；Gate/Stage/能力账本/发布状态不变。
- 本切片**未运行**真栈 e2e（默认 off、工作树实现；私有证据为
  StandaloneDb 真实 handler/persistence）。C13 隔离栈删除后
  `getSketchDesign` 元素 id 寻址的真栈复验仍开放。
- 调用方传入既非 canonical 也非 BIS 元素 id 的自由文本引用时，契约无法
  表达该“请求引用”：私有保持诚实信封并记录诊断，Web/receiver 以
  `rpc-v2/invalid-id` fail-closed（不伪造身份）。
- 已删除 v2 以**元素 id** 寻址时信封为 `sketchElementId` +
  `sketch/not-v2`，与 legacy 行同形；Web 按 W-16 规则归为 legacy 引导
  路径（canonical 寻址的 deleted v2 才可区分并 fail-closed）。若要区分
  “已删除 v2 的元素 id 寻址”，需读命名账本 tombstone/journal，属新读面
  耦合，需另立 ADR。
- 契约/validator freeze 的这次 `--update` 需要 Owner/CCB 随 1.90.0 列车
  签收；本切片不宣称发布或 CCB 通过。

---

*工作树实现；2026-12-10；未 commit/push/publish/release。*
