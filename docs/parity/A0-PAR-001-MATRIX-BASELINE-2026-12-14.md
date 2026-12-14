# PAR-001 矩阵基线与行处置登记（C0 147 / C002 48）

> 日期：2026-12-14
> 槽位：A0（治理 / 接口 / 许可 / 人员）
> 状态：**A0 工程侧交付（E0）；规划处置登记；非证据、非 `supported`、非批准、非冻结、非发布**
> 关联 taskId：PAR-001（`phase1-task-registry.json`，`phase1Status:"listed"`，证据等级 E0）
> 证据等级：E0（文档/登记；未执行测试、构建、真栈或 live 采集）
> 生成物：本文件 + [`a0-par-001-row-disposition-register-2026-12-14.json`](./a0-par-001-row-disposition-register-2026-12-14.json)

本文件只做矩阵基线、口径与逐行处置登记。它**不**修改
`C0-CAPABILITY-TRACEABILITY-MATRIX.md` / `.json`、`C002-ASSEMBLY-CAPABILITY-MATRIX.md` /
`.json`、能力账本、`feature-manifest-overlay.json` 或任何生成器，也**不**把
`covered` 升级为证据或能力完成。

## 1. 基线事实（只读，2026-12-14 树内）

| 事实 | 值 | 来源 |
|---|---|---|
| C-C0 总行 | **147** | `docs/parity/c0-capability-traceability-matrix.json` `summary.total` |
| C-C0 registry 行 | **126**（S1 23 + S2 26 + F1 33 + F2 18 + F3 22 + X 4） | 同上 `summary.registryRows`，逐行 `family` 复算 |
| C-C0 非 registry 行 | **21**（TREE 2 + EDIT 4 + CONFIG 2 + RENDER 2 + CONTEXT 1 + MBD 3 + ASM 4 + OTHER 3） | 同上，逐行 `family` 复算 |
| C-C0 scope | covered **141** / gap **0** / excluded **4** / deferred **1** / out-of-scope **1** | 同上 `summary` 与逐行 `scope` 复算 |
| C-002 总行 | **48** | `docs/parity/c002-assembly-capability-matrix.json` `summary.total` |
| C-002 scope | covered **41** / gap **0** / excluded **3** / out-of-scope **4** | 同上 `summary` 与逐行 `scope` 复算 |
| catalog-only 行 | **120** | `docs/architecture/AIRR-VOLUME-INDEX-2026-12-12.md` §0.2/§0.3 |
| detailed 行 | **27**（S1 23 + `Sketch/rectangle` + `PartStudio/extrude` + `FT-READ`/`FT-EDIT`） | 同上 §0.3/§0.4 |
| 120 + 27 | **147**（逐 ID 对账） | 同上 §0.3 |
| AIRR 卷 | **11 份 Draft / Proposed**（120 项） | 同索引 §1；`docs/architecture/AIRR-VOLUME-*-2026-12-12.md` |
| 能力 `supported`/`full` 行 | **0**（本任务不新增） | 能力账本 `full=0`；`docs/parity/README.md` |
| C-C0 JSON `generatedAt` | `2026-12-11T16:19:23.126Z` | 树内生成物，本任务未重新生成 |
| C-002 JSON `generatedAt` | `2026-12-11T15:24:46.510Z` | 树内生成物，本任务未重新生成 |

> 11 份 AIRR 卷是 **Owner 文档/方向批准（2026-12-12 第二轮）的草案**，不是逐项
> AIRR 正式批准、不是 CCB/ARB 会签、不是证据、不是实现（见
> `docs/architecture/OWNER-APPROVAL-2026-12-12.md` 与卷索引 §3）。矩阵中的
> `covered` 始终只是**规划覆盖/任务映射**。

## 2. 口径规则

1. **`covered` ≠ 证据 ≠ `supported`。** C-C0/C-002 的 scope 是规划覆盖；没有任何
   行因本登记升级为 `supported`/`full`/“已实现”。对外只能引用矩阵原文的 scope
   与本文件的 disposition。
2. **处置（disposition）只取矩阵 `scope`。** C-C0 的 6 个非 covered 行 =
   excluded 4 + deferred 1 + out-of-scope 1；C-002 的 7 个非 covered 行 =
   excluded 3 + out-of-scope 4。**排除项计数不得漂移**；变更须走矩阵官方生成器
   并在本文件/JSON 显式记录。
3. **owner = 主槽/包，不写人名。** 逐行 owner 由矩阵自身的 `tasks`
   （C-C0：`contract/kernel/backend/ui/solver/fine`；C-002：同名扁平字段）映射到
   `phase1-task-registry.json` 的 `packageNormalized`；主 owner 优先级为
   **backend > ui > kernel > contract > fine**。无任何任务映射的 3 个 Disposition
   行（`DRAWING`/`FEATURESCRIPT`/`PDM-RELEASE`）由 **PAR-C1（A0）** 登记，重开时
   由 Owner 指定产品包。`package → primarySlot` 映射见登记 JSON `packageSlots`。
4. **证据目标 = 等级 + 路径/命令。** 每条行的 `evidenceTarget{level,pathOrCommand}`
   必须非空；允许 TBD，但字段不得省略。catalog-only 行的等级写“E0（当前）→E4
   （目标）”；detailed 行写“E0/E1（AIRR 草案；未执行）”；Disposition 行写
   “E0（Disposition）”。
5. **120 项必须标“需完整 AIRR”。** 逐行 `airrStatus:"catalog-only-需完整 AIRR"`；
   27 项 detailed 标 `airrStatus:"detailed"`。**草案 ≠ 逐项批准**；开工前仍须按
   `docs/architecture/AIRR-TEMPLATE.md` 完成独立完整 AIRR 并获批准。
6. **状态词表不新造。** 能力状态与升降级口径只引用
   `docs/parity/STATUS-DEFINITIONS.md`；本文件不使用 `supported`/`full` 等完成词。

## 3. 行处置登记（JSON）

- 文件：[`a0-par-001-row-disposition-register-2026-12-14.json`](./a0-par-001-row-disposition-register-2026-12-14.json)
- `schemaVersion`：`a0-par-001-row-disposition/1`
- 生成方式：一次性脚本在仓外（A0 工作区）读取 C0/C002/registry JSON 只读生成；
  未改矩阵、账本、overlay、生成器；未跑 git。
- 每行字段：`matrix | rowId | group | name | scope | disposition | primaryOwner |
  owners[] | evidenceTarget{level,pathOrCommand} | airrStatus | exclusionCode | note`。
  `group` 对 C0 是 family、对 C002 是 section。

### 3.1 计数校验

| 校验项 | 期望 | 实际 |
|---|---:|---:|
| 总行数 | 195（147 + 48） | **195** |
| C0 行 | 147 | **147** |
| C002 行 | 48 | **48** |
| `matrix:rowId` 唯一 | 195 | **195** |
| 跨矩阵同名 rowId | 允许（去重后 193） | **193**；同名 `ASM-BOM`、`ASM-INTERFERENCE` |
| C0 covered / excluded / deferred / out-of-scope | 141 / 4 / 1 / 1 | **141 / 4 / 1 / 1** |
| C002 covered / excluded / out-of-scope | 41 / 3 / 4 | **41 / 3 / 4** |
| C0 catalog-only / detailed | 120 / 27 | **120 / 27** |
| C0 非 covered（排除+延后+超范围） | 6 | **6** |
| C002 非 covered | 7 | **7** |
| 空 owner / 空证据目标 | 0 | **0** |

### 3.2 owner 与证据目标分布

- C0 147 行主 owner 分布（按 JSON `primaryOwner` 复算）：`B-C5` 54（S1 23 + S2 26 +
  F1 2 + X 3）、`B-C4` 43（F2 18 + F3 22 + MBD 3）、`B-C2` 15、`B-C3` 13、
  `B-C8` 5（EDIT 4 + F1 1）、`B-C10` 4（CONFIG 2 + CONTEXT 1 + F1 1）、`B-C6` 4（ASM）、
  `PAR-C1` 3（OTHER）、`B-C9` 2（RENDER 1 + F1 1）、`B-C1a` 2（TREE）、`B-C1` 1（X）、
  `C-C7` 1（RENDER）。F1 行的 `owners[]` 含 `B-C2`/`B-C3`/`B-C5`/`B-C8`/`B-C9`/`B-C10`
  等；contract 包 `C-C1`/`C-C1a`、kernel 包 `N-C2`/`N-C3`/`N-C4`、solver 包 `N-C6`、
  UI 包 `C-C3`/`C-C4`/`C-C5` 等进入 `owners[]`。逐行以 JSON 与 `owners[]` 为准（本文不逐一列举）。
- C002 48 行主 owner：covered 41 行中 `B-C6` 38、`B-C10` 3（`ASM-CONTEXT-PS`/
  `ASM-VARTABLE`/`ASM-CONFIG`）；excluded 3 + out-of-scope 4 共 7 行无 backend/ui 映射，
  按 contract `C-C1` 登记。逐行以 JSON 为准。
- catalog-only 120 行：114 covered 行证据目标指向 11 份 AIRR 卷草案（按
  `AIRR-VOLUME-INDEX` 的卷/段划分）；6 Disposition 行（excluded 4 + deferred 1 +
  out-of-scope 1）指向 `AIRR-VOLUME-INDEX` §2；detailed 27 行指向三份首切片 AIRR 草案。
- C002 48 行：41 covered 行指向 C002 矩阵；其中另注 P-14 细任务计划（源文件不在当前树；
  规划；未执行）；7 非 covered 行（excluded 3 + out-of-scope 4）指向 C002 矩阵
  （D14/D2 处置记录）。

### 3.3 派生规则的可复核性

| 判定 | 规则 | 复核结果 |
|---|---|---|
| detailed 27 | S1 23 + rectangle + extrude + FT-READ/FT-EDIT | 27 |
| catalog-only 120 | C0 147 − detailed 27 | 120 |
| 卷覆盖 120 | S2 25 + F1 32 + F2 18 + F3 22 + X 4 + 非 registry EDIT/CONFIG/RENDER 8 + CONTEXT/MBD/ASM/OTHER 11 | 120 |
| 6 Disposition | add_custom_features、flex_pcb_model、finish_flex_pcb_model、DRAWING、FEATURESCRIPT、PDM-RELEASE | 与卷索引 §2 一致 |

## 4. 基线冻结与变更规则

1. **ID 清单哈希（只读计算，2026-12-14）**：
   - C0 ID 清单 SHA-256（按 ID 字典序，`\n` 连接）：
     `83c3311877d615f169f2d040b6f1f46f42a3193fe7cec02f8ee9e406b5044bbc`
   - C002 ID 清单 SHA-256：
     `ed09a4686a75b4f9f1141a76c6f5467befa55571e5808e0a31d8e96f5fb1fe40`
   - 合并清单（`C0` 行 + C0 IDs + `C002` 行 + C002 IDs）SHA-256：
     `5a14fddedeaffd5fa2a1c580499422ceaed545e424a9fd8bd5397f3f655a6b0f`
   - 同时写入登记 JSON `sources.*.idsSha256` / `sources.combinedIdsSha256`。
2. **阻断规则**：C0/C002 行数、ID 集合、scope/disposition 计数或排除项（C0 6 /
   C002 7）任一变化，必须先在 PR/变更记录中显式说明原因、来源和影响，并**重新
   生成登记 JSON**；未解释的漂移视为 PAR-001 失败，不得用改文档数字的方式掩盖。
3. **只经官方生成器改矩阵**：C0/C002 只能由
   `scripts/parity/build-c0-traceability.mjs` /
   `scripts/parity/build-c002-assembly-traceability.mjs` 重建；本登记 JSON 不是
   这两者的输出，不得手改 C0/C002 或能力账本以“匹配”登记。
4. **登记 JSON 的再生成**：若矩阵 re-baseline，按本文件 §2 规则用同一脚本
   （仓外、只读输入）重新生成，核对 §3.1 计数后再更新本文件；变化须在 PR 记录
   `Refs: PAR-001`。
5. **不改生成物**：`capability-ledger.json`/`CAPABILITY-LEDGER.md`、overlay、
   `contract-freeze.json` 等均不在本任务修改范围。

## 5. 不宣称清单

- 不宣称任何行是证据、已验证、已实现、`supported` 或 `full`。
- 不宣称 11 份 AIRR 卷是逐项批准、CCB/ARB 会签、接口冻结或可开工凭据。
- 不宣称 `covered`/`gap 0` 是产品完成度；C0/C002 的 scope 只是规划覆盖。
- 不宣称排除项已获 Owner/CCB/ARB 逐项批准；重开仍需决策与完整 AIRR。
- 不宣称 C0/C002/账本已重新生成、发布或与代码一致；本任务未运行生成器/测试。
- 不宣称 147/48 的 owner 分配是组织人事决定；owner 只是主槽/包映射，不写人名。

## 6. 关联任务与验收对照（PAR-001）

| 验收点（registry） | 本文对应 | 结论 |
|---|---|---|
| 147/147 与 48/48 行均有 disposition/owner/证据目标 | §3、§3.1；JSON 195 行逐行字段；0 空值 | 已登记（E0）；3 个 Disposition 行 owner=PAR-C1（A0）登记 owner，重开指定产品包 |
| 不写 `supported` | §2.1、§5；JSON 不含 `supported` 状态 | 满足（只引用 scope/disposition） |
| 排除项不漂移 | §1、§2.2、§3.1；C0 6（4+1+1）、C002 7（3+4） | 满足（只读复算） |
| 120 项标“需完整 AIRR” | §2.5、§3.1；120 行 `catalog-only-需完整 AIRR` | 满足 |
| 仅文档；`covered` 不等于 `supported` | 全文与 §5 | 满足 |
