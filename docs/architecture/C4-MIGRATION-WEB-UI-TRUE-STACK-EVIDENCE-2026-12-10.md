# C4 v1→v2 草图迁移 Web HITL UI 真栈证据（2026-12-10）

> 状态：**Test-only / isolated true-stack e2e evidence；不是真实用户数据迁移、
> 不是能力启用、不是 CCB 签收、不是 release、不是 Gate/Stage 证据。**
> 本切片只新增测试/配置/runner 与一份私有 default-off RPC 修复；未 commit/push，
> 未触碰真实用户数据，未改动任何产品默认值。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 依据：
> - `C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`（RPC/门序/零写/幂等语义）
> - `C4-MIGRATION-WEB-UI-EVIDENCE-2026-12-09.md`（default-off 对话框状态机）
> - `C4-MIGRATION-IMPLEMENTATION-EVIDENCE-2026-12-09.md`
> - `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
> - Owner 2026-12-09 C4 决策（`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）

---

## 1. 范围与结论

本切片把既有 **default-off Web HITL 迁移对话框**放到隔离真栈上跑通产品 UI 点击
链，并覆盖四个 cell：

1. 报告/取消零写（分类 + reportHash）；
2. 可映射迁移（report → 显式确认 → apply）、v2 设计/行标记/legacy 字节、渲染、
   undo/redo、冷重开；
3. 只读 verify、迁移后 fail-closed（mappable=0）、显式 recreate-only 零写确认；
4. 错误/过期 reportHash 与非法请求稳定失败零写。

**结论**：隔离合成 1.0.5 文档上，产品 UI 链 **2 次干净运行、每次 4/4 PASS
（含 auth.setup）**；零写、HITL 载荷、迁移结果、verify、幂等、recreate-only
零写、undo/redo 与冷重开均有真栈断言。过程中发现并修复 1 个真实 RPC 集成缺陷
（可选 `partStudioId` 在 JSON 线路上到达为 `null`，被误判为未知 scope），修复
仅限私有 default-off handler + 回归测试；公共契约/默认值/能力表未变。

**不宣称**：C4 完成、v1 已退役、真实数据已迁移/已备份、v2 对等、Region 已启用、
1.90.0 scope 已签收、发布或 Gate/Stage 变化。

---

## 2. 环境、端口与开关（isolated only）

### 2.1 隔离拓扑

| 组件 | 端口 | 说明 |
|---|---|---|
| Hub (imodelhub-services) | **29990** | 宿主进程，`dist/main.js` |
| modeling-server | **29991** | 宿主进程，**当前私有工作树源码 via tsx** |
| webhook-agent | **29992** | 宿主进程，`dist/main.js` |
| Azurite blob/queue/table | **29981/29982/29983** | 独立 compose volume |
| Postgres / Redis / Maildev | **29966 / 29967 / 29968（SMTP）/ 29971（UI）** | 独立 compose volume |
| Web Vite（测试构建） | **15330** | `--strictPort`，`reuseExistingServer:false` |

- compose 项目：`c4-migration-web-ui-canary`（仓外测试资产；
  `luban-backend/docs/canary/c4-migration-web-ui-20261210/harness/`）。
- 测试根：`%TEMP%\c4-migration-web-ui-20261210`（fixtures/state/evidence）。
- 全部端口与 live（5300/5301/5400–5403/10500–10502/1080）及 291xx/292xx/
  295xx/297xx/其他 299xx canary 不重叠。宿主进程使用隔离
  `USERPROFILE/APPDATA/LOCALAPPDATA`，briefcase/native 缓存不与 live 共享。

### 2.2 隔离 MS 测试 flags

仅隔离栈启用；产品默认值不变：

```
SKETCH_V2_MIGRATION_RPC=on          # 本切片唯一放宽的迁移门
RPC_SKETCH_V2_MODE=enforce          # 迁移后 getSketchDesign v2 读
RPC_V2_FIELDS_MODE=enforce
SKETCH_V2_SOLVER_MODE=worker
SKETCH_V2_OUTPUT_MODE=enforce
SKETCH_OUTPUT_RECORD_V105_ENABLED=true
NAMING_V2_ENABLED=true
SESSION_ISOLATION_MODE=enforce
SESSION_BRIEFCASE_LAYOUT=per-session
EDITOR_OWNERSHIP_MODE=enforce
DIRECT_EDIT_GUARD_MODE=enforce
LUBAN_SOLVER_MODE=in-process
MS_INSTANCE_COUNT=1
```

**未启用**（保持产品默认 off/unset）：`SKETCH_V2_CREATE`、
`SKETCH_V2_FEATURE_CONSUME`、`SKETCH_V2_OUTPUT_RPC`、
`SKETCH_V2_SHARED_VERTEX_REGIONS`、`SKETCH_V2_OUTPUT_UNDO_GROUP`。

### 2.3 Web 测试构建 flags

- `VITE_SKETCH_V2_MIGRATION_UI=enforce`（**被测构建门**；产品默认 off）；
- `VITE_SKETCH_V2_MODE=enforce`、`VITE_SKETCH_V2_EDITOR=enforce`（迁移后 v2
  读/树/显示；产品默认 off）；
- `VITE_B_MODEL_ENABLED=true`、`VITE_E2E_HOOKS=true`；
- `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000`（仅测试构建：让 undo/redo cell
  在 push 边界前运行；helper 在冷重开前显式 flush）。

### 2.4 合成 fixture（无真实用户数据）

私有 `modeling-server/scripts/c4-migration-fixture.mts` 生成，LubanCAD **1.0.5**：

| 项 | 值 |
|---|---|
| briefcase sha256 | `e7695601fc76b2ea9fb6deba8724a945699f5b93e800218b3cf8765293a45541` |
| standalone sha256 | `ade65d553b89c88d3e52a2e3ad19dce5f226906a61d772d4334af1f13ead8e24` |
| scope | `c4-migration-e2e-scope-20261209` |
| mappable | element `0x16`（point/line/circle/arc + coincident/horizontal/radius/diameter） |
| needs-review | element `0x17`（line/line + distance） |
| recreate-only | element `0x18`（3 lines + mirror） |
| already-v2 | element `0x19`（由真实 M3/C4 迁移服务预迁移，designHash `sha256:2856e5e5…77673`） |

每个用例经隔离 Hub `fromBaseline` + WA `/baseline/process` 重新播种到一次性
B-model 项目（带精确 B 标记）；运行结束不保留真实/用户数据。

---

## 3. 测试载体（public）

| 文件 | 作用 |
|---|---|
| `luban-cad/apps/web/e2e/sketch-v1-to-v2-migration.spec.ts`（新） | 4 个 cell 的真栈产品 UI e2e |
| `luban-cad/apps/web/playwright.sketch-v1-to-v2-migration.config.ts`（新） | 独立 Vite :15330 测试构建 + 明确 flags |
| `luban-cad/apps/web/tsconfig.e2e.json`（改） | include 新 config（e2e tsc 门） |
| `scripts/e2e-sketch-v1-to-v2-migration.ps1`（新） | 隔离栈 runner（拒绝 live 端口；端口占用失败；会话文件恢复；证据脱敏；Docker 非干扰快照） |

私有测试资产（仓外）：`luban-backend/docs/canary/c4-migration-web-ui-20261210/harness/{docker-compose.yml,stack.mjs}`（test-only 隔离栈管理器）。

---

## 4. 两次干净运行结果

命令（隔离栈已起）：
`powershell -NoProfile -File scripts/e2e-sketch-v1-to-v2-migration.ps1 -OutDir <C4_ROOT>\evidence\<run>`
（`E2E_*` 指向 299xx 端口；`E2E_SKIP_SEED_RESET=1`；fixture 由 spec 自播种）。

### 4.1 Run 1（2026-12-10 20:18；4 passed / 0 failed / 0 skipped）

| cell | 结果 | 关键值 |
|---|---|---|
| auth.setup | PASS | API token 注入（隔离 admin） |
| 1 report/cancel | PASS（14.1s） | reportHash `sha256:e8a5fb80…e2032d`；分类 `0x16=mappable, 0x17=needs-review, 0x18=recreate-only, 0x19=already-v2`；counts 4/1/1/1/1 |
| 2+3 apply/verify/undo/cold | PASS（25.3s） | apply reportHash `sha256:9865ac8a…294966`；migrationId `mig_5e0d1ba0a759ca65253b050a854e3ed6`；refresh `sha256:997c00c1…bc71a0`；design `lbid_68d4816b2101efb152ea809e3f2c7a06`、rev 1、hash `sha256:bb710c1b…308906`、seq 3 |
| 4 stale/invalid | PASS（13.2s） | wrong hash → `sketch/base-stale`；malformed → `sketch/invalid-request` |

### 4.2 Run 2（2026-12-10 20:21；4 passed / 0 failed / 0 skipped）

| cell | 结果 | 关键值 |
|---|---|---|
| auth.setup | PASS | — |
| 1 report/cancel | PASS（14.1s） | reportHash `sha256:06fa3d01…b05933`；分类同上 |
| 2+3 apply/verify/undo/cold | PASS（25.1s） | apply reportHash `sha256:86f65770…f8b003d`；migrationId `mig_b36dd77b22e90df69c2df21aaf7fa0bf`；refresh `sha256:59d6edc8…7aec814`；design `lbid_0d77032de224083aa763d3167b90141e`、rev 1、hash `sha256:753c11fc…f79a63a`、seq 4 |
| 4 stale/invalid | PASS（13.4s） | 同上 |

（reportHash/designHash/migrationId 每次运行因内容含临时生成时间/身份而不同；
分类、状态迁移与零写断言一致。）

---

## 5. 逐 cell 证据

### 5.1 Cell 1 — 报告/取消零写

- 入口：生产文档汉堡菜单（`文档菜单` → `迁移草图到 v2…`）；无非法 env 诊断元素。
- 打开即只读 dry-run：`getSketchV2MigrationReport`（文档级，`partStudioId`
  省略/`null`）；报告计数 total/mappable/needs-review/recreate-only/already-v2 =
  4/1/1/1/1；逐草图稳定 element id + classification；mappable `可提交: 是`，
  recreate-only `可提交: 否`；报告 `reportHash` 为 canonical `sha256:<64hex>`；
  备份警示可见。
- 取消/关闭后**零写**：Sketch 行（含 `params` 字节）、`LubanCAD.SketchDesign`
  aspects、OpLog `commandJournal`/`sketchDesignEdit`、`LubanCAD.NamedRecord`、
  `LubanCAD.SketchOutputRecord` 全量前后逐字相等；`getFeatureTree` 结果亦逐字
  相等。

### 5.2 Cell 2 — 可映射迁移（产品 HITL 链）

- 显式勾选确认后 apply 载荷由对话框状态机固定为
  `{reportHash, confirm:true, scope:"mappable"}`；apply 成功后 UI 标记报告
  过期（`reportStale`），同一 reportHash 不可再次提交。
- apply 结果逐项：`0x16` = 已迁移；`0x17/0x18/0x19` = 跳过（非 mappable）；
  `verified=true`；显示 migrationId 与由报告 `reportHash` 派生的确定性值一致
  （`mig_ + sha256("sketch-v2-c4-rpc:"+reportHash)[0:32]`）。
- v2 设计（`getSketchDesign` 严格解析 + 共享 parser）：
  - entities = 4（point/line/circle/arc）；
  - constraints = 4：`coincident` + `horizontal` + 2 × `dimension`
    （subfamily `radius` nominal 2 mm、`diameter` nominal 6 mm）；
  - `unitSystem = {length:"mm", angle:"rad"}`；
  - plane `ref.kind="plane"`，resolved frame origin `(0,0,0)`、normal `(0,0,1)`；
  - 所有实体 `nominalSource:"legacySolvedSnapshot"`；
  - `migration.migrationId` = apply 批次；`sourceParamsHash` =
    `legacy-params-v1:sha256:…`。
- BIS 真相：Sketch 行数保持 4（不重复/不删除）；`0x16`
  `paramsVersion=2`、`sketchRevision=1`、`designHash` 与读面一致；
  **legacy `Sketch.params` 字节逐字不变**；`0x17/0x18` 保持 legacy；
  `0x19` 行逐字不变；目标草图恰 1 个 SketchDesign aspect；新增恰 1 条
  commandJournal 事件（`actor.userId="system"`、`kind="internal"`、
  `userVisible=false`、receipt `kind="sketchV2Migration"`、migrationId 一致）。
- 渲染：生产特征树出现 `tree-row-0x16`；双击进入草图模式后
  `sketch-v2-display` 与 `sketch-v2-entity-picker` 挂载（v2 design-nominal
  显示面 + 拾取覆盖层）。
- undo/redo（按实际实现记录，见 §7）：两次运行 undo 均可用；
  undo 后 `getSketchDesign` → `unavailable`/`sketch/not-v2`，行回到 legacy 且
  params 字节不变；redo 恢复相同 `designHash`/`sketchRevision`/`journalSeq`。
- 冷重开：显式 flush 推送后用新会话重开文档；设计 head（sketchId/revision/
  designHash/journalSeq）不变，实体集不变，恰 1 aspect，legacy params 字节
  不变；重开后对话框报告 mappable=0/already-v2=2，只读 verify 通过。

### 5.3 Cell 3 — verify / refuse / recreate-only

- 迁移后只读 verify：`verified=true`；checks 含
  `c4-confirmed-batch-evidence` 全绿；迁移草图行显示 `paramsVersion=2` 且
  `migrationId 匹配: 是`；`outputs=[]`（迁移本身不生成 output/Region）。
- 同 reportHash 幂等重试（经**对话框同款产品 transport 模块**）：
  `applied=false`、`alreadyMigrated=true`、`verified=true`、migrationId 相同；
  BIS 零写。
- 刷新报告后 mappable=0/already-v2=2；UI 显示“无候选”，apply 按钮禁用
  （同一报告的第二次迁移在产品 UI 上 fail-closed）。
- 显式 `scope:"recreate-only"`：服务端返回零写确认（`applied=false`，
  X-30 项 `recreate-only`），UI 显示 recreate-only 零写提示；BIS 逐字不变。

### 5.4 Cell 4 — 失败/过期 token 零写

经产品 transport 模块（对话框使用的同一模块）在真栈驱动：

| 请求 | 结果 |
|---|---|
| canonical 但错误的 reportHash + `confirm:true` | `sketch/base-stale` |
| 缺 `confirm` | `sketch/invalid-request` |
| 未知 `scope` | `sketch/invalid-request` |
| 未知请求键 | `sketch/invalid-request` |

全部零写：BIS 五表 + feature tree 前后逐字相等；对话框仍持有原有效报告。

---

## 6. 发现并修复的真实缺陷

### 6.1 症状（首轮真栈 UI 复现）

生产对话框打开即 `getReport`，其调用为
`getSketchV2MigrationReport(iModelKey, undefined, sessionId)`（文档级，不缩
范围）。JSON RPC 线路把省略的可选位置参数序列化为 `null`；私有 handler 的
scope 提示检查只接受 `undefined`，于是返回：

```
sketch/invalid-request: sketch/invalid-request: unknown partStudioId scope null
```

**该缺陷阻断整条 Web HITL 链**（报告失败 → 无法确认/apply）。此前 RPC 证据
均显式传 scope id，未覆盖 `undefined` 线路形态。

### 6.2 最小修复（default-off gate 内）

私有 `modeling-server/src/feature/SketchV2MigrationRpc.ts`
`sketchMigrationScopeFailure(db, partStudioId)`：

- `undefined` **或 `null`** → 视为“无 scope 提示”（文档级，与公共契约
  `partStudioId?` 一致）；
- 真实字符串仍按现有逻辑解析到本文档 Part Studio；未知字符串仍
  `sketch/invalid-request`（行为不变）。

未改公共 shared DTO/parser、`interfaceVersion`（1.90.0 不变）、迁移服务判定、
能力表或任何产品默认值；修复只在该 default-off RPC 门内生效。

### 6.3 Failing-first 回归

- 新增私有用例：
  `FeatureRpcImpl.sketchV2Migration.test.ts` →
  “treats a null partStudioId (JSON-wire absent optional) as document-level”
  （report/verify/apply 三入口 + 零写文件哈希）。
- 修复前同一线路形态稳定失败（首轮 e2e 已实证）；修复后：
  - 单文件 **10/10 PASS**；
  - `FeatureRpcImpl.sketchV2Migration.test.ts` +
    `SketchV2Migration.test.ts` + `config.test.ts` **3 files / 74 tests PASS**；
  - 真栈 e2e 两次干净运行全绿。

### 6.4 测试/静态检查

| 项 | 结果 |
|---|---|
| `tsc -p tsconfig.e2e.json`（apps/web） | PASS |
| 新 e2e spec ESLint | PASS（0 error；Playwright config 文件按仓库既有配置不纳入 lint） |
| 私有迁移相关 vitest（3 files） | **74 PASS** |
| 真栈 e2e | **Run1 4/4 PASS、Run2 4/4 PASS** |

---

## 7. Undo/redo 语义（诚实记录）

两次运行的观察均为 `undo-enabled-after-migration=true`：

- 迁移按草图提交一个原生 `EditTxn` 并记录
  `actor=system/kind=internal/userVisible=false` 的 CommandJournal 事件；
  ADR-MAP-09 §2.1 的设计表述为“never enters a user undo stack”。
- **实际实现**：原生 briefcase undo 栈仍可撤销该迁移事务；产品 Undo 控件
  撤销后行回到 legacy（`sketch/not-v2`），Redo 恢复**完全相同**的 v2
  designHash/revision/journalSeq，legacy params 字节始终不变；redo 后冷重开与
  verify 均通过。
- 结论：当前迁移在 UI 上**可撤销/可重做**（安全方向），与设计文档措辞存在
  差异。本切片不改产品语义（需 ADR/产品决策，且不阻断 HITL 链）；如实登记为
  开放观察项。

---

## 8. 清理与非干扰

- runner 自动：停止自有 Vite（无 reuse）、恢复 `playwright/.auth/session.json`
  运行前字节、删除本次 artifacts、证据脱敏（token/绝对路径）。
- 隔离栈：`stack.mjs stop` 停止 Hub/WA/MS 宿主进程并
  `compose down -v`（删除 4 个隔离容器与隔离卷）；停止后 29966/29967/
  29968/29971/29981–29983/29990–29992/15330 **均无 LISTEN**，无残留 node 进程。
- Docker 非干扰：运行前后 live/其他容器 9 个（含 `tiangong-kaiwu-release-*`）
  名称/镜像逐字不变；仅隔离 `c4-migration-web-ui-canary-*` 4 个容器被移除；
  live Hub `:5400/health/live` 与 WA `:5402/health` 均 `ok`。
- 证据保留：`<C4_ROOT>\evidence\run1|run2\`（Playwright JSON/log、
  runner-environment、teardown）；fixture 与生成清单保留在 `<C4_ROOT>\fixtures`。
- 未 commit/push；未修改 README/checkpoint/board/backlog/freeze/contracts。

---

## 9. 未做 / 不宣称（honest gaps）

1. **合成数据 only**：未迁移任何真实/用户文档；未做真实备份/回滚演练（CLI
   文件备份+rollback 仍是受支持路径，见 C4 RPC 证据）。
2. **recreate-only 不是转换**：仅显式零写确认（X-30 标记）；needs-review 仍
   legacy 只读；未实现重选/重建引导。
3. **迁移不生成 output/Region**：verify outputs 为空；Region 仍 gated（C3）。
4. **base-stale 的 UI 呈现为 jsdom-only**：真栈上通过对话框同款 transport 模块
   验证稳定码与零写；产品 UI 不接受用户自填 token，故不存在该 UI 点击路径。
5. **中断确认路径未真栈运行**（如 apply 中杀 MS）：对话框 jsdom 测试覆盖
   “提交中禁关闭/防重入”；未宣称真栈中断语义。
6. **undo 观察项**：原生 undo 可达迁移事务，与 ADR 措辞差异；未修复（需产品/
   ADR 决策）。
7. **单用户/单 worker**：未覆盖写租约竞争、多会话、并发迁移。
8. **无视觉基线/多用户/性能证据**。
9. **无 CCB/release/Gate/Stage 变化**；`SKETCH_V2_MIGRATION_RPC` 与
   `VITE_SKETCH_V2_MIGRATION_UI` 仍默认 off；1.90.0 scope 扩大仍未签收。
10. 运行中 Vite ws 代理在页面关闭后打印一次 `ECONNABORTED`（teardown 噪声，
    不影响用例）；未作为产品缺陷登记。

---

## 10. 变更文件

Public（相对路径）：

- `luban-cad/apps/web/e2e/sketch-v1-to-v2-migration.spec.ts`（新）
- `luban-cad/apps/web/playwright.sketch-v1-to-v2-migration.config.ts`（新）
- `luban-cad/apps/web/tsconfig.e2e.json`（include 新 config）
- `scripts/e2e-sketch-v1-to-v2-migration.ps1`（新）
- `docs/architecture/C4-MIGRATION-WEB-UI-TRUE-STACK-EVIDENCE-2026-12-10.md`（本文件）

Private `luban-backend`（仓外；相对路径）：

- `docs/canary/c4-migration-web-ui-20261210/harness/docker-compose.yml`（新，test-only）
- `docs/canary/c4-migration-web-ui-20261210/harness/stack.mjs`（新，test-only）
- `modeling-server/src/feature/SketchV2MigrationRpc.ts`（`null` scope 提示归一）
- `modeling-server/src/feature/FeatureRpcImpl.sketchV2Migration.test.ts`（新回归用例）

未修改：`docs/README.md`、capability ledger、feature manifest、freeze/bundle、
ADR/AIRR、shared 契约、任何迁移服务判定逻辑、任何产品默认值。

---

*C4 migration Web HITL UI isolated true-stack evidence；2026-12-10；未
commit/push；未发布；真实用户数据未触碰；Gate 不变。*
