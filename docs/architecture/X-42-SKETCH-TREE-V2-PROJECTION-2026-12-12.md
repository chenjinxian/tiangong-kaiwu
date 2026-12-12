# X-42 — 私有 backend `getFeatureTree` v2 sketch 行投影

> **状态：Open — 私有仓已本地实现并验证（Owner 2026-12-12 明确授权直接修改）；未推送、**
> **未配对发布、未冻结。公开仓不包含私有源码；本文件只登记接口项与验证结果。**
> 依据：`S4F-TRUE-STACK-E2-RPC-2026-12-12.md`（E2 RPC PASS；native 39-op 已本地对齐，
> E3 source-mode 与 candidate artifact-layout 通过（非 release/QA）；仍无公开仓源码变更）。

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

私有 backend `src/feature/RpcV2Fields.ts:978-996`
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

## 7. 实现与验证（2026-12-12，私有仓本地）

- Owner 明确授权直接修改私有仓后，在 `RpcV2Fields.projectFeatureTreeEntryV2` 的 sketch
  分支读取持久化 `SketchRow.paramsVersion`，仅 `=== 2` 时投影 `{...entry, paramsVersion:2}`；
  legacy/缺失行原样返回。未输出 `featureInstanceId`/`refVersion`/`paramsDigest`。
- 私有单测新增 v2 sketch 行 vs legacy 行的投影用例；`RpcV2Projection.test.ts` 14/14 通过，
  `tsc` 与私有构建通过。私有仓本地提交（**未推送**）。
- 真栈 E3 复跑（同一 1.0.5 fixture、source-mode MS、291xx 代理）：
  - “v1 文档（只读）”消失，`草图` 按钮可用；
  - 产品 UI 成功创建草图、圆、fix、直径；`output ready eligible=true regions=1 rev=4 outputRev=4`；
  - 随后在质量属性读取失败：`blocked-unknown-capability: native PSBRep runtime handshake failed: native PSBRep operationCount 38 != expected 39`。
- 后续 native 39-op 对齐后复跑：create/extrude UI E3 **主运行 2/2 + 独立复跑 2/2 PASS**，
  覆盖草图→圆/fix/直径→output→extrude→undo/redo/冷重开/欠约束 fail-closed；mirror UI 正例（串行/清 session）已通过，
  全量/负例未重跑。X-42 的树投影缺陷已在本地验证关闭；**不是 release/配对发布证据**。
- 未发布/未配对：私有修复仅本地提交，公开 web 无需改动；release 需由 release owner 按配对流程执行。

## 8. 参考

- `docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md`（E2 PASS、E3 source-mode 与 candidate artifact-layout 事实）。
- 公开契约/解析：`LubanFeatureRpcInterface.ts:1704-1736`、`v2-fields.ts:355-405`、
  `rpc-v2-readsurface.ts:103-124`、`sketch-v2-document-readonly.ts:14-18`。
- 私有实现：`RpcV2Fields.ts:978-996`、`FeatureService.ts:4643-4652`、
  `LubanCadSchema.ts:238-256,2145-2163`。
