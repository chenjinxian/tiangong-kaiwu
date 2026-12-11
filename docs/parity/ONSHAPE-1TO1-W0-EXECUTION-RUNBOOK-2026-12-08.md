# Onshape 1:1 W0 证据执行 Runbook（2026-12-08）

> 状态：**Proposed planning / execution runbook；不是证据、不是批准、不是实现授权。**
> 本 runbook 规定如何把 W0 队列中的行变成 `captured/reviewed/accepted` 证据；
> 它本身**不采集、不推断、不补洞**。实际采集需要 Onshape live 访问与私有证据
> 通道；公共仓只保留脱敏状态/指针。
> 依据：`ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`、矩阵 JSON、
> `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、`onshape-evidence-record.schema.json`。

---

## 1. 当前状态（只读事实）

- 矩阵 145 行；当前 `not-collected=140`、`reviewed=5`、`accepted=0`。
- W0 未 accepted 待办 143 行（含已 reviewed 的 5 行）；out-of-scope（P2/X，
  不采集）2 行：F-9-06、F-17-01。
- W0-A 草图 70 行（21 创建 + 10 编辑 + 18 约束 + 10 尺寸 + 11 诊断）。
- W0-B P1A 特征 34 行；W0-C 树/UI 22 行；P1B 17 行在 W1 采集。
- Session 1（2026-12-08）已 captured 并经 Owner reviewed 5 行（SK-C13/C20/K10/
  K14/K15）；仍无 accepted，本文不声称任何行已验收。

---

## 2. 角色

| 角色 | 职责 | 约束 |
|---|---|---|
| 采集人 | 按行执行 live 脚本，产出原始证据 | 不负责最终 accepted |
| 复核人 | 第二人逐项核对字段/默认/禁用/失败 | 与采集人不同；同一人需登记风险 |
| Owner/ARB | 接受/拒绝争议、blocked-evidence、过期策略 | 不代替复核记录 |
| 证据管理员 | 私有仓归档、脱敏指针、JSON 更新 | 不修改原始证据 |

> 采集人+复核人同一人时，必须在记录中标注 `single-person-risk`；不得默认
> 视为已复核。

---

## 3. 前置（每个会话）

1. 固定文档、单位（mm/inch）、body/零件状态、选择状态、用户权限、语言/区域。
2. 记录 Onshape surface、浏览器、locale、units；写入环境记录。
3. 确认当前行 ID、benchmark、必采类型（见队列）与建议证据 ID。
4. 准备私有归档目录（私有通道）：`<rowId>/<evidenceId>/`；公共仓不写路径。
5. 预置失败路径：不可选/退化/空选/冲突/过定义/不支持模式；不得只采成功路径。
6. 打开矩阵与 W0-A/W0-B checklist 对照；不凭记忆。

---

## 4. 单行采集脚本（固定顺序）

1. **入口**：工具/菜单/快捷键/上下文菜单；记录激活态、光标提示、禁用态。
2. **默认态**：字段顺序、默认值、单位、单复选、隐藏/只读/条件显示。
3. **模式/分支**：主路径 + 至少一个边界/失败；特征按模式矩阵补分支。
4. **选择序列**：可选/不可选实体、顺序、预选/后选、Shift/ALT 等。
5. **预览**：颜色/透明/高亮/实例点/操纵器；取消是否零写。
6. **提交/取消**：绿勾/Enter/红 X/Esc；树/body/parts 变化。
7. **失败/恢复**：错误文案/弹窗/红色或黄色提示；undo/redo；恢复后状态。
8. **持久化/冷开**：保存/重开/版本/配置；区域/端口/实例身份。
9. **几何 oracle**：体积/质心/bbox/实体数/面边数/DOF/区域/曲线；按证据等级。
10. **脱敏**：摘要只写行为/字段/结论，不写账号/私有路径/客户数据。

> 每步至少一个 `OS-*` 证据；禁止用 Onshape Help、FreeCAD 或内部惯例替代 live。

---

## 5. 证据记录（私有）

- 使用 `onshape-evidence-record.schema.json`；每个 `<evidenceId>` 一条记录。
- 必需：`evidenceId/rowId/status/types/capturedAt/capturedBy/environment/
  privateArtifactRef/summary`。
- `reviewed/accepted` 需 `reviewedBy/reviewedAt`；`blocked-evidence` 需
  `blockedReason`；`superseded` 需 `supersededBy`。
- `privateArtifactRef` 只放不透明 ID（字母数字/._-），不放 URL/绝对路径/token/
  邮箱。
- 原始 DOM/截图/trace/oracle/导出文件只进私有仓；公共仓不复制。

---

## 6. 公共矩阵更新

对应行更新（示例）：

```json
"onshapeEvidence": {
  "status": "captured",
  "pointer": "OS-LIVE-F-2-01-01",
  "types": ["OS-UI", "OS-DEF", "OS-BEH", "OS-GEO"]
}
```

规则：

- `captured/reviewed/accepted/superseded` 必须有 pointer；`blocked-evidence`
  必须有 `blockedReason`；`superseded` 必须有 `supersededBy`。
- `accepted` 必须有至少一个 `OS-*` 类型；不能空 types。
- `acceptanceStatus=passed` 不能早于 `accepted` 证据。
- 不把 XJ 证据（E0–E5）写进 `onshapeEvidence.types`；XJ 证据另栏。

---

## 7. 复核/接受

1. 复核人按行核对：入口/默认/禁用/字段顺序/选择/预览/失败/树/持久化。
2. 与 Onshape Help 冲突时以 live 为准，记录 conflict/resolution。
3. 复核通过 → `reviewed`；Owner/ARB 指定接受 → `accepted`。
4. `accepted` 仍不等于 `F`：还需玄镜 E0–E5（E2 真栈、E3 UI/行为、E4 几何、
   E5 失败/undo/冷开）。
5. 证据过期：Onshape 版本/行为变化 → `superseded` + 新证据；不得静默沿用。

---

## 8. blocked-evidence

| 原因 | 处理 | 禁止 |
|---|---|---|
| 权限/限流/会话 | 登记 `blocked-evidence` + 重试计划 | 用 Help/FreeCAD 补洞 |
| 移动端-only | 记录平台限制；桌面 live 优先 | 把桌面行为当移动端 |
| 文档缺失 | 登记原因 + 替代公开来源 | 编造字段/默认 |
| 导出不可用 | 用质量属性页/可信计算并标注 | 伪造几何 oracle |

---

## 9. 批次节奏

1. **W0-A 草图**：按 21 创建 → 10 编辑 → 18 约束 → 10 尺寸 → 11 诊断；每批
   一个复核窗口。
2. **W0-B P1A 特征**：按 F-2/F-3/F-4/F-5/F-7/F-8/F-9/F-10… 顺序；每特征主路径
   + 失败/边界。
3. **W0-C 树/UI**：FT/UI 行；与 S2/S7 AIRR 对照。
4. **W1 P1B**：曲面/曲线、钣金/框架、MBD/材料、配置、派生/复合/Wrap 等。
5. 每批结束：verify、更新 checklist/queue、记录过期/冲突；不跨批宣称完成。

---

## 10. 命令

```bash
node scripts/parity/build-onshape-w0-queue.mjs
node scripts/parity/verify-onshape-evidence.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs
node scripts/parity/build-onshape-w0a-checklist.mjs
node scripts/parity/build-onshape-w0b-checklist.mjs
```

队列是执行清单，不是证据；checklist 状态随 JSON 更新。任何脚本都不会把
`not-collected` 自动变成 `captured`。

---

## 11. 不宣称

- 不宣称任何行已采集/已复核/已接受；当前 145 行中 5 行 `reviewed`（Owner 确认、
  无第二人复核）、140 行 `not-collected`、`accepted=0`。
- 不宣称 W0/W0-A/W0-B/W0-C 完成；实际 live 采集尚未执行。
- 不把 Onshape Help/FreeCAD/内部惯例当 live 证据。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。
