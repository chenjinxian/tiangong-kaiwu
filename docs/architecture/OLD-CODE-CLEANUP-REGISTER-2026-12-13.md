# 旧代码/无效代码清理登记册（2026-12-13）

> **状态：执行登记（Owner 2026-12-13 授权 1.94 统一+清理；本轮不推送/不发布）。**
> 本文件恢复 2026-12-11 旧清理计划的可追溯性，并记录 2026-12-13 实际执行结果。
> 不改变 Gate、能力账本、接口冻结或发布状态；未执行项写“未执行”。
>
> 依据：[Owner 第三轮授权](OWNER-AUTHORIZATION-2026-12-13.md) §6、[剩余工作统一计划](REMAINING-WORK-UNIFIED-PLAN-2026-12-13.md) P0、
> git 历史清理计划 `git show 38b4317dc9:docs/architecture/OLD-CODE-CLEANUP-PLAN-2026-12-11.md`。

## 1. 可追溯性缺口与恢复

- 旧计划 `docs/architecture/OLD-CODE-CLEANUP-PLAN-2026-12-11.md` 由 `38b4317dc9` 加入，
  在 `a52e7d96d5` 的 docs 重建中被删除；当前树只能从 git 历史读取，`docs/HISTORY.md` 未记录。
- 本登记册不直接沿用旧计划的行号/分类结论；所有候选按当前 HEAD 重新扫描。
- 旧计划状态 “Proposed、未执行” 与实际不符：A1/A2-01 已在后续提交中删除；本文件按当前树纠正。

## 2. A 类：死代码（已执行）

| # | 对象 | 当前状态 | 证据/动作 |
|---|---|---|---|
| A1-01 | `luban-cad/apps/web/demo-{full-flow,no-store-check,visual-check}.cjs` | 已删除 | 当前树不存在 |
| A1-02 | `luban-cad/scripts/test-webhook-signature.js` | 已删除 | 当前树不存在 |
| A1-03 | `luban-cad/packages/editor/verify-config.sh` | 已删除 | 当前树不存在 |
| A1-04 | `luban-cad/apps/web/src/clients/auth/LubanAuthorizationClient.ts` + test | 已删除 | 当前树不存在 |
| A1-05 | `luban-cad/apps/web/src/modules/part-studio/hooks/useEditorKeyboard.ts` + test | 已删除 | 当前树不存在 |
| A1-06 | `luban-cad/apps/web/src/modules/part-studio/components/DisplaySettingsPanel.tsx` + CSS + test | 已删除 | 当前树不存在 |
| A1-07 | `luban-cad/apps/web/src/modules/part-studio/dialogs/PushChangesetDialog.tsx` + CSS + test | 已删除 | 当前树不存在 |
| A2-01 | `luban-cad/apps/web/e2e/examples/sample-assignment.spec.ts` | 已删除 | 当前树不存在 |
| A2-02 | `scripts/generate-part-studio-interface-registry.mjs` | **本清理分支删除**（脚本 + `feature-manifest.test.mjs` legacy parity 块 + `scripts/README.md` 行 + 统一计划 A2 行更新） | HEAD 共 4 处引用（脚本自身、test、README、统一计划 A2 行）；删除/更新后仅本登记册自身提及 |
| A2-03 | `luban-cad/apps/web/src/modules/part-studio/internal/params-write-declaration.ts` | **保留（已接线）** | `rpc-v2-write-gate.ts` 实际导入 `featureOpParamsDeclaration`；旧计划“非测试导入 0”已过时 |

### 2.1 已知红（pre-existing；本轮未修，不得掩盖）

实测三态：

1. **clean HEAD**（脚本存在、parity test 保留）：**40 tests / 34 pass / 6 fail**，parity test 通过。
2. 脚本删除但 parity test 保留：**40 / 33 / 7**（多出的一个为 ENOENT）。
3. **当前**（脚本 + parity test 均删除）：**39 / 33 / 6**。

因此当前 6 个失败**先于本轮清理存在**，并非 A2-02 引入：

| 失败 | 现象 | 归属/状态 |
|---|---|---|
| `21/21 FeatureType set matches the handwritten union and opDsl list` | 手写 RPC union 含 `twistExtrude`（22 类型），manifest/registry 为 21；测试按 manifest 期望 21 | SP3/SP2 + CCB X-40（FeatureType/evaluator）；需决定 `twistExtrude` 是否进入 manifest/registry/opDsl，或从 union 移除；不得用改测试放水。**OPEN/BLOCKED** |
| `anchor uses the frozen interfaceVersion and shared package version` | 测试硬编码 `1.91.0`，当前 shared 为 `1.94.0`（`1.94.0 !== 1.91.0`） | SP1 契约/生成物；确认 anchor 派生方式后更新/派生，不得直接放宽断言。**OPEN** |
| `golden vector v2-shadow …` / `v2-enforce …` / `CLI vector commands …` / `shadow diff reports in-sync …` | golden `b62887…` vs 当前 artifact `9146be…`（hash/字节漂移）+ 上述手写检查 | SP1/生成物；`generate-feature-manifest --check` 当前通过，goldens 需独立评审后更新。**OPEN** |

本轮仅执行 A2-02；**未修改 golden、未改 `twistExtrude` 契约、未改 anchor 断言**。A2-02 自身验证：
`node --check scripts/feature-manifest/feature-manifest.test.mjs` 通过；
`node scripts/generate-feature-manifest.mjs --check` 通过（artifact in sync）。该红登记为
P1/P2 前置，不属于“清理完成”；该套件当前**不在 CI**（`.github/workflows/ci.yml` 无此步骤），
closure 未被自动强制，需在 phase1 任务登记中补 tracked task。

**能力/生成物修正（D 类）**

- `docs/api-specs/luban-rpc.json` 已重生成：旧三方法（`startEditCommand`/`callEditMethod`/`finishEditCommand`）
  与 `LubanRpcInterface-1.0.0` 路径/operationId 不再出现；OpenAPI `info.version` 仍为 `1.0.0`（生成器未 bump，登记为后续 E 类）。
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts` 的 `sketchSlot` 已为 `gated`，与能力账本
  `partial` 口径一致。

## 3. B 类：V1 旧功能路径（未执行；Owner 已决 2.0 breaking；门禁未满足）

当前树（2026-12-13，只读复核）：

| 项 | 计数/状态 |
|---|---|
| e2e `kind:'insertSketch'` | **105 spec / 190 调用点** |
| e2e `kind:'updateSketch'` | **3 处**（`cplane-point`、`examples/intro-to-cad`、`sketch-use`） |
| e2e `kind:'updateSketchConstraint'` kind 写 | **6 spec/18 处**（19 spec 引用含注释/名单/spy） |
| shared V1 FeatureOp | `insertSketch`/`updateSketch`/`updateSketchConstraint` 仍在 |
| 产品 web V1 写 | 非测试源码引号字面量 0（S3 fail-closed） |
| legacy 读适配器 | 保留（X-41） |

- **本轮未删除任何 V1 功能路径**。Owner 2026-12-13 定向确认：V1 删除按 **2.0 breaking**
  执行（不再走 1.94 minor / CCB 窗口的例外路径）。
- 处理顺序（见统一计划 P3/P5）：test-only e2e 迁移/退役可先做；**1.92 digest-pinned
  回滚对**与 S5 11/11 门禁满足后，在 2.0 分支删除 V1 handler/wire 与 Web V1 草图入口；
  其余 B 类在 P5。
- **剩余未决**：1.92 回滚对、CCB/ARB 记录与 11/11；未满足前不删除。

## 4. C 类：分支（已执行）

| 项 | 处置 |
|---|---|
| 已合并本地分支 | **34 条已删除**（2026-12-13；名称+SHA 清单仅保存在本机清理记录，不写入发布证据）；删除前均确认已并入 main |
| 未合并 docs 分支 | 2 条保留评审：`docs/s4b-s4c-s4d-s5-prep`、`docs/s4f-owner-decisions` |
| main / 当前清理分支 | 保留 |
| 远程分支/标签 | 未动；未 push |

## 5. D 类：本地产物与镜像（已执行/保留边界）

**已删除（本机，2026-12-13）**

- `dist-backend/modeling-server-win-x64-backend-20261129b.tgz`（137.7MB 十进制）
- `dist-backend/modeling-server-win-x64-backend-20261202-local.tgz`（138.3MB 十进制）
- `dist-backend/.backup/`（旧 20261129b 备份，约 547MB 十进制）
- Docker 镜像：`tiangong-kaiwu-web:g8-local`、`imodelhub-public:g4-local`、
  `ghcr.io/chenjinxian/imodelhub-public:bench-ba98c27`、`luban-ms-linux-test:n8`、
  `luban-ms-linux:dev`、`luban-ms-native:n8`（`docker images` 名义大小合计约 4.0GB；
  删除前确认无容器使用）
- **名义合计约 4.8GB（十进制；镜像层名义大小 ≠ 实际回收磁盘，未精确测量）**；
  运行栈仍为 **9 个容器**，未被改动。

**保留（不是垃圾或仍被证据/运行引用）**

| 对象 | 大小（估） | 理由 |
|---|---:|---|
| `dist-backend/modeling-server/` | ≈9.2GiB | 当前 1.94 candidate 工作副本 |
| `dist-backend/modeling-server-win-x64-s4c-entityclass-194-candidate.tgz` | ≈1.6GiB | 当前 candidate 归档/provenance |
| `dist-backend/modeling-server-s4f-candidate/` | ≈11GiB | S4f artifact-layout 证据关联；是否退役需 Owner/QA 决定 |
| `imodelhub-public:local-freshdb` | 1.1GB（镜像名义） | fresh-DB 证据镜像；未部署证明 |
| release 栈镜像 `backend-20261129b` | — | 运行中/回滚参考；非本轮发布 |
| `_cleanup-backup-20261208-224522/*.zip` | 12MB | 旧 docs/evidence 备份；保留至最终清理 |
| ignored 构建产物（`core/*/lib/...` 等） | — | 不入库、不影响发布；未按“垃圾”删除 |

> 结论：`du -sh dist-backend` 当前约 **21GiB**（约 22.5GB 十进制）；删除的源码产物/备份约
> 0.82GiB，镜像为名义大小。真正的“可删垃圾”已清，剩余大目录（当前候选 + S4f 证据候选）
> 需要 evidence-retention 决策，不盲目删除。

## 6. E 类：仓外/WIP（未动）

| 仓 | 状态（† 审计） | 处置 |
|---|---|---|
| `imodel-native` | `dev/source-build` 领先 78、6 个 modified/untracked | 需 owner 分类后本地提交/重建；本轮未动 |
| ACIS 内核仓 | main 领先 1、519 个 dirty/untracked | WIP 不可盲提；需 owner 分类/备份；本轮未动 |
| `itwinjs-core`（vendored，公开仓内） | 无 tracked/untracked 代码改动；有 ignored 构建产物 | 无需源码清理；P0 复测 subtree 同步 |
| DanQing | 0/0、1 个未跟踪 docs 目录、未接入 | 不纳入本轮 |
| Hub 镜像 | 源码 2026-12-07，运行镜像 2026-11-29 | 重建属 P1/P4；本轮未部署 |

## 7. 执行日志（本机，2026-12-13）

1. `git branch --merged main` → 34 条已合并分支删除（当前清理分支/2 条未合并 docs 分支保留）。
2. 删除 2 个旧 tgz、`.backup/`、6 个未使用镜像；`docker ps` 仍 9 个容器。
3. A2-02 删除：脚本 + legacy parity 测试块 + README 行；测试结果见清理提交证据。
4. 未执行：V1 删除、Hub 重建、native/ACIS WIP 提交、任何 push/tag/release。

## 8. 不宣称

- 不宣称“全部无效代码已清完”：V1 功能路径、B 类、A2 范围外未审计死代码仍在；未做全仓
  dead-code 工具扫描；feature-manifest 套件仍有 6 个 pre-existing 失败（见 §2.1）。
- 不宣称 feature-manifest golden/`twistExtrude` 漂移已修复；本轮未改测试期望或契约。
- 不宣称清理后已发布/已推送/QA 通过；不宣称 native/ACIS/Hub 已统一到发布级版本。
- 不包含私有源码、私有绝对路径、密钥、native 构建证据或客户数据。
