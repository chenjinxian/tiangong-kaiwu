# AF-0.3 Owner 决定记录（FZ-05）

> **状态：Owner 方向决定已记录（2026-12-11，对话记录）。不是独立 ARB 意见、
> 不是 CCB 签收、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本记录只记录 Owner 对 AF-0.3（FZ-05）架构方向的选择：按推荐解 A 批准。
> 具体实现、RPC/schema 冻结、AIRR/ADR 签收、CCB 版本列车、产品启用与
> 真栈证据仍按各自流程另行完成。
>
> 日期：2026-12-11
> 记录来源：本会话 Owner 对 AF-0.3 裁决问题的明确选择
> “按推荐解批准（Recommended）”；记录人按既有治理格式落档。
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-18/DQ-19）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 决定摘要

Owner 于 2026-12-11 明确选择：**AF-0.3（FZ-05）按推荐解 A 批准**。

| 决议 | 主题 | Owner 选择 | 记录状态 |
|---|---|---|---|
| D-FZ-05 | Feature Manifest / 参数 Schema / 表单 / 命令投影 | **A（推荐解）** | 已记录 Owner 方向批准 |

> 这是**架构方向批准**，不是 S7 ADR、S5-04、DQ-18/19 正式记录或任何 AIRR/ADR
> 的正式批准，也不是实现开工授权。

---

## 1. 决定内容

**Owner 决定（2026-12-11）**：批准 FZ-05 推荐解 A。

内容边界：

1. 单一 UI 元数据链：`PartStudioInterfaceRegistry`（authoring）→ versioned
   Feature Manifest → `FeatureDefinition`/`FieldSpec` → UI descriptor/form
   model；UI 只读，不手写第二套字段/默认/禁用/校验。
2. form model 走 build-time 生成 + shared 导出/可校验 artifact；legacy
   `getFeatureFormModel` 冻结，不再新增消费方；新读面走 additive read RPC。
3. 每类型 `paramVersion > 0` 必须绑定该类型 live 默认/条件证据 + 契约提升 +
   CCB；在此之前只允许 shadow/test-only form model，不得用占位 schema 生成
   产品默认值/禁用态。
4. 命令/能力/Agent 共用同一 commandId/toolId；gated 能力诚实投影。
5. 结构键编辑只读；修复入口按 FZ-04；创建/编辑同构，预览/提交共享 plan。
6. 不新增第二套表单/dialog 状态机；现有手写对话框冻结，不再扩展。

**仍未完成（不因本记录而完成）**：

- DQ-18（S5-04 ports/history additive RPC）与 DQ-19（S5-08/S7 UI）的正式
  决策仍按队列另行出具；本记录只记录 Owner 对 FZ-05 方向的选择，**不冒充
  ARB/CCB 签收**；
- S7 ADR 仍为 Draft/Pending，**未因本记录而批准**；S7-CCB-01..09 未签；
- S5-04 additive DTO 未冻结；1.90 冻结后一律 1.91；
- 21/21 `paramVersion:0` 的占位 manifest 仍未提升；无 live 默认/条件证据；
- manifest-driven 产品表单、命令投影、手写对话框迁移均未实现、未启用。

---

## 2. 本记录授权了什么

仅授权进入 **AF-1 文档/契约冻结准备**：

- 为 D-FZ-05 建立 AF-1 契约冻结清单/提案；
- 建立 21 类型 `paramVersion`/formSchema 分批表（文档）；
- 记录 legacy `getFeatureFormModel` 冻结与手写对话框不扩展；
- 准备 S5-04 additive DTO/读面的**提案**（不冻结、不接线）。

## 3. 本记录没有授权什么

- 没有授权写任何功能代码、测试、RPC、schema、迁移或产品 UI；
- 没有批准 S7 ADR、S5-04、DQ-18/19、S5-08 或其他 Draft/Pending 文档；
- 没有替代 ARB/CCB/Legal 的签字；没有冻结任何接口；没有改变任何版本号；
- 没有启用任何 v2 能力/默认值/flag；v1 仍是产品默认；
- 没有改变 Gate/Stage/release/能力账本/W0 accepted；
- 没有授权用占位 manifest 生成产品默认值/禁用态。

## 4. 签字记录

| 角色 | 姓名 | 记录 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | chenjinxian | 按推荐解 A 批准 AF-0.3（FZ-05）架构方向 | 2026-12-11 | 记录自本会话 Owner 明确选择；非独立 ARB/CCB 意见 |
| ARB | — | 未签 | — | 本记录不产生独立 ARB 签字 |
| CCB | — | 未签 | — | 版本/契约签收仍按 DQ/CCB 流程 |
| Legal | — | 不涉及 | — | 本记录不涉及内核/许可 |

## 5. 后续

1. **AF-0.4**：评审 D-FZ-08（数据/版本/会话）；依赖 DQ-20/21、R-DATA。
2. AF-1 文档/契约冻结准备可与 AF-0.4 并行，但不得在未完成对应 AIRR/CCB/
   证据前写功能代码。

## 6. 不宣称

- 本记录不是批准任何 AIRR/ADR、不是 CCB/ARB 签收、不是实现授权或证据。
- 不宣称 FZ-05 已实现/已冻结/已产品化/已 1:1/full。
- 不宣称 S7/S5-04/S5-08/DQ-18/19 已批准；不宣称 manifest-driven 表单可用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
