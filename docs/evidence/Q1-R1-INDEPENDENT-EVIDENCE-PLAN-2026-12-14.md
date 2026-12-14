# Q1 R1-2 / R1-3 / R1-4 独立证据计划（第一交付第 2 项，E0 草案，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；独立证据计划草案；全部为计划；当前未执行；不得写 PASS/计数；非签收/非批准/非发布**
> 挂靠：**第一交付第 2 项**（`docs/dispatch/2026-12-14/SLOT-Q1.md:35`「2. R1-2/R1-3/R1-4 独立证据计划：零写、StandaloneDb、X-41、失败负例。」）；**非独立 taskId，不占 Q1 的 18 任务计数**；挂靠 Q-001/Q-006、支持 X-009。
> 证据等级：E0（计划/规则文档；无执行证据；无 evidenceId）
> 配套：[`Q1-TEST-STRATEGY-2026-12-14.md`](./Q1-TEST-STRATEGY-2026-12-14.md)、[`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`](./Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)、[`q1-evidence-record.schema.json`](./q1-evidence-record.schema.json)、[`q1-evidence-ledger.json`](./q1-evidence-ledger.json)、[`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`](./Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md)、[`Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md`](./Q1-X-009-EVIDENCE-CI-GATE-REGISTER-2026-12-14.md)

本文件把 R1-2 / R1-3 / R1-4 三份 AIRR §7 的证据计划整理为一份 **Q1 独立证据要素清单**：零写
（过程/读/W-frames）、StandaloneDb/最小真栈 smoke、X-41 只读回归（含 `.bim` fixture 缺口）、失败负例与
稳定码、known-red、独立 runner/QA 签收、未执行字样与不宣称边界。**全部为计划；当前未执行，不得写 PASS/计数。**

---

## 1. 状态与范围

### 1.1 三份 AIRR 原文（逐字；全部为计划、未执行）

- `docs/architecture/AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:900`（逐字）：
  > 以下均为**计划**；当前未执行，不得写 PASS/计数。实现 PR 必须以真实命令输出为准。
- `docs/architecture/AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md:777`（逐字）：
  > 以下全部为**计划**；本 AIRR 未执行任何测试/构建/真栈。未执行必须写“未执行”，不得写 PASS。
- `docs/architecture/AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:953`（逐字）：
  > 以下均为**计划**；当前未执行（除 §2.4 的只读观察），不得写 PASS/计数。

### 1.2 前置（现状；未满足）

| 前置 | 现状 | 来源 |
|---|---|---|
| 三份 AIRR 批准状态 | 均 **Proposed / 未批准**（Owner/ARB/CCB 未签） | R1-2 文末 `:1049-1051`；R1-3 `:908-909`；R1-4 `:1130-1132`、`:1141-1142`；`R1-DECISION-STATUS-REGISTER-2026-12-14.md:42-44` |
| 决策状态 | **26 条全部待决**（D-R12-1..8、D-R13-1..8、D-R14-1..10） | `R1-DECISION-STATUS-REGISTER-2026-12-14.md:24-34` |
| 版本提案 | R1-2=1.96.0 / R1-3=1.97.0 / R1-4 不单独 bump；均未实施、未进矩阵、未冻结 | 同上 §6 `:108-126` |
| 实现状态 | 三切片**未实现**；仅有 AIRR 草案 | 同上 L24–34 |
| X-44（R1-3 D-R13-7 建议） | 未登记；`EXCEPTIONS.md` 最高 X-43；未登记前只能 strict-only | 同上 §7 `:130-139` |
| 1.92 回滚对 / 2.0 发布 | 不存在 | R1-3 `:825`；`S5-PREREQ-LEDGER-2026-12-13.md:44` |
| 独立 runner / 真栈资源 | **未排期** | registry Q-005 `:7021`、Q-007 `:7069`、X-009 `:6877` |

### 1.3 范围与挂靠

- **覆盖**：三切片各自的独立证据要素（零写、StandaloneDb/最小真栈 smoke、X-41、失败负例与稳定码、
  known-red、独立 runner/QA 签收、未执行字样、不宣称边界）与共用规则。
- **不覆盖/不做**：不执行任何测试/构建/StandaloneDb/真栈；不修改产品/shared/AIRR/模板/RUNBOOK/脚本/CI；
  不签发 evidenceId；不写日期/人名；不宣称 AIRR 批准或任何 PASS。
- **挂靠**：非独立 taskId；支持 Q-001（测试策略）、Q-006（证据登记规则）、X-009（跨仓证据/CI 门登记）。

---

## 2. 共用独立证据规则（适用于三切片）

| 要素 | 规则 | 来源 |
|---|---|---|
| 零写（过程/读/W-frames） | `n3b-zero-write` 方法学：WS frame 捕获（`luban-cad/apps/web/e2e/n3b-zero-write.spec.ts`，`WRITE_METHODS` 列表见 `:90-106`）；断言无写帧 + 事务/rebuild/revision 计数不变；失败/预览/幂等重放/读面均须零写、无 journal/undo frame、无 partial result | R1-3 §7 项 5 `:803-804`；RUNBOOK `:187-189`；`n3b-zero-write.spec.ts`（只读事实） |
| StandaloneDb / 真栈 | 按各切片 AIRR 规定：R1-2 **不需要** StandaloneDb→最小真栈 smoke；R1-3 私有 backend 配对类别级 StandaloneDb（不替代声明）；R1-4 默认 shared/生成物，触 RPC/GS 时最小真栈 smoke | R1-2 `:952-957`；R1-3 `:794-802`；R1-4 `:1031-1038` |
| X-41 旧文档只读回归 | X-41 旧文档只读：零 applyFeatureOp/save/push/undo 帧、Hub changeset 零增、不迁移、legacy 横幅/DTO、不降级；`.bim` legacy fixture 缺口如实登记 | R1-2 `:977`；R1-3 A7 `:68`、项 6 `:805-806`、known-red `:823`；R1-4 `:1050` |
| 失败负例与稳定码 | 每个负例断言稳定错误码/路径且零生成/零写入；不得新造未批准码；各切片具体码以其 AIRR 为准 | R1-4 `:1011`；R1-3 `:729-732`（新码当前不存在）；R1-2 §7.2 `:921-923` |
| known-red 显式 | known-red 登记不得隐藏；不得用局部 smoke 抹平；修复前不得宣称相关门绿 | R1-2 `:967-981`；R1-3 `:816-826`；R1-4 `:1039-1051` |
| 独立 runner / QA 签收 | 执行者为 Q1 或 Owner 指定的独立 runner（不得是实现 Owner）；签收者为 QA/Q1；子代理评审不替代人类签字；实现 Owner 不能自证 E2/E3 | 模板 `:24-26`、`:213-221`；R1-2 `:985-987`；R1-3 `:814-815`；R1-4 `:1056`；PROJECT-TEAM-ASSIGNMENT `:199`、`:226`、`:252`、`:292` |
| 未执行字样 | 未执行的测试/真栈必须写「未执行」，不得写 PASS，不得用条件句省略 | R1-2 `:900`、`:957`；R1-3 `:777`、`:800`；R1-4 `:953`、`:1035` |
| 证据登记 | 记录/台账按 Q-006 规则草案（`q1-evidence-record.schema.json` `status:"proposed"`；`q1-evidence-ledger.json` `entries:[]`）——当前**未签发任何 evidenceId** | `Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`；`q1-evidence-ledger.json` |
| 公开/私有边界 | 公共仓只写类别级/相对路径；不写私有源码路径、native 构建证据、密钥、客户数据；私有 backend 只写类别级 | 模板 `:31-33`、`:225-238`；R1-3 `:759-760`、`:771` |

---

## 3. R1-2（History / Command / Read）独立证据要素

> 依据：`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md`（Proposed/未批准）。

### 3.1 AIRR 原文要点

- §7 头 `:900`：「以下均为**计划**；当前未执行，不得写 PASS/计数。实现 PR 必须以真实命令输出为准。」
- §7.6 `:952-957`（逐字）：
  > - **R1-2 不需要 StandaloneDb**：不接 RPC handler、不写 BIS/iModel、不跑事务；
  >   shared 单元/契约 + web/backend 编译即可。
  > - **全量 E2/E3 留给 R2**（backend 持久化/命令/undo/cursor）与 **R3**（web 单读模型/UI）。
  >   R1-2 目标明确改变 `getHistoryTree` RPC 返回类型，因此实现 PR **必做最小真栈 smoke**
  >   （打开文档 + `getFeatureTree` 不变 + `getHistoryTree` canonical/legacy 判别 + 零写帧）；
  >   未执行必须写“未执行”并由 ARB 记录风险接受，不得写 PASS，也不得用条件句省略。
- §7.9 `:985-987`（逐字节选）：
  > - 未参与实现的评审子代理 + 人类包/模块 owner；跨仓/shared/契约变更需 A0/ARB 评审；
  > - 子代理评审不替代人类签字；证据由独立 runner/QA 执行；
  > - 未执行的测试/真栈写“未执行”。

### 3.2 零写（过程 / 读 / W-frames）

| 项 | AIRR 要求（摘要） | 出处 |
|---|---|---|
| §6.3 零写规则（R2 执行，契约须规定） | 以下必须**零写**、无 journal、无 undo group、无 stack、无 partial result：① 非法/未知 envelope、缺失 `commandId`/`idempotencyKey`/`base`；② 未知/缺失 `onMissingInput`、旧 `optional` 字段进入 canonical parser；③ 非法 `(rowId, portId)`、重复 port、多输出无显式 specs、两个 main；④ source row/port 不存在、forward/self/cycle、expectedKind/revision 不匹配、`sourceItem` 与 source port kind/owner 不匹配、region 缺 canonical `RegionRef`；⑤ 非 active 源被 active 消费、非 active 行暴露 valid output；⑥ `paramsRef` 缺失/digest 非法/locator 空/越界；⑦ stale base（revision/journalSeq/rowsHash 任一不匹配）或 cold/unavailable base；⑧ `expectedPlanDigest` 与重建 plan 不一致；⑨ 同 idempotencyKey 不同 payload（conflict）、同 key 同 payload 重放不写；⑩ 任何失败不得返回半棵树/半组 receipt | `:868-880` |
| §7.2 preview = commit（planDigest） | 同一 `FeatureCommand` 的 preview 与 commit 产出同一 `planDigest`；篡改 plan/digest → `history-preview/digest-mismatch` 零写；stale revision/journalSeq/rowsHash → `history-preview/stale-base` 零写；cold/unavailable base → `history-preview/cold-cache-unavailable` 零写；语义等价输入归一化后共享 digest | `:920-925` |
| §7.3 一个 undo | 一个成功 `FeatureCommand`（含 N intents）→ 恰好一个 `UndoGroup`、一个 session item；重试/重放不产生第二个 item；preview/cancel/no-op/internal/push/undo/redo 永不进组；undo newest-first；跨 session/租约不继承旧 stack；仍是纯 plan 测试；R2 再做真栈 undo | `:929-933` |
| §7.4 负例 / 零写 | 非法 ports/inputs 全清单（§6.3）；sketch/feature owner 混用、`SketchOutputRef` 旧形状进入 canonical、`featureId` 旧字段；`paramsRef` digest 不匹配、locator 越界；idempotency 冲突；同 key 重放；无部分结果（失败时 `rows=[]`/`plan=undefined`/`receipt=undefined`） | `:937-941` |

### 3.3 StandaloneDb / 最小真栈 smoke

- **R1-2 不需要 StandaloneDb**（`:952-953`）：不接 RPC handler、不写 BIS/iModel、不跑事务；shared 单元/契约 + web/backend 编译即可。
- 全量 E2/E3 留给 R2/R3（`:954`）。
- 因实现 PR 改变 `getHistoryTree` RPC 返回类型，**必做最小真栈 smoke**（`:954-957`）：打开文档 + `getFeatureTree` 不变 + `getHistoryTree` canonical/legacy 判别 + 零写帧。
- **未执行时**：写「未执行」并由 **ARB** 记录风险接受；不得写 PASS，不得用条件句省略（`:957`）。

### 3.4 X-41 只读回归

- `/1` 与 `/2` legacy fixture 解码到 `LegacyHistoryRow`，不改变旧 envelope 语义（`§7.5 :943-948`）；`legacy-history-read` golden 逐行解码（canonical/deferred 保持 canonical 类型，只有 legacy 行进 `legacyRows`；非法 legacy 数据 fail-closed）（`§7.1 :910-912`）。
- known-red：`X-41 检查入 .bim legacy fixture 缺口 | R1-3 补；不宣称完整回归`（`:977`）。
- 不改变产品 `getFeatureTree` 的 JSON 形状（`:948`）。

### 3.5 失败负例与稳定码

- 严格 parser（`§6.4 :882-887`）：own enumerable data property、拒绝未知键/legacy 键/原型键、拒绝非 canonical JSON（稀疏数组/undefined/非有限数）。
- 稳定码（§7.2，引用即 AIRR 原文）：`history-preview/digest-mismatch`、`history-preview/stale-base`、`history-preview/cold-cache-unavailable`（`:921-923`）。
- 负例断言零写且无 partial result：见 §3.2 §7.4（`:937-941`）；idempotency 冲突/同 key 重放（`:879`、`:940`）。
- 序列化兼容 golden：canonical `HistoryRow`/`OutputPort`/`InputEdge`/`FeatureCommand` golden JSON 逐字节稳定；`/1`、`/2` legacy fixture 解码；`OutputRevision` 数值域/wire string 规则与 `paramsDigest` 正则不变（`:943-948`）。

### 3.6 known-red（显式；`§7.8 :967-978`）

| 项 | 状态 |
|---|---|
| `HistoryRowV192`/`HistoryPortV192` 等重复形状 | 现存；R1-2 实现后移除，之前为 known-red |
| `feature-executor` 在 production barrel | 现存；R1-2 实现后移除 export |
| `getHistoryTree` default-off、web 仅诊断 | 现存；R2/R3 才切产品 |
| `getFeatureTree` 仍是产品树且决定只读 | 现存；R3/2.0 才替换 |
| native `Undo`/`Redo` 仍是产品 undo | 现存；R2/R3 才统一 |
| shared lint 8 个 main 既有错误 | 既有债务；本切片不得新增 |
| X-41 检查入 `.bim` legacy fixture 缺口 | R1-3 补；不宣称完整回归 |
| 1.96 工作树 train 未冻结/未发布；1.95 已发预览候选（1.93–1.95 已签 X-43） | 由 CCB 记录；不得把预览候选当工业冻结/生产发布 |

### 3.7 独立 runner / QA 签收与未执行

- 执行：Q1 或 Owner 指定的独立 runner；签收：QA/Q1；子代理评审不替代人类签字；未执行写「未执行」（`:985-987`）。
- 全量 E2/E3 留给 R2/R3；R1-2 仅最小真栈 smoke + shared 单元/契约（`:902-948`、`:952-957`）。
- 当前：无实现 PR、无执行、无 evidenceId、无签收。

### 3.8 R1-2 证据要素表（全部「未执行」）

| 要素 | 证据类型/等级（计划） | AIRR 出处 | 当前状态 |
|---|---|---|---|
| history-contract / history-ports / legacy-history-read / feature-command / command / history-undo-group | shared 单元/契约（E0/E1） | `:902-916` | **未执行** |
| preview=commit（planDigest、digest-mismatch/stale-base/cold-cache-unavailable 零写） | 纯 plan 单元（E0/E1） | `:918-925` | **未执行** |
| 一个 undo（UndoGroup/session item/重放） | 纯 plan 单元（E0/E1） | `:927-933` | **未执行** |
| 负例/零写（§6.3 全清单、无 partial result） | 单元/契约（E0/E1） | `:935-941` | **未执行** |
| 序列化兼容 golden | 单元/契约（E0/E1） | `:943-948` | **未执行** |
| 最小真栈 smoke（打开文档 + getFeatureTree 不变 + getHistoryTree canonical/legacy 判别 + 零写帧） | 真栈 smoke（按模板/隔离要求；非全量 E2/E3） | `:954-957` | **未执行**（未执行须写「未执行」并由 ARB 记录风险接受） |
| 构建/冻结/naming/OpenAPI | E1 静态（shared/web 编译、6 freeze、bundle、naming） | `:959-965` | **未执行** |
| 独立 runner/QA 签收、人类评审 | 过程门 | `:983-987` | **未排期/未签收** |

---

## 4. R1-3（Sketch 语义）独立证据要素

> 依据：`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md`（Proposed/未批准）。

### 4.1 验收表原文（逐字）

`AIRR-R1-3…:66`（A5）：

> | A5 | preview/幂等/undo/零写 | `previewSketchEdit` 零写、零 journal、不分配 stable ID；失败/解析拒绝/stale base/幂等重放零写；一次 edit 批次 = 一个 `FeatureCommand` = 一个 `EditTxn` = 一个 `UndoGroup`（设计+output+journal 原子同组；失败整体零写/回滚，无 partial）；同 `idempotencyKey` + 同 payload 返回原 receipt。 |

`AIRR-R1-3…:68`（A7）：

> | A7 | X-41 旧文档只读 | X-41 旧文档经只读路径打开：legacy 横幅/DTO；`getSketchDesign` 不降级；零 applyFeatureOp/save/push/undo 帧；Hub changeset 零增；不迁移。检查入 `.bim` fixture 若仍缺，登记缺口，不宣称完整回归。 |

`AIRR-R1-3…:70`（A9）：

> | A9 | 真栈 E2/E3 | 触碰 RPC/事务/草图语义，完成前必须真栈 E2/E3（至少：创建带平面/面 ref 的草图、编辑草图驱动下游重算、preview 零写、undo 一次、冷重开）。未执行写“未执行”，不得以局部 smoke 宣称全绿。 |

### 4.2 零写（过程 / 读 / W-frames）

| 项 | AIRR 要求（摘要） | 出处 |
|---|---|---|
| A5 preview/幂等/undo/零写 | preview 零写、零 journal、不分配 stable ID；失败/解析拒绝/stale base/幂等重放零写；一次 edit 批次 = 一个 FeatureCommand = 一个 EditTxn = 一个 UndoGroup；失败整体零写/回滚、无 partial；同 key + 同 payload 返回原 receipt | `:66` |
| 零写负例清单 | 解析失败、base stale、idempotency replay、planDigest mismatch、未授权/无租约、solved 非法、live ref 缺 signature、pinned 缺 pin、preview 调用 → 全部零写（无 BIS/OpLog/NamedRecord/journal/undo frame） | §4.6 `:646-648` |
| 项 3 StandaloneDb 零写部分 | stale base / preview / 幂等重放：零写帧、零 journal 变更 | `:799` |
| 项 5 零写负例（`n3b-zero-write` 方法学扩展） | 扩展到：preview 无写帧；失败 edit 无写帧；idempotency replay 无写帧；read（`getSketchDesign`/`getSketchV2Output`）无写帧 | `:803-804` |
| 方法学 | `n3b-zero-write` 方法学（WS frame 捕获，`apps/web/e2e/n3b-zero-write.spec.ts:90-106`） | `:803` |

### 4.3 StandaloneDb（私有 backend 配对，类别级）

- 项 3 `:794-800`（逐字节选）：
  > 3. **StandaloneDb 复现（私有 backend 配对，类别级）**
  >    - 建 `.bim`：sketch design rev1 + output + extrude feature（live ref 与 pinned ref 各一）。
  >    - 应用草图编辑（只改尺寸/拓扑不变）：live ref 应让 extrude 重算（体积按解析值）；
  >      pinned ref 不跟随，head 移动后 revision/designHash 不匹配 → stable stale fail-closed，不自动 re-pin。
  >    - 删除/分割 region：regionId 缺失/重复/签名变化 → 稳定 fault；lastHealthy 仅显示；零写。
  >    - stale base / preview / 幂等重放：零写帧、零 journal 变更。
  >    - 若未执行：写“未执行”，不得宣称 FZ-04 已修复。
- 不替代声明 — 项 4 `:801-802`（逐字）：
  > 4. **共享契约级下游重算模拟**：用 `matchSketchOutputRegionRef`/新 resolver 对合成的 rev1/rev2 `SketchOutput` 做 live/pinned 矩阵；
  >    断言 live 同 ID+signature 命中、pinned stale、缺失/歧义/签名不符 fail-closed。该测试不替代 StandaloneDb。
- 私有 backend 配对、类别级（`:690` 跨仓表）；公共仓不写私有路径（`:771`）；旧 `.bim` fixture 由私有 fixture generator 生成，公共仓只登记类别级（`:759-760`）。

### 4.4 X-41 只读回归

- A7（`:68`）：X-41 旧文档只读路径打开：legacy 横幅/DTO；`getSketchDesign` 不降级；零 applyFeatureOp/save/push/undo 帧；Hub changeset 零增；不迁移；`.bim` fixture 若缺登记缺口，不宣称完整回归。
- 项 6 `:805-806`（逐字）：
  > 6. **X-41 旧文档只读回归**：X-41 旧草图文档打开、legacy 横幅/DTO、零 applyFeatureOp/save/push/undo、Hub changeset 0；
  >    `getSketchDesign` 不可用分支；不迁移。检查入 `.bim` fixture 若缺，登记为 known gap（R1-1a :359-366）。
- known-red：`X-41 检查入 .bim 草图 fixture 缺失 | AIRR-R1-1a :359-366 | R1-3 接管；未补则写“未执行/缺口”`（`:823`）。
- 旧文档不迁移、不写、不重建；旧写入口继续 fail-closed（`:54`、`:74`）。

### 4.5 失败负例与稳定码

- 项 1 Parser 负例（shared unit，`:779-790`）覆盖：RegionRef（`pin` 缺失/未知值；live 缺 signature；pinned 缺 revision/designHash/signature；`paramsVersion:1` 消费 canonical output；legacy `regionIndex`/area/index/nearest；跨文档 live；scope 不匹配；duplicate regionId；mixed sketch/scope/revision/designHash）；plane/face（ref kind 非 plane/face；unpinned scope；face ref + 旧 `reference` 双形态；frame 非有限/非正交）；solve（over/failed 的 dof>0 新矩阵；unknown status `"conflict"`；failed 无 diagnostics；solved dof!=0；非有限 residual；solvedHash 篡改；modeling tolerance 混入）；edit（FeatureCommand 缺/重复 idempotencyKey；expectedPlanDigest 不匹配；stale base；SketchEditIntent 缺 baseDesignHash；sketch payload 自带 idempotencyKey（第二 key）被拒；solved/region 字段进设计；未知 key）；semantic hash golden（重命名/审计/迁移/`inference`/`resolvedFrame` 不变；nominal/role/owner/binding/plane ref/实体 geometry 变；solved 字段拒绝；数组排序/保序规则）。
- 安全负例（`:769-770`）：live ref 不允许跨 document/workspace；pinned 跨文档必须 fully pin；legacy 字段（bodyKey/nodeId/entityId/regionIndex/area/index/nearest）继续被 identity parser 拒绝；solved/solve/cache 字段继续被设计 parser 拒绝；未知 key 全部 fail-closed。
- **稳定码**：新错误码词表（`rpc-v2/region-ref-pin-mode-required`、`sketch/design-hash-upgrade-required`、`sketch/plan-stale`、`sketch/shared-vertex-move-requires-all-owner-updates`）**当前不存在**；实现前必须由 CCB 列入稳定码词表并纳入 freeze/rpc-validator；未获批准时改用已存在码（`:729-732`）。
- 旧 web result parser 兼容矩阵（`:811-813`）：`solve`/`solvedHash`/`solveView` 是严格成功对象内的 additive 字段；1.95 web 严格 parser 可能拒收，必须由同 train 配对发布保证；测试覆盖「旧 web + 新 backend」被明确拒绝/不支持，而不是静默降级。

### 4.6 known-red（显式；`§7 项 9 :818-826`）

| Known-red | 证据 | 本切片处理 |
|---|---|---|
| shared lint 8 个 main 既有错误 | AIRR-R1-1a §7 | 不新增；独立债务清理，不得删除断言 |
| 私有全量 5 个 native/kernel 失败（N9 save guard、sweep frame、twist NAPI×2、model-ir case） | AIRR-R1-1a §7（类别级） | 与本切片无关；不得算 R1-3 失败/通过 |
| face 草图持久面引用身份未验证 | `sketch-face-plane.spec.ts:31-35`（NOT RUN annotation） | 本切片试图闭合 A2；未闭合前不得宣称 |
| X-41 检查入 `.bim` 草图 fixture 缺失 | AIRR-R1-1a `:359-366` | R1-3 接管；未补则写“未执行/缺口” |
| 生产 solver 未接线 | `sketch-ir.ts:9209-9219`；ADR-MAP-21 D-21.5 | 不宣称 solve/preview 产品可用 |
| 1.92 回滚对/2.0 发布不存在 | R0 §5 | 不发布；回滚仅代码/契约级 |
| 私有 backend resolver 与 shared matcher 顺序不一致 | FZ-04 C2 `:779` | 本切片要求收敛；未收敛不得合并 |

### 4.7 真栈 E2/E3（web）与独立签收

- A9（`:70`）：至少创建带平面/面 ref 的草图、编辑草图驱动下游重算、preview 零写、undo 一次、冷重开；未执行写「未执行」，不得以局部 smoke 宣称全绿。
- 项 7（`:807-813`）：创建带 `planeRef`/`faceRef` 的草图（imprint enabled/disabled）；编辑尺寸驱动 extrude 重算；preview 零写；undo 一次同时撤销设计+output；冷重开保持 plane ref/RegionRef/solve；面引用冷重开；旧 e2e 硬 pin 拒绝单元（`sketch-v2-create-extrude.spec.ts:37-51,1096-1108`）必须改写为 pinned 模式用例，live 模式新增重算用例；**不得 skip/grepInvert**；旧 web 兼容矩阵见 §4.5。
- 独立评审/QA（`:814-815`）：未参与实现的评审子代理 + 人类包/模块 owner；E2/E3 由 Q1/独立 runner 执行并签收；子代理评审不替代 Owner/CCB/ARB/QA 签字。

### 4.8 R1-3 证据要素表（全部「未执行」）

| 要素 | 证据类型/等级（计划） | AIRR 出处 | 当前状态 |
|---|---|---|---|
| Parser 负例（RegionRef / plane-face / solve / edit / semantic hash golden） | shared 单元（E0/E1） | `:779-790` | **未执行** |
| 契约/生成物（6 freeze、bundle、OpenAPI、重复扫描） | E1 静态 | `:791-793` | **未执行** |
| StandaloneDb 复现（私有 backend 配对，类别级；live/pinned/stale/fault/零写） | StandaloneDb（E1/E2 级；私有配对类别级） | `:794-800` | **未执行**（未执行不得宣称 FZ-04 已修复） |
| 共享契约级下游重算模拟 | shared 单元（E0/E1；不替代 StandaloneDb） | `:801-802` | **未执行** |
| 零写负例（n3b-zero-write 扩展：preview/失败 edit/idempotency replay/read） | 真栈 WS frame 捕获 | `:803-804` | **未执行** |
| X-41 旧文档只读回归（含 `.bim` fixture 缺口登记） | 只读回归（等级按执行环境判定） | `:805-806`、`:823` | **未执行** |
| 真栈 E2/E3（web）：planeRef/faceRef、驱动重算、preview 零写、undo、冷重开 | E2/E3（隔离真栈） | `:807-813` | **未执行** |
| 独立评审/QA 签收 | 过程门 | `:814-815` | **未排期/未签收** |

---

## 5. R1-4（Feature Definition）独立证据要素

> 依据：`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md`（Proposed/未批准）。

### 5.1 AIRR 原文要点

- §7 头 `:953`：「以下均为**计划**；当前未执行（除 §2.4 的只读观察），不得写 PASS/计数。」

### 5.2 零写（生成物 / `--check` / 负例）

- §7.3 `:995-1001`：同输入生成两次逐字节相等；shuffle source 顺序/键顺序不改变 canonical bytes；`--check` 干净树退出 0；删/改一行生成物退出 1；坏 source/未知字段退出 2；**不写文件；`--update` 原子写**；生成文件头 source hash 正确；golden hash 记录并与生成物一致；旧 `b62887…` 作废；生成器无时钟/随机/网络/环境路径。
- §7.4 `:1003-1011` 负例（逐字末句）：「每个负例断言稳定错误码/路径，且零生成/零写入。」
- §7.4 负例清单：source 重复/缺失/未知字段；definition 无 variant；variant 无 alias；alias 重复/未知 definition/未知 variant；alias selector 与 variant 不一致；paramsSchemaVersion/paramsSchemaId 元数据不一致；两个 main/无 main/多输出无 ports；input paramKey/structuralKey 不在 schema；destructive 无 HITL；planned 被标 executable；GS/executable registry/AI 包含 planned；opDsl 22 含 twist **仅 wire 兼容**（不算失败）；生成物手改/source hash 不符；naming 新增 V1/V2/V3（`:1005-1010`）。
- §7.5 `:1013-1019` 无第二手写源静态检查：声明级模式扫描（`export type LubanFeatureType = "..." | ...` 字面联合、`const FEATURE_TYPES = [...]`、GS 21 表/entries、overlay/registry 作为运行时源、web 手写 params/form 表）；只允许 generated 文件/历史测试 golden 期望；禁止新增 `*-v1.ts`/`*-v2.ts`/V1/V2/V3 标识符；naming baseline 净减少；`feature-definition-v1.ts` 删除后 grep 仅允许历史文档/allowlist 证据。
- §8.1 `:1073`：无数据迁移、无 schema 变更、无持久写入（无数据回滚）；`:1038` 定义驱动创建/更新不宣称已执行。

### 5.3 StandaloneDb / 真栈范围（最小真栈 smoke 条件）

- §7.7 `:1031-1035`（逐字节选）：
  > - **R1-4 默认只做 shared/生成物，不要求全量真栈 E2/E3**；但它会改 shared 导出面、
  >   GS SPI 表/pins 与 manifest artifact。若实现 PR 触碰 RPC 导出声明、GS pins 或
  >   `history-schema`/`params-envelope` 消费面，**必须做最小真栈 smoke**（打开文档 +
  >   `getFeatureTree` 不变 + `applyFeatureOp` 一条 extrude create/update + GS 表解析）
  >   或显式写“未执行”并由 ARB 记录风险接受；不得以“只改生成物”为由完全跳过。
- §7.7 `:1036-1038`（逐字节选）：
  > - **定义驱动创建/更新特征**（R2/R3 验收）：backend 从生成 registry 取 definition，
  >   `FeatureOp.insertFeature/updateParams` 用 alias→definition 映射；真栈验证创建/更新
  >   行为与当前逐字一致、零 wire 差异、零旧数据迁移。R1-4 不宣称已执行。
- R1-4 默认不要求全量真栈 E2/E3；最小真栈 smoke 触发条件如上；未执行须写「未执行」并由 ARB 记录风险接受，不得以“只改生成物”完全跳过（`:1031-1035`）。

### 5.4 X-41 只读回归 / `.bim` fixture

- §7.7 `:1050`：`旧文档 .bim fixture 缺口 | R1-3/R1-5；R1-4 只用 params 级 fixture，不宣称完整回归`。
- §7.2 `:992-993`：旧文档 params 级 fixture：22 + datumPlane 映射正例（逐项断言 interfaceId/variantId/selector）；未知名称 fail-closed（只读路径分类为 unsupported/legacy，不静默成 feature）。
- §7.2 `:991`：`datumPlane` 只在只读 alias 表，不得进入 wire 联合/新写接受集。

### 5.5 失败负例与稳定码

- §7.4 负例与「稳定错误码/路径 + 零生成/零写入」（`:1003-1011`，见 §5.2）。
- §7.1 17/17 definition 一致与 params parity（`:955-977`）：source 恰 17 definitions / 21 variants；`interfaceId` 唯一、`variantId` 在 definition 内唯一；params schema 接受真实 `FeatureParams`（21 联合成员代表 payload）并拒绝未知键；`SweepParamsBySketch | SweepParamsByPath` union 互斥（零/多匹配 fail-closed）；`twistExtrude` 为 `planned`（不得 implemented/进入 GS/executable registry）；`feature-manifest-runtime.ts` 严格解析；旧 URN 为 legacy artifact 不混读。
- §7.2 22/22 legacy 映射（`:979-993`）：alias 恰 22；`featureType` 唯一；无 orphan/缺失/重复；22 名称与 wire `LubanFeatureType` 逐项相等；alias 执行元数据可区分（共享 variant 的 alias 保留各自 evaluator/tool/capability/AI，静默相同 fail-closed）；`opDsl.FEATURE_TYPES` 逐项相等；GS SPI 恰 21（implemented alias），`twistExtrude` 被显式拒绝/不在集合；paramsSchemaId/paramsVersion pin 一致。
- §7.3 退出码：`--check` 干净树 0 / 删改生成物 1 / 坏 source 未知字段 2（`:998`）。
- §7.6 构建/冻结/naming（`:1021-1027`）：shared build/typecheck/lint（无新增；既有 8 个 main 错误登记）；六个 freeze check + `contract-bundle --mode ci`；`check-v1-freeze` 方法集不变；`check-rpc-validator-freeze` 预期不变；naming `--check`；`verify-feature-platform-consistency` 0 errors（`form-model-unconsumed` 可能仍为 warning，登记）。
- §7.1 中的 stable fail-closed 断言：parity 失败 fail-closed、union 零/多匹配 fail-closed、两个 alias 静默变同 fail-closed、未知名称 fail-closed（`:963-994`）。

### 5.6 known-red（显式；`§7.7 :1039-1051`）

| 项 | 状态/处置 |
|---|---|
| `scripts/feature-manifest/feature-manifest.test.mjs` 6/39 fail（§2.4） | R1-4 必须修正 anchor 硬编码、golden 漂移、21 vs 22 手写表；修复前不得宣称 `--check` 绿 |
| **manifest `paramsSchema` 是 shadow，字段名与真实 `FeatureParams` 不符**（`creationType/profiles/endOffset` vs `profile/distance/sketchId`） | **新登记的重大 known-red**：禁止逐字迁移为可执行 wire schema；source 必须从真实 params/backend zod 重新 authoring，并加 parity 测试（D-R14-7） |
| `golden-vectors.json` `b62887…` vs artifact `92a22c…` | 有意更新 golden 并评审；记录旧值作废 |
| `verify-feature-platform-consistency` 2 warnings | `CAPABILITY-LEDGER.md` 重生成；`PartStudio/extrude` live-required 保留事实，不伪造证据 |
| `FeatureFormModel` 无消费者 | R3 消费生成 form schema；R1-4 不新增消费者，保留 info |
| `feature-executor.ts` 仍从 barrel 导出 | R1-2 处理；R1-4 不改变，登记 |
| shared lint 8 个既有错误 | 既有债务；R1-4 不得新增 |
| 旧文档 `.bim` fixture 缺口 | R1-3/R1-5；R1-4 只用 params 级 fixture，不宣称完整回归 |
| 1.96 工作树 train 未冻结；1.93–1.95 已签 X-43、1.95 已发预览候选 | CCB 记录；不得把预览候选当工业冻结/生产发布 |

### 5.7 独立 runner / QA 签收与未执行

- §7.8 `:1056`：QA/证据由独立 runner/agent 执行；子代理评审不替代人类签字；未执行的测试/真栈写「未执行」。
- §7.7 `:1035`：未执行最小真栈 smoke 须显式写「未执行」并由 ARB 记录风险接受；不得写 PASS。

### 5.8 R1-4 证据要素表（全部「未执行」）

| 要素 | 证据类型/等级（计划） | AIRR 出处 | 当前状态 |
|---|---|---|---|
| 17/17 definition 一致（含 params parity、sweep union、manifest runtime、twist planned） | shared 单元/契约（E0/E1） | `:955-977` | **未执行** |
| 22/22 legacy 映射（含 alias 执行元数据、GS 21、datumPlane 只读） | shared 单元/契约（E0/E1） | `:979-993` | **未执行** |
| 生成物 `--check` / 确定性 / golden | E1 静态（`--check` 不写文件） | `:995-1001` | **未执行** |
| 负例（稳定错误码/路径 + 零生成/零写入） | 单元/生成器（E0/E1） | `:1003-1011` | **未执行** |
| 无第二手写源静态检查 | E1 静态 | `:1013-1019` | **未执行** |
| 构建/冻结/naming/feature-platform 一致性 | E1 静态（CI 门对应项） | `:1021-1027` | **未执行** |
| 最小真栈 smoke（条件触发：触 RPC 导出声明/GS pins/`history-schema`/`params-envelope` 消费面） | 真栈 smoke（非全量 E2/E3） | `:1031-1035` | **未执行**（或写「未执行」+ ARB 风险接受） |
| 定义驱动创建/更新特征真栈验证 | 归 R2/R3 验收；R1-4 不宣称 | `:1036-1038` | **未执行** |
| 独立评审/QA 签收 | 过程门 | `:1053-1057` | **未排期/未签收** |

---

## 6. 执行与签收流程（计划；未排期）

| 步骤 | 动作 | 角色 | 当前状态 |
|---:|---|---|---|
| 1 | 三份 AIRR 逐条决策签署（26 条 D-R12/13/14）+ CCB 受理/版本/冻结登记 | Owner/ARB/CCB | **待决**（`R1-DECISION-STATUS-REGISTER…:24-44`） |
| 2 | 实现 PR（按批准后的 AIRR；shared→backend→web 配对；本地开发证据） | 实现 Owner/槽位 | 未实现 |
| 3 | Q1 出/确认执行命令与隔离环境；独立 runner 执行（R1-2/4 最小真栈 smoke；R1-3 StandaloneDb + 真栈 E2/E3） | Q1 或 Owner 指定独立 runner | **未排期/未执行** |
| 4 | 采集真实命令输出/日志/帧捕获，按 Q-006 草案 schema 记录并 append 台账（当前无 evidenceId） | 独立 runner + Q1 | **未执行** |
| 5 | QA/Q1 复核并签收（`PASS`/`FAIL`/`BLOCKED`；红测试显式）；实现 Owner 不自证 | QA/Q1 | **未签收** |
| 6 | 独立评审子代理 + 人类包/模块 owner；跨仓/shared 需 A0/ARB 评审（不替代签字） | 评审子代理 + owner/A0/ARB | 未开始 |

> 独立 runner/真栈资源**未排期**（registry `:7021`、`:7069`、`:6877`）；本文件不写日期/工期。

---

## 7. 未执行清单（如实）

1. **全部为计划；当前未执行，不得写 PASS/计数**（三份 AIRR 原文：R1-2 `:900`、R1-3 `:777`、R1-4 `:953`）。
2. 未运行任何单元/契约/StandaloneDb/真栈/E2/E3/构建/`--check`/freeze/OpenAPI 命令；未启动 Docker/隔离栈。
3. 未签发任何 evidenceId；`q1-evidence-ledger.json` `entries:[]`；无任何 Q1/独立 runner 签收。
4. 未排期独立 runner/真栈资源；未修改产品/shared/AIRR/模板/RUNBOOK/脚本/CI；未运行 git；未 commit/push。

---

## 8. 不宣称边界

- 不宣称任何 R1-2/R1-3/R1-4 测试、StandaloneDb、真栈、最小真栈 smoke、X-41 回归、负例或真栈 E2/E3 已执行或通过；
  不写 PASS/计数。
- 不宣称 FZ-04 已修复、solve/preview 产品可用、face 持久引用已验证、冻结/发布已就绪。
- 不宣称三份 AIRR 已批准（Owner/ARB/CCB 未签）；不宣称任一条 D-R12/D-R13/D-R14 已裁决；不宣称 X-44 已登记；
  不宣称 1.96/1.97 已实施/冻结/发布；不宣称 1.92 回滚对存在。
- 不宣称 evidenceId/台账已登记或规则已生效；不宣称独立 runner 已排期或已签收。
- 不宣称任何能力 `supported`/`full`、`full=0` 变化、Gate/Stage/Release 变化；不包含私有源码、私有路径、
  密钥、native 构建证据或客户数据。

---

## 9. 关联任务与验收对照（挂靠：非独立 taskId）

> **非独立 taskId**：本项为 Q1 第一交付第 2 项（`SLOT-Q1.md:35`），不占 Q1 的 18 任务计数；挂靠
> Q-001/Q-006、支持 X-009。

| 挂靠点 | 来源（原文/验收） | 本文对应章节 | 结论 |
|---|---|---|---|
| **SLOT-Q1 第一交付第 2 项** | `SLOT-Q1.md:35`「2. R1-2/R1-3/R1-4 独立证据计划：零写、StandaloneDb、X-41、失败负例。」 | §2（共用规则）、§3（R1-2）、§4（R1-3）、§5（R1-4） | **计划已登记（E0）**；全部未执行 |
| **Q-001**（测试策略） | 验收「策略；E0–E4 分层与反 jsdom/mock 规则」 | §2 证据类型/等级计划与 Q-001 分层一致；§3–§5 各要素表 | 规则引用；未宣称执行 |
| **Q-006**（证据登记/公共私有边界） | 验收「证据规则；evidence schema/append-only；公开仓只写类别/相对路径」 | §1.2/§2（证据登记为 Q-006 草案；无 evidenceId/空台账）；§2 公开边界规则 | 引用草案；未登记/未生效 |
| **X-009**（跨仓证据/真栈/CI 门） | 验收「CI 门/证据；E2/E3 由 Q1/独立 runner 签收；红测试登记」 | §2（独立 runner/QA 签收、known-red 显式）；§6（签收流程） | 登记支持；无签收/无证据 |
| AIRR 原文约束 | R1-2 `:900`；R1-3 `:777`；R1-4 `:953`（全部计划、未执行、不得写 PASS/计数） | 头部、§1.1、§7、§8 | 满足（未写 PASS/计数） |
