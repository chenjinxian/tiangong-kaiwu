# v2 草图删除 Web 接线证据：`deleteSketchV2`（2026-12-10）

> 状态：**Draft 设计（`V2-SKETCH-DELETE-LIFECYCLE-DESIGN-2026-12-10.md`）D3 Web
> 接线的 default-off 工作树实现 + jsdom vitest 证据；不是 CCB 批准、不是产品
> 启用、不是真栈 UI/e2e 证据、不是能力 full/1:1、不是 C5 开始、不是
> Gate/Stage/release 证据。** 未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 本切片只改 `luban-cad/apps/web`（及本证据文档）。**未改 shared、未改私有
> backend、未改默认 flags、未改能力账本/冻结矩阵/文档总索引。**
> 工作树同时含其他未提交切片；本文只登记本切片触碰的文件与行为。

---

## 1. 范围与门控

### 1.1 改动文件（本切片）

| 文件（相对路径） | 作用 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-delete.ts` | **新增**：门控、`getSketchDesign` 分类（复用 W-16 classifier）、strict request/result 复验、稳定码本地化、D-5 key |
| `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts` | 新增 `deleteSketchV2` 传输（只读门/写租约/超时/成功后 refresh） |
| `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx` | v2 create receipt；✗/清除平面 → `deleteSketchV2`（失败保持草图/对话框、无 legacy 回退） |
| `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx` | 树草图删除：先分类；v2 → HITL 确认 → `deleteSketchV2`；v1 → 原 legacy；referrers/稳定错误 |
| `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx` | 透传 `deleteSketchV2` 到 `SketchDialog` |
| `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx` | `featureSystem.deleteSketchV2` 透传到 Sidebar/Canvas |
| `luban-cad/apps/web/src/common/i18n/locales/{zh-CN,en}/part-studio.json` | `sketchDialog.deleteV2.errors.*` 与树 HITL 文案（zh/en 键集一致） |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-delete.test.ts` | **新增**：helper 单测（gate/request/result/分类/key/本地化） |
| `luban-cad/apps/web/src/modules/part-studio/test/SketchDialog.test.tsx` | D3：取消/清除平面的 v2 请求、失败面、key 生命周期、gate off 回归 |
| `luban-cad/apps/web/src/modules/part-studio/test/PartStudioSidebar.test.tsx` | D3：树删除 v2/v1 分流、HITL、referrers/disabled、gate off 回归 |
| `luban-cad/apps/web/src/modules/part-studio/test/useFeatureSystem.test.ts` | D3：传输通道（租约/刷新/失败/readonly） |

### 1.2 门控

- **Web 门 = W-03 创建门的同一组合**：`VITE_SKETCH_V2_EDITOR=enforce` 且
  `VITE_SKETCH_V2_MODE≠off`（`resolveSketchV2CreateGate()` 原样复用）；**未新增
  Vite flag**。默认构建（未设置）→ gate off，legacy `deleteSketch` 路径逐字不变。
- **后端门 `SKETCH_V2_DELETE` 默认 off**：Web 透传后端稳定
  `sketch/delete-v2-disabled`，就地/ toast 显示，**不回退 legacy**。
- gate on 但删除传输缺失/无连接/分类失败：稳定错误 + 零写（不按 legacy 猜）。

### 1.3 行为矩阵

| 场景 | gate off | gate on |
|---|---|---|
| SketchDialog ✗ / 清除平面（v2 create 成功） | 不可能出现 v2 receipt；legacy `deleteSketch`（逐字） | `deleteSketchV2`；失败就地稳定错误、保持草图/对话框、零 legacy |
| 树删除 v2 行 | legacy `deleteSketch`（无分类读） | `getSketchDesign` 分类 → HITL → `deleteSketchV2`；一次调用=一次 undo |
| 树删除 v1 行 | legacy `deleteSketch` | 分类 `sketch/not-v2`/`migration-required` → legacy `deleteSketch`（逐字） |
| 分类 blocked / 无连接 / 无传输 | — | 稳定错误、零写、不打开 HITL |

---

## 2. 请求形状

### 2.1 取消新建 / 清除平面（SketchDialog）

创建成功时保存完整 create receipt：

```ts
{ sketchElementId, sketchId, sketchRevision, designHash }
```

✗/× 时构造（每次命令新 key）：

```ts
{
  requestVersion: 1,
  sketchId: <create receipt canonical lbid_>,
  sketchElementId: <create receipt sketchElementId>,
  baseRevision: <create receipt sketchRevision>,
  baseDesignHash: <create receipt designHash>,
  idempotencyKey: <new opaque key>,
}
```

说明：`DeleteSketchV2RequestV1` 的两个 pin 字段名是 `baseRevision`/
`baseDesignHash`；对本路径的取值是 **create receipt 的创建后设计 head**
（`sketchRevision`/`designHash`）。create receipt 的 `baseRevision` 恒为 0
（创建前 head），不能作为删除 pin（会稳定 `sketch/base-stale`）。本路径不发
额外 `getSketchDesign`；若 receipt 之后设计又被推进，删除安全失败为
`sketch/base-stale`（不伪造成功、不回退 legacy）。

### 2.2 树删除（PartStudioSidebar）

分类读（W-16 同一 classifier，`sketchReadScopeArgs` 与树读面同口径）返回：

```ts
{ kind: 'v2', sketchId, sketchRevision, designHash }
```

HITL 确认后构造（每次确认新 key；`sketchElementId` = 树行 id）：

```ts
{
  requestVersion: 1,
  sketchId: <getSketchDesign canonical lbid_>,
  sketchElementId: <tree row id>,
  baseRevision: <getSketchDesign sketchRevision>,
  baseDesignHash: <getSketchDesign designHash>,
  idempotencyKey: <new opaque key>,
}
```

- HITL 确认前零删除（测试钉住）；确认只发一次 `deleteSketchV2`（一次 undo）。
- 分类读发生在用户点「删除」时；确认框打开期间设计若变化，删除安全失败为
  `sketch/base-stale`（用户看到的那份设计 pin）。
- `referenced-by-feature`：toast 展示稳定码 + `referrers`（去重列表），树行保留。
- `sketch/delete-v2-disabled`：toast 展示稳定码，零 legacy 调用。

### 2.3 传输

`useFeatureSystem.deleteSketchV2` 与 `createSketchV2` 同通道：连接/只读前置拒收、
写租约获取（LEASE_OP_ACQUIRE_*）、`withOpTimeout`、成功后 `refresh()`；失败原样
返回 shared 稳定结果（含 `referrers`），不抛裸错。RPC scope 与其他写面一致
（`partStudioId` 省略 vs 显式实参）。

---

## 3. 幂等 key 生命周期（D-5）

- **每个新命令生成新 key**：取消一次、清除平面一次、树删除确认一次 = 一个
  `newSketchV2DeleteIdempotencyKey()`；helper 不缓存 key。
- **失败不缓存冒充成功**：失败后 receipt/树行保留；下一次点击是新命令、新 key
  （测试断言两个失败请求的 key 不同）。
- **undo 后旧 key 不复用**：本切片不持久化未完成/已完成 key；undo 恢复草图后
  再次删除必然生成新 key。jsdom 用「两次命令产生不同 key」钉住；真栈 undo
  行为归 D4（未做）。
- key 为 opaque 非纯数字、限长（shared `parseOpaqueKey` 口径，UUID 满足）。

---

## 4. 测试（实际命令与计数，2026-12-10 工作树）

在 `luban-cad/apps/web` 下，Windows + `corepack pnpm@10`：

| 命令 | 范围 | 结果 |
|---|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-v2-delete.test.ts` | 新增 helper | **1 file / 9 tests PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/SketchDialog.test.tsx` | 对话框（含 D3） | **1 file / 56 tests PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/PartStudioSidebar.test.tsx` | 侧栏（含 D3） | **1 file / 44 tests PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/useFeatureSystem.test.ts` | 传输（含 D3） | **1 file / 58 tests PASS** |
| 上述 4 文件合并重跑（最终工作树） | D3 定向 | **4 files / 167 tests PASS** |
| `corepack pnpm@10 exec vitest run src/common/i18n/test/i18n.test.ts` | 双语键集/CJK 门 | **1 file / 12 tests PASS** |
| `corepack pnpm@10 exec vitest run` | **全量 web** | **244 files / 4442 tests PASS**（jsdom 控制台有既有 `HTMLCanvasElement.getContext` not-implemented 噪音，不影响通过） |
| `corepack pnpm@10 exec tsc --noEmit` | 全量类型 | **PASS（无输出）** |
| `corepack pnpm@10 exec eslint <改动文件>` | 改动 TS/TSX | **PASS（无输出）** |

关键断言覆盖：

1. **off 不变**：SketchDialog gate off → legacy `insertSketch` + legacy
   `deleteSketch`，`createSketchV2`/`deleteSketchV2` 零调用；Sidebar gate off →
   零 `getSketchDesign`、零 `deleteSketchV2`，legacy `deleteSketch` 逐字。
2. **取消新建精确请求**：canonical `sketchId`、`sketchElementId`、create head
   pins、非数字新 key；成功退出且一次删除；清除平面成功后不关框。
3. **树删除 v2 vs v1 分流**：v2 → HITL（确认前零删除）→ 一次
   `deleteSketchV2`；v1 → legacy `deleteSketch`；blocked → 稳定错误零写；
   HITL 双击确认受重入守卫，只发一次删除（一次 undo）。
4. **失败稳定码**：`sketch/delete-v2-disabled`、`sketch/base-stale`、
   `sketch/referenced-by-feature`（含 referrers）、传输异常
   （`web-sketch-v2-delete/transport-failed`）、非法结果
   （`web-sketch-v2-delete/invalid-result`）、设计读失败；全部零 legacy 调用、
   草图/树行保留（无假成功）。
5. **key**：每个新命令新 key；失败重试 key 不同；undo 语义（无缓存）钉住。
6. **传输**：成功后 refresh；失败不 refresh；readonly 零租约零派发。
7. **i18n**：zh/en 键集一致；en 无 CJK。

---

## 5. 不宣称

- 不是 AIRR/ADR/CCB 批准，不是产品启用/发布；后端 `SKETCH_V2_DELETE=off` 默认。
- **没有真栈 UI/e2e 证据**：本文全部为 jsdom vitest；没有真实 briefcase、
  没有冷开/undo/redo/引用真实几何、没有隔离栈 UI 冒烟。
- 不宣称 1.90.0 已发布/已签收/已配对；shared/私有 backend 本切片未改。
- 不宣称 Onshape 对被引用草图删除/取消 pending 草图的行为已采集或 1:1。
- 不改变 G0 NO-GO、G1 formal 0/15、G2/G3/Stage 1、能力账本、冻结矩阵、W0。
- 未编辑 `docs/README.md` 或其他总表。

---

## 6. 仍开放 / 风险

1. **真栈 UI/e2e（D4）未做**：取消/树删除/引用拒收/undo/冷开/一次 undo 的
   真实栈行为未验证；jsdom 不能替代。
2. **取消路径 pin 来源**：按本切片要求使用 create receipt 的创建后 head
   （`sketchRevision`/`designHash`），未在取消时重读 `getSketchDesign`。若 v2
   设计在创建后、取消前被编辑，删除会稳定 `sketch/base-stale`，pending 草图
   保留并显示错误（无 legacy 回退）。设计建议的“以当前设计读为准”优化未做。
3. **创建/删除传输配对**：设计建议 `useV2Create` 还要求删除传输在场；本切片
   为保持 W-03 既有创建测试语义未改创建门。gate on 且宿主漏传
   `deleteSketchV2` 时，取消会显示 `web-sketch-v2-delete/connection-unavailable`
   并保留草图/对话框（不静默留孤儿），但用户无法完成取消；产品启用前应把
   两条传输成对下发。
4. **传输异常码**：`useFeatureSystem.deleteSketchV2` 与 create 同款，把 RPC
   异常收敛为 `sketch/internal`（稳定、显式）；对话框对注入传输抛异常的本地
   `web-sketch-v2-delete/transport-failed` 映射已测，但旧 backend 缺方法/网络
   错误在真实钩子路径下会显示 `sketch/internal`。R2 应用层版本门仍未实现。
5. **树 HITL 交互**：v2 删除新增确认框（本切片要求）；Onshape 真实行为未采集。
   分类使用点击时的设计 head；确认期间设计变化 → `base-stale`，不自动重读。
6. **D-5 durable receipt**：仍为后端 journal-only；undo 后旧 key 在服务端是
   新命令（设计 D-5）。Web 不缓存 key，但这不等于跨会话 durable 幂等。
7. **身份/引用零残留**：归私有 D2/D2b 证据；Web 只透传结果，不做 BIS oracle。
8. **Agent/DSL**：未新增 v2 删除 Agent/DSL 入口；legacy `deleteSketch` 仍存在，
   C5 未开始。

---

*D3 default-off Web 接线证据；2026-12-10；jsdom only；未 commit/push/publish；
未启用能力；Gate 不变。*
