# VS-0 基线执行记录（BLOCKED，2026-12-12）

> **状态：BLOCKED preflight / 未执行 true-stack E2/E3。**
>
> 本记录用于登记 VS-0 基线测试已实现、静态校验通过，但隔离真栈执行被环境/契约前置阻塞。**不宣称 PASS、不宣称 VS-0 完成、不宣称任何能力 supported/full。**
>
> 测试：`luban-cad/apps/web/e2e/vs0-v1-loop.spec.ts`（**已于 2026-12-12 按 FT-08 退休/删除**）
> 场景：B 种子 Part Studio → UI 草图矩形 + 长度尺寸 → UI 拉伸 10 → 树/body/体积 → undo/redo → 自然自动保存 → 全页重开体积一致。

---

## 1. 记录

| 字段 | 值 |
|---|---|
| `evidenceId` | `PREFLIGHT-VS0-2026-12-12-0001`（预检记录，非 E0–E3 证据） |
| `level` | E3（计划；未执行） |
| `taskId` / `capabilityId` | `VS-0` / `not-yet-in-ledger` |
| `claim` | “VS-0 v1 UI golden loop 可在隔离真栈执行并产生 E3 证据” |
| `repo` / `package` | `tiangong-kaiwu` / `luban-cad/apps/web` |
| `commitSha` | `c9f46d793f7aea71c4831c48f0e8e94bdc5f0a5d`（静态校验时 clean tree 的 HEAD；`git diff 6afd24bc044866e182db9a1f4d1e82b164100ae3 c9f46d793f -- luban-cad` 为空，spec/app 内容等价于 `6afd24bc…`） |
| `worktreeDirty` | `false`（静态校验时 clean tree；本记录的后续修订仅改 docs） |
| `dirtyEntries` | `none` |
| `bundleHash` | `sha256:4274511fa4fecaee1fc6834c55d796b17f76d0e4e734a7c7f8d7a9ebda5898d1` |
| `bundleSource` | source commit `38b4317dc9258269512a2510a7c725d0bef8f2c7`；dirty `false`；RPC `1.92.0` |
| `freezeHashes` | contract `sha256:7d3f4d9dc9ddaf2ef8cb190970706db08fd288c82d6dfc029aa41289c05e3be8`；modeling `sha256:1c69324d1ec083746e1034fee628a8c8e8db3f51f36d533ddc4235777d5d458e`；rpc-validator `sha256:1b2d88ee530da95de88fe8197fbe4b0218450ccc520cf7e7efad244b6c09ed0a` |
| `interfaceVersion` | RPC `1.92.0`（源码）；候选 MS 产物 1.85/1.86 |
| `nativeAddonDigest` | 未验证；本地候选产物完整性校验与随附 provenance 不一致（native 证据细节按 P0-07 不入公开仓，见 §3） |
| `environment` | Windows 11 x64；Node v24.20.0；Playwright 1.63.0/Chromium 1243；Docker 29.8.1/Compose 5.5.1；Docker daemon 未启动 |
| `composeProject` | 未创建 |
| `ports` | 未分配/未占用（候选 15320/15400/15401/15402/11500-11502 空闲） |
| `volumes` / `seed` | 未创建 |
| `workers` / `retries` / `fullyParallel` | `1` / `0` / `false`（配置口径；未执行） |
| `artifactMode` | 未执行；候选产物未被接受 |
| `commands` | 在 `commitSha` 的 clean tree、工作目录 `luban-cad/apps/web` 重跑：`corepack pnpm@10 run typecheck:e2e`（exit 0）；`corepack pnpm@10 exec playwright test e2e/vs0-v1-loop.spec.ts --list`（exit 0，2 tests）；`corepack pnpm@10 exec eslint e2e/vs0-v1-loop.spec.ts`（exit 0）。true-stack：未执行 |
| `testIds` | `e2e/vs0-v1-loop.spec.ts::VS-0：B 种子 UI 草图矩形+尺寸 → 拉伸 10 → 撤销/重做 → 自然自动保存 → 重开一致` |
| `redTestIds` | `e2e/vs0-v1-loop.spec.ts::VS-0：B 种子 UI 草图矩形+尺寸 → 拉伸 10 → 撤销/重做 → 自然自动保存 → 重开一致`（not run / preflight blocked） |
| `logs` / `screenshots` / `trace` | 无 true-stack 日志/截图/trace；静态命令 exit 0（typecheck/list/eslint），可由上述命令复现；未生成浏览器 trace |
| `result` | **BLOCKED** |
| `timestamp` | start `2026-12-12T14:11:13+08:00` / end `2026-12-12T14:11:23+08:00`（静态校验） |
| `runner` / `signer` | 实现会话/无独立 runner；**无 QA 签收** |
| `isolation` | 未启动隔离栈；未触碰主栈 |
| `networkPolicy` | 无外部/真实 Hub/Onshape 访问 |
| `publicPrivate` | `public-redacted` |
| `redaction` | 无原始日志/截图/trace；仅命令与退出码摘要；不含私有路径/源码/native 证据 |
| `limitations` | spec 不是 PASS；静态 typecheck/list/lint 不能替代 E3；未证明草图/拉伸/undo/autosave/重开在真栈闭环；undo 的 body 移除仅以树/计数为代理，redo 后才读体积；真栈慢提交时 20s 自动保存 push 仍可能先于 undo 清空原生栈（建议隔离配置提高 VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS）；重开体积为单次读回（沿用既有 spec 口径） |
| `reproduce` | 需先解决 §3 的四个阻塞，再按 TRUE-STACK-RUNBOOK 和 VS-0 spec 执行 |

## 2. 已完成的静态验证

- `corepack pnpm@10 run typecheck:e2e`：通过。
- `corepack pnpm@10 exec playwright test e2e/vs0-v1-loop.spec.ts --list`：发现 `auth.setup` + VS-0 用例。
- `corepack pnpm@10 exec eslint e2e/vs0-v1-loop.spec.ts`：通过。
- modeling 写路径只走 UI；`resetBModelSeed` 是测试 setup 的 Hub 写；导航时 `reloadWithFlush` 会执行 flush（不作为自然自动保存证据）；读 RPC 对已初始化的 active scope 只读；依赖 v2 闸门默认 off，若环境显式开启 v2，计数断言按预期失败。

## 3. true-stack 阻塞

1. **契约不配对（硬阻塞）**：公开源码 RPC 1.92.0；当前公开 Release 产物 `backend-20261129b` 为 1.85.0；本机已提取产物为 1.86.0（且为私有/本地构建）。`verify-stack` 的版本门会 fail-closed。需要与 1.92.0 配对的 MS 产物/源码构建，或 Owner 明确批准把整轮固定到 public-only 1.85.0 配对（届时不能声称测试当前 HEAD）。
2. **隔离 Hub 空库 bootstrap 不可复现**：既有证据记录 release 镜像在 fresh Postgres 的 `CheckpointForeignKeys2026102922000` 失败；已知 workaround 镜像不在公开 registry，需检查本机 Docker 缓存或提供固定镜像/流程。
3. **native addon 完整性不可信**：本地候选提取产物的完整性校验与其随附 provenance 不一致（native 证据细节按 P0-07 不入公开仓）；artifact-mode 证据不可信。需重新提取 pristine 产物或使用匹配的私有 native 构建。
4. **Docker daemon 未启动**：`docker info` 不可达；未启动/未触碰任何容器。

## 4. 最小执行门（阻塞关闭后）

1. 选择并记录配对：`current HEAD + matching MS ≥1.92.0`，或 `public-only pinned 1.85.0`（需 Owner 批准并写明限制）。
2. 启动 Docker，确认隔离 project/ports/volumes；检查 fresh-DB workaround 镜像是否在本机缓存。
3. 以 pristine artifact 或匹配源码启动隔离 MS；记录 native digest/interfaceVersion/opCount/握手。
4. 运行 VS-0 spec（E3），记录 JSON/log/trace/截图；不重跑至绿、不放宽断言。
5. 由独立 runner/QA 签收；填写 E3 证据；仍不得宣称能力 `supported/full` 或 release。

## 5. 退休注记（ADR-FT-08 S3，2026-12-12）

> ADR-FT-08 将产品路线切为 v2-only；本记录对应的 `vs0-v1-loop.spec.ts` 是 v1-only
> 基线，已按 S3 AIRR 退休（文件删除）。v2 闭环由 `e2e/sketch-v2-create-extrude.spec.ts`
> 覆盖；该 spec 与所有真栈 e2e 均**未执行**。本记录仍只证明“v1 基线 preflight BLOCKED”，
> 不得作为 v2 路线证据。

## 6. 不宣称

- 未执行 true-stack E2/E3；未启动 Docker/MS/Vite/Playwright 浏览器；未产生 PASS。
- `vs0-v1-loop.spec.ts` 已退休；本记录不再是当前测试入口。
- 不宣称 VS-0 完成、特征树闭环完成、任何能力 `supported/full` 或 Gate/Release 变化。
- 不宣称当前提取 backend 产物可用于证据；其契约/ native digest 不匹配。
