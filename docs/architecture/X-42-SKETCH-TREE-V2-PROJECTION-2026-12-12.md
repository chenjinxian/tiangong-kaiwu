# X-42 — 私有 backend `getFeatureTree` v2 sketch 行投影

> **状态：Open（跨仓接口请求）；本文件不修改私有仓代码，不构成实现/发布/冻结。**
> 公开仓仅登记问题、精确改动点、验收与回滚；实现由私有 `luban-backend` 后端 owner
> 按配对流程执行。依据：`S4F-TRUE-STACK-E2-RPC-2026-12-12.md`（E2 RPC PASS、E3 UI
> 因“v1 文档只读”失败）。

## 1. 问题

真实 v2 夹具的 Sketch 元素在 ECSql 中 `paramsVersion:2`，`getSketchDesign`/`listSketches`
均识别为 v2；但 `getFeatureTree` 返回的 sketch 行**缺少顶层 `paramsVersion`**。公开 web
的 `readFeatureTreeEntryIdentity` 因此把该行判为 legacy，`isLegacySketchDocument` 将
整篇文档置为只读，Ribbon 禁用“草图”等写入口（页面 banner：`v1 文档（只读）`）。

这不是 shared 契约缺失、不是 web 解析缺陷、也不是夹具问题：
- shared `FeatureTreeEntry.paramsVersion?: 1|2` 已存在（1.92.0）；
- web `readFeatureTreeEntryIdentity`/`isLegacySketchDocument` 已按该字段判定；
- 夹具由私有 `c13-conic-fixture.mts` 生成，ECSql 已证 `paramsVersion:2`。

## 2. 根因（私有仓）

`D:\Github\luban-backend\modeling-server\src\feature\RpcV2Fields.ts:978-996`
`projectFeatureTreeEntryV2` 对 sketch 行直接 `return entry`，未复制持久化的
`SketchRow.paramsVersion`。`FeatureService.buildTreeEntries` 的 sketch 分支
（`FeatureService.ts:4643-4652`）同样只输出 id/featureType/orderKey/suppressed/status/
params/name。`LubanCadSchema.ts:238-256` 的 SketchRow 携带 paramsVersion，
`listSketchRows/querySketch` 可取。

## 3. 建议改动（私有仓，最小）

在 `projectFeatureTreeEntryV2` 的 sketch 分支内：

1. 读取该 sketch 行的持久化 `paramsVersion`（`querySketch` 或批量 `listSketchRows` 映射，
   避免 N+1）。
2. 仅当 `paramsVersion === 2` 时返回 `{ ...entry, paramsVersion: 2 }`；
   缺失/1/非法 → 原样返回（legacy/read-only fail-closed）。
3. **不要**为 sketch 行输出 `featureInstanceId`/`refVersion`（sketch 不是 Feature target）。
4. **不要**为 sketch 行输出 `paramsDigest`（树里的 params 是 legacy sketch 快照，不是
   ParamsEnvelope；digest 不代表该载荷）。
5. 仅在既有 `RPC_V2_FIELDS_MODE=enforce` + 声明 1.88+ 客户端的投影门内生效；
   off/shadow 与旧客户端输出保持逐字节不变。
6. 不修改 shared 版本（字段已存在），无 schema 迁移。

建议伪代码：

```ts
if (entry.featureType === "sketch") {
  const row = querySketch(db, entry.id); // or batch map
  return row?.paramsVersion === 2 ? { ...entry, paramsVersion: 2 } : entry;
}
```

## 4. 验收

- 私有单测：v2 sketch 行投影出顶层 `paramsVersion:2`；legacy 行不带标记；feature 行行为
  不变；off/shadow 输出不变（`RpcV2Projection.test.ts` 或等价）。
- 真栈：重启 source-mode MS 后，`getFeatureTree` 对夹具 sketch 行返回 `paramsVersion:2`。
- UI：`scripts/e2e-sketch-v2-create-extrude.ps1` 的“草图”按钮可用、只读 banner 消失，
  按 spec 继续执行；另需排查 mirror UI 的编辑器连接失败（独立问题）。
- 独立 QA/证据：由 Q1/独立 runner 复核；未执行不得写 PASS。

## 5. 回滚与风险

- 回滚=revert 私有投影改动；off/shadow/旧客户端路径不变，无数据迁移。
- 风险：若把该标记无条件写入 `FeatureService.buildTreeEntries`，会绕过 v2 投影门并
  改变 off-mode 输出；必须只在投影门内加。
- 若是批量读取，注意缺失行/异常时保持 legacy fail-closed，不得猜测为 v2。

## 6. 责任与配对

| 项 | 值 |
|---|---|
| 接口项 | `X-42` |
| 主责 | SP3 私有 backend（modeling-server） |
| 评审 | SP1 shared/契约（字段已存在，无需 bump）；SP6 web 消费方确认 |
| 配对 | 私有 backend 单仓改动；无需 shared 版本 bump；无 public web 代码改动 |
| 顺序 | 私有改动 + 单测 → source-mode 真栈 `getFeatureTree` 断言 → UI E3 重跑 → 证据 |
| 禁止 | 公开仓直接改私有源码；以 web 侧猜测/双源身份替代该投影修复 |

## 7. 参考

- `docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md`（E2 PASS、E3 失败事实）。
- 公开契约/解析：`LubanFeatureRpcInterface.ts:1704-1736`、`v2-fields.ts:355-405`、
  `rpc-v2-readsurface.ts:103-124`、`sketch-v2-document-readonly.ts:14-18`。
- 私有实现：`RpcV2Fields.ts:978-996`、`FeatureService.ts:4643-4652`、
  `LubanCadSchema.ts:238-256,2145-2163`。
