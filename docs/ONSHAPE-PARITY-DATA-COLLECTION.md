# Onshape 对拍数据仓的采集与派生流程

> **内部工作区文档**：包含私有仓实现细节与内部证据指针，不得原文搬运到公开仓
> `tiangong-kaiwu/`（P0-07）。公开摘要见 `tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md`。
> 路径均相对工作区根目录；以 2026-11-26 代码为准。

- 状态：内部实现说明（2026-11-26）
- 数据仓：`onshape-parity-data`
- 前置文档：[Onshape 功能迁移到 LubanCAD 的实现流程](./ONSHAPE-FEATURE-MIGRATION.md)
- 关联：`onshape-parity-data/docs/{COLLECTION-DESIGN,COLLECTION-STATUS,EDITABLE-COPIES,LIVE-UI-SPECS,BREPCORE-PARITY-SCHEMA}.md`

## 0. 定位

数据仓不是运行时依赖，而是三类东西的集合：

1. **对拍 oracle**：Onshape 的逐 body 体积、质心、拓扑、特征参数
2. **回归语料**：live-spec / corpus-v2 / tri-state registry
3. **证据**：UI 截图、DOM、ARIA、请求日志、可编辑副本、DXF

获取方式是**只读采集 + 真实浏览器取证 + 离线归一化**；不修改 Onshape 源文档、不保存凭证、不解码私有协议。

## 1. 总体链路

```
公开文档列表（4 个 owner）
        │ ① discover
        ▼
manifest/discovered.json（526 个文档）
        │ ② collect（REST）
        ▼
documents/<owner>/<doc>/
  document.json / elements.json
  partstudios/<eid>/{features,massproperties,parts}.json
        │ ③ mass-by-part
        ▼
massproperties.per-part.json（逐 body 体积/质心）
        │ ④ browse-collect / capture-ui
        ▼
browser/ + ui/<eid>/{canvas.png,dom.html,aria.json}
        │ ⑤ 可编辑副本 + DXF（按需）
        ▼
manifest/live-copies.json + DXF
        │ ⑥ 派生
        ▼
live-specs/*.json / staging/corpus-v2-* / manifest/tri-state-registry.json
```

## 2. 发现：从公开文档列表筛出目标 owner

配置：`onshape-parity-data/config/owners.json`

```json
{
  "owners": [
    "Onshape",
    "Onshape Training Repo",
    "Explore Onshape Models",
    "Onshape Training"
  ]
}
```

`tools/discover.mjs` 通过已登录浏览器调用公开列表接口，分页扫描：

```
/api/v14/globaltreenodes/magic/3?getPathToRoot=true
  &limit=50&sortColumn=copies&sortOrder=desc&offset=...
```

按 `doc.owner.name` 过滤、按 `doc.id` 去重，输出 `manifest/discovered.json`。

历史统计（2026-11-04，`docs/COLLECTION-STATUS.md`）：

- 扫描 10,050 个公开文档
- 命中 526 个文档
- 其中含 Part Studio 的 476 个；仅 Assembly/Drawing 的 50 个

## 3. 鉴权与只读边界

`tools/lib/cdp.mjs` 的 `connectOnshape()`：

- 连接 `127.0.0.1:9222` 的专用 Chrome
- 找到 `cad.onshape.com` 页签或新开标签
- 在页面上下文执行 `fetch`，复用浏览器登录态
- **不保存** Cookie、token、浏览器 profile

前提：用专用 profile 启动 Chrome 并登录 Onshape。采集器的所有请求都是只读 GET；不修改源文档。

## 4. 结构化 API 采集

入口：`onshape-parity-data/tools/collect.mjs`

### 4.1 文档级

```
GET /api/v14/documents/{docId}                      → document.json
GET /api/v14/documents/d/{did}/w/{wid}/elements     → elements.json
```

workspace 取自 `defaultWorkspace.id`（或 `workspaces[0].id`）。

### 4.2 element 级

按 `elementType` 分支：

| element 类型 | 采集 |
|---|---|
| `PARTSTUDIO` | `features.json`、`massproperties.json`、`parts.json` |
| `ASSEMBLY` | `assemblies/<eid>/assembly.json` |
| `PART` | `parts/<eid>/parts.json` |

`collectElementEndpoint`（`tools/collect.mjs:440`）按版本降级尝试：

| 数据 | 候选端点 |
|---|---|
| features | `/api/v14/partstudios/d/{did}/w/{wid}/e/{eid}/features` → v10 |
| massproperties | `/api/v14/.../massproperties` → v10 |
| parts | `/api/v6/parts/...` → `/api/v10/parts/...` → `/api/v14/parts/...` → `/api/v14/partstudios/.../parts` |
| assembly | `/api/v14/assemblies/...` → v10 |

### 4.3 落盘

```
documents/<owner>/<docId>/
├── document.json
├── elements.json
├── elements-index.json          # 本文档 element 清单与采集标记
├── endpoints.json               # 每个 endpoint 的版本/状态审计
├── _complete.json               # 断点续跑标记
└── partstudios/<elementId>/
    ├── features.json
    ├── massproperties.json
    ├── parts.json
    └── *.meta.json              # URL/状态/content-type/bytes
```

原始响应按 Onshape API 原样保存，不重写、不裁剪字段；派生索引只写 manifest。

## 5. 逐 body 质量属性

聚合 `massproperties` 只有 `-all-`，多 body 文档不能作为逐 body 对拍基准。
`tools/mass-by-part.mjs`：

1. 读已采集的 `parts.json` 拿 `partId`
2. 按 40 个 `partId` 分块请求：

```
/api/v14/partstudios/d/{did}/w/{wid}/e/{eid}/massproperties
  ?partId=<partId>&massAsGroup=false
```

3. 合并写 `massproperties.per-part.json` 和完成标记

这是后续"逐 body volume / centroid / bbox"对拍的 oracle。

## 6. 浏览器与 UI 证据

### 6.1 capture-ui.mjs

对每个已采集 Part Studio：

- 打开 `https://cad.onshape.com/documents/{doc}/w/{ws}/e/{element}`
- 截 `canvas.png`
- 保存 `dom.html`、`aria.json`、`meta.json`

用于 UI 结构对齐与特征对话框证据。

### 6.2 browse-collect.mjs

当 API 配额耗尽，或需要页面实际产生的请求时：

- CDP 打开文档/Part Studio
- 通过 `Network` 域捕获页面自己发出的 `/api/` JSON 响应
- 保存截图、DOM、ARIA、压缩后的 DOM、请求元数据
- 逐文档记录 429，不伪造数据

**边界**：Onshape 前端加载特征/几何还走内部二进制 WebSocket
（`wss://cad-*.onshape.com/btwssm/...`）。采集器不解码、不猜测该协议；
结构化数据只来自公开 REST 端点。

### 6.3 覆盖率

`docs/COLLECTION-STATUS.md` 记录（2026-11-04）：

- UI 证据覆盖 526/526 文档
- 含 Part Studio 的文档 476 个
- 代表 Part Studio 491 个
- 覆盖率清单：`manifest/ui-coverage.json`

## 7. 可编辑副本与 DXF

Free 订阅不允许私有文档，因此精确草图/对话框证据走公开副本：

1. 对公开源文档点"创建副本以编辑"
2. 创建为**自己的公开副本**（`POST .../copy` 的 `isPublic:false` 会 409）
3. 在副本中右键草图 → "导出为 DXF/DWG…" → DXF
4. DXF 作为精确草图 oracle；注意单位可能是英寸，转 mm 后再用

细节见 `onshape-parity-data/docs/EDITABLE-COPIES.md`；
机器可读映射在 `manifest/live-copies.json`。

**操作坑**：复制对话框里必须**双击**"由我所有"目标行；单点会让 OK 显示"待定"且不创建。

## 8. 派生产物

### 8.1 live-spec（38 个）

`live-specs/*.json`：声明式建模步骤，来自已采集 features/sketches + DXF/UI 证据。

```json
{
  "schemaVersion": 1,
  "id": "tutorial1-bushing",
  "steps": [
    { "kind": "sketch", "plane": {...}, "entities": [...] },
    { "kind": "extrude", "depthMm": 41.5036, "symmetric": true }
  ],
  "expected": { "volumeMm3": 3259.6851214382345, "tolerance": 0.005 }
}
```

在真实 LubanCAD 栈上用 `runLiveSpec` 回放，逐例对比体积；approx/strict 状态见
`docs/LIVE-UI-SPECS.md`。

### 8.2 corpus-v2（24 例）

`staging/corpus-v2-20261124/`，schema `brepcore-parity-v2`：

- 输入：features、已求解 sketches、最终 `bodydetails`、massproperties
- 逐特征 rollback 体积：

```
/api/v14/partstudios/d/{doc}/w/{ws}/e/{el}/bodydetails
  ?includeTopology=true&rollbackBarIndex=N
```

由 `tools/brepcore/fetch-feature-rollbacks.mjs` 采集；请求清单是可复现的
`feature-rollback-requests.json`。

- 归一化：`tools/brepcore/normalize-corpus-v2.mjs`
  - 离线，不访问网络
  - 确定性排序
  - 单位：草图/bodydetails m → mm；mass volume m³ → mm³
  - 不输出未验证的质心/惯性字段

### 8.3 tri-state registry（1,685 行）

`manifest/tri-state-registry.json` 是全部 API Part Studio 的唯一测试工作清单：

- 构建：`tools/build-tristate-registry.mjs`
- 校验：`tools/verify-tristate-registry.mjs`
- 行数 = API Part Studio 总数；禁止静默跳过
- 本地无目录的 API 行也要显式登记 `blocked-evidence:no-ps-dir`

## 9. 限流与断点续跑

配置：`config/collect.json`

```json
{
  "cdpPort": 9222,
  "requestDelayMs": 800,
  "requestTimeoutMs": 30000,
  "pageSize": 100,
  "maxPages": 500,
  "apiVersions": [14, 10, 6],
  "documentFilters": [7, 1, 0]
}
```

机制：

- **429**：读 `Retry-After`，立即停止，不继续消耗配额
- **剩余配额**：`x-rate-limit-remaining` 低于 reserve（默认 100）也停止
- **分片**：`--shard 0 --shards 2`
- **断点续跑**：`_complete.json` / `_features-complete.json` / `_massproperties-complete.json` / `_parts-complete.json`
- **审计**：每请求写 `staging/collect/*.requests.jsonl`；每 element 写 `endpoints.json`

实际遇到过 `retry-after: 84577` 秒的窗口，采集器会明确停下，次日续跑。

## 10. 可靠性与清单

- `tools/verify.mjs` 是完成门槛：核对文档/Part Studio/Part 数量、缺失项、SHA-256
- `manifest/` 下保留：`discovered.json`、`live-copies.json`、`ui-coverage.json`、
  `collection-coverage.json`、`tri-state-registry.json`、corpus 索引
- 每次完整采集打 tag；原始响应和清单同仓，不依赖外部缓存
- 任何 Part Studio 缺 features/massproperties/parts 都进入缺口清单，不静默过滤

## 11. 保护与合规

- **数据仓受保护**：禁止 `git clean`、清理脚本、误删；删除需人工确认
- **只读**：不创建/修改/删除 Onshape 源文档；写操作只落在自建公开副本
- **不保存凭证**：Cookie/token/profile 不落盘
- **不解码私有协议**：二进制 WebSocket 不碰，不伪造结构化数据
- **公私边界**：原始语料/截图/DXF 留私有仓；公共仓只放 runner、schema、脱敏规则
- **不伪造**：缺 oracle 标 `blocked-evidence`，近似标 `approx`，不进入 strict

## 12. 与其他文档的关系

| 文档 | 关系 |
|---|---|
| [AI-AUTOMATED-MODELING-PLAN.md](./AI-AUTOMATED-MODELING-PLAN.md) | 本文的 live-spec/corpus 作为 AI eval 与判卷语料 |
| [ONSHAPE-PARITY-FEASIBILITY-REPORT.md](./ONSHAPE-PARITY-FEASIBILITY-REPORT.md) | 包含本文数据覆盖度在内的整体可行性评估 |
| [ONSHAPE-IR-DESIGN-RATIONALE.md](./ONSHAPE-IR-DESIGN-RATIONALE.md) | live-spec/scenario 作为 IR 的定位，以及为什么不直接翻译成 `FeatureOp` |
| [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) | 本文的数据如何被转换成 `FeatureOp` 并在产品中重实现 |
| `tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md` | 公开仓的操作规则与 live 复刻经验 |
| `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` | strict/approx/blocked 与四维判定 |
| `docs/ai-memory/topics/onshape-parity-pipeline.md` | 工作区记忆中的对拍链路索引 |

## 13. 代码索引

| 职责 | 文件 | 关键函数/接口 |
|---|---|---|
| 发现 | `onshape-parity-data/tools/discover.mjs` | `globaltreenodes/magic/3` 分页 |
| 鉴权/CDP | `onshape-parity-data/tools/lib/cdp.mjs` | `connectOnshape()`、`fetchJson()` |
| 结构化采集 | `onshape-parity-data/tools/collect.mjs` | `collectElementEndpoint()` |
| 逐 body 质量 | `onshape-parity-data/tools/mass-by-part.mjs` | `partId` 分批 |
| UI 证据 | `onshape-parity-data/tools/capture-ui.mjs` | 截图/DOM/ARIA |
| 浏览器采集 | `onshape-parity-data/tools/browse-collect.mjs` | Network 捕获 |
| rollback 体积 | `onshape-parity-data/tools/brepcore/fetch-feature-rollbacks.mjs` | `bodydetails?rollbackBarIndex` |
| corpus 归一化 | `onshape-parity-data/tools/brepcore/normalize-corpus-v2.mjs` | `brepcore-parity-v2` |
| 三态清单 | `onshape-parity-data/tools/build-tristate-registry.mjs` | `tri-state-registry.json` |
| 完成门槛 | `onshape-parity-data/tools/verify.mjs` | 数量/缺失/SHA-256 |

## 14. 变更记录

- 2026-11-26：基于 `config/`、`tools/{discover,collect,mass-by-part,capture-ui,browse-collect}`、`tools/brepcore/*` 与 `docs/{COLLECTION-DESIGN,COLLECTION-STATUS,EDITABLE-COPIES}` 的当前实现整理；与
  [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) 建立双向链接。
