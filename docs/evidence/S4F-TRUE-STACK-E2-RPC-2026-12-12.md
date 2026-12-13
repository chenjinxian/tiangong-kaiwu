# S4f 真栈 E2 证据：v2 RPC 读写/零写/重开（2026-12-12）

> **状态：E2/E3 source-mode 证据（v2 RPC、create/extrude、mirror 正例）+ candidate**
> **artifact-layout (local, non-release) 复跑（E2/E3、mirror 全量正例+负例、solver 冲突零写、**
> **output 原因/RegionRefV2 10-cell 负例矩阵、冗余警告成功路径），以及 2026-12-13**
> **output stale-revision test-only off-group 栈变体（非产品 ON profile）；**
> **release artifact-mode、人类 QA 未完成；不是 S4f 完成、不是产品启用、不是能力**
> **`supported/full`、不是发布。S4a 规划器未接线，本证据不证明 S4a 工具可用。**
>
> 本文件只记录可复核的命令/结果与失败事实；原始 JSON/日志保留在仓外临时目录，
> 不提交 token/私有路径/native 证据。

## 1. 环境与夹具

| 项 | 值 |
|---|---|
| 分支 | `test/m12-ft08-s4f-true-stack`（仅证据文档；执行时工作树干净） |
| Docker | ServerVersion `29.8.1` |
| Stack | 现有 `tiangong-kaiwu-release` 的 Hub/WA/Azurite；通过本地 TCP 代理暴露 `29100/29102/29105`；MS 源码 1.92 暴露 `29101` |
| MS | 私有 `modeling-server` 源码模式接口 1.92.0（包 semver 1.0.0）；`/health` 200；solver worker `ready`（pool=2）；`/rpc/metadata` 含 `LubanFeatureRpcInterface-1.92.0` |
| Gates | AIRR-FT08-S3 §8 的 11 gates + `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + `SKETCH_V2_MIGRATION_RPC=off` + `NAMING_V2_ENABLED=true`；另加 `SKETCH_V2_RELATIONS=on` 用于 UI 尝试 |
| Fixture | 由私有仓既有测试脚本 `c13-conic-fixture.mts` 生成（1.0.5，scope `c13-conic-e2e-scope-20261209`，sha256 `e6ec8b09…`，1,531,904 bytes）；**运行期临时产物，未提交** |
| Runner | 仓内 `scripts/e2e-sketch-v2.ps1`（v2 RPC/Web 真栈 spec） |

## 2. E2 RPC 结果（PASS）

### 2.1 主运行

- 命令：`scripts/e2e-sketch-v2.ps1 -OutDir <temp> -WebPort 15312 -OutputMode enforce`
- 结果：**2 expected（1 auth setup + 1 E2 spec）/ 0 unexpected / 0 skipped / 0 flaky**，duration 38.4s，exit 0。
- 日志 PASS 行：`[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives + reopen + 1.0.5 output/Region ECSql`
- 覆盖（日志/ECSql）：
  - `getSketchDesign` 严格 v2 读面（rev=1，hash/seq 与 fixture manifest 一致）；
  - `applySketchEdit` enforce create/update/delete，rev 2→3→4，journal/projection seq 1..4；
  - 每次提交恰好一个 SketchDesign aspect/projection/CommandJournal，legacy params 字节不变；
  - 1.0.5 `SketchOutputRecord` 生成/更新/删除，RegionIds 与 Naming 记录一致；
  - stale revision、wrong designHash、cross-scope、legacy-scope 均稳定拒收且零写；
  - push 后 reopen：hubHead 匹配、designHash/outputHash/Region 状态保持。

### 2.2 独立 runner 复跑

- 独立子代理（非实现者）以新 Hub 项目名与新 OutDir 复跑同一 runner，WebPort 15313。
- 结果：**2 expected（1 auth setup + 1 E2 spec）/ 0 unexpected / 0 skipped / 0 flaky**，duration 17.8s，exit 0。
- 同样的 PASS 行；MS health/solver ready；运行前后 `git status --porcelain` 均为空，
  Docker 容器数不变，15313 端口释放。
- 说明：这是独立**技术复核运行**，不替代人类 Q1/QA 签收；不构成 release 证据。

## 3. E3 UI 尝试记录（source-mode；正例通过，全量/负例未完成）

### 3.1 create/extrude UI spec

- 命令：`scripts/e2e-sketch-v2-create-extrude.ps1 -WebPort 15314`
- 结果：setup 通过；主用例 38.4s 失败：
  `locator.click` 等待 `button[name="草图"]` 超时，按钮 `disabled`。
- 页面快照显示状态条：`v1 文档（只读）：v2-only 产品路线下不可编辑。`
- 解释：夹具在 ECSql 中确为 `paramsVersion:2`，但产品 UI 仍将文档判为旧文档只读；
  与 S3 已知残余“后端 `getFeatureTree` 投影需返回 v2 标记”一致。**不是 RPC 失败，
  是 UI 文档分类/树投影门未通过。**

### 3.2 Mirror relation UI spec

- 命令：`scripts/e2e-sketch-v2-mirror-relation.ps1 -WebPort 15325`
- 结果：setup 通过；主用例 3.6m 失败：
  `编辑器连接未就绪（最后状态=连接失败；重开已用=2）；scope=part-studio-scope-loading: 正在解析 Part Studio…；MS health=200`；
  页面同样显示旧文档只读状态。
- 解释：该次失败发生在编辑器连接/Part Studio 解析阶段（UI/IPC 路径），**未到达
  v2 关系断言**；可能与本代理式隔离栈、tree 投影或 baseline 解析有关。不得据此
  宣称 v2 UI 失败的具体产品根因，仅记录未通过。

### 3.3 X-42 修复后复跑（2026-12-12）

- 私有 backend 按 X-42 在 `getFeatureTree` 投影 sketch 行 `paramsVersion:2`（Owner 授权，
  本地提交未推送；单测 14/14、tsc/build 通过）。
- 同一 fixture/栈复跑 create/extrude：
  - 旧文档只读 banner 消失，`草图` 按钮可用；
  - 产品 UI 成功创建草图、圆、fix、直径；日志：`output ready eligible=true regions=1
    regionId=lbid_… rev=4 outputRev=4`；
  - 随后 `readMass` 失败：`blocked-unknown-capability: native PSBRep runtime handshake
    failed: native PSBRep operationCount 38 != expected 39`。
- 结论：X-42 的树投影修复生效；**E3 仍被 native PSBRep 38/39 握手阻断**，需 native
  provenance/版本对齐（VS-0 已知项）后重跑。E3 仍未通过。

### 3.4 E3 create/extrude 通过（native 39-op 对齐后，2026-12-12）

- 在 Owner 授权下，本地按 native 源码构建 PSBRep 39-op addon；handshake smoke
  （`interfaceVersion=2`、`operationCount=39`、exact-match）通过，并部署到本地
  `@bentley/imodeljs-native` 包（不进入公开仓、不提交 native 产物）。
- 同一 fixture/栈复跑 `scripts/e2e-sketch-v2-create-extrude.ps1`：
  - 主运行：**2 expected / 0 unexpected / 0 skipped / 0 flaky**，35.8s，exit 0；
  - 独立 runner 复跑：**2 expected / 0 unexpected / 0 skipped / 0 flaky**，34.1s，exit 0；
  - 覆盖：产品 UI 创建草图 → 圆 → fix → 直径 → output（eligible、regions=1、rev=4/outputRev=4）
    → extrude（volume 1570.780649…，相对误差 9.98e-6，body/featureRows=1）→ 一次 undo
    仅移除 extrude（草图/output 保留）→ redo 恢复 → 欠约束 UI 预提交 fail-closed（零额外写）
    → push 后冷重开（volume/feature/body/Region 保持）；
  - 日志 PASS 行：冷重开 `volume=1570.7806494896756 features=1 bodies=1 region=lbid_…`。
- 结论：**E3 create/extrude（test-only 构建、隔离栈、source-mode MS）通过**；仍不是
  release artifact 证据、不是人类 QA 签收、不是 S4f 完成。

### 3.5 Mirror UI（仍未通过）

- native 39-op 后复跑 mirror relation UI：setup 通过，主用例在编辑器连接/Part Studio
  解析阶段长时间挂起；已停止运行，未到达 v2 关系断言。**记为未通过/未完成**，与
  create/extrude 的通过结论分开；需继续排查隔离栈 IPC/连接问题。

### 3.6 Mirror UI 串行重跑：正例通过（2026-12-12）

- 诊断结论：此前两次 mirror 失败不是关系/分类路径，而是 harness/身份基础设施：
  1) Hub `/auth/email/login` 对 MS service account 返回 429（与 Playwright admin 同一身份，
     5/15min 限流）；MS 将 429 变成空 token，下游报 "Unsupported access token format"；
  2) 并发 Playwright 轮换共享 `playwright/.auth/session.json`，`resetSeedImodel` 对 401 不
     fail-fast，轮询 110×5s。
- 串行/清 session/单进程重跑（仅正例 `-g "one createRelation"`）：
  - **2 tests passed（auth setup + 正例），3.5m，exit 0**；
  - 产品 UI（resolver 新建 B 文档）：矩形 4 线 + 约束 → Mirror relation 单批
    （generated 4 entities/4 vertices，reflectionResidualMax=0，rev=9）→ output 2 regions
    （各 100 mm²）→ extrude volume 999.9999999999998（相对误差 2.3e-16）→
    undo #1 移除 extrude（volume=0）→ undo #2 移除 Mirror relation（regions 2→1、rev=8）→
    seed-only 500 mm³ 零写检查 → redo 恢复 → 冷重开 volume/regions/relation/generated IDs 保持；
  - 这提供了**设计+输出分组的正例 undo 证据**（Mirror relation 与其输出区域同一次 undo 移除），
    但仍是 source-mode、单正例、非 artifact-mode、非人类 QA 签收。
- source-mode 的全量 mirror 套件（负例/多用例）尚未在串行模式重跑；candidate artifact-layout
  的全量正例+负例见 §4.4。不得把任一正例通过单独写成“mirror 全量通过”。

## 4. Candidate artifact-layout (local, non-release) 复跑（2026-12-12）

> **定位：candidate artifact-layout (local, non-release)。不是 release artifact、
> 不是 artifact-mode 发布证据、不是人类 QA 签收。** 与 §2/§3 的 source-mode 运行分开记录。

### 4.1 组装方式（脱敏）

- 在 gitignored `dist-backend/` 区域组装本地候选 MS：私有 `modeling-server` `dist`（含 X-42
  树投影修复）、公开 `@luban-cad/shared` 1.92.0 dist、本地 39-op native addon overlay，
  以及当前 source-built itwin core/editor 包的物理副本（非 reparse point）。
- 需要物理副本的原因：现有本地 `dist-backend` 的 1.86.0 是 2026-12-02 本地 dirty 重建
  （非 fetched release；更早 fetched backup 为 1.85.0），其 `@itwin` 副本缺少 1.92 dist
  导入的 API。该候选目录保留在本地/gitignored，不提交；**无覆盖 candidate overlay 的
  release tag、manifest、provenance/SBOM/签名、digest-pinned 配对**。
- MS 运行时：`/health` 200；solver worker ready（pool 2/2）；`/rpc/metadata` 含
  `LubanFeatureRpcInterface-1.92.0`。39-op addon 已在候选 MS 加载（独立 smoke：
  interface 2 / opCount 39 / exact-match）；E3 extrude 实际走 native 路径（运行日志无逐行
  handshake 输出）。

### 4.2 E2（candidate artifact-layout）

- 首次尝试：总时长约 187s（failed test 3.0m），其中 cold briefcase 下载约 174s 后
  editor open 超时；不是 Hub/Azurite 错误/429。
- 干净复跑：**2 passed（1 auth setup + 1 E2 spec）/ 0 unexpected / 0 skipped / 0 flaky**，17.8s，exit 0。
- PASS 行（该次运行，尚无 solver-conflict 负例）：
  `[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives + reopen + 1.0.5 output/Region ECSql`

### 4.3 E3（candidate artifact-layout）

- create/extrude：**2 passed（1 auth setup + 1 E3 spec）/ 0 unexpected / 0 skipped / 0 flaky**，33.8s，exit 0。
- output ready `eligible=true regions=1 rev=4`；extrude volume `1570.7806494896756`
  （relativeError 9.98e-6）；一次 undo 仅移除 extrude、redo 恢复；欠约束 fail-closed；
  冷重开 volume 保持；39-op native 路径被实际执行。

### 4.4 Mirror 正例（candidate artifact-layout）

- 直接串行 Playwright `-g "one createRelation"`：**2 passed（1 auth setup + 1 mirror 正例）**，1.5m。
- 覆盖：volume ≈1000；undo #1 移除 extrude、undo #2 移除 relation；seed-only 500 mm³
  零写；redo；冷重开。**仅正例**。
- 全量串行第一次尝试（positive + negative，2026-12-12 23:28–23:35）**失败**：auth setup 通过，
  两个 feature 用例均在 editor 连接阶段失败（`连接失败；重开已用=2`，scope 停在
  `part-studio-scope-loading: 正在解析 Part Studio…`，MS `/health` 200）；Hub 日志显示
  4 次 `POST /auth/email/login` → 429、2 次 200；MS 日志会话均 `briefcases=0`。未到达任何
  Mirror/负例产品断言，归类为共享 admin 身份 Hub 认证限流/harness，**不是** Mirror 产品失败。
- **冷却后全量串行重跑 PASS**（2026-12-13 00:06:27 起，positive + negative）：
  **3 expected（1 auth setup + 正例 + 负例）/ 0 unexpected / 0 skipped / 0 flaky**，
  2.7m，exit 0；1 worker、retries=0。Hub 窗口 0 次 429；缓存 refresh 401 后按设计
  回退一次 login 200，另有 2 次内部 node service login 200。
  - 正例：Mirror relation `state=active`、generated 4 entities/4 vertices、
    `reflectionResidualMax=0`、rev=9；2 regions 各 100 mm²；extrude volume
    `999.9999999999998`（relerr 2.27e-16）；undo #1 extrude、undo #2 relation（regions 2→1）；
    seed-only 500 mm³ 零写；redo；冷重开 volume/regions/relation/generated IDs 保持。
  - 负例：seed 几何在镜像线上，toast `sketch/relation-invalid @ editRelations.seedEntityIds`；
    **zero applySketchEdit**，rev=3、designHash 不变、editRelations=0、volume
    `499.99999999999994`（500 mm³ unchanged）。
  - 结论：**candidate artifact-layout 的全量 mirror 正例+负例通过**；仍非 release
    artifact-mode、非人类 QA。

### 4.5 Solver 冲突/过约束零写（candidate artifact-layout）

- E2 扩展负例（同一 spec，插在 delete 后、stale/hash/scope 负例前）：单批创建点 (10,10)、
  `fix` 该新点、`fix` 既有线起点、`coincident` 两点；两个不同固定点 + coincident 不可满足。
- 实际响应：
  `{"ok":false,"code":"sketch/edit-batch-invalid","error":"sketch/solve-overconstraint: solver reported over-constrained; design write is rejected (zero write)","diagnostics":[]}`。
- 公共 envelope 码是通用 `sketch/edit-batch-invalid`；内部稳定码仅在 `error` 字符串中
  （无结构化 diagnostics）。这是 fail-closed 但**不是一等公共 stable code**，已登记残差。
- 零写断言：`expectNoWrite`（Sketch 行/aspect/journal/Naming/output 记录逐字相等）；
  design revision/hash/journalSeq 保持 4/4/4；新建点/约束未持久化。
- 首次扩展运行（强化 helper 前）：**2 passed（1 auth setup + 1 E2 spec）/ 0 failed / 0 flaky**，18.6s；
  journal/Naming 当时仍为 length-only 断言，不作为最终逐字零写证据。
- **提交后复跑**（HEAD `cdc46ff593`，deep-equal helper 已生效，2026-12-12 23:50–23:51）：
  **2 passed（1 auth setup + 1 E2 spec）/ 0 failed / 0 flaky**，20.2s；
  PASS 行：`[sketch-v2] PASS: v2 read + enforce create/update/delete + zero-write negatives (incl. solver conflict) + reopen + 1.0.5 output/Region ECSql`。
  `expectNoWrite` 对 Sketch 行/aspect/journal/Naming/output 五组 ECSql 全部 `toEqual`；
  冲突负例与 stale/hash/cross-scope/legacy 负例均通过，设计头保持 4/4/4。
- 本负例是零写拒收；冗余约束（`REDUNDANT_OKAY`，warning 非失败）是**成功非零写**路径，
  单独矩阵见 §4.6；不得把两者混写或把冗余写成零写。

### 4.6 Output 原因 / RegionRefV2 消费 / 冗余约束矩阵（candidate artifact-layout）

> 本小节为 test-only 证据：同一 candidate artifact-layout 真栈、扩展后的 E2/E3 spec；
> 不是 release artifact-mode、不是人类 QA，也不把 S4F-05/08/11 标为完成。

- E2（`sketch-v2-rpc.spec.ts`）扩展：
  - `getSketchV2Output` 读原因：fixture 草图（无输出）、未知 element id、伪造 partStudioId 均返回
    `{kind:'unavailable', code:'sketch/output-unavailable', reason:'missing'}`，无部分输出；
    读路径零写以 Sketch/SketchDesign/全部 OpLog/NamedRecord/OutputRecord 行 deep-equal 断言。
  - 冗余约束批（reopen 后追加）：fix 线起点 vertex + 该线重复 horizontal + 驱动水平尺寸 25 mm
    start→end。结果为**成功（非零写）**：revision 4→5、journalSeq 4→5、4 个不同 constraint id；
    CommandJournal receipt `solveStatus=solved`、`dof=0`、`resultOutputEligible=true`、diagnostic
    `sketch/redundant-constraint`；持久化 bindings 逐字断言；`sketchDesignEdit` 投影
    solveStatus solved/eligible true 且无 diagnostics；outputRevision 4、0 regions、outputEligible true、
    validity solved/eligible。`applySketchEdit` 的 `SketchEditSuccessV2` 仍无 solve 字段
    （`createSketchV2` success 另有 solve summary）；冗余只在内部（journal/output）可观察，
    **没有**公共 `solve.redundant`。
  - 该次 E2：**2 passed（1 auth setup + 1 E2 spec），18.8s（JSON 18.757s），无 429**。
- E3（`sketch-v2-create-extrude.spec.ts`）扩展：
  - ready output pins 与设计 head/scope 一致：output sketchId/rev/designHash 等于 design；
    `output.scope` 与 design plane scope deep-equal；valid+eligible+solved。
  - 六个语义 RegionRefV2 wrong-pin 单元：stale sketchRevision、stale designHash、wrong signature、
    unknown regionId、foreign sketchId、wrong workspace scope —— 全部 `ok:false`，error 前缀
    `sketch/output-unavailable`，persisted BIS/OpLog/NamedRecord/volume 零变化。
  - 四个 wire-shape 单元：`rpc-v2/region-refs-pin-incomplete`、`rpc-v2/region-refs-duplicate`、
    `rpc-v2/region-refs-legacy-overlap`、`rpc-v2/invalid-ref` —— 全部 `ok:false`，零写。
  - 10-cell 精确 guard；合成的 web 形状 seed ref 与 UI extrude 后产品持久化的 feature
    `regionRefs[0]` deep-equal。**未做**正例 direct apply/preview（direct-RPC 接受为推断）；
    **未执行**区域选择 UI 手势。
  - 欠约束 output reason 为 `under-constrained`，无 output key；直接 backend insertFeature 拒收
    `sketch/output-unavailable ... not consumable (under-constrained)` 且零写（另观察到 UI 预提交门）。
  - 冷重开 `regionRefs[0]` 全 pin：kind region/refVersion2/paramsVersion2/canonical sketchId+regionId/
    signature/sketchRevision/designHash/完整 scope 与 output 相等；无 legacy regions/regionIndex。
  - 该次 E3：**2 passed（1 auth setup + 1 E3 spec），35.3s（初次修复后运行）；snapshot-column
    调整后最终复跑 2 passed/52.4s 总时长（spec 39.3s）；无 429**。
- 剩余覆盖缺口：stale-revision reason 的覆盖见 §4.7（test-only off-group 栈变体）；
  not-v2/ambiguous/invalid-envelope/unsupported-version/scope-mismatch/solve-mismatch/not-solved/
  output-ineligible/tampered fixtures 未覆盖；公共 FeatureOpResult 仍只在 error 字符串暴露稳定码
  （无结构化 reason）；区域选择 UI 手势未执行。**不得**据此把 S4F-05/08/11 标为完成。

### 4.7 Output stale-revision（test-only off-group 栈变体，2026-12-13）

> **定位：test-only off-group 栈变体；不是 Owner 选定的产品 profile（产品为
> `SKETCH_V2_OUTPUT_UNDO_GROUP=on`，one user undo 同时移除 design+output，stale
> output 行不可达），不是 release artifact-mode、不是人类 QA。** 本节只补
> reason-matrix 的 stale-revision 单元，不把 S4F-05/11 标为完成。

- **触发条件**：E2 spec 的 stale-revision cell 仅在
  `OUTPUT_ENFORCE && SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off` 时运行，且 MS 必须实际
  以 `SKETCH_V2_OUTPUT_UNDO_GROUP=off` 启动；runner 对显式 flag 与
  `SKETCH_V2_STACK_STATE` 做交叉校验（请求 off 但栈为 on → 失败即拒跑；栈为 off
  但未显式请求 → warning + cell NOT RUN；其它显式值 → 失败）。**runner 从不默认或
  翻转产品 profile。**
- **test-build 设置**：config 把 `VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS` 设为 600000 ms
  （仅 test build），保证一次 ribbon undo 时 native undo stack 仍完整；spec 在冷
  重开前显式 flush。不是产品配置。
- **运行**：E2 **2 passed（1 auth setup + 1 E2 spec）/ 0 skipped / 0 unexpected /
  0 flaky**，**18.5s**（JSON `duration=18477.518 ms`；Web 端口 15312），**无 429**；
  证据 `%TEMP%\s4f-stale-20261213\e2e-rerun`（runner env 记录
  `SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off`、
  `SKETCH_V2_STACK_STATE_UNDO_GROUP=off`、`stale-revision-cell=requested`）。
- **off-group 一次 undo 的行为**（实际 revision 口径）：
  - output 行逐字回到 create envelope：`outputRevision=1`、`sketchRevision=2`，
    **同一 aspect ECInstanceId**；
  - 设计头保持在 update 版本 `sketchRevision=3`（designHash/journalSeq 不变）；
  - journal head 不变（undo 只回退第二个内部 output txn）。
  - 注：spec 内部注释用 ordinal “rev1/rev2”（第 1/2 次设计编辑），实际
    `sketchRevision` 是 2/3、`outputRevision` 是 1/2。
- **stale 读**：`getSketchV2Output` 两次读取均返回
  `{kind:'unavailable', code:'sketch/output-unavailable', reason:'stale-revision'}`，
  无 `output` key、无 `outputRevision`；两次响应完全相等；Sketch/design/journal/
  Naming/output 五组 ECSql 读路径 deep-equal 零写。
- **redo**：恢复同一 output aspect 的 update 行（`outputRevision=2`）；Sketch/
  design/journal 头不变；严格读回到 undo 前的同一 envelope。该 fixture 的
  line+circle output 本身欠约束，因此 redo 后严格读仍为
  `under-constrained`（与 undo 前相同，不伪造 ready）；**redo 后 ready 分支未证**。
- **同一次运行的后续单元**：delete / 冷重开 / 冗余 warning 成功路径仍通过
  （完整 PASS 行与 JSON 证据同上）。
- **边界**：产品 ON profile 下 stale-revision output 行不可达，本单元不证明产品
  profile 的 stale 行为；不证明 `tampered` 等其它 reason、公共结构化 reason、
  区域选择 UI 手势或 release artifact-mode；不替代人类 QA。

### 4.8 认证、清理与非宣称

- E2/E3/mirror 正例与全量重跑窗口无 429，auth logins 200；全量 mirror 首次尝试的
  429 见 §4.4。候选 MS/代理已停止；候选目录保持本地/gitignored。
- 不宣称：release artifact、artifact-mode 发布、人类 QA、S4f 完成或能力 `full`。
- 关键发现：现有本地 `dist-backend` 的 1.86.0（本地 dirty 重建，非 fetched release）
  无法承载 X-42/1.92 私有 dist（其 `@itwin` 副本早于被导入 API）。真正的 artifact-mode
  发布候选需要匹配的公开产物构建（含 39-op native）以及 release manifest/provenance；
  E2/E3 harness 预算需计入约 187s 首次总时长（其中 cold briefcase 下载约 174s）或预热缓存。

## 5. 结论与剩余门禁

- **E2 v2 RPC/gates：PASS（主运行 + 独立复跑）**，覆盖读/写/零写负例/重开/1.0.5 输出。
- **E3 create/extrude：PASS（主运行+独立复跑）**：native 39-op 对齐后通过，覆盖 UI 草图→圆/fix/直径→output→extrude→undo/redo/冷重开/欠约束 fail-closed。
  **Mirror UI：正例 PASS（串行/清 session），candidate artifact-layout 全量正例+负例 PASS（3 expected/2.7m）**；首次全量尝试失败为 Hub 429/共享身份限流（harness），冷却后通过。
- **Candidate artifact-layout (local, non-release)：E2 2 passed（基础 17.8s；solver-conflict 首次 18.6s、提交后 deep-equal 复跑 2 passed/20.2s；output 原因+冗余矩阵复跑 2 passed/18.8s；stale-revision off-group 变体 2 passed/18.5s）、E3 create/extrude 2 passed（33.8s；RegionRefV2 10-cell 负例矩阵 35.3s、最终复跑 2 passed/52.4s）、mirror 正例 2 passed（1.5m）与 mirror 全量正例+负例 3 expected（2.7m）通过**；
  仍非 release artifact、非 artifact-mode 发布、非人类 QA。E2 首次总时长约 187s（cold briefcase
  下载约 174s）后 editor open 超时，harness 需计入或预热。Solver 冲突零写已覆盖（deep-equal
  复跑实际执行）；公共码仍是通用 `sketch/edit-batch-invalid`（内部稳定码在 error）。
  Output 读原因（`missing`/`under-constrained`）、RegionRefV2 消费 10-cell 负例（6 语义 + 4 wire-shape，
  均零写）与冗余 warning 成功路径（非零写）已覆盖；stale-revision 由 2026-12-13
  test-only off-group 变体覆盖（§4.7；E2 2 passed/18.5s；产品 ON profile 下不可达/未证，
  redo 后 ready 未证）；not-v2/ambiguous/invalid-envelope/unsupported-version/scope-mismatch/
  solve-mismatch/not-solved/output-ineligible/tampered 负例、公共结构化 reason 与区域选择
  UI 手势仍未覆盖/未执行。
- **S4f 仍未完成**：缺 1.92+/2.0 release 产物、D-A13 欠约束策略、output/undo 同批决策、
  产品 gates 默认开启、独立 QA（人类）签收、release artifact-mode E2/E3 与 mirror 全量/负例；
  S4F-05/08/11 仅部分证据，不得标为完成。
- **S4a 未由此启用**：S4a 规划器未接线；本证据不证明任何 S4a 工具可用。
- **S5**：不受此 E2 结果影响，仍按 11 项前置 BLOCKED。

## 6. 清理与不宣称

- 运行后已停止 MS、停止代理、恢复 `.env`（移除临时 gates）；原始证据保留在仓外临时
  目录，未提交 token/私有路径/native 证据。candidate artifact-layout 的候选目录保留在
  本地/gitignored `dist-backend/` 区域，不提交。
- 不宣称 S4/S5 完成、release artifact-mode/E3 全量通过、人类 QA 签收、能力 `supported/full`、
  接口冻结、Gate 变更或发布；不宣称 fixture 已提交或可公开展示。
- 不宣称 S4F-05/08/11 完成：output 读原因矩阵的 stale-revision 仅由 test-only
  off-group 变体覆盖（产品 ON profile 不可达/未证、redo 后 ready 未证；tampered 等仍缺），
  RegionRefV2 无正例 direct apply/preview 证据、区域选择 UI 手势未执行，公共
  FeatureOpResult 无结构化 reason。**test-only off-group 变体不是产品 profile、不是
  release artifact-mode、不是 QA。**
- 冗余约束是 warning 成功路径（非零写失败）；`applySketchEdit` 的 `SketchEditSuccessV2`
  无 solve 字段（`createSketchV2` success 另有 solve summary），不得写成公共
  `solve.redundant` 已提供。
