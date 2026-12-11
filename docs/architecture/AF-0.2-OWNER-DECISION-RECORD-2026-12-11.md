# AF-0.2 Owner 决定记录（FZ-04 / FZ-07）

> **状态：Owner 方向决定已记录（2026-12-11，对话记录）。不是独立 ARB 意见、
> 不是 CCB 签收、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本记录只记录 Owner 对 AF-0.2 两项架构方向的选择：按推荐解 A 批准。
> 具体实现、RPC/schema 冻结、AIRR/ADR 签收、CCB 版本列车、产品启用与
> 真栈证据仍按各自流程另行完成。
>
> 日期：2026-12-11
> 记录来源：本会话 Owner 对 AF-0.2 裁决问题的明确选择
> “全部按推荐解批准（Recommended）”；记录人按既有治理格式落档。
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-33、DQ-06/13）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 决定摘要

Owner 于 2026-12-11 明确选择：**AF-0.2 两项（FZ-04/FZ-07）全部按推荐解 A
批准**。

| 决议 | 主题 | Owner 选择 | 记录状态 |
|---|---|---|---|
| D-FZ-04 | 拓扑身份 / RegionRef / 修复 | **A（推荐解，对应 DQ-33 选项 E）** | 已记录 Owner 方向批准 |
| D-FZ-07 | 特征编辑 / 重建 / Fault / 修复生命周期 | **A（推荐解）** | 已记录 Owner 方向批准 |

> 这是**架构方向批准**，不是 C+ AIRR、DQ-33 正式记录、S2-04 或任何 ADR 的
> 正式批准，也不是实现开工授权。

---

## 1. 逐项决定

### 1.1 D-FZ-04 拓扑身份 / RegionRef / 修复

**Owner 决定（2026-12-11）**：批准 FZ-04 推荐解 A / DQ-33 选项 E。

内容边界：

1. 默认保持 fail-closed（A）；先做显式修复/重选 UX（C+）。
2. 身份为 `(scope, sketchId, regionId)` 的 ID-first 唯一命中；`signature`
   仅做 ID 命中后的 matcher；禁止 area/index/centroid/nearest/ordinal 候选
   搜索与静默 retarget。
3. 形成单一 canonical resolver 顺序与 `designHash`/`sketchRevision` 语义；
   在统一前不得让多个 matcher 各自解释同一字段。
4. C+：稳定 stale 原因、身份预检、每特征一次 `updateParams`、缺失/歧义必须
   用户显式处理；ref 集改变必须显式；一次修复一组 undo；失败/取消零写。
5. B0/B1 自动 re-pin 后置：仅在 CCB 批准、独立版本/flag、全部身份条件满足
   时允许；缺失/歧义/lineage 不唯一一律 fail-closed。
6. last-healthy 几何仅显示，不作为 current output/下游输入；测量/导出/BOM
   策略由 Owner 另定。
7. 不改变 `RegionRefV2` 身份 DTO 为自动可选；不做 relation-owned binding
   （Option D）。

**仍未完成（不因本记录而完成）**：

- DQ-33 的正式决策记录（含 CCB 契约/版本/错误码部分）仍须另行出具；本记录
  只记录 Owner 对 FZ-04 方向/DQ-33 选项 E 的选择，**不冒充 CCB/ARB 签收**；
- C+ AIRR 仍为 Draft/Pending，**未因本记录而批准**；C+ 实现/UI 未授权；
- canonical resolver 顺序与 `designHash`/`sketchRevision` 语义仍须写入
  shared/ADR/冻结矩阵并评审；
- B0/B1 自动 re-pin、last-healthy 测量/导出/BOM 策略仍未批准/未实现。

### 1.2 D-FZ-07 特征编辑 / 重建 / Fault / 修复生命周期

**Owner 决定（2026-12-11）**：批准 FZ-07 推荐解 A。

内容边界：

1. 创建/编辑同构；结构键编辑只读，除非契约明确允许。
2. 编辑=一次 FeatureOp（`updateParams`）=一组 undo；失败/取消零写；成功
   推进 revision/paramsDigest；stale base 拒绝。
3. 持久 `faulted` 状态 + 稳定原因码；faulted 行保留 params；last-healthy
   仅显示、不得作为 current output/下游输入。
4. C+ 修复先行；自动 re-pin B0/B1 后置 CCB/flag；缺失/歧义 fail-closed；
   禁止静默删除/吸收 Region。
5. edit-to-creation/Final/paused 作为 FZ-02 历史编辑的一部分统一设计，不另造
   第二套 cursor/状态。
6. 不改变现有 v2 feature edit fail-closed 行为，直到独立 AIRR/实现完成。

**仍未完成（不因本记录而完成）**：

- C+ AIRR、S2-04 状态接入方案仍须另行批准；
- FeatureOp 信封/base pin/fault 状态/last-healthy 策略仍未冻结；
- v2 特征编辑/修复正路径、fault/repair UI 未实现、未启用；
- edit-to-creation/Final/paused 未实现。

---

## 2. 本记录授权了什么

仅授权进入 **AF-1 文档/契约冻结准备**：

- 为 D-FZ-04/07 建立 AF-1 契约冻结清单/提案；
- 统一 resolver 语义、C+ 修复边界、fault/last-healthy 策略的**文档提案**；
- 准备 C+ AIRR 的评审/批准路径（不实现）；
- 更新文档索引与 AF-0 状态说明。

## 3. 本记录没有授权什么

- 没有授权写任何功能代码、测试、RPC、schema、迁移或产品 UI；
- 没有批准 C+ AIRR、DQ-33 正式记录、DQ-06/13、S2-04 或其他 Draft/Pending
  文档；
- 没有替代 ARB/CCB/Legal 的签字；没有冻结任何接口；没有改变任何版本号；
- 没有启用任何 v2 能力/默认值/flag；v1 仍是产品默认；
- 没有改变 Gate/Stage/release/能力账本/W0 accepted；
- 没有授权 checkpoint/version/多用户/HA/DR/迁移/发布。

## 4. 签字记录

| 角色 | 姓名 | 记录 | 日期 | 备注 |
|---|---|---|---|---|
| Owner | chenjinxian | 按推荐解 A 批准 AF-0.2 两项架构方向 | 2026-12-11 | 记录自本会话 Owner 明确选择；非独立 ARB/CCB 意见 |
| ARB | — | 未签 | — | 本记录不产生独立 ARB 签字 |
| CCB | — | 未签 | — | 版本/契约签收仍按 DQ/CCB 流程 |
| Legal | — | 不涉及 | — | 本记录不涉及内核/许可 |

## 5. 后续

1. **AF-0.3**：评审 D-FZ-05（manifest/表单/命令）；依赖 DQ-18/19、S7 ADR。
2. **AF-0.4**：评审 D-FZ-08（数据/版本/会话）；依赖 DQ-20/21、R-DATA。
3. AF-1 文档/契约冻结准备可与 AF-0.3/AF-0.4 并行，但不得在未完成对应
   AIRR/CCB/证据前写功能代码。

## 6. 不宣称

- 本记录不是批准任何 AIRR/ADR、不是 CCB/ARB 签收、不是实现授权或证据。
- 不宣称 FZ-04/07 已实现/已冻结/已产品化/已 1:1/full。
- 不宣称 DQ-33/C+ AIRR/S2-04 已批准；不宣称 RegionRef 自动 re-pin 已启用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
