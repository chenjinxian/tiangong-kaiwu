# S2-02 多输出端口 schema 共享切片证据（2026-12-10）

> 状态：**Internal shared schema slice evidence；不是 RPC/产品接口、不是
> 多输出执行器/求值实现、不是 Split 双侧/Mirror new-body 垂直切片、不是
> Onshape 1:1、不是 Gate/release 证据。**
> 默认内部模块、**默认 off**（未接 RPC/执行器/能力开关），不导出到 frozen
> public modeling surface；未 commit/push。
> AIRR `AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08` 仍为 **Draft / Pending**；
> **D-R5（Ports/multi-output 范围）仍未决**。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release。

---

## 1. 实现

新增 internal shared 模块（均不在 `src/modeling/index.ts` 导出）：

- `luban-cad/packages/shared/src/modeling/history-ports.ts`
  - `HISTORY_MULTI_OUTPUT_PORTS_SCHEMA_VERSION = 'map-history-multi-output-ports/1'`。
  - 复用 S2-01 `HistoryTreeRowV1`/`HistoryPortV1` 与 canonical `HistoryRow`；
    owner/kind/revision 精确匹配、每 output 恰一 port、全树单生产者仍由
    S2-01/canonical 校验承担，无第二套端口/输出/历史权威。
  - **单输出行**：唯一 port 必须 `role:"main"`（保持 S2-01 行为）。
  - **多输出行**：必须显式给出全部 port（不隐式合成）；每个 `row.outputs[]`
    恰对应一个 port，不得缺少/多余/重复；至多一个 `main`；其余必须
    `additional`。**允许零个 `main`**（D-R5 未决，强制 main 会预判 Split/
    Mirror 语义）；`main` 角色仍可使用 canonical output portId（如 `body`），
    与 S2-01 `mainPortFromSingleOutput` 一致。
  - **portId 语法/保留字**：非空、≤64 字符、禁止空白/C0/C1 控制字符、禁止
    `__proto__`/`constructor`/`prototype`、禁止裸数字下标（身份稳定、非数组
    位置）；保留字 `main` 仅允许 `role:"main"`。
  - **确定性顺序**：canonical port 顺序 = `row.outputs` 顺序。builder 无论
    spec 顺序如何都按 `row.outputs` 输出；严格校验要求
    `ports[i].portId === row.outputs[i].portId`。
  - 纯函数、无时间/随机、无输入 mutation；返回新解析对象。
  - 失败形状与 S2-01 一致：`{ok:false, code, diagnostics:[{code,message,path}]}`。
- `luban-cad/packages/shared/src/modeling/history-ports.test.ts`（22 tests）。
- `luban-cad/packages/shared/tsconfig.test.json`：新增该测试到测试类型检查
  范围（一行 include）。

### 1.1 稳定错误码

新增（S2-02 schema 族）：

| code | 含义 |
|---|---|
| `history-schema/multi-output-requires-explicit-ports` | builder 未提供显式 spec 数组，或行有 outputs 但 spec 为空；禁止合成 |
| `history-schema/port-role-conflict` | 保留 portId `main` 用于非 `main` 角色 |
| `history-schema/invalid-port-id` | portId 语法/长度/空白/控制字符/原型键/裸数字下标非法 |
| `history-schema/port-order-mismatch` | 多输出 ports 未按 `row.outputs` 顺序 |

复用（不新增第二族）：`history-schema/port-output-mismatch`（缺/多 port）、
`history-schema/duplicate-port`（重复 spec/port）、
`history-schema/multiple-main-ports`、`history-schema/single-output-requires-main`、
`history-schema/invalid-port`、`history-schema/invalid-cardinality`、
`history-schema/port-owner-mismatch`、`history-schema/port-kind-mismatch`、
`history-schema/port-revision-mismatch`、`history-schema/duplicate-port-producer`
及 canonical `history/*` 跨行错误码。

### 1.2 Helper / API（内部，未导出）

- `parseHistoryPortIdV1(value, path?)`
- `parseHistoryMultiOutputPortSpecV1(value, path?)`（只接受
  `{portId, role, cardinality?}`；spec 不能自带 revision/kind/owner）
- `buildMultiOutputPortsV1(row, specs, path?)`
- `parseMultiOutputHistoryTreeRowV1` / `validateMultiOutputHistoryTreeRowV1`
- `parseMultiOutputHistoryTreeV1` / `validateMultiOutputHistoryTreeV1`

## 2. 测试与验证（真实结果）

- 新 suite：**22/22 PASS**（`history-ports.test.ts`）。
- S2-01 回归：`history-schema.test.ts` **32/32 PASS**；两者合计 **54/54 PASS**。
- shared 全量：**62 files / 2195 tests PASS**（`pnpm --filter @luban-cad/shared run test`，
  含 `tsc -p tsconfig.test.json`）。
- shared build：**PASS**（`tsc`）。
- 新文件 scoped eslint：**PASS**（未跑/未宣称全仓 lint 无既存无关错误）。
- 覆盖：2/3 输出合法、缺/多/重复 port、两个 main、main 缺失（允许并经
  S2-01 回归确认）、`main` 保留字与 additional 冲突、非法 portId（空/超长/
  空白/控制字符/原型键/裸数字）、kind/revision/owner mismatch、确定性顺序
  （spec 乱序 → canonical；ports 乱序 → `port-order-mismatch`）、全树重复
  producer、无 mutation、S2-01 行为不变、deferred row kind 仍 fail-closed。

## 3. 冻结确认（未 `--update`）

| 检查 | 结果 |
|---|---|
| `node scripts/check-contract-freeze.mjs` | PASS：Feature RPC 1.90.0（sha256:e6d77fd4…）、LubanRpc 1.1.0（sha256:f0992a0c…） |
| `node scripts/check-modeling-freeze.mjs` | PASS：modeling-contract/1 + **35 modules**（sha256:648504af…）；新模块不在导出图/冻结表面 |
| `node scripts/check-rpc-validator-freeze.mjs` | PASS（sha256:36b7feb8…） |
| `node scripts/check-contract-bundle.mjs --mode ci` | PASS；仅 `WARN source.dirty=true`（工作树未提交，release mode 会拒绝；本切片不发布） |

未改 `src/modeling/index.ts`、`interfaceVersion`、RPC、backend/web/viewer、
BIS/schema 迁移或能力账本总表。

## 4. 仍开放 / 阻塞

- **D-R5 未决**：Split 双侧 / Mirror new-body 的具体输出语义与端口角色；
  本切片刻意不实现（无 Split/Mirror 专用代码）。
- 多输出求值/执行器/per-port cache/写回；BIS/iModel 持久化与迁移；旧数据
  批量改写。
- S2-03 insert/delete/reorder/rollback/Final/paused；S2-04 suppression/fault/
  pending；S2-05 preview/commit plan；S2-06 undo 组/opId/receipts。
- RPC/UI/viewer/web、能力翻转、`interfaceVersion` bump 与 CCB 配对发布。
- StandaloneDb/真栈 e2e、Onshape live 1:1（W0-B P1A / W0-C 仍 not-collected）。
- 任何未来把该内部模块提升为导出/RPC 的决定都需要批准的 AIRR/ADR + CCB。

## 5. 不宣称

- 不宣称 S2-02 完成、AIRR 批准、D-R5 已决、Split/Mirror 多输出可用、历史
  编辑/多输出产品行为、P1-A/Phase 1/Onshape 1:1、Gate/Stage/release。
- 不宣称全树多输出执行或持久化已验证；本证据只覆盖 shared 内部纯 schema。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。
