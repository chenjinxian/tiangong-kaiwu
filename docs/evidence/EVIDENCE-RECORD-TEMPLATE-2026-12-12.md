# 证据记录模板（E0–E3，2026-12-12）

> **状态：Proposed 模板；不是证据、不是验收记录、不是 PASS/FAIL 结论。**
>
> 本文件只定义记录结构，供 Q-001/Q-006 与后续 E0–E3 证据登记使用。
> 模板中的 `<...>` 均为待填占位，**不得预填 PASS、不得伪造 commit/hash、
> 不得把模板当证据**。E4（工业/发布）不在本模板范围。
>
> 依据：`docs/DEVELOPMENT-RULES.md`、`docs/CLAUDE.md` 与能力/证据规则；
> 真栈执行见 `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md`。

---

## 1. 使用规则

1. **一条记录一个证据单元**：一个 task/场景/命令/结果一个 `evidenceId`；
   不得用一条记录覆盖多个不相关断言。
2. **E0/E1/E2/E3 分级**：
   - E0：纯函数/契约/解析器/单元；
   - E1：组件边界/StandaloneDb/契约冻结/生成物校验；
   - E2：真实服务/iModel/IPC/native 的隔离真栈；
   - E3：真实 UI/Agent/MCP 端到端。
   E1 不能替代 E2/E3；jsdom/mock/StandaloneDb 不能替代 E2/E3。
3. **E2/E3 独立性**：执行者为 Q1 或 Owner 指定的独立 runner（不得是实现
   该能力的 Owner）；签收者为 QA/Q1。实现 Owner 只能提供本地开发证据，
   **不能自证 E2/E3**。
4. **只记事实**：命令、测试 ID、日志、截图、trace、时间、环境、commit、
   hash、digest 必须可复核；事后补写或与 commit 不符视为无效。
5. **红即红**：失败/跳过/阻塞必须登记 `redTestIds` 与原因；不得用 skip/
   重跑/放宽断言把门变绿；不得写“基本通过”。
6. **公共/私有边界**：公共仓记录只写类别级/脱敏事实；私有源码路径、
   native 构建证据、密钥、客户数据不得写入公共仓。需要时写
   `privateEvidenceRef`（受控区 ID），不写路径。
7. **append-only**：已登记记录不覆盖；更正以新 `evidenceId` + `supersedes`
   追加。
8. **模板非证据**：空白模板、占位符、示例不算证据；只有实际执行并签收的
   记录才可能成为证据。

---

## 2. 必填字段（所有级别）

| 字段 | 必填 | 说明 |
|---|---|---|
| `evidenceId` | 是 | 全局唯一，建议 `E<level>-<YYYY-MM-DD>-<NNNN>`，如 `E2-2026-12-12-0001` |
| `level` | 是 | `E0` / `E1` / `E2` / `E3`（E4 不在本模板） |
| `taskId` | 是 | WBS 细任务 ID（如 `B-001`、`C-003b`、`Q-006`） |
| `capabilityId` | 条件 | CAPABILITY-LEDGER / C-C0 / C-002 行 ID；无对应行写 `not-yet-in-ledger` |
| `claim` | 是 | 本记录要证明的最小断言（一句，可证伪） |
| `repo` / `package` | 是 | 仓与包/模块（公共仓相对名；私有仓只写角色名） |
| `commitSha` | 是 | 被测源码完整 40 位 commit；文档证据写文档所在 commit |
| `worktreeDirty` | 是 | `true`/`false`；dirty 时附 `dirtyEntries`，且**不得**作为 supported 证据 |
| `bundleHash` | E1/E2/E3 是 | `docs/contracts/contract-bundle.json` SHA-256；附 bundle `source.commit`/`source.dirty`/RPC `interfaceVersion` |
| `freezeHashes` | E1/E2/E3 是 | `contract-freeze.json`、`modeling-contract-freeze.json`、`rpc-validator-freeze.json` 的 SHA-256（适用的） |
| `interfaceVersion` | 是 | RPC/IPC/schema 版本（如 `1.92.0` / `LUBAN_IPC_INTERFACE_VERSION`）；不适用写 `n/a` |
| `nativeAddonDigest` | 条件 | native 相关必填：addon SHA-256 + `interfaceVersion/opCount` + 握手结果；非 native 写 `not-applicable` |
| `environment` | 是 | OS/架构/浏览器/镜像 digest/Node 版本等 |
| `composeProject` | E2/E3 是 | 隔离 compose project 名（不得是 `tiangong-kaiwu` 主栈） |
| `ports` | E2/E3 是 | 实际使用端口；须与 `docs/PORTS.md`/隔离登记一致 |
| `volumes` / `seed` | E2/E3 是 | 独立数据卷与固定 seed；不共享 user/briefcase |
| `workers` | E2/E3 是 | 必须为 `1`；Playwright 还需 `retries=0`、`fullyParallel=false` |
| `artifactMode` | 条件 | editor/backend/native/web 变更时的产物模式、产物 commit/digest/provenance |
| `commands` | 是 | 实际执行命令（逐字；多命令按顺序） |
| `testIds` | 是 | spec/测试用例 ID（如 `e2e/xxx.spec.ts::T1`） |
| `redTestIds` | 是 | 失败/跳过/阻塞测试 ID；无则显式 `none`；不得留空 |
| `logs` / `screenshots` / `trace` | 是 | 证据路径（公共仓只写类别/相对路径/受控区 ID） |
| `result` | 是 | `PASS` / `FAIL` / `BLOCKED`；不得写“基本通过” |
| `timestamp` | 是 | 开始/结束时间（ISO 8601，含时区） |
| `runner` / `signer` | 是 | 独立 runner 与 QA 签收人（角色+姓名/ID） |
| `isolation` | E2/E3 是 | 隔离栈说明：独立 project/端口/卷/seed/Azurite endpoint |
| `networkPolicy` | E2/E3 是 | 是否访问外网/真实 Hub/Onshape；不得用 mock 冒充 |
| `publicPrivate` | 是 | `public-redacted` / `private-controlled`；附脱敏说明 |
| `limitations` | 是 | 本证据不能证明什么；已知红/阻塞/未覆盖 |
| `reproduce` | 是 | 复现步骤/seed/时间窗；不得依赖未固定产物 |

---

## 3. 条件/扩展字段

| 字段 | 何时使用 | 说明 |
|---|---|---|
| `supersedes` | 更正旧记录 | 旧 `evidenceId`；旧记录保留 |
| `privateEvidenceRef` | 私有证据 | 受控区引用 ID；不写路径/源码 |
| `dataFixture` | 旧库/迁移 | fixture ID、schema 版本、校验和；无迁移写 `none` |
| `schemaVersion` | schema/模型 | iModel schema/BIS/params schema 版本 |
| `capabilityStatusBefore/After` | 能力账本变更 | 只能按证据支持的状态；无变更写 `unchanged` |
| `defaultFlags` | 默认值相关 | 明确 default off/on；不得用“已实现”代替“已启用” |
| `redaction` | 日志/截图 | 脱敏方法（用户/租户/路径/密钥）；未脱敏不得入公共仓 |
| `expected` / `actual` | 行为/几何断言 | 数值、容差、单位、质心/体积/拓扑计数 |
| `kernelHandshake` | native | interfaceVersion/opCount/exact match/失败码 |
| `uiArtifacts` | E3 | 截图、视频、trace、浏览器版本、视口 |
| `signature` | 签收 | 签收方式/时间/哈希链；不得代签 |

---

## 4. 记录骨架（YAML）

```yaml
evidenceId: E<level>-<YYYY-MM-DD>-<NNNN>
level: E0 | E1 | E2 | E3
taskId: <B-xxx/C-xxx/N-xxx/NS-xxx/Q-xxx>
capabilityId: <ledger/C-C0/C-002 row | not-yet-in-ledger>
claim: "<one falsifiable sentence>"
repo: <repo-name>
package: <package/module>
commitSha: <40-hex>
worktreeDirty: false
dirtyEntries: []
bundleHash: "sha256:<64-hex>"
bundleSource:
  commit: <40-hex | n/a>
  dirty: <true|false>
  rpcInterfaceVersion: <x.y.z | n/a>
freezeHashes:
  contractFreeze: "sha256:<64-hex | n/a>"
  modelingFreeze: "sha256:<64-hex | n/a>"
  rpcValidatorFreeze: "sha256:<64-hex | n/a>"
interfaceVersion: <rpc/ipc/schema version | n/a>
nativeAddonDigest: <sha256:<64-hex> + interfaceVersion/opCount | not-applicable>
environment:
  os: <Windows/Linux ...>
  arch: <x64/arm64>
  runtime: <Node/Electron version>
  browser: <Playwright browser/version | n/a>
  imageDigests: [<image@sha256:...>]  # 适用的
composeProject: <isolated-project-name>
ports: [<host-port:service>]
volumes: [<project-scoped-volume>]
seed: <seed-id/user/briefcase>
workers: 1
retries: 0
fullyParallel: false
artifactMode:
  enabled: <true|false>
  artifactCommit: <40-hex | n/a>
  artifactDigest: <sha256 | n/a>
  provenance: <ref | n/a>
commands:
  - <exact command>
testIds: [<spec/test id>]
redTestIds: [none]
logs: [<redacted path/ref>]
screenshots: [<redacted path/ref>]
trace: [<redacted path/ref>]
result: PASS | FAIL | BLOCKED
timestamp:
  start: <ISO-8601>
  end: <ISO-8601>
runner: <role/name>
signer: <QA/Q1 role/name>
isolation: "<project/ports/volumes/seed/Azurite endpoint>"
networkPolicy: "<no external network | explicit ...>"
publicPrivate: public-redacted | private-controlled
redaction: "<method | none>"
dataFixture: <fixture id/schema/checksum | none>
expected: "<expected>"
actual: "<actual>"
limitations: "<what this does not prove; known red/blockers>"
reproduce: "<steps/seed/time window>"
signature: "<sign-off method/time/hash chain>"
```

---

## 5. 记录表（可复制到登记簿）

| 字段 | 值 |
|---|---|
| evidenceId | |
| level | |
| taskId / capabilityId | |
| claim | |
| repo / package | |
| commitSha / dirty | |
| bundleHash / source | |
| freeze hashes / interfaceVersion | |
| nativeAddonDigest | |
| environment | |
| composeProject / ports / volumes / seed | |
| workers / retries / fullyParallel | |
| artifactMode | |
| commands | |
| testIds | |
| redTestIds | |
| logs / screenshots / trace | |
| expected / actual | |
| result | |
| timestamp | |
| runner / signer | |
| isolation / networkPolicy | |
| publicPrivate / redaction | |
| limitations | |
| reproduce | |
| signature | |

---

## 6. 证据 ID 与登记规则

- 建议格式：`E0|E1|E2|E3-YYYY-MM-DD-NNNN`；同一天按登记顺序递增。
- `evidenceId` 一旦登记不得复用/改写；更正用新 ID + `supersedes`。
- 每条记录附 `recordHash`（记录规范化 JSON 的 SHA-256）与 `prevRecordHash`，
  形成 append-only 链；哈希算法/规范化规则由 Q1 登记。
- `result=FAIL/BLOCKED` 必须附红测试 ID、错误码/日志与阻塞原因；不得隐藏。
- 证据目录/登记簿的公共视图只放脱敏字段；受控字段放私有证据区。
- 任何“supported/full”声明必须能追溯到一条已签收的 E2/E3 记录；E0/E1
  只能支撑契约/组件级结论。

---

## 7. 执行与签收（E2/E3）

- **执行者**：Q1 或 Owner 指定的独立 runner；不得是实现该能力的 Owner。
- **签收者**：QA/Q1；签收状态 `PASS`/`FAIL`/`BLOCKED`。
- **不可自证**：实现 Owner 的本地日志/截图只能作为开发证据，不能替代
  E2/E3。
- **不可伪造**：commit/hash/digest/日志/trace 必须与执行时点一致；事后
  补写视为无效。
- **红测试**：失败/跳过/阻塞必须登记；不得用 skip 或改断言让门变绿。
- **隔离**：E2/E3 必须在独立 compose project/端口/卷/seed 中执行；
  `workers=1`、`retries=0`；不共享 user/briefcase；显式 Azurite endpoint。

---

## 8. 公共/私有边界

| 内容 | 公共仓 `docs/evidence/` | 私有受控区 |
|---|---|---|
| commit/hash/bundle/版本 | 可（脱敏） | 可 |
| 命令/测试 ID/结果 | 可（脱敏） | 可 |
| 日志/trace/截图 | 仅脱敏类别/相对路径/受控区 ID | 原始文件 |
| 私有源码路径/native 构建证据 | **禁止** | 可 |
| 密钥/租户/用户/客户数据 | **禁止** | 仅受控最小化 |
| ACIS/native 逐符号/许可细节 | 按公开边界；默认不写 | 可 |

> 公共仓记录不得出现私有仓绝对路径、私有源码、native 构建证据、密钥或
> 客户数据；需要引用时写 `privateEvidenceRef`。

---

## 9. 示例骨架（占位，不是结果）

```yaml
# 示例：E2 隔离真栈记录骨架；所有 <...> 必须由实际执行填写。
evidenceId: E2-<YYYY-MM-DD>-<NNNN>
level: E2
taskId: <task>
capabilityId: <row | not-yet-in-ledger>
claim: "<scenario assertion>"
repo: <repo>
package: <package>
commitSha: <40-hex>
worktreeDirty: false
bundleHash: "sha256:<64-hex>"
freezeHashes:
  contractFreeze: "sha256:<64-hex>"
  modelingFreeze: "sha256:<64-hex>"
  rpcValidatorFreeze: "sha256:<64-hex>"
interfaceVersion: <x.y.z>
nativeAddonDigest: <sha256:... + interfaceVersion/opCount | not-applicable>
environment: {os: <...>, arch: <...>, runtime: <...>, browser: <...>, imageDigests: [<...>]}
composeProject: <isolated-project>
ports: [<...>]
volumes: [<...>]
seed: <seed>
workers: 1
retries: 0
fullyParallel: false
artifactMode: {enabled: <true|false>, artifactCommit: <...>, artifactDigest: <...>, provenance: <...>}
commands: ["<command>"]
testIds: ["<spec::case>"]
redTestIds: [none]
logs: ["<redacted-ref>"]
screenshots: ["<redacted-ref>"]
trace: ["<redacted-ref>"]
result: <PASS|FAIL|BLOCKED>   # 不得预填
timestamp: {start: "<ISO-8601>", end: "<ISO-8601>"}
runner: <independent-runner>
signer: <QA>
isolation: "<project/ports/volumes/seed/Azurite endpoint>"
networkPolicy: "<...>"
publicPrivate: public-redacted
limitations: "<...>"
reproduce: "<...>"
signature: "<...>"
```

```yaml
# 示例：E3 UI 记录骨架（Playwright）；仍为占位。
level: E3
composeProject: <isolated-project>
workers: 1
retries: 0
fullyParallel: false
testIds: ["e2e/<spec>.spec.ts::<test>"]
screenshots: ["<redacted-ref>"]
trace: ["<redacted-ref>"]
result: <PASS|FAIL|BLOCKED>
```

---

## 10. 不宣称

- 本文件是模板，不是证据；未执行任何测试/真栈/E2/E3。
- 不宣称任何字段值已采集、任何结果为 PASS、任何能力 supported/full。
- 不改变 Gate/Stage/Release/能力账本/产品默认。
- 未修改产品代码；未 commit/push。
