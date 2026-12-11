# AF-1 设计冻结 Owner 指令记录（Design Freeze Owner Directive）

> **状态：Owner 设计冻结指令已记录（2026-12-11，来自本会话 Owner 明确指令）；
> Owner 另已签收 S-01/S-02/S-03 三项（2026-12-11，见
> `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`）。
> 两者均不是 AIRR/ADR/CCB/ARB/S7/C+ AIRR 正式批准、不是接口冻结、
> 不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本记录记录 Owner 指令：把
> `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（AF-1 Design
> Baseline R1）采纳为**基于特征的参数化建模架构的设计冻结工作基线**，
> 后续功能按该基线逐步实现规划。在 Owner 三项签收（S-01/S-02/S-03）范围
> 内，R1 状态可表述为**“Owner 签收的设计冻结工作基线 R1”**（Owner 层签收，
> 不是正式 contract freeze）。正式 contract freeze、shared 类型/导出、
> CCB/ARB/S7 Owner/C+ AIRR Owner 独立会签与 freeze/bundle/IFM 登记、
> 接口冻结、AIRR/ADR 批准、实现授权与证据仍按各自流程另行完成。
>
> 日期：2026-12-11
> 记录来源：本会话 Owner 明确指令（Design Freeze Directive）；记录人按既有
> 治理格式落档。
> 依据：
> - `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
> - `docs/architecture/AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
> - `docs/architecture/AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md`
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`
> - `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有绝对
> 路径、密钥、native 构建证据或客户数据。
>
> 本文件只新增自身；另按任务授权对 R1 顶部状态块与评审包 §1.5 结论附近
> 各加一条指向本文件的极小状态指针，未修改任何提案、decision record、代码、
> 测试、配置、freeze/bundle/矩阵、flag 或默认值；未 commit/push/publish。

---

## 0. 指令摘要

Owner 于 2026-12-11 明确指令（逐字引用见第 1 节）：

> 目标是先冻结基于特征的参数化建模架构，按照这个目标使用子代理模式完成
> 后续全部任务

| 项目 | 记录 |
|---|---|
| 指令主题 | 先冻结基于特征的参数化建模架构 |
| 采纳对象 | `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（AF-1 Design Baseline R1） |
| 采纳性质 | **设计冻结工作基线（design freeze working baseline）**，供后续功能逐步实现规划使用 |
| 设计参照 | R1 的 DB-01..DB-08 与 `AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md` 的 D1–D8 设计默认 |
| 明确边界 | 不是正式 contract freeze、不是接口冻结、不是实现授权、不是证据 |
| 记录状态 | Owner 指令已记录；Owner 三项签收（S-01/S-02/S-03）已记录；ARB/CCB/S7 Owner/C+ AIRR Owner 未签 |
| R1 状态表述 | 在 S-01/S-02/S-03 Owner 签收范围内，可表述为“Owner 签收的设计冻结工作基线 R1”；正式 contract freeze 仍待 |

> 本记录中的“设计冻结”与 R1 §1.3 同义：冻结**设计选择与单一权威边界**，
> 不等同于正式 contract freeze、AIRR/ADR 批准、接口冻结、实现授权或证据。
> Owner 三项签收（S-01/S-02/S-03）是 Owner 层设计签收，见第 2.1 节。

---

## 1. Owner 原始指令（逐字引用）

> 目标是先冻结基于特征的参数化建模架构，按照这个目标使用子代理模式完成后续全部任务

本记录不扩展、不改写该指令原文；以下各节只把它落成治理记录，并写清边界、
正式化清单与后续步骤。

---

## 2. 决定内容

1. **采纳 R1 为设计冻结工作基线**：Owner 指令把
   `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md` 采纳为
   **基于特征的参数化建模架构的设计冻结工作基线**；后续功能实现/评审只能
   以 R1 为唯一设计输入，不得自行另立设计选择。
2. **DB/D 默认作为实现设计参照**：R1 的 DB-01..DB-08 设计决定，以及
   `AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md` 的 D1–D8 设计默认
   （planDigest 方案 B、definition 权威分支 A、base 统一型、
   `outputRevision` 非递减、DQ-18 anchor-only、C+ 首切片不含 lifecycle、
   S7 类型附录规范形状、DQ-01/03/16/26/33 方向保持），作为后续功能
   逐步实现的**设计参照**；每项正式化仍按第 4 节独立记录。
3. **架构变更须新决定，禁止实现中静默变更**：任何对 R1 设计选择、单一
   权威边界或 D1–D8 默认的变更（改选备选、增加第二套权威、改变身份/
   端口/undo/表单/数据边界等），必须按 R1 第 5 节另立 ADR/AIRR/CCB 记录
   并产生 R2+ 修订；**不得再以“临时兼容/实现需要”为名在实现中静默改变**。
4. **“先冻结架构”的落实方式**：功能开工前先以 R1 作为统一设计输入；
   功能按 R1 的 DB-01..DB-08 逐步实现规划。此落实方式不改变第 3 节
   列出的全部边界，也不构成任何正式 contract freeze 或实现授权。

### 2.1 Owner 三项签收（S-01/S-02/S-03）

Owner 于 2026-12-11 另行签收三项，独立记录为
`docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`
（该记录逐字引用 Owner 指令：“这3个问题全部签收”）。本指令将其纳入
R1 的 Owner 层已接受设计输入：

| 编号 | Owner 签收内容 | 效力边界（不得越界） |
|---|---|---|
| **S-01** | S7 Form Model / Command 类型：接受 `AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md` 的 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`/`FeatureFormInputV1`/`FeatureFormOutputV1`/`UiFieldSpecV1` 规范形状作为 AF-1 设计冻结的类型来源 | Owner 设计签收；S7 ADR 整体仍 Draft/Pending；shared 类型/导出/freeze/bundle/CCB 登记仍待 |
| **S-02** | DQ-18 / S5-04 范围：选择 **anchor-only**（WP-05 只负责 manifest/form contract anchor 与 form artifact digest；ports/history 读面归 WP-02/WP-03） | Owner 范围决定；CCB/ARB 版本/契约登记与 freeze prep 同步仍待 |
| **S-03** | C+ AIRR 与 WP-04 resolver 对齐：接受 C+ AIRR 已按 WP-04 §2.12 完成文档级对齐（单一 resolver 顺序、lifecycle 首切片 fail-closed、三层词表）为 AF-1 设计基线的一部分 | Owner 对齐签收；C+ AIRR 实现授权仍归 AF-2/证据门；正式 AIRR 版本/签收登记仍待 |

三项签收的作用与限制：

1. 在 S-01/S-02/S-03 范围内，R1 状态可表述为**“Owner 签收的设计冻结工作
   基线 R1”**；三项作为 R1 的 Owner 层已接受设计输入，替代 R1 中对应的
   “待 Owner”事项。
2. **不冒充** CCB/ARB/S7 Owner/C+ AIRR Owner 的独立会签；不构成 S7 ADR
   整体批准、shared 类型/导出冻结、DQ-18 的 CCB/ARB 版本登记、C+ AIRR
   正式版本签收或 AUD2-01/02/04 的 CCB/ARB 正式关闭。
3. **不改变**本指令第 3 节边界：不改变 Gate、不授权实现、不改变版本/
   flag/默认值；正式 contract freeze、freeze/bundle/IFM 登记仍待。

---

## 3. 明确边界（本指令不做什么）

本指令**不**做以下任何一项：

1. **不批准 AIRR/ADR**：不批准 S2-01..S2-06 AIRR、S7 ADR、C+ AIRR 的
   正式版本/实现、ADR-MAP-08/09/16 或任何其他 Draft/Pending 文档；
   这些文档状态不变。S-01/S-03 只接受附录类型来源与文档级对齐内容，
   不构成 S7 ADR/C+ AIRR 整体批准。
2. **不改变任何 DQ 的正式状态**：不改变
   `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` 中任何决策的
   正式状态（包括 DQ-01/03/16/18/26/33）。S-02 是 Owner 对 DQ-18 范围的
   Owner 层选择，DQ-18 的 CCB/ARB 正式记录仍由对应主体另行出具；
   其余 DQ 未因本记录变化。
3. **不冻结接口**：不冻结任何 shared 类型、RPC 方法、schema、错误码、
   导出面、`interfaceVersion`、freeze/bundle 或
   `INTERFACE-FREEZE-MATRIX.md`；1.90.0 仍是未签字、未发布、未启用的
   工作树；新增面仍只按 1.91 提案。
4. **不授权实现**：不授权 AF-2 开工；不授权写功能代码、测试、RPC、
   schema、迁移或产品 UI；AF-2 必须另立开工授权并引用 R1 作为设计输入。
5. **不改变 Gate/能力账本/默认值**：不改变 Gate/Stage/release、W0 或
   能力账本口径；不改变任何 flag 或默认值；v1 仍是产品默认写路径；
   所有 v2 能力保持默认 off/test-only。
6. **不是证据**：本记录不含测试计数、真栈结果、性能数据或发布产物；
   本记录未运行测试/构建/真栈/发布命令。

> 说明：S-01/S-02/S-03 的 Owner 层签收不改变本节第 1–6 项；它们不构成
> CCB/ARB/S7 Owner/C+ AIRR Owner 会签，不冻结 shared 类型/导出，不授权
> 实现，也不改变 Gate/能力账本/默认值。

---

## 4. 正式化清单（仍须由独立记录签收的事项）

> 以下事项的正式化是**正式 contract freeze（CCB/ARB/S7/C+ AIRR 签收 +
> freeze/bundle/IFM 登记）的前置**；它们的未完成**不影响 R1 作为设计冻结
> 工作基线**（本指令已采纳），但在对应项正式记录前，相关域不得宣称
> “已冻结/已批准/已实现/产品可用”。编号沿用 R1 §4.1 P-01..P-16。

| 编号 | 待正式签收事项 | 正式 owner | R1 设计默认 / 当前方向 | 状态 |
|---|---|---|---|---|
| **P-01** | S7 ADR 批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`/`UiFieldSpecV1` 与 `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位；shared 类型/导出/CCB 登记 | S7 Owner/ARB（ADR）；CCB（freeze） | 采用 S7 类型附录规范形状（D7）；Owner 已签收 S-01 | Owner 已签收 S-01（类型来源）；S7 ADR 整体仍 Draft/Pending；shared 类型/导出/CCB 登记与 AUD2-01 的 CCB/ARB/S7 正式关闭仍待 |
| **P-02** | DQ-18/S5-04 单一范围（anchor-only / additive fields / ports+history read DTO / 新方法） | CCB/ARB | 设计默认 anchor-only（D5）；ports/history 读面归 WP-02/WP-03 | Owner 已签收 S-02（anchor-only）；CCB/ARB 版本/契约登记与 freeze prep 同步仍待；AUD2-02 的正式关闭待签 |
| **P-03** | C+ AIRR Owner 批准；AUD2-04 正式关闭；canonical resolver 单一入口/顺序与错误词表 ARB/CCB 记录 | C+ AIRR Owner（AIRR）；ARB/CCB（resolver/词表） | C+ 首切片不含 lifecycle（D6）；单一 resolver 顺序为推荐方案 | Owner 已签收 S-03（对齐内容）；C+ AIRR 正式版本/AIRR 签收登记仍待；AUD2-04 的 CCB/ARB 正式关闭待签 |
| **P-04** | planDigest canonical 输入白名单与方案 A/B；S2-05 是否 bump/intent 词表 | CCB/ARB；S2-05 域保持需 DQ-16 Owner 记录 | 设计默认方案 B（另立 `FeatureOpPlanV1`，D1） | 未决 |
| **P-05** | definition 权威最终记录与 1.91 导出/只读投影路线 | CCB/ARB（authority）；CCB（export/freeze） | 设计默认分支 A（S5-03 `FeatureDefinitionPortV1`，D2） | 未决 |
| **P-06** | base 类型统一/别名/导出（统一型 vs 转换型；唯一导出名） | CCB/ARB | 设计默认统一型（D3） | 未决 |
| **P-07** | `outputRevision` 非递减 vs 严格递增；同步 `output-revision.ts` 注释/契约版本 | CCB/ARB（语义）；FeaturePort/OutputRevision ADR | 设计默认非递减（按策略推进，D4） | 未决 |
| **P-08** | DQ-01 1.90.0 签收/内容冻结、1.91 列车 | CCB | 1.90 未冻结；新增面一律按 1.91 提案（D8） | Pending |
| **P-09** | DQ-03 one-undo 默认时点 | Owner + CCB | 当前 off；方向为 output enforce 产品启用批次默认 on（D8） | Pending |
| **P-10** | DQ-16 S2-05/S2-06 AIRR 批准 | Owner | 两份均 Draft/Pending；D1 以 S2-05 域保持为前提之一（D8） | Pending |
| **P-11** | DQ-26 X-33 FeaturePort/OutputRevision schema ADR + 迁移窗口 | ARB/CCB | interim 保持（`DocumentIdentity.jsonProperties.luban.outputRevision`）；迁移窗口未开（D8） | Pending |
| **P-12** | DQ-33 RegionRef re-pin 正式决定（含契约/版本/错误码 CCB 部分） | Owner/ARB（正式决定）；CCB（契约/版本/错误码） | C+ 先行、B0/B1 后置（方向 E，D6/D8） | Pending |
| **P-13** | S2-01..S2-06 AIRR Owner 批准 | Owner | 全部 Draft/Pending | Pending |
| **P-14** | freeze/bundle/矩阵登记与 CCB 签收 | CCB | `INTERFACE-FREEZE-MATRIX.md`、`modeling-contract-freeze.json`、`contract-bundle.json`、`rpc-validator-freeze.json` 尚未按本批提案更新 | 未执行 |

说明：

1. 上述 P-01..P-14 覆盖本指令要求列出的全部事项；R1 §4.1 的 P-15
   （多 op 组 digest/C7 transport、错误码词表分层、compatibility adapter
   唯一登记处、fault 持久化位置、checkpoint binding ADR、DQ-20/21、
   X-15 push/autosave 边界）与 P-16（last-healthy 测量/导出/BOM 策略）
   以及 R1 §4.2 的其余未冻结决定，同样待对应 owner 在独立记录中正式化。
2. 任何签字必须落在独立记录（Owner 决定记录 / ARB 签字页 / CCB 记录 /
   S7 Owner 记录 / C+ AIRR Owner 记录）；**不得在本记录或 R1 上补签**。
3. 未完成上述事项时，R1 仍可作为设计冻结工作基线（Owner 签收）使用；
   但相关域只能做设计/评审/计划，不得宣称正式冻结、已批准、已实现或
   产品可用。
4. **三项 Owner 签收后的状态**：S-01/S-02/S-03 的 Owner 层签收
   （2026-12-11）已把 P-01/P-02/P-03 的 Owner 层前置从“待 Owner”变为
   “Owner 已签收”；但这三项的正式 owner（S7 Owner/ARB、CCB/ARB、
   C+ AIRR Owner）独立记录与 freeze/bundle/IFM 登记仍未完成，因此
   **不改变“正式 contract freeze 待签”的结论**，也不改变其他 P 项状态。

---

## 5. 签字记录

| 角色 | 姓名 | 记录 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | chenjinxian | 指令：先冻结基于特征的参数化建模架构；采纳 AF-1 Design Baseline R1 为设计冻结工作基线 | 2026-12-11 | 记录自本会话明确指令；非独立 ARB/CCB/S7/C+ AIRR 签字 |
| Owner | chenjinxian | 签收 S-01/S-02/S-03 三项（S7 类型附录 / DQ-18 anchor-only / C+ AIRR 对齐） | 2026-12-11 | 独立记录：`docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`；记录自本会话指令“这3个问题全部签收”；仅 Owner 层 |
| ARB | — | 未签 | — | 本记录不产生独立 ARB 签字 |
| CCB | — | 未签 | — | 版本/契约/freeze 签收仍按 DQ/CCB 流程 |
| S7 Owner | — | 未签 | — | S7 ADR/类型批准仍待独立记录（P-01） |
| C+ AIRR Owner | — | 未签 | — | C+ AIRR 批准/AUD2-04 关闭仍待独立记录（P-03） |
| Legal | — | 不涉及 | — | 本记录不涉及内核/许可 |

---

## 6. 与 R1 / 评审包的关系

1. **R1 顶部状态块**：已按本指令加入指针——“Owner 设计冻结指令已记录
   （2026-12-11），见本记录；正式 CCB/ARB/S7/C+ AIRR 签收仍待”。
   该修订只增状态指针，不改变 R1 任何设计决定或待签状态。
2. **评审包结论附近**：`AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
   §1.5 已加入同一指针；评审包结论（可进入 CCB/ARB 冻结评审、尚不可直接
   冻结签收）不变。
3. **不替代/补签任何文档**：本记录不修改 AF-0.x Owner 方向记录、WP 提案、
   审计/验证记录、decision records、README、代码、测试、配置、
   freeze/bundle 或矩阵文件；不在任何已有文档上补写“已批准”。
4. **正式记录优先**：若 CCB/ARB/S7 Owner/C+ AIRR Owner 的正式记录与本
   记录或 R1 冲突，正式记录优先；R1 按第 5 节产生下一修订。
5. **Owner 三项签收**：S-01/S-02/S-03 由 Owner 在独立记录
   `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md` 中签收；
   本记录将其作为 R1 的 Owner 层已接受设计输入引用，不重复/不替代该记录，
   也不改变其效力边界（不冒充 CCB/ARB/S7/C+ AIRR 会签）。

---

## 7. 后续

1. **功能可按 R1 逐步实现规划**：后续基于特征的参数化建模功能（含特征族/
   工具/读面/表单/修复）可按 R1 的 DB-01..DB-08 做设计、评审与实现规划；
   每项必须引用对应 DB-xx 作为设计输入。R1 在 S-01/S-02/S-03 范围内可
   表述为“Owner 签收的设计冻结工作基线 R1”（Owner 层）。
2. **写代码仍须开工授权**：任何实现（代码、测试、RPC、schema、迁移、
   产品 UI）仍须 **AF-2 开工授权**与对应 AIRR/ADR，并按各自证据门
   （单元 + 契约 + 真栈 e2e）与 CCB 流程执行；本指令不替代上述授权。
3. **正式 freeze 路线**：S-01/S-02/S-03 的 Owner 层签收已完成；之后仍由
   CCB/ARB/S7 Owner/C+ AIRR Owner 按第 4 节逐项出具独立记录并完成
   **freeze/bundle/IFM 登记**，再更新 `INTERFACE-FREEZE-MATRIX.md`、
   `modeling-contract-freeze.json`、`contract-bundle.json`、
   `rpc-validator-freeze.json` 与 R1 状态；在此之前不宣称正式冻结。
4. **改选走 R2**：若 Owner/CCB 改选任一设计默认，按 R1 第 5 节产生 R2
   并重写受影响 WP；本记录不自动跟随，也不得以实现反向修改基线。
5. **默认 off / v1 不变**：所有 v2 能力默认 off/test-only；任何产品启用
   需逐族 AIRR/ADR/CCB/证据；v1 仍是产品默认写路径。

---

## 8. 不宣称

- 不宣称架构已正式冻结、已由 CCB/ARB/S7/C+ AIRR 会签、已正式批准或已
  实现；本记录只是 **Owner 设计冻结指令与 AF-1 Design Baseline R1 采纳
  记录**（含 Owner 层 S-01/S-02/S-03 签收）。
- 不宣称任何接口冻结、RPC/schema 变更、AIRR/ADR 批准、CCB/ARB/S7 签收、
  实现授权或证据。
- 不宣称 S-01/S-02/S-03 是 CCB/ARB/S7 Owner/C+ AIRR Owner 的独立会签；
  不宣称 S7 ADR 整体、shared 类型/导出、DQ-18 的 CCB/ARB 版本、C+ AIRR
  正式版本或 AUD2-01/02/04 的 CCB/ARB 正式关闭已完成。
- 不宣称 S2 AIRR（S2-01..S2-06）、S7 ADR、C+ AIRR、ADR-MAP-08/09/16 或
  任何 Draft/Pending 文档已批准；不宣称任何 DQ（含 DQ-01/03/16/18/26/33）
  已决。
- 不宣称 AUD2-01/02/04 已关闭；不宣称任何审计项已被 CCB/ARB 接受；
  不宣称 S7 附录或 C+ AIRR 文档级对齐等于正式批准/关闭。
- 不宣称任何能力 full、1:1、产品启用或 accepted；W0 reviewed=5、
  accepted=0；能力账本 full=0；v1 仍是产品默认写路径。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；不宣称 checkpoint/version/多用户/
  HA/DR/迁移/发布可用。
- 不宣称 1.90.0 已签收/已冻结/已发布/已启用；不宣称 1.91 已创建；
  不宣称 2.0 已规划。
- 不宣称任何测试计数、真栈结果、性能数据、证据 accepted 或发布产物；
  本记录未运行测试/构建/真栈/发布命令。
- 不宣称 Gate/Stage/release/能力账本/W0 变化：**G0 NO-GO、G1 formal
  0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本记录独立验证；公共仓只引用公开/
  脱敏事实。

---

## 9. 依据（仓库相对路径）

### 9.1 设计基线、评审包与设计默认

- `docs/architecture/AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
- `docs/architecture/AF-1-ARCHITECTURE-FREEZE-REVIEW-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-FREEZE-DECISION-DEFAULTS-2026-12-11.md`
- `docs/architecture/AF-1-S7-FORM-MODEL-TYPES-APPENDIX-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`
- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`

### 9.2 Owner 方向记录与决策队列

- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`

### 9.3 AIRR/ADR、冻结与例外（待签对象）

- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-32、X-33、X-34）
- `docs/architecture/modeling-contract-freeze.json`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/rpc-validator-freeze.json`

> 上述文件只作依据/锚点，不是本记录的签字、证据或冻结清单；任何正式决定
> 必须由对应主体在独立记录中出具。

---

*Owner 设计冻结指令已记录（2026-12-11，本会话明确指令）：采纳 AF-1 Design
Baseline R1 为设计冻结工作基线；Owner 另已签收 S-01/S-02/S-03 三项（Owner
层，独立记录）。不构成 AIRR/ADR/CCB/ARB/S7/C+ AIRR 正式批准、接口冻结、
实现授权或证据；未修改任何其他文件/代码/契约/默认值（仅两处极小状态
指针）；未 commit/push/publish；Gate 不变。*
