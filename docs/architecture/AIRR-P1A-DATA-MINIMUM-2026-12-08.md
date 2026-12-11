# AIRR — P1-A 数据最小集：Typed Tabs / Version Refs / Config 身份

- 标题：P1-A 数据最小集（typed tabs、version refs、config 身份、reference/Where Used
  预留、旧数据 dual-read）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S6；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`FT-09`、`FT-10`、`F-9-01..06`、`F-16-01`、`UI-08`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（typed tab schema/version ref/config identity/RPC）**。
  ADR-G2-03（typed tabs）、ADR-MAP-03（RefScope）、ADR-MAP-13（config definitions）、
  ADR-G0-11（variables/config scope）、ADR-MAP-09（版本/命令边界）已冻结方向；
  本 AIRR 只评审 **P1-A 数据最小集实现就绪性**。新增 tab/ref/config 持久 schema
  或 RPC 需实现级 ADR/schema 附录。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 tabs/version/refs/config 身份验收必须包含
> Onshape live 证据；FreeCAD 的文件/版本/引用模型不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的特征树/派生/复合/Where Used/配置需要最小数据身份；当前产品面：

- 文档以 Part Studio scope 为中心；无 `LubanTab`/`listTabs`/`TabDirectory`/
  `WorkspaceModule`；Tab 发现仍可能依赖 `UserLabel` 前缀——不是类型化 Tab；
- 版本：changeset/checkpoint/Named Version/只读版本打开为窄闭环；checkpoint 生成
  默认 OFF、无 GC/scrubber；无 branch/merge；
- References：version-ref 表存在但 flag OFF、无消费者；草图仅同文档；无 Reference
  Manager/Where Used；
- Configurations：按钮占位；仅保留 `configId`；无 config set/inputs/overrides/
  可见性/cache key/迁移；
- 旧数据：Part Studio 标签/裸 `configId`/旧引用路径；无 typed tab 迁移。

**目标**：建立 P1-A 数据最小集：

1. **Typed Tabs**：`LubanTab`（Part Studio/Assembly/Drawing/Variable Studio/…）
   + tab directory/order/folder；Part Studio 是 typed tab，不靠 label 前缀；
2. **Version Refs**：`RefScope{document/workspace/version/config}` 的 pinned ref；
   只读版本打开；禁止 head fallback；跨文档引用显式 pin；
3. **Config 身份**：`ConfigId`/`ConfigContext`/config set + 最小 overrides；
   config-aware refs/cache key **预留**（完整配置求值/UI 归 P1-B）；
4. **Reference/Where Used 预留**：引用行/消费者索引/Where Used 查询边界；
5. **迁移/dual-read**：旧标签/旧 configId/旧引用只读兼容；未知版本 fail-closed；
6. **事务/审计**：tab/ref/config 身份变更走标准事务；不产生半写。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| T1 | typed tabs：创建/列出/重命名/删除 Part Studio typed tab；tab order/folder；旧 label 前缀 dual-read；不靠 label 发现 | E0/E1/E2 |
| T2 | version refs：pinned document/workspace/version/config 解析；stale/missing fail-closed；禁止 head fallback；跨文档显式 pin | E0/E1/E2/E5 |
| T3 | config 身份：ConfigId/ConfigContext 稳定；config set + 最小 overrides；config-aware refs/cache key 预留；完整 config UI/evaluator 不在本 AIRR | E0/E1/E2 |
| T4 | reference/Where Used：引用行/消费者索引；pin/stale；Where Used 查询边界；不静默 | E0/E1/E2 |
| T5 | 迁移/旧 fixture：旧 label/旧 configId/旧 refs 只读；唯一映射才迁移；unknown 拒绝；回滚 | E0/E1/E2 |
| T6 | 事务/undo：tab/ref/config 身份变更一操作一事务；失败零变更；push/冷开一致 | E0/E2/E5 |
| T7 | Onshape 1:1：tabs/version/workspace/branch/reference/Where Used/config 身份的 UI/行为 | E3 |
| T8 | 200/1000 tabs/refs/configs 的读取/解析 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S6 边界**：本 AIRR 覆盖 **身份/最小持久/查询边界**；完整 Configurations 求值/UI、
branch/merge、PDM/Release、Assembly/Drawing 归 P1-B/P2。config 只做身份与最小
overrides，不宣称配置功能完成。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| Tabs | Part Studio/Assembly/Drawing/Variable Studio tab 的创建/顺序/文件夹/重命名/删除/共享 |
| Version/Workspace | Start version/Main workspace/分支/版本图/只读版本/恢复/合并（可采集时） |
| References | linked document/version pin/Where Used/引用失效/更新 |
| Configurations | config 入口/配置列表/配置属性/overrides/可见性（身份层；完整求值 P1-B） |
| 权限/共享 | tab/文档级权限、共享、复制、链接（可采集时） |
| 事务/持久化 | 创建/重命名/删除/版本 pin/undo/重开 |

> FreeCAD 的文件/单用户/无 changeset/无 typed tab/无 config 模型不作规范；
> iModel/BIS 的存储语义由玄镜契约定义。Onshape 的 tabs/version/refs/config 行为以
> live 为准。

### 1.4 非目标

- 不实现完整 Configurations 求值/缓存/UI（P1-B）；不实现 branch/merge/PDM Release。
- 不实现 Assembly/Drawing/FeatureScript。
- 不实现跨文档通用引用/Where Used 完整 UI（本 AIRR 只预留索引/查询边界）。
- 不批量改写旧文档；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。
- 不把 FreeCAD 的文件/版本/引用模型当规范。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | tabs/refs/config 契约 | 无 `LubanTab`/`TabDirectory`；`RefScope`；`configId` 占位；Part Studio registry | `packages/shared/src/` | 扩展 additive |
| 私有 modeling-server | 文档/Part Studio/版本/refs | Part Studio registry、changeset/checkpoint/NV、version-ref 表（flag OFF）、configId | 仓外私有 | 扩展：typed tabs/ref index/config identity |
| 私有 modeling-server | 事务/命令 | EditTxn、OpLog、CommandJournal | 仓外私有 | 复用 |
| imodelhub-services | changeset/version/checkpoint | 官方 changesets/NV/checkpoint；只读版本 | GHCR 镜像 | 复用版本语义 |
| luban-cad/apps/web | tabs/文档 UI | 文档详情/Part Studio 页签；无 typed tab directory/Where Used/config UI | `apps/web/src/modules/` | 扩展 |
| luban-cad/packages/viewer | 显示/选择 | 装饰件/选择 | `packages/viewer/` | 复用；不持有 tab/ref 事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/EC/关系 | `ElementMultiAspect`、`ElementDrivesElement`、`BriefcaseTxns` | `itwinjs-core/` | 复用存储/事务 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 对照/反例 | 文件/单用户/无 typed tab/config | `D:\Github\FreeCAD` | 不作规范 |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| typed tab 身份 | ADR-G2-03；Part Studio scope | 中 | **新建契约/持久** | 旧 label 前缀不是类型；需要 tab directory/order/folder | MIT/自研 |
| 文档/Part Studio 注册 | 现有 Part Studio registry | 高 | **复用/扩展** | 不建第二文档事实源 | MIT/自研 |
| version/checkpoint | changeset/NV/checkpoint 窄闭环 | 中-高 | **复用/扩展** | 只读版本已存在；补 pinned refs/GC/规模后续 | MIT |
| RefScope/pinned refs | ADR-MAP-03 `RefScope` | 高（契约） | **复用 + 产品投影** | 已有 document/workspace/version/config 语义 | MIT/自研 |
| reference/Where Used | version-ref 表（flag OFF） | 中 | **扩展/预留** | 建引用行/消费者索引；不建第二事实源 | 自研 |
| config identity | ADR-MAP-13/ADR-G0-11；`configId` 占位 | 中 | **新建最小持久** | ConfigId/ConfigContext/overrides；完整求值 P1-B | 自研 |
| 旧数据兼容 | 旧 label/configId/refs | 高 | **dual-read/迁移** | 唯一映射才迁移；不批量改写 | 自研 |
| 参考实现 | FreeCAD 文件/版本/引用 | 低（反例） | **不适用** | 单用户/无 typed tab/config；仅作对照 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S6-01 | `LubanTab`/TabDirectory/WorkspaceModule；Part Studio typed；order/folder | S1 | T1；E0/E1/E2 |
| S6-02 | Version refs：document/workspace/version/config pin；只读版本；无 head fallback | S1 | T2；E0/E1/E2/E5 |
| S6-03 | Config identity：ConfigId/ConfigContext/config set/最小 overrides；cache key 预留 | S1 | T3；E0/E1/E2 |
| S6-04 | Reference/Where Used 预留：引用行/消费者索引/查询边界 | S1/S2 | T4；E0/E1/E2 |
| S6-05 | 迁移/dual-read：旧 label/configId/refs；旧 fixture；回滚 | S6-01..04 | T5；E0/E1/E2 |
| S6-06 | 事务/undo/冷开：tab/ref/config 身份变更 | S2-06 | T6；E0/E2/E5 |
| S6-07 | UI/Onshape 1:1：tabs/version/ref/config 身份层 | S7 | T7；E3 |
| S6-08 | 性能/规模：tabs/refs/configs 读取/解析 | S8 | T8；E6 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | TabDirectory/LubanTab/VersionRef/ConfigId/ConfigContext/ReferenceRow additive；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | typed tabs/version/refs/config 身份 UI；Where Used 入口 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 显示/选择；不持有 tab/ref 事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | tab directory/ref index/config identity/迁移 | 新 schema/relations；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | changeset/version/NV 语义不变；只读版本 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 label/configId/refs dual-read；新写入要求新 backend；不批量改写。
- **发布**：本 AIRR 不发布；typed tabs/refs/config 身份启用需 CCB/release owner +
  真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS 文档/元素/关系；tab directory/ref rows/config identity
  是持久身份/投影；几何/cache 是派生。
- **schema/迁移**：TabDirectory/LubanTab/VersionRef/ConfigSet/ConfigId/ReferenceRow；
  旧 label/configId/refs 只读；唯一映射才迁移；unknown 拒绝；旧 fixture；回滚。
- **事务边界**：tab/ref/config 身份变更在 EditTxn；失败零变更；preview 零写；
  version pin 只读；push/冷开一致。
- **权限/租约/审计**：写租约/ACL/限流；actor 归因；tab/ref/config 变更审计；日志
  不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- tabs/refs/configs 读取/解析 O(rows)；版本 pin 解析不扫全文档；冷开只加载目录/
  索引；不阻塞事件循环。
- 200/1000 tabs/refs/configs 的 p50/p95；数值/机器/fixture 待 Owner 批准；本 AIRR
  不写数字。
- 渲染：tabs/refs/config 是 UI/数据；viewer 不持有事实；无视觉基线变更前先采
  Onshape live。

---

## 7. 测试证据

- **单元/契约**：LubanTab/TabDirectory；VersionRef/RefScope/无 head fallback；
  ConfigId/ConfigContext/overrides；ReferenceRow/Where Used；旧数据 dual-read。
- **StandaloneDb**：typed tab 创建/列出/重命名/删除/order/folder；version pin；
  只读版本；config identity；refs/Where Used；旧 fixture；迁移/回滚。
- **真栈 e2e**：tabs/version/refs/config UI；push/冷开；权限/共享；失败零写。
- **Onshape live 1:1**：tabs/version/workspace/branch/refs/Where Used/config 身份；
  E3。
- **失败注入**：unknown version、缺 ref、stale pin、config 缺失、旧 label 歧义、
  权限/租约；零写/fail-closed。
- **known-red/残余**：无 typed tabs、version-ref flag OFF、config 占位、Where Used
  无消费者、checkpoint 默认 OFF。

---

## 8. 回滚与发布

- **回滚方式**：typed tabs/refs/config 身份 flags 恢复 off；旧 label/refs/configId
  路径保留；不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；旧数据只读；不批量改写；无 schema
  downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；数据最小集启用需 CCB/release owner + 真栈/live。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（见 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（tab/ref/config schema/RPC；ADR-G2-03/MAP-03/13 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. typed tab schema：tab 类型集合/顺序/folder/共享/权限；与现有 Part Studio scope
   的映射。
2. version refs：pin 粒度（document/workspace/version/config）；只读版本/分支/
   merge 的时点；GC/checkpoint。
3. config 身份 vs 完整配置求值/UI（P1-B）；overrides/可见性/cache key 的最小集。
4. Reference/Where Used：引用行/消费者索引/查询边界；跨文档 pin。
5. 旧 label/configId/refs 的迁移/dual-read/回滚；旧 fixture。
6. 权限/共享/actor 归因；协作预留。
7. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。
8. Onshape live 证据不可采集时的 `blocked-evidence` 与 Owner 裁决。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 typed tabs/version refs/config/Where Used 已完成；只请求最小身份/持久。
- 不宣称完整 Configurations/PDM/Release/Assembly/Drawing/branch/merge。
- 不宣称 FreeCAD 文件/版本/引用模型是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
