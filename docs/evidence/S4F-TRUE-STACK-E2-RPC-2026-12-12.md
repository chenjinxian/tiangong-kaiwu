# S4f 真栈 E2 证据：v2 RPC 读写/零写/重开（2026-12-12）

> **状态：E2 真栈证据（v2 RPC/gates）+ E3 UI 尝试失败记录；不是 S4f 完成、不是**
> **产品启用、不是能力 `supported/full`、不是发布。S4a 规划器未接线，本证据不证明**
> **S4a 工具可用；E3/UI 未通过。**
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

## 3. E3 UI 尝试（FAILED，未通过）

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

## 4. 结论与剩余门禁

- **E2 v2 RPC/gates：PASS（主运行 + 独立复跑）**，覆盖读/写/零写负例/重开/1.0.5 输出。
- **E3 create/extrude：PASS（主运行+独立复跑）**：native 39-op 对齐后通过，覆盖 UI 草图→圆/fix/直径→output→extrude→undo/redo/冷重开/欠约束 fail-closed。
  **Mirror UI：未通过/未完成**（编辑器连接阶段挂起，未到关系断言）。
- **S4f 仍未完成**：缺 1.92+/2.0 发布产物、D-A13 欠约束策略、output/undo 同批决策、
  产品 gates 默认开启、独立 QA（人类）签收、UI E3。
- **S4a 未由此启用**：S4a 规划器未接线；本证据不证明任何 S4a 工具可用。
- **S5**：不受此 E2 结果影响，仍按 11 项前置 BLOCKED。

## 5. 清理与不宣称

- 运行后已停止 MS、停止代理、恢复 `.env`（移除临时 gates）；原始证据保留在仓外临时
  目录，未提交 token/私有路径/native 证据。
- 不宣称 S4/S5 完成、E3 通过、能力 `supported/full`、接口冻结、Gate 变更或发布；
  不宣称 fixture 已提交或可公开展示。
