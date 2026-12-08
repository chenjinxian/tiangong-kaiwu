# e2e iModel 夹具

这些 `.bim` 是真栈夹具资产，**已提交、勿在测试中重新生成**。测试经
`seed.ts#resetFixtureImodel` 走 hub `fromBaseline` 上传 + webhook-agent 转 CloudSqlite，
再以真实编辑器打开。

> 上传的 Azurite origin 由 `E2E_AZURITE_ENDPOINT` 显式解析（默认本地栈
> `http://127.0.0.1:10500`）。任一 e2e base URL（Hub/MS/WA/Playwright）指向
> 非默认本地端点时必须显式设置该变量，否则 `resetFixtureImodel` 会在任何上传前
> fail closed（见 `../azuriteEndpoint.ts`），避免把 baseline 写进 live Azurite。

| 文件 | 内容 | 使用用例 |
|---|---|---|
| `a-geometry.bim` | 无 B 标记的 BIS 文档：2 个 `PhysicalModel`，各含一个 `Generic:PhysicalObject` Box primitive，带默认 `SpatialViewDefinition` | `a-geometry.spec.ts`（A 只读编辑器加载全部模型/几何） |
| `b-half-graph.bim` | 导入 LubanCAD schema，仅含 `LubanFeaturePartition:half-graph-fixture` 的 DefinitionPartition + DefinitionModel（无 physical 分区），带默认物理视图 | `half-graph.spec.ts`（recovery → damaged → HITL 删除 → 默认 Part Studio） |
| `doc-version-legacy.bim` | 导入 LubanCAD schema 1.0.1，无 `LubanDocumentVersion` 记录；含完整 scoped Part Studio；SHA-256 `5f5f4de0270e768d556d85715dea5ec74c56ca13fa7ccfb26326a8f0c3c30836` | `doc-version-denied.spec.ts`（legacy 写拒绝；默认 skip 除非设置 `E2E_DOC_VERSION_SCOPE_ID`） |
| `doc-version-current.bim` | 导入 LubanCAD schema 1.0.2，含当前版本记录；含完整 scoped Part Studio；SHA-256 `7d235d2ef65596570ec366946820f88900bf7fc4a0ee9bc1b852fe98a74347de` | 同一 spec 的 current 控制组/夹具校验 |

> `.bim-shm`/`.bim-wal` 是打开夹具时生成的 SQLite 临时 sidecar，已在 `.gitignore`
> 忽略；不要提交或手工删除主 `.bim`。

## 重新生成

生成器在私有 backend 仓（公开仓不记录私有路径）。在私有 backend 的 modeling-server
目录执行其夹具生成器即可输出到本目录；需本地原生库与已构建的 itwinjs-core 依赖。
基线的构造方式与 webhook-agent 空 baseline 一致（`SnapshotDb.createEmpty` → native
设 iTwinId/重置 briefcase id/NoLocking → `BriefcaseDb` 补默认视图），因此能通过
`POST /imodels {creationMode:'fromBaseline'}`。生成后须核对上表 SHA-256 并跑
`doc-version-denied.spec.ts`（隔离真栈 + scope）或至少运行夹具哈希校验。

## 约束

- 测试只读上传，不打开/修改工作树里的夹具文件。
- 夹具不参与生产构建（仅 `e2e/` 下由 Playwright 读取）。
- 修改夹具内容需要重新生成并跑 `a-geometry.spec.ts` / `half-graph.spec.ts` 全绿；
  不要手工编辑 `.bim`。
