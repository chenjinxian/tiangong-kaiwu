# AIRR — P2 / out-of-scope F-17 FeatureScript / Custom Features 边界

- 标题：P2 / out-of-scope F-17 FeatureScript / Custom Features（Feature Studio、
  自定义特征、自定义表、发布/链接/沙箱）边界记录
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P2 / out-of-scope；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-17-01` Custom Features/FeatureScript（`X` / **P2**）、
  `F-9-06` Add Custom Features（`X` / **P2**）；同一能力的两个入口
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：无（本 AIRR 不实现）；未来若重启，涉及 `packages/shared`、
  `apps/web`、私有 `luban-backend/modeling-server`、独立沙箱服务

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> 本 AIRR 的结论是 **P2 / out-of-scope**：Phase 1（P1-A/P1-B）不实现
> FeatureScript/Custom Features/Custom Tables，也不以 gated 入口/占位冒充。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape
> 1:1**；FreeCAD 只作实现参考。FeatureScript 是独立编程/沙箱平台，不属于
> P1-A/P1-B 的草图/约束/特征/UI 范围。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 范围与结论

### 1.1 Onshape 能力（仅记录，不实现）

F-17/F-9-06 覆盖：

- **Feature Studio**：FeatureScript IDE/Commit/版本、函数/类型/表定义；
- **Custom Features**：自定义特征/工具栏图标/跨文档链接/版本更新/移除/
  企业工具栏/发布；
- **Custom Tables**：FeatureScript 表定义、Part Studio 数据、列操作；
- **沙箱/安全**：代码不得访问文档之外/账号/网络；资源限制；恶意/劣质特征
  可能长时间再生或改变变量/几何；
- **版本/发布**：文档版本、发布/取消发布、链接文档/Reference manager、
  out-of-sync；
- **权限/共享**：View/copy/export、企业管理员、公共文档。

### 1.2 结论

| 项 | 结论 | 理由 |
|---|---|---|
| FeatureScript 运行时/沙箱 | **P2 / out-of-scope** | 任意代码执行/安全/资源/供应链；独立平台 |
| Feature Studio | **P2 / out-of-scope** | 依赖运行时/版本/发布 |
| Custom Features 链接/更新 | **P2 / out-of-scope** | 依赖跨文档版本/权限/沙箱 |
| Custom Tables | **P2 / out-of-scope** | 依赖 FeatureScript（F-12-03 中标注） |
| 内置 21 FeatureType | P1-A/P1-B 现有范围 | 不依赖 FeatureScript |
| UI 入口/工具栏图标 | **不实现占位** | 不得以 gated/占位冒充 1:1 |

**Phase 1 行为**：

- 不显示可用的 Add Custom Features/Feature Studio 入口（或明确 disabled/
  out-of-scope，且不产生假成功）；
- 不解析/执行 FeatureScript；不接受自定义表定义；
- 内置特征/表不受影响；
- 文档遇到未知自定义特征/表时 fail-closed/只读诊断，不静默丢弃。

### 1.3 重启条件（Re-entry criteria）

F-17 若重启，必须独立：

1. Owner/ARB 批准的新 ADR（运行时/沙箱/安全/资源/权限）；
2. 独立 Legal/安全评审（任意代码执行、供应链、发布）；
3. 沙箱边界（无网络/无文档外访问/CPU/内存/时间限制/终止）；
4. 版本/发布/链接/撤销/审计模型；
5. 真栈 e2e/恶意特征/资源耗尽/逃逸测试；
6. 不改变 P1-A/P1-B 的 Gate/Stage/release 结论。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| shared | FeatureScript 类型/表 | 无 | 不实现 |
| modeling-server | 运行时/沙箱 | 无 | 不实现 |
| web | IDE/工具栏/链接 | 无 | 不实现；无占位假成功 |
| F-12-03 Tables | Custom Tables | 无 | P2 依赖，不实现 |
| F-9-06 Add Custom Features | 入口 | 无 | P2/out-of-scope |
| F-17-01 | 平台 | 无 | P2/out-of-scope |
| FreeCAD | 参考 | 无 FeatureScript | 不适用 |

---

## 3. 复用决策

| 需求 | 候选 | 决策 | 理由 |
|---|---|---|---|
| 沙箱运行时 | 无/第三方 | **不实现** | 安全/许可/供应链未评审 |
| FeatureScript 解析/执行 | 无 | **不实现** | 任意代码执行风险 |
| 自定义表 | F-12-03 | **P2 依赖** | 需 FeatureScript |
| 自定义特征 | 内置 21 类型 | **不实现** | 不在 Phase 1 范围 |
| 参考实现 | FreeCAD | **不适用** | 无 FeatureScript |

---

## 4. 数据/事务/安全（仅边界）

- **数据**：不新增 FeatureScript 文档/表/链接 schema；未知自定义特征/表只读
  诊断，不静默删除/改写。
- **事务**：不执行自定义代码，无自定义事务；内置特征不变。
- **安全**：任意代码执行/沙箱/网络/资源/供应链风险未评审；不得以“开发模式”
  绕过；公共仓不出现沙箱/密钥/私有证据。
- **许可**：不引入第三方脚本引擎/运行时，除非独立 Legal/ADR。

---

## 5. 验收/证据

- 本 AIRR **无功能验收**；矩阵 F-17-01/F-9-06 保持 `X`/P2，不标 `F`。
- Phase 1 只验证：入口不假成功、未知自定义特征/表 fail-closed/只读、内置
  特征/表不受影响。
- W0-B 不为 F-17 采集实现证据；如采集 live，仅记录 out-of-scope 边界。

---

## 6. 回滚/发布

- 无实现/无迁移/无发布；若未来重启，按 §1.3 独立 ADR/评审/回滚计划。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release。

---

## 7. 评审结论

- 复用矩阵完成：**不适用**（out-of-scope）
- 跨仓影响：**无**（不实现）
- Onshape 1:1 证据：**不采集为实现门**；仅记录边界
- P0 例外：**无新增**
- ADR：**未来重启时需要**；当前无
- Owner 签字：**Pending**
- 结论：**Pending（建议确认 out-of-scope）**

### 7.1 开放问题

1. Phase 1 UI 是否显示 disabled/out-of-scope 入口，还是完全隐藏。
2. 遇到未知自定义特征/表的只读诊断/导出行为。
3. 未来重启的 Owner/ARB/安全/Legal 门槛与沙箱方案。

---

## 8. 不宣称

- 不宣称 FeatureScript/Custom Features/Custom Tables 已实现/计划在 Phase 1。
- 不宣称本 AIRR 已批准；它是 out-of-scope 边界记录。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
