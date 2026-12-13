# S5 v2 seed e2e pilot 证据（2026-12-13）

> **状态：test-only v2 seed 迁移 pilot，单次 e2e 运行绿色（PASS，仅限 pilot 范围）。**
> **不是 S5 完成/解除阻塞，不是正式 E2/E3 门证据，不是独立 QA 签收，不是 release artifact
> 证据，不是能力 `supported/full`，不是 V1 wire 删除，也不是全部 e2e 迁移完成。**
> 本记录只覆盖 `e2e/sketch-face-plane.spec.ts` 一个 spec 的 test-only 迁移与一次运行；
> cplane/intro/use 等其余站点未迁移。S5 仍为 `BLOCKED`，#11 仍为 `DRAFT-IN-PROGRESS`。

> 依据：`../architecture/ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md` §2.1/§4 #11；
> `./S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`（盘点与 pilot 设计）；
> `./S5-PREREQ-LEDGER-2026-12-13.md`（11 项前置账本）；
> `./S4-S5-GATE-MATRIX-2026-12-12.md`（S4/S5 门禁矩阵）。
> 文件不包含私有源码、私有绝对路径、token/密钥、客户数据或 native 构建证据。

## 1. 任务与范围

| 项 | 值 |
|---|---|
| Task | S5 #11 e2e V1 seed 迁移 pilot（test-only） |
| 测试资产提交 | `0dcf747c42` `test(web): pilot v2 seed migration for face-plane e2e`（2026-12-13） |
| 运行捕获 HEAD | `06da66b370850eefeecf16facd1e68dc3084c5ea`；运行结束时 pilot 六个测试文件仍是工作树改动，随后以 `0dcf747c42` 提交 |
| 迁移范围 | 仅 `e2e/sketch-face-plane.spec.ts`：plate V1 `insertSketch` seed + face V1 `updateSketch` 圆注入改为 v2 seed/replace |
| 未修改 | `packages/shared`、产品 `apps/web/src`、RPC/schema、私有 backend、native、产品工具/入口/能力账本 |
| 非目标 | S5 unblock、V1 wire 删除、其他 spec 迁移/退役、独立 E2/E3/QA、release、Onshape 1:1 |

- 新 helper 只经公开页面 RPC：`createSketchV2`、`applySketchEdit`、`getSketchDesign`、
  `getSketchV2Output`；不新增产品 API、不建第二套写管道、不写 legacy `insertSketch` 参数。
- `applyFeatureOp` 只用于两次产品 UI `FeatureDialog` 拉伸；不用于 V1 草图写。
- pilot 不改变 S5 任何契约/发布前置；只作为 #11 的单 spec 进度证据。

## 2. 交付物

| 文件 | 作用 |
|---|---|
| `luban-cad/apps/web/e2e/sketch-v2-seed-helpers.ts` | 公共页面 RPC 的 v2 seed helper：严格 plane frame、`createSketchV2`、严格 `getSketchDesign` 读回、矩形/固定圆 seed、`applySketchEdit` 批次、face 草图 replace 删除计划、output 就绪等待、full-pin `RegionRefV2` 提取 |
| `luban-cad/apps/web/e2e/sketch-v2-seed-helpers.unit.test.ts` | helper 纯函数单测 **10/10**（矩形/圆 seed、replace 删除顺序、terminal output 分类、plane frame 归一化） |
| `luban-cad/apps/web/e2e/sketch-face-plane.spec.ts` | 迁移后的 pilot spec：plate v2 seed + UI 拉伸；模型面 UI 草图 + v2 圆 replace + UI 拉伸；push/冷重开；transport spy |
| `luban-cad/apps/web/playwright.s5-seed-pilot.config.ts` | 独立 Playwright config：自起 Vite（默认 `:15317`，`reuseExistingServer:false`）；要求 4 个 E2E 代理 URL；拒绝 live 直连端口；JSON/list reporter；截图/trace off |
| `scripts/e2e-s5-seed-pilot.ps1` | 仓内 runner：校验端点/候选宿主/端口，启动自身 Vite，证据脱敏，恢复 auth session，检查端口释放与 Docker 容器不变 |
| `luban-cad/apps/web/tsconfig.e2e.json` | 纳入 pilot spec 的 typecheck 配置（一行 include） |

helper 失败纪律：严格 parser/稳定 pin 不匹配即失败；不使用 skip、不盲重试、不回落 V1
`insertSketch/updateSketch/updateSketchConstraint`。单测 10/10 与 Playwright 运行分开记录；
本次重跑命令为 `corepack pnpm@10 --dir luban-cad/apps/web exec vitest run
e2e/sketch-v2-seed-helpers.unit.test.ts`，输出保存在证据目录 `unit-tests.log`
（1 file/10 tests passed，2.17s）。

## 3. 环境与门禁

| 项 | 值 |
|---|---|
| Web | 独立 Vite `:15317`；runner/config 拒绝复用 live `:5300` 或其他已知 e2e 端口 |
| Hub | 既有 `tiangong-kaiwu-release` stack，经代理 `:29100`（不是新建 fresh DB） |
| Webhook agent | 既有 `tiangong-kaiwu-release` stack，经代理 `:29102` |
| Azurite | 既有 `tiangong-kaiwu-release` stack，经代理 `:29105` |
| Modeling server | candidate 宿主进程 `:5401`，经代理 `:29101`；非发布产物 |
| 浏览器/并发 | Playwright Chromium；`workers=1`、`retries=0`、`fullyParallel=false` |
| 文档 | 运行期创建唯一 Hub project/iModel；**保留**用于证据/调试，不自动删除 |
| 限流 | 本次运行 **无 429**；单次成功运行不构成稳定性/限流结论 |
| Stack 变更 | Docker 容器名/镜像前后不变（9→9）；runner 不启动/停止 Docker、MS 或代理 |
| 证据 | `%TEMP%\s5-seed-pilot-run-20261213-123254`（已脱敏；JSON/log/summary/env/gates/teardown） |
| 正式证据字段 | **未采集** `bundleHash`/freeze hashes/native addon digest/release manifest；本记录不按正式 E2/E3 登记 |

- **隔离限制**：只有 Vite web server 隔离；Hub/WA/Azurite 是既有 release stack，
  MS 是 candidate 宿主。**不是隔离 compose project、不是 fresh database**。
- **candidate gates 来源**：runner 记录的是 operator 声明的启动契约（v2 enforce/create/
  delete/output/consume/dimension/shared-vertex/undo-group/relations 等），runner 不内省
  另一个进程的环境；本记录不把它当作发布配置证据。
- `LubanFeatureRpcInterface` 版本为 `1.92.0`；无 release tag/manifest/provenance/digest
  声明，非 artifact-mode 正式证据。

## 4. 最终运行

- 入口：`powershell -NoProfile -File scripts/e2e-s5-seed-pilot.ps1`（release stack 与
  candidate MS 已运行；四个 E2E 代理 URL 指向既有栈）。
- 结果：**2 passed（1 auth setup + 1 pilot spec）/ 0 skipped / 0 unexpected / 0 flaky**。
- Test IDs：`e2e/auth.setup.ts:38`、`e2e/sketch-face-plane.spec.ts:287`（迁移后 spec）。
- 总时长 **67.1s**（JSON `duration=67079.994 ms`）；pilot spec **61.3s**；auth setup 0.9s。
- 证据目录：`%TEMP%\s5-seed-pilot-run-20261213-123254`（已脱敏；原始 token、私有路径与
  native 证据不提交）。
- 运行日志有一条 Vite ws proxy `ECONNRESET` 警告；测试通过、无重试、无 flaky，未观察到
  429/服务错误导致失败。
- **commit 说明**：runner 捕获 `commit-sha=06da66b370…`，因为 pilot 测试资产在运行结束时
  尚未提交；随后提交为 `0dcf747c42`。该提交只含测试资产，没有产品/shared/backend/native
  改动。单次运行 + 工作树未提交 + 非独立 runner，均使其不能作为正式门证据。

## 5. 覆盖与断言

### 5.1 Plate：v2 rectangle seed + UI 拉伸

| 项 | 结果 |
|---|---|
| seed | 20×20 v2 矩形：4 条线、4 个共享顶点、7 个约束（fix + 2 horizontal + 2 vertical + 2 driving dims）、2 个驱动尺寸 |
| 设计头 | `sketchRevision=2`；`designHash=sha256:a0f3631dfb8e28c66094c2db6020fb48acf2ba914d037e4e9f6654880fd77d2c`；`journalSeq=2` |
| output | output revision 2；Region 面积 **400 mm²**；`solveStatus=solved`；`outputEligible=true` |
| UI 拉伸 | 产品 `FeatureDialog` 拉伸 5 mm；体积 **1999.9999999999998 mm³**（预期 2000，相对误差 ≤1e-4） |
| 树 | `sketch` + `extrude` 两行，状态 0 |
| ref | 1 个 full-pin `RegionRefV2`，pin 到 plate 设计头的 revision/designHash |

### 5.2 Face：模型面草图 + v2 圆 replace + UI 拉伸

| 项 | 结果 |
|---|---|
| 面拾取 | 真实 viewport 顶面拾取；SketchDialog chip 为「模型面」 |
| 严格 frame | `getSketchDesign` 读回 `origin={x:0,y:0,z:5}`、`normal={x:0,y:0,z:1}`、`xAxis={1,0,0}`、`yAxis={0,1,0}`；未使用 legacy `tree.params.plane` |
| 设计 | UI 创建的面草图为空设计；v2 replace 后 **1 个 circle entity、2 个约束**（fix 圆心 + driving radius 3 mm） |
| 设计头 | `sketchRevision=2`；`designHash=sha256:caa43b161803f8069392101a2b5899e854e34c8edbbb98dbe7280514a3ab5ee1` |
| output | output revision 2；1 个 Region，面积 **28.274333882308138 mm²**（πr²）；`solved`/`outputEligible=true` |
| UI 拉伸 | 产品 `FeatureDialog` 拉伸 2 mm；最终体积 **2056.5467867628936 mm³**，预期 **2056.5486677646163 mm³**（差 0.001881，断言 <1 mm³；四舍五入 2056.5468 vs 2056.549） |
| 树 | 恰 2 个 sketch 行 + 2 个 extrude 行，状态 0 |

### 5.3 持久化、树与冷重开

- 两次 UI 拉伸均持久化恰 1 个 `regionRefs[0]`，并与从同一 stored output 合成的 full-pin ref
  **deep-equal**：`kind`、`refVersion=2`、`paramsVersion=2`、`scope`、`sketchId`、`regionId`、
  `signature`、`sketchRevision`、`designHash`。持久化 params 中 **无 legacy `regions`/
  `regionIndex`**。
- push 后冷重开：plate/face 的 revision、designHash、face frame、体积均与 push 前一致；
  plate rev2/hash 与 face rev2/hash 精确保持。
- 冷重开树：恰 2 个 sketch 行（element id 精确等于两个 seeded sketches）与 2 个 extrude 行，
  全部状态 0。
- **树顺序非声明**：`sketch, extrude, sketch, extrude` 的 V1 交错顺序**不是** v2 invariant；
  本 pilot 用精确 id/数量/状态替代，顺序本身标记为 NOT RUN 非声明。

### 5.4 Transport

| 通道 | 计数 |
|---|---:|
| `insertSketch` | **0** |
| `updateSketch` | **0** |
| `updateSketchConstraint` | **0** |
| `createSketchV2` | **2**（plate seed + UI 面草图） |
| `applySketchEdit` | **2**（plate seed 批 + face 圆 replace 批） |
| `applyFeatureOp` | **2**（两次产品 UI 拉伸） |

transport spy 只观测页面 RPC；0 V1 草图写是本 pilot 的关键断言，但**不代表**其他 110 个
spec 或产品全局已无 V1 调用。

## 6. 已知限制与未覆盖

1. **环境不是隔离栈/fresh DB**：只有 Vite `:15317` 隔离；Hub/WA/Azurite 是既有 release
   stack，MS 是 candidate 宿主；candidate gates 为 operator 声明而非进程内省；无 release
   artifact/manifest/provenance。因此不构成正式 E2/E3 或发布证据。
2. **单次绿色运行**：无独立复跑、无独立 runner/QA 签收、无 429 稳定性结论；工作树在运行
   时含未提交测试资产。
3. **面拓扑持久引用缺口**：只断言产品面拾取 +「模型面」chip + 持久化 v2 plane frame
   （origin/normal/axes）；**未**断言 v2 persistent `FaceRef` identity，也**未**做 v2-native
   face linkage read。面拓扑的持久引用仍是 gap。
4. **replace 删除路径未实际发送**：面草图由空设计开始，`replaceSketchV2Entities` 只发送
   create ops；真实 `deleteEntity`/`deleteConstraint` RPC 路径未被本运行覆盖（仅纯 plan
   单测覆盖删除顺序）。
5. **direct applyFeatureOp 正例未尝试**：两次拉伸都走产品 UI `FeatureDialog`；未尝试直接
   以 full-pin `regionRefs` 提交 `applyFeatureOp`，不能把 UI 路径证据外推为 direct-RPC 正例。
6. **树顺序非声明**：见 §5.3；顺序未验证，不作为 v2 invariant。
7. **会话/登录成本**：`auth.setup` 刷新会轮换 Hub refresh token；runner 运行后恢复运行前
   session 字节，恢复的 refresh token 可能已在服务端失效，下一次调用可能回退一次
   `/auth/email/login` 并受登录配额限制。该成本已记录，预期可能触发一次登录。
8. **项目/iModel 保留**：唯一 Hub project/iModel 为证据保留，不自动删除；不是 fresh DB。
9. **残余 V1（pilot 后、Batch1 前当时树）**：当时仍有 **110 个 spec/196 处**
   `kind:'insertSketch'`、**3 个** `updateSketch` 站点（cplane-point、intro-to-cad、
   sketch-use）与 **6 个 spec/18 处** `updateSketchConstraint` 写调用（当时共 12 个 spec
   引用：6 kind 写 + 6 仅注释/名单）；Batch1 后当前树为 105 spec/190 处、19 个引用，
   见 `S5-BATCH1-E2E-2026-12-13.md` 与 `S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`。
   `sketch-face-projection`、`sketch-use`、
   `sketch-use-face`、intro/use 仍未迁移/仍受阻（intro/use blocked）。**V1 wire 未删除。**
10. **S5 状态不变**：#11 仍 `DRAFT-IN-PROGRESS`，S5 仍 `BLOCKED`；本 pilot 不改变任何
    Gate、能力账本、冻结或发布状态。

## 7. 后续验证建议（未执行）

- 独立 runner/QA 在**隔离 compose project + fresh DB + artifact-mode** 复跑并签收；本记录的
  单次绿色不能替代。
- 至少增加一次独立复跑，区分单次成功与稳定通过。
- 在非空面设计上覆盖 replace 的 delete/deleteConstraint RPC 路径。
- 单独证明直接 `applyFeatureOp` + full-pin `regionRefs` 正例（不只 UI `FeatureDialog`）。
- 采集面拓扑的 v2 persistent ref 或明确登记长期 gap；不要把 UI chip/frame 当作拓扑身份。
- 继续 cplane（conditional）、intro/use（blocked）、face-projection/use-face 与
  `updateSketchConstraint` 的迁移/退役决策；在 #11 全部关闭前不得删除 V1 wire。

## 8. 不宣称

- 不宣称 S5 完成/批准/可开工、V1 wire 已删除、2.0 产物/tag/digest 存在或发布。
- 不宣称 S5 #11 已完成；只登记 **1/111 spec** 的 test-only pilot 单次绿色。
- 不宣称其余 spec 已迁移/退役、cplane/intro/use 已通过、`updateSketchConstraint` 已迁移。
- 不宣称正式 E2/E3、独立 QA、隔离栈、fresh DB、artifact-mode、Onshape 1:1、能力
  `supported/full` 或任何 gate 变化。
- 不包含私有源码、私有绝对路径、token、native 构建证据或客户数据；未执行项均写“未执行”。

## 9. 参考

- [S5 V1 wire 退役 ADR](../architecture/ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md)
- [S5 e2e V1 seed 盘点与 v2 seed 设计](./S5-E2E-V1-SEED-INVENTORY-2026-12-13.md)
- [S5 11 项前置账本](./S5-PREREQ-LEDGER-2026-12-13.md)
- [S4/S5 剩余门禁矩阵](./S4-S5-GATE-MATRIX-2026-12-12.md)
- [S4f 产品化 AIRR](../architecture/AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md)
