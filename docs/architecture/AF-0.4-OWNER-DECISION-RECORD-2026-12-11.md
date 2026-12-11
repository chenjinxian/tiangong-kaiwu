# AF-0.4 Owner 决定记录（FZ-08）

> **状态：Owner 方向决定已记录（2026-12-11，对话记录）。不是独立 ARB 意见、
> 不是 CCB 签收、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本记录只记录 Owner 对 AF-0.4（FZ-08）架构方向的选择：按推荐解 A 批准。
> 具体实现、RPC/schema 冻结、AIRR/ADR 签收、CCB 版本列车、产品启用与
> 真栈证据仍按各自流程另行完成。
>
> 日期：2026-12-11
> 记录来源：本会话 Owner 对 AF-0.4 裁决问题的明确选择
> “按推荐解批准（Recommended）”；记录人按既有治理格式落档。
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-20/DQ-21）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 决定摘要

Owner 于 2026-12-11 明确选择：**AF-0.4（FZ-08）按推荐解 A 批准**。

| 决议 | 主题 | Owner 选择 | 记录状态 |
|---|---|---|---|
| D-FZ-08 | 数据 / 版本 / 会话边界 | **A（推荐解）** | 已记录 Owner 方向批准 |

> 这是**架构方向批准**，不是 checkpoint/version/多用户/迁移实现授权，也不是
> 任何 ADR/AIRR 的正式批准。

---

## 1. 决定内容

**Owner 决定（2026-12-11）**：批准 FZ-08 推荐解 A。

内容边界：

1. BIS/iModel + `params` 是事实源；HistoryRow/ports/refs 是持久投影/身份，
   几何/cache 是派生；不双持久化同一语义。
2. checkpoint/version 绑定 history rows/ports/journal high-water；Named
   Version 绑定真实 checkpoint；不可变 changeset 父链/校验和；回读验证。
3. 单写者先实现；多用户/多 session 之前必须完成 per-session IPC/briefcase/
   Editor/undo 与 server-authoritative 所有权；不得先承诺协作。
4. 迁移显式、可回滚、可分类；不可映射走 recreate-only/X-30；备份/HITL/
   失败零写；不批量改写旧文档。
5. 读 API 零 rebuild/零写；冷开/缓存失效确定；last-healthy 只显示。
6. EDE 仅存储/通知；journal 是命令/审计权威；native tx 是物理通道。
7. 不新增第二版本/undo/历史权威。

**仍未完成（不因本记录而完成）**：

- DQ-20/DQ-21 的正式决策、C4/C5 的 HITL/备份/回滚政策仍须另行出具；
- BIS/params/history 持久化形状、checkpoint/version 绑定、会话隔离的
  ADR/契约未冻结；
- R-DATA-02/03/04 未实现、未验证；
- 真实数据盘点/迁移/备份/回滚未做；多用户/HA/DR 未就绪；
- v1 仍是产品默认，C5 未启动。

---

## 2. 本记录授权了什么

仅授权进入 **AF-1 文档/契约冻结准备**：

- 为 D-FZ-08 建立持久化/版本/会话边界的 ADR/契约提案；
- 登记迁移/回滚/双读窗口与读路径零 rebuild/零写验收；
- 准备 checkpoint/version/journal 绑定的文档方案；
- 准备 DQ-20/21 的评审材料。

## 3. 本记录没有授权什么

- 没有授权写任何功能代码、测试、RPC、schema、迁移或产品 UI；
- 没有批准 DQ-20/21、R-DATA-02/03/04、C4/C5 或任何 Draft/Pending 文档；
- 没有替代 ARB/CCB/Legal 的签字；没有冻结任何接口；没有改变任何版本号；
- 没有启用任何 v2 能力/默认值/flag；v1 仍是产品默认；
- 没有改变 Gate/Stage/release/能力账本/W0 accepted；
- 没有授权 checkpoint/version/多用户/HA/DR/真实迁移/发布。

## 4. 签字记录

| 角色 | 姓名 | 记录 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | chenjinxian | 按推荐解 A 批准 AF-0.4（FZ-08）架构方向 | 2026-12-11 | 记录自本会话 Owner 明确选择；非独立 ARB/CCB 意见 |
| ARB | — | 未签 | — | 本记录不产生独立 ARB 签字 |
| CCB | — | 未签 | — | 版本/契约签收仍按 DQ/CCB 流程 |
| Legal | — | 不涉及 | — | 本记录不涉及内核/许可 |

## 5. 后续

1. AF-0.1..AF-0.4 的 Owner 方向批准已完成（8/8 FZ 项）。
2. 进入 **AF-1 文档/契约冻结准备**：逐项建立提案，提交 ARB/CCB；不写功能
   代码，不冻结接口。
3. AF-2 垂直切片须另行开工授权；AF-3 特征族实现须在 AF-1 退出后。

## 6. 不宣称

- 本记录不是批准任何 AIRR/ADR、不是 CCB/ARB 签收、不是实现授权或证据。
- 不宣称 FZ-08 已实现/已冻结/已产品化/已 1:1/full。
- 不宣称 checkpoint/version/多用户/HA/DR/迁移可用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
