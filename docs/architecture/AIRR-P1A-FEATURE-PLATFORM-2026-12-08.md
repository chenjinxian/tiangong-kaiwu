# AIRR — P1-A 特征平台：Manifest / paramsVersion / 21 类型 / 1C 登记

- 标题：P1-A 特征平台契约与迁移（Feature Manifest、paramsVersion、FeatureDefinition/
  OpDefinition、21 FeatureType、1C 登记、legacy 兼容）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S5；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-1`、`F-2..F-17` 平台行、`F-13-01`、`F-14-01`、`F-15-01`；
  以及 W0-B 特征证据（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（manifest 执行/paramsVersion/schema/RPC）**。ADR-MAP-01
  （Feature/Op 分层）、ADR-MAP-07（registry/FeatureOp SDK）、ADR-MAP-19（GS/GSP-P0）、
  ADR-MAP-20（Feature Manifest MF-A；default-off implementation authorized，not
  frozen）、ADR-MAP-08（ordered history/ports）已冻结方向；本 AIRR 只评审 **P1-A
  平台产品化就绪性**。manifest enforce/handshake、paramsVersion 迁移、RPC bump、
  schema 变更需实现级 ADR/CCB。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 21 类型/表单/参数/端口验收必须包含 Onshape live
> 证据；FreeCAD PartDesign 仅算法/交互参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的 21 Type/核心实体特征/多输出/UI 需要**单一特征契约源**；当前产品面：

- 21 `LubanFeatureType` 手写注册；`opDsl` 21/21；`FeatureManifest` 仅 shadow
  （21 entries、0 frozen、manifestHash `0d8648…`），无运行时握手/执行；
- `paramsVersion` 仅 v2 sketch/feature envelope 局部启用；feature params v1 仍是
  主链；无全 21 类型严格 schema/旧 fixture/迁移；
- GSP-P0 21-feature GeometryOp SPI 仅 shared 契约（20 body:one + cPlane plane:one），
  无 runtime；私有 materializer pilot 只 6 类、默认 off、enforce 以
  `gs/in-ms-evaluator-unavailable` 阻断；
- `FeatureTreeEntry` 无 ports；单输出/单 body 源；
- 能力账本 21/21 `partial`；feature-depth-matrix 只 20 类型；
- 1C 家族（曲面/曲线/钣金/框架/MBD/配置/派生/复合等）未登记为可执行类型。

**目标**：把特征平台推进为 P1-A 可验收契约：

1. **Feature Manifest 单一来源**：21 类型 + sketch + 1C 登记；字段/表单/ports/
   validation/AI/MCP/i18n 投影；canonical hash/version；
2. **paramsVersion/envelope**：全 21 类型 strict schema、旧 fixture、迁移/回滚；
3. **FeatureDefinition/OpDefinition**：21 类型声明、inputs/outputs/ports/structural
   keys；legacy `main` 合成；
4. **RPC additive**：paramsVersion/paramsDigest/ports；旧客户端兼容；
5. **1C 登记**：曲面/曲线/钣金/框架/MBD/配置/派生/复合等登记为 gated/ADR，
   不静默缺失；
6. **同步**：manifest/capability ledger/UI form model/registry 一致；不伪造 full；
7. **证据**：W0-B 特征证据 + 真栈/几何 oracle；Onshape 1:1。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| F1 | Manifest 覆盖 21 FeatureType + sketch + 1C 登记；字段/表单/ports/校验/默认元数据完整；canonical hash/version | E0/E1 |
| F2 | paramsVersion/envelope：21 类型 strict schema；unknown version 拒绝；旧 fixture 可读/迁移/回滚 | E0/E1/E2 |
| F3 | FeatureDefinition/OpDefinition 21/21：inputs/outputs/ports/structural keys；legacy `main` | E0/E1/E2 |
| F4 | RPC additive paramsVersion/paramsDigest/ports；旧客户端/旧文档兼容；配对发布 | E0/E1/E2 |
| F5 | 1C 家族登记为 gated/excluded/ADR，不静默缺失；与能力账本同步 | E0/E1 |
| F6 | manifest/ledger/UI form model/registry 交叉一致；无假 full/孤儿类型 | E0/E1/E2 |
| F7 | W0-B 特征证据：21 类型/核心族 Onshape 1:1（字段/默认/禁用/端口/树/几何） | E3/E4 |
| F8 | 21 类型 manifest 读取/校验/表单生成 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S5 边界**：本 AIRR 覆盖平台/契约/迁移/登记；**每个特征的几何实现**由对应特征族
AIRR（F-2..F-17）负责；**执行器/ports 执行**由 S2 负责；**solver**由 S3 负责。
本 AIRR 不宣称 21 类型几何完成。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B 特征证据必须覆盖（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 类型/入口 | 21 类型/1C 工具的工具栏/菜单/搜索/快捷键/图标/顺序 |
| 对话框 | 字段顺序/标签/单位/默认值/禁用/隐藏/条件显示/单选复选/下拉 |
| 选项/分支 | creation type/result operation/end condition/second direction/thin/
merge scope/target bodies 等 |
| 端口/多输出 | split/mirror/pattern/boolean 的 body/parts/树/下游选择 |
| 树/命名 | 类型名/默认名/图标/status/抑制/回滚/端口 |
| 错误/恢复 | 非法参数/无法求解/布尔失败/上游失败/取消/重试 |
| 持久化 | 编辑/重开/undo/push/版本/配置（配置后续） |

> FreeCAD PartDesign 的 21 类算法、Pad/Pocket/Revolve/Loft/Pipe/Hole/DressUp/
> Pattern 矩阵只作**实现参考**；其无 ports/单 Tip/无配置/OCCT 特有分支不作规范。
> Onshape 的字段/默认/端口/树/错误以 live 为准。

### 1.4 非目标

- 不实现 21 类型几何/1C 几何（由特征族 AIRR 负责）；本 AIRR 只做平台/契约。
- 不实现完整 ordered evaluator/ports 执行（S2）；不实现 solver（S3）。
- 不实现配置/typed tabs/assembly/PDM；1C 只登记，不实现。
- 不把 FreeCAD/OCCT 分支/单输出/Tip 语义当规范。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | FeatureType/Op/RPC | `LubanFeatureType` 21；FeatureOp 12；`FeatureTreeEntry` 1.89.0；paramsVersion/paramsDigest additive | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`opDsl.ts` | 复用/扩展 |
| luban-cad/packages/shared | Manifest/Definition/Op | `FeatureDefinition`/`OpDefinition`/ports/structural keys；`generated/feature-manifest.json` shadow | `packages/shared/src/modeling/feature.ts`、`generated/` | 复用/扩展 |
| luban-cad/packages/shared | GSP-P0 | `gs-feature-spi.ts` 21 类型、fields/outputs/inputs、57 unsupported | `packages/shared/src/modeling/gs-feature-spi.ts` | 复用契约；runtime 后续 |
| luban-cad/packages/shared | Params/表达式 | `params.ts`、`params-envelope.ts`、`expression-v2.ts`、`param-eval.ts` | `packages/shared/src/modeling/` | 复用/扩展 |
| 私有 modeling-server | FeatureService/registry/zod | 私有 FeatureTypeRegistry/zod、FeatureService、materializer pilot 6 类 | 仓外私有 | 扩展：manifest/params/1C/迁移 |
| 私有 modeling-server | v2 写/拓扑 | RPC v2 write/topology e2e；params envelope 默认 off | 仓外私有 | 复用/扩展 |
| luban-cad/apps/web | 表单/对话框/树 | `FeatureDialog` 7,277 行；`getFeatureFormModel` 无消费；tree | `apps/web/src/modules/part-studio/` | 扩展：manifest-driven form/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 装饰件/选择投影 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（平台层） |
| 能力账本/registry | 状态/接口登记 | `capability-ledger.json` 126 行；`part-studio-interface-registry.json` 122 非 X | `docs/parity/` | 同步；不伪造 |
| FreeCAD PartDesign | 特征算法/交互参考 | 21 类特征/OCCT 矩阵/DressUp/Pattern | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace/几何 oracle | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 21 类型/12 Op | 现有 `LubanFeatureType`/FeatureOp/opDsl | 高 | **复用** | 已有 21/21；不新增平行枚举 | MIT/自研 |
| Manifest 单一来源 | shadow generator/`feature-manifest.json`、ADR-MAP-20 | 中-高 | **扩展为 S0/S1；enforce 后续** | 已有 21 entries/hash/golden；需 handshake/CCB | MIT/自研 |
| FeatureDefinition/ports | `feature.ts` outputSpecs/ports/structural keys | 高（契约） | **复用 + 产品投影** | 已有 typed ports；与 S2 接口 | MIT/自研 |
| GSP-P0 21-feature SPI | `gs-feature-spi.ts` | 中-高（契约） | **复用契约；runtime 另立** | 21 类型 fields/outputs/inputs；私有 materializer 6 类默认 off | MIT/自研 |
| paramsVersion/envelope | `params-envelope.ts`、RPC v2 additive | 中-高 | **扩展全 21 类型** | v2 默认 off；需 strict schema/旧 fixture/迁移 | MIT/自研 |
| 表单/UI | `FeatureDialog`/`getFeatureFormModel` | 中 | **扩展/替换为 manifest-driven** | 手写 7,277 行；需 Onshape 1:1 字段/默认 | MIT |
| 1C 登记 | capability ledger/registry/feature-depth-matrix | 中 | **登记 + gated/ADR** | 不静默缺失；实现另立 | MIT |
| Manifest/capability 同步 | capability ledger/overlay | 中 | **交叉校验** | 禁止假 full/孤儿类型 | MIT |
| 参考实现 | FreeCAD PartDesign | 中（算法） | **仅参考** | 借特征算法/失败模式/任务面板；不借单输出/无端口/OCCT 特有 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S5-01 | Manifest 21+sketch+1C 登记；字段/表单/ports/校验/默认；canonical hash/version | ADR-MAP-20 | F1；golden vectors；无孤儿 |
| S5-02 | paramsVersion/envelope 全 21 类型；strict schema/unknown 拒绝/旧 fixture/迁移/回滚 | S1/S2 | F2；E0/E1/E2 |
| S5-03 | FeatureDefinition/OpDefinition 21/21；inputs/outputs/ports/structural keys；legacy `main` | S2 | F3；契约/真栈 |
| S5-04 | RPC additive paramsVersion/paramsDigest/ports；兼容/配对发布 | S5-02/03 | F4；E0/E1/E2 |
| S5-05 | 1C 登记：曲面/曲线/钣金/框架/MBD/配置/派生/复合；gated/excluded/ADR | S5-01 | F5；账本同步 |
| S5-06 | manifest/ledger/UI form/registry 交叉一致；无假 full | 全部 | F6；verify 脚本 |
| S5-07 | W0-B 特征证据：21 类型/核心族 live；字段/默认/端口/树/几何 | W0 | F7；E3/E4 |
| S5-08 | 表单/对话框 manifest-driven；Onshape 1:1；性能 | S5-01/07/S7 | F7/F8；E3/E6 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | Manifest/Definition/Op/ports/paramsVersion additive；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | manifest-driven 表单/对话框/树；1:1 字段/默认/禁用；不新增选择权威 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 显示/选择；不持有 manifest/form 事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | registry/zod/manifest/params/envelope/迁移/1C 登记 | feature params schema/迁移；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：feature params v1/v2 dual-read；旧客户端忽略新增；1C gated；不批量改写。
- **发布**：本 AIRR 不发布；manifest enforce/paramsVersion 启用需 CCB/release owner +
  W0-B/真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；manifest/definition/ports 是
  契约/投影；几何/cache 是派生；表单是 manifest 的投影。
- **schema/迁移**：feature params v1/v2、paramsVersion/envelope、manifest hash/
  version；旧 fixture；unknown version 拒绝；1C 登记不写数据；不批量改写；回滚。
- **事务边界**：FeatureOp 写路径不变（S2/S3）；manifest/params 校验在服务端写前；
  失败零写；preview 零写；ID/输出身份按 S1/S2。
- **权限/租约/审计**：写租约/ACL/限流；actor/opId 按 S2-06；日志不含几何/私有路径/
  native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- manifest 读取/校验/表单生成 O(types)；21 类型/1C 登记、旧 fixture、冷开；
  p50/p95 待 Owner 批准；不阻塞事件循环。
- 渲染：表单/树/端口是 UI；viewer 不持有 manifest 事实；无视觉基线变更前先采
  Onshape live。

---

## 7. 测试证据

- **单元/契约**：manifest 21+sketch+1C；字段/默认/ports/structural keys；
  canonical hash/golden；paramsVersion/strict schema/unknown；legacy `main`；
  manifest/ledger/registry 交叉一致。
- **StandaloneDb**：feature params v1/v2；旧 fixture；迁移/回滚；RPC v2 写/读；
  失败零写；1C gated。
- **真栈 e2e**：21 类型至少每类型一个创建/编辑/预览/失败；manifest-driven 表单；
  push/冷开；worker/native；W0-B 证据绑定。
- **Onshape live 1:1**：W0-B 字段/默认/禁用/端口/树/几何；E3/E4。
- **失败注入**：unknown version、strict schema、hash mismatch、orphan type、
  manifest/ledger 不一致；零写/fail-closed。
- **known-red/残余**：manifest shadow、paramsVersion 局部、1C 未实现、feature 21/21
  partial、FreeCAD/OCCT 非规范。

---

## 8. 回滚与发布

- **回滚方式**：manifest/paramsVersion flags 恢复 off/shadow；旧 v1 params 路径
  保留；不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；旧 fixture 只读；不批量改写；无 schema
  downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；manifest enforce/params/1C 启用需 CCB/release owner +
  W0-B/真栈/live。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（manifest enforce/params/schema/RPC；ADR-MAP-20 已授权 default-off）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Manifest enforce/handshake 时点与 G1/S-G2-01/ARB 门。
2. paramsVersion 全 21 类型的迁移策略/旧 fixture/回滚。
3. GSP-P0 runtime/materializer 的 6 类→21 类扩展与 GS 进程拓扑。
4. 1C 登记粒度：gated/blocked/excluded/ADR；与能力账本同步。
5. FeatureDialog 替换为 manifest-driven 的范围/迁移/1:1 UI。
6. ports/structural keys 与 S2-02/S2-03 的接口。
7. W0-B 证据范围/首批类型；blocked-evidence。
8. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 21 类型几何/1C/参数迁移/manifest enforce 已完成；只请求平台实现与登记。
- 不宣称 FreeCAD PartDesign 的算法/单输出/OCCT 分支是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
