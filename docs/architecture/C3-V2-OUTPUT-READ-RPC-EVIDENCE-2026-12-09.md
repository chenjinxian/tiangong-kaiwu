# C3 只读 v2 SketchOutput RPC 证据：`getSketchV2Output`（2026-12-09）

> 状态：**Default-off additive contract + private handler + isolated true-stack
> evidence；不是 ADR/CCB 批准、不是产品启用、不是 C3/C13 完成、不是 1:1。**
> `SKETCH_V2_OUTPUT_RPC=off` 是产品默认；`on` 只用于隔离真栈/测试证据。
> 未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：v2 唯一前进路线；C3 下游消费（SINGLE-ARCHITECTURE-CUTOVER-MAP W-15）
> 需要把已持久化的 v2 `SketchOutput`（RegionId/signature/loops/curves/validity）
> 以严格、带 pin 的方式暴露给特征/UI 消费方。本切片**只读**；不做 Web
> FeatureDialog 接线（下一波）、不生成/重建 output、不 solve、不写。

---

## 1. 范围

### 1.1 Shared additive RPC（public）

`LubanFeatureRpcInterface` 新增只读方法（`interfaceVersion` 保持 **1.90.0**
未发布列车；scope 扩大，CCB 需签收）：

```ts
getSketchV2Output(
  iModelKey: string,
  sketchId: string,
  partStudioId?: string,
): Promise<SketchV2OutputReadResultV1>
```

结果联合：

```ts
type SketchV2OutputReadResultV1 =
  | { kind: "ready";
      sketchId: SketchId; sketchRevision: SketchRevision;
      designHash: string; outputRevision: number; output: SketchOutput }
  | { kind: "unavailable"; code: "sketch/output-unavailable";
      reason: SketchV2OutputUnavailableReason;
      diagnostics?: readonly SketchDiagnostic[] };
```

- `output` 直接复用 shared `SketchOutput`（唯一 output DTO；含
  RegionId/signature/loops/curves/wires/entities/vertices/validity），不复制
  第二套 output DTO。
- 无 `sessionId`（沿用 `getSketchDesign` 只读模式；不是写方法）。
- 不新增 capability、不改 feature manifest、不注册 Web/Agent 入口。

### 1.2 Shared 严格响应校验

`v2-fields.ts` 新增 `parseSketchV2OutputReadResultV1` /
`validateSketchV2OutputReadResultV1` 与
`SKETCH_V2_OUTPUT_UNAVAILABLE_REASONS`：

- own-data/plain-object、unknown key（ready/unavailable/Region/loop/edge token
  每层）一律 fail-closed；
- canonical `lbid_` SketchId/RegionId/edge token `edgeId`/`entityId`；
- Region/loop 形状：恰一个 outer loop、`role`/`direction(±1)`/`area(finite)`/
  `edgeTokens` 非空；signature 与 loop token 集一致性由
  `validateSketchOutput` 重算（不信任字段）；
- `outputRevision` 必须为正整数；
- `output` 必须通过 shared `validateSketchOutput`，且 `output.sketchId/
  sketchRevision/designHash` 必须与 ready 信封 pins 一致；
- unavailable 的 `code` 必须恰为 `sketch/output-unavailable`，`reason` 必须在
  stable 词表内（未知 reason 拒绝），永不携带 `output`。

### 1.3 Private handler（modeling-server）

- env `SKETCH_V2_OUTPUT_RPC=off|on`（缺省/空/非法 fail-closed；`off` 在任何
  `guardKey`/`findByKey`/文档读取之前返回 stable
  `{kind:"unavailable", code:"sketch/output-unavailable", reason:"rpc-disabled"}`）。
- `on` 门序：session/读 ACL（与 `getSketchDesign` 一致）→ 读屏障
  （`withDocumentReadLeaseAsync`）→ v2 格式门 → sketch 目标解析
  （canonical `lbid_` 或 element id + 可选 `partStudioId`）→ 当前 design head
  （`readSketchDesign`：revision/designHash/`definition.plane.ref.scope`）→
  唯一 stored 1.0.5 `SketchOutputRecord` 严格校验（`recordJson` byte-canonical、
  pin 列镜像、expected pins = 当前 design head）→ shared/private
  `consumeSketchOutput` 严格消费门（scope/sketchId/revision/designHash/
  solvedHash/validity/status）。
- 零写：无 `EditTxn`/native 命令/solver/output 生成/RegionId 分配/journal/cache
  写；不回退 legacy `Sketch.params`。
- 响应返回前由 shared `validateSketchV2OutputReadResultV1` 自检；不合法 →
  `sketch/output-unavailable` + reason `internal`（细节只进诊断日志）。
- 注册守卫：`assertSketchV2OutputRpcHandlers`（1.90+ 列车、shared 声明、
  impl override）在 `registerFeatureRpc()` 内执行；缺一即拒绝注册。
- `pepCoverage` 将 `getSketchV2Output` 归入 `feature.read`（doc.read）。

### 1.4 未改动面

- v1 `getSketch`/`insertSketch`/`updateSketch`/`Sketch.params` 逐字不变；
- output 生成/求解/迁移/Region 提取不变；
- 无 Web UI/FeatureDialog/ribbon/capability 注册；`sketchConic`、
  Region/shared-vertex capability 仍 gated；
- 无 schema/数据迁移。

---

## 2. Pin 与失败 reason 矩阵

Ready 信封 pins（全部来自同一 design head + 同一 stored record）：

| 字段 | 来源 | 规则 |
|---|---|---|
| `sketchId` | design head / record / output | canonical `lbid_[0-9a-f]{32}`，三处一致 |
| `sketchRevision` | design head / record / output | 非负整数，三处一致 |
| `designHash` | design head / record / output | `sha256:<64 lowercase hex>`，三处一致 |
| `outputRevision` | record（advisory） | 正整数；非 stale-base pin |
| `output` | record 内嵌 shared `SketchOutput` | 通过 `validateSketchOutput` + 严格 Region/loop 形状 |

失败统一 `sketch/output-unavailable`（无部分输出）：

| reason | 触发 |
|---|---|
| `rpc-disabled` | `SKETCH_V2_OUTPUT_RPC=off`（未解析 sketchId/未打开文档） |
| `not-authorized` | session/ACL 拒绝 |
| `not-v2` | legacy 行 / migration-required / paramsVersion 不支持 |
| `format-unavailable` | 文档格式门不满足 |
| `missing` | 目标不存在 / 无 `SketchOutputRecord` / 无该 class |
| `ambiguous` | 读取面暴露多于一个 record（防御分支；unique aspect 正常不可发生） |
| `unsupported-version` | record/producer/extractor 版本不匹配 |
| `invalid-envelope` | `recordJson`/unknown key/镜像列/output 校验失败；1.0.4 legacy stub |
| `scope-mismatch` | record/output scope 与当前消费者 scope 不一致 |
| `stale-revision` | record 的 sketchRevision 不等于当前 design head |
| `stale-design-hash` | record 的 designHash 不等于当前 design head |
| `not-solved` | failed/over-constrained solve |
| `under-constrained` | under-constrained output（默认不可下游消费；即使已有 Region） |
| `output-ineligible` | solved 但 `outputEligible=false` |
| `solve-mismatch` | `validity.solvedHash` 与 record 不一致 |
| `internal` | 意外后端失败/读屏障阻断（细节只在诊断日志） |

`unsupported-version` 与 `invalid-envelope` 的区分来自私有 1.0.5 strict
envelope（版本 vs 结构/镜像/hash）；两者都 fail-closed 且不返回 output。

---

## 3. 测试（实际命令与计数）

### 3.1 Shared（public）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/rpc/sketch-v2-rpc.test.ts` | **42/42 PASS**（含新增 6 个 C3 用例组：正例、unknown key、非 canonical ID/负 outputRevision、scope/签名负例、Region/loop 形状负例、pins 不一致、unavailable 词表） |
| `corepack pnpm@10 run test`（tsc + vitest 全量） | **60 files / 2078 tests PASS** |
| `corepack pnpm@10 run build`（tsc） | PASS |
| `eslint`（本切片 4 个文件） | PASS；全量 lint 仍有**既有**无关错误（`sketch-v2.test.ts` no-shadow，属并行切片） |

### 3.2 Private（modeling-server，默认 off）

| 命令/范围 | 结果 |
|---|---|
| `vitest run src/feature/FeatureRpcImpl.sketchV2Output.test.ts` | **12/12 PASS**（env off；非法 env fail-closed；注册守卫；missing；ready 全字段+零写+幂等；invalid-envelope；stale-revision；stale-design-hash；under-constrained；output-ineligible；ambiguous 防御分支；cold reopen） |
| `vitest run src/feature/FeatureRpcImpl.test.ts` + 本切片 | **54/54 PASS** |
| `pnpm run build`（tsc） | PASS |
| `eslint`（本切片 4 个主文件：`SketchV2OutputRpc.ts`/`FeatureRpcImpl.ts`/测试/`pepCoverage.ts`） | PASS；`config.ts` 单文件 lint 仍命中该文件**既有**无关错误（`z.url`/`no-console` 旧行，非本切片新增）；全量 lint **420 errors** 均为并行工作树既有文件，本切片未新增 |
| `vitest run`（全量，工作树） | **372 files passed + 1 skipped（373）；4565 passed + 1 expected fail + 24 skipped，0 failed**（基线 4553 passed，本切片 +12） |

### 3.3 隔离真栈（C13 canary，test-only）

隔离端口 29100/29110/29111/29112/29132/29179/29125/29180；未触碰 live
5300/5301/5400/5401/5402/10500，未使用 292xx。MS 从当前工作树源码经 tsx 启动。
跑完 `stack.mjs stop`，隔离端口无 LISTENING、canary host PID 已退出。

MS flags（两轮均由 `state/stack.json` 记录）：

`RPC_V2_FIELDS_MODE=enforce`、`RPC_SKETCH_V2_MODE=enforce`、
`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、
`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`（test-only）、
`SKETCH_V2_OUTPUT_UNDO_GROUP=on`（test-only）、
`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true`，
以及 `SKETCH_V2_OUTPUT_RPC=on|off`（由 `C13_OUTPUT_RPC` 选择）。

| 轮次 | `SKETCH_V2_OUTPUT_RPC` | 结果 | 证据（仓外 C13 root） |
|---|---|---|---|
| on | `on` | **277 checks / 0 failures PASS** | `evidence/c13-v2-output-read-on-20261209.json` |
| off（负例） | `off` | **252 checks / 0 failures PASS** | `evidence/c13-v2-output-read-off-20261209.json` |

两轮均使用真实 1.0.5 greenfield v2 fixture、真实 `applySketchEdit`、
真实 enforced output producer（真实 solver worker），无 mock/jsdom。

C3 真栈检查（on 轮 37 条）：

- **missing**：空草图/无 output record → `sketch/output-unavailable` +
  `missing`，无部分输出；
- **under-constrained**：open conic（未约束）→ `under-constrained`；
  closed Region 但未约束 → 同样 `under-constrained`（严格消费门正确拒绝，
  即使 BIS record 已有 Region）；
- **stale-revision**：退化 conic 设计提交但 output 失败保留旧 record →
  design head 前进、读回 `stale-revision`；
- **ready（solved open conic）**：pins 等于 design head；`outputRevision`
  等于 BIS record；read `output` 与 record `output` canonical JSON 逐字节一致；
  validity `solved+eligible` 且 `solvedHash` 等于 record；`output` 自身
  sketchId/revision/designHash 与信封一致；
- **ready（solved closed Region）**：对 restored conic 三个顶点加 fix
  constraints 后，Region 仍为同一 `RegionId`/signature/1 loop；读回
  RegionId/signature/loops 与 BIS record 一致，loop edge tokens 均为 canonical
  `lbid_`（edgeId/entityId）；`output` 与 record 逐字节一致；
- **零写**：read 前后 design head（revision/designHash/journalSeq）与 output
  record（id/outputRevision/outputHash/solvedHash/recordJson）不变；
- **幂等**：连续两次读回完全相同；
- **cold reopen**：新 per-session briefcase 重开后读回与关闭前完全相同
  （ready 字段/Region identity 保持）；
- **env off 负例**：每个检查点均返回 `reason:"rpc-disabled"`，无 output。

---

## 4. Run integrity（诚实记录）

首轮 on 运行得到 **261 checks / 4 failures**，全部在 C13 shared-vertex closed
Region 场景：该场景按设计是**未全约束**的（conic+closing line 无 fix constraints，
`outputEligible=false`），严格 `consumeSketchOutput` 门正确返回
`under-constrained`，而首版 harness 断言错误地期待 `ready`。修正方式：在该
未约束状态断言 `under-constrained`（更严格、更诚实），随后在场景末尾对 conic
三个顶点加 fix constraints 使 sketch 变为 solved，再断言 ready 且 Region
identity 与 BIS record 一致。**未放宽任何产品断言**；修正后 277/277 PASS。
首轮失败计数未采纳为证据；失败证据被同路径成功轮覆盖，修正过程记录于此。

（历史 C13 说明：两轮均未触碰 live/292xx；off 轮通过 `restart-ms` 只改变
`SKETCH_V2_OUTPUT_RPC` 与 fresh fixture，不改变其他 serving flag。）

---

## 5. 契约列车 / 冻结

- `interfaceVersion` **1.90.0 不变**（同一未发布列车 scope 再扩大；CCB 需签收
  `getSketchV2Output` 的 additive 方法面与响应 DTO）。
- `contract-freeze.json` Feature `1.90.0` sourceHash
  `sha256:d275e1718be663e36b90cf3dfccad1b99af99b069bde7edab52db8f4e86429da`。
- `rpc-validator-freeze.json` `v2-fields.ts` 模块 token stream
  `sha256:d68853bb456d7b1effb1b8f0b1cb8c72417579e9743503b21ed8bc62118d3a91`。
- `check-modeling-freeze.mjs`：35 modules 未变
  `sha256:389c761bc889…`。
- `generate-contract-bundle.mjs` + `check-contract-bundle.mjs --mode ci` →
  **PASS**（bundle RPC 1.90.0；dirty 警告）。
- `--mode release` → **FAIL**，仅 `source.dirty`（工作树未 commit；无版本/哈希
  漂移）。
- 握手语义不变：1.89 backend 不能服务 1.90 web；1.90 backend 可服务 1.89 web；
  R2 应用层精确门仍未实现。

---

## 6. 未完成 / 仍阻塞

- **未做 Web FeatureDialog/树/ribbon 消费接线**；无 capability 翻转、无产品
  启用、无注册表变化。
- 未做 `RegionRefV2` 消费端（resolver/selector）接线；本切片只暴露 output。
- 未做性能/大 loop 测试；未做跨仓 artifact 冒烟。
- 不宣称 C3/C13/Region/共享顶点完成、不宣称 1:1、不宣称 Gate/Stage 变化。
- CCB 未签收 1.90.0 scope 扩大；无 commit/push/release。

---

## 7. 变更文件

Public：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （DTO + 方法声明 + 头注）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （strict response parser/validator + reason 词表）
- `luban-cad/packages/shared/src/rpc/sketch-v2-rpc.test.ts`（C3 用例组）
- `luban-cad/packages/shared/src/index.ts`（新增类型/校验导出）
- `docs/architecture/contract-freeze.json`
- `docs/architecture/rpc-validator-freeze.json`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（1.90 列车 C3 条目/哈希）
- `docs/architecture/C3-V2-OUTPUT-READ-RPC-EVIDENCE-2026-12-09.md`（本文）

Private（modeling-server，相对路径）：

- `src/feature/SketchV2OutputRpc.ts`（新增：env 门/严格 stored-record 读/
  reason 映射/disabled envelope）
- `src/feature/FeatureRpcImpl.ts`（`outputRpc` seam、`getSketchV2Output`
  handler、`assertSketchV2OutputRpcHandlers`、注册）
- `src/feature/FeatureRpcImpl.sketchV2Output.test.ts`（新增 12 用例）
- `src/config.ts`（`SKETCH_V2_OUTPUT_RPC=off|on` 启动校验）
- `src/authz/pepCoverage.ts`（`feature.read` 绑定）
- `scripts/run-c13-conic-real-stack.mts`（C3 checks：missing/under/stale/ready/
  Region/零写/幂等/cold reopen/off 负例；interfaceVersion 1.90.0）
- `docs/canary/c13-conic-20261209/harness/stack.mjs`
  （test-only `SKETCH_V2_OUTPUT_RPC`/`C13_OUTPUT_RPC` 开关与 evidence flags）

未修改：`docs/README.md`、V2 执行计划、K10 文件、output 生成/求解/迁移实现、
legacy sketch RPC。
